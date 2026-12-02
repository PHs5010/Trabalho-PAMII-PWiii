/**
 * Diálogo que exige um motivo por escrito antes de confirmar (rejeitar, remover, revogar, desativar).
 * O mínimo de 5 caracteres espelha a validação do banco (exigir_motivo).
 */
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'

type Props = {
  gatilho: ReactNode
  titulo: string
  descricao: ReactNode
  rotuloCampo?: string
  rotuloConfirmar: string
  destrutivo?: boolean
  /** Motivo obrigatório (mínimo de 5 caracteres, como no banco). */
  obrigatorio?: boolean
  ocupado?: boolean
  aoConfirmar: (motivo: string) => Promise<unknown> | void
}

/** Confirmação que pede um motivo por escrito (rejeitar, remover, revogar, desativar…). */
export function DialogoMotivo({
  gatilho,
  titulo,
  descricao,
  rotuloCampo = 'Motivo',
  rotuloConfirmar,
  destrutivo,
  obrigatorio = true,
  ocupado,
  aoConfirmar,
}: Props) {
  const [aberto, setAberto] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [erro, setErro] = useState<string | null>(null)

  async function confirmar() {
    const texto = motivo.trim()
    if (obrigatorio && texto.length < 5) return setErro('Informe o motivo (pelo menos 5 caracteres).')
    try {
      await aoConfirmar(texto)
      setAberto(false)
      setMotivo('')
    } catch {
      // A mensagem de erro é exibida por quem chamou (toast); o diálogo continua aberto.
    }
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(a) => {
        setAberto(a)
        setErro(null)
      }}
    >
      <DialogTrigger asChild>{gatilho}</DialogTrigger>
      <DialogContent>
        <DialogTitle>{titulo}</DialogTitle>
        <DialogDescription>{descricao}</DialogDescription>
        <div className="grid gap-2">
          <label htmlFor="motivo-dialogo" className="text-sm font-medium">
            {rotuloCampo}
            {obrigatorio && ' *'}
          </label>
          <Textarea
            id="motivo-dialogo"
            value={motivo}
            maxLength={500}
            onChange={(e) => {
              setMotivo(e.target.value)
              setErro(null)
            }}
            aria-invalid={Boolean(erro)}
            aria-describedby={erro ? 'motivo-dialogo-erro' : undefined}
          />
          {erro && (
            <p id="motivo-dialogo-erro" className="text-sm font-medium text-destructive">
              {erro}
            </p>
          )}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button variant={destrutivo ? 'destructive' : 'default'} onClick={confirmar} disabled={ocupado}>
            {ocupado ? 'Salvando…' : rotuloConfirmar}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
