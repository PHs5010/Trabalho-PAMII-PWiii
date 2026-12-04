/**
 * Termos de uso: regras de convivência na plataforma, as conversas protegidas e o papel da secretaria. Os valores
 * (local, horário, prazos e limites) vêm das configurações definidas pela administração.
 */
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { CartaoSecretaria } from '@/features/config/contato-secretaria'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { useTituloPagina } from '@/lib/use-titulo'

function Secao({ numero, titulo, children }: { numero: number; titulo: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`termos-${numero}`} className="scroll-mt-24 space-y-2 border-t pt-5 first:border-t-0">
      <h2 id={`termos-${numero}`} className="text-lg">
        <span className="mr-2 text-muted-foreground tabular-nums">{String(numero).padStart(2, '0')}</span>
        {titulo}
      </h2>
      <div className="space-y-2 leading-relaxed text-muted-foreground [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-foreground">
        {children}
      </div>
    </section>
  )
}

export function PaginaTermos() {
  useTituloPagina('Termos de uso')
  const { data: c } = useConfiguracoes()
  const local = c?.local_retirada ?? 'secretaria'
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <CabecalhoPagina
        titulo="Termos de uso"
        descricao="Regras para usar o Achados e Perdidos da escola. Ao criar uma conta, você concorda com elas."
      />
      <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <Secao numero={1} titulo="Para que serve a plataforma">
            <p>
              Organizar o registro, a busca e a devolução de objetos perdidos e encontrados na escola. Ela não é rede
              social nem classificado: as conversas entre alunos servem só para devolver objetos.
            </p>
          </Secao>

          <Secao numero={2} titulo="Conversas protegidas e o papel da secretaria">
            <ul>
              <li>
                <strong>Quem perdeu e quem encontrou podem conversar pela plataforma</strong>, sem trocar contatos
                pessoais. A conversa fica presa a um objeto: num anúncio de objeto perdido, qualquer aluno pode escrever
                para quem perdeu; num objeto encontrado por outro aluno, a conversa abre depois que a secretaria aprova
                o pedido.
              </li>
              <li>
                Cada participante vê apenas o <strong>primeiro nome</strong> do outro. A plataforma não mostra e-mail,
                telefone, sobrenome nem turma, e{' '}
                <strong>bloqueia mensagens com telefone, e-mail, links ou redes sociais</strong>.
              </li>
              <li>
                A <strong>secretaria pode ler todas as conversas</strong>, remover mensagens e bloquear conversas. Toda
                mensagem pode ser denunciada pelo botão “Denunciar”, e quem denuncia não é identificado para o outro
                lado.
              </li>
              <li>
                <strong>A entrega continua sendo feita na {local}.</strong> Não combine encontros fora da escola, não
                peça nem ofereça dinheiro ou recompensa e não tente conseguir o contato pessoal de ninguém.
              </li>
              <li>
                Dúvidas, entregas e retiradas são tratadas pela {local}, pelos canais oficiais ao lado. Não coloque
                telefone, redes sociais ou outros contatos pessoais nos anúncios: registros com esses dados são
                recusados na moderação.
              </li>
            </ul>
          </Secao>

          <Secao numero={3} titulo="Quem encontrou um objeto">
            <ul>
              <li>
                Entregue o objeto na <strong>{local}</strong> no mesmo dia ou no próximo dia letivo e registre-o na
                plataforma.
              </li>
              <li>Não fique com o objeto para “devolver pessoalmente”: a devolução é sempre feita pela secretaria.</li>
              <li>
                Descreva o objeto sem revelar detalhes que só o dono conhece (marcas de uso, conteúdo, adesivos). Esses
                detalhes vão no campo de características ocultas, visível só para a administração.
              </li>
              <li>
                Documentos, cartões e objetos de valor devem ser entregues imediatamente à secretaria; não publique foto
                desses itens.
              </li>
            </ul>
          </Secao>

          <Secao numero={4} titulo="Quem perdeu um objeto">
            <ul>
              <li>
                Para pedir um objeto, informe características que comprovem que ele é seu. A administração compara com
                os detalhes ocultos e pode pedir mais informações.
              </li>
              <li>
                <strong>Aprovar o pedido não é entregar.</strong> A retirada é presencial, na {local}
                {c?.horario_atendimento ? ` (${c.horario_atendimento.toLowerCase()})` : ''}.{' '}
                {c?.instrucoes_retirada ?? 'Leve um documento de identificação.'}
              </li>
              {c && (
                <li>
                  Cada pessoa pode ter até {c.limite_solicitacoes_ativas} pedidos em andamento e registrar até{' '}
                  {c.limite_itens_dia} objetos em 24 horas.
                </li>
              )}
            </ul>
          </Secao>

          <Secao numero={5} titulo="Prazo de guarda">
            <p>
              Anúncios sem pedidos em andamento são arquivados após{' '}
              <strong>{c ? `${c.dias_retencao} dias` : 'o prazo definido pela escola'}</strong>. Depois disso, o destino
              dos objetos não retirados segue as regras da escola (por exemplo, doação). Itens perecíveis podem ser
              descartados antes.
            </p>
          </Secao>

          <Secao numero={6} titulo="Condutas proibidas">
            <ul>
              <li>Pedir um objeto que não é seu. Pedidos falsos são tratados como fraude pela direção da escola.</li>
              <li>Publicar fotos de pessoas, documentos ou qualquer dado pessoal.</li>
              <li>Usar linguagem ofensiva, fazer brincadeiras ou registrar objetos inexistentes.</li>
              <li>
                Usar as conversas para assédio, cobrança, pedido de contato pessoal ou qualquer assunto que não seja a
                devolução do objeto.
              </li>
            </ul>
            <p>
              Anúncios podem ser denunciados por qualquer usuário. A administração pode recusar ou arquivar registros e
              suspender contas que descumpram estes termos. Todas as ações administrativas ficam registradas.
            </p>
          </Secao>

          <Secao numero={7} titulo="Dados pessoais e alterações">
            <p>
              O tratamento de dados segue a{' '}
              <Link to="/privacidade" className="text-foreground underline underline-offset-4">
                política de privacidade
              </Link>
              . Estes termos podem ser atualizados pela escola; a versão em vigor é sempre a publicada nesta página.
            </p>
          </Secao>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <CartaoSecretaria />
        </aside>
      </div>
    </div>
  )
}
