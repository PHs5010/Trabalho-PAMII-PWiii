# Histórico de versões

Formato baseado em [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/).

## [1.11.0] — 2026-12-05

Logo própria.

### Adicionado

- Logo do Achados & Perdidos: uma lupa que encontra a etiqueta de um objeto, no degradê índigo → violeta
  com detalhe âmbar. Aparece no topo e no rodapé do site (componente `SimboloLogo` em
  `components/layout/logo.tsx`), na aba do navegador (`public/favicon.svg`), no ícone do aplicativo no
  celular (`public/icones`), no cartaz com QR Code e no relatório mensal em PDF.

## [1.10.1] — 2026-12-04

Código mais fácil de ler e documentação em dia.

### Alterado

- Comentários explicando cada parte das páginas, componentes e regras: todo componente, função e ação
  importante agora diz para que serve, e as rotas e os tipos do banco estão divididos em seções.
- Código repetido reunido: nome dos meses (`nomeMes` em `lib/rotulos.ts`) e filtros guardados no endereço da
  página (`lib/use-filtros-endereco.ts`).
- Documentação atualizada: README, arquitetura, limitações, guias das pastas e guia do código agora incluem a
  conversa protegida, o aplicativo, o QR Code, o relatório em PDF, os avisos por e-mail e os testes no Supabase
  real; removidas frases que não valiam mais (ex.: "sem contato entre alunos", "tema só claro", cor verde).
- Textos de "TCC" e "banca" trocados por "projeto" e "apresentação".

## [1.10.0] — 2026-12-04

Conversa entre alunos, aplicativo no celular, QR Code, relatório em PDF e avisos por e-mail.

### Adicionado

- **Conversas protegidas entre alunos** (migração `1300`): quem perdeu e quem encontrou conversam pela
  plataforma. Num anúncio de objeto perdido, qualquer aluno usa "Acho que encontrei"; num objeto encontrado por
  outro aluno, a conversa abre depois que a secretaria aprova o pedido. Cada lado vê só o primeiro nome do outro;
  o servidor recusa telefone, e-mail, links e redes sociais (o navegador avisa antes, com a mesma regra em
  `src/lib/contato.ts`); toda mensagem pode ser denunciada; a secretaria lê todas as conversas, oculta mensagens
  e bloqueia conversas (Administração → Conversas), tudo auditado. Limite anti-spam, aviso no sino, contador de
  não lidas, exclusão de conta apaga o texto das mensagens e a exportação LGPD inclui as mensagens enviadas.
- **Aplicativo instalável (PWA)**: manifesto, ícones novos, service worker que abre as telas sem internet
  (dados nunca ficam em cache) e botão "Instalar aplicativo" no rodapé.
- **Cartaz e etiquetas com QR Code** (Administração → Cartaz e etiquetas): cartaz A4 para os corredores e
  etiquetas para colar nos objetos guardados, com código curto; atalho "Etiqueta" na página do objeto.
- **Relatório mensal em PDF** para a direção, na página de Indicadores, sem dados pessoais.
- **Avisos por e-mail prontos no código** (migração `1400` e Edge Function `supabase/functions/enviar-avisos`):
  funcionam quando o site for publicado (passo a passo em `docs/tecnico/implantacao.md`). Cada pessoa pode
  desligar em Meu perfil.

### Alterado

- Termos de uso, perguntas frequentes e política de privacidade explicam as conversas protegidas.
- Ícone do site e e-mails de confirmação/nova senha na paleta índigo.

## [1.9.0] — 2026-12-03

Com a cara da Etec Prof. Camargo Aranha.

### Adicionado

- **Modo claro e modo escuro**: botão no cabeçalho (sol/lua). Sem escolha, segue o sistema; a escolha fica
  salva no navegador (`src/lib/tema.ts`, `src/components/layout/botao-tema.tsx`).
- **Endereço da escola** com link "Ver no mapa" no rodapé e no cartão da secretaria. Novo campo em
  Administração → Configurações (migração `1200`, que também preenche nome e endereço da Etec).
- Nome da escola na marca do site e no topo da página inicial (vem das configurações).
- Seis fotos reais novas nos exemplos (calculadora HP 12C, óculos, boné, pen drive, jaqueta jeans, cabo de
  carregador), com créditos.
- Testes de acessibilidade no modo escuro e do botão de tema.

### Alterado

- **Paleta nova, mais moderna**: índigo (`--marca`, botões principais, links e gráficos) com o topo da página
  inicial em degradê índigo → violeta, selo "AP" em degradê e cartões que sobem levemente ao passar o mouse.
  Modo escuro em azul-noite em vez de preto puro. O verde ficou só para estados ("Encontrado", sucesso).
  Todas as combinações continuam com contraste WCAG AA nos dois modos.
- Exemplos da demonstração reescritos: 14 objetos com foto, nomes realistas sem "(demonstração)", locais
  de uma Etec (laboratório de informática, auditório) e devoluções espalhadas pelos últimos meses, para os
  gráficos de indicadores ficarem completos.

## [1.8.0] — 2026-12-03

Pronto para uso real na escola.

### Adicionado

- Testes de ponta a ponta contra um **Supabase de verdade** rodando no computador (`npm run test:supabase`):
  cadastro com confirmação por e-mail, recusa de e-mail de fora da escola, troca de senha, foto no Storage,
  moderação, pedido, aprovação, devolução, auditoria, bloqueio entre alunos e acessibilidade.
- E-mails de confirmação, nova senha e troca de e-mail **em português**, com a identidade do site
  (`supabase/templates/`).
- `supabase/config.jsonc` e os comandos `supabase:iniciar` / `supabase:parar` para subir o Supabase local.
- Miniatura da foto de cada objeto em **Meus objetos**.

### Alterado

- Rodapé com texto de site institucional; o crédito do projeto fica na linha final.
- Área de administração alinhada à largura do resto do site.
- Passo a passo de implantação com os modelos de e-mail e o teste local com Docker.

### Corrigido

- Aviso do React Router no console ao abrir o site pela primeira vez.

## [1.7.0] — 2026-11-27

### Adicionado

- Fotos reais nos objetos de exemplo do modo demonstração, com licença livre e baixadas do Wikimedia Commons
  (`src/demo/fotos/`). O crédito de cada foto aparece na página do objeto e em `src/demo/fotos/CREDITOS.md`.
- **Guia do código** (`entrega/guia-do-codigo.html`): roteiro da apresentação, tecnologias, mapa das pastas,
  um exemplo do começo ao fim com trechos reais, segurança, testes, perguntas da apresentação e glossário.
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
