/**
 * Barra de busca e painel de filtros da listagem. Os filtros ficam na URL (podem ser compartilhados).
 */
import { useEffect, useState, type FormEvent } from 'react'
import { Search, SlidersHorizontal, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { CORES } from '@/lib/constantes'
import { hojeISO } from '@/lib/rotulos'
import { cn } from '@/lib/utils'
import { useCategorias, useLocais } from './consultas'
import { contarFiltrosAtivos, FILTROS_VAZIOS, type Filtros } from './filtros'

/** Os filtros atuais e a função que os altera (a página guarda os filtros no endereço). */
type Props = { filtros: Filtros; aoAlterar: (novos: Partial<Filtros>) => void }

/** Campo de texto da busca. Só aplica ao enviar, para não buscar a cada letra digitada. */
export function BarraBusca({ filtros, aoAlterar }: Props) {
  const [texto, setTexto] = useState(filtros.q)
  useEffect(() => setTexto(filtros.q), [filtros.q]) // acompanha se o filtro mudar por fora (ex.: botão Voltar)
  const enviar = (e: FormEvent) => {
    e.preventDefault()
    aoAlterar({ q: texto.trim(), pagina: 1 })
  }
  return (
    <form role="search" onSubmit={enviar} className="flex gap-2">
      <label htmlFor="busca-texto" className="sr-only">
        Buscar objetos
      </label>
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          id="busca-texto"
          type="search"
          value={texto}
          maxLength={100}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Ex.: garrafa azul, estojo, chave…"
          className="pl-9"
        />
      </div>
      <Button type="submit">Buscar</Button>
    </form>
  )
}

/**
 * Filtros de categoria, cor, local, período, tipo e situação. No celular ficam escondidos atrás de um
 * botão que mostra quantos filtros estão ativos.
 */
export function PainelFiltros({ filtros, aoAlterar }: Props) {
  const [aberto, setAberto] = useState(false)
  const { data: categorias } = useCategorias()
  const { data: locais } = useLocais()
  const ativos = contarFiltrosAtivos(filtros)
  // Cria a função que trata a mudança de um campo específico.
  const mudar = (campo: keyof Filtros) => (e: { target: { value: string } }) =>
    aoAlterar({ [campo]: e.target.value, pagina: 1 })

  return (
    <div className="space-y-3">
      <Button
        variant="outline"
        className="w-full lg:hidden"
        aria-expanded={aberto}
        aria-controls="painel-filtros"
        onClick={() => setAberto((a) => !a)}
      >
        <SlidersHorizontal /> Filtros {ativos > 0 && `(${ativos})`}
      </Button>
      <div
        id="painel-filtros"
        className={cn('grid gap-4 rounded-2xl border bg-card p-4 shadow-cartao lg:grid', aberto ? 'grid' : 'hidden')}
      >
        <Campo id="filtro-tipo" rotulo="Tipo">
          {(p) => (
            <SelectNativo {...p} value={filtros.tipo} onChange={mudar('tipo')}>
              <option value="">Todos</option>
              <option value="encontrado">Encontrados</option>
              <option value="perdido">Perdidos</option>
            </SelectNativo>
          )}
        </Campo>
        <Campo id="filtro-categoria" rotulo="Categoria">
          {(p) => (
            <SelectNativo {...p} value={filtros.categoria} onChange={mudar('categoria')}>
              <option value="">Todas</option>
              {categorias?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </SelectNativo>
          )}
        </Campo>
        <Campo id="filtro-cor" rotulo="Cor">
          {(p) => (
            <SelectNativo {...p} value={filtros.cor} onChange={mudar('cor')}>
              <option value="">Todas</option>
              {CORES.map((c) => (
                <option key={c.valor} value={c.valor}>
                  {c.rotulo}
                </option>
              ))}
            </SelectNativo>
          )}
        </Campo>
        <Campo id="filtro-local" rotulo="Local">
          {(p) => (
            <SelectNativo {...p} value={filtros.local} onChange={mudar('local')}>
              <option value="">Todos</option>
              {locais?.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.nome}
                </option>
              ))}
            </SelectNativo>
          )}
        </Campo>
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">Período</legend>
          <div className="grid grid-cols-2 gap-2">
            <div className="grid gap-1">
              <label htmlFor="filtro-de" className="text-xs text-muted-foreground">
                De
              </label>
              <Input
                id="filtro-de"
                type="date"
                max={filtros.ate || hojeISO()}
                value={filtros.de}
                onChange={mudar('de')}
              />
            </div>
            <div className="grid gap-1">
              <label htmlFor="filtro-ate" className="text-xs text-muted-foreground">
                Até
              </label>
              <Input
                id="filtro-ate"
                type="date"
                min={filtros.de || undefined}
                max={hojeISO()}
                value={filtros.ate}
                onChange={mudar('ate')}
              />
            </div>
          </div>
        </fieldset>
        <Campo id="filtro-status" rotulo="Situação">
          {(p) => (
            <SelectNativo {...p} value={filtros.status} onChange={mudar('status')}>
              <option value="">Todas</option>
              <option value="publicado">Disponível</option>
              <option value="em_devolucao">Em devolução</option>
            </SelectNativo>
          )}
        </Campo>
        {ativos > 0 && (
          <Button variant="ghost" onClick={() => aoAlterar({ ...FILTROS_VAZIOS, q: filtros.q, ordem: filtros.ordem })}>
            <X /> Limpar filtros
          </Button>
        )}
      </div>
    </div>
  )
}
