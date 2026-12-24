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
  /* يوم العمل المحلي (توقيت الجهاز، القاهرة عادةً) من طابع زمني: قصّ أول
     10 حروف من ISO بياخد يوم UTC، ففاتورة كاشير 01:14 بتوقيت القاهرة
     (23:14Z اليوم اللي قبله) كانت بتظهر بتاريخ امبارح وتخرج من
     «فواتير النهاردة» رغم إنها في إجمالي الشهر. التاريخ المجرد
     YYYY-MM-DD بيرجع زي ما هو — ده تاريخ مقصود مش لحظة زمنية. */
  function localDayOf(v) {
    var t = String(v == null ? '' : v).trim();
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    var d = new Date(t);
    if (!isFinite(d.getTime())) return '';
    try { if (window.QDay && window.QDay.iso) return window.QDay.iso(d); } catch (e) {}
    return localIso(d);
  }
  /* يوم عمل الفاتورة المعروض/المفلتر/المحسوب: فاتورة الكاشير (src=retail
     أو نسخة محفوظة بمرجع ref) يومها من لحظة البيع at بالتوقيت المحلي،
     وdate المحفوظة عليها ممكن تكون قصّ UTC قديم فما تتحكمش. الفاتورة
     اليدوية يومها date المقصودة اللي المستخدم كتبها، حتى لو at (لحظة
     التسجيل) في يوم تاني — ما بنغيّرش تاريخ يدوي مقصود. at الأصلية
     نفسها ما بتتلمسش أبدًا. */
  function invoiceDay(x) {
    if (!x) return '';
    if ((x.src === 'retail' || x.ref) && x.at) {
      var rd = localDayOf(x.at);
      if (rd) return rd;
    }
    return localDayOf(x.date) || localDayOf(x.at) || '';
  }
  function nowIso() { return new Date().toISOString(); }
  var uidSeq = 0;
  function uid(p) { return (p || 'IV') + '-' + Date.now().toString(36) + '-' + (++uidSeq).toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  function arDate(iso) {
    if (!iso) return 'غير محدد';
    /* طابع زمني كامل يتحول ليومه المحلي الأول — قصّه بياخد يوم UTC */
    var day = localDayOf(iso) || String(iso).slice(0, 10);
    try { if (window.QAr && window.QAr.date) return window.QAr.date(day); } catch (e) {}
    return day;
  }
  function me() { try { return (window.QSec && window.QSec.me) ? (window.QSec.me() || { name: '' }) : { name: '' }; } catch (e) { return { name: '' }; } }
  function audit(t, m) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, m || { module: 'invoices' }); } catch (e) {} }
  function toast(t, ms, kind) {
    if (typeof ms === 'string') { kind = ms; ms = null; }
    if (window.QUI && window.QUI.toast) { window.QUI.toast(t, ms, kind); return; }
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

  /* ===== بوابة تصدير/مشاركة الفاتورة (موجة 3) =====
     بيانات وهمية/demo أو تالفة/corrupt = قفل فعلي داخل المعالج نفسه
     (مش disabled بس)، فالنقر القسري البرمجي أو إزالة disabled ما يفتحش
     واتساب ولا يطبع ولا يولّد نص/رابط مشاركة — فاتورة من داتاسِت تجريبي
     ما تروحش لعميل حقيقي. «ناقص للقرار» (canJudge=false) وحده ما يقفلش:
     دي فاتورة فعلية مسجلة بتطلع زي ما هي، فمن QDataGate بنقرا
     isDemo/isCorrupt بس وبنتجاهل canJudge عمدًا.
     مصادر الحكم: علم demo/corrupt على مستند QD، QTestData.active إن توفر
     (تجريبي متتبع/quickstart)، صنف موسوم demo في QD.items، الفاتورة نفسها
     أو بند فيها موسوم demo، وبذرة quickstart.demo احتياطيًا لو QTestData
     مش محمّل. حدّ موثق: مخزنا QRetail/QInvoices لا يعرضان علم corrupt،
     فإشارة التلف هنا هي علم مستند QD (أو isCorrupt من QDataGate المشتق
     منه) بس — تلف مخزن الفواتير نفسه مش مكشوف من الواجهات دي.
     قرار صريح: sheetHtml معاينة على الشاشة لبيانات المستخدم نفسه (لا فتح/
     تنزيل/نسخ فيها) فلا تُقفل؛ القفل على مسار الطباعة printInvoice اللي
     بيحقنها في مضيف الطباعة، وعلى واتساب نصًا ورابطًا وإرسالًا. */
  function exportGate(what, inv) {
    var D = null;
    try { D = (window.QD && window.QD.load) ? window.QD.load() : null; } catch (e) { D = null; }
    var corrupt = !!(D && D.corrupt === true);
    var demo = !!(D && D.demo === true);
    if (window.QDataGate && window.QDataGate.evaluate) {
      try {
        var g = window.QDataGate.evaluate(D || undefined);
        if (g) { corrupt = corrupt || g.isCorrupt === true; demo = demo || g.isDemo === true; }
      } catch (e2) {}
    }
    if (!demo) {
      try { if (window.QTestData && window.QTestData.active) demo = !!window.QTestData.active(); } catch (e3) {}
    }
    if (!demo && D && Array.isArray(D.items))
      demo = D.items.some(function (x) { return x && x.demo === true; });
    if (!demo && inv)
      demo = inv.demo === true ||
        (Array.isArray(inv.lines) && inv.lines.some(function (l) { return l && l.demo === true; }));
    if (!demo) {
      try {
        var made = rawGet('quickstart.demo');
        if (made && Array.isArray(made.items) && made.items.length) demo = true;
      } catch (e4) {}
    }
    if (corrupt) return { ok: false, blocked: true, gate: 'corrupt',
      msg: 'مقفول: البيانات تالفة/غير مقروءة سليم — ' + what + ' واقف لحد ما تسترجع نسخة سليمة، عشان ما تطلعش فاتورة بأرقام غلط لعميل.' };
    if (demo) return { ok: false, blocked: true, gate: 'demo',
      msg: 'مقفول: دي بيانات وهمية/تجريبية — ' + what + ' واقف لحد ما تمسح البيانات التجريبية وتدخل فواتيرك الحقيقية، عشان فاتورة وهمية ما تروحش لعميل حقيقي.' };
    return null;
  }
  /* سبب القفل باين على الزرار نفسه؛ والحارس الحقيقي جوه المعالج */
  function gateAttrOf(g) {
    return g ? ' disabled title="' + esc(g.msg) + '"' : '';
  }
  function gateAttr(what, inv) {
    return gateAttrOf(exportGate(what, inv));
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
    /* سلوك الدفع الزائد واحد في كل المسارات (إنشاء/تعديل/تحصيل/كاشير):
       paid = المطبّق على الفاتورة ولا يتجاوز الإجمالي، tendered = المستلم فعلًا،
       change = الباقي الصريح الراجع للعميل (ما بيدخلش الخزنة)، remaining = total - paid.
       مفيش قصّ صامت: أي زيادة فوق الإجمالي بتظهر change محفوظة على الفاتورة. */
    var paidRaw = Math.max(0, r2(num(inv.paid)));
    var paid = Math.min(paidRaw, total);
    var change = inv.change != null ? Math.max(0, r2(num(inv.change))) : 0;
    if (paidRaw > total) change = Math.max(change, r2(paidRaw - total)); /* بيانات قديمة/مزامنة */
    var tendered = inv.tendered != null ? Math.max(0, r2(num(inv.tendered))) : r2(paid + change);
    /* فاتورة الكاشير: remaining المحفوظة عليها هي المرجع (إجماليها المحفوظ ممكن يفرق
       قروش عن إعادة حساب البنود+الضريبة) — ما نشتقش صفر/رقم تاني مكان قيمة محفوظة.
       فواتير الوحدة نفسها remaining فيها مختومة بـ stampTotals فبتتشتق من الإجمالي. */
    var due = (inv.src === 'retail' && inv.remaining != null)
      ? Math.max(0, r2(num(inv.remaining))) : r2(total - paid);
    return { lines: lines, subtotal: subtotal, discount: discount, taxable: taxable, taxPct: taxPct, tax: tax,
      total: total, paid: paid, due: due, remaining: due, change: change, tendered: tendered };
  }

  /* حفظ paid/tendered/change/remaining على الفاتورة نفسها عشان إعادة الطباعة بعد refresh
     تطلع نفس الأرقام من غير ما تعتمد على ذاكرة الشاشة. */
  function stampTotals(inv, c) {
    inv.paid = c.paid; inv.tendered = c.tendered; inv.change = c.change; inv.remaining = c.remaining;
    return inv;
  }
  /* صافي اللي دخل الخزنة فعلًا من الفاتورة دي: دفعات موسومة cashTag + تسوياتها،
     وحركة قديمة بوسم ثابت inv-<id> من قبل موجة 3 لو موجودة. العكس ما يتجاوزش الصافي ده. */
  /* حركة خزنة اتسجلت وبعدين حفظ الفاتورة فشل: تعويض بقيد عكسي موثق بوسم مربوط
     (QCashbox.compensate) بدل ما تفضل حركة يتيمة بلا فاتورة. لو التعويض نفسه فشل
     بنقول كده صراحة في الرسالة مع الوسم عشان تتراجع يدويًا — مفيش إخفاء. */
  function compensateCash(type, amount, tag, account, why) {
    try {
      if (window.QCashbox && window.QCashbox.compensate) {
        var c = window.QCashbox.compensate(type, amount, tag, account, why);
        if (c && (c.ok || c.duplicate)) return { ok: true };
        return { ok: false, msg: (c && c.msg) || '' };
      }
    } catch (e) { return { ok: false, msg: String(e.message || e) }; }
    return { ok: false, msg: 'الخزنة مش محمّلة' };
  }
  function saveFailMsg(base, move) {
    if (!move) return { ok: false, msg: base };
    var comp = compensateCash(move.type, move.amount, move.tag, move.account, move.why);
    if (comp.ok) return { ok: false, compensated: true, cashTag: move.tag,
      msg: base + ' — حركة الخزنة اتعوّضت بقيد عكسي موثق بوسم ' + move.tag + '-comp، صافي الخزنة زي ما كان، وحاول تاني' };
    return { ok: false, compensated: false, cashTag: move.tag,
      msg: base + ' — تنبيه: تعويض حركة الخزنة فشل (' + comp.msg + ')، راجع الخزنة يدويًا: حركة «' + move.type + '» بوسم ' + move.tag + ' لسه من غير فاتورة محفوظة' };
  }
  function accountForMethod(method) {
    return method === 'فودافون كاش' || method === 'محفظة' ? 'محفظة'
      : (method === 'تحويل بنكي' || method === 'تحويل' || method === 'بطاقة' || method === 'كارت' ? 'بنك' : 'درج');
  }
  function cashboxedNet(inv) {
    var net = 0;
    (inv.payments || []).forEach(function (p) { if (p && p.cashTag) net = r2(net + num(p.amount)); });
    try {
      var moves = (window.QCashbox && window.QCashbox.load) ? (window.QCashbox.load().moves || []) : [];
      moves.forEach(function (m) { if (m && m.tag === 'inv-' + inv.id) net = r2(net + num(m.amount)); });
    } catch (e) {}
    return net;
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
      var ref = l.itemId || l.sku || l.barcode || l.code || '';
      if (cat) {
        var it = null;
        if (ref) for (var i = 0; i < cat.length; i++) { if (cat[i] && (cat[i].id === ref || cat[i].sku === ref || cat[i].barcode === ref)) { it = cat[i]; break; } }
        if (!it) for (var j = 0; j < cat.length; j++) { if (cat[j] && cat[j].name === name) { it = cat[j]; break; } }
        if (it) { cost = num(it.cost) * qty; if (!ref) ref = it.id || it.sku || ''; }
      }
      /* حفظ مرجع الصنف: من غيره سطر البيع بيتربط بالاسم بس وبيضيع مع الأسماء المكررة */
      out.push({ name: name, itemId: ref || undefined, sku: l.sku || ref || undefined, qty: qty, price: price, disc: Math.max(0, num(l.disc)), cost: cost });
    });
    return out;
  }
  function createInvoice(o) {
    o = o || {};
    var lines = cleanLines(o.lines);
    if (!lines.length) return { ok: false, msg: 'ضيف بند واحد على الأقل (اسم الصنف والكمية)' };
    var d = db();
    if (o.idemKey) {
      var dupInv = (d.items || []).filter(function (x) { return x && x.idemKey === o.idemKey; })[0];
      if (dupInv) return { ok: true, duplicate: true, invoice: dupInv, totals: calc(dupInv) };
    }
    var nn = nextNo(d);
    var who = me();
    var rec = {
      id: uid('IV'), n: nn.n, no: nn.no,
      at: nowIso(), date: isoDate(o.date) || today(), due: isoDate(o.due) || '',
      customer: { name: String((o.customer && o.customer.name) || o.client || '').trim(),
        phone: String((o.customer && o.customer.phone) || '').trim(),
        address: String((o.customer && o.customer.address) || '').trim() },
      lines: lines, discount: Math.max(0, num(o.discount)), taxPct: Math.max(0, num(o.taxPct)),
      paid: Math.max(0, num(o.tendered != null ? o.tendered : o.paid)), method: String(o.method || 'كاش'),
      note: String(o.note || '').trim(), status: 'سارية', cancel: null,
      payments: [], orderId: String(o.orderId || ''), source: String(o.source || 'يدوي'),
      by: who.name || '', shopSnap: o.shopSnap || null, idemKey: o.idemKey || ''
    };
    var c = calc(rec);
    stampTotals(rec, c);
    var entry = null, cashMove = null;
    if (c.tendered > 0) {
      entry = { id: uid('PAY'), at: rec.at, amount: c.paid,
        tendered: c.tendered, change: c.change, method: rec.method, by: rec.by,
        idemKey: o.idemKey ? o.idemKey + ':initial' : '' };
      rec.payments.push(entry);
    }
    /* المستلم وقت إنشاء فاتورة يدوية فلوس حقيقية: لو الواجهة طلبت الترحيل
       (الافتراضي فيها) يدخل الخزنة مرة واحدة بحساب وسيلته ووسم القيد.
       API بلا toCashbox يفضل بلا ترحيل لاستيراد/تاريخي مقصود. */
    if (o.toCashbox && entry && c.paid > 0 && rec.method !== 'آجل' && rec.method !== 'استبدال') {
      if (!window.QCashbox || !window.QCashbox.addMove)
        return { ok: false, msg: 'الخزنة مش محمّلة — الفاتورة ما اتحفظتش عشان المستلم ما يضيعش من الخزنة' };
      var acct0 = o.account || accountForMethod(rec.method);
      var type0 = rec.method === 'كاش' ? 'مبيعات كاش'
        : (acct0 === 'محفظة' ? 'محفظة' : 'تحصيل آجل');
      var tag0 = 'inv-' + rec.id + '-' + entry.id;
      var mv0 = window.QCashbox.addMove(type0, c.paid,
        'مستلم فاتورة ' + rec.no + (rec.customer.name ? ' · ' + rec.customer.name : ''),
        { tag: tag0, account: acct0 });
      if (!mv0 || !mv0.ok || mv0.duplicate)
        return { ok: false, msg: 'حركة الخزنة مامشيتش — الفاتورة ما اتحفظتش' + (mv0 && mv0.msg ? ': ' + mv0.msg : '') };
      entry.cashTag = tag0; entry.cashAccount = acct0;
      cashMove = { type: type0, amount: c.paid, tag: tag0, account: acct0, why: 'فشل حفظ فاتورة ' + rec.no };
    }
    d.items.push(rec);
    if (!save(d)) return saveFailMsg('مقدرتش أحفظ الفاتورة على الجهاز', cashMove);
    audit('فاتورة ' + rec.no + ' · ' + moneyTxt(c.total) + (rec.customer.name ? ' · ' + rec.customer.name : ''), {});
    return { ok: true, invoice: rec, totals: c };
  }

  function updateInvoice(id, o) {
    o = o || {};
    var d = db(), inv = byId(id, d);
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية، مينفعش تتعدل' };
    if (inv.src === 'retail') return { ok: false, msg: 'فاتورة الكاشير بتتعدل وتتحصّل من شاشة الكاشير' };
    if (o.idemKey && (inv.payments || []).some(function (x) { return x && x.idemKey === o.idemKey; }))
      return { ok: true, duplicate: true, invoice: inv, totals: calc(inv), adjustment: null };
    /* التاريخ ما بيتمسحش أبدًا: أي تغيير في المدفوع (تخفيض صريح أو إجمالي صغّر بعد تعديل
       بنود/خصم) بيتسجل قيد تسوية adjustment فوق الدفعات الأصلية، ولو الفلوس كانت دخلت
       الخزنة فعلًا بيطلع قيد «عكس تحصيل» بنفس القدر (بحد أقصى صافي اللي دخل الخزنة). */
    var prev = calc(inv), prevPaid = prev.paid;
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
    var handed = (o.paid != null || o.tendered != null)
      ? Math.max(0, r2(num(o.tendered != null ? o.tendered : o.paid))) : null;
    inv.paid = handed != null ? handed : prevPaid;
    if (handed != null) { delete inv.change; delete inv.tendered; }
    var c = calc(inv);
    var delta = r2(c.paid - prevPaid);
    var entry = null, cash = { ok: false, msg: 'مش مطلوب' }, cashMove = null;
    if (delta !== 0 || (handed != null && c.change !== prev.change)) {
      entry = { id: uid('ADJ'), at: nowIso(), kind: 'adjustment', amount: delta,
        prevPaid: prevPaid, newPaid: c.paid, method: o.method || inv.method || 'كاش',
        idemKey: o.idemKey || '',
        by: me().name || '', reason: String(o.paidReason || (handed != null ? 'تعديل المدفوع' : 'تسوية بعد تعديل الفاتورة')) };
      if (delta < 0) {
        var rev = Math.min(-delta, Math.max(0, cashboxedNet(inv)));
        entry.cashReversed = 0;
        if (rev > 0) {
          if (!window.QCashbox || !window.QCashbox.addMove)
            return { ok: false, msg: 'الخزنة مش محمّلة — التعديل ما اتحفظش عشان العكس ما يضيعش' };
          var tag = 'inv-adj-' + inv.id + '-' + entry.id;
          cash = window.QCashbox.addMove('عكس تحصيل', rev,
            'عكس تحصيل فاتورة ' + inv.no + ' — ' + entry.reason, { tag: tag, account: o.account || accountForMethod(entry.method) });
          if (!cash || !cash.ok || cash.duplicate)
            return { ok: false, msg: 'حركة عكس الخزنة مامشيتش — التعديل ما اتحفظش' + (cash && cash.msg ? ': ' + cash.msg : '') };
          entry.cashTag = tag; entry.cashReversed = rev;
          cashMove = { type: 'عكس تحصيل', amount: rev, tag: tag, account: o.account || accountForMethod(entry.method), why: 'فشل حفظ تعديل فاتورة ' + inv.no };
        } else {
          cash = { ok: false, msg: 'مفيش تحصيل خزنة سابق على الفاتورة دي — التسوية اتسجلت في تاريخ الفاتورة بس' };
        }
      } else if (delta > 0 && o.toCashbox) {
        if (!window.QCashbox || !window.QCashbox.addMove)
          return { ok: false, msg: 'الخزنة مش محمّلة — التعديل ما اتحفظش' };
        var tag2 = 'inv-adj-' + inv.id + '-' + entry.id;
        cash = window.QCashbox.addMove('تحصيل آجل', delta,
          'تسوية تحصيل فاتورة ' + inv.no + ' — ' + entry.reason, { tag: tag2, account: o.account || accountForMethod(entry.method) });
        if (!cash || !cash.ok || cash.duplicate)
          return { ok: false, msg: 'حركة الخزنة مامشيتش — التعديل ما اتحفظش' + (cash && cash.msg ? ': ' + cash.msg : '') };
        entry.cashTag = tag2; entry.cashAccount = o.account || accountForMethod(entry.method);
        cashMove = { type: 'تحصيل آجل', amount: delta, tag: tag2, account: o.account || accountForMethod(entry.method), why: 'فشل حفظ تعديل فاتورة ' + inv.no };
      }
      inv.payments = inv.payments || [];
      inv.payments.push(entry);
    }
    stampTotals(inv, c);
    if (handed == null) { inv.change = prev.change; inv.tendered = prev.tendered; }
    if (!save(d)) return saveFailMsg('مقدرتش أحفظ التعديل على الجهاز', cashMove);
    audit('تعديل فاتورة ' + inv.no + (entry ? ' · تسوية مدفوع ' + moneyTxt(delta) + ' (' + moneyTxt(prevPaid) + ' ← ' + moneyTxt(c.paid) + ')' : ''), {});
    return { ok: true, invoice: inv, totals: calc(inv), adjustment: entry, cash: cash };
  }

  /* تراجع موثق عن تغيير paid (تعويض داخلي لـ payments-pro: توزيع/إلغاء توزيع
     عدّل الفاتورة وبعدين حفظ الدفعة فشل): بيرجع snapshot الـ paid/tendered/change
     بالظبط زي ما كانت، بقيد adjustment في التاريخ، وبلا أي حركة خزنة أبدًا —
     updateInvoice كان ممكن يعكس تحصيل خزنة قديم (cashboxedNet) أو يمسح
     tendered/change، والتراجع هنا لازم يبقى صافي صفر على الخزنة والتاريخ معًا.
     فشل الحفظ = {ok:false,msg} ومفيش حاجة اتحفظت، فالمستدعي يعلن التعارض. */
  function restorePaid(id, snap, reason) {
    snap = snap || {};
    var d = db(), inv = byId(id, d);
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية، مينفعش تتعدل' };
    if (inv.src === 'retail') return { ok: false, msg: 'فاتورة الكاشير بتتعدل وتتحصّل من شاشة الكاشير' };
    if (!String(reason || '').trim()) return { ok: false, msg: 'التراجع عن المدفوع محتاج سبب موثق' };
    var prev = calc(inv);
    inv.paid = Math.max(0, r2(num(snap.paid)));
    inv.tendered = Math.max(0, r2(num(snap.tendered)));
    inv.change = Math.max(0, r2(num(snap.change)));
    var c = calc(inv), delta = r2(c.paid - prev.paid), entry = null;
    if (delta !== 0 || c.tendered !== prev.tendered || c.change !== prev.change) {
      entry = { id: uid('ADJ'), at: nowIso(), kind: 'adjustment', amount: delta,
        prevPaid: prev.paid, newPaid: c.paid, method: inv.method || 'كاش', cashReversed: 0,
        by: me().name || '', reason: String(reason).trim() };
      inv.payments = inv.payments || [];
      inv.payments.push(entry);
    }
    stampTotals(inv, c);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ التراجع عن مدفوع فاتورة ' + inv.no + ' على الجهاز' };
    audit('تراجع مدفوع فاتورة ' + inv.no + ' · ' + String(reason).trim() +
      ' (' + moneyTxt(prev.paid) + ' ← ' + moneyTxt(c.paid) + ')', {});
    return { ok: true, invoice: inv, totals: calc(inv), adjustment: entry };
  }

  /* إلغاء كامل (مش مرتجع جزئي): الفاتورة بتفضل في السجل برقمها، وبتخرج من الحسابات.
     المرتجع الجزئي من سطر فاتورة كاشير مساره openReturn/QRetail.ret بإشعار دائن. */
  function cancelInvoice(id, reason) {
    var d = db(), inv = byId(id, d);
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية بالفعل' };
    if (inv.src === 'retail') return { ok: false, msg: 'فاتورة الكاشير بتتعدل وتتحصّل من شاشة الكاشير' };
    var why = String(reason || '').trim();
    if (!why) return { ok: false, msg: 'اكتب سبب الإلغاء (خطأ في البنود / إلغاء العميل) — الإلغاء مش مرتجع جزئي' };
    inv.status = 'ملغية';
    inv.cancel = { at: nowIso(), reason: why, by: me().name || '' };
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الإلغاء على الجهاز' };
    audit('إلغاء فاتورة ' + inv.no + ' · ' + why, {});
    return { ok: true, invoice: inv };
  }

  /* سداد على فاتورة (كاش / تحويل / محفظة): كل تحصيل بمعرف ووسم خزنة فريدين،
     فالتحصيل التاني على نفس الفاتورة عمره ما بيترفض كـ«مكرر» بصمت.
     لو المستلم أكبر من المتبقي: المطبّق = المتبقي، والزيادة change صريح راجع
     للعميل وما بيدخلش الخزنة — نفس سلوك الإنشاء والتعديل بالظبط. */
  function payInvoice(id, amount, o) {
    o = o || {};
    var d = db(), inv = byId(id, d);
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية، مينفعش يتسجل عليها دفع' };
    /* حارس أخير مقصود في Wave5: API الفواتير ما بيحصّلش كاشير مباشرة.
       سلوك Origin (التحصيل من شاشة الفاتورة) موجود أصلًا في openPay
       اللي بيفوّض QRetail.collect، وواجهة Origin QRetail.payInvoice
       موجودة في retail — فتفويض هنا كان هيكسر عقد الحارس بلا مكسب. */
    if (inv.src === 'retail') return { ok: false, msg: 'فاتورة الكاشير بتتحصّل من مسار الكاشير المربوط بها — افتح تحصيلها من تفاصيل الفاتورة' };
    var handed = r2(num(amount));
    if (!(handed > 0)) return { ok: false, msg: 'اكتب مبلغ أكبر من صفر' };
    /* نفس محاولة التحصيل بمفتاحها = نفس القيد، حتى لو الفاتورة اتقفلت
       بالأولى: إعادة النقر/المحاولة ما تعملش قيدًا ولا خزنة ثانية. */
    if (o.idemKey) {
      var dup = (inv.payments || []).filter(function (x) { return x && x.idemKey === o.idemKey; })[0];
      if (dup) {
        if (Math.abs(r2(dup.tendered != null ? dup.tendered : dup.amount) - handed) > 0.004 ||
            String(dup.method || 'كاش') !== String(o.method || 'كاش'))
          return { ok: false, msg: 'مفتاح محاولة التحصيل مستخدم لمبلغ/وسيلة مختلفة — ما اتسجلش حاجة، راجع الرقم' };
        var dc = calc(inv);
        return { ok: true, duplicate: true, invoice: inv, payment: dup,
          applied: r2(dup.amount), change: r2(dup.change || 0),
          paid: dc.paid, remaining: dc.due, cash: { ok: true, duplicate: true } };
      }
    }
    var c = calc(inv);
    if (c.due <= 0) return { ok: false, msg: 'الفاتورة مدفوعة بالكامل' };
    var cashOutside = !!o.cashOutside, outsideReason = String(o.outsideReason || '').trim();
    if (cashOutside && String(o.method || 'كاش') !== 'كاش')
      return { ok: false, msg: '«خارج الدرج» للكاش بس — باقي الوسائل لحسابها في الخزنة' };
    if (cashOutside && !outsideReason)
      return { ok: false, msg: 'كاش خارج الدرج محتاج سبب مكتوب — أو سيب الافتراضي يدخل الدرج' };
    var applied = Math.min(handed, c.due);
    var change = r2(handed - applied);
    var entry = { id: uid('PAY'), at: nowIso(), amount: applied, tendered: handed, change: change,
      method: o.method || 'كاش', by: me().name || '', idemKey: o.idemKey || '',
      cashOutside: cashOutside || undefined,
      outsideReason: cashOutside ? outsideReason : undefined };
    inv.payments = inv.payments || [];
    inv.payments.push(entry);
    inv.paid = r2(c.paid + applied);
    inv.tendered = r2(c.tendered + handed);
    inv.change = r2(c.change + change);
    inv.remaining = r2(c.due - applied);
    var moved = { ok: false, msg: cashOutside ? 'خارج الدرج باختيار صريح: ' + outsideReason : 'مش مطلوب' }, cashMove = null;
    if (o.toCashbox && !cashOutside) {
      var tag = 'inv-' + inv.id + '-' + entry.id;
      var acct = o.account || accountForMethod(entry.method);
      try {
        if (window.QCashbox && window.QCashbox.addMove) {
          moved = window.QCashbox.addMove('تحصيل آجل', applied,
            'تحصيل فاتورة ' + inv.no + (inv.customer.name ? ' · ' + inv.customer.name : ''),
            { tag: tag, account: acct });
          if (moved && moved.ok && !moved.duplicate) { entry.cashTag = tag; entry.cashAccount = acct;
            cashMove = { type: 'تحصيل آجل', amount: applied, tag: tag, account: acct, why: 'فشل حفظ تحصيل فاتورة ' + inv.no }; }
          else if (moved && moved.duplicate) moved = { ok: false, msg: 'حركة الخزنة اتسجلت قبل كده بنفس الوسم — راجع الخزنة' };
        } else { moved = { ok: false, msg: 'الخزنة مش محمّلة' }; }
      } catch (e) { moved = { ok: false, msg: String(e.message || e) }; }
    }
    if (!save(d)) return saveFailMsg('مقدرتش أحفظ الدفع على الجهاز', cashMove);
    audit('تحصيل ' + moneyTxt(applied) + ' على فاتورة ' + inv.no +
      (cashOutside ? ' · كاش خارج الدرج: ' + outsideReason : '') +
      (change > 0 ? ' · باقي للعميل ' + moneyTxt(change) : ''), {});
    return { ok: true, invoice: inv, cash: moved, payment: entry,
      applied: applied, change: change, paid: inv.paid, remaining: inv.remaining };
  }

  function byId(id, d) {
    d = d || db();
    var q = String(id || '');
    var hit = d.items.filter(function (x) { return x.id === q; })[0] || null;
    if (hit) return hit;
    var rows = all();
    hit = rows.filter(function (x) { return x.id === q || (x.ref && x.ref === q); })[0] || null;
    if (hit) return hit;
    /* fallback قديم بالرقم بس لو مفيش معرف مطابق — الرقم ممكن يتكرر بين جهازين */
    return d.items.filter(function (x) { return x.no === q; })[0] ||
      rows.filter(function (x) { return x.no === q; })[0] || null;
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
      /* وسم demo على بند كاشير يمر زي ما هو عشان بوابة التصدير تشوفه */
      return { name: String(l.label || l.sku || 'بند'), itemId: l.itemId || l.sku || undefined, sku: l.sku || l.itemId || undefined, lineId: l.lineId || undefined, unitNet: l.unitNet != null ? num(l.unitNet) : undefined, qty: num(l.qty), price: num(l.price), disc: num(l.disc), cost: num(l.cost), demo: l.demo === true ? true : undefined };
    });
    if (!lines.length) return null;
    var pays = (r.payments || []).map(function (p) {
      return { id: p.id || undefined, at: p.at || r.at, amount: num(p.amount),
        tendered: p.tendered != null ? num(p.tendered) : undefined,
        change: p.change != null ? num(p.change) : undefined,
        method: String(p.method || 'كاش'), by: String(r.by || '') };
    });
    /* retail بيحفظ paid/tendered/change/remaining على فاتورته (tendered ممكن null لو
       ما اتبعتش مستلم نقدي): المحفوظ هو المرجع، ومجموع payments اشتقاق احتياطي بس
       للفواتير القديمة اللي مافيهاش paid — عشان ما نشتقش صفر مكان قيمة محفوظة
       لو payments وصلت ناقصة من مزامنة/نسخة قديمة. */
    var paid = r.paid != null ? r2(Math.max(0, num(r.paid)))
      : r2(pays.reduce(function (a, p) { return a + p.amount; }, 0));
    /* ضريبة فاتورة الكاشير: بنحوّلها لنسبة على الصافي عشان الحساب الموحد يطلع نفس مبلغ الضريبة */
    var gross = num(r.gross) || lines.reduce(function (a, l) { return a + r2((num(l.price) - num(l.disc)) * num(l.qty)); }, 0);
    var vatAmt = num(r.vat);
    var taxPct = (gross > 0 && vatAmt > 0) ? Math.round((vatAmt / gross) * 10000) / 100 : 0;
    var remaining = r.remaining != null ? Math.max(0, num(r.remaining))
      : Math.max(0, r2((num(r.total) || r2(gross + vatAmt)) - paid));
    var atStr = String(r.at || nowIso());
    return {
      id: 'RT-' + String(r.id || r.no), n: 0, no: String(r.no || r.id || ''),
      /* date = يوم العمل المحلي من at (مش قصّ UTC)، وat الأصلية محفوظة زي ما هي */
      at: atStr, date: localDayOf(atStr), due: '',
      customer: { name: String(r.client || '').trim(), phone: '', address: '' },
      lines: lines, discount: 0, taxPct: taxPct, paid: paid,
      /* لو الكاشير حفظ المستلم/الباقي/المتبقي على فاتورته بيمرّوا زي ما هما لإعادة الطباعة؛
         ولو ما حفظهمش بنشتق المتبقي من الإجمالي والمدفوع المطبّق، والباقي صفر — من غير اختراع. */
      tendered: r.tendered != null ? num(r.tendered) : (r.change != null ? r2(paid + num(r.change)) : paid),
      change: r.change != null ? Math.max(0, num(r.change)) : 0,
      remaining: remaining,
      /* closed مشتقة من المتبقي لا من ختم الكاشير: فواتير قديمة اتختمت
         closed:true وهي آجلة (64 مدفوع 20 متبقي 44) — المتبقي هو الحقيقة.
         status بتفضل «سارية» (فلتر القائمة) ووسم الحالة بيتحسب من المستحق. */
      closed: remaining <= 0.004,
      /* method مشتقة من الدفعات والمتبقي، مش «كاش» افتراضية: آجل كامل
         بلا دفعات = آجل، وجزئي = مدفوعة جزئيًا (التفاصيل في payments) */
      method: remaining > 0.004
        ? (paid > 0.004 ? 'مدفوعة جزئيًا' : 'آجل')
        : ((pays[0] && pays[0].method) || 'مدفوعة'),
      note: '', status: 'سارية',
      cancel: null, payments: pays, orderId: '', source: 'كاشير', by: String(r.by || ''), shopSnap: null,
      /* وسم demo على فاتورة الكاشير نفسها يمر لبوابة التصدير/المشاركة */
      demo: r.demo === true ? true : undefined,
      /* اتولدت آجلة؟ العلم المحفوظ، والقديمة بلا علم: متبقي بلا مدفوع،
         أو أول دفعة بعد البيع بفارق واضح (اتحصّلت بعدين مش كاش من الأول) */
      creditSale: r.onCredit === true || (remaining > 0.004 && paid <= 0.004) ||
        (r.onCredit == null && pays.length > 0 && isFinite(Date.parse(atStr)) &&
         isFinite(Date.parse(pays[0].at || '')) && (Date.parse(pays[0].at) - Date.parse(atStr)) > 60000),
      retailStatus: String(r.status || ''),
      src: 'retail', ref: String(r.id || '')
    };
  }
  /* الدمج/المزامنة بالمعرف id لا برقم الفاتورة: فاتورتان من جهازين بنفس الرقم
     ومعرفين مختلفين يفضلوا الاتنين في القائمة والإحصاءات، ونفس المعرف ما يتكررش.
     فاتورة محفوظة عندنا بمرجع كاشير (ref) بتمنع نسخة الكاشير من نفس المعرف بس. */
  function all() {
    var seen = {}, out = [];
    db().items.forEach(function (x) {
      if (!x) return;
      var k = x.id ? String(x.id) : '';
      if (k && seen[k]) return;
      if (k) seen[k] = 1;
      if (x.ref) seen['RT-' + String(x.ref)] = 1;
      out.push(x);
    });
    retailList().forEach(function (r) {
      var m = fromRetail(r);
      if (!m) return;
      if (seen[String(m.id)]) return;
      seen[String(m.id)] = 1;
      out.push(m);
    });
    return out;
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
      var day = invoiceDay(x);
      if (from && day < from) return false;
      if (to && day > to) return false;
      if (q) {
        var hay = [x.no, x.customer && x.customer.name, x.customer && x.customer.phone, x.note, x.orderId]
          .concat((x.lines || []).map(function (l) { return l.name; })).join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    }).sort(function (a, b) {
      var x = invoiceDay(a) + ' ' + String(a.at || ''), y = invoiceDay(b) + ' ' + String(b.at || '');
      return y.localeCompare(x);
    });
  }
  /* refDay اختياري (YYYY-MM-DD): يوم المرجع لـ«النهاردة/الشهر» بدل يوم
     الجهاز — للاختبارات الحتمية عند حدود منتصف الليل/الشهر، والشاشة
     بتنادي من غيره فبتاخد النهاردة المحلي. */
  function stats(rows, refDay) {
    rows = rows || list({});
    var live = rows.filter(function (x) { return x.status !== 'ملغية'; });
    var t = { count: rows.length, live: live.length, cancelled: rows.length - live.length,
      total: 0, paid: 0, due: 0, tax: 0, today: 0, todayCount: 0, month: 0 };
    var td = isoDate(refDay) || today(), mk = td.slice(0, 7);
    live.forEach(function (x) {
      var c = calc(x), day = invoiceDay(x);
      t.total += c.total; t.paid += c.paid; t.due += c.due; t.tax += c.tax;
      if (day.slice(0, 7) === mk) t.month += c.total;
      if (day === td) { t.today += c.total; t.todayCount++; }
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

  /* ملخص دفع واحد لكل الأسطح (ورقة/إيصال/واتساب/قائمة/معاينة): الحالة من
     المدفوع والمتبقي الفعليين، وكل دفعة بوسيلتها ومبلغها وتاريخها.
     قبل كده method كانت أول دفعة أو «كاش» افتراضية، ففاتورة آجلة كاملة
     بلا دفعات وفاتورة 64 مدفوع 20 كاش متبقي 44 الاتنين يبانوا «كاش». */
  function paySummary(inv) {
    inv = inv || {};
    var c = calc(inv);
    var pays = (inv.payments || []).filter(function (p) { return p && Math.abs(num(p.amount)) > 0.004; })
      .map(function (p) {
        var m = String(p.method || '').trim();
        return { method: (!m || m === 'آجل') ? 'دفعة بلا وسيلة مسجلة' : m,
          amount: r2(num(p.amount)), at: p.at || inv.at || inv.date || '',
          day: localDayOf(p.at || inv.at || inv.date) || '' };
      });
    if (!pays.length && c.paid > 0.004) {
      /* مدفوع محفوظ بلا سجل دفعات (قديم/مستورد): الوسيلة المحفوظة ادعاء
         بلا قيد — فاتورة قديمة method=«كاش» بلا سجل كانت بتتطبع كاش.
         بنقول الحقيقة: دفعة بلا سجل وسيلة، والمحفوظ مذكور كمحفوظ بس. */
      var m0 = String(inv.method || '').trim();
      pays = [{ method: 'دفعة بلا سجل وسيلة' + (m0 && m0 !== 'آجل' ? ' (المحفوظ: ' + m0 + ')' : ''),
        amount: c.paid, at: inv.at || inv.date || '', day: invoiceDay(inv) }];
    }
    var status = c.due > 0.004
      ? (c.paid > 0.004 ? 'مدفوعة جزئيًا — متبقي آجل' : 'آجل كامل — لسه ما اتدفعش')
      : (c.paid > 0.004 ? 'مدفوعة بالكامل' : 'لا متبقي عليها');
    var wasCredit = inv.creditSale === true ||
      (pays.length > 0 && inv.at && isFinite(Date.parse(inv.at)) &&
       isFinite(Date.parse(pays[0].at || '')) && (Date.parse(pays[0].at) - Date.parse(inv.at)) > 60000 &&
       !(inv.payments || []).length === false && c.due <= 0.004 && num(inv.paid) > 0.004 &&
       String((inv.payments || [])[0] && (inv.payments || [])[0].kind || '') === 'تحصيل');
    var paysText = pays.length
      ? (wasCredit && c.due <= 0.004 ? 'آجل — اتحصّلت ' : '') +
        pays.map(function (p) { return p.method + ' ' + moneyTxt(p.amount) + (p.day ? ' (' + arDate(p.day) + ')' : ''); }).join(' · ')
      : 'آجل — لسه ما اتدفعش';
    return { total: c.total, paid: c.paid, due: c.due, remaining: c.due, change: c.change,
      payments: pays, status: status, paymentsText: paysText,
      label: 'حالة الدفع: ' + status + ' · المدفوع ' + moneyTxt(c.paid) +
        ' · المتبقي ' + moneyTxt(c.due) + ' · طريقة الدفع: ' + paysText };
  }

  /* ===== ورقة الفاتورة (نفس الشكل في الشاشة والطباعة) ===== */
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
      (c.change > 0 ? '<div class="r"><span>المستلم</span><span>' + esc(money(c.tendered)) + '</span></div>' +
        '<div class="r"><span>الباقي للعميل</span><span>' + esc(money(c.change)) + '</span></div>' : '') +
      '<div class="r d"><span>المتبقي</span><span>' + esc(money(c.remaining)) + '</span></div>';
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
          '<div class="qinv-dates">تاريخ الإصدار: ' + esc(arDate(invoiceDay(inv))) +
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
          '<div class="ln">حالة الدفع: ' + esc(paySummary(inv).status) + '</div>' +
          '<div class="ln">طريقة الدفع: ' + esc(paySummary(inv).paymentsText) + '</div>' +
          (paySummary(inv).due > 0.004 ? '<div class="ln">المتبقي آجل: ' + esc(moneyTxt(paySummary(inv).due)) + '</div>' : '') +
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
    /* بوابة قبل مضيف الطباعة نفسه: صفر حقن ورقة وصفر window.print على وهمي/تالف */
    var eg = exportGate(opts && opts.pdf ? 'حفظ الفاتورة PDF' : 'طباعة الفاتورة', inv);
    if (eg) { toast(eg.msg); return eg; }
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
    /* نص المشاركة نفسه ما يتولّدش على وهمي/تالف — مش بس زرار الإرسال */
    if (!inv || exportGate('إرسال الفاتورة واتساب', inv)) return '';
    var c = calc(inv), s = shop(), snap = inv.shopSnap || {};
    var name = snap.name || s.name, phone = snap.phone || s.phone;
    var st = settings();
    var L = [];
    L.push('*فاتورة ' + inv.no + '*');
    L.push('*' + name + '*');
    if (phone) L.push('تليفون: ' + phone);
    L.push('التاريخ: ' + arDate(invoiceDay(inv)));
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
    if (c.change > 0) L.push('المستلم: ' + moneyTxt(c.tendered) + ' · الباقي للعميل: ' + moneyTxt(c.change));
    L.push('*المتبقي: ' + moneyTxt(c.remaining) + '*');
    L.push(paySummary(inv).label);
    if (inv.due) L.push('الاستحقاق: ' + arDate(inv.due));
    if (inv.note) L.push('');
    if (inv.note) L.push(inv.note);
    L.push('');
    L.push(st.thanks);
    return L.join('\n');
  }
  function whatsappLink(inv, phone) {
    if (!inv || exportGate('إرسال الفاتورة واتساب', inv)) return '';
    var p = phoneIntl(phone || (inv && inv.customer && inv.customer.phone) || '');
    var txt = encodeURIComponent(whatsappText(inv));
    return p ? 'https://wa.me/' + p + '?text=' + txt : 'https://wa.me/?text=' + txt;
  }
  function sendWhatsapp(id, phone) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false }; }
    /* بوابة داخل المعالج: صفر فتح واتساب على وهمي/تالف حتى بنقر قسري */
    var eg = exportGate('إرسال الفاتورة واتساب', inv);
    if (eg) { toast(eg.msg); return eg; }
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
    if (c.paid > 0) return '<span class="tag warn">مدفوعة جزئيًا — متبقي آجل</span>';
    return '<span class="tag warn">آجل كامل</span>';
  }

  function tableHtml(rows) {
    if (!rows.length) {
      return '<tr><td colspan="7" style="padding:18px;color:var(--text-2)">مفيش فواتير مطابقة. اضغط «فاتورة جديدة» وتكون أول فاتورة برقم ' +
        esc(peekNo()) + '.</td></tr>';
    }
    /* بوابة عامة مرة واحدة للجدول كله، ووسم demo على فاتورة بعينها يتحسب لوحده */
    var baseGate = exportGate('طباعة الفاتورة');
    return rows.map(function (x) {
      var c = calc(x);
      var rowGate = baseGate || ((x.demo === true ||
        (Array.isArray(x.lines) && x.lines.some(function (l) { return l && l.demo === true; })))
        ? exportGate('طباعة الفاتورة', x) : null);
      return '<tr' + (x.status === 'ملغية' ? ' style="opacity:.6"' : '') + '>' +
        '<td><b style="letter-spacing:.03em">' + esc(x.no) + '</b>' +
          (x.orderId ? '<div style="font-size:11px;color:var(--text-2)">من الطلب ' + esc(x.orderId) + '</div>' : '') + '</td>' +
        '<td>' + esc(arDate(invoiceDay(x))) + (x.due ? '<div style="font-size:11px;color:var(--text-2)">استحقاق: ' + esc(arDate(x.due)) + '</div>' : '') + '</td>' +
        '<td>' + esc((x.customer && x.customer.name) || 'عميل نقدي') +
          (x.customer && x.customer.phone ? '<div style="font-size:11px;color:var(--text-2)">' + esc(x.customer.phone) + '</div>' : '') + '</td>' +
        '<td class="num" style="font-weight:700">' + esc(moneyTxt(c.total)) + '</td>' +
        '<td class="num">' + esc(moneyTxt(c.paid)) +
          '<div style="font-size:11.5px;color:' + (c.due > 0 ? 'var(--gold)' : 'var(--text-2)') + ';font-weight:700">متبقي ' + esc(moneyTxt(c.due)) + '</div>' +
          '<div style="font-size:11px;color:var(--text-2)">' + esc(paySummary(x).paymentsText) + '</div></td>' +
        '<td>' + statusTag(x) + '</td>' +
        '<td class="qinv-act" style="white-space:nowrap">' +
          '<button class="btn sm primary" data-qinv="view" data-id="' + esc(x.id) + '">عرض</button> ' +
          (x.src === 'retail' && x.status !== 'ملغية'
            ? '<button class="btn sm" data-qinv="return" data-id="' + esc(x.id) + '">مرتجع</button> ' : '') +
          '<button class="btn sm ghost" data-qinv="print" data-id="' + esc(x.id) + '"' + gateAttrOf(rowGate) + '>طباعة</button>' +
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
      '<button class="btn primary" data-qinv="print" data-id="' + esc(inv.id) + '"' + gateAttr('طباعة الفاتورة', inv) + '>طباعة</button>' +
      '<button class="btn" data-qinv="pdf" data-id="' + esc(inv.id) + '"' + gateAttr('حفظ الفاتورة PDF', inv) + '>حفظ PDF</button>' +
      '<button class="btn" data-qinv="wa" data-id="' + esc(inv.id) + '"' + gateAttr('إرسال الفاتورة واتساب', inv) + '>إرسال واتساب</button>' +
      (inv.status !== 'ملغية' && inv.src === 'retail'
        ? '<button class="btn" data-qinv="return" data-id="' + esc(inv.id) + '">مرتجع</button>' : '') +
      (inv.status !== 'ملغية' && inv.src !== 'retail'
        ? '<button class="btn ghost" data-qinv="return-manual" data-id="' + esc(inv.id) + '">مرتجع</button>' : '') +
      (inv.status !== 'ملغية' ? '<button class="btn ghost" data-qinv="edit" data-id="' + esc(inv.id) + '">تعديل</button>' : '') +
      (inv.status !== 'ملغية' && c.due > 0 ? '<button class="btn ghost" data-qinv="pay" data-id="' + esc(inv.id) + '">تحصيل</button>' : '') +
      (inv.status !== 'ملغية' ? '<button class="btn ghost" data-qinv="cancel" data-id="' + esc(inv.id) + '">إلغاء</button>' : '') +
      '<button class="btn ghost" data-qinv="back">رجوع للسجل</button></div>';
    return '<div class="page-head"><div><h1>فاتورة ' + esc(inv.no) + '</h1>' +
      '<div class="desc">' + esc((inv.customer && inv.customer.name) || 'عميل نقدي') + ' · ' + esc(arDate(invoiceDay(inv))) +
      ' · ' + esc(moneyTxt(c.total)) + ' · ' + esc(paySummary(inv).status) +
      ' · مدفوع ' + esc(moneyTxt(c.paid)) + ' · متبقي ' + esc(moneyTxt(c.due)) + '</div></div></div>' + bar +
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
      'المدفوع: <b>' + esc(moneyTxt(c.paid)) + '</b> · المتبقي: <b>' + esc(moneyTxt(c.remaining)) + '</b>' +
      (c.change > 0 ? ' · الباقي للعميل: <b>' + esc(moneyTxt(c.change)) + '</b>' : '');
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
      '<label><div class="fl">المستلم من العميل (ج)</div><input class="input num" id="qiePaid" inputmode="decimal" value="' + esc(src.tendered != null ? src.tendered : (src.paid ? src.paid : '')) + '"></label>' +
      '<label><div class="fl">ملاحظة</div><input class="input" id="qieNote" value="' + esc(src.note || '') + '"></label></div>' +
      '<label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:12.5px">' +
      '<input type="checkbox" id="qieCash" checked> سجّل أي مستلم/زيادة مدفوع في الخزنة مرة واحدة بحساب وسيلة الدفع</label>' +
      '<div class="qm-note" style="margin-top:6px">شيل العلامة بس لو دي فاتورة تاريخية/مستوردة وفلوسها مسجلة في الخزنة قبل كده، عشان ما تتحسبش مرتين.</div>' +
      '<div id="qieTot" class="qm-note" style="margin-top:10px"></div>';
    var attemptKey = 'invedit-ui-' + uid('A');
    var d = dialog({
      title: inv ? 'تعديل فاتورة ' + inv.no : 'فاتورة جديدة',
      sub: inv ? 'التعديل بيسجل باسم المستخدم الحالي' : 'الترقيم بيتحدد تلقائي وقت الحفظ: ' + peekNo(),
      body: body,
      okText: inv ? 'حفظ التعديل' : 'احفظ الفاتورة',
      onMount: function (scope) {
        var upd = function () { recalcBox(scope); };
        scope.addEventListener('input', function (e) {
          attemptKey = 'invedit-ui-' + uid('A');
          if (e.target && e.target.classList.contains('input')) upd();
        });
        scope.addEventListener('change', function () { attemptKey = 'invedit-ui-' + uid('A'); });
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
          toCashbox: !!((scope.querySelector('#qieCash') || {}).checked),
          idemKey: attemptKey,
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
        toast(r.duplicate ? 'دي نفس محاولة الحفظ — ما اتعملتش فاتورة/حركة تانية' : inv ? 'اتحفظ التعديل على فاتورة ' + r.invoice.no : 'اتسجلت فاتورة ' + r.invoice.no);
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
    /* مفتاح محاولة ثابت طول ما المدخلات ثابتة: إعادة النقر/المحاولة بعد
       نجاح أو فشل خزنة معلّق ما تعملش تحصيلًا ثانيًا. تغيير المبلغ/الوسيلة
       = محاولة جديدة مشروعة. */
    var attemptKey = 'invpay-ui-' + uid('A');
    var creditBal = 0, creditVariantGap = 0;
    /* اسم عميل فاتورة الكاشير المدمجة في customer.name (fromRetail بيحوّل
       client ليها) — قراءة inv.client هنا كانت فاضية دايمًا فخيار
       «رصيد عميل» عمره ما ظهر في حوار التحصيل رغم وجود رصيد مرتجع */
    var invClient = String(inv.client || (inv.customer && inv.customer.name) || '').trim();
    try {
      if (inv.src === 'retail' && invClient && window.QRetail && window.QRetail.clientCredit)
        creditBal = num(window.QRetail.clientCredit(invClient));
      /* رصيد مرتجع مسجل بصيغة اسم مختلفة (همزة/تاء مربوطة) باين في ملف
         العميل بالتطبيع، لكن صرفه على الفاتورة دي بيعدي بمطابقة حرفية
         في محرك الكاشير فهيرفض — الرقم ما يتخفيش ولا يتعرض كأنه قابل
         للصرف هنا: الناقص وخطوته مكتوبين في الحوار تحت */
      if (inv.src === 'retail' && invClient && window.QCRM && window.QCRM.returnCredit)
        creditVariantGap = Math.max(0, r2(num(window.QCRM.returnCredit(invClient)) - creditBal));
    } catch (e) { creditBal = 0; creditVariantGap = 0; }
    dialog({
      title: 'تحصيل على فاتورة ' + inv.no,
      sub: 'المتبقي ' + moneyTxt(c.due),
      body: '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px">' +
        '<label><div class="fl">المبلغ (ج)</div><input class="input num" id="qipAmt" inputmode="decimal" value="' + esc(c.due) + '"></label>' +
        '<label><div class="fl">طريقة الدفع</div><select class="input" id="qipMethod">' +
        ['كاش', 'فودافون كاش', 'تحويل بنكي', 'محفظة'].concat(creditBal > 0.004 ? ['رصيد عميل'] : [])
          .map(function (m) { return '<option value="' + m + '">' + m + (m === 'رصيد عميل' ? ' (متاح ' + moneyTxt(creditBal) + ')' : '') + '</option>'; }).join('') +
        '</select></label></div>' +
        '<label style="display:flex;gap:8px;align-items:center;margin-top:10px;min-height:44px">' +
        '<input type="checkbox" id="qipDrawer" checked> <span>الكاش دخل الدرج (الافتراضي)</span></label>' +
        '<label><div class="fl">سبب خارج الدرج (لو شلت العلامة)</div>' +
        '<input class="input" id="qipOutsideWhy" placeholder="مثال: اتسلّم مع المالك بره المحل"></label>' +
        '<div class="qm-note" style="margin-top:8px">التحصيل بيختم الفاتورة ويدخل الخزنة مرة واحدة بحساب وسيلته ' +
        '(كاش للدرج، فودافون/محفظة للمحفظة، تحويل للبنك)، وينقص المتأخرات بنفس المبلغ. ' +
        (creditBal > 0.004 ? 'رصيد العميل (' + moneyTxt(creditBal) + ' متاح من مرتجع سابق) بيخصم من دفتر رصيده ويسدّد الفاتورة من غير حركة خزنة ولا تحصيل جديد. ' : '') +
        (creditVariantGap > 0.004 ? 'تنبيه: فيه رصيد مرتجع ' + moneyTxt(creditVariantGap) +
          ' مسجل بصيغة اسم مختلفة عن اسم الفاتورة دي، باين في ملف العميل لكن صرفه على الفاتورة دي مش متاح لحد ما الاسم يتوحد — اصرفه على مستحق دفتر (افتتاحي/طلبات) من ملف العميل لو موجود، أو وحّد اسم العميل في البيع الجاي. ' : '') +
        'لو المستلم أكبر من المتبقي، الزيادة باقي يرجع للعميل وما بيدخلش الخزنة.</div>',
      okText: 'سجّل التحصيل',
      onMount: function (scope) {
        ['qipAmt', 'qipMethod', 'qipDrawer', 'qipOutsideWhy'].forEach(function (fid) {
          var el = scope.querySelector('#' + fid);
          if (el) el.addEventListener('input', function () { attemptKey = 'invpay-ui-' + uid('A'); });
          if (el) el.addEventListener('change', function () { attemptKey = 'invpay-ui-' + uid('A'); });
        });
      },
      onOk: function (scope, api) {
        var amt = val(scope, 'qipAmt'), method = val(scope, 'qipMethod');
        var drawerEl = scope.querySelector('#qipDrawer');
        var cashOutside = method === 'كاش' && drawerEl && !drawerEl.checked;
        var outsideReason = val(scope, 'qipOutsideWhy');
        if (cashOutside && !String(outsideReason || '').trim()) {
          api.msg('شلت علامة «الكاش دخل الدرج» — اكتب سبب خارج الدرج، أو رجّع العلامة والكاش يدخل الدرج افتراضيًا');
          return false;
        }
        var r;
        if (inv.src === 'retail') {
          if (!window.QRetail || !window.QRetail.collect) {
            api.msg('مسار تحصيل الكاشير مش محمّل — التحصيل ما اتسجلش، حدّث الصفحة وحاول تاني'); return false;
          }
          r = window.QRetail.collect({ invoiceNo: inv.no, amount: num(amt),
            method: method === 'فودافون كاش' ? 'محفظة' : method === 'تحويل بنكي' ? 'تحويل' : method,
            cashOutside: cashOutside, outsideReason: outsideReason,
            idemKey: attemptKey });
          if (!r.ok) { api.msg(r.msg); return false; }
          if (r.warning) toast(r.warning, 7000, 'warn');
          else toast((r.duplicate ? 'دي نفس محاولة التحصيل — ما اتسجلش مبلغ تاني. ' : 'اتسجل تحصيل ' + moneyTxt(r.applied)) +
            (r.change > 0 ? ' · الباقي للعميل ' + moneyTxt(r.change) : '') +
            (r.remaining > 0 ? ' · المتبقي ' + moneyTxt(r.remaining) : ' · الفاتورة اتقفلت'), 3600, r.duplicate ? 'warn' : 'ok');
          paint();
          return true;
        }
        r = payInvoice(inv.id, amt, { method: method, toCashbox: true,
          cashOutside: cashOutside, outsideReason: outsideReason, idemKey: attemptKey });
        if (!r.ok) { api.msg(r.msg); return false; }
        if (r.cash && r.cash.msg && r.cash.ok === false) toast('اتسجل التحصيل على الفاتورة، بس حركة الخزنة مامشيتش: ' + r.cash.msg, 7000, 'warn');
        else toast((r.duplicate ? 'دي نفس محاولة التحصيل — ما اتسجلش مبلغ تاني. ' : 'اتسجل تحصيل ' + moneyTxt(r.applied)) +
          (r.change > 0 ? ' · الباقي للعميل ' + moneyTxt(r.change) : '') +
          (r.remaining > 0 ? ' · المتبقي ' + moneyTxt(r.remaining) : ' · الفاتورة اتقفلت'), 3600, r.duplicate ? 'warn' : 'ok');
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
      body: '<label><div class="fl">سبب الإلغاء</div><input class="input" id="qicWhy" placeholder="خطأ في البنود / إلغاء العميل"></label>' +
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

  /* ===== مرتجع من تفاصيل الفاتورة =====
     فاتورة الكاشير (retail): مرتجع جزئي حقيقي من سطر الفاتورة الأصلية
     عبر QRetail.ret كما هو — إشعار دائن، مخزون حسب الحالة، تسوية
     (رصيد/رد نقدي باعتماد/بنفس وسيلة الدفع)، والفاتورة الأصلية ما
     بتتعدلش ولا بتتمسح يدويًا هنا. البنود بتتقرا من الأصل
     QRetail.invoice (lineId/unitNet) مش من بنود العرض المدمجة.
     الكمية سقفها مباع − مترجع سابق (QRetail.returnedQty) وبيتفحص
     تاني لحظة الإرسال من الأصل الطازج، والمحرك نفسه بيفرضه كمان.
     idemKey ثابت لنفس البيانات عبر إعادة النقر وقفل/فتح المودال
     (نفس عقد gtype): إعادة المحاولة duplicate بنفس الإشعار وبتكمل
     المعلّق بس؛ تغيير أي حقل = محاولة جديدة مشروعة بمفتاح جديد،
     والنجاح بيصفّر المفتاح. الاستبدال مش في المودال البسيط ده —
     مساره شاشة نوع النشاط (صنف بديل + معيب). حارس «الأكل ما يرجعش
     للرف» (foodNoShelf) جاي من تعريف النوع في gtype ومش متاح هنا،
     فالمودال بينبّه تختار «مفتوح» للأكل/المفتوح بدل «سليم».
     فاتورة يدوية: مفيش مرتجع جزئي مخزون/كاش مدعوم لها — الزر بيشرح
     بصدق إن الإلغاء الكامل مش مرتجع جزئي، من غير ادعاء مسار وهمي. */
  var retAttempt = { key: '', sig: '', busy: false, done: false };
  function retKeyFor(sig) {
    if (!retAttempt.key || retAttempt.sig !== sig) {
      retAttempt.key = uid('RET');
      retAttempt.sig = sig;
    }
    return retAttempt.key;
  }
  function returnableLines(original) {
    return (original && original.lines || []).map(function (l) {
      var back = 0;
      try { back = num(window.QRetail.returnedQty(original.no, l.lineId)); } catch (e) { back = 0; }
      return { line: l, sold: num(l.qty), returned: back,
        available: Math.max(0, r2(num(l.qty) - back)) };
    });
  }
  function openReturnManual(id) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false }; }
    dialog({
      title: 'مرتجع فاتورة ' + inv.no,
      sub: 'دي فاتورة يدوية — المرتجع الجزئي مش متاح لها لسه',
      body: '<div class="qm-note">المرتجع الجزئي (سطر يرجع للمخزون وفلوسه تتسوى بإشعار دائن) شغال حاليًا على فواتير الكاشير بس، ' +
        'لأنها مربوطة بأصناف ومخزون ودفعات مسجلة. الفاتورة اليدوية دي مش مربوطة بمخزون، فمفيش مسار مرتجع جزئي آمن لها مؤقتًا — ' +
        'ومش هنسجّل مرتجع شكلي يحرّك أرقام مش حقيقية.</div>' +
        '<div class="qm-note" style="margin-top:8px">زرار «إلغاء» اللي في الشاشة إلغاء كامل للفاتورة كلها وبيخرجها من الحسابات — ' +
        'ده <b>مش</b> مرتجع جزئي ومش بيرجّع صنف للمخزون ولا بيرد جزء من الفلوس. لو العميل رجّع جزء فعلًا، ' +
        'سجّل البيع والمرتجع من الكاشير، أو ألغي اليدوية كلها واعمل فاتورة جديدة بالباقي لو ده اللي حصل فعلًا.</div>',
      okText: 'فهمت', cancelText: 'رجوع',
      onOk: function () { return true; }
    });
    return { ok: true, manual: true };
  }
  function openReturn(id) {
    var inv = byId(id);
    if (!inv) { toast('الفاتورة مش موجودة'); return { ok: false, msg: 'الفاتورة مش موجودة' }; }
    if (inv.src !== 'retail') return openReturnManual(id);
    if (inv.status === 'ملغية') { toast('الفاتورة ملغية — مفيش مرتجع عليها'); return { ok: false }; }
    if (!window.QRetail || !window.QRetail.invoice || !window.QRetail.ret) {
      toast('محرك الكاشير/المرتجع مش محمّل — المرتجع ما اتسجلش');
      return { ok: false, msg: 'QRetail مش محمّل' };
    }
    /* الأصل من الكاشير نفسه: lineId/unitNet والسعر الأصلي، مش بنود العرض */
    var original = null;
    try { original = window.QRetail.invoice(inv.ref || inv.no) || window.QRetail.invoice(inv.no); } catch (e) { original = null; }
    if (!original) {
      toast('الفاتورة الأصلية مش موجودة في الكاشير (' + inv.no + ') — المرتجع ما اتسجلش');
      return { ok: false, msg: 'الفاتورة الأصلية مش موجودة في الكاشير' };
    }
    var rows = returnableLines(original);
    if (!rows.some(function (r) { return r.available > 0; })) {
      toast('كل بنود فاتورة ' + original.no + ' اترجعت بالفعل — مفيش كمية متاحة لمرتجع جديد');
      return { ok: false, msg: 'لا كمية متاحة للمرتجع' };
    }
    retAttempt.busy = false; retAttempt.done = false; /* المفتاح والتوقيع يعيشوا عبر القفل/الفتح */
    var opts = rows.map(function (r) {
      var l = r.line;
      return '<option value="' + esc(l.lineId || '') + '"' + (r.available > 0 ? '' : ' disabled') + '>' +
        esc(l.label || l.sku || 'بند') + ' · مباع ' + esc(dec(r.sold)) + ' · مترجع ' + esc(dec(r.returned)) +
        ' · متاح ' + esc(dec(r.available)) + ' · ' + esc(moneyTxt(l.unitNet != null ? l.unitNet : num(l.price) - num(l.disc))) + '</option>';
    }).join('');
    var payTxt = (original.payments || []).map(function (pp) { return pp.method + ' ' + moneyTxt(pp.amount); }).join(' · ') || 'آجل بلا دفع مسجل';
    var body = '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px;align-items:end">' +
      '<label style="grid-column:1/-1"><div class="fl">سطر الفاتورة الأصلية</div><select class="input" id="qirLine">' + opts + '</select></label>' +
      '<label><div class="fl">الكمية المرتجعة</div><input class="input num" id="qirQty" inputmode="decimal" value="1"></label>' +
      '<label><div class="fl">حالة الصنف</div><select class="input" id="qirCond"><option>سليم</option><option>مفتوح</option><option>معيب</option><option>تالف</option></select></label>' +
      '<label><div class="fl">التسوية</div><select class="input" id="qirSettle"><option>رصيد للعميل</option><option>رد نقدي</option><option>بنفس وسيلة الدفع</option></select></label>' +
      '<label><div class="fl">اعتماد (مطلوب للرد النقدي)</div><input class="input" id="qirApprover" placeholder="اسم المعتمد — غير اللي بيسجّل"></label>' +
      '<label><div class="fl">سيريال (لو الصنف له)</div><input class="input" id="qirSerial"></label>' +
      '<label><div class="fl">سبب المرتجع</div><input class="input" id="qirReason" placeholder="مثال: العميل غيّر رأيه"></label></div>' +
      '<div id="qirInfo" class="qm-note" style="margin-top:10px"></div>' +
      '<div class="qm-note" style="margin-top:8px">الدفع الأصلي: ' + esc(payTxt) + ' · المتبقي على الفاتورة: ' + esc(moneyTxt(original.remaining)) +
      '. المرتجع بيتسجل بإشعار دائن مربوط بالفاتورة دي، والفاتورة الأصلية ما بتتعدلش ولا بتتمسح. ' +
      'السليم بيرجع للمتاح، والمفتوح/المعيب/التالف بيروح حجر/هالك — الأكل أو المفتوح اختار له «مفتوح» عشان ما يرجعش للرف. ' +
      'الرد النقدي باعتماد شخص تاني وبحد اللي دخل كاش فعلًا. الاستبدال بصنف بديل من شاشة نوع النشاط.</div>';
    var d = dialog({
      title: 'مرتجع من فاتورة ' + original.no,
      sub: 'إشعار دائن من سطر الفاتورة الأصلية — الكمية بحد المباع ناقص المترجع قبل كده',
      body: body,
      okText: 'سجّل المرتجع',
      onMount: function (scope) {
        var info = function () {
          var sel = scope.querySelector('#qirLine');
          var row = rows.filter(function (r) { return String(r.line.lineId || '') === String(sel && sel.value || ''); })[0];
          var box = scope.querySelector('#qirInfo');
          if (!row || !box) return;
          box.textContent = 'المباع في السطر ' + dec(row.sold) + ' · مترجع قبل كده ' + dec(row.returned) +
            ' · أقصى كمية للمرتجع ده ' + dec(row.available) +
            (row.line.serial ? ' · السيريال اللي خرج: ' + row.line.serial : '');
          var q = scope.querySelector('#qirQty');
          if (q) q.setAttribute('max', String(row.available));
        };
        var sel = scope.querySelector('#qirLine');
        if (sel) sel.addEventListener('change', info);
        info();
      },
      onOk: function (scope, api) {
        if (retAttempt.busy || retAttempt.done) return false; /* نقر مزدوج/بعد نجاح */
        var lineId = val(scope, 'qirLine');
        var qty = num(val(scope, 'qirQty'));
        var settle = val(scope, 'qirSettle');
        var approver = String(val(scope, 'qirApprover') || '').trim();
        /* فحص طازج من الأصل لحظة الإرسال: مترجع سابق ممكن يكون اتغير والمودال مفتوح */
        var fresh = null;
        try { fresh = window.QRetail.invoice(original.id || original.no); } catch (e) { fresh = null; }
        var row = fresh ? returnableLines(fresh).filter(function (r) { return String(r.line.lineId || '') === String(lineId); })[0] : null;
        if (!row) { api.msg('سطر الفاتورة مش موجود في الأصل — اقفل وافتح المرتجع تاني'); return false; }
        if (!(qty > 0)) { api.msg('اكتب كمية مرتجعة أكبر من صفر'); return false; }
        if (qty > row.available + 1e-9) {
          api.msg('الكمية أكبر من المتاح: مباع ' + dec(row.sold) + ' · مترجع قبل كده ' + dec(row.returned) +
            ' · متاح للمرتجع ' + dec(row.available) + ' بس');
          return false;
        }
        if (settle === 'رد نقدي' && !approver) { api.msg('الرد النقدي محتاج اسم معتمد غير اللي بيسجّل المرتجع'); return false; }
        var payload = { invoiceNo: original.no, invoiceId: original.id, lineId: lineId, qty: qty,
          condition: val(scope, 'qirCond'), settle: settle, approver: approver,
          serial: String(val(scope, 'qirSerial') || '').trim(),
          reason: String(val(scope, 'qirReason') || '').trim() };
        payload.idemKey = retKeyFor(JSON.stringify(payload));
        retAttempt.busy = true;
        var r;
        try { r = window.QRetail.ret(payload); }
        catch (e) { r = { ok: false, msg: String((e && e.message) || e) }; }
        finally { retAttempt.busy = false; }
        if (!r || !r.ok) {
          /* فشل/استكمال معلّق: المودال يفضل مفتوح ونفس البيانات بنفس المفتاح تكمل بس */
          api.msg((r && r.msg) || 'المرتجع ما اتسجلش');
          if (r && r.creditNote) toast('إشعار ' + (r.creditNote.creditNote || r.creditNote) + ' اتسجل لكن لسه فيه خطوة معلّقة — أعد نفس المحاولة بنفس البيانات');
          paint();
          return false;
        }
        var cn = r.creditNote || r.cn || {};
        if (r.warning || (r.treasuryPending && r.treasuryPending.length)) {
          toast('إشعار ' + cn.creditNote + ' اتسجل على ' + cn.invoiceNo + ' — ⚠ ' + (r.warning || 'حركة الخزنة لسه معلّقة') +
            ' بعد ما تتحل اضغط «سجّل المرتجع» تاني بنفس البيانات، الإشعار مش هيتكرر.');
          api.msg('الإشعار ' + cn.creditNote + ' اتسجل وحركة الخزنة معلّقة — نفس البيانات تاني بتكملها بس من غير إشعار جديد');
          paint();
          return false;
        }
        retAttempt.done = true;
        retAttempt.key = ''; retAttempt.sig = ''; /* محاولة جديدة مقصودة بعد نجاح بمفتاح جديد */
        toast((r.duplicate ? 'الإشعار ده كان متسجل قبل كده: ' : 'اتسجل إشعار مرتجع ') + cn.creditNote +
          ' على ' + cn.invoiceNo + ' · ' + moneyTxt(cn.refundTotal) + ' (' + (cn.settle || settle) + ')' +
          (cn.stockNote ? ' · ' + cn.stockNote : '') +
          (cn.creditBalance != null ? ' · رصيد العميل بقى ' + moneyTxt(cn.creditBalance) : ''));
        paint();
        return true;
      }
    });
    return { ok: true, dialog: d, original: original };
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
      case 'return-manual': openReturnManual(id); break;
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
    calc: calc, paySummary: paySummary,
    create: createInvoice,
    update: updateInvoice,
    restorePaid: restorePaid, /* تعويض داخلي موثق بلا خزنة — انظر تعليق الدالة */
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
    exportGate: exportGate,
    settings: settings,
    setSettings: setSettings,
    shop: shop,
    nextNo: peekNo,
    parseDate: isoDate,
    dayOf: invoiceDay, /* يوم عمل الفاتورة المحلي: retail من at، يدوية من date المقصودة */
    localDay: localDayOf,
    ui: { new: function () { return openEditor(null); }, fromOrder: openFromOrder, settings: openSettings,
      pay: openPay, cancel: openCancel, editor: openEditor, returnInvoice: openReturn, returnManual: openReturnManual }
  };

  try { injectCss(); } catch (e) {}
})();
