/**
 * Administração › Conversa: leitura completa (inclusive mensagens ocultas), participantes,
 * denúncias e ações de moderação (ocultar mensagem, arquivar denúncias, bloquear conversa).
 */
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Ban, CheckCheck } from 'lucide-react'
import { DialogoMotivo } from '@/components/common/dialogo-motivo'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useAcaoAdmin } from '@/features/admin/use-acao-admin'
import { Chat } from '@/features/conversas/chat'
import { ROTULO_SITUACAO } from '@/features/conversas/rotulos'
import { useConversa } from '@/features/conversas/consultas'
import { formatarDataHora } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

/** Como cada situação de denúncia aparece na tela. */
const STATUS_DENUNCIA = { aberta: 'Aberta', procedente: 'Procedente', improcedente: 'Arquivada' } as const

/**
 * Conversa vista pela secretaria: nome completo e e-mail dos participantes, mensagens ocultas,
 * denúncias e as ações de bloquear a conversa ou arquivar as denúncias.
 */
export function PaginaAdminConversa() {
  const { id } = useParams()
  const consulta = useConversa(id)
  const c = consulta.data
  useTituloPagina(c ? `Conversa: ${c.item.titulo}` : 'Conversa')
  // Bloquear impede novas mensagens e avisa os dois; exige motivo, que vai para a auditoria.
  const bloquear = useAcaoAdmin(
    (motivo: string) => chamarRpc('bloquear_conversa', { p_id: id!, p_motivo: motivo }),
    'Conversa bloqueada. Os dois participantes foram avisados.',
  )
  // Arquivar as denúncias quando a secretaria conclui que não houve problema.
  const dispensar = useAcaoAdmin(
    () => chamarRpc('dispensar_denuncias_conversa', { p_id: id! }),
    'Denúncias arquivadas.',
  )

  if (consulta.isPending) return <Carregando />
  if (consulta.isError) return <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
  if (!c?.administracao) return <PaginaNaoEncontrada />
  const adm = c.administracao
  const abertas = adm.denuncias.filter((d) => d.status === 'aberta')

  return (
    <div className="space-y-6">
      <Button asChild variant="ghost" size="sm" className="-ml-2">
        <Link to="/admin/conversas">
          <ArrowLeft /> Conversas
        </Link>
      </Button>
      <div className="flex flex-col gap-3 border-b pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <Badge variant={c.situacao === 'aberta' ? 'info' : 'outline'}>{ROTULO_SITUACAO[c.situacao]}</Badge>
          <h1 className="text-3xl leading-tight">Conversa sobre {c.item.titulo}</h1>
          <p className="text-sm text-muted-foreground">
            Iniciada em {formatarDataHora(c.criado_em)} ·{' '}
            <Link to={`/admin/objetos/${c.item.id}`} className="text-marca underline-offset-4 hover:underline">
              Ver o objeto
            </Link>
          </p>
          {c.motivo_status && <p className="text-sm">Motivo: {c.motivo_status}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {abertas.length > 0 && (
            <ConfirmarAcao
              gatilho={
                <Button variant="outline" disabled={dispensar.isPending}>
                  <CheckCheck /> Arquivar denúncias
                </Button>
              }
              titulo="Arquivar as denúncias abertas?"
              descricao="Use quando as mensagens denunciadas não violam as regras. Nada é ocultado e fica registrado na auditoria."
              rotuloConfirmar="Arquivar"
              aoConfirmar={() => dispensar.executar(undefined).catch(() => undefined)}
            />
          )}
          {adm.status_registrado !== 'bloqueada' && (
            <DialogoMotivo
              gatilho={
                <Button variant="destructive">
                  <Ban /> Bloquear conversa
                </Button>
              }
              titulo="Bloquear conversa"
              descricao="Ninguém poderá enviar novas mensagens e os dois participantes recebem um aviso com o motivo."
              rotuloConfirmar="Bloquear"
              destrutivo
              ocupado={bloquear.isPending}
              aoConfirmar={(motivo) => bloquear.executar(motivo)}
            />
          )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Mensagens</CardTitle>
          </CardHeader>
          <CardContent>
            <Chat conversa={c} />
          </CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Participantes</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {(
                [
                  ['Autor do anúncio (balões à direita)', adm.autor],
                  ['Quem escreveu para o autor', adm.interessado],
                ] as const
              ).map(([papel, p]) => (
                <div key={p.id}>
                  <p className="text-xs text-muted-foreground">{papel}</p>
                  <p className="font-medium">{p.nome}</p>
                  <p className="text-muted-foreground">
                    {[p.email, p.turma].filter(Boolean).join(' · ') || 'Sem e-mail ou turma'}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Denúncias</CardTitle>
            </CardHeader>
            <CardContent>
              {adm.denuncias.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nenhuma denúncia nesta conversa.</p>
              ) : (
                <ul className="space-y-3 text-sm">
                  {adm.denuncias.map((d) => (
                    <li key={d.id} className="space-y-1 rounded-lg border p-3">
                      <Badge variant={d.status === 'aberta' ? 'destructive' : 'outline'}>
                        {STATUS_DENUNCIA[d.status]}
                      </Badge>
                      <p>{d.motivo}</p>
                      <p className="text-xs text-muted-foreground">
                        Por {d.denunciante} em {formatarDataHora(d.criado_em)}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
