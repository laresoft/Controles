// v50: Ternica - fotos actualizadas Diego, Luis, Saracho y Lester.
const NOMBRE_CACHE = 'controles-v50';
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
  '/persona-diego-lutzen-rostro.jpg',
  '/persona-luis-conde-rostro.jpg',
  '/persona-fernando-saracho-rostro.jpg',
  '/persona-lester-regalado-rostro.jpg',
  '/persona-diego-lutzen.jpg',
  '/persona-luis-conde.jpg',
  '/persona-fernando-saracho.jpg',
  '/persona-lester-regalado.jpg',
  '/persona-diego-lutzen-foto.jpg',
  '/persona-luis-conde-foto.jpg',
  '/persona-fernando-saracho-foto.jpg',
  '/persona-lester-regalado-foto.jpg',
  '/persona-domingo-balbuena-foto.jpg',
  '/persona-leonardo-menendez-foto.jpg',
  '/persona-facundo-fernandez-foto.jpg',
  '/persona-roberto-silva-foto.jpg'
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
