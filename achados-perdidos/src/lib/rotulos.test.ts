import { describe, expect, it } from 'vitest'
import { formatarData, rotuloCor } from './rotulos'

describe('rótulos', () => {
  it('formata datas sem deslocar o dia por causa do fuso', () => {
    expect(formatarData('2026-03-01')).toBe('01/03/2026')
    expect(formatarData('2026-03-01T02:00:00Z')).toBe('01/03/2026')
    expect(formatarData(null)).toBe('—')
  })
  it('traduz cores', () => {
    expect(rotuloCor('azul')).toBe('Azul')
    expect(rotuloCor('desconhecida')).toBe('desconhecida')
  })
})
