/**
 * Validação (Zod) do formulário de configurações e utilitários para gerar chaves e slugs.
 * Espelha as regras de public.atualizar_configuracoes.
 */
import { z } from 'zod'

const linhas = (texto: string) =>
  texto
    .split(/[\n,;]+/)
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean)
const inteiro = (min: number, max: number, rotulo: string) =>
  z.coerce
    .number({ error: `${rotulo}: informe um número.` })
    .int(`${rotulo}: use um número inteiro.`)
    .min(min, `${rotulo}: mínimo ${min}.`)
    .max(max, `${rotulo}: máximo ${max}.`)

/** Espelha as validações de public.atualizar_configuracoes e das restrições da tabela. */
export const esquemaConfiguracoes = z.object({
  nome_instituicao: z.string().trim().min(2, 'Informe o nome da escola.').max(120),
  dominios: z
    .string()
    .refine(
      (t) => linhas(t).every((d) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(d)),
      'Use um domínio por linha, sem @ (ex.: aluno.cps.sp.gov.br).',
    ),
  emails: z
    .string()
    .refine((t) => linhas(t).every((e) => /^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(e)), 'Há um e-mail inválido.'),
  exige_aprovacao_cadastro: z.boolean(),
  moderar_perdidos: z.boolean(),
  permitir_registro_encontrado: z.boolean(),
  local_retirada: z.string().trim().min(2, 'Informe o local de retirada.').max(200),
  instrucoes_retirada: z.string().trim().max(1000),
  dias_retencao: inteiro(7, 730, 'Retenção'),
  limite_itens_dia: inteiro(1, 100, 'Limite de registros'),
  limite_solicitacoes_ativas: inteiro(1, 50, 'Limite de pedidos'),
  contato_email: z
    .string()
    .trim()
    .max(254)
    .refine((t) => t === '' || /^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(t), 'Informe um e-mail válido.')
    .default(''),
  contato_telefone: z
    .string()
    .trim()
    .max(40)
    .regex(/^[0-9()+ .-]*$/, 'Use apenas números, espaços, parênteses, + e -.')
    .default(''),
  horario_atendimento: z.string().trim().max(200).default(''),
  endereco: z.string().trim().max(200, 'Use no máximo 200 caracteres.').default(''),
})

export type DadosConfiguracoes = z.input<typeof esquemaConfiguracoes>
export { linhas as separarLinhas }

/** Gera a chave interna de um campo específico a partir do rótulo ("Cor da tampa" → "cor_da_tampa"). */
export function chaveDoRotulo(rotulo: string) {
  const base = rotulo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
  return (/^[a-z]/.test(base) ? base : `campo_${base}`).slice(0, 30)
}

export function slugDoNome(nome: string) {
  return nome
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
}
