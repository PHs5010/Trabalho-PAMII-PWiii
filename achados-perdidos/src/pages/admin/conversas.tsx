/**
 * Administração › Conversas: a secretaria acompanha as conversas entre alunos,
 * com as que têm denúncias abertas no topo.
 */
import { Link, useSearchParams } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Paginacao } from '@/components/common/paginacao'
import { Badge } from '@/components/ui/badge'
import { SelectNativo } from '@/components/ui/select-nativo'
import { ROTULO_SITUACAO } from '@/features/conversas/rotulos'
import { useConversasAdmin } from '@/features/conversas/consultas'
import { formatarDataHora } from '@/lib/rotulos'
import { totalDe } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'

/** Lista de todas as conversas entre alunos, com filtro para ver só as que têm denúncia. */
export function PaginaAdminConversas() {
  useTituloPagina('Conversas')
  const [params, setParams] = useSearchParams()
  const denunciadas = params.get('filtro') === 'denunciadas'
  const pagina = Math.max(1, Number(params.get('pagina')) || 1)
  const consulta = useConversasAdmin(denunciadas, pagina)

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Conversas"
        descricao="Conversas entre quem perdeu e quem encontrou. A secretaria pode ler todas, ocultar mensagens e bloquear conversas."
        acoes={
          <SelectNativo
            aria-label="Filtrar conversas"
            value={denunciadas ? 'denunciadas' : ''}
            onChange={(e) => setParams(e.target.value ? { filtro: e.target.value } : {})}
          >
            <option value="">Todas</option>
            <option value="denunciadas">Com denúncia aberta</option>
          </SelectNativo>
        }
      />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio
          titulo={denunciadas ? 'Nenhuma denúncia aberta' : 'Nenhuma conversa'}
          descricao="As conversas entre alunos aparecem aqui."
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((c) => (
            <li key={c.id} className="relative flex flex-col gap-2 p-4 hover:bg-accent/40 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1 space-y-1">
                <Link
                  to={`/admin/conversas/${c.id}`}
                  className="block truncate font-medium text-marca underline-offset-4 after:absolute after:inset-0 hover:underline"
                >
                  {c.item_titulo}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {c.autor_nome} (anúncio) e {c.interessado_nome} · {c.total_mensagens}{' '}
                  {c.total_mensagens === 1 ? 'mensagem' : 'mensagens'}
                </p>
                <p className="text-xs text-muted-foreground">Última atividade: {formatarDataHora(c.atualizado_em)}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {c.denuncias_abertas > 0 && (
                  <Badge variant="destructive">
                    {c.denuncias_abertas} {c.denuncias_abertas === 1 ? 'denúncia aberta' : 'denúncias abertas'}
                  </Badge>
                )}
                <Badge variant={c.situacao === 'aberta' ? 'info' : 'outline'}>{ROTULO_SITUACAO[c.situacao]}</Badge>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Paginacao
        pagina={pagina}
        total={totalDe(consulta.data)}
        porPagina={20}
        aoMudar={(p) => setParams({ ...(denunciadas ? { filtro: 'denunciadas' } : {}), pagina: String(p) })}
      />
    </div>
  )
}
