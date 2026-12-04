import { describe, expect, it } from 'vitest'
import { emTransacao, type Sessao } from './auxiliares'
import { chamada, criarItem, definirStatus } from './fabricas'

const CONFIG = {
  p_nome_instituicao: 'ETEC Exemplo',
  p_dominios_permitidos: ['Aluno.CPS.sp.gov.br', ' cps.sp.gov.br ', 'cps.sp.gov.br'],
  p_emails_permitidos: ['Diretora@Escola.org'],
  p_exige_aprovacao_cadastro: true,
  p_moderar_perdidos: true,
  p_permitir_registro_encontrado: false,
  p_local_retirada: 'Coordenação',
  p_instrucoes_retirada: 'Traga a carteirinha.',
  p_dias_retencao: 60,
  p_limite_itens_dia: 5,
  p_limite_solicitacoes_ativas: 3,
  p_contato_email: ' Secretaria@Escola.org ',
  p_contato_telefone: '(11) 3333-4444',
  p_horario_atendimento: 'Segunda a sexta, 7h às 17h',
  p_endereco: ' Rua Exemplo, 100 - Centro ',
}

async function rpc(s: Sessao, funcao: string, args: Record<string, unknown>) {
  const { sql, params } = chamada(funcao, args)
  return s.consultar(sql, params)
}
async function falha(s: Sessao, funcao: string, args: Record<string, unknown>) {
  const { sql, params } = chamada(funcao, args)
  return s.falha(sql, params)
}

describe('configurações', () => {
  it('admin atualiza (normalizando listas) e a alteração é auditada; usuário comum não', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const aluno = await s.criarUsuario()
      await s.como(aluno)
      expect((await falha(s, 'atualizar_configuracoes', CONFIG)).hint).toBe('sem_permissao')
      expect((await s.falha(`select public.obter_configuracoes_admin()`)).hint).toBe('sem_permissao')

      await s.como(admin)
      await rpc(s, 'atualizar_configuracoes', CONFIG)
      const [c] = await s.consultar(`select (public.obter_configuracoes_admin()).*`)
      expect(c).toMatchObject({
        dominios_permitidos: ['aluno.cps.sp.gov.br', 'cps.sp.gov.br'],
        emails_permitidos: ['diretora@escola.org'],
        exige_aprovacao_cadastro: true,
        local_retirada: 'Coordenação',
        dias_retencao: 60,
        contato_email: 'secretaria@escola.org',
        contato_telefone: '(11) 3333-4444',
      })
      // O contato é público: visitantes (anon) leem as colunas de contato.
      await s.comoVisitante()
      const [pub] = await s.consultar(
        `select contato_email, contato_telefone, horario_atendimento, endereco, nome_instituicao from public.configuracoes where id = 1`,
      )
      expect(pub.horario_atendimento).toBe('Segunda a sexta, 7h às 17h')
      expect(pub.endereco).toBe('Rua Exemplo, 100 - Centro')
      expect(pub.nome_instituicao).toBe('ETEC Exemplo')
      await s.como(admin)
      expect(
        await s.consultar(`select acao from public.auditoria where acao = 'update_configuracoes' and ator_id = $1`, [
          admin,
        ]),
      ).toHaveLength(1)
      // Nova regra vale para cadastros futuros.
      const novo = await s.criarUsuario({ email: 'func@cps.sp.gov.br' })
      const [p] = await s.consultar(`select situacao from public.perfis where id = $1`, [novo])
      expect(p.situacao).toBe('pendente')
    })
  })

  it('rejeita domínio com @, e-mail inválido e valores fora dos limites', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      await s.como(admin)
      expect(
        (await falha(s, 'atualizar_configuracoes', { ...CONFIG, p_dominios_permitidos: ['@escola.br'] })).hint,
      ).toBe('dados_invalidos')
      expect((await falha(s, 'atualizar_configuracoes', { ...CONFIG, p_emails_permitidos: ['sem-arroba'] })).hint).toBe(
        'dados_invalidos',
      )
      expect((await falha(s, 'atualizar_configuracoes', { ...CONFIG, p_dias_retencao: 1 })).code).toBe('23514')
      expect((await falha(s, 'atualizar_configuracoes', { ...CONFIG, p_contato_email: 'secretaria' })).hint).toBe(
        'dados_invalidos',
      )
      expect((await falha(s, 'atualizar_configuracoes', { ...CONFIG, p_contato_telefone: 'ramal 2' })).hint).toBe(
        'dados_invalidos',
      )
      expect((await falha(s, 'atualizar_configuracoes', { ...CONFIG, p_endereco: 'x'.repeat(201) })).hint).toBe(
        'dados_invalidos',
      )
    })
  })
})

describe('categorias', () => {
  it('valida a estrutura dos campos específicos', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      await s.como(admin)
      await s.consultar(
        `insert into public.categorias (nome, slug, campos_extras) values ('Instrumentos', 'instrumentos', $1)`,
        [JSON.stringify([{ chave: 'tipo_instrumento', rotulo: 'Tipo de instrumento', max: 40 }])],
      )
      for (const invalido of [
        [{ chave: 'Com Espaço', rotulo: 'X X', max: 10 }],
        [{ chave: 'a', rotulo: 'A a', max: 999 }],
        [
          { chave: 'a', rotulo: 'A a', max: 10 },
          { chave: 'a', rotulo: 'B b', max: 10 },
        ],
      ]) {
        const erro = await s.falha(`update public.categorias set campos_extras = $1 where slug = 'instrumentos'`, [
          JSON.stringify(invalido),
        ])
        expect(erro.code).toBe('23514')
      }
    })
  })
})

describe('retenção', () => {
  it('arquiva anúncios vencidos sem pedidos em andamento e registra auditoria', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const aluno = await s.criarUsuario()
      const velho = await criarItem(s, admin, { p_tipo: 'encontrado' })
      const comPedido = await criarItem(s, admin, { p_tipo: 'encontrado' })
      const novo = await criarItem(s, admin, { p_tipo: 'encontrado' })
      await s.comoSistema()
      await s.consultar(`update public.itens set publicado_em = now() - interval '120 days' where id = any($1)`, [
        [velho, comPedido],
      ])
      await s.como(aluno)
      await rpc(s, 'solicitar_recuperacao', {
        p_item: comPedido,
        p_justificativa: 'É minha, perdi no pátio.',
        p_caracteristicas: 'Adesivo na base.',
      })
      await s.como(admin)
      expect(await s.consultar(`select public.aplicar_retencao() as n`)).toEqual([{ n: 1 }])
      await s.comoSistema()
      const status = await s.consultar(`select id, status from public.itens where id = any($1)`, [
        [velho, comPedido, novo],
      ])
      expect(Object.fromEntries(status.map((r) => [r.id, r.status]))).toEqual({
        [velho]: 'arquivado',
        [comPedido]: 'publicado',
        [novo]: 'publicado',
      })
    })
  })
})

describe('LGPD', () => {
  it('exporta somente os dados do próprio titular', async () => {
    await emTransacao(async (s) => {
      const a = await s.criarUsuario({ nome: 'Titular A' })
      const b = await s.criarUsuario({ nome: 'Pessoa B' })
      await criarItem(s, a, { p_caracteristicas: 'meu-detalhe' })
      await criarItem(s, b, { p_caracteristicas: 'detalhe-de-b' })
      await s.como(a)
      const [{ dados }] = await s.consultar<{ dados: Record<string, unknown> }>(
        `select public.exportar_meus_dados() as dados`,
      )
      const texto = JSON.stringify(dados)
      expect(texto).toContain('Titular A')
      expect(texto).toContain('meu-detalhe')
      expect(texto).not.toContain('Pessoa B')
      expect(texto).not.toContain('detalhe-de-b')
    })
  })

  it('excluir a conta anonimiza o perfil, libera o e-mail, encerra pendências e preserva o histórico', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const aluno = await s.criarUsuario({ email: 'saindo@aluno.cps.sp.gov.br', nome: 'Aluno Saindo' })
      const perdido = await criarItem(s, aluno)
      const encontradoPeloAluno = await criarItem(s, aluno, { p_tipo: 'encontrado' })
      await definirStatus(s, encontradoPeloAluno, 'publicado')
      const objeto = await criarItem(s, admin, { p_tipo: 'encontrado' })
      await s.como(aluno)
      const [{ solicitar_recuperacao: pedido }] = (await rpc(s, 'solicitar_recuperacao', {
        p_item: objeto,
        p_justificativa: 'É minha, perdi no pátio.',
        p_caracteristicas: 'Adesivo na base.',
      })) as { solicitar_recuperacao: string }[]
      await s.como(admin)
      await s.consultar(`select public.decidir_solicitacao($1, true)`, [pedido])

      await s.como(aluno)
      expect((await s.falha(`select public.excluir_minha_conta('sim')`)).hint).toBe('dados_invalidos')
      await s.consultar(`select public.excluir_minha_conta('EXCLUIR')`)

      await s.comoSistema()
      const [perfil] = await s.consultar(
        `select nome, email, situacao, anonimizado_em is not null as anon from public.perfis where id = $1`,
        [aluno],
      )
      expect(perfil).toEqual({ nome: 'Conta removida', email: null, situacao: 'desativado', anon: true })
      const [usuario] = await s.consultar(`select email from auth.users where id = $1`, [aluno])
      expect(usuario.email).toBe(`removido-${aluno}@removido.invalid`)
      const status = await s.consultar(`select id, status from public.itens where id = any($1)`, [
        [perdido, encontradoPeloAluno, objeto],
      ])
      expect(Object.fromEntries(status.map((r) => [r.id, r.status]))).toEqual({
        [perdido]: 'removido',
        [encontradoPeloAluno]: 'publicado',
        [objeto]: 'publicado',
      })
      const [ped] = await s.consultar(`select status from public.solicitacoes where id = $1`, [pedido])
      expect(ped.status).toBe('rejeitada')
      expect(await s.consultar(`select id from public.notificacoes where usuario_id = $1`, [aluno])).toEqual([])
      // O e-mail original pode ser cadastrado de novo.
      await s.criarUsuario({ email: 'saindo@aluno.cps.sp.gov.br' })
      // Conta desativada não age mais.
      await s.como(aluno)
      const { sql, params } = chamada('criar_item', {
        p_id: crypto.randomUUID(),
        p_tipo: 'perdido',
        p_titulo: 'Teste',
        p_descricao: 'Descrição longa',
        p_categoria_id: 2,
        p_local_id: 3,
        p_data_ocorrencia: '2026-11-01',
        p_cor: 'azul',
        p_consentimento: true,
      })
      expect((await s.falha(sql, params)).hint).toBe('conta_inativa')
    })
  })

  it('o único administrador não pode excluir a própria conta', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      await s.como(admin)
      expect((await s.falha(`select public.excluir_minha_conta('EXCLUIR')`)).hint).toBe('estado_invalido')
    })
  })
})
