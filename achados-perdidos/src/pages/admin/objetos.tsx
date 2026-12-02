/**
 * Administração › Objetos: todos os registros, inclusive encerrados, com busca, filtros e paginação.
 */
import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Search } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Paginacao } from '@/components/common/paginacao'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { useItensAdmin } from '@/features/admin/consultas'
import { SeloStatus, SeloTipo } from '@/features/itens/selos'
import { STATUS_ITEM, formatarData } from '@/lib/rotulos'
import { totalDe } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import type { StatusItem, TipoItem } from '@/types/database'

const POR_PAGINA = 20

export function PaginaAdminObjetos() {
  useTituloPagina('Objetos — administração')
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') ?? '') as StatusItem | ''
  const tipo = (params.get('tipo') ?? '') as TipoItem | ''
  const q = params.get('q') ?? ''
  const pagina = Math.max(1, Number(params.get('pagina')) || 1)
  const [texto, setTexto] = useState(q)
  const consulta = useItensAdmin({
    p_texto: q || undefined,
    p_status: status in STATUS_ITEM ? (status as StatusItem) : undefined,
    p_tipo: tipo === 'perdido' || tipo === 'encontrado' ? tipo : undefined,
    p_pagina: pagina,
    p_por_pagina: POR_PAGINA,
  })
  const alterar = (mudancas: Record<string, string>) => {
    const novos = new URLSearchParams(params)
    for (const [k, v] of Object.entries(mudancas)) {
      if (v) novos.set(k, v)
      else novos.delete(k)
    }
    if (!('pagina' in mudancas)) novos.delete('pagina')
    setParams(novos)
  }
  const buscar = (e: FormEvent) => {
    e.preventDefault()
    alterar({ q: texto.trim() })
  }

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Objetos"
        descricao="Todos os registros, inclusive encerrados (o histórico é preservado)."
      />
      <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
        <form role="search" onSubmit={buscar} className="flex gap-2">
          <label htmlFor="busca-admin" className="sr-only">
            Buscar objetos
          </label>
          <Input
            id="busca-admin"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Buscar por título ou descrição"
          />
          <Button type="submit" aria-label="Buscar">
            <Search />
          </Button>
        </form>
        <SelectNativo
          aria-label="Filtrar por situação"
          value={status}
          onChange={(e) => alterar({ status: e.target.value })}
        >
          <option value="">Todas as situações</option>
          {Object.entries(STATUS_ITEM).map(([v, s]) => (
            <option key={v} value={v}>
              {s.rotulo}
            </option>
          ))}
        </SelectNativo>
        <SelectNativo aria-label="Filtrar por tipo" value={tipo} onChange={(e) => alterar({ tipo: e.target.value })}>
          <option value="">Perdidos e encontrados</option>
          <option value="perdido">Perdidos</option>
          <option value="encontrado">Encontrados</option>
        </SelectNativo>
      </div>
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio titulo="Nenhum objeto encontrado" descricao="Ajuste a busca ou os filtros." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((i) => (
            <li
              key={i.id}
              className="relative flex flex-col gap-2 p-4 hover:bg-accent/40 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <SeloTipo tipo={i.tipo} />
                  <SeloStatus status={i.status} />
                </div>
                <Link to={`/admin/objetos/${i.id}`} className="block truncate font-medium after:absolute after:inset-0">
                  {i.titulo}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {i.categoria_nome} · {i.local_nome} · {i.autor_nome} · {formatarData(i.criado_em)}
                </p>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {Number(i.solicitacoes_ativas) > 0 && <Badge variant="info">{i.solicitacoes_ativas} pedido(s)</Badge>}
                {Number(i.denuncias_abertas) > 0 && (
                  <Badge variant="destructive">{i.denuncias_abertas} denúncia(s)</Badge>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Paginacao
        pagina={pagina}
        total={totalDe(consulta.data)}
        porPagina={POR_PAGINA}
        aoMudar={(p) => alterar({ pagina: String(p) })}
      />
    </div>
  )
}
