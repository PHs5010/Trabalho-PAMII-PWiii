/**
 * Acesso a dados de objetos: chamadas às funções do banco, leitura das tabelas permitidas e
 * envio/remoção de imagens no armazenamento privado.
 */
import { obterSupabase } from '@/lib/supabase'
import type { ImagemProcessada } from '@/lib/imagens'
import type { ArgsBusca, ArgsItem, TipoItem } from '@/types/database'

export const BUCKET_IMAGENS = 'item-imagens'

export async function buscarItens(args: ArgsBusca) {
  const { data, error } = await obterSupabase().rpc('buscar_itens', args)
  if (error) throw error
  const itens = data ?? []
  return { itens, total: itens.length ? Number(itens[0].total) : 0 }
}

export async function obterItem(id: string) {
  const { data, error } = await obterSupabase().rpc('obter_item', { p_id: id })
  if (error) throw error
  return data?.[0] ?? null
}

export async function obterEstatisticas() {
  const { data, error } = await obterSupabase().rpc('estatisticas_publicas')
  if (error) throw error
  return data
}

export async function criarItem(args: ArgsItem & { p_id: string; p_tipo: TipoItem; p_consentimento: boolean }) {
  const { data, error } = await obterSupabase().rpc('criar_item', args)
  if (error) throw error
  return data
}

export async function atualizarItem(args: ArgsItem & { p_id: string }) {
  const { data, error } = await obterSupabase().rpc('atualizar_item', args)
  if (error) throw error
  return data
}

export async function marcarRecuperado(id: string) {
  const { error } = await obterSupabase().rpc('marcar_item_recuperado', { p_id: id })
  if (error) throw error
}

export async function removerMeuItem(id: string) {
  const { error } = await obterSupabase().rpc('remover_meu_item', { p_id: id })
  if (error) throw error
}

/** Objetos do próprio usuário (o RLS garante que só os dele são retornados). */
export async function listarMeusItens(usuarioId: string) {
  const { data, error } = await obterSupabase()
    .from('itens')
    .select('*')
    .eq('criado_por', usuarioId)
    .neq('status', 'removido')
    .order('criado_em', { ascending: false })
  if (error) throw error
  return data
}

/** Primeira foto de cada objeto (para miniaturas em listas). Retorna { idDoObjeto: caminho }. */
export async function listarCapas(itemIds: string[]) {
  if (itemIds.length === 0) return {}
  const { data, error } = await obterSupabase()
    .from('item_imagens')
    .select('item_id, caminho_storage, ordem')
    .in('item_id', itemIds)
    .order('ordem')
  if (error) throw error
  const capas: Record<string, string> = {}
  for (const img of data) capas[img.item_id] ??= img.caminho_storage
  return capas
}

export async function obterDetalhesPrivados(itemId: string) {
  const { data, error } = await obterSupabase()
    .from('itens_detalhes_privados')
    .select('*')
    .eq('item_id', itemId)
    .maybeSingle()
  if (error) throw error
  return data
}

export async function listarImagens(itemId: string) {
  const { data, error } = await obterSupabase().from('item_imagens').select('*').eq('item_id', itemId).order('ordem')
  if (error) throw error
  return data
}

export async function enviarImagem(itemId: string, imagem: ImagemProcessada) {
  const supabase = obterSupabase()
  const extensao = imagem.mime === 'image/webp' ? 'webp' : 'jpg'
  const caminho = `itens/${itemId}/${crypto.randomUUID()}.${extensao}`
  const envio = await supabase.storage.from(BUCKET_IMAGENS).upload(caminho, imagem.blob, {
    contentType: imagem.mime,
    upsert: false,
    cacheControl: '3600',
  })
  if (envio.error) throw envio.error
  const { error } = await supabase.rpc('registrar_imagem', {
    p_item: itemId,
    p_caminho: caminho,
    p_mime: imagem.mime,
    p_tamanho: imagem.blob.size,
    p_largura: imagem.largura,
    p_altura: imagem.altura,
  })
  if (error) {
    await supabase.storage.from(BUCKET_IMAGENS).remove([caminho])
    throw error
  }
}

export async function removerImagem(imagemId: string) {
  const supabase = obterSupabase()
  const { data: caminho, error } = await supabase.rpc('remover_imagem', { p_imagem: imagemId })
  if (error) throw error
  // Falha ao apagar o arquivo não reexibe a imagem (o registro já foi removido).
  await supabase.storage.from(BUCKET_IMAGENS).remove([caminho])
}

/** URLs temporárias para exibir imagens do bucket privado. */
export async function gerarUrlsImagens(caminhos: string[]) {
  if (!caminhos.length) return {}
  const { data, error } = await obterSupabase().storage.from(BUCKET_IMAGENS).createSignedUrls(caminhos, 3600)
  if (error) throw error
  const urls: Record<string, string> = {}
  for (const d of data) if (d.path && d.signedUrl) urls[d.path] = d.signedUrl
  return urls
}
