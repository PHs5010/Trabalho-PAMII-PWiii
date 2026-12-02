import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { cabecalhosSeguranca, ORIGEM_SUPABASE_PRODUCAO } from '../../config/cabecalhos-seguranca'

const raiz = path.resolve(__dirname, '../..')
const esperado = cabecalhosSeguranca(ORIGEM_SUPABASE_PRODUCAO)

describe('cabeçalhos de segurança de produção', () => {
  it('vercel.json usa exatamente os cabeçalhos da fonte única', () => {
    const vercel = JSON.parse(readFileSync(path.join(raiz, 'vercel.json'), 'utf8'))
    const aplicados = Object.fromEntries(
      vercel.headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value]),
    )
    expect(aplicados).toEqual(esperado)
  })

  it('public/_headers (Netlify) usa os mesmos cabeçalhos', () => {
    const linhas = readFileSync(path.join(raiz, 'public/_headers'), 'utf8').trim().split('\n').slice(1)
    const aplicados = Object.fromEntries(
      linhas.map((l) => {
        const i = l.indexOf(':')
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()]
      }),
    )
    expect(aplicados).toEqual(esperado)
  })

  it('a CSP bloqueia scripts externos, iframes e plugins', () => {
    const csp = esperado['Content-Security-Policy']
    expect(csp).toContain("script-src 'self'")
    expect(csp).not.toMatch(/script-src[^;]*unsafe/)
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).toContain("object-src 'none'")
  })
})
