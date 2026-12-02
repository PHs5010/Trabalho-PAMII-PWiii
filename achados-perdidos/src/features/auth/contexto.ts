/**
 * Contexto de autenticação (sessão, perfil, papel) e o hook `useAuth` para lê-lo.
 */
import { createContext, useContext } from 'react'
import type { Session } from '@supabase/supabase-js'
import type { Perfil } from '@/types/database'

export type EstadoAuth = {
  /** true enquanto a sessão inicial é lida do navegador. */
  carregando: boolean
  sessao: Session | null
  perfil: Perfil | null
  carregandoPerfil: boolean
  ehAdmin: boolean
  /** true quando a pessoa chegou pelo link de redefinição de senha. */
  emRecuperacaoSenha: boolean
  sair: () => Promise<void>
  recarregarPerfil: () => Promise<unknown>
}

export const ContextoAuth = createContext<EstadoAuth | null>(null)

export function useAuth() {
  const contexto = useContext(ContextoAuth)
  if (!contexto) throw new Error('useAuth deve ser usado dentro de ProvedorAuth')
  return contexto
}
