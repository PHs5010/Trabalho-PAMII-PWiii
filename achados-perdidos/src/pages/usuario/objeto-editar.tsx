/**
 * Edição de um objeto (autor ou administração). Objetos encontrados voltam para moderação.
 */
import { useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { listarImagens, obterDetalhesPrivados } from '@/features/itens/api'
import { useItem } from '@/features/itens/consultas'
import { FormularioItem } from '@/features/itens/formulario-item'
import { useAuth } from '@/features/auth/contexto'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

export function PaginaObjetoEditar() {
  useTituloPagina('Editar objeto')
  const { id } = useParams()
  const navegar = useNavigate()
  const { ehAdmin } = useAuth()
  const item = useItem(id)
  const podeEditar = Boolean(item.data && (item.data.eh_autor || ehAdmin))
  const privados = useQuery({
    queryKey: ['item-privado', id],
    enabled: podeEditar,
    queryFn: () => obterDetalhesPrivados(id!),
  })
  const imagens = useQuery({ queryKey: ['imagens-item', id], enabled: podeEditar, queryFn: () => listarImagens(id!) })

  if (item.isPending || (podeEditar && (privados.isPending || imagens.isPending))) return <Carregando />
  if (item.isError || privados.isError || imagens.isError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EstadoErro
          aoTentarNovamente={() => {
            item.refetch()
            privados.refetch()
            imagens.refetch()
          }}
        />
      </div>
    )
  }
  if (!item.data || !podeEditar) return <PaginaNaoEncontrada />

  const i = item.data
  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <CabecalhoPagina
        titulo="Editar objeto"
        descricao={
          i.tipo === 'encontrado' && !ehAdmin
            ? 'Após salvar, o anúncio passa por uma nova moderação.'
            : 'Campos com * são obrigatórios.'
        }
      />
      <FormularioItem
        modo="editar"
        itemId={i.id}
        encontradoPermitido
        imagensExistentes={imagens.data ?? []}
        valoresIniciais={{
          tipo: i.tipo,
          titulo: i.titulo,
          descricao: i.descricao_publica,
          categoria_id: String(i.categoria_id),
          local_id: String(i.local_id),
          local_detalhe: i.local_detalhe ?? '',
          data_ocorrencia: i.data_ocorrencia,
          cor: i.cor,
          marca: i.marca ?? '',
          dados_extras: i.dados_extras,
          caracteristicas: privados.data?.caracteristicas_identificacao ?? '',
          informacoes: privados.data?.informacoes_complementares ?? '',
          consentimento: true,
        }}
        aoConcluir={(itemId) => navegar(`/objetos/${itemId}`, { replace: true })}
      />
    </div>
  )
}
