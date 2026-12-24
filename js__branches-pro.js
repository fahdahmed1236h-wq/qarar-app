/* QARAR 2 — js__branches-pro.js
   وحدة «الفروع برو»: قائمة الفروع + مؤشرات كل فرع (مبيعات · مصاريف · قيمة مخزون) + تبديل الفرع النشط.
   بتقرا: QBranch.branches/active/key · بيانات كل فرع بمفاتيحه · QInvoices.all() · QCashbox · QD (أصناف وطلبات) · expenses.v1
   بتكتب: QBranch.add/setActive · إعدادات الفرع في kv (branch.settings@<id>) · قائمة الفروع نفسها في kv عند التعديل/الحذف
   قواعد: QSec.guard قبل أي تعديل · أرقام لاتينية · مفيش نص إنجليزي في الواجهة · مفيش بيانات وهمية.
   المبيعات من مصدر واحد: QInvoices.all() — مفيش جمع فواتير من مكان تاني. */
(function () {
  'use strict';

  var ROUTE = 'branches-pro';
  var TITLE = 'الفروع برو';
  var GROUP = 'إعدادات المحل';
  var KV_SET = 'branch.settings';   /* إعدادات الفرع: branch.settings@<id> */
  var KV_LIST = 'branches';         /* قائمة الفروع — نفس مفتاح QBranch */
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  /* أسماء المفاتيح اللي الوحدات بتخزّنها لكل فرع على حدة (المفتاح + @الفرع) */
  var KEYLABELS = {
    workshop: 'الورش', devices: 'الأجهزة', mokawalat: 'المقاولات', payroll: 'المرتبات',
    wear: 'الملابس', sebaka: 'السباكة', pharm: 'الصيدلية', pharmacy: 'الصيدلية', carpentry: 'النجارة',
    hadada: 'الحدادة', electric: 'الكهرباء', restaurant: 'المطعم', rest: 'المطعم', stock: 'المخزون', shortages: 'نواقص السوق',
    'retail.invoices': 'فواتير الكاشير', 'retail.items': 'أصناف الكاشير', 'retail.tx': 'حركة الكاشير',
    'retail.shifts': 'ورديات الكاشير', 'retail.cn': 'إشعارات دائنة', 'retail.stocktakes': 'جرد الكاشير',
    orders: 'الطلبات', invoices: 'الفواتير'
  };

  /* ================= أدوات ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(num(n))).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function pct(x) { return Math.round(num(x) * 100) + '٪'; }
  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/^الفرع\s+/, '')
      .replace(/\s+/g, ' ').trim();
  }
  function today() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function monthKey() { return today().slice(0, 7); }
  function monthLabel(m) { var p = String(m).split('-'); return MONTHS[(+p[1]) - 1] + ' ' + p[0]; }
  function kv(k) { try { return window.QStore.kv(k); } catch (e) { return null; } }
  function setKv(k, v) { try { return window.QStore.setKv(k, v) !== false; } catch (e) { return false; } }
  function toast(m, bad) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(m, bad ? 3600 : 2400); } catch (e) {} }
  function audit(t) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, { module: 'branches' }); } catch (e) {} }
  function refresh() { try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {} }

  /* ================= الصلاحيات ================= */
  function canMoney() { try { return !window.QSec || !window.QSec.can || window.QSec.can('money'); } catch (e) { return true; } }
  function canSettings() { try { return !window.QSec || !window.QSec.can || window.QSec.can('settings'); } catch (e) { return true; } }
  function canOther() { try { return !window.QSec || !window.QSec.can || window.QSec.can('otherBranches'); } catch (e) { return true; } }
  function myBranch() { try { return (window.QSec && window.QSec.branchOf) ? (window.QSec.branchOf() || '') : ''; } catch (e) { return ''; } }
  function guardSettings(what) {
    if (!window.QSec || !window.QSec.guard) return { ok: true };
    return window.QSec.guard('settings', what || 'إدارة الفروع');
  }
  /* الأرقام المالية بتتخفي لو الدور مش مسموح له */
  function m(v) { return canMoney() ? money(v) : '•••'; }

  /* ================= الفروع ================= */
  function list() {
    try { var l = (window.QBranch && window.QBranch.branches()) || []; return Array.isArray(l) ? l.slice() : []; } catch (e) { return []; }
  }
  function activeId() { try { return (window.QBranch && window.QBranch.active()) || ''; } catch (e) { return ''; } }
  function byId(id) { var l = list(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function saveList(l) { return setKv(KV_LIST, l); }
  function branchSettings(id) {
    var s = kv(KV_SET + '@' + id);
    return (s && typeof s === 'object') ? s : { target: 0, note: '' };
  }
  function saveBranchSettings(id, s) { return setKv(KV_SET + '@' + id, s); }

  /* اسم فرع أو «الرئيسي» أو معرّف → معرّف الفرع. «الرئيسي» = أول فرع رئيسي */
  function matchBranch(ref, l) {
    if (!ref) return '';
    var raw = String(ref), n = norm(raw);
    for (var i = 0; i < l.length; i++) if (l[i].id === raw) return l[i].id;
    for (var j = 0; j < l.length; j++) if (norm(l[j].name) === n) return l[j].id;
    if (n === 'الرئيسي' || n === 'رئيسي' || n === 'main') {
      for (var k = 0; k < l.length; k++) if (norm(l[k].name).indexOf('رئيسي') > -1) return l[k].id;
      return l.length ? l[0].id : '';
    }
    return '';
  }

  /* ================= مصادر الأرقام ================= */
  function invoices() {
    /* شاشة الفروع بتحسب كل الفروع مع بعض — مش الفرع النشط بس (Origin) */
    try {
      if (!window.QInvoices || !window.QInvoices.all) return [];
      try { return window.QInvoices.all({ allBranches: true }) || []; } catch (e1) { return window.QInvoices.all() || []; }
    } catch (e) { return []; }
  }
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
  function invTotal(x) {
    try { if (window.QInvoices && window.QInvoices.calc) return num(window.QInvoices.calc(x).total); } catch (e) {}
    return num(x && x.total);
  }
  function invDay(x) {
    if (x && window.QInvoices && window.QInvoices.dayOf && (x.at || x.no)) return window.QInvoices.dayOf(x);
    return dayLocal(x && (x.date || x.at || ''));
  }
  function orderIndex() {
    var o = {}, l = [];
    try { l = (window.QD.load() || {}).orders || []; } catch (e) { l = []; }
    l.forEach(function (x) { if (x && x.id) o[x.id] = x; });
    return { byId: o, list: l };
  }
  function cashMoves() {
    try { var cb = window.QCashbox && window.QCashbox.load ? window.QCashbox.load() : null; return (cb && cb.moves) || []; } catch (e) { return []; }
  }
  function itemsList() {
    try { var d = window.QD.load() || {}; return Array.isArray(d.items) ? d.items : []; } catch (e) { return []; }
  }
  function stockValue(items) {
    return (items || []).reduce(function (a, i) { return a + num(i.stock) * num(i.cost); }, 0);
  }
  function expenseItems() {
    var d = kv('expenses.v1');
    return (d && Array.isArray(d.items)) ? d.items.filter(Boolean) : [];
  }

  /* الفاتورة بتتنسِب للفرع: فرع صريح على الفاتورة · الطلب اللي جت منه · اسم الفرع في الملاحظة */
  function invBranch(x, l, oidx) {
    if (!x) return '';
    if (x.branchId) { var a = matchBranch(x.branchId, l); if (a) return a; }
    if (x.branch) { var b = matchBranch(x.branch, l); if (b) return b; }
    if (x.orderId && oidx.byId[x.orderId] && oidx.byId[x.orderId].branch) {
      var c = matchBranch(oidx.byId[x.orderId].branch, l);
      if (c) return c;
    }
    var note = String(x.note || '');
    if (note) {
      for (var i = 0; i < l.length; i++) {
        var nm = String(l[i].name || '');
        if (nm.length >= 3 && note.indexOf(nm) > -1) return l[i].id;
      }
    }
    return '';
  }

  /* محتوى مفتاح فرع: فاضي ولا لأ */
  function hasContent(v) {
    if (v == null) return false;
    if (Array.isArray(v)) return v.length > 0;
    if (typeof v === 'string') return v.trim() !== '';
    if (typeof v === 'number') return v !== 0;
    if (typeof v === 'object') {
      if (Array.isArray(v.items)) return v.items.length > 0;
      if (Array.isArray(v.moves)) return v.moves.length > 0;
      if (Array.isArray(v.rows)) return v.rows.length > 0;
      return Object.keys(v).length > 0;
    }
    return false;
  }
  function kvKeys() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('qarar2.kv.') !== 0) continue;
        out.push(k.slice('qarar2.kv.'.length));
      }
    } catch (e) {}
    return out;
  }
  function branchKeyData(id) {
    var out = [];
    kvKeys().forEach(function (k) {
      var tail = '@' + id;
      if (k.length <= tail.length || k.slice(-tail.length) !== tail) return;
      var base = k.slice(0, k.length - tail.length);
      if (base === KV_SET) return;
      if (!hasContent(kv(k))) return;
      out.push(KEYLABELS[base] || 'بيانات وحدة إضافية');
    });
    return out;
  }
  function globalKeyData() {
    var out = [];
    kvKeys().forEach(function (k) {
      if (k.indexOf('@') > -1) return;
      if (k === KV_LIST || k === KV_SET || k === 'security' || k === 'audit') return;
      if (k.indexOf('backup') === 0 || k.indexOf('sub') === 0) return;
      if (!KEYLABELS[k]) return;
      if (!hasContent(kv(k))) return;
      out.push(KEYLABELS[k]);
    });
    return out;
  }

  /* بيانات الفرع اللي بتمنع الحذف */
  function branchData(id, ctx) {
    var b = byId(id), nm = b ? norm(b.name) : '', out = [];
    if (!ctx) ctx = build();
    var st = null;
    ctx.stats.forEach(function (s) { if (s.id === id) st = s; });
    if (st && st.invCount) out.push({ label: 'فواتير', detail: fmt(st.invCount) + ' فاتورة' });
    var mv = ctx.moves.filter(function (x) { return matchBranch(x.branch, ctx.list) === id; }).length;
    if (mv) out.push({ label: 'حركات خزنة', detail: fmt(mv) + ' حركة' });
    var od = ctx.orders.list.filter(function (x) { return x && x.branch && matchBranch(x.branch, ctx.list) === id; }).length;
    if (od) out.push({ label: 'طلبات', detail: fmt(od) + ' طلب' });
    branchKeyData(id).forEach(function (lb) { out.push({ label: lb, detail: 'بيانات محفوظة' }); });
    return out;
  }

  /* ================= بناء الأرقام ================= */
  function build() {
    var l = list(), aid = activeId(), mk = monthKey();
    var oidx = orderIndex();
    var inv = invoices();
    var moves = cashMoves();
    var items = itemsList();
    var globalInv = stockValue(items);

    var stats = l.map(function (b) {
      return { id: b.id, b: b, sales: 0, expenses: 0, invCount: 0, inv: null, keys: [], on: b.id === aid };
    });
    var index = {};
    stats.forEach(function (s) { index[s.id] = s; });

    /* المبيعات: مصدر واحد QInvoices.all() */
    var allSales = 0, allInvCount = 0;
    inv.forEach(function (x) {
      if (!x) return;
      if (String(x.status || '') === 'ملغية') return;
      var day = invDay(x);
      if (String(day).slice(0, 7) !== mk) return;
      var total = invTotal(x);
      allSales += total;
      allInvCount += 1;
      var bid = invBranch(x, l, oidx);
      if (bid && index[bid]) { index[bid].sales += total; index[bid].invCount += 1; }
    });

    /* المصاريف: حركات الخزنة المدفوعة فعلًا (بتاعة الفرع) */
    var allExp = 0;
    moves.forEach(function (x) {
      if (!x) return;
      if (x.type !== 'مصروف' && x.type !== 'مصروف ثابت') return;
      if (dayLocal(x.ts).slice(0, 7) !== mk) return;
      var amt = num(x.amount);
      allExp += amt;
      var bid = matchBranch(x.branch, l);
      if (bid && index[bid]) index[bid].expenses += amt;
    });

    /* المخزون (Origin): كل صنف بيتحسب على فرعه، واللي من غير فرع يفضل «غير منسوب»
       بدل ما يتلخبط في فرع. مستند items@<فرع> بيضيف بس الأصناف اللي مش في
       القايمة المركزية (بالـid) عشان مراية نفس الصنف ما تتحسبش مرتين. */
    var branchInvSum = 0, unscopedInv = 0;
    var byBranchItems = {}, centralIds = {};
    stats.forEach(function (s) { byBranchItems[s.id] = []; });
    items.forEach(function (it) {
      if (it && it.id != null) centralIds[String(it.id)] = 1;
      var bid = '';
      try { bid = window.QScope ? window.QScope.idOf(it) : ''; } catch (e) {}
      if (!bid) bid = matchBranch(it && (it.branch || it.branchId || it.bid), l);
      if (bid && byBranchItems[bid]) byBranchItems[bid].push(it);
      else unscopedInv += num(it && it.stock) * num(it && it.cost);
    });
    stats.forEach(function (s) {
      var doc = kv('items@' + s.id);
      var keyedOnly = (doc && Array.isArray(doc.items))
        ? doc.items.filter(function (it) { return !(it && it.id != null && centralIds[String(it.id)]); }) : [];
      s.inv = stockValue(byBranchItems[s.id]) + stockValue(keyedOnly);
      branchInvSum += s.inv;
    });

    stats.forEach(function (s) { s.net = s.sales - s.expenses; s.keys = branchKeyData(s.id); });

    var assignedSales = stats.reduce(function (a, s) { return a + s.sales; }, 0);
    var assignedExp = stats.reduce(function (a, s) { return a + s.expenses; }, 0);
    var un = {
      sales: Math.max(0, allSales - assignedSales),
      expenses: Math.max(0, allExp - assignedExp),
      inv: unscopedInv,
      keys: globalKeyData()
    };
    un.net = un.sales - un.expenses;
    var unInvCount = Math.max(0, allInvCount - stats.reduce(function (a, s) { return a + s.invCount; }, 0));

    /* فرع واحد: كل حاجة بتتحسب عليه — مجموع الفروع = الإجمالي بالظبط */
    if (stats.length === 1) {
      stats[0].sales += un.sales; stats[0].expenses += un.expenses; stats[0].invCount += unInvCount;
      stats[0].net = stats[0].sales - stats[0].expenses;
      stats[0].inv = (stats[0].inv || 0) + un.inv; /* فرع واحد: غير المنسوب بتاعه */
      un.sales = 0; un.expenses = 0; un.net = 0; un.inv = 0; unInvCount = 0;
    }

    var pending = expenseItems().filter(function (x) {
      if (x.paid) return false;
      return dayLocal(x.due || '').slice(0, 7) === mk;
    }).reduce(function (a, x) { return a + num(x.amount); }, 0);

    var totals = {
      sales: stats.reduce(function (a, s) { return a + s.sales; }, 0) + un.sales,
      expenses: stats.reduce(function (a, s) { return a + s.expenses; }, 0) + un.expenses,
      inv: stats.reduce(function (a, s) { return a + (s.inv || 0); }, 0) + un.inv, /* مركزي + فرعي فقط، من غير مرايا */
      count: stats.length
    };
    totals.net = totals.sales - totals.expenses;

    return { list: l, active: aid, stats: stats, un: un, unInvCount: unInvCount, totals: totals,
      globalInv: globalInv, pending: pending, month: mk, moves: moves, orders: oidx, items: items };
  }

  /* ================= الرسم ================= */
  function injectCss() {
    if (document.getElementById('bpStyle')) return;
    var st = document.createElement('style');
    st.id = 'bpStyle';
    st.textContent = '' +
      '.bp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(178px,1fr));gap:14px;margin-bottom:16px}' +
      '.bp-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(272px,1fr));gap:12px}' +
      '.bp-card{padding:14px;display:flex;flex-direction:column;position:relative}' +
      '.bp-card.on{border-color:rgba(255,199,0,.45);box-shadow:0 0 0 1px rgba(255,199,0,.18) inset}' +
      '.bp-top{display:flex;align-items:flex-start;gap:8px}' +
      '.bp-name{font-size:15px;font-weight:800;line-height:1.4}' +
      '.bp-meta{font-size:11.5px;color:var(--dim);margin-top:5px;line-height:1.8}' +
      '.bp-mini{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:12px}' +
      '.bp-mini>div{background:rgba(255,255,255,.035);border:1px solid var(--line);border-radius:10px;padding:8px 9px}' +
      '.bp-mini .l{font-size:10px;color:var(--dim);line-height:1.5}' +
      '.bp-mini .v{font-size:13px;font-weight:800;margin-top:5px;font-variant-numeric:tabular-nums;letter-spacing:-.01em}' +
      '.bp-bar{height:6px;border-radius:99px;background:rgba(255,255,255,.08);overflow:hidden;margin-top:10px}' +
      '.bp-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--gold),var(--gold2))}' +
      '.bp-line{font-size:11px;color:var(--dim);margin-top:9px;line-height:1.8}' +
      '.bp-acts{display:flex;gap:6px;margin-top:auto;padding-top:12px;flex-wrap:wrap}' +
      '.bp-acts .btn{flex:0 0 auto}' +
      '.bp-empty{padding:26px 16px;text-align:center;color:var(--muted);font-size:13px;line-height:2}' +
      '.bp-form{display:grid;grid-template-columns:1fr 1fr;gap:12px}' +
      '.bp-form label{display:block}' +
      '.bp-form .qm-lbl{margin-bottom:6px}' +
      '.bp-note{font-size:11.5px;color:var(--dim);line-height:2}' +
      '.bp-note b{color:var(--text)}' +
      '@media(max-width:760px){.bp-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.bp-kpis>.kpi:nth-child(5){grid-column:1/-1}}' +
      '@media(max-width:560px){.bp-mini{grid-template-columns:repeat(2,1fr)}.bp-mini>div:nth-child(3){grid-column:1/-1}.bp-form{grid-template-columns:1fr}}';
    document.head.appendChild(st);
  }

  function headHtml(d) {
    return '<div class="page-head"><div><h1>الفروع</h1>' +
      '<div class="desc">كل فرع بمبيعاته ومصاريفه ومخزونه · الفرع النشط هو اللي شاشات التطبيق بتقرا بياناته · ' + esc(monthLabel(d.month)) + '</div></div>' +
      '<div class="actions">' +
      '<button class="btn" data-bp="reload">تحديث الأرقام</button>' +
      '<button class="btn primary" data-bp="add">فرع جديد</button></div></div>';
  }

  function kpi(label, value, detail) {
    return '<div class="kpi"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(detail) + '</div></div>';
  }

  function kpisHtml(d) {
    var act = byId(d.active);
    return '<div class="bp-kpis">' +
      kpi('الفروع', fmt(d.totals.count), act ? 'النشط: ' + act.name : 'مفيش فرع نشط — كل الشاشات على «كل الفروع»') +
      kpi('مبيعات الشهر', m(d.totals.sales), 'من فواتير ' + monthLabel(d.month)) +
      kpi('مصاريف الشهر', m(d.totals.expenses), 'المدفوع من الخزنة') +
      kpi('صافي الشهر', m(d.totals.net), 'مبيعات ناقص مصاريف') +
      kpi('قيمة المخزون', m(d.totals.inv), 'المخزون الحالي بالتكلفة') +
      '</div>';
  }

  function activeHtml(d) {
    if (!d.list.length) return '';
    var opts = '<option value="">كل الفروع — من غير فرع نشط</option>' + d.list.map(function (b) {
      return '<option value="' + esc(b.id) + '"' + (b.id === d.active ? ' selected' : '') + '>' + esc(b.name) + '</option>';
    }).join('');
    var cur = byId(d.active);
    return '<div class="panel"><div class="panel-head"><h2>الفرع النشط</h2><div class="spacer"></div>' +
      '<span class="chip">' + (cur ? esc(cur.name) : 'كل الفروع') + '</span></div>' +
      '<div style="padding:14px;display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">' +
      '<label style="flex:1;min-width:220px"><div class="fl">الفرع اللي شغال عليه دلوقتي</div>' +
      '<select class="input" id="bpSel">' + opts + '</select></label>' +
      '<button class="btn primary" id="bpApply">تبديل الفرع</button>' +
      '<div class="bp-note" style="flex:1;min-width:240px">التبديل بيغيّر بيانات الشاشات اللي بتخزّن بمفتاح الفرع ' +
      '(الورش · الأجهزة · المقاولات · المرتبات · الصيدلية · المطعم …) وشاشة لوحة المالك. ' +
      '«كل الفروع» بيرجّعك للبيانات العامة اللي اتسجلت قبل ما تفتح أي فرع.</div>' +
      '</div></div>';
  }

  function cardHtml(s, d) {
    var b = s.b;
    var set = branchSettings(b.id);
    var target = num(set.target);
    var meta = [];
    if (b.addr) meta.push(b.addr);
    if (b.phone) meta.push(b.phone);
    if (b.manager) meta.push('المسؤول: ' + b.manager);
    var invTxt = s.inv == null
      ? '<span title="المخزون مركزي — مش متقسّم على فروع">مركزي</span>'
      : m(s.inv);
    var bar = '';
    if (target > 0) {
      var p = Math.max(0, Math.min(1, s.sales / target));
      bar = '<div class="bp-bar"><i style="width:' + Math.round(p * 100) + '%"></i></div>' +
        '<div class="bp-line">هدف الشهر ' + m(target) + ' · اتحقق ' + pct(p) + '</div>';
    } else {
      bar = '<div class="bp-bar"><i style="width:0"></i></div>' +
        '<div class="bp-line">مفيش هدف شهري — حطه من «تعديل»</div>';
    }
    return '<div class="panel bp-card' + (s.on ? ' on' : '') + '">' +
      '<div class="bp-top"><div style="flex:1"><div class="bp-name">' + esc(b.name) + '</div>' +
      '<div class="bp-meta">' + (meta.length ? esc(meta.join(' · ')) : 'مفيش عنوان ولا مسؤول') + '</div></div>' +
      (s.on ? '<span class="tag ok">نشط</span>' : '') + '</div>' +
      '<div class="bp-mini">' +
      '<div><div class="l">مبيعات الشهر</div><div class="v">' + m(s.sales) + '</div></div>' +
      '<div><div class="l">مصاريف الشهر</div><div class="v">' + m(s.expenses) + '</div></div>' +
      '<div><div class="l">قيمة المخزون</div><div class="v">' + invTxt + '</div></div>' +
      '</div>' + bar +
      '<div class="bp-line">' + (s.keys.length ? 'بيانات بمفاتيح الفرع: ' + esc(s.keys.join('، ')) : 'مفيش بيانات محفوظة على مفتاح الفرع ده') + '</div>' +
      '<div class="bp-acts">' +
      (s.on
        ? '<span class="tag ok" style="align-self:center;padding:6px 10px">شغال عليه دلوقتي</span>'
        : '<button class="btn sm primary" data-bp="switch" data-id="' + esc(b.id) + '">خليه النشط</button>') +
      '<button class="btn sm" data-bp="edit" data-id="' + esc(b.id) + '">تعديل</button>' +
      '<button class="btn sm ghost" data-bp="del" data-id="' + esc(b.id) + '">حذف</button>' +
      '</div></div>';
  }

  function cardsHtml(d) {
    if (!d.list.length) {
      return '<div class="panel" style="margin-top:14px"><div class="bp-empty">مفيش فروع مسجلة لسه.<br>' +
        'ضيف أول فرع وهتلاقي مبيعاته ومصاريفه ومخزونه بتتحسب لوحدها من بيانات التطبيق.<br>' +
        '<button class="btn primary" style="margin-top:12px" data-bp="add">ضيف فرع</button></div></div>';
    }
    return '<div class="bp-grid" style="margin-top:14px">' + d.stats.map(function (s) { return cardHtml(s, d); }).join('') + '</div>';
  }

  function tableHtml(d) {
    if (!d.list.length) return '';
    var rows = d.stats.map(function (s) {
      var share = d.totals.sales > 0 ? s.sales / d.totals.sales : 0;
      return '<tr><td><b>' + esc(s.b.name) + '</b>' + (s.on ? ' <span class="tag ok">نشط</span>' : '') + '</td>' +
        '<td class="num">' + m(s.sales) + '</td>' +
        '<td class="num">' + m(s.expenses) + '</td>' +
        '<td class="num">' + m(s.net) + '</td>' +
        '<td class="num">' + (s.inv == null ? '—' : m(s.inv)) + '</td>' +
        '<td class="num">' + pct(share) + '</td>' +
        '<td>' + (s.on ? '<span class="tag ok">شغال عليه</span>'
          : '<button class="btn sm" data-bp="switch" data-id="' + esc(s.b.id) + '">تبديل</button>') + '</td></tr>';
    }).join('');

    var unRow = '';
    if (d.list.length > 1 && (d.un.sales || d.un.expenses || d.un.inv)) {
      var shareU = d.totals.sales > 0 ? d.un.sales / d.totals.sales : 0;
      unRow = '<tr><td><b>غير منسوب لفرع</b><div style="font-size:10.5px;color:var(--dim)">مبيعات مسجلة من غير فرع · مخزون مركزي</div></td>' +
        '<td class="num">' + m(d.un.sales) + '</td>' +
        '<td class="num">' + m(d.un.expenses) + '</td>' +
        '<td class="num">' + m(d.un.net) + '</td>' +
        '<td class="num">' + m(d.un.inv) + '</td>' +
        '<td class="num">' + pct(shareU) + '</td><td></td></tr>';
    }

    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مقارنة الفروع</h2>' +
      '<div class="spacer"></div><span class="chip">' + esc(monthLabel(d.month)) + '</span>' +
      '<span class="chip">' + fmt(d.totals.count) + ' فرع</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr>' +
      '<th>الفرع</th><th>مبيعات الشهر</th><th>مصاريف الشهر</th><th>الصافي</th><th>قيمة المخزون</th><th>من إجمالي المبيعات</th><th></th>' +
      '</tr></thead><tbody>' + rows + unRow + '</tbody>' +
      '<tfoot><tr><td><b>الإجمالي</b></td>' +
      '<td class="num"><b>' + m(d.totals.sales) + '</b></td>' +
      '<td class="num"><b>' + m(d.totals.expenses) + '</b></td>' +
      '<td class="num"><b>' + m(d.totals.net) + '</b></td>' +
      '<td class="num"><b>' + m(d.totals.inv) + '</b></td><td class="num">100٪</td><td></td></tr></tfoot>' +
      '</table></div></div>';
  }

  function notesHtml(d) {
    var lines = [];
    lines.push('<b>منين الأرقام:</b> المبيعات من فواتير التطبيق (مصدر واحد) · المصاريف من حركات الخزنة المدفوعة · قيمة المخزون من تكلفة الأصناف الحالية.');
    if (d.list.length === 1) {
      lines.push('<b>فرع واحد:</b> كل حاجة بتتحسب على الفرع ده، فمجموع الفروع = الإجمالي بالظبط.');
    } else if (d.list.length > 1) {
      lines.push('<b>أكتر من فرع:</b> الفاتورة بتتنسِب للفرع لو عليها فرع، أو جاية من طلب بفرعه، أو مكتوب اسمها في ملاحظاتها. اللي مش منسوب بيظهر في صف لوحده عشان المجموع يفضل مظبوط.');
    }
    if (d.pending > 0) lines.push('<b>مصاريف مسجلة لسه متدفعتش:</b> ' + m(d.pending) + ' في ' + monthLabel(d.month) + ' — مش محسوبة فوق لأنها ما خرجتش من الخزنة بعد.');
    if (d.list.length && d.un.keys.length) lines.push('<b>بيانات على «كل الفروع»:</b> ' + esc(d.un.keys.join('، ')) + ' — دي اتسجلت قبل ما تفتح فرع، مش هتظهر جوه أي فرع لحد ما تنقلها.');
    if (!canMoney()) lines.push('<b>الأرقام مخفية:</b> دورك مش مسموح له يشوف الفلوس.');
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>قاعدة الحساب</h2></div>' +
      '<div style="padding:14px" class="bp-note">' + lines.map(function (x) { return '<div style="margin-bottom:6px">' + x + '</div>'; }).join('') + '</div></div>';
  }

  function render() {
    injectCss();
    var v = $('view');
    if (!v) return;
    var d = build();
    v.innerHTML = headHtml(d) + kpisHtml(d) + activeHtml(d) + cardsHtml(d) + tableHtml(d) + notesHtml(d);
    v.setAttribute('data-bp', '1');
    var crumb = $('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>الفروع</b>';
    bind();
    try { window.scrollTo(0, 0); } catch (e) {}
  }

  /* ================= الأفعال ================= */
  function doSwitch(id) {
    var l = list(), b = byId(id);
    if (id) {
      if (!b) return toast('الفرع مش موجود', true);
      var mine = myBranch();
      if (mine && norm(mine) !== norm(b.name) && !canOther()) {
        return toast('مش مسموح — الفرع ده مش فرعك، ومحتاج صلاحية «فروع تانية»', true);
      }
    }
    if (window.QBranch && window.QBranch.setActive) window.QBranch.setActive(id || '');
    else setKv('branch', id || '');
    try { if (window.QBranch && window.QBranch.renderSwitch) window.QBranch.renderSwitch(); } catch (e) {}
    audit(id ? ('تبديل الفرع النشط إلى: ' + (b ? b.name : id)) : 'تبديل الفرع النشط إلى: كل الفروع');
    toast(id ? ('اتبدّل الفرع: ' + (b ? b.name : '')) : 'رجعت لكل الفروع');
    refresh();
    render();
  }

  function openAdd() {
    var g = guardSettings('إضافة فرع');
    if (!g.ok) return toast(g.msg, true);
    if (!window.QUI || !window.QUI.modal) return;
    window.QUI.modal({
      title: 'فرع جديد', sub: 'الاسم إجباري — الباقي تقدر تكمله بعدين',
      okText: 'ضيف الفرع',
      body: '<div class="bp-form">' +
        '<label><span class="qm-lbl">اسم الفرع</span><input class="input" id="bpName" placeholder="مثال: فرع إمبابة"></label>' +
        '<label><span class="qm-lbl">التليفون</span><input class="input" id="bpPhone" dir="ltr" inputmode="tel" placeholder="01000000000"></label>' +
        '<label><span class="qm-lbl">العنوان</span><input class="input" id="bpAddr" placeholder="الشارع / المنطقة"></label>' +
        '<label><span class="qm-lbl">المسؤول</span><input class="input" id="bpMgr" placeholder="اسم مدير الفرع"></label>' +
        '<label><span class="qm-lbl">هدف الشهر (جنيه)</span><input class="input" id="bpTarget" inputmode="numeric" placeholder="اختياري"></label>' +
        '</div>' +
        '<div class="qm-note" style="margin-top:12px">الفرع بيتضاف فورًا وبيتحفظ على الجهاز. مش هيبقى نشط لوحده — انت اللي بتختار.</div>',
      onOk: function (h, api) {
        var name = String((h.querySelector('#bpName') || {}).value || '').trim();
        if (!name) { api.msg('اكتب اسم الفرع', true); return false; }
        if (list().some(function (x) { return norm(x.name) === norm(name); })) { api.msg('فيه فرع بنفس الاسم بالفعل', true); return false; }
        var b = null;
        try { b = window.QBranch.add({ name: name, addr: h.querySelector('#bpAddr').value, phone: h.querySelector('#bpPhone').value, manager: h.querySelector('#bpMgr').value }); } catch (e) { b = null; }
        if (!b) {
          var l = list();
          b = { id: 'BR-' + String(Date.now()).slice(-6), name: name, addr: h.querySelector('#bpAddr').value,
            phone: h.querySelector('#bpPhone').value, manager: h.querySelector('#bpMgr').value, type: 'فرع', created: today() };
          l.push(b);
          if (!saveList(l)) { api.msg('الحفظ فشل — راجع مساحة المتصفح', true); return false; }
        }
        var t = num(h.querySelector('#bpTarget').value);
        if (t > 0) saveBranchSettings(b.id, { target: t, note: '' });
        audit('إضافة فرع: ' + name);
        toast('اتضاف الفرع: ' + name);
        render();
      }
    });
  }

  function openEdit(id) {
    var g = guardSettings('تعديل فرع');
    if (!g.ok) return toast(g.msg, true);
    var b = byId(id);
    if (!b) return toast('الفرع مش موجود', true);
    var set = branchSettings(id);
    window.QUI.modal({
      title: 'تعديل الفرع', sub: esc(b.name),
      okText: 'حفظ',
      body: '<div class="bp-form">' +
        '<label><span class="qm-lbl">اسم الفرع</span><input class="input" id="bpName" value="' + esc(b.name) + '"></label>' +
        '<label><span class="qm-lbl">التليفون</span><input class="input" id="bpPhone" dir="ltr" inputmode="tel" value="' + esc(b.phone || '') + '"></label>' +
        '<label><span class="qm-lbl">العنوان</span><input class="input" id="bpAddr" value="' + esc(b.addr || '') + '"></label>' +
        '<label><span class="qm-lbl">المسؤول</span><input class="input" id="bpMgr" value="' + esc(b.manager || '') + '"></label>' +
        '<label><span class="qm-lbl">هدف الشهر (جنيه)</span><input class="input" id="bpTarget" inputmode="numeric" value="' + (num(set.target) || '') + '"></label>' +
        '<label><span class="qm-lbl">ملاحظة</span><input class="input" id="bpNote" value="' + esc(set.note || '') + '" placeholder="اختياري"></label>' +
        '</div>' +
        '<div class="qm-note" style="margin-top:12px">الهدف بيتخزّن في إعدادات الفرع على الجهاز. تغيير الاسم بيغيّر الاسم في كل الشاشات.</div>',
      onOk: function (h, api) {
        var name = String(h.querySelector('#bpName').value || '').trim();
        if (!name) { api.msg('اكتب اسم الفرع', true); return false; }
        if (list().some(function (x) { return x.id !== id && norm(x.name) === norm(name); })) { api.msg('فيه فرع تاني بنفس الاسم', true); return false; }
        var l = list(), ok = false;
        l.forEach(function (x) {
          if (x.id !== id) return;
          x.name = name;
          x.addr = String(h.querySelector('#bpAddr').value || '').trim();
          x.phone = String(h.querySelector('#bpPhone').value || '').trim();
          x.manager = String(h.querySelector('#bpMgr').value || '').trim();
          ok = true;
        });
        if (!ok) { api.msg('الفرع مش موجود', true); return false; }
        if (!saveList(l)) { api.msg('الحفظ فشل — راجع مساحة المتصفح', true); return false; }
        if (!saveBranchSettings(id, { target: num(h.querySelector('#bpTarget').value), note: String(h.querySelector('#bpNote').value || '').trim() })) {
          api.msg('إعدادات الفرع ما اتحفظتش', true); return false;
        }
        try { if (window.QBranch && window.QBranch.renderSwitch) window.QBranch.renderSwitch(); } catch (e) {}
        audit('تعديل فرع: ' + name);
        toast('اتحفظت بيانات الفرع');
        render();
      }
    });
  }

  function openDelete(id) {
    var g = guardSettings('حذف فرع');
    if (!g.ok) return toast(g.msg, true);
    var b = byId(id);
    if (!b) return toast('الفرع مش موجود', true);
    if (id === activeId()) {
      return window.QUI.modal({
        title: 'مش هينفع تحذف الفرع النشط',
        sub: esc(b.name),
        okText: 'فهمت', cancelText: 'قفل',
        body: '<div class="qm-note">الفرع ده هو اللي شغال عليه دلوقتي. بدّل لفرع تاني (أو «كل الفروع») الأول، وبعدين احذفه.</div>'
      });
    }
    var d = build();
    var data = branchData(id, d);
    if (data.length) {
      return window.QUI.modal({
        title: 'مش هينفع تحذف الفرع',
        sub: esc(b.name) + ' — عليه بيانات',
        okText: 'فهمت', cancelText: 'قفل',
        body: '<div class="qm-note" style="margin-bottom:10px">الحذف بيتقفل لو الفرع عليه أي بيانات. عشان تحذفه: انقل بياناته أو امسحها بنفسك من شاشاتها الأول.</div>' +
          '<table><thead><tr><th>نوع البيانات</th><th>اللي موجود</th></tr></thead><tbody>' +
          data.map(function (x) { return '<tr><td>' + esc(x.label) + '</td><td>' + esc(x.detail) + '</td></tr>'; }).join('') +
          '</tbody></table>'
      });
    }
    window.QUI.modal({
      title: 'حذف الفرع', sub: esc(b.name),
      okText: 'احذف الفرع', cancelText: 'إلغاء',
      body: '<div class="qm-note">الفرع ده مفيهوش أي بيانات مسجلة. الحذف بيشيله من القائمة بس، ومش بيرجع.</div>',
      onOk: function (h, api) {
        var l = list().filter(function (x) { return x.id !== id; });
        if (!saveList(l)) { api.msg('الحذف فشل — راجع مساحة المتصفح', true); return false; }
        setKv(KV_SET + '@' + id, null);
        try { if (window.QBranch && window.QBranch.renderSwitch) window.QBranch.renderSwitch(); } catch (e) {}
        audit('حذف فرع: ' + b.name);
        toast('اتحذف الفرع');
        render();
      }
    });
  }

  function bind() {
    var v = $('view');
    if (!v) return;
    v.querySelectorAll('[data-bp]').forEach(function (el) {
      el.onclick = function (ev) {
        ev.preventDefault();
        var act = el.getAttribute('data-bp');
        var id = el.getAttribute('data-id') || '';
        if (act === 'add') return openAdd();
        if (act === 'edit') return openEdit(id);
        if (act === 'del') return openDelete(id);
        if (act === 'switch') return doSwitch(id);
        if (act === 'reload') { toast('اتحدّثت الأرقام'); return render(); }
      };
    });
    var apply = $('bpApply'), sel = $('bpSel');
    if (apply && sel) {
      apply.onclick = function () { doSwitch(sel.value || ''); };
      sel.onchange = function () { doSwitch(sel.value || ''); };
    }
  }

  /* ================= التسجيل ================= */
  function register() {
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, { label: TITLE, group: GROUP, icon: 'projects', render: render });
      }
    } catch (e) {}
  }

  window.QBranchesPro = {
    route: ROUTE, render: render, build: build,
    switchTo: doSwitch, add: openAdd, edit: openEdit, remove: openDelete,
    data: function (id) { return branchData(id); },
    match: function (ref) { return matchBranch(ref, list()); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', register);
  else register();
  setTimeout(function () { try { register(); } catch (e) {} }, 1200);
})();
