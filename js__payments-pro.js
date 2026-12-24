/* QARAR 2 · التحصيل والمدفوعات — وحدة مستقلة في ملف واحد
   بتقرا وتكتب: paypro.v1 (مدفوعات الوحدة) · بتقرا: invoices.v1 عن طريق QInvoices، الخزنة عن طريق QCashbox،
   وبيانات المحل والعملاء من data.v1 عن طريق QD. مفيش أي مكتبة خارجية ومفيش كتابة مباشرة على ملفات غيرها.
   التوزيع بيتم على الفواتير بس (عن طريق QInvoices.pay). الطلبات الآجلة بتظهر في الأعمار والتذكير بس. */
(function () {
  'use strict';

  var KEY = 'paypro.v1';
  var ROUTE = 'payments-pro';
  var TAB = 'collect';
  var DAY = '';
  var PENDING = { receipt: '' };

  /* ================= أدوات ================= */
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { n = num(n); return Math.round((n + (n >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
  function dec(n) {
    var v = r2(n), neg = v < 0, p = String(Math.abs(v)).split('.');
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + p.join('.');
  }
  function money(n) { var v = r2(n); return '\u2066' + (v < 0 ? '-' : '') + dec(Math.abs(v)) + '\u2069 ج'; }
  function moneyTxt(n) { return dec(n) + ' ج'; }
  function pct(n) { return Math.round(num(n)) + '٪'; }
  /* عدّ عربي مظبوط: 1 فاتورة · فاتورتين · 5 فواتير · 11 فاتورة */
  function count(n, f) {
    var v = Math.abs(Math.round(num(n)));
    if (v === 2) return f[1];
    return dec(n) + ' ' + (v === 1 ? f[0] : (v >= 3 && v <= 10 ? f[2] : f[3]));
  }
  var F_INV = ['فاتورة', 'فاتورتين', 'فواتير', 'فاتورة'];
  var F_PAY = ['دفعة', 'دفعتين', 'دفعات', 'دفعة'];
  var F_CUS = ['عميل', 'عميلين', 'عملاء', 'عميل'];
  var F_MOV = ['حركة', 'حركتين', 'حركات', 'حركة'];
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function nowIso() { return new Date().toISOString(); }
  function today() {
    try { return window.QDay.iso(); } catch (e) {
      var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
    }
  }
  function arDate(iso) {
    if (!iso) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(String(iso)); } catch (e) {}
    return String(iso).slice(0, 10);
  }
  function arDT(iso) {
    if (!iso) return '—';
    try { if (window.QAr && window.QAr.dateTime) return window.QAr.dateTime(String(iso)); } catch (e) {}
    return String(iso).slice(0, 16);
  }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function me() { try { return (window.QSec && window.QSec.me) ? (window.QSec.me() || { name: '' }) : { name: '' }; } catch (e) { return { name: '' }; } }
  function audit(t, m) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, m || { module: 'payments' }); } catch (e) {} }
  function toast(t) { if (window.QUI && window.QUI.toast) window.QUI.toast(t); }
  function guard(p, w) { try { return window.QSec ? window.QSec.guard(p, w) : { ok: true }; } catch (e) { return { ok: true }; } }
  function canMoney() { try { return !window.QSec || window.QSec.can('money'); } catch (e) { return true; } }
  function maskMoney(n) { return canMoney() ? money(n) : '•••'; }
  function norm(s) { return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toLowerCase(); }
  function digits(s) { return String(s == null ? '' : s).replace(/\D/g, ''); }
  function dnum(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return null;
    return Date.UTC(+m[1], +m[2] - 1, +m[3]);
  }
  function daysSince(iso) {
    var a = dnum(iso), b = dnum(today());
    if (a == null || b == null) return 0;
    return Math.round((b - a) / 86400000);
  }
  var AR_M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function monthName(m) {
    var y = String(m || '').slice(0, 4), mo = Number(String(m || '').slice(5, 7));
    return (AR_M[mo - 1] || '') + ' ' + y;
  }

  /* ================= الطرق وطرق الدفع ================= */
  var METHODS = [
    { k: 'كاش', t: 'كاش', acct: 'درج', need: [] },
    { k: 'فودافون كاش', t: 'فودافون كاش', acct: 'بنك', need: ['wallet', 'ref'] },
    { k: 'إنستاباي', t: 'إنستاباي', acct: 'بنك', need: ['ref'] },
    { k: 'تحويل بنكي', t: 'تحويل بنكي', acct: 'بنك', need: ['bank', 'ref'] },
    { k: 'شيك', t: 'شيك', acct: 'بنك', need: ['chequeNo', 'bank'] },
    { k: 'بطاقة', t: 'بطاقة', acct: 'بنك', need: ['ref'] }
  ];
  var FIELDS = {
    wallet: { t: 'رقم المحفظة اللي اتحوّل منها', ph: '01012345678' },
    ref: { t: 'رقم العملية / المرجع', ph: 'مثال: 483920177' },
    bank: { t: 'البنك', ph: 'مثال: بنك مصر' },
    chequeNo: { t: 'رقم الشيك', ph: 'مثال: 001245' },
    chequeDue: { t: 'تاريخ استحقاق الشيك', ph: '' },
    card4: { t: 'آخر 4 أرقام من الكارت', ph: '1234' }
  };
  function methodOf(k) {
    for (var i = 0; i < METHODS.length; i++) if (METHODS[i].k === k) return METHODS[i];
    return METHODS[0];
  }

  /* ================= التخزين ================= */
  function blank() { return { v: 1, payments: [], counts: {}, reminders: {}, settings: { template: '' } }; }
  function db() {
    var d = null;
    try { d = window.QStore.kv(KEY); } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = blank();
    d.payments = d.payments || []; d.counts = d.counts || {};
    d.reminders = d.reminders || {}; d.settings = d.settings || {};
    return d;
  }
  function save(d) {
    try { return window.QStore.setKv(KEY, d) !== false; } catch (e) { return false; }
  }

  /* ================= المدفوعات ================= */
  /* دفعات الفواتير نفسها مصدرها الفواتير — مش سجل منفصل.
     قبل كده الشاشة دي كانت بتقرا سجل خاص بيها، فصاحب المحل يشوف «محصّل الشهر ٠»
     والفواتير والخزنة شايفين ٨٣. دلوقتي الاثنين بيتقراوا مع بعض. */
  function localDayOf(ts) {
    try {
      var d = ts ? new Date(ts) : new Date();
      if (isNaN(d.getTime())) return String(ts || '').slice(0, 10);
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    } catch (e) { return String(ts || '').slice(0, 10); }
  }
  function invoicePayments() {
    var out = [];
    /* تاجات التحصيل اللي اتكتبت في السجل — دفعة الفاتورة المطابقة ليها ماتتعدّش تاني */
    var inLedger = {};
    try {
      (db().payments || []).forEach(function (x) { if (x && x.invIdem) inLedger[String(x.invIdem)] = 1; });
    } catch (e0) {}
    try {
      var r = window.QStore.kv('retail.invoices');
      r = r && r.items ? r.items : (r || []);
      (r || []).forEach(function (inv) {
        if (!inv) return;
        var pays = inv.payments || [];
        pays.forEach(function (p, i) {
          var amt = num(p && p.amount);
          if (!(amt > 0)) return;
          /* دفعة اتكتبت بتوزيع دفعة مسجلة في السجل: السجل هو اللي بيعدّها، مش الاتنين */
          if (p && p.idem && String(p.idem).indexOf('PP-') === 0) return;
          /* دفعة تحصيل اتكتبت في السجل كمان (recordCollection) — السجل هو اللي بيعدّها */
          if (p && p.idem && inLedger['invpay-' + String(inv.id) + '-' + String(p.idem)]) return;
          var at = inv.at || inv.date || '';
          out.push({
            id: 'invpay:' + (inv.id || inv.no || '') + ':' + i,
            at: at, date: localDayOf(at),
            amount: r2(amt), method: (p && p.method) || 'كاش',
            customer: { name: String(inv.client || inv.customer || '').trim() || 'عميل نقدي' },
            allocs: [{ invoiceId: inv.id, invoiceNo: inv.no, amount: r2(amt) }],
            source: 'invoice', note: 'دفعة على فاتورة ' + (inv.no || '')
          });
        });
      });
    } catch (e) {}
    return out;
  }
  function allPayments() {
    var list = db().payments.concat(invoicePayments());
    return list.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
  }
  function getPayment(id) { var a = allPayments(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function applied(p) {
    return r2((p.allocs || []).reduce(function (a, x) { return a + num(x.amount); }, 0));
  }
  function restOf(p) { return r2(num(p.amount) - applied(p)); }
  function statusOf(p) {
    var r = restOf(p);
    if (r <= 0.004) return { k: 'مطبقة', cls: 'ok' };
    if (applied(p) > 0) return { k: 'مطبقة جزئيًا', cls: 'warn' };
    return { k: 'غير مطبقة', cls: 'bad' };
  }
  function refOf(p) {
    var m = methodOf(p.method), bits = [];
    if (p.ref) bits.push(p.ref);
    if (p.wallet) bits.push(p.wallet);
    if (p.bank) bits.push(p.bank);
    if (p.chequeNo) bits.push('شيك ' + p.chequeNo);
    if (p.card4) bits.push('••••' + p.card4);
    return bits.length ? bits.join(' · ') : '—';
  }

  function addPayment(o) {
    o = o || {};
    var g = guard('cashbox', 'تسجيل دفعة');
    if (!g.ok) return g;
    var name = String(o.customer && o.customer.name || o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم العميل — الدفعة لازم تتعرف لصاحبها' };
    var amt = r2(num(o.amount));
    if (!(amt > 0)) return { ok: false, msg: 'اكتب مبلغ أكبر من صفر' };
    var m = methodOf(o.method);
    var need = m.need || [];
    for (var i = 0; i < need.length; i++) {
      var f = need[i];
      if (!String(o[f] == null ? '' : o[f]).trim()) {
        return { ok: false, msg: 'طريقة «' + m.t + '» محتاجة ' + FIELDS[f].t };
      }
    }
    if (o.wallet && digits(o.wallet).length < 8) return { ok: false, msg: 'رقم المحفظة مش مكتمل' };
    var d = db();
    var rec = {
      id: uid('PP'), at: nowIso(), date: String(o.date || today()).slice(0, 10),
      method: m.k, amount: amt,
      customer: { name: name, phone: String(o.customer && o.customer.phone || o.phone || '').trim() },
      ref: String(o.ref || '').trim(), wallet: String(o.wallet || '').trim(),
      bank: String(o.bank || '').trim(), chequeNo: String(o.chequeNo || '').trim(),
      chequeDue: String(o.chequeDue || '').trim(), card4: String(o.card4 || '').trim(),
      note: String(o.note || '').trim(), receipt: String(o.receipt || ''),
      allocs: [], cashbox: false, by: me().name || ''
    };
    /* حركة الخزنة جزء من الدفعة: لو فشلت، الدفعة ماتتسجلش — مفيش نجاح كداب */
    if (o.toCashbox) {
      if (!window.QCashbox || !window.QCashbox.addMove) return { ok: false, msg: 'الخزنة مش محمّلة — الدفعة ماتسجلتش' };
      var mv = window.QCashbox.addMove('تحصيل آجل', amt,
        'تحصيل من ' + name + ' — ' + m.t + (refOf(rec) !== '—' ? ' · ' + refOf(rec) : ''),
        { account: m.acct, tag: 'paypro-' + rec.id });
      if (!mv || !mv.ok) return { ok: false, msg: (mv && mv.msg) || 'الخزنة رفضت الحركة — الدفعة ماتسجلتش' };
      rec.cashbox = true;
    }
    d.payments.push(rec);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الدفعة على الجهاز' };
    audit('دفعة ' + moneyTxt(amt) + ' · ' + m.t + ' · ' + name, { module: 'payments' });
    var out = { ok: true, payment: rec };
    if (o.autoAllocate) out.alloc = autoAllocate(rec.id);
    out.payment = getPayment(rec.id) || rec;
    return out;
  }

  /* تحصيل اتعمل من جوه فاتورة الكاشير: بيتكتب في السجل كمان عشان أي تقرير بيعدّ الدفعات يشوفه.
     التاج واحد (invpay-<الفاتورة>-<التاج>) فالتكرار مرفوض، والمرآة مش بتتحسب مرتين في الشاشة. */
  function recordCollection(o) {
    o = o || {};
    var amt = r2(num(o.amount));
    if (!(amt > 0)) return { ok: false, msg: 'مبلغ التحصيل لازم يكون أكبر من صفر' };
    var d = db();
    var tag = String(o.idem || '');
    if (tag) {
      var dup = d.payments.filter(function (x) { return x && x.invIdem === tag; })[0];
      if (dup) return { ok: true, duplicate: true, payment: dup };
    }
    var name = String(o.customer || '').trim() || 'عميل نقدي';
    var rec = {
      id: uid('PP'), at: String(o.at || nowIso()), date: String(o.date || today()).slice(0, 10),
      method: methodOf(o.method).k, amount: amt,
      customer: { name: name, phone: String(o.phone || '').trim() },
      ref: String(o.invoiceNo || '').trim(), wallet: '', bank: '', chequeNo: '', chequeDue: '', card4: '',
      note: 'تحصيل على فاتورة ' + (o.invoiceNo || ''), receipt: '',
      allocs: [{ invoiceId: String(o.invoiceId || ''), invoiceNo: String(o.invoiceNo || ''), amount: amt }],
      cashbox: o.cashbox === true, invIdem: tag, source: 'invoice', by: me().name || ''
    };
    d.payments.push(rec);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الدفعة في سجل الدفعات' };
    audit('تحصيل ' + moneyTxt(amt) + ' على فاتورة ' + (o.invoiceNo || '') + ' · ' + name, { module: 'payments' });
    return { ok: true, payment: rec };
  }

  function deletePayment(id) {
    var g = guard('cancel', 'إلغاء دفعة');
    if (!g.ok) return g;
    var d = db(), p = null;
    for (var i = 0; i < d.payments.length; i++) if (d.payments[i].id === id) p = d.payments[i];
    if (!p) return { ok: false, msg: 'الدفعة مش موجودة' };
    /* سطر التحصيل مرآة لدفعة على الفاتورة — الحذف من هنا بيسيب الفاتورة مدفوعة والدرج ناقص */
    if (p.invIdem) return { ok: false, msg: 'الدفعة دي مسجلة على الفاتورة نفسها — الغِ التحصيل من الفاتورة عشان الاتنين يتشالوا مع بعض' };
    if (applied(p) > 0) return { ok: false, msg: 'الدفعة متوزعة على فواتير — الغِ التوزيع الأول' };
    if (p.cashbox && window.QCashbox && window.QCashbox.addMove) {
      var m = methodOf(p.method);
      window.QCashbox.addMove('مصروف', num(p.amount),
        'تصحيح: إلغاء دفعة مسجلة بالخطأ — ' + p.customer.name, { account: m.acct, tag: 'paypro-del-' + p.id });
    }
    d.payments = d.payments.filter(function (x) { return x.id !== id; });
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الحذف' };
    audit('حذف دفعة ' + moneyTxt(p.amount) + ' · ' + p.customer.name, { module: 'payments' });
    return { ok: true };
  }

  /* ================= الفواتير المفتوحة ================= */
  function openInvoices() {
    var rows = [];
    try { rows = window.QInvoices ? window.QInvoices.list({ status: 'سارية' }) : []; } catch (e) { rows = []; }
    /* دفعات في السجل متوزعة على فاتورة والفاتورة نفسها لسه ماعرفهاش (توزيع قديم) —
       بنخصمها هنا عشان «متأخرات العملاء» ماتقولش 128 وفواتير القايمة كلها مدفوعة. */
    var led = [];
    try { led = db().payments || []; } catch (e2) { led = []; }
    return rows.map(function (inv) {
      var c = window.QInvoices.calc(inv);
      var idems = (inv.payments || []).map(function (p) { return String((p && p.idem) || ''); });
      var extra = 0;
      led.forEach(function (p) {
        if (!p || p.invIdem) return;
        (p.allocs || []).forEach(function (a) {
          if (!a) return;
          if (String(a.invoiceId) !== String(inv.id) && String(a.invoiceNo) !== String(inv.no)) return;
          var mirrored = idems.some(function (t) { return t.indexOf(String(p.id)) === 0; });
          if (!mirrored) extra += num(a.amount);
        });
      });
      var dueAmt = Math.max(0, Math.round((num(c.due) - extra) * 100) / 100);
      return {
        id: inv.id, no: inv.no, date: inv.date, due: inv.due || '',
        customer: (inv.customer && inv.customer.name) || '', phone: (inv.customer && inv.customer.phone) || '',
        total: c.total, paid: Math.round((num(c.paid) + extra) * 100) / 100, dueAmt: dueAmt
      };
    }).filter(function (x) { return x.dueAmt > 0.004; });
  }
  function invById(id) {
    var a = openInvoices();
    for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  function invoicesFor(customerName, phone) {
    var n = norm(customerName), ph = digits(phone);
    return openInvoices().filter(function (x) {
      if (norm(x.customer) === n && n) return true;
      if (ph && digits(x.phone) && digits(x.phone) === ph) return true;
      return false;
    }).sort(function (a, b) {
      var x = String(a.due || a.date), y = String(b.due || b.date);
      if (x !== y) return x.localeCompare(y);
      return String(a.no).localeCompare(String(b.no));
    });
  }
  function customers() {
    var map = {}, out = [];
    function put(name, phone) {
      var n = String(name == null ? '' : name).trim();
      if (!n) return;
      var k = norm(n);
      if (map[k]) { if (!map[k].phone && phone) map[k].phone = String(phone).trim(); return; }
      map[k] = { name: n, phone: String(phone || '').trim() };
      out.push(map[k]);
    }
    openInvoices().forEach(function (x) { put(x.customer, x.phone); });
    try {
      ((window.QD && window.QD.load && window.QD.load() || {}).customers || []).forEach(function (c) { put(c.name, c.phone || c.mobile); });
    } catch (e) {}
    allPayments().forEach(function (p) { put(p.customer && p.customer.name, p.customer && p.customer.phone); });
    return out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
  }
  function customerByName(name) {
    var k = norm(name), list = customers();
    for (var i = 0; i < list.length; i++) if (norm(list[i].name) === k) return list[i];
    return { name: String(name || '').trim(), phone: '' };
  }

  /* ================= التوزيع ================= */
  function pushAlloc(p, inv, amt, d) {
    /* التوزيع بيكتب على الفاتورة بس — الخزنة بتتكتب مرة واحدة في addPayment (الدفعة نفسها).
       والتاج (رقم الدفعة + رقم الفاتورة) بيمنع أي كتابة تانية لنفس الدفعة. */
    var idem = p.id + ':' + (inv.no || inv.id);
    var res;
    if (window.QRetail && window.QRetail.payInvoice && (inv.src === 'retail' || /^RT-/.test(String(inv.id || '')))) {
      res = window.QRetail.payInvoice(inv.ref || inv.no, amt, { method: p.method, toCashbox: false, idem: idem });
    } else {
      res = window.QInvoices.pay(inv.id, amt, { method: p.method, toCashbox: false, idem: idem });
    }
    if (!res || !res.ok) return { ok: false, msg: (res && res.msg) || 'الفاتورة رفضت التحصيل' };
    p.allocs = p.allocs || [];
    p.allocs.push({ invId: inv.id, no: inv.no, amount: r2(amt), at: nowIso() });
    return { ok: true };
  }
  function autoAllocate(id) {
    var d = db(), p = null;
    for (var i = 0; i < d.payments.length; i++) if (d.payments[i].id === id) p = d.payments[i];
    if (!p) return { ok: false, msg: 'الدفعة مش موجودة' };
    var left = restOf(p);
    if (!(left > 0.004)) return { ok: false, msg: 'الدفعة موزعة بالكامل' };
    var list = invoicesFor(p.customer.name, p.customer.phone);
    if (!list.length) return { ok: false, msg: 'مفيش فواتير مفتوحة للعميل «' + p.customer.name + '» — الدفعة هتفضل غير مطبقة' };
    var start = left, touched = 0, lastErr = '';
    for (var j = 0; j < list.length && left > 0.004; j++) {
      var inv = list[j];
      if (!(inv.dueAmt > 0.004)) continue;
      var amt = r2(Math.min(left, inv.dueAmt));
      if (!(amt > 0)) continue;
      var r = pushAlloc(p, inv, amt, d);
      if (r.ok) { left = r2(left - amt); touched++; } else { lastErr = r.msg; }
    }
    if (!touched) return { ok: false, msg: lastErr || 'مفيش فاتورة اتطبقت عليها الدفعة' };
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ التوزيع' };
    audit('توزيع ' + moneyTxt(start - left) + ' على ' + count(touched, F_INV) + ' · ' + p.customer.name, { module: 'payments' });
    return { ok: true, applied: r2(start - left), count: touched, left: left };
  }
  function manualAllocate(id, pairs) {
    var d = db(), p = null;
    for (var i = 0; i < d.payments.length; i++) if (d.payments[i].id === id) p = d.payments[i];
    if (!p) return { ok: false, msg: 'الدفعة مش موجودة' };
    var left = restOf(p), done = 0, appliedSum = 0;
    for (var j = 0; j < (pairs || []).length; j++) {
      var pr = pairs[j], amt = r2(num(pr.amount));
      if (!(amt > 0)) continue;
      var inv = invById(pr.invId);
      if (!inv) return { ok: false, msg: 'فاتورة مش مفتوحة أو مش موجودة' };
      if (amt > left + 0.004) return { ok: false, msg: 'المجموع أكبر من الباقي من الدفعة (' + moneyTxt(left) + ')' };
      if (amt > inv.dueAmt + 0.004) return { ok: false, msg: 'المبلغ أكبر من المتبقي على الفاتورة ' + inv.no };
      var r = pushAlloc(p, inv, amt, d);
      if (!r.ok) return { ok: false, msg: r.msg };
      left = r2(left - amt); appliedSum = r2(appliedSum + amt); done++;
    }
    if (!done) return { ok: false, msg: 'مفيش مبلغ اتحدد لتوزيعه' };
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ التوزيع' };
    audit('توزيع يدوي ' + moneyTxt(appliedSum) + ' · ' + p.customer.name, { module: 'payments' });
    return { ok: true, applied: appliedSum, count: done };
  }
  function unallocate(id) {
    var g = guard('cancel', 'إلغاء توزيع');
    if (!g.ok) return g;
    var d = db(), p = null;
    for (var i = 0; i < d.payments.length; i++) if (d.payments[i].id === id) p = d.payments[i];
    if (!p) return { ok: false, msg: 'الدفعة مش موجودة' };
    if (!(p.allocs || []).length) return { ok: false, msg: 'مفيش توزيع يتلغي' };
    var back = 0, bad = '';
    (p.allocs || []).forEach(function (a) {
      try {
        var inv = window.QInvoices.get(a.invId);
        if (!inv) { bad = 'فاتورة ' + a.no + ' مش موجودة'; return; }
        var c = window.QInvoices.calc(inv);
        var newPaid = r2(c.paid - num(a.amount));
        var r = window.QInvoices.update(a.invId, { paid: Math.max(0, newPaid) });
        if (!r || !r.ok) { bad = (r && r.msg) || 'تعديل الفاتورة فشل'; return; }
        back = r2(back + num(a.amount));
      } catch (e) { bad = String(e.message || e); }
    });
    if (!back) return { ok: false, msg: bad || 'مقدرتش أرجّع التوزيع' };
    p.allocs = [];
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ' };
    audit('إلغاء توزيع ' + moneyTxt(back) + ' · ' + p.customer.name, { module: 'payments' });
    return { ok: true, back: back, msg: bad };
  }

  /* ================= أعمار الديون ================= */
  var BUCKETS = [
    { k: 'b1', t: '0–30 يوم', from: 0, to: 30 },
    { k: 'b2', t: '31–60 يوم', from: 31, to: 60 },
    { k: 'b3', t: '61–90 يوم', from: 61, to: 90 },
    { k: 'b4', t: '+90 يوم', from: 91, to: 100000 }
  ];
  function bucketOf(age) {
    for (var i = 0; i < BUCKETS.length; i++) if (age >= BUCKETS[i].from && age <= BUCKETS[i].to) return BUCKETS[i].k;
    return 'b1';
  }
  function aging() {
    var invs = openInvoices().map(function (x) {
      var base = x.due || x.date;
      var age = Math.max(0, daysSince(base));
      return { kind: 'فاتورة', id: x.id, no: x.no, customer: x.customer, phone: x.phone, amount: x.dueAmt,
        base: base, age: age, overdue: age > 0, bucket: bucketOf(age) };
    });
    var orders = [];
    try {
      ((window.QD && window.QD.load && window.QD.load() || {}).orders || []).forEach(function (o) {
        if (!o || o.status === 'مدفوع') return;
        var base = String(o.due || o.date || '').slice(0, 10);
        var age = Math.max(0, daysSince(base));
        orders.push({ kind: 'طلب', id: o.id, no: o.id, customer: o.customer || '', phone: '', amount: num(o.total),
          base: base, age: age, overdue: age > 0, bucket: bucketOf(age) });
      });
    } catch (e) {}
    var byCust = {};
    function cell(name, phone) {
      var k = norm(name) || '—';
      if (!byCust[k]) byCust[k] = { key: k, name: String(name || 'بدون اسم').trim() || 'بدون اسم', phone: phone || '',
        inv: 0, ord: 0, b1: 0, b2: 0, b3: 0, b4: 0, oldest: 0, count: 0 };
      if (!byCust[k].phone && phone) byCust[k].phone = phone;
      return byCust[k];
    }
    invs.concat(orders).forEach(function (r) {
      if (!(r.amount > 0.004)) return;
      var c = cell(r.customer, r.phone);
      if (r.kind === 'فاتورة') c.inv = r2(c.inv + r.amount); else c.ord = r2(c.ord + r.amount);
      c[r.bucket] = r2(c[r.bucket] + r.amount);
      c.count++;
      if (r.age > c.oldest) c.oldest = r.age;
    });
    var rows = Object.keys(byCust).map(function (k) { return byCust[k]; })
      .sort(function (a, b) { return (b.inv + b.ord) - (a.inv + a.ord); });
    var t = { inv: 0, ord: 0, b1: 0, b2: 0, b3: 0, b4: 0, count: invs.length + orders.length };
    rows.forEach(function (c) {
      t.inv = r2(t.inv + c.inv); t.ord = r2(t.ord + c.ord);
      t.b1 = r2(t.b1 + c.b1); t.b2 = r2(t.b2 + c.b2); t.b3 = r2(t.b3 + c.b3); t.b4 = r2(t.b4 + c.b4);
    });
    t.total = r2(t.inv + t.ord);
    return { rows: rows, total: t, invoices: invs, orders: orders };
  }

  /* ================= التذكير ================= */
  var DEF_TMPL = 'أهلاً {name}، تذكير ودّي بحسابكم مع {shop}.\n' +
    'المتبقي: {amount} على {count} مستند.\n' +
    'أقدم مستند من {oldest}.\n' +
    'لو حابب تراجع الحساب أو في أي استفسار، تحت أمرك.';
  function shopName() {
    try { var p = (window.QD.load() || {}).profile || {}; return p.shop || p.name || 'المحل'; } catch (e) { return 'المحل'; }
  }
  function template() { return String(db().settings.template || DEF_TMPL); }
  function reminderText(cust) {
    var a = aging(), row = null;
    for (var i = 0; i < a.rows.length; i++) if (a.rows[i].key === cust.key || norm(a.rows[i].name) === norm(cust.name)) row = a.rows[i];
    if (!row) return '';
    return template()
      .replace(/\{name\}/g, row.name)
      .replace(/\{shop\}/g, shopName())
      .replace(/\{amount\}/g, moneyTxt(row.inv + row.ord))
      .replace(/\{count\}/g, String(row.count))
      .replace(/\{oldest\}/g, arDate(todayOfDaysAgo(row.oldest)));
  }
  function todayOfDaysAgo(n) {
    var b = dnum(today());
    if (b == null) return '';
    var d = new Date(b - Math.max(0, num(n)) * 86400000);
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function intlPhone(p) {
    var d = digits(p);
    if (!d) return '';
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.indexOf('20') === 0 && d.length >= 11) return d;
    if (d.charAt(0) === '0') return '20' + d.slice(1);
    if (d.length === 10 && d.charAt(0) === '1') return '20' + d;
    return d;
  }
  function waLink(phone, text) {
    var p = intlPhone(phone);
    var base = p ? 'https://wa.me/' + p : 'https://wa.me/';
    return base + '?text=' + encodeURIComponent(text);
  }
  function copyText(t) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t); return true; }
    } catch (e) {}
    try {
      var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0';
      document.body.appendChild(a); a.select(); document.execCommand('copy'); a.remove(); return true;
    } catch (e2) { return false; }
  }
  function markReminded(key) {
    var d = db();
    d.reminders[key] = nowIso();
    save(d);
  }

  /* ================= يومية الكاش ================= */
  var IN_TYPES = ['مبيعات كاش', 'تحصيل آجل', 'رصيد افتتاحي', 'تحويل وارد', 'إيداع مالك'];
  var OUT_TYPES = ['مصروف', 'مصروف ثابت', 'سحب مالك', 'تحويل صادر'];
  function cashboxDoc() {
    try { return window.QCashbox && window.QCashbox.load ? window.QCashbox.load() : { moves: [], shifts: [] }; }
    catch (e) { return { moves: [], shifts: [] }; }
  }
  function cashDay(day) {
    day = day || today();
    var p = cashboxDoc();
    var moves = (p.moves || []).filter(function (m) { return String(m.ts || '').slice(0, 10) === day && (m.account || 'درج') === 'درج'; })
      .sort(function (a, b) { return String(a.ts).localeCompare(String(b.ts)); });
    var before = (p.moves || []).filter(function (m) { return String(m.ts || '').slice(0, 10) < day && (m.account || 'درج') === 'درج'; });
    function signed(list) {
      return r2(list.reduce(function (a, m) {
        return a + (IN_TYPES.indexOf(m.type) > -1 ? num(m.amount) : -num(m.amount));
      }, 0));
    }
    var opening = signed(before);
    var inSum = 0, outSum = 0, byType = {};
    moves.forEach(function (m) {
      var v = num(m.amount), isIn = IN_TYPES.indexOf(m.type) > -1;
      if (isIn) inSum = r2(inSum + v); else outSum = r2(outSum + v);
      var bt = byType[m.type] || (byType[m.type] = { type: m.type, in: 0, out: 0, count: 0 });
      bt.count++;
      if (isIn) bt.in = r2(bt.in + v); else bt.out = r2(bt.out + v);
    });
    var expected = r2(opening + inSum - outSum);
    var d = db();
    var counted = d.counts[day] || null;
    var diff = counted ? r2(num(counted.amount) - expected) : null;
    /* تحصيلات الوحدة النهاردة */
    var pays = d.payments.filter(function (x) { return String(x.date) === day; });
    var byMethod = {};
    pays.forEach(function (x) {
      var b = byMethod[x.method] || (byMethod[x.method] = { method: x.method, amount: 0, count: 0, posted: 0, unposted: 0 });
      b.amount = r2(b.amount + num(x.amount)); b.count++;
      if (x.cashbox) b.posted = r2(b.posted + num(x.amount)); else b.unposted = r2(b.unposted + num(x.amount));
    });
    var unposted = r2(pays.filter(function (x) { return !x.cashbox; }).reduce(function (a, x) { return a + num(x.amount); }, 0));
    var shifts = (p.shifts || []).filter(function (s) { return String(s.opened || '').slice(0, 10) === day; });
    var history = Object.keys(d.counts).sort().reverse().slice(0, 7).map(function (k) {
      var c = d.counts[k];
      return { day: k, amount: num(c.amount), at: c.at, by: c.by || '',
        expected: (c.expected == null ? null : num(c.expected)), diff: (c.diff == null ? null : num(c.diff)) };
    });
    return { day: day, moves: moves, byType: byType, opening: opening, inSum: inSum, outSum: outSum,
      expected: expected, counted: counted, diff: diff, pays: pays, byMethod: byMethod, unposted: unposted,
      shifts: shifts, history: history };
  }
  function setCount(day, amount, note) {
    var g = guard('cashbox', 'تسجيل عدّ الدرج');
    if (!g.ok) return g;
    var d = db();
    var dayCash = cashDay(day);
    d.counts[day] = { amount: r2(num(amount)), at: nowIso(), by: me().name || '', note: String(note || ''),
      expected: dayCash.expected, diff: r2(num(amount) - dayCash.expected) };
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ العدّ' };
    audit('عدّ درج ' + arDate(day) + ': ' + moneyTxt(amount) + ' (فرق ' + moneyTxt(num(amount) - dayCash.expected) + ')', { module: 'payments' });
    return { ok: true };
  }

  /* ================= CSS ================= */
  function injectCss() {
    if (document.getElementById('ppCss')) return;
    var css = '' +
      '.pp-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}' +
      '.pp-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:12px;margin-bottom:14px}' +
      '.pp-kpis.four{grid-template-columns:repeat(4,minmax(0,1fr))}' +
      '.pp-kpis.three{grid-template-columns:repeat(3,minmax(0,1fr))}' +
      '@media (max-width:1180px){.pp-kpis,.pp-kpis.four,.pp-kpis.three{grid-template-columns:repeat(3,minmax(0,1fr))}}' +
      '@media (max-width:820px){.pp-kpis,.pp-kpis.four,.pp-kpis.three{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}}' +
      '@media (max-width:820px){.pp-kpis .kpi{padding:11px 12px}.pp-kpis .kpi .v{font-size:1.375rem}.pp-kpis .kpi .d{font-size:0.71875rem}}' +
      '.pp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:10px}' +
      '.pp-form{padding:14px}' +
      '.pp-row{display:flex;gap:10px;align-items:center;flex-wrap:wrap}' +
      '.pp-chk{display:flex;gap:8px;align-items:center;font-size:0.78125rem;color:var(--muted);cursor:pointer;padding:6px 0}' +
      '.pp-chk input{width:18px;height:18px;accent-color:#FFC700}' +
      '.pp-tbl{width:100%;border-collapse:collapse}' +
      '.pp-acts{display:flex;gap:6px;flex-wrap:wrap}' +
      '.pp-thumb{width:38px;height:38px;border-radius:9px;object-fit:cover;border:1px solid var(--line);cursor:pointer;background:#0B1020;display:block}' +
      '.pp-big{width:100%;max-height:70vh;object-fit:contain;border-radius:14px;background:#0B1020;display:block}' +
      '.pp-mono{font-variant-numeric:tabular-nums}' +
      '.pp-cell{display:flex;flex-direction:column;gap:2px;align-items:flex-start;text-align:right}' +
      '.pp-cell>span{font-size:0.71875rem;color:var(--dim);line-height:1.7}' +
      '.pp-empty-cell{text-align:center;color:var(--dim);padding:18px 10px}' +
      '.pp-bar{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 12px}' +
      '.pp-b{height:8px;border-radius:6px;background:#1A2432;overflow:hidden;min-width:80px}' +
      '.pp-b i{display:block;height:100%}' +
      '@media (max-width:600px){' +
        '.pp-tabs .btn{flex:1 1 44%}' +
        '.pp-grid{grid-template-columns:1fr}' +
        '.pp-form{padding:12px}' +
        '.tbl-wrap{overflow:visible!important}' +
        '.pp-tbl{display:block}' +
        '.pp-tbl thead{display:none}' +
        '.pp-tbl tbody{display:block}' +
        '.pp-tbl tbody tr{display:block;border:1px solid var(--line);border-radius:16px;padding:10px 12px;margin:0 0 10px;background:var(--panel2)}' +
        '.pp-tbl tbody tr:hover td{background:transparent}' +
        '.pp-tbl tbody td{display:flex;align-items:baseline;justify-content:space-between;gap:12px;border:0;padding:4px 0;white-space:normal;text-align:right;min-height:0}' +
        '.pp-tbl tbody td::before{content:attr(data-l);color:var(--dim);font-size:0.75rem;font-weight:700;flex:0 0 auto}' +
        '.pp-tbl tbody td:not([data-l])::before{content:none}' +
        '.pp-tbl tbody td.pp-acts{justify-content:flex-start;flex-wrap:wrap;border-top:1px solid var(--line);margin-top:8px;padding-top:8px}' +
        '.pp-tbl tbody tr.pp-empty-tr{background:transparent;border:0;padding:0;margin:0}' +
        '.pp-tbl tbody tr.pp-empty-tr td{display:block;text-align:center;color:var(--dim);padding:14px 4px}' +
      '}';
    var st = document.createElement('style');
    st.id = 'ppCss';
    st.textContent = css;
    document.head.appendChild(st);
  }

  /* ================= عناصر واجهة مشتركة ================= */
  function kpi(title, val, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k">' + esc(title) + '</div>' +
      '<div class="v">' + val + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function kpiStrip() {
    var t = totals(), a = aging();
    return '<div class="pp-kpis">' +
      kpi('محصّل الشهر', maskMoney(t.month), 'دفعات مسجلة في ' + monthName(today().slice(0, 7)), 'green') +
      kpi('دفعات غير مطبقة', maskMoney(t.unapplied), t.unappliedCount ? count(t.unappliedCount, F_PAY) + ' محتاجة مطابقة' : 'كله مطبّق', t.unappliedCount ? 'red' : 'green') +
      kpi('متأخرات العملاء', maskMoney(a.total.inv), a.total.count ? count(a.total.count, F_INV) + ' مفتوحة' : 'مفيش فواتير مفتوحة', a.total.inv > 0 ? 'gold' : 'green') +
      kpi('أقدم من 90 يوم', maskMoney(a.total.b4), a.total.b4 > 0 ? 'محتاج متابعة فورية' : 'مفيش ديون قديمة', a.total.b4 > 0 ? 'red' : 'green') +
      kpi('طلبات آجلة', maskMoney(a.total.ord), 'مبيعات من غير فاتورة', a.total.ord > 0 ? 'orange' : 'green') +
      '</div>';
  }
  function tabsBar() {
    var t = totals();
    var list = [
      { k: 'collect', t: 'تسجيل دفعة' },
      { k: 'unapplied', t: 'غير مطبقة' + (t.unappliedCount ? ' (' + t.unappliedCount + ')' : '') },
      { k: 'aging', t: 'أعمار الديون' },
      { k: 'cash', t: 'يومية الكاش' }
    ];
    return '<div class="pp-tabs">' + list.map(function (x) {
      return '<button class="btn' + (x.k === TAB ? ' primary' : '') + '" data-pp="tab" data-k="' + x.k + '">' + esc(x.t) + '</button>';
    }).join('') + '</div>';
  }
  function totals() {
    var m = today().slice(0, 7);
    var month = 0, unapplied = 0, unappliedCount = 0, count = 0;
    allPayments().forEach(function (p) {
      count++;
      var pd = p.date || localDayOf(p.at);
      if (String(pd).slice(0, 7) === m) month = r2(month + num(p.amount));
      var r = restOf(p);
      if (r > 0.004) { unapplied = r2(unapplied + r); unappliedCount++; }
    });
    return { count: count, month: month, unapplied: unapplied, unappliedCount: unappliedCount };
  }

  /* ================= تبويب: تسجيل دفعة ================= */
  var LAST_CUSTS = [];
  function methodFieldsHtml(method, v) {
    var m = methodOf(method), out = [];
    (m.need || []).forEach(function (f) {
      var meta = FIELDS[f];
      out.push('<label><div class="fl">' + esc(meta.t) + '</div><input class="input" id="ppF_' + f + '" ' +
        (f === 'wallet' || f === 'card4' || f === 'ref' || f === 'chequeNo' ? 'inputmode="numeric" ' : '') +
        'placeholder="' + esc(meta.ph) + '" value="' + esc((v && v[f]) || '') + '"></label>');
    });
    if (m.k === 'شيك') {
      out.push('<label><div class="fl">تاريخ استحقاق الشيك</div>' +
        window.QUI.dateField('ppF_chequeDue', { value: (v && v.chequeDue) || '', hint: 'اكتب التاريخ بالعربي — مثال: 20 يناير 2027' }) + '</label>');
    }
    if (m.k === 'بطاقة') {
      out.push('<label><div class="fl">آخر 4 أرقام من الكارت</div><input class="input" id="ppF_card4" inputmode="numeric" maxlength="4" placeholder="1234" value="' + esc((v && v.card4) || '') + '"></label>');
    }
    return out.join('');
  }
  function collectTab() {
    LAST_CUSTS = customers();
    var opts = '<option value="">— عميل جديد —</option>' + LAST_CUSTS.map(function (c, i) {
      return '<option value="' + i + '">' + esc(c.name) + (c.phone ? ' — ' + esc(c.phone) : '') + '</option>';
    }).join('');
    var form = '<div class="pp-grid">' +
      '<label><div class="fl">عميل مسجل</div><select class="input" id="ppCust">' + opts + '</select></label>' +
      '<label><div class="fl">اسم العميل</div><input class="input" id="ppName" placeholder="مثال: سوبرماركت الأمانة" autocomplete="off"></label>' +
      '<label><div class="fl">الموبايل (للتذكير)</div><input class="input" id="ppPhone" inputmode="tel" placeholder="01012345678" autocomplete="off"></label>' +
      '<label><div class="fl">المبلغ (ج)</div><input class="input" id="ppAmount" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">طريقة الدفع</div><select class="input" id="ppMethod">' +
        METHODS.map(function (m) { return '<option value="' + esc(m.k) + '">' + esc(m.t) + '</option>'; }).join('') +
      '</select></label>' +
      '</div>' +
      '<div class="pp-grid" id="ppFields" style="margin-top:10px">' + methodFieldsHtml('كاش') + '</div>' +
      '<div class="pp-grid" style="margin-top:10px">' +
        '<label><div class="fl">ملاحظات</div><input class="input" id="ppNote" placeholder="مثال: دفعة على حساب نوفمبر"></label>' +
        '<label><div class="fl">صورة الإيصال</div><input type="file" accept="image/*" id="ppReceipt" style="display:none">' +
          '<button type="button" class="btn wide" data-pp="pickreceipt">ارفق صورة الإيصال</button></label>' +
      '</div>' +
      '<div id="ppReceiptPrev" style="margin-top:8px"></div>' +
      '<div class="pp-row" style="margin-top:6px">' +
        '<label class="pp-chk"><input type="checkbox" id="ppAuto" checked> وزّع المبلغ على أقدم الفواتير تلقائيًا</label>' +
        '<label class="pp-chk"><input type="checkbox" id="ppPost" checked> سجّل الحركة في الخزنة</label>' +
      '</div>' +
      '<div class="pp-bar" style="margin-top:12px"><button class="btn primary" data-pp="save">سجّل الدفعة</button>' +
        '<button class="btn ghost" data-pp="reset">مسح الحقول</button></div>';
    return '<div class="panel" style="margin-bottom:12px"><div class="panel-head"><h2>دفعة جديدة</h2>' +
      '<div class="spacer"></div><span class="chip">أي طريقة دفع · أي عملة حساب</span></div>' +
      '<div class="pp-form">' + form + '</div></div>' + recentPanel();
  }
  function recentPanel() {
    var rows = allPayments().slice(0, 20);
    var body = rows.length ? rows.map(function (p) {
      var st = statusOf(p);
      return '<tr>' +
        '<td data-l="التاريخ">' + esc(arDate(p.date)) + '</td>' +
        '<td data-l="العميل"><div class="pp-cell"><b>' + esc(p.customer.name) + '</b>' +
          (p.customer.phone ? '<span>' + esc(p.customer.phone) + '</span>' : '') + '</div></td>' +
        '<td data-l="المبلغ" class="num pp-mono">' + maskMoney(p.amount) + '</td>' +
        '<td data-l="الطريقة"><span class="tag">' + esc(p.method) + '</span></td>' +
        '<td data-l="المرجع">' + esc(refOf(p)) + '</td>' +
        '<td data-l="الحالة"><div class="pp-cell"><span class="tag ' + st.cls + '">' + esc(st.k) + '</span>' +
          (restOf(p) > 0.004 && applied(p) > 0 ? '<span class="tag">باقي ' + esc(moneyTxt(restOf(p))) + '</span>' : '') + '</div></td>' +
        '<td class="pp-acts" data-l="">' +
          (p.receipt ? '<button class="btn sm ghost" data-pp="receipt" data-id="' + esc(p.id) + '">الإيصال</button>' : '') +
          (restOf(p) > 0.004 ? '<button class="btn sm" data-pp="auto" data-id="' + esc(p.id) + '" title="وزّع على أقدم الفواتير">تلقائي</button>' +
            '<button class="btn sm" data-pp="manual" data-id="' + esc(p.id) + '">يدوي</button>' : '') +
          (applied(p) > 0 ? '<button class="btn sm ghost" data-pp="unalloc" data-id="' + esc(p.id) + '" title="إلغاء توزيع الدفعة وإرجاع المبالغ">فك التوزيع</button>' : '') +
          '<button class="btn sm ghost" data-pp="del" data-id="' + esc(p.id) + '">حذف</button>' +
        '</td></tr>';
    }).join('') : '<tr class="pp-empty-tr"><td colspan="7" class="pp-empty-cell">مفيش دفعات مسجلة لحد الآن. سجّل أول دفعة من الفورم فوق.</td></tr>';
    return '<div class="panel"><div class="panel-head"><h2>آخر المدفوعات</h2><div class="spacer"></div>' +
      '<span class="chip">' + esc(count(allPayments().length, F_PAY)) + ' في السجل</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="pp-tbl"><thead><tr>' +
      '<th>التاريخ</th><th>العميل</th><th>المبلغ</th><th>الطريقة</th><th>المرجع</th><th>الحالة</th><th></th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div></div>';
  }

  /* ================= تبويب: غير مطبقة ================= */
  function unappliedTab() {
    var rows = allPayments().filter(function (p) { return restOf(p) > 0.004; });
    var list = rows.map(function (p) {
      var invs = invoicesFor(p.customer.name, p.customer.phone);
      var st = statusOf(p);
      return '<tr>' +
        '<td data-l="التاريخ">' + esc(arDate(p.date)) + '</td>' +
        '<td data-l="العميل"><div class="pp-cell"><b>' + esc(p.customer.name) + '</b>' +
          (p.customer.phone ? '<span>' + esc(p.customer.phone) + '</span>' : '') + '</div></td>' +
        '<td data-l="المبلغ" class="num pp-mono">' + maskMoney(p.amount) + '</td>' +
        '<td data-l="اتطبق" class="num pp-mono">' + maskMoney(applied(p)) + '</td>' +
        '<td data-l="الباقي" class="num pp-mono"><b style="color:#FF7A72">' + maskMoney(restOf(p)) + '</b></td>' +
        '<td data-l="الحالة"><div class="pp-cell"><span class="tag ' + st.cls + '">' + esc(st.k) + '</span>' +
          (invs.length ? '<span class="tag ok">' + esc(count(invs.length, F_INV)) + ' مفتوحة</span>' : '<span class="tag bad">مفيش فاتورة مفتوحة</span>') + '</div></td>' +
        '<td class="pp-acts" data-l="">' +
          (invs.length ? '<button class="btn sm primary" data-pp="auto" data-id="' + esc(p.id) + '">وزّع أقدم أولًا</button>' +
            '<button class="btn sm" data-pp="manual" data-id="' + esc(p.id) + '">توزيع يدوي</button>' : '') +
          '<button class="btn sm ghost" data-pp="del" data-id="' + esc(p.id) + '">حذف</button>' +
        '</td></tr>';
    }).join('');
    var body = rows.length ? list :
      '<tr class="pp-empty-tr"><td colspan="7" class="pp-empty-cell">مفيش دفعات غير مطبقة — كل قرش محصّل مربوط بفاتورته.</td></tr>';
    return '<div class="qm-note" style="margin-bottom:12px">الدفعة اللي مش مربوطة بفاتورة بتفضل «غير مطبقة» هنا لحد ما تحلّها. ' +
      '«وزّع أقدم أولًا» بيمشي على فواتير نفس العميل من الأقدم للأحدث ويسدّد منها. ' +
      'لو العميل ملوش فاتورة مفتوحة، الدفعة تفضل في الخزنة كدفعة مقدمة لحد ما تسجّل له فاتورة.</div>' +
      '<div class="panel"><div class="panel-head"><h2>دفعات مستنية المطابقة</h2><div class="spacer"></div>' +
      '<span class="chip red">' + esc(count(rows.length, F_PAY)) + ' · ' + esc(moneyTxt(totals().unapplied)) + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="pp-tbl"><thead><tr>' +
      '<th>التاريخ</th><th>العميل</th><th>المبلغ</th><th>اتطبق</th><th>الباقي</th><th>الحالة</th><th></th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div></div>';
  }

  /* ================= تبويب: أعمار الديون ================= */
  function agingTab() {
    var a = aging(), d = db();
    var buckets = '<div class="pp-kpis four">' +
      BUCKETS.map(function (b, i) {
        var tones = ['green', 'gold', 'orange', 'red'];
        return kpi(b.t, maskMoney(a.total[b.k]), esc(count(a.rows.filter(function (r) { return r[b.k] > 0; }).length, F_CUS)), tones[i]);
      }).join('') + '</div>';
    var rows = a.rows.map(function (c) {
      var total = r2(c.inv + c.ord);
      var last = d.reminders[c.key] ? arDate(String(d.reminders[c.key]).slice(0, 10)) : '—';
      var unap = allPayments().filter(function (p) {
        return norm(p.customer.name) === c.key && restOf(p) > 0.004;
      }).reduce(function (x, p) { return r2(x + restOf(p)); }, 0);
      return '<tr>' +
        '<td data-l="العميل"><div class="pp-cell"><b>' + esc(c.name) + '</b>' +
          (unap > 0 ? '<span class="tag warn">دفعة غير مطبقة ' + esc(moneyTxt(unap)) + '</span>' : '') +
          (c.phone ? '<span>' + esc(c.phone) + '</span>' : '') + '</div></td>' +
        '<td data-l="الإجمالي" class="num pp-mono"><b>' + maskMoney(total) + '</b></td>' +
        '<td data-l="0–30" class="num pp-mono">' + maskMoney(c.b1) + '</td>' +
        '<td data-l="31–60" class="num pp-mono">' + maskMoney(c.b2) + '</td>' +
        '<td data-l="61–90" class="num pp-mono">' + maskMoney(c.b3) + '</td>' +
        '<td data-l="+90" class="num pp-mono">' + (c.b4 > 0 ? '<b style="color:#FF7A72">' + maskMoney(c.b4) + '</b>' : maskMoney(0)) + '</td>' +
        '<td data-l="أقدم دين">' + dec(c.oldest) + ' يوم</td>' +
        '<td data-l="آخر تذكير">' + esc(last) + '</td>' +
        '<td class="pp-acts" data-l="">' +
          '<button class="btn sm primary" data-pp="remind" data-key="' + esc(c.key) + '">تذكير واتساب</button>' +
        '</td></tr>';
    }).join('');
    var body = a.rows.length ? rows :
      '<tr class="pp-empty-tr"><td colspan="9" class="pp-empty-cell">مفيش مستحقات مفتوحة — مفيش فواتير سارية ولا طلبات آجلة.</td></tr>';
    return '<div class="qm-note" style="margin-bottom:12px">الأعمار محسوبة من تاريخ الاستحقاق (أو تاريخ المستند لو مفيش استحقاق). ' +
      'المستند اللي لسه ما استحقش بيتحسب في شريحة 0–30. الأرقام من الفواتير السارية والطلبات اللي حالتها مش «مدفوع».</div>' +
      buckets +
      '<div class="panel"><div class="panel-head"><h2>أعمار الديون لكل عميل</h2><div class="spacer"></div>' +
      '<span class="chip">' + esc(count(a.rows.length, F_CUS)) + ' · ' + esc(moneyTxt(a.total.total)) + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="pp-tbl"><thead><tr>' +
      '<th>العميل</th><th>الإجمالي</th><th>٠–٣٠</th><th>٣١–٦٠</th><th>٦١–٩٠</th><th>+٩٠</th><th>أقدم دين</th><th>آخر تذكير</th><th></th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div></div>' +
      '<div class="qm-note" style="margin-top:10px">التوزيع التلقائي واليدوي بيشتغل على <b>الفواتير</b> بس. ' +
      'الطلبات الآجلة بتظهر هنا وفي رسالة التذكير، ولتحصيلها سجّل لها فاتورة من شاشة الفواتير.</div>';
  }

  /* ================= تبويب: يومية الكاش ================= */
  function cashTab() {
    if (!DAY) DAY = today();
    var c = cashDay(DAY);
    var diffTone = c.diff == null ? '' : (Math.abs(c.diff) < 0.5 ? 'green' : (c.diff > 0 ? 'gold' : 'red'));
    var head = '<div class="panel" style="margin-bottom:12px"><div class="panel-head"><h2>يومية الكاش</h2>' +
      '<div class="spacer"></div><span class="chip">' + esc(arDate(DAY)) + '</span></div>' +
      '<div class="pp-form"><div class="pp-row" style="align-items:flex-end">' +
        '<div style="flex:0 1 260px;min-width:190px"><div class="fl">اليوم</div>' +
          window.QUI.dateField('ppDay', { value: arDate(DAY), hint: 'اكتب التاريخ بالعربي — مثال: 18 ديسمبر 2026' }) + '</div>' +
        '<div class="pp-bar" style="margin:0">' +
          '<button class="btn primary" data-pp="day">اعرض اليوم</button>' +
          '<button class="btn" data-pp="count">سجّل عدّ الدرج</button>' +
          '<button class="btn ghost" data-pp="print">طباعة</button>' +
        '</div>' +
      '</div></div></div>';
    var kpis = '<div class="pp-kpis three">' +
      kpi('رصيد أول اليوم', maskMoney(c.opening), 'من حركات الخزنة قبل اليوم', '') +
      kpi('داخل النهاردة', maskMoney(c.inSum), 'مبيعات وتحصيل وإيداع', 'green') +
      kpi('خارج النهاردة', maskMoney(c.outSum), 'مصروفات وسحب وتحويل', 'orange') +
      kpi('المتوقع في الدرج', maskMoney(c.expected), 'محسوب من الحركات المسجلة', 'gold') +
      kpi('المسجل (العدّ)', c.counted ? maskMoney(c.counted.amount) : '—', c.counted ? ('عدّه ' + esc(c.counted.by || '') + ' · ' + esc(arDT(c.counted.at))) : 'لسه ما اتعملش عدّ', c.counted ? '' : 'red') +
      kpi('الفرق', c.diff == null ? '—' : maskMoney(c.diff), c.diff == null ? 'سجّل العدّ عشان يتحسب' : (Math.abs(c.diff) < 0.5 ? 'مطابق تمامًا' : (c.diff > 0 ? 'زيادة في الدرج' : 'عجز في الدرج')), diffTone) +
      '</div>';
    var movesBody = c.moves.length ? c.moves.map(function (m) {
      var isIn = IN_TYPES.indexOf(m.type) > -1;
      return '<tr><td data-l="الوقت">' + esc(arDT(m.ts)) + '</td>' +
        '<td data-l="النوع"><span class="tag ' + (isIn ? 'ok' : 'bad') + '">' + esc(m.type) + '</span></td>' +
        '<td data-l="البيان">' + esc(m.reason || '—') + '</td>' +
        '<td data-l="المبلغ" class="num pp-mono">' + (isIn ? '' : '− ') + maskMoney(m.amount) + '</td></tr>';
    }).join('') : '<tr class="pp-empty-tr"><td colspan="4" class="pp-empty-cell">مفيش حركات نقدية على الدرج في اليوم ده.</td></tr>';
    var movesPanel = '<div class="panel" style="margin-bottom:12px"><div class="panel-head"><h2>حركات الدرج</h2>' +
      '<div class="spacer"></div><span class="chip">' + dec(c.moves.length) + ' حركة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="pp-tbl"><thead><tr>' +
      '<th>الوقت</th><th>النوع</th><th>البيان</th><th>المبلغ</th></tr></thead><tbody>' + movesBody + '</tbody></table></div></div>';
    var mkeys = Object.keys(c.byMethod);
    var byMethodBody = mkeys.length ? mkeys.map(function (k) {
      var b = c.byMethod[k];
      return '<tr><td data-l="الطريقة"><span class="tag">' + esc(b.method) + '</span></td>' +
        '<td data-l="العدد" class="num">' + dec(b.count) + '</td>' +
        '<td data-l="المبلغ" class="num pp-mono">' + maskMoney(b.amount) + '</td>' +
        '<td data-l="متسجّل" class="num pp-mono">' + maskMoney(b.posted) + '</td>' +
        '<td data-l="مش متسجّل" class="num pp-mono">' + (b.unposted > 0 ? '<b style="color:#FF7A72">' + maskMoney(b.unposted) + '</b>' : maskMoney(0)) + '</td></tr>';
    }).join('') : '<tr class="pp-empty-tr"><td colspan="5" class="pp-empty-cell">مفيش دفعات مسجلة في اليوم ده.</td></tr>';
    var byMethodPanel = '<div class="panel" style="margin-bottom:12px"><div class="panel-head"><h2>تحصيلات اليوم حسب الطريقة</h2>' +
      '<div class="spacer"></div><span class="chip">' + dec(c.pays.length) + ' دفعة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="pp-tbl"><thead><tr>' +
      '<th>الطريقة</th><th>العدد</th><th>المبلغ</th><th>متسجّل في الخزنة</th><th>مش متسجّل</th>' +
      '</tr></thead><tbody>' + byMethodBody + '</tbody></table></div></div>';
    var warn = c.unposted > 0.004 ?
      '<div class="qm-note bad" style="margin-bottom:12px">فيه <b>' + esc(moneyTxt(c.unposted)) + '</b> دفعات متسجلة النهاردة من غير حركة في الخزنة. ' +
      'لو الفلوس اتقبضت فعلًا، سجّلها في الخزنة عشان المتوقع يطابق الدرج.</div>' : '';
    var shifts = (c.shifts || []).length ?
      '<div class="panel" style="margin-bottom:12px"><div class="panel-head"><h2>ورديات اليوم</h2></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="pp-tbl"><thead><tr>' +
      '<th>فتحت</th><th>الرصيد الافتتاحي</th><th>المتوقع</th><th>المعدود</th><th>الفرق</th><th>الحالة</th></tr></thead><tbody>' +
      c.shifts.map(function (s) {
        var sm = {};
        try { sm = window.QCashbox.shiftMath(cashboxDoc(), s); } catch (e) { sm = { expected: 0 }; }
        return '<tr><td data-l="فتحت">' + esc(arDT(s.opened)) + '</td>' +
          '<td data-l="الافتتاحي" class="num pp-mono">' + maskMoney(s.openingCash) + '</td>' +
          '<td data-l="المتوقع" class="num pp-mono">' + maskMoney(sm.expected) + '</td>' +
          '<td data-l="المعدود" class="num pp-mono">' + (s.counted == null ? '—' : maskMoney(s.counted)) + '</td>' +
          '<td data-l="الفرق" class="num pp-mono">' + (s.diff == null ? '—' : maskMoney(s.diff)) + '</td>' +
          '<td data-l="الحالة"><span class="tag ' + (s.closed ? 'ok' : 'warn') + '">' + (s.closed ? 'مقفولة' : 'مفتوحة') + '</span></td></tr>';
      }).join('') + '</tbody></table></div></div>' : '';
    var hist = c.history.length ?
      '<div class="panel"><div class="panel-head"><h2>آخر عدّات الدرج</h2></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="pp-tbl"><thead><tr>' +
      '<th>اليوم</th><th>المعدود</th><th>المتوقع وقتها</th><th>الفرق</th><th>اللي عدّ</th></tr></thead><tbody>' +
      c.history.map(function (h) {
        return '<tr><td data-l="اليوم">' + esc(arDate(h.day)) + '</td>' +
          '<td data-l="المعدود" class="num pp-mono">' + maskMoney(h.amount) + '</td>' +
          '<td data-l="المتوقع" class="num pp-mono">' + (h.expected == null ? '—' : maskMoney(h.expected)) + '</td>' +
          '<td data-l="الفرق" class="num pp-mono">' + (h.diff == null ? '—' : maskMoney(h.diff)) + '</td>' +
          '<td data-l="اللي عدّ">' + esc(h.by || '—') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>' : '';
    return '<div id="ppCash">' + head + kpis + warn + movesPanel + byMethodPanel + shifts + hist + '</div>';
  }

  /* ================= نوافذ الحوار ================= */
  function manualDialog(id) {
    var p = getPayment(id);
    if (!p) return;
    var invs = invoicesFor(p.customer.name, p.customer.phone);
    if (!invs.length) { toast('مفيش فواتير مفتوحة للعميل «' + p.customer.name + '»'); return; }
    var rest = restOf(p);
    var rows = invs.map(function (x, i) {
      return '<tr><td data-l="الفاتورة">' + esc(x.no) + '</td>' +
        '<td data-l="الاستحقاق">' + esc(arDate(x.due || x.date)) + '</td>' +
        '<td data-l="المتبقي" class="num">' + esc(moneyTxt(x.dueAmt)) + '</td>' +
        '<td data-l="المبلغ"><input class="input" id="ppAl' + i + '" inputmode="decimal" placeholder="0" style="height:34px;text-align:center"></td></tr>';
    }).join('');
    var body = '<div class="qm-note" style="margin-bottom:10px">الباقي من الدفعة <b>' + esc(moneyTxt(rest)) + '</b> · العميل <b>' + esc(p.customer.name) + '</b></div>' +
      '<div class="pp-row" style="margin-bottom:8px"><button class="btn sm" data-ppm="fill">وزّع الباقي على الأقدم</button></div>' +
      '<div style="max-height:44vh;overflow:auto"><table class="pp-tbl" style="font-size:0.78125rem"><thead><tr>' +
      '<th>الفاتورة</th><th>الاستحقاق</th><th>المتبقي</th><th>المبلغ</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    window.QUI.modal({
      title: 'توزيع يدوي للدفعة', sub: 'اكتب المبلغ اللي هيتحسب على كل فاتورة', okText: 'طبّق التوزيع',
      body: body,
      onMount: function (el) {
        var btn = el.querySelector('[data-ppm="fill"]');
        if (btn) btn.onclick = function () {
          var left = rest;
          invs.forEach(function (x, i) {
            var inp = el.querySelector('#ppAl' + i);
            if (!inp) return;
            var v = r2(Math.min(left, x.dueAmt));
            inp.value = v > 0 ? String(v) : '';
            left = r2(left - v);
          });
        };
      },
      onOk: function (el, api) {
        var pairs = [];
        invs.forEach(function (x, i) {
          var inp = el.querySelector('#ppAl' + i);
          if (inp && num(inp.value) > 0) pairs.push({ invId: x.id, amount: num(inp.value) });
        });
        if (!pairs.length) { api.msg('اكتب مبلغ على فاتورة واحدة على الأقل', true); return false; }
        var r = manualAllocate(id, pairs);
        if (!r.ok) { api.msg(r.msg, true); return false; }
        toast('اتوزّع ' + moneyTxt(r.applied) + ' على ' + count(r.count, F_INV));
        rerender();
        return true;
      }
    });
  }

  function reminderDialog(key) {
    var a = aging(), row = null;
    for (var i = 0; i < a.rows.length; i++) if (a.rows[i].key === key) row = a.rows[i];
    if (!row) { toast('العميل مش موجود في قائمة المستحقات'); return; }
    var text = reminderText(row);
    var body = '<div class="qm-note" style="margin-bottom:10px">' + esc(row.name) + ' · الإجمالي <b>' + esc(moneyTxt(row.inv + row.ord)) +
      '</b> · أقدم مستند ' + dec(row.oldest) + ' يوم' + (row.phone ? ' · ' + esc(row.phone) : '') + '</div>' +
      '<textarea class="input" id="ppMsg" style="height:150px;padding:10px;line-height:1.95;resize:vertical">' + esc(text) + '</textarea>' +
      '<div class="pp-row" style="margin-top:8px"><button class="btn sm" data-ppm="copymsg">نسخ النص</button>' +
      '<button class="btn sm ghost" data-ppm="tmpl">تعديل نص الرسالة</button>' +
      (row.phone ? '' : '<span class="tag bad">مفيش رقم موبايل — ضيفه من شاشة العملاء</span>') + '</div>';
    window.QUI.modal({
      title: 'تذكير واتساب', sub: 'راجع النص قبل ما تبعته', okText: 'افتح واتساب', cancelText: 'إغلاق',
      body: body,
      onMount: function (el) {
        var c = el.querySelector('[data-ppm="copymsg"]');
        if (c) c.onclick = function () {
          var t = (el.querySelector('#ppMsg') || {}).value || '';
          if (copyText(t)) toast('النص اتنسخ'); else toast('مقدرتش أنسخ — حدد النص بيدك');
        };
        var t2 = el.querySelector('[data-ppm="tmpl"]');
        if (t2) t2.onclick = function () { templateDialog(); };
      },
      onOk: function (el) {
        var t = (el.querySelector('#ppMsg') || {}).value || '';
        if (!String(t).trim()) return false;
        var w = null;
        try { w = window.open(waLink(row.phone, t), '_blank'); } catch (e) { w = null; }
        markReminded(row.key);
        if (!w) { copyText(t); toast('المتصفح منع الفتح — النص اتنسخ، الصقه في واتساب'); }
        rerender();
        return true;
      }
    });
  }

  function templateDialog() {
    var body = '<div class="qm-note" style="margin-bottom:8px">المتغيرات اللي بتتبدل لوحدها: ' +
      '<b>{name}</b> اسم العميل · <b>{shop}</b> اسم المحل · <b>{amount}</b> المبلغ المتبقي · <b>{count}</b> عدد المستندات · <b>{oldest}</b> تاريخ أقدم مستند.</div>' +
      '<textarea class="input" id="ppTmpl" style="height:170px;padding:10px;line-height:1.95;resize:vertical">' + esc(template()) + '</textarea>';
    window.QUI.modal({
      title: 'نص رسالة التذكير', sub: 'بيتطبق على كل العملاء', okText: 'حفظ النص', body: body,
      onOk: function (el, api) {
        var t = String((el.querySelector('#ppTmpl') || {}).value || '').trim();
        if (!t) { api.msg('النص مش فاضي — اكتب رسالة أو ارجع للنص الافتراضي', true); return false; }
        var d = db(); d.settings.template = t;
        if (!save(d)) { api.msg('مقدرتش أحفظ النص', true); return false; }
        toast('نص التذكير اتحدث');
        rerender();
        return true;
      }
    });
  }

  function receiptDialog(id) {
    var p = getPayment(id);
    if (!p || !p.receipt) return;
    window.QUI.modal({
      title: 'إيصال الدفعة', sub: p.customer.name + ' · ' + moneyTxt(p.amount) + ' · ' + p.method,
      okText: 'إغلاق', cancelText: 'إغلاق',
      body: '<img class="pp-big" src="' + p.receipt + '" alt="إيصال الدفعة">',
      onOk: function () { return true; }
    });
  }

  function countDialog() {
    var c = cashDay(DAY || today());
    var body = '<div class="qm-note" style="margin-bottom:10px">المتوقع في الدرج محسوب من الحركات: <b>' + esc(moneyTxt(c.expected)) + '</b>. ' +
      'عدّ الفلوس اللي في الدرج فعلًا واكتب الرقم — الفرق بيتحسب لوحده.</div>' +
      '<label><div class="fl">المبلغ المعدود في الدرج (ج)</div><input class="input" id="ppCount" inputmode="decimal" placeholder="0"></label>' +
      '<label style="display:block;margin-top:10px"><div class="fl">ملاحظة (لو فيه فرق)</div><input class="input" id="ppCountNote" placeholder="مثال: فكة ناقصة / مصروف مش مسجل"></label>';
    window.QUI.modal({
      title: 'عدّ الدرج — ' + arDate(c.day), sub: 'المتوقع ' + moneyTxt(c.expected), okText: 'سجّل العدّ', body: body,
      onOk: function (el, api) {
        var v = (el.querySelector('#ppCount') || {}).value;
        if (String(v == null ? '' : v).trim() === '') { api.msg('اكتب المبلغ اللي عدّيته', true); return false; }
        var r = setCount(c.day, v, (el.querySelector('#ppCountNote') || {}).value);
        if (!r.ok) { api.msg(r.msg, true); return false; }
        toast('العدّ اتسجل — الفرق ' + moneyTxt(num(v) - c.expected));
        rerender();
        return true;
      }
    });
  }

  /* ================= صورة الإيصال ================= */
  function handleReceiptFile(file) {
    if (!file) { PENDING.receipt = ''; renderReceiptPrev(); return; }
    if (file.size > 8 * 1024 * 1024) { toast('الصورة كبيرة — خد صورة أصغر من 8 ميجا'); return; }
    var fr = new FileReader();
    fr.onload = function () {
      var img = new Image();
      img.onload = function () {
        try {
          var max = 900, w = img.width, h = img.height;
          if (w > max || h > max) { var s = Math.min(max / w, max / h); w = Math.round(w * s); h = Math.round(h * s); }
          var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
          var cx = cv.getContext('2d');
          cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.drawImage(img, 0, 0, w, h);
          var url = cv.toDataURL('image/jpeg', 0.62);
          if (url.length > 380000) url = cv.toDataURL('image/jpeg', 0.45);
          PENDING.receipt = url;
          renderReceiptPrev();
        } catch (e) { PENDING.receipt = ''; renderReceiptPrev(); toast('مقدرتش أقرا الصورة'); }
      };
      img.onerror = function () { PENDING.receipt = ''; renderReceiptPrev(); toast('الملف مش صورة'); };
      img.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  function renderReceiptPrev() {
    var host = document.getElementById('ppReceiptPrev');
    if (!host) return;
    host.innerHTML = PENDING.receipt
      ? '<div class="pp-row"><img class="pp-thumb" src="' + PENDING.receipt + '" alt="معاينة الإيصال">' +
        '<span style="font-size:0.75rem;color:var(--muted)">الإيصال جاهز — هيتحفظ مع الدفعة</span>' +
        '<button class="btn sm ghost" data-pp="rmreceipt">شيل الصورة</button></div>'
      : '';
  }

  /* ================= الشاشة ================= */
  function pageHead() {
    return '<div class="page-head"><div><h1>التحصيل والمدفوعات</h1>' +
      '<div class="desc">سجّل أي دفعة بأي طريقة، طابقها على الفواتير، واعرف مين متأخر عليك قد إيه — والأرقام كلها من دفاترك.</div></div>' +
      '<div class="actions"><button class="btn primary" data-pp="newpay">دفعة جديدة</button>' +
      '<button class="btn ghost" data-pp="tmplbtn">نص التذكير</button></div></div>';
  }
  function render() {
    injectCss();
    var isCash = TAB === 'cash';
    var body = TAB === 'unapplied' ? unappliedTab() : TAB === 'aging' ? agingTab() : isCash ? cashTab() : collectTab();
    return '<div id="ppRoot">' + pageHead() + tabsBar() + (isCash ? '' : kpiStrip()) + '<div id="ppBody">' + body + '</div></div>';
  }
  function afterRender() {
    try { if (document.getElementById('ppDay')) window.QUI.bindDate('ppDay'); } catch (e) {}
    try { if (document.getElementById('ppF_chequeDue')) window.QUI.bindDate('ppF_chequeDue'); } catch (e) {}
    renderReceiptPrev();
  }
  function rerender() {
    var v = document.getElementById('view');
    if (!v || !document.getElementById('ppRoot')) return;
    v.innerHTML = render();
    afterRender();
  }

  /* ================= قراءة الفورم والحفظ ================= */
  function formVal(id) { var e = document.getElementById(id); return e ? e.value : ''; }
  function readForm() {
    var idx = formVal('ppCust');
    var pick = (idx !== '' && LAST_CUSTS[+idx]) ? LAST_CUSTS[+idx] : null;
    var name = String(formVal('ppName') || '').trim() || (pick ? pick.name : '');
    var phone = String(formVal('ppPhone') || '').trim() || (pick ? pick.phone : '');
    var o = {
      customer: { name: name, phone: phone }, amount: formVal('ppAmount'),
      method: formVal('ppMethod') || 'كاش', note: formVal('ppNote'),
      receipt: PENDING.receipt || '', date: today(),
      toCashbox: !!(document.getElementById('ppPost') || {}).checked,
      autoAllocate: !!(document.getElementById('ppAuto') || {}).checked
    };
    ['ref', 'wallet', 'bank', 'chequeNo', 'card4'].forEach(function (f) {
      var e = document.getElementById('ppF_' + f); if (e) o[f] = e.value;
    });
    if (document.getElementById('ppF_chequeDue')) o.chequeDue = window.QUI.dateValue('ppF_chequeDue') || '';
    return o;
  }
  function doSave() {
    var r = addPayment(readForm());
    if (!r.ok) { toast(r.msg); return; }
    var extra = '';
    if (r.alloc) {
      extra = r.alloc.ok
        ? ' · اتوزّع ' + moneyTxt(r.alloc.applied) + ' على ' + count(r.alloc.count, F_INV)
        : ' · ' + (r.alloc.msg || '');
    }
    var left = restOf(r.payment);
    if (left > 0.004) extra += ' · فاضل ' + moneyTxt(left) + ' غير مطبق';
    toast('الدفعة اتسجلت' + extra, 3600);
    PENDING.receipt = '';
    TAB = 'collect';
    rerender();
  }

  /* ================= الأحداث ================= */
  function onDocClick(e) {
    var el = e.target && e.target.closest ? e.target.closest('[data-pp]') : null;
    if (!el) return;
    var root = document.getElementById('ppRoot');
    if (!root || !root.contains(el)) return;
    var act = el.getAttribute('data-pp');
    var id = el.getAttribute('data-id');
    if (act === 'tab') { TAB = el.getAttribute('data-k') || 'collect'; rerender(); return; }
    if (act === 'newpay') { TAB = 'collect'; rerender(); var a = document.getElementById('ppAmount'); if (a) a.focus(); return; }
    if (act === 'tmplbtn') { templateDialog(); return; }
    if (act === 'save') { doSave(); return; }
    if (act === 'reset') { PENDING.receipt = ''; rerender(); return; }
    if (act === 'pickreceipt') { var f0 = document.getElementById('ppReceipt'); if (f0) f0.click(); return; }
    if (act === 'rmreceipt') { PENDING.receipt = ''; renderReceiptPrev(); var f = document.getElementById('ppReceipt'); if (f) f.value = ''; return; }
    if (act === 'auto') {
      var r = autoAllocate(id);
      if (!r.ok) toast(r.msg);
      else toast('اتوزّع ' + moneyTxt(r.applied) + ' على ' + count(r.count, F_INV) +
        (r.left > 0.004 ? ' · فاضل ' + moneyTxt(r.left) + ' غير مطبق' : ''), 3600);
      rerender(); return;
    }
    if (act === 'manual') { manualDialog(id); return; }
    if (act === 'unalloc') {
      if (!window.confirm('هيتم إلغاء توزيع الدفعة وإرجاع المبالغ للفواتير. نكمل؟')) return;
      var u = unallocate(id);
      toast(u.ok ? ('اتلغى توزيع ' + moneyTxt(u.back) + (u.msg ? ' · ' + u.msg : '')) : u.msg);
      rerender(); return;
    }
    if (act === 'del') {
      if (!window.confirm('حذف الدفعة نهائيًا؟ الحركة اللي في الخزنة هتتعكس بقيد تصحيح.')) return;
      var dr = deletePayment(id);
      toast(dr.ok ? 'الدفعة اتحذفت' : dr.msg);
      rerender(); return;
    }
    if (act === 'receipt') { receiptDialog(id); return; }
    if (act === 'remind') { reminderDialog(el.getAttribute('data-key')); return; }
    if (act === 'day') {
      var iso = window.QUI.dateValue('ppDay');
      if (!iso) { toast('التاريخ مش مفهوم — اكتبه زي المثال'); return; }
      DAY = iso; rerender(); return;
    }
    if (act === 'count') { countDialog(); return; }
    if (act === 'print') { try { window.QUI.print(document.getElementById('ppCash')); } catch (e2) { toast('الطباعة مش متاحة'); } return; }
  }
  function onDocChange(e) {
    var t = e.target;
    if (!t || !t.id) return;
    var root = document.getElementById('ppRoot');
    if (!root || !root.contains(t)) return;
    if (t.id === 'ppMethod') {
      var box = document.getElementById('ppFields');
      if (box) {
        box.innerHTML = methodFieldsHtml(t.value);
        try { if (document.getElementById('ppF_chequeDue')) window.QUI.bindDate('ppF_chequeDue'); } catch (e2) {}
      }
      return;
    }
    if (t.id === 'ppCust') {
      var i = t.value;
      if (i !== '' && LAST_CUSTS[+i]) {
        var n = document.getElementById('ppName'), p = document.getElementById('ppPhone');
        if (n) n.value = LAST_CUSTS[+i].name;
        if (p) p.value = LAST_CUSTS[+i].phone || '';
      }
      return;
    }
    if (t.id === 'ppReceipt') { handleReceiptFile(t.files && t.files[0]); return; }
  }

  /* ================= التركيب: شاشة + بند في القائمة الجانبية ================= */
  var MINE = false;
  var NAV_ICON = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3v18M8 7h6a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h7"/></svg>';

  function registerNav() {
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, { label: 'التحصيل والمدفوعات', group: 'الفلوس', icon: 'money', render: function () { go(); } });
      }
    } catch (e) {}
  }
  function markActive() {
    if (!MINE) return;
    var host = document.getElementById('navList');
    if (!host) return;
    var items = host.querySelectorAll('.nav-item');
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute('data-go') === ROUTE) items[i].classList.add('active');
      else items[i].classList.remove('active');
    }
  }
  function go() {
    var view = document.getElementById('view');
    if (!view) return false;
    try { if (window.QUI && window.QUI.closeAll) window.QUI.closeAll(); } catch (e) {}
    MINE = true;
    var crumb = document.getElementById('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>التحصيل والمدفوعات</b>';
    view.removeAttribute('data-sec');
    view.innerHTML = render();
    try { window.scrollTo(0, 0); } catch (e2) {}
    try { if (window.__sideClose) window.__sideClose(true); } catch (e3) {}
    markActive(); afterRender();
    return true;
  }

  function install() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-go]') : null;
      if (!el) return;
      if (el.getAttribute('data-go') === ROUTE) {
        e.preventDefault(); e.stopPropagation(); go(); return;
      }
      MINE = false;
    }, true);
    document.addEventListener('click', onDocClick);
    document.addEventListener('change', onDocChange);
    registerNav();
    if (document.readyState !== 'loading') setTimeout(registerNav, 300);
    else document.addEventListener('DOMContentLoaded', function () { setTimeout(registerNav, 300); });
  }

  window.QPayPro = {
    ROUTE: ROUTE,
    render: render,
    go: go,
    tab: function (k) { TAB = k || TAB; return TAB; },
    add: addPayment,
    recordCollection: recordCollection,
    auto: autoAllocate,
    manual: manualAllocate,
    unallocate: unallocate,
    remove: deletePayment,
    payments: allPayments,
    aging: aging,
    cashDay: cashDay,
    setCount: setCount,
    reminderText: reminderText,
    openInvoices: openInvoices,
    template: template,
    ui: { receipt: receiptDialog, count: countDialog, remind: reminderDialog, manual: manualDialog }
  };

  install();
})();
