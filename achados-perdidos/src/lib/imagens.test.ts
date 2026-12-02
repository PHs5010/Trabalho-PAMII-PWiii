import { describe, expect, it } from 'vitest'
import { detectarTipoImagem, dimensoesReduzidas, validarArquivoImagem } from './imagens'

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
const WEBP = [...'RIFF']
  .map((c) => c.charCodeAt(0))
  .concat(
    [0, 0, 0, 0],
    [...'WEBP'].map((c) => c.charCodeAt(0)),
  )

describe('imagens', () => {
  it('detecta o formato pelos bytes iniciais', () => {
    expect(detectarTipoImagem(new Uint8Array(JPEG))).toBe('image/jpeg')
    expect(detectarTipoImagem(new Uint8Array(PNG))).toBe('image/png')
    expect(detectarTipoImagem(new Uint8Array(WEBP))).toBe('image/webp')
    expect(detectarTipoImagem(new TextEncoder().encode('%PDF-1.7 fingindo'))).toBeNull()
  })

  it('recusa arquivo que não é imagem mesmo com extensão .jpg', async () => {
    const falso = new File(['<script>alert(1)</script>'], 'foto.jpg', { type: 'image/jpeg' })
    expect(await validarArquivoImagem(falso)).toBe('Envie uma imagem JPG, PNG ou WebP.')
    const vazio = new File([], 'vazio.png', { type: 'image/png' })
    expect(await validarArquivoImagem(vazio)).toBe('O arquivo está vazio.')
    const ok = new File([new Uint8Array(PNG)], 'ok.png', { type: 'image/png' })
    expect(await validarArquivoImagem(ok)).toBeNull()
  })

  it('reduz proporcionalmente para no máximo 1600 px', () => {
    expect(dimensoesReduzidas(4000, 3000)).toEqual({ largura: 1600, altura: 1200 })
    expect(dimensoesReduzidas(1000, 3200)).toEqual({ largura: 500, altura: 1600 })
    expect(dimensoesReduzidas(800, 600)).toEqual({ largura: 800, altura: 600 })
  })
})
