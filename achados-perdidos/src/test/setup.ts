/**
 * Testes: configuração do Vitest (matchers do jest-dom e APIs ausentes no jsdom).
 */
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => cleanup())

// jsdom não implementa rolagem; o ScrollRestoration do React Router a utiliza.
window.scrollTo = () => {}

// APIs de navegador ausentes no jsdom e usadas pelos componentes Radix.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
}
Element.prototype.hasPointerCapture ??= () => false
Element.prototype.scrollIntoView ??= () => {}
