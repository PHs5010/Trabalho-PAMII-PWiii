/**
 * Administração › Configurações: regras de acesso, retirada, limites e retenção; cadastro de
 * categorias (com campos específicos) e locais. Tudo é auditado.
 */
import { useEffect, useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQuery } from '@tanstack/react-query'
import { Archive, Pencil, Plus, Trash2 } from 'lucide-react'
import { CabecalhoPagina } from '@/components/common/cabecalho-pagina'
import { ConfirmarAcao } from '@/components/common/confirmar-acao'
import { Carregando, EstadoErro } from '@/components/common/estados'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Campo } from '@/components/ui/campo'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { SelectNativo } from '@/components/ui/select-nativo'
import { Textarea } from '@/components/ui/textarea'
import {
  chaveDoRotulo,
  esquemaConfiguracoes,
  separarLinhas,
  slugDoNome,
  type DadosConfiguracoes,
} from '@/features/admin/esquema-configuracoes'
import { useAcaoAdmin } from '@/features/admin/use-acao-admin'
import { IconeCategoria } from '@/features/itens/icone-categoria'
import { ICONES_DISPONIVEIS } from '@/lib/constantes'
import { chamarRpc } from '@/lib/rpc'
import { obterSupabase } from '@/lib/supabase'
import { useTituloPagina } from '@/lib/use-titulo'
import type { CampoExtra, Categoria, Local } from '@/types/database'

/** Opções de liga/desliga do formulário (cada uma vira uma caixa de seleção). */
const OPCOES: {
  nome: 'exige_aprovacao_cadastro' | 'moderar_perdidos' | 'permitir_registro_encontrado'
  rotulo: string
  ajuda: string
}[] = [
  {
    nome: 'exige_aprovacao_cadastro',
    rotulo: 'Exigir aprovação de novos cadastros',
    ajuda: 'Contas novas ficam pendentes até um administrador aprovar.',
  },
  {
    nome: 'moderar_perdidos',
    rotulo: 'Moderar também objetos perdidos',
    ajuda: 'Por padrão, só objetos encontrados passam por moderação.',
  },
  {
    nome: 'permitir_registro_encontrado',
    rotulo: 'Alunos podem registrar objetos encontrados',
    ajuda: 'Se desativado, só a administração registra encontrados.',
  },
]

/**
 * Formulário das regras gerais. Carrega os valores atuais, deixa editar e salva tudo de uma vez pela
 * função `atualizar_configuracoes` do banco, que confere se quem chama é administrador e registra na auditoria.
 */
function FormularioConfiguracoes() {
  const consulta = useQuery({
    queryKey: ['admin', 'configuracoes'],
    queryFn: () => chamarRpc('obter_configuracoes_admin'),
  })
  const { register, handleSubmit, control, reset, formState } = useForm<DadosConfiguracoes>({
    resolver: zodResolver(esquemaConfiguracoes),
  })
  // Quando os dados chegam do banco, preenche o formulário. Listas viram texto (um item por linha)
  // e números viram texto, porque os campos da tela sempre trabalham com texto.
  useEffect(() => {
    const c = consulta.data
    if (c)
      reset({
        ...c,
        dominios: c.dominios_permitidos.join('\n'),
        emails: c.emails_permitidos.join('\n'),
        dias_retencao: String(c.dias_retencao),
        limite_itens_dia: String(c.limite_itens_dia),
        limite_solicitacoes_ativas: String(c.limite_solicitacoes_ativas),
      })
  }, [consulta.data, reset])
  // Ao salvar, o Zod converte o texto de volta (linhas → lista, texto → número) antes de enviar.
  const salvar = useAcaoAdmin((d: DadosConfiguracoes) => {
    const v = esquemaConfiguracoes.parse(d)
    return chamarRpc('atualizar_configuracoes', {
      p_nome_instituicao: v.nome_instituicao,
      p_dominios_permitidos: separarLinhas(v.dominios),
      p_emails_permitidos: separarLinhas(v.emails),
      p_exige_aprovacao_cadastro: v.exige_aprovacao_cadastro,
      p_moderar_perdidos: v.moderar_perdidos,
      p_permitir_registro_encontrado: v.permitir_registro_encontrado,
      p_local_retirada: v.local_retirada,
      p_instrucoes_retirada: v.instrucoes_retirada,
      p_dias_retencao: v.dias_retencao,
      p_limite_itens_dia: v.limite_itens_dia,
      p_limite_solicitacoes_ativas: v.limite_solicitacoes_ativas,
      p_contato_email: v.contato_email.toLowerCase(),
      p_contato_telefone: v.contato_telefone,
      p_horario_atendimento: v.horario_atendimento,
      p_endereco: v.endereco,
    })
  }, 'Configurações salvas.')
  // Arquiva agora os anúncios antigos sem pedidos (normalmente isso também acontece sozinho).
  const retencao = useAcaoAdmin(() => chamarRpc('aplicar_retencao'), 'Política de retenção aplicada.')

  if (consulta.isPending) return <Carregando />
  if (consulta.isError) return <EstadoErro aoTentarNovamente={() => consulta.refetch()} />
  const e = formState.errors
  return (
    <form onSubmit={handleSubmit((d) => salvar.mutate(d))} noValidate className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Acesso</CardTitle>
          <CardDescription>Quem pode criar conta. Mudanças valem para novos cadastros.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Campo id="cfg-nome" rotulo="Nome da escola" erro={e.nome_instituicao?.message}>
            {(p) => <Input {...p} {...register('nome_instituicao')} />}
          </Campo>
          <div className="grid gap-4 md:grid-cols-2">
            <Campo
              id="cfg-dominios"
              rotulo="Domínios de e-mail aceitos"
              erro={e.dominios?.message}
              descricao="Um por linha. Deixe vazio para aceitar qualquer e-mail (não recomendado)."
            >
              {(p) => <Textarea {...p} rows={3} {...register('dominios')} />}
            </Campo>
            <Campo
              id="cfg-emails"
              rotulo="E-mails liberados individualmente"
              erro={e.emails?.message}
              descricao="Para funcionários com outro domínio. Um por linha."
            >
              {(p) => <Textarea {...p} rows={3} {...register('emails')} />}
            </Campo>
          </div>
          {OPCOES.map((o) => (
            <div key={o.nome} className="flex items-start gap-3">
              <Controller
                control={control}
                name={o.nome}
                render={({ field }) => (
                  <Checkbox
                    id={`cfg-${o.nome}`}
                    checked={field.value}
                    onCheckedChange={(v) => field.onChange(v === true)}
                    aria-describedby={`cfg-${o.nome}-ajuda`}
                  />
                )}
              />
              <div>
                <Label htmlFor={`cfg-${o.nome}`}>{o.rotulo}</Label>
                <p id={`cfg-${o.nome}-ajuda`} className="text-xs text-muted-foreground">
                  {o.ajuda}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Contato da secretaria</CardTitle>
          <CardDescription>
            Canais oficiais exibidos no site. A retirada dos objetos é sempre feita na secretaria.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Campo id="cfg-contato-email" rotulo="E-mail da secretaria" erro={e.contato_email?.message}>
            {(p) => <Input {...p} type="email" autoComplete="off" {...register('contato_email')} />}
          </Campo>
          <Campo id="cfg-contato-telefone" rotulo="Telefone da secretaria" erro={e.contato_telefone?.message}>
            {(p) => <Input {...p} type="tel" {...register('contato_telefone')} />}
          </Campo>
          <div className="sm:col-span-2">
            <Campo
              id="cfg-horario"
              rotulo="Horário de atendimento"
              erro={e.horario_atendimento?.message}
              descricao="Ex.: Segunda a sexta, das 7h às 17h."
            >
              {(p) => <Input {...p} {...register('horario_atendimento')} />}
            </Campo>
          </div>
          <div className="sm:col-span-2">
            <Campo
              id="cfg-endereco"
              rotulo="Endereço da escola"
              erro={e.endereco?.message}
              descricao="Aparece no rodapé, com um link para abrir no mapa."
            >
              {(p) => <Input {...p} autoComplete="street-address" {...register('endereco')} />}
            </Campo>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Retirada e limites</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <Campo id="cfg-local" rotulo="Local de retirada" erro={e.local_retirada?.message}>
            {(p) => <Input {...p} {...register('local_retirada')} />}
          </Campo>
          <Campo id="cfg-instrucoes" rotulo="Instruções de retirada" erro={e.instrucoes_retirada?.message}>
            {(p) => <Textarea {...p} rows={2} {...register('instrucoes_retirada')} />}
          </Campo>
          <div className="grid gap-4 sm:grid-cols-3">
            <Campo
              id="cfg-retencao"
              rotulo="Retenção (dias)"
              erro={e.dias_retencao?.message}
              descricao="Após esse prazo, anúncios sem pedidos são arquivados."
            >
              {(p) => (
                <Input {...p} type="number" inputMode="numeric" min={7} max={730} {...register('dias_retencao')} />
              )}
            </Campo>
            <Campo id="cfg-limite-itens" rotulo="Registros por pessoa em 24 h" erro={e.limite_itens_dia?.message}>
              {(p) => (
                <Input {...p} type="number" inputMode="numeric" min={1} max={100} {...register('limite_itens_dia')} />
              )}
            </Campo>
            <Campo
              id="cfg-limite-pedidos"
              rotulo="Pedidos em andamento por pessoa"
              erro={e.limite_solicitacoes_ativas?.message}
            >
              {(p) => (
                <Input
                  {...p}
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  {...register('limite_solicitacoes_ativas')}
                />
              )}
            </Campo>
          </div>
        </CardContent>
      </Card>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={salvar.isPending}>
          {salvar.isPending ? 'Salvando…' : 'Salvar configurações'}
        </Button>
        <ConfirmarAcao
          gatilho={
            <Button type="button" variant="outline" disabled={retencao.isPending}>
              <Archive /> Aplicar retenção agora
            </Button>
          }
          titulo="Arquivar anúncios vencidos?"
          descricao={`Anúncios publicados há mais de ${consulta.data.dias_retencao} dias e sem pedidos em andamento serão arquivados (podem ser restaurados).`}
          rotuloConfirmar="Arquivar vencidos"
          aoConfirmar={() => retencao.mutate(undefined)}
        />
      </div>
    </form>
  )
}

/**
 * Janela para criar ou editar uma categoria (sem `categoria` = criar). Categorias e locais são gravados
 * direto na tabela: o banco só aceita se quem grava for administrador (RLS) e registra na auditoria por trigger.
 */
function DialogoCategoria({ categoria }: { categoria?: Categoria }) {
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState(categoria?.nome ?? '')
  const [icone, setIcone] = useState(categoria?.icone ?? 'package')
  const [ordem, setOrdem] = useState(String(categoria?.ordem ?? 50))
  const [campos, setCampos] = useState<CampoExtra[]>(categoria?.campos_extras ?? [])
  const [erro, setErro] = useState<string | null>(null)
  const salvar = useAcaoAdmin(
    async () => {
      const dados = { nome: nome.trim(), icone, ordem: Number(ordem), campos_extras: campos }
      const supabase = obterSupabase()
      const { error } = categoria
        ? await supabase.from('categorias').update(dados).eq('id', categoria.id)
        : await supabase.from('categorias').insert({ ...dados, slug: slugDoNome(nome) })
      if (error) throw error
    },
    categoria ? 'Categoria atualizada.' : 'Categoria criada.',
  )

  /** Confere o preenchimento antes de enviar e fecha a janela se der certo. */
  async function confirmar() {
    if (nome.trim().length < 2) return setErro('Informe o nome da categoria.')
    if (campos.some((c) => c.rotulo.trim().length < 2))
      return setErro('Preencha o rótulo de todos os campos específicos.')
    if (new Set(campos.map((c) => c.chave)).size !== campos.length) return setErro('Há dois campos com o mesmo nome.')
    setErro(null)
    try {
      await salvar.executar(undefined)
      setAberto(false)
    } catch {
      /* o erro já aparece num aviso (toast) */
    }
  }

  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {categoria ? (
          <Button size="sm" variant="ghost" aria-label={`Editar ${categoria.nome}`}>
            <Pencil />
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> Nova categoria
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{categoria ? 'Editar categoria' : 'Nova categoria'}</DialogTitle>
        <DialogDescription>Campos específicos aparecem no formulário quando a categoria é escolhida.</DialogDescription>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto_6rem]">
          <Campo id="cat-nome" rotulo="Nome" obrigatorio>
            {(p) => <Input {...p} maxLength={60} value={nome} onChange={(e) => setNome(e.target.value)} />}
          </Campo>
          <Campo id="cat-icone" rotulo="Ícone">
            {(p) => (
              <SelectNativo {...p} value={icone} onChange={(e) => setIcone(e.target.value)}>
                {ICONES_DISPONIVEIS.map((i) => (
                  <option key={i.valor} value={i.valor}>
                    {i.rotulo}
                  </option>
                ))}
              </SelectNativo>
            )}
          </Campo>
          <Campo id="cat-ordem" rotulo="Ordem">
            {(p) => <Input {...p} type="number" value={ordem} onChange={(e) => setOrdem(e.target.value)} />}
          </Campo>
        </div>
        <fieldset className="grid gap-2">
          <legend className="mb-1 text-sm font-medium">Campos específicos ({campos.length}/6)</legend>
          {campos.map((c, i) => (
            <div key={i} className="grid grid-cols-[1fr_5rem_auto] items-end gap-2">
              <Input
                aria-label={`Rótulo do campo ${i + 1}`}
                value={c.rotulo}
                maxLength={40}
                onChange={(e) =>
                  setCampos(
                    campos.map((x, j) =>
                      j === i
                        ? {
                            ...x,
                            rotulo: e.target.value,
                            // A chave interna de um campo já salvo não muda, para não perder os
                            // dados dos objetos antigos; campos novos ganham a chave a partir do rótulo.
                            chave: categoria?.campos_extras.some((o) => o.chave === x.chave)
                              ? x.chave
                              : chaveDoRotulo(e.target.value),
                          }
                        : x,
                    ),
                  )
                }
              />
              <Input
                aria-label={`Tamanho máximo do campo ${i + 1}`}
                type="number"
                min={1}
                max={200}
                value={c.max}
                onChange={(e) =>
                  setCampos(
                    campos.map((x, j) =>
                      j === i ? { ...x, max: Math.min(200, Math.max(1, Number(e.target.value) || 1)) } : x,
                    ),
                  )
                }
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Remover campo ${i + 1}`}
                onClick={() => setCampos(campos.filter((_, j) => j !== i))}
              >
                <Trash2 />
              </Button>
            </div>
          ))}
          {campos.length < 6 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => setCampos([...campos, { chave: '', rotulo: '', max: 40 }])}
            >
              <Plus /> Adicionar campo
            </Button>
          )}
        </fieldset>
        {erro && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {erro}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button onClick={confirmar} disabled={salvar.isPending}>
            {salvar.isPending ? 'Salvando…' : 'Salvar'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Janela para criar ou editar um local da escola (sem `local` = criar). */
function DialogoLocal({ local }: { local?: Local }) {
  const [aberto, setAberto] = useState(false)
  const [nome, setNome] = useState(local?.nome ?? '')
  const [descricao, setDescricao] = useState(local?.descricao ?? '')
  const salvar = useAcaoAdmin(
    async () => {
      const dados = { nome: nome.trim(), descricao: descricao.trim() || null }
      const supabase = obterSupabase()
      const { error } = local
        ? await supabase.from('locais').update(dados).eq('id', local.id)
        : await supabase.from('locais').insert(dados)
      if (error) throw error
    },
    local ? 'Local atualizado.' : 'Local criado.',
  )
  return (
    <Dialog open={aberto} onOpenChange={setAberto}>
      <DialogTrigger asChild>
        {local ? (
          <Button size="sm" variant="ghost" aria-label={`Editar ${local.nome}`}>
            <Pencil />
          </Button>
        ) : (
          <Button size="sm">
            <Plus /> Novo local
          </Button>
        )}
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>{local ? 'Editar local' : 'Novo local'}</DialogTitle>
        <DialogDescription>Locais aparecem nos formulários e filtros de busca.</DialogDescription>
        <Campo id="local-nome" rotulo="Nome" obrigatorio>
          {(p) => <Input {...p} maxLength={80} value={nome} onChange={(e) => setNome(e.target.value)} />}
        </Campo>
        <Campo id="local-descricao" rotulo="Descrição (opcional)">
          {(p) => <Input {...p} maxLength={200} value={descricao} onChange={(e) => setDescricao(e.target.value)} />}
        </Campo>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => setAberto(false)}>
            Cancelar
          </Button>
          <Button
            disabled={salvar.isPending || nome.trim().length < 2}
            onClick={async () => {
              try {
                await salvar.executar(undefined)
                setAberto(false)
              } catch {
                /* o erro já aparece num aviso (toast) */
              }
            }}
          >
            Salvar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/** Lê todas as categorias ou todos os locais, inclusive os desativados (só a administração vê esses). */
function useTabela<T>(tabela: 'categorias' | 'locais') {
  return useQuery({
    queryKey: ['admin', tabela],
    queryFn: async () => {
      const consulta = obterSupabase().from(tabela).select('*')
      const { data, error } = await (tabela === 'categorias'
        ? consulta.order('ordem').order('nome')
        : consulta.order('nome'))
      if (error) throw error
      return data as T[]
    },
  })
}

/** Listas de categorias e locais, com botões de editar e de ativar/desativar. */
function ListaCadastros() {
  const categorias = useTabela<Categoria>('categorias')
  const locais = useTabela<Local>('locais')
  const alternar = useAcaoAdmin(
    async ({ tabela, id, ativo }: { tabela: 'categorias' | 'locais'; id: number; ativo: boolean }) => {
      const supabase = obterSupabase()
      const { error } =
        tabela === 'categorias'
          ? await supabase.from('categorias').update({ ativa: ativo }).eq('id', id)
          : await supabase.from('locais').update({ ativo }).eq('id', id)
      if (error) throw error
    },
    'Atualizado.',
  )
  return (
    <div className="grid gap-6 xl:grid-cols-2">
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Categorias</CardTitle>
            <CardDescription>
              Desative em vez de excluir: registros antigos continuam usando a categoria.
            </CardDescription>
          </div>
          <DialogoCategoria />
        </CardHeader>
        <CardContent>
          {categorias.isPending ? (
            <Carregando />
          ) : (
            <ul className="divide-y">
              {categorias.data?.map((c) => (
                <li key={c.id} className="flex items-center gap-3 py-2">
                  <IconeCategoria nome={c.icone} className="size-4 text-marca" />
                  <span className="flex-1 text-sm">
                    {c.nome}{' '}
                    {c.campos_extras.length > 0 && (
                      <span className="text-muted-foreground">· {c.campos_extras.length} campo(s)</span>
                    )}
                  </span>
                  {!c.ativa && <Badge variant="outline">Inativa</Badge>}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => alternar.mutate({ tabela: 'categorias', id: c.id, ativo: !c.ativa })}
                  >
                    {c.ativa ? 'Desativar' : 'Ativar'}
                  </Button>
                  <DialogoCategoria categoria={c} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader className="flex-row items-center justify-between">
          <div>
            <CardTitle>Locais</CardTitle>
            <CardDescription>Lugares da escola usados nos registros.</CardDescription>
          </div>
          <DialogoLocal />
        </CardHeader>
        <CardContent>
          {locais.isPending ? (
            <Carregando />
          ) : (
            <ul className="divide-y">
              {locais.data?.map((l) => (
                <li key={l.id} className="flex items-center gap-3 py-2">
                  <span className="flex-1 text-sm">
                    {l.nome}
                    {l.descricao && <span className="text-muted-foreground"> · {l.descricao}</span>}
                  </span>
                  {!l.ativo && <Badge variant="outline">Inativo</Badge>}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => alternar.mutate({ tabela: 'locais', id: l.id, ativo: !l.ativo })}
                  >
                    {l.ativo ? 'Desativar' : 'Ativar'}
                  </Button>
                  <DialogoLocal local={l} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

export function PaginaAdminConfiguracoes() {
  useTituloPagina('Configurações')
  return (
    <div className="space-y-6">
      <CabecalhoPagina
        titulo="Configurações"
        descricao="Regras de funcionamento da plataforma. Todas as alterações ficam na auditoria."
      />
      <FormularioConfiguracoes />
      <ListaCadastros />
    </div>
  )
}
