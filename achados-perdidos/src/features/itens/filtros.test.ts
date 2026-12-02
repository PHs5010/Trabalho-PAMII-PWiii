import { describe, expect, it } from 'vitest'
import { escreverFiltros, FILTROS_VAZIOS, lerFiltros, paraArgsBusca } from './filtros'

describe('filtros de busca na URL', () => {
  it('lê filtros válidos e converte para os argumentos da RPC', () => {
    const f = lerFiltros(
      new URLSearchParams(
        'q=garrafa&tipo=encontrado&categoria=2&cor=azul&local=3&de=2026-01-01&pagina=2&ordem=antigos',
      ),
    )
    expect(paraArgsBusca(f)).toEqual({
      p_texto: 'garrafa',
      p_tipo: 'encontrado',
      p_categoria_id: 2,
      p_cor: 'azul',
      p_local_id: 3,
      p_data_inicio: '2026-01-01',
      p_data_fim: undefined,
      p_status: undefined,
      p_ordem: 'antigos',
      p_pagina: 2,
      p_por_pagina: 12,
    })
  })

  it('descarta valores inválidos ou maliciosos', () => {
    const f = lerFiltros(
      new URLSearchParams('tipo=x&categoria=1;drop&cor=neon&de=ontem&status=removido&pagina=-3&ordem=aleatoria'),
    )
    expect(f).toEqual(FILTROS_VAZIOS)
  })

  it('gera URL sem valores padrão e é reversível', () => {
    const params = escreverFiltros({ q: 'estojo', cor: 'preto', pagina: 1 })
    expect(params.toString()).toBe('q=estojo&cor=preto')
    expect(lerFiltros(params)).toEqual({ ...FILTROS_VAZIOS, q: 'estojo', cor: 'preto' })
  })
})
