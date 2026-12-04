/**
 * Tipos do banco de dados (espelham supabase/migrations).
 * Escritos à mão, organizados por assunto, e conferidos com o banco pelos testes; o comando
 * `supabase gen types typescript` gera uma versão automática equivalente.
 * Insert/Update refletem apenas o que a API permite (privilégios por coluna).
 *
 * Partes do arquivo:
 *  1. Valores fixos (situações, tipos, papéis)
 *  2. Conversas entre alunos
 *  3. Tabelas
 *  4. Argumentos e resultados das funções do banco (RPC)
 *  5. `Database`: tudo junto no formato que o supabase-js entende
 */

/** Objeto vazio: usado onde a API não permite inserir ou alterar nada. */
type Nunca = { [_ in never]: never }

// ================================================================ 1. VALORES FIXOS (enums do banco)

export type PapelUsuario = 'usuario' | 'admin'
export type SituacaoConta = 'pendente' | 'ativo' | 'desativado'
export type VinculoEscolar = 'aluno' | 'funcionario'
export type TipoItem = 'perdido' | 'encontrado'
export type StatusItem =
  'em_moderacao' | 'publicado' | 'rejeitado' | 'em_devolucao' | 'devolvido' | 'resolvido' | 'arquivado' | 'removido'
export type StatusSolicitacao =
  'pendente' | 'em_analise' | 'aguardando_informacoes' | 'aprovada' | 'rejeitada' | 'cancelada'
export type MotivoDenuncia =
  'anuncio_falso' | 'duplicado' | 'imagem_inadequada' | 'informacao_incorreta' | 'apropriacao_suspeita' | 'outro'
export type StatusDenuncia = 'aberta' | 'em_analise' | 'procedente' | 'improcedente'
export type TipoNotificacao =
  | 'solicitacao_recebida'
  | 'solicitacao_atualizada'
  | 'solicitacao_aprovada'
  | 'solicitacao_rejeitada'
  | 'informacoes_solicitadas'
  | 'item_atualizado'
  | 'devolucao_confirmada'
  | 'correspondencia'
  | 'denuncia_recebida'
  | 'aviso_admin'
  | 'nova_mensagem'

// ================================================================ 2. CONVERSAS ENTRE ALUNOS (migração 1300)

/** Situação de uma conversa entre alunos (encerra sozinha quando o objeto sai do ar). */
export type SituacaoConversa = 'aberta' | 'encerrada' | 'bloqueada'

export type ConversaResumo = {
  id: string
  item_id: string
  item_titulo: string
  item_tipo: TipoItem
  categoria_icone: string
  meu_papel: 'autor' | 'interessado'
  outro_nome: string
  situacao: SituacaoConversa
  ultima_mensagem: string | null
  ultima_em: string
  nao_lidas: number
}

export type MensagemConversa = {
  id: string
  lado: 'autor' | 'interessado' | 'removido'
  minha: boolean
  /** null quando a secretaria ocultou a mensagem (só a administração vê o texto). */
  texto: string | null
  oculta: boolean
  criado_em: string
  denunciei: boolean
}

export type DenunciaConversa = {
  id: string
  mensagem_id: string
  motivo: string
  status: 'aberta' | 'procedente' | 'improcedente'
  criado_em: string
  denunciante: string
}

type ParticipanteAdmin = { id: string; nome: string; email: string | null; turma: string | null }

export type ConversaDetalhe = {
  id: string
  meu_papel: 'autor' | 'interessado' | 'admin'
  situacao: SituacaoConversa
  motivo_status: string | null
  criado_em: string
  item: { id: string; titulo: string; tipo: TipoItem; status: StatusItem; categoria_icone: string }
  autor_nome: string
  interessado_nome: string
  mensagens: MensagemConversa[]
  administracao: {
    autor: ParticipanteAdmin
    interessado: ParticipanteAdmin
    status_registrado: SituacaoConversa
    denuncias: DenunciaConversa[]
  } | null
}

export type ConversaAdmin = {
  id: string
  item_id: string
  item_titulo: string
  autor_nome: string
  interessado_nome: string
  situacao: SituacaoConversa
  total_mensagens: number
  denuncias_abertas: number
  atualizado_em: string
  total: number
}

// ================================================================ 3. TABELAS

/** Campo específico de uma categoria (ex.: "Modelo" em Eletrônicos), com tamanho máximo. */
export type CampoExtra = { chave: string; rotulo: string; max: number }

export type Perfil = {
  id: string
  nome: string
  email: string | null
  vinculo: VinculoEscolar
  turma: string | null
  papel: PapelUsuario
  situacao: SituacaoConta
  anonimizado_em: string | null
  /** Receber por e-mail os avisos importantes (pedido aprovado, nova mensagem…). */
  avisos_email: boolean
  criado_em: string
  atualizado_em: string
}

export type ConfiguracoesPublicas = {
  id: number
  nome_instituicao: string
  dominios_permitidos: string[]
  exige_aprovacao_cadastro: boolean
  moderar_perdidos: boolean
  permitir_registro_encontrado: boolean
  local_retirada: string
  instrucoes_retirada: string
  dias_retencao: number
  limite_itens_dia: number
  limite_solicitacoes_ativas: number
  /** Canais oficiais da secretaria (todo contato sobre objetos passa por ela). */
  contato_email: string
  contato_telefone: string
  horario_atendimento: string
  /** Endereço da escola (rodapé e cartão da secretaria, com link para o mapa). */
  endereco: string
  atualizado_em: string
}

export type Configuracoes = ConfiguracoesPublicas & { emails_permitidos: string[] }

export type Categoria = {
  id: number
  nome: string
  slug: string
  icone: string
  campos_extras: CampoExtra[]
  ordem: number
  ativa: boolean
  criado_em: string
}

export type Local = { id: number; nome: string; descricao: string | null; ativo: boolean; criado_em: string }

export type Item = {
  id: string
  tipo: TipoItem
  titulo: string
  descricao_publica: string
  categoria_id: number
  local_id: number
  local_detalhe: string | null
  data_ocorrencia: string
  cor: string
  marca: string | null
  dados_extras: Record<string, string>
  status: StatusItem
  motivo_status: string | null
  criado_por: string
  criado_em: string
  publicado_em: string | null
  atualizado_em: string
}

export type ItemDetalhesPrivados = {
  item_id: string
  caracteristicas_identificacao: string | null
  informacoes_complementares: string | null
}

export type ItemImagem = {
  id: string
  item_id: string
  caminho_storage: string
  mime: string
  tamanho_bytes: number
  largura: number | null
  altura: number | null
  ordem: number
  criado_em: string
}

export type Solicitacao = {
  id: string
  item_id: string
  solicitante_id: string
  justificativa: string
  caracteristicas_informadas: string
  status: StatusSolicitacao
  motivo_decisao: string | null
  analisado_por: string | null
  criado_em: string
  atualizado_em: string
}

export type SolicitacaoMensagem = {
  id: string
  solicitacao_id: string
  autor_id: string | null
  do_admin: boolean
  mensagem: string
  criado_em: string
}

export type Devolucao = {
  id: string
  item_id: string
  solicitacao_id: string | null
  recebedor_id: string | null
  recebedor_nome: string | null
  entregue_por: string | null
  data_devolucao: string
  observacoes: string | null
  confirmado_em: string
}

export type HistoricoStatus = {
  id: number
  entidade: 'item' | 'solicitacao'
  entidade_id: string
  status_anterior: string | null
  status_novo: string
  ator_id: string | null
  motivo: string | null
  criado_em: string
}

export type Notificacao = {
  id: string
  usuario_id: string
  tipo: TipoNotificacao
  titulo: string
  mensagem: string
  link: string | null
  lida_em: string | null
  criado_em: string
}

export type Denuncia = {
  id: string
  item_id: string
  denunciante_id: string | null
  motivo: MotivoDenuncia
  detalhes: string | null
  status: StatusDenuncia
  decisao: string | null
  moderado_por: string | null
  criado_em: string
  moderado_em: string | null
}

export type RegistroAuditoria = {
  id: number
  ator_id: string | null
  acao: string
  entidade: string
  entidade_id: string | null
  detalhes: Record<string, unknown>
  criado_em: string
}

// ================================================================ 4. ARGUMENTOS E RESULTADOS DAS FUNÇÕES (RPC)

/** Filtros da busca pública (`buscar_itens`). */
export type ArgsBusca = {
  p_texto?: string
  p_tipo?: TipoItem
  p_categoria_id?: number
  p_cor?: string
  p_local_id?: number
  p_data_inicio?: string
  p_data_fim?: string
  p_status?: StatusItem
  p_ordem?: 'recentes' | 'antigos' | 'relevancia'
  p_pagina?: number
  p_por_pagina?: number
}

export type ArgsItem = {
  p_titulo: string
  p_descricao: string
  p_categoria_id: number
  p_local_id: number
  p_data_ocorrencia: string
  p_cor: string
  p_local_detalhe?: string | null
  p_marca?: string | null
  p_dados_extras?: Record<string, string>
  p_caracteristicas?: string | null
  p_informacoes?: string | null
}

/** Linha devolvida pela busca pública (sem autor e sem campos de verificação). */
export type ItemResumo = {
  id: string
  tipo: TipoItem
  titulo: string
  descricao_publica: string
  categoria_id: number
  categoria_nome: string
  categoria_icone: string
  local_id: number
  local_nome: string
  data_ocorrencia: string
  cor: string
  status: StatusItem
  publicado_em: string | null
  imagem_capa: string | null
  /** Total de resultados da busca (bigint chega como texto). */
  total: number | string
}

export type ItemDetalhe = Omit<ItemResumo, 'imagem_capa' | 'total'> & {
  local_detalhe: string | null
  marca: string | null
  dados_extras: Record<string, string>
  motivo_status: string | null
  criado_em: string
  imagens: string[]
  eh_autor: boolean
}

export type EstatisticasPublicas = {
  encontrados_disponiveis: number
  perdidos_ativos: number
  devolvidos: number
  total_registros: number
  por_categoria: { id: number; nome: string; slug: string; icone: string; total: number }[]
}

/** Contagens bigint chegam como texto pela API. */
type Contagem = number | string

export type MinhaSolicitacao = {
  id: string
  item_id: string
  item_titulo: string
  item_status: StatusItem
  categoria_icone: string
  status: StatusSolicitacao
  motivo_decisao: string | null
  criado_em: string
  atualizado_em: string
}

export type SolicitacaoDetalhe = {
  id: string
  status: StatusSolicitacao
  justificativa: string
  caracteristicas_informadas: string
  motivo_decisao: string | null
  criado_em: string
  atualizado_em: string
  item: {
    id: string
    titulo: string
    status: StatusItem
    tipo: TipoItem
    descricao_publica: string
    categoria_nome: string
    categoria_icone: string
    local_nome: string
    data_ocorrencia: string
  }
  mensagens: { id: string; do_admin: boolean; mensagem: string; criado_em: string }[]
  devolucao: { data_devolucao: string; confirmado_em: string } | null
  /** Presente somente para a administração. */
  administracao: {
    solicitante: { id: string; nome: string; email: string | null; vinculo: VinculoEscolar; turma: string | null }
    item_marca: string | null
    item_dados_extras: Record<string, string>
    item_local_detalhe: string | null
    caracteristicas_ocultas: string | null
    informacoes_complementares: string | null
    outras_solicitacoes_ativas: number
  } | null
}

export type EventoHistorico = {
  status_anterior: string | null
  status_novo: string
  motivo: string | null
  ator_nome: string | null
  criado_em: string
}

export type SolicitacaoAdmin = {
  id: string
  item_id: string
  item_titulo: string
  item_status: StatusItem
  solicitante_nome: string
  status: StatusSolicitacao
  criado_em: string
  atualizado_em: string
  total: Contagem
}

export type ItemAdmin = {
  id: string
  tipo: TipoItem
  titulo: string
  categoria_nome: string
  local_nome: string
  status: StatusItem
  autor_nome: string
  criado_em: string
  solicitacoes_ativas: Contagem
  denuncias_abertas: Contagem
  total: Contagem
}

export type ItemAdminDetalhe = {
  caracteristicas_ocultas: string | null
  informacoes_complementares: string | null
  autor: { id: string; nome: string; email: string | null; vinculo: VinculoEscolar; turma: string | null }
  devolucao: {
    data_devolucao: string
    confirmado_em: string
    observacoes: string | null
    recebedor: string | null
    entregue_por: string | null
    solicitacao_id: string | null
  } | null
  denuncias_abertas: number
}

export type DenunciaAdmin = {
  id: string
  item_id: string
  item_titulo: string
  item_status: StatusItem
  motivo: MotivoDenuncia
  detalhes: string | null
  status: StatusDenuncia
  decisao: string | null
  criado_em: string
  moderado_em: string | null
  denuncias_do_item: Contagem
  total: Contagem
}

export type UsuarioAdmin = {
  id: string
  nome: string
  email: string | null
  vinculo: VinculoEscolar
  turma: string | null
  papel: PapelUsuario
  situacao: SituacaoConta
  criado_em: string
  total: Contagem
}

export type RegistroAuditoriaAdmin = {
  id: number
  ator_nome: string
  acao: string
  entidade: string
  entidade_id: string | null
  detalhes: Record<string, unknown>
  criado_em: string
  total: Contagem
}

export type ResumoAdmin = {
  itens_em_moderacao: number
  solicitacoes_pendentes: number
  solicitacoes_aguardando: number
  devolucoes_pendentes: number
  denuncias_abertas: number
  contas_pendentes: number
}

export type Correspondencia = {
  id: string
  tipo: TipoItem
  titulo: string
  categoria_nome: string
  categoria_icone: string
  local_nome: string
  data_ocorrencia: string
  cor: string
  status: StatusItem
  imagem_capa: string | null
  pontos: number
  motivos: string[]
}

export type Indicadores = {
  periodo: { inicio: string; fim: string; categoria_id: number | null }
  total_registrados: number
  perdidos_registrados: number
  encontrados_registrados: number
  encontrados_publicados: number
  encontrados_devolvidos: number
  perdidos_recuperados_pelo_dono: number
  taxa_recuperacao: number | null
  devolucoes_no_periodo: number
  tempo_medio_devolucao_dias: number | null
  aguardando_moderacao: number
  solicitacoes_pendentes: number
  registros_ativos: number
  devolucoes_por_mes: { mes: string; total: number }[]
  por_categoria: { categoria: string; total: number }[]
}

export type LinhaRelatorio = {
  id: string
  tipo: TipoItem
  titulo: string
  categoria: string
  local: string
  data_ocorrencia: string
  status: StatusItem
  registrado_em: string
  publicado_em: string | null
  data_devolucao: string | null
}

// ================================================================ 5. DATABASE (formato do supabase-js)

/** Tabela que o navegador só pode ler. */
type SomenteLeitura<Row> = { Row: Row; Insert: Nunca; Update: Nunca; Relationships: [] }

type CamposCategoria = Pick<Categoria, 'nome' | 'slug' | 'icone' | 'campos_extras' | 'ordem' | 'ativa'>
type CamposLocal = Pick<Local, 'nome' | 'descricao' | 'ativo'>

export type Database = {
  public: {
    Tables: {
      configuracoes: SomenteLeitura<ConfiguracoesPublicas>
      perfis: {
        Row: Perfil
        Insert: Nunca
        Update: Partial<Pick<Perfil, 'nome' | 'vinculo' | 'turma' | 'avisos_email'>>
        Relationships: []
      }
      categorias: {
        Row: Categoria
        Insert: Pick<CamposCategoria, 'nome' | 'slug'> & Partial<CamposCategoria>
        Update: Partial<CamposCategoria>
        Relationships: []
      }
      locais: {
        Row: Local
        Insert: Pick<CamposLocal, 'nome'> & Partial<CamposLocal>
        Update: Partial<CamposLocal>
        Relationships: []
      }
      itens: SomenteLeitura<Item>
      itens_detalhes_privados: SomenteLeitura<ItemDetalhesPrivados>
      item_imagens: SomenteLeitura<ItemImagem>
      solicitacoes: SomenteLeitura<Solicitacao>
      solicitacao_mensagens: SomenteLeitura<SolicitacaoMensagem>
      devolucoes: SomenteLeitura<Devolucao>
      historico_status: SomenteLeitura<HistoricoStatus>
      transicoes_status: SomenteLeitura<{ entidade: string; de: string; para: string }>
      notificacoes: {
        Row: Notificacao
        Insert: Nunca
        Update: Partial<Pick<Notificacao, 'lida_em'>>
        Relationships: []
      }
      denuncias: SomenteLeitura<Denuncia>
      auditoria: SomenteLeitura<RegistroAuditoria>
    }
    Views: Nunca
    Functions: {
      eh_admin: { Args: Nunca; Returns: boolean }
      usuario_ativo: { Args: Nunca; Returns: boolean }
      buscar_itens: { Args: ArgsBusca; Returns: ItemResumo[] }
      obter_item: { Args: { p_id: string }; Returns: ItemDetalhe[] }
      estatisticas_publicas: { Args: Nunca; Returns: EstatisticasPublicas }
      criar_item: { Args: ArgsItem & { p_id: string; p_tipo: TipoItem; p_consentimento: boolean }; Returns: string }
      atualizar_item: { Args: ArgsItem & { p_id: string }; Returns: StatusItem }
      marcar_item_recuperado: { Args: { p_id: string }; Returns: undefined }
      remover_meu_item: { Args: { p_id: string }; Returns: undefined }
      registrar_imagem: {
        Args: {
          p_item: string
          p_caminho: string
          p_mime: string
          p_tamanho: number
          p_largura?: number
          p_altura?: number
        }
        Returns: string
      }
      remover_imagem: { Args: { p_imagem: string }; Returns: string }
      solicitar_recuperacao: {
        Args: { p_item: string; p_justificativa: string; p_caracteristicas: string }
        Returns: string
      }
      cancelar_solicitacao: { Args: { p_id: string }; Returns: undefined }
      responder_solicitacao: { Args: { p_id: string; p_mensagem: string }; Returns: undefined }
      minhas_solicitacoes: { Args: Nunca; Returns: MinhaSolicitacao[] }
      obter_solicitacao: { Args: { p_id: string }; Returns: SolicitacaoDetalhe | null }
      denunciar_item: {
        Args: { p_item: string; p_motivo: MotivoDenuncia; p_detalhes?: string | null }
        Returns: string
      }
      historico_entidade: { Args: { p_entidade: 'item' | 'solicitacao'; p_id: string }; Returns: EventoHistorico[] }
      analisar_solicitacao: { Args: { p_id: string }; Returns: undefined }
      pedir_informacoes: { Args: { p_id: string; p_mensagem: string }; Returns: undefined }
      decidir_solicitacao: { Args: { p_id: string; p_aprovar: boolean; p_motivo?: string | null }; Returns: undefined }
      revogar_aprovacao: { Args: { p_id: string; p_motivo: string }; Returns: undefined }
      listar_solicitacoes_admin: {
        Args: { p_status?: StatusSolicitacao; p_item?: string; p_pagina?: number; p_por_pagina?: number }
        Returns: SolicitacaoAdmin[]
      }
      confirmar_devolucao: {
        Args: {
          p_item: string
          p_data_devolucao: string
          p_solicitacao?: string | null
          p_recebedor_nome?: string | null
          p_observacoes?: string | null
        }
        Returns: string
      }
      moderar_item: { Args: { p_id: string; p_aprovar: boolean; p_motivo?: string | null }; Returns: undefined }
      remover_item_admin: { Args: { p_id: string; p_motivo: string }; Returns: undefined }
      arquivar_item_admin: { Args: { p_id: string; p_arquivar: boolean; p_motivo?: string | null }; Returns: undefined }
      listar_itens_admin: {
        Args: { p_texto?: string; p_status?: StatusItem; p_tipo?: TipoItem; p_pagina?: number; p_por_pagina?: number }
        Returns: ItemAdmin[]
      }
      obter_item_admin: { Args: { p_id: string }; Returns: ItemAdminDetalhe | null }
      listar_denuncias_admin: { Args: { p_status?: StatusDenuncia; p_pagina?: number }; Returns: DenunciaAdmin[] }
      moderar_denuncia: {
        Args: { p_id: string; p_procedente: boolean; p_decisao: string; p_remover_item?: boolean }
        Returns: undefined
      }
      listar_usuarios_admin: {
        Args: { p_busca?: string; p_situacao?: SituacaoConta; p_pagina?: number }
        Returns: UsuarioAdmin[]
      }
      alterar_situacao_usuario: {
        Args: { p_id: string; p_situacao: SituacaoConta; p_motivo?: string | null }
        Returns: undefined
      }
      alterar_papel_usuario: { Args: { p_id: string; p_papel: PapelUsuario }; Returns: undefined }
      listar_auditoria: {
        Args: { p_entidade?: string; p_acao?: string; p_pagina?: number }
        Returns: RegistroAuditoriaAdmin[]
      }
      resumo_admin: { Args: Nunca; Returns: ResumoAdmin }
      sugerir_correspondencias: { Args: { p_item: string; p_limite?: number }; Returns: Correspondencia[] }
      indicadores_admin: {
        Args: { p_inicio: string; p_fim: string; p_categoria?: number | null }
        Returns: Indicadores
      }
      obter_configuracoes_admin: { Args: Nunca; Returns: Configuracoes }
      atualizar_configuracoes: {
        Args: {
          p_nome_instituicao: string
          p_dominios_permitidos: string[]
          p_emails_permitidos: string[]
          p_exige_aprovacao_cadastro: boolean
          p_moderar_perdidos: boolean
          p_permitir_registro_encontrado: boolean
          p_local_retirada: string
          p_instrucoes_retirada: string
          p_dias_retencao: number
          p_limite_itens_dia: number
          p_limite_solicitacoes_ativas: number
          p_contato_email: string
          p_contato_telefone: string
          p_horario_atendimento: string
          p_endereco?: string
        }
        Returns: undefined
      }
      aplicar_retencao: { Args: Nunca; Returns: number }
      exportar_meus_dados: { Args: Nunca; Returns: Record<string, unknown> }
      excluir_minha_conta: { Args: { p_confirmacao: string }; Returns: undefined }
      iniciar_conversa: { Args: { p_item: string; p_texto: string }; Returns: string }
      enviar_mensagem_conversa: { Args: { p_id: string; p_texto: string }; Returns: string }
      marcar_conversa_lida: { Args: { p_id: string }; Returns: undefined }
      encerrar_conversa: { Args: { p_id: string }; Returns: undefined }
      denunciar_mensagem: { Args: { p_mensagem: string; p_motivo: string }; Returns: string }
      minhas_conversas: { Args: Nunca; Returns: ConversaResumo[] }
      minha_conversa_do_item: { Args: { p_item: string }; Returns: string | null }
      conversa_disponivel: { Args: { p_item: string }; Returns: boolean }
      obter_conversa: { Args: { p_id: string }; Returns: ConversaDetalhe | null }
      listar_conversas_admin: {
        Args: { p_somente_denunciadas?: boolean; p_pagina?: number; p_por_pagina?: number }
        Returns: ConversaAdmin[]
      }
      ocultar_mensagem: { Args: { p_mensagem: string; p_motivo: string }; Returns: undefined }
      dispensar_denuncias_conversa: { Args: { p_id: string }; Returns: number }
      bloquear_conversa: { Args: { p_id: string; p_motivo: string }; Returns: undefined }
      relatorio_itens_admin: {
        Args: { p_inicio: string; p_fim: string; p_categoria?: number | null }
        Returns: LinhaRelatorio[]
      }
    }
    Enums: {
      papel_usuario: PapelUsuario
      situacao_conta: SituacaoConta
      vinculo_escolar: VinculoEscolar
      tipo_item: TipoItem
      status_item: StatusItem
      status_solicitacao: StatusSolicitacao
      motivo_denuncia: MotivoDenuncia
      status_denuncia: StatusDenuncia
      tipo_notificacao: TipoNotificacao
    }
    CompositeTypes: Nunca
  }
}
