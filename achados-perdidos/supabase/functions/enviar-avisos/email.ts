/**
 * Monta o e-mail de um aviso (HTML + texto). Sem dependências: roda na Edge Function
 * (Deno) e nos testes (Vitest).
 */
export type DadosAviso = {
  email: string
  nome: string
  tipo: string
  titulo: string
  mensagem: string
  link: string | null
  escola: string | null
}

export type Email = { para: string; assunto: string; html: string; texto: string }

const BOTAO: Record<string, string> = {
  nova_mensagem: 'Abrir a conversa',
  solicitacao_aprovada: 'Ver como retirar',
  informacoes_solicitadas: 'Responder à secretaria',
  correspondencia: 'Ver o objeto',
}

export function escaparHtml(texto: string) {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/** Só caminhos internos do site viram link (o banco já garante, conferimos de novo). */
export function linkCompleto(siteUrl: string, link: string | null) {
  const base = siteUrl.replace(/\/+$/, '')
  return link && /^\/[A-Za-z0-9/_\-?=&.]*$/.test(link) ? `${base}${link}` : `${base}/notificacoes`
}

export function montarEmail(d: DadosAviso, siteUrl: string): Email {
  const escola = d.escola && d.escola !== 'Escola' ? d.escola : 'sua escola'
  const url = linkCompleto(siteUrl, d.link)
  const botao = BOTAO[d.tipo] ?? 'Abrir no site'
  const e = escaparHtml
  const html = `<div style="margin:0;padding:24px 12px;background:#f6f7fb;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e4e6ef;border-radius:12px;padding:32px 28px">
    <p style="margin:0 0 24px;font-size:16px;font-weight:700;color:#4f46e5">Achados &amp; Perdidos <span style="color:#0f172a;font-weight:400">· ${e(escola)}</span></p>
    <p style="margin:0 0 8px;font-size:15px;color:#565b6e">Olá, ${e(d.nome)}!</p>
    <h1 style="margin:0 0 12px;font-size:22px;line-height:1.3">${e(d.titulo)}</h1>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#334155">${e(d.mensagem)}</p>
    <p style="margin:0 0 24px"><a href="${e(url)}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-size:15px;font-weight:700;padding:12px 20px;border-radius:8px">${e(botao)}</a></p>
    <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e4e6ef;font-size:13px;line-height:1.6;color:#565b6e">Por segurança, nunca combine entregas fora da escola: a devolução é sempre na secretaria. Para não receber estes e-mails, desmarque a opção em “Meu perfil”. Este é um e-mail automático: não responda.</p>
  </div>
</div>`
  const texto = `Olá, ${d.nome}!\n\n${d.titulo}\n\n${d.mensagem}\n\n${botao}: ${url}\n\nPara não receber estes e-mails, desmarque a opção em "Meu perfil".`
  return { para: d.email, assunto: `${d.titulo} - Achados e Perdidos`, html, texto }
}
