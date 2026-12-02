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
