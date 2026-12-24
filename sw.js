// Service worker do Drum Control: deixa o app instalável e abrir rápido.
// Estratégia: sempre tenta a rede primeiro (para pegar a versão nova); se estiver sem internet, usa a cópia guardada.
const V = 'dc-v5';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== V) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;   // nada do Supabase passa por aqui
  e.respondWith((async () => {
    try {
      const nova = await fetch(r, { cache: 'no-cache' });
      if (nova.ok) { const c = await caches.open(V); c.put(r, nova.clone()); }
      return nova;
    } catch {
      return (await caches.match(r)) || (await caches.match('./')) || Response.error();
    }
  })());
});
