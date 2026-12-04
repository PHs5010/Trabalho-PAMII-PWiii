/**
 * MODO DEMONSTRAÇÃO — cliente com a mesma interface usada do supabase-js
 * (auth, from, rpc, storage), funcionando sobre o banco local do navegador.
 * As leituras de tabelas aplicam as mesmas restrições das políticas RLS.
 */
import type { Configuracoes, Perfil } from '@/types/database'
import {
  agora,
  apagarTudo,
  carregarEstado,
  criarEstadoInicial,
  gravarSessao,
  lerArquivos,
  lerSessao,
  novoId,
  resumoSenha,
  salvarArquivos,
  salvarEstado,
  type Estado,
} from './estado'
import { ErroBanco, ordenarNotificacoes, RegrasDemo } from './regras'
import { fotoExemplo } from './fotos'

type Linha = Record<string, unknown> // uma linha de tabela
type Resposta<T = unknown> = { data: T; error: unknown } // mesmo formato de resposta do supabase-js
type Evento = 'INITIAL_SESSION' | 'SIGNED_IN' | 'SIGNED_OUT' | 'USER_UPDATED'
type Ouvinte = (evento: Evento, sessao: SessaoDemo | null) => void
export type SessaoDemo = { user: { id: string; email: string }; access_token: string }

/** Colunas das configurações que qualquer pessoa pode ler (as outras, como os limites internos, não). */
const COLUNAS_PUBLICAS_CONFIG: (keyof Configuracoes)[] = [
  'id',
  'nome_instituicao',
  'dominios_permitidos',
  'exige_aprovacao_cadastro',
  'moderar_perdidos',
  'permitir_registro_encontrado',
  'local_retirada',
  'instrucoes_retirada',
  'dias_retencao',
  'limite_itens_dia',
  'limite_solicitacoes_ativas',
  'contato_email',
  'contato_telefone',
  'horario_atendimento',
  'endereco',
  'atualizado_em',
]

/** Converte um erro das regras no formato de erro que o Supabase devolveria. */
function falha(erro: unknown): Resposta<null> {
  if (erro instanceof ErroBanco)
    return { data: null, error: { message: erro.message, hint: erro.hint, code: erro.code } }
  return { data: null, error: { message: erro instanceof Error ? erro.message : String(erro) } }
}

/** Erro igual ao do PostgreSQL quando falta permissão (código 42501). */
const semPermissao = () => ({ message: 'permission denied', code: '42501' })

/** Cria o cliente falso. O resto do site o usa sem saber que não é o Supabase de verdade. */
export function criarClienteDemo() {
  let estado: Estado | null = carregarEstado()
  let preparando: Promise<Estado> | null = null
  let arquivos = lerArquivos()
  const ouvintes = new Set<Ouvinte>()

  /** Devolve o "banco" do navegador; na primeira vez, cria os dados de exemplo (só uma vez, mesmo com chamadas simultâneas). */
  async function obterEstado() {
    if (estado) return estado
    preparando ??= criarEstadoInicial().then((novo) => {
      estado = novo
      salvarEstado(novo)
      return novo
    })
    return preparando
  }

  /** Quem está logado agora (o id fica guardado no navegador). */
  function sessaoAtual(e: Estado): SessaoDemo | null {
    const id = lerSessao()
    const usuario = id ? e.usuarios.find((u) => u.id === id) : undefined
    return usuario ? { user: { id: usuario.id, email: usuario.email }, access_token: 'demonstracao' } : null
  }

  /** Avisa a tela que alguém entrou ou saiu da conta (igual ao onAuthStateChange do Supabase). */
  function emitir(evento: Evento, sessao: SessaoDemo | null) {
    for (const o of ouvintes) o(evento, sessao)
  }

  /** Cria as regras de negócio já sabendo quem é o usuário atual. */
  async function regras() {
    const e = await obterEstado()
    return {
      e,
      r: new RegrasDemo(e, sessaoAtual(e)?.user.id ?? null, {
        existe: (c) => c in arquivos,
        tamanho: (c) => Math.round(((arquivos[c]?.length ?? 0) * 3) / 4),
      }),
    }
  }

  /** Executa uma operação e só grava o estado se ela terminar sem erro (como uma transação). */
  async function transacao<T>(operacao: (r: RegrasDemo, e: Estado) => T): Promise<Resposta<T | null>> {
    const e = await obterEstado()
    const copia = structuredClone(e)
    try {
      const { r } = await regras()
      const resultado = operacao(r, e)
      salvarEstado(e)
      return { data: resultado, error: null }
    } catch (erro) {
      Object.assign(e, copia)
      return falha(erro)
    }
  }

  // ------------------------------------------------------------ leitura e escrita de tabelas (com as regras do RLS)

  /** Linhas de cada tabela que o usuário pode ver: é a mesma lógica das políticas RLS do banco. */
  function visiveis(tabela: string, e: Estado, r: RegrasDemo, uid: string | null): Linha[] {
    const admin = r.ehAdmin()
    switch (tabela) {
      case 'configuracoes':
        return [Object.fromEntries(COLUNAS_PUBLICAS_CONFIG.map((c) => [c, e.configuracoes[c]]))]
      case 'perfis':
        return e.perfis.filter((p) => p.id === uid || admin)
      case 'categorias':
        return e.categorias.filter((c) => c.ativa || admin)
      case 'locais':
        return e.locais.filter((l) => l.ativo || admin)
      case 'itens':
        return e.itens.filter((i) => i.criado_por === uid || admin)
      case 'itens_detalhes_privados':
        return e.detalhes.filter((d) => admin || e.itens.some((i) => i.id === d.item_id && i.criado_por === uid))
      case 'item_imagens':
        return e.imagens.filter((m) => r.podeVerImagem(m.item_id))
      case 'notificacoes':
        return ordenarNotificacoes(e.notificacoes.filter((n) => n.usuario_id === uid))
      default:
        return []
    }
  }

  /**
   * Imita o "construtor de consultas" do supabase-js: from('tabela').select().eq(...).order(...).
   * Cada método guarda um filtro e devolve o próprio objeto; ao final, a consulta roda sobre `visiveis`.
   */
  function consulta(tabela: string) {
    const filtros: ((l: Linha) => boolean)[] = []
    const ordem: [string, boolean][] = []
    let limite = Infinity
    let operacao: 'select' | 'update' | 'insert' = 'select'
    let valores: Linha = {}

    async function executar(): Promise<Resposta<Linha[] | null>> {
      const { e, r } = await regras()
      const uid = sessaoAtual(e)?.user.id ?? null
      if (operacao === 'select') {
        let linhas = visiveis(tabela, e, r, uid).filter((l) => filtros.every((f) => f(l)))
        for (const [coluna, ascendente] of [...ordem].reverse()) {
          linhas = [...linhas].sort((a, b) => {
            const x = a[coluna] as string | number
            const y = b[coluna] as string | number
            return (x < y ? -1 : x > y ? 1 : 0) * (ascendente ? 1 : -1)
          })
        }
        return { data: structuredClone(linhas.slice(0, limite)), error: null }
      }
      return transacao((regrasAtuais, est) => {
        if (operacao === 'update') atualizar(tabela, est, regrasAtuais, uid)
        else inserir(tabela, est, regrasAtuais)
        return null
      })
    }

    function atualizar(t: string, e: Estado, r: RegrasDemo, uid: string | null) {
      const alvos = visiveis(t, e, r, uid).filter((l) => filtros.every((f) => f(l)))
      const colunas = Object.keys(valores)
      const permitidas: Record<string, string[]> = {
        perfis: ['nome', 'vinculo', 'turma', 'avisos_email'],
        notificacoes: ['lida_em'],
        categorias: ['nome', 'slug', 'icone', 'campos_extras', 'ordem', 'ativa'],
        locais: ['nome', 'descricao', 'ativo'],
      }
      if (!permitidas[t] || colunas.some((c) => !permitidas[t].includes(c)))
        throw new ErroBanco(undefined, 'permission denied', '42501')
      if ((t === 'categorias' || t === 'locais') && !r.ehAdmin()) return // RLS: nenhuma linha afetada
      if (t === 'perfis' && !r.usuarioAtivo()) return
      for (const alvo of alvos) {
        const original = (
          t === 'perfis'
            ? e.perfis
            : t === 'notificacoes'
              ? e.notificacoes
              : t === 'categorias'
                ? e.categorias
                : e.locais
        ).find((x) => x.id === alvo.id) as Linha | undefined
        if (!original) continue
        if (t === 'perfis' && original.id !== uid) continue
        if (t === 'categorias') r.validarCategoria({ ...(original as object), ...valores })
        Object.assign(original, valores)
        if (t === 'perfis') (original as Perfil).atualizado_em = agora()
        if (t === 'categorias' || t === 'locais')
          r.auditar(`update_${t}`, t, String(original.id), { depois: { ...original } })
      }
    }

    function inserir(t: string, e: Estado, r: RegrasDemo) {
      if ((t !== 'categorias' && t !== 'locais') || !r.ehAdmin())
        throw new ErroBanco(undefined, 'permission denied', '42501')
      const lista = t === 'categorias' ? e.categorias : e.locais
      if (lista.some((x) => x.nome === valores.nome || ('slug' in x && x.slug === valores.slug)))
        throw new ErroBanco(undefined, 'duplicate key value', '23505')
      const id = Math.max(0, ...lista.map((x) => x.id)) + 1
      if (t === 'categorias') {
        const nova = {
          id,
          icone: 'package',
          campos_extras: [],
          ordem: 0,
          ativa: true,
          criado_em: agora(),
          ...valores,
        } as unknown as Estado['categorias'][number]
        r.validarCategoria(nova)
        e.categorias.push(nova)
      } else {
        e.locais.push({
          id,
          descricao: null,
          ativo: true,
          criado_em: agora(),
          ...valores,
        } as unknown as Estado['locais'][number])
      }
      r.auditar(`insert_${t}`, t, String(id), { ...valores })
    }

    const q = {
      select: (_colunas?: string) => q,
      update: (v: Linha) => {
        operacao = 'update'
        valores = v
        return q
      },
      insert: (v: Linha) => {
        operacao = 'insert'
        valores = v
        return q
      },
      eq: (c: string, v: unknown) => {
        filtros.push((l) => String(l[c]) === String(v))
        return q
      },
      neq: (c: string, v: unknown) => {
        filtros.push((l) => String(l[c]) !== String(v))
        return q
      },
      is: (c: string, v: unknown) => {
        filtros.push((l) => (l[c] ?? null) === v)
        return q
      },
      in: (c: string, v: unknown[]) => {
        filtros.push((l) => v.map(String).includes(String(l[c])))
        return q
      },
      order: (c: string, opcoes?: { ascending?: boolean }) => {
        ordem.push([c, opcoes?.ascending !== false])
        return q
      },
      limit: (n: number) => {
        limite = n
        return q
      },
      maybeSingle: async () => {
        const r = await executar()
        return { ...r, data: r.data?.[0] ?? null }
      },
      single: async () => {
        const r = await executar()
        return r.data?.length === 1
          ? { ...r, data: r.data[0] }
          : {
              data: null,
              error: { message: 'JSON object requested, multiple (or no) rows returned', code: 'PGRST116' },
            }
      },
      then: (ok: (r: Resposta<Linha[] | null>) => unknown, erro?: (e: unknown) => unknown) => executar().then(ok, erro),
    }
    return q
  }

  // ------------------------------------------------------------ cliente

  // Objeto com as mesmas partes do supabase-js: auth (login), from (tabelas), rpc (funções) e storage (fotos).
  const cliente = {
    modoDemonstracao: true as const,

    // Login, cadastro, sessão e senha, com as contas guardadas no navegador.
    auth: {
      async getSession() {
        const e = await obterEstado()
        return { data: { session: sessaoAtual(e) }, error: null }
      },
      onAuthStateChange(ouvinte: Ouvinte) {
        ouvintes.add(ouvinte)
        obterEstado().then((e) => ouvinte('INITIAL_SESSION', sessaoAtual(e)))
        return { data: { subscription: { unsubscribe: () => ouvintes.delete(ouvinte) } } }
      },
      async signInWithPassword({ email, password }: { email: string; password: string }) {
        const e = await obterEstado()
        const usuario = e.usuarios.find((u) => u.email === email.toLowerCase())
        if (!usuario || usuario.senhaHash !== (await resumoSenha(email, password))) {
          return {
            data: { session: null, user: null },
            error: { message: 'Invalid login credentials', code: 'invalid_credentials', status: 400 },
          }
        }
        gravarSessao(usuario.id)
        const sessao = sessaoAtual(e)
        emitir('SIGNED_IN', sessao)
        return { data: { session: sessao, user: sessao?.user ?? null }, error: null }
      },
      async signUp({
        email,
        password,
        options,
      }: {
        email: string
        password: string
        options?: { data?: { nome?: string; vinculo?: string } }
      }) {
        const e = await obterEstado()
        const endereco = email.toLowerCase()
        if (e.usuarios.some((u) => u.email === endereco)) {
          return {
            data: { session: null, user: null },
            error: { message: 'User already registered', code: 'user_already_exists' },
          }
        }
        const dominio = endereco.split('@')[1] ?? ''
        const config = e.configuracoes
        const permitido =
          config.dominios_permitidos.length === 0 ||
          config.dominios_permitidos.includes(dominio) ||
          config.emails_permitidos.includes(endereco)
        // Mesmo comportamento do Supabase quando o trigger de cadastro recusa o e-mail.
        if (!permitido)
          return {
            data: { session: null, user: null },
            error: { message: 'Database error saving new user', status: 500 },
          }
        const id = novoId()
        const nome = (options?.data?.nome ?? '').trim() || endereco.split('@')[0]
        e.usuarios.push({ id, email: endereco, senhaHash: await resumoSenha(endereco, password) })
        e.perfis.push({
          id,
          nome: nome.slice(0, 100),
          email: endereco,
          vinculo: options?.data?.vinculo === 'funcionario' ? 'funcionario' : 'aluno',
          turma: null,
          papel: 'usuario',
          situacao: config.exige_aprovacao_cadastro ? 'pendente' : 'ativo',
          anonimizado_em: null,
          avisos_email: true,
          criado_em: agora(),
          atualizado_em: agora(),
        })
        salvarEstado(e)
        // Na demonstração não há envio de e-mail: a conta já fica confirmada e a pessoa entra direto.
        gravarSessao(id)
        const sessao = sessaoAtual(e)
        emitir('SIGNED_IN', sessao)
        return { data: { session: sessao, user: sessao?.user ?? null }, error: null }
      },
      async resetPasswordForEmail() {
        return { data: {}, error: null }
      },
      async updateUser({ password }: { password?: string }) {
        const e = await obterEstado()
        const sessao = sessaoAtual(e)
        const usuario = sessao && e.usuarios.find((u) => u.id === sessao.user.id)
        if (!usuario)
          return { data: { user: null }, error: { message: 'Auth session missing', code: 'session_not_found' } }
        if (password) usuario.senhaHash = await resumoSenha(usuario.email, password)
        salvarEstado(e)
        emitir('USER_UPDATED', sessao)
        return { data: { user: sessao.user }, error: null }
      },
      async signOut() {
        gravarSessao(null)
        emitir('SIGNED_OUT', null)
        return { error: null }
      },
    },

    from: (tabela: string) => consulta(tabela),

    // Chamar uma "função do banco" executa o método de mesmo nome em regras.ts, como uma transação.
    async rpc(nome: string, args: Record<string, unknown> = {}) {
      const { r } = await regras()
      // Só as funções no formato do banco (snake_case) são chamáveis; métodos internos usam camelCase.
      const funcao = (r as unknown as Record<string, unknown>)[nome]
      if (!/^[a-z]+(_[a-z]+)+$/.test(nome) || typeof funcao !== 'function') {
        return { data: null, error: { message: `Function ${nome} not found`, code: 'PGRST202' } }
      }
      return transacao((regrasAtuais) =>
        (regrasAtuais as unknown as Record<string, (a: unknown) => unknown>)[nome](args ?? {}),
      )
    },

    // Fotos: guardadas no navegador como texto (base64), com as mesmas permissões do bucket privado.
    storage: {
      from: () => ({
        async upload(caminho: string, arquivo: Blob) {
          const { r } = await regras()
          const item = caminho.split('/')[1]
          if (!r.podeEnviarImagem(item)) return { data: null, error: semPermissao() }
          if (arquivo.size > 5_242_880 || !['image/jpeg', 'image/png', 'image/webp'].includes(arquivo.type)) {
            return { data: null, error: { message: 'Arquivo inválido' } }
          }
          if (caminho in arquivos) return { data: null, error: { message: 'The resource already exists' } }
          const dataUrl = await new Promise<string>((ok, erro) => {
            const leitor = new FileReader()
            leitor.onload = () => ok(String(leitor.result))
            leitor.onerror = () => erro(leitor.error)
            leitor.readAsDataURL(arquivo)
          })
          const novos = { ...arquivos, [caminho]: dataUrl }
          if (!salvarArquivos(novos)) {
            return {
              data: null,
              error: {
                message: 'Espaço do navegador esgotado. Exclua objetos com fotos ou restaure os dados de exemplo.',
              },
            }
          }
          arquivos = novos
          return { data: { path: caminho }, error: null }
        },
        async remove(caminhos: string[]) {
          const { r } = await regras()
          const removiveis = caminhos.filter((c) => r.podeRemoverImagem(c.split('/')[1]))
          arquivos = Object.fromEntries(Object.entries(arquivos).filter(([c]) => !removiveis.includes(c)))
          salvarArquivos(arquivos)
          return { data: removiveis.map((name) => ({ name })), error: null }
        },
        async createSignedUrls(caminhos: string[]) {
          const { r } = await regras()
          return {
            data: caminhos.map((c) => {
              // Fotos enviadas ficam no navegador (arquivos); as dos objetos de exemplo vêm junto com o site.
              const url = arquivos[c] ?? fotoExemplo(c)?.url
              const visivel = r.podeVerImagem(c.split('/')[1]) && Boolean(url)
              return { path: c, signedUrl: visivel ? url! : null, error: visivel ? null : 'Object not found' }
            }),
            error: null,
          }
        },
      }),
    },

    /** Apaga tudo e recria os dados de exemplo. */
    async restaurarDemonstracao() {
      apagarTudo()
      arquivos = {}
      estado = null
      preparando = null
      await obterEstado()
      emitir('SIGNED_OUT', null)
    },
  }
  return cliente
}

export type ClienteDemo = ReturnType<typeof criarClienteDemo>
