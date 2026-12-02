/**
 * Ações do autor sobre o próprio registro: editar, marcar como recuperado e excluir (com confirmação).
 */
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { Button } from '@/components/ui/button'
import { mensagemErro } from '@/lib/erros'
import type { StatusItem, TipoItem } from '@/types/database'
import { marcarRecuperado, removerMeuItem } from './api'

type Props = { id: string; tipo: TipoItem; status: StatusItem; compacto?: boolean }

const EDITAVEIS: StatusItem[] = ['em_moderacao', 'rejeitado', 'publicado']

/** Ações do autor sobre o próprio registro. O banco revalida cada uma. */
export function AcoesAutor({ id, tipo, status, compacto }: Props) {
  const navegar = useNavigate()
  const queryClient = useQueryClient()
  const aposAlterar = (mensagem: string) => {
    toast.success(mensagem)
    queryClient.invalidateQueries({ queryKey: ['item', id] })
    queryClient.invalidateQueries({ queryKey: ['meus-itens'] })
    queryClient.invalidateQueries({ queryKey: ['publico'] })
  }
  const recuperar = useMutation({
    mutationFn: () => marcarRecuperado(id),
    onSuccess: () => aposAlterar('Que bom! O registro foi marcado como recuperado.'),
    onError: (e) => toast.error(mensagemErro(e)),
  })
  const excluir = useMutation({
    mutationFn: () => removerMeuItem(id),
    onSuccess: () => {
      aposAlterar('Registro excluído.')
      navegar('/meus-objetos')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })

  if (!EDITAVEIS.includes(status)) return null
  const tamanho = compacto ? 'sm' : 'default'
  return (
    <div className="flex flex-wrap gap-2">
      <Button asChild variant="outline" size={tamanho}>
        <Link to={`/objetos/${id}/editar`}>
          <Pencil /> Editar
        </Link>
      </Button>
      {tipo === 'perdido' && status === 'publicado' && (
        <ConfirmarAcao
          gatilho={
            <Button variant="secondary" size={tamanho} disabled={recuperar.isPending}>
              <CheckCircle2 /> Já recuperei
            </Button>
          }
          titulo="Marcar como recuperado?"
          descricao="O anúncio deixará de aparecer na busca. Use esta opção se você já encontrou o objeto."
          rotuloConfirmar="Marcar como recuperado"
          aoConfirmar={() => recuperar.mutate()}
        />
      )}
      <ConfirmarAcao
        gatilho={
          <Button variant="ghost" size={tamanho} className="text-destructive" disabled={excluir.isPending}>
            <Trash2 /> Excluir
          </Button>
        }
        titulo="Excluir este registro?"
        descricao="O anúncio deixará de aparecer para todos. O histórico é mantido pela administração. Esta ação não pode ser desfeita."
        rotuloConfirmar="Excluir registro"
        destrutivo
        aoConfirmar={() => excluir.mutate()}
      />
    </div>
  )
}
