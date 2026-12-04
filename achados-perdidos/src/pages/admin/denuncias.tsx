/**
 * Administração › Denúncias: análise das denúncias, com opção de remover o anúncio quando procedente.
 */
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Gavel } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Paginacao } from '@/components/common/paginacao'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { useDenunciasAdmin } from '@/features/admin/consultas'
import { useAcaoAdmin } from '@/features/admin/use-acao-admin'
import { MOTIVO_DENUNCIA, STATUS_DENUNCIA, formatarDataHora } from '@/lib/rotulos'
import { chamarRpc, totalDe } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'
import type { DenunciaAdmin, StatusDenuncia } from '@/types/database'

/**
 * Janela de decisão sobre uma denúncia: se procede, o que foi decidido e, se proceder, se o anúncio
 * deve ser removido. A decisão é obrigatória e fica registrada na auditoria.
 */
function DialogoDecisao({ denuncia }: { denuncia: DenunciaAdmin }) {
  const [aberto, setAberto] = useState(false)
  const [procedente, setProcedente] = useState<'sim' | 'nao' | ''>('')
  const [remover, setRemover] = useState(false)
  const [decisao, setDecisao] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const acao = useAcaoAdmin(
    () =>
      chamarRpc('moderar_denuncia', {
        p_id: denuncia.id,
        p_procedente: procedente === 'sim',
        p_decisao: decisao.trim(),
        p_remover_item: procedente === 'sim' && remover,
      }),
    'Denúncia analisada.',
  )
  /** Confere o preenchimento antes de enviar e fecha a janela se der certo. */
  async function confirmar() {
    if (!procedente) return setErro('Indique se a denúncia procede.')
    if (decisao.trim().length < 5) return setErro('Descreva a decisão (pelo menos 5 caracteres).')
    setErro(null)
    try {
      await acao.executar(undefined)
      setAberto(false)
    } catch {
      /* o erro já aparece num aviso (toast) */
    }
  }
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        <Button size="sm">
          <Gavel /> Analisar
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Analisar denúncia</DialogTitle>
        <DialogDescription>
          {MOTIVO_DENUNCIA[denuncia.motivo]} em “{denuncia.item_titulo}”.{' '}
          <Link to={`/admin/objetos/${denuncia.item_id}`} className="text-marca underline">
            Ver o anúncio
          </Link>
        </DialogDescription>
        {denuncia.detalhes && <p className="rounded-md bg-muted p-3 text-sm">{denuncia.detalhes}</p>}
        <fieldset className="grid gap-2">
          <legend className="mb-2 text-sm font-medium">A denúncia procede?</legend>
          {(
            [
              ['sim', 'Sim, há um problema no anúncio'],
              ['nao', 'Não, o anúncio está correto'],
            ] as const
          ).map(([v, r]) => (
            <label key={v} className="flex items-center gap-2 text-sm">
              <input
                type="radio"
                name="procedente"
                value={v}
                checked={procedente === v}
                onChange={() => setProcedente(v)}
                className="accent-[var(--primary)]"
              />{' '}
              {r}
            </label>
          ))}
        </fieldset>
        {procedente === 'sim' && (
          <div className="flex items-center gap-2">
            <Checkbox id="remover-anuncio" checked={remover} onCheckedChange={(v) => setRemover(v === true)} />
            <Label htmlFor="remover-anuncio" className="font-normal">
              Remover o anúncio (o autor será avisado)
            </Label>
          </div>
        )}
        <div className="grid gap-2">
          <label htmlFor="decisao" className="text-sm font-medium">
            Decisão *
          </label>
          <Textarea
            id="decisao"
            rows={2}
            maxLength={500}
            value={decisao}
            onChange={(e) => setDecisao(e.target.value)}
          />
        </div>
        {erro && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erro}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={acao.isPending}>
            {acao.isPending ? 'Salvando…' : 'Registrar decisão'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Lista de denúncias de anúncios, filtrável por situação. */
export function PaginaAdminDenuncias() {
  useTituloPagina('Denúncias')
  const [params, setParams] = useSearchParams()
  const statusParam = params.get('status') ?? ''
  const status = statusParam in STATUS_DENUNCIA ? (statusParam as StatusDenuncia) : undefined
  const pagina = Math.max(1, Number(params.get('pagina')) || 1)
  const consulta = useDenunciasAdmin({ p_status: status, p_pagina: pagina })

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Denúncias"
        descricao="A identidade de quem denunciou não é exibida."
        acoes={
          <SelectNativo
            aria-label="Filtrar por situação"
            value={status ?? ''}
            onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}
          >
            <option value="">Todas</option>
            {Object.entries(STATUS_DENUNCIA).map(([v, s]) => (
              <option key={v} value={v}>
                {s.rotulo}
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
        <EstadoVazio titulo="Nenhuma denúncia" descricao="As denúncias enviadas pelos usuários aparecerão aqui." />
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {consulta.data.map((d) => (
            <li key={d.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  <Badge variant={STATUS_DENUNCIA[d.status].variante}>{STATUS_DENUNCIA[d.status].rotulo}</Badge>
                  <Badge variant="outline">{MOTIVO_DENUNCIA[d.motivo]}</Badge>
                  {Number(d.denuncias_do_item) > 1 && (
                    <Badge variant="destructive">{d.denuncias_do_item} denúncias abertas no anúncio</Badge>
                  )}
                </div>
                <Link
                  to={`/admin/objetos/${d.item_id}`}
                  className="block truncate font-medium text-marca underline-offset-4 hover:underline"
                >
                  {d.item_titulo}
                </Link>
                {d.detalhes && <p className="text-sm text-muted-foreground">{d.detalhes}</p>}
                {d.decisao && (
                  <p className="text-sm">
                    <strong>Decisão:</strong> {d.decisao}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">{formatarDataHora(d.criado_em)}</p>
              </div>
              {(d.status === 'aberta' || d.status === 'em_analise') && <DialogoDecisao denuncia={d} />}
            </li>
          ))}
        </ul>
      )}
      <Paginacao
        pagina={pagina}
        total={totalDe(consulta.data)}
        porPagina={20}
        aoMudar={(p) => setParams({ ...(status ? { status } : {}), pagina: String(p) })}
      />
    </div>
  )
}
