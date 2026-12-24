/* QARAR 2 — عزل الفروع (Scope) — مكيّف من Origin a26 لمرشح Wave5.
   القاعدة: كل سجل تشغيلي بيتحمل رقم الفرع اللي اتعمل فيه (branchId)، وكل
   شاشة بتقرا فرعها بس. الفرع النشط فاضي = «كل الفروع» (المالك بيشوف الكل).
   السجلات القديمة اللي ملهاش فرع بتتنسِب مرة واحدة للفرع الرئيسي — مش
   للفرع المفتوح وقت الكتابة — عشان ما تتقلبش بين الفروع مع كل تبديل.
   تكييفات عن Origin: قائمة الفروع بتتقرا مرة واحدة لكل عملية ختم (مش
   parse لكل سجل على موبايل ضعيف)، والختم بيطبّع branch بالاسم لـbranchId،
   والترحيل بيكتب عبر QWrite/مباشر (ترحيل نظام، مش كتابة مستخدم تعدي على
   بوابة صلاحيات QStore) وعلَمه ما بيتحطش إلا بعد نجاح الكتابات.
   حدود: الكتابات عبر QWrite.put المباشرة ما بتتختمش هنا (وحداتها بتختم
   بنفسها أو سجلاتها بتتنسب بالترحيل)؛ الفلتر بيخفي سجل بلا فرع لما فرع
   نشط محدد — fail-closed للفرع، والمالك بلا فرع نشط بيشوف الكل. */
(function () {
  'use strict';
  var FLAG = 'scope.v1.done';

  function kv(k) { try { return (window.QStore && window.QStore.kv) ? window.QStore.kv(k) : null; } catch (e) { return null; } }
  function norm(s) {
    return String(s == null ? '' : s).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function branches() { var l = kv('branches'); return Array.isArray(l) ? l : []; }
  function active() { var a = kv('branch'); return a ? String(a) : ''; }
  function primaryOf(L) {
    for (var i = 0; i < L.length; i++) if (L[i] && norm(L[i].name).indexOf('رئيسي') > -1) return String(L[i].id);
    return L.length && L[0] && L[0].id ? String(L[0].id) : '';
  }
  function primary() { return primaryOf(branches()); }
  /* قيمة الفرع ممكن تكون id أو اسم — بنرجّع الـ id دايمًا */
  function matchIn(v, L) {
    if (v == null || v === '') return '';
    var t = String(v), i;
    for (i = 0; i < L.length; i++) if (L[i] && String(L[i].id) === t) return t;
    var n = norm(t);
    if (n === 'الرئيسي' || n === 'رئيسي' || n === 'main' || n === 'الفرع الرئيسي') return primaryOf(L);
    for (i = 0; i < L.length; i++) if (L[i] && norm(L[i].name) === n) return String(L[i].id);
    return '';
  }
  function match(v) { return matchIn(v, branches()); }
  /* فرع السجل: branchId (الحديث) · bid (الموظفين) · branch (اسم أو id قديم) */
  function idOfIn(rec, L) {
    if (!rec || typeof rec !== 'object') return '';
    return matchIn(rec.branchId || rec.bid || rec.branch, L);
  }
  function idOf(rec) { return idOfIn(rec, branches()); }
  /* الفرع اللي السجلات الجديدة بتتحسب عليه */
  function current() { return active() || primary(); }
  function stamp(rec) {
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return rec;
    var L = branches();
    var known = idOfIn(rec, L);
    if (known) { if (!rec.branchId && !rec.bid) rec.branchId = known; return rec; }
    if (rec.branchId || rec.bid) return rec; /* فرع مش في القائمة: ما نعيدش نسبته تخمينًا */
    var c = active() || primaryOf(L);
    if (c) { if (rec.bid !== undefined && rec.branchId === undefined && rec.role && rec.name && !rec.no && !rec.lines) rec.bid = c; else rec.branchId = c; }
    return rec;
  }
  function keep(rec) { var a = active(); if (!a) return true; return idOf(rec) === a; }
  function filter(list) {
    var a = active();
    if (!a) return (list || []).slice();
    var L = branches();
    return (list || []).filter(function (rec) { return idOfIn(rec, L) === a; });
  }
  function scoped(list, allBranches) { return allBranches ? (list || []).slice() : filter(list); }

  /* ===== ترحيل لمرة واحدة: كل سجل قديم من غير فرع بيتنسِب للفرع الرئيسي ===== */
  var MIG = [
    { k: 'invoices.v1', arr: 'items' },
    { k: 'expenses.v1', arr: 'items' },
    { k: 'org.employees', arr: 'items', field: 'bid' },
    { k: 'org.work', arr: 'items', field: 'bid' }
  ];
  function putKv(k, v) {
    try {
      if (window.QWrite && window.QWrite.put) return !!(window.QWrite.put('kv.' + k, v) || {}).ok;
    } catch (e) {}
    try { localStorage.setItem('qarar2.kv.' + k, JSON.stringify(v)); return true; } catch (e2) { return false; }
  }
  function putRaw(fullKey, v) {
    try {
      if (window.QWrite && window.QWrite.put) return !!(window.QWrite.put(fullKey, v) || {}).ok;
    } catch (e) {}
    try { localStorage.setItem('qarar2.' + fullKey, JSON.stringify(v)); return true; } catch (e2) { return false; }
  }
  function stampList(arr, field, b, L) {
    var n = 0;
    (arr || []).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      if (idOfIn(x, L) || x.branchId || x.bid) return;
      if (field === 'bid') x.bid = b; else x.branchId = b;
      n++;
    });
    return n;
  }
  function migrate() {
    if (kv(FLAG)) return 0;
    var L = branches(), b = primaryOf(L);
    if (!b) return 0; /* مفيش فروع لسه: مفيش حاجة تتنسِب، والعلم ما بيتحطش */
    var n = 0, okAll = true, i;
    for (i = 0; i < MIG.length; i++) {
      var m = MIG[i], d = kv(m.k);
      if (!d || !Array.isArray(d[m.arr])) continue;
      var c = stampList(d[m.arr], m.field, b, L);
      if (c) { if (putKv(m.k, d)) n += c; else okAll = false; }
    }
    var crm = kv('crm.v1');
    if (crm && typeof crm === 'object') {
      var cc = 0;
      ['customers', 'suppliers'].forEach(function (coll) {
        if (!crm[coll] || typeof crm[coll] !== 'object') return;
        Object.keys(crm[coll]).forEach(function (id) {
          var x = crm[coll][id];
          if (x && typeof x === 'object' && !idOfIn(x, L) && !x.branchId) { x.branchId = b; cc++; }
        });
      });
      if (cc) { if (putKv('crm.v1', crm)) n += cc; else okAll = false; }
    }
    var cb = kv('cashbox');
    if (cb && Array.isArray(cb.moves)) {
      var cm = stampList(cb.moves, 'branchId', b, L);
      if (cm) { if (putKv('cashbox', cb)) n += cm; else okAll = false; }
    }
    try {
      var doc = null;
      try { doc = JSON.parse(localStorage.getItem('qarar2.data.v1') || 'null'); } catch (e) {}
      if (doc && typeof doc === 'object') {
        var dc = 0;
        dc += stampList(doc.items, 'branchId', b, L);
        dc += stampList(doc.customers, 'branchId', b, L);
        dc += stampList(doc.team, 'branchId', b, L);
        dc += stampList(doc.orders, 'branchId', b, L);
        if (dc) { if (putRaw('data.v1', doc)) n += dc; else okAll = false; }
      }
    } catch (e2) {}
    try {
      var ids = JSON.parse(localStorage.getItem('qarar2.ids.v1') || 'null');
      if (ids && Array.isArray(ids.members)) {
        var im = stampList(ids.members, 'branchId', b, L);
        if (im) {
          try { localStorage.setItem('qarar2.ids.v1', JSON.stringify(ids)); n += im; }
          catch (e3) { okAll = false; }
        }
      }
    } catch (e4) {}
    if (okAll) putKv(FLAG, { at: new Date().toISOString(), branch: b, rows: n });
    return n;
  }

  /* ===== ختم الفرع وقت الكتابة عبر QStore: سجل جديد بيتحمل فرع العملية ===== */
  var SCHEMA = {
    'invoices.v1': [{ a: 'items' }],
    'expenses.v1': [{ a: 'items' }],
    'crm.v1': [{ o: 'customers' }, { o: 'suppliers' }],
    'cashbox': [{ a: 'moves' }],
    'org.employees': [{ a: 'items', f: 'bid' }],
    'org.work': [{ a: 'items', f: 'bid' }],
    'purchasing': [{ a: 'invoices' }, { a: 'pos' }, { a: 'pays' }],
    'payroll': [{ a: 'runs' }, { a: 'items' }],
    'retail': [{ a: 'invoices' }],
    'retail.invoices': [{ a: 'items' }],
    'data.v1': [{ a: 'items' }, { a: 'orders' }, { a: 'customers' }, { a: 'team' }]
  };
  function stampDoc(k, v) {
    var sch = SCHEMA[k];
    if (!sch || !v || typeof v !== 'object') return v;
    var L = branches();
    if (!L.length) return v; /* مفيش فروع: الختم بلا معنى وبيوسّخ السجلات */
    var cur = active() || primaryOf(L);
    if (!cur) return v;
    function stampField(x, f) {
      if (!x || typeof x !== 'object' || x.branchId || x.bid) return;
      var known = x.branch ? matchIn(x.branch, L) : '';
      var target = known || cur;
      if (f === 'bid') x.bid = target; else x.branchId = target;
    }
    sch.forEach(function (s) {
      if (s.a && Array.isArray(v[s.a])) v[s.a].forEach(function (x) { stampField(x, s.f); });
      if (s.o && v[s.o] && typeof v[s.o] === 'object' && !Array.isArray(v[s.o])) {
        Object.keys(v[s.o]).forEach(function (id) { stampField(v[s.o][id], s.f); });
      }
    });
    return v;
  }
  function hook() {
    if (!window.QStore || window.QStore.__scoped) return;
    var kvOrig = window.QStore.setKv, wOrig = window.QStore.write;
    if (typeof kvOrig !== 'function') return;
    window.QStore.setKv = function (k, v) {
      try { if (v && typeof v === 'object') v = stampDoc(String(k).replace(/@.*$/, ''), v); } catch (e) {}
      return kvOrig.apply(window.QStore, arguments.length > 1 ? [k, v] : arguments);
    };
    if (wOrig) {
      window.QStore.write = function (doc) {
        try { if (doc && typeof doc === 'object') doc = stampDoc('data.v1', doc); } catch (e) {}
        return wOrig.call(window.QStore, doc);
      };
    }
    window.QStore.__scoped = 1;
  }

  window.QScope = {
    active: active, primary: primary, current: current, match: match, idOf: idOf,
    stamp: stamp, keep: keep, filter: filter, scoped: scoped, branches: branches,
    migrate: migrate, hook: hook
  };

  function boot() { try { hook(); } catch (e) {} }
  /* الترحيل بعد ما المزامنة تقلع (~200ms) عشان تعديلات الفروع تترفع معاها،
     وإعادة محاولة لو الفروع اتعملت بعد أول محاولة (العلم ما اتحطش) */
  function migrateLater() { try { migrate(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  setTimeout(boot, 300);
  setTimeout(migrateLater, 1200);
  setTimeout(migrateLater, 3000);
  setTimeout(migrateLater, 10000);
})();
