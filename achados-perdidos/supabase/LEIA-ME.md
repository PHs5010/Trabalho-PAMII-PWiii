# supabase/ — banco de dados

O banco é a **fonte da verdade**: quem pode ver e fazer o quê é decidido aqui, não no navegador.

| Arquivo / pasta     | O que tem                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------- |
| `migrations/`       | O banco em ordem de criação. O número no nome define a ordem.                                |
| `instalar-tudo.sql` | Todas as migrações num arquivo só, para colar no SQL Editor do Supabase (gerado por script). |
| `seed.sql`          | Dados de exemplo para testes. Nunca usar em produção.                                        |

Migrações, em ordem: `0100` tabelas · `0200` funções básicas e auditoria · `0300` permissões (RLS) ·
`0400` fotos (storage) · `0500` categorias e locais iniciais · `0600` cadastro e busca de objetos ·
`0700` pedidos, moderação e devolução · `0800` correspondências · `0900` indicadores ·
`1000` configurações e LGPD · `1100` contato da secretaria.
