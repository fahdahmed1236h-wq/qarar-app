/* QARAR 2 — التنبيهات (notify-pro)
   صندوق واحد لكل اللي محتاج انتباه: مخزون تحت الحد، فواتير متأخرة، مصروفات مستحقة،
   استحقاقات متكررة لسه ما اتولدتش، ومسير رواتب لسه ما اتعتمدش.
   كل تنبيه بيتحسب لايف من بيانات المحل — مفيش نسخة مخزّنة. الحالة بس (تجاهل/تأجيل) بتتحفظ. */
(function () {
  var ROUTE = 'notify-pro';
  var KEY = 'notifypro.v1';
  var FILTER = 'all';

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  function fmt(n) { return (Math.round(num(n)) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function todayIso() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function monthNow() { return todayIso().slice(0, 7); }
  function arDate(iso) { try { return window.QAr && window.QAr.date ? window.QAr.date(iso) : String(iso || ''); } catch (e) { return String(iso || ''); } }
  function days(a, b) { var x = new Date(String(a) + 'T12:00:00'), y = new Date(String(b) + 'T12:00:00'); return Math.round((y - x) / 86400000); }
  function plusDays(iso, n) { var d = new Date(String(iso) + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function toast(m) { try { window.QUI.toast(m); } catch (e) {} }
  function go(r) { try { window.__qarar2.go(r || ROUTE); } catch (e) {} }
  function audit(t, m) { try { window.QA && window.QA.log && window.QA.log(t, m); } catch (e) {} }

  function store() {
    var d = null;
    try { d = window.QStore.kv(KEY); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    if (!d.dismissed || typeof d.dismissed !== 'object') d.dismissed = {};
    if (!d.snoozed || typeof d.snoozed !== 'object') d.snoozed = {};
    return d;
  }
  function save(d) { try { window.QStore.setKv(KEY, d); return true; } catch (e) { return false; } }
  function isMuted(key) {
    var d = store();
    if (d.dismissed[key]) return true;
    if (d.snoozed[key] && String(d.snoozed[key]) > todayIso()) return true;
    return false;
  }
  function dismiss(key) { var d = store(); d.dismissed[key] = new Date().toISOString(); save(d); audit('تجاهل تنبيه · ' + key, { module: 'notify' }); }
  function snooze(key, n) { var d = store(); d.snoozed[key] = plusDays(todayIso(), n || 1); save(d); audit('تأجيل تنبيه · ' + key, { module: 'notify' }); }
  function unmute(key) { var d = store(); delete d.dismissed[key]; delete d.snoozed[key]; save(d); }

  /* ===== تجميع التنبيهات من الدفاتر ===== */
  function lowStock() {
    var out = [];
    try {
      var items = window.QD.load().items || [];
      items.forEach(function (it) {
        var stock = num(it.stock), min = 0;
        try { min = window.QStockPro && window.QStockPro.minOf ? num(window.QStockPro.minOf(it)) : num(it.min); } catch (e2) { min = num(it.min); }
        if (!it || !it.name) return;
        if (stock <= 0) {
          out.push({ key: 'stock-zero:' + it.sku, sev: 'high', title: 'خلص من المخزون · ' + it.name,
            detail: 'الرصيد صفر. أي بيعة عليه هتتسجل بالسالب.', amount: 0, route: 'stock-pro', icon: 'stock' });
        } else if (min > 0 && stock <= min) {
          out.push({ key: 'stock-min:' + it.sku, sev: 'mid', title: 'تحت الحد الأدنى · ' + it.name,
            detail: 'الرصيد ' + fmt(stock) + ' والحد الأدنى ' + fmt(min) + ' — محتاج طلب.', amount: 0, route: 'stock-pro', icon: 'stock' });
        }
      });
    } catch (e) {}
    return out;
  }
  function overdueInvoices() {
    var out = [];
    try {
      var t = todayIso();
      (window.QInvoices.all() || []).forEach(function (x) {
        if (!x || x.status === 'ملغية') return;
        var c = null;
        try { c = window.QInvoices.calc(x); } catch (e) { c = null; }
        if (!c || !(c.due > 0)) return;
        var dueDate = String(x.due || '').slice(0, 10) || plusDays(String(x.date || t).slice(0, 10), 15);
        if (dueDate >= t) return;
        var late = days(dueDate, t);
        out.push({ key: 'inv:' + x.no, sev: late > 14 ? 'high' : 'mid', title: 'فاتورة متأخرة · ' + x.no,
          detail: (x.customer && x.customer.name ? x.customer.name + ' — ' : '') + 'متأخرة ' + fmt(late) + ' يوم · مستحق ' + money(c.due),
          amount: c.due, route: 'payments-pro', icon: 'money' });
      });
    } catch (e) {}
    return out;
  }
  function dueExpenses() {
    var out = [];
    try {
      var t = todayIso(), soon = plusDays(t, 3);
      var d = window.QStore.kv('expenses.v1') || { items: [] };
      (d.items || []).forEach(function (x) {
        if (!x || x.paid) return;
        if (num(x.amount) <= 0) return; /* بند من غير مبلغ مش التزام حقيقي */
        var due = String(x.due || '').slice(0, 10);
        if (!due || due > soon) return;
        var late = days(due, t);
        out.push({ key: 'exp:' + x.id, sev: late > 0 ? 'high' : 'mid',
          title: (late > 0 ? 'مصروف متأخر · ' : 'مصروف مستحق · ') + (x.label || 'بند'),
          detail: (late > 0 ? 'متأخر ' + fmt(late) + ' يوم' : 'مستحق ' + arDate(due)) + (num(x.amount) > 0 ? ' · ' + money(x.amount) : ' · المبلغ لسه مش متسجل'),
          amount: num(x.amount), route: 'expenses', icon: 'money' });
      });
    } catch (e) {}
    return out;
  }
  function pendingRecurring() {
    var out = [];
    try {
      if (!window.QRecurring || !window.QRecurring.templates) return out;
      var m = monthNow(), day = Number(todayIso().slice(8, 10));
      (window.QRecurring.templates() || []).forEach(function (tp) {
        if (!tp.active) return;
        if (tp.lastGen && tp.lastGen[m]) return;
        if (Number(tp.day || 1) > day) return;
        out.push({ key: 'rec:' + tp.id + ':' + m, sev: 'mid', title: 'فاتورة متكررة مستحقة · ' + tp.name,
          detail: 'ميعادها يوم ' + fmt(tp.day) + ' ومتولّدتش الشهر ده · ' + (tp.client || 'بدون عميل'),
          amount: window.QRecurring.total ? window.QRecurring.total(tp) : 0, route: 'recurring', icon: 'money' });
      });
    } catch (e) {}
    return out;
  }
  function payrollPending() {
    var out = [];
    try {
      if (!window.QPayPro2) return out;
      var m = monthNow(), run = window.QPayPro2.runFor(m);
      if (!run) {
        out.push({ key: 'pay:' + m, sev: 'mid', title: 'مسير رواتب الشهر لسه ما اتحسبش',
          detail: 'الشهر الحالي ' + m + ' — احسب المسير من شاشة مسير الرواتب.', amount: 0, route: 'payroll-pro', icon: 'money' });
      } else if (run.status !== 'معتمد') {
        out.push({ key: 'pay:' + m, sev: 'mid', title: 'مسير رواتب مسودة · ' + m,
          detail: 'المسير محسوب بصافي ' + money(run.totals && run.totals.net) + ' ولسه ما اتعتمدش.',
          amount: run.totals ? run.totals.net : 0, route: 'payroll-pro', icon: 'money' });
      }
    } catch (e) {}
    return out;
  }
  function alerts() {
    var all = []
      .concat(lowStock())
      .concat(overdueInvoices())
      .concat(dueExpenses())
      .concat(pendingRecurring())
      .concat(payrollPending());
    return all.filter(function (a) { return !isMuted(a.key); })
      .sort(function (a, b) {
        var w = { high: 0, mid: 1, low: 2 };
        if (w[a.sev] !== w[b.sev]) return w[a.sev] - w[b.sev];
        return num(b.amount) - num(a.amount);
      });
  }
  function muted() {
    var all = []
      .concat(lowStock())
      .concat(overdueInvoices())
      .concat(dueExpenses())
      .concat(pendingRecurring())
      .concat(payrollPending());
    return all.filter(function (a) { return isMuted(a.key); });
  }

  /* ===== الواجهة ===== */
  function injectCss() {
    if (document.getElementById('npCss')) return;
    var css = '' +
      '#npRoot .np-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}' +
      '#npRoot .np-kpi{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px}' +
      '#npRoot .np-kpi b{display:block;font-size:19px;margin-top:4px;font-variant-numeric:tabular-nums}' +
      '#npRoot .np-kpi span{font-size:11.5px;color:var(--text-2)}' +
      '#npRoot .np-row{display:flex;gap:12px;align-items:flex-start;padding:12px;border-bottom:1px solid var(--line)}' +
      '#npRoot .np-row:last-child{border-bottom:0}' +
      '#npRoot .np-dot{width:8px;height:8px;border-radius:50%;margin-top:7px;flex:0 0 8px}' +
      '#npRoot .np-dot.high{background:#e0574f}#npRoot .np-dot.mid{background:#d8a63a}#npRoot .np-dot.low{background:#4f9ad0}' +
      '#npRoot .np-t{font-weight:600;font-size:13.5px}' +
      '#npRoot .np-d{font-size:12px;color:var(--text-2);margin-top:2px}' +
      '#npRoot .np-act{margin-right:auto;display:flex;gap:6px;flex-wrap:wrap}' +
      '#npRoot .np-tabs{display:flex;gap:6px;margin:10px 0}' +
      '@media(max-width:820px){#npRoot .np-kpis{grid-template-columns:repeat(2,1fr)}}' +
      '@media(max-width:520px){#npRoot .np-kpis{grid-template-columns:repeat(2,1fr)}#npRoot .np-row{flex-wrap:wrap}#npRoot .np-act{margin-right:0}}';
    var st = document.createElement('style'); st.id = 'npCss'; st.textContent = css; document.head.appendChild(st);
  }
  function head() {
    return '<div class="page-head"><div><h1>التنبيهات</h1>' +
      '<div class="desc">كل اللي محتاج انتباهك في مكان واحد: مخزون تحت الحد، فواتير متأخرة، مصروفات مستحقة، استحقاقات متكررة، ومسير رواتب. كل تنبيه محسوب من دفاترك دلوقتي.</div></div>' +
      '<div class="actions"><button class="btn ghost" data-np="refresh">حدّث</button></div></div>';
  }
  function kpis(list) {
    var high = list.filter(function (a) { return a.sev === 'high'; }).length;
    var mid = list.filter(function (a) { return a.sev === 'mid'; }).length;
    var cash = list.reduce(function (a, x) { return a + num(x.amount); }, 0);
    return '<div class="np-kpis">' +
      '<div class="np-kpi"><span>تنبيهات مفتوحة</span><b>' + fmt(list.length) + '</b></div>' +
      '<div class="np-kpi"><span>عاجل</span><b>' + fmt(high) + '</b></div>' +
      '<div class="np-kpi"><span>متابعة</span><b>' + fmt(mid) + '</b></div>' +
      '<div class="np-kpi"><span>مبالغ معلّقة</span><b>' + money(cash) + '</b></div>' +
      '</div>';
  }
  function tabs() {
    var list = alerts(), m = muted();
    var T = [['all', 'الكل', list.length], ['high', 'عاجل', list.filter(function (a) { return a.sev === 'high'; }).length], ['muted', 'متجاهَل', m.length]];
    return '<div class="np-tabs">' + T.map(function (t) {
      return '<button class="btn sm ' + (FILTER === t[0] ? 'primary' : 'ghost') + '" data-np="tab" data-v="' + t[0] + '">' + t[1] + ' (' + fmt(t[2]) + ')</button>';
    }).join('') + '</div>';
  }
  function rows() {
    var list = FILTER === 'muted' ? muted() : alerts();
    if (FILTER === 'high') list = list.filter(function (a) { return a.sev === 'high'; });
    if (!list.length) {
      return '<div class="panel"><div style="padding:22px;text-align:center;color:var(--text-2)">' +
        (FILTER === 'muted' ? 'مفيش تنبيهات متجاهَلة.' : 'مفيش تنبيهات مفتوحة — كل حاجة تحت السيطرة.') + '</div></div>';
    }
    var body = list.map(function (a) {
      return '<div class="np-row"><span class="np-dot ' + a.sev + '"></span>' +
        '<div><div class="np-t">' + esc(a.title) + '</div><div class="np-d">' + esc(a.detail) + '</div></div>' +
        '<div class="np-act">' +
        '<button class="btn sm ghost" data-np="open" data-route="' + esc(a.route) + '">افتح</button>' +
        (FILTER === 'muted'
          ? '<button class="btn sm ghost" data-np="unmute" data-key="' + esc(a.key) + '">رجّعه</button>'
          : '<button class="btn sm ghost" data-np="snooze" data-key="' + esc(a.key) + '">أجّل يوم</button>' +
            '<button class="btn sm ghost" data-np="dismiss" data-key="' + esc(a.key) + '">تجاهل</button>') +
        '</div></div>';
    }).join('');
    return '<div class="panel"><div class="panel-head"><b>التنبيهات</b><span class="spacer"></span><span class="chip">' + fmt(list.length) + ' تنبيه</span></div>' + body + '</div>';
  }
  function render() {
    injectCss();
    var list = alerts();
    return '<div id="npRoot">' + head() + kpis(list) + tabs() + rows() +
      '<div class="qm-note" style="margin-top:12px">التنبيهات بتتحسب من دفاترك في كل مرة تفتح الشاشة. «تجاهل» بيخفي التنبيه نهائيًا، و«أجّل يوم» بيرجّعه بكرة.</div></div>';
  }

  /* إخفاء لوحة «التنبيهات الذكية» القديمة من الشاشات اللي لسه فيها */
  var sweepT = null;
  function sweepSoon() { if (sweepT) return; sweepT = setTimeout(function () { sweepT = null; sweepOld(); }, 180); }
  function sweepOld() {
    try {
      var ps = document.querySelectorAll('.panel');
      Array.prototype.forEach.call(ps, function (p) {
        var h = p.querySelector('.panel-head h2, .panel-head h3, .panel-head b');
        if (!h) return;
        if (String(h.textContent || '').trim() === 'التنبيهات الذكية') {
          if (p.parentNode) p.parentNode.removeChild(p);
        }
      });
    } catch (e) {}
  }

  function install() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-np]') : null;
      if (!el) { setTimeout(sweepOld, 60); return; }
      if (!document.getElementById('npRoot')) return;
      e.preventDefault(); e.stopPropagation();
      var act = el.getAttribute('data-np');
      if (act === 'refresh') { go(); return; }
      if (act === 'tab') { FILTER = el.getAttribute('data-v') || 'all'; go(); return; }
      if (act === 'open') { go(el.getAttribute('data-route')); return; }
      if (act === 'dismiss') { dismiss(el.getAttribute('data-key')); toast('التنبيه اتشال من القائمة'); go(); return; }
      if (act === 'snooze') { snooze(el.getAttribute('data-key'), 1); toast('هيرجع بكرة'); go(); return; }
      if (act === 'unmute') { unmute(el.getAttribute('data-key')); toast('التنبيه رجع'); go(); return; }
    }, true);
    window.addEventListener('hashchange', function () { setTimeout(sweepOld, 200); });
    try {
      var host = document.getElementById('view') || document.body;
      if (host && window.MutationObserver) new MutationObserver(sweepSoon).observe(host, { childList: true, subtree: true });
    } catch (e) {}
  }

  window.QNotifyPro = { ROUTE: ROUTE, render: render, alerts: alerts, muted: muted, dismiss: dismiss, snooze: snooze, unmute: unmute, sweep: sweepOld };

  function reg() {
    if (!window.QShell || !window.QShell.registerScreen) return false;
    window.QShell.registerScreen(ROUTE, { label: 'التنبيهات', group: 'الشغل اليومي', icon: 'analytics', render: render });
    return true;
  }
  if (!reg()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reg);
    else setTimeout(reg, 400);
  }
  install();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(sweepOld, 1500); });
  else setTimeout(sweepOld, 1500);
})();
