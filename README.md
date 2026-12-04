# Trabalho-PAMII-PWiii

Trabalho técnico referente às matérias Programação Web III e Programação de Aplicativos Mobile II.

## Achados e Perdidos Digital

Projeto de TCC com o tema **"Como ajudar a escola usando a tecnologia"**: um site para a escola registrar,
buscar e devolver objetos perdidos, com a secretaria conferindo cada entrega. Não há contato direto entre
alunos. Todo o código está na pasta [`achados-perdidos/`](achados-perdidos/).

### Para ver funcionando

- Abra [`achados-perdidos/entrega/achados-perdidos-demonstracao.html`](achados-perdidos/entrega/achados-perdidos-demonstracao.html):
  baixe o arquivo e dê dois cliques. Ele abre no navegador, sem internet e sem instalar nada (modo demonstração).
- Contas de exemplo (senha `Demo12345`): Secretaria (administração), Ana e Bruno (alunos). Há botões
  "Entrar como…" na tela de login.

### Para entender o código

Leia nesta ordem:

1. [`achados-perdidos/entrega/guia-do-codigo.html`](achados-perdidos/entrega/guia-do-codigo.html): guia
   explicado do projeto inteiro (tecnologias, pastas, um fluxo do começo ao fim com trechos de código,
   segurança, testes e glossário). Baixe e abra no navegador.
2. [`achados-perdidos/README.md`](achados-perdidos/README.md): visão geral, como rodar e como testar.
3. Os arquivos `LEIA-ME.md` de cada pasta, que explicam o que há nela e a ordem de leitura:
   [`src/`](achados-perdidos/src/LEIA-ME.md), [`src/pages/`](achados-perdidos/src/pages/LEIA-ME.md),
   [`src/features/`](achados-perdidos/src/features/LEIA-ME.md), [`supabase/`](achados-perdidos/supabase/LEIA-ME.md)
   e [`tests/`](achados-perdidos/tests/LEIA-ME.md).
4. Os próprios arquivos de código: cada um começa com um comentário dizendo para que serve, e as partes
   importantes têm comentários explicando o porquê.

### Tecnologias

React + TypeScript + Vite (site), Tailwind CSS (visual, com modo claro e escuro), Supabase (banco
PostgreSQL, login, fotos e regras de segurança RLS), Vitest e Playwright (testes automáticos).

### Colocar no ar de verdade

Passo a passo em [`achados-perdidos/docs/tecnico/implantacao.md`](achados-perdidos/docs/tecnico/implantacao.md)
(Supabase e Vercel, ambos com plano gratuito).
