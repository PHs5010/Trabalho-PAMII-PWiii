/**
 * Garante os padrões de código descritos em CONTRIBUTING.md: todo módulo de
 * src/ começa com um comentário de documentação e nenhum código usa `any`.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const raiz = path.resolve(__dirname, '../..')

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = path.join(dir, nome)
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho]
  })
}

const codigo = (pasta: string) => arquivos(path.join(raiz, pasta)).filter((f) => /\.(ts|tsx)$/.test(f))

describe('padrões de código', () => {
  it('todo módulo de src/ (fora os testes) começa com um comentário de documentação', () => {
    const semCabecalho = codigo('src')
      .filter((f) => !f.includes('.test.'))
      .filter((f) => !/^\s*(\/\*\*|\/\/)/.test(readFileSync(f, 'utf8').slice(0, 400)))
      .map((f) => path.relative(raiz, f))
    expect(semCabecalho).toEqual([])
  })

  it('nenhum código usa o tipo any', () => {
    const comAny = ['src', 'tests', 'config']
      .flatMap(codigo)
      .filter((f) => !f.endsWith('padroes.test.ts')) // este arquivo contém a própria expressão de busca
      .filter((f) => /:\s*any\b|\bas any\b|<any>/.test(readFileSync(f, 'utf8')))
      .map((f) => path.relative(raiz, f))
    expect(comAny).toEqual([])
  })
})
