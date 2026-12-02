/**
 * Escolhe o cliente de dados: Supabase real (com .env.local) ou modo demonstração (sem ele).
 * O resto do código usa a mesma interface nos dois casos.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { criarClienteDemo } from '@/demo/cliente'
import type { Database } from '@/types/database'
import { lerAmbiente } from './env'

const ambiente = lerAmbiente()

/**
 * true quando o site não está ligado a um projeto Supabase: tudo funciona no
 * navegador com dados de exemplo (pasta src/demo). Ver docs/tecnico/modo-demonstracao.md.
 */
export const modoDemonstracao = !ambiente

const clienteDemo = modoDemonstracao ? criarClienteDemo() : null

/**
 * Cliente de dados. Com o .env.local configurado, é o Supabase real (só a chave
 * pública; as permissões são aplicadas pelas políticas RLS no banco). Sem ele, é
 * o cliente de demonstração, com a mesma interface.
 */
export const supabase: SupabaseClient<Database> = ambiente
  ? createClient<Database>(ambiente.supabaseUrl, ambiente.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : (clienteDemo as unknown as SupabaseClient<Database>)

export function obterSupabase(): SupabaseClient<Database> {
  return supabase
}

/** Apaga os dados da demonstração e recria os exemplos (só no modo demonstração). */
export async function restaurarDemonstracao() {
  await clienteDemo?.restaurarDemonstracao()
}
