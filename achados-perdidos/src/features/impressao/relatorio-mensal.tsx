/**
 * Relatório mensal para a direção: indicadores do mês, objetos por categoria e a lista de
 * devoluções, numa folha A4 pronta para imprimir ou salvar em PDF (na janela de impressão,
 * escolha "Salvar como PDF"). Sem dados pessoais: nenhum nome de aluno aparece.
 */
import { useCallback, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { FileText } from 'lucide-react'
import { toast } from 'sonner'
import { SimboloLogo } from '@/components/layout/logo'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { mensagemErro } from '@/lib/erros'
import { formatarData, formatarDataHora, hojeISO, nomeMes } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import type { Indicadores, LinhaRelatorio } from '@/types/database'
import { AreaImpressao } from './impressao'
import { useImprimir } from './utilidades'

/** Tudo o que o relatório precisa, buscado de uma vez antes de abrir a janela de impressão. */
type Dados = { mes: string; inicio: string; fim: string; ind: Indicadores; devolucoes: LinhaRelatorio[] }

/** Primeiro e último dia do mês "AAAA-MM" (sem passar de hoje). */
function limitesDoMes(mes: string) {
  const [ano, m] = mes.split('-').map(Number)
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate()
  const fim = `${mes}-${String(ultimo).padStart(2, '0')}`
  return { inicio: `${mes}-01`, fim: fim > hojeISO() ? hojeISO() : fim }
}

/** Quadro com um número em destaque. */
function Numero({ valor, rotulo }: { valor: string; rotulo: string }) {
  return (
    <div className="sem-quebra rounded-lg border border-[#e4e6ef] p-3">
      <p className="text-2xl font-bold text-[#4338ca]">{valor}</p>
      <p className="text-xs">{rotulo}</p>
    </div>
  )
}

/** A folha A4 do relatório. Usa cores fixas (não os temas) porque sempre sai em papel branco. */
function Relatorio({ dados }: { dados: Dados }) {
  const { data: c } = useConfiguracoes()
  const { ind, devolucoes } = dados
  const [ano, m] = dados.mes.split('-').map(Number)
  // A maior categoria ocupa a barra inteira; as outras ficam proporcionais a ela.
  const maior = Math.max(1, ...ind.por_categoria.map((p) => p.total))
  return (
    <article className="space-y-5 text-sm">
      <header className="flex items-end justify-between border-b-4 border-[#4f46e5] pb-3">
        <div className="flex items-center gap-3">
          <SimboloLogo className="size-12 shrink-0" />
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-[#4f46e5] uppercase">Achados & Perdidos</p>
            <h1 className="text-2xl font-bold">
              Relatório de {nomeMes(m)} de {ano}
            </h1>
            <p>{c && c.nome_instituicao !== 'Escola' ? c.nome_instituicao : 'Escola'}</p>
          </div>
        </div>
        <p className="text-right text-xs">
          Período: {formatarData(dados.inicio)} a {formatarData(dados.fim)}
          <br />
          Gerado em {formatarDataHora(new Date().toISOString())}
        </p>
      </header>

      <section className="grid grid-cols-4 gap-3">
        <Numero valor={String(ind.total_registrados)} rotulo="objetos registrados" />
        <Numero valor={String(ind.devolucoes_no_periodo)} rotulo="devoluções confirmadas" />
        <Numero
          valor={ind.taxa_recuperacao === null ? '—' : `${ind.taxa_recuperacao.toLocaleString('pt-BR')}%`}
          rotulo="taxa de recuperação"
        />
        <Numero
          valor={
            ind.tempo_medio_devolucao_dias === null
              ? '—'
              : `${ind.tempo_medio_devolucao_dias.toLocaleString('pt-BR')} dias`
          }
          rotulo="tempo médio até a devolução"
        />
      </section>
      <p className="text-xs">
        {ind.perdidos_registrados} objetos perdidos e {ind.encontrados_registrados} encontrados foram registrados no
        mês. Taxa de recuperação = encontrados devolvidos ({ind.encontrados_devolvidos}) ÷ encontrados publicados (
        {ind.encontrados_publicados}). Situação no dia da geração: {ind.registros_ativos} registros ativos,{' '}
        {ind.aguardando_moderacao} aguardando moderação e {ind.solicitacoes_pendentes}{' '}
        {ind.solicitacoes_pendentes === 1 ? 'pedido' : 'pedidos'} em andamento.
      </p>

      <section className="sem-quebra space-y-2">
        <h2 className="text-base font-bold">Objetos registrados por categoria</h2>
        {ind.por_categoria.length === 0 ? (
          <p>Nenhum objeto registrado no mês.</p>
        ) : (
          <table className="w-full">
            <tbody>
              {ind.por_categoria.map((p) => (
                <tr key={p.categoria}>
                  <td className="w-44 py-0.5 pr-2">{p.categoria}</td>
                  <td className="py-0.5">
                    <div className="h-3 rounded-sm bg-[#6366f1]" style={{ width: `${(p.total / maior) * 100}%` }} />
                  </td>
                  <td className="w-10 py-0.5 text-right tabular-nums">{p.total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-bold">Devoluções do mês ({devolucoes.length})</h2>
        {devolucoes.length === 0 ? (
          <p>Nenhuma devolução confirmada no mês.</p>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b-2 border-[#0f172a] text-left">
                <th className="py-1">Objeto</th>
                <th className="py-1">Categoria</th>
                <th className="py-1">Local</th>
                <th className="py-1">Encontrado em</th>
                <th className="py-1">Devolvido em</th>
              </tr>
            </thead>
            <tbody>
              {devolucoes.map((l) => (
                <tr key={l.id} className="sem-quebra border-b border-[#e4e6ef]">
                  <td className="py-1">{l.titulo}</td>
                  <td className="py-1">{l.categoria}</td>
                  <td className="py-1">{l.local}</td>
                  <td className="py-1">{formatarData(l.data_ocorrencia)}</td>
                  <td className="py-1">{formatarData(l.data_devolucao)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <footer className="sem-quebra grid grid-cols-2 gap-10 pt-10 text-xs">
        <p className="border-t border-[#0f172a] pt-1 text-center">{c?.local_retirada ?? 'Secretaria'}</p>
        <p className="border-t border-[#0f172a] pt-1 text-center">Direção</p>
      </footer>
      <p className="text-[10px] text-[#565b6e]">
        Gerado pela plataforma Achados & Perdidos. Não contém dados pessoais de alunos.
      </p>
    </article>
  )
}

/** Escolha do mês + botão. Ao clicar, busca os dados, monta a folha e abre a impressão. */
export function BotaoRelatorioMensal() {
  const [mes, setMes] = useState(() => hojeISO().slice(0, 7))
  const [dados, setDados] = useState<Dados | null>(null)
  const terminar = useCallback(() => setDados(null), [])
  useImprimir(dados !== null, terminar) // imprime quando os dados chegam e limpa ao fechar a janela

  const gerar = useMutation({
    mutationFn: async (): Promise<Dados> => {
      const { inicio, fim } = limitesDoMes(mes)
      const [ind, linhas] = await Promise.all([
        chamarRpc('indicadores_admin', { p_inicio: inicio, p_fim: fim }),
        // A lista filtra pela data de registro: busca os registrados em até um ano antes do mês.
        chamarRpc('relatorio_itens_admin', {
          p_inicio: `${Number(mes.slice(0, 4)) - 1}${mes.slice(4)}-01`,
          p_fim: fim,
        }),
      ])
      const devolucoes = linhas
        .filter((l) => l.data_devolucao && l.data_devolucao >= inicio && l.data_devolucao <= fim)
        .sort((a, b) => a.data_devolucao!.localeCompare(b.data_devolucao!))
      return { mes, inicio, fim, ind, devolucoes }
    },
    onSuccess: setDados,
    onError: (e) => toast.error(mensagemErro(e)),
  })

  return (
    <div className="flex items-end gap-2">
      <div className="grid gap-1">
        <label htmlFor="relatorio-mes" className="text-xs font-medium text-muted-foreground">
          Mês do relatório
        </label>
        <Input
          id="relatorio-mes"
          type="month"
          value={mes}
          max={hojeISO().slice(0, 7)}
          onChange={(e) => e.target.value && setMes(e.target.value)}
          className="w-auto"
        />
      </div>
      <Button variant="outline" onClick={() => gerar.mutate()} disabled={gerar.isPending}>
        <FileText /> {gerar.isPending ? 'Gerando…' : 'Relatório em PDF'}
      </Button>
      {dados && (
        <AreaImpressao>
          <Relatorio dados={dados} />
        </AreaImpressao>
      )}
    </div>
  )
}
