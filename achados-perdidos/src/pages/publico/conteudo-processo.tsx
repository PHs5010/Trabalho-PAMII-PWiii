/**
 * Etapas do processo de recuperação, usadas na página inicial e em "Como funciona".
 */
import { ClipboardList, Search, ShieldCheck, HandHeart } from 'lucide-react'

// Etapas do processo de recuperação (usadas na página inicial e em "Como funciona").
export const ETAPAS_PROCESSO = [
  {
    icone: ClipboardList,
    titulo: 'Registre',
    texto: 'Perdeu algo? Cadastre o objeto. Encontrou? Entregue na secretaria e registre na plataforma.',
  },
  {
    icone: Search,
    titulo: 'Procure',
    texto: 'Pesquise por nome, categoria, cor, local e data. O sistema também sugere possíveis correspondências.',
  },
  {
    icone: ShieldCheck,
    titulo: 'Comprove',
    texto: 'Peça a recuperação informando detalhes que só o dono conhece. A administração confere as informações.',
  },
  {
    icone: HandHeart,
    titulo: 'Retire',
    texto: 'Com o pedido aprovado, retire o objeto pessoalmente. A entrega é confirmada e registrada.',
  },
] as const

/** As quatro etapas, numeradas (a ordem é parte da informação). */
export function ListaEtapas() {
  return (
    <ol className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
      {ETAPAS_PROCESSO.map(({ icone: Icone, titulo, texto }, indice) => (
        <li key={titulo} className="flex flex-col gap-2 border-t pt-4">
          <div className="flex items-center justify-between text-muted-foreground">
            <span className="text-sm tabular-nums">
              <span className="sr-only">Etapa </span>
              {String(indice + 1).padStart(2, '0')}
            </span>
            <Icone className="size-4" aria-hidden="true" />
          </div>
          <h3 className="text-lg font-semibold">{titulo}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">{texto}</p>
        </li>
      ))}
    </ol>
  )
}
