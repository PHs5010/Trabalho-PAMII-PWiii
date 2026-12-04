/**
 * Uma conversa protegida: mensagens, denúncia, encerramento e lembrete de que a entrega é na secretaria.
 */
import { useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, MessagesSquare } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { CartaoSecretaria } from '@/features/config/contato-secretaria'
import { AvisoSeguranca } from '@/features/conversas/aviso-seguranca'
import { Chat } from '@/features/conversas/chat'
import { ROTULO_SITUACAO } from '@/features/conversas/rotulos'
import { useConversa } from '@/features/conversas/consultas'
import { mensagemErro } from '@/lib/erros'
import { chamarRpc } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

/** Página de uma conversa para um dos dois participantes (a secretaria usa a página dela, em /admin). */
export function PaginaConversa() {
  const { id } = useParams()
  const queryClient = useQueryClient()
  const consulta = useConversa(id)
  const c = consulta.data
  useTituloPagina(c ? `Conversa: ${c.item.titulo}` : 'Conversa')

  // Ao abrir (e a cada mensagem nova), marca como lida e limpa o aviso do sino.
  const totalMensagens = c?.mensagens.length ?? 0
  useEffect(() => {
    if (!id || !totalMensagens) return
    chamarRpc('marcar_conversa_lida', { p_id: id })
      .then(() => {
        queryClient.invalidateQueries({ queryKey: ['conversas', 'minhas'] })
        queryClient.invalidateQueries({ queryKey: ['notificacoes'] })
      })
      .catch(() => undefined)
  }, [id, totalMensagens, queryClient])

  // Encerrar: ninguém mais escreve, mas a conversa continua guardada para a secretaria.
  const encerrar = useMutation({
    mutationFn: () => chamarRpc('encerrar_conversa', { p_id: id! }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['conversas'] })
      toast.success('Conversa encerrada.')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })

  if (consulta.isPending) return <Carregando />
  if (consulta.isError)
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      </div>
    )
  if (!c || c.meu_papel === 'admin') return <PaginaNaoEncontrada />
  // Nome de quem está do outro lado (sempre só o primeiro nome).
  const outro = c.meu_papel === 'autor' ? c.interessado_nome : c.autor_nome

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/conversas">
          <ArrowLeft /> Conversas
        </Link>
      </Button>
      <div className="flex flex-col gap-3 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Badge variant={c.situacao === 'aberta' ? 'info' : 'outline'}>{ROTULO_SITUACAO[c.situacao]}</Badge>
          <h1 className="text-3xl leading-tight sm:text-4xl">Conversa com {outro}</h1>
          <p className="text-sm text-muted-foreground">
            Sobre{' '}
            <Link to={`/objetos/${c.item.id}`} className="font-medium text-marca underline-offset-4 hover:underline">
              {c.item.titulo}
            </Link>
            {c.meu_papel === 'autor' ? ' (seu anúncio)' : ''}
          </p>
        </div>
        {c.situacao === 'aberta' && (
          <ConfirmarAcao
            gatilho={
              <Button variant="outline" disabled={encerrar.isPending}>
                Encerrar conversa
              </Button>
            }
            titulo="Encerrar esta conversa?"
            descricao="Ninguém poderá enviar novas mensagens. As mensagens continuam visíveis para vocês dois e para a secretaria."
            rotuloConfirmar="Encerrar"
            aoConfirmar={() => encerrar.mutate()}
          />
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <MessagesSquare className="size-5 text-marca" aria-hidden="true" /> Mensagens
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Chat conversa={c} />
          </CardContent>
        </Card>
        <div className="space-y-4">
          <AvisoSeguranca />
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Como fazer a entrega</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>Quem encontrou entrega o objeto na secretaria. Quem perdeu retira lá, com documento.</p>
              <p>
                Desconfie de quem pedir dinheiro, recompensa, contato pessoal ou encontro fora da escola. Use o botão
                “Denunciar” na mensagem.
              </p>
            </CardContent>
          </Card>
          <CartaoSecretaria />
        </div>
      </div>
    </div>
  )
}
