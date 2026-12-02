/**
 * Administração › Visão geral: contadores das pendências, cada um levando à tela correspondente.
 */
import { Link } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { useResumoAdmin } from '@/features/admin/consultas'
import { useTituloPagina } from '@/lib/use-titulo'
import { cn } from '@/lib/utils'

export function PaginaAdminVisaoGeral() {
  useTituloPagina('Administração')
  const { data, isPending, isError, refetch } = useResumoAdmin()
  if (isPending) return <Carregando />
  if (isError) return <EstadoErro aoTentarNovamente={() => refetch()} />

  const cartoes = [
    { valor: data.itens_em_moderacao, rotulo: 'Objetos aguardando moderação', para: '/admin/moderacao' },
    { valor: data.solicitacoes_pendentes, rotulo: 'Pedidos pendentes ou em análise', para: '/admin/solicitacoes' },
    {
      valor: data.solicitacoes_aguardando,
      rotulo: 'Pedidos aguardando resposta do solicitante',
      para: '/admin/solicitacoes?status=aguardando_informacoes',
    },
    {
      valor: data.devolucoes_pendentes,
      rotulo: 'Objetos aprovados aguardando retirada',
      para: '/admin/objetos?status=em_devolucao',
    },
    { valor: data.denuncias_abertas, rotulo: 'Denúncias abertas', para: '/admin/denuncias' },
    { valor: data.contas_pendentes, rotulo: 'Contas aguardando aprovação', para: '/admin/usuarios?situacao=pendente' },
  ]
  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Visão geral" descricao="Pendências que precisam de atenção da administração." />
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cartoes.map((c) => (
          <li key={c.rotulo}>
            <Link
              to={c.para}
              className={cn(
                'flex h-full flex-col gap-1 rounded-xl border bg-card p-5 transition-colors hover:border-primary',
                c.valor > 0 && 'border-destaque',
              )}
            >
              <span
                className={cn(
                  'text-3xl leading-none font-bold',
                  c.valor > 0 ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                {c.valor}
              </span>
              <span className="text-sm text-muted-foreground">{c.rotulo}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
