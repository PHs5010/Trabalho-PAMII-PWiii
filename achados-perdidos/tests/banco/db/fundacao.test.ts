import { describe, expect, it } from 'vitest'
import { CORES } from '@/lib/constantes'
import { emTransacao, type Sessao } from './auxiliares'

async function criarItem(s: Sessao, autor: string, extra: Record<string, unknown> = {}) {
  await s.comoSistema()
  const campos = {
    tipo: 'encontrado',
    titulo: 'Garrafa térmica azul',
    descricao_publica: 'Garrafa térmica encontrada perto da cantina.',
    categoria_id: 2,
    local_id: 3,
    data_ocorrencia: '2026-10-20',
    cor: 'azul',
    status: 'em_moderacao',
    criado_por: autor,
    ...extra,
  }
  const chaves = Object.keys(campos)
  const [{ id }] = await s.consultar<{ id: string }>(
    `insert into public.itens (${chaves.join(', ')}) values (${chaves.map((_, i) => `$${i + 1}`).join(', ')}) returning id`,
    Object.values(campos),
  )
  return id
}

describe('estrutura do banco', () => {
  it('todas as tabelas do esquema public têm RLS habilitado', async () => {
    await emTransacao(async (s) => {
      const semRls = await s.consultar(
        `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
      )
      expect(semRls).toEqual([])
    })
  })

  it('papéis da API só executam as funções explicitamente liberadas', async () => {
    await emTransacao(async (s) => {
      const liberadas = async (papel: string) =>
        (
          await s.consultar<{ funcao: string }>(
            `select distinct p.proname as funcao from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and has_function_privilege($1, p.oid, 'execute') order by 1`,
            [papel],
          )
        )
          .map((l) => l.funcao)
          .sort()

      const publicas = [
        'buscar_itens',
        'cores_validas',
        'eh_admin',
        'estatisticas_publicas',
        'f_unaccent',
        'item_do_caminho',
        'obter_item',
        'pode_ver_imagem',
        'usuario_ativo',
      ]
      expect(await liberadas('anon')).toEqual([...publicas].sort())
      expect(await liberadas('authenticated')).toEqual(
        [
          ...publicas,
          'atualizar_item',
          'criar_item',
          'marcar_item_recuperado',
          'pode_enviar_imagem',
          'pode_remover_imagem',
          'registrar_imagem',
          'remover_imagem',
          'remover_meu_item',
          // Fase 4 — usuário
          'solicitar_recuperacao',
          'cancelar_solicitacao',
          'responder_solicitacao',
          'minhas_solicitacoes',
          'obter_solicitacao',
          'denunciar_item',
          'historico_entidade',
          // Fase 4 — administração (cada uma chama exigir_admin)
          'analisar_solicitacao',
          'pedir_informacoes',
          'decidir_solicitacao',
          'revogar_aprovacao',
          'listar_solicitacoes_admin',
          'confirmar_devolucao',
          'moderar_item',
          'remover_item_admin',
          'arquivar_item_admin',
          'listar_itens_admin',
          'obter_item_admin',
          'listar_denuncias_admin',
          'moderar_denuncia',
          'listar_usuarios_admin',
          'alterar_situacao_usuario',
          'alterar_papel_usuario',
          'listar_auditoria',
          'resumo_admin',
          // Fase 5
          'sugerir_correspondencias',
          'indicadores_admin',
          'relatorio_itens_admin',
          'campos_extras_validos',
          'obter_configuracoes_admin',
          'atualizar_configuracoes',
          'aplicar_retencao',
          'exportar_meus_dados',
          'excluir_minha_conta',
          // Conversas protegidas (as de administração chamam exigir_admin)
          'iniciar_conversa',
          'enviar_mensagem_conversa',
          'marcar_conversa_lida',
          'encerrar_conversa',
          'denunciar_mensagem',
          'minhas_conversas',
          'minha_conversa_do_item',
          'conversa_disponivel',
          'obter_conversa',
          'listar_conversas_admin',
          'ocultar_mensagem',
          'dispensar_denuncias_conversa',
          'bloquear_conversa',
        ].sort(),
      )
    })
  })

  it('a lista de cores do front-end é a mesma aceita pelo banco', async () => {
    await emTransacao(async (s) => {
      const [{ cores }] = await s.consultar<{ cores: string[] }>('select public.cores_validas() as cores')
      expect(cores).toEqual(CORES.map((c) => c.valor))
    })
  })
})

describe('cadastro de usuários', () => {
  it('cria perfil ativo com papel "usuario" mesmo se os metadados pedirem admin', async () => {
    await emTransacao(async (s) => {
      const id = await s.criarUsuario({ nome: 'Ana', metadados: { papel: 'admin', vinculo: 'funcionario' } })
      const [perfil] = await s.consultar(`select nome, papel, situacao, vinculo from public.perfis where id = $1`, [id])
      expect(perfil).toEqual({ nome: 'Ana', papel: 'usuario', situacao: 'ativo', vinculo: 'funcionario' })
    })
  })

  it('recusa e-mail fora do domínio institucional', async () => {
    await emTransacao(async (s) => {
      await s.comoSistema()
      const erro = await s.falha(`insert into auth.users (email) values ('alguem@gmail.com')`)
      expect(erro.hint).toBe('dominio_nao_permitido')
    })
  })

  it('aceita domínio com letras maiúsculas e exceções individuais configuradas', async () => {
    await emTransacao(async (s) => {
      await s.criarUsuario({ email: 'Maria@ALUNO.cps.sp.gov.br' })
      await s.consultar(`update public.configuracoes set emails_permitidos = array['diretora@escola.org']`)
      await s.criarUsuario({ email: 'diretora@escola.org' })
    })
  })

  it('cria conta pendente quando a escola exige aprovação', async () => {
    await emTransacao(async (s) => {
      await s.comoSistema()
      await s.consultar(`update public.configuracoes set exige_aprovacao_cadastro = true`)
      const id = await s.criarUsuario()
      const [perfil] = await s.consultar(`select situacao from public.perfis where id = $1`, [id])
      expect(perfil.situacao).toBe('pendente')
    })
  })
})

describe('perfis e permissões', () => {
  it('usuário não consegue se promover a administrador nem reativar a conta', async () => {
    await emTransacao(async (s) => {
      const id = await s.criarUsuario()
      await s.como(id)
      expect((await s.falha(`update public.perfis set papel = 'admin' where id = $1`, [id])).code).toBe('42501')
      expect((await s.falha(`update public.perfis set situacao = 'ativo' where id = $1`, [id])).code).toBe('42501')
      await s.consultar(`update public.perfis set nome = 'Nome Novo' where id = $1`, [id])
      const [perfil] = await s.consultar(`select nome, papel from public.perfis where id = $1`, [id])
      expect(perfil).toEqual({ nome: 'Nome Novo', papel: 'usuario' })
    })
  })

  it('usuário vê apenas o próprio perfil; admin vê todos; visitante nenhum', async () => {
    await emTransacao(async (s) => {
      const a = await s.criarUsuario()
      const b = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })

      await s.como(a)
      expect(await s.consultar(`select id from public.perfis`)).toEqual([{ id: a }])
      expect(await s.consultar(`update public.perfis set nome = 'Invasor' where id = $1 returning id`, [b])).toEqual([])

      await s.como(admin)
      const ids = (await s.consultar<{ id: string }>(`select id from public.perfis`)).map((p) => p.id)
      expect(ids).toEqual(expect.arrayContaining([a, b, admin]))

      await s.comoVisitante()
      expect((await s.falha(`select * from public.perfis`)).code).toBe('42501')
    })
  })

  it('conta desativada perde o status de admin e não altera o perfil', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      await s.consultar(`update public.perfis set situacao = 'desativado' where id = $1`, [admin])
      await s.como(admin)
      const [{ eh_admin }] = await s.consultar(`select public.eh_admin()`)
      expect(eh_admin).toBe(false)
      expect(await s.consultar(`update public.perfis set nome = 'X Y' where id = $1 returning id`, [admin])).toEqual([])
    })
  })

  it('configurações públicas não expõem a lista de e-mails liberados', async () => {
    await emTransacao(async (s) => {
      await s.comoVisitante()
      const [config] = await s.consultar(`select dominios_permitidos, local_retirada from public.configuracoes`)
      expect(config.dominios_permitidos).toEqual(['aluno.cps.sp.gov.br'])
      expect((await s.falha(`select emails_permitidos from public.configuracoes`)).code).toBe('42501')
    })
  })
})

describe('objetos, transições e histórico', () => {
  it('rejeita cor inválida e data futura', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      await s.comoSistema()
      await s.consultar('savepoint a')
      await expect(criarItem(s, autor, { cor: 'fúcsia' })).rejects.toThrow(/itens_cor_check/)
      await s.consultar('rollback to savepoint a')
      await expect(criarItem(s, autor, { data_ocorrencia: '2999-01-01' })).rejects.toThrow(/itens_data_nao_futura/)
      await s.consultar('rollback to savepoint a')
    })
  })

  it('bloqueia transição inválida e registra histórico das válidas', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const item = await criarItem(s, autor)
      const erro = await s.falha(`update public.itens set status = 'devolvido' where id = $1`, [item])
      expect(erro.hint).toBe('transicao_invalida')

      await s.consultar(`select set_config('app.motivo', 'Conferido pela secretaria', true)`)
      await s.consultar(`update public.itens set status = 'publicado' where id = $1`, [item])
      const historico = await s.consultar(
        `select status_anterior, status_novo, motivo from public.historico_status
         where entidade = 'item' and entidade_id = $1 order by id`,
        [item],
      )
      expect(historico).toEqual([
        { status_anterior: null, status_novo: 'em_moderacao', motivo: null },
        { status_anterior: 'em_moderacao', status_novo: 'publicado', motivo: 'Conferido pela secretaria' },
      ])
    })
  })

  it('usuário lê só os próprios objetos e nunca escreve direto na tabela', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const outro = await s.criarUsuario()
      const item = await criarItem(s, autor)

      await s.como(outro)
      expect(await s.consultar(`select id from public.itens`)).toEqual([])
      expect((await s.falha(`update public.itens set titulo = 'Alterado' where id = $1`, [item])).code).toBe('42501')
      expect((await s.falha(`delete from public.itens where id = $1`, [item])).code).toBe('42501')

      await s.como(autor)
      expect(await s.consultar(`select id from public.itens`)).toEqual([{ id: item }])
      expect((await s.falha(`update public.itens set status = 'publicado' where id = $1`, [item])).code).toBe('42501')
    })
  })

  it('características ocultas só são visíveis ao autor e à administração', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const outro = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })
      const item = await criarItem(s, autor, { status: 'em_moderacao' })
      await s.consultar(
        `insert into public.itens_detalhes_privados (item_id, caracteristicas_identificacao) values ($1, 'adesivo de gato')`,
        [item],
      )
      await s.consultar(`update public.itens set status = 'publicado' where id = $1`, [item])

      await s.como(outro)
      expect(await s.consultar(`select * from public.itens_detalhes_privados`)).toEqual([])
      await s.comoVisitante()
      expect((await s.falha(`select * from public.itens_detalhes_privados`)).code).toBe('42501')
      await s.como(autor)
      expect(
        await s.consultar(`select caracteristicas_identificacao from public.itens_detalhes_privados`),
      ).toHaveLength(1)
      await s.como(admin)
      expect(
        await s.consultar(`select caracteristicas_identificacao from public.itens_detalhes_privados`),
      ).toHaveLength(1)
    })
  })
})

describe('auditoria e tabelas administrativas', () => {
  it('somente admin altera categorias, e a alteração é auditada', async () => {
    await emTransacao(async (s) => {
      const usuario = await s.criarUsuario()
      const admin = await s.criarUsuario({ admin: true })

      await s.como(usuario)
      expect((await s.falha(`insert into public.categorias (nome, slug) values ('Nova', 'nova')`)).code).toBe('42501')
      expect(await s.consultar(`update public.categorias set nome = 'X' where id = 1 returning id`)).toEqual([])
      expect(await s.consultar(`select * from public.auditoria`)).toEqual([])
      expect((await s.falha(`delete from public.categorias where id = 1`)).code).toBe('42501')

      await s.como(admin)
      await s.consultar(`update public.categorias set nome = 'Roupas' where id = 1`)
      const registros = await s.consultar(
        `select ator_id, acao from public.auditoria where entidade = 'categorias' and ator_id is not null`,
      )
      expect(registros).toEqual([{ ator_id: admin, acao: 'update_categorias' }])
      expect((await s.falha(`delete from public.auditoria`)).code).toBe('42501')
    })
  })
})

describe('notificações', () => {
  it('cada usuário vê e marca como lidas apenas as próprias', async () => {
    await emTransacao(async (s) => {
      const a = await s.criarUsuario()
      const b = await s.criarUsuario()
      await s.comoSistema()
      await s.consultar(`select public.notificar($1, 'aviso_admin', 'Olá', 'Mensagem de teste')`, [a])

      await s.como(b)
      expect(await s.consultar(`select id from public.notificacoes`)).toEqual([])
      expect(await s.consultar(`update public.notificacoes set lida_em = now() returning id`)).toEqual([])
      expect(
        (await s.falha(`select public.notificar($1, 'aviso_admin', 'Falsa', 'Notificação forjada')`, [a])).code,
      ).toBe('42501')
      expect((await s.falha(`update public.notificacoes set mensagem = 'X'`)).code).toBe('42501')

      await s.como(a)
      const lidas = await s.consultar(`update public.notificacoes set lida_em = now() returning titulo`)
      expect(lidas).toEqual([{ titulo: 'Olá' }])
    })
  })
})

describe('armazenamento de imagens', () => {
  it('valida o formato do caminho', async () => {
    await emTransacao(async (s) => {
      const id = '6f1c2b8e-3a4d-4e5f-8a9b-0c1d2e3f4a5b'
      const casos: [string, string | null][] = [
        [`itens/${id}/foto-1.webp`, id],
        [`itens/${id}/../x.webp`, null],
        [`itens/${id}/foto.exe`, null],
        [`outro/${id}/foto.png`, null],
        [`itens/${id}/sub/foto.png`, null],
      ]
      for (const [caminho, esperado] of casos) {
        const [{ item }] = await s.consultar(`select public.item_do_caminho($1) as item`, [caminho])
        expect(item, caminho).toBe(esperado)
      }
    })
  })

  it('só o autor envia imagens (até 3) e o público só vê imagens de objetos publicados', async () => {
    await emTransacao(async (s) => {
      const autor = await s.criarUsuario()
      const outro = await s.criarUsuario()
      const item = await criarItem(s, autor)
      const inserir = `insert into storage.objects (bucket_id, name) values ('item-imagens', $1)`

      await s.como(outro)
      expect((await s.falha(inserir, [`itens/${item}/a.webp`])).code).toBe('42501')

      await s.como(autor)
      for (const nome of ['a', 'b', 'c']) await s.consultar(inserir, [`itens/${item}/${nome}.webp`])
      expect((await s.falha(inserir, [`itens/${item}/d.webp`])).code).toBe('42501')

      await s.comoVisitante()
      expect(await s.consultar(`select name from storage.objects`)).toEqual([])
      await s.comoSistema()
      await s.consultar(`update public.itens set status = 'publicado' where id = $1`, [item])
      await s.comoVisitante()
      expect(await s.consultar(`select name from storage.objects`)).toHaveLength(3)
      expect(await s.consultar(`delete from storage.objects returning name`)).toEqual([])
    })
  })
})
