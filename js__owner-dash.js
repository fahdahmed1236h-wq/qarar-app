/* QARAR 2 — لوحة المالك التنفيذية (ملخص الصبح)
   ملف واحد، من غير أي مكتبة خارجية.
   بيقرا: data.v1 (عبر QD) · retail.invoices (فواتير الكاشير) · expenses.v1 · cashbox · backup.last
   بيكتب: owner.dash.v1 (تقدّم «ابدأ يومي» بس — مفيش أي كتابة في بيانات المحل)
   بيعرض: شاشة «لوحة المالك» + رابطها في القائمة الجانبية. */
(function () {
  'use strict';

  var ROUTE = 'owner-dash';
  var KV = 'owner.dash.v1';
  var STYLE_ID = 'odxStyle';

  /* ================= أدوات ================= */
  function kv(k, dflt) { try { var v = window.QStore && window.QStore.kv(k); return v == null ? dflt : v; } catch (e) { return dflt; } }
  function setKv(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(num(n))).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function pct(x, dec) {
    var v = num(x) * 100;
    var m = dec ? Math.round(v * 10) / 10 : Math.round(v);
    return m.toLocaleString('en-US') + '٪';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function plural(n, one, two, few, many) {
    n = Math.abs(Math.round(num(n)));
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return few;
    return many;
  }

  /* ================= تواريخ ================= */
  function today() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function dayOf(x) {
    if (!x) return '';
    var d;
    if (typeof x === 'string' && x.length === 10) d = new Date(x + 'T12:00:00');
    else d = new Date(x);
    if (!isFinite(d.getTime())) return '';
    try { return window.QDay.iso(d); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function isoAdd(iso, n) {
    var d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return dayOf(d);
  }
  function daysBetween(a, b) {
    if (!a || !b) return 0;
    var t1 = new Date(a + 'T12:00:00').getTime(), t2 = new Date(b + 'T12:00:00').getTime();
    if (!isFinite(t1) || !isFinite(t2)) return 0;
    return Math.round((t2 - t1) / 86400000);
  }
  function sameDayLastMonth(iso) {
    var d = new Date(iso + 'T12:00:00'), y = d.getFullYear(), m = d.getMonth();
    var py = m === 0 ? y - 1 : y, pm = m === 0 ? 11 : m - 1;
    var last = new Date(py, pm + 1, 0).getDate();
    return py + '-' + p2(pm + 1) + '-' + p2(Math.min(d.getDate(), last));
  }
  function arDate(iso) { try { return window.QAr.date(iso) || '—'; } catch (e) { return iso || '—'; } }
  function arShort(iso) {
    var t = String(arDate(iso)).split(' ');
    return t.length > 2 ? t[0] + ' ' + t[1] : String(arDate(iso));
  }
  function weekday(iso) { try { return window.QAr.weekday(iso) || ''; } catch (e) { return ''; } }

  /* ================= الصلاحيات ================= */
  function canMoney() { try { return !window.QSec || !window.QSec.can || window.QSec.can('money'); } catch (e) { return true; } }
  function M(v) { if (v == null) return '—'; return canMoney() ? money(v) : '•••'; }
  function P(v, dec) { return canMoney() ? pct(v, dec) : '•••'; }

  /* ================= مصادر البيانات ================= */
  /* الفواتير الحقيقية من الكاشير لو موجودة، وإلا دفتر الطلبات — مصدر واحد، مفيش جمع بينهم */
  /* مصدر واحد للفواتير: QInvoices.all() — بيضم فواتير الكاشير وفواتير الوحدة مع بعض */
  function salesSource(orders) {
    var inv = [];
    try { inv = (window.QInvoices && window.QInvoices.all) ? (window.QInvoices.all() || []) : []; } catch (e) { inv = []; }
    var rows = [];
    if (inv.length) {
      inv.forEach(function (it) {
        if (!it || it.status === 'ملغية') return;
        var day = (window.QInvoices && window.QInvoices.dayOf) ? window.QInvoices.dayOf(it) : dayOf(it.date || it.at || ''); /* يوم محلي مش قصّ UTC (Origin) */
        if (!day) return;
        var c = null;
        try { c = window.QInvoices.calc(it); } catch (e) { c = null; }
        var total = c ? c.total : num(it.total);
        var tax = c ? c.tax : num(it.vat);
        var due = c ? c.due : 0;
        /* تكلفة البند متجمّدة وقت إنشاء الفاتورة. الفواتير القديمة اللي اتكتبت قبل ما نخزّن
           التكلفة مفيهاش الرقم — بنعلّمها «مش متاح» بدل ما نحسبها صفر ونطلع ربح ١٠٠٪. */
        var costMissing = false;
        var cost = (it.lines || []).reduce(function (a, l) {
          if (!l || l.cost == null || l.cost === '') { costMissing = true; return a; }
          return a + num(l.cost);
        }, 0);
        var sales = Math.max(0, total - tax);
        rows.push({ day: day, sales: sales, cost: cost, costKnown: !costMissing, credit: due > 0 ? sales : 0,
          branch: it.branch || '', client: (it.customer && it.customer.name) || '', no: it.no || '' });
      });
      return { kind: 'invoices', label: 'الفواتير', rows: rows };
    }
    (orders || []).forEach(function (o) {
      if (!o) return;
      var day = dayOf(o.date);
      if (!day) return;
      var total = num(o.total);
      rows.push({ day: day, sales: total, cost: num(o.cost), credit: o.status === 'مدفوع' ? 0 : total,
        branch: o.branch || '', client: o.customer || '', no: o.id || '' });
    });
    return { kind: 'orders', label: 'دفتر الطلبات', rows: rows };
  }

  /* مبيعات كل فرع من مفتاحه الخاص — عشان «فرع نازل» تشتغل من غير ما نلمس إجمالي اليوم.
     التطبيق بيخزّن كل فرع تحت retail.invoices@<id>، والفواتير نفسها مش بتحمل اسم الفرع. */
  function branchSalesRows() {
    var out = [];
    try {
      if (!window.QBranch || !window.QBranch.branches) return out;
      var bs = window.QBranch.branches() || [];
      if (bs.length < 2) return out;
      var allowAll = !window.QSec || !window.QSec.can || window.QSec.can('otherBranches');
      var act = window.QBranch.active ? window.QBranch.active() : '';
      if (!act) return out;
      bs.forEach(function (b) {
        if (!b || !b.id) return;
        if (b.id !== act && !allowAll) return;
        var doc = kv('retail.invoices@' + b.id, null);
        var list = (doc && doc.items) ? doc.items : [];
        if (!list.length && b.id === act) {
          try { list = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : []; } catch (e) { list = []; }
        }
        list.forEach(function (it) {
          var day = dayOf(it && it.at);
          if (!day) return;
          out.push({ branch: b.name || b.id, day: day, sales: Math.max(0, num(it.total) - num(it.vat)) });
        });
      });
    } catch (e) {}
    return out;
  }

  function expenseRows() {
    var d = kv('expenses.v1', null);
    return (d && d.items) ? d.items.filter(function (x) { return x; }) : [];
  }

  /* بوابة كفاية البيانات: «مفيش قرار مستعجل / المخزون مش ناقص» ما تتقالش إلا ببيانات تكفي للحكم.
     بنمرر نفس مصدر مبيعات الشاشة (فواتير أو طلبات) صراحة — مفيش إعادة حساب ولا مصدر تاني. */
  function gateOf(D, srcRows, cash) {
    var input = { items: (D && D.items) || [], suppliers: (D && D.suppliers) || [],
      salesRows: (srcRows || []).map(function (r) { return { date: r.day, total: r.sales }; }),
      demo: !!(D && D.demo), corrupt: !!(D && D.corrupt) };
    var cashOpt = cash && cash.known
      ? { amount: cash.amount, known: true, confirmed: true, source: 'ledger' }
      : { known: false };
    try { if (window.QDataGate) return window.QDataGate.evaluate(input, { cash: cashOpt }); } catch (e) {}
    var ok = input.items.length > 0 && input.salesRows.length > 0;
    return { level: ok ? 'usable' : 'insufficient', canJudge: ok, canRecommend: false, missing: [],
      headline: 'البيانات الحالية مش كفاية لحكم موثوق', detail: '',
      nextStep: 'سجّل أصنافك بالتكلفة والسعر والكمية، وسجّل مبيعات حديثة من الكاشير.' };
  }
  function gateBanner(S) {
    try { if (window.QDataGate && S.gate) return window.QDataGate.banner(S.gate); } catch (e) {}
    return '';
  }

  function cashState() {
    try {
      var cb = window.QCashbox && window.QCashbox.load ? window.QCashbox.load() : null;
      if (cb && (cb.moves || []).length) {
        return { known: true, amount: Math.round(window.QCashbox.drawer(cb)), note: 'من حركات الخزنة المسجلة' };
      }
    } catch (e) {}
    return { known: false, amount: 0, note: 'الخزنة مفيهاش حركات مسجلة' };
  }

  function backupInfo() {
    try {
      var b = window.QBackup && window.QBackup.last ? window.QBackup.last() : null;
      if (!b || !b.at) return null;
      var d = dayOf(b.at);
      return { at: b.at, day: d, age: daysBetween(d, today()) };
    } catch (e) { return null; }
  }

  /* ================= بناء الأرقام ================= */
  function build() {
    var D = null;
    try { D = window.QD.load() || {}; } catch (e) { D = {}; }
    var items = D.items || [], orders = D.orders || [], customers = D.customers || [];
    var src = salesSource(orders);
    var t = today(), y = isoAdd(t, -1), lm = sameDayLastMonth(t), mk = t.slice(0, 7);

    /* يوم → مبيعات وتكلفة وآجل وعدد فواتير */
    var days = {}, branchRows = [];
    src.rows.forEach(function (r) {
      var d = days[r.day] || (days[r.day] = { sales: 0, cost: 0, credit: 0, count: 0, costUnknown: 0 });
      d.sales += r.sales; d.cost += r.cost; d.credit += r.credit; d.count += 1;
      if (r.costKnown === false) d.costUnknown += 1;
      if (r.branch) branchRows.push(r);
    });

    if (!branchRows.length) branchRows = branchSalesRows();

    var exps = expenseRows();
    var expByDay = {};
    exps.forEach(function (x) {
      var d = dayOf(x.due);
      if (!d) return;
      expByDay[d] = (expByDay[d] || 0) + num(x.amount);
    });

    function stats(day) {
      var d = days[day] || { sales: 0, cost: 0, credit: 0, count: 0 };
      var e = expByDay[day] || 0;
      var unk = d.costUnknown || 0;
      return { day: day, sales: d.sales, cost: unk ? null : d.cost, costKnown: !unk, costUnknown: unk,
        profit: unk ? null : d.sales - d.cost, credit: d.credit,
        expenses: e, net: d.sales - e, count: d.count };
    }

    /* الشهر الحالي */
    var mSales = 0, mCost = 0, mCredit = 0, mCount = 0, mCostUnknown = 0;
    Object.keys(days).forEach(function (d) {
      if (d.slice(0, 7) !== mk) return;
      mSales += days[d].sales; mCost += days[d].cost; mCredit += days[d].credit; mCount += days[d].count;
      if (days[d].costUnknown) mCostUnknown += days[d].costUnknown;
    });
    var mExpenses = exps.reduce(function (a, x) {
      return String(dayOf(x.due)).slice(0, 7) === mk ? a + num(x.amount) : a;
    }, 0);

    /* آخر 30 يوم */
    var trend = [];
    for (var i = 29; i >= 0; i--) {
      var day = isoAdd(t, -i);
      var s = stats(day);
      trend.push({ day: day, sales: s.sales, profit: s.profit });
    }

    /* المخزون */
    var stockValue = 0;
    items.forEach(function (it) { stockValue += num(it.stock) * num(it.cost); });
    var cost30 = trend.reduce(function (a, p) { var d = days[p.day]; return a + (d ? d.cost : 0); }, 0);

    /* متوسط مصروف اليوم في آخر 30 يوم (بنود مستحقة) */
    var burn = 0, burnDays = 0;
    for (var j = 0; j < 30; j++) {
      var dd = isoAdd(t, -j);
      var v = expByDay[dd] || 0;
      if (v > 0) { burn += v; burnDays += 1; }
    }
    var avgDailyExpense = burnDays ? burn / 30 : 0;
    var cash = cashState();

    var S = {
      t: t, y: y, lm: lm, mk: mk,
      sourceLabel: src.label, sourceKind: src.kind,
      today: stats(t), yesterday: stats(y), lastMonth: stats(lm),
      month: { sales: mSales, cost: mCostUnknown ? null : mCost, costKnown: !mCostUnknown, costUnknown: mCostUnknown,
        profit: mCostUnknown ? null : mSales - mCost, credit: mCredit, count: mCount, expenses: mExpenses, net: mSales - mExpenses },
      trend: trend, cost30: cost30,
      stockValue: stockValue, items: items, customers: customers, orders: orders,
      avgDailyExpense: avgDailyExpense, cash: cash, backup: backupInfo(),
      hasData: src.rows.length > 0 || items.length > 0
    };

    S.health = {
      margin: (mSales > 0 && !mCostUnknown) ? (mSales - mCost) / mSales : null,
      creditRatio: mSales > 0 ? mCredit / mSales : null,
      turns: (stockValue > 0 && cost30 > 0) ? cost30 / stockValue : null,
      coverDays: (stockValue > 0 && cost30 > 0) ? stockValue / (cost30 / 30) : null,
      cashDays: (cash.known && avgDailyExpense > 0) ? cash.amount / avgDailyExpense : null
    };
    S.gate = gateOf(D, src.rows, cash);
    S.decisions = decisions(S, branchRows);
    return S;
  }

  /* ================= أهم 5 قرارات ================= */
  function decisions(S, branchRows) {
    var out = [];
    var t = S.t;

    /* 1) صنف خلص أو هيخلص قبل التوريد */
    var risky = (S.items || []).map(function (it) {
      var stock = num(it.stock), daily = num(it.daily), lead = num(it.lead), days = num(it.days);
      var cover = daily > 0 ? stock / daily : (stock > 0 ? 999 : 0);
      var margin = Math.max(0, num(it.price) - num(it.cost));
      var lost = stock <= 0 ? daily * margin * Math.max(1, lead) : (cover < lead ? (lead - cover) * daily * margin : 0);
      return { it: it, stock: stock, daily: daily, lead: lead, cover: cover, lost: lost, out: stock <= 0 };
    }).filter(function (r) { return r.out || (r.daily > 0 && r.cover < r.lead); })
      .sort(function (a, b) { return b.lost - a.lost; });

    if (risky.length) {
      var r0 = risky[0];
      out.push({
        key: 'stock', tone: r0.out ? 'bad' : 'warn', weight: 70 + Math.min(25, r0.lost / 100),
        tag: r0.out ? 'خلص من الرف' : 'هيخلص قبل التوريد',
        title: (r0.out ? '«' + esc(r0.it.name) + '» خلص' : '«' + esc(r0.it.name) + '» هيخلص في ' + fmt(Math.max(0, Math.floor(r0.cover))) + ' يوم'),
        detail: (r0.out
          ? 'المخزون صفر وبيتباع ' + fmt(r0.daily) + ' في اليوم. كل يوم من غير طلب = مبيعات ضايعة.'
          : 'المتبقي ' + fmt(r0.stock) + ' وبيتباع ' + fmt(r0.daily) + ' في اليوم، والتوريد من «' + esc(r0.it.supplier || 'المورد') + '» بياخد ' + fmt(r0.lead) + ' يوم.'),
        money: canMoney() ? 'مبيعات ضايعة تقديرية ' + money(r0.lost) : '',
        cta: 'افتح المخزون', route: 'stock'
      });
      if (risky.length > 1) {
        var rest = risky.length - 1;
        out.push({
          key: 'stock2', tone: 'warn', weight: 20,
          tag: 'باقي النواقص',
          title: fmt(rest) + ' ' + plural(rest, 'صنف تاني', 'صنفين تانيين', 'أصناف تانية', 'صنف تاني') + ' محتاجة طلب',
          detail: risky.slice(1, 4).map(function (x) { return esc(x.it.name); }).join(' · ') + (rest > 3 ? ' وغيرهم' : ''),
          money: '', cta: 'شوف القائمة', route: 'stock'
        });
      }
    }

    /* 2) عميل متأخر كبير */
    var byCust = {};
    (S.orders || []).forEach(function (o) {
      if (!o || o.status === 'مدفوع') return;
      var due = o.due ? dayOf(o.due) : '';
      if (!due || due >= t) return;
      var k = o.customer || 'بدون اسم';
      var c = byCust[k] || (byCust[k] = { name: k, amount: 0, count: 0, oldest: due });
      c.amount += num(o.total); c.count += 1;
      if (due < c.oldest) c.oldest = due;
    });
    var cust = Object.keys(byCust).map(function (k) { return byCust[k]; })
      .sort(function (a, b) { return b.amount - a.amount; })[0];
    if (!cust) {
      (S.customers || []).forEach(function (c) {
        if (num(c.due) <= 0) return;
        if (!cust || num(c.due) > cust.amount) cust = { name: c.name, amount: num(c.due), count: 0, oldest: '' };
      });
    }
    if (cust && cust.amount > 0) {
      var age = cust.oldest ? daysBetween(cust.oldest, t) : 0;
      out.push({
        key: 'due', tone: age >= 30 ? 'bad' : 'warn', weight: 65 + Math.min(25, cust.amount / 200),
        tag: age >= 30 ? 'متأخر' : 'مستحق',
        title: 'تحصيل ' + (canMoney() ? money(cust.amount) : '•••') + ' من «' + esc(cust.name) + '»',
        detail: (cust.count > 1 ? fmt(cust.count) + ' ' + plural(cust.count, 'فاتورة', 'فاتورتين', 'فواتير', 'فاتورة') + '، ' : '') +
          (age > 0 ? 'أقدمها من ' + fmt(age) + ' يوم' + (age >= 30 ? ' — عدّت الشهر' : '') : 'مستحق من غير تاريخ استحقاق'),
        money: '', cta: 'افتح العملاء', route: 'customers'
      });
    }

    /* 3) فرع نازل */
    if (branchRows.length) {
      var byB = {};
      branchRows.forEach(function (r) {
        var diff = daysBetween(r.day, t);
        if (diff < 0 || diff > 13) return;
        var b = byB[r.branch] || (byB[r.branch] = { name: r.branch, last: 0, prev: 0 });
        if (diff <= 6) b.last += r.sales; else b.prev += r.sales;
      });
      var drop = Object.keys(byB).map(function (k) { return byB[k]; })
        .filter(function (b) { return b.prev > 0 && b.last < b.prev * 0.85; })
        .sort(function (a, b) { return (b.prev - b.last) - (a.prev - a.last); })[0];
      if (drop) {
        out.push({
          key: 'branch', tone: 'warn', weight: 58 + Math.min(20, (drop.prev - drop.last) / 200),
          tag: 'فرع نازل',
          title: '«' + esc(drop.name) + '» نزل ' + pct((drop.prev - drop.last) / drop.prev) + ' في آخر أسبوع',
          detail: 'آخر 7 أيام ' + M(drop.last) + ' مقابل ' + M(drop.prev) + ' في الـ7 اللي قبلهم — ناقص ' + M(drop.prev - drop.last),
          money: '', cta: 'افتح الفروع', route: 'branches'
        });
      }
    }

    /* 4) مصروف غير معتاد */
    var todayExp = (expenseRows() || []).filter(function (x) { return dayOf(x.due) === t && num(x.amount) > 0; })
      .sort(function (a, b) { return num(b.amount) - num(a.amount); })[0];
    if (todayExp) {
      var amt = num(todayExp.amount);
      var limit = Math.max(300, S.avgDailyExpense * 2);
      if (amt > limit) {
        out.push({
          key: 'expense', tone: 'warn', weight: 50 + Math.min(20, amt / 300),
          tag: 'مصروف غير معتاد',
          title: '«' + esc(todayExp.label || 'بند') + '» بـ ' + M(amt) + ' النهاردة',
          detail: S.avgDailyExpense > 0
            ? 'متوسط مصروف اليوم في آخر 30 يوم ' + M(S.avgDailyExpense) + ' — البند ده ' + pct(amt / Math.max(1, S.avgDailyExpense)) + ' من المتوسط'
            : 'مفيش مصاريف مسجلة قبل كده، فمفيش متوسط تقارن بيه',
          money: '', cta: 'افتح المصروفات', route: 'expenses'
        });
      }
    }

    /* 5) نسخة احتياطية قديمة — بتتشال خالص لو المزامنة شغالة (البيانات على السحابة) */
    var syncOn = false;
    try { syncOn = !!(window.QSync && window.QSync.state && window.QSync.state().on); } catch (e) {}
    var b = S.backup;
    if (!syncOn && (!b || b.age >= 7)) {
      out.push({
        key: 'backup', tone: b ? 'warn' : 'bad', weight: b ? 40 + Math.min(15, b.age / 3) : 55,
        tag: 'نسخة احتياطية',
        title: b ? 'آخر نسخة احتياطية من ' + fmt(b.age) + ' يوم' : 'مفيش نسخة احتياطية على الجهاز',
        detail: b
          ? 'الشغل محفوظ على الجهاز، والمزامنة اختيارية (بيتا) لو فعّلتها. عطل واحد أو مسح للمتصفح من غير نسخة أو مزامنة = الشغل يضيع — اعمل نسخة.'
          : 'مفيش نسخة احتياطية ولا مزامنة شغالة. اعمل نسخة النهاردة، أو شغّل المزامنة من شاشة المزامنة.',
        money: '', cta: 'اعمل نسخة', route: 'backup'
      });
    }

    out.sort(function (a, b) { return b.weight - a.weight; });
    return out.slice(0, 5);
  }

  /* ================= رسم الاتجاه (SVG يدوي) ================= */
  function chartSVG(S, width) {
    var moneyOK = canMoney();
    var w = Math.max(280, Math.round(width || 720));
    var H = w < 480 ? 172 : 208;
    var padT = 14, padB = 28, padR = moneyOK ? 64 : 14, padL = 12;
    var innerW = Math.max(60, w - padL - padR), innerH = H - padT - padB;
    var tr = S.trend || [], n = tr.length;
    var max = 0;
    tr.forEach(function (p) { max = Math.max(max, p.sales, moneyOK ? p.profit : 0); });
    if (!(max > 0)) max = 1;

    function X(i) { return padL + (n <= 1 ? innerW / 2 : (i * innerW) / (n - 1)); }
    function Y(v) { return padT + innerH - (Math.max(0, v) / max) * innerH; }

    var parts = [];
    parts.push('<svg class="odx-svg" viewBox="0 0 ' + w + ' ' + H + '" width="100%" height="' + H + '" role="img" aria-label="اتجاه المبيعات والربح في آخر 30 يوم">');
    parts.push('<defs><linearGradient id="odxGrad" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0%" stop-color="var(--gold)" stop-opacity=".28"/>' +
      '<stop offset="100%" stop-color="var(--gold)" stop-opacity="0"/></linearGradient></defs>');

    /* خطوط الشبكة + أرقام المحور */
    for (var g = 0; g <= 4; g++) {
      var val = (max / 4) * g, yy = Y(val);
      parts.push('<line class="odx-grid" x1="' + padL + '" y1="' + yy.toFixed(1) + '" x2="' + (padL + innerW) + '" y2="' + yy.toFixed(1) + '"/>');
      if (moneyOK) {
        parts.push('<text class="odx-axis" x="' + (padL + innerW + 10) + '" y="' + (yy + 3.5).toFixed(1) + '" text-anchor="start">' + fmt(val) + '</text>');
      }
    }

    /* منطقة المبيعات */
    var area = 'M' + X(0).toFixed(1) + ',' + Y(tr[0] ? tr[0].sales : 0).toFixed(1);
    for (var i = 1; i < n; i++) area += ' L' + X(i).toFixed(1) + ',' + Y(tr[i].sales).toFixed(1);
    area += ' L' + X(n - 1).toFixed(1) + ',' + (padT + innerH) + ' L' + X(0).toFixed(1) + ',' + (padT + innerH) + ' Z';
    parts.push('<path class="odx-area" d="' + area + '"/>');

    /* خط المبيعات */
    var line = '';
    for (var k = 0; k < n; k++) line += (k ? ' L' : 'M') + X(k).toFixed(1) + ',' + Y(tr[k].sales).toFixed(1);
    parts.push('<path class="odx-line" d="' + line + '"/>');

    /* خط الربح */
    if (moneyOK) {
      var pl = '';
      for (var q = 0; q < n; q++) pl += (q ? ' L' : 'M') + X(q).toFixed(1) + ',' + Y(tr[q].profit).toFixed(1);
      parts.push('<path class="odx-profit" d="' + pl + '"/>');
    }

    /* نقاط + تلميح عند المرور */
    tr.forEach(function (p, idx) {
      parts.push('<circle class="odx-dot" cx="' + X(idx).toFixed(1) + '" cy="' + Y(p.sales).toFixed(1) + '" r="' + (idx === n - 1 ? 4 : 2.2) + '">' +
        '<title>' + esc(arDate(p.day)) + ' — مبيعات ' + (moneyOK ? money(p.sales) : '•••') +
        (moneyOK ? ' · ربح ' + money(p.profit) : '') + '</title></circle>');
    });

    /* تواريخ المحور */
    var step = w < 420 ? 10 : (w < 640 ? 6 : 5);
    tr.forEach(function (p, idx) {
      if (idx % step !== 0 && idx !== n - 1) return;
      var anchor = idx === 0 ? 'start' : (idx === n - 1 ? 'end' : 'middle');
      parts.push('<text class="odx-axis" x="' + X(idx).toFixed(1) + '" y="' + (H - 8) + '" text-anchor="' + anchor + '">' + esc(arShort(p.day)) + '</text>');
    });

    parts.push('</svg>');
    return parts.join('');
  }

  /* ================= الشاشة ================= */
  function kpiCard(label, value, detail, neg) {
    return '<div class="kpi">' +
      '<div class="k"><span class="mono">' + label + '</span></div>' +
      '<div class="v num' + (neg ? ' odx-neg' : '') + '">' + value + '</div>' +
      '<div class="d">' + detail + '</div></div>';
  }

  /* صفوف المقارنة: النهارده / امبارح / نفس اليوم من الشهر اللي فات */
  function cmpData(S) {
    var t = S.today;
    return [
      { label: 'المبيعات', kind: 'money', cur: t.sales, prev: S.yesterday.sales, lm: S.lastMonth.sales, goodUp: true },
      { label: 'الربح', kind: 'money', cur: t.profit, prev: S.yesterday.profit, lm: S.lastMonth.profit, goodUp: true },
      { label: 'المصاريف', kind: 'money', cur: t.expenses, prev: S.yesterday.expenses, lm: S.lastMonth.expenses, goodUp: false },
      { label: 'الصافي', kind: 'money', cur: t.net, prev: S.yesterday.net, lm: S.lastMonth.net, goodUp: true },
      { label: 'عدد الفواتير', kind: 'count', cur: t.count, prev: S.yesterday.count, lm: S.lastMonth.count, goodUp: true }
    ];
  }

  /* الفرق: نسبة لو الأساس كبير، ومبلغ صريح لو النسبة هتبقى مضللة */
  function deltaOf(cur, prev, goodUp, kind) {
    var show = kind === 'count' ? fmt : M;
    if (!prev && !cur) return { txt: '—', cls: '' };
    if (!prev) return { txt: 'جديد', cls: '' };
    var d = (cur - prev) / Math.abs(prev);
    var up = d > 0.005, down = d < -0.005;
    if (!up && !down) return { txt: 'ثابت', cls: '' };
    var good = goodUp ? up : down;
    var txt = Math.abs(d) > 1.5 ? show(Math.abs(cur - prev)) : pct(Math.abs(d), true);
    return { txt: (up ? '▲ ' : '▼ ') + txt, cls: good ? 'odx-up' : 'odx-down' };
  }

  function cmpTable(S) {
    var rows = cmpData(S).map(function (r) {
      var show = r.kind === 'count' ? fmt : M;
      var a = deltaOf(r.cur, r.prev, r.goodUp, r.kind), b = deltaOf(r.cur, r.lm, r.goodUp, r.kind);
      return '<tr>' +
        '<td><b>' + r.label + '</b></td>' +
        '<td class="num">' + show(r.cur) + '</td>' +
        '<td class="num">' + show(r.prev) + '</td>' +
        '<td class="num ' + a.cls + '">' + a.txt + '</td>' +
        '<td class="num">' + show(r.lm) + '</td>' +
        '<td class="num ' + b.cls + '">' + b.txt + '</td>' +
        '</tr>';
    }).join('');
    return '<table class="odx-table q-numrtl">' +
      '<thead><tr><th>البند</th><th>النهارده</th><th>امبارح</th><th>الفرق</th><th>الشهر اللي فات</th><th>الفرق</th></tr></thead>' +
      '<tbody>' + rows + '</tbody></table>';
  }

  /* نفس الجدول كروت على الموبايل — قراءة أسرع من ستة أعمدة مضغوطة */
  function cmpCards(S) {
    return '<div class="odx-cm">' + cmpData(S).map(function (r) {
      var show = r.kind === 'count' ? fmt : M;
      var a = deltaOf(r.cur, r.prev, r.goodUp, r.kind), b = deltaOf(r.cur, r.lm, r.goodUp, r.kind);
      return '<div class="odx-cm-card">' +
        '<div class="odx-cm-top"><span>' + r.label + '</span><b>' + show(r.cur) + '</b></div>' +
        '<div class="odx-cm-row"><span>امبارح</span><b>' + show(r.prev) + '</b><em class="' + a.cls + '">' + a.txt + '</em></div>' +
        '<div class="odx-cm-row"><span>نفس اليوم من الشهر اللي فات</span><b>' + show(r.lm) + '</b><em class="' + b.cls + '">' + b.txt + '</em></div>' +
        '</div>';
    }).join('') + '</div>';
  }

  function decisionsHtml(S) {
    var list = S.decisions || [];
    if (!list.length) {
      if (S.gate && !S.gate.canJudge) {
        return '<div class="panel">' +
          '<div class="panel-head"><h2>أهم 5 حاجات محتاجة قرار</h2></div>' +
          '<div class="odx-empty"><b>مش قادرين نقول «مفيش قرار مستعجل» لسه</b>' +
          '<div>' + esc(S.gate.headline) + (S.gate.nextStep ? ' — ' + esc(S.gate.nextStep) : '') +
          ' غياب التنبيه هنا معناه نقص بيانات، مش إن المحل متوازن.</div></div></div>';
      }
      return '<div class="panel">' +
        '<div class="panel-head"><h2>أهم 5 حاجات محتاجة قرار</h2></div>' +
        '<div class="odx-empty"><b>مفيش قرار مستعجل النهاردة</b>' +
        '<div>على البيانات المسجلة الكافية للحكم: مفيش نقص مخزون ظاهر ولا تحصيل متأخر ولا فرع نازل. راجع تاني بعد نص اليوم.</div></div></div>';
    }
    var rows = list.map(function (d, i) {
      return '<div class="odx-dec-row">' +
        '<div class="odx-dec-n">' + fmt(i + 1) + '</div>' +
        '<div class="odx-dec-b">' +
        '<div class="odx-dec-t">' + d.title + ' <span class="tag ' + (d.tone === 'bad' ? 'bad' : 'warn') + '">' + esc(d.tag) + '</span></div>' +
        '<div class="odx-dec-d">' + d.detail + '</div>' +
        (d.money ? '<div class="odx-dec-m">' + d.money + '</div>' : '') +
        '</div>' +
        '<button class="btn sm" data-odx-go="' + esc(d.route) + '">' + esc(d.cta) + '</button>' +
        '</div>';
    }).join('');
    return '<div class="panel">' +
      '<div class="panel-head"><h2>أهم 5 حاجات محتاجة قرار</h2><div class="spacer"></div>' +
      '<span class="chip">مرتبة بالأهمية</span></div>' +
      '<div class="odx-dec">' + rows + '</div></div>';
  }

  function healthHtml(S) {
    var h = S.health || {};
    var cashTxt = h.cashDays == null ? '—' : fmt(h.cashDays);
    var cashDetail = S.cash.known
      ? (h.cashDays == null
        ? 'الخزنة ' + M(S.cash.amount) + ' · مفيش مصاريف مسجلة تحسب بيها'
        : 'الخزنة ' + M(S.cash.amount) + ' · متوسط مصروف اليوم ' + M(S.avgDailyExpense))
      : 'الخزنة مفيهاش حركات مسجلة — سجّل حركة عشان الرقم يتحسب';
    return '<div class="odx-kpis odx-kpis-4">' +
      kpiCard('هامش الربح', h.margin == null ? '—' : P(h.margin, true),
        h.margin == null
          ? ((S.month && S.month.costUnknown) ? 'تكلفة ' + fmt(S.month.costUnknown) + ' فاتورة مش متسجلة — الهامش مش متاح' : 'مفيش مبيعات الشهر ده')
          : 'الشهر: ربح ' + M(S.month.profit) + ' من مبيعات ' + M(S.month.sales)) +
      kpiCard('نسبة الآجل', h.creditRatio == null ? '—' : P(h.creditRatio, true),
        h.creditRatio == null ? 'مفيش مبيعات الشهر ده' : 'آجل ' + M(S.month.credit) + ' من مبيعات الشهر') +
      kpiCard('دوران المخزون', h.turns == null ? '—' : (Math.round(h.turns * 100) / 100).toLocaleString('en-US') + ' مرة/شهر',
        h.turns == null ? ((S.items || []).length ? 'مش محسوب — محتاج مخزون بتكلفة معروفة ومبيعات آخر 30 يوم' : 'مفيش مخزون مسجل')
          : 'المخزون يكفي ' + fmt(h.coverDays) + ' يوم بمعدل البيع · قيمته ' + M(S.stockValue)) +
      kpiCard('أيام الكاش', cashTxt + (h.cashDays == null ? '' : ' يوم'), cashDetail) +
      '</div>';
  }

  function chartHtml(S) {
    var tr = S.trend || [];
    var total = tr.reduce(function (a, p) { return a + p.sales; }, 0);
    var best = tr.slice().sort(function (a, b) { return b.sales - a.sales; })[0];
    var noData = !(total > 0);
    var legend = '<div class="odx-legend">' +
      '<span><i class="odx-l1"></i>مبيعات</span>' +
      (canMoney() ? '<span><i class="odx-l2"></i>ربح</span>' : '') +
      '</div>';
    if (noData) {
      return '<div class="panel">' +
        '<div class="panel-head"><h2>اتجاه آخر 30 يوم</h2></div>' +
        '<div class="odx-empty"><b>مفيش مبيعات مسجلة في آخر 30 يوم</b>' +
        '<div>أول ما تسجل أول فاتورة من الكاشير، الخط بيرسم هنا لوحده.</div>' +
        '<div style="margin-top:10px"><button class="btn sm primary" data-odx-go="cashier">افتح الكاشير</button></div></div></div>';
    }
    return '<div class="panel">' +
      '<div class="panel-head"><h2>اتجاه آخر 30 يوم</h2><div class="spacer"></div>' + legend + '</div>' +
      '<div class="odx-chart" id="odxChart">' + chartSVG(S, 720) + '</div>' +
      '<div class="odx-chart-foot">' +
      '<div><span>إجمالي 30 يوم</span><b>' + M(total) + '</b></div>' +
      '<div><span>متوسط اليوم</span><b>' + M(total / 30) + '</b></div>' +
      '<div><span>أفضل يوم</span><b>' + esc(arDate(best.day)) + ' · ' + M(best.sales) + '</b></div>' +
      '</div></div>';
  }

  function view(S) {
    var t = S.today;
    var head = '<div class="page-head"><div>' +
      '<h1>لوحة المالك</h1>' +
      '<div class="desc">' + esc(weekday(S.t)) + ' ' + esc(arDate(S.t)) + ' — ملخص الصبح في شاشة واحدة. المصدر: ' + esc(S.sourceLabel) + '.</div>' +
      '</div><div class="actions">' +
      '<button class="btn primary" id="odxStart">ابدأ يومي</button>' +
      '<button class="btn ghost" id="odxRefresh">حدّث</button>' +
      '</div></div>';

    if (!S.hasData) {
      return '<div class="odx">' + head +
        '<div class="panel"><div class="odx-empty">' +
        '<b>لسه مفيش بيانات</b>' +
        '<div>اللوحة بتتحسب من شغلك الحقيقي: فواتير الكاشير، الأصناف، المصروفات. ابدأ بأول صنف أو أول فاتورة وهيتملى لوحدها.</div>' +
        '<div style="margin-top:12px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
        '<button class="btn sm primary" data-odx-go="cashier">افتح الكاشير</button>' +
        '<button class="btn sm" data-odx-go="stock">ضيف أصناف</button>' +
        '<button class="btn sm" data-odx-go="expenses">سجّل مصروف</button>' +
        '</div></div></div></div>';
    }

    var kpis = '<div class="odx-kpis odx-kpis-5">' +
      kpiCard((window.QInvoices && window.QInvoices.stats && window.QInvoices.stats().tax > 0 ? 'مبيعات النهارده (قبل الضريبة)' : 'مبيعات النهارده'), M(t.sales), 'امبارح ' + M(S.yesterday.sales)) +
      kpiCard('ربح النهارده', t.profit == null ? '—' : M(t.profit),
        t.profit == null ? 'تكلفة ' + fmt(t.costUnknown) + ' فاتورة مش متسجلة — الربح مش متاح'
          : (t.sales > 0 ? 'هامش ' + P(t.profit / t.sales, true) : 'مفيش مبيعات لسه'), t.profit != null && t.profit < 0) +
      kpiCard('مصاريف النهارده', M(t.expenses), t.expenses > 0 ? 'بنود مستحقة النهارده' : 'مفيش بند مستحق النهارده') +
      kpiCard('صافي النهارده', M(t.net), 'مبيعات ناقص مصاريف', t.net < 0) +
      kpiCard('عدد الفواتير', fmt(t.count), 'كل الشاشات (كاشير + فواتير) · امبارح ' + fmt(S.yesterday.count)) +
      '</div>';

    var table = '<div class="panel odx-tbl">' +
      '<div class="panel-head"><h2>النهارده مقابل امبارح والشهر اللي فات</h2><div class="spacer"></div>' +
      '<span class="tag">الشهر اللي فات = ' + esc(arShort(S.lm)) + '</span></div>' +
      '<div class="tbl-wrap odx-wide">' + cmpTable(S) + '</div>' +
      '<div class="odx-narrow">' + cmpCards(S) + '</div></div>';

    var foot = '<div class="odx-foot">الأرقام بتتحسب من ' + esc(S.sourceLabel) +
      ' + المصروفات المسجلة + الخزنة. مفيش تقديرات مخترعة — أي رقم مش معروف بيظهر «—» مع السبب.</div>';

    return '<div class="odx">' + head + gateBanner(S) + kpis + table + decisionsHtml(S) + healthHtml(S) + chartHtml(S) + foot + '</div>';
  }

  /* ================= «ابدأ يومي» ================= */
  function stepsFor(S) {
    var lowN = (S.decisions || []).filter(function (d) { return d.key === 'stock'; }).length;
    var due = (S.decisions || []).filter(function (d) { return d.key === 'due'; })[0];
    return [
      { id: 'shift', t: 'افتح وردية الكاشير', d: 'من غير وردية مفتوحة الدرج مالوش رقم متوقع في آخر اليوم.', route: 'cashier', cta: 'افتح الكاشير' },
      { id: 'stock', t: 'راجع النواقص واطلب', d: lowN ? 'فيه صنف أو أكتر محتاج طلب النهاردة.' : (S.gate && S.gate.canJudge ? 'المخزون مش ناقص على البيانات المسجلة — نظرة سريعة وبس.' : 'لسه مش قادرين نحكم على النواقص — كمّل بيانات الأصناف والمبيعات وبعدين راجع.'), route: 'stock', cta: 'افتح المخزون' },
      { id: 'collect', t: 'حصّل من العملاء', d: due ? 'أهم تحصيل مستني: ' + due.title + '.' : ((S.customers || []).length || (S.orders || []).length ? 'مفيش تحصيل متأخر ظاهر في المسجل النهاردة.' : 'مفيش عملاء أو طلبات آجلة مسجلة نحكم منها على التحصيل — سجّل الآجل أول بأول.'), route: 'customers', cta: 'افتح العملاء' },
      { id: 'expenses', t: 'سجّل مصاريف النهاردة', d: S.today.expenses > 0 ? 'مصاريف النهاردة ' + M(S.today.expenses) + ' — راجعها قبل قفل اليوم.' : 'مفيش بند مستحق النهاردة، بس سجّل أي مصروف دفعته كاش.', route: 'expenses', cta: 'افتح المصاريف' },
      { id: 'close', t: 'اقفل اليوم', d: 'قفل اليوم بيطلع الفرق في الدرج ويقفل الورديات المفتوحة.', route: 'dayclose', cta: 'افتح قفل اليوم' }
    ];
  }

  function startDay() {
    var gen = acctGen; /* لو الحساب اتبدل والنافذة مفتوحة، ضغطة خطوة ما تكتبش تقدم A في B */
    var S = LAST || build();
    var prog = kv(KV, null);
    if (!prog || prog.date !== S.t) prog = { date: S.t, opened: {} };
    var steps = stepsFor(S);
    var body = '<div class="odx-steps">' + steps.map(function (s, i) {
      var done = !!(prog.opened && prog.opened[s.id]);
      return '<div class="odx-step">' +
        '<div class="odx-dec-n">' + fmt(i + 1) + '</div>' +
        '<div><b>' + esc(s.t) + '</b><span>' + esc(s.d) + '</span></div>' +
        '<button class="btn sm' + (i === 0 ? ' primary' : '') + '" data-step="' + s.id + '" data-route="' + s.route + '">' +
        (done ? 'اتفتحت · افتح تاني' : esc(s.cta)) + '</button>' +
        '</div>';
    }).join('') + '</div>' +
      '<div class="odx-foot" style="margin-top:12px">الخطوات بتتعلّم «اتفتحت» لما تفتحها — مفيش خطوة بتتقفل لوحدها عشان مفيش نجاح كداب.</div>';

    window.QUI.modal({
      title: 'ابدأ يومي',
      sub: arDate(S.t) + ' — ' + fmt(steps.length) + ' خطوات بالترتيب',
      body: body, okText: 'تمام', cancelText: 'بعدين',
      onMount: function (h, api) {
        h.querySelectorAll('[data-step]').forEach(function (b) {
          b.onclick = function () {
            if (gen !== acctGen) { api.close(); return; }
            var id = b.getAttribute('data-step'), r = b.getAttribute('data-route');
            var p = kv(KV, null) || { date: S.t, opened: {} };
            if (p.date !== S.t) p = { date: S.t, opened: {} };
            p.opened = p.opened || {}; p.opened[id] = true;
            setKv(KV, p);
            api.close();
            go(r);
          };
        });
      }
    });
  }

  /* ================= تنقّل ================= */
  function go(r) {
    if (!r) return;
    try { if (window.QShell && window.QShell.go) return window.QShell.go(r); } catch (e) {}
    try { if (window.__qarar2 && window.__qarar2.go) return window.__qarar2.go(r); } catch (e) {}
  }

  var LAST = null, acctGen = 0;

  /* تبديل الحساب: لقطة اللوحة بتاعة الحساب اللي فات تتمسح فورًا، فـ startDay
     لو اتنادى قبل أول رسم بعد التبديل يبني من بيانات الحساب الحالي بس —
     مش خطوات «ابدأ يومي» فيها أهم تحصيل بتاع الحساب اللي فات. صفر كتابة هنا. */
  try {
    window.addEventListener('qarar:account', function () { acctGen++; LAST = null; });
  } catch (e) {}

  function paintChart(S) {
    var host = document.getElementById('odxChart');
    if (!host) return;
    var w = host.clientWidth || 720;
    host.innerHTML = chartSVG(S, w - 24);
  }

  function bind(S) {
    var st = document.getElementById('odxStart');
    if (st) st.onclick = function () { startDay(); };
    var rf = document.getElementById('odxRefresh');
    if (rf) rf.onclick = function () { render(); try { window.QUI.toast('اللوحة اتحدّثت'); } catch (e) {} };
    paintChart(S);
  }

  /* ================= القائمة الجانبية ================= */
  var NAV_ICON = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">' +
    '<path d="M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-4H4zM14 7h6V4h-6z"/></svg>';
  var NAV_CHEV = '<svg class="ic gchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

  function markActive() {
    var host = document.getElementById('navList');
    if (!host) return;
    host.querySelectorAll('.nav-item').forEach(function (n) {
      n.classList.toggle('active', n.getAttribute('data-go') === ROUTE);
    });
  }

  /* ================= الرسم ================= */
  function render() {
    var v = document.getElementById('view');
    if (!v) return;
    try { if (window.QUI && window.QUI.closeAll) window.QUI.closeAll(); } catch (e) {}
    var S = build();
    LAST = S;
    v.innerHTML = view(S);
    try { v.setAttribute('data-sec', 'reports'); } catch (e) {}
    var crumb = document.getElementById('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>لوحة المالك</b>';
    bind(S);
    markActive();
    window.scrollTo(0, 0);
  }

  /* ================= الستايل (متغطّي جوه .odx — مفيش لمس لستايل التطبيق) ================= */
  var CSS = [
    '.odx{--odx-gap:14px}',
    '.odx .odx-kpis{display:grid;gap:12px;margin-bottom:14px}',
    '.odx .odx-kpis-5{grid-template-columns:repeat(5,minmax(0,1fr))}',
    '.odx .odx-kpis-4{grid-template-columns:repeat(4,minmax(0,1fr))}',
    '.odx .odx-kpis .kpi{min-width:0}',
    '.odx .odx-kpis-5 .kpi .v{font-size:24px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.odx .odx-kpis-4 .kpi .v{font-size:26px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
    '.odx .odx-kpis .kpi .d{font-size:11px;line-height:1.7}',
    '.odx .odx-kpis .kpi .v{text-align:right}',
    '.odx .odx-kpis .kpi .d{text-align:right}',
    '.odx .odx-neg{color:var(--red)}',
    '@media (max-width:1180px){.odx .odx-kpis-5{grid-template-columns:repeat(3,minmax(0,1fr))}.odx .odx-kpis-4{grid-template-columns:repeat(2,minmax(0,1fr))}}',
    '@media (max-width:600px){.odx .odx-kpis-5,.odx .odx-kpis-4{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.odx .odx-kpis-5 .kpi .v,.odx .odx-kpis-4 .kpi .v{font-size:20px}.odx .odx-kpis-5>.kpi:last-child{grid-column:1/-1}}',
    '.odx .panel{margin-bottom:14px}',
    '.odx .panel:last-child{margin-bottom:0}',
    '.odx .panel-head .chip{height:24px;font-size:11.5px}',
    '.odx-up{color:var(--green);font-weight:700}',
    '.odx-down{color:var(--red);font-weight:700}',
    '.odx .odx-tbl .odx-table{width:100%;border-collapse:collapse;font-size:12.5px}',
    '.odx .odx-tbl .odx-table thead th{text-align:right;padding:9px 10px}',
    '.odx .odx-tbl .odx-table tbody td{padding:10px;border-bottom:1px solid var(--line);white-space:nowrap}',
    '.odx .odx-tbl .odx-table tbody tr:last-child td{border-bottom:0}',
    '.odx .odx-tbl .odx-table tbody td:first-child{white-space:normal}',
    '@media (min-width:601px) and (max-width:900px){.odx .odx-tbl .odx-table{font-size:11.5px}.odx .odx-tbl .odx-table thead th,.odx .odx-tbl .odx-table tbody td{padding:8px 6px}}',
    '.odx .qSearchBar,.odx .qSearchEmpty{display:none}',
    '.odx .odx-narrow{display:none}',
    '@media (max-width:600px){.odx .odx-wide{display:none}.odx .odx-narrow{display:block}}',
    '.odx .odx-cm{display:flex;flex-direction:column;gap:10px;padding:12px}',
    '.odx .odx-cm-card{border:1px solid var(--line);border-radius:12px;padding:10px 12px;background:var(--surface)}',
    '.odx .odx-cm-top{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding-bottom:8px;border-bottom:1px solid var(--line)}',
    '.odx .odx-cm-top span{font-size:12.5px;font-weight:700;color:var(--text)}',
    '.odx .odx-cm-top b{font-size:17px;font-weight:800;white-space:nowrap}',
    '.odx .odx-cm-row{display:flex;align-items:baseline;gap:8px;padding-top:7px;font-size:11.5px;color:var(--text-2)}',
    '.odx .odx-cm-row b{font-size:12.5px;color:var(--text);font-weight:700;margin-right:auto;white-space:nowrap}',
    '.odx .odx-cm-row em{font-style:normal;font-size:11.5px;white-space:nowrap;min-width:52px;text-align:left}',
    '.odx .odx-dec{display:flex;flex-direction:column}',
    '.odx .odx-dec-row{display:grid;grid-template-columns:30px minmax(0,1fr) auto;gap:12px;align-items:start;padding:13px 16px;border-top:1px solid var(--line)}',
    '.odx .odx-dec-row:first-child{border-top:0}',
    '.odx .odx-dec-n{width:26px;height:26px;border-radius:8px;display:grid;place-items:center;font-weight:800;font-size:12.5px;background:var(--surface-2);color:var(--text-2);border:1px solid var(--line);flex:0 0 auto}',
    '.odx .odx-dec-t{font-weight:700;font-size:14px;line-height:1.65;display:flex;gap:8px;align-items:center;flex-wrap:wrap}',
    '.odx .odx-dec-d{font-size:12.5px;color:var(--text-2);margin-top:4px;line-height:1.85}',
    '.odx .odx-dec-m{font-size:12px;color:var(--gold);margin-top:5px;font-weight:700}',
    '@media (max-width:600px){.odx .odx-dec-row{grid-template-columns:26px minmax(0,1fr);padding:12px}.odx .odx-dec-row .btn{grid-column:1/-1;width:100%}}',
    '.odx .odx-empty{padding:26px 18px;text-align:center;color:var(--text-2);font-size:13px;line-height:1.9}',
    '.odx .odx-empty b{display:block;font-size:15px;color:var(--text);margin-bottom:6px}',
    '.odx .odx-chart{padding:12px 12px 0;min-width:0}',
    '.odx .odx-svg{display:block;width:100%;height:auto;overflow:visible;direction:ltr}',
    '.odx .odx-grid{stroke:var(--line);stroke-width:1;stroke-dasharray:3 5}',
    '.odx .odx-axis{fill:var(--text-3);font-size:10.5px;font-family:var(--mono)}',
    '.odx .odx-area{fill:url(#odxGrad)}',
    '.odx .odx-line{fill:none;stroke:var(--gold);stroke-width:2.2;stroke-linejoin:round;stroke-linecap:round}',
    '.odx .odx-profit{fill:none;stroke:var(--secondary);stroke-width:1.7;stroke-dasharray:5 4;opacity:.95}',
    '.odx .odx-dot{fill:var(--gold);stroke:var(--panel);stroke-width:1}',
    '.odx .odx-legend{display:flex;gap:14px;font-size:11.5px;color:var(--text-2);align-items:center}',
    '.odx .odx-legend i{display:inline-block;width:12px;height:3px;border-radius:2px;margin-left:6px;vertical-align:middle}',
    '.odx .odx-l1{background:var(--gold)}',
    '.odx .odx-l2{background:var(--secondary)}',
    '.odx .odx-chart-foot{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:12px 16px 14px;border-top:1px solid var(--line);margin-top:10px}',
    '.odx .odx-chart-foot span{font-size:11.5px;color:var(--text-2)}',
    '.odx .odx-chart-foot b{display:block;font-size:13.5px;color:var(--text);margin-top:3px;font-weight:700}',
    '@media (max-width:600px){.odx .odx-chart-foot{grid-template-columns:1fr;gap:8px}}',
    '.odx .odx-foot{margin-top:12px;font-size:11.5px;color:var(--text-3);line-height:1.9}',
    '.odx-steps{display:flex;flex-direction:column;gap:8px}',
    '.odx-step{display:grid;grid-template-columns:26px minmax(0,1fr) auto;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-radius:10px}',
    '.odx-step b{font-size:13px}',
    '.odx-step span{display:block;font-size:11.5px;color:var(--text-2);margin-top:2px;line-height:1.7}',
    '@media (max-width:600px){.odx-step{grid-template-columns:24px minmax(0,1fr)}.odx-step .btn{grid-column:1/-1;width:100%}}'
  ].join('\n');

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var s = document.createElement('style');
    s.id = STYLE_ID;
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* ================= الأحداث ================= */
  function wire() {
    if (window.__odxWired) return;
    window.__odxWired = 1;

    /* رابط القائمة الجانبية — كابتشر عشان مسكّكش راوتر التطبيق */
    document.addEventListener('click', function (ev) {
      var el = ev.target && ev.target.closest ? ev.target.closest('[data-odx-nav]') : null;
      if (!el) return;
      ev.preventDefault();
      ev.stopPropagation();
      render();
    }, true);

    document.addEventListener('keydown', function (ev) {
      var el = document.activeElement;
      if (!el || !el.hasAttribute || !el.hasAttribute('data-odx-nav')) return;
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      ev.preventDefault();
      render();
    });

    /* أزرار الشاشة (قرارات + حالات فاضية) */
    document.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-odx-go]') : null;
      if (!b) return;
      ev.preventDefault();
      ev.stopPropagation();
      go(b.getAttribute('data-odx-go'));
    });

    var rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        if (document.getElementById('odxChart') && LAST) paintChart(LAST);
      }, 160);
    });
  }

  function boot() {
    try { injectStyle(); } catch (e) {}
    wire();
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, {
          label: 'لوحة المالك',
          group: 'لوحة المالك',
          icon: 'hub',
          render: render
        });
      }
    } catch (e) {}
  }

  /* واجهة للاختبار والتصحيح */
  window.QOwnerDash = {
    render: render, build: build, view: function () { return view(build()); }, route: ROUTE,
    startDay: startDay, chart: function (w) { return chartSVG(build(), w || 720); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
