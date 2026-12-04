/**
 * Aplicativo instalável (PWA): registra o service worker (public/sw.js) quando o site
 * está publicado em HTTPS. Não roda no arquivo único (aberto direto do computador)
 * nem durante o desenvolvimento.
 */
export function registrarAplicativo() {
  if (import.meta.env.DEV || import.meta.env.VITE_ROTEAMENTO === 'hash') return
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined)
  })
}
