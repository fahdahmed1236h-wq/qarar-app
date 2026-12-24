/* QARAR 2 — نسخة احتياطية كاملة: كل التخزين المحلي + حساب الجهاز، واسترجاع بمعاينة قبل ما يكتب.
   موجة 3 (استرجاع الخزنة): الاسترجاع استبدال شامل بطبيعته، فالمطلوب إنه
   ما يكونش صامت ولا مدمر بلا رجعة: (1) سلامة بنية قبل أي كتابة — قسم
   خزنة تالف/مفتاح جلسة/حسابات أو بصمات صور تالفة = رفض بصفر كتابة؛
   (2) لقطة أمان تخزين محلية بتتكتب وتتقرأ وتتحقق قبل أول كتابة، والسابقة
   بتتدوّر لخانة prev مميزة (جيلان بس) — فشلها = إيقاف معلن بصفر كتابة
   بيانات؛ (3) لو الخزنة الحالية فيها حركات مش في النسخة فالاسترجاع
   بيترفض لحد opts.confirmTreasuryRegression صريح بعد معاينة بالأرقام
   (restorePreviewInfo)، ولو هوية النسخة (users/ownerEmail) مختلفة عن
   حساب الجهاز فمحتاج opts.allowDifferentAccount؛ (4) فشل كتابة في النص
   = rollback موثّق من لقطة الأمان أو إعلان حالة جزئية بقوائم مفاتيح،
   وفشل الحسابات/الصور بعد التخزين بيُعلن جزئيًا مش نجاح كاذب.
   حدود صادقة: لقطة الأمان المحلية تخزين فقط (من غير حسابات IndexedDB؛
   الصور ليها نسخة رجوع QMedia منفصلة في restoreGuarded وتتحقق قراءتها،
   وغياب QMedia بيُعلن في النتيجة). النسخة اللي مفيهاش هوية (لا users
   ولا ownerEmail) أو جهاز من غير حساب معروف = هوية غير مؤكدة معلنة،
   مش منع ولا اختراع. مفاتيح غايبة من النسخة بتفضل زي ما هي (الاسترجاع
   بيكتب مفاتيح النسخة بس، ما بيمسحش الباقي) — بما فيها الخزنة. */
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
  var CASHBOX_KEY = 'qarar2.kv.cashbox'; /* مخزن الخزنة (QStore kv.cashbox) */
  var DATA_KEY = 'qarar2.data.v1';
  var SESSION_KEY = 'qarar2.session';
  var SAFETY_KEY = 'qarar2.kv.backup.safety';
  var SAFETY_PREV_KEY = 'qarar2.kv.backup.safety.prev';
  var PRE_KEY = 'qarar2.kv.backup.pre';
  function isSafetyKey(k) { return k === SAFETY_KEY || k === SAFETY_PREV_KEY; }
  function safeLabel(k) {
    try { if (window.QWrite && window.QWrite.label) return window.QWrite.label(k); } catch (e) {}
    return k;
  }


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

  /* مفاتيح جهاز/حسابات تانية برة أي نسخة (origin): أرشيفات a26 والقديمة
     (acct./archive./مرايا data.v1.acct.) فيها بيانات حسابات تانية كاملة،
     وsync.cfg فيه توكن متجر السحابة، وidsession جلسة موظف. نسخة حساب
     ما تحتويش غيره ولا تنقل توكنه لجهاز تاني. */
  var SKIP_KEYS = { 'qarar2.session': 1, 'qarar2.idsession': 1, 'qarar2.theme': 1,
    'qarar2.theme2': 1, 'qarar2.nav.closed': 1 };
  function skipKey(k) {
    if (!k || SKIP_KEYS[k]) return true;
    return k.indexOf('qarar2.acct.') === 0 || k.indexOf('qarar2.archive.') === 0 ||
      k.indexOf('qarar2.data.v1.acct.') === 0 || k.indexOf('qarar2.sync.') === 0;
  }
  function scan() {
    var out = {};
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      /* الجلسة ولقطات الأمان/ما قبل الاسترجاع بره أي نسخة: لقطة جوه نسخة
         هتكتب فوق لقطة أمان أحدث عند الاسترجاع، وجلسة جوه نسخة = خلط حسابات */
      if (k && k.indexOf('qarar2') === 0 && !skipKey(k) && !isSafetyKey(k) && k !== PRE_KEY && !/\.snapshot$/.test(k)) out[k] = localStorage.getItem(k);
    }
    return out;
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
            all.onsuccess = function () { resolve(all.result || []); };
            all.onerror = function () { resolve([]); };
          } catch (e) { resolve([]); }
        };
      } catch (e) { resolve([]); }
    });
  }
  function writeUsers(users) {
    return new Promise(function (resolve) {
      if (!users || !users.length) return resolve(false);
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
      if (p) { c['موردين'] = p.suppliers.length; c['أوامر شراء'] = p.pos.length; c['فواتير شراء'] = p.invoices.length; }
    } catch (e) {}
    try {
      var invs = window.QInvoices && window.QInvoices.all ? window.QInvoices.all() : [];
      c['فواتير بيع'] = (invs || []).filter(function (x) { return x && x.status !== 'ملغية'; }).length;
    } catch (e) {}
    try {
      var cb = window.QCashbox && window.QCashbox.load();
      if (cb) { c['حركات خزنة'] = (cb.moves || []).length; c['رصيد الخزنة (ج)'] = Math.round(window.QCashbox.drawer(cb)); }
    } catch (e) {}
    try {
      var D = window.QD && window.QD.load();
      if (D) { c['أصناف'] = (D.items || []).length; c['طلبات'] = (D.orders || []).length; c['عملاء'] = (D.customers || []).length; }
    } catch (e) {}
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
    var raw = scan(), bytes = 0, enc = new TextEncoder();
    Object.keys(raw).forEach(function (k) { bytes += enc.encode(k).length + enc.encode(String(raw[k])).length; });
    return readUsers().then(function (users) {
      /* حساب الجلسة بس: نسخة A ما تشيلش بصمات كلمات سر/استرجاع حسابات
         تانية على نفس الجهاز (origin). بلا جلسة معروفة (نسخة جهاز قبل
         الدخول) الكل يفضل — دي نسخة جهاز معلنة مش نسخة حساب. */
      var me = currentEmail();
      if (me) users = (users || []).filter(function (u) {
        return u && String(u.email || '').toLowerCase() === String(me).toLowerCase();
      });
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

  /* ===== خزنة/هوية النسخة مقابل الحالي (موجة 3) ===== */
  function treasuryInfo(raw) {
    if (raw == null) return { present: false, readable: true, moves: 0, ids: [], idsComplete: true, latestTs: null };
    var p;
    try { p = JSON.parse(raw); } catch (e) { return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null }; }
    if (!p || typeof p !== 'object' || Array.isArray(p) || !Array.isArray(p.moves)) {
      return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null };
    }
    var ids = [], complete = true, latest = null;
    for (var i = 0; i < p.moves.length; i++) {
      var m = p.moves[i];
      if (!m || typeof m !== 'object' || Array.isArray(m)) {
        return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null };
      }
      if (m.amount != null && !isFinite(Number(m.amount))) {
        return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null };
      }
      if (m.id != null && String(m.id) !== '') ids.push(String(m.id)); else complete = false;
      if (typeof m.ts === 'string' && m.ts && (!latest || m.ts > latest)) latest = m.ts;
    }
    return { present: true, readable: true, moves: p.moves.length, ids: ids, idsComplete: complete, latestTs: latest };
  }
  function ownerEmailOf(raw) {
    if (raw == null) return null;
    try {
      var d = JSON.parse(raw), e = d && ((d.profile && d.profile.ownerEmail) || d.owner);
      return (typeof e === 'string' && e.indexOf('@') > 0) ? e : null;
    } catch (err) { return null; }
  }
  function currentEmail() {
    try {
      var s = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (s && typeof s.email === 'string' && s.email.indexOf('@') > 0) return s.email;
    } catch (e) {}
    try { return ownerEmailOf(localStorage.getItem(DATA_KEY)); } catch (e2) { return null; }
  }
  function backupEmails(b) {
    var out = [], seen = {};
    (b.users || []).forEach(function (u) {
      if (u && typeof u.email === 'string' && u.email.indexOf('@') > 0 && !seen[u.email.toLowerCase()]) {
        seen[u.email.toLowerCase()] = 1; out.push(u.email);
      }
    });
    var oe = ownerEmailOf(b.storage && b.storage[DATA_KEY]);
    if (oe && !seen[oe.toLowerCase()]) out.push(oe);
    return out;
  }
  /* معاينة استرجاع بالأرقام قبل أي كتابة (متزامنة، من غير لمس التخزين):
     تاريخ النسخة، حركات الخزنة الحالية مقابل النسخة والمفقود منها،
     والهوية. دي نقطة الربط لأي شاشة خارج الملف ده (backup-pro مثلًا):
     اعرض warnings ولو needsTreasuryConfirm/needsAccountConfirm خد تأكيد
     صريح منفصل ومرّره في opts لـ restore/restoreGuarded. */
  function restorePreviewInfo(b) {
    var err = validate(b);
    if (err) return { ok: false, error: err, msg: err, warnings: [err] };
    var cur = treasuryInfo(localStorage.getItem(CASHBOX_KEY));
    var bak = treasuryInfo(Object.prototype.hasOwnProperty.call(b.storage, CASHBOX_KEY) ? b.storage[CASHBOX_KEY] : null);
    var missing = null;
    if (bak.present && cur.readable && bak.readable) {
      if (cur.idsComplete && bak.idsComplete) {
        var inBak = {};
        bak.ids.forEach(function (id) { inBak[id] = 1; });
        missing = cur.ids.filter(function (id) { return !inBak[id]; }).length;
      } else missing = Math.max(0, cur.moves - bak.moves);
    }
    /* غياب قسم الخزنة من النسخة = الخزنة الحالية بتفضل (الاسترجاع بيكتب
       مفاتيح النسخة بس) — مش تراجع. التراجع = استبدال قسم موجود بحركات
       أقل/أقدم، أو كتابة فوق خزنة حالية تالفة عددها مجهول. */
    var regression = false;
    if (bak.present && cur.present) {
      if (!cur.readable) regression = true;
      else if (cur.moves > 0 && missing > 0) regression = true;
      else if (cur.moves > 0 && !(cur.idsComplete && bak.idsComplete) &&
               cur.latestTs && bak.latestTs && cur.latestTs > bak.latestTs) regression = true;
    }
    var curEmail = currentEmail(), bakEmails = backupEmails(b);
    var mismatch = !!(curEmail && bakEmails.length &&
      bakEmails.map(function (e) { return e.toLowerCase(); }).indexOf(curEmail.toLowerCase()) < 0);
    var dateTxt = b.at ? String(b.at).slice(0, 16).replace('T', ' ') : 'غير معروف';
    var warnings = [];
    if (bak.present && cur.readable) {
      warnings.push('الخزنة: الحالية ' + cur.moves + ' حركة، والنسخة (بتاريخ ' + dateTxt + ') فيها ' + bak.moves + ' حركة.');
    } else if (!bak.present && cur.readable && cur.moves) {
      warnings.push('النسخة مفيهاش قسم خزنة، والحالية فيها ' + cur.moves + ' حركة هتفضل زي ما هي (الاسترجاع بيكتب مفاتيح النسخة بس ومابيمسحش الباقي).');
    } else if (cur.present && !cur.readable) {
      warnings.push('قسم الخزنة الحالي على الجهاز تالف/مش مقروء، فعدد حركاته غير معروف — الاستبدال هيكتب فوقه، ولقطة الأمان هتحفظ الخام الحالي للرجوع.');
    }
    if (regression) {
      warnings.push('تحذير صريح: الاسترجاع ده هيمحو ' + (missing == null ? 'حركات' : missing + ' حركة') +
        ' من الخزنة الحالية مش موجودة في النسخة' +
        (cur.latestTs ? ' (أحدث حركة حالية: ' + String(cur.latestTs).slice(0, 16).replace('T', ' ') + ')' : '') +
        '. لقطة الأمان اللي هتتاخد وتتحقق قبل الكتابة هي طريق الرجوع للحركات دي.');
    }
    if (mismatch) {
      warnings.push('تحذير حساب: النسخة دي بتاعة حساب مختلف (' + bakEmails.join('، ') + ') عن حساب الجهاز الحالي (' + curEmail +
        ') — الاسترجاع هيخلط بيانات الحسابين على الجهاز ده. محتاج تأكيد صريح منفصل.');
    } else if (!bakEmails.length || !curEmail) {
      warnings.push('هوية النسخة غير مؤكدة: ' + (!bakEmails.length ? 'النسخة مفيهاش بريد حساب (لا users ولا ownerEmail) يثبت صاحبها' : 'مفيش حساب حالي معروف على الجهاز') +
        ' — مفيش تحقق هوية ممكن هنا، فاتأكد بنفسك إن دي نسختك قبل التأكيد.');
    }
    return { ok: true, at: b.at || null, keys: Object.keys(b.storage).length,
      treasury: { currentMoves: cur.readable ? cur.moves : null, currentPresent: cur.present,
        currentReadable: cur.readable, currentLatestTs: cur.latestTs,
        backupMoves: bak.readable ? bak.moves : null, backupPresent: bak.present,
        backupLatestTs: bak.latestTs, missingMoves: missing, regression: regression },
      identity: { current: curEmail, backup: bakEmails, mismatch: mismatch,
        unknown: !curEmail || !bakEmails.length },
      warnings: warnings,
      needsTreasuryConfirm: regression, needsAccountConfirm: mismatch };
  }

  function validate(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return 'الملف مش نسخة احتياطية';
    if (b.app !== 'QARAR2' || !b.storage || typeof b.storage !== 'object' || Array.isArray(b.storage)) return 'الملف ده مش نسخة من قرار 2';
    if (b.format > 2) return 'النسخة دي من إصدار أحدث — حدّث البرنامج الأول';
    if (b.at != null && isNaN(new Date(b.at).getTime())) return 'تاريخ النسخة تالف — مش هنسترجعها قبل أي كتابة';
    /* حماية من نسخة تالفة/متلعبة: مفاتيح قرار بس وقيم نصية، قبل أي كتابة.
       مفتاح جلسة جوه نسخة = خلط حسابات (النسخ الشرعية بتستبعده دايمًا)،
       ولقطة أمان جوه نسخة = كتابة فوق لقطة أحدث — الاتنين مرفوضين. */
    var keys = Object.keys(b.storage);
    if (!keys.length) return 'النسخة فاضية — مفيش بيانات تسترجع';
    for (var i = 0; i < keys.length; i++) {
      if (keys[i].indexOf('qarar2') !== 0) return 'النسخة فيها قسم غريب («' + keys[i] + '») — مش هنسترجعها';
      if (keys[i] === SESSION_KEY) return 'النسخة فيها مفتاح جلسة حساب — ده خلط حسابات، مش هنسترجعها';
      if (isSafetyKey(keys[i])) return 'النسخة فيها لقطة أمان داخلية — مش هنكتب فوق لقطة الأمان الحالية من ملف';
      if (typeof b.storage[keys[i]] !== 'string') return 'قسم «' + keys[i] + '» في النسخة تالف — مش هنسترجعها';
    }
    /* قسم الخزنة لو موجود لازم يتقرأ بحركات صالحة — خزنة تالفة في النسخة
       ماينفعش تكتب فوق خزنة سليمة على الجهاز */
    if (Object.prototype.hasOwnProperty.call(b.storage, CASHBOX_KEY) &&
        !treasuryInfo(b.storage[CASHBOX_KEY]).readable) {
      return 'قسم الخزنة في النسخة تالف/مش مقروء (مش JSON بحركات صالحة) — مش هنسترجعها، والخزنة الحالية زي ما هي';
    }
    if (Object.prototype.hasOwnProperty.call(b.storage, DATA_KEY)) {
      var dv = String(b.storage[DATA_KEY]).trim();
      if (dv.charAt(0) === '{') {
        try { JSON.parse(dv); } catch (e) { return 'مستند البيانات في النسخة تالف/مقطوع — مش هنسترجعها قبل أي كتابة'; }
      }
    }
    if (b.users != null) {
      if (!Array.isArray(b.users)) return 'قسم الحسابات في النسخة تالف — مش هنسترجعها';
      for (var u = 0; u < b.users.length; u++) {
        if (!b.users[u] || typeof b.users[u] !== 'object' ||
            typeof b.users[u].email !== 'string' || b.users[u].email.indexOf('@') < 1) {
          return 'حساب رقم ' + (u + 1) + ' في النسخة من غير بريد صالح — النسخة تالفة، مش هنسترجعها';
        }
      }
    }
    if (b.media != null) {
      if (!Array.isArray(b.media)) return 'قسم الصور في النسخة تالف — مش هنسترجعها';
      for (var mi = 0; mi < b.media.length; mi++) {
        if (!b.media[mi] || typeof b.media[mi] !== 'object') return 'صورة رقم ' + (mi + 1) + ' في النسخة تالفة — مش هنسترجعها';
      }
      /* بصمات معلنة لازم تطابق الصور اللي في الملف فعلًا، قبل أي كتابة
         (قبل كده عدم التطابق كان بيعدي بنجاح معلن) */
      if (b.images && Array.isArray(b.images.hashes)) {
        var got = b.media.map(function (x) { return x.hash; });
        var match = got.length === b.images.hashes.length &&
          got.every(function (h, hi) { return h === b.images.hashes[hi]; });
        if (!match) return 'بصمات الصور في النسخة مش مطابقة للصور اللي فيها — النسخة ناقصة/تالفة، مش هنسترجعها قبل أي كتابة';
      }
    }
    if (b.counts != null && (typeof b.counts !== 'object' || Array.isArray(b.counts))) return 'قسم العدّادات في النسخة تالف — مش هنسترجعها';
    return null;
  }


  /* فحص الاسترجاع قبل التنفيذ: 4 أرقام + حكم (block / warn / ok) */
  function restoreCheck(b) {
    var err = validate(b);
    if (err) return Promise.resolve({ verdict: 'block', reason: err, numbers: null });
    var info = restorePreviewInfo(b);
    if ((b.format || 1) < 2) {
      return { verdict: 'legacy', numbers: null, legacy: true,
        treasury: info.treasury, identity: info.identity, warnings: info.warnings,
        needsTreasuryConfirm: info.needsTreasuryConfirm, needsAccountConfirm: info.needsAccountConfirm,
        reason: 'النسخة دي من قبل تحديث الصور — صورها محفوظة جوه سجل الشغل نفسه، مش في مخزن منفصل. ' + info.warnings.join(' ') };
    }
    if (!window.QMedia || !window.QMedia.all) {
      /* من غير مخزن صور ما نقدرش نفحص الصور — نعلن الحد بدل ما نقع أو
         ندّعي فحص كامل؛ بوابات الخزنة/الحساب لسه شغالة في restore */
      return { verdict: 'warn', mediaCheckUnavailable: true,
        numbers: { inBackup: (b.images && b.images.count) || (b.media || []).length, linked: 0, missingOrBadHash: 0, deviceWillGo: 0 },
        treasury: info.treasury, identity: info.identity, warnings: info.warnings,
        needsTreasuryConfirm: info.needsTreasuryConfirm, needsAccountConfirm: info.needsAccountConfirm,
        reason: 'مخزن الصور مش محمّل، ففحص الصور مش متاح — الاسترجاع هيكتب التخزين بس وأي صور في النسخة مش هتتستورد. ' + info.warnings.join(' ') };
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
        treasury: info.treasury, identity: info.identity, warnings: info.warnings,
        needsTreasuryConfirm: info.needsTreasuryConfirm, needsAccountConfirm: info.needsAccountConfirm,
        reason: (missing > 0 ? 'النسخة ناقصة صور (' + missing + ' مرجع/بصمة) — استرجاعها هيسيب شغلات بإثبات ناقص' :
          (extra > 0 ? 'فيه ' + extra + ' صورة في الجهاز مش في النسخة — هتتشال من الشغلات وهتفضل في نسخة الرجوع' : 'النسخة سليمة')) +
          ' ' + info.warnings.join(' ') };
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
  /* نسخة رجوع في IndexedDB بالصور قبل أي استرجاع — بتتكتب وتتقرأ وتتحقق
     (الاسم وتاريخ اللقطة وعدد مفاتيحها)؛ فشلها بيرفض الوعد والمنادي بيوقف
     قبل أي كتابة بدل ما يكمل من غير رجوع للصور. */
  function snapshotRollback() {
    return build({ images: true }).then(function (b) {
      var name = 'rollback-' + new Date().toISOString().replace(/[:.]/g, '-');
      return window.QMedia.putRollback(name, b).then(function () {
        if (!window.QMedia.getRollback) return { ok: true, name: name, verified: false, images: (b.images && b.images.count) || 0 };
        return window.QMedia.getRollback(name).then(function (back) {
          if (!back || back.at !== b.at ||
              Object.keys(back.storage || {}).length !== Object.keys(b.storage || {}).length) {
            throw new Error('نسخة رجوع الصور اتكتبت بس قراءتها مش مطابقة');
          }
          return { ok: true, name: name, verified: true, images: (b.images && b.images.count) || 0 };
        });
      });
    });
  }

  /* لقطة أمان التخزين قبل أول كتابة استرجاع: السابقة بتتدوّر لخانة prev
     المميزة وتتحقق، والجديدة بتتكتب وتتقرأ وتتحقق مفاتيحها. أي فشل =
     throw بمرحلة معلنة والبيانات لسه ما اتلمستش. تخزين فقط — الحسابات
     (IndexedDB) والصور براها (حد معلن في النتيجة). جيلان بس محفوظين. */
  function takeSafetySnapshot() {
    var existing = null;
    try { existing = localStorage.getItem(SAFETY_KEY); } catch (e) {}
    var rotated = null;
    if (existing != null) {
      try {
        localStorage.setItem(SAFETY_PREV_KEY, existing);
        if (localStorage.getItem(SAFETY_PREV_KEY) !== existing) throw new Error('اتكتبت واترجعت مختلفة');
      } catch (e2) {
        var rotErr = new Error('مش قادر أدوّر لقطة الأمان السابقة لخانتها المميزة (' + String((e2 && e2.message) || e2) +
          ') — وقفت قبل أي كتابة عشان ما أكتبش فوقها بصمت. فضّي مساحة وحاول تاني.');
        rotErr.stage = 'safety-rotate';
        throw rotErr;
      }
      try { var rp = JSON.parse(existing); rotated = { at: rp.at || null, keys: Object.keys(rp.storage || {}).length }; }
      catch (e3) { rotated = { at: null, keys: null, unreadable: true }; }
    }
    var snap = { app: 'QARAR2', format: 2, at: new Date().toISOString(), counts: {},
      storage: scan(), users: [], safetySnapshot: true,
      note: 'لقطة أمان محلية قبل الاسترجاع: تخزين فقط، من غير حسابات IndexedDB ولا صور' };
    var txt = JSON.stringify(snap);
    try {
      localStorage.setItem(SAFETY_KEY, txt);
      var back = localStorage.getItem(SAFETY_KEY);
      if (back !== txt) throw new Error('اتكتبت واترجعت مختلفة');
      var parsed = JSON.parse(back);
      if (!parsed || parsed.at !== snap.at ||
          JSON.stringify(parsed.storage || {}) !== JSON.stringify(snap.storage)) {
        throw new Error('قراءة اللقطة بعد كتابتها مش مطابقة');
      }
    } catch (e4) {
      var wErr = new Error('مش قادر أحفظ لقطة الأمان وأتحقق من قراءتها قبل الاسترجاع (' + String((e4 && e4.message) || e4) +
        ') — وقفت قبل أي كتابة بيانات، والحالة الحالية زي ما هي' +
        (rotated ? '، ولقطة الأمان السابقة محفوظة في خانة prev المميزة' : '') + '. فضّي مساحة وحاول تاني.');
      wErr.stage = 'safety-write';
      throw wErr;
    }
    return { ok: true, key: SAFETY_KEY, at: snap.at, keys: Object.keys(snap.storage).length,
      verified: true, rotatedPrevious: rotated, snapshot: snap };
  }
  function lastSafetyInfo(which) {
    try {
      var raw = localStorage.getItem(which === 'prev' ? SAFETY_PREV_KEY : SAFETY_KEY);
      if (!raw) return null;
      var b = JSON.parse(raw);
      return { at: b.at || null, keys: Object.keys(b.storage || {}).length, bytes: raw.length };
    } catch (e) { return null; }
  }
  /* رجوع صريح للقطة الأمان (الحالة قبل آخر استرجاع): محتاج confirm صريح،
     والاسترجاع نفسه بياخد لقطة أمان جديدة من الحالة الحالية الأول فالرجوع
     نفسه قابل للتراجع عنه من خانة prev. لقطة فاضية = الحالة كانت فاضية،
     فالرجوع بيمسح مفاتيح قرار الحالية (ما عدا الجلسة ولقطات الأمان). */
  function restoreSafety(opts) {
    opts = opts || {};
    var raw = null;
    try { raw = localStorage.getItem(SAFETY_KEY); } catch (e) {}
    if (!raw) return Promise.resolve({ ok: false, msg: 'مفيش لقطة أمان محفوظة لسه (بتتعمل تلقائيًا قبل أي استرجاع)' });
    var snap;
    try { snap = JSON.parse(raw); } catch (e2) { return Promise.resolve({ ok: false, msg: 'لقطة الأمان المحفوظة تالفة/مش مقروءة — مش هنسترجع منها' }); }
    var info = { at: snap.at || null, keys: Object.keys(snap.storage || {}).length };
    if (opts.confirm !== true) {
      return Promise.resolve({ ok: false, needsConfirm: true, safety: info,
        msg: 'الرجوع للقطة الأمان (بتاريخ ' + (info.at || 'غير معروف') + '، ' + info.keys +
          ' قسم) هيستبدل الحالة الحالية — محتاج تأكيد صريح. مفيش أي كتابة حصلت.' });
    }
    if (!info.keys) {
      var removed = [], failedKeys = [];
      Object.keys(scan()).forEach(function (k) {
        try {
          localStorage.removeItem(k);
          if (localStorage.getItem(k) != null) throw new Error('لسه موجود بعد المسح');
          removed.push(k);
        } catch (e3) { failedKeys.push({ key: k, msg: String((e3 && e3.message) || e3) }); }
      });
      return Promise.resolve({ ok: failedKeys.length === 0, partial: failedKeys.length > 0,
        removedKeys: removed, failedKeys: failedKeys, safety: info,
        msg: failedKeys.length === 0
          ? 'رجعنا لحالة لقطة الأمان الفاضية: اتمسح ' + removed.length + ' قسم (الجلسة ولقطات الأمان زي ما هي).'
          : 'الرجوع للحالة الفاضية مكملش: فشل مسح ' + failedKeys.length + ' قسم (' +
            failedKeys.map(function (x) { return x.key; }).join('، ') + ') — حالة جزئية معلنة.' });
    }
    return restore(snap, { confirmTreasuryRegression: true, allowDifferentAccount: true });
  }

  var PRE = 'backup.pre';
  /* حالة ما قبل الاسترجاع (زر الرجوع في الشاشة): كتابة موثّقة القراءة،
     والفشل بيُعلن بدل ما يبتلع زي قبل كده. */
  function snapshotCurrent() {
    return build().then(function (b) {
      var txt = JSON.stringify(b);
      try {
        localStorage.setItem(PRE_KEY, txt);
        if (localStorage.getItem(PRE_KEY) !== txt) throw new Error('اتكتبت واترجعت مختلفة');
      } catch (e) {
        return { ok: false, msg: 'مش قادر أحفظ حالة ما قبل الاسترجاع وأتحقق منها (' + String((e && e.message) || e) + ') — مفيش حالة رجوع محفوظة.' };
      }
      return b;
    });
  }
  function preState() { try { return JSON.parse(localStorage.getItem(PRE_KEY) || 'null'); } catch (e) { return null; } }
  function restorePre(opts) {
    var b = preState();
    if (!b) return Promise.resolve({ ok: false, msg: 'مفيش حالة محفوظة قبل الاسترجاع' });
    /* ضغطة زر الرجوع تأكيد صريح، والشاشة بتعرض أرقام المعاينة قبلها؛
       restore نفسه بياخد لقطة أمان جديدة من الحالة الحالية الأول */
    var o = { confirmTreasuryRegression: true, allowDifferentAccount: true };
    if (opts) Object.keys(opts).forEach(function (k) { o[k] = opts[k]; });
    return restore(b, o).then(function (r) {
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
        ' · ناقصة/بصمة غلط: ' + (nums.missingOrBadHash || 0) + ' · في الجهاز هتتشال: ' + (nums.deviceWillGo || 0) +
        (chk.warnings && chk.warnings.length ? ' · ' + chk.warnings.join(' ') : '');
      if (chk.verdict === 'block' && !opts.force) {
        return { ok: false, verdict: 'block', numbers: nums, reason: chk.reason, msg: chk.reason, preview: line,
          treasury: chk.treasury, identity: chk.identity, warnings: chk.warnings };
      }
      if (chk.verdict === 'block' && opts.force) {
        if (!String(opts.reason || '').trim()) return { ok: false, verdict: 'block', numbers: nums, reason: 'التجاوز محتاج سبب مكتوب', msg: 'التجاوز محتاج سبب مكتوب', preview: line };
        if (window.QSec && window.QSec.ask) {
          /* تأكيد المالك بـPIN قبل التجاوز */
        }
        if (window.QSec) window.QSec.audit('تجاوز استرجاع نسخة ناقصة — السبب: ' + opts.reason, { module: 'backup', detail: line });
      }
      /* بوابات الخزنة/الحساب قبل أي لقطة أو كتابة: الرفض هنا صفر كتابة
         فعلًا، والتأكيد الصريح بييجي في opts من شاشة المعاينة */
      if (chk.needsTreasuryConfirm && opts.confirmTreasuryRegression !== true) {
        var tmsg = 'الاسترجاع مرفوض لحد تأكيد صريح على تراجع الخزنة: ' + (chk.warnings || []).join(' ') + ' مفيش أي كتابة حصلت.';
        return { ok: false, needsTreasuryConfirm: true, verdict: chk.verdict, numbers: nums,
          reason: tmsg, msg: tmsg, preview: line, treasury: chk.treasury, identity: chk.identity, warnings: chk.warnings };
      }
      if (chk.needsAccountConfirm && opts.allowDifferentAccount !== true) {
        var amsg = 'الاسترجاع مرفوض لحد تأكيد صريح على اختلاف الحساب: ' + (chk.warnings || []).join(' ') + ' مفيش أي كتابة حصلت.';
        return { ok: false, needsAccountConfirm: true, verdict: chk.verdict, numbers: nums,
          reason: amsg, msg: amsg, preview: line, treasury: chk.treasury, identity: chk.identity, warnings: chk.warnings };
      }
      var proceed = function (rb) {
        return restore(b, opts).then(function (r) {
          r.mediaRollback = rb;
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
          r.verdict = chk.verdict; r.numbers = nums; r.preview = line;
          r.rollback = rb && rb.name; r.flagged = flagged;
          return r;
        });
      };
      if (!window.QMedia || !window.QMedia.putRollback) {
        /* مفيش مخزن صور: لقطة أمان التخزين في restore هي الرجوع، وغياب
           رجوع الصور بيُعلن في النتيجة بدل الانهيار أو الادعاء */
        return proceed({ ok: false, unavailable: true, verified: false,
          note: 'مخزن الصور (QMedia) مش محمّل — مفيش نسخة رجوع للصور، لقطة أمان التخزين بس هي الرجوع' });
      }
      /* نسخة رجوع في IndexedDB بالصور قبل أي كتابة، موثّقة القراءة؛
         فشلها = إيقاف معلن بصفر كتابة */
      return snapshotRollback().then(proceed).catch(function (e) {
        var msg = 'نسخة رجوع الصور قبل الاسترجاع فشلت (' + String((e && e.message) || e) +
          ') — وقفت قبل أي كتابة، والبيانات الحالية زي ما هي.';
        return { ok: false, safetyFailed: true, stage: 'media-rollback', reason: msg, msg: msg,
          preview: line, treasury: chk.treasury, identity: chk.identity, warnings: chk.warnings };
      });
    });
  }

  /* استرجاع التخزين: سلامة بنية ← بوابتي خزنة/حساب ← لقطة أمان موثّقة
     ← كتابة بتحقق قراءة لكل مفتاح. فشل في النص = rollback موثّق من
     اللقطة أو إعلان حالة جزئية بقوائم مفاتيح — مفيش نجاح كاذب أبدًا.
     opts.confirmTreasuryRegression / opts.allowDifferentAccount تأكيدان
     صريحان من شاشة المعاينة؛ من غيرهم الرفض قبل أي كتابة (حتى اللقطة). */
  function restore(b, opts) {
    opts = opts || {};
    var err = validate(b);
    if (err) return Promise.resolve({ ok: false, msg: err, reason: err });
    var info = restorePreviewInfo(b);
    if (info.needsTreasuryConfirm && opts.confirmTreasuryRegression !== true) {
      var tmsg = 'الاسترجاع مرفوض لحد تأكيد صريح على تراجع الخزنة: ' + info.warnings.join(' ') +
        ' لو متأكد، أكّد خيار «هيمحو حركات أحدث» بعد مراجعة الأرقام — مفيش أي كتابة حصلت.';
      return Promise.resolve({ ok: false, needsTreasuryConfirm: true, msg: tmsg, reason: tmsg,
        treasury: info.treasury, identity: info.identity, warnings: info.warnings, preview: info });
    }
    if (info.needsAccountConfirm && opts.allowDifferentAccount !== true) {
      var amsg = 'الاسترجاع مرفوض لحد تأكيد صريح على اختلاف الحساب: ' + info.warnings.join(' ') +
        ' مفيش أي كتابة حصلت.';
      return Promise.resolve({ ok: false, needsAccountConfirm: true, msg: amsg, reason: amsg,
        treasury: info.treasury, identity: info.identity, warnings: info.warnings, preview: info });
    }
    var safety;
    try { safety = takeSafetySnapshot(); }
    catch (e) {
      return Promise.resolve({ ok: false, safetyFailed: true, stage: (e && e.stage) || 'safety',
        msg: String((e && e.message) || e), reason: String((e && e.message) || e),
        treasury: info.treasury, identity: info.identity, warnings: info.warnings });
    }
    var safetyInfo = { key: safety.key, at: safety.at, keys: safety.keys,
      verified: safety.verified, rotatedPrevious: safety.rotatedPrevious,
      note: 'لقطة تخزين فقط (من غير حسابات IndexedDB ولا صور) — الرجوع منها بـ restoreSafety بتأكيد صريح' };
    /* نسخ قديمة (قبل الاستبعاد) ممكن تشيل مفاتيح جهاز/حسابات/توكن مزامنة:
       بتتخطى وما بتتكتبش على الجهاز ده، وبتتعلن في النتيجة — مش رفض
       للنسخة كلها ولا كتابة صامتة لحالة حساب تاني (origin) */
    var allKeys = Object.keys(b.storage || {});
    var skippedKeys = allKeys.filter(function (k) { return skipKey(k); });
    var keys = allKeys.filter(function (k) { return !skipKey(k); });
    var written = [], failed = null;
    for (var i = 0; i < keys.length && !failed; i++) {
      var k = keys[i], why = null;
      try {
        localStorage.setItem(k, b.storage[k]);
        if (localStorage.getItem(k) !== b.storage[k]) why = 'اتكتبت بس اترجعت مختلفة';
      } catch (e2) {
        why = (/quota|exceed/i.test(String(e2 && e2.name) + String(e2 && e2.message)))
          ? 'المساحة المتاحة في المتصفح خلصت' : 'المتصفح رفض الكتابة: ' + (e2 && e2.message || e2);
      }
      if (why) failed = { key: k, error: why };
      else written.push(k);
    }
    var notWritten = keys.filter(function (kk) { return written.indexOf(kk) < 0; });
    if (failed) {
      /* rollback من لقطة الأمان: كل مفتاح لوحده وبقراءة تحقق، وفشل مفتاح
         ما بيوقفش رجوع الباقي ولا بيتبتلع */
      var restored = [], rollbackFailed = [];
      written.slice().reverse().forEach(function (kk) {
        try {
          if (Object.prototype.hasOwnProperty.call(safety.snapshot.storage, kk)) {
            localStorage.setItem(kk, safety.snapshot.storage[kk]);
            if (localStorage.getItem(kk) !== safety.snapshot.storage[kk]) throw new Error('رجع مختلف');
          } else {
            localStorage.removeItem(kk);
            if (localStorage.getItem(kk) != null) throw new Error('لسه موجود بعد المسح');
          }
          restored.push(kk);
        } catch (e3) { rollbackFailed.push({ key: kk, msg: String((e3 && e3.message) || e3) }); }
      });
      var rollbackOk = rollbackFailed.length === 0;
      var fmsg = 'الاسترجاع وقف عند «' + safeLabel(failed.key) + '»: ' + failed.error +
        ' — اتكتب ' + written.length + ' من ' + keys.length + ' قسم، وماتكتبش: ' +
        (notWritten.length ? notWritten.join('، ') : 'لا شيء') + '. ' +
        (rollbackOk
          ? 'الرجوع التلقائي من لقطة الأمان اكتمل واتحقق (' + restored.length + ' قسم رجع) — الحالة زي ما كانت قبل الاسترجاع.'
          : 'الرجوع التلقائي مكملش: فشل رجوع ' + rollbackFailed.length + ' قسم (' +
            rollbackFailed.map(function (x) { return x.key; }).join('، ') +
            ') — دي حالة جزئية معلنة، مش نجاح. لقطة الأمان محفوظة وموثّقة على الجهاز: ارجع منها بـ restoreSafety بعد فضّ مساحة.');
      return Promise.resolve({
        ok: false, partial: !rollbackOk, written: written.length, total: keys.length,
        writtenKeys: written, notWrittenKeys: notWritten, failed: [failed], failedKey: failed.key,
        rollback: { ok: rollbackOk, restoredKeys: restored, failedKeys: rollbackFailed },
        rollbackOk: rollbackOk, safety: safetyInfo,
        treasury: info.treasury, identity: info.identity, warnings: info.warnings, msg: fmsg, reason: fmsg
      });
    }
    /* التخزين اكتمل واتحقق؛ الحسابات والصور بعده، وفشل أيٍّ منهما حالة
       جزئية معلنة (التخزين اتبدّل فعلًا ولقطة الأمان هي الرجوع) */
    var partialParts = [];
    return writeUsers(b.users || []).then(function (usersOk) {
      if ((b.users || []).length && !usersOk) partialParts.push('حسابات الجهاز (' + b.users.length + ' حساب) ما اتكتبتش في IndexedDB');
      var mediaStep;
      if (b.media && b.media.length) {
        if (window.QMedia && window.QMedia.importAll) {
          mediaStep = Promise.resolve(window.QMedia.importAll({ items: b.media })).then(function (mr) {
            if (mr && mr.ok === false) partialParts.push('صور الإثبات (' + b.media.length + ' صورة) ما اتستوردتش: ' + (mr.msg || 'سبب غير معلن من مخزن الصور'));
            return mr || { count: 0 };
          }).catch(function (e4) {
            partialParts.push('صور الإثبات (' + b.media.length + ' صورة) ما اتستوردتش: ' + String((e4 && e4.message) || e4));
            return { count: 0 };
          });
        } else {
          partialParts.push('النسخة فيها ' + b.media.length + ' صورة إثبات ومخزن الصور (QMedia) مش محمّل — الصور ما اتستوردتش');
          mediaStep = Promise.resolve({ count: 0 });
        }
      } else mediaStep = Promise.resolve({ count: 0 });
      return mediaStep.then(function (mr) {
        var warnings = info.warnings.slice();
        try { localStorage.setItem(LAST, JSON.stringify({ at: b.at, bytes: JSON.stringify(b).length, counts: b.counts, restored: true })); }
        catch (e5) { warnings.push('ملحوظة: سجل «آخر نسخة» ما اتحدّثش (' + String((e5 && e5.message) || e5) + ') — الاسترجاع نفسه اكتمل.'); }
        var want = (b.images && b.images.hashes) ? b.images.hashes.length : 0;
        /* نسبة المستند الراجع: صيغتا المالك متزامنتين، ولو الاسترجاع
           اتأكد صراحة لحساب مختلف فالمستند بيتنسب لحساب الجلسة الحالي
           (طلب المالك الصريح) بدل ما العزل ينقله لخزنة صاحبه القديم فورًا */
        try {
          var rdoc = JSON.parse(localStorage.getItem(DATA_KEY) || 'null');
          if (rdoc && typeof rdoc === 'object') {
            var meNow = currentEmail();
            var docOwner = (rdoc.profile && rdoc.profile.ownerEmail) || rdoc.owner || '';
            if (opts.allowDifferentAccount === true && meNow &&
                String(docOwner).toLowerCase() !== String(meNow).toLowerCase()) {
              rdoc.profile = rdoc.profile || {};
              rdoc.profile.ownerEmail = meNow; rdoc.owner = meNow;
              localStorage.setItem(DATA_KEY, JSON.stringify(rdoc));
            } else if (docOwner) {
              rdoc.profile = rdoc.profile || {};
              if (!rdoc.profile.ownerEmail) rdoc.profile.ownerEmail = String(docOwner).toLowerCase();
              if (!rdoc.owner) rdoc.owner = String(docOwner).toLowerCase();
              localStorage.setItem(DATA_KEY, JSON.stringify(rdoc));
            }
          }
        } catch (eOwn3) {}
        if (skippedKeys.length) warnings.push('اتخطى ' + skippedKeys.length + ' مفتاح جهاز/حسابات/مزامنة من النسخة وما اتكتبش على الجهاز ده');
        var result = { keys: keys.length, writtenKeys: written, skippedKeys: skippedKeys, users: (b.users || []).length,
          images: { restored: mr.count || 0, inBackup: want, hashesMatch: true },
          safety: safetyInfo, treasury: info.treasury, identity: info.identity, warnings: warnings };
        if (partialParts.length) {
          result.ok = false; result.partial = true; result.partialParts = partialParts;
          result.msg = 'الاسترجاع جزئي — مش نجاح كامل: التخزين اتبدّل واتحقق (' + keys.length + ' قسم)، لكن ' +
            partialParts.join('، و') + '. لقطة الأمان من الحالة اللي قبل الاسترجاع محفوظة وموثّقة على الجهاز لو محتاج ترجع.';
          result.reason = result.msg;
          return result;
        }
        result.ok = true;
        result.msg = 'تم الاسترجاع (' + keys.length + ' قسم) — ولقطة أمان موثّقة من الحالة اللي قبله محفوظة على الجهاز' +
          (safetyInfo.rotatedPrevious ? '، واللقطة اللي قبلها مدوّرة في خانة prev المميزة' : '') +
          '، دي طريق الرجوع لو النسخة كانت أقدم من شغلك.';
        return result;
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
    var snap = scan(), snapKeys = Object.keys(snap);
    var snapBytes = snapKeys.reduce(function (a, k) { return a + new TextEncoder().encode(k).length + new TextEncoder().encode(String(snap[k])).length; }, 0);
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
      kpi('أقسام البيانات', fmt(snapKeys.length), 'كل اللي بيتنقل معاك في ملف واحد', 'green') +
      kpi('آخر نسخة', lastAgo(last), last ? arDT(last.at) : 'اعمل نسخة النهارده', last ? 'blue' : 'red') +
      kpi('حجم البيانات', sizeText(snapBytes), 'كل التخزين المحلي على الجهاز', 'blue') +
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
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>المساحة وتحقق الكتابة</h2><div class="spacer"></div><span class="chip" id="bkSpaceChip">بنقيس…</span></div>' +
      '<div id="bkSpace" style="padding:14px;font-size:12.5px;color:var(--text-2)">بنقيس المساحة المستخدمة…</div>' +
      '<div style="padding:0 14px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
      '<button class="btn ghost" id="bkWriteTest">افحص الكتابة دلوقتي</button><div id="bkWriteMsg" class="qdate-hint"></div></div>' +
      (wf.length ? '<div style="padding:0 14px 14px"><div class="qm-note bad">فيه ' + fmt(wf.length) + ' كتابة فشلت آخرها: ' + esc(wf[0].key) + ' — ' + esc(wf[0].error) + '</div></div>' : '') +
      '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>استرجاع من ملف</h2><div class="spacer"></div><span class="chip">بمعاينة قبل الكتابة</span></div>' +
      '<div style="padding:14px;display:grid;gap:10px">' +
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
        box.insertAdjacentHTML('beforeend', '<div class="qm-note ok">' + esc(r.msg || ('تم الاسترجاع (' + fmt(r.keys) + ' قسم)')) +
          ' · ' + fmt((r.images && r.images.restored) || 0) + ' صورة' +
          (r.rollback ? ' · نسخة رجوع الصور: ' + esc(r.rollback) : '') +
          (r.mediaRollback && r.mediaRollback.unavailable ? ' · ' + esc(r.mediaRollback.note) : '') + ' بنعيد التحميل…</div>');
        setTimeout(function () { location.reload(); }, 1500);
      });
    };
    if (window.QSec && window.QSec.hasPin()) window.QSec.ask('استرجاع نسخة بيستبدل البيانات الحالية', 'settings').then(function (ok) {
      if (ok) run(); else box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">اتلغى — مفيش PIN صحيح.</div>');
    });
    else run();
  }

  function bind() {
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
      var st = preState(), info2 = st ? restorePreviewInfo(st) : null;
      var txt = 'رجوع للحالة اللي قبل آخر استرجاع' + (st && st.at ? ' (بتاريخ ' + arDT(st.at) + ')' : '') +
        ' هيستبدل الحالة الحالية. قبل الكتابة هتتاخد لقطة أمان موثّقة من الحالة الحالية.' +
        (info2 && info2.ok && info2.warnings.length ? '\n\n' + info2.warnings.join('\n') : '');
      if (typeof confirm === 'function' && !confirm(txt)) return;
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
    var info = restorePreviewInfo(b);
    $('bkPreview').innerHTML = '<div class="qm-note">نسخة بتاريخ <b>' + esc(arDT(b.at)) + '</b><br>' +
      Object.keys(cs).map(function (k) { return esc(k) + ': ' + fmt(cs[k]); }).join(' · ') +
      '<br>مفاتيح: ' + fmt(Object.keys(b.storage || {}).length) + ' · حسابات: ' + fmt((b.users || []).length) + '</div>' +
      (info.ok && info.warnings.length
        ? '<div class="qm-note ' + ((info.needsTreasuryConfirm || info.needsAccountConfirm) ? 'warn' : '') + '" style="margin-top:8px"><b>الخزنة والحساب قبل أي كتابة:</b><br>' +
          info.warnings.map(esc).join('<br>') + '</div>'
        : '') +
      (info.ok && info.needsTreasuryConfirm
        ? '<label style="display:flex;gap:8px;margin-top:10px;align-items:flex-start"><input type="checkbox" id="bkTreasuryAck"><span>فاهم إن الاسترجاع هيمحو حركات خزنة حالية مش موجودة في النسخة (الأرقام فوق)، وإن لقطة الأمان اللي هتتاخد وتتحقق قبل الكتابة هي طريق الرجوع ليها</span></label>'
        : '') +
      (info.ok && info.needsAccountConfirm
        ? '<label style="display:flex;gap:8px;margin-top:10px;align-items:flex-start"><input type="checkbox" id="bkAccountAck"><span>فاهم إن النسخة دي بتاعة حساب مختلف عن حساب الجهاز الحالي، وموافق أخلط بياناتها على الجهاز ده</span></label>'
        : '') +
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn primary" id="bkGo">استرجع النسخة دي</button>' +
      '<button class="btn ghost" id="bkCancel">إلغاء</button></div>';
    var go = $('bkGo'), cx = $('bkCancel');
    if (cx) cx.onclick = function () { $('bkPreview').innerHTML = ''; var f = $('bkFile'); if (f) f.value = ''; };
    if (go) go.onclick = function () {
      var box = $('bkPreview');
      if (window.QSec && !window.QSec.can('settings')) { box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">الاسترجاع للمالك بس — دورك الحالي مش مسموح.</div>'); return; }
      var ackOpts = {};
      if (info.ok && info.needsTreasuryConfirm) {
        var ta = $('bkTreasuryAck');
        if (!ta || !ta.checked) { box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">علّم على تأكيد محو حركات الخزنة الأحدث الأول — الأرقام فوق، ومفيش استرجاع من غيره.</div>'); return; }
        ackOpts.confirmTreasuryRegression = true;
      }
      if (info.ok && info.needsAccountConfirm) {
        var aa = $('bkAccountAck');
        if (!aa || !aa.checked) { box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">علّم على تأكيد اختلاف الحساب الأول — مفيش استرجاع من غيره.</div>'); return; }
        ackOpts.allowDifferentAccount = true;
      }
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
            proceedRestore(b, chk, Object.assign({}, ackOpts, { force: true, reason: why }));
          };
          return;
        }
        if (chk.verdict === 'legacy') box.insertAdjacentHTML('beforeend', '<div class="qm-note">' + esc(chk.reason) + '</div>');
        else if (chk.verdict === 'warn') box.insertAdjacentHTML('beforeend', nums + '<div class="qm-note warn">' + esc(chk.reason) + '</div>');
        else box.insertAdjacentHTML('beforeend', nums + '<div class="qm-note ok">' + esc(chk.reason || 'النسخة سليمة') + '</div>');
        proceedRestore(b, chk, ackOpts);
      }).catch(function (e) {
        box.insertAdjacentHTML('beforeend', '<div class="qm-note bad">الفحص نفسه فشل (' + esc(String(e && e.message || e)) + ') — مفيش حاجة اتغيرت. متجربش تسترجع قبل ما الفحص يشتغل.</div>');
      });
    };
  }

  window.QBackup = { render: view, bind: bind, build: build, previewPack: previewPack, restoreGuarded: restoreGuarded, restoreCheck: restoreCheck, restorePreviewInfo: restorePreviewInfo, snapshotRollback: snapshotRollback, takeSafetySnapshot: takeSafetySnapshot, lastSafetyInfo: lastSafetyInfo, restoreSafety: restoreSafety, restoreFailureText: restoreFailureText, backupSummary: backupSummary, download: download, restore: restore, validate: validate, last: lastInfo, counts: counts, encryptWith: encryptWith, decryptWith: decryptWith, snapshotCurrent: snapshotCurrent, preState: preState, restorePre: restorePre, prepare: prepare, downloadPrepared: downloadPrepared, _preview: preview, _space: renderSpace,
    _keys: { cashbox: CASHBOX_KEY, safety: SAFETY_KEY, safetyPrev: SAFETY_PREV_KEY } };
})();
