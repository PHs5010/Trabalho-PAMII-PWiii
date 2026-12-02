// Validação simples, sem bibliotecas, para não aumentar o carregamento inicial.
export type Ambiente = { supabaseUrl: string; supabaseAnonKey: string }

function urlValida(valor: unknown): valor is string {
  if (typeof valor !== 'string') return false
  try {
    const url = new URL(valor)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

/** Lê e valida as variáveis públicas. Retorna null se a configuração estiver ausente ou inválida. */
export function lerAmbiente(fonte: Record<string, unknown> = import.meta.env): Ambiente | null {
  const url = fonte.VITE_SUPABASE_URL
  const chave = fonte.VITE_SUPABASE_ANON_KEY
  if (!urlValida(url) || typeof chave !== 'string' || chave.length < 20) return null
  return { supabaseUrl: url, supabaseAnonKey: chave }
}
