/**
 * Chamada tipada às funções do banco (RPC). Os tipos de entrada e saída vêm de types/database.ts.
 */
import { obterSupabase } from './supabase'
import type { Database } from '@/types/database'

type Funcoes = Database['public']['Functions']

/** Chama uma função RPC tipada e lança o erro do banco (tratado por mensagemErro). */
export async function chamarRpc<N extends keyof Funcoes>(
  nome: N,
  ...args: Funcoes[N]['Args'] extends Record<string, never> ? [] : [Funcoes[N]['Args']]
): Promise<Funcoes[N]['Returns']> {
  const supabase = obterSupabase()
  // A tipagem genérica do supabase-js não acompanha o parâmetro N; os tipos de entrada e saída vêm de Funcoes.
  const rpc = supabase.rpc.bind(supabase) as unknown as (
    n: string,
    a?: object,
  ) => PromiseLike<{ data: unknown; error: unknown }>
  const { data, error } = await rpc(nome, args[0])
  if (error) throw error
  return data as Funcoes[N]['Returns']
}

/** Total de uma listagem paginada (coluna total da primeira linha). */
export function totalDe(linhas: { total: number | string }[] | null | undefined) {
  return linhas?.length ? Number(linhas[0].total) : 0
}
