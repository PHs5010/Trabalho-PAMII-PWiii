/**
 * Define o título da aba do navegador em cada página (WCAG 2.4.2).
 */
import { useEffect } from 'react'

const SUFIXO = 'Achados e Perdidos Digital'

/** Define o título da aba (WCAG 2.4.2 — página com título descritivo). */
export function useTituloPagina(titulo?: string) {
  useEffect(() => {
    document.title = titulo ? `${titulo} — ${SUFIXO}` : SUFIXO
  }, [titulo])
}
