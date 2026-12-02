-- =============================================================================
-- Achados e Perdidos Digital — 0500: dados de referência
--
-- São configurações iniciais editáveis pela administração (não são dados de
-- demonstração). Dados fictícios ficam apenas em supabase/seed.sql.
-- =============================================================================

insert into public.configuracoes (id, dominios_permitidos)
values (1, array['aluno.cps.sp.gov.br'])
on conflict (id) do nothing;

-- Transições permitidas (docs/01-planejamento.md, seção 4.3).
-- Quem pode executar cada transição é verificado nas funções RPC.
insert into public.transicoes_status (entidade, de, para) values
  -- objetos
  ('item', 'em_moderacao', 'publicado'),
  ('item', 'em_moderacao', 'rejeitado'),
  ('item', 'em_moderacao', 'removido'),
  ('item', 'rejeitado',    'em_moderacao'),
  ('item', 'rejeitado',    'removido'),
  ('item', 'publicado',    'em_devolucao'),
  ('item', 'publicado',    'devolvido'),
  ('item', 'publicado',    'resolvido'),
  ('item', 'publicado',    'arquivado'),
  ('item', 'publicado',    'removido'),
  ('item', 'publicado',    'em_moderacao'),
  ('item', 'em_devolucao', 'publicado'),
  ('item', 'em_devolucao', 'devolvido'),
  ('item', 'arquivado',    'publicado'),
  ('item', 'arquivado',    'removido'),
  -- solicitações
  ('solicitacao', 'pendente',               'em_analise'),
  ('solicitacao', 'pendente',               'aguardando_informacoes'),
  ('solicitacao', 'pendente',               'aprovada'),
  ('solicitacao', 'pendente',               'rejeitada'),
  ('solicitacao', 'pendente',               'cancelada'),
  ('solicitacao', 'em_analise',             'aguardando_informacoes'),
  ('solicitacao', 'em_analise',             'aprovada'),
  ('solicitacao', 'em_analise',             'rejeitada'),
  ('solicitacao', 'aguardando_informacoes', 'em_analise'),
  ('solicitacao', 'aguardando_informacoes', 'rejeitada'),
  ('solicitacao', 'aguardando_informacoes', 'cancelada'),
  ('solicitacao', 'aprovada',               'rejeitada');

insert into public.categorias (nome, slug, icone, ordem, campos_extras) values
  ('Roupas e agasalhos', 'roupas', 'shirt', 1,
    '[{"chave":"tamanho","rotulo":"Tamanho","max":20},{"chave":"tecido","rotulo":"Tecido ou material","max":40}]'),
  ('Garrafas e copos', 'garrafas', 'cup-soda', 2,
    '[{"chave":"capacidade","rotulo":"Capacidade aproximada","max":20}]'),
  ('Estojos e material escolar', 'material-escolar', 'pencil-ruler', 3, '[]'),
  ('Cadernos e livros', 'cadernos-livros', 'book-open', 4,
    '[{"chave":"disciplina","rotulo":"Disciplina ou título","max":60}]'),
  ('Eletrônicos', 'eletronicos', 'headphones', 5,
    '[{"chave":"modelo","rotulo":"Modelo","max":60}]'),
  ('Chaves', 'chaves', 'key-round', 6,
    '[{"chave":"quantidade","rotulo":"Quantidade de chaves","max":10},{"chave":"chaveiro","rotulo":"Chaveiro","max":60}]'),
  ('Documentos e cartões', 'documentos', 'id-card', 7, '[]'),
  ('Bolsas e mochilas', 'bolsas-mochilas', 'backpack', 8, '[]'),
  ('Acessórios', 'acessorios', 'glasses', 9, '[]'),
  ('Outros', 'outros', 'package', 99, '[]');

insert into public.locais (nome) values
  ('Sala de aula'), ('Pátio'), ('Cantina'), ('Biblioteca'), ('Quadra'),
  ('Laboratório'), ('Banheiros'), ('Corredores'), ('Secretaria'),
  ('Entrada / portaria'), ('Estacionamento'), ('Outro local');
