import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { emTransacao } from './auxiliares'

describe('dados de demonstração (seed.sql)', () => {
  it('aplica sem erros, marca tudo como demonstração e restaura a regra de e-mails', async () => {
    await emTransacao(async (s) => {
      await s.comoSistema()
      await s.consultar(readFileSync(path.resolve(__dirname, '../../../supabase/seed.sql'), 'utf8'))
      const usuarios = await s.consultar<{ email: string }>(`select email from auth.users`)
      expect(usuarios.every((u) => u.email.endsWith('@demo.invalid'))).toBe(true)
      const itens = await s.consultar<{ titulo: string; status: string }>(`select titulo, status from public.itens`)
      expect(itens).toHaveLength(6)
      expect(itens.every((i) => i.titulo.startsWith('[DEMO] '))).toBe(true)
      expect(itens.map((i) => i.status).sort()).toEqual([
        'devolvido',
        'em_moderacao',
        'publicado',
        'publicado',
        'publicado',
        'publicado',
      ])
      const [config] = await s.consultar(`select emails_permitidos from public.configuracoes`)
      expect(config.emails_permitidos).toEqual([])
      // A garrafa perdida e a encontrada formam uma correspondência de demonstração.
      await s.como('dddddddd-0000-4000-8000-000000000002')
      const sugestoes = await s.consultar(
        `select id from public.sugerir_correspondencias('dddddddd-1000-4000-8000-000000000005')`,
      )
      expect(sugestoes.map((x) => x.id)).toContain('dddddddd-1000-4000-8000-000000000001')
    })
  })
})
