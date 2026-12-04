/**
 * Pedido de recuperação de um objeto encontrado: justificativa e características não publicadas.
 */
import { useRef, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoVazio } from '@/components/common/estados'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useItem } from '@/features/itens/consultas'
import { esquemaSolicitacao, type DadosSolicitacao } from '@/features/solicitacoes/esquemas'
import { mensagemErro } from '@/lib/erros'
import { formatarData } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import { PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

/**
 * Pedido de recuperação de um objeto encontrado. A pessoa explica por que é dela e descreve detalhes
 * que não aparecem no anúncio; a secretaria compara com as características ocultas.
 */
export function PaginaSolicitarRecuperacao() {
  useTituloPagina('Pedir recuperação')
  const { id } = useParams()
  const navegar = useNavigate()
  const queryClient = useQueryClient()
  const item = useItem(id)
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const enviando = useRef(false) // trava contra clique duplo (enviaria dois pedidos)
  const { register, handleSubmit, control, formState } = useForm<DadosSolicitacao>({
    resolver: zodResolver(esquemaSolicitacao),
    defaultValues: { justificativa: '', caracteristicas: '', confirmacao: false },
  })

  const enviar = useMutation({
    mutationFn: (d: DadosSolicitacao) =>
      chamarRpc('solicitar_recuperacao', {
        p_item: id!,
        p_justificativa: d.justificativa.trim(),
        p_caracteristicas: d.caracteristicas.trim(),
      }),
    onSuccess: (novoId) => {
      queryClient.invalidateQueries({ queryKey: ['solicitacoes'] })
      toast.success('Pedido enviado! Acompanhe a análise por aqui.')
      navegar(`/minhas-solicitacoes/${novoId}`, { replace: true })
    },
    // Só libera um novo envio se este falhar; após o sucesso a página é trocada.
    onError: (e) => {
      enviando.current = false
      setErroGeral(mensagemErro(e))
    },
  })

  if (item.isLoading) return <Carregando />
  if (!item.data) return <PaginaNaoEncontrada />
  const i = item.data
  // Só dá para pedir objetos encontrados e disponíveis, e nunca o próprio registro.
  if (i.tipo !== 'encontrado' || i.status !== 'publicado' || i.eh_autor) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EstadoVazio
          titulo="Este objeto não aceita pedidos de recuperação"
          descricao={
            i.eh_autor ? 'Você registrou este objeto.' : 'Ele não está disponível para recuperação no momento.'
          }
          acao={
            <Button asChild variant="outline">
              <Link to={`/objetos/${i.id}`}>Voltar ao objeto</Link>
            </Button>
          }
        />
      </div>
    )
  }

  const erros = formState.errors
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <CabecalhoPagina
        titulo="Pedir recuperação"
        descricao={
          <>
            Objeto:{' '}
            <Link to={`/objetos/${i.id}`} className="text-marca underline underline-offset-4">
              {i.titulo}
            </Link>{' '}
            · encontrado em {i.local_nome}, {formatarData(i.data_ocorrencia)}
          </>
        }
      />
      <Alert variant="info">
        <ShieldCheck />
        <AlertTitle>Como funciona a verificação</AlertTitle>
        <AlertDescription>
          <p>
            Descreva detalhes que <strong>não aparecem no anúncio</strong> e que só o dono saberia. A administração
            compara com as características registradas. A entrega só acontece pessoalmente, após a aprovação.
          </p>
        </AlertDescription>
      </Alert>
      <form
        noValidate
        className="grid gap-5"
        onSubmit={handleSubmit((d) => {
          if (enviando.current) return
          enviando.current = true
          setErroGeral(null)
          enviar.mutate(d)
        })}
      >
        {erroGeral && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{erroGeral}</AlertDescription>
          </Alert>
        )}
        <Campo
          id="justificativa"
          rotulo="Por que você acredita que o objeto é seu?"
          obrigatorio
          erro={erros.justificativa?.message}
          descricao="Ex.: quando e onde perdeu, há quanto tempo tem o objeto."
        >
          {(p) => <Textarea {...p} rows={3} maxLength={1000} {...register('justificativa')} />}
        </Campo>
        <Campo
          id="caracteristicas"
          rotulo="Características que só o dono conhece"
          obrigatorio
          erro={erros.caracteristicas?.message}
          descricao="Ex.: marca, adesivos, arranhões, o que tinha dentro, nome escrito."
        >
          {(p) => <Textarea {...p} rows={4} maxLength={1000} {...register('caracteristicas')} />}
        </Campo>
        <div className="grid gap-2">
          <div className="flex items-start gap-3">
            <Controller
              control={control}
              name="confirmacao"
              render={({ field }) => (
                <Checkbox
                  id="confirmacao"
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                  aria-invalid={Boolean(erros.confirmacao)}
                  aria-describedby={erros.confirmacao ? 'confirmacao-erro' : undefined}
                />
              )}
            />
            <Label htmlFor="confirmacao" className="block leading-snug font-normal">
              Declaro que as informações são verdadeiras. Sei que pedidos falsos podem ser comunicados à direção da
              escola.
            </Label>
          </div>
          {erros.confirmacao && (
            <p id="confirmacao-erro" className="text-sm font-medium text-destructive">
              {erros.confirmacao.message}
            </p>
          )}
        </div>
        <Button type="submit" size="lg" className="w-fit" disabled={enviar.isPending}>
          {enviar.isPending ? 'Enviando…' : 'Enviar pedido'}
        </Button>
      </form>
    </div>
  )
}
