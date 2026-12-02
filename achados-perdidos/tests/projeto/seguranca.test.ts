import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = path.join(dir, nome)
    return statSync(caminho).isDirectory() ? arquivos(caminho) : [caminho]
  })
}

describe('segredos fora do front-end', () => {
  const raiz = path.resolve(__dirname, '../..')
  const codigo = arquivos(path.join(raiz, 'src')).filter(
    (f) => /\.(ts|tsx)$/.test(f) && !f.endsWith('seguranca.test.ts'),
  )

  it('o código do navegador não usa a chave service_role nem variáveis secretas', () => {
    for (const arquivo of codigo) {
      const texto = readFileSync(arquivo, 'utf8')
      expect(texto, arquivo).not.toMatch(/service_role|SERVICE_ROLE|sb_secret_|SUPABASE_SECRET/)
      // Um JWT literal no código indicaria chave embutida.
      expect(texto, arquivo).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/)
    }
  })

  it('apenas as variáveis públicas previstas são lidas do ambiente', () => {
    const usadas = new Set(
      codigo.flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/VITE_[A-Z_]+/g)].map((m) => m[0])),
    )
    expect([...usadas].sort()).toEqual(['VITE_ROTEAMENTO', 'VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL'])
  })

  it('.env não é versionado e o .env.example não contém chaves reais', () => {
    const gitignore = readFileSync(path.join(raiz, '.gitignore'), 'utf8')
    expect(gitignore).toMatch(/^\.env$/m)
    const exemplo = readFileSync(path.join(raiz, '.env.example'), 'utf8')
    expect(exemplo).not.toMatch(/eyJ[A-Za-z0-9_-]{20,}/)
  })
})
