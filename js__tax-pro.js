/* QARAR 2 — الوحدة الضريبية (tax-pro)
   ملخص ض.ق.م شهري · الخصم والإضافة · سجل الفواتير الضريبية · تصدير ملف.
   مصدر ضريبة الفواتير واحد بس: QInvoices.all()/stats() — نفس اللي شاشة «الفواتير» بتقرا منه،
   فمفيش قراءة من الكاشير ولا جمع تاني جنبه (مفيش حساب مزدوج).
   بتكتب: إعدادات المنشأة والنسبة والمدة + سطور الخصم والإضافة + تعليم الإقرار «اتقدّم» — كلها في kv taxpro.v1.
   مفيش بيانات وهمية ومفيش نسبة مفترضة: النسبة اللي بتتطبق هي اللي في الإعدادات، وبتتحفظ مع كل حركة. */
(function () {
  'use strict';

  var ROUTE = 'tax-pro';
  var KEY = 'taxpro.v1';
  var TABS = [
    { id: 'summary', t: 'ملخص ض.ق.م' },
    { id: 'adjust', t: 'الخصم والإضافة' },
    { id: 'log', t: 'سجل الفواتير الضريبية' },
    { id: 'csv', t: 'تصدير ملف' }
  ];
  var MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  var st = { tab: 'summary', month: null, logMonth: '', csvMonth: null };

  /* ================= أدوات ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { var v = Number(n) || 0; return Math.round((v + (v >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
  function dec2(n) { return r2(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  /* العملة: علامة عزل اتجاهي عشان السالب والفواصل تفضل مكانها في RTL */
  function money(n) {
    var v = r2(n);
    return '\u2066' + (v < 0 ? '-' : '') + dec2(Math.abs(v)) + '\u2069 ج';
  }
  function amt(n) { var v = r2(n); return '\u2066' + (v < 0 ? '-' : '') + dec2(Math.abs(v)) + '\u2069'; }
  function pct(n) { return '\u2066' + dec2(n) + '\u2069٪'; }
  function todayIso() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function monthNow() { return todayIso().slice(0, 7); }
  function monthLabel(m) {
    var p = String(m || '').split('-'), i = Number(p[1]) - 1;
    if (!MN[i]) return String(m || '');
    return MN[i] + ' ' + p[0];
  }
  function monthEnd(m) {
    var y = Number(String(m).slice(0, 4)), mo = Number(String(m).slice(5, 7));
    var d = new Date(y, mo, 0);
    return y + '-' + ('0' + mo).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function shiftMonth(m, n) {
    var y = Number(String(m).slice(0, 4)), mo = Number(String(m).slice(5, 7)) + n;
    while (mo < 1) { mo += 12; y--; }
    while (mo > 12) { mo -= 12; y++; }
    return y + '-' + ('0' + mo).slice(-2);
  }
  function monthsList(n) {
    var out = [], m = monthNow();
    for (var i = 0; i < (n || 14); i++) out.push(shiftMonth(m, -i));
    return out;
  }
  function quarterOf(m) { return Math.floor((Number(String(m).slice(5, 7)) - 1) / 3) + 1; }
  function arDate(iso) {
    if (!iso) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(iso); } catch (e) {}
    return String(iso).slice(0, 10);
  }
  function toast(msg) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(msg); else alert(msg); } catch (e) {} }
  function audit(txt, meta) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(txt, meta || {}); } catch (e) {} }
  function meName() { try { return (window.QSec && window.QSec.me && window.QSec.me().name) || ''; } catch (e) { return ''; } }
  function guard(perm, what) {
    try {
      if (window.QSec && window.QSec.guard) return window.QSec.guard(perm, what);
    } catch (e) {}
    return { ok: true };
  }
  function canSee() { try { return !window.QSec || !window.QSec.can || window.QSec.can('money'); } catch (e) { return true; } }
  function canExport() { try { return !window.QSec || !window.QSec.can || window.QSec.can('export'); } catch (e) { return true; } }
  /* بوابة تصدير الملف الضريبي (موجة 3): مستند مالي بيروح للمحاسب/الإقرار،
     فبيانات وهمية/تجريبية أو تالفة = قفل فعلي جوه downloadCsv نفسه، فيغطي
     csvnow وcsvdownload وأي نداء برمجي QTaxPro.download()، وصفر Blob/تنزيل.
     الإشارات: علم demo/corrupt على مستند QD (نفس ما QDataGate بيقراه) +
     أصناف موسومة demo بلا علم + QTestData.active() إن توفر + بذرة
     quickstart.demo احتياطيًا. مفيش قفل canJudge: دي فواتير فعلية مسجلة،
     مش توصية. ولا طباعة في الملف ده أصلًا (اتفحص: لا print/clipboard/share).
     حدّ موثق: مخزن الفواتير ما بيعرّضش علم corrupt، فإشارة التلف هي QD. */
  function exportBlockReason(what) {
    var d = {};
    try { d = (window.QD && window.QD.load) ? (window.QD.load() || {}) : {}; } catch (e) { d = {}; }
    var corrupt = !!(d && d.corrupt === true);
    var demo = !!(d && (d.demo === true ||
      (Array.isArray(d.items) && d.items.some(function (x) { return x && x.demo === true; }))));
    if (!demo) {
      try { demo = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
    }
    if (!demo) {
      try {
        var made = (window.QStore && window.QStore.kv) ? window.QStore.kv('quickstart.demo') : null;
        demo = !!(made && Array.isArray(made.items) && made.items.length);
      } catch (e) {}
    }
    var label = what || 'التصدير';
    if (corrupt) return label + ' مقفول: بيانات المحل تالفة ومش مقروءة سليم — صلّح البيانات أو استرجع نسخة احتياطية الأول، عشان ما يطلعش ملف ضريبي ناقص أو غلط للمحاسب.';
    if (demo) return label + ' مقفول: دي بيانات وهمية/تجريبية مش أرقام محلك الحقيقي — امسح التجريبي من الإعدادات ودخّل أرقامك الأول، عشان ما يطلعش ملف ضريبي بأرقام وهمية للمحاسب.';
    return '';
  }
  /* تأكيد: بالـ PIN لو المحل مفعّل PIN، وإلا تأكيد عادي */
  function confirmThen(reason, run) {
    try {
      if (window.QSec && window.QSec.hasPin && window.QSec.hasPin() && window.QSec.ask) {
        window.QSec.ask(reason).then(function (ok) { if (ok) run(); });
        return;
      }
    } catch (e) {}
    if (window.confirm(reason)) run();
  }

  /* ================= المخزن ================= */
  function db() {
    var d = null;
    try { d = window.QStore.kv(KEY); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    if (!d.settings || typeof d.settings !== 'object') d.settings = {};
    if (!d.settings.facility || typeof d.settings.facility !== 'object') d.settings.facility = {};
    if (!Array.isArray(d.adj)) d.adj = [];
    if (!Array.isArray(d.returns)) d.returns = [];
    if (!d.seq) d.seq = 0;
    return d;
  }
  function saveDb(d) {
    try { return !!window.QStore.setKv(KEY, d); } catch (e) { return false; }
  }
  function shopData() {
    var s = {};
    try { s = (window.QShop && window.QShop.get) ? (window.QShop.get() || {}) : {}; } catch (e) { s = {}; }
    return s;
  }
  /* الإعدادات: اللي المستخدم حفظه الأول، ولو لسه مفيش — بيانات المحل من الإعدادات العامة */
  function settings() {
    var d = db(), s = d.settings, sh = shopData(), f = s.facility || {};
    var rate = (s.rate == null || s.rate === '') ? 14 : num(s.rate);
    return {
      rate: rate,
      rateSet: s.rate != null && s.rate !== '',
      period: s.period === 'quarter' ? 'quarter' : 'month',
      periodSet: !!s.period,
      facility: {
        name: f.name != null && f.name !== '' ? String(f.name) : String(sh.name || ''),
        taxNo: f.taxNo != null && f.taxNo !== '' ? String(f.taxNo) : String(sh.taxNo || ''),
        address: f.address != null && f.address !== '' ? String(f.address) : String(sh.address || ''),
        activity: f.activity != null ? String(f.activity) : '',
        phone: f.phone != null && f.phone !== '' ? String(f.phone) : String(sh.phone || '')
      }
    };
  }
  function saveSettings(o) {
    var g = guard('settings', 'حفظ إعدادات الضريبة');
    if (!g.ok) return g;
    var d = db();
    d.settings = {
      rate: Math.max(0, Math.min(100, num(o.rate))),
      period: o.period === 'quarter' ? 'quarter' : 'month',
      facility: {
        name: String(o.name || '').trim(),
        taxNo: String(o.taxNo || '').trim(),
        address: String(o.address || '').trim(),
        activity: String(o.activity || '').trim(),
        phone: String(o.phone || '').trim()
      },
      savedAt: new Date().toISOString()
    };
    if (!saveDb(d)) return { ok: false, msg: 'مقدرتش أحفظ الإعدادات على الجهاز' };
    audit('إعدادات الضريبة: نسبة ' + dec2(d.settings.rate) + '٪ · ' + (d.settings.period === 'quarter' ? 'ربع سنوي' : 'شهري'), { module: 'tax-pro' });
    return { ok: true };
  }

  /* ================= مصدر الفواتير: QInvoices بس ================= */
  function allInvoices() {
    try { return (window.QInvoices && window.QInvoices.all) ? (window.QInvoices.all() || []) : []; } catch (e) { return []; }
  }
  function invDay(inv) {
    var d = String(inv && inv.date ? inv.date : (inv && inv.at ? inv.at : '')).slice(0, 10);
    return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
  }
  function invCalc(inv) {
    try {
      if (window.QInvoices && window.QInvoices.calc) return window.QInvoices.calc(inv) || {};
    } catch (e) {}
    return { tax: 0, taxable: 0, total: 0, taxPct: 0 };
  }
  function rowsBetween(from, to) {
    return allInvoices().filter(function (x) {
      var d = invDay(x);
      return d && d >= from && d <= to;
    }).sort(function (a, b) {
      var x = invDay(a) + ' ' + String(a.at || ''), y = invDay(b) + ' ' + String(b.at || '');
      return y.localeCompare(x);
    });
  }
  /* رقم الضريبة للفترة: من QInvoices.stats() على نفس الصفوف — مفيش جمع تاني جنبه */
  function statsOf(rows) {
    try {
      if (window.QInvoices && window.QInvoices.stats) return window.QInvoices.stats(rows) || {};
    } catch (e) {}
    return {};
  }

  /* ================= الفترة ================= */
  function periodOf(m) {
    var cfg = settings();
    if (cfg.period === 'quarter') {
      var y = String(m).slice(0, 4), q = quarterOf(m);
      var start = y + '-' + ('0' + ((q - 1) * 3 + 1)).slice(-2);
      var endM = y + '-' + ('0' + (q * 3)).slice(-2);
      return { key: y + '-Q' + q, label: 'الربع ' + q + ' · ' + y, from: start + '-01', to: monthEnd(endM), months: [start, shiftMonth(start, 1), shiftMonth(start, 2)] };
    }
    var mm = String(m).slice(0, 7);
    return { key: mm, label: monthLabel(mm), from: mm + '-01', to: monthEnd(mm), months: [mm] };
  }
  function adjOf(months) {
    var d = db();
    return d.adj.filter(function (x) { return months.indexOf(String(x.month).slice(0, 7)) >= 0; });
  }
  function adjTotals(rows) {
    var t = { deduct: 0, add: 0, count: (rows || []).length };
    (rows || []).forEach(function (x) {
      if (x.kind === 'add') t.add += num(x.amount); else t.deduct += num(x.amount);
    });
    t.deduct = r2(t.deduct); t.add = r2(t.add);
    return t;
  }
  function expensesOf(range) {
    var out = { count: 0, total: 0 };
    try {
      var typeId = window.QExpenses.currentTypeId();
      (window.QExpenses.rows(typeId) || []).forEach(function (x) {
        var due = String(x.due || '').slice(0, 10);
        if (!due || due < range.from || due > range.to) return;
        out.count++;
        out.total += num(x.amount);
      });
    } catch (e) {}
    out.total = r2(out.total);
    return out;
  }
  function returnOf(key) {
    var d = db();
    return d.returns.filter(function (x) { return x.key === key && x.status === 'اتقدّم'; })[0] || null;
  }
  /* الملخص: كل رقم من مصدره، والصافي = ضريبة الفواتير − الخصم + الإضافة */
  function summary(m) {
    var p = periodOf(m);
    var rows = rowsBetween(p.from, p.to);
    var s = statsOf(rows);
    var adjRows = adjOf(p.months);
    var at = adjTotals(adjRows);
    var tax = r2(num(s.tax));
    var live = Number(s.live || 0);
    var cancelled = Number(s.cancelled || 0);
    var out = {
      period: p, rows: rows, stats: s,
      count: Number(s.count || rows.length), live: live, cancelled: cancelled,
      tax: tax, base: r2(num(s.total) - tax), total: r2(num(s.total)),
      deduct: at.deduct, add: at.add, adjCount: at.count, adjRows: adjRows,
      net: r2(tax - at.deduct + at.add),
      expenses: expensesOf(p),
      ret: returnOf(p.key)
    };
    return out;
  }

  /* ================= الأفعال ================= */
  function addAdj(o) {
    o = o || {};
    var g = guard('money', 'تسجيل حركة خصم أو إضافة');
    if (!g.ok) return g;
    var month = String(o.month || '').slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(month)) return { ok: false, msg: 'اختار الشهر الأول' };
    var kind = o.kind === 'add' ? 'add' : 'deduct';
    var amount = r2(num(o.amount));
    if (!(amount > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var reason = String(o.reason || '').trim();
    if (!reason) return { ok: false, msg: 'اكتب سبب الخصم أو الإضافة' };
    var pd = { ok: true };
    try { if (window.QPeriod && window.QPeriod.guardDate) pd = window.QPeriod.guardDate(month + '-01', 'حركة ضريبية'); } catch (e) {}
    if (!pd.ok) return pd;
    var d = db();
    d.adj.push({
      id: 'TX-' + (++d.seq), month: month, kind: kind, amount: amount,
      reason: reason, ref: String(o.ref || '').trim(),
      at: new Date().toISOString(), by: meName()
    });
    if (!saveDb(d)) return { ok: false, msg: 'مقدرتش أحفظ الحركة على الجهاز' };
    audit((kind === 'add' ? 'إضافة' : 'خصم') + ' ضريبي ' + monthLabel(month) + ' · ' + money(amount) + ' · ' + reason, { module: 'tax-pro' });
    return { ok: true };
  }
  function delAdj(id) {
    var g = guard('money', 'مسح حركة ضريبية');
    if (!g.ok) return g;
    var d = db(), hit = d.adj.filter(function (x) { return x.id === id; })[0];
    if (!hit) return { ok: false, msg: 'الحركة مش موجودة' };
    var pd = { ok: true };
    try { if (window.QPeriod && window.QPeriod.guardDate) pd = window.QPeriod.guardDate(String(hit.month).slice(0, 7) + '-01', 'حركة ضريبية'); } catch (e) {}
    if (!pd.ok) return pd;
    d.adj = d.adj.filter(function (x) { return x.id !== id; });
    if (!saveDb(d)) return { ok: false, msg: 'مقدرتش أحفظ المسح' };
    audit('مسح ' + (hit.kind === 'add' ? 'إضافة' : 'خصم') + ' ضريبي ' + monthLabel(hit.month) + ' · ' + money(hit.amount), { module: 'tax-pro' });
    return { ok: true };
  }
  function markReturn(m, ref) {
    var g = guard('money', 'تعليم الإقرار');
    if (!g.ok) return g;
    var s = summary(m);
    if (!s.count && !s.adjCount) return { ok: false, msg: 'مفيش فواتير ولا حركات في الفترة دي — مفيش إقرار يتعلّم' };
    if (s.ret) return { ok: false, msg: 'الإقرار متعلّم خلاص' };
    var d = db();
    d.returns.push({
      key: s.period.key, month: s.period.months[0], label: s.period.label,
      status: 'اتقدّم', at: new Date().toISOString(), by: meName(),
      ref: String(ref || '').trim(),
      snap: { tax: s.tax, deduct: s.deduct, add: s.add, net: s.net, base: s.base, count: s.count, cancelled: s.cancelled, live: s.live }
    });
    if (!saveDb(d)) return { ok: false, msg: 'مقدرتش أحفظ الإقرار على الجهاز' };
    audit('تعليم إقرار ضريبي ' + s.period.label + ' · صافي ' + money(s.net), { module: 'tax-pro' });
    return { ok: true };
  }
  function unmarkReturn(key, reason) {
    var g = guard('money', 'إلغاء تعليم الإقرار');
    if (!g.ok) return g;
    var d = db(), hit = d.returns.filter(function (x) { return x.key === key && x.status === 'اتقدّم'; })[0];
    if (!hit) return { ok: false, msg: 'مفيش إقرار متعلّم بالفترة دي' };
    hit.status = 'ملغي';
    hit.cancelledAt = new Date().toISOString();
    hit.cancelReason = String(reason || '').trim();
    if (!saveDb(d)) return { ok: false, msg: 'مقدرتش أحفظ الإلغاء' };
    audit('إلغاء تعليم إقرار ' + hit.label + (reason ? ' — ' + reason : ''), { module: 'tax-pro' });
    return { ok: true };
  }

  /* ================= CSV ================= */
  function csvCell(v) { var s = String(v == null ? '' : v); if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; /* منع حقن صيغ CSV */ return '"' + s.replace(/"/g, '""') + '"'; }
  function csvOf(m) {
    var s = summary(m);
    var head = ['الفترة', 'نوع المستند', 'الرقم', 'التاريخ', 'البيان', 'قبل الضريبة', 'النسبة', 'الضريبة', 'الإجمالي'];
    var lines = [head.map(csvCell).join(',')];
    s.rows.forEach(function (inv) {
      var c = invCalc(inv);
      var dead = inv.status === 'ملغية';
      lines.push([
        s.period.label, dead ? 'فاتورة ملغية' : 'فاتورة',
        String(inv.no || inv.id || ''), invDay(inv),
        String((inv.customer && inv.customer.name) || inv.client || ''),
        r2(c.taxable).toFixed(2), r2(c.taxPct).toFixed(2), r2(c.tax).toFixed(2), r2(c.total).toFixed(2)
      ].map(csvCell).join(','));
    });
    s.adjRows.slice().sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); }).forEach(function (x) {
      lines.push([
        s.period.label, x.kind === 'add' ? 'إضافة ضريبية' : 'خصم ضريبي', String(x.id || ''),
        String(x.at || '').slice(0, 10), String(x.reason || '') + (x.ref ? ' · ' + x.ref : ''),
        '', '', r2(x.amount).toFixed(2), ''
      ].map(csvCell).join(','));
    });
    lines.push('');
    lines.push([csvCell('ضريبة الفواتير'), csvCell(''), csvCell(''), csvCell(''), csvCell('من شاشة الفواتير'), csvCell(r2(s.base).toFixed(2)), csvCell(''), csvCell(r2(s.tax).toFixed(2)), csvCell(r2(s.total).toFixed(2))].join(','));
    lines.push([csvCell('الخصم'), csvCell(''), csvCell(''), csvCell(''), csvCell(String(s.adjCount ? s.adjCount + ' حركة' : '')), csvCell(''), csvCell(''), csvCell(r2(s.deduct).toFixed(2)), csvCell('')].join(','));
    lines.push([csvCell('الإضافة'), csvCell(''), csvCell(''), csvCell(''), csvCell(''), csvCell(''), csvCell(''), csvCell(r2(s.add).toFixed(2)), csvCell('')].join(','));
    lines.push([csvCell('صافي المستحق'), csvCell(''), csvCell(''), csvCell(''), csvCell(''), csvCell(''), csvCell(''), csvCell(r2(s.net).toFixed(2)), csvCell('')].join(','));
    return '\ufeff' + lines.join('\r\n');
  }
  function downloadCsv(m) {
    var blocked = exportBlockReason('تصدير الملف الضريبي');
    if (blocked) { toast(blocked); return; }
    var g = guard('export', 'تصدير ملف');
    if (!g.ok) { toast(g.msg); return; }
    var s = summary(m);
    if (!s.count && !s.adjCount) { toast('مفيش حركة في الفترة دي'); return; }
    try {
      var b = new Blob([csvOf(m)], { type: 'text/csv;charset=utf-8' });
      var u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u;
      a.download = 'qarar-tax-' + s.period.key + '.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      audit('تصدير ملف ضريبي ' + s.period.label, { module: 'tax-pro' });
      toast('اتصدّر ملف ' + s.period.label);
    } catch (e) { toast('التصدير مش متاح في المتصفح ده'); }
  }

  /* ================= الواجهة ================= */
  function injectCss() {
    if (document.getElementById('txpCss')) return;
    var css = '' +
      '#txpRoot .txp-tbl{width:100%;border-collapse:collapse;font-size:13px}' +
      '#txpRoot .txp-tbl th{font-weight:600;color:var(--text-2);text-align:right;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}' +
      '#txpRoot .txp-tbl td{padding:10px;border-bottom:1px solid var(--line);vertical-align:middle}' +
      '#txpRoot .txp-tbl tbody tr:hover{background:rgba(255,255,255,.03)}' +
      '#txpRoot .txp-tbl tfoot th{background:rgba(255,255,255,.03);border-top:1px solid var(--line)}' +
      '#txpRoot .txp-n{font-variant-numeric:tabular-nums;white-space:nowrap;direction:ltr;text-align:left}' +
      '#txpRoot .txp-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}' +
      '#txpRoot .txp-mon{display:flex;gap:6px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:5px 8px}' +
      '#txpRoot .txp-form{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;padding:14px 18px}' +
      '#txpRoot .txp-form label{display:block;font-size:11.5px;color:var(--text-2);margin-bottom:5px}' +
      '#txpRoot .txp-form input,#txpRoot .txp-form select{width:100%}' +
      '#txpRoot .txp-wide{grid-column:span 2}' +
      '#txpRoot .txp-row{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 18px;border-bottom:1px solid var(--line);font-size:13px}' +
      '#txpRoot .txp-row:last-child{border-bottom:0}' +
      '#txpRoot .txp-row span{color:var(--text-2)}' +
      '#txpRoot .txp-row b{font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '#txpRoot .txp-row.on{background:rgba(255,255,255,.04)}' +
      '#txpRoot .txp-row.on span{color:var(--text)}' +
      '#txpRoot .txp-reason{white-space:normal;min-width:170px;line-height:1.6}' +
      '#txpRoot .txp-chip{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;border:1px solid var(--line);color:var(--text-2)}' +
      '#txpRoot .txp-chip.ok{border-color:#2f7d4f;color:#5fd08a;background:rgba(47,125,79,.12)}' +
      '#txpRoot .txp-chip.wait{border-color:#8a6d1f;color:#e2bd54;background:rgba(138,109,31,.12)}' +
      '#txpRoot .txp-kpis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin:12px 0}' +
      '#txpRoot .txp-kpis.k3{grid-template-columns:repeat(3,minmax(0,1fr))}' +
      '#txpRoot .txp-kpis.k4{grid-template-columns:repeat(4,minmax(0,1fr))}' +
      '#txpRoot .txp-kpi{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px}' +
      '#txpRoot .txp-kpi span{font-size:11.5px;color:var(--text-2);display:block}' +
      '#txpRoot .txp-kpi b{display:block;font-size:18px;margin-top:5px;font-variant-numeric:tabular-nums}' +
      '#txpRoot .txp-kpi small{font-size:10.5px;color:var(--text-2);display:block;margin-top:4px}' +
      '@media(max-width:1000px){#txpRoot .txp-kpis,#txpRoot .txp-kpis.k3,#txpRoot .txp-kpis.k4{grid-template-columns:repeat(2,minmax(0,1fr))}#txpRoot .txp-form{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
      '@media(max-width:560px){#txpRoot .txp-kpis,#txpRoot .txp-kpis.k3,#txpRoot .txp-kpis.k4{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#txpRoot .txp-kpi{padding:10px}' +
        '#txpRoot .txp-kpi b{font-size:16px}#txpRoot .txp-form{grid-template-columns:1fr}' +
        '#txpRoot .txp-wide{grid-column:span 1}#txpRoot .txp-tbl{font-size:12px}#txpRoot .txp-tbl th,#txpRoot .txp-tbl td{padding:8px 6px}}';
    var stl = document.createElement('style');
    stl.id = 'txpCss';
    stl.textContent = css;
    document.head.appendChild(stl);
  }

  function tabsHTML() {
    return '<div class="qtabs" style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">' +
      TABS.map(function (t) {
        return '<button type="button" class="btn sm' + (st.tab === t.id ? ' primary' : ' ghost') + '" data-txp="tab" data-v="' + t.id + '">' + esc(t.t) + '</button>';
      }).join('') + '</div>';
  }
  function headHTML(sub) {
    var cfg = settings();
    return '<div class="page-head"><div><h1>الضرائب — ض.ق.م</h1>' +
      '<div class="desc">' + esc(sub) + '</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' +
      '<span class="chip">' + esc(cfg.period === 'quarter' ? 'إقرار ربع سنوي' : 'إقرار شهري') + '</span>' +
      '<span class="chip gold">النسبة المسجلة ' + esc(dec2(cfg.rate)) + '٪</span></div></div>';
  }
  function monthBar(m, extra) {
    var cur = monthNow();
    return '<div class="txp-bar">' +
      '<div class="txp-mon"><button class="btn sm ghost" data-txp="prev" aria-label="الفترة السابقة">‹</button>' +
      '<b>' + esc(periodOf(m).label) + '</b>' +
      '<button class="btn sm ghost" data-txp="next" aria-label="الفترة التالية"' + (String(m).slice(0, 7) >= cur ? ' disabled' : '') + '>›</button></div>' +
      (extra || '') + '</div>';
  }

  /* ---------- 1) ملخص ض.ق.م ---------- */
  function viewSummary() {
    var m = st.month || monthNow();
    var s = summary(m);
    var cfg = settings();
    var missingNo = !cfg.facility.taxNo && s.tax > 0;
    var retChip = s.ret
      ? '<span class="txp-chip ok">الإقرار اتقدّم · ' + esc(arDate(s.ret.at)) + '</span>'
      : '<span class="txp-chip wait">الإقرار لسه ما اتعلّمش</span>';

    var kpis = '<div class="txp-kpis">' +
      '<div class="txp-kpi"><span>ضريبة الفواتير</span><b>' + money(s.tax) + '</b><small>السارية ' + fmt(s.live) + ' من ' + fmt(s.count) + '</small></div>' +
      '<div class="txp-kpi"><span>الخصم</span><b>' + money(-s.deduct) + '</b><small>' + fmt(s.adjCount) + ' حركة خصم</small></div>' +
      '<div class="txp-kpi"><span>الإضافة</span><b>' + money(s.add) + '</b><small>' + fmt(s.adjCount) + ' حركة في الفترة</small></div>' +
      '<div class="txp-kpi"><span>صافي المستحق</span><b>' + money(s.net) + '</b><small>فواتير − خصم + إضافة</small></div>' +
      '<div class="txp-kpi"><span>الوعاء الضريبي</span><b>' + money(s.base) + '</b><small>قبل الضريبة بعد الخصومات</small></div>' +
      '</div>';

    function brow(label, value, strong) {
      return '<div class="txp-row' + (strong ? ' on' : '') + '"><span>' + label + '</span><b>' + value + '</b></div>';
    }
    var breakdown = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تفصيل المستحق</h2><div class="spacer"></div>' +
      '<span class="chip">' + esc(s.period.label) + '</span></div>' +
      brow('ضريبة القيمة المضافة على الفواتير (السارية ' + fmt(s.live) + ' من ' + fmt(s.count) + ')', money(s.tax)) +
      brow('يُخصم: حركات الخصم المسجلة (' + fmt(s.adjCount) + ')', money(-s.deduct)) +
      brow('يُضاف: حركات الإضافة المسجلة', money(s.add)) +
      brow('<b>الصافي المستحق للفترة</b>', '<b>' + money(s.net) + '</b>', true) +
      brow('فواتير ملغية في الفترة (مش داخلة في الحساب)', fmt(s.cancelled)) +
      brow('مصروفات الفترة المسجلة (للمراجعة — مش جزء من الضريبة)', money(s.expenses.total) + ' · ' + fmt(s.expenses.count) + ' بند') +
      '</div>';

    var markPanel = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تعليم الإقرار</h2><div class="spacer"></div>' + retChip + '</div>' +
      '<div style="padding:14px 18px;display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
      (s.ret
        ? '<div style="font-size:12.5px;color:var(--text-2);line-height:1.9">اتعلّم في ' + esc(arDate(s.ret.at)) +
          (s.ret.by ? ' بواسطة ' + esc(s.ret.by) : '') +
          (s.ret.ref ? ' · مرجع: ' + esc(s.ret.ref) : '') +
          '<br>اللقطة وقت التعليم: صافي ' + money(s.ret.snap.net) + ' · ضريبة ' + money(s.ret.snap.tax) + '</div>' +
          '<button class="btn ghost" data-txp="unmark" data-v="' + esc(s.ret.key) + '">إلغاء التعليم</button>'
        : '<div style="flex:1;min-width:220px"><label style="display:block;font-size:11.5px;color:var(--text-2);margin-bottom:5px">مرجع الإقرار (اختياري)</label>' +
          '<input class="input" id="txpRef" placeholder="رقم الإيصال أو اسم المأمورية" value=""></div>' +
          '<button class="btn primary" data-txp="mark">علّم إقرار ' + esc(s.period.label) + ' «اتقدّم»</button>') +
      '</div></div>';

    var hist = db().returns.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    var histPanel = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>سجل الإقرارات</h2><div class="spacer"></div><span class="chip">' + fmt(hist.length) + '</span></div>' +
      (hist.length
        ? '<div class="tbl-wrap" style="max-height:none"><table class="txp-tbl q-numrtl"><thead><tr>' +
          '<th>الفترة</th><th>الحالة</th><th>التاريخ</th><th>ضريبة الفواتير</th><th>خصم</th><th>إضافة</th><th>الصافي</th><th>المرجع</th></tr></thead><tbody>' +
          hist.map(function (x) {
            return '<tr><td><b>' + esc(x.label || x.key) + '</b></td>' +
              '<td>' + (x.status === 'اتقدّم' ? '<span class="txp-chip ok">اتقدّم</span>' : '<span class="txp-chip">ملغي</span>') +
              (x.status !== 'اتقدّم' && x.cancelReason ? '<div style="font-size:11px;color:var(--text-2)">' + esc(x.cancelReason) + '</div>' : '') + '</td>' +
              '<td style="white-space:nowrap">' + esc(arDate(x.at)) + '</td>' +
              '<td class="txp-n">' + money(x.snap.tax) + '</td><td class="txp-n">' + money(-x.snap.deduct) + '</td>' +
              '<td class="txp-n">' + money(x.snap.add) + '</td><td class="txp-n"><b>' + money(x.snap.net) + '</b></td>' +
              '<td>' + esc(x.ref || '—') + '</td></tr>';
          }).join('') + '</tbody></table></div>'
        : '<div style="padding:20px 18px;font-size:13px;color:var(--text-2)">لسه مفيش إقرار متعلّم. لما تقدّم إقرار الفترة، علّمه هنا وهيفضل في السجل بلقطة أرقامه.</div>') +
      '</div>';

    return '<div id="txpRoot">' + headHTML('ضريبة القيمة المضافة للفترة: ضريبة الفواتير من شاشة الفواتير نفسها، وخصم وإضافة بتسجلهم بنفسك، والصافي هو اللي بتقدّمه.') +
      tabsHTML() + monthBar(m, retChip) +
      (missingNo ? '<div class="qm-note" style="margin-bottom:10px">فيه ضريبة على فواتير الفترة، ورقم التسجيل الضريبي للمنشأة لسه مش مسجل — سجّله من تبويب «الإعدادات» تحت عشان الإقرار يطلع مظبوط.</div>' : '') +
      kpis + breakdown + markPanel + histPanel + settingsPanel() + '</div>';
  }

  /* ---------- إعدادات المنشأة (جوه تبويب الملخص) ---------- */
  function settingsPanel() {
    var cfg = settings();
    var f = cfg.facility;
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>إعدادات المنشأة والنسبة</h2><div class="spacer"></div>' +
      '<span class="chip">' + (cfg.periodSet || cfg.rateSet ? 'محفوظة' : 'افتراضي من إعدادات المحل') + '</span></div>' +
      '<div class="txp-form">' +
      '<div><label>اسم المنشأة</label><input class="input" id="txpName" value="' + esc(f.name) + '"></div>' +
      '<div><label>رقم التسجيل الضريبي</label><input class="input" id="txpTaxNo" inputmode="numeric" value="' + esc(f.taxNo) + '"></div>' +
      '<div><label>النسبة المسجلة ٪</label><input class="input num" id="txpRate" inputmode="decimal" value="' + esc(dec2(cfg.rate)) + '"></div>' +
      '<div><label>المدة</label><select class="input" id="txpPeriod">' +
      '<option value="month"' + (cfg.period === 'month' ? ' selected' : '') + '>شهري</option>' +
      '<option value="quarter"' + (cfg.period === 'quarter' ? ' selected' : '') + '>ربع سنوي</option></select></div>' +
      '<div class="txp-wide"><label>النشاط</label><input class="input" id="txpAct" value="' + esc(f.activity) + '"></div>' +
      '<div><label>التليفون</label><input class="input" id="txpPhone" value="' + esc(f.phone) + '"></div>' +
      '<div><label>العنوان</label><input class="input" id="txpAddr" value="' + esc(f.address) + '"></div>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn primary" data-txp="saveset" style="width:100%">حفظ الإعدادات</button></div>' +
      '</div>' +
      '<div style="padding:0 18px 14px;font-size:11.5px;color:var(--text-2);line-height:1.9">' +
      'النسبة هنا هي اللي بتتطبع على الإقرار وبتظهر في التصدير — مش بتغيّر ضريبة أي فاتورة اتسجلت. ضريبة كل فاتورة هي اللي اتسجلت عليها وقت البيع.</div></div>';
  }

  /* ---------- 2) الخصم والإضافة ---------- */
  function viewAdjust() {
    var m = st.month || monthNow();
    var s = summary(m);
    var rows = s.adjRows.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    var opts = monthsList(14).map(function (x) {
      return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + esc(monthLabel(x)) + '</option>';
    }).join('');

    var form = '<div class="panel" style="margin-top:4px"><div class="panel-head"><h2>حركة جديدة</h2><div class="spacer"></div><span class="chip">بتتسجل على الشهر المختار</span></div>' +
      '<div class="txp-form">' +
      '<div><label>النوع</label><select class="input" id="txpKind"><option value="deduct">خصم (بيقلل المستحق)</option><option value="add">إضافة (بتزود المستحق)</option></select></div>' +
      '<div><label>الشهر</label><select class="input" id="txpAdjMonth">' + opts + '</select></div>' +
      '<div><label>المبلغ (بالجنيه)</label><input class="input num" id="txpAmount" inputmode="decimal" placeholder="0.00"></div>' +
      '<div><label>مرجع (اختياري)</label><input class="input" id="txpAdjRef" placeholder="رقم مستند أو إشعار"></div>' +
      '<div class="txp-wide" style="grid-column:span 3"><label>السبب</label><input class="input" id="txpReason" placeholder="مثال: مرتجع مبيعات مسجل في الإقرار"></div>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn primary" data-txp="addadjust" style="width:100%">سجّل الحركة</button></div>' +
      '</div></div>';

    var table = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>حركات الفترة</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(rows.length) + '</span></div>' +
      (rows.length
        ? '<div class="tbl-wrap" style="max-height:none"><table class="txp-tbl q-numrtl"><thead><tr>' +
          '<th>النوع</th><th>الشهر</th><th>السبب</th><th>المرجع</th><th>المبلغ</th><th>اتسجلت</th><th>بواسطة</th><th></th></tr></thead><tbody>' +
          rows.map(function (x) {
            return '<tr><td>' + (x.kind === 'add' ? '<span class="tag ok">إضافة</span>' : '<span class="tag bad">خصم</span>') + '</td>' +
              '<td style="white-space:nowrap">' + esc(monthLabel(x.month)) + '</td>' +
              '<td class="txp-reason">' + esc(x.reason) + '</td><td>' + esc(x.ref || '—') + '</td>' +
              '<td class="txp-n"><b>' + money(x.amount) + '</b></td>' +
              '<td style="white-space:nowrap">' + esc(arDate(x.at)) + '</td>' +
              '<td>' + esc(x.by || '—') + '</td>' +
              '<td><button class="btn sm ghost" data-txp="deladjust" data-v="' + esc(x.id) + '">مسح</button></td></tr>';
          }).join('') + '</tbody>' +
          '<tfoot><tr><th colspan="4">الإجمالي</th><th class="txp-n">خصم ' + money(s.deduct) + ' · إضافة ' + money(s.add) + '</th><th colspan="3"></th></tr></tfoot>' +
          '</table></div>'
        : '<div style="padding:22px 18px;font-size:13px;color:var(--text-2)">مفيش خصم ولا إضافة في ' + esc(s.period.label) + '. أي تعديل بتعمله على الإقرار (مرتجع، فرق جرد، تسوية) بيتسجل هنا بسبب ومبلغ.</div>') +
      '</div>';

    return '<div id="txpRoot">' + headHTML('الخصم والإضافة: أي تعديل على ضريبة الفترة بيتسجل بسبب ومبلغ ومرجع — والصافي في الملخص بيتحسب على أساسه.') +
      tabsHTML() + monthBar(m) +
      '<div class="txp-kpis k3">' +
      '<div class="txp-kpi"><span>ضريبة الفواتير</span><b>' + money(s.tax) + '</b><small>من شاشة الفواتير</small></div>' +
      '<div class="txp-kpi"><span>الخصم المسجل</span><b>' + money(-s.deduct) + '</b><small>' + fmt(rows.filter(function (x) { return x.kind !== 'add'; }).length) + ' حركة</small></div>' +
      '<div class="txp-kpi"><span>الصافي بعد الحركات</span><b>' + money(s.net) + '</b><small>الصافي اللي بيتعلّم في الإقرار</small></div>' +
      '</div>' + form + table + '</div>';
  }

  /* ---------- 3) سجل الفواتير الضريبية ---------- */
  function viewLog() {
    var m = st.month || monthNow();
    var s = summary(m);
    var rows = s.rows;
    var withTax = rows.filter(function (x) { return invCalc(x).tax > 0 && x.status !== 'ملغية'; }).length;
    var body = rows.map(function (inv) {
      var c = invCalc(inv);
      var dead = inv.status === 'ملغية';
      return '<tr' + (dead ? ' style="opacity:.55"' : '') + '>' +
        '<td class="mono">' + esc(inv.no || inv.id || '') + '</td>' +
        '<td style="white-space:nowrap">' + esc(arDate(invDay(inv))) + '</td>' +
        '<td>' + esc((inv.customer && inv.customer.name) || inv.client || '—') + '</td>' +
        '<td class="txp-n">' + money(c.taxable) + '</td>' +
        '<td class="txp-n">' + esc(dec2(c.taxPct)) + '٪</td>' +
        '<td class="txp-n"><b>' + money(c.tax) + '</b></td>' +
        '<td class="txp-n">' + money(c.total) + '</td>' +
        '<td>' + (dead ? '<span class="tag bad">ملغية</span>' : '<span class="tag ok">سارية</span>') + '</td></tr>';
    }).join('');

    return '<div id="txpRoot">' + headHTML('سجل الفواتير الضريبية: نفس فواتير شاشة «الفواتير» بالتاريخ والنسبة والضريبة — المجموع تحت هو نفس رقم الملخص بالظبط.') +
      tabsHTML() + monthBar(m) +
      '<div class="txp-kpis k4">' +
      '<div class="txp-kpi"><span>فواتير الفترة</span><b>' + fmt(s.count) + '</b><small>' + fmt(s.live) + ' سارية · ' + fmt(s.cancelled) + ' ملغية</small></div>' +
      '<div class="txp-kpi"><span>فواتير عليها ضريبة</span><b>' + fmt(withTax) + '</b><small>الباقي بنسبة صفر</small></div>' +
      '<div class="txp-kpi"><span>الوعاء الضريبي</span><b>' + money(s.base) + '</b><small>قبل الضريبة</small></div>' +
      '<div class="txp-kpi"><span>إجمالي الضريبة</span><b>' + money(s.tax) + '</b><small>نفس رقم شاشة الفواتير</small></div>' +
      '</div>' +
      '<div class="panel" style="margin-top:6px"><div class="panel-head"><h2>الفواتير</h2><div class="spacer"></div>' +
      '<button class="btn sm ghost" data-txp="csvnow">تصدير الفترة CSV</button></div>' +
      (rows.length
        ? '<div class="tbl-wrap" style="max-height:none"><table class="txp-tbl q-numrtl"><thead><tr>' +
          '<th>الرقم</th><th>التاريخ</th><th>العميل</th><th>قبل الضريبة</th><th>النسبة</th><th>الضريبة</th><th>الإجمالي</th><th>الحالة</th>' +
          '</tr></thead><tbody>' + body + '</tbody>' +
          '<tfoot><tr><th colspan="3">الإجمالي (السارية ' + fmt(s.live) + ' من ' + fmt(s.count) + ')</th>' +
          '<th class="txp-n">' + money(s.base) + '</th><th></th>' +
          '<th class="txp-n">' + money(s.tax) + '</th><th class="txp-n">' + money(s.total) + '</th><th></th></tr></tfoot>' +
          '</table></div>'
        : '<div style="padding:24px 18px;text-align:center;font-size:13px;color:var(--text-2)">مفيش فواتير في ' + esc(s.period.label) + '. سجّل فاتورة من شاشة «الفواتير» وهتظهر هنا على طول.</div>') +
      '</div></div>';
  }

  /* ---------- 4) تصدير ملف ---------- */
  function viewCsv() {
    var m = st.csvMonth || st.month || monthNow();
    var s = summary(m);
    var lines = csvOf(m).split('\r\n');
    var prev = [];
    s.rows.slice(0, 6).forEach(function (inv) {
      var c = invCalc(inv);
      prev.push(['فاتورة' + (inv.status === 'ملغية' ? ' ملغية' : ''), String(inv.no || inv.id || ''), arDate(invDay(inv)),
        String((inv.customer && inv.customer.name) || inv.client || '—'), money(c.taxable), dec2(c.taxPct) + '٪', money(c.tax)]);
    });
    s.adjRows.slice(0, 3).forEach(function (x) {
      prev.push([x.kind === 'add' ? 'إضافة' : 'خصم', String(x.id || ''), arDate(String(x.at || '').slice(0, 10)), String(x.reason || ''), '', '', money(x.amount)]);
    });
    var more = (s.count + s.adjCount) - prev.length;
    var hasData = (s.count + s.adjCount) > 0;
    var opts = monthsList(14).map(function (x) {
      return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + esc(monthLabel(x)) + '</option>';
    }).join('');

    return '<div id="txpRoot">' + headHTML('تصدير ملف: ملف واحد فيه فواتير الفترة وحركات الخصم والإضافة والإجماليات — بأرقام لاتينية وبفاصلة عربي عشان يفتح في إكسل على طول.') +
      tabsHTML() +
      '<div class="txp-bar"><div class="txp-mon"><span style="font-size:11.5px;color:var(--text-2)">الفترة</span>' +
      '<select class="input" id="txpCsvMonth" style="height:34px;min-width:150px">' + opts + '</select></div>' +
      '<button class="btn primary" data-txp="csvdownload"' + (hasData ? '' : ' disabled') + '>نزّل الملف</button>' +
      '<span class="spacer" style="flex:1"></span>' +
      '<span class="chip">' + esc(s.period.label) + '</span></div>' +
      '<div class="txp-kpis k4">' +
      '<div class="txp-kpi"><span>صفوف الفواتير</span><b>' + fmt(s.count) + '</b><small>فاتورة في الفترة</small></div>' +
      '<div class="txp-kpi"><span>صفوف الحركات</span><b>' + fmt(s.adjCount) + '</b><small>خصم وإضافة</small></div>' +
      '<div class="txp-kpi"><span>ضريبة الفواتير</span><b>' + money(s.tax) + '</b><small>نفس رقم شاشة الفواتير</small></div>' +
      '<div class="txp-kpi"><span>صافي المستحق</span><b>' + money(s.net) + '</b><small>بعد الخصم والإضافة</small></div>' +
      '</div>' +
      '<div class="panel" style="margin-top:6px"><div class="panel-head"><h2>معاينة الملف</h2><div class="spacer"></div>' +
      '<span class="chip">' + (hasData ? fmt(lines.length) + ' سطر' : 'مفيش ملف') + '</span></div>' +
      (prev.length
        ? '<div class="tbl-wrap" style="max-height:none"><table class="txp-tbl q-numrtl"><thead><tr>' +
          '<th>نوع المستند</th><th>الرقم</th><th>التاريخ</th><th>البيان</th><th>قبل الضريبة</th><th>النسبة</th><th>الضريبة</th>' +
          '</tr></thead><tbody>' +
          prev.map(function (r) {
            return '<tr>' + r.map(function (v, i) { return '<td' + (i >= 4 ? ' class="txp-n"' : '') + '>' + (i >= 4 ? v : esc(v)) + '</td>'; }).join('') + '</tr>';
          }).join('') +
          '</tbody></table></div>' +
          (more > 0 ? '<div style="padding:10px 18px;font-size:11.5px;color:var(--text-2)">+ ' + fmt(more) + ' سطر كمان في الملف</div>' : '')
        : '<div style="padding:22px 18px;font-size:13px;color:var(--text-2)">مفيش حركة في الفترة دي — مفيش ملف يتصدّر.</div>') +
      '<div style="padding:0 18px 14px;font-size:11.5px;color:var(--text-2);line-height:1.9">' +
      'الأعمدة: الفترة · نوع المستند · الرقم · التاريخ · البيان · قبل الضريبة · النسبة · الضريبة · الإجمالي — والأرقام كلها لاتينية بمنزلتين عشريتين' +
      (hasData ? '، والملف فيه ' + fmt(lines.length) + ' سطر.' : '، والملف بيتكوّن أول ما يبقى فيه حركة في الفترة.') + '</div></div>' +
      '</div>';
  }

  function render() {
    injectCss();
    if (!st.month) st.month = monthNow();
    if (!canSee()) {
      return '<div class="page-head"><div><h1>الضرائب — ض.ق.م</h1>' +
        '<div class="desc">الشاشة دي محتاجة صلاحية «يشوف الفلوس والأرباح».</div></div></div>' +
        '<div class="panel"><div style="padding:22px;font-size:13px;color:var(--text-2)">الدور الحالي مش مسموح له يفتح أرقام الضريبة. المالك يقدر يفتح الصلاحية من «الأمان والصلاحيات».</div></div>';
    }
    if (st.tab === 'adjust') return viewAdjust();
    if (st.tab === 'log') return viewLog();
    if (st.tab === 'csv') return viewCsv();
    return viewSummary();
  }

  function paint() {
    var v = $('view');
    if (!v) return;
    var y = 0;
    try { y = window.scrollY || 0; } catch (e) {}
    v.innerHTML = render();
    try { if (window.QUI2 && window.QUI2.run) window.QUI2.run(); } catch (e) {}
    try { window.scrollTo(0, y); } catch (e) {}
  }

  /* ================= الأحداث ================= */
  function handle(act, el) {
    var m = st.month || monthNow();
    if (act === 'tab') { st.tab = el.getAttribute('data-v'); paint(); return; }
    if (act === 'prev') { st.month = shiftMonth(m, settings().period === 'quarter' ? -3 : -1); paint(); return; }
    if (act === 'next') {
      var step = settings().period === 'quarter' ? 3 : 1;
      var nx = shiftMonth(m, step);
      if (String(nx).slice(0, 7) > monthNow()) return;
      st.month = nx; paint(); return;
    }
    if (act === 'saveset') {
      var r = saveSettings({
        rate: num($('txpRate') ? $('txpRate').value : 0),
        period: $('txpPeriod') ? $('txpPeriod').value : 'month',
        name: $('txpName') ? $('txpName').value : '',
        taxNo: $('txpTaxNo') ? $('txpTaxNo').value : '',
        address: $('txpAddr') ? $('txpAddr').value : '',
        activity: $('txpAct') ? $('txpAct').value : '',
        phone: $('txpPhone') ? $('txpPhone').value : ''
      });
      toast(r.ok ? 'الإعدادات اتحفظت' : (r.msg || 'ماحصلش'));
      if (r.ok) paint();
      return;
    }
    if (act === 'addadjust') {
      var res = addAdj({
        kind: $('txpKind') ? $('txpKind').value : 'deduct',
        month: $('txpAdjMonth') ? $('txpAdjMonth').value : m,
        amount: $('txpAmount') ? $('txpAmount').value : '',
        reason: $('txpReason') ? $('txpReason').value : '',
        ref: $('txpAdjRef') ? $('txpAdjRef').value : ''
      });
      toast(res.ok ? 'الحركة اتسجلت' : (res.msg || 'ماحصلش'));
      if (res.ok) { st.month = $('txpAdjMonth') ? $('txpAdjMonth').value : m; paint(); }
      return;
    }
    if (act === 'deladjust') {
      var id = el.getAttribute('data-v');
      confirmThen('مسح حركة ضريبية — مش هتتحسب تاني في الإقرار.', function () {
        var r = delAdj(id);
        toast(r.ok ? 'الحركة اتمسحت' : (r.msg || 'ماحصلش'));
        if (r.ok) paint();
      });
      return;
    }
    if (act === 'mark') {
      var s = summary(m);
      var ref = $('txpRef') ? $('txpRef').value : '';
      confirmThen('تعليم إقرار ' + s.period.label + ' «اتقدّم» بصافي ' + money(s.net) + '؟\nهيتحفظ في السجل بلقطة أرقامه.', function () {
        var r = markReturn(m, ref);
        toast(r.ok ? 'الإقرار اتعلم واتحفظ في السجل' : (r.msg || 'ماحصلش'));
        if (r.ok) paint();
      });
      return;
    }
    if (act === 'unmark') {
      var key = el.getAttribute('data-v');
      var why = window.prompt('سبب إلغاء تعليم الإقرار؟ (بيتسجل في السجل)');
      if (why == null) return;
      confirmThen('إلغاء تعليم الإقرار ' + key + '؟', function () {
        var r = unmarkReturn(key, why);
        toast(r.ok ? 'التعليم اتلغى' : (r.msg || 'ماحصلش'));
        if (r.ok) paint();
      });
      return;
    }
    if (act === 'csvnow') { downloadCsv(m); return; }
    if (act === 'csvdownload') {
      var cm = $('txpCsvMonth') ? $('txpCsvMonth').value : m;
      st.csvMonth = cm; downloadCsv(cm); return;
    }
  }

  function wire() {
    if (wire.done) return;
    wire.done = true;
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      if (!document.getElementById('txpRoot')) return;
      var el = t.closest('[data-txp]');
      if (!el) return;
      ev.preventDefault();
      ev.stopPropagation();
      try { handle(el.getAttribute('data-txp'), el); } catch (e) { toast('حصل خطأ: ' + (e.message || e)); }
    }, true);
    document.addEventListener('change', function (ev) {
      var t = ev.target;
      if (!t || !t.id || !document.getElementById('txpRoot')) return;
      if (t.id === 'txpCsvMonth') { st.csvMonth = t.value; paint(); }
      if (t.id === 'txpAdjMonth') { st.month = t.value; }
    });
  }

  function register() {
    if (!window.QShell || !window.QShell.registerScreen) return false;
    window.QShell.registerScreen(ROUTE, {
      label: 'الضرائب — ض.ق.م',
      group: 'الفلوس',
      icon: 'money',
      render: render
    });
    return true;
  }

  window.QTaxPro = {
    ROUTE: ROUTE, TABS: TABS, render: render, paint: paint,
    settings: settings, saveSettings: saveSettings,
    summary: summary, periodOf: periodOf,
    invoices: allInvoices, invCalc: invCalc,
    addAdj: addAdj, delAdj: delAdj,
    markReturn: markReturn, unmarkReturn: unmarkReturn,
    csv: csvOf, download: downloadCsv, exportBlockReason: exportBlockReason,
    setTab: function (t) { if (t) st.tab = t; return st.tab; },
    setMonth: function (m) { if (m) st.month = m; return st.month || monthNow(); }
  };

  function boot() {
    injectCss();
    wire();
    var tries = 0;
    (function tick() {
      injectCss();
      if (!register() && tries++ < 40) setTimeout(tick, 250);
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
