import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderizarRota } from '@/test/renderizar'

const PAGINAS = ['/', '/como-funciona', '/privacidade', '/objetos', '/entrar', '/cadastro', '/recuperar-senha']

describe('rotas e layout', () => {
  it.each(PAGINAS)('a página %s tem um único título principal e o link para pular ao conteúdo', async (caminho) => {
    renderizarRota(caminho)
    expect(await screen.findAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Pular para o conteúdo' })).toHaveAttribute('href', '#conteudo')
    expect(screen.getByRole('main')).toHaveAttribute('id', 'conteudo')
  })

  it('mostra página 404 para endereço inexistente', async () => {
    renderizarRota('/nao-existe')
    expect(await screen.findByRole('heading', { name: 'Página não encontrada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Voltar ao início' })).toHaveAttribute('href', '/')
  })

  it('nenhum link interno das páginas leva à página 404', async () => {
    const destinos = new Set<string>()
    for (const caminho of PAGINAS) {
      const { unmount } = renderizarRota(caminho)
      await screen.findAllByRole('heading', { level: 1 })
      for (const link of screen.getAllByRole('link')) {
        const href = link.getAttribute('href') ?? ''
        if (href.startsWith('/')) destinos.add(href)
      }
      unmount()
    }
    expect(destinos.size).toBeGreaterThan(0)
    for (const destino of destinos) {
      const { unmount } = renderizarRota(destino)
      await screen.findAllByRole('heading', { level: 1 })
      expect(screen.queryByText('Página não encontrada'), destino).not.toBeInTheDocument()
      unmount()
    }
  })

  it('a navegação leva da página inicial a "Como funciona"', async () => {
    const usuario = userEvent.setup()
    const { router } = renderizarRota('/')
    const nav = screen.getAllByRole('navigation', { name: 'Navegação principal' })[0]
    await usuario.click(within(nav).getByRole('link', { name: 'Como funciona' }))
    expect(router.state.location.pathname).toBe('/como-funciona')
    expect(await screen.findByRole('heading', { level: 1, name: 'Como funciona' })).toBeInTheDocument()
  })

  it.each(['/meus-objetos', '/objetos/novo', '/perfil'])(
    'rota privada %s leva ao login guardando o destino',
    async (caminho) => {
      const { router } = renderizarRota(caminho)
      expect(await screen.findByRole('heading', { level: 1, name: 'Entrar' })).toBeInTheDocument()
      expect(router.state.location.pathname).toBe('/entrar')
      expect(router.state.location.search).toBe(`?redirecionar=${encodeURIComponent(caminho)}`)
    },
  )

  it('sem Supabase configurado, exibe a faixa do modo demonstração', async () => {
    renderizarRota('/')
    expect(await screen.findByRole('region', { name: 'Modo demonstração' })).toHaveTextContent(
      'os dados são fictícios e ficam apenas neste navegador',
    )
  })
})
