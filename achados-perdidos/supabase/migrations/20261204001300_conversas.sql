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
