/**
 * Página 404 e tela de erro inesperado das rotas (sem expor detalhes técnicos).
 */
import { Link, isRouteErrorResponse, useRouteError } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { EstadoErro } from '@/components/common/estados'

export function PaginaNaoEncontrada() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center gap-4 px-4 py-20 text-center">
      <p className="text-sm font-semibold text-primary">Erro 404</p>
      <h1 className="text-5xl">Página não encontrada</h1>
      <p className="text-muted-foreground">O endereço pode ter sido digitado errado ou a página não existe mais.</p>
      <Button asChild>
        <Link to="/">Voltar ao início</Link>
      </Button>
    </div>
  )
}

/** Exibido quando ocorre um erro inesperado ao renderizar uma rota (sem detalhes técnicos). */
export function ErroRota() {
  const erro = useRouteError()
  if (isRouteErrorResponse(erro) && erro.status === 404) return <PaginaNaoEncontrada />
  if (import.meta.env.DEV) console.error(erro)
  return (
    <div className="mx-auto max-w-xl px-4 py-20">
      <EstadoErro
        titulo="Algo deu errado"
        descricao="Ocorreu um erro inesperado. Recarregue a página ou volte mais tarde."
        aoTentarNovamente={() => window.location.reload()}
      />
    </div>
  )
}
