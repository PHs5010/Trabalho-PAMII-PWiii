// Itens de navegação principais. Só entram aqui rotas que já existem.
export const LINKS_PRINCIPAIS: { para: string; rotulo: string }[] = [
  { para: '/', rotulo: 'Início' },
  { para: '/objetos', rotulo: 'Objetos' },
  { para: '/como-funciona', rotulo: 'Como funciona' },
]

export const LINKS_USUARIO: { para: string; rotulo: string }[] = [
  { para: '/meus-objetos', rotulo: 'Meus objetos' },
  { para: '/minhas-solicitacoes', rotulo: 'Minhas solicitações' },
  { para: '/conversas', rotulo: 'Conversas' },
  { para: '/notificacoes', rotulo: 'Notificações' },
  { para: '/perfil', rotulo: 'Meu perfil' },
]
