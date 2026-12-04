# Limitações conhecidas

## Verificação

- **Testado no Supabase rodando no computador, ainda não num projeto publicado na nuvem.** A verificação
  foi feita assim:
  - **Banco**: as migrações reais rodam em PostgreSQL 16 com uma simulação mínima dos esquemas `auth` e
    `storage` (`tests/banco/stub`). Os testes cobrem RLS, permissões, regras e fluxos.
  - **Interface**: testes com cliente Supabase simulado (Vitest) e testes de ponta a ponta no navegador
    com a API simulada (Playwright).
  - **Supabase real local** (Docker, `npm run test:supabase`): cadastro com e-mail de confirmação, troca
    de senha, foto no Storage, moderação, pedido, devolução e conversa protegida, sem simulação.
  - Recomenda-se seguir o roteiro de verificação de `docs/tecnico/implantacao.md` após implantar.
- **Login do seed de demonstração**: as contas são criadas diretamente em `auth.users`, que pode mudar
  entre versões do Supabase; foi testado com a versão local usada nos testes.
- **Avisos por e-mail**: o código e o banco estão testados, mas o envio de verdade depende de configurar
  uma conta no Resend e o webhook no projeto publicado (ver implantação).
- **Tipos TypeScript do banco** foram escritos à mão (`src/types/database.ts`). Podem ser regenerados
  com `supabase gen types typescript`.

## Modo demonstração

- Os dados ficam apenas no navegador e não há segurança de servidor: serve só para apresentação.
- As regras de negócio foram reproduzidas em TypeScript (`src/demo/regras.ts`); mudanças futuras nas
  funções do banco precisam ser repetidas ali para o modo demonstração continuar fiel.
- Fotos ocupam o espaço do navegador (alguns MB); com muitas fotos, o envio pode ser recusado.

## Funcionalidades

- Avisos por e-mail só depois de configurados (ver acima); não há notificação push no celular.
- Notificações são atualizadas a cada minuto e as conversas a cada 15 segundos (não em tempo real).
- O filtro de contato das conversas pega os formatos comuns (telefone, e-mail, link, @usuário), mas alguém
  determinado pode escrever o número por extenso; por isso existem a denúncia e a leitura pela secretaria.
- Correspondências usam regras e semelhança de texto, não reconhecimento de imagem. São sugestões.
- Não há moderação automática de imagens nem antivírus nos uploads.
- Arquivo de imagem órfão: se o registro da imagem falhar após o envio, o arquivo é apagado pelo
  navegador; se essa remoção também falhar, ele fica no bucket privado sem ser exibido.
- A exclusão de conta anonimiza o perfil e substitui o e-mail de login, mas não apaga a linha em
  `auth.users` (isso exige a chave administrativa; pode ser feito pelo painel do Supabase).
- Relatório CSV limitado a 5.000 linhas por exportação.
- Interface somente em português.

## Dependências

- `npm audit` sem nenhuma vulnerabilidade em 04/12/2026. Rode `npm audit` periodicamente, porque novas
  falhas são descobertas em bibliotecas o tempo todo.

## Processo

- A conformidade com as normas da escola e com a LGPD deve ser revisada pela direção/encarregado de
  dados antes do uso com estudantes reais.
- Não houve testes de usabilidade com usuários reais.
