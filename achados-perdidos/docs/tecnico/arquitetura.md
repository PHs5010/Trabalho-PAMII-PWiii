# Arquitetura

Visão técnica do Achados e Perdidos Digital: como as partes se encaixam, onde ficam as regras e por quê.

## Visão geral

```mermaid
flowchart LR
  subgraph Navegador
    UI["Páginas React<br/>(src/pages)"] --> F["Funcionalidades<br/>(src/features)"]
    F --> RPC["lib/rpc.ts<br/>lib/supabase.ts"]
  end
  RPC -->|"com .env.local"| SB[("Supabase<br/>PostgreSQL + Auth + Storage")]
  RPC -->|"sem .env.local"| DEMO[("Modo demonstração<br/>src/demo (localStorage)")]
  SB --- RLS["RLS + funções SQL<br/>(supabase/migrations)"]
  DEMO --- REG["Mesmas regras em TypeScript<br/>(src/demo/regras.ts)"]
```

O site é uma SPA (React + Vite). Ele não tem servidor próprio: fala com o **Supabase** quando
configurado, ou com o **cliente de demonstração**, que tem a mesma interface e guarda tudo no navegador.
`src/lib/supabase.ts` escolhe um dos dois na inicialização; o resto do código não sabe a diferença.

## Princípio central: as regras ficam no banco

| Camada                 | Responsabilidade                                                                                                                                                     |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Banco (PostgreSQL)** | Permissões (RLS em todas as tabelas), regras de negócio e transições de estado (funções `SECURITY DEFINER`), histórico e auditoria (triggers). É a fonte da verdade. |
| **Front-end**          | Experiência de uso: validação imediata (Zod), estados de carregamento/erro, acessibilidade. Nunca decide permissões.                                                 |
| **Modo demonstração**  | Reproduz as regras do banco em TypeScript para apresentar sem servidor. Não oferece segurança.                                                                       |

Consequências práticas:

- O navegador nunca altera `status` diretamente: chama uma função (ex.: `decidir_solicitacao`), que valida
  quem chama, se a transição é permitida (`transicoes_status`), notifica e audita.
- Leituras públicas passam por funções que devolvem só colunas seguras (`buscar_itens`, `obter_item`).
- Erros de regra de negócio têm um código em `hint` (ex.: `limite_excedido`) e uma mensagem pronta
  em português; `src/lib/erros.ts` traduz o resto para mensagens amigáveis.

## Estrutura de pastas

```
src/
  main.tsx             Ponto de entrada (monta a aplicação)
  app/                 Aplicação e rotas (provedores, router)
  pages/publico        Páginas abertas a todos
  pages/auth           Entrar, cadastro e senha
  pages/usuario        Páginas de quem está logado
  pages/admin          Painel da administração
  features/<área>      Lógica por funcionalidade: chamadas, consultas, validação e componentes
                       (itens, solicitações, conversas, impressão, notificações, denúncias, admin...)
  components/ui        Componentes base (padrão shadcn/ui sobre Radix): botão, campo, diálogo...
  components/layout    Cabeçalho, rodapé, logo, estrutura das páginas
  components/common    Peças reutilizáveis: estados, paginação, gráfico, linha do tempo, diálogos
  demo/                Modo demonstração (estado local, regras, cliente)
  lib/                 Infraestrutura: cliente de dados, RPC tipado, erros, rótulos, imagens, CSV
  styles/global.css    Design system (tokens, fontes, temas)
  types/database.ts    Tipos das tabelas e funções do banco
supabase/
  migrations/          Esquema, RLS, funções e dados de referência, em ordem
  functions/           Função do servidor (Edge Function) que envia os avisos por e-mail
  templates/           Modelos dos e-mails de confirmação e de troca de senha
tests/
  banco/               Testes do banco (PostgreSQL real com simulação mínima de auth/storage)
  e2e/                 Testes de ponta a ponta (Playwright)
  projeto/             Verificações do projeto (segredos, cabeçalhos, padrões, instalação)
config/                Cabeçalhos de segurança HTTP
entrega/               Arquivo único da demonstração
```

As páginas são finas e separadas por quem as acessa; a lógica fica em `features/`. Testes de unidade
e de interface ficam ao lado do código (`*.test.ts(x)`).

## Fluxo de dados no front-end

1. A página usa um hook de `features/*/consultas.ts` (TanStack Query) para ler.
2. Ações usam `useMutation` chamando `chamarRpc('nome_da_funcao', args)` (`lib/rpc.ts`), tipado por
   `types/database.ts`.
3. Após o sucesso, as consultas afetadas são invalidadas e recarregadas.
4. Rotas privadas passam por `RotaPrivada`, que só melhora a experiência; quem protege os dados é o RLS.

## Conversa protegida entre alunos

Quem perdeu e quem encontrou podem conversar dentro do site (migração `1300_conversas.sql`). As tabelas
`conversas` e `conversa_mensagens` não têm nenhuma permissão direta: tudo passa por funções que checam se a
pessoa participa da conversa, mostram só o primeiro nome, recusam telefone, e-mail, link e rede social
(`contato_proibido`, repetida em `src/lib/contato.ts` para avisar antes de enviar) e limitam a quantidade
de mensagens. A secretaria lê as conversas, oculta mensagens e bloqueia conversas; a entrega continua sendo
presencial na secretaria.

## Avisos por e-mail

Quando uma notificação é criada, um _Database Webhook_ do Supabase chama a função
`supabase/functions/enviar-avisos`. Ela confere um segredo compartilhado, busca os dados do aviso com a
chave de serviço (que fica só no servidor) e envia o e-mail pelo Resend. Cada usuário pode desligar os
avisos no perfil. Passo a passo em [implantação](implantacao.md).

## Aplicativo no celular (PWA)

`public/manifest.webmanifest` e `public/sw.js` permitem instalar o site como aplicativo. O _service worker_
guarda só os arquivos do próprio site (nunca respostas do Supabase), então os dados estão sempre atualizados.

## Design system

Definido em `src/styles/global.css` como tokens CSS (cores, raios, sombras, fontes), com tema claro e escuro.
Conceito visual: **minimalista limpo** — fundo branco, texto quase preto, escala de cinzas neutros e
um único acento índigo (`#4f46e5`, com degradê para violeta na marca), usado com parcimônia (botões
principais, foco, item ativo, gráficos). Linhas
finas e cartões com borda organizam o conteúdo, com espaçamento compacto. Fonte **Arial** em todo o site
(fonte do sistema: abre instantaneamente e funciona sem internet), com títulos em negrito. Todas as combinações de texto e fundo foram
conferidas para contraste WCAG AA nos dois temas; os componentes usam apenas tokens, nunca cores fixas.

## Segurança

Resumo em [`README.md`](../../README.md#segurança-e-privacidade-resumo). Detalhes: políticas em
`supabase/migrations/*_rls.sql`, cabeçalhos HTTP em `config/cabecalhos-seguranca.ts`, e testes em
`tests/banco/db/seguranca.test.ts` e `tests/projeto/`.

## Builds

| Comando                 | Resultado                                                            |
| ----------------------- | -------------------------------------------------------------------- |
| `npm run build`         | Site para hospedagem (Vercel/Netlify), usa o Supabase se configurado |
| `npm run build:arquivo` | Um único HTML que abre com dois cliques, sempre no modo demonstração |
