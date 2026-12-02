-- =============================================================================
-- Achados e Perdidos Digital — 0400: armazenamento de imagens
--
-- Bucket privado. Caminho obrigatório: itens/{item_id}/{arquivo}
-- Tamanho e tipo também são limitados pelo próprio bucket (aplicado pelo Storage).
-- =============================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('item-imagens', 'item-imagens', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Extrai o id do objeto do caminho, devolvendo null se o formato for inválido.
create or replace function public.item_do_caminho(p_caminho text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case
    when split_part(p_caminho, '/', 1) = 'itens'
     and split_part(p_caminho, '/', 2) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     and split_part(p_caminho, '/', 3) ~ '^[A-Za-z0-9_-]{1,80}\.(jpg|jpeg|png|webp)$'
     and split_part(p_caminho, '/', 4) = ''
    then split_part(p_caminho, '/', 2)::uuid
  end
$$;

-- O autor pode enviar até 3 imagens enquanto o objeto ainda não foi encerrado.
create or replace function public.pode_enviar_imagem(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_item is not null
    and public.usuario_ativo()
    and exists (
      select 1 from public.itens i
      where i.id = p_item
        and i.criado_por = (select auth.uid())
        and i.status in ('em_moderacao', 'rejeitado', 'publicado')
    )
    and (
      select count(*) from storage.objects o
      where o.bucket_id = 'item-imagens' and o.name like 'itens/' || p_item::text || '/%'
    ) < 3
$$;

create or replace function public.pode_ver_imagem(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_item is not null and exists (
    select 1 from public.itens i
    where i.id = p_item
      and (
        i.status in ('publicado', 'em_devolucao')
        or i.criado_por = (select auth.uid())
        or public.eh_admin()
      )
  )
$$;

create or replace function public.pode_remover_imagem(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select p_item is not null and (
    public.eh_admin()
    or (public.usuario_ativo() and exists (
      select 1 from public.itens i
      where i.id = p_item
        and i.criado_por = (select auth.uid())
        and i.status in ('em_moderacao', 'rejeitado', 'publicado')
    ))
  )
$$;

-- Usa função SECURITY DEFINER porque a tabela itens tem RLS próprio (só autor/admin).
create policy item_imagens_leitura on public.item_imagens
  for select to anon, authenticated
  using (public.pode_ver_imagem(item_id));

grant execute on function public.item_do_caminho(text) to anon, authenticated;
grant execute on function public.pode_enviar_imagem(uuid) to authenticated;
grant execute on function public.pode_ver_imagem(uuid) to anon, authenticated;
grant execute on function public.pode_remover_imagem(uuid) to authenticated;

create policy item_imagens_enviar on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'item-imagens'
    and public.pode_enviar_imagem(public.item_do_caminho(name))
  );

create policy item_imagens_ver on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'item-imagens'
    and public.pode_ver_imagem(public.item_do_caminho(name))
  );

create policy item_imagens_remover on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'item-imagens'
    and public.pode_remover_imagem(public.item_do_caminho(name))
  );
-- Não há política de UPDATE: arquivos não podem ser sobrescritos.
