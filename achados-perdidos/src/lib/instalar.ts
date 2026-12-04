/**
 * Botão "Instalar aplicativo": guarda o evento beforeinstallprompt do navegador
 * (Chrome/Edge/Android) para mostrar o convite de instalação quando a pessoa clicar.
 */
import { useSyncExternalStore } from 'react'

type EventoInstalacao = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

let evento: EventoInstalacao | null = null
const ouvintes = new Set<() => void>()
const avisar = () => ouvintes.forEach((f) => f())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    evento = e as EventoInstalacao
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    evento = null
    avisar()
  })
}

export function useInstalarAplicativo() {
  const disponivel = useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => evento !== null,
    () => false,
  )
  async function instalar() {
    if (!evento) return
    await evento.prompt()
    await evento.userChoice.catch(() => undefined)
    evento = null
    avisar()
  }
  return { disponivel, instalar }
}
