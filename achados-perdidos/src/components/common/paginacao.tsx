/**
 * Paginação "Anterior / Próxima" com indicação da página atual; some quando há uma única página.
 */
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

type Props = { pagina: number; total: number; porPagina: number; aoMudar: (pagina: number) => void }

export function Paginacao({ pagina, total, porPagina, aoMudar }: Props) {
  const paginas = Math.max(1, Math.ceil(total / porPagina))
  if (paginas <= 1) return null
  return (
    <nav aria-label="Paginação" className="flex items-center justify-center gap-3">
      <Button variant="outline" onClick={() => aoMudar(pagina - 1)} disabled={pagina <= 1}>
        <ChevronLeft /> Anterior
      </Button>
      <span className="text-sm text-muted-foreground" aria-current="page">
        Página {pagina} de {paginas}
      </span>
      <Button variant="outline" onClick={() => aoMudar(pagina + 1)} disabled={pagina >= paginas}>
        Próxima <ChevronRight />
      </Button>
    </nav>
  )
}
