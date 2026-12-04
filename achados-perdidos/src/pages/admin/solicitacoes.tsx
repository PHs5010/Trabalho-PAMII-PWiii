/**
 * Administração › Solicitações: lista de pedidos de recuperação (em andamento primeiro).
 */
import { Link, useSearchParams } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Paginacao } from '@/components/common/paginacao'
import { SelectNativo } from '@/components/ui/select-nativo'
import { useSolicitacoesAdmin } from '@/features/admin/consultas'
import { SeloSolicitacao } from '@/features/solicitacoes/selo'
import { STATUS_SOLICITACAO, formatarDataHora } from '@/lib/rotulos'
import { totalDe } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import type { StatusSolicitacao } from '@/types/database'

const POR_PAGINA = 20 // pedidos por página

/** Fila de pedidos de recuperação, filtrável por situação. Clicar num pedido abre a análise. */
export function PaginaAdminSolicitacoes() {
  useTituloPagina('Solicitações — administração')
  const [params, setParams] = useSearchParams()
  const statusParam = params.get('status') ?? ''
  const status = statusParam in STATUS_SOLICITACAO ? (statusParam as StatusSolicitacao) : undefined
  const pagina = Math.max(1, Number(params.get('pagina')) || 1)
  const consulta = useSolicitacoesAdmin({ p_status: status, p_pagina: pagina, p_por_pagina: POR_PAGINA })

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Solicitações de recuperação"
        descricao="Pedidos em andamento aparecem primeiro, do mais antigo para o mais recente."
        acoes={
          <SelectNativo
            aria-label="Filtrar por situação"
            value={status ?? ''}
            onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
          >
            <option value="">Todas as situações</option>
            {Object.entries(STATUS_SOLICITACAO).map(([v, s]) => (
              <option key={v} value={v}>
                {s.rotulo}
              </option>
            ))}
          </SelectNativo>
        }
      />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma solicitação"
          descricao={status ? 'Nenhum pedido com esta situação.' : 'Os pedidos de recuperação aparecerão aqui.'}
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((s) => (
            <li key={s.id} className="relative flex items-center justify-between gap-3 p-4 hover:bg-accent/40">
              <div className="min-w-0">
                <Link
                  to={`/admin/solicitacoes/${s.id}`}
                  className="block truncate font-medium after:absolute after:inset-0"
                >
                  {s.item_titulo}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {s.solicitante_nome} · enviado em {formatarDataHora(s.criado_em)}
                </p>
              </div>
              <SeloSolicitacao status={s.status} />
            </li>
          ))}
        </ul>
      )}
      <Paginacao
        pagina={pagina}
        total={totalDe(consulta.data)}
        porPagina={POR_PAGINA}
        aoMudar={(p) => setParams({ ...(status ? { status } : {}), pagina: String(p) })}
      />
    </div>
  )
}
