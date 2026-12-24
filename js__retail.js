/* QARAR 2 — قدرات التجزئة العامة (بتخدم عائلة التجارة كلها: 1-30)
   1) صنف له SKU وباركود، والمتغيرات (مقاس × لون) أصناف مستقلة برصيدها.
   2) سعر تجزئة وسعر جملة، والسعر بيتحدد حسب نوع العميل.
   3) مرتجع واستبدال كحركة مخزون وفلوس مع إشعار دائن.
   4) جرد وفروقات: الفرق بيتسجل بسببه، ومفيش تعديل صامت.
   5) وردية كاشير: افتتاح بعهدة، تحصيلات، تقفيل بفرق معلن.
   كل الأرقام من بيانات المستخدم، ومفيش أي رقم ثابت هنا. */
(function () {
  var IKEY = 'retail.items', TKEY = 'retail.tx', SKEY = 'retail.stocktakes', SHKEY = 'retail.shifts';
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function r2(v) { return Math.round((Number(v) || 0) * 100) / 100; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }
  function nowIso() { return new Date().toISOString(); }

  /* ================= الأصناف والمتغيرات ================= */
  /* مصدر واحد: الأصناف بقت في مستند التطبيق (D.items) — الكاشير والمخزون بيقروا نفس الحاجة */
  function shellDoc() {
    try {
      if (window.QD && window.QD.load) {
        var D = window.QD.load();
        if (D && Array.isArray(D.items)) return D;
      }
    } catch (e) {}
    return null;
  }
  function itemsDb() {
    var D = shellDoc();
    if (!D) { var d = load(IKEY, { items: [] }); d.items = d.items || []; return d; }
    D.items.forEach(function (x) {
      if (x.sku == null) x.sku = String(x.id || '');
      if (x.barcode == null) x.barcode = '';
      if (x.unit == null) x.unit = 'قطعة';
      if (x.variant == null) x.variant = {};
      if (x.priceRetail == null) x.priceRetail = num(x.price);
      if (x.priceWholesale == null) x.priceWholesale = num(x.price);
    });
    return D;
  }
  function saveItems(d) {
    try {
      if (window.QD && window.QD.save && d && Array.isArray(d.items)) {
        window.QD.save(d);
        try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {}
        return d;
      }
    } catch (e) {}
    return saveItems(d);
  }
  function variantKey(v) { v = v || {}; return [v.size || '', v.color || '', v.extra || ''].join('|'); }
  function itemLabel(it) {
    var v = it.variant || {};
    var parts = [it.name];
    if (v.size) parts.push(v.size);
    if (v.color) parts.push(v.color);
    return parts.join(' — ');
  }
  /* إضافة صنف/متغير: نفس الاسم بمقاس ولون مختلف = صنف مستقل برصيده */
  function addItem(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الصنف' };
    var d = itemsDb();
    var vk = variantKey(o.variant);
    var dup = d.items.filter(function (x) { return x.name === name && variantKey(x.variant) === vk; })[0];
    if (dup) return { ok: false, msg: 'الصنف ده بنفس المتغير موجود بالفعل (' + itemLabel(dup) + ')' };
    var barcode = String(o.barcode || '').trim();
    if (barcode && d.items.some(function (x) { return x.barcode === barcode; })) return { ok: false, msg: 'الباركود مستخدم لصنف تاني' };
    var it = { id: uid('IT'), sku: String(o.sku || '').trim() || ('SKU-' + String(d.items.length + 1).padStart(4, '0')),
      name: name, variant: o.variant || {}, barcode: barcode, unit: o.unit || 'قطعة',
      stock: num(o.stock), cost: num(o.cost),
      priceRetail: num(o.priceRetail != null ? o.priceRetail : o.price),
      priceWholesale: num(o.priceWholesale != null ? o.priceWholesale : (o.priceRetail != null ? o.priceRetail : o.price)),
      cat: String(o.cat || 'من الكاشير'), price: num(o.priceRetail != null ? o.priceRetail : o.price), daily: 0, days: 999, supplier: String(o.supplier || ''),
      created: nowIso(),
      branchId: (window.QScope ? (window.QScope.match(o.branchId) || window.QScope.current()) : String(o.branchId || '')) };
    if (d.items.some(function (x) { return x.sku === it.sku; })) it.sku = it.sku + '-' + String(d.items.length + 1);
    d.items.push(it); saveItems(d);
    audit('صنف جديد: ' + itemLabel(it) + ' (' + it.sku + ')', { module: 'retail' });
    return { ok: true, item: it };
  }
  function find(q) {
    q = String(q || '').trim();
    if (!q) return null;
    var d = itemsDb();
    return d.items.filter(function (x) { return x.barcode === q || x.sku === q; })[0] ||
      d.items.filter(function (x) { return itemLabel(x).indexOf(q) > -1 || x.name.indexOf(q) > -1; })[0] || null;
  }
  function priceFor(it, customerType) {
    if (!it) return 0;
    return (String(customerType || '').indexOf('جملة') > -1 || String(customerType || '') === 'wholesale') ? num(it.priceWholesale) : num(it.priceRetail);
  }
  function stockOf(id) { var it = itemsDb().items.filter(function (x) { return x.id === id; })[0]; return it ? num(it.stock) : 0; }
  function adjustStock(id, delta, reason, ref) {
    var d = itemsDb(), it = d.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    it.stock = num(it.stock) + num(delta);
    it.moves = it.moves || [];
    it.moves.push({ delta: num(delta), reason: reason || '', ref: ref || '', at: nowIso(), after: it.stock });
    saveItems(d);
    return { ok: true, stock: it.stock };
  }
  function listItems(q) {
    var d = itemsDb().items;
    /* عزل الفروع: أصناف فرعك بس */
    if (window.QScope) { try { d = window.QScope.filter(d); } catch (e) {} }
    if (q) { var f = String(q).toLowerCase(); d = d.filter(function (x) { return (itemLabel(x) + ' ' + x.sku + ' ' + x.barcode).toLowerCase().indexOf(f) > -1; }); }
    return d.map(function (x) { return { id: x.id, sku: x.sku, label: itemLabel(x), barcode: x.barcode, stock: num(x.stock),
      cost: num(x.cost), retail: num(x.priceRetail), wholesale: num(x.priceWholesale), unit: x.unit }; });
  }

  /* ================= الفواتير والبيع ================= */
  function meObj() { try { return (window.QSec && window.QSec.me) ? window.QSec.me() : { name: '', role: 'owner', key: '' }; } catch (e) { return { name: '', role: 'owner', key: '' }; } }
  function invDb() { var d = load('retail.invoices', { items: [] }); d.items = d.items || []; return d; }
  function invoices() { return invDb().items; }
  function invByNo(no) {
    var q = String(no || '').trim(); if (!q) return null;
    return invoices().filter(function (x) { return x.no === q || x.id === q; })[0] || null;
  }
  /* بيع: فاتورة بسطور ليها معرّف، والدفع بوسيلته — المخزون بينقص وقت البيع */
  function sell(o) {
    o = o || {};
    var lines = o.lines || [], out = [], gross = 0;
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], it = find(L.sku || L.barcode || L.name);
      if (!it) return { ok: false, msg: 'الصنف مش موجود: ' + (L.sku || L.name || '') };
      var qty = num(L.qty);
      if (qty <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
      if (qty > num(it.stock)) return { ok: false, msg: 'المخزون من «' + itemLabel(it) + '» ' + it.stock + ' بس' };
      var price = L.price != null ? num(L.price) : priceFor(it, o.customerType);
      var disc = num(L.disc), unitNet = price - disc;
      adjustStock(it.id, -qty, 'بيع', o.jobId || '');
      out.push({ lineId: uid('LN'), sku: it.sku, label: itemLabel(it), qty: qty, price: price, disc: disc, unitNet: unitNet,
        vatPct: num(L.vatPct != null ? L.vatPct : o.vatPct), whtPct: num(L.whtPct != null ? L.whtPct : o.whtPct),
        serial: L.serial || '', cost: num(it.cost) * qty });
      gross += unitNet * qty;
    }
    var vat = out.reduce(function (a, l) { return a + l.unitNet * l.qty * l.vatPct / 100; }, 0);
    var wht = out.reduce(function (a, l) { return a + l.unitNet * l.qty * l.whtPct / 100; }, 0);
    var total = gross + vat;
    var d = invDb();
    /* بيع آجل = فاتورة من غير تحصيل: المستحق بيتحسب من الفاتورة نفسها (total - payments) */
    var pay = (o.payments && o.payments.length)
      ? o.payments.map(function (p) { return { method: p.method || 'كاش', amount: num(p.amount) }; })
      : (o.onCredit ? [] : [{ method: o.method || 'كاش', amount: total }]);
    var me = meObj();
    var invNo = (window.QDocs && window.QDocs.next) ? window.QDocs.next('INV') : ('INV-' + String(d.items.length + 1).padStart(4, '0'));
    /* المدفوع والمستحق: الفاتورة الآجلة مش «مقفولة»، والمدفوع الجزئي بيتسجل في الدفعات */
    var paidSum = pay.reduce(function (a, p) { return a + num(p.amount); }, 0);
    var dueAmt = Math.max(0, Math.round((total - paidSum) * 100) / 100);
    var rec = { id: uid('INV'), no: invNo, jobId: o.jobId || '',
      client: o.client || '', customerType: o.customerType || 'تجزئة', lines: out, gross: gross, vat: vat, wht: wht,
      total: total, payments: pay, paid: paidSum, due: dueAmt,
      /* الفاتورة دي اتولدت آجلة ولا اتدفعت وقت البيع؟ المستند بيحتاج يعرف الفرق
         عشان يقول «آجل — اتحصّلت كاش» بدل «كاش» اللي بتوحي إنها كانت كاش من الأول */
      onCredit: !!o.onCredit,
      status: dueAmt <= 0.004 ? 'مدفوعة' : (paidSum > 0.004 ? 'مدفوعة جزئيًا' : 'غير مدفوعة'),
      at: nowIso(), by: me.name, byKey: me.key, shiftId: currentShiftId(), closed: dueAmt <= 0.004 };
    d.items.push(rec); save('retail.invoices', d);
    var td = txDb();
    td.items.push({ id: uid('TX'), kind: 'بيع', invoice: rec.no, jobId: rec.jobId, client: rec.client, customerType: rec.customerType,
      lines: out, total: total, at: rec.at, by: rec.by, shiftId: rec.shiftId });
    save(TKEY, td);
    audit('بيع ' + Math.round(total) + ' — ' + rec.no + ' (' + out.length + ' بند)', { module: 'retail' });
    /* العميل بيتسجل في ملف العملاء، والمستحق بيتحسب عليه — عشان كارت العملاء والكارت العلوي يقولوا نفس الرقم */
    if (dueAmt > 0.004 && rec.client && window.QCRM) {
      try {
        var cs = QCRM.customers() || [], found = null;
        for (var ci = 0; ci < cs.length; ci++) {
          if (String(cs[ci].name).trim() === String(rec.client).trim()) { found = cs[ci]; break; }
        }
        if (!found) {
          var cr = QCRM.saveCustomer({ name: rec.client });
          if (cr && cr.ok) found = { id: cr.id };
        }
        if (found && found.id && QCRM.addCharge) QCRM.addCharge({ partyId: found.id, amount: dueAmt, note: 'فاتورة آجلة ' + rec.no });
      } catch (eC) {}
    }
    /* كل دفعة كاش من الكاشير بتبقى حركة خزنة — مرة واحدة بس لكل فاتورة (tag = inv-<id>) */
    try {
      if (window.QCashbox && QCashbox.addMove) {
        var cbTag = 'inv-' + rec.id;
        var cbDoc = QCashbox.load ? QCashbox.load() : null;
        var cbDone = (cbDoc && cbDoc.moves ? cbDoc.moves : []).some(function (m) { return m.tag === cbTag; });
        if (!cbDone) {
          pay.forEach(function (p) {
            var amt = num(p.amount);
            if (!(amt > 0)) return;
            if (String(p.method || 'كاش') !== 'كاش') return;
            QCashbox.addMove('مبيعات كاش', amt, 'بيع كاش — ' + rec.no + (rec.client ? ' · ' + rec.client : ''), { tag: cbTag, account: 'درج' });
          });
        }
      }
    } catch (eCB) {}
    return { ok: true, invoice: rec, tx: rec };
  }
  function txDb() { var d = load(TKEY, { items: [] }); d.items = d.items || []; return d; }
  function creditNotes() { var d = load('retail.cn', { items: [] }); d.items = d.items || []; return d.items; }
  function cnDb() { var d = load('retail.cn', { items: [] }); d.items = d.items || []; return d; }
  /* كميات مترجعة قبل كده لكل سطر — الفاتورة الأصلية ماتتلمسش */
  function returnedQty(invNo, lineId) {
    return creditNotes().filter(function (c) { return c.invoiceNo === invNo; })
      .reduce(function (a, c) { return a + (c.lines || []).filter(function (l) { return l.lineId === lineId; }).reduce(function (b, l) { return b + num(l.qty); }, 0); }, 0);
  }
  /* رصيد العميل: سجل حركات زي التأمين — مايتمسحش ولا يتعدل */
  function creditDb() { var d = load('retail.credits', { items: [] }); d.items = d.items || []; return d; }
  function clientCredit(client) { return creditDb().items.filter(function (x) { return x.client === client; }).reduce(function (a, x) { return a + num(x.delta); }, 0); }
  function creditMove(client, delta, kind, ref) {
    var d = creditDb();
    var bal = d.items.filter(function (x) { return x.client === client; }).reduce(function (a, x) { return a + num(x.delta); }, 0) + num(delta);
    d.items.push({ id: uid('CR'), client: client, delta: num(delta), balanceAfter: bal, kind: kind, ref: ref || '', at: nowIso(), by: meObj().name });
    save('retail.credits', d);
    return bal;
  }
  function creditLedger(client) { return creditDb().items.filter(function (x) { return !client || x.client === client; }); }
  function useCredit(client, amount, invoiceNo) {
    var amt = num(amount);
    if (amt <= 0) return { ok: false, msg: 'اكتب المبلغ' };
    if (amt > clientCredit(client) + 0.01) return { ok: false, msg: 'رصيد العميل ' + Math.round(clientCredit(client)) + ' بس' };
    return { ok: true, balance: creditMove(client, -amt, 'اتصرف في فاتورة', invoiceNo) };
  }
  function staleCredits(months) {
    var m = num(months || 6), cut = Date.now() - m * 30 * 86400000;
    var byClient = {};
    creditDb().items.forEach(function (x) { (byClient[x.client] = byClient[x.client] || []).push(x); });
    return Object.keys(byClient).map(function (c) {
      var rows = byClient[c], bal = rows.reduce(function (a, x) { return a + num(x.delta); }, 0);
      var last = rows.reduce(function (a, x) { return Math.max(a, new Date(x.at).getTime()); }, 0);
      return { client: c, balance: bal, lastAt: last ? new Date(last).toISOString() : '', stale: bal > 0 && last < cut };
    }).filter(function (x) { return x.balance > 0; });
  }
  /* أقل سعر بيع للصنف في الفترة الأخيرة (للمرتجع من غير فاتورة) */
  function lowestRecentPrice(sku, days) {
    var cut = Date.now() - num(days || 90) * 86400000, best = null;
    invoices().forEach(function (inv) {
      if (new Date(inv.at).getTime() < cut) return;
      (inv.lines || []).forEach(function (l) { if (l.sku === sku) { var v = num(l.unitNet); if (best == null || v < best) best = v; } });
    });
    return best;
  }
  function approvalProblem(o, me) {
    var approver = String(o.approver || '').trim();
    if (!approver) return 'الرد النقدي محتاج اعتماد مدير — اكتب اسم المعتمد';
    if (me && me.name && approver === me.name) return 'اللي سجّل المرتجع مايعتمدش الرد النقدي بنفسه — لازم معتمد تاني';
    var sh = currentShift();
    if (sh && sh.by && sh.by === approver) return 'الكاشير مايعتمدش مرتجع على ورديته هو (' + sh.by + ')';
    return '';
  }
  /* مرتجع من سطر فاتورة: السعر من الأصل، ضريبة وخصم منبع بيتعكسوا بنسبتهم، والحالة بتحدد المخزون */
  function ret(o) {
    o = o || {};
    var me = meObj();
    var inv = invByNo(o.invoiceNo || o.invoiceId);
    if (!inv) return { ok: false, msg: 'المرتجع لازم يكون من فاتورة أصلية — اكتب رقم الفاتورة (' + (o.invoiceNo || '') + ')' };
    var wantSku = o.lineSku || o.sku || o.barcode || '';
    if (wantSku) { var hitIt = find(wantSku); if (hitIt) wantSku = hitIt.sku; }
    var line = (inv.lines || []).filter(function (l) { return (o.lineId && l.lineId === o.lineId) || (wantSku && l.sku === wantSku); })[0];
    if (!line) return { ok: false, msg: 'اختار سطر الفاتورة اللي هيرجع' };
    var qty = num(o.qty);
    if (qty <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var prev = returnedQty(inv.no, line.lineId);
    if (qty > num(line.qty) - prev) return { ok: false, msg: 'المباع في السطر ' + line.qty + ' · المترجع قبل كده ' + prev + ' — مفيش ' + qty + ' ترجع' };
    var serial = String(o.serial || '').trim();
    if (line.serial && serial !== String(line.serial).trim()) return { ok: false, msg: 'السيريال لازم يطابق اللي خرج (' + line.serial + ')' };
    var condition = o.condition || 'سليم';
    /* الأغذية: حتى لو الصنف شكله سليم، مايرجعش للرف لأسباب سلامة — يروح حجر */
    if (o.foodNoShelf && condition === 'سليم') condition = 'مفتوح';
    var settle = o.settle || 'رصيد للعميل';
    var days = num(o.windowDays || 14);
    var ageDays = Math.floor((Date.now() - new Date(inv.at).getTime()) / 86400000);
    var pastWindow = ageDays > days;
    var defective = condition === 'معيب' || o.defective === true;
    var unitNet = num(line.unitNet != null ? line.unitNet : (num(line.price) - num(line.disc)));
    var base = unitNet * qty, vat = base * num(line.vatPct) / 100, wht = base * num(line.whtPct) / 100;
    var refundable = base + vat;
    var plan = [];
    if (settle === 'رد نقدي') {
      var prob = approvalProblem(o, me);
      if (prob) return { ok: false, msg: prob };
      var paid = (inv.payments || []).reduce(function (a, p) { return a + num(p.amount); }, 0) || num(inv.total);
      var cashPaid = (inv.payments || []).filter(function (p) { return p.method === 'كاش'; }).reduce(function (a, p) { return a + num(p.amount); }, 0);
      if (cashPaid + 0.01 < Math.min(refundable, paid)) {
        var methods = (inv.payments || []).map(function (p) { return p.method + ' ' + Math.round(num(p.amount)); }).join(' · ');
        return { ok: false, msg: 'الدفع الأصلي: ' + methods + ' — الرد بنفس الوسيلة. المتاح نقدي ' + Math.round(cashPaid) + ' والباقي يرجع كارت/تحويل أو رصيد للعميل.' };
      }
      plan = [{ method: 'كاش', amount: refundable }];
    } else if (settle === 'بنفس وسيلة الدفع') {
      var tot = (inv.payments || []).reduce(function (a, p) { return a + num(p.amount); }, 0) || 1;
      plan = (inv.payments || []).map(function (p) { return { method: p.method, amount: refundable * num(p.amount) / tot }; });
    } else if (settle === 'استبدال') {
      if (!defective) return { ok: false, msg: 'الاستبدال للصنف المعيب — الصنف السليم يرجع رصيد أو رد باعتماد' };
      plan = [];
    } else { settle = 'رصيد للعميل'; plan = []; }
    /* الاستبدال كسطر فاتورة: فاتورة بديلة بسطر واحد بنفس القيمة، مدفوعة «استبدال» — الفاتورة الأصلية ماتتلمسش */
    var replacementInvoice = null;
    if (settle === 'استبدال') {
      var rp = o.replacement || {};
      var repIt = rp.sku ? find(rp.sku) : null;
      if (!repIt) return { ok: false, msg: 'الاستبدال محتاج صنف بديل' };
      var repQty = num(rp.qty) || qty;
      if (num(repIt.stock) < repQty) return { ok: false, msg: 'رصيد البديل «' + itemLabel(repIt) + '» ' + repIt.stock + ' بس' };
      var sres = sell({ client: inv.client, customerType: inv.customerType, jobId: inv.jobId, method: 'استبدال',
        lines: [{ sku: repIt.sku, qty: repQty, price: unitNet * qty / repQty }] });
      if (!sres.ok) return sres;
      replacementInvoice = sres.invoice.no;
    }
    /* الرصيد للعميل لازم يتحط على عميل باسمه — وإلا الفلوس بتضيع في خانة «عميل نقدي» ومش بتظهر في أي ملف */
    var clientName = String(inv.client || o.client || '').trim();
    if (settle === 'رصيد للعميل' && (!clientName || clientName === 'عميل نقدي')) {
      return { ok: false, msg: 'الرصيد للعميل محتاج اسم عميل على الفاتورة ' + inv.no + ' (هي على «' + (clientName || 'من غير عميل') + '»). اكتب اسم العميل، أو اختار «رد نقدي» أو «بنفس وسيلة الدفع».' };
    }
    var d = cnDb();
    var cn = (window.QDocs && window.QDocs.next) ? window.QDocs.next('CN') : ('CN-' + String(d.items.length + 1).padStart(4, '0'));
    /* المخزون: سليم يرجع متاح، مفتوح/تالف يروح حجر أو هالك */
    var it = find(line.sku), stockNote = '';
    if (it) {
      if (condition === 'سليم') { adjustStock(it.id, qty, 'مرتجع سليم ' + cn, inv.no); stockNote = 'رجع للمتاح'; }
      else {
        var d2 = itemsDb(), i2 = d2.items.filter(function (x) { return x.id === it.id; })[0];
        if (condition === 'تالف') { i2.damaged = num(i2.damaged) + qty; stockNote = 'هالك'; }
        else { i2.held = num(i2.held) + qty; stockNote = 'حجر — مش للبيع'; }
        i2.moves = i2.moves || [];
        i2.moves.push({ delta: 0, reason: 'مرتجع ' + condition + ' ' + cn, at: nowIso(), after: num(i2.stock) });
        saveItems(d2);
      }
    }
    var rec = { id: uid('CN'), creditNote: cn, invoiceNo: inv.no, invoiceId: inv.id, jobId: inv.jobId || '', client: inv.client || o.client || '',
      lines: [{ lineId: line.lineId, sku: line.sku, label: line.label, qty: qty, unitNet: unitNet, base: base, vat: vat, wht: wht, condition: condition, serial: serial }],
      base: base, vat: vat, wht: wht, refundTotal: refundable, settle: settle, plan: plan, condition: condition,
      reason: o.reason || '', approver: String(o.approver || '').trim(),
      approved: settle === 'رد نقدي' ? true : !!String(o.approver || '').trim(), pastWindow: pastWindow, ageDays: ageDays,
      defective: defective, stockNote: stockNote, replacementInvoice: replacementInvoice,
      replacement: replacementInvoice ? { sku: (o.replacement || {}).sku, qty: num((o.replacement || {}).qty) || qty } : null,
      at: nowIso(), by: me.name, byKey: me.key, shiftId: currentShiftId() };
    d.items.push(rec); save('retail.cn', d);
    if (settle === 'رصيد للعميل') {
      rec.creditBalance = creditMove(rec.client, refundable, 'نشأ من مرتجع ' + cn, cn);
      /* ملف العميل بيتعمل/بيتأكد إنه موجود — عشان الرصيد يبان في ملفه وكشفه من غير بحث */
      try {
        if (window.QCRM) {
          var csC = (window.QCRM.customers ? window.QCRM.customers() : []) || [], foundC = null;
          for (var cc = 0; cc < csC.length; cc++) {
            if (String(csC[cc].name || '').trim() === String(rec.client).trim()) { foundC = csC[cc]; break; }
          }
          if (!foundC && window.QCRM.saveCustomer) window.QCRM.saveCustomer({ name: rec.client });
        }
      } catch (eCC) {}
    }
    /* الرد النقدي لازم يخرج من الدرج فعلاً — قبل كده كان بيتسجل على الإشعار بس والخزنة ما بتتحركش */
    try {
      var cashOut = (plan || []).filter(function (p) { return p && p.method === 'كاش'; })
        .reduce(function (a, x) { return a + num(x.amount); }, 0);
      if (cashOut > 0 && window.QCashbox && window.QCashbox.addMove) {
        window.QCashbox.addMove('مرتجع', cashOut, 'مرتجع نقدي ' + cn + ' على ' + inv.no, { tag: 'cn-' + rec.id });
        rec.cashOut = cashOut;
      }
    } catch (eCO) {}
    var td = txDb();
    td.items.push({ id: uid('TX'), kind: 'مرتجع', creditNote: cn, invoice: inv.no, jobId: rec.jobId, client: rec.client, lines: rec.lines,
      total: refundable, settleAs: settle, at: rec.at, by: rec.by, shiftId: rec.shiftId });
    save(TKEY, td);
    audit('مرتجع ' + Math.round(refundable) + ' (' + settle + ' · ' + condition + ') — ' + cn + ' على ' + inv.no, { module: 'retail' });
    return { ok: true, creditNote: rec, cn: rec };
  }
  /* تحصيل على فاتورة كاشير: الدفعة بتتكتب في الفاتورة نفسها (مصدر الحقيقة)،
     والحالة والمتبقي بيتحدثوا، والخزنة بتتاخد مرة واحدة بتاج ثابت. */
  function payInvoice(key, amount, o) {
    o = o || {};
    var d = invDb();
    var q = String(key || '');
    var inv = d.items.filter(function (x) { return x && (x.id === q || x.no === q); })[0];
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية — مينفعش يتسجل عليها دفع' };
    var due = Math.max(0, r2(num(inv.total) - num(inv.paid)));
    if (!(due > 0.004)) return { ok: false, msg: 'الفاتورة مدفوعة بالكامل' };
    var amt = r2(num(amount));
    if (!(amt > 0)) return { ok: false, msg: 'اكتب مبلغ أكبر من صفر' };
    if (amt > due) amt = due;
    inv.payments = inv.payments || [];
    var method = o.method || 'كاش';
    /* تاج واحد لكل دفعة: نفس التاج مايتكتبش مرتين (توزيع اتكرر أو زرار اتضغط مرتين) */
    var idem = String(o.idem || ('ui-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)));
    var dup = inv.payments.filter(function (p) { return p && p.idem === idem; })[0];
    if (dup) return { ok: true, duplicate: true, invoice: inv, amount: num(dup.amount) };
    inv.payments.push({ at: nowIso(), amount: amt, method: method, by: (meObj() || {}).name || '', idem: idem });
    inv.paid = r2(num(inv.paid) + amt);
    inv.due = Math.max(0, r2(num(inv.total) - num(inv.paid)));
    inv.status = inv.due <= 0.004 ? 'مدفوعة' : (num(inv.paid) > 0.004 ? 'مدفوعة جزئيًا' : 'غير مدفوعة');
    inv.closed = inv.due <= 0.004;
    save('retail.invoices', d);
    var moved = { ok: false, msg: 'مش مطلوب' };
    if (o.toCashbox) {
      try {
        moved = window.QCashbox.addMove('تحصيل آجل', amt, 'تحصيل فاتورة ' + inv.no + (inv.client ? ' · ' + inv.client : ''),
          { tag: 'invpay-' + inv.id + '-' + idem });
      } catch (e) { moved = { ok: false, msg: String(e && e.message || e) }; }
    }
    /* التحصيل لازم يبان في سجل الدفعات كمان — قبل كده كان بيتكتب على الفاتورة والخزنة بس،
       فأي تقرير بيعدّ الدفعات (وكشف العميل) ماكانش شايفه. نفس التاج بيمنع التكرار. */
    var ledger = { ok: false, msg: 'سجل الدفعات مش محمّل' };
    try {
      if (window.QPayPro && window.QPayPro.recordCollection) {
        ledger = window.QPayPro.recordCollection({
          invoiceId: inv.id, invoiceNo: inv.no, amount: amt, method: method,
          customer: inv.client, at: nowIso(), date: (window.QDay ? window.QDay.local(nowIso()) : ''),
          /* الحركة اتكتبت في الدرج فعلاً؟ العلم لازم يوصف الواقع، مش يفضل false والدرج اتحرك */
          cashbox: !!(o.toCashbox && moved && moved.ok),
          idem: 'invpay-' + inv.id + '-' + idem
        });
      }
    } catch (eL) { ledger = { ok: false, msg: String(eL && eL.message || eL) }; }
    try {
      if (inv.client && window.QCRM && window.QCRM.addPayment) {
        var cust = (window.QCRM.customers ? window.QCRM.customers() : []).filter(function (c) { return c && c.name === inv.client; })[0];
        if (cust) window.QCRM.addPayment({ party: 'customer', partyId: cust.id, amount: amt, note: 'تحصيل فاتورة ' + inv.no });
      }
    } catch (e2) {}
    audit('تحصيل ' + Math.round(amt) + ' على فاتورة ' + inv.no, { module: 'retail' });
    return { ok: true, invoice: inv, cash: moved, ledger: ledger };
  }

  /* مرتجع من غير فاتورة: رصيد بس، بأقل سعر بيع للصنف في الفترة الأخيرة، واعتماد مدير */
  function retNoInvoice(o) {
    o = o || {};
    var me = meObj();
    var it = find(o.sku || o.barcode || o.name);
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    var qty = num(o.qty);
    if (qty <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var approver = String(o.approver || '').trim();
    if (!approver) return { ok: false, msg: 'المرتجع من غير فاتورة محتاج اعتماد مدير' };
    if (me && me.name && approver === me.name) return { ok: false, msg: 'اللي سجّل المرتجع مايعتمدش بنفسه' };
    var price = lowestRecentPrice(it.sku, o.days || 90);
    if (price == null) return { ok: false, msg: 'مفيش بيع مسجل للصنف ده في الفترة الأخيرة — مفيش سعر مرجعي' };
    var client = String(o.client || '').trim();
    if (!client) return { ok: false, msg: 'اكتب اسم العميل عشان الرصيد يتسجل باسمه' };
    var condition = o.condition || 'سليم';
    var total = price * qty;
    var cn = (window.QDocs && window.QDocs.next) ? window.QDocs.next('CN') : ('CN-' + String(cnDb().items.length + 1).padStart(4, '0'));
    if (condition === 'سليم') adjustStock(it.id, qty, 'مرتجع بدون فاتورة ' + cn, '');
    else {
      var d2 = itemsDb(), i2 = d2.items.filter(function (x) { return x.id === it.id; })[0];
      if (condition === 'تالف') i2.damaged = num(i2.damaged) + qty; else i2.held = num(i2.held) + qty;
      saveItems(d2);
    }
    var d = cnDb();
    var rec = { id: uid('CN'), creditNote: cn, invoiceNo: '', noInvoice: true, client: client,
      lines: [{ sku: it.sku, label: itemLabel(it), qty: qty, unitNet: price, base: total, vat: 0, wht: 0, condition: condition }],
      base: total, vat: 0, wht: 0, refundTotal: total, settle: 'رصيد للعميل', plan: [], condition: condition, reason: o.reason || '',
      approver: approver, approved: true, pastWindow: false, at: nowIso(), by: me.name, byKey: me.key, shiftId: currentShiftId() };
    d.items.push(rec); save('retail.cn', d);
    rec.creditBalance = creditMove(client, total, 'نشأ من مرتجع ' + cn, cn);
    audit('مرتجع بدون فاتورة ' + Math.round(total) + ' — ' + cn + ' (اعتماد ' + approver + ')', { module: 'retail' });
    return { ok: true, creditNote: rec };
  }
  /* تقرير الاستثناءات: النمط بيبان هنا مش في العملية الواحدة */
  function exceptions() {
    var cn = creditNotes();
    var byCashier = {};
    cn.forEach(function (c) { var k = c.by || 'غير مسجل'; byCashier[k] = byCashier[k] || { name: k, count: 0, total: 0 }; byCashier[k].count++; byCashier[k].total += num(c.refundTotal); });
    return {
      noInvoice: cn.filter(function (c) { return c.noInvoice; }),
      pastWindow: cn.filter(function (c) { return c.pastWindow; }),
      cash: cn.filter(function (c) { return c.settle === 'رد نقدي'; }),
      damaged: cn.filter(function (c) { return c.condition !== 'سليم'; }),
      byCashier: Object.keys(byCashier).map(function (k) { return byCashier[k]; }),
      staleCredits: staleCredits(6).filter(function (x) { return x.stale; }),
      credits: staleCredits(6)
    };
  }
  function salesSummary() {
    var t = txDb().items;
    var sales = t.filter(function (x) { return x.kind === 'بيع'; });
    var rets = t.filter(function (x) { return x.kind === 'مرتجع'; });
    return { count: sales.length, sales: sales.reduce(function (a, x) { return a + num(x.total); }, 0),
      returns: rets.length, returned: rets.reduce(function (a, x) { return a + num(x.total); }, 0),
      net: sales.reduce(function (a, x) { return a + num(x.total); }, 0) - rets.reduce(function (a, x) { return a + num(x.total); }, 0) };
  }

  /* ================= الجرد ================= */
  function stocktakes() { var d = load(SKEY, { items: [] }); d.items = d.items || []; return d; }
  /* جرد: بيقارن الموجود بالمسجل، والفرق بيتسجل بسببه — مفيش تعديل صامت */
  function stocktake(o) {
    o = o || {};
    var entries = o.entries || [], out = [], changed = 0, d = itemsDb();
    var approver = String(o.approver || '').trim(), meName = (window.QSec ? window.QSec.me().name : '');
    entries.forEach(function (e) {
      var q = String(e.sku || e.barcode || e.name || '').trim();
      if (!q) return;
      var it = d.items.filter(function (x) { return x.barcode === q || x.sku === q; })[0] ||
        d.items.filter(function (x) { return itemLabel(x).indexOf(q) > -1 || x.name.indexOf(q) > -1; })[0];
      if (!it) { out.push({ sku: q, label: q, skipped: 'الصنف مش موجود' }); return; }
      var counted = num(e.counted), system = num(it.stock), diff = counted - system;
      out.push({ sku: it.sku, label: itemLabel(it), system: system, counted: counted, diff: diff, reason: e.reason || '' });
      if (diff !== 0) {
        if (!String(e.reason || '').trim()) { out[out.length - 1].skipped = 'الفرق من غير سبب — ماتطبقش'; return; }
        if (!approver) { out[out.length - 1].skipped = 'تسوية المخزون محتاجة اعتماد — اكتب اسم المعتمد'; return; }
        if (meName && approver === meName) { out[out.length - 1].skipped = 'اللي عدّ مايعتمدش التسوية بنفسه'; return; }
        it.stock = counted;
        it.moves = it.moves || [];
        it.moves.push({ delta: diff, reason: 'جرد: ' + e.reason, at: nowIso(), after: counted });
        changed++;
      }
    });
    saveItems(d);
    var sd = stocktakes();
    var rec = { id: uid('ST'), at: nowIso(), by: meName, approver: approver, lines: out, applied: changed,
      totalDiff: out.reduce(function (a, l) { return a + num(l.diff); }, 0) };
    sd.items.push(rec); save(SKEY, sd);
    audit('تسوية مخزون: ' + changed + ' صنف بعد سبب واعتماد ' + (approver || '—'), { module: 'retail' });
    return { ok: true, stocktake: rec };
  }

  /* ================= وردية الكاشير ================= */
  var SETKEY = 'retail.settings', STLKEY = 'retail.settlements';
  function settings() {
    var d = load(SETKEY, {});
    if (d.smallDiffLimit == null) d.smallDiffLimit = 50;
    if (d.repeatDiffCount == null) d.repeatDiffCount = 2;
    if (d.shiftHours == null) d.shiftHours = 8;
    if (d.lateManagerHours == null) d.lateManagerHours = 24;
    return d;
  }
  function setSettings(o) {
    var d = settings(), out = {};
    if (o && o.smallDiffLimit != null) d.smallDiffLimit = num(o.smallDiffLimit);
    if (o && o.repeatDiffCount != null) d.repeatDiffCount = num(o.repeatDiffCount);
    save(SETKEY, d); return d;
  }
  /* الأدراج: الأصل درج واحد، والوردية بتتعلق بدرج مش بالكاشير بس */
  function drawerDb() { var d = load('retail.drawers', { items: [] }); d.items = d.items || []; if (!d.items.length) { d.items.push({ id: 'DR-1', name: 'درج 1' }); save('retail.drawers', d); } return d; }
  function drawers() { return drawerDb().items; }
  function addDrawer(name) {
    var d = drawerDb(), nm = String(name || '').trim();
    if (!nm) return { ok: false, msg: 'اكتب اسم الدرج' };
    if (d.items.some(function (x) { return x.name === nm; })) return { ok: false, msg: 'الدرج موجود بالفعل' };
    var rec = { id: 'DR-' + (d.items.length + 1), name: nm };
    d.items.push(rec); save('retail.drawers', d);
    return { ok: true, drawer: rec };
  }
  function shifts() { var d = load(SHKEY, { items: [] }); d.items = d.items || []; return d; }
  function shById(id) { return shifts().items.filter(function (x) { return x.id === id; })[0] || null; }
  /* مينع فتح وردية تانية على نفس الدرج أو لنفس الكاشير — وكل حركة كاش بعدها تبقى مجهولة الوردية */
  function openShift(o) {
    o = o || {};
    var d = shifts();
    var me = meObj();
    var drawerId = o.drawerId || (drawers()[0] || {}).id;
    var openShifts = d.items.filter(function (x) { return !x.closed; });
    var clash = openShifts.filter(function (x) { return x.drawerId === drawerId || x.by === me.name; })[0];
    if (clash) {
      var sameDrawer = clash.drawerId === drawerId;
      var sameCashier = clash.by === me.name;
      var allowed = false, why = '';
      /* نفس الكاشير ونفس الدرج: لازم قفل الأول (عدّ + إعادة عد) — ممنوع قفل بتاريخ في الماضي */
      if (o.mode === 'close_old' && sameDrawer && sameCashier) allowed = true;
      /* كاشير تاني يستلم نفس الدرج: تسليم واستلام — العد يقفل القديمة ويفتح الجديدة */
      else if (o.mode === 'handover' && sameDrawer) allowed = true;
      /* درج مختلف: باعتماد مدير وتتسجل كاستثناء */
      else if (o.mode === 'other_drawer' && !sameDrawer) { if (!String(o.approver || '').trim()) return { ok: false, blocked: true, needApprover: true, clash: clash, msg: 'فتح وردية على درج تاني محتاج اعتماد مدير' }; allowed = true; }
      if (!allowed) {
        return { ok: false, blocked: true, clash: clash,
          msg: 'عندك وردية مفتوحة من ' + (window.QAr ? window.QAr.dateTime(clash.openedAt) : clash.openedAt) +
            ' على ' + (drawers().filter(function (x) { return x.id === clash.drawerId; })[0] || {}).name + ' (' + clash.by + ')، ولسه ماتقفلتش.' };
      }
      if (o.mode === 'close_old') {
        var cr = countShift({ counted: num(o.counted), note: 'قفل متأخر قبل فتح وردية جديدة' });
        if (!cr.ok) return cr;
        if (cr.needRecount) return { ok: false, needRecount: true, msg: 'العدّ مش مطابق — اعدّ تاني وادخل النتيجة قبل فتح وردية جديدة', clash: clash };
        d = shifts();
      }
      if (o.mode === 'handover') {
        var hr = handover({ counted: num(o.counted), toCashier: me.name, note: o.note || '' });
        if (!hr.ok) return hr;
        return { ok: true, shift: hr.newShift, handover: hr.handover, closed: hr.closed };
      }
    }
    var st = settings();
    var sh = { id: uid('SH'), openedAt: nowIso(), opening: num(o.opening), denominations: o.denominations || {},
      drawerId: drawerId, by: me.name, byRole: me.role, cash: [], expenses: [], counts: [], drawerOpens: [],
      expectedCloseAt: new Date(Date.now() + num(st.shiftHours) * 3600000).toISOString(),
      closed: false, locked: false, variance: null,
      exception: o.mode === 'other_drawer' ? { kind: 'درج مختلف', approver: String(o.approver || '').trim(), at: nowIso() } : null };
    d.items.push(sh); save(SHKEY, d);
    audit('فتح وردية بعهدة ' + Math.round(num(o.opening)) + ' — ' + me.name + ' · ' + (drawers().filter(function (x) { return x.id === drawerId; })[0] || {}).name, { module: 'retail' });
    return { ok: true, shift: sh };
  }
  /* تسليم واستلام: العد يقفل القديمة ويفتح الجديدة بالمعدود فعلياً، والفرق على القديمة */
  function handover(o) {
    o = o || {};
    var d = shifts();
    var old = d.items.filter(function (x) { return !x.closed; })[0];
    if (!old) return { ok: false, msg: 'مفيش وردية مفتوحة للتسليم' };
    var c = calcShift(old), counted = num(o.counted), diff = counted - c.expected;
    var me = meObj();
    old.counted = counted; old.expected = c.expected; old.difference = diff;
    old.cashSales = c.cashSales; old.cashReturns = c.cashReturns; old.collections = c.collections; old.expenses = c.expenses;
    old.closed = true; old.closedAt = nowIso(); old.closeNote = o.note || 'تسليم واستلام';
    old.counts = (old.counts || []).concat([{ counted: counted, at: nowIso(), by: me.name, handover: true }]);
    if (Math.abs(diff) < 0.005) { old.locked = true; old.approvedBy = '—'; }
    else {
      var st = settings(), repeat = previousDiffCount(old.by);
      old.variance = { state: 'مفتوح للمراجعة', amount: diff, level: (Math.abs(diff) <= num(st.smallDiffLimit) && repeat < num(st.repeatDiffCount)) ? 'manager' : 'owner',
        limitApplied: num(st.smallDiffLimit), repeatCount: repeat, openedAt: nowIso(), counts: old.counts.length };
    }
    var newSh = { id: uid('SH'), openedAt: nowIso(), opening: counted, denominations: {},
      drawerId: old.drawerId, by: me.name, byRole: me.role, cash: [], expenses: [], counts: [], drawerOpens: [],
      expectedCloseAt: new Date(Date.now() + num(st.shiftHours) * 3600000).toISOString(),
      closed: false, locked: false, variance: null,
      handoverFrom: { shiftId: old.id, cashier: old.by, counted: counted, at: nowIso() } };
    d.items.push(newSh); save(SHKEY, d);
    var hr = { from: old.by, to: me.name, counted: counted, difference: diff, at: nowIso() };
    var hd = load('retail.handovers', { items: [] }); hd.items = hd.items || []; hd.items.push(hr); save('retail.handovers', hd);
    audit('تسليم واستلام: ' + old.by + ' ← ' + me.name + ' · معدود ' + Math.round(counted) + ' · فرق ' + Math.round(diff), { module: 'retail' });
    return { ok: true, closed: old, newShift: newSh, handover: hr };
  }
  function handovers() { var d = load('retail.handovers', { items: [] }); return d.items || []; }
  function currentShift() { var d = shifts(); var open = d.items.filter(function (x) { return !x.closed; }); return open.length ? open[open.length - 1] : null; }
  function currentShiftId() { var s = currentShift(); return s ? s.id : ''; }
  function addCash(amount, note) {
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية اتقفلت واتعمدت — مفيش تعديل عليها' };
    sh.cash.push({ amount: num(amount), note: note || '', at: nowIso(), by: meObj().name });
    save(SHKEY, d);
    return { ok: true, collected: sh.cash.reduce(function (a, x) { return a + num(x.amount); }, 0) };
  }
  /* فتح درج من غير بيعة — بيتسجل على الوردية بسبب، ومحدش يفتح درج من غير أثر */
  function drawerOpen(reason) {
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة — فتح الدرج بيتسجل على وردية' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية مقفولة ومتعمدة' };
    var why = String(reason || '').trim();
    sh.drawerOpens = sh.drawerOpens || [];
    sh.drawerOpens.push({ at: nowIso(), by: meObj().name, reason: why || 'بدون سبب مكتوب' });
    save(SHKEY, d);
    audit('فتح درج من غير بيعة — ' + (why || 'بدون سبب'), { module: 'retail' });
    return { ok: true, count: sh.drawerOpens.length };
  }
  /* مصروف أو سحب كاش من الدرج — باعتماد */
  function addExpense(amount, note, approver) {
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة' };
    var ap = String(approver || '').trim();
    if (!ap) return { ok: false, msg: 'المصروف النقدي محتاج اعتماد' };
    if (ap === meObj().name) return { ok: false, msg: 'اللي بيصرف مايعتمدش مصروفه بنفسه' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية اتقفلت واتعمدت — مفيش تعديل عليها' };
    sh.expenses.push({ amount: num(amount), note: note || '', approver: ap, at: nowIso(), by: meObj().name });
    save(SHKEY, d);
    return { ok: true, expenses: sh.expenses.reduce(function (a, x) { return a + num(x.amount); }, 0) };
  }
  /* حساب الوردية: عهدة + مبيعات وتحصيلات كاش − مرتجعات كاش معتمدة − مصروفات كاش معتمدة */
  function calcShift(sh) {
    var invs = invoices().filter(function (x) { return x.shiftId === sh.id; });
    var cashSales = invs.reduce(function (a, x) {
      return a + (x.payments || []).filter(function (p) { return p.method === 'كاش'; }).reduce(function (b, p) { return b + num(p.amount); }, 0);
    }, 0);
    var cashCns = creditNotes().filter(function (c) { return c.shiftId === sh.id && c.settle === 'رد نقدي' && c.approved; });
    var cashReturns = cashCns.reduce(function (a, c) { return a + num(c.refundTotal); }, 0);
    var collections = (sh.cash || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var expenses = (sh.expenses || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var expected = num(sh.opening) + cashSales + collections - cashReturns - expenses;
    return { cashSales: cashSales, cashReturns: cashReturns, cashReturnsCount: cashCns.length, collections: collections,
      expenses: expenses, expected: expected, invoices: invs.length, returns: cashCns };
  }
  function previousDiffCount(cashier) {
    return shifts().items.filter(function (x) { return x.by === cashier && x.closed && Math.abs(num(x.difference)) > 0.004; }).length;
  }
  /* عد أعمى: الكاشير بيدخل اللي عدّه قبل ما يشوف المفروض، والفرق مش صفر بيطلب إعادة عد */
  function countShift(o) {
    o = o || {};
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية مقفولة ومتعمدة — مفيش تعديل' };
    var counted = num(o.counted);
    var c = calcShift(sh);
    var diff = counted - c.expected;
    var st0 = settings();
    var lateHrs = sh.expectedCloseAt ? (Date.now() - new Date(sh.expectedCloseAt).getTime()) / 3600000 : 0;
    var isLate = lateHrs > 1;
    if (isLate) {
      var ap0 = String(o.approver || '').trim();
      if (!ap0) return { ok: false, needLateApproval: true, lateHours: Math.round(lateHrs), msg: 'القفل متأخر ' + Math.round(lateHrs) + ' ساعة — محتاج اعتماد' + (lateHrs > num(st0.lateManagerHours) ? ' المالك' : ' مدير') };
      if (ap0 === sh.by) return { ok: false, msg: 'الكاشير مايعتمدش قفله المتأخر بنفسه' };
      if (lateHrs > num(st0.lateManagerHours) && o.approverRole !== 'owner') return { ok: false, msg: 'تأخير أكتر من ' + num(st0.lateManagerHours) + ' ساعة محتاج اعتماد المالك' };
    }
    sh.counts.push({ counted: counted, denominations: o.denominations || {}, note: o.note || '', at: nowIso(), by: meObj().name });
    if (diff !== 0 && sh.counts.length < 2) {
      save(SHKEY, d);
      return { ok: true, needRecount: true, msg: 'العدّ مش مطابق — اعدّ تاني وادخل النتيجة قبل الاعتماد' };
    }
    sh.counted = counted; sh.denominations = o.denominations || {};
    sh.expected = c.expected; sh.difference = diff; sh.cashSales = c.cashSales; sh.cashReturns = c.cashReturns;
    sh.cashReturnsCount = c.cashReturnsCount; sh.collections = c.collections; sh.expenses = c.expenses;
    sh.closed = true; sh.closedAt = nowIso(); sh.closeNote = o.note || '';
    sh.lateClose = isLate ? { hours: Math.round(lateHrs), approver: String(o.approver || '').trim(), role: o.approverRole || 'manager', at: nowIso() } : null;
    if (Math.abs(diff) < 0.005) { sh.locked = true; sh.variance = null; sh.approvedBy = '—'; }
    else {
      var st = settings(), repeat = previousDiffCount(sh.by);
      var level = (Math.abs(diff) <= num(st.smallDiffLimit) && repeat < num(st.repeatDiffCount)) ? 'manager' : 'owner';
      if (sh.byRole === 'manager') level = 'owner';
      sh.variance = { state: 'مفتوح للمراجعة', amount: diff, level: level, limitApplied: num(st.smallDiffLimit),
        repeatCount: repeat, openedAt: nowIso(), counts: sh.counts.length };
    }
    save(SHKEY, d);
    audit('تقفيل وردية: متوقع ' + Math.round(c.expected) + ' · معدود ' + Math.round(counted) + ' · فرق ' + Math.round(diff), { module: 'retail' });
    return { ok: true, closed: true, shift: sh, difference: diff };
  }
  /* المدير يقفل نيابة عن كاشير مشي — العجز يفضل للمراجعة ومايتحملش للكاشير */
  function closeOnBehalf(o) {
    o = o || {};
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === o.shiftId && !x.closed; })[0];
    if (!sh) return { ok: false, msg: 'مفيش وردية مفتوحة بالمعرّف ده' };
    var ap = String(o.approver || '').trim();
    if (!ap) return { ok: false, msg: 'اكتب اسم المدير اللي بيقفل' };
    if (ap === sh.by) return { ok: false, msg: 'الكاشير نفسه مش موجود — القفل لازم يكون بحد تاني' };
    if (!String(o.reason || '').trim()) return { ok: false, msg: 'سبب القفل نيابة عن الكاشير مطلوب' };
    var c = calcShift(sh), counted = num(o.counted), diff = counted - c.expected;
    sh.counted = counted; sh.expected = c.expected; sh.difference = diff;
    sh.cashSales = c.cashSales; sh.cashReturns = c.cashReturns; sh.collections = c.collections; sh.expenses = c.expenses;
    sh.closed = true; sh.closedAt = nowIso(); sh.locked = true;
    sh.closedByManager = { approver: ap, onBehalfOf: sh.by, reason: o.reason || '', witnesses: o.witnesses || '', at: nowIso() };
    sh.counts = (sh.counts || []).concat([{ counted: counted, at: nowIso(), by: ap, onBehalf: true }]);
    if (Math.abs(diff) >= 0.005) {
      sh.variance = { state: 'مفتوح للمراجعة', amount: diff, level: 'manager', limitApplied: num(settings().smallDiffLimit),
        repeatCount: previousDiffCount(sh.by), openedAt: nowIso(), counts: sh.counts.length, notChargedToCashier: true };
    }
    save(SHKEY, d);
    audit('قفل نيابة عن ' + sh.by + ' بواسطة ' + ap + ' · فرق ' + Math.round(diff), { module: 'retail' });
    return { ok: true, shift: sh };
  }
  /* تحذيرات الوردية: مستحقة القفل، متأخرة، ومن يوم فات */
  function shiftWarnings() {
    var open = shifts().items.filter(function (x) { return !x.closed; });
    var now = Date.now(), out = { open: open.length, dueSoon: [], overdue: [], fromYesterday: [], names: [] };
    open.forEach(function (x) {
      out.names.push(x.by);
      var due = x.expectedCloseAt ? new Date(x.expectedCloseAt).getTime() : 0;
      if (due && now > due) out.overdue.push({ id: x.id, by: x.by, hours: Math.round((now - due) / 3600000) });
      else if (due && due - now < 3600000) out.dueSoon.push({ id: x.id, by: x.by, minutes: Math.round((due - now) / 60000) });
      var day = new Date(x.openedAt); day.setHours(0, 0, 0, 0);
      var today = new Date(); today.setHours(0, 0, 0, 0);
      if (day.getTime() < today.getTime()) out.fromYesterday.push({ id: x.id, by: x.by, openedAt: x.openedAt });
    });
    return out;
  }
  function settleDb() { var d = load(STLKEY, { items: [] }); d.items = d.items || []; return d; }
  function settlements(shiftId) { return settleDb().items.filter(function (x) { return !shiftId || x.shiftId === shiftId; }); }
  /* اعتماد العجز/الزيادة: حركة تسوية مربوطة بالقفل — مش تعديل على أرقام القفل */
  function approveVariance(o) {
    o = o || {};
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === o.shiftId; })[0];
    if (!sh) return { ok: false, msg: 'الوردية مش موجودة' };
    if (!sh.variance || sh.variance.state !== 'مفتوح للمراجعة') return { ok: false, msg: 'مفيش فرق مفتوح للمراجعة على الوردية دي' };
    var approver = String(o.approver || '').trim();
    if (!approver) return { ok: false, msg: 'اكتب اسم المعتمد' };
    if (approver === sh.by) return { ok: false, msg: 'الكاشير مايعتمدش عجزه بنفسه — لازم معتمد تاني' };
    var role = o.approverRole || 'manager';
    if (sh.variance.level === 'owner' && role !== 'owner') return { ok: false, msg: 'الفرق ده محتاج اعتماد المالك (فوق الحد أو متكرر لنفس الكاشير)' };
    var action = o.action || 'عجز غير مفسر';
    var absDiff = Math.abs(num(sh.difference));
    if (action === 'مصروف فروقات' && absDiff > num(sh.variance.limitApplied) + 0.005) return { ok: false, msg: 'مصروف الفروقات مسموح جوه الحد (' + Math.round(sh.variance.limitApplied) + ') بس — الفرق ' + Math.round(absDiff) };
    if (action === 'مسؤولية على الكاشير' && role !== 'owner') return { ok: false, msg: 'المسؤولية على الكاشير باعتماد المالك بس' };
    if (action === 'تصحيح تسجيل' && !String(o.note || '').trim()) return { ok: false, msg: 'تصحيح التسجيل محتاج وصف الحركة اللي هتتصحح' };
    var st = settleDb();
    var rec = { id: uid('STL'), shiftId: sh.id, cashier: sh.by, difference: num(sh.difference), action: action,
      approver: approver, approverRole: role, note: o.note || '', at: nowIso(),
      status: action === 'عجز غير مفسر' ? 'معلق تحت المراجعة' : 'معتمد',
      kind: action === 'زيادة غير مفسرة' ? 'التزام' : (action === 'مسؤولية على الكاشير' ? 'مديونية على الكاشير' : (action === 'مصروف فروقات' ? 'مصروف' : 'تسوية')) };
    st.items.push(rec); save(STLKEY, st);
    sh.variance.state = rec.status === 'معلق تحت المراجعة' ? 'معلق تحت المراجعة' : 'معتمد';
    sh.variance.approvedBy = approver; sh.variance.approvedRole = role; sh.variance.action = action; sh.variance.settlementId = rec.id;
    sh.locked = true; sh.approvedBy = approver;
    save(SHKEY, d);
    audit('اعتماد فرق وردية ' + Math.round(num(sh.difference)) + ' — ' + action + ' باعتماد ' + approver, { module: 'retail' });
    return { ok: true, settlement: rec, shift: sh };
  }
  /* ملخص الاعتماد للمدير: مش الرقم وخلاص */
  function shiftSummary(sh) {
    if (!sh) return null;
    var invs = invoices().filter(function (x) { return x.shiftId === sh.id; });
    var cns = creditNotes().filter(function (c) { return c.shiftId === sh.id; });
    var discounts = invs.filter(function (x) { return (x.lines || []).some(function (l) { return num(l.disc) > 0; }); })
      .map(function (x) { return { no: x.no, disc: (x.lines || []).reduce(function (a, l) { return a + num(l.disc) * num(l.qty); }, 0), total: x.total }; });
    var last = shifts().items.filter(function (x) { return x.by === sh.by && x.id !== sh.id && x.closed; })
      .slice(-5).reverse().map(function (x) { return { at: x.closedAt, difference: num(x.difference), expected: num(x.expected), counted: num(x.counted) }; });
    return {
      cashier: sh.by, opening: num(sh.opening), cashSales: num(sh.cashSales), collections: num(sh.collections),
      cashReturns: num(sh.cashReturns), cashReturnsCount: num(sh.cashReturnsCount), expenses: num(sh.expenses),
      expected: num(sh.expected), counted: num(sh.counted), difference: num(sh.difference),
      returnsDetail: cns.map(function (c) { return { cn: c.creditNote, amount: num(c.refundTotal), settle: c.settle, approver: c.approver || '—', by: c.by }; }),
      discounts: discounts, bigDiscounts: discounts.filter(function (d) { return d.total && d.disc / d.total >= 0.1; }),
      drawerOpens: (sh.drawerOpens || []), editedAfterPay: [],
      lastShifts: last, counts: sh.counts || [], settlements: settlements(sh.id)
    };
  }
  function pendingVariances() { return shifts().items.filter(function (x) { return x.variance && x.variance.state !== 'معتمد'; }); }
  function shiftsReport() {
    var d = shifts().items;
    var open = d.filter(function (x) { return !x.closed; });
    var closed = d.filter(function (x) { return x.closed; });
    return { open: open.length, closed: closed.length,
      expected: closed.reduce(function (a, x) { return a + num(x.expected); }, 0),
      counted: closed.reduce(function (a, x) { return a + num(x.counted); }, 0),
      diff: closed.reduce(function (a, x) { return a + num(x.difference); }, 0),
      pending: pendingVariances().length,
      current: open.length ? open[open.length - 1] : null };
  }

  window.QItems = { add: addItem, find: find, list: listItems, priceFor: priceFor, stockOf: stockOf, adjust: adjustStock, label: itemLabel };
  window.QRetail = { sell: sell, ret: ret, retNoInvoice: retNoInvoice, payInvoice: payInvoice, summary: salesSummary, clientCredit: clientCredit,
    stocktake: stocktake, stocktakes: function () { return stocktakes().items; }, tx: function () { return txDb().items; },
    invoices: invoices, invoice: invByNo, creditNotes: creditNotes, returnedQty: returnedQty, creditLedger: creditLedger,
    useCredit: useCredit, staleCredits: staleCredits, lowestRecentPrice: lowestRecentPrice, exceptions: exceptions };
  window.QShift = { open: openShift, current: currentShift, addCash: addCash, addExpense: addExpense, drawerOpen: drawerOpen,
    handover: handover, handovers: handovers, closeOnBehalf: closeOnBehalf, warnings: shiftWarnings,
    drawers: drawers, addDrawer: addDrawer, count: countShift,
    approve: approveVariance, summary: shiftSummary, pending: pendingVariances, report: shiftsReport, all: function () { return shifts().items; },
    settings: settings, setSettings: setSettings, calc: calcShift, settlements: settlements };
})();
