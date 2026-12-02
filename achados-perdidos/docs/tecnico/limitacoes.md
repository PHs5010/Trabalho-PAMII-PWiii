# Limitações conhecidas

## Verificação

- **Não foi testado contra um projeto Supabase real.** O ambiente de desenvolvimento não tinha acesso às
  imagens Docker do Supabase. A verificação foi feita assim:
  - **Banco**: as migrações reais rodam em PostgreSQL 16 com uma simulação mínima dos esquemas `auth` e
    `storage` (`tests/banco/stub`). Os testes cobrem RLS, permissões, regras e fluxos.
  - **Interface**: testes com cliente Supabase simulado (Vitest) e testes de ponta a ponta no navegador
    com a API simulada (Playwright).
  - Recomenda-se seguir o roteiro de verificação de `docs/tecnico/implantacao.md` após implantar.
- **Limites de tamanho e tipo de arquivo** do bucket são aplicados pelo serviço Storage do Supabase e não
  puderam ser exercitados localmente (a interface e a função `registrar_imagem` também validam).
- **Login do seed de demonstração**: as contas são criadas diretamente em `auth.users`, que pode mudar
  entre versões do Supabase; o seed foi testado apenas na simulação.
- **Tipos TypeScript do banco** foram escritos à mão (`src/types/database.ts`). Podem ser regenerados
  com `supabase gen types typescript`.

## Modo demonstração

- Os dados ficam apenas no navegador e não há segurança de servidor: serve só para apresentação.
- As regras de negócio foram reproduzidas em TypeScript (`src/demo/regras.ts`); mudanças futuras nas
  funções do banco precisam ser repetidas ali para o modo demonstração continuar fiel.
- Fotos ocupam o espaço do navegador (alguns MB); com muitas fotos, o envio pode ser recusado.

## Funcionalidades

- Notificações somente dentro da plataforma (sem e-mail ou push). O e-mail depende de SMTP configurado.
- Notificações são atualizadas a cada minuto (não em tempo real).
- Correspondências usam regras e semelhança de texto, não reconhecimento de imagem. São sugestões.
- Não há moderação automática de imagens nem antivírus nos uploads.
- Arquivo de imagem órfão: se o registro da imagem falhar após o envio, o arquivo é apagado pelo
  navegador; se essa remoção também falhar, ele fica no bucket privado sem ser exibido.
- A exclusão de conta anonimiza o perfil e substitui o e-mail de login, mas não apaga a linha em
  `auth.users` (isso exige a chave administrativa; pode ser feito pelo painel do Supabase).
- Relatório CSV limitado a 5.000 linhas por exportação.
- Interface somente em português e somente com tema claro.

## Dependências

- `npm audit` aponta um alerta de ReDoS no `picomatch` (todas as versões, sem correção publicada até
  18/11/2026). Ele é usado apenas por ferramentas de desenvolvimento (Vite, Vitest, ESLint) com padrões de
  arquivo do próprio projeto e não é incluído no site publicado. Rode `npm audit` periodicamente e
  atualize quando houver correção.

## Processo

- A conformidade com as normas da escola e com a LGPD deve ser revisada pela direção/encarregado de
  dados antes do uso com estudantes reais.
- Não houve testes de usabilidade com usuários reais.
