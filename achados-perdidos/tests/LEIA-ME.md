# tests/ — testes automáticos

| Pasta      | O que testa                                                                                      | Como rodar          |
| ---------- | ------------------------------------------------------------------------------------------------ | ------------------- |
| `banco/`   | O banco real (PostgreSQL): permissões, regras e fluxos, inclusive tentativas proibidas.          | `npm run test:db`   |
| `e2e/`     | O site aberto num navegador de verdade, como um usuário (computador e celular) + acessibilidade. | `npm run test:e2e`  |
| `projeto/` | O projeto em si: nenhum segredo no código, cabeçalhos de segurança, padrões de código.           | `npm run test:unit` |

Os testes das telas e das regras do front-end ficam ao lado do código, em `src/**/*.test.ts(x)`.
