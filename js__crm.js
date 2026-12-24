/* QARAR — وحدة العملاء والموردين (CRM)
   ملف واحد مستقل: بيقرا بيانات التطبيق الموجودة (D.customers / D.suppliers / D.orders)
   وبيحفظ اللي مش موجود في المستند (تليفون، عنوان، ملاحظات، سعر خاص، كشف حساب، أوامر شراء)
   في مفتاح واحد في المخزن: crm.v1 — ومش بيلمس أي مفتاح تاني.

   قواعد ثابتة:
   - مفيش مكتبات خارجية، ولا طلبات شبكة. الواجهة عربي RTL بس، وبتشتغل على الموبايل.
   - أي كتابة بترجع {ok:false} لو الحفظ فشل — مفيش نجاح كداب.
   - الرصيد في كشف الحساب = افتتاحي + اللي عليه (طلبات آجلة/تسويات) − اللي دفعه.
     والطلبات المدفوعة في التطبيق مش داخلة الكشف (خلصت من أول يوم) — عشان مايتحسبش مرتين.
*/
(function () {
  'use strict';

  var KEY = 'crm.v1';
  var TAGS = ['عادي', 'دائم', 'مشكلة'];
  var TERMS = ['كاش', 'دفعة مقدمة', '٣٠ يوم', '٤٥ يوم', '٦٠ يوم'];
  var METHODS = ['كاش', 'فودافون كاش', 'تحويل بنكي', 'شيك'];

  /* ============================ أدوات ============================ */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) {
    var n = Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) {
    var v = Math.round(n || 0);
    return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج';
  }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function nowIso() { return new Date().toISOString(); }
  function today() {
    try { if (window.QDay && window.QDay.iso) return window.QDay.iso(); } catch (e) {}
    return new Date().toISOString().slice(0, 10);
  }
  function arD(v) {
    if (!v) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(v); } catch (e) {}
    return String(v);
  }
  /* أرقام عربية وإنجليزية لنفس القيمة */
  function digits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 1776); });
  }
  /* تطبيع للبحث: تشكيل، همزات، تاء مربوطة، ياء، مسافات */
  function norm(s) {
    return digits(String(s == null ? '' : s))
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function me() {
    try { if (window.QSec && window.QSec.me) return window.QSec.me() || { name: '' }; } catch (e) {}
    return { name: '' };
  }
  function can(perm) {
    try { if (window.QSec && window.QSec.can) return !!window.QSec.can(perm); } catch (e) {}
    return true;
  }
  function deny(perm, what) {
    if (can(perm)) return '';
    return 'مش مسموح — ' + what + ' محتاجة صلاحية من المالك.';
  }
  function audit(text, detail) {
    try { if (window.QSec && window.QSec.audit) window.QSec.audit(text, { module: 'crm', detail: detail || '' }); } catch (e) {}
  }
  function toast(msg) {
    try { if (window.QUI && window.QUI.toast) { window.QUI.toast(msg); return; } } catch (e) {}
    try { if (window.console) console.log(msg); } catch (e2) {}
  }
  function pad(n, w) {
    var s = String(n);
    while (s.length < w) s = '0' + s;
    return s;
  }
  function same(a, b) { return String(a == null ? '' : a) === String(b == null ? '' : b); }

  /* ============================ التخزين ============================ */
  function blank() {
    return { v: 1, customers: {}, suppliers: {}, ledger: [], pos: [], seq: { cu: 300, sp: 200, po: 0 }, at: nowIso() };
  }
  function readRaw() {
    try {
      if (window.QStore && window.QStore.kv) {
        var v = window.QStore.kv(KEY);
        if (v && typeof v === 'object') return v;
      }
    } catch (e) {}
    try {
      var s = window.localStorage.getItem('qarar2.kv.' + KEY);
      return s ? JSON.parse(s) : null;
    } catch (e2) { return null; }
  }
  function writeRaw(d) {
    d.at = nowIso();
    try {
      if (window.QStore && window.QStore.setKv) return window.QStore.setKv(KEY, d) !== false;
    } catch (e) {}
    try { window.localStorage.setItem('qarar2.kv.' + KEY, JSON.stringify(d)); return true; } catch (e2) { return false; }
  }
  function db() {
    var d = readRaw();
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = blank();
    if (!d.customers || typeof d.customers !== 'object' || Array.isArray(d.customers)) d.customers = {};
    if (!d.suppliers || typeof d.suppliers !== 'object' || Array.isArray(d.suppliers)) d.suppliers = {};
    if (!Array.isArray(d.ledger)) d.ledger = [];
    if (!Array.isArray(d.pos)) d.pos = [];
    if (!d.seq || typeof d.seq !== 'object') d.seq = { cu: 300, sp: 200, po: 0 };
    return d;
  }
  function commit(d) {
    if (writeRaw(d)) return true;
    toast('الحفظ على الجهاز فشل — التغيير ما اتحفظش');
    return false;
  }
  var SAVE_FAIL = 'الحفظ على الجهاز فشل — فضّي شوية مساحة وجرّب تاني';

  /* ============================ المستند الأساسي ============================ */
  function doc() {
    try { if (window.QD && window.QD.load) return window.QD.load() || {}; } catch (e) {}
    return {};
  }
  function docSave(D) {
    try { if (window.QD && window.QD.save) return window.QD.save(D) !== false; } catch (e) {}
    return false;
  }
  function docList(D, k) { var a = D && D[k]; return Array.isArray(a) ? a : []; }
  function docCustomer(id) {
    var D = doc(), a = docList(D, 'customers');
    for (var i = 0; i < a.length; i++) if (same(a[i].id, id)) return a[i];
    return null;
  }
  function docSupplier(id) {
    var D = doc(), a = docList(D, 'suppliers');
    for (var i = 0; i < a.length; i++) if (same(a[i].id, id)) return a[i];
    return null;
  }

  /* ============================ بناء الملفات ============================ */
  function ordersOf(D, name) {
    var n = String(name || '');
    return docList(D, 'orders').filter(function (o) { return same(o.customer, n); });
  }
  function ledgerOf(d, party, id) {
    return d.ledger.filter(function (e) { return e.party === party && same(e.partyId, id); });
  }
  function earliest(list, field) {
    var best = '';
    list.forEach(function (x) { var v = String(x[field] || ''); if (v && (!best || v < best)) best = v; });
    return best;
  }
  function latest(list, field) {
    var best = '';
    list.forEach(function (x) { var v = String(x[field] || ''); if (v && v > best) best = v; });
    return best;
  }

  function buildCustomer(d, D, docC, rec) {
    var id = docC ? docC.id : (rec ? rec.id : '');
    var name = String((rec && rec.name) || (docC && docC.name) || '').trim();
    var os = ordersOf(D, name);
    var revenue = 0, dueOrders = 0, last = '';
    os.forEach(function (o) {
      var t = num(o.total);
      revenue += t;
      if (!same(o.status, 'مدفوع')) dueOrders += t;
      var dt = String(o.date || '');
      if (dt > last) last = dt;
    });
    var led = ledgerOf(d, 'customer', id), charges = 0, payments = 0;
    led.forEach(function (e) {
      if (e.kind === 'charge') charges += num(e.amount);
      else if (e.kind === 'payment') payments += num(e.amount);
    });
    var opening = rec ? num(rec.opening) : 0;
    /* فواتير الكاشير بتاعة العميل ده: التاجر بيدوّر على العميل في شاشة العملاء،
       فلازم يشوف عدد فواتيره وإجمالي شرائه — مش 0 و0 وهو بيبيع له كل يوم */
    var posInvoices = [];
    try {
      var allR = (window.QRetail && window.QRetail.invoices) ? (window.QRetail.invoices() || []) : [];
      var nmR = String(name || '').trim();
      if (nmR) posInvoices = allR.filter(function (x) { return String(x.client || '').trim() === nmR; });
    } catch (ePR) {}
    var posTotal = 0, posPaid = 0, lastPos = '';
    posInvoices.forEach(function (x) {
      posTotal += num(x.total);
      (x.payments || []).forEach(function (p) { posPaid += num(p.amount); });
      var at = String(x.at || '');
      if (at > lastPos) lastPos = at;
    });
    if (lastPos) {
      var lastPosDay = (window.QDay && window.QDay.local) ? String(window.QDay.local(lastPos)).slice(0, 10) : lastPos.slice(0, 10);
      if (!last || lastPosDay > last) last = lastPosDay;
    }
    /* المرتجعات بتقلل إجمالي الشراء — وإلا الرقم بيبان أكبر من الحقيقة */
    var returnedTotal = 0;
    try {
      var nmC = String(name || '').trim();
      ((window.QRetail && window.QRetail.creditNotes) ? (window.QRetail.creditNotes() || []) : []).forEach(function (cn) {
        if (String(cn.client || '').trim() === nmC) returnedTotal += num(cn.refundTotal);
      });
    } catch (eRT) {}
    return {
      party: 'customer', id: id, name: name,
      branchId: (rec && rec.branchId) || (docC && docC.branchId) || '',
      phone: rec ? String(rec.phone || '') : '',
      address: rec ? String(rec.address || '') : '',
      notes: rec ? String(rec.notes || '') : '',
      tag: (rec && TAGS.indexOf(rec.tag) > -1) ? rec.tag : 'عادي',
      since: (rec && rec.since) || earliest(os, 'date') || today(),
      prices: rec && Array.isArray(rec.prices) ? rec.prices : [],
      orders: os.length + posInvoices.length, revenue: Math.max(0, revenue + posTotal - returnedTotal), lastOrder: last,
      returned: returnedTotal,
      posCount: posInvoices.length, posTotal: posTotal, posPaid: posPaid, posInvoices: posInvoices,
      dueOrders: dueOrders, charges: charges, payments: payments, opening: opening,
      balance: opening + dueOrders + charges - payments,
      credit: (function () { try { return (window.QRetail && window.QRetail.clientCredit) ? num(window.QRetail.clientCredit(name)) : 0; } catch (eCr) { return 0; } })(),
      hasFile: !!rec, inDoc: !!docC,
      unpaid: os.filter(function (o) { return !same(o.status, 'مدفوع'); })
    };
  }

  function buildSupplier(d, D, docS, rec) {
    var id = docS ? docS.id : (rec ? rec.id : '');
    var name = String((rec && rec.name) || (docS && docS.name) || '').trim();
    var pos = d.pos.filter(function (p) { return same(p.supplierId, id) && p.status !== 'ملغي'; });
    var openPos = pos.filter(function (p) { return !p.paid; });
    /* كل أمر شراء غير ملغي = دين علينا، والدفعة بتقلله — كشف الحساب بيمشي بنفس القاعدة */
    var led = ledgerOf(d, 'supplier', id), charges = 0, payments = 0;
    led.forEach(function (e) {
      if (e.kind === 'charge') charges += num(e.amount);
      else if (e.kind === 'payment') payments += num(e.amount);
    });
    var opening = rec ? num(rec.opening) : 0;
    var posTotal = 0;
    pos.forEach(function (p) { posTotal += num(p.total); });
    /* رصيد المورد من المصدر الواحد: دفتر الموردين (فواتير + دفعات + إشعارات).
       أوامر الشراء القديمة في ملف المورد مابتتحسبش تاني، وإلا المورد يبان عليه رقمين. */
    var pu = null;
    try {
      if (window.QPurchasing && window.QPurchasing.hasBook && window.QPurchasing.hasBook(id)) pu = window.QPurchasing.supplierLedger(id);
    } catch (ePU) {}
    var bal = opening + posTotal + charges - payments;
    if (pu) {
      bal = pu.net;
      payments = pu.payments.reduce(function (a, x) { return a + num(x.amount); }, 0);
      charges = 0;
    }
    return {
      party: 'supplier', id: id, name: name,
      phone: rec ? String(rec.phone || '') : '',
      itemsText: rec ? String(rec.itemsText || '') : '',
      itemsCount: docS ? num(docS.items) : 0,
      leadDays: rec ? num(rec.leadDays) : (docS ? num(docS.lead) : 0),
      terms: (rec && rec.terms) || 'كاش',
      notes: rec ? String(rec.notes || '') : '',
      opening: opening, charges: charges, payments: payments,
      posCount: pos.length, posOpen: openPos.length, posTotal: posTotal,
      lastPO: latest(pos, 'date'),
      balance: bal,
      puPayable: pu ? pu.payable : null, puAdvance: pu ? pu.advance : null, unified: !!pu,
      hasFile: !!rec, inDoc: !!docS, openPos: openPos, pos: pos
    };
  }

  /* كل العملاء: اللي في المستند + اللي اتضاف من الوحدة */
  function allCustomers(opts) {
    opts = opts || {};
    var d = db(), D = doc(), out = [], seen = {};
    docList(D, 'customers').forEach(function (c) {
      if (!c || !c.id) return;
      seen[c.id] = 1;
      out.push(buildCustomer(d, D, c, d.customers[c.id] || null));
    });
    Object.keys(d.customers).forEach(function (id) {
      if (seen[id]) return;
      out.push(buildCustomer(d, D, null, d.customers[id]));
    });
    /* عزل الفروع: الفرع النشط بيشوف عملاءه بس (opts.allBranches للتقارير المجمّعة) */
    if (!opts.allBranches && window.QScope) {
      try { out = window.QScope.filter(out); } catch (e) {}
    }
    return applyFilters(out, opts, 'customer');
  }
  function allSuppliers(opts) {
    opts = opts || {};
    var d = db(), D = doc(), out = [], seen = {};
    docList(D, 'suppliers').forEach(function (s) {
      if (!s || !s.id) return;
      seen[s.id] = 1;
      out.push(buildSupplier(d, D, s, d.suppliers[s.id] || null));
    });
    Object.keys(d.suppliers).forEach(function (id) {
      if (seen[id]) return;
      out.push(buildSupplier(d, D, null, d.suppliers[id]));
    });
    return applyFilters(out, opts, 'supplier');
  }
  function customerById(id) {
    var list = allCustomers({});
    for (var i = 0; i < list.length; i++) if (same(list[i].id, id)) return list[i];
    return null;
  }
  function supplierById(id) {
    var list = allSuppliers({});
    for (var i = 0; i < list.length; i++) if (same(list[i].id, id)) return list[i];
    return null;
  }

  /* ============================ بحث وفلترة ============================ */
  function haystack(x) {
    var parts = [x.name, x.phone, x.address, x.notes, x.itemsText, x.tag];
    (x.prices || []).forEach(function (p) { parts.push(p.item); });
    return norm(parts.join(' '));
  }
  function applyFilters(list, opts, party) {
    var q = norm(opts.q || '');
    var tag = opts.tag || '', due = opts.due || '';
    var out = list.filter(function (x) {
      if (q && haystack(x).indexOf(q) < 0) return false;
      if (tag && party === 'customer' && x.tag !== tag) return false;
      if (due === 'due' && !(x.balance > 0.004)) return false;
      if (due === 'paid' && x.balance > 0.004) return false;
      if (due === 'nophone' && x.phone) return false;
      if (opts.terms && party === 'supplier' && x.terms !== opts.terms) return false;
      return true;
    });
    if (party === 'supplier') {
      out.sort(function (a, b) { return b.balance - a.balance || a.name.localeCompare(b.name, 'ar'); });
    } else {
      out.sort(function (a, b) { return b.balance - a.balance || b.revenue - a.revenue || a.name.localeCompare(b.name, 'ar'); });
    }
    return out;
  }

  /* ============================ كشف الحساب ============================ */
  /* سطور الكشف: plus = اللي عليه/علينا زاد، minus = اللي اتدفع */
  function statement(party, id, opts) {
    opts = opts || {};
    var d = db(), D = doc(), lines = [], opening = 0, name = '', puBookSt = null;
    if (party === 'customer') {
      var c = customerById(id);
      if (!c) return { ok: false, msg: 'العميل مش موجود' };
      name = c.name; opening = c.opening;
      lines.push({ date: c.since, kind: 'رصيد افتتاحي', ref: '', desc: 'بداية الحساب', plus: c.opening, minus: 0 });
      c.unpaid.forEach(function (o) {
        lines.push({ date: o.date || c.since, kind: 'طلب آجل', ref: o.id || '',
          desc: (o.item || 'طلب') + (num(o.qty) ? ' × ' + num(o.qty) : ''), plus: num(o.total), minus: 0 });
      });
      /* فواتير الكاشير (مدفوعة وآجلة) جزء من كشفه — كانت مش داخلة خالص */
      (c.posInvoices || []).forEach(function (x) {
        var ppaid = (x.payments || []).reduce(function (a, p) { return a + num(p.amount); }, 0);
        var dl = (window.QDay && window.QDay.local) ? String(window.QDay.local(x.at || '')).slice(0, 10) : String(x.at || '').slice(0, 10);
        lines.push({ date: dl, kind: 'فاتورة كاشير', ref: x.no || '',
          desc: (x.lines || []).map(function (l) { return l.label || l.sku || ''; }).slice(0, 3).join(' · '),
          plus: num(x.total), minus: ppaid });
      });
    } else {
      var s = supplierById(id);
      if (!s) return { ok: false, msg: 'المورد مش موجود' };
      name = s.name; opening = s.opening;
      /* كشف الحساب من نفس مصدر الرصيد (دفتر الموردين) عشان السطور تطابق الرقم */
      try {
        if (window.QPurchasing && window.QPurchasing.hasBook && window.QPurchasing.hasBook(id)) puBookSt = window.QPurchasing.supplierLedger(id);
      } catch (eBS) {}
      if (puBookSt) {
        opening = num(puBookSt.opening);
        lines.push({ date: earliest(s.pos, 'date') || today(), kind: 'رصيد افتتاحي', ref: '', desc: 'بداية الحساب', plus: opening, minus: 0 });
        puBookSt.rows.forEach(function (r) {
          if (r.kind === 'opening') return;
          lines.push({ date: r.date || today(), kind: 'فاتورة مورد', ref: r.no || '', desc: r.ref, plus: num(r.amount), minus: 0 });
        });
        puBookSt.payments.forEach(function (y) {
          lines.push({ date: y.date || today(), kind: y.advance > 0.004 ? 'دفعة مقدمة' : 'دفعة', ref: '',
            desc: 'دفعة' + (y.method ? ' — ' + y.method : '') + (y.advance > 0.004 ? ' · منها ' + money(y.advance) + ' مقدمة' : ''),
            plus: 0, minus: num(y.amount) });
        });
      } else {
        lines.push({ date: earliest(s.pos, 'date') || today(), kind: 'رصيد افتتاحي', ref: '', desc: 'بداية الحساب', plus: s.opening, minus: 0 });
        s.pos.forEach(function (p) {
          lines.push({ date: p.date || today(), kind: 'أمر شراء', ref: p.no || p.id, desc: (p.lines || []).map(function (l) { return l.item; }).join(' · ') || 'أمر شراء', plus: num(p.total), minus: 0 });
        });
      }
    }
    var posNos = {};
    if (party === 'customer') {
      try { (customerById(id).posInvoices || []).forEach(function (x) { posNos[String(x.no || '')] = 1; }); } catch (ePN) {}
    }
    /* مع دفتر الموردين السطور جاية من الدفتر نفسه، فالقيود المحلية ما تتضافش تاني */
    if (!puBookSt) ledgerOf(d, party, id).forEach(function (e) {
      /* أي تسوية أو دفعة بتشاور على فاتورة كاشير داخلة من سطر الفاتورة نفسه — مايتحسبش مرتين */
      var refInv = (String(e.note || '').match(/(INV-[A-Za-z0-9-]+)/) || [])[1];
      if (refInv && posNos[refInv]) return;
      var isPay = e.kind === 'payment';
      var preAmt = num(e.prepaid);
      lines.push({ date: e.date || today(), kind: isPay ? (preAmt > 0.004 ? 'دفعة مقدمة' : 'دفعة') : 'تسوية',
        ref: '', desc: (e.note || '') + (e.method && isPay ? (e.note ? ' — ' : '') + e.method : '') +
          (preAmt > 0.004 ? (e.note || e.method ? ' · ' : '') + 'منها ' + money(preAmt) + ' دفعة مقدمة' : ''),
        plus: isPay ? 0 : num(e.amount), minus: isPay ? num(e.amount) : 0 });
    });
    lines.forEach(function (l, i) { l._i = i; });
    lines.sort(function (a, b) {
      var x = String(a.date || ''), y = String(b.date || '');
      if (x !== y) return x < y ? -1 : 1;
      return a._i - b._i;
    });
    var run = 0, out = [], carried = 0;
    lines.forEach(function (l) {
      run += num(l.plus) - num(l.minus);
      var inRange = (!opts.from || String(l.date) >= opts.from) && (!opts.to || String(l.date) <= opts.to);
      if (!inRange) { carried = run; return; }
      l.balance = run;
      out.push(l);
    });
    var totalPlus = 0, totalMinus = 0;
    out.forEach(function (l) { totalPlus += num(l.plus); totalMinus += num(l.minus); });
    /* رصيد دائن (له عندنا): من سجل أرصدة العملاء في الكاشير — مرتجعات بتسوية «رصيد للعميل» */
    var credit = null;
    if (party === 'customer') {
      try {
        var cl = (window.QRetail && window.QRetail.creditLedger) ? window.QRetail.creditLedger(name) : [];
        var cb = (window.QRetail && window.QRetail.clientCredit) ? window.QRetail.clientCredit(name) : 0;
        if (cl && cl.length) credit = { balance: num(cb), lines: cl };
      } catch (eCr) {}
    }
    return { ok: true, party: party, id: id, name: name, lines: out, carried: carried,
      totalPlus: totalPlus, totalMinus: totalMinus, balance: carried + totalPlus - totalMinus, credit: credit };
  }

  /* ============================ حفظ الملفات ============================ */
  /* رقم التليفون: أرقام و+ ومسافات بس — أي حرف يرجّع null */
  function cleanPhone(v) {
    var raw = digits(v).trim();
    if (!raw) return '';
    if (/[^\d+\s\-()]/.test(raw)) return null;
    return raw.replace(/[^\d+ ]/g, '').trim();
  }

  function cleanPrices(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (p) {
      var item = String(p && p.item || '').trim();
      var price = num(p && p.price);
      if (!item || !(price > 0)) return;
      for (var i = 0; i < out.length; i++) if (same(out[i].item, item)) return;
      out.push({ itemId: String(p.itemId || ''), item: item, price: price });
    });
    return out;
  }

  function saveCustomer(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم العميل' };
    if (name.length > 80) return { ok: false, msg: 'الاسم طويل أوي — ٨٠ حرف بالكتير' };
    var phone = cleanPhone(o.phone);
    if (phone === null) return { ok: false, msg: 'رقم التليفون فيه حروف — اكتب أرقام بس زي 01012345678' };
    if (phone && phone.replace(/\D/g, '').length < 8) return { ok: false, msg: 'رقم التليفون مش صحيح — اكتبه زي 01012345678' };
    var tag = TAGS.indexOf(o.tag) > -1 ? o.tag : 'عادي';
    var d = db(), id = String(o.id || '');
    var docC = id ? docCustomer(id) : null;
    var rec = id ? (d.customers[id] || null) : null;
    if (!id) {
      do { d.seq.cu = num(d.seq.cu) + 1; id = 'CU-' + d.seq.cu; } while (docCustomer(id) || d.customers[id]);
    }
    var oldName = (rec && rec.name) || (docC && docC.name) || '';
    var since = o.since || (rec && rec.since) || today();
    if (String(since) > today()) return { ok: false, msg: 'تاريخ أول تعامل في المستقبل — راجع التاريخ' };
    rec = {
      id: id, name: name, phone: phone,
      address: String(o.address || '').trim(), notes: String(o.notes || '').trim(),
      tag: tag, since: since, opening: num(o.opening), prices: cleanPrices(o.prices),
      at: nowIso(), by: me().name,
      branchId: (rec && rec.branchId) || (docC && docC.branchId) ||
        (window.QScope ? (window.QScope.match(o.branchId) || window.QScope.current()) : String(o.branchId || ''))
    };
    d.customers[id] = rec;
    /* المستند الأساسي: العميل الجديد يتضاف، وتغيير الاسم بيمشي مع الطلبات عشان السجل مايتقطعش */
    var D2 = doc(), list = docList(D2, 'customers'), found = false;
    list.forEach(function (c) { if (same(c.id, id)) { c.name = name; found = true; } });
    if (!found) list.push({ id: id, name: name, orders: 0, revenue: 0, due: 0, branchId: rec.branchId });
    else list.forEach(function (c) { if (same(c.id, id) && !c.branchId) c.branchId = rec.branchId; });
    if (oldName && oldName !== name) {
      docList(D2, 'orders').forEach(function (ord) { if (same(ord.customer, oldName)) ord.customer = name; });
    }
    D2.customers = list;
    var docOk = docSave(D2);
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    audit('ملف عميل: ' + name + ' — حفظ', id);
    return { ok: true, id: id, docSynced: docOk, warn: docOk ? '' : 'الملف اتحفظ، بس المستند الأساسي مااتحفظش — جرّب تاني بعد شوية' };
  }

  function deleteCustomer(id) {
    var c = customerById(id);
    if (!c) return { ok: false, msg: 'العميل مش موجود' };
    if (c.orders > 0) return { ok: false, msg: 'عليه ' + fmt(c.orders) + ' طلب في السجل — مينفعش يتمسح. سيب الملف زي ما هو.' };
    if (c.balance > 0.004) return { ok: false, msg: 'عليه مستحق ' + money(c.balance) + ' — سجّل السداد الأول' };
    var d = db();
    delete d.customers[id];
    d.ledger = d.ledger.filter(function (e) { return !(e.party === 'customer' && same(e.partyId, id)); });
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    var D2 = doc();
    D2.customers = docList(D2, 'customers').filter(function (c2) { return !same(c2.id, id); });
    docSave(D2);
    audit('حذف عميل: ' + c.name, id);
    return { ok: true };
  }

  function saveSupplier(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم المورد' };
    if (name.length > 80) return { ok: false, msg: 'الاسم طويل أوي — ٨٠ حرف بالكتير' };
    var phone = cleanPhone(o.phone);
    if (phone === null) return { ok: false, msg: 'رقم التليفون فيه حروف — اكتب أرقام بس زي 01012345678' };
    if (phone && phone.replace(/\D/g, '').length < 8) return { ok: false, msg: 'رقم التليفون مش صحيح — اكتبه زي 01012345678' };
    var lead = num(o.leadDays);
    if (lead < 0 || lead > 365) return { ok: false, msg: 'مدة التوريد لازم تكون بين ٠ و٣٦٥ يوم' };
    var terms = TERMS.indexOf(o.terms) > -1 ? o.terms : 'كاش';
    var d = db(), id = String(o.id || '');
    var docS = id ? docSupplier(id) : null;
    var rec = id ? (d.suppliers[id] || null) : null;
    if (!id) {
      do { d.seq.sp = num(d.seq.sp) + 1; id = 'SP-' + d.seq.sp; } while (docSupplier(id) || d.suppliers[id]);
    }
    var oldName = (rec && rec.name) || (docS && docS.name) || '';
    rec = {
      id: id, name: name, phone: phone, itemsText: String(o.itemsText || '').trim(),
      leadDays: lead, terms: terms, opening: num(o.opening), notes: String(o.notes || '').trim(),
      at: nowIso(), by: me().name
    };
    d.suppliers[id] = rec;
    var D2 = doc(), list = docList(D2, 'suppliers'), found = false;
    list.forEach(function (s) { if (same(s.id, id)) { s.name = name; found = true; } });
    if (!found) list.push({ id: id, name: name, items: 0, lead: lead, otif: 0, balance: 0, rating: 0 });
    if (oldName && oldName !== name) {
      docList(D2, 'items').forEach(function (it) { if (same(it.supplier, oldName)) it.supplier = name; });
    }
    D2.suppliers = list;
    var docOk = docSave(D2);
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    /* نفس المورد لازم يبقى في دفتر الموردين — هو مصدر الرصيد والدفعات في كل الشاشات */
    try {
      if (window.QPurchasing && window.QPurchasing.ensureSupplier) {
        window.QPurchasing.ensureSupplier({ id: id, name: name, lead: lead, creditDays: 30, opening: num(o.opening) });
      }
      if (window.QPurchasing && window.QPurchasing.invalidate) window.QPurchasing.invalidate();
    } catch (eES) {}
    audit('ملف مورد: ' + name + ' — حفظ', id);
    return { ok: true, id: id, docSynced: docOk, warn: docOk ? '' : 'الملف اتحفظ، بس المستند الأساسي مااتحفظش' };
  }

  function deleteSupplier(id) {
    var s = supplierById(id);
    if (!s) return { ok: false, msg: 'المورد مش موجود' };
    if (s.posCount > 0) return { ok: false, msg: 'عليه ' + fmt(s.posCount) + ' أمر شراء — مينفعش يتمسح' };
    if (s.balance > 0.004) return { ok: false, msg: 'ليه مستحق ' + money(s.balance) + ' — سجّل الدفع الأول' };
    var d = db();
    delete d.suppliers[id];
    d.ledger = d.ledger.filter(function (e) { return !(e.party === 'supplier' && same(e.partyId, id)); });
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    var D2 = doc();
    D2.suppliers = docList(D2, 'suppliers').filter(function (s2) { return !same(s2.id, id); });
    docSave(D2);
    audit('حذف مورد: ' + s.name, id);
    return { ok: true };
  }

  /* ============================ الحركة المالية ============================ */
  function partyOf(party, id) {
    return party === 'supplier' ? supplierById(id) : customerById(id);
  }
  function addMove(o) {
    o = o || {};
    var party = o.party === 'supplier' ? 'supplier' : 'customer';
    var kind = o.kind === 'charge' ? 'charge' : 'payment';
    var g = deny('money', kind === 'payment' ? 'تسجيل دفعة' : 'تسجيل تسوية');
    if (g) return { ok: false, msg: g };
    var vm = partyOf(party, o.partyId);
    if (!vm) return { ok: false, msg: party === 'supplier' ? 'المورد مش موجود' : 'العميل مش موجود' };
    var amount = num(o.amount);
    if (!(amount > 0)) return { ok: false, msg: 'اكتب مبلغ أكبر من صفر' };
    var date = o.date || today();
    if (String(date) > today()) return { ok: false, msg: 'التاريخ في المستقبل — راجع التاريخ' };
    /* دفعة المورد ممكن تبقى أكبر من المستحق — دي دفعة مقدمة (التاجر بيدفع قبل ما يستلم).
       الواجهة بتسأل تأكيد قبلها، لكن الدالة نفسها مابتوقفش الدفع: أي مسار (زرار، API، اختبار) لازم يقدر يسجلها. */
    var overAmt = Math.round((amount - Math.max(0, num(vm.balance))) * 100) / 100;
    if (kind === 'payment' && amount > vm.balance + 0.004 && !o.allowOver && party !== 'supplier') {
      return { ok: false, needConfirm: true, msg: 'المبلغ أكبر من المستحق (' + money(vm.balance) + ') — راجع الرقم' };
    }
    var d = db();
    /* تاج idempotency: نفس الحركة ما تتكتبش مرتين لو الزرار اتضغط مرتين أو الصفحة اتعادت */
    var idem = String(o.idem || '').trim() || ('crm-' + (kind === 'payment' ? 'pm' : 'ch') + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7));
    if (d.ledger.some(function (x) { return x && x.idem === idem; })) {
      return { ok: true, duplicate: true, msg: 'الحركة دي مسجلة بالفعل — مفيش حاجة اتكتبت تاني' };
    }
    var rec = {
      id: uid(kind === 'payment' ? 'PM' : 'CH'), party: party, partyId: o.partyId, kind: kind,
      amount: amount, date: date,
      method: kind === 'payment' ? (METHODS.indexOf(o.method) > -1 ? o.method : 'كاش') : '',
      note: String(o.note || '').trim(), at: nowIso(), by: me().name, idem: idem
    };
    if (overAmt > 0.004) rec.prepaid = overAmt;
    /* الفلوس اللي بتتحرك كاش لازم تتحرك في الدرج كمان — مرة واحدة، وبتاج ثابت.
       قبل كده دفعة المورد كانت بتتسجل على حسابه بس والدرج مايتحركش خالص. */
    /* كل دفعة — كاش أو تحويل — لازم تتحرك في الخزنة مرة واحدة: الكاش في الدرج،
       وغير الكاش (تحويل/شيك/محفظة) في البنك. قبل كده غير الكاش كان بيختفي خالص. */
    var isPay = (kind === 'payment');
    var isCash = isPay && rec.method === 'كاش';
    var acct = isCash ? 'درج' : 'بنك';
    var cash = { ok: false, msg: 'مش دفعة' };
    if (isPay) {
      try {
        if (!window.QCashbox || !window.QCashbox.addMove) return { ok: false, msg: 'الخزنة مش محمّلة — الحركة ماتسجلتش' };
        var cbTag = (party === 'supplier' ? 'suppay-' : 'custpay-') + rec.id;
        var cbDoc = window.QCashbox.load ? window.QCashbox.load() : null;
        var already = (cbDoc && cbDoc.moves ? cbDoc.moves : []).some(function (m) { return m && m.tag === cbTag; });
        /* نفس الفلوس ممكن تكون اتقبضت من الكاشير وسجلت حركة درج — مانعملهاش حركة تانية.
           بنشوف حركة اليوم بنفس المبلغ وباسم العميل وبتاج تحصيل. */
        var dupCash = false;
        if (!already && party === 'customer') {
          var dayKey = (window.QDay && window.QDay.local) ? window.QDay.local(new Date().toISOString()) : String(new Date().toISOString()).slice(0, 10);
          dupCash = (cbDoc && cbDoc.moves ? cbDoc.moves : []).some(function (m) {
            if (!m || Math.abs(num(m.amount) - amount) > 0.005) return false;
            if (String(m.account || 'درج') !== acct) return false;
            var mDay = (window.QDay && window.QDay.local) ? window.QDay.local(m.ts) : String(m.ts || '').slice(0, 10);
            if (mDay !== dayKey) return false;
            var t = String(m.tag || '');
            if (!(t.indexOf('invpay-') === 0 || t.indexOf('paypro-') === 0 || t.indexOf('custpay-') === 0)) return false;
            return String(m.reason || '').indexOf(vm.name) > -1;
          });
        }
        if (dupCash) { cash = { ok: true, skipped: true, msg: 'الحركة مسجلة من الكاشير' }; rec.cashboxSkipped = true; }
        else if (!already) {
          var how = isCash ? '' : ' (' + rec.method + ')';
          cash = (party === 'supplier')
            ? window.QCashbox.addMove('مصروف', amount, 'دفعة لمورد' + how + ' — ' + vm.name + (rec.note ? ' · ' + rec.note : ''), { tag: cbTag, account: acct })
            : window.QCashbox.addMove('تحصيل آجل', amount, 'دفعة من عميل' + how + ' — ' + vm.name + (rec.note ? ' · ' + rec.note : ''), { tag: cbTag, account: acct });
        } else { cash = { ok: true, already: true }; }
        if (!cash || !cash.ok) return { ok: false, msg: (cash && cash.msg) || 'الخزنة رفضت الحركة — الحركة ماتسجلتش' };
      } catch (eC) { return { ok: false, msg: String(eC && eC.message || eC) }; }
    }
    d.ledger.push(rec);
    if (!commit(d)) {
      /* الحركة اتكتبت في الدرج والدفتر لأ — بنرجّعها بحركة عكسية بتاج واضح */
      try {
        if (isPay && window.QCashbox && window.QCashbox.addMove) {
          window.QCashbox.addMove(party === 'supplier' ? 'إيداع مالك' : 'مصروف', amount,
            'تصحيح: فشل حفظ دفعة — ' + vm.name, { tag: 'rev-' + rec.id, account: acct });
        }
      } catch (eR) {}
      return { ok: false, msg: SAVE_FAIL };
    }
    audit((kind === 'payment' ? 'دفعة ' : 'تسوية ') + money(amount) + ' — ' + vm.name, party + ':' + o.partyId);
    /* أي دفعة بتغيّر الرصيد — بنبطل لقطة دفتر الموردين عشان الكارت والجدول يقرأوا الجديد */
    try { if (window.QPurchasing && window.QPurchasing.invalidate) window.QPurchasing.invalidate(); } catch (eInv) {}
    /* الرصيد في قايمة العملاء والموردين لازم يتحدث في نفس اللحظة — من غير reload */
    try { refreshList(); } catch (eRL) {}
    return { ok: true, move: rec, cashbox: cash };
  }
  function addPayment(o) { o = o || {}; o.kind = 'payment'; return addMove(o); }
  /* هل نفس الحركة (بنفس التاج) مسجلة قبل كده؟ بنسأل قبل أي تأكيد تاني عشان التكرار يبان الأول */
  function hasIdem(party, idem) {
    if (!idem) return false;
    var d = db();
    return d.ledger.some(function (x) { return x && x.idem === idem && x.party === party; });
  }
  /* باب واحد لكل دفعة مورد — ملف المورد، مشتريات برو، دفتر الموردين: كلهم بينادوا هنا،
     فيتكتب قيد واحد على حساب المورد وحركة خزنة واحدة بتاج suppay- (درج للكاش، بنك لغير الكاش).
     لو المورد جاي من وحدة تانية ومالوش ملف عندنا، بنفتحله ملف بنفس الكود/الاسم بدل ما الفلوس
     تتسجل في مكان مقطوع عن حسابه. */
  /* الوحدات التانية بتسمي الطرق باسمها (نقدي / تحويل بنكي / محفظة إلكترونية) — بنوحدها هنا
     عشان الحركة تروح الدرج أو البنك صح */
  function methodNorm(m) {
    var t = String(m || '').trim();
    if (!t) return 'كاش';
    if (/^(كاش|نقدي|نقدا|نقدًا)$/.test(t)) return 'كاش';
    if (/شيك/.test(t)) return 'شيك';
    if (/محفظة|فودافون|انستا|إنستا/.test(t)) return 'فودافون كاش';
    return 'تحويل بنكي';
  }
  function supplierPay(o) {
    o = o || {};
    var id = String(o.partyId || '').trim(), name = String(o.name || '').trim();
    var s = id ? supplierById(id) : null;
    if (!s && name) {
      s = allSuppliers({}).filter(function (x) { return String(x.name || '').trim() === name; })[0] || null;
    }
    if (!s && name) {
      var made = saveSupplier({ id: id, name: name, phone: o.phone || '' });
      if (!made.ok) return { ok: false, msg: made.msg || 'مقدرتش أفتح ملف المورد' };
      s = supplierById(made.id);
    }
    if (!s) return { ok: false, msg: 'المورد مش موجود' };
    var r = addPayment({ party: 'supplier', partyId: s.id, amount: o.amount, method: methodNorm(o.method), date: o.date,
      note: o.note, idem: o.idem, allowOver: true });
    if (r && r.ok) r.supplierId = s.id;
    return r;
  }
  function addCharge(o) { o = o || {}; o.kind = 'charge'; return addMove(o); }

  /* ============================ أوامر الشراء ============================ */
  function addPO(o) {
    o = o || {};
    var g = deny('purchase', 'أمر شراء');
    if (g) return { ok: false, msg: g };
    var s = supplierById(o.supplierId);
    if (!s) return { ok: false, msg: 'اختار المورد' };
    var lines = [];
    (Array.isArray(o.lines) ? o.lines : []).forEach(function (l) {
      var item = String(l && l.item || '').trim(), qty = num(l && l.qty), price = num(l && l.price);
      if (!item || !(qty > 0) || price < 0) return;
      lines.push({ item: item, qty: qty, price: price });
    });
    if (!lines.length) return { ok: false, msg: 'ضيف بند واحد على الأقل (صنف وكمية)' };
    var total = 0;
    lines.forEach(function (l) { total += l.qty * l.price; });
    var d = db();
    d.seq.po = num(d.seq.po) + 1;
    var rec = {
      id: uid('PO'), no: 'PO-' + pad(d.seq.po, 4), supplierId: s.id, date: o.date || today(),
      total: total, status: 'مفتوح', paid: false, lines: lines,
      note: String(o.note || '').trim(), at: nowIso(), by: me().name
    };
    d.pos.push(rec);
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    audit('أمر شراء ' + rec.no + ' — ' + s.name + ' ' + money(total), s.id);
    return { ok: true, po: rec };
  }
  function setPOStatus(id, status) {
    if (['مفتوح', 'مستلم', 'ملغي'].indexOf(status) < 0) return { ok: false, msg: 'حالة أمر شراء غير معروفة' };
    var d = db(), rec = null;
    d.pos.forEach(function (p) { if (same(p.id, id)) rec = p; });
    if (!rec) return { ok: false, msg: 'أمر الشراء مش موجود' };
    if (rec.paid) return { ok: false, msg: 'الأمر اتدفع — مفيش تغيير بعد الدفع' };
    rec.status = status; rec.statusAt = nowIso();
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    audit('أمر شراء ' + rec.no + ' — ' + status, rec.supplierId);
    return { ok: true, po: rec };
  }
  function payPO(id) {
    var g = deny('money', 'دفع أمر شراء');
    if (g) return { ok: false, msg: g };
    var d = db(), rec = null;
    d.pos.forEach(function (p) { if (same(p.id, id)) rec = p; });
    if (!rec) return { ok: false, msg: 'أمر الشراء مش موجود' };
    if (rec.paid) return { ok: false, msg: 'الأمر متسجل مدفوع بالفعل' };
    var r = addMove({ party: 'supplier', partyId: rec.supplierId, amount: num(rec.total), date: today(),
      method: 'كاش', note: 'سداد أمر شراء ' + rec.no, allowOver: true });
    if (!r.ok) return r;
    var d2 = db();
    d2.pos.forEach(function (p) { if (same(p.id, id)) { p.paid = true; p.paidAt = nowIso(); } });
    if (!commit(d2)) return { ok: false, msg: SAVE_FAIL };
    return { ok: true };
  }

  /* ============================ تصدير ملف ============================ */
  function csvCell(v) {
    var s = digits(String(v == null ? '' : v)).replace(/\u2066|\u2069/g, '');
    if (/^[=+\-@\t]/.test(s)) s = "'" + s;            /* منع حقن صيغ في إكسل */
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function csvText(rows) {
    return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }
  function download(name, text) {
    try {
      var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 900);
      return true;
    } catch (e) { return false; }
  }
  function exportCustomers(opts) {
    var g = deny('export', 'التصدير');
    if (g) return { ok: false, msg: g };
    var list = allCustomers(opts || {});
    var rows = [['الكود', 'العميل', 'التليفون', 'العنوان', 'التصنيف', 'أول تعامل', 'عدد الطلبات', 'إجمالي الشراء', 'آخر طلب', 'الرصيد المستحق', 'ملاحظات']];
    list.forEach(function (c) {
      rows.push([c.id, c.name, c.phone, c.address, c.tag, c.since, c.orders, Math.round(c.revenue), c.lastOrder, Math.round(c.balance), c.notes]);
    });
    if (rows.length < 2) return { ok: false, msg: 'مفيش عملاء يتصدروا' };
    if (!download('عملاء-' + today() + '.csv', csvText(rows))) return { ok: false, msg: 'التنزيل اتمنع من المتصفح' };
    return { ok: true, count: list.length };
  }
  function exportSuppliers(opts) {
    var g = deny('export', 'التصدير');
    if (g) return { ok: false, msg: g };
    var list = allSuppliers(opts || {});
    var rows = [['الكود', 'المورد', 'التليفون', 'الأصناف اللي بيوردها', 'مدة التوريد (يوم)', 'شروط الدفع', 'الرصيد المستحق له', 'آخر أمر شراء', 'ملاحظات']];
    list.forEach(function (s) {
      rows.push([s.id, s.name, s.phone, s.itemsText, s.leadDays, s.terms, Math.round(s.balance), s.lastPO, s.notes]);
    });
    if (rows.length < 2) return { ok: false, msg: 'مفيش موردين يتصدروا' };
    if (!download('موردين-' + today() + '.csv', csvText(rows))) return { ok: false, msg: 'التنزيل اتمنع من المتصفح' };
    return { ok: true, count: list.length };
  }
  function exportStatement(party, id, opts) {
    var g = deny('export', 'التصدير');
    if (g) return { ok: false, msg: g };
    var st = statement(party, id, opts || {});
    if (!st.ok) return st;
    var rows = [['كشف حساب — ' + st.name], ['التاريخ', 'البيان', party === 'customer' ? 'عليه' : 'علينا', 'دفع', 'الرصيد']];
    if (st.carried) rows.push(['', 'رصيد مرحّل', '', '', Math.round(st.carried)]);
    st.lines.forEach(function (l) {
      rows.push([l.date, l.kind + (l.ref ? ' ' + l.ref : '') + (l.desc ? ' — ' + l.desc : ''), Math.round(l.plus), Math.round(l.minus), Math.round(l.balance)]);
    });
    rows.push(['', 'الإجمالي', Math.round(st.totalPlus), Math.round(st.totalMinus), Math.round(st.balance)]);
    var name = 'كشف-' + st.name.replace(/[\\/:*?"<>|]/g, '') + '-' + today() + '.csv';
    if (!download(name, csvText(rows))) return { ok: false, msg: 'التنزيل اتمنع من المتصفح' };
    return { ok: true };
  }

  /* ============================ تذكير واتساب ============================ */
  function waNumber(phone) {
    var x = digits(phone).replace(/\D/g, '');
    if (x.indexOf('00') === 0) x = x.slice(2);
    if (x.indexOf('20') === 0 && x.length >= 12) return x;
    if (x.charAt(0) === '0') return '20' + x.slice(1);
    if (x.length === 10 && x.charAt(0) === '1') return '20' + x;
    return x;
  }
  function waValid(phone) { return /^20(10|11|12|15)\d{8}$/.test(waNumber(phone)); }
  function reminderText(o) {
    var lines = [];
    lines.push('أهلاً ' + o.name + '،');
    lines.push('فاضل عليك ' + fmt(o.amount) + ' جنيه.');
    if (o.detail) lines.push(o.detail);
    lines.push('شكرًا لتعاملك معانا.');
    return lines.join('\n');
  }
  function reminder(id) {
    var c = customerById(id);
    if (!c) return { ok: false, msg: 'العميل مش موجود' };
    if (!(c.balance > 0.004)) return { ok: false, msg: 'مفيش مستحق على العميل — مفيش حاجة تتبعت' };
    var detail = '';
    if (c.lastOrder) {
      var last = c.unpaid.length ? c.unpaid[c.unpaid.length - 1] : null;
      detail = 'آخر طلب: ' + (last && last.item ? last.item + ' — ' : '') + arD(last ? last.date : c.lastOrder);
    }
    var text = reminderText({ name: c.name, amount: c.balance, detail: detail });
    if (!waValid(c.phone)) {
      return { ok: false, needPhone: true, text: text, msg: c.phone ? 'الرقم ده مش رقم موبايل مصري صحيح للواتساب' : 'مفيش رقم تليفون في ملف العميل' };
    }
    return { ok: true, url: 'https://wa.me/' + waNumber(c.phone) + '?text=' + encodeURIComponent(text), text: text, amount: c.balance };
  }
  function openUrl(url) {
    try {
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { a.remove(); } catch (e) {} }, 400);
      return true;
    } catch (e) { return false; }
  }
  function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    try {
      var t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = document.execCommand('copy');
      t.remove();
      return !!ok;
    } catch (e2) { return false; }
  }

  /* ============================ الواجهة: أساسيات ============================ */
  var UI = { tab: 'customers', q: '', tag: '', due: '', terms: '' };
  var STYLE_ID = 'qcrmStyle';

  function injectStyle() {
    try {
      if (document.getElementById(STYLE_ID)) return;
      var css = '' +
        '.qcrm-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin:0 0 12px}' +
        '.qcrm-bar .grow{flex:1 1 240px;min-width:170px}' +
        '.qcrm-bar label{display:block}' +
        '.qcrm-bar .fl{font-size:11px;color:var(--text-2,#9aa7bd);margin-bottom:4px}' +
        '.qcrm-name{font-weight:700}' +
        '.qcrm-sub{font-size:11px;color:var(--text-3,#7c8aa3);margin-top:2px}' +
        '.qcrm-num{font-variant-numeric:tabular-nums;white-space:nowrap}' +
        '.qcrm-due{color:var(--red,#f4717f)}' +
        '.qcrm-clear{color:var(--green,#48d597)}' +
        '.qcrm-empty{padding:26px 16px;text-align:center;color:var(--text-2,#9aa7bd);font-size:13px;line-height:2}' +
        '.qcrm-grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
        '.qcrm-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}' +
        '.qcrm-sec{margin-top:14px;padding-top:12px;border-top:1px solid var(--border,rgba(255,255,255,.12))}' +
        '.qcrm-h{font-size:12.5px;font-weight:800;margin:0 0 8px}' +
        '.qcrm-hint{font-size:11px;color:var(--text-3,#7c8aa3);margin-top:4px;line-height:1.8}' +
        '.qcrm-msg{font-size:12px;margin-top:6px;min-height:16px}' +
        '.qcrm-msg.bad{color:var(--red,#f4717f)}' +
        '.qcrm-msg.ok{color:var(--green,#48d597)}' +
        '.qcrm-tbl td,.qcrm-tbl th{font-size:12.5px}' +
        '.qcrm-tbl td.act{white-space:nowrap}' +
        '.qcrm-prices{width:100%;border-collapse:collapse}' +
        '.qcrm-prices th,.qcrm-prices td{padding:5px 6px;font-size:12px;border-bottom:1px solid var(--border,rgba(255,255,255,.1));text-align:right}' +
        '.qcrm-mini{display:flex;gap:6px;flex-wrap:wrap;align-items:flex-end}' +
        '.qcrm-lines{margin-top:2px}' +
        '.qcrm-line{display:grid;grid-template-columns:1fr auto;grid-template-areas:"kind amt" "desc bal" "date bal";column-gap:12px;row-gap:2px;padding:9px 2px;border-bottom:1px solid var(--border,rgba(255,255,255,.1))}' +
        '.qcrm-line.po{grid-template-areas:"kind amt" "desc desc" "date acts"}' +
        '.qcrm-lk{grid-area:kind;font-size:12.5px;font-weight:700}' +
        '.qcrm-la{grid-area:amt;font-size:12.5px;font-weight:700;text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}' +
        '.qcrm-ld{grid-area:desc;font-size:11.5px;color:var(--text-3,#7c8aa3);overflow-wrap:anywhere}' +
        '.qcrm-lt{grid-area:date;font-size:11px;color:var(--text-3,#7c8aa3);white-space:nowrap}' +
        '.qcrm-lb{grid-area:bal;font-size:12px;color:var(--text-2,#9aa7bd);text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}' +
        '.qcrm-lacts{grid-area:acts;display:flex;gap:6px;justify-content:flex-start;flex-wrap:wrap}' +
        '@media(max-width:700px){.qcrm-grid2,.qcrm-grid3{grid-template-columns:1fr}}' +
        '@media(max-width:760px){' +
          'table.qcrm-tbl tbody tr{display:flex;flex-direction:column;gap:1px}' +
          'table.qcrm-tbl tbody td[data-l="المستحق"],table.qcrm-tbl tbody td[data-l="الرصيد"]{order:-2}' +
          'table.qcrm-tbl tbody td:first-child{order:-3}' +
          'table.qcrm-tbl tbody td[data-l=""]{order:9;margin-top:8px}' +
        '}' +
        '@media(max-width:600px){' +
          '.qcrm-back{padding:8px!important}.qcrm-modal{width:100%!important;max-width:100%!important;max-height:96vh!important}' +
          '.qcrm-prices{display:block}.qcrm-prices thead{display:none}.qcrm-prices tbody{display:block}' +
          '.qcrm-prices tr{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0}' +
          '.qcrm-prices td{display:block;border:0;padding:0;font-size:12.5px}' +
        '}';
      var st = document.createElement('style');
      st.id = STYLE_ID; st.textContent = css;
      (document.head || document.body).appendChild(st);
    } catch (e) {}
  }

  function head(title, desc, actions) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1><div class="desc">' + esc(desc) + '</div>' +
      (actions ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px">' + actions + '</div>' : '') +
      '</div></div>';
  }
  function kpi(label, value, note) {
    return '<div class="kpi"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(note || '') + '</div></div>';
  }
  function tagHtml(tag) {
    var cls = tag === 'دائم' ? 'ok' : tag === 'مشكلة' ? 'bad' : '';
    return '<span class="tag ' + cls + '">' + esc(tag) + '</span>';
  }
  function phoneCell(p) {
    if (!p) return '<span class="qcrm-sub">مفيش رقم</span>';
    if (!can('sensitive')) return '<span class="qcrm-num">•••</span>';
    return '<span class="qcrm-num" dir="ltr">' + esc(p) + '</span>';
  }
  function emptyBox(text) { return '<div class="qcrm-empty">' + text + '</div>'; }

  /* ============================ الواجهة: الشاشة ============================ */
  /* ============================ ملف العميل ============================ */
  function q(root, sel) { return root ? root.querySelector(sel) : null; }
  function setMsg(root, text, ok) {
    var m = q(root, '.qcrm-msg');
    if (!m) return;
    m.textContent = text || '';
    m.className = 'qcrm-msg' + (text ? (ok ? ' ok' : ' bad') : '');
  }
  function priceRows(c) {
    var rows = (c.prices || []).map(function (p, i) {
      return '<tr><td>' + esc(p.item) + '</td><td class="qcrm-num">' + money(p.price) + '</td>' +
        '<td><button class="btn sm ghost" data-crm-delprice="' + i + '">شيل</button></td></tr>';
    }).join('');
    return '<table class="qcrm-prices"><thead><tr><th>الصنف</th><th>سعره ليه</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="qcrm-sub">مفيش أسعار خاصة — بياخد سعر المتجر.</td></tr>') + '</tbody></table>' +
      '<div class="qcrm-mini" style="margin-top:6px">' +
      '<label style="flex:2 1 160px"><div class="fl">الصنف</div><input class="input" id="cNewItem" list="crmItems" placeholder="اسم الصنف"></label>' +
      '<label style="flex:1 1 90px"><div class="fl">سعره</div><input class="input num" id="cNewPrice" inputmode="decimal" placeholder="0"></label>' +
      '<button class="btn sm" id="cAddPrice">أضف</button></div>';
  }
  function itemsDatalist() {
    var names = [];
    try {
      docList(doc(), 'items').forEach(function (it) { if (it && it.name) names.push(it.name); });
    } catch (e) {}
    return '<datalist id="crmItems">' + names.slice(0, 400).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>';
  }
  /* الرصيد بالعربي: موجب = عليه/علينا، سالب = له (دفعة مقدمة). ممنوع رقم سالب على الشاشة */
  function balText(balance, party) {
    var b = num(balance);
    if (b < -0.004) return (party === 'supplier' ? 'دفعة مقدمة ' : 'له ') + money(Math.abs(b)) + (party === 'supplier' ? ' (ليه عندنا)' : '');
    return money(b);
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

  /* رصيد السطر في كشف الحساب — بالسالب بيتكتب بالكلام زي باقي الشاشات */
  function balShort(b, party) {
    var v = num(b);
    if (v < -0.004) return (party === 'supplier' ? 'دفعة مقدمة ' : 'له ') + money(Math.abs(v));
    return money(v);
  }
  function statementTable(st, party) {
    var rows = st.lines.map(function (l) {
      var amt = l.plus ? '+ ' + money(l.plus) : (l.minus ? '\u2212 ' + money(l.minus) : '');
      return '<div class="qcrm-line">' +
        '<div class="qcrm-lk">' + esc(l.kind) + (l.ref ? ' <span class="qcrm-sub">' + esc(l.ref) + '</span>' : '') + '</div>' +
        '<div class="qcrm-la' + (l.minus ? ' qcrm-clear' : '') + '">' + (amt || '<span class="qcrm-sub">\u2014</span>') + '</div>' +
        '<div class="qcrm-ld">' + esc(l.desc || '') + '</div>' +
        '<div class="qcrm-lt">' + esc(arD(l.date)) + '</div>' +
        '<div class="qcrm-lb"><span class="qcrm-sub">الرصيد</span> ' + balShort(l.balance, party) + '</div>' +
        '</div>';
    }).join('');
    if (st.carried) {
      rows = '<div class="qcrm-line"><div class="qcrm-lk">رصيد مرحّل قبل الفترة</div>' +
        '<div class="qcrm-la"></div><div class="qcrm-ld"></div><div class="qcrm-lt"></div>' +
        '<div class="qcrm-lb"><span class="qcrm-sub">الرصيد</span> ' + balShort(st.carried, party) + '</div></div>' + rows;
    }
    var creditHTML = '';
    if (party === 'customer' && st.credit && st.credit.lines && st.credit.lines.length) {
      var crows = st.credit.lines.map(function (x) {
        var dlt = num(x.delta), when = String(x.at || '');
        var dlocal = (window.QDay && window.QDay.local) ? String(window.QDay.local(when)).slice(0, 10) : when.slice(0, 10);
        return '<div class="qcrm-line">' +
          '<div class="qcrm-lk">رصيد دائن' + (x.ref ? ' <span class="qcrm-sub">' + esc(x.ref) + '</span>' : '') + '</div>' +
          '<div class="qcrm-la' + (dlt < 0 ? ' qcrm-clear' : '') + '">' + (dlt >= 0 ? '+ ' : '\u2212 ') + money(Math.abs(dlt)) + '</div>' +
          '<div class="qcrm-ld">' + esc(x.kind || '') + '</div>' +
          '<div class="qcrm-lt">' + esc(arD(dlocal)) + '</div>' +
          '<div class="qcrm-lb"><span class="qcrm-sub">له</span> ' + money(num(x.balanceAfter)) + '</div>' +
          '</div>';
      }).join('');
      creditHTML = '<div class="qcrm-sec" style="margin-top:10px"><div class="qcrm-h">رصيد دائن (له عندنا)</div>' +
        '<div class="qcrm-lines">' + crows + '</div>' +
        '<div class="qcrm-hint">المتاح له دلوقتي <b>' + money(num(st.credit.balance)) + '</b>' +
        ' \u00b7 الصافي بعد الرصيد <b>' + money(num(st.balance) - num(st.credit.balance)) + '</b>' +
        ' \u00b7 بيتخصم من فاتورة الكاشير الجاية.</div></div>';
    }
    return '<div class="qcrm-lines">' + (rows || '<div class="qcrm-empty" style="padding:14px 4px">مفيش حركة على الحساب.</div>') + '</div>' +
      '<div class="qcrm-hint">' + (party === 'customer' ? 'عليه ' : 'علينا ') + money(st.totalPlus) +
      ' \u00b7 اتدفع ' + money(st.totalMinus) + ' \u00b7 <b>' + (num(st.balance) < -0.004 ? balText(st.balance, party) : 'الباقي ' + money(st.balance)) + '</b></div>' + creditHTML;
  }
  function moveForm(party) {
    return '<div class="qcrm-mini">' +
      '<label style="flex:1 1 110px"><div class="fl">المبلغ</div><input class="input num" id="mvAmt" inputmode="decimal" placeholder="0"></label>' +
      '<label style="flex:1 1 130px"><div class="fl">' + (party === 'supplier' ? 'دفعة للمورد' : 'دفعة من العميل') + '</div>' +
      '<select class="input" id="mvMethod">' + METHODS.map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('') + '</select></label>' +
      '<label style="flex:1 1 130px"><div class="fl">التاريخ</div>' + window.QUI.dateField('mvDate', { value: arD(today()) }) + '</label>' +
      '<label style="flex:2 1 150px"><div class="fl">ملاحظة</div><input class="input" id="mvNote" placeholder="اختياري"></label>' +
      '<button class="btn sm primary" id="mvPay">سجّل دفعة</button>' +
      '<button class="btn sm ghost" id="mvCharge">تسوية</button>' +
      '</div>';
  }

  function openCustomer(id) {
    injectStyle();
    var isNew = !id;
    var c = isNew ? { id: '', name: '', phone: '', address: '', notes: '', tag: 'عادي', since: today(), opening: 0, prices: [], balance: 0, orders: 0, revenue: 0, lastOrder: '' } : customerById(id);
    if (!c) { toast('العميل مش موجود'); return; }
    var st = isNew ? { ok: true, lines: [], carried: 0, totalPlus: 0, totalMinus: 0, balance: 0 } : statement('customer', c.id, {});
    var draft = (c.prices || []).slice();
    var body = '<div class="qcrm-grid2">' +
      '<label><div class="fl">اسم العميل *</div><input class="input" id="cName" value="' + esc(c.name) + '" placeholder="مثال: سوبرماركت الأمانة"></label>' +
      '<label><div class="fl">التليفون (واتساب)</div><input class="input" id="cPhone" dir="ltr" inputmode="tel" value="' + esc(c.phone) + '" placeholder="01012345678"></label>' +
      '<label><div class="fl">العنوان</div><input class="input" id="cAddr" value="' + esc(c.address) + '" placeholder="الشارع والمنطقة"></label>' +
      '<label><div class="fl">التصنيف</div><select class="input" id="cTag">' +
        TAGS.map(function (t) { return '<option' + (c.tag === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">أول تعامل</div>' + window.QUI.dateField('cSince', { value: arD(c.since) }) + '</label>' +
      '<label><div class="fl">رصيد افتتاحي (مستحق قبل السجل)</div><input class="input num" id="cOpen" inputmode="decimal" value="' + num(c.opening) + '"></label>' +
      '</div>' +
      '<label style="display:block;margin-top:8px"><div class="fl">ملاحظات</div><textarea class="input" id="cNotes" rows="2" style="height:auto;min-height:64px;padding:8px">' + esc(c.notes) + '</textarea></label>' +
      itemsDatalist() +
      '<div class="qcrm-sec"><div class="qcrm-h">أسعار خاصة للعميل</div>' + priceRows({ prices: draft }) + '</div>' +
      (isNew ? '' :
        '<div class="qcrm-sec"><div class="qcrm-h">كشف الحساب</div>' + statementTable(st, 'customer') +
        '<div class="qcrm-mini" style="margin-top:8px"><button class="btn sm ghost" id="cCsv">تصدير الكشف CSV</button>' +
        (c.balance > 0.004 ? '<button class="btn sm" id="cWa">تذكير واتساب</button>' : '') +
        (c.orders === 0 ? '<button class="btn sm ghost" id="cDel">حذف الملف</button>' : '') + '</div></div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">حركة على الحساب</div>' + moveForm('customer') + '</div>') +
      '<div class="qcrm-msg"></div>';

    var api = markModal(window.QUI.modal({
      title: isNew ? 'عميل جديد' : 'ملف العميل — ' + c.name,
      sub: isNew ? 'الاسم والتليفون بس يكفّوا للبداية' : ((num(c.balance) < -0.004 ? 'له ' + money(Math.abs(num(c.balance))) : 'عليه ' + money(c.balance)) + (num(c.credit) > 0.004 ? ' · له ' + money(c.credit) : '') + ' · ' + fmt(c.orders) + ' طلب · إجمالي شراء ' + money(c.revenue)),
      okText: isNew ? 'أضف العميل' : 'حفظ',
      body: body,
      onOk: function (root) {
        var prices = draft;
        var since = window.QUI.dateValue('cSince');
        if (!since) { setMsg(root, 'تاريخ أول تعامل مش مفهوم — اكتبه زي 17 ديسمبر 2026'); return false; }
        var r = saveCustomer({
          id: c.id, name: (q(root, '#cName') || {}).value, phone: (q(root, '#cPhone') || {}).value,
          address: (q(root, '#cAddr') || {}).value, notes: (q(root, '#cNotes') || {}).value,
          tag: (q(root, '#cTag') || {}).value, since: since, opening: (q(root, '#cOpen') || {}).value,
          prices: prices
        });
        if (!r.ok) { setMsg(root, r.msg); return false; }
        toast(r.warn || (isNew ? 'العميل اتضاف' : 'الملف اتحفظ'));
        render();
        return true;
      },
      onMount: function (root) {
        window.QUI.bindDate('cSince');
        window.QUI.bindDate('mvDate');
        var redrawPrices = function () {
          var host = q(root, '.qcrm-sec');
          if (!host) return;
          var c2 = { prices: draft };
          host.innerHTML = '<div class="qcrm-h">أسعار خاصة للعميل</div>' + priceRows(c2);
          wirePrices();
        };
        function wirePrices() {
          [].forEach.call(root.querySelectorAll('[data-crm-delprice]'), function (b) {
            b.onclick = function () {
              draft.splice(num(b.getAttribute('data-crm-delprice')), 1);
              redrawPrices();
            };
          });
          var add = q(root, '#cAddPrice');
          if (add) add.onclick = function () {
            var item = (q(root, '#cNewItem') || {}).value || '';
            var price = num((q(root, '#cNewPrice') || {}).value);
            if (!String(item).trim()) { setMsg(root, 'اكتب اسم الصنف الأول'); return; }
            if (!(price > 0)) { setMsg(root, 'سعر الصنف لازم يكون أكبر من صفر'); return; }
            draft.push({ item: String(item).trim(), price: price });
            setMsg(root, '');
            redrawPrices();
          };
        }
        wirePrices();
        var pay = q(root, '#mvPay'), chg = q(root, '#mvCharge');
        if (pay) pay.onclick = function () {
          if (pay.disabled) return;
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'تاريخ الدفعة مش مفهوم'); return; }
          var amtC = (q(root, '#mvAmt') || {}).value, noteC = (q(root, '#mvNote') || {}).value || '';
          var keyC = 'ui-cu-' + c.id + '-' + String(amtC).replace(/\s/g, '') + '-' + date + '-' + String(noteC).trim();
          var mthC = (q(root, '#mvMethod') || {}).value;
          var doneC = function (r) {
            if (!r || !r.ok) { pay.disabled = false; setMsg(root, (r && r.msg) || 'الدفعة ماتسجلتش'); return; }
            toast('الدفعة اتسجلت');
            api.close(); openCustomer(c.id);
          };
          var askAgainC = function () {
            pay.disabled = false;
            askIn(root, 'الدفعة دي مسجلة بالفعل بنفس المبلغ والتاريخ. لو دي دفعة تانية بنفس القيمة، سجّلها لوحدها.',
              'دي دفعة تانية', function () {
                pay.disabled = true;
                doneC(addPayment({ party: 'customer', partyId: c.id, amount: amtC,
                  method: mthC, date: date, note: noteC, idem: keyC + '-' + Date.now() }));
              });
          };
          if (hasIdem('customer', keyC)) { askAgainC(); return; }
          pay.disabled = true;
          var r = addPayment({ party: 'customer', partyId: c.id, amount: amtC,
            method: mthC, date: date, note: noteC, idem: keyC });
          if (r && r.duplicate) { askAgainC(); return; }
          doneC(r);
        };
        if (chg) chg.onclick = function () {
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'التاريخ مش مفهوم'); return; }
          var r = addCharge({ party: 'customer', partyId: c.id, amount: (q(root, '#mvAmt') || {}).value,
            date: date, note: (q(root, '#mvNote') || {}).value || 'تسوية على الحساب' });
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('التسوية اتسجلت');
          api.close(); openCustomer(c.id);
        };
        var wa = q(root, '#cWa');
        if (wa) wa.onclick = function () {
          var r = reminder(c.id);
          if (!r.ok) { setMsg(root, r.msg + (r.text ? ' — تقدر تنسخ النص' : '')); if (r.text) copyText(r.text); return; }
          openUrl(r.url);
        };
        var csv = q(root, '#cCsv');
        if (csv) csv.onclick = function () {
          var r = exportStatement('customer', c.id, {});
          if (!r.ok) setMsg(root, r.msg);
        };
        var del = q(root, '#cDel');
        if (del) del.onclick = function () {
          if (del.getAttribute('data-armed') !== '1') {
            del.setAttribute('data-armed', '1');
            del.textContent = 'متأكد؟ اضغط تاني';
            return;
          }
          var r = deleteCustomer(c.id);
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('الملف اتحذف');
          api.close(); render();
        };
      }
    }));
    return api;
  }

  /* ============================ ملف المورد ============================ */
  function poComposer() {
    var rows = '';
    for (var i = 1; i <= 3; i++) {
      rows += '<div class="qcrm-mini" style="margin-bottom:6px">' +
        '<label style="flex:2 1 150px"><div class="fl">' + (i === 1 ? 'الصنف' : '') + '</div><input class="input" id="poItem' + i + '" placeholder="اسم الصنف"></label>' +
        '<label style="flex:1 1 80px"><div class="fl">' + (i === 1 ? 'كمية' : '') + '</div><input class="input num" id="poQty' + i + '" inputmode="decimal" placeholder="0"></label>' +
        '<label style="flex:1 1 90px"><div class="fl">' + (i === 1 ? 'سعر الشراء' : '') + '</div><input class="input num" id="poPrice' + i + '" inputmode="decimal" placeholder="0"></label>' +
        '</div>';
    }
    return rows + '<button class="btn sm primary" id="poAdd">سجّل أمر شراء</button>';
  }
  function poTable(list) {
    var rows = list.map(function (p) {
      var badge = p.paid ? '<span class="tag ok">مدفوع</span>'
        : p.status === 'ملغي' ? '<span class="tag bad">ملغي</span>'
        : p.status === 'مستلم' ? '<span class="tag warn">مستلم</span>' : '<span class="tag">مفتوح</span>';
      var items = (p.lines || []).map(function (l) { return l.item + ' \u00d7 ' + num(l.qty); }).join(' \u00b7 ');
      var acts = '';
      if (!p.paid && p.status !== 'ملغي') acts += '<button class="btn sm ghost" data-po-paid="' + esc(p.id) + '">سداد</button> ';
      if (!p.paid && p.status === 'مفتوح') acts += '<button class="btn sm ghost" data-po-got="' + esc(p.id) + '">مستلم</button> ';
      if (!p.paid && p.status !== 'ملغي') acts += '<button class="btn sm ghost" data-po-cancel="' + esc(p.id) + '">إلغاء</button>';
      return '<div class="qcrm-line po">' +
        '<div class="qcrm-lk">' + esc(p.no) + ' ' + badge + '</div>' +
        '<div class="qcrm-la">' + money(p.total) + '</div>' +
        '<div class="qcrm-ld">' + esc(items || '\u2014') + '</div>' +
        '<div class="qcrm-lt">' + esc(arD(p.date)) + '</div>' +
        '<div class="qcrm-lacts">' + acts + '</div>' +
        '</div>';
    }).join('');
    return '<div class="qcrm-lines">' + (rows || '<div class="qcrm-empty" style="padding:14px 4px">مفيش أوامر شراء مسجلة.</div>') + '</div>';
  }

  function openSupplier(id) {
    injectStyle();
    var isNew = !id;
    var s = isNew
      ? { id: '', name: '', phone: '', itemsText: '', leadDays: 0, terms: 'كاش', opening: 0, notes: '', balance: 0, posCount: 0 }
      : supplierById(id);
    if (!s) { toast('المورد مش موجود'); return; }
    var st = isNew ? { ok: true, lines: [], carried: 0, totalPlus: 0, totalMinus: 0, balance: 0 } : statement('supplier', s.id, {});
    var pos = isNew ? [] : db().pos.filter(function (p) { return same(p.supplierId, s.id); })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var body = '<div class="qcrm-grid2">' +
      '<label><div class="fl">اسم المورد *</div><input class="input" id="sName" value="' + esc(s.name) + '" placeholder="مثال: شركة النيل للتوزيع"></label>' +
      '<label><div class="fl">التليفون</div><input class="input" id="sPhone" dir="ltr" inputmode="tel" value="' + esc(s.phone) + '" placeholder="01012345678"></label>' +
      '<label><div class="fl">الأصناف اللي بيوردها</div><input class="input" id="sItems" value="' + esc(s.itemsText) + '" placeholder="أرز، سكر، زيت"></label>' +
      '<label><div class="fl">مدة التوريد (يوم)</div><input class="input num" id="sLead" inputmode="decimal" value="' + num(s.leadDays) + '"></label>' +
      '<label><div class="fl">شروط الدفع</div><select class="input" id="sTerms">' +
        TERMS.map(function (t) { return '<option' + (s.terms === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">رصيد مستحق له قبل السجل</div><input class="input num" id="sOpen" inputmode="decimal" value="' + num(s.opening) + '"></label>' +
      '</div>' +
      '<label style="display:block;margin-top:8px"><div class="fl">ملاحظات</div><textarea class="input" id="sNotes" rows="2" style="height:auto;min-height:64px;padding:8px">' + esc(s.notes) + '</textarea></label>' +
      (isNew ? '' :
        '<div class="qcrm-sec"><div class="qcrm-h">كشف الحساب</div>' + statementTable(st, 'supplier') +
        '<div class="qcrm-mini" style="margin-top:8px"><button class="btn sm ghost" id="sCsv">تصدير الكشف CSV</button>' +
        (s.posCount === 0 ? '<button class="btn sm ghost" id="sDel">حذف الملف</button>' : '') + '</div></div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">حركة على الحساب</div>' + moveForm('supplier') + '</div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">أوامر الشراء</div>' + poTable(pos) + '</div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">أمر شراء جديد</div>' + poComposer() + '</div>') +
      '<div class="qcrm-msg"></div>';

    var api = markModal(window.QUI.modal({
      title: isNew ? 'مورد جديد' : 'ملف المورد — ' + s.name,
      sub: isNew ? 'الاسم يكفي للبداية — الباقي يتكمّل وقت الحاجة' : ((num(s.balance) < -0.004 ? balText(s.balance, 'supplier') : 'ليه ' + money(s.balance)) + ' · ' + fmt(s.posCount) + ' أمر شراء · التوريد ' + (s.leadDays ? s.leadDays + ' يوم' : 'مش محدد')),
      okText: isNew ? 'أضف المورد' : 'حفظ',
      body: body,
      onOk: function (root) {
        var r = saveSupplier({
          id: s.id, name: (q(root, '#sName') || {}).value, phone: (q(root, '#sPhone') || {}).value,
          itemsText: (q(root, '#sItems') || {}).value, leadDays: (q(root, '#sLead') || {}).value,
          terms: (q(root, '#sTerms') || {}).value, opening: (q(root, '#sOpen') || {}).value,
          notes: (q(root, '#sNotes') || {}).value
        });
        if (!r.ok) { setMsg(root, r.msg); return false; }
        toast(r.warn || (isNew ? 'المورد اتضاف' : 'الملف اتحفظ'));
        render();
        return true;
      },
      onMount: function (root) {
        window.QUI.bindDate('mvDate');
        var pay = q(root, '#mvPay'), chg = q(root, '#mvCharge');
        if (pay) pay.onclick = function () {
          if (pay.disabled) return;
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'تاريخ الدفعة مش مفهوم'); return; }
          /* المفتاح ثابت من قيم النموذج نفسها: نفس الدفعة بنفس المبلغ والتاريخ والملاحظة = نفس المفتاح،
             حتى بعد reload للصفحة. دفعة تانية بنفس المبلغ محتاجة تأكيد صريح. */
          var amtV = (q(root, '#mvAmt') || {}).value, noteV = (q(root, '#mvNote') || {}).value || '';
          var key = 'ui-sp-' + s.id + '-' + String(amtV).replace(/\s/g, '') + '-' + date + '-' + String(noteV).trim();
          var mthV = (q(root, '#mvMethod') || {}).value;
          var doneS = function (r) {
            if (!r || !r.ok) { pay.disabled = false; setMsg(root, (r && r.msg) || 'الدفعة ماتسجلتش'); return; }
            toast('الدفعة اتسجلت');
            api.close(); openSupplier(s.id);
          };
          var askAgainS = function () {
            pay.disabled = false;
            askIn(root, 'الدفعة دي مسجلة بالفعل بنفس المبلغ والتاريخ. لو دي دفعة تانية بنفس القيمة، سجّلها لوحدها.',
              'دي دفعة تانية', function () {
                pay.disabled = true;
                doneS(addPayment({ party: 'supplier', partyId: s.id, amount: amtV,
                  method: mthV, date: date, note: noteV, idem: key + '-' + Date.now(), allowOver: true }));
              });
          };
          var submitS = function () {
            pay.disabled = true;
            var r = addPayment({ party: 'supplier', partyId: s.id, amount: amtV,
              method: mthV, date: date, note: noteV, idem: key, allowOver: true });
            if (r && r.duplicate) { askAgainS(); return; }
            doneS(r);
          };
          /* دفع أكتر من المستحق = دفعة مقدمة للمورد (التاجر بيدفع قبل ما يستلم). مش خطأ، بس محتاج تأكيد */
          var dueNow = num((supplierById(s.id) || {}).balance);
          var amtNum = num(amtV);
          if (hasIdem('supplier', key)) { askAgainS(); return; }
          if (amtNum > dueNow + 0.004) {
            /* نقول المبلغين بالظبط: قد إيه هيتخصم من المستحق وقد إيه زيادة مقدمة */
            var duePart = Math.max(0, Math.min(amtNum, dueNow));
            var extraPart = Math.max(0, Math.round((amtNum - Math.max(0, dueNow)) * 100) / 100);
            var overMsg = dueNow < -0.004
              ? 'عندنا دفعة مقدمة ' + money(Math.abs(dueNow)) + ' على المورد ده بالفعل — الـ' + money(amtNum) +
                ' هيتضافوا عليها. تحب تكمل؟'
              : (duePart > 0.004
                ? 'المستحق على المورد ' + money(dueNow) + ' — هيتخصم منه ' + money(duePart) +
                  '، والباقي ' + money(extraPart) + ' دفعة مقدمة (رصيد لك عنده). تحب تكمل؟'
                : 'مفيش مستحق على المورد — الـ' + money(amtNum) + ' هتتسجل دفعة مقدمة (رصيد لك عنده). تحب تكمل؟');
            askIn(root, overMsg, 'كمّل الدفعة', submitS);
            return;
          }
          submitS();
        };
        if (chg) chg.onclick = function () {
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'التاريخ مش مفهوم'); return; }
          var r = addCharge({ party: 'supplier', partyId: s.id, amount: (q(root, '#mvAmt') || {}).value,
            date: date, note: (q(root, '#mvNote') || {}).value || 'تسوية على الحساب' });
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('التسوية اتسجلت');
          api.close(); openSupplier(s.id);
        };
        var addPo = q(root, '#poAdd');
        if (addPo) addPo.onclick = function () {
          var lines = [];
          for (var i = 1; i <= 3; i++) {
            var it = (q(root, '#poItem' + i) || {}).value || '';
            var qy = (q(root, '#poQty' + i) || {}).value;
            var pr = (q(root, '#poPrice' + i) || {}).value;
            if (String(it).trim()) lines.push({ item: it, qty: qy, price: pr });
          }
          var r = addPO({ supplierId: s.id, lines: lines });
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('أمر الشراء ' + r.po.no + ' اتسجل');
          api.close(); openSupplier(s.id);
        };
        [].forEach.call(root.querySelectorAll('[data-po-paid]'), function (b) {
          b.onclick = function () {
            var r = payPO(b.getAttribute('data-po-paid'));
            if (!r.ok) { setMsg(root, r.msg); return; }
            toast('أمر الشراء اتدفع');
            api.close(); openSupplier(s.id);
          };
        });
        [].forEach.call(root.querySelectorAll('[data-po-got]'), function (b) {
          b.onclick = function () {
            var r = setPOStatus(b.getAttribute('data-po-got'), 'مستلم');
            if (!r.ok) { setMsg(root, r.msg); return; }
            api.close(); openSupplier(s.id);
          };
        });
        [].forEach.call(root.querySelectorAll('[data-po-cancel]'), function (b) {
          b.onclick = function () {
            var r = setPOStatus(b.getAttribute('data-po-cancel'), 'ملغي');
            if (!r.ok) { setMsg(root, r.msg); return; }
            api.close(); openSupplier(s.id);
          };
        });
        var csv = q(root, '#sCsv');
        if (csv) csv.onclick = function () {
          var r = exportStatement('supplier', s.id, {});
          if (!r.ok) setMsg(root, r.msg);
        };
        var del = q(root, '#sDel');
        if (del) del.onclick = function () {
          if (del.getAttribute('data-armed') !== '1') {
            del.setAttribute('data-armed', '1');
            del.textContent = 'متأكد؟ اضغط تاني';
            return;
          }
          var r = deleteSupplier(s.id);
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('الملف اتحذف');
          api.close(); render();
        };
      }
    }));
    return api;
  }
  function openParty(party, id) { return party === 'supplier' ? openSupplier(id) : openCustomer(id); }
  /* النافذة نفسها بتتاخد بعلامة خاصة بينا عشان قواعد الموبايل تخصّها لوحدها */
  function markModal(api) {
    try {
      var back = api && api.el;
      if (!back || !back.classList) return api;
      back.classList.add('qcrm-back');
      var card = back.querySelector('.qm-card');
      if (card) card.classList.add('qcrm-modal');
    } catch (e) {}
    return api;
  }

  /* ============================ اللوحة والصفوف ============================ */
  function listPanel() {
    var isSup = UI.tab === 'suppliers';
    var list = isSup
      ? allSuppliers({ q: UI.q, due: UI.due, terms: UI.terms })
      : allCustomers({ q: UI.q, tag: UI.tag, due: UI.due });
    var total = isSup ? allSuppliers({}).length : allCustomers({}).length;
    var rows;
    if (isSup) {
      rows = list.map(function (s) {
        return '<tr>' +
          '<td data-l="المورد"><div class="qcrm-name">' + esc(s.name) + '</div>' +
            '<div class="qcrm-sub">' + esc(s.id) + (s.itemsText ? ' · ' + esc(s.itemsText) : '') + '</div></td>' +
          '<td data-l="التليفون">' + phoneCell(s.phone) + '</td>' +
          '<td data-l="مدة التوريد" class="qcrm-num">' + (s.leadDays ? fmt(s.leadDays) + ' يوم' : '—') + '</td>' +
          '<td data-l="شروط الدفع">' + esc(s.terms) + '</td>' +
          '<td data-l="الرصيد" class="qcrm-num ' + (s.balance > 0.004 ? 'qcrm-due' : 'qcrm-clear') + '">' + balText(s.balance, 'supplier') + '</td>' +
          '<td data-l="آخر أمر شراء">' + (s.lastPO ? esc(arD(s.lastPO)) : '<span class="qcrm-sub">مفيش</span>') + '</td>' +
          '<td data-l="" class="act"><button class="btn sm" data-crm-file="' + esc(s.id) + '" data-crm-party="supplier">الملف</button></td>' +
          '</tr>';
      }).join('');
      return '<div class="panel"><div class="panel-head"><h2>سجل الموردين</h2><div class="spacer"></div>' +
        '<span class="chip">' + fmt(list.length) + ' من ' + fmt(total) + '</span></div>' +
        (rows
          ? '<div class="tbl-wrap"><table class="qcrm-tbl"><thead><tr><th>المورد</th><th>التليفون</th><th>مدة التوريد</th><th>شروط الدفع</th><th>الرصيد</th><th>آخر أمر شراء</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : emptyBox(total ? 'مفيش مورد مطابق للفلتر.' : 'مفيش موردين لسه.<br>اضغط «+ مورد جديد» وابدأ بملف مورد واحد.')) +
        '</div>';
    }
    rows = list.map(function (c) {
      var hasDue = c.balance > 0.004;
      return '<tr>' +
        '<td data-l="العميل"><div class="qcrm-name">' + esc(c.name) + ' ' + tagHtml(c.tag) + '</div>' +
          '<div class="qcrm-sub">' + esc(c.id) + (c.address ? ' · ' + esc(c.address) : '') +
          (c.prices.length ? ' · ' + fmt(c.prices.length) + ' سعر خاص' : '') + '</div></td>' +
        '<td data-l="التليفون">' + phoneCell(c.phone) + '</td>' +
        '<td data-l="الطلبات" class="qcrm-num">' + fmt(c.orders) + '</td>' +
        '<td data-l="إجمالي الشراء" class="qcrm-num">' + money(c.revenue) + '</td>' +
        '<td data-l="آخر طلب">' + (c.lastOrder ? esc(arD(c.lastOrder)) : '<span class="qcrm-sub">—</span>') + '</td>' +
        '<td data-l="المستحق" class="qcrm-num ' + (hasDue ? 'qcrm-due' : 'qcrm-clear') + '">' +
          (hasDue ? money(c.balance) : (num(c.credit) > 0.004 ? '<span class="qcrm-sub">له</span> ' + money(c.credit) : balText(c.balance, 'customer'))) + '</td>' +
        '<td data-l="" class="act"><button class="btn sm" data-crm-file="' + esc(c.id) + '" data-crm-party="customer">الملف</button>' +
          (hasDue ? ' <button class="btn sm ghost" data-crm-wa="' + esc(c.id) + '">واتساب</button>' : '') + '</td>' +
        '</tr>';
    }).join('');
    return '<div class="panel"><div class="panel-head"><h2>سجل العملاء</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(list.length) + ' من ' + fmt(total) + '</span></div>' +
      (rows
        ? '<div class="tbl-wrap"><table class="qcrm-tbl"><thead><tr><th>العميل</th><th>التليفون</th><th>الطلبات</th><th>إجمالي الشراء</th><th>آخر طلب</th><th>المستحق</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : emptyBox(total ? 'مفيش عميل مطابق للفلتر.' : 'مفيش عملاء لسه.<br>اضغط «+ عميل جديد» وتفتح ملف أول عميل.')) +
      '</div>';
  }

  function view() {
    injectStyle();
    var isSup = UI.tab === 'suppliers';
    var allC = allCustomers({}), allS = allSuppliers({});
    var dueC = 0, dueS = 0;
    allC.forEach(function (c) { if (c.balance > 0.004) dueC += c.balance; });
    allS.forEach(function (s) { if (s.balance > 0.004) dueS += s.balance; });

    var tabs = '<div class="qtabs" role="tablist">' +
      '<button class="qtab' + (isSup ? '' : ' on') + '" data-crm-tab="customers" role="tab">العملاء (' + fmt(allC.length) + ')</button>' +
      '<button class="qtab' + (isSup ? ' on' : '') + '" data-crm-tab="suppliers" role="tab">الموردين (' + fmt(allS.length) + ')</button>' +
      '</div>';
    var actions = '<button class="btn sm primary" data-crm-new="' + (isSup ? 'supplier' : 'customer') + '">+ ' + (isSup ? 'مورد جديد' : 'عميل جديد') + '</button>' +
      '<button class="btn sm" data-crm-csv="' + (isSup ? 'suppliers' : 'customers') + '">تصدير ملف</button>';
    var kpis = isSup
      ? kpi('موردين', fmt(allS.length), 'ملفات مسجلة') +
        kpi('مستحق لهم', money(dueS), 'اللي ليهم علينا') +
        kpi('أوامر شراء مفتوحة', fmt(allS.reduce(function (a, s) { return a + s.posOpen; }, 0)), 'لسه مااتدفعتش') +
        kpi('متوسط مدة التوريد', fmt(allS.length ? allS.reduce(function (a, s) { return a + s.leadDays; }, 0) / allS.length : 0) + ' يوم', 'من الملف')
      : kpi('عملاء', fmt(allC.length), 'ملفات مسجلة') +
        kpi('عليهم مستحق', money(dueC), 'اللي ليهم علينا') +
        kpi('مسددين', fmt(allC.filter(function (c) { return !(c.balance > 0.004); }).length), 'رصيدهم صفر') +
        kpi('إجمالي الشراء', money(allC.reduce(function (a, c) { return a + c.revenue; }, 0)), 'من الطلبات المسجلة');
    var bar = '<div class="qcrm-bar">' +
      '<label class="grow"><div class="fl">بحث</div>' +
      '<input class="input" id="crmQ" type="search" autocomplete="off" placeholder="' + (isSup ? 'اسم المورد، رقم، صنف' : 'اسم العميل، رقم، عنوان، صنف') + '" value="' + esc(UI.q) + '"></label>' +
      (isSup
        ? '<label><div class="fl">شروط الدفع</div><select class="input" id="crmTerms"><option value="">الكل</option>' +
          TERMS.map(function (t) { return '<option value="' + esc(t) + '"' + (UI.terms === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>'
        : '<label><div class="fl">التصنيف</div><select class="input" id="crmTag"><option value="">الكل</option>' +
          TAGS.map(function (t) { return '<option value="' + esc(t) + '"' + (UI.tag === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>') +
      '<label><div class="fl">الرصيد</div><select class="input" id="crmDue">' +
        '<option value=""' + (UI.due === '' ? ' selected' : '') + '>الكل</option>' +
        '<option value="due"' + (UI.due === 'due' ? ' selected' : '') + '>' + (isSup ? 'ليه فلوس' : 'عليه فلوس') + '</option>' +
        '<option value="paid"' + (UI.due === 'paid' ? ' selected' : '') + '>مسدد</option>' +
        (isSup ? '' : '<option value="nophone"' + (UI.due === 'nophone' ? ' selected' : '') + '>من غير رقم</option>') +
      '</select></label>' +
      ((UI.q || UI.tag || UI.terms || UI.due) ? '<button class="btn sm ghost" data-crm-reset="1">مسح الفلتر</button>' : '') +
      '</div>';
    return head('العملاء والموردين', 'ملف لكل عميل ومورد · كشف حساب · أسعار خاصة · تذكير واتساب بضغطة', actions) +
      tabs + '<div class="kpis">' + kpis + '</div>' + bar +
      '<div id="crmList">' + listPanel() + '</div>' +
      '<div class="qcrm-hint">الرصيد في كشف الحساب = رصيد افتتاحي + الطلبات الآجلة + فواتير الكاشير + التسويات − المدفوعات. فواتير الكاشير بتيجي بمدفوعها، والرصيد الدائن (له) بيظهر في قسم لوحده.</div>';
  }

  /* ============================ الربط والتشغيل ============================ */
  function quickWa(id) {
    var r = reminder(id);
    if (r.ok) { openUrl(r.url); return; }
    if (r.text) {
      if (copyText(r.text)) toast('مفيش رقم واتساب صحيح — نص الرسالة اتنسخ');
      else toast(r.msg);
      return;
    }
    toast(r.msg || 'مش قادر أجهّز الرسالة');
  }
  function refreshList() {
    var box = document.getElementById('crmList');
    if (!box) return render();
    box.innerHTML = listPanel();
    try { if (window.QMobile && window.QMobile.run) window.QMobile.run(); } catch (e) {}
    return true;
  }
  function bind() {
    [].forEach.call(document.querySelectorAll('[data-crm-tab]'), function (b) {
      b.onclick = function () {
        UI.tab = b.getAttribute('data-crm-tab') === 'suppliers' ? 'suppliers' : 'customers';
        UI.q = ''; UI.tag = ''; UI.terms = ''; UI.due = '';
        render();
      };
    });
    var qi = document.getElementById('crmQ');
    if (qi) {
      var timer = null;
      qi.oninput = function () {
        clearTimeout(timer);
        timer = setTimeout(function () { UI.q = qi.value; refreshList(); }, 180);
      };
    }
    var tg = document.getElementById('crmTag');
    if (tg) tg.onchange = function () { UI.tag = tg.value; render(); };
    var tm = document.getElementById('crmTerms');
    if (tm) tm.onchange = function () { UI.terms = tm.value; render(); };
    var du = document.getElementById('crmDue');
    if (du) du.onchange = function () { UI.due = du.value; render(); };
    [].forEach.call(document.querySelectorAll('[data-crm-reset]'), function (b) {
      b.onclick = function () { UI.q = ''; UI.tag = ''; UI.terms = ''; UI.due = ''; render(); };
    });
    [].forEach.call(document.querySelectorAll('[data-crm-new]'), function (b) {
      b.onclick = function () { if (b.getAttribute('data-crm-new') === 'supplier') openSupplier(''); else openCustomer(''); };
    });
    [].forEach.call(document.querySelectorAll('[data-crm-csv]'), function (b) {
      b.onclick = function () {
        var isS = b.getAttribute('data-crm-csv') === 'suppliers';
        var r = isS ? exportSuppliers({ q: UI.q, due: UI.due, terms: UI.terms }) : exportCustomers({ q: UI.q, tag: UI.tag, due: UI.due });
        if (!r.ok) { toast(r.msg); return; }
        toast('اتصدّر ' + fmt(r.count) + ' صف');
      };
    });
    try { if (window.QMobile && window.QMobile.run) window.QMobile.run(); } catch (e) {}
  }

  var rootEl = null;
  function ensureRoot() {
    if (rootEl && document.body.contains(rootEl)) return rootEl;
    rootEl = document.createElement('div');
    rootEl.id = 'qcrmRoot';
    rootEl.dir = 'rtl';
    rootEl.style.cssText = 'padding:16px;max-width:1200px;margin:0 auto';
    document.body.appendChild(rootEl);
    return rootEl;
  }
  function hostEl() {
    var v = document.getElementById('view');
    if (v) return v;
    return ensureRoot();
  }
  function render() {
    injectStyle();
    var host = hostEl();
    if (!host) return false;
    host.innerHTML = view();
    bind();
    try { window.scrollTo(0, 0); } catch (e) {}
    return true;
  }
  function open(tab) {
    if (tab === 'customers' || tab === 'suppliers') UI.tab = tab;
    var crumb = document.getElementById('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>العملاء والموردين</b>';
    return render();
  }

  function install() {
    injectStyle();
    try {
      var S = window.QShell;
      if (S && !S.__crmHooked && typeof S.go === 'function') {
        var orig = S.go;
        S.go = function (route) {
          if (typeof route === 'string' && (route === 'crm' || route.indexOf('crm:') === 0)) {
            return open(route.indexOf('crm:') === 0 ? route.slice(4) : '');
          }
          return orig.apply(S, arguments);
        };
        S.__crmHooked = true;
      }
    } catch (e) {}
    try {
      if (!window.__crmClickHooked) {
        window.__crmClickHooked = true;
        document.addEventListener('click', function (e) {
          var t = e.target && e.target.closest ? e.target.closest('[data-go]') : null;
          if (!t) return;
          var v = t.getAttribute('data-go') || '';
          if (v !== 'crm' && v.indexOf('crm:') !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          open(v.indexOf('crm:') === 0 ? v.slice(4) : '');
        }, true);
      }
    } catch (e2) {}
    try {
      if (!window.__crmDelegated) {
        window.__crmDelegated = true;
        document.addEventListener('click', function (e) {
          var t = e.target && e.target.closest ? e.target : null;
          if (!t || !t.closest) return;
          var f = t.closest('[data-crm-file]');
          if (f) { openParty(f.getAttribute('data-crm-party'), f.getAttribute('data-crm-file')); return; }
          var w = t.closest('[data-crm-wa]');
          if (w) { quickWa(w.getAttribute('data-crm-wa')); return; }
        });
      }
    } catch (e3) {}
    try {
      window.addEventListener('hashchange', function () {
        if (location.hash === '#crm') open('');
      });
    } catch (e4) {}
    try { if (location.hash === '#crm') setTimeout(function () { open(''); }, 0); } catch (e5) {}
  }

  /* ============================ الواجهة البرمجية ============================ */
  function totals() {
    var cs = allCustomers({}), ss = allSuppliers({});
    var dueC = 0, dueS = 0, openPos = 0;
    cs.forEach(function (c) { if (c.balance > 0.004) dueC += c.balance; });
    ss.forEach(function (s) { if (s.balance > 0.004) dueS += s.balance; openPos += s.posOpen; });
    return { customers: cs.length, suppliers: ss.length, dueFromCustomers: dueC, dueToSuppliers: dueS, openPurchaseOrders: openPos };
  }

  window.QCRM = {
    version: '1.0.0',
    open: open, view: view, render: render, bind: bind, refresh: refreshList,
    customers: allCustomers, suppliers: allSuppliers,
    customer: customerById, supplier: supplierById,
    saveCustomer: saveCustomer, deleteCustomer: deleteCustomer,
    saveSupplier: saveSupplier, deleteSupplier: deleteSupplier,
    statement: statement, addPayment: addPayment, addCharge: addCharge, supplierPay: supplierPay, hasIdem: hasIdem,
    /* قراءة خام لملف المورد وقيوده — دفتر الموردين بيقرا منها عشان الرصيد يبقى رقم واحد */
    supplierFile: function (id) { var dd = db(); return dd.suppliers[String(id)] || null; },
    ledgerEntries: function (party, id) { return ledgerOf(db(), party === 'supplier' ? 'supplier' : 'customer', id); },
    addPO: addPO, setPOStatus: setPOStatus, payPO: payPO,
    reminder: reminder, reminderText: reminderText, waNumber: waNumber, waValid: waValid,
    csvText: csvText, exportCustomers: exportCustomers, exportSuppliers: exportSuppliers, exportStatement: exportStatement,
    totals: totals,
    receivables: function () { return totals().dueFromCustomers; },
    payables: function () { return totals().dueToSuppliers; },
    openCustomer: openCustomer, openSupplier: openSupplier,
    tags: TAGS.slice(), terms: TERMS.slice(), methods: METHODS.slice(),
    resetFilter: function () { UI.q = ''; UI.tag = ''; UI.terms = ''; UI.due = ''; return render(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
