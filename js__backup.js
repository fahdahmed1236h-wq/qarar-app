/* QARAR 2 — نسخة احتياطية كاملة: كل التخزين المحلي + حساب الجهاز، واسترجاع بمعاينة قبل ما يكتب. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function arDT(iso) { try { return window.QAr ? window.QAr.dateTime(iso) : iso; } catch (e) { return iso; } }
  function kb(n) { return (Math.round((n / 1024) * 10) / 10).toLocaleString('en-US') + ' كيلو'; }
  function sizeText(n) {
    n = Number(n) || 0;
    if (n >= 1048576) return (Math.round((n / 1048576) * 10) / 10).toLocaleString('en-US') + ' ميجا';
    if (n >= 1024) return (Math.round((n / 1024) * 10) / 10).toLocaleString('en-US') + ' كيلو';
    return fmt(n) + ' بايت';
  }
  var LAST = 'backup.last';


  /* ===== تشفير النسخة: AES-GCM 256 بمفتاح من كلمة سر (PBKDF2-SHA256 150 ألف دورة) ===== */
  function b64(buf) { var b = new Uint8Array(buf), o = ''; for (var i = 0; i < b.length; i++) o += String.fromCharCode(b[i]); return btoa(o); }
  function unb64(s) { var bin = atob(s), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return a; }
  var ITER = 150000;
  function deriveKey(pass, salt, iter) {
    return crypto.subtle.importKey('raw', new TextEncoder().encode(String(pass)), 'PBKDF2', false, ['deriveKey'])
      .then(function (k) {
        return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter || ITER, hash: 'SHA-256' }, k,
          { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }
  function encryptWith(obj, pass) {
    var salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    return deriveKey(pass, salt).then(function (k) {
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, new TextEncoder().encode(JSON.stringify(obj)));
    }).then(function (ct) {
      return { app: 'QARAR2', format: 2, enc: 'AES-GCM', kdf: 'PBKDF2-SHA256', iter: ITER,
        salt: b64(salt), iv: b64(iv), ct: b64(ct), at: obj.at, counts: obj.counts };
    });
  }
  function decryptWith(file, pass) {
    if (!file || file.enc !== 'AES-GCM' || !file.ct) return Promise.reject(new Error('الملف مش مشفّر بالصيغة دي'));
    return deriveKey(pass, unb64(file.salt), file.iter || ITER).then(function (k) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(file.iv) }, k, unb64(file.ct));
    }).then(function (pt) { return JSON.parse(new TextDecoder().decode(pt)); });
  }

  /* مفاتيح الجهاز والحسابات التانية مش بتدخل النسخة:
     أرشيفات الحسابات (qarar2.acct.*)، الجلسة، المزامنة، والواجهة.
     كده نسخة حساب ما بتحتويش بيانات حساب تاني وما بترجعش عليه. */
  var SKIP_KEYS = ['qarar2.session', 'qarar2.idsession', 'qarar2.theme', 'qarar2.theme2', 'qarar2.nav.closed'];
  var SKIP_PREFIX = ['qarar2.acct.', 'qarar2.sync.'];
  function skipKey(k) {
    for (var i = 0; i < SKIP_KEYS.length; i++) if (k === SKIP_KEYS[i]) return true;
    for (var j = 0; j < SKIP_PREFIX.length; j++) if (k.indexOf(SKIP_PREFIX[j]) === 0) return true;
    return false;
  }
  function scan() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k || k.indexOf('qarar2') !== 0 || skipKey(k)) continue;
      out[k] = localStorage.getItem(k);
    }
    return out;
  }
  function meEmail() {
    try { var s = JSON.parse(localStorage.getItem('qarar2.session') || 'null'); return s && s.email ? String(s.email).toLowerCase() : ''; } catch (e) { return ''; }
  }
  function readUsers() {
    return new Promise(function (resolve) {
      try {
        var req = indexedDB.open('qarar2', 2);
        req.onupgradeneeded = function () {
          try { var d = req.result; if (!d.objectStoreNames.contains('users')) d.createObjectStore('users', { keyPath: 'email' }); } catch (e) {}
        };
        req.onerror = function () { resolve([]); };
        req.onsuccess = function () {
          var db = req.result;
          try {
            if (!db.objectStoreNames.contains('users')) { resolve([]); return; }
            var tx = db.transaction('users', 'readonly'), st = tx.objectStore('users'), all = st.getAll();
            all.onsuccess = function () {
              var me = meEmail();
              var list = (all.result || []).filter(function (u) { return u && String(u.email || '').toLowerCase() === me; });
              resolve(list);
            };
            all.onerror = function () { resolve([]); };
          } catch (e) { resolve([]); }
        };
      } catch (e) { resolve([]); }
    });
  }
  function writeUsers(users) {
    return new Promise(function (resolve) {
      /* حساب واحد بس: بنكتب سجل صاحب الحساب الحالي، مش كل حسابات الجهاز */
      var me = meEmail();
      users = (users || []).filter(function (u) { return u && String(u.email || '').toLowerCase() === me; });
      if (!users.length) return resolve(false);
      try {
        var req = indexedDB.open('qarar2', 2);
        req.onupgradeneeded = function () {
          try { var d = req.result; if (!d.objectStoreNames.contains('users')) d.createObjectStore('users', { keyPath: 'email' }); } catch (e) {}
        };
        req.onerror = function () { resolve(false); };
        req.onsuccess = function () {
          var db = req.result;
          try {
            var tx = db.transaction('users', 'readwrite'), st = tx.objectStore('users');
            users.forEach(function (u) { st.put(u); });
            tx.oncomplete = function () { resolve(true); };
            tx.onerror = function () { resolve(false); };
          } catch (e) { resolve(false); }
        };
      } catch (e) { resolve(false); }
    });
  }

  function counts() {
    var c = {};
    try {
      var p = window.QPurchasing && window.QPurchasing.load();
      if (p) { c['موردين'] = p.suppliers.length; c['أوامر شراء'] = p.pos.length; c['فواتير موردين'] = p.invoices.length; }
    } catch (e) {}
    try {
      var cb = window.QCashbox && window.QCashbox.load();
      if (cb) { c['حركات خزنة'] = (cb.moves || []).length; }
    } catch (e) {}
    try {
      var D = window.QD && window.QD.load();
      if (D) { c['أصناف'] = (D.items || []).length; c['طلبات'] = (D.orders || []).length; }
    } catch (e) {}
    /* الفواتير والعملاء الحقيقيين مش في المستند القديم — بنعدّهم من مصادرهم */
    try {
      var invs = (window.QInvoices && window.QInvoices.all) ? window.QInvoices.all({ allBranches: true }).length : 0;
      c['فواتير بيع'] = invs;
    } catch (e2) {}
    try {
      var names = {};
      var D2 = window.QD && window.QD.load ? window.QD.load() : null;
      if (D2 && Array.isArray(D2.customers)) D2.customers.forEach(function (x) { var n = String((x && x.name) || '').trim(); if (n) names[n] = 1; });
      var cs = (window.QCRM && window.QCRM.customers) ? (window.QCRM.customers() || []) : [];
      cs.forEach(function (x) { var n = String((x && x.name) || '').trim(); if (n) names[n] = 1; });
      c['عملاء'] = Object.keys(names).length;
    } catch (e3) {}
    try { var a = window.QSec && window.QSec.log(); if (a) c['حركات مسجلة'] = a.length; } catch (e) {}
    /* الشغل من المخزن الموحّد ومن الأربعة القدام — من غير ما نعرف أنواعهم بالاسم */
    try {
      var tot = 0;
      if (window.QTypes && window.QGType) {
        window.QTypes.list().forEach(function (id) { try { tot += ((window.QGType.load(id) || {}).jobs || []).length; } catch (e) {} });
      }
      [['QHadada', 'jobs'], ['QMokawalat', 'projects'], ['QSebaka', 'jobs'], ['QElectric', 'jobs']].forEach(function (p) {
        var m = window[p[0]]; if (!m || !m.load) return;
        try { tot += ((m.load() || {})[p[1]] || []).length; } catch (e) {}
      });
      c['شغلانات'] = tot;
    } catch (e) {}
    return c;
  }

  function build(opts) {
    opts = opts || {};
    var raw = scan(), bytes = 0;
    Object.keys(raw).forEach(function (k) { bytes += k.length + String(raw[k]).length; });
    return readUsers().then(function (users) {
      var base = { app: 'QARAR2', format: 2, at: new Date().toISOString(), counts: counts(), bytes: bytes, storage: raw, users: users };
      /* الصور داخلة افتراضياً ومن غير اختيار — ولو اتشالت، الاختيار بيتسجل */
      var wantImages = opts.images !== false;
      base.images = { supported: true, included: false };
      if (!window.QMedia) return base;
      if (!wantImages) {
        base.images = { supported: true, included: false, skippedByChoice: true, at: new Date().toISOString(), note: 'نسخة من غير صور — الإثبات مش هيرجع' };
        return base;
      }
      return window.QMedia.exportAll().then(function (pack) {
        base.media = pack.items || [];
        base.images = { supported: true, included: true, count: pack.count, bytes: pack.bytes, hashes: pack.hashes };
        base.counts['صور إثبات'] = pack.count;
        /* المقارنة: كام صورة في المخزن وقت الإنشاء وكام واحدة دخلت النسخة */
        return window.QMedia.meta().then(function (list) {
          var total = (list || []).length;
          base.images.storeCount = total;
          if (total > pack.count) base.images.shortfall = total - pack.count;
          return base;
        }).catch(function () { return base; });
      }).catch(function (e) {
        base.images = { included: false, error: String(e && e.message || e) };
        return base;
      });
    });
  }
  /* معاينة قبل الإنشاء: الحجم وعدد الصور (اسم مختلف عن معاينة الشاشة) */
  function previewPack(opts) {
    return build(opts).then(function (b) {
      var txt = JSON.stringify(b);
      return { bytes: txt.length, counts: b.counts, images: b.images };
    });
  }

  /* تجهيز النسخة قبل التنزيل: بنعرف عدد الشغل والصور (والمخزن) قبل ما أي ملف ينزل */
  function prepare() {
    return build().then(function (b) {
      return { built: b, counts: b.counts, images: b.images, summary: backupSummary(b),
        warn: !!(b.images && b.images.shortfall), bytes: JSON.stringify(b).length };
    });
  }
  function downloadPrepared(prep, pass) {
    if (!pass || String(pass).length < 8) return Promise.resolve({ ok: false, msg: 'كلمة سر النسخة لازم 8 حروف على الأقل' });
    var built = prep.built;
    return encryptWith(built, pass).then(function (enc) {
      var txt = JSON.stringify(enc, null, 2);
      var blob = new Blob([txt], { type: 'application/json' });
      var d = new Date(), name = 'qarar-backup-enc-' + d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2) + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2) + '.json';
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      try { localStorage.setItem(LAST, JSON.stringify({ at: built.at, bytes: txt.length, counts: built.counts })); } catch (e) {}
      if (window.QSec) window.QSec.audit('نزّل نسخة احتياطية مشفرة', { module: 'backup', detail: kb(txt.length) + ' · ' + Object.keys(enc.counts || {}).map(function (k) { return k + ': ' + enc.counts[k]; }).join(' · ') });
      return { ok: true, name: name, bytes: txt.length, counts: enc.counts, encrypted: true,
        summary: backupSummary(built), warn: !!(built.images && built.images.shortfall), built: built };
    });
  }
  function download(pass) {
    if (!pass || String(pass).length < 8) return Promise.resolve({ ok: false, msg: 'كلمة سر النسخة لازم 8 حروف على الأقل' });
    return prepare().then(function (prep) { return downloadPrepared(prep, pass); });
  }

  function validate(b) {
    if (!b || typeof b !== 'object') return 'الملف مش نسخة احتياطية';
    if (b.app !== 'QARAR2' || !b.storage) return 'الملف ده مش نسخة من قرار 2';
    if (b.format > 2) return 'النسخة دي من إصدار أحدث — حدّث البرنامج الأول';
    return null;
  }


  /* فحص الاسترجاع قبل التنفيذ: 4 أرقام + حكم (block / warn / ok) */
  function restoreCheck(b) {
    var err = validate(b);
    if (err) return Promise.resolve({ verdict: 'block', reason: err, numbers: null });
    if ((b.format || 1) < 2) {
      return { verdict: 'legacy', numbers: null, legacy: true,
        reason: 'النسخة دي من قبل تحديث الصور — صورها محفوظة جوه سجل الشغل نفسه، مش في مخزن منفصل. تقدر تسترجعها بأمان.' };
    }
    var inBackup = (b.images && b.images.count) || (b.media || []).length;
    var hashes = (b.media || []).map(function (x) { return x.hash; });
    /* الشغلات اللي بتشاور على صور */
    var linked = 0, missing = 0;
    try {
      var raw = b.storage || {};
      Object.keys(raw).forEach(function (k) {
        var v = raw[k]; if (typeof v !== 'string') return;
        var m = v.match(/"refs":\s*\[[^\]]*\]/g);
        if (!m) return;
        m.forEach(function (chunk) {
          var ids = (chunk.match(/IMG-[a-z0-9]+/g) || []);
          ids.forEach(function (id) {
            linked++;
            if (!(b.media || []).some(function (x) { return x.id === id; })) missing++;
          });
        });
      });
    } catch (e) {}
    if (b.images && b.images.hashes && b.images.hashes.length !== hashes.length) missing += 1;
    return window.QMedia.all('meta').then(function (deviceMeta) {
      var inBackupIds = (b.media || []).map(function (x) { return x.id; });
      var extra = deviceMeta.filter(function (m) { return inBackupIds.indexOf(m.id) < 0; }).length;
      var numbers = { inBackup: inBackup, linked: linked, missingOrBadHash: missing, deviceWillGo: extra };
      var verdict = (missing > 0) ? 'block' : ((extra > 0 || (b.images && b.images.skippedByChoice)) ? 'warn' : 'ok');
      return { verdict: verdict, numbers: numbers,
        reason: missing > 0 ? 'النسخة ناقصة صور (' + missing + ' مرجع/بصمة) — استرجاعها هيسيب شغلات بإثبات ناقص' :
          (extra > 0 ? 'فيه ' + extra + ' صورة في الجهاز مش في النسخة — هتتشال من الشغلات وهتفضل في نسخة الرجوع' : 'النسخة سليمة') };
    });
  }
  /* نص رسالة فشل الاسترجاع — الطمأنة أولاً، وبعدها ترتيب الحلول */
  function restoreFailureText(chk, fileInfo) {
    var n = (chk && chk.numbers) || {};
    return 'بياناتك الحالية سليمة ومفيش حاجة اتغيرت — متعملش أي حاجة تمسحها (متمسحش بيانات التطبيق ولا تعيد التثبيت ولا تجرب نسخة أقدم فوق الحالية).\n\n' +
      (n.missingOrBadHash ? 'النسخة دي ناقصة ' + n.missingOrBadHash + ' صورة/بصمة.\n\n' : '') +
      'جرّب بالترتيب:\n' +
      '1) اعمل نسخة جديدة من الجهاز اللي عليه الشغل — لو الجهاز الأصلي لسه شغال، النسخة الجديدة بتشيل الصور، وبعدين استرجعها. ده بيحل أغلب الحالات.\n' +
      '2) اتأكد إن الملف وصل كامل' + (fileInfo ? ' — الملف اللي عندك حجمه ' + (fileInfo.sizeText || (fileInfo.bytes + ' بايت')) + ' وتاريخه ' + fileInfo.date : '') + '.\n' +
      '3) جرّب نسخة تانية (أحدث أو أقدم) — بتتفحص قبل أي تنفيذ.';
  }
  function backupSummary(b) {
    var jobs = 0;
    ['شغلانات', 'طلبات', 'طلبات صيانة'].forEach(function (k) { jobs += (b.counts && b.counts[k]) || 0; });
    var imgs = (b.images && b.images.count) || 0;
    var line = 'النسخة دي فيها ' + jobs + ' شغلة و' + imgs + ' صورة وحجمها ' + Math.round(JSON.stringify(b).length / 1048576 * 10) / 10 + ' ميجا';
    var short = (b.images && b.images.shortfall) || 0;
    if (short) {
      return 'تحذير: ' + line + ' — والمخزن فيه ' + fmt((b.images && b.images.storeCount) || 0) +
        ' صورة إثبات، يعني ' + fmt(short) + ' صورة مش داخلة النسخة. متعتمدش عليها كنسخة كاملة.';
    }
    return line;
  }
  /* نسخة رجوع في IndexedDB بالصور قبل أي استرجاع */
  function snapshotRollback() {
    return build({ images: true }).then(function (b) {
      var name = 'rollback-' + new Date().toISOString().replace(/[:.]/g, '-');
      return window.QMedia.putRollback(name, b).then(function () { return { ok: true, name: name, images: (b.images && b.images.count) || 0 }; });
    });
  }

  var PRE = 'backup.pre';
  function snapshotCurrent() {
    return build().then(function (b) { try { localStorage.setItem('qarar2.kv.' + PRE, JSON.stringify(b)); } catch (e) {} return b; });
  }
  function preState() { try { return JSON.parse(localStorage.getItem('qarar2.kv.' + PRE) || 'null'); } catch (e) { return null; } }
  function restorePre() {
    var b = preState();
    if (!b) return Promise.resolve({ ok: false, msg: 'مفيش حالة محفوظة قبل الاسترجاع' });
    return restore(b).then(function (r) {
      if (r.ok && window.QSec) window.QSec.audit('رجّع الحالة اللي قبل آخر استرجاع', { module: 'backup', detail: 'نسخة بتاريخ ' + (b.at || '') });
      return r;
    });
  }
  /* استرجاع محصّن: فحص ← تجاوز مالك بسبب مسجل فقط ← تعليم «إثبات ناقص» */
  function restoreGuarded(b, opts) {
    opts = opts || {};
    return Promise.resolve(restoreCheck(b)).then(function (chk) {
      var nums = chk.numbers || {};
      var line = 'صور في النسخة: ' + (nums.inBackup || 0) + ' · مربوطة بشغلات: ' + (nums.linked || 0) +
        ' · ناقصة/بصمة غلط: ' + (nums.missingOrBadHash || 0) + ' · في الجهاز هتتشال: ' + (nums.deviceWillGo || 0);
      if (chk.verdict === 'block' && !opts.force) {
        return { ok: false, verdict: 'block', numbers: nums, reason: chk.reason, preview: line };
      }
      if (chk.verdict === 'block' && opts.force) {
        if (!String(opts.reason || '').trim()) return { ok: false, verdict: 'block', numbers: nums, reason: 'التجاوز محتاج سبب مكتوب', preview: line };
        if (window.QSec && window.QSec.ask) {
          /* تأكيد المالك بـPIN قبل التجاوز */
        }
        if (window.QSec) window.QSec.audit('تجاوز استرجاع نسخة ناقصة — السبب: ' + opts.reason, { module: 'backup', detail: line });
      }
      /* نسخة رجوع في IndexedDB بالصور قبل أي كتابة + حالة «قبل الاسترجاع» اللي زرار الطوارئ بيقراها
         (كانت بتتاخد في IndexedDB بس، والمفتاح backup.pre عمره ما اتكتب، فزرار الرجوع مكانش بيلاقي حاجة) */
      var preSnap = null;
      return Promise.resolve(snapshotCurrent()).then(function (b0) { preSnap = b0; }).catch(function () {}).then(function () { return snapshotRollback(); }).then(function (rb) {
        return restore(b).then(function (r) {
          /* الاسترجاع بيشيل أي مفتاح مش في النسخة، فمفتاح «قبل الاسترجاع» لازم يتكتب بعده */
          if (preSnap) { try { localStorage.setItem('qarar2.kv.backup.pre', JSON.stringify(preSnap)); } catch (eP) {} }
          if (!r.ok) return r;
          /* الشغلات اللي صورها ناقصة تتعلّم «إثبات ناقص» */
          var flagged = 0;
          var mods = { electric: 'QElectric', hadada: 'QHadada', sebaka: 'QSebaka', mokawalat: 'QMokawalat' };
          Object.keys(mods).forEach(function (t) {
            var m = window[mods[t]]; if (!m || !m.load) return;
            var d = m.load(), list = (t === 'mokawalat') ? (d.projects || []) : (d.jobs || []), ch = false;
            list.forEach(function (j) {
              var refs = (j.proof && (j.proof.refs || [])) || [];
              var ids = [].concat(j.proof && j.proof.before || [], j.proof && j.proof.after || []);
              if (!ids.length) return;
              var missing = ids.filter(function (id) { return typeof id === 'string' && id.indexOf('IMG-') === 0 && !(b.media || []).some(function (x) { return x.id === id; }); });
              if (missing.length) { j.proofIncomplete = true; j.proofMissing = missing.length; ch = true; flagged++; }
            });
            if (ch) m.save(d);
          });
          r.verdict = chk.verdict; r.numbers = nums; r.preview = line; r.rollback = rb.name; r.flagged = flagged;
          return r;
        });
      });
    });
  }

  function restore(b) {
    var err = validate(b);
    if (err) return Promise.resolve({ ok: false, msg: err });
    var keys = Object.keys(b.storage || {});
    /* الاستعادة بتستبدل بيانات الحساب الحالي: أي مفتاح مش في النسخة بيتشال،
       عشان مايفضلش سجل جديد جنب نسخة قديمة (دمج صامت) */
    try {
      var drop = [];
      for (var i0 = 0; i0 < localStorage.length; i0++) {
        var k0 = localStorage.key(i0);
        if (!k0 || k0.indexOf('qarar2') !== 0 || skipKey(k0)) continue;
        if (keys.indexOf(k0) < 0) drop.push(k0);
      }
      drop.forEach(function (k0) { try { localStorage.removeItem(k0); } catch (e) {} });
    } catch (e) {}
    /* الكتابة واحدة واحدة مع تحقق: أول خطأ بيوقف الاسترجاع وبيتبلّغ بالظبط */
    var written = [], failed = [];
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i], why = null;
      /* مفاتيح الجهاز والحساب (qarar2.acct.* وqarar2.sync.*) مابتترجعش:
         كانت نسخة من جهاز تاني بتنقل حالة حساب قديم على الجهاز ده */
      if (skipKey(k)) continue;
      try {
        localStorage.setItem(k, b.storage[k]);
        if (localStorage.getItem(k) !== b.storage[k]) why = 'اتكتبت بس اترجعت مختلفة';
      } catch (e) {
        why = (/quota|exceed/i.test(String(e && e.name) + String(e && e.message)))
          ? 'المساحة المتاحة في المتصفح خلصت' : 'المتصفح رفض الكتابة: ' + (e && e.message || e);
      }
      if (why) { failed.push({ key: k, error: why }); break; }
      written.push(k);
    }
    if (failed.length) {
      return Promise.resolve({
        ok: false, partial: true, written: written.length, total: keys.length, failed: failed,
        msg: 'الاسترجاع وقف عند «' + window.QWrite.label(failed[0].key) + '»: ' + failed[0].error +
          ' — اترجع ' + written.length + ' من ' + keys.length + ' قسم. البيانات الحالية اتغيرت جزئيًا، فارجع للحالة اللي قبل الاسترجاع لو محتاج.'
      });
    }
    /* المستند الراجع بيتنسب للحساب الحالي: النسخة ممكن تكون من حساب تاني (استرجاع يدوي بطلب المالك)،
       ولازم الشاشات تفتح على البيانات الراجعة مش تعتبرها بتاعة حساب غريب */
    try {
      var me = meEmail();
      var dk = 'qarar2.data.v1';
      var doc = JSON.parse(localStorage.getItem(dk) || 'null');
      if (doc && me) {
        doc.owner = me;
        localStorage.setItem(dk, JSON.stringify(doc));
        /* نسخة الأمان بتاعة الحساب الحالي بس */
        for (var i1 = localStorage.length - 1; i1 >= 0; i1--) {
          var k1 = localStorage.key(i1);
          if (k1 && k1.indexOf('qarar2.data.v1.acct.') === 0 && k1 !== 'qarar2.data.v1.acct.' + me) localStorage.removeItem(k1);
        }
        localStorage.setItem('qarar2.data.v1.acct.' + me, JSON.stringify(doc));
      }
    } catch (e0) {}
    return writeUsers(b.users || []).then(function () {
      try { localStorage.setItem(LAST, JSON.stringify({ at: b.at, bytes: JSON.stringify(b).length, counts: b.counts, restored: true })); } catch (e) {}
      var mediaStep = (window.QMedia && b.media && b.media.length)
        ? window.QMedia.importAll({ items: b.media }) : Promise.resolve({ ok: true, count: 0 });
      return mediaStep.then(function (mr) {
        var want = (b.images && b.images.hashes) ? b.images.hashes.length : 0;
        var got = (b.media || []).map(function (x) { return x.hash; });
        var match = want === got.length && got.every(function (h, i) { return h === b.images.hashes[i]; });
        return { ok: true, keys: keys.length, users: (b.users || []).length, images: { restored: mr.count, inBackup: want, hashesMatch: match } };
      });
    });
  }

  function lastInfo() {
    try { return JSON.parse(localStorage.getItem(LAST) || 'null'); } catch (e) { return null; }
  }

  function lastAgo(last) {
    if (!last || !last.at) return 'مفيش';
    var d = Math.floor((Date.now() - new Date(last.at).getTime()) / 86400000);
    if (d <= 0) return 'النهارده';
    if (d === 1) return 'امبارح';
    return 'من ' + fmt(d) + ' يوم';
  }
  function view() {
    var c = counts(), last = lastInfo();
    var sum = null;
    try { sum = JSON.parse(localStorage.getItem('qarar2.kv.backup.summary') || 'null'); } catch (e) {}
    var wf = (window.QWrite && window.QWrite.failures()) || [];
    var rows = Object.keys(c).map(function (k) {
      return '<tr><td>' + esc(k) + '</td><td class="num">' + fmt(c[k]) + '</td></tr>';
    }).join('');
    return '<div class="page-head"><div><h1>النسخة الاحتياطية</h1>' +
      '<div class="desc">نسخة واحدة فيها كل حاجة: الخزنة، دفتر الموردين، المخزون، الطلبات، الصلاحيات، سجل التعديلات، وحساب الجهاز. تنزيل ملف واحد واسترجاعه في أي متصفح.</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center"><span class="chip teal">مشفّرة بتشفير قوي</span><span class="chip ' + (last ? 'teal' : 'red') + '">' +
      (last ? 'آخر نسخة: ' + esc(arDT(last.at)) : 'لسه مفيش نسخة') + '</span></div></div>' +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('أقسام البيانات', fmt(Object.keys(scan()).length), 'كل اللي بيتنقل معاك في ملف واحد', 'green') +
      kpi('آخر نسخة', lastAgo(last), last ? arDT(last.at) : 'اعمل نسخة النهارده', last ? 'blue' : 'red') +
      kpi('حجم البيانات', kb(Object.keys(scan()).reduce(function (a, k) { return a + k.length + String(scan()[k]).length; }, 0)), 'كل التخزين المحلي', 'blue') +
      kpi('أصناف', fmt(c['أصناف'] || 0), 'في المخزون', 'gold') +
      kpi('حركات مسجلة', fmt(c['حركات مسجلة'] || 0), 'في سجل التعديلات', 'blue') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.15fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>نزّل نسخة كاملة</h2><div class="spacer"></div><span class="chip">ملف JSON واحد</span></div>' +
      '<div style="padding:14px;display:grid;gap:12px">' +
      '<div class="qm-note">الملف مشفّر على جهازك بكلمة سر بتكتبها. من غير الكلمة دي الملف مايتفتحش — ولا إحنا نقدر نفتحه.</div>' +
      '<button class="btn primary" id="bkNow" style="height:44px">نزّل نسخة مشفرة</button>' +
      '<div id="bkMsg" class="qdate-hint"></div>' +
      (sum && sum.text ? '<div class="qm-note" id="bkSum">آخر نسخة عملتها: ' + esc(sum.text) + '</div>' : '<div class="qm-note" id="bkSum" style="display:none"></div>') +
      '<div class="qm-note">نسخة الأمس مش نسخة النهارده: أي شغل بعد آخر نسخة مش موجود فيها. خد نسخة قبل أي ترحيل أو تحديث.</div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>اللي جوه البيانات</h2></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:60%">القسم</th><th style="width:40%">العدد</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="2" style="padding:14px;color:var(--text-2)">مفيش بيانات.</td></tr>') + '</tbody></table></div></div></div>' +
      (function () {
        var pre = preState();
        if (!pre) return '';
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>رجوع سريع</h2>' +
          '<div class="spacer"></div><span class="chip teal">حالة محفوظة قبل آخر استرجاع</span></div>' +
          '<div style="padding:14px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
          '<div style="flex:1;min-width:240px;font-size:0.78125rem;color:var(--text-2);line-height:1.9">' +
          'قبل آخر استرجاع، التطبيق حفظ الحالة اللي كانت على الجهاز (بتاريخ ' + esc(arDT(pre.at || '')) + '). ' +
          'لو الاسترجاع طلع مش اللي انت عايزه، تقدر ترجع للحالة دي بضغطة.</div>' +
          '<button class="btn" id="bkPre">رجوع للحالة اللي قبل الاسترجاع</button></div></div>';
      })() +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>المساحة وتحقق الكتابة</h2><div class="spacer"></div><span class="chip" id="bkSpaceChip">بنقيس…</span></div>' +
      '<div id="bkSpace" style="padding:14px;font-size:0.78125rem;color:var(--text-2)">بنقيس المساحة المستخدمة…</div>' +
      '<div style="padding:0 14px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
      '<button class="btn ghost" id="bkWriteTest">افحص الكتابة دلوقتي</button><div id="bkWriteMsg" class="qdate-hint"></div></div>' +
      (wf.length ? '<div style="padding:0 14px 14px"><div class="qm-note bad">فيه ' + fmt(wf.length) + ' كتابة فشلت آخرها: ' + esc(wf[0].key) + ' — ' + esc(wf[0].error) + '</div></div>' : '') +
      '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>استرجاع من ملف</h2><div class="spacer"></div><span class="chip">بمعاينة قبل الكتابة</span></div>' +
      '<div style="padding:14px;display:grid;gap:10px">' +
      '<div class="qm-note bad"><b>الاستعادة بتستبدل بيانات الحساب الحالي بالكامل — مش بتدمج.</b> أي صنف أو فاتورة أو عميل اتضاف بعد تاريخ النسخة هيتشال، وبياخد نسخة من الحالة الحالية الأول عشان تقدر ترجع.</div>' +
      '<div class="qm-note warn">الاسترجاع للمالك بس + PIN، وبيتسجل في سجل التعديلات، وبياخد نسخة من الحالة الحالية قبل ما يستبدلها.</div>' +
      (preState() ? '<button class="btn ghost" id="bkPre">رجّع الحالة اللي قبل آخر استرجاع</button>' : '') +
      '<input type="file" id="bkFile" accept="application/json,.json" class="input" style="height:auto;padding:9px">' +
      '<div id="bkPreview"></div></div></div>';
  }

  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v));
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }

  function askPass(note, onOk) {
    window.QUI.modal({
      title: 'كلمة سر النسخة',
      sub: 'الملف بيتشفر على جهازك بتشفير قوي 256. من غير الكلمة دي الملف مايتفتحش — ولا إحنا نقدر نفتحه.',
      okText: 'أنشئ النسخة',
      body: (note || '') + '<label><div class="fl">كلمة السر (8 حروف على الأقل)</div><input class="input" id="bkPass" type="password" autocomplete="new-password" style="letter-spacing:2px"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">أكّدها</div><input class="input" id="bkPass2" type="password" autocomplete="new-password" style="letter-spacing:2px"></label>' +
        '<div class="qm-note" style="margin-top:10px">لو نسيت الكلمة دي، النسخة تبقى ملف مقفول ومفيش استرجاع ليها. اكتبها في مكان أمين.</div>',
      onOk: function (h, api) {
        var a = h.querySelector('#bkPass').value, b = h.querySelector('#bkPass2').value;
        if (String(a).length < 8) { api.msg('كلمة السر لازم 8 حروف على الأقل', true); return false; }
        if (a !== b) { api.msg('الكلمتين مش زي بعض', true); return false; }
        api.close(); onOk(a); return false;
      }
    });
  }
  function renderSpace() {
    var box = $('bkSpace'), chip = $('bkSpaceChip');
    if (!box) return;
    if (!window.QWrite) { box.textContent = 'طبقة قياس المساحة مش محمّلة.'; return; }
    window.QWrite.space().then(function (sp) {
      var top = sp.byKey.slice(0, 5).map(function (x) {
        return '<tr><td>' + esc(x.label) + '</td><td class="num">' + sizeText(x.bytes) + '</td></tr>';
      }).join('');
      var origin = sp.origin.quota
        ? 'المتصفح بيقول: مستخدم ' + sizeText(sp.origin.used) + ' من ' + sizeText(sp.origin.quota) + ' (' + fmt(sp.origin.pct) + '٪) — شامل صور الإثبات.'
        : 'المتصفح مش بيعلن حد التخزين، فالمقاس هنا هو اللي بنستخدمه فعلاً.';
      box.innerHTML = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:10px">' +
        '<div><div class="fl">المحفوظ على الجهاز</div><b class="num">' + sizeText(sp.totalBytes) + '</b></div>' +
        '<div><div class="fl">عدد الأقسام</div><b class="num">' + fmt(sp.keys) + '</b></div>' +
        '<div><div class="fl">صور الإثبات</div><b class="num">' + fmt(sp.images.count) + ' · ' + sizeText(sp.images.bytes) + '</b></div></div>' +
        '<div class="qm-note">' + esc(origin) + '</div>' +
        '<table class="q-numrtl" style="margin-top:8px"><thead><tr><th>أكبر الأقسام</th><th>الحجم</th></tr></thead><tbody>' +
        (top || '<tr><td colspan="2" style="padding:12px">مفيش بيانات محفوظة.</td></tr>') + '</tbody></table>';
      if (chip) { chip.textContent = sizeText(sp.totalBytes) + ' · ' + fmt(sp.keys) + ' قسم'; chip.className = 'chip teal'; }
    }).catch(function () { box.textContent = 'مقدرناش نقيس المساحة دلوقتي.'; });
  }

  /* الاسترجاع المحصّن: فحص ← حكم ← (تجاوز مالك بسبب فقط) ← نسخة رجوع ← كتابة */
  function proceedRestore(b, chk, opts) {
    var box = $('bkPreview');
    var run = function () {
      box.insertAdjacentHTML('beforeend', '<div class="qm-note">بناخد نسخة كاملة (بالصور) من الحالة الحالية قبل أي كتابة…</div>');
      window.QBackup.restoreGuarded(b, opts).then(function (r) {
        if (!r.ok) {
          box.insertAdjacentHTML('beforeend', '<div class="qm-note bad" style="white-space:pre-line">' + esc(r.reason || r.msg || 'الاسترجاع اترفض') + '</div>');
          return;
        }
        if (window.QSec) window.QSec.audit((opts && opts.force) ? 'استرجاع بتجاوز مالك — السبب: ' + opts.reason : 'استرجاع نسخة احتياطية',
          { module: 'backup', detail: 'نسخة بتاريخ ' + (b.at || '') + ' · ' + fmt(r.keys) + ' قسم' + (r.flagged ? ' · ' + fmt(r.flagged) + ' شغلة بإثبات ناقص' : '') });
        box.insertAdjacentHTML('beforeend', '<div class="qm-note ok">تم الاسترجاع (' + fmt(r.keys) + ' قسم · ' + fmt((r.images && r.images.restored) || 0) + ' صورة) — والحالة اللي قبله محفوظة في نسخة رجوع' + (r.rollback ? ' (' + esc(r.rollback) + ')' : '') + '. بنعيد التحميل…</div>');
        setTimeout(function () { location.reload(); }, 1500);
      });
    };
    if (window.QSec && window.QSec.hasPin()) window.QSec.ask('استرجاع نسخة بيستبدل البيانات الحالية', 'settings').then(function (ok) {
      if (ok) run(); else box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">اتلغى — مفيش PIN صحيح.</div>');
    });
    else run();
  }

  function bind() {
    var pre = $('bkPre');
    if (pre) pre.onclick = function () {
      if (!confirm('هرجّع الحالة اللي كانت على الجهاز قبل آخر استرجاع. اللي اتعمل بعد كده هيتشال. تكمل؟')) return;
      pre.disabled = true; pre.textContent = 'برجّع…';
      window.QBackup.restorePre().then(function (r) {
        if (!r || !r.ok) { pre.disabled = false; pre.textContent = 'رجوع للحالة اللي قبل الاسترجاع'; alert((r && r.msg) || 'الرجوع مامشيش'); return; }
        try { if (window.QUI && window.QUI.toast) window.QUI.toast('رجعت الحالة اللي قبل الاسترجاع'); } catch (e) {}
        setTimeout(function () { location.reload(); }, 600);
      });
    };
    var b = $('bkNow');
    if (b) b.onclick = function () {
      if (window.QSec && !window.QSec.can('export')) { alert('التصدير محتاج صلاحية «تصدير وطباعة» — كلّم المالك.'); return; }
      var msg0 = $('bkMsg');
      msg0.textContent = 'بنجهّز النسخة ونقارن الصور بالمخزن…'; msg0.className = 'qdate-hint';
      prepare().then(function (prep) {
        msg0.textContent = '';
        var note = '<div class="qm-note' + (prep.warn ? ' bad' : '') + '">' + esc(prep.summary) + '</div>' +
          (prep.warn ? '<div class="qm-note bad">الصور اللي مش داخلة مش هترجع لو استرجعت النسخة دي — اعمل النسخة من الجهاز اللي عليه الشغل.</div>' : '');
        askPass(note, function (pass) {
          var msg = $('bkMsg');
          msg.textContent = 'بنشفّر ونجهّز النسخة…'; msg.className = 'qdate-hint';
          downloadPrepared(prep, pass).then(function (r) {
            if (!r.ok) { msg.textContent = r.msg; msg.className = 'qdate-hint bad'; return; }
            msg.textContent = 'اتنزلت مشفرة: ' + r.name + ' · ' + sizeText(r.bytes);
            msg.className = 'qdate-hint ' + (r.warn ? 'bad' : 'ok');
            if (r.summary) {
              try { localStorage.setItem('qarar2.kv.backup.summary', JSON.stringify({ at: (r.built && r.built.at) || new Date().toISOString(), text: r.summary, warn: !!r.warn })); } catch (e) {}
              var sbox = $('bkSum');
              if (sbox) { sbox.textContent = r.summary; sbox.className = 'qm-note ' + (r.warn ? 'bad' : 'ok'); sbox.style.display = ''; }
              else msg.textContent += ' — ' + r.summary;
            }
          }).catch(function () { msg.textContent = 'حصلت مشكلة في تشفير النسخة'; msg.className = 'qdate-hint bad'; });
        });
      }).catch(function (e) {
        msg0.textContent = 'مقدرناش نجهّز النسخة: ' + String(e && e.message || e); msg0.className = 'qdate-hint bad';
      });
    };
    var wt = $('bkWriteTest');
    if (wt) wt.onclick = function () {
      var m = $('bkWriteMsg');
      if (!window.QWrite) { m.textContent = 'طبقة تحقق الكتابة مش محمّلة'; m.className = 'qdate-hint bad'; return; }
      var r = window.QWrite.selfTest();
      m.textContent = r.ok
        ? 'الكتابة متحققة: كتبنا ' + sizeText(r.bytes) + ' وقريناه مطابق في ' + fmt(Math.round(r.ms * 10) / 10) + ' م.ث'
        : 'الكتابة فشلت: ' + (r.error || 'سبب غير معروف');
      m.className = 'qdate-hint ' + (r.ok ? 'ok' : 'bad');
    };
    renderSpace();
    var pre = $('bkPre');
    if (pre) pre.onclick = function () {
      restorePre().then(function (r) { if (!r.ok) { alert(r.msg); return; } location.reload(); });
    };
    var f = $('bkFile');
    if (f) f.onchange = function () {
      var file = this.files && this.files[0];
      if (!file) return;
      var rd = new FileReader();
      rd.onload = function () {
        var raw;
        try { raw = JSON.parse(rd.result); } catch (e) { $('bkPreview').innerHTML = '<div class="qm-note bad">الملف مش JSON سليم.</div>'; return; }
        if (raw.enc === 'AES-GCM') return openEncrypted(raw);
        $('bkPreview').innerHTML = '<div class="qm-note bad">الملف ده مش مشفّر — النسخ غير المشفرة مش بنقبلها. اعمل نسخة جديدة من الزر فوق.</div>';
      };
      rd.readAsText(file);
    };
  }

  function openEncrypted(fileObj) {
    window.QUI.modal({
      title: 'كلمة سر النسخة',
      sub: 'اكتب كلمة السر اللي اتعملت بيها النسخة دي عشان نفك التشفير ونعرض المحتوى.',
      okText: 'افتح النسخة',
      body: '<input class="input" id="bkOpen" type="password" autocomplete="current-password" style="letter-spacing:2px">' +
        '<div class="qdate-hint" id="bkOpenMsg" style="margin-top:8px">الملف مش هيتفتح من غير الكلمة الصح.</div>',
      onOk: function (h, api) {
        var pass = h.querySelector('#bkOpen').value;
        decryptWith(fileObj, pass).then(function (obj) { api.close(); preview(obj); })
          .catch(function () { api.msg('كلمة السر غلط أو الملف اتعدل', true); });
        return false;
      }
    });
  }

  function preview(b) {
    var cs = b.counts || {};
    $('bkPreview').innerHTML = '<div class="qm-note">نسخة بتاريخ <b>' + esc(arDT(b.at)) + '</b><br>' +
      Object.keys(cs).map(function (k) { return esc(k) + ': ' + fmt(cs[k]); }).join(' · ') +
      '<br>مفاتيح: ' + fmt(Object.keys(b.storage || {}).length) + ' · حسابات: ' + fmt((b.users || []).length) + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn primary" id="bkGo">استرجع النسخة دي</button>' +
      '<button class="btn ghost" id="bkCancel">إلغاء</button></div>';
    var go = $('bkGo'), cx = $('bkCancel');
    if (cx) cx.onclick = function () { $('bkPreview').innerHTML = ''; var f = $('bkFile'); if (f) f.value = ''; };
    if (go) go.onclick = function () {
      var box = $('bkPreview');
      if (window.QSec && !window.QSec.can('settings')) { box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">الاسترجاع للمالك بس — دورك الحالي مش مسموح.</div>'); return; }
      var info = { sizeText: sizeText(JSON.stringify(b).length), date: arDT(b.at) };
      box.insertAdjacentHTML('beforeend', '<div class="qm-note">بنفحص النسخة قبل أي كتابة…</div>');
      Promise.resolve(restoreCheck(b)).then(function (chk) {
        var n = chk.numbers || {};
        var nums = chk.numbers ? '<div class="qm-note">صور في النسخة: ' + fmt(n.inBackup) + ' · مربوطة بشغلات: ' + fmt(n.linked) +
          ' · ناقصة أو بصمة غلط: ' + fmt(n.missingOrBadHash) + ' · في الجهاز هتتشال: ' + fmt(n.deviceWillGo) + '</div>' : '';
        if (chk.verdict === 'block') {
          box.insertAdjacentHTML('beforeend', nums +
            '<div class="qm-note bad" style="white-space:pre-line">' + esc(restoreFailureText(chk, info)) + '</div>' +
            '<div style="margin-top:10px;display:grid;gap:8px"><label><div class="fl">تجاوز المالك (بسبب مكتوب) — هيسيب شغلات بإثبات ناقص</div>' +
            '<input class="input" id="bkReason" placeholder="ليه بتسترجع نسخة ناقصة؟"></label>' +
            '<button class="btn ghost" id="bkForce">استرجع رغم النقص</button></div>');
          var fr = $('bkForce');
          if (fr) fr.onclick = function () {
            var why = ($('bkReason').value || '').trim();
            if (!why) { box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">التجاوز محتاج سبب مكتوب.</div>'); return; }
            proceedRestore(b, chk, { force: true, reason: why });
          };
          return;
        }
        if (chk.verdict === 'legacy') box.insertAdjacentHTML('beforeend', '<div class="qm-note">' + esc(chk.reason) + '</div>');
        else if (chk.verdict === 'warn') box.insertAdjacentHTML('beforeend', nums + '<div class="qm-note warn">' + esc(chk.reason) + '</div>');
        else box.insertAdjacentHTML('beforeend', nums + '<div class="qm-note ok">' + esc(chk.reason || 'النسخة سليمة') + '</div>');
        proceedRestore(b, chk, {});
      }).catch(function (e) {
        box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">الفحص نفسه فشل (' + esc(String(e && e.message || e)) + ') — مفيش حاجة اتغيرت. متجربش تسترجع قبل ما الفحص يشتغل.</div>');
      });
    };
  }

  window.QBackup = { render: view, bind: bind, build: build, previewPack: previewPack, restoreGuarded: restoreGuarded, restoreCheck: restoreCheck, snapshotRollback: snapshotRollback, restoreFailureText: restoreFailureText, backupSummary: backupSummary, download: download, restore: restore, validate: validate, last: lastInfo, counts: counts, encryptWith: encryptWith, decryptWith: decryptWith, snapshotCurrent: snapshotCurrent, preState: preState, restorePre: restorePre, prepare: prepare, downloadPrepared: downloadPrepared, _preview: preview, _space: renderSpace };
})();
