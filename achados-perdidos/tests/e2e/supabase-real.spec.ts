/**
 * Testes de ponta a ponta contra um Supabase DE VERDADE (local, via `supabase start`):
 * login, e-mails, banco, políticas RLS e upload de fotos reais — sem nenhuma simulação.
 *
 * Só rodam com `npm run test:supabase` (precisa do Docker). Ver docs/tecnico/implantacao.md.
 * Usam as contas do supabase/seed.sql (senha Demo12345) e criam contas novas a cada execução.
 */
import AxeBuilder from '@axe-core/playwright'
import { crc32, deflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { SUPABASE_LOCAL } from '../../playwright.config'

const MAILPIT = process.env.E2E_MAILPIT_URL ?? 'http://127.0.0.1:54324'
const SENHA_DEMO = 'Demo12345'
const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const unico = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`

function gerarPng(largura = 64, altura = 48) {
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
  cabecalho.set([8, 2, 0, 0, 0], 8)
  const linha = Buffer.concat([Buffer.from([0]), Buffer.alloc(largura * 3, Buffer.from([40, 90, 200]))])
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco('IHDR', cabecalho),
    bloco('IDAT', deflateSync(Buffer.concat(Array(altura).fill(linha)))),
    bloco('IEND', Buffer.alloc(0)),
  ])
}

/** Espera o e-mail chegar no Mailpit (caixa de e-mails falsa do Supabase local) e devolve o link. */
async function linkDoEmail(destinatario: string, assunto: RegExp) {
  for (let tentativa = 0; tentativa < 40; tentativa++) {
    const busca = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${destinatario}"`)}`)
    const { messages } = (await busca.json()) as { messages: { ID: string; Subject: string }[] }
    const msg = messages.find((m) => assunto.test(m.Subject))
    if (msg) {
      const corpo = (await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json()) as {
        HTML: string
        Text: string
      }
      const link = (corpo.HTML || corpo.Text).match(/href="([^"]+\/auth\/v1\/verify[^"]+)"/)?.[1]
      if (link) return link.replaceAll('&amp;', '&')
    }
    await new Promise((r) => setTimeout(r, 250))
  }
  throw new Error(`E-mail "${assunto}" para ${destinatario} não chegou`)
}

async function entrar(page: Page, email: string, senha = SENHA_DEMO) {
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill(senha)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('button', { name: /menu da conta/ })).toBeVisible()
}

async function sair(page: Page) {
  await page.getByRole('button', { name: /menu da conta/ }).click()
  await page.getByRole('menuitem', { name: 'Sair' }).click()
  await expect(page.getByRole('link', { name: 'Entrar' })).toBeVisible()
}

function vigiarErros(page: Page) {
  const erros: string[] = []
  page.on('console', (m) => {
    if (m.type() === 'error') erros.push(m.text())
  })
  page.on('pageerror', (e) => erros.push(e.message))
  return erros
}

test('cadastro com e-mail institucional, confirmação pelo link e troca de senha', async ({ page }) => {
  const erros = vigiarErros(page)
  const email = `aluno.${unico()}@aluno.cps.sp.gov.br`

  // E-mail de fora da escola é recusado pelo banco.
  await page.goto('/cadastro')
  await page.getByLabel(/^Nome/).fill('Pessoa de Fora')
  await page.getByLabel(/^E-mail institucional/).fill(`fora.${unico()}@gmail.com`)
  await page.getByLabel(/^Senha/).fill('SenhaForte1')
  await page.getByLabel(/^Confirme a senha/).fill('SenhaForte1')
  await page.getByRole('checkbox').click()
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('alert')).toContainText(/institucional|permitido|domínio/i)

  // E-mail institucional: recebe o link de confirmação.
  await page.getByLabel(/^E-mail institucional/).fill(email)
  await page.getByRole('button', { name: 'Criar conta' }).click()
  await expect(page.getByRole('heading', { name: 'Confirme seu e-mail' })).toBeVisible()

  // Antes de confirmar, não entra.
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha', { exact: true }).fill('SenhaForte1')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('alert')).toBeVisible()

  await page.goto(await linkDoEmail(email, /^Confirme seu e-mail/))
  await expect(page.getByRole('button', { name: /menu da conta/ })).toBeVisible()
  await page.goto('/perfil')
  await expect(page.getByLabel(/^Nome/)).toHaveValue('Pessoa de Fora')
  await sair(page)

  // Esqueci a senha → link por e-mail → nova senha → entra com ela.
  await page.goto('/recuperar-senha')
  await page.getByLabel('E-mail').fill(email)
  await page.getByRole('button', { name: 'Enviar link' }).click()
  await expect(page.getByRole('status')).toBeVisible()
  await page.goto(await linkDoEmail(email, /^Crie uma nova senha/))
  await expect(page.getByRole('heading', { name: 'Criar nova senha' })).toBeVisible()
  await page.getByLabel(/^Nova senha/).fill('OutraSenha2')
  await page.getByLabel(/^Confirme a nova senha/).fill('OutraSenha2')
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByText('Senha alterada com sucesso.')).toBeVisible()
  await sair(page)
  await entrar(page, email, 'OutraSenha2')
  expect(erros.filter((e) => !/400|401|422|Failed to load resource/.test(e))).toEqual([])
})

test('ciclo completo: foto real no Storage, moderação, pedido, aprovação e devolução', async ({ page, browser }) => {
  const erros = vigiarErros(page)
  const titulo = `Calculadora científica ${unico()}`

  // 1. Ana registra um objeto encontrado com foto.
  await entrar(page, 'ana@demo.invalid')
  await page.goto('/objetos/novo?tipo=encontrado')
  await page.getByLabel(/^Título/).fill(titulo)
  await page.getByLabel(/^Categoria/).selectOption({ label: 'Eletrônicos' })
  await page.getByLabel(/^Cor predominante/).selectOption('cinza')
  await page.getByLabel(/^Descrição pública/).fill('Calculadora encontrada em cima de uma carteira.')
  await page.getByLabel(/^Onde encontrou/).selectOption({ label: 'Sala de aula' })
  await page.getByLabel(/^Quando encontrou/).fill(hoje())
  await page.getByLabel(/Características para conferir o dono/).fill('Nome escrito a caneta atrás: Rafa.')
  await page.locator('#fotos').setInputFiles({ name: 'calculadora.png', mimeType: 'image/png', buffer: gerarPng() })
  await page.getByRole('checkbox', { name: /Confirmo que as informações/ }).click()
  await page.getByRole('button', { name: 'Registrar objeto' }).click()
  await expect(page.getByText('Situação do seu registro: Em moderação')).toBeVisible()
  await expect(page.getByText(/algumas fotos não foram enviadas/)).toHaveCount(0)
  const foto = page.getByRole('img', { name: /Foto 1 de 1/ })
  await expect(foto).toBeVisible()
  await expect.poll(() => foto.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  const urlObjeto = page.url()
  // A miniatura aparece em "Meus objetos".
  await page.goto('/meus-objetos')
  const miniatura = page.getByRole('listitem').filter({ hasText: titulo }).locator('img')
  await expect.poll(() => miniatura.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(0)
  await sair(page)

  // Visitante não vê o objeto em moderação, nem a foto.
  await page.goto(urlObjeto)
  await expect(page.getByRole('heading', { level: 1, name: titulo })).toHaveCount(0)
  await page.goto(`/objetos?q=${encodeURIComponent(titulo)}`)
  await expect(page.getByRole('heading', { name: 'Nenhum objeto encontrado' })).toBeVisible()

  // 2. Secretaria aprova.
  await entrar(page, 'admin@demo.invalid')
  await page.goto('/admin/moderacao')
  await page.getByRole('button', { name: `Aprovar ${titulo}` }).click()
  await expect(page.getByText('Objeto publicado.')).toBeVisible()
  await sair(page)

  // Visitante agora vê o objeto e a foto, mas nunca a característica oculta.
  await page.goto(urlObjeto)
  await expect(page.getByRole('heading', { level: 1, name: titulo })).toBeVisible()
  await expect(page.getByRole('img', { name: /Foto 1 de 1/ })).toBeVisible()
  await expect(page.getByText('Nome escrito a caneta atrás')).toHaveCount(0)

  // 3. Bruno pede a recuperação.
  await entrar(page, 'bruno@demo.invalid')
  await page.goto(urlObjeto)
  await page.getByRole('link', { name: 'Pedir recuperação' }).click()
  await page.getByLabel(/Por que você acredita/).fill('Esqueci na sala 12 depois da prova de física.')
  await page.getByLabel(/Características que só o dono/).fill('Tem o nome Rafa escrito atrás, de caneta.')
  await page.getByRole('checkbox').click()
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await expect(page.getByRole('heading', { level: 1, name: `Pedido: ${titulo}` })).toBeVisible()
  await sair(page)

  // Ana (quem achou) não consegue ver o pedido do Bruno nem a administração.
  const outra = await browser.newPage()
  await entrar(outra, 'ana@demo.invalid')
  await outra.goto('/admin/solicitacoes')
  await expect(outra).toHaveURL(/\/$/)
  await outra.close()

  // 4. Secretaria confere, aprova e confirma a entrega.
  await entrar(page, 'admin@demo.invalid')
  await page.goto('/admin/solicitacoes')
  await page.getByRole('link', { name: titulo }).first().click()
  await expect(page.getByText('Nome escrito a caneta atrás: Rafa.')).toBeVisible()
  await page.getByRole('button', { name: 'Aprovar' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Aprovar pedido' }).click()
  await expect(page.getByText('Pedido aprovado. Aguardando a retirada.')).toBeVisible()
  await page.getByRole('button', { name: /Confirmar entrega/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Confirmar devolução' }).click()
  await expect(page.getByText('Devolução registrada.')).toBeVisible()
  await page.goto('/admin/auditoria')
  await expect(page.getByRole('main')).toContainText(/devolu/i)
  await sair(page)

  // 5. Bruno é avisado e o objeto saiu da busca pública.
  await entrar(page, 'bruno@demo.invalid')
  await page.goto('/notificacoes')
  await expect(page.getByText('Devolução confirmada').first()).toBeVisible()
  await page.goto(`/objetos?q=${encodeURIComponent(titulo)}`)
  await expect(page.getByRole('heading', { name: 'Nenhum objeto encontrado' })).toBeVisible()
  expect(erros).toEqual([])
})

test('páginas públicas no Supabase real sem erros e acessíveis', async ({ page }) => {
  const erros = vigiarErros(page)
  for (const rota of ['/', '/objetos', '/como-funciona', '/termos', '/privacidade', '/entrar', '/cadastro']) {
    await page.goto(rota)
    await expect(page.locator('h1')).toBeVisible()
    const axe = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze()
    expect(axe.violations.map((v) => `${rota}: ${v.id}`)).toEqual([])
  }
  await expect(page.getByRole('region', { name: 'Modo demonstração' })).toHaveCount(0)
  expect(erros).toEqual([])
})

test('conversa protegida de verdade: filtro no servidor, aviso, denúncia e leitura pela secretaria', async ({
  page,
}) => {
  const erros = vigiarErros(page)
  // Bruno viu a garrafa que a Ana perdeu.
  await entrar(page, 'bruno@demo.invalid')
  await page.goto('/objetos/dddddddd-1000-4000-8000-000000000005')
  await page.getByLabel('Primeira mensagem').fill('Vi uma garrafa azul na cantina hoje, depois do intervalo.')
  await page.getByRole('button', { name: 'Enviar mensagem' }).click()
  await expect(page.getByRole('heading', { name: 'Conversa com Ana' })).toBeVisible()
  // O servidor (não só o navegador) recusa contato pessoal.
  const token = await page.evaluate(() => {
    const chave = Object.keys(localStorage).find((k) => k.startsWith('sb-'))!
    return JSON.parse(localStorage.getItem(chave)!).access_token as string
  })
  const resposta = await fetch(`${SUPABASE_LOCAL.VITE_SUPABASE_URL}/rest/v1/rpc/enviar_mensagem_conversa`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_LOCAL.VITE_SUPABASE_ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ p_id: new URL(page.url()).pathname.split('/').pop(), p_texto: 'me chama no 11 98765-4321' }),
  })
  const recusa = { status: resposta.status, corpo: (await resposta.json()) as { hint?: string } }
  expect(recusa.status).toBe(400)
  expect(recusa.corpo.hint).toBe('contato_proibido')
  await sair(page)

  // Ana recebe o aviso, lê só o primeiro nome do Bruno e denuncia.
  await entrar(page, 'ana@demo.invalid')
  await page.goto('/conversas')
  await expect(page.getByText('1 nova')).toBeVisible()
  await page.getByRole('link', { name: /Garrafa térmica azul/ }).click()
  await expect(page.getByRole('heading', { name: 'Conversa com Bruno' })).toBeVisible()
  await expect(page.getByText('demo.invalid')).toHaveCount(0)
  await page.getByRole('button', { name: 'Denunciar' }).click()
  await page.getByLabel(/Motivo/).fill('Teste de denúncia no Supabase real')
  await page.getByRole('button', { name: 'Enviar denúncia' }).click()
  await expect(page.getByText('Denúncia enviada', { exact: true })).toBeVisible()
  await sair(page)

  // A secretaria vê a denúncia e os dados completos.
  await entrar(page, 'admin@demo.invalid')
  await page.goto('/admin/conversas?filtro=denunciadas')
  await page.getByRole('link', { name: /Garrafa térmica azul/ }).click()
  await expect(page.getByText('bruno@demo.invalid')).toBeVisible()
  await expect(page.getByText('Teste de denúncia no Supabase real')).toBeVisible()
  expect(erros).toEqual([])
})
