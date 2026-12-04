/*
 * Service worker do aplicativo (PWA).
 *
 * - Arquivos do site (/assets/…, com nome único por versão) ficam em cache: o app abre
 *   rápido e funciona sem internet para mostrar as telas.
 * - Páginas: busca na rede; sem internet, usa a última versão guardada.
 * - Dados (Supabase) e qualquer outro endereço NUNCA passam pelo cache: informação de
 *   objetos, conversas e contas é sempre buscada no servidor.
 */
const VERSAO = 'achados-v1.10.1'
const ESSENCIAIS = ['/', '/manifest.webmanifest', '/favicon.svg', '/icones/icone-192.png']

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(VERSAO).then((cache) => cache.addAll(ESSENCIAIS)))
  self.skipWaiting()
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((chaves) => Promise.all(chaves.filter((c) => c !== VERSAO).map((c) => caches.delete(c))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request
  if (pedido.method !== 'GET') return
  const url = new URL(pedido.url)
  if (url.origin !== self.location.origin) return

  // Navegação (abrir uma página): rede primeiro; offline, a página inicial guardada (o app cuida da rota).
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => {
          const copia = resposta.clone()
          caches.open(VERSAO).then((cache) => cache.put('/', copia))
          return resposta
        })
        .catch(() => caches.match('/')),
    )
    return
  }

  // Arquivos estáticos: cache primeiro (o nome muda a cada versão, então nunca fica velho).
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icones/') || ESSENCIAIS.includes(url.pathname)) {
    evento.respondWith(
      caches.match(pedido).then(
        (guardado) =>
          guardado ||
          fetch(pedido).then((resposta) => {
            if (resposta.ok) {
              const copia = resposta.clone()
              caches.open(VERSAO).then((cache) => cache.put(pedido, copia))
            }
            return resposta
          }),
      ),
    )
  }
})
