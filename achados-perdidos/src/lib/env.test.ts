import { describe, expect, it } from 'vitest'
import { lerAmbiente } from './env'

describe('lerAmbiente', () => {
  it('aceita URL e chave válidas', () => {
    expect(
      lerAmbiente({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'x'.repeat(40) }),
    ).toEqual({ supabaseUrl: 'https://abc.supabase.co', supabaseAnonKey: 'x'.repeat(40) })
  })

  it('retorna null quando a configuração falta ou é inválida', () => {
    expect(lerAmbiente({})).toBeNull()
    expect(lerAmbiente({ VITE_SUPABASE_URL: 'nao-e-url', VITE_SUPABASE_ANON_KEY: 'x'.repeat(40) })).toBeNull()
    expect(lerAmbiente({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'curta' })).toBeNull()
  })
})
