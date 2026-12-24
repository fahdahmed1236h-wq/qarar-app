/* QARAR 2 — Service Worker: التطبيق يفتح ويشتغل من غير نت.
   الملفات ببصمة محتوى (?v=hash) فالكاش-فيرست آمن، وصفحة HTML بتيجي من الشبكة الأول. */
var CACHE = 'qarar-sw-a687d00f';

var SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* كل ملف لوحده: لو واحد فشل الباقي بيكمّل */
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

/* الصفحة بتبعت قايمة ملفاتها بعد التحميل عشان تتحفظ من أول زيارة */
self.addEventListener('message', function (e) {
  var d = e.data || {};
  if (d.type !== 'precache' || !d.urls || !d.urls.length) return;
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      return Promise.all(d.urls.map(function (u) {
        return c.match(u).then(function (m) {
          if (m) return;
          /* الملفات دي الصفحة نفسها حمّلتها للتو — الطلب من كاش المتصفح مش من الشبكة */
          return c.add(new Request(u)).catch(function () {});
        });
      }));
    })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (ks) {
      return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== location.origin) return;

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then(function (r) {
        var c = r.clone();
        caches.open(CACHE).then(function (x) { x.put(req, c); });
        return r;
      }).catch(function () {
        return caches.match(req).then(function (m) { return m || caches.match('/') || caches.match('/index.html'); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (m) {
      if (m) return m;
      return fetch(req, { cache: 'no-store' }).then(function (r) {
        if (r && r.ok) {
          var c = r.clone();
          caches.open(CACHE).then(function (x) { x.put(req, c); });
        }
        return r;
      });
    })
  );
});
