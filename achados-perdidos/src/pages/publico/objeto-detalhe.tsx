/**
 * Página pública de um objeto. Nunca mostra o autor nem características ocultas; em objetos
 * encontrados, a marca e os campos específicos também ficam ocultos.
 */
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarDays, Info, MapPin, Palette, Settings2, ShieldCheck, Tag } from 'lucide-react'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { LinhaDoTempo } from '@/components/common/linha-do-tempo'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAuth } from '@/features/auth/contexto'
import { IniciarConversa } from '@/features/conversas/iniciar-conversa'
import { CreditoFotos } from '@/demo/credito-foto'
import { CartaoSecretaria } from '@/features/config/contato-secretaria'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { DialogoDenuncia } from '@/features/denuncias/dialogo-denuncia'
import { useHistorico } from '@/features/solicitacoes/consultas'
import { AcoesAutor } from '@/features/itens/acoes-autor'
import { Correspondencias } from '@/features/itens/correspondencias'
import { useCategorias, useItem } from '@/features/itens/consultas'
import { Galeria } from '@/features/itens/galeria'
import { SeloStatus, SeloTipo } from '@/features/itens/selos'
import { STATUS_ITEM, formatarData, rotuloCor } from '@/lib/rotulos'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from './nao-encontrada'

/** Uma informação do objeto com ícone (categoria, cor, local, data...). */
function Dado({ icone, rotulo, children }: { icone: ReactNode; rotulo: string; children: ReactNode }) {
  return (
    <div>
      <dt className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
        <span aria-hidden="true">{icone}</span>
        {rotulo}
      </dt>
      <dd className="pl-6">{children}</dd>
    </div>
  )
}

/**
 * Página pública de um objeto. Qualquer pessoa vê, mas o banco (`obter_item`) nunca devolve quem
 * registrou nem as características ocultas. A tela muda conforme quem está vendo: o autor vê a
 * situação do registro e os botões de editar; a administração vê o atalho para o painel.
 */
export function PaginaObjetoDetalhe() {
  const { id } = useParams()
  const { sessao, ehAdmin } = useAuth()
  const { data: item, isLoading, isError, refetch } = useItem(id)
  const { data: config } = useConfiguracoes()
  const { data: categorias } = useCategorias()
  // O histórico só é buscado para o autor do registro.
  const historico = useHistorico('item', id, Boolean(item?.eh_autor))
  useTituloPagina(item?.titulo ?? 'Objeto')

  if (isLoading) return <Carregando />
  if (isError)
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EstadoErro aoTentarNovamente={() => refetch()} />
      </div>
    )
  if (!item) return <PaginaNaoEncontrada />

  // Campos específicos da categoria que foram preenchidos (em encontrados o banco já os esconde).
  const camposExtras = categorias?.find((c) => c.id === item.categoria_id)?.campos_extras ?? []
  const extras = camposExtras.filter((c) => item.dados_extras[c.chave])
  const ehEncontrado = item.tipo === 'encontrado'

  return (
    <div className="mx-auto max-w-6xl space-y-4 px-4 py-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/objetos">
          <ArrowLeft /> Voltar para a busca
        </Link>
      </Button>

      {/* Aviso só para o autor: por que o registro ainda não está público (moderação, rejeição...) */}
      {item.eh_autor && item.status !== 'publicado' && (
        <Alert variant={item.status === 'rejeitado' ? 'destructive' : 'info'}>
          <Info />
          <AlertTitle>Situação do seu registro: {STATUS_ITEM[item.status].rotulo}</AlertTitle>
          <AlertDescription>
            <p>{STATUS_ITEM[item.status].descricao}</p>
            {item.motivo_status && (
              <p>
                <strong>Motivo:</strong> {item.motivo_status}
              </p>
            )}
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <div className="space-y-4">
          <div className="space-y-2">
            <Galeria caminhos={item.imagens} titulo={item.titulo} icone={item.categoria_icone} />
            <CreditoFotos caminhos={item.imagens} />
          </div>
          <CartaoSecretaria className="hidden lg:block" />
        </div>

        <div className="space-y-5">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <SeloTipo tipo={item.tipo} />
              <SeloStatus status={item.status} />
            </div>
            <h1 className="text-3xl leading-tight sm:text-4xl">{item.titulo}</h1>
            <p className="whitespace-pre-line text-foreground/90">{item.descricao_publica}</p>
          </div>

          <dl className="grid gap-4 sm:grid-cols-2">
            <Dado icone={<Tag className="size-4" />} rotulo="Categoria">
              {item.categoria_nome}
            </Dado>
            <Dado icone={<Palette className="size-4" />} rotulo="Cor">
              {rotuloCor(item.cor)}
            </Dado>
            <Dado icone={<MapPin className="size-4" />} rotulo={ehEncontrado ? 'Encontrado em' : 'Perdido em'}>
              {item.local_nome}
              {item.local_detalhe && <span className="block text-sm text-muted-foreground">{item.local_detalhe}</span>}
            </Dado>
            <Dado icone={<CalendarDays className="size-4" />} rotulo="Data aproximada">
              {formatarData(item.data_ocorrencia)}
            </Dado>
            {item.marca && (
              <Dado icone={<Tag className="size-4" />} rotulo="Marca">
                {item.marca}
              </Dado>
            )}
            {extras.map((c) => (
              <Dado key={c.chave} icone={<Tag className="size-4" />} rotulo={c.rotulo}>
                {item.dados_extras[c.chave]}
              </Dado>
            ))}
          </dl>
          <p className="text-sm text-muted-foreground">
            {item.publicado_em
              ? `Publicado em ${formatarData(item.publicado_em)}`
              : `Registrado em ${formatarData(item.criado_em)}`}
          </p>

          {item.eh_autor && <AcoesAutor id={item.id} tipo={item.tipo} status={item.status} />}
          {ehAdmin && (
            <Button asChild variant="secondary" size="sm">
              <Link to={`/admin/objetos/${item.id}`}>
                <Settings2 /> Gerenciar na administração
              </Link>
            </Button>
          )}

          {/* Próximo passo: pedir a recuperação (objeto encontrado) ou avisar que achou (objeto perdido) */}
          <Card className="bg-accent/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <ShieldCheck className="size-5 text-marca" aria-hidden="true" />
                {ehEncontrado ? 'É seu? Veja como recuperar' : 'Encontrou este objeto?'}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {ehEncontrado ? (
                <>
                  <p>
                    Alguns detalhes ficam ocultos para proteger o verdadeiro dono. Para recuperar, você precisará
                    informar características que só o dono conhece. A administração confere antes da entrega.
                  </p>
                  {config && (
                    <p>
                      <strong>Local de retirada:</strong> {config.local_retirada}. {config.instrucoes_retirada}
                    </p>
                  )}
                  {item.status === 'em_devolucao' ? (
                    <p className="font-medium">Um pedido para este objeto já foi aprovado e aguarda a retirada.</p>
                  ) : item.eh_autor ? null : sessao ? (
                    <Button asChild>
                      <Link to={`/objetos/${item.id}/solicitar`}>Pedir recuperação</Link>
                    </Button>
                  ) : (
                    <Button asChild variant="outline">
                      <Link to={`/entrar?redirecionar=${encodeURIComponent(`/objetos/${item.id}/solicitar`)}`}>
                        Entrar para pedir a recuperação
                      </Link>
                    </Button>
                  )}
                </>
              ) : (
                <>
                  <p>
                    Entregue o objeto na {config?.local_retirada ?? 'secretaria'} e registre-o como encontrado na
                    plataforma.
                  </p>
                  {sessao ? (
                    <Button asChild size="sm">
                      <Link to="/objetos/novo?tipo=encontrado">Registrar objeto encontrado</Link>
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="outline">
                      <Link to="/entrar">Entrar para registrar</Link>
                    </Button>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          {!ehEncontrado && sessao && !ehAdmin && !item.eh_autor && (
            <IniciarConversa
              itemId={item.id}
              titulo="Acho que encontrei"
              descricao="Viu este objeto ou acha que está com ele? Mande uma mensagem para quem perdeu, sem trocar contatos pessoais."
              placeholder="Ex.: Vi um parecido no auditório ontem, depois da palestra."
            />
          )}

          <CartaoSecretaria className="lg:hidden" />

          {sessao && !item.eh_autor && (item.status === 'publicado' || item.status === 'em_devolucao') && (
            <DialogoDenuncia itemId={item.id} />
          )}

          {item.eh_autor && item.tipo === 'perdido' && item.status === 'publicado' && (
            <Correspondencias itemId={item.id} tipo="perdido" />
          )}

          {item.eh_autor && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Histórico do seu registro</CardTitle>
              </CardHeader>
              <CardContent>
                {historico.data ? <LinhaDoTempo entidade="item" eventos={historico.data} /> : <Carregando />}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
