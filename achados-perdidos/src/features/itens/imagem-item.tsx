/**
 * Imagem de um objeto vinda do armazenamento privado (URL temporária). Sem foto, mostra
 * o ícone da categoria sobre um fundo neutro.
 */
import { ImageOff } from 'lucide-react'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { useUrlsImagens } from './consultas'
import { IconeCategoria } from './icone-categoria'

type Props = { caminho: string | null; alt: string; icone?: string; className?: string }

/** Exibe uma imagem do bucket privado por URL assinada; sem imagem, mostra o ícone da categoria. */
export function ImagemItem({ caminho, alt, icone = 'package', className }: Props) {
  const { data: urls, isPending, isError } = useUrlsImagens(caminho ? [caminho] : [])
  const url = caminho ? urls?.[caminho] : undefined

  if (!caminho) {
    return (
      <div className={cn('grid place-items-center bg-superficie text-muted-foreground/70', className)}>
        <IconeCategoria nome={icone} className="size-8 stroke-[1.25]" />
      </div>
    )
  }
  if (isPending) return <Skeleton className={cn('rounded-none', className)} />
  if (isError || !url) {
    return (
      <div className={cn('grid place-items-center bg-muted text-muted-foreground', className)}>
        <ImageOff className="size-8" aria-label="Imagem indisponível" />
      </div>
    )
  }
  return <img src={url} alt={alt} loading="lazy" decoding="async" className={cn('object-cover', className)} />
}
