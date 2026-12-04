/**
 * Botão do cabeçalho que alterna entre o modo claro e o modo escuro.
 */
import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTema } from '@/lib/tema'

export function BotaoTema() {
  const { tema, alternar } = useTema()
  const escuro = tema === 'escuro'
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={alternar}
      aria-label={escuro ? 'Usar modo claro' : 'Usar modo escuro'}
      title={escuro ? 'Modo claro' : 'Modo escuro'}
    >
      {escuro ? <Sun className="size-5" /> : <Moon className="size-5" />}
    </Button>
  )
}
