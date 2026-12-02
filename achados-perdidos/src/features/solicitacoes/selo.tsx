/**
 * Selo da situação de um pedido de recuperação.
 */
import { Badge } from '@/components/ui/badge'
import { STATUS_SOLICITACAO } from '@/lib/rotulos'
import type { StatusSolicitacao } from '@/types/database'

export function SeloSolicitacao({ status }: { status: StatusSolicitacao }) {
  const s = STATUS_SOLICITACAO[status]
  return (
    <Badge variant={s.variante} title={s.descricao}>
      {s.rotulo}
    </Badge>
  )
}
