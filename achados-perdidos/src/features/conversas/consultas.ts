/**
 * Consultas das conversas protegidas entre alunos (migração 1300).
 * As listas se atualizam sozinhas a cada 15 segundos enquanto a página está aberta.
 */
import { useQuery } from '@tanstack/react-query'
import { chamarRpc } from '@/lib/rpc'

const ATUALIZAR_A_CADA = 15_000

export function useMinhasConversas(habilitado = true) {
  return useQuery({
    queryKey: ['conversas', 'minhas'],
    enabled: habilitado,
    refetchInterval: ATUALIZAR_A_CADA,
    queryFn: () => chamarRpc('minhas_conversas'),
  })
}

export function useConversa(id: string | undefined) {
  return useQuery({
    queryKey: ['conversas', 'detalhe', id],
    enabled: Boolean(id),
    refetchInterval: ATUALIZAR_A_CADA,
    queryFn: () => chamarRpc('obter_conversa', { p_id: id! }),
  })
}

export function useConversaDoItem(itemId: string | undefined, habilitado: boolean) {
  return useQuery({
    queryKey: ['conversas', 'do-item', itemId],
    enabled: Boolean(itemId) && habilitado,
    queryFn: () => chamarRpc('minha_conversa_do_item', { p_item: itemId! }),
  })
}

export function useConversaDisponivel(itemId: string | undefined, habilitado: boolean) {
  return useQuery({
    queryKey: ['conversas', 'disponivel', itemId],
    enabled: Boolean(itemId) && habilitado,
    queryFn: () => chamarRpc('conversa_disponivel', { p_item: itemId! }),
  })
}

export function useConversasAdmin(somenteDenunciadas: boolean, pagina: number) {
  return useQuery({
    queryKey: ['conversas', 'admin', somenteDenunciadas, pagina],
    queryFn: () => chamarRpc('listar_conversas_admin', { p_somente_denunciadas: somenteDenunciadas, p_pagina: pagina }),
  })
}
