import { execSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { expect, test } from '@playwright/test'

/**
 * O arquivo único (npm run build:arquivo) aberto direto do disco, como num duplo clique:
 * sem servidor e sem internet.
 */
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const arquivo = pathToFileURL(path.join(raiz, 'dist-arquivo/index.html')).href

test.beforeAll(() => {
  execSync('npx vite build --mode arquivo-unico', { cwd: raiz, stdio: 'ignore' })
})

test('abre com duplo clique, sem servidor nem internet, e o fluxo funciona', async ({ page }) => {
  const externas: string[] = []
  await page.route(/^(?!file:|data:|blob:)/, (rota) => {
    externas.push(rota.request().url())
    return rota.abort()
  })
  const erros: string[] = []
  page.on('pageerror', (e) => erros.push(e.message))

  await page.goto(arquivo)
  await expect(page.getByRole('region', { name: 'Modo demonstração' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Perdeu ou encontrou algo')
  // Sem aplicativo instalável no arquivo aberto do disco.
  await expect(page.locator('link[rel="manifest"]')).toHaveCount(0)

  await page.getByRole('link', { name: 'Entrar' }).click()
  await page.getByRole('button', { name: 'Entrar como Bruno' }).click()
  await expect(page.getByRole('button', { name: /Bruno — menu da conta/ })).toBeVisible()

  await page.getByRole('navigation', { name: 'Navegação principal' }).getByRole('link', { name: 'Objetos' }).click()
  await page.getByRole('searchbox', { name: 'Buscar objetos' }).fill('garrafa termca')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await page.getByRole('link', { name: 'Garrafa térmica azul' }).first().click()
  await page.getByRole('link', { name: 'Pedir recuperação' }).click()
  await page.getByLabel(/Por que você acredita/).fill('Perdi no intervalo, perto da cantina.')
  await page.getByLabel(/Características que só o dono/).fill('Tem um adesivo de estrela na base.')
  await page.getByRole('checkbox').click()
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Pedido: Garrafa térmica azul' })).toBeVisible()

  // Fechar e abrir de novo: a sessão e o pedido continuam guardados no navegador.
  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: 'Pedido: Garrafa térmica azul' })).toBeVisible()

  expect(externas).toEqual([])
  expect(erros).toEqual([])
})
