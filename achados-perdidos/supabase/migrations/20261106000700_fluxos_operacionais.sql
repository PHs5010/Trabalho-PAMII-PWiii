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
