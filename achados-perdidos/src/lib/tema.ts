/**
 * Tema claro/escuro. Sem escolha salva, segue o sistema (prefers-color-scheme).
 * A escolha da pessoa fica no navegador (localStorage) e vira o atributo
 * data-theme="light" | "dark" no <html>, que o global.css usa para trocar as cores.
 */
import { useCallback, useSyncExternalStore } from 'react'

export type Tema = 'claro' | 'escuro'
const CHAVE = 'achados-perdidos:tema'
const ouvintes = new Set<() => void>()

function lerSalvo(): Tema | null {
  try {
    const v = localStorage.getItem(CHAVE)
    return v === 'claro' || v === 'escuro' ? v : null
  } catch {
    return null // navegação privada ou armazenamento bloqueado
  }
}

function sistemaEscuro() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches === true
}

/** Tema em uso agora: o escolhido pela pessoa ou, se não houver, o do sistema. */
export function temaAtual(): Tema {
  return lerSalvo() ?? (sistemaEscuro() ? 'escuro' : 'claro')
}

/** Aplica no <html> a escolha salva (chamado antes de desenhar a página, para não piscar). */
export function aplicarTemaSalvo() {
  const salvo = lerSalvo()
  if (salvo) document.documentElement.dataset.theme = salvo === 'escuro' ? 'dark' : 'light'
  else delete document.documentElement.dataset.theme
}

export function definirTema(tema: Tema) {
  try {
    localStorage.setItem(CHAVE, tema)
  } catch {
    // sem armazenamento: vale só até recarregar a página
  }
  document.documentElement.dataset.theme = tema === 'escuro' ? 'dark' : 'light'
  ouvintes.forEach((f) => f())
}

function assinar(f: () => void) {
  ouvintes.add(f)
  const midia = window.matchMedia?.('(prefers-color-scheme: dark)')
  midia?.addEventListener?.('change', f)
  return () => {
    ouvintes.delete(f)
    midia?.removeEventListener?.('change', f)
  }
}

/** Hook: tema atual e função para alternar entre claro e escuro. */
export function useTema() {
  const tema = useSyncExternalStore(assinar, temaAtual, () => 'claro' as Tema)
  const alternar = useCallback(() => definirTema(tema === 'escuro' ? 'claro' : 'escuro'), [tema])
  return { tema, alternar }
}
