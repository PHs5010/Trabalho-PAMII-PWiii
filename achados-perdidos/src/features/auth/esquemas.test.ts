import { describe, expect, it } from 'vitest'
import { destinoSeguro, esquemaCadastro, esquemaSenha } from './esquemas'

const valido = {
  nome: 'Ana Souza',
  email: ' Ana.Souza@ALUNO.cps.sp.gov.br ',
  vinculo: 'aluno' as const,
  senha: 'senhaForte1',
  confirmacao: 'senhaForte1',
  aceite: true as const,
}

describe('validação de cadastro', () => {
  it('normaliza o e-mail', () => {
    expect(esquemaCadastro.parse(valido).email).toBe('ana.souza@aluno.cps.sp.gov.br')
  })

  it.each([
    ['curta', 'abc1'],
    ['sem número', 'somenteletras'],
    ['sem letra', '12345678'],
  ])('rejeita senha %s', (_caso, senha) => {
    expect(esquemaSenha.safeParse(senha).success).toBe(false)
  })

  it('exige confirmação igual e aceite da política', () => {
    const r1 = esquemaCadastro.safeParse({ ...valido, confirmacao: 'outraSenha1' })
    expect(r1.success).toBe(false)
    expect(r1.error?.issues[0].path).toEqual(['confirmacao'])
    expect(esquemaCadastro.safeParse({ ...valido, aceite: false }).success).toBe(false)
  })
})

describe('destinoSeguro', () => {
  it('aceita caminhos internos e bloqueia externos', () => {
    expect(destinoSeguro('/meus-objetos')).toBe('/meus-objetos')
    expect(destinoSeguro('//site-malicioso.com')).toBe('/')
    expect(destinoSeguro('https://site-malicioso.com')).toBe('/')
    expect(destinoSeguro('/\\site-malicioso.com')).toBe('/')
    expect(destinoSeguro(null)).toBe('/')
  })
})
