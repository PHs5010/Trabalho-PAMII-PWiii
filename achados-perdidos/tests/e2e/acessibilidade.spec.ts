import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { IDS, simularApi, type Papel } from './api-simulada'

const PAGINAS: [string, Papel][] = [
  ['/', 'visitante'],
  ['/objetos', 'visitante'],
  [`/objetos/${IDS.item}`, 'visitante'],
  ['/como-funciona', 'visitante'],
  ['/privacidade', 'visitante'],
  ['/termos', 'visitante'],
  ['/entrar', 'visitante'],
  ['/cadastro', 'visitante'],
  ['/recuperar-senha', 'visitante'],
  ['/objetos/novo', 'usuario'],
  ['/meus-objetos', 'usuario'],
  [`/objetos/${IDS.item}/solicitar`, 'usuario'],
  [`/minhas-solicitacoes/${IDS.pedido}`, 'usuario'],
  ['/notificacoes', 'usuario'],
  ['/perfil', 'usuario'],
  ['/admin', 'admin'],
  ['/admin/indicadores', 'admin'],
  ['/admin/moderacao', 'admin'],
  [`/admin/solicitacoes/${IDS.pedido}`, 'admin'],
  ['/admin/configuracoes', 'admin'],
]

for (const [caminho, papel] of PAGINAS) {
  test(`${caminho} (${papel}): sem violações WCAG 2.1 A/AA nem de CSP, sem rolagem horizontal`, async ({ page }) => {
    const errosCsp: string[] = []
    page.on('console', (m) => {
      if (m.type() === 'error' && /Content Security Policy/i.test(m.text())) errosCsp.push(m.text())
    })
    await simularApi(page, papel)
    const resposta = await page.goto(caminho)
    expect(resposta?.headers()['content-security-policy']).toContain("script-src 'self'")
    await expect(page.locator('h1').first()).toBeVisible()
    await page.waitForLoadState('networkidle')

    // O @axe-core/playwright traz sua própria cópia dos tipos do Playwright; o objeto é o mesmo.
    const resultado = await new AxeBuilder({
      page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'],
    })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    const resumo = resultado.violations.map(
      (v) =>
        `${v.id} (${v.impact}): ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    )
    expect(resumo).toEqual([])

    const largura = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(largura).toBeLessThanOrEqual(0)
    expect(await page.title()).toMatch(/Achados e Perdidos Digital/)
    expect(errosCsp).toEqual([])
  })
}

// Modo escuro: as mesmas regras de contraste valem para as páginas principais.
for (const [caminho, papel] of PAGINAS.filter(([c]) =>
  ['/', '/objetos', '/entrar', '/admin/indicadores'].includes(c),
)) {
  test(`${caminho} (${papel}) no modo escuro: sem violações WCAG 2.1 A/AA`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await simularApi(page, papel)
    await page.goto(caminho)
    await expect(page.locator('h1').first()).toBeVisible()
    await page.waitForLoadState('networkidle')
    const resultado = await new AxeBuilder({
      page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'],
    })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(resultado.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual(
      [],
    )
  })
}

test('botão de tema alterna entre claro e escuro e lembra a escolha', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await simularApi(page, 'visitante')
  await page.goto('/')
  await page.getByRole('button', { name: 'Usar modo escuro' }).first().click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Usar modo claro' }).first().click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
})
