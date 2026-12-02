# src/ — código do site

Tudo o que roda no navegador. A ordem de leitura recomendada é a mesma em que o site é montado:

| Ordem | Pasta / arquivo | O que tem                                                                                  |
| ----- | --------------- | ------------------------------------------------------------------------------------------ |
| 1     | `main.tsx`      | Ponto de entrada: liga o React à página e carrega os estilos.                              |
| 2     | `app/`          | Aplicação (`app.tsx`) e a lista de páginas/endereços (`router.tsx`).                       |
| 3     | `pages/`        | Uma tela por arquivo, separadas por quem acessa (público, login, usuário, administração).  |
| 4     | `features/`     | Regras e peças de cada assunto (objetos, pedidos, login...). As páginas usam estas partes. |
| 5     | `components/`   | Peças visuais reaproveitadas: botões, campos, cabeçalho, rodapé, estados de carregamento.  |
| 6     | `lib/`          | Ferramentas gerais: conexão com o banco, mensagens de erro, rótulos, CSV, imagens.         |
| 7     | `demo/`         | Modo demonstração: um "banco de dados" dentro do navegador, com dados de exemplo.          |
| 8     | `styles/`       | Visual do site (cores, fonte Arial, tema claro e escuro).                                  |
| 9     | `types/`        | Tipos do TypeScript que descrevem as tabelas e funções do banco.                           |
| —     | `test/`         | Ajudantes dos testes automáticos.                                                          |

Arquivos terminados em `.test.ts(x)` são testes automáticos e ficam ao lado do código que testam.
Todo arquivo começa com um comentário `/** ... */` dizendo para que serve.
