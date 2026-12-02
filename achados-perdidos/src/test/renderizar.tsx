/**
 * Testes: renderiza a aplicação real (rotas e provedores) a partir de um endereço.
 */
import { render } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { ProvedorAuth } from '@/features/auth/provedor-auth'
import { rotas } from '@/app/router'

/** Renderiza a aplicação real (mesmas rotas e provedores) a partir de um endereço. */
export function renderizarRota(caminho: string) {
  const router = createMemoryRouter(rotas, { initialEntries: [caminho] })
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return {
    router,
    queryClient,
    ...render(
      <QueryClientProvider client={queryClient}>
        <ProvedorAuth>
          <RouterProvider router={router} />
        </ProvedorAuth>
      </QueryClientProvider>,
    ),
  }
}
