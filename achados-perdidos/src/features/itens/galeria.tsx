/**
 * Galeria de fotos do objeto, com miniaturas acessíveis para trocar a foto exibida.
 */
import { useState } from 'react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { useUrlsImagens } from './consultas'
import { ImagemItem } from './imagem-item'

export function Galeria({ caminhos, titulo, icone }: { caminhos: string[]; titulo: string; icone: string }) {
  const [atual, setAtual] = useState(0)
  const { data: urls, isPending } = useUrlsImagens(caminhos)

  if (caminhos.length === 0) {
    return <ImagemItem caminho={null} alt="" icone={icone} className="aspect-[4/3] w-full rounded-xl border" />
  }
  const selecionada = caminhos[Math.min(atual, caminhos.length - 1)]
  return (
    <div className="space-y-3">
      {isPending ? (
        <Skeleton className="aspect-[4/3] w-full rounded-xl" />
      ) : (
        <img
          src={urls?.[selecionada]}
          alt={`Foto ${atual + 1} de ${caminhos.length}: ${titulo}`}
          className="aspect-[4/3] w-full rounded-xl border bg-muted object-contain"
        />
      )}
      {caminhos.length > 1 && (
        <div className="flex gap-2" role="group" aria-label="Escolher foto">
          {caminhos.map((c, i) => (
            <button
              key={c}
              type="button"
              onClick={() => setAtual(i)}
              aria-label={`Ver foto ${i + 1}`}
              aria-pressed={i === atual}
              className={cn(
                'size-16 cursor-pointer overflow-hidden rounded-md border-2',
                i === atual ? 'border-primary' : 'border-transparent opacity-70 hover:opacity-100',
              )}
            >
              {urls?.[c] ? (
                <img src={urls[c]} alt="" className="size-full object-cover" />
              ) : (
                <Skeleton className="size-full" />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
