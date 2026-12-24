/* QARAR 2 — دفتر آجل الموردين
   أمر شراء ← استلام (كامل أو جزئي) ← فاتورة المورد ← دفتر حركة لكل مورد + أعمار ديون من تاريخ الاستحقاق.
   المطابقة الثلاثية قبل اعتماد أي فاتورة، تخصيص الدفعات على فواتير، إشعار دائن للمرتجع،
   إلغاء بقيد عكسي ظاهر، وكشف حساب للمورد. */
(function () {
  var KEY = 'purchasing';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) {
    var v = Number(n) || 0;
    var body = Math.abs(v - Math.round(v)) > 0.005
      ? Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : fmt(Math.abs(v));
    return '\u2066' + (v < -0.005 ? '-' : '') + body + '\u2069 ج';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return window.QDay.iso(d); }
  function addDays(iso, n) { var d = new Date((iso || today()) + 'T00:00:00'); d.setDate(d.getDate() + (Number(n) || 0)); return window.QDay.iso(d); }
  function dayDiff(a, b) { return Math.round((new Date((b || today()) + 'T00:00:00') - new Date((a || today()) + 'T00:00:00')) / 86400000); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function dateOpts(days) {
    var out = '', n = days || 45;
    for (var i = 0; i < n; i++) { var d = daysAgo(i); out += '<option value="' + d + '">' + esc(arD(d)) + '</option>'; }
    return out;
  }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date((iso || today()) + 'T00:00:00')) : iso; } catch (e) { return iso || ''; } }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function K() { return KEY; }

  var st = { supplier: null };

  function blank() { return { suppliers: [], pos: [], receipts: [], invoices: [], payments: [], creditNotes: [], seeded: false }; }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    ['suppliers', 'pos', 'receipts', 'invoices', 'payments', 'creditNotes'].forEach(function (k) { p[k] = p[k] || []; });
    p.suppliers.forEach(function (s) { if (s.creditDays == null) s.creditDays = 30; });
    p.pos.forEach(function (x) { x.receipts = x.receipts || []; });
    /* مفيش بيانات وهمية: بنبدأ فاضي — بس لو المخزن نفسه تالف ما نطمسوش بحفظ
       seeded فوقه قبل ما بوابة التصدير/المراجعة تشوفه */
    if (!p.seeded) { p.seeded = true; if (!ownStoreCorrupt()) save(p); }
    return p;
  }
  /* موجة 3: الحفظ بيرجع نتيجته الحقيقية — قبل كده كان بيبلع الفشل وكل مسار كتابة
     بيعلن نجاح حتى لو المستند ما اتحفظش، فإعادة المحاولة كانت بتكرر الأثر. */
  function save(p) {
    try { return !!(window.QStore && window.QStore.setKv) && window.QStore.setKv(K(), p) !== false; }
    catch (e) { return false; }
  }
  /* مفتاح عملية اختياري لكل محاولة كتابة (المودال/الزرار بيولّده ويثبّته عبر إعادة
     النقر/المحاولة): إعادة نفس المفتاح ترجع نفس المستند duplicate بلا أثر ثانٍ،
     ومفتاح على مستند/مورد تاني مرفوض. من غير مفتاح بيتولّد داخليًا، فالحماية
     للمنده اللي بيمرر مفتاحه — نفس عقد purchase-pro. */
  function opKeyOf(v) {
    var k = (v && typeof v === 'object') ? (v.opKey || v.idemKey) : v;
    return String(k || '').trim() || uid('OP');
  }
  /* تجميع سطور نفس الصنف قبل أي فحص حدّ: الفحص على المجموع لا على كل سطر لوحده
     (6+6 على متبقي/متاح 10 كانت بتمر سطرًا سطرًا). */
  function aggByName(linesIn) {
    var agg = [];
    (linesIn || []).forEach(function (l) {
      if (!l || !(num(l.qty) > 0)) return;
      var ex = null;
      agg.forEach(function (a) { if (a.name === l.name) ex = a; });
      if (ex) { ex.qty += num(l.qty); ex.value += num(l.qty) * num(l.price); }
      else agg.push({ name: l.name, qty: num(l.qty), value: num(l.qty) * num(l.price) });
    });
    agg.forEach(function (a) { a.price = a.qty > 0 ? a.value / a.qty : 0; delete a.value; });
    return agg;
  }
  function toast(msg) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(msg); } catch (e) {} }
  /* بوابة نسخ/طباعة كشف حساب المورد (التصدير الوحيد في الوحدة: stmtCopy/stmtPrint؛
     مفيش مشاركة/تنزيل/واتساب هنا): بيانات وهمية/demo (علم demo على مستند QD أو
     صنف موسوم demo أو QTestData.active أو quickstart.demo) أو تالفة/corrupt (علم
     corrupt أو QD.load بيقع أو مخزن purchasing نفسه غير مقروء) = قفل فعلي داخل
     المعالج ضد النقر القسري، سبب عربي يسمي الوهمي/التلف، صفر clipboard/print.
     «ناقص للقرار» (QDataGate.canJudge=false) وحده لا يقفل: الكشف سجلات فعلية
     مسجلة لا توصية، فمن QDataGate بنقرا isDemo/isCorrupt بس. غياب QD/QTestData
     (ترتيب تحميل) مش دليل وهمي/تالف فما يقفلش لوحده. */
  function ownStoreCorrupt() {
    try {
      if (window.QStore && window.QStore.mode && window.QStore.mode !== 'local') return false;
      var raw = window.localStorage && window.localStorage.getItem('qarar2.kv.' + KEY);
      if (!raw) return false;
      var v = JSON.parse(raw);
      return !v || typeof v !== 'object' || Array.isArray(v);
    } catch (e) { return true; }
  }
  function exportGate(what) {
    var demo = false, corrupt = false, D = null;
    try { demo = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
    try {
      D = (window.QD && window.QD.load) ? window.QD.load() : null;
      if (D) {
        if (D.demo === true) demo = true;
        if (D.corrupt === true) corrupt = true;
        if (!demo && Array.isArray(D.items))
          demo = D.items.some(function (x) { return x && x.demo === true; });
      }
    } catch (e2) { corrupt = true; }
    if (window.QDataGate && window.QDataGate.evaluate) {
      try {
        var g = window.QDataGate.evaluate(D || undefined);
        if (g) { corrupt = corrupt || g.isCorrupt === true; demo = demo || g.isDemo === true; }
      } catch (e3) {}
    }
    if (!demo) {
      try {
        var made = (window.QStore && window.QStore.kv) ? window.QStore.kv('quickstart.demo') : null;
        if (made && Array.isArray(made.items) && made.items.length) demo = true;
      } catch (e4) {}
    }
    if (!corrupt) corrupt = ownStoreCorrupt();
    if (corrupt) return { ok: false, gate: 'corrupt',
      msg: 'مقفول: بيانات المحل تالفة ومش مقروءة سليم — ' + what + ' واقف لحد ما تصلّح البيانات أو تسترجع نسخة سليمة، عشان ما يطلعش كشف بأرقام مش موثوقة.' };
    if (demo) return { ok: false, gate: 'demo',
      msg: 'مقفول: دي بيانات وهمية/تجريبية مش أرقام محلك — ' + what + ' واقف لحد ما تمسح التجريبي وتدخل أرقامك الحقيقية.' };
    return { ok: true, gate: '', msg: '' };
  }
  function gateAttr(what) {
    var g = exportGate(what);
    return g.ok ? '' : ' disabled aria-disabled="true" title="' + esc(g.msg) + '"';
  }

  function seed(p) {
    var S = [
      ['شركة الألبان المتحدة', 3, 30, 0],
      ['توزيع الجملة — الحاج سيد', 7, 15, 12000],
      ['مصنع المنظفات الحديثة', 10, 45, 0],
      ['مزارع الوادي للدواجن', 2, 7, 4500]
    ];
    S.forEach(function (x) { p.suppliers.push({ id: uid('SP'), name: x[0], lead: x[1], creditDays: x[2], opening: x[3], phone: '' }); });
    var sp = p.suppliers;

    /* أمر مكتمل: اتاستلم واتفاتر — عشان الأعمار تبان */
    var po1 = { id: uid('PO'), no: 'PO-1001', supplierId: sp[0].id, items: [{ name: 'لبن 1 لتر', qty: 100, cost: 22 }], status: 'مفوتر', created: daysAgo(45), receipts: [], invoiceId: null, cancelled: null };
    p.pos.push(po1);
    var r1 = { id: uid('RC'), no: 'RC-1001', poId: po1.id, supplierId: sp[0].id, date: daysAgo(44), lines: [{ name: 'لبن 1 لتر', qty: 100, cost: 22, landed: 22 }], extras: [], extraTotal: 0, cancelled: null };
    p.receipts.push(r1); po1.receipts.push(r1.id);
    var inv1 = { id: uid('IN'), no: '1042', supplierId: sp[0].id, poId: po1.id, receiptId: r1.id, lines: [{ name: 'لبن 1 لتر', qty: 100, price: 22 }], amount: 2200, issued: daysAgo(40), due: addDays(daysAgo(40), 30), note: 'فاتورة أمر PO-1001', cancelled: null, match: { qtyVar: 0, priceVar: 0, confirmed: true } };
    p.invoices.push(inv1); po1.invoiceId = inv1.id;
    /* مرتجع بإشعار دائن مربوط بالفاتورة الأصلية */
    p.creditNotes.push({ id: uid('CN'), no: 'CN-1001', supplierId: sp[0].id, invoiceId: inv1.id, amount: 44, date: daysAgo(5), lines: [{ name: 'لبن 1 لتر', qty: 2, price: 22 }], reason: 'عبوتين تالفين رجعوا للمورد', cancelled: null });

    /* أمر مستلم جزئيًا: مطلوب 40 وجالي 25 + تكاليف شحن موزعة على القطعة */
    var po2 = { id: uid('PO'), no: 'PO-1002', supplierId: sp[1].id, items: [{ name: 'زيت 5 لتر', qty: 40, cost: 95 }], status: 'مستلم جزئي', created: daysAgo(6), receipts: [], invoiceId: null, cancelled: null };
    p.pos.push(po2);
    var landed2 = 95 + (300 / 25);
    var r2 = { id: uid('RC'), no: 'RC-1002', poId: po2.id, supplierId: sp[1].id, date: daysAgo(4), lines: [{ name: 'زيت 5 لتر', qty: 25, cost: 95, landed: Math.round(landed2 * 100) / 100 }], extras: [{ kind: 'شحن', amount: 300 }], extraTotal: 300, cancelled: null };
    p.receipts.push(r2); po2.receipts.push(r2.id);

    /* دفعة مقدمة قبل أي فاتورة: حق ليك عند المورد مش دين عليك */
    p.payments.push({ id: uid('PY'), supplierId: sp[1].id, amount: 5000, ts: daysAgo(3), method: 'تحويل', allocations: [], cancelled: null });
  }

  /* ================= الحسابات ================= */
  function sup(p, id) { return p.suppliers.filter(function (x) { return x.id === id; })[0] || null; }
  /* قايمة موردي الدفتر + موردي ملف العملاء والموردين (من a38، مكيّفة):
     المورد اللي اتعمل من CRM لازم يبان هنا بنفس الرقم الموحّد،
     مش صفر ولا مختفي. الافتتاحي المعروض من ملف CRM، ودفتر المشتريات
     التاريخي ما بيجمعش عليه (تحذير المطابقة في حوار الدفع زي ما هو). */
  function supList(p) {
    p = p || load();
    var out = p.suppliers.map(function (s) {
      return { id: s.id, name: s.name, lead: s.lead, creditDays: s.creditDays,
        opening: num(s.opening), displayOpening: num(s.opening), phone: s.phone || '', inBook: true, hasCrm: false };
    });
    var byId = {}, byName = {};
    out.forEach(function (s) { byId[String(s.id)] = s; var nm = String(s.name || '').trim(); if (nm) byName[nm] = s; });
    try {
      var cs = (window.QCRM && window.QCRM.suppliers) ? (window.QCRM.suppliers({}) || []) : [];
      cs.forEach(function (x) {
        var nm = String(x.name || '').trim();
        if (!nm) return;
        var hit = byId[String(x.id)] || byName[nm];
        if (hit) {
          hit.hasCrm = true;
          if (!hit.displayOpening && num(x.opening)) hit.displayOpening = num(x.opening);
          return;
        }
        var row = { id: x.id, name: nm, lead: num(x.leadDays), creditDays: 30,
          opening: 0, displayOpening: num(x.opening), phone: String(x.phone || ''), inBook: false, hasCrm: true };
        out.push(row); byId[String(x.id)] = row; byName[nm] = row;
      });
    } catch (eSL) {}
    return out;
  }
  /* أرقام الصف: موحّدة من reconcile لو للمورد ملف CRM، وإلا حساب الدفتر التاريخي */
  function unifiedRow(p, s) {
    try {
      if (window.QCRM && window.QCRM.supplierReconcile) {
        var rec = window.QCRM.supplierReconcile(s.id);
        if (rec) return { due: Math.max(0, num(rec.unifiedNet)), advance: Math.max(0, num(rec.advance)) };
      }
    } catch (eUR) {}
    return { due: debtOf(p, s.id), advance: advanceOf(p, s.id) };
  }
  /* تسجيل مورد جاي من شاشة تانية في الدفتر بنفس الرقم وافتتاحي صفر:
     الافتتاحي الحقيقي في ملف CRM وبيتعرض موحّد، فما يتحسبش مرتين
     ولا يبان كفاتورة تاريخية في تحذير المطابقة. */
  function ensureSupplier(o) {
    o = o || {};
    var id = String(o.id || '').trim();
    if (!id) return { ok: false, msg: 'رقم المورد مطلوب' };
    var p = load(), s = sup(p, id);
    if (!s) {
      s = { id: id, name: String(o.name || '').trim(), lead: num(o.lead),
        creditDays: num(o.creditDays) || 30, opening: 0, phone: String(o.phone || '') };
      p.suppliers.push(s);
    } else if (o.name) s.name = String(o.name).trim();
    save(p);
    return { ok: true, supplier: s };
  }
  function poOf(p, id) { return p.pos.filter(function (x) { return x.id === id; })[0] || null; }
  function invOf(p, id) { return p.invoices.filter(function (x) { return x.id === id; })[0] || null; }

  function paidOn(p, invId) {
    var s = 0;
    p.payments.forEach(function (pay) {
      if (pay.cancelled) return;
      (pay.allocations || []).forEach(function (a) { if (a.invoiceId === invId) s += num(a.amount); });
    });
    return s;
  }
  function creditedOn(p, invId) {
    return p.creditNotes.filter(function (c) { return c.invoiceId === invId && !c.cancelled; })
      .reduce(function (a, c) { return a + num(c.amount); }, 0);
  }
  function invoiceOpen(p, inv) {
    if (!inv || inv.cancelled) return 0;
    return Math.max(0, num(inv.amount) - paidOn(p, inv.id) - creditedOn(p, inv.id) - num(inv.paid));
  }
  function debtOf(p, sid) {
    var s = sup(p, sid), base = s ? num(s.opening) : 0;
    return p.invoices.filter(function (x) { return x.supplierId === sid; })
      .reduce(function (a, x) { return a + invoiceOpen(p, x); }, base);
  }
  function advanceOf(p, sid) {
    var s = 0;
    p.payments.forEach(function (pay) {
      if (pay.cancelled || pay.supplierId !== sid) return;
      s += advanceOfDoc(pay);
    });
    return s;
  }
  /* المستحق الموحّد (دفتر CRM + مشتريات برو) قبل الدفعة: الدفعة من هنا
     بتسدده الأول حتى لو مفيش فاتورة مشتريات مفتوحة تتوزع عليها،
     والزيادة بس مقدمة. من غير ده حوار الدفع كان بيقول «كلها مقدمة»
     رغم وجود مستحق 150 ودفعة 200. */
  function unifiedDueOf(sid) {
    try {
      if (window.QCRM && window.QCRM.supplierReconcile) {
        var rec = window.QCRM.supplierReconcile(sid);
        if (rec) return Math.max(0, num(rec.unifiedNet));
      }
    } catch (e) {}
    return 0;
  }
  function splitOf(amt, allocated, dueBefore) {
    var settled = Math.min(num(amt), Math.max(num(allocated), num(dueBefore)));
    return { dueSettled: Math.round(settled * 100) / 100,
      advance: Math.round(Math.max(0, num(amt) - settled) * 100) / 100 };
  }
  function netOf(p, sid) { return debtOf(p, sid) - advanceOf(p, sid); }
  function totalPayable(p) { p = p || load(); return Math.round(supList(p).reduce(function (a, s) { return a + unifiedRow(p, s).due; }, 0) * 100) / 100; }
  function totalAdvances(p) { p = p || load(); return Math.round(supList(p).reduce(function (a, s) { return a + unifiedRow(p, s).advance; }, 0) * 100) / 100; }

  function aging(p) {
    var b = { 'مستحق': 0, '1-30': 0, '31-60': 0, '61+': 0 }, now = today();
    p.invoices.forEach(function (x) {
      var open = invoiceOpen(p, x);
      if (open <= 0) return;
      var d = dayDiff(x.due || x.issued, now);
      if (d <= 0) b['مستحق'] += open; else if (d <= 30) b['1-30'] += open; else if (d <= 60) b['31-60'] += open; else b['61+'] += open;
    });
    return b;
  }
  function dueSoon(p, days) {
    var now = today(), lim = addDays(now, days || 7);
    return p.invoices.reduce(function (a, x) {
      var open = invoiceOpen(p, x); if (open <= 0) return a;
      var d = x.due || x.issued;
      return (d >= now && d <= lim) ? a + open : a;
    }, 0);
  }

  function receivedQty(p, poId, name) {
    return p.receipts.filter(function (r) { return r.poId === poId && !r.cancelled; })
      .reduce(function (a, r) {
        return a + r.lines.filter(function (l) { return l.name === name; }).reduce(function (b, l) { return b + num(l.qty); }, 0);
      }, 0);
  }
  function invoicedQty(p, poId, name) {
    return p.invoices.filter(function (i) { return i.poId === poId && !i.cancelled; })
      .reduce(function (a, i) {
        return a + i.lines.filter(function (l) { return l.name === name; }).reduce(function (b, l) { return b + num(l.qty); }, 0);
      }, 0);
  }
  function returnedQty(p, invId, name) {
    return p.creditNotes.filter(function (c) { return c.invoiceId === invId && !c.cancelled; })
      .reduce(function (a, c) {
        return a + c.lines.filter(function (l) { return l.name === name; }).reduce(function (b, l) { return b + num(l.qty); }, 0);
      }, 0);
  }
  /* تكلفة القطعة بعد توزيع الشحن/الجمارك (متوسط مرجّح لكل استلامات الأمر) */
  function landedCost(p, poId, name) {
    var qty = 0, val = 0;
    p.receipts.filter(function (r) { return r.poId === poId && !r.cancelled && r.stockState !== 'pending'; }).forEach(function (r) {
      r.lines.forEach(function (l) {
        if (l.name !== name) return;
        var q = num(l.qty); qty += q; val += q * num(l.landed != null ? l.landed : l.cost);
      });
    });
    return qty ? val / qty : 0;
  }
  function poLines(p, po) {
    return po.items.map(function (it) {
      var rec = receivedQty(p, po.id, it.name), inv = invoicedQty(p, po.id, it.name);
      return { name: it.name, qty: num(it.qty), cost: num(it.cost), received: rec, invoiced: inv,
        remaining: Math.max(0, num(it.qty) - rec), toInvoice: Math.max(0, rec - inv), landed: landedCost(p, po.id, it.name) };
    });
  }
  function poSummary(p, po) {
    var ls = poLines(p, po);
    var remaining = ls.reduce(function (a, l) { return a + l.remaining; }, 0);
    var toInv = ls.reduce(function (a, l) { return a + l.toInvoice; }, 0);
    var ordered = ls.reduce(function (a, l) { return a + l.qty; }, 0);
    var received = ls.reduce(function (a, l) { return a + l.received; }, 0);
    var value = ls.reduce(function (a, l) { return a + l.qty * l.cost; }, 0);
    return { lines: ls, remaining: remaining, toInvoice: toInv, ordered: ordered, received: received, value: value };
  }

  /* المطابقة الثلاثية: أمر ← استلام ← فاتورة */
  function threeWay(p, po) {
    var out = { qty: [], price: [], ok: true };
    poLines(p, po).forEach(function (l) {
      if (l.received !== l.qty) out.qty.push({ name: l.name, ordered: l.qty, received: l.received, diff: l.qty - l.received });
    });
    p.invoices.filter(function (i) { return i.poId === po.id && !i.cancelled; }).forEach(function (i) {
      i.lines.forEach(function (l) {
        var rc = landedCost(p, po.id, l.name);
        if (Math.abs(num(l.price) - rc) > 0.009) out.price.push({ name: l.name, invoice: i.no || i.id, invPrice: num(l.price), recCost: rc });
      });
    });
    out.ok = out.qty.length === 0 && out.price.length === 0;
    return out;
  }

  /* دفتر الحركة: مدين (بيقلل اللي عليك) / دائن (بيزيده) */
  function ledger(p, sid) {
    var s = sup(p, sid), rows = [];
    if (s && num(s.opening)) rows.push({ kind: 'open', date: s.openingDate || daysAgo(60), doc: 'رصيد افتتاحي', desc: 'رصيد أول المدة', debit: 0, credit: num(s.opening) });
    p.invoices.filter(function (x) { return x.supplierId === sid; }).forEach(function (x) {
      rows.push({ kind: 'invoice', id: x.id, date: x.issued, doc: 'فاتورة ' + (x.no || ''), desc: x.note || '', debit: 0, credit: num(x.amount), dead: !!x.cancelled });
      if (x.cancelled) rows.push({ date: x.cancelled.at, doc: 'قيد عكسي', desc: 'إلغاء فاتورة ' + (x.no || '') + ' — ' + (x.cancelled.reason || ''), debit: num(x.amount), credit: 0, rev: true });
    });
    p.creditNotes.filter(function (c) { return c.supplierId === sid; }).forEach(function (c) {
      rows.push({ kind: 'credit', id: c.id, date: c.date, doc: 'إشعار دائن ' + (c.no || ''), desc: c.reason || 'مرتجع', debit: num(c.amount), credit: 0, dead: !!c.cancelled });
      if (c.cancelled) rows.push({ date: c.cancelled.at, doc: 'قيد عكسي', desc: 'إلغاء إشعار ' + (c.no || '') + ' — ' + (c.cancelled.reason || ''), debit: 0, credit: num(c.amount), rev: true });
    });
    p.payments.filter(function (y) { return y.supplierId === sid; }).forEach(function (y) {
      rows.push({ kind: 'payment', id: y.id, date: (y.ts || '').slice(0, 10), doc: 'دفعة', desc: (y.method || '') + (advanceOfDoc(y) ? ' · ' + money(advanceOfDoc(y)) + ' مقدمة' : ''), debit: num(y.amount), credit: 0, dead: !!y.cancelled });
      if (y.cancelled) rows.push({ date: y.cancelled.at, doc: 'قيد عكسي', desc: 'إلغاء دفعة — ' + (y.cancelled.reason || ''), debit: 0, credit: num(y.amount), rev: true });
    });
    rows.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var bal = 0;
    rows.forEach(function (r) { bal += num(r.credit) - num(r.debit); r.balance = bal; });
    return { rows: rows, opening: s ? num(s.opening) : 0, closing: bal };
  }
  function advanceOfDoc(y) {
    /* دفعة جديدة مخزّن تقسيمها الفعلي (سداد مستحق موحّد + مقدمة)؛
       القديمة بلا تقسيم بتتحسب زي ما كانت: غير الموزع مقدمة. */
    if (y.advanceSplit != null) return Math.max(0, num(y.advanceSplit));
    var used = (y.allocations || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    return Math.max(0, num(y.amount) - used);
  }

  /* ================= المخزون =================
     موجة 3: تخطيط على نسخة QD في الذاكرة بس من غير حفظ، واللي بينده بيحفظ مستنده
     في kv الأول وبعدين QD.save مرة واحدة لكل السطور (قبل كده كل سطر كان بيحفظ
     المخزون لوحده قبل مستند الوحدة، وفشل الحفظين كان بيبلع، والخروج كان بيقصّ
     لصفر صامتًا لو المخزون أقل من الكمية). الخروج فوق المخزون الفعلي مرفوض
     بالأرقام قبل أي حفظ. الدخول لصنف مش موجود بينشئه زي قبل. */
  function planStock(lines, dir) {
    var D;
    try { D = window.QD.load(); } catch (e) { return { ok: false, msg: 'بيانات المخزون مش مقروءة — العملية ماتسجلتش' }; }
    if (!D || typeof D !== 'object') return { ok: false, msg: 'بيانات المخزون مش مقروءة — العملية ماتسجلتش' };
    D.items = D.items || [];
    var agg = [];
    (lines || []).forEach(function (l) {
      if (!l || !(num(l.qty) > 0)) return;
      var ex = null;
      agg.forEach(function (a) { if (a.name === l.name) ex = a; });
      if (ex) { ex.value += num(l.qty) * num(l.cost); ex.qty += num(l.qty); }
      else agg.push({ name: l.name, qty: num(l.qty), value: num(l.qty) * num(l.cost) });
    });
    for (var i = 0; i < agg.length; i++) {
      var a = agg[i];
      a.cost = a.qty > 0 ? a.value / a.qty : 0; delete a.value;
      a.row = D.items.filter(function (x) { return x.name === a.name; })[0] || null;
      if (dir === 'out' && (!a.row || num(a.row.stock) + 1e-9 < a.qty))
        return { ok: false, msg: 'مخزون «' + a.name + '» الفعلي ' + fmt(a.row ? num(a.row.stock) : 0) +
          ' أقل من الكمية المطلوبة ' + fmt(a.qty) + ' — العملية ماتسجلتش ومفيش حاجة اتغيرت' };
    }
    agg.forEach(function (a) {
      if (dir === 'in') {
        if (a.row) {
          var oq = num(a.row.stock), oc = num(a.row.cost), nq = oq + a.qty;
          a.row.cost = nq ? Math.round(((oq * oc + a.qty * a.cost) / nq) * 100) / 100 : a.cost;
          a.row.stock = nq;
        } else {
          D.items.push({ id: uid('IT'), name: a.name, cat: 'مشتريات', cost: Math.round(a.cost * 100) / 100,
            price: Math.round(a.cost * 1.25), stock: a.qty, daily: 0, lead: 7, supplier: '', expiry: null, days: 0 });
        }
      } else {
        a.row.stock = Math.round((num(a.row.stock) - a.qty) * 100) / 100;
      }
    });
    return { ok: true, D: D };
  }
  function applyPlan(pl) {
    try { return window.QD.save(pl.D) !== false; } catch (e) { return false; }
  }
  /* حفظ مستند + مخزون بترتيب موجة 3: المستند في kv الأول (فشله = المخزون لم يُلمس
     وإعادة نفس المفتاح نظيفة)، بعده المخزون؛ فشل المخزون = تعويض بـ undo(p2)
     على نسخة محملة حديثًا وحفظها (نجاحه = صافي صفر وإعادة نظيفة، فشله = مستند
     pending باقٍ ورسالة تسمي رقمه للمراجعة اليدوية وإعادة نفس المفتاح duplicate
     بلا أثر ثانٍ). حد الانقطاع بين الحفظين هو نفس pending الموثق. */
  function saveDocThenStock(p, pl, undo, docNo, what, tagNo) {
    if (!save(p)) return { ok: false, msg: 'حفظ مستند ' + what + ' فشل — المخزون ما اتغيرش، حاول تاني' };
    if (tagNo) tagStockDoc(pl.D, tagNo); /* العلامة تتحفظ مع المخزون في نفس QD.save */
    if (applyPlan(pl)) return { ok: true };
    var p2 = load();
    undo(p2);
    if (save(p2)) return { ok: false, msg: 'حفظ المخزون فشل — ' + what + ' اتلغى ومفيش حاجة اتسجلت، حاول تاني' };
    return { ok: false, pending: true, msg: 'حفظ المخزون فشل ومستند ' + what + ' ' + docNo +
      ' لسه محفوظ pending — استكمله من تنبيه المستندات المعلّقة قبل أي محاولة جديدة' };
  }

  /* ================= الحركات ================= */
  function addSupplier(name, lead, creditDays, opening, opKeyIn) {
    var p = load(), opKey = opKeyOf(opKeyIn);
    var prev = p.suppliers.filter(function (x) { return x.opKey && x.opKey === opKey; })[0];
    if (prev) {
      if (prev.name !== String(name || '').trim())
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في إضافة مورد تاني — ابدأ محاولة جديدة' };
      return { ok: true, duplicate: true, supplier: prev };
    }
    if (!String(name || '').trim()) return { ok: false, msg: 'اسم المورد مطلوب' };
    var supplier = { id: uid('SP'), name: String(name).trim(), lead: num(lead), creditDays: num(creditDays) || 30, opening: num(opening), phone: '', opKey: opKey };
    p.suppliers.push(supplier);
    if (!save(p)) return { ok: false, msg: 'حفظ المورد فشل — ماتسجلش، حاول تاني' };
    return { ok: true, supplier: supplier };
  }
  function createPO(supplierId, itemName, qty, cost, opKeyIn) {
    var p = load(), opKey = opKeyOf(opKeyIn);
    var prev = p.pos.filter(function (x) { return x.opKey && x.opKey === opKey; })[0];
    if (prev) {
      if (prev.supplierId !== supplierId || !prev.items[0] || prev.items[0].name !== String(itemName || '').trim())
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في أمر شراء تاني — ابدأ محاولة جديدة' };
      return { ok: true, duplicate: true, po: prev };
    }
    if (!supplierId) return { ok: false, msg: 'اختار المورد' };
    if (!sup(p, supplierId)) return { ok: false, msg: 'المورد مش موجود' };
    if (!String(itemName || '').trim()) return { ok: false, msg: 'اسم الصنف مطلوب' };
    if (!(num(qty) > 0)) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var seq = 1001 + p.pos.length;
    var po = { id: uid('PO'), no: 'PO-' + seq, supplierId: supplierId,
      items: [{ name: String(itemName).trim(), qty: num(qty), cost: num(cost) }],
      status: 'أمر شراء', created: new Date().toISOString(), receipts: [], invoiceId: null, cancelled: null, opKey: opKey };
    p.pos.push(po);
    if (!save(p)) return { ok: false, msg: 'حفظ أمر الشراء فشل — ماتسجلش، حاول تاني' };
    return { ok: true, po: po };
  }

  /* استلام كامل أو جزئي + تكاليف إضافية موزعة على تكلفة القطعة.
     موجة 3: تجميع سطور نفس الصنف قبل فحص المتبقي، opKey ضد الازدواج، ومستند
     الاستلام وحالة الأمر يتحفظوا قبل المخزون مع تعويض عند فشل المخزون
     (saveDocThenStock). الاستلام وحده لا ينشئ دينًا في نموذج الوحدة دي: الدين
     عند فاتورة المورد، والأمر/الاستلام التزام مفتوح لا مستحق. */
  function receive(poId, linesIn, extras, opKeyIn) {
    if (window.QPeriod) { var _gp3 = window.QPeriod.guardDate(today(), 'استلام'); if (!_gp3.ok) return _gp3; }
    var p = load(), opKey = opKeyOf(opKeyIn);
    var prev = p.receipts.filter(function (x) { return x.opKey && x.opKey === opKey; })[0];
    if (prev) {
      if (prev.poId !== poId)
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في استلام على أمر تاني — ابدأ محاولة استلام جديدة' };
      var prevPo = poOf(p, poId);
      return { ok: true, duplicate: true, receipt: prev, pending: prev.stockState === 'pending',
        remaining: prevPo ? poSummary(p, prevPo).remaining : 0,
        msg: 'الاستلام ده مسجل قبل كده — ' + prev.no +
          (prev.stockState === 'pending' ? ' (لسه pending: راجعه يدويًا)' : '') };
    }
    var po = poOf(p, poId);
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي' };
    var ls = poLines(p, po), got = [];
    var agg = aggByName(linesIn);
    for (var i = 0; i < agg.length; i++) {
      var line = ls.filter(function (x) { return x.name === agg[i].name; })[0];
      if (!line) return { ok: false, msg: 'صنف مش في الأمر: ' + agg[i].name };
      if (agg[i].qty > line.remaining + 1e-9)
        return { ok: false, msg: 'مجموع كمية الاستلام في «' + line.name + '» ' + fmt(agg[i].qty) +
          ' أكبر من المتبقي في الأمر ' + fmt(line.remaining) + ' — الاستلام ماتسجلش ومفيش حاجة اتغيرت' };
      got.push({ name: agg[i].name, qty: agg[i].qty, cost: line.cost });
    }
    if (!got.length) return { ok: false, msg: 'اكتب كمية مستلمة في سطر واحد على الأقل' };
    var value = got.reduce(function (a, l) { return a + l.qty * l.cost; }, 0);
    var ex = (extras || []).filter(function (e) { return num(e.amount) > 0; }).map(function (e) { return { kind: e.kind || 'أخرى', amount: num(e.amount) }; });
    var exTotal = ex.reduce(function (a, e) { return a + e.amount; }, 0);
    var recLines = got.map(function (l) {
      var share = value > 0 ? exTotal * ((l.qty * l.cost) / value) : 0;
      return { name: l.name, qty: l.qty, cost: l.cost, landed: Math.round((l.cost + (share / l.qty)) * 100) / 100 };
    });
    var pl = planStock(recLines.map(function (l) { return { name: l.name, qty: l.qty, cost: l.landed }; }), 'in');
    if (!pl.ok) return pl;
    var _st3 = window.QPeriod ? window.QPeriod.nowStamp() : { iso: new Date().toISOString(), suspect: false };
    var rec = { id: uid('RC'), no: 'RC-' + (1001 + p.receipts.length), poId: po.id, supplierId: po.supplierId,
      date: today(), enteredAt: _st3.iso, clockSuspect: _st3.suspect, lines: recLines, extras: ex, extraTotal: exTotal,
      cancelled: null, opKey: opKey, stockState: 'pending' };
    var prevStatus = po.status, prevReceivedAt = po.receivedAt;
    p.receipts.push(rec); po.receipts.push(rec.id);
    var sum = poSummary(p, po);
    po.status = sum.remaining > 0 ? 'مستلم جزئي' : (sum.toInvoice > 0 ? 'مستلم' : po.status);
    po.receivedAt = new Date().toISOString();
    var saved = saveDocThenStock(p, pl, function (p2) {
      p2.receipts = p2.receipts.filter(function (x) { return x.id !== rec.id; });
      var po2 = poOf(p2, poId);
      if (po2) { po2.receipts = (po2.receipts || []).filter(function (id) { return id !== rec.id; });
        po2.status = prevStatus; po2.receivedAt = prevReceivedAt; }
    }, rec.no, 'الاستلام', rec.no);
    if (!saved.ok) { saved.receipt = rec; return saved; }
    rec.stockState = 'applied';
    var appliedSaved = save(p);
    return { ok: true, receipt: rec, remaining: sum.remaining, pending: !appliedSaved,
      msg: appliedSaved ? '' : 'الاستلام ' + rec.no + ' اتسجل والمخزون زاد، بس علامة الاكتمال ماحفظتش (pending)' };
  }

  /* فاتورة المورد: مطابقة ثلاثية إجبارية قبل الاعتماد — وهنا بس بينشأ دين المورد
     في الوحدة دي (الأمر والاستلام التزام مفتوح). موجة 3: سطور نفس الصنف تتجمع
     قبل فحص المستلم غير المفوتر (السعر المتجمع متوسط مرجّح)، opKey في o ضد
     الازدواج فوق حماية رقم الفاتورة القائمة، والحدّ هو المستلم المطبق فعليًا
     في المخزون لا استلام pending، وفشل الحفظ يفشل بصوت عالٍ. */
  function postInvoice(poId, o) {
    if (window.QSec) { var _g1 = window.QSec.guard('purchase', 'اعتماد فاتورة مورد'); if (!_g1.ok) return _g1; }
    var p = load(), opKey = opKeyOf(o);
    var prevInv = p.invoices.filter(function (x) { return x.opKey && x.opKey === opKey; })[0];
    if (prevInv) {
      if (prevInv.poId !== poId)
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في فاتورة على أمر تاني — ابدأ محاولة جديدة' };
      return { ok: true, duplicate: true, invoice: prevInv, amount: prevInv.amount, due: prevInv.due,
        msg: 'الفاتورة دي مسجلة قبل كده — ' + prevInv.no };
    }
    var po = poOf(p, poId);
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي' };
    var no = String((o && o.no) || '').trim();
    if (!no) return { ok: false, msg: 'رقم فاتورة المورد مطلوب' };
    var dup = p.invoices.filter(function (x) { return x.supplierId === po.supplierId && !x.cancelled && String(x.no).trim() === no; })[0];
    if (dup) return { ok: false, msg: 'رقم الفاتورة ' + no + ' مسجل قبل كده لنفس المورد (' + arD(dup.issued) + ')' };
    var issued = (o && o.issued) || today();
    if (window.QPeriod) { var _gp = window.QPeriod.guardDate(issued, 'فاتورة المورد'); if (!_gp.ok) return _gp; }
    var ls = poLines(p, po), invLines = [], qtyVar = [], priceVar = [];
    var agg = aggByName(o && o.lines);
    for (var i = 0; i < agg.length; i++) {
      var l = agg[i], q = l.qty, price = l.price;
      var line = ls.filter(function (x) { return x.name === l.name; })[0];
      if (!line) return { ok: false, msg: 'صنف مش في الأمر: ' + l.name };
      var applied = p.receipts.filter(function (r) { return r.poId === po.id && !r.cancelled && r.stockState !== 'pending'; })
        .reduce(function (a, r) {
          return a + r.lines.filter(function (x) { return x.name === l.name; })
            .reduce(function (b, x) { return b + num(x.qty); }, 0);
        }, 0);
      var appliedToInvoice = Math.max(0, applied - invoicedQty(p, po.id, l.name));
      if (q > appliedToInvoice + 1e-9)
        return { ok: false, msg: 'مجموع فاتورة «' + l.name + '» ' + fmt(q) + ' والمستلم المطبق غير المفوتر ' +
          fmt(appliedToInvoice) + (appliedToInvoice < line.toInvoice
            ? ' (في استلام pending لسه مش مؤكد دخوله المخزون — راجعه الأول)'
            : '') + ' — مينفعش نعتمد أكتر من المستلم، والفاتورة ماتسجلتش' };
      if (q < line.toInvoice - 1e-9) qtyVar.push({ name: l.name, received: line.toInvoice, invoiced: q, diff: line.toInvoice - q });
      if (Math.abs(price - line.landed) > 0.009) priceVar.push({ name: l.name, invoice: price, rec: line.landed, diff: price - line.landed });
      invLines.push({ name: l.name, qty: q, price: price });
    }
    if (!invLines.length) return { ok: false, msg: 'اكتب كمية في سطر واحد على الأقل' };
    if ((qtyVar.length || priceVar.length) && !(o && o.confirm)) {
      return { ok: false, needConfirm: true, qtyVar: qtyVar, priceVar: priceVar, msg: 'في فرق بين الفاتورة والاستلام — لازم تعتمده صريح' };
    }
    var amount = invLines.reduce(function (a, l) { return a + l.qty * l.price; }, 0);
    var s = sup(p, po.supplierId);
    var _st = window.QPeriod ? window.QPeriod.nowStamp() : { iso: new Date().toISOString(), suspect: false };
    if (_st.suspect && window.QSec) window.QSec.audit('ساعة الجهاز رجعت لورا وقت تسجيل فاتورة ' + no, { module: 'purchasing' });
    var inv = { id: uid('IN'), no: no, enteredAt: _st.iso, clockSuspect: _st.suspect, supplierId: po.supplierId, poId: po.id, receiptId: null,
      lines: invLines, amount: amount, issued: issued, due: addDays(issued, s ? s.creditDays : 30),
      note: 'فاتورة أمر ' + po.no, cancelled: null, opKey: opKey,
      match: { qtyVar: qtyVar.length, priceVar: priceVar.length, confirmed: !!(qtyVar.length || priceVar.length), detail: { qtyVar: qtyVar, priceVar: priceVar } } };
    p.invoices.push(inv); po.invoiceId = inv.id;
    var sum = poSummary(p, po);
    po.status = sum.toInvoice > 0 ? 'مستلم' : 'مفوتر';
    if (sum.remaining > 0) po.status = 'مستلم جزئي';
    if (!save(p)) return { ok: false, msg: 'حفظ الفاتورة فشل — الدين ما اتسجلش، حاول تاني' };
    return { ok: true, invoice: inv, amount: amount, due: inv.due };
  }

  /* دفعة لمورد: بتتوزع على فواتيره المفتوحة والباقي مقدمة منفصلة عن الدين.
     موجة 3: opKey ضد ازدواج إعادة المحاولة، توزيعات نفس الفاتورة تتجمع قبل
     فحص مفتوحها (60+60 على مفتوح 100 كانت بتتقص صامتًا وتخفي مقدمة)، والتوزيع
     فوق المفتوح أو على فاتورة غير موجودة/مورد تاني مرفوض بالأرقام لا يُقصّ ولا
     يُتخطى. الفلوس من باب واحد QCRM.supplierPay (قيد دفتر مورد + حركة
     خزنة «دفع مورد» مرة واحدة بوسم المحاولة) قبل حفظ دفعة الوحدة، ففشل
     الخزنة = لا دفعة ولا توزيع، ونفس الدفعة ما بتتخصمش مرتين من الخزنة
     مهما كانت الشاشة. */
  function paySupplier(sid, amount, method, allocs, opKeyIn) {
    if (window.QSec) { var _g2 = window.QSec.guard('purchase', 'تسجيل دفعة لمورد'); if (!_g2.ok) return _g2; }
    if (window.QPeriod) { var _gp2 = window.QPeriod.guardDate(today(), 'دفعة'); if (!_gp2.ok) return _gp2; }
    var p = load(), amt = num(amount), opKey = opKeyOf(opKeyIn);
    var prevPay = p.payments.filter(function (x) { return x.opKey && x.opKey === opKey; })[0];
    if (prevPay) {
      if (prevPay.supplierId !== sid)
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في دفعة لمورد تاني — ابدأ محاولة جديدة' };
      var prevAlloc = (prevPay.allocations || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
      return { ok: true, duplicate: true, payment: prevPay, allocated: prevAlloc,
        dueSettled: prevPay.dueSettled != null ? num(prevPay.dueSettled) : prevAlloc,
        advance: advanceOfDoc(prevPay), msg: 'الدفعة دي مسجلة قبل كده' };
    }
    if (!sup(p, sid)) {
      var cs2 = null;
      try { cs2 = window.QCRM && window.QCRM.supplier ? window.QCRM.supplier(sid) : null; } catch (ePS) {}
      if (!cs2) return { ok: false, msg: 'المورد مش موجود' };
      ensureSupplier({ id: sid, name: cs2.name, lead: cs2.leadDays });
      p = load();
    }
    if (!(amt > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var allocations = [];
    if (allocs == null) {
      var left = amt;
      p.invoices.filter(function (x) { return x.supplierId === sid && invoiceOpen(p, x) > 0; })
        .sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); })
        .forEach(function (x) { if (left <= 0) return; var use = Math.min(invoiceOpen(p, x), left); allocations.push({ invoiceId: x.id, amount: use }); left -= use; });
    } else {
      var aggAlloc = [];
      for (var i = 0; i < allocs.length; i++) {
        var a = allocs[i];
        if (!a || !(num(a.amount) > 0)) continue;
        var ex = null;
        aggAlloc.forEach(function (x) { if (x.invoiceId === a.invoiceId) ex = x; });
        if (ex) ex.amount += num(a.amount);
        else aggAlloc.push({ invoiceId: a.invoiceId, amount: num(a.amount) });
      }
      var used = 0;
      for (var j = 0; j < aggAlloc.length; j++) {
        var inv = invOf(p, aggAlloc[j].invoiceId);
        if (!inv) return { ok: false, msg: 'التوزيع على فاتورة مش موجودة — الدفعة ماتسجلتش' };
        if (inv.supplierId !== sid)
          return { ok: false, msg: 'الفاتورة ' + (inv.no || '') + ' بتاعة مورد تاني — ماينفعش توزع عليها دفعة المورد ده، والدفعة ماتسجلتش' };
        var open = invoiceOpen(p, inv);
        if (aggAlloc[j].amount > open + 1e-9)
          return { ok: false, msg: 'مجموع التوزيع على فاتورة ' + (inv.no || '') + ' ' + money(aggAlloc[j].amount) +
            ' أكبر من مفتوحها ' + money(open) + ' — قلّل التوزيع والباقي هيتسجل مقدمة، والدفعة ماتسجلتش' };
        allocations.push({ invoiceId: inv.id, amount: aggAlloc[j].amount });
        used += aggAlloc[j].amount;
      }
      if (used > amt + 1e-9) return { ok: false, msg: 'التوزيع ' + money(used) + ' أكبر من قيمة الدفعة ' + money(amt) + ' — الدفعة ماتسجلتش' };
    }
    var allocated0 = allocations.reduce(function (a, x) { return a + x.amount; }, 0);
    var split = splitOf(amt, allocated0, unifiedDueOf(sid));
    var _st2 = window.QPeriod ? window.QPeriod.nowStamp() : { iso: new Date().toISOString(), suspect: false };
    var pay = { id: uid('PY'), supplierId: sid, amount: amt, ts: _st2.iso, enteredAt: _st2.iso, clockSuspect: _st2.suspect, method: method || 'كاش', allocations: allocations, cancelled: null, opKey: opKey };
    if (window.QCRM && window.QCRM.supplierPay) {
      var _sup = sup(p, sid);
      var _invNos = allocations.map(function (a) { var iv = invOf(p, a.invoiceId); return iv ? iv.no : ''; }).filter(Boolean).join('، ');
      var posted = window.QCRM.supplierPay({ partyId: sid, name: _sup ? _sup.name : '', amount: amt,
        method: pay.method, note: 'دفعة مشتريات' + (_invNos ? ' — فاتورة ' + _invNos
          : split.dueSettled > 0.004 ? ' — سداد مستحق ' + money(split.dueSettled) +
            (split.advance > 0.004 ? ' + مقدمة ' + money(split.advance) : '')
          : ' — دفعة مقدمة'),
        idemKey: 'purch-' + opKey });
      if (!posted || !posted.ok) return { ok: false, msg: (posted && posted.msg) || 'الخزنة رفضت الحركة — الدفعة ماتسجلتش' };
      pay.crmId = (posted.move && posted.move.id) || '';
      pay.treasury = posted.treasury || '';
      pay.cashTag = (posted.move && posted.move.cashTag) || '';
    }
    pay.dueSettled = split.dueSettled;
    pay.advanceSplit = split.advance;
    p.payments.push(pay);
    if (!save(p)) return { ok: false, msg: 'حفظ الدفعة فشل — ماتسجلتش، حاول تاني' };
    return { ok: true, payment: pay, allocated: allocated0,
      dueSettled: split.dueSettled, advance: split.advance };
  }

  /* مرتجع بإشعار دائن مربوط بالفاتورة: بيخرج من المخزون وينقص مفتوح الفاتورة
     مرة واحدة. موجة 3: تجميع سطور نفس الصنف قبل فحص المتاح (فاتورة − مرتجع
     سابق)، opKey ضد الازدواج، الإشعار يتحفظ قبل المخزون مع تعويض، والمخزون
     الفعلي غير الكافي مرفوض بالأرقام لا قصّ لصفر. حدّ موثق: إشعار فوق مفتوح
     الفاتورة (مرتجع بعد سداد) بيصفّر المفتوح والفائض لا يتحول لدفعة مقدمة في
     نموذج الوحدة دي — تحويله توحيد لاحق، لا اختراع قيد هنا. */
  function returnGoods(invoiceId, linesIn, reason, opKeyIn) {
    if (window.QSec) { var _g3 = window.QSec.guard('purchase', 'تسجيل مرتجع'); if (!_g3.ok) return _g3; }
    if (window.QPeriod) { var _gp4 = window.QPeriod.guardDate(today(), 'مرتجع'); if (!_gp4.ok) return _gp4; }
    var p = load(), opKey = opKeyOf(opKeyIn);
    var prevCn = p.creditNotes.filter(function (x) { return x.opKey && x.opKey === opKey; })[0];
    if (prevCn) {
      if (prevCn.invoiceId !== invoiceId)
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في مرتجع على فاتورة تانية — ابدأ محاولة جديدة' };
      return { ok: true, duplicate: true, creditNote: prevCn, amount: prevCn.amount,
        pending: prevCn.stockState === 'pending',
        msg: 'المرتجع ده مسجل قبل كده — ' + prevCn.no +
          (prevCn.stockState === 'pending' ? ' (لسه pending: راجعه يدويًا)' : '') };
    }
    var inv = invOf(p, invoiceId);
    if (!inv || inv.cancelled) return { ok: false, msg: 'الفاتورة مش موجودة أو ملغاة — المرتجع لازم يتربط بفاتورة سارية' };
    var out = [], agg = aggByName(linesIn);
    for (var i = 0; i < agg.length; i++) {
      var invLines = inv.lines.filter(function (x) { return x.name === agg[i].name; });
      if (!invLines.length) return { ok: false, msg: 'الصنف مش في الفاتورة: ' + agg[i].name };
      var invoiced = invLines.reduce(function (a, x) { return a + num(x.qty); }, 0);
      var already = returnedQty(p, inv.id, agg[i].name);
      var avail = invoiced - already;
      if (agg[i].qty > avail + 1e-9)
        return { ok: false, msg: 'مجموع المرتجع في «' + agg[i].name + '» ' + fmt(agg[i].qty) +
          ' أكبر من المتاح في الفاتورة ' + fmt(avail) + ' (في الفاتورة ' + fmt(invoiced) +
          ' ومرتجع قبل كده ' + fmt(already) + ') — المرتجع ماتسجلش ومفيش حاجة اتغيرت' };
      out.push({ name: agg[i].name, qty: agg[i].qty, price: num(invLines[0].price) });
    }
    if (!out.length) return { ok: false, msg: 'اكتب كمية مرتجعة في سطر واحد على الأقل' };
    var pl = planStock(out.map(function (l) { return { name: l.name, qty: l.qty, cost: l.price }; }), 'out');
    if (!pl.ok) return pl;
    var amount = out.reduce(function (a, l) { return a + l.qty * l.price; }, 0);
    var cn = { id: uid('CN'), no: 'CN-' + (1001 + p.creditNotes.length), supplierId: inv.supplierId, invoiceId: inv.id,
      amount: amount, date: today(), lines: out, reason: String(reason || '').trim() || 'مرتجع للمورد',
      cancelled: null, opKey: opKey, stockState: 'pending' };
    p.creditNotes.push(cn);
    var saved = saveDocThenStock(p, pl, function (p2) {
      p2.creditNotes = p2.creditNotes.filter(function (x) { return x.id !== cn.id; });
    }, cn.no, 'المرتجع', cn.no);
    if (!saved.ok) { saved.creditNote = cn; return saved; }
    cn.stockState = 'applied';
    var appliedSaved = save(p);
    return { ok: true, creditNote: cn, amount: amount, pending: !appliedSaved,
      msg: appliedSaved ? '' : 'المرتجع ' + cn.no + ' اتسجل والمخزون نقص، بس علامة الاكتمال ماحفظتش (pending)' };
  }

  /* إلغاء بقيد عكسي ظاهر: المستند بيفضل وبينزل عليه cancelled. موجة 3: علم
     الإلغاء يتحفظ قبل أي حركة مخزون (فشله = المخزون لم يُلمس وإعادة نظيفة)،
     وفشل المخزون بعده تعويض بفك العلم، وفشل التعويض رسالة تسمي المستند.
     إلغاء استلام عليه فاتورة سارية مرفوض (الغي الفاتورة الأول) عشان الدين
     ما يفضلش على بضاعة خرجت من المخزون بالإلغاء. الإلغاء المكرر مرفوض بلا
     أثر ثانٍ — دي idempotency الإلغاء. */
  function cancelDoc(type, id, reason) {
    if (window.QSec) { var _g4 = window.QSec.guard('cancel', 'إلغاء مستند'); if (!_g4.ok) return _g4; }
    var p = load(), at = today(), why = String(reason || '').trim() || 'بدون سبب مكتوب';
    var doc = null, pl = null, undoExtra = null;
    if (type === 'invoice') {
      doc = invOf(p, id); if (!doc || doc.cancelled) return { ok: false, msg: 'الفاتورة مش موجودة أو ملغاة بالفعل' };
      if (paidOn(p, doc.id) > 0) return { ok: false, msg: 'الفاتورة عليها دفعات — الغي الدفعات الأول أو اعمل مرتجع' };
      if (creditedOn(p, doc.id) > 0) return { ok: false, msg: 'الفاتورة عليها إشعار دائن — الغيه الأول' };
      var po = poOf(p, doc.poId), prevInvoiceId = po ? po.invoiceId : null, prevStatus = po ? po.status : null;
      undoExtra = function (p2) {
        var po2 = poOf(p2, doc.poId);
        if (po2) { po2.invoiceId = prevInvoiceId; po2.status = prevStatus; }
      };
      doc.cancelled = { at: at, reason: why };
      if (po) { po.invoiceId = null; var s = poSummary(p, po); po.status = s.remaining > 0 ? 'مستلم جزئي' : 'مستلم'; }
    } else if (type === 'payment') {
      doc = p.payments.filter(function (x) { return x.id === id; })[0];
      if (!doc || doc.cancelled) return { ok: false, msg: 'الدفعة مش موجودة أو ملغاة بالفعل' };
      doc.cancelled = { at: at, reason: why };
    } else if (type === 'credit') {
      doc = p.creditNotes.filter(function (x) { return x.id === id; })[0];
      if (!doc || doc.cancelled) return { ok: false, msg: 'الإشعار مش موجود أو ملغي بالفعل' };
      if (doc.stockState === 'pending')
        return { ok: false, msg: 'الإشعار ' + (doc.no || '') + ' لسه pending ومش مؤكد خروج مخزونه — راجعه يدويًا قبل الإلغاء عشان المخزون ما يرجعش مرتين' };
      pl = planStock(doc.lines.map(function (l) { return { name: l.name, qty: num(l.qty), cost: num(l.price) }; }), 'in');
      if (!pl.ok) return pl;
      doc.cancelled = { at: at, reason: why };
    } else if (type === 'po') {
      doc = poOf(p, id); if (!doc || doc.cancelled) return { ok: false, msg: 'الأمر مش موجود أو ملغي بالفعل' };
      var sum = poSummary(p, doc);
      if (sum.received > 0) return { ok: false, msg: 'الأمر عليه استلام — اعمل مرتجع أو الغي الفاتورة الأول' };
      doc.cancelled = { at: at, reason: why }; doc.status = 'ملغي';
      undoExtra = function (p2) { var po3 = poOf(p2, id); if (po3) po3.status = 'أمر شراء'; };
    } else if (type === 'receipt') {
      doc = p.receipts.filter(function (x) { return x.id === id; })[0];
      if (!doc || doc.cancelled) return { ok: false, msg: 'الاستلام مش موجود أو ملغي بالفعل' };
      if (doc.stockState === 'pending')
        return { ok: false, msg: 'الاستلام ' + (doc.no || '') + ' لسه pending ومش مؤكد دخول مخزونه — راجعه يدويًا قبل الإلغاء عشان المخزون ما ينقصش من غير دخول' };
      if (p.invoices.some(function (x) { return x.poId === doc.poId && !x.cancelled; }))
        return { ok: false, msg: 'الاستلام ' + (doc.no || '') + ' عليه فاتورة سارية — الغي الفاتورة الأول، الإلغاء ماتسجلش' };
      pl = planStock(doc.lines.map(function (l) { return { name: l.name, qty: num(l.qty), cost: num(l.landed) }; }), 'out');
      if (!pl.ok) return pl;
      doc.cancelled = { at: at, reason: why };
    } else return { ok: false, msg: 'نوع مستند مش معروف' };
    var label = (doc.no || doc.id);
    if (!pl) {
      if (!save(p)) return { ok: false, msg: 'حفظ إلغاء ' + label + ' فشل — مفيش حاجة اتغيرت، حاول تاني' };
      return { ok: true };
    }
    var saved = saveDocThenStock(p, pl, function (p2) {
      var lists = { credit: p2.creditNotes, receipt: p2.receipts };
      var d2 = (lists[type] || []).filter(function (x) { return x.id === id; })[0];
      if (d2) d2.cancelled = null;
      if (undoExtra) undoExtra(p2);
    }, label, 'إلغاء ' + label);
    return saved.ok ? { ok: true } : saved;
  }


  /* ================= مستندات مخزون معلّقة: قائمة + استكمال واعٍ =================
     مستند stockState:'pending' (استلام/إشعار دائن) يعني مستنده اتحفظ وأثره
     في الدفتر حدث فعلًا (الاستلام التزام محسوب والأمر مستلم بيه، والإشعار
     نقص الدين) وخطوة المخزون مش مؤكدة: يا ما اتحركتش، يا اتحركت وحفظ
     علامة applied وقع. التمييز بعلامة موسومة برقم المستند
     (__stockDocTags على مستند QD نفسه) بتتكتب في نفس QD.save اللي بيحرك
     الكميات فهي ذرية مع المخزون. الاستكمال خطوة مخزون بس: ما يعيدش خصم
     دين ولا ينشئ دين استلام (الدين عند الفاتورة في نموذج الوحدة دي) ولا
     يلمس خزنة. مستند قديم بلا stockState أو applied ما يظهرش، ومفيش
     استكمال تلقائي عند الفتح/العرض أبدًا — زر وتأكيد بس. حدّ قديم:
     pending اتعمل قبل العلامة ومخزونه اتحرك بلا علامة لا يمكن تمييزه
     آليًا، فالتأكيد بيطلب مراجعة إن الحركة ما اتعملتش يدويًا. */
  var STOCK_TAG_PREFIX = 'purchasing:';
  function stockTags(D) { return (D && Array.isArray(D.__stockDocTags)) ? D.__stockDocTags : []; }
  function tagStockDoc(D, no) {
    if (!D || typeof D !== 'object') return;
    var tag = STOCK_TAG_PREFIX + no, cur = stockTags(D), pend = {};
    try {
      var p = load();
      p.receipts.concat(p.creditNotes).forEach(function (d) {
        if (d && d.stockState === 'pending') pend[STOCK_TAG_PREFIX + d.no] = 1;
      });
    } catch (e) {}
    var kept = cur.filter(function (t, i) {
      return t === tag || String(t).indexOf(STOCK_TAG_PREFIX) !== 0 || pend[t] || i >= cur.length - 100;
    });
    if (kept.indexOf(tag) < 0) kept.push(tag);
    D.__stockDocTags = kept;
  }
  function qdDoc() {
    try { var D = window.QD.load(); return (D && typeof D === 'object') ? D : null; }
    catch (e) { return null; }
  }
  function findStockDoc(p, no) {
    var rc = p.receipts.filter(function (x) { return x.no === no || x.id === no; })[0];
    if (rc) return { doc: rc, kind: 'استلام', dir: 'in' };
    var cn = p.creditNotes.filter(function (x) { return x.no === no || x.id === no; })[0];
    if (cn) return { doc: cn, kind: 'إشعار دائن', dir: 'out' };
    return null;
  }
  function aggDocLines(d) {
    var agg = [];
    (d.lines || []).forEach(function (l) {
      if (!l || !(num(l.qty) > 0)) return;
      var ex = null;
      agg.forEach(function (a) { if (a.name === l.name) ex = a; });
      var c = num(l.landed != null ? l.landed : (l.price != null ? l.price : l.cost));
      if (ex) { ex.cost = (ex.qty * ex.cost + num(l.qty) * c) / (ex.qty + num(l.qty)); ex.qty += num(l.qty); }
      else agg.push({ name: l.name, qty: num(l.qty), cost: c });
    });
    return agg;
  }
  function pendingSummary(p, f, tags) {
    var d = f.doc, lines = aggDocLines(d), s = sup(p, d.supplierId);
    var amount = f.dir === 'in'
      ? (d.lines || []).reduce(function (a, l) { return a + num(l.qty) * num(l.cost); }, 0) + num(d.extraTotal)
      : num(d.amount);
    var tagged = tags.indexOf(STOCK_TAG_PREFIX + d.no) >= 0;
    var moveTxt = lines.map(function (l) {
      return (f.dir === 'in' ? 'زيادة' : 'نقص') + ' مخزون «' + l.name + '» ' + fmt(l.qty);
    }).join('، ');
    var effect = f.dir === 'in'
      ? 'الاستلام وحده ما أنشأش دين — الدين بيتنشأ عند فاتورة المورد، والأمر محسوب مستلم بالمستند ده بقيمة ' + money(amount)
      : 'الدين نقص فعلًا بالإشعار ده بـ ' + money(amount) + ' (مفتوح الفاتورة نقص بيه)';
    var missing = tagged
      ? 'المخزون اتحرك فعلًا وعلامته محفوظة برقم المستند — الناقص علامة الاكتمال بس'
      : 'خطوة المخزون الناقصة: ' + moveTxt;
    return { no: d.no, id: d.id, kind: f.kind, supplierId: d.supplierId,
      supplierName: s ? s.name : '—', date: d.date || '',
      lines: lines.map(function (l) { return { name: l.name, qty: l.qty }; }),
      amount: Math.round(amount * 100) / 100, effect: effect, missingStep: missing,
      stockTagged: tagged, cancelled: !!d.cancelled,
      summary: f.kind + ' ' + d.no + ' — ' + lines.map(function (l) {
          return l.name + ' × ' + fmt(l.qty); }).join('، ') + ' — ' + effect + ' — ' + missing,
      confirmText: tagged
        ? 'المخزون اتحرك فعلًا بعلامة ' + d.no + ' — الاستكمال هيعلّم المستند مكتمل بس، صفر حركة مخزون وصفر تغيير في الدين.'
        : 'الاستكمال هيعمل خطوة المخزون الناقصة مرة واحدة: ' + moveTxt + '. ' + effect +
          '، فالاستكمال مش هيعيد خصم دين ولا ينشئ دين. اتأكد إن حركة المخزون دي ما اتعملتش يدويًا قبل كده.' };
  }
  function pendingStockDocs() {
    var p = load(), tags = stockTags(qdDoc()), out = [];
    p.receipts.forEach(function (d) {
      if (d.stockState === 'pending') out.push(pendingSummary(p, { doc: d, kind: 'استلام', dir: 'in' }, tags));
    });
    p.creditNotes.forEach(function (d) {
      if (d.stockState === 'pending') out.push(pendingSummary(p, { doc: d, kind: 'إشعار دائن', dir: 'out' }, tags));
    });
    out.sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date)) || String(a.no).localeCompare(String(b.no));
    });
    return out;
  }
  function resumePendingStockDoc(noIn) {
    if (window.QSec) { var _g = window.QSec.guard('purchase', 'استكمال مستند مخزون معلّق'); if (!_g.ok) return _g; }
    var no = String(noIn || '').trim();
    if (!no) return { ok: false, msg: 'اكتب رقم المستند المعلّق — ما اتعملش أي أثر' };
    var f = findStockDoc(load(), no);
    if (!f) return { ok: false, msg: 'مفيش مستند استلام/إشعار دائن برقم ' + no + ' — ما اتعملش أي أثر' };
    var d = f.doc;
    if (d.stockState !== 'pending')
      return { ok: true, duplicate: true, no: d.no, kind: f.kind,
        msg: 'المستند ' + d.no + ' مش معلّق (' +
          (d.stockState === 'applied' ? 'مكتمل' : 'قديم بلا علامة — يتعامل كمطبق') +
          ') — ما اتعملش أي أثر جديد' };
    if (d.cancelled)
      return { ok: false, pending: true, no: d.no,
        msg: 'المستند ' + d.no + ' ملغي ومعلّق في نفس الوقت — الاستكمال مرفوض ويفضل معلّق لمراجعة يدوية' };
    var tagged = stockTags(qdDoc()).indexOf(STOCK_TAG_PREFIX + d.no) >= 0;
    if (!tagged) {
      var lines = aggDocLines(d);
      if (!lines.length)
        return { ok: false, pending: true, no: d.no,
          msg: 'المستند ' + d.no + ' مفيهوش سطور كميات — الاستكمال مرفوض ويفضل معلّق لمراجعة يدوية' };
      /* الصنف لازم يكون لسه موجودًا في المخزون: الاستلام الأصلي كان بينشئ
         المفقود، لكن الاستكمال ما يخترعش صنف اتمسح — خطأ صريح ويبقى معلّق.
         planStock بعدها بيرفض خروج فوق المخزون الفعلي بالأرقام بلا قصّ. */
      var D = qdDoc();
      if (!D)
        return { ok: false, pending: true, no: d.no,
          msg: 'بيانات المخزون مش مقروءة — المستند ' + d.no + ' لسه معلّق ومفيش حاجة اتغيرت' };
      var items = Array.isArray(D.items) ? D.items : [];
      for (var i = 0; i < lines.length; i++) {
        if (!items.some(function (x) { return x && x.name === lines[i].name; }))
          return { ok: false, pending: true, no: d.no,
            msg: 'الصنف «' + lines[i].name + '» مش موجود في المخزون دلوقتي — المستند ' + d.no +
              ' لسه معلّق ومفيش حاجة اتغيرت؛ رجّع الصنف بنفس الاسم وحاول الاستكمال تاني' };
      }
      var pl = planStock(lines, f.dir);
      if (!pl.ok)
        return { ok: false, pending: true, no: d.no,
          msg: pl.msg + ' — المستند ' + d.no + ' لسه معلّق ومفيش حاجة اتغيرت؛ صلّح المخزون وحاول الاستكمال تاني' };
      tagStockDoc(pl.D, d.no);
      if (!applyPlan(pl))
        return { ok: false, pending: true, no: d.no,
          msg: 'حفظ المخزون فشل — المستند ' + d.no + ' لسه معلّق والمخزون ما اتحركش، إعادة الاستكمال آمنة' };
    }
    var p2 = load(), f2 = findStockDoc(p2, d.no);
    if (!f2 || f2.doc.stockState !== 'pending')
      return { ok: true, duplicate: true, no: d.no, kind: f.kind,
        msg: 'المستند ' + d.no + ' اكتمل قبل ما نعلّمه — ما اتعملش أثر ثانٍ' };
    f2.doc.stockState = 'applied';
    f2.doc.stockResumedAt = new Date().toISOString();
    var saved = save(p2);
    var chk = saved ? findStockDoc(load(), d.no) : null;
    if (!saved || !chk || chk.doc.stockState !== 'applied')
      return { ok: false, pending: true, stockApplied: true, no: d.no,
        msg: 'المخزون اتحرك مرة واحدة بعلامة ' + d.no + '، بس علامة الاكتمال ماحفظتش — المستند لسه معلّق شكليًا وإعادة الاستكمال هتعلّم بس ومش هتحرك المخزون تاني' };
    if (window.QSec && window.QSec.audit)
      window.QSec.audit('استكمال مستند معلّق ' + d.no + ' (' + f.kind + ')', { module: 'purchasing' });
    return { ok: true, resumed: true, alreadyTagged: tagged, no: d.no, kind: f.kind,
      msg: tagged
        ? 'المستند ' + d.no + ' كان مخزونه متحرك فعلًا — اتعلّم مكتمل من غير حركة مخزون تانية ومن غير إعادة أثر الدين'
        : 'اكتملت خطوة مخزون ' + f.kind + ' ' + d.no + ' مرة واحدة — الدين ما اتغيرش في الاستكمال' };
  }

  /* ================= الواجهة ================= */
  function head(t, d, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + d + '</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function statusTag(po) {
    if (po.cancelled) return '<span class="tag bad">ملغي</span>';
    var t = { 'أمر شراء': 'warn', 'مستلم جزئي': 'warn', 'مستلم': 'ok', 'مفوتر': 'ok' }[po.status] || '';
    return '<span class="tag ' + t + '">' + esc(po.status) + '</span>';
  }


  function pendingPanelHTML() {
    var list = [];
    try { list = pendingStockDocs(); } catch (e) { list = []; }
    if (!list.length) return '';
    var rows = list.map(function (s) {
      return '<div style="display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--border)">' +
        '<span class="tag bad">معلّق</span>' +
        '<div style="flex:1 1 auto;min-width:0;font-size:12.5px;color:var(--text-2);line-height:1.8">' +
        '<b style="color:var(--text)">' + esc(s.kind) + ' ' + esc(s.no) + '</b> — ' + esc(s.summary) + '</div>' +
        (s.cancelled
          ? '<span class="tag bad">ملغي — مراجعة يدوية</span>'
          : '<button class="btn sm primary" data-resume-pending="' + esc(s.no) + '">استكمال المخزون</button>') +
        '</div>';
    }).join('');
    return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>مستندات مخزون معلّقة</h2>' +
      '<div class="spacer"></div><span class="tag bad">' + fmt(list.length) + ' معلّق</span></div>' +
      '<div style="padding:4px 18px 12px"><div style="font-size:12px;color:var(--text-3);line-height:1.8">العرض وحده ما بيستكملش حاجة ومفيش استكمال تلقائي عند الفتح — كل مستند بزر وتأكيد بيشرح حركة المخزون اللي هتحصل.</div>' +
      rows + '</div></div>';
  }

  function statementHTML(p, sid) {
    var s = sup(p, sid), L = ledger(p, sid);
    var rows = L.rows.map(function (r) {
      return '<tr' + (r.rev ? ' style="background:rgba(229,168,59,.06)"' : '') + '>' +
        '<td>' + esc(arD(r.date)) + '</td><td>' + esc(r.doc) + '</td>' +
        '<td style="color:var(--text-2)">' + esc(r.desc) + '</td>' +
        '<td class="num">' + (num(r.debit) ? money(r.debit) : '—') + '</td>' +
        '<td class="num">' + (num(r.credit) ? money(r.credit) : '—') + '</td>' +
        '<td class="num" style="font-weight:700">' + money(r.balance) + '</td>' +
        '<td class="no-print" style="width:1%;white-space:nowrap">' + (!r.dead && !r.rev && r.kind && r.kind !== 'open' ? '<button class="btn sm ghost" data-cancel="' + r.kind + ':' + esc(r.id) + '">إلغاء</button>' : '') + '</td></tr>';
    }).join('');
    var adv = advanceOf(p, sid);
    return '<div class="panel" id="purchStmt" style="margin-top:14px">' +
      '<div class="panel-head"><h2>كشف حساب · ' + esc(s ? s.name : '') + '</h2><div class="spacer"></div>' +
      '<span class="chip no-print">' + fmt(L.rows.length) + ' حركة</span>' +
      '<button class="btn sm no-print" id="stmtCopy"' + gateAttr('نسخ كشف الحساب') + '>نسخ كنص</button>' +
      '<button class="btn sm no-print" id="stmtPrint"' + gateAttr('طباعة كشف الحساب') + '>طباعة</button>' +
      '<button class="btn sm no-print" id="stmtBack">رجوع</button></div>' +
      '<div style="padding:16px 18px">' +
      '<div class="print-only" style="margin-bottom:10px"><b>كشف حساب مورد — ' + esc(s ? s.name : '') + '</b><div style="font-size:11px;color:#444">تاريخ الطباعة: ' + esc(arD(today())) + '</div></div>' +
      '<div style="display:flex;gap:22px;flex-wrap:wrap;margin-bottom:12px;font-size:12.5px;color:var(--text-2)">' +
      '<div>مدة الائتمان: <b style="color:var(--text)">' + fmt(s ? s.creditDays : 0) + ' يوم</b></div>' +
      '<div>رصيد أول المدة: <b style="color:var(--text)">' + money(L.opening) + '</b></div>' +
      '<div>المستحق الحالي: <b style="color:var(--text)">' + money(debtOf(p, sid)) + '</b></div>' +
      '<div>دفعة مقدمة عند المورد: <b style="color:var(--success-text)">' + money(adv) + '</b></div>' +
      '<div>الصافي: <b style="color:var(--text)">' + money(L.closing) + '</b></div></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:14%">التاريخ</th><th style="width:15%">المستند</th><th style="width:29%">البيان</th><th style="width:11%">مدين</th><th style="width:11%">دائن</th><th style="width:12%">الرصيد</th><th style="width:8%"></th></tr></thead>' +
      '<tbody>' + (rows || '<tr><td colspan="7" style="padding:14px;color:var(--text-2)">مفيش حركة على المورد ده.</td></tr>') + '</tbody></table></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:26px;margin-top:12px;font-size:13px">' +
      '<div style="font-size:11.5px;color:var(--text-3)" class="no-print">الإرسال على واتساب محتاج سيرفر (قريب) — انسخ النص وابعته من موبايلك.</div>' +
      '<div style="display:flex;gap:26px"><div>رصيد أول: <b>' + money(L.opening) + '</b></div><div>رصيد آخر: <b>' + money(L.closing) + '</b></div></div></div>' +
      '</div></div>';
  }

  function view() {
    var p = load();
    if (st.supplier && sup(p, st.supplier)) {
      return head('كشف حساب', 'رصيد أول + كل حركة + رصيد آخر، من نفس مستندات الدفتر.',
        '<button class="btn" data-go="purchasing" id="stmtBack2">رجوع للدفتر</button>') + statementHTML(p, st.supplier);
    }
    var ag = aging(p), tot = totalPayable(p), adv = totalAdvances(p), soon = dueSoon(p, 7);

    /* تنبيهات المطابقة الثلاثية */
    var alerts = [];
    p.pos.filter(function (x) { return !x.cancelled; }).forEach(function (po) {
      var tw = threeWay(p, po), s = sup(p, po.supplierId);
      if (tw.qty.length) alerts.push('<div style="display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--border)">' +
        '<span class="tag warn">فرق كمية</span><div style="font-size:12.5px;color:var(--text-2);line-height:1.8">' +
        esc(s ? s.name : '') + ' · ' + esc(po.no) + ': ' + tw.qty.map(function (q) { return esc(q.name) + ' مطلوب ' + fmt(q.ordered) + ' مستلم ' + fmt(q.received) + ' (فرق ' + fmt(q.diff) + ')'; }).join('، ') +
        '<br>الباقي لسه مفتوح على نفس الأمر — استلام تكميلي مش أمر جديد.</div></div>');
      if (tw.price.length) alerts.push('<div style="display:flex;gap:10px;align-items:flex-start;padding:9px 0;border-bottom:1px solid var(--border)">' +
        '<span class="tag bad">فرق سعر</span><div style="font-size:12.5px;color:var(--text-2);line-height:1.8">' +
        esc(s ? s.name : '') + ': ' + tw.price.map(function (q) { return 'فاتورة ' + esc(q.invoice) + ' سعر ' + money(q.invPrice) + ' والاستلام ' + money(q.recCost); }).join('، ') +
        '</div></div>');
    });

    var poRows = p.pos.slice().reverse().map(function (po) {
      var s = sup(p, po.supplierId), sum = poSummary(p, po);
      var recTxt = sum.ordered ? ('<span class="num">' + fmt(sum.received) + '</span> من <span class="num">' + fmt(sum.ordered) + '</span>' + (sum.remaining ? ' · متبقي <span class="num">' + fmt(sum.remaining) + '</span>' : '')) : '—';
      var acts = '';
      if (!po.cancelled) {
        if (sum.remaining > 0) acts += '<button class="btn sm primary" data-recv="' + esc(po.id) + '">استلام</button> ';
        if (sum.toInvoice > 0) acts += '<button class="btn sm" data-inv="' + esc(po.id) + '">فاتورة</button> ';
        if (!sum.received && !sum.toInvoice) acts += '<button class="btn sm ghost" data-cancel="po:' + esc(po.id) + '">إلغاء</button>';
      }
      var itemsTxt = po.items.map(function (it) { return it.name + ' × ' + fmt(it.qty); }).join('، ');
      return '<tr><td style="white-space:nowrap"><span class="num">' + esc(po.no || '—') + '</span><div style="margin-top:4px">' + statusTag(po) + '</div></td>' +
        '<td>' + esc(s ? s.name : '—') + '<div style="color:var(--text-3);font-size:11.5px;margin-top:3px">' + esc(itemsTxt) + '</div></td>' +
        '<td class="num">' + money(sum.value) + '</td><td style="white-space:nowrap">' + recTxt + '</td>' +
        '<td style="white-space:nowrap;width:1%">' + acts + '</td></tr>';
    }).join('') || '<tr><td colspan="5" style="padding:16px;color:var(--text-2)">مفيش أوامر شراء.</td></tr>';

    var supAll = supList(p);
    var supRows = supAll.map(function (s) {
      var u = unifiedRow(p, s), d = u.due, a = u.advance;
      return '<tr><td><b>' + esc(s.name) + '</b></td><td style="white-space:nowrap"><span class="num">' + fmt(s.creditDays) + '</span> يوم</td>' +
        '<td class="num">' + money(s.displayOpening) + '</td>' +
        '<td class="num" style="color:' + (d > 0 ? 'var(--danger-text)' : 'var(--text-2)') + '">' + money(d) + '</td>' +
        '<td class="num" style="color:' + (a > 0 ? 'var(--success-text)' : 'var(--text-3)') + '">' + money(a) + '</td>' +
        '<td class="num" style="font-weight:700">' + money(d - a) + '</td>' +
        '<td style="white-space:nowrap"><button class="btn sm" ' + (s.hasCrm ? 'data-stmt-crm' : 'data-stmt') + '="' + esc(s.id) + '">كشف حساب</button> ' +
        '<button class="btn sm" data-pay="' + esc(s.id) + '">دفعة</button>' +
        (s.inBook ? ' <button class="btn sm ghost" data-ret="' + esc(s.id) + '">مرتجع</button>' : '') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--text-2)">مفيش موردين.</td></tr>';

    var invRows = p.invoices.slice().sort(function (a, b) { return String(b.issued).localeCompare(String(a.issued)); }).slice(0, 12).map(function (x) {
      var sp2 = sup(p, x.supplierId), open = invoiceOpen(p, x);
      var tag = x.cancelled ? '<span class="tag bad">ملغاة</span>'
        : (open <= 0 ? '<span class="tag ok">مسددة</span>' : '<span class="tag warn">مفتوحة</span>');
      if (!x.cancelled && x.match && (x.match.qtyVar || x.match.priceVar)) tag += ' <span class="tag warn">فرق معتمد</span>';
      return '<tr><td style="white-space:nowrap"><span class="num">' + esc(x.no) + '</span><div style="margin-top:4px">' + tag + '</div></td>' +
        '<td>' + esc(sp2 ? sp2.name : '—') + '</td><td style="white-space:nowrap">' + esc(arD(x.due)) + '</td>' +
        '<td class="num">' + money(x.amount) + '</td><td class="num">' + money(open) + '</td>' +
        '<td style="width:1%;white-space:nowrap">' + (x.cancelled ? '' : '<button class="btn sm ghost" data-cancel="invoice:' + esc(x.id) + '">إلغاء</button>') + '</td></tr>';
    }).join('') || '<tr><td colspan="6" style="padding:16px;color:var(--text-2)">مفيش فواتير.</td></tr>';

    var opts = supAll.map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
    var agRows = Object.keys(ag).map(function (k) {
      var tone = k === '61+' ? 'var(--danger-text)' : (k === 'مستحق' ? 'var(--text-2)' : 'var(--text)');
      return '<tr><td style="color:var(--text-2)">' + esc(k) + '</td><td class="num" style="color:' + tone + '">' + money(ag[k]) + '</td></tr>';
    }).join('');

    return head('دفتر الموردين', 'أمر شراء ← استلام (كامل أو جزئي) ← فاتورة ← دفتر حركة لكل مورد. الأعمار بتتحسب من الاستحقاق، والاستحقاق تاريخ الفاتورة زائد مدة الائتمان.',
      '',
      '<span class="chip">' + fmt(supAll.length) + ' مورد</span><span class="chip">' + fmt(p.pos.length) + ' أمر</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مستحق للموردين', money(tot), 'موحّد مع ملف المورد ومشتريات برو — بلا جمع تاريخي مزدوج', 'red') +
      kpi('دفعات مقدمة عند الموردين', money(adv), 'حق لك — مش دين عليك', 'green') +
      kpi('مستحق خلال 7 أيام', money(soon), 'فواتير استحقاقها قريب', 'gold') +
      kpi('متأخر 61+ يوم', money(ag['61+'] || 0), 'أقدم من شهرين', (ag['61+'] ? 'red' : 'green')) + '</div>' +

      (alerts.length ? '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>مطابقة ثلاثية · أمر ← استلام ← فاتورة</h2>' +
        '<div class="spacer"></div><span class="tag warn">' + fmt(alerts.length) + ' ملاحظة</span></div>' +
        '<div style="padding:4px 18px 12px">' + alerts.join('') + '</div></div>' : '') +

      pendingPanelHTML() +
      '<div style="display:grid;grid-template-columns:1.55fr 1fr;gap:14px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أوامر الشراء</h2><div class="spacer"></div><span class="chip">' + fmt(p.pos.length) + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:16%">الأمر</th><th style="width:34%">المورد</th><th style="width:16%">القيمة</th><th style="width:22%">المستلم</th><th style="width:12%"></th></tr></thead>' +
      '<tbody>' + poRows + '</tbody></table></div>' +
      '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.1fr 1.1fr .5fr .7fr;gap:10px;align-items:end">' +
      '<label><div class="fl">المورد</div><select class="input" id="poSp">' + opts + '</select></label>' +
      '<label><div class="fl">الصنف</div><input class="input" id="poItem" placeholder="لبن 1 لتر"></label>' +
      '<label><div class="fl">الكمية</div><input class="input num" id="poQty" inputmode="numeric" value="10"></label>' +
      '<label><div class="fl">التكلفة</div><input class="input num" id="poCost" inputmode="decimal" placeholder="24"></label>' +
      '<div style="grid-column:1/5;display:flex;gap:10px;align-items:center"><button class="btn primary" id="poAdd">أنشئ أمر شراء</button>' +
      '<div id="poMsg" style="font-size:11.5px;color:var(--text-2)"></div></div></div></div>' +

      '<div><div class="panel"><div class="panel-head"><h2>أعمار الديون</h2><div class="spacer"></div><span class="chip">من الاستحقاق</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:55%">الفترة</th><th style="width:45%">المبلغ</th></tr></thead><tbody>' + agRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مورد جديد</h2></div>' +
      '<div style="padding:14px;display:grid;gap:10px">' +
      '<label><div class="fl">الاسم</div><input class="input" id="nsName" placeholder="اسم المورد"></label>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px">' +
      '<label><div class="fl">مهلة التوريد</div><input class="input num" id="nsLead" inputmode="numeric" value="7"></label>' +
      '<label><div class="fl">مدة الائتمان</div><input class="input num" id="nsCredit" inputmode="numeric" value="30"></label>' +
      '<label><div class="fl">رصيد افتتاحي</div><input class="input num" id="nsOpen" inputmode="decimal" value="0"></label></div>' +
      '<button class="btn primary" id="nsAdd">أضف المورد</button><div id="nsMsg" style="font-size:11.5px;color:var(--text-2)"></div></div></div></div></div>' +

      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>فواتير الموردين</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(p.invoices.filter(function (x) { return !x.cancelled; }).length) + ' سارية</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:15%">الفاتورة</th><th style="width:27%">المورد</th><th style="width:18%">الاستحقاق</th><th style="width:14%">القيمة</th><th style="width:14%">المتبقي</th><th style="width:12%"></th></tr></thead><tbody>' + invRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>دفتر الموردين</h2><div class="spacer"></div><span class="chip">مستحق / دفعة مقدمة / الصافي</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:23%">المورد</th><th style="width:11%">مدة الائتمان</th><th style="width:12%">رصيد افتتاحي</th><th style="width:11%">مستحق</th><th style="width:12%">دفعة مقدمة</th><th style="width:11%">الصافي</th><th style="width:20%"></th></tr></thead>' +
      '<tbody>' + supRows + '</tbody></table></div></div>';
  }

  /* ================= النوافذ ================= */
  var EX_KINDS = ['شحن', 'جمارك', 'تخليص', 'نقل', 'أخرى'];

  function receiptModal(poId) {
    var p = load(), po = poOf(p, poId); if (!po) return;
    var opKey = uid('OP'); /* ثابت عبر إعادة النقر/المحاولة داخل النافذة دي */
    var sum = poSummary(p, po), s = sup(p, po.supplierId);
    var rows = sum.lines.map(function (l, i) {
      return '<tr><td>' + esc(l.name) + '</td><td class="num">' + fmt(l.qty) + '</td><td class="num">' + fmt(l.received) + '</td>' +
        '<td class="num">' + fmt(l.remaining) + '</td><td class="num">' + money(l.cost) + '</td>' +
        '<td style="width:96px"><input class="input num" data-rq="' + i + '" data-name="' + esc(l.name) + '" inputmode="decimal" value="' + (l.remaining ? l.remaining : 0) + '"' + (l.remaining ? '' : ' disabled') + '></td></tr>';
    }).join('');
    var kinds = EX_KINDS.map(function (k) { return '<option>' + k + '</option>'; }).join('');
    window.QUI.modal({
      title: 'استلام · ' + esc(po.no),
      sub: esc(s ? s.name : '') + ' — استلام كامل أو جزئي، والباقي يفضل مفتوح على نفس الأمر.',
      okText: 'سجّل الاستلام',
      body: '<div class="qm-note">التكاليف الإضافية (شحن/جمارك) بتتوزع على تكلفة القطعة بنسبة قيمتها، وبكده تكلفة المخزون تبقى التكلفة الحقيقية — مش مصروف منفصل.</div>' +
        '<table style="margin-top:10px"><thead><tr><th>الصنف</th><th>مطلوب</th><th>مستلم قبل كده</th><th>متبقي</th><th>تكلفة القطعة</th><th>مستلم دلوقتي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<div style="margin-top:14px"><div class="fl" style="margin-bottom:7px">تكاليف إضافية على الاستلام</div><div id="exWrap"></div>' +
        '<button class="btn sm ghost" id="exAdd" style="margin-top:8px">إضافة تكلفة</button></div>' +
        '<div class="qm-total"><span>تكاليف إضافية</span><b id="exSum">' + money(0) + '</b></div>' +
        '<div class="qm-note" id="exPrev" style="margin-top:10px">من غير تكاليف إضافية، تكلفة القطعة زي أمر الشراء.</div>',
      onMount: function (h, api) {
        var wrap = h.querySelector('#exWrap');
        function upd() {
          var ex = 0;
          wrap.querySelectorAll('.exAmt').forEach(function (i) { ex += num(i.value); });
          var prev = [], total = 0;
          h.querySelectorAll('[data-rq]').forEach(function (i) { total += num(i.value) * num(sum.lines[+i.getAttribute('data-rq')].cost); });
          h.querySelectorAll('[data-rq]').forEach(function (i) {
            var l = sum.lines[+i.getAttribute('data-rq')], q = num(i.value);
            if (!(q > 0) || !total) return;
            var share = ex * ((q * num(l.cost)) / total);
            prev.push(esc(l.name) + ' ' + money(num(l.cost) + share / q) + ' للقطعة');
          });
          h.querySelector('#exSum').textContent = money(ex);
          h.querySelector('#exPrev').textContent = ex > 0 && prev.length ? 'التكلفة بعد التوزيع: ' + prev.join(' · ') : 'من غير تكاليف إضافية، تكلفة القطعة زي أمر الشراء.';
        }
        function addRow() {
          var d = document.createElement('div');
          d.className = 'qm-row';
          d.style.gridTemplateColumns = '1fr 130px 44px';
          d.style.marginBottom = '8px';
          d.innerHTML = '<div><span class="qm-lbl">النوع</span><select class="input exKind">' + kinds + '</select></div>' +
            '<div><span class="qm-lbl">المبلغ</span><input class="input num exAmt" inputmode="decimal" placeholder="0"></div>' +
            '<button class="btn sm ghost exDel" style="height:32px">حذف</button>';
          wrap.appendChild(d);
          d.querySelector('.exDel').onclick = function () { d.remove(); upd(); };
          d.querySelector('.exAmt').oninput = upd;
          d.querySelector('.exAmt').focus();
        }
        h.querySelector('#exAdd').onclick = addRow;
        h.querySelectorAll('[data-rq]').forEach(function (i) { i.oninput = upd; });
        upd();
      },
      onOk: function (h, api) {
        var lines = [];
        h.querySelectorAll('[data-rq]').forEach(function (i) { lines.push({ name: i.getAttribute('data-name'), qty: i.value }); });
        var extras = [];
        h.querySelectorAll('#exWrap .qm-row').forEach(function (r) {
          extras.push({ kind: r.querySelector('.exKind').value, amount: r.querySelector('.exAmt').value });
        });
        var res = receive(poId, lines, extras, opKey);
        if (!res.ok) { api.msg(res.msg, true); return false; }
        window.__qarar2.go('purchasing');
      }
    });
  }

  function invoiceModal(poId) {
    var p = load(), po = poOf(p, poId); if (!po) return;
    var opKey = uid('OP');
    var sum = poSummary(p, po), s = sup(p, po.supplierId);
    var rows = sum.lines.map(function (l, i) {
      if (l.toInvoice <= 0) return '';
      return '<tr data-line="' + i + '"><td>' + esc(l.name) + '</td>' +
        '<td class="num">' + fmt(l.toInvoice) + '</td>' +
        '<td class="num" style="color:var(--text-2)">' + (window.QSec ? window.QSec.mask('sensitive', money(l.landed)) : money(l.landed)) + '</td>' +
        '<td style="width:96px"><input class="input num" data-iq="' + i + '" data-name="' + esc(l.name) + '" inputmode="decimal" value="' + l.toInvoice + '"></td>' +
        '<td style="width:104px"><input class="input num" data-ip="' + i + '" inputmode="decimal" value="' + Math.round(l.landed * 100) / 100 + '"></td>' +
        '<td class="num" data-var="' + i + '" style="font-size:12px;color:var(--text-2)">—</td></tr>';
    }).join('');
    window.QUI.modal({
      title: 'فاتورة المورد · ' + esc(po.no),
      sub: esc(s ? s.name : '') + ' — المطابقة الثلاثية: أمر الشراء ← الاستلام ← الفاتورة، والفاتورة مابتتعتمدش على رقم مختلف عن الاستلام من غير ما تعتمده صريح.',
      okText: 'اعتمد الفاتورة',
      body: '<div class="qm-row" style="grid-template-columns:1.2fr 1fr 1.2fr">' +
        '<div><span class="qm-lbl">رقم فاتورة المورد</span><input class="input" id="ivNo" placeholder="1043"></div>' +
        '<div><span class="qm-lbl">تاريخ الفاتورة</span><select class="input" id="ivDate">' + dateOpts() + '</select></div>' +
        '<div><span class="qm-lbl">الاستحقاق (تاريخ الفاتورة + ' + fmt(s ? s.creditDays : 30) + ' يوم)</span><div class="qm-note" id="ivDue" style="padding:7px 10px">' + esc(arD(addDays(today(), s ? s.creditDays : 30))) + '</div></div></div>' +
        '<table style="margin-top:12px"><thead><tr><th>الصنف</th><th>مستلم غير مفوتر</th><th>تكلفة الاستلام</th><th>كمية الفاتورة</th><th>سعر الفاتورة</th><th>الفرق</th></tr></thead><tbody>' + rows + '</tbody></table>' +
        '<div id="ivWarn" style="margin-top:10px"></div>' +
        '<label class="qm-check" id="ivConfWrap" style="display:none;margin-top:10px"><input type="checkbox" id="ivConf"> أعتمد الفرق بين الفاتورة والاستلام — هيتسجل في المطابقة الثلاثية باسمي.</label>' +
        '<div class="qm-total"><span>إجمالي الفاتورة</span><b id="ivTotal">' + money(0) + '</b></div>',
      onMount: function (h) {
        function upd() {
          var total = 0, out = [];
          h.querySelectorAll('[data-iq]').forEach(function (qi) {
            var i = +qi.getAttribute('data-iq'), l = sum.lines[i];
            var q = num(qi.value), price = num(h.querySelector('[data-ip="' + i + '"]').value);
            total += q * price;
            var cell = h.querySelector('[data-var="' + i + '"]'), msgs = [];
            if (q > l.toInvoice + 1e-9) msgs.push('أكتر من المستلم بـ ' + fmt(q - l.toInvoice));
            else if (q < l.toInvoice - 1e-9) msgs.push('أقل من المستلم بـ ' + fmt(l.toInvoice - q));
            if (Math.abs(price - l.landed) > 0.009) msgs.push(price > l.landed ? 'سعر أعلى بـ ' + fmt(price - l.landed) : 'سعر أقل بـ ' + fmt(l.landed - price));
            cell.textContent = msgs.length ? msgs.join(' · ') : 'مطابق';
            cell.style.color = msgs.length ? 'var(--warning-text)' : 'var(--success-text)';
            if (q > l.toInvoice + 1e-9) out.push(l.name + ': الكمية أكبر من المستلم — مينفعش تتعتمد');
            else if (msgs.length) out.push(l.name + ': ' + msgs.join(' · '));
          });
          h.querySelector('#ivTotal').textContent = money(total);
          var warn = h.querySelector('#ivWarn'), cw = h.querySelector('#ivConfWrap');
          if (out.length) {
            warn.className = 'qm-note warn';
            warn.innerHTML = 'في فرق بين الفاتورة والاستلام:<br>' + out.map(esc).join('<br>');
            cw.style.display = 'flex';
          } else {
            warn.className = 'qm-note ok';
            warn.textContent = 'مطابقة تامة: الكمية والسعر زي الاستلام بالظبط.';
            cw.style.display = 'none';
          }
        }
        h.querySelectorAll('[data-iq],[data-ip]').forEach(function (i) { i.oninput = upd; });
        var dEl = h.querySelector('#ivDate');
        dEl.onchange = function () {
          h.querySelector('#ivDue').textContent = arD(addDays(dEl.value || today(), s ? s.creditDays : 30));
        };
        upd();
      },
      onOk: function (h, api) {
        var lines = [];
        h.querySelectorAll('[data-iq]').forEach(function (qi) {
          var i = +qi.getAttribute('data-iq');
          lines.push({ name: qi.getAttribute('data-name'), qty: qi.value, price: h.querySelector('[data-ip="' + i + '"]').value });
        });
        var res = postInvoice(poId, {
          no: h.querySelector('#ivNo').value,
          issued: h.querySelector('#ivDate').value || today(),
          lines: lines,
          confirm: h.querySelector('#ivConf').checked, opKey: opKey
        });
        if (!res.ok) { api.msg(res.msg, true); return false; }
        window.__qarar2.go('purchasing');
      }
    });
  }

  function payModal(sid) {
    var p = load(), s = sup(p, sid);
    if (!s) { /* مورد CRM قديم مش في الدفتر: نسجّله بافتتاحي صفر ونكمل */
      var cs = null;
      try { cs = window.QCRM && window.QCRM.supplier ? window.QCRM.supplier(sid) : null; } catch (ePM) {}
      if (!cs) return;
      ensureSupplier({ id: sid, name: cs.name, lead: cs.leadDays });
      p = load(); s = sup(p, sid); if (!s) return;
    }
    var dueUnified = unifiedDueOf(sid);
    var parallelWarn = '';
    try {
      var _rec = window.QCRM && window.QCRM.supplierReconcile ? window.QCRM.supplierReconcile(sid) : null;
      parallelWarn = (_rec && _rec.parallelWarning) || '';
    } catch (e) {}
    var opKey = uid('OP');
    var invs = p.invoices.filter(function (x) { return x.supplierId === sid && invoiceOpen(p, x) > 0; })
      .sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); });
    var rows = invs.map(function (x, i) {
      return '<tr><td class="num">' + esc(x.no) + '</td><td style="white-space:nowrap">' + esc(arD(x.due)) + '</td>' +
        '<td class="num">' + money(invoiceOpen(p, x)) + '</td>' +
        '<td style="width:110px"><input class="input num" data-al="' + i + '" data-inv="' + esc(x.id) + '" inputmode="decimal" value="0"></td></tr>';
    }).join('');
    window.QUI.modal({
      title: 'دفعة لمورد · ' + esc(s.name),
      sub: 'التوزيع على فواتير بعينها — اللي يفضل من غير توزيع بيتسجل دفعة مقدمة (حق لك عند المورد) مش دين عليك.',
      okText: 'سجّل الدفعة',
      body: '<div class="qm-row" style="grid-template-columns:1fr 1fr 1.4fr">' +
        '<div><span class="qm-lbl">قيمة الدفعة</span><input class="input num" id="pyAmt" inputmode="decimal" placeholder="0"></div>' +
        '<div><span class="qm-lbl">طريقة الدفع</span><select class="input" id="pyMethod"><option>كاش</option><option>فودافون كاش</option><option>تحويل بنكي</option><option>شيك</option></select></div>' +
        '<div><span class="qm-lbl">المستحق الحالي</span><div class="qm-note" style="padding:7px 10px">موحّد ' + money(dueUnified) + ' · فواتير مشتريات مفتوحة ' + money(debtOf(p, sid)) + ' · مقدمة موجودة ' + money(advanceOf(p, sid)) + '</div></div></div>' +
        (parallelWarn ? '<div class="qm-note" style="margin-top:10px">⚠ ' + esc(parallelWarn) + '</div>' : '') +
        '<div style="display:flex;align-items:center;gap:10px;margin:14px 0 8px"><div class="fl" style="margin:0">توزيع الدفعة على الفواتير</div>' +
        '<button class="btn sm ghost" id="pyAuto">وزّع على الأقدم</button></div>' +
        (invs.length ? '<table><thead><tr><th>الفاتورة</th><th>الاستحقاق</th><th>المفتوح</th><th>المخصص</th></tr></thead><tbody>' + rows + '</tbody></table>'
          : dueUnified > 0.004
            ? '<div class="qm-note">مفيش فواتير مشتريات مفتوحة تتوزع عليها، بس فيه مستحق موحّد ' + money(dueUnified) + ' — الدفعة هتسدده الأول والزيادة بس هتبقى مقدمة.</div>'
            : '<div class="qm-note">مفيش فواتير مفتوحة ولا مستحق موحّد — الدفعة كلها هتتسجل مقدمة عند المورد.</div>') +
        '<div class="qm-total"><span>مخصص على فواتير</span><b id="pyAlloc">' + money(0) + '</b></div>' +
        '<div class="qm-total" style="border-top:0;padding-top:2px"><span>سداد مستحق</span><b id="pySettled">' + money(0) + '</b></div>' +
        '<div class="qm-total" style="border-top:0;padding-top:2px"><span>الباقي دفعة مقدمة</span><b id="pyAdv">' + money(0) + '</b></div>' +
        '<div class="qm-note" id="pySplit" style="margin-top:8px"></div>',
      onMount: function (h) {
        function upd() {
          var amt = num(h.querySelector('#pyAmt').value), used = 0;
          h.querySelectorAll('[data-al]').forEach(function (i) { used += num(i.value); });
          var sp = splitOf(amt, used, dueUnified);
          h.querySelector('#pyAlloc').textContent = money(used);
          h.querySelector('#pySettled').textContent = money(sp.dueSettled);
          h.querySelector('#pyAdv').textContent = money(sp.advance);
          h.querySelector('#pySplit').textContent = amt > 0
            ? 'تقسيم الدفعة: ' + money(sp.dueSettled) + ' سداد مستحق' +
              (sp.advance > 0.004 ? ' + ' + money(sp.advance) + ' دفعة مقدمة عند المورد.' : '، ومفيش مقدمة.')
            : 'اكتب قيمة الدفعة وهيظهر تقسيمها: سداد مستحق الأول، والزيادة بس مقدمة.';
        }
        h.querySelectorAll('[data-al]').forEach(function (i) { i.oninput = upd; });
        h.querySelector('#pyAmt').oninput = upd;
        var auto = h.querySelector('#pyAuto');
        if (auto) auto.onclick = function () {
          var left = num(h.querySelector('#pyAmt').value);
          h.querySelectorAll('[data-al]').forEach(function (i) {
            var inv = invOf(p, i.getAttribute('data-inv')), open = invoiceOpen(p, inv);
            var use = Math.max(0, Math.min(open, left));
            i.value = use ? use : 0; left -= use;
          });
          upd();
        };
        upd();
      },
      onOk: function (h, api) {
        var allocs = [];
        h.querySelectorAll('[data-al]').forEach(function (i) { allocs.push({ invoiceId: i.getAttribute('data-inv'), amount: i.value }); });
        var res = paySupplier(sid, h.querySelector('#pyAmt').value, h.querySelector('#pyMethod').value, allocs, opKey);
        if (!res.ok) { api.msg(res.msg, true); return false; }
        window.__qarar2.go('purchasing');
      }
    });
  }

  function returnModal(sid) {
    var p = load(), s = sup(p, sid); if (!s) return;
    var opKey = uid('OP');
    var invs = p.invoices.filter(function (x) { return x.supplierId === sid && !x.cancelled; });
    if (!invs.length) { alert('مفيش فواتير للمورد ده — المرتجع لازم يتربط بفاتورة أصلية.'); return; }
    var opts = invs.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.no) + ' · ' + esc(arD(x.issued)) + ' · ' + money(x.amount) + '</option>'; }).join('');
    window.QUI.modal({
      title: 'مرتجع وإشعار دائن · ' + esc(s.name),
      sub: 'القطعة تخرج من المخزون، والدين يقل بإشعار دائن مربوط بالفاتورة الأصلية — مش بتعديل في الفاتورة.',
      okText: 'سجّل المرتجع',
      body: '<div class="qm-row" style="grid-template-columns:1.6fr 1fr">' +
        '<div><span class="qm-lbl">الفاتورة الأصلية</span><select class="input" id="rtInv">' + opts + '</select></div>' +
        '<div><span class="qm-lbl">السبب</span><input class="input" id="rtWhy" placeholder="تالف / مش مطابق / زيادة"></div></div>' +
        '<table style="margin-top:12px"><thead><tr><th>الصنف</th><th>في الفاتورة</th><th>مرتجع قبل كده</th><th>متاح</th><th>سعر</th><th>مرتجع دلوقتي</th></tr></thead><tbody id="rtBody"></tbody></table>' +
        '<div class="qm-total"><span>قيمة الإشعار الدائن</span><b id="rtTotal">' + money(0) + '</b></div>',
      onMount: function (h) {
        var sel = h.querySelector('#rtInv');
        function sum2() {
          var inv = invOf(p, sel.value), t = 0;
          h.querySelectorAll('[data-rq2]').forEach(function (i) {
            var l = inv.lines[+i.getAttribute('data-rq2')];
            t += num(i.value) * num(l.price);
          });
          h.querySelector('#rtTotal').textContent = money(t);
        }
        function draw() {
          var inv = invOf(p, sel.value), body = h.querySelector('#rtBody');
          body.innerHTML = (inv ? inv.lines : []).map(function (l, i) {
            var ret = returnedQty(p, inv.id, l.name), avail = num(l.qty) - ret;
            return '<tr><td>' + esc(l.name) + '</td><td class="num">' + fmt(l.qty) + '</td><td class="num">' + fmt(ret) + '</td>' +
              '<td class="num">' + fmt(avail) + '</td><td class="num">' + money(l.price) + '</td>' +
              '<td style="width:100px"><input class="input num" data-rq2="' + i + '" data-name="' + esc(l.name) + '" inputmode="decimal" value="0"' + (avail > 0 ? '' : ' disabled') + '></td></tr>';
          }).join('');
          body.querySelectorAll('[data-rq2]').forEach(function (i) { i.oninput = sum2; });
          sum2();
        }
        sel.onchange = draw;
        draw();
      },
      onOk: function (h, api) {
        var inv = h.querySelector('#rtInv').value, lines = [];
        h.querySelectorAll('[data-rq2]').forEach(function (i) { lines.push({ name: i.getAttribute('data-name'), qty: i.value }); });
        var res = returnGoods(inv, lines, h.querySelector('#rtWhy').value, opKey);
        if (!res.ok) { api.msg(res.msg, true); return false; }
        window.__qarar2.go('purchasing');
      }
    });
  }

  function cancelModal(type, id) {
    var p = load(), what = { invoice: 'الفاتورة', payment: 'الدفعة', po: 'أمر الشراء', credit: 'الإشعار', receipt: 'الاستلام' }[type] || 'المستند';
    var doc = type === 'invoice' ? invOf(p, id) : type === 'po' ? poOf(p, id) : null;
    window.QUI.modal({
      title: 'إلغاء ' + what,
      sub: 'الإلغاء مش مسح: المستند بيفضل في الدفتر وبينزل عليه قيد عكسي بتاريخ النهارده وسبب مكتوب.',
      okText: 'ألغِ بقيد عكسي',
      body: (doc ? '<div class="qm-note">' + esc(doc.no || doc.id) + (doc.amount ? ' · ' + money(doc.amount) : '') + '</div>' : '') +
        '<div style="margin-top:10px"><span class="qm-lbl">سبب الإلغاء (إجباري)</span><input class="input" id="cnWhy" placeholder="مثال: فاتورة مكررة من المورد"></div>',
      onOk: function (h, api) {
        var why = h.querySelector('#cnWhy').value;
        if (!String(why || '').trim()) { api.msg('اكتب سبب الإلغاء', true); return false; }
        var run = function () {
          var res = cancelDoc(type, id, why);
          if (!res.ok) { api.msg(res.msg || 'مينفعش يتلغي في الحالة دي', true); return; }
          if (window.QSec) window.QSec.audit('إلغاء ' + what + ' — ' + why, { module: 'purchasing' });
          window.__qarar2.go('purchasing');
        };
        if (window.QSec && window.QSec.hasPin()) {
          api.msg('بنأكد بالرمز السري…');
          window.QSec.ask('إلغاء ' + what + ' مش بيتمسح — بينزل عليه قيد عكسي').then(function (ok) { if (ok) run(); else api.msg('اتلغى — مفيش PIN صحيح', true); });
          return false;
        }
        run();
        return false;
      }
    });
  }

  /* ================= الربط ================= */
  function bind() {
    var poOpKey = uid('OP'), supOpKey = uid('OP');
    var A = $('poAdd');
    if (A) A.onclick = function () {
      var r = createPO($('poSp').value, $('poItem').value, $('poQty').value, $('poCost').value, poOpKey);
      if (!r.ok) { $('poMsg').textContent = r.msg; return; }
      window.__qarar2.go('purchasing');
    };
    var N = $('nsAdd');
    if (N) N.onclick = function () {
      var r = addSupplier($('nsName').value, $('nsLead').value, $('nsCredit').value, $('nsOpen').value, supOpKey);
      if (!r.ok) { $('nsMsg').textContent = r.msg; return; }
      window.__qarar2.go('purchasing');
    };
    document.querySelectorAll('[data-recv]').forEach(function (b) { b.onclick = function () { receiptModal(this.getAttribute('data-recv')); }; });
    document.querySelectorAll('[data-inv]').forEach(function (b) { b.onclick = function () { invoiceModal(this.getAttribute('data-inv')); }; });
    document.querySelectorAll('[data-pay]').forEach(function (b) { b.onclick = function () { payModal(this.getAttribute('data-pay')); }; });
    document.querySelectorAll('[data-ret]').forEach(function (b) { b.onclick = function () { returnModal(this.getAttribute('data-ret')); }; });
    document.querySelectorAll('[data-stmt]').forEach(function (b) {
      b.onclick = function () { st.supplier = this.getAttribute('data-stmt'); window.__qarar2.go('purchasing'); };
    });
    document.querySelectorAll('[data-stmt-crm]').forEach(function (b) {
      b.onclick = function () {
        var sid = this.getAttribute('data-stmt-crm');
        if (window.QCRM && window.QCRM.openSupplier) window.QCRM.openSupplier(sid);
      };
    });
    document.querySelectorAll('[data-cancel]').forEach(function (b) {
      b.onclick = function () { var v = this.getAttribute('data-cancel').split(':'); cancelModal(v[0], v[1]); };
    });
    document.querySelectorAll('[data-resume-pending]').forEach(function (b) {
      b.onclick = function () {
        var no = this.getAttribute('data-resume-pending');
        var s = pendingStockDocs().filter(function (x) { return x.no === no; })[0];
        if (!s) { toast('المستند ' + no + ' مش معلّق دلوقتي — ما اتعملش أي أثر'); return; }
        window.QUI.modal({
          title: 'استكمال مستند معلّق · ' + s.no,
          sub: s.kind + ' — ' + s.supplierName,
          okText: 'استكمل مرة واحدة',
          body: '<div class="qm-note">' + esc(s.confirmText) + '</div>' +
            '<div class="qm-note" style="margin-top:10px">' + esc(s.summary) + '</div>',
          onOk: function (h, api) {
            var res = resumePendingStockDoc(s.no);
            if (!res.ok) { api.msg(res.msg || 'ماحصلش', true); return false; }
            toast(res.msg);
            window.__qarar2.go('purchasing');
          }
        });
      };
    });
    var back = $('stmtBack') || $('stmtBack2');
    if (back) back.onclick = function () { st.supplier = null; window.__qarar2.go('purchasing'); };
    var pr = $('stmtPrint');
    if (pr) pr.onclick = function () {
      var g = exportGate('طباعة كشف الحساب');
      if (!g.ok) { toast(g.msg); return; }
      window.QUI.print($('purchStmt'));
    };
    var cp = $('stmtCopy');
    if (cp) cp.onclick = function () {
      var g = exportGate('نسخ كشف الحساب');
      if (!g.ok) { toast(g.msg); return; }
      var p = load(), s = sup(p, st.supplier), L = ledger(p, st.supplier);
      var t = 'كشف حساب — ' + (s ? s.name : '') + '\n' + 'رصيد أول: ' + money(L.opening) + '\n';
      L.rows.forEach(function (r) { t += arD(r.date) + ' · ' + r.doc + (r.desc ? ' · ' + r.desc : '') + ' · ' + (num(r.credit) ? '+' + money(r.credit) : '-' + money(r.debit)) + ' · الرصيد ' + money(r.balance) + '\n'; });
      t += 'رصيد آخر: ' + money(L.closing);
      try { navigator.clipboard.writeText(t); cp.textContent = 'اتنسخ'; } catch (e) { cp.textContent = 'مش متاح'; }
    };
  }

  window.QPurchasing = {
    render: view, bind: bind, load: load, save: save, addSupplier: addSupplier, ensureSupplier: ensureSupplier, supList: supList, createPO: createPO,
    receive: receive, postInvoice: postInvoice, paySupplier: paySupplier, returnGoods: returnGoods, cancelDoc: cancelDoc,
    pendingStockDocs: pendingStockDocs, resumePendingStockDoc: resumePendingStockDoc,
    debtOf: debtOf, advanceOf: advanceOf, netOf: netOf, unifiedDueOf: unifiedDueOf, splitOf: splitOf, totalPayable: totalPayable, totalAdvances: totalAdvances,
    aging: aging, ledger: ledger, poLines: poLines, poSummary: poSummary, threeWay: threeWay, invoiceOpen: invoiceOpen,
    supplierBalance: function (p, id) { return netOf(p || load(), id); },
    supplierOpen: function (id, name) { var p = load();
      var s = sup(p, id) || p.suppliers.filter(function (x) { return String(x.name || '').trim() === String(name || '').trim(); })[0];
      return s ? debtOf(p, s.id) : null; },
    openStatement: function (sid) { st.supplier = sid; if (window.__qarar2) window.__qarar2.go('purchasing'); }
  };
})();
