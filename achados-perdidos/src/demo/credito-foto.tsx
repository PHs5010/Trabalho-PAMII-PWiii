/**
 * Crédito das fotos de exemplo (autor e licença), exigido pelas licenças CC BY e CC BY-SA.
 * Só aparece para fotos dos objetos de demonstração; fotos enviadas pelos usuários não têm crédito.
 */
import { fotoExemplo } from './fotos'

export function CreditoFotos({ caminhos }: { caminhos: string[] }) {
  const fotos = caminhos.map(fotoExemplo).filter((f) => f !== null)
  if (fotos.length === 0) return null
  return (
    <p className="text-xs text-muted-foreground">
      {fotos.map((f) => (
        <span key={f.fonte}>
          Foto de exemplo: {f.autor}, {f.licenca}, via{' '}
          <a href={f.fonte} target="_blank" rel="noreferrer" className="underline underline-offset-2">
            Wikimedia Commons
          </a>
          .
        </span>
      ))}
    </p>
  )
}
