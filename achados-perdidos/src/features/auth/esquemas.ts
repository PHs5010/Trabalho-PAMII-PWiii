/**
 * Esquemas de validação (Zod) de login, cadastro, senha e perfil, com mensagens em português.
 * Inclui `destinoSeguro`, que impede redirecionamento para sites externos após o login.
 */
import { z } from 'zod'

export const esquemaEmail = z
  .string()
  .trim()
  .min(1, 'Informe seu e-mail.')
  .max(254, 'E-mail muito longo.')
  .pipe(z.email('Informe um e-mail válido.'))
  .transform((v) => v.toLowerCase())

export const esquemaSenha = z
  .string()
  .min(8, 'A senha deve ter pelo menos 8 caracteres.')
  .max(72, 'A senha deve ter no máximo 72 caracteres.')
  .regex(/[A-Za-zÀ-ÿ]/, 'A senha deve conter pelo menos uma letra.')
  .regex(/\d/, 'A senha deve conter pelo menos um número.')

export const esquemaNome = z
  .string()
  .trim()
  .min(2, 'Informe seu nome.')
  .max(100, 'O nome deve ter no máximo 100 caracteres.')

export const esquemaEntrar = z.object({
  email: esquemaEmail,
  senha: z.string().min(1, 'Informe sua senha.'),
})

export const esquemaCadastro = z
  .object({
    nome: esquemaNome,
    email: esquemaEmail,
    vinculo: z.enum(['aluno', 'funcionario']),
    senha: esquemaSenha,
    confirmacao: z.string(),
    aceite: z.literal(true, { error: 'É preciso concordar com os termos de uso e a política de privacidade.' }),
  })
  .refine((d) => d.senha === d.confirmacao, { path: ['confirmacao'], message: 'As senhas não conferem.' })

export const esquemaRecuperar = z.object({ email: esquemaEmail })

export const esquemaNovaSenha = z
  .object({ senha: esquemaSenha, confirmacao: z.string() })
  .refine((d) => d.senha === d.confirmacao, { path: ['confirmacao'], message: 'As senhas não conferem.' })

export const esquemaPerfil = z.object({
  nome: esquemaNome,
  vinculo: z.enum(['aluno', 'funcionario']),
  turma: z.string().trim().max(40, 'Máximo de 40 caracteres.'),
})

export type DadosEntrar = z.input<typeof esquemaEntrar>
export type DadosCadastro = z.input<typeof esquemaCadastro>
export type DadosRecuperar = z.input<typeof esquemaRecuperar>
export type DadosNovaSenha = z.input<typeof esquemaNovaSenha>
export type DadosPerfil = z.input<typeof esquemaPerfil>

/** Aceita apenas caminhos internos como destino após o login (evita redirecionamento aberto). */
export function destinoSeguro(destino: string | null | undefined, padrao = '/') {
  if (!destino || !destino.startsWith('/') || destino.startsWith('//') || destino.startsWith('/\\')) return padrao
  return destino
}
