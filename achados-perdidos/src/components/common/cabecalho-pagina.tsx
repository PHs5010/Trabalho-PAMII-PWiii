/**
 * Cabeçalho padrão das páginas internas: título (único h1), descrição e ações.
 */
import type { ReactNode } from 'react'

type Props = { titulo: string; descricao?: ReactNode; acoes?: ReactNode }

export function CabecalhoPagina({ titulo, descricao, acoes }: Props) {
  return (
    <div className="flex flex-col gap-4 border-b pb-5 sm:flex-row sm:items-end sm:justify-between">
      <div className="space-y-1.5">
        <h1 className="text-3xl leading-tight sm:text-4xl">{titulo}</h1>
        {descricao && <p className="max-w-2xl text-muted-foreground">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap gap-2">{acoes}</div>}
    </div>
  )
}
