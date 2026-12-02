import '@/test/mock-supabase'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderizarRota } from '@/test/renderizar'
import { perfilFalso, reiniciarSupabaseFalso, supabaseFalso } from '@/test/supabase-falso'
import type { ItemDetalhe, ItemResumo } from '@/types/database'

function resumo(dados: Partial<ItemResumo> = {}): ItemResumo {
  return {
    id: 'item-1',
    tipo: 'encontrado',
    titulo: 'Garrafa térmica azul',
    descricao_publica: 'Garrafa encontrada na cantina.',
    categoria_id: 2,
    categoria_nome: 'Garrafas e copos',
    categoria_icone: 'cup-soda',
    local_id: 3,
    local_nome: 'Cantina',
    data_ocorrencia: '2026-10-20',
    cor: 'azul',
    status: 'publicado',
    publicado_em: '2026-10-21T10:00:00Z',
    imagem_capa: null,
    total: '1',
    ...dados,
  }
}

function detalhe(dados: Partial<ItemDetalhe> = {}): ItemDetalhe {
  const { imagem_capa: _c, total: _t, ...base } = resumo()
  return {
    ...base,
    local_detalhe: null,
    marca: null,
    dados_extras: {},
    motivo_status: null,
    criado_em: '2026-10-21T10:00:00Z',
    imagens: [],
    eh_autor: false,
    ...dados,
  }
}

function responderRpc(respostas: Record<string, unknown>) {
  supabaseFalso.rpc.mockImplementation(async (nome: string) => {
    if (nome in respostas) {
      const r = respostas[nome]
      return r instanceof Error ? { data: null, error: r } : { data: r, error: null }
    }
    return { data: nome === 'estatisticas_publicas' ? { total_registros: 0, por_categoria: [] } : [], error: null }
  })
}

beforeEach(() => reiniciarSupabaseFalso())

describe('busca de objetos', () => {
  it('envia os filtros da URL para a busca e exibe os resultados', async () => {
    responderRpc({ buscar_itens: [resumo()] })
    renderizarRota('/objetos?q=garrafa&tipo=encontrado&cor=azul&pagina=1')
    expect(await screen.findByRole('link', { name: 'Garrafa térmica azul' })).toHaveAttribute('href', '/objetos/item-1')
    expect(screen.getByText('1 objeto encontrado')).toBeInTheDocument()
    expect(supabaseFalso.rpc).toHaveBeenCalledWith(
      'buscar_itens',
      expect.objectContaining({
        p_texto: 'garrafa',
        p_tipo: 'encontrado',
        p_cor: 'azul',
        p_pagina: 1,
        p_por_pagina: 12,
      }),
    )
  })

  it('mostra estado vazio quando não há resultados', async () => {
    responderRpc({ buscar_itens: [] })
    renderizarRota('/objetos?q=bicicleta')
    expect(await screen.findByRole('heading', { name: 'Nenhum objeto encontrado' })).toBeInTheDocument()
    expect(screen.getByText('Tente outras palavras ou remova alguns filtros.')).toBeInTheDocument()
  })

  it('mostra erro com opção de tentar novamente', async () => {
    responderRpc({ buscar_itens: Object.assign(new Error('falha'), { message: 'Failed to fetch' }) })
    renderizarRota('/objetos')
    const alerta = await screen.findByRole('alert')
    responderRpc({ buscar_itens: [resumo()] })
    await userEvent.click(within(alerta).getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByRole('link', { name: 'Garrafa térmica azul' })).toBeInTheDocument()
  })

  it('alterar um filtro atualiza a URL e volta para a página 1', async () => {
    responderRpc({ buscar_itens: [resumo({ total: '30' })] })
    const { router } = renderizarRota('/objetos?pagina=2')
    await screen.findByRole('link', { name: 'Garrafa térmica azul' })
    await userEvent.selectOptions(screen.getByLabelText('Categoria'), '2')
    await waitFor(() => expect(router.state.location.search).toBe('?categoria=2'))
    await userEvent.type(screen.getByLabelText('Buscar objetos'), 'estojo{Enter}')
    await waitFor(() => expect(router.state.location.search).toBe('?q=estojo&categoria=2'))
  })

  it('paginação avança de página', async () => {
    responderRpc({ buscar_itens: [resumo({ total: '30' })] })
    const { router } = renderizarRota('/objetos')
    await userEvent.click(await screen.findByRole('button', { name: /Próxima/ }))
    await waitFor(() => expect(router.state.location.search).toBe('?pagina=2'))
    expect(await screen.findByText('Página 2 de 3')).toBeInTheDocument()
  })
})

describe('detalhes do objeto', () => {
  it('exibe informações públicas e o procedimento de retirada, sem ações de autor', async () => {
    responderRpc({ obter_item: [detalhe()] })
    renderizarRota('/objetos/item-1')
    expect(await screen.findByRole('heading', { level: 1, name: 'Garrafa térmica azul' })).toBeInTheDocument()
    expect(screen.getByText('Cantina')).toBeInTheDocument()
    expect(screen.getByText('20/10/2026')).toBeInTheDocument()
    expect(await screen.findByText(/Local de retirada:/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Editar/ })).not.toBeInTheDocument()
  })

  it('autor vê a situação do registro e as ações permitidas', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso() })
    responderRpc({
      obter_item: [detalhe({ eh_autor: true, status: 'rejeitado', motivo_status: 'Foto com rosto de pessoa' })],
    })
    renderizarRota('/objetos/item-1')
    expect(await screen.findByText('Situação do seu registro: Rejeitado')).toBeInTheDocument()
    expect(screen.getByText('Foto com rosto de pessoa')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Editar/ })).toHaveAttribute('href', '/objetos/item-1/editar')
  })

  it('excluir pede confirmação antes de chamar o servidor', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso() })
    responderRpc({ obter_item: [detalhe({ eh_autor: true, tipo: 'perdido' })] })
    renderizarRota('/objetos/item-1')
    await userEvent.click(await screen.findByRole('button', { name: /Excluir/ }))
    const dialogo = await screen.findByRole('alertdialog')
    expect(supabaseFalso.rpc).not.toHaveBeenCalledWith('remover_meu_item', expect.anything())
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Excluir registro' }))
    await waitFor(() => expect(supabaseFalso.rpc).toHaveBeenCalledWith('remover_meu_item', { p_id: 'item-1' }))
  })

  it('objeto inexistente ou não visível mostra 404', async () => {
    responderRpc({ obter_item: [] })
    renderizarRota('/objetos/nao-existe')
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  })
})

describe('registro de objeto', () => {
  beforeEach(() => reiniciarSupabaseFalso({ perfil: perfilFalso() }))

  async function preencherValido() {
    await userEvent.type(await screen.findByLabelText(/^Título/), 'Garrafa térmica azul')
    await screen.findByRole('option', { name: 'Garrafas e copos' })
    await screen.findByRole('option', { name: 'Cantina' })
    await userEvent.selectOptions(screen.getByLabelText(/^Categoria/), '2')
    await userEvent.selectOptions(screen.getByLabelText(/^Cor predominante/), 'azul')
    await userEvent.type(screen.getByLabelText(/^Descrição pública/), 'Garrafa de metal com tampa preta.')
    await userEvent.selectOptions(screen.getByLabelText(/^Onde você acha que perdeu/), '3')
    const data = screen.getByLabelText(/^Quando perdeu/)
    await userEvent.clear(data)
    await userEvent.type(data, new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }))
  }

  it('valida campos obrigatórios e o consentimento', async () => {
    renderizarRota('/objetos/novo')
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar objeto' }))
    expect(await screen.findByText('O título deve ter pelo menos 3 caracteres.')).toBeInTheDocument()
    expect(screen.getByText('Selecione uma categoria.')).toBeInTheDocument()
    expect(screen.getByText('Selecione a cor predominante.')).toBeInTheDocument()
    expect(
      screen.getByText('Confirme que as informações são verdadeiras e não contêm dados pessoais.'),
    ).toBeInTheDocument()
    expect(supabaseFalso.rpc).not.toHaveBeenCalledWith('criar_item', expect.anything())
  })

  it('mostra campos específicos conforme a categoria', async () => {
    renderizarRota('/objetos/novo')
    const categoria = await screen.findByLabelText(/^Categoria/)
    await screen.findByRole('option', { name: 'Roupas e agasalhos' })
    expect(screen.queryByLabelText('Tamanho')).not.toBeInTheDocument()
    await userEvent.selectOptions(categoria, '1')
    expect(screen.getByLabelText('Tamanho')).toBeInTheDocument()
    await userEvent.selectOptions(categoria, '2')
    expect(screen.queryByLabelText('Tamanho')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Capacidade aproximada')).toBeInTheDocument()
  })

  it('envia uma única vez mesmo com clique duplo e abre o objeto criado', async () => {
    let resolver: (v: { data: unknown; error: null }) => void = () => {}
    supabaseFalso.rpc.mockImplementation(async (nome: string) => {
      if (nome === 'criar_item')
        return new Promise((r) => {
          resolver = r
        })
      return { data: nome === 'obter_item' ? [] : [], error: null }
    })
    const { router } = renderizarRota('/objetos/novo?tipo=perdido')
    await preencherValido()
    await userEvent.type(screen.getByLabelText('Capacidade aproximada'), '500 ml')
    await userEvent.click(screen.getByRole('checkbox'))
    const botao = screen.getByRole('button', { name: 'Registrar objeto' })
    await userEvent.dblClick(botao)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Salvando…' })).toBeDisabled())

    const chamadas = supabaseFalso.rpc.mock.calls.filter(([nome]) => nome === 'criar_item')
    expect(chamadas).toHaveLength(1)
    const args = chamadas[0][1] as Record<string, unknown>
    expect(args).toMatchObject({
      p_tipo: 'perdido',
      p_titulo: 'Garrafa térmica azul',
      p_categoria_id: 2,
      p_local_id: 3,
      p_cor: 'azul',
      p_consentimento: true,
      p_dados_extras: { capacidade: '500 ml' },
      p_marca: null,
    })
    expect(args.p_id).toMatch(/^[0-9a-f-]{36}$/)

    resolver({ data: args.p_id, error: null })
    await waitFor(() => expect(router.state.location.pathname).toBe(`/objetos/${args.p_id}`))
  })

  it('exibe a mensagem de regra de negócio devolvida pelo banco', async () => {
    responderRpc({
      criar_item: Object.assign(new Error('x'), {
        message: 'Limite de 10 registros em 24 horas atingido.',
        hint: 'limite_excedido',
      }),
    })
    renderizarRota('/objetos/novo')
    await preencherValido()
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Registrar objeto' }))
    expect(await screen.findByText('Limite de 10 registros em 24 horas atingido.')).toBeInTheDocument()
  })

  it('recusa arquivo que não é imagem', async () => {
    renderizarRota('/objetos/novo')
    const entrada = await screen.findByLabelText(/Adicionar fotos/)
    await userEvent.upload(entrada, new File(['não sou imagem'], 'foto.jpg', { type: 'image/jpeg' }))
    expect(await screen.findByText('foto.jpg: Envie uma imagem JPG, PNG ou WebP.')).toBeInTheDocument()
  })

  it('objeto encontrado fica indisponível quando a escola não permite', async () => {
    supabaseFalso.estado.tabelas.configuracoes = [
      { ...supabaseFalso.estado.tabelas.configuracoes[0], permitir_registro_encontrado: false },
    ]
    renderizarRota('/objetos/novo?tipo=encontrado')
    // O formulário é recriado quando a configuração chega; por isso a consulta fica dentro do waitFor.
    await waitFor(() => expect(screen.getByRole('radio', { name: /Encontrei um objeto/ })).toBeDisabled())
    expect(screen.getByRole('radio', { name: /Perdi um objeto/ })).toBeChecked()
  })
})

describe('correspondências', () => {
  it('autor de objeto perdido vê sugestões com pontuação e motivos', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso() })
    responderRpc({
      obter_item: [detalhe({ tipo: 'perdido', eh_autor: true })],
      sugerir_correspondencias: [
        {
          ...resumo({ id: 'achado-1', titulo: 'Garrafa azul encontrada' }),
          pontos: 85,
          motivos: ['Mesma categoria (+30)', 'Mesma cor (+15)'],
        },
      ],
      historico_entidade: [],
    })
    renderizarRota('/objetos/item-1')
    expect(await screen.findByRole('link', { name: 'Garrafa azul encontrada' })).toHaveAttribute(
      'href',
      '/objetos/achado-1',
    )
    expect(screen.getByText('85')).toBeInTheDocument()
    expect(screen.getByText('Mesma categoria (+30)')).toBeInTheDocument()
    expect(screen.getByText(/São apenas\s+sugestões/)).toBeInTheDocument()
  })

  it('visitante não vê a seção de correspondências', async () => {
    responderRpc({ obter_item: [detalhe({ tipo: 'perdido' })] })
    renderizarRota('/objetos/item-1')
    await screen.findByRole('heading', { level: 1 })
    expect(screen.queryByText('Possíveis correspondências')).not.toBeInTheDocument()
    expect(supabaseFalso.rpc).not.toHaveBeenCalledWith('sugerir_correspondencias', expect.anything())
  })
})
