/**
 * Edge Function "enviar-avisos": manda por e-mail as notificações importantes.
 *
 * Chamada por um Database Webhook (tabela notificacoes, evento INSERT). Lê os dados
 * pela função public.dados_aviso_email (respeita quem desligou os avisos) e envia pelo
 * serviço Resend. Configuração (secrets do Supabase, NUNCA no repositório):
 *   AVISOS_WEBHOOK_SEGREDO  texto secreto enviado pelo webhook no cabeçalho x-webhook-segredo
 *   RESEND_API_KEY          chave da conta Resend
 *   EMAIL_REMETENTE         ex.: "Achados e Perdidos <avisos@seu-dominio>"
 *   SITE_URL                endereço do site publicado, ex.: https://achados.vercel.app
 * SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já existem em toda Edge Function.
 * Passo a passo: docs/implantacao.md, seção "Avisos por e-mail".
 */
import { montarEmail, type DadosAviso } from './email.ts'

declare const Deno: {
  env: { get(nome: string): string | undefined }
  serve(tratar: (pedido: Request) => Response | Promise<Response>): void
}

const resposta = (status: number, texto: string) => new Response(texto, { status })

/** Comparação em tempo constante (não revela o segredo pelo tempo de resposta). */
function iguais(a: string, b: string) {
  if (a.length !== b.length) return false
  let dif = 0
  for (let i = 0; i < a.length; i++) dif |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return dif === 0
}

Deno.serve(async (pedido) => {
  const segredo = Deno.env.get('AVISOS_WEBHOOK_SEGREDO')
  if (!segredo || !iguais(pedido.headers.get('x-webhook-segredo') ?? '', segredo)) {
    return resposta(401, 'não autorizado')
  }
  if (pedido.method !== 'POST') return resposta(405, 'use POST')

  const corpo = (await pedido.json().catch(() => null)) as {
    type?: string
    table?: string
    record?: { id?: string }
  } | null
  if (corpo?.type !== 'INSERT' || corpo.table !== 'notificacoes' || !corpo.record?.id) {
    return resposta(200, 'ignorado')
  }

  const supabase = Deno.env.get('SUPABASE_URL')!
  const chaveServico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const consulta = await fetch(`${supabase}/rest/v1/rpc/dados_aviso_email`, {
    method: 'POST',
    headers: { apikey: chaveServico, Authorization: `Bearer ${chaveServico}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_notificacao: corpo.record.id }),
  })
  if (!consulta.ok) return resposta(502, 'falha ao ler a notificação')
  const dados = (await consulta.json()) as DadosAviso | null
  if (!dados) return resposta(200, 'sem e-mail para esta notificação')

  const email = montarEmail(dados, Deno.env.get('SITE_URL') ?? '')
  const envio = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${Deno.env.get('RESEND_API_KEY')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: Deno.env.get('EMAIL_REMETENTE'),
      to: [email.para],
      subject: email.assunto,
      html: email.html,
      text: email.texto,
    }),
  })
  return envio.ok ? resposta(200, 'enviado') : resposta(502, 'falha no envio do e-mail')
})
