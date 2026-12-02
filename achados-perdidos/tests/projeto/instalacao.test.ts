import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = path.resolve(__dirname, '../..')

describe('supabase/instalar-tudo.sql', () => {
  it('contém todas as migrações, em ordem e sem alterações (regere com scripts/gerar-instalacao.sh)', () => {
    const instalacao = readFileSync(path.join(raiz, 'supabase/instalar-tudo.sql'), 'utf8')
    const pasta = path.join(raiz, 'supabase/migrations')
    let posicao = 0
    for (const arquivo of readdirSync(pasta)
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      const trecho = `-- >>>>> ${arquivo}\n${readFileSync(path.join(pasta, arquivo), 'utf8')}`
      const encontrado = instalacao.indexOf(trecho, posicao)
      expect(encontrado, arquivo).toBeGreaterThanOrEqual(posicao)
      posicao = encontrado + trecho.length
    }
  })
})
