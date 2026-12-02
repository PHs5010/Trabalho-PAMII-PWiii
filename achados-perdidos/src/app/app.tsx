/**
 * Raiz da aplicação: cache de consultas (TanStack Query), sessão (ProvedorAuth), rotas e avisos (toasts).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider } from 'react-router-dom'
import { Toaster } from 'sonner'
import { ProvedorAuth } from '@/features/auth/provedor-auth'
import { router } from './router'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
})

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ProvedorAuth>
        <RouterProvider router={router} />
      </ProvedorAuth>
      <Toaster richColors position="top-center" closeButton />
    </QueryClientProvider>
  )
}
