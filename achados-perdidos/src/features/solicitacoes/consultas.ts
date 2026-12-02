/**
 * Consultas dos pedidos de recuperação e do histórico de um objeto ou pedido.
 */
import { useQuery } from '@tanstack/react-query'
import { chamarRpc } from '@/lib/rpc'

export function useMinhasSolicitacoes() {
  return useQuery({ queryKey: ['solicitacoes', 'minhas'], queryFn: () => chamarRpc('minhas_solicitacoes') })
}

export function useSolicitacao(id: string | undefined) {
  return useQuery({
    queryKey: ['solicitacoes', 'detalhe', id],
    enabled: Boolean(id),
    queryFn: () => chamarRpc('obter_solicitacao', { p_id: id! }),
  })
}

export function useHistorico(entidade: 'item' | 'solicitacao', id: string | undefined, habilitado = true) {
  return useQuery({
    queryKey: ['historico', entidade, id],
    enabled: Boolean(id) && habilitado,
    queryFn: () => chamarRpc('historico_entidade', { p_entidade: entidade, p_id: id! }),
  })
}
