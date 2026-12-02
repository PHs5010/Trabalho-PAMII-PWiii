/**
 * Gera entrega/guia-do-codigo.html a partir de docs/apresentacao/guia-do-codigo.html,
 * acrescentando o cabeçalho HTML completo (doctype, charset, idioma) para abrir com dois cliques.
 * O arquivo em docs/ fica sem esse cabeçalho porque também é publicado como página online.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const conteudo = readFileSync(path.join(raiz, 'docs/apresentacao/guia-do-codigo.html'), 'utf8')
const destino = path.join(raiz, 'entrega/guia-do-codigo.html')

const pagina = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
</head>
<body>
${conteudo}
</body>
</html>
`
mkdirSync(path.dirname(destino), { recursive: true })
writeFileSync(destino, pagina)
console.log(`Guia do código atualizado: ${path.relative(raiz, destino)}`)
