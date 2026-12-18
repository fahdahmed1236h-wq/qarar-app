/* QARAR 2 — مسير الرواتب (payroll-pro)
   بيبني مسير شهري من نفس حساب المرتب اللي في وحدة الموظفين (QPay.compute)،
   والاعتماد بيكتب مصروف واحد في المصروفات وحركة خزنة واحدة، ويصفّر السلف، ويقفل المسير.
   كل رقم من دفاتر المستخدم — مفيش أرقام ثابتة. */
(function () {
  var ROUTE = 'payroll-pro';
  var KEY = 'paypro.v1';
  var MONTH = null;

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  function fmt(n) { return (Math.round(num(n)) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function todayIso() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function monthNow() { return todayIso().slice(0, 7); }
  function monthLabel(m) {
    var names = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var p = String(m || '').split('-'), y = p[0], i = Number(p[1]) - 1;
    if (!names[i]) return String(m || '');
    return names[i] + ' ' + y;
  }
  function monthEnd(m) {
    var p = String(m || '').split('-'), y = Number(p[0]), mo = Number(p[1]);
    var d = new Date(y, mo, 0);
    return y + '-' + String(mo).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function shiftMonth(m, n) {
    var p = String(m).split('-'), y = Number(p[0]), mo = Number(p[1]) + n;
    while (mo < 1) { mo += 12; y--; }
    while (mo > 12) { mo -= 12; y++; }
    return y + '-' + String(mo).padStart(2, '0');
  }
  function arDate(iso) { try { return window.QAr && window.QAr.date ? window.QAr.date(iso) : String(iso || ''); } catch (e) { return String(iso || ''); } }
  function toast(msg) { try { window.QUI.toast(msg); } catch (e) {} }
  function go(route) { try { window.__qarar2.go(route || ROUTE); } catch (e) {} }
  function audit(txt, meta) { try { window.QA && window.QA.log && window.QA.log(txt, meta); } catch (e) {} }

  /* ===== التخزين ===== */
  function store() {
    var d = null;
    try { d = window.QStore.kv(KEY); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.runs)) d.runs = [];
    if (!num(d.seq)) d.seq = 0;
    return d;
  }
  function save(d) { try { window.QStore.setKv(KEY, d); return true; } catch (e) { return false; } }
  function runs() { return store().runs.slice(); }
  function runFor(m) { return runs().filter(function (x) { return x.month === m; })[0] || null; }

  /* ===== بناء المسير من حساب المرتب ===== */
  function employees() {
    try { return (window.QOps.load().employees || []).filter(function (e) { return e && e.active !== false; }); } catch (e) { return []; }
  }
  function computeRows() {
    var P = window.QPay.load(), O = window.QOps.load(), out = [];
    employees().forEach(function (emp) {
      var c = null;
      try { c = window.QPay.compute(emp, P, O); } catch (e) { c = null; }
      if (!c) return;
      out.push({ empId: emp.id, name: emp.name || emp.id, role: emp.role || '',
        fixed: r2(c.fixed), commission: r2(c.commission), extras: r2(c.extras),
        deductions: r2(c.deductions), advance: r2(c.advance), net: r2(c.net) });
    });
    return out;
  }
  function totalsOf(rows) {
    var t = { count: (rows || []).length, net: 0, gross: 0, deductions: 0, advance: 0, extras: 0 };
    (rows || []).forEach(function (r) {
      t.net += r.net; t.gross += r.fixed + r.commission; t.deductions += r.deductions; t.advance += r.advance; t.extras += r.extras;
    });
    t.net = r2(t.net); t.gross = r2(t.gross); t.deductions = r2(t.deductions); t.advance = r2(t.advance); t.extras = r2(t.extras);
    return t;
  }

  function build(month) {
    month = month || MONTH || monthNow();
    var d = store(), ex = runFor(month);
    if (ex && ex.status === 'معتمد') return { ok: false, msg: 'مسير ' + monthLabel(month) + ' معتمد ومقفول — مينفعش يتحسب تاني' };
    var rows = computeRows();
    if (!rows.length) return { ok: false, msg: 'مفيش موظفين على النظام — ضيفهم من «الموظفين» الأول' };
    var t = totalsOf(rows);
    var rec = { id: 'PR-' + (++d.seq), no: 'PR-' + month, month: month, status: 'مسودة',
      at: new Date().toISOString(), rows: rows, totals: t, approvedAt: '', expenseRef: '', cashRef: '' };
    d.runs = d.runs.filter(function (x) { return x.month !== month; });
    d.runs.push(rec);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ المسير على الجهاز' };
    audit('مسير رواتب ' + monthLabel(month) + ' — مسودة بـ' + money(t.net), { module: 'payroll' });
    return { ok: true, run: rec };
  }

  /* ===== الاعتماد: مصروف واحد + خزنة واحدة + تصفير السلف + قفل ===== */
  function approve(month) {
    month = month || MONTH || monthNow();
    var d = store(), run = null;
    d.runs.forEach(function (x) { if (x.month === month) run = x; });
    if (!run) return { ok: false, msg: 'احسب المسير الأول' };
    if (run.status === 'معتمد') return { ok: false, msg: 'المسير معتمد بالفعل' };
    var t = run.totals || totalsOf(run.rows);
    if (!(t.net > 0)) return { ok: false, msg: 'صافي المسير صفر — مفيش حاجة تتعتمد' };

    /* 1) مصروف واحد على نوع المصروفات الحالي */
    var exp = { ok: false, msg: 'المصروفات مش محمّلة' }, expId = '';
    try {
      if (window.QExpenses && window.QExpenses.add) {
        var typeId = window.QExpenses.currentTypeId();
        var label = 'مسير رواتب ' + monthLabel(month) + ' · ' + t.count + ' موظف';
        exp = window.QExpenses.add(typeId, { label: label, amount: t.net, due: monthEnd(month), note: 'مرجع ' + run.no });
        if (exp.ok) {
          var rows = window.QExpenses.rows(typeId) || [];
          for (var i = rows.length - 1; i >= 0; i--) { if (rows[i].label === label && !rows[i].paid) { expId = rows[i].id; break; } }
        }
      }
    } catch (e) { exp = { ok: false, msg: String(e.message || e) }; }
    if (!exp.ok) return { ok: false, msg: exp.msg || 'مقدرتش أسجل المصروف' };

    /* 2) دفع المصروف = حركة خزنة واحدة (بنفس مسار شاشة المصروفات) */
    var paid = { ok: false, msg: 'مفيش حركة خزنة' };
    try { if (expId && window.QExpenses && window.QExpenses.pay) paid = window.QExpenses.pay(expId, { method: 'كاش' }); } catch (e) { paid = { ok: false, msg: String(e.message || e) }; }

    /* 2ب) تاريخ الاستحقاق: المصروف وحركة الخزنة بيتسجلوا على آخر يوم في الشهر، مش يوم الاعتماد */
    try {
      var dueIso = monthEnd(month);
      if (expId && window.QStore) {
        var ex = window.QStore.kv('expenses.v1') || { items: [] };
        (ex.items || []).forEach(function (r) { if (r.id === expId) r.paidAt = dueIso; });
        window.QStore.setKv('expenses.v1', ex);
      }
      if (expId && window.QCashbox && window.QCashbox.load) {
        var cb = window.QCashbox.load();
        (cb.moves || []).forEach(function (m) {
          if (m.tag === 'exp-' + expId) m.ts = dueIso + 'T12:00:00.000Z';
        });
        window.QCashbox.save(cb);
      }
    } catch (e) {}

    /* 3) تصفير السلف المخصومة عشان ما تتخصمش الشهر الجاي */
    try {
      var P = window.QPay.load(), touched = 0;
      (run.rows || []).forEach(function (r) {
        if (!(r.advance > 0)) return;
        if (!P.rows[r.empId]) P.rows[r.empId] = { mode: 'ثابت + نسبة', extra: {}, ded: {} };
        P.rows[r.empId].ded = Object.assign({ absence: 0, late: 0, penalty: 0, advance: 0 }, P.rows[r.empId].ded || {});
        P.rows[r.empId].ded.advance = 0; touched++;
      });
      if (touched) window.QPay.save(P);
    } catch (e) {}

    /* 4) قفل المسير */
    run.status = 'معتمد';
    run.approvedAt = new Date().toISOString();
    run.expenseRef = expId || '';
    run.cashRef = (paid && paid.ok) ? 'حركة خزنة' : '';
    if (!save(d)) return { ok: false, msg: 'اتسجل المصروف بس مقدرتش أقفل المسير على الجهاز' };
    audit('اعتماد مسير رواتب ' + monthLabel(month) + ' · ' + money(t.net), { module: 'payroll' });
    return { ok: true, run: run, cash: paid };
  }

  function removeDraft(month) {
    month = month || MONTH || monthNow();
    var d = store(), run = null;
    d.runs.forEach(function (x) { if (x.month === month) run = x; });
    if (!run) return { ok: false, msg: 'مفيش مسير للشهر ده' };
    if (run.status === 'معتمد') return { ok: false, msg: 'المسير معتمد — مينفعش يتمسح' };
    d.runs = d.runs.filter(function (x) { return x.month !== month; });
    save(d);
    return { ok: true };
  }

  /* ===== الواجهة ===== */
  function injectCss() {
    if (document.getElementById('pprCss')) return;
    var css = '' +
      '#pprRoot .ppr-tbl{width:100%;border-collapse:collapse;font-size:13px}' +
      '#pprRoot .ppr-tbl th{font-weight:600;color:var(--text-2);text-align:right;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}' +
      '#pprRoot .ppr-tbl td{padding:10px;border-bottom:1px solid var(--line);vertical-align:middle}' +
      '#pprRoot .ppr-tbl tbody tr:hover{background:rgba(255,255,255,.03)}' +
      '#pprRoot .ppr-num{font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '#pprRoot .ppr-chip{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;border:1px solid var(--line);color:var(--text-2)}' +
      '#pprRoot .ppr-chip.ok{border-color:#2f7d4f;color:#5fd08a;background:rgba(47,125,79,.12)}' +
      '#pprRoot .ppr-chip.draft{border-color:#8a6d1f;color:#e2bd54;background:rgba(138,109,31,.12)}' +
      '#pprRoot .ppr-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}' +
      '#pprRoot .ppr-kpi{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px}' +
      '#pprRoot .ppr-kpi b{display:block;font-size:19px;margin-top:4px;font-variant-numeric:tabular-nums}' +
      '#pprRoot .ppr-kpi span{font-size:11.5px;color:var(--text-2)}' +
      '#pprRoot .ppr-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}' +
      '#pprRoot .ppr-month{display:flex;gap:6px;align-items:center;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:5px 8px}' +
      '@media(max-width:820px){#pprRoot .ppr-kpis{grid-template-columns:repeat(2,1fr)}}' +
      '@media(max-width:520px){#pprRoot .ppr-kpis{grid-template-columns:1fr}#pprRoot .ppr-tbl{font-size:12px}}';
    var st = document.createElement('style');
    st.id = 'pprCss'; st.textContent = css; document.head.appendChild(st);
  }

  function head() {
    return '<div class="page-head"><div><h1>مسير الرواتب</h1>' +
      '<div class="desc">مسير شهري مبني على نفس حساب المرتب في وحدة الموظفين: أساسي + نسبة − خصومات + إضافات. الاعتماد بيسجل مصروف واحد في الخزنة، ويصفّر السلف، ويقفل المسير.</div></div>' +
      '<div class="actions"><button class="btn ghost" data-ppr="print">طباعة المسير</button></div></div>';
  }
  function monthBar(run) {
    var m = MONTH || monthNow();
    var st = run ? (run.status === 'معتمد' ? '<span class="ppr-chip ok">معتمد ومقفول</span>' : '<span class="ppr-chip draft">مسودة</span>') : '<span class="ppr-chip">مفيش مسير للشهر ده</span>';
    return '<div class="ppr-bar">' +
      '<div class="ppr-month"><button class="btn sm ghost" data-ppr="prev" aria-label="الشهر السابق">‹</button>' +
      '<b>' + esc(monthLabel(m)) + '</b>' +
      '<button class="btn sm ghost" data-ppr="next" aria-label="الشهر التالي">›</button></div>' + st +
      (run && run.status !== 'معتمد' ? '<button class="btn sm" data-ppr="build">إعادة الحساب</button>' : '') +
      (!run ? '<button class="btn sm primary" data-ppr="build">احسب المسير</button>' : '') +
      (run && run.status !== 'معتمد' ? '<button class="btn sm primary" data-ppr="approve">اعتماد المسير</button>' : '') +
      (run && run.status !== 'معتمد' ? '<button class="btn sm ghost" data-ppr="drop">حذف المسودة</button>' : '') +
      '</div>';
  }
  function kpis(run) {
    var t = run ? (run.totals || totalsOf(run.rows)) : totalsOf(computeRows());
    return '<div class="ppr-kpis">' +
      '<div class="ppr-kpi"><span>موظفين في المسير</span><b>' + fmt(t.count) + '</b></div>' +
      '<div class="ppr-kpi"><span>صافي المستحق</span><b>' + money(t.net) + '</b></div>' +
      '<div class="ppr-kpi"><span>خصومات وسلف</span><b>' + money(t.deductions) + '</b></div>' +
      '<div class="ppr-kpi"><span>إضافات</span><b>' + money(t.extras) + '</b></div>' +
      '</div>';
  }
  function table(run) {
    var rows = run ? (run.rows || []) : computeRows();
    if (!rows.length) {
      return '<div class="panel"><div class="panel-head"><b>الموظفين</b></div><div style="padding:18px;color:var(--text-2)">' +
        'مفيش موظفين على النظام. ضيف الموظفين من وحدة «الموظفين» وبعدها احسب المسير.</div></div>';
    }
    var t = run ? (run.totals || totalsOf(rows)) : totalsOf(rows);
    var body = rows.map(function (r) {
      return '<tr><td><b>' + esc(r.name) + '</b>' + (r.role ? '<div style="font-size:11px;color:var(--text-2)">' + esc(r.role) + '</div>' : '') + '</td>' +
        '<td class="ppr-num">' + money(r.fixed) + '</td>' +
        '<td class="ppr-num">' + money(r.commission) + '</td>' +
        '<td class="ppr-num">' + money(r.extras) + '</td>' +
        '<td class="ppr-num">' + money(r.deductions) + '</td>' +
        '<td class="ppr-num">' + money(r.advance) + '</td>' +
        '<td class="ppr-num"><b>' + money(r.net) + '</b></td></tr>';
    }).join('');
    return '<div class="panel"><div class="panel-head"><b>' + (run ? 'بنود المسير' : 'معاينة حساب المرتب (لسه مش محفوظ)') + '</b>' +
      '<span class="spacer"></span><span class="ppr-chip">' + fmt(rows.length) + ' موظف</span></div>' +
      '<div class="tbl-wrap"><table class="ppr-tbl"><thead><tr><th>الموظف</th><th>أساسي</th><th>نسبة</th><th>إضافات</th><th>خصومات</th><th>منها سلفة</th><th>الصافي</th></tr></thead>' +
      '<tbody>' + body + '</tbody>' +
      '<tfoot><tr><th>الإجمالي</th><th class="ppr-num">' + money(t.gross - (t.extras || 0)) + '</th><th class="ppr-num">—</th><th class="ppr-num">' + money(t.extras) + '</th><th class="ppr-num">' + money(t.deductions) + '</th><th class="ppr-num">' + money(t.advance) + '</th><th class="ppr-num">' + money(t.net) + '</th></tr></tfoot>' +
      '</table></div></div>';
  }
  function note(run) {
    var m = MONTH || monthNow();
    if (run && run.status === 'معتمد') {
      return '<div class="qm-note" style="margin-top:12px">مسير ' + esc(monthLabel(m)) + ' معتمد في ' +
        esc(arDate(run.approvedAt)) + '. اتسجل مصروف واحد في «المصروفات» بحركة خزنة واحدة' +
        (run.expenseRef ? '' : '') + '، والسلف المخصومة اتصفّرت عشان ما تتخصمش تاني، والمسير مقفول مش بيتعدل.</div>';
    }
    return '<div class="qm-note" style="margin-top:12px">الأرقام دي محسوبة من ورديات الموظفين ومن إعدادات الخصم في وحدة «الموظفين». الاعتماد بيسجل مصروف واحد بس — مفيش تسجيل مزدوج مع «التحصيل والمدفوعات» لأنه بيسجل دفعات العملاء بس.</div>';
  }

  function render() {
    injectCss();
    if (!MONTH) MONTH = monthNow();
    var run = runFor(MONTH);
    return '<div id="pprRoot">' + head() + monthBar(run) + kpis(run) + table(run) + note(run) + '</div>';
  }

  function printRun() {
    var m = MONTH || monthNow(), run = runFor(m), rows = run ? run.rows : computeRows();
    if (!rows.length) { toast('مفيش بنود للطباعة'); return; }
    var t = run ? (run.totals || totalsOf(rows)) : totalsOf(rows);
    var host = document.getElementById('pprPrint');
    if (!host) { host = document.createElement('div'); host.id = 'pprPrint'; document.body.appendChild(host); }
    host.innerHTML = '<div style="padding:18px;font-family:Cairo,Tahoma,sans-serif;direction:rtl">' +
      '<h2 style="margin:0 0 4px">مسير رواتب ' + esc(monthLabel(m)) + '</h2>' +
      '<div style="font-size:12px;color:#555;margin-bottom:10px">' + (run ? 'مرجع ' + esc(run.no) + ' · ' + esc(run.status) : 'معاينة') + '</div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:12px"><thead><tr>' +
      ['الموظف', 'أساسي', 'نسبة', 'إضافات', 'خصومات', 'سلفة', 'الصافي'].map(function (h) {
        return '<th style="border:1px solid #ccc;padding:6px;text-align:right">' + h + '</th>';
      }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td style="border:1px solid #ccc;padding:6px">' + esc(r.name) + '</td>' +
          '<td style="border:1px solid #ccc;padding:6px">' + fmt(r.fixed) + '</td>' +
          '<td style="border:1px solid #ccc;padding:6px">' + fmt(r.commission) + '</td>' +
          '<td style="border:1px solid #ccc;padding:6px">' + fmt(r.extras) + '</td>' +
          '<td style="border:1px solid #ccc;padding:6px">' + fmt(r.deductions) + '</td>' +
          '<td style="border:1px solid #ccc;padding:6px">' + fmt(r.advance) + '</td>' +
          '<td style="border:1px solid #ccc;padding:6px"><b>' + fmt(r.net) + '</b></td></tr>';
      }).join('') + '</tbody><tfoot><tr><th style="border:1px solid #ccc;padding:6px;text-align:right">الإجمالي</th>' +
      '<th colspan="5" style="border:1px solid #ccc;padding:6px;text-align:right"></th>' +
      '<th style="border:1px solid #ccc;padding:6px;text-align:right">' + fmt(t.net) + '</th></tr></tfoot></table></div>';
    try { window.print(); } catch (e) { toast('الطباعة مش متاحة هنا'); }
  }

  function install() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-ppr]') : null;
      if (!el) return;
      if (!document.getElementById('pprRoot')) return;
      e.preventDefault(); e.stopPropagation();
      var act = el.getAttribute('data-ppr');
      if (act === 'prev') { MONTH = shiftMonth(MONTH || monthNow(), -1); go(); return; }
      if (act === 'next') { MONTH = shiftMonth(MONTH || monthNow(), 1); go(); return; }
      if (act === 'build') {
        var r = build(MONTH);
        if (!r.ok) { toast(r.msg); return; }
        toast('المسير اتحسب — راجعه وبعدها اعتمده'); go(); return;
      }
      if (act === 'approve') {
        var run = runFor(MONTH);
        var t = run ? (run.totals || totalsOf(run.rows)) : null;
        var q = 'اعتماد مسير ' + monthLabel(MONTH) + (t ? ' بصافي ' + money(t.net) : '') + '؟\nهيتسجل مصروف واحد في الخزنة، والسلف هتتصفّر، والمسير هيقفل.';
        if (!window.confirm(q)) return;
        var a = approve(MONTH);
        if (!a.ok) { toast(a.msg); return; }
        toast('المسير اتعتمد واتسجل في الخزنة'); go(); return;
      }
      if (act === 'drop') {
        if (!window.confirm('تحذف مسودة ' + monthLabel(MONTH) + '؟')) return;
        var d = removeDraft(MONTH);
        toast(d.ok ? 'المسودة اتمسحت' : d.msg); go(); return;
      }
      if (act === 'print') { printRun(); return; }
    }, true);
  }

  window.QPayPro2 = {
    ROUTE: ROUTE, render: render, build: build, approve: approve, removeDraft: removeDraft,
    runs: runs, runFor: runFor, totals: totalsOf, computeRows: computeRows, print: printRun,
    month: function (m) { if (m) MONTH = m; return MONTH || monthNow(); }
  };

  function reg() {
    if (!window.QShell || !window.QShell.registerScreen) return false;
    window.QShell.registerScreen(ROUTE, {
      label: 'مسير الرواتب', group: 'الفلوس', icon: 'money',
      render: render
    });
    return true;
  }
  if (!reg()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reg);
    else setTimeout(reg, 400);
  }
  install();
})();
