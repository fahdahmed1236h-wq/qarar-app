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
  function untrack(kind, ids) {
    var t = tracked();
    if (t.ids && Array.isArray(t.ids[kind])) {
      var drop = ids || [];
      t.ids[kind] = t.ids[kind].filter(function (id) { return drop.indexOf(id) === -1; });
      if (!t.ids[kind].length) delete t.ids[kind];
      if (!Object.keys(t.ids).length) t.at = '';
      set(TRACK, t);
    }
    return t;
  }
  function count() {
    var t = tracked(), n = 0;
    Object.keys(t.ids || {}).forEach(function (k) { n += (t.ids[k] || []).length; });
    return n;
  }
  function demoDataset() {
    try { var d = window.QD.load(); return !!(d && d.demo === true); } catch (e) { return false; }
  }
  /* بذرة quickstart وحالة قديمة بأصناف موسومة بلا علم: تجريبي معلن برضه */
  function quickstartDemo() {
    try {
      var made = kv('quickstart.demo', null);
      if (made && Array.isArray(made.items) && made.items.length) return made;
    } catch (e) {}
    return null;
  }
  function demoItems() {
    try {
      var d = window.QD.load() || {};
      return (d.items || []).filter(function (x) { return x && x.demo === true; });
    } catch (e) { return []; }
  }
  function active() { return demoDataset() || count() > 0 || !!quickstartDemo() || demoItems().length > 0; }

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
    var qs = quickstartDemo();
    out.quickstartItems = qs ? qs.items.length : 0;
    out.demoItems = demoItems().length;
    return out;
  }

  function purge() {
    var res = { dataset: false, rows: 0 };
    /* بذرة quickstart: المتتبع بالIDs بس، وبيانات حقيقية أُضيفت أثناء
       التجريبي تفضل. QD.blank الشامل فقط لو مفيش أي صف غير تجريبي —
       غير كده تصفيره يمسح شغل حقيقي، وده ممنوع. */
    try {
      var d = window.QD.load() || {};
      var qs = quickstartDemo();
      var qsIds = qs ? (qs.items || []) : [];
      var trackedItemIds = ((tracked().ids || {})['quickstart.items'] || []);
      var removeIds = qsIds.concat(trackedItemIds.filter(function (id) { return qsIds.indexOf(id) === -1; }));
      var items = Array.isArray(d.items) ? d.items : [];
      var realRows = items.filter(function (x) {
        return x && x.demo !== true && removeIds.indexOf(x.id) === -1;
      }).length + (d.orders || []).length + (d.customers || []).length +
        (d.suppliers || []).length + (d.projects || []).length + (d.team || []).length;
      if (demoDataset() && realRows === 0 && removeIds.length === 0) {
        window.QD.blank(); res.dataset = true;
      } else if (removeIds.length || demoDataset()) {
        var beforeN = items.length;
        d.items = items.filter(function (x) { return x && removeIds.indexOf(x.id) === -1; });
        res.rows += beforeN - d.items.length;
        var stillDemo = d.items.some(function (x) { return x && x.demo === true; });
        if (!stillDemo) { d.demo = false; delete d.demoSeededBy; }
        if (window.QD.save) window.QD.save(d);
      }
      if (qs) set('quickstart.demo', null);
    } catch (e) {}
    var t = tracked(), ids = t.ids || {};
    STORES.forEach(function (k) {
      var list = ids[k] || [];
      if (!list.length) return;
      var d = kv(k, null);
      if (!d || !d.items) return;
      var before = d.items.length;
      d.items = d.items.filter(function (x) { return list.indexOf(x.id) < 0 && list.indexOf(x.no) < 0; });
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

  window.QTestData = { begin: begin, record: record, untrack: untrack, count: count, active: active, details: details, purge: purge,
    isDemoDataset: demoDataset, TRACK_KEY: TRACK };
})();
