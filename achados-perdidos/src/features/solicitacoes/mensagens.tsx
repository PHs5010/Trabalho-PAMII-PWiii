/**
 * Conversa entre solicitante e administração dentro de um pedido.
 */
import { formatarDataHora } from '@/lib/rotulos'
import { cn } from '@/lib/utils'
import type { SolicitacaoDetalhe } from '@/types/database'

type Props = { mensagens: SolicitacaoDetalhe['mensagens']; perspectiva: 'solicitante' | 'admin' }

export function Mensagens({ mensagens, perspectiva }: Props) {
  if (mensagens.length === 0) return <p className="text-sm text-muted-foreground">Nenhuma mensagem até agora.</p>
  return (
    <ol className="space-y-3">
      {mensagens.map((m) => {
        const minha = perspectiva === 'admin' ? m.do_admin : !m.do_admin
        return (
          <li
            key={m.id}
            className={cn(
              'max-w-[85%] rounded-lg px-3 py-2 text-sm',
              minha ? 'ml-auto bg-primary text-primary-foreground' : 'bg-muted',
            )}
          >
            <p className="text-xs font-medium opacity-80">
              {m.do_admin ? 'Administração' : perspectiva === 'admin' ? 'Solicitante' : 'Você'}
            </p>
            <p className="whitespace-pre-line">{m.mensagem}</p>
            <p className="mt-1 text-[11px] opacity-70">{formatarDataHora(m.criado_em)}</p>
          </li>
        )
      })}
    </ol>
  )
}
