/**
 * Página de login. No modo demonstração, mostra atalhos para as contas de exemplo.
 */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Input } from '@/components/ui/input'
import { InputSenha } from '@/components/ui/input-senha'
import { useAuth } from '@/features/auth/contexto'
import { destinoSeguro, esquemaEntrar, type DadosEntrar } from '@/features/auth/esquemas'
import { mensagemErro } from '@/lib/erros'
import { ContasDemonstracao } from '@/demo/contas-demonstracao'
import { modoDemonstracao, obterSupabase } from '@/lib/supabase'
import { MolduraAuth } from './moldura-auth'

export function PaginaEntrar() {
  const { sessao } = useAuth()
  const [params] = useSearchParams()
  const navegar = useNavigate()
  const destino = destinoSeguro(params.get('redirecionar'))
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<DadosEntrar>({ resolver: zodResolver(esquemaEntrar) })

  if (sessao) return <Navigate to={destino} replace />

  const enviar = handleSubmit(async (dados) => {
    setErroGeral(null)
    const { error } = await obterSupabase().auth.signInWithPassword({ email: dados.email, password: dados.senha })
    if (error) return setErroGeral(mensagemErro(error))
    navegar(destino, { replace: true })
  })

  return (
    <MolduraAuth
      titulo="Entrar"
      descricao="Use seu e-mail institucional e sua senha."
      rodape={
        <>
          Ainda não tem conta?{' '}
          <Link to="/cadastro" className="font-medium text-primary underline-offset-4 hover:underline">
            Cadastre-se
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
        <Campo id="email" rotulo="E-mail" erro={formState.errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="email" inputMode="email" {...register('email')} />}
        </Campo>
        <Campo id="senha" rotulo="Senha" erro={formState.errors.senha?.message}>
          {(p) => <InputSenha {...p} autoComplete="current-password" {...register('senha')} />}
        </Campo>
        <div className="-mt-2 text-right text-sm">
          <Link to="/recuperar-senha" className="text-primary underline-offset-4 hover:underline">
            Esqueci minha senha
          </Link>
        </div>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Entrando…' : 'Entrar'}
        </Button>
      </form>
      {modoDemonstracao && <ContasDemonstracao destino={destino} />}
    </MolduraAuth>
  )
}
