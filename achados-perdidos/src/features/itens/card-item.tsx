/**
 * Card de objeto (foto, tipo, título e dados principais) e a grade responsiva de cards.
 * O card inteiro é clicável: o link do título cobre a área com `after:inset-0`.
 */
import { Link } from 'react-router-dom'
import { formatarData, rotuloCor } from '@/lib/rotulos'
import type { ItemResumo } from '@/types/database'
import { ImagemItem } from './imagem-item'
import { SeloStatus, SeloTipo } from './selos'

type Props = { item: Omit<ItemResumo, 'total'> }

export function CardItem({ item }: Props) {
  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-xl border bg-card transition-[border-color,box-shadow,transform] duration-200 focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ring hover:-translate-y-0.5 hover:border-marca/50 hover:shadow-lg hover:shadow-indigo-500/10 motion-reduce:hover:translate-y-0">
      <div className="overflow-hidden border-b bg-superficie">
        <ImagemItem
          caminho={item.imagem_capa}
          alt={`Foto: ${item.titulo}`}
          icone={item.categoria_icone}
          className="aspect-[4/3] w-full transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:group-hover:scale-100"
        />
      </div>
      <div className="flex flex-1 flex-col gap-1.5 p-3 sm:p-4">
        <div className="flex flex-wrap gap-1.5">
          <SeloTipo tipo={item.tipo} />
          {item.status !== 'publicado' && <SeloStatus status={item.status} />}
        </div>
        <h3 className="line-clamp-2 text-sm leading-snug font-semibold sm:text-base">
          <Link
            to={`/objetos/${item.id}`}
            className="underline-offset-4 outline-none group-hover:underline after:absolute after:inset-0"
          >
            {item.titulo}
          </Link>
        </h3>
        <p className="text-xs text-muted-foreground sm:text-sm">
          {item.categoria_nome} · {rotuloCor(item.cor)}
        </p>
        <dl className="mt-auto flex flex-wrap gap-x-2 pt-1 text-xs text-muted-foreground sm:text-sm">
          <div className="flex min-w-0 gap-1">
            <dt className="sr-only">Local</dt>
            <dd className="truncate">{item.local_nome}</dd>
          </div>
          <span aria-hidden="true">·</span>
          <div className="flex gap-1">
            <dt className="sr-only">Data</dt>
            <dd className="tabular-nums">{formatarData(item.data_ocorrencia)}</dd>
          </div>
        </dl>
      </div>
    </article>
  )
}

/** Grade responsiva de cards: duas colunas no celular; no computador, as colunas se ajustam à largura. */
export function GradeItens({ itens }: { itens: Omit<ItemResumo, 'total'>[] }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] sm:gap-4">
      {itens.map((item) => (
        <li key={item.id}>
          <CardItem item={item} />
        </li>
      ))}
    </ul>
  )
}
