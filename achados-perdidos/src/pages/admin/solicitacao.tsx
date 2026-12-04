/**
 * Administração › Análise de pedido: compara o que o solicitante informou com as características
 * ocultas e permite pedir informações, aprovar, rejeitar, revogar e confirmar a entrega.
 */
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Lock, MessageSquareMore, PlayCircle, Undo2, X } from 'lucide-react'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { DialogoMotivo } from '@/components/common/dialogo-motivo'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { LinhaDoTempo } from '@/components/common/linha-do-tempo'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Textarea } from '@/components/ui/textarea'
import { DialogoDevolucao } from '@/features/admin/dialogo-devolucao'
import { useAcaoAdmin } from '@/features/admin/use-acao-admin'
import { useHistorico, useSolicitacao } from '@/features/solicitacoes/consultas'
import { Mensagens } from '@/features/solicitacoes/mensagens'
import { SeloSolicitacao } from '@/features/solicitacoes/selo'
import { SeloStatus } from '@/features/itens/selos'
import { VINCULO, formatarData, formatarDataHora } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

/**
 * Tela onde a secretaria decide se a pessoa é mesmo a dona do objeto: mostra lado a lado o que ela
 * descreveu e as características ocultas registradas no objeto.
 */
export function PaginaAdminSolicitacao() {
  useTituloPagina('Análise de pedido')
  const { id } = useParams()
  const consulta = useSolicitacao(id)
  const historico = useHistorico('solicitacao', id)
  const [pergunta, setPergunta] = useState('')
  const [erroPergunta, setErroPergunta] = useState<string | null>(null)

  // Cada ação chama uma função do banco, que confere a permissão, muda a situação do pedido,
  // avisa o solicitante e grava na auditoria. useAcaoAdmin mostra o aviso e recarrega as listas.
  const analisar = useAcaoAdmin(
    () => chamarRpc('analisar_solicitacao', { p_id: id! }),
    'Análise iniciada. O solicitante foi avisado.',
  )
  const perguntar = useAcaoAdmin(
    (m: string) => chamarRpc('pedir_informacoes', { p_id: id!, p_mensagem: m }),
    'Pedido de informações enviado.',
  )
  const aprovar = useAcaoAdmin(
    () => chamarRpc('decidir_solicitacao', { p_id: id!, p_aprovar: true }),
    'Pedido aprovado. Aguardando a retirada.',
  )
  const rejeitar = useAcaoAdmin(
    (m: string) => chamarRpc('decidir_solicitacao', { p_id: id!, p_aprovar: false, p_motivo: m }),
    'Pedido rejeitado.',
  )
  const revogar = useAcaoAdmin(
    (m: string) => chamarRpc('revogar_aprovacao', { p_id: id!, p_motivo: m }),
    'Aprovação revogada. O objeto voltou a ficar disponível.',
  )

  if (consulta.isPending) return <Carregando />
  if (consulta.isError) return <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
  // `administracao` só vem preenchido para administradores (o banco decide); sem ele, a página não existe.
  if (!consulta.data?.administracao) return <PaginaNaoEncontrada />
  const s = consulta.data
  const adm = s.administracao!
  const emAndamento = ['pendente', 'em_analise', 'aguardando_informacoes'].includes(s.status)
  // Só aprova se o objeto ainda está publicado (outro pedido pode já ter sido aprovado).
  const podeAprovar = (s.status === 'pendente' || s.status === 'em_analise') && s.item.status === 'publicado'

  /** Envia uma pergunta ao solicitante; o pedido fica "aguardando informações" até ele responder. */
  async function enviarPergunta() {
    if (pergunta.trim().length < 2) return setErroPergunta('Escreva a pergunta para o solicitante.')
    setErroPergunta(null)
    try {
      await perguntar.executar(pergunta.trim())
      setPergunta('')
    } catch {
      /* o erro já aparece num aviso (toast) */
    }
  }

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/admin/solicitacoes">
          <ArrowLeft /> Solicitações
        </Link>
      </Button>
      <div className="flex flex-col gap-4 border-b pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <SeloSolicitacao status={s.status} />
          <h1 className="text-4xl leading-tight">Pedido de {adm.solicitante.nome}</h1>
          <p className="text-sm text-muted-foreground">
            Objeto:{' '}
            <Link to={`/admin/objetos/${s.item.id}`} className="text-marca underline underline-offset-4">
              {s.item.titulo}
            </Link>{' '}
            <SeloStatus status={s.item.status} /> · enviado em {formatarDataHora(s.criado_em)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.status === 'pendente' && (
            <Button variant="outline" onClick={() => analisar.mutate(undefined)} disabled={analisar.isPending}>
              <PlayCircle /> Iniciar análise
            </Button>
          )}
          {podeAprovar && (
            <ConfirmarAcao
              gatilho={
                <Button disabled={aprovar.isPending}>
                  <Check /> Aprovar
                </Button>
              }
              titulo="Aprovar este pedido?"
              descricao="Confirme que as características informadas conferem com as registradas. A aprovação não conclui a entrega: o objeto ficará reservado até a confirmação presencial."
              rotuloConfirmar="Aprovar pedido"
              aoConfirmar={() => aprovar.mutate(undefined)}
            />
          )}
          {emAndamento && (
            <DialogoMotivo
              gatilho={
                <Button variant="outline">
                  <X /> Rejeitar
                </Button>
              }
              titulo="Rejeitar pedido"
              descricao="O solicitante verá o motivo. Evite revelar as características ocultas do objeto."
              rotuloConfirmar="Rejeitar pedido"
              destrutivo
              ocupado={rejeitar.isPending}
              aoConfirmar={rejeitar.executar}
            />
          )}
          {s.status === 'aprovada' && !s.devolucao && (
            <>
              <DialogoDevolucao
                itemId={s.item.id}
                dataMinima={s.item.data_ocorrencia}
                solicitacaoId={s.id}
                nomeRecebedor={adm.solicitante.nome}
              />
              <DialogoMotivo
                gatilho={
                  <Button variant="ghost">
                    <Undo2 /> Revogar aprovação
                  </Button>
                }
                titulo="Revogar aprovação"
                descricao="Use quando o solicitante não comparecer ou a conferência presencial falhar. O objeto volta a ficar disponível."
                rotuloConfirmar="Revogar"
                destrutivo
                ocupado={revogar.isPending}
                aoConfirmar={revogar.executar}
              />
            </>
          )}
        </div>
      </div>

      {adm.outras_solicitacoes_ativas > 0 && (
        <Alert variant="alerta">
          <AlertDescription>
            Há {adm.outras_solicitacoes_ativas} outro(s) pedido(s) em andamento para este objeto. Compare antes de
            decidir.
          </AlertDescription>
        </Alert>
      )}

      {/* Comparação lado a lado: o que o solicitante disse × o que foi registrado em segredo no objeto */}
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Informado pelo solicitante</CardTitle>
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
            <p className="text-muted-foreground">
              {adm.solicitante.nome} · {VINCULO[adm.solicitante.vinculo]}
              {adm.solicitante.turma && ` · ${adm.solicitante.turma}`} · {adm.solicitante.email}
            </p>
          </CardContent>
        </Card>
        <Card className="border-destaque/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="size-4" /> Registrado no objeto (oculto)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div>
              <p className="font-medium">Características ocultas</p>
              <p className="whitespace-pre-line text-muted-foreground">
                {adm.caracteristicas_ocultas ?? 'Não informadas no registro.'}
              </p>
            </div>
            {adm.item_marca && (
              <div>
                <p className="font-medium">Marca</p>
                <p className="text-muted-foreground">{adm.item_marca}</p>
              </div>
            )}
            {Object.entries(adm.item_dados_extras).map(([k, v]) => (
              <div key={k}>
                <p className="font-medium capitalize">{k.replace(/_/g, ' ')}</p>
                <p className="text-muted-foreground">{v}</p>
              </div>
            ))}
            {adm.item_local_detalhe && (
              <div>
                <p className="font-medium">Detalhe do local</p>
                <p className="text-muted-foreground">{adm.item_local_detalhe}</p>
              </div>
            )}
            <p className="text-muted-foreground">
              Encontrado em {s.item.local_nome}, {formatarData(s.item.data_ocorrencia)}
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Mensagens</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Mensagens mensagens={s.mensagens} perspectiva="admin" />
            {emAndamento && (
              <div className="grid gap-2">
                <label htmlFor="pergunta" className="text-sm font-medium">
                  Pedir mais informações
                </label>
                <Textarea
                  id="pergunta"
                  rows={3}
                  maxLength={1000}
                  value={pergunta}
                  onChange={(e) => setPergunta(e.target.value)}
                  placeholder="Ex.: Qual é a cor da tampa? O que havia dentro?"
                  aria-invalid={Boolean(erroPergunta)}
                />
                {erroPergunta && <p className="text-sm font-medium text-destructive">{erroPergunta}</p>}
                <Button variant="outline" className="w-fit" onClick={enviarPergunta} disabled={perguntar.isPending}>
                  <MessageSquareMore /> {perguntar.isPending ? 'Enviando…' : 'Enviar pergunta'}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Histórico</CardTitle>
          </CardHeader>
          <CardContent>
            {historico.data ? <LinhaDoTempo entidade="solicitacao" eventos={historico.data} /> : <Carregando />}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
