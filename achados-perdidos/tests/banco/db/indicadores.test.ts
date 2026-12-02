import { describe, expect, it } from 'vitest'
import { emTransacao } from './auxiliares'
import { criarItem, definirStatus, hojeMenos } from './fabricas'

const periodo = { inicio: hojeMenos(30), fim: hojeMenos(0) }

describe('indicadores_admin', () => {
  it('calcula a taxa de recuperação pela fórmula documentada', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const aluno = await s.criarUsuario()
      // 4 encontrados publicados (1 devolvido), 1 em moderação e 1 removido (fora do denominador)
      const publicados = []
      for (let n = 0; n < 4; n++) publicados.push(await criarItem(s, admin, { p_tipo: 'encontrado' }))
      await criarItem(s, aluno, { p_tipo: 'encontrado' })
      const removido = await criarItem(s, admin, { p_tipo: 'encontrado' })
      await definirStatus(s, removido, 'removido')
      await s.como(admin)
      await s.consultar(`select public.confirmar_devolucao($1, $2, p_recebedor_nome => 'Dono')`, [
        publicados[0],
        hojeMenos(0),
      ])
      await criarItem(s, aluno) // perdido

      await s.como(admin)
      const [{ i }] = await s.consultar<{ i: Record<string, unknown> }>(
        `select public.indicadores_admin($1, $2) as i`,
        [periodo.inicio, periodo.fim],
      )
      expect(i).toMatchObject({
        total_registrados: 7,
        encontrados_registrados: 6,
        perdidos_registrados: 1,
        encontrados_publicados: 4,
        encontrados_devolvidos: 1,
        taxa_recuperacao: 25.0,
        devolucoes_no_periodo: 1,
        aguardando_moderacao: 1,
        registros_ativos: 4,
      })
      // Confere com contagem direta no banco.
      await s.comoSistema()
      const [{ ativos }] = await s.consultar(
        `select count(*)::int as ativos from public.itens where status in ('publicado','em_devolucao')`,
      )
      expect(i.registros_ativos).toBe(ativos)
    })
  })

  it('sem encontrados publicados a taxa é nula (não 0%) e a série mensal vem com zeros', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      await s.como(admin)
      const [{ i }] = await s.consultar<{
        i: { taxa_recuperacao: unknown; devolucoes_por_mes: { total: number }[]; por_categoria: unknown[] }
      }>(`select public.indicadores_admin($1, $2) as i`, ['2026-01-01', '2026-03-31'])
      expect(i.taxa_recuperacao).toBeNull()
      expect(i.devolucoes_por_mes).toEqual([
        { mes: '2026-01', total: 0 },
        { mes: '2026-02', total: 0 },
        { mes: '2026-03', total: 0 },
      ])
      expect(i.por_categoria).toEqual([])
    })
  })

  it('filtra por categoria', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      await criarItem(s, admin, { p_categoria_id: 2 })
      await criarItem(s, admin, { p_categoria_id: 5 })
      await s.como(admin)
      const [{ i }] = await s.consultar<{ i: { total_registrados: number; por_categoria: { categoria: string }[] } }>(
        `select public.indicadores_admin($1, $2, 5::smallint) as i`,
        [periodo.inicio, periodo.fim],
      )
      expect(i.total_registrados).toBe(1)
      expect(i.por_categoria.map((c) => c.categoria)).toEqual(['Eletrônicos'])
    })
  })

  it('recusa período inválido e usuário comum', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true })
      const aluno = await s.criarUsuario()
      await s.como(admin)
      expect((await s.falha(`select public.indicadores_admin('2026-05-01', '2026-01-01')`)).hint).toBe(
        'dados_invalidos',
      )
      expect((await s.falha(`select public.indicadores_admin('2020-01-01', '2026-01-01')`)).hint).toBe(
        'dados_invalidos',
      )
      await s.como(aluno)
      expect((await s.falha(`select public.indicadores_admin($1, $2)`, [periodo.inicio, periodo.fim])).hint).toBe(
        'sem_permissao',
      )
      expect(
        (await s.falha(`select * from public.relatorio_itens_admin($1, $2)`, [periodo.inicio, periodo.fim])).hint,
      ).toBe('sem_permissao')
      expect(
        (await s.falha(`select * from public.itens_no_periodo($1, $2, null)`, [periodo.inicio, periodo.fim])).code,
      ).toBe('42501')
    })
  })
})

describe('relatorio_itens_admin', () => {
  it('não inclui dados pessoais nem características ocultas', async () => {
    await emTransacao(async (s) => {
      const admin = await s.criarUsuario({ admin: true, nome: 'Nome Que Não Pode Vazar' })
      await criarItem(s, admin, { p_tipo: 'encontrado', p_caracteristicas: 'segredo-de-verificacao' })
      await s.como(admin)
      const linhas = await s.consultar(`select * from public.relatorio_itens_admin($1, $2)`, [
        periodo.inicio,
        periodo.fim,
      ])
      expect(linhas).toHaveLength(1)
      const texto = JSON.stringify(linhas)
      expect(texto).not.toContain('Nome Que Não Pode Vazar')
      expect(texto).not.toContain('segredo-de-verificacao')
      expect(texto).not.toContain('@')
    })
  })
})
