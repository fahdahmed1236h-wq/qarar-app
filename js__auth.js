/* QARAR 2 — auth محلي: IndexedDB + PBKDF2-SHA256 */
(function () {
  var DB = 'qarar2', STORE = 'users', ITER = 210000, SES = 'qarar2.session';
  var enc = new TextEncoder();

  /* قاعدة qarar2: نسخة 2 عشان الترقية تشتغل على أي قاعدة قديمة (كانت بتتعمل نسخة 1 من غير stores
     فـonupgradeneeded مكانش بيشتغل تاني والـusers store مكنش بيتعمل أبدًا). */
  var DB_VER = 2;
  function upgrade(db) {
    try { if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'email' }); } catch (e) {}
  }
  function openVer() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, DB_VER);
      r.onupgradeneeded = function () { upgrade(r.result); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('idb')); };
      r.onblocked = function () { rej(new Error('blocked')); };
    });
  }
  function dropDb() {
    return new Promise(function (res) {
      try {
        var d = indexedDB.deleteDatabase(DB);
        d.onsuccess = function () { res(true); };
        d.onerror = function () { res(false); };
        d.onblocked = function () { res(false); };
      } catch (e) { res(false); }
    });
  }
  function open() {
    return openVer().then(function (db) {
      /* القاعدة ممكن تكون نسخة 2 وبريضة من stores — نمسحها ونعيد إنشاها (مفيش حسابات هتضيع لأن مفيش store) */
      if (db.objectStoreNames.contains(STORE)) return db;
      try { db.close(); } catch (e) {}
      return dropDb().then(openVer);
    });
  }
  /* رسالتنا العربية بتوصل زي ما هي — arErr للعطل الحقيقي بس (تخزين/فتح القاعدة) */
  function userMsg(e) {
    var m = String((e && e.message) || '');
    if (m && /[\u0600-\u06FF]/.test(m)) return m;
    return window.__qAuthErr ? window.__qAuthErr(e) : m;
  }
  function arErr(e) {
    var m = String((e && (e.name || e.message)) || '');
    if (/blocked|version|quota|invalidstate/i.test(m)) return 'المتصفح مش قادر يفتح مخزن الحسابات — اقفل أي تابات تانية للتطبيق وجرّب تاني.';
    return 'حصلت مشكلة في تخزين الحساب على الجهاز — جرّب تحديث الصفحة أو متصفح تاني.';
  }
  window.__qAuthErr = arErr;
  function get(email) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var q = db.transaction(STORE, 'readonly').objectStore(STORE).get(email);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }
  function put(u) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, 'readwrite'), q = t.objectStore(STORE).put(u);
        q.onsuccess = function () { res(true); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }

  function b64(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function rnd(n) { var b = new Uint8Array(n); crypto.getRandomValues(b); return b64(b); }

  function derive(pass, saltB64) {
    var salt = Uint8Array.from(atob(saltB64), function (c) { return c.charCodeAt(0); });
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' }, k, 256); })
      .then(b64);
  }
  function code() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    var b = new Uint8Array(8); crypto.getRandomValues(b);
    for (var i = 0; i < 8; i++) s += A[b[i] % A.length];
    return s.slice(0, 4) + '-' + s.slice(4);
  }

  /* ---------- session ---------- */
  function setSession(u, days) {
    var exp = Date.now() + (days === false ? 0 : 7 * 864e5);
    try { localStorage.removeItem('qarar2.acct.loggedout'); } catch (e) {}
    localStorage.setItem(SES, JSON.stringify({ email: u.email, name: u.name, exp: exp }));
  }
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SES) || 'null');
      if (!s || !s.email) return null;
      if (s.exp && s.exp < Date.now()) { localStorage.removeItem(SES); return null; }
      return s;
    } catch (e) { return null; }
  }
  function clearSession() {
    localStorage.removeItem(SES);
    /* خروج بنفسه: مش بنرجّع الجلسة لوحدنا بعد كده */
    try { localStorage.setItem('qarar2.acct.loggedout', '1'); } catch (e) {}
  }

  /* ---------- ui ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function pane(id) {
    ['pane-login', 'pane-signup', 'pane-reset', 'pane-code', 'pane-id'].forEach(function (p) { $(p).classList.toggle('hidden', p !== id); });
  }
  function showAuth() { $('authScreen').classList.remove('hidden'); $('app').classList.add('hidden'); }
  function showApp(s) {
    $('authScreen').classList.add('hidden');
    $('app').classList.remove('hidden');
    if (window.QShell) window.QShell.start(s);
  }
  function busy(btn, on, label) { btn.disabled = on; btn.textContent = on ? (label || '…') : btn.dataset.label; }

  /* زرار «انسخ الكود» على شاشة الحساب الجديد — الكود ده الطريقة الوحيدة للاسترجاع */
  function copyCode() {
    var box = $('codeBox'), btn = $('codeCopy');
    var txt = String((box && box.textContent) || '').trim();
    function done(ok) {
      if (!btn) return;
      btn.textContent = ok ? 'اتنسخ ✓' : 'مش قادر أنسخ — حدد الكود بإيدك';
      setTimeout(function () { btn.textContent = btn.dataset.label || 'انسخ الكود'; }, 2600);
    }
    function fallback() {
      try {
        var r = document.createRange();
        r.selectNodeContents(box);
        var sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(r);
        var ok = document.execCommand('copy');
        sel.removeAllRanges();
        done(ok);
      } catch (e) { done(false); }
    }
    if (!txt || txt === '—') { done(false); return; }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(function () { done(true); }, fallback);
    } else fallback();
  }

  function boot() {
    ['liBtn', 'suBtn', 'reBtn'].forEach(function (id) { $(id).dataset.label = $(id).textContent; });
    var ccp = $('codeCopy');
    if (ccp) { ccp.dataset.label = ccp.textContent; ccp.onclick = copyCode; }
    if (window.QIDs) {
      var card = document.querySelector('.auth-card');
      if (card) card.insertAdjacentHTML('beforeend', window.QIDs.loginPane());
      var alt = document.querySelector('#pane-login .auth-alt');
      if (alt) alt.insertAdjacentHTML('beforeend', '<a id="goId">دخول بـ ID الشغل</a>');
      window.QIDs.bindLogin();
      var g = document.getElementById('goId'); if (g) g.onclick = function () { pane('pane-id'); };
      var g2 = document.getElementById('goLogin3'); if (g2) g2.onclick = function () { pane('pane-login'); };
    }

    /* ===== اختيار نوع النشاط وقت إنشاء أول حساب ===== */
    var actPick = null;
    var ab = $('suActBtn');
    if (ab) ab.onclick = function () {
      var host = $('suActHost');
      if (!host) return;
      if (!host.classList.contains('hidden')) { host.classList.add('hidden'); return; }
      if (!window.QVerticals) return;
      host.classList.remove('hidden');
      host.innerHTML = window.QVerticals.chooseHtml(actPick ? actPick.name : '');
      window.QVerticals.bindChoose(function (d) {
        actPick = { name: d.name, id: d.id || '' };
        ab.textContent = d.name;
        ab.style.fontWeight = '700';
        host.classList.add('hidden');
        var h = $('suActHint');
        if (h) h.textContent = 'تمام — «' + d.name + '». الشاشات والأصناف والوحدات هتتبني عليه.';
      });
    };

    $('goSignup').onclick = function () { pane('pane-signup'); };
    $('goReset').onclick = function () { pane('pane-reset'); };
    $('goLogin').onclick = $('goLogin2').onclick = function () { pane('pane-login'); };

    $('formLogin').onsubmit = function (e) {
      e.preventDefault();
      var email = $('liEmail').value.trim().toLowerCase(), pass = $('liPass').value, err = $('liErr'), btn = $('liBtn');
      err.textContent = '';
      if (!email || !pass) { err.textContent = 'اكتب الإيميل وكلمة السر.'; return; }
      busy(btn, true, 'بيدخل…');
      get(email).then(function (u) {
        if (!u) throw new Error('مفيش حساب بالإيميل ده على الجهاز. اعمل حساب جديد.');
        return derive(pass, u.salt).then(function (h) {
          if (h !== u.hash) throw new Error('كلمة السر غلط.');
          setSession(u, true);
          /* بيانات كل حساب لوحدها: نحفظ النشاط المطلوب وبعدين نعيد التحميل،
             عشان كل الشاشات تبدأ من تخزين الحساب ده بالظبط */
          try {
            if (u.activity) {
              var pk = JSON.stringify({ email: email, activity: u.activity, typeId: u.typeId || '' });
              localStorage.setItem('qarar2.acct.pending', pk);
              /* نسخة محفوظة للنشاط: شاشات بتحمّل المستند قبل الجلسة كانت بتستهلك «pending» */
              localStorage.setItem('qarar2.acct.activity', pk);
            }
          } catch (eP) {}
          busy(btn, false);
          location.reload();
        });
      }).catch(function (ex) { err.textContent = userMsg(ex); busy(btn, false); });
    };

    $('formSignup').onsubmit = function (e) {
      e.preventDefault();
      var name = $('suName').value.trim(), email = $('suEmail').value.trim().toLowerCase(),
        p1 = $('suPass').value, p2 = $('suPass2').value, err = $('suErr'), btn = $('suBtn');
      err.textContent = '';
      if (name.length < 2) { err.textContent = 'اكتب اسمك.'; return; }
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'الإيميل مش صحيح.'; return; }
      if (p1.length < 8) { err.textContent = 'كلمة السر لازم 8 حروف على الأقل.'; return; }
      if (p1 !== p2) { err.textContent = 'كلمتين السر مش متطابقتين.'; return; }
      if (!actPick) { err.textContent = 'اختار نوع نشاطك الأول — التطبيق بيتبني عليه.'; return; }
      busy(btn, true, 'بيتعمل…');
      var salt = rnd(16), rc = code();
      get(email).then(function (ex) {
        if (ex) throw new Error('فيه حساب بالإيميل ده بالفعل. سجّل دخول.');
        return derive(p1, salt).then(function (h) { return derive(rc, salt).then(function (rh) {
          return put({ email: email, name: name, salt: salt, hash: h, iter: ITER, rec: rh, activity: actPick.name, typeId: actPick.id, created: new Date().toISOString() });
        }); }).then(function () {
          /* حساب جديد = بيانات فاضية: بنعلّم إنه جديد، وبنحفظ النشاط، وبعدين نعيد التحميل
             عشان يبدأ من تخزين فاضي خاص بيه (بيانات أي حساب تاني بتتحفظ باسمه ومش بتظهر له) */
          try {
            if (window.QAccount && window.QAccount.markFresh) window.QAccount.markFresh(email);
            var pk = JSON.stringify({ email: email, activity: actPick.name, typeId: actPick.id || '' });
            localStorage.setItem('qarar2.acct.pending', pk);
            localStorage.setItem('qarar2.acct.activity', pk);
          } catch (eA) {}
          $('codeBox').textContent = rc;
          $('codeDone').onclick = function () { setSession({ email: email, name: name }, true); location.reload(); };
          pane('pane-code');
          busy(btn, false);
        });
      }).catch(function (ex) { err.textContent = userMsg(ex); busy(btn, false); });
    };

    $('formReset').onsubmit = function (e) {
      e.preventDefault();
      var email = $('reEmail').value.trim().toLowerCase(), rc = $('reCode').value.trim().toUpperCase(),
        p = $('rePass').value, err = $('reErr'), btn = $('reBtn');
      err.textContent = '';
      if (p.length < 8) { err.textContent = 'كلمة السر الجديدة لازم 8 حروف على الأقل.'; return; }
      busy(btn, true, 'بيتغير…');
      get(email).then(function (u) {
        if (!u) throw new Error('مفيش حساب بالإيميل ده.');
        return derive(rc, u.salt).then(function (rh) {
          if (rh !== u.rec) throw new Error('كود الاسترجاع غلط.');
          var salt = rnd(16);
          return derive(p, salt).then(function (h) {
            return put({ email: u.email, name: u.name, salt: salt, hash: h, iter: ITER, rec: rh, created: u.created, resetAt: new Date().toISOString() });
          }).then(function () { err.style.color = '#48D597'; err.textContent = 'اتغيرت. تقدر تدخل بكلمة السر الجديدة.'; setTimeout(function () { err.textContent = ''; err.style.color = ''; pane('pane-login'); $('liEmail').value = email; }, 1200); });
        });
      }).catch(function (ex) { err.textContent = userMsg(ex); }).then(function () { busy(btn, false); });
    };
  }

  /* شاشة التحميل: بتتشال أول ما نعرف ندخل التطبيق ولا شاشة الدخول — ومعاها أمان لو حصل خطأ */
  function bootDone() {
    try {
      var el = document.getElementById('bootSplash');
      if (!el) return;
      el.classList.add('off');
      setTimeout(function () { try { el.remove(); } catch (e) {} }, 220);
    } catch (e) {}
  }
  setTimeout(bootDone, 4000);
  window.QAuth = { session: session, clear: clearSession, showAuth: showAuth, showApp: showApp, bootDone: bootDone };
  document.addEventListener('DOMContentLoaded', function () {
    boot();
    var ids = window.QIDs && window.QIDs.session();
    if (ids) { showApp(ids); return; }
    var s = session();
    if (s) showApp({ name: s.name, email: s.email, role: 'manager', kind: 'user' }); else showAuth();
    bootDone();
  });
})();
