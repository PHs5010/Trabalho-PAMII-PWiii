import type { Page, Route } from '@playwright/test'

/** Dados de exemplo da API simulada (somente para testes de interface). */
export const IDS = {
  item: '00000000-0000-4000-8000-000000000001',
  perdido: '00000000-0000-4000-8000-000000000002',
  pedido: '00000000-0000-4000-8000-0000000000aa',
  usuario: '11111111-1111-4111-8111-111111111111',
}

const agora = new Date().toISOString()
const hoje = agora.slice(0, 10)

export const CATEGORIAS = [
  {
    id: 1,
    nome: 'Roupas e agasalhos',
    slug: 'roupas',
    icone: 'shirt',
    campos_extras: [{ chave: 'tamanho', rotulo: 'Tamanho', max: 20 }],
    ordem: 1,
    ativa: true,
    criado_em: '',
  },
  {
    id: 2,
    nome: 'Garrafas e copos',
    slug: 'garrafas',
    icone: 'cup-soda',
    campos_extras: [{ chave: 'capacidade', rotulo: 'Capacidade aproximada', max: 20 }],
    ordem: 2,
    ativa: true,
    criado_em: '',
  },
]
export const LOCAIS = [
  { id: 2, nome: 'Pátio', descricao: null, ativo: true, criado_em: '' },
  { id: 3, nome: 'Cantina', descricao: null, ativo: true, criado_em: '' },
]
const CONFIG = {
  id: 1,
  nome_instituicao: 'Escola',
  dominios_permitidos: ['aluno.cps.sp.gov.br'],
  emails_permitidos: [],
  exige_aprovacao_cadastro: false,
  moderar_perdidos: false,
  permitir_registro_encontrado: true,
  local_retirada: 'Secretaria',
  instrucoes_retirada: 'Leve um documento.',
  dias_retencao: 90,
  limite_itens_dia: 10,
  limite_solicitacoes_ativas: 5,
  contato_email: 'secretaria@escola.invalid',
  contato_telefone: '(11) 0000-0000',
  horario_atendimento: 'Segunda a sexta, das 7h às 17h',
  endereco: '',
  atualizado_em: '',
}

const resumo = (id: string, titulo: string, tipo = 'encontrado', status = 'publicado') => ({
  id,
  tipo,
  titulo,
  descricao_publica: `${titulo} — exemplo.`,
  categoria_id: 2,
  categoria_nome: 'Garrafas e copos',
  categoria_icone: 'cup-soda',
  local_id: 3,
  local_nome: 'Cantina',
  data_ocorrencia: hoje,
  cor: 'azul',
  status,
  publicado_em: agora,
  imagem_capa: null,
  total: '2',
})
export const RESULTADOS = [
  resumo(IDS.item, 'Garrafa térmica azul'),
  resumo(IDS.perdido, 'Fone de ouvido branco', 'perdido'),
]

const detalhe = (dados: Record<string, unknown> = {}) => {
  const { imagem_capa: _c, total: _t, ...base } = RESULTADOS[0]
  return {
    ...base,
    local_detalhe: 'Perto do bebedouro',
    marca: null,
    dados_extras: {},
    motivo_status: null,
    criado_em: agora,
    imagens: [],
    eh_autor: false,
    ...dados,
  }
}

const PEDIDO = {
  id: IDS.pedido,
  status: 'em_analise',
  justificativa: 'Perdi no intervalo.',
  caracteristicas_informadas: 'Adesivo de gato na base.',
  motivo_decisao: null,
  criado_em: agora,
  atualizado_em: agora,
  item: {
    id: IDS.item,
    titulo: 'Garrafa térmica azul',
    status: 'publicado',
    tipo: 'encontrado',
    descricao_publica: '',
    categoria_nome: 'Garrafas e copos',
    categoria_icone: 'cup-soda',
    local_nome: 'Cantina',
    data_ocorrencia: hoje,
  },
  mensagens: [{ id: 'm1', do_admin: true, mensagem: 'Qual a cor da tampa?', criado_em: agora }],
  devolucao: null,
}

export type Papel = 'visitante' | 'usuario' | 'admin'

export type Api = { chamadas: { nome: string; corpo: unknown }[] }

/** Intercepta a API do Supabase e responde com os dados de exemplo. */
export async function simularApi(page: Page, papel: Papel, respostas: Record<string, unknown> = {}): Promise<Api> {
  const api: Api = { chamadas: [] }
  const perfil = {
    id: IDS.usuario,
    nome: papel === 'admin' ? 'Marta Secretaria' : 'Ana Souza',
    email: 'ana@aluno.cps.sp.gov.br',
    vinculo: 'aluno',
    turma: null,
    papel: papel === 'admin' ? 'admin' : 'usuario',
    situacao: 'ativo',
    anonimizado_em: null,
    avisos_email: true,
    criado_em: agora,
    atualizado_em: agora,
  }
  const padrao: Record<string, unknown> = {
    configuracoes: CONFIG,
    categorias: CATEGORIAS,
    locais: LOCAIS,
    perfis: perfil,
    notificacoes: [],
    itens: [],
    buscar_itens: RESULTADOS,
    obter_item: [detalhe()],
    historico_entidade: [],
    estatisticas_publicas: {
      encontrados_disponiveis: 1,
      perdidos_ativos: 1,
      devolvidos: 3,
      total_registros: 6,
      por_categoria: CATEGORIAS.map((c) => ({ id: c.id, nome: c.nome, slug: c.slug, icone: c.icone, total: 1 })),
    },
    minhas_solicitacoes: [],
    obter_solicitacao:
      papel === 'admin'
        ? {
            ...PEDIDO,
            administracao: {
              solicitante: {
                id: 's',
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
              outras_solicitacoes_ativas: 0,
            },
          }
        : { ...PEDIDO, administracao: null },
    resumo_admin: {
      itens_em_moderacao: 1,
      solicitacoes_pendentes: 1,
      solicitacoes_aguardando: 0,
      devolucoes_pendentes: 0,
      denuncias_abertas: 0,
      contas_pendentes: 0,
    },
    listar_itens_admin: [
      {
        id: IDS.item,
        tipo: 'encontrado',
        titulo: 'Blusa cinza',
        categoria_nome: 'Roupas e agasalhos',
        local_nome: 'Pátio',
        status: 'em_moderacao',
        autor_nome: 'Ana Souza',
        criado_em: agora,
        solicitacoes_ativas: '0',
        denuncias_abertas: '0',
        total: '1',
      },
    ],
    listar_solicitacoes_admin: [],
    listar_denuncias_admin: [],
    listar_usuarios_admin: [],
    listar_auditoria: [],
    sugerir_correspondencias: [],
    obter_configuracoes_admin: CONFIG,
    indicadores_admin: {
      periodo: { inicio: hoje, fim: hoje, categoria_id: null },
      total_registrados: 6,
      perdidos_registrados: 2,
      encontrados_registrados: 4,
      encontrados_publicados: 4,
      encontrados_devolvidos: 3,
      perdidos_recuperados_pelo_dono: 0,
      taxa_recuperacao: 75,
      devolucoes_no_periodo: 3,
      tempo_medio_devolucao_dias: 2.5,
      aguardando_moderacao: 1,
      solicitacoes_pendentes: 1,
      registros_ativos: 2,
      devolucoes_por_mes: [
        { mes: '2026-09', total: 1 },
        { mes: '2026-10', total: 0 },
        { mes: '2026-11', total: 2 },
      ],
      por_categoria: [
        { categoria: 'Garrafas e copos', total: 4 },
        { categoria: 'Roupas e agasalhos', total: 2 },
      ],
    },
  }
  const dados = { ...padrao, ...respostas }

  await page.route('http://localhost:54321/**', async (route: Route) => {
    const req = route.request()
    const nome = new URL(req.url()).pathname.split('/').pop() ?? ''
    api.chamadas.push({ nome, corpo: req.postDataJSON?.() ?? null })
    if (
      req.method() === 'PATCH' ||
      (req.method() === 'POST' && !req.url().includes('/rpc/') && !req.url().includes('/auth/'))
    ) {
      return route.fulfill({ status: 204, body: '' })
    }
    if (nome === 'logout') return route.fulfill({ status: 204, body: '' })
    const corpo = nome in dados ? dados[nome] : []
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) })
  })

  if (papel !== 'visitante') {
    const sessao = {
      access_token: 'cabecalho.eyJleHAiOjk5OTk5OTk5OTl9.assinatura',
      refresh_token: 'r',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: 9999999999,
      user: {
        id: IDS.usuario,
        email: perfil.email,
        aud: 'authenticated',
        role: 'authenticated',
        app_metadata: {},
        user_metadata: {},
        created_at: agora,
      },
    }
    await page.addInitScript((s) => localStorage.setItem('sb-localhost-auth-token', JSON.stringify(s)), sessao)
  }
  return api
}
