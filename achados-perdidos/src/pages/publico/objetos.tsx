/**
 * Busca de objetos com filtros, ordenação e paginação; os filtros ficam na URL.
 */
import { useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Paginacao } from '@/components/common/paginacao'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { SelectNativo } from '@/components/ui/select-nativo'
import { GradeItens } from '@/features/itens/card-item'
import { useBuscaItens } from '@/features/itens/consultas'
import { BarraBusca, PainelFiltros } from '@/features/itens/filtros-busca'
import { escreverFiltros, lerFiltros, paraArgsBusca, POR_PAGINA, type Filtros } from '@/features/itens/filtros'
import { useTituloPagina } from '@/lib/use-titulo'

/** Cartões cinzas mostrados enquanto a busca carrega. */
function EsqueletoGrade() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,14rem),1fr))] gap-4" aria-hidden="true">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border bg-card">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-2 p-4">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  )
}

/**
 * Busca pública de objetos. Os filtros ficam no endereço da página (lerFiltros/escreverFiltros), e a
 * busca em si é feita pelo banco (`buscar_itens`), tolerante a acentos e erros de digitação.
 */
export function PaginaObjetos() {
  const [params, setParams] = useSearchParams()
  const filtros = lerFiltros(params)
  const consulta = useBuscaItens(paraArgsBusca(filtros))
  const topo = useRef<HTMLDivElement>(null)

  const alterar = (novos: Partial<Filtros>) => setParams(escreverFiltros({ ...filtros, ...novos }))
  /** Troca de página e volta ao topo da lista. */
  const mudarPagina = (pagina: number) => {
    alterar({ pagina })
    topo.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  // Total anunciado para leitores de tela quando a busca muda.
  const total = consulta.data?.total ?? 0
  const anuncio = consulta.isFetching
    ? 'Buscando…'
    : `${total} ${total === 1 ? 'objeto encontrado' : 'objetos encontrados'}`
  useTituloPagina('Objetos')

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-10" ref={topo}>
      <CabecalhoPagina
        titulo="Objetos"
        descricao="Procure entre os objetos perdidos e encontrados na escola."
        acoes={
          <Button asChild>
            <Link to="/objetos/novo">
              <Plus /> Registrar objeto
            </Link>
          </Button>
        }
      />
      <BarraBusca filtros={filtros} aoAlterar={alterar} />
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside aria-label="Filtros">
          <PainelFiltros filtros={filtros} aoAlterar={alterar} />
        </aside>
        <section aria-labelledby="titulo-resultados" className="min-w-0 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="titulo-resultados" className="font-sans text-sm text-muted-foreground" aria-live="polite">
              {consulta.isPending ? 'Carregando…' : anuncio}
            </h2>
            <div className="flex items-center gap-2">
              <label htmlFor="ordem" className="text-sm text-muted-foreground">
                Ordenar por
              </label>
              <SelectNativo
                id="ordem"
                className="h-9 w-auto"
                value={filtros.ordem}
                onChange={(e) => alterar({ ordem: e.target.value as Filtros['ordem'], pagina: 1 })}
              >
                <option value="recentes">Mais recentes</option>
                <option value="antigos">Mais antigos</option>
                {filtros.q && <option value="relevancia">Relevância</option>}
              </SelectNativo>
            </div>
          </div>

          {consulta.isPending ? (
            <EsqueletoGrade />
          ) : consulta.isError ? (
            <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
          ) : consulta.data.itens.length === 0 ? (
            <EstadoVazio
              titulo="Nenhum objeto encontrado"
              descricao={
                filtros.q || params.size > 0
                  ? 'Tente outras palavras ou remova alguns filtros.'
                  : 'Ainda não há objetos publicados.'
              }
              acao={
                <Button asChild variant="outline">
                  <Link to="/objetos/novo">Registrar um objeto</Link>
                </Button>
              }
            />
          ) : (
            <div className={consulta.isPlaceholderData ? 'opacity-60 transition-opacity' : undefined}>
              <GradeItens itens={consulta.data.itens} />
            </div>
          )}
          <Paginacao pagina={filtros.pagina} total={total} porPagina={POR_PAGINA} aoMudar={mudarPagina} />
        </section>
      </div>
    </div>
  )
}
