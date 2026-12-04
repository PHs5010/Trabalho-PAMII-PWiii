# Achados e Perdidos Digital

Plataforma web escolar para registrar, buscar e devolver objetos perdidos — tema “Como ajudar a escola
usando a tecnologia”.

**Tecnologias:** React 19 + TypeScript + Vite, Tailwind CSS 4, componentes no padrão shadcn/ui (Radix),
React Hook Form + Zod, TanStack Query, Lucide; Supabase (PostgreSQL, Auth, Storage) com Row Level Security.

## Funcionalidades

| Para                  | O que faz                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Visitantes            | Página inicial com busca, categorias, últimos encontrados e indicadores reais; busca com filtros (texto sem acento/tolerante a erros, categoria, cor, local, período, tipo, situação), ordenação e paginação; detalhes sem dados pessoais                                                                                                                                                                                                                                                      |
| Alunos e funcionários | Cadastro com e-mail institucional, login, recuperação de senha, perfil; registro de perdidos e encontrados com campos por categoria e até 3 fotos (sem metadados GPS); pedido de recuperação com verificação; mensagens com a administração; conversa protegida entre quem perdeu e quem encontrou (sem telefone, e-mail ou link); notificações no site e por e-mail; instalar como aplicativo no celular; correspondências sugeridas; denúncias anônimas; baixar ou excluir os próprios dados |
| Administração         | Moderação; análise de pedidos com características ocultas lado a lado; devolução em etapa própria; objetos, denúncias e usuários; indicadores com gráficos, taxa de recuperação e CSV; leitura e bloqueio de conversas; cartaz e etiquetas com QR Code; relatório mensal em PDF; configurações, categorias e locais; auditoria imutável                                                                                                                                                        |

**Fluxo de recuperação:** quem encontra entrega na secretaria e registra → o dono pede a recuperação
descrevendo detalhes não publicados → a administração compara com as características ocultas, pode pedir
mais informações e aprova ou rejeita → **aprovar não é entregar**: o objeto fica “em devolução” até a
confirmação presencial → confirmada, o objeto sai da busca e tudo fica no histórico e na auditoria.

## Executar

Requisito: Node.js 20+ (testado com 22).

**Sem instalar nada:** dê dois cliques em `entrega/achados-perdidos-demonstracao.html` (o site inteiro num único
arquivo, no modo demonstração, funciona sem internet). Gerado (e copiado para `entrega/`) por `npm run build:arquivo`.

**Modo demonstração (sem Supabase, para apresentar):**

```bash
npm install
npm run demo
```

Sem o `.env.local`, o site funciona inteiro no navegador com dados de exemplo e contas prontas
(`secretaria@demo.invalid`, `ana@demo.invalid`, `bruno@demo.invalid`; senha `Demo12345`).
Detalhes e roteiro para a apresentação: [modo demonstração](docs/tecnico/modo-demonstracao.md).

**Com Supabase (uso real na escola):**

```bash
cp .env.example .env.local   # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev
```

Veja o passo a passo em [implantação](docs/tecnico/implantacao.md).

## Segurança e privacidade (resumo)

- RLS em todas as tabelas, negação por padrão e privilégios por coluna; mudanças de estado só por
  funções no banco que verificam permissão e transição; auditoria e histórico gravados por triggers.
- O público nunca recebe o autor do anúncio nem as características ocultas; em objetos encontrados,
  marca e campos específicos também ficam ocultos (evita fraude). A pontuação de correspondência vista
  por usuários comuns usa só atributos públicos.
- Domínio institucional verificado no banco; papel de administrador nunca vem do navegador.
- Bucket de imagens privado, URLs temporárias, validação de tipo por conteúdo, metadados removidos.
- Cabeçalhos HTTP de segurança (CSP sem scripts externos, `frame-ancestors 'none'` etc.) em
  `vercel.json` / `public/_headers`, gerados de `config/cabecalhos-seguranca.ts`.
- LGPD: coleta mínima, política de privacidade, exportação e exclusão (anonimização) pelo próprio titular,
  retenção configurável, procedimento de incidentes no manual do administrador.

## Testes

```bash
npm run test:unit   # interface (Vitest + Testing Library) e verificações do projeto
npm run test:db     # banco: RLS, permissões, regras e fluxos (PostgreSQL local, TEST_DATABASE_URL)
npm test            # os dois acima
npm run test:e2e    # Playwright: fluxos, acessibilidade (axe, WCAG 2.1 AA), CSP e modo demonstração
npm run supabase:iniciar && npm run test:supabase   # site + Supabase de verdade no computador (Docker)
npm run lint && npm run typecheck && npm run build
```

Resultado da última execução: **229 testes Vitest** (94 de banco, 123 de interface e modo demonstração, 12 de
verificação do projeto) e **74 testes Playwright** (66 com a API simulada, incluindo acessibilidade no modo
escuro e o aplicativo instalável, 7 no modo demonstração — com conversa protegida, QR Code e relatório — e 1 do
arquivo único aberto direto do disco), todos aprovados. Mais **4 testes no Supabase real**
(`npm run test:supabase`): cadastro com e-mail de confirmação, troca de senha por e-mail, foto enviada ao
Storage, moderação, pedido, devolução, conversa protegida com filtro de contato no servidor, denúncia, bloqueio de
acesso entre alunos e acessibilidade — sem nenhuma simulação. `npm audit`: nenhuma vulnerabilidade.

Como cada camada é testada:

- **Banco**: as migrações reais são aplicadas do zero num PostgreSQL com uma simulação mínima de
  `auth`/`storage` do Supabase (`tests/banco/stub`); cada teste roda numa transação desfeita ao final.
  Inclui testes negativos (usuário comum chamando cada função administrativa, acesso a dados alheios etc.).
- **Interface**: cliente Supabase falso (`src/test/supabase-falso.ts`) para verificar o que a tela envia.
- **Ponta a ponta**: build de produção no Chromium com a API simulada (`tests/e2e/api-simulada.ts`).
- **Supabase real**: o site de produção contra o Supabase rodando no computador (Docker), sem simulação.
  Ainda não foi testado num projeto publicado na nuvem — veja [limitações](docs/tecnico/limitacoes.md).

## Estrutura de pastas

```
achados-perdidos/
├── entrega/                  O que se abre e apresenta
│   ├── achados-perdidos-demonstracao.html   site inteiro num arquivo (dois cliques, sem internet)
│   └── guia-do-codigo.html   explicação do código para estudar e apresentar
├── docs/                     Documentação (índice em docs/README.md)
│   ├── manuais/              manual do usuário e do administrador
│   ├── tecnico/              arquitetura, implantação, modo demonstração, limitações
│   └── planejamento/         planejamento da Fase 1 (registro histórico)
├── src/                      Código do site (React + TypeScript)
│   ├── main.tsx              ponto de entrada
│   ├── app/                  aplicação e rotas (app.tsx, router.tsx)
│   ├── pages/                páginas, separadas por quem acessa
│   │   ├── publico/          início, busca, detalhe do objeto, como funciona, privacidade
│   │   ├── auth/             entrar, cadastro, recuperar e redefinir senha
│   │   ├── usuario/          registrar/editar objeto, meus objetos, pedidos, notificações, perfil
│   │   └── admin/            painel da administração
│   ├── features/             lógica por funcionalidade (auth, itens, solicitações, conversas, impressão, notificações, denúncias, admin, config)
│   ├── components/
│   │   ├── ui/               componentes base (padrão shadcn/ui sobre Radix)
│   │   ├── layout/           cabeçalho, rodapé, logo, layout
│   │   └── common/           estados, paginação, diálogos, gráfico, linha do tempo
│   ├── demo/                 modo demonstração: banco no navegador e regras em TypeScript
│   ├── lib/                  cliente de dados, RPC tipado, erros, rótulos, imagens, CSV
│   ├── styles/global.css     design system (tokens de cor, fontes, tema claro e escuro)
│   ├── types/database.ts     tipos do banco
│   └── test/                 utilitários dos testes de interface
├── supabase/                 Banco de dados
│   ├── migrations/           esquema, funções, RLS, storage, fluxos, correspondências, indicadores, LGPD, conversas, e-mail
│   ├── functions/            função do servidor que envia os avisos por e-mail
│   ├── templates/            modelos dos e-mails de confirmação e de senha
│   ├── instalar-tudo.sql     todas as migrações num arquivo só (colar no SQL Editor)
│   └── seed.sql              dados de DEMONSTRAÇÃO ([DEMO], @demo.invalid) — nunca em produção
├── tests/                    Testes fora do código do site
│   ├── banco/                banco real: RLS, permissões, regras e fluxos (+ simulação do Supabase em stub/)
│   ├── e2e/                  ponta a ponta no navegador (Playwright)
│   └── projeto/              verificações do projeto (segredos, cabeçalhos, padrões, instalação)
├── config/                   cabeçalhos de segurança HTTP (usados no build e nos testes)
├── scripts/                  gerar-instalacao.sh (gera o instalar-tudo.sql) e copiar-entrega.mjs
├── public/                   arquivos estáticos (ícones, manifesto e service worker do app, _headers, _redirects)
└── README.md · CHANGELOG.md · CONTRIBUTING.md · arquivos de configuração das ferramentas
```

Os testes de interface ficam ao lado do código que testam (`*.test.tsx` em `src/`). Os arquivos de
configuração (`package.json`, `vite.config.ts`, `tsconfig*.json` etc.) ficam na raiz porque as
ferramentas os procuram lá.

## Desenvolvimento

```bash
npm run format       # formata todo o código (Prettier)
npm run verificar    # formatação, lint, tipos, testes e build — rode antes de entregar
```

Padrões de código e passo a passo para novas regras: [CONTRIBUTING.md](CONTRIBUTING.md).
Visão técnica: [arquitetura](docs/tecnico/arquitetura.md). Histórico: [CHANGELOG.md](CHANGELOG.md).

## Documentos

Índice completo: [docs/README.md](docs/README.md).

- [Modo demonstração (sem Supabase) e roteiro para a apresentação](docs/tecnico/modo-demonstracao.md)
- [Implantação (Supabase + Vercel/Netlify)](docs/tecnico/implantacao.md)
- [Manual do usuário](docs/manuais/manual-usuario.md)
- [Manual do administrador](docs/manuais/manual-administrador.md)
- [Limitações conhecidas](docs/tecnico/limitacoes.md)
- [Arquitetura](docs/tecnico/arquitetura.md)
- [Planejamento inicial (Fase 1)](docs/planejamento/01-planejamento.md)
