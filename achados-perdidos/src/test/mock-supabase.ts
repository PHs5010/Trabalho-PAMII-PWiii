/**
 * Testes: substitui o cliente de dados pelo cliente falso em todos os módulos.
 */
import { vi } from 'vitest'

// Substitui o cliente real pelo falso em todos os módulos da aplicação.
vi.mock('@/lib/supabase', async () => {
  const { supabaseFalso } = await import('./supabase-falso')
  return {
    supabase: supabaseFalso,
    obterSupabase: () => supabaseFalso,
    modoDemonstracao: false,
    restaurarDemonstracao: async () => {},
  }
})
