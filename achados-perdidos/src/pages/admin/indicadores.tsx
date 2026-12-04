/**
 * Administração › Indicadores: números do período, taxa de recuperação (fórmula na tela),
 * gráficos, exportação CSV e relatório mensal em PDF, sem dados pessoais.
 */
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { Download, Info } from 'lucide-react'
import { toast } from 'sonner'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { GraficoBarras } from '@/components/common/grafico-barras'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { SelectNativo } from '@/components/ui/select-nativo'
import { BotaoRelatorioMensal } from '@/features/impressao/relatorio-mensal'
import { useCategorias } from '@/features/itens/consultas'
import { baixarArquivo, gerarCsv } from '@/lib/csv'
import { mensagemErro } from '@/lib/erros'
import { STATUS_ITEM, TIPO_ITEM, formatarData, formatarDataHora, hojeISO, nomeMes } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { useTituloPagina } from '@/lib/use-titulo'

/** Data de `n` dias atrás no formato AAAA-MM-DD (o período padrão são os últimos 90 dias). */
function diasAtras(n: number) {
  const d = new Date(`${hojeISO()}T12:00:00`)
  d.setDate(d.getDate() - n)
  return d.toISOString().slice(0, 10)
}

/** Aceita só datas no formato AAAA-MM-DD vindas do endereço da página. */
const DATA = /^\d{4}-\d{2}-\d{2}$/

/** Cartão com um número grande e uma explicação curta. */
function Indicador({ valor, rotulo, detalhe }: { valor: string; rotulo: string; detalhe?: string }) {
  return (
    <div className="rounded-xl border bg-card p-5">
      <p className="text-3xl leading-none font-bold text-foreground tabular-nums">{valor}</p>
      <p className="text-sm text-muted-foreground">{rotulo}</p>
      {detalhe && <p className="mt-1 text-xs text-muted-foreground">{detalhe}</p>}
    </div>
  )
}

export function PaginaAdminIndicadores() {
  useTituloPagina('Indicadores')
  // O período e a categoria ficam no endereço (?de=...&ate=...), assim dá para recarregar ou
  // compartilhar o link mantendo os filtros. Valores inválidos voltam para o padrão.
  const [params, setParams] = useSearchParams()
  const inicio = DATA.test(params.get('de') ?? '') ? params.get('de')! : diasAtras(89)
  const fim = DATA.test(params.get('ate') ?? '') ? params.get('ate')! : hojeISO()
  const categoria = /^\d+$/.test(params.get('categoria') ?? '') ? Number(params.get('categoria')) : null
  const { data: categorias } = useCategorias()
  const [erroPeriodo, setErroPeriodo] = useState<string | null>(null)

  const consulta = useQuery({
    queryKey: ['admin', 'indicadores', inicio, fim, categoria],
    placeholderData: keepPreviousData, // mantém os números antigos na tela enquanto carrega os novos
    queryFn: () => chamarRpc('indicadores_admin', { p_inicio: inicio, p_fim: fim, p_categoria: categoria }),
  })

  /** Muda um filtro no endereço, recusando período com início depois do fim. */
  const alterar = (k: string, v: string) => {
    const novos = new URLSearchParams(params)
    novos.set('de', inicio)
    novos.set('ate', fim)
    if (v) novos.set(k, v)
    else novos.delete(k)
    const de = novos.get('de')!,
      ate = novos.get('ate')!
    if (de > ate) return setErroPeriodo('A data inicial deve ser anterior à final.')
    setErroPeriodo(null)
    setParams(novos)
  }

  // Exporta a planilha CSV (abre no Excel) com os objetos do período, sem nenhum dado pessoal.
  const exportar = useMutation({
    mutationFn: async () => {
      const linhas = await chamarRpc('relatorio_itens_admin', { p_inicio: inicio, p_fim: fim, p_categoria: categoria })
      const csv = gerarCsv(
        [
          { chave: 'id', titulo: 'Identificador' },
          { chave: 'tipo', titulo: 'Tipo' },
          { chave: 'titulo', titulo: 'Título' },
          { chave: 'categoria', titulo: 'Categoria' },
          { chave: 'local', titulo: 'Local' },
          { chave: 'data_ocorrencia', titulo: 'Data aproximada' },
          { chave: 'status', titulo: 'Situação' },
          { chave: 'registrado_em', titulo: 'Registrado em' },
          { chave: 'data_devolucao', titulo: 'Data da devolução' },
        ],
        linhas.map((l) => ({
          ...l,
          tipo: TIPO_ITEM[l.tipo].rotulo,
          status: STATUS_ITEM[l.status].rotulo,
          data_ocorrencia: formatarData(l.data_ocorrencia),
          registrado_em: formatarDataHora(l.registrado_em),
          data_devolucao: l.data_devolucao ? formatarData(l.data_devolucao) : '',
        })),
      )
      baixarArquivo(csv, `relatorio-objetos_${inicio}_a_${fim}.csv`)
      return linhas.length
    },
    onSuccess: (n) => toast.success(`Relatório gerado com ${n} registro(s).`),
    onError: (e) => toast.error(mensagemErro(e)),
  })

  // Prepara os dados do gráfico de devoluções: "2026-03" vira "mar/26" (e "março de 2026" para leitores de tela).
  const d = consulta.data
  const meses =
    d?.devolucoes_por_mes.map((m) => {
      const [ano, mes] = m.mes.split('-').map(Number)
      return {
        rotulo: `${nomeMes(mes, true)}/${String(ano).slice(2)}`,
        rotuloLongo: `${nomeMes(mes)} de ${ano}`,
        valor: m.total,
      }
    }) ?? []

  return (
    <div className="space-y-6">
      <CabecalhoPagina titulo="Indicadores" descricao="Calculados com os registros reais do banco de dados." />

      <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-card p-4">
        <div className="grid gap-1">
          <label htmlFor="ind-de" className="text-xs font-medium text-muted-foreground">
            De
          </label>
          <Input
            id="ind-de"
            type="date"
            value={inicio}
            max={fim}
            onChange={(e) => alterar('de', e.target.value)}
            className="w-auto"
          />
        </div>
        <div className="grid gap-1">
          <label htmlFor="ind-ate" className="text-xs font-medium text-muted-foreground">
            Até
          </label>
          <Input
            id="ind-ate"
            type="date"
            value={fim}
            min={inicio}
            max={hojeISO()}
            onChange={(e) => alterar('ate', e.target.value)}
            className="w-auto"
          />
        </div>
        <div className="grid gap-1">
          <label htmlFor="ind-categoria" className="text-xs font-medium text-muted-foreground">
            Categoria
          </label>
          <SelectNativo
            id="ind-categoria"
            value={categoria ?? ''}
            onChange={(e) => alterar('categoria', e.target.value)}
          >
            <option value="">Todas</option>
            {categorias?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </SelectNativo>
        </div>
        <Button variant="outline" onClick={() => exportar.mutate()} disabled={exportar.isPending}>
          <Download /> {exportar.isPending ? 'Gerando…' : 'Exportar CSV'}
        </Button>
        <div className="sm:ml-auto">
          <BotaoRelatorioMensal />
        </div>
        {erroPeriodo && (
          <p role="alert" className="w-full text-sm font-medium text-destructive">
            {erroPeriodo}
          </p>
        )}
      </div>

      {consulta.isPending ? (
        <Carregando />
      ) : consulta.isError ? (
        <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
      ) : (
        d && (
          <div className={consulta.isPlaceholderData ? 'space-y-6 opacity-60' : 'space-y-6'}>
            <section aria-labelledby="titulo-periodo" className="space-y-3">
              <h2
                id="titulo-periodo"
                className="font-sans text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase"
              >
                No período ({formatarData(inicio)} a {formatarData(fim)})
              </h2>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Indicador
                  valor={d.taxa_recuperacao === null ? '—' : `${d.taxa_recuperacao.toLocaleString('pt-BR')}%`}
                  rotulo="Taxa de recuperação"
                  detalhe={
                    d.taxa_recuperacao === null
                      ? 'Sem objetos encontrados publicados no período.'
                      : `${d.encontrados_devolvidos} de ${d.encontrados_publicados} encontrados devolvidos`
                  }
                />
                <Indicador
                  valor={String(d.total_registrados)}
                  rotulo="Objetos registrados"
                  detalhe={`${d.perdidos_registrados} perdidos · ${d.encontrados_registrados} encontrados`}
                />
                <Indicador valor={String(d.devolucoes_no_periodo)} rotulo="Devoluções confirmadas" />
                <Indicador
                  valor={
                    d.tempo_medio_devolucao_dias === null
                      ? '—'
                      : `${d.tempo_medio_devolucao_dias.toLocaleString('pt-BR')} dias`
                  }
                  rotulo="Tempo médio até a devolução"
                  detalhe="Da data em que foi encontrado até a entrega."
                />
              </div>
            </section>
            <section aria-labelledby="titulo-atual" className="space-y-3">
              <h2
                id="titulo-atual"
                className="font-sans text-xs font-semibold tracking-[0.12em] text-muted-foreground uppercase"
              >
                Situação atual
              </h2>
              <div className="grid gap-4 sm:grid-cols-3">
                <Indicador valor={String(d.registros_ativos)} rotulo="Registros ativos (visíveis na busca)" />
                <Indicador valor={String(d.aguardando_moderacao)} rotulo="Aguardando moderação" />
                <Indicador valor={String(d.solicitacoes_pendentes)} rotulo="Pedidos em andamento" />
              </div>
            </section>

            <div className="grid gap-6 xl:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Devoluções por mês</CardTitle>
                  <CardDescription>Devoluções confirmadas, pela data da entrega.</CardDescription>
                </CardHeader>
                <CardContent>
                  {meses.every((m) => m.valor === 0) ? (
                    <EstadoVazio titulo="Nenhuma devolução no período" className="py-8" />
                  ) : (
                    <GraficoBarras
                      titulo="Devoluções por mês"
                      dados={meses}
                      orientacao="colunas"
                      unidade={['devolução', 'devoluções']}
                      rotuloCategoria="Mês"
                    />
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Registros por categoria</CardTitle>
                  <CardDescription>Objetos perdidos e encontrados registrados no período.</CardDescription>
                </CardHeader>
                <CardContent>
                  {d.por_categoria.length === 0 ? (
                    <EstadoVazio titulo="Nenhum registro no período" className="py-8" />
                  ) : (
                    <GraficoBarras
                      titulo="Registros por categoria"
                      dados={d.por_categoria.map((c) => ({ rotulo: c.categoria, valor: c.total }))}
                      orientacao="barras"
                      unidade={['registro', 'registros']}
                      rotuloCategoria="Categoria"
                    />
                  )}
                </CardContent>
              </Card>
            </div>

            <Card className="bg-accent/40">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <Info className="size-4" aria-hidden="true" /> Como a taxa de recuperação é calculada
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <p className="font-mono text-xs sm:text-sm">
                  taxa = encontrados devolvidos ÷ encontrados publicados × 100
                </p>
                <p className="text-muted-foreground">
                  Consideram-se os objetos <strong>encontrados</strong> registrados no período. O denominador exclui os
                  que ainda estão em moderação, foram rejeitados ou removidos. Sem nenhum encontrado publicado, a taxa
                  não é exibida (em vez de mostrar 0%). Objetos perdidos que o próprio dono marcou como recuperados no
                  período: {d.perdidos_recuperados_pelo_dono}.
                </p>
              </CardContent>
            </Card>
          </div>
        )
      )}
    </div>
  )
}
