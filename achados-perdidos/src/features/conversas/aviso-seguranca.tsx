/**
 * Lembrete exibido em toda conversa: o que fica protegido e onde acontece a entrega.
 */
import { ShieldCheck } from 'lucide-react'
import { cn } from '@/lib/utils'

export function AvisoSeguranca({ className }: { className?: string }) {
  return (
    <div className={cn('flex gap-3 rounded-lg border bg-marca-fundo/60 p-3 text-sm', className)}>
      <ShieldCheck className="mt-0.5 size-5 shrink-0 text-marca" aria-hidden="true" />
      <p>
        <strong>Conversa protegida.</strong> Ninguém vê seu e-mail, telefone ou sobrenome, e a secretaria pode ler as
        mensagens. Não combine encontros fora da escola: a entrega é sempre feita na secretaria.
      </p>
    </div>
  )
}
