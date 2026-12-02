/**
 * Administração › Moderação: fila de objetos aguardando aprovação.
 */
import { Link } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { AcoesModeracao } from '@/features/admin/acoes-moderacao'
import { useItensAdmin } from '@/features/admin/consultas'
import { SeloTipo } from '@/features/itens/selos'
import { formatarDataHora } from '@/lib/rotulos'
import { useTituloPagina } from '@/lib/use-titulo'

export function PaginaAdminModeracao() {
  useTituloPagina('Moderação')
  const consulta = useItensAdmin({ p_status: 'em_moderacao', p_por_pagina: 50 })
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Moderação"
        descricao="Confira cada registro antes da publicação: sem dados pessoais, sem fotos de pessoas ou documentos."
      />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio titulo="Nenhum objeto aguardando moderação" descricao="Novos registros aparecerão aqui." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((i) => (
            <li key={i.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <SeloTipo tipo={i.tipo} />
                <Link
                  to={`/admin/objetos/${i.id}`}
                  className="block font-medium text-primary underline-offset-4 hover:underline"
                >
                  {i.titulo}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {i.categoria_nome} · {i.local_nome} · por {i.autor_nome} em {formatarDataHora(i.criado_em)}
                </p>
              </div>
              <AcoesModeracao itemId={i.id} titulo={i.titulo} compacto />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
