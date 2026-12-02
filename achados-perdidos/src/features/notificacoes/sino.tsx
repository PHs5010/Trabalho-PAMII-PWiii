/**
 * Sino do cabeçalho com a quantidade de notificações não lidas (também anunciada a leitores de tela).
 */
import { Link } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useNotificacoes } from './consultas'

export function SinoNotificacoes() {
  const { data } = useNotificacoes()
  const naoLidas = data?.filter((n) => !n.lida_em).length ?? 0
  const rotulo = naoLidas > 0 ? `Notificações: ${naoLidas} não lida${naoLidas > 1 ? 's' : ''}` : 'Notificações'
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link to="/notificacoes" aria-label={rotulo}>
        <Bell className="size-5" />
        {naoLidas > 0 && (
          <span
            aria-hidden="true"
            className="absolute top-1 right-1 grid min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] leading-5 font-semibold text-destructive-foreground"
          >
            {naoLidas > 9 ? '9+' : naoLidas}
          </span>
        )}
      </Link>
    </Button>
  )
}
