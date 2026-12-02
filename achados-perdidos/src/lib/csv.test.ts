import { describe, expect, it } from 'vitest'
import { gerarCsv } from './csv'

describe('gerarCsv', () => {
  const colunas = [
    { chave: 'a', titulo: 'Título' },
    { chave: 'b', titulo: 'Valor' },
  ]

  it('usa ponto e vírgula, BOM e escapa aspas e quebras de linha', () => {
    const csv = gerarCsv(colunas, [
      { a: 'Garrafa "azul"', b: 'x;y' },
      { a: 'linha\nnova', b: null },
    ])
    expect(csv.startsWith('﻿')).toBe(true)
    expect(csv.slice(1).split('\r\n')).toEqual(['Título;Valor', '"Garrafa ""azul""";"x;y"', '"linha\nnova";'])
  })

  it('neutraliza fórmulas (injeção de CSV)', () => {
    const csv = gerarCsv(colunas, [
      { a: '=HYPERLINK("http://mal")', b: '+1' },
      { a: '-2', b: '@SUM(A1)' },
    ])
    const [, l1, l2] = csv.slice(1).split('\r\n')
    expect(l1).toBe(`"'=HYPERLINK(""http://mal"")";'+1`)
    expect(l2).toBe(`'-2;'@SUM(A1)`)
  })
})
