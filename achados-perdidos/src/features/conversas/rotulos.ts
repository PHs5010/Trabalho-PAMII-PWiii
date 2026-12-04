/**
 * Rótulos das situações de uma conversa.
 */
import type { ConversaDetalhe } from '@/types/database'

export const ROTULO_SITUACAO: Record<ConversaDetalhe['situacao'], string> = {
  aberta: 'Aberta',
  encerrada: 'Encerrada',
  bloqueada: 'Bloqueada pela secretaria',
}
