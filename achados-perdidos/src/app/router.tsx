/**
 * Rotas da aplicação. Páginas são carregadas sob demanda; rotas privadas e administrativas
 * passam por RotaPrivada. No arquivo único, as rotas usam "#" no endereço.
 */
import { createBrowserRouter, createHashRouter, type RouteObject } from 'react-router-dom'
import { LayoutRaiz } from '@/components/layout/layout-raiz'
import { RotaPrivada } from '@/features/auth/rota-privada'
import { PaginaInicio } from '@/pages/publico/inicio'
import { ErroRota, PaginaNaoEncontrada } from '@/pages/publico/nao-encontrada'

// Páginas carregadas sob demanda (reduz o tamanho do carregamento inicial).
const pagina = (carregar: () => Promise<{ default: React.ComponentType }>) => async () => ({
  Component: (await carregar()).default,
})

export const rotas: RouteObject[] = [
  {
    element: <LayoutRaiz />,
    errorElement: <ErroRota />,
    // Nada a mostrar antes da primeira página carregar (evita o aviso do React Router).
    hydrateFallbackElement: <></>,
    children: [
      // ---------------- Páginas públicas (qualquer pessoa, sem login)
      { index: true, element: <PaginaInicio /> }, // a inicial vem pronta, sem esperar carregar
      {
        path: 'como-funciona',
        lazy: pagina(() => import('@/pages/publico/como-funciona').then((m) => ({ default: m.PaginaComoFunciona }))),
      },
      {
        path: 'termos',
        lazy: pagina(() => import('@/pages/publico/termos').then((m) => ({ default: m.PaginaTermos }))),
      },
      {
        path: 'privacidade',
        lazy: pagina(() => import('@/pages/publico/privacidade').then((m) => ({ default: m.PaginaPrivacidade }))),
      },
      // ---------------- Login e cadastro
      { path: 'entrar', lazy: pagina(() => import('@/pages/auth/entrar').then((m) => ({ default: m.PaginaEntrar }))) },
      {
        path: 'cadastro',
        lazy: pagina(() => import('@/pages/auth/cadastro').then((m) => ({ default: m.PaginaCadastro }))),
      },
      {
        path: 'recuperar-senha',
        lazy: pagina(() => import('@/pages/auth/recuperar-senha').then((m) => ({ default: m.PaginaRecuperarSenha }))),
      },
      {
        path: 'redefinir-senha',
        lazy: pagina(() => import('@/pages/auth/redefinir-senha').then((m) => ({ default: m.PaginaRedefinirSenha }))),
      },
      // ---------------- Busca e detalhe dos objetos (públicos)
      {
        path: 'objetos',
        lazy: pagina(() => import('@/pages/publico/objetos').then((m) => ({ default: m.PaginaObjetos }))),
      },
      {
        path: 'objetos/:id',
        lazy: pagina(() => import('@/pages/publico/objeto-detalhe').then((m) => ({ default: m.PaginaObjetoDetalhe }))),
      },
      // ---------------- Páginas de quem entrou na conta (RotaPrivada manda para o login se não entrou)
      {
        element: <RotaPrivada />,
        children: [
          {
            path: 'objetos/novo',
            lazy: pagina(() => import('@/pages/usuario/objeto-novo').then((m) => ({ default: m.PaginaObjetoNovo }))),
          },
          {
            path: 'objetos/:id/editar',
            lazy: pagina(() =>
              import('@/pages/usuario/objeto-editar').then((m) => ({ default: m.PaginaObjetoEditar })),
            ),
          },
          {
            path: 'meus-objetos',
            lazy: pagina(() => import('@/pages/usuario/meus-objetos').then((m) => ({ default: m.PaginaMeusObjetos }))),
          },
          {
            path: 'perfil',
            lazy: pagina(() => import('@/pages/usuario/perfil').then((m) => ({ default: m.PaginaPerfil }))),
          },
          {
            path: 'objetos/:id/solicitar',
            lazy: pagina(() =>
              import('@/pages/usuario/solicitar-recuperacao').then((m) => ({ default: m.PaginaSolicitarRecuperacao })),
            ),
          },
          {
            path: 'minhas-solicitacoes',
            lazy: pagina(() =>
              import('@/pages/usuario/minhas-solicitacoes').then((m) => ({ default: m.PaginaMinhasSolicitacoes })),
            ),
          },
          {
            path: 'minhas-solicitacoes/:id',
            lazy: pagina(() =>
              import('@/pages/usuario/minha-solicitacao').then((m) => ({ default: m.PaginaMinhaSolicitacao })),
            ),
          },
          {
            path: 'conversas',
            lazy: pagina(() => import('@/pages/usuario/conversas').then((m) => ({ default: m.PaginaConversas }))),
          },
          {
            path: 'conversas/:id',
            lazy: pagina(() => import('@/pages/usuario/conversa').then((m) => ({ default: m.PaginaConversa }))),
          },
          {
            path: 'notificacoes',
            lazy: pagina(() => import('@/pages/usuario/notificacoes').then((m) => ({ default: m.PaginaNotificacoes }))),
          },
        ],
      },
      // ---------------- Painel da administração (só administradores; todas usam o LayoutAdmin com menu lateral)
      // Esconder a página é só conforto: quem protege os dados de verdade é o banco (RLS e funções).
      {
        path: 'admin',
        element: <RotaPrivada somenteAdmin />,
        children: [
          {
            lazy: pagina(() => import('@/pages/admin/layout-admin').then((m) => ({ default: m.LayoutAdmin }))),
            children: [
              {
                index: true,
                lazy: pagina(() =>
                  import('@/pages/admin/visao-geral').then((m) => ({ default: m.PaginaAdminVisaoGeral })),
                ),
              },
              {
                path: 'moderacao',
                lazy: pagina(() =>
                  import('@/pages/admin/moderacao').then((m) => ({ default: m.PaginaAdminModeracao })),
                ),
              },
              {
                path: 'objetos',
                lazy: pagina(() => import('@/pages/admin/objetos').then((m) => ({ default: m.PaginaAdminObjetos }))),
              },
              {
                path: 'objetos/:id',
                lazy: pagina(() => import('@/pages/admin/objeto').then((m) => ({ default: m.PaginaAdminObjeto }))),
              },
              {
                path: 'solicitacoes',
                lazy: pagina(() =>
                  import('@/pages/admin/solicitacoes').then((m) => ({ default: m.PaginaAdminSolicitacoes })),
                ),
              },
              {
                path: 'solicitacoes/:id',
                lazy: pagina(() =>
                  import('@/pages/admin/solicitacao').then((m) => ({ default: m.PaginaAdminSolicitacao })),
                ),
              },
              {
                path: 'conversas',
                lazy: pagina(() =>
                  import('@/pages/admin/conversas').then((m) => ({ default: m.PaginaAdminConversas })),
                ),
              },
              {
                path: 'conversas/:id',
                lazy: pagina(() => import('@/pages/admin/conversa').then((m) => ({ default: m.PaginaAdminConversa }))),
              },
              {
                path: 'denuncias',
                lazy: pagina(() =>
                  import('@/pages/admin/denuncias').then((m) => ({ default: m.PaginaAdminDenuncias })),
                ),
              },
              {
                path: 'usuarios',
                lazy: pagina(() => import('@/pages/admin/usuarios').then((m) => ({ default: m.PaginaAdminUsuarios }))),
              },
              {
                path: 'indicadores',
                lazy: pagina(() =>
                  import('@/pages/admin/indicadores').then((m) => ({ default: m.PaginaAdminIndicadores })),
                ),
              },
              {
                path: 'impressao',
                lazy: pagina(() =>
                  import('@/pages/admin/impressao').then((m) => ({ default: m.PaginaAdminImpressao })),
                ),
              },
              {
                path: 'configuracoes',
                lazy: pagina(() =>
                  import('@/pages/admin/configuracoes').then((m) => ({ default: m.PaginaAdminConfiguracoes })),
                ),
              },
              {
                path: 'auditoria',
                lazy: pagina(() =>
                  import('@/pages/admin/auditoria').then((m) => ({ default: m.PaginaAdminAuditoria })),
                ),
              },
            ],
          },
        ],
      },
      { path: '*', element: <PaginaNaoEncontrada /> }, // qualquer outro endereço
    ],
  },
]

// No arquivo único (aberto direto do computador) as rotas ficam depois de "#": abrir.html#/objetos
export const router = import.meta.env.VITE_ROTEAMENTO === 'hash' ? createHashRouter(rotas) : createBrowserRouter(rotas)
