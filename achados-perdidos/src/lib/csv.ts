/**
 * Gera CSV compatível com o Excel em português (separador ";" e BOM UTF-8).
 * Células que começam com = + - @ recebem um apóstrofo para evitar injeção de fórmulas.
 */
export function gerarCsv(colunas: { chave: string; titulo: string }[], linhas: Record<string, unknown>[]) {
  const celula = (valor: unknown) => {
    let texto = valor === null || valor === undefined ? '' : String(valor)
    if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`
    return /[";\n\r]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto
  }
  const cabecalho = colunas.map((c) => celula(c.titulo)).join(';')
  const corpo = linhas.map((l) => colunas.map((c) => celula(l[c.chave])).join(';'))
  return '﻿' + [cabecalho, ...corpo].join('\r\n')
}

export function baixarArquivo(conteudo: string, nome: string, tipo = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  const a = document.createElement('a')
  a.href = url
  a.download = nome
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
