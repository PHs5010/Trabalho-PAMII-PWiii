import { describe, expect, it } from 'vitest'
import { emTransacao, type Sessao } from './auxiliares'
import { chamada, criarItem, definirStatus } from './fabricas'

async function rpc<T = Record<string, unknown>>(s: Sessao, funcao: string, args: Record<string, unknown> = {}) {
  const { sql, params } = chamada(funcao, args)
  return s.consultar<T & Record<string, unknown>>(sql, params)
}

async function falhaRpc(s: Sessao, funcao: string, args: Record<string, unknown> = {}) {
  const { sql, params } = chamada(funcao, args)
  return s.falha(sql, params)
}

async function valor<T>(s: Sessao, funcao: string, args: Record<string, unknown> = {}) {
  const [linha] = await rpc(s, funcao, args)
  return linha[funcao] as T
}

type Conversa = {
  meu_papel: string
  situacao: string
  autor_nome: string
  interessado_nome: string
  mensagens: { id: string; texto: string | null; minha: boolean; lado: string; oculta: boolean }[]
  administracao: null | { autor: { email: string }; denuncias: { status: string }[] }
}

/** Ana perdeu um estojo (anúncio publicado); Bruno acha que encontrou. */
async function cenario(s: Sessao) {
  const admin = await s.criarUsuario({ admin: true, nome: 'Secretaria Acadêmica' })
  const ana = await s.criarUsuario({ nome: 'Ana Beatriz Rocha', email: 'ana.rocha@aluno.cps.sp.gov.br' })
  const bruno = await s.criarUsuario({ nome: 'Bruno Henrique Lima' })
  const curioso = await s.criarUsuario({ nome: 'Carlos Curioso' })
  const item = await criarItem(s, ana, { p_titulo: 'Estojo preto' })
  await definirStatus(s, item, 'publicado')
  return { admin, ana, bruno, curioso, item }
}

describe('filtro de contatos pessoais', () => {
  it('detecta telefone, e-mail, links e redes sociais, sem barrar frases comuns', async () => {
    await emTransacao(async (s) => {
      await s.comoSistema()
      const casos: [string, string | null][] = [
        ['Me chama no 11 98765-4321', 'telefone'],
        ['(11) 9 8765 4321', 'telefone'],
        ['meu email é ana.rocha@gmail.com', 'e-mail'],
        ['olha https://exemplo.org/foto', 'link'],
        ['entra em www.site.com.br', 'link'],
        ['segue lá @ana.rocha_', 'rede social'],
        ['me chama no zap', 'rede social'],
        ['tenta pelo Instagram', 'rede social'],
        ['Achei perto da sala 12 no dia 03/12/2025 às 10h30', null],
        ['Deixei na secretaria hoje de manhã, obrigado!', null],
        ['O estojo tem 3 canetas e 2 lápis', null],
      ]
      for (const [texto, esperado] of casos) {
        const [{ contato_proibido }] = await s.consultar<{ contato_proibido: string | null }>(
          'select public.contato_proibido($1)',
          [texto],
        )
        expect(contato_proibido, texto).toBe(esperado)
      }
    })
  })
})

describe('conversas protegidas', () => {
  it('aluno escreve para quem perdeu; cada lado vê só o primeiro nome; o outro lado é avisado', async () => {
    await emTransacao(async (s) => {
      const { ana, bruno, item } = await cenario(s)
      await s.como(bruno)
      expect(await valor<boolean>(s, 'conversa_disponivel', { p_item: item })).toBe(true)
      const id = await valor<string>(s, 'iniciar_conversa', { p_item: item, p_texto: 'Acho que achei seu estojo!' })
      expect(await valor<string>(s, 'minha_conversa_do_item', { p_item: item })).toBe(id)

      await s.como(ana)
      const conversa = await valor<Conversa>(s, 'obter_conversa', { p_id: id })
      expect(conversa.meu_papel).toBe('autor')
      expect(conversa.interessado_nome).toBe('Bruno')
      expect(conversa.administracao).toBeNull()
      expect(JSON.stringify(conversa)).not.toMatch(/Lima|@aluno|turma/)
      expect(conversa.mensagens).toMatchObject([{ texto: 'Acho que achei seu estojo!', minha: false }])

      const avisos = await s.consultar<{ tipo: string; link: string }>(
        `select tipo, link from public.notificacoes where tipo = 'nova_mensagem'`,
      )
      expect(avisos).toEqual([{ tipo: 'nova_mensagem', link: `/conversas/${id}` }])

      const [lista] = await rpc<{ nao_lidas: number; outro_nome: string }>(s, 'minhas_conversas')
      expect(lista).toMatchObject({ nao_lidas: 1, outro_nome: 'Bruno', situacao: 'aberta' })
      await rpc(s, 'marcar_conversa_lida', { p_id: id })
      const [depois] = await rpc<{ nao_lidas: number }>(s, 'minhas_conversas')
      expect(depois.nao_lidas).toBe(0)

      await rpc(s, 'enviar_mensagem_conversa', { p_id: id, p_texto: 'Que bom! Pode deixar na secretaria?' })
      await s.como(bruno)
      const [doBruno] = await rpc<{ nao_lidas: number; outro_nome: string }>(s, 'minhas_conversas')
      expect(doBruno).toMatchObject({ nao_lidas: 1, outro_nome: 'Ana', meu_papel: 'interessado' })
    })
  })

  it('recusa telefone e links no servidor, e respeita quem participa', async () => {
    await emTransacao(async (s) => {
      const { ana, bruno, curioso, item } = await cenario(s)
      await s.como(bruno)
      const erro = await falhaRpc(s, 'iniciar_conversa', { p_item: item, p_texto: 'me chama 11987654321' })
      expect(erro.hint).toBe('contato_proibido')
      expect(erro.message).toMatch(/telefone/)
      const id = await valor<string>(s, 'iniciar_conversa', { p_item: item, p_texto: 'Oi, é o seu estojo?' })
      expect((await falhaRpc(s, 'enviar_mensagem_conversa', { p_id: id, p_texto: 'olha bit.ly/abc' })).hint).toBe(
        'contato_proibido',
      )

      await s.como(curioso)
      expect(await valor(s, 'obter_conversa', { p_id: id })).toBeNull()
      expect((await falhaRpc(s, 'enviar_mensagem_conversa', { p_id: id, p_texto: 'oi' })).hint).toBe('nao_encontrado')
      expect(await rpc(s, 'minhas_conversas')).toEqual([])

      await s.como(ana)
      expect((await falhaRpc(s, 'iniciar_conversa', { p_item: item, p_texto: 'oi' })).hint).toBe('estado_invalido')

      // Sem acesso direto às tabelas.
      expect((await s.falha('select * from public.conversa_mensagens')).code).toBe('42501')
      await s.comoVisitante()
      expect((await falhaRpc(s, 'minhas_conversas')).code).toBe('42501')
    })
  })

  it('objeto encontrado: só abre depois do pedido aprovado e se quem registrou foi um aluno', async () => {
    await emTransacao(async (s) => {
      const { admin, ana, bruno } = await cenario(s)
      const achado = await criarItem(s, bruno, { p_tipo: 'encontrado', p_titulo: 'Fone de ouvido branco' })
      await definirStatus(s, achado, 'publicado')
      await s.como(ana)
      expect(await valor<boolean>(s, 'conversa_disponivel', { p_item: achado })).toBe(false)
      expect((await falhaRpc(s, 'iniciar_conversa', { p_item: achado, p_texto: 'É meu!' })).hint).toBe(
        'estado_invalido',
      )
      const pedido = await valor<string>(s, 'solicitar_recuperacao', {
        p_item: achado,
        p_justificativa: 'Perdi no intervalo.',
        p_caracteristicas: 'Tem meu nome gravado no estojo.',
      })
      await s.como(admin)
      await rpc(s, 'decidir_solicitacao', { p_id: pedido, p_aprovar: true })
      await s.como(ana)
      expect(await valor<boolean>(s, 'conversa_disponivel', { p_item: achado })).toBe(true)
      const id = await valor<string>(s, 'iniciar_conversa', { p_item: achado, p_texto: 'Obrigada por achar!' })
      await s.comoSistema()
      const [c] = await s.consultar<{ solicitacao_id: string }>(
        'select solicitacao_id from public.conversas where id = $1',
        [id],
      )
      expect(c.solicitacao_id).toBe(pedido)

      // Registrado pela secretaria: conversa é pelo pedido.
      const daSecretaria = await criarItem(s, admin, { p_tipo: 'encontrado' })
      await definirStatus(s, daSecretaria, 'publicado')
      await s.como(bruno)
      const outroPedido = await valor<string>(s, 'solicitar_recuperacao', {
        p_item: daSecretaria,
        p_justificativa: 'Perdi na quadra.',
        p_caracteristicas: 'Tem um arranhão na tampa.',
      })
      await s.como(admin)
      await rpc(s, 'decidir_solicitacao', { p_id: outroPedido, p_aprovar: true })
      await s.como(bruno)
      expect(await valor<boolean>(s, 'conversa_disponivel', { p_item: daSecretaria })).toBe(false)
      expect((await falhaRpc(s, 'iniciar_conversa', { p_item: daSecretaria, p_texto: 'oi' })).message).toMatch(
        /secretaria/,
      )
    })
  })

  it('a conversa fecha quando o objeto é resolvido e quando alguém encerra', async () => {
    await emTransacao(async (s) => {
      const { ana, bruno, item } = await cenario(s)
      await s.como(bruno)
      const id = await valor<string>(s, 'iniciar_conversa', { p_item: item, p_texto: 'Achei!' })
      await s.como(ana)
      await rpc(s, 'encerrar_conversa', { p_id: id })
      expect((await valor<Conversa>(s, 'obter_conversa', { p_id: id })).situacao).toBe('encerrada')
      await s.como(bruno)
      expect((await falhaRpc(s, 'enviar_mensagem_conversa', { p_id: id, p_texto: 'oi?' })).hint).toBe('estado_invalido')

      const outro = await criarItem(s, ana, { p_titulo: 'Caderno azul' })
      await definirStatus(s, outro, 'publicado')
      await s.como(bruno)
      const id2 = await valor<string>(s, 'iniciar_conversa', { p_item: outro, p_texto: 'Vi um caderno assim' })
      await definirStatus(s, outro, 'resolvido')
      await s.como(bruno)
      expect((await falhaRpc(s, 'enviar_mensagem_conversa', { p_id: id2, p_texto: 'oi?' })).hint).toBe(
        'estado_invalido',
      )
    })
  })

  it('denúncia: a secretaria lê tudo, oculta a mensagem, bloqueia a conversa e fica auditado', async () => {
    await emTransacao(async (s) => {
      const { admin, ana, bruno, item } = await cenario(s)
      await s.como(bruno)
      const id = await valor<string>(s, 'iniciar_conversa', { p_item: item, p_texto: 'Só devolvo se pagar' })
      await s.como(ana)
      const { mensagens } = await valor<Conversa>(s, 'obter_conversa', { p_id: id })
      const msg = mensagens[0].id
      await rpc(s, 'denunciar_mensagem', { p_mensagem: msg, p_motivo: 'Pedindo dinheiro para devolver' })
      expect((await falhaRpc(s, 'denunciar_mensagem', { p_mensagem: msg, p_motivo: 'De novo aqui' })).hint).toBe(
        'conflito',
      )
      await s.como(bruno)
      expect((await falhaRpc(s, 'denunciar_mensagem', { p_mensagem: msg, p_motivo: 'Minha própria' })).hint).toBe(
        'estado_invalido',
      )

      await s.como(admin)
      const [linha] = await rpc<{ denuncias_abertas: number }>(s, 'listar_conversas_admin', {
        p_somente_denunciadas: true,
      })
      expect(linha).toMatchObject({ id, denuncias_abertas: 1, autor_nome: 'Ana Beatriz Rocha' })
      const vistaAdmin = await valor<Conversa>(s, 'obter_conversa', { p_id: id })
      expect(vistaAdmin.meu_papel).toBe('admin')
      expect(vistaAdmin.administracao?.autor.email).toBe('ana.rocha@aluno.cps.sp.gov.br')

      await rpc(s, 'ocultar_mensagem', { p_mensagem: msg, p_motivo: 'Cobrança indevida pela devolução' })
      await rpc(s, 'bloquear_conversa', { p_id: id, p_motivo: 'Cobrança indevida pela devolução' })
      const acoes = await s.consultar<{ acao: string }>(
        `select acao from public.auditoria where entidade = 'conversas' and entidade_id = $1 order by id`,
        [id],
      )
      expect(acoes.map((a) => a.acao)).toEqual(['ocultar_mensagem', 'bloquear_conversa'])

      await s.como(ana)
      const vistaAna = await valor<Conversa>(s, 'obter_conversa', { p_id: id })
      expect(vistaAna.situacao).toBe('bloqueada')
      expect(vistaAna.mensagens[0]).toMatchObject({ texto: null, oculta: true })

      await s.como(ana)
      expect((await falhaRpc(s, 'listar_conversas_admin')).hint).toBe('sem_permissao')
    })
  })

  it('excluir a conta apaga o texto das mensagens e a exportação inclui as mensagens', async () => {
    await emTransacao(async (s) => {
      const { ana, bruno, item } = await cenario(s)
      await s.como(bruno)
      const id = await valor<string>(s, 'iniciar_conversa', { p_item: item, p_texto: 'Acho que é seu' })
      const dados = await valor<{ mensagens_em_conversas: { mensagem: string }[]; perfil: object }>(
        s,
        'exportar_meus_dados',
      )
      expect(dados.perfil).toBeTruthy()
      expect(dados.mensagens_em_conversas).toMatchObject([{ mensagem: 'Acho que é seu' }])

      await rpc(s, 'excluir_minha_conta', { p_confirmacao: 'EXCLUIR' })
      await s.como(ana)
      const conversa = await valor<Conversa>(s, 'obter_conversa', { p_id: id })
      expect(conversa.mensagens[0].texto).toBe('Mensagem apagada (conta excluída).')
      expect(conversa.situacao).toBe('encerrada')
    })
  })
})
