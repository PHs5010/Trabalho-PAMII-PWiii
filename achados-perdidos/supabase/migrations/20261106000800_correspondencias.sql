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
