/**
 * Estrutura da área administrativa: menu lateral (abas roláveis no celular) com contadores de pendências.
 */
import { NavLink, Outlet } from 'react-router-dom'
import {
  ChartColumn,
  ClipboardCheck,
  Flag,
  Gauge,
  History,
  Inbox,
  MessagesSquare,
  Package,
  QrCode,
  Settings,
  Users,
} from 'lucide-react'
import { useResumoAdmin } from '@/features/admin/consultas'
import { cn } from '@/lib/utils'
import type { ResumoAdmin } from '@/types/database'

/** Itens do menu lateral. `contador` mostra quantas pendências há (ex.: objetos aguardando moderação). */
const ITENS: { para: string; rotulo: string; icone: typeof Gauge; contador?: (r: ResumoAdmin) => number }[] = [
  { para: '/admin', rotulo: 'Visão geral', icone: Gauge },
  { para: '/admin/indicadores', rotulo: 'Indicadores', icone: ChartColumn },
  { para: '/admin/moderacao', rotulo: 'Moderação', icone: ClipboardCheck, contador: (r) => r.itens_em_moderacao },
  { para: '/admin/solicitacoes', rotulo: 'Solicitações', icone: Inbox, contador: (r) => r.solicitacoes_pendentes },
  { para: '/admin/objetos', rotulo: 'Objetos', icone: Package },
  { para: '/admin/denuncias', rotulo: 'Denúncias', icone: Flag, contador: (r) => r.denuncias_abertas },
  { para: '/admin/conversas', rotulo: 'Conversas', icone: MessagesSquare },
  { para: '/admin/usuarios', rotulo: 'Usuários', icone: Users, contador: (r) => r.contas_pendentes },
  { para: '/admin/impressao', rotulo: 'Cartaz e etiquetas', icone: QrCode },
  { para: '/admin/configuracoes', rotulo: 'Configurações', icone: Settings },
  { para: '/admin/auditoria', rotulo: 'Auditoria', icone: History },
]

/** Estrutura das páginas da administração: menu à esquerda (no celular, no topo) e a página à direita. */
export function LayoutAdmin() {
  const { data: resumo } = useResumoAdmin()
  return (
    <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-8 lg:grid-cols-[220px_minmax(0,1fr)]">
      <nav
        aria-label="Administração"
        className="relative -mx-4 overflow-x-auto px-4 lg:mx-0 lg:overflow-visible lg:px-0"
      >
        <p className="mb-2 hidden text-xs font-semibold tracking-wide text-muted-foreground uppercase lg:block">
          Administração
        </p>
        <ul className="flex gap-1 lg:flex-col">
          {ITENS.map(({ para, rotulo, icone: Icone, contador }) => {
            const n = resumo && contador ? contador(resumo) : 0
            return (
              <li key={para} className="shrink-0">
                <NavLink
                  to={para}
                  end={para === '/admin'}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors hover:bg-accent',
                      isActive ? 'bg-accent text-marca' : 'text-muted-foreground',
                    )
                  }
                >
                  <Icone className="size-4" aria-hidden="true" />
                  {rotulo}
                  {n > 0 && (
                    <span className="ml-auto rounded-full bg-destructive px-1.5 text-xs font-semibold text-destructive-foreground">
                      {n}
                      <span className="sr-only"> pendente{n > 1 ? 's' : ''}</span>
                    </span>
                  )}
                </NavLink>
              </li>
            )
          })}
        </ul>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  )
}
