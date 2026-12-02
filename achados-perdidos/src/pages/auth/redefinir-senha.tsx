/**
 * Destino do link de recuperação: o Supabase cria uma sessão temporária para trocar a senha.
 */
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Link, useNavigate } from 'react-router-dom'
import { CircleAlert } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { InputSenha } from '@/components/ui/input-senha'
import { Carregando } from '@/components/common/estados'
import { useAuth } from '@/features/auth/contexto'
import { esquemaNovaSenha, type DadosNovaSenha } from '@/features/auth/esquemas'
import { mensagemErro } from '@/lib/erros'
import { obterSupabase } from '@/lib/supabase'
import { MolduraAuth } from './moldura-auth'

/** Destino do link enviado por e-mail: o Supabase cria uma sessão temporária de recuperação. */
export function PaginaRedefinirSenha() {
  const { carregando, sessao } = useAuth()
  const navegar = useNavigate()
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const { register, handleSubmit, formState } = useForm<DadosNovaSenha>({ resolver: zodResolver(esquemaNovaSenha) })

  if (carregando) return <Carregando />
  if (!sessao) {
    return (
      <MolduraAuth titulo="Link inválido ou expirado">
        <div className="grid gap-4">
          <p className="text-muted-foreground">Solicite um novo link de recuperação de senha.</p>
          <Button asChild>
            <Link to="/recuperar-senha">Solicitar novo link</Link>
          </Button>
        </div>
      </MolduraAuth>
    )
  }

  const enviar = handleSubmit(async ({ senha }) => {
    setErroGeral(null)
    const { error } = await obterSupabase().auth.updateUser({ password: senha })
    if (error) return setErroGeral(mensagemErro(error))
    toast.success('Senha alterada com sucesso.')
    navegar('/', { replace: true })
  })

  return (
    <MolduraAuth titulo="Criar nova senha">
      <form onSubmit={enviar} noValidate className="grid gap-4">
        {erroGeral && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertDescription>{erroGeral}</AlertDescription>
          </Alert>
        )}
        <Campo
          id="senha"
          rotulo="Nova senha"
          erro={formState.errors.senha?.message}
          descricao="Mínimo de 8 caracteres, com letras e números."
        >
          {(p) => <InputSenha {...p} autoComplete="new-password" {...register('senha')} />}
        </Campo>
        <Campo id="confirmacao" rotulo="Confirme a nova senha" erro={formState.errors.confirmacao?.message}>
          {(p) => <InputSenha {...p} autoComplete="new-password" {...register('confirmacao')} />}
        </Campo>
        <Button type="submit" disabled={formState.isSubmitting}>
          {formState.isSubmitting ? 'Salvando…' : 'Salvar nova senha'}
        </Button>
      </form>
    </MolduraAuth>
  )
}
