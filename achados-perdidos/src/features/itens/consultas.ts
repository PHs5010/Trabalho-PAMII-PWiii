/**
 * Consultas (TanStack Query) de objetos, categorias, locais, estatísticas e URLs de imagens.
 * As chaves começando por "publico" são mantidas ao sair da conta.
 */
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { ArgsBusca } from '@/types/database'
import { buscarItens, gerarUrlsImagens, obterEstatisticas, obterItem } from './api'

export function useCategorias() {
  return useQuery({
    queryKey: ['publico', 'categorias'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('categorias')
        .select('*')
        .eq('ativa', true)
        .order('ordem')
        .order('nome')
      if (error) throw error
      return data
    },
  })
}

export function useLocais() {
  return useQuery({
    queryKey: ['publico', 'locais'],
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('locais').select('*').eq('ativo', true).order('nome')
      if (error) throw error
      return data
    },
  })
}

export function useBuscaItens(args: ArgsBusca) {
  return useQuery({
    queryKey: ['publico', 'busca', args],
    placeholderData: keepPreviousData,
    queryFn: () => buscarItens(args),
  })
}

export function useItem(id: string | undefined) {
  return useQuery({
    queryKey: ['item', id],
    enabled: Boolean(id),
    queryFn: () => obterItem(id!),
  })
}

export function useEstatisticas() {
  return useQuery({ queryKey: ['publico', 'estatisticas'], queryFn: obterEstatisticas })
}

export function useUrlsImagens(caminhos: string[]) {
  const validos = caminhos.filter(Boolean)
  return useQuery({
    queryKey: ['imagens', validos],
    enabled: validos.length > 0,
    staleTime: 50 * 60_000, // URLs valem 60 min
    queryFn: () => gerarUrlsImagens(validos),
  })
}
