/* QARAR 2 — بحث برو (Search Pro)
   طبقة بحث واحدة فوق التطبيق كله: أصناف، عملاء، فواتير، موردين، موظفين، أوامر شراء.
   بتقرا بس — QD / QInvoices.all() / QOps / QPurchasePro — ومابتكتبش أي حاجة.
   الافتتاح: Ctrl/⌘+K من أي شاشة، أو شاشة «البحث الشامل» من القائمة.
   كل الأرقام لاتينية، وكل النصوص عربي. */
(function () {
  'use strict';
  var ROUTE = 'search-pro';
  var TITLE = 'البحث الشامل';
  var MINQ = 2;
  var CAP_OV = 30, CAP_PAGE = 100;

  /* ================= أدوات ================= */
  function $(id) { return document.getElementById(id); }
  function lat(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function esc(s) {
    return lat(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; });
  }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { var v = Math.round(Number(n) || 0); return v.toLocaleString('en-US'); }
  function money(n) {
    var v = Math.round((Number(n) || 0) * 100) / 100;
    var body = Math.abs(v - Math.round(v)) > 0.005
      ? Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : fmt(Math.abs(v));
    return '\u2066' + (v < -0.005 ? '-' : '') + body + '\u2069 ج';
  }
  function arD(iso) {
    if (!iso) return '';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(iso); } catch (e) {}
    return lat(String(iso).slice(0, 10));
  }
  function norm(s) {
    return lat(s)
      .replace(/[\u064B-\u0652\u0640\u0670]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/[\u0649\u0626]/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\u0624/g, '\u0648')
      .replace(/[^\w\u0600-\u06FF]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  /* ================= الأنواع ================= */
  var ICONS = {
    items: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
    customers: 'M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 7a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM21 20v-1a4 4 0 0 0-3-3.9',
    invoices: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3',
    suppliers: 'M3 7h11v8H3zM14 10h4l3 3v2h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    employees: 'M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20a7 7 0 0 1 14 0',
    pos: 'M4 6h16M4 12h16M4 18h10',
    screens: 'M4 5h16v11H4zM9 20h6M12 16v4',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3'
  };
  function icon(k, cls) {
    return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + (ICONS[k] || ICONS.search) + '"/></svg>';
  }
  var TYPES = [
    { k: 'screens', t: 'شاشات' },
    { k: 'items', t: 'أصناف' },
    { k: 'customers', t: 'عملاء' },
    { k: 'invoices', t: 'فواتير' },
    { k: 'suppliers', t: 'موردين' },
    { k: 'employees', t: 'موظفين' },
    { k: 'pos', t: 'أوامر شراء' }
  ];
  var TYPE_LABEL = {};
  TYPES.forEach(function (t) { TYPE_LABEL[t.k] = t.t; });
  /* الصلاحيات: من غير «الفلوس» الأرقام بتتخبّى، ومن غير صلاحية المشتريات أوامر الشراء مش بتظهر */
  function perm(k) {
    try { if (window.QSec && window.QSec.can) return !!window.QSec.can(k); } catch (e) {}
    return true;
  }
  function maskMoney(v) { return perm('money') ? v : '•••'; }
  function types() {
    return TYPES.filter(function (t) { return t.k !== 'pos' || perm('purchase'); });
  }

  /* ================= قراءة البيانات (مفيش كتابة) ================= */
  var CACHE = { at: 0, recs: null };
  function data() { try { return (window.QD && window.QD.load) ? window.QD.load() : {}; } catch (e) { return {}; } }
  function arr(v) { return Array.isArray(v) ? v : []; }

  function collect() {
    var now = Date.now();
    if (CACHE.recs && now - CACHE.at < 1000) return CACHE.recs;
    var recs = [], D = data();

    /* الشاشات نفسها قابلة للبحث بالاسم الكامل والمرادفات — «مشتريات برو»
       لازم ترجع شاشة المشتريات، مش صفر عشان مفيش سجل بيانات بالاسم ده. */
    try {
      var scr = (window.QShell && window.QShell.screenList) ? window.QShell.screenList() : [];
      scr.forEach(function (sc) {
        if (!sc || !sc.id || sc.id === ROUTE) return;
        recs.push({
          type: 'screens', id: sc.id, rec: sc, title: sc.label,
          sub: 'شاشة · ' + (sc.group || ''),
          meta: 'افتح الشاشة',
          hay: [sc.label, sc.group, sc.id].concat(sc.aliases || []),
          pri: 8
        });
      });
    } catch (e0) {}

    arr(D.items).forEach(function (it) {
      if (!it) return;
      var nm = String(it.name || '').trim();
      if (!nm) return;
      recs.push({
        type: 'items', id: String(it.id || nm), rec: it, title: nm,
        sub: [it.cat, it.supplier].filter(Boolean).join(' · '),
        meta: (num(it.price) ? money(it.price) : '') + (it.stock != null ? ' · مخزون ' + fmt(it.stock) : ''),
        hay: [nm, it.cat, it.barcode, it.sku, it.supplier, it.id],
        pri: 6
      });
    });

    arr(D.customers).forEach(function (c) {
      if (!c) return;
      var nm = String(c.name || '').trim();
      if (!nm) return;
      recs.push({
        type: 'customers', id: String(c.id || nm), rec: c, title: nm,
        sub: [c.phone, c.address].filter(Boolean).join(' · ') || 'عميل',
        meta: num(c.due) > 0 ? (perm('money') ? 'عليه ' + money(c.due) : 'عليه مستحق') : 'مسدد',
        hay: [nm, c.phone, c.address, c.notes, c.id],
        pri: 5
      });
    });

    arr(D.suppliers).forEach(function (s) {
      if (!s) return;
      var nm = String(s.name || '').trim();
      if (!nm) return;
      recs.push({
        type: 'suppliers', id: String(s.id || nm), rec: s, title: nm,
        sub: [s.phone, s.city].filter(Boolean).join(' · ') || 'مورد',
        meta: num(s.balance) > 0 ? (perm('money') ? 'علينا ' + money(s.balance) : 'علينا مستحق') : 'مسدد',
        hay: [nm, s.phone, s.city, s.notes, s.id],
        pri: 5
      });
    });

    var inv = [];
    try { inv = (window.QInvoices && window.QInvoices.all) ? window.QInvoices.all() : []; } catch (e) { inv = []; }
    arr(inv).forEach(function (v) {
      if (!v) return;
      var nm = v.customer && v.customer.name ? String(v.customer.name) : '';
      var lines = arr(v.lines).map(function (l) { return l && l.name ? String(l.name) : ''; }).filter(Boolean);
      var tot = 0;
      try { tot = window.QInvoices.calc ? num(window.QInvoices.calc(v).total) : num(v.total); } catch (e2) { tot = num(v.total); }
      recs.push({
        type: 'invoices', id: String(v.id || v.no || ''), rec: v,
        title: (v.no ? 'فاتورة ' + v.no : 'فاتورة') + (nm ? ' — ' + nm : ''),
        sub: lines.length ? lines.slice(0, 3).join(' · ') + (lines.length > 3 ? ' · و' + fmt(lines.length - 3) + ' بند كمان' : '') : 'بدون بنود',
        meta: maskMoney(money(tot)) + (v.date || v.at ? ' · ' + arD(v.date || v.at) : '') + (v.status && v.status !== 'سارية' ? ' · ' + v.status : ''),
        hay: [v.no, nm, v.customer && v.customer.phone, v.note, v.orderId, v.id].concat(lines),
        pri: 5
      });
    });

    var emps = [];
    try { emps = (window.QOps && window.QOps.employees) ? window.QOps.employees('') : []; } catch (e3) { emps = []; }
    if (!emps.length) {
      emps = arr(D.team).map(function (t, i) { return { id: 'TM-' + i, name: t && t.name, role: t && t.role, status: 'شغال' }; });
    }
    arr(emps).forEach(function (e) {
      if (!e) return;
      var nm = String(e.name || '').trim();
      if (!nm) return;
      var code = '';
      try { code = (window.QTeam && window.QTeam.codeOf) ? window.QTeam.codeOf(e.id) : ''; } catch (e4) { code = ''; }
      recs.push({
        type: 'employees', id: String(e.id || nm), rec: e, title: nm,
        sub: [e.role, e.dept, code].filter(Boolean).join(' · ') || 'موظف',
        meta: e.status || 'شغال',
        hay: [nm, e.role, e.dept, e.phone, code, e.id],
        pri: 4
      });
    });

    var pos = [], supName = {};
    arr(D.suppliers).forEach(function (s) { if (s && s.id) supName[s.id] = s.name; });
    try {
      var p = (window.QPurchasePro && window.QPurchasePro.load) ? window.QPurchasePro.load() : null;
      pos = arr(p && p.pos);
    } catch (e5) { pos = []; }
    arr(pos).forEach(function (po) {
      if (!po) return;
      var sn = supName[po.supplierId] || '';
      var tot = 0;
      try { tot = window.QPurchasePro.poTotals ? num(window.QPurchasePro.poTotals(po).total) : 0; } catch (e6) { tot = 0; }
      recs.push({
        type: 'pos', id: String(po.id || po.no || ''), rec: po,
        title: 'أمر شراء ' + (po.no || ''),
        sub: sn || 'مورد',
        meta: maskMoney(money(tot)) + (po.date ? ' · ' + arD(po.date) : '') + (po.status ? ' · ' + po.status : ''),
        hay: [po.no, sn, po.note, po.id].concat(arr(po.lines).map(function (l) { return l && l.name; })),
        pri: 4
      });
    });

    recs.forEach(function (r) { r._h = r.hay.map(norm); });
    CACHE = { at: now, recs: recs };
    return recs;
  }

  function countsByType(recs) {
    var c = {};
    types().forEach(function (t) { c[t.k] = 0; });
    recs.forEach(function (r) { if (c[r.type] != null) c[r.type]++; });
    return c;
  }

  function searchAll(q, type) {
    var toks = norm(q).split(' ').filter(Boolean);
    if (!toks.length) return null;
    var recs = collect();
    var counts = {}, visible = {};
    types().forEach(function (t) { counts[t.k] = 0; visible[t.k] = 1; });
    var hits = [];
    recs.forEach(function (r) {
      if (!visible[r.type]) return;
      if (type && r.type !== type) return;
      var s = 0;
      for (var i = 0; i < toks.length; i++) {
        var tk = toks[i], best = 0;
        for (var j = 0; j < r._h.length; j++) {
          var v = r._h[j];
          if (!v) continue;
          if (v === tk) { if (120 > best) best = 120; }
          else if (v.indexOf(tk) === 0) { if (90 > best) best = 90; }
          else if (v.indexOf(' ' + tk) > -1) { if (70 > best) best = 70; }
          else if (v.indexOf(tk) > -1) { if (45 > best) best = 45; }
        }
        if (!best) { s = 0; break; }
        s += best;
      }
      if (!s) return;
      r.score = s + (r.pri || 0);
      counts[r.type] = (counts[r.type] || 0) + 1;
      hits.push(r);
    });
    hits.sort(function (a, b) {
      return (b.score - a.score) || String(a.title).localeCompare(String(b.title), 'ar');
    });
    return { counts: counts, total: hits.length, hits: hits };
  }

  function buildView(res, cap, type) {
    var groups = [], flat = [];
    types().forEach(function (t) {
      if (type && t.k !== type) return;
      var rows = res.hits.filter(function (r) { return r.type === t.k; });
      if (!rows.length) return;
      var shown = rows.slice(0, cap);
      shown.forEach(function (r) { r._i = flat.length; flat.push(r); });
      groups.push({ t: t, total: rows.length, rows: shown });
    });
    return { groups: groups, flat: flat };
  }

  /* ================= رسم الصفوف ================= */
  function rowHtml(r) {
    return '<button type="button" class="qsp-row" data-i="' + r._i + '" data-t="' + esc(r.type) + '">' +
      '<span class="qsp-ico">' + icon(r.type, 'ic') + '</span>' +
      '<span class="qsp-main"><b>' + esc(r.title) + '</b><small>' + esc(r.sub || '—') + '</small></span>' +
      '<span class="qsp-meta">' + esc(r.meta || '') + '</span>' +
      '<span class="qsp-go">فتح</span>' +
      '</button>';
  }
  function groupsHtml(view, cap) {
    return view.groups.map(function (g) {
      return '<div class="qsp-g" data-g="' + esc(g.t.k) + '">' +
        '<div class="qsp-gh">' + icon(g.t.k, 'ic') + '<b>' + esc(g.t.t) + '</b>' +
        '<span class="qsp-gc">' + fmt(g.total) + '</span></div>' +
        g.rows.map(rowHtml).join('') +
        (g.total > g.rows.length
          ? '<div class="qsp-more">فيه ' + fmt(g.total - g.rows.length) + ' نتيجة كمان في «' + esc(g.t.t) + '» — كمّل كتابة الاسم.</div>'
          : '') +
        '</div>';
    }).join('');
  }
  function chipsHtml(counts, total, type) {
    var out = '<button type="button" class="qsp-chip' + (!type ? ' on' : '') + '" data-t="">الكل' +
      (counts ? ' <span class="qsp-cn">' + fmt(total) + '</span>' : '') + '</button>';
    types().forEach(function (t) {
      var n = counts ? counts[t.k] || 0 : 0;
      out += '<button type="button" class="qsp-chip' + (type === t.k ? ' on' : '') + (counts && !n ? ' zero' : '') +
        '" data-t="' + t.k + '">' + esc(t.t) + (counts ? ' <span class="qsp-cn">' + fmt(n) + '</span>' : '') + '</button>';
    });
    return out;
  }
  function emptyHtml(q) {
    return '<div class="qsp-empty"><b>مفيش نتائج</b><span>مفيش حاجة اسمها «' + esc(q) + '» في الشاشات ولا الأصناف ولا العملاء ولا الفواتير ولا الموردين ولا الموظفين. جرّب كلمة أقصر أو نوع تاني.</span></div>';
  }
  function scopeHtml() {
    var recs = collect();
    var c = countsByType(recs);
    return '<div class="qsp-scope">' +
      '<div class="qsp-scope-h">بتدوّر في بيانات المحل كلها</div>' +
      '<div class="qsp-scope-chips">' +
      types().map(function (t) {
        return '<span class="chip' + (c[t.k] ? '' : ' zero') + '">' + esc(t.t) + ' <b class="mono">' + fmt(c[t.k]) + '</b></span>';
      }).join('') +
      '</div>' +
      '<div class="qsp-hint">اكتب حرفين على الأقل. النتائج بتظهر مجمّعة بالنوع، ومعاها عدد كل نوع. اختار نتيجة تفتح الشاشة والسجل بتاعه.</div>' +
      '</div>';
  }

  /* ================= التنقّل للسجل ================= */
  function go(route) { try { if (window.QShell && window.QShell.go) window.QShell.go(route); } catch (e) {} }
  function cssq(s) { return String(s).replace(/["\\]/g, '\\$&'); }
  function later(fn, ms) { setTimeout(fn, ms || 40); }
  function flash(el) {
    if (!el) return;
    try {
      el.classList.add('qsp-hit');
      if (el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      setTimeout(function () { try { el.classList.remove('qsp-hit'); } catch (e) {} }, 4000);
    } catch (e) {}
  }
  function flashByName(name) {
    var v = $('view');
    if (!v || !name) return;
    var want = norm(name);
    var nodes = v.querySelectorAll('tr, .ip-card, .qcrm-card, [data-row]');
    for (var i = 0; i < nodes.length; i++) {
      if (norm(nodes[i].textContent).indexOf(want) > -1) { flash(nodes[i]); return; }
    }
  }

  function openResult(r) {
    if (!r) return;
    closeOv();
    var id = r.id;
    if (r.type === 'screens') { go(id); return; }
    if (r.type === 'invoices') {
      go('invoices');
      try { if (window.QInvoices && window.QInvoices.open) window.QInvoices.open(id); } catch (e) {}
      return;
    }
    if (r.type === 'items') {
      go('items-pro');
      later(function () {
        var q = $('ipQ');
        if (q && r.rec && r.rec.name) {
          q.value = String(r.rec.name);
          try { q.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        }
        later(function () {
          var card = null;
          try { card = document.querySelector('[data-ip="card"][data-id="' + cssq(id) + '"]'); } catch (e) {}
          if (card) { card.click(); return; }
          var edit = null;
          try { edit = document.querySelector('[data-ip="edit"][data-id="' + cssq(id) + '"]'); } catch (e) {}
          if (edit) { edit.click(); return; }
          flashByName(r.rec && r.rec.name);
        }, 90);
      }, 30);
      return;
    }
    if (r.type === 'customers') {
      go('crm');
      try { if (window.QCRM && window.QCRM.openCustomer) window.QCRM.openCustomer(id); } catch (e) { flashByName(r.title); }
      return;
    }
    if (r.type === 'suppliers') {
      go('crm');
      try { if (window.QCRM && window.QCRM.openSupplier) window.QCRM.openSupplier(id); } catch (e) { flashByName(r.title); }
      return;
    }
    if (r.type === 'employees') {
      go('employees');
      later(function () { flashByName(r.title); }, 60);
      return;
    }
    if (r.type === 'pos') {
      go('purchasepro');
      later(function () {
        var b = null;
        try { b = document.querySelector('[data-pp-act="openpo"][data-id="' + cssq(id) + '"]'); } catch (e) {}
        if (b) { b.click(); return; }
        flashByName(r.title);
      }, 80);
      return;
    }
  }

  /* ================= نافذة البحث السريع ================= */
  var ov = { open: false, q: '', type: '', rows: [], idx: 0, view: null };
  function ensureOverlay() {
    if ($('qspBack')) return;
    var d = document.createElement('div');
    d.id = 'qspBack';
    d.className = 'qsp-back';
    d.setAttribute('hidden', '');
    d.innerHTML = '<div class="qsp-box" role="dialog" aria-modal="true" aria-label="البحث الشامل">' +
      '<div class="qsp-top">' + icon('search', 'qsp-sic') +
      '<input id="qspInput" class="qsp-input" type="text" autocomplete="off" spellcheck="false" placeholder="ابحث في الشاشات، الأصناف، العملاء، الفواتير، الموردين…">' +
      '' +
      '<button type="button" class="qsp-x" id="qspClose" aria-label="إغلاق">×</button></div>' +
      '<div class="qsp-chips" id="qspChips"></div>' +
      '<div class="qsp-list" id="qspList"></div>' +
      '<div class="qsp-foot"><span>↑ ↓ تنقّل</span><span>مفتاح الإدخال يفتح</span><span>مفتاح الخروج يقفل</span><span class="qsp-total" id="qspTotal"></span></div>' +
      '</div>';
    document.body.appendChild(d);

    d.addEventListener('mousedown', function (ev) { if (ev.target === d) closeOv(); });
    $('qspClose').addEventListener('click', closeOv);
    $('qspInput').addEventListener('input', function () { ov.q = this.value; ov.idx = 0; paintOv(); });
    $('qspInput').addEventListener('keydown', ovKeys);
    $('qspList').addEventListener('click', function (ev) {
      var row = ev.target && ev.target.closest ? ev.target.closest('.qsp-row') : null;
      if (!row) return;
      var i = Number(row.getAttribute('data-i'));
      if (isFinite(i) && ov.rows[i]) openResult(ov.rows[i]);
    });
    $('qspList').addEventListener('mousemove', function (ev) {
      var row = ev.target && ev.target.closest ? ev.target.closest('.qsp-row') : null;
      if (!row) return;
      var i = Number(row.getAttribute('data-i'));
      if (!isFinite(i) || i === ov.idx) return;
      ov.idx = i; markRow();
    });
    $('qspChips').addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.qsp-chip') : null;
      if (!b) return;
      ov.type = b.getAttribute('data-t') || '';
      ov.idx = 0;
      paintOv();
    });
  }
  function ovKeys(ev) {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault();
      if (!ov.rows.length) return;
      ov.idx = (ov.idx + (ev.key === 'ArrowDown' ? 1 : -1) + ov.rows.length) % ov.rows.length;
      markRow();
      return;
    }
    if (ev.key === 'Enter') {
      ev.preventDefault();
      if (ov.rows[ov.idx]) openResult(ov.rows[ov.idx]);
    }
  }
  function markRow() {
    var list = $('qspList');
    if (!list) return;
    var rows = list.querySelectorAll('.qsp-row');
    for (var i = 0; i < rows.length; i++) {
      var on = Number(rows[i].getAttribute('data-i')) === ov.idx;
      rows[i].classList.toggle('on', on);
      if (on && rows[i].scrollIntoView) rows[i].scrollIntoView({ block: 'nearest' });
    }
  }
  function paintOv() {
    ensureOverlay();
    var list = $('qspList'), chips = $('qspChips'), tot = $('qspTotal');
    if (!list) return;
    var q = String(ov.q || '').trim();
    if (norm(q).length < MINQ) {
      ov.rows = [];
      chips.innerHTML = chipsHtml(null, 0, ov.type);
      list.innerHTML = scopeHtml();
      if (tot) tot.textContent = '';
      ov.idx = 0;
      return;
    }
    var res = searchAll(q, ov.type);
    ov.view = buildView(res, CAP_OV, ov.type);
    ov.rows = ov.view.flat;
    ov.idx = 0;
    chips.innerHTML = chipsHtml(res.counts, res.total, ov.type);
    list.innerHTML = ov.rows.length ? groupsHtml(ov.view, CAP_OV) : emptyHtml(q);
    if (tot) tot.textContent = fmt(res.total) + ' نتيجة';
    markRow();
  }
  function openOv() {
    ensureOverlay();
    ov.open = true;
    ov.q = '';
    ov.idx = 0;
    var back = $('qspBack'), inp = $('qspInput');
    if (inp) inp.value = '';
    if (back) { back.removeAttribute('hidden'); back.setAttribute('data-open', '1'); }
    paintOv();
    if (inp) { try { inp.focus(); inp.select(); } catch (e) {} }
  }
  function closeOv() {
    ov.open = false;
    var back = $('qspBack');
    if (back) { back.setAttribute('hidden', ''); back.removeAttribute('data-open'); }
  }

  /* ================= الشاشة الكاملة ================= */
  var page = { q: '', type: '', rows: [] };
  function pagePaint() {
    var list = $('qspPageList'), chips = $('qspPageChips');
    if (!list) return;
    var q = String(page.q || '').trim();
    if (norm(q).length < MINQ) {
      page.rows = [];
      if (chips) chips.innerHTML = chipsHtml(null, 0, page.type);
      list.innerHTML = scopeHtml();
      return;
    }
    var res = searchAll(q, page.type);
    var view = buildView(res, CAP_PAGE, page.type);
    page.rows = view.flat;
    if (chips) chips.innerHTML = chipsHtml(res.counts, res.total, page.type);
    list.innerHTML = page.rows.length ? groupsHtml(view, CAP_PAGE) : emptyHtml(q);
  }
  function pageHtml() {
    return '<div class="page-head"><div><h1>' + TITLE + '</h1>' +
      '<div class="desc">دوّر في بيانات المحل كلها من مكان واحد: أصناف، عملاء، فواتير، موردين، موظفين، أوامر شراء.</div></div>' +
      '<div class="actions"><button type="button" class="btn primary" id="qspOpenPalette">بحث سريع</button></div></div>' +
      '<div class="panel qsp-panel">' +
      '<div class="qsp-searchbox">' + icon('search', 'qsp-sic') +
      '<input id="qspPageQ" class="qsp-input" type="text" autocomplete="off" spellcheck="false" placeholder="اكتب اسم صنف، عميل، رقم فاتورة، مورد أو موظف…">' +
      '<button type="button" class="btn sm ghost" id="qspPageClear">مسح</button></div>' +
      '<div class="qsp-chips" id="qspPageChips"></div>' +
      '<div class="qsp-list qsp-list-page" id="qspPageList"></div>' +
      '</div>';
  }
  function bindPage() {
    var inp = $('qspPageQ');
    if (inp) {
      inp.addEventListener('input', function () { page.q = this.value; pagePaint(); });
      inp.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' && page.rows.length) { ev.preventDefault(); openResult(page.rows[0]); }
        if (ev.key === 'Escape') { this.value = ''; page.q = ''; pagePaint(); }
      });
    }
    var c = $('qspPageClear');
    if (c) c.addEventListener('click', function () {
      page.q = ''; page.type = '';
      if (inp) { inp.value = ''; inp.focus(); }
      pagePaint();
    });
    var open = $('qspOpenPalette');
    if (open) open.addEventListener('click', function (ev) { ev.preventDefault(); openOv(); });
    var chips = $('qspPageChips');
    if (chips) chips.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('.qsp-chip') : null;
      if (!b) return;
      page.type = b.getAttribute('data-t') || '';
      pagePaint();
    });
    var list = $('qspPageList');
    if (list) list.addEventListener('click', function (ev) {
      var row = ev.target && ev.target.closest ? ev.target.closest('.qsp-row') : null;
      if (!row) return;
      var i = Number(row.getAttribute('data-i'));
      if (isFinite(i) && page.rows[i]) openResult(page.rows[i]);
    });
  }
  function markNav() {
    var host = $('navList');
    if (!host) return;
    var mine = host.querySelector('[data-go="' + ROUTE + '"]');
    if (!mine) return;
    var v = $('view');
    if (v && v.getAttribute('data-qsp') === '1') {
      Array.prototype.forEach.call(host.querySelectorAll('.nav-item.active'), function (n) { n.classList.remove('active'); });
      mine.classList.add('active');
    } else mine.classList.remove('active');
  }
  function render() {
    injectCss();
    var v = $('view');
    if (!v) return;
    v.innerHTML = pageHtml();
    v.setAttribute('data-qsp', '1');
    var crumb = $('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>' + TITLE + '</b>';
    bindPage();
    pagePaint();
    markNav();
    try { window.scrollTo(0, 0); } catch (e) {}
    var inp = $('qspPageQ');
    if (inp) { try { inp.focus(); } catch (e) {} }
  }
  function openScreen() { render(); }

  /* ================= الستايل ================= */
  function injectCss() {
    if ($('qspCss')) return;
    var css = '' +
      '.qsp-back{position:fixed;inset:0;z-index:9800;background:rgba(10,17,40,.55);display:flex;align-items:flex-start;justify-content:center;padding:8vh 16px 16px}' +
      '.qsp-back[hidden]{display:none}' +
      '.qsp-box{width:min(720px,100%);max-height:84vh;display:flex;flex-direction:column;background:var(--panel,#111c33);border:1px solid var(--border,#24324c);border-radius:16px;box-shadow:0 24px 60px rgba(0,0,0,.55);overflow:hidden;color:var(--text,#e8eef8)}' +
      '.qsp-top{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line,rgba(255,255,255,.09))}' +
      '.qsp-sic{width:18px;height:18px;color:var(--gold,#d8b778);flex:0 0 auto}' +
      '.qsp-input{flex:1 1 auto;min-width:0;background:transparent;border:0;outline:0;color:inherit;font:inherit;font-size:15px;padding:6px 0}' +
      '.qsp-input::placeholder{color:var(--dim,#7d8aa3)}' +
      '.qsp-kbd{font-family:var(--mono,monospace);font-size:10.5px;color:var(--muted,#93a0b8);border:1px solid var(--line,rgba(255,255,255,.12));border-radius:6px;padding:3px 6px;white-space:nowrap}' +
      '.qsp-kbd.sm{font-size:9.5px;padding:2px 5px;margin-right:4px}.btn.primary .qsp-kbd{background:rgba(255,255,255,.18);border-color:rgba(255,255,255,.45);color:#fff}.btn .qsp-kbd{background:transparent}' +
      '.qsp-x{background:none;border:0;color:var(--muted,#93a0b8);font-size:22px;line-height:1;cursor:pointer;padding:0 2px}' +
      '.qsp-x:hover{color:var(--text,#e8eef8)}' +
      '.qsp-chips{display:flex;gap:6px;flex-wrap:wrap;padding:9px 12px;border-bottom:1px solid var(--line,rgba(255,255,255,.09))}' +
      '.qsp-chip{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;background:var(--panel2,rgba(127,127,127,.08));border:1px solid var(--line,rgba(127,127,127,.25));color:var(--muted,#666);border-radius:999px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer}' +
      '.qsp-chip:hover{border-color:var(--gold,#0a7c66);color:var(--text,#111)}' +
      '.qsp-chip.on{background:var(--primary-soft,rgba(10,124,102,.1));border-color:var(--gold,#0a7c66);color:var(--gold2,#0a7c66);font-weight:700}' +
      '.qsp-chip.zero{opacity:.55}' +
      '.qsp-cn{font-family:var(--mono,monospace);font-size:11px;opacity:.9}' +
      '.qsp-list{overflow:auto;padding:4px 0 8px;min-height:120px;-webkit-overflow-scrolling:touch}' +
      '.qsp-list-page{max-height:calc(100vh - 330px)}' +
      '.qsp-g{padding:0 0 4px}' + '.qsp-g+.qsp-g{border-top:1px solid var(--line,rgba(127,127,127,.18));margin-top:2px}' +
      '.qsp-gh{display:flex;align-items:center;gap:8px;padding:10px 14px 4px;font-size:11px;color:var(--muted,#93a0b8);font-family:var(--mono,monospace)}' +
      '.qsp-gh .ic{width:14px;height:14px;color:var(--gold,#d8b778)}' +
      '.qsp-gh b{font-family:inherit;font-size:11.5px;letter-spacing:.02em;color:var(--text-2,#b9c4d6)}' +
      '.qsp-gc{background:var(--primary-soft,rgba(10,124,102,.1));color:var(--gold2,#0a7c66);border-radius:999px;padding:1px 7px;font-size:10.5px}' +
      '.qsp-row{display:flex;align-items:center;gap:10px;width:100%;text-align:right;background:none;border:0;border-right:2px solid transparent;padding:8px 14px;cursor:pointer;color:inherit;font:inherit}' +
      '.qsp-row:hover,.qsp-row.on{background:var(--primary-soft,rgba(10,124,102,.08));border-right-color:var(--gold,#0a7c66)}' +
      '.qsp-ico{flex:0 0 auto;width:28px;height:28px;border-radius:8px;display:grid;place-items:center;background:var(--panel2,rgba(127,127,127,.1));color:var(--gold,#0a7c66)}' +
      '.qsp-ico .ic{width:15px;height:15px}' +
      '.qsp-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:2px}' +
      '.qsp-main b{font-size:13px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.qsp-main small{font-size:11.5px;color:var(--muted,#93a0b8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.qsp-meta{flex:0 0 auto;font-size:11.5px;color:var(--text-2,#b9c4d6);font-variant-numeric:tabular-nums;max-width:40%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
      '.qsp-go{flex:0 0 auto;font-size:10.5px;color:var(--dim,#7d8aa3);border:1px solid var(--line,rgba(255,255,255,.12));border-radius:6px;padding:2px 6px}' +
      '.qsp-row.on .qsp-go{color:var(--gold2,#0a7c66);border-color:var(--gold,#0a7c66)}' +
      '.qsp-more{padding:6px 16px 8px;font-size:11.5px;color:var(--dim,#7d8aa3)}' +
      '.qsp-foot{display:flex;align-items:center;gap:12px;padding:8px 14px;border-top:1px solid var(--line,rgba(255,255,255,.09));font-size:11px;color:var(--dim,#7d8aa3)}' +
      '.qsp-total{margin-right:auto;color:var(--muted,#93a0b8)}' +
      '.qsp-empty{padding:34px 20px;text-align:center;display:flex;flex-direction:column;gap:6px}' +
      '.qsp-empty b{font-size:15px}' +
      '.qsp-empty span{font-size:12.5px;color:var(--muted,#93a0b8);line-height:1.9;max-width:420px;margin:0 auto}' +
      '.qsp-scope{padding:16px 16px 20px;display:flex;flex-direction:column;gap:10px}' +
      '.qsp-scope-h{font-size:12px;color:var(--muted,#93a0b8)}' +
      '.qsp-scope-chips{display:flex;flex-wrap:wrap;gap:6px}' +
      '.qsp-scope-chips .chip{height:28px}' +
      '.qsp-scope-chips .chip.zero{opacity:.5}' +
      '.qsp-scope-chips .chip b{font-size:11px;color:var(--gold2,#0a7c66)}' +
      '.qsp-hint{font-size:12px;color:var(--dim,#7d8aa3);line-height:1.9}' +
      '.qsp-panel{padding:0;overflow:hidden}' +
      '.qsp-searchbox{display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid var(--line,rgba(255,255,255,.09))}' +
      '.qsp-panel .qsp-input{font-size:15px}' +
      '.qsp-hit{outline:2px solid var(--gold,#0a7c66)!important;outline-offset:-2px;background:var(--primary-soft,rgba(10,124,102,.12))!important;transition:background .2s}' +
      '@media (max-width:600px){' +
      '.qsp-back{padding:0;align-items:stretch}' +
      '.qsp-box{width:100%;max-height:none;height:100%;border-radius:0;border:0}' +
      '.qsp-top{padding:10px 12px}' +
      '.qsp-input{font-size:14px}' +
      '.qsp-kbd{display:none}' +
      '.qsp-row{padding:9px 12px;gap:8px;flex-wrap:wrap}' +
      '.qsp-main{flex:1 1 60%}' +
      '.qsp-main b,.qsp-main small{white-space:normal}' +
      '.qsp-meta{max-width:100%;flex:1 1 100%;padding-right:36px;font-size:11px}' +
      '.qsp-go{display:none}' +
      '.qsp-gh{padding:10px 12px 4px}' +
      '.qsp-foot{padding:8px 12px;gap:10px;font-size:10.5px}' +
      '.qsp-list-page{max-height:none}' +
      '.qsp-panel .qsp-searchbox{padding:10px 12px}' +
      '}' +
      '@media (max-width:390px){.qsp-main b{font-size:12.5px}.qsp-meta{font-size:10.5px}}';
    var s = document.createElement('style');
    s.id = 'qspCss';
    s.textContent = css;
    document.head.appendChild(s);
  }

  /* ================= التركيب ================= */
  var KEYBOUND = false;
  function bindKeys() {
    if (KEYBOUND) return;
    KEYBOUND = true;
    document.addEventListener('keydown', function (ev) {
      var k = ev.key || '';
      if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && (k === 'k' || k === 'K')) {
        ev.preventDefault();
        ev.stopPropagation();
        openOv();
        return;
      }
      if (k === 'Escape' && ov.open) {
        ev.stopPropagation();
        closeOv();
      }
    }, true);
  }
  function registerNav() {
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, {
          label: TITLE,
          group: 'أدوات',
          icon: 'analytics',
          render: function () { render(); }
        });
      }
    } catch (e) {}
  }
  function boot() {
    injectCss();
    bindKeys();
    ensureOverlay();
    registerNav();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.QSearchPro = {
    open: openOv, close: closeOv, screen: openScreen, render: render,
    search: function (q, type) { return searchAll(q, type); },
    openResult: openResult, types: function () { return types().map(function (t) { return t.k; }); }
  };
})();
