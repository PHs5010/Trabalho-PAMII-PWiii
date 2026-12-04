# src/pages/ — telas

Uma tela por arquivo. As páginas são "finas": montam a tela usando peças de `features/` e
`components/`, sem regras de negócio próprias. O endereço de cada página está em `app/router.tsx`.

| Pasta      | Quem acessa      | Telas                                                                                                                               |
| ---------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `publico/` | Qualquer pessoa  | Início, busca de objetos, detalhe do objeto, como funciona, termos, privacidade                                                     |
| `auth/`    | Visitantes       | Entrar, criar conta, recuperar e redefinir senha                                                                                    |
| `usuario/` | Quem está logado | Registrar/editar objeto, meus objetos, pedir recuperação, pedidos, conversas, notificações, perfil                                  |
| `admin/`   | Administração    | Visão geral, moderação, pedidos, objetos, conversas, denúncias, usuários, indicadores, cartaz e etiquetas, configurações, auditoria |
