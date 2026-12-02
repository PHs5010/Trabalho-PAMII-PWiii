import { describe, expect, it } from 'vitest'
import { mensagemErro } from './erros'

describe('mensagemErro', () => {
  it('usa a mensagem de regras de negócio do banco', () => {
    expect(
      mensagemErro({ message: 'Você já tem 5 solicitações em andamento.', hint: 'limite_excedido', code: 'P0001' }),
    ).toBe('Você já tem 5 solicitações em andamento.')
  })
  it('traduz erros de autenticação', () => {
    expect(mensagemErro({ message: 'Invalid login credentials', status: 400 })).toBe('E-mail ou senha incorretos.')
    expect(mensagemErro({ code: 'weak_password', message: 'x' })).toMatch(/Senha fraca/)
    expect(mensagemErro({ message: 'Database error saving new user' })).toMatch(/e-mail institucional/)
  })
  it('não expõe detalhes técnicos desconhecidos', () => {
    expect(mensagemErro({ message: 'relation "x" does not exist', code: '42P01' })).toBe(
      'Não foi possível concluir a ação. Tente novamente.',
    )
    expect(mensagemErro({ message: 'permission denied for table itens', code: '42501' })).toBe(
      'Você não tem permissão para esta ação.',
    )
  })
})
