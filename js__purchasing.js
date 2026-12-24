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
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} try { _crmPaysVer++; _crmPaysCache = {}; } catch (e2) {} return p; }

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
  /* الدفعات اللي اتسجلت من ملف المورد في CRM.
     اللي جاي من دفتر الموردين (أو من مشتريات برو وهو بيمر على الدفتر) متسجل
     أصلًا في دفتر الموردين بتاج pu-/pp-، فبنستبعده من هنا — بس بعد ما نتأكد
     إن الدفعة موجودة فعلًا في الدفتر (نفس المبلغ ونفس التاريخ). لو مش موجودة،
     بتحسب — عشان ما نضيعش دفعة حقيقية بسبب تاج. */
  /* قراءة قيود CRM بتتعمل مرة واحدة لكل مورد في اللقطة الواحدة، عشان الكارت والجدول
     اللي تحته ما يقراش حاجة نص-نص. أي كتابة (دفعة/مورد) بتبطل الكاش فورًا. */
  var _crmPaysCache = {}, _crmPaysVer = 0;
  function invalidate() { _crmPaysVer++; _crmPaysCache = {}; }
  function crmPaysOf(p, sid) {
    p = p || load();
    var _hit = _crmPaysCache[sid];
    if (_hit && _hit.v === _crmPaysVer && (Date.now() - _hit.at) < 8000) return _hit.val;
    var _val = crmPaysRead(p, sid);
    _crmPaysCache[sid] = { v: _crmPaysVer, at: Date.now(), val: _val };
    return _val;
  }
  function crmPaysRead(p, sid) {
    var out = [], own = [];
    p.payments.forEach(function (y) {
      if (y.cancelled || y.supplierId !== sid) return;
      own.push({ amount: num(y.amount), date: (y.ts || '').slice(0, 10) });
    });
    try {
      var entries = (window.QCRM && window.QCRM.ledgerEntries) ? (window.QCRM.ledgerEntries('supplier', sid) || []) : [];
      entries.forEach(function (e) {
        if (!e || e.kind !== 'payment') return;
        var amt = num(e.amount);
        if (!(amt > 0)) return;
        var tag = String(e.idem || '');
        if (tag.indexOf('pu-') === 0 || tag.indexOf('pp-') === 0) {
          var mirrored = own.some(function (y) { return Math.abs(y.amount - amt) < 0.005 && String(y.date || '') === String(e.date || ''); });
          if (mirrored) return;
        }
        out.push({ id: e.id, date: e.date || '', amount: amt, method: e.method || '', note: e.note || '' });
      });
    } catch (eCrm) {}
    return out;
  }
  /* حساب المورد من مكان واحد:
     رصيد افتتاحي + الفواتير − دفعات الدفتر − دفعات ملف المورد.
     الدفعات بتتخصم من الأقدم أول (FIFO)، وأي زيادة تبقى دفعة مقدمة.
     دفتر الموردين · مشتريات برو · ملف المورد · قايمة العملاء والموردين كلهم بيقروا من هنا. */
  function calc(p, sid) {
    p = p || load();
    var s = sup(p, sid), crmS = null;
    try { if (window.QCRM && window.QCRM.supplierFile) crmS = window.QCRM.supplierFile(sid); } catch (eCS) {}
    var opening = s ? num(s.opening) : (crmS ? num(crmS.opening) : 0);
    var rows = [];
    if (opening) rows.push({ kind: 'opening', ref: 'رصيد افتتاحي', date: '', due: '', amount: opening, paid: 0, open: opening });
    p.invoices.filter(function (x) { return x.supplierId === sid && !x.cancelled; }).forEach(function (x) {
      var open = invoiceOpen(p, x);
      rows.push({ kind: 'invoice', id: x.id, no: x.no || '', poId: x.poId || null, free: !!x.free,
        ref: (x.free ? 'فاتورة مورد ' : 'فاتورة ') + (x.no || ''), date: x.issued || '',
        due: x.due || x.issued || '', amount: num(x.amount),
        paid: Math.round((num(x.amount) - open) * 100) / 100, open: open });
    });
    rows.sort(function (a, b) { return String(a.due || a.date).localeCompare(String(b.due || b.date)); });
    var payments = p.payments.filter(function (y) { return y.supplierId === sid && !y.cancelled; }).map(function (y) {
      var used = (y.allocations || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
      return { id: y.id, date: (y.ts || '').slice(0, 10), amount: num(y.amount), method: y.method || '',
        src: y.src === 'pro' ? 'pro' : 'ledger',
        allocated: Math.round(used * 100) / 100, advance: 0 };
    });
    /* كل الدفعات (الدفتر + ملف المورد) بركة واحدة بتتخصم من المستحق الأول،
       من الأقدم أول (FIFO): الرصيد الافتتاحي وبعده الفواتير. الزيادة بس تبقى مقدمة.
       كده دفعة 50 على مستحق 200 بتخلي المستحق 150 مش «مستحق 200 + مقدمة 50». */
    var extra = crmPaysOf(p, sid);
    extra.forEach(function (e) {
      payments.push({ id: e.id, date: e.date, amount: e.amount, method: e.method,
        allocated: e.amount, advance: 0, crm: true, note: e.note });
    });
    payments.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    /* البركة = الجزء اللي لسه ماتخصمش من دفعات الدفتر (الباقي متخصم أصلًا في invoiceOpen)
       + دفعات ملف المورد كاملة. كده مافيش خصم مرتين. */
    var pool = 0;
    p.payments.forEach(function (pay) {
      if (pay.cancelled || pay.supplierId !== sid) return;
      var used = (pay.allocations || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
      pool += Math.max(0, num(pay.amount) - used);
    });
    extra.forEach(function (e) { pool += e.amount; });
    var left = Math.round(pool * 100) / 100;
    rows.forEach(function (r) {
      if (left <= 0.004) return;
      var take = Math.min(Math.max(0, num(r.open)), left);
      if (!(take > 0)) return;
      r.open = Math.round((num(r.open) - take) * 100) / 100;
      r.paid = Math.round((num(r.paid) + take) * 100) / 100;
      left = Math.round((left - take) * 100) / 100;
    });
    /* الزيادة بتتنسب لأحدث الدفعات — الوصف في الكشوف بيتبع الرقم ده */
    var _advLeft = Math.round(Math.max(0, left) * 100) / 100;
    payments.forEach(function (y) {
      if (_advLeft <= 0.004) return;
      var part = Math.min(num(y.amount), _advLeft);
      y.advance = Math.round(part * 100) / 100;
      _advLeft = Math.round((_advLeft - part) * 100) / 100;
    });
    var payable = Math.round(rows.reduce(function (a, r) { return a + num(r.open); }, 0) * 100) / 100;
    var advance = Math.round(Math.max(0, left) * 100) / 100;
    return { supplierId: sid, name: s ? s.name : (crmS ? String(crmS.name || '') : ''), creditDays: s ? num(s.creditDays) : 30,
      opening: opening, rows: rows, payments: payments, payable: payable, advance: advance,
      crmPaid: Math.round(extra.reduce(function (a, e) { return a + e.amount; }, 0) * 100) / 100,
      net: Math.round((payable - advance) * 100) / 100 };
  }
  /* كل دفعة على أي مورد، من أي مسار، بجوار المصدر الحقيقي بتاعها */
  function paymentFeed(limit) {
    var p = load(), out = [];
    p.payments.forEach(function (y) {
      if (y.cancelled) return;
      var s = sup(p, y.supplierId);
      out.push({ id: y.id, supplierId: y.supplierId, name: s ? s.name : '', date: (y.ts || '').slice(0, 10),
        amount: num(y.amount), method: y.method || '', src: y.src === 'pro' ? 'مشتريات برو' : 'دفتر الموردين' });
    });
    supList(p).forEach(function (s) {
      crmPaysOf(p, s.id).forEach(function (e) {
        out.push({ id: e.id, supplierId: s.id, name: s.name || '', date: e.date,
          amount: num(e.amount), method: e.method || '', src: 'ملف المورد' });
      });
    });
    out.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    return out.slice(0, limit || 12);
  }
  function debtOf(p, sid) { return calc(p, sid).payable; }
  function advanceOf(p, sid) { return calc(p, sid).advance; }
  function netOf(p, sid) { return calc(p, sid).net; }
  /* ================= مصدر واحد لرصيد المورد =================
     الفواتير والدفعات والإشعارات في الدفتر ده هي المصدر. أي شاشة تانية
     (مشتريات برو · ملف المورد في CRM) بتقرا من supplierLedger عشان الرقم يبقى واحد. */
  function supplierLedger(sid) { return calc(load(), sid); }
  /* قايمة الموردين في الدفتر: موردين الدفتر + موردين ملف العملاء والموردين
     (المورد اللي اتعمل من هناك ما يختفيش من الشاشة دي) */
  function supList(p) {
    p = p || load();
    var out = p.suppliers.slice(), have = {};
    out.forEach(function (s) {
      have[String(s.id)] = 1;
      var nm = String(s.name || '').trim();
      if (nm) have['n:' + nm] = 1;
    });
    try {
      var cs = (window.QCRM && window.QCRM.suppliers) ? (window.QCRM.suppliers({}) || []) : [];
      cs.forEach(function (x) {
        var nm = String(x.name || '').trim();
        if (!nm || have[String(x.id)] || have['n:' + nm]) return;
        out.push({ id: x.id, name: nm, lead: num(x.leadDays), creditDays: 30, opening: num(x.opening), phone: String(x.phone || ''), fromCrm: true });
        have['n:' + nm] = 1;
      });
    } catch (eSL) {}
    return out;
  }
  /* هل للمورد ده حساب؟ (بتحدد الشاشات التانية تقرا من هنا ولا من مخزنها) */
  function hasBook(sid) {
    var p = load(), s = sup(p, sid);
    if (p.invoices.some(function (x) { return x.supplierId === sid; }) ||
      p.payments.some(function (y) { return y.supplierId === sid; })) return true;
    if (s && num(s.opening) > 0) return true;
    /* مورد اتعمل من شاشة العملاء والموردين: حسابه موجود، حتى لو لسه مفيش حركة */
    try { if (window.QCRM && window.QCRM.supplierFile && window.QCRM.supplierFile(sid)) return true; } catch (eHS) {}
    return false;
  }
  /* تسجيل مورد جاي من شاشة تانية بنفس الرقم — عشان مايبقاش فيه مورد متسجل مرتين */
  function ensureSupplier(o) {
    o = o || {};
    var id = String(o.id || '').trim();
    if (!id) return { ok: false, msg: 'رقم المورد مطلوب' };
    var p = load(), s = sup(p, id);
    if (!s) {
      s = { id: id, name: String(o.name || '').trim(), lead: num(o.lead), creditDays: num(o.creditDays) || 30, opening: num(o.opening), phone: '' };
      p.suppliers.push(s);
    } else {
      if (o.name) s.name = String(o.name).trim();
      if (o.lead != null) s.lead = num(o.lead);
      if (o.creditDays != null) s.creditDays = num(o.creditDays) || 30;
      if (o.opening != null) s.opening = num(o.opening);
    }
    save(p);
    return { ok: true, supplier: s };
  }
  function totalPayable(p) { return Math.round(supList(p).reduce(function (a, s) { return a + debtOf(p, s.id); }, 0) * 100) / 100; }
  function totalAdvances(p) { return Math.round(supList(p).reduce(function (a, s) { return a + advanceOf(p, s.id); }, 0) * 100) / 100; }

  function aging(p) {
    var b = { 'مستحق': 0, '1-30': 0, '31-60': 0, '61+': 0 }, now = today();
    supList(p).forEach(function (s) {
      calc(p, s.id).rows.forEach(function (r) {
        var open = num(r.open);
        if (open <= 0) return;
        var d = dayDiff(r.due || r.date || now, now);
        if (d <= 0) b['مستحق'] += open; else if (d <= 30) b['1-30'] += open; else if (d <= 60) b['31-60'] += open; else b['61+'] += open;
      });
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
    p.receipts.filter(function (r) { return r.poId === poId && !r.cancelled; }).forEach(function (r) {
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
    /* الوصف بيتبع التخصيص الحقيقي: الجزء اللي خصم من المستحق يبقى «خصم من المستحق»،
       والجزء الزيادة بس هو اللي يتكتب «منها مقدمة» — وممكن يبقى صفر. */
    var _advLeft = calc(p, sid).advance, _advOf = {};
    var _pays = p.payments.filter(function (y) { return y.supplierId === sid && !y.cancelled; })
      .map(function (y) { return { id: y.id, date: (y.ts || '').slice(0, 10), amount: num(y.amount) }; });
    crmPaysOf(p, sid).forEach(function (e) { _pays.push({ id: e.id, date: e.date, amount: num(e.amount) }); });
    _pays.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).forEach(function (y) {
      if (_advLeft <= 0.004) return;
      var part = Math.min(num(y.amount), _advLeft);
      _advOf[y.id] = Math.round(part * 100) / 100;
      _advLeft = Math.round((_advLeft - part) * 100) / 100;
    });
    function payDesc(id, base) {
      var a = num(_advOf[id]);
      return base + (a > 0.004 ? ' · منها ' + money(a) + ' مقدمة' : ' · خصم من المستحق');
    }
    p.payments.filter(function (y) { return y.supplierId === sid; }).forEach(function (y) {
      rows.push({ kind: 'payment', id: y.id, date: (y.ts || '').slice(0, 10), doc: 'دفعة', desc: payDesc(y.id, y.method || ''), debit: num(y.amount), credit: 0, dead: !!y.cancelled });
      if (y.cancelled) rows.push({ date: y.cancelled.at, doc: 'قيد عكسي', desc: 'إلغاء دفعة — ' + (y.cancelled.reason || ''), debit: 0, credit: num(y.amount), rev: true });
    });
    /* الدفعات اللي اتسجلت من ملف المورد في CRM — جزء من كشف الحساب ده كمان */
    crmPaysOf(p, sid).forEach(function (e) {
      rows.push({ kind: 'payment', id: e.id, date: e.date, doc: 'دفعة', desc: payDesc(e.id, 'دفعة من ملف المورد' + (e.method ? ' · ' + e.method : '')), debit: num(e.amount), credit: 0, crm: true });
    });
    rows.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    var bal = 0;
    rows.forEach(function (r) { bal += num(r.credit) - num(r.debit); r.balance = bal; });
    var _c = calc(p, sid);
    return { rows: rows, opening: _c.opening, closing: bal, payable: _c.payable, advance: _c.advance };
  }
  function advanceOfDoc(y) {
    var used = (y.allocations || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    return Math.max(0, num(y.amount) - used);
  }

  /* ================= المخزون ================= */
  function stockAdd(name, qty, unitCost, supplierName) {
    try {
      var D = window.QD.load(); D.items = D.items || [];
      var row = D.items.filter(function (x) { return x.name === name; })[0];
      if (row) {
        var oq = num(row.stock), oc = num(row.cost), nq = oq + qty;
        row.cost = nq ? Math.round(((oq * oc + qty * unitCost) / nq) * 100) / 100 : unitCost;
        row.stock = nq;
        if (supplierName && !row.supplier) row.supplier = supplierName;
      } else {
        D.items.push({ id: uid('IT'), name: name, cat: 'مشتريات', cost: Math.round(unitCost * 100) / 100,
          price: Math.round(unitCost * 1.25), stock: qty, daily: 0, lead: 7, supplier: supplierName || '', expiry: null, days: 0 });
      }
      window.QD.save(D);
    } catch (e) {}
  }
  function stockRemove(name, qty) {
    try {
      var D = window.QD.load();
      var row = (D.items || []).filter(function (x) { return x.name === name; })[0];
      if (row) { row.stock = Math.max(0, num(row.stock) - qty); window.QD.save(D); }
    } catch (e) {}
  }

  /* ================= الحركات ================= */
  function addSupplier(name, lead, creditDays, opening) {
    var p = load();
    if (!String(name || '').trim()) return { ok: false, msg: 'اسم المورد مطلوب' };
    var rec = { id: uid('SP'), name: String(name).trim(), lead: num(lead), creditDays: num(creditDays) || 30, opening: num(opening), phone: '' };
    p.suppliers.push(rec);
    save(p);
    /* نفس المورد لازم يبان في بيانات المحل عشان الأصناف وشاشات تانية تربط بيه */
    try {
      var D = window.QD && window.QD.load ? window.QD.load() : null;
      if (D) {
        D.suppliers = Array.isArray(D.suppliers) ? D.suppliers : [];
        var exists = D.suppliers.some(function (x) { return String(x.name || '').trim() === rec.name; });
        if (!exists) {
          D.suppliers.push({ id: rec.id, name: rec.name, lead: rec.lead, creditDays: rec.creditDays, balance: 0 });
          if (window.QD.save) window.QD.save(D);
        }
      }
    } catch (e) {}
    return { ok: true, supplier: rec };
  }
  function createPO(supplierId, itemName, qty, cost) {
    var p = load();
    if (!supplierId) return { ok: false, msg: 'اختار المورد' };
    if (!String(itemName || '').trim()) return { ok: false, msg: 'اسم الصنف مطلوب' };
    if (!(num(qty) > 0)) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var seq = 1001 + p.pos.length;
    var po = { id: uid('PO'), no: 'PO-' + seq, supplierId: supplierId,
      items: [{ name: String(itemName).trim(), qty: num(qty), cost: num(cost) }],
      status: 'أمر شراء', created: new Date().toISOString(), receipts: [], invoiceId: null, cancelled: null };
    p.pos.push(po); save(p);
    return { ok: true, po: po };
  }


  /* فاتورة مورد حرة: بضاعة اشتريت واتسلمت بفاتورة ورق من غير أمر شراء.
     نفس مستند الفاتورة بالظبط (بتتعامل مع المستحق والدفعات والخزنة زي أي فاتورة)،
     بس مفيش مطابقة ثلاثية لأن مفيش أمر ولا استلام. */
  function postFreeInvoice(o) {
    if (window.QSec) { var _g0 = window.QSec.guard('purchase', 'تسجيل فاتورة مورد'); if (!_g0.ok) return _g0; }
    var p = load();
    var sid = String((o && o.supplierId) || '');
    var s = sup(p, sid);
    if (!s) return { ok: false, msg: 'اختار المورد' };
    var no = String((o && o.no) || '').trim();
    if (!no) return { ok: false, msg: 'رقم فاتورة المورد مطلوب' };
    var dup = p.invoices.filter(function (x) { return x.supplierId === sid && !x.cancelled && String(x.no).trim() === no; })[0];
    if (dup) return { ok: false, msg: 'رقم الفاتورة ' + no + ' مسجل قبل كده لنفس المورد (' + arD(dup.issued) + ')' };
    var issued = (o && o.issued) || today();
    if (window.QPeriod) { var _gp0 = window.QPeriod.guardDate(issued, 'فاتورة المورد'); if (!_gp0.ok) return _gp0; }
    var lines = [];
    ((o && o.lines) || []).forEach(function (l) {
      var q = num(l.qty), pr = num(l.price), nm = String(l.name || '').trim();
      if (!nm || !(q > 0) || !(pr >= 0)) return;
      lines.push({ name: nm, qty: q, price: pr, item: true });
    });
    var amount = lines.reduce(function (a, l) { return a + l.qty * l.price; }, 0);
    var lump = num(o && o.amount);
    if (!lines.length) {
      if (!(lump > 0)) return { ok: false, msg: 'اكتب صنف وكمية وسعر، أو مبلغ إجمالي للفاتورة' };
      amount = lump;
      lines = [{ name: 'فاتورة مورد — ' + no, qty: 1, price: lump, item: false }];
    }
    var due = (o && o.due) || addDays(issued, s.creditDays || 30);
    var _st0 = window.QPeriod ? window.QPeriod.nowStamp() : { iso: new Date().toISOString(), suspect: false };
    var inv = { id: uid('IN'), no: no, enteredAt: _st0.iso, clockSuspect: _st0.suspect, supplierId: sid, poId: null, receiptId: null,
      lines: lines, amount: amount, issued: issued, due: due, note: 'فاتورة مورد (من غير أمر شراء)', free: true,
      cancelled: null, match: null };
    p.invoices.push(inv);
    save(p);
    /* الفاتورة الحرة معناها البضاعة وصلت — بنزوّد المخزون افتراضيًا (ما لم يتشال العلام) */
    var addStock = !(o && o.addStock === false);
    var moved = 0;
    if (addStock) {
      lines.forEach(function (l) {
        if (!l.item || !(num(l.qty) > 0) || !String(l.name || '').trim()) return;
        stockAdd(l.name, num(l.qty), num(l.price), s.name);
        moved++;
      });
      inv.stockAdded = moved > 0;
      if (moved > 0) { save(p); }
    }
    return { ok: true, invoice: inv, amount: amount, due: due, stockAdded: !!addStock && moved > 0, stockLines: moved };
  }

  function freeInvoiceModal() {
    var p = load();
    if (!supList(p).length) {
      if (window.QUI && window.QUI.modal) window.QUI.modal({ title: 'فاتورة مورد', sub: 'محتاج مورد الأول', okText: 'تمام',
        body: '<div style="font-size:13px;line-height:1.9;color:var(--text-2)">سجّل المورد الأول من قسم «الموردين» في نفس الشاشة، وبعدها تقدر تسجل فاتورته.</div>' });
      return;
    }
    var supOpts = supList(p).map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('');
    function lineRow() {
      return '<tr data-fl><td><input class="input" data-fn placeholder="اسم الصنف (اختياري لو هتكتب مبلغ)"></td>' +
        '<td style="width:90px"><input class="input num" data-fq inputmode="decimal" placeholder="0"></td>' +
        '<td style="width:110px"><input class="input num" data-fp inputmode="decimal" placeholder="0"></td>' +
        '<td class="num" data-fnet style="width:90px">—</td>' +
        '<td style="width:36px"><button type="button" class="btn sm ghost" data-fdel>✕</button></td></tr>';
    }
    window.QUI.modal({
      title: 'فاتورة مورد — من غير أمر شراء',
      sub: 'بضاعة اشتريت واتسلمت بفاتورة ورق. المستند بيتسجل كمستحق على المورد، وبيتدفع من نفس شاشة الدفعات.',
      okText: 'سجّل الفاتورة',
      body: '<div class="qm-row" style="grid-template-columns:1.4fr 1fr 1fr">' +
        '<div><span class="qm-lbl">المورد</span><select class="input" id="fiSup">' + supOpts + '</select></div>' +
        '<div><span class="qm-lbl">رقم فاتورة المورد</span><input class="input" id="fiNo" placeholder="1043"></div>' +
        '<div><span class="qm-lbl">تاريخ الفاتورة</span><select class="input" id="fiDate">' + dateOpts() + '</select></div>' +
        '</div>' +
        '<div style="margin-top:10px"><span class="qm-lbl">الاستحقاق</span><select class="input" id="fiDue">' + dateOpts(120) + '</select></div>' +
        '<table style="margin-top:12px"><thead><tr><th>الصنف</th><th>الكمية</th><th>سعر الشراء</th><th>الإجمالي</th><th></th></tr></thead>' +
        '<tbody id="fiLines">' + lineRow() + lineRow() + '</tbody></table>' +
        '<button type="button" class="btn sm" id="fiAdd">أضف سطر</button>' +
        '<div style="display:flex;gap:10px;align-items:flex-end;margin-top:12px;flex-wrap:wrap">' +
        '<div><span class="qm-lbl">أو مبلغ إجمالي (لو الفاتورة مش مفصّلة)</span><input class="input num" id="fiLump" inputmode="decimal" placeholder="0"></div>' +
        '</div>' +
        '<label id="fiStockLbl" style="display:flex;gap:8px;align-items:flex-start;margin-top:10px;font-size:13px;line-height:1.7;cursor:pointer">' +
        '<input type="checkbox" id="fiStock" checked style="margin-top:4px">' +
        '<span>زوّد المخزون بالكميات دي (البضاعة وصلت)</span></label>' +
        '<div id="fiStockHint" style="display:none;margin-top:4px;font-size:12px;color:var(--text-2)">مفيش أصناف — المخزون مش هيتزود</div>' +
        '<div class="qm-total"><span>إجمالي الفاتورة</span><b id="fiTotal">0 ج</b></div>' +
        '<div id="fiWarn" style="margin-top:8px"></div>',
      onMount: function (h) {
        function recalc() {
          var t = 0;
          h.querySelectorAll('[data-fl]').forEach(function (tr) {
            var q = Number(String((tr.querySelector('[data-fq]') || {}).value || '').replace(/[^\d.-]/g, '')) || 0;
            var pr = Number(String((tr.querySelector('[data-fp]') || {}).value || '').replace(/[^\d.-]/g, '')) || 0;
            var net = q * pr;
            var cell = tr.querySelector('[data-fnet]');
            if (cell) cell.textContent = net ? money(net) : '—';
            t += net;
          });
          var lump = Number(String((h.querySelector('#fiLump') || {}).value || '').replace(/[^\d.-]/g, '')) || 0;
          var tot = t > 0 ? t : lump;
          var el = h.querySelector('#fiTotal');
          if (el) el.textContent = money(tot);
          /* خانة المخزون: لو مفيش سطر فيه صنف وكمية، تتقفل وتتشال + سطر توضيحي */
          var hasItems = false;
          h.querySelectorAll('[data-fl]').forEach(function (tr) {
            var nm = String((tr.querySelector('[data-fn]') || {}).value || '').trim();
            var q = Number(String((tr.querySelector('[data-fq]') || {}).value || '').replace(/[^\d.-]/g, '')) || 0;
            if (nm && q > 0) hasItems = true;
          });
          var cb = h.querySelector('#fiStock'), hint = h.querySelector('#fiStockHint'), lb = h.querySelector('#fiStockLbl');
          if (cb) {
            if (!hasItems) {
              if (!cb.disabled) cb.dataset.auto = cb.checked ? '1' : '0';
              cb.checked = false; cb.disabled = true;
              if (hint) hint.style.display = 'block';
              if (lb) { lb.style.opacity = '.55'; lb.style.cursor = 'default'; }
            } else {
              if (cb.disabled) { cb.disabled = false; cb.checked = cb.dataset.auto !== '0'; }
              if (hint) hint.style.display = 'none';
              if (lb) { lb.style.opacity = ''; lb.style.cursor = 'pointer'; }
            }
          }
          return tot;
        }
        h.addEventListener('input', recalc);
        var cb0 = h.querySelector('#fiStock');
        if (cb0) cb0.addEventListener('change', function () { cb0.dataset.auto = cb0.checked ? '1' : '0'; });
        var add = h.querySelector('#fiAdd');
        if (add) add.onclick = function () {
          var tb = h.querySelector('#fiLines');
          if (tb) { tb.insertAdjacentHTML('beforeend', lineRow()); recalc(); }
        };
        h.addEventListener('click', function (ev) {
          var d = ev.target && ev.target.closest ? ev.target.closest('[data-fdel]') : null;
          if (!d) return;
          var tr = d.closest('[data-fl]');
          var all = h.querySelectorAll('[data-fl]');
          if (tr && all.length > 1) { tr.remove(); recalc(); }
        });
        recalc();
      },
      onOk: function (h) {
        var lines = [];
        h.querySelectorAll('[data-fl]').forEach(function (tr) {
          lines.push({
            name: String((tr.querySelector('[data-fn]') || {}).value || '').trim(),
            qty: String((tr.querySelector('[data-fq]') || {}).value || ''),
            price: String((tr.querySelector('[data-fp]') || {}).value || '')
          });
        });
        var r = postFreeInvoice({
          supplierId: (h.querySelector('#fiSup') || {}).value,
          no: (h.querySelector('#fiNo') || {}).value,
          issued: (h.querySelector('#fiDate') || {}).value,
          due: (h.querySelector('#fiDue') || {}).value,
          lines: lines,
          amount: (h.querySelector('#fiLump') || {}).value,
          addStock: !!(h.querySelector('#fiStock') || {}).checked
        });
        if (!r.ok) {
          var w = h.querySelector('#fiWarn');
          if (w) w.innerHTML = '<span class="tag bad">' + esc(r.msg) + '</span>';
          return false;
        }
        window.__qarar2.go('purchasing');
        return true;
      }
    });
  }

  /* استلام كامل أو جزئي + تكاليف إضافية موزعة على تكلفة القطعة */
  function receive(poId, linesIn, extras) {
    if (window.QPeriod) { var _gp3 = window.QPeriod.guardDate(today(), 'استلام'); if (!_gp3.ok) return _gp3; }
    var p = load(), po = poOf(p, poId);
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي' };
    var ls = poLines(p, po), got = [];
    for (var i = 0; i < (linesIn || []).length; i++) {
      var l = linesIn[i], q = num(l.qty);
      if (!(q > 0)) continue;
      var line = ls.filter(function (x) { return x.name === l.name; })[0];
      if (!line) return { ok: false, msg: 'صنف مش في الأمر: ' + l.name };
      if (q > line.remaining + 1e-9) return { ok: false, msg: 'الكمية أكبر من المتبقي في الأمر: ' + line.name + ' (متبقي ' + fmt(line.remaining) + ')' };
      got.push({ name: l.name, qty: q, cost: line.cost });
    }
    if (!got.length) return { ok: false, msg: 'اكتب كمية مستلمة في سطر واحد على الأقل' };
    var value = got.reduce(function (a, l) { return a + l.qty * l.cost; }, 0);
    var ex = (extras || []).filter(function (e) { return num(e.amount) > 0; }).map(function (e) { return { kind: e.kind || 'أخرى', amount: num(e.amount) }; });
    var exTotal = ex.reduce(function (a, e) { return a + e.amount; }, 0);
    var recLines = got.map(function (l) {
      var share = value > 0 ? exTotal * ((l.qty * l.cost) / value) : 0;
      return { name: l.name, qty: l.qty, cost: l.cost, landed: Math.round((l.cost + (share / l.qty)) * 100) / 100 };
    });
    var _st3 = window.QPeriod ? window.QPeriod.nowStamp() : { iso: new Date().toISOString(), suspect: false };
    var rec = { id: uid('RC'), no: 'RC-' + (1001 + p.receipts.length), poId: po.id, supplierId: po.supplierId,
      date: today(), enteredAt: _st3.iso, clockSuspect: _st3.suspect, lines: recLines, extras: ex, extraTotal: exTotal, cancelled: null };
    p.receipts.push(rec); po.receipts.push(rec.id);
    recLines.forEach(function (l) { stockAdd(l.name, l.qty, l.landed); });
    var sum = poSummary(p, po);
    po.status = sum.remaining > 0 ? 'مستلم جزئي' : (sum.toInvoice > 0 ? 'مستلم' : po.status);
    po.receivedAt = new Date().toISOString();
    save(p);
    return { ok: true, receipt: rec, remaining: sum.remaining };
  }

  /* فاتورة المورد: مطابقة ثلاثية إجبارية قبل الاعتماد */
  function postInvoice(poId, o) {
    if (window.QSec) { var _g1 = window.QSec.guard('purchase', 'اعتماد فاتورة مورد'); if (!_g1.ok) return _g1; }
    var p = load(), po = poOf(p, poId);
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي' };
    var no = String((o && o.no) || '').trim();
    if (!no) return { ok: false, msg: 'رقم فاتورة المورد مطلوب' };
    var dup = p.invoices.filter(function (x) { return x.supplierId === po.supplierId && !x.cancelled && String(x.no).trim() === no; })[0];
    if (dup) return { ok: false, msg: 'رقم الفاتورة ' + no + ' مسجل قبل كده لنفس المورد (' + arD(dup.issued) + ')' };
    var issued = (o && o.issued) || today();
    if (window.QPeriod) { var _gp = window.QPeriod.guardDate(issued, 'فاتورة المورد'); if (!_gp.ok) return _gp; }
    var ls = poLines(p, po), invLines = [], qtyVar = [], priceVar = [];
    for (var i = 0; i < ((o && o.lines) || []).length; i++) {
      var l = o.lines[i], q = num(l.qty), price = num(l.price);
      if (!(q > 0)) continue;
      var line = ls.filter(function (x) { return x.name === l.name; })[0];
      if (!line) return { ok: false, msg: 'صنف مش في الأمر: ' + l.name };
      if (q > line.toInvoice + 1e-9) return { ok: false, msg: 'فاتورة ' + l.name + ' بـ ' + fmt(q) + ' والمستلم غير المفوتر ' + fmt(line.toInvoice) + ' — مينفعش نعتمد أكتر من المستلم' };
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
      note: 'فاتورة أمر ' + po.no, cancelled: null,
      match: { qtyVar: qtyVar.length, priceVar: priceVar.length, confirmed: !!(qtyVar.length || priceVar.length), detail: { qtyVar: qtyVar, priceVar: priceVar } } };
    p.invoices.push(inv); po.invoiceId = inv.id;
    var sum = poSummary(p, po);
    po.status = sum.toInvoice > 0 ? 'مستلم' : 'مفوتر';
    if (sum.remaining > 0) po.status = 'مستلم جزئي';
    save(p);
    return { ok: true, invoice: inv, amount: amount, due: inv.due };
  }

  function paySupplier(sid, amount, method, allocs, opts) {
    if (window.QSec) { var _g2 = window.QSec.guard('purchase', 'تسجيل دفعة لمورد'); if (!_g2.ok) return _g2; }
    if (window.QPeriod) { var _gp2 = window.QPeriod.guardDate(today(), 'دفعة'); if (!_gp2.ok) return _gp2; }
    var p = load(), amt = num(amount);
    if (!(amt > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var allocations = [];
    if (allocs == null) {
      var left = amt;
      p.invoices.filter(function (x) { return x.supplierId === sid && invoiceOpen(p, x) > 0; })
        .sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); })
        .forEach(function (x) { if (left <= 0) return; var use = Math.min(invoiceOpen(p, x), left); allocations.push({ invoiceId: x.id, amount: use }); left -= use; });
    } else {
      var used = 0;
      allocs.forEach(function (a) {
        var inv = invOf(p, a.invoiceId); if (!inv) return;
        var want = Math.min(num(a.amount), invoiceOpen(p, inv));
        if (want <= 0) return;
        allocations.push({ invoiceId: a.invoiceId, amount: want }); used += want;
      });
      if (used > amt + 1e-9) return { ok: false, msg: 'التوزيع أكبر من قيمة الدفعة' };
    }
    var _st2 = window.QPeriod ? window.QPeriod.nowStamp() : { iso: new Date().toISOString(), suspect: false };
    var pay = { id: uid('PY'), supplierId: sid, amount: amt, ts: _st2.iso, enteredAt: _st2.iso, clockSuspect: _st2.suspect, method: method || 'كاش', allocations: allocations, cancelled: null,
      /* من أنهي شاشة اتسجلت الدفعة — عشان السجل يقول المصدر الحقيقي مش مصدر مشترك */
      src: (opts && opts.src === 'pro') ? 'pro' : 'ledger' };
    /* الفلوس لازم تتحرك في الخزنة وفي حساب المورد مع بعض — بنسجل من نفس دالة CRM
       (قيد واحد + حركة خزنة واحدة بتاج suppay-، درج للكاش وبنك لغير الكاش).
       الحركة القديمة كانت كاش بس، ومن غير تاج ولا قيد — اتشالت عشان مايبقاش فيه حركتين لنفس الدفعة. */
    var posted = { ok: true };
    if (window.QCRM && window.QCRM.supplierPay) {
      var _s = sup(p, sid);
      var _note = ((opts && opts.src === 'pro') ? 'دفعة مشتريات برو' : 'دفعة دفتر الموردين') + (allocations.length ? ' — على ' + allocations.length + ' فاتورة' : ' — دفعة مقدمة');
      var _src = (opts && opts.src === 'pro') ? 'pp-' : 'pu-';
      var _base = _src + sid + '-' + amt + '-' + today() + '-' + (method || 'كاش');
      posted = window.QCRM.supplierPay({ partyId: sid, name: _s ? _s.name : '', amount: amt, method: method || 'كاش',
        date: today(), note: _note, idem: _base });
      if (posted && posted.duplicate) {
        if (!(opts && opts.second)) return { ok: false, dup: true, msg: 'الدفعة دي مسجلة بالفعل — محتاجة تأكيد' };
        posted = window.QCRM.supplierPay({ partyId: sid, name: _s ? _s.name : '', amount: amt, method: method || 'كاش',
          date: today(), note: _note, idem: _base + '-x' + Date.now() });
      }
    }
    if (!posted || !posted.ok) return { ok: false, msg: (posted && posted.msg) || 'الخزنة رفضت الحركة — الدفعة ماتسجلتش' };
    pay.crmId = (posted.move && posted.move.id) || '';
    p.payments.push(pay); save(p);
    var allocated = allocations.reduce(function (a, x) { return a + x.amount; }, 0);
    return { ok: true, payment: pay, allocated: allocated, advance: amt - allocated };
  }

  function returnGoods(invoiceId, linesIn, reason) {
    if (window.QSec) { var _g3 = window.QSec.guard('purchase', 'تسجيل مرتجع'); if (!_g3.ok) return _g3; }
    if (window.QPeriod) { var _gp4 = window.QPeriod.guardDate(today(), 'مرتجع'); if (!_gp4.ok) return _gp4; }
    var p = load(), inv = invOf(p, invoiceId);
    if (!inv || inv.cancelled) return { ok: false, msg: 'الفاتورة مش موجودة' };
    var out = [];
    for (var i = 0; i < (linesIn || []).length; i++) {
      var l = linesIn[i], q = num(l.qty);
      if (!(q > 0)) continue;
      var il = inv.lines.filter(function (x) { return x.name === l.name; })[0];
      if (!il) return { ok: false, msg: 'الصنف مش في الفاتورة: ' + l.name };
      var avail = num(il.qty) - returnedQty(p, inv.id, l.name);
      if (q > avail + 1e-9) return { ok: false, msg: 'المرتجع أكبر من المتاح في الفاتورة: ' + l.name + ' (متاح ' + fmt(avail) + ')' };
      out.push({ name: l.name, qty: q, price: num(il.price) });
    }
    if (!out.length) return { ok: false, msg: 'اكتب كمية مرتجعة في سطر واحد على الأقل' };
    var amount = out.reduce(function (a, l) { return a + l.qty * l.price; }, 0);
    var cn = { id: uid('CN'), no: 'CN-' + (1001 + p.creditNotes.length), supplierId: inv.supplierId, invoiceId: inv.id,
      amount: amount, date: today(), lines: out, reason: String(reason || '').trim() || 'مرتجع للمورد', cancelled: null };
    p.creditNotes.push(cn);
    out.forEach(function (l) { stockRemove(l.name, l.qty); });
    save(p);
    return { ok: true, creditNote: cn, amount: amount };
  }

  function cancelDoc(type, id, reason) {
    if (window.QSec) { var _g4 = window.QSec.guard('cancel', 'إلغاء مستند'); if (!_g4.ok) return _g4; }
    var p = load(), at = today(), why = String(reason || '').trim() || 'بدون سبب مكتوب';
    if (type === 'invoice') {
      var inv = invOf(p, id); if (!inv || inv.cancelled) return { ok: false };
      if (paidOn(p, inv.id) > 0) return { ok: false, msg: 'الفاتورة عليها دفعات — الغي الدفعات الأول أو اعمل مرتجع' };
      if (creditedOn(p, inv.id) > 0) return { ok: false, msg: 'الفاتورة عليها إشعار دائن — الغيه الأول' };
      inv.cancelled = { at: at, reason: why };
      var po = poOf(p, inv.poId); if (po) { po.invoiceId = null; var s = poSummary(p, po); po.status = s.remaining > 0 ? 'مستلم جزئي' : 'مستلم'; }
    } else if (type === 'payment') {
      var pay = p.payments.filter(function (x) { return x.id === id; })[0]; if (!pay || pay.cancelled) return { ok: false };
      pay.cancelled = { at: at, reason: why };
    } else if (type === 'credit') {
      var cn = p.creditNotes.filter(function (x) { return x.id === id; })[0]; if (!cn || cn.cancelled) return { ok: false };
      cn.cancelled = { at: at, reason: why };
      cn.lines.forEach(function (l) { stockAdd(l.name, num(l.qty), num(l.price)); });
    } else if (type === 'po') {
      var p2 = poOf(p, id); if (!p2 || p2.cancelled) return { ok: false };
      var sum = poSummary(p, p2);
      if (sum.received > 0) return { ok: false, msg: 'الأمر عليه استلام — اعمل مرتجع أو الغي الفاتورة الأول' };
      p2.cancelled = { at: at, reason: why }; p2.status = 'ملغي';
    } else if (type === 'receipt') {
      var rc = p.receipts.filter(function (x) { return x.id === id; })[0]; if (!rc || rc.cancelled) return { ok: false };
      rc.cancelled = { at: at, reason: why };
      rc.lines.forEach(function (l) { stockRemove(l.name, num(l.qty)); });
    } else return { ok: false };
    save(p);
    return { ok: true };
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
      '<button class="btn sm no-print" id="stmtCopy">نسخ كنص</button>' +
      '<button class="btn sm no-print" id="stmtPrint">طباعة</button>' +
      '<button class="btn sm no-print" id="stmtBack">رجوع</button></div>' +
      '<div style="padding:16px 18px">' +
      '<div class="print-only" style="margin-bottom:10px"><b>كشف حساب مورد — ' + esc(s ? s.name : '') + '</b><div style="font-size:11px;color:#444">تاريخ الطباعة: ' + esc(arD(today())) + '</div></div>' +
      '<div style="display:flex;gap:22px;flex-wrap:wrap;margin-bottom:12px;font-size:12.5px;color:var(--text-2)">' +
      '<div>مدة الائتمان: <b style="color:var(--text)">' + fmt(s ? s.creditDays : 0) + ' يوم</b></div>' +
      '<div>رصيد أول المدة: <b style="color:var(--text)">' + money(L.opening) + '</b></div>' +
      '<div>المستحق الحالي: <b style="color:var(--text)">' + money(debtOf(p, sid)) + '</b></div>' +
      '<div>دفعة مقدمة عند المورد: <b style="color:var(--success-text)">' + money(adv) + '</b></div>' +
      '<div>الصافي: <b style="color:var(--text)">' + money(Math.max(0, L.closing)) + '</b></div></div>' +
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

    var supRows = supList(p).map(function (s) {
      var d = debtOf(p, s.id), a = advanceOf(p, s.id);
      return '<tr><td><b>' + esc(s.name) + '</b></td><td style="white-space:nowrap"><span class="num">' + fmt(s.creditDays) + '</span> يوم</td>' +
        '<td class="num">' + money(s.opening) + '</td>' +
        '<td class="num" style="color:' + (d > 0 ? 'var(--danger-text)' : 'var(--text-2)') + '">' + money(d) + '</td>' +
        '<td class="num" style="color:' + (a > 0 ? 'var(--success-text)' : 'var(--text-3)') + '">' + money(a) + '</td>' +
        /* الصافي ما ينفعش يطلع سالب: لو الدفعة المقدمة أكبر من المستحق، المستحق صفر
           والمقدمة بتتعرض في عمودها وفي الكارت فوق. */
        '<td class="num" style="font-weight:700">' + money(Math.max(0, Math.round((d - a) * 100) / 100)) + '</td>' +
        '<td style="white-space:nowrap"><button class="btn sm" data-stmt="' + esc(s.id) + '">كشف حساب</button> ' +
        '<button class="btn sm" data-pay="' + esc(s.id) + '">دفعة</button> ' +
        '<button class="btn sm ghost" data-ret="' + esc(s.id) + '">مرتجع</button></td></tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--text-2)">مفيش موردين.</td></tr>';

    var pendingInv = p.pos.filter(function (po) { return !po.cancelled && poSummary(p, po).toInvoice > 0; });
    var invAddBtn = '<button class="btn sm primary" id="invAdd">فاتورة مورد</button>' +
      '<button class="btn sm" id="invFree">فاتورة مورد — من غير أمر شراء</button>' +
      (pendingInv.length ? '' : '<span class="tag">مفيش استلام غير مفوتر</span>');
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

    var opts = supList(p).map(function (s) { return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>'; }).join('');
    var agRows = Object.keys(ag).map(function (k) {
      var tone = k === '61+' ? 'var(--danger-text)' : (k === 'مستحق' ? 'var(--text-2)' : 'var(--text)');
      return '<tr><td style="color:var(--text-2)">' + esc(k) + '</td><td class="num" style="color:' + tone + '">' + money(ag[k]) + '</td></tr>';
    }).join('');

    return head('دفتر الموردين', 'أمر شراء ← استلام (كامل أو جزئي) ← فاتورة ← دفتر حركة لكل مورد. الأعمار بتتحسب من الاستحقاق، والاستحقاق تاريخ الفاتورة زائد مدة الائتمان.',
      '',
      '<span class="chip">' + fmt(supList(p).length) + ' مورد</span><span class="chip">' + fmt(p.pos.length) + ' أمر</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مستحق للموردين', money(tot), 'الفواتير المفتوحة والأرصدة الافتتاحية', 'red') +
      kpi('دفعات مقدمة عند الموردين', money(adv), 'حق لك — مش دين عليك', 'green') +
      kpi('مستحق خلال 7 أيام', money(soon), 'فواتير استحقاقها قريب', 'gold') +
      kpi('متأخر 61+ يوم', money(ag['61+'] || 0), 'أقدم من شهرين', (ag['61+'] ? 'red' : 'green')) + '</div>' +

      (alerts.length ? '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>مطابقة ثلاثية · أمر ← استلام ← فاتورة</h2>' +
        '<div class="spacer"></div><span class="tag warn">' + fmt(alerts.length) + ' ملاحظة</span></div>' +
        '<div style="padding:4px 18px 12px">' + alerts.join('') + '</div></div>' : '') +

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
      invAddBtn +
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
        var res = receive(poId, lines, extras);
        if (!res.ok) { api.msg(res.msg, true); return false; }
        /* الاستلام لوحده مش بيسجل مستحق — بنفتح فاتورة المورد على نفس الأمر فورًا */
        setTimeout(function () {
          try { invoiceModal(poId); } catch (e) { window.__qarar2.go('purchasing'); }
        }, 120);
        return true;
      }
    });
  }

  function invoiceModal(poId) {
    var p = load(), po = poOf(p, poId); if (!po) return;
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
          confirm: h.querySelector('#ivConf').checked
        });
        if (!res.ok) { api.msg(res.msg, true); return false; }
        window.__qarar2.go('purchasing');
      }
    });
  }

  /* تأكيد جوه النافذة نفسها بدل نافذة المتصفح: المتصفح بيلغي confirm في حالات كتير
     (والتاجر مش بيلاقي زرار) فيبقى مش قادر يسجل دفعة تانية بنفس القيمة خالص. */
  function askIn(root, msg, okText, onYes) {
    var card = (root && root.querySelector && root.querySelector('.qm-body')) || root;
    if (!card) return;
    var old = card.querySelector('#qmAskBar');
    if (old && old.parentNode) old.parentNode.removeChild(old);
    var bar = document.createElement('div');
    bar.id = 'qmAskBar';
    bar.style.cssText = 'margin-top:12px;padding:10px 12px;border:1px solid #e2d6c6;border-radius:10px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;background:#fffdf8';
    bar.innerHTML = '<div style="flex:1 1 180px;font-size:12.5px;line-height:1.7;color:var(--text-2)">' + msg + '</div>' +
      '<button type="button" class="btn sm primary" id="qmAskYes">' + okText + '</button>' +
      '<button type="button" class="btn sm ghost" id="qmAskNo">إلغاء</button>';
    card.appendChild(bar);
    bar.querySelector('#qmAskYes').onclick = function () { if (bar.parentNode) bar.parentNode.removeChild(bar); onYes(); };
    bar.querySelector('#qmAskNo').onclick = function () { if (bar.parentNode) bar.parentNode.removeChild(bar); };
    try { bar.scrollIntoView({ block: 'center' }); } catch (e) {}
  }

  function payModal(sid) {
    var p = load(), s = sup(p, sid); if (!s) return;
    var invs = p.invoices.filter(function (x) { return x.supplierId === sid && invoiceOpen(p, x) > 0; })
      .sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); });
    /* الحوار بيحسب من نفس مصدر الحفظ: المستحق = رصيد افتتاحي + فواتير مفتوحة.
       قبل كده كان بيبص على الفواتير بس، فمورد عنده رصيد افتتاحي كان الحوار يقول له
       «الدفعة كلها هتتسجل مقدمة» وهي أصلًا بتتخصم من المستحق. */
    var payableNow = debtOf(p, sid);
    var openRow = calc(p, sid).rows.filter(function (r) { return r.kind === 'opening'; })[0];
    var openingOpen = openRow ? Math.max(0, num(openRow.open)) : 0;
    var invNote = !invs.length
      ? (payableNow > 0.004
        ? '<div class="qm-note">مفيش فواتير مفتوحة، بس فيه مستحق ' + money(payableNow) + (openingOpen > 0.004 ? ' (رصيد افتتاحي ' + money(openingOpen) + ')' : '') + ' — الدفعة هتتخصم من المستحق، والزيادة بس تبقى مقدمة.</div>'
        : '<div class="qm-note">مفيش مستحق على المورد ده — الدفعة كلها هتتسجل مقدمة عند المورد.</div>')
      : '';
    var rows = invs.map(function (x, i) {
      return '<tr><td class="num">' + esc(x.no) + '</td><td style="white-space:nowrap">' + esc(arD(x.due)) + '</td>' +
        '<td class="num">' + money(invoiceOpen(p, x)) + '</td>' +
        '<td style="width:110px"><input class="input num" data-al="' + i + '" data-inv="' + esc(x.id) + '" inputmode="decimal" value="0"></td></tr>';
    }).join('');
    window.QUI.modal({
      title: 'دفعة لمورد · ' + esc(s.name),
      sub: 'التوزيع على فواتير بعينها — اللي يفضل بيتخصم من المستحق (رصيد افتتاحي أو فواتير)، والزيادة بس بتتسجل دفعة مقدمة (حق لك عند المورد).',
      okText: 'سجّل الدفعة',
      body: '<div class="qm-row" style="grid-template-columns:1fr 1fr 1.4fr">' +
        '<div><span class="qm-lbl">قيمة الدفعة</span><input class="input num" id="pyAmt" inputmode="decimal" placeholder="0"></div>' +
        '<div><span class="qm-lbl">طريقة الدفع</span><select class="input" id="pyMethod"><option>كاش</option><option>تحويل</option><option>شيك</option></select></div>' +
        '<div><span class="qm-lbl">المستحق الحالي</span><div class="qm-note" style="padding:7px 10px">' + money(debtOf(p, sid)) + ' · دفعة مقدمة موجودة ' + money(advanceOf(p, sid)) + '</div></div></div>' +
        '<div style="display:flex;align-items:center;gap:10px;margin:14px 0 8px"><div class="fl" style="margin:0">توزيع الدفعة على الفواتير</div>' +
        '<button class="btn sm ghost" id="pyAuto">وزّع على الأقدم</button></div>' +
        (invs.length ? '<table><thead><tr><th>الفاتورة</th><th>الاستحقاق</th><th>المفتوح</th><th>المخصص</th></tr></thead><tbody>' + rows + '</tbody></table>'
          : invNote) +
        '<div class="qm-total"><span>مخصص على فواتير</span><b id="pyAlloc">' + money(0) + '</b></div>' +
        '<div class="qm-total" style="border-top:0;padding-top:2px"><span>هيتخصم من المستحق</span><b id="pyDue">' + money(0) + '</b></div>' +
        '<div class="qm-total" style="border-top:0;padding-top:2px"><span>الباقي دفعة مقدمة</span><b id="pyAdv">' + money(0) + '</b></div>',
      onMount: function (h) {
        function upd() {
          var amt = num(h.querySelector('#pyAmt').value), used = 0;
          h.querySelectorAll('[data-al]').forEach(function (i) { used += num(i.value); });
          var rest = Math.max(0, Math.round((amt - used) * 100) / 100);
          /* الباقي بيتخصم من المستحق الأول (الافتتاحي والفواتير)، والزيادة بس مقدمة */
          var dueCut = Math.min(rest, Math.max(0, Math.round((payableNow - used) * 100) / 100));
          var adv = Math.max(0, Math.round((amt - payableNow) * 100) / 100);
          h.querySelector('#pyAlloc').textContent = money(used);
          var dueEl = h.querySelector('#pyDue');
          if (dueEl) dueEl.textContent = money(dueCut);
          h.querySelector('#pyAdv').textContent = money(adv);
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
        var amtV = h.querySelector('#pyAmt').value, mthV = h.querySelector('#pyMethod').value;
        var res = paySupplier(sid, amtV, mthV, allocs);
        if (res && res.dup) {
          /* نافذة المتصفح بتتلغي في حالات كتير — بنسأل جوه النافذة بزرارين */
          askIn(h, 'نفس الدفعة (' + money(num(amtV)) + ') مسجلة قبل كده بنفس الطريقة واليوم. لو ده قسط تاني بنفس القيمة، سجّله لوحده.',
            'دي دفعة تانية', function () {
              var r2 = paySupplier(sid, amtV, mthV, allocs, { second: true });
              if (!r2 || !r2.ok) { api.msg((r2 && r2.msg) || 'الدفعة ماتسجلتش', true); return; }
              api.close(); window.__qarar2.go('purchasing');
            });
          return false;
        }
        if (!res.ok) { api.msg(res.msg, true); return false; }
        window.__qarar2.go('purchasing');
      }
    });
  }

  function returnModal(sid) {
    var p = load(), s = sup(p, sid); if (!s) return;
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
        var res = returnGoods(inv, lines, h.querySelector('#rtWhy').value);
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
  /* الأرقام (الكارت والجدول) بتتحسب من نفس اللقطة، بس البيانات ممكن تكون لسه بتوصل
     (دفعات ملف المورد جاية من مزامنة). بنعمل لحد ٣ مراجعات سريعة: لو الرقم اتغير
     والشاشة لسه مفتوحة، نعيد الرسم مرة واحدة بدل ما التاجر يشوف رقم قديم. */
  var _settleBusy = false;
  function settleCheck() {
    if (_settleBusy) return;
    _settleBusy = true;
    function sig() {
      invalidate();
      var p = load();
      return totalPayable(p) + '|' + totalAdvances(p);
    }
    var s0 = sig(), tries = 0;
    var tick = function () {
      tries++;
      try {
        if (!document.getElementById('invFree')) { _settleBusy = false; return; }
        if (sig() !== s0) {
          _settleBusy = false;
          if (window.__qarar2 && window.__qarar2.go) window.__qarar2.go('purchasing');
          return;
        }
      } catch (e) { _settleBusy = false; return; }
      if (tries < 3) setTimeout(tick, 2000 + tries * 2000); else _settleBusy = false;
    };
    setTimeout(tick, 2000);
  }

  function bind() {
    var A = $('poAdd');
    if (A) A.onclick = function () {
      var r = createPO($('poSp').value, $('poItem').value, $('poQty').value, $('poCost').value);
      if (!r.ok) { $('poMsg').textContent = r.msg; return; }
      window.__qarar2.go('purchasing');
    };
    var N = $('nsAdd');
    if (N) N.onclick = function () {
      var r = addSupplier($('nsName').value, $('nsLead').value, $('nsCredit').value, $('nsOpen').value);
      if (!r.ok) { $('nsMsg').textContent = r.msg; return; }
      window.__qarar2.go('purchasing');
    };
    document.querySelectorAll('[data-recv]').forEach(function (b) { b.onclick = function () { receiptModal(this.getAttribute('data-recv')); }; });
    document.querySelectorAll('[data-inv]').forEach(function (b) { b.onclick = function () { invoiceModal(this.getAttribute('data-inv')); }; });
    var invFree = $('invFree');
    if (invFree) invFree.onclick = function () { freeInvoiceModal(); };
    var invAdd = $('invAdd');
    if (invAdd) invAdd.onclick = function () {
      var p = load();
      var ready = p.pos.filter(function (po) { return !po.cancelled && poSummary(p, po).toInvoice > 0; });
      if (!ready.length) {
        if (window.QUI && window.QUI.modal) {
          window.QUI.modal({ title: 'فاتورة مورد', sub: 'الفاتورة بتتسجل من الاستلام', okText: 'تمام',
            body: '<div style="font-size:13px;line-height:1.9;color:var(--text-2)">مفيش استلامات مستنية فاتورة. الدورة: <b>أمر شراء</b> ← <b>استلام</b> ← <b>فاتورة المورد</b> (بتتفتح لوحدها بعد الاستلام).<br>لو المورد باعلك بضاعة على طول من غير أمر شراء، اعمل أمر شراء بسطر واحد بنفس الكمية واستلمه — وساعتها الفاتورة والمستحق بيتسجلوا.</div>' });
        }
        return;
      }
      invoiceModal(ready[0].id);
    };
    document.querySelectorAll('[data-pay]').forEach(function (b) { b.onclick = function () { payModal(this.getAttribute('data-pay')); }; });
    document.querySelectorAll('[data-ret]').forEach(function (b) { b.onclick = function () { returnModal(this.getAttribute('data-ret')); }; });
    document.querySelectorAll('[data-stmt]').forEach(function (b) {
      b.onclick = function () { st.supplier = this.getAttribute('data-stmt'); window.__qarar2.go('purchasing'); };
    });
    document.querySelectorAll('[data-cancel]').forEach(function (b) {
      b.onclick = function () { var v = this.getAttribute('data-cancel').split(':'); cancelModal(v[0], v[1]); };
    });
    var back = $('stmtBack') || $('stmtBack2');
    if (back) back.onclick = function () { st.supplier = null; window.__qarar2.go('purchasing'); };
    var pr = $('stmtPrint');
    if (pr) pr.onclick = function () { window.QUI.print($('purchStmt')); };
    var cp = $('stmtCopy');
    if (cp) cp.onclick = function () {
      var p = load(), s = sup(p, st.supplier), L = ledger(p, st.supplier);
      var t = 'كشف حساب — ' + (s ? s.name : '') + '\n' + 'رصيد أول: ' + money(L.opening) + '\n';
      L.rows.forEach(function (r) { t += arD(r.date) + ' · ' + r.doc + (r.desc ? ' · ' + r.desc : '') + ' · ' + (num(r.credit) ? '+' + money(r.credit) : '-' + money(r.debit)) + ' · الرصيد ' + money(r.balance) + '\n'; });
      t += 'رصيد آخر: ' + money(L.closing);
      try { navigator.clipboard.writeText(t); cp.textContent = 'اتنسخ'; } catch (e) { cp.textContent = 'مش متاح'; }
    };
    settleCheck();
  }

  window.QPurchasing = {
    render: view, bind: bind, load: load, save: save, addSupplier: addSupplier, createPO: createPO,
    postFreeInvoice: postFreeInvoice, freeInvoiceModal: freeInvoiceModal,
    receive: receive, postInvoice: postInvoice, paySupplier: paySupplier, returnGoods: returnGoods, cancelDoc: cancelDoc,
    debtOf: debtOf, advanceOf: advanceOf, netOf: netOf, totalPayable: totalPayable, totalAdvances: totalAdvances,
    aging: aging, ledger: ledger, poLines: poLines, poSummary: poSummary, threeWay: threeWay, invoiceOpen: invoiceOpen,
    supplierBalance: function (p, id) { return netOf(p || load(), id); },
    supplierLedger: supplierLedger, hasBook: hasBook, ensureSupplier: ensureSupplier, supList: supList,
    paymentFeed: paymentFeed, invalidate: invalidate,
    openStatement: function (sid) { st.supplier = sid; if (window.__qarar2) window.__qarar2.go('purchasing'); }
  };
})();
