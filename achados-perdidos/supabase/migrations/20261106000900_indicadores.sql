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
