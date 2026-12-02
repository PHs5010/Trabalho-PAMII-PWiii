import '@/test/mock-supabase'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it } from 'vitest'
import { renderizarRota } from '@/test/renderizar'
import { perfilFalso, reiniciarSupabaseFalso, supabaseFalso } from '@/test/supabase-falso'
import type { ItemDetalhe, SolicitacaoDetalhe } from '@/types/database'

const ITEM_ID = '00000000-0000-4000-8000-000000000001'
const PEDIDO_ID = '00000000-0000-4000-8000-0000000000aa'

function item(dados: Partial<ItemDetalhe> = {}): ItemDetalhe {
  return {
    id: ITEM_ID,
    tipo: 'encontrado',
    titulo: 'Garrafa térmica azul',
    descricao_publica: 'Garrafa encontrada na cantina.',
    categoria_id: 2,
    categoria_nome: 'Garrafas e copos',
    categoria_icone: 'cup-soda',
    local_id: 3,
    local_nome: 'Cantina',
    local_detalhe: null,
    data_ocorrencia: '2026-10-20',
    cor: 'azul',
    marca: null,
    dados_extras: {},
    status: 'publicado',
    motivo_status: null,
    publicado_em: '2026-10-21T10:00:00Z',
    criado_em: '2026-10-21T10:00:00Z',
    imagens: [],
    eh_autor: false,
    ...dados,
  }
}

function pedido(dados: Partial<SolicitacaoDetalhe> = {}): SolicitacaoDetalhe {
  return {
    id: PEDIDO_ID,
    status: 'pendente',
    justificativa: 'Perdi no intervalo.',
    caracteristicas_informadas: 'Adesivo de gato.',
    motivo_decisao: null,
    criado_em: '2026-10-22T10:00:00Z',
    atualizado_em: '2026-10-22T10:00:00Z',
    item: {
      id: ITEM_ID,
      titulo: 'Garrafa térmica azul',
      status: 'publicado',
      tipo: 'encontrado',
      descricao_publica: '',
      categoria_nome: 'Garrafas e copos',
      categoria_icone: 'cup-soda',
      local_nome: 'Cantina',
      data_ocorrencia: '2026-10-20',
    },
    mensagens: [],
    devolucao: null,
    administracao: null,
    ...dados,
  }
}

function responder(respostas: Record<string, unknown>) {
  supabaseFalso.rpc.mockImplementation(async (nome: string) => {
    const r = respostas[nome]
    if (r instanceof Error) return { data: null, error: r }
    if (nome in respostas) return { data: r, error: null }
    return { data: nome === 'estatisticas_publicas' ? { total_registros: 0, por_categoria: [] } : [], error: null }
  })
}

const chamadasDe = (nome: string) => supabaseFalso.rpc.mock.calls.filter(([n]) => n === nome).map(([, a]) => a)

beforeEach(() => reiniciarSupabaseFalso({ perfil: perfilFalso() }))

describe('pedido de recuperação na página do objeto', () => {
  it('pessoa logada vê "Pedir recuperação" e a opção de denunciar', async () => {
    responder({ obter_item: [item()] })
    renderizarRota(`/objetos/${ITEM_ID}`)
    expect(await screen.findByRole('link', { name: 'Pedir recuperação' })).toHaveAttribute(
      'href',
      `/objetos/${ITEM_ID}/solicitar`,
    )
    expect(screen.getByRole('button', { name: /Denunciar anúncio/ })).toBeInTheDocument()
  })

  it('visitante é levado ao login com retorno para o pedido', async () => {
    reiniciarSupabaseFalso()
    responder({ obter_item: [item()] })
    renderizarRota(`/objetos/${ITEM_ID}`)
    const link = await screen.findByRole('link', { name: 'Entrar para pedir a recuperação' })
    expect(link).toHaveAttribute('href', `/entrar?redirecionar=${encodeURIComponent(`/objetos/${ITEM_ID}/solicitar`)}`)
    expect(screen.queryByRole('button', { name: /Denunciar/ })).not.toBeInTheDocument()
  })

  it('autor não pode pedir nem denunciar o próprio registro; vê o histórico', async () => {
    responder({
      obter_item: [item({ eh_autor: true })],
      historico_entidade: [
        {
          status_anterior: null,
          status_novo: 'em_moderacao',
          motivo: null,
          ator_nome: null,
          criado_em: '2026-10-21T10:00:00Z',
        },
      ],
    })
    renderizarRota(`/objetos/${ITEM_ID}`)
    expect(await screen.findByText('Histórico do seu registro')).toBeInTheDocument()
    expect(await screen.findByText('Registrado como “Em moderação”')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pedir recuperação' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Denunciar/ })).not.toBeInTheDocument()
  })

  it('objeto já em devolução não oferece novo pedido', async () => {
    responder({ obter_item: [item({ status: 'em_devolucao' })] })
    renderizarRota(`/objetos/${ITEM_ID}`)
    expect(
      await screen.findByText('Um pedido para este objeto já foi aprovado e aguarda a retirada.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pedir recuperação' })).not.toBeInTheDocument()
  })

  it('valida o formulário e envia uma única vez', async () => {
    responder({ obter_item: [item()], solicitar_recuperacao: PEDIDO_ID, obter_solicitacao: pedido() })
    const { router } = renderizarRota(`/objetos/${ITEM_ID}/solicitar`)
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar pedido' }))
    expect(await screen.findByText('Justificativa: escreva pelo menos 10 caracteres.')).toBeInTheDocument()
    expect(screen.getByText('Confirme que as informações são verdadeiras.')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText(/Por que você acredita/), '  Perdi no intervalo de ontem.  ')
    await userEvent.type(screen.getByLabelText(/Características que só o dono/), 'Adesivo de gato na base.')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.dblClick(screen.getByRole('button', { name: 'Enviar pedido' }))
    await waitFor(() => expect(router.state.location.pathname).toBe(`/minhas-solicitacoes/${PEDIDO_ID}`))
    expect(chamadasDe('solicitar_recuperacao')).toEqual([
      {
        p_item: ITEM_ID,
        p_justificativa: 'Perdi no intervalo de ontem.',
        p_caracteristicas: 'Adesivo de gato na base.',
      },
    ])
  })

  it('mostra a recusa do servidor (pedido duplicado)', async () => {
    responder({
      obter_item: [item()],
      solicitar_recuperacao: Object.assign(new Error('x'), {
        message: 'Você já tem um pedido em andamento para este objeto.',
        hint: 'conflito',
      }),
    })
    renderizarRota(`/objetos/${ITEM_ID}/solicitar`)
    await userEvent.type(await screen.findByLabelText(/Por que você acredita/), 'Perdi no intervalo de ontem.')
    await userEvent.type(screen.getByLabelText(/Características que só o dono/), 'Adesivo de gato na base.')
    await userEvent.click(screen.getByRole('checkbox'))
    await userEvent.click(screen.getByRole('button', { name: 'Enviar pedido' }))
    expect(await screen.findByText('Você já tem um pedido em andamento para este objeto.')).toBeInTheDocument()
  })
})

describe('acompanhamento do pedido', () => {
  it('quando aguardando informações, permite responder e cancelar', async () => {
    responder({
      obter_solicitacao: pedido({
        status: 'aguardando_informacoes',
        mensagens: [{ id: 'm1', do_admin: true, mensagem: 'Qual a cor da tampa?', criado_em: '2026-10-23T10:00:00Z' }],
      }),
      historico_entidade: [],
    })
    renderizarRota(`/minhas-solicitacoes/${PEDIDO_ID}`)
    expect(await screen.findByText('Qual a cor da tampa?')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Sua resposta'), 'A tampa é preta.')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar resposta' }))
    await waitFor(() =>
      expect(chamadasDe('responder_solicitacao')).toEqual([{ p_id: PEDIDO_ID, p_mensagem: 'A tampa é preta.' }]),
    )

    await userEvent.click(screen.getByRole('button', { name: 'Cancelar pedido' }))
    const dialogo = await screen.findByRole('alertdialog')
    expect(chamadasDe('cancelar_solicitacao')).toHaveLength(0)
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Cancelar pedido' }))
    await waitFor(() => expect(chamadasDe('cancelar_solicitacao')).toEqual([{ p_id: PEDIDO_ID }]))
  })

  it('pedido aprovado mostra o local de retirada e não permite cancelar', async () => {
    responder({ obter_solicitacao: pedido({ status: 'aprovada' }), historico_entidade: [] })
    renderizarRota(`/minhas-solicitacoes/${PEDIDO_ID}`)
    expect(await screen.findByText('Pedido aprovado: retire seu objeto')).toBeInTheDocument()
    // O rodapé também cita a secretaria; a verificação vale para o conteúdo da página.
    expect(await within(screen.getByRole('main')).findByText(/Secretaria/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar pedido' })).not.toBeInTheDocument()
  })

  it('pedido inexistente ou de outra pessoa mostra 404', async () => {
    responder({ obter_solicitacao: null, historico_entidade: [] })
    renderizarRota(`/minhas-solicitacoes/${PEDIDO_ID}`)
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
  })
})

describe('denúncia', () => {
  it('exige motivo e envia sem identificar a pessoa a outros usuários', async () => {
    responder({ obter_item: [item()], denunciar_item: 'd1' })
    renderizarRota(`/objetos/${ITEM_ID}`)
    await userEvent.click(await screen.findByRole('button', { name: /Denunciar anúncio/ }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).getByText('Sua identidade não é mostrada a outros usuários.')).toBeInTheDocument()
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar denúncia' }))
    expect(within(dialogo).getByRole('alert')).toHaveTextContent('Selecione o motivo da denúncia.')
    await userEvent.selectOptions(within(dialogo).getByLabelText(/^Motivo/), 'duplicado')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Enviar denúncia' }))
    await waitFor(() =>
      expect(chamadasDe('denunciar_item')).toEqual([{ p_item: ITEM_ID, p_motivo: 'duplicado', p_detalhes: null }]),
    )
  })
})

describe('notificações', () => {
  it('o sino mostra as não lidas e "marcar todas" atualiza somente as não lidas', async () => {
    supabaseFalso.estado.tabelas.notificacoes = [
      {
        id: 'n1',
        usuario_id: 'usuario-1',
        tipo: 'solicitacao_aprovada',
        titulo: 'Pedido aprovado',
        mensagem: 'Retire na secretaria.',
        link: `/minhas-solicitacoes/${PEDIDO_ID}`,
        lida_em: null,
        criado_em: '2026-10-23T10:00:00Z',
      },
      {
        id: 'n2',
        usuario_id: 'usuario-1',
        tipo: 'aviso_admin',
        titulo: 'Conta ativada',
        mensagem: 'Bem-vindo(a)!',
        link: null,
        lida_em: '2026-10-20T10:00:00Z',
        criado_em: '2026-10-20T10:00:00Z',
      },
    ]
    renderizarRota('/notificacoes')
    expect((await screen.findAllByRole('link', { name: 'Notificações: 1 não lida' })).length).toBeGreaterThan(0)
    expect(screen.getByText('Pedido aprovado')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Marcar todas como lidas/ }))
    await waitFor(() => expect(supabaseFalso.estado.atualizacoes).toHaveLength(1))
    expect(supabaseFalso.estado.atualizacoes[0]).toMatchObject({
      tabela: 'notificacoes',
      extras: [['is', 'lida_em', null]],
    })
  })

  it('sem notificações mostra estado vazio', async () => {
    renderizarRota('/notificacoes')
    expect(await screen.findByRole('heading', { name: 'Nenhuma notificação' })).toBeInTheDocument()
  })
})
