/**
 * Impressão: o conteúdo é desenhado fora do site (em document.body) e só aparece no papel.
 * Na tela, ele fica escondido; ao imprimir, o site some e só ele aparece (ver global.css).
 */
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'

export function AreaImpressao({ children }: { children: ReactNode }) {
  return createPortal(<div className="so-impressao">{children}</div>, document.body)
}
