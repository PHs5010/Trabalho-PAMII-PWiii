/**
 * Administração › Ficha do objeto: dados restritos, pedidos, devolução, correspondências, histórico
 * e ações (moderar, arquivar, remover, registrar devolução).
 */
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Archive, ArchiveRestore, ArrowLeft, ExternalLink, Lock, QrCode, Trash2 } from 'lucide-react'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { DialogoMotivo } from '@/components/common/dialogo-motivo'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { LinhaDoTempo } from '@/components/common/linha-do-tempo'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { AcoesModeracao } from '@/features/admin/acoes-moderacao'
import { useItemAdmin, useSolicitacoesAdmin } from '@/features/admin/consultas'
import { DialogoDevolucao } from '@/features/admin/dialogo-devolucao'
import { useAcaoAdmin } from '@/features/admin/use-acao-admin'
import { useCategorias, useItem } from '@/features/itens/consultas'
import { Correspondencias } from '@/features/itens/correspondencias'
import { Galeria } from '@/features/itens/galeria'
import { SeloStatus, SeloTipo } from '@/features/itens/selos'
import { useHistorico } from '@/features/solicitacoes/consultas'
import { SeloSolicitacao } from '@/features/solicitacoes/selo'
import { VINCULO, formatarData, formatarDataHora, rotuloCor } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

/** Uma linha "rótulo: valor" da ficha do objeto. */
function Linha({ rotulo, children }: { rotulo: string; children: ReactNode }) {
  return (
    <div className="grid gap-0.5 sm:grid-cols-[180px_minmax(0,1fr)]">
      <dt className="text-sm text-muted-foreground">{rotulo}</dt>
      <dd className="text-sm">{children ?? '—'}</dd>
    </div>
  )
}

/**
 * Ficha completa de um objeto para a administração: dados públicos e ocultos, quem registrou,
 * pedidos de recuperação, devolução e histórico de mudanças.
 */
export function PaginaAdminObjeto() {
  const { id } = useParams()
  // Duas consultas: a parte pública do objeto e a parte que só a administração pode ver.
  const item = useItem(id)
  const admin = useItemAdmin(id)
  const historico = useHistorico('item', id)
  const pedidos = useSolicitacoesAdmin({ p_item: id, p_por_pagina: 50 })
  const { data: categorias } = useCategorias()
  useTituloPagina(item.data?.titulo ?? 'Objeto')

  const arquivar = useAcaoAdmin(
    (arquivar: boolean) => chamarRpc('arquivar_item_admin', { p_id: id!, p_arquivar: arquivar }),
    'Situação atualizada.',
  )
  const remover = useAcaoAdmin(
    (motivo: string) => chamarRpc('remover_item_admin', { p_id: id!, p_motivo: motivo }),
    'Anúncio removido.',
  )

  if (item.isPending || admin.isPending) return <Carregando />
  if (item.isError || admin.isError)
    return (
      <EstadoErro
        aoTentarNovamente={() => {
          item.refetch()
          admin.refetch()
        }}
      />
    )
  if (!item.data || !admin.data) return <PaginaNaoEncontrada />
  const i = item.data
  const a = admin.data
  const categoria = categorias?.find((c) => c.id === i.categoria_id)
  // Se há um pedido aprovado, a tela mostra o botão de confirmar a devolução.
  const aprovado = pedidos.data?.find((p) => p.status === 'aprovada')

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/admin/objetos">
          <ArrowLeft /> Objetos
        </Link>
      </Button>
      <div className="flex flex-col gap-4 border-b pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-1.5">
            <SeloTipo tipo={i.tipo} />
            <SeloStatus status={i.status} />
          </div>
          <h1 className="text-4xl leading-tight">{i.titulo}</h1>
          <Link
            to={`/objetos/${i.id}`}
            className="inline-flex items-center gap-1 text-sm text-marca underline-offset-4 hover:underline"
          >
            Ver página pública <ExternalLink className="size-3.5" />
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {i.status === 'em_moderacao' && <AcoesModeracao itemId={i.id} titulo={i.titulo} />}
          {i.tipo === 'encontrado' && i.status === 'publicado' && (
            <>
              <Button asChild variant="outline">
                <Link to={`/admin/impressao?item=${i.id}`}>
                  <QrCode /> Etiqueta
                </Link>
              </Button>
              <DialogoDevolucao itemId={i.id} dataMinima={i.data_ocorrencia} />
            </>
          )}
          {i.status === 'publicado' && (
            <ConfirmarAcao
              gatilho={
                <Button variant="outline">
                  <Archive /> Arquivar
                </Button>
              }
              titulo="Arquivar este anúncio?"
              descricao="O anúncio deixa de aparecer na busca e os pedidos em andamento são encerrados. Pode ser restaurado depois."
              rotuloConfirmar="Arquivar"
              aoConfirmar={() => arquivar.mutate(true)}
            />
          )}
          {i.status === 'arquivado' && (
            <Button variant="outline" onClick={() => arquivar.mutate(false)}>
              <ArchiveRestore /> Restaurar
            </Button>
          )}
          {['em_moderacao', 'rejeitado', 'publicado', 'arquivado'].includes(i.status) && (
            <DialogoMotivo
              gatilho={
                <Button variant="ghost" className="text-destructive">
                  <Trash2 /> Remover
                </Button>
              }
              titulo="Remover anúncio"
              descricao="O anúncio sai da plataforma, os pedidos em andamento são encerrados e o autor é avisado. O registro continua no histórico administrativo."
              rotuloConfirmar="Remover anúncio"
              destrutivo
              ocupado={remover.isPending}
              aoConfirmar={remover.executar}
            />
          )}
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-6">
          <Galeria caminhos={i.imagens} titulo={i.titulo} icone={i.categoria_icone} />
          <Card>
            <CardHeader>
              <CardTitle>Informações</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <Linha rotulo="Descrição pública">
                  <span className="whitespace-pre-line">{i.descricao_publica}</span>
                </Linha>
                <Linha rotulo="Categoria">{i.categoria_nome}</Linha>
                <Linha rotulo="Cor">{rotuloCor(i.cor)}</Linha>
                <Linha rotulo="Marca">{i.marca}</Linha>
                {Object.entries(i.dados_extras).map(([k, v]) => (
                  <Linha key={k} rotulo={categoria?.campos_extras.find((c) => c.chave === k)?.rotulo ?? k}>
                    {v}
                  </Linha>
                ))}
                <Linha rotulo="Local">
                  {i.local_nome}
                  {i.local_detalhe && ` — ${i.local_detalhe}`}
                </Linha>
                <Linha rotulo="Data aproximada">{formatarData(i.data_ocorrencia)}</Linha>
                <Linha rotulo="Registrado em">{formatarDataHora(i.criado_em)}</Linha>
                {i.motivo_status && <Linha rotulo="Motivo da situação">{i.motivo_status}</Linha>}
              </dl>
            </CardContent>
          </Card>
        </div>
        <div className="space-y-6">
          <Card className="border-destaque/60">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Lock className="size-4" /> Dados restritos
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid gap-3">
                <Linha rotulo="Características ocultas">
                  <span className="whitespace-pre-line">{a.caracteristicas_ocultas}</span>
                </Linha>
                <Linha rotulo="Informações complementares">
                  <span className="whitespace-pre-line">{a.informacoes_complementares}</span>
                </Linha>
                <Linha rotulo="Registrado por">
                  {a.autor.nome} · {VINCULO[a.autor.vinculo]}
                  {a.autor.turma && ` · ${a.autor.turma}`}
                </Linha>
                <Linha rotulo="E-mail">{a.autor.email}</Linha>
              </dl>
            </CardContent>
          </Card>
          {a.devolucao && (
            <Card>
              <CardHeader>
                <CardTitle>Devolução</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-3">
                  <Linha rotulo="Data">{formatarData(a.devolucao.data_devolucao)}</Linha>
                  <Linha rotulo="Recebido por">{a.devolucao.recebedor}</Linha>
                  <Linha rotulo="Entregue por">{a.devolucao.entregue_por}</Linha>
                  <Linha rotulo="Observações">{a.devolucao.observacoes}</Linha>
                </dl>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardHeader>
              <CardTitle>Pedidos de recuperação</CardTitle>
            </CardHeader>
            <CardContent>
              {!pedidos.data ? (
                <Carregando />
              ) : pedidos.data.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhum pedido para este objeto.</p>
              ) : (
                <ul className="divide-y">
                  {pedidos.data.map((p) => (
                    <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                      <Link
                        to={`/admin/solicitacoes/${p.id}`}
                        className="text-sm font-medium text-marca underline-offset-4 hover:underline"
                      >
                        {p.solicitante_nome} · {formatarData(p.criado_em)}
                      </Link>
                      <SeloSolicitacao status={p.status} />
                    </li>
                  ))}
                </ul>
              )}
              {aprovado && i.status === 'em_devolucao' && (
                <p className="mt-3 text-sm">
                  Pedido aprovado aguardando retirada:{' '}
                  <Link to={`/admin/solicitacoes/${aprovado.id}`} className="text-marca underline">
                    confirmar a entrega
                  </Link>
                  .
                </p>
              )}
            </CardContent>
          </Card>
          {i.status === 'publicado' && <Correspondencias itemId={i.id} tipo={i.tipo} linkAdmin />}
          <Card>
            <CardHeader>
              <CardTitle>Histórico</CardTitle>
            </CardHeader>
            <CardContent>
              {historico.data ? <LinhaDoTempo entidade="item" eventos={historico.data} /> : <Carregando />}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
