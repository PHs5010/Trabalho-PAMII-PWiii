/**
 * Marca da plataforma: nome em serifa com um ponto verde (o único acento do design).
 */
import { Link } from 'react-router-dom'
import { cn } from '@/lib/utils'

export function Logo({ className }: { className?: string }) {
  return (
    <Link to="/" className={cn('inline-flex items-baseline gap-1.5 rounded-md', className)}>
      <span className="text-lg leading-none font-bold tracking-tight text-foreground">Achados &amp; Perdidos</span>
      <span className="size-1.5 translate-y-[-0.1rem] rounded-full bg-verde" aria-hidden="true" />
      <span className="sr-only"> Digital — página inicial</span>
    </Link>
  )
}
