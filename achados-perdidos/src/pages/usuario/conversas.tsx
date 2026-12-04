/**
 * Conversas protegidas da pessoa logada (como quem perdeu ou como quem encontrou).
 */
import { Link } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { AvisoSeguranca } from '@/features/conversas/aviso-seguranca'
import { ROTULO_SITUACAO } from '@/features/conversas/rotulos'
import { useMinhasConversas } from '@/features/conversas/consultas'
import { IconeCategoria } from '@/features/itens/icone-categoria'
import { formatarDataHora } from '@/lib/rotulos'
import { useTituloPagina } from '@/lib/use-titulo'

export function PaginaConversas() {
  useTituloPagina('Conversas')
  const consulta = useMinhasConversas()
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <CabecalhoPagina
        titulo="Conversas"
        descricao="Mensagens entre quem perdeu e quem encontrou um objeto, sem trocar contatos pessoais."
      />
      <AvisoSeguranca />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio
          titulo="Nenhuma conversa ainda"
          descricao="Viu um objeto que alguém perdeu? Abra o anúncio e use “Acho que encontrei”. Quando a secretaria aprova seu pedido, você também pode falar com quem encontrou."
          acao={
            <Button asChild>
              <Link to="/objetos?tipo=perdido">Ver objetos perdidos</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((c) => (
            <li key={c.id} className="relative flex items-center gap-4 p-4 hover:bg-accent/40">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-marca">
                <IconeCategoria nome={c.categoria_icone} className="size-5" />
              </span>
              <div className="min-w-0 flex-1">
                <Link to={`/conversas/${c.id}`} className="block truncate font-medium after:absolute after:inset-0">
                  {c.item_titulo}
                </Link>
                <p className="truncate text-sm text-muted-foreground">
                  {c.meu_papel === 'autor' ? `${c.outro_nome} respondeu ao seu anúncio` : `Com ${c.outro_nome}`}
                  {c.ultima_mensagem ? ` · ${c.ultima_mensagem}` : ''}
                </p>
                <p className="text-xs text-muted-foreground">{formatarDataHora(c.ultima_em)}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {c.nao_lidas > 0 && (
                  <Badge>
                    {c.nao_lidas} {c.nao_lidas === 1 ? 'nova' : 'novas'}
                  </Badge>
                )}
                {c.situacao !== 'aberta' && <Badge variant="outline">{ROTULO_SITUACAO[c.situacao]}</Badge>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
