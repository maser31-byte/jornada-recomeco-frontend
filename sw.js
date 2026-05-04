'use strict';

const CACHE  = 'financas-v1';
const ASSETS = [
  './finance.html',
  './finance.css',
  './finance.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png',
  'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js',
];

// Instala e faz cache de todos os assets estáticos
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

// Remove caches antigas quando atualiza o SW
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Estratégia: Cache-First para assets, Network-First para API
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);

  // Chamadas de API: sempre tenta rede, cai para cache só se offline
  if (url.pathname.startsWith('/api/')) {
    e.respondWith(
      fetch(e.request).catch(() =>
        caches.match(e.request).then(r => r || new Response(
          JSON.stringify({ error: 'Sem conexão. Dados em cache podem estar desatualizados.' }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        ))
      )
    );
    return;
  }

  // Assets estáticos: cache primeiro, rede como fallback
  e.respondWith(
    caches.match(e.request).then(cached => {
      if (cached) return cached;
      return fetch(e.request).then(response => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE).then(c => c.put(e.request, clone));
        }
        return response;
      });
    })
  );
});
