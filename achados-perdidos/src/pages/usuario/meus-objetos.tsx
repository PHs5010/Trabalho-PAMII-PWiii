/**
 * Objetos registrados pela pessoa logada, com situação e ações permitidas.
 */
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/contexto'
import { AcoesAutor } from '@/features/itens/acoes-autor'
import { listarMeusItens } from '@/features/itens/api'
import { useCategorias } from '@/features/itens/consultas'
import { SeloStatus, SeloTipo } from '@/features/itens/selos'
import { formatarData } from '@/lib/rotulos'
import { useTituloPagina } from '@/lib/use-titulo'

export function PaginaMeusObjetos() {
  useTituloPagina('Meus objetos')
  const { perfil } = useAuth()
  const { data: categorias } = useCategorias()
  const consulta = useQuery({
    queryKey: ['meus-itens', perfil?.id],
    enabled: Boolean(perfil),
    queryFn: () => listarMeusItens(perfil!.id),
  })
  const nomeCategoria = (id: number) => categorias?.find((c) => c.id === id)?.nome ?? ''

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-10">
      <CabecalhoPagina
        titulo="Meus objetos"
        descricao="Objetos que você registrou como perdidos ou encontrados."
        acoes={
          <Button asChild>
            <Link to="/objetos/novo">
              <Plus /> Registrar objeto
            </Link>
          </Button>
        }
      />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio
          titulo="Você ainda não registrou objetos"
          descricao="Quando registrar um objeto perdido ou encontrado, ele aparecerá aqui."
          acao={
            <Button asChild>
              <Link to="/objetos/novo">Registrar objeto</Link>
            </Button>
          }
        />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((item) => (
            <li key={item.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <SeloTipo tipo={item.tipo} />
                  <SeloStatus status={item.status} />
                </div>
                <Link
                  to={`/objetos/${item.id}`}
                  className="block truncate font-medium text-primary underline-offset-4 hover:underline"
                >
                  {item.titulo}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {nomeCategoria(item.categoria_id)} · registrado em {formatarData(item.criado_em)}
                </p>
                {item.status === 'rejeitado' && item.motivo_status && (
                  <p className="text-sm text-destructive">Motivo: {item.motivo_status}</p>
                )}
              </div>
              <AcoesAutor id={item.id} tipo={item.tipo} status={item.status} compacto />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
