import '@/test/mock-supabase'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderizarRota } from '@/test/renderizar'
import { perfilFalso, reiniciarSupabaseFalso, supabaseFalso } from '@/test/supabase-falso'
import type { ItemAdmin, ResumoAdmin, SolicitacaoDetalhe, UsuarioAdmin } from '@/types/database'

const RESUMO: ResumoAdmin = {
  itens_em_moderacao: 2,
  solicitacoes_pendentes: 1,
  solicitacoes_aguardando: 0,
  devolucoes_pendentes: 0,
  denuncias_abertas: 3,
  contas_pendentes: 0,
}
const PEDIDO_ID = '00000000-0000-4000-8000-0000000000aa'
const ITEM_ID = '00000000-0000-4000-8000-000000000001'

function itemAdmin(dados: Partial<ItemAdmin> = {}): ItemAdmin {
  return {
    id: ITEM_ID,
    tipo: 'encontrado',
    titulo: 'Blusa cinza',
    categoria_nome: 'Roupas e agasalhos',
    local_nome: 'Pátio',
    status: 'em_moderacao',
    autor_nome: 'Ana Souza',
    criado_em: '2026-10-22T10:00:00Z',
    solicitacoes_ativas: '0',
    denuncias_abertas: '0',
    total: '1',
    ...dados,
  }
}

function pedidoAdmin(dados: Partial<SolicitacaoDetalhe> = {}): SolicitacaoDetalhe {
  return {
    id: PEDIDO_ID,
    status: 'em_analise',
    justificativa: 'Perdi no intervalo.',
    caracteristicas_informadas: 'Adesivo de gato na base.',
    motivo_decisao: null,
    criado_em: '2026-10-22T10:00:00Z',
    atualizado_em: '2026-10-22T10:00:00Z',
    item: {
      id: ITEM_ID,
      titulo: 'Garrafa térmica azul',
      status: 'publicado',
      tipo: 'encontrado',
      descricao_publica: '',
      categoria_nome: 'Garrafas',
      categoria_icone: 'cup-soda',
      local_nome: 'Cantina',
      data_ocorrencia: '2026-10-20',
    },
    mensagens: [],
    devolucao: null,
    administracao: {
      solicitante: {
        id: 's1',
        nome: 'Bruno Lima',
        email: 'bruno@aluno.cps.sp.gov.br',
        vinculo: 'aluno',
        turma: '1º A',
      },
      item_marca: 'Stanley',
      item_dados_extras: {},
      item_local_detalhe: null,
      caracteristicas_ocultas: 'Adesivo de gato colado na base',
      informacoes_complementares: null,
      outras_solicitacoes_ativas: 1,
    },
    ...dados,
  }
}

function responder(respostas: Record<string, unknown>) {
  supabaseFalso.rpc.mockImplementation(async (nome: string) => {
    if (nome in respostas) return { data: respostas[nome], error: null }
    return {
      data:
        nome === 'resumo_admin'
          ? RESUMO
          : nome === 'estatisticas_publicas'
            ? { total_registros: 0, por_categoria: [] }
            : [],
      error: null,
    }
  })
}

const chamadasDe = (nome: string) => supabaseFalso.rpc.mock.calls.filter(([n]) => n === nome).map(([, a]) => a)

beforeEach(() => {
  reiniciarSupabaseFalso({ perfil: perfilFalso({ papel: 'admin' }) })
  responder({})
})

describe('acesso à administração', () => {
  it('usuário comum é redirecionado para o início', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso() })
    const { router } = renderizarRota('/admin/solicitacoes')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })

  it('administrador vê pendências e o link no cabeçalho', async () => {
    renderizarRota('/admin')
    expect(await screen.findByText('Objetos aguardando moderação')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Denúncias abertas/ })).toHaveTextContent('3')
    expect(screen.getAllByRole('link', { name: 'Administração' }).length).toBeGreaterThan(0)
  })
})

describe('moderação', () => {
  it('aprova e rejeita (com motivo obrigatório) chamando o servidor', async () => {
    responder({ listar_itens_admin: [itemAdmin()] })
    renderizarRota('/admin/moderacao')
    await userEvent.click(await screen.findByRole('button', { name: 'Aprovar Blusa cinza' }))
    await waitFor(() => expect(chamadasDe('moderar_item')).toEqual([{ p_id: ITEM_ID, p_aprovar: true }]))

    await userEvent.click(screen.getByRole('button', { name: 'Rejeitar Blusa cinza' }))
    const dialogo = await screen.findByRole('dialog')
    await userEvent.type(within(dialogo).getByLabelText(/Motivo/), 'Foto')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Rejeitar' }))
    expect(within(dialogo).getByText('Informe o motivo (pelo menos 5 caracteres).')).toBeInTheDocument()
    await userEvent.type(within(dialogo).getByLabelText(/Motivo/), ' com rosto de pessoa')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Rejeitar' }))
    await waitFor(() =>
      expect(chamadasDe('moderar_item')[1]).toEqual({
        p_id: ITEM_ID,
        p_aprovar: false,
        p_motivo: 'Foto com rosto de pessoa',
      }),
    )
  })

  it('fila vazia mostra estado vazio', async () => {
    renderizarRota('/admin/moderacao')
    expect(await screen.findByRole('heading', { name: 'Nenhum objeto aguardando moderação' })).toBeInTheDocument()
  })
})

describe('análise de pedido', () => {
  it('mostra lado a lado o informado e as características ocultas, e aprova com confirmação', async () => {
    responder({ obter_solicitacao: pedidoAdmin(), historico_entidade: [] })
    renderizarRota(`/admin/solicitacoes/${PEDIDO_ID}`)
    expect(await screen.findByText('Adesivo de gato na base.')).toBeInTheDocument()
    expect(screen.getByText('Adesivo de gato colado na base')).toBeInTheDocument()
    expect(screen.getByText(/outro\(s\) pedido\(s\) em andamento/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Aprovar' }))
    const dialogo = await screen.findByRole('alertdialog')
    expect(within(dialogo).getByText(/A aprovação não conclui a entrega/)).toBeInTheDocument()
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Aprovar pedido' }))
    await waitFor(() => expect(chamadasDe('decidir_solicitacao')).toEqual([{ p_id: PEDIDO_ID, p_aprovar: true }]))
  })

  it('pede informações ao solicitante', async () => {
    responder({ obter_solicitacao: pedidoAdmin(), historico_entidade: [] })
    renderizarRota(`/admin/solicitacoes/${PEDIDO_ID}`)
    await userEvent.type(await screen.findByLabelText('Pedir mais informações'), 'Qual a cor da tampa?')
    await userEvent.click(screen.getByRole('button', { name: /Enviar pergunta/ }))
    await waitFor(() =>
      expect(chamadasDe('pedir_informacoes')).toEqual([{ p_id: PEDIDO_ID, p_mensagem: 'Qual a cor da tampa?' }]),
    )
  })

  it('pedido aprovado: confirma a entrega ligando a devolução ao pedido', async () => {
    responder({
      obter_solicitacao: pedidoAdmin({ status: 'aprovada', item: { ...pedidoAdmin().item, status: 'em_devolucao' } }),
      historico_entidade: [],
    })
    renderizarRota(`/admin/solicitacoes/${PEDIDO_ID}`)
    await userEvent.click(await screen.findByRole('button', { name: /Confirmar entrega/ }))
    const dialogo = await screen.findByRole('dialog')
    expect(within(dialogo).queryByLabelText(/Nome de quem recebeu/)).not.toBeInTheDocument()
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Confirmar devolução' }))
    await waitFor(() => expect(chamadasDe('confirmar_devolucao')).toHaveLength(1))
    expect(chamadasDe('confirmar_devolucao')[0]).toMatchObject({
      p_item: ITEM_ID,
      p_solicitacao: PEDIDO_ID,
      p_recebedor_nome: null,
    })
  })
})

describe('usuários', () => {
  const usuario = (dados: Partial<UsuarioAdmin>): UsuarioAdmin => ({
    id: 'u2',
    nome: 'Carla Dias',
    email: 'carla@aluno.cps.sp.gov.br',
    vinculo: 'aluno',
    turma: null,
    papel: 'usuario',
    situacao: 'pendente',
    criado_em: '2026-10-01T10:00:00Z',
    total: '2',
    ...dados,
  })

  it('aprova conta pendente e não oferece ações sobre a própria conta', async () => {
    responder({
      listar_usuarios_admin: [
        usuario({}),
        usuario({ id: 'usuario-1', nome: 'Ana Souza', papel: 'admin', situacao: 'ativo' }),
      ],
    })
    renderizarRota('/admin/usuarios')
    await screen.findByText('Carla Dias')
    const itens = screen.getAllByRole('listitem')
    const minha = itens.find((li) => within(li).queryByText('Você'))!
    expect(within(minha).queryByRole('button')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Aprovar/ }))
    await waitFor(() =>
      expect(chamadasDe('alterar_situacao_usuario')).toEqual([{ p_id: 'u2', p_situacao: 'ativo', p_motivo: null }]),
    )
  })
})

describe('indicadores', () => {
  const base = {
    periodo: { inicio: '2026-08-01', fim: '2026-10-31', categoria_id: null },
    total_registrados: 0,
    perdidos_registrados: 0,
    encontrados_registrados: 0,
    encontrados_publicados: 0,
    encontrados_devolvidos: 0,
    perdidos_recuperados_pelo_dono: 0,
    taxa_recuperacao: null,
    devolucoes_no_periodo: 0,
    tempo_medio_devolucao_dias: null,
    aguardando_moderacao: 0,
    solicitacoes_pendentes: 0,
    registros_ativos: 0,
    devolucoes_por_mes: [
      { mes: '2026-08', total: 0 },
      { mes: '2026-09', total: 0 },
      { mes: '2026-10', total: 0 },
    ],
    por_categoria: [],
  }

  it('sem dados: taxa não exibida (não 0%) e gráficos com estado vazio', async () => {
    responder({ indicadores_admin: base })
    renderizarRota('/admin/indicadores?de=2026-08-01&ate=2026-10-31')
    expect(await screen.findByText('Sem objetos encontrados publicados no período.')).toBeInTheDocument()
    expect(screen.queryByText('0%')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nenhuma devolução no período' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Nenhum registro no período' })).toBeInTheDocument()
    expect(chamadasDe('indicadores_admin')).toEqual([
      { p_inicio: '2026-08-01', p_fim: '2026-10-31', p_categoria: null },
    ])
  })

  it('com dados: mostra a taxa, os gráficos e a tabela equivalente; exporta CSV', async () => {
    responder({
      indicadores_admin: {
        ...base,
        total_registrados: 8,
        encontrados_publicados: 4,
        encontrados_devolvidos: 1,
        taxa_recuperacao: 25,
        devolucoes_no_periodo: 1,
        devolucoes_por_mes: [
          { mes: '2026-09', total: 0 },
          { mes: '2026-10', total: 3 },
        ],
        por_categoria: [{ categoria: 'Garrafas e copos', total: 5 }],
      },
      relatorio_itens_admin: [
        {
          id: 'i1',
          tipo: 'encontrado',
          titulo: '=CMD()',
          categoria: 'Garrafas',
          local: 'Cantina',
          data_ocorrencia: '2026-10-01',
          status: 'devolvido',
          registrado_em: '2026-10-01T10:00:00Z',
          publicado_em: null,
          data_devolucao: '2026-10-05',
        },
      ],
    })
    const criarUrl = vi.fn(() => 'blob:teste')
    Object.assign(URL, { createObjectURL: criarUrl, revokeObjectURL: vi.fn() })
    renderizarRota('/admin/indicadores')
    expect(await screen.findByText('25%')).toBeInTheDocument()
    expect(screen.getByText('1 de 4 encontrados devolvidos')).toBeInTheDocument()
    expect(screen.getByRole('table', { name: 'Devoluções por mês' })).toHaveTextContent('outubro de 2026')
    expect(screen.getByLabelText('Garrafas e copos: 5 registros')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /Exportar CSV/ }))
    await waitFor(() => expect(criarUrl).toHaveBeenCalledOnce())
    const blob = (criarUrl.mock.calls[0] as unknown as [Blob])[0]
    const texto = await new Promise<string>((ok) => {
      const r = new FileReader()
      r.onload = () => ok(String(r.result))
      r.readAsText(blob)
    })
    expect(texto).toContain("'=CMD()")
    expect(texto).toContain('Devolvido')
  })
})

describe('configurações', () => {
  const config = {
    id: 1,
    nome_instituicao: 'ETEC',
    dominios_permitidos: ['aluno.cps.sp.gov.br'],
    emails_permitidos: [],
    exige_aprovacao_cadastro: false,
    moderar_perdidos: false,
    permitir_registro_encontrado: true,
    local_retirada: 'Secretaria',
    instrucoes_retirada: 'Leve documento.',
    dias_retencao: 90,
    limite_itens_dia: 10,
    limite_solicitacoes_ativas: 5,
    contato_email: '',
    contato_telefone: '',
    horario_atendimento: '',
    endereco: '',
    atualizado_em: '',
  }

  it('salva domínios e exceções normalizados', async () => {
    responder({ obter_configuracoes_admin: config })
    renderizarRota('/admin/configuracoes')
    const emails = await screen.findByLabelText('E-mails liberados individualmente')
    await userEvent.type(emails, 'Diretora@Escola.org')
    await userEvent.type(screen.getByLabelText('Domínios de e-mail aceitos'), '\nCPS.sp.gov.br')
    await userEvent.click(screen.getByLabelText('Exigir aprovação de novos cadastros'))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    await waitFor(() => expect(chamadasDe('atualizar_configuracoes')).toHaveLength(1))
    expect(chamadasDe('atualizar_configuracoes')[0]).toMatchObject({
      p_dominios_permitidos: ['aluno.cps.sp.gov.br', 'cps.sp.gov.br'],
      p_emails_permitidos: ['diretora@escola.org'],
      p_exige_aprovacao_cadastro: true,
      p_dias_retencao: 90,
    })
  })

  it('recusa domínio com @ antes de enviar', async () => {
    responder({ obter_configuracoes_admin: config })
    renderizarRota('/admin/configuracoes')
    const dominios = await screen.findByLabelText('Domínios de e-mail aceitos')
    await userEvent.clear(dominios)
    await userEvent.type(dominios, '@escola.br')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    expect(await screen.findByText(/Use um domínio por linha, sem @/)).toBeInTheDocument()
    expect(chamadasDe('atualizar_configuracoes')).toHaveLength(0)
  })

  it('salva o contato da secretaria e recusa telefone com letras', async () => {
    responder({ obter_configuracoes_admin: config })
    renderizarRota('/admin/configuracoes')
    const telefone = await screen.findByLabelText('Telefone da secretaria')
    await userEvent.type(telefone, 'ramal abc')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    expect(await screen.findByText(/Use apenas números/)).toBeInTheDocument()
    expect(chamadasDe('atualizar_configuracoes')).toHaveLength(0)

    await userEvent.clear(telefone)
    await userEvent.type(telefone, '(11) 3333-4444')
    await userEvent.type(screen.getByLabelText('E-mail da secretaria'), 'Secretaria@Escola.org')
    await userEvent.type(screen.getByLabelText('Horário de atendimento'), 'Seg. a sex., 7h às 17h')
    await userEvent.type(screen.getByLabelText(/^Endereço da escola/), 'Rua das Flores, 10')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar configurações' }))
    await waitFor(() => expect(chamadasDe('atualizar_configuracoes')).toHaveLength(1))
    expect(chamadasDe('atualizar_configuracoes')[0]).toMatchObject({
      p_contato_email: 'secretaria@escola.org',
      p_contato_telefone: '(11) 3333-4444',
      p_horario_atendimento: 'Seg. a sex., 7h às 17h',
      p_endereco: 'Rua das Flores, 10',
    })
  })

  it('cria categoria com campo específico e slug gerado', async () => {
    responder({ obter_configuracoes_admin: config })
    renderizarRota('/admin/configuracoes')
    await userEvent.click(await screen.findByRole('button', { name: /Nova categoria/ }))
    const dialogo = await screen.findByRole('dialog')
    await userEvent.type(within(dialogo).getByLabelText(/^Nome/), 'Instrumentos Musicais')
    await userEvent.click(within(dialogo).getByRole('button', { name: /Adicionar campo/ }))
    await userEvent.type(within(dialogo).getByLabelText('Rótulo do campo 1'), 'Tipo de instrumento')
    await userEvent.click(within(dialogo).getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(supabaseFalso.estado.insercoes).toHaveLength(1))
    expect(supabaseFalso.estado.insercoes[0]).toEqual({
      tabela: 'categorias',
      valores: {
        nome: 'Instrumentos Musicais',
        slug: 'instrumentos-musicais',
        icone: 'package',
        ordem: 50,
        campos_extras: [{ chave: 'tipo_de_instrumento', rotulo: 'Tipo de instrumento', max: 40 }],
      },
    })
  })
})

describe('exclusão da própria conta', () => {
  it('só habilita com a palavra EXCLUIR e encerra a sessão', async () => {
    reiniciarSupabaseFalso({ perfil: perfilFalso() })
    responder({ excluir_minha_conta: null })
    const { router } = renderizarRota('/perfil')
    await userEvent.click(await screen.findByRole('button', { name: /Excluir minha conta/ }))
    const dialogo = await screen.findByRole('dialog')
    const botao = within(dialogo).getByRole('button', { name: 'Excluir definitivamente' })
    expect(botao).toBeDisabled()
    await userEvent.type(within(dialogo).getByLabelText('Digite EXCLUIR para confirmar'), 'EXCLUIR')
    await userEvent.click(botao)
    await waitFor(() => expect(chamadasDe('excluir_minha_conta')).toEqual([{ p_confirmacao: 'EXCLUIR' }]))
    await waitFor(() => expect(supabaseFalso.auth.signOut).toHaveBeenCalled())
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})
