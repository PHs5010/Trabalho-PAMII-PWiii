/**
 * Configurações públicas da escola (domínios aceitos, local e instruções de retirada etc.).
 */
import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

/** Configurações públicas da escola (domínios aceitos, retirada, contato da secretaria etc.). */
export function useConfiguracoes() {
  return useQuery({
    queryKey: ['publico', 'configuracoes'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('configuracoes')
        .select(
          'id, nome_instituicao, dominios_permitidos, exige_aprovacao_cadastro, moderar_perdidos, permitir_registro_encontrado, local_retirada, instrucoes_retirada, dias_retencao, limite_itens_dia, limite_solicitacoes_ativas, contato_email, contato_telefone, horario_atendimento, endereco, atualizado_em',
        )
        .eq('id', 1)
        .single()
      if (error) throw error
      return data
    },
  })
}
