/**
 * Moldura comum às páginas de autenticação (cartão centralizado).
 */
import type { ReactNode } from 'react'
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/card'

export function MolduraAuth({
  titulo,
  descricao,
  children,
  rodape,
}: {
  titulo: string
  descricao?: ReactNode
  children: ReactNode
  rodape?: ReactNode
}) {
  return (
    <div className="mx-auto w-full max-w-md px-4 py-10 sm:py-16">
      <Card>
        <CardHeader>
          <h1 className="text-4xl leading-tight">{titulo}</h1>
          {descricao && <CardDescription>{descricao}</CardDescription>}
        </CardHeader>
        <CardContent>{children}</CardContent>
      </Card>
      {rodape && <div className="mt-6 text-center text-sm text-muted-foreground">{rodape}</div>}
    </div>
  )
}
