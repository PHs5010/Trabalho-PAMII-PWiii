import { describe, expect, it } from 'vitest'
import { emTransacao, type Sessao } from './auxiliares'
import { chamada, criarItem, definirStatus, hojeMenos } from './fabricas'

async function rpc<T = Record<string, unknown>>(s: Sessao, funcao: string, args: Record<string, unknown> = {}) {
  const { sql, params } = chamada(funcao, args)
  return s.consultar<T & Record<string, unknown>>(sql, params)
}

async function falhaRpc(s: Sessao, funcao: string, args: Record<string, unknown> = {}) {
  const { sql, params } = chamada(funcao, args)
  return s.falha(sql, params)
}

const PEDIDO = { p_justificativa: 'Perdi na hora do intervalo.', p_caracteristicas: 'Tem um adesivo de gato na base.' }

/** Cenário: admin registra um objeto encontrado (publicado) e dois alunos o reivindicam. */
async function cenario(s: Sessao) {
  const admin = await s.criarUsuario({ admin: true, nome: 'Secretaria' })
  const dono = await s.criarUsuario({ nome: 'Dono Verdadeiro' })
  const outro = await s.criarUsuario({ nome: 'Outra Pessoa' })
  const item = await criarItem(s, admin, {
    p_tipo: 'encontrado',
    p_caracteristicas: 'Adesivo de gato na base',
    p_marca: 'Stanley',
  })
  await s.como(dono)
  const [{ solicitar_recuperacao: pedidoDono }] = await rpc<{ solicitar_recuperacao: string }>(
    s,
    'solicitar_recuperacao',
    { p_item: item, ...PEDIDO },
  )
  await s.como(outro)
  const [{ solicitar_recuperacao: pedidoOutro }] = await rpc<{ solicitar_recuperacao: string }>(
    s,
    'solicitar_recuperacao',
    {
      p_item: item,
      p_justificativa: 'Acho que é minha garrafa.',
      p_caracteristicas: 'É uma garrafa azul.',
    },
  )
  return { admin, dono, outro, item, pedidoDono, pedidoOutro }
}

async function statusDe(s: Sessao, tabela: 'itens' | 'solicitacoes', id: string) {
  await s.comoSistema()
  const [{ status }] = await s.consultar<{ status: string }>(`select status from public.${tabela} where id = $1`, [id])
  return status
}

describe('solicitação de recuperação', () => {
  it('cria o pedido e avisa a administração', async () => {
    await emTransacao(async (s) => {
      const { admin, pedidoDono } = await cenario(s)
      await s.como(admin)
      const avisos = await s.consultar(
        `select tipo, link from public.notificacoes where tipo = 'solicitacao_recebida' order by criado_em`,
      )
      expect(avisos).toContainEqual({ tipo: 'solicitacao_recebida', link: `/admin/solicitacoes/${pedidoDono}` })
    })
  })

  it('recusa objeto perdido, o próprio registro, pedido duplicado e visitante', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, item } = await cenario(s)
      const perdido = await criarItem(s, admin)
      await s.como(dono)
      expect((await falhaRpc(s, 'solicitar_recuperacao', { p_item: perdido, ...PEDIDO })).hint).toBe('estado_invalido')
      expect((await falhaRpc(s, 'solicitar_recuperacao', { p_item: item, ...PEDIDO })).hint).toBe('conflito')

      const registrou = await s.criarUsuario()
      const proprio = await criarItem(s, registrou, { p_tipo: 'encontrado' })
      await definirStatus(s, proprio, 'publicado')
      await s.como(registrou)
      expect((await falhaRpc(s, 'solicitar_recuperacao', { p_item: proprio, ...PEDIDO })).hint).toBe('estado_invalido')

      await s.comoVisitante()
      expect((await falhaRpc(s, 'solicitar_recuperacao', { p_item: item, ...PEDIDO })).code).toBe('42501')
    })
  })

  it('não permite pedir objeto em moderação (não público)', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const aluno = await s.criarUsuario()
      const item = await criarItem(s, autor, { p_tipo: 'encontrado' })
      await s.como(aluno)
      expect((await falhaRpc(s, 'solicitar_recuperacao', { p_item: item, ...PEDIDO })).hint).toBe('nao_encontrado')
    })
  })

  it('o solicitante cancela só o próprio pedido e só enquanto pendente ou aguardando', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, outro, pedidoDono, pedidoOutro } = await cenario(s)
      await s.como(outro)
      expect((await falhaRpc(s, 'cancelar_solicitacao', { p_id: pedidoDono })).hint).toBe('nao_encontrado')
      await rpc(s, 'cancelar_solicitacao', { p_id: pedidoOutro })
      expect(await statusDe(s, 'solicitacoes', pedidoOutro)).toBe('cancelada')

      await s.como(admin)
      await rpc(s, 'analisar_solicitacao', { p_id: pedidoDono })
      await s.como(dono)
      expect((await falhaRpc(s, 'cancelar_solicitacao', { p_id: pedidoDono })).hint).toBe('estado_invalido')
    })
  })

  it('solicitante não vê as características ocultas; outro usuário não vê o pedido; admin vê tudo', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, outro, pedidoDono } = await cenario(s)
      await s.como(dono)
      const [{ obter_solicitacao: proprio }] = await rpc<{ obter_solicitacao: Record<string, unknown> }>(
        s,
        'obter_solicitacao',
        { p_id: pedidoDono },
      )
      expect(proprio.administracao).toBeNull()
      expect(JSON.stringify(proprio)).not.toContain('Adesivo de gato na base')
      expect(JSON.stringify(proprio)).not.toContain('Stanley')

      await s.como(outro)
      expect(await rpc(s, 'obter_solicitacao', { p_id: pedidoDono })).toEqual([{ obter_solicitacao: null }])
      expect(await s.consultar(`select id from public.solicitacoes where id = $1`, [pedidoDono])).toEqual([])

      await s.como(admin)
      const [{ obter_solicitacao: completo }] = await rpc<{
        obter_solicitacao: { administracao: Record<string, unknown> }
      }>(s, 'obter_solicitacao', { p_id: pedidoDono })
      expect(completo.administracao).toMatchObject({
        caracteristicas_ocultas: 'Adesivo de gato na base',
        item_marca: 'Stanley',
        outras_solicitacoes_ativas: 1,
        solicitante: { nome: 'Dono Verdadeiro' },
      })
    })
  })
})

describe('fluxo completo até a devolução', () => {
  it('análise, pedido de informações, resposta, aprovação e devolução confirmada', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, outro, item, pedidoDono, pedidoOutro } = await cenario(s)

      await s.como(admin)
      await rpc(s, 'analisar_solicitacao', { p_id: pedidoDono })
      await rpc(s, 'pedir_informacoes', { p_id: pedidoDono, p_mensagem: 'Qual a cor da tampa?' })
      expect(await statusDe(s, 'solicitacoes', pedidoDono)).toBe('aguardando_informacoes')

      await s.como(dono)
      await rpc(s, 'responder_solicitacao', { p_id: pedidoDono, p_mensagem: 'A tampa é preta.' })
      expect(await statusDe(s, 'solicitacoes', pedidoDono)).toBe('em_analise')

      await s.como(admin)
      await rpc(s, 'decidir_solicitacao', { p_id: pedidoDono, p_aprovar: true })
      // Aprovação não é entrega: o objeto aguarda a retirada e não há devolução registrada.
      expect(await statusDe(s, 'itens', item)).toBe('em_devolucao')
      expect(await s.consultar(`select id from public.devolucoes`)).toEqual([])

      // Enquanto aguarda a retirada, não aceita outra aprovação nem novos pedidos.
      await s.como(admin)
      expect((await falhaRpc(s, 'decidir_solicitacao', { p_id: pedidoOutro, p_aprovar: true })).hint).toBe(
        'estado_invalido',
      )
      const novo = await s.criarUsuario()
      await s.como(novo)
      expect((await falhaRpc(s, 'solicitar_recuperacao', { p_item: item, ...PEDIDO })).hint).toBe('estado_invalido')

      await s.como(admin)
      await rpc(s, 'confirmar_devolucao', { p_item: item, p_data_devolucao: hojeMenos(0), p_solicitacao: pedidoDono })
      expect(await statusDe(s, 'itens', item)).toBe('devolvido')
      expect(await statusDe(s, 'solicitacoes', pedidoOutro)).toBe('rejeitada')

      // Saiu da busca pública, mas continua visível para a administração.
      await s.comoVisitante()
      expect(await s.consultar(`select id from public.buscar_itens()`)).toEqual([])
      await s.como(admin)
      expect(await rpc(s, 'listar_itens_admin', { p_status: 'devolvido' })).toHaveLength(1)

      // Notificações: dono recebeu aprovação e confirmação; o outro, o encerramento.
      await s.como(dono)
      const doDono = (await s.consultar<{ tipo: string }>(`select tipo from public.notificacoes`)).map((n) => n.tipo)
      expect(doDono).toEqual(
        expect.arrayContaining([
          'solicitacao_atualizada',
          'informacoes_solicitadas',
          'solicitacao_aprovada',
          'devolucao_confirmada',
        ]),
      )
      await s.como(outro)
      expect(await s.consultar(`select tipo from public.notificacoes`)).toEqual([{ tipo: 'solicitacao_rejeitada' }])

      // Histórico e auditoria.
      await s.como(dono)
      const linha = await rpc<{ status_novo: string; ator_nome: string | null }>(s, 'historico_entidade', {
        p_entidade: 'solicitacao',
        p_id: pedidoDono,
      })
      expect(linha.map((h) => h.status_novo)).toEqual([
        'pendente',
        'em_analise',
        'aguardando_informacoes',
        'em_analise',
        'aprovada',
      ])
      expect(linha.every((h) => h.ator_nome === null)).toBe(true)
      await s.como(admin)
      const acoes = (await rpc<{ acao: string }>(s, 'listar_auditoria')).map((a) => a.acao)
      expect(acoes).toEqual(
        expect.arrayContaining([
          'analisar_solicitacao',
          'pedir_informacoes',
          'aprovar_solicitacao',
          'confirmar_devolucao',
        ]),
      )
      const [{ entregue_por }] = await s.consultar(`select entregue_por from public.devolucoes`)
      expect(entregue_por).toBe(admin)
    })
  })

  it('rejeição exige motivo; revogar a aprovação devolve o objeto à busca', async () => {
    await emTransacao(async (s) => {
      const { admin, item, pedidoDono, pedidoOutro } = await cenario(s)
      await s.como(admin)
      expect((await falhaRpc(s, 'decidir_solicitacao', { p_id: pedidoOutro, p_aprovar: false })).hint).toBe(
        'dados_invalidos',
      )
      await rpc(s, 'decidir_solicitacao', {
        p_id: pedidoOutro,
        p_aprovar: false,
        p_motivo: 'Características não conferem.',
      })
      await rpc(s, 'decidir_solicitacao', { p_id: pedidoDono, p_aprovar: true })
      await rpc(s, 'revogar_aprovacao', { p_id: pedidoDono, p_motivo: 'Não compareceu em 15 dias.' })
      expect(await statusDe(s, 'itens', item)).toBe('publicado')
      expect(await statusDe(s, 'solicitacoes', pedidoDono)).toBe('rejeitada')
    })
  })

  it('devolução presencial exige o nome de quem recebeu e encerra pedidos em andamento', async () => {
    await emTransacao(async (s) => {
      const { admin, item, pedidoDono } = await cenario(s)
      await s.como(admin)
      expect((await falhaRpc(s, 'confirmar_devolucao', { p_item: item, p_data_devolucao: hojeMenos(0) })).hint).toBe(
        'dados_invalidos',
      )
      expect(
        (
          await falhaRpc(s, 'confirmar_devolucao', {
            p_item: item,
            p_data_devolucao: hojeMenos(-1),
            p_recebedor_nome: 'Carlos',
          })
        ).hint,
      ).toBe('dados_invalidos')
      await rpc(s, 'confirmar_devolucao', {
        p_item: item,
        p_data_devolucao: hojeMenos(0),
        p_recebedor_nome: 'Carlos (2º B)',
      })
      expect(await statusDe(s, 'itens', item)).toBe('devolvido')
      expect(await statusDe(s, 'solicitacoes', pedidoDono)).toBe('rejeitada')
      await s.como(admin)
      expect(
        (
          await falhaRpc(s, 'confirmar_devolucao', {
            p_item: item,
            p_data_devolucao: hojeMenos(0),
            p_recebedor_nome: 'De novo',
          })
        ).hint,
      ).toBe('estado_invalido')
    })
  })

  it('devolução por pedido exige pedido aprovado do mesmo objeto', async () => {
    await emTransacao(async (s) => {
      const { admin, item, pedidoDono } = await cenario(s)
      await s.como(admin)
      expect(
        (
          await falhaRpc(s, 'confirmar_devolucao', {
            p_item: item,
            p_data_devolucao: hojeMenos(0),
            p_solicitacao: pedidoDono,
          })
        ).hint,
      ).toBe('estado_invalido')
    })
  })
})

describe('somente a administração executa ações administrativas', () => {
  it('usuário comum recebe "sem permissão" em todas as funções administrativas', async () => {
    await emTransacao(async (s) => {
      const { dono, item, pedidoDono } = await cenario(s)
      const chamadas: [string, Record<string, unknown>][] = [
        ['analisar_solicitacao', { p_id: pedidoDono }],
        ['pedir_informacoes', { p_id: pedidoDono, p_mensagem: 'x' }],
        ['decidir_solicitacao', { p_id: pedidoDono, p_aprovar: true }],
        ['revogar_aprovacao', { p_id: pedidoDono, p_motivo: 'motivo longo' }],
        ['listar_solicitacoes_admin', {}],
        ['confirmar_devolucao', { p_item: item, p_data_devolucao: hojeMenos(0), p_recebedor_nome: 'Eu' }],
        ['moderar_item', { p_id: item, p_aprovar: true }],
        ['remover_item_admin', { p_id: item, p_motivo: 'motivo longo' }],
        ['arquivar_item_admin', { p_id: item, p_arquivar: true }],
        ['listar_itens_admin', {}],
        ['obter_item_admin', { p_id: item }],
        ['listar_denuncias_admin', {}],
        ['listar_usuarios_admin', {}],
        ['alterar_situacao_usuario', { p_id: dono, p_situacao: 'ativo' }],
        ['alterar_papel_usuario', { p_id: dono, p_papel: 'admin' }],
        ['listar_auditoria', {}],
        ['resumo_admin', {}],
      ]
      await s.como(dono)
      for (const [funcao, args] of chamadas) {
        expect((await falhaRpc(s, funcao, args)).hint, funcao).toBe('sem_permissao')
      }
      expect(await statusDe(s, 'itens', item)).toBe('publicado')
      const [{ papel }] = await s.consultar(`select papel from public.perfis where id = $1`, [dono])
      expect(papel).toBe('usuario')
    })
  })
})

describe('moderação de objetos', () => {
  it('aprova ou rejeita (com motivo) e avisa o autor; autor corrige e reenvia', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const autor = await s.criarUsuario()
      const a = await criarItem(s, autor, { p_tipo: 'encontrado' })
      const b = await criarItem(s, autor, { p_tipo: 'encontrado' })
      await s.como(admin)
      await rpc(s, 'moderar_item', { p_id: a, p_aprovar: true })
      expect((await falhaRpc(s, 'moderar_item', { p_id: b, p_aprovar: false })).hint).toBe('dados_invalidos')
      await rpc(s, 'moderar_item', { p_id: b, p_aprovar: false, p_motivo: 'A foto mostra um documento.' })
      expect((await falhaRpc(s, 'moderar_item', { p_id: a, p_aprovar: true })).hint).toBe('estado_invalido')

      await s.como(autor)
      const avisos = await s.consultar(`select titulo from public.notificacoes order by criado_em`)
      expect(avisos.map((n) => n.titulo)).toEqual(['Seu registro foi publicado', 'Seu registro precisa de ajustes'])
      const [itemB] = await s.consultar(`select status, motivo_status from public.itens where id = $1`, [b])
      expect(itemB).toEqual({ status: 'rejeitado', motivo_status: 'A foto mostra um documento.' })
      const { sql, params } = chamada('atualizar_item', {
        p_id: b,
        p_titulo: 'Garrafa azul',
        p_descricao: 'Garrafa encontrada na cantina.',
        p_categoria_id: 2,
        p_local_id: 3,
        p_data_ocorrencia: hojeMenos(2),
        p_cor: 'azul',
      })
      await s.consultar(sql, params)
      expect(await statusDe(s, 'itens', b)).toBe('em_moderacao')
    })
  })

  it('remoção administrativa encerra pedidos; não remove objeto aguardando retirada', async () => {
    await emTransacao(async (s) => {
      const { admin, item, pedidoDono, pedidoOutro } = await cenario(s)
      await s.como(admin)
      await rpc(s, 'decidir_solicitacao', { p_id: pedidoDono, p_aprovar: true })
      expect((await falhaRpc(s, 'remover_item_admin', { p_id: item, p_motivo: 'Anúncio duplicado.' })).hint).toBe(
        'estado_invalido',
      )
      await rpc(s, 'revogar_aprovacao', { p_id: pedidoDono, p_motivo: 'Revisão do caso.' })
      await rpc(s, 'remover_item_admin', { p_id: item, p_motivo: 'Anúncio duplicado.' })
      expect(await statusDe(s, 'itens', item)).toBe('removido')
      expect(await statusDe(s, 'solicitacoes', pedidoOutro)).toBe('rejeitada')
    })
  })

  it('arquiva e restaura, encerrando pedidos ao arquivar', async () => {
    await emTransacao(async (s) => {
      const { admin, item, pedidoDono } = await cenario(s)
      await s.como(admin)
      await rpc(s, 'arquivar_item_admin', { p_id: item, p_arquivar: true })
      expect(await statusDe(s, 'itens', item)).toBe('arquivado')
      expect(await statusDe(s, 'solicitacoes', pedidoDono)).toBe('rejeitada')
      await s.como(admin)
      await rpc(s, 'arquivar_item_admin', { p_id: item, p_arquivar: false })
      expect(await statusDe(s, 'itens', item)).toBe('publicado')
    })
  })
})

describe('denúncias', () => {
  it('não expõe o denunciante e permite remover o anúncio quando procedente', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, outro, item } = await cenario(s)
      await s.como(dono)
      await rpc(s, 'denunciar_item', { p_item: item, p_motivo: 'duplicado' })
      expect((await falhaRpc(s, 'denunciar_item', { p_item: item, p_motivo: 'duplicado' })).hint).toBe('conflito')

      await s.como(outro)
      expect(await s.consultar(`select id from public.denuncias`)).toEqual([])
      expect((await falhaRpc(s, 'denunciar_item', { p_item: item, p_motivo: 'outro' })).hint).toBe('dados_invalidos')
      await rpc(s, 'denunciar_item', { p_item: item, p_motivo: 'outro', p_detalhes: 'Parece ser a mesma garrafa.' })

      await s.como(admin)
      const lista = await rpc<{ id: string; denuncias_do_item: string }>(s, 'listar_denuncias_admin')
      expect(lista).toHaveLength(2)
      expect(Object.keys(lista[0])).not.toContain('denunciante_id')
      expect(lista[0].denuncias_do_item).toBe('2')

      await rpc(s, 'moderar_denuncia', {
        p_id: lista[0].id,
        p_procedente: true,
        p_decisao: 'Anúncio duplicado.',
        p_remover_item: true,
      })
      expect(await statusDe(s, 'itens', item)).toBe('removido')
      const restantes = await s.consultar(`select status from public.denuncias`)
      expect(restantes.every((d) => d.status === 'procedente')).toBe(true)

      await s.como(dono)
      expect(
        (await s.consultar(`select titulo from public.notificacoes where tipo = 'aviso_admin'`)).map((n) => n.titulo),
      ).toContain('Sua denúncia foi analisada')
    })
  })

  it('não permite denunciar o próprio registro nem remover sem procedência', async () => {
    await emTransacao(async (s) => {
      const { admin, dono, item } = await cenario(s)
      await s.como(admin)
      expect((await falhaRpc(s, 'denunciar_item', { p_item: item, p_motivo: 'duplicado' })).hint).toBe(
        'estado_invalido',
      )
      await s.como(dono)
      const [{ denunciar_item: id }] = await rpc<{ denunciar_item: string }>(s, 'denunciar_item', {
        p_item: item,
        p_motivo: 'informacao_incorreta',
      })
      await s.como(admin)
      expect(
        (
          await falhaRpc(s, 'moderar_denuncia', {
            p_id: id,
            p_procedente: false,
            p_decisao: 'Sem problemas.',
            p_remover_item: true,
          })
        ).hint,
      ).toBe('dados_invalidos')
      await rpc(s, 'moderar_denuncia', { p_id: id, p_procedente: false, p_decisao: 'Informações corretas.' })
      expect(await statusDe(s, 'itens', item)).toBe('publicado')
    })
  })
})

describe('gestão de usuários', () => {
  it('aprova contas pendentes, desativa com motivo e registra auditoria', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      await s.consultar(`update public.configuracoes set exige_aprovacao_cadastro = true`)
      const novo = await s.criarUsuario()
      await s.como(admin)
      expect((await rpc(s, 'resumo_admin'))[0].resumo_admin).toMatchObject({ contas_pendentes: 1 })
      await rpc(s, 'alterar_situacao_usuario', { p_id: novo, p_situacao: 'ativo' })
      expect((await falhaRpc(s, 'alterar_situacao_usuario', { p_id: novo, p_situacao: 'desativado' })).hint).toBe(
        'dados_invalidos',
      )
      await rpc(s, 'alterar_situacao_usuario', {
        p_id: novo,
        p_situacao: 'desativado',
        p_motivo: 'Uso indevido da plataforma.',
      })
      const auditoria = await s.consultar(
        `select acao, detalhes->>'para' as para from public.auditoria where entidade = 'perfis' order by id`,
      )
      expect(auditoria).toEqual([
        { acao: 'alterar_situacao_usuario', para: 'ativo' },
        { acao: 'alterar_situacao_usuario', para: 'desativado' },
      ])
    })
  })

  it('não permite alterar o próprio acesso nem deixar a escola sem administrador', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const aluno = await s.criarUsuario()
      await s.como(admin)
      expect((await falhaRpc(s, 'alterar_papel_usuario', { p_id: admin, p_papel: 'usuario' })).hint).toBe(
        'estado_invalido',
      )
      expect(
        (
          await falhaRpc(s, 'alterar_situacao_usuario', {
            p_id: admin,
            p_situacao: 'desativado',
            p_motivo: 'teste teste',
          })
        ).hint,
      ).toBe('estado_invalido')
      await rpc(s, 'alterar_papel_usuario', { p_id: aluno, p_papel: 'admin' })
      await s.como(aluno)
      expect(await rpc(s, 'resumo_admin')).toHaveLength(1)
      await rpc(s, 'alterar_papel_usuario', { p_id: admin, p_papel: 'usuario' })
      // aluno agora é o único admin: ninguém pode removê-lo (nem ele mesmo).
      expect((await falhaRpc(s, 'alterar_papel_usuario', { p_id: aluno, p_papel: 'usuario' })).hint).toBe(
        'estado_invalido',
      )
    })
  })
})

describe('histórico de objetos', () => {
  it('autor vê a linha do tempo sem nomes; outros usuários não veem nada; admin vê quem fez', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true, nome: 'Secretaria' })
      const autor = await s.criarUsuario()
      const outro = await s.criarUsuario()
      const item = await criarItem(s, autor, { p_tipo: 'encontrado' })
      await s.como(admin)
      await rpc(s, 'moderar_item', { p_id: item, p_aprovar: true })
      const doAdmin = await rpc(s, 'historico_entidade', { p_entidade: 'item', p_id: item })
      expect(doAdmin.map((h) => [h.status_novo, h.ator_nome])).toEqual([
        ['em_moderacao', 'Pessoa de Teste'],
        ['publicado', 'Secretaria'],
      ])
      await s.como(autor)
      const doAutor = await rpc(s, 'historico_entidade', { p_entidade: 'item', p_id: item })
      expect(doAutor.map((h) => [h.status_novo, h.ator_nome, h.motivo])).toEqual([
        ['em_moderacao', null, null],
        ['publicado', null, 'Aprovado na moderação'],
      ])
      await s.como(outro)
      expect(await rpc(s, 'historico_entidade', { p_entidade: 'item', p_id: item })).toEqual([])
    })
  })
})
