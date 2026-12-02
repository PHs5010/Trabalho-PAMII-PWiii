import { describe, expect, it } from 'vitest'
import { chaveDoRotulo, esquemaConfiguracoes, separarLinhas, slugDoNome } from './esquema-configuracoes'

describe('configurações', () => {
  const base = {
    nome_instituicao: 'ETEC',
    dominios: 'aluno.cps.sp.gov.br\ncps.sp.gov.br',
    emails: '',
    exige_aprovacao_cadastro: false,
    moderar_perdidos: false,
    permitir_registro_encontrado: true,
    local_retirada: 'Secretaria',
    instrucoes_retirada: '',
    dias_retencao: '90',
    limite_itens_dia: '10',
    limite_solicitacoes_ativas: '5',
  }
  it('aceita um domínio por linha e recusa domínio com @', () => {
    // Os campos de contato são opcionais e viram texto vazio.
    expect(esquemaConfiguracoes.parse(base)).toMatchObject({ contato_email: '', contato_telefone: '' })
    expect(esquemaConfiguracoes.safeParse({ ...base, dominios: '@escola.br' }).success).toBe(false)
    expect(separarLinhas(' A.com ;b.org\n\n')).toEqual(['a.com', 'b.org'])
  })
  it('valida o e-mail e o telefone da secretaria', () => {
    expect(esquemaConfiguracoes.safeParse({ ...base, contato_email: 'secretaria' }).success).toBe(false)
    expect(esquemaConfiguracoes.safeParse({ ...base, contato_telefone: 'ramal 2' }).success).toBe(false)
    expect(
      esquemaConfiguracoes.safeParse({ ...base, contato_email: 'sec@escola.br', contato_telefone: '(11) 3333-4444' })
        .success,
    ).toBe(true)
  })
  it('valida os limites numéricos', () => {
    expect(esquemaConfiguracoes.safeParse({ ...base, dias_retencao: '3' }).success).toBe(false)
  })
  it('gera chaves e slugs válidos', () => {
    expect(chaveDoRotulo('Cor da tampa')).toBe('cor_da_tampa')
    expect(chaveDoRotulo('2º número')).toBe('campo_2_numero')
    expect(slugDoNome('Instrumentos Musicais!')).toBe('instrumentos-musicais')
  })
})
