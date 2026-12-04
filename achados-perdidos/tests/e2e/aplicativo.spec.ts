import { expect, test } from '@playwright/test'

/** O site publicado pode ser instalado como aplicativo (PWA) e abre sem internet. */
test('manifesto, ícones e service worker do aplicativo', async ({ page, context }) => {
  await page.goto('/')
  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  const resposta = await page.request.get(href!)
  expect(resposta.ok()).toBe(true)
  const manifesto = await resposta.json()
  expect(manifesto).toMatchObject({ display: 'standalone', start_url: '/', lang: 'pt-BR' })
  for (const icone of manifesto.icons as { src: string; purpose: string }[]) {
    const r = await page.request.get(icone.src)
    expect(r.headers()['content-type'], icone.src).toContain('image/png')
  }
  expect(manifesto.icons.some((i: { purpose: string }) => i.purpose === 'maskable')).toBe(true)

  // O service worker assume a página e guarda os arquivos do site.
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined))
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)

  // Sem internet, o app ainda abre (as telas; os dados precisam de conexão).
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await context.setOffline(false)
})
