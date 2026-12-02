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
