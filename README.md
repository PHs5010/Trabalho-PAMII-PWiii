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

### Tecnologias

React + TypeScript + Vite (site), Tailwind CSS (visual, com modo claro e escuro), Supabase (banco
PostgreSQL, login, fotos e regras de segurança RLS), Vitest e Playwright (testes automáticos).

### Colocar no ar de verdade

Passo a passo em [`achados-perdidos/docs/tecnico/implantacao.md`](achados-perdidos/docs/tecnico/implantacao.md)
(Supabase e Vercel, ambos com plano gratuito).
