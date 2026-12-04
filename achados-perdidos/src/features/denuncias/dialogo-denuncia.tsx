/**
 * Diálogo para denunciar um anúncio. A identidade de quem denuncia não é mostrada a outros usuários.
 */
import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { Flag } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { mensagemErro } from '@/lib/erros'
import { MOTIVO_DENUNCIA } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import type { MotivoDenuncia } from '@/types/database'

/**
 * Botão e janela para denunciar um anúncio (golpe, conteúdo impróprio, dados pessoais...).
 * A denúncia é anônima para quem registrou o anúncio; só a administração vê quem denunciou.
 */
export function DialogoDenuncia({ itemId }: { itemId: string }) {
  const [aberto, setAberto] = useState(false)
  const [motivo, setMotivo] = useState<MotivoDenuncia | ''>('')
  const [detalhes, setDetalhes] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const enviar = useMutation({
    mutationFn: () =>
      chamarRpc('denunciar_item', {
        p_item: itemId,
        p_motivo: motivo as MotivoDenuncia,
        p_detalhes: detalhes.trim() || null,
      }),
    onSuccess: () => {
      toast.success('Denúncia enviada. A administração vai analisar.')
      setAberto(false)
      setMotivo('')
      setDetalhes('')
    },
    onError: (e) => setErro(mensagemErro(e)),
  })

  /** Exige um motivo antes de enviar. */
  function confirmar() {
    if (!motivo) return setErro('Selecione o motivo da denúncia.')
    if (motivo === 'outro' && detalhes.trim().length === 0) return setErro('Descreva o problema encontrado.')
    setErro(null)
    enviar.mutate()
  }

  return (
    <Dialog
      open={aberto}
      onOpenChange={(a) => {
        setAberto(a)
        setErro(null)
      }}
    >
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm" className="text-muted-foreground">
          <Flag /> Denunciar anúncio
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Denunciar anúncio</DialogTitle>
        <DialogDescription>Sua identidade não é mostrada a outros usuários.</DialogDescription>
        <Campo id="motivo-denuncia" rotulo="Motivo" obrigatorio>
          {(p) => (
            <SelectNativo {...p} value={motivo} onChange={(e) => setMotivo(e.target.value as MotivoDenuncia)}>
              <option value="">Selecione…</option>
              {Object.entries(MOTIVO_DENUNCIA).map(([valor, rotulo]) => (
                <option key={valor} value={valor}>
                  {rotulo}
                </option>
              ))}
            </SelectNativo>
          )}
        </Campo>
        <Campo
          id="detalhes-denuncia"
          rotulo={motivo === 'outro' ? 'Detalhes' : 'Detalhes (opcional)'}
          obrigatorio={motivo === 'outro'}
        >
          {(p) => (
            <Textarea {...p} rows={3} maxLength={500} value={detalhes} onChange={(e) => setDetalhes(e.target.value)} />
          )}
        </Campo>
        {erro && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erro}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={enviar.isPending}>
            {enviar.isPending ? 'Enviando…' : 'Enviar denúncia'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
