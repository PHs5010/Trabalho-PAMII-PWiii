/**
 * Administração › Auditoria: registro somente leitura das ações administrativas.
 */
import { useSearchParams } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Paginacao } from '@/components/common/paginacao'
import { SelectNativo } from '@/components/ui/select-nativo'
import { useAuditoria } from '@/features/admin/consultas'
import { formatarDataHora } from '@/lib/rotulos'
import { totalDe } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'

/** Nome amigável de cada ação registrada pelo banco (o banco grava códigos como "aprovar_item"). */
const ACOES: Record<string, string> = {
  aprovar_item: 'Aprovou publicação',
  rejeitar_item: 'Rejeitou publicação',
  editar_item: 'Editou objeto',
  remover_item: 'Removeu anúncio',
  arquivar_item: 'Arquivou anúncio',
  restaurar_item: 'Restaurou anúncio',
  remover_imagem: 'Removeu imagem',
  analisar_solicitacao: 'Iniciou análise de pedido',
  pedir_informacoes: 'Pediu informações',
  aprovar_solicitacao: 'Aprovou pedido',
  rejeitar_solicitacao: 'Rejeitou pedido',
  revogar_aprovacao: 'Revogou aprovação',
  confirmar_devolucao: 'Confirmou devolução',
  moderar_denuncia: 'Analisou denúncia',
  alterar_situacao_usuario: 'Alterou situação de conta',
  alterar_papel_usuario: 'Alterou permissões',
  insert_categorias: 'Criou categoria',
  update_categorias: 'Editou categoria',
  insert_locais: 'Criou local',
  update_locais: 'Editou local',
  update_configuracoes: 'Alterou configurações',
  aplicar_retencao: 'Aplicou política de retenção',
  excluir_conta: 'Conta excluída pelo titular',
}

/** Tipos de registro que podem ser filtrados. */
const ENTIDADES: Record<string, string> = {
  itens: 'Objetos',
  solicitacoes: 'Solicitações',
  denuncias: 'Denúncias',
  perfis: 'Usuários',
  categorias: 'Categorias',
  locais: 'Locais',
  configuracoes: 'Configurações',
}

/** Transforma os detalhes técnicos de uma ação numa frase curta (motivo, mudança de situação...). */
function resumo(detalhes: Record<string, unknown>) {
  const partes: string[] = []
  if (typeof detalhes.motivo === 'string') partes.push(`Motivo: ${detalhes.motivo}`)
  if (typeof detalhes.de === 'string' && typeof detalhes.para === 'string')
    partes.push(`${detalhes.de} → ${detalhes.para}`)
  if (detalhes.presencial === true) partes.push('Devolução presencial')
  if (detalhes.item_removido === true) partes.push('Anúncio removido')
  if (typeof detalhes.arquivados === 'number') partes.push(`${detalhes.arquivados} anúncio(s) arquivado(s)`)
  return partes.join(' · ')
}

/**
 * Registro de tudo o que a administração fez. Os registros são gravados por triggers no banco e não
 * podem ser alterados nem apagados por ninguém, nem por administradores.
 */
export function PaginaAdminAuditoria() {
  useTituloPagina('Auditoria')
  const [params, setParams] = useSearchParams()
  const entidade = params.get('entidade') ?? ''
  const pagina = Math.max(1, Number(params.get('pagina')) || 1)
  const consulta = useAuditoria({ p_entidade: entidade in ENTIDADES ? entidade : undefined, p_pagina: pagina })

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Auditoria"
        descricao="Registro das ações administrativas relevantes. Não pode ser alterado nem apagado."
        acoes={
          <SelectNativo
            aria-label="Filtrar por área"
            value={entidade}
            onChange={(e) => setParams(e.target.value ? { entidade: e.target.value } : {})}
          >
            <option value="">Todas as áreas</option>
            {Object.entries(ENTIDADES).map(([v, r]) => (
              <option key={v} value={v}>
                {r}
              </option>
            ))}
          </SelectNativo>
        }
      />
      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : consulta.data.length === 0 ? (
        <EstadoVazio titulo="Nenhum registro" />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((a) => (
            <li key={a.id} className="grid gap-1 p-4 sm:grid-cols-[170px_minmax(0,1fr)]">
              <span className="text-sm text-muted-foreground">{formatarDataHora(a.criado_em)}</span>
              <div>
                <p className="text-sm">
                  <strong>{a.ator_nome}</strong> · {ACOES[a.acao] ?? a.acao}{' '}
                  <span className="text-muted-foreground">({ENTIDADES[a.entidade] ?? a.entidade})</span>
                </p>
                {resumo(a.detalhes) && <p className="text-sm text-muted-foreground">{resumo(a.detalhes)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Paginacao
        pagina={pagina}
        total={totalDe(consulta.data)}
        porPagina={30}
        aoMudar={(p) => setParams({ ...(entidade ? { entidade } : {}), pagina: String(p) })}
      />
    </div>
  )
}
