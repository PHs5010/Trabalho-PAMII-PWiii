/**
 * Campo de mensagem com aviso imediato de contato pessoal (telefone, e-mail, link,
 * rede social). O servidor recusa do mesmo jeito; o aviso só evita a frustração.
 */
import { useId, useState } from 'react'
import { SendHorizontal } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { avisoContato, contatoProibido } from '@/lib/contato'

type Props = {
  rotulo: string
  placeholder?: string
  rotuloEnviar?: string
  ocupado?: boolean
  /** Devolve true quando a mensagem foi aceita (limpa o campo). */
  aoEnviar: (texto: string) => Promise<boolean>
}

export function CampoMensagem({ rotulo, placeholder, rotuloEnviar = 'Enviar', ocupado, aoEnviar }: Props) {
  const id = useId()
  const [texto, setTexto] = useState('')
  const contato = contatoProibido(texto)
  const vazio = texto.trim().length === 0

  async function enviar() {
    if (vazio || contato || ocupado) return
    if (await aoEnviar(texto.trim())) setTexto('')
  }

  return (
    <form
      noValidate
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        void enviar()
      }}
    >
      <Label htmlFor={id}>{rotulo}</Label>
      <Textarea
        id={id}
        rows={3}
        maxLength={500}
        value={texto}
        placeholder={placeholder}
        aria-invalid={Boolean(contato)}
        aria-describedby={`${id}-ajuda`}
        onChange={(e) => setTexto(e.target.value)}
        onKeyDown={(e) => {
          // Enter envia; Shift+Enter quebra a linha (como nos aplicativos de mensagem).
          if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault()
            void enviar()
          }
        }}
      />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p
          id={`${id}-ajuda`}
          role={contato ? 'alert' : undefined}
          className={contato ? 'text-sm font-medium text-destructive' : 'text-xs text-muted-foreground'}
        >
          {contato ? avisoContato(contato) : `${texto.length}/500 · Enter envia, Shift+Enter quebra a linha`}
        </p>
        <Button type="submit" size="sm" disabled={vazio || Boolean(contato) || ocupado}>
          <SendHorizontal /> {ocupado ? 'Enviando…' : rotuloEnviar}
        </Button>
      </div>
    </form>
  )
}
