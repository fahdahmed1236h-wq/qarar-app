/* QARAR 2 — مركز التقارير (reports-center) · مجموعة «القرار»
   ستة تقارير من دفاتر المحل نفسه، مدى تاريخي تختاره، وتصدير ملف بيفتح في إكسل.
   بيقرا: QInvoices.all()/list()/calc() (المصدر الوحيد للفواتير) · expenses.v1 · QPayPro2.runs() · QItems.list() · QPeriod (قفل الفترات)
   مابيكتبش أي حاجة — شاشة قراءة بس. */
(function () {
  'use strict';

  var ROUTE = 'reports-center';
  var UIKEY = 'reports-center.ui';
  var CSSID = 'rcpCss';

  /* ================= أدوات ================= */
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  function fmt(n) { return (Math.round(num(n))).toLocaleString('en-US'); }
  function fmt2(n) {
    var v = r2(n);
    return v.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function pctStr(x) {
    var v = Math.round(num(x) * 1000) / 10;
    return '\u2066' + v.toLocaleString('en-US') + '٪' + '\u2069';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  /* يوم محلي (توقيت الجهاز) — قصّ ISO بياخد يوم UTC، ففاتورة/إشعار
     بعد منتصف الليل بالقاهرة كان بيتحسب على اليوم اللي قبله، وعند
     حد الشهر على الشهر اللي قبله. التاريخ المجرد بيرجع زي ما هو. */
  function localIso(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function today() { try { return window.QDay.iso(); } catch (e) { return localIso(new Date()); } }
  function isoOf(d) {
    var t = String(d == null ? '' : d).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    var x = new Date(d);
    if (!isFinite(x.getTime())) return '';
    try { if (window.QDay && window.QDay.iso) return window.QDay.iso(x); } catch (e) {}
    return localIso(x);
  }
  function addDays(iso, n) {
    var d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
    if (!isFinite(d.getTime())) return iso;
    d.setDate(d.getDate() + n);
    return isoOf(d);
  }
  function arDate(iso) {
    if (!iso) return '—';
    var day = isoOf(iso) || String(iso).slice(0, 10);
    try { if (window.QAr && window.QAr.date) return window.QAr.date(day); } catch (e) {}
    return day;
  }
  var MN = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function monthLabel(mk) {
    var p = String(mk || '').split('-');
    var i = Number(p[1]) - 1;
    if (!MN[i]) return String(mk || '');
    return MN[i] + ' ' + p[0];
  }
  function monthRange(mk) {
    var y = Number(String(mk).slice(0, 4)), mo = Number(String(mk).slice(5, 7));
    var last = new Date(y, mo, 0).getDate();
    return { from: String(mk) + '-01', to: String(mk) + '-' + pad2(last) };
  }
  function shiftMonth(mk, n) {
    var y = Number(String(mk).slice(0, 4)), mo = Number(String(mk).slice(5, 7)) + n;
    while (mo < 1) { mo += 12; y--; }
    while (mo > 12) { mo -= 12; y++; }
    return y + '-' + pad2(mo);
  }
  function monthsIn(from, to) {
    var out = [], m = String(from).slice(0, 7), end = String(to).slice(0, 7), guard = 0;
    while (m <= end && guard++ < 240) { out.push(m); m = shiftMonth(m, 1); }
    return out;
  }
  function daysIn(from, to) {
    var a = new Date(String(from) + 'T12:00:00').getTime(), b = new Date(String(to) + 'T12:00:00').getTime();
    if (!isFinite(a) || !isFinite(b)) return 0;
    return Math.max(1, Math.round((b - a) / 86400000) + 1);
  }
  function parseDate(v) {
    var t = String(v == null ? '' : v).trim();
    if (!t) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    try {
      if (window.QAr && window.QAr.parse) {
        var iso = window.QAr.parse(t);
        if (iso) { var d = new Date(iso); if (isFinite(d.getTime())) return isoOf(d); }
      }
    } catch (e) {}
    var m = t.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) {
      var y = m[3].length === 2 ? '20' + m[3] : m[3];
      return y + '-' + pad2(Number(m[2])) + '-' + pad2(Number(m[1]));
    }
    return '';
  }

  /* ================= تخزين واجهة الشاشة ================= */
  function kv(k) { try { return window.QStore && window.QStore.kv ? window.QStore.kv(k) : null; } catch (e) { return null; } }
  function setKv(k, v) { try { if (window.QStore && window.QStore.setKv) window.QStore.setKv(k, v); } catch (e) {} return v; }
  function ui() {
    var u = kv(UIKEY);
    if (!u || typeof u !== 'object') u = {};
    if (!u.report) u.report = 'sales';
    if (!u.preset) u.preset = 'month';
    if (!u.from) u.from = '';
    if (!u.to) u.to = '';
    return u;
  }
  function setUi(patch) {
    var u = ui();
    Object.keys(patch || {}).forEach(function (k) { u[k] = patch[k]; });
    return setKv(UIKEY, u);
  }

  /* ================= المدى ================= */
  var PRESETS = [
    { k: 'month', t: 'الشهر الحالي' },
    { k: 'prev', t: 'الشهر اللي فات' },
    { k: 'd30', t: 'آخر 30 يوم' },
    { k: 'd90', t: 'آخر 90 يوم' },
    { k: 'year', t: 'السنة' }
  ];
  function presetRange(k) {
    var t = today();
    if (k === 'prev') { var r0 = monthRange(shiftMonth(t.slice(0, 7), -1)); return { from: r0.from, to: r0.to, label: 'الشهر اللي فات' }; }
    if (k === 'd30') return { from: addDays(t, -29), to: t, label: 'آخر 30 يوم' };
    if (k === 'd90') return { from: addDays(t, -89), to: t, label: 'آخر 90 يوم' };
    if (k === 'year') return { from: t.slice(0, 4) + '-01-01', to: t.slice(0, 4) + '-12-31', label: 'السنة' };
    var r = monthRange(t.slice(0, 7));
    return { from: r.from, to: r.to, label: 'الشهر الحالي' };
  }
  function currentRange() {
    var u = ui();
    if (u.preset === 'custom') {
      var from = parseDate(u.from), to = parseDate(u.to);
      if (!from || !to) return { ok: false, msg: 'المدى مش مفهوم — اكتب التاريخ بالشكل «1 ديسمبر 2026» أو «2026-12-01».' };
      if (from > to) { var tmp = from; from = to; to = tmp; }
      return { ok: true, from: from, to: to, label: 'مدى مخصص', preset: 'custom' };
    }
    var r = presetRange(u.preset);
    return { ok: true, from: r.from, to: r.to, label: r.label, preset: u.preset };
  }

  /* ================= الصلاحيات ================= */
  function canMoney() { try { return !window.QSec || !window.QSec.can || window.QSec.can('money'); } catch (e) { return true; } }
  function canCost() { try { return !window.QSec || !window.QSec.can || window.QSec.can('sensitive'); } catch (e) { return true; } }
  /* بوابة تصدير التقارير الستة: بيانات وهمية/demo (QTestData.active أو
     علم demo أو صنف موسوم demo) أو تالفة (corrupt، أو QD.load نفسه بيقع)
     = قفل فعلي داخل معالج النقر وcsvOf وdownload، بسبب عربي وصفر
     تنزيل/Blob حتى مع النقر القسري على زر disabled. «ناقص للقرار»
     (QDataGate.canJudge=false) لوحده ما يقفلش: دي تقارير سجلات فعلية
     مسجلة، مش توصية شراء، فتصدير اللي اتسجل فعلًا مشروع حتى لو البيانات
     مش كفاية لحكم/توصية — عشان كده البوابة ما بتسألش QDataGate أصلًا.
     غياب QD/QTestData (ترتيب تحميل) مش دليل وهمي/تالف فما يقفلش لوحده. */
  function exportGate() {
    var demo = false, corrupt = false;
    try { demo = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
    try {
      var d = (window.QD && window.QD.load) ? window.QD.load() : null;
      if (d) {
        if (d.demo === true) demo = true;
        if (d.corrupt === true) corrupt = true;
        if (!demo && Array.isArray(d.items)) {
          demo = d.items.some(function (x) { return x && x.demo === true; });
        }
      }
    } catch (e2) { corrupt = true; }
    if (corrupt) return { ok: false, reason: 'corrupt', msg: 'التصدير مقفول: بيانات المحل تالفة ومش مقروءة سليم، فمش هنزّل تقرير بأرقام مش موثوقة. صلّح البيانات أو استرجع نسخة سليمة الأول.' };
    if (demo) return { ok: false, reason: 'demo', msg: 'التصدير مقفول: دي بيانات تجريبية وهمية مش أرقام محلك، فمش هنزّلها كتقرير. امسح التجريبي وادخل أرقامك الحقيقية الأول.' };
    return { ok: true, reason: '', msg: '' };
  }
  function csvButton(cls, g) {
    g = g || exportGate();
    return '<button class="' + cls + '" type="button" data-rc="csv"' +
      (g.ok ? '' : ' disabled aria-disabled="true" title="' + esc(g.msg) + '"') + '>تصدير ملف</button>';
  }
  function M(v) { return canMoney() ? money(v) : '•••'; }
  function C(v) { return canCost() ? money(v) : '•••'; }
  function P(v) { return canCost() ? pctStr(v) : '•••'; }

  /* ================= المصادر (قراءة بس) ================= */
  function normKey(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و')
      .replace(/[^\u0600-\u06FF0-9a-zA-Z]/g, '').toLowerCase();
  }
  /* فهرس تكلفة الأصناف: بيتطابق بالكود أو باسم الصنف — والتكلفة الصفرية بتتحسب «مش معروفة» */
  function costIndex() {
    var items = [];
    try { items = (window.QItems && window.QItems.list) ? (window.QItems.list() || []) : []; } catch (e) { items = []; }
    var exact = {};
    items.forEach(function (it) {
      var c = num(it.cost);
      if (it.sku) { var k1 = normKey(it.sku); if (k1) exact[k1] = c; }
      var k2 = normKey(it.label); if (k2) exact[k2] = c;
    });
    var keys = Object.keys(exact);
    function find(name) {
      var k = normKey(name);
      if (!k) return null;
      if (exact[k] != null) return exact[k] > 0 ? exact[k] : null;
      for (var i = 0; i < keys.length; i++) {
        var kk = keys[i];
        if (kk.length > 3 && (kk.indexOf(k) === 0 || k.indexOf(kk) === 0)) {
          if (exact[kk] > 0) return exact[kk];
        }
      }
      return null;
    }
    return { find: find, items: items, count: items.length };
  }

  /* الفواتير: QInvoices.list هو المصدر الوحيد — مفيش جمع من QRetail هنا */
  function invoiceRows(from, to) {
    var list = [];
    /* من غير فلتر مدى مسبق: الفلترة هنا بيوم العمل المحلي المحسوب
       تحت، ففاتورة كاشير 01:14 قاهرة (23:14Z امبارح) تدخل مدى
       النهاردة/الشهر الجديد بدل ما تتحبس بره بقصّ UTC. */
    try { list = (window.QInvoices && window.QInvoices.list) ? (window.QInvoices.list({}) || []) : []; } catch (e) { list = []; }
    var out = [];
    list.forEach(function (inv) {
      if (!inv) return;
      var c = null;
      try { c = window.QInvoices.calc(inv); } catch (e) { c = null; }
      if (!c) return;
      var at = String(inv.at || '');
      /* يوم العمل: QInvoices.dayOf هو المرجع (retail من at محليًا،
         يدوية من date المقصودة)؛ والاحتياطي نفس القاعدة هنا لو
         الوحدة أقدم. الفلترة على اليوم ده نفسه. */
      var day = '';
      try { day = (window.QInvoices && window.QInvoices.dayOf) ? window.QInvoices.dayOf(inv) : ''; } catch (e) { day = ''; }
      if (!day) day = ((inv.src === 'retail' || inv.ref) && at) ? isoOf(at) : isoOf(inv.date || at);
      if (!day || day < from || day > to) return;
      out.push({
        id: inv.id, no: String(inv.no || inv.id || ''), day: day, at: at, src: inv.src || '',
        cust: (inv.customer && inv.customer.name) ? String(inv.customer.name) : 'بدون اسم',
        status: String(inv.status || 'سارية'),
        total: r2(c.total), tax: r2(c.tax), net: r2(Math.max(0, c.total - c.tax)), paid: r2(c.paid), due: r2(c.due),
        lines: c.lines || [], cost: 0
      });
    });
    out.sort(function (a, b) { return (b.day + ' ' + b.at).localeCompare(a.day + ' ' + a.at); });
    return out;
  }

  /* إشعارات المرتجع (موجة 3): كانت التقارير ما بتقراهاش فالمبيعات تظهر
     إجمالية (آجل 100 مرتجع 40 = مبيعات 100) بينما قفل اليوم صافي 60.
     بنقراها من QRetail.creditNotes بتاريخ الإشعار نفسه — نفس أساس
     dayClose بالظبط (كل الإشعارات، استبدال وبلا فاتورة included) عشان
     صافي الفترة هنا يطابق مجموع صافي قفل اليوم لنفس البيانات.
     غياب QRetail (ترتيب تحميل/اختبار بوابات) = صفر مرتجعات، مش خطأ. */
  function creditRows(from, to) {
    var list = [];
    try { list = (window.QRetail && window.QRetail.creditNotes) ? (window.QRetail.creditNotes() || []) : []; } catch (e) { list = []; }
    var out = [];
    list.forEach(function (c) {
      if (!c || !c.at) return;
      var day = isoOf(c.at);
      if (!day || day < from || day > to) return;
      var total = r2(c.refundTotal), vat = r2(c.vat);
      out.push({
        day: day, at: String(c.at), cn: String(c.creditNote || ''), invoiceNo: String(c.invoiceNo || ''),
        client: String(c.client || '').trim() || 'بدون اسم', settle: String(c.settle || ''),
        total: total, vat: vat,
        net: r2(c.base != null ? num(c.base) : total - vat),
        lines: c.lines || []
      });
    });
    out.sort(function (a, b) { return (b.day + ' ' + b.at).localeCompare(a.day + ' ' + a.at); });
    return out;
  }

  /* المصروفات: دفتر المصروفات (expenses.v1) — نفس اللي لوحة المالك بتقراه */
  function expenseRows(from, to) {
    var d = kv('expenses.v1'), items = (d && d.items) ? d.items : [];
    var out = [];
    items.forEach(function (x) {
      if (!x) return;
      var day = isoOf(x.due || ''); /* يوم محلي لو due timestamp، والتاريخ المجرد زي ما هو */
      if (!day || day < from || day > to) return;
      out.push({ id: x.id, label: String(x.label || 'بند'), day: day, amount: r2(x.amount),
        paid: !!x.paid, method: String(x.method || ''), recurring: String(x.recurring || ''), paidAt: x.paidAt || '' });
    });
    out.sort(function (a, b) { return b.day.localeCompare(a.day); });
    return out;
  }

  /* مسيرات الرواتب: QPayPro2.runs (المسيرات المحسوبة والمعتمدة) */
  function payrollRuns(from, to) {
    var runs = [];
    try { runs = (window.QPayPro2 && window.QPayPro2.runs) ? (window.QPayPro2.runs() || []) : []; } catch (e) { runs = []; }
    var f = String(from).slice(0, 7), t = String(to).slice(0, 7);
    return runs.filter(function (r) { return r && String(r.month) >= f && String(r.month) <= t; })
      .sort(function (a, b) { return String(b.month).localeCompare(String(a.month)); });
  }
  function payrollEstimate() {
    try {
      if (!window.QPay || !window.QPay.totals) return null;
      var t = window.QPay.totals();
      if (!t || !t.people) return null;
      return t;
    } catch (e) { return null; }
  }

  /* الفترات المقفولة: QPeriod هو المرجع */
  function lockedOf(mk) {
    try {
      if (!window.QPeriod || !window.QPeriod.locked) return null;
      var L = window.QPeriod.locked(String(mk) + '-01');
      if (!L) return null;
      return { month: L.month || mk, at: L.at || '', reopened: !!L.reopened };
    } catch (e) { return null; }
  }

  /* ================= تجميع أرقام المدى ================= */
  function gather(R) {
    var inv = invoiceRows(R.from, R.to);
    var idx = costIndex();
    var cogs = 0, matchedLines = 0, allLines = 0, unmatchedSales = 0;
    inv.forEach(function (row) {
      var cost = 0;
      (row.lines || []).forEach(function (l) {
        allLines++;
        var unit = idx.find(l.name);
        if (unit == null) { unmatchedSales += num(l.net); return; }
        matchedLines++;
        cost += unit * num(l.qty);
      });
      row.cost = r2(cost);
      cogs += cost;
    });

    var sales = 0, tax = 0, paid = 0, due = 0, live = 0, cancelled = 0, grossSales = 0;
    inv.forEach(function (r) {
      if (r.status === 'ملغية') { cancelled++; return; }
      live++; sales += r.net; tax += r.tax; paid += r.paid; due += r.due; grossSales += r.total;
    });

    /* المرتجعات بتاريخ الإشعار: إجمالي/مرتجعات/صافي صراحة، بأساسين
       موسومين — شامل الضريبة (يطابق dayClose.net) ومن غير ضريبة (للربح).
       تكلفة المرتجع السليم بترجع من تكلفة البضاعة (الصنف رجع الرف)؛
       المفتوح/التالف راح حجر/هالك فتكلفته ما بترجعش هنا. */
    var cns = creditRows(R.from, R.to);
    var returnsTotal = 0, returnsNet = 0, returnsVat = 0, returnsCost = 0;
    cns.forEach(function (c) {
      returnsTotal += c.total; returnsNet += c.net; returnsVat += c.vat;
      var rc = 0;
      (c.lines || []).forEach(function (l) {
        if (String(l.condition || 'سليم') !== 'سليم') return;
        var unit = idx.find(l.sku || l.label);
        if (unit != null) rc += unit * num(l.qty);
      });
      c.cost = r2(rc);
      returnsCost += rc;
    });
    var netSalesGross = r2(grossSales - returnsTotal);
    var netSales = r2(sales - returnsNet);
    var cogsNet = r2(cogs - returnsCost);

    var exp = expenseRows(R.from, R.to);
    var expTotal = 0, expPaid = 0, expNoAmount = 0;
    exp.forEach(function (x) {
      if (!(x.amount > 0)) { expNoAmount++; return; }
      expTotal += x.amount;
      if (x.paid) expPaid += x.amount;
    });

    /* شهر بشهر: الفواتير والتكلفة والمصروفات + حالة القفل */
    var byMonth = {};
    function monthBucket(m) {
      return byMonth[m] || (byMonth[m] = { m: m, count: 0, sales: 0, returns: 0, cost: 0, returnsCost: 0, expenses: 0 });
    }
    inv.forEach(function (r) {
      if (r.status === 'ملغية') return;
      var b = monthBucket(r.day.slice(0, 7));
      b.count++; b.sales += r.net; b.cost += r.cost;
    });
    cns.forEach(function (c) {
      var b = monthBucket(c.day.slice(0, 7));
      b.returns += c.net; b.returnsCost += num(c.cost);
    });
    exp.forEach(function (x) {
      var b = monthBucket(x.day.slice(0, 7));
      if (x.amount > 0) b.expenses += x.amount;
    });
    var months = monthsIn(R.from, R.to).map(function (m) {
      var b = byMonth[m] || { m: m, count: 0, sales: 0, returns: 0, cost: 0, returnsCost: 0, expenses: 0 };
      var L = lockedOf(m);
      var netSalesM = r2(b.sales - b.returns), costNetM = r2(b.cost - b.returnsCost);
      return { m: m, label: monthLabel(m), count: b.count, sales: r2(b.sales), returns: r2(b.returns),
        netSales: netSalesM, cost: costNetM,
        profit: r2(netSalesM - costNetM), margin: netSalesM > 0 ? (netSalesM - costNetM) / netSalesM : null,
        expenses: r2(b.expenses), net: r2(netSalesM - costNetM - b.expenses), locked: !!L, lockAt: L ? L.at : '' };
    });

    return {
      range: R, inv: inv, cns: cns, live: live, cancelled: cancelled,
      /* sales = إجمالي من غير ضريبة قبل المرتجعات (الاسم القديم محفوظ)،
         والصافي الصريح في netSales/netSalesGross — مفيش رقم واحد مضلل */
      sales: r2(sales), grossSales: r2(grossSales), tax: r2(tax), paid: r2(paid), due: r2(due),
      returnsTotal: r2(returnsTotal), returnsNet: r2(returnsNet), returnsVat: r2(returnsVat),
      returnsCount: cns.length, netSales: netSales, netSalesGross: netSalesGross,
      vatNet: r2(tax - returnsVat),
      cogs: r2(cogs), returnsCost: r2(returnsCost), cogsNet: cogsNet,
      profit: r2(netSales - cogsNet), margin: netSales > 0 ? (netSales - cogsNet) / netSales : null,
      unmatchedSales: r2(unmatchedSales), matchedLines: matchedLines, allLines: allLines,
      costCoverage: allLines ? matchedLines / allLines : null,
      exp: exp, expTotal: r2(expTotal), expPaid: r2(expPaid), expDue: r2(expTotal - expPaid), expNoAmount: expNoAmount,
      months: months, items: idx.items, runs: payrollRuns(R.from, R.to), payEst: payrollEstimate(),
      locked: months.filter(function (x) { return x.locked; })
    };
  }

  /* ================= تعريف التقارير ================= */
  function kpi(k, v, d, numTone) {
    return { k: k, v: v, d: d, text: !!numTone };
  }
  function cell(type, k, t, extra) {
    var c = { k: k, t: t, type: type };
    if (extra) Object.keys(extra).forEach(function (x) { c[x] = extra[x]; });
    return c;
  }
  function emptyState(title, body) { return { title: title, body: body }; }

  var REPORTS = {
    sales: {
      title: 'تقرير المبيعات',
      desc: 'إجمالي مبيعات ومرتجعات وصافي مبيعات، وجنبهم المحصّل والمستحق — فاتورة بفاتورة.',
      short: 'فاتورة بفاتورة',
      build: function (D) {
        /* مرتجع الفترة بيتنسب لفاتورته لو هي في الفترة، ولو فاتورته بره
           الفترة أو مرتجع بلا فاتورة بيظهر سطر مستقل — عشان مجموع عمود
           المرتجعات في الجدول والـCSV يطابق إجمالي مرتجعات الفترة */
        var rows = D.inv.filter(function (r) { return r.status !== 'ملغية'; }).map(function (r) {
          return { day: r.day, no: r.no, cust: r.cust, status: r.status, total: r.total, tax: r.tax,
            returns: 0, net: r.total, paid: r.paid, due: r.due };
        });
        var byNo = {};
        rows.forEach(function (r, i) { if (byNo[r.no] == null) byNo[r.no] = i; });
        (D.cns || []).forEach(function (c) {
          var i = c.invoiceNo ? byNo[c.invoiceNo] : null;
          if (i != null) { rows[i].returns = r2(rows[i].returns + c.total); rows[i].net = r2(rows[i].total - rows[i].returns); }
          else rows.push({ day: c.day, no: c.cn || 'مرتجع', cust: c.client,
            status: 'مرتجع' + (c.invoiceNo ? ' على ' + c.invoiceNo : ' بلا فاتورة'),
            total: 0, tax: r2(-c.vat), returns: c.total, net: r2(-c.total), paid: 0, due: 0 });
        });
        if (rows.length) {
          rows.push({ day: '', no: 'الإجمالي', cust: fmt(D.live) + ' فاتورة · ' + fmt(D.returnsCount) + ' مرتجع',
            status: 'إجمالي', total: D.grossSales, tax: D.vatNet, returns: D.returnsTotal,
            net: D.netSalesGross, paid: D.paid, due: D.due });
        }
        return {
          title: 'تقرير المبيعات',
          desc: 'إجمالي مبيعات ومرتجعات وصافي مبيعات، وجنبهم المحصّل والمستحق — فاتورة بفاتورة.',
          cols: [cell('date', 'day', 'التاريخ'), cell('text', 'no', 'رقم الفاتورة'), cell('text', 'cust', 'العميل'),
            cell('tag', 'status', 'الحالة'), cell('money', 'total', 'إجمالي المبيعات'), cell('money', 'tax', 'الضريبة'),
            cell('money', 'returns', 'مرتجعات'), cell('money', 'net', 'صافي المبيعات'),
            cell('money', 'paid', 'المحصّل'), cell('money', 'due', 'المستحق')],
          rows: rows,
          kpis: [
            kpi('إجمالي مبيعات', M(D.grossSales), fmt(D.live) + ' فاتورة سارية في المدى'),
            kpi('مرتجعات', M(D.returnsTotal), fmt(D.returnsCount) + ' إشعار مرتجع بتاريخه في المدى'),
            kpi('صافي مبيعات', M(D.netSalesGross), 'إجمالي ناقص مرتجعات' +
              (D.vatNet ? ' · منه ضريبة صافية ' + M(D.vatNet) + '، ومن غير ضريبة ' + M(D.netSales) : '')),
            kpi('المحصّل', M(D.paid), 'مدفوع مطبق على فواتير المدى'),
            kpi('المستحق', M(D.due), 'لسه على العملاء من فواتير المدى')
          ],
          note: 'صافي المبيعات = إجمالي المبيعات ناقص مرتجعات الفترة (إشعارات المرتجع بتاريخها، زي قفل اليوم بالظبط — ' +
            'فصافي الفترة هنا يطابق مجموع صافي قفل اليوم لنفس البيانات). ' +
            (D.vatNet ? ('الصافي شامل ضريبة صافية ' + M(D.vatNet) + ' بتتورد مش إيراد؛ صافي المبيعات من غير ضريبة ' + M(D.netSales) + ' وهو أساس تقرير الربح. ') : '') +
            'المحصّل هو المدفوع المطبق على فواتير المدى بعد أي رد مرتجع، مش تحصيل نقدي بتاريخ الفترة — تحصيل اليوم بتاريخ الدفعة في شاشة قفل اليوم. ' +
            (D.cancelled ? ('في ' + fmt(D.cancelled) + ' فاتورة ملغية في المدى مش داخلة في الحساب. ') : '') +
            'المصدر: دفتر الفواتير الموحّد وإشعارات مرتجع الكاشير.',
          empty: emptyState('مفيش فواتير في المدى ده', 'من ' + arDate(D.range.from) + ' إلى ' + arDate(D.range.to) + ' مفيش أي فاتورة أو مرتجع مسجل. جرّب مدى أوسع أو اختار شهر فيه حركة.')
        };
      }
    },
    profit: {
      title: 'تقرير الربح',
      desc: 'صافي المبيعات (بعد المرتجعات، من غير ضريبة) ناقص تكلفة البضاعة، وبعدها المصروفات — شهر بشهر.',
      short: 'شهر بشهر',
      build: function (D) {
        var rows = D.months.map(function (m) {
          return { label: m.label, count: m.count, sales: m.sales, returns: m.returns, netSales: m.netSales,
            cost: m.cost, profit: m.profit, margin: m.margin, expenses: m.expenses, net: m.net };
        });
        return {
          title: 'تقرير الربح',
          desc: 'صافي المبيعات (بعد المرتجعات، من غير ضريبة) ناقص تكلفة البضاعة، وبعدها المصروفات — شهر بشهر.',
          cols: [cell('text', 'label', 'الشهر'), cell('int', 'count', 'فواتير'), cell('money', 'sales', 'إجمالي مبيعات'),
            cell('money', 'returns', 'مرتجعات'), cell('money', 'netSales', 'صافي مبيعات'),
            cell('cost', 'cost', 'تكلفة البضاعة'), cell('cost', 'profit', 'الربح الإجمالي'), cell('pct', 'margin', 'الهامش'),
            cell('money', 'expenses', 'المصاريف'), cell('cost', 'net', 'الصافي')],
          rows: rows,
          kpis: [
            kpi('إجمالي مبيعات', M(D.sales), 'من غير ضريبة، قبل المرتجعات'),
            kpi('مرتجعات', M(D.returnsNet), 'من غير ضريبة · ' + fmt(D.returnsCount) + ' إشعار'),
            kpi('صافي مبيعات', M(D.netSales), 'إجمالي ناقص مرتجعات، من غير ضريبة'),
            kpi('تكلفة البضاعة', C(D.cogsNet), 'بعد رجوع تكلفة المرتجع السليم'),
            kpi('الربح الإجمالي', C(D.profit), 'قبل المصروفات · هامش ' + P(D.margin))
          ],
          note: 'الصافي بعد المصروفات في المدى ' + C(D.profit - D.expTotal) + ' (بعد ' + M(D.expTotal) + ' مصاريف). ' +
            'المبيعات هنا من غير ضريبة القيمة المضافة والمرتجعات مخصومة بتاريخ إشعارها، وتكلفة المرتجع السليم راجعة من التكلفة (المفتوح/التالف تكلفته ما بترجعش). ' +
            'تكلفة البضاعة بتتحسب من تكلفة الأصناف المسجلة في المخزون × الكميات اللي في الفواتير' +
            (D.costCoverage == null ? '' : (' — اتطابقت ' + fmt(Math.round(D.costCoverage * 100)) + '٪ من سطور الفواتير')) +
            (D.unmatchedSales > 0 ? ('، وفي سطور مبيعاتها ' + M(D.unmatchedSales) + ' من غير تكلفة مسجلة (مش داخلة في التكلفة).') : '.') +
            ' المصاريف من دفتر المصروفات، ومسير الرواتب المعتمد بيتسجل فيه كمصروف واحد — فمفيش خصم مرتين.',
          empty: emptyState('مفيش مبيعات في المدى ده', 'الربح بيتحسب من الفواتير المسجلة. من ' + arDate(D.range.from) + ' إلى ' + arDate(D.range.to) + ' مفيش فواتير.')
        };
      }
    },
    expenses: {
      title: 'تقرير المصاريف',
      desc: 'كل بند مصروف في المدى: مستحق ولا مدفوع، وبأي طريقة دفع.',
      short: 'بنود ومستحقات',
      build: function (D) {
        var t = today();
        var rows = D.exp.map(function (x) {
          var st = !(x.amount > 0) ? 'من غير مبلغ' : (x.paid ? 'مدفوع' : (x.day < t ? 'متأخر' : 'مستحق'));
          var kind = x.recurring === 'month' ? 'كل شهر' : (x.recurring === 'year' ? 'كل سنة' : 'مرة واحدة');
          return { day: x.day, label: x.label, kind: kind, amount: x.amount, status: st, method: x.method || '—' };
        });
        return {
          title: 'تقرير المصاريف',
          desc: 'كل بند مصروف في المدى: مستحق ولا مدفوع، وبأي طريقة دفع.',
          cols: [cell('date', 'day', 'التاريخ'), cell('text', 'label', 'البند'), cell('text', 'kind', 'النوع'),
            cell('money', 'amount', 'المبلغ'), cell('tag', 'status', 'الحالة'), cell('text', 'method', 'طريقة الدفع')],
          rows: rows,
          kpis: [
            kpi('إجمالي المصاريف', M(D.expTotal), fmt(rows.length) + ' بند في المدى'),
            kpi('المدفوع', M(D.expPaid), 'اتسدد فعلاً'),
            kpi('المستحق', M(D.expDue), 'لسه متدفعش'),
            kpi('بنود من غير مبلغ', fmt(D.expNoAmount), 'محتاجة مبلغ عشان تدخل الحساب')
          ],
          note: 'المصاريف من دفتر المصروفات نفسه اللي لوحة المالك بتقراه. البنود اللي ملهاش مبلغ مش بتدخل الإجمالي لحد ما تحدد مبلغها.',
          empty: emptyState('مفيش مصاريف في المدى ده', 'من ' + arDate(D.range.from) + ' إلى ' + arDate(D.range.to) + ' مفيش بنود مصاريف. سجّل مصاريفك من شاشة «المصروفات».')
        };
      }
    },
    customers: {
      title: 'تقرير العملاء',
      desc: 'مبيعات كل عميل ومستحقاته وآخر فاتورة ليه في المدى.',
      short: 'مبيعات ومستحقات',
      build: function (D) {
        var by = {};
        function bucket(name) {
          return by[name] || (by[name] = { name: name, count: 0, sales: 0, returns: 0, netSales: 0, paid: 0, due: 0, last: '' });
        }
        D.inv.forEach(function (r) {
          if (r.status === 'ملغية') return;
          var b = bucket(r.cust);
          b.count++; b.sales += r.net; b.paid += r.paid; b.due += r.due;
          if (r.day > b.last) b.last = r.day;
        });
        (D.cns || []).forEach(function (c) { bucket(c.client).returns += c.net; });
        var rows = Object.keys(by).map(function (k) {
          var b = by[k];
          b.sales = r2(b.sales); b.returns = r2(b.returns); b.netSales = r2(b.sales - b.returns);
          b.paid = r2(b.paid); b.due = r2(b.due);
          return b;
        }).sort(function (a, b) { return b.netSales - a.netSales; });
        var top = rows.filter(function (r) { return r.count > 0; })[0] || null;
        return {
          title: 'تقرير العملاء',
          desc: 'مبيعات كل عميل ومستحقاته وآخر فاتورة ليه في المدى.',
          cols: [cell('text', 'name', 'العميل'), cell('int', 'count', 'فواتير'), cell('money', 'sales', 'إجمالي مبيعات'),
            cell('money', 'returns', 'مرتجعات'), cell('money', 'netSales', 'صافي مبيعات'),
            cell('money', 'paid', 'المحصّل'), cell('money', 'due', 'المستحق'), cell('date', 'last', 'آخر فاتورة')],
          rows: rows,
          kpis: [
            kpi('عدد العملاء', fmt(rows.length), 'لهم فواتير أو مرتجعات في المدى'),
            kpi('إجمالي مبيعات', M(D.sales), 'من غير ضريبة، قبل المرتجعات'),
            kpi('مرتجعات', M(D.returnsNet), 'من غير ضريبة'),
            kpi('صافي مبيعات', M(D.netSales), 'على كل العملاء، من غير ضريبة'),
            kpi('المستحق', M(D.due), 'فلوس لسه عند العملاء'),
            kpi('أعلى عميل', top ? esc(top.name) : '—', top ? 'صافي ' + M(top.netSales) : 'مفيش فواتير', true)
          ],
          note: 'التجميع باسم العميل اللي على الفاتورة، والمرتجعات (من غير ضريبة) بتاريخ إشعارها وباسم عميل الإشعار — عميل مرتجعه في المدى وفاتورته قبله بيظهر بصافي سالب للمدى. الفواتير من غير اسم بتتجمع تحت «بدون اسم» — عدّلها من شاشة الفواتير لو محتاج تفصيلها.',
          empty: emptyState('مفيش عملاء في المدى ده', 'مفيش فواتير في المدى، فمفيش عملاء يتجمعوا. جرّب مدى أوسع.')
        };
      }
    },
    inventory: {
      title: 'تقرير المخزون',
      desc: 'رصيد كل صنف وقيمته بالتكلفة وبسعر البيع — لحظة العرض.',
      short: 'لحظة العرض',
      build: function (D) {
        var rows = D.items.map(function (it) {
          var stock = num(it.stock), cost = num(it.cost), price = num(it.retail);
          return { label: it.label || it.sku, sku: it.sku || '—', stock: stock, cost: cost, price: price,
            stockValue: stock * cost, saleValue: stock * price };
        }).sort(function (a, b) { return b.stockValue - a.stockValue; });
        var stockValue = rows.reduce(function (a, r) { return a + r.stockValue; }, 0);
        var saleValue = rows.reduce(function (a, r) { return a + r.saleValue; }, 0);
        var zero = rows.filter(function (r) { return r.stock <= 0; }).length;
        return {
          title: 'تقرير المخزون',
          desc: 'رصيد كل صنف وقيمته بالتكلفة وبسعر البيع — لحظة العرض.',
          cols: [cell('text', 'label', 'الصنف'), cell('text', 'sku', 'الكود'), cell('int', 'stock', 'الرصيد'),
            cell('cost', 'cost', 'التكلفة'), cell('money', 'price', 'سعر البيع'), cell('cost', 'stockValue', 'قيمة المخزون'),
            cell('money', 'saleValue', 'قيمة البيع')],
          rows: rows,
          kpis: [
            kpi('عدد الأصناف', fmt(rows.length), 'مسجلة في المخزون'),
            kpi('قيمة المخزون', C(stockValue), 'بالرصيد × التكلفة'),
            kpi('قيمة البيع', M(saleValue), 'لو اتباع كله بسعر البيع'),
            kpi('أصناف رصيدها صفر', fmt(zero), 'محتاجة توريد')
          ],
          note: 'المخزون صورة لحظة العرض — مابيتأثرش بالمدى التاريخي، لأنه رصيد حالي مش حركة. التقارير التانية هي اللي بتتغير مع المدى.',
          empty: emptyState('مفيش أصناف في المخزون', 'ضيف أصنافك وتكلفتها من شاشة «المخزون» عشان التقرير يتحسب.')
        };
      }
    },
    payroll: {
      title: 'تقرير الرواتب',
      desc: 'مسيرات الرواتب في المدى: ثابت وعمولة وإضافات وخصومات وصافي.',
      short: 'مسيرات الشهر',
      build: function (D) {
        var rows = [];
        D.runs.forEach(function (run) {
          (run.rows || []).forEach(function (r) {
            rows.push({ label: monthLabel(run.month), name: r.name || 'موظف', role: r.role || '—',
              fixed: r.fixed, commission: r.commission, extras: r.extras, deductions: num(r.deductions) + num(r.advance),
              net: r.net, status: run.status || 'مسودة' });
          });
        });
        var t = { net: 0, fixed: 0, commission: 0, count: rows.length };
        rows.forEach(function (r) { t.net += num(r.net); t.fixed += num(r.fixed); t.commission += num(r.commission); });
        var est = D.payEst;
        var note = D.runs.length
          ? 'المسيرات المحسوبة والمعتمدة بس هي اللي بتظهر هنا. المسير المعتمد بيتسجل مصروف واحد في دفتر المصروفات، فمابيتحسبش مرتين.'
          : 'مفيش مسيرات رواتب محسوبة في المدى ده. اعمل المسير من شاشة «مسير الرواتب» عشان يظهر هنا وفي المصروفات.';
        if (est && !D.runs.length) note += ' التقديري للشهر الحالي من حساب المرتبات: ' + M(est.net) + ' على ' + fmt(est.people) + ' موظف (لسه مش مسير).';
        return {
          title: 'تقرير الرواتب',
          desc: 'مسيرات الرواتب في المدى: ثابت وعمولة وإضافات وخصومات وصافي.',
          cols: [cell('text', 'label', 'الشهر'), cell('text', 'name', 'الموظف'), cell('text', 'role', 'الوظيفة'),
            cell('money', 'fixed', 'الثابت'), cell('money', 'commission', 'العمولة'), cell('money', 'extras', 'الإضافات'),
            cell('money', 'deductions', 'الخصومات'), cell('money', 'net', 'الصافي'), cell('tag', 'status', 'المسير')],
          rows: rows,
          kpis: [
            kpi('موظفين في المسيرات', fmt(t.count), 'على ' + fmt(D.runs.length) + ' مسير'),
            kpi('صافي المسيرات', M(t.net), 'اللي اتعتمد واتحسب'),
            kpi('الثابت', M(t.fixed), 'مرتبات أساسية'),
            kpi('العمولات', M(t.commission), 'من الشغل المسجل')
          ],
          note: note,
          empty: emptyState('مفيش مسيرات رواتب في المدى ده', 'المدير المالي بيعمل المسير من شاشة «مسير الرواتب» — بعدها بيظهر هنا وفي المصروفات.')
        };
      }
    }
  };
  var REPORT_ORDER = ['sales', 'profit', 'expenses', 'customers', 'inventory', 'payroll'];

  /* ================= عرض الخلايا ================= */
  function toneOf(t) {
    if (t === 'مدفوع' || t === 'سارية' || t === 'معتمد' || t === 'إجمالي') return 'ok';
    if (t === 'متأخر' || t === 'ملغية') return 'bad';
    if (t === 'من غير مبلغ') return 'warn';
    return 'warn';
  }
  function cellHtml(col, row) {
    var v = row[col.k];
    if (col.type === 'date') return esc(arDate(v));
    if (col.type === 'money') return esc(M(v));
    if (col.type === 'cost') return esc(C(v));
    if (col.type === 'int') return esc(fmt(v));
    if (col.type === 'pct') return v == null ? '—' : esc(P(v));
    if (col.type === 'tag') return '<span class="tag ' + toneOf(String(v)) + '">' + esc(v) + '</span>';
    return esc(v == null || v === '' ? '—' : v);
  }
  function rowHtml(rep, row) {
    return '<tr>' + rep.cols.map(function (c) {
      var cls = (c.type === 'money' || c.type === 'cost' || c.type === 'int' || c.type === 'pct') ? 'num' : '';
      return '<td class="' + cls + '" data-l="' + esc(c.t) + '">' + cellHtml(c, row) + '</td>';
    }).join('') + '</tr>';
  }
  function tableHtml(rep) {
    return '<div class="tbl-wrap rc-tbl"><table class="qcards"><thead><tr>' +
      rep.cols.map(function (c) { return '<th>' + esc(c.t) + '</th>'; }).join('') +
      '</tr></thead><tbody>' + rep.rows.map(function (r) { return rowHtml(rep, r); }).join('') + '</tbody></table></div>';
  }

  /* ================= أرقام كروت الكتالوج ================= */
  function headline(key, D) {
    if (key === 'sales') return { v: M(D.netSalesGross), d: 'صافي بعد مرتجعات ' + M(D.returnsTotal) + ' · إجمالي ' + M(D.grossSales) + ' · محصّل ' + M(D.paid) + ' · مستحق ' + M(D.due) };
    if (key === 'profit') return { v: C(D.profit), d: 'ربح إجمالي · هامش ' + P(D.margin) };
    if (key === 'expenses') return { v: M(D.expTotal), d: fmt(D.exp.length) + ' بند · مستحق ' + M(D.expDue) };
    if (key === 'customers') {
      var names = {};
      D.inv.forEach(function (r) { if (r.status !== 'ملغية') names[r.cust] = 1; });
      return { v: fmt(Object.keys(names).length) + ' عميل', d: 'مستحق ' + M(D.due) };
    }
    if (key === 'inventory') {
      var sv = D.items.reduce(function (a, it) { return a + num(it.stock) * num(it.cost); }, 0);
      return { v: C(sv), d: fmt(D.items.length) + ' صنف · قيمة بالتكلفة' };
    }
    var net = 0, n = 0;
    D.runs.forEach(function (run) { net += num((run.totals || {}).net); n += (run.rows || []).length; });
    if (!D.runs.length) return { v: '—', d: 'مفيش مسير محسوب في المدى' };
    return { v: M(net), d: fmt(D.runs.length) + ' مسير · ' + fmt(n) + ' موظف' };
  }

  /* ================= الشاشة ================= */
  function rangeBar(R, D) {
    var chips = PRESETS.map(function (p) {
      return '<button type="button" class="rc-chip' + (R.preset === p.k ? ' on' : '') + '" data-rc="preset" data-k="' + p.k + '">' + esc(p.t) + '</button>';
    }).join('');
    var lockedChip = D.locked.length
      ? '<span class="chip red">' + fmt(D.locked.length) + ' شهر مقفول</span>'
      : '<span class="chip teal">مفيش فترات مقفولة في المدى</span>';
    return '<div class="panel rc-panel"><div class="rc-bar">' +
      '<div class="rc-chips">' + chips + '</div>' +
      '<div class="rc-dates">' +
        '<label><div class="fl">من تاريخ</div>' + window.QUI.dateField('rcFrom', { value: esc(arDate(R.from)), hint: 'تاريخ بداية المدى' }) + '</label>' +
        '<label><div class="fl">إلى تاريخ</div>' + window.QUI.dateField('rcTo', { value: esc(arDate(R.to)), hint: 'تاريخ نهاية المدى' }) + '</label>' +
        '<button class="btn" data-rc="apply" type="button">طبّق المدى</button>' +
      '</div></div>' +
      '<div class="rc-sum"><span>المدى: من <b>' + esc(arDate(R.from)) + '</b> إلى <b>' + esc(arDate(R.to)) + '</b> · ' + fmt(daysIn(R.from, R.to)) + ' يوم · ' + esc(R.label) + '</span>' + lockedChip + '</div>' +
      '</div>';
  }
  function lockBanner(D) {
    if (!D.locked.length) return '';
    var names = D.locked.map(function (x) { return esc(x.label); }).join(' · ');
    return '<div class="qm-note warn rc-lock"><b>' + names + ' مقفولة.</b> الشاشة دي قراءة بس، والقفل بيمنع تسجيل أي مستند جديد بتاريخ الشهر ده. الأرقام هنا بتتقرا من الدفاتر الحالية — لو اتغيّر مستند قبل التقفيل، الشهر المقفول هيفضل معلّم عشان يبان الفرق.</div>';
  }
  function catalog(D, sel) {
    return '<div class="rc-cats">' + REPORT_ORDER.map(function (k) {
      var rep = REPORTS[k], h = headline(k, D);
      return '<button type="button" class="rc-cat' + (k === sel ? ' on' : '') + '" data-rc="report" data-k="' + k + '">' +
        (k === sel ? '<span class="rc-onmark">معروض</span>' : '') +
        '<h3>' + esc(rep.title) + '</h3>' +
        '<p>' + esc(rep.desc) + '</p>' +
        '<b>' + h.v + '</b><span class="rc-sub">' + h.d + '</span></button>';
    }).join('') + '</div>';
  }
  function reportPanel(rep, R, g) {
    var body = rep.rows.length
      ? tableHtml(rep)
      : '<div class="empty"><h3>' + esc(rep.empty.title) + '</h3><p>' + esc(rep.empty.body) + '</p>' +
        '<div style="margin-top:14px"><button class="btn" type="button" data-rc="preset" data-k="year">وسّع المدى للسنة</button></div></div>';
    return '<div class="panel rc-report">' +
      '<div class="panel-head"><h2>' + esc(rep.title) + '</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(rep.rows.length) + ' صف</span>' +
      csvButton('btn sm primary', g) + '</div>' +
      '<div class="rc-kpis"><div class="kpis">' + rep.kpis.map(function (x) {
        return '<div class="kpi"><div class="k"><span class="mono">' + esc(x.k) + '</span></div>' +
          '<div class="v' + (x.text ? '' : ' num') + '">' + x.v + '</div><div class="d">' + esc(x.d) + '</div></div>';
      }).join('') + '</div></div>' +
      body +
      '<div class="rc-note"><div class="qm-note">' + esc(rep.note) + '</div></div></div>';
  }
  function historyPanel(D) {
    var t = { count: 0, sales: 0, returns: 0, netSales: 0, cost: 0, profit: 0, expenses: 0, net: 0 };
    var rows = D.months.map(function (m) {
      t.count += m.count; t.sales += m.sales; t.returns += m.returns; t.netSales += m.netSales;
      t.cost += m.cost; t.profit += m.profit; t.expenses += m.expenses; t.net += m.net;
      var st = m.locked
        ? '<span class="tag bad">مقفولة</span>' + (m.lockAt ? '<div style="font-size:10px;color:var(--dim);margin-top:3px">' + esc(arDate(m.lockAt)) + '</div>' : '')
        : '<span class="tag ok">مفتوحة</span>';
      return '<tr><td data-l="الشهر"><b>' + esc(m.label) + '</b></td><td data-l="الحالة">' + st + '</td>' +
        '<td class="num" data-l="فواتير">' + fmt(m.count) + '</td>' +
        '<td class="num" data-l="إجمالي مبيعات">' + esc(M(m.sales)) + '</td>' +
        '<td class="num" data-l="مرتجعات">' + esc(M(m.returns)) + '</td>' +
        '<td class="num" data-l="صافي مبيعات">' + esc(M(m.netSales)) + '</td>' +
        '<td class="num" data-l="التكلفة">' + esc(C(m.cost)) + '</td>' +
        '<td class="num" data-l="الربح">' + esc(C(m.profit)) + '</td>' +
        '<td class="num" data-l="المصاريف">' + esc(M(m.expenses)) + '</td>' +
        '<td class="num" data-l="الصافي">' + esc(C(m.net)) + '</td></tr>';
    }).join('');
    return '<div class="panel rc-hist"><div class="panel-head"><h2>المدى التاريخي</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(D.months.length) + ' شهر</span></div>' +
      '<div class="tbl-wrap rc-tbl"><table class="qcards"><thead><tr><th>الشهر</th><th>الحالة</th><th>فواتير</th><th>إجمالي مبيعات</th>' +
      '<th>مرتجعات</th><th>صافي مبيعات</th><th>التكلفة</th><th>الربح</th><th>المصاريف</th><th>الصافي</th></tr></thead><tbody>' + rows +
      '</tbody><tfoot><tr><td data-l="">الإجمالي</td><td data-l="الحالة">—</td><td class="num" data-l="فواتير">' + fmt(t.count) + '</td>' +
      '<td class="num" data-l="إجمالي مبيعات">' + esc(M(t.sales)) + '</td>' +
      '<td class="num" data-l="مرتجعات">' + esc(M(t.returns)) + '</td>' +
      '<td class="num" data-l="صافي مبيعات">' + esc(M(t.netSales)) + '</td>' +
      '<td class="num" data-l="التكلفة">' + esc(C(t.cost)) + '</td><td class="num" data-l="الربح">' + esc(C(t.profit)) + '</td>' +
      '<td class="num" data-l="المصاريف">' + esc(M(t.expenses)) + '</td>' +
      '<td class="num" data-l="الصافي">' + esc(C(t.net)) + '</td></tr></tfoot></table></div>' +
      '<div class="rc-note"><div class="qm-note">الشهور اللي في المدى بس، والمبيعات من غير ضريبة. صافي مبيعات الشهر = إجماليه ناقص مرتجعاته بتاريخ الإشعار، والصافي الأخير = الربح الإجمالي − المصروفات. الشهور المقفولة بتفضل معروضة بأرقام الدفاتر الحالية وعلامة «مقفولة» جنبها.</div></div></div>';
  }

  function view() {
    var R = currentRange();
    if (!R.ok) {
      return '<div id="rcpRoot"><div class="page-head"><div><h1>مركز التقارير</h1>' +
        '<div class="desc">ستة تقارير من دفاتر المحل، مدى تاريخي، وتصدير ملف.</div></div></div>' +
        '<div class="panel"><div class="empty"><h3>المدى مش مفهوم</h3><p>' + esc(R.msg) + '</p>' +
        '<div style="margin-top:14px"><button class="btn primary" type="button" data-rc="preset" data-k="month">رجّعني للشهر الحالي</button></div></div></div></div>';
    }
    var D = gather(R);
    var sel = REPORTS[ui().report] ? ui().report : 'sales';
    var hasData = D.inv.length || (D.cns && D.cns.length) || D.exp.length || D.items.length || D.runs.length;
    var rep = REPORTS[sel].build(D);
    var eg = exportGate();
    var head = '<div class="page-head"><div><h1>مركز التقارير</h1>' +
      '<div class="desc">ستة تقارير من دفاتر المحل نفسه — نفس أرقام لوحة المالك، مدى تختاره، وتصدير ملف بيفتح في إكسل.</div></div>' +
      '<div class="actions">' + csvButton('btn primary', eg) + '</div></div>' +
      (eg.ok ? '' : '<div class="qm-note warn" role="alert" style="margin:0 0 14px">' + esc(eg.msg) + '</div>');
    if (!hasData) {
      return '<div id="rcpRoot">' + head + rangeBar(R, D) +
        '<div class="panel" style="margin-top:14px"><div class="empty"><h3>مفيش بيانات في المدى ده</h3>' +
        '<p>من ' + esc(arDate(R.from)) + ' إلى ' + esc(arDate(R.to)) + ' مفيش فواتير ولا مصاريف ولا أصناف. سجّل حركة من شاشة الفواتير أو المصروفات، أو وسّع المدى.</p>' +
        '<div style="margin-top:14px"><button class="btn" type="button" data-rc="preset" data-k="year">وسّع المدى للسنة</button></div></div></div></div>';
    }
    return '<div id="rcpRoot">' + head + rangeBar(R, D) + lockBanner(D) + catalog(D, sel) + reportPanel(rep, R, eg) + historyPanel(D) + '</div>';
  }

  /* ================= تنسيق الشاشة ================= */
  function injectCss() {
    if (document.getElementById(CSSID)) return;
    var css = '' +
      '#rcpRoot .rc-panel{margin-bottom:14px}' +
      '#rcpRoot .rc-bar{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-end;padding:13px 14px 4px}' +
      '#rcpRoot .rc-chips{display:flex;flex-wrap:wrap;gap:6px}' +
      '#rcpRoot .rc-chip{height:30px;padding:0 12px;border-radius:999px;border:1px solid var(--line2);background:transparent;color:var(--muted);font:inherit;font-size:12px;cursor:pointer;transition:.15s}' +
      '#rcpRoot .rc-chip:hover{border-color:var(--gold);color:var(--text)}' +
      '#rcpRoot .rc-chip.on{background:rgba(216,183,120,.16);border-color:rgba(216,183,120,.5);color:var(--gold2);font-weight:700}' +
      '#rcpRoot .rc-dates{display:flex;gap:8px;align-items:flex-end;margin-right:auto}' +
      '#rcpRoot .rc-dates label{display:block}' +
      '#rcpRoot .rc-dates .input{height:36px;width:170px;font-size:13px}' +
      '#rcpRoot .rc-dates .btn{height:36px}' +
      '#rcpRoot .rc-sum{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:6px 14px 13px;font-size:12px;color:var(--muted)}' +
      '#rcpRoot .rc-sum b{color:var(--text);font-weight:600}' +
      '#rcpRoot .rc-lock{margin:0 0 14px;line-height:1.9}' +
      '#rcpRoot .rc-cats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin-bottom:14px}' +
      '#rcpRoot .rc-cat{min-width:0}' +
      '@media (max-width:1020px){#rcpRoot .rc-cats{grid-template-columns:repeat(2,minmax(0,1fr))}}' +
      '@media (max-width:600px){#rcpRoot .rc-cats{grid-template-columns:1fr}}' +
      '#rcpRoot .rc-cat{position:relative;text-align:right;font:inherit;color:var(--text);cursor:pointer;padding:12px 13px 13px;border-radius:var(--r);border:1px solid var(--line);background:linear-gradient(180deg,var(--panel2),var(--panel));transition:.15s}' +
      '#rcpRoot .rc-cat:hover{border-color:var(--line2);transform:translateY(-1px)}' +
      '#rcpRoot .rc-cat.on{border-color:rgba(216,183,120,.55);box-shadow:inset 0 0 0 1px rgba(216,183,120,.22)}' +
      '#rcpRoot .rc-cat h3{margin:0 0 5px;font-size:13.5px;font-weight:700}' +
      '#rcpRoot .rc-cat p{margin:0;font-size:11px;color:var(--dim);line-height:1.7;min-height:34px}' +
      '#rcpRoot .rc-cat b{display:block;margin-top:9px;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}' +
      '#rcpRoot .rc-cat .rc-sub{display:block;margin-top:2px;font-size:10.5px;color:var(--muted)}' +
      '#rcpRoot .rc-onmark{position:absolute;top:11px;left:11px;font-size:10px;color:var(--gold2);border:1px solid rgba(216,183,120,.45);border-radius:4px;padding:1px 6px}' +
      '#rcpRoot .rc-kpis{padding:12px 14px 0}' +
      '#rcpRoot .rc-kpis .kpis{margin-bottom:0;grid-template-columns:repeat(auto-fit,minmax(178px,1fr))}' +
      '#rcpRoot .rc-tbl{max-height:none;margin-top:12px}' +
      '#rcpRoot .rc-note{padding:11px 14px 13px;border-top:1px solid var(--line)}' +
      '#rcpRoot .rc-note .qm-note{font-size:11.5px}' +
      '#rcpRoot .rc-hist{margin-top:14px}' +
      '#rcpRoot .rc-report .empty{padding:34px 20px}' +
      '@media (max-width:760px){' +
        '#rcpRoot .rc-bar{padding:12px 12px 2px}' +
        '#rcpRoot .rc-dates{width:100%;margin-right:0;flex-wrap:wrap;gap:8px}' +
        '#rcpRoot .rc-dates label{flex:1 1 40%}' +
        '#rcpRoot .rc-dates .input{width:100%}' +
        '#rcpRoot .rc-dates .btn{flex:1 1 100%}' +
        '#rcpRoot .rc-cats{grid-template-columns:1fr}' +
        '#rcpRoot .rc-cat p{min-height:0}' +
        '#rcpRoot .rc-sum{font-size:11.5px}' +
        '#rcpRoot .rc-hist table.qcards tfoot{display:block}' +
        '#rcpRoot .rc-hist table.qcards tfoot tr{display:block;background:var(--panel2);border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:0 0 10px}' +
        '#rcpRoot .rc-hist table.qcards tfoot td{display:flex;align-items:baseline;gap:10px;border:0;padding:5px 0;white-space:normal;font-size:14.5px;background:transparent}' +
        '#rcpRoot .rc-hist table.qcards tfoot td::before{content:attr(data-l);color:var(--muted);font-size:13px;font-weight:600;min-width:74px}' +
        '#rcpRoot .rc-hist table.qcards tfoot td[data-l=""]{font-weight:800;font-size:15px;padding-bottom:8px}' +
        '#rcpRoot .rc-hist table.qcards tfoot td[data-l=""]::before{content:none}' +
      '}';
    var st = document.createElement('style');
    st.id = CSSID;
    st.appendChild(document.createTextNode(css));
    (document.head || document.documentElement).appendChild(st);
  }

  /* ================= CSV ================= */
  function csvValue(col, row) {
    var v = row[col.k];
    if (col.type === 'money' || col.type === 'cost') return String(r2(v));
    if (col.type === 'int') return String(Math.round(num(v)));
    if (col.type === 'pct') return v == null ? '' : String(r2(num(v) * 100));
    if (col.type === 'date') return arDate(v);
    return String(v == null ? '' : v);
  }
  function csvCell(v) {
    var s = String(v == null ? '' : v).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
    /* منع حقن صيغ CSV — بس الرقم الصرف السالب (صافي -40) رقم مش صيغة،
       ما يتحولش لنص بعلامة اقتباس في إكسل */
    if (typeof v !== 'number' && !/^-?\d+(\.\d+)?$/.test(s) &&
        (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s;
    if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function csvOf(rep) {
    /* مولّد النص نفسه مقفول على وهمي/تالف: مفيش مسار جانبي يطلّع CSV
       من بره زر التصدير (QReportsCenter.csv معروضة للخارج) */
    if (!exportGate().ok) return '';
    var lines = [rep.cols.map(function (c) { return csvCell(c.t); }).join(',')];
    rep.rows.forEach(function (r) {
      lines.push(rep.cols.map(function (c) { return csvCell(csvValue(c, r)); }).join(','));
    });
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }
  var CSV_NAMES = { sales: 'المبيعات', profit: 'الربح', expenses: 'المصاريف', customers: 'العملاء', inventory: 'المخزون', payroll: 'الرواتب' };
  function csvName(key, R) { return 'تقرير-' + (CSV_NAMES[key] || key) + '-' + R.from + '-' + R.to + '.csv'; }
  function download(name, text) {
    /* آخر خط دفاع قبل إنشاء Blob: أي مستدعي مستقبلي يعدي هنا برضه */
    if (!exportGate().ok) return false;
    try {
      var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = name;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (e) {} }, 0);
      return true;
    } catch (e) { return false; }
  }
  function toast(msg) {
    try { if (window.QUI && window.QUI.toast) { window.QUI.toast(msg); return; } } catch (e) {}
    try { alert(msg); } catch (e2) {}
  }

  /* ================= أحداث ================= */
  function repaint() {
    try { if (window.__qarar2 && window.__qarar2.go) { window.__qarar2.go(ROUTE); return; } } catch (e) {}
    var v = document.getElementById('view');
    if (v) v.innerHTML = view();
    try { window.QUI.bindDate('rcFrom'); window.QUI.bindDate('rcTo'); } catch (e) {}
  }
  function applyRange() {
    var f = document.getElementById('rcFrom'), t = document.getElementById('rcTo');
    var from = parseDate(f && f.value), to = parseDate(t && t.value);
    if (!from || !to) { toast('التاريخ مش مفهوم — اكتبه زي «1 ديسمبر 2026» أو «2026-12-01»'); return; }
    if (from > to) { var tmp = from; from = to; to = tmp; }
    setUi({ preset: 'custom', from: from, to: to });
    repaint();
  }
  function doExport() {
    /* القفل هنا قبل أي تجميع/تنزيل: النقر القسري على زر disabled أو
       استدعاء المعالج مباشرة ما يطلّعش ملف من بيانات وهمية/تالفة */
    var eg = exportGate();
    if (!eg.ok) { toast(eg.msg); return; }
    var R = currentRange();
    if (!R.ok) { toast(R.msg); return; }
    var D = gather(R);
    var sel = REPORTS[ui().report] ? ui().report : 'sales';
    var rep = REPORTS[sel].build(D);
    if (!rep.rows.length) { toast('مفيش صفوف تتصدّر في المدى ده'); return; }
    var ok = download(csvName(sel, R), csvOf(rep));
    toast(ok ? 'اتنزّل ' + rep.title + ' — ' + fmt(rep.rows.length) + ' صف' : 'التنزيل فشل — جرّب من متصفح تاني');
  }
  function onClick(e) {
    var root = document.getElementById('rcpRoot');
    if (!root) return;
    var el = e.target && e.target.closest ? e.target.closest('[data-rc]') : null;
    if (!el || !root.contains(el)) return;
    var act = el.getAttribute('data-rc');
    if (act === 'preset') { setUi({ preset: el.getAttribute('data-k'), from: '', to: '' }); repaint(); return; }
    if (act === 'report') { setUi({ report: el.getAttribute('data-k') }); repaint(); return; }
    if (act === 'apply') { applyRange(); return; }
    if (act === 'csv') { doExport(); return; }
  }
  function onKey(e) {
    if (!e || e.key !== 'Enter') return;
    var id = e.target && e.target.id;
    if (id !== 'rcFrom' && id !== 'rcTo') return;
    e.preventDefault();
    applyRange();
  }
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKey);

  /* ================= التسجيل ================= */
  function reg() {
    if (!window.QShell || !window.QShell.registerScreen) return false;
    window.QShell.registerScreen(ROUTE, {
      label: 'مركز التقارير',
      group: 'القرار',
      icon: 'analytics',
      render: function () { var h = view(); setTimeout(function () { try { window.QUI.bindDate('rcFrom'); window.QUI.bindDate('rcTo'); } catch (e) {} }, 0); return h; }
    });
    return true;
  }
  try { injectCss(); } catch (e) {}
  if (!reg()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reg);
    else setTimeout(reg, 300);
  }

  window.QReportsCenter = {
    route: ROUTE, render: view, view: view, data: gather, range: currentRange,
    build: function (key, D) { var r = REPORTS[key]; return r ? r.build(D) : null; },
    csv: csvOf, csvName: csvName, reports: REPORT_ORDER, ui: ui, setUi: setUi,
    exportGate: exportGate
  };
})();
