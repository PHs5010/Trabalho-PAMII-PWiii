/**
 * Marca da plataforma: selo em degradê índigo → violeta com "AP", o nome do sistema e, embaixo,
 * o nome da escola (vem das configurações; a administração pode alterar).
 */
import { Link } from 'react-router-dom'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { cn } from '@/lib/utils'

export function Logo({ className }: { className?: string }) {
  const { data: config } = useConfiguracoes()
  const escola = config?.nome_instituicao && config.nome_instituicao !== 'Escola' ? config.nome_instituicao : null
  return (
    <Link to="/" className={cn('inline-flex min-w-0 items-center gap-2.5 rounded-md', className)}>
      <span
        className="gradiente-marca grid size-9 shrink-0 place-items-center rounded-md text-sm font-bold tracking-tight text-white shadow-sm"
        aria-hidden="true"
      >
        AP
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-base leading-tight font-bold tracking-tight text-foreground">Achados &amp; Perdidos</span>
        {escola && <span className="truncate text-xs leading-tight text-muted-foreground">{escola}</span>}
      </span>
      <span className="sr-only"> — página inicial</span>
    </Link>
  )
}
