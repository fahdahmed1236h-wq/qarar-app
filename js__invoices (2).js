/* QARAR 2 · الفواتير والطباعة (وحدة مستقلة في ملف واحد)
   بتقرا وتكتب في المخزن الموحّد QStore تحت مفتاح «invoices.v1»، وبتاخد بيانات المحل
   والطلبات من QD لو موجودين، وبتستخدم QSec في التسجيل. الطباعة A4 من غير أي مكتبة خارجية.
   بتقرا: invoices.v1 و data.v1 (profile, orders) · بتكتب: invoices.v1 بس
   (+ حركة خزنة اختيارية لو المستخدم طلبها بنفسه وقت تسجيل الدفع). */
(function () {
  'use strict';

  var KEY = 'invoices.v1';
  var DEF = { seq: 0, items: [], settings: {
    prefix: 'INV', taxPct: 0,
    thanks: 'شكرًا لتعاملكم معنا، وتشريفكم يسعدنا دايمًا',
    note: 'الأسعار بالجنيه المصري. الاستبدال خلال 14 يوم بشرط سلامة المنتج.'
  } };

  /* ===== أدوات ===== */
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { n = num(n); return Math.round((n + (n >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
  function dec(n) {
    var v = r2(n), neg = v < 0, p = String(Math.abs(v)).split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + p.join('.');
  }
  function money(n) { var v = r2(n); return '\u2066' + (v < 0 ? '-' : '') + dec(Math.abs(v)) + '\u2069 ج'; }
  function moneyTxt(n) { return dec(n) + ' ج'; }
  /* رقم من غير عملة، مع عزل اتجاهي عشان السالب والفواصل تفضل مكانها في RTL */
  function amt(n) { var v = r2(n); return '\u2066' + (v < 0 ? '-' : '') + dec(Math.abs(v)) + '\u2069'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function localIso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function today() { try { return window.QDay ? window.QDay.iso() : localIso(new Date()); } catch (e) { return localIso(new Date()); } }
  function nowIso() { return new Date().toISOString(); }
  function uid(p) { return (p || 'IV') + '-' + String(Date.now()).slice(-7) + String(Math.floor(Math.random() * 90 + 10)); }
  function arDate(iso) {
    if (!iso) return 'غير محدد';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(String(iso).slice(0, 10)); } catch (e) {}
    return String(iso).slice(0, 10);
  }
  function me() { try { return (window.QSec && window.QSec.me) ? (window.QSec.me() || { name: '' }) : { name: '' }; } catch (e) { return { name: '' }; } }
  function audit(t, m) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, m || { module: 'invoices' }); } catch (e) {} }
  function toast(t) {
    if (window.QUI && window.QUI.toast) { window.QUI.toast(t); return; }
    try { alert(t); } catch (e) {}
  }
  function addDays(iso, n) {
    var d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
    if (!isFinite(d.getTime())) return iso;
    d.setDate(d.getDate() + n);
    return localIso(d);
  }
  function isoDate(v) {
    var t = String(v == null ? '' : v).trim();
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    try { if (window.QUI && window.QUI.parseArDate) { var p = window.QUI.parseArDate(t); if (p) return p; } } catch (e) {}
    try { if (window.QAr && window.QAr.parse) { var q = window.QAr.parse(t); if (q) return localIso(new Date(q)); } } catch (e2) {}
    var m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) { var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad2(m[2]) + '-' + pad2(m[1]); }
    /* تاريخ عربي: «18 ديسمبر 2026» — فك تاريخ محلي لو QUI/QAr مش موجودين */
    var MON = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var parts = t.replace(/\u200f|\u200e/g, '').split(/\s+/).filter(function (x) { return x; });
    if (parts.length >= 3) {
      var dd = num(parts[0]), mo = -1, yy2 = num(parts[2]);
      for (var i = 0; i < MON.length; i++) { if (parts[1].indexOf(MON[i]) === 0 || MON[i].indexOf(parts[1]) === 0) { mo = i + 1; break; } }
      if (mo < 0) { var nm = num(parts[1]); if (nm >= 1 && nm <= 12) mo = nm; }
      if (dd >= 1 && dd <= 31 && mo > 0 && yy2 > 1900 && yy2 < 2200) return yy2 + '-' + pad2(mo) + '-' + pad2(dd);
    }
    return '';
  }

  /* ===== التخزين: QStore الأول، وlocalStorage لو الوحدة شغالة لوحدها ===== */
  function rawGet(k) {
    try { if (window.QStore && window.QStore.kv) return window.QStore.kv(k); } catch (e) {}
    try { var v = localStorage.getItem('qarar2.kv.' + k); return v ? JSON.parse(v) : null; } catch (e2) { return null; }
  }
  function rawSet(k, v) {
    try { if (window.QStore && window.QStore.setKv) { var ok = window.QStore.setKv(k, v); return ok !== false; } } catch (e) {}
    try { localStorage.setItem('qarar2.kv.' + k, JSON.stringify(v)); return true; } catch (e2) { return false; }
  }
  function db() {
    var d = rawGet(KEY);
    if (!d || typeof d !== 'object') d = { seq: 0, items: [], settings: {} };
    d.items = Array.isArray(d.items) ? d.items : [];
    d.seq = num(d.seq) || 0;
    d.settings = d.settings || {};
    if (!d.settings.prefix) d.settings.prefix = DEF.settings.prefix;
    if (!d.settings.thanks) d.settings.thanks = DEF.settings.thanks;
    if (!d.settings.note) d.settings.note = DEF.settings.note;
    if (d.settings.taxPct == null) d.settings.taxPct = DEF.settings.taxPct;
    return d;
  }
  function save(d) {
    var ok = rawSet(KEY, d);
    if (!ok) { window.__qinvSaveError = { at: nowIso(), msg: 'الكتابة على الجهاز فشلت' }; return false; }
    window.__qinvSaveError = null;
    return true;
  }
  function settings() { return db().settings; }
  function setSettings(o) {
    var d = db();
    o = o || {};
    if (o.prefix != null) d.settings.prefix = String(o.prefix).toUpperCase().replace(/[^A-Z0-9-]/g, '') || 'INV';
    if (o.taxPct != null) d.settings.taxPct = Math.max(0, Math.min(100, num(o.taxPct)));
    if (o.thanks != null) d.settings.thanks = String(o.thanks);
    if (o.note != null) d.settings.note = String(o.note);
    save(d);
    return { ok: true, settings: d.settings };
  }

  /* ===== بيانات المحل (من إعدادات التطبيق) ===== */
  function shop() {
    var p = {};
    try { p = (window.QD && window.QD.load && (window.QD.load() || {}).profile) || {}; } catch (e) { p = {}; }
    return { name: p.shop || p.name || 'المحل', phone: p.phone || '', city: p.city || '', activity: p.activity || '' };
  }

  /* ===== الحساب: بنود ← خصم ← ضريبة ← مدفوع ← متبقي ===== */
  function calc(inv) {
    inv = inv || {};
    var lines = (inv.lines || []).map(function (l) {
      var qty = num(l.qty), price = num(l.price), disc = num(l.disc);
      if (disc > price) disc = price;
      return { name: String(l.name || '').trim(), qty: qty, price: price, disc: disc, net: r2((price - disc) * qty) };
    });
    var subtotal = r2(lines.reduce(function (a, l) { return a + l.net; }, 0));
    var discount = Math.min(r2(num(inv.discount)), subtotal);
    var taxable = r2(subtotal - discount);
    var taxPct = num(inv.taxPct);
    var tax = r2(taxable * taxPct / 100);
    var total = r2(taxable + tax);
    var paid = r2(num(inv.paid));
    if (paid > total) paid = total;
    return { lines: lines, subtotal: subtotal, discount: discount, taxable: taxable, taxPct: taxPct, tax: tax,
      total: total, paid: paid, due: r2(total - paid) };
  }

  /* ===== الترقيم: متسلسل، ومابيكررش رقم اتحجز قبل كده حتى لو اتلغى ===== */
  /* ===== ترقيم واحد للفاتورة في كل التطبيق: INV-2026-0001 =====
     عدّاد واحد مشترك مع فواتير الكاشير (QDocs 'INV')، ومابنعيدش ترقيم أي فاتورة قديمة. */
  function usedNo(no) {
    var q = String(no || '');
    if (!q) return true;
    var hit = false;
    try { hit = (db().items || []).some(function (x) { return String(x.no) === q; }); } catch (e) {}
    if (!hit) { try { hit = retailList().some(function (x) { return String(x.no) === q; }); } catch (e) {} }
    return hit;
  }
  function yearMax(y) {
    var mx = 0, re = new RegExp('^INV-' + y + '-(\\d+)$');
    [db().items || [], retailList()].forEach(function (list) {
      (list || []).forEach(function (x) {
        var m = String(x && x.no || '').match(re);
        if (m) { var v = Number(m[1]); if (v > mx) mx = v; }
      });
    });
    return mx;
  }
  function nextNo(d) {
    var y = new Date().getFullYear();
    if (window.QDocs && window.QDocs.next) {
      var no = '', n = 0, guard = 0;
      do {
        no = window.QDocs.next('INV');
        n = Number(String(no).split('-').pop()) || 0;
      } while (usedNo(no) && ++guard < 500);
      d.seq = n;
      return { n: n, no: no };
    }
    /* احتياطي لو وحدة المستندات مش محمّلة */
    var used = {}, mx = 0;
    d.items.forEach(function (x) {
      if (x && x.n) { used[x.n] = 1; if (num(x.n) > mx) mx = num(x.n); }
    });
    var n2 = Math.max(num(d.seq), mx) + 1;
    while (used[n2]) n2++;
    d.seq = n2;
    return { n: n2, no: 'INV-' + y + '-' + String(n2).padStart(4, '0') };
  }
  function peekNo() {
    var y = new Date().getFullYear();
    var cand = (window.QDocs && window.QDocs.peek) ? window.QDocs.peek('INV') : '';
    if (cand && !usedNo(cand)) return cand;
    return 'INV-' + y + '-' + String(yearMax(y) + 1).padStart(4, '0');
  }

  /* ===== إنشاء وتعديل ===== */
  function cleanLines(lines) {
    var out = [];
    var cat = null;
    try { cat = (window.QD && window.QD.load ? (window.QD.load().items || []) : []); } catch (e) { cat = null; }
    (lines || []).forEach(function (l) {
      var name = String(l.name == null ? '' : l.name).trim();
      var qty = num(l.qty), price = num(l.price);
      if (!name || qty <= 0) return;
      /* تكلفة البند = تكلفة الوحدة × الكمية، ومن كتالوج الأصناف الأول عشان الأرقام تطلع صح
         في الأرباح والهوامش. لو الصنف مش في الكتالوج، بناخد اللي جاي مع البند. */
      var cost = num(l.cost);
      if (cat) {
        var it = null;
        for (var i = 0; i < cat.length; i++) { if (cat[i] && cat[i].name === name) { it = cat[i]; break; } }
        if (it) cost = num(it.cost) * qty;
      }
      out.push({ name: name, qty: qty, price: price, disc: Math.max(0, num(l.disc)), cost: cost });
    });
    return out;
  }
  function createInvoice(o) {
    o = o || {};
    var lines = cleanLines(o.lines);
    if (!lines.length) return { ok: false, msg: 'ضيف بند واحد على الأقل (اسم الصنف والكمية)' };
    var d = db();
    var nn = nextNo(d);
    var who = me();
    var rec = {
      id: uid('IV'), n: nn.n, no: nn.no,
      at: nowIso(), date: isoDate(o.date) || today(), due: isoDate(o.due) || '',
      customer: { name: String((o.customer && o.customer.name) || o.client || '').trim(),
        phone: String((o.customer && o.customer.phone) || '').trim(),
        address: String((o.customer && o.customer.address) || '').trim() },
      lines: lines, discount: Math.max(0, num(o.discount)), taxPct: Math.max(0, num(o.taxPct)),
      paid: Math.max(0, num(o.paid)), method: String(o.method || 'كاش'),
      note: String(o.note || '').trim(), status: 'سارية', cancel: null,
      payments: [], orderId: String(o.orderId || ''), source: String(o.source || 'يدوي'),
      by: who.name || '', shopSnap: o.shopSnap || null,
      branchId: (window.QScope ? (window.QScope.match(o.branchId) || window.QScope.current()) : String(o.branchId || ''))
    };
    if (rec.paid > 0) rec.payments.push({ at: rec.at, amount: rec.paid, method: rec.method, by: rec.by });
    var c = calc(rec);
    if (rec.paid > c.total) rec.paid = c.total;
    d.items.push(rec);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الفاتورة على الجهاز' };
    audit('فاتورة ' + rec.no + ' · ' + moneyTxt(c.total) + (rec.customer.name ? ' · ' + rec.customer.name : ''), {});
    return { ok: true, invoice: rec, totals: c };
  }

  function updateInvoice(id, o) {
    o = o || {};
    var d = db(), inv = byId(id, d);
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية، مينفعش تتعدل' };
    if (inv.src === 'retail') return { ok: false, msg: 'فاتورة الكاشير بتتعدل وتتحصّل من شاشة الكاشير' };
    if (o.lines) {
      var lines = cleanLines(o.lines);
      if (!lines.length) return { ok: false, msg: 'الفاتورة لازم يكون فيها بند واحد على الأقل' };
      inv.lines = lines;
    }
    if (o.date != null) inv.date = isoDate(o.date) || inv.date;
    if (o.due != null) inv.due = isoDate(o.due) || '';
    if (o.customer) {
      inv.customer = {
        name: String(o.customer.name == null ? inv.customer.name : o.customer.name).trim(),
        phone: String(o.customer.phone == null ? inv.customer.phone : o.customer.phone).trim(),
        address: String(o.customer.address == null ? inv.customer.address : o.customer.address).trim()
      };
    }
    if (o.discount != null) inv.discount = Math.max(0, num(o.discount));
    if (o.taxPct != null) inv.taxPct = Math.max(0, num(o.taxPct));
    if (o.note != null) inv.note = String(o.note).trim();
    if (o.paid != null) {
      inv.paid = Math.max(0, num(o.paid));
      inv.payments = inv.paid > 0 ? [{ at: nowIso(), amount: inv.paid, method: o.method || inv.method || 'كاش', by: me().name || '' }] : [];
    }
    var c = calc(inv);
    if (inv.paid > c.total) { inv.paid = c.total; if (inv.payments.length) inv.payments[0].amount = c.total; }
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ التعديل على الجهاز' };
    audit('تعديل فاتورة ' + inv.no, {});
    return { ok: true, invoice: inv, totals: c };
  }

  /* إلغاء (مرتجع): الفاتورة بتفضل في السجل برقمها، وبتخرج من الحسابات */
  function cancelInvoice(id, reason) {
    var d = db(), inv = byId(id, d);
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية بالفعل' };
    if (inv.src === 'retail') return { ok: false, msg: 'فاتورة الكاشير بتتعدل وتتحصّل من شاشة الكاشير' };
    var why = String(reason || '').trim();
    if (!why) return { ok: false, msg: 'اكتب سبب الإلغاء (مرتجع / خطأ في البنود / إلغاء العميل)' };
    inv.status = 'ملغية';
    inv.cancel = { at: nowIso(), reason: why, by: me().name || '' };
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الإلغاء على الجهاز' };
    audit('إلغاء فاتورة ' + inv.no + ' · ' + why, {});
    return { ok: true, invoice: inv };
  }

  /* سداد على فاتورة (كاش / تحويل / محفظة) */
  function payInvoice(id, amount, o) {
    o = o || {};
    var d = db(), inv = byId(id, d);
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية، مينفعش يتسجل عليها دفع' };
    if (inv.src === 'retail') {
      /* فاتورة الكاشير بتتحصل في مستندها هي — قبل كده كان بيرجع رسالة، والديالوج كان بيتقفل
         من غير أي تغيير ولا سبب واضح */
      var rrp = (window.QRetail && window.QRetail.payInvoice)
        ? window.QRetail.payInvoice(inv.ref || inv.no, amount, { method: o.method, toCashbox: o.toCashbox !== false })
        : null;
      if (!rrp || !rrp.ok) return { ok: false, msg: (rrp && rrp.msg) || 'تحصيل فاتورة الكاشير مامشيش' };
      paint();
      return rrp;
    }
    var c = calc(inv);
    if (c.due <= 0) return { ok: false, msg: 'الفاتورة مدفوعة بالكامل' };
    var amt = r2(num(amount));
    if (!(amt > 0)) return { ok: false, msg: 'اكتب مبلغ أكبر من صفر' };
    if (amt > c.due) amt = c.due;
    var idem = String(o.idem || ('ui-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7)));
    inv.payments = inv.payments || [];
    if (inv.payments.filter(function (p) { return p && p.idem === idem; }).length) return { ok: true, duplicate: true, invoice: inv };
    inv.paid = r2(num(inv.paid) + amt);
    inv.payments.push({ at: nowIso(), amount: amt, method: o.method || 'كاش', by: me().name || '', idem: idem });
    var moved = { ok: false, msg: 'مش مطلوب' };
    if (o.toCashbox) {
      try {
        if (window.QCashbox && window.QCashbox.addMove) {
          /* 'مبيعات' مش نوع وارد في الخزنة — كان بيتحسب خصم من الدرج بدل إضافة */
          moved = window.QCashbox.addMove('تحصيل آجل', amt, 'تحصيل فاتورة ' + inv.no + (inv.customer.name ? ' · ' + inv.customer.name : ''), { tag: 'inv-' + inv.id });
        } else { moved = { ok: false, msg: 'الخزنة مش محمّلة' }; }
      } catch (e) { moved = { ok: false, msg: String(e.message || e) }; }
    }
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الدفع على الجهاز' };
    audit('تحصيل ' + moneyTxt(amt) + ' على فاتورة ' + inv.no, {});
    return { ok: true, invoice: inv, cash: moved };
  }

  function byId(id, d) {
    d = d || db();
    var q = String(id || '');
    var hit = d.items.filter(function (x) { return x.id === q || x.no === q; })[0] || null;
    if (hit) return hit;
    return all().filter(function (x) { return x.id === q || x.no === q || x.ref === q; })[0] || null;
  }
  /* ===== دمج فواتير الكاشير مع فواتير الوحدة: مصدر واحد للأرقام ===== */
  function retailList() {
    try {
      var r = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
      return Array.isArray(r) ? r : [];
    } catch (e) { return []; }
  }
  function fromRetail(r) {
    if (!r) return null;
    var lines = (r.lines || []).map(function (l) {
      return { name: String(l.label || l.sku || 'بند'), qty: num(l.qty), price: num(l.price), disc: num(l.disc), cost: num(l.cost) };
    });
    if (!lines.length) return null;
    var pays = (r.payments || []).map(function (p) {
      return { at: r.at, amount: num(p.amount), method: String(p.method || 'كاش'), by: String(r.by || '') };
    });
    var paid = r2(pays.reduce(function (a, p) { return a + p.amount; }, 0));
    /* طريقة الدفع على المستند لازم تقول الحقيقة: فاتورة آجلة من غير دفعات كانت بتتطبع «كاش» */
    var dueAmt = (r.due != null) ? num(r.due) : Math.max(0, r2(num(r.total) - paid));
    var methods = pays.map(function (p) { return String(p.method || 'كاش'); })
      .filter(function (m, i, a) { return a.indexOf(m) === i; });
    var methodTxt = methods.length
      ? (dueAmt > 0.004 ? 'آجل — ' + methods.join(' · ') : methods.join(' · '))
      : (dueAmt > 0.004 ? 'آجل' : 'كاش');
    /* ضريبة فاتورة الكاشير: بنحوّلها لنسبة على الصافي عشان الحساب الموحد يطلع نفس مبلغ الضريبة */
    var gross = num(r.gross) || lines.reduce(function (a, l) { return a + r2((num(l.price) - num(l.disc)) * num(l.qty)); }, 0);
    var vatAmt = num(r.vat);
    var taxPct = (gross > 0 && vatAmt > 0) ? Math.round((vatAmt / gross) * 10000) / 100 : 0;
    return {
      id: 'RT-' + String(r.id || r.no), n: 0, no: String(r.no || r.id || ''),
      at: String(r.at || nowIso()), date: (window.QDay && window.QDay.local ? window.QDay.local(r.at || nowIso()) : String(r.at || '').slice(0, 10)), due: '',
      customer: { name: String(r.client || '').trim(), phone: '', address: '' },
      lines: lines, discount: 0, taxPct: taxPct, paid: paid,
      method: methodTxt, creditSale: r.onCredit === true, note: '', status: r.closed === false ? 'سارية' : 'سارية',
      cancel: null, payments: pays, orderId: '', source: 'كاشير', by: String(r.by || ''), shopSnap: null,
      src: 'retail', ref: String(r.id || ''),
      branchId: r.branchId || (window.QScope ? window.QScope.match(r.branch) : '') || ''
    };
  }
  function all(opts) {
    opts = opts || {};
    var own = db().items.slice();
    var seen = {};
    own.forEach(function (x) { if (x && x.no) seen[String(x.no)] = 1; });
    retailList().forEach(function (r) {
      var m = fromRetail(r);
      if (!m) return;
      if (seen[m.no]) return;
      own.push(m);
    });
    /* عزل الفروع: الفرع النشط بيشوف فواتيره بس — التقارير المجمّعة بتطلب allBranches */
    if (!opts.allBranches && window.QScope) {
      try { own = window.QScope.filter(own); } catch (e) {}
    }
    return own;
  }
  function get(id) { return byId(id); }

  /* ===== فاتورة من طلب موجود ===== */
  function ordersList() {
    try { return ((window.QD && window.QD.load && window.QD.load()) || {}).orders || []; } catch (e) { return []; }
  }
  function orderDraft(orderId) {
    var o = ordersList().filter(function (x) { return x.id === orderId; })[0];
    if (!o) return null;
    var qty = num(o.qty) || 1;
    var total = num(o.total);
    return {
      orderId: o.id,
      date: o.date || today(),
      due: o.due || '',
      customer: { name: o.customer || '', phone: '', address: '' },
      lines: [{ name: o.item || 'بند من الطلب ' + o.id, qty: qty, price: r2(total / qty), disc: 0 }],
      paid: o.status === 'مدفوع' ? total : 0,
      note: 'فاتورة من الطلب ' + o.id + (o.seller ? ' · البائع: ' + o.seller : '') + (o.branch ? ' · ' + o.branch : ''),
      source: 'طلب ' + o.id
    };
  }

  /* ===== بحث وفلترة وإحصاء ===== */
  function list(f) {
    f = f || {};
    var q = String(f.q || '').trim().toLowerCase();
    var from = isoDate(f.from), to = isoDate(f.to), st = String(f.status || '');
    return all().filter(function (x) {
      if (st && x.status !== st) return false;
      var day = dayOf(x);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (q) {
        var hay = [x.no, x.customer && x.customer.name, x.customer && x.customer.phone, x.note, x.orderId]
          .concat((x.lines || []).map(function (l) { return l.name; })).join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) {
      var x = String(a.date) + ' ' + String(a.at), y = String(b.date) + ' ' + String(b.at);
      return y.localeCompare(x);
    });
  }
  /* يوم الفاتورة: لو التاريخ محفوظ كيوم (YYYY-MM-DD) زي ما هو، ولو ISO نحوّله للمحلي */
  function dayOf(x) {
    if (!x) return '';
    var d = String(x.date || '');
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return d;
    var at = x.at || d;
    if (window.QDay && window.QDay.local) return window.QDay.local(at);
    return String(at || '').slice(0, 10);
  }
  function stats(rows) {
    rows = rows || list({});
    var live = rows.filter(function (x) { return x.status !== 'ملغية'; });
    var t = { count: rows.length, live: live.length, cancelled: rows.length - live.length,
      total: 0, paid: 0, due: 0, tax: 0, today: 0, todayCount: 0, month: 0 };
    var td = today(), mk = td.slice(0, 7);
    live.forEach(function (x) {
      var c = calc(x);
      t.total += c.total; t.paid += c.paid; t.due += c.due; t.tax += c.tax;
      var dOf = dayOf(x);
      if (dOf.slice(0, 7) === mk) t.month += c.total;
      if (dOf === td) { t.today += c.total; t.todayCount++; }
    });
    return { count: t.count, live: t.live, cancelled: t.cancelled, total: r2(t.total), paid: r2(t.paid),
      due: r2(t.due), tax: r2(t.tax), today: r2(t.today), todayCount: t.todayCount, month: r2(t.month) };
  }

  /* ===== CSS الطباعة: بيتحقن مرة واحدة، مستقل عن باقي الموقع ===== */
  function injectCss() {
    if (document.getElementById('qinvCss')) return;
    var css = '' +
      '#qinvPrint{display:none}' +
      '.qinv-sheet{background:#fff;color:#12161f;width:100%;max-width:210mm;margin:0 auto;padding:14mm 12mm;box-sizing:border-box;' +
        'font-family:"Cairo","Tajawal",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif;position:relative;border-radius:6px;' +
        'box-shadow:0 10px 40px rgba(0,0,0,.28);direction:rtl;text-align:right}' +
      '.qinv-sheet *{box-sizing:border-box}' +
      '.qinv-top{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;padding-bottom:12px;border-bottom:3px solid #B58A2B}' +
      '.qinv-brand{display:flex;gap:10px;align-items:flex-start}' +
      '.qinv-logo{width:46px;height:46px;border-radius:12px;background:#12161f;color:#F3D27A;display:flex;align-items:center;' +
        'justify-content:center;font-size:22px;font-weight:800;flex:0 0 auto}' +
      '.qinv-shop{font-size:19px;font-weight:800;letter-spacing:0;color:#12161f;line-height:1.3}' +
      '.qinv-meta-sm{font-size:11.5px;color:#4a5364;margin-top:3px;line-height:1.7}' +
      '.qinv-title{text-align:left}' +
      '.qinv-title h2{margin:0;font-size:24px;font-weight:800;color:#12161f;letter-spacing:0}' +
      '.qinv-no{display:inline-block;margin-top:6px;background:#12161f;color:#F3D27A;font-size:12.5px;font-weight:700;' +
        'padding:4px 10px;border-radius:6px;letter-spacing:.04em}' +
      '.qinv-dates{font-size:11px;color:#4a5364;margin-top:6px;line-height:1.8}' +
      '.qinv-parties{display:flex;gap:12px;margin:14px 0 0}' +
      '.qinv-box{flex:1;border:1px solid #dfe3ea;border-radius:8px;padding:9px 11px;background:#fbfbfd}' +
      '.qinv-box h4{margin:0 0 5px;font-size:10.5px;font-weight:700;color:#8a7a45;letter-spacing:.06em}' +
      '.qinv-box .nm{font-size:13px;font-weight:700;color:#12161f}' +
      '.qinv-box .ln{font-size:11px;color:#4a5364;margin-top:2px}' +
      '.qinv-tbl{width:100%;border-collapse:collapse;margin-top:14px;font-size:11.5px}' +
      '.qinv-tbl thead th{background:#12161f;color:#F3D27A;font-size:10.5px;font-weight:700;padding:8px 8px;text-align:right;border:0}' +
      '.qinv-tbl thead th:first-child{border-radius:0 8px 0 0}.qinv-tbl thead th:last-child{border-radius:8px 0 0 0}' +
      '.qinv-tbl tbody td{padding:8px;border-bottom:1px solid #e8ebf0;color:#1c2230;vertical-align:top}' +
      '.qinv-tbl tbody tr:nth-child(even) td{background:#fafbfc}' +
      '.qinv-tbl .c{text-align:center;white-space:nowrap}.qinv-tbl .e{text-align:left;white-space:nowrap;font-weight:700}' +
      '.qinv-tbl .ix{color:#8a94a6;width:26px;text-align:center}' +
      '.qinv-foot{display:flex;gap:14px;margin-top:12px;align-items:flex-start}' +
      '.qinv-totals{flex:0 0 62mm;border:1px solid #dfe3ea;border-radius:8px;overflow:hidden}' +
      '.qinv-totals .r{display:flex;justify-content:space-between;padding:6px 10px;font-size:11.5px;border-bottom:1px solid #eef1f5}' +
      '.qinv-totals .r:last-child{border-bottom:0}' +
      '.qinv-totals .r.g{background:#fbf6e7;font-weight:800;font-size:13px;color:#12161f}' +
      '.qinv-totals .r.d{background:#12161f;color:#F3D27A;font-weight:800;font-size:13.5px}' +
      '.qinv-thanks{flex:1;font-size:11.5px;color:#3c4453;line-height:1.9}' +
      '.qinv-thanks b{display:block;font-size:12.5px;color:#12161f;margin-bottom:4px}' +
      '.qinv-sign{margin-top:14px;display:flex;justify-content:space-between;gap:20px;font-size:10.5px;color:#6b7488}' +
      '.qinv-sign div{flex:1;border-top:1px dashed #c9d0da;padding-top:6px;text-align:center}' +
      '.qinv-badge{position:absolute;top:44%;right:50%;transform:translate(50%,-50%) rotate(-18deg);font-size:62px;' +
        'font-weight:800;color:rgba(190,40,40,.16);border:6px solid rgba(190,40,40,.16);padding:4px 18px;border-radius:10px;' +
        'pointer-events:none;letter-spacing:.1em}' +
      '.qie-row{display:grid;grid-template-columns:2.2fr .8fr 1fr .9fr auto;gap:6px;margin-bottom:6px}' +
      '@media (max-width:560px){.qie-row{grid-template-columns:1.7fr .7fr .9fr .8fr auto;gap:4px}.qie-row .input{padding:0 6px;font-size:12px}}' +
      '@media (max-width:760px){td.qinv-act{position:static;background:transparent;box-shadow:none}}' +
      '.qinv-bar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}' +
      '@media (max-width:560px){.qinv-sheet{padding:16px 14px}.qinv-top{flex-direction:column}.qinv-title{text-align:right}' +
        '.qinv-parties{flex-direction:column}.qinv-foot{flex-direction:column}.qinv-totals{flex:1 1 auto;width:100%}' +
        '.qinv-tbl thead th,.qinv-tbl tbody td{padding:6px 5px;font-size:10.5px}}' +
      '@media screen and (max-width:600px){.qinv-tblwrap{overflow-x:auto;-webkit-overflow-scrolling:touch;border-radius:8px;margin-top:14px}' +
        '.qinv-tblwrap .qinv-tbl{min-width:540px;margin-top:0}}' +
      '@media print{' +
        '.qinv-tblwrap{overflow:visible!important;margin:0!important;border-radius:0!important}' +
        '.qinv-tblwrap .qinv-tbl{min-width:0!important;margin-top:14px!important}' +
        '@page{size:A4;margin:10mm}' +
        'body.qinv-printing>*{display:none!important}' +
        'body.qinv-printing #qinvPrint{display:block!important}' +
        'body.qinv-printing .qinv-sheet{box-shadow:none;border-radius:0;padding:0;max-width:none;width:100%}' +
        'body.qinv-printing .qinv-sheet,.qinv-sheet{-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
        '.qinv-tbl thead{display:table-header-group}' +
        '.qinv-tbl tr{break-inside:avoid;page-break-inside:avoid}' +
      '}';
    var st = document.createElement('style');
    st.id = 'qinvCss';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ===== ورقة الفاتورة (نفس الشكل في الشاشة والطباعة) ===== */
  /* طريقة الدفع على المستند بتتحسب من الدفعات والمتبقي، مش من حقل محفوظ:
     فاتورة آجلة قديمة (أو نسخة اتحفظت قبل التعديل) كانت بتطبع «كاش» وهي عليها متبقي */
  function payMethodText(inv, c) {
    /* النص بيتحسب من الدفعات والإجمالي بس. الحقل المحفوظ method مابيتقراش خالص:
       فواتير قديمة عندها method = "كاش" متخزن وهي عليها متبقي، وكانت بتطبع كاش. */
    var pays = (inv && inv.payments) || [];
    var methods = pays.map(function (p) { return String((p && p.method) || '').trim(); })
      .filter(function (m) { return !!m; })
      .filter(function (m, i, a) { return a.indexOf(m) === i; });
    var paid = pays.reduce(function (a, p) { return a + num(p && p.amount); }, 0);
    var total = (c && num(c.total) > 0) ? num(c.total) : num(inv && inv.total);
    if (!(total > 0)) {
      total = ((inv && inv.lines) || []).reduce(function (a, l) {
        var unit = num(l && (l.unitNet != null ? l.unitNet : (num(l.price) - num(l.disc))));
        return a + unit * num(l && l.qty);
      }, 0);
    }
    var due = Math.max(0, Math.round((total - paid) * 100) / 100);
    if (due > 0.004) return methods.length ? ('آجل — ' + methods.join(' · ')) : 'آجل';
    if (methods.length) {
      /* كانت آجلة واتحصّلت بعدين؟ الفاتورة الحديثة عندها العلم، والقديمة بنعرفها من وقت أول دفعة */
      var wasCredit = inv && inv.creditSale === true;
      if (!wasCredit && inv && inv.at && pays.length) {
        var t0 = new Date(inv.at).getTime(), t1 = new Date(pays[0].at || '').getTime();
        if (isFinite(t0) && isFinite(t1) && (t1 - t0) > 60000) wasCredit = true;
      }
      return wasCredit ? ('آجل — اتحصّلت ' + methods.join(' · ')) : methods.join(' · ');
    }
    return 'غير محدد';
  }
  function sheetHtml(inv) {
    var c = calc(inv), s = shop(), snap = inv.shopSnap || {};
    var name = snap.name || s.name, phone = snap.phone || s.phone, city = snap.city || s.city;
    var st = settings();
    var cancelled = inv.status === 'ملغية';
    var rows = c.lines.map(function (l, i) {
      return '<tr>' +
        '<td class="ix">' + (i + 1) + '</td>' +
        '<td>' + esc(l.name) + '</td>' +
        '<td class="c">' + esc(dec(l.qty)) + '</td>' +
        '<td class="c">' + esc(amt(l.price)) + '</td>' +
        '<td class="c">' + (l.disc ? esc(amt(l.disc)) : '-') + '</td>' +
        '<td class="e">' + esc(amt(l.net)) + '</td>' +
        '</tr>';
    }).join('');
    var totals = '' +
      '<div class="r"><span>الإجمالي قبل الخصم</span><span>' + esc(money(c.subtotal)) + '</span></div>' +
      (c.discount ? '<div class="r"><span>خصم الفاتورة</span><span>' + esc(money(-c.discount)) + '</span></div>' : '') +
      (c.taxPct ? '<div class="r"><span>ضريبة (' + esc(dec(c.taxPct)) + '٪)</span><span>' + esc(money(c.tax)) + '</span></div>' : '') +
      '<div class="r g"><span>الإجمالي</span><span>' + esc(money(c.total)) + '</span></div>' +
      '<div class="r"><span>المدفوع</span><span>' + esc(money(c.paid)) + '</span></div>' +
      '<div class="r d"><span>المتبقي</span><span>' + esc(money(c.due)) + '</span></div>';
    var cust = inv.customer || {};
    return '<div class="qinv-sheet" dir="rtl">' +
      (cancelled ? '<div class="qinv-badge">ملغية</div>' : '') +
      '<div class="qinv-top">' +
        '<div class="qinv-brand">' +
          '<div class="qinv-logo">' + esc((name || 'ق').trim().charAt(0)) + '</div>' +
          '<div><div class="qinv-shop">' + esc(name) + '</div>' +
            '<div class="qinv-meta-sm">' + (phone ? 'تليفون: ' + esc(phone) : '') + (phone && city ? ' · ' : '') + (city ? esc(city) : '') + '</div>' +
            (s.activity ? '<div class="qinv-meta-sm">' + esc(s.activity) + '</div>' : '') +
          '</div>' +
        '</div>' +
        '<div class="qinv-title"><h2>فاتورة</h2>' +
          '<div class="qinv-no">' + esc(inv.no) + '</div>' +
          '<div class="qinv-dates">تاريخ الإصدار: ' + esc(arDate(inv.date)) +
            (inv.due ? '<br>تاريخ الاستحقاق: ' + esc(arDate(inv.due)) : '') + '</div>' +
        '</div>' +
      '</div>' +
      '<div class="qinv-parties">' +
        '<div class="qinv-box"><h4>فاتورة إلى</h4>' +
          '<div class="nm">' + esc(cust.name || 'عميل نقدي') + '</div>' +
          (cust.phone ? '<div class="ln">تليفون: ' + esc(cust.phone) + '</div>' : '') +
          (cust.address ? '<div class="ln">' + esc(cust.address) + '</div>' : '') +
        '</div>' +
        '<div class="qinv-box"><h4>بيانات الفاتورة</h4>' +
          '<div class="ln">عدد البنود: ' + esc(dec(c.lines.length)) + '</div>' +
          '<div class="ln">طريقة الدفع: ' + esc(payMethodText(inv, c)) + '</div>' +
          (inv.source && inv.source !== 'يدوي' ? '<div class="ln">المصدر: ' + esc(inv.source) + '</div>' : '') +
        '</div>' +
      '</div>' +
      '<div class="qinv-tblwrap"><table class="qinv-tbl"><thead><tr><th>#</th><th>الصنف</th><th class="c">الكمية</th>' +
        '<th class="c">السعر (ج)</th><th class="c">الخصم (ج)</th><th class="e">الإجمالي (ج)</th></tr></thead>' +
        '<tbody>' + rows + '</tbody></table></div>' +
      '<div class="qinv-foot">' +
        '<div class="qinv-thanks"><b>' + esc(st.thanks) + '</b>' +
          (inv.note ? esc(inv.note) + '<br>' : '') +
          (st.note ? '<span style="color:#6b7488">' + esc(st.note) + '</span>' : '') +
          (cancelled && inv.cancel ? '<div style="margin-top:8px;color:#b02a2a;font-weight:700">سبب الإلغاء: ' + esc(inv.cancel.reason) +
            ' · ' + esc(arDate(inv.cancel.at)) + '</div>' : '') +
        '</div>' +
        '<div class="qinv-totals">' + totals + '</div>' +
      '</div>' +
      '<div class="qinv-sign"><div>توقيع العميل</div><div>ختم المحل</div></div>' +
      '</div>';
  }

  /* ===== الطباعة والحفظ PDF (نفس المسار) ===== */
  function printHost() {
    injectCss();
    var h = document.getElementById('qinvPrint');
    if (!h) {
      h = document.createElement('div');
      h.id = 'qinvPrint';
      document.body.appendChild(h);
    }
    return h;
  }
  function printInvoice(id, opts) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false, msg: 'الفاتورة مش موجودة' }; }
    var h = printHost();
    h.innerHTML = sheetHtml(inv);
    document.body.classList.add('qinv-printing');
    var done = function () {
      document.body.classList.remove('qinv-printing');
      try { window.removeEventListener('afterprint', done); } catch (e) {}
    };
    try { window.addEventListener('afterprint', done); } catch (e) {}
    setTimeout(function () {
      try { window.print(); } catch (e) { toast('المتصفح منع الطباعة'); }
      setTimeout(done, 1200);
    }, 60);
    if (opts && opts.pdf) toast('اختار «حفظ كـ PDF» من نافذة الطباعة');
    return { ok: true };
  }
  function savePdf(id) { return printInvoice(id, { pdf: true }); }

  /* ===== واتساب: نص منسق + لينك wa.me ===== */
  function phoneIntl(p) {
    var d = String(p || '').replace(/[^\d]/g, '');
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.length === 10 && d.charAt(0) === '1') return '20' + d;
    if (d.charAt(0) === '0') return '20' + d.slice(1);
    return d;
  }
  function whatsappText(inv) {
    var c = calc(inv), s = shop(), snap = inv.shopSnap || {};
    var name = snap.name || s.name, phone = snap.phone || s.phone;
    var st = settings();
    var L = [];
    L.push('*فاتورة ' + inv.no + '*');
    L.push('*' + name + '*');
    if (phone) L.push('تليفون: ' + phone);
    L.push('التاريخ: ' + arDate(inv.date));
    if (inv.customer && inv.customer.name) L.push('العميل: ' + inv.customer.name);
    if (inv.status === 'ملغية') L.push('*الفاتورة ملغية*' + (inv.cancel ? ' (' + inv.cancel.reason + ')' : ''));
    L.push('');
    L.push('*البنود:*');
    c.lines.forEach(function (l, i) {
      L.push((i + 1) + '. ' + l.name + ' × ' + dec(l.qty) + ' = ' + moneyTxt(l.net));
    });
    L.push('');
    L.push('الإجمالي قبل الخصم: ' + moneyTxt(c.subtotal));
    if (c.discount) L.push('خصم: -' + moneyTxt(c.discount));
    if (c.taxPct) L.push('ضريبة ' + dec(c.taxPct) + '٪: ' + moneyTxt(c.tax));
    L.push('*الإجمالي: ' + moneyTxt(c.total) + '*');
    L.push('المدفوع: ' + moneyTxt(c.paid));
    L.push('*المتبقي: ' + moneyTxt(c.due) + '*');
    if (inv.due) L.push('الاستحقاق: ' + arDate(inv.due));
    if (inv.note) L.push('');
    if (inv.note) L.push(inv.note);
    L.push('');
    L.push(st.thanks);
    return L.join('\n');
  }
  function whatsappLink(inv, phone) {
    var p = phoneIntl(phone || (inv && inv.customer && inv.customer.phone) || '');
    var txt = encodeURIComponent(whatsappText(inv));
    return p ? 'https://wa.me/' + p + '?text=' + txt : 'https://wa.me/?text=' + txt;
  }
  function sendWhatsapp(id, phone) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false }; }
    var url = whatsappLink(inv, phone);
    try { window.open(url, '_blank', 'noopener'); } catch (e) { toast('المتصفح منع فتح واتساب'); }
    return { ok: true, url: url };
  }

  /* ===== الشاشة: سجل الفواتير ===== */
  var F = { q: '', from: '', to: '', status: '' };
  var VIEW = '';   /* لو فيه رقم فاتورة، الشاشة بتعرض معاينتها */

  function host() { return document.getElementById('view'); }
  function head(t, d) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + esc(d) + '</div></div>' +
      '<div class="actions"><button class="btn primary" data-qinv="new">فاتورة جديدة</button> ' +
      '<button class="btn" data-qinv="from-order">فاتورة من طلب</button> ' +
      '<button class="btn ghost" data-qinv="settings">إعدادات الفاتورة</button></div></div>';
  }
  function kpi(title, val, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k">' + esc(title) + '</div>' +
      '<div class="v">' + esc(val) + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function statusTag(x) {
    if (x.status === 'ملغية') return '<span class="tag bad">ملغية</span>';
    var c = calc(x);
    if (c.due <= 0) return '<span class="tag ok">مدفوعة</span>';
    if (x.due && String(x.due) < today()) return '<span class="tag bad">متأخرة</span>';
    if (c.paid > 0) return '<span class="tag warn">مدفوعة جزئيًا</span>';
    return '<span class="tag warn">آجلة</span>';
  }

  function tableHtml(rows) {
    if (!rows.length) {
      return '<tr><td colspan="7" style="padding:18px;color:var(--text-2)">مفيش فواتير مطابقة. اضغط «فاتورة جديدة» وتكون أول فاتورة برقم ' +
        esc(peekNo()) + '.</td></tr>';
    }
    return rows.map(function (x) {
      var c = calc(x);
      return '<tr' + (x.status === 'ملغية' ? ' style="opacity:.6"' : '') + '>' +
        '<td><b style="letter-spacing:.03em">' + esc(x.no) + '</b>' +
          (x.orderId ? '<div style="font-size:11px;color:var(--text-2)">من الطلب ' + esc(x.orderId) + '</div>' : '') + '</td>' +
        '<td>' + esc(arDate(x.date)) + (x.due ? '<div style="font-size:11px;color:var(--text-2)">استحقاق: ' + esc(arDate(x.due)) + '</div>' : '') + '</td>' +
        '<td>' + esc((x.customer && x.customer.name) || 'عميل نقدي') +
          (x.customer && x.customer.phone ? '<div style="font-size:11px;color:var(--text-2)">' + esc(x.customer.phone) + '</div>' : '') + '</td>' +
        '<td class="num" style="font-weight:700">' + esc(moneyTxt(c.total)) + '</td>' +
        '<td class="num">' + esc(moneyTxt(c.paid)) +
          '<div style="font-size:11.5px;color:' + (c.due > 0 ? 'var(--gold)' : 'var(--text-2)') + ';font-weight:700">متبقي ' + esc(moneyTxt(c.due)) + '</div></td>' +
        '<td>' + statusTag(x) + '</td>' +
        '<td class="qinv-act" style="white-space:nowrap">' +
          '<button class="btn sm primary" data-qinv="view" data-id="' + esc(x.id) + '">عرض</button> ' +
          '<button class="btn sm ghost" data-qinv="print" data-id="' + esc(x.id) + '">طباعة</button>' +
        '</td></tr>';
    }).join('');
  }

  function listScreen() {
    var rows = list(F), s = stats(list({})), sf = stats(rows);
    var st = settings();
    var err = window.__qinvSaveError;
    var banner = err ? '<div class="qm-note bad" style="margin-bottom:12px">آخر محاولة حفظ فشلت (' + esc(err.msg) + '). الفاتورة اللي سجلتها ممكن تكون مش محفوظة، جرّب تاني.</div>' : '';
    var filters = '<div class="panel" style="margin-bottom:12px"><div style="padding:12px 14px;display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end">' +
      '<label><div class="fl">بحث</div><input class="input" id="qinvQ" value="' + esc(F.q) + '" placeholder="رقم الفاتورة، اسم العميل، صنف، تليفون"></label>' +
      '<label><div class="fl">من تاريخ</div>' + window.QUI.dateField('qinvFrom', { value: esc(F.from), hint: 'تاريخ بداية البحث' }) + '</label>' +
      '<label><div class="fl">إلى تاريخ</div>' + window.QUI.dateField('qinvTo', { value: esc(F.to), hint: 'تاريخ نهاية البحث' }) + '</label>' +
      '<label><div class="fl">الحالة</div><select class="input" id="qinvStatus">' +
        [['', 'الكل'], ['سارية', 'سارية'], ['ملغية', 'ملغية']].map(function (o) {
          return '<option value="' + o[0] + '"' + (F.status === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>' +
      '<div style="display:flex;gap:6px"><button class="btn primary" data-qinv="filter">طبّق</button>' +
        '<button class="btn ghost" data-qinv="clear">مسح</button></div>' +
      '</div></div>';
    var tbl = '<div class="panel"><div class="panel-head"><h2>سجل الفواتير</h2><div class="spacer"></div>' +
      '<span class="chip">' + esc(dec(sf.count)) + ' فاتورة معروضة · ' + esc(dec(s.count)) + ' في السجل</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl" style="min-width:820px"><thead><tr>' +
        '<th>الفاتورة</th><th>التاريخ</th><th>العميل</th><th>الإجمالي</th><th>المدفوع / المتبقي</th><th>الحالة</th><th></th>' +
      '</tr></thead><tbody>' + tableHtml(rows) + '</tbody></table></div></div>';
    return head('الفواتير', 'كل فاتورة برقمها وتاريخها وبنودها. الترقيم تلقائي، والطباعة A4، وإرسال الفاتورة على واتساب بضغطة.') +
      banner +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-bottom:12px">' +
        kpi((s.tax > 0 ? 'إجمالي الشهر (شامل الضريبة)' : 'إجمالي الشهر'), moneyTxt(s.month), 'فاتورة سارية في الشهر الحالي', 'gold') +
        kpi('فواتير النهاردة', dec(s.todayCount), moneyTxt(s.today), 'من أول اليوم لحد دلوقتي', 'green') +
        kpi('محصّل', moneyTxt(s.paid), 'من إجمالي ' + moneyTxt(s.total), 'green') +
        kpi('متبقي على العملاء', moneyTxt(s.due), s.due > 0 ? 'فواتير لسه ما اتحصّلتش' : 'مفيش متأخرات', s.due > 0 ? 'red' : 'green') +
      '</div>' +
      filters + tbl +
      '<div class="qm-note" style="margin-top:10px">الفاتورة الملغية بتفضل في السجل برقمها لكن مابتتحسبش في الإجماليات. ' +
        'الطباعة من الجدول مباشرة، وأي إجراء تاني (تحصيل، إلغاء، واتساب، تعديل) من زرار «عرض».<br>' +
        'الترقيم الجاي: <b>' + esc(peekNo()) + '</b> · الضريبة الافتراضية: ' + esc(dec(st.taxPct)) + '٪.</div>';
  }

  /* ===== شاشة معاينة فاتورة ===== */
  function previewScreen(id) {
    var inv = byId(id);
    if (!inv) { VIEW = ''; return listScreen(); }
    var c = calc(inv);
    var bar = '<div class="qinv-bar">' +
      '<button class="btn primary" data-qinv="print" data-id="' + esc(inv.id) + '">طباعة</button>' +
      '<button class="btn" data-qinv="pdf" data-id="' + esc(inv.id) + '">حفظ PDF</button>' +
      '<button class="btn" data-qinv="wa" data-id="' + esc(inv.id) + '">إرسال واتساب</button>' +
      (inv.status !== 'ملغية' ? '<button class="btn ghost" data-qinv="edit" data-id="' + esc(inv.id) + '">تعديل</button>' : '') +
      (inv.status !== 'ملغية' && c.due > 0 ? '<button class="btn ghost" data-qinv="pay" data-id="' + esc(inv.id) + '">تحصيل</button>' : '') +
      (inv.status !== 'ملغية' ? '<button class="btn ghost" data-qinv="return" data-id="' + esc(inv.id) + '">مرتجع</button>' : '') +
      (inv.status !== 'ملغية' ? '<button class="btn ghost" data-qinv="cancel" data-id="' + esc(inv.id) + '">إلغاء</button>' : '') +
      '<button class="btn ghost" data-qinv="back">رجوع للسجل</button></div>';
    return '<div class="page-head"><div><h1>فاتورة ' + esc(inv.no) + '</h1>' +
      '<div class="desc">' + esc((inv.customer && inv.customer.name) || 'عميل نقدي') + ' · ' + esc(arDate(inv.date)) +
      ' · ' + esc(moneyTxt(c.total)) + '</div></div></div>' + bar +
      '<div style="background:#0b1020;padding:14px;border-radius:14px;overflow:auto">' + sheetHtml(inv) + '</div>';
  }

  function render() {
    injectCss();
    return VIEW ? previewScreen(VIEW) : listScreen();
  }
  function open(id) {
    VIEW = id ? (byId(id) ? byId(id).id : '') : '';
    paint();
    return { ok: true };
  }
  function paint() {
    var v = host();
    if (!v) return false;
    v.innerHTML = render();
    setTimeout(bind, 20);
    bindDates();
    return true;
  }

  /* ===== نوافذ الحوار ===== */
  function dialog(o) {
    o = o || {};
    if (window.QUI && window.QUI.modal) {
      return window.QUI.modal({ title: esc(o.title || ''), sub: o.sub ? esc(o.sub) : '', body: o.body || '',
        okText: o.okText || 'حفظ', cancelText: o.cancelText || 'إلغاء',
        onOk: function (el, api) { return o.onOk ? o.onOk(el, api) : true; },
        onMount: o.onMount });
    }
    var back = document.createElement('div');
    back.className = 'qm-back';
    back.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-items:center;background:rgba(4,8,18,.72);padding:14px';
    back.innerHTML = '<div class="qm-card" style="background:#0f172a;border:1px solid rgba(255,255,255,.12);border-radius:14px;' +
      'max-width:760px;width:100%;max-height:88vh;overflow:auto;color:#f2f5ff">' +
      '<div class="qm-head" style="display:flex;justify-content:space-between;align-items:center;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,.1)">' +
      '<div class="qm-title" style="font-weight:800">' + esc(o.title || '') + '</div>' +
      '<button class="qm-x" data-x="1" aria-label="إغلاق" style="background:none;border:0;color:#f2f5ff;font-size:20px">×</button></div>' +
      '<div class="qm-body" style="padding:14px">' + (o.body || '') + '</div>' +
      '<div class="qm-foot" style="display:flex;gap:8px;justify-content:flex-start;padding:12px 14px;border-top:1px solid rgba(255,255,255,.1)">' +
      '<button class="btn primary" data-ok="1">' + esc(o.okText || 'حفظ') + '</button>' +
      '<button class="btn ghost" data-cancel="1">' + esc(o.cancelText || 'إلغاء') + '</button>' +
      '<div class="qm-msg" data-msg="1" style="color:#ff8a80;font-size:12px;align-self:center"></div></div></div>';
    document.body.appendChild(back);
    var api = {
      el: back,
      close: function () { try { back.remove(); } catch (e) {} },
      msg: function (t) { var m = back.querySelector('[data-msg]'); if (m) m.textContent = t || ''; }
    };
    back.querySelector('[data-x]').onclick = api.close;
    back.querySelector('[data-cancel]').onclick = api.close;
    back.querySelector('[data-ok]').onclick = function () {
      if (!o.onOk) { api.close(); return; }
      if (o.onOk(back, api) === false) return;
      api.close();
    };
    if (o.onMount) o.onMount(back, api);
    return api;
  }
  function val(el, id) { var x = el && el.querySelector('#' + id); return x ? x.value : ''; }

  /* ===== محرر الفاتورة (جديد / تعديل) ===== */
  function lineRow(l) {
    l = l || {};
    return '<div class="qie-row">' +
      '<input class="input" data-l="name" placeholder="اسم الصنف أو الخدمة" value="' + esc(l.name || '') + '">' +
      '<input class="input num" data-l="qty" inputmode="decimal" placeholder="كمية" value="' + esc(l.qty == null ? '1' : l.qty) + '">' +
      '<input class="input num" data-l="price" inputmode="decimal" placeholder="السعر" value="' + esc(l.price == null ? '' : l.price) + '">' +
      '<input class="input num" data-l="disc" inputmode="decimal" placeholder="خصم" value="' + esc(l.disc ? l.disc : '') + '">' +
      '<button type="button" class="btn sm ghost" data-qie-del="1">حذف</button></div>';
  }
  function readLines(scope) {
    var out = [];
    [].forEach.call(scope.querySelectorAll('.qie-row'), function (r) {
      var g = function (k) { var x = r.querySelector('[data-l="' + k + '"]'); return x ? x.value : ''; };
      out.push({ name: g('name'), qty: g('qty'), price: g('price'), disc: g('disc') });
    });
    return out;
  }
  function recalcBox(scope) {
    var c = calc({
      lines: readLines(scope),
      discount: val(scope, 'qieDisc'),
      taxPct: val(scope, 'qieTax'),
      paid: val(scope, 'qiePaid')
    });
    var box = scope.querySelector('#qieTot');
    if (!box) return c;
    box.innerHTML = 'الإجمالي قبل الخصم: <b>' + esc(moneyTxt(c.subtotal)) + '</b> · ' +
      (c.discount ? 'خصم: <b>' + esc(moneyTxt(c.discount)) + '</b> · ' : '') +
      (c.taxPct ? 'ضريبة: <b>' + esc(moneyTxt(c.tax)) + '</b> · ' : '') +
      'الإجمالي: <b style="color:var(--gold)">' + esc(moneyTxt(c.total)) + '</b> · ' +
      'المدفوع: <b>' + esc(moneyTxt(c.paid)) + '</b> · المتبقي: <b>' + esc(moneyTxt(c.due)) + '</b>';
    return c;
  }
  function openEditor(idOrDraft) {
    var inv = null, draft = null;
    if (idOrDraft && typeof idOrDraft === 'object') draft = idOrDraft;
    else if (idOrDraft) inv = byId(idOrDraft);
    if (idOrDraft && !inv && !draft) { toast('الفاتورة مش موجودة'); return { ok: false }; }
    if (inv && inv.status === 'ملغية') { toast('الفاتورة ملغية، مينفعش تتعدل'); return { ok: false }; }
    var src = inv || draft || {};
    var cust = src.customer || {};
    var st = settings();
    var lines = (src.lines && src.lines.length) ? src.lines : [{ name: '', qty: 1, price: '' }];
    var body = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">' +
      '<label><div class="fl">اسم العميل</div><input class="input" id="qieName" value="' + esc(cust.name || '') + '" placeholder="اختياري"></label>' +
      '<label><div class="fl">تليفون العميل</div><input class="input" id="qiePhone" inputmode="tel" value="' + esc(cust.phone || '') + '" placeholder="01xxxxxxxxx"></label>' +
      '<label><div class="fl">العنوان</div><input class="input" id="qieAddr" value="' + esc(cust.address || '') + '" placeholder="اختياري"></label>' +
      '<label><div class="fl">تاريخ الفاتورة</div><input class="input" id="qieDate" value="' + esc(arDate(src.date || today())) + '"></label>' +
      '<label><div class="fl">تاريخ الاستحقاق</div><input class="input" id="qieDue" value="' + esc(src.due ? arDate(src.due) : '') + '" placeholder="اختياري"></label>' +
      '<label><div class="fl">طريقة الدفع</div><select class="input" id="qieMethod">' +
        ['كاش', 'فودافون كاش', 'تحويل بنكي', 'محفظة', 'آجل'].map(function (m) {
          return '<option' + ((src.method || 'كاش') === m ? ' selected' : '') + '>' + m + '</option>';
        }).join('') + '</select></label></div>' +
      '<div class="fl" style="margin-top:12px">البنود</div>' +
      '<div id="qieLines">' + lines.map(lineRow).join('') + '</div>' +
      '<button type="button" class="btn sm ghost" data-qie-add="1">+ ضيف بند</button>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin-top:12px">' +
      '<label><div class="fl">خصم الفاتورة (ج)</div><input class="input num" id="qieDisc" inputmode="decimal" value="' + esc(src.discount ? src.discount : '') + '"></label>' +
      '<label><div class="fl">الضريبة ٪</div><input class="input num" id="qieTax" inputmode="decimal" value="' + esc(src.taxPct != null ? src.taxPct : st.taxPct) + '"></label>' +
      '<label><div class="fl">المدفوع (ج)</div><input class="input num" id="qiePaid" inputmode="decimal" value="' + esc(src.paid ? src.paid : '') + '"></label>' +
      '<label><div class="fl">ملاحظة</div><input class="input" id="qieNote" value="' + esc(src.note || '') + '"></label></div>' +
      '<div id="qieTot" class="qm-note" style="margin-top:10px"></div>';
    var d = dialog({
      title: inv ? 'تعديل فاتورة ' + inv.no : 'فاتورة جديدة',
      sub: inv ? 'التعديل بيسجل باسم المستخدم الحالي' : 'الترقيم بيتحدد تلقائي وقت الحفظ: ' + peekNo(),
      body: body,
      okText: inv ? 'حفظ التعديل' : 'احفظ الفاتورة',
      onMount: function (scope) {
        var upd = function () { recalcBox(scope); };
        scope.addEventListener('input', function (e) { if (e.target && e.target.classList.contains('input')) upd(); });
        scope.addEventListener('click', function (e) {
          var add = e.target.closest('[data-qie-add]'), del = e.target.closest('[data-qie-del]');
          if (add) {
            var box = scope.querySelector('#qieLines');
            if (box) box.insertAdjacentHTML('beforeend', lineRow({ qty: 1 }));
            upd();
          } else if (del) {
            var row = del.closest('.qie-row');
            var all = scope.querySelectorAll('.qie-row');
            if (all.length <= 1) { toast('الفاتورة لازم يكون فيها بند واحد على الأقل'); return; }
            if (row) row.remove();
            upd();
          }
        });
        upd();
      },
      onOk: function (scope, api) {
        var payload = {
          customer: { name: val(scope, 'qieName'), phone: val(scope, 'qiePhone'), address: val(scope, 'qieAddr') },
          date: val(scope, 'qieDate'), due: val(scope, 'qieDue'),
          lines: readLines(scope), discount: val(scope, 'qieDisc'), taxPct: val(scope, 'qieTax'),
          paid: val(scope, 'qiePaid'), method: val(scope, 'qieMethod'), note: val(scope, 'qieNote'),
          orderId: src.orderId || '', source: src.source || 'يدوي'
        };
        var dateOk = isoDate(payload.date);
        if (!dateOk) { api.msg('التاريخ مش مفهوم. اكتبه زي: 18 ديسمبر 2026'); return false; }
        var dueTxt = String(payload.due || '').trim();
        if (dueTxt && !isoDate(dueTxt)) { api.msg('تاريخ الاستحقاق مش مفهوم'); return false; }
        var r = inv ? updateInvoice(inv.id, payload) : createInvoice(payload);
        if (!r.ok) { api.msg(r.msg); return false; }
        VIEW = r.invoice.id;
        paint();
        toast(inv ? 'اتحفظ التعديل على فاتورة ' + r.invoice.no : 'اتسجلت فاتورة ' + r.invoice.no);
        return true;
      }
    });
    return { ok: true, dialog: d };
  }

  /* ===== فاتورة من طلب موجود ===== */
  function openFromOrder() {
    var used = {};
    all().forEach(function (x) { if (x.orderId && x.status !== 'ملغية') used[x.orderId] = 1; });
    var orders = ordersList().filter(function (o) { return !used[o.id]; }).slice(0, 200);
    if (!orders.length) { toast('مفيش طلبات جديدة تعمل منها فاتورة'); return { ok: false }; }
    var opts = orders.map(function (o) {
      return '<option value="' + esc(o.id) + '">' + esc(o.id + ' · ' + (o.customer || '') + ' · ' + (o.item || '') + ' · ' + moneyTxt(o.total) + ' · ' + arDate(o.date)) + '</option>';
    }).join('');
    dialog({
      title: 'فاتورة من طلب',
      sub: 'اختار الطلب، والبنود والعميل هيتحطوا في الفاتورة وتقدر تعدلهم قبل الحفظ',
      body: '<label><div class="fl">الطلب</div><select class="input" id="qioPick">' + opts + '</select></label>' +
        '<div class="qm-note" style="margin-top:8px">الطلبات اللي اتعملت منها فاتورة سارية مش بتظهر هنا.</div>',
      okText: 'افتح الفاتورة',
      onOk: function (scope) {
        var id = val(scope, 'qioPick');
        var dr = orderDraft(id);
        if (!dr) { toast('الطلب مش موجود'); return false; }
        openEditor(dr);
        return true;
      }
    });
    return { ok: true };
  }

  /* ===== تحصيل / إلغاء / إعدادات ===== */
  function openPay(id) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false }; }
    var c = calc(inv);
    if (c.due <= 0) { toast('الفاتورة مدفوعة بالكامل'); return { ok: false }; }
    dialog({
      title: 'تحصيل على فاتورة ' + inv.no,
      sub: 'المتبقي ' + moneyTxt(c.due),
      body: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">' +
        '<label><div class="fl">المبلغ (ج)</div><input class="input num" id="qipAmt" inputmode="decimal" value="' + esc(c.due) + '"></label>' +
        '<label><div class="fl">طريقة الدفع</div><select class="input" id="qipMethod">' +
        ['كاش', 'فودافون كاش', 'تحويل بنكي', 'محفظة'].map(function (m) { return '<option>' + m + '</option>'; }).join('') +
        '</select></label></div>' +
        '<label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:12.5px">' +
        '<input type="checkbox" id="qipCash" checked> سجّل الحركة في الخزنة كمان</label>' +
        '<div class="qm-note" style="margin-top:8px" id="qipCashNote">الكاش اللي بيتقبض بيدخل الدرج تلقائي — الحركة بتتسجل مرة واحدة بس.</div>',
      okText: 'سجّل التحصيل',
      onMount: function (scope) {
        var sel = scope.querySelector('#qipMethod'), box = scope.querySelector('#qipCash'), note = scope.querySelector('#qipCashNote');
        if (!sel || !box) return;
        var sync = function () {
          var cash = String(sel.value || '') === 'كاش';
          box.disabled = !cash;
          box.checked = cash;
          if (note) note.textContent = cash
            ? 'الكاش اللي بيتقبض بيدخل الدرج تلقائي — الحركة بتتسجل مرة واحدة بس.'
            : 'طريقة الدفع دي مش كاش — الدرج مايتحركش، والمبلغ بيتسجل في سجل الفواتير.';
        };
        sel.onchange = sync;
        sync();
      },
      onOk: function (scope, api) {
        var amt = val(scope, 'qipAmt');
        var box = scope.querySelector('#qipCash');
        var r = payInvoice(inv.id, amt, { method: val(scope, 'qipMethod'), toCashbox: !!(box && box.checked && !box.disabled) });
        if (!r.ok) { api.msg(r.msg); return false; }
        if (r.cash && r.cash.msg && r.cash.ok === false && box && box.checked) toast('اتسجل التحصيل، بس حركة الخزنة مامشيتش: ' + r.cash.msg);
        else toast('اتسجل تحصيل ' + moneyTxt(num(amt)));
        paint();
        return true;
      }
    });
    return { ok: true };
  }
  function openCancel(id) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false }; }
    dialog({
      title: 'إلغاء فاتورة ' + inv.no,
      sub: 'الفاتورة بتفضل في السجل برقمها، وبتخرج من الحسابات',
      body: '<label><div class="fl">سبب الإلغاء</div><input class="input" id="qicWhy" placeholder="مرتجع / خطأ في البنود / إلغاء العميل"></label>' +
        '<div class="qm-note" style="margin-top:8px">الإلغاء مايتمسحش: بيتسجل بالوقت واسم اللي ألغى، والرقم مايتعادش استخدامه.</div>',
      okText: 'أكّد الإلغاء',
      onOk: function (scope, api) {
        var r = cancelInvoice(inv.id, val(scope, 'qicWhy'));
        if (!r.ok) { api.msg(r.msg); return false; }
        toast('اتلغت فاتورة ' + inv.no);
        paint();
        return true;
      }
    });
    return { ok: true };
  }
  /* مرتجع من الفاتورة: كمية (كلي أو جزئي) بترجع للمخزون، وبتخرج من الخزنة، وبتتسجل إشعار دائن */
  function openReturn(id) {
    try { return openReturnInner(id); } catch (e) { toast('المرتجع مافتحش: ' + String(e && e.message || e)); return { ok: false }; }
  }
  function openReturnInner(id) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false }; }
    var R = window.QRetail;
    if (!R || !R.ret) { toast('مرتجع الفواتير مش متاح دلوقتي'); return { ok: false }; }
    /* فاتورة الكاشير: ناخد سطورها الأصلية (بمعرّفاتها) من مستند الكاشير نفسه */
    var lines = inv.lines || [];
    if (inv.src === 'retail' && window.QRetail && window.QRetail.invoice) {
      try {
        var raw = window.QRetail.invoice(inv.no);
        if (raw && raw.lines && raw.lines.length) lines = raw.lines;
      } catch (eR) {}
    }
    var rows = lines.map(function (l, i) {
      var already = 0;
      try { already = R.returnedQty ? R.returnedQty(inv.no, l.lineId) : 0; } catch (e) { already = 0; }
      var left = Math.max(0, num(l.qty) - num(already));
      return '<tr><td>' + esc(l.label || l.name || l.sku || '') + '</td>' +
        '<td class="num">' + dec(l.qty) + '</td>' +
        '<td class="num">' + dec(already) + '</td>' +
        '<td class="num">' + moneyTxt(num(l.unitNet != null ? l.unitNet : num(l.price) - num(l.disc))) + '</td>' +
        '<td style="width:90px">' + (left > 0
          ? '<input class="input num" id="qirQ' + i + '" inputmode="decimal" value="" placeholder="0" data-left="' + left + '">'
          : '<span style="color:var(--text-3)">—</span>') + '</td></tr>';
    }).join('');
    dialog({
      title: 'مرتجع على فاتورة ' + inv.no,
      sub: 'حدّد الكمية اللي راجعة — الباقي من كل سطر ظاهر في الجدول',
      body: '<div class="qm-note" style="margin-bottom:8px">المرتجع بيسجّل إشعار دائن مرتبط بالفاتورة، بيرجّع الكمية للمخزون، وبيخرج من الخزنة. الفاتورة الأصلية ما بتتغيرش.</div>' +
        '<div class="tbl-wrap"><table class="q-numrtl"><thead><tr><th>الصنف</th><th>المباع</th><th>رجع قبل كده</th><th>سعر الوحدة</th><th>كمية المرتجع</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">' +
        '<label><div class="fl">طريقة التسوية</div><select class="input" id="qirSettle"><option>رصيد للعميل</option><option>رد نقدي</option><option>بنفس وسيلة الدفع</option></select></label>' +
        '<label><div class="fl">حالة الصنف الراجع</div><select class="input" id="qirCond"><option>سليم</option><option>معيب</option><option>مفتوح</option></select></label>' +
        '<label style="grid-column:1/3"><div class="fl">ملاحظة (اختياري)</div><input class="input" id="qirNote" placeholder="سبب المرتجع"></label>' +
        '<label style="grid-column:1/3"><div class="fl">المعتمد (لازم للرد النقدي — شخص تاني)</div><input class="input" id="qirApprover" placeholder="اسم اللي وافق على الرد النقدي"></label></div>' +
        '<div class="qm-note" style="margin-top:8px">«رد نقدي» بيتطلب اعتماد شخص تاني (مش اللي سجّل الفاتورة).</div>',
      okText: 'سجّل المرتجع',
      onOk: function (scope, api) {
        var settle = val(scope, 'qirSettle'), cond = val(scope, 'qirCond');
        var done = [], errs = [];
        for (var i = 0; i < lines.length; i++) {
          var inp = scope.querySelector('#qirQ' + i);
          if (!inp) continue;
          var q = num(inp.value);
          if (!(q > 0)) continue;
          var r = R.ret({ invoiceNo: inv.no, lineId: lines[i].lineId, sku: lines[i].sku, qty: q, settle: settle, condition: cond,
            approver: val(scope, 'qirApprover'), note: val(scope, 'qirNote') });
          if (r && r.ok) done.push(q + ' × ' + (lines[i].label || lines[i].name || ''));
          else errs.push((r && r.msg) || 'المرتجع مامشيش');
        }
        if (!done.length) { api.msg(errs[0] || 'اكتب كمية في سطر واحد على الأقل'); return false; }
        if (errs.length) { api.msg(errs[0]); return false; }
        toast('اتسجل مرتجع: ' + done.join(' · '));
        paint();
        return true;
      }
    });
    return { ok: true };
  }
  function openSettings() {
    var st = settings();
    dialog({
      title: 'إعدادات الفاتورة',
      sub: 'بتنطبق على الفواتير الجديدة، والفواتير القديمة بتفضل ببياناتها',
      body: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">' +
        '<label><div class="fl">بادئة الرقم</div><input class="input" id="qisPrefix" value="' + esc(st.prefix) + '" placeholder="INV"></label>' +
        '<label><div class="fl">الضريبة الافتراضية ٪</div><input class="input num" id="qisTax" inputmode="decimal" value="' + esc(st.taxPct) + '"></label></div>' +
        '<label style="display:block;margin-top:8px"><div class="fl">كلام الشكر</div><input class="input" id="qisThanks" value="' + esc(st.thanks) + '"></label>' +
        '<label style="display:block;margin-top:8px"><div class="fl">ملاحظة أسفل الفاتورة</div><input class="input" id="qisNote" value="' + esc(st.note) + '"></label>' +
        '<div class="qm-note" style="margin-top:8px">الرقم الجاي: <b>' + esc(peekNo()) + '</b>. تغيير البادئة مش بيعيد ترقيم الفواتير القديمة.</div>',
      okText: 'حفظ الإعدادات',
      onOk: function (scope) {
        setSettings({ prefix: val(scope, 'qisPrefix'), taxPct: val(scope, 'qisTax'), thanks: val(scope, 'qisThanks'), note: val(scope, 'qisNote') });
        toast('اتحفظت إعدادات الفاتورة');
        paint();
        return true;
      }
    });
    return { ok: true };
  }

  /* ===== ربط الأحداث: مستمع واحد على مستوى الصفحة، مايتكررش ===== */
  function act(a, id) {
    switch (a) {
      case 'new': openEditor(null); break;
      case 'from-order': openFromOrder(); break;
      case 'settings': openSettings(); break;
      case 'view': open(id); break;
      case 'edit': openEditor(id); break;
      case 'print': printInvoice(id); break;
      case 'pdf': savePdf(id); break;
      case 'wa': sendWhatsapp(id); break;
      case 'pay': openPay(id); break;
      case 'cancel': openCancel(id); break;
      case 'return': openReturn(id); break;
      case 'back': VIEW = ''; paint(); break;
      case 'filter': readFilter(); paint(); break;
      case 'clear': F = { q: '', from: '', to: '', status: '' }; paint(); break;
      default: break;
    }
  }
  function bindDates() {
    try { window.QUI.bindDate('qinvFrom'); window.QUI.bindDate('qinvTo'); } catch (e) {}
  }
  function readFilter() {
    var q = document.getElementById('qinvQ'), f = document.getElementById('qinvFrom'),
        t = document.getElementById('qinvTo'), s = document.getElementById('qinvStatus');
    F = { q: q ? q.value : F.q, from: f ? f.value : F.from, to: t ? t.value : F.to, status: s ? s.value : F.status };
  }
  var bound = false;
  function bind() {
    bindDates();
    if (bound) return;
    bound = true;
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-qinv]') : null;
      if (!el) return;
      e.preventDefault();
      act(el.getAttribute('data-qinv'), el.getAttribute('data-id') || '');
    });
    var timer = null;
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || t.id !== 'qinvQ') return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(function () {
        F.q = t.value || '';
        paint();
        var again = document.getElementById('qinvQ');
        if (again) { again.focus(); try { again.setSelectionRange(again.value.length, again.value.length); } catch (x) {} }
      }, 400);
    });
    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || ['qinvFrom', 'qinvTo', 'qinvStatus'].indexOf(t.id) < 0) return;
      readFilter(); paint();
    });
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var t = e.target;
      if (t && ['qinvQ', 'qinvFrom', 'qinvTo'].indexOf(t.id) >= 0) { readFilter(); paint(); }
    });
  }

  /* ===== واجهة الوحدة ===== */
  window.QInvoices = {
    KEY: KEY,
    render: function () { injectCss(); bind(); return render(); },
    bind: bind,
    open: function (id) { bind(); return open(id); },
    paint: paint,
    calc: calc,
    create: createInvoice,
    update: updateInvoice,
    cancel: cancelInvoice,
    pay: payInvoice,
    get: get,
    all: all,
    list: list,
    stats: stats,
    orders: ordersList,
    orderDraft: orderDraft,
    print: printInvoice,
    pdf: savePdf,
    sheetHtml: sheetHtml,
    whatsappText: whatsappText,
    whatsappLink: whatsappLink,
    sendWhatsapp: sendWhatsapp,
    settings: settings,
    setSettings: setSettings,
    shop: shop,
    nextNo: peekNo,
    parseDate: isoDate,
    ui: { new: function () { return openEditor(null); }, fromOrder: openFromOrder, settings: openSettings,
      pay: openPay, cancel: openCancel, editor: openEditor }
  };

  try { injectCss(); } catch (e) {}
})();
