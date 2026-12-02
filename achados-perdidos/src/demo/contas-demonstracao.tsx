/**
 * Modo demonstração: atalhos "Entrar como…" com as contas de exemplo na página de login.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { LogIn } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { obterSupabase } from '@/lib/supabase'
import { SENHA_DEMO, USUARIOS_DEMO } from './estado'

/** Atalhos de login com as contas de exemplo (somente no modo demonstração). */
export function ContasDemonstracao({ destino }: { destino: string }) {
  const navegar = useNavigate()
  const [entrando, setEntrando] = useState<string | null>(null)
  async function entrar(email: string) {
    setEntrando(email)
    const { error } = await obterSupabase().auth.signInWithPassword({ email, password: SENHA_DEMO })
    setEntrando(null)
    if (!error) navegar(destino, { replace: true })
  }
  return (
    <section aria-labelledby="titulo-contas-demo" className="mt-6 rounded-xl border border-dashed bg-card p-4 text-sm">
      <h2 id="titulo-contas-demo" className="font-sans font-semibold">
        Contas de exemplo
      </h2>
      <p className="mt-1 text-muted-foreground">
        Senha de todas: <code className="rounded bg-muted px-1">{SENHA_DEMO}</code>
      </p>
      <ul className="mt-3 grid gap-2">
        {USUARIOS_DEMO.map((u) => (
          <li key={u.email} className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-medium">{u.nome.replace(' (demonstração)', '')}</span>{' '}
              <span className="text-muted-foreground">
                · {u.papel === 'admin' ? 'administração' : 'aluno(a)'} · {u.email}
              </span>
            </span>
            <Button size="sm" variant="outline" disabled={entrando !== null} onClick={() => entrar(u.email)}>
              <LogIn /> {entrando === u.email ? 'Entrando…' : `Entrar como ${u.nome.split(' ')[0]}`}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
