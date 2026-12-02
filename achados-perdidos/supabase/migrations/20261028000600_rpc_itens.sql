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
