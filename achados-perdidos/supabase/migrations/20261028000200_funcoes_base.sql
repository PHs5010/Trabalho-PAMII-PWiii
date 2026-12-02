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
