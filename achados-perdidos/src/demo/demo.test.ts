import { beforeEach, describe, expect, it } from 'vitest'
import { criarClienteDemo } from './cliente'
import { SENHA_DEMO } from './estado'
import { caminhoFotoExemplo } from './fotos'

type Cliente = ReturnType<typeof criarClienteDemo>
let cliente: Cliente

async function entrar(email: string, c = cliente) {
  const { error } = await c.auth.signInWithPassword({ email, password: SENHA_DEMO })
  expect(error).toBeNull()
}

async function rpc<T = unknown>(nome: string, args: Record<string, unknown> = {}) {
  const r = await cliente.rpc(nome, args)
  return r as { data: T; error: { message: string; hint?: string; code?: string } | null }
}

beforeEach(() => {
  localStorage.clear()
  cliente = criarClienteDemo()
})

describe('modo demonstração: dados de exemplo e login', () => {
  it('cria os exemplos na primeira visita e entra com as contas de demonstração', async () => {
    const { data } = await rpc<{ total_registros: number }>('estatisticas_publicas')
    expect(data.total_registros).toBe(13)
    const errado = await cliente.auth.signInWithPassword({ email: 'ana@demo.invalid', password: 'errada123' })
    expect(errado.error).toMatchObject({ code: 'invalid_credentials' })
    await entrar('ana@demo.invalid')
    expect((await cliente.auth.getSession()).data.session?.user.email).toBe('ana@demo.invalid')
  })

  it('cadastro exige e-mail institucional e entra direto (sem e-mail na demonstração)', async () => {
    const recusado = await cliente.auth.signUp({ email: 'alguem@gmail.com', password: 'senha1234' })
    expect(recusado.error).toMatchObject({ message: 'Database error saving new user' })
    const ok = await cliente.auth.signUp({
      email: 'nova@aluno.cps.sp.gov.br',
      password: 'senha1234',
      options: { data: { nome: 'Nova', vinculo: 'aluno' } },
    })
    expect(ok.data.session?.user.email).toBe('nova@aluno.cps.sp.gov.br')
    const { data: perfil } = await cliente.from('perfis').select('*').maybeSingle()
    expect(perfil).toMatchObject({ nome: 'Nova', papel: 'usuario', situacao: 'ativo' })
  })

  it('os dados continuam após recarregar a página e podem ser restaurados', async () => {
    await entrar('bruno@demo.invalid')
    await rpc('criar_item', {
      p_id: crypto.randomUUID(),
      p_tipo: 'perdido',
      p_titulo: 'Guarda-chuva preto',
      p_descricao: 'Guarda-chuva dobrável preto.',
      p_categoria_id: 9,
      p_local_id: 1,
      p_data_ocorrencia: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }),
      p_cor: 'preto',
      p_consentimento: true,
    })
    const recarregado = criarClienteDemo()
    const { data } = await recarregado.rpc('buscar_itens', { p_texto: 'guarda-chuva' })
    expect((data as { titulo: string }[]).map((i) => i.titulo)).toEqual(['Guarda-chuva preto'])
    await recarregado.restaurarDemonstracao()
    const { data: depois } = await recarregado.rpc('buscar_itens', { p_texto: 'guarda-chuva' })
    expect(depois).toEqual([])
  })
})

describe('modo demonstração: regras de permissão', () => {
  it('visitante vê só objetos públicos, sem autor e sem marca de objetos encontrados', async () => {
    const { data } = await rpc<Record<string, unknown>[]>('buscar_itens', { p_por_pagina: 48 })
    expect(data).toHaveLength(9)
    expect(data.every((i) => !('criado_por' in i))).toBe(true)
    expect(data.map((i) => i.titulo)).not.toContain('Estojo de bolinhas coloridas') // em moderação
    const garrafa = data.find((i) => i.tipo === 'encontrado' && i.titulo === 'Garrafa térmica azul')!
    const { data: detalhe } = await rpc<Record<string, unknown>[]>('obter_item', { p_id: garrafa.id })
    expect(detalhe[0]).toMatchObject({ marca: null, dados_extras: {} })
    expect(JSON.stringify(detalhe)).not.toContain('estrela')
  })

  it('objetos de exemplo têm foto real; a foto de um objeto em moderação fica oculta para visitantes', async () => {
    const { data } = await rpc<{ imagem_capa: string | null }[]>('buscar_itens', { p_por_pagina: 48 })
    expect(data.every((i) => i.imagem_capa?.includes('/exemplo-'))).toBe(true)
    const caminhos = data.map((i) => i.imagem_capa!)
    const { data: urls } = await cliente.storage.from().createSignedUrls(caminhos)
    expect(urls!.every((u) => Boolean(u.signedUrl))).toBe(true)

    await entrar('secretaria@demo.invalid')
    const { data: moderacao } = await rpc<{ id: string }[]>('listar_itens_admin', { p_status: 'em_moderacao' })
    const capaEstojo = caminhoFotoExemplo(moderacao[0].id, 'estojo')
    expect((await cliente.storage.from().createSignedUrls([capaEstojo])).data![0].signedUrl).toBeTruthy()
    await cliente.auth.signOut()
    const { data: oculta } = await cliente.storage.from().createSignedUrls([capaEstojo])
    expect(oculta![0].signedUrl).toBeNull()
  })

  it('busca ignora acentos e tolera erro de digitação', async () => {
    for (const texto of ['termica', 'garrafa termca', 'CADERNOS']) {
      const { data } = await rpc<unknown[]>('buscar_itens', { p_texto: texto })
      expect(data.length, texto).toBeGreaterThan(0)
    }
    expect((await rpc<unknown[]>('buscar_itens', { p_texto: 'bicicleta' })).data).toEqual([])
  })

  it('usuário comum não executa funções administrativas nem muda o próprio papel', async () => {
    await entrar('ana@demo.invalid')
    for (const nome of [
      'resumo_admin',
      'listar_usuarios_admin',
      'moderar_item',
      'confirmar_devolucao',
      'indicadores_admin',
    ]) {
      expect(
        (await rpc(nome, { p_id: 'x', p_item: 'x', p_inicio: '2026-01-01', p_fim: '2026-01-02' })).error?.hint,
        nome,
      ).toBe('sem_permissao')
    }
    const { error } = await cliente.from('perfis').update({ papel: 'admin' })
    expect(error).toMatchObject({ code: '42501' })
    expect((await rpc('eh_admin')).data).toBe(false)
  })

  it('uma operação que falha não deixa alterações pela metade', async () => {
    await entrar('secretaria@demo.invalid')
    const { data: antes } = await rpc<{ itens_em_moderacao: number }>('resumo_admin')
    const { data: fila } = await rpc<{ id: string }[]>('listar_itens_admin', { p_status: 'em_moderacao' })
    const r = await rpc('moderar_item', { p_id: fila[0].id, p_aprovar: false, p_motivo: 'não' })
    expect(r.error?.hint).toBe('dados_invalidos')
    expect((await rpc<{ itens_em_moderacao: number }>('resumo_admin')).data).toEqual(antes)
  })
})

describe('modo demonstração: fluxo completo', () => {
  it('pedido → análise → aprovação → devolução, com notificações, histórico e auditoria', async () => {
    const { data: lista } = await rpc<{ id: string; titulo: string }[]>('buscar_itens', { p_texto: 'fone' })
    const fone = lista[0].id
    await entrar('bruno@demo.invalid')
    const { data: pedido, error } = await rpc<string>('solicitar_recuperacao', {
      p_item: fone,
      p_justificativa: 'Perdi no corredor ontem.',
      p_caracteristicas: 'Estojo com um arranhão em X.',
    })
    expect(error).toBeNull()
    expect(
      (
        await rpc('solicitar_recuperacao', {
          p_item: fone,
          p_justificativa: 'De novo, de novo.',
          p_caracteristicas: 'Outra vez, outra vez.',
        })
      ).error?.hint,
    ).toBe('conflito')

    await entrar('secretaria@demo.invalid')
    const { data: visto } = await rpc<{ administracao: { caracteristicas_ocultas: string } }>('obter_solicitacao', {
      p_id: pedido,
    })
    expect(visto.administracao.caracteristicas_ocultas).toContain('arranhão em forma de X')
    expect((await rpc('decidir_solicitacao', { p_id: pedido, p_aprovar: true })).error).toBeNull()
    expect((await rpc<{ status: string }[]>('obter_item', { p_id: fone })).data[0].status).toBe('em_devolucao')
    const hojeSp = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
    expect(
      (await rpc('confirmar_devolucao', { p_item: fone, p_data_devolucao: hojeSp, p_solicitacao: pedido })).error,
    ).toBeNull()
    const acoes = (await rpc<{ acao: string }[]>('listar_auditoria')).data.map((a) => a.acao)
    expect(acoes).toEqual(expect.arrayContaining(['aprovar_solicitacao', 'confirmar_devolucao']))

    await cliente.auth.signOut()
    expect((await rpc<{ id: string }[]>('buscar_itens', { p_texto: 'fone' })).data).toEqual([])

    await entrar('bruno@demo.invalid')
    const { data: avisos } = await cliente.from('notificacoes').select('*')
    expect((avisos as { tipo: string }[]).map((n) => n.tipo)).toEqual(
      expect.arrayContaining(['solicitacao_aprovada', 'devolucao_confirmada']),
    )
    const { data: historico } = await rpc<{ status_novo: string; ator_nome: string | null }[]>('historico_entidade', {
      p_entidade: 'solicitacao',
      p_id: pedido,
    })
    expect(historico.map((h) => h.status_novo)).toEqual(['pendente', 'aprovada'])
    expect(historico.every((h) => h.ator_nome === null)).toBe(true)
  })

  it('correspondência de exemplo: a garrafa perdida da Ana aparece como sugestão', async () => {
    await entrar('ana@demo.invalid')
    const { data: meus } = await cliente.from('itens').select('*').eq('tipo', 'perdido')
    const perdido = (meus as { id: string }[])[0].id
    const { data } = await rpc<{ titulo: string; pontos: number; motivos: string[] }[]>('sugerir_correspondencias', {
      p_item: perdido,
    })
    expect(data[0]).toMatchObject({ titulo: 'Garrafa térmica azul' })
    expect(data[0].pontos).toBeGreaterThanOrEqual(60)
    expect(data[0].motivos).not.toContain('Mesma marca (+15)')
  })
})

describe('modo demonstração: conversas protegidas', () => {
  it('Bruno lê a mensagem da Ana, responde só com o primeiro nome visível e o filtro barra telefone', async () => {
    await entrar('bruno@demo.invalid')
    const { data: lista } = await rpc<{ id: string; outro_nome: string; nao_lidas: number }[]>('minhas_conversas')
    expect(lista).toHaveLength(1)
    expect(lista[0]).toMatchObject({ outro_nome: 'Ana', nao_lidas: 1, meu_papel: 'autor' })
    const id = lista[0].id

    const telefone = await rpc('enviar_mensagem_conversa', { p_id: id, p_texto: 'me liga 11 98765-4321' })
    expect(telefone.error).toMatchObject({ hint: 'contato_proibido' })
    expect((await rpc('enviar_mensagem_conversa', { p_id: id, p_texto: 'É meu sim! Pode avisar.' })).error).toBeNull()
    await rpc('marcar_conversa_lida', { p_id: id })

    const { data: conversa } = await rpc<{ autor_nome: string; interessado_nome: string; mensagens: unknown[] }>(
      'obter_conversa',
      { p_id: id },
    )
    expect(conversa).toMatchObject({ autor_nome: 'Bruno', interessado_nome: 'Ana', administracao: null })
    expect(JSON.stringify(conversa)).not.toMatch(/Rocha|Lima|demo\.invalid/)
    expect(conversa.mensagens).toHaveLength(2)

    await entrar('ana@demo.invalid')
    const { data: daAna } = await rpc<{ nao_lidas: number }[]>('minhas_conversas')
    expect(daAna[0].nao_lidas).toBe(1)
  })

  it('denúncia chega à secretaria, que oculta a mensagem e bloqueia a conversa', async () => {
    await entrar('bruno@demo.invalid')
    const { data: lista } = await rpc<{ id: string }[]>('minhas_conversas')
    const id = lista[0].id
    const { data: c } = await rpc<{ mensagens: { id: string }[] }>('obter_conversa', { p_id: id })
    const msg = c.mensagens[0].id
    expect((await rpc('denunciar_mensagem', { p_mensagem: msg, p_motivo: 'Mensagem estranha' })).error).toBeNull()

    await entrar('secretaria@demo.invalid')
    const { data: admin } = await rpc<{ id: string; denuncias_abertas: number }[]>('listar_conversas_admin', {
      p_somente_denunciadas: true,
    })
    expect(admin).toMatchObject([{ id, denuncias_abertas: 1 }])
    await rpc('ocultar_mensagem', { p_mensagem: msg, p_motivo: 'Conteúdo inadequado' })
    await rpc('bloquear_conversa', { p_id: id, p_motivo: 'Conteúdo inadequado' })

    await entrar('bruno@demo.invalid')
    const { data: depois } = await rpc<{ situacao: string; mensagens: { texto: string | null }[] }>('obter_conversa', {
      p_id: id,
    })
    expect(depois.situacao).toBe('bloqueada')
    expect(depois.mensagens[0].texto).toBeNull()
    expect((await rpc('enviar_mensagem_conversa', { p_id: id, p_texto: 'oi' })).error).toMatchObject({
      hint: 'estado_invalido',
    })
  })

  it('a conversa sobre objeto encontrado só abre com o pedido aprovado e quem registrou sendo aluno', async () => {
    await entrar('ana@demo.invalid')
    const { data: itens } = await rpc<{ id: string; titulo: string; tipo: string }[]>('buscar_itens', {
      p_por_pagina: 48,
    })
    const garrafa = itens.find((i) => i.tipo === 'encontrado' && i.titulo === 'Garrafa térmica azul')!
    expect((await rpc<boolean>('conversa_disponivel', { p_item: garrafa.id })).data).toBe(false)
    const boneDoBruno = itens.find((i) => i.titulo.startsWith('Boné'))!
    expect((await rpc<boolean>('conversa_disponivel', { p_item: boneDoBruno.id })).data).toBe(true)
  })
})
