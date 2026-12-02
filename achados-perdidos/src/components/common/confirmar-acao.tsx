/**
 * Diálogo de confirmação para ações importantes ou irreversíveis (excluir, aprovar, arquivar).
 */
import type { ReactNode } from 'react'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog'

type Props = {
  gatilho: ReactNode
  titulo: string
  descricao: ReactNode
  rotuloConfirmar: string
  destrutivo?: boolean
  aoConfirmar: () => void
}

/** Diálogo de confirmação para ações importantes ou irreversíveis. */
export function ConfirmarAcao({ gatilho, titulo, descricao, rotuloConfirmar, destrutivo, aoConfirmar }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{gatilho}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{titulo}</AlertDialogTitle>
          <AlertDialogDescription>{descricao}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant={destrutivo ? 'destructive' : 'default'} onClick={aoConfirmar}>
            {rotuloConfirmar}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
