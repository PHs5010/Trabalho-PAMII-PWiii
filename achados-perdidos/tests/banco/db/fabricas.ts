import { randomUUID } from 'node:crypto'
import type { Sessao } from './auxiliares'

export type DadosItem = {
  p_id?: string
  p_tipo?: 'perdido' | 'encontrado'
  p_titulo?: string
  p_descricao?: string
  p_categoria_id?: number
  p_local_id?: number
  p_data_ocorrencia?: string
  p_cor?: string
  p_consentimento?: boolean
  p_local_detalhe?: string | null
  p_marca?: string | null
  p_dados_extras?: Record<string, unknown>
  p_caracteristicas?: string | null
  p_informacoes?: string | null
}

export function hojeMenos(dias: number) {
  const data = new Date(Date.now() - dias * 86_400_000)
  return data.toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

export function dadosItem(dados: DadosItem = {}): Required<DadosItem> {
  return {
    p_id: randomUUID(),
    p_tipo: 'perdido',
    p_titulo: 'Garrafa térmica azul',
    p_descricao: 'Garrafa térmica de metal, perdida perto da cantina.',
    p_categoria_id: 2,
    p_local_id: 3,
    p_data_ocorrencia: hojeMenos(2),
    p_cor: 'azul',
    p_consentimento: true,
    p_local_detalhe: null,
    p_marca: null,
    p_dados_extras: {},
    p_caracteristicas: null,
    p_informacoes: null,
    ...dados,
  }
}

/** Monta a chamada SQL de uma função com argumentos nomeados (como faz o PostgREST). */
export function chamada(funcao: string, args: Record<string, unknown>) {
  const nomes = Object.keys(args)
  return {
    sql: `select * from public.${funcao}(${nomes.map((n, i) => `${n} => $${i + 1}`).join(', ')})`,
    params: Object.values(args).map((v) =>
      v !== null && typeof v === 'object' && !Array.isArray(v) ? JSON.stringify(v) : v,
    ),
  }
}

/** Cria um objeto pela RPC, como o usuário informado. */
export async function criarItem(s: Sessao, usuario: string, dados: DadosItem = {}) {
  const args = dadosItem(dados)
  await s.como(usuario)
  const { sql, params } = chamada('criar_item', args)
  await s.consultar(sql, params)
  return args.p_id
}

/** Muda o status diretamente como sistema (simula a moderação, implementada na Fase 4). */
export async function definirStatus(s: Sessao, item: string, ...status: string[]) {
  await s.comoSistema()
  for (const st of status) await s.consultar(`update public.itens set status = $2 where id = $1`, [item, st])
}
