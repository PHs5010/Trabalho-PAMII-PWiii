/**
 * Filtro de contatos pessoais nas conversas entre alunos.
 *
 * Mesma regra da função public.contato_proibido (supabase/migrations/…_conversas.sql):
 * o navegador avisa antes de enviar e o servidor recusa de qualquer jeito.
 */
export type ContatoProibido = 'telefone' | 'e-mail' | 'link' | 'rede social'

const EMAIL = /[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+/
// 8 ou mais dígitos, com no máximo um espaço, ponto, hífen ou parêntese entre eles.
const TELEFONE = /\d([\s.()-]?\d){7,}/
const LINKS = [
  /(https?:\/\/|www\.)/,
  /\b[a-z0-9-]+\.(com|net|org|br|me|ly|gg|io|app|link|site|xyz|info)\b/,
  /\b(wa\.me|bit\.ly|t\.me)\b/,
]
const REDES = [
  /(^|[^a-z0-9_])@[a-z0-9_.]{3,}/,
  /\b(whats|whatsapp|wpp|zap|zapzap|insta|instagram|telegram|discord|tiktok|facebook|snap|snapchat|twitter)\b/,
]

export function contatoProibido(texto: string): ContatoProibido | null {
  const v = texto.toLowerCase()
  if (EMAIL.test(v)) return 'e-mail'
  if (TELEFONE.test(v)) return 'telefone'
  if (LINKS.some((r) => r.test(v))) return 'link'
  if (REDES.some((r) => r.test(v))) return 'rede social'
  return null
}

const DESCRICAO: Record<ContatoProibido, string> = {
  telefone: 'números de telefone',
  'e-mail': 'endereços de e-mail',
  link: 'links',
  'rede social': 'redes sociais',
}

/** Mesma frase de erro do servidor. */
export function avisoContato(tipo: ContatoProibido) {
  return `Por segurança, não envie ${DESCRICAO[tipo]}. Não troquem contatos pessoais: conversem por aqui e façam a entrega na secretaria.`
}
