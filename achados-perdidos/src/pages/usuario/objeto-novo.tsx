/**
 * Cadastro de objeto. O identificador é gerado uma vez por página, evitando duplicatas em reenvios.
 */
import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { Carregando } from '@/components/common/estados'
import { useAuth } from '@/features/auth/contexto'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { VALORES_VAZIOS } from '@/features/itens/esquema-item'
import { FormularioItem } from '@/features/itens/formulario-item'
import { useTituloPagina } from '@/lib/use-titulo'

export function PaginaObjetoNovo() {
  useTituloPagina('Registrar objeto')
  const [params] = useSearchParams()
  const navegar = useNavigate()
  const { ehAdmin } = useAuth()
  const { data: config, isLoading } = useConfiguracoes()
  // Identificador gerado uma única vez: reenvios do formulário não duplicam o registro.
  const [itemId] = useState(() => crypto.randomUUID())

  if (isLoading) return <Carregando />

  const encontradoPermitido = ehAdmin || (config?.permitir_registro_encontrado ?? true)
  const tipo = params.get('tipo') === 'encontrado' && encontradoPermitido ? 'encontrado' : 'perdido'

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10">
      <CabecalhoPagina titulo="Registrar objeto" descricao="Campos com * são obrigatórios." />
      <FormularioItem
        modo="criar"
        itemId={itemId}
        valoresIniciais={{ ...VALORES_VAZIOS, tipo }}
        encontradoPermitido={encontradoPermitido}
        aoConcluir={(id) => navegar(`/objetos/${id}`, { replace: true })}
      />
    </div>
  )
}
