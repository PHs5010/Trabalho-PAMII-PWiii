/**
 * MODO DEMONSTRAÇÃO — banco de dados local, guardado apenas neste navegador.
 *
 * Usado quando o site não está ligado a um projeto Supabase. Reproduz as tabelas
 * do banco (supabase/migrations) para que a plataforma funcione numa
 * apresentação sem servidor. Os dados de exemplo são fictícios e identificados
 * (e-mails @demo.invalid). Não oferece a segurança de um servidor: qualquer
 * pessoa com acesso ao navegador pode alterar estes dados.
 */
import type {
  Categoria,
  Configuracoes,
  Denuncia,
  Devolucao,
  HistoricoStatus,
  Item,
  ItemDetalhesPrivados,
  ItemImagem,
  Local,
  Notificacao,
  Perfil,
  RegistroAuditoria,
  Solicitacao,
  SolicitacaoMensagem,
} from '@/types/database'
import { caminhoFotoExemplo, type ChaveFoto } from './fotos'

/** Conta de login da demonstração (a senha é guardada só como resumo SHA-256). */
export type UsuarioDemo = { id: string; email: string; senhaHash: string }

/** Tabelas das conversas entre alunos (migração 1300). */
export type ConversaRegistro = {
  id: string
  item_id: string
  solicitacao_id: string | null
  autor_item_id: string
  interessado_id: string
  status: 'aberta' | 'encerrada' | 'bloqueada'
  motivo_status: string | null
  lida_autor_em: string | null
  lida_interessado_em: string | null
  criado_em: string
  atualizado_em: string
}
export type ConversaMensagemRegistro = {
  id: string
  conversa_id: string
  autor_id: string | null
  texto: string
  oculta: boolean
  motivo_ocultacao: string | null
  criado_em: string
}
export type ConversaDenunciaRegistro = {
  id: string
  mensagem_id: string
  denunciante_id: string | null
  motivo: string
  status: 'aberta' | 'procedente' | 'improcedente'
  moderado_por: string | null
  criado_em: string
  moderado_em: string | null
}

/** O "banco de dados" inteiro da demonstração: uma lista para cada tabela do Supabase. */
export type Estado = {
  versao: number
  usuarios: UsuarioDemo[]
  perfis: Perfil[]
  configuracoes: Configuracoes
  categorias: Categoria[]
  locais: Local[]
  itens: Item[]
  detalhes: ItemDetalhesPrivados[]
  imagens: ItemImagem[]
  solicitacoes: Solicitacao[]
  mensagens: SolicitacaoMensagem[]
  devolucoes: Devolucao[]
  historico: HistoricoStatus[]
  notificacoes: Notificacao[]
  denuncias: Denuncia[]
  auditoria: RegistroAuditoria[]
  conversas: ConversaRegistro[]
  conversaMensagens: ConversaMensagemRegistro[]
  conversaDenuncias: ConversaDenunciaRegistro[]
  sequencia: number
}

/** Mude ao alterar a forma do estado: dados salvos de versões antigas são recriados. */
// Quando a estrutura muda, a versão sobe e os dados antigos do navegador são recriados.
export const VERSAO = 5
const CHAVE_ESTADO = 'achados-perdidos-demo:estado'
const CHAVE_ARQUIVOS = 'achados-perdidos-demo:arquivos'
const CHAVE_SESSAO = 'achados-perdidos-demo:sessao'

/** Senha de todas as contas de exemplo (aparece na tela de login da demonstração). */
export const SENHA_DEMO = 'Demo12345'
export const USUARIOS_DEMO = [
  {
    email: 'secretaria@demo.invalid',
    nome: 'Secretaria Acadêmica',
    papel: 'admin' as const,
    vinculo: 'funcionario' as const,
  },
  {
    email: 'ana@demo.invalid',
    nome: 'Ana Beatriz Rocha',
    papel: 'usuario' as const,
    vinculo: 'aluno' as const,
    turma: '2º Desenvolvimento de Sistemas',
  },
  {
    email: 'bruno@demo.invalid',
    nome: 'Bruno Henrique Lima',
    papel: 'usuario' as const,
    vinculo: 'aluno' as const,
    turma: '3º Administração',
  },
]

// ---------------------------------------------------------------- utilitários

/** Data e hora atual no formato ISO, como o banco grava. */
export function agora() {
  return new Date().toISOString()
}

/** Data de hoje no fuso da escola (AAAA-MM-DD). */
export function hoje() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

/** Data de `n` dias antes de `base` (AAAA-MM-DD), usada para espalhar os dados de exemplo no tempo. */
export function diasAtras(n: number, base = hoje()) {
  const d = new Date(`${base}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() - n)
  return d.toISOString().slice(0, 10)
}

/** Novo identificador único (UUID), igual aos do banco. */
export function novoId() {
  return crypto.randomUUID()
}

/** Resumo da senha (SHA-256). Na demonstração evita guardar a senha em texto puro. */
export async function resumoSenha(email: string, senha: string) {
  const bytes = new TextEncoder().encode(`${email.toLowerCase()}:${senha}`)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}

// ---------------------------------------------------------------- persistência

/** Lê do armazenamento do navegador; devolve null se não existir ou se o navegador bloquear. */
function lerJson<T>(chave: string): T | null {
  try {
    const texto = localStorage.getItem(chave)
    return texto ? (JSON.parse(texto) as T) : null
  } catch {
    return null
  }
}

/** Grava no armazenamento do navegador; devolve false se não houver espaço. */
function gravarJson(chave: string, valor: unknown) {
  try {
    localStorage.setItem(chave, JSON.stringify(valor))
    return true
  } catch {
    return false
  }
}

/** Carrega os dados salvos, ignorando os de uma versão antiga. */
export function carregarEstado(): Estado | null {
  const estado = lerJson<Estado>(CHAVE_ESTADO)
  return estado && estado.versao === VERSAO ? estado : null
}

export function salvarEstado(estado: Estado) {
  gravarJson(CHAVE_ESTADO, estado)
}

/** Fotos enviadas na demonstração (caminho → imagem em base64). */
export function lerArquivos(): Record<string, string> {
  return lerJson<Record<string, string>>(CHAVE_ARQUIVOS) ?? {}
}

/** Retorna false quando o espaço do navegador acabou. */
export function salvarArquivos(arquivos: Record<string, string>) {
  return gravarJson(CHAVE_ARQUIVOS, arquivos)
}

/** Id de quem está logado, ou null. */
export function lerSessao(): string | null {
  try {
    return localStorage.getItem(CHAVE_SESSAO)
  } catch {
    return null
  }
}

export function gravarSessao(usuarioId: string | null) {
  try {
    if (usuarioId) localStorage.setItem(CHAVE_SESSAO, usuarioId)
    else localStorage.removeItem(CHAVE_SESSAO)
  } catch {
    // Sem armazenamento disponível: a sessão dura até recarregar a página.
  }
}

/** Botão "Recomeçar demonstração": apaga tudo e volta aos dados de exemplo. */
export function apagarTudo() {
  try {
    for (const chave of [CHAVE_ESTADO, CHAVE_ARQUIVOS, CHAVE_SESSAO]) localStorage.removeItem(chave)
  } catch {
    // ignora
  }
}

// ---------------------------------------------------------------- dados de referência (iguais a 0500_dados_iniciais.sql)

/** Mudanças de situação permitidas (de → para), as mesmas da tabela transicoes_status do banco. */
export const TRANSICOES: Record<'item' | 'solicitacao', [string, string][]> = {
  item: [
    ['em_moderacao', 'publicado'],
    ['em_moderacao', 'rejeitado'],
    ['em_moderacao', 'removido'],
    ['rejeitado', 'em_moderacao'],
    ['rejeitado', 'removido'],
    ['publicado', 'em_devolucao'],
    ['publicado', 'devolvido'],
    ['publicado', 'resolvido'],
    ['publicado', 'arquivado'],
    ['publicado', 'removido'],
    ['publicado', 'em_moderacao'],
    ['em_devolucao', 'publicado'],
    ['em_devolucao', 'devolvido'],
    ['arquivado', 'publicado'],
    ['arquivado', 'removido'],
  ],
  solicitacao: [
    ['pendente', 'em_analise'],
    ['pendente', 'aguardando_informacoes'],
    ['pendente', 'aprovada'],
    ['pendente', 'rejeitada'],
    ['pendente', 'cancelada'],
    ['em_analise', 'aguardando_informacoes'],
    ['em_analise', 'aprovada'],
    ['em_analise', 'rejeitada'],
    ['aguardando_informacoes', 'em_analise'],
    ['aguardando_informacoes', 'rejeitada'],
    ['aguardando_informacoes', 'cancelada'],
    ['aprovada', 'rejeitada'],
  ],
}

/** Categorias iniciais: nome, identificador, ícone, ordem e campos específicos. */
const CATEGORIAS: [string, string, string, number, Categoria['campos_extras']][] = [
  [
    'Roupas e agasalhos',
    'roupas',
    'shirt',
    1,
    [
      { chave: 'tamanho', rotulo: 'Tamanho', max: 20 },
      { chave: 'tecido', rotulo: 'Tecido ou material', max: 40 },
    ],
  ],
  ['Garrafas e copos', 'garrafas', 'cup-soda', 2, [{ chave: 'capacidade', rotulo: 'Capacidade aproximada', max: 20 }]],
  ['Estojos e material escolar', 'material-escolar', 'pencil-ruler', 3, []],
  [
    'Cadernos e livros',
    'cadernos-livros',
    'book-open',
    4,
    [{ chave: 'disciplina', rotulo: 'Disciplina ou título', max: 60 }],
  ],
  ['Eletrônicos', 'eletronicos', 'headphones', 5, [{ chave: 'modelo', rotulo: 'Modelo', max: 60 }]],
  [
    'Chaves',
    'chaves',
    'key-round',
    6,
    [
      { chave: 'quantidade', rotulo: 'Quantidade de chaves', max: 10 },
      { chave: 'chaveiro', rotulo: 'Chaveiro', max: 60 },
    ],
  ],
  ['Documentos e cartões', 'documentos', 'id-card', 7, []],
  ['Bolsas e mochilas', 'bolsas-mochilas', 'backpack', 8, []],
  ['Acessórios', 'acessorios', 'glasses', 9, []],
  ['Outros', 'outros', 'package', 99, []],
]

/** Locais iniciais da escola. */
const LOCAIS = [
  'Sala de aula',
  'Pátio',
  'Cantina',
  'Biblioteca',
  'Quadra',
  'Laboratório de informática',
  'Auditório',
  'Banheiros',
  'Corredores',
  'Secretaria',
  'Entrada / portaria',
  'Outro local',
]

// ---------------------------------------------------------------- dados de exemplo

/** Cria o banco inicial com dados de exemplo (fictícios e identificados). */
export async function criarEstadoInicial(): Promise<Estado> {
  const criadoEm = agora()
  const estado: Estado = {
    versao: VERSAO,
    usuarios: [],
    perfis: [],
    configuracoes: {
      id: 1,
      nome_instituicao: 'Etec Prof. Camargo Aranha',
      dominios_permitidos: ['aluno.cps.sp.gov.br'],
      emails_permitidos: [],
      exige_aprovacao_cadastro: false,
      moderar_perdidos: false,
      permitir_registro_encontrado: true,
      local_retirada: 'Secretaria acadêmica',
      instrucoes_retirada:
        'Compareça à secretaria com documento com foto ou carteirinha da Etec. A entrega só ocorre após conferência presencial.',
      dias_retencao: 90,
      limite_itens_dia: 10,
      limite_solicitacoes_ativas: 5,
      contato_email: '',
      contato_telefone: '',
      horario_atendimento: 'Segunda a sexta, das 7h às 22h',
      endereco: 'Rua Marcial, 25 - Mooca, São Paulo - SP, 03169-040',
      atualizado_em: criadoEm,
    },
    categorias: CATEGORIAS.map(([nome, slug, icone, ordem, campos_extras], i) => ({
      id: i + 1,
      nome,
      slug,
      icone,
      ordem,
      campos_extras,
      ativa: true,
      criado_em: criadoEm,
    })),
    locais: LOCAIS.map((nome, i) => ({ id: i + 1, nome, descricao: null, ativo: true, criado_em: criadoEm })),
    itens: [],
    detalhes: [],
    imagens: [],
    solicitacoes: [],
    mensagens: [],
    devolucoes: [],
    historico: [],
    notificacoes: [],
    denuncias: [],
    auditoria: [],
    conversas: [],
    conversaMensagens: [],
    conversaDenuncias: [],
    sequencia: 1,
  }

  const ids: Record<string, string> = {}
  for (const u of USUARIOS_DEMO) {
    const id = novoId()
    ids[u.email] = id
    estado.usuarios.push({ id, email: u.email, senhaHash: await resumoSenha(u.email, SENHA_DEMO) })
    estado.perfis.push({
      id,
      nome: u.nome,
      email: u.email,
      vinculo: u.vinculo,
      turma: ('turma' in u && u.turma) || null,
      papel: u.papel,
      situacao: 'ativo',
      anonimizado_em: null,
      avisos_email: true,
      criado_em: criadoEm,
      atualizado_em: criadoEm,
    })
  }
  const secretaria = ids['secretaria@demo.invalid']
  const ana = ids['ana@demo.invalid']
  const bruno = ids['bruno@demo.invalid']
  const categoria = (slug: string) => estado.categorias.find((c) => c.slug === slug)!.id
  const local = (nome: string) => estado.locais.find((l) => l.nome === nome)!.id

  type Exemplo = {
    tipo: Item['tipo']
    titulo: string
    descricao: string
    categoria: string
    local: string
    dias: number
    cor: string
    marca?: string
    extras?: Record<string, string>
    autor: string
    status: Item['status']
    oculto: string
    detalhe?: string
    /** Foto real do objeto (src/demo/fotos). */
    foto?: ChaveFoto
    /** Só para devolvidos: há quantos dias foi entregue e para quem. */
    devolvidoHa?: number
    recebedor?: string
  }
  const exemplos: Exemplo[] = [
    {
      tipo: 'encontrado',
      titulo: 'Garrafa térmica azul',
      descricao: 'Garrafa de metal encontrada sobre uma mesa da cantina.',
      categoria: 'garrafas',
      local: 'Cantina',
      dias: 3,
      cor: 'azul',
      marca: 'Stanley',
      extras: { capacidade: '1 litro' },
      autor: secretaria,
      status: 'publicado',
      oculto: 'Adesivo de estrela na base; um amassado perto do fundo.',
      detalhe: 'Perto do bebedouro',
      foto: 'garrafa-azul',
    },
    {
      tipo: 'encontrado',
      titulo: 'Blusa de moletom cinza-escuro',
      descricao: 'Blusa com capuz e estampa na frente, deixada na arquibancada depois da educação física.',
      categoria: 'roupas',
      local: 'Quadra',
      dias: 5,
      cor: 'cinza',
      extras: { tamanho: 'M' },
      autor: secretaria,
      status: 'publicado',
      oculto: 'Nome bordado na etiqueta interna.',
      foto: 'moletom',
    },
    {
      tipo: 'encontrado',
      titulo: 'Fone de ouvido branco',
      descricao: 'Fone sem fio com estojo branco, encontrado no corredor do 2º andar, perto das salas de DS.',
      categoria: 'eletronicos',
      local: 'Corredores',
      dias: 2,
      cor: 'branco',
      autor: secretaria,
      status: 'publicado',
      oculto: 'Estojo com um arranhão em forma de X na parte de trás.',
      foto: 'fone',
    },
    {
      tipo: 'encontrado',
      titulo: 'Caderno de matemática',
      descricao: 'Caderno de capa verde mesclada, esquecido na biblioteca.',
      categoria: 'cadernos-livros',
      local: 'Biblioteca',
      dias: 8,
      cor: 'verde',
      extras: { disciplina: 'Matemática' },
      autor: secretaria,
      status: 'publicado',
      oculto: 'Desenho de foguete na última página.',
      foto: 'caderno',
    },
    {
      tipo: 'encontrado',
      titulo: 'Estojo de bolinhas coloridas',
      descricao: 'Estojo de tecido cinza com bolinhas coloridas e zíper preto.',
      categoria: 'material-escolar',
      local: 'Sala de aula',
      dias: 1,
      cor: 'multicolorido',
      autor: bruno,
      status: 'em_moderacao',
      oculto: 'Dentro tem uma borracha com o nome escrito à caneta.',
      foto: 'estojo',
    },
    {
      tipo: 'encontrado',
      titulo: 'Molho de chaves com mosquetão',
      descricao: 'Várias chaves presas num mosquetão, encontradas no pátio.',
      categoria: 'chaves',
      local: 'Pátio',
      dias: 20,
      cor: 'prata',
      autor: secretaria,
      status: 'devolvido',
      oculto: 'Uma das chaves é de cadeado pequeno, com número gravado.',
      foto: 'chaves',
      devolvidoHa: 16,
      recebedor: 'Carlos Eduardo',
    },
    {
      tipo: 'encontrado',
      titulo: 'Calculadora financeira HP 12C',
      descricao: 'Calculadora financeira esquecida no auditório depois da palestra de Contabilidade.',
      categoria: 'eletronicos',
      local: 'Auditório',
      dias: 4,
      cor: 'preto',
      marca: 'HP',
      autor: secretaria,
      status: 'publicado',
      oculto: 'Iniciais gravadas na parte de trás com corretivo.',
      foto: 'calculadora',
    },
    {
      tipo: 'encontrado',
      titulo: 'Óculos de grau com armação preta',
      descricao: 'Óculos de armação fina, sem estojo, encontrado numa mesa da biblioteca.',
      categoria: 'acessorios',
      local: 'Biblioteca',
      dias: 6,
      cor: 'preto',
      autor: secretaria,
      status: 'publicado',
      oculto: 'Uma das hastes está levemente torta.',
      foto: 'oculos',
    },
    {
      tipo: 'perdido',
      titulo: 'Boné xadrez azul e vermelho',
      descricao: 'Perdi meu boné xadrez na quadra durante o interclasse.',
      categoria: 'acessorios',
      local: 'Quadra',
      dias: 3,
      cor: 'azul',
      autor: bruno,
      status: 'publicado',
      oculto: 'Tem o número 10 escrito por dentro da aba.',
      foto: 'bone',
    },
    {
      tipo: 'encontrado',
      titulo: 'Pen drive preto',
      descricao: 'Pen drive deixado conectado num computador do laboratório de informática.',
      categoria: 'eletronicos',
      local: 'Laboratório de informática',
      dias: 45,
      cor: 'preto',
      marca: 'SanDisk',
      autor: secretaria,
      status: 'devolvido',
      oculto: 'Tem uma pasta chamada Trabalho com os arquivos do grupo.',
      foto: 'pendrive',
      devolvidoHa: 42,
      recebedor: 'Larissa Martins',
    },
    {
      tipo: 'encontrado',
      titulo: 'Jaqueta jeans',
      descricao: 'Jaqueta jeans azul-clara deixada numa cadeira do pátio.',
      categoria: 'roupas',
      local: 'Pátio',
      dias: 70,
      cor: 'azul',
      extras: { tamanho: 'P' },
      autor: secretaria,
      status: 'devolvido',
      oculto: 'Botton de banda preso no bolso interno.',
      foto: 'jaqueta',
      devolvidoHa: 66,
      recebedor: 'Gabriel Souza',
    },
    {
      tipo: 'encontrado',
      titulo: 'Cabo de carregador USB',
      descricao: 'Cabo trançado preto e amarelo, encontrado na tomada da sala 12.',
      categoria: 'eletronicos',
      local: 'Sala de aula',
      dias: 30,
      cor: 'preto',
      autor: ana,
      status: 'devolvido',
      oculto: 'Fita isolante azul perto do conector.',
      foto: 'cabo-carregador',
      devolvidoHa: 27,
      recebedor: 'Pedro Alves',
    },
    {
      tipo: 'perdido',
      titulo: 'Garrafa térmica azul',
      descricao: 'Perdi minha garrafa de metal no intervalo. A foto é de uma igual à minha.',
      categoria: 'garrafas',
      local: 'Cantina',
      dias: 4,
      cor: 'azul',
      marca: 'Stanley',
      autor: ana,
      status: 'publicado',
      oculto: 'Adesivo de estrela na base.',
      foto: 'garrafa-termica',
    },
    {
      tipo: 'perdido',
      titulo: 'Mochila preta',
      descricao:
        'Mochila preta com bolso lateral. Acho que deixei no laboratório de informática depois da aula de programação.',
      categoria: 'bolsas-mochilas',
      local: 'Laboratório de informática',
      dias: 6,
      cor: 'preto',
      autor: bruno,
      status: 'publicado',
      oculto: 'Tem um broche de banda no bolso da frente.',
      foto: 'mochila',
    },
  ]

  for (const e of exemplos) {
    const id = novoId()
    const quando = new Date(Date.now() - e.dias * 86_400_000 + 3_600_000).toISOString()
    estado.itens.push({
      id,
      tipo: e.tipo,
      titulo: e.titulo,
      descricao_publica: e.descricao,
      categoria_id: categoria(e.categoria),
      local_id: local(e.local),
      local_detalhe: e.detalhe ?? null,
      data_ocorrencia: diasAtras(e.dias),
      cor: e.cor,
      marca: e.marca ?? null,
      dados_extras: e.extras ?? {},
      status: e.status,
      motivo_status: null,
      criado_por: e.autor,
      criado_em: quando,
      publicado_em: e.status === 'em_moderacao' ? null : quando,
      atualizado_em: quando,
    })
    estado.detalhes.push({ item_id: id, caracteristicas_identificacao: e.oculto, informacoes_complementares: null })
    if (e.foto) {
      estado.imagens.push({
        id: novoId(),
        item_id: id,
        caminho_storage: caminhoFotoExemplo(id, e.foto),
        mime: 'image/webp',
        tamanho_bytes: 0,
        largura: null,
        altura: null,
        ordem: 0,
        criado_em: quando,
      })
    }
    estado.historico.push({
      id: estado.sequencia++,
      entidade: 'item',
      entidade_id: id,
      status_anterior: null,
      status_novo: e.status === 'em_moderacao' ? 'em_moderacao' : 'publicado',
      ator_id: e.autor,
      motivo: null,
      criado_em: quando,
    })
    if (e.status === 'devolvido') {
      estado.historico.push({
        id: estado.sequencia++,
        entidade: 'item',
        entidade_id: id,
        status_anterior: 'publicado',
        status_novo: 'devolvido',
        ator_id: secretaria,
        motivo: 'Devolução confirmada pela administração',
        criado_em: new Date(Date.now() - (e.devolvidoHa ?? 1) * 86_400_000).toISOString(),
      })
      estado.devolucoes.push({
        id: novoId(),
        item_id: id,
        solicitacao_id: null,
        recebedor_id: null,
        recebedor_nome: e.recebedor ?? 'Aluno(a)',
        entregue_por: secretaria,
        data_devolucao: diasAtras(e.devolvidoHa ?? 1),
        observacoes: 'Documento conferido na secretaria.',
        confirmado_em: new Date(Date.now() - (e.devolvidoHa ?? 1) * 86_400_000).toISOString(),
      })
    }
  }

  // Ana pediu a garrafa encontrada; o pedido está em análise.
  const garrafa = estado.itens[0]
  const pedido: Solicitacao = {
    id: novoId(),
    item_id: garrafa.id,
    solicitante_id: ana,
    justificativa: 'Perdi minha garrafa na cantina na segunda-feira, no intervalo.',
    caracteristicas_informadas: 'Tem um adesivo de estrela na base e a tampa é preta.',
    status: 'em_analise',
    motivo_decisao: null,
    analisado_por: secretaria,
    criado_em: criadoEm,
    atualizado_em: criadoEm,
  }
  estado.solicitacoes.push(pedido)
  estado.historico.push(
    {
      id: estado.sequencia++,
      entidade: 'solicitacao',
      entidade_id: pedido.id,
      status_anterior: null,
      status_novo: 'pendente',
      ator_id: ana,
      motivo: null,
      criado_em: criadoEm,
    },
    {
      id: estado.sequencia++,
      entidade: 'solicitacao',
      entidade_id: pedido.id,
      status_anterior: 'pendente',
      status_novo: 'em_analise',
      ator_id: secretaria,
      motivo: null,
      criado_em: criadoEm,
    },
  )
  estado.notificacoes.push(
    {
      id: novoId(),
      usuario_id: secretaria,
      tipo: 'item_atualizado',
      titulo: 'Novo objeto aguardando moderação',
      mensagem: '"Estojo de bolinhas coloridas" foi registrado e aguarda análise.',
      link: '/admin/moderacao',
      lida_em: null,
      criado_em: criadoEm,
    },
    {
      id: novoId(),
      usuario_id: ana,
      tipo: 'solicitacao_atualizada',
      titulo: 'Seu pedido está em análise',
      mensagem: 'A administração começou a analisar seu pedido de recuperação.',
      link: `/minhas-solicitacoes/${pedido.id}`,
      lida_em: null,
      criado_em: criadoEm,
    },
  )

  // Ana viu o boné que o Bruno perdeu e escreveu pela conversa protegida.
  const bone = estado.itens.find((i) => i.titulo.startsWith('Boné'))!
  const conversa: ConversaRegistro = {
    id: novoId(),
    item_id: bone.id,
    solicitacao_id: null,
    autor_item_id: bruno,
    interessado_id: ana,
    status: 'aberta',
    motivo_status: null,
    lida_autor_em: null,
    lida_interessado_em: criadoEm,
    criado_em: criadoEm,
    atualizado_em: criadoEm,
  }
  estado.conversas.push(conversa)
  estado.conversaMensagens.push({
    id: novoId(),
    conversa_id: conversa.id,
    autor_id: ana,
    texto:
      'Oi, Bruno! Vi um boné xadrez azul e vermelho no auditório depois da palestra. Era o seu? Se quiser, aviso a secretaria para guardar.',
    oculta: false,
    motivo_ocultacao: null,
    criado_em: criadoEm,
  })
  estado.notificacoes.push({
    id: novoId(),
    usuario_id: bruno,
    tipo: 'nova_mensagem',
    titulo: 'Nova mensagem',
    mensagem: `Ana enviou uma mensagem sobre "${bone.titulo}".`,
    link: `/conversas/${conversa.id}`,
    lida_em: null,
    criado_em: criadoEm,
  })
  return estado
}
