/**
 * Hook para ações administrativas: mostra o resultado, atualiza as consultas afetadas e
 * relança o erro para que diálogos possam continuar abertos.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { mensagemErro } from '@/lib/erros'

/**
 * Ação administrativa: mostra o resultado e atualiza todas as consultas afetadas.
 * O erro é relançado para que diálogos possam permanecer abertos.
 */
export function useAcaoAdmin<A>(executar: (args: A) => Promise<unknown>, sucesso: string) {
  const queryClient = useQueryClient()
  const mutacao = useMutation({
    mutationFn: executar,
    onSuccess: () => {
      toast.success(sucesso)
      for (const chave of ['admin', 'item', 'publico', 'solicitacoes', 'historico', 'notificacoes', 'conversas']) {
        queryClient.invalidateQueries({ queryKey: [chave] })
      }
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })
  return { ...mutacao, executar: (args: A) => mutacao.mutateAsync(args) }
}
