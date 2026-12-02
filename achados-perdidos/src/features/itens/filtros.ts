/**
 * Leitura e escrita dos filtros de busca na URL, com validação de cada valor
 * (a URL pode ser editada à mão).
 */
import type { ArgsBusca, StatusItem, TipoItem } from '@/types/database'
import { CORES } from '@/lib/constantes'

export const POR_PAGINA = 12

export type Filtros = {
  q: string
  tipo: TipoItem | ''
  categoria: string
  cor: string
  local: string
  de: string
  ate: string
  status: Extract<StatusItem, 'publicado' | 'em_devolucao'> | ''
  ordem: 'recentes' | 'antigos' | 'relevancia'
  pagina: number
}

export const FILTROS_VAZIOS: Filtros = {
  q: '',
  tipo: '',
  categoria: '',
  cor: '',
  local: '',
  de: '',
  ate: '',
  status: '',
  ordem: 'recentes',
  pagina: 1,
}

const DATA = /^\d{4}-\d{2}-\d{2}$/
const INTEIRO = /^\d{1,5}$/

/** Lê os filtros da URL, descartando valores inválidos (a URL pode ser editada à mão). */
export function lerFiltros(params: URLSearchParams): Filtros {
  const v = (k: string) => params.get(k)?.trim() ?? ''
  const tipo = v('tipo')
  const status = v('status')
  const ordem = v('ordem')
  const pagina = Number(v('pagina'))
  return {
    q: v('q').slice(0, 100),
    tipo: tipo === 'perdido' || tipo === 'encontrado' ? tipo : '',
    categoria: INTEIRO.test(v('categoria')) ? v('categoria') : '',
    cor: CORES.some((c) => c.valor === v('cor')) ? v('cor') : '',
    local: INTEIRO.test(v('local')) ? v('local') : '',
    de: DATA.test(v('de')) ? v('de') : '',
    ate: DATA.test(v('ate')) ? v('ate') : '',
    status: status === 'publicado' || status === 'em_devolucao' ? status : '',
    ordem: ordem === 'antigos' || ordem === 'relevancia' ? ordem : 'recentes',
    pagina: Number.isInteger(pagina) && pagina > 0 && pagina < 10_000 ? pagina : 1,
  }
}

/** Gera a URL de busca omitindo valores padrão. */
export function escreverFiltros(filtros: Partial<Filtros>): URLSearchParams {
  const params = new URLSearchParams()
  const completo = { ...FILTROS_VAZIOS, ...filtros }
  for (const [chave, valor] of Object.entries(completo)) {
    if (valor === '' || valor === FILTROS_VAZIOS[chave as keyof Filtros]) continue
    params.set(chave, String(valor))
  }
  return params
}

export function paraArgsBusca(f: Filtros): ArgsBusca {
  return {
    p_texto: f.q || undefined,
    p_tipo: f.tipo || undefined,
    p_categoria_id: f.categoria ? Number(f.categoria) : undefined,
    p_cor: f.cor || undefined,
    p_local_id: f.local ? Number(f.local) : undefined,
    p_data_inicio: f.de || undefined,
    p_data_fim: f.ate || undefined,
    p_status: f.status || undefined,
    p_ordem: f.ordem,
    p_pagina: f.pagina,
    p_por_pagina: POR_PAGINA,
  }
}

export function contarFiltrosAtivos(f: Filtros) {
  return (['tipo', 'categoria', 'cor', 'local', 'de', 'ate', 'status'] as const).filter((k) => f[k] !== '').length
}
