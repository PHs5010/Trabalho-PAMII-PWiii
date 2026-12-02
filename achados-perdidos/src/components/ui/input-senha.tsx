/**
 * Campo de senha com botão acessível para mostrar ou ocultar o texto.
 */
import * as React from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Input } from './input'

/** Campo de senha com botão para mostrar/ocultar. */
function InputSenha(props: Omit<React.ComponentProps<'input'>, 'type'>) {
  const [visivel, setVisivel] = React.useState(false)
  return (
    <div className="relative">
      <Input {...props} type={visivel ? 'text' : 'password'} className="pr-11" />
      <button
        type="button"
        onClick={() => setVisivel((v) => !v)}
        className="absolute top-1/2 right-1 grid size-8 -translate-y-1/2 cursor-pointer place-items-center rounded-md text-muted-foreground hover:bg-accent"
        aria-label={visivel ? 'Ocultar senha' : 'Mostrar senha'}
        aria-pressed={visivel}
      >
        {visivel ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export { InputSenha }
