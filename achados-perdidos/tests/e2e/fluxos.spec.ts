import { expect, test } from '@playwright/test'
import { IDS, simularApi } from './api-simulada'

test('teclado: o primeiro Tab mostra o atalho "Pular para o conteúdo"', async ({ page }) => {
  await simularApi(page, 'visitante')
  await page.goto('/')
  await expect(page.locator('h1')).toBeVisible()
  await page.keyboard.press('Tab')
  const atalho = page.getByRole('link', { name: 'Pular para o conteúdo' })
  await expect(atalho).toBeFocused()
  await expect(atalho).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
})

test('visitante busca pela página inicial, filtra e abre um objeto', async ({ page }) => {
  const api = await simularApi(page, 'visitante')
  await page.goto('/')
  await page.getByRole('searchbox', { name: 'O que você está procurando?' }).fill('garrafa')
  await page.getByRole('button', { name: 'Buscar', exact: true }).click()
  await expect(page).toHaveURL(/\/objetos\?q=garrafa/)
  await expect(page.getByText('2 objetos encontrados')).toBeVisible()
  const busca = api.chamadas.filter((c) => c.nome === 'buscar_itens').at(-1)
  expect(busca?.corpo).toMatchObject({ p_texto: 'garrafa', p_pagina: 1 })

  await page.getByRole('link', { name: 'Garrafa térmica azul' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Garrafa térmica azul' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Entrar para pedir a recuperação' })).toBeVisible()
})

test('rota privada leva ao login', async ({ page }) => {
  await simularApi(page, 'visitante')
  await page.goto('/meus-objetos')
  await expect(page).toHaveURL(/\/entrar\?redirecionar=%2Fmeus-objetos/)
  await expect(page.getByRole('heading', { level: 1, name: 'Entrar' })).toBeVisible()
})

test('usuário registra objeto perdido com campo específico da categoria', async ({ page }) => {
  const api = await simularApi(page, 'usuario')
  await page.goto('/objetos/novo')
  await page.getByLabel(/^Título/).fill('Garrafa térmica azul')
  await page.getByLabel(/^Categoria/).selectOption('2')
  await page.getByLabel('Capacidade aproximada').fill('500 ml')
  await page.getByLabel(/^Cor predominante/).selectOption('azul')
  await page.getByLabel(/^Descrição pública/).fill('Garrafa de metal com tampa preta.')
  await page.getByLabel(/^Onde você acha que perdeu/).selectOption('3')
  await page
    .getByLabel(/^Quando perdeu/)
    .fill(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }))
  await page.getByRole('checkbox', { name: /Confirmo que as informações/ }).click()
  await page.getByRole('button', { name: 'Registrar objeto' }).click()
  await expect(page).toHaveURL(/\/objetos\/[0-9a-f-]{36}$/)
  const criar = api.chamadas.filter((c) => c.nome === 'criar_item')
  expect(criar).toHaveLength(1)
  expect(criar[0].corpo).toMatchObject({
    p_tipo: 'perdido',
    p_categoria_id: 2,
    p_dados_extras: { capacidade: '500 ml' },
    p_consentimento: true,
  })
})

test('usuário pede a recuperação de um objeto encontrado', async ({ page }) => {
  const api = await simularApi(page, 'usuario', { solicitar_recuperacao: IDS.pedido })
  await page.goto(`/objetos/${IDS.item}`)
  await page.getByRole('link', { name: 'Pedir recuperação' }).click()
  await page.getByLabel(/Por que você acredita/).fill('Perdi no intervalo de ontem, perto da cantina.')
  await page.getByLabel(/Características que só o dono/).fill('Adesivo de gato na base e tampa preta.')
  await page.getByRole('checkbox').click()
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await expect(page).toHaveURL(new RegExp(`/minhas-solicitacoes/${IDS.pedido}$`))
  expect(api.chamadas.filter((c) => c.nome === 'solicitar_recuperacao')).toHaveLength(1)
})

test('administração aprova um objeto na fila de moderação', async ({ page }) => {
  const api = await simularApi(page, 'admin')
  await page.goto('/admin/moderacao')
  await page.getByRole('button', { name: 'Aprovar Blusa cinza' }).click()
  await expect(page.getByText('Objeto publicado.')).toBeVisible()
  expect(api.chamadas.find((c) => c.nome === 'moderar_item')?.corpo).toEqual({ p_id: IDS.item, p_aprovar: true })
})

test('usuário comum não acessa a administração', async ({ page }) => {
  await simularApi(page, 'usuario')
  await page.goto('/admin/indicadores')
  await expect(page).toHaveURL(/\/$/)
})
