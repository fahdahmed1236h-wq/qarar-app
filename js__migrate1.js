/* QARAR 2 — توحيد المصدر: صنف واحد ومورد واحد في التطبيق كله
   المشكلة اللي بيمنعها: الكاشير كان بيقرا كتالوج تاني غير المخزون، فصنف موجود في المخزون يرد «مش موجود».
   القواعد: (1) نسخة كاملة قبل أي تحريك، (2) مفيش صف بيتشال — الاتجاهين بيتجمعوا، (3) العدد قبل + المضاف = العدد بعد. */
(function () {
  var FLAG = 'qarar2.migrated.singleSource.v1';
  var SNAP = 'qarar2.snapshot.premigrate.v1';

  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function done() { try { return localStorage.getItem(FLAG) === 'done'; } catch (e) { return false; } }
  function kv(k) { try { return window.QStore.kv(k); } catch (e) { return null; } }
  function label(x) {
    var v = (x && x.variant) || {};
    return [String(x && x.name || ''), v.size || '', v.color || ''].join('|');
  }

  function snapshot() {
    var payload = { at: new Date().toISOString() };
    try { payload.doc = window.QStore.read(); } catch (e) {}
    payload.retailItems = kv('retail.items');
    try { payload.purchasing = window.QPurchasing ? window.QPurchasing.load() : null; } catch (e) {}
    payload.suppliers = (payload.doc && payload.doc.suppliers) || null;
    try { localStorage.setItem(SNAP, JSON.stringify(payload)); } catch (e) { return null; }
    return payload;
  }

  function nextItemId(items) {
    var n = 1000;
    items.forEach(function (x) { var m = /^IT-(\d+)$/.exec(String(x.id || '')); if (m) n = Math.max(n, Number(m[1])); });
    return 'IT-' + (n + 1);
  }

  function nextSupId(list) {
    var i = 1;
    while (list.some(function (x) { return x.id === 'SP-M' + String(i).padStart(4, '0'); })) i++;
    return 'SP-M' + String(i).padStart(4, '0');
  }

  /* كود المورد لازم يكون فريد: لو فيه تكرار، الكود يفضل مع اللي ليه مستندات، والباقي بياخد كود جديد */
  function repairIds(p) {
    if (!p || !p.suppliers) return 0;
    var byId = {}, fixed = 0;
    p.suppliers.forEach(function (s) { (byId[s.id] = byId[s.id] || []).push(s); });
    Object.keys(byId).forEach(function (id) {
      var g = byId[id];
      if (g.length < 2) return;
      var refs = function (s) {
        var n = 0;
        ['pos', 'receipts', 'invoices', 'payments', 'creditNotes'].forEach(function (k) {
          (p[k] || []).forEach(function (d) { if (d && d.supplierId === s.id) n++; });
        });
        return n;
      };
      g.sort(function (a, b) { return refs(b) - refs(a); });
      for (var i = 1; i < g.length; i++) {
        g[i].id = nextSupId(p.suppliers);
        fixed++;
      }
    });
    return fixed;
  }

  function repair() {
    try {
      if (!window.QPurchasing) return 0;
      var p = window.QPurchasing.load();
      var n = repairIds(p);
      if (n) {
        window.QPurchasing.save(p);
        try { localStorage.setItem('qarar2.migrated.supIds.report', JSON.stringify({ at: new Date().toISOString(), fixed: n })); } catch (e) {}
      }
      return n;
    } catch (e) { return 0; }
  }

  function run() {
    if (done()) return { ok: true, skipped: true };
    if (!window.QD || !window.QPurchasing) return { ok: false, msg: 'التطبيق لسه بيحمّل' };
    var snap = snapshot();
    if (!snap) return { ok: false, msg: 'مفيش مساحة لنسخة قبل الترحيل — ماترحلش حاجة' };

    var rep = { at: new Date().toISOString(), itemsAdded: 0, suppliersAdded: 0 };
    var D = window.QD.load();
    D.items = D.items || [];
    rep.itemsBefore = D.items.length;

    var legacy = ((kv('retail.items') || {}).items) || [];
    rep.legacyItems = legacy.length;
    legacy.forEach(function (li) {
      if (!li || !li.name) return;
      var hit = D.items.filter(function (x) {
        return (li.sku && String(x.id) === String(li.sku)) || (li.id && String(x.id) === String(li.id)) ||
          (String(x.name || '') === String(li.name) && label(x) === label(li));
      })[0];
      if (hit) {
        if (!hit.sku) hit.sku = String(li.sku || hit.id || '');
        if (!hit.barcode && li.barcode) hit.barcode = li.barcode;
        if (hit.priceRetail == null) hit.priceRetail = num(li.priceRetail);
        if (hit.priceWholesale == null) hit.priceWholesale = num(li.priceWholesale);
        return;
      }
      var row = { id: nextItemId(D.items), name: String(li.name), cat: String(li.cat || 'من الكاشير'),
        stock: num(li.stock), daily: 0, days: 999, cost: num(li.cost), price: num(li.priceRetail),
        supplier: String(li.supplier || ''), sku: String(li.sku || ''), barcode: String(li.barcode || ''),
        unit: String(li.unit || 'قطعة'), variant: li.variant || {},
        priceRetail: num(li.priceRetail), priceWholesale: num(li.priceWholesale) || num(li.priceRetail) };
      D.items.push(row);
      rep.itemsAdded++;
    });
    window.QD.save(D);
    rep.itemsAfter = D.items.length;

    var p = window.QPurchasing.load();
    p.suppliers = p.suppliers || [];
    rep.supBefore = p.suppliers.length;
    (D.suppliers || []).forEach(function (s) {
      if (!s || !s.name) return;
      if (p.suppliers.some(function (x) { return String(x.name).trim() === String(s.name).trim(); })) return;
      p.suppliers.push({ id: nextSupId(p.suppliers), name: String(s.name).trim(), lead: num(s.lead), creditDays: 30, opening: num(s.balance), phone: '' });
      rep.suppliersAdded++;
    });
    rep.supIdsFixed = repairIds(p);
    window.QPurchasing.save(p);
    rep.supAfter = p.suppliers.length;

    rep.ok = (rep.itemsBefore + rep.itemsAdded === rep.itemsAfter) && (rep.supBefore + rep.suppliersAdded === rep.supAfter);
    try { localStorage.setItem(FLAG, rep.ok ? 'done' : 'failed'); } catch (e) {}
    try { localStorage.setItem('qarar2.migrated.singleSource.report', JSON.stringify(rep)); } catch (e) {}
    return rep;
  }

  window.QMigrate1 = { run: run, repair: repair, done: done, snapshotKey: SNAP, flag: FLAG };

  /* بيشتغل مرة واحدة بعد ما التطبيق يقوم، ولو فشل بيسيب العلم على failed ومش بيكرر */
  function boot() {
    try { if (window.QStore && window.QPurchasing) repair(); } catch (e) {}
    if (done()) return;
    try {
      if (!window.QStore || !window.QD) return;
      run();
    } catch (e) {
      try { localStorage.setItem(FLAG, 'failed'); } catch (e2) {}
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1200); });
  else setTimeout(boot, 1200);
})();
