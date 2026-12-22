/* Service worker do app do aluno (Rogério Costa): notificações push e app instalável.
   Não guarda páginas em cache (o app sempre busca a versão nova); só existe para push e instalação. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { corpo: e.data && e.data.text() }; }
  const titulo = d.titulo || "Rogério Costa";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: d.corpo || "",
    icon: "/brand/icon-192.png",
    badge: "/brand/icon-192.png",
    tag: d.tag || undefined,
    renotify: !!d.tag,
    data: { url: d.url || "/paciente" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "/paciente", self.location.origin).href;
  e.waitUntil((async () => {
    const abas = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of abas) {
      if (c.url.startsWith(self.location.origin) && "navigate" in c) { await c.navigate(url); return c.focus(); }
    }
    return self.clients.openWindow(url);
  })());
});
