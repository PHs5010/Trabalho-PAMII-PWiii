/**
 * Página "Como funciona": etapas da recuperação, perguntas frequentes e contato da secretaria.
 */
import { Link } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { CartaoSecretaria } from '@/features/config/contato-secretaria'
import { useTituloPagina } from '@/lib/use-titulo'
import { ListaEtapas } from './conteudo-processo'

const PERGUNTAS = [
  {
    pergunta: 'Encontrei um objeto. O que faço?',
    resposta:
      'Entregue o objeto na secretaria ou ao responsável indicado pela escola e registre-o na plataforma como “encontrado”. O anúncio passa por moderação antes de ser publicado.',
  },
  {
    pergunta: 'Por que alguns detalhes do objeto não aparecem no anúncio?',
    resposta:
      'Características específicas ficam ocultas para que a escola possa confirmar quem é o verdadeiro dono. Ao pedir a recuperação, você informa esses detalhes e a administração compara.',
  },
  {
    pergunta: 'Meu pedido foi aprovado. Já posso considerar o objeto devolvido?',
    resposta:
      'Ainda não. A aprovação significa que você pode retirar o objeto. A devolução só é concluída quando a entrega é confirmada presencialmente pela administração.',
  },
  {
    pergunta: 'Posso falar direto com quem achou (ou perdeu) o objeto?',
    resposta:
      'Sim, pela conversa protegida da plataforma. Em um anúncio de objeto perdido, use “Acho que encontrei”. Em um objeto encontrado por outro aluno, a conversa abre depois que a secretaria aprova o seu pedido. Cada um vê só o primeiro nome do outro, o sistema bloqueia telefones, e-mails, links e redes sociais, a secretaria pode ler as mensagens e qualquer mensagem pode ser denunciada. A entrega continua sendo feita na secretaria.',
  },
  {
    pergunta: 'Alguém pediu dinheiro ou meu contato na conversa. O que faço?',
    resposta:
      'Não responda e use o botão “Denunciar” abaixo da mensagem. A secretaria analisa, pode remover a mensagem e bloquear a conversa. Nunca combine encontros fora da escola: a devolução é sempre feita na secretaria, sem custo.',
  },
  {
    pergunta: 'Como falo com a secretaria?',
    resposta:
      'Pelos canais oficiais mostrados nesta página e no rodapé do site (local, horário, telefone e e-mail). Para acompanhar um pedido, use também a página “Meus pedidos”, onde a administração pode enviar mensagens.',
  },
  {
    pergunta: 'Quem pode ver meus dados?',
    resposta:
      'Seu nome e e-mail não aparecem nos anúncios. Somente a administração da escola tem acesso a eles, para analisar pedidos e organizar as devoluções.',
  },
]

export function PaginaComoFunciona() {
  useTituloPagina('Como funciona')
  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 py-8">
      <CabecalhoPagina
        titulo="Como funciona"
        descricao="O caminho de um objeto desde o registro até a devolução ao dono."
      />
      <ListaEtapas />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <section aria-labelledby="titulo-perguntas" className="space-y-4">
          <h2 id="titulo-perguntas" className="text-2xl">
            Perguntas frequentes
          </h2>
          <div className="divide-y rounded-lg border bg-card">
            {PERGUNTAS.map(({ pergunta, resposta }) => (
              <details key={pergunta} className="group px-5 py-4">
                <summary className="cursor-pointer list-none font-medium marker:hidden">
                  <span className="flex items-center justify-between gap-4">
                    {pergunta}
                    <span
                      aria-hidden="true"
                      className="text-muted-foreground transition-transform group-open:rotate-45"
                    >
                      +
                    </span>
                  </span>
                </summary>
                <p className="mt-3 text-sm text-muted-foreground">{resposta}</p>
              </details>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Leia também os{' '}
            <Link to="/termos" className="text-foreground underline underline-offset-4">
              termos de uso
            </Link>
            , com as regras de entrega, retirada e prazos.
          </p>
        </section>
        <aside className="lg:pt-12">
          <CartaoSecretaria />
        </aside>
      </div>
    </div>
  )
}
