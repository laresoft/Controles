// v30: fotos HD del modal de Ternica con nombres nuevos para evitar caché antigua.
const NOMBRE_CACHE = 'controles-v30';
const ARCHIVOS = [
  '/',
  '/index.html',
  '/servicios.html',
  '/reservas.html',
  '/pedidos.html',
  '/style.css',
  '/script.js',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/favicon-32.png',
  '/favicon-64.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
  '/ternica.svg',
  '/persona-diego-lutzen-hd.jpg',
  '/persona-luis-conde-hd.jpg',
  '/persona-fernando-saracho-hd.jpg',
  '/persona-lester-regalado-hd.jpg'
];

self.addEventListener('install', (evento) => {
  evento.waitUntil(caches.open(NOMBRE_CACHE).then((cache) => cache.addAll(ARCHIVOS)));
  self.skipWaiting();
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== NOMBRE_CACHE).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

self.addEventListener('fetch', (evento) => {
  if (evento.request.method !== 'GET') return;
  const url = new URL(evento.request.url);
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/.well-known/')) return;
  evento.respondWith(caches.match(evento.request).then((respuesta) => respuesta || fetch(evento.request)));
});
