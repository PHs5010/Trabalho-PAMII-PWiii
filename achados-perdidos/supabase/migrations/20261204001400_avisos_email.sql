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
