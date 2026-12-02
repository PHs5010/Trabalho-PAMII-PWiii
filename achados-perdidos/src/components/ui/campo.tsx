/**
 * Campo de formulário acessível: liga rótulo, ajuda e mensagem de erro ao controle por id/aria.
 */
import type { ReactNode } from 'react'
import { Label } from './label'
import { cn } from '@/lib/utils'

export type PropsControle = {
  id: string
  'aria-invalid': boolean
  'aria-describedby'?: string
  'aria-required'?: boolean
}

type CampoProps = {
  id: string
  rotulo: ReactNode
  erro?: string
  descricao?: ReactNode
  obrigatorio?: boolean
  className?: string
  children: (props: PropsControle) => ReactNode
}

/** Rótulo + controle + ajuda + erro, ligados por id/aria para leitores de tela. */
export function Campo({ id, rotulo, erro, descricao, obrigatorio, className, children }: CampoProps) {
  const idDescricao = descricao ? `${id}-descricao` : undefined
  const idErro = erro ? `${id}-erro` : undefined
  const descritores = [idDescricao, idErro].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('grid gap-2', className)}>
      <Label htmlFor={id}>
        {rotulo}
        {obrigatorio && (
          <span className="text-destructive" aria-hidden="true">
            *
          </span>
        )}
      </Label>
      {children({
        id,
        'aria-invalid': Boolean(erro),
        'aria-describedby': descritores,
        'aria-required': obrigatorio || undefined,
      })}
      {descricao && (
        <p id={idDescricao} className="text-xs text-muted-foreground">
          {descricao}
        </p>
      )}
      {erro && (
        <p id={idErro} className="text-sm font-medium text-destructive">
          {erro}
        </p>
      )}
    </div>
  )
}
