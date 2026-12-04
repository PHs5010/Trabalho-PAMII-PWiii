/**
 * MODO DEMONSTRAÇÃO — regras de negócio.
 *
 * Reproduz em TypeScript as funções e políticas do banco (supabase/migrations):
 * permissões, transições de estado, histórico, notificações e auditoria, com as
 * mesmas mensagens de erro. Na versão com Supabase essas regras rodam no servidor;
 * aqui rodam no navegador, servindo apenas para demonstração.
 */
import { CORES } from '@/lib/constantes'
import { avisoContato, contatoProibido } from '@/lib/contato'
import type {
  Categoria,
  Correspondencia,
  Item,
  ItemResumo,
  MotivoDenuncia,
  Notificacao,
  Perfil,
  Solicitacao,
  StatusItem,
  StatusSolicitacao,
  TipoNotificacao,
} from '@/types/database'
import { agora, diasAtras, hoje, novoId, TRANSICOES, type ConversaRegistro, type Estado } from './estado'

// ---------------------------------------------------------------- erros (mesmo formato do PostgreSQL)

export class ErroBanco extends Error {
  hint?: string
  code: string
  constructor(hint: string | undefined, mensagem: string, code = 'P0001') {
    super(mensagem)
    this.hint = hint
    this.code = code
  }
}

function erro(hint: string, mensagem: string): never {
  throw new ErroBanco(hint, mensagem)
}

/** Violação de restrição da tabela (CHECK), como o código 23514 do PostgreSQL. */
function restricao(condicao: boolean, nome: string) {
  if (!condicao) throw new ErroBanco(undefined, `new row violates check constraint "${nome}"`, '23514')
}

// ---------------------------------------------------------------- texto e busca

export function normalizar(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Primeiro nome (cada lado da conversa não vê o nome completo do outro). */
function primeiroNome(nome: string | null | undefined) {
  return (nome ?? '').trim().split(' ')[0] || 'Aluno'
}

function limparTexto(texto: string | null | undefined) {
  const t = (texto ?? '').replace(/\s+/g, ' ').trim()
  return t === '' ? null : t
}

function trigramas(texto: string) {
  const conjunto = new Set<string>()
  for (const palavra of normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)) {
    const p = `  ${palavra} `
    for (let i = 0; i < p.length - 2; i++) conjunto.add(p.slice(i, i + 3))
  }
  return conjunto
}

/** Semelhança por trigramas (como pg_trgm.similarity): 0 a 1. */
export function similaridade(a: string, b: string) {
  const ta = trigramas(a)
  const tb = trigramas(b)
  if (!ta.size || !tb.size) return 0
  let comum = 0
  for (const t of ta) if (tb.has(t)) comum++
  return comum / (ta.size + tb.size - comum)
}

const PALAVRAS_VAZIAS = new Set([
  'a',
  'o',
  'as',
  'os',
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'no',
  'na',
  'com',
  'um',
  'uma',
  'para',
  'por',
])

function radical(palavra: string) {
  return palavra.length > 3 && palavra.endsWith('s') ? palavra.slice(0, -1) : palavra
}

/** Cada termo precisa aparecer no texto (sem acento, singular/plural) ou ter uma palavra muito parecida. */
export function correspondeBusca(consulta: string, texto: string) {
  const palavrasTexto = normalizar(texto)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
  const termos = normalizar(consulta)
    .split(/[^a-z0-9]+/)
    .filter((t) => t && !PALAVRAS_VAZIAS.has(t))
  if (!termos.length) return true
  return termos.every((termo) => {
    const r = radical(termo)
    return palavrasTexto.some((p) => p.startsWith(r) || radical(p) === r || similaridade(termo, p) >= 0.5)
  })
}

// ---------------------------------------------------------------- contexto

const STATUS_PUBLICOS: StatusItem[] = ['publicado', 'em_devolucao']
const SOLICITACAO_ATIVA: StatusSolicitacao[] = ['pendente', 'em_analise', 'aguardando_informacoes', 'aprovada']
const SOLICITACAO_EM_ANDAMENTO: StatusSolicitacao[] = ['pendente', 'em_analise', 'aguardando_informacoes']

type Args = Record<string, unknown>

export type ArmazenamentoArquivos = {
  existe: (caminho: string) => boolean
  tamanho: (caminho: string) => number
}

export class RegrasDemo {
  private readonly estado: Estado
  private readonly uid: string | null
  private readonly arquivos: ArmazenamentoArquivos

  constructor(estado: Estado, uid: string | null, arquivos: ArmazenamentoArquivos) {
    this.estado = estado
    this.uid = uid
    this.arquivos = arquivos
  }

  // ------------------------------------------------------------ identidade

  private perfil(id = this.uid): Perfil | undefined {
    return this.estado.perfis.find((p) => p.id === id)
  }

  ehAdmin() {
    const p = this.perfil()
    return p?.papel === 'admin' && p.situacao === 'ativo'
  }

  usuarioAtivo() {
    return this.perfil()?.situacao === 'ativo'
  }

  private exigirUsuarioAtivo(): string {
    if (!this.uid) erro('nao_autenticado', 'É necessário entrar na sua conta.')
    if (!this.usuarioAtivo()) erro('conta_inativa', 'Sua conta não está ativa. Procure a administração da escola.')
    return this.uid
  }

  private exigirAdmin(): string {
    const uid = this.exigirUsuarioAtivo()
    if (!this.ehAdmin()) erro('sem_permissao', 'Você não tem permissão para esta ação.')
    return uid
  }

  // ------------------------------------------------------------ registros auxiliares

  private notificar(
    usuario: string | null | undefined,
    tipo: TipoNotificacao,
    titulo: string,
    mensagem: string,
    link: string | null = null,
  ) {
    if (!usuario) return
    this.estado.notificacoes.push({
      id: novoId(),
      usuario_id: usuario,
      tipo,
      titulo,
      mensagem: mensagem.slice(0, 500),
      link,
      lida_em: null,
      criado_em: agora(),
    })
  }

  private notificarAdmins(tipo: TipoNotificacao, titulo: string, mensagem: string, link: string | null = null) {
    for (const p of this.estado.perfis)
      if (p.papel === 'admin' && p.situacao === 'ativo') this.notificar(p.id, tipo, titulo, mensagem, link)
  }

  auditar(acao: string, entidade: string, entidadeId: string | null, detalhes: Record<string, unknown> = {}) {
    this.estado.auditoria.push({
      id: this.estado.sequencia++,
      ator_id: this.uid,
      acao,
      entidade,
      entidade_id: entidadeId,
      detalhes,
      criado_em: agora(),
    })
  }

  private historico(
    entidade: 'item' | 'solicitacao',
    id: string,
    de: string | null,
    para: string,
    motivo: string | null = null,
  ) {
    this.estado.historico.push({
      id: this.estado.sequencia++,
      entidade,
      entidade_id: id,
      status_anterior: de,
      status_novo: para,
      ator_id: this.uid,
      motivo: motivo ? motivo.slice(0, 500) : null,
      criado_em: agora(),
    })
  }

  private validarTransicao(entidade: 'item' | 'solicitacao', de: string, para: string) {
    if (de !== para && !TRANSICOES[entidade].some(([a, b]) => a === de && b === para)) {
      erro('transicao_invalida', `Não é possível mudar a situação de "${de}" para "${para}".`)
    }
  }

  private mudarItem(item: Item, novo: StatusItem, motivo: string | null = null) {
    if (item.status === novo) return
    this.validarTransicao('item', item.status, novo)
    const anterior = item.status
    this.historico('item', item.id, anterior, novo, motivo)
    item.status = novo
    item.atualizado_em = agora()
    if (novo === 'publicado') this.avisarCorrespondencias(item)
  }

  private mudarSolicitacao(s: Solicitacao, novo: StatusSolicitacao, motivo: string | null = null) {
    if (s.status === novo) return
    this.validarTransicao('solicitacao', s.status, novo)
    this.historico('solicitacao', s.id, s.status, novo, motivo)
    s.status = novo
    s.atualizado_em = agora()
  }

  private item(id: unknown) {
    return this.estado.itens.find((i) => i.id === id)
  }

  private categoria(id: number) {
    return this.estado.categorias.find((c) => c.id === id)
  }

  private local(id: number) {
    return this.estado.locais.find((l) => l.id === id)
  }

  private existeSolicitacaoAtiva(itemId: string) {
    return this.estado.solicitacoes.some((s) => s.item_id === itemId && SOLICITACAO_ATIVA.includes(s.status))
  }

  private exigirMotivo(motivo: unknown) {
    const v = limparTexto(motivo as string)
    if (!v || v.length < 5) erro('dados_invalidos', 'Informe o motivo (pelo menos 5 caracteres).')
    if (v.length > 500) erro('dados_invalidos', 'O motivo deve ter no máximo 500 caracteres.')
    return v
  }

  private encerrarSolicitacoesAtivas(itemId: string, motivo: string, exceto: string | null = null) {
    const titulo = this.item(itemId)?.titulo
    for (const s of this.estado.solicitacoes) {
      if (s.item_id !== itemId || s.id === exceto || !SOLICITACAO_EM_ANDAMENTO.includes(s.status)) continue
      this.mudarSolicitacao(s, 'rejeitada', motivo)
      s.motivo_decisao = motivo
      s.analisado_por = this.uid
      this.notificar(
        s.solicitante_id,
        'solicitacao_rejeitada',
        'Pedido de recuperação encerrado',
        `Seu pedido para "${titulo}" foi encerrado: ${motivo}`,
        `/minhas-solicitacoes/${s.id}`,
      )
    }
  }

  // ------------------------------------------------------------ validações de objetos

  private validarDadosExtras(categoriaId: number, dados: unknown) {
    const campos = this.categoria(categoriaId)?.campos_extras ?? []
    const resultado: Record<string, string> = {}
    if (!dados) return resultado
    if (typeof dados !== 'object' || Array.isArray(dados))
      erro('dados_invalidos', 'Campos específicos em formato inválido.')
    for (const [chave, valor] of Object.entries(dados as Record<string, unknown>)) {
      const campo = campos.find((c) => c.chave === chave)
      if (!campo) erro('dados_invalidos', `O campo "${chave}" não pertence a esta categoria.`)
      if (valor !== null && typeof valor !== 'string') erro('dados_invalidos', `Valor inválido para "${campo.rotulo}".`)
      const texto = limparTexto(valor as string | null)
      if (texto) {
        if (texto.length > campo.max)
          erro('dados_invalidos', `"${campo.rotulo}" deve ter no máximo ${campo.max} caracteres.`)
        resultado[chave] = texto
      }
    }
    return resultado
  }

  private validarCamposItem(categoriaId: number, localId: number, data: string) {
    if (!this.categoria(categoriaId)?.ativa) erro('dados_invalidos', 'Selecione uma categoria válida.')
    if (!this.local(localId)?.ativo) erro('dados_invalidos', 'Selecione um local válido.')
    if (!data || data > hoje()) erro('dados_invalidos', 'A data não pode estar no futuro.')
    if (data < diasAtras(365)) erro('dados_invalidos', 'A data deve estar dentro dos últimos 12 meses.')
  }

  /** Restrições da tabela itens (CHECK). */
  private validarRestricoesItem(i: Pick<Item, 'titulo' | 'descricao_publica' | 'cor' | 'marca' | 'local_detalhe'>) {
    restricao((i.titulo ?? '').length >= 3 && i.titulo.length <= 80, 'itens_titulo_check')
    restricao(
      i.descricao_publica.trim().length >= 10 && i.descricao_publica.trim().length <= 1000,
      'itens_descricao_publica_check',
    )
    restricao(
      CORES.some((c) => c.valor === i.cor),
      'itens_cor_check',
    )
    restricao(!i.marca || i.marca.length <= 60, 'itens_marca_check')
    restricao(!i.local_detalhe || i.local_detalhe.length <= 120, 'itens_local_detalhe_check')
  }

  private salvarDetalhes(itemId: string, caracteristicas: unknown, informacoes: unknown) {
    const c = limparTexto(caracteristicas as string)
    const inf = limparTexto(informacoes as string)
    restricao(!c || c.length <= 1000, 'itens_detalhes_privados_caracteristicas_identificacao_check')
    restricao(!inf || inf.length <= 1000, 'itens_detalhes_privados_informacoes_complementares_check')
    const existente = this.estado.detalhes.find((d) => d.item_id === itemId)
    if (existente) {
      existente.caracteristicas_identificacao = c
      existente.informacoes_complementares = inf
    } else {
      this.estado.detalhes.push({ item_id: itemId, caracteristicas_identificacao: c, informacoes_complementares: inf })
    }
  }

  // ============================================================ OBJETOS

  /** Registra um objeto perdido ou encontrado. Encontrados (e perdidos, se configurado) vão para moderação. */
  criar_item(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const admin = this.ehAdmin()
    const id = a.p_id as string
    if (!id) erro('dados_invalidos', 'Identificador do registro ausente.')
    const existente = this.item(id)
    if (existente) {
      if (existente.criado_por === uid) return id // reenvio do mesmo formulário
      erro('conflito', 'Não foi possível salvar o registro. Recarregue a página e tente novamente.')
    }
    if (a.p_consentimento !== true)
      erro('consentimento', 'Confirme que as informações são verdadeiras e que não contêm dados pessoais.')
    const config = this.estado.configuracoes
    if (a.p_tipo === 'encontrado' && !admin && !config.permitir_registro_encontrado) {
      erro(
        'sem_permissao',
        `Objetos encontrados devem ser entregues em: ${config.local_retirada}. A equipe fará o registro.`,
      )
    }
    const categoriaId = Number(a.p_categoria_id)
    const localId = Number(a.p_local_id)
    this.validarCamposItem(categoriaId, localId, a.p_data_ocorrencia as string)
    const recentes = this.estado.itens.filter(
      (i) => i.criado_por === uid && Date.now() - Date.parse(i.criado_em) < 86_400_000,
    ).length
    if (recentes >= config.limite_itens_dia)
      erro(
        'limite_excedido',
        `Limite de ${config.limite_itens_dia} registros em 24 horas atingido. Tente novamente mais tarde.`,
      )

    const status: StatusItem = admin
      ? 'publicado'
      : a.p_tipo === 'encontrado' || config.moderar_perdidos
        ? 'em_moderacao'
        : 'publicado'
    const criadoEm = agora()
    const item: Item = {
      id,
      tipo: a.p_tipo as Item['tipo'],
      titulo: limparTexto(a.p_titulo as string) ?? '',
      descricao_publica: String(a.p_descricao ?? '').trim(),
      categoria_id: categoriaId,
      local_id: localId,
      local_detalhe: limparTexto(a.p_local_detalhe as string),
      data_ocorrencia: a.p_data_ocorrencia as string,
      cor: a.p_cor as string,
      marca: limparTexto(a.p_marca as string),
      dados_extras: this.validarDadosExtras(categoriaId, a.p_dados_extras),
      status,
      motivo_status: null,
      criado_por: uid,
      criado_em: criadoEm,
      publicado_em: status === 'publicado' ? criadoEm : null,
      atualizado_em: criadoEm,
    }
    this.validarRestricoesItem(item)
    this.estado.itens.push(item)
    this.salvarDetalhes(id, a.p_caracteristicas, a.p_informacoes)
    this.historico('item', id, null, status)
    if (status === 'publicado') this.avisarCorrespondencias(item)
    if (status === 'em_moderacao') {
      this.notificarAdmins(
        'item_atualizado',
        'Novo objeto aguardando moderação',
        `"${item.titulo}" foi registrado e aguarda análise.`,
        '/admin/moderacao',
      )
    }
    return id
  }

  /** O autor edita o próprio registro; se já estava publicado e precisa de moderação, volta para ela. */
  atualizar_item(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const admin = this.ehAdmin()
    const item = this.item(a.p_id)
    if (!item || (item.criado_por !== uid && !admin)) erro('nao_encontrado', 'Objeto não encontrado.')
    let novo: StatusItem = item.status
    if (admin) {
      if (['devolvido', 'removido'].includes(item.status))
        erro('estado_invalido', 'Este registro já foi encerrado e não pode ser editado.')
    } else {
      if (!['em_moderacao', 'rejeitado', 'publicado'].includes(item.status))
        erro('estado_invalido', 'Este registro não pode mais ser editado.')
      if (this.existeSolicitacaoAtiva(item.id))
        erro(
          'estado_invalido',
          'Há pedidos de recuperação em andamento para este objeto. Procure a administração para alterá-lo.',
        )
      if (item.status === 'rejeitado') novo = 'em_moderacao'
      else if (
        item.status === 'publicado' &&
        (item.tipo === 'encontrado' || this.estado.configuracoes.moderar_perdidos)
      )
        novo = 'em_moderacao'
    }
    const categoriaId = Number(a.p_categoria_id)
    const localId = Number(a.p_local_id)
    this.validarCamposItem(categoriaId, localId, a.p_data_ocorrencia as string)
    if ((a.p_data_ocorrencia as string) > item.criado_em.slice(0, 10))
      erro('dados_invalidos', 'A data não pode ser posterior à data do registro.')
    const dados = {
      titulo: limparTexto(a.p_titulo as string) ?? '',
      descricao_publica: String(a.p_descricao ?? '').trim(),
      cor: a.p_cor as string,
      marca: limparTexto(a.p_marca as string),
      local_detalhe: limparTexto(a.p_local_detalhe as string),
    }
    this.validarRestricoesItem(dados)
    const extras = this.validarDadosExtras(categoriaId, a.p_dados_extras)
    const antigoTitulo = item.titulo
    Object.assign(item, dados, {
      categoria_id: categoriaId,
      local_id: localId,
      data_ocorrencia: a.p_data_ocorrencia,
      dados_extras: extras,
    })
    if (novo !== item.status) {
      this.mudarItem(item, novo, 'Editado pelo autor; aguardando nova moderação')
      item.motivo_status = null
    }
    item.atualizado_em = agora()
    this.salvarDetalhes(item.id, a.p_caracteristicas, a.p_informacoes)
    if (admin && item.criado_por !== uid) {
      this.auditar('editar_item', 'itens', item.id, { titulo: antigoTitulo })
      this.notificar(
        item.criado_por,
        'item_atualizado',
        'Seu registro foi ajustado',
        `A administração editou as informações de "${antigoTitulo}".`,
        '/meus-objetos',
      )
    } else if (novo === 'em_moderacao') {
      this.notificarAdmins(
        'item_atualizado',
        'Objeto editado aguardando moderação',
        `"${item.titulo}" foi alterado pelo autor e aguarda nova análise.`,
        '/admin/moderacao',
      )
    }
    return item.status
  }

  /** O dono de um objeto perdido avisa que já o recuperou (sai da busca). */
  marcar_item_recuperado(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const item = this.item(a.p_id)
    if (!item || item.criado_por !== uid) erro('nao_encontrado', 'Objeto não encontrado.')
    if (item.tipo !== 'perdido' || item.status !== 'publicado')
      erro('estado_invalido', 'Só é possível marcar como recuperado um objeto perdido que está publicado.')
    this.mudarItem(item, 'resolvido', 'Autor informou que recuperou o objeto')
    return null
  }

  /** O autor retira o próprio anúncio (só se não houver pedido em andamento). */
  remover_meu_item(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const item = this.item(a.p_id)
    if (!item || item.criado_por !== uid) erro('nao_encontrado', 'Objeto não encontrado.')
    if (!['em_moderacao', 'rejeitado', 'publicado'].includes(item.status))
      erro('estado_invalido', 'Este registro não pode mais ser excluído.')
    if (this.existeSolicitacaoAtiva(item.id))
      erro('estado_invalido', 'Há pedidos de recuperação em andamento para este objeto. Procure a administração.')
    this.mudarItem(item, 'removido', 'Excluído pelo autor')
    return null
  }

  // ------------------------------------------------------------ imagens

  podeEnviarImagem(itemId: string) {
    const item = this.item(itemId)
    return Boolean(
      item &&
      this.usuarioAtivo() &&
      item.criado_por === this.uid &&
      ['em_moderacao', 'rejeitado', 'publicado'].includes(item.status) &&
      this.estado.imagens.filter((i) => i.item_id === itemId).length < 3,
    )
  }

  podeVerImagem(itemId: string) {
    const item = this.item(itemId)
    return Boolean(item && (STATUS_PUBLICOS.includes(item.status) || item.criado_por === this.uid || this.ehAdmin()))
  }

  podeRemoverImagem(itemId: string) {
    const item = this.item(itemId)
    return Boolean(
      item &&
      (this.ehAdmin() ||
        (this.usuarioAtivo() &&
          item.criado_por === this.uid &&
          ['em_moderacao', 'rejeitado', 'publicado'].includes(item.status))),
    )
  }

  /** Grava a foto já enviada ao armazenamento (máx. 3 por objeto, só o autor ou a administração). */
  registrar_imagem(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const item = this.item(a.p_item)
    if (!item || item.criado_por !== uid || !['em_moderacao', 'rejeitado', 'publicado'].includes(item.status))
      erro('sem_permissao', 'Não é possível adicionar imagens a este objeto.')
    const caminho = a.p_caminho as string
    if (!new RegExp(`^itens/${item.id}/[A-Za-z0-9_-]{1,80}\\.(jpg|jpeg|png|webp)$`).test(caminho))
      erro('dados_invalidos', 'Caminho de imagem inválido.')
    if (!this.arquivos.existe(caminho))
      erro('dados_invalidos', 'O arquivo da imagem não foi encontrado. Envie novamente.')
    if (this.arquivos.tamanho(caminho) > 5_242_880) erro('dados_invalidos', 'Arquivo de imagem inválido.')
    const usadas = this.estado.imagens.filter((i) => i.item_id === item.id).map((i) => i.ordem)
    const ordem = [0, 1, 2].find((o) => !usadas.includes(o))
    if (ordem === undefined) erro('limite_excedido', 'Cada objeto pode ter no máximo 3 imagens.')
    const id = novoId()
    this.estado.imagens.push({
      id,
      item_id: item.id,
      caminho_storage: caminho,
      mime: a.p_mime as string,
      tamanho_bytes: Number(a.p_tamanho),
      largura: (a.p_largura as number) ?? null,
      altura: (a.p_altura as number) ?? null,
      ordem,
      criado_em: agora(),
    })
    if (item.status === 'publicado' && item.tipo === 'encontrado' && !this.ehAdmin())
      this.mudarItem(item, 'em_moderacao', 'Nova imagem enviada pelo autor')
    return id
  }

  /** Apaga uma foto do objeto. */
  remover_imagem(a: Args) {
    this.exigirUsuarioAtivo()
    const imagem = this.estado.imagens.find((i) => i.id === a.p_imagem)
    const item = imagem && this.item(imagem.item_id)
    const pode =
      item &&
      (this.ehAdmin() ||
        (item.criado_por === this.uid && ['em_moderacao', 'rejeitado', 'publicado'].includes(item.status)))
    if (!imagem || !pode) erro('sem_permissao', 'Não é possível remover esta imagem.')
    this.estado.imagens = this.estado.imagens.filter((i) => i.id !== imagem.id)
    if (this.ehAdmin()) this.auditar('remover_imagem', 'itens', imagem.item_id, { caminho: imagem.caminho_storage })
    return imagem.caminho_storage
  }

  // ------------------------------------------------------------ leitura pública

  private capa(itemId: string) {
    return (
      this.estado.imagens.filter((i) => i.item_id === itemId).sort((x, y) => x.ordem - y.ordem)[0]?.caminho_storage ??
      null
    )
  }

  private resumo(i: Item): Omit<ItemResumo, 'total'> {
    const c = this.categoria(i.categoria_id)!
    return {
      id: i.id,
      tipo: i.tipo,
      titulo: i.titulo,
      descricao_publica: i.descricao_publica,
      categoria_id: i.categoria_id,
      categoria_nome: c.nome,
      categoria_icone: c.icone,
      local_id: i.local_id,
      local_nome: this.local(i.local_id)!.nome,
      data_ocorrencia: i.data_ocorrencia,
      cor: i.cor,
      status: i.status,
      publicado_em: i.publicado_em,
      imagem_capa: this.capa(i.id),
    }
  }

  /** Busca pública: só objetos publicados, sem dados do autor e sem campos ocultos. */
  buscar_itens(a: Args) {
    const texto = limparTexto(String(a.p_texto ?? '').slice(0, 100))
    let lista = this.estado.itens.filter(
      (i) =>
        STATUS_PUBLICOS.includes(i.status) &&
        (!a.p_status || i.status === a.p_status) &&
        (!a.p_tipo || i.tipo === a.p_tipo) &&
        (!a.p_categoria_id || i.categoria_id === Number(a.p_categoria_id)) &&
        (!a.p_cor || i.cor === a.p_cor) &&
        (!a.p_local_id || i.local_id === Number(a.p_local_id)) &&
        (!a.p_data_inicio || i.data_ocorrencia >= (a.p_data_inicio as string)) &&
        (!a.p_data_fim || i.data_ocorrencia <= (a.p_data_fim as string)) &&
        (!texto ||
          correspondeBusca(texto, `${i.titulo} ${i.descricao_publica} ${i.marca ?? ''} ${i.local_detalhe ?? ''}`)),
    )
    const data = (i: Item) => i.publicado_em ?? i.criado_em
    lista = lista.sort((x, y) => {
      if (a.p_ordem === 'relevancia' && texto) {
        const diferenca = similaridade(texto, y.titulo) - similaridade(texto, x.titulo)
        if (diferenca) return diferenca
      }
      return a.p_ordem === 'antigos' ? data(x).localeCompare(data(y)) : data(y).localeCompare(data(x))
    })
    const porPagina = Math.min(Math.max(Number(a.p_por_pagina) || 12, 1), 48)
    const pagina = Math.max(Number(a.p_pagina) || 1, 1)
    const total = String(lista.length)
    return lista.slice((pagina - 1) * porPagina, pagina * porPagina).map((i) => ({ ...this.resumo(i), total }))
  }

  /** Detalhe público de um objeto; o autor e a administração também veem registros ainda não publicados. */
  obter_item(a: Args) {
    const i = this.item(a.p_id)
    if (!i) return []
    const autor = i.criado_por === this.uid
    const admin = this.ehAdmin()
    if (!STATUS_PUBLICOS.includes(i.status) && !autor && !admin) return []
    const restrito = i.tipo === 'perdido' || autor || admin
    const { imagem_capa: _capa, ...base } = this.resumo(i)
    return [
      {
        ...base,
        local_detalhe: i.local_detalhe,
        marca: restrito ? i.marca : null,
        dados_extras: restrito ? i.dados_extras : {},
        motivo_status: autor || admin ? i.motivo_status : null,
        criado_em: i.criado_em,
        imagens: this.estado.imagens
          .filter((m) => m.item_id === i.id)
          .sort((x, y) => x.ordem - y.ordem)
          .map((m) => m.caminho_storage),
        eh_autor: autor,
      },
    ]
  }

  /** Números da página inicial (totais e quantidade por categoria). */
  estatisticas_publicas() {
    const itens = this.estado.itens
    return {
      encontrados_disponiveis: itens.filter((i) => i.tipo === 'encontrado' && i.status === 'publicado').length,
      perdidos_ativos: itens.filter((i) => i.tipo === 'perdido' && i.status === 'publicado').length,
      devolvidos: itens.filter((i) => i.status === 'devolvido').length,
      total_registros: itens.filter((i) => !['em_moderacao', 'rejeitado', 'removido'].includes(i.status)).length,
      por_categoria: [...this.estado.categorias]
        .filter((c) => c.ativa)
        .sort((x, y) => x.ordem - y.ordem || x.nome.localeCompare(y.nome))
        .map((c) => ({
          id: c.id,
          nome: c.nome,
          slug: c.slug,
          icone: c.icone,
          total: itens.filter((i) => i.categoria_id === c.id && STATUS_PUBLICOS.includes(i.status)).length,
        })),
    }
  }

  // ============================================================ SOLICITAÇÕES

  /** Pedido de recuperação de um objeto encontrado, com justificativa e detalhes para conferir. */
  solicitar_recuperacao(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const item = this.item(a.p_item)
    if (!item || !STATUS_PUBLICOS.includes(item.status)) erro('nao_encontrado', 'Objeto não encontrado.')
    if (item.tipo !== 'encontrado') erro('estado_invalido', 'Só é possível pedir a recuperação de objetos encontrados.')
    if (item.status !== 'publicado') erro('estado_invalido', 'Este objeto já está em processo de devolução.')
    if (item.criado_por === uid)
      erro('estado_invalido', 'Você registrou este objeto e não pode pedir a recuperação dele.')
    if (
      this.estado.solicitacoes.some(
        (s) => s.item_id === item.id && s.solicitante_id === uid && SOLICITACAO_ATIVA.includes(s.status),
      )
    ) {
      erro('conflito', 'Você já tem um pedido em andamento para este objeto.')
    }
    const limite = this.estado.configuracoes.limite_solicitacoes_ativas
    if (
      this.estado.solicitacoes.filter((s) => s.solicitante_id === uid && SOLICITACAO_EM_ANDAMENTO.includes(s.status))
        .length >= limite
    ) {
      erro(
        'limite_excedido',
        `Você já tem ${limite} solicitações em andamento. Aguarde a análise antes de enviar outra.`,
      )
    }
    const justificativa = String(a.p_justificativa ?? '').trim()
    const caracteristicas = String(a.p_caracteristicas ?? '').trim()
    restricao(justificativa.length >= 10 && justificativa.length <= 1000, 'solicitacoes_justificativa_check')
    restricao(
      caracteristicas.length >= 10 && caracteristicas.length <= 1000,
      'solicitacoes_caracteristicas_informadas_check',
    )
    const s: Solicitacao = {
      id: novoId(),
      item_id: item.id,
      solicitante_id: uid,
      justificativa,
      caracteristicas_informadas: caracteristicas,
      status: 'pendente',
      motivo_decisao: null,
      analisado_por: null,
      criado_em: agora(),
      atualizado_em: agora(),
    }
    this.estado.solicitacoes.push(s)
    this.historico('solicitacao', s.id, null, 'pendente')
    this.notificarAdmins(
      'solicitacao_recebida',
      'Novo pedido de recuperação',
      `Há um novo pedido para "${item.titulo}".`,
      `/admin/solicitacoes/${s.id}`,
    )
    return s.id
  }

  private solicitacao(id: unknown) {
    return this.estado.solicitacoes.find((s) => s.id === id)
  }

  /** O solicitante desiste do pedido (antes da decisão). */
  cancelar_solicitacao(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const s = this.solicitacao(a.p_id)
    if (!s || s.solicitante_id !== uid) erro('nao_encontrado', 'Pedido não encontrado.')
    if (!['pendente', 'aguardando_informacoes'].includes(s.status))
      erro('estado_invalido', 'Só é possível cancelar pedidos pendentes ou aguardando informações.')
    this.mudarSolicitacao(s, 'cancelada', 'Cancelado pelo solicitante')
    return null
  }

  private mensagem(solicitacaoId: string, doAdmin: boolean, texto: unknown) {
    const m = String(texto ?? '').trim()
    restricao(m.length >= 2 && m.length <= 1000, 'solicitacao_mensagens_mensagem_check')
    this.estado.mensagens.push({
      id: novoId(),
      solicitacao_id: solicitacaoId,
      autor_id: this.uid,
      do_admin: doAdmin,
      mensagem: m,
      criado_em: agora(),
    })
  }

  /** O solicitante responde à pergunta da secretaria; o pedido volta para análise. */
  responder_solicitacao(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const s = this.solicitacao(a.p_id)
    if (!s || s.solicitante_id !== uid) erro('nao_encontrado', 'Pedido não encontrado.')
    if (s.status !== 'aguardando_informacoes') erro('estado_invalido', 'Este pedido não está aguardando informações.')
    this.mensagem(s.id, false, a.p_mensagem)
    this.mudarSolicitacao(s, 'em_analise', 'Solicitante enviou as informações pedidas')
    this.notificarAdmins(
      'solicitacao_atualizada',
      'Resposta a pedido de informações',
      `O solicitante respondeu sobre "${this.item(s.item_id)?.titulo}".`,
      `/admin/solicitacoes/${s.id}`,
    )
    return null
  }

  /** A secretaria começa a analisar o pedido (o solicitante é avisado). */
  analisar_solicitacao(a: Args) {
    const admin = this.exigirAdmin()
    const s = this.solicitacao(a.p_id)
    if (!s) erro('nao_encontrado', 'Pedido não encontrado.')
    if (s.status !== 'pendente') erro('estado_invalido', 'Só é possível iniciar a análise de pedidos pendentes.')
    this.mudarSolicitacao(s, 'em_analise')
    s.analisado_por = admin
    this.auditar('analisar_solicitacao', 'solicitacoes', s.id)
    this.notificar(
      s.solicitante_id,
      'solicitacao_atualizada',
      'Seu pedido está em análise',
      'A administração começou a analisar seu pedido de recuperação.',
      `/minhas-solicitacoes/${s.id}`,
    )
    return null
  }

  /** A secretaria pergunta algo ao solicitante. */
  pedir_informacoes(a: Args) {
    const admin = this.exigirAdmin()
    const s = this.solicitacao(a.p_id)
    if (!s) erro('nao_encontrado', 'Pedido não encontrado.')
    if (!SOLICITACAO_EM_ANDAMENTO.includes(s.status)) erro('estado_invalido', 'Este pedido já foi decidido.')
    this.mensagem(s.id, true, a.p_mensagem)
    this.mudarSolicitacao(s, 'aguardando_informacoes', 'Administração pediu mais informações')
    s.analisado_por = admin
    this.auditar('pedir_informacoes', 'solicitacoes', s.id)
    this.notificar(
      s.solicitante_id,
      'informacoes_solicitadas',
      'Precisamos de mais informações',
      'A administração pediu mais detalhes sobre seu pedido de recuperação.',
      `/minhas-solicitacoes/${s.id}`,
    )
    return null
  }

  /** Aprova ou rejeita o pedido. Aprovar deixa o objeto "em devolução" e encerra os outros pedidos. */
  decidir_solicitacao(a: Args) {
    const admin = this.exigirAdmin()
    const s = this.solicitacao(a.p_id)
    if (!s) erro('nao_encontrado', 'Pedido não encontrado.')
    const item = this.item(s.item_id)!
    if (a.p_aprovar) {
      if (!['pendente', 'em_analise'].includes(s.status))
        erro('estado_invalido', 'Só é possível aprovar pedidos pendentes ou em análise.')
      if (item.status !== 'publicado') erro('estado_invalido', 'O objeto não está disponível para devolução.')
      const motivo = limparTexto(a.p_motivo as string)
      const config = this.estado.configuracoes
      this.mudarSolicitacao(s, 'aprovada', motivo ?? 'Propriedade confirmada pela administração')
      Object.assign(s, { motivo_decisao: motivo, analisado_por: admin })
      this.mudarItem(item, 'em_devolucao', motivo ?? 'Propriedade confirmada pela administração')
      this.auditar('aprovar_solicitacao', 'solicitacoes', s.id, { item_id: item.id })
      this.notificar(
        s.solicitante_id,
        'solicitacao_aprovada',
        'Pedido aprovado: retire seu objeto',
        `Retire "${item.titulo}" em: ${config.local_retirada}. ${config.instrucoes_retirada}`,
        `/minhas-solicitacoes/${s.id}`,
      )
    } else {
      if (!SOLICITACAO_EM_ANDAMENTO.includes(s.status)) erro('estado_invalido', 'Este pedido já foi decidido.')
      const motivo = this.exigirMotivo(a.p_motivo)
      this.mudarSolicitacao(s, 'rejeitada', motivo)
      Object.assign(s, { motivo_decisao: motivo, analisado_por: admin })
      this.auditar('rejeitar_solicitacao', 'solicitacoes', s.id, { item_id: item.id })
      this.notificar(
        s.solicitante_id,
        'solicitacao_rejeitada',
        'Pedido de recuperação não aprovado',
        `Seu pedido para "${item.titulo}" não foi aprovado. Motivo: ${motivo}`,
        `/minhas-solicitacoes/${s.id}`,
      )
    }
    return null
  }

  /** Desfaz uma aprovação antes da entrega (o objeto volta a ficar disponível). */
  revogar_aprovacao(a: Args) {
    const admin = this.exigirAdmin()
    const s = this.solicitacao(a.p_id)
    if (!s || s.status !== 'aprovada') erro('estado_invalido', 'Só é possível revogar pedidos aprovados.')
    if (this.estado.devolucoes.some((d) => d.solicitacao_id === s.id))
      erro('estado_invalido', 'A devolução já foi registrada e não pode ser desfeita.')
    const motivo = this.exigirMotivo(a.p_motivo)
    this.mudarSolicitacao(s, 'rejeitada', motivo)
    Object.assign(s, { motivo_decisao: motivo, analisado_por: admin })
    const item = this.item(s.item_id)!
    if (item.status === 'em_devolucao') this.mudarItem(item, 'publicado', motivo)
    this.auditar('revogar_aprovacao', 'solicitacoes', s.id)
    this.notificar(
      s.solicitante_id,
      'solicitacao_rejeitada',
      'Aprovação revogada',
      `A aprovação do seu pedido foi revogada. Motivo: ${motivo}`,
      `/minhas-solicitacoes/${s.id}`,
    )
    return null
  }

  /** Pedidos feitos pelo usuário atual. */
  minhas_solicitacoes() {
    return this.estado.solicitacoes
      .filter((s) => s.solicitante_id === this.uid)
      .sort((x, y) => y.atualizado_em.localeCompare(x.atualizado_em))
      .map((s) => {
        const i = this.item(s.item_id)!
        return {
          id: s.id,
          item_id: i.id,
          item_titulo: i.titulo,
          item_status: i.status,
          categoria_icone: this.categoria(i.categoria_id)!.icone,
          status: s.status,
          motivo_decisao: s.motivo_decisao,
          criado_em: s.criado_em,
          atualizado_em: s.atualizado_em,
        }
      })
  }

  /** Detalhe de um pedido; a parte `administracao` (dados ocultos, e-mail) só vai para administradores. */
  obter_solicitacao(a: Args) {
    const s = this.solicitacao(a.p_id)
    const admin = this.ehAdmin()
    if (!s || (s.solicitante_id !== this.uid && !admin)) return null
    const i = this.item(s.item_id)!
    const detalhes = this.estado.detalhes.find((d) => d.item_id === i.id)
    const solicitante = this.perfil(s.solicitante_id)!
    const devolucao = this.estado.devolucoes.find((d) => d.solicitacao_id === s.id)
    return {
      id: s.id,
      status: s.status,
      justificativa: s.justificativa,
      caracteristicas_informadas: s.caracteristicas_informadas,
      motivo_decisao: s.motivo_decisao,
      criado_em: s.criado_em,
      atualizado_em: s.atualizado_em,
      item: {
        id: i.id,
        titulo: i.titulo,
        status: i.status,
        tipo: i.tipo,
        descricao_publica: i.descricao_publica,
        categoria_nome: this.categoria(i.categoria_id)!.nome,
        categoria_icone: this.categoria(i.categoria_id)!.icone,
        local_nome: this.local(i.local_id)!.nome,
        data_ocorrencia: i.data_ocorrencia,
      },
      mensagens: this.estado.mensagens
        .filter((m) => m.solicitacao_id === s.id)
        .sort((x, y) => x.criado_em.localeCompare(y.criado_em))
        .map((m) => ({ id: m.id, do_admin: m.do_admin, mensagem: m.mensagem, criado_em: m.criado_em })),
      devolucao: devolucao
        ? { data_devolucao: devolucao.data_devolucao, confirmado_em: devolucao.confirmado_em }
        : null,
      administracao: admin
        ? {
            solicitante: {
              id: solicitante.id,
              nome: solicitante.nome,
              email: solicitante.email,
              vinculo: solicitante.vinculo,
              turma: solicitante.turma,
            },
            item_marca: i.marca,
            item_dados_extras: i.dados_extras,
            item_local_detalhe: i.local_detalhe,
            caracteristicas_ocultas: detalhes?.caracteristicas_identificacao ?? null,
            informacoes_complementares: detalhes?.informacoes_complementares ?? null,
            outras_solicitacoes_ativas: this.estado.solicitacoes.filter(
              (o) => o.item_id === i.id && o.id !== s.id && SOLICITACAO_ATIVA.includes(o.status),
            ).length,
          }
        : null,
    }
  }

  /** Fila de pedidos para a administração. */
  listar_solicitacoes_admin(a: Args) {
    this.exigirAdmin()
    const ordem: Record<string, number> = { pendente: 0, em_analise: 1, aguardando_informacoes: 2 }
    const lista = this.estado.solicitacoes
      .filter((s) => (!a.p_status || s.status === a.p_status) && (!a.p_item || s.item_id === a.p_item))
      .sort((x, y) => (ordem[x.status] ?? 3) - (ordem[y.status] ?? 3) || x.criado_em.localeCompare(y.criado_em))
    return this.paginar(lista, a.p_pagina, a.p_por_pagina, 20).map(({ linha: s, total }) => {
      const i = this.item(s.item_id)!
      return {
        id: s.id,
        item_id: i.id,
        item_titulo: i.titulo,
        item_status: i.status,
        solicitante_nome: this.perfil(s.solicitante_id)!.nome,
        status: s.status,
        criado_em: s.criado_em,
        atualizado_em: s.atualizado_em,
        total,
      }
    })
  }

  private paginar<T>(lista: T[], pagina: unknown, porPagina: unknown, padrao: number) {
    const tamanho = Math.min(Math.max(Number(porPagina) || padrao, 1), 100)
    const p = Math.max(Number(pagina) || 1, 1)
    const total = String(lista.length)
    return lista.slice((p - 1) * tamanho, p * tamanho).map((linha) => ({ linha, total }))
  }

  // ============================================================ DEVOLUÇÃO

  /** Registra a entrega presencial: o objeto vira "devolvido" e sai da busca. */
  confirmar_devolucao(a: Args) {
    const admin = this.exigirAdmin()
    const item = this.item(a.p_item)
    if (!item) erro('nao_encontrado', 'Objeto não encontrado.')
    if (item.tipo !== 'encontrado')
      erro('estado_invalido', 'Apenas objetos encontrados podem ter devolução registrada.')
    const data = a.p_data_devolucao as string
    if (!data || data > hoje() || data < item.data_ocorrencia)
      erro('dados_invalidos', 'Informe uma data de devolução válida (não futura e após a data em que foi encontrado).')
    let recebedor: string | null = null
    const solicitacaoId = (a.p_solicitacao as string) || null
    if (solicitacaoId) {
      const s = this.solicitacao(solicitacaoId)
      if (!s || s.item_id !== item.id || s.status !== 'aprovada')
        erro('estado_invalido', 'A devolução precisa estar ligada a um pedido aprovado deste objeto.')
      if (item.status !== 'em_devolucao') erro('estado_invalido', 'O objeto não está aguardando devolução.')
      recebedor = s.solicitante_id
    } else {
      if (item.status !== 'publicado')
        erro(
          'estado_invalido',
          'Há um pedido aprovado para este objeto: confirme a devolução por ele ou revogue a aprovação.',
        )
      if (!limparTexto(a.p_recebedor_nome as string))
        erro('dados_invalidos', 'Informe o nome de quem recebeu o objeto.')
    }
    const id = novoId()
    this.estado.devolucoes.push({
      id,
      item_id: item.id,
      solicitacao_id: solicitacaoId,
      recebedor_id: recebedor,
      recebedor_nome: limparTexto(a.p_recebedor_nome as string),
      entregue_por: admin,
      data_devolucao: data,
      observacoes: limparTexto(a.p_observacoes as string),
      confirmado_em: agora(),
    })
    this.mudarItem(item, 'devolvido', 'Devolução confirmada pela administração')
    this.encerrarSolicitacoesAtivas(item.id, 'O objeto foi devolvido ao proprietário.', solicitacaoId)
    this.auditar('confirmar_devolucao', 'itens', item.id, {
      devolucao_id: id,
      solicitacao_id: solicitacaoId,
      presencial: !solicitacaoId,
    })
    if (recebedor)
      this.notificar(
        recebedor,
        'devolucao_confirmada',
        'Devolução confirmada',
        `A entrega de "${item.titulo}" foi registrada. Obrigado por usar a plataforma!`,
        `/minhas-solicitacoes/${solicitacaoId}`,
      )
    if (item.criado_por !== admin)
      this.notificar(
        item.criado_por,
        'item_atualizado',
        'O objeto que você registrou foi devolvido',
        `"${item.titulo}" foi entregue ao dono. Obrigado por ajudar!`,
        '/meus-objetos',
      )
    return id
  }

  // ============================================================ MODERAÇÃO E GESTÃO DE OBJETOS

  /** Aprova ou rejeita a publicação de um registro (rejeitar exige motivo). */
  moderar_item(a: Args) {
    this.exigirAdmin()
    const item = this.item(a.p_id)
    if (!item) erro('nao_encontrado', 'Objeto não encontrado.')
    if (item.status !== 'em_moderacao') erro('estado_invalido', 'Este objeto não está aguardando moderação.')
    let motivo: string | null = null
    if (a.p_aprovar) {
      item.publicado_em = item.publicado_em ?? agora()
      item.motivo_status = null
      this.mudarItem(item, 'publicado', 'Aprovado na moderação')
      this.notificar(
        item.criado_por,
        'item_atualizado',
        'Seu registro foi publicado',
        `"${item.titulo}" já aparece na busca.`,
        `/objetos/${item.id}`,
      )
    } else {
      motivo = this.exigirMotivo(a.p_motivo)
      this.mudarItem(item, 'rejeitado', motivo)
      item.motivo_status = motivo
      this.notificar(
        item.criado_por,
        'item_atualizado',
        'Seu registro precisa de ajustes',
        `"${item.titulo}" não foi publicado. Motivo: ${motivo}`,
        `/objetos/${item.id}`,
      )
    }
    this.auditar(a.p_aprovar ? 'aprovar_item' : 'rejeitar_item', 'itens', item.id, { motivo })
    return null
  }

  /** A administração remove um anúncio, com motivo. */
  remover_item_admin(a: Args) {
    this.exigirAdmin()
    const motivo = this.exigirMotivo(a.p_motivo)
    const item = this.item(a.p_id)
    if (!item) erro('nao_encontrado', 'Objeto não encontrado.')
    if (item.status === 'em_devolucao')
      erro('estado_invalido', 'Há um pedido aprovado: revogue a aprovação antes de remover o anúncio.')
    this.encerrarSolicitacoesAtivas(item.id, 'O anúncio foi removido pela administração.')
    this.mudarItem(item, 'removido', motivo)
    item.motivo_status = motivo
    this.auditar('remover_item', 'itens', item.id, { motivo })
    this.notificar(
      item.criado_por,
      'item_atualizado',
      'Registro removido',
      `"${item.titulo}" foi removido pela administração. Motivo: ${motivo}`,
      '/meus-objetos',
    )
    return null
  }

  /** Arquiva ou restaura um anúncio. */
  arquivar_item_admin(a: Args) {
    this.exigirAdmin()
    const item = this.item(a.p_id)
    if (!item) erro('nao_encontrado', 'Objeto não encontrado.')
    if (a.p_arquivar) this.encerrarSolicitacoesAtivas(item.id, 'O anúncio foi arquivado.')
    const motivo =
      limparTexto(a.p_motivo as string) ??
      (a.p_arquivar ? 'Arquivado pela administração' : 'Restaurado pela administração')
    this.mudarItem(item, a.p_arquivar ? 'arquivado' : 'publicado', motivo)
    this.auditar(a.p_arquivar ? 'arquivar_item' : 'restaurar_item', 'itens', item.id)
    return null
  }

  /** Todos os objetos, em qualquer situação, com filtros. */
  listar_itens_admin(a: Args) {
    this.exigirAdmin()
    const texto = limparTexto(String(a.p_texto ?? '').slice(0, 100))
    const lista = this.estado.itens
      .filter(
        (i) =>
          (!a.p_status || i.status === a.p_status) &&
          (!a.p_tipo || i.tipo === a.p_tipo) &&
          (!texto || correspondeBusca(texto, `${i.titulo} ${i.descricao_publica}`)),
      )
      .sort(
        (x, y) =>
          Number(y.status === 'em_moderacao') - Number(x.status === 'em_moderacao') ||
          y.criado_em.localeCompare(x.criado_em),
      )
    return this.paginar(lista, a.p_pagina, a.p_por_pagina, 20).map(({ linha: i, total }) => ({
      id: i.id,
      tipo: i.tipo,
      titulo: i.titulo,
      categoria_nome: this.categoria(i.categoria_id)!.nome,
      local_nome: this.local(i.local_id)!.nome,
      status: i.status,
      autor_nome: this.perfil(i.criado_por)?.nome ?? '—',
      criado_em: i.criado_em,
      solicitacoes_ativas: String(
        this.estado.solicitacoes.filter((s) => s.item_id === i.id && SOLICITACAO_ATIVA.includes(s.status)).length,
      ),
      denuncias_abertas: String(
        this.estado.denuncias.filter((d) => d.item_id === i.id && ['aberta', 'em_analise'].includes(d.status)).length,
      ),
      total,
    }))
  }

  /** Dados que só a administração vê: autor, características ocultas, informações privadas. */
  obter_item_admin(a: Args) {
    this.exigirAdmin()
    const i = this.item(a.p_id)
    if (!i) return null
    const d = this.estado.detalhes.find((x) => x.item_id === i.id)
    const autor = this.perfil(i.criado_por)!
    const dev = this.estado.devolucoes.find((x) => x.item_id === i.id)
    return {
      caracteristicas_ocultas: d?.caracteristicas_identificacao ?? null,
      informacoes_complementares: d?.informacoes_complementares ?? null,
      autor: { id: autor.id, nome: autor.nome, email: autor.email, vinculo: autor.vinculo, turma: autor.turma },
      devolucao: dev
        ? {
            data_devolucao: dev.data_devolucao,
            confirmado_em: dev.confirmado_em,
            observacoes: dev.observacoes,
            recebedor: dev.recebedor_id ? (this.perfil(dev.recebedor_id)?.nome ?? null) : dev.recebedor_nome,
            entregue_por: this.perfil(dev.entregue_por)?.nome ?? null,
            solicitacao_id: dev.solicitacao_id,
          }
        : null,
      denuncias_abertas: this.estado.denuncias.filter(
        (x) => x.item_id === i.id && ['aberta', 'em_analise'].includes(x.status),
      ).length,
    }
  }

  // ============================================================ DENÚNCIAS

  /** Denúncia de um anúncio (uma por pessoa por anúncio). */
  denunciar_item(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const item = this.item(a.p_item)
    if (!item || !STATUS_PUBLICOS.includes(item.status)) erro('nao_encontrado', 'Objeto não encontrado.')
    if (item.criado_por === uid)
      erro('estado_invalido', 'Você não pode denunciar o próprio registro. Edite-o ou exclua-o.')
    if (
      this.estado.denuncias.some(
        (d) => d.item_id === item.id && d.denunciante_id === uid && ['aberta', 'em_analise'].includes(d.status),
      )
    ) {
      erro('conflito', 'Você já denunciou este anúncio. A administração vai analisar.')
    }
    if (
      this.estado.denuncias.filter((d) => d.denunciante_id === uid && Date.now() - Date.parse(d.criado_em) < 86_400_000)
        .length >= 10
    ) {
      erro('limite_excedido', 'Limite de denúncias em 24 horas atingido.')
    }
    const detalhes = limparTexto(a.p_detalhes as string)
    if (a.p_motivo === 'outro' && !detalhes) erro('dados_invalidos', 'Descreva o problema encontrado.')
    const id = novoId()
    this.estado.denuncias.push({
      id,
      item_id: item.id,
      denunciante_id: uid,
      motivo: a.p_motivo as MotivoDenuncia,
      detalhes,
      status: 'aberta',
      decisao: null,
      moderado_por: null,
      criado_em: agora(),
      moderado_em: null,
    })
    this.notificarAdmins(
      'denuncia_recebida',
      'Nova denúncia',
      `O anúncio "${item.titulo}" foi denunciado.`,
      '/admin/denuncias',
    )
    return id
  }

  /** Denúncias para a administração analisar. */
  listar_denuncias_admin(a: Args) {
    this.exigirAdmin()
    const abertas = (d: { status: string }) => ['aberta', 'em_analise'].includes(d.status)
    const lista = this.estado.denuncias
      .filter((d) => !a.p_status || d.status === a.p_status)
      .sort((x, y) => Number(abertas(y)) - Number(abertas(x)) || x.criado_em.localeCompare(y.criado_em))
    // A identidade do denunciante não é devolvida (minimização de dados).
    return this.paginar(lista, a.p_pagina, 20, 20).map(({ linha: d, total }) => {
      const i = this.item(d.item_id)!
      return {
        id: d.id,
        item_id: i.id,
        item_titulo: i.titulo,
        item_status: i.status,
        motivo: d.motivo,
        detalhes: d.detalhes,
        status: d.status,
        decisao: d.decisao,
        criado_em: d.criado_em,
        moderado_em: d.moderado_em,
        denuncias_do_item: String(this.estado.denuncias.filter((o) => o.item_id === d.item_id && abertas(o)).length),
        total,
      }
    })
  }

  /** Decide uma denúncia e, se procedente, pode remover o anúncio. */
  moderar_denuncia(a: Args) {
    const admin = this.exigirAdmin()
    const decisao = this.exigirMotivo(a.p_decisao)
    const d = this.estado.denuncias.find((x) => x.id === a.p_id)
    if (!d) erro('nao_encontrado', 'Denúncia não encontrada.')
    if (!['aberta', 'em_analise'].includes(d.status)) erro('estado_invalido', 'Esta denúncia já foi analisada.')
    if (a.p_remover_item && !a.p_procedente)
      erro('dados_invalidos', 'Só é possível remover o anúncio quando a denúncia é procedente.')
    Object.assign(d, {
      status: a.p_procedente ? 'procedente' : 'improcedente',
      decisao,
      moderado_por: admin,
      moderado_em: agora(),
    })
    if (a.p_remover_item) {
      this.remover_item_admin({ p_id: d.item_id, p_motivo: `Denúncia procedente: ${decisao}` })
      for (const o of this.estado.denuncias) {
        if (o.item_id === d.item_id && ['aberta', 'em_analise'].includes(o.status)) {
          Object.assign(o, {
            status: 'procedente',
            decisao: 'Resolvida com a remoção do anúncio.',
            moderado_por: admin,
            moderado_em: agora(),
          })
        }
      }
    }
    this.auditar('moderar_denuncia', 'denuncias', d.id, {
      procedente: Boolean(a.p_procedente),
      item_removido: Boolean(a.p_remover_item),
      item_id: d.item_id,
    })
    this.notificar(
      d.denunciante_id,
      'aviso_admin',
      'Sua denúncia foi analisada',
      'Obrigado por ajudar a manter a plataforma confiável. A administração analisou o anúncio que você denunciou.',
    )
    return null
  }

  // ============================================================ USUÁRIOS

  /** Contas cadastradas, com busca e filtro. */
  listar_usuarios_admin(a: Args) {
    this.exigirAdmin()
    const busca = limparTexto(String(a.p_busca ?? ''))
    const lista = this.estado.perfis
      .filter(
        (p) =>
          !p.anonimizado_em &&
          (!a.p_situacao || p.situacao === a.p_situacao) &&
          (!busca || normalizar(p.nome).includes(normalizar(busca)) || (p.email ?? '').includes(busca.toLowerCase())),
      )
      .sort(
        (x, y) =>
          Number(y.situacao === 'pendente') - Number(x.situacao === 'pendente') ||
          y.criado_em.localeCompare(x.criado_em),
      )
    return this.paginar(lista, a.p_pagina, 20, 20).map(({ linha: p, total }) => ({
      id: p.id,
      nome: p.nome,
      email: p.email,
      vinculo: p.vinculo,
      turma: p.turma,
      papel: p.papel,
      situacao: p.situacao,
      criado_em: p.criado_em,
      total,
    }))
  }

  private garantirAdminRestante(alvo: string) {
    if (alvo === this.uid)
      erro('estado_invalido', 'Você não pode alterar o próprio acesso. Peça a outro administrador.')
    if (!this.estado.perfis.some((p) => p.papel === 'admin' && p.situacao === 'ativo' && p.id !== alvo)) {
      erro('estado_invalido', 'É necessário manter pelo menos um administrador ativo.')
    }
  }

  /** Aprova, suspende ou reativa uma conta. */
  alterar_situacao_usuario(a: Args) {
    this.exigirAdmin()
    const p = this.perfil(a.p_id as string)
    if (!p) erro('nao_encontrado', 'Usuário não encontrado.')
    if (p.situacao === a.p_situacao) return null
    this.garantirAdminRestante(p.id)
    if (a.p_situacao === 'desativado') this.exigirMotivo(a.p_motivo)
    const de = p.situacao
    p.situacao = a.p_situacao as Perfil['situacao']
    p.atualizado_em = agora()
    this.auditar('alterar_situacao_usuario', 'perfis', p.id, {
      de,
      para: p.situacao,
      motivo: limparTexto(a.p_motivo as string),
    })
    if (p.situacao === 'ativo')
      this.notificar(p.id, 'aviso_admin', 'Conta ativada', 'Sua conta está ativa. Bem-vindo(a)!', '/')
    return null
  }

  /** Dá ou tira o papel de administrador (nunca deixa a escola sem administrador ativo). */
  alterar_papel_usuario(a: Args) {
    this.exigirAdmin()
    const p = this.perfil(a.p_id as string)
    if (!p) erro('nao_encontrado', 'Usuário não encontrado.')
    if (p.papel === a.p_papel) return null
    this.garantirAdminRestante(p.id)
    if (a.p_papel === 'admin' && p.situacao !== 'ativo')
      erro('estado_invalido', 'Ative a conta antes de conceder acesso administrativo.')
    const de = p.papel
    p.papel = a.p_papel as Perfil['papel']
    this.auditar('alterar_papel_usuario', 'perfis', p.id, { de, para: p.papel })
    const admin = p.papel === 'admin'
    this.notificar(
      p.id,
      'aviso_admin',
      admin ? 'Acesso administrativo concedido' : 'Acesso administrativo removido',
      admin ? 'Agora você pode acessar o painel administrativo.' : 'Seu acesso administrativo foi removido.',
      admin ? '/admin' : '/',
    )
    return null
  }

  // ============================================================ HISTÓRICO, AUDITORIA, RESUMO

  /** Linha do tempo de um objeto ou pedido. */
  historico_entidade(a: Args) {
    const admin = this.ehAdmin()
    const id = a.p_id as string
    const dono =
      a.p_entidade === 'item'
        ? this.item(id)?.criado_por === this.uid
        : this.solicitacao(id)?.solicitante_id === this.uid
    if (!admin && !dono) return []
    return this.estado.historico
      .filter((h) => h.entidade === a.p_entidade && h.entidade_id === id)
      .sort((x, y) => x.id - y.id)
      .map((h) => ({
        status_anterior: h.status_anterior,
        status_novo: h.status_novo,
        motivo: h.motivo,
        criado_em: h.criado_em,
        ator_nome: admin ? (this.perfil(h.ator_id)?.nome ?? null) : null,
      }))
  }

  /** Registro de ações da administração. */
  listar_auditoria(a: Args) {
    this.exigirAdmin()
    const lista = this.estado.auditoria
      .filter((x) => (!a.p_entidade || x.entidade === a.p_entidade) && (!a.p_acao || x.acao === a.p_acao))
      .sort((x, y) => y.id - x.id)
    return this.paginar(lista, a.p_pagina, 30, 30).map(({ linha: x, total }) => ({
      id: x.id,
      ator_nome: this.perfil(x.ator_id)?.nome ?? 'Sistema',
      acao: x.acao,
      entidade: x.entidade,
      entidade_id: x.entidade_id,
      detalhes: x.detalhes,
      criado_em: x.criado_em,
      total,
    }))
  }

  /** Contadores de pendências do menu da administração. */
  resumo_admin() {
    this.exigirAdmin()
    const e = this.estado
    return {
      itens_em_moderacao: e.itens.filter((i) => i.status === 'em_moderacao').length,
      solicitacoes_pendentes: e.solicitacoes.filter((s) => ['pendente', 'em_analise'].includes(s.status)).length,
      solicitacoes_aguardando: e.solicitacoes.filter((s) => s.status === 'aguardando_informacoes').length,
      devolucoes_pendentes: e.itens.filter((i) => i.status === 'em_devolucao').length,
      denuncias_abertas: e.denuncias.filter((d) => ['aberta', 'em_analise'].includes(d.status)).length,
      contas_pendentes: e.perfis.filter((p) => p.situacao === 'pendente' && !p.anonimizado_em).length,
    }
  }

  // ============================================================ CORRESPONDÊNCIAS (mesma pontuação de 0800_correspondencias.sql)

  pontuar(perdido: Item, encontrado: Item, restritos: boolean) {
    let pontos = 0
    const motivos: string[] = []
    if (perdido.categoria_id === encontrado.categoria_id) {
      pontos += 30
      motivos.push('Mesma categoria (+30)')
    }
    if (perdido.cor === encontrado.cor && !['outra', 'multicolorido'].includes(perdido.cor)) {
      pontos += 15
      motivos.push('Mesma cor (+15)')
    }
    if (perdido.local_id === encontrado.local_id) {
      pontos += 10
      motivos.push('Mesmo local (+10)')
    }
    const dias = Math.round((Date.parse(encontrado.data_ocorrencia) - Date.parse(perdido.data_ocorrencia)) / 86_400_000)
    if (dias >= -1 && dias <= 3) {
      pontos += 10
      motivos.push('Datas próximas, até 3 dias (+10)')
    } else if (dias >= 4 && dias <= 14) {
      pontos += 6
      motivos.push('Encontrado até 2 semanas depois (+6)')
    } else if (dias >= 15 && dias <= 30) {
      pontos += 3
      motivos.push('Encontrado até 1 mês depois (+3)')
    }
    const texto = Math.max(
      similaridade(perdido.titulo, encontrado.titulo),
      similaridade(perdido.descricao_publica, encontrado.descricao_publica),
    )
    const ptsTexto = Math.min(20, Math.round(texto * 40))
    if (ptsTexto >= 4) {
      pontos += ptsTexto
      motivos.push(`Descrição parecida (+${ptsTexto})`)
    }
    if (restritos && perdido.marca && encontrado.marca && normalizar(perdido.marca) === normalizar(encontrado.marca)) {
      pontos += 15
      motivos.push('Mesma marca (+15)')
    }
    return { pontos, motivos }
  }

  /** Objetos encontrados parecidos com um perdido (e vice-versa), ordenados por pontuação. */
  sugerir_correspondencias(a: Args): Correspondencia[] {
    const item = this.item(a.p_item)
    if (!item) return []
    const admin = this.ehAdmin()
    if (!admin && (item.criado_por !== this.uid || item.tipo !== 'perdido')) return []
    return this.estado.itens
      .filter(
        (c) =>
          c.tipo !== item.tipo &&
          c.status === 'publicado' &&
          c.categoria_id === item.categoria_id &&
          c.criado_por !== item.criado_por,
      )
      .map((c) => ({ c, p: item.tipo === 'perdido' ? this.pontuar(item, c, admin) : this.pontuar(c, item, admin) }))
      .filter(({ p }) => p.pontos >= 40)
      .sort((x, y) => y.p.pontos - x.p.pontos || y.c.criado_em.localeCompare(x.c.criado_em))
      .slice(0, Math.min(Math.max(Number(a.p_limite) || 5, 1), 20))
      .map(({ c, p }) => {
        const r = this.resumo(c)
        return {
          id: c.id,
          tipo: c.tipo,
          titulo: c.titulo,
          categoria_nome: r.categoria_nome,
          categoria_icone: r.categoria_icone,
          local_nome: r.local_nome,
          data_ocorrencia: c.data_ocorrencia,
          cor: c.cor,
          status: c.status,
          imagem_capa: r.imagem_capa,
          pontos: p.pontos,
          motivos: p.motivos,
        }
      })
  }

  /** Ao publicar um objeto encontrado, avisa donos de perdidos muito parecidos (pontuação pública ≥ 60). */
  private avisarCorrespondencias(encontrado: Item) {
    if (encontrado.tipo !== 'encontrado' || encontrado.status !== 'publicado') return
    this.estado.itens
      .filter(
        (p) =>
          p.tipo === 'perdido' &&
          p.status === 'publicado' &&
          p.categoria_id === encontrado.categoria_id &&
          p.criado_por !== encontrado.criado_por,
      )
      .map((p) => ({ p, pontos: this.pontuar(p, encontrado, false).pontos }))
      .filter((x) => x.pontos >= 60)
      .sort((x, y) => y.pontos - x.pontos)
      .slice(0, 5)
      .forEach(({ p }) =>
        this.notificar(
          p.criado_por,
          'correspondencia',
          'Um objeto parecido com o seu foi encontrado',
          `Veja se "${encontrado.titulo}" é o seu "${p.titulo}".`,
          `/objetos/${encontrado.id}`,
        ),
      )
  }

  // ============================================================ INDICADORES (mesma fórmula de 0900_indicadores.sql)

  private validarPeriodo(inicio: string, fim: string) {
    if (!inicio || !fim || inicio > fim)
      erro('dados_invalidos', 'Informe um período válido (data inicial antes da final).')
    if ((Date.parse(fim) - Date.parse(inicio)) / 86_400_000 > 731)
      erro('dados_invalidos', 'O período pode ter no máximo 2 anos.')
  }

  private itensNoPeriodo(inicio: string, fim: string, categoria: number | null) {
    return this.estado.itens.filter((i) => {
      const d = new Date(i.criado_em).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
      return d >= inicio && d <= fim && (!categoria || i.categoria_id === categoria)
    })
  }

  /** Números e gráficos do período escolhido. */
  indicadores_admin(a: Args) {
    this.exigirAdmin()
    const inicio = a.p_inicio as string
    const fim = a.p_fim as string
    this.validarPeriodo(inicio, fim)
    const categoria = a.p_categoria ? Number(a.p_categoria) : null
    const periodo = this.itensNoPeriodo(inicio, fim, categoria)
    const encontrados = periodo.filter((i) => i.tipo === 'encontrado')
    const publicados = encontrados.filter((i) => !['em_moderacao', 'rejeitado', 'removido'].includes(i.status)).length
    const devolvidos = encontrados.filter((i) => i.status === 'devolvido').length
    const daCategoria = (itemId: string) => !categoria || this.item(itemId)?.categoria_id === categoria
    const devolucoes = this.estado.devolucoes.filter(
      (d) => d.data_devolucao >= inicio && d.data_devolucao <= fim && daCategoria(d.item_id),
    )
    const tempos = devolucoes.map(
      (d) => (Date.parse(d.data_devolucao) - Date.parse(this.item(d.item_id)!.data_ocorrencia)) / 86_400_000,
    )
    const meses: { mes: string; total: number }[] = []
    for (
      let m = new Date(`${inicio.slice(0, 7)}-01T12:00:00Z`);
      m.toISOString().slice(0, 7) <= fim.slice(0, 7);
      m.setUTCMonth(m.getUTCMonth() + 1)
    ) {
      const mes = m.toISOString().slice(0, 7)
      meses.push({ mes, total: devolucoes.filter((d) => d.data_devolucao.startsWith(mes)).length })
    }
    const porCategoria = new Map<number, number>()
    for (const i of periodo) porCategoria.set(i.categoria_id, (porCategoria.get(i.categoria_id) ?? 0) + 1)
    const nomeCategoria = (id: number) => this.categoria(id)!.nome
    return {
      periodo: { inicio, fim, categoria_id: categoria },
      total_registrados: periodo.length,
      perdidos_registrados: periodo.filter((i) => i.tipo === 'perdido').length,
      encontrados_registrados: encontrados.length,
      encontrados_publicados: publicados,
      encontrados_devolvidos: devolvidos,
      perdidos_recuperados_pelo_dono: periodo.filter((i) => i.tipo === 'perdido' && i.status === 'resolvido').length,
      taxa_recuperacao: publicados > 0 ? Math.round((1000 * devolvidos) / publicados) / 10 : null,
      devolucoes_no_periodo: devolucoes.length,
      tempo_medio_devolucao_dias: tempos.length
        ? Math.round((10 * tempos.reduce((x, y) => x + y, 0)) / tempos.length) / 10
        : null,
      aguardando_moderacao: this.estado.itens.filter(
        (i) => i.status === 'em_moderacao' && (!categoria || i.categoria_id === categoria),
      ).length,
      solicitacoes_pendentes: this.estado.solicitacoes.filter(
        (s) => SOLICITACAO_EM_ANDAMENTO.includes(s.status) && daCategoria(s.item_id),
      ).length,
      registros_ativos: this.estado.itens.filter(
        (i) => STATUS_PUBLICOS.includes(i.status) && (!categoria || i.categoria_id === categoria),
      ).length,
      devolucoes_por_mes: meses,
      por_categoria: [...porCategoria]
        .map(([id, total]) => ({ categoria: nomeCategoria(id), total }))
        .sort((x, y) => y.total - x.total || x.categoria.localeCompare(y.categoria)),
    }
  }

  /** Lista de objetos do período para a planilha CSV e o relatório em PDF. */
  relatorio_itens_admin(a: Args) {
    this.exigirAdmin()
    this.validarPeriodo(a.p_inicio as string, a.p_fim as string)
    return this.itensNoPeriodo(a.p_inicio as string, a.p_fim as string, a.p_categoria ? Number(a.p_categoria) : null)
      .sort((x, y) => x.criado_em.localeCompare(y.criado_em))
      .slice(0, 5000)
      .map((i) => ({
        id: i.id,
        tipo: i.tipo,
        titulo: i.titulo,
        categoria: this.categoria(i.categoria_id)!.nome,
        local: this.local(i.local_id)!.nome,
        data_ocorrencia: i.data_ocorrencia,
        status: i.status,
        registrado_em: i.criado_em,
        publicado_em: i.publicado_em,
        data_devolucao: this.estado.devolucoes.find((d) => d.item_id === i.id)?.data_devolucao ?? null,
      }))
  }

  // ============================================================ CONFIGURAÇÕES, CATEGORIAS E LGPD

  /** Todas as configurações, inclusive as que o público não vê. */
  obter_configuracoes_admin() {
    this.exigirAdmin()
    return { ...this.estado.configuracoes }
  }

  /** Salva as configurações (validadas e auditadas). */
  atualizar_configuracoes(a: Args) {
    this.exigirAdmin()
    const normalizarLista = (v: unknown) =>
      [...new Set(((v as string[]) ?? []).map((x) => x.trim().toLowerCase()).filter(Boolean))].sort()
    const dominios = normalizarLista(a.p_dominios_permitidos)
    const emails = normalizarLista(a.p_emails_permitidos)
    if (dominios.some((d) => !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)))
      erro('dados_invalidos', 'Há um domínio inválido. Use o formato escola.sp.gov.br, sem @.')
    if (emails.some((e) => !/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e)))
      erro('dados_invalidos', 'Há um e-mail inválido na lista de exceções.')
    const n = (v: unknown, min: number, max: number, nome: string) => {
      const x = Number(v)
      restricao(Number.isInteger(x) && x >= min && x <= max, nome)
      return x
    }
    const contatoEmail = String(a.p_contato_email ?? '')
      .trim()
      .toLowerCase()
    if (contatoEmail && !/^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(contatoEmail))
      erro('dados_invalidos', 'O e-mail de contato da secretaria é inválido.')
    const contatoTelefone = String(a.p_contato_telefone ?? '').trim()
    if (!/^[0-9()+ .-]*$/.test(contatoTelefone))
      erro('dados_invalidos', 'O telefone deve ter apenas números, espaços, parênteses, + e -.')
    const endereco = String(a.p_endereco ?? '').trim()
    if (endereco.length > 200) erro('dados_invalidos', 'O endereço deve ter no máximo 200 caracteres.')
    const antes = { ...this.estado.configuracoes }
    Object.assign(this.estado.configuracoes, {
      nome_instituicao: String(a.p_nome_instituicao ?? '').trim(),
      dominios_permitidos: dominios,
      emails_permitidos: emails,
      exige_aprovacao_cadastro: Boolean(a.p_exige_aprovacao_cadastro),
      moderar_perdidos: Boolean(a.p_moderar_perdidos),
      permitir_registro_encontrado: Boolean(a.p_permitir_registro_encontrado),
      local_retirada: String(a.p_local_retirada ?? '').trim(),
      instrucoes_retirada: String(a.p_instrucoes_retirada ?? '').trim(),
      dias_retencao: n(a.p_dias_retencao, 7, 730, 'configuracoes_dias_retencao_check'),
      limite_itens_dia: n(a.p_limite_itens_dia, 1, 100, 'configuracoes_limite_itens_dia_check'),
      limite_solicitacoes_ativas: n(
        a.p_limite_solicitacoes_ativas,
        1,
        50,
        'configuracoes_limite_solicitacoes_ativas_check',
      ),
      contato_email: contatoEmail,
      contato_telefone: contatoTelefone,
      horario_atendimento: String(a.p_horario_atendimento ?? '').trim(),
      endereco,
      atualizado_em: agora(),
    })
    this.auditar('update_configuracoes', 'configuracoes', '1', { antes, depois: { ...this.estado.configuracoes } })
    return null
  }

  validarCategoria(c: Partial<Categoria>) {
    const campos = c.campos_extras ?? []
    const valido =
      Array.isArray(campos) &&
      campos.length <= 6 &&
      new Set(campos.map((x) => x.chave)).size === campos.length &&
      campos.every(
        (x) =>
          /^[a-z][a-z0-9_]{0,29}$/.test(x.chave) &&
          x.rotulo.length >= 2 &&
          x.rotulo.length <= 40 &&
          x.max >= 1 &&
          x.max <= 200,
      )
    restricao(valido, 'categorias_campos_extras_validos')
    restricao((c.nome ?? '').trim().length >= 2 && (c.nome ?? '').trim().length <= 60, 'categorias_nome_check')
  }

  /** Arquiva anúncios mais antigos que o prazo de retenção. */
  aplicar_retencao() {
    this.exigirAdmin()
    const total = this.arquivarVencidos()
    this.auditar('aplicar_retencao', 'itens', null, { arquivados: total })
    return total
  }

  private arquivarVencidos() {
    const dias = this.estado.configuracoes.dias_retencao
    let total = 0
    for (const i of this.estado.itens) {
      if (
        i.status === 'publicado' &&
        Date.now() - Date.parse(i.publicado_em ?? i.criado_em) > dias * 86_400_000 &&
        !this.existeSolicitacaoAtiva(i.id)
      ) {
        this.mudarItem(i, 'arquivado', `Prazo de retenção de ${dias} dias encerrado`)
        total++
      }
    }
    return total
  }

  /** LGPD: todos os dados do usuário atual num único objeto. */
  exportar_meus_dados() {
    const uid = this.uid
    if (!uid) erro('nao_autenticado', 'É necessário entrar na sua conta.')
    const p = this.perfil()!
    const e = this.estado
    return {
      gerado_em: agora(),
      perfil: {
        nome: p.nome,
        email: p.email,
        vinculo: p.vinculo,
        turma: p.turma,
        papel: p.papel,
        situacao: p.situacao,
        criado_em: p.criado_em,
      },
      objetos_registrados: e.itens
        .filter((i) => i.criado_por === uid)
        .map((i) => {
          const d = e.detalhes.find((x) => x.item_id === i.id)
          return {
            id: i.id,
            tipo: i.tipo,
            titulo: i.titulo,
            descricao_publica: i.descricao_publica,
            cor: i.cor,
            marca: i.marca,
            dados_extras: i.dados_extras,
            data_ocorrencia: i.data_ocorrencia,
            status: i.status,
            criado_em: i.criado_em,
            caracteristicas_identificacao: d?.caracteristicas_identificacao ?? null,
            informacoes_complementares: d?.informacoes_complementares ?? null,
          }
        }),
      pedidos_de_recuperacao: e.solicitacoes
        .filter((s) => s.solicitante_id === uid)
        .map((s) => ({
          id: s.id,
          objeto: this.item(s.item_id)?.titulo,
          status: s.status,
          justificativa: s.justificativa,
          caracteristicas_informadas: s.caracteristicas_informadas,
          motivo_decisao: s.motivo_decisao,
          criado_em: s.criado_em,
          mensagens: e.mensagens
            .filter((m) => m.solicitacao_id === s.id)
            .map((m) => ({ do_admin: m.do_admin, mensagem: m.mensagem, criado_em: m.criado_em })),
        })),
      denuncias: e.denuncias
        .filter((d) => d.denunciante_id === uid)
        .map((d) => ({
          objeto: this.item(d.item_id)?.titulo,
          motivo: d.motivo,
          detalhes: d.detalhes,
          status: d.status,
          criado_em: d.criado_em,
        })),
      notificacoes: e.notificacoes
        .filter((n) => n.usuario_id === uid)
        .map((n) => ({ titulo: n.titulo, mensagem: n.mensagem, criado_em: n.criado_em, lida_em: n.lida_em })),
      mensagens_em_conversas: e.conversaMensagens
        .filter((m) => m.autor_id === uid)
        .map((m) => ({
          objeto: this.item(e.conversas.find((c) => c.id === m.conversa_id)?.item_id)?.titulo,
          mensagem: m.texto,
          criado_em: m.criado_em,
        })),
    }
  }

  /** LGPD: anonimiza a conta e apaga os dados pessoais (exige a frase de confirmação). */
  excluir_minha_conta(a: Args) {
    const uid = this.uid
    if (!uid) erro('nao_autenticado', 'É necessário entrar na sua conta.')
    if (a.p_confirmacao !== 'EXCLUIR') erro('dados_invalidos', 'Digite EXCLUIR para confirmar.')
    const p = this.perfil()!
    if (p.anonimizado_em) return null
    if (
      p.papel === 'admin' &&
      !this.estado.perfis.some((o) => o.papel === 'admin' && o.situacao === 'ativo' && o.id !== uid)
    ) {
      erro('estado_invalido', 'Você é o único administrador. Conceda acesso a outra pessoa antes de excluir sua conta.')
    }
    const motivo = 'Conta excluída pelo titular'
    const semDevolucao = (s: Solicitacao) => !this.estado.devolucoes.some((d) => d.solicitacao_id === s.id)
    for (const s of this.estado.solicitacoes.filter((x) => x.solicitante_id === uid)) {
      if (['pendente', 'aguardando_informacoes'].includes(s.status)) this.mudarSolicitacao(s, 'cancelada', motivo)
      else if (s.status === 'em_analise' || (s.status === 'aprovada' && semDevolucao(s))) {
        const item = this.item(s.item_id)!
        if (s.status === 'aprovada' && item.status === 'em_devolucao') this.mudarItem(item, 'publicado', motivo)
        this.mudarSolicitacao(s, 'rejeitada', motivo)
        s.motivo_decisao = motivo
      }
    }
    for (const i of this.estado.itens) {
      if (
        i.criado_por === uid &&
        i.tipo === 'perdido' &&
        ['em_moderacao', 'rejeitado', 'publicado', 'arquivado'].includes(i.status)
      ) {
        this.mudarItem(i, 'removido', motivo)
        i.motivo_status = 'Conta do autor excluída'
      }
    }
    this.estado.notificacoes = this.estado.notificacoes.filter((n) => n.usuario_id !== uid)
    for (const d of this.estado.denuncias) if (d.denunciante_id === uid) d.denunciante_id = null
    // Trigger perfis_anonimizar_conversas: apaga o texto e encerra as conversas.
    for (const m of this.estado.conversaMensagens)
      if (m.autor_id === uid) m.texto = 'Mensagem apagada (conta excluída).'
    for (const c of this.estado.conversas)
      if ((c.autor_item_id === uid || c.interessado_id === uid) && c.status === 'aberta')
        Object.assign(c, {
          status: 'encerrada',
          motivo_status: 'Conta de um participante excluída',
          atualizado_em: agora(),
        })
    const usuario = this.estado.usuarios.find((u) => u.id === uid)
    if (usuario) Object.assign(usuario, { email: `removido-${uid}@removido.invalid`, senhaHash: '' })
    Object.assign(p, {
      nome: 'Conta removida',
      email: null,
      turma: null,
      situacao: 'desativado',
      papel: 'usuario',
      anonimizado_em: agora(),
    })
    this.auditar('excluir_conta', 'perfis', uid)
    return null
  }

  // ============================================================ CONVERSAS ENTRE ALUNOS (migração 1300)

  /** Horário sempre crescente: mantém a ordem das mensagens mesmo no mesmo milissegundo. */
  private carimbo() {
    const ultimo = this.estado.conversaMensagens.reduce((m, x) => (x.criado_em > m ? x.criado_em : m), '')
    const t = agora()
    return t > ultimo ? t : new Date(new Date(ultimo).getTime() + 1).toISOString()
  }

  private validarMensagemConversa(texto: unknown) {
    const v = String(texto ?? '')
      .replace(/[ \t]+/g, ' ')
      .trim()
    if (v.length < 1) erro('dados_invalidos', 'Escreva uma mensagem.')
    if (v.length > 500) erro('dados_invalidos', 'A mensagem deve ter no máximo 500 caracteres.')
    const contato = contatoProibido(v)
    if (contato) erro('contato_proibido', avisoContato(contato))
    return v
  }

  private situacaoConversa(c: ConversaRegistro) {
    if (c.status !== 'aberta') return c.status
    return STATUS_PUBLICOS.includes(this.item(c.item_id)!.status) ? 'aberta' : 'encerrada'
  }

  private exigirLimiteConversa(uid: string, novaConversa: boolean) {
    const limite = (minutos: number) => new Date(Date.now() - minutos * 60_000).toISOString()
    if (this.estado.conversaMensagens.filter((m) => m.autor_id === uid && m.criado_em > limite(10)).length >= 20)
      erro('limite_excedido', 'Você enviou muitas mensagens em pouco tempo. Aguarde alguns minutos.')
    if (
      novaConversa &&
      this.estado.conversas.filter((c) => c.interessado_id === uid && c.criado_em > limite(24 * 60)).length >= 5
    )
      erro('limite_excedido', 'Você iniciou muitas conversas hoje. Tente novamente amanhã.')
  }

  private registrarMensagemConversa(c: ConversaRegistro, autor: string, texto: string) {
    const criado = this.carimbo()
    const id = novoId()
    this.estado.conversaMensagens.push({
      id,
      conversa_id: c.id,
      autor_id: autor,
      texto,
      oculta: false,
      motivo_ocultacao: null,
      criado_em: criado,
    })
    c.atualizado_em = criado
    const destino = autor === c.autor_item_id ? c.interessado_id : c.autor_item_id
    if (autor === c.autor_item_id) c.lida_autor_em = criado
    else c.lida_interessado_em = criado
    const link = `/conversas/${c.id}`
    if (!this.estado.notificacoes.some((n) => n.usuario_id === destino && n.link === link && !n.lida_em)) {
      this.notificar(
        destino,
        'nova_mensagem',
        'Nova mensagem',
        `${primeiroNome(this.perfil(autor)?.nome)} enviou uma mensagem sobre "${this.item(c.item_id)?.titulo}".`,
        link,
      )
    }
    return id
  }

  private conversaParticipante(id: unknown, uid: string) {
    const c = this.estado.conversas.find((x) => x.id === id)
    if (!c || (c.autor_item_id !== uid && c.interessado_id !== uid)) erro('nao_encontrado', 'Conversa não encontrada.')
    return c
  }

  /** Começa uma conversa sobre um objeto (perdido publicado, ou encontrado com pedido aprovado). */
  iniciar_conversa(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const item = this.item(a.p_item)
    const texto = this.validarMensagemConversa(a.p_texto)
    if (!item || !STATUS_PUBLICOS.includes(item.status)) erro('nao_encontrado', 'Objeto não encontrado.')
    if (item.criado_por === uid) erro('estado_invalido', 'Este anúncio é seu. Aguarde alguém entrar em contato.')
    const existente = this.estado.conversas.find((c) => c.item_id === item.id && c.interessado_id === uid)
    if (existente) {
      if (this.situacaoConversa(existente) !== 'aberta') erro('estado_invalido', 'Esta conversa foi encerrada.')
      this.exigirLimiteConversa(uid, false)
      this.registrarMensagemConversa(existente, uid, texto)
      return existente.id
    }
    let solicitacao: string | null = null
    if (item.tipo === 'perdido') {
      if (item.status !== 'publicado') erro('estado_invalido', 'Este objeto não está recebendo mensagens.')
    } else {
      solicitacao =
        this.estado.solicitacoes.find(
          (s) => s.item_id === item.id && s.solicitante_id === uid && s.status === 'aprovada',
        )?.id ?? null
      if (!solicitacao)
        erro(
          'estado_invalido',
          'A conversa com quem encontrou o objeto abre depois que a secretaria aprova o seu pedido.',
        )
      if (this.perfil(item.criado_por)?.papel === 'admin')
        erro('estado_invalido', 'Este objeto foi registrado pela secretaria. Fale com ela pela página do seu pedido.')
    }
    this.exigirLimiteConversa(uid, true)
    const c: ConversaRegistro = {
      id: novoId(),
      item_id: item.id,
      solicitacao_id: solicitacao,
      autor_item_id: item.criado_por,
      interessado_id: uid,
      status: 'aberta',
      motivo_status: null,
      lida_autor_em: null,
      lida_interessado_em: null,
      criado_em: agora(),
      atualizado_em: agora(),
    }
    this.estado.conversas.push(c)
    this.registrarMensagemConversa(c, uid, texto)
    return c.id
  }

  /** Envia uma mensagem, recusando contato pessoal e respeitando o limite de mensagens. */
  enviar_mensagem_conversa(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const c = this.conversaParticipante(a.p_id, uid)
    const texto = this.validarMensagemConversa(a.p_texto)
    if (this.situacaoConversa(c) !== 'aberta')
      erro('estado_invalido', 'Esta conversa foi encerrada e não recebe novas mensagens.')
    this.exigirLimiteConversa(uid, false)
    return this.registrarMensagemConversa(c, uid, texto)
  }

  /** Marca a conversa como lida para quem está vendo. */
  marcar_conversa_lida(a: Args) {
    const c = this.estado.conversas.find((x) => x.id === a.p_id)
    if (!c || !this.uid) return null
    const momento = this.carimbo()
    if (c.autor_item_id === this.uid) c.lida_autor_em = momento
    else if (c.interessado_id === this.uid) c.lida_interessado_em = momento
    else return null
    for (const n of this.estado.notificacoes)
      if (n.usuario_id === this.uid && n.link === `/conversas/${c.id}` && !n.lida_em) n.lida_em = agora()
    return null
  }

  /** Um participante encerra a conversa. */
  encerrar_conversa(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const c = this.conversaParticipante(a.p_id, uid)
    if (c.status !== 'aberta') return null
    Object.assign(c, {
      status: 'encerrada',
      motivo_status: 'Encerrada por um dos participantes',
      atualizado_em: agora(),
    })
    return null
  }

  /** Denuncia uma mensagem recebida. */
  denunciar_mensagem(a: Args) {
    const uid = this.exigirUsuarioAtivo()
    const motivo = this.exigirMotivo(a.p_motivo)
    const m = this.estado.conversaMensagens.find((x) => x.id === a.p_mensagem)
    const c = m && this.estado.conversas.find((x) => x.id === m.conversa_id)
    if (!m || !c || (c.autor_item_id !== uid && c.interessado_id !== uid))
      erro('nao_encontrado', 'Mensagem não encontrada.')
    if (m.autor_id === uid) erro('estado_invalido', 'Você não pode denunciar a própria mensagem.')
    if (
      this.estado.conversaDenuncias.some(
        (d) => d.mensagem_id === m.id && d.denunciante_id === uid && d.status === 'aberta',
      )
    )
      erro('conflito', 'Você já denunciou esta mensagem. A secretaria vai analisar.')
    const id = novoId()
    this.estado.conversaDenuncias.push({
      id,
      mensagem_id: m.id,
      denunciante_id: uid,
      motivo,
      status: 'aberta',
      moderado_por: null,
      criado_em: agora(),
      moderado_em: null,
    })
    this.notificarAdmins(
      'denuncia_recebida',
      'Mensagem denunciada',
      'Um aluno denunciou uma mensagem em uma conversa.',
      `/admin/conversas/${c.id}`,
    )
    return id
  }

  private mensagensDe(c: ConversaRegistro) {
    return this.estado.conversaMensagens
      .filter((m) => m.conversa_id === c.id)
      .sort((x, y) => x.criado_em.localeCompare(y.criado_em))
  }

  private denunciasAbertas(c: ConversaRegistro) {
    const ids = new Set(this.mensagensDe(c).map((m) => m.id))
    return this.estado.conversaDenuncias.filter((d) => ids.has(d.mensagem_id) && d.status === 'aberta').length
  }

  /** Conversas de que o usuário participa, com a contagem de não lidas. */
  minhas_conversas() {
    const uid = this.uid
    return this.estado.conversas
      .filter((c) => c.autor_item_id === uid || c.interessado_id === uid)
      .map((c) => {
        const i = this.item(c.item_id)!
        const autor = c.autor_item_id === uid
        const msgs = this.mensagensDe(c)
        const ultima = msgs[msgs.length - 1] as (typeof msgs)[number] | undefined
        const lida = (autor ? c.lida_autor_em : c.lida_interessado_em) ?? ''
        return {
          id: c.id,
          item_id: i.id,
          item_titulo: i.titulo,
          item_tipo: i.tipo,
          categoria_icone: this.categoria(i.categoria_id)!.icone,
          meu_papel: autor ? 'autor' : 'interessado',
          outro_nome: primeiroNome(this.perfil(autor ? c.interessado_id : c.autor_item_id)?.nome),
          situacao: this.situacaoConversa(c),
          ultima_mensagem: ultima
            ? ultima.oculta
              ? 'Mensagem removida pela secretaria'
              : ultima.texto.slice(0, 120)
            : null,
          ultima_em: ultima?.criado_em ?? c.criado_em,
          nao_lidas: msgs.filter((m) => m.autor_id !== uid && m.criado_em > lida).length,
        }
      })
      .sort((x, y) => y.ultima_em.localeCompare(x.ultima_em))
  }

  /** Diz se o usuário pode iniciar conversa sobre o objeto (para mostrar ou esconder o botão). */
  conversa_disponivel(a: Args) {
    const uid = this.uid
    const i = this.item(a.p_item)
    if (!uid || !this.usuarioAtivo() || !i || i.criado_por === uid) return false
    if (i.tipo === 'perdido') return i.status === 'publicado'
    return (
      STATUS_PUBLICOS.includes(i.status) &&
      this.estado.solicitacoes.some((s) => s.item_id === i.id && s.solicitante_id === uid && s.status === 'aprovada') &&
      this.perfil(i.criado_por)?.papel !== 'admin'
    )
  }

  /** Id da conversa que o usuário já tem sobre o objeto, se houver. */
  minha_conversa_do_item(a: Args) {
    return this.estado.conversas.find((c) => c.item_id === a.p_item && c.interessado_id === this.uid)?.id ?? null
  }

  /** Mensagens de uma conversa; a parte `administracao` só vai para a secretaria. */
  obter_conversa(a: Args) {
    const c = this.estado.conversas.find((x) => x.id === a.p_id)
    if (!c) return null
    const admin = this.ehAdmin()
    const papel =
      c.autor_item_id === this.uid ? 'autor' : c.interessado_id === this.uid ? 'interessado' : admin ? 'admin' : null
    if (!papel) return null
    const i = this.item(c.item_id)!
    const pa = this.perfil(c.autor_item_id)!
    const pi = this.perfil(c.interessado_id)!
    const msgs = this.mensagensDe(c)
    const participante = (p: Perfil) => ({ id: p.id, nome: p.nome, email: p.email, turma: p.turma })
    return {
      id: c.id,
      meu_papel: papel,
      situacao: this.situacaoConversa(c),
      motivo_status: c.motivo_status,
      criado_em: c.criado_em,
      item: {
        id: i.id,
        titulo: i.titulo,
        tipo: i.tipo,
        status: i.status,
        categoria_icone: this.categoria(i.categoria_id)!.icone,
      },
      autor_nome: primeiroNome(pa.nome),
      interessado_nome: primeiroNome(pi.nome),
      mensagens: msgs.map((m) => ({
        id: m.id,
        lado: m.autor_id === c.autor_item_id ? 'autor' : m.autor_id === c.interessado_id ? 'interessado' : 'removido',
        minha: m.autor_id === this.uid,
        texto: m.oculta && !admin ? null : m.texto,
        oculta: m.oculta,
        criado_em: m.criado_em,
        denunciei: this.estado.conversaDenuncias.some(
          (d) => d.mensagem_id === m.id && d.denunciante_id === this.uid && d.status === 'aberta',
        ),
      })),
      administracao: admin
        ? {
            autor: participante(pa),
            interessado: participante(pi),
            status_registrado: c.status,
            denuncias: this.estado.conversaDenuncias
              .filter((d) => msgs.some((m) => m.id === d.mensagem_id))
              .sort((x, y) => x.criado_em.localeCompare(y.criado_em))
              .map((d) => ({
                id: d.id,
                mensagem_id: d.mensagem_id,
                motivo: d.motivo,
                status: d.status,
                criado_em: d.criado_em,
                denunciante: primeiroNome(this.perfil(d.denunciante_id)?.nome),
              })),
          }
        : null,
    }
  }

  /** Todas as conversas para a secretaria. */
  listar_conversas_admin(a: Args) {
    this.exigirAdmin()
    const lista = this.estado.conversas
      .map((c) => ({ c, abertas: this.denunciasAbertas(c) }))
      .filter((x) => !a.p_somente_denunciadas || x.abertas > 0)
      .sort((x, y) => y.abertas - x.abertas || y.c.atualizado_em.localeCompare(x.c.atualizado_em))
    return this.paginar(lista, a.p_pagina, a.p_por_pagina, 20).map(({ linha: { c, abertas }, total }) => ({
      id: c.id,
      item_id: c.item_id,
      item_titulo: this.item(c.item_id)!.titulo,
      autor_nome: this.perfil(c.autor_item_id)!.nome,
      interessado_nome: this.perfil(c.interessado_id)!.nome,
      situacao: this.situacaoConversa(c),
      total_mensagens: this.mensagensDe(c).length,
      denuncias_abertas: abertas,
      atualizado_em: c.atualizado_em,
      total,
    }))
  }

  /** A secretaria esconde uma mensagem dos participantes. */
  ocultar_mensagem(a: Args) {
    const admin = this.exigirAdmin()
    const motivo = this.exigirMotivo(a.p_motivo)
    const m = this.estado.conversaMensagens.find((x) => x.id === a.p_mensagem)
    if (!m) erro('nao_encontrado', 'Mensagem não encontrada.')
    Object.assign(m, { oculta: true, motivo_ocultacao: motivo })
    for (const d of this.estado.conversaDenuncias)
      if (d.mensagem_id === m.id && d.status === 'aberta')
        Object.assign(d, { status: 'procedente', moderado_por: admin, moderado_em: agora() })
    this.auditar('ocultar_mensagem', 'conversas', m.conversa_id, { mensagem_id: m.id, motivo })
    this.notificar(
      m.autor_id,
      'aviso_admin',
      'Mensagem removida pela secretaria',
      `Uma mensagem sua foi removida. Motivo: ${motivo}`,
      `/conversas/${m.conversa_id}`,
    )
    return null
  }

  /** A secretaria arquiva as denúncias abertas de uma conversa. */
  dispensar_denuncias_conversa(a: Args) {
    const admin = this.exigirAdmin()
    const ids = new Set(this.estado.conversaMensagens.filter((m) => m.conversa_id === a.p_id).map((m) => m.id))
    let total = 0
    for (const d of this.estado.conversaDenuncias)
      if (ids.has(d.mensagem_id) && d.status === 'aberta') {
        Object.assign(d, { status: 'improcedente', moderado_por: admin, moderado_em: agora() })
        total++
      }
    this.auditar('dispensar_denuncias_conversa', 'conversas', String(a.p_id), { denuncias: total })
    return total
  }

  /** A secretaria bloqueia a conversa (ninguém mais escreve). */
  bloquear_conversa(a: Args) {
    this.exigirAdmin()
    const motivo = this.exigirMotivo(a.p_motivo)
    const c = this.estado.conversas.find((x) => x.id === a.p_id)
    if (!c) erro('nao_encontrado', 'Conversa não encontrada.')
    Object.assign(c, { status: 'bloqueada', motivo_status: motivo, atualizado_em: agora() })
    this.auditar('bloquear_conversa', 'conversas', c.id, { motivo })
    for (const p of [c.autor_item_id, c.interessado_id])
      this.notificar(p, 'aviso_admin', 'Conversa bloqueada pela secretaria', `Motivo: ${motivo}`, `/conversas/${c.id}`)
    return null
  }

  // ============================================================ FUNÇÕES DE PERMISSÃO

  /** Usado pela tela para saber se mostra o painel da administração. */
  eh_admin() {
    return this.ehAdmin()
  }

  /** Diz se a conta atual está ativa. */
  usuario_ativo() {
    return this.usuarioAtivo()
  }
}

/** Notificações recentes primeiro (usado pela leitura direta da tabela). */
export function ordenarNotificacoes(lista: Notificacao[]) {
  return [...lista].sort((x, y) => y.criado_em.localeCompare(x.criado_em))
}
