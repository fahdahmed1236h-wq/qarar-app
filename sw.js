/* QARAR 2 — Service Worker: التطبيق يفتح ويشتغل من غير نت.
   الملفات ببصمة محتوى (?v=hash) فالكاش-فيرست آمن، وصفحة HTML بتيجي من الشبكة الأول. */
var CACHE = 'qarar-sw-beta-20261224-a31h-merge-a38'; /* بصمة المصالحة: لازم تتبدّل مع أي تغيير في ملفات الشل وإلا الكاش القديم يخفيه.
   Rollback: ملفات a26 (qarar-a26-*) تفضل في الريبو عند النشر وما تتمسحش؛ الرجوع = إعادة نشر index/sw بتوع a26. */

/* ملفا السولفر في الـprecache بنفس ?v= اللي في index.html (العميل بيطلب الـWorker
   ببصمة js__decision.js، والكاش بيطابق الرابط بالحرف) — لو البصمة اتغيرت في
   index.html لازم تتغير هنا معاها. الـWorker مش وسم script فمش هيوصل لقايمة
   js__pwa.js الديناميكية لوحده. QSolver متاح بعد الربط، لكن المستهلك المتزامن
   في js__brainmath.js بيستخدمه زر التحسين في الخلفية. */
var SHELL = ['./', './manifest.json', './icon-192.png', './icon-512.png', './icon-180.png',
  './js__solver-client.js?v=wave5-20261224', './js__solver-worker.js?v=wave5-20261224',
  './js__ops-plan.js?v=wave3-20261223', './js__integrations-mock.js?v=wave3-20261223',
  './js__sync-sim.js?v=wave3-20261223', './js__i18n.js?v=wave4-20261223', './js__fake-banner.js?v=wave3-20261224',
  './css__specialty.css?v=audit-motion-20261223', './js__specialty.js?v=polish-20261224-4',
  './js__safe-math.js?v=audit-motion4-20261223', './js__motion-adapters.js?v=wave5-20261224', './css__wave4.css?v=wave5-20261224', './js__motion.js?v=wave5-20261224', './js__building-catalog.js?v=beta-20261224-a31h-merge-a38', './js__buildings.js?v=beta-20261224-a31h-merge-a38', './css__buildings.css?v=beta-20261224-a31h-merge-a38', './js__ui.js?v=beta-20261224-a31h-merge-a38',
  './css__power.css?v=power110-20261223', './css__power-new10.css?v=audit-motion4-20261223', './js__batch-guard.js?v=power110-20261223', './js__power-ops.js?v=power110-20261223',
  './js__power-docs.js?v=wave4-20261224', './js__power-insights.js?v=wave3-20261224',
  './js__power-admin.js?v=wave3-20261224', './js__power-new10.js?v=wave3-20261224', './js__power-catalog.js?v=wave4-20261224',
  /* كسول: مش وسوم في index.html، بس في الـprecache عشان يفتح أوفلاين من أول زيارة */
  './js__data-gate.js?v=datagate1-20261223', './js__lazy-groups.js?v=beta-20261224-a31h-merge-a38',
  './js__reports-center.js?v=beta-20261224-a31h-merge-a38', './js__scope.js?v=beta-20261224-a31h-merge-a38', './js__manual-pay.js?v=wave5-20261224',
  /* edition + دفع يدوي + محمّل إكسل: وسوم index بتتبعت ديناميكيًا من js__pwa.js،
     ودول ثابتين هنا عشان أول زيارة تقفل قبل رسالة precache ما تكسّرش أوفلاين */
  './js__edition.js?v=caf3cd57', './js__lazy-xlsx.js?v=wave5-20261224',
  /* مكتبة إكسل (932KB) مش في precache الإجباري عمدًا: بتتحمّل عند أول
     تصدير/استيراد فعلي وبعدها fetch handler بيكاشها runtime فتشتغل أوفلاين؛
     قبل أول استخدام أوفلاين الرسالة صريحة وCSV متاح. */
  './manifest.json?v=beta-20261224-a31h-merge-a38', './icon-maskable-512.png',
  './icons__icon-180.png', './icons__icon-192.png', './icons__icon-512.png',
  './css__fonts.css?v=f93297e3',
  './fonts__cairo-arabic.woff2', './fonts__cairo-latin-ext.woff2', './fonts__cairo-latin.woff2',
  './fonts__plex-01.woff2', './fonts__plex-02.woff2', './fonts__plex-03.woff2', './fonts__plex-04.woff2',
  './fonts__plex-05.woff2', './fonts__plex-06.woff2', './fonts__plex-07.woff2', './fonts__plex-08.woff2',
  './fonts__plex-700-ar.woff2'];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* كل ملف لوحده: لو واحد فشل الباقي بيكمّل. الروابط المُنسّخة ?v=
         ثابتة المحتوى باتفاقية المشروع، فتستفيد من HTTP cache بدل إعادة
         تنزيل ما حمّلته الصفحة للتو؛ غير المُنسّخة تفضل reload. */
      return Promise.all(SHELL.map(function (u) {
        var versioned = u.indexOf('?v=') > -1;
        return c.add(new Request(u, versioned ? { cache: 'force-cache' } : { cache: 'reload' })).catch(function () {});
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
        /* نفس الأصل بس: رسالة precache ما تحوّلش الـSW لمخزن روابط خارجية */
        try { if (new URL(u, location.href).origin !== location.origin) return; }
        catch (err) { return; }
        return c.match(u).then(function (m) {
          if (m) return;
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
        /* صفحة خطأ 500 من الشبكة ما تتكاشش كأنها التطبيق */
        if (!r || !r.ok) return r;
        var c = r.clone();
        caches.open(CACHE).then(function (x) { x.put(req, c); });
        return r;
      }).catch(function () {
        return caches.match(req).then(function (m) { return m || caches.match('./') || caches.match('./index.html'); });
      })
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(function (m) {
      if (m) return m;
      return fetch(req, { cache: 'no-store' }).then(function (r) {
        if (r && r.status === 200) {
          var c = r.clone();
          caches.open(CACHE).then(function (x) { x.put(req, c); });
        }
        return r;
      });
    })
  );
});
