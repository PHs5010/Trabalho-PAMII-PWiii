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
