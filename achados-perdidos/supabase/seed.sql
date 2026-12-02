-- =============================================================================
-- DADOS DE DEMONSTRAÇÃO — SOMENTE PARA AMBIENTE LOCAL OU APRESENTAÇÃO
--
-- NUNCA execute em produção. Tudo aqui é fictício e identificável:
--   * usuários com e-mail @demo.invalid (domínio reservado, não recebe e-mail)
--   * objetos com título iniciado por [DEMO]
-- Senha de todos os usuários de demonstração: Demo12345
-- O Supabase CLI aplica este arquivo em `supabase db reset`. Para remover:
--   delete from auth.users where email like '%@demo.invalid';  (após remover os objetos [DEMO])
-- =============================================================================

-- Libera temporariamente os e-mails de demonstração (a regra de domínio continua valendo para os demais).
update public.configuracoes
   set emails_permitidos = emails_permitidos || array['admin@demo.invalid', 'ana@demo.invalid', 'bruno@demo.invalid']
 where id = 1;

-- Os campos de token vazios ('') evitam erro de login do GoTrue com valores nulos.
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                        confirmation_token, recovery_token, email_change_token_new, email_change)
values
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-4000-8000-000000000001', 'authenticated', 'authenticated',
   'admin@demo.invalid', extensions.crypt('Demo12345', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nome":"Secretaria (demonstração)","vinculo":"funcionario"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-4000-8000-000000000002', 'authenticated', 'authenticated',
   'ana@demo.invalid', extensions.crypt('Demo12345', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nome":"Ana (demonstração)","vinculo":"aluno"}', now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'dddddddd-0000-4000-8000-000000000003', 'authenticated', 'authenticated',
   'bruno@demo.invalid', extensions.crypt('Demo12345', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}', '{"nome":"Bruno (demonstração)","vinculo":"aluno"}', now(), now(), '', '', '', '');

insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
select u.id::text, u.id, jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), 'email', now(), now(), now()
from auth.users u where u.email like '%@demo.invalid';

update public.configuracoes
   set emails_permitidos = array_remove(array_remove(array_remove(emails_permitidos,
       'admin@demo.invalid'), 'ana@demo.invalid'), 'bruno@demo.invalid')
 where id = 1;

update public.perfis set papel = 'admin' where id = 'dddddddd-0000-4000-8000-000000000001';

-- Objetos (inseridos diretamente; os triggers de histórico e validação continuam ativos).
insert into public.itens (id, tipo, titulo, descricao_publica, categoria_id, local_id, data_ocorrencia, cor, marca, status, criado_por, publicado_em, local_detalhe)
select v.id::uuid, v.tipo::public.tipo_item, '[DEMO] ' || v.titulo, v.descricao,
       (select id from public.categorias where slug = v.categoria), (select id from public.locais where nome = v.local),
       current_date - v.dias, v.cor, v.marca, 'em_moderacao', v.autor::uuid, null, v.detalhe
from (values
  ('dddddddd-1000-4000-8000-000000000001', 'encontrado', 'Garrafa térmica azul', 'Garrafa de metal encontrada sobre uma mesa.', 'garrafas', 'Cantina', 3, 'azul', 'Stanley', 'dddddddd-0000-4000-8000-000000000001', 'Perto do bebedouro'),
  ('dddddddd-1000-4000-8000-000000000002', 'encontrado', 'Blusa de moletom cinza', 'Blusa com capuz deixada na arquibancada.', 'roupas', 'Quadra', 5, 'cinza', null, 'dddddddd-0000-4000-8000-000000000001', null),
  ('dddddddd-1000-4000-8000-000000000003', 'encontrado', 'Estojo rosa com canetas', 'Estojo de tecido com várias canetas coloridas.', 'material-escolar', 'Biblioteca', 2, 'rosa', null, 'dddddddd-0000-4000-8000-000000000003', null),
  ('dddddddd-1000-4000-8000-000000000004', 'encontrado', 'Chaveiro com três chaves', 'Chaveiro metálico com três chaves.', 'chaves', 'Pátio', 20, 'prata', null, 'dddddddd-0000-4000-8000-000000000001', null),
  ('dddddddd-1000-4000-8000-000000000005', 'perdido', 'Garrafa térmica azul', 'Perdi minha garrafa azul de metal no intervalo.', 'garrafas', 'Cantina', 4, 'azul', 'Stanley', 'dddddddd-0000-4000-8000-000000000002', null),
  ('dddddddd-1000-4000-8000-000000000006', 'perdido', 'Fone de ouvido branco', 'Fone sem fio com estojo branco.', 'eletronicos', 'Sala de aula', 6, 'branco', null, 'dddddddd-0000-4000-8000-000000000003', 'Sala 12')
) as v(id, tipo, titulo, descricao, categoria, local, dias, cor, marca, autor, detalhe);

insert into public.itens_detalhes_privados (item_id, caracteristicas_identificacao)
select id, 'Característica de demonstração: adesivo de estrela na base.' from public.itens where titulo like '[DEMO]%';

-- Publica (o estojo do Bruno fica em moderação para demonstrar a fila).
update public.itens set status = 'publicado', publicado_em = now()
 where titulo like '[DEMO]%' and id <> 'dddddddd-1000-4000-8000-000000000003';

-- Um pedido em análise e uma devolução já concluída.
insert into public.solicitacoes (id, item_id, solicitante_id, justificativa, caracteristicas_informadas)
values ('dddddddd-2000-4000-8000-000000000001', 'dddddddd-1000-4000-8000-000000000001', 'dddddddd-0000-4000-8000-000000000002',
        'Perdi minha garrafa na cantina na segunda-feira.', 'Tem um adesivo de estrela na base.');
update public.solicitacoes set status = 'em_analise' where id = 'dddddddd-2000-4000-8000-000000000001';

update public.itens set status = 'devolvido' where id = 'dddddddd-1000-4000-8000-000000000004';
insert into public.devolucoes (item_id, recebedor_nome, entregue_por, data_devolucao, observacoes)
values ('dddddddd-1000-4000-8000-000000000004', 'Carlos (demonstração)', 'dddddddd-0000-4000-8000-000000000001', current_date - 1, 'Registro de demonstração.');
