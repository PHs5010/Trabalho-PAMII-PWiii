# src/features/ — funcionalidades

Cada pasta é um assunto do sistema. Dentro dela, os arquivos seguem sempre os mesmos nomes:

| Arquivo        | Papel                                                              |
| -------------- | ------------------------------------------------------------------ |
| `consultas.ts` | Busca dados no banco (com cache do TanStack Query).                |
| `esquemas.ts`  | Valida formulários (Zod): o que é obrigatório, tamanhos, formatos. |
| `*.tsx`        | Componentes da funcionalidade (formulários, diálogos, cartões).    |
| `*.test.ts(x)` | Testes automáticos da funcionalidade.                              |

| Pasta           | Assunto                                                               |
| --------------- | --------------------------------------------------------------------- |
| `auth/`         | Cadastro, login, sessão e proteção das páginas privadas.              |
| `itens/`        | Objetos: formulário, busca e filtros, cards, fotos, correspondências. |
| `solicitacoes/` | Pedidos de recuperação e mensagens com a administração.               |
| `conversas/`    | Conversa protegida entre quem perdeu e quem encontrou.                |
| `notificacoes/` | Sino de notificações.                                                 |
| `denuncias/`    | Denúncia de anúncios.                                                 |
| `admin/`        | Ações da administração (moderar, devolver, configurar).               |
| `config/`       | Configurações públicas da escola e o contato da secretaria.           |
| `impressao/`    | QR Code, cartaz, etiquetas e relatório mensal para imprimir em PDF.   |
