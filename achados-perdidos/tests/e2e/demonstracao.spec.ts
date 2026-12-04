import AxeBuilder from '@axe-core/playwright'
import { crc32, deflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'

// Gera uma foto PNG válida (40x30, vermelha) para o cadastro do objeto.
function gerarPng(largura = 40, altura = 30) {
  const bloco = (tipo: string, dados: Buffer) => {
    const conteudo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados])
    const tamanho = Buffer.alloc(4)
    tamanho.writeUInt32BE(dados.length)
    const crc = Buffer.alloc(4)
    crc.writeUInt32BE(crc32(conteudo))
    return Buffer.concat([tamanho, conteudo, crc])
  }
  const cabecalho = Buffer.alloc(13)
  cabecalho.writeUInt32BE(largura, 0)
  cabecalho.writeUInt32BE(altura, 4)
  cabecalho.set([8, 2, 0, 0, 0], 8) // 8 bits, RGB
  const linha = Buffer.concat([Buffer.from([0]), Buffer.alloc(largura * 3, Buffer.from([220, 40, 40]))])
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('IDAT', deflateSync(Buffer.concat(Array(altura).fill(linha)))),
    bloco('IEND', Buffer.alloc(0)),
  ])
}
const FOTO_PNG = gerarPng()

async function entrarComo(page: Page, nome: string) {
  await page.goto('/entrar')
  await page.getByRole('button', { name: `Entrar como ${nome}` }).click()
  await expect(page).toHaveURL(/\/$/)
}

async function sair(page: Page) {
  await page.getByRole('button', { name: /menu da conta/ }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
}

test('modo demonstração: faixa, contas de exemplo e acessibilidade da página de login', async ({ page }) => {
  await page.goto('/entrar')
  await expect(page.getByRole('region', { name: 'Modo demonstração' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Contas de exemplo' })).toBeVisible()
  const axe = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])
})

test('modo demonstração: registro com foto, pedido, aprovação e devolução — sem servidor', async ({ page }) => {
  const errosNoConsole: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') errosNoConsole.push(m.text())
  })

  // 1. Ana registra um objeto encontrado com foto (vai para moderação).
  await entrarComo(page, 'Ana')
  await page.goto('/objetos/novo?tipo=encontrado')
  await page.getByLabel(/^Título/).fill('Calculadora científica cinza')
  await page.getByLabel(/^Categoria/).selectOption({ label: 'Eletrônicos' })
  await page.getByLabel(/^Cor predominante/).selectOption('cinza')
  await page.getByLabel(/^Descrição pública/).fill('Calculadora encontrada em cima de uma carteira.')
  await page.getByLabel(/^Onde encontrou/).selectOption({ label: 'Sala de aula' })
  await page
    .getByLabel(/^Quando encontrou/)
    .fill(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }))
  await page.getByLabel(/Características para conferir o dono/).fill('Nome escrito a caneta atrás: Rafa.')
  await page.locator('#fotos').setInputFiles({ name: 'calculadora.png', mimeType: 'image/png', buffer: FOTO_PNG })
  await expect(page.getByRole('img', { name: /Nova foto: calculadora.png/ })).toBeVisible()
  await page.getByRole('checkbox', { name: /Confirmo que as informações/ }).click()
  await page.getByRole('button', { name: 'Registrar objeto' }).click()
  await expect(page.getByText('Situação do seu registro: Em moderação')).toBeVisible()
  await expect(page.getByText(/algumas fotos não foram enviadas/)).toHaveCount(0)
  await expect(page.getByRole('img', { name: /Foto 1 de 1/ })).toBeVisible()
  await sair(page)

  // 2. Secretaria aprova na moderação.
  await entrarComo(page, 'Secretaria')
  await page.goto('/admin/moderacao')
  await page.getByRole('button', { name: 'Aprovar Calculadora científica cinza' }).click()
  await expect(page.getByText('Objeto publicado.')).toBeVisible()
  await sair(page)

  // 3. Bruno encontra pela busca (sem acento e com erro de digitação) e pede a recuperação.
  await entrarComo(page, 'Bruno')
  await page.goto('/objetos?q=calculadra%20cientifica')
  await page.getByRole('link', { name: 'Calculadora científica cinza' }).click()
  await page.getByRole('link', { name: 'Pedir recuperação' }).click()
  await page.getByLabel(/Por que você acredita/).fill('Esqueci na sala 12 depois da prova de física.')
  await page.getByLabel(/Características que só o dono/).fill('Tem o nome Rafa escrito atrás, de caneta.')
  await page.getByRole('checkbox').click()
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Pedido: Calculadora científica cinza' })).toBeVisible()
  await sair(page)

  // 4. Secretaria compara com a característica oculta, aprova e confirma a entrega.
  await entrarComo(page, 'Secretaria')
  await page.goto('/admin/solicitacoes')
  await page.getByRole('link', { name: 'Calculadora científica cinza' }).click()
  await expect(page.getByText('Nome escrito a caneta atrás: Rafa.')).toBeVisible()
  await page.getByRole('button', { name: 'Aprovar' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprovar pedido' }).click()
  await expect(page.getByText('Pedido aprovado. Aguardando a retirada.')).toBeVisible()
  await page.getByRole('button', { name: /Confirmar entrega/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar devolução' }).click()
  await expect(page.getByText('Devolução registrada.')).toBeVisible()
  await page.goto('/admin/indicadores')
  await expect(page.getByText('Taxa de recuperação', { exact: true })).toBeVisible()
  await sair(page)

  // 5. Bruno é avisado; o objeto saiu da busca pública.
  await entrarComo(page, 'Bruno')
  await page.goto('/notificacoes')
  await expect(page.getByText('Devolução confirmada')).toBeVisible()
  await page.goto('/objetos?q=calculadora')
  await expect(page.getByRole('link', { name: 'Calculadora financeira HP 12C' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'Calculadora científica cinza' })).toHaveCount(0)

  // Os dados ficam no navegador: depois de recarregar, o pedido continua lá.
  await page.goto('/minhas-solicitacoes')
  await expect(page.getByRole('link', { name: 'Calculadora científica cinza' })).toBeVisible()
  expect(errosNoConsole).toEqual([])
})

test('modo demonstração: usuário comum não acessa a administração', async ({ page }) => {
  await entrarComo(page, 'Ana')
  await page.goto('/admin/usuarios')
  await expect(page).toHaveURL(/\/$/)
})

test('modo demonstração: conversa protegida entre alunos, filtro de contato, denúncia e moderação', async ({
  page,
}) => {
  // 1. Bruno vê o aviso da mensagem da Ana sobre o boné e responde.
  await entrarComo(page, 'Bruno')
  await page.goto('/conversas')
  await expect(page.getByText('Conversa protegida.')).toBeVisible()
  await page.getByRole('link', { name: /Boné xadrez/ }).click()
  await expect(page.getByRole('heading', { name: 'Conversa com Ana' })).toBeVisible()
  await expect(page.getByText(/Vi um boné xadrez azul e vermelho/)).toBeVisible()

  const campo = page.getByLabel('Sua mensagem')
  await campo.fill('Me chama no zap 11 98765-4321')
  await expect(page.getByRole('alert').filter({ hasText: 'não envie números de telefone' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Enviar' })).toBeDisabled()
  await campo.fill('É meu sim! Pode avisar a secretaria, obrigado.')
  await page.getByRole('button', { name: 'Enviar' }).click()
  await expect(page.getByText('É meu sim! Pode avisar a secretaria, obrigado.')).toBeVisible()

  // 2. Bruno denuncia a mensagem da Ana (só para testar o fluxo).
  await page.getByRole('button', { name: 'Denunciar' }).click()
  await page.getByLabel(/Motivo/).fill('Teste de denúncia na apresentação')
  await page.getByRole('button', { name: 'Enviar denúncia' }).click()
  await expect(page.getByText('Denúncia enviada', { exact: true })).toBeVisible()
  const axe = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  expect(axe.violations.map((v) => v.id)).toEqual([])
  await sair(page)

  // 3. A secretaria vê a denúncia, lê a conversa com os nomes completos e bloqueia.
  await entrarComo(page, 'Secretaria')
  await page.goto('/admin/conversas?filtro=denunciadas')
  await expect(page.getByText('1 denúncia aberta')).toBeVisible()
  await page.getByRole('link', { name: /Boné xadrez/ }).click()
  await expect(page.getByText('Ana Beatriz Rocha')).toBeVisible()
  await expect(page.getByText('Teste de denúncia na apresentação')).toBeVisible()
  await page.getByRole('button', { name: 'Bloquear conversa' }).click()
  await page.getByLabel(/Motivo/).fill('Conversa encerrada pela secretaria')
  await page.getByRole('button', { name: 'Bloquear', exact: true }).click()
  await expect(page.getByText('Bloqueada pela secretaria').first()).toBeVisible()
  await sair(page)

  // 4. Ana vê a conversa bloqueada, sem campo de envio.
  await entrarComo(page, 'Ana')
  await page.goto('/conversas')
  await page.getByRole('link', { name: /Boné xadrez/ }).click()
  await expect(page.getByText(/A secretaria bloqueou esta conversa/)).toBeVisible()
  await expect(page.getByLabel('Sua mensagem')).toHaveCount(0)
})

test('modo demonstração: “Acho que encontrei” abre uma conversa a partir do anúncio', async ({ page }) => {
  await entrarComo(page, 'Ana')
  await page.goto('/objetos?tipo=perdido')
  await page.getByRole('link', { name: 'Mochila preta' }).first().click()
  await page.getByLabel('Primeira mensagem').fill('Vi uma mochila preta na biblioteca agora há pouco.')
  await page.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(page.getByRole('heading', { name: 'Conversa com Bruno' })).toBeVisible()
  await expect(page.getByText('Vi uma mochila preta na biblioteca agora há pouco.')).toBeVisible()
})

test('modo demonstração: secretaria imprime cartaz e etiquetas com QR Code', async ({ page }) => {
  await entrarComo(page, 'Secretaria')
  await page.goto('/admin/impressao')
  // Guarda o que iria para o papel em vez de abrir a janela de impressão.
  await page.evaluate(() => {
    const w = window as unknown as { impresso: string[] }
    w.impresso = []
    window.print = () => {
      w.impresso.push(document.querySelector('.so-impressao')?.textContent ?? '')
    }
  })
  await page.getByRole('button', { name: 'Imprimir cartaz' }).click()
  await page.getByRole('checkbox', { name: /Garrafa térmica azul/ }).check()
  await page.getByRole('checkbox', { name: /Fone de ouvido branco/ }).check()
  await page.getByRole('button', { name: 'Imprimir 2 etiquetas' }).click()
  const lerImpresso = () => page.evaluate(() => (window as unknown as { impresso: string[] }).impresso)
  await expect.poll(async () => (await lerImpresso()).length).toBe(2)
  const impresso = await lerImpresso()
  expect(impresso[0]).toContain('Perdeu alguma coisa?')
  expect(impresso[0]).toContain('/objetos')
  expect(impresso[1]).toContain('Garrafa térmica azul')
  expect(impresso[1]).toContain('Fone de ouvido branco')
  await expect(page.locator('.so-impressao')).toHaveCount(0)
})

test('modo demonstração: relatório mensal para a direção, sem dados pessoais', async ({ page }) => {
  await entrarComo(page, 'Secretaria')
  await page.goto('/admin/indicadores')
  await page.evaluate(() => {
    const w = window as unknown as { impresso: string[] }
    w.impresso = []
    window.print = () => {
      w.impresso.push(document.querySelector('.so-impressao')?.textContent ?? '')
    }
  })
  await page.getByRole('button', { name: 'Relatório em PDF' }).click()
  await expect.poll(() => page.evaluate(() => (window as unknown as { impresso: string[] }).impresso.length)).toBe(1)
  const texto = await page.evaluate(() => (window as unknown as { impresso: string[] }).impresso[0])
  expect(texto).toMatch(/Relatório de \w+ de \d{4}/)
  expect(texto).toContain('Etec Prof. Camargo Aranha')
  expect(texto).not.toMatch(/Ana|Bruno|demo\.invalid/)
})
