import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Carregando, EstadoErro, EstadoVazio } from './estados'

describe('estados de interface', () => {
  it('estado vazio exibe título e descrição', () => {
    render(<EstadoVazio titulo="Nenhum objeto encontrado" descricao="Tente outros filtros." />)
    expect(screen.getByRole('heading', { name: 'Nenhum objeto encontrado' })).toBeInTheDocument()
    expect(screen.getByText('Tente outros filtros.')).toBeInTheDocument()
  })

  it('estado de erro é anunciado e permite tentar novamente', async () => {
    const tentar = vi.fn()
    render(<EstadoErro aoTentarNovamente={tentar} />)
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível carregar as informações')
    await userEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(tentar).toHaveBeenCalledOnce()
  })

  it('carregamento é anunciado para leitores de tela', () => {
    render(<Carregando rotulo="Buscando objetos…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Buscando objetos…')
  })
})
