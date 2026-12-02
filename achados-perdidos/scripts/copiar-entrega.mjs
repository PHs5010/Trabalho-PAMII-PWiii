/**
 * Copia o arquivo único gerado por `npm run build:arquivo` (dist-arquivo/index.html)
 * para a pasta de entrega, com um nome que diz o que ele é.
 * Escrito em Node (e não com `cp`) para funcionar também no Windows.
 */
import { copyFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const origem = path.join(raiz, 'dist-arquivo', 'index.html')
const destino = path.join(raiz, 'entrega', 'achados-perdidos-demonstracao.html')

mkdirSync(path.dirname(destino), { recursive: true })
copyFileSync(origem, destino)
console.log(`Arquivo de demonstração atualizado: ${path.relative(raiz, destino)}`)
