/**
 * Gráfico de barras acessível, sem bibliotecas: barras focáveis com dica e tabela equivalente
 * para leitores de tela. Uma série só, portanto sem legenda (o título nomeia a série).
 */
import { useId, useState } from 'react'
import { cn } from '@/lib/utils'

export type PontoGrafico = { rotulo: string; valor: number; rotuloLongo?: string }

type Props = {
  titulo: string
  dados: PontoGrafico[]
  orientacao: 'colunas' | 'barras'
  unidade: [singular: string, plural: string]
  /** Rótulo das colunas da tabela alternativa. */
  rotuloCategoria: string
}

function passoLimpo(maximo: number) {
  const bruto = Math.max(1, maximo) / 4
  const potencia = 10 ** Math.floor(Math.log10(bruto))
  return [1, 2, 5, 10].map((m) => m * potencia).find((p) => p >= bruto) ?? potencia * 10
}

/**
 * Gráfico de barras de uma série (sem legenda: o título nomeia a série).
 * Barras finas (≤ 24px), ponta arredondada de 4px, dica ao passar o mouse/focar,
 * e tabela equivalente para leitores de tela e impressão.
 */
export function GraficoBarras({ titulo, dados, orientacao, unidade, rotuloCategoria }: Props) {
  const [ativo, setAtivo] = useState<number | null>(null)
  const id = useId()
  const maximoDados = Math.max(0, ...dados.map((d) => d.valor))
  const passo = passoLimpo(maximoDados)
  const topo = Math.max(passo, Math.ceil(maximoDados / passo) * passo)
  const ticks = Array.from({ length: Math.round(topo / passo) + 1 }, (_, i) => i * passo)
  const formatar = (v: number) => `${v.toLocaleString('pt-BR')} ${v === 1 ? unidade[0] : unidade[1]}`
  const indiceMaximo = dados.findIndex((d) => d.valor === maximoDados && maximoDados > 0)

  const dica = (i: number) =>
    ativo === i && (
      <span
        role="tooltip"
        id={`${id}-dica`}
        className="pointer-events-none relative z-10 block rounded-md border bg-popover px-2 py-1 text-xs whitespace-nowrap text-popover-foreground shadow-md"
      >
        <strong>{dados[i].rotuloLongo ?? dados[i].rotulo}</strong>: {formatar(dados[i].valor)}
      </span>
    )

  // Cada barra é um botão: recebe foco pelo teclado e mostra a dica (o valor também está na tabela).
  const interacao = (i: number) => ({
    type: 'button' as const,
    onMouseEnter: () => setAtivo(i),
    onMouseLeave: () => setAtivo(null),
    onFocus: () => setAtivo(i),
    onBlur: () => setAtivo(null),
    'aria-label': `${dados[i].rotuloLongo ?? dados[i].rotulo}: ${formatar(dados[i].valor)}`,
  })

  return (
    <figure className="space-y-3">
      <figcaption className="sr-only">{titulo}</figcaption>
      {orientacao === 'colunas' ? (
        <div className="relative pl-8" aria-hidden={false}>
          <div className="relative h-48">
            {ticks.map((t) => (
              <div
                key={t}
                className="absolute inset-x-0 border-t border-grade"
                style={{ bottom: `${(t / topo) * 100}%` }}
              >
                <span className="absolute -left-8 -translate-y-1/2 text-xs text-muted-foreground">{t}</span>
              </div>
            ))}
            <div className="absolute inset-0 flex items-end justify-around gap-0.5">
              {dados.map((d, i) => (
                <button
                  key={d.rotulo}
                  className="relative flex h-full flex-1 cursor-default items-end justify-center outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  {...interacao(i)}
                >
                  <span
                    className={cn(
                      'block w-full max-w-6 rounded-t-[4px] bg-grafico transition-opacity',
                      ativo !== null && ativo !== i && 'opacity-60',
                    )}
                    style={{ height: `${(d.valor / topo) * 100}%`, minHeight: d.valor > 0 ? 2 : 0 }}
                  />
                  {i === indiceMaximo && ativo === null && (
                    <span
                      className="absolute text-xs font-medium text-foreground"
                      style={{ bottom: `calc(${(d.valor / topo) * 100}% + 4px)` }}
                    >
                      {d.valor}
                    </span>
                  )}
                  {/* A dica abre para dentro do gráfico, para não sair da tela nas barras das pontas. */}
                  <span className={cn('absolute bottom-full mb-1', i < dados.length / 2 ? 'left-0' : 'right-0')}>
                    {dica(i)}
                  </span>
                </button>
              ))}
            </div>
          </div>
          <div className="mt-1 flex justify-around gap-0.5">
            {dados.map((d) => (
              <span key={d.rotulo} className="flex-1 truncate text-center text-xs text-muted-foreground">
                {d.rotulo}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <ul className="space-y-2">
          {dados.map((d, i) => (
            <li key={d.rotulo} className="grid grid-cols-[minmax(0,9rem)_1fr] items-center gap-3">
              <span className="truncate text-sm text-muted-foreground" title={d.rotulo}>
                {d.rotulo}
              </span>
              <button
                className="relative flex w-full cursor-default items-center gap-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                {...interacao(i)}
              >
                <span
                  className={cn(
                    'block h-5 rounded-r-[4px] bg-grafico transition-opacity',
                    ativo !== null && ativo !== i && 'opacity-60',
                  )}
                  style={{ width: `${(d.valor / topo) * 100}%`, minWidth: d.valor > 0 ? 2 : 0 }}
                />
                <span className="text-xs font-medium text-foreground">{d.valor}</span>
                <span className="absolute bottom-full left-0 mb-1">{dica(i)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">Ver como tabela</summary>
        <table className="mt-2 w-full text-left">
          <caption className="sr-only">{titulo}</caption>
          <thead>
            <tr className="border-b">
              <th scope="col" className="py-1 font-medium">
                {rotuloCategoria}
              </th>
              <th scope="col" className="py-1 text-right font-medium">
                Quantidade
              </th>
            </tr>
          </thead>
          <tbody>
            {dados.map((d) => (
              <tr key={d.rotulo} className="border-b last:border-0">
                <td className="py-1">{d.rotuloLongo ?? d.rotulo}</td>
                <td className="py-1 text-right tabular-nums">{d.valor}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}
