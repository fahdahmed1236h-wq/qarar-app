/* QARAR 2 — التثبيت والشغل أوفلاين (PWA)
   كل حاجة هنا حقيقية: بنسأل المتصفح نفسه. مفيش زرار تثبيت وهمي. */
(function () {
  var deferred = null;      /* حدث التثبيت اللي المتصفح بعته */
  var swState = '—';        /* حالة الـ service worker */
  var installedEvent = false;

  function standalone() {
    try {
      if (window.matchMedia && matchMedia('(display-mode: standalone)').matches) return true;
    } catch (e) {}
    return navigator.standalone === true;
  }
  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  function isAndroid() { return /Android/i.test(navigator.userAgent); }
  function isSafari() { return /^((?!chrome|android|crios|fxios).)*safari/i.test(navigator.userAgent); }
  function el(id) { return document.getElementById(id); }

  function chip() {
    var c = el('pwaChip');
    if (!c) return;
    if (standalone() || installedEvent) {
      c.textContent = 'متثبت على الجهاز';
      c.style.display = '';
      c.style.cursor = 'default';
      c.style.background = '#15803D';
      c.style.color = '#fff';
    } else {
      c.textContent = deferred ? 'ثبّت التطبيق' : 'تثبيت التطبيق';
      c.style.display = '';
      c.style.cursor = 'pointer';
      c.style.background = '#0284C7';
      c.style.color = '#fff';
    }
  }

  function net() {
    var c = el('offChip');
    if (!c) return;
    c.style.display = navigator.onLine ? 'none' : '';
  }

  function instructions() {
    var steps, note = '';
    if (isIOS()) {
      steps = 'من سفاري: اضغط زرار <b>المشاركة</b> (المربع اللي فيه سهم لفوق) → انزل واختار <b>«إضافة إلى الشاشة الرئيسية»</b> → <b>إضافة</b>.';
      if (!isSafari()) note = 'على الآيفون التثبيت بيشتغل من سفاري بس. افتح الرابط في سفاري.';
    } else if (isAndroid()) {
      steps = 'من كروم: اضغط النقط التلاتة فوق → <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.';
    } else {
      steps = 'من كروم أو إيدج على الكمبيوتر: فيه أيقونة تثبيت (شاشة صغيرة فيها سهم) في آخر شريط العنوان — اضغطها → <b>تثبيت</b>. أو من القائمة: <b>«تثبيت قرار»</b>.';
      note = 'لو المتصفح مش بيدعم التثبيت (فايرفوكس مثلًا)، التطبيق بيفضل شغال عادي في التاب، وأوفلاين برضه.';
    }
    return { steps: steps, note: note };
  }

  function row(html, extra) {
    var d = document.createElement('div');
    d.style.cssText = 'font-size:14px !important;line-height:2 !important;display:block !important;margin:0 0 10px !important;color:#1F2937 !important;' + (extra || '');
    d.innerHTML = html;
    return d;
  }

  function openSheet() {
    var old = document.getElementById('pwaSheet');
    if (old) old.remove();
    var i = instructions();

    var ov = document.createElement('div');
    ov.id = 'pwaSheet';
    ov.style.cssText = 'position:fixed !important;inset:0 !important;background:rgba(15,23,42,.5) !important;z-index:99999 !important;display:flex !important;align-items:center !important;justify-content:center !important;padding:16px !important;';

    var box = document.createElement('div');
    box.style.cssText = 'background:#fff !important;border-radius:16px !important;max-width:520px !important;width:100% !important;max-height:86vh !important;overflow:auto !important;padding:18px 18px 14px !important;box-shadow:0 24px 60px rgba(15,23,42,.3) !important;direction:rtl !important;text-align:right !important;';

    var head = document.createElement('div');
    head.style.cssText = 'display:flex !important;align-items:center !important;justify-content:space-between !important;gap:10px !important;margin-bottom:14px !important;';
    var h = document.createElement('div');
    h.textContent = 'تثبيت قرار على الجهاز';
    h.style.cssText = 'font-size:17px !important;font-weight:800 !important;color:#0F172A !important;line-height:1.6 !important;';
    var x = document.createElement('button');
    x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', 'إغلاق');
    x.style.cssText = 'border:0 !important;background:#F1F5F9 !important;color:#334155 !important;width:34px !important;height:34px !important;border-radius:10px !important;font-size:20px !important;line-height:1 !important;cursor:pointer !important;flex:0 0 auto !important;';
    x.onclick = function () { ov.remove(); };
    head.appendChild(h); head.appendChild(x);

    var note = document.createElement('div');
    note.style.cssText = 'background:#FFF7ED !important;border:1px solid #FED7AA !important;border-radius:12px !important;padding:10px 12px !important;margin-bottom:12px !important;';
    note.appendChild(row('<b>ليه تثبته؟</b> يفتح من أيقونة على الشاشة زي أي تطبيق، من غير شريط عنوان، وبيشتغل <b>من غير نت</b> — لأن بياناتك كلها على جهازك أصلًا.'));

    box.appendChild(head);
    box.appendChild(note);
    box.appendChild(row(i.steps));
    if (i.note) box.appendChild(row(i.note, 'color:#B45309 !important;font-size:13px !important;'));

    var st = swState === 'active' || swState === 'ready';
    box.appendChild(row('حالة الشغل أوفلاين: <b>' + (st ? 'مفعّل — ملفات التطبيق محفوظة على الجهاز' : swState === 'unsupported' ? 'المتصفح مش بيدعمه' : 'بيتجهّز') + '</b>', 'background:#F1F5F9 !important;border-radius:10px !important;padding:9px 12px !important;'));
    box.appendChild(row('الإشعارات الفورية لسه مش متاحة. المزامنة بين الأجهزة اختيارية وبتتفعّل من الإعدادات بعد الدخول.', 'color:#64748B !important;font-size:12.5px !important;'));

    var acts = document.createElement('div');
    acts.style.cssText = 'display:flex !important;gap:8px !important;margin-top:6px !important;';
    if (deferred) {
      var b1 = document.createElement('button');
      b1.type = 'button'; b1.textContent = 'ثبّت دلوقتي';
      b1.style.cssText = 'flex:1 !important;border:0 !important;background:#EA580C !important;color:#fff !important;font-weight:800 !important;font-size:14px !important;padding:11px 14px !important;border-radius:11px !important;cursor:pointer !important;';
      b1.onclick = function () { ov.remove(); install(); };
      acts.appendChild(b1);
    }
    var b2 = document.createElement('button');
    b2.type = 'button'; b2.textContent = 'إغلاق';
    b2.style.cssText = 'flex:1 !important;border:1px solid #E2E8F0 !important;background:#fff !important;color:#334155 !important;font-weight:700 !important;font-size:14px !important;padding:11px 14px !important;border-radius:11px !important;cursor:pointer !important;';
    b2.onclick = function () { ov.remove(); };
    acts.appendChild(b2);
    box.appendChild(acts);

    ov.appendChild(box);
    ov.addEventListener('click', function (e) { if (e.target === ov) ov.remove(); });
    document.addEventListener('keydown', function esc(e) {
      if (e.key === 'Escape') { ov.remove(); document.removeEventListener('keydown', esc); }
    });
    document.body.appendChild(ov);
  }

  function install() {
    if (standalone() || installedEvent) { chip(); return; }
    if (deferred && deferred.prompt) {
      var d = deferred;
      d.prompt();
      var p = d.userChoice;
      if (p && p.then) p.then(function (r) {
        if (r && r.outcome === 'accepted') { installedEvent = true; }
        deferred = null;
        chip();
      });
      return;
    }
    openSheet();
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    chip();
  });
  window.addEventListener('appinstalled', function () {
    installedEvent = true; deferred = null; chip();
  });
  window.addEventListener('online', net);
  window.addEventListener('offline', net);

  function register() {
    if (!('serviceWorker' in navigator)) { swState = 'unsupported'; return; }
    if (location.protocol === 'file:') { swState = 'unsupported'; return; }
    /* updateViaCache:'none' = ملف الـsw نفسه ما يتجابش من كاش، وبنطلب تحديث فورًا عند كل فتح */
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
      swState = reg.active ? 'active' : 'ready';
      try { reg.update(); } catch (eU) {}
      precache();
      if (reg.installing || reg.waiting) {
        var w = reg.installing || reg.waiting;
        w.addEventListener('statechange', function () { swState = reg.active ? 'active' : 'ready'; });
      }
    }).catch(function () { swState = 'failed'; });
  }

  /* نبعتها للـ service worker عشان يحفظ ملفات الصفحة دي من أول زيارة */
  function precache() {
    var run = function () { try {
      navigator.serviceWorker.ready.then(function (reg) {
        var sw = reg.active;
        if (!sw) return;
        var base = location.href;
        var urls = [location.origin + location.pathname,
          new URL('manifest.json', base).href,
          new URL('icon-192.png', base).href,
          new URL('icon-512.png', base).href];
        document.querySelectorAll('script[src],link[rel=stylesheet]').forEach(function (n) {
          var u = n.src || n.href;
          if (u && u.indexOf(location.origin) === 0) urls.push(u);
        });
        /* ملفات المجموعات الكسولة مش وسوم في الصفحة، بس لازم تتحفظ من أول زيارة
           عشان شاشاتها تفتح أوفلاين حتى لو ما اتفتحتش قبل كده */
        try {
          if (window.QLazyGroups && window.QLazyGroups.urls) {
            window.QLazyGroups.urls().forEach(function (u) { urls.push(new URL(u, base).href); });
          }
        } catch (eL) {}
        sw.postMessage({ type: 'precache', urls: urls.filter(function (v, i, a) { return a.indexOf(v) === i; }) });
      });
    } catch (e) {} };
    /* لا ننافس أول رسم/تنفيذ: الحفظ الكامل وقت الخمول، وSW يطلب الناقص فقط */
    if (window.requestIdleCallback) requestIdleCallback(run, { timeout: 5000 });
    else setTimeout(run, 2500);
  }

  function bind() {
    var c = el('pwaChip');
    if (c && !c.__bound) { c.__bound = 1; c.addEventListener('click', install); }
  }

  /* نسخة جديدة من الـservice worker خدت مكان القديمة → نعيد تحميل مرة واحدة عشان الواجهة تبقى آخر نسخة */
  try {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('controllerchange', function () {
        try {
          if (sessionStorage.getItem('qarar.reloaded') === '1') return;
          sessionStorage.setItem('qarar.reloaded', '1');
        } catch (eS) {}
        location.reload();
      });
    }
  } catch (eC) {}

  /* «حدّث النسخة دلوقتي»: يمسح كل الكاش، يشيل الـservice worker، ويعيد التحميل بعنوان جديد */
  window.__qForceUpdate = function () {
    var go = function () { location.replace(location.pathname + '?v=' + Date.now()); };
    try {
      var jobs = [];
      if (window.caches && caches.keys) {
        jobs.push(caches.keys().then(function (ks) {
          return Promise.all(ks.map(function (k) { return caches.delete(k); }));
        }));
      }
      if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
        jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
          return Promise.all(rs.map(function (r) { return r.unregister(); }));
        }));
      }
      if (!jobs.length) { go(); return 'reloaded'; }
      Promise.all(jobs).then(go).catch(go);
      return 'clearing';
    } catch (e) { go(); return 'reloaded'; }
  };

  function init() {
    chip(); net(); bind(); register();
    setInterval(function () { chip(); bind(); }, 4000);
  }

  window.QPwa = {
    install: install, standalone: standalone, sheet: openSheet,
    sw: function () { return swState; },
    canInstall: function () { return !!deferred; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
