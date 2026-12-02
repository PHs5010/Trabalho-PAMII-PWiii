/**
 * Rodapé institucional: identificação, canais oficiais da secretaria e links de informação.
 */
import { Link } from 'react-router-dom'
import { ContatoSecretaria } from '@/features/config/contato-secretaria'
import { Logo } from './logo'

const LINKS = [
  { para: '/como-funciona', rotulo: 'Como funciona' },
  { para: '/termos', rotulo: 'Termos de uso' },
  { para: '/privacidade', rotulo: 'Política de privacidade' },
]

function TituloColuna({ children }: { children: string }) {
  return <h2 className="mb-3 text-xs font-semibold tracking-[0.12em] text-rodape-muted uppercase">{children}</h2>
}

export function Rodape() {
  return (
    <footer className="mt-12 border-t bg-rodape text-rodape-foreground">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,0.8fr)]">
        <div className="space-y-3">
          <Logo />
          <p className="max-w-sm text-sm leading-relaxed text-rodape-muted">
            Plataforma escolar para registrar, buscar e devolver objetos perdidos. Projeto de TCC com o tema “Como
            ajudar a escola usando a tecnologia”.
          </p>
        </div>
        <section aria-labelledby="rodape-secretaria">
          <div id="rodape-secretaria">
            <TituloColuna>Secretaria</TituloColuna>
          </div>
          <ContatoSecretaria />
        </section>
        <nav aria-labelledby="rodape-informacoes">
          <div id="rodape-informacoes">
            <TituloColuna>Informações</TituloColuna>
          </div>
          <ul className="grid gap-2 text-sm">
            {LINKS.map((l) => (
              <li key={l.para}>
                <Link to={l.para} className="underline-offset-4 hover:underline">
                  {l.rotulo}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      <div className="border-t">
        <p className="mx-auto max-w-6xl px-4 py-4 text-xs text-rodape-muted">
          Nunca publique documentos, fotos de pessoas ou dados pessoais nos anúncios. Dúvidas? Fale com a secretaria.
        </p>
      </div>
    </footer>
  )
}
