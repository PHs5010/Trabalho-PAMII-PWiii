-- =============================================================================
-- Achados e Perdidos Digital — INSTALAÇÃO COMPLETA DO BANCO (gerado automaticamente)
--
-- Como usar: Supabase → SQL Editor → New query → cole TODO este arquivo → Run.
-- Execute UMA vez, em um projeto novo. Equivale a aplicar, em ordem, todos os
-- arquivos de supabase/migrations/. Não contém dados de demonstração.
-- =============================================================================


-- >>>>> 20261028000100_esquema.sql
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

-- >>>>> 20261028000200_funcoes_base.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0200: funções auxiliares e triggers base
-- =============================================================================

-- Exceções individuais à regra de domínio (ex.: funcionários com outro domínio).
alter table public.configuracoes
  add column emails_permitidos text[] not null default '{}';

-- -----------------------------------------------------------------------------
-- Identidade e papéis (SECURITY DEFINER para poderem ser usadas dentro do RLS
-- sem recursão; search_path vazio evita sequestro de objetos).
-- -----------------------------------------------------------------------------
create or replace function public.eh_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis
    where id = (select auth.uid()) and papel = 'admin' and situacao = 'ativo'
  )
$$;

create or replace function public.usuario_ativo()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.perfis
    where id = (select auth.uid()) and situacao = 'ativo'
  )
$$;

-- Lança erro padronizado. O prefixo "AP" + código permite ao front-end exibir
-- mensagem amigável sem expor detalhes internos.
create or replace function public.erro(codigo text, mensagem text)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  raise exception using errcode = 'P0001', message = mensagem, hint = codigo;
end;
$$;

create or replace function public.exigir_usuario_ativo()
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    perform public.erro('nao_autenticado', 'É necessário entrar na sua conta.');
  end if;
  if not public.usuario_ativo() then
    perform public.erro('conta_inativa', 'Sua conta não está ativa. Procure a administração da escola.');
  end if;
  return v_uid;
end;
$$;

create or replace function public.exigir_admin()
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
begin
  if not public.eh_admin() then
    perform public.erro('sem_permissao', 'Você não tem permissão para esta ação.');
  end if;
  return v_uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- Auditoria e notificações (uso interno; sem EXECUTE para clientes)
-- -----------------------------------------------------------------------------
create or replace function public.registrar_auditoria(
  p_acao text, p_entidade text, p_entidade_id text, p_detalhes jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.auditoria (ator_id, acao, entidade, entidade_id, detalhes)
  values ((select auth.uid()), p_acao, p_entidade, p_entidade_id, coalesce(p_detalhes, '{}'::jsonb));
$$;

create or replace function public.notificar(
  p_usuario uuid, p_tipo public.tipo_notificacao, p_titulo text, p_mensagem text, p_link text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link)
  select p_usuario, p_tipo, p_titulo, p_mensagem, p_link
  where p_usuario is not null;
$$;

create or replace function public.notificar_admins(
  p_tipo public.tipo_notificacao, p_titulo text, p_mensagem text, p_link text default null
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notificacoes (usuario_id, tipo, titulo, mensagem, link)
  select id, p_tipo, p_titulo, p_mensagem, p_link
  from public.perfis
  where papel = 'admin' and situacao = 'ativo';
$$;

-- -----------------------------------------------------------------------------
-- Novo usuário: valida domínio e cria perfil
-- -----------------------------------------------------------------------------
create or replace function public.email_permitido(p_email text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(cardinality(c.dominios_permitidos), 0) = 0
    or lower(split_part(p_email, '@', 2)) = any (
      select lower(d) from unnest(c.dominios_permitidos) as d
    )
    or lower(p_email) = any (select lower(e) from unnest(c.emails_permitidos) as e)
  from public.configuracoes c
  where c.id = 1
$$;

create or replace function public.ao_criar_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_config public.configuracoes;
  v_nome text := btrim(coalesce(new.raw_user_meta_data ->> 'nome', ''));
  v_vinculo public.vinculo_escolar;
begin
  select * into v_config from public.configuracoes where id = 1;

  if not public.email_permitido(new.email) then
    perform public.erro('dominio_nao_permitido',
      'Use seu e-mail institucional para se cadastrar.');
  end if;

  if char_length(v_nome) < 2 then
    v_nome := split_part(new.email, '@', 1);
  end if;

  v_vinculo := case new.raw_user_meta_data ->> 'vinculo'
    when 'funcionario' then 'funcionario'::public.vinculo_escolar
    else 'aluno'::public.vinculo_escolar
  end;

  -- O papel nunca vem dos metadados enviados pelo navegador: sempre 'usuario'.
  insert into public.perfis (id, nome, email, vinculo, papel, situacao)
  values (
    new.id,
    left(v_nome, 100),
    lower(new.email),
    v_vinculo,
    'usuario',
    (case when coalesce(v_config.exige_aprovacao_cadastro, false) then 'pendente' else 'ativo' end)::public.situacao_conta
  );
  return new;
end;
$$;

create trigger ao_criar_usuario
  after insert on auth.users
  for each row execute function public.ao_criar_usuario();

create or replace function public.ao_alterar_email_usuario()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.perfis set email = lower(new.email) where id = new.id;
  return new;
end;
$$;

create trigger ao_alterar_email_usuario
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.ao_alterar_email_usuario();

-- -----------------------------------------------------------------------------
-- Carimbo de atualização
-- -----------------------------------------------------------------------------
create or replace function public.tocar_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em := now();
  return new;
end;
$$;

create trigger perfis_atualizado_em before update on public.perfis
  for each row execute function public.tocar_atualizado_em();
create trigger itens_atualizado_em before update on public.itens
  for each row execute function public.tocar_atualizado_em();
create trigger solicitacoes_atualizado_em before update on public.solicitacoes
  for each row execute function public.tocar_atualizado_em();
create trigger configuracoes_atualizado_em before update on public.configuracoes
  for each row execute function public.tocar_atualizado_em();

-- -----------------------------------------------------------------------------
-- Transições de estado e histórico
-- -----------------------------------------------------------------------------
create or replace function public.validar_transicao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_entidade text := case tg_table_name when 'itens' then 'item' else 'solicitacao' end;
begin
  if new.status is distinct from old.status and not exists (
    select 1 from public.transicoes_status
    where entidade = v_entidade and de = old.status::text and para = new.status::text
  ) then
    perform public.erro('transicao_invalida',
      format('Não é possível mudar a situação de "%s" para "%s".', old.status, new.status));
  end if;
  return new;
end;
$$;

create trigger itens_validar_transicao before update of status on public.itens
  for each row execute function public.validar_transicao();
create trigger solicitacoes_validar_transicao before update of status on public.solicitacoes
  for each row execute function public.validar_transicao();

-- O motivo é passado pelas funções RPC via set_config('app.motivo', ..., true).
create or replace function public.registrar_historico()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.historico_status (entidade, entidade_id, status_anterior, status_novo, ator_id, motivo)
    values (
      case tg_table_name when 'itens' then 'item' else 'solicitacao' end,
      new.id,
      case when tg_op = 'UPDATE' then old.status::text end,
      new.status::text,
      (select auth.uid()),
      nullif(left(current_setting('app.motivo', true), 500), '')
    );
  end if;
  return null;
end;
$$;

create trigger itens_historico after insert or update of status on public.itens
  for each row execute function public.registrar_historico();
create trigger solicitacoes_historico after insert or update of status on public.solicitacoes
  for each row execute function public.registrar_historico();

-- -----------------------------------------------------------------------------
-- Limites de uso (anti-spam), verificados no banco
-- -----------------------------------------------------------------------------
create or replace function public.limitar_itens()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite integer;
begin
  select limite_itens_dia into v_limite from public.configuracoes where id = 1;
  if (select count(*) from public.itens
      where criado_por = new.criado_por and criado_em > now() - interval '24 hours') >= v_limite then
    perform public.erro('limite_excedido',
      format('Limite de %s registros em 24 horas atingido. Tente novamente mais tarde.', v_limite));
  end if;
  return new;
end;
$$;

create trigger itens_limite before insert on public.itens
  for each row execute function public.limitar_itens();

create or replace function public.limitar_solicitacoes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limite integer;
begin
  select limite_solicitacoes_ativas into v_limite from public.configuracoes where id = 1;
  if (select count(*) from public.solicitacoes
      where solicitante_id = new.solicitante_id
        and status in ('pendente', 'em_analise', 'aguardando_informacoes')) >= v_limite then
    perform public.erro('limite_excedido',
      format('Você já tem %s solicitações em andamento. Aguarde a análise antes de enviar outra.', v_limite));
  end if;
  return new;
end;
$$;

create trigger solicitacoes_limite before insert on public.solicitacoes
  for each row execute function public.limitar_solicitacoes();

-- -----------------------------------------------------------------------------
-- Auditoria de alterações em tabelas administrativas (categorias, locais, configurações)
-- -----------------------------------------------------------------------------
create or replace function public.auditar_alteracao()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_registro jsonb := to_jsonb(case when tg_op = 'DELETE' then old else new end);
begin
  perform public.registrar_auditoria(
    lower(tg_op) || '_' || tg_table_name,
    tg_table_name,
    v_registro ->> 'id',
    case when tg_op = 'UPDATE' then
      jsonb_build_object('antes', to_jsonb(old), 'depois', to_jsonb(new))
    else v_registro end
  );
  return null;
end;
$$;

create trigger categorias_auditoria after insert or update or delete on public.categorias
  for each row execute function public.auditar_alteracao();
create trigger locais_auditoria after insert or update or delete on public.locais
  for each row execute function public.auditar_alteracao();
create trigger configuracoes_auditoria after update on public.configuracoes
  for each row execute function public.auditar_alteracao();

-- >>>>> 20261028000300_rls.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0300: privilégios e Row Level Security
--
-- Modelo: negar por padrão. Os papéis da API (anon, authenticated) recebem
-- somente os privilégios listados aqui, e o RLS filtra as linhas. Alterações de
-- estado acontecem por funções RPC (SECURITY DEFINER) que validam permissão e
-- regras de negócio; o navegador não altera status diretamente.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Remover privilégios padrão concedidos pelo Supabase aos papéis da API
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from anon, authenticated;
-- O EXECUTE padrão para PUBLIC em funções é global (não por esquema): precisa ser revogado sem IN SCHEMA.
alter default privileges revoke execute on functions from public;

-- Funções usadas dentro de políticas precisam ser executáveis pelos papéis da API.
grant execute on function public.eh_admin() to anon, authenticated;
grant execute on function public.usuario_ativo() to anon, authenticated;
grant execute on function public.f_unaccent(text) to anon, authenticated;
grant execute on function public.cores_validas() to anon, authenticated;

-- -----------------------------------------------------------------------------
-- 2. Habilitar RLS em todas as tabelas
-- -----------------------------------------------------------------------------
alter table public.configuracoes enable row level security;
alter table public.perfis enable row level security;
alter table public.categorias enable row level security;
alter table public.locais enable row level security;
alter table public.itens enable row level security;
alter table public.itens_detalhes_privados enable row level security;
alter table public.item_imagens enable row level security;
alter table public.solicitacoes enable row level security;
alter table public.solicitacao_mensagens enable row level security;
alter table public.devolucoes enable row level security;
alter table public.historico_status enable row level security;
alter table public.transicoes_status enable row level security;
alter table public.notificacoes enable row level security;
alter table public.denuncias enable row level security;
alter table public.auditoria enable row level security;

-- -----------------------------------------------------------------------------
-- 3. Políticas
-- -----------------------------------------------------------------------------

-- Configurações: leitura pública das colunas não sensíveis (emails_permitidos fica de fora).
grant select (
  id, nome_instituicao, dominios_permitidos, exige_aprovacao_cadastro, moderar_perdidos,
  permitir_registro_encontrado, local_retirada, instrucoes_retirada, dias_retencao,
  limite_itens_dia, limite_solicitacoes_ativas, atualizado_em
) on public.configuracoes to anon, authenticated;
create policy configuracoes_leitura on public.configuracoes
  for select to anon, authenticated using (true);

-- Perfis: cada um vê o próprio; admin vê todos. O usuário só altera nome, vínculo e turma.
-- papel e situacao não têm privilégio de UPDATE para a API: só mudam por RPC administrativa.
grant select on public.perfis to authenticated;
grant update (nome, vinculo, turma) on public.perfis to authenticated;
create policy perfis_leitura on public.perfis
  for select to authenticated
  using (id = (select auth.uid()) or (select public.eh_admin()));
create policy perfis_atualizar_proprio on public.perfis
  for update to authenticated
  using (id = (select auth.uid()) and (select public.usuario_ativo()))
  with check (id = (select auth.uid()));

-- Categorias e locais: leitura pública dos ativos; escrita apenas por admin (sem exclusão física).
grant select on public.categorias, public.locais to anon, authenticated;
grant insert (nome, slug, icone, campos_extras, ordem, ativa),
      update (nome, slug, icone, campos_extras, ordem, ativa) on public.categorias to authenticated;
grant insert (nome, descricao, ativo), update (nome, descricao, ativo) on public.locais to authenticated;

create policy categorias_leitura on public.categorias
  for select to anon, authenticated using (ativa or (select public.eh_admin()));
create policy categorias_admin_insere on public.categorias
  for insert to authenticated with check ((select public.eh_admin()));
create policy categorias_admin_atualiza on public.categorias
  for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));

create policy locais_leitura on public.locais
  for select to anon, authenticated using (ativo or (select public.eh_admin()));
create policy locais_admin_insere on public.locais
  for insert to authenticated with check ((select public.eh_admin()));
create policy locais_admin_atualiza on public.locais
  for update to authenticated using ((select public.eh_admin())) with check ((select public.eh_admin()));

-- Itens: leitura direta da tabela só pelo autor e admin (a listagem pública usa
-- funções que não expõem o autor). Escrita somente via RPC.
grant select on public.itens to authenticated;
create policy itens_leitura_autor_admin on public.itens
  for select to authenticated
  using (criado_por = (select auth.uid()) or (select public.eh_admin()));

grant select on public.itens_detalhes_privados to authenticated;
create policy itens_detalhes_leitura on public.itens_detalhes_privados
  for select to authenticated
  using (
    (select public.eh_admin())
    or exists (select 1 from public.itens i where i.id = item_id and i.criado_por = (select auth.uid()))
  );

-- Imagens: a leitura é liberada aqui e filtrada pela política criada em 0400_storage.sql
-- (depende da função pode_ver_imagem, definida lá).
grant select on public.item_imagens to anon, authenticated;

-- Solicitações: o solicitante vê as próprias; admin vê todas.
grant select on public.solicitacoes to authenticated;
create policy solicitacoes_leitura on public.solicitacoes
  for select to authenticated
  using (solicitante_id = (select auth.uid()) or (select public.eh_admin()));

grant select on public.solicitacao_mensagens to authenticated;
create policy solicitacao_mensagens_leitura on public.solicitacao_mensagens
  for select to authenticated
  using (
    (select public.eh_admin())
    or exists (
      select 1 from public.solicitacoes s
      where s.id = solicitacao_id and s.solicitante_id = (select auth.uid())
    )
  );

-- Devoluções: admin; o recebedor vê o próprio registro.
grant select on public.devolucoes to authenticated;
create policy devolucoes_leitura on public.devolucoes
  for select to authenticated
  using (recebedor_id = (select auth.uid()) or (select public.eh_admin()));

-- Histórico: admin; o usuário vê o histórico dos próprios objetos e solicitações.
grant select on public.historico_status to authenticated;
create policy historico_status_leitura on public.historico_status
  for select to authenticated
  using (
    (select public.eh_admin())
    or (entidade = 'item' and exists (
      select 1 from public.itens i where i.id = entidade_id and i.criado_por = (select auth.uid())))
    or (entidade = 'solicitacao' and exists (
      select 1 from public.solicitacoes s where s.id = entidade_id and s.solicitante_id = (select auth.uid())))
  );

-- Regras de transição: informação pública, somente leitura.
grant select on public.transicoes_status to anon, authenticated;
create policy transicoes_status_leitura on public.transicoes_status
  for select to anon, authenticated using (true);

-- Notificações: cada um vê e marca como lidas apenas as próprias.
grant select on public.notificacoes to authenticated;
grant update (lida_em) on public.notificacoes to authenticated;
create policy notificacoes_leitura on public.notificacoes
  for select to authenticated using (usuario_id = (select auth.uid()));
create policy notificacoes_marcar_lida on public.notificacoes
  for update to authenticated
  using (usuario_id = (select auth.uid()))
  with check (usuario_id = (select auth.uid()));

-- Denúncias: o denunciante vê as próprias; admin vê todas. Criação via RPC.
grant select on public.denuncias to authenticated;
create policy denuncias_leitura on public.denuncias
  for select to authenticated
  using (denunciante_id = (select auth.uid()) or (select public.eh_admin()));

-- Auditoria: somente admin, somente leitura.
grant select on public.auditoria to authenticated;
create policy auditoria_leitura_admin on public.auditoria
  for select to authenticated using ((select public.eh_admin()));

-- >>>>> 20261028000400_storage.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0400: armazenamento de imagens
--
-- Bucket privado. Caminho obrigatório: itens/{item_id}/{arquivo}
-- Tamanho e tipo também são limitados pelo próprio bucket (aplicado pelo Storage).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('item-imagens', 'item-imagens', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Extrai o id do objeto do caminho, devolvendo null se o formato for inválido.
create or replace function public.item_do_caminho(p_caminho text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_caminho, '/', 1) = 'itens'
     and split_part(p_caminho, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and split_part(p_caminho, '/', 3) ~ '^[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp)$'
     and split_part(p_caminho, '/', 4) = ''
    then split_part(p_caminho, '/', 2)::uuid
  end
$$;

-- O autor pode enviar até 3 imagens enquanto o objeto ainda não foi encerrado.
create or replace function public.pode_enviar_imagem(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_item is not null
    and public.usuario_ativo()
    and exists (
      select 1 from public.itens i
      where i.id = p_item
        and i.criado_por = (select auth.uid())
        and i.status in ('em_moderacao', 'rejeitado', 'publicado')
    )
    and (
      select count(*) from storage.objects o
      where o.bucket_id = 'item-imagens' and o.name like 'itens/' || p_item::text || '/%'
    ) < 3
$$;

create or replace function public.pode_ver_imagem(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_item is not null and exists (
    select 1 from public.itens i
    where i.id = p_item
      and (
        i.status in ('publicado', 'em_devolucao')
        or i.criado_por = (select auth.uid())
        or public.eh_admin()
      )
  )
$$;

create or replace function public.pode_remover_imagem(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_item is not null and (
    public.eh_admin()
    or (public.usuario_ativo() and exists (
      select 1 from public.itens i
      where i.id = p_item
        and i.criado_por = (select auth.uid())
        and i.status in ('em_moderacao', 'rejeitado', 'publicado')
    ))
  )
$$;

-- Usa função SECURITY DEFINER porque a tabela itens tem RLS próprio (só autor/admin).
create policy item_imagens_leitura on public.item_imagens
  for select to anon, authenticated
  using (public.pode_ver_imagem(item_id));

grant execute on function public.item_do_caminho(text) to anon, authenticated;
grant execute on function public.pode_enviar_imagem(uuid) to authenticated;
grant execute on function public.pode_ver_imagem(uuid) to anon, authenticated;
grant execute on function public.pode_remover_imagem(uuid) to authenticated;

create policy item_imagens_enviar on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'item-imagens'
    and public.pode_enviar_imagem(public.item_do_caminho(name))
  );

create policy item_imagens_ver on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'item-imagens'
    and public.pode_ver_imagem(public.item_do_caminho(name))
  );

create policy item_imagens_remover on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'item-imagens'
    and public.pode_remover_imagem(public.item_do_caminho(name))
  );
-- Não há política de UPDATE: arquivos não podem ser sobrescritos.

-- >>>>> 20261028000500_dados_iniciais.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0500: dados de referência
--
-- São configurações iniciais editáveis pela administração (não são dados de
-- demonstração). Dados fictícios ficam apenas em supabase/seed.sql.
-- =============================================================================

insert into public.configuracoes (id, dominios_permitidos)
values (1, array['aluno.cps.sp.gov.br'])
on conflict (id) do nothing;

-- Transições permitidas (docs/01-planejamento.md, seção 4.3).
-- Quem pode executar cada transição é verificado nas funções RPC.
insert into public.transicoes_status (entidade, de, para) values
  -- objetos
  ('item', 'em_moderacao', 'publicado'),
  ('item', 'em_moderacao', 'rejeitado'),
  ('item', 'em_moderacao', 'removido'),
  ('item', 'rejeitado',    'em_moderacao'),
  ('item', 'rejeitado',    'removido'),
  ('item', 'publicado',    'em_devolucao'),
  ('item', 'publicado',    'devolvido'),
  ('item', 'publicado',    'resolvido'),
  ('item', 'publicado',    'arquivado'),
  ('item', 'publicado',    'removido'),
  ('item', 'publicado',    'em_moderacao'),
  ('item', 'em_devolucao', 'publicado'),
  ('item', 'em_devolucao', 'devolvido'),
  ('item', 'arquivado',    'publicado'),
  ('item', 'arquivado',    'removido'),
  -- solicitações
  ('solicitacao', 'pendente',               'em_analise'),
  ('solicitacao', 'pendente',               'aguardando_informacoes'),
  ('solicitacao', 'pendente',               'aprovada'),
  ('solicitacao', 'pendente',               'rejeitada'),
  ('solicitacao', 'pendente',               'cancelada'),
  ('solicitacao', 'em_analise',             'aguardando_informacoes'),
  ('solicitacao', 'em_analise',             'aprovada'),
  ('solicitacao', 'em_analise',             'rejeitada'),
  ('solicitacao', 'aguardando_informacoes', 'em_analise'),
  ('solicitacao', 'aguardando_informacoes', 'rejeitada'),
  ('solicitacao', 'aguardando_informacoes', 'cancelada'),
  ('solicitacao', 'aprovada',               'rejeitada');

insert into public.categorias (nome, slug, icone, ordem, campos_extras) values
  ('Roupas e agasalhos', 'roupas', 'shirt', 1,
    '[{"chave":"tamanho","rotulo":"Tamanho","max":20},{"chave":"tecido","rotulo":"Tecido ou material","max":40}]'),
  ('Garrafas e copos', 'garrafas', 'cup-soda', 2,
    '[{"chave":"capacidade","rotulo":"Capacidade aproximada","max":20}]'),
  ('Estojos e material escolar', 'material-escolar', 'pencil-ruler', 3, '[]'),
  ('Cadernos e livros', 'cadernos-livros', 'book-open', 4,
    '[{"chave":"disciplina","rotulo":"Disciplina ou título","max":60}]'),
  ('Eletrônicos', 'eletronicos', 'headphones', 5,
    '[{"chave":"modelo","rotulo":"Modelo","max":60}]'),
  ('Chaves', 'chaves', 'key-round', 6,
    '[{"chave":"quantidade","rotulo":"Quantidade de chaves","max":10},{"chave":"chaveiro","rotulo":"Chaveiro","max":60}]'),
  ('Documentos e cartões', 'documentos', 'id-card', 7, '[]'),
  ('Bolsas e mochilas', 'bolsas-mochilas', 'backpack', 8, '[]'),
  ('Acessórios', 'acessorios', 'glasses', 9, '[]'),
  ('Outros', 'outros', 'package', 99, '[]');

insert into public.locais (nome) values
  ('Sala de aula'), ('Pátio'), ('Cantina'), ('Biblioteca'), ('Quadra'),
  ('Laboratório'), ('Banheiros'), ('Corredores'), ('Secretaria'),
  ('Entrada / portaria'), ('Estacionamento'), ('Outro local');

-- >>>>> 20261028000600_rpc_itens.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0600: funções RPC de objetos
--
-- Cadastro, edição, imagens, busca pública e detalhes. Toda escrita passa por
-- estas funções, que validam permissão e regras no servidor.
-- Regra 12: em objetos ENCONTRADOS, marca e campos específicos não são públicos
-- (servem para conferir a posse).
-- =============================================================================

-- Status em que o objeto aparece ao público.
create or replace function public.status_publicos()
returns public.status_item[]
language sql
immutable
set search_path = ''
as $$
  select array['publicado', 'em_devolucao']::public.status_item[]
$$;

create or replace function public.limpar_texto(p_texto text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(regexp_replace(p_texto, '\s+', ' ', 'g')), '')
$$;

-- Valida os campos específicos da categoria e devolve somente os preenchidos.
create or replace function public.validar_dados_extras(p_categoria_id smallint, p_dados jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_campos jsonb;
  v_resultado jsonb := '{}'::jsonb;
  v_chave text;
  v_valor jsonb;
  v_campo jsonb;
  v_texto text;
begin
  select campos_extras into v_campos from public.categorias where id = p_categoria_id;
  if p_dados is null or p_dados = 'null'::jsonb then
    return v_resultado;
  end if;
  if jsonb_typeof(p_dados) <> 'object' then
    perform public.erro('dados_invalidos', 'Campos específicos em formato inválido.');
  end if;

  for v_chave, v_valor in select * from jsonb_each(p_dados) loop
    select c into v_campo from jsonb_array_elements(v_campos) c where c ->> 'chave' = v_chave;
    if v_campo is null then
      perform public.erro('dados_invalidos', format('O campo "%s" não pertence a esta categoria.', v_chave));
    end if;
    if jsonb_typeof(v_valor) not in ('string', 'null') then
      perform public.erro('dados_invalidos', format('Valor inválido para "%s".', v_campo ->> 'rotulo'));
    end if;
    v_texto := public.limpar_texto(v_valor #>> '{}');
    if v_texto is not null then
      if char_length(v_texto) > (v_campo ->> 'max')::int then
        perform public.erro('dados_invalidos',
          format('"%s" deve ter no máximo %s caracteres.', v_campo ->> 'rotulo', v_campo ->> 'max'));
      end if;
      v_resultado := v_resultado || jsonb_build_object(v_chave, v_texto);
    end if;
  end loop;
  return v_resultado;
end;
$$;

-- Validações comuns a criação e edição.
create or replace function public.validar_campos_item(
  p_categoria_id smallint, p_local_id smallint, p_data_ocorrencia date
)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if not exists (select 1 from public.categorias where id = p_categoria_id and ativa) then
    perform public.erro('dados_invalidos', 'Selecione uma categoria válida.');
  end if;
  if not exists (select 1 from public.locais where id = p_local_id and ativo) then
    perform public.erro('dados_invalidos', 'Selecione um local válido.');
  end if;
  if p_data_ocorrencia is null or p_data_ocorrencia > v_hoje then
    perform public.erro('dados_invalidos', 'A data não pode estar no futuro.');
  end if;
  if p_data_ocorrencia < v_hoje - 365 then
    perform public.erro('dados_invalidos', 'A data deve estar dentro dos últimos 12 meses.');
  end if;
end;
$$;

create or replace function public.existe_solicitacao_ativa(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.solicitacoes
    where item_id = p_item and status in ('pendente', 'em_analise', 'aguardando_informacoes', 'aprovada')
  )
$$;

-- -----------------------------------------------------------------------------
-- Criar objeto. p_id é gerado no navegador e funciona como chave de idempotência:
-- reenviar o mesmo formulário não cria registro duplicado.
-- -----------------------------------------------------------------------------
create or replace function public.criar_item(
  p_id uuid,
  p_tipo public.tipo_item,
  p_titulo text,
  p_descricao text,
  p_categoria_id smallint,
  p_local_id smallint,
  p_data_ocorrencia date,
  p_cor text,
  p_consentimento boolean,
  p_local_detalhe text default null,
  p_marca text default null,
  p_dados_extras jsonb default '{}'::jsonb,
  p_caracteristicas text default null,
  p_informacoes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_admin boolean := public.eh_admin();
  v_config public.configuracoes;
  v_status public.status_item;
  v_autor uuid;
begin
  if p_id is null then
    perform public.erro('dados_invalidos', 'Identificador do registro ausente.');
  end if;

  select criado_por into v_autor from public.itens where id = p_id;
  if found then
    if v_autor = v_uid then
      return p_id; -- reenvio do mesmo formulário
    end if;
    perform public.erro('conflito', 'Não foi possível salvar o registro. Recarregue a página e tente novamente.');
  end if;

  if p_consentimento is not true then
    perform public.erro('consentimento', 'Confirme que as informações são verdadeiras e que não contêm dados pessoais.');
  end if;

  select * into v_config from public.configuracoes where id = 1;
  if p_tipo = 'encontrado' and not v_admin and not v_config.permitir_registro_encontrado then
    perform public.erro('sem_permissao',
      format('Objetos encontrados devem ser entregues em: %s. A equipe fará o registro.', v_config.local_retirada));
  end if;

  perform public.validar_campos_item(p_categoria_id, p_local_id, p_data_ocorrencia);

  v_status := case
    when v_admin then 'publicado'
    when p_tipo = 'encontrado' or v_config.moderar_perdidos then 'em_moderacao'
    else 'publicado'
  end;

  insert into public.itens (
    id, tipo, titulo, descricao_publica, categoria_id, local_id, local_detalhe, data_ocorrencia,
    cor, marca, dados_extras, status, criado_por, publicado_em
  ) values (
    p_id, p_tipo, public.limpar_texto(p_titulo), btrim(p_descricao), p_categoria_id, p_local_id,
    public.limpar_texto(p_local_detalhe), p_data_ocorrencia, p_cor, public.limpar_texto(p_marca),
    public.validar_dados_extras(p_categoria_id, p_dados_extras), v_status, v_uid,
    case when v_status = 'publicado' then now() end
  );

  insert into public.itens_detalhes_privados (item_id, caracteristicas_identificacao, informacoes_complementares)
  values (p_id, nullif(btrim(p_caracteristicas), ''), nullif(btrim(p_informacoes), ''));

  if v_status = 'em_moderacao' then
    perform public.notificar_admins('item_atualizado', 'Novo objeto aguardando moderação',
      format('"%s" foi registrado e aguarda análise.', public.limpar_texto(p_titulo)), '/admin/moderacao');
  end if;
  return p_id;
exception
  when unique_violation then
    -- Dois envios simultâneos do mesmo formulário: o segundo devolve o registro já criado.
    if exists (select 1 from public.itens where id = p_id and criado_por = v_uid) then
      return p_id;
    end if;
    raise;
end;
$$;

-- -----------------------------------------------------------------------------
-- Editar objeto
-- Autor: enquanto em moderação, rejeitado ou publicado, sem solicitações em andamento.
--        Objeto encontrado (ou perdido, se moderado) volta para moderação após edição.
-- Admin: qualquer objeto ainda não encerrado; a edição é auditada.
-- -----------------------------------------------------------------------------
create or replace function public.atualizar_item(
  p_id uuid,
  p_titulo text,
  p_descricao text,
  p_categoria_id smallint,
  p_local_id smallint,
  p_data_ocorrencia date,
  p_cor text,
  p_local_detalhe text default null,
  p_marca text default null,
  p_dados_extras jsonb default '{}'::jsonb,
  p_caracteristicas text default null,
  p_informacoes text default null
)
returns public.status_item
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_admin boolean := public.eh_admin();
  v_item public.itens;
  v_config public.configuracoes;
  v_novo_status public.status_item;
begin
  select * into v_item from public.itens where id = p_id for update;
  if not found or (v_item.criado_por <> v_uid and not v_admin) then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;

  if v_admin then
    if v_item.status in ('devolvido', 'removido') then
      perform public.erro('estado_invalido', 'Este registro já foi encerrado e não pode ser editado.');
    end if;
    v_novo_status := v_item.status;
  else
    if v_item.status not in ('em_moderacao', 'rejeitado', 'publicado') then
      perform public.erro('estado_invalido', 'Este registro não pode mais ser editado.');
    end if;
    if public.existe_solicitacao_ativa(p_id) then
      perform public.erro('estado_invalido',
        'Há pedidos de recuperação em andamento para este objeto. Procure a administração para alterá-lo.');
    end if;
    select * into v_config from public.configuracoes where id = 1;
    v_novo_status := case
      when v_item.status = 'rejeitado' then 'em_moderacao'
      when v_item.status = 'publicado' and (v_item.tipo = 'encontrado' or v_config.moderar_perdidos) then 'em_moderacao'
      else v_item.status
    end;
  end if;

  perform public.validar_campos_item(p_categoria_id, p_local_id, p_data_ocorrencia);
  if p_data_ocorrencia > (v_item.criado_em at time zone 'America/Sao_Paulo')::date then
    perform public.erro('dados_invalidos', 'A data não pode ser posterior à data do registro.');
  end if;

  if v_novo_status is distinct from v_item.status then
    perform set_config('app.motivo', 'Editado pelo autor; aguardando nova moderação', true);
  end if;

  update public.itens set
    titulo = public.limpar_texto(p_titulo),
    descricao_publica = btrim(p_descricao),
    categoria_id = p_categoria_id,
    local_id = p_local_id,
    local_detalhe = public.limpar_texto(p_local_detalhe),
    data_ocorrencia = p_data_ocorrencia,
    cor = p_cor,
    marca = public.limpar_texto(p_marca),
    dados_extras = public.validar_dados_extras(p_categoria_id, p_dados_extras),
    status = v_novo_status,
    motivo_status = case when v_novo_status = v_item.status then motivo_status end
  where id = p_id;

  insert into public.itens_detalhes_privados (item_id, caracteristicas_identificacao, informacoes_complementares)
  values (p_id, nullif(btrim(p_caracteristicas), ''), nullif(btrim(p_informacoes), ''))
  on conflict (item_id) do update set
    caracteristicas_identificacao = excluded.caracteristicas_identificacao,
    informacoes_complementares = excluded.informacoes_complementares;

  if v_admin and v_item.criado_por <> v_uid then
    perform public.registrar_auditoria('editar_item', 'itens', p_id::text, jsonb_build_object('titulo', v_item.titulo));
    perform public.notificar(v_item.criado_por, 'item_atualizado', 'Seu registro foi ajustado',
      format('A administração editou as informações de "%s".', v_item.titulo), '/meus-objetos');
  elsif v_novo_status = 'em_moderacao' and v_item.status <> 'em_moderacao' then
    perform public.notificar_admins('item_atualizado', 'Objeto editado aguardando moderação',
      format('"%s" foi alterado pelo autor e aguarda nova análise.', public.limpar_texto(p_titulo)), '/admin/moderacao');
  end if;
  return v_novo_status;
end;
$$;

-- O autor marca o próprio objeto PERDIDO como recuperado.
create or replace function public.marcar_item_recuperado(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_item public.itens;
begin
  select * into v_item from public.itens where id = p_id and criado_por = v_uid for update;
  if not found then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if v_item.tipo <> 'perdido' or v_item.status <> 'publicado' then
    perform public.erro('estado_invalido', 'Só é possível marcar como recuperado um objeto perdido que está publicado.');
  end if;
  perform set_config('app.motivo', 'Autor informou que recuperou o objeto', true);
  update public.itens set status = 'resolvido' where id = p_id;
end;
$$;

-- O autor exclui o próprio registro (exclusão lógica: o histórico é preservado).
create or replace function public.remover_meu_item(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_item public.itens;
begin
  select * into v_item from public.itens where id = p_id and criado_por = v_uid for update;
  if not found then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if v_item.status not in ('em_moderacao', 'rejeitado', 'publicado') then
    perform public.erro('estado_invalido', 'Este registro não pode mais ser excluído.');
  end if;
  if public.existe_solicitacao_ativa(p_id) then
    perform public.erro('estado_invalido',
      'Há pedidos de recuperação em andamento para este objeto. Procure a administração.');
  end if;
  perform set_config('app.motivo', 'Excluído pelo autor', true);
  update public.itens set status = 'removido' where id = p_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Imagens: o arquivo é enviado ao Storage pelo navegador (políticas da 0400) e
-- depois registrado aqui, que confere caminho, dono, existência e limites.
-- -----------------------------------------------------------------------------
create or replace function public.registrar_imagem(
  p_item uuid, p_caminho text, p_mime text, p_tamanho integer,
  p_largura integer default null, p_altura integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_item public.itens;
  v_objeto storage.objects;
  v_ordem smallint;
  v_id uuid;
begin
  select * into v_item from public.itens where id = p_item for update;
  if not found or v_item.criado_por <> v_uid or v_item.status not in ('em_moderacao', 'rejeitado', 'publicado') then
    perform public.erro('sem_permissao', 'Não é possível adicionar imagens a este objeto.');
  end if;
  if public.item_do_caminho(p_caminho) is distinct from p_item then
    perform public.erro('dados_invalidos', 'Caminho de imagem inválido.');
  end if;

  select * into v_objeto from storage.objects where bucket_id = 'item-imagens' and name = p_caminho;
  if not found then
    perform public.erro('dados_invalidos', 'O arquivo da imagem não foi encontrado. Envie novamente.');
  end if;
  -- No Supabase, o Storage grava tamanho e tipo reais em metadata.
  if v_objeto.metadata is not null and (
    (v_objeto.metadata ->> 'size')::bigint > 5242880
    or (v_objeto.metadata ->> 'mimetype') is distinct from p_mime
  ) then
    perform public.erro('dados_invalidos', 'Arquivo de imagem inválido.');
  end if;

  select min(o) into v_ordem
  from generate_series(0, 2) o
  where o not in (select ordem from public.item_imagens where item_id = p_item);
  if v_ordem is null then
    perform public.erro('limite_excedido', 'Cada objeto pode ter no máximo 3 imagens.');
  end if;

  insert into public.item_imagens (item_id, caminho_storage, mime, tamanho_bytes, largura, altura, ordem)
  values (p_item, p_caminho, p_mime, p_tamanho, p_largura, p_altura, v_ordem)
  returning id into v_id;

  -- Nova imagem em objeto encontrado já publicado passa por moderação novamente.
  if v_item.status = 'publicado' and v_item.tipo = 'encontrado' and not public.eh_admin() then
    perform set_config('app.motivo', 'Nova imagem enviada pelo autor', true);
    update public.itens set status = 'em_moderacao' where id = p_item;
  end if;
  return v_id;
end;
$$;

-- Remove o registro da imagem e devolve o caminho para o navegador apagar o arquivo.
create or replace function public.remover_imagem(p_imagem uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_imagem public.item_imagens;
begin
  perform public.exigir_usuario_ativo();
  select * into v_imagem from public.item_imagens where id = p_imagem;
  if not found or not public.pode_remover_imagem(v_imagem.item_id) then
    perform public.erro('sem_permissao', 'Não é possível remover esta imagem.');
  end if;
  delete from public.item_imagens where id = p_imagem;
  if public.eh_admin() then
    perform public.registrar_auditoria('remover_imagem', 'itens', v_imagem.item_id::text,
      jsonb_build_object('caminho', v_imagem.caminho_storage));
  end if;
  return v_imagem.caminho_storage;
end;
$$;

-- -----------------------------------------------------------------------------
-- Busca pública: somente colunas seguras de objetos visíveis ao público.
-- -----------------------------------------------------------------------------
create or replace function public.buscar_itens(
  p_texto text default null,
  p_tipo public.tipo_item default null,
  p_categoria_id smallint default null,
  p_cor text default null,
  p_local_id smallint default null,
  p_data_inicio date default null,
  p_data_fim date default null,
  p_status public.status_item default null,
  p_ordem text default 'recentes',
  p_pagina integer default 1,
  p_por_pagina integer default 12
)
returns table (
  id uuid,
  tipo public.tipo_item,
  titulo text,
  descricao_publica text,
  categoria_id smallint,
  categoria_nome text,
  categoria_icone text,
  local_id smallint,
  local_nome text,
  data_ocorrencia date,
  cor text,
  status public.status_item,
  publicado_em timestamptz,
  imagem_capa text,
  total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_texto text := public.limpar_texto(left(p_texto, 100));
  v_consulta tsquery;
  v_por_pagina integer := least(greatest(coalesce(p_por_pagina, 12), 1), 48);
  v_pagina integer := greatest(coalesce(p_pagina, 1), 1);
begin
  if v_texto is not null then
    v_consulta := websearch_to_tsquery('portuguese', public.f_unaccent(v_texto));
  end if;

  return query
  select
    i.id, i.tipo, i.titulo, i.descricao_publica, i.categoria_id, c.nome, c.icone, i.local_id, l.nome,
    i.data_ocorrencia, i.cor, i.status, i.publicado_em,
    (select im.caminho_storage from public.item_imagens im where im.item_id = i.id order by im.ordem limit 1),
    count(*) over ()
  from public.itens i
  join public.categorias c on c.id = i.categoria_id
  join public.locais l on l.id = i.local_id
  where i.status = any (public.status_publicos())
    and (p_status is null or i.status = p_status)
    and (p_tipo is null or i.tipo = p_tipo)
    and (p_categoria_id is null or i.categoria_id = p_categoria_id)
    and (p_cor is null or i.cor = p_cor)
    and (p_local_id is null or i.local_id = p_local_id)
    and (p_data_inicio is null or i.data_ocorrencia >= p_data_inicio)
    and (p_data_fim is null or i.data_ocorrencia <= p_data_fim)
    and (
      v_texto is null
      or i.busca @@ v_consulta
      or public.f_unaccent(lower(v_texto)) operator(extensions.<%) public.f_unaccent(lower(i.titulo))
    )
  order by
    case when p_ordem = 'relevancia' and v_consulta is not null then ts_rank(i.busca, v_consulta) end desc nulls last,
    case when p_ordem = 'antigos' then coalesce(i.publicado_em, i.criado_em) end asc,
    coalesce(i.publicado_em, i.criado_em) desc,
    i.id
  limit v_por_pagina
  offset (v_pagina - 1) * v_por_pagina;
end;
$$;

-- -----------------------------------------------------------------------------
-- Detalhes de um objeto. Público: apenas objetos visíveis e campos seguros.
-- Autor e admin também veem objetos não publicados e os campos de verificação.
-- Nunca devolve o autor nem as características ocultas.
-- -----------------------------------------------------------------------------
create or replace function public.obter_item(p_id uuid)
returns table (
  id uuid,
  tipo public.tipo_item,
  titulo text,
  descricao_publica text,
  categoria_id smallint,
  categoria_nome text,
  categoria_icone text,
  local_id smallint,
  local_nome text,
  local_detalhe text,
  data_ocorrencia date,
  cor text,
  marca text,
  dados_extras jsonb,
  status public.status_item,
  motivo_status text,
  publicado_em timestamptz,
  criado_em timestamptz,
  imagens text[],
  eh_autor boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with acesso as (
    select
      i.*,
      i.criado_por = (select auth.uid()) as autor,
      public.eh_admin() as admin
    from public.itens i
    where i.id = p_id
  )
  select
    a.id, a.tipo, a.titulo, a.descricao_publica, a.categoria_id, c.nome, c.icone, a.local_id, l.nome,
    a.local_detalhe, a.data_ocorrencia, a.cor,
    case when a.tipo = 'perdido' or a.autor or a.admin then a.marca end,
    case when a.tipo = 'perdido' or a.autor or a.admin then a.dados_extras else '{}'::jsonb end,
    a.status,
    case when a.autor or a.admin then a.motivo_status end,
    a.publicado_em, a.criado_em,
    coalesce((select array_agg(im.caminho_storage order by im.ordem) from public.item_imagens im where im.item_id = a.id), '{}'),
    coalesce(a.autor, false)
  from acesso a
  join public.categorias c on c.id = a.categoria_id
  join public.locais l on l.id = a.local_id
  where a.status = any (public.status_publicos())
     or a.autor
     or a.admin
$$;

-- Indicadores públicos da página inicial (contagens reais, sem dados pessoais).
create or replace function public.estatisticas_publicas()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'encontrados_disponiveis', (select count(*) from public.itens where tipo = 'encontrado' and status = 'publicado'),
    'perdidos_ativos', (select count(*) from public.itens where tipo = 'perdido' and status = 'publicado'),
    'devolvidos', (select count(*) from public.itens where status = 'devolvido'),
    'total_registros', (select count(*) from public.itens where status not in ('em_moderacao', 'rejeitado', 'removido')),
    'por_categoria', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'nome', c.nome, 'slug', c.slug, 'icone', c.icone, 'total', coalesce(t.total, 0))
                       order by c.ordem, c.nome)
      from public.categorias c
      left join (
        select categoria_id, count(*) as total from public.itens
        where status = any (public.status_publicos()) group by categoria_id
      ) t on t.categoria_id = c.id
      where c.ativa
    ), '[]'::jsonb)
  )
$$;

-- -----------------------------------------------------------------------------
-- Privilégios
-- -----------------------------------------------------------------------------
grant execute on function public.buscar_itens(text, public.tipo_item, smallint, text, smallint, date, date, public.status_item, text, integer, integer) to anon, authenticated;
grant execute on function public.obter_item(uuid) to anon, authenticated;
grant execute on function public.estatisticas_publicas() to anon, authenticated;
grant execute on function public.criar_item(uuid, public.tipo_item, text, text, smallint, smallint, date, text, boolean, text, text, jsonb, text, text) to authenticated;
grant execute on function public.atualizar_item(uuid, text, text, smallint, smallint, date, text, text, text, jsonb, text, text) to authenticated;
grant execute on function public.marcar_item_recuperado(uuid) to authenticated;
grant execute on function public.remover_meu_item(uuid) to authenticated;
grant execute on function public.registrar_imagem(uuid, text, text, integer, integer, integer) to authenticated;
grant execute on function public.remover_imagem(uuid) to authenticated;

-- >>>>> 20261106000700_fluxos_operacionais.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0700: fluxos operacionais
--
-- Solicitações de recuperação, moderação de objetos, devolução, denúncias,
-- gestão de usuários, histórico e auditoria. Toda ação administrativa:
--   1) exige admin ativo (exigir_admin), 2) respeita transicoes_status,
--   3) notifica os envolvidos e 4) registra auditoria.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Auxiliares internos
-- -----------------------------------------------------------------------------

-- Encerra as solicitações em andamento de um objeto, avisando cada solicitante.
create or replace function public.encerrar_solicitacoes_ativas(p_item uuid, p_motivo text, p_exceto uuid default null)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_solicitacao record;
  v_titulo text;
  v_total integer := 0;
begin
  select titulo into v_titulo from public.itens where id = p_item;
  perform set_config('app.motivo', p_motivo, true);
  for v_solicitacao in
    update public.solicitacoes
       set status = 'rejeitada', motivo_decisao = p_motivo, analisado_por = (select auth.uid())
     where item_id = p_item
       and status in ('pendente', 'em_analise', 'aguardando_informacoes')
       and id is distinct from p_exceto
    returning id, solicitante_id
  loop
    v_total := v_total + 1;
    perform public.notificar(v_solicitacao.solicitante_id, 'solicitacao_rejeitada', 'Pedido de recuperação encerrado',
      format('Seu pedido para "%s" foi encerrado: %s', v_titulo, p_motivo), '/minhas-solicitacoes/' || v_solicitacao.id);
  end loop;
  return v_total;
end;
$$;

create or replace function public.exigir_motivo(p_motivo text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v text := public.limpar_texto(p_motivo);
begin
  if v is null or char_length(v) < 5 then
    perform public.erro('dados_invalidos', 'Informe o motivo (pelo menos 5 caracteres).');
  end if;
  if char_length(v) > 500 then
    perform public.erro('dados_invalidos', 'O motivo deve ter no máximo 500 caracteres.');
  end if;
  return v;
end;
$$;

-- =============================================================================
-- SOLICITAÇÕES DE RECUPERAÇÃO
-- =============================================================================

create or replace function public.solicitar_recuperacao(p_item uuid, p_justificativa text, p_caracteristicas text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_item public.itens;
  v_id uuid;
begin
  select * into v_item from public.itens where id = p_item;
  if not found or v_item.status <> all (public.status_publicos()) then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  -- Regra 11: objeto perdido não é tratado como encontrado.
  if v_item.tipo <> 'encontrado' then
    perform public.erro('estado_invalido', 'Só é possível pedir a recuperação de objetos encontrados.');
  end if;
  if v_item.status <> 'publicado' then
    perform public.erro('estado_invalido', 'Este objeto já está em processo de devolução.');
  end if;
  if v_item.criado_por = v_uid then
    perform public.erro('estado_invalido', 'Você registrou este objeto e não pode pedir a recuperação dele.');
  end if;
  if exists (select 1 from public.solicitacoes where item_id = p_item and solicitante_id = v_uid
             and status in ('pendente', 'em_analise', 'aguardando_informacoes', 'aprovada')) then
    perform public.erro('conflito', 'Você já tem um pedido em andamento para este objeto.');
  end if;

  insert into public.solicitacoes (item_id, solicitante_id, justificativa, caracteristicas_informadas)
  values (p_item, v_uid, btrim(p_justificativa), btrim(p_caracteristicas))
  returning id into v_id;

  perform public.notificar_admins('solicitacao_recebida', 'Novo pedido de recuperação',
    format('Há um novo pedido para "%s".', v_item.titulo), '/admin/solicitacoes/' || v_id);
  return v_id;
end;
$$;

create or replace function public.cancelar_solicitacao(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_status public.status_solicitacao;
begin
  select status into v_status from public.solicitacoes where id = p_id and solicitante_id = v_uid for update;
  if not found then
    perform public.erro('nao_encontrado', 'Pedido não encontrado.');
  end if;
  if v_status not in ('pendente', 'aguardando_informacoes') then
    perform public.erro('estado_invalido', 'Só é possível cancelar pedidos pendentes ou aguardando informações.');
  end if;
  perform set_config('app.motivo', 'Cancelado pelo solicitante', true);
  update public.solicitacoes set status = 'cancelada' where id = p_id;
end;
$$;

-- O solicitante responde a um pedido de informações; o pedido volta para análise.
create or replace function public.responder_solicitacao(p_id uuid, p_mensagem text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_solicitacao public.solicitacoes;
  v_titulo text;
begin
  select * into v_solicitacao from public.solicitacoes where id = p_id and solicitante_id = v_uid for update;
  if not found then
    perform public.erro('nao_encontrado', 'Pedido não encontrado.');
  end if;
  if v_solicitacao.status <> 'aguardando_informacoes' then
    perform public.erro('estado_invalido', 'Este pedido não está aguardando informações.');
  end if;
  insert into public.solicitacao_mensagens (solicitacao_id, autor_id, do_admin, mensagem)
  values (p_id, v_uid, false, btrim(p_mensagem));
  perform set_config('app.motivo', 'Solicitante enviou as informações pedidas', true);
  update public.solicitacoes set status = 'em_analise' where id = p_id;

  select titulo into v_titulo from public.itens where id = v_solicitacao.item_id;
  perform public.notificar_admins('solicitacao_atualizada', 'Resposta a pedido de informações',
    format('O solicitante respondeu sobre "%s".', v_titulo), '/admin/solicitacoes/' || p_id);
end;
$$;

-- Admin assume a análise.
create or replace function public.analisar_solicitacao(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_solicitacao public.solicitacoes;
begin
  select * into v_solicitacao from public.solicitacoes where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Pedido não encontrado.');
  end if;
  if v_solicitacao.status <> 'pendente' then
    perform public.erro('estado_invalido', 'Só é possível iniciar a análise de pedidos pendentes.');
  end if;
  update public.solicitacoes set status = 'em_analise', analisado_por = v_admin where id = p_id;
  perform public.registrar_auditoria('analisar_solicitacao', 'solicitacoes', p_id::text);
  perform public.notificar(v_solicitacao.solicitante_id, 'solicitacao_atualizada', 'Seu pedido está em análise',
    'A administração começou a analisar seu pedido de recuperação.', '/minhas-solicitacoes/' || p_id);
end;
$$;

create or replace function public.pedir_informacoes(p_id uuid, p_mensagem text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_solicitacao public.solicitacoes;
begin
  select * into v_solicitacao from public.solicitacoes where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Pedido não encontrado.');
  end if;
  if v_solicitacao.status not in ('pendente', 'em_analise', 'aguardando_informacoes') then
    perform public.erro('estado_invalido', 'Este pedido já foi decidido.');
  end if;
  insert into public.solicitacao_mensagens (solicitacao_id, autor_id, do_admin, mensagem)
  values (p_id, v_admin, true, btrim(p_mensagem));
  perform set_config('app.motivo', 'Administração pediu mais informações', true);
  update public.solicitacoes set status = 'aguardando_informacoes', analisado_por = v_admin where id = p_id;
  perform public.registrar_auditoria('pedir_informacoes', 'solicitacoes', p_id::text);
  perform public.notificar(v_solicitacao.solicitante_id, 'informacoes_solicitadas', 'Precisamos de mais informações',
    'A administração pediu mais detalhes sobre seu pedido de recuperação.', '/minhas-solicitacoes/' || p_id);
end;
$$;

-- Decisão. Aprovar NÃO conclui a entrega (regra da etapa própria de devolução):
-- o objeto passa a "em_devolucao" até a confirmação presencial.
create or replace function public.decidir_solicitacao(p_id uuid, p_aprovar boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_solicitacao public.solicitacoes;
  v_item public.itens;
  v_config public.configuracoes;
  v_motivo text;
begin
  select * into v_solicitacao from public.solicitacoes where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Pedido não encontrado.');
  end if;
  select * into v_item from public.itens where id = v_solicitacao.item_id for update;

  if p_aprovar then
    if v_solicitacao.status not in ('pendente', 'em_analise') then
      perform public.erro('estado_invalido', 'Só é possível aprovar pedidos pendentes ou em análise.');
    end if;
    if v_item.status <> 'publicado' then
      perform public.erro('estado_invalido', 'O objeto não está disponível para devolução.');
    end if;
    v_motivo := public.limpar_texto(p_motivo);
    select * into v_config from public.configuracoes where id = 1;

    perform set_config('app.motivo', coalesce(v_motivo, 'Propriedade confirmada pela administração'), true);
    update public.solicitacoes set status = 'aprovada', motivo_decisao = v_motivo, analisado_por = v_admin where id = p_id;
    update public.itens set status = 'em_devolucao' where id = v_item.id;
    perform public.registrar_auditoria('aprovar_solicitacao', 'solicitacoes', p_id::text,
      jsonb_build_object('item_id', v_item.id));
    perform public.notificar(v_solicitacao.solicitante_id, 'solicitacao_aprovada', 'Pedido aprovado: retire seu objeto',
      left(format('Retire "%s" em: %s. %s', v_item.titulo, v_config.local_retirada, v_config.instrucoes_retirada), 500),
      '/minhas-solicitacoes/' || p_id);
  else
    if v_solicitacao.status not in ('pendente', 'em_analise', 'aguardando_informacoes') then
      perform public.erro('estado_invalido', 'Este pedido já foi decidido.');
    end if;
    v_motivo := public.exigir_motivo(p_motivo);
    perform set_config('app.motivo', v_motivo, true);
    update public.solicitacoes set status = 'rejeitada', motivo_decisao = v_motivo, analisado_por = v_admin where id = p_id;
    perform public.registrar_auditoria('rejeitar_solicitacao', 'solicitacoes', p_id::text,
      jsonb_build_object('item_id', v_item.id));
    perform public.notificar(v_solicitacao.solicitante_id, 'solicitacao_rejeitada', 'Pedido de recuperação não aprovado',
      left(format('Seu pedido para "%s" não foi aprovado. Motivo: %s', v_item.titulo, v_motivo), 500),
      '/minhas-solicitacoes/' || p_id);
  end if;
end;
$$;

-- Desfaz uma aprovação (ex.: o dono não compareceu). O objeto volta a ficar disponível.
create or replace function public.revogar_aprovacao(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_solicitacao public.solicitacoes;
  v_motivo text := public.exigir_motivo(p_motivo);
begin
  select * into v_solicitacao from public.solicitacoes where id = p_id for update;
  if not found or v_solicitacao.status <> 'aprovada' then
    perform public.erro('estado_invalido', 'Só é possível revogar pedidos aprovados.');
  end if;
  if exists (select 1 from public.devolucoes where solicitacao_id = p_id) then
    perform public.erro('estado_invalido', 'A devolução já foi registrada e não pode ser desfeita.');
  end if;
  perform set_config('app.motivo', v_motivo, true);
  update public.solicitacoes set status = 'rejeitada', motivo_decisao = v_motivo, analisado_por = v_admin where id = p_id;
  update public.itens set status = 'publicado' where id = v_solicitacao.item_id and status = 'em_devolucao';
  perform public.registrar_auditoria('revogar_aprovacao', 'solicitacoes', p_id::text);
  perform public.notificar(v_solicitacao.solicitante_id, 'solicitacao_rejeitada', 'Aprovação revogada',
    left('A aprovação do seu pedido foi revogada. Motivo: ' || v_motivo, 500), '/minhas-solicitacoes/' || p_id);
end;
$$;

-- Lista do próprio usuário.
create or replace function public.minhas_solicitacoes()
returns table (
  id uuid, item_id uuid, item_titulo text, item_status public.status_item, categoria_icone text,
  status public.status_solicitacao, motivo_decisao text, criado_em timestamptz, atualizado_em timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.item_id, i.titulo, i.status, c.icone, s.status, s.motivo_decisao, s.criado_em, s.atualizado_em
  from public.solicitacoes s
  join public.itens i on i.id = s.item_id
  join public.categorias c on c.id = i.categoria_id
  where s.solicitante_id = (select auth.uid())
  order by s.atualizado_em desc
$$;

-- Detalhe de uma solicitação: o solicitante vê a própria; admin vê qualquer uma.
-- As características OCULTAS do objeto só vão para a administração (regra 12).
create or replace function public.obter_solicitacao(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := public.eh_admin();
  v_s public.solicitacoes;
  v_resultado jsonb;
begin
  select * into v_s from public.solicitacoes where id = p_id;
  if not found or (v_s.solicitante_id is distinct from v_uid and not v_admin) then
    return null;
  end if;

  select jsonb_build_object(
    'id', v_s.id,
    'status', v_s.status,
    'justificativa', v_s.justificativa,
    'caracteristicas_informadas', v_s.caracteristicas_informadas,
    'motivo_decisao', v_s.motivo_decisao,
    'criado_em', v_s.criado_em,
    'atualizado_em', v_s.atualizado_em,
    'item', jsonb_build_object(
      'id', i.id, 'titulo', i.titulo, 'status', i.status, 'tipo', i.tipo, 'descricao_publica', i.descricao_publica,
      'categoria_nome', c.nome, 'categoria_icone', c.icone, 'local_nome', l.nome, 'data_ocorrencia', i.data_ocorrencia
    ),
    'mensagens', coalesce((
      select jsonb_agg(jsonb_build_object('id', m.id, 'do_admin', m.do_admin, 'mensagem', m.mensagem, 'criado_em', m.criado_em)
                       order by m.criado_em)
      from public.solicitacao_mensagens m where m.solicitacao_id = v_s.id
    ), '[]'::jsonb),
    'devolucao', (
      select jsonb_build_object('data_devolucao', d.data_devolucao, 'confirmado_em', d.confirmado_em)
      from public.devolucoes d where d.solicitacao_id = v_s.id
    ),
    'administracao', case when v_admin then jsonb_build_object(
      'solicitante', (select jsonb_build_object('id', p.id, 'nome', p.nome, 'email', p.email, 'vinculo', p.vinculo, 'turma', p.turma)
                      from public.perfis p where p.id = v_s.solicitante_id),
      'item_marca', i.marca,
      'item_dados_extras', i.dados_extras,
      'item_local_detalhe', i.local_detalhe,
      'caracteristicas_ocultas', dp.caracteristicas_identificacao,
      'informacoes_complementares', dp.informacoes_complementares,
      'outras_solicitacoes_ativas', (
        select count(*) from public.solicitacoes o
        where o.item_id = v_s.item_id and o.id <> v_s.id
          and o.status in ('pendente', 'em_analise', 'aguardando_informacoes', 'aprovada'))
    ) end
  ) into v_resultado
  from public.itens i
  join public.categorias c on c.id = i.categoria_id
  join public.locais l on l.id = i.local_id
  left join public.itens_detalhes_privados dp on dp.item_id = i.id
  where i.id = v_s.item_id;
  return v_resultado;
end;
$$;

create or replace function public.listar_solicitacoes_admin(
  p_status public.status_solicitacao default null, p_item uuid default null,
  p_pagina integer default 1, p_por_pagina integer default 20
)
returns table (
  id uuid, item_id uuid, item_titulo text, item_status public.status_item, solicitante_nome text,
  status public.status_solicitacao, criado_em timestamptz, atualizado_em timestamptz, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_por_pagina integer := least(greatest(coalesce(p_por_pagina, 20), 1), 100);
begin
  perform public.exigir_admin();
  return query
  select s.id, s.item_id, i.titulo, i.status, p.nome, s.status, s.criado_em, s.atualizado_em, count(*) over ()
  from public.solicitacoes s
  join public.itens i on i.id = s.item_id
  join public.perfis p on p.id = s.solicitante_id
  where (p_status is null or s.status = p_status)
    and (p_item is null or s.item_id = p_item)
  order by case s.status when 'pendente' then 0 when 'em_analise' then 1 when 'aguardando_informacoes' then 2 else 3 end,
           s.criado_em
  limit v_por_pagina offset (greatest(coalesce(p_pagina, 1), 1) - 1) * v_por_pagina;
end;
$$;

-- =============================================================================
-- DEVOLUÇÃO (etapa própria, somente administração)
-- =============================================================================
create or replace function public.confirmar_devolucao(
  p_item uuid,
  p_data_devolucao date,
  p_solicitacao uuid default null,
  p_recebedor_nome text default null,
  p_observacoes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_item public.itens;
  v_solicitacao public.solicitacoes;
  v_recebedor uuid;
  v_id uuid;
  v_hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  select * into v_item from public.itens where id = p_item for update;
  if not found then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if v_item.tipo <> 'encontrado' then
    perform public.erro('estado_invalido', 'Apenas objetos encontrados podem ter devolução registrada.');
  end if;
  if p_data_devolucao is null or p_data_devolucao > v_hoje or p_data_devolucao < v_item.data_ocorrencia then
    perform public.erro('dados_invalidos', 'Informe uma data de devolução válida (não futura e após a data em que foi encontrado).');
  end if;

  if p_solicitacao is not null then
    select * into v_solicitacao from public.solicitacoes where id = p_solicitacao for update;
    if not found or v_solicitacao.item_id <> p_item or v_solicitacao.status <> 'aprovada' then
      perform public.erro('estado_invalido', 'A devolução precisa estar ligada a um pedido aprovado deste objeto.');
    end if;
    if v_item.status <> 'em_devolucao' then
      perform public.erro('estado_invalido', 'O objeto não está aguardando devolução.');
    end if;
    v_recebedor := v_solicitacao.solicitante_id;
  else
    -- Devolução presencial, sem pedido pela plataforma.
    if v_item.status <> 'publicado' then
      perform public.erro('estado_invalido',
        'Há um pedido aprovado para este objeto: confirme a devolução por ele ou revogue a aprovação.');
    end if;
    if public.limpar_texto(p_recebedor_nome) is null then
      perform public.erro('dados_invalidos', 'Informe o nome de quem recebeu o objeto.');
    end if;
  end if;

  insert into public.devolucoes (item_id, solicitacao_id, recebedor_id, recebedor_nome, entregue_por, data_devolucao, observacoes)
  values (p_item, p_solicitacao, v_recebedor, public.limpar_texto(p_recebedor_nome), v_admin, p_data_devolucao,
          public.limpar_texto(p_observacoes))
  returning id into v_id;

  perform set_config('app.motivo', 'Devolução confirmada pela administração', true);
  update public.itens set status = 'devolvido' where id = p_item;
  perform public.encerrar_solicitacoes_ativas(p_item, 'O objeto foi devolvido ao proprietário.', p_solicitacao);

  perform public.registrar_auditoria('confirmar_devolucao', 'itens', p_item::text,
    jsonb_build_object('devolucao_id', v_id, 'solicitacao_id', p_solicitacao, 'presencial', p_solicitacao is null));
  if v_recebedor is not null then
    perform public.notificar(v_recebedor, 'devolucao_confirmada', 'Devolução confirmada',
      format('A entrega de "%s" foi registrada. Obrigado por usar a plataforma!', v_item.titulo),
      '/minhas-solicitacoes/' || p_solicitacao);
  end if;
  if v_item.criado_por is distinct from v_admin then
    perform public.notificar(v_item.criado_por, 'item_atualizado', 'O objeto que você registrou foi devolvido',
      format('"%s" foi entregue ao dono. Obrigado por ajudar!', v_item.titulo), '/meus-objetos');
  end if;
  return v_id;
end;
$$;

-- =============================================================================
-- MODERAÇÃO DE OBJETOS
-- =============================================================================
create or replace function public.moderar_item(p_id uuid, p_aprovar boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_item public.itens;
  v_motivo text;
begin
  select * into v_item from public.itens where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if v_item.status <> 'em_moderacao' then
    perform public.erro('estado_invalido', 'Este objeto não está aguardando moderação.');
  end if;
  if p_aprovar then
    perform set_config('app.motivo', 'Aprovado na moderação', true);
    update public.itens set status = 'publicado', motivo_status = null, publicado_em = coalesce(publicado_em, now())
     where id = p_id;
    perform public.notificar(v_item.criado_por, 'item_atualizado', 'Seu registro foi publicado',
      format('"%s" já aparece na busca.', v_item.titulo), '/objetos/' || p_id);
  else
    v_motivo := public.exigir_motivo(p_motivo);
    perform set_config('app.motivo', v_motivo, true);
    update public.itens set status = 'rejeitado', motivo_status = v_motivo where id = p_id;
    perform public.notificar(v_item.criado_por, 'item_atualizado', 'Seu registro precisa de ajustes',
      left(format('"%s" não foi publicado. Motivo: %s', v_item.titulo, v_motivo), 500), '/objetos/' || p_id);
  end if;
  perform public.registrar_auditoria(case when p_aprovar then 'aprovar_item' else 'rejeitar_item' end,
    'itens', p_id::text, jsonb_build_object('motivo', v_motivo));
end;
$$;

-- Remoção administrativa (exclusão lógica: o registro continua no histórico).
create or replace function public.remover_item_admin(p_id uuid, p_motivo text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_item public.itens;
  v_motivo text := public.exigir_motivo(p_motivo);
begin
  select * into v_item from public.itens where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if v_item.status = 'em_devolucao' then
    perform public.erro('estado_invalido', 'Há um pedido aprovado: revogue a aprovação antes de remover o anúncio.');
  end if;
  perform public.encerrar_solicitacoes_ativas(p_id, 'O anúncio foi removido pela administração.');
  perform set_config('app.motivo', v_motivo, true);
  update public.itens set status = 'removido', motivo_status = v_motivo where id = p_id;
  perform public.registrar_auditoria('remover_item', 'itens', p_id::text, jsonb_build_object('motivo', v_motivo));
  perform public.notificar(v_item.criado_por, 'item_atualizado', 'Registro removido',
    left(format('"%s" foi removido pela administração. Motivo: %s', v_item.titulo, v_motivo), 500), '/meus-objetos');
end;
$$;

create or replace function public.arquivar_item_admin(p_id uuid, p_arquivar boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_item public.itens;
begin
  select * into v_item from public.itens where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if p_arquivar then
    perform public.encerrar_solicitacoes_ativas(p_id, 'O anúncio foi arquivado.');
  end if;
  perform set_config('app.motivo', coalesce(public.limpar_texto(p_motivo),
    case when p_arquivar then 'Arquivado pela administração' else 'Restaurado pela administração' end), true);
  -- A tabela de transições aceita apenas publicado -> arquivado e arquivado -> publicado.
  update public.itens set status = case when p_arquivar then 'arquivado' else 'publicado' end::public.status_item
   where id = p_id;
  perform public.registrar_auditoria(case when p_arquivar then 'arquivar_item' else 'restaurar_item' end, 'itens', p_id::text);
end;
$$;

-- Listagem administrativa (todos os status) com pesquisa e paginação.
create or replace function public.listar_itens_admin(
  p_texto text default null, p_status public.status_item default null, p_tipo public.tipo_item default null,
  p_pagina integer default 1, p_por_pagina integer default 20
)
returns table (
  id uuid, tipo public.tipo_item, titulo text, categoria_nome text, local_nome text, status public.status_item,
  autor_nome text, criado_em timestamptz, solicitacoes_ativas bigint, denuncias_abertas bigint, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_texto text := public.limpar_texto(left(p_texto, 100));
  v_por_pagina integer := least(greatest(coalesce(p_por_pagina, 20), 1), 100);
begin
  perform public.exigir_admin();
  return query
  select i.id, i.tipo, i.titulo, c.nome, l.nome, i.status, p.nome, i.criado_em,
    (select count(*) from public.solicitacoes s where s.item_id = i.id
       and s.status in ('pendente', 'em_analise', 'aguardando_informacoes', 'aprovada')),
    (select count(*) from public.denuncias d where d.item_id = i.id and d.status in ('aberta', 'em_analise')),
    count(*) over ()
  from public.itens i
  join public.categorias c on c.id = i.categoria_id
  join public.locais l on l.id = i.local_id
  join public.perfis p on p.id = i.criado_por
  where (p_status is null or i.status = p_status)
    and (p_tipo is null or i.tipo = p_tipo)
    and (v_texto is null
         or i.busca @@ websearch_to_tsquery('portuguese', public.f_unaccent(v_texto))
         or public.f_unaccent(lower(i.titulo)) like '%' || public.f_unaccent(lower(v_texto)) || '%')
  order by case when i.status = 'em_moderacao' then 0 else 1 end, i.criado_em desc
  limit v_por_pagina offset (greatest(coalesce(p_pagina, 1), 1) - 1) * v_por_pagina;
end;
$$;

-- Dados completos de um objeto para a administração (inclui autor e características ocultas).
create or replace function public.obter_item_admin(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  return (
    select jsonb_build_object(
      'caracteristicas_ocultas', dp.caracteristicas_identificacao,
      'informacoes_complementares', dp.informacoes_complementares,
      'autor', jsonb_build_object('id', p.id, 'nome', p.nome, 'email', p.email, 'vinculo', p.vinculo, 'turma', p.turma),
      'devolucao', (
        select jsonb_build_object(
          'data_devolucao', d.data_devolucao, 'confirmado_em', d.confirmado_em, 'observacoes', d.observacoes,
          'recebedor', coalesce(r.nome, d.recebedor_nome), 'entregue_por', e.nome, 'solicitacao_id', d.solicitacao_id)
        from public.devolucoes d
        left join public.perfis r on r.id = d.recebedor_id
        left join public.perfis e on e.id = d.entregue_por
        where d.item_id = i.id
      ),
      'denuncias_abertas', (select count(*) from public.denuncias d where d.item_id = i.id and d.status in ('aberta', 'em_analise'))
    )
    from public.itens i
    join public.perfis p on p.id = i.criado_por
    left join public.itens_detalhes_privados dp on dp.item_id = i.id
    where i.id = p_id
  );
end;
$$;

-- =============================================================================
-- DENÚNCIAS (o denunciante nunca é exposto a outros usuários)
-- =============================================================================
create or replace function public.denunciar_item(p_item uuid, p_motivo public.motivo_denuncia, p_detalhes text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_item public.itens;
  v_id uuid;
begin
  select * into v_item from public.itens where id = p_item;
  if not found or v_item.status <> all (public.status_publicos()) then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if v_item.criado_por = v_uid then
    perform public.erro('estado_invalido', 'Você não pode denunciar o próprio registro. Edite-o ou exclua-o.');
  end if;
  if exists (select 1 from public.denuncias where item_id = p_item and denunciante_id = v_uid and status in ('aberta', 'em_analise')) then
    perform public.erro('conflito', 'Você já denunciou este anúncio. A administração vai analisar.');
  end if;
  if (select count(*) from public.denuncias where denunciante_id = v_uid and criado_em > now() - interval '24 hours') >= 10 then
    perform public.erro('limite_excedido', 'Limite de denúncias em 24 horas atingido.');
  end if;
  if p_motivo = 'outro' and public.limpar_texto(p_detalhes) is null then
    perform public.erro('dados_invalidos', 'Descreva o problema encontrado.');
  end if;

  insert into public.denuncias (item_id, denunciante_id, motivo, detalhes)
  values (p_item, v_uid, p_motivo, public.limpar_texto(p_detalhes))
  returning id into v_id;
  perform public.notificar_admins('denuncia_recebida', 'Nova denúncia',
    format('O anúncio "%s" foi denunciado.', v_item.titulo), '/admin/denuncias');
  return v_id;
end;
$$;

create or replace function public.listar_denuncias_admin(p_status public.status_denuncia default null, p_pagina integer default 1)
returns table (
  id uuid, item_id uuid, item_titulo text, item_status public.status_item, motivo public.motivo_denuncia,
  detalhes text, status public.status_denuncia, decisao text, criado_em timestamptz, moderado_em timestamptz,
  denuncias_do_item bigint, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  -- A identidade do denunciante não é devolvida (minimização de dados).
  return query
  select d.id, d.item_id, i.titulo, i.status, d.motivo, d.detalhes, d.status, d.decisao, d.criado_em, d.moderado_em,
    (select count(*) from public.denuncias o where o.item_id = d.item_id and o.status in ('aberta', 'em_analise')),
    count(*) over ()
  from public.denuncias d
  join public.itens i on i.id = d.item_id
  where (p_status is null or d.status = p_status)
  order by case when d.status in ('aberta', 'em_analise') then 0 else 1 end, d.criado_em
  limit 20 offset (greatest(coalesce(p_pagina, 1), 1) - 1) * 20;
end;
$$;

create or replace function public.moderar_denuncia(p_id uuid, p_procedente boolean, p_decisao text, p_remover_item boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_denuncia public.denuncias;
  v_decisao text := public.exigir_motivo(p_decisao);
begin
  select * into v_denuncia from public.denuncias where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Denúncia não encontrada.');
  end if;
  if v_denuncia.status not in ('aberta', 'em_analise') then
    perform public.erro('estado_invalido', 'Esta denúncia já foi analisada.');
  end if;
  if p_remover_item and not p_procedente then
    perform public.erro('dados_invalidos', 'Só é possível remover o anúncio quando a denúncia é procedente.');
  end if;

  update public.denuncias
     set status = case when p_procedente then 'procedente' else 'improcedente' end::public.status_denuncia,
         decisao = v_decisao, moderado_por = v_admin, moderado_em = now()
   where id = p_id;

  if p_remover_item then
    perform public.remover_item_admin(v_denuncia.item_id, 'Denúncia procedente: ' || v_decisao);
    -- Demais denúncias abertas do mesmo anúncio ficam resolvidas junto.
    update public.denuncias set status = 'procedente', decisao = 'Resolvida com a remoção do anúncio.',
           moderado_por = v_admin, moderado_em = now()
     where item_id = v_denuncia.item_id and status in ('aberta', 'em_analise');
  end if;

  perform public.registrar_auditoria('moderar_denuncia', 'denuncias', p_id::text,
    jsonb_build_object('procedente', p_procedente, 'item_removido', p_remover_item, 'item_id', v_denuncia.item_id));
  perform public.notificar(v_denuncia.denunciante_id, 'aviso_admin', 'Sua denúncia foi analisada',
    'Obrigado por ajudar a manter a plataforma confiável. A administração analisou o anúncio que você denunciou.', null);
end;
$$;

-- =============================================================================
-- USUÁRIOS (gestão administrativa)
-- =============================================================================
create or replace function public.listar_usuarios_admin(
  p_busca text default null, p_situacao public.situacao_conta default null, p_pagina integer default 1
)
returns table (
  id uuid, nome text, email text, vinculo public.vinculo_escolar, turma text, papel public.papel_usuario,
  situacao public.situacao_conta, criado_em timestamptz, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_busca text := public.limpar_texto(left(p_busca, 100));
begin
  perform public.exigir_admin();
  return query
  select p.id, p.nome, p.email, p.vinculo, p.turma, p.papel, p.situacao, p.criado_em, count(*) over ()
  from public.perfis p
  where p.anonimizado_em is null
    and (p_situacao is null or p.situacao = p_situacao)
    and (v_busca is null
         or public.f_unaccent(lower(p.nome)) like '%' || public.f_unaccent(lower(v_busca)) || '%'
         or lower(p.email) like '%' || lower(v_busca) || '%')
  order by case when p.situacao = 'pendente' then 0 else 1 end, p.criado_em desc
  limit 20 offset (greatest(coalesce(p_pagina, 1), 1) - 1) * 20;
end;
$$;

-- Garante que a escola nunca fique sem administrador ativo.
create or replace function public.garantir_admin_restante(p_alvo uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_alvo = (select auth.uid()) then
    perform public.erro('estado_invalido', 'Você não pode alterar o próprio acesso. Peça a outro administrador.');
  end if;
  if not exists (select 1 from public.perfis where papel = 'admin' and situacao = 'ativo' and id <> p_alvo) then
    perform public.erro('estado_invalido', 'É necessário manter pelo menos um administrador ativo.');
  end if;
end;
$$;

create or replace function public.alterar_situacao_usuario(p_id uuid, p_situacao public.situacao_conta, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_perfil public.perfis;
begin
  select * into v_perfil from public.perfis where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Usuário não encontrado.');
  end if;
  if v_perfil.situacao = p_situacao then
    return;
  end if;
  perform public.garantir_admin_restante(p_id);
  if p_situacao = 'desativado' then
    perform public.exigir_motivo(p_motivo);
  end if;
  update public.perfis set situacao = p_situacao where id = p_id;
  perform public.registrar_auditoria('alterar_situacao_usuario', 'perfis', p_id::text,
    jsonb_build_object('de', v_perfil.situacao, 'para', p_situacao, 'motivo', public.limpar_texto(p_motivo)));
  if p_situacao = 'ativo' then
    perform public.notificar(p_id, 'aviso_admin', 'Conta ativada', 'Sua conta está ativa. Bem-vindo(a)!', '/');
  end if;
end;
$$;

create or replace function public.alterar_papel_usuario(p_id uuid, p_papel public.papel_usuario)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_perfil public.perfis;
begin
  select * into v_perfil from public.perfis where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Usuário não encontrado.');
  end if;
  if v_perfil.papel = p_papel then
    return;
  end if;
  perform public.garantir_admin_restante(p_id);
  if p_papel = 'admin' and v_perfil.situacao <> 'ativo' then
    perform public.erro('estado_invalido', 'Ative a conta antes de conceder acesso administrativo.');
  end if;
  update public.perfis set papel = p_papel where id = p_id;
  perform public.registrar_auditoria('alterar_papel_usuario', 'perfis', p_id::text,
    jsonb_build_object('de', v_perfil.papel, 'para', p_papel));
  perform public.notificar(p_id, 'aviso_admin',
    case when p_papel = 'admin' then 'Acesso administrativo concedido' else 'Acesso administrativo removido' end,
    case when p_papel = 'admin' then 'Agora você pode acessar o painel administrativo.' else 'Seu acesso administrativo foi removido.' end,
    case when p_papel = 'admin' then '/admin' else '/' end);
end;
$$;

-- =============================================================================
-- HISTÓRICO, AUDITORIA E RESUMO
-- =============================================================================

-- Linha do tempo de um objeto ou solicitação (autor/solicitante ou admin).
-- O nome de quem executou a ação só é mostrado à administração.
create or replace function public.historico_entidade(p_entidade text, p_id uuid)
returns table (status_anterior text, status_novo text, motivo text, ator_nome text, criado_em timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := public.eh_admin();
begin
  if not v_admin and not (
    (p_entidade = 'item' and exists (select 1 from public.itens where id = p_id and criado_por = v_uid))
    or (p_entidade = 'solicitacao' and exists (select 1 from public.solicitacoes where id = p_id and solicitante_id = v_uid))
  ) then
    return;
  end if;
  return query
  select h.status_anterior, h.status_novo, h.motivo, case when v_admin then p.nome end, h.criado_em
  from public.historico_status h
  left join public.perfis p on p.id = h.ator_id
  where h.entidade = p_entidade and h.entidade_id = p_id
  order by h.id;
end;
$$;

create or replace function public.listar_auditoria(
  p_entidade text default null, p_acao text default null, p_pagina integer default 1
)
returns table (id bigint, ator_nome text, acao text, entidade text, entidade_id text, detalhes jsonb, criado_em timestamptz, total bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  return query
  select a.id, coalesce(p.nome, 'Sistema'), a.acao, a.entidade, a.entidade_id, a.detalhes, a.criado_em, count(*) over ()
  from public.auditoria a
  left join public.perfis p on p.id = a.ator_id
  where (p_entidade is null or a.entidade = p_entidade)
    and (p_acao is null or a.acao = p_acao)
  order by a.id desc
  limit 30 offset (greatest(coalesce(p_pagina, 1), 1) - 1) * 30;
end;
$$;

-- Contadores de pendências do painel administrativo.
create or replace function public.resumo_admin()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  return jsonb_build_object(
    'itens_em_moderacao', (select count(*) from public.itens where status = 'em_moderacao'),
    'solicitacoes_pendentes', (select count(*) from public.solicitacoes where status in ('pendente', 'em_analise')),
    'solicitacoes_aguardando', (select count(*) from public.solicitacoes where status = 'aguardando_informacoes'),
    'devolucoes_pendentes', (select count(*) from public.itens where status = 'em_devolucao'),
    'denuncias_abertas', (select count(*) from public.denuncias where status in ('aberta', 'em_analise')),
    'contas_pendentes', (select count(*) from public.perfis where situacao = 'pendente' and anonimizado_em is null)
  );
end;
$$;

-- =============================================================================
-- Privilégios
-- =============================================================================
grant execute on function public.solicitar_recuperacao(uuid, text, text) to authenticated;
grant execute on function public.cancelar_solicitacao(uuid) to authenticated;
grant execute on function public.responder_solicitacao(uuid, text) to authenticated;
grant execute on function public.minhas_solicitacoes() to authenticated;
grant execute on function public.obter_solicitacao(uuid) to authenticated;
grant execute on function public.denunciar_item(uuid, public.motivo_denuncia, text) to authenticated;
grant execute on function public.historico_entidade(text, uuid) to authenticated;
-- Funções administrativas: liberadas a usuários logados, mas cada uma chama exigir_admin().
grant execute on function public.analisar_solicitacao(uuid) to authenticated;
grant execute on function public.pedir_informacoes(uuid, text) to authenticated;
grant execute on function public.decidir_solicitacao(uuid, boolean, text) to authenticated;
grant execute on function public.revogar_aprovacao(uuid, text) to authenticated;
grant execute on function public.listar_solicitacoes_admin(public.status_solicitacao, uuid, integer, integer) to authenticated;
grant execute on function public.confirmar_devolucao(uuid, date, uuid, text, text) to authenticated;
grant execute on function public.moderar_item(uuid, boolean, text) to authenticated;
grant execute on function public.remover_item_admin(uuid, text) to authenticated;
grant execute on function public.arquivar_item_admin(uuid, boolean, text) to authenticated;
grant execute on function public.listar_itens_admin(text, public.status_item, public.tipo_item, integer, integer) to authenticated;
grant execute on function public.obter_item_admin(uuid) to authenticated;
grant execute on function public.listar_denuncias_admin(public.status_denuncia, integer) to authenticated;
grant execute on function public.moderar_denuncia(uuid, boolean, text, boolean) to authenticated;
grant execute on function public.listar_usuarios_admin(text, public.situacao_conta, integer) to authenticated;
grant execute on function public.alterar_situacao_usuario(uuid, public.situacao_conta, text) to authenticated;
grant execute on function public.alterar_papel_usuario(uuid, public.papel_usuario) to authenticated;
grant execute on function public.listar_auditoria(text, text, integer) to authenticated;
grant execute on function public.resumo_admin() to authenticated;

-- >>>>> 20261106000800_correspondencias.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0800: sugestões de correspondência
--
-- Pontuação por regras, explicável e testável (máximo 100 pontos):
--   categoria igual ........................... 30  (obrigatória para sugerir)
--   cor igual (exceto "outra"/"multicolorido") . 15
--   local igual ............................... 10
--   data: encontrado 0–3 dias após a perda .... 10 | 4–14 dias: 6 | 15–30 dias: 3
--   texto parecido (título/descrição, trigramas) até 20
--   marca igual (SOMENTE para a administração)  15
-- A marca de objetos encontrados é dado de verificação: não entra na pontuação
-- mostrada a usuários comuns, para não permitir "adivinhar" a marca (regra 12).
-- Sugestão nunca é prova de propriedade: a recuperação segue exigindo verificação.
-- =============================================================================

create or replace function public.pontuar_correspondencia(
  p_perdido public.itens, p_encontrado public.itens, p_incluir_restritos boolean
)
returns table (pontos integer, motivos text[])
language plpgsql
stable
set search_path = ''
as $$
declare
  v_pontos integer := 0;
  v_motivos text[] := '{}';
  v_dias integer := p_encontrado.data_ocorrencia - p_perdido.data_ocorrencia;
  v_texto numeric;
  v_pts_texto integer;
begin
  if p_perdido.categoria_id = p_encontrado.categoria_id then
    v_pontos := v_pontos + 30; v_motivos := array_append(v_motivos, 'Mesma categoria (+30)');
  end if;
  if p_perdido.cor = p_encontrado.cor and p_perdido.cor not in ('outra', 'multicolorido') then
    v_pontos := v_pontos + 15; v_motivos := array_append(v_motivos, 'Mesma cor (+15)');
  end if;
  if p_perdido.local_id = p_encontrado.local_id then
    v_pontos := v_pontos + 10; v_motivos := array_append(v_motivos, 'Mesmo local (+10)');
  end if;
  -- O objeto precisa ter sido encontrado depois (tolerância de 1 dia por datas aproximadas).
  if v_dias between -1 and 3 then
    v_pontos := v_pontos + 10; v_motivos := array_append(v_motivos, 'Datas próximas, até 3 dias (+10)');
  elsif v_dias between 4 and 14 then
    v_pontos := v_pontos + 6; v_motivos := array_append(v_motivos, 'Encontrado até 2 semanas depois (+6)');
  elsif v_dias between 15 and 30 then
    v_pontos := v_pontos + 3; v_motivos := array_append(v_motivos, 'Encontrado até 1 mês depois (+3)');
  end if;

  v_texto := greatest(
    extensions.similarity(public.f_unaccent(lower(p_perdido.titulo)), public.f_unaccent(lower(p_encontrado.titulo))),
    extensions.similarity(public.f_unaccent(lower(p_perdido.descricao_publica)), public.f_unaccent(lower(p_encontrado.descricao_publica)))
  );
  v_pts_texto := least(20, round(v_texto * 40))::integer; -- 50% de semelhança já vale os 20 pontos
  if v_pts_texto >= 4 then
    v_pontos := v_pontos + v_pts_texto; v_motivos := array_append(v_motivos, format('Descrição parecida (+%s)', v_pts_texto));
  end if;

  if p_incluir_restritos and p_perdido.marca is not null and p_encontrado.marca is not null
     and public.f_unaccent(lower(p_perdido.marca)) = public.f_unaccent(lower(p_encontrado.marca)) then
    v_pontos := v_pontos + 15; v_motivos := array_append(v_motivos, 'Mesma marca (+15)');
  end if;

  return query select v_pontos, v_motivos;
end;
$$;

-- Sugestões para um objeto. Perdido: o autor ou a administração veem encontrados
-- compatíveis. Encontrado: somente a administração vê perdidos compatíveis.
create or replace function public.sugerir_correspondencias(p_item uuid, p_limite integer default 5)
returns table (
  id uuid, tipo public.tipo_item, titulo text, categoria_nome text, categoria_icone text, local_nome text,
  data_ocorrencia date, cor text, status public.status_item, imagem_capa text, pontos integer, motivos text[]
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := public.eh_admin();
  v_item public.itens;
begin
  select * into v_item from public.itens i where i.id = p_item;
  if not found then
    return;
  end if;
  if not v_admin and (v_item.criado_por is distinct from v_uid or v_item.tipo <> 'perdido') then
    return;
  end if;

  return query
  select c.id, c.tipo, c.titulo, cat.nome, cat.icone, l.nome, c.data_ocorrencia, c.cor, c.status,
    (select im.caminho_storage from public.item_imagens im where im.item_id = c.id order by im.ordem limit 1),
    p.pontos, p.motivos
  from public.itens c
  join public.categorias cat on cat.id = c.categoria_id
  join public.locais l on l.id = c.local_id
  cross join lateral public.pontuar_correspondencia(
    case when v_item.tipo = 'perdido' then v_item else c end,
    case when v_item.tipo = 'perdido' then c else v_item end,
    v_admin
  ) p
  where c.tipo <> v_item.tipo
    and c.status = 'publicado'
    and c.categoria_id = v_item.categoria_id
    and c.criado_por is distinct from v_item.criado_por
    and p.pontos >= 40
  order by p.pontos desc, c.criado_em desc
  limit least(greatest(coalesce(p_limite, 5), 1), 20);
end;
$$;

-- Ao publicar um objeto ENCONTRADO, avisa os donos de perdidos muito parecidos
-- (pontuação pública ≥ 60). A notificação não revela dados ocultos.
create or replace function public.avisar_correspondencias()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_perdido record;
begin
  if new.tipo <> 'encontrado' or new.status <> 'publicado'
     or (tg_op = 'UPDATE' and old.status = 'publicado') then
    return null;
  end if;
  for v_perdido in
    select pe.id, pe.criado_por, pe.titulo
    from public.itens pe
    cross join lateral public.pontuar_correspondencia(pe, new, false) p
    where pe.tipo = 'perdido' and pe.status = 'publicado' and pe.categoria_id = new.categoria_id
      and pe.criado_por <> new.criado_por and p.pontos >= 60
    order by p.pontos desc
    limit 5
  loop
    perform public.notificar(v_perdido.criado_por, 'correspondencia', 'Um objeto parecido com o seu foi encontrado',
      left(format('Veja se "%s" é o seu "%s".', new.titulo, v_perdido.titulo), 500), '/objetos/' || new.id);
  end loop;
  return null;
end;
$$;

create trigger itens_avisar_correspondencias
  after insert or update of status on public.itens
  for each row execute function public.avisar_correspondencias();

grant execute on function public.sugerir_correspondencias(uuid, integer) to authenticated;

-- >>>>> 20261106000900_indicadores.sql
-- =============================================================================
-- Achados e Perdidos Digital — 0900: indicadores e relatório (administração)
--
-- TAXA DE RECUPERAÇÃO (fórmula documentada):
--   objetos ENCONTRADOS registrados no período que já foram DEVOLVIDOS
--   ÷ objetos ENCONTRADOS registrados no período que chegaram a ser publicados
--     (exclui: em moderação, rejeitados e removidos)
--   × 100.  Sem denominador (nenhum encontrado publicado), a taxa é NULA, não 0%.
-- =============================================================================

create or replace function public.validar_periodo(p_inicio date, p_fim date)
returns void
language plpgsql
volatile
set search_path = ''
as $$
begin
  if p_inicio is null or p_fim is null or p_inicio > p_fim then
    perform public.erro('dados_invalidos', 'Informe um período válido (data inicial antes da final).');
  end if;
  if p_fim - p_inicio > 731 then
    perform public.erro('dados_invalidos', 'O período pode ter no máximo 2 anos.');
  end if;
end;
$$;

-- Itens registrados no período (data de registro no fuso da escola).
create or replace function public.itens_no_periodo(p_inicio date, p_fim date, p_categoria smallint)
returns setof public.itens
language sql
stable
security definer
set search_path = ''
as $$
  select i.* from public.itens i
  where (i.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
    and (p_categoria is null or i.categoria_id = p_categoria)
$$;

create or replace function public.indicadores_admin(p_inicio date, p_fim date, p_categoria smallint default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_encontrados_publicados integer;
  v_encontrados_devolvidos integer;
begin
  perform public.exigir_admin();
  perform public.validar_periodo(p_inicio, p_fim);

  select count(*) filter (where status not in ('em_moderacao', 'rejeitado', 'removido')),
         count(*) filter (where status = 'devolvido')
    into v_encontrados_publicados, v_encontrados_devolvidos
  from public.itens_no_periodo(p_inicio, p_fim, p_categoria) where tipo = 'encontrado';

  return jsonb_build_object(
    'periodo', jsonb_build_object('inicio', p_inicio, 'fim', p_fim, 'categoria_id', p_categoria),
    -- No período
    'total_registrados', (select count(*) from public.itens_no_periodo(p_inicio, p_fim, p_categoria)),
    'perdidos_registrados', (select count(*) from public.itens_no_periodo(p_inicio, p_fim, p_categoria) where tipo = 'perdido'),
    'encontrados_registrados', (select count(*) from public.itens_no_periodo(p_inicio, p_fim, p_categoria) where tipo = 'encontrado'),
    'encontrados_publicados', v_encontrados_publicados,
    'encontrados_devolvidos', v_encontrados_devolvidos,
    'perdidos_recuperados_pelo_dono', (select count(*) from public.itens_no_periodo(p_inicio, p_fim, p_categoria) where tipo = 'perdido' and status = 'resolvido'),
    'taxa_recuperacao', case when v_encontrados_publicados > 0
      then round(100.0 * v_encontrados_devolvidos / v_encontrados_publicados, 1) end,
    'devolucoes_no_periodo', (
      select count(*) from public.devolucoes d join public.itens i on i.id = d.item_id
      where d.data_devolucao between p_inicio and p_fim and (p_categoria is null or i.categoria_id = p_categoria)),
    'tempo_medio_devolucao_dias', (
      select round(avg(d.data_devolucao - i.data_ocorrencia), 1) from public.devolucoes d join public.itens i on i.id = d.item_id
      where d.data_devolucao between p_inicio and p_fim and (p_categoria is null or i.categoria_id = p_categoria)),
    -- Situação atual (independente do período)
    'aguardando_moderacao', (select count(*) from public.itens where status = 'em_moderacao'
      and (p_categoria is null or categoria_id = p_categoria)),
    'solicitacoes_pendentes', (select count(*) from public.solicitacoes s join public.itens i on i.id = s.item_id
      where s.status in ('pendente', 'em_analise', 'aguardando_informacoes') and (p_categoria is null or i.categoria_id = p_categoria)),
    'registros_ativos', (select count(*) from public.itens where status in ('publicado', 'em_devolucao')
      and (p_categoria is null or categoria_id = p_categoria)),
    -- Séries
    'devolucoes_por_mes', (
      select coalesce(jsonb_agg(jsonb_build_object('mes', to_char(m, 'YYYY-MM'), 'total', coalesce(t.total, 0)) order by m), '[]'::jsonb)
      from generate_series(date_trunc('month', p_inicio::timestamp), date_trunc('month', p_fim::timestamp), interval '1 month') m
      left join (
        select date_trunc('month', d.data_devolucao::timestamp) as mes, count(*) as total
        from public.devolucoes d join public.itens i on i.id = d.item_id
        where d.data_devolucao between p_inicio and p_fim and (p_categoria is null or i.categoria_id = p_categoria)
        group by 1
      ) t on t.mes = m
    ),
    'por_categoria', (
      select coalesce(jsonb_agg(jsonb_build_object('categoria', c.nome, 'total', x.total) order by x.total desc, c.nome), '[]'::jsonb)
      from (select categoria_id, count(*) as total from public.itens_no_periodo(p_inicio, p_fim, p_categoria) group by categoria_id) x
      join public.categorias c on c.id = x.categoria_id
    )
  );
end;
$$;

-- Relatório para exportação (CSV). Minimização: sem nomes, e-mails ou características ocultas.
create or replace function public.relatorio_itens_admin(p_inicio date, p_fim date, p_categoria smallint default null)
returns table (
  id uuid, tipo public.tipo_item, titulo text, categoria text, local text, data_ocorrencia date,
  status public.status_item, registrado_em timestamptz, publicado_em timestamptz, data_devolucao date
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_admin();
  perform public.validar_periodo(p_inicio, p_fim);
  return query
  select i.id, i.tipo, i.titulo, c.nome, l.nome, i.data_ocorrencia, i.status, i.criado_em, i.publicado_em, d.data_devolucao
  from public.itens i
  join public.categorias c on c.id = i.categoria_id
  join public.locais l on l.id = i.local_id
  left join public.devolucoes d on d.item_id = i.id
  where (i.criado_em at time zone 'America/Sao_Paulo')::date between p_inicio and p_fim
    and (p_categoria is null or i.categoria_id = p_categoria)
  order by i.criado_em
  limit 5000;
end;
$$;

grant execute on function public.indicadores_admin(date, date, smallint) to authenticated;
grant execute on function public.relatorio_itens_admin(date, date, smallint) to authenticated;

-- >>>>> 20261106001000_configuracoes_lgpd.sql
-- =============================================================================
-- Achados e Perdidos Digital — 1000: configurações, categorias e LGPD
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Estrutura dos campos específicos de categoria:
--   [{"chave":"tamanho","rotulo":"Tamanho","max":20}, ...] (até 6 campos)
-- -----------------------------------------------------------------------------
create or replace function public.campos_extras_validos(p_campos jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select jsonb_typeof(p_campos) = 'array'
    and jsonb_array_length(p_campos) <= 6
    and not exists (
      select 1 from jsonb_array_elements(p_campos) c
      where jsonb_typeof(c) <> 'object'
         or coalesce(c ->> 'chave', '') !~ '^[a-z][a-z0-9_]{0,29}$'
         or char_length(coalesce(c ->> 'rotulo', '')) not between 2 and 40
         or jsonb_typeof(c -> 'max') <> 'number'
         or (c ->> 'max')::numeric not between 1 and 200
    )
    and (select count(distinct c ->> 'chave') from jsonb_array_elements(p_campos) c) = jsonb_array_length(p_campos)
$$;

alter table public.categorias
  add constraint categorias_campos_extras_validos check (public.campos_extras_validos(campos_extras));
grant execute on function public.campos_extras_validos(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Configurações (somente administração)
-- -----------------------------------------------------------------------------
create or replace function public.obter_configuracoes_admin()
returns public.configuracoes
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.configuracoes;
begin
  perform public.exigir_admin();
  select * into v from public.configuracoes where id = 1;
  return v;
end;
$$;

create or replace function public.atualizar_configuracoes(
  p_nome_instituicao text,
  p_dominios_permitidos text[],
  p_emails_permitidos text[],
  p_exige_aprovacao_cadastro boolean,
  p_moderar_perdidos boolean,
  p_permitir_registro_encontrado boolean,
  p_local_retirada text,
  p_instrucoes_retirada text,
  p_dias_retencao integer,
  p_limite_itens_dia integer,
  p_limite_solicitacoes_ativas integer
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dominios text[];
  v_emails text[];
begin
  perform public.exigir_admin();
  select coalesce(array_agg(distinct d order by d), '{}') into v_dominios
    from (select lower(btrim(x)) d from unnest(coalesce(p_dominios_permitidos, '{}')) x) t where d <> '';
  select coalesce(array_agg(distinct e order by e), '{}') into v_emails
    from (select lower(btrim(x)) e from unnest(coalesce(p_emails_permitidos, '{}')) x) t where e <> '';

  if exists (select 1 from unnest(v_dominios) d where d !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$') then
    perform public.erro('dados_invalidos', 'Há um domínio inválido. Use o formato escola.sp.gov.br, sem @.');
  end if;
  if exists (select 1 from unnest(v_emails) e where e !~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$') then
    perform public.erro('dados_invalidos', 'Há um e-mail inválido na lista de exceções.');
  end if;
  if cardinality(v_dominios) > 20 or cardinality(v_emails) > 200 then
    perform public.erro('dados_invalidos', 'Listas muito longas (máximo de 20 domínios e 200 e-mails).');
  end if;

  update public.configuracoes set
    nome_instituicao = btrim(p_nome_instituicao),
    dominios_permitidos = v_dominios,
    emails_permitidos = v_emails,
    exige_aprovacao_cadastro = p_exige_aprovacao_cadastro,
    moderar_perdidos = p_moderar_perdidos,
    permitir_registro_encontrado = p_permitir_registro_encontrado,
    local_retirada = btrim(p_local_retirada),
    instrucoes_retirada = btrim(p_instrucoes_retirada),
    dias_retencao = p_dias_retencao,
    limite_itens_dia = p_limite_itens_dia,
    limite_solicitacoes_ativas = p_limite_solicitacoes_ativas
  where id = 1;
  -- A alteração é auditada pelo trigger configuracoes_auditoria.
end;
$$;

-- -----------------------------------------------------------------------------
-- Retenção: arquiva anúncios publicados há mais de "dias_retencao" sem pedidos
-- em andamento. Pode ser executada pela administração ou agendada (pg_cron).
-- -----------------------------------------------------------------------------
create or replace function public.arquivar_vencidos_interno()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dias integer;
  v_total integer;
begin
  select dias_retencao into v_dias from public.configuracoes where id = 1;
  perform set_config('app.motivo', format('Prazo de retenção de %s dias encerrado', v_dias), true);
  with vencidos as (
    update public.itens i set status = 'arquivado'
    where i.status = 'publicado'
      and coalesce(i.publicado_em, i.criado_em) < now() - make_interval(days => v_dias)
      and not public.existe_solicitacao_ativa(i.id)
    returning i.id
  )
  select count(*) into v_total from vencidos;
  return v_total;
end;
$$;

create or replace function public.aplicar_retencao()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_total integer;
begin
  perform public.exigir_admin();
  v_total := public.arquivar_vencidos_interno();
  perform public.registrar_auditoria('aplicar_retencao', 'itens', null, jsonb_build_object('arquivados', v_total));
  return v_total;
end;
$$;

-- -----------------------------------------------------------------------------
-- LGPD: acesso aos próprios dados
-- -----------------------------------------------------------------------------
create or replace function public.exportar_meus_dados()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    perform public.erro('nao_autenticado', 'É necessário entrar na sua conta.');
  end if;
  return jsonb_build_object(
    'gerado_em', now(),
    'perfil', (select jsonb_build_object('nome', nome, 'email', email, 'vinculo', vinculo, 'turma', turma,
                 'papel', papel, 'situacao', situacao, 'criado_em', criado_em) from public.perfis where id = v_uid),
    'objetos_registrados', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', i.id, 'tipo', i.tipo, 'titulo', i.titulo, 'descricao_publica', i.descricao_publica, 'cor', i.cor,
        'marca', i.marca, 'dados_extras', i.dados_extras, 'data_ocorrencia', i.data_ocorrencia, 'status', i.status,
        'criado_em', i.criado_em, 'caracteristicas_identificacao', dp.caracteristicas_identificacao,
        'informacoes_complementares', dp.informacoes_complementares) order by i.criado_em)
      from public.itens i left join public.itens_detalhes_privados dp on dp.item_id = i.id
      where i.criado_por = v_uid), '[]'::jsonb),
    'pedidos_de_recuperacao', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'objeto', i.titulo, 'status', s.status, 'justificativa', s.justificativa,
        'caracteristicas_informadas', s.caracteristicas_informadas, 'motivo_decisao', s.motivo_decisao, 'criado_em', s.criado_em,
        'mensagens', coalesce((select jsonb_agg(jsonb_build_object('do_admin', m.do_admin, 'mensagem', m.mensagem, 'criado_em', m.criado_em) order by m.criado_em)
                               from public.solicitacao_mensagens m where m.solicitacao_id = s.id), '[]'::jsonb)) order by s.criado_em)
      from public.solicitacoes s join public.itens i on i.id = s.item_id
      where s.solicitante_id = v_uid), '[]'::jsonb),
    'denuncias', coalesce((
      select jsonb_agg(jsonb_build_object('objeto', i.titulo, 'motivo', d.motivo, 'detalhes', d.detalhes, 'status', d.status, 'criado_em', d.criado_em))
      from public.denuncias d join public.itens i on i.id = d.item_id where d.denunciante_id = v_uid), '[]'::jsonb),
    'notificacoes', coalesce((
      select jsonb_agg(jsonb_build_object('titulo', n.titulo, 'mensagem', n.mensagem, 'criado_em', n.criado_em, 'lida_em', n.lida_em) order by n.criado_em)
      from public.notificacoes n where n.usuario_id = v_uid), '[]'::jsonb)
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- LGPD: exclusão da própria conta (anonimização)
-- O histórico de devoluções e a auditoria são preservados, mas deixam de
-- identificar a pessoa: nome, e-mail, turma e metadados são apagados, o e-mail
-- de login é substituído (a pessoa não consegue mais entrar e o endereço fica
-- livre para um novo cadastro), notificações são apagadas e pedidos/anúncios
-- em andamento são encerrados.
-- -----------------------------------------------------------------------------
create or replace function public.excluir_minha_conta(p_confirmacao text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_perfil public.perfis;
begin
  if v_uid is null then
    perform public.erro('nao_autenticado', 'É necessário entrar na sua conta.');
  end if;
  if p_confirmacao is distinct from 'EXCLUIR' then
    perform public.erro('dados_invalidos', 'Digite EXCLUIR para confirmar.');
  end if;
  select * into v_perfil from public.perfis where id = v_uid for update;
  if v_perfil.anonimizado_em is not null then
    return;
  end if;
  if v_perfil.papel = 'admin' and not exists (
    select 1 from public.perfis where papel = 'admin' and situacao = 'ativo' and id <> v_uid) then
    perform public.erro('estado_invalido', 'Você é o único administrador. Conceda acesso a outra pessoa antes de excluir sua conta.');
  end if;

  perform set_config('app.motivo', 'Conta excluída pelo titular', true);
  update public.solicitacoes set status = 'cancelada'
   where solicitante_id = v_uid and status in ('pendente', 'aguardando_informacoes');
  -- Pedidos em análise ou aprovados (ainda sem entrega) são encerrados; o objeto volta a ficar disponível.
  update public.itens set status = 'publicado'
   where status = 'em_devolucao' and id in (
     select s.item_id from public.solicitacoes s
     where s.solicitante_id = v_uid and s.status = 'aprovada'
       and not exists (select 1 from public.devolucoes d where d.solicitacao_id = s.id));
  update public.solicitacoes s set status = 'rejeitada', motivo_decisao = 'Conta excluída pelo titular'
   where s.solicitante_id = v_uid
     and (s.status = 'em_analise'
          or (s.status = 'aprovada' and not exists (select 1 from public.devolucoes d where d.solicitacao_id = s.id)));
  -- Anúncios de objetos PERDIDOS saem do ar. Objetos ENCONTRADOS continuam: estão fisicamente com a escola.
  update public.itens set status = 'removido', motivo_status = 'Conta do autor excluída'
   where criado_por = v_uid and tipo = 'perdido' and status in ('em_moderacao', 'rejeitado', 'publicado', 'arquivado');

  delete from public.notificacoes where usuario_id = v_uid;
  update public.denuncias set denunciante_id = null where denunciante_id = v_uid;

  -- Libera o e-mail e impede novo login (a senha deixa de valer para qualquer e-mail conhecido).
  update auth.users set email = 'removido-' || v_uid || '@removido.invalid', raw_user_meta_data = '{}'::jsonb where id = v_uid;
  update public.perfis set
    nome = 'Conta removida', email = null, turma = null, situacao = 'desativado', papel = 'usuario', anonimizado_em = now()
  where id = v_uid;
  perform public.registrar_auditoria('excluir_conta', 'perfis', v_uid::text);
end;
$$;

grant execute on function public.obter_configuracoes_admin() to authenticated;
grant execute on function public.atualizar_configuracoes(text, text[], text[], boolean, boolean, boolean, text, text, integer, integer, integer) to authenticated;
grant execute on function public.aplicar_retencao() to authenticated;
grant execute on function public.exportar_meus_dados() to authenticated;
grant execute on function public.excluir_minha_conta(text) to authenticated;

-- >>>>> 20261127001100_contato_secretaria.sql
-- =============================================================================
-- Achados e Perdidos Digital — 1100: contato da secretaria
--
-- Todo contato sobre objetos passa pela secretaria (não há contato direto entre
-- usuários, por segurança e privacidade). Estes campos são os canais oficiais
-- exibidos no site: e-mail, telefone e horário de atendimento.
-- =============================================================================

alter table public.configuracoes
  add column contato_email text not null default ''
    check (contato_email = '' or (char_length(contato_email) <= 254 and contato_email ~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$')),
  add column contato_telefone text not null default ''
    check (char_length(contato_telefone) <= 40 and contato_telefone ~ '^[0-9()+ .-]*$'),
  add column horario_atendimento text not null default 'Segunda a sexta, das 7h às 17h'
    check (char_length(horario_atendimento) <= 200);

-- Os canais de contato são públicos (aparecem para visitantes e alunos).
grant select (contato_email, contato_telefone, horario_atendimento) on public.configuracoes to anon, authenticated;

-- A função antiga (11 parâmetros) é substituída pela versão com os campos de contato.
drop function public.atualizar_configuracoes(text, text[], text[], boolean, boolean, boolean, text, text, integer, integer, integer);

create function public.atualizar_configuracoes(
  p_nome_instituicao text,
  p_dominios_permitidos text[],
  p_emails_permitidos text[],
  p_exige_aprovacao_cadastro boolean,
  p_moderar_perdidos boolean,
  p_permitir_registro_encontrado boolean,
  p_local_retirada text,
  p_instrucoes_retirada text,
  p_dias_retencao integer,
  p_limite_itens_dia integer,
  p_limite_solicitacoes_ativas integer,
  p_contato_email text default '',
  p_contato_telefone text default '',
  p_horario_atendimento text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dominios text[];
  v_emails text[];
  v_contato text := lower(btrim(coalesce(p_contato_email, '')));
begin
  perform public.exigir_admin();
  select coalesce(array_agg(distinct d order by d), '{}') into v_dominios
    from (select lower(btrim(x)) d from unnest(coalesce(p_dominios_permitidos, '{}')) x) t where d <> '';
  select coalesce(array_agg(distinct e order by e), '{}') into v_emails
    from (select lower(btrim(x)) e from unnest(coalesce(p_emails_permitidos, '{}')) x) t where e <> '';

  if exists (select 1 from unnest(v_dominios) d where d !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$') then
    perform public.erro('dados_invalidos', 'Há um domínio inválido. Use o formato escola.sp.gov.br, sem @.');
  end if;
  if exists (select 1 from unnest(v_emails) e where e !~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$') then
    perform public.erro('dados_invalidos', 'Há um e-mail inválido na lista de exceções.');
  end if;
  if cardinality(v_dominios) > 20 or cardinality(v_emails) > 200 then
    perform public.erro('dados_invalidos', 'Listas muito longas (máximo de 20 domínios e 200 e-mails).');
  end if;
  if v_contato <> '' and v_contato !~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    perform public.erro('dados_invalidos', 'O e-mail de contato da secretaria é inválido.');
  end if;
  if btrim(coalesce(p_contato_telefone, '')) !~ '^[0-9()+ .-]*$' then
    perform public.erro('dados_invalidos', 'O telefone deve ter apenas números, espaços, parênteses, + e -.');
  end if;

  update public.configuracoes set
    nome_instituicao = btrim(p_nome_instituicao),
    dominios_permitidos = v_dominios,
    emails_permitidos = v_emails,
    exige_aprovacao_cadastro = p_exige_aprovacao_cadastro,
    moderar_perdidos = p_moderar_perdidos,
    permitir_registro_encontrado = p_permitir_registro_encontrado,
    local_retirada = btrim(p_local_retirada),
    instrucoes_retirada = btrim(p_instrucoes_retirada),
    dias_retencao = p_dias_retencao,
    limite_itens_dia = p_limite_itens_dia,
    limite_solicitacoes_ativas = p_limite_solicitacoes_ativas,
    contato_email = v_contato,
    contato_telefone = btrim(coalesce(p_contato_telefone, '')),
    horario_atendimento = btrim(coalesce(p_horario_atendimento, ''))
  where id = 1;
  -- A alteração é auditada pelo trigger configuracoes_auditoria.
end;
$$;

revoke execute on function public.atualizar_configuracoes(text, text[], text[], boolean, boolean, boolean, text, text, integer, integer, integer, text, text, text) from public, anon;
grant execute on function public.atualizar_configuracoes(text, text[], text[], boolean, boolean, boolean, text, text, integer, integer, integer, text, text, text) to authenticated;

-- >>>>> 20261203001200_endereco_escola.sql
-- =============================================================================
-- Achados e Perdidos Digital — 1200: endereço da escola
--
-- Endereço exibido no rodapé e no cartão da secretaria, com link "Ver no mapa".
-- =============================================================================

alter table public.configuracoes
  add column endereco text not null default '' check (char_length(endereco) <= 200);

-- O endereço é público (aparece para visitantes e alunos).
grant select (endereco) on public.configuracoes to anon, authenticated;

-- A função de 14 parâmetros é substituída pela versão com o endereço.
drop function public.atualizar_configuracoes(text, text[], text[], boolean, boolean, boolean, text, text, integer, integer, integer, text, text, text);

create function public.atualizar_configuracoes(
  p_nome_instituicao text,
  p_dominios_permitidos text[],
  p_emails_permitidos text[],
  p_exige_aprovacao_cadastro boolean,
  p_moderar_perdidos boolean,
  p_permitir_registro_encontrado boolean,
  p_local_retirada text,
  p_instrucoes_retirada text,
  p_dias_retencao integer,
  p_limite_itens_dia integer,
  p_limite_solicitacoes_ativas integer,
  p_contato_email text default '',
  p_contato_telefone text default '',
  p_horario_atendimento text default '',
  p_endereco text default ''
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dominios text[];
  v_emails text[];
  v_contato text := lower(btrim(coalesce(p_contato_email, '')));
begin
  perform public.exigir_admin();
  select coalesce(array_agg(distinct d order by d), '{}') into v_dominios
    from (select lower(btrim(x)) d from unnest(coalesce(p_dominios_permitidos, '{}')) x) t where d <> '';
  select coalesce(array_agg(distinct e order by e), '{}') into v_emails
    from (select lower(btrim(x)) e from unnest(coalesce(p_emails_permitidos, '{}')) x) t where e <> '';

  if exists (select 1 from unnest(v_dominios) d where d !~ '^[a-z0-9-]+(\.[a-z0-9-]+)+$') then
    perform public.erro('dados_invalidos', 'Há um domínio inválido. Use o formato escola.sp.gov.br, sem @.');
  end if;
  if exists (select 1 from unnest(v_emails) e where e !~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$') then
    perform public.erro('dados_invalidos', 'Há um e-mail inválido na lista de exceções.');
  end if;
  if cardinality(v_dominios) > 20 or cardinality(v_emails) > 200 then
    perform public.erro('dados_invalidos', 'Listas muito longas (máximo de 20 domínios e 200 e-mails).');
  end if;
  if v_contato <> '' and v_contato !~ '^[^@\s]+@[a-z0-9-]+(\.[a-z0-9-]+)+$' then
    perform public.erro('dados_invalidos', 'O e-mail de contato da secretaria é inválido.');
  end if;
  if char_length(btrim(coalesce(p_endereco, ''))) > 200 then
    perform public.erro('dados_invalidos', 'O endereço deve ter no máximo 200 caracteres.');
  end if;
  if btrim(coalesce(p_contato_telefone, '')) !~ '^[0-9()+ .-]*$' then
    perform public.erro('dados_invalidos', 'O telefone deve ter apenas números, espaços, parênteses, + e -.');
  end if;

  update public.configuracoes set
    nome_instituicao = btrim(p_nome_instituicao),
    dominios_permitidos = v_dominios,
    emails_permitidos = v_emails,
    exige_aprovacao_cadastro = p_exige_aprovacao_cadastro,
    moderar_perdidos = p_moderar_perdidos,
    permitir_registro_encontrado = p_permitir_registro_encontrado,
    local_retirada = btrim(p_local_retirada),
    instrucoes_retirada = btrim(p_instrucoes_retirada),
    dias_retencao = p_dias_retencao,
    limite_itens_dia = p_limite_itens_dia,
    limite_solicitacoes_ativas = p_limite_solicitacoes_ativas,
    contato_email = v_contato,
    contato_telefone = btrim(coalesce(p_contato_telefone, '')),
    horario_atendimento = btrim(coalesce(p_horario_atendimento, '')),
    endereco = btrim(coalesce(p_endereco, ''))
  where id = 1;
  -- A alteração é auditada pelo trigger configuracoes_auditoria.
end;
$$;

revoke execute on function public.atualizar_configuracoes(text, text[], text[], boolean, boolean, boolean, text, text, integer, integer, integer, text, text, text, text) from public, anon;
grant execute on function public.atualizar_configuracoes(text, text[], text[], boolean, boolean, boolean, text, text, integer, integer, integer, text, text, text, text) to authenticated;

-- Valores iniciais da escola onde o sistema foi criado (a administração pode mudar em Configurações).
update public.configuracoes
   set nome_instituicao = 'Etec Prof. Camargo Aranha',
       endereco = 'Rua Marcial, 25 - Mooca, São Paulo - SP, 03169-040'
 where id = 1 and nome_instituicao = 'Escola' and endereco = '';

-- >>>>> 20261204001300_conversas.sql
-- =============================================================================
-- Achados e Perdidos Digital — 1300: conversas protegidas entre alunos
--
-- Quem perdeu e quem encontrou podem conversar pela plataforma, sem trocar
-- contatos pessoais:
--   * a conversa fica presa a um objeto (anúncio de PERDIDO) ou a um pedido
--     APROVADO pela secretaria (objeto ENCONTRADO registrado por um aluno);
--   * cada lado vê só o primeiro nome do outro — nunca e-mail, telefone ou turma;
--   * o servidor recusa mensagens com telefone, e-mail, links ou redes sociais;
--   * qualquer mensagem pode ser denunciada; a secretaria lê todas as conversas,
--     oculta mensagens e bloqueia conversas (tudo auditado);
--   * a entrega continua sendo feita pela secretaria.
-- As tabelas não têm acesso direto pela API: tudo passa pelas funções abaixo.
-- =============================================================================

alter type public.tipo_notificacao add value if not exists 'nova_mensagem';

-- -----------------------------------------------------------------------------
-- Tabelas
-- -----------------------------------------------------------------------------
create table public.conversas (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.itens (id) on delete cascade,
  -- Preenchido quando a conversa nasce de um pedido aprovado (objeto encontrado).
  solicitacao_id uuid unique references public.solicitacoes (id) on delete set null,
  autor_item_id uuid not null references public.perfis (id) on delete cascade,
  interessado_id uuid not null references public.perfis (id) on delete cascade,
  status text not null default 'aberta' check (status in ('aberta', 'encerrada', 'bloqueada')),
  motivo_status text check (motivo_status is null or char_length(motivo_status) <= 500),
  lida_autor_em timestamptz,
  lida_interessado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint conversas_pessoas_distintas check (autor_item_id <> interessado_id),
  unique (item_id, interessado_id)
);
create index conversas_autor_idx on public.conversas (autor_item_id, atualizado_em desc);
create index conversas_interessado_idx on public.conversas (interessado_id, atualizado_em desc);

create table public.conversa_mensagens (
  id uuid primary key default gen_random_uuid(),
  conversa_id uuid not null references public.conversas (id) on delete cascade,
  autor_id uuid references public.perfis (id) on delete set null,
  texto text not null check (char_length(btrim(texto)) between 1 and 500),
  oculta boolean not null default false,
  motivo_ocultacao text check (motivo_ocultacao is null or char_length(motivo_ocultacao) <= 500),
  -- clock_timestamp(): mantém a ordem real mesmo com várias mensagens na mesma transação.
  criado_em timestamptz not null default clock_timestamp()
);
create index conversa_mensagens_idx on public.conversa_mensagens (conversa_id, criado_em);
create index conversa_mensagens_autor_idx on public.conversa_mensagens (autor_id, criado_em desc);

create table public.conversa_denuncias (
  id uuid primary key default gen_random_uuid(),
  mensagem_id uuid not null references public.conversa_mensagens (id) on delete cascade,
  denunciante_id uuid references public.perfis (id) on delete set null,
  motivo text not null check (char_length(btrim(motivo)) between 5 and 500),
  status text not null default 'aberta' check (status in ('aberta', 'procedente', 'improcedente')),
  moderado_por uuid references public.perfis (id) on delete set null,
  criado_em timestamptz not null default now(),
  moderado_em timestamptz
);
create unique index conversa_denuncias_aberta_unica_idx on public.conversa_denuncias (mensagem_id, denunciante_id)
  where status = 'aberta';
create index conversa_denuncias_status_idx on public.conversa_denuncias (status, criado_em);

-- RLS ligado e nenhuma permissão direta: leitura e escrita só pelas funções.
alter table public.conversas enable row level security;
alter table public.conversa_mensagens enable row level security;
alter table public.conversa_denuncias enable row level security;
revoke all on public.conversas, public.conversa_mensagens, public.conversa_denuncias from anon, authenticated;

-- -----------------------------------------------------------------------------
-- Filtro de contatos pessoais (mesma regra em src/lib/contato.ts)
-- Devolve o tipo de contato encontrado ou null quando o texto está liberado.
-- -----------------------------------------------------------------------------
create or replace function public.contato_proibido(p_texto text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  v text := lower(coalesce(p_texto, ''));
begin
  -- E-mail antes de @usuario e de links (um e-mail também tem "@" e ".com").
  if v ~ '[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+' then
    return 'e-mail';
  end if;
  -- 8 ou mais dígitos seguidos, com no máximo um espaço, ponto, hífen ou parêntese entre eles.
  if v ~ '\d([\s.()-]?\d){7,}' then
    return 'telefone';
  end if;
  if v ~ '(https?://|www\.)'
     or v ~ '\m[a-z0-9-]+\.(com|net|org|br|me|ly|gg|io|app|link|site|xyz|info)\M'
     or v ~ '\m(wa\.me|bit\.ly|t\.me)\M' then
    return 'link';
  end if;
  if v ~ '(^|[^a-z0-9_])@[a-z0-9_.]{3,}'
     or v ~ '\m(whats|whatsapp|wpp|zap|zapzap|insta|instagram|telegram|discord|tiktok|facebook|snap|snapchat|twitter)\M' then
    return 'rede social';
  end if;
  return null;
end;
$$;

-- Primeiro nome, para cada lado da conversa não ver o nome completo do outro.
create or replace function public.primeiro_nome(p_nome text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(split_part(btrim(coalesce(p_nome, '')), ' ', 1), ''), 'Aluno')
$$;

-- Validação comum do texto de uma mensagem.
create or replace function public.validar_mensagem_conversa(p_texto text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v text := btrim(regexp_replace(coalesce(p_texto, ''), '[ \t]+', ' ', 'g'));
  v_contato text;
begin
  if char_length(v) < 1 then
    perform public.erro('dados_invalidos', 'Escreva uma mensagem.');
  end if;
  if char_length(v) > 500 then
    perform public.erro('dados_invalidos', 'A mensagem deve ter no máximo 500 caracteres.');
  end if;
  v_contato := public.contato_proibido(v);
  if v_contato is not null then
    perform public.erro('contato_proibido', format(
      'Por segurança, não envie %s. Não troquem contatos pessoais: conversem por aqui e façam a entrega na secretaria.',
      case v_contato when 'telefone' then 'números de telefone' when 'e-mail' then 'endereços de e-mail'
                     when 'link' then 'links' else 'redes sociais' end));
  end if;
  return v;
end;
$$;

-- Situação real da conversa: fica encerrada quando o objeto sai do ar ou é devolvido.
create or replace function public.situacao_conversa(p_status text, p_item_status public.status_item)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_status <> 'aberta' then p_status
    when p_item_status not in ('publicado', 'em_devolucao') then 'encerrada'
    else 'aberta'
  end
$$;

-- Anti-spam: limites por pessoa.
create or replace function public.exigir_limite_conversa(p_uid uuid, p_nova_conversa boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  if (select count(*) from public.conversa_mensagens
       where autor_id = p_uid and criado_em > now() - interval '10 minutes') >= 20 then
    perform public.erro('limite_excedido', 'Você enviou muitas mensagens em pouco tempo. Aguarde alguns minutos.');
  end if;
  if p_nova_conversa and (select count(*) from public.conversas
       where interessado_id = p_uid and criado_em > now() - interval '24 hours') >= 5 then
    perform public.erro('limite_excedido', 'Você iniciou muitas conversas hoje. Tente novamente amanhã.');
  end if;
end;
$$;

-- Insere a mensagem, atualiza a conversa e avisa o outro lado (um aviso por vez).
create or replace function public.registrar_mensagem_conversa(p_conversa public.conversas, p_autor uuid, p_texto text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_destino uuid;
  v_titulo text;
  v_link text := '/conversas/' || p_conversa.id;
begin
  insert into public.conversa_mensagens (conversa_id, autor_id, texto)
  values (p_conversa.id, p_autor, p_texto)
  returning id into v_id;

  if p_autor = p_conversa.autor_item_id then
    v_destino := p_conversa.interessado_id;
    update public.conversas set atualizado_em = now(), lida_autor_em = clock_timestamp() where id = p_conversa.id;
  else
    v_destino := p_conversa.autor_item_id;
    update public.conversas set atualizado_em = now(), lida_interessado_em = clock_timestamp() where id = p_conversa.id;
  end if;

  if not exists (select 1 from public.notificacoes
                  where usuario_id = v_destino and link = v_link and lida_em is null) then
    select titulo into v_titulo from public.itens where id = p_conversa.item_id;
    perform public.notificar(v_destino, 'nova_mensagem', 'Nova mensagem',
      left(format('%s enviou uma mensagem sobre "%s".',
        public.primeiro_nome((select nome from public.perfis where id = p_autor)), v_titulo), 500), v_link);
  end if;
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Ações de quem participa
-- -----------------------------------------------------------------------------

-- Começa (ou continua) a conversa sobre um objeto.
--  * PERDIDO publicado: qualquer aluno ativo pode escrever para quem perdeu.
--  * ENCONTRADO: só quem teve o pedido APROVADO pela secretaria, e só se o objeto
--    foi registrado por um aluno (se foi a secretaria, a conversa é pelo pedido).
create or replace function public.iniciar_conversa(p_item uuid, p_texto text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_item public.itens;
  v_texto text := public.validar_mensagem_conversa(p_texto);
  v_conversa public.conversas;
  v_solicitacao uuid;
begin
  select * into v_item from public.itens where id = p_item;
  if not found or v_item.status not in ('publicado', 'em_devolucao') then
    perform public.erro('nao_encontrado', 'Objeto não encontrado.');
  end if;
  if v_item.criado_por = v_uid then
    perform public.erro('estado_invalido', 'Este anúncio é seu. Aguarde alguém entrar em contato.');
  end if;

  select * into v_conversa from public.conversas where item_id = p_item and interessado_id = v_uid for update;
  if found then
    if public.situacao_conversa(v_conversa.status, v_item.status) <> 'aberta' then
      perform public.erro('estado_invalido', 'Esta conversa foi encerrada.');
    end if;
    perform public.exigir_limite_conversa(v_uid, false);
    perform public.registrar_mensagem_conversa(v_conversa, v_uid, v_texto);
    return v_conversa.id;
  end if;

  if v_item.tipo = 'perdido' then
    if v_item.status <> 'publicado' then
      perform public.erro('estado_invalido', 'Este objeto não está recebendo mensagens.');
    end if;
  else
    select id into v_solicitacao from public.solicitacoes
     where item_id = p_item and solicitante_id = v_uid and status = 'aprovada';
    if v_solicitacao is null then
      perform public.erro('estado_invalido',
        'A conversa com quem encontrou o objeto abre depois que a secretaria aprova o seu pedido.');
    end if;
    if exists (select 1 from public.perfis where id = v_item.criado_por and papel = 'admin') then
      perform public.erro('estado_invalido',
        'Este objeto foi registrado pela secretaria. Fale com ela pela página do seu pedido.');
    end if;
  end if;

  perform public.exigir_limite_conversa(v_uid, true);
  insert into public.conversas (item_id, solicitacao_id, autor_item_id, interessado_id)
  values (p_item, v_solicitacao, v_item.criado_por, v_uid)
  returning * into v_conversa;
  perform public.registrar_mensagem_conversa(v_conversa, v_uid, v_texto);
  return v_conversa.id;
end;
$$;

create or replace function public.enviar_mensagem_conversa(p_id uuid, p_texto text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_conversa public.conversas;
  v_item_status public.status_item;
  v_texto text := public.validar_mensagem_conversa(p_texto);
begin
  select * into v_conversa from public.conversas
   where id = p_id and v_uid in (autor_item_id, interessado_id) for update;
  if not found then
    perform public.erro('nao_encontrado', 'Conversa não encontrada.');
  end if;
  select status into v_item_status from public.itens where id = v_conversa.item_id;
  if public.situacao_conversa(v_conversa.status, v_item_status) <> 'aberta' then
    perform public.erro('estado_invalido', 'Esta conversa foi encerrada e não recebe novas mensagens.');
  end if;
  perform public.exigir_limite_conversa(v_uid, false);
  return public.registrar_mensagem_conversa(v_conversa, v_uid, v_texto);
end;
$$;

create or replace function public.marcar_conversa_lida(p_id uuid)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  update public.conversas set
    lida_autor_em = case when autor_item_id = (select auth.uid()) then clock_timestamp() else lida_autor_em end,
    lida_interessado_em = case when interessado_id = (select auth.uid()) then clock_timestamp() else lida_interessado_em end
  where id = p_id and (select auth.uid()) in (autor_item_id, interessado_id);
  update public.notificacoes set lida_em = now()
  where usuario_id = (select auth.uid()) and link = '/conversas/' || p_id and lida_em is null;
$$;

-- Qualquer lado pode encerrar a conversa (por exemplo, depois da entrega).
create or replace function public.encerrar_conversa(p_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_conversa public.conversas;
begin
  select * into v_conversa from public.conversas
   where id = p_id and v_uid in (autor_item_id, interessado_id) for update;
  if not found then
    perform public.erro('nao_encontrado', 'Conversa não encontrada.');
  end if;
  if v_conversa.status <> 'aberta' then
    return;
  end if;
  update public.conversas set status = 'encerrada', motivo_status = 'Encerrada por um dos participantes', atualizado_em = now()
   where id = p_id;
end;
$$;

create or replace function public.denunciar_mensagem(p_mensagem uuid, p_motivo text)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := public.exigir_usuario_ativo();
  v_conversa public.conversas;
  v_autor uuid;
  v_motivo text := public.exigir_motivo(p_motivo);
  v_id uuid;
begin
  select c.* into v_conversa
    from public.conversa_mensagens m join public.conversas c on c.id = m.conversa_id
   where m.id = p_mensagem and v_uid in (c.autor_item_id, c.interessado_id);
  if not found then
    perform public.erro('nao_encontrado', 'Mensagem não encontrada.');
  end if;
  select autor_id into v_autor from public.conversa_mensagens where id = p_mensagem;
  if v_autor = v_uid then
    perform public.erro('estado_invalido', 'Você não pode denunciar a própria mensagem.');
  end if;
  if exists (select 1 from public.conversa_denuncias
              where mensagem_id = p_mensagem and denunciante_id = v_uid and status = 'aberta') then
    perform public.erro('conflito', 'Você já denunciou esta mensagem. A secretaria vai analisar.');
  end if;
  insert into public.conversa_denuncias (mensagem_id, denunciante_id, motivo)
  values (p_mensagem, v_uid, v_motivo)
  returning id into v_id;
  perform public.notificar_admins('denuncia_recebida', 'Mensagem denunciada',
    'Um aluno denunciou uma mensagem em uma conversa.', '/admin/conversas/' || v_conversa.id);
  return v_id;
end;
$$;

-- -----------------------------------------------------------------------------
-- Leitura
-- -----------------------------------------------------------------------------
create or replace function public.minhas_conversas()
returns table (
  id uuid, item_id uuid, item_titulo text, item_tipo public.tipo_item, categoria_icone text,
  meu_papel text, outro_nome text, situacao text, ultima_mensagem text, ultima_em timestamptz, nao_lidas integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select c.id, i.id, i.titulo, i.tipo, cat.icone,
         case when c.autor_item_id = (select auth.uid()) then 'autor' else 'interessado' end,
         public.primeiro_nome(case when c.autor_item_id = (select auth.uid()) then pi.nome else pa.nome end),
         public.situacao_conversa(c.status, i.status),
         case when u.oculta then 'Mensagem removida pela secretaria' else left(u.texto, 120) end,
         coalesce(u.criado_em, c.criado_em),
         (select count(*)::integer from public.conversa_mensagens m
           where m.conversa_id = c.id and m.autor_id is distinct from (select auth.uid())
             and m.criado_em > coalesce(case when c.autor_item_id = (select auth.uid())
                                             then c.lida_autor_em else c.lida_interessado_em end, '-infinity'))
  from public.conversas c
  join public.itens i on i.id = c.item_id
  join public.categorias cat on cat.id = i.categoria_id
  join public.perfis pa on pa.id = c.autor_item_id
  join public.perfis pi on pi.id = c.interessado_id
  left join lateral (
    select m.texto, m.oculta, m.criado_em from public.conversa_mensagens m
    where m.conversa_id = c.id order by m.criado_em desc limit 1
  ) u on true
  where (select auth.uid()) in (c.autor_item_id, c.interessado_id)
  order by coalesce(u.criado_em, c.criado_em) desc
$$;

-- Conversa do usuário sobre um objeto (para o botão "Conversar" na página do objeto).
create or replace function public.minha_conversa_do_item(p_item uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select id from public.conversas
  where item_id = p_item and interessado_id = (select auth.uid())
$$;

-- O usuário pode começar uma conversa sobre este objeto agora? (mostra ou esconde o botão)
create or replace function public.conversa_disponivel(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.usuario_ativo() and exists (
    select 1 from public.itens i
    where i.id = p_item
      and i.criado_por <> (select auth.uid())
      and (
        (i.tipo = 'perdido' and i.status = 'publicado')
        or (i.tipo = 'encontrado' and i.status in ('publicado', 'em_devolucao')
            and exists (select 1 from public.solicitacoes s
                         where s.item_id = i.id and s.solicitante_id = (select auth.uid()) and s.status = 'aprovada')
            and not exists (select 1 from public.perfis p where p.id = i.criado_por and p.papel = 'admin'))
      )
  )
$$;

-- Detalhe: participantes veem primeiros nomes; a secretaria vê tudo, inclusive denúncias.
create or replace function public.obter_conversa(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_admin boolean := public.eh_admin();
  v_c public.conversas;
  v_papel text;
begin
  select * into v_c from public.conversas where id = p_id;
  if not found then
    return null;
  end if;
  v_papel := case when v_c.autor_item_id = v_uid then 'autor'
                  when v_c.interessado_id = v_uid then 'interessado'
                  when v_admin then 'admin' end;
  if v_papel is null then
    return null;
  end if;

  return (
    select jsonb_build_object(
      'id', v_c.id,
      'meu_papel', v_papel,
      'situacao', public.situacao_conversa(v_c.status, i.status),
      'motivo_status', v_c.motivo_status,
      'criado_em', v_c.criado_em,
      'item', jsonb_build_object('id', i.id, 'titulo', i.titulo, 'tipo', i.tipo, 'status', i.status,
                                 'categoria_icone', cat.icone),
      'autor_nome', public.primeiro_nome(pa.nome),
      'interessado_nome', public.primeiro_nome(pi.nome),
      'mensagens', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id,
          'lado', case when m.autor_id = v_c.autor_item_id then 'autor'
                       when m.autor_id = v_c.interessado_id then 'interessado' else 'removido' end,
          'minha', m.autor_id = v_uid,
          'texto', case when m.oculta and not v_admin then null else m.texto end,
          'oculta', m.oculta,
          'criado_em', m.criado_em,
          'denunciei', exists (select 1 from public.conversa_denuncias d
                                where d.mensagem_id = m.id and d.denunciante_id = v_uid and d.status = 'aberta')
        ) order by m.criado_em)
        from public.conversa_mensagens m where m.conversa_id = v_c.id), '[]'::jsonb),
      'administracao', case when v_admin then jsonb_build_object(
        'autor', jsonb_build_object('id', pa.id, 'nome', pa.nome, 'email', pa.email, 'turma', pa.turma),
        'interessado', jsonb_build_object('id', pi.id, 'nome', pi.nome, 'email', pi.email, 'turma', pi.turma),
        'status_registrado', v_c.status,
        'denuncias', coalesce((
          select jsonb_agg(jsonb_build_object(
            'id', d.id, 'mensagem_id', d.mensagem_id, 'motivo', d.motivo, 'status', d.status, 'criado_em', d.criado_em,
            'denunciante', public.primeiro_nome((select nome from public.perfis where id = d.denunciante_id)))
            order by d.criado_em)
          from public.conversa_denuncias d
          join public.conversa_mensagens m on m.id = d.mensagem_id
          where m.conversa_id = v_c.id), '[]'::jsonb)
      ) end
    )
    from public.itens i
    join public.categorias cat on cat.id = i.categoria_id
    join public.perfis pa on pa.id = v_c.autor_item_id
    join public.perfis pi on pi.id = v_c.interessado_id
    where i.id = v_c.item_id
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Secretaria (administração)
-- -----------------------------------------------------------------------------
create or replace function public.listar_conversas_admin(
  p_somente_denunciadas boolean default false, p_pagina integer default 1, p_por_pagina integer default 20
)
returns table (
  id uuid, item_id uuid, item_titulo text, autor_nome text, interessado_nome text, situacao text,
  total_mensagens integer, denuncias_abertas integer, atualizado_em timestamptz, total bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_por_pagina integer := least(greatest(coalesce(p_por_pagina, 20), 1), 100);
begin
  perform public.exigir_admin();
  return query
  select * from (
    select c.id, i.id as item_id, i.titulo, pa.nome, pi.nome, public.situacao_conversa(c.status, i.status),
           (select count(*)::integer from public.conversa_mensagens m where m.conversa_id = c.id),
           (select count(*)::integer from public.conversa_denuncias d
              join public.conversa_mensagens m on m.id = d.mensagem_id
             where m.conversa_id = c.id and d.status = 'aberta') as abertas,
           c.atualizado_em, count(*) over ()
    from public.conversas c
    join public.itens i on i.id = c.item_id
    join public.perfis pa on pa.id = c.autor_item_id
    join public.perfis pi on pi.id = c.interessado_id
  ) x
  where not coalesce(p_somente_denunciadas, false) or x.abertas > 0
  order by x.abertas desc, x.atualizado_em desc
  limit v_por_pagina offset (greatest(coalesce(p_pagina, 1), 1) - 1) * v_por_pagina;
end;
$$;

-- Oculta uma mensagem: as denúncias abertas dela viram procedentes.
create or replace function public.ocultar_mensagem(p_mensagem uuid, p_motivo text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_motivo text := public.exigir_motivo(p_motivo);
  v_msg public.conversa_mensagens;
begin
  select * into v_msg from public.conversa_mensagens where id = p_mensagem for update;
  if not found then
    perform public.erro('nao_encontrado', 'Mensagem não encontrada.');
  end if;
  update public.conversa_mensagens set oculta = true, motivo_ocultacao = v_motivo where id = p_mensagem;
  update public.conversa_denuncias set status = 'procedente', moderado_por = v_admin, moderado_em = now()
   where mensagem_id = p_mensagem and status = 'aberta';
  perform public.registrar_auditoria('ocultar_mensagem', 'conversas', v_msg.conversa_id::text,
    jsonb_build_object('mensagem_id', p_mensagem, 'motivo', v_motivo));
  perform public.notificar(v_msg.autor_id, 'aviso_admin', 'Mensagem removida pela secretaria',
    left('Uma mensagem sua foi removida. Motivo: ' || v_motivo, 500), '/conversas/' || v_msg.conversa_id);
end;
$$;

-- Arquiva as denúncias abertas de uma conversa sem ocultar nada.
create or replace function public.dispensar_denuncias_conversa(p_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_total integer;
begin
  update public.conversa_denuncias d set status = 'improcedente', moderado_por = v_admin, moderado_em = now()
   from public.conversa_mensagens m
   where m.id = d.mensagem_id and m.conversa_id = p_id and d.status = 'aberta';
  get diagnostics v_total = row_count;
  perform public.registrar_auditoria('dispensar_denuncias_conversa', 'conversas', p_id::text,
    jsonb_build_object('denuncias', v_total));
  return v_total;
end;
$$;

-- Bloqueia de vez uma conversa (ninguém mais envia mensagens) e avisa os dois lados.
create or replace function public.bloquear_conversa(p_id uuid, p_motivo text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_admin uuid := public.exigir_admin();
  v_motivo text := public.exigir_motivo(p_motivo);
  v_c public.conversas;
begin
  select * into v_c from public.conversas where id = p_id for update;
  if not found then
    perform public.erro('nao_encontrado', 'Conversa não encontrada.');
  end if;
  update public.conversas set status = 'bloqueada', motivo_status = v_motivo, atualizado_em = now() where id = p_id;
  perform public.registrar_auditoria('bloquear_conversa', 'conversas', p_id::text, jsonb_build_object('motivo', v_motivo));
  perform public.notificar(v_c.autor_item_id, 'aviso_admin', 'Conversa bloqueada pela secretaria',
    left('Motivo: ' || v_motivo, 500), '/conversas/' || p_id);
  perform public.notificar(v_c.interessado_id, 'aviso_admin', 'Conversa bloqueada pela secretaria',
    left('Motivo: ' || v_motivo, 500), '/conversas/' || p_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- LGPD
-- -----------------------------------------------------------------------------

-- Ao excluir a conta, o texto das mensagens da pessoa é apagado e as conversas dela são encerradas.
create or replace function public.anonimizar_conversas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.anonimizado_em is not null and old.anonimizado_em is null then
    update public.conversa_mensagens set texto = 'Mensagem apagada (conta excluída).'
     where autor_id = new.id;
    update public.conversas set status = 'encerrada', motivo_status = 'Conta de um participante excluída',
           atualizado_em = now()
     where new.id in (autor_item_id, interessado_id) and status = 'aberta';
  end if;
  return new;
end;
$$;

create trigger perfis_anonimizar_conversas
  after update of anonimizado_em on public.perfis
  for each row execute function public.anonimizar_conversas();

-- A exportação de dados passa a incluir as mensagens que a pessoa enviou.
alter function public.exportar_meus_dados() rename to exportar_meus_dados_base;
revoke execute on function public.exportar_meus_dados_base() from public, anon, authenticated;

create or replace function public.exportar_meus_dados()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  return public.exportar_meus_dados_base() || jsonb_build_object(
    'mensagens_em_conversas', coalesce((
      select jsonb_agg(jsonb_build_object('objeto', i.titulo, 'mensagem', m.texto, 'criado_em', m.criado_em)
                       order by m.criado_em)
      from public.conversa_mensagens m
      join public.conversas c on c.id = m.conversa_id
      join public.itens i on i.id = c.item_id
      where m.autor_id = v_uid), '[]'::jsonb));
end;
$$;

-- -----------------------------------------------------------------------------
-- Permissões
-- -----------------------------------------------------------------------------
revoke execute on function public.contato_proibido(text) from public;
revoke execute on function public.validar_mensagem_conversa(text) from public;
revoke execute on function public.exigir_limite_conversa(uuid, boolean) from public;
revoke execute on function public.registrar_mensagem_conversa(public.conversas, uuid, text) from public;
revoke execute on function public.anonimizar_conversas() from public;

revoke execute on function public.iniciar_conversa(uuid, text) from public;
revoke execute on function public.enviar_mensagem_conversa(uuid, text) from public;
revoke execute on function public.marcar_conversa_lida(uuid) from public;
revoke execute on function public.encerrar_conversa(uuid) from public;
revoke execute on function public.denunciar_mensagem(uuid, text) from public;
revoke execute on function public.minhas_conversas() from public;
revoke execute on function public.minha_conversa_do_item(uuid) from public;
revoke execute on function public.conversa_disponivel(uuid) from public;
revoke execute on function public.obter_conversa(uuid) from public;
revoke execute on function public.listar_conversas_admin(boolean, integer, integer) from public;
revoke execute on function public.ocultar_mensagem(uuid, text) from public;
revoke execute on function public.dispensar_denuncias_conversa(uuid) from public;
revoke execute on function public.bloquear_conversa(uuid, text) from public;
revoke execute on function public.exportar_meus_dados() from public;

grant execute on function public.iniciar_conversa(uuid, text) to authenticated;
grant execute on function public.enviar_mensagem_conversa(uuid, text) to authenticated;
grant execute on function public.marcar_conversa_lida(uuid) to authenticated;
grant execute on function public.encerrar_conversa(uuid) to authenticated;
grant execute on function public.denunciar_mensagem(uuid, text) to authenticated;
grant execute on function public.minhas_conversas() to authenticated;
grant execute on function public.minha_conversa_do_item(uuid) to authenticated;
grant execute on function public.conversa_disponivel(uuid) to authenticated;
grant execute on function public.obter_conversa(uuid) to authenticated;
grant execute on function public.listar_conversas_admin(boolean, integer, integer) to authenticated;
grant execute on function public.ocultar_mensagem(uuid, text) to authenticated;
grant execute on function public.dispensar_denuncias_conversa(uuid) to authenticated;
grant execute on function public.bloquear_conversa(uuid, text) to authenticated;
grant execute on function public.exportar_meus_dados() to authenticated;

-- >>>>> 20261204001400_avisos_email.sql
-- =============================================================================
-- Achados e Perdidos Digital — 1400: avisos por e-mail
--
-- Cada notificação importante (pedido aprovado, informações pedidas, nova mensagem…)
-- também pode ir por e-mail. O envio é feito pela Edge Function "enviar-avisos"
-- (supabase/functions), chamada por um Database Webhook em notificacoes (INSERT).
-- Quem não quiser receber desmarca a opção em "Meu perfil".
-- =============================================================================

alter table public.perfis
  add column avisos_email boolean not null default true;

-- A própria pessoa liga e desliga (mesma política de UPDATE dos demais campos do perfil).
grant update (avisos_email) on public.perfis to authenticated;

-- Tipos que geram e-mail (os demais ficam só no sino do site).
create or replace function public.tipos_aviso_email()
returns public.tipo_notificacao[]
language sql
immutable
set search_path = ''
as $$
  select array['solicitacao_aprovada', 'solicitacao_rejeitada', 'informacoes_solicitadas', 'correspondencia',
               'devolucao_confirmada', 'nova_mensagem', 'aviso_admin', 'solicitacao_recebida',
               'denuncia_recebida']::public.tipo_notificacao[]
$$;

-- Dados para montar o e-mail de uma notificação, ou null quando não deve ser enviado
-- (pessoa desativada, conta excluída, sem e-mail, aviso desligado ou tipo sem e-mail).
-- Só a Edge Function (chave de serviço, no servidor) pode chamar.
create or replace function public.dados_aviso_email(p_notificacao uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'email', p.email,
    'nome', public.primeiro_nome(p.nome),
    'tipo', n.tipo,
    'titulo', n.titulo,
    'mensagem', n.mensagem,
    'link', n.link,
    'escola', (select nome_instituicao from public.configuracoes where id = 1)
  )
  from public.notificacoes n
  join public.perfis p on p.id = n.usuario_id
  where n.id = p_notificacao
    and n.tipo = any (public.tipos_aviso_email())
    and p.avisos_email
    and p.situacao = 'ativo'
    and p.anonimizado_em is null
    and p.email is not null
$$;

revoke execute on function public.tipos_aviso_email() from public;
revoke execute on function public.dados_aviso_email(uuid) from public, anon, authenticated;
do $$
begin
  -- service_role existe no Supabase (e na simulação usada pelos testes).
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.dados_aviso_email(uuid) to service_role';
  end if;
end;
$$;
