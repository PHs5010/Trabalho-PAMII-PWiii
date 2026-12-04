/**
 * Conversa protegida entre quem perdeu e quem encontrou.
 *
 * Os participantes veem só o primeiro nome um do outro e podem denunciar qualquer
 * mensagem recebida. A secretaria (perspectiva "admin") lê tudo, inclusive mensagens
 * ocultas, e pode ocultar mensagens.
 */
import { useEffect, useRef } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { EyeOff, Flag } from 'lucide-react'
import { toast } from 'sonner'
import { DialogoMotivo } from '@/components/common/dialogo-motivo'
import { Button } from '@/components/ui/button'
import { mensagemErro } from '@/lib/erros'
import { formatarDataHora } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { cn } from '@/lib/utils'
import type { ConversaDetalhe, MensagemConversa } from '@/types/database'
import { CampoMensagem } from './campo-mensagem'

/** Nome mostrado acima de cada mensagem (só o primeiro nome, que é o que o banco devolve). */
function nomeDoLado(c: ConversaDetalhe, m: MensagemConversa) {
  if (m.minha) return 'Você'
  if (m.lado === 'autor') return c.autor_nome
  if (m.lado === 'interessado') return c.interessado_nome
  return 'Conta removida'
}

/** Lista de mensagens em balões + campo para escrever. Usado pelos alunos e pela secretaria. */
export function Chat({ conversa }: { conversa: ConversaDetalhe }) {
  const queryClient = useQueryClient()
  const admin = conversa.meu_papel === 'admin'
  const fim = useRef<HTMLDivElement>(null)
  const total = conversa.mensagens.length

  // Quando chega mensagem nova, rola a tela até a última.
  useEffect(() => {
    fim.current?.scrollIntoView?.({ block: 'nearest' })
  }, [total])

  const atualizar = () => queryClient.invalidateQueries({ queryKey: ['conversas'] })
  // Enviar: o banco recusa telefone, e-mail e link mesmo que alguém burle o aviso da tela.
  const enviar = useMutation({
    mutationFn: (texto: string) => chamarRpc('enviar_mensagem_conversa', { p_id: conversa.id, p_texto: texto }),
    onSuccess: atualizar,
    onError: (e) => toast.error(mensagemErro(e)),
  })
  // Denunciar uma mensagem recebida: a secretaria é avisada e vê a mensagem destacada.
  const denunciar = useMutation({
    mutationFn: (a: { mensagem: string; motivo: string }) =>
      chamarRpc('denunciar_mensagem', { p_mensagem: a.mensagem, p_motivo: a.motivo }),
    onSuccess: () => {
      atualizar()
      toast.success('Denúncia enviada. A secretaria vai analisar a conversa.')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })
  // Só a secretaria: esconde a mensagem dos alunos (ela continua guardada para a administração).
  const ocultar = useMutation({
    mutationFn: (a: { mensagem: string; motivo: string }) =>
      chamarRpc('ocultar_mensagem', { p_mensagem: a.mensagem, p_motivo: a.motivo }),
    onSuccess: () => {
      atualizar()
      toast.success('Mensagem ocultada. O autor foi avisado.')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })

  // Mensagens com denúncia em aberto ganham uma borda vermelha na visão da secretaria.
  const denunciadas = new Set(
    conversa.administracao?.denuncias.filter((d) => d.status === 'aberta').map((d) => d.mensagem_id),
  )

  return (
    <div className="space-y-4">
      <ol className="space-y-3" aria-label="Mensagens">
        {conversa.mensagens.map((m) => {
          // Como no WhatsApp: as minhas à direita. Para a secretaria, quem registrou o objeto fica à direita.
          const direita = admin ? m.lado === 'autor' : m.minha
          return (
            <li key={m.id} className={cn('flex flex-col gap-1', direita ? 'items-end' : 'items-start')}>
              <div
                className={cn(
                  'max-w-[85%] rounded-2xl px-3 py-2 text-sm shadow-sm',
                  direita ? 'rounded-br-sm bg-primary text-primary-foreground' : 'rounded-bl-sm bg-muted',
                  m.oculta && 'border border-dashed bg-transparent text-muted-foreground shadow-none',
                  denunciadas.has(m.id) && 'ring-2 ring-destructive',
                )}
              >
                <p className="text-xs font-semibold opacity-90">{nomeDoLado(conversa, m)}</p>
                {m.oculta && !admin ? (
                  <p className="flex items-center gap-1 italic">
                    <EyeOff className="size-4" aria-hidden="true" /> Mensagem removida pela secretaria
                  </p>
                ) : (
                  <p className={cn('break-words whitespace-pre-line', m.oculta && 'line-through')}>{m.texto}</p>
                )}
                <p className="mt-1 text-[11px] opacity-90">
                  <time dateTime={m.criado_em}>{formatarDataHora(m.criado_em)}</time>
                  {m.oculta && admin && ' · oculta'}
                  {denunciadas.has(m.id) && ' · denunciada'}
                </p>
              </div>
              {!admin &&
                !m.minha &&
                !m.oculta &&
                m.lado !== 'removido' &&
                (m.denunciei ? (
                  <span className="text-xs text-muted-foreground">Denúncia enviada</span>
                ) : (
                  <DialogoMotivo
                    gatilho={
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-muted-foreground">
                        <Flag className="size-3.5" /> Denunciar
                      </Button>
                    }
                    titulo="Denunciar mensagem"
                    descricao="Conte o que aconteceu (pedido de dinheiro, ofensa, pedido de contato pessoal…). A secretaria vai ler a conversa. A outra pessoa não fica sabendo quem denunciou."
                    rotuloConfirmar="Enviar denúncia"
                    destrutivo
                    ocupado={denunciar.isPending}
                    aoConfirmar={(motivo) => denunciar.mutateAsync({ mensagem: m.id, motivo })}
                  />
                ))}
              {admin && !m.oculta && (
                <DialogoMotivo
                  gatilho={
                    <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">
                      <EyeOff className="size-3.5" /> Ocultar
                    </Button>
                  }
                  titulo="Ocultar mensagem"
                  descricao="A mensagem deixa de aparecer para os participantes e o autor recebe um aviso com o motivo. Fica registrado na auditoria."
                  rotuloConfirmar="Ocultar mensagem"
                  destrutivo
                  ocupado={ocultar.isPending}
                  aoConfirmar={(motivo) => ocultar.mutateAsync({ mensagem: m.id, motivo })}
                />
              )}
            </li>
          )
        })}
      </ol>
      <div ref={fim} />

      {!admin &&
        (conversa.situacao === 'aberta' ? (
          <CampoMensagem
            rotulo="Sua mensagem"
            placeholder="Ex.: Deixei na secretaria hoje no intervalo."
            ocupado={enviar.isPending}
            aoEnviar={async (texto) => {
              try {
                await enviar.mutateAsync(texto)
                return true
              } catch {
                return false
              }
            }}
          />
        ) : (
          <p className="rounded-lg border bg-muted/50 p-3 text-sm text-muted-foreground" role="status">
            {conversa.situacao === 'bloqueada'
              ? `A secretaria bloqueou esta conversa${conversa.motivo_status ? `: ${conversa.motivo_status}` : '.'}`
              : 'Esta conversa foi encerrada e não recebe novas mensagens.'}
          </p>
        ))}
    </div>
  )
}
