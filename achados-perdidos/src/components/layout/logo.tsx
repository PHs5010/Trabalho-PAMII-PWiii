/**
 * Marca da plataforma: o símbolo (lupa encontrando a etiqueta de um objeto), o nome do sistema e,
 * embaixo, o nome da escola (vem das configurações; a administração pode alterar).
 * O mesmo desenho está em public/favicon.svg e nos ícones do aplicativo (public/icones).
 */
import { useId } from 'react'
import { Link } from 'react-router-dom'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { cn } from '@/lib/utils'

/** Só o símbolo, em qualquer tamanho (é um desenho vetorial). Decorativo: o texto ao lado dá o nome. */
export function SimboloLogo({ className }: { className?: string }) {
  // Cada símbolo na página precisa de um id próprio para o degradê.
  const degrade = `degrade-logo-${useId()}`
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={degrade} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f46e5" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill={`url(#${degrade})`} />
      {/* Lente da lupa */}
      <circle cx="27" cy="27" r="14.5" fill="none" stroke="#fff" strokeWidth="5" />
      {/* Cabo da lupa */}
      <path d="M38 38 49 49" stroke="#fbbf24" strokeWidth="7" strokeLinecap="round" />
      {/* Etiqueta do objeto, encontrada dentro da lente */}
      <path
        d="M19 26 24.5 20.5H32.5V28.5L27 34Z"
        fill="#fbbf24"
        stroke="#fbbf24"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <circle cx="27.5" cy="24" r="1.9" fill="#4f46e5" />
    </svg>
  )
}

/** Símbolo + nome, com link para a página inicial (usado no topo e no rodapé). */
export function Logo({ className }: { className?: string }) {
  const { data: config } = useConfiguracoes()
  const escola = config?.nome_instituicao && config.nome_instituicao !== 'Escola' ? config.nome_instituicao : null
  return (
    <Link to="/" className={cn('inline-flex min-w-0 items-center gap-2.5 rounded-md', className)}>
      <SimboloLogo className="size-9 shrink-0 drop-shadow-sm" />
      <span className="flex min-w-0 flex-col">
        <span className="text-base leading-tight font-bold tracking-tight text-foreground">Achados &amp; Perdidos</span>
        {escola && <span className="truncate text-xs leading-tight text-muted-foreground">{escola}</span>}
      </span>
      <span className="sr-only"> — página inicial</span>
    </Link>
  )
}
