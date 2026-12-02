/**
 * Linha do tempo das mudanças de situação de um objeto ou pedido (tabela historico_status).
 */
import { formatarDataHora, rotuloStatus } from '@/lib/rotulos'
import type { EventoHistorico } from '@/types/database'

export function LinhaDoTempo({ entidade, eventos }: { entidade: 'item' | 'solicitacao'; eventos: EventoHistorico[] }) {
  if (eventos.length === 0) return <p className="text-sm text-muted-foreground">Nenhum registro no histórico.</p>
  return (
    <ol className="relative space-y-4 border-l pl-5">
      {eventos.map((e, i) => (
        <li key={i} className="relative">
          <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-primary" aria-hidden="true" />
          <p className="text-sm font-medium">
            {e.status_anterior
              ? `${rotuloStatus(entidade, e.status_anterior)} → ${rotuloStatus(entidade, e.status_novo)}`
              : `Registrado como “${rotuloStatus(entidade, e.status_novo)}”`}
          </p>
          <p className="text-xs text-muted-foreground">
            {formatarDataHora(e.criado_em)}
            {e.ator_nome && ` · por ${e.ator_nome}`}
          </p>
          {e.motivo && <p className="mt-1 text-sm text-foreground/80">{e.motivo}</p>}
        </li>
      ))}
    </ol>
  )
}
