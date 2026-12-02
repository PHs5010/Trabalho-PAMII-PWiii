# Histórico de versões

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [1.7.0] — 2026-11-27

### Adicionado

- Fotos reais nos objetos de exemplo do modo demonstração, com licença livre e baixadas do Wikimedia Commons
  (`src/demo/fotos/`). O crédito de cada foto aparece na página do objeto e em `src/demo/fotos/CREDITOS.md`.
- **Guia do código** (`entrega/guia-do-codigo.html`): roteiro da apresentação, tecnologias, mapa das pastas,
  um exemplo do começo ao fim com trechos reais, segurança, testes, perguntas da banca e glossário.
- Arquivo `LEIA-ME.md` em `src/`, `src/pages/`, `src/features/`, `supabase/` e `tests/`, explicando cada pasta.

### Alterado

- Cards de objeto com foto em proporção 4:3. Os textos dos objetos de exemplo combinam com as fotos.

## [1.6.0] — 2026-11-27

### Adicionado

- Página **Termos de uso** (`/termos`), com regras de entrega e retirada, prazo de guarda, condutas
  proibidas e o papel da secretaria. O cadastro passa a pedir o aceite dos termos.
- **Contato da secretaria** (e-mail, telefone e horário de atendimento), editável em Administração →
  Configurações (migração `20261127001100_contato_secretaria.sql`). Ele aparece no rodapé, na página
  inicial, nos objetos, em “Como funciona” e nos termos.
- Perguntas frequentes sobre contato: todo contato passa pela secretaria, sem contato direto entre alunos.

### Alterado

- Fonte **Arial** em todo o site, no lugar de Inter e Instrument Serif. O site não baixa mais fontes.
- Interface mais compacta e profissional:
  - menos espaço vazio e títulos menores;
  - cards com borda;
  - duas colunas de objetos no celular;
  - indicadores lado a lado;
  - página inicial e página do objeto com o cartão “Fale com a secretaria” ocupando o espaço livre.

## [1.5.0] — 2026-11-27

### Alterado

- Pastas reorganizadas, sem remover nada:
  - `entrega/` guarda o arquivo da demonstração, atualizado automaticamente por `npm run build:arquivo`;
  - `docs/` foi dividida em `manuais/`, `tecnico/` e `planejamento/`, com um índice próprio;
  - as páginas foram separadas por quem as acessa (`publico/`, `auth/`, `usuario/`, `admin/`);
  - a aplicação e as rotas foram para `src/app/` e os estilos para `src/styles/global.css`;
  - todos os testes fora do código do site estão em `tests/` (`banco/`, `e2e/`, `projeto/`);
  - os cabeçalhos de segurança foram para `config/`.
- README com o mapa completo das pastas.

## [1.4.0] — 2026-11-25

### Alterado

- Novo design “minimalista limpo”: fundo branco, preto e cinzas com um único acento verde, linhas finas
  sem sombras, títulos grandes em Instrument Serif e textos em Inter.
- Página inicial redesenhada (título grande, busca em destaque, indicadores em números grandes,
  categorias em lista) e cards de objeto sem moldura.
- Tema escuro refeito na mesma linha, com contraste WCAG AA conferido.

## [1.3.0] — 2026-11-25

### Adicionado

- Nova identidade visual “caneta, marca-texto e caderno”: paleta azul-caneta e amarelo marca-texto,
  fonte Bricolage Grotesque nos títulos, cards de objeto em formato de etiqueta, novo logo.
- Tema escuro automático (segue o sistema), com contraste WCAG AA conferido nos dois temas.
- Prettier (com ordenação de classes do Tailwind), EditorConfig e scripts `format`, `format:check` e `verificar`.
- Cabeçalho de documentação em todos os módulos, guia de arquitetura, guia de contribuição e este histórico.

## [1.2.0] — 2026-11-25

### Adicionado

- Build de arquivo único (`npm run build:arquivo`): o site abre com dois cliques, sem instalar nada.

### Corrigido

- Grades de página que podiam empurrar o conteúdo para baixo do rodapé (uso de `minmax(0, …fr)`).

## [1.1.0] — 2026-11-18

### Adicionado

- Modo demonstração: o site funciona sem Supabase, com dados de exemplo no navegador.

## [1.0.0] — 2026-11-06

### Adicionado

- Plataforma completa: cadastro e busca de objetos, pedidos de recuperação, moderação, devolução,
  notificações, denúncias, correspondências, indicadores, configurações e LGPD, com RLS no banco.
