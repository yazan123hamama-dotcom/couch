// sw.js: دايماً يجيب آخر نسخة من النت، ويستخدم المحفوظة بس لما ينقطع الإنترنت
// + بيستقبل تنبيهات الماء والرياضة من السيرفر حتى لو التطبيق مسكّر
const CACHE = "couch-v3";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) {
        if (k !== CACHE) await caches.delete(k);
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET" || new URL(r.url).origin !== location.origin) return;
  e.respondWith(
    fetch(r, { cache: "no-cache" })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(r, copy));
        return res;
      })
      .catch(() => caches.match(r).then((m) => m || caches.match("index.html")))
  );
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) {}
  const water = d.t === "water";
  const title = water ? "تذكير الماء 💧" : "تذكير الرياضة 💪";
  const body = water ? "قوم اشرب ماء وتحرّك شوي 💧" : "لسا ما خلصت تمرين اليوم؟ قوم يلا نتمرّن 💪";
  e.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "icon-192.png",
      badge: "icon-192.png",
      tag: water ? "water" : "train",
      renotify: true,
      requireInteraction: true,
      vibrate: [300, 150, 300, 150, 600],
      data: { url: "./" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) =>
      list.length ? list[0].focus() : clients.openWindow("./")
    )
  );
});
