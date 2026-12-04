import { describe, expect, it } from 'vitest'
import { avisoContato, contatoProibido } from './contato'

// Mesmos casos de tests/banco/db/conversas.test.ts: o navegador e o banco precisam concordar.
const CASOS: [string, string | null][] = [
  ['Me chama no 11 98765-4321', 'telefone'],
  ['(11) 9 8765 4321', 'telefone'],
  ['meu email é ana.rocha@gmail.com', 'e-mail'],
  ['olha https://exemplo.org/foto', 'link'],
  ['entra em www.site.com.br', 'link'],
  ['segue lá @ana.rocha_', 'rede social'],
  ['me chama no zap', 'rede social'],
  ['tenta pelo Instagram', 'rede social'],
  ['Achei perto da sala 12 no dia 03/12/2025 às 10h30', null],
  ['Deixei na secretaria hoje de manhã, obrigado!', null],
  ['O estojo tem 3 canetas e 2 lápis', null],
]

describe('filtro de contatos pessoais', () => {
  it.each(CASOS)('%s → %s', (texto, esperado) => {
    expect(contatoProibido(texto)).toBe(esperado)
  })

  it('explica o motivo com a mesma frase do servidor', () => {
    expect(avisoContato('telefone')).toMatch(/^Por segurança, não envie números de telefone\./)
  })
})
