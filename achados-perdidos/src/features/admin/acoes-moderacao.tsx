/**
 * Botões de moderação de um objeto: aprovar (publica) ou rejeitar (com motivo para o autor).
 */
import { Check, X } from 'lucide-react'
import { DialogoMotivo } from '@/components/common/dialogo-motivo'
import { Button } from '@/components/ui/button'
import { chamarRpc } from '@/lib/rpc'
import { useAcaoAdmin } from './use-acao-admin'

export function AcoesModeracao({ itemId, titulo, compacto }: { itemId: string; titulo: string; compacto?: boolean }) {
  const aprovar = useAcaoAdmin(() => chamarRpc('moderar_item', { p_id: itemId, p_aprovar: true }), 'Objeto publicado.')
  const rejeitar = useAcaoAdmin(
    (motivo: string) => chamarRpc('moderar_item', { p_id: itemId, p_aprovar: false, p_motivo: motivo }),
    'Objeto rejeitado. O autor foi avisado.',
  )
  const tamanho = compacto ? 'sm' : 'default'
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size={tamanho}
        onClick={() => aprovar.mutate(undefined)}
        disabled={aprovar.isPending}
        aria-label={`Aprovar ${titulo}`}
      >
        <Check /> Aprovar
      </Button>
      <DialogoMotivo
        gatilho={
          <Button size={tamanho} variant="outline" aria-label={`Rejeitar ${titulo}`}>
            <X /> Rejeitar
          </Button>
        }
        titulo="Rejeitar publicação"
        descricao="O autor verá o motivo e poderá corrigir o registro."
        rotuloConfirmar="Rejeitar"
        destrutivo
        ocupado={rejeitar.isPending}
        aoConfirmar={rejeitar.executar}
      />
    </div>
  )
}
