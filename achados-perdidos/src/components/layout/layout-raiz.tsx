/**
 * Estrutura comum a todas as páginas: atalho "Pular para o conteúdo", faixa do modo
 * demonstração, cabeçalho, conteúdo (<main>) e rodapé.
 */
import { Outlet, ScrollRestoration } from 'react-router-dom'
import { FaixaDemonstracao } from '@/demo/faixa-demonstracao'
import { modoDemonstracao } from '@/lib/supabase'
import { Cabecalho } from './cabecalho'
import { Rodape } from './rodape'

export function LayoutRaiz() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#conteudo"
        onClick={(e) => {
          // Move o foco sem alterar o endereço (o "#" também é usado pelas rotas no arquivo único).
          e.preventDefault()
          document.getElementById('conteudo')?.focus()
        }}
        className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-4 focus:left-4"
      >
        Pular para o conteúdo
      </a>
      {modoDemonstracao && <FaixaDemonstracao />}
      <Cabecalho />
      <main id="conteudo" tabIndex={-1} className="flex-1 outline-none">
        <Outlet />
      </main>
      <Rodape />
      <ScrollRestoration />
    </div>
  )
}
