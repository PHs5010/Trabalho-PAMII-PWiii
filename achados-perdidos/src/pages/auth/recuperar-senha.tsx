/**
 * Pedido do link de redefinição de senha. A resposta é a mesma exista ou não a conta
 * (não revela quais e-mails estão cadastrados).
 */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link } from 'react-router-dom'
import { CircleAlert, MailCheck } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Input } from '@/components/ui/input'
import { esquemaRecuperar, type DadosRecuperar } from '@/features/auth/esquemas'
import { mensagemErro } from '@/lib/erros'
import { modoDemonstracao, obterSupabase } from '@/lib/supabase'
import { MolduraAuth } from './moldura-auth'

export function PaginaRecuperarSenha() {
  const [enviado, setEnviado] = useState(false)
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<DadosRecuperar>({ resolver: zodResolver(esquemaRecuperar) })

  const enviar = handleSubmit(async ({ email }) => {
    setErroGeral(null)
    const { error } = await obterSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/redefinir-senha`,
    })
    if (error) return setErroGeral(mensagemErro(error))
    setEnviado(true)
  })

  return (
    <MolduraAuth
      titulo="Recuperar senha"
      descricao="Enviaremos um link para você criar uma nova senha."
      rodape={
        <Link to="/entrar" className="font-medium text-primary underline-offset-4 hover:underline">
          Voltar para o login
        </Link>
      }
    >
      {enviado ? (
        <div className="flex flex-col items-center gap-3 text-center" role="status">
          <MailCheck className="size-12 text-primary" aria-hidden="true" />
          <p>
            Se houver uma conta com este e-mail, você receberá o link em instantes. Verifique também a caixa de spam.
          </p>
          {modoDemonstracao && (
            <p className="text-sm text-muted-foreground">
              Na demonstração nenhum e-mail é enviado. Use as contas de exemplo na página de login.
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={enviar} noValidate className="grid gap-4">
          {erroGeral && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertDescription>{erroGeral}</AlertDescription>
            </Alert>
          )}
          <Campo id="email" rotulo="E-mail" erro={formState.errors.email?.message}>
            {(p) => <Input {...p} type="email" autoComplete="email" inputMode="email" {...register('email')} />}
          </Campo>
          <Button type="submit" disabled={formState.isSubmitting}>
            {formState.isSubmitting ? 'Enviando…' : 'Enviar link'}
          </Button>
        </form>
      )}
    </MolduraAuth>
  )
}
