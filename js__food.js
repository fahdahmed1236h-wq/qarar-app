/* QARAR 2 — طبقة الأغذية: صلاحية وتشغيلات (FEFO)، بيع بالوزن، هالك يومي، وإنتاج يومي.
   دي الافتراضات اللي عائلة الأغذية بتكسر فيها محرك التجزئة:
   - الصنف له صلاحية وتشغيلة، والبيع بيخصم من الأقرب انتهاءً الأول (مش أي رصيد).
   - الوزن: كمية كسرية بسعر الكيلو.
   - هالك يومي متوقع = مصروف تشغيل بسببه، مش فرق جرد ولا تلف مرتجع.
   - إنتاج يومي: خامة بتتحول لمنتج بتكلفة يومية، والمنتج بيطلع بتشغيلة وصلاحية.
   - مرتجع الأغذية مايرجعش للرف لأسباب سلامة — بيروح هالك أو حجر. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function nowIso() { return new Date().toISOString(); }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }
  function dayKey(d) { var x = new Date(d || Date.now()); return window.QDay.iso(x); }

  /* ===== التشغيلات والصلاحية ===== */
  function batchDb() { var d = load('food.batches', { items: [] }); d.items = d.items || []; return d; }
  function batches(sku) {
    var all = batchDb().items.filter(function (b) { return !sku || b.sku === sku; });
    return all.sort(function (a, b) { return new Date(a.expiry) - new Date(b.expiry); });
  }
  /* إضافة تشغيلة: لازم صلاحية، وبتتسجل بتاريخها وتكلفتها */
  function addBatch(o) {
    o = o || {};
    var it = window.QItems ? window.QItems.find(o.sku || o.barcode || o.name) : null;
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    var qty = num(o.qty);
    if (qty <= 0) return { ok: false, msg: 'كمية التشغيلة لازم تكون أكبر من صفر' };
    if (!o.expiry) return { ok: false, msg: 'التشغيلة لازم يكون لها تاريخ صلاحية' };
    var d = batchDb();
    var rec = { id: uid('BT'), sku: it.sku, label: window.QItems.label(it), lot: String(o.lot || '').trim() || ('LOT-' + String(d.items.length + 1).padStart(4, '0')),
      qty: qty, expiry: o.expiry, cost: num(o.cost != null ? o.cost : it.cost), at: nowIso(), source: o.source || 'شراء' };
    d.items.push(rec); save('food.batches', d);
    /* رصيد الصنف بيزيد مع التشغيلة */
    if (window.QItems && window.QItems.adjust) window.QItems.adjust(it.id, qty, 'تشغيلة ' + rec.lot, rec.id);
    audit('تشغيلة ' + rec.lot + ' — ' + rec.label + ' ' + qty + ' (صلاحية ' + o.expiry + ')', { module: 'food' });
    return { ok: true, batch: rec };
  }
  /* خصم FEFO: من الأقرب انتهاءً الأول، وبيرجع اللي اتصرف بالتشغيلة */
  function consumeFefo(sku, qty) {
    var need = num(qty), d = batchDb(), used = [];
    var list = d.items.filter(function (b) { return b.sku === sku && num(b.qty) > 0; })
      .sort(function (a, b) { return new Date(a.expiry) - new Date(b.expiry); });
    for (var i = 0; i < list.length && need > 0.0001; i++) {
      var b = list[i], take = Math.min(num(b.qty), need);
      b.qty = num(b.qty) - take; need -= take;
      used.push({ lot: b.lot, qty: take, expiry: b.expiry, id: b.id });
    }
    if (need > 0.0001) return { ok: false, msg: 'مفيش تشغيلات كفاية للصنف (ناقص ' + need + ')' };
    save('food.batches', d);
    return { ok: true, used: used };
  }
  function expiringSoon(days) {
    var cut = Date.now() + num(days || 3) * 86400000;
    return batches().filter(function (b) { return num(b.qty) > 0 && new Date(b.expiry).getTime() <= cut; });
  }
  function expired() {
    return batches().filter(function (b) { return num(b.qty) > 0 && new Date(b.expiry).getTime() < Date.now(); });
  }

  /* ===== البيع بالوزن (كمية كسرية) ===== */
  function sellWeight(o) {
    o = o || {};
    var it = window.QItems ? window.QItems.find(o.sku || o.barcode || o.name) : null;
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    var kg = num(o.kg);
    if (kg <= 0) return { ok: false, msg: 'الوزن لازم يكون أكبر من صفر' };
    var pricePerKg = o.pricePerKg != null ? num(o.pricePerKg) : (it.unit === 'كيلو' ? num(it.priceRetail) : 0);
    if (!pricePerKg) return { ok: false, msg: 'الصنف مش متسعر بالكيلو — اكتب سعر الكيلو' };
    if (window.QBatchGuard && window.QBatchGuard.guard) {
      var bgw = window.QBatchGuard.guard({ itemId: it.id, sku: it.sku, name: it.name,
        qty: kg, stock: num(it.stock), kind: 'sell' });
      if (!bgw.ok) return bgw;
    }
    var fefo = consumeFefo(it.sku, kg);
    if (!fefo.ok) return fefo;
    var adjw = window.QItems.adjust(it.id, -kg, 'بيع بالوزن', '', { kind: 'sell' });
    if (!adjw.ok) return adjw;
    var rec = { id: uid('WS'), sku: it.sku, label: window.QItems.label(it), kg: kg, pricePerKg: pricePerKg,
      total: kg * pricePerKg, lots: fefo.used, at: nowIso(), by: (window.QSec ? window.QSec.me().name : '') };
    var d = load('food.weightSales', { items: [] }); d.items = d.items || []; d.items.push(rec); save('food.weightSales', d);
    audit('بيع بالوزن ' + kg + ' كجم — ' + rec.label + ' = ' + Math.round(rec.total), { module: 'food' });
    return { ok: true, sale: rec };
  }

  /* ===== الهالك اليومي: مصروف تشغيل بسببه (مش فرق جرد ولا تلف مرتجع) ===== */
  function wasteDb() { var d = load('food.waste', { items: [] }); d.items = d.items || []; return d; }
  function logWaste(o) {
    o = o || {};
    var it = window.QItems ? window.QItems.find(o.sku || o.barcode || o.name) : null;
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    var qty = num(o.qty);
    if (qty <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var reason = String(o.reason || '').trim();
    if (!reason) return { ok: false, msg: 'الهالك محتاج سبب (انتهاء صلاحية/تلف/فايض آخر اليوم)' };
    if (!String(o.kind || '').trim()) return { ok: false, msg: 'اختار نوع الهالك: فايض آخر اليوم / انتهاء صلاحية / تلف' };
    var d = wasteDb();
    var cost = num(it.cost) * qty;
    var rec = { id: uid('WS'), sku: it.sku, label: window.QItems.label(it), qty: qty, kind: o.kind, reason: reason,
      cost: cost, day: dayKey(), at: nowIso(), by: (window.QSec ? window.QSec.me().name : ''), lot: o.lot || '' };
    var adjWaste = window.QItems.adjust(it.id, -qty, 'هالك: ' + o.kind + ' — ' + reason, rec.id,
      { batch: o.lot || '', kind: 'waste' });
    if (!adjWaste.ok) return adjWaste;
    d.items.push(rec); save('food.waste', d);
    audit('هالك ' + o.kind + ': ' + rec.label + ' ' + qty + ' (تكلفة ' + Math.round(cost) + ')', { module: 'food' });
    return { ok: true, waste: rec };
  }
  function wasteReport(day) {
    var k = day || dayKey();
    var rows = wasteDb().items.filter(function (x) { return x.day === k; });
    return { day: k, count: rows.length, cost: rows.reduce(function (a, x) { return a + num(x.cost); }, 0),
      byKind: rows.reduce(function (a, x) { a[x.kind] = (a[x.kind] || 0) + num(x.cost); return a; }, {}), rows: rows };
  }

  /* ===== الإنتاج اليومي: خامة بتتحول لمنتج ===== */
  function productionDb() { var d = load('food.production', { items: [] }); d.items = d.items || []; return d; }
  function produce(o) {
    o = o || {};
    var inputs = o.inputs || [], out = o.output || {};
    if (!inputs.length) return { ok: false, msg: 'الإنتاج محتاج خامات' };
    var outIt = window.QItems ? window.QItems.find(out.sku || out.barcode || out.name) : null;
    if (!outIt) return { ok: false, msg: 'المنتج مش موجود' };
    var outQty = num(out.qty);
    if (outQty <= 0) return { ok: false, msg: 'كمية الإنتاج لازم تكون أكبر من صفر' };
    if (!o.expiry) return { ok: false, msg: 'المنتج الناتج محتاج صلاحية' };
    /* نتحقق الأول من كل الخامات قبل أي خصم */
    for (var i = 0; i < inputs.length; i++) {
      var inIt = window.QItems ? window.QItems.find(inputs[i].sku || inputs[i].barcode || inputs[i].name) : null;
      if (!inIt) return { ok: false, msg: 'خامة مش موجودة: ' + (inputs[i].sku || '') };
      if (num(inIt.stock) < num(inputs[i].qty)) return { ok: false, msg: 'الخامة «' + window.QItems.label(inIt) + '» رصيدها ' + inIt.stock + ' بس' };
      if (window.QBatchGuard && window.QBatchGuard.guard) {
        var bgp = window.QBatchGuard.guard({ itemId: inIt.id, sku: inIt.sku, name: inIt.name,
          qty: num(inputs[i].qty), stock: num(inIt.stock), kind: 'consume' });
        if (!bgp.ok) return bgp;
      }
    }
    var costTotal = 0, usedInputs = [];
    inputs.forEach(function (x) {
      var inIt = window.QItems.find(x.sku || x.barcode || x.name);
      var q = num(x.qty);
      window.QItems.adjust(inIt.id, -q, 'إنتاج يومي', '');
      costTotal += num(inIt.cost) * q;
      usedInputs.push({ sku: inIt.sku, label: window.QItems.label(inIt), qty: q, cost: num(inIt.cost) * q });
    });
    var bt = addBatch({ sku: outIt.sku, qty: outQty, expiry: o.expiry, cost: outQty ? costTotal / outQty : 0, source: 'إنتاج' });
    if (!bt.ok) return bt;
    var d = productionDb();
    var rec = { id: uid('PR'), inputs: usedInputs, output: { sku: outIt.sku, label: window.QItems.label(outIt), qty: outQty, lot: bt.batch.lot },
      costTotal: costTotal, unitCost: outQty ? costTotal / outQty : 0, expiry: o.expiry, at: nowIso(),
      by: (window.QSec ? window.QSec.me().name : ''), day: dayKey() };
    d.items.push(rec); save('food.production', d);
    audit('إنتاج ' + outQty + ' ' + rec.output.label + ' من ' + usedInputs.length + ' خامة · تكلفة ' + Math.round(costTotal), { module: 'food' });
    return { ok: true, production: rec };
  }
  function productionReport(day) {
    var k = day || dayKey();
    var rows = productionDb().items.filter(function (x) { return x.day === k; });
    return { day: k, count: rows.length, cost: rows.reduce(function (a, x) { return a + num(x.costTotal); }, 0), rows: rows };
  }


  /* ===== الوصفات ودفعات الإنتاج =====
     الوصفة معيارية (منتج + مكونات بكميات + هالك متوقع + مدة صلاحية)،
     والدفعة بتسجل نسخة الوصفة اللي اشتغلت عليها عشان تغيير الوصفة مايأثرش على التكلفة التاريخية،
     وبتسجل الخامات الفعلية بتشغيلاتها، والانحراف بين المعياري والفعلي. */
  function recipeDb() { var d = load('food.recipes', { items: [] }); d.items = d.items || []; return d; }
  function addRecipe(o) {
    o = o || {};
    var out = window.QItems ? window.QItems.find(o.sku || o.name) : null;
    if (!out) return { ok: false, msg: 'المنتج مش موجود' };
    var comps = (o.components || []).filter(function (c) { return c && (c.sku || c.name) && num(c.qty) > 0; });
    if (!comps.length) return { ok: false, msg: 'الوصفة محتاجة مكونات بكميات' };
    var d = recipeDb();
    var rec = { id: uid('RC'), sku: out.sku, name: String(o.name || window.QItems.label(out)), components: comps.map(function (c) {
        var it = window.QItems.find(c.sku || c.name);
        return { sku: it ? it.sku : c.sku, label: it ? window.QItems.label(it) : (c.label || c.sku), qty: num(c.qty) };
      }),
      outputQty: num(o.outputQty) || 1, wastePct: num(o.wastePct), shelfLifeDays: num(o.shelfLifeDays) || 1,
      version: 1, at: nowIso(), by: (window.QSec ? window.QSec.me().name : '') };
    d.items.push(rec); save('food.recipes', d);
    return { ok: true, recipe: rec };
  }
  function recipes() { return recipeDb().items; }
  /* دفعة إنتاج: خامات فعلية من تشغيلات، والمنتج الصالح، والانحراف عن المعياري */
  function produceBatch(o) {
    o = o || {};
    var rc = recipeDb().items.filter(function (x) { return x.id === o.recipeId; })[0];
    if (!rc) return { ok: false, msg: 'الوصفة مش موجودة' };
    var goodQty = num(o.goodQty);
    if (goodQty <= 0) return { ok: false, msg: 'الكمية الصالحة لازم تكون أكبر من صفر' };
    var used = o.used || rc.components.map(function (c) { return { sku: c.sku, qty: c.qty }; });
    var allowExpired = !!String(o.approver || '').trim();
    /* نتحقق الأول: كل خامة موجودة وتشغيلاتها كفاية، والمنتهية ممنوعة إلا باعتماد */
    for (var i = 0; i < used.length; i++) {
      var it = window.QItems.find(used[i].sku);
      if (!it) return { ok: false, msg: 'خامة مش موجودة: ' + used[i].sku };
      var need = num(used[i].qty);
      var live = batches(it.sku).filter(function (b) { return num(b.qty) > 0 && new Date(b.expiry).getTime() >= Date.now(); });
      var liveQty = live.reduce(function (a, b) { return a + num(b.qty); }, 0);
      var expQty = batches(it.sku).filter(function (b) { return num(b.qty) > 0 && new Date(b.expiry).getTime() < Date.now(); })
        .reduce(function (a, b) { return a + num(b.qty); }, 0);
      if (liveQty < need - 0.0001) {
        if (!(allowExpired && liveQty + expQty >= need - 0.0001)) return { ok: false, msg: 'تشغيلات «' + window.QItems.label(it) + '» الصالحة ' + liveQty + ' بس (المطلوب ' + need + ')' + (expQty ? ' — فيه ' + expQty + ' منتهية محتاجة اعتماد' : '') };
      }
      if (window.QBatchGuard && window.QBatchGuard.guard) {
        var bgb = window.QBatchGuard.guard({ itemId: it.id, sku: it.sku, name: it.name,
          qty: need, stock: num(it.stock), kind: 'consume' });
        if (!bgb.ok) return bgb;
      }
    }
    var cost = 0, usedLines = [];
    used.forEach(function (x) {
      var it = window.QItems.find(x.sku), q = num(x.qty);
      var fefo = consumeFefo(it.sku, q);
      if (!fefo.ok) return;
      window.QItems.adjust(it.id, -q, 'دفعة إنتاج', '');
      var lotCost = fefo.used.reduce(function (a, l) {
        var b = batchDb().items.filter(function (bb) { return bb.id === l.id; })[0];
        return a + num(b ? b.cost : it.cost) * l.qty;
      }, 0);
      cost += lotCost;
      usedLines.push({ sku: it.sku, label: window.QItems.label(it), qty: q, cost: lotCost, lots: fefo.used });
    });
    var expiry = o.expiry || new Date(Date.now() + num(rc.shelfLifeDays) * 86400000).toISOString();
    var bt = addBatch({ sku: rc.sku, qty: goodQty, expiry: expiry, cost: goodQty ? cost / goodQty : 0, source: 'إنتاج' });
    if (!bt.ok) return bt;
    /* الانحراف: المعياري = نسبة الكمية الصالحة للإنتاج المتوقع من نفس الخامات */
    var expectedQty = 0;
    if (rc.components.length) {
      var ratio = num(used[0].qty) / (num(rc.components[0].qty) || 1);
      expectedQty = num(rc.outputQty) * ratio * (1 - num(rc.wastePct) / 100);
    }
    var variance = goodQty - expectedQty;
    var d = load('food.prodBatches', { items: [] }); d.items = d.items || [];
    var rec = { id: uid('PB'), recipeId: rc.id, recipeVersion: rc.version, recipeSnapshot: JSON.parse(JSON.stringify(rc)),
      output: { sku: rc.sku, label: rc.name, qty: goodQty, lot: bt.batch.lot, expiry: expiry },
      used: usedLines, costTotal: cost, unitCost: goodQty ? cost / goodQty : 0,
      expectedQty: expectedQty, variance: variance, variancePct: expectedQty ? (variance / expectedQty) * 100 : 0,
      at: nowIso(), by: (window.QSec ? window.QSec.me().name : ''), day: dayKey(), approver: o.approver || '' };
    d.items.push(rec); save('food.prodBatches', d);
    audit('دفعة إنتاج ' + rec.output.label + ': صالح ' + goodQty + ' · انحراف ' + Math.round(variance) + ' · تكلفة الوحدة ' + Math.round(rec.unitCost), { module: 'food' });
    return { ok: true, batch: rec };
  }
  function prodBatches(day) { var d = load('food.prodBatches', { items: [] }); return (d.items || []).filter(function (x) { return !day || x.day === day; }); }

  window.QFood = { addBatch: addBatch, addRecipe: addRecipe, recipes: recipes, produceBatch: produceBatch, prodBatches: prodBatches, batches: batches, consumeFefo: consumeFefo, expiringSoon: expiringSoon, expired: expired,
    sellWeight: sellWeight, logWaste: logWaste, wasteReport: wasteReport, produce: produce, productionReport: productionReport };
})();
