/**
 * Validação (Zod) do pedido de recuperação e das mensagens trocadas com a administração.
 */
import { z } from 'zod'

const texto = (min: number, max: number, rotulo: string) =>
  z
    .string()
    .trim()
    .min(min, `${rotulo}: escreva pelo menos ${min} caracteres.`)
    .max(max, `${rotulo}: máximo de ${max} caracteres.`)

export const esquemaSolicitacao = z.object({
  justificativa: texto(10, 1000, 'Justificativa'),
  caracteristicas: texto(10, 1000, 'Características'),
  confirmacao: z.boolean().refine((v) => v, 'Confirme que as informações são verdadeiras.'),
})
export type DadosSolicitacao = z.input<typeof esquemaSolicitacao>

export const esquemaMensagem = z.object({ mensagem: texto(2, 1000, 'Mensagem') })
export type DadosMensagem = z.input<typeof esquemaMensagem>
