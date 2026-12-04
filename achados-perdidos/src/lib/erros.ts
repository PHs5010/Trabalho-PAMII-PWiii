/**
 * Converte erros do Supabase/PostgreSQL em mensagens amigáveis em português.
 * Detalhes técnicos nunca são exibidos ao usuário.
 */
type ErroDesconhecido =
  { message?: string; hint?: string; code?: string; status?: number; name?: string } | null | undefined

// Erros de regra de negócio lançados por public.erro(): a mensagem já é amigável.
const CODIGOS_NEGOCIO = new Set([
  'nao_autenticado',
  'conta_inativa',
  'sem_permissao',
  'transicao_invalida',
  'dados_invalidos',
  'consentimento',
  'limite_excedido',
  'conflito',
  'nao_encontrado',
  'estado_invalido',
  'dominio_nao_permitido',
  'contato_proibido',
])

// Códigos do Supabase Auth (https://supabase.com/docs/guides/auth/debugging/error-codes)
const MENSAGENS_AUTH: Record<string, string> = {
  invalid_credentials: 'E-mail ou senha incorretos.',
  email_not_confirmed: 'Confirme seu e-mail pelo link enviado antes de entrar.',
  user_already_exists: 'Já existe uma conta com este e-mail.',
  email_exists: 'Já existe uma conta com este e-mail.',
  weak_password: 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.',
  over_email_send_rate_limit: 'Muitos e-mails enviados. Aguarde alguns minutos e tente novamente.',
  over_request_rate_limit: 'Muitas tentativas. Aguarde alguns minutos e tente novamente.',
  same_password: 'A nova senha deve ser diferente da anterior.',
  session_not_found: 'Sua sessão expirou. Entre novamente.',
  user_banned: 'Esta conta está bloqueada. Procure a administração da escola.',
  signup_disabled: 'Novos cadastros estão desativados no momento.',
}

export function mensagemErro(erro: unknown, padrao = 'Não foi possível concluir a ação. Tente novamente.'): string {
  const e = erro as ErroDesconhecido & { code?: string }
  if (!e) return padrao
  if (e.hint && CODIGOS_NEGOCIO.has(e.hint) && e.message) return e.message
  if (e.code && MENSAGENS_AUTH[e.code]) return MENSAGENS_AUTH[e.code]

  const msg = e.message ?? ''
  if (/invalid login credentials/i.test(msg)) return MENSAGENS_AUTH.invalid_credentials
  if (/email not confirmed/i.test(msg)) return MENSAGENS_AUTH.email_not_confirmed
  // Falha do trigger de cadastro (ex.: domínio não permitido) chega como erro genérico do Auth.
  if (/database error saving new user/i.test(msg)) {
    return 'Não foi possível criar a conta. Verifique se você está usando seu e-mail institucional.'
  }
  if (e.code === '42501' || /permission denied/i.test(msg)) return 'Você não tem permissão para esta ação.'
  if (e.code === '23505') return 'Este registro já existe.'
  if (e.code === '23514' || e.code === '22P02') return 'Alguns dados enviados são inválidos. Revise o formulário.'
  if (/failed to fetch|network/i.test(msg) || e.name === 'AuthRetryableFetchError') {
    return 'Sem conexão com o servidor. Verifique sua internet e tente novamente.'
  }
  if (import.meta.env.DEV) console.error(erro)
  return padrao
}
