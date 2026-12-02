/**
 * Estados padrão de interface: vazio, erro (com "Tentar novamente") e carregando.
 * Todos são anunciados a leitores de tela.
 */
import type { ReactNode } from 'react'
import { CircleAlert, Inbox, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type EstadoProps = { titulo: string; descricao?: ReactNode; acao?: ReactNode; className?: string }

export function EstadoVazio({ titulo, descricao, acao, className }: EstadoProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-xl border border-dashed bg-card px-6 py-12 text-center',
        className,
      )}
    >
      <Inbox className="size-10 text-muted-foreground" aria-hidden="true" />
      <h2 className="text-2xl">{titulo}</h2>
      {descricao && <p className="max-w-md text-sm text-muted-foreground">{descricao}</p>}
      {acao}
    </div>
  )
}

export function EstadoErro({
  titulo = 'Não foi possível carregar as informações',
  descricao = 'Verifique sua conexão e tente novamente.',
  aoTentarNovamente,
  className,
}: Partial<EstadoProps> & { aoTentarNovamente?: () => void }) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center gap-3 rounded-xl border border-destructive/30 bg-destructive/5 px-6 py-12 text-center',
        className,
      )}
    >
      <CircleAlert className="size-10 text-destructive" aria-hidden="true" />
      <h2 className="text-2xl">{titulo}</h2>
      <p className="max-w-md text-sm text-muted-foreground">{descricao}</p>
      {aoTentarNovamente && (
        <Button variant="outline" onClick={aoTentarNovamente}>
          Tentar novamente
        </Button>
      )}
    </div>
  )
}

export function Carregando({ rotulo = 'Carregando…', className }: { rotulo?: string; className?: string }) {
  return (
    <div role="status" className={cn('flex items-center justify-center gap-2 py-12 text-muted-foreground', className)}>
      <LoaderCircle className="size-5 animate-spin" aria-hidden="true" />
      <span>{rotulo}</span>
    </div>
  )
}
