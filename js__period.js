/* QARAR 2 — قفل الفترة: بعد تقفيل شهر مفيش مستند بتاريخه بيتسجل، ولقطة أرقامه بتتحفظ. */
(function () {
  var KEY = 'periods';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function today() { return window.QDay.iso(); }
  /* يوم محلي بتوقيت الجهاز (Origin QDay.local): تاريخ-بس يفضل زي ما هو،
     وtimestamp بيتحوّل ليوم الجهاز — بيع 12:30 بالليل ما يتحسبش على امبارح UTC.
     مساعد محلي لأن QDay.local مش موجودة في store المرشح الحالي. */
  function dayLocal(v) {
    if (v == null || v === '') return '';
    try { if (window.QDay && window.QDay.local) return window.QDay.local(v) || ''; } catch (e) {}
    var s = String(v).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var d = new Date(v);
    if (!isFinite(d.getTime())) return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
    try { return window.QDay.iso(d); } catch (e2) {
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }
  }

  function monthKey(iso) { return String(iso || today()).slice(0, 7); }
  function monthLabel(m) {
    var parts = String(m).split('-'), M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
    return M[(+parts[1]) - 1] + ' ' + parts[0];
  }
  function monthRange(m) {
    var y = +String(m).slice(0, 4), mo = +String(m).slice(5, 7);
    return { from: m + '-01', to: window.QDay.iso(new Date(y, mo, 0)) };
  }
  /* وقت الإدخال الفعلي + علامة ساعة: لو ساعة الجهاز رجعت لورا بنسجلها */
  var WM = 'qarar2.clock.wm';
  function nowStamp() {
    var now = Date.now(), wm = 0;
    try { wm = +(localStorage.getItem(WM) || 0); } catch (e) {}
    var suspect = !!(wm && now < wm - 120000);
    if (!suspect) { try { localStorage.setItem(WM, String(now)); } catch (e) {} }
    return { iso: new Date(now).toISOString(), suspect: suspect, watermark: wm };
  }
  function suspectDocs() {
    var n = 0;
    try { var p = window.QPurchasing && window.QPurchasing.load(); if (p) n += p.invoices.filter(function (x) { return x.clockSuspect; }).length + p.payments.filter(function (y) { return y.clockSuspect; }).length; } catch (e) {}
    return n;
  }
  function load() { var p = null; try { p = window.QStore.kv(KEY); } catch (e) {} return p && p.periods ? p : { periods: [] }; }
  function save(p) { try { window.QStore.setKv(KEY, p); } catch (e) {} return p; }

  function locked(iso) {
    var d = String(iso || today()).slice(0, 10), p = load();
    return p.periods.filter(function (x) { return !x.reopened && d >= x.from && d <= x.to; })[0] || null;
  }
  function guardDate(iso, what) {
    var L = locked(iso);
    if (!L) return { ok: true };
    return { ok: false, msg: 'الفترة ' + monthLabel(L.month) + ' مقفولة — ' + (what || 'المستند ده') + ' بتاريخ جوه فترة مقفولة. افتح الفترة الأول من «قفل الفترات».' };
  }

  function snapshot(m) {
    var r = monthRange(m), out = { month: m, from: r.from, to: r.to, at: new Date().toISOString(),
      cash: 0, invoices: 0, payments: 0, invoicesValue: 0, paymentsValue: 0, orders: 0, sales: 0, payable: 0 };
    try {
      var cb = window.QCashbox && window.QCashbox.load();
      if (cb) out.cash = (cb.moves || []).filter(function (x) { var d = dayLocal(x.ts); return d >= r.from && d <= r.to; }).length;
    } catch (e) {}
    try {
      var p = window.QPurchasing && window.QPurchasing.load();
      if (p) {
        var inv = p.invoices.filter(function (x) { return x.issued >= r.from && x.issued <= r.to && !x.cancelled; });
        out.invoices = inv.length;
        out.invoicesValue = inv.reduce(function (a, x) { return a + x.amount; }, 0);
        var pay = p.payments.filter(function (y) { var d = dayLocal(y.ts); return d >= r.from && d <= r.to && !y.cancelled; });
        out.payments = pay.length;
        out.paymentsValue = pay.reduce(function (a, y) { return a + y.amount; }, 0);
        out.payable = p.suppliers.reduce(function (a, s) { return a + window.QPurchasing.debtOf(p, s.id); }, 0);
      }
    } catch (e) {}
    try {
      var D = window.QD && window.QD.load();
      if (D) {
        var ords = (D.orders || []).filter(function (o) { var d = dayLocal(o.date || o.at || ''); return d >= r.from && d <= r.to; });
        out.orders = ords.length;
        out.sales = ords.reduce(function (a, o) { return a + (o.total || 0); }, 0);
      }
    } catch (e) {}
    return out;
  }

  function closePeriod(m) {
    var p = load();
    if (p.periods.some(function (x) { return x.month === m && !x.reopened; })) return { ok: false, msg: 'الفترة دي مقفولة خلاص' };
    if (m > monthKey(today())) return { ok: false, msg: 'مينفعش تقفل شهر لسه ماجاش' };
    var snap = snapshot(m);
    p.periods.unshift({ month: m, from: snap.from, to: snap.to, at: snap.at, reopened: false, snap: snap });
    save(p);
    if (window.QSec) window.QSec.audit('قفل فترة ' + monthLabel(m), { module: 'periods', detail: 'فواتير ' + fmt(snap.invoices) + ' · حركات خزنة ' + fmt(snap.cash) + ' · مبيعات ' + money(snap.sales) });
    return { ok: true, snap: snap };
  }
  function reopen(m, reason) {
    var p = load(), hit = p.periods.filter(function (x) { return x.month === m && !x.reopened; })[0];
    if (!hit) return { ok: false, msg: 'الفترة مش مقفولة' };
    hit.reopened = true; hit.reopenAt = new Date().toISOString(); hit.reopenReason = String(reason || '');
    save(p);
    if (window.QSec) window.QSec.audit('فتح فترة ' + monthLabel(m) + (reason ? ' — ' + reason : ''), { module: 'periods' });
    return { ok: true };
  }
  function months(n) {
    var out = [], d = new Date();
    for (var i = 0; i < (n || 6); i++) {
      var dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push(dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2));
    }
    return out;
  }
  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v));
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }

  function view() {
    var p = load(), cur = monthKey(today()), curSnap = snapshot(cur);
    var openList = p.periods.filter(function (x) { return !x.reopened; });
    var rows = months(6).map(function (m) {
      var L = openList.filter(function (x) { return x.month === m; })[0];
      var s = L ? L.snap : snapshot(m);
      var isCur = m === cur;
      return '<tr><td style="white-space:nowrap"><b>' + esc(monthLabel(m)) + '</b>' + (isCur ? ' <span class="tag ok">الشهر الحالي</span>' : '') + '</td>' +
        '<td>' + (L ? '<span class="tag bad">مقفولة</span>' : '<span class="tag ok">مفتوحة</span>') + '</td>' +
        '<td class="num">' + fmt(s.invoices || 0) + '</td>' +
        '<td class="num">' + money(s.invoicesValue || 0) + '</td>' +
        '<td class="num">' + fmt(s.cash || 0) + '</td>' +
        '<td class="num">' + money(s.sales || 0) + '</td>' +
        '<td style="width:1%;white-space:nowrap">' + (L
          ? '<button class="btn sm ghost" data-reopen="' + esc(m) + '">افتح الفترة</button>'
          : (isCur ? '' : '<button class="btn sm" data-close="' + esc(m) + '">اقفل الفترة</button>')) + '</td></tr>';
    }).join('');

    return '<div class="page-head"><div><h1>قفل الفترات</h1>' +
      '<div class="desc">لما تقفل شهر، أي مستند بتاريخ جواه بيترفض — فاتورة مورد، دفعة، أو حركة خزنة. وبتتحفظ لقطة بأرقام الشهر وقت التقفيل.</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center"><span class="chip ' + (openList.length ? 'gold' : 'teal') + '">' + fmt(openList.length) + ' فترة مقفولة</span></div></div>' +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('الشهر الحالي', esc(monthLabel(cur)), 'مفتوح للترحيل', 'green') +
      kpi('فواتير الشهر', money(curSnap.invoicesValue), fmt(curSnap.invoices) + ' فاتورة', 'gold') +
      kpi('مبيعات الشهر', money(curSnap.sales), fmt(curSnap.orders) + ' طلب', 'blue') +
      kpi('حركات خزنة', fmt(curSnap.cash), 'في الشهر الحالي', 'blue') +
      kpi('مستحق للموردين', money(curSnap.payable || 0), 'لحظة العرض', 'red') + '</div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>الفترات</h2><div class="spacer"></div><span class="chip">6 شهور</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr>' +
      '<th style="width:20%">الشهر</th><th style="width:12%">الحالة</th><th style="width:10%">فواتير</th><th style="width:16%">قيمة الفواتير</th><th style="width:10%">حركات خزنة</th><th style="width:16%">مبيعات</th><th style="width:16%"></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div style="padding:12px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">' +
      'قفل الفترة محتاج تأكيد بالـ PIN. فتح فترة مقفولة بيتسجل في سجل التعديلات بالسبب.</div>' +
      (suspectDocs() ? '<div style="padding:0 18px 14px"><div class="qm-note bad">في ' + fmt(suspectDocs()) + ' مستند اتسجل وساعة الجهاز راجعة لورا — المستند محفوظ بوقت إدخاله الفعلي.</div></div>' : '') + '</div>' +
      (openList.length ? '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>لقطات الفترات المقفولة</h2></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>الشهر</th><th>اتقفلت في</th><th>فواتير</th><th>قيمة الفواتير</th><th>مدفوعات</th><th>حركات خزنة</th><th>مبيعات</th></tr></thead><tbody>' +
        openList.map(function (x) {
          return '<tr><td>' + esc(monthLabel(x.month)) + '</td><td style="white-space:nowrap">' + esc(window.QAr ? window.QAr.date(x.at) : x.at) + '</td>' +
            '<td class="num">' + fmt(x.snap.invoices) + '</td><td class="num">' + money(x.snap.invoicesValue) + '</td>' +
            '<td class="num">' + money(x.snap.paymentsValue) + '</td><td class="num">' + fmt(x.snap.cash) + '</td><td class="num">' + money(x.snap.sales) + '</td></tr>';
        }).join('') + '</tbody></table></div></div>' : '');
  }

  function bind() {
    document.querySelectorAll('[data-close]').forEach(function (b) {
      b.onclick = function () {
        var m = this.getAttribute('data-close');
        var go = function () {
          var r = closePeriod(m);
          if (!r.ok) { alert(r.msg); return; }
          window.__qarar2.go('periods');
        };
        if (window.QSec && window.QSec.hasPin()) window.QSec.ask('قفل فترة ' + monthLabel(m) + ' — بعدها مفيش مستند بتاريخ الشهر ده هيتسجل').then(function (ok) { if (ok) go(); });
        else if (confirm('تقفل فترة ' + monthLabel(m) + '؟ بعد كده مفيش مستند بتاريخ الشهر ده هيتسجل.')) go();
      };
    });
    document.querySelectorAll('[data-reopen]').forEach(function (b) {
      b.onclick = function () {
        var m = this.getAttribute('data-reopen');
        var why = prompt('سبب فتح الفترة ' + monthLabel(m) + '؟ (بيتسجل في سجل التعديلات)');
        if (why == null) return;
        var run = function () { reopen(m, why); window.__qarar2.go('periods'); };
        if (window.QSec && window.QSec.hasPin()) window.QSec.ask('فتح فترة مقفولة').then(function (ok) { if (ok) run(); });
        else run();
      };
    });
  }

  window.QPeriod = { render: view, bind: bind, nowStamp: nowStamp, suspectDocs: suspectDocs, load: load, save: save, locked: locked, guardDate: guardDate,
    close: closePeriod, reopen: reopen, snapshot: snapshot, months: months, monthLabel: monthLabel };
})();
