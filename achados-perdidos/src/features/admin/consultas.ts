/**
 * Consultas (TanStack Query) das telas administrativas. Todas chamam funções do banco
 * que exigem administrador (exigir_admin); o front-end não decide permissões.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { chamarRpc } from '@/lib/rpc'
import type { Database } from '@/types/database'

type Funcoes = Database['public']['Functions']

export function useResumoAdmin() {
  return useQuery({ queryKey: ['admin', 'resumo'], refetchInterval: 60_000, queryFn: () => chamarRpc('resumo_admin') })
}

export function useItensAdmin(args: Funcoes['listar_itens_admin']['Args']) {
  return useQuery({
    queryKey: ['admin', 'itens', args],
    placeholderData: keepPreviousData,
    queryFn: () => chamarRpc('listar_itens_admin', args),
  })
}

export function useItemAdmin(id: string | undefined) {
  return useQuery({
    queryKey: ['admin', 'item', id],
    enabled: Boolean(id),
    queryFn: () => chamarRpc('obter_item_admin', { p_id: id! }),
  })
}

export function useSolicitacoesAdmin(args: Funcoes['listar_solicitacoes_admin']['Args']) {
  return useQuery({
    queryKey: ['admin', 'solicitacoes', args],
    placeholderData: keepPreviousData,
    queryFn: () => chamarRpc('listar_solicitacoes_admin', args),
  })
}

export function useDenunciasAdmin(args: Funcoes['listar_denuncias_admin']['Args']) {
  return useQuery({
    queryKey: ['admin', 'denuncias', args],
    placeholderData: keepPreviousData,
    queryFn: () => chamarRpc('listar_denuncias_admin', args),
  })
}

export function useUsuariosAdmin(args: Funcoes['listar_usuarios_admin']['Args']) {
  return useQuery({
    queryKey: ['admin', 'usuarios', args],
    placeholderData: keepPreviousData,
    queryFn: () => chamarRpc('listar_usuarios_admin', args),
  })
}

export function useAuditoria(args: Funcoes['listar_auditoria']['Args']) {
  return useQuery({
    queryKey: ['admin', 'auditoria', args],
    placeholderData: keepPreviousData,
    queryFn: () => chamarRpc('listar_auditoria', args),
  })
}
