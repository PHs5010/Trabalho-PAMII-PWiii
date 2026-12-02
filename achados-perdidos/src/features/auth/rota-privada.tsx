/**
 * Proteção de rotas: exige sessão e conta ativa (e, se indicado, administração).
 * É apenas experiência de uso; a proteção real dos dados está no banco (RLS).
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Clock, ShieldOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { useAuth } from './contexto'

function AvisoConta({ titulo, texto, icone: Icone }: { titulo: string; texto: string; icone: typeof Clock }) {
  const { sair } = useAuth()
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-4 py-20 text-center">
      <Icone className="size-12 text-primary" aria-hidden="true" />
      <h1 className="text-3xl">{titulo}</h1>
      <p className="text-muted-foreground">{texto}</p>
      <Button variant="outline" onClick={sair}>
        Sair da conta
      </Button>
    </div>
  )
}

/**
 * Exige sessão e conta ativa. É apenas experiência de uso: a proteção real dos
 * dados é feita pelas políticas RLS e funções do banco.
 */
export function RotaPrivada({ somenteAdmin = false }: { somenteAdmin?: boolean }) {
  const { carregando, sessao, perfil, carregandoPerfil, ehAdmin, recarregarPerfil } = useAuth()
  const local = useLocation()

  if (carregando || carregandoPerfil) return <Carregando rotulo="Verificando sua sessão…" />
  if (!sessao) {
    const destino = encodeURIComponent(local.pathname + local.search)
    return <Navigate to={`/entrar?redirecionar=${destino}`} replace />
  }
  if (!perfil) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <EstadoErro titulo="Não foi possível carregar seu perfil" aoTentarNovamente={() => recarregarPerfil()} />
      </div>
    )
  }
  if (perfil.situacao === 'pendente') {
    return (
      <AvisoConta
        icone={Clock}
        titulo="Cadastro aguardando aprovação"
        texto="Sua conta foi criada e está sendo analisada pela administração da escola. Você receberá acesso assim que for aprovada."
      />
    )
  }
  if (perfil.situacao === 'desativado') {
    return (
      <AvisoConta
        icone={ShieldOff}
        titulo="Conta desativada"
        texto="Esta conta foi desativada. Se você acredita que isso é um engano, procure a secretaria da escola."
      />
    )
  }
  if (somenteAdmin && !ehAdmin) return <Navigate to="/" replace />
  return <Outlet />
}
