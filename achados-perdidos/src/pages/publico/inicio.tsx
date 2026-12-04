/**
 * Página inicial: busca em destaque, atalhos para registrar, indicadores reais,
 * contato da secretaria, objetos encontrados recentemente, categorias e o passo a passo da recuperação.
 */
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { useState, type FormEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowRight, Search } from 'lucide-react'
import { EstadoErro } from '@/components/common/estados'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { GradeItens } from '@/features/itens/card-item'
import { CartaoSecretaria } from '@/features/config/contato-secretaria'
import { useBuscaItens, useEstatisticas } from '@/features/itens/consultas'
import { IconeCategoria } from '@/features/itens/icone-categoria'
import { useTituloPagina } from '@/lib/use-titulo'
import { ListaEtapas } from './conteudo-processo'

/** Abaixo deste número de registros, os indicadores não são exibidos (números pouco representativos). */
const MINIMO_PARA_INDICADORES = 5

/** Título de seção com linha inferior e link opcional à direita. */
/** Título de uma seção da página inicial, com link opcional ("ver todos"). */
function TituloSecao({ id, titulo, link }: { id: string; titulo: string; link?: ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-4 border-b pb-3">
      <h2 id={id} className="text-2xl sm:text-3xl">
        {titulo}
      </h2>
      {link}
    </div>
  )
}

function LinkSecao({ para, children }: { para: string; children: ReactNode }) {
  return (
    <Link
      to={para}
      className="inline-flex shrink-0 items-center gap-1 text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
    >
      {children} <ArrowRight className="size-3.5" aria-hidden="true" />
    </Link>
  )
}

/** Campo de busca grande do topo: leva para a lista de objetos já filtrada pelo texto. */
function BuscaDestaque() {
  const [texto, setTexto] = useState('')
  const navegar = useNavigate()

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    const q = texto.trim()
    navegar(q ? `/objetos?q=${encodeURIComponent(q)}` : '/objetos')
  }

  return (
    <form role="search" onSubmit={enviar} className="flex w-full max-w-xl gap-2">
      <label htmlFor="busca-inicio" className="sr-only">
        O que você está procurando?
      </label>
      <div className="relative flex-1">
        <Search
          className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-500"
          aria-hidden="true"
        />
        <Input
          id="busca-inicio"
          type="search"
          value={texto}
          maxLength={100}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="O que você está procurando?"
          className="h-11 border-white/30 bg-white pl-10 text-slate-900 placeholder:text-slate-500"
        />
      </div>
      <Button type="submit" size="lg" variant="claro">
        Buscar
      </Button>
    </form>
  )
}

/** Números reais da plataforma (objetos registrados, devolvidos...), vindos de `estatisticas_publicas`. */
function Indicadores() {
  const { data, isPending, isError } = useEstatisticas()
  if (isError) return null
  if (isPending) return <Skeleton className="h-24 w-full" />
  if (data.total_registros < MINIMO_PARA_INDICADORES) {
    return (
      <p className="rounded-lg border px-5 py-4 text-sm text-muted-foreground">
        Os indicadores da plataforma aparecerão aqui quando houver registros suficientes.
      </p>
    )
  }

  const itens = [
    { valor: data.encontrados_disponiveis, rotulo: 'objetos encontrados aguardando o dono' },
    { valor: data.perdidos_ativos, rotulo: 'objetos perdidos sendo procurados' },
    { valor: data.devolvidos, rotulo: 'objetos já devolvidos' },
  ]
  return (
    <dl className="grid grid-cols-3 divide-x overflow-hidden rounded-lg border">
      {itens.map((i) => (
        <div key={i.rotulo} className="flex flex-col-reverse justify-end gap-1 px-3 py-4 sm:px-5 sm:py-5">
          <dt className="text-xs text-muted-foreground sm:text-sm">{i.rotulo}</dt>
          <dd className="text-2xl leading-none font-bold tabular-nums sm:text-4xl">
            {i.valor.toLocaleString('pt-BR')}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Atalhos por categoria, com a quantidade de objetos disponíveis em cada uma. */
function Categorias() {
  const { data, isPending } = useEstatisticas()
  return (
    <section aria-labelledby="titulo-categorias" className="space-y-1">
      <TituloSecao id="titulo-categorias" titulo="Categorias" />
      {isPending ? (
        <Skeleton className="h-32 w-full" />
      ) : (
        <ul className="grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
          {data?.por_categoria.map((c) => (
            <li key={c.id} className="border-b">
              <Link
                to={`/objetos?categoria=${c.id}`}
                className="group flex items-center gap-3 py-3 text-sm transition-colors hover:text-foreground"
              >
                <IconeCategoria
                  nome={c.icone}
                  className="size-4 text-muted-foreground transition-colors group-hover:text-marca"
                />
                <span className="flex-1 underline-offset-4 group-hover:underline">{c.nome}</span>
                <span className="text-muted-foreground tabular-nums">
                  {c.total} {c.total === 1 ? 'objeto' : 'objetos'}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Os 4 objetos encontrados mais recentes. */
function UltimosEncontrados() {
  const consulta = useBuscaItens({ p_tipo: 'encontrado', p_status: 'publicado', p_por_pagina: 4, p_pagina: 1 })
  return (
    <section aria-labelledby="titulo-ultimos" className="space-y-5">
      <TituloSecao
        id="titulo-ultimos"
        titulo="Encontrados recentemente"
        link={<LinkSecao para="/objetos?tipo=encontrado">Ver todos</LinkSecao>}
      />
      {consulta.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.itens.length === 0 ? (
        <p className="text-sm text-muted-foreground">Nenhum objeto encontrado está aguardando o dono no momento.</p>
      ) : (
        <GradeItens itens={consulta.data.itens} />
      )}
    </section>
  )
}

/** Página inicial: junta as seções acima. */
export function PaginaInicio() {
  useTituloPagina()
  const { data: config } = useConfiguracoes()
  const escola = config?.nome_instituicao && config.nome_instituicao !== 'Escola' ? config.nome_instituicao : null
  return (
    <>
      <section className="hero-gradiente">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 py-12 sm:py-16 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div>
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-sm text-white backdrop-blur">
              <span className="size-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
              {escola ? `Achados e Perdidos · ${escola}` : 'Achados e Perdidos da escola'}
            </p>
            <h1 className="max-w-3xl text-4xl leading-[1.05] text-white sm:text-6xl">
              Perdeu ou encontrou algo{' '}
              <span className="bg-gradient-to-r from-sky-200 via-indigo-100 to-fuchsia-200 bg-clip-text text-transparent">
                na escola
              </span>
              ?
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-indigo-100">
              Registre objetos, pesquise com filtros e acompanhe a devolução com segurança e privacidade. Tudo em um só
              lugar.
            </p>
            <div className="mt-6 space-y-4">
              <BuscaDestaque />
              <div className="flex flex-wrap items-center gap-3">
                <Button asChild variant="claro">
                  <Link to="/objetos/novo?tipo=perdido">Perdi um objeto</Link>
                </Button>
                <Button asChild variant="contorno-claro">
                  <Link to="/objetos/novo?tipo=encontrado">Encontrei um objeto</Link>
                </Button>
                <Button asChild variant="link" className="text-indigo-100 hover:text-white">
                  <Link to="/objetos">
                    Ver todos os objetos <ArrowRight />
                  </Link>
                </Button>
              </div>
            </div>
          </div>
          <CartaoSecretaria className="bg-card text-card-foreground shadow-2xl shadow-indigo-950/40" />
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-12 px-4 py-10">
        <Indicadores />
        <UltimosEncontrados />
        <Categorias />
        <section aria-labelledby="titulo-etapas" className="space-y-5">
          <TituloSecao
            id="titulo-etapas"
            titulo="Como recuperar um objeto"
            link={<LinkSecao para="/como-funciona">Saiba mais</LinkSecao>}
          />
          <ListaEtapas />
        </section>
      </div>
    </>
  )
}
