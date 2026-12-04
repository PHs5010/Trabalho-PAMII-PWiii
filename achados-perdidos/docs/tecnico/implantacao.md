# Implantação

Passo a passo para colocar o Achados e Perdidos Digital no ar com **Supabase** (banco, login e
imagens) e **Vercel** ou **Netlify** (site). Os dois têm plano gratuito.

> ⚠️ Nunca coloque a chave `service_role` (ou "secret") no site, no `.env.local` ou no repositório.
> O site usa apenas a URL do projeto e a chave **pública** (`anon`/"publishable").

## 1. Criar o projeto no Supabase

1. Crie uma conta em <https://supabase.com> e um novo projeto (região: São Paulo, se disponível).
2. Anote, em **Project Settings → API** (ou **Connect**): a _Project URL_ e a chave pública
   _anon_ / _publishable_. Ela vai no `.env.local` e na Vercel/Netlify. **Não** use a chave
   _service_role_ / _secret_.

## 2. Criar o banco de dados

Opção A — pelo painel (sem instalar nada, recomendada): abra **SQL Editor → New query**, cole **todo** o
arquivo `supabase/instalar-tudo.sql` e clique em **Run**. Ele reúne todas as migrações, em ordem
(execute uma única vez, em projeto novo).

Opção B — com o Supabase CLI:

```bash
npx supabase init          # mantém a pasta supabase/migrations existente
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

Confira em **Storage** se o bucket `item-imagens` foi criado como **privado** (5 MB, JPEG/PNG/WebP).

## 3. Configurar a autenticação (Authentication)

- **URL Configuration**: _Site URL_ = endereço do site publicado (ex.: `https://achados-escola.vercel.app`).
  Em _Redirect URLs_ adicione `https://SEU-SITE/entrar` e `https://SEU-SITE/redefinir-senha`
  (e `http://localhost:5173/**` para desenvolvimento).
- **Providers → Email**: mantenha _Confirm email_ ligado; tamanho mínimo de senha **8**.
- **SMTP**: o envio de e-mails padrão do Supabase tem limite baixo por hora. Para uso real, configure o
  SMTP da escola em _Authentication → Emails → SMTP Settings_.
- **Emails → Templates**: os e-mails em português já estão prontos em `supabase/templates/`. Em cada
  modelo, troque o assunto e cole o conteúdo do arquivo:

  | Modelo no painel | Assunto                                       | Arquivo            |
  | ---------------- | --------------------------------------------- | ------------------ |
  | Confirm signup   | `Confirme seu e-mail - Achados e Perdidos`    | `confirmacao.html` |
  | Reset password   | `Crie uma nova senha - Achados e Perdidos`    | `recuperacao.html` |
  | Change email     | `Confirme o novo e-mail - Achados e Perdidos` | `troca-email.html` |

## 4. Definir o primeiro administrador

O cadastro aceita apenas `@aluno.cps.sp.gov.br`. Se o administrador usa outro domínio, libere o e-mail
**antes** de ele se cadastrar (SQL Editor):

```sql
update public.configuracoes
   set emails_permitidos = emails_permitidos || array['nome.da.pessoa@cps.sp.gov.br']
 where id = 1;
```

Depois que a pessoa criar a conta e confirmar o e-mail:

```sql
update public.perfis set papel = 'admin' where email = 'nome.da.pessoa@cps.sp.gov.br';
```

Os próximos administradores são promovidos pela tela **Administração → Usuários**.

## 5. Publicar o site

**Vercel**: importe o projeto, framework _Vite_, comando `npm run build`, saída `dist`. Em
_Environment Variables_ defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`. O arquivo
`vercel.json` já aplica os cabeçalhos de segurança (CSP etc.) e o redirecionamento de rotas.

**Netlify**: comando `npm run build`, pasta `dist`, mesmas variáveis. Os arquivos `public/_headers` e
`public/_redirects` fazem o mesmo papel do `vercel.json`.

Depois de publicar, ajuste a _Site URL_ do passo 3 para o endereço definitivo.

## 6. Dados de demonstração (opcional, NUNCA em produção)

Para uma apresentação, em um projeto **separado** do real, execute `supabase/seed.sql` no SQL Editor.
Ele cria 3 contas `@demo.invalid` (senha `Demo12345`; `admin@demo.invalid` é administrador) e 6
objetos com título `[DEMO]`.

## 7. Retenção automática (opcional)

A política de retenção pode ser aplicada pelo botão em **Administração → Configurações**. Para
automatizar, habilite a extensão **pg_cron** (_Database → Extensions_) e agende:

```sql
select cron.schedule('retencao-achados', '0 3 * * *', $$select public.arquivar_vencidos_interno()$$);
```

## 8. Avisos por e-mail (opcional)

Os avisos do sino (pedido aprovado, informações pedidas, nova mensagem numa conversa, objeto
parecido…) também podem ir por e-mail. O código já está pronto em
`supabase/functions/enviar-avisos/`; falta só ligar:

1. Crie uma conta gratuita no [Resend](https://resend.com), confirme um domínio (ou use o
   remetente de testes) e gere uma **API key**.
2. Publique a função e guarde os segredos **no Supabase** (nunca no código nem no Git):

   ```bash
   npx supabase login
   npx supabase link --project-ref SEU_PROJETO
   npx supabase functions deploy enviar-avisos --no-verify-jwt
   npx supabase secrets set RESEND_API_KEY=... AVISOS_WEBHOOK_SEGREDO=um-texto-longo-e-aleatorio \
     EMAIL_REMETENTE="Achados e Perdidos <avisos@seu-dominio>" SITE_URL=https://seu-site
   ```

3. No painel: _Database → Webhooks → Create a new hook_. Tabela `notificacoes`, evento **Insert**,
   tipo **Supabase Edge Functions**, função `enviar-avisos`, e o cabeçalho HTTP
   `x-webhook-segredo` com o mesmo valor de `AVISOS_WEBHOOK_SEGREDO`.
4. Teste: aprove um pedido de recuperação e confira a caixa de entrada do aluno.

Cada pessoa pode desligar os avisos em **Meu perfil → Avisos por e-mail**. Contas desativadas ou
excluídas nunca recebem e-mail.

## 9. Aplicativo no celular (PWA)

Depois de publicado em HTTPS, o site pode ser instalado como aplicativo: no Android/Chrome, pelo
botão **Instalar aplicativo** no rodapé ou pelo menu do navegador; no iPhone, em _Compartilhar →
Adicionar à Tela de Início_. As telas abrem mesmo sem internet; os dados sempre vêm do servidor.

## 10. Verificação após implantar

1. Crie uma conta de aluno e confirme o e-mail.
2. Registre um objeto perdido (aparece na busca) e um encontrado (vai para moderação).
3. Como administrador, aprove o encontrado, peça a recuperação com outra conta, aprove e confirme a devolução.
4. Confira que o objeto devolvido sumiu da busca e aparece em **Administração → Objetos** e **Auditoria**.

## Testar com um Supabase de verdade no seu computador (opcional)

Com o [Docker](https://www.docker.com/) instalado, dá para subir um Supabase completo (banco, login,
e-mails e fotos) só no seu computador, sem conta nenhuma:

```bash
npm run supabase:iniciar      # primeira vez: baixa os serviços (alguns minutos)
npm run test:supabase         # cadastro, e-mails, fotos, moderação, pedido e devolução de verdade
```

Os e-mails enviados aparecem em <http://127.0.0.1:54324>. As contas do `supabase/seed.sql` (senha
`Demo12345`) já ficam criadas. Para usar o site nesse Supabase local, crie um `.env.local` com
`VITE_SUPABASE_URL=http://127.0.0.1:54321` e a `ANON_KEY` mostrada por `npx supabase status`, e rode
`npm run dev`. Desligue com `npm run supabase:parar`.

## Variáveis de ambiente

| Variável                 | Onde      | Descrição                                           |
| ------------------------ | --------- | --------------------------------------------------- |
| `VITE_SUPABASE_URL`      | site      | URL do projeto Supabase                             |
| `VITE_SUPABASE_ANON_KEY` | site      | chave pública (protegida pelas políticas RLS)       |
| `TEST_DATABASE_URL`      | só testes | PostgreSQL local descartável para `npm run test:db` |
