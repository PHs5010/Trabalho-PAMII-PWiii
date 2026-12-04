/**
 * Criação de conta com e-mail institucional. Nome e vínculo vão como metadados; o papel
 * nunca é enviado pelo navegador (o banco sempre cria "usuario").
 */
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate } from 'react-router-dom'
import { CircleAlert, MailCheck } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { InputSenha } from '@/components/ui/input-senha'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { useAuth } from '@/features/auth/contexto'
import { esquemaCadastro, type DadosCadastro } from '@/features/auth/esquemas'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { mensagemErro } from '@/lib/erros'
import { modoDemonstracao, obterSupabase } from '@/lib/supabase'
import { MolduraAuth } from './moldura-auth'

/**
 * Criação de conta. O banco confere se o e-mail é do domínio da escola (configurado pela administração)
 * e cria o perfil sozinho, por um trigger; o nome e o vínculo vão junto no cadastro.
 */
export function PaginaCadastro() {
  const { sessao } = useAuth()
  const { data: config } = useConfiguracoes()
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const [emailEnviado, setEmailEnviado] = useState<string | null>(null)
  const { register, handleSubmit, control, formState } = useForm<DadosCadastro>({
    resolver: zodResolver(esquemaCadastro),
    defaultValues: { vinculo: 'aluno', aceite: false as unknown as true },
  })

  if (sessao) return <Navigate to="/" replace /> // quem já entrou não precisa se cadastrar

  const dominios = config?.dominios_permitidos ?? []
  const erros = formState.errors

  // Cria a conta no serviço de login do Supabase. O link do e-mail de confirmação volta para /entrar.
  const enviar = handleSubmit(async (dados) => {
    setErroGeral(null)
    const valores = esquemaCadastro.parse(dados)
    const { data, error } = await obterSupabase().auth.signUp({
      email: valores.email,
      password: valores.senha,
      options: {
        data: { nome: valores.nome, vinculo: valores.vinculo },
        emailRedirectTo: `${window.location.origin}/entrar`,
      },
    })
    if (error) return setErroGeral(mensagemErro(error))
    // Com confirmação de e-mail ativa, não há sessão até a pessoa clicar no link.
    if (!data.session) setEmailEnviado(valores.email)
  })

  if (emailEnviado) {
    return (
      <MolduraAuth titulo="Confirme seu e-mail">
        <div className="flex flex-col items-center gap-4 text-center">
          <MailCheck className="size-12 text-marca" aria-hidden="true" />
          <p role="status">
            Se o endereço <strong>{emailEnviado}</strong> puder ser cadastrado, você receberá um link de confirmação.
            Abra o e-mail e clique no link para ativar sua conta.
          </p>
          <p className="text-sm text-muted-foreground">
            Não recebeu? Verifique a caixa de spam ou aguarde alguns minutos.
          </p>
          <Button asChild variant="outline">
            <Link to="/entrar">Ir para o login</Link>
          </Button>
        </div>
      </MolduraAuth>
    )
  }

  return (
    <MolduraAuth
      titulo="Criar conta"
      descricao={
        dominios.length > 0 ? (
          <>Use seu e-mail institucional ({dominios.map((d) => `@${d}`).join(', ')}).</>
        ) : (
          'Preencha seus dados para acessar a plataforma.'
        )
      }
      rodape={
        <>
          Já tem conta?{' '}
          <Link to="/entrar" className="font-medium text-marca underline-offset-4 hover:underline">
            Entrar
          </Link>
        </>
      }
    >
      <form onSubmit={enviar} noValidate className="grid gap-4">
        {erroGeral && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{erroGeral}</AlertDescription>
          </Alert>
        )}
        <Campo id="nome" rotulo="Nome" obrigatorio erro={erros.nome?.message}>
          {(p) => <Input {...p} autoComplete="name" {...register('nome')} />}
        </Campo>
        <Campo id="email" rotulo="E-mail institucional" obrigatorio erro={erros.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" inputMode="email" {...register('email')} />}
        </Campo>
        <Campo id="vinculo" rotulo="Vínculo com a escola" obrigatorio erro={erros.vinculo?.message}>
          {(p) => (
            <SelectNativo {...p} {...register('vinculo')}>
              <option value="aluno">Aluno(a)</option>
              <option value="funcionario">Funcionário(a) ou professor(a)</option>
            </SelectNativo>
          )}
        </Campo>
        <Campo
          id="senha"
          rotulo="Senha"
          obrigatorio
          erro={erros.senha?.message}
          descricao="Mínimo de 8 caracteres, com letras e números."
        >
          {(p) => <InputSenha {...p} autoComplete="new-password" {...register('senha')} />}
        </Campo>
        <Campo id="confirmacao" rotulo="Confirme a senha" obrigatorio erro={erros.confirmacao?.message}>
          {(p) => <InputSenha {...p} autoComplete="new-password" {...register('confirmacao')} />}
        </Campo>
        <div className="grid gap-2">
          <div className="flex items-start gap-3">
            <Controller
              control={control}
              name="aceite"
              render={({ field }) => (
                <Checkbox
                  id="aceite"
                  checked={field.value === true}
                  onCheckedChange={(v) => field.onChange(v === true)}
                  aria-invalid={Boolean(erros.aceite)}
                  aria-describedby={erros.aceite ? 'aceite-erro' : undefined}
                />
              )}
            />
            <Label htmlFor="aceite" className="block leading-snug font-normal">
              Li e concordo com os{' '}
              <Link to="/termos" target="_blank" className="text-marca underline underline-offset-4">
                termos de uso
              </Link>{' '}
              e a{' '}
              <Link to="/privacidade" target="_blank" className="text-marca underline underline-offset-4">
                política de privacidade
              </Link>
              .
            </Label>
          </div>
          {erros.aceite && (
            <p id="aceite-erro" className="text-sm font-medium text-destructive">
              {erros.aceite.message}
            </p>
          )}
        </div>
        {modoDemonstracao && (
          <p className="text-sm text-muted-foreground">
            Na demonstração não há envio de e-mail: a conta é confirmada automaticamente.
          </p>
        )}
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Criando conta…' : 'Criar conta'}
        </Button>
      </form>
    </MolduraAuth>
  )
}
