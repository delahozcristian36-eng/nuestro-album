// Service worker: recibe los avisos aunque la página esté cerrada
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) {}
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const abierta = wins.some(w => w.visibilityState === 'visible');
    const tag = d.tag || 'album';
    // Al llegar el aviso de un mensaje, este celular lo "recibió": se lo decimos al servidor (✓✓ gris para quien lo escribió)
    if (tag === 'mensaje') fetch('/api/mensajes/entregados', { method: 'PUT', credentials: 'same-origin', headers: { 'X-Requested-With': 'album' } }).catch(() => {});
    await self.registration.showNotification(d.titulo || 'Nuestro álbum 🩷', {
      body: d.texto || '',
      icon: '/icons/icon-192.png',
      tag, renotify: true,
      data: { url: d.url || '/' }
    });
    // Si ya tienes la página abierta, el aviso en pantalla de la página basta: lo quitamos enseguida
    if (abierta) {
      await new Promise(r => setTimeout(r, 3000));
      (await self.registration.getNotifications({ tag })).forEach(n => n.close());
    }
  })());
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) if (w.url === url && 'focus' in w) return w.focus();
    return self.clients.openWindow(url);
  })());
});