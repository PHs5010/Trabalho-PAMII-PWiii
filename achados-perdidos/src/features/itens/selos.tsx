/**
 * Selos de tipo (Perdido/Encontrado) e de situação do objeto.
 */
import { Badge } from '@/components/ui/badge'
import { STATUS_ITEM, TIPO_ITEM } from '@/lib/rotulos'
import type { StatusItem, TipoItem } from '@/types/database'

export function SeloTipo({ tipo }: { tipo: TipoItem }) {
  const t = TIPO_ITEM[tipo]
  return <Badge variant={t.variante}>{t.rotulo}</Badge>
}

export function SeloStatus({ status }: { status: StatusItem }) {
  const s = STATUS_ITEM[status]
  return (
    <Badge variant={s.variante} title={s.descricao}>
      {s.rotulo}
    </Badge>
  )
}
