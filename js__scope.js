/* QARAR 2 — عزل الفروع (Scope)
   القاعدة: كل سجل تشغيلي بيتحمل رقم الفرع اللي اتعمل فيه (branchId)، وكل شاشة بتقرا
   فرعها بس. الفرع النشط فاضي = «كل الفروع» (المالك بيشوف الكل).
   السجلات القديمة اللي ملهاش فرع بتتنسِب مرة واحدة لفرعها الأساسي (الرئيسي) — مش للفرع
   المفتوح وقت الكتابة — عشان ما تتقلبش بين الفروع مع كل تبديل.
   الملف ده مابيغيّرش شكل أي وحدة: بيحط رقم الفرع وقت الكتابة (stamp) وبيوفّر فلتر للقراءة. */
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
  function primary() {
    var L = branches(), i;
    for (i = 0; i < L.length; i++) if (L[i] && norm(L[i].name).indexOf('رئيسي') > -1) return String(L[i].id);
    return L.length && L[0] && L[0].id ? String(L[0].id) : '';
  }
  /* قيمة الفرع ممكن تكون id أو اسم — بنرجّع الـ id دايمًا */
  function match(v) {
    if (v == null || v === '') return '';
    var L = branches(), i, t = String(v);
    for (i = 0; i < L.length; i++) if (L[i] && String(L[i].id) === t) return t;
    var n = norm(t);
    if (n === 'الرئيسي' || n === 'رئيسي' || n === 'main' || n === 'الفرع الرئيسي') return primary();
    for (i = 0; i < L.length; i++) if (L[i] && norm(L[i].name) === n) return String(L[i].id);
    return '';
  }
  /* فرع السجل: branchId (الحديث) · bid (الموظفين) · branch (اسم أو id قديم) */
  function idOf(rec) {
    if (!rec || typeof rec !== 'object') return '';
    var v = rec.branchId || rec.bid || rec.branch;
    return match(v);
  }
  /* الفرع اللي السجلات الجديدة بتتحسب عليه */
  function current() { return active() || primary(); }
  function stamp(rec) {
    if (!rec || typeof rec !== 'object' || Array.isArray(rec)) return rec;
    if (rec.branchId || rec.bid) return rec;
    var c = current();
    if (c) { if (rec.bid !== undefined && rec.branchId === undefined && rec.role && rec.name && !rec.no && !rec.lines) rec.bid = c; else rec.branchId = c; }
    return rec;
  }
  function keep(rec) { var a = active(); if (!a) return true; return idOf(rec) === a; }
  function filter(list) { return (list || []).filter(keep); }
  function scoped(list, allBranches) { return allBranches ? (list || []).slice() : filter(list); }

  /* ===== ترحيل لمرة واحدة: كل سجل قديم من غير فرع بيتنسِب للفرع الرئيسي ===== */
  var MIG = [
    { k: 'invoices.v1', arr: 'items' },
    { k: 'expenses.v1', arr: 'items' },
    { k: 'org.employees', arr: 'items', field: 'bid' },
    { k: 'org.work', arr: 'items', field: 'bid' }
  ];
  function put(k, v) {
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
  function stampList(arr, field, b) {
    var n = 0;
    (arr || []).forEach(function (x) {
      if (!x || typeof x !== 'object') return;
      if (idOf(x)) return;
      if (field === 'bid') x.bid = b; else x.branchId = b;
      n++;
    });
    return n;
  }
  function migrate() {
    if (kv(FLAG)) return 0;
    var b = primary();
    if (!b) return 0;            /* مفيش فروع لسه: مفيش حاجة تتنسِب */
    var n = 0, i;
    for (i = 0; i < MIG.length; i++) {
      var m = MIG[i], d = kv(m.k);
      if (!d || !Array.isArray(d[m.arr])) continue;
      var c = stampList(d[m.arr], m.field, b);
      if (c) { put(m.k, d); n += c; }
    }
    /* العملاء والموردين: كائن بمفاتيح */
    var crm = kv('crm.v1');
    if (crm && crm.customers && typeof crm.customers === 'object') {
      var cc = 0;
      Object.keys(crm.customers).forEach(function (id) {
        var x = crm.customers[id];
        if (x && typeof x === 'object' && !idOf(x)) { x.branchId = b; cc++; }
      });
      if (cc) { put('crm.v1', crm); n += cc; }
    }
    /* الخزنة: حركات */
    var cb = kv('cashbox');
    if (cb && Array.isArray(cb.moves)) {
      var cm = stampList(cb.moves, 'branchId', b);
      if (cm) { put('cashbox', cb); n += cm; }
    }
    /* المستند الأساسي: أصناف/عملاء/موظفين/طلبات */
    try {
      var doc = kv('data.v1');
      if (doc && typeof doc === 'object') {
        var dc = 0;
        dc += stampList(doc.items, 'branchId', b);
        dc += stampList(doc.customers, 'branchId', b);
        dc += stampList(doc.team, 'branchId', b);
        dc += stampList(doc.orders, 'branchId', b);
        if (dc) { putRaw('data.v1', doc); n += dc; }
      }
    } catch (e) {}
    /* أعضاء الـ ID */
    try {
      var ids = JSON.parse(localStorage.getItem('qarar2.ids.v1') || 'null');
      if (ids && Array.isArray(ids.members)) {
        var im = stampList(ids.members, 'branchId', b);
        if (im) { localStorage.setItem('qarar2.ids.v1', JSON.stringify(ids)); n += im; }
      }
    } catch (e2) {}
    try { window.QWrite ? window.QWrite.put('kv.' + FLAG, { at: new Date().toISOString(), branch: b, rows: n }) : localStorage.setItem('qarar2.kv.' + FLAG, '1'); } catch (e3) {}
    return n;
  }

  /* ===== ختم الفرع وقت الكتابة: أي سجل جديد بيتحمل فرع العملية الحالية ===== */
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
    'data.v1': [{ a: 'items' }, { a: 'orders' }, { a: 'customers' }, { a: 'team' }]
  };
  function stampDoc(k, v) {
    var sch = SCHEMA[k];
    if (!sch || !v || typeof v !== 'object') return v;
    sch.forEach(function (s) {
      if (s.a && Array.isArray(v[s.a])) v[s.a].forEach(function (x) { if (x && typeof x === 'object') stampField(x, s.f); });
      if (s.o && v[s.o] && typeof v[s.o] === 'object' && !Array.isArray(v[s.o])) {
        Object.keys(v[s.o]).forEach(function (id) { var x = v[s.o][id]; if (x && typeof x === 'object') stampField(x, s.f); });
      }
    });
    return v;
  }
  function stampField(x, f) {
    if (idOf(x)) return;
    var c = current();
    if (!c) return;
    if (f === 'bid') x.bid = c; else x.branchId = c;
  }
  function hook() {
    if (!window.QStore || window.QStore.__scoped) return;
    var kvOrig = window.QStore.setKv, wOrig = window.QStore.write;
    window.QStore.setKv = function (k, v) {
      try { if (typeof v === 'object') v = stampDoc(String(k), v); } catch (e) {}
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
  /* الترحيل بعد ما المزامنة تشتغل (بتشتغل بعد ~200ms) عشان تعديلات الفروع تترفع معاها */
  function migrateLater() { try { migrate(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
  setTimeout(boot, 300);
  setTimeout(migrateLater, 1200);
  setTimeout(migrateLater, 3000);
})();
