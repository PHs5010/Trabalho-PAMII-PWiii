# Guia de contribuição

Como trabalhar neste projeto mantendo o padrão de código, a segurança e os testes.

## Preparar o ambiente

```bash
npm install
npm run dev          # site em modo demonstração (ou com Supabase, se houver .env.local)
```

Para os testes do banco é preciso um PostgreSQL local (variável `TEST_DATABASE_URL`, veja `.env.example`).

## Antes de entregar uma mudança

```bash
npm run verificar    # formatação, lint, tipos, testes (banco + interface) e build
npm run test:e2e     # testes de ponta a ponta no navegador
```

Use `npm run format` para formatar tudo automaticamente.

## Padrões de código

- **Idioma**: nomes de variáveis, funções, arquivos e textos em português (o domínio do projeto é
  brasileiro e escolar). Termos técnicos consagrados podem ficar em inglês.
- **Formatação**: Prettier (`.prettierrc.json`) com ordenação automática das classes do Tailwind;
  EditorConfig para o editor. Não formate à mão.
- **TypeScript estrito**: sem `any`; tipos do banco em `src/types/database.ts`.
- **Comentários**: todo módulo de código-fonte (fora os testes) começa com um bloco `/** ... */` dizendo para que serve. Comente o
  _porquê_ (regra de negócio, cuidado de segurança), não o que o código já diz.
- **Componentes**: páginas ficam finas; lógica e chamadas ficam em `src/features/<área>`.
- **Estilo**: só tokens do design system (`bg-primary`, `text-muted-foreground`...). Nunca cores fixas,
  para não quebrar o tema escuro nem o contraste.
- **Acessibilidade**: todo campo tem rótulo (`Campo`), todo botão só com ícone tem nome acessível,
  e estados de carregamento/erro usam os componentes de `components/common/estados.tsx`.

## Como adicionar uma regra de negócio

1. **Banco**: crie uma nova migração em `supabase/migrations/` (nunca edite uma já aplicada em produção).
   A função deve ser `SECURITY DEFINER`, ter `set search_path = ''`, chamar `exigir_usuario_ativo()` ou
   `exigir_admin()`, validar a transição e registrar auditoria quando for ação administrativa.
2. **Privilégio**: conceda `execute` apenas ao papel necessário e atualize a lista esperada em
   `tests/banco/db/fundacao.test.ts`.
3. **Tipos**: declare argumentos e retorno em `src/types/database.ts`.
4. **Modo demonstração**: reproduza a regra em `src/demo/regras.ts` (mesmo nome, mesmas mensagens).
5. **Testes**: caso feliz e testes negativos no banco; teste de interface com o cliente falso.
6. **Instalação**: rode `scripts/gerar-instalacao.sh` para atualizar `supabase/instalar-tudo.sql`.

## Segredos

Nunca versionar `.env.local`, chaves `service_role`/`secret` ou senhas. O site usa apenas a URL e a chave
pública do Supabase; um teste automático (`tests/projeto/seguranca.test.ts`) impede regressões.
