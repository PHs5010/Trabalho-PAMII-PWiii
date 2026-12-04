/**
 * Auxiliares de impressão: disparar a impressão e montar o endereço público do QR Code.
 */
import { useEffect } from 'react'

/** Imprime assim que o conteúdo estiver na página (depois do próximo desenho). */
export function useImprimir(ativo: boolean, aoTerminar: () => void) {
  useEffect(() => {
    if (!ativo) return
    const quadro = requestAnimationFrame(() => {
      window.print()
      aoTerminar()
    })
    return () => cancelAnimationFrame(quadro)
  }, [ativo, aoTerminar])
}

/** Endereço público de uma página do site, para o QR Code (funciona também com rotas "#"). */
export function urlPublica(caminho: string) {
  if (import.meta.env.VITE_ROTEAMENTO === 'hash') return `${window.location.href.split('#')[0]}#${caminho}`
  return `${window.location.origin}${caminho}`
}
