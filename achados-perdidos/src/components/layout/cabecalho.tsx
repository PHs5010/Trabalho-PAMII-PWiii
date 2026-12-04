/**
 * Cabeçalho fixo: marca, navegação principal, sino de notificações e menu da conta.
 * No celular, a navegação vai para um painel lateral (Sheet).
 */
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { CircleUserRound, LogOut, Menu, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Separator } from '@/components/ui/separator'
import { useAuth } from '@/features/auth/contexto'
import { SinoNotificacoes } from '@/features/notificacoes/sino'
import { cn } from '@/lib/utils'
import { BotaoTema } from './botao-tema'
import { Logo } from './logo'
import { LINKS_PRINCIPAIS, LINKS_USUARIO } from './navegacao'

/** Estilo dos links do menu; o da página atual fica destacado. */
function classeLink({ isActive }: { isActive: boolean }) {
  return cn(
    'rounded-md px-3 py-2 text-sm transition-colors hover:text-foreground',
    isActive
      ? 'font-medium text-foreground underline decoration-marca decoration-2 underline-offset-[10px]'
      : 'text-muted-foreground',
  )
}

function primeiroNome(nome?: string) {
  return nome?.split(' ')[0] ?? 'Conta'
}

/**
 * Barra do topo: logo, menu principal, sino de notificações e menu da conta. No celular, o menu
 * vira uma gaveta lateral. O link "Administração" só aparece para administradores.
 */
export function Cabecalho() {
  const { sessao, perfil, ehAdmin, sair } = useAuth()
  const principais = ehAdmin ? [...LINKS_PRINCIPAIS, { para: '/admin', rotulo: 'Administração' }] : LINKS_PRINCIPAIS
  const navegar = useNavigate()
  const sairEVoltar = async () => {
    await sair()
    navegar('/')
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="gradiente-marca h-[3px]" aria-hidden="true" />
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4">
        <Logo />
        <nav aria-label="Navegação principal" className="hidden items-center gap-1 md:flex">
          {principais.map((link) => (
            <NavLink key={link.para} to={link.para} end={link.para === '/'} className={classeLink}>
              {link.rotulo}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-2 md:flex">
          <BotaoTema />
          {sessao ? (
            <>
              <Button asChild size="sm">
                <Link to="/objetos/novo">
                  <Plus /> Registrar
                </Link>
              </Button>
              <SinoNotificacoes />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="sm">
                    <CircleUserRound className="size-5" aria-hidden="true" /> {primeiroNome(perfil?.nome)}
                    <span className="sr-only"> — menu da conta</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuLabel className="max-w-56 truncate font-normal text-muted-foreground">
                    {perfil?.email}
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {LINKS_USUARIO.map((l) => (
                    <DropdownMenuItem key={l.para} asChild>
                      <Link to={l.para}>{l.rotulo}</Link>
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={sairEVoltar}>
                    <LogOut /> Sair
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link to="/entrar">Entrar</Link>
              </Button>
              <Button asChild size="sm">
                <Link to="/cadastro">Criar conta</Link>
              </Button>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 md:hidden">
          <BotaoTema />
          {sessao && <SinoNotificacoes />}
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" aria-label="Abrir menu">
                <Menu className="size-5" />
              </Button>
            </SheetTrigger>
            <SheetContent>
              <SheetTitle>Menu</SheetTitle>
              <SheetDescription className="sr-only">Navegação do site</SheetDescription>
              <nav aria-label="Navegação principal (celular)" className="flex flex-col gap-1">
                {principais.map((link) => (
                  <SheetClose asChild key={link.para}>
                    <NavLink to={link.para} end={link.para === '/'} className={classeLink}>
                      {link.rotulo}
                    </NavLink>
                  </SheetClose>
                ))}
              </nav>
              <Separator />
              {sessao ? (
                <div className="flex flex-col gap-1">
                  <p className="truncate px-3 text-sm text-muted-foreground">{perfil?.email}</p>
                  <SheetClose asChild>
                    <NavLink to="/objetos/novo" className={classeLink}>
                      Registrar objeto
                    </NavLink>
                  </SheetClose>
                  {LINKS_USUARIO.map((l) => (
                    <SheetClose asChild key={l.para}>
                      <NavLink to={l.para} className={classeLink}>
                        {l.rotulo}
                      </NavLink>
                    </SheetClose>
                  ))}
                  <SheetClose asChild>
                    <Button variant="ghost" className="justify-start px-3 text-muted-foreground" onClick={sairEVoltar}>
                      <LogOut /> Sair
                    </Button>
                  </SheetClose>
                </div>
              ) : (
                <div className="flex flex-col gap-2">
                  <SheetClose asChild>
                    <Button asChild variant="outline">
                      <Link to="/entrar">Entrar</Link>
                    </Button>
                  </SheetClose>
                  <SheetClose asChild>
                    <Button asChild>
                      <Link to="/cadastro">Criar conta</Link>
                    </Button>
                  </SheetClose>
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  )
}
