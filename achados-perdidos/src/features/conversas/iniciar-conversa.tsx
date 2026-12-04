/**
 * Cartão para começar uma conversa protegida sobre um objeto:
 *  - anúncio de PERDIDO: "Acho que encontrei" (qualquer aluno);
 *  - objeto ENCONTRADO: depois que a secretaria aprovou o pedido de quem perdeu.
 * Se a conversa já existe, mostra o link para abri-la; se não é possível conversar
 * (ex.: objeto registrado pela secretaria), não mostra nada.
 */
import { Link, useNavigate } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { MessagesSquare } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { mensagemErro } from '@/lib/erros'
import { chamarRpc } from '@/lib/rpc'
import { CampoMensagem } from './campo-mensagem'
import { AvisoSeguranca } from './aviso-seguranca'
import { useConversaDisponivel, useConversaDoItem } from './consultas'

type Props = { itemId: string; titulo: string; descricao: string; placeholder: string }

export function IniciarConversa({ itemId, titulo, descricao, placeholder }: Props) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const existente = useConversaDoItem(itemId, true)
  const disponivel = useConversaDisponivel(itemId, true)
  const iniciar = useMutation({
    mutationFn: (texto: string) => chamarRpc('iniciar_conversa', { p_item: itemId, p_texto: texto }),
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ['conversas'] })
      toast.success('Mensagem enviada. Você será avisado quando responderem.')
      navigate(`/conversas/${id}`)
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })

  if (!existente.data && !disponivel.data) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MessagesSquare className="size-5 text-marca" aria-hidden="true" />
          {titulo}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 text-sm">
        {existente.data ? (
          <>
            <p>Você já tem uma conversa sobre este objeto.</p>
            <Button asChild size="sm">
              <Link to={`/conversas/${existente.data}`}>Abrir conversa</Link>
            </Button>
          </>
        ) : (
          <>
            <p className="text-muted-foreground">{descricao}</p>
            <AvisoSeguranca />
            <CampoMensagem
              rotulo="Primeira mensagem"
              placeholder={placeholder}
              rotuloEnviar="Enviar mensagem"
              ocupado={iniciar.isPending}
              aoEnviar={async (texto) => {
                try {
                  await iniciar.mutateAsync(texto)
                  return true
                } catch {
                  return false
                }
              }}
            />
          </>
        )}
      </CardContent>
    </Card>
  )
}
