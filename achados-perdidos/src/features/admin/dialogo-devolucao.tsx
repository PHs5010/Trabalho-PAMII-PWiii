/**
 * Registro da devolução: confirma a entrega de um pedido aprovado ou uma devolução
 * presencial (sem pedido), que exige o nome de quem recebeu.
 */
import { useState } from 'react'
import { PackageCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { hojeISO } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { useAcaoAdmin } from './use-acao-admin'

type Props = {
  itemId: string
  dataMinima: string
  /** Pedido aprovado ligado à devolução; sem ele, é devolução presencial e exige o nome de quem recebeu. */
  solicitacaoId?: string
  nomeRecebedor?: string
}

export function DialogoDevolucao({ itemId, dataMinima, solicitacaoId, nomeRecebedor }: Props) {
  const [aberto, setAberto] = useState(false)
  const [data, setData] = useState(hojeISO())
  const [recebedor, setRecebedor] = useState('')
  const [observacoes, setObservacoes] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const acao = useAcaoAdmin(
    () =>
      chamarRpc('confirmar_devolucao', {
        p_item: itemId,
        p_data_devolucao: data,
        p_solicitacao: solicitacaoId ?? null,
        p_recebedor_nome: solicitacaoId ? null : recebedor.trim(),
        p_observacoes: observacoes.trim() || null,
      }),
    'Devolução registrada.',
  )

  async function confirmar() {
    if (!data || data > hojeISO() || data < dataMinima) return setErro('Informe uma data válida.')
    if (!solicitacaoId && recebedor.trim().length < 2) return setErro('Informe o nome de quem recebeu o objeto.')
    setErro(null)
    try {
      await acao.executar(undefined)
      setAberto(false)
    } catch {
      /* mensagem exibida pelo toast */
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button variant={solicitacaoId ? 'default' : 'outline'}>
          <PackageCheck /> {solicitacaoId ? 'Confirmar entrega' : 'Registrar devolução presencial'}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{solicitacaoId ? 'Confirmar a entrega do objeto' : 'Devolução presencial'}</DialogTitle>
        <DialogDescription>
          {solicitacaoId
            ? `Confirme somente após entregar o objeto pessoalmente a ${nomeRecebedor ?? 'o solicitante'}, conferindo a identificação.`
            : 'Use quando o dono retirou o objeto sem pedido pela plataforma. Os pedidos em andamento serão encerrados.'}
        </DialogDescription>
        <Campo id="data-devolucao" rotulo="Data da entrega" obrigatorio>
          {(p) => (
            <Input
              {...p}
              type="date"
              min={dataMinima}
              max={hojeISO()}
              value={data}
              onChange={(e) => setData(e.target.value)}
            />
          )}
        </Campo>
        {!solicitacaoId && (
          <Campo
            id="recebedor"
            rotulo="Nome de quem recebeu"
            obrigatorio
            descricao="Nome e turma, se aluno. Não registre documentos."
          >
            {(p) => <Input {...p} maxLength={100} value={recebedor} onChange={(e) => setRecebedor(e.target.value)} />}
          </Campo>
        )}
        <Campo id="obs-devolucao" rotulo="Observações (opcional)">
          {(p) => (
            <Textarea
              {...p}
              rows={2}
              maxLength={500}
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
            />
          )}
        </Campo>
        {erro && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erro}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={acao.isPending}>
            {acao.isPending ? 'Salvando…' : 'Confirmar devolução'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
