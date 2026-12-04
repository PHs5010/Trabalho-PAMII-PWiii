/**
 * Central de notificações: abrir avisos e marcar como lidas.
 */
import { useNavigate } from 'react-router-dom'
import { Check, CheckCheck } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Button } from '@/components/ui/button'
import { useMarcarLidas, useNotificacoes } from '@/features/notificacoes/consultas'
import { formatarDataHora } from '@/lib/rotulos'
import { useTituloPagina } from '@/lib/use-titulo'
import { cn } from '@/lib/utils'

/** Todas as notificações da pessoa. Clicar numa notificação marca como lida e abre a página relacionada. */
export function PaginaNotificacoes() {
  useTituloPagina('Notificações')
  const navegar = useNavigate()
  const consulta = useNotificacoes()
  const marcar = useMarcarLidas()
  const naoLidas = consulta.data?.filter((n) => !n.lida_em) ?? []

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <CabecalhoPagina
        titulo="Notificações"
        descricao="Atualizações sobre seus registros e pedidos."
        acoes={
          naoLidas.length > 0 && (
            <Button variant="outline" onClick={() => marcar.mutate(undefined)} disabled={marcar.isPending}>
              <CheckCheck /> Marcar todas como lidas
            </Button>
          )
        }
      />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma notificação"
          descricao="Quando houver novidades sobre seus objetos ou pedidos, elas aparecerão aqui."
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((n) => {
            const abrir = () => {
              if (!n.lida_em) marcar.mutate([n.id])
              if (n.link) navegar(n.link)
            }
            return (
              <li key={n.id} className={cn('flex gap-3 p-4', !n.lida_em && 'bg-accent/40')}>
                <span
                  className={cn('mt-2 size-2 shrink-0 rounded-full', n.lida_em ? 'bg-transparent' : 'bg-primary')}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="font-medium">
                    {!n.lida_em && <span className="sr-only">Não lida: </span>}
                    {n.titulo}
                  </p>
                  <p className="text-sm text-muted-foreground">{n.mensagem}</p>
                  <p className="text-xs text-muted-foreground">{formatarDataHora(n.criado_em)}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-1">
                  {n.link ? (
                    <Button size="sm" variant="outline" onClick={abrir}>
                      Abrir
                    </Button>
                  ) : (
                    !n.lida_em && (
                      <Button size="sm" variant="ghost" onClick={() => marcar.mutate([n.id])}>
                        <Check /> Marcar como lida
                      </Button>
                    )
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
