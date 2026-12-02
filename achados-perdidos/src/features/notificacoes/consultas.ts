/**
 * Notificações da pessoa logada (atualizadas a cada minuto) e marcação como lidas.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { obterSupabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/contexto'

const LIMITE = 50

/** Notificações recentes do usuário (o RLS só devolve as próprias). Atualiza a cada minuto. */
export function useNotificacoes() {
  const { perfil } = useAuth()
  return useQuery({
    queryKey: ['notificacoes', perfil?.id],
    enabled: Boolean(perfil && perfil.situacao === 'ativo'),
    refetchInterval: 60_000,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await obterSupabase()
        .from('notificacoes')
        .select('*')
        .order('criado_em', { ascending: false })
        .limit(LIMITE)
      if (error) throw error
      return data
    },
  })
}

export function useMarcarLidas() {
  const queryClient = useQueryClient()
  return useMutation({
    /** Sem ids, marca todas as não lidas. */
    mutationFn: async (ids?: string[]) => {
      let consulta = obterSupabase()
        .from('notificacoes')
        .update({ lida_em: new Date().toISOString() })
        .is('lida_em', null)
      if (ids) consulta = consulta.in('id', ids)
      const { error } = await consulta
      if (error) throw error
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['notificacoes'] }),
  })
}
