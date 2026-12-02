/**
 * Tratamento de imagens no navegador: confere o formato pelos bytes, reduz para no máximo
 * 1600 px e remove os metadados (incluindo a localização GPS do celular).
 */
export const TIPOS_ACEITOS = ['image/jpeg', 'image/png', 'image/webp'] as const
export const TAMANHO_MAX_ORIGINAL = 15 * 1024 * 1024 // antes da compressão
export const TAMANHO_MAX_FINAL = 5 * 1024 * 1024 // limite do bucket
export const LADO_MAXIMO = 1600
export const MAX_IMAGENS = 3

/** Identifica o formato pelos primeiros bytes (não confia na extensão nem no tipo informado). */
export function detectarTipoImagem(bytes: Uint8Array): (typeof TIPOS_ACEITOS)[number] | null {
  const b = bytes
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (
    b.length >= 8 &&
    b[0] === 0x89 &&
    b[1] === 0x50 &&
    b[2] === 0x4e &&
    b[3] === 0x47 &&
    b[4] === 0x0d &&
    b[5] === 0x0a &&
    b[6] === 0x1a &&
    b[7] === 0x0a
  )
    return 'image/png'
  if (
    b.length >= 12 &&
    String.fromCharCode(...b.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...b.slice(8, 12)) === 'WEBP'
  )
    return 'image/webp'
  return null
}

function lerBytes(blob: Blob) {
  return new Promise<Uint8Array>((resolver, rejeitar) => {
    const leitor = new FileReader()
    leitor.onload = () => resolver(new Uint8Array(leitor.result as ArrayBuffer))
    leitor.onerror = () => rejeitar(leitor.error)
    leitor.readAsArrayBuffer(blob)
  })
}

export async function validarArquivoImagem(arquivo: File): Promise<string | null> {
  if (arquivo.size === 0) return 'O arquivo está vazio.'
  if (arquivo.size > TAMANHO_MAX_ORIGINAL) return 'A imagem deve ter no máximo 15 MB.'
  const cabecalho = await lerBytes(arquivo.slice(0, 16))
  if (!detectarTipoImagem(cabecalho)) return 'Envie uma imagem JPG, PNG ou WebP.'
  return null
}

export function dimensoesReduzidas(largura: number, altura: number, max = LADO_MAXIMO) {
  const escala = Math.min(1, max / Math.max(largura, altura))
  return { largura: Math.round(largura * escala), altura: Math.round(altura * escala) }
}

export type ImagemProcessada = { blob: Blob; mime: 'image/webp' | 'image/jpeg'; largura: number; altura: number }

/**
 * Redesenha a imagem em um canvas: reduz para no máximo 1600 px e remove todos os
 * metadados (EXIF, incluindo a localização GPS do celular), pois só os pixels são copiados.
 */
export async function processarImagem(arquivo: File): Promise<ImagemProcessada> {
  const bitmap = await createImageBitmap(arquivo, { imageOrientation: 'from-image' })
  const { largura, altura } = dimensoesReduzidas(bitmap.width, bitmap.height)
  const canvas = document.createElement('canvas')
  canvas.width = largura
  canvas.height = altura
  const contexto = canvas.getContext('2d')
  if (!contexto) throw new Error('Não foi possível processar a imagem neste navegador.')
  contexto.drawImage(bitmap, 0, 0, largura, altura)
  bitmap.close()

  const gerar = (tipo: string, qualidade: number) =>
    new Promise<Blob | null>((resolver) => canvas.toBlob(resolver, tipo, qualidade))

  let blob = await gerar('image/webp', 0.82)
  // Navegadores sem suporte a WebP devolvem PNG: nesse caso usa JPEG.
  if (!blob || blob.type !== 'image/webp') blob = await gerar('image/jpeg', 0.85)
  if (!blob) throw new Error('Não foi possível processar a imagem.')
  if (blob.size > TAMANHO_MAX_FINAL) throw new Error('A imagem continua grande demais após a compressão.')
  return { blob, mime: blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg', largura, altura }
}
