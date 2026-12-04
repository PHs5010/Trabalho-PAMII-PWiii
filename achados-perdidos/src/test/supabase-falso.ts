/**
 * Cliente Supabase FALSO, usado somente nos testes de interface.
 * Imita a forma da API do supabase-js para verificar o que a interface envia e
 * como reage às respostas. As regras de segurança são testadas no banco real
 * (tests/banco), não aqui.
 */
import { vi } from 'vitest'
import type { Perfil } from '@/types/database'

type Linha = Record<string, unknown>
type Resposta = { data: unknown; error: unknown }

/** Dados prontos que os testes podem usar. */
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
export const CONFIGURACOES = {
  id: 1,
  nome_instituicao: 'Escola',
  dominios_permitidos: ['aluno.cps.sp.gov.br'],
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

/** Cria um perfil de exemplo; os testes trocam só os campos que importam. */
export function perfilFalso(dados: Partial<Perfil> = {}): Perfil {
  return {
    id: 'usuario-1',
    nome: 'Ana Souza',
    email: 'ana@aluno.cps.sp.gov.br',
    vinculo: 'aluno',
    turma: null,
    papel: 'usuario',
    situacao: 'ativo',
    anonimizado_em: null,
    avisos_email: true,
    criado_em: '',
    atualizado_em: '',
    ...dados,
  }
}

/** Imita from('tabela').select().eq()...: guarda os filtros e responde com as linhas do estado falso. */
function criarConsulta(tabela: string, estado: EstadoFalso) {
  const filtros: [string, unknown][] = []
  const filtrosExtras: [string, string, unknown][] = []
  let operacao: 'select' | 'update' | 'insert' = 'select'
  let valores: Linha | null = null
  const executar = (): Resposta => {
    if (estado.erros[tabela]) return { data: null, error: estado.erros[tabela] }
    if (operacao === 'insert') {
      estado.insercoes.push({ tabela, valores })
      return { data: null, error: null }
    }
    if (operacao === 'update') {
      estado.atualizacoes.push({
        tabela,
        valores,
        filtros: [...filtros],
        ...(filtrosExtras.length ? { extras: [...filtrosExtras] } : {}),
      })
      return { data: null, error: null }
    }
    const linhas = (estado.tabelas[tabela] ?? []).filter((l) => filtros.every(([c, v]) => String(l[c]) === String(v)))
    return { data: linhas, error: null }
  }
  const consulta = {
    select: () => consulta,
    update: (v: Linha) => {
      operacao = 'update'
      valores = v
      return consulta
    },
    insert: (v: Linha) => {
      operacao = 'insert'
      valores = v
      return consulta
    },
    eq: (c: string, v: unknown) => {
      filtros.push([c, v])
      return consulta
    },
    // Filtros abaixo são registrados para as asserções, mas não aplicados aos dados falsos.
    is: (c: string, v: unknown) => {
      filtrosExtras.push(['is', c, v])
      return consulta
    },
    in: (c: string, v: unknown) => {
      filtrosExtras.push(['in', c, v])
      return consulta
    },
    neq: () => consulta,
    order: () => consulta,
    limit: () => consulta,
    maybeSingle: async () => {
      const r = executar()
      return { ...r, data: (r.data as Linha[] | null)?.[0] ?? null }
    },
    single: async () => {
      const r = executar()
      return { ...r, data: (r.data as Linha[] | null)?.[0] ?? null }
    },
    then: (ok: (r: Resposta) => unknown, falha?: (e: unknown) => unknown) =>
      Promise.resolve(executar()).then(ok, falha),
  }
  return consulta
}

/** O que o teste prepara (sessão, tabelas, erros) e o que a tela enviou (atualizações e inserções). */
type EstadoFalso = {
  sessao: { user: { id: string; email: string } } | null
  tabelas: Record<string, Linha[]>
  erros: Record<string, unknown>
  atualizacoes: {
    tabela: string
    valores: Linha | null
    filtros: [string, unknown][]
    extras?: [string, string, unknown][]
  }[]
  insercoes: { tabela: string; valores: Linha | null }[]
}

const estado: EstadoFalso = { sessao: null, tabelas: {}, erros: {}, atualizacoes: [], insercoes: [] }

/** Respostas das funções do banco quando o teste não define outra. */
const respostasRpcPadrao: Record<string, unknown> = {
  buscar_itens: [],
  obter_item: [],
  estatisticas_publicas: {
    encontrados_disponiveis: 0,
    perdidos_ativos: 0,
    devolvidos: 0,
    total_registros: 0,
    por_categoria: [],
  },
}

/** O cliente falso em si. vi.fn() permite ao teste conferir com quais argumentos cada função foi chamada. */
export const supabaseFalso = {
  estado,
  auth: {
    getSession: vi.fn(async () => ({ data: { session: estado.sessao }, error: null })),
    onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: () => {} } } })),
    signInWithPassword: vi.fn(async (): Promise<Resposta> => ({ data: {}, error: null })),
    signUp: vi.fn(async (): Promise<Resposta> => ({ data: { session: null, user: {} }, error: null })),
    resetPasswordForEmail: vi.fn(async (): Promise<Resposta> => ({ data: {}, error: null })),
    updateUser: vi.fn(async (): Promise<Resposta> => ({ data: {}, error: null })),
    signOut: vi.fn(async () => ({ error: null })),
  },
  from: vi.fn((tabela: string) => criarConsulta(tabela, estado)),
  rpc: vi.fn(async (nome: string, _args?: unknown): Promise<Resposta> => ({
    data: respostasRpcPadrao[nome] ?? null,
    error: null,
  })),
  storage: {
    from: vi.fn(() => ({
      createSignedUrls: vi.fn(async (caminhos: string[]) => ({
        data: caminhos.map((c) => ({ path: c, signedUrl: `https://arquivos.teste/${c}`, error: null })),
        error: null,
      })),
      upload: vi.fn(async () => ({ data: {}, error: null })),
      remove: vi.fn(async () => ({ data: [], error: null })),
    })),
  },
}

/** Restaura o estado inicial; com `perfil`, simula uma pessoa logada. */
/** Limpa tudo entre um teste e outro (opcionalmente já com alguém logado). */
export function reiniciarSupabaseFalso({ perfil }: { perfil?: Perfil } = {}) {
  vi.clearAllMocks()
  estado.sessao = perfil ? { user: { id: perfil.id, email: perfil.email ?? '' } } : null
  estado.tabelas = {
    configuracoes: [CONFIGURACOES],
    categorias: CATEGORIAS,
    locais: LOCAIS,
    perfis: perfil ? [perfil as unknown as Linha] : [],
    itens: [],
    item_imagens: [],
    itens_detalhes_privados: [],
    notificacoes: [],
  }
  estado.erros = {}
  estado.atualizacoes = []
  estado.insercoes = []
  supabaseFalso.rpc.mockImplementation(async (nome: string) => ({
    data: respostasRpcPadrao[nome] ?? null,
    error: null,
  }))
}
