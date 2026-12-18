/* QARAR 2 — البيانات التجريبية: وسم واضح + مسح آمن.
   المشكلة اللي بيمنعها: مستخدم بيدخل بياناته الحقيقية يلاقي أصناف وفواتير تجريبية مخلوطة معاها.
   القاعدة: البيانات التجريبية معروفة المصدر — إما الداتاسِت اللي التطبيق ولّده لوحده (demo:true)،
   أو سجلات اتعملت في وضع الاختبار واتسجلت في قائمة التتبع. المسح بيمسح دول بس، ومش بيلمس أي حاجة المستخدم عملها. */
(function () {
  var TRACK = 'testdata.track';
  var STORES = ['retail.items', 'retail.invoices', 'retail.credits', 'clinic.appts', 'clinic.files', 'clinic.providers'];

  function kv(k, dflt) { try { var v = window.QStore.kv(k); return v == null ? dflt : v; } catch (e) { return dflt; } }
  function set(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }

  function tracked() { var t = kv(TRACK, null); if (!t || !t.ids) t = { ids: {}, at: '' }; return t; }
  function begin() {
    var t = tracked();
    if (!t.at) { t.at = new Date().toISOString(); set(TRACK, t); }
    return t;
  }
  function record(kind, id) {
    if (!id) return;
    var t = begin();
    t.ids[kind] = t.ids[kind] || [];
    if (t.ids[kind].indexOf(id) < 0) t.ids[kind].push(id);
    set(TRACK, t);
  }
  function count() {
    var t = tracked(), n = 0;
    Object.keys(t.ids || {}).forEach(function (k) { n += (t.ids[k] || []).length; });
    return n;
  }
  function demoDataset() {
    try { var d = window.QD.load(); return !!(d && d.demo === true); } catch (e) { return false; }
  }
  function active() { return demoDataset() || count() > 0; }

  /* تفاصيل اللي هيتشال — عشان الشاشة تقول للمستخدم بالظبط قبل ما يمسح */
  function details() {
    var out = { dataset: demoDataset(), datasetRows: 0, tracked: count(), stores: [] };
    if (out.dataset) {
      try {
        var d = window.QD.load();
        out.datasetRows = (d.items || []).length + (d.orders || []).length + (d.customers || []).length +
          (d.suppliers || []).length + (d.projects || []).length + (d.team || []).length + ((d.expenses || []).length);
      } catch (e) {}
    }
    var t = tracked();
    STORES.forEach(function (k) {
      var n = ((t.ids || {})[k] || []).length;
      if (n) out.stores.push({ key: k, n: n });
    });
    return out;
  }

  function purge() {
    var res = { dataset: false, rows: 0 };
    try { if (demoDataset()) { window.QD.blank(); res.dataset = true; } } catch (e) {}
    var t = tracked(), ids = t.ids || {};
    STORES.forEach(function (k) {
      var list = ids[k] || [];
      if (!list.length) return;
      var d = kv(k, null);
      if (!d || !d.items) return;
      var before = d.items.length;
      d.items = d.items.filter(function (x) { return list.indexOf(x.id) < 0; });
      if (d.items.length !== before) { set(k, d); res.rows += before - d.items.length; }
    });
    /* مصاريف اتفتحت في وضع الاختبار */
    var exp = kv('expenses.v1', null), expIds = ids['expenses.v1'] || [];
    if (exp && exp.items && expIds.length) {
      var b = exp.items.length;
      exp.items = exp.items.filter(function (x) { return expIds.indexOf(x.id) < 0; });
      if (exp.items.length !== b) { set('expenses.v1', exp); res.rows += b - exp.items.length; }
    }
    set(TRACK, { ids: {}, at: '' });
    set('demo.seeded', '');
    set('preview.seeded', '');
    return res;
  }

  window.QTestData = { begin: begin, record: record, count: count, active: active, details: details, purge: purge,
    isDemoDataset: demoDataset, TRACK_KEY: TRACK };
})();
