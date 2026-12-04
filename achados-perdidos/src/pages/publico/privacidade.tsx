/**
 * Política de privacidade (LGPD), escrita para estudantes e responsáveis.
 */
import type { ReactNode } from 'react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { useTituloPagina } from '@/lib/use-titulo'

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="text-2xl">{titulo}</h2>
      <div className="space-y-2 text-muted-foreground [&_li]:ml-5 [&_li]:list-disc">{children}</div>
    </section>
  )
}

export function PaginaPrivacidade() {
  useTituloPagina('Política de privacidade')
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <CabecalhoPagina
        titulo="Política de privacidade"
        descricao="Como a plataforma trata dados pessoais, de acordo com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018)."
      />
      <Secao titulo="Finalidade">
        <p>
          Os dados são usados exclusivamente para organizar o registro, a busca e a devolução de objetos perdidos no
          ambiente escolar.
        </p>
      </Secao>
      <Secao titulo="Dados coletados">
        <ul>
          <li>
            Conta: nome, e-mail institucional, vínculo com a escola (aluno ou funcionário) e, opcionalmente, a turma.
          </li>
          <li>Objetos: descrição, categoria, cor, local, data aproximada e fotos do objeto.</li>
          <li>Pedidos de recuperação: justificativa e características informadas para comprovar a posse.</li>
          <li>
            Conversas entre alunos: as mensagens trocadas sobre um objeto. Telefones, e-mails, links e redes sociais são
            bloqueados.
          </li>
        </ul>
        <p>Não coletamos CPF, telefone, endereço, data de nascimento ou foto de perfil.</p>
      </Secao>
      <Secao titulo="Quem tem acesso">
        <ul>
          <li>O público vê apenas as informações gerais dos objetos, sem nome ou contato de quem os registrou.</li>
          <li>Características de identificação de objetos encontrados ficam ocultas e servem para conferir a posse.</li>
          <li>Somente a administração da escola vê os dados de contas, pedidos e devoluções.</li>
          <li>Quem faz uma denúncia não é identificado para outros usuários.</li>
          <li>
            Nas conversas, cada participante vê só o primeiro nome do outro. A secretaria pode ler as conversas para
            proteger os alunos e analisar denúncias.
          </li>
        </ul>
      </Secao>
      <Secao titulo="Estudantes menores de idade">
        <p>
          A plataforma adota privacidade por padrão e coleta o mínimo de dados necessário. Não publique fotos de
          pessoas, documentos ou qualquer informação pessoal nos anúncios. As fotos enviadas têm os metadados (como a
          localização do celular) removidos.
        </p>
      </Secao>
      <Secao titulo="Retenção e exclusão">
        <p>
          Objetos não reclamados são arquivados após o prazo definido pela escola. O histórico das devoluções é mantido
          pelo tempo necessário para auditoria. Em “Meu perfil” você pode corrigir seus dados, baixar uma cópia de tudo
          o que está associado à sua conta e excluir a conta. Na exclusão, seu nome, e-mail e turma são apagados, o
          texto das suas mensagens em conversas é apagado e os registros históricos ficam anônimos.
        </p>
      </Secao>
      <Secao titulo="Segurança e incidentes">
        <p>
          O acesso aos dados é controlado no banco de dados por regras de permissão. Em caso de incidente de segurança,
          a administração da escola avaliará o ocorrido, comunicará as pessoas afetadas e, quando exigido, a Autoridade
          Nacional de Proteção de Dados (ANPD).
        </p>
      </Secao>
      <Secao titulo="Contato">
        <p>Dúvidas ou pedidos sobre seus dados devem ser feitos à secretaria ou à direção da escola.</p>
      </Secao>
    </div>
  )
}
