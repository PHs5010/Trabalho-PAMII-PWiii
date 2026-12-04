/**
 * Modo demonstração: faixa fixa no topo avisando que os dados ficam só no navegador,
 * com opção de restaurar os dados de exemplo.
 */
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { FlaskConical, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { Button } from '@/components/ui/button'
import { restaurarDemonstracao } from '@/lib/supabase'

/** Faixa exibida em todas as páginas quando o site roda em modo demonstração. */
export function FaixaDemonstracao() {
  const queryClient = useQueryClient()
  const navegar = useNavigate()
  const [restaurando, setRestaurando] = useState(false)
  async function restaurar() {
    setRestaurando(true)
    await restaurarDemonstracao()
    queryClient.clear()
    setRestaurando(false)
    toast.success('Dados de exemplo restaurados.')
    navegar('/')
  }
  return (
    <div role="region" aria-label="Modo demonstração" className="border-b bg-superficie text-muted-foreground">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 text-sm">
        <FlaskConical className="size-4 shrink-0 text-marca" aria-hidden="true" />
        <p className="flex-1">
          <strong>Modo demonstração:</strong> os dados são fictícios e ficam apenas neste navegador.
        </p>
        <ConfirmarAcao
          gatilho={
            <Button
              size="sm"
              variant="ghost"
              className="h-7 text-muted-foreground hover:text-foreground"
              disabled={restaurando}
            >
              <RotateCcw /> Restaurar dados de exemplo
            </Button>
          }
          titulo="Restaurar os dados de exemplo?"
          descricao="Tudo o que foi criado nesta demonstração (contas, objetos, pedidos e fotos) será apagado deste navegador e os exemplos iniciais voltarão."
          rotuloConfirmar="Restaurar"
          aoConfirmar={restaurar}
        />
      </div>
    </div>
  )
}
