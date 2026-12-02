/**
 * Cabeçalhos HTTP de segurança. Fonte única: usados pelo servidor de testes
 * (vite preview) e conferidos contra vercel.json por um teste automatizado.
 * `supabase` é a origem da API, ex.: https://*.supabase.co (produção).
 */
export function cabecalhosSeguranca(supabase: string): Record<string, string> {
  const ws = supabase.replace(/^http/, 'ws')
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    // React aplica estilos em linha (style={...}) nos gráficos e barras.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase}`,
    "font-src 'self'",
    `connect-src 'self' ${supabase} ${ws}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')
  return {
    'Content-Security-Policy': csp,
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  }
}

export const ORIGEM_SUPABASE_PRODUCAO = 'https://*.supabase.co'
