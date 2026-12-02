import { randomUUID } from 'node:crypto'
import pg from 'pg'
import { afterAll } from 'vitest'
import { NOME_BANCO_TESTE, urlBanco } from './conexao'

const pool = new pg.Pool({ connectionString: urlBanco(NOME_BANCO_TESTE), max: 2 })
afterAll(() => pool.end())

export type ErroBanco = { message: string; hint?: string; code?: string }

/**
 * Executa os comandos como se viessem da API do Supabase, sempre dentro de uma
 * transação desfeita ao final do teste (isolamento entre testes).
 */
export class Sessao {
  private readonly cliente: pg.PoolClient

  constructor(cliente: pg.PoolClient) {
    this.cliente = cliente
  }

  /** Executa como superusuário (equivale ao painel/migrações; ignora RLS). */
  async comoSistema() {
    await this.cliente.query('reset role')
    await this.cliente.query(`select set_config('request.jwt.claims', '', true)`)
  }

  /** Executa como visitante (papel anon). */
  async comoVisitante() {
    await this.cliente.query('reset role')
    await this.cliente.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ role: 'anon' })])
    await this.cliente.query('set local role anon')
  }

  /** Executa como usuário autenticado. */
  async como(usuarioId: string) {
    await this.cliente.query('reset role')
    await this.cliente.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: usuarioId, role: 'authenticated' }),
    ])
    await this.cliente.query('set local role authenticated')
  }

  async consultar<T extends pg.QueryResultRow = Record<string, unknown>>(sql: string, params: unknown[] = []) {
    return (await this.cliente.query<T>(sql, params)).rows
  }

  /** Executa um comando que deve falhar; devolve o erro sem abortar a transação. */
  async falha(sql: string, params: unknown[] = []): Promise<ErroBanco> {
    await this.cliente.query('savepoint tentativa')
    try {
      await this.cliente.query(sql, params)
    } catch (erro) {
      await this.cliente.query('rollback to savepoint tentativa')
      return erro as ErroBanco
    }
    await this.cliente.query('release savepoint tentativa')
    throw new Error(`Era esperado que o comando falhasse: ${sql}`)
  }

  /** Cria um usuário no auth.users (o trigger cria o perfil). Executa como sistema. */
  async criarUsuario(opcoes: { email?: string; nome?: string; admin?: boolean; metadados?: object } = {}) {
    await this.comoSistema()
    const email = opcoes.email ?? `teste-${randomUUID().slice(0, 8)}@aluno.cps.sp.gov.br`
    const [{ id }] = await this.consultar<{ id: string }>(
      `insert into auth.users (email, raw_user_meta_data) values ($1, $2) returning id`,
      [email, JSON.stringify({ nome: opcoes.nome ?? 'Pessoa de Teste', ...opcoes.metadados })],
    )
    if (opcoes.admin) await this.consultar(`update public.perfis set papel = 'admin' where id = $1`, [id])
    return id
  }
}

export async function emTransacao(teste: (sessao: Sessao) => Promise<void>) {
  const cliente = await pool.connect()
  try {
    await cliente.query('begin')
    await teste(new Sessao(cliente))
  } finally {
    await cliente.query('rollback')
    cliente.release()
  }
}
