/**
 * Canais oficiais da secretaria (local, horário, telefone, e-mail e endereço), lidos das configurações.
 * Todo contato sobre objetos passa pela secretaria: não existe contato direto entre usuários.
 */
import type { ReactNode } from 'react'
import { Clock, DoorOpen, ExternalLink, Mail, MapPin, Phone } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useConfiguracoes } from './use-configuracoes'

function Linha({ icone, rotulo, children }: { icone: ReactNode; rotulo: string; children: ReactNode }) {
  return (
    <li className="flex gap-2.5">
      <span className="mt-0.5 text-muted-foreground" aria-hidden="true">
        {icone}
      </span>
      <span className="min-w-0 break-words">
        <span className="sr-only">{rotulo}: </span>
        {children}
      </span>
    </li>
  )
}

/** Lista de contatos da secretaria. Campos não preenchidos pela administração não aparecem. */
export function ContatoSecretaria({ className }: { className?: string }) {
  const { data: config } = useConfiguracoes()
  if (!config) return null
  // Bancos ainda sem a migração de contato não trazem estas colunas: trata como vazias.
  const telefone = config.contato_telefone ?? ''
  const telefoneDiscavel = telefone.replace(/[^0-9+]/g, '')
  const endereco = config.endereco ?? ''
  const mapa = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    [config.nome_instituicao, endereco].filter(Boolean).join(', '),
  )}`
  return (
    <ul className={cn('grid gap-2.5 text-sm', className)}>
      <Linha icone={<DoorOpen className="size-4" />} rotulo="Local de atendimento">
        {config.local_retirada}
      </Linha>
      {config.horario_atendimento && (
        <Linha icone={<Clock className="size-4" />} rotulo="Horário de atendimento">
          {config.horario_atendimento}
        </Linha>
      )}
      {telefone && (
        <Linha icone={<Phone className="size-4" />} rotulo="Telefone">
          <a href={`tel:${telefoneDiscavel}`} className="underline-offset-4 hover:underline">
            {telefone}
          </a>
        </Linha>
      )}
      {config.contato_email && (
        <Linha icone={<Mail className="size-4" />} rotulo="E-mail">
          <a href={`mailto:${config.contato_email}`} className="underline-offset-4 hover:underline">
            {config.contato_email}
          </a>
        </Linha>
      )}
      {endereco && (
        <Linha icone={<MapPin className="size-4" />} rotulo="Endereço">
          {endereco}{' '}
          <a
            href={mapa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-medium whitespace-nowrap text-marca underline-offset-4 hover:underline"
          >
            Ver no mapa <ExternalLink className="size-3.5" aria-hidden="true" />
            <span className="sr-only"> (abre em nova aba)</span>
          </a>
        </Linha>
      )}
    </ul>
  )
}

/** Cartão "Fale com a secretaria", usado nas páginas de objeto e na página inicial. */
export function CartaoSecretaria({ className }: { className?: string }) {
  return (
    <section aria-labelledby="titulo-secretaria" className={cn('rounded-lg border bg-superficie p-5', className)}>
      <h2 id="titulo-secretaria" className="text-base">
        Fale com a secretaria
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Dúvidas, entregas e retiradas são sempre tratadas pela secretaria. Não há contato direto entre alunos.
      </p>
      <ContatoSecretaria />
    </section>
  )
}
