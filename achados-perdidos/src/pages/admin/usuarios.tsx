/**
 * Administração › Usuários: aprovar cadastros, desativar contas e gerenciar acesso administrativo.
 */
import { useState, type FormEvent } from 'react'
import { Search, ShieldCheck, ShieldOff, UserCheck, UserX } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { DialogoMotivo } from '@/components/common/dialogo-motivo'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Paginacao } from '@/components/common/paginacao'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { useAuth } from '@/features/auth/contexto'
import { useUsuariosAdmin } from '@/features/admin/consultas'
import { useAcaoAdmin } from '@/features/admin/use-acao-admin'
import { SITUACAO_CONTA, VINCULO, formatarData } from '@/lib/rotulos'
import { chamarRpc, totalDe } from '@/lib/rpc'
import { useFiltrosEndereco } from '@/lib/use-filtros-endereco'
import { useTituloPagina } from '@/lib/use-titulo'
import type { SituacaoConta, UsuarioAdmin } from '@/types/database'

/**
 * Botões de uma conta: aprovar, suspender/reativar e dar ou tirar o papel de administrador.
 * O banco impede, por exemplo, tirar o último administrador ativo.
 */
function AcoesUsuario({ usuario }: { usuario: UsuarioAdmin }) {
  const situacao = useAcaoAdmin(
    ({ para, motivo }: { para: SituacaoConta; motivo?: string }) =>
      chamarRpc('alterar_situacao_usuario', { p_id: usuario.id, p_situacao: para, p_motivo: motivo ?? null }),
    'Situação da conta atualizada.',
  )
  const papel = useAcaoAdmin(
    () =>
      chamarRpc('alterar_papel_usuario', {
        p_id: usuario.id,
        p_papel: usuario.papel === 'admin' ? 'usuario' : 'admin',
      }),
    'Permissões atualizadas.',
  )
  return (
    <div className="flex flex-wrap gap-2">
      {usuario.situacao !== 'ativo' && (
        <Button size="sm" onClick={() => situacao.mutate({ para: 'ativo' })} disabled={situacao.isPending}>
          <UserCheck /> {usuario.situacao === 'pendente' ? 'Aprovar' : 'Reativar'}
        </Button>
      )}
      {usuario.situacao === 'ativo' && (
        <ConfirmarAcao
          gatilho={
            <Button size="sm" variant="outline" disabled={papel.isPending}>
              {usuario.papel === 'admin' ? (
                <>
                  <ShieldOff /> Remover admin
                </>
              ) : (
                <>
                  <ShieldCheck /> Tornar admin
                </>
              )}
            </Button>
          }
          titulo={usuario.papel === 'admin' ? 'Remover acesso administrativo?' : 'Conceder acesso administrativo?'}
          descricao={
            usuario.papel === 'admin'
              ? `${usuario.nome} deixará de acessar o painel administrativo.`
              : `${usuario.nome} poderá moderar anúncios, ver dados de usuários e aprovar devoluções. Conceda apenas a funcionários responsáveis.`
          }
          rotuloConfirmar="Confirmar"
          aoConfirmar={() => papel.mutate(undefined)}
        />
      )}
      {usuario.situacao !== 'desativado' && (
        <DialogoMotivo
          gatilho={
            <Button size="sm" variant="ghost" className="text-destructive">
              <UserX /> Desativar
            </Button>
          }
          titulo={`Desativar a conta de ${usuario.nome}?`}
          descricao="A pessoa não poderá mais registrar objetos nem fazer pedidos. Os registros existentes são mantidos."
          rotuloConfirmar="Desativar conta"
          destrutivo
          ocupado={situacao.isPending}
          aoConfirmar={(motivo) => situacao.executar({ para: 'desativado', motivo })}
        />
      )}
    </div>
  )
}

/** Lista de contas com busca por nome/e-mail e filtro por situação (guardados no endereço da página). */
export function PaginaAdminUsuarios() {
  useTituloPagina('Usuários')
  const { perfil } = useAuth()
  // Filtros e página ficam no endereço (?status=...&pagina=2); mudar um filtro volta à página 1.
  const [params, alterar] = useFiltrosEndereco()
  const busca = params.get('busca') ?? ''
  const situacaoParam = params.get('situacao') ?? ''
  const situacao = situacaoParam in SITUACAO_CONTA ? (situacaoParam as SituacaoConta) : undefined
  const pagina = Math.max(1, Number(params.get('pagina')) || 1)
  const [texto, setTexto] = useState(busca)
  const consulta = useUsuariosAdmin({ p_busca: busca || undefined, p_situacao: situacao, p_pagina: pagina })

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Usuários"
        descricao="Aprove cadastros, desative contas e gerencie quem tem acesso administrativo."
      />
      <div className="grid gap-3 md:grid-cols-[1fr_auto]">
        <form
          role="search"
          onSubmit={(e: FormEvent) => {
            e.preventDefault()
            alterar({ busca: texto.trim() })
          }}
          className="flex gap-2"
        >
          <label htmlFor="busca-usuarios" className="sr-only">
            Buscar usuários
          </label>
          <Input
            id="busca-usuarios"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Nome ou e-mail"
          />
          <Button type="submit" aria-label="Buscar">
            <Search />
          </Button>
        </form>
        <SelectNativo
          aria-label="Filtrar por situação"
          value={situacao ?? ''}
          onChange={(e) => alterar({ situacao: e.target.value })}
        >
          <option value="">Todas as contas</option>
          {Object.entries(SITUACAO_CONTA).map(([v, s]) => (
            <option key={v} value={v}>
              {s.rotulo}
            </option>
          ))}
        </SelectNativo>
      </div>
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio titulo="Nenhum usuário encontrado" />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((u) => (
            <li key={u.id} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium">{u.nome}</span>
                  <Badge variant={SITUACAO_CONTA[u.situacao].variante}>{SITUACAO_CONTA[u.situacao].rotulo}</Badge>
                  {u.papel === 'admin' && <Badge variant="info">Administração</Badge>}
                  {u.id === perfil?.id && <Badge variant="outline">Você</Badge>}
                </div>
                <p className="truncate text-sm text-muted-foreground">
                  {u.email} · {VINCULO[u.vinculo]}
                  {u.turma && ` · ${u.turma}`} · desde {formatarData(u.criado_em)}
                </p>
              </div>
              {u.id !== perfil?.id && <AcoesUsuario usuario={u} />}
            </li>
          ))}
        </ul>
      )}
      <Paginacao
        pagina={pagina}
        total={totalDe(consulta.data)}
        porPagina={20}
        aoMudar={(p) => alterar({ pagina: String(p) })}
      />
    </div>
  )
}
