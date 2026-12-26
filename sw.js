/* Shows notifications, nothing else: no page or data is ever kept offline, so the app can never show old numbers. */
try { importScripts("lang.js?v=d6c9b0f322"); } catch { /* then the notices stay in Hinglish */ }
const word = async () => { try { return (await (await caches.open("m8")).match("m8-lang")) && self.Lang ? self.Lang.en : (t) => t; } catch { return (t) => t; } }; // the language chosen on this device
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let n = {}; try { n = e.data.json(); } catch { n = { title: "Portfolio System", body: "Naya message" }; }
  e.waitUntil(word().then((w) => self.registration.showNotification(w(String(n.title || "Portfolio System")), { body: w(String(n.body || "")), icon: "icon-192.png", badge: "badge-96.png", tag: String(n.tag || "m8"), renotify: true, data: { url: String(n.url || "#/home") } })));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const hash = /^#\/[\w/-]*$/.test(e.notification.data?.url || "") ? e.notification.data.url : "#/home", to = new URL("./" + hash, self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((w) => { const c = w.find((x) => x.url.startsWith(self.registration.scope)); return c ? c.navigate(to).then((x) => (x || c).focus()).catch(() => c.focus()) : self.clients.openWindow(to); }));
});
