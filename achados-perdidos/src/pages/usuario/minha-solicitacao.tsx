/**
 * Acompanhamento de um pedido de recuperação: situação, mensagens, resposta, cancelamento e histórico.
 */
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Info, PackageCheck } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { LinhaDoTempo } from '@/components/common/linha-do-tempo'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { IniciarConversa } from '@/features/conversas/iniciar-conversa'
import { useHistorico, useSolicitacao } from '@/features/solicitacoes/consultas'
import { esquemaMensagem, type DadosMensagem } from '@/features/solicitacoes/esquemas'
import { Mensagens } from '@/features/solicitacoes/mensagens'
import { SeloSolicitacao } from '@/features/solicitacoes/selo'
import { mensagemErro } from '@/lib/erros'
import { STATUS_SOLICITACAO, formatarData } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

/**
 * Acompanhamento de um pedido de recuperação pelo próprio solicitante: situação, mensagens com a
 * secretaria, instruções de retirada quando aprovado e o atalho para conversar com quem encontrou.
 */
export function PaginaMinhaSolicitacao() {
  useTituloPagina('Pedido de recuperação')
  const { id } = useParams()
  const queryClient = useQueryClient()
  const consulta = useSolicitacao(id)
  const historico = useHistorico('solicitacao', id)
  const { data: config } = useConfiguracoes()
  const { register, handleSubmit, formState, reset } = useForm<DadosMensagem>({
    resolver: zodResolver(esquemaMensagem),
  })

  /** Recarrega o pedido e o histórico depois de uma ação. */
  const atualizar = () => {
    queryClient.invalidateQueries({ queryKey: ['solicitacoes'] })
    queryClient.invalidateQueries({ queryKey: ['historico', 'solicitacao', id] })
  }
  // Responder a uma pergunta da secretaria (o pedido volta para análise).
  const responder = useMutation({
    mutationFn: (d: DadosMensagem) => chamarRpc('responder_solicitacao', { p_id: id!, p_mensagem: d.mensagem.trim() }),
    onSuccess: () => {
      reset({ mensagem: '' })
      atualizar()
      toast.success('Resposta enviada. Seu pedido voltou para análise.')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })
  // Desistir do pedido (só enquanto ainda não foi decidido).
  const cancelar = useMutation({
    mutationFn: () => chamarRpc('cancelar_solicitacao', { p_id: id! }),
    onSuccess: () => {
      atualizar()
      toast.success('Pedido cancelado.')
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
  if (!consulta.data) return <PaginaNaoEncontrada />
  const s = consulta.data
  const podeCancelar = s.status === 'pendente' || s.status === 'aguardando_informacoes'

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/minhas-solicitacoes">
          <ArrowLeft /> Minhas solicitações
        </Link>
      </Button>
      <div className="flex flex-col gap-3 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <SeloSolicitacao status={s.status} />
          <h1 className="text-4xl leading-tight">Pedido: {s.item.titulo}</h1>
          <p className="text-sm text-muted-foreground">Enviado em {formatarData(s.criado_em)}</p>
        </div>
        {podeCancelar && (
          <ConfirmarAcao
            gatilho={
              <Button variant="outline" disabled={cancelar.isPending}>
                Cancelar pedido
              </Button>
            }
            titulo="Cancelar este pedido?"
            descricao="A administração deixará de analisar seu pedido. Você poderá enviar outro depois, se o objeto continuar disponível."
            rotuloConfirmar="Cancelar pedido"
            destrutivo
            aoConfirmar={() => cancelar.mutate()}
          />
        )}
      </div>

      {s.devolucao ? (
        <Alert variant="sucesso">
          <PackageCheck />
          <AlertTitle>Objeto entregue</AlertTitle>
          <AlertDescription>
            <p>A devolução foi confirmada em {formatarData(s.devolucao.data_devolucao)}.</p>
          </AlertDescription>
        </Alert>
      ) : s.status === 'aprovada' ? (
        <Alert variant="sucesso">
          <PackageCheck />
          <AlertTitle>Pedido aprovado: retire seu objeto</AlertTitle>
          <AlertDescription>
            <p>
              <strong>Local:</strong> {config?.local_retirada ?? 'Secretaria'}. {config?.instrucoes_retirada}
            </p>
            <p>A devolução é registrada no momento da entrega.</p>
          </AlertDescription>
        </Alert>
      ) : (
        <Alert
          variant={s.status === 'rejeitada' ? 'destructive' : s.status === 'aguardando_informacoes' ? 'alerta' : 'info'}
        >
          <Info />
          <AlertTitle>{STATUS_SOLICITACAO[s.status].rotulo}</AlertTitle>
          <AlertDescription>
            <p>{STATUS_SOLICITACAO[s.status].descricao}</p>
            {s.motivo_decisao && (
              <p>
                <strong>Motivo:</strong> {s.motivo_decisao}
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>O que você informou</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <p className="font-medium">Justificativa</p>
                <p className="whitespace-pre-line text-muted-foreground">{s.justificativa}</p>
              </div>
              <div>
                <p className="font-medium">Características</p>
                <p className="whitespace-pre-line text-muted-foreground">{s.caracteristicas_informadas}</p>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Mensagens</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <Mensagens mensagens={s.mensagens} perspectiva="solicitante" />
              {s.status === 'aguardando_informacoes' && (
                <form onSubmit={handleSubmit((d) => responder.mutate(d))} noValidate className="grid gap-3">
                  <Campo id="resposta" rotulo="Sua resposta" erro={formState.errors.mensagem?.message}>
                    {(p) => <Textarea {...p} rows={3} maxLength={1000} {...register('mensagem')} />}
                  </Campo>
                  <Button type="submit" className="w-fit" disabled={responder.isPending}>
                    {responder.isPending ? 'Enviando…' : 'Enviar resposta'}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          {s.status === 'aprovada' && (
            <IniciarConversa
              itemId={s.item.id}
              titulo="Falar com quem encontrou"
              descricao="Quem encontrou seu objeto também é aluno. Você pode agradecer ou tirar dúvidas por aqui; a retirada continua sendo na secretaria."
              placeholder="Ex.: Muito obrigada por entregar na secretaria!"
            />
          )}
          <Card>
            <CardHeader>
              <CardTitle>Andamento</CardTitle>
            </CardHeader>
            <CardContent>
              {historico.data ? <LinhaDoTempo entidade="solicitacao" eventos={historico.data} /> : <Carregando />}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
