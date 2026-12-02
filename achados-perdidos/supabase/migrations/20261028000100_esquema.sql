-- =============================================================================
-- Achados e Perdidos Digital — 0100: esquema base
-- Tipos, tabelas, restrições e índices. Regras de acesso ficam em 0300_rls.sql.
-- =============================================================================

create extension if not exists pgcrypto with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- unaccent() é STABLE; esta versão com dicionário explícito pode ser IMMUTABLE e
-- portanto usada em colunas geradas e índices.
create or replace function public.f_unaccent(texto text)
returns text
language sql
immutable
parallel safe
strict
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, texto)
$$;

-- -----------------------------------------------------------------------------
-- Tipos enumerados (estados documentados em docs/01-planejamento.md, seção 4.3)
-- -----------------------------------------------------------------------------
create type public.papel_usuario as enum ('usuario', 'admin');
create type public.situacao_conta as enum ('pendente', 'ativo', 'desativado');
create type public.vinculo_escolar as enum ('aluno', 'funcionario');
create type public.tipo_item as enum ('perdido', 'encontrado');
create type public.status_item as enum (
  'em_moderacao', 'publicado', 'rejeitado', 'em_devolucao',
  'devolvido', 'resolvido', 'arquivado', 'removido'
);
create type public.status_solicitacao as enum (
  'pendente', 'em_analise', 'aguardando_informacoes',
  'aprovada', 'rejeitada', 'cancelada'
);
create type public.motivo_denuncia as enum (
  'anuncio_falso', 'duplicado', 'imagem_inadequada',
  'informacao_incorreta', 'apropriacao_suspeita', 'outro'
);
create type public.status_denuncia as enum ('aberta', 'em_analise', 'procedente', 'improcedente');
create type public.tipo_notificacao as enum (
  'solicitacao_recebida', 'solicitacao_atualizada', 'solicitacao_aprovada',
  'solicitacao_rejeitada', 'informacoes_solicitadas', 'item_atualizado',
  'devolucao_confirmada', 'correspondencia', 'denuncia_recebida', 'aviso_admin'
);

-- Cores aceitas (mesma lista em src/lib/constantes.ts; um teste verifica a sincronia).
create or replace function public.cores_validas()
returns text[]
language sql
immutable
set search_path = ''
as $$
  select array[
    'preto', 'branco', 'cinza', 'prata', 'azul', 'vermelho', 'verde', 'amarelo',
    'laranja', 'rosa', 'roxo', 'marrom', 'bege', 'dourado', 'transparente',
    'multicolorido', 'outra'
  ]::text[]
$$;

-- -----------------------------------------------------------------------------
-- Configurações (linha única)
-- -----------------------------------------------------------------------------
create table public.configuracoes (
  id smallint primary key default 1 check (id = 1),
  nome_instituicao text not null default 'Escola' check (char_length(nome_instituicao) between 2 and 120),
  dominios_permitidos text[] not null default '{}',
  exige_aprovacao_cadastro boolean not null default false,
  moderar_perdidos boolean not null default false,
  permitir_registro_encontrado boolean not null default true,
  local_retirada text not null default 'Secretaria' check (char_length(local_retirada) between 2 and 200),
  instrucoes_retirada text not null default 'Compareça ao local de retirada com um documento de identificação. A entrega só ocorre após conferência presencial.'
    check (char_length(instrucoes_retirada) <= 1000),
  dias_retencao integer not null default 90 check (dias_retencao between 7 and 730),
  limite_itens_dia integer not null default 10 check (limite_itens_dia between 1 and 100),
  limite_solicitacoes_ativas integer not null default 5 check (limite_solicitacoes_ativas between 1 and 50),
  atualizado_em timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Perfis (1:1 com auth.users; senha fica somente no Supabase Auth)
-- -----------------------------------------------------------------------------
create table public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null check (char_length(btrim(nome)) between 2 and 100),
  email text check (email is null or char_length(email) <= 254),
  vinculo public.vinculo_escolar not null default 'aluno',
  turma text check (turma is null or char_length(turma) <= 40),
  papel public.papel_usuario not null default 'usuario',
  situacao public.situacao_conta not null default 'pendente',
  anonimizado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index perfis_papel_idx on public.perfis (papel) where papel = 'admin';
create index perfis_situacao_idx on public.perfis (situacao);

-- -----------------------------------------------------------------------------
-- Domínios de referência
-- -----------------------------------------------------------------------------
create table public.categorias (
  id smallint generated always as identity primary key,
  nome text not null unique check (char_length(btrim(nome)) between 2 and 60),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  icone text not null default 'package' check (char_length(icone) <= 40),
  -- Lista de campos específicos: [{"chave":"modelo","rotulo":"Modelo","max":60}]
  campos_extras jsonb not null default '[]'::jsonb check (jsonb_typeof(campos_extras) = 'array'),
  ordem smallint not null default 0,
  ativa boolean not null default true,
  criado_em timestamptz not null default now()
);

create table public.locais (
  id smallint generated always as identity primary key,
  nome text not null unique check (char_length(btrim(nome)) between 2 and 80),
  descricao text check (descricao is null or char_length(descricao) <= 200),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

-- -----------------------------------------------------------------------------
-- Objetos
-- -----------------------------------------------------------------------------
create table public.itens (
  id uuid primary key default gen_random_uuid(),
  tipo public.tipo_item not null,
  titulo text not null check (char_length(btrim(titulo)) between 3 and 80),
  descricao_publica text not null check (char_length(btrim(descricao_publica)) between 10 and 1000),
  categoria_id smallint not null references public.categorias (id) on delete restrict,
  local_id smallint not null references public.locais (id) on delete restrict,
  local_detalhe text check (local_detalhe is null or char_length(local_detalhe) <= 120),
  data_ocorrencia date not null check (data_ocorrencia >= date '2000-01-01'),
  cor text not null check (cor = any (public.cores_validas())),
  marca text check (marca is null or char_length(btrim(marca)) between 1 and 60),
  dados_extras jsonb not null default '{}'::jsonb check (jsonb_typeof(dados_extras) = 'object'),
  status public.status_item not null default 'em_moderacao',
  motivo_status text check (motivo_status is null or char_length(motivo_status) <= 500),
  criado_por uuid not null references public.perfis (id) on delete restrict,
  criado_em timestamptz not null default now(),
  publicado_em timestamptz,
  atualizado_em timestamptz not null default now(),
  busca tsvector generated always as (
    setweight(to_tsvector('portuguese', public.f_unaccent(coalesce(titulo, ''))), 'A') ||
    setweight(to_tsvector('portuguese', public.f_unaccent(
      coalesce(descricao_publica, '') || ' ' || coalesce(marca, '') || ' ' || coalesce(local_detalhe, '')
    )), 'B')
  ) stored,
  -- A data informada não pode estar no futuro em relação ao registro.
  constraint itens_data_nao_futura check (data_ocorrencia <= (criado_em at time zone 'America/Sao_Paulo')::date)
);
create index itens_busca_idx on public.itens using gin (busca);
create index itens_titulo_trgm_idx on public.itens using gin (public.f_unaccent(lower(titulo)) extensions.gin_trgm_ops);
create index itens_listagem_idx on public.itens (status, tipo, criado_em desc);
create index itens_categoria_idx on public.itens (categoria_id);
create index itens_local_idx on public.itens (local_id);
create index itens_criado_por_idx on public.itens (criado_por, criado_em desc);

-- Características que só o autor e a administração veem (usadas para verificar a posse).
create table public.itens_detalhes_privados (
  item_id uuid primary key references public.itens (id) on delete cascade,
  caracteristicas_identificacao text check (caracteristicas_identificacao is null or char_length(caracteristicas_identificacao) <= 1000),
  informacoes_complementares text check (informacoes_complementares is null or char_length(informacoes_complementares) <= 1000)
);

create table public.item_imagens (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.itens (id) on delete cascade,
  caminho_storage text not null unique check (char_length(caminho_storage) <= 300),
  mime text not null check (mime in ('image/jpeg', 'image/png', 'image/webp')),
  tamanho_bytes integer not null check (tamanho_bytes between 1 and 5242880),
  largura integer check (largura is null or largura between 1 and 10000),
  altura integer check (altura is null or altura between 1 and 10000),
  ordem smallint not null default 0 check (ordem between 0 and 2),
  criado_em timestamptz not null default now(),
  unique (item_id, ordem)
);

-- -----------------------------------------------------------------------------
-- Solicitações de recuperação
-- -----------------------------------------------------------------------------
create table public.solicitacoes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.itens (id) on delete restrict,
  solicitante_id uuid not null references public.perfis (id) on delete restrict,
  justificativa text not null check (char_length(btrim(justificativa)) between 10 and 1000),
  caracteristicas_informadas text not null check (char_length(btrim(caracteristicas_informadas)) between 10 and 1000),
  status public.status_solicitacao not null default 'pendente',
  motivo_decisao text check (motivo_decisao is null or char_length(motivo_decisao) <= 500),
  analisado_por uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
-- Regra 7: no máximo uma solicitação ativa por pessoa e objeto.
create unique index solicitacoes_ativa_unica_idx on public.solicitacoes (item_id, solicitante_id)
  where status in ('pendente', 'em_analise', 'aguardando_informacoes', 'aprovada');
-- Apenas uma solicitação aprovada por objeto.
create unique index solicitacoes_aprovada_unica_idx on public.solicitacoes (item_id)
  where status = 'aprovada';
create index solicitacoes_solicitante_idx on public.solicitacoes (solicitante_id, criado_em desc);
create index solicitacoes_status_idx on public.solicitacoes (status, criado_em);

create table public.solicitacao_mensagens (
  id uuid primary key default gen_random_uuid(),
  solicitacao_id uuid not null references public.solicitacoes (id) on delete cascade,
  autor_id uuid references public.perfis (id) on delete set null,
  do_admin boolean not null,
  mensagem text not null check (char_length(btrim(mensagem)) between 2 and 1000),
  criado_em timestamptz not null default now()
);
create index solicitacao_mensagens_idx on public.solicitacao_mensagens (solicitacao_id, criado_em);

-- -----------------------------------------------------------------------------
-- Devoluções
-- -----------------------------------------------------------------------------
create table public.devolucoes (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null unique references public.itens (id) on delete restrict,
  solicitacao_id uuid unique references public.solicitacoes (id) on delete restrict,
  recebedor_id uuid references public.perfis (id) on delete set null,
  recebedor_nome text check (recebedor_nome is null or char_length(btrim(recebedor_nome)) between 2 and 100),
  entregue_por uuid references public.perfis (id) on delete set null,
  data_devolucao date not null,
  observacoes text check (observacoes is null or char_length(observacoes) <= 500),
  confirmado_em timestamptz not null default now(),
  constraint devolucoes_recebedor_identificado check (recebedor_id is not null or recebedor_nome is not null)
);

-- -----------------------------------------------------------------------------
-- Histórico de estados (somente inserção, via trigger)
-- -----------------------------------------------------------------------------
create table public.historico_status (
  id bigint generated always as identity primary key,
  entidade text not null check (entidade in ('item', 'solicitacao')),
  entidade_id uuid not null,
  status_anterior text,
  status_novo text not null,
  ator_id uuid references public.perfis (id) on delete set null,
  motivo text check (motivo is null or char_length(motivo) <= 500),
  criado_em timestamptz not null default now()
);
create index historico_status_entidade_idx on public.historico_status (entidade, entidade_id, criado_em);

-- Transições permitidas (regra 6). Fonte única consultada pelo trigger de validação.
create table public.transicoes_status (
  entidade text not null check (entidade in ('item', 'solicitacao')),
  de text not null,
  para text not null,
  primary key (entidade, de, para)
);

-- -----------------------------------------------------------------------------
-- Notificações
-- -----------------------------------------------------------------------------
create table public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  usuario_id uuid not null references public.perfis (id) on delete cascade,
  tipo public.tipo_notificacao not null,
  titulo text not null check (char_length(titulo) between 2 and 120),
  mensagem text not null check (char_length(mensagem) between 2 and 500),
  link text check (link is null or link ~ '^/[A-Za-z0-9/_\-?=&.]*$'),
  lida_em timestamptz,
  criado_em timestamptz not null default now()
);
create index notificacoes_usuario_idx on public.notificacoes (usuario_id, criado_em desc);
create index notificacoes_nao_lidas_idx on public.notificacoes (usuario_id) where lida_em is null;

-- -----------------------------------------------------------------------------
-- Denúncias
-- -----------------------------------------------------------------------------
create table public.denuncias (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.itens (id) on delete cascade,
  denunciante_id uuid references public.perfis (id) on delete set null,
  motivo public.motivo_denuncia not null,
  detalhes text check (detalhes is null or char_length(detalhes) <= 500),
  status public.status_denuncia not null default 'aberta',
  decisao text check (decisao is null or char_length(decisao) <= 500),
  moderado_por uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  moderado_em timestamptz
);
create unique index denuncias_aberta_unica_idx on public.denuncias (item_id, denunciante_id)
  where status in ('aberta', 'em_analise');
create index denuncias_status_idx on public.denuncias (status, criado_em);

-- -----------------------------------------------------------------------------
-- Auditoria (somente inserção; nunca guarda senhas, tokens ou características ocultas)
-- -----------------------------------------------------------------------------
create table public.auditoria (
  id bigint generated always as identity primary key,
  ator_id uuid references public.perfis (id) on delete set null,
  acao text not null check (char_length(acao) between 3 and 60),
  entidade text not null check (char_length(entidade) between 2 and 40),
  entidade_id text,
  detalhes jsonb not null default '{}'::jsonb,
  criado_em timestamptz not null default now()
);
create index auditoria_criado_idx on public.auditoria (criado_em desc);
create index auditoria_entidade_idx on public.auditoria (entidade, entidade_id);
