/**
 * Provedor de sessão: acompanha login/logout do Supabase (ou do modo demonstração) e
 * carrega o perfil da pessoa logada.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { ContextoAuth, type EstadoAuth } from './contexto'

export function ProvedorAuth({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [sessao, setSessao] = useState<Session | null>(null)
  const [carregando, setCarregando] = useState(true)
  const [emRecuperacaoSenha, setEmRecuperacaoSenha] = useState(false)

  useEffect(() => {
    let ativo = true
    supabase.auth.getSession().then(({ data }) => {
      if (!ativo) return
      setSessao(data.session)
      setCarregando(false)
    })
    // O callback não deve chamar outras funções do Supabase diretamente (recomendação da biblioteca).
    const { data } = supabase.auth.onAuthStateChange((evento, novaSessao) => {
      setSessao(novaSessao)
      setCarregando(false)
      if (evento === 'PASSWORD_RECOVERY') setEmRecuperacaoSenha(true)
      if (evento === 'SIGNED_OUT') {
        setEmRecuperacaoSenha(false)
        queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'publico' })
      }
    })
    return () => {
      ativo = false
      data.subscription.unsubscribe()
    }
  }, [queryClient])

  const usuarioId = sessao?.user.id
  const consultaPerfil = useQuery({
    queryKey: ['perfil', usuarioId],
    enabled: Boolean(usuarioId),
    queryFn: async () => {
      const { data, error } = await supabase.from('perfis').select('*').eq('id', usuarioId!).maybeSingle()
      if (error) throw error
      return data
    },
  })

  const valor = useMemo<EstadoAuth>(() => {
    const perfil = consultaPerfil.data ?? null
    return {
      carregando,
      sessao,
      perfil,
      carregandoPerfil: Boolean(usuarioId) && consultaPerfil.isPending,
      ehAdmin: perfil?.papel === 'admin' && perfil.situacao === 'ativo',
      emRecuperacaoSenha,
      sair: async () => {
        await supabase.auth.signOut()
      },
      recarregarPerfil: () => consultaPerfil.refetch(),
    }
  }, [carregando, sessao, usuarioId, consultaPerfil, emRecuperacaoSenha])

  return <ContextoAuth.Provider value={valor}>{children}</ContextoAuth.Provider>
}
