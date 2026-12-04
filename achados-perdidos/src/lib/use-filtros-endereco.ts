/**
 * Filtros guardados no endereço da página (ex.: /admin/objetos?status=publicado&pagina=2).
 * Assim dá para recarregar, voltar ou compartilhar o link sem perder os filtros.
 */
import { useSearchParams } from 'react-router-dom'

/**
 * Devolve os parâmetros atuais e uma função para mudá-los. Valor vazio remove o filtro.
 * Mudar qualquer filtro volta para a primeira página (a não ser que a própria página seja mudada).
 */
export function useFiltrosEndereco() {
  const [params, setParams] = useSearchParams()
  const alterar = (mudancas: Record<string, string>) => {
    const novos = new URLSearchParams(params)
    for (const [chave, valor] of Object.entries(mudancas)) {
      if (valor) novos.set(chave, valor)
      else novos.delete(chave)
    }
    if (!('pagina' in mudancas)) novos.delete('pagina')
    setParams(novos)
  }
  return [params, alterar] as const
}
