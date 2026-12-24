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
  var DENY = ['session', 'idsession', 'theme', 'nav.', 'sync.', 'backup', 'snapshot',
    'data.v1.acct.', 'acct.',
    'migrated', 'setup.', 'fixdigits', 'media.report', 'clock.', 'lastplan', 'brief',
    'prejoin', 'ids.v1', 'audit', 'security', 'license', 'sub.', 'extras', 'migrate',
    'cmdlog', 'wizard', 'typeperms', 'report', 'democleared', 'refresh', 'catalog.index',
    'log.', 'device', 'tokens', 'pin', 'session.'];

  var origSet = Storage.prototype.setItem;
  var origRemove = Storage.prototype.removeItem;
  var origGet = Storage.prototype.getItem;

  var booted = false, applying = false, syncing = false, again = false;
  var shadow = {};          /* key -> {path: json} */
  var cfg = null, meta = { rev: 0, last: 0 }, out = [];
  var lastRoute = 'hub', pendingRefresh = 0, syncTimer = null, dirtyTimer = null;
  var lastErr = '';
  /* الرفع على دفعات صغيرة: كل دفعة لازم تتأكد من السيرفر قبل ما تتشال من الطابور.
     اللي ما اتأكدش بيفضل «في الانتظار» ويتعاد لوحده — مفيش سجل بيضيع لو النت قطع في النص. */
  var CHUNK = 100;
  var retryTimer = null, retryDelay = 3000, lastSent = 0;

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
  function saveCfg() { if (cfg) lsSet(KCFG, JSON.stringify(cfg)); }
  function saveMeta() { lsSet(KMETA, JSON.stringify(meta)); }
  var seqN = 0;
  function push(k, p, jsonVal, del, t) {
    var op = { k: k.slice(NS.length), p: p, ts: now(), n: (++seqN) };
    if (del) op.d = 1; else op.v = jp(jsonVal);
    if (t) op.t = t;
    out.push(op);
  }
  function collapse() {
    /* طابور كبير: ابعت صورة كاملة بدل آلاف العمليات — بس من غير ما نضيّع عمليات الحذف */
    var dels = out.filter(function (op) { return op && op.d; });
    out = [];
    var keys = syncedKeys(), present = {};
    for (var i = 0; i < keys.length; i++) {
      var flat = flatten(lsGet(keys[i])), v = flat.v;
      for (var p in v) if (Object.prototype.hasOwnProperty.call(v, p)) { push(keys[i], p, v[p], false, flat.t[contOf(p)]); present[keys[i] + '|' + p] = 1; }
    }
    dels.forEach(function (op) { if (!present[op.k + '|' + op.p]) out.push(op); });
    saveOut();
  }
  function snapshotRows() {
    var rows = [], keys = syncedKeys();
    for (var i = 0; i < keys.length; i++) {
      var flat = flatten(lsGet(keys[i])), v = flat.v;
      for (var p in v) if (Object.prototype.hasOwnProperty.call(v, p)) {
        rows.push({ k: keys[i].slice(NS.length), p: p, v: jp(v[p]), ts: now(), n: (++seqN), t: flat.t[contOf(p)] || '' });
      }
    }
    return rows;
  }
  /* رفع كل البيانات مرة واحدة لسيرفر (أول ربط) */
  function pushSnapshot(cb) {
    var rows = snapshotRows();
    if (!rows.length) { if (cb) cb(null, 0); return; }
    var chunk = 1500, sent = 0;
    (function next() {
      var part = rows.slice(sent, sent + chunk);
      if (!part.length) { out = []; saveOut(); if (cb) cb(null, rows.length); return; }
      api('/api/snapshot', { rows: part, dev: devId(), first: sent === 0 }, function (err, r) {
        if (err || !r || !r.ok) { if (cb) cb((r && r.message) || 'الرفع وقف'); return; }
        sent += part.length;
        meta.rev = r.rev || meta.rev;
        meta.last = now();
        saveMeta();
        next();
      });
    })();
  }

  function onWrite(key, raw) {
    if (!booted || applying || !isSynced(key)) return;
    var prev = shadow[key];
    var next = flatten(raw);
    /* مفتاح جديد مالوش ظل = كل اللي فيه جديد ولازم يترفع. قبل كده كان أول حفظ
       لمفتاح جديد بيتجاهل تمامًا، فالسجل يفضل على الجهاز ومش بيوصل السحابة أبدًا. */
    if (!prev) prev = { v: {}, t: {} };
    var p, changed = false, a = next.v, b = prev.v;
    for (p in a) {
      if (!Object.prototype.hasOwnProperty.call(a, p)) continue;
      if (b[p] !== a[p]) { push(key, p, a[p], false, next.t[contOf(p)]); changed = true; }
    }
    for (p in b) {
      if (!Object.prototype.hasOwnProperty.call(b, p)) continue;
      if (!(p in a)) { push(key, p, null, true, prev.t[contOf(p)]); changed = true; }
    }
    shadow[key] = next;
    if (changed) { if (out.length > 800) collapse(); else saveOut(); schedule(); }
  }
  function onRemove(key) {
    if (!booted || applying || !isSynced(key)) return;
    var prev = shadow[key];
    if (!prev) return;
    for (var p in prev.v) if (Object.prototype.hasOwnProperty.call(prev.v, p)) push(key, p, null, true, prev.t[contOf(p)]);
    delete shadow[key];
    saveOut();
    schedule();
  }

  /* ---------- السيرفر ---------- */
  function api(path, payload, cb) {
    var ctl = null, timer = null;
    try { ctl = new AbortController(); timer = setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 20000); } catch (e) {}
    var opt = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {})
    };
    if (cfg && cfg.token) opt.headers.authorization = 'Bearer ' + cfg.token;
    if (ctl) opt.signal = ctl.signal;
    fetch(API + path, opt).then(function (r) {
      return r.text().then(function (t) {
        var j = null;
        try { j = JSON.parse(t); } catch (e) {}
        if (timer) clearTimeout(timer);
        cb(null, j || { ok: false, error: 'bad_response' });
      });
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      cb(e || new Error('net'));
    });
  }

  /* ---------- تطبيق اللي جاي من السيرفر ---------- */
  function idxOf(arr, id) {
    for (var i = 0; i < arr.length; i++) {
      if (recId(arr[i]) === id) return i;
      if (id.indexOf('#i') === 0 && i === parseInt(id.slice(2), 10)) return i;
    }
    return -1;
  }
  function sessEmailNow() {
    try { var s = jp(lsGet('qarar2.session')); return s && s.email ? String(s.email).toLowerCase() : ''; } catch (e) { return ''; }
  }
  function applyRow(row) {
    var key = NS + row.k;
    var raw = lsGet(key);
    var doc = raw ? jp(raw) : null;
    if (!doc || typeof doc !== 'object') doc = {};
    var parts = String(row.p).split('/');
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
    /* المستند اللي جاي من المتجر بيبقى مستند الحساب اللي على الجهاز ده —
       من غير كده التطبيق يشوف صاحب مختلف ويأرشفه ويفتح مستند فاضي */
    if (key === DOC_KEY) {
      var me = sessEmailNow();
      if (me && doc.owner !== me) { doc.owner = me; changed++; }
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
    api('/api/sub/activate', { key: key }, function (err, r) {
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
  /* بعد التنزيل: المستند اللي نزل بيبقى هو مستند الحساب اللي على الجهاز ده.
     المشكلة القديمة: المستند بيوصل باسم صاحب المتجر، فالتطبيق يعتبره حساب تاني
     ويأرشفه ويفتح مستند فاضي — المستخدم يشوف فواتير على كتالوج فاضي. */
  function adoptDoc() {
    try {
      var raw = lsGet(DOC_KEY);
      var d = raw ? jp(raw) : null;
      if (!d || typeof d !== 'object') return false;
      var e = '';
      try { var s = jp(lsGet('qarar2.session')); e = s && s.email ? String(s.email).toLowerCase() : ''; } catch (x) {}
      if (!e) return false;
      var rows = (d.items || []).length + (d.orders || []).length + (d.customers || []).length + (d.suppliers || []).length;
      d.owner = e;
      lsSet(DOC_KEY, JSON.stringify(d));
      lsSet('qarar2.data.v1.acct.' + e, JSON.stringify(d));
      try { if (window.QAccount && window.QAccount.syncArchive) window.QAccount.syncArchive(); } catch (x2) {}
      return rows > 0;
    } catch (x3) { return false; }
  }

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

  /* مسارات لسه في الطابور: السيرفر مايقدرش يكتب فوقها بسجلات قديمة */
  function pendingPaths() {
    var m = {};
    out.forEach(function (op) { if (op) m[op.k + '|' + op.p] = 1; });
    return m;
  }
  function clearRetry() { if (retryTimer) { try { clearTimeout(retryTimer); } catch (e) {} retryTimer = null; } retryDelay = 3000; }
  function scheduleRetry() {
    if (!cfg || !cfg.token || retryTimer) return;
    var d = retryDelay;
    retryDelay = Math.min(60000, Math.round(retryDelay * 1.7));
    retryTimer = setTimeout(function () { retryTimer = null; if (out.length || !meta.last) syncNow(); }, d);
  }
  function syncNow(cb) {
    if (!cfg || !cfg.token) { if (cb) cb('nosetup'); return; }
    if (syncing) { again = true; if (cb) cb('busy'); return; }
    syncing = true;
    /* قفل الأمان: أي نداء مايرجعش (اتصال مقطوع في النص، رد بيعلق) كان بيسيب syncing=true للأبد،
       وكل محاولة بعدها كانت ترد «busy» والشاشة تفضل معلقة لحد reload. */
    var settled = false;
    var guard = setTimeout(function () {
      if (settled) return;
      settled = true;
      syncing = false; again = false;
      lastErr = 'المزامنة علّقت من غير رد — هحاول تاني لوحدي';
      try { saveOut(); } catch (e0) {}
      try { paint(); } catch (e1) {}
      scheduleRetry();
      if (cb) cb(lastErr);
    }, 32000);
    var finish = function (err, r) {
      if (settled) return;
      settled = true;
      try { clearTimeout(guard); } catch (e2) {}
      handle(err, r);
    };
    var batch = out.slice(0, CHUNK);
    /* التكرار ممنوع بالتصميم: كل عملية في ops ليها مفتاح ثابت (k|p) والسيرفر بيدمج بالمفتاح،
       فالرد الضايع بعد كتابة السيرفر مايعملش نسخة تانية. لو حد غيّر شكل ops لازم يحافظ على ده. */
    api('/api/sync', { since: meta.rev || 0, ops: batch, dev: devId(), edition: editionNow() }, finish);
    function handle(err, r) {
      syncing = false;
      if (err || !r || !r.ok) {
        /* الدفعة لسه في الطابور: مفيش سجل بيتشال غير لما السيرفر يأكد */
        lastErr = (r && r.message) || (err && err.message) || 'مفيش نت';
        if (r && r.error === 'auth') { cfg.token = ''; saveCfg(); }
        if (r && r.error === 'edition_mismatch') { lastErr = 'المتجر ده على النسخة التانية'; }
        if (r && r.ent) saveEnt(r.ent);
        saveOut();
        paint();
        /* خطأ السيرفر (500 وأخواته) بيتعامل زي انقطاع الشبكة: إعادة محاولة تلقائية بالتباعد */
        scheduleRetry();
        if (cb) cb(lastErr);
        return;
      }
      lastErr = '';
      clearRetry();
      if (r.ent) saveEnt(r.ent);
      if (r.blocked === 'expired') lastErr = 'الاشتراك منتهي — المزامنة موقوفة';
      if (batch.length) {
        /* بنشيل الدفعة اللي اتأكدت بس — أي عملية اتضافت في النص بتفضل في الطابور */
        var ack = {};
        batch.forEach(function (op) { ack[op.n] = 1; });
        var before = out.length;
        out = out.filter(function (op) { return !ack[op.n]; });
        var done = before - out.length;
        lastSent += done;
        meta.sent = (Number(meta.sent) || 0) + done;
        saveOut();
      }
      var changed = 0;
      var rows = r.rows || [];
      var pend = pendingPaths();
      for (var i = 0; i < rows.length; i++) {
        if (pend[rows[i].k + '|' + rows[i].p]) continue;   /* عندنا تعديل محلي لسه مرفوعش */
        changed += applyRow(rows[i]);
      }
      meta.rev = r.more ? (r.cursor || meta.rev) : (r.rev || meta.rev);
      meta.last = now();
      meta.conflicts = r.conflicts || 0;
      saveMeta();
      normalizeDoc();
      if (changed) notify(changed);
      paint();
      /* لسه فيه دفعات: بنكمّل، والرد النهائي بيوصل لما الطابور يخلص أو يحصل خطأ —
         مش بنقول «تم» والطابور لسه فيه حاجة */
      if (out.length || r.more) { setTimeout(function () { syncNow(cb); }, 250); return; }
      if (again) { again = false; setTimeout(function () { syncNow(); }, 300); }
      if (cb) cb(null, r);
    }
  }
  function schedule() {
    if (!cfg || !cfg.token) return;
    if (dirtyTimer) clearTimeout(dirtyTimer);
    dirtyTimer = setTimeout(function () { dirtyTimer = null; syncNow(); }, 1500);
  }

  /* ---------- إشعار الشاشة ---------- */
  /* الشاشة المفتوحة لازم تترسم من البيانات الجديدة بعد أي مزامنة ناجحة.
     قبل كده كنا بنستخدم آخر مسار اتفتح من QShell.go، والتنقّل من القايمة مش بيمرّ عليه،
     فالشاشة كانت تفضل على القديم لحد ما المستخدم يعمل reload. */
  function notify(n) {
    pendingRefresh += n;
    try {
      if (window.QUI && window.QUI.toast) window.QUI.toast('وصل ' + n + ' تغيير من جهاز تاني', 3500);
    } catch (e) {}
    var a = document.activeElement;
    var typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
    if (typing || modalOpen()) { showNewBar(); return; }
    repaintNow();
  }
  function modalOpen() {
    try {
      var h = document.getElementById('qmH');
      return !!(h && h.style.display && h.style.display !== 'none' && String(h.innerHTML || '').trim());
    } catch (e) { return false; }
  }
  function currentRoute() {
    try { if (window.__lastRoute) return window.__lastRoute; } catch (e) {}
    return lastRoute || 'hub';
  }
  function repaintNow() {
    pendingRefresh = 0;
    hideNewBar();
    var r = currentRoute(), sc = 0;
    try { sc = window.scrollY || window.pageYOffset || 0; } catch (e) {}
    try {
      if (window.QShell && window.QShell.go) window.QShell.go(r);
      else if (window.__qarar2 && window.__qarar2.go) window.__qarar2.go(r);
    } catch (e) {}
    try { if (r === 'invoices' && window.QInvoices && window.QInvoices.paint) window.QInvoices.paint(); } catch (e) {}
    try { if (r === 'cashbox' && window.QCashbox && window.QCashbox.paint) window.QCashbox.paint(); } catch (e) {}
    try { if (r === 'stock' && window.QStockPro && window.QStockPro.render) window.QStockPro.render(); } catch (e) {}
    try { if (r === 'crm' && window.QCRM && window.QCRM.refresh) window.QCRM.refresh(); } catch (e) {}
    try { window.scrollTo(0, sc); } catch (e) {}
  }
  /* شريط «في بيانات جديدة» — بيظهر بس لما مانقدرش نعيد الرسم (المستخدم بيكتب أو فاتح نافذة) */
  function newBar() {
    var el = document.getElementById('qsNewBar');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'qsNewBar';
    el.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:9990;display:none;' +
      'align-items:center;gap:10px;padding:9px 12px;border-radius:12px;background:#111827;color:#fff;' +
      'box-shadow:0 8px 24px rgba(0,0,0,.28);font-size:13px;max-width:calc(100% - 24px)';
    el.innerHTML = '<span>في بيانات جديدة من جهاز تاني</span>' +
      '<button type="button" id="qsNewGo" style="border:0;border-radius:8px;padding:6px 10px;background:#22C55E;' +
      'color:#06210f;font-weight:800;font-size:12.5px;cursor:pointer;font-family:inherit">حدّث الشاشة</button>';
    try {
      el.querySelector('#qsNewGo').onclick = function () { repaintNow(); };
      document.body.appendChild(el);
    } catch (e) {}
    return el;
  }
  function showNewBar() { try { newBar().style.display = 'flex'; } catch (e) {} }
  function hideNewBar() { try { var el = document.getElementById('qsNewBar'); if (el) el.style.display = 'none'; } catch (e) {} }

  /* تبويب تاني على نفس الجهاز بيكتب في نفس التخزين: المتصفح بيبعت حدث storage للتبويبات التانية.
     البيانات بتتغير تحت الشاشة المفتوحة من غير أي مزامنة، والمزامنة نفسها مابتشوفش «تغيير»
     لأن السجل بقى موجود بنفس المحتوى — فالشاشة كانت تفضل على القديم. */
  var storageTimer = null, storageFirstAt = 0;
  try {
    window.addEventListener('storage', function (e) {
      try {
        var k = String((e && e.key) || '');
        if (k.indexOf('qarar2.') !== 0) return;
        if (k.indexOf('qarar2.sync.') === 0) return;
        /* تأخير قصير عشان موجة كتابة واحدة ماتعملش عشر إعادات رسم، بس بحد أقصى:
           لو الكتابة مستمرة، التأخير مايفضلش يتأجل للأبد (ده اللي كان بيخلي الشاشة ماتتحدثش). */
        var nowTs = Date.now();
        if (!storageFirstAt) storageFirstAt = nowTs;
        if (storageTimer) clearTimeout(storageTimer);
        var delayMs = (nowTs - storageFirstAt > 1800) ? 0 : 500;
        storageTimer = setTimeout(function () {
          storageTimer = null;
          storageFirstAt = 0;
          try { window.__qsFires = (window.__qsFires || 0) + 1; } catch (eF) {}
          var a = document.activeElement;
          var typing = a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT');
          if (typing || modalOpen()) { showNewBar(); return; }
          repaintNow();
        }, delayMs);
      } catch (e2) {}
    });
    window.__qsyncStorage = 1;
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
      err: lastErr,
      online: (typeof navigator !== 'undefined' && navigator.onLine !== false),
      dev: devId()
    };
  }
  function paint() {
    try {
      var el = document.getElementById('qsxStat');
      if (el && document.getElementById('view') && document.getElementById('view').contains(el)) {
        el.innerHTML = statBlock();
      }
      var t = document.getElementById('qsxCode');
      if (t && cfg) t.textContent = cfg.code || '';
    } catch (e) {}
    paintAuth();
  }
  function paintAuth() {
    try {
      var rows = document.querySelectorAll('.telemetry .row');
      for (var i = 0; i < rows.length; i++) {
        var lab = rows[i].querySelector('span');
        if (lab && /حالة السيرفر/.test(lab.textContent)) {
          var b = rows[i].querySelector('b');
          if (!b) continue;
          if (cfg && cfg.token) {
            b.textContent = meta.last ? 'متصل — آخر مزامنة ' + timeAgo(meta.last) : 'متصل';
            b.style.color = '#22C55E';
          } else {
            b.textContent = 'مش متصل — نسخة محلية';
          }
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
    var dot = s.online ? (s.err ? '#F59E0B' : '#22C55E') : '#9CA3AF';
    /* الشاشة بتقول الحقيقة: اللي اترفع فعلًا واللي لسه في الانتظار — مفيش نجاح كداب */
    var txt = !s.online ? ('مفيش نت — ' + (s.pending ? fmtNum(s.pending) + ' تغيير في الانتظار، هيتعاد لوحده أول ما يرجع' : 'كل حاجة اترفعت'))
      : s.err ? ('آخر محاولة فشلت: ' + esc(s.err) + (s.pending ? ' · ' + fmtNum(s.pending) + ' في الانتظار' : ''))
      : s.pending ? ('متصل — اترفع ' + fmtNum(s.sent) + ' · لسه في الانتظار ' + fmtNum(s.pending))
      : 'متصل — كل حاجة اترفعت';
    return '<div style="display:flex;align-items:center;gap:9px;margin-bottom:8px">' +
      '<span style="width:11px;height:11px;border-radius:50%;background:' + dot + ';display:inline-block"></span>' +
      '<b style="font-size:14px">' + esc(cfg.shop || 'متجر') + '</b>' +
      '<span style="font-size:12px;color:var(--text-2,#6b7280)">' + txt + '</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:9px;margin-top:10px">' +
      stat('كود المتجر', '<span id="qsxCode" class="mono" style="font-size:17px;letter-spacing:.08em">' + esc(cfg.code || '') + '</span>') +
      stat('آخر مزامنة', esc(timeAgo(s.last))) +
      stat('اترفع', fmtNum(s.sent) + ' تغيير') +
      stat('في الانتظار', s.queue ? fmtNum(s.queue) + ' تغيير' : 'مفيش') +
      stat('تعارضات', (meta.conflicts || 0) ? meta.conflicts : 'مفيش') +
      '</div>';
  }
  function fmtNum(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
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
      '<div class="desc">بيانات المتجر بتتحفظ على النت كمان — تفتحها من أي جهاز، ومفيش حاجة بتضيع لو المتصفح اتمسح.</div></div></div>';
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
            : '<div style="font-size:13px;color:var(--text-2,#6b7280);line-height:1.9;margin-bottom:10px">اكتب كود المتجر وكلمة السر اللي عملتهم فوق — هتتنزّل بيانات المتجر كلها على الجهاز ده.</div>') +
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
    api('/api/shop', { name: name, pin: pin, edition: editionNow() }, function (err, r) {
      if (err || !r || !r.ok) { if (cb) cb((r && r.message) || 'مش قادر أوصل للسيرفر'); return; }
      cfg = { code: r.shop.code, shop: r.shop.name || name, shopId: r.shop.id, token: r.token };
      saveCfg();
      meta = { rev: 0, last: 0 };
      saveMeta();
      out = [];
      saveOut();
      pushSnapshot(function (e2) {
        if (cb) cb(e2 || null, { code: r.shop.code, shop: cfg.shop });
      });
    });
  }

  /* جهاز جديد: ينزّل بيانات المتجر */
  /* جهاز جديد يدخل على متجر موجود.
     لو المتجر على السيرفر فاضي: بيانات الجهاز ده هي اللي تترفع (ربط من غير ما يكتب حاجة).
     لو فيه بيانات: بناخد نسخة أمان من الجهاز، بنمسح، وبننزّل بيانات المتجر. */
  function joinShop(code, pin, cb) {
    code = String(code || '').trim().toUpperCase();
    if (!code || !pin) { if (cb) cb('اكتب الكود وكلمة السر'); return; }
    api('/api/login', { code: code, pin: pin }, function (err, r) {
      if (err || !r || !r.ok) { if (cb) cb((r && r.message) || 'مش قادر أوصل للسيرفر'); return; }
      cfg = { code: r.shop.code, shop: r.shop.name, shopId: r.shop.id, token: r.token };
      saveCfg();
      api('/api/info', {}, function (e1, info) {
        var onServer = (info && info.ok) ? (info.records || 0) : -1;
        if (onServer === 0) {
          /* متجر فاضي — ارفع اللي على الجهاز ده تلقائي */
          meta = { rev: 0, last: 0 };
          saveMeta();
          out = [];
          saveOut();
          applying = true;
          pushSnapshot(function (e2) {
            applying = false;
            if (e2) { if (cb) cb('الرفع وقف: ' + e2); return; }
            syncNow(function (e3) {
              if (e3) { if (cb) cb('المزامنة: ' + e3); return; }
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
        for (i = 0; i < keys.length; i++) lsDel(keys[i]);
        var rounds = 0;
        (function pull() {
          rounds++;
          if (rounds > 60) { applying = false; if (cb) cb('البيانات كبيرة — كمّل من «زامن الآن»'); return; }
          syncNow(function (e2, res) {
            if (e2) { applying = false; if (cb) cb('التنزيل وقف: ' + e2); return; }
            if (res && res.more) { setTimeout(pull, 120); return; }
            applying = false;
            normalizeDoc();
            var adopted = adoptDoc();
            /* نسخة الحساب تتحدّث كمان عشان إعادة التحميل تلاقي نفس المستند */
            try { if (window.QPersist && window.QPersist.flush) window.QPersist.flush('join'); } catch (x4) {}
            /* الشاشات ات رسمت قبل التنزيل، فبنعيد التحميل مرة واحدة بعد ما كل حاجة اتكتبت
               عشان المستخدم يشوف أصنافه وفواتيره على طول بدل أصفار */
            try { saveCfg(); saveMeta(); } catch (x5) {}
            if (cb) cb(null, { code: cfg.code, shop: cfg.shop, rev: meta.rev, downloaded: true, adopted: adopted });
            try { setTimeout(function () { try { location.reload(); } catch (x6) {} }, 400); } catch (x7) {}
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
        if (e) { msg('qsMsg2', e, '#B91C1C'); return; }
        clearPrefill();
        msg('qsMsg2', r && r.uploaded ? 'تم — بيانات جهازك اترفعت على المتجر' : 'تم — بيانات المتجر اتنزّلت', '#15803D');
        setTimeout(function () { location.reload(); }, 1200);
      });
    },
    uiSync: function () {
      msg('qsMsg', 'بزامن…');
      syncNow(function (e) {
        if (e) { msg('qsMsg', 'المزامنة ما تمتش: ' + e + (out.length ? ' — ' + fmtNum(out.length) + ' تغيير لسه في الانتظار' : ''), '#B91C1C'); return; }
        if (out.length) { msg('qsMsg', 'اترفع جزء — لسه ' + fmtNum(out.length) + ' تغيير في الانتظار، هيتعاد لوحده', '#B45309'); paint(); return; }
        msg('qsMsg', 'تمت المزامنة ' + timeAgo(meta.last) + ' — مفيش حاجة في الانتظار', '#15803D');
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
      api('/api/info', {}, function (err, r) {
        if (err || !r || !r.ok) { msg('qsMsg', 'مش قادر أجيب الحالة', '#B91C1C'); return; }
        msg('qsMsg', 'على السيرفر: ' + r.records + ' سجل · المتجر اتعمل ' + timeAgo(r.shop.created_at) + ' · تعارضات: ' + r.conflicts, '#15803D');
      });
    },
    uiOff: function () {
      if (!confirm('تفصل الجهاز ده عن المتجر؟ البيانات اللي على الجهاز مش هتتمسح.')) return;
      cfg = null; lsDel(KCFG); lsDel(KMETA); out = []; lsDel(KOUT);
      location.reload();
    }
  };

  /* ---------- التشغيل ---------- */
  function boot() {
    cfg = jp(lsGet(KCFG));
    meta = jp(lsGet(KMETA)) || { rev: 0, last: 0 };
    out = jp(lsGet(KOUT)) || [];
    if (!Array.isArray(out)) out = [];
    var keys = syncedKeys();
    for (var i = 0; i < keys.length; i++) shadow[keys[i]] = flatten(lsGet(keys[i]));
    booted = true;
    paintAuth();
    if (cfg && cfg.token) {
      setTimeout(function () { syncNow(); }, 1500);
      setInterval(function () {
        if (document.visibilityState === 'hidden') return;
        if (out.length || !meta.last || now() - meta.last > 45000) syncNow();
      }, 45000);
    }
    window.addEventListener('online', function () {
      if (!cfg || !cfg.token) return;
      clearRetry();
      retryDelay = 3000;
      syncNow();
    });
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
        return origGo.apply(window.QShell, arguments);
      };
      try {
        var s = JSON.parse(localStorage.getItem('qarar2.session') || 'null');
        if (s && s.exp) { /* الجلسة محفوظة */ }
      } catch (e) {}
      window.QShell.registerScreen('cloud-sync', {
        label: 'المزامنة',
        group: 'أدوات',
        icon: 'tools',
        render: render
      });
      boot();
      setTimeout(autoOpen, 800);
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(ready, 200); });
  else setTimeout(ready, 200);

  window.QSync = {
    /* فصل الجهاز عن المتجر من غير تأكيد: بيتنادى لما يتحوّل لحساب تاني،
       عشان حساب جديد مايشدّش بيانات حساب قديم من السيرفر */
    detach: function () {
      try {
        cfg = null; meta = { rev: 0, last: 0 }; out = [];
        lsDel(KCFG); lsDel(KMETA); lsDel(KOUT);
        try { paint(); } catch (e) {}
        return true;
      } catch (e) { return false; }
    },
    state: state,
    sync: syncNow,
    /* إعادة رسم الشاشة المفتوحة من البيانات الجديدة بعد المزامنة + شريط «في بيانات جديدة» */
    notify: notify,
    repaintNow: repaintNow,
    route: currentRoute,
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
    _dbg: function () { return { cfg: cfg, meta: meta, out: out.length, keys: syncedKeys(), shadowKeys: Object.keys(shadow) }; }
  };
})();
