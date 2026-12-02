export const NOME_BANCO_TESTE = 'achados_perdidos_teste'

// Banco PostgreSQL local usado SOMENTE para testes (nunca o de produção).
export function urlBanco(banco?: string) {
  const url = new URL(process.env.TEST_DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/postgres')
  if (banco) url.pathname = `/${banco}`
  return url.toString()
}
