/**
 * Perfil: dados pessoais, troca de senha e direitos de titular (baixar ou excluir os próprios dados).
 */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router-dom'
import { Download, Trash2 } from 'lucide-react'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation } from '@tanstack/react-query'
import { toast } from 'sonner'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Checkbox } from '@/components/ui/checkbox'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { InputSenha } from '@/components/ui/input-senha'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { useAuth } from '@/features/auth/contexto'
import { esquemaNovaSenha, esquemaPerfil, type DadosNovaSenha, type DadosPerfil } from '@/features/auth/esquemas'
import { baixarArquivo } from '@/lib/csv'
import { mensagemErro } from '@/lib/erros'
import { chamarRpc } from '@/lib/rpc'
import { obterSupabase } from '@/lib/supabase'
import type { Perfil } from '@/types/database'

/**
 * Nome, vínculo e turma. Grava direto na tabela `perfis`: o banco só deixa a pessoa mudar a própria
 * linha e só essas colunas (o papel de administrador, por exemplo, nunca pode ser alterado daqui).
 */
function FormularioDados({ perfil }: { perfil: Perfil }) {
  const { recarregarPerfil } = useAuth()
  const { register, handleSubmit, formState } = useForm<DadosPerfil>({
    resolver: zodResolver(esquemaPerfil),
    defaultValues: { nome: perfil.nome, vinculo: perfil.vinculo, turma: perfil.turma ?? '' },
  })
  const salvar = useMutation({
    mutationFn: async (dados: DadosPerfil) => {
      const v = esquemaPerfil.parse(dados)
      const { error } = await obterSupabase()
        .from('perfis')
        .update({ nome: v.nome, vinculo: v.vinculo, turma: v.turma || null })
        .eq('id', perfil.id)
      if (error) throw error
    },
    onSuccess: async () => {
      await recarregarPerfil()
      toast.success('Dados atualizados.')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })

  return (
    <form onSubmit={handleSubmit((d) => salvar.mutate(d))} noValidate className="grid gap-4">
      <Campo id="nome" rotulo="Nome" erro={formState.errors.nome?.message}>
        {(p) => <Input {...p} autoComplete="name" {...register('nome')} />}
      </Campo>
      <Campo id="vinculo" rotulo="Vínculo com a escola">
        {(p) => (
          <SelectNativo {...p} {...register('vinculo')}>
            <option value="aluno">Aluno(a)</option>
            <option value="funcionario">Funcionário(a) ou professor(a)</option>
          </SelectNativo>
        )}
      </Campo>
      <Campo
        id="turma"
        rotulo="Turma (opcional)"
        erro={formState.errors.turma?.message}
        descricao="Ajuda a secretaria a localizar você na entrega."
      >
        {(p) => <Input {...p} placeholder="Ex.: 2º A Informática" {...register('turma')} />}
      </Campo>
      <Button type="submit" className="w-fit" disabled={salvar.isPending}>
        {salvar.isPending ? 'Salvando…' : 'Salvar dados'}
      </Button>
    </form>
  )
}

/** Liga ou desliga os avisos por e-mail (salva na hora). */
/** Liga ou desliga os avisos por e-mail (os avisos dentro do site continuam sempre). */
function AvisosEmail({ perfil }: { perfil: Perfil }) {
  const { recarregarPerfil } = useAuth()
  const salvar = useMutation({
    mutationFn: async (ligado: boolean) => {
      const { error } = await obterSupabase().from('perfis').update({ avisos_email: ligado }).eq('id', perfil.id)
      if (error) throw error
      return ligado
    },
    onSuccess: async (ligado) => {
      await recarregarPerfil()
      toast.success(ligado ? 'Você vai receber os avisos por e-mail.' : 'Avisos por e-mail desligados.')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Avisos por e-mail</CardTitle>
        <CardDescription>
          Pedido aprovado, informações pedidas pela secretaria, nova mensagem numa conversa e objeto parecido com o seu.
          Os avisos continuam aparecendo no sino do site.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-3">
        <Checkbox
          id="avisos-email"
          checked={perfil.avisos_email}
          disabled={salvar.isPending}
          onCheckedChange={(v) => salvar.mutate(v === true)}
        />
        <Label htmlFor="avisos-email" className="font-normal">
          Receber avisos importantes no meu e-mail
        </Label>
      </CardContent>
    </Card>
  )
}

/** Troca de senha, feita pelo serviço de login do Supabase. */
function FormularioSenha() {
  const { register, handleSubmit, formState, reset } = useForm<DadosNovaSenha>({
    resolver: zodResolver(esquemaNovaSenha),
  })
  const alterar = useMutation({
    mutationFn: async ({ senha }: DadosNovaSenha) => {
      const { error } = await obterSupabase().auth.updateUser({ password: senha })
      if (error) throw error
    },
    onSuccess: () => {
      reset({ senha: '', confirmacao: '' })
      toast.success('Senha alterada.')
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })
  return (
    <form onSubmit={handleSubmit((d) => alterar.mutate(d))} noValidate className="grid gap-4">
      <Campo
        id="nova-senha"
        rotulo="Nova senha"
        erro={formState.errors.senha?.message}
        descricao="Mínimo de 8 caracteres, com letras e números."
      >
        {(p) => <InputSenha {...p} autoComplete="new-password" {...register('senha')} />}
      </Campo>
      <Campo id="confirmar-senha" rotulo="Confirme a nova senha" erro={formState.errors.confirmacao?.message}>
        {(p) => <InputSenha {...p} autoComplete="new-password" {...register('confirmacao')} />}
      </Campo>
      <Button type="submit" variant="outline" className="w-fit" disabled={alterar.isPending}>
        {alterar.isPending ? 'Alterando…' : 'Alterar senha'}
      </Button>
    </form>
  )
}

/**
 * Direitos da LGPD: baixar uma cópia de todos os seus dados (arquivo JSON) e excluir a conta.
 * A exclusão pede que a pessoa digite uma frase de confirmação, para não acontecer por engano.
 */
function MeusDados() {
  const { sair } = useAuth()
  const navegar = useNavigate()
  const [confirmacao, setConfirmacao] = useState('')
  const [aberto, setAberto] = useState(false)
  const exportar = useMutation({
    mutationFn: () => chamarRpc('exportar_meus_dados'),
    onSuccess: (dados) =>
      baixarArquivo(JSON.stringify(dados, null, 2), 'meus-dados-achados-e-perdidos.json', 'application/json'),
    onError: (e) => toast.error(mensagemErro(e)),
  })
  const excluir = useMutation({
    mutationFn: () => chamarRpc('excluir_minha_conta', { p_confirmacao: confirmacao.trim() }),
    onSuccess: async () => {
      await sair()
      toast.success('Sua conta foi excluída e seus dados pessoais foram removidos.')
      navegar('/', { replace: true })
    },
    onError: (e) => toast.error(mensagemErro(e)),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle>Seus dados (LGPD)</CardTitle>
        <CardDescription>
          Você pode baixar uma cópia dos seus dados ou excluir sua conta a qualquer momento.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-3">
        <Button variant="outline" onClick={() => exportar.mutate()} disabled={exportar.isPending}>
          <Download /> {exportar.isPending ? 'Gerando…' : 'Baixar meus dados'}
        </Button>
        <Dialog
          open={aberto}
          onOpenChange={(a) => {
            setAberto(a)
            setConfirmacao('')
          }}
        >
          <DialogTrigger asChild>
            <Button variant="ghost" className="text-destructive">
              <Trash2 /> Excluir minha conta
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Excluir sua conta?</DialogTitle>
            <DialogDescription asChild>
              <div className="space-y-2">
                <p>
                  Seu nome, e-mail e turma serão apagados e você não poderá mais entrar com esta conta. Pedidos em
                  andamento serão encerrados e seus anúncios de objetos perdidos sairão do ar.
                </p>
                <p>
                  Objetos que você encontrou continuam com a escola, e o histórico de devoluções é mantido sem
                  identificar você. <strong>Esta ação não pode ser desfeita.</strong>
                </p>
              </div>
            </DialogDescription>
            <Campo id="confirmar-exclusao" rotulo="Digite EXCLUIR para confirmar">
              {(p) => (
                <Input {...p} value={confirmacao} autoComplete="off" onChange={(e) => setConfirmacao(e.target.value)} />
              )}
            </Campo>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="outline" onClick={() => setAberto(false)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                disabled={confirmacao.trim() !== 'EXCLUIR' || excluir.isPending}
                onClick={() => excluir.mutate()}
              >
                {excluir.isPending ? 'Excluindo…' : 'Excluir definitivamente'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}

export function PaginaPerfil() {
  const { perfil } = useAuth()
  if (!perfil) return null
  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <CabecalhoPagina
        titulo="Meu perfil"
        descricao="Seus dados ficam visíveis somente para você e para a administração da escola."
      />
      <Card>
        <CardHeader>
          <CardTitle>Conta</CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-2">
            {perfil.email}
            {perfil.papel === 'admin' && <Badge variant="info">Administração</Badge>}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FormularioDados perfil={perfil} />
        </CardContent>
      </Card>
      <AvisosEmail perfil={perfil} />
      <Card>
        <CardHeader>
          <CardTitle>Senha</CardTitle>
        </CardHeader>
        <CardContent>
          <FormularioSenha />
        </CardContent>
      </Card>
      <MeusDados />
    </div>
  )
}
