# Achados e Perdidos Digital — Fase 1: Planejamento

> Documento técnico de planejamento. Versão 0.1 — 28/10/2026.
> Documento da Fase 1 (planejamento), mantido como registro. O sistema implementado e suas diferenças em relação a este plano estão descritos no [README](../../README.md) e em [limitações](../tecnico/limitacoes.md).

---

## 1. Proposta técnica resumida

Aplicação web responsiva (SPA) em **React + TypeScript + Vite**, estilizada com **Tailwind CSS + shadcn/ui**, consumindo o **Supabase** (PostgreSQL, Auth, Storage).

Decisão central de arquitetura: **as regras de negócio e de permissão ficam no banco de dados**, não no navegador.

- Toda tabela tem **Row Level Security (RLS)** habilitada.
- Operações que mudam estado (aprovar publicação, decidir solicitação, confirmar devolução, alterar papel de usuário) são **funções PostgreSQL (RPC)** com validação de permissão e de transição de estado. O cliente não faz `UPDATE status = ...` diretamente.
- Leituras públicas passam por **funções/visões que só expõem colunas seguras** (sem autor, sem características ocultas).
- Auditoria e histórico de estados são gravados por **triggers**, impossíveis de pular pelo cliente.

O front-end é responsável por UX e validação de conveniência (Zod); o banco repete as validações essenciais com `CHECK`, `NOT NULL`, `FOREIGN KEY`, enums e funções.

**Por que não um back-end Node separado?** Para um projeto escolar, o Supabase com RLS + funções SQL oferece segurança verificável no servidor com menos peças móveis. Edge Functions só serão usadas se algo exigir a chave `service_role` (ex.: e-mails transacionais customizados) — essa chave nunca vai ao navegador.

---

## 2. Arquitetura recomendada

```mermaid
flowchart LR
  subgraph Navegador
    UI[React + TS<br/>shadcn/ui + Tailwind]
    RQ[TanStack Query<br/>cache e estados]
    ZOD[Zod + React Hook Form]
  end
  subgraph Supabase
    AUTH[Supabase Auth<br/>e-mail + senha]
    API[PostgREST<br/>tabelas + RPC]
    DB[(PostgreSQL<br/>RLS, triggers, funções)]
    ST[Storage<br/>bucket privado de imagens]
  end
  UI --> RQ --> API --> DB
  UI --> AUTH
  UI --> ST
  ST -. políticas consultam .-> DB
  AUTH -. trigger cria perfil .-> DB
```

| Camada                | Tecnologia                                                  | Papel                                                              |
| --------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| Interface             | React 18/19 + TypeScript + Vite                             | SPA, roteamento com React Router                                   |
| Estilo/componentes    | Tailwind CSS + shadcn/ui (Radix) + Lucide                   | Componentes acessíveis (teclado, ARIA)                             |
| Dados no cliente      | TanStack Query + supabase-js                                | Cache, paginação, estados de carregamento/erro                     |
| Formulários           | React Hook Form + Zod                                       | Validação com mensagens em pt-BR                                   |
| Gráficos              | Recharts                                                    | Dashboard administrativo                                           |
| Back-end              | Supabase (PostgREST, Auth, Storage)                         | API e autenticação                                                 |
| Banco                 | PostgreSQL 15+                                              | Regras, RLS, busca textual (`portuguese` + `unaccent` + `pg_trgm`) |
| Testes                | Vitest + RTL; testes SQL de RLS; Playwright                 | Unidade, integração de banco e ponta a ponta                       |
| Hospedagem (sugestão) | Vercel ou Netlify (front) + Supabase Cloud (plano gratuito) | Implantação                                                        |

Bibliotecas adicionais justificadas: **TanStack Query** (evita reimplementar cache/estado de requisições), **Recharts** (gráficos), **date-fns** (datas pt-BR), **browser-image-compression** ou canvas nativo (redimensionar e **remover metadados EXIF/GPS** das fotos antes do upload).

---

## 3. Requisitos

### 3.1 Requisitos funcionais

| ID   | Requisito                                                                                                                                  | Ator          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------ | ------------- |
| RF01 | Página inicial com busca, atalhos, categorias, últimos encontrados, “como funciona” e indicadores reais (ou mensagem de ausência de dados) | Todos         |
| RF02 | Cadastro com nome, e-mail e senha; login; logout; recuperação de senha; verificação de e-mail (quando habilitada)                          | Visitante     |
| RF03 | Política de acesso configurável: cadastro aberto, restrito a domínio institucional e/ou sujeito a aprovação administrativa                 | Admin         |
| RF04 | Perfil do usuário (nome, vínculo aluno/funcionário, turma opcional) e tratamento de conta pendente/desativada                              | Usuário       |
| RF05 | Cadastro de objeto (perdido/encontrado) com todos os campos do item 6.3 do escopo, campos extras por categoria e até 3 imagens             | Usuário       |
| RF06 | Moderação: objetos encontrados (e, se configurado, perdidos) entram como “em moderação”                                                    | Admin         |
| RF07 | Busca textual + filtros (categoria, cor, local, período, tipo, situação), ordenação e paginação                                            | Todos         |
| RF08 | Página de detalhes sem dados pessoais e sem características ocultas                                                                        | Todos         |
| RF09 | Solicitação de recuperação com justificativa e características não públicas                                                                | Usuário       |
| RF10 | Análise da solicitação: em análise, pedir informações, aprovar, rejeitar; usuário pode cancelar enquanto pendente/aguardando               | Admin/Usuário |
| RF11 | Registro de devolução em etapa própria, posterior à aprovação                                                                              | Admin         |
| RF12 | Painel do usuário: meus objetos, minhas solicitações, notificações, histórico                                                              | Usuário       |
| RF13 | Dashboard administrativo com indicadores, gráficos, filtros e listagens paginadas                                                          | Admin         |
| RF14 | Central de notificações persistidas, com marcação de lida                                                                                  | Usuário       |
| RF15 | Sugestões de correspondência perdido ↔ encontrado com pontuação explicável                                                                 | Usuário/Admin |
| RF16 | Denúncias anônimas para o público e fila de moderação                                                                                      | Usuário/Admin |
| RF17 | Gestão de usuários (aprovar, desativar, promover/rebaixar)                                                                                 | Admin         |
| RF18 | Gestão de categorias, locais e configurações                                                                                               | Admin         |
| RF19 | Log de auditoria das ações relevantes, consultável por admin                                                                               | Admin         |
| RF20 | Política de privacidade e termos visíveis; consentimento no cadastro de objeto                                                             | Todos         |
| RF21 | Exclusão/anonimização da conta a pedido do titular (LGPD)                                                                                  | Usuário/Admin |

### 3.2 Requisitos não funcionais

| ID    | Requisito                                              | Critério verificável                                                                   |
| ----- | ------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| RNF01 | Segurança: RLS em 100% das tabelas do esquema `public` | Teste SQL lista tabelas sem RLS e falha se houver alguma                               |
| RNF02 | Permissões verificadas no banco                        | Testes negativos: usuário comum não consegue alterar papel, aprovar, ver dados alheios |
| RNF03 | Privacidade por padrão (LGPD, menores)                 | Nenhum dado pessoal em endpoints públicos (teste)                                      |
| RNF04 | Responsividade 360 px → 1440 px                        | Verificação Playwright em viewport móvel e desktop                                     |
| RNF05 | Acessibilidade WCAG 2.1 AA (meta)                      | `axe-core` sem violações sérias nas páginas principais; navegação por teclado          |
| RNF06 | Desempenho                                             | Listagem paginada (≤ 12 itens/página); imagens redimensionadas (≤ 1600 px, WebP/JPEG)  |
| RNF07 | Idioma pt-BR em toda a interface e mensagens de erro   | Revisão + testes de componentes                                                        |
| RNF08 | Manutenibilidade                                       | TypeScript estrito, ESLint, tipos gerados do banco, migrações versionadas              |
| RNF09 | Reprodutibilidade                                      | `supabase db reset` recria o banco do zero a partir das migrações                      |
| RNF10 | Segredos fora do repositório                           | `.env` no `.gitignore`; apenas `.env.example` versionado                               |
| RNF11 | Tratamento seguro de erros                             | Mensagens amigáveis ao usuário; sem stack trace/SQL na interface                       |

---

## 4. Modelo inicial do banco de dados

### 4.1 Diagrama entidade-relacionamento

```mermaid
erDiagram
  AUTH_USERS ||--|| PERFIS : "1:1"
  PERFIS ||--o{ ITENS : registra
  CATEGORIAS ||--o{ ITENS : classifica
  LOCAIS ||--o{ ITENS : "perdido/encontrado em"
  ITENS ||--o| ITENS_DETALHES_PRIVADOS : "características ocultas"
  ITENS ||--o{ ITEM_IMAGENS : possui
  ITENS ||--o{ SOLICITACOES : recebe
  PERFIS ||--o{ SOLICITACOES : envia
  SOLICITACOES ||--o{ SOLICITACAO_MENSAGENS : esclarecimentos
  ITENS ||--o| DEVOLUCOES : "concluída por"
  SOLICITACOES ||--o| DEVOLUCOES : origina
  ITENS ||--o{ HISTORICO_STATUS : registra
  SOLICITACOES ||--o{ HISTORICO_STATUS : registra
  PERFIS ||--o{ NOTIFICACOES : recebe
  PERFIS ||--o{ DENUNCIAS : faz
  ITENS ||--o{ DENUNCIAS : alvo
  PERFIS ||--o{ AUDITORIA : ator
```

### 4.2 Tabelas (resumo)

Todas as chaves primárias são `uuid` (`gen_random_uuid()`), salvo tabelas de domínio pequenas (`smallint`). Datas em `timestamptz`.

| Tabela                    | Colunas principais                                                                                                                                                                                                                                                                                | Restrições / índices                                                                                                                                               |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `perfis`                  | `id` (FK → `auth.users`), `nome`, `vinculo` (`aluno`/`funcionario`), `turma` (opcional), `papel` (`usuario`/`admin`), `situacao` (`pendente`/`ativo`/`desativado`), `criado_em`, `atualizado_em`                                                                                                  | Trigger impede o próprio usuário de alterar `papel`/`situacao`; nome 2–100 caracteres                                                                              |
| `configuracoes`           | linha única: `exige_aprovacao_cadastro`, `dominios_permitidos text[]`, `moderar_perdidos`, `permitir_aluno_registrar_encontrado`, `local_retirada`, `instrucoes_retirada`, `dias_retencao`                                                                                                        | `CHECK (id = 1)`                                                                                                                                                   |
| `categorias`              | `id`, `nome`, `slug`, `icone`, `campos_extras jsonb` (definição dos campos específicos), `ativa`                                                                                                                                                                                                  | `slug` único                                                                                                                                                       |
| `locais`                  | `id`, `nome`, `descricao`, `ativo`                                                                                                                                                                                                                                                                | `nome` único                                                                                                                                                       |
| `itens`                   | `id`, `tipo` (`perdido`/`encontrado`), `titulo`, `descricao_publica`, `categoria_id`, `local_id`, `local_detalhe`, `data_ocorrencia` (date), `cor`, `marca`, `dados_extras jsonb`, `status`, `criado_por`, `criado_em`, `publicado_em`, `atualizado_em`, `removido_em`, `busca tsvector` (gerada) | `CHECK` de tamanhos; `data_ocorrencia <= hoje`; índices GIN em `busca` e trigram em `titulo`; índices em (`status`,`tipo`,`criado_em`), `categoria_id`, `local_id` |
| `itens_detalhes_privados` | `item_id` (PK/FK), `caracteristicas_identificacao`, `informacoes_complementares`                                                                                                                                                                                                                  | Visível só ao autor e admins — separado para que RLS de linha proteja as colunas sensíveis                                                                         |
| `item_imagens`            | `id`, `item_id`, `caminho_storage`, `mime`, `tamanho_bytes`, `largura`, `altura`, `ordem`, `criado_em`                                                                                                                                                                                            | `mime IN (jpeg, png, webp)`; `tamanho_bytes <= 5 MB`; máx. 3 por item (trigger)                                                                                    |
| `solicitacoes`            | `id`, `item_id`, `solicitante_id`, `justificativa`, `caracteristicas_informadas`, `status`, `motivo_decisao`, `analisado_por`, `criado_em`, `atualizado_em`                                                                                                                                       | Índice único parcial (`item_id`,`solicitante_id`) para status ativos; só para itens `encontrado` publicados                                                        |
| `solicitacao_mensagens`   | `id`, `solicitacao_id`, `autor_id`, `mensagem`, `criado_em`                                                                                                                                                                                                                                       | Pedido de informação e resposta                                                                                                                                    |
| `devolucoes`              | `id`, `item_id` (único), `solicitacao_id`, `recebedor_id` (ou `recebedor_nome` quando sem conta), `entregue_por` (admin), `data_devolucao`, `observacoes`, `confirmado_em`                                                                                                                        | Só admin; uma devolução por item                                                                                                                                   |
| `historico_status`        | `id`, `entidade` (`item`/`solicitacao`), `entidade_id`, `status_anterior`, `status_novo`, `ator_id`, `motivo`, `criado_em`                                                                                                                                                                        | Gravado por trigger; somente inserção                                                                                                                              |
| `notificacoes`            | `id`, `usuario_id`, `tipo`, `titulo`, `mensagem`, `link`, `lida_em`, `criado_em`                                                                                                                                                                                                                  | Índice (`usuario_id`,`lida_em`)                                                                                                                                    |
| `denuncias`               | `id`, `item_id`, `denunciante_id`, `motivo` (enum), `detalhes`, `status` (`aberta`/`em_analise`/`procedente`/`improcedente`), `decisao`, `moderado_por`, `criado_em`                                                                                                                              | Único (`item_id`,`denunciante_id`) enquanto aberta; denunciante nunca exposto publicamente                                                                         |
| `auditoria`               | `id`, `ator_id`, `acao`, `entidade`, `entidade_id`, `detalhes jsonb` (sem dados sensíveis), `criado_em`                                                                                                                                                                                           | Somente inserção (sem UPDATE/DELETE por política); leitura só admin                                                                                                |

> Papéis: um único campo `perfis.papel` (`usuario`, `admin`) é suficiente para o escopo. Aluno e funcionário têm as mesmas permissões; a diferença fica em `vinculo`. A estrutura permite acrescentar um papel `moderador` no futuro sem migração disruptiva (enum + função `tem_papel()`).

### 4.3 Estados e transições

**Objeto (`itens.status`)**

```mermaid
stateDiagram-v2
  [*] --> em_moderacao: cadastro (encontrado, ou perdido se moderado)
  [*] --> publicado: cadastro (perdido sem moderação)
  em_moderacao --> publicado: admin aprova
  em_moderacao --> rejeitado: admin rejeita
  rejeitado --> em_moderacao: autor corrige e reenvia
  publicado --> em_devolucao: solicitação aprovada (encontrado)
  em_devolucao --> publicado: aprovação revertida / dono não comparece
  em_devolucao --> devolvido: devolução confirmada
  publicado --> resolvido: autor marca perdido como recuperado
  publicado --> arquivado: prazo de retenção / doação
  publicado --> removido: admin remove (soft delete) ou denúncia procedente
  devolvido --> [*]
```

**Solicitação de recuperação (`solicitacoes.status`)**

```mermaid
stateDiagram-v2
  [*] --> pendente
  pendente --> em_analise: admin assume
  pendente --> cancelada: solicitante cancela
  em_analise --> aguardando_informacoes: admin pede esclarecimento
  aguardando_informacoes --> em_analise: solicitante responde
  aguardando_informacoes --> cancelada: solicitante cancela
  em_analise --> aprovada
  em_analise --> rejeitada
  aprovada --> [*]
  rejeitada --> [*]
  cancelada --> [*]
```

Regras ligadas às transições: ao aprovar uma solicitação, as demais solicitações ativas do mesmo item permanecem em espera (não são rejeitadas automaticamente) até a devolução ser confirmada; então são encerradas como `rejeitada` com motivo “objeto devolvido a outra pessoa”, com notificação. As transições são validadas por uma função `transicao_permitida(entidade, de, para)` usada pelas RPCs e reforçada por trigger.

---

## 5. Fluxos principais

### 5.1 Cadastro e acesso

```mermaid
flowchart TD
  A[Visitante preenche nome, e-mail, senha, vínculo] --> B{Domínio permitido?<br/>se configurado}
  B -- não --> X[Erro claro: use e-mail institucional]
  B -- sim --> C[Supabase Auth cria usuário]
  C --> D[Trigger cria perfil<br/>situação = pendente ou ativo]
  D --> E{Verificação de e-mail ativa?}
  E -- sim --> F[Usuário confirma pelo link]
  E -- não --> G
  F --> G{Exige aprovação?}
  G -- sim --> H[Tela 'aguardando aprovação'<br/>admin aprova no painel]
  G -- não --> I[Acesso liberado]
  H --> I
```

Conta desativada: o login funciona no Auth, mas todas as políticas exigem `situacao = 'ativo'`; a interface mostra aviso e encerra a sessão.

### 5.2 Publicação de objeto

1. Usuário ativo abre “Registrar objeto”, escolhe **perdido** ou **encontrado**.
2. Preenche o formulário; campos extras aparecem conforme a categoria.
3. Imagens são redimensionadas e têm metadados removidos no navegador, depois enviadas ao bucket privado em `itens/{item_id}/{uuid}.webp`.
4. O cliente gera o `id` do item antes do envio (**chave de idempotência**): reenvio repetido não cria duplicata; botão desabilitado durante o envio.
5. RPC `criar_item` valida no banco e define o status inicial (moderação ou publicado).
6. Admin aprova/rejeita na fila; autor é notificado.

> Orientação de processo recomendada: quem encontra um objeto entrega-o na secretaria/coordenação; o registro digital indica onde ele está guardado.

### 5.3 Busca

RPC `buscar_itens(texto, categoria, cor, local, de, ate, tipo, status, ordem, pagina)` com `SECURITY DEFINER`, que retorna **somente colunas públicas** de itens publicados (ou de qualquer status, se o chamador for admin). Busca textual com dicionário `portuguese` + `unaccent` (ex.: “garrafa azul” encontra “Garrafa térmica AZUL”) e tolerância a erros de digitação via `pg_trgm`. Paginação por página numerada com total.

### 5.4 Solicitação de recuperação

```mermaid
sequenceDiagram
  actor U as Solicitante
  participant S as Sistema (RPC + RLS)
  actor A as Administrador
  U->>S: solicitar_recuperacao(item, justificativa, características)
  S->>S: valida item encontrado+publicado, sem solicitação ativa duplicada
  S-->>A: notificação "nova solicitação"
  A->>S: assumir_analise / pedir_informacoes
  S-->>U: notificação "informações solicitadas"
  U->>S: responder_solicitacao(mensagem)
  A->>S: compara características informadas x ocultas
  A->>S: decidir_solicitacao(aprovada|rejeitada, motivo)
  S-->>U: notificação com decisão e instruções de retirada
```

O administrador vê lado a lado as características informadas e as ocultas; o solicitante **nunca** vê as ocultas (regra 12).

### 5.5 Devolução

1. Com solicitação **aprovada**, o objeto vai para `em_devolucao`.
2. O dono comparece ao local de retirada; o admin confere presencialmente.
3. Admin executa `confirmar_devolucao(item, solicitacao, data, observações)`.
4. Item → `devolvido`; sai das buscas públicas e de novas solicitações; permanece no histórico administrativo.
5. Solicitações concorrentes são encerradas e notificadas; auditoria registra quem entregou e quem recebeu.

Também é possível registrar devolução **sem solicitação online** (dono procurou pessoalmente), informando o recebedor — mantém os indicadores fiéis à realidade.

---

## 6. Estrutura de diretórios

```
achados-perdidos/
├── README.md
├── .env.example                 # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (sem segredos)
├── package.json  vite.config.ts  tsconfig.json  tailwind.config.ts  components.json
├── public/
├── src/
│   ├── main.tsx  App.tsx  router.tsx
│   ├── lib/                     # supabase client, utilitários, formatação de datas
│   ├── types/                   # database.types.ts (gerado pelo Supabase CLI)
│   ├── components/
│   │   ├── ui/                  # componentes shadcn/ui
│   │   ├── layout/              # cabeçalho, rodapé, navegação, guards de rota
│   │   └── common/              # estados vazio/erro/carregando, confirmação, paginação
│   ├── features/
│   │   ├── auth/                # login, cadastro, recuperar senha, contexto de sessão
│   │   ├── items/               # formulário, cards, detalhes, busca, imagens
│   │   ├── claims/              # solicitações de recuperação
│   │   ├── returns/             # devoluções
│   │   ├── notifications/
│   │   ├── reports/             # denúncias
│   │   ├── matches/             # sugestões de correspondência
│   │   ├── profile/             # perfil e painel do usuário
│   │   └── admin/               # dashboard, moderação, usuários, configurações, auditoria
│   ├── pages/                   # composição de rotas (finas; lógica em features/)
│   └── test/                    # setup do Vitest, utilitários de teste
├── supabase/
│   ├── config.toml
│   ├── migrations/              # 0001_esquema.sql, 0002_rls.sql, 0003_funcoes.sql, ...
│   ├── seed.sql                 # dados de DEMONSTRAÇÃO, marcados como tal
│   └── tests/                   # testes SQL de RLS e regras (pgTAP)
├── e2e/                         # testes Playwright
└── docs/
    ├── 01-planejamento.md       # este documento
    ├── arquitetura.md  banco-de-dados.md  seguranca-e-privacidade.md
    ├── manual-usuario.md  manual-administrador.md  implantacao.md
    ├── testes-e-resultados.md  limitacoes.md
    └── trabalho/                # documento do trabalho
```

---

## 7. Plano de segurança e privacidade

### 7.1 Controle de acesso

- **RLS em todas as tabelas**, negação por padrão. Funções auxiliares `eh_admin()` e `usuario_ativo()` (`SECURITY DEFINER`, `search_path` fixo) usadas nas políticas.
- **Escalada de privilégio impossível pelo cliente**: trigger em `perfis` rejeita mudança de `papel`/`situacao` que não venha da RPC administrativa; o primeiro admin é criado por script SQL documentado (não pela interface).
- RPCs privilegiadas checam `eh_admin()` e registram auditoria. Todas com `SET search_path = public, pg_temp`.
- Rotas protegidas no front são apenas UX; a proteção real é o banco.

### 7.2 Exposição de dados

- Itens públicos são lidos só via RPC/visão sem `criado_por`, sem dados de perfil e sem `itens_detalhes_privados`.
- Denunciante e solicitantes nunca aparecem para outros usuários.
- Coleta mínima: sem CPF, telefone, endereço, data de nascimento ou foto de perfil. Turma é opcional.
- Orientação no formulário: não fotografar documentos com dados visíveis, rostos ou cartões; aviso para não colocar dados pessoais na descrição pública.

### 7.3 Uploads

- Bucket **privado**; limite de 5 MB e tipos `image/jpeg`, `image/png`, `image/webp` configurados no próprio bucket.
- Políticas em `storage.objects`: escrita apenas pelo autor do item na pasta do item; leitura pública só se o item estiver publicado; admin lê tudo. Exibição por URL assinada de curta duração.
- Re-codificação no navegador remove EXIF (inclusive GPS). Validação do tipo também por _magic bytes_ no cliente; o bucket valida o MIME declarado. (Limitação documentada: sem antivírus/moderação automática de imagem.)

### 7.4 Autenticação e segredos

- Senhas exclusivamente no Supabase Auth (bcrypt); política de senha mínima de 8 caracteres.
- Somente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no front (chave pública por natureza; a proteção vem do RLS). `service_role` nunca no navegador nem no repositório.
- Limites de requisição do Supabase Auth para login/cadastro/recuperação; limites de negócio no banco (ex.: máx. 10 itens/dia e 5 solicitações ativas por usuário).

### 7.5 LGPD e menores de idade

- Base legal e finalidade descritas na política de privacidade (gestão de achados e perdidos pela escola).
- Privacidade por padrão; dados mínimos; acesso restrito por função.
- **Retenção**: itens não reclamados arquivados após N dias (configurável, padrão 90); dados de solicitações anonimizados após prazo definido pela escola; auditoria mantida com identificador do ator.
- **Direitos do titular**: exportar meus dados (JSON) e solicitar exclusão; exclusão = anonimização do perfil preservando a integridade do histórico.
- **Incidentes**: procedimento documentado (conter, avaliar, registrar, comunicar direção e responsáveis, avaliar comunicação à ANPD e titulares).
- Recomendação explícita: a escola deve validar o uso com sua direção/encarregado de dados e, para menores, com os responsáveis.

### 7.6 Erros e logs

- Mapa de códigos de erro do banco para mensagens pt-BR amigáveis; detalhes técnicos só no console de desenvolvimento.
- Auditoria registra ação, ator, entidade e campos alterados relevantes — nunca senhas, tokens ou texto de características ocultas.

---

## 8. Critérios de aceitação (resumo)

| Funcionalidade       | Critério de aceitação                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cadastro/login       | Usuário cria conta, faz login/logout; erros de senha/e-mail exibidos em pt-BR; domínio não permitido é rejeitado **pelo banco**; conta desativada não acessa dados |
| Recuperação de senha | E-mail de redefinição enviado (ambiente com SMTP/Inbucket) e nova senha funciona                                                                                   |
| Permissões           | Testes negativos passam: usuário comum não muda o próprio papel, não aprova item, não lê solicitação de outro, não lê características ocultas, não lê auditoria    |
| Cadastro de objeto   | Campos obrigatórios validados no cliente **e** no banco; clique duplo não gera dois registros; encontrado entra em moderação                                       |
| Imagens              | Arquivo > 5 MB ou não imagem é recusado; imagem de item não publicado não é acessível por visitante                                                                |
| Busca                | Filtros combinados retornam somente itens que atendem a todos; busca ignora acentos e maiúsculas; estados vazio/erro/carregando visíveis                           |
| Detalhes             | Nenhum dado do autor nem características ocultas na resposta da API (verificado em teste)                                                                          |
| Solicitação          | Não é possível solicitar item perdido, devolvido ou próprio; duplicata ativa bloqueada; cancelamento só em pendente/aguardando                                     |
| Transições           | Toda transição inválida é rejeitada pelo banco com mensagem clara; toda transição válida gera histórico                                                            |
| Devolução            | Só admin conclui; item some da busca pública e de novas solicitações; continua no painel admin                                                                     |
| Notificações         | Cada mudança de solicitação gera notificação ao solicitante; contador de não lidas atualiza ao marcar como lida                                                    |
| Correspondências     | Para um par de teste conhecido, a pontuação e os motivos exibidos batem com a regra documentada                                                                    |
| Dashboard            | Indicadores conferem com contagem SQL direta; sem dados, mostra estado vazio (não zero inventado em gráfico)                                                       |
| Denúncias            | Denúncia anônima ao público; admin decide; decisão auditada                                                                                                        |
| Acessibilidade       | Páginas principais operáveis só por teclado; `axe` sem violações críticas                                                                                          |

Fórmula proposta da **taxa de recuperação** (documentada no dashboard):

> taxa = objetos **encontrados** com status `devolvido` no período ÷ objetos **encontrados** publicados no período (excluindo rejeitados/removidos) × 100.

---

## 9. Riscos e limitações

| Risco                                              | Impacto                           | Mitigação                                                                                                                                                                                       |
| -------------------------------------------------- | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Falta de projeto Supabase/credenciais              | Impede implantação online         | Desenvolver contra Supabase **local** (CLI + Docker); implantação documentada passo a passo                                                                                                     |
| Docker indisponível no ambiente de desenvolvimento | Sem Supabase local completo       | Neste contêiner o Docker está instalado mas o daemon não está ativo; tentarei iniciá-lo. Alternativa: PostgreSQL 16 local (disponível) com _stub_ do esquema `auth` para testar migrações e RLS |
| E-mails (verificação/recuperação) dependem de SMTP | Fluxo incompleto em produção      | Local: Inbucket/Mailpit do Supabase CLI; produção: SMTP da escola ou serviço configurado pelo responsável. O SMTP padrão do Supabase tem limite baixo de envios                                 |
| Fraude na reivindicação                            | Objeto entregue à pessoa errada   | Características ocultas + conferência presencial + aprovação ≠ entrega                                                                                                                          |
| Exposição de dados de menores                      | Jurídico/ético                    | Minimização, RLS, testes de vazamento, revisão da política pela escola                                                                                                                          |
| Imagens inadequadas                                | Moderação                         | Moderação prévia de encontrados, denúncia, remoção por admin                                                                                                                                    |
| Escopo amplo para o prazo do trabalho              | Entrega incompleta                | Fases com MVP priorizado; recursos complementares (e-mail, relatórios PDF) por último                                                                                                           |
| Abuso (spam de cadastros)                          | Ruído                             | Limites no banco, aprovação de cadastro opcional, rate limit do Auth                                                                                                                            |
| Plano gratuito do Supabase pausa projetos inativos | Indisponibilidade na demonstração | Documentar; acessar o projeto antes da apresentação                                                                                                                                             |
| Ambiente de desenvolvimento efêmero                | Perda de código                   | **Repositório Git remoto obrigatório** (ver perguntas)                                                                                                                                          |

Limitações assumidas: sem app nativo; notificações por e-mail opcionais; sem reconhecimento de imagem; correspondência baseada em regras (não IA); sem integração com sistemas acadêmicos da escola.

---

## 10. Cronograma sugerido

Duração de referência para o projeto: **12 semanas** (ajustável ao calendário da escola).

| Semanas | Fase                         | Entregas verificáveis                                                                                                      |
| ------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| 1       | 1 — Planejamento             | Este documento aprovado; decisões pendentes respondidas                                                                    |
| 2–3     | 2 — Fundação                 | Projeto Vite/TS/Tailwind/shadcn; Supabase local; migrações de esquema + RLS; design system; layout base; CI de lint/testes |
| 4–5     | 3 — Funcionalidades centrais | Auth completo; perfis/papéis; cadastro de objetos com imagens; busca e filtros; página de detalhes; testes de RLS          |
| 6–7     | 4 — Fluxos operacionais      | Solicitações; moderação; devolução; notificações; histórico e auditoria                                                    |
| 8–9     | 5 — Complementares           | Correspondências; dashboard; relatórios (CSV); acessibilidade                                                              |
| 10      | 6 — Validação                | Testes E2E; correções; revisão de segurança; verificação de vazamentos                                                     |
| 11–12   | 7 — Documentação             | README, manuais, diagramas, resultados dos testes, documento acadêmico, ensaio da apresentação                             |

Ao final de cada fase será apresentado: o que foi implementado, arquivos alterados, testes executados (com saída real), pendências e próximos passos.

---

## 11. Decisões adotadas por padrão (podem ser alteradas)

1. Papéis: `usuario` e `admin`; aluno e funcionário com as mesmas permissões.
2. Alunos **podem** registrar objetos encontrados, sempre com moderação prévia.
3. Objetos perdidos são publicados sem moderação (configurável), mas podem ser denunciados.
4. Cadastro: verificação de e-mail ativa; restrição de domínio e aprovação administrativa **configuráveis** pelo admin (padrão: aprovação administrativa ligada, já que nem todo aluno tem e-mail institucional).
5. Até 3 imagens por objeto, 5 MB cada antes da compressão.
6. Retenção padrão de 90 dias para itens não reclamados.
7. Dados de demonstração apenas em `supabase/seed.sql`, com usuários `@demo.invalid` e itens com prefixo “[DEMO]”, nunca aplicados em produção.
8. Licença do código: MIT (alterável).
