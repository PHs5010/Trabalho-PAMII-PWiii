/**
 * Textos exibidos para cada valor do banco (tipos, situações, motivos, papéis) e formatação de datas
 * no fuso de São Paulo.
 */
import type {
  MotivoDenuncia,
  PapelUsuario,
  SituacaoConta,
  StatusDenuncia,
  StatusItem,
  StatusSolicitacao,
  TipoItem,
  VinculoEscolar,
} from '@/types/database'
import { CORES } from './constantes'

type VarianteBadge = 'default' | 'secondary' | 'outline' | 'sucesso' | 'alerta' | 'info' | 'perdido' | 'destructive'

export const TIPO_ITEM: Record<TipoItem, { rotulo: string; variante: VarianteBadge }> = {
  perdido: { rotulo: 'Perdido', variante: 'perdido' },
  encontrado: { rotulo: 'Encontrado', variante: 'sucesso' },
}

export const STATUS_ITEM: Record<StatusItem, { rotulo: string; variante: VarianteBadge; descricao: string }> = {
  em_moderacao: { rotulo: 'Em moderação', variante: 'secondary', descricao: 'Aguardando análise da administração.' },
  publicado: { rotulo: 'Disponível', variante: 'sucesso', descricao: 'Visível para toda a comunidade escolar.' },
  rejeitado: {
    rotulo: 'Rejeitado',
    variante: 'destructive',
    descricao: 'Não foi aprovado. Corrija e envie novamente.',
  },
  em_devolucao: {
    rotulo: 'Em devolução',
    variante: 'info',
    descricao: 'Um pedido foi aprovado; aguardando a retirada.',
  },
  devolvido: { rotulo: 'Devolvido', variante: 'sucesso', descricao: 'Entregue ao dono.' },
  resolvido: { rotulo: 'Recuperado', variante: 'sucesso', descricao: 'O dono informou que recuperou o objeto.' },
  arquivado: { rotulo: 'Arquivado', variante: 'outline', descricao: 'Encerrado após o prazo de retenção.' },
  removido: { rotulo: 'Excluído', variante: 'outline', descricao: 'Registro excluído.' },
}

export const VINCULO: Record<VinculoEscolar, string> = { aluno: 'Aluno(a)', funcionario: 'Funcionário(a)' }

export function rotuloCor(valor: string) {
  return CORES.find((c) => c.valor === valor)?.rotulo ?? valor
}

export function formatarData(iso: string | null | undefined) {
  if (!iso) return '—'
  // Datas sem hora (AAAA-MM-DD) são tratadas como data local, sem fuso.
  const [ano, mes, dia] = iso.slice(0, 10).split('-')
  return `${dia}/${mes}/${ano}`
}

/** Nome do mês (1 = janeiro … 12 = dezembro), por extenso ou abreviado, como nos gráficos e relatórios. */
const NOMES_MESES = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]
export function nomeMes(mes: number, abreviado = false) {
  const nome = NOMES_MESES[mes - 1]
  return abreviado ? nome.slice(0, 3) : nome
}

export function hojeISO() {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

export const STATUS_SOLICITACAO: Record<
  StatusSolicitacao,
  { rotulo: string; variante: VarianteBadge; descricao: string }
> = {
  pendente: { rotulo: 'Pendente', variante: 'secondary', descricao: 'Aguardando a administração iniciar a análise.' },
  em_analise: { rotulo: 'Em análise', variante: 'info', descricao: 'A administração está conferindo as informações.' },
  aguardando_informacoes: {
    rotulo: 'Aguardando informações',
    variante: 'alerta',
    descricao: 'A administração pediu mais detalhes. Responda abaixo.',
  },
  aprovada: {
    rotulo: 'Aprovada',
    variante: 'sucesso',
    descricao: 'Propriedade confirmada. Retire o objeto no local indicado.',
  },
  rejeitada: { rotulo: 'Rejeitada', variante: 'destructive', descricao: 'O pedido não foi aprovado.' },
  cancelada: { rotulo: 'Cancelada', variante: 'outline', descricao: 'O pedido foi cancelado.' },
}

export const MOTIVO_DENUNCIA: Record<MotivoDenuncia, string> = {
  anuncio_falso: 'Anúncio falso',
  duplicado: 'Publicação duplicada',
  imagem_inadequada: 'Imagem inadequada',
  informacao_incorreta: 'Informação incorreta',
  apropriacao_suspeita: 'Tentativa suspeita de apropriação',
  outro: 'Outro problema',
}

export const STATUS_DENUNCIA: Record<StatusDenuncia, { rotulo: string; variante: VarianteBadge }> = {
  aberta: { rotulo: 'Aberta', variante: 'alerta' },
  em_analise: { rotulo: 'Em análise', variante: 'info' },
  procedente: { rotulo: 'Procedente', variante: 'destructive' },
  improcedente: { rotulo: 'Improcedente', variante: 'outline' },
}

export const PAPEL: Record<PapelUsuario, string> = { usuario: 'Usuário', admin: 'Administração' }

export const SITUACAO_CONTA: Record<SituacaoConta, { rotulo: string; variante: VarianteBadge }> = {
  pendente: { rotulo: 'Pendente', variante: 'alerta' },
  ativo: { rotulo: 'Ativa', variante: 'sucesso' },
  desativado: { rotulo: 'Desativada', variante: 'destructive' },
}

/** Rótulo de um status de objeto ou solicitação (usado no histórico). */
export function rotuloStatus(entidade: 'item' | 'solicitacao', status: string) {
  const tabela: Record<string, { rotulo: string }> = entidade === 'item' ? STATUS_ITEM : STATUS_SOLICITACAO
  return tabela[status]?.rotulo ?? status
}

export function formatarDataHora(iso: string | null | undefined) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
