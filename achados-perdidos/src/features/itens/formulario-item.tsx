/**
 * Formulário de cadastro e edição de objetos: campos por categoria, informações privadas,
 * até 3 fotos (redimensionadas e sem metadados) e proteção contra envio duplicado.
 */
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CircleAlert, ImagePlus, Lock, X } from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import { CORES } from '@/lib/constantes'
import { mensagemErro } from '@/lib/erros'
import { MAX_IMAGENS, processarImagem, TIPOS_ACEITOS, validarArquivoImagem } from '@/lib/imagens'
import { hojeISO } from '@/lib/rotulos'
import { cn } from '@/lib/utils'
import type { ItemImagem, TipoItem } from '@/types/database'
import { atualizarItem, criarItem, enviarImagem, removerImagem } from './api'
import { useCategorias, useLocais, useUrlsImagens } from './consultas'
import { dataMinimaOcorrencia, esquemaItem, esquemaNovoItem, type DadosItem } from './esquema-item'

/** Foto escolhida mas ainda não enviada: `previa` é um endereço temporário só para mostrar na tela. */
type ImagemNova = { chave: string; arquivo: File; previa: string }

type Props = {
  modo: 'criar' | 'editar'
  /** O identificador é gerado antes de salvar, para as fotos já irem para a pasta certa. */
  itemId: string
  valoresIniciais: DadosItem
  imagensExistentes?: ItemImagem[]
  /** Só a administração registra objetos encontrados (se a escola configurar assim). */
  encontradoPermitido: boolean
  aoConcluir: (id: string) => void
}

/** Os rótulos mudam conforme o objeto foi perdido ou encontrado. */

const TEXTOS: Record<TipoItem, { local: string; data: string; caracteristicas: string; ajudaCaracteristicas: string }> =
  {
    perdido: {
      local: 'Onde você acha que perdeu?',
      data: 'Quando perdeu (aproximadamente)?',
      caracteristicas: 'Detalhes que só o dono conhece',
      ajudaCaracteristicas:
        'Ex.: adesivo, arranhão, nome escrito, conteúdo. Não é publicado; ajuda a comprovar que é seu.',
    },
    encontrado: {
      local: 'Onde encontrou?',
      data: 'Quando encontrou?',
      caracteristicas: 'Características para conferir o dono',
      ajudaCaracteristicas:
        'Detalhes marcantes que NÃO devem aparecer no anúncio. A administração usa para confirmar quem é o dono.',
    },
  }

/** Foto que já está salva no servidor (na edição), com botão para removê-la. */
function MiniaturaExistente({ caminho, aoRemover }: { caminho: string; aoRemover: () => void }) {
  const { data: urls } = useUrlsImagens([caminho])
  return (
    <li className="relative size-24 overflow-hidden rounded-lg border bg-muted">
      {urls?.[caminho] && <img src={urls[caminho]} alt="Foto já enviada" className="size-full object-cover" />}
      <button
        type="button"
        onClick={aoRemover}
        aria-label="Remover foto já enviada"
        className="absolute top-1 right-1 grid size-7 cursor-pointer place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
      >
        <X className="size-4" />
      </button>
    </li>
  )
}

export function FormularioItem({
  modo,
  itemId,
  valoresIniciais,
  imagensExistentes = [],
  encontradoPermitido,
  aoConcluir,
}: Props) {
  const queryClient = useQueryClient()
  const { data: categorias } = useCategorias()
  const { data: locais } = useLocais()
  // Fotos: as novas ficam na memória até salvar; as removidas só são apagadas ao salvar.
  const [novas, setNovas] = useState<ImagemNova[]>([])
  const [removidas, setRemovidas] = useState<string[]>([])
  const [erroImagem, setErroImagem] = useState<string | null>(null)
  const [erroGeral, setErroGeral] = useState<string | null>(null)
  const enviando = useRef(false)

  // React Hook Form cuida dos campos; o Zod (esquema-item.ts) diz o que é válido.
  const { register, handleSubmit, control, formState, setValue } = useForm<DadosItem>({
    resolver: zodResolver(modo === 'criar' ? esquemaNovoItem : esquemaItem),
    defaultValues: valoresIniciais,
  })
  const erros = formState.errors
  // useWatch acompanha o valor em tempo real: a tela muda conforme o tipo e a categoria escolhidos.
  const tipo = useWatch({ control, name: 'tipo' }) as TipoItem
  const categoriaId = useWatch({ control, name: 'categoria_id' })
  const camposExtras = categorias?.find((c) => String(c.id) === categoriaId)?.campos_extras ?? []
  const textos = TEXTOS[tipo]

  // Quantas fotos ainda cabem (máximo de 3 somando as salvas e as novas).
  const existentes = imagensExistentes.filter((i) => !removidas.includes(i.id))
  const vagas = MAX_IMAGENS - existentes.length - novas.length

  // Libera as URLs de pré-visualização ao sair da página.
  const novasRef = useRef(novas)
  novasRef.current = novas
  useEffect(() => () => novasRef.current.forEach((n) => URL.revokeObjectURL(n.previa)), [])

  // Ao trocar de categoria, descarta campos específicos que não pertencem a ela.
  const categoriaAnterior = useRef(categoriaId)
  useEffect(() => {
    if (categoriaAnterior.current === categoriaId) return
    categoriaAnterior.current = categoriaId
    setValue('dados_extras', {}, { shouldDirty: true })
  }, [categoriaId, setValue])

  /** Confere cada arquivo escolhido (tipo e tamanho) e guarda os válidos para enviar depois. */
  async function adicionarArquivos(lista: FileList | null) {
    setErroImagem(null)
    if (!lista) return
    const arquivos = Array.from(lista).slice(0, Math.max(vagas, 0))
    if (lista.length > vagas) setErroImagem(`Você pode enviar no máximo ${MAX_IMAGENS} fotos.`)
    for (const arquivo of arquivos) {
      const erro = await validarArquivoImagem(arquivo)
      if (erro) {
        setErroImagem(`${arquivo.name}: ${erro}`)
        continue
      }
      setNovas((atual) => [...atual, { chave: crypto.randomUUID(), arquivo, previa: URL.createObjectURL(arquivo) }])
    }
  }

  function removerNova(chave: string) {
    setNovas((atual) => {
      const alvo = atual.find((n) => n.chave === chave)
      if (alvo) URL.revokeObjectURL(alvo.previa)
      return atual.filter((n) => n.chave !== chave)
    })
  }

  // Salvar: grava os dados pelo banco (criar_item/atualizar_item) e depois cuida das fotos.
  const salvar = useMutation({
    mutationFn: async (dados: DadosItem) => {
      const v = (modo === 'criar' ? esquemaNovoItem : esquemaItem).parse(dados)
      // Envia só os campos específicos que pertencem à categoria escolhida e foram preenchidos.
      const dadosExtras = Object.fromEntries(
        Object.entries(v.dados_extras).filter(([chave, valor]) => valor && camposExtras.some((c) => c.chave === chave)),
      )
      const comuns = {
        p_id: itemId,
        p_titulo: v.titulo,
        p_descricao: v.descricao,
        p_categoria_id: Number(v.categoria_id),
        p_local_id: Number(v.local_id),
        p_data_ocorrencia: v.data_ocorrencia,
        p_cor: v.cor,
        p_local_detalhe: v.local_detalhe || null,
        p_marca: v.marca || null,
        p_dados_extras: dadosExtras,
        p_caracteristicas: v.caracteristicas || null,
        p_informacoes: v.informacoes || null,
      }
      if (modo === 'criar') {
        await criarItem({ ...comuns, p_tipo: v.tipo, p_consentimento: v.consentimento })
      } else {
        await atualizarItem(comuns)
      }

      // Imagens: primeiro remove (libera vagas), depois envia as novas.
      const falhas: string[] = []
      for (const id of removidas) {
        try {
          await removerImagem(id)
        } catch (e) {
          falhas.push(mensagemErro(e))
        }
      }
      for (const nova of novas) {
        try {
          await enviarImagem(itemId, await processarImagem(nova.arquivo))
          removerNova(nova.chave)
        } catch (e) {
          falhas.push(`${nova.arquivo.name}: ${e instanceof Error && !('code' in e) ? e.message : mensagemErro(e)}`)
        }
      }
      return falhas
    },
    onSuccess: (falhas) => {
      // Avisa o cache que esses dados mudaram, para as listas recarregarem.
      queryClient.invalidateQueries({ queryKey: ['publico'] })
      queryClient.invalidateQueries({ queryKey: ['item', itemId] })
      queryClient.invalidateQueries({ queryKey: ['meus-itens'] })
      queryClient.invalidateQueries({ queryKey: ['imagens-item', itemId] })
      if (falhas.length) {
        toast.warning('O registro foi salvo, mas algumas fotos não foram enviadas.', {
          description: falhas.join(' · '),
        })
      } else {
        toast.success(modo === 'criar' ? 'Objeto registrado!' : 'Alterações salvas.')
      }
      aoConcluir(itemId)
    },
    // Só libera um novo envio se este falhar; após o sucesso a página é trocada.
    onError: (e) => {
      enviando.current = false
      setErroGeral(mensagemErro(e))
    },
  })

  const enviar = handleSubmit((dados) => {
    if (enviando.current) return // impede duplo clique antes do re-render
    enviando.current = true
    setErroGeral(null)
    salvar.mutate(dados)
  })

  const ocupado = salvar.isPending

  return (
    <form onSubmit={enviar} noValidate className="grid gap-8">
      {erroGeral && (
        <Alert variant="destructive">
          <CircleAlert />
          <AlertDescription>{erroGeral}</AlertDescription>
        </Alert>
      )}

      {/* Escolha entre perdido e encontrado (só ao criar; depois não muda) */}
      {modo === 'criar' && (
        <fieldset className="grid gap-3">
          <legend className="mb-3 text-sm font-medium">O que aconteceu?</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {(['perdido', 'encontrado'] as const).map((opcao) => {
              const desabilitado = opcao === 'encontrado' && !encontradoPermitido
              return (
                <label
                  key={opcao}
                  className={cn(
                    'flex cursor-pointer gap-3 rounded-xl border bg-card p-4 has-[:checked]:border-primary has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring',
                    desabilitado && 'cursor-not-allowed opacity-60',
                  )}
                >
                  <input
                    type="radio"
                    value={opcao}
                    disabled={desabilitado}
                    className="mt-1 accent-[var(--primary)]"
                    {...register('tipo')}
                  />
                  <span>
                    <span className="block font-medium">
                      {opcao === 'perdido' ? 'Perdi um objeto' : 'Encontrei um objeto'}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {opcao === 'perdido'
                        ? 'O anúncio ajuda quem encontrar a identificar o dono.'
                        : desabilitado
                          ? 'Entregue na secretaria: a equipe fará o registro.'
                          : 'Entregue na secretaria e registre aqui. Passa por moderação.'}
                    </span>
                  </span>
                </label>
              )
            })}
          </div>
        </fieldset>
      )}

      <section className="grid gap-4" aria-labelledby="secao-objeto">
        <h2 id="secao-objeto" className="text-2xl">
          Sobre o objeto
        </h2>
        <Campo
          id="titulo"
          rotulo="Título"
          obrigatorio
          erro={erros.titulo?.message}
          descricao="Ex.: Garrafa térmica azul, Blusa de moletom cinza."
        >
          {(p) => <Input {...p} maxLength={80} {...register('titulo')} />}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="categoria" rotulo="Categoria" obrigatorio erro={erros.categoria_id?.message}>
            {(p) => (
              <SelectNativo {...p} {...register('categoria_id')}>
                <option value="">Selecione…</option>
                {categorias?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome}
                  </option>
                ))}
              </SelectNativo>
            )}
          </Campo>
          <Campo id="cor" rotulo="Cor predominante" obrigatorio erro={erros.cor?.message}>
            {(p) => (
              <SelectNativo {...p} {...register('cor')}>
                <option value="">Selecione…</option>
                {CORES.map((c) => (
                  <option key={c.valor} value={c.valor}>
                    {c.rotulo}
                  </option>
                ))}
              </SelectNativo>
            )}
          </Campo>
        </div>
        <Campo
          id="descricao"
          rotulo="Descrição pública"
          obrigatorio
          erro={erros.descricao?.message}
          descricao={
            tipo === 'encontrado'
              ? 'Descreva de forma geral. Não inclua detalhes que só o dono saberia, nem dados pessoais.'
              : 'Descreva o objeto para ajudar quem encontrar. Não inclua dados pessoais (telefone, documentos).'
          }
        >
          {(p) => <Textarea {...p} maxLength={1000} rows={4} {...register('descricao')} />}
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo
            id="marca"
            rotulo="Marca (se souber)"
            erro={erros.marca?.message}
            descricao={tipo === 'encontrado' ? 'Não aparece no anúncio público.' : undefined}
          >
            {(p) => <Input {...p} maxLength={60} {...register('marca')} />}
          </Campo>
          {/* Campos que dependem da categoria (ex.: modelo do celular), definidos pela administração */}
          {camposExtras.map((campo) => (
            <Campo
              key={campo.chave}
              id={`extra-${campo.chave}`}
              rotulo={campo.rotulo}
              descricao={tipo === 'encontrado' ? 'Não aparece no anúncio público.' : undefined}
            >
              {(p) => <Input {...p} maxLength={campo.max} {...register(`dados_extras.${campo.chave}`)} />}
            </Campo>
          ))}
        </div>
      </section>

      <section className="grid gap-4" aria-labelledby="secao-quando">
        <h2 id="secao-quando" className="text-2xl">
          Onde e quando
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="local" rotulo={textos.local} obrigatorio erro={erros.local_id?.message}>
            {(p) => (
              <SelectNativo {...p} {...register('local_id')}>
                <option value="">Selecione…</option>
                {locais?.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.nome}
                  </option>
                ))}
              </SelectNativo>
            )}
          </Campo>
          <Campo id="data" rotulo={textos.data} obrigatorio erro={erros.data_ocorrencia?.message}>
            {(p) => (
              <Input {...p} type="date" min={dataMinimaOcorrencia()} max={hojeISO()} {...register('data_ocorrencia')} />
            )}
          </Campo>
        </div>
        <Campo
          id="local-detalhe"
          rotulo="Detalhe do local (opcional)"
          erro={erros.local_detalhe?.message}
          descricao="Ex.: perto do bebedouro, sala 12."
        >
          {(p) => <Input {...p} maxLength={120} {...register('local_detalhe')} />}
        </Campo>
      </section>

      {/* Informações privadas: nunca aparecem no anúncio; servem para conferir o dono */}
      <section className="grid gap-4" aria-labelledby="secao-privado">
        <h2 id="secao-privado" className="flex items-center gap-2 text-2xl">
          <Lock className="size-4 text-marca" aria-hidden="true" /> Informações privadas
        </h2>
        <p className="-mt-2 text-sm text-muted-foreground">
          Visíveis apenas para você e para a administração da escola.
        </p>
        <Campo
          id="caracteristicas"
          rotulo={textos.caracteristicas}
          erro={erros.caracteristicas?.message}
          descricao={textos.ajudaCaracteristicas}
        >
          {(p) => <Textarea {...p} maxLength={1000} rows={3} {...register('caracteristicas')} />}
        </Campo>
        <Campo id="informacoes" rotulo="Informações complementares (opcional)" erro={erros.informacoes?.message}>
          {(p) => <Textarea {...p} maxLength={1000} rows={2} {...register('informacoes')} />}
        </Campo>
      </section>

      {/* Fotos: as já salvas, as novas e o botão de adicionar */}
      <section className="grid gap-3" aria-labelledby="secao-fotos">
        <h2 id="secao-fotos" className="text-2xl">
          Fotos (opcional)
        </h2>
        <p className="-mt-1 text-sm text-muted-foreground">
          Até {MAX_IMAGENS} fotos do objeto (JPG, PNG ou WebP). Não fotografe pessoas nem documentos. A localização
          gravada pelo celular é removida automaticamente.
        </p>
        {(existentes.length > 0 || novas.length > 0) && (
          <ul className="flex flex-wrap gap-3" aria-label="Fotos selecionadas">
            {existentes.map((img) => (
              <MiniaturaExistente
                key={img.id}
                caminho={img.caminho_storage}
                aoRemover={() => setRemovidas((r) => [...r, img.id])}
              />
            ))}
            {novas.map((n) => (
              <li key={n.chave} className="relative size-24 overflow-hidden rounded-lg border">
                <img src={n.previa} alt={`Nova foto: ${n.arquivo.name}`} className="size-full object-cover" />
                <button
                  type="button"
                  onClick={() => removerNova(n.chave)}
                  aria-label={`Remover ${n.arquivo.name}`}
                  className="absolute top-1 right-1 grid size-7 cursor-pointer place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
                >
                  <X className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
        {vagas > 0 && (
          <div>
            <Label
              htmlFor="fotos"
              className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border border-dashed border-input bg-card px-4 text-sm hover:bg-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring"
            >
              <ImagePlus className="size-4" aria-hidden="true" /> Adicionar fotos ({vagas} restante
              {vagas > 1 ? 's' : ''})
              <input
                id="fotos"
                type="file"
                accept={TIPOS_ACEITOS.join(',')}
                multiple
                className="sr-only"
                onChange={(e) => {
                  adicionarArquivos(e.target.files)
                  e.target.value = '' // permite escolher o mesmo arquivo de novo
                }}
              />
            </Label>
          </div>
        )}
        {erroImagem && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erroImagem}
          </p>
        )}
      </section>

      {/* Termo de responsabilidade, obrigatório para registrar */}
      {modo === 'criar' && (
        <div className="grid gap-2 rounded-xl border bg-card p-4">
          <div className="flex items-start gap-3">
            <Controller
              control={control}
              name="consentimento"
              render={({ field }) => (
                <Checkbox
                  id="consentimento"
                  checked={field.value}
                  onCheckedChange={(v) => field.onChange(v === true)}
                  aria-invalid={Boolean(erros.consentimento)}
                  aria-describedby={erros.consentimento ? 'consentimento-erro' : undefined}
                />
              )}
            />
            <Label htmlFor="consentimento" className="block leading-snug font-normal">
              Confirmo que as informações são verdadeiras e que não incluí dados pessoais (meus ou de outras pessoas) no
              anúncio.
            </Label>
          </div>
          {erros.consentimento && (
            <p id="consentimento-erro" className="text-sm font-medium text-destructive">
              {erros.consentimento.message}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="lg" disabled={ocupado}>
          {ocupado ? 'Salvando…' : modo === 'criar' ? 'Registrar objeto' : 'Salvar alterações'}
        </Button>
      </div>
    </form>
  )
}
