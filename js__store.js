/* QARAR 2 — طبقة التخزين: واجهة واحدة، محوّل محلي الآن، ومحوّل سحابي يتركب بعدين بدون لمس الشاشات
   حفظ الجلسة (wave4 P0): كل كتابة مهمة متزامنة أصلًا، لكن كتابة واحدة ممزقة
   (قطع/إغلاق في نص setItem) كانت بتسيب JSON مقطوع، والقراءة اللي بعدها ترجع
   فاضي/تالف فتضيع البيانات كلها. الحل هنا journal بسnapshot واحد دوّار لكل
   مفتاح مهم: pending(الجديد+checksum+hash القديم) ← الرئيسي ← committed.
   قطع في أي خطوة يسيب نسخة سليمة قابلة للاسترجاع، ورفض/فشل أي طبقة فوقنا
   بيرجع بالـjournal لما قبله فالمرفوض ما يتبعثش. مفتاح الـsnapshot بينتهي
   بـ.snapshot: المزامنة مستثنياه أصلًا (DENY فيها snapshot) وعزل الحسابات
   بينقله مع سطح صاحبه لخزنته، فمفيش خلط A/B. حدود كوتا: snapshot واحد بس
   لكل مفتاح، بسقف حجم (مستند 1M حرف / kv ‏350K)، وتحت ضغط الكوتا الحفظ
   نفسه بيكمل من غير snapshot وبيتسجل التدهور في persistInfo بدل ما يفشل. */
(function () {
  var NS = 'qarar2';
  var KEY = 'data.v1';
  var DOC_FULL = NS + '.' + KEY;
  var DOC_CAP = 1000000, KV_CAP = 350000;
  var info = { degraded: 0, capped: 0, recovered: 0, flushes: 0, lastError: '',
    docCap: DOC_CAP, kvCap: KV_CAP };

  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  /* wave5: بثّ تغيّر بيانات حقيقي — الشاشة المفتوحة كانت بتفضل بأرقام
     قبل آخر فاتورة لحد تنقّل يدوي لأن مفيش إشارة مركزية أصلًا.
     بيطلع بس لما المحتوى اتغير فعلًا واتحفظ، وبيتكررش لنفس المحتوى
     (طبقات journal المتداخلة) خلال ثانية. المستمع (الشل) بيجمّع debounce
     وبيفلتر المفاتيح العابرة، فالإشارة نفسها خفيفة ومش بترسم هنا. */
  var lastEmit = {};
  function emitChange(full, txt) {
    try {
      if (typeof window === 'undefined' || !window.dispatchEvent) return;
      var h = hash(txt || '');
      var prev = lastEmit[full];
      var t = Date.now();
      if (prev && prev.h === h && t - prev.at < 1000) return;
      lastEmit[full] = { h: h, at: t };
      var ev;
      try { ev = new CustomEvent('qarar:data', { detail: { key: full, at: t } }); }
      catch (e) { ev = new Event('qarar:data'); ev.detail = { key: full, at: t }; }
      window.dispatchEvent(ev);
    } catch (e2) {}
  }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function hash(s) {
    s = String(s == null ? '' : s);
    var h = 0x811c9dc5;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8) + ':' + s.length;
  }
  function snapKey(full) { return full + '.snapshot'; }
  /* مفاتيح kv اللي ما تستاهلش snapshot: سجلات/كاش/واجهة/نسخ احتياطية نفسها.
     الباقي (فواتير/خزنة/مشتريات/رواتب/دفاتر الأنواع...) بيانات شغل تتحمي. */
  var DENY = ['extras.', 'audit', 'sec.log', 'security', 'sub.', 'backup', 'write.',
    'media.', 'ui.', 'cmdlog', 'assistant.', 'pos.cart', 'pos.attempt', 'theme',
    'lang', 'nav.', 'sync.', 'session', 'ids', 'staff.session', 'staff.lock',
    'quickstart.', 'testdata', 'wizard', 'cmd.', 'brief', 'lastplan', 'catalog.',
    'migrated', 'fixdigits', 'setup.', 'democleared', 'migrate.', 'cache',
    'typeperms', 'pin', 'tokens', 'device', 'clock.', 'refresh', 'log.', 'safety'];
  function protectedFull(full) {
    if (full === DOC_FULL) return true;
    if (!full || full.indexOf(NS + '.kv.') !== 0) return false;
    var t = full.slice(NS.length + 4).toLowerCase();
    if (t.indexOf('snapshot') >= 0 || t.indexOf('.report') >= 0) return false;
    for (var i = 0; i < DENY.length; i++) {
      var d = DENY[i];
      if (t === d || t.indexOf(d) === 0 || t.indexOf('.' + d) >= 0) return false;
    }
    return true;
  }
  function capFor(full) { return full === DOC_FULL ? DOC_CAP : KV_CAP; }
  function validRaw(full, raw) {
    if (raw == null) return false;
    try {
      var v = JSON.parse(raw);
      if (full === DOC_FULL)
        return !!(v && typeof v === 'object' && (v.blank === true || Array.isArray(v.items)));
      return true;
    } catch (e) { return false; }
  }
  function readSnap(full) {
    var raw = lsGet(snapKey(full));
    if (!raw) return null;
    try {
      var e = JSON.parse(raw);
      if (!e || e.v !== 1 || typeof e.body !== 'string' || e.sum !== hash(e.body) ||
          !validRaw(full, e.body)) return null;
      return e;
    } catch (err) { return null; }
  }
  function writeSnap(full, st, body, baseRaw) {
    var env = { v: 1, st: st, at: Date.now(), base: hash(baseRaw || ''),
      sum: hash(body), body: body };
    localStorage.setItem(snapKey(full), JSON.stringify(env));
  }
  /* قراءة محمية: رئيسي سليم يكسب دايمًا، إلا pending اتكتب قبل قطع وقبل ما
     الرئيسي يتغير (base بيطابق الرئيسي الحالي) فهو الأحدث ويتطبق. رئيسي
     فاسد/مفقود + snapshot سليم = استرجاع وإصلاح الرئيسي في مكانه. */
  var inFlight = {}; /* كتابة جارية لنفس المفتاح: pending بتاعها مش crash */
  function recoverRaw(full) {
    var main = lsGet(full);
    /* هوكات audit/security بتقرا «قبل» في نص الكتابة: تطبيق pending هنا
       كان هيخفي التغيير عن audit ويبعث كتابة لسه ما اتأكدتش */
    if (inFlight[full]) return main;
    var snap = readSnap(full);
    if (validRaw(full, main)) {
      if (snap && snap.st === 'p' && snap.body !== main && snap.base === hash(main)) {
        try { localStorage.setItem(full, snap.body); } catch (e) {}
        try { writeSnap(full, 'c', snap.body, main); } catch (e2) {}
        info.recovered++;
        try { delete window.__dataCorrupt; } catch (e3) {}
        return snap.body;
      }
      return main;
    }
    if (snap) {
      try { localStorage.setItem(full, snap.body); } catch (e) {}
      if (snap.st !== 'c') { try { writeSnap(full, 'c', snap.body, main || ''); } catch (e2) {} }
      info.recovered++;
      try { delete window.__dataCorrupt; } catch (e3) {}
      return snap.body;
    }
    return main;
  }
  function corruptSentinel() {
    /* فساد بلا snapshot: حالة corrupt صريحة بصاحب الجلسة (عشان عزل الحسابات
       ما يعتبرهاش سطح بلا صاحب ويكتب فوقها)، والبايتات الفاسدة بتفضل مكانها
       لاسترجاع يدوي/نسخة احتياطية بدل blank صامت يمسحها. */
    var email = '';
    try { var s = JSON.parse(lsGet('qarar2.session') || 'null'); email = (s && s.email) || ''; } catch (e) {}
    window.__dataCorrupt = { at: new Date().toISOString(), kind: 'مستند غير سليم بلا snapshot' };
    return { profile: email ? { ownerEmail: email } : null, items: [], orders: [],
      suppliers: [], customers: [], expenses: [], projects: [], team: [], branches: [],
      blank: true, demo: false, corrupt: true, created: new Date().toISOString() };
  }
  function rollbackJournal(full, txt, prevSnapRaw) {
    var cur = readSnap(full);
    if (cur && cur.st === 'p' && cur.body === txt) {
      try {
        if (prevSnapRaw == null) lsDel(snapKey(full));
        else localStorage.setItem(snapKey(full), prevSnapRaw);
      } catch (e) { lsDel(snapKey(full)); }
    }
  }
  /* قلب الحفظ: journal ← كتابة الطبقة اللي تحتنا ← commit/rollback.
     حفظ بلا تغيير (رئيسي وsnapshot متطابقين مع الجاي) = صفر كتابة خام،
     فلا audit ولا مزامنة ولا ضوضاء. */
  function persist(full, value, thisArg, fn, args) {
    inFlight[full] = (inFlight[full] || 0) + 1;
    try { return persistInner(full, value, thisArg, fn, args); }
    finally { inFlight[full]--; }
  }
  function persistInner(full, value, thisArg, fn, args) {
    var txt;
    try { txt = JSON.stringify(value); } catch (e) { return fn.apply(thisArg, args); }
    if (txt == null) return fn.apply(thisArg, args); /* undefined: سلوك قديم زي ما هو */
    if (full === DOC_FULL && value === null) { /* reset صريح: الرئيسي وsnapshot معاه */
      var r0 = fn.apply(thisArg, args);
      if (r0 !== false) lsDel(snapKey(full));
      return r0;
    }
    var main = lsGet(full);
    var isCorruptDoc = full === DOC_FULL && value && value.corrupt === true;
    if (isCorruptDoc && main != null && !validRaw(full, main)) {
      info.lastError = 'corrupt-preserved';
      return false; /* ما نكتبش فوق بايتات فاسدة من حالة corrupt */
    }
    var prot = protectedFull(full) && validRaw(full, txt) && !isCorruptDoc;
    var snap = prot ? readSnap(full) : null;
    if (main === txt && (!prot || (snap && snap.st === 'c' && snap.body === txt)))
      return true;
    var prevSnapRaw = prot ? lsGet(snapKey(full)) : null;
    var overCap = prot && txt.length > capFor(full);
    if (overCap) info.capped++;
    if (prot && !overCap && !(snap && snap.st === 'p' && snap.body === txt && snap.base === hash(main || ''))) {
      try { writeSnap(full, 'p', txt, main || ''); }
      catch (e) {
        lsDel(snapKey(full)); /* فضّي القديم وحاول مرة: الكوتا ما تمنعش الحفظ */
        try { writeSnap(full, 'p', txt, main || ''); }
        catch (e2) { info.degraded++; info.lastError = 'snapshot-quota'; }
      }
    }
    var r;
    try { r = fn.apply(thisArg, args); }
    catch (e3) { if (prot) rollbackJournal(full, txt, prevSnapRaw); throw e3; }
    if (r !== false && lsGet(full) === txt) {
      if (prot && overCap) lsDel(snapKey(full)); /* فوق السقف: لا snapshot مضاعف */
      else if (prot) {
        var cur = readSnap(full);
        if (!(cur && cur.st === 'c' && cur.body === txt)) {
          try { writeSnap(full, 'c', txt, main || ''); }
          catch (e4) { if (!cur) { info.degraded++; info.lastError = 'snapshot-quota'; } }
        }
      }
      if (main !== txt) emitChange(full, txt); /* نجاح مؤكد وكتابة حقيقية بس */
      return r === undefined ? true : r;
    }
    /* فشل/رفض/عدم تطابق: الـjournal يرجع لما قبله فالمرفوض ما يتبعثش في قراءة جاية */
    if (prot) rollbackJournal(full, txt, prevSnapRaw);
    return r === undefined ? false : r;
  }
  /* تثبيت snapshot لكل سطح حالي: بيصلح كتابات مباشرة تجاوزت QStore وpending
     معلقة، من غير ما يلمس رئيسي سليم أحدث من snapshot قديم. */
  function flush() {
    info.flushes++;
    if (adapter !== local) return 0;
    var keys = [], fixed = 0, i, full;
    try { for (i = 0; i < localStorage.length; i++) keys.push(localStorage.key(i)); } catch (e) {}
    keys.forEach(function (k) {
      if (!k) return;
      if (/\.snapshot$/.test(k)) { /* رئيسي مفقود وsnapshot موجود: إصلاح */
        var m = k.slice(0, -9);
        if (protectedFull(m) && lsGet(m) == null && readSnap(m)) { recoverRaw(m); fixed++; }
        return;
      }
      if (!protectedFull(k) || inFlight[k]) return;
      var main = lsGet(k);
      if (main == null) return;
      /* مسار سريع (أداء موبايل ضعيف): snapshot ملتزم ومطابق للمحتوى الحالي
         يتعرف من رأس الـenvelope (st+sum قبل body) من غير JSON.parse
         لجسم ممكن يكون مئات الكيلوبايت في كل flush/pagehide.
         أي شكل غير متوقع بيقع للمسار الكامل القديم تحت. */
      var snapRaw = lsGet(snapKey(k));
      if (snapRaw) {
        var head = snapRaw.slice(0, 220);
        var sumM = /"sum":"([^"]+)"/.exec(head);
        if (/"st":"c"/.test(head) && sumM && sumM[1] === hash(main)) return;
      }
      var snap = readSnap(k);
      if (snap && snap.st === 'c' && snap.body === main) return;
      if (snap && snap.st === 'p' && snap.body !== main && snap.base === hash(main)) {
        recoverRaw(k); fixed++; return;
      }
      if (!validRaw(k, main)) { if (snap) { recoverRaw(k); fixed++; } return; }
      if (main.length > capFor(k)) return;
      try { writeSnap(k, 'c', main, ''); fixed++; }
      catch (e2) { info.degraded++; info.lastError = 'snapshot-quota'; }
    });
    return fixed;
  }

  var local = {
    mode: 'local',
    ready: function () { return Promise.resolve(true); },
    get: function (k) {
      var full = NS + '.' + k;
      if (protectedFull(full)) {
        var raw = recoverRaw(full);
        if (raw == null) return null;
        try { return JSON.parse(raw); }
        catch (e) { return full === DOC_FULL ? corruptSentinel() : null; }
      }
      try { var v = lsGet(full); return v ? JSON.parse(v) : null; } catch (e2) { return null; }
    },
    set: function (k, v) { try { localStorage.setItem(NS + '.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) {
      var full = NS + '.' + k, had = lsGet(full) != null;
      lsDel(full); lsDel(snapKey(full));
      if (had) emitChange(full, '');
    }
  };
  var adapter = local;

  /* js__write.js بيستبدل QStore.write/setKv بكتابة مباشرة، وsecurity/sub/
     extras/migrate بيلفّوا فوقها. بدل ما نكسر أي طبقة، بنلتقط كل إسناد
     ونلفّه بالـjournal: الرفض من أي طبقة بيرجع false فيتعمل rollback،
     والتكرار المتداخل بيتلغي بالـdedupe (pending/commit المتطابقين). */
  function journalWrap(kind, fn) {
    if (!fn || fn.__qJournal) return fn;
    var w = function () {
      if (adapter !== local) return fn.apply(this, arguments);
      var full = kind === 'write' ? DOC_FULL : NS + '.kv.' + String(arguments[0]);
      var value = kind === 'write' ? arguments[0] : arguments[1];
      return persist(full, value, this, fn, arguments);
    };
    w.__qJournal = 1;
    return w;
  }
  var writeFn = journalWrap('write', function (doc) {
    if (window.QSub && !window.QSub.allowWrite('data.v1', doc)) { window.QSub.blocked(); return false; }
    return adapter.set(KEY, doc);
  });
  var setKvFn = journalWrap('setKv', function (k, v) {
    if (window.QSub && !window.QSub.allowWrite(k)) { window.QSub.blocked(); return false; }
    return adapter.set('kv.' + k, v);
  });

  window.QStore = {
    get mode() { return adapter.mode; },
    use: function (a) { adapter = a; },
    ready: function () { return adapter.ready(); },
    /* المستند الكامل — للشاشات الحالية */
    read: function () { return adapter.get(KEY); },
    /* جداول — الواجهة اللي الشاشات هتتنقل لها، ومحوّل السحابة بيطبقها بنفس الشكل */
    list: function (table) { var d = adapter.get(KEY) || {}; return d[table] || []; },
    kv: function (k) { return adapter.get('kv.' + k); },
    /* إضافات wave4 (API القديم زي ما هو): تثبيت فوري، كتابة مستند مجرنلة
       بلا بوابات (لعزل الحسابات)، وعدّادات تدهور/استرجاع للتشخيص */
    flush: flush,
    persistDoc: function (doc) {
      if (adapter !== local) return adapter.set(KEY, doc);
      return persist(DOC_FULL, doc, null, function () {
        localStorage.setItem(DOC_FULL, JSON.stringify(doc)); return true;
      }, []);
    },
    persistInfo: function () {
      return { degraded: info.degraded, capped: info.capped, recovered: info.recovered,
        flushes: info.flushes, lastError: info.lastError, docCap: info.docCap, kvCap: info.kvCap };
    }
  };
  Object.defineProperty(window.QStore, 'write', { enumerable: true, configurable: true,
    get: function () { return writeFn; },
    set: function (fn) { writeFn = journalWrap('write', fn); } });
  Object.defineProperty(window.QStore, 'setKv', { enumerable: true, configurable: true,
    get: function () { return setKvFn; },
    set: function (fn) { setKvFn = journalWrap('setKv', fn); } });

  /* إغلاق/تبديل تطبيق على الموبايل: تثبيت snapshot لآخر حالة قبل ما الصفحة تموت */
  try { if (window.addEventListener) window.addEventListener('pagehide', flush); } catch (e) {}
  try {
    if (typeof document !== 'undefined' && document.addEventListener)
      document.addEventListener('visibilitychange', function () {
        if (document.visibilityState === 'hidden') flush();
      });
  } catch (e2) {}
})();

/* اليوم بتوقيت الجهاز — مش UTC. عميل بيبيع 12:30 بالليل لازم يتحسب على نفس اليوم اللي هو شايفه */
(function () {
  window.QDay = {
    /* يوم محلي من أي توقيت: ISO مخزّن UTC، فـslice(0,10) بيغلط بعد نص الليل (origin) */
    local: function (ts) {
      var d = ts ? new Date(ts) : new Date();
      if (isNaN(d.getTime())) return String(ts == null ? '' : ts).slice(0, 10);
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    },
    iso: function (d) {
      var x = d ? new Date(d) : new Date();
      if (!isFinite(x.getTime())) x = new Date();
      return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
    }
  };
})();

/* تاريخ عربي موحّد: 17 ديسمبر 2026 — ممنوع صيغة رقمية أو AM/PM في أي شاشة */
(function () {
  var M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var W = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  function d(iso) {
    if (!iso) return '—';
    var t = String(iso);
    var dt = new Date(t.length === 10 ? t + 'T00:00:00' : t);
    if (isNaN(dt.getTime())) return t;
    return dt.getDate() + ' ' + M[dt.getMonth()] + ' ' + dt.getFullYear();
  }
  function wd(iso) { var dt = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso); return isNaN(dt.getTime()) ? '' : W[dt.getDay()]; }
  function tm(iso) { var dt = new Date(iso); if (isNaN(dt.getTime())) return ''; var h = dt.getHours(), m = dt.getMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
  function dt(iso) { return d(iso) + ' — ' + tm(iso); }
  /* فك تاريخ مكتوب: 17 ديسمبر 2026 أو 2026-12-17 أو 17/12/2026 */
  function parse(v) {
    var t = String(v == null ? '' : v).trim();
    if (!t) return null;
    var iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]).toISOString();
    var sl = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (sl) return new Date(+sl[3], +sl[2] - 1, +sl[1]).toISOString();
    var dm = t.match(/^(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})$/);
    if (dm) { var idx = M.indexOf(dm[2]); if (idx > -1) return new Date(+dm[3], idx, +dm[1]).toISOString(); }
    var dd = new Date(t);
    return isNaN(dd.getTime()) ? null : dd.toISOString();
  }
  window.QAr = { date: d, weekday: wd, time: tm, dateTime: dt, parse: parse };
})();
