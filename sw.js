// abre o app mesmo sem internet (só quando publicado); os dados nunca passam por aqui
const C = 'tom-28';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(['index.html', 'favicon.svg', 'icone-pote-T.png', 'abertura.css', 'abertura.js', 'privacidade.html', 'nucleo.js', 'ondas.js', 'comum.css', 'potes.css', 'fontes/Figtree-latin.woff2']))); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copia = r.clone(); caches.open(C).then(c => c.put(u.pathname, copia)); } return r; }).catch(() => caches.match(u.pathname, { ignoreSearch: true })));
});
