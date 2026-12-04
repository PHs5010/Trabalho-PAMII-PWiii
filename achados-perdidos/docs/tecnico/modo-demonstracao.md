# Modo demonstração (sem Supabase)

Quando o site **não** está ligado a um projeto Supabase (sem o arquivo `.env.local`), ele entra
automaticamente no **modo demonstração**: tudo funciona dentro do próprio navegador, sem servidor,
sem conta e sem internet. É o modo indicado para apresentar o projeto.

## Como abrir

**Sem instalar nada:** dê dois cliques no arquivo `entrega/achados-perdidos-demonstracao.html`. Ele abre no
navegador e funciona sem internet. Para gerar esse arquivo de novo: `npm run build:arquivo` (o resultado
é copiado automaticamente para a pasta `entrega/`). Neste formato, o endereço das páginas usa `#`
(ex.: `achados-perdidos-demonstracao.html#/objetos`).

**Com Node.js:**

Requisito: [Node.js](https://nodejs.org) 20 ou mais recente instalado no computador.

```bash
npm install
npm run demo
```

O navegador abre o site (normalmente em `http://localhost:4173`). Uma faixa amarela no topo
indica o modo demonstração.

Também é possível publicar a pasta `dist` (gerada por `npm run build`) em qualquer hospedagem de
sites estáticos gratuita (Vercel, Netlify, GitHub Pages): o modo demonstração não precisa de servidor.

## Contas de exemplo

Na página **Entrar** há botões “Entrar como…”. Senha de todas: `Demo12345`.

| Conta                     | Papel         | Para mostrar                                                                              |
| ------------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| `secretaria@demo.invalid` | Administração | moderação, análise de pedidos, devolução, indicadores, usuários, configurações, auditoria |
| `ana@demo.invalid`        | Aluna         | pedido de recuperação em análise, objeto perdido com correspondência sugerida             |
| `bruno@demo.invalid`      | Aluno         | registrar objetos, pedir recuperação                                                      |

Também dá para criar uma conta nova com um e-mail `@aluno.cps.sp.gov.br` (na demonstração não há
envio de e-mail; a conta é confirmada na hora).

## Roteiro sugerido para a apresentação (≈ 5 minutos)

1. **Visitante**: página inicial → busque `garrafa termca` (com erro de digitação) → abra o objeto e
   mostre que a marca e os detalhes de identificação não aparecem.
2. **Bruno**: registre um objeto encontrado com foto → ele vai para moderação.
3. **Secretaria**: em **Administração → Moderação**, aprove. Abra **Solicitações** → pedido da Ana →
   mostre o que ela informou ao lado das características ocultas → **Aprovar** → **Confirmar entrega**.
4. **Ana**: veja a notificação de devolução; em **Meus objetos**, abra a garrafa perdida e mostre a
   **correspondência sugerida** com a pontuação explicada.
5. **Secretaria**: mostre **Indicadores** (taxa de recuperação e gráficos) e **Auditoria**.

O botão **Restaurar dados de exemplo** (na faixa do topo) volta tudo ao estado inicial.

## O que é diferente da versão com Supabase

|                     | Modo demonstração                                                | Com Supabase                       |
| ------------------- | ---------------------------------------------------------------- | ---------------------------------- |
| Onde ficam os dados | só neste navegador (`localStorage`)                              | banco PostgreSQL na nuvem          |
| Quem vê os dados    | só quem usa este navegador                                       | toda a escola                      |
| Regras de negócio   | as mesmas, executadas no navegador (`src/demo/regras.ts`)        | no banco (`supabase/migrations`)   |
| Segurança           | **nenhuma garantia**: quem usa o navegador pode alterar os dados | RLS e funções no servidor          |
| E-mails             | não envia (conta confirmada na hora)                             | confirmação e recuperação de senha |
| Fotos               | guardadas no navegador (espaço limitado a poucos MB)             | Storage privado                    |

Por isso o modo demonstração serve **apenas para apresentação e testes**. Para uso real na escola,
siga [implantacao.md](implantacao.md) — o mesmo código passa a usar o Supabase assim que o
`.env.local` é configurado.
