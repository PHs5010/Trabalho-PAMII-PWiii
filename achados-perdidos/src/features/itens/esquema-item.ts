/**
 * Validação (Zod) do formulário de objetos; espelha as regras de criar_item/atualizar_item
 * (o banco valida de novo).
 */
import { z } from 'zod'
import { CORES } from '@/lib/constantes'
import { hojeISO } from '@/lib/rotulos'

const textoOpcional = (max: number, rotulo: string) =>
  z.string().trim().max(max, `${rotulo}: máximo de ${max} caracteres.`)

function diasAtras(dias: number) {
  const d = new Date(`${hojeISO()}T12:00:00`)
  d.setDate(d.getDate() - dias)
  return d.toISOString().slice(0, 10)
}

/** Espelha as validações de public.criar_item / atualizar_item (o banco valida de novo). */
export const esquemaItem = z.object({
  tipo: z.enum(['perdido', 'encontrado']),
  titulo: z
    .string()
    .trim()
    .min(3, 'O título deve ter pelo menos 3 caracteres.')
    .max(80, 'O título deve ter no máximo 80 caracteres.'),
  descricao: z
    .string()
    .trim()
    .min(10, 'Descreva o objeto com pelo menos 10 caracteres.')
    .max(1000, 'A descrição deve ter no máximo 1000 caracteres.'),
  categoria_id: z.string().min(1, 'Selecione uma categoria.'),
  local_id: z.string().min(1, 'Selecione um local.'),
  local_detalhe: textoOpcional(120, 'Detalhe do local'),
  data_ocorrencia: z
    .string()
    .min(1, 'Informe a data aproximada.')
    .refine((d) => d <= hojeISO(), 'A data não pode estar no futuro.')
    .refine((d) => d >= diasAtras(365), 'A data deve estar dentro dos últimos 12 meses.'),
  cor: z.enum(CORES.map((c) => c.valor) as [string, ...string[]], { error: 'Selecione a cor predominante.' }),
  marca: textoOpcional(60, 'Marca'),
  dados_extras: z.record(z.string(), z.string().trim()),
  caracteristicas: textoOpcional(1000, 'Características'),
  informacoes: textoOpcional(1000, 'Informações complementares'),
  consentimento: z.boolean(),
})

// Validado no próprio campo para aparecer junto com os demais erros do formulário.
export const esquemaNovoItem = esquemaItem.extend({
  consentimento: z
    .boolean()
    .refine((v) => v, 'Confirme que as informações são verdadeiras e não contêm dados pessoais.'),
})

export type DadosItem = z.input<typeof esquemaItem>

export function dataMinimaOcorrencia() {
  return diasAtras(365)
}

export const VALORES_VAZIOS: DadosItem = {
  tipo: 'perdido',
  titulo: '',
  descricao: '',
  categoria_id: '',
  local_id: '',
  local_detalhe: '',
  data_ocorrencia: '',
  cor: '',
  marca: '',
  dados_extras: {},
  caracteristicas: '',
  informacoes: '',
  consentimento: false,
}
