/**
 * Administração › Cartaz e etiquetas (QR Code).
 *  - Cartaz A4 para os corredores: o QR Code leva à lista de objetos.
 *  - Etiquetas para colar nos objetos guardados na secretaria: o QR Code abre o anúncio
 *    do objeto, e o código curto ajuda a achar o objeto na caixa.
 */
import { useCallback, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Printer, QrCode as IconeQr, Tags } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { SimboloLogo } from '@/components/layout/logo'
import { Carregando, EstadoErro, EstadoVazio } from '@/components/common/estados'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useItensAdmin } from '@/features/admin/consultas'
import { useConfiguracoes } from '@/features/config/use-configuracoes'
import { AreaImpressao } from '@/features/impressao/impressao'
import { urlPublica, useImprimir } from '@/features/impressao/utilidades'
import { QrCode } from '@/features/impressao/qr-code'
import { formatarData } from '@/lib/rotulos'
import { useTituloPagina } from '@/lib/use-titulo'
import type { ItemAdmin } from '@/types/database'

/** Código curto do objeto (8 primeiros caracteres do identificador), para achar na caixa. */
const codigoCurto = (id: string) => id.slice(0, 8).toUpperCase()

/** Folha A4 do cartaz. Cores fixas (não do tema) porque sempre sai em papel branco. */
function Cartaz() {
  const { data: c } = useConfiguracoes()
  // "Escola" é o nome padrão de instalação; só mostra o nome se a administração já configurou.
  const escola = c && c.nome_instituicao !== 'Escola' ? c.nome_instituicao : null
  const endereco = urlPublica('/objetos')
  return (
    <div className="flex min-h-[260mm] flex-col items-center justify-between gap-8 rounded-3xl border-4 border-[#4f46e5] p-10 text-center">
      <div className="space-y-3">
        <SimboloLogo className="mx-auto size-20" />
        <p className="text-sm font-semibold tracking-[0.2em] text-[#4f46e5] uppercase">
          Achados & Perdidos{escola ? ` · ${escola}` : ''}
        </p>
        <h2 className="text-6xl leading-tight font-bold">Perdeu alguma coisa?</h2>
        <p className="text-2xl">Aponte a câmera do celular e veja os objetos encontrados na escola.</p>
      </div>
      <QrCode valor={endereco} tamanho={340} rotulo={`QR Code para ${endereco}`} />
      <p className="text-lg break-all">{endereco}</p>
      <ol className="grid w-full grid-cols-3 gap-4 text-left text-base">
        <li className="rounded-xl bg-[#eef2ff] p-4">
          <strong className="block text-[#4338ca]">1. Procure</strong>O objeto pode já estar na lista.
        </li>
        <li className="rounded-xl bg-[#eef2ff] p-4">
          <strong className="block text-[#4338ca]">2. Peça</strong>Diga um detalhe que só o dono conhece.
        </li>
        <li className="rounded-xl bg-[#eef2ff] p-4">
          <strong className="block text-[#4338ca]">3. Retire</strong>Na {c?.local_retirada ?? 'secretaria'}, com
          documento.
        </li>
      </ol>
      <p className="text-lg">
        Achou algo? Entregue na <strong>{c?.local_retirada ?? 'secretaria'}</strong>
        {c?.horario_atendimento ? ` (${c.horario_atendimento.toLowerCase()})` : ''}.
      </p>
    </div>
  )
}

/** Etiquetas em duas colunas, tracejadas para recortar com tesoura. */
function Etiquetas({ itens }: { itens: ItemAdmin[] }) {
  return (
    <div className="grid grid-cols-2 gap-[6mm]">
      {itens.map((i) => (
        <div
          key={i.id}
          className="sem-quebra flex items-center gap-3 rounded-lg border-2 border-dashed border-[#94a3b8] p-3"
        >
          <QrCode
            valor={urlPublica(`/objetos/${i.id}`)}
            tamanho={110}
            rotulo={`QR Code do objeto ${i.titulo}`}
            className="shrink-0"
          />
          <div className="min-w-0 space-y-1 text-sm">
            <p className="text-[10px] font-semibold tracking-widest text-[#4f46e5] uppercase">Achados & Perdidos</p>
            <p className="text-base leading-tight font-bold">{i.titulo}</p>
            <p>
              {i.categoria_nome} · {i.local_nome}
            </p>
            <p>Registrado em {formatarData(i.criado_em)}</p>
            <p className="font-mono text-lg font-bold tracking-wider">{codigoCurto(i.id)}</p>
          </div>
        </div>
      ))}
    </div>
  )
}

/** Página com as duas opções de impressão e a escolha dos objetos para as etiquetas. */
export function PaginaAdminImpressao() {
  useTituloPagina('Cartaz e etiquetas')
  const [params] = useSearchParams()
  // Objetos marcados. O botão "Etiqueta" da ficha do objeto abre esta página já com ele marcado (?item=...).
  const [selecionados, setSelecionados] = useState<Set<string>>(() => new Set(params.getAll('item')))
  const [imprimindo, setImprimindo] = useState<'cartaz' | 'etiquetas' | null>(null)
  const terminar = useCallback(() => setImprimindo(null), [])
  useImprimir(imprimindo !== null, terminar) // abre a janela de impressão e limpa ao fechar

  // Só objetos encontrados e publicados: são os que estão guardados na secretaria.
  const consulta = useItensAdmin({ p_tipo: 'encontrado', p_status: 'publicado', p_por_pagina: 100 })
  const itens = consulta.data ?? []
  const escolhidos = itens.filter((i) => selecionados.has(i.id))
  /** Marca ou desmarca um objeto. */
  const alternar = (id: string, marcar: boolean) =>
    setSelecionados((atual) => {
      const novo = new Set(atual)
      if (marcar) novo.add(id)
      else novo.delete(id)
      return novo
    })

  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Cartaz e etiquetas"
        descricao="Imprima um cartaz com QR Code para os corredores e etiquetas para os objetos guardados na secretaria."
      />
      {/* Aberto com dois cliques (endereço file://): o celular não consegue abrir o QR Code */}
      {window.location.protocol === 'file:' && (
        <Alert variant="alerta">
          <AlertDescription>
            Este arquivo está aberto direto do computador: os QR Codes só vão funcionar no celular depois que o site
            estiver publicado na internet.
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <IconeQr className="size-5 text-marca" aria-hidden="true" /> Cartaz para os corredores
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              Folha A4 com o QR Code que abre a lista de objetos, o passo a passo e o local de retirada.
            </p>
            <div className="mx-auto w-fit rounded-xl border bg-white p-3">
              <QrCode valor={urlPublica('/objetos')} tamanho={150} rotulo="Prévia do QR Code do cartaz" />
            </div>
            <Button onClick={() => setImprimindo('cartaz')}>
              <Printer /> Imprimir cartaz
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Tags className="size-5 text-marca" aria-hidden="true" /> Etiquetas dos objetos
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm">
            <p className="text-muted-foreground">
              Escolha os objetos encontrados que estão na secretaria. Cada etiqueta tem o QR Code do anúncio e um código
              curto para achar o objeto na caixa.
            </p>
            {consulta.isPending ? (
              <Carregando />
            ) : consulta.isError ? (
              <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
            ) : itens.length === 0 ? (
              <EstadoVazio titulo="Nenhum objeto encontrado publicado" />
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => setSelecionados(new Set(itens.map((i) => i.id)))}>
                    Marcar todos
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setSelecionados(new Set())}>
                    Limpar
                  </Button>
                </div>
                <ul className="max-h-80 divide-y overflow-y-auto rounded-lg border">
                  {itens.map((i) => (
                    <li key={i.id} className="flex items-center gap-3 px-3 py-2">
                      <Checkbox
                        id={`etiqueta-${i.id}`}
                        checked={selecionados.has(i.id)}
                        onCheckedChange={(v) => alternar(i.id, v === true)}
                      />
                      <Label htmlFor={`etiqueta-${i.id}`} className="flex-1 font-normal">
                        {i.titulo}
                        <span className="block text-xs text-muted-foreground">
                          {codigoCurto(i.id)} · {i.local_nome} · {formatarData(i.criado_em)}
                        </span>
                      </Label>
                    </li>
                  ))}
                </ul>
                <Button disabled={escolhidos.length === 0} onClick={() => setImprimindo('etiquetas')}>
                  <Printer /> Imprimir {escolhidos.length || ''} {escolhidos.length === 1 ? 'etiqueta' : 'etiquetas'}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Conteúdo que vai para o papel: escondido na tela, só aparece na impressão */}
      {imprimindo && (
        <AreaImpressao>{imprimindo === 'cartaz' ? <Cartaz /> : <Etiquetas itens={escolhidos} />}</AreaImpressao>
      )}
    </div>
  )
}
