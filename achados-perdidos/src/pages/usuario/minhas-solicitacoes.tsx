/**
 * Lista dos pedidos de recuperação enviados pela pessoa logada.
 */
import { Link } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Button } from '@/components/ui/button'
import { IconeCategoria } from '@/features/itens/icone-categoria'
import { useMinhasSolicitacoes } from '@/features/solicitacoes/consultas'
import { SeloSolicitacao } from '@/features/solicitacoes/selo'
import { formatarData } from '@/lib/rotulos'
import { useTituloPagina } from '@/lib/use-titulo'

export function PaginaMinhasSolicitacoes() {
  useTituloPagina('Minhas solicitações')
  const consulta = useMinhasSolicitacoes()
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <CabecalhoPagina titulo="Minhas solicitações" descricao="Pedidos de recuperação que você enviou." />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio
          titulo="Você ainda não pediu a recuperação de nenhum objeto"
          descricao="Encontrou seu objeto na lista de encontrados? Abra o anúncio e clique em “Pedir recuperação”."
          acao={
            <Button asChild>
              <Link to="/objetos?tipo=encontrado">Ver objetos encontrados</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((s) => (
            <li key={s.id} className="relative flex items-center gap-4 p-4 hover:bg-accent/40">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-primary">
                <IconeCategoria nome={s.categoria_icone} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <Link
                  to={`/minhas-solicitacoes/${s.id}`}
                  className="block truncate font-medium after:absolute after:inset-0"
                >
                  {s.item_titulo}
                </Link>
                <p className="text-sm text-muted-foreground">
                  Enviado em {formatarData(s.criado_em)} · atualizado em {formatarData(s.atualizado_em)}
                </p>
              </div>
              <SeloSolicitacao status={s.status} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
