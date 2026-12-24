/* QARAR 2 — المزامنة السحابية (Cloudflare D1)
   التطبيق بيفضل شغال أوفلاين زي ما هو. كل تغيير بيتسجل في طابور،
   ولما النت يرجع بيتبعت للسيرفر، وأي تغيير من جهاز تاني بينزل هنا لوحده.
   الدمج على مستوى السجل الواحد (كل فاتورة/صنف/موظف لوحده) مش الملف كله. */
(function () {
  'use strict';

  var NS = 'qarar2.';
  var API = 'https://qarar-sync.fahdahmed1236h.workers.dev';
  /* النسخة بتتقرا وقت الطلب مش وقت التحميل: ملف النسخة ممكن يتحمّل بعد السكربت ده */
  function editionNow() { try { return (window.QEDITION === 'family') ? 'family' : 'public'; } catch (e) { return 'public'; } }
  var KCFG = 'qarar2.sync.cfg';
  var KMETA = 'qarar2.sync.meta';
  var KOUT = 'qarar2.sync.out';
  var KPRE = 'qarar2.sync.prejoin';
  var KDEV = 'qarar2.sync.dev';

  /* مفاتيح بتاعة الجهاز نفسه (سجلات، ترخيص، كاش) — مش بتتزامن.
     اللي بيتزامن: الفواتير، الأصناف، العملاء، المصروفات، الخزنة، الرواتب، الموظفين، الإعدادات. */
  /* acct./data.v1.acct./archive. = أرشيفات حسابات a26 والقديمة: رفعها كان
     بيبعت بيانات حسابات تانية كاملة لمتجر السحابة عند الترقية من a26 */
  var DENY = ['session', 'idsession', 'theme', 'nav.', 'sync.', 'backup', 'snapshot',
    'acct.', 'data.v1.acct.', 'archive.', 'scope.',
    'migrated', 'setup.', 'fixdigits', 'media.report', 'clock.', 'lastplan', 'brief',
    'prejoin', 'ids.v1', 'audit', 'security', 'license', 'sub.', 'extras', 'migrate',
    'cmdlog', 'wizard', 'typeperms', 'report', 'democleared', 'refresh', 'catalog.index',
    'log.', 'device', 'tokens', 'pin', 'session.'];

  var origSet = Storage.prototype.setItem;
  var origRemove = Storage.prototype.removeItem;
  var origGet = Storage.prototype.getItem;

  var booted = false, applying = false, syncing = false, again = false;
  var suspended = false; /* تبديل حساب: لا كتابة ولا مزامنة لحد ما حالة الحساب الجديد تتحمل */
  var shadow = {};          /* key -> {path: json} */
  var cfg = null, meta = { rev: 0, last: 0 }, out = [];
  var lastRoute = 'hub', pendingRefresh = 0, syncTimer = null, dirtyTimer = null, refreshTimer = null;
  var lastErr = '';
  var retryTimer = null, retryAttempt = 0, nextRetryAt = 0, lastFailAt = 0;
  var syncStartedAt = 0, shadowHash = {}, paintTimer = null, lastConflicts = 0;
  var RETRY_DELAYS = [5000, 15000, 45000, 120000, 120000, 120000];
  /* عدّاد جيل الحساب: يزيد مع كل تبديل حساب/إعادة تحميل حالة (واستبدال cfg بربط جديد).
     كل عملية async بتلتقط جيلها عند البدء وتتحقق منه قبل أي كتابة/تطبيق/حفظ؛
     نتيجة جيل قديم بتتهمل كاملة. من غيره، callback مزامنة A الطايرة (لحد مهلة
     fetch ٢٠ ثانية) كان بيشتغل على حالة B: خطأ auth يمسح توكن B ويحفظه، والنجاح
     يقصّ طابور B بعدد دفعة A ويطبق صفوف A على سطحه ويحفظ rev/ent بتوع A تحته. */
  var generation = 0;
  var syncOwner = null; /* هوية المزامنة الجارية: اكتمال نتيجة قديمة ما يصفّرش علم مزامنة B */
  function bumpGeneration() {
    generation++;
    /* المزامنة الطايرة من الجيل السابق بقت مهملة: حرّر العلم عشان مزامنة
       الحساب الجديد تبدأ فورًا بدل ما تستنى مهلة الطلب القديم، وصفّر
       applying عشان كتابات الحساب الجديد تتسجل في الطابور عادي. */
    syncing = false; syncOwner = null; again = false; applying = false;
    pendingRefresh = 0; /* تحديث معلّق من حساب سابق ما يرسمش فوق حساب جديد */
    if (refreshTimer) { clearInterval(refreshTimer); refreshTimer = null; }
    if (dirtyTimer) { clearTimeout(dirtyTimer); dirtyTimer = null; }
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    retryAttempt = 0; nextRetryAt = 0;
    return generation;
  }

  /* ---------- أدوات ---------- */
  function lsGet(k) { try { return origGet.call(localStorage, k); } catch (e) { return null; } }
  function lsSet(k, v) { try { origSet.call(localStorage, k, v); return true; } catch (e) { return false; } }
  function lsDel(k) { try { origRemove.call(localStorage, k); } catch (e) {} }
  function now() { return Date.now(); }
  function devId() {
    var d = lsGet(KDEV);
    if (!d) { d = 'd' + Math.random().toString(36).slice(2, 8) + now().toString(36).slice(-4); lsSet(KDEV, d); }
    return d;
  }
  function jp(s) { try { return JSON.parse(s); } catch (e) { return null; } }

  function isSynced(k) {
    if (k.indexOf(NS) !== 0) return false;
    var tail = k.slice(NS.length);
    var t = tail.indexOf('kv.') === 0 ? tail.slice(3) : tail;
    t = t.toLowerCase();
    for (var i = 0; i < DENY.length; i++) {
      var d = DENY[i];
      if (t === d || t.indexOf(d) === 0 || t.indexOf('.' + d) >= 0) return false;
    }
    return true;
  }
  function syncedKeys() {
    var a = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && isSynced(k)) a.push(k);
      }
    } catch (e) {}
    return a;
  }

  /* ---------- تفكيك المستند لسجلات ---------- */
  function recId(el) {
    if (!el || typeof el !== 'object' || Array.isArray(el)) return null;
    var c = ['id', 'key', 'code', 'sku', 'barcode', 'phone', 'no'];
    for (var i = 0; i < c.length; i++) {
      var v = el[c[i]];
      if (v !== undefined && v !== null && String(v) !== '') return String(v);
    }
    return null;
  }
  function collect(prefix, arr, out, types) {
    types[prefix] = 'a';
    for (var i = 0; i < arr.length; i++) {
      var el = arr[i], id = recId(el);
      out[prefix + '/' + (id !== null ? id : '#i' + i)] = JSON.stringify(el === undefined ? null : el);
    }
  }
  /* بيرجّع {v: {مسار: json}, t: {اسم-المجموعة: 'a'|'o'}} — النوع مهم عشان الجهاز التاني يعرف
     يعمل مصفوفة ولا كائن لما المجموعة نفسها مش موجودة عنده */
  function flatten(raw) {
    var out = {}, types = {}, v = jp(raw);
    if (v === null || typeof v !== 'object') { out[''] = JSON.stringify(v); return { v: out, t: types }; }
    if (Array.isArray(v)) { collect('', v, out, types); return { v: out, t: types }; }
    for (var k in v) {
      if (!Object.prototype.hasOwnProperty.call(v, k)) continue;
      var x = v[k];
      if (Array.isArray(x)) collect(k, x, out, types);
      else if (x && typeof x === 'object') {
        types[k] = 'o';
        for (var kk in x) if (Object.prototype.hasOwnProperty.call(x, kk)) out[k + '/' + kk] = JSON.stringify(x[kk]);
      } else out[k] = JSON.stringify(x === undefined ? null : x);
    }
    return { v: out, t: types };
  }
  function contOf(path) { var i = path.indexOf('/'); return i < 0 ? '' : path.slice(0, i); }

  /* ---------- الطابور ---------- */
  function saveOut() { lsSet(KOUT, JSON.stringify(out)); }
  function saveCfg() { return cfg ? lsSet(KCFG, JSON.stringify(cfg)) : false; }
  function sessionEmail() {
    try { var s = jp(lsGet('qarar2.session')); return s && s.email ? String(s.email) : ''; } catch (e) { return ''; }
  }
  /* تبديل حساب على نفس المتصفح: وقف فوري (الذاكرة فيها cfg الحساب السابق،
     وأي كتابة أثناء النقل كانت هتتزامن لمتجره أو تجيب توست «جهاز تاني» كاذب)،
     وبعد النقل إعادة تحميل cfg/meta/out من مخزن الحساب الجديد وحده. */
  function accountSwitchStart() {
    suspended = true;
    bumpGeneration(); /* أي طلب طاير من الحساب السابق نتيجته مهملة من اللحظة دي */
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
  }
  /* cfg a26 ما كانش فيه ownerEmail: نسبته من مالك مستند السطح. cfg سطح
     A ما يشتغلش تحت جلسة B لو العزل فشل/لسه ما جرى، وcfg صاحب السطح
     بياخد ownerEmail مرة واحدة ويثبت. */
  function cfgOwnerGuard(em) {
    if (!cfg || !em) return;
    if (cfg.ownerEmail) { if (cfg.ownerEmail !== em) cfg = null; return; }
    var hint = '';
    try {
      var d = jp(lsGet('qarar2.data.v1'));
      hint = String((d && ((d.profile && d.profile.ownerEmail) || d.owner)) || '').toLowerCase();
    } catch (e) {}
    if (hint && hint !== String(em).toLowerCase()) cfg = null;
    else if (hint) { cfg.ownerEmail = hint; saveCfg(); }
  }
  function reloadAccountState(email) {
    bumpGeneration(); /* إعادة تحميل حالة = جيل جديد حتى لو نفس الحساب */
    cfg = jp(lsGet(KCFG));
    /* الإيميل بييجي صراحة من العزل: وقت التبديل الجلسة لسه بتاعة اللي قبله،
       فالاعتماد عليها كان بيصفّر cfg الداخل أو يسيب cfg غيره شغال. */
    var em = email || sessionEmail();
    cfgOwnerGuard(em); /* cfg حساب تاني: لا مزامنة ولا توست */
    meta = jp(lsGet(KMETA)) || { rev: 0, last: 0 };
    out = jp(lsGet(KOUT)) || []; if (!Array.isArray(out)) out = [];
    shadow = {};
    var keys = syncedKeys();
    for (var i = 0; i < keys.length; i++) shadow[keys[i]] = flatten(lsGet(keys[i]));
    lastErr = ''; suspended = false; paint();
    var gen = generation;
    if (cfg && cfg.token) setTimeout(function () { if (gen === generation) syncNow(); }, 1500);
    return state();
  }
  function saveMeta() { lsSet(KMETA, JSON.stringify(meta)); }
  var seqN = 0;
  /* مفتاح عدم تكرار لكل عملية: بيتحفظ مع العملية في الطابور، فإعادة
     المحاولة بعد فقد الرد بتبعت نفس oid حرفيًا والسيرفر يقدر يرفض
     التكرار بدل ما يطبق البيع مرتين. seqN لوحده كان بيتصفّر مع reload. */
  function newOid() {
    return devId() + '-' + now().toString(36) + '-' + (++seqN).toString(36) +
      '-' + Math.random().toString(36).slice(2, 8);
  }
  function idemOf(ops, since) {
    var h = 0x811c9dc5, str = String(since || 0) + '|' +
      ops.map(function (o) { return o.oid || ''; }).join(',');
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0;
    }
    return 'idem-' + h.toString(36) + '-' + ops.length;
  }
  function push(k, p, jsonVal, del, t) {
    var op = { k: k.slice(NS.length), p: p, ts: now(), n: (++seqN), oid: newOid() };
    if (del) op.d = 1; else op.v = jp(jsonVal);
    if (t) op.t = t;
    out.push(op);
  }
  function collapse() {
    /* طابور كبير: ابعت صورة كاملة بدل آلاف العمليات — بس عمليات الحذف
       المعلّقة ما تضيعش: سجل اتحذف محليًا ومش موجود في الصورة، من غير
       عملية حذفه كان بيرجع من السيرفر/جهاز تاني (origin). الحذف بيحتفظ
       بـoid الأصلي فإعادة الإرسال idempotent. */
    var dels = out.filter(function (op) { return op && op.d; });
    out = [];
    var keys = syncedKeys(), present = {};
    for (var i = 0; i < keys.length; i++) {
      var flat = flatten(lsGet(keys[i])), v = flat.v;
      for (var p in v) if (Object.prototype.hasOwnProperty.call(v, p)) {
        push(keys[i], p, v[p], false, flat.t[contOf(p)]);
        present[keys[i].slice(NS.length) + '|' + p] = 1;
      }
    }
    dels.forEach(function (op) { if (!present[op.k + '|' + op.p]) out.push(op); });
    saveOut();
  }
  function snapshotRows() {
    var rows = [], keys = syncedKeys();
    for (var i = 0; i < keys.length; i++) {
      var flat = flatten(lsGet(keys[i])), v = flat.v;
      for (var p in v) if (Object.prototype.hasOwnProperty.call(v, p)) {
        rows.push({ k: keys[i].slice(NS.length), p: p, v: jp(v[p]), ts: now(), n: (++seqN), oid: newOid(), t: flat.t[contOf(p)] || '' });
      }
    }
    return rows;
  }
  /* رفع كل البيانات مرة واحدة لسيرفر (أول ربط) */
  function pushSnapshot(cb) {
    var gen = generation;
    var rows = snapshotRows();
    if (!rows.length) { if (cb) cb(null, 0); return; }
    var chunk = 1500, sent = 0;
    (function next() {
      if (gen !== generation) { if (cb) cb('stale'); return; }
      var part = rows.slice(sent, sent + chunk);
      if (!part.length) { out = []; saveOut(); if (cb) cb(null, rows.length); return; }
      api('/api/snapshot', { rows: part, dev: devId(), first: sent === 0, idem: idemOf(part, sent) }, function (err, r) {
        if (gen !== generation) { if (cb) cb('stale'); return; } /* لا meta ولا تصفير طابور حساب تاني */
        if (err || !r || !r.ok) { if (cb) cb((r && r.message) || 'الرفع وقف'); return; }
        sent += part.length;
        meta.rev = r.rev || meta.rev;
        meta.last = now();
        saveMeta();
        next();
      });
    })();
  }

  function emitData(key) {
    /* كتابات مباشرة على localStorage بتتجاوز QStore: نفس إشارة
       qarar:data عشان الشاشة المفتوحة تتحدث (الشل بيجمّع ويفلتر). */
    try {
      var ev;
      try { ev = new CustomEvent('qarar:data', { detail: { key: key, at: now() } }); }
      catch (e) { ev = new Event('qarar:data'); ev.detail = { key: key, at: now() }; }
      window.dispatchEvent(ev);
    } catch (e2) {}
  }
  function rawHash(raw) {
    var h = 0x811c9dc5, str = String(raw == null ? '' : raw);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(36) + ':' + str.length;
  }
  function onWrite(key, raw) {
    if (!booted || applying || suspended || !isSynced(key)) return;
    /* أداء: كتابة بنفس المحتوى (حفظ متكرر من الشاشات) ما تتفككش
       flatten كامل (parse + stringify لكل سجل) على موبايل ضعيف. */
    var rh = rawHash(raw);
    if (shadowHash[key] === rh) return;
    shadowHash[key] = rh;
    var prev = shadow[key];
    var next = flatten(raw);
    if (!prev) {
      shadow[key] = next;
      /* مفتاح اتولد بعد الإقلاع (أول فاتورة مثلًا): نسخته الأولى تغيير حقيقي
         لازم يتطابور، مش أساس صامت — الأساس الصامت كان بيخلي أول سجل
         ما يوصلش السيرفر أبدًا واللي بعده بس يوصل. بلا توكن: createShop
         بيرفع snapshot كامل وقت الربط فلا طابور دلوقتي. */
      if (cfg && cfg.token) {
        var pushed = false;
        for (var p0 in next.v) if (Object.prototype.hasOwnProperty.call(next.v, p0)) {
          push(key, p0, next.v[p0], false, next.t[contOf(p0)]); pushed = true;
        }
        if (pushed) { if (out.length > 800) collapse(); else saveOut(); schedule(); }
      }
      emitData(key);
      return;
    }
    var p, changed = false, a = next.v, b = prev.v;
    /* بلا إعداد مزامنة أصلًا: مفيش طابور يتراكم على الجهاز على الفاضي
       (كان بيكبر لحد collapse وبيبان «معلّق» كذبًا) — أول ربط بيرفع
       snapshot كامل. cfg موجود بلا توكن (جلسة انتهت) يفضل يطابور. */
    for (p in a) {
      if (!Object.prototype.hasOwnProperty.call(a, p)) continue;
      if (b[p] !== a[p]) { if (cfg) push(key, p, a[p], false, next.t[contOf(p)]); changed = true; }
    }
    for (p in b) {
      if (!Object.prototype.hasOwnProperty.call(b, p)) continue;
      if (!(p in a)) { if (cfg) push(key, p, null, true, prev.t[contOf(p)]); changed = true; }
    }
    shadow[key] = next;
    if (changed) {
      if (out.length > 800) collapse(); else saveOut();
      schedule(); emitData(key);
    }
  }
  function onRemove(key) {
    if (!booted || applying || suspended || !isSynced(key)) return;
    var prev = shadow[key];
    if (!prev) return;
    if (cfg) for (var p in prev.v) if (Object.prototype.hasOwnProperty.call(prev.v, p)) push(key, p, null, true, prev.t[contOf(p)]);
    delete shadow[key];
    delete shadowHash[key];
    saveOut();
    schedule();
    emitData(key);
  }

  /* ---------- السيرفر ---------- */
  function api(path, payload, cb) {
    var ctl = null, timer = null, done = false;
    /* watchdog: الرد بيوصل مرة واحدة بس، والمهلة بتحرر القفل حتى لو
       fetch علّق وتجاهل abort — مفيش sync عالق busy لحد reload. */
    function finish(err, r) {
      if (done) return; done = true;
      if (timer) clearTimeout(timer);
      cb(err, r);
    }
    try { ctl = new AbortController(); } catch (e) {}
    timer = setTimeout(function () {
      try { if (ctl) ctl.abort(); } catch (e) {}
      finish(new Error('الطلب خد وقت طويل واتقطع (مهلة 20 ثانية)'));
    }, 20000);
    var opt = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {})
    };
    if (cfg && cfg.token) opt.headers.authorization = 'Bearer ' + cfg.token;
    if (payload && payload.idem) opt.headers['x-idempotency-key'] = payload.idem;
    if (ctl) opt.signal = ctl.signal;
    fetch(API + path, opt).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) {}
        var status = r.status || 0;
        /* حالة HTTP صريحة: 500 بجسم JSON فيه ok:true أو 401 من غير
           error كانوا بيعدّوا كنجاح/خطأ عام. أي status >= 400 فشل
           برسالة عربية، ومفيش نجاح مزامنة قبل تأكيد سليم فعلًا. */
        if (status >= 400) {
          var msg = (j && j.message) || (
            status === 401 || status === 403
              ? 'انتهت جلسة المزامنة — اربط الجهاز تاني بكود المتجر وكلمة سره'
              : status === 404 ? 'خدمة المزامنة مش موجودة على العنوان ده (404)'
              : status === 429 ? 'طلبات مزامنة كتير — هنستنى ونعيد لوحدنا'
              : status >= 500 ? 'السيرفر عنده عطل دلوقتي (' + status + ') — بياناتك محفوظة على الجهاز والمزامنة هتعيد لوحدها'
              : 'السيرفر رفض طلب المزامنة (' + status + ')');
          finish(null, { ok: false, status: status,
            error: (j && j.error) || (status === 401 || status === 403 ? 'auth' : 'http_' + status),
            message: msg, ent: j && j.ent });
          return;
        }
        finish(null, j || { ok: false, error: 'bad_response' });
      });
    }).catch(function (e) { finish(e || new Error('net')); });
  }
  function friendlyErr(err, r) {
    if (r && r.message) return r.message;
    if (r && r.error === 'bad_response') return 'السيرفر رد رد مش مفهوم (ممكن عطل 500)';
    var m = String((err && err.message) || err || '');
    if (/مهلة/.test(m)) return m;
    if (typeof navigator !== 'undefined' && navigator.onLine === false)
      return 'إنت أوفلاين دلوقتي — الشغل محفوظ على الجهاز وهيزامن أول ما النت يرجع';
    if (/failed to fetch|networkerror|load failed|abort/i.test(m)) return 'مفيش اتصال بالسيرفر دلوقتي';
    return m || 'مفيش نت';
  }
  /* إعادة محاولة تلقائية backoff محدودة: 5/15/45/120 ثانية ×6 ثم وقوف
     صريح لحد زرار «زامن الآن» أو كتابة جديدة. لا إعادة مع auth/نسخة غلط. */
  function scheduleRetry(gen) {
    if (retryTimer) clearTimeout(retryTimer);
    if (retryAttempt >= RETRY_DELAYS.length) { nextRetryAt = 0; paint(); return; }
    var delay = RETRY_DELAYS[retryAttempt++];
    nextRetryAt = now() + delay;
    retryTimer = setTimeout(function () {
      retryTimer = null; nextRetryAt = 0;
      if (gen === generation && !suspended && cfg && cfg.token) syncNow();
    }, delay);
    paint();
  }

  /* ---------- تطبيق اللي جاي من السيرفر ---------- */
  function idxOf(arr, id) {
    for (var i = 0; i < arr.length; i++) {
      if (recId(arr[i]) === id) return i;
      if (id.indexOf('#i') === 0 && i === parseInt(id.slice(2), 10)) return i;
    }
    return -1;
  }
  function applyRow(row) {
    /* مالك المستند هوية جهاز/حساب محلي، مش بيانات متجر: صف owner أو
       profile/ownerEmail جاي من جهاز حسابه مختلف كان بيقلب مالك السطح،
       فالعزل عند الإقلاع اللي بعده ينقل المحل كله لخزنة الحساب التاني
       ويرجع بالحالي فاضي (نفس علة adoptDoc في origin، بصيغة profile). */
    if (row.k === 'data.v1' && (row.p === 'owner' || row.p === 'profile/ownerEmail')) {
      var me = sessionEmail();
      if (me && String(row.v || '').toLowerCase() !== me) return 0;
      if (!me) return 0; /* بلا جلسة مالك: ما نكتبش مالك غريب على السطح */
    }
    var key = NS + row.k;
    var raw = lsGet(key);
    var doc = raw ? jp(raw) : null;
    if (!doc || typeof doc !== 'object') doc = {};
    if (key === 'qarar2.data.v1') {
      /* المستند الرئيسي يفضل سليم الشكل أثناء التنزيل نفسه: أي قراءة في النص
         (إعادة رسم/إقلاع بعد قطع) ما تشوفش مستندًا ناقص المصفوفات فيتقرأ تالف */
      for (var ai = 0; ai < (DOC_ARRAYS || []).length; ai++)
        if (!Array.isArray(doc[DOC_ARRAYS[ai]])) doc[DOC_ARRAYS[ai]] = [];
      if (!doc.profile || typeof doc.profile !== 'object') doc.profile = {};
    }
    var parts = String(row.p).split('/');
    if (parts.length > 2) parts = [parts[0], parts.slice(1).join('/')]; /* id فيه / ما يتقطعش */
    var changed = 0;
    if (parts.length === 1) {
      var f = parts[0];
      if (row.d) { if (Object.prototype.hasOwnProperty.call(doc, f)) { delete doc[f]; changed++; } }
      else if (JSON.stringify(doc[f]) !== JSON.stringify(row.v)) { doc[f] = row.v; changed++; }
    } else {
      var c = parts[0], id = parts[1], arr = doc[c];
      if (Array.isArray(arr)) {
        var i = idxOf(arr, id);
        if (row.d) { if (i >= 0) { arr.splice(i, 1); changed++; } }
        else if (i >= 0) { if (JSON.stringify(arr[i]) !== JSON.stringify(row.v)) { arr[i] = row.v; changed++; } }
        else { arr.push(row.v); changed++; }
      } else if (arr && typeof arr === 'object') {
        if (row.d) { if (Object.prototype.hasOwnProperty.call(arr, id)) { delete arr[id]; changed++; } }
        else if (JSON.stringify(arr[id]) !== JSON.stringify(row.v)) { arr[id] = row.v; changed++; }
      } else if (!row.d) {
        if (row.t === 'o') { doc[c] = {}; doc[c][id] = row.v; }
        else doc[c] = [row.v];
        changed++;
      }
    }
    if (changed) {
      var wasApplying = applying;
      applying = true;
      try { lsSet(key, JSON.stringify(doc)); } finally { applying = wasApplying; }
      shadow[key] = flatten(JSON.stringify(doc));
    }
    return changed;
  }

  /* ---------- الاشتراك: حكم السيرفر بيتحفظ هنا ---------- */
  function saveEnt(ent) {
    try {
      if (!ent) return;
      lsSet('qarar2.kv.sub.server', JSON.stringify({
        plan: ent.plan || 'trial', active: !!ent.active, expiresAt: Number(ent.expiresAt) || 0,
        edition: ent.edition || 'public', at: now()
      }));
    } catch (e) {}
  }
  function activateKey(key, cb) {
    var gen = generation;
    api('/api/sub/activate', { key: key }, function (err, r) {
      if (gen !== generation) { if (cb) cb('stale'); return; } /* ent حساب سابق ما يتحفظش تحت الجديد */
      if (err || !r || !r.ok) { if (cb) cb((r && r.message) || 'المفتاح مش مقبول'); return; }
      saveEnt(r.ent);
      paint();
      if (cb) cb(null, r.ent);
    });
  }

  /* ---------- المزامنة ---------- */
  /* أي مفتاح ناقص في مستند البيانات بيتكمّل بمصفوفة فاضية — عشان جهاز جديد
     ينزّل بيانات متجر فيه صنف واحد ما يقعش في الشاشات (metrics بتقرأ customers/orders/items) */
  var DOC_KEY = 'qarar2.data.v1';
  var DOC_ARRAYS = ['items', 'orders', 'suppliers', 'customers', 'expenses', 'projects', 'team', 'branches'];
  function normalizeDoc() {
    try {
      var raw = lsGet(DOC_KEY);
      if (!raw) return false;
      var d = (typeof raw === 'string') ? JSON.parse(raw) : raw;
      if (!d || typeof d !== 'object') return false;
      var changed = false, i;
      for (i = 0; i < DOC_ARRAYS.length; i++) {
        if (!Array.isArray(d[DOC_ARRAYS[i]])) { d[DOC_ARRAYS[i]] = []; changed = true; }
      }
      if (!d.profile || typeof d.profile !== 'object') { d.profile = {}; changed = true; }
      if (changed) lsSet(DOC_KEY, JSON.stringify(d));
      return changed;
    } catch (e) { return false; }
  }

  /* watchdog ثانٍ بعد مهلة api: لو علم syncing علق لأي سبب (callback رمى،
     مؤقت اتجمد في تاب نايمة) بيتحرر بعد 22 ثانية وبيتجدول retry —
     البيع المحلي عمره ما يستنى قفل مزامنة ميت. */
  function checkWatchdog() {
    if (!syncing || !syncStartedAt || now() - syncStartedAt < 22000) return false;
    syncing = false; syncOwner = null; syncStartedAt = 0;
    lastErr = 'المزامنة علّقت واتحررت لوحدها — هنعيد المحاولة، والبيع المحلي شغال';
    lastFailAt = now();
    scheduleRetry(generation);
    paint();
    return true;
  }
  function syncNow(cb) {
    if (suspended || !cfg || !cfg.token) { if (cb) cb('nosetup'); return; }
    if (syncing && !checkWatchdog()) { again = true; if (cb) cb('busy'); return; }
    syncing = true;
    syncStartedAt = now();
    paintSoon(); /* مؤشر «بيزامن… مستني تأكيد» يظهر في شاشة البيع فورًا */
    var gen = generation, owner = {};
    syncOwner = owner;
    var batch = out.slice(0, 200);
    /* عمليات قديمة من قبل oid: بتاخد مفتاحها وبيتحفظ قبل الإرسال،
       فأي retry بعد كده بيبعت نفس المفتاح مش مفتاح جديد. */
    var assigned = false;
    batch.forEach(function (op) { if (!op.oid) { op.oid = newOid(); assigned = true; } });
    if (assigned) saveOut();
    api('/api/sync', { since: meta.rev || 0, ops: batch, dev: devId(), edition: editionNow(), idem: idemOf(batch, meta.rev || 0) }, function (err, r) {
      /* جيل قديم (حصل تبديل/إعادة تحميل والطلب طاير): إهمال كامل بلا أي أثر —
         لا مسح توكن، لا قصّ طابور، لا تطبيق صفوف، لا حفظ rev/ent، لا توست،
         ولا تصفير syncing/again بتوع مزامنة الحساب الحالي. */
      if (gen !== generation) { if (cb) cb('stale'); return; }
      if (syncOwner === owner) { syncing = false; syncOwner = null; syncStartedAt = 0; }
      if (err || !r || !r.ok) {
        lastErr = friendlyErr(err, r);
        lastFailAt = now();
        if (r && r.error === 'auth') { cfg.token = ''; saveCfg(); }
        if (r && r.error === 'edition_mismatch') { lastErr = 'المتجر ده على النسخة التانية'; }
        if (r && r.ent) saveEnt(r.ent);
        /* القفل اتحرر فوق (syncing=false) قبل أي حاجة: البيع المحلي شغال،
           والطابور ثابت، وإعادة المحاولة لوحدها بالـbackoff. */
        if (r && (r.error === 'auth' || r.error === 'edition_mismatch')) {
          /* جلسة منتهية/نسخة غلط: إلغاء أي إعادة مجدولة من فشل سابق،
             وإلا المؤشر يعدّ بإعادة تلقائية عمرها ما هتحصل بنجاح */
          if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
          nextRetryAt = 0;
        } else scheduleRetry(gen);
        paint();
        if (cb) cb(lastErr);
        return;
      }
      lastErr = ''; retryAttempt = 0; nextRetryAt = 0;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      if (r.ent) saveEnt(r.ent);
      if (r.blocked === 'expired') lastErr = 'الاشتراك منتهي — المزامنة موقوفة';
      if (batch.length) {
        /* بنشيل اللي اتأكد بس بمفتاح oid: قصّ أول N كان بيمسح عمليات
           جديدة لو collapse أعاد بناء الطابور والطلب طاير (origin ack-by-id) */
        var ack = {};
        batch.forEach(function (op) { if (op.oid) ack[op.oid] = 1; });
        var beforeAck = out.length;
        out = out.filter(function (op) { return !(op && op.oid && ack[op.oid]); });
        meta.sent = (Number(meta.sent) || 0) + (beforeAck - out.length);
        saveOut();
      }
      var changed = 0;
      var rows = r.rows || [];
      /* سجل لسه رافعينه في نفس الطلب: نسختنا هي الأحدث عند السيرفر،
         فمنطبقش نسخة أقدم جاية من جهاز تاني فوقها (كانت بتفرّق الجهازين بعد تعارض) */
      var justPushed = {};
      for (var j = 0; j < batch.length; j++)
        justPushed[batch[j].k + '|' + batch[j].p] = batch[j];
      /* مسارات لسه معلّقة في الطابور (اتضافت والطلب طاير أو بعد الدفعة):
         صف سيرفر أقدم ما يكتبش فوق تعديل محلي لسه ما اترفعش (origin
         pendingPaths) — المعلّق هيترفع ويكسب، والاختلاف بيتحسب تعارضًا معلنًا */
      var pendingByPath = {};
      out.forEach(function (op) { if (op) pendingByPath[op.k + '|' + op.p] = op; });
      var localConflicts = 0;
      for (var i = 0; i < rows.length; i++) {
        var mine = justPushed[rows[i].k + '|' + rows[i].p] || pendingByPath[rows[i].k + '|' + rows[i].p];
        if (mine) {
          /* نفس السجل اتعدل على جهازين: نسختنا اللي اترفعت دلوقتي هي
             اللي كسبت عند السيرفر، بس ده تعارض معلن مش دمج صامت —
             بيتحسب وبيتقال للمستخدم. نسخة مطابقة = إعادة إرسال idempotent. */
          var same = (!!mine.d === !!rows[i].d) &&
            (mine.d || JSON.stringify(mine.v) === JSON.stringify(rows[i].v));
          if (!same) localConflicts++;
          continue;
        }
        changed += applyRow(rows[i]);
      }
      meta.rev = r.more ? (r.cursor || meta.rev) : (r.rev || meta.rev);
      meta.last = now();
      lastConflicts = localConflicts;
      meta.conflicts = Math.max(r.conflicts || 0, localConflicts); /* السيرفر بيعدّها أصلًا: max يمنع العدّ المزدوج ويغطي سيرفر ما بيبلّغش */
      if (localConflicts) {
        try {
          if (window.QUI && window.QUI.toast)
            window.QUI.toast('تعارض في ' + localConflicts + ' سجل اتعدل على جهازين — نسخة الجهاز ده هي اللي اترفعت واتسجل التعارض في شاشة المزامنة', 6000);
        } catch (e) {}
      }
      saveMeta();
      normalizeDoc();
      if (changed) notify(changed);
      paint();
      if (out.length || r.more) {
        setTimeout(function () { if (gen === generation) syncNow(); }, 250);
        /* جزئي مش نجاح كامل: لسه فيه طابور/صفحات ما اتأكدتش */
        if (cb) cb(null, { partial: true, more: !!r.more, queue: out.length });
        return;
      }
      if (again) { again = false; setTimeout(function () { if (gen === generation) syncNow(); }, 300); }
      if (cb) cb(null, r);
    });
  }
  function paintSoon() {
    if (paintTimer) return;
    paintTimer = setTimeout(function () { paintTimer = null; paint(); }, 120);
  }
  function schedule() {
    if (suspended || !cfg || !cfg.token) return;
    if (retryAttempt >= RETRY_DELAYS.length) retryAttempt = 0; /* كتابة جديدة = محاولة جديدة */
    paintSoon(); /* عدد المعلّق يظهر على الشريط وشاشة البيع من غير رسم مع كل كتابة */
    if (dirtyTimer) clearTimeout(dirtyTimer);
    var gen = generation;
    dirtyTimer = setTimeout(function () { dirtyTimer = null; if (gen === generation) syncNow(); }, 1500);
  }

  /* ---------- إشعار الشاشة ---------- */
  /* نموذج مفتوح (مودال تعديل صنف/معالج إعداد) أو كتابة جارية: البيانات الواردة
     بتتطبق على المخزن عادي، بس إعادة الرسم بتتأجل لحد ما النموذج يقفل —
     الرسم فوق النموذج كان بيضيّع سياق التحرير ويرجع بالداشبورد فوقه.
     فحص التركيز لوحده مكانش كفاية: التركيز على زرار جوه النموذج مش INPUT. */
  function editOpen() {
    /* wave5: مجرد تركيز في بحث/حقل ما بقاش يجمّد الشاشة — إعادة الرسم
       الآمنة في الشل بتحفظ المسودة والتركيز والمؤشر. التأجيل للمودال/
       المعالج بس، لأن الرسم فوقه كان بيضيّع سياق التحرير فعلًا. */
    try {
      /* .qm-back مضيف دائم مخفي وفارغ: وجوده وحده مش مودال مفتوح،
         واعتباره كده كان بيعلّق تحديث الشاشة بعد المزامنة للأبد. */
      var els = document.querySelectorAll('.qm-back, #setupHost, dialog[open]');
      if (!els.length && document.querySelector) {
        /* DOM جزئي/قديم بلا querySelectorAll فعّال: عنصر راجع من
           querySelector ومش مخفي صراحة = مودال. في متصفح حقيقي القايمة
           فوق فيها المضيف دايمًا فالفرع ده ما بيشتغلش. */
        var one = document.querySelector('.qm-back, #setupHost, dialog[open]');
        if (one && !(one.style && one.style.display === 'none')) return true;
      }
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.open) return true;
        var disp = '';
        try { disp = window.getComputedStyle(el).display; } catch (e2) {}
        if (disp === 'none' || (el.style && el.style.display === 'none')) continue;
        if (el.innerHTML && el.innerHTML.trim()) return true;
      }
      return false;
    } catch (e) { return false; }
  }
  var deferToastShown = false;
  function flushRefresh() {
    if (!pendingRefresh || !window.QShell) return;
    if (editOpen()) {
      /* تأجيل صامت كان بيخلي شاشة مفتوحة (مخزون ببحث مركّز) قديمة
         لحد reload يدوي من غير ما المستخدم يعرف إن فيه جديد وصل.
         دلوقتي: تنبيه صريح مرة واحدة، والتحديث بيحصل لوحده أول ما
         الكتابة/النموذج يخلص (فحص كل 800ms). */
      if (!deferToastShown) {
        deferToastShown = true;
        try {
          if (window.QUI && window.QUI.toast)
            window.QUI.toast('وصلت تغييرات من جهاز تاني — الشاشة هتتحدث لوحدها أول ما تخلص كتابة أو تقفل النموذج، من غير ما مسودتك تضيع', 5000);
        } catch (e) {}
      }
      if (!refreshTimer) refreshTimer = setInterval(function () {
        if (!editOpen()) { clearInterval(refreshTimer); refreshTimer = null; flushRefresh(); }
      }, 800);
      return;
    }
    pendingRefresh = 0;
    deferToastShown = false;
    /* إعادة رسم آمنة من الشل: مسودة/تركيز/سكرول محفوظة، مش go خام
       كان بيصفّر الحقول ويرجع بالسكرول. fallback لو شل قديم. */
    if (window.QShellRefresh) { try { window.QShellRefresh({ delay: 30 }); return; } catch (e) {} }
    var route = window.__lastRoute || lastRoute;
    var y = 0;
    try { y = window.scrollY || 0; } catch (e) {}
    try { window.QShell.go(route); } catch (e) {}
    try { if (y > 0) window.scrollTo(0, y); } catch (e) {}
  }
  function notify(n) {
    pendingRefresh += n;
    try {
      if (window.QUI && window.QUI.toast) window.QUI.toast('وصل ' + n + ' تغيير من جهاز تاني', 3500);
    } catch (e) {}
    flushRefresh();
  }

  /* تبويب تاني على نفس الجهاز كتب في نفس التخزين: حدث storage بييجي هنا.
     الشاشة المفتوحة كانت بتفضل على القديم، وظل المزامنة (shadow) بيقدم
     فالكتابة المحلية اللي بعدها تحسب تغييرات التبويب التاني كأنها بتاعتها.
     بنحدّث الظل للمفتاح المتغير، ونعيد الرسم بنفس نموذج التأجيل (مودال
     مفتوح = تنبيه وتحديث بعد القفل، مسودة الكتابة محفوظة من الشل).
     مفاتيح الحسابات/الجلسة/المزامنة نفسها ما بترسمش. تجميع بموجة واحدة
     وبحد أقصى للانتظار عشان كتابة مستمرة ما تأجلش الرسم للأبد. */
  var storageTimer = null, storageFirstAt = 0;
  try {
    window.addEventListener('storage', function (e) {
      try {
        var k = String((e && e.key) || '');
        if (!k || k.indexOf(NS) !== 0) return;
        if (k.indexOf('qarar2.sync.') === 0 || k.indexOf('qarar2.acct.') === 0 ||
            k.indexOf('qarar2.archive.') === 0 || k === 'qarar2.session' ||
            k === 'qarar2.idsession' || /\.snapshot$/.test(k)) return;
        if (booted && isSynced(k)) {
          if (e.newValue == null) { delete shadow[k]; delete shadowHash[k]; }
          else { shadow[k] = flatten(e.newValue); shadowHash[k] = rawHash(e.newValue); }
        }
        var t = now();
        if (!storageFirstAt) storageFirstAt = t;
        if (storageTimer) clearTimeout(storageTimer);
        var delay = (t - storageFirstAt > 1800) ? 0 : 500;
        storageTimer = setTimeout(function () {
          storageTimer = null; storageFirstAt = 0;
          pendingRefresh += 1;
          flushRefresh();
        }, delay);
      } catch (e2) {}
    });
  } catch (eS) {}

  /* ---------- الحالة ---------- */
  function state() {
    return {
      on: !!(cfg && cfg.token),
      code: cfg ? cfg.code : '',
      shop: cfg ? cfg.shop : '',
      rev: meta.rev || 0,
      last: meta.last || 0,
      queue: out.length,
      pending: out.length,
      sent: Number(meta.sent) || 0,
      beta: true,
      conflicts: meta.conflicts || 0,
      err: lastErr,
      syncing: syncing,
      retryAttempt: retryAttempt,
      retryExhausted: retryAttempt >= RETRY_DELAYS.length && !nextRetryAt,
      nextRetryInMs: nextRetryAt ? Math.max(0, nextRetryAt - now()) : 0,
      lastFail: lastFailAt,
      online: (typeof navigator !== 'undefined' && navigator.onLine !== false),
      dev: devId()
    };
  }
  /* مصدر حقيقة واحد لرسالة المزامنة: الشيب العلوي وشاشة المزامنة وشاشة الدخول
     يقرأوا نفس النموذج، فمفيش بانر يقول «محلي/متصل» وبيانات الشاشة تقول العكس.
     توكن موجود ≠ متصل، وطابور فيه تغييرات ≠ «كل حاجة اترفعت». */
  function statusModel(s) {
    s = s || state();
    if (!s.on) return { key: 'local', chip: 'محلي · على جهازك', auth: 'مش متصل — نسخة محلية', stat: '', tone: 'local' };
    if (!s.online) return { key: 'offline', chip: 'المزامنة Beta · أوفلاين' + (s.queue ? ' · ' + s.queue + ' في الانتظار' : ''), auth: 'المزامنة مفعّلة — أوفلاين دلوقتي', stat: 'مفيش نت — الشغل شغال عادي وهيزامن لوحده أول ما يرجع' + (s.queue ? ' (' + s.queue + ' تغيير في الانتظار)' : ''), tone: 'warn' };
    if (s.err) {
      var retryTxt = s.nextRetryInMs ? ' · إعادة محاولة لوحدها خلال ' + Math.ceil(s.nextRetryInMs / 1000) + ' ثانية'
        : s.retryExhausted ? ' · وقفت إعادة المحاولة التلقائية — دوس «زامن الآن»' : '';
      return { key: 'error', chip: 'المزامنة Beta فشلت' + (s.queue ? ' · ' + s.queue + ' معلّق' : '') + ' · دوس للتفاصيل',
        auth: 'المزامنة مفعّلة — آخر محاولة فشلت' + (s.last ? ' · آخر نجاح ' + timeAgo(s.last) : ''),
        stat: 'آخر محاولة فشلت: ' + s.err + (s.queue ? ' · ' + s.queue + ' تغيير معلّق محفوظ على الجهاز' : '') +
          (s.last ? ' · آخر مزامنة ناجحة ' + timeAgo(s.last) : ' · لسه ما حصلتش مزامنة ناجحة') + retryTxt +
          ' · البيع المحلي شغال عادي', tone: 'warn' };
    }
    if (!s.last) return { key: 'never', chip: 'مزامنة Beta مفعّلة · بلا أول مزامنة بعد', auth: 'المزامنة مفعّلة — لسه ما حصلتش أول مزامنة', stat: 'المزامنة مفعّلة — لسه ما حصلتش أول مزامنة', tone: 'warn' };
    if (s.syncing) return { key: 'syncing', chip: 'بيزامن Beta… مستني تأكيد السيرفر' + (s.queue ? ' · ' + s.queue + ' معلّق' : ''), auth: 'المزامنة شغالة دلوقتي — لسه ما اتأكدتش', stat: 'بيزامن دلوقتي — النجاح ما بيتحسبش قبل تأكيد السيرفر' + (s.queue ? ' (' + s.queue + ' تغيير معلّق)' : ''), tone: 'warn' };
    if (s.queue) return { key: 'pending', chip: 'مزامنة Beta · ' + s.queue + ' في الانتظار', auth: 'متصل — آخر مزامنة ' + timeAgo(s.last) + ' · ' + s.queue + ' في الانتظار', stat: 'لسه ما اترفعش ' + s.queue + ' تغيير · آخر مزامنة ناجحة ' + timeAgo(s.last), tone: 'warn' };
    return { key: 'synced', chip: 'متصل Beta · آخر مزامنة ' + timeAgo(s.last), auth: 'متصل — آخر مزامنة ' + timeAgo(s.last), stat: s.conflicts ? 'متصل — كل حاجة اترفعت · تعارضات مسجلة: ' + s.conflicts + ' (الأحدث كسب)' : 'متصل — كل حاجة اترفعت', tone: 'ok' };
  }
  /* مؤشر معلّق في شاشة البيع نفسها (كاشير سريع): الكاشير ما يفتحش
     شاشة المزامنة عشان يعرف إن فيه فواتير مستنية تأكيد. بيظهر بس لما
     المزامنة مفعّلة/فيه معلّق/خطأ — الوضع المحلي الصرف ما يزحمش البيع.
     ارتفاع ثابت وتحديث نص بس عند التغير عشان ما يعملش CLS مع كل كتابة. */
  function paintPos() {
    try {
      var wrap = document.getElementById('posWrap');
      var host = document.getElementById('qsxPosSync') ||
        (wrap && wrap.parentNode && wrap.parentNode.querySelector
          ? wrap.parentNode.querySelector('#qsxPosSync') : null);
      var s = state();
      var show = !!(wrap && s.on); /* محلي صرف: الشيب العلوي كفاية، ما نزحمش الكاشير */
      if (!show) { if (host && host.remove) host.remove(); return; }
      var m = statusModel(s);
      var txt = s.err
        ? 'المزامنة Beta فشلت: ' + s.err + (s.queue ? ' · ' + s.queue + ' تغيير معلّق محفوظ على الجهاز' : '') + ' · البيع المحلي شغال عادي'
        : s.syncing
          ? 'بيزامن Beta دلوقتي… مستني تأكيد السيرفر' + (s.queue ? ' · ' + s.queue + ' معلّق' : '')
          : s.queue
            ? s.queue + ' تغيير مستني تأكيد السيرفر (مزامنة Beta) · البيع شغال عادي'
            : !s.online ? 'أوفلاين — المزامنة Beta هتكمل لوحدها أول ما النت يرجع'
            : s.last ? 'المزامنة Beta متأكدة · آخر تأكيد ' + timeAgo(s.last)
            : 'المزامنة Beta مفعّلة ولسه ما اتأكدتش أول مرة';
      if (!host) {
        host = document.createElement('div');
        host.id = 'qsxPosSync';
        host.setAttribute('role', 'status');
        host.setAttribute('aria-live', 'polite');
        host.style.cssText = 'display:flex;align-items:center;gap:8px;min-height:36px;' +
          'box-sizing:border-box;margin:0 0 10px;padding:7px 12px;border-radius:10px;' +
          'border:1px solid var(--line,#e5e7eb);font-size:12.5px;font-weight:700;cursor:pointer';
        host.title = 'افتح شاشة المزامنة';
        host.onclick = function () {
          try { window.__qarar2 && window.__qarar2.go('cloud-sync'); } catch (e) {}
        };
        if (wrap.parentNode) wrap.parentNode.insertBefore(host, wrap);
        else return;
      }
      var bg = m.tone === 'ok' ? 'rgba(11,94,87,.10)' : 'rgba(180,83,9,.12)';
      if (host.dataset.txt !== txt) {
        host.dataset.txt = txt;
        host.style.background = bg;
        host.innerHTML = '<span style="width:9px;height:9px;border-radius:50%;flex:none;background:' +
          (m.tone === 'ok' ? '#0B5E57' : '#B45309') + '"></span><span>' + esc(txt) + '</span>';
      }
    } catch (e) {}
  }
  function paint() {
    try {
      var chip = document.getElementById('syncChip');
      if (chip) {
        var m = statusModel();
        chip.textContent = m.chip;
        chip.title = m.auth;
        chip.dataset.tone = m.tone;
        chip.dataset.key = m.key;
        if (!chip.dataset.bound) { chip.dataset.bound = '1'; chip.style.cursor = 'pointer';
          chip.onclick = function () { try { window.__qarar2 && window.__qarar2.go('cloud-sync'); } catch (e) {} }; }
        chip.className = 'chip' + (m.tone === 'ok' ? ' teal' : m.tone === 'warn' ? ' gold' : ' teal');
      }
      var el = document.getElementById('qsxStat');
      if (el && document.getElementById('view') && document.getElementById('view').contains(el)) {
        el.innerHTML = statBlock();
      }
      var t = document.getElementById('qsxCode');
      if (t && cfg) t.textContent = cfg.code || '';
    } catch (e) {}
    paintAuth();
    paintPos();
  }
  function paintAuth() {
    try {
      var rows = document.querySelectorAll('.telemetry .row');
      for (var i = 0; i < rows.length; i++) {
        var lab = rows[i].querySelector('span');
        if (lab && /حالة السيرفر/.test(lab.textContent)) {
          var b = rows[i].querySelector('b');
          if (!b) continue;
          var m = statusModel();
          b.textContent = m.auth;
          b.style.color = m.tone === 'ok' ? '#0B5E57' : m.tone === 'warn' ? '#7C4A03' : '';
        }
      }
    } catch (e) {}
  }
  function timeAgo(t) {
    if (!t) return '—';
    var d = Math.floor((now() - t) / 1000);
    if (d < 60) return 'دلوقتي';
    if (d < 3600) return Math.floor(d / 60) + ' دقيقة';
    if (d < 86400) return Math.floor(d / 3600) + ' ساعة';
    return Math.floor(d / 86400) + ' يوم';
  }
  function esc(s) {
    return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- الشاشة ---------- */
  function card(title, body) {
    return '<div class="panel" style="padding:18px 20px;margin-bottom:14px">' +
      '<div style="font-size:15px;font-weight:800;margin-bottom:10px">' + title + '</div>' + body + '</div>';
  }
  function inp(id, ph, type, val, focus) {
    return '<input id="' + id + '" type="' + (type || 'text') + '" placeholder="' + esc(ph) + '" value="' + esc(val || '') +
      '"' + (focus ? ' autofocus' : '') + ' style="width:100%;padding:11px 13px;border-radius:10px;border:1px solid var(--line,#e5e7eb);background:var(--bg-1,#fff);font:inherit;font-size:14px;margin-bottom:9px">';
  }
  function btn(label, fn, primary) {
    return '<button class="btn ' + (primary ? 'primary' : '') + '" style="margin:4px 4px 4px 0" onclick="' + fn + '">' + label + '</button>';
  }
  function statBlock() {
    if (!cfg || !cfg.token) return '';
    var s = state();
    var m = statusModel(s);
    var dot = m.tone === 'ok' ? '#0B5E57' : '#B45309';
    var txt = esc(m.stat);
    return '<div style="display:flex;align-items:center;gap:9px;margin-bottom:8px">' +
      '<span style="width:11px;height:11px;border-radius:50%;background:' + dot + ';display:inline-block"></span>' +
      '<b style="font-size:14px">' + esc(cfg.shop || 'متجر') + '</b>' +
      '<span style="font-size:12px;color:var(--text-2,#6b7280)">' + txt + '</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px;margin-top:10px">' +
      stat('كود المتجر', '<span id="qsxCode" class="mono" style="font-size:17px;letter-spacing:.08em">' + esc(cfg.code || '') + '</span>') +
      stat('آخر مزامنة', esc(timeAgo(s.last))) +
      stat('اترفع واتأكد', (s.sent || 0) + ' تغيير') +
      stat('في الانتظار', s.queue ? s.queue + ' تغيير' : 'مفيش') +
      stat('إعادة المحاولة', s.nextRetryInMs ? 'تلقائي خلال ' + Math.ceil(s.nextRetryInMs / 1000) + ' ث' : s.retryExhausted ? 'وقفت — دوس زامن الآن' : s.err ? 'هتتجدول' : '—') +
      stat('تعارضات', (meta.conflicts || 0) ? meta.conflicts : 'مفيش') +
      '</div>';
  }
  function stat(k, v) {
    return '<div style="border:1px solid var(--line,#e5e7eb);border-radius:10px;padding:9px 11px">' +
      '<div style="font-size:11px;color:var(--text-2,#6b7280);margin-bottom:3px">' + k + '</div>' +
      '<div style="font-size:13px;font-weight:700">' + v + '</div></div>';
  }
  function urlParams() {
    var o = {};
    try {
      var q = String(location.search || '').replace(/^\?/, '');
      if (!q) return o;
      q.split('&').forEach(function (kv) {
        var i = kv.indexOf('=');
        var k = decodeURIComponent(i < 0 ? kv : kv.slice(0, i));
        var v = decodeURIComponent(i < 0 ? '' : kv.slice(i + 1).replace(/\+/g, ' '));
        o[k.toLowerCase()] = v;
      });
    } catch (e) {}
    return o;
  }
  function prefill() {
    var p = urlParams();
    return { code: String(p.sync || p.code || '').toUpperCase().trim(), pin: String(p.pin || '').trim() };
  }
  function clearPrefill() {
    try { if (location.search) history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}
  }

  function render() {
    var pf = prefill();
    var head = '<div class="page-head"><div><h1>المزامنة والسحابة</h1>' +
      '<div class="desc">بيانات المتجر بتتحفظ على النت كمان عشان تفتحها من جهاز تاني. المزامنة لسه تجريبية (beta): اتأكدت بمحاكاة محلية، ولسه ما اتأكدتش على جهازين حقيقيين — خد نسخة احتياطية من شاشة النسخ قبل ما تعتمد عليها لوحدها.</div></div></div>';
    if (!cfg || !cfg.token) {
      var shopName = '';
      try { var md = window.QStore && window.QStore.kv ? window.QStore.kv('mydata') : null; shopName = (md && (md.shop || md.name)) || ''; } catch (e) {}
      if (!shopName) { try { var p = window.QStore && window.QStore.kv ? window.QStore.kv('profile') : null; shopName = (p && p.shop) || ''; } catch (e) {} }
      return head +
        card('١ · شغّل المزامنة على المتجر ده',
          '<div style="font-size:13px;color:var(--text-2,#6b7280);line-height:1.9;margin-bottom:10px">هنعمل للمتجر كود + كلمة سر صغيرة. البيانات اللي على الجهاز هتترفع مرة واحدة، وبعد كده كل تعديل بيترفع لوحده.</div>' +
          inp('qsName', 'اسم المتجر', 'text', shopName) +
          inp('qsPin1', 'كلمة سر المتجر (٤ أرقام على الأقل)', 'password') +
          btn('شغّل المزامنة', 'window.QSync.uiCreate()', true) +
          '<div id="qsMsg1" style="font-size:12.5px;color:#B45309;margin-top:8px;min-height:18px"></div>') +
        card(pf.code ? 'ادخل على متجرك' : '٢ · جهاز تاني عندك بياناته',
          (pf.code
            ? '<div style="font-size:13.5px;color:#15803D;font-weight:700;margin-bottom:8px">كود المتجر اتقرا من اللينك: ' + esc(pf.code) + '</div>' +
              '<div style="font-size:13px;color:var(--text-2,#6b7280);line-height:1.9;margin-bottom:10px">اكتب كلمة السر بس واضغط الزرار — بيانات المتجر هتتظبط على الجهاز ده لوحده.</div>'
            : '<div style="font-size:13px;color:var(--text-2,#6b7280);line-height:1.9;margin-bottom:10px">اكتب كود المتجر وكلمة السر اللي عملتهم فوق — هتتنزّل بيانات المتجر على الجهاز ده وتبقى هي بياناته النشطة. بيانات الجهاز الحالي بتتحفظ نسخة أمان قبل التنزيل، ولو التنزيل وقف بترجع زي ما كانت.</div>') +
          inp('qsCode2', 'كود المتجر (مثال: ABC-123)', 'text', pf.code) +
          inp('qsPin2', 'كلمة سر المتجر', 'password', pf.pin, true) +
          btn('نزّل بيانات المتجر', 'window.QSync.uiJoin()', false) +
          '<div id="qsMsg2" style="font-size:12.5px;color:#B45309;margin-top:8px;min-height:18px"></div>');
    }
    return head +
      '<div class="panel" style="padding:18px 20px;margin-bottom:14px">' +
      '<div id="qsxStat">' + statBlock() + '</div>' +
      '<div style="margin-top:14px;display:flex;flex-wrap:wrap;gap:6px">' +
      btn('زامن الآن', 'window.QSync.uiSync()', true) +
      btn('انسخ كود المتجر', 'window.QSync.uiCopy()', false) +
      btn('اعرض بيانات المتجر', 'window.QSync.uiInfo()', false) +
      '</div><div id="qsMsg" style="font-size:12.5px;color:var(--text-2,#6b7280);margin-top:8px;min-height:18px"></div>' +
      '</div>' +
      card('إيه اللي بيتزامن؟',
        '<div style="font-size:13px;color:var(--text-2,#6b7280);line-height:2">الفواتير · الأصناف والمخزون · العملاء · المصروفات · مسيرات الرواتب · الموظفين · الخزنة · الإعدادات · الفروع.<br>' +
        'الدمج سجل بسجل: لو جهازين عدّلوا حاجات مختلفة، الاتنين بيتحفظوا. لو نفس السجل اتعدّل في الاتنين، الأحدث بيكسب والتاني بيتسجل في «التعارضات».</div>') +
      card('فصل الجهاز',
        '<div style="font-size:13px;color:var(--text-2,#6b7280);line-height:1.9;margin-bottom:10px">بيفصل الجهاز ده عن المتجر من غير ما يمسح حاجة من عليه. تقدر ترجع توصل بكود المتجر تاني.</div>' +
        btn('افصل', 'window.QSync.uiOff()', false));
  }

  function msg(id, t, color) {
    var e = document.getElementById(id);
    if (e) { e.textContent = t || ''; if (color) e.style.color = color; }
  }

  /* إنشاء متجر على السحابة من بيانات الجهاز */
  function createShop(name, pin, cb) {
    pin = String(pin || '');
    if (pin.length < 4) { if (cb) cb('كلمة السر ٤ أرقام على الأقل'); return; }
    var gen = generation;
    api('/api/shop', { name: name, pin: pin, edition: editionNow() }, function (err, r) {
      if (gen !== generation) { if (cb) cb('stale'); return; } /* ما نكتبش cfg حساب سابق فوق الجديد */
      if (err || !r || !r.ok) { if (cb) cb((r && r.message) || 'مش قادر أوصل للسيرفر'); return; }
      bumpGeneration(); /* cfg جديد: أي مزامنة طايرة من الإعداد السابق تتهمل */
      var gen2 = generation;
      cfg = { code: r.shop.code, shop: r.shop.name || name, shopId: r.shop.id, token: r.token, ownerEmail: sessionEmail() };
      saveCfg();
      meta = { rev: 0, last: 0 };
      saveMeta();
      out = [];
      saveOut();
      pushSnapshot(function (e2) {
        if (gen2 !== generation) { if (cb) cb('stale'); return; }
        if (e2) {
          /* الرفع الأول وقف في النص: البيانات كلها تدخل طابور المزامنة
             العادي (idempotent سجل بسجل) وبيتعاد لوحده بالـbackoff —
             قبل كده الطابور كان فاضي فالنجاح اللي بعده كان كاذبًا. */
          collapse(); lastErr = friendlyErr(e2, null); scheduleRetry(gen2); paint();
        }
        if (cb) cb(e2 || null, { code: r.shop.code, shop: cfg.shop });
      });
    });
  }

  /* تفعيل بيانات المتجر المنزّلة على جلسة الجهاز الحالي (seq 157):
     المستند المنزّل بيحمل profile.ownerEmail بتاع حساب الجهاز الأول،
     وإعداد المزامنة مربوط بحساب الجهاز ده. من غير إعادة الربط دي،
     عزل الحسابات عند إعادة التحميل بيشوف سطحًا صاحبه حساب تاني فينقله
     كله لخزنته ويرجع بالحساب الحالي فاضيًا: كتالوج 0 وإعداد مزامنة
     «مش محفوظ» رغم إن التنزيل نفسه نجح والفواتير ظهرت قبل الـreload.
     الدخول بكود المتجر وكلمة سره هو إذن الوصول، فالمستند بيتربط
     بحساب الجلسة الحالي، والـsnapshot بيتثبت على الحالة المنزّلة
     (مش سطح ما قبل الربط)، والإعداد بيتحفظ ويتأكد منه بعد التنزيل. */
  function activateDownloaded() {
    normalizeDoc();
    var email = sessionEmail();
    var raw = lsGet(DOC_KEY), doc = raw ? jp(raw) : null;
    if (!doc || typeof doc !== 'object') doc = {};
    for (var i = 0; i < DOC_ARRAYS.length; i++)
      if (!Array.isArray(doc[DOC_ARRAYS[i]])) doc[DOC_ARRAYS[i]] = [];
    if (!doc.profile || typeof doc.profile !== 'object') doc.profile = {};
    if (email) doc.profile.ownerEmail = email;
    if (cfg && cfg.shop && !doc.profile.shop) doc.profile.shop = cfg.shop;
    if (doc.items.length || doc.orders.length) doc.blank = false;
    var wrote = false;
    try {
      if (window.QStore && window.QStore.persistDoc) wrote = window.QStore.persistDoc(doc) !== false;
    } catch (e) { wrote = false; }
    if (!wrote) wrote = lsSet(DOC_KEY, JSON.stringify(doc));
    try { if (window.QStore && window.QStore.flush) window.QStore.flush(); } catch (e2) {}
    if (cfg) {
      if (email) cfg.ownerEmail = email;
      if (!saveCfg()) return false;
    }
    saveMeta(); saveOut();
    shadow = {};
    var keys = syncedKeys();
    for (var j = 0; j < keys.length; j++) shadow[keys[j]] = flatten(lsGet(keys[j]));
    paint();
    return wrote;
  }
  /* فشل التنزيل في النص: سطح ما قبل الربط يرجع من نسخة الأمان بدل ما
     الجهاز يفضل ممسوحًا بإعداد مزامنة نصف مفعّل. الإعداد بيتمسح عشان
     إعادة المحاولة تبدأ نضيفة بالكود وكلمة السر. */
  function restorePrejoin(backup) {
    var keys = syncedKeys(), i;
    for (i = 0; i < keys.length; i++) { lsDel(keys[i]); lsDel(keys[i] + '.snapshot'); }
    var restored = true;
    for (var k in backup) if (Object.prototype.hasOwnProperty.call(backup, k)) {
      if (backup[k] != null && !lsSet(k, backup[k])) restored = false;
    }
    try { if (window.QStore && window.QStore.flush) window.QStore.flush(); } catch (e) {}
    cfg = null; lsDel(KCFG);
    meta = { rev: 0, last: 0 }; lsDel(KMETA);
    out = []; lsDel(KOUT);
    shadow = {};
    var keys2 = syncedKeys();
    for (i = 0; i < keys2.length; i++) shadow[keys2[i]] = flatten(lsGet(keys2[i]));
    paint();
    return restored;
  }

  /* جهاز جديد: ينزّل بيانات المتجر */
  /* جهاز جديد يدخل على متجر موجود.
     لو المتجر على السيرفر فاضي: بيانات الجهاز ده هي اللي تترفع (ربط من غير ما يكتب حاجة).
     لو فيه بيانات: بناخد نسخة أمان من الجهاز، بنمسح، وبننزّل بيانات المتجر. */
  function joinShop(code, pin, cb) {
    code = String(code || '').trim().toUpperCase();
    if (!code || !pin) { if (cb) cb('اكتب الكود وكلمة السر'); return; }
    var gen = generation;
    api('/api/login', { code: code, pin: pin }, function (err, r) {
      if (gen !== generation) { if (cb) cb('stale'); return; } /* ما نكتبش cfg حساب سابق فوق الجديد */
      if (err || !r || !r.ok) { if (cb) cb((r && r.message) || 'مش قادر أوصل للسيرفر'); return; }
      bumpGeneration(); /* cfg جديد: أي مزامنة طايرة من الإعداد السابق تتهمل */
      var gen2 = generation;
      cfg = { code: r.shop.code, shop: r.shop.name, shopId: r.shop.id, token: r.token, ownerEmail: sessionEmail() };
      saveCfg();
      api('/api/info', {}, function (e1, info) {
        if (gen2 !== generation) { if (cb) cb('stale'); return; } /* قبل أي مسح/رفع/تنزيل على سطح حساب تاني */
        var onServer = (info && info.ok) ? (info.records || 0) : -1;
        if (onServer === 0) {
          /* متجر فاضي — ارفع اللي على الجهاز ده تلقائي */
          meta = { rev: 0, last: 0 };
          saveMeta();
          out = [];
          saveOut();
          applying = true;
          pushSnapshot(function (e2) {
            if (gen2 !== generation) { if (cb) cb('stale'); return; } /* applying اتصفّر مع التبديل؛ ما نلمسش حالة الجديد */
            applying = false;
            if (e2) { collapse(); lastErr = friendlyErr(e2, null); scheduleRetry(gen2); paint(); if (cb) cb('الرفع وقف ولسه في الانتظار: ' + e2); return; }
            syncNow(function (e3) {
              if (gen2 !== generation || e3 === 'stale') { if (cb) cb('stale'); return; }
              if (e3) { if (cb) cb('المزامنة: ' + e3); return; }
              if (!activateDownloaded()) { if (cb) cb('البيانات اترفعت بس حفظ إعداد المزامنة على الجهاز ما اتأكدش — جرّب تاني'); return; }
              if (cb) cb(null, { code: cfg.code, shop: cfg.shop, rev: meta.rev, uploaded: true });
            });
          });
          return;
        }
        /* المتجر فيه بيانات بالفعل — نسخة أمان ثم تنزيل */
        var backup = {}, keys = syncedKeys(), i;
        for (i = 0; i < keys.length; i++) backup[keys[i]] = lsGet(keys[i]);
        lsSet(KPRE, JSON.stringify(backup));
        meta = { rev: 0, last: 0 };
        saveMeta();
        out = [];
        saveOut();
        shadow = {};
        applying = true;
        /* الـsnapshot بتاع سطح ما قبل الربط بيتمسح معاه: بقاؤه كان بيبعث
           السطح الفارغ القديم لو حصل قطع/إعادة تحميل في نص التنزيل.
           نسخة الأمان KPRE هي طريق الرجوع الوحيد والمعلن. */
        for (i = 0; i < keys.length; i++) { lsDel(keys[i]); lsDel(keys[i] + '.snapshot'); }
        var rounds = 0;
        (function pull() {
          if (gen2 !== generation) { if (cb) cb('stale'); return; }
          rounds++;
          if (rounds > 60) {
            applying = false;
            /* تنزيل جزئي سليم ومتقدم: يتفعّل على حساب الجهاز والإعداد يفضل
               محفوظًا عشان «زامن الآن» يكمّل من نفس الـrev، مش يرجع للصفر */
            activateDownloaded();
            if (cb) cb('البيانات كبيرة — اللي نزل اتحفظ، كمّل من «زامن الآن»');
            return;
          }
          syncNow(function (e2, res) {
            if (gen2 !== generation || e2 === 'stale') { if (cb) cb('stale'); return; }
            if (e2) {
              applying = false;
              var back = restorePrejoin(backup);
              if (cb) cb('التنزيل وقف: ' + e2 + (back
                ? ' — بيانات الجهاز قبل الربط رجعت زي ما كانت، جرّب الربط تاني'
                : ' — ورجوع بيانات ما قبل الربط ما اكتملش، نسخة الأمان لسه محفوظة على الجهاز'));
              return;
            }
            if (res && (res.more || res.partial)) { setTimeout(pull, 120); return; }
            applying = false;
            if (!activateDownloaded()) { if (cb) cb('بيانات المتجر نزلت بس حفظ إعداد المزامنة على الجهاز ما اتأكدش — ما تقفلش التطبيق وجرّب «زامن الآن»'); return; }
            if (cb) cb(null, { code: cfg.code, shop: cfg.shop, rev: meta.rev, downloaded: true });
          });
        })();
      });
    });
  }

  var UI = {
    uiCreate: function () {
      var name = (document.getElementById('qsName') || {}).value || '';
      var pin = (document.getElementById('qsPin1') || {}).value || '';
      if (!pin || String(pin).length < 4) { msg('qsMsg1', 'كلمة السر ٤ أرقام على الأقل', '#B91C1C'); return; }
      msg('qsMsg1', 'بجهّز المتجر على السحابة…', '#6B7280');
      createShop(name, pin, function (e, r) {
        if (e === 'stale') return; /* الحساب اتبدل أثناء العملية: لا رسالة ولا reload فوق الحساب الجديد */
        if (e) { msg('qsMsg1', 'الكود اتعمل بس الرفع لسه — هيكمّل لوحده. ' + (r ? 'كودك: ' + r.code : e), '#B45309'); }
        else msg('qsMsg1', 'تم — كودك: ' + r.code, '#15803D');
        setTimeout(function () { location.reload(); }, 1200);
      });
    },
    uiJoin: function () {
      var code = ((document.getElementById('qsCode2') || {}).value || '').trim();
      var pin = (document.getElementById('qsPin2') || {}).value || '';
      if (!code || !pin) { msg('qsMsg2', 'اكتب الكود وكلمة السر', '#B91C1C'); return; }
      msg('qsMsg2', 'بدخل على المتجر…', '#6B7280');
      joinShop(code, pin, function (e, r) {
        if (e === 'stale') return;
        if (e) { msg('qsMsg2', e, '#B91C1C'); return; }
        clearPrefill();
        msg('qsMsg2', r && r.uploaded ? 'تم — بيانات جهازك اترفعت على المتجر' : 'تم — بيانات المتجر اتنزّلت', '#15803D');
        setTimeout(function () { location.reload(); }, 1200);
      });
    },
    uiSync: function () {
      retryAttempt = 0; nextRetryAt = 0;
      if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
      msg('qsMsg', 'بزامن…');
      syncNow(function (e, r) {
        if (e === 'stale') return;
        if (e) { msg('qsMsg', 'المزامنة ما تمتش: ' + e, '#B91C1C'); return; }
        if (r && r.partial) {
          msg('qsMsg', 'اتأكد جزء ولسه ' + (r.queue || 0) + ' تغيير في الانتظار — بيكمّل لوحده، لسه ما خلصتش', '#B45309');
          paint(); return;
        }
        msg('qsMsg', 'تمت المزامنة واتأكدت ' + timeAgo(meta.last), '#15803D');
        paint();
      });
    },
    uiCopy: function () {
      if (!cfg) return;
      var t = cfg.code || '';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t);
        else {
          var ta = document.createElement('textarea');
          ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); document.body.removeChild(ta);
        }
        msg('qsMsg', 'اتنسخ: ' + t, '#15803D');
      } catch (e) { msg('qsMsg', 'الكود: ' + t, '#15803D'); }
    },
    uiInfo: function () {
      msg('qsMsg', 'بجيب حالة السيرفر…');
      var gen = generation;
      api('/api/info', {}, function (err, r) {
        if (gen !== generation) return;
        if (err || !r || !r.ok) { msg('qsMsg', 'مش قادر أجيب الحالة', '#B91C1C'); return; }
        msg('qsMsg', 'على السيرفر: ' + r.records + ' سجل · المتجر اتعمل ' + timeAgo(r.shop.created_at) + ' · تعارضات: ' + r.conflicts, '#15803D');
      });
    },
    uiOff: function () {
      if (!confirm('تفصل الجهاز ده عن المتجر؟ البيانات اللي على الجهاز مش هتتمسح.')) return;
      bumpGeneration(); /* نتيجة أي طلب طاير تتهمل قبل الـreload */
      cfg = null; lsDel(KCFG); lsDel(KMETA); out = []; lsDel(KOUT);
      location.reload();
    }
  };

  /* ---------- التشغيل ---------- */
  function boot() {
    cfg = jp(lsGet(KCFG));
    cfgOwnerGuard(sessionEmail());
    meta = jp(lsGet(KMETA)) || { rev: 0, last: 0 };
    out = jp(lsGet(KOUT)) || [];
    if (!Array.isArray(out)) out = [];
    var keys = syncedKeys();
    for (var i = 0; i < keys.length; i++) shadow[keys[i]] = flatten(lsGet(keys[i]));
    booted = true;
    paint(); /* الشيب العلوي + شاشة الدخول من نفس نموذج الحالة من أول فتح */
    if (cfg && cfg.token) {
      setTimeout(function () { syncNow(); }, 1500);
      setInterval(function () {
        if (document.visibilityState === 'hidden') return;
        if (out.length || !meta.last || now() - meta.last > 45000) syncNow();
      }, 45000);
    }
    setInterval(checkWatchdog, 10000);
    window.addEventListener('online', function () { paint(); if (cfg && cfg.token) syncNow(); });
    window.addEventListener('offline', function () { paint(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible' && cfg && cfg.token) syncNow();
    });
  }

  /* الهوك: أي كتابة على localStorage بتتسجل */
  Storage.prototype.setItem = function (k, v) {
    var r = origSet.call(this, k, v);
    try { if (this === localStorage) onWrite(String(k), String(v)); } catch (e) {}
    return r;
  };
  Storage.prototype.removeItem = function (k) {
    var r = origRemove.call(this, k);
    try { if (this === localStorage) onRemove(String(k)); } catch (e) {}
    return r;
  };

  /* لو اللينك فيه ?sync=CODE، افتح شاشة المزامنة لوحدها أول ما التطبيق يظهر */
  function autoOpen() {
    var pf = prefill();
    if (!pf.code) return;
    if (cfg && cfg.token) return;
    var tries = 0;
    var t = setInterval(function () {
      tries++;
      var app = document.getElementById('app');
      var ready2 = app && !app.classList.contains('hidden') && window.QShell;
      if (ready2) {
        clearInterval(t);
        try { window.QShell.go('cloud-sync'); } catch (e) {}
        setTimeout(function () {
          try {
            var pin = document.getElementById('qsPin2');
            if (pin) { pin.focus(); }
          } catch (e) {}
        }, 400);
      }
      if (tries > 120) clearInterval(t);
    }, 400);
  }

  function ready() {
    try {
      if (!window.QShell || !window.QShell.registerScreen) { setTimeout(ready, 120); return; }
      var origGo = window.QShell.go;
      window.QShell.go = function (r) {
        try { if (r) lastRoute = r; } catch (e) {}
        var out2 = origGo.apply(window.QShell, arguments);
        setTimeout(paint, 0); /* مؤشر المعلّق يظهر أول ما شاشة البيع تفتح */
        return out2;
      };
      try {
        var s = JSON.parse(localStorage.getItem('qarar2.session') || 'null');
        if (s && s.exp) { /* الجلسة محفوظة */ }
      } catch (e) {}
      window.QShell.registerScreen('cloud-sync', {
        label: 'المزامنة',
        group: 'أدوات',
        icon: 'tools',
        perm: 'settings', /* كود المتجر وفصل الجهاز = إعدادات، مش أي دور */
        render: render
      });
      boot();
      setTimeout(autoOpen, 800);
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(ready, 200); });
  else setTimeout(ready, 200);

  window.QSync = {
    state: state,
    sync: syncNow,
    createShop: createShop,
    activateKey: activateKey,
    ent: function () { try { return jp(lsGet('qarar2.kv.sub.server')); } catch (e) { return null; } },
    joinShop: joinShop,
    create: UI.uiCreate,
    join: UI.uiJoin,
    info: UI.uiInfo,
    render: render,
    screen: render,
    uiCreate: UI.uiCreate,
    uiJoin: UI.uiJoin,
    uiSync: UI.uiSync,
    uiCopy: UI.uiCopy,
    uiInfo: UI.uiInfo,
    uiOff: UI.uiOff,
    normalizeDoc: normalizeDoc,
    _statusModel: statusModel,
    _retryDelays: RETRY_DELAYS.slice(),
    _friendlyErr: friendlyErr,
    _checkWatchdog: checkWatchdog,
    _test: {
      setSyncingAt: function (t) { syncing = true; syncStartedAt = t; syncOwner = {}; },
      queue: function () { return out.slice(); }
    },
    accountSwitchStart: accountSwitchStart,
    reloadAccountState: reloadAccountState,
    /* توافق origin: فصل ذاكرة المزامنة عن الحساب السابق. هنا تعليق +
       جيل جديد بس — حذف cfg/out كان بيضيّع طابور معلّق لصاحبه؛ النقل
       لخزنته مسؤولية عزل الحسابات، وإعادة التحميل reloadAccountState. */
    detach: function () { accountSwitchStart(); return true; },
    notify: notify,
    _dbg: function () { return { cfg: cfg, meta: meta, out: out.length, gen: generation, keys: syncedKeys(), shadowKeys: Object.keys(shadow) }; }
  };
})();
