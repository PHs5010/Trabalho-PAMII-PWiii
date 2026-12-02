import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import pg from 'pg'
import { NOME_BANCO_TESTE, urlBanco } from './db/conexao'

const raiz = path.resolve(__dirname, '../..')

// Recria o banco de testes do zero: simulação do Supabase + migrações versionadas.
export default async function setup() {
  const admin = new pg.Client({ connectionString: urlBanco() })
  await admin.connect()
  await admin.query(`drop database if exists ${NOME_BANCO_TESTE} with (force)`)
  await admin.query(`create database ${NOME_BANCO_TESTE}`)
  await admin.end()

  const cliente = new pg.Client({ connectionString: urlBanco(NOME_BANCO_TESTE) })
  await cliente.connect()
  try {
    await cliente.query(readFileSync(path.join(raiz, 'tests/banco/stub/supabase_stub.sql'), 'utf8'))
    const pasta = path.join(raiz, 'supabase/migrations')
    for (const arquivo of readdirSync(pasta)
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      try {
        await cliente.query(readFileSync(path.join(pasta, arquivo), 'utf8'))
      } catch (erro) {
        throw new Error(`Falha ao aplicar ${arquivo}: ${(erro as Error).message}`)
      }
    }
  } finally {
    await cliente.end()
  }
}
