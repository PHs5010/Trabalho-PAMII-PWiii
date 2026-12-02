/**
 * Sugestões de correspondência entre perdidos e encontrados, com a pontuação e os motivos.
 * São apenas sugestões: a devolução sempre depende da verificação pela administração.
 */
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Sparkles } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatarData, rotuloCor } from '@/lib/rotulos'
import { chamarRpc } from '@/lib/rpc'
import { ImagemItem } from './imagem-item'

type Props = { itemId: string; tipo: 'perdido' | 'encontrado'; linkAdmin?: boolean }

/** Sugestões por regras (não são prova de propriedade). Ver supabase/migrations/…_correspondencias.sql. */
export function Correspondencias({ itemId, tipo, linkAdmin }: Props) {
  const consulta = useQuery({
    queryKey: ['correspondencias', itemId],
    queryFn: () => chamarRpc('sugerir_correspondencias', { p_item: itemId }),
  })
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="size-4 text-primary" aria-hidden="true" /> Possíveis correspondências
        </CardTitle>
        <CardDescription>
          {tipo === 'perdido' ? 'Objetos encontrados parecidos com o seu.' : 'Objetos perdidos parecidos com este.'} São
          apenas sugestões: a devolução sempre depende da verificação pela administração.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {consulta.isPending ? (
          <Skeleton className="h-20 w-full" />
        ) : consulta.isError ? (
          <p className="text-sm text-muted-foreground">Não foi possível carregar as sugestões.</p>
        ) : consulta.data.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nenhum objeto parecido no momento. Avisaremos se surgir algum.
          </p>
        ) : (
          <ul className="space-y-3">
            {consulta.data.map((c) => (
              <li key={c.id} className="relative flex gap-3 rounded-lg border p-3 hover:bg-accent/40">
                <ImagemItem
                  caminho={c.imagem_capa}
                  alt=""
                  icone={c.categoria_icone}
                  className="size-16 shrink-0 rounded-md"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    to={linkAdmin ? `/admin/objetos/${c.id}` : `/objetos/${c.id}`}
                    className="block truncate font-medium after:absolute after:inset-0"
                  >
                    {c.titulo}
                  </Link>
                  <p className="text-sm text-muted-foreground">
                    {c.local_nome} · {formatarData(c.data_ocorrencia)} · {rotuloCor(c.cor)}
                  </p>
                  <details className="relative z-10 mt-1 text-xs text-muted-foreground">
                    <summary className="cursor-pointer">Por que foi sugerido?</summary>
                    <ul className="mt-1 list-disc pl-4">
                      {c.motivos.map((m) => (
                        <li key={m}>{m}</li>
                      ))}
                    </ul>
                  </details>
                </div>
                <div className="shrink-0 text-right">
                  <span className="text-lg font-bold text-primary">{c.pontos}</span>
                  <span className="block text-xs text-muted-foreground">de 100</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  )
}
