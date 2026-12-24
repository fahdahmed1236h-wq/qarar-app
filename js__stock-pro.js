/* QARAR 2 — js__stock-pro.js
   وحدة «المخزون المتقدم» (stock-pro) — مجموعة «المخزون والمشتريات».
   أربع شاشات: ١) دفتر حركة لكل صنف  ٢) جرد  ٣) حد أدنى/أقصى  ٤) تقييم المخزون.
   المصادر: QD items (رصيد وتكلفة الصنف) · استلامات ومرتجعات QPurchasePro · حركات الصنف
   اللي بيكتبها الكاشير والمخزون (بيع/مرتجع/جرد) في it.moves · إعدادات الحدود.
   القاعدة الحاكمة: رصيد أول + داخل − خارج = رصيد آخر لكل صنف، والتقييم = كمية × متوسط التكلفة
   ويطابق شاشة «المخزون» بالجنيه، وممنوع رصيد سالب، ومفيش تسوية من غير سبب مكتوب.
   ملف واحد، مفيش مكتبة خارجية، ومفيش أي كتابة في ملف تاني. */
(function () {
  'use strict';
  var ROUTE = 'stock-pro', TITLE = 'المخزون المتقدم', GROUP = 'المخزون والمشتريات', KV = 'stockpro', VER = 1;

  /* ================= أدوات ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function ar2en(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x6F0); })
      .replace(/\u066B/g, '.').replace(/\u066C/g, '');
  }
  function num(v) { var n = Number(ar2en(v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  function qtyF(n) {
    var v = r2(n);
    var body = Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return '\u2066' + (v < -0.004 ? '\u2212' : '') + body + '\u2069';
  }
  /* رقم فلوس جوّه جدول: من غير «ج» عشان العمود مايتقصّش */
  function moneyT(n) {
    var v = Number(n) || 0;
    var body = Math.abs(v - Math.round(v)) > 0.005
      ? Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : fmt(Math.abs(v));
    return '\u2066' + (v < -0.005 ? '\u2212' : '') + body + '\u2069';
  }
  function money(n) {
    var v = Number(n) || 0;
    var body = Math.abs(v - Math.round(v)) > 0.005
      ? Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : fmt(Math.abs(v));
    return '\u2066' + (v < -0.005 ? '-' : '') + body + '\u2069 ج';
  }
  function pctTxt(part, whole) { return whole ? (Math.round((part / whole) * 1000) / 10) + '٪' : '—'; }
  function today() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function dateOf(iso) {
    var t = String(iso == null ? '' : iso);
    if (!t) return '';
    if (t.length === 10) return t;
    var d = new Date(t);
    if (isNaN(d.getTime())) return t.slice(0, 10);
    try { return window.QDay.iso(d); } catch (e) { return t.slice(0, 10); }
  }
  function arDate(iso) {
    if (!iso) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(iso); } catch (e) {}
    return String(iso);
  }
  function addDays(iso, n) {
    var d = new Date((String(iso || today()).slice(0, 10)) + 'T00:00:00');
    d.setDate(d.getDate() + (Number(n) || 0));
    try { return window.QDay.iso(d); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function monthStart(iso) { return String(iso || today()).slice(0, 7) + '-01'; }
  function dayDiff(a, b) {
    var x = new Date((String(a || today()).slice(0, 10)) + 'T00:00:00').getTime();
    var y = new Date((String(b || today()).slice(0, 10)) + 'T00:00:00').getTime();
    if (!isFinite(x) || !isFinite(y)) return 0;
    return Math.round((y - x) / 86400000);
  }
  function nowIso() { return new Date().toISOString(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function meName() { try { return (window.QSec && window.QSec.me) ? (window.QSec.me().name || '') : ''; } catch (e) { return ''; } }
  function audit(t, m) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, m || { module: 'stockpro' }); } catch (e) {} }
  function guard(perm, what) {
    try { if (window.QSec && window.QSec.guard) return window.QSec.guard(perm, what); } catch (e) {}
    return { ok: true };
  }
  function canSee() { try { if (window.QSec && window.QSec.can) return !!window.QSec.can('stock'); } catch (e) {} return true; }
  function guardDate(iso, what) {
    try { if (window.QPeriod && window.QPeriod.guardDate) return window.QPeriod.guardDate(iso, what); } catch (e) {}
    return { ok: true };
  }
  function toast(m, bad) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(m, bad ? 3400 : 2400); } catch (e) {} }
  /* بوابة تصدير/طباعة (موجة 3): بيانات وهمية/demo أو تالفة/corrupt = قفل
     فعلي داخل المعالج نفسه (مش disabled ولا صلاحية بس)، فالنقر القسري
     البرمجي أو إزالة disabled ما ينزّلش CSV تقييم ولا يطبع دفتر بأرقام
     وهمية/تالفة. «ناقص للقرار» (canJudge=false — ومنه بوابة عرض الدفتر
     ledgerGate) وحده ما يقفلش: دي سجلات مخزون فعلية بتتصدّر/تتطبع زي ما
     هي مسجلة، فمن QDataGate بنقرا isDemo/isCorrupt بس.
     مصادر الحكم: علم demo/corrupt على مستند QD، QTestData.active إن توفر،
     صنف موسوم demo في QD.items، وبذرة quickstart.demo احتياطيًا.
     حدّ موثق: مخزن الوحدة (stockpro) ومخزنا QRetail/QInvoices لا يعرضان
     علم corrupt، فإشارة التلف هي علم مستند QD (أو isCorrupt المشتق منه).
     قرار صريح: valuation/ledger/all دوال قراءة لعرض الشاشة لبيانات
     المستخدم نفسه (لا تنزيل/فتح/نسخ فيها) فلا تُقفل؛ القفل على exportCsv
     ومعالج الطباعة (بيطبع spMain أيًا كان التبويب: دفتر/جرد/حدود/تقييم). */
  function exportGate(what) {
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
    if (!demo) {
      try {
        var made = (window.QStore && window.QStore.kv) ? window.QStore.kv('quickstart.demo') : null;
        if (made && Array.isArray(made.items) && made.items.length) demo = true;
      } catch (e4) {}
    }
    if (corrupt) return { ok: false, blocked: true, gate: 'corrupt',
      msg: 'مقفول: البيانات تالفة/غير مقروءة سليم — ' + what + ' واقف لحد ما تسترجع نسخة سليمة، عشان ما يطلعش تقييم/دفتر بأرقام غلط.' };
    if (demo) return { ok: false, blocked: true, gate: 'demo',
      msg: 'مقفول: دي بيانات وهمية/تجريبية — ' + what + ' واقف لحد ما تمسح البيانات التجريبية وتدخل أصنافك الحقيقية.' };
    return null;
  }
  /* سبب القفل باين على الزرار نفسه؛ والحارس الحقيقي جوه المعالج */
  function gateAttr(what) {
    var g = exportGate(what);
    return g ? ' disabled title="' + esc(g.msg) + '"' : '';
  }
  function refreshShell() { try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {} }
  function afterPaint() {
    try { if (window.QMobile && window.QMobile.run) window.QMobile.run(); } catch (e) {}
    try { if (window.QUI2 && window.QUI2.run) window.QUI2.run(); } catch (e) {}
  }

  /* ================= التخزين ================= */
  function blankDb() {
    return { v: VER, seq: 0, adjs: [], counts: [], limits: {}, settings: { deadDays: 60 }, created: nowIso() };
  }
  function loadDb() {
    var d = null;
    try { d = window.QStore && window.QStore.kv ? window.QStore.kv(KV) : null; } catch (e) { d = null; }
    if (!d || typeof d !== 'object') d = blankDb();
    if (!Array.isArray(d.adjs)) d.adjs = [];
    if (!Array.isArray(d.counts)) d.counts = [];
    if (!d.limits || typeof d.limits !== 'object') d.limits = {};
    if (!d.settings || typeof d.settings !== 'object') d.settings = { deadDays: 60 };
    if (d.settings.deadDays == null) d.settings.deadDays = 60;
    d.seq = num(d.seq);
    return d;
  }
  function saveDb(d) {
    try { if (!window.QStore || !window.QStore.setKv) return false; return window.QStore.setKv(KV, d) !== false; } catch (e) { return false; }
  }

  /* ================= بيانات التطبيق ================= */
  function doc() {
    var D = { items: [], suppliers: [] };
    try { var d = window.QD && window.QD.load ? window.QD.load() : null; if (d && typeof d === 'object') D = d; } catch (e) {}
    D.items = Array.isArray(D.items) ? D.items : [];
    D.suppliers = Array.isArray(D.suppliers) ? D.suppliers : [];
    return D;
  }
  function items() { return doc().items.filter(function (x) { return x && x.id; }); }
  /* بوابة دفتر الحركة: «كل الأصناف متوازنة» ادعاء على حركات مسجلة، مش على غيابها.
     أصناف بلا أي حركة في الفترة رصيدها الأول = الأخير شكليًا — ده مش تحقق. */
  function ledgerGateOf(rows) {
    try { if (window.QDataGate && window.QDataGate.ledgerGate) return window.QDataGate.ledgerGate(rows); } catch (e) {}
    var list = rows || [], moves = 0;
    list.forEach(function (r) { moves += (r && Array.isArray(r.moves)) ? r.moves.length : 0; });
    var canClaim = list.length > 0 && moves > 0;
    return { level: !list.length ? 'empty' : (canClaim ? 'usable' : 'insufficient'),
      canJudge: canClaim, canRecommend: canClaim, canClaimBalanced: canClaim,
      missing: canClaim ? [] : [{ key: list.length ? 'ledger-no-moves' : 'ledger-no-items', severity: 'blocker',
        label: list.length ? 'مفيش حركات مسجلة في الفترة' : 'مفيش أصناف في الدفتر',
        nextStep: 'سجّل البيع والاستلام والجرد، وبعدها الدفتر يتحقق منه فعلًا.' }],
      headline: canClaim ? 'فيه حركات مسجلة يتحقق منها التوازن' : 'توازن الدفتر مش متحقق منه لسه',
      detail: '', nextStep: canClaim ? '' : 'سجّل حركات المخزون في الفترة.' };
  }
  function ledgerBannerHtml(rows) {
    try { if (window.QDataGate) return window.QDataGate.banner(ledgerGateOf(rows)); } catch (e) {}
    return '';
  }
  function itemById(id) {
    var a = items();
    for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i];
    return null;
  }
  function unitOf(it) { return String((it && it.unit) || 'قطعة'); }
  function labelOf(it) { return String((it && it.name) || '—'); }
  function supName(id) {
    var s = doc().suppliers.filter(function (x) { return x && x.id === id; })[0];
    return s ? String(s.name || '') : '';
  }
  function ppro() {
    try { return (window.QPurchasePro && window.QPurchasePro.load) ? window.QPurchasePro.load() : null; } catch (e) { return null; }
  }
  function shellStockValue() {
    try { return r2((window.QD.metrics(window.QD.load()) || {}).stockValue || 0); } catch (e) { return 0; }
  }
  /* خامات الورشة (QStock): لو فيه خامة بنفس اسم الصنف، بنوريك المتاح بعد الحجز — قراءة بس.
     مخزن الخامات مالوش علاقة برصيد الأصناف اللي شاشة المخزون بتقراه، فمفيش أي كتابة عليه من هنا. */
  function materialOf(it) {
    try {
      if (!window.QStock || !window.QStock.list) return null;
      var l = window.QStock.list() || [];
      for (var i = 0; i < l.length; i++) if (l[i] && String(l[i].name) === String(it.name)) return l[i];
    } catch (e) {}
    return null;
  }

  /* ================= الحركات ================= */
  /* حركة الصنف اللي بيكتبها التطبيق نفسه: بيع الكاشير (سبب «بيع»)، مرتجع («مرتجع …»)،
     جرد («جرد: …»)، وأي تسوية مكتوبة من هنا (سبب «تسوية: …» ومرجع ADJ-…). */
  function kindOfMove(m) {
    var reason = String(m.reason || '');
    var ref = String(m.ref || '');
    if (reason === 'بيع') return 'بيع';
    if (reason.indexOf('مرتجع') === 0) return 'مرتجع بيع';
    if (reason.indexOf('جرد') === 0) return 'جرد';
    if (reason.indexOf('تسوية') === 0) return 'تسوية';
    if (ref.indexOf('ADJ-') === 0) return 'تسوية';
    if (!reason) return 'حركة مخزون';
    return 'حركة مخزون';
  }
  /* كل حركات صنف واحد: من it.moves + استلامات ومرتجعات المشتريات (QPurchPro) */
  function movesOf(it) {
    var out = [], i;
    if (!it) return out;
    var ms = Array.isArray(it.moves) ? it.moves : [];
    for (i = 0; i < ms.length; i++) {
      var m = ms[i] || {};
      var d = num(m.delta);
      if (!d) continue;
      var at = String(m.at || '');
      out.push({ src: 'item', at: at, date: dateOf(at), dir: d > 0 ? 'in' : 'out', qty: r2(Math.abs(d)),
        kind: kindOfMove(m), ref: String(m.ref || ''), reason: String(m.reason || ''), after: m.after == null ? null : num(m.after) });
    }
    var p = ppro();
    if (p) {
      (p.receipts || []).forEach(function (r) {
        (r.lines || []).forEach(function (l) {
          if (String(l.itemId) !== String(it.id)) return;
          var q = num(l.qty);
          if (!q) return;
          out.push({ src: 'purchase', at: String(r.at || ''), date: dateOf(r.date || r.at), dir: 'in', qty: r2(q),
            kind: 'مشتريات', ref: String(r.no || ''), reason: supName(r.supplierId), after: null });
        });
      });
      (p.returns || []).forEach(function (r) {
        (r.lines || []).forEach(function (l) {
          if (String(l.itemId) !== String(it.id)) return;
          var q = num(l.qty);
          if (!q) return;
          out.push({ src: 'preturn', at: String(r.at || ''), date: dateOf(r.date || r.at), dir: 'out', qty: r2(q),
            kind: 'مرتجع مشتريات', ref: String(r.no || ''), reason: String(r.reason || ''), after: null });
        });
      });
    }
    out.sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      var x = String(a.at || ''), y = String(b.at || '');
      if (x === y) return 0;
      return x < y ? -1 : 1;
    });
    return out;
  }
  function lastSaleOf(it) {
    var best = '';
    (Array.isArray(it.moves) ? it.moves : []).forEach(function (m) {
      if (num(m.delta) >= 0) return;
      if (kindOfMove(m) !== 'بيع') return;
      var d = dateOf(m.at);
      if (d > best) best = d;
    });
    return best;
  }

  /* ================= حساب الدفتر ================= */
  /* رصيد آخر الفترة = رصيد الصنف الحالي − حركات بعد آخر الفترة.
     رصيد أول الفترة = رصيد آخر − (داخل − خارج) جوّه الفترة.
     فالعلاقة «رصيد أول + داخل − خارج = رصيد آخر» بتتحقق بالبناء وبتتقفل على الرصيد الحقيقي. */
  function ledgerOf(it, from, to) {
    var mv = movesOf(it), cur = num(it.stock);
    var afterNet = 0, inQ = 0, outQ = 0, adjNet = 0, period = [];
    mv.forEach(function (m) {
      var sign = m.dir === 'in' ? 1 : -1;
      if (m.date > to) { afterNet += sign * m.qty; return; }
      if (m.date < from) return;
      period.push(m);
      if (m.dir === 'in') inQ += m.qty; else outQ += m.qty;
      if (m.kind === 'تسوية' || m.kind === 'جرد') adjNet += sign * m.qty;
    });
    var closing = r2(cur - afterNet);
    var opening = r2(closing - (inQ - outQ));
    var ok = Math.abs((opening + inQ - outQ) - closing) < 0.005;
    return {
      id: it.id, name: labelOf(it), sku: String(it.sku || it.id), unit: unitOf(it),
      cat: String(it.cat || ''), cost: num(it.cost), stock: cur,
      opening: opening, inQ: r2(inQ), outQ: r2(outQ), adjNet: r2(adjNet), closing: closing,
      value: r2(closing * num(it.cost)), ok: ok,
      negative: (closing < -0.004 || opening < -0.004 || cur < -0.004),
      moves: period
    };
  }
  function allLedger(from, to, opts) {
    opts = opts || {};
    var rows = items().map(function (it) { return ledgerOf(it, from, to); });
    if (opts.q) {
      var q = String(opts.q).trim().toLowerCase();
      if (q) rows = rows.filter(function (r) {
        return (r.name + ' ' + r.sku + ' ' + r.cat).toLowerCase().indexOf(q) > -1;
      });
    }
    if (opts.movedOnly) rows = rows.filter(function (r) { return r.inQ || r.outQ || r.adjNet; });
    if (opts.badOnly) rows = rows.filter(function (r) { return !r.ok || r.negative; });
    rows.sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); });
    return rows;
  }
  function ledgerTotals(rows) {
    var t = { opening: 0, inQ: 0, outQ: 0, adjNet: 0, closing: 0, value: 0, bad: 0, negative: 0 };
    rows.forEach(function (r) {
      t.opening += r.opening * r.cost;
      t.inQ += r.inQ; t.outQ += r.outQ; t.adjNet += r.adjNet;
      t.closing += r.closing * r.cost; t.value += r.value;
      if (!r.ok) t.bad++;
      if (r.negative) t.negative++;
    });
    return { opening: r2(t.opening), inQ: r2(t.inQ), outQ: r2(t.outQ), adjNet: r2(t.adjNet), closing: r2(t.closing), value: r2(t.value), bad: t.bad, negative: t.negative };
  }
  /* التقييم: كمية × متوسط التكلفة — نفس معادلة شاشة «المخزون» (QD.metrics.stockValue) */
  function valuation() {
    var rows = items().map(function (it) {
      var q = num(it.stock), c = num(it.cost);
      return { id: it.id, name: labelOf(it), sku: String(it.sku || it.id), cat: String(it.cat || 'بدون تصنيف'),
        unit: unitOf(it), qty: q, cost: c, value: r2(q * c), daily: num(it.daily), lastSale: lastSaleOf(it) };
    });
    var total = 0;
    rows.forEach(function (x) { total += x.qty * x.cost; });
    total = r2(total);
    var cats = {};
    rows.forEach(function (x) {
      var c = cats[x.cat] || (cats[x.cat] = { cat: x.cat, count: 0, qty: 0, value: 0 });
      c.count++; c.qty += x.qty; c.value += x.value;
    });
    var catList = Object.keys(cats).map(function (k) {
      var c = cats[k];
      return { cat: c.cat, count: c.count, qty: r2(c.qty), value: r2(c.value), share: total ? c.value / total : 0 };
    }).sort(function (a, b) { return b.value - a.value; });
    return { rows: rows, total: total, shellTotal: shellStockValue(), diff: r2(total - shellStockValue()), cats: catList };
  }

  /* ================= الحدود (أدنى/أقصى) ================= */
  /* الحد الأدنى مشترك مع «مشتريات برو»: لو موجود بنقراه ونكتبه هناك عشان يبقى مصدر واحد.
     الحد الأقصى بيتخزن هنا. */
  function minOf(it) {
    var id = it && it.id ? it.id : String(it || '');
    try {
      if (window.QPurchasePro && window.QPurchasePro.minOf) {
        var v = num(window.QPurchasePro.minOf(id));
        if (v > 0) return v;
      }
    } catch (e) {}
    var L = loadDb().limits[id];
    return L ? num(L.min) : 0;
  }
  function maxOf(it) {
    var id = it && it.id ? it.id : String(it || '');
    var L = loadDb().limits[id];
    return L ? num(L.max) : 0;
  }
  function setLimits(map) {
    var g = guard('stock', 'تعديل حدود الطلب');
    if (!g.ok) return g;
    var db = loadDb(), saved = 0, bad = '';
    Object.keys(map || {}).forEach(function (id) {
      if (bad) return;
      var it = itemById(id);
      if (!it) { bad = 'الصنف مش موجود'; return; }
      var mn = Math.max(0, r2(num(map[id].min)));
      var mx = Math.max(0, r2(num(map[id].max)));
      if (mn > 0 && mx > 0 && mx < mn) { bad = 'الحد الأقصى في «' + labelOf(it) + '» أقل من الحد الأدنى'; return; }
      db.limits[id] = { min: mn, max: mx };
      saved++;
    });
    if (bad) return { ok: false, msg: bad };
    if (!saved) return { ok: false, msg: 'مفيش حدود اتغيرت' };
    if (!saveDb(db)) return { ok: false, msg: 'حفظ الحدود فشل — راجع مساحة المتصفح' };
    Object.keys(map || {}).forEach(function (id) {
      try {
        if (window.QPurchasePro && window.QPurchasePro.setMin) window.QPurchasePro.setMin(id, num(map[id].min));
      } catch (e) {}
    });
    audit('حدود الطلب: ' + saved + ' صنف', { module: 'stockpro' });
    return { ok: true, saved: saved };
  }
  function limitRows() {
    var rows = items().map(function (it) {
      var q = num(it.stock), mn = minOf(it), mx = maxOf(it), daily = num(it.daily);
      var coverage = daily > 0 ? Math.round((q / daily) * 10) / 10 : null;
      var state = 'تمام';
      if (mn > 0 && q < mn) state = 'تحت الحد';
      else if (mx > 0 && q > mx) state = 'فوق الحد';
      var suggest = 0;
      if (mn > 0 && q < mn) suggest = Math.ceil((mx > 0 ? mx : mn * 2) - q);
      else if (mx > 0 && q > mx) suggest = 0;
      if (suggest < 0) suggest = 0;
      return { id: it.id, name: labelOf(it), sku: String(it.sku || it.id), unit: unitOf(it), qty: q, cost: num(it.cost),
        min: mn, max: mx, daily: daily, coverage: coverage, state: state, suggest: suggest, value: r2(suggest * num(it.cost)) };
    });
    rows.sort(function (a, b) {
      var rank = { 'تحت الحد': 0, 'فوق الحد': 1, 'تمام': 2 };
      if (rank[a.state] !== rank[b.state]) return rank[a.state] - rank[b.state];
      return String(a.name).localeCompare(String(b.name), 'ar');
    });
    return rows;
  }

  /* ================= كتابة التسويات ================= */
  /* كل تسوية: سبب مكتوب إجباري · صلاحية «المخزون» · الفترة مفتوحة · ممنوع رصيد سالب.
     الحركة بتتسجل في it.moves (نفس مسار التطبيق) وبنسجل مستند التسوية هنا بسببه ومرجعه. */
  function applyAdjust(lines, meta) {
    meta = meta || {};
    var g = guard('stock', meta.what || 'تسوية مخزون');
    if (!g.ok) return g;
    var date = String(meta.date || today()).slice(0, 10);
    var pg = guardDate(date, meta.what || 'تسوية المخزون');
    if (!pg.ok) return pg;
    var clean = [], bad = '', negByItem = {};
    (lines || []).forEach(function (l) {
      if (bad) return;
      var it = itemById(l.itemId);
      if (!it) { bad = 'الصنف مش موجود'; return; }
      var d = r2(num(l.delta));
      if (!d) return;
      var reason = String(l.reason || meta.reason || '').trim();
      if (reason.length < 4) { bad = 'مفيش تسوية من غير سبب مكتوب — «' + labelOf(it) + '» محتاج سبب'; return; }
      var before = num(it.stock), after = r2(before + d);
      if (after < 0) {
        bad = 'مينفعش رصيد «' + labelOf(it) + '» يبقى سالب: الموجود ' + qtyF(before) + ' والطلب ' + qtyF(Math.abs(d));
        return;
      }
      /* تسوية سالبة ما تنقصش من كمية مقفولة QC (مجمّعة على الصنف) */
      if (d < 0) {
        var negKey = it.id + '|' + String(l.batch || l.lot || '');
        negByItem[negKey] = (negByItem[negKey] || 0) + Math.abs(d);
        try {
          if (window.QBatchGuard && window.QBatchGuard.guard) {
            var bg = window.QBatchGuard.guard({ itemId: it.id, sku: it.sku, name: it.name,
              batch: l.batch || l.lot || '', batches: it.batches || it.lots || [],
              qty: negByItem[negKey], stock: before, kind: 'adjust' });
            if (!bg.ok) { bad = bg.msg; return; }
          }
        } catch (eBg) { bad = 'حارس قفل الدفعات وقع — التسوية اتوقفت احتياطيًا'; return; }
      }
      clean.push({ id: it.id, name: labelOf(it), delta: d, reason: reason, before: before, after: after });
    });
    if (bad) return { ok: false, msg: bad };
    if (!clean.length) return { ok: false, msg: 'مفيش تعديل في أي صنف' };
    var D = window.QD.load();
    D.items = Array.isArray(D.items) ? D.items : [];
    var at = nowIso(), db = loadDb(), n = num(db.seq), recs = [], missed = 0;
    clean.forEach(function (x) {
      var row = null;
      D.items.forEach(function (r) { if (r && r.id === x.id) row = r; });
      if (!row) { missed++; return; }
      row.stock = x.after;
      if (num(row.daily) > 0) row.days = Math.round((x.after / num(row.daily)) * 10) / 10;
      row.moves = Array.isArray(row.moves) ? row.moves : [];
      n++;
      var adjId = 'ADJ-' + n;
      row.moves.push({ delta: x.delta, reason: 'تسوية: ' + (meta.kind || 'تسوية') + ' — ' + x.reason, ref: adjId, at: at, after: x.after });
      recs.push({ id: adjId, itemId: row.id, name: row.name, delta: x.delta, before: x.before, after: x.after,
        kind: String(meta.kind || 'تسوية'), reason: x.reason, date: date, at: at, by: meName(), session: String(meta.session || '') });
    });
    if (missed) return { ok: false, msg: 'في ' + missed + ' صنف اختفى من المخزون قبل الحفظ — مفيش حاجة اتسجلت' };
    var okSave = false;
    try { okSave = window.QD.save(D) !== false; } catch (e) { okSave = false; }
    if (!okSave) return { ok: false, msg: 'حفظ المخزون فشل — مفيش أي حاجة اتسجلت' };
    db.seq = n;
    db.adjs = recs.concat(db.adjs).slice(0, 800);
    var dbOk = saveDb(db);
    refreshShell();
    audit('تسوية مخزون (' + String(meta.kind || 'تسوية') + '): ' + recs.length + ' صنف', {
      module: 'stockpro',
      detail: recs.map(function (r) { return r.name + ' ' + (r.delta > 0 ? '+' : '') + r.delta + ' — ' + r.reason; }).join(' · ')
    });
    if (!dbOk) return { ok: true, recs: recs, warn: 'المخزون اتظبط بس مستند التسوية ماحفظش — الحركة موجودة في دفتر الصنف' };
    return { ok: true, recs: recs };
  }
  function addAdjustment(input) {
    input = input || {};
    var d = r2(num(input.delta));
    if (!d) return { ok: false, msg: 'اكتب كمية أكبر من صفر' };
    return applyAdjust([{ itemId: input.itemId, delta: d, reason: input.reason }],
      { kind: input.kind || 'تسوية', reason: input.reason, date: input.date, what: 'تسوية مخزون' });
  }

  /* ================= الجرد ================= */
  /* الجرد بيقرا المسجل، بياخد المعدود، وبيحوّل الفرق لتسوية بسبب مكتوب — مرة واحدة وذريًّا. */
  function postCount(input) {
    input = input || {};
    var g = guard('stock', 'ترحيل جرد');
    if (!g.ok) return g;
    var date = String(input.date || today()).slice(0, 10);
    var pg = guardDate(date, 'جرد المخزون');
    if (!pg.ok) return pg;
    var note = String(input.note || '').trim();
    if (note.length < 4) return { ok: false, msg: 'اكتب سبب الجرد الأول — مفيش جرد من غير سبب' };
    var lines = (input.lines || []).filter(function (l) { return l && l.itemId; });
    var changed = lines.filter(function (l) { return Math.abs(r2(num(l.diff))) > 0.004; });
    if (!changed.length) return { ok: false, msg: 'مفيش فروقات في الجرد ده — مفيش حاجة هتترحّل' };
    var session = 'CNT-' + String(Date.now()).slice(-6);
    var adjLines = changed.map(function (l) {
      var r = String(l.reason || '').trim();
      return { itemId: l.itemId, delta: r2(num(l.diff)), reason: (note ? note + ' — ' : '') + (r || 'فرق جرد') };
    });
    var res = applyAdjust(adjLines, { kind: 'جرد', reason: note, date: date, session: session, what: 'ترحيل جرد' });
    if (!res.ok) return res;
    var db = loadDb();
    var rec = {
      id: session, date: date, at: nowIso(), by: meName(), note: note,
      lines: changed.map(function (l) {
        var it = itemById(l.itemId) || {};
        return { itemId: l.itemId, name: labelOf(it) || String(l.name || ''), system: r2(num(l.system)),
          counted: r2(num(l.counted)), diff: r2(num(l.diff)), reason: String(l.reason || '') };
      }),
      plus: r2(changed.reduce(function (a, l) { return a + Math.max(0, num(l.diff)); }, 0)),
      minus: r2(changed.reduce(function (a, l) { return a + Math.max(0, -num(l.diff)); }, 0)),
      value: r2(changed.reduce(function (a, l) { var it = itemById(l.itemId); return a + num(l.diff) * (it ? num(it.cost) : 0); }, 0)),
      adjs: (res.recs || []).map(function (x) { return x.id; })
    };
    db.counts = [rec].concat(db.counts).slice(0, 120);
    var ok = saveDb(db);
    return { ok: true, count: rec, warn: ok ? (res.warn || '') : 'الفرق اترحّل على المخزون بس مستند الجرد ماحفظش' };
  }
  function counts() { return loadDb().counts; }
  function adjustments() { return loadDb().adjs; }

  /* ================= حالة الشاشة ================= */
  var TABS = [
    { k: 'ledger', t: 'دفتر الحركة' },
    { k: 'count', t: 'جرد' },
    { k: 'limits', t: 'حد أدنى/أقصى' },
    { k: 'value', t: 'تقييم المخزون' }
  ];
  var ST = {
    tab: 'ledger', from: '', to: '', q: '', item: '', movedOnly: false, badOnly: false,
    countQ: '', countNote: '', countDate: '', draft: {}, valQ: '', valCat: '', deadOnly: false, needOnly: false, mounted: false
  };
  function ensurePeriod() {
    if (!ST.from) ST.from = monthStart(today());
    if (!ST.to) ST.to = today();
    if (ST.from > ST.to) { var t = ST.from; ST.from = ST.to; ST.to = t; }
  }
  function periodLabel() { return 'من ' + arDate(ST.from) + ' إلى ' + arDate(ST.to); }

  /* ================= الستايل ================= */
  var CSS = '' +
    '.sp-note{font-size:11.5px;color:var(--text-2,var(--muted));line-height:1.9;background:var(--surface-2,rgba(255,255,255,.03));border:1px solid var(--line,var(--border));border-radius:9px;padding:9px 11px}' +
    '.sp-note.bad{color:#F26D6D;border-color:rgba(242,109,109,.4);background:rgba(242,109,109,.07)}' +
    '.sp-note.ok{color:#4ADE80;border-color:rgba(74,222,128,.35);background:rgba(74,222,128,.06)}' +
    '.sp-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:0 0 12px}' +
    '.sp-bar .grow{flex:1;min-width:150px}' +
    '.sp-in{height:34px;border-radius:9px;border:1px solid var(--border);background:rgba(255,255,255,.04);color:inherit;font:inherit;font-size:13px;padding:0 10px;width:100%;box-sizing:border-box}' +
    '.sp-in.num{font-variant-numeric:tabular-nums;letter-spacing:.02em}' +
    '.sp-in.sm{width:92px;height:32px;font-size:12.5px;text-align:center}' +
    '.sp-in.mid{width:120px;height:32px;font-size:12.5px}' +
    '.sp-row{display:grid;gap:10px;align-items:end}' +
    '.sp-row.c2{grid-template-columns:1fr 1fr}' +
    '.sp-row.c3{grid-template-columns:repeat(3,1fr)}' +
    '.sp-k{font-size:11px;color:var(--text-3,var(--dim));margin-bottom:4px}' +
    '.sp-acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center}' +
    '.sp-dim{color:var(--text-2,var(--muted));font-size:11.5px;line-height:1.8}' +
    '.sp-mono{font-variant-numeric:tabular-nums;white-space:nowrap}' +
    '.sp-plus{color:#4ADE80}' +
    '.sp-minus{color:#F26D6D}' +
    '.sp-chip{display:inline-flex;align-items:center;gap:5px;height:28px;padding:0 10px;border-radius:9px;font-size:11.5px;font-weight:700;border:1px solid var(--border);background:rgba(255,255,255,.04);color:inherit;cursor:pointer}' +
    '.sp-chip.on{background:rgba(255,199,0,.16);border-color:rgba(255,199,0,.5);color:#FFC700}' +
    '.sp-chip.bad{color:#F26D6D;border-color:rgba(242,109,109,.4)}' +
    '.sp-chip.ok{color:#4ADE80;border-color:rgba(74,222,128,.35)}' +
    '.sp-itemhead{display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;padding:14px 16px;border-bottom:1px solid var(--border)}' +
    '.sp-itemhead h3{margin:0;font-size:17px;font-weight:800}' +
    '.sp-itemhead .meta{font-size:11.5px;color:var(--text-2,var(--muted));margin-top:3px}' +
    '.sp-open{cursor:pointer}' +
    '.sp-open:hover td{background:rgba(255,255,255,.03)}' +
    '.sp-tot td{font-weight:800;background:rgba(255,255,255,.03)}' +
    '.sp-tbl{font-size:12.5px;min-width:720px}' +
    '.sp-tbl th{white-space:nowrap}' +
    '.sp-tbl td{white-space:normal!important;overflow:visible!important;word-break:break-word;line-height:1.6}' +
    '.sp-tbl td.num,.sp-tbl td.sp-mono{font-size:12.5px;white-space:nowrap!important}' +
    '@media (max-width:1180px){.sp-row.c3{grid-template-columns:1fr 1fr}}' +
    '.sp-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(162px,1fr));gap:10px}' +
    '@media (max-width:760px){.sp-kpis{grid-template-columns:1fr 1fr}.sp-kpis .kpi .v{font-size:19px}.sp-kpis .kpi .d{font-size:11px}.sp-kpis .kpi{padding:10px 12px}}' +
    '@media (max-width:760px){' +
    '.sp-row.c2,.sp-row.c3{grid-template-columns:1fr}' +
    '.sp-in,.sp-in.sm,.sp-in.mid{width:100%;height:42px;font-size:15px;text-align:right}' +
    '.sp-bar{gap:6px}' +
    '.sp-bar .grow{flex:1 0 100%}' +
    '.sp-itemhead{padding:12px}' +
    '}';
  function injectCSS() {
    if ($('spStyle')) return;
    var s = document.createElement('style');
    s.id = 'spStyle';
    s.appendChild(document.createTextNode(CSS));
    (document.head || document.documentElement).appendChild(s);
  }

  /* ================= أجزاء مشتركة ================= */
  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v)) && String(v).indexOf('ج') < 0;
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div>' +
      '<div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }
  function head() {
    return '<div class="page-head"><div><h1>' + esc(TITLE) + '</h1>' +
      '<div class="desc">دفتر حركة لكل صنف، جرد بفروقات مكتوبة، حدود طلب، وتقييم يطابق شاشة المخزون — كله من نفس أرقام التطبيق.</div></div>' +
      '<div class="actions no-print">' +
      '<button class="btn" data-sp-act="print" data-v="main"' + gateAttr('طباعة المخزون') + '>طباعة</button>' +
      '<button class="btn" data-sp-act="refresh">تحديث</button>' +
      '<button class="btn primary" data-sp-act="adj">تسوية مخزون</button>' +
      '</div></div>';
  }
  function tabs() {
    return '<div class="qtabs no-print">' + TABS.map(function (t) {
      return '<button class="qtab' + (ST.tab === t.k ? ' on' : '') + '" data-sp-act="tab" data-v="' + t.k + '">' + esc(t.t) + '</button>';
    }).join('') + '</div>';
  }
  function periodBar() {
    ensurePeriod();
    var chips = [
      { k: 'month', t: 'الشهر الحالي' },
      { k: 'd30', t: 'آخر ٣٠ يوم' },
      { k: 'd90', t: 'آخر ٩٠ يوم' },
      { k: 'year', t: 'من أول السنة' }
    ];
    return '<div class="panel no-print" style="margin-bottom:12px"><div style="padding:12px 14px">' +
      '<div class="sp-bar" style="margin:0">' +
      '<span class="sp-chip" style="border:0;background:transparent;color:var(--text-2,var(--muted));cursor:default">' + esc(periodLabel()) + '</span>' +
      chips.map(function (c) { return '<button class="sp-chip" data-sp-act="period" data-v="' + c.k + '">' + esc(c.t) + '</button>'; }).join('') +
      '</div>' +
      '<div class="sp-row c3" style="margin-top:10px">' +
      '<div><div class="sp-k">من تاريخ</div>' + window.QUI.dateField('spFrom', { value: arDate(ST.from), hint: 'تاريخ البداية' }) + '</div>' +
      '<div><div class="sp-k">إلى تاريخ</div>' + window.QUI.dateField('spTo', { value: arDate(ST.to), hint: 'تاريخ النهاية' }) + '</div>' +
      '<div><button class="btn" data-sp-act="applyperiod" style="width:100%">طبّق الفترة</button></div>' +
      '</div></div></div>';
  }
  function emptyPanel(title, msg, btn) {
    return '<div class="panel" style="padding:26px 18px;text-align:center">' +
      '<div style="font-size:15.5px;font-weight:800;margin-bottom:6px">' + esc(title) + '</div>' +
      '<div class="sp-dim" style="max-width:440px;margin:0 auto 12px">' + esc(msg) + '</div>' +
      (btn || '') + '</div>';
  }
  function noItemsPanel() {
    return emptyPanel('مفيش أصناف في المخزون',
      'المخزون المتقدم بيشتغل على أصنافك الحقيقية — ضيف أصناف الأول من شاشة «المخزون» أو «أصناف متقدمة»، وبعدها الدفتر والجرد والتقييم هيشتغلوا على طول.',
      '<button class="btn primary" data-sp-act="go" data-v="stock">افتح شاشة المخزون</button>');
  }

  /* ================= تبويب ١: دفتر الحركة ================= */
  function ledgerKpis(rows, tot) {
    var gate = ledgerGateOf(rows);
    return '<div class="sp-kpis">' +
      kpi('قيمة المخزون', money(tot.value), 'كمية × متوسط التكلفة', 'green') +
      kpi('أصناف', fmt(rows.length), 'في الدفتر', 'blue') +
      kpi('داخل الفترة', qtyF(tot.inQ), 'وحدات: مشتريات ومرتجعات بيع', 'gold') +
      kpi('خارج الفترة', qtyF(tot.outQ), 'وحدات: بيع ومرتجع مشتريات', 'orange') +
      kpi('تسويات الفترة', qtyF(tot.adjNet),
        tot.bad ? fmt(tot.bad) + ' صنف مش متوازن'
          : gate.canClaimBalanced ? 'الأصناف اللي ليها حركات متوازنة في الفترة'
          : (!rows.length ? 'مفيش أصناف في الدفتر' : 'لسه مفيش حركات مسجلة — التوازن مش متحقق منه'),
        tot.bad ? 'red' : gate.canClaimBalanced ? 'green' : 'gold') +
      (tot.negative ? kpi('رصيد سالب', fmt(tot.negative) + ' صنف', 'لازم يتصلح فورًا', 'red') : '') +
      '</div>';
  }
  function ledgerSummary(rows, tot) {
    if (!items().length) return noItemsPanel();
    var body = rows.map(function (r) {
      var tag = !r.ok ? ' <span class="tag bad">مش متوازن</span>' : (r.negative ? ' <span class="tag bad">سالب</span>' : '');
      return '<tr class="sp-open" data-sp-act="open" data-v="' + esc(r.id) + '">' +
        '<td class="sp-mono" data-l="الكود">' + esc(r.sku) + '</td>' +
        '<td data-l="الصنف"><b>' + esc(r.name) + '</b>' + tag +
        '<div class="sp-dim">' + esc(r.unit) + (r.cat ? ' · ' + esc(r.cat) : '') + '</div></td>' +
        '<td class="num sp-mono" data-l="رصيد أول">' + qtyF(r.opening) + '</td>' +
        '<td class="num sp-mono sp-plus" data-l="داخل">' + (r.inQ ? qtyF(r.inQ) : '—') + '</td>' +
        '<td class="num sp-mono sp-minus" data-l="خارج">' + (r.outQ ? qtyF(r.outQ) : '—') + '</td>' +
        '<td class="num sp-mono" data-l="تسويات">' + (r.adjNet ? qtyF(r.adjNet) : '—') + '</td>' +
        '<td class="num sp-mono" data-l="رصيد آخر"><b>' + qtyF(r.closing) + '</b></td>' +
        '<td class="num sp-mono" data-l="متوسط التكلفة">' + moneyT(r.cost) + '</td>' +
        '<td class="num sp-mono" data-l="القيمة">' + moneyT(r.value) + '</td>' +
        '<td class="no-print" data-l=""><button class="btn sm ghost" data-sp-act="open" data-v="' + esc(r.id) + '">الدفتر</button></td>' +
        '</tr>';
    }).join('');
    return '<div class="panel"><div class="panel-head"><h2>دفتر الحركة — كل الأصناف</h2><div class="spacer"></div>' +
      '<span class="chip">' + esc(periodLabel()) + '</span></div>' +
      '<div style="padding:10px 14px" class="no-print"><div class="sp-bar" style="margin:0">' +
      '<div class="grow"><input class="sp-in" id="spQ" data-sp-q="1" placeholder="ابحث باسم الصنف أو الكود أو الفئة" value="' + esc(ST.q) + '"></div>' +
      '<button class="sp-chip' + (ST.movedOnly ? ' on' : '') + '" data-sp-act="toggle" data-v="movedOnly">اللي عليه حركة بس</button>' +
      '<button class="sp-chip' + (ST.badOnly ? ' on' : '') + '" data-sp-act="toggle" data-v="badOnly">اللي مش متوازن</button>' +
      '</div></div>' +
      (rows.length ? '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl qcards sp-tbl"><thead><tr>' +
        '<th>الكود</th><th>الصنف</th><th>رصيد أول</th>' +
        '<th>داخل</th><th>خارج</th><th>تسويات</th>' +
        '<th>رصيد آخر</th><th>متوسط التكلفة</th><th>القيمة</th><th class="no-print"></th>' +
        '</tr></thead><tbody>' + body + '</tbody>' +
        '<tfoot><tr class="sp-tot"><td colspan="2">الإجمالي (' + fmt(rows.length) + ' صنف)</td>' +
        '<td class="num sp-mono">' + moneyT(tot.opening) + '</td>' +
        '<td class="num sp-mono">' + qtyF(tot.inQ) + '</td>' +
        '<td class="num sp-mono">' + qtyF(tot.outQ) + '</td>' +
        '<td class="num sp-mono">' + qtyF(tot.adjNet) + '</td>' +
        '<td class="num sp-mono">' + moneyT(tot.closing) + '</td><td></td>' +
        '<td class="num sp-mono">' + moneyT(tot.value) + '</td><td class="no-print"></td></tr></tfoot></table></div>'
        : '<div style="padding:20px;text-align:center" class="sp-dim">مفيش أصناف مطابقة للفلتر ده.</div>') +
      '<div style="padding:12px 16px;border-top:1px solid var(--border)" class="sp-dim">' +
      'المعادلة اللي كل صف بيتحقق منها: <b>رصيد أول + داخل − خارج = رصيد آخر</b>. عمود «تسويات» صافي التسويات للتتبّع، وهي محسوبة جوّه داخل/خارج حسب اتجاهها. ' +
      'الداخل = استلامات المشتريات + مرتجع البيع + تسويات الزيادة · الخارج = البيع + مرتجع المشتريات + تسويات النقص.' +
      '</div></div>';
  }
  function itemLedgerPanel(it) {
    ensurePeriod();
    var L = ledgerOf(it, ST.from, ST.to);
    var bal = L.opening, rows = '';
    var mv = L.moves;
    if (!mv.length) {
      rows = '<tr><td colspan="7" style="text-align:center" class="sp-dim">مفيش حركة على الصنف في الفترة دي.</td></tr>';
    } else {
      rows = mv.map(function (m) {
        var sign = m.dir === 'in' ? 1 : -1;
        bal = r2(bal + sign * m.qty);
        return '<tr>' +
          '<td data-l="التاريخ" style="white-space:nowrap">' + esc(arDate(m.date)) + '</td>' +
          '<td data-l="النوع"><span class="tag ' + (m.dir === 'in' ? 'ok' : (m.kind === 'بيع' ? 'gold' : 'warn')) + '">' + esc(m.kind) + '</span></td>' +
          '<td data-l="المرجع" class="sp-mono">' + esc(m.ref || '—') + '</td>' +
          '<td data-l="داخل" class="num sp-mono sp-plus">' + (m.dir === 'in' ? qtyF(m.qty) : '—') + '</td>' +
          '<td data-l="خارج" class="num sp-mono sp-minus">' + (m.dir === 'out' ? qtyF(m.qty) : '—') + '</td>' +
          '<td data-l="الرصيد" class="num sp-mono"><b>' + qtyF(bal) + '</b></td>' +
          '<td data-l="السبب" style="font-size:11.5px;color:var(--text-2,var(--muted))">' + esc(m.reason || '—') + '</td>' +
          '</tr>';
      }).join('');
    }
    var warn = '';
    var mat = materialOf(it);
    if (mat) warn += '<div class="sp-note" style="margin:12px 16px 0">خامات الورشة: المتاح بعد الحجز <b>' + qtyF(mat.available) + '</b> من ' + qtyF(mat.qty) +
      ' ' + esc(mat.unit || '') + ' — محجوز ' + qtyF(mat.reserved) + ' لشغل مفتوح. الرصيد فوق هو رصيد المخزون، والحجز ده بيتخصم منه في شاشة الشغل.</div>';
    if (!L.ok) warn += '<div class="sp-note bad" style="margin:12px 16px 0">الصف ده مش متوازن — راجع الحركات، فيه حركة مرجعها مش موجود.</div>';
    if (L.negative) warn += '<div class="sp-note bad" style="margin:12px 16px 0">فيه رصيد سالب في الفترة دي (أول ' + qtyF(L.opening) + ' أو آخر ' + qtyF(L.closing) + '). صلّحه بتسوية بسبب مكتوب.</div>';
    return '<div class="panel" style="margin-bottom:12px">' +
      '<div class="sp-itemhead"><div><h3>' + esc(L.name) + '</h3>' +
      '<div class="meta">' + esc(L.sku) + ' · ' + esc(L.unit) + (L.cat ? ' · ' + esc(L.cat) : '') + ' · الرصيد الحالي <b>' + qtyF(L.stock) + '</b> ' + esc(L.unit) + '</div></div>' +
      '<div class="sp-acts no-print">' +
      '<button class="btn sm" data-sp-act="back">كل الأصناف</button>' +
      '<button class="btn sm" data-sp-act="adj" data-v="' + esc(L.id) + '">تسوية</button>' +
      '<button class="btn sm" data-sp-act="tab" data-v="limits">حدود الصنف</button>' +
      '<button class="btn sm ghost" data-sp-act="print" data-v="main"' + gateAttr('طباعة دفتر الحركة') + '>طباعة الدفتر</button>' +
      '</div></div>' +
      '<div class="sp-kpis" style="padding:12px 16px 0">' +
      kpi('رصيد أول', qtyF(L.opening), arDate(ST.from), 'blue') +
      kpi('داخل', qtyF(L.inQ), 'مشتريات ومرتجعات بيع', 'gold') +
      kpi('خارج', qtyF(L.outQ), 'بيع ومرتجع مشتريات', 'orange') +
      kpi('رصيد آخر', qtyF(L.closing), arDate(ST.to), 'green') +
      kpi('القيمة', money(L.value), 'كمية × متوسط التكلفة', 'green') +
      '</div>' + warn +
      '<div class="tbl-wrap" style="max-height:none;margin-top:12px"><table class="q-numrtl qcards sp-tbl"><thead><tr>' +
      '<th style="width:14%">التاريخ</th><th style="width:12%">النوع</th><th style="width:14%">المرجع</th>' +
      '<th style="width:9%">داخل</th><th style="width:9%">خارج</th><th style="width:10%">الرصيد</th><th>السبب</th>' +
      '</tr></thead><tbody>' +
      '<tr style="background:rgba(255,255,255,.03)"><td data-l="التاريخ">' + esc(arDate(ST.from)) + '</td>' +
      '<td data-l="النوع"><span class="tag">رصيد أول</span></td><td data-l="المرجع">—</td>' +
      '<td class="num sp-mono">—</td><td class="num sp-mono">—</td>' +
      '<td class="num sp-mono"><b>' + qtyF(L.opening) + '</b></td>' +
      '<td data-l="السبب" class="sp-dim">رصيد الصنف قبل أول حركة في الفترة</td></tr>' +
      rows +
      '<tr class="sp-tot"><td colspan="3">رصيد آخر الفترة</td>' +
      '<td class="num sp-mono">' + qtyF(L.inQ) + '</td><td class="num sp-mono">' + qtyF(L.outQ) + '</td>' +
      '<td class="num sp-mono">' + qtyF(L.closing) + '</td><td class="sp-dim">رصيد أول + داخل − خارج</td></tr>' +
      '</tbody></table></div>' +
      '<div style="padding:12px 16px;border-top:1px solid var(--border)" class="sp-dim">' +
      (!mv.length ? '<span class="sp-chip">مفيش حركات في الفترة — التوازن مش متحقق منه</span> '
        : L.ok ? '<span class="sp-chip ok">الدفتر متوازن على الحركات المسجلة ✓</span> '
        : '<span class="sp-chip bad">الدفتر مش متوازن</span> ') +
      'رصيد أول ' + qtyF(L.opening) + ' + داخل ' + qtyF(L.inQ) + ' − خارج ' + qtyF(L.outQ) + ' = ' + qtyF(L.closing) +
      ' · رصيد الصنف المسجل حاليًا ' + qtyF(L.stock) +
      '</div></div>';
  }
  function ledgerTab() {
    ensurePeriod();
    var rows = allLedger(ST.from, ST.to, { q: ST.q, movedOnly: ST.movedOnly, badOnly: ST.badOnly });
    var tot = ledgerTotals(rows);
    var item = ST.item ? itemById(ST.item) : null;
    var html = periodBar() + '<div id="spMain">';
    if (!items().length) return html + noItemsPanel() + '</div>';
    html += ledgerKpis(rows, tot);
    html += ledgerBannerHtml(rows);
    html += '<div style="height:12px"></div>';
    html += item ? itemLedgerPanel(item) : ledgerSummary(rows, tot);
    return html + '</div>';
  }

  /* ================= تبويب ٢: الجرد ================= */
  function draftOf(id) { return ST.draft[id] || (ST.draft[id] = { counted: '', reason: '' }); }
  function countRows() {
    var q = String(ST.countQ || '').trim().toLowerCase();
    return items().filter(function (it) {
      if (!q) return true;
      return (String(it.name || '') + ' ' + String(it.sku || '') + ' ' + String(it.cat || '')).toLowerCase().indexOf(q) > -1;
    });
  }
  function countStats(rows) {
    var s = { counted: 0, plus: 0, minus: 0, value: 0, diffs: 0 };
    rows.forEach(function (it) {
      var d = ST.draft[it.id];
      if (!d || String(d.counted).trim() === '') return;
      var counted = num(d.counted), system = num(it.stock), diff = r2(counted - system);
      s.counted++;
      if (diff > 0.004) { s.plus = r2(s.plus + diff); s.diffs++; }
      else if (diff < -0.004) { s.minus = r2(s.minus + Math.abs(diff)); s.diffs++; }
      s.value = r2(s.value + diff * num(it.cost));
    });
    return s;
  }
  function countTab() {
    if (!items().length) return '<div id="spMain">' + noItemsPanel() + '</div>';
    var rows = countRows(), s = countStats(rows);
    var todayIso = ST.countDate || today();
    var body = rows.map(function (it) {
      var d = ST.draft[it.id] || { counted: '', reason: '' };
      var has = String(d.counted).trim() !== '';
      var diff = has ? r2(num(d.counted) - num(it.stock)) : 0;
      var cls = !has || Math.abs(diff) < 0.005 ? '' : (diff > 0 ? 'sp-plus' : 'sp-minus');
      var txt = !has ? '—' : (diff > 0 ? '+' + qtyF(diff) : (diff < 0 ? qtyF(diff) : '0'));
      return '<tr>' +
        '<td class="sp-mono" data-l="الكود">' + esc(it.sku || it.id) + '</td>' +
        '<td data-l="الصنف"><b>' + esc(it.name) + '</b><div class="sp-dim">' + esc(unitOf(it)) + (it.cat ? ' · ' + esc(it.cat) : '') + '</div></td>' +
        '<td class="num sp-mono" data-l="المسجل">' + qtyF(it.stock) + '</td>' +
        '<td data-l="المعدود"><input class="sp-in sm num" id="spc-' + esc(it.id) + '" data-sp-count="' + esc(it.id) + '" inputmode="decimal" value="' + esc(d.counted) + '" placeholder="—"></td>' +
        '<td class="num sp-mono ' + cls + '" data-l="الفرق" id="spd-' + esc(it.id) + '">' + txt + '</td>' +
        '<td data-l="سبب الفرق"><input class="sp-in" id="spr-' + esc(it.id) + '" data-sp-reason="' + esc(it.id) + '" value="' + esc(d.reason) + '" placeholder="سبب الفرق (لو فيه)"></td>' +
        '</tr>';
    }).join('');
    return '<div id="spMain">' +
      '<div class="panel no-print" style="margin-bottom:12px"><div style="padding:12px 14px">' +
      '<div class="sp-row c3">' +
      '<div><div class="sp-k">تاريخ الجرد</div>' + window.QUI.dateField('spCountDate', { value: arDate(todayIso), hint: 'تاريخ ترحيل الجرد' }) + '</div>' +
      '<div><div class="sp-k">سبب الجرد (إجباري)</div><input class="sp-in" id="spCountNote" value="' + esc(ST.countNote) + '" placeholder="مثال: جرد آخر الشهر"></div>' +
      '<div><div class="sp-k">بحث</div><input class="sp-in" id="spCountQ" data-sp-countq="1" value="' + esc(ST.countQ) + '" placeholder="اسم الصنف أو الكود"></div>' +
      '</div>' +
      '<div class="sp-bar" style="margin:12px 0 0">' +
      '<button class="sp-chip" data-sp-act="fillall">املا المعدود بالمسجل</button>' +
      '<button class="sp-chip" data-sp-act="clearall">امسح المعدود</button>' +
      '<button class="btn primary" data-sp-act="postcount">رحّل الجرد</button>' +
      '</div>' +
      '<div class="sp-note" style="margin-top:10px">الفرق بيترحّل كتسوية بسبب مكتوب على كل صنف، وبيتحفظ مستند جرد بالوقت والمسؤول. مفيش أي صنف بيتغير من غير سبب، ومفيش رصيد بيتحول لسالب.</div>' +
      '</div></div>' +
      '<div class="panel"><div class="panel-head"><h2>ورقة الجرد</h2><div class="spacer"></div>' +
      '<span class="chip">اتعدّ ' + fmt(s.counted) + ' من ' + fmt(rows.length) + '</span>' +
      '<span class="chip ' + (s.diffs ? 'gold' : 'teal') + '">' + fmt(s.diffs) + ' فرق</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl qcards"><thead><tr>' +
      '<th style="width:9%">الكود</th><th style="width:26%">الصنف</th><th style="width:11%">المسجل</th>' +
      '<th style="width:13%">المعدود</th><th style="width:10%">الفرق</th><th>سبب الفرق</th>' +
      '</tr></thead><tbody>' + (body || '<tr><td colspan="6" style="text-align:center" class="sp-dim">مفيش أصناف مطابقة.</td></tr>') + '</tbody>' +
      '<tfoot><tr class="sp-tot" id="spTotals"><td colspan="3">الإجمالي</td>' +
      '<td class="num sp-mono">' + qtyF(s.counted) + ' صنف</td>' +
      '<td class="num sp-mono">+' + qtyF(s.plus) + ' / −' + qtyF(s.minus) + '</td>' +
      '<td class="sp-dim">صافي قيمة الفرق: <b>' + money(s.value) + '</b></td></tr></tfoot></table></div></div>' +
      countHistoryPanel() + '</div>';
  }
  function countHistoryPanel() {
    var list = counts();
    if (!list.length) return '';
    var rows = list.slice(0, 12).map(function (c) {
      return '<tr>' +
        '<td data-l="التاريخ" style="white-space:nowrap">' + esc(arDate(c.date)) + '</td>' +
        '<td data-l="السبب">' + esc(c.note || '—') + '</td>' +
        '<td class="num sp-mono" data-l="أصناف">' + fmt((c.lines || []).length) + '</td>' +
        '<td class="num sp-mono sp-plus" data-l="زيادة">+' + qtyF(c.plus) + '</td>' +
        '<td class="num sp-mono sp-minus" data-l="نقص">−' + qtyF(c.minus) + '</td>' +
        '<td class="num sp-mono" data-l="قيمة الفرق">' + money(c.value) + '</td>' +
        '<td data-l="اللي عمله">' + esc(c.by || '—') + '</td>' +
        '</tr>';
    }).join('');
    return '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>جرد سابق</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(list.length) + ' مستند</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl qcards"><thead><tr>' +
      '<th>التاريخ</th><th>السبب</th><th>أصناف</th><th>زيادة</th><th>نقص</th><th>قيمة الفرق</th><th>اللي عمله</th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }

  /* ================= تبويب ٣: الحدود ================= */
  function limDraftOf(it) {
    var d = ST.limDraft || (ST.limDraft = {});
    if (!d[it.id]) d[it.id] = { min: String(minOf(it) || ''), max: String(maxOf(it) || '') };
    return d[it.id];
  }
  function limitsTab() {
    if (!items().length) return '<div id="spMain">' + noItemsPanel() + '</div>';
    var all = limitRows(), q = String(ST.q || '').trim().toLowerCase();
    var rows = all.filter(function (r) {
      if (ST.needOnly && r.state === 'تمام') return false;
      if (!q) return true;
      return (r.name + ' ' + r.sku).toLowerCase().indexOf(q) > -1;
    });
    var under = all.filter(function (r) { return r.state === 'تحت الحد'; });
    var over = all.filter(function (r) { return r.state === 'فوق الحد'; });
    var noLim = all.filter(function (r) { return !r.min && !r.max; });
    var need = r2(under.reduce(function (a, r) { return a + r.value; }, 0));
    var body = rows.map(function (r) {
      var d = limDraftOf({ id: r.id });
      var st = r.state === 'تحت الحد' ? 'bad' : (r.state === 'فوق الحد' ? 'warn' : 'ok');
      return '<tr>' +
        '<td class="sp-mono" data-l="الكود">' + esc(r.sku) + '</td>' +
        '<td data-l="الصنف"><b>' + esc(r.name) + '</b><div class="sp-dim">' + esc(r.unit) + '</div></td>' +
        '<td class="num sp-mono" data-l="المخزون">' + qtyF(r.qty) + '</td>' +
        '<td class="num sp-mono" data-l="تغطية">' + (r.coverage == null ? '—' : qtyF(r.coverage) + ' يوم') + '</td>' +
        '<td data-l="حد أدنى"><input class="sp-in sm num" id="spmin-' + esc(r.id) + '" data-sp-min="' + esc(r.id) + '" inputmode="decimal" value="' + esc(d.min) + '" placeholder="0"></td>' +
        '<td data-l="حد أقصى"><input class="sp-in sm num" id="spmax-' + esc(r.id) + '" data-sp-max="' + esc(r.id) + '" inputmode="decimal" value="' + esc(d.max) + '" placeholder="0"></td>' +
        '<td class="num sp-mono" data-l="مقترح طلب">' + (r.suggest ? qtyF(r.suggest) : '—') + '</td>' +
        '<td data-l="الحالة"><span class="tag ' + st + '">' + esc(r.state) + '</span></td>' +
        '</tr>';
    }).join('');
    return '<div id="spMain">' +
      '<div class="sp-kpis">' +
      kpi('تحت الحد الأدنى', fmt(under.length) + ' صنف', 'محتاجة طلب', under.length ? 'red' : 'green') +
      kpi('فوق الحد الأقصى', fmt(over.length) + ' صنف', 'رأس مال واقف', over.length ? 'gold' : 'green') +
      kpi('قيمة الطلب المقترح', money(need), 'بمتوسط التكلفة', 'blue') +
      kpi('بلا حدود', fmt(noLim.length) + ' صنف', 'لسه مفيش حد أدنى أو أقصى', noLim.length ? 'orange' : 'green') +
      '</div>' +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>حدود الطلب</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(rows.length) + ' صنف</span></div>' +
      '<div style="padding:10px 14px" class="no-print"><div class="sp-bar" style="margin:0">' +
      '<div class="grow"><input class="sp-in" id="spQ" data-sp-q="1" value="' + esc(ST.q) + '" placeholder="ابحث باسم الصنف أو الكود"></div>' +
      '<button class="sp-chip' + (ST.needOnly ? ' on' : '') + '" data-sp-act="toggle" data-v="needOnly">بس اللي محتاج طلب</button>' +
      '<button class="sp-chip" data-sp-act="autolimits">اقترح حدود من البيع اليومي</button>' +
      '<button class="btn primary" data-sp-act="savelimits">احفظ الحدود</button>' +
      '</div></div>' +
      (rows.length ? '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl qcards"><thead><tr>' +
        '<th style="width:9%">الكود</th><th style="width:26%">الصنف</th><th style="width:10%">المخزون</th><th style="width:10%">تغطية</th>' +
        '<th style="width:12%">حد أدنى</th><th style="width:12%">حد أقصى</th><th style="width:11%">مقترح طلب</th><th>الحالة</th>' +
        '</tr></thead><tbody>' + body + '</tbody></table></div>'
        : '<div style="padding:20px;text-align:center" class="sp-dim">مفيش أصناف مطابقة للفلتر ده.</div>') +
      '<div style="padding:12px 16px;border-top:1px solid var(--border)" class="sp-dim">' +
      'الحد الأدنى مشترك مع «مشتريات برو» — نفس الرقم اللي بيطلّع تنبيه «صنف تحت حد الطلب». ' +
      'الاقتراح: الحد الأدنى = استهلاك ١٤ يوم، والحد الأقصى = استهلاك ٤٥ يوم، والكمية المقترحة = الحد الأقصى − المخزون.' +
      '</div></div></div>';
  }

  /* ================= تبويب ٤: التقييم ================= */
  function valRows() {
    var v = valuation(), q = String(ST.valQ || '').trim().toLowerCase();
    var dead = num(loadDb().settings.deadDays) || 60;
    var rows = v.rows.filter(function (r) {
      if (ST.valCat && r.cat !== ST.valCat) return false;
      if (ST.deadOnly && r.lastSale && dayDiff(r.lastSale, today()) < dead) return false;
      if (!q) return true;
      return (r.name + ' ' + r.sku + ' ' + r.cat).toLowerCase().indexOf(q) > -1;
    });
    rows.sort(function (a, b) { return b.value - a.value; });
    return { v: v, rows: rows, dead: dead };
  }
  function valueTab() {
    if (!items().length) return '<div id="spMain">' + noItemsPanel() + '</div>';
    var o = valRows(), v = o.v, rows = o.rows, dead = o.dead;
    var cats = v.cats.map(function (c) {
      return '<tr>' +
        '<td data-l="الفئة"><b>' + esc(c.cat) + '</b></td>' +
        '<td class="num sp-mono" data-l="أصناف">' + fmt(c.count) + '</td>' +
        '<td class="num sp-mono" data-l="كمية">' + qtyF(c.qty) + '</td>' +
        '<td class="num sp-mono" data-l="القيمة">' + moneyT(c.value) + '</td>' +
        '<td class="num sp-mono" data-l="النسبة">' + pctTxt(c.value, v.total) + '</td>' +
        '</tr>';
    }).join('');
    var body = rows.map(function (r) {
      var days = r.lastSale ? dayDiff(r.lastSale, today()) : null;
      var tag = days == null ? '<span class="tag warn">مفيش بيع مسجل</span>'
        : (days >= dead ? '<span class="tag bad">راكد ' + fmt(days) + ' يوم</span>' : '<span class="tag ok">بيتحرك</span>');
      return '<tr>' +
        '<td class="sp-mono" data-l="الكود">' + esc(r.sku) + '</td>' +
        '<td data-l="الصنف"><b>' + esc(r.name) + '</b><div class="sp-dim">' + esc(r.cat) + '</div></td>' +
        '<td class="num sp-mono" data-l="الكمية">' + qtyF(r.qty) + ' ' + esc(r.unit) + '</td>' +
        '<td class="num sp-mono" data-l="متوسط التكلفة">' + moneyT(r.cost) + '</td>' +
        '<td class="num sp-mono" data-l="القيمة"><b>' + moneyT(r.value) + '</b></td>' +
        '<td class="num sp-mono" data-l="النسبة">' + pctTxt(r.value, v.total) + '</td>' +
        '<td data-l="آخر بيع">' + (r.lastSale ? esc(arDate(r.lastSale)) : '—') + '</td>' +
        '<td data-l="الحالة">' + tag + '</td>' +
        '</tr>';
    }).join('');
    var match = Math.abs(v.diff) < 0.5;
    var sum = r2(rows.reduce(function (a, r) { return a + r.value; }, 0));
    var catOpts = '<option value="">كل الفئات</option>' + v.cats.map(function (c) {
      return '<option value="' + esc(c.cat) + '"' + (ST.valCat === c.cat ? ' selected' : '') + '>' + esc(c.cat) + '</option>';
    }).join('');
    return '<div id="spMain">' +
      '<div class="sp-kpis">' +
      kpi('قيمة المخزون', money(v.total), 'كمية × متوسط التكلفة', 'green') +
      kpi('قيمة شاشة المخزون', money(v.shellTotal), 'نفس المعادلة', 'blue') +
      kpi('الفرق', match ? 'مطابق' : money(v.diff), match ? 'فرق تقريب العرض ' + moneyT(v.diff) + ' ج' : 'فيه اختلاف — راجع الأصناف', match ? 'green' : 'red') +
      kpi('أصناف', fmt(v.rows.length), fmt(v.cats.length) + ' فئة', 'blue') +
      kpi('أعلى فئة', v.cats.length ? esc(v.cats[0].cat) : '—', v.cats.length ? money(v.cats[0].value) + ' · ' + pctTxt(v.cats[0].value, v.total) : '', 'gold') +
      '</div>' +
      (match ? '<div class="sp-note ok" style="margin-top:12px">التقييم هنا مطابق لشاشة «المخزون» — نفس الرصيد ونفس متوسط التكلفة. الفرق الوحيد إن شاشة المخزون بتعرض الإجمالي بالجنيه الكامل، والتقييم هنا بيعرض القروش كمان.</div>'
        : '<div class="sp-note bad" style="margin-top:12px">فيه فرق ' + money(v.diff) + ' بين التقييم ده وشاشة المخزون. راجع الأصناف اللي رصيدها أو تكلفتها اتغيرت في نص الرفع.</div>') +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>التقييم حسب الفئة</h2></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl qcards sp-tbl"><thead><tr>' +
      '<th>الفئة</th><th>أصناف</th><th>كمية</th><th>القيمة</th><th>النسبة</th>' +
      '</tr></thead><tbody>' + (cats || '<tr><td colspan="5" style="text-align:center" class="sp-dim">مفيش فئات.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>تقييم الأصناف</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(rows.length) + ' صنف</span></div>' +
      '<div style="padding:10px 14px" class="no-print"><div class="sp-bar" style="margin:0">' +
      '<div class="grow"><input class="sp-in" id="spValQ" data-sp-valq="1" value="' + esc(ST.valQ) + '" placeholder="ابحث باسم الصنف أو الكود"></div>' +
      '<select class="sp-in mid" id="spValCat" data-sp-valcat="1">' + catOpts + '</select>' +
      '<button class="sp-chip' + (ST.deadOnly ? ' on' : '') + '" data-sp-act="toggle" data-v="deadOnly">الراكد (' + fmt(dead) + ' يوم)</button>' +
      '<button class="sp-chip" data-sp-act="export"' + gateAttr('تصدير تقييم المخزون') + '>تصدير ملف</button>' +
      '</div></div>' +
      (rows.length ? '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl qcards sp-tbl"><thead><tr>' +
        '<th>الكود</th><th>الصنف</th><th>الكمية</th>' +
        '<th>متوسط التكلفة</th><th>القيمة</th><th>النسبة</th>' +
        '<th>آخر بيع</th><th>الحالة</th>' +
        '</tr></thead><tbody>' + body + '</tbody>' +
        '<tfoot><tr class="sp-tot"><td colspan="4">الإجمالي</td>' +
        '<td class="num sp-mono">' + moneyT(sum) + '</td>' +
        '<td class="num sp-mono">' + pctTxt(sum, v.total) + '</td>' +
        '<td colspan="2"></td></tr></tfoot></table></div>'
        : '<div style="padding:20px;text-align:center" class="sp-dim">مفيش أصناف مطابقة للفلتر ده.</div>') +
      '</div></div>';
  }

  /* ================= الرسم ================= */
  function dateField(id, value, hint) {
    try {
      if (window.QUI && window.QUI.dateField) return window.QUI.dateField(id, { value: value || '', hint: hint || 'اكتب التاريخ بالعربي' });
    } catch (e) {}
    return '<input class="input" id="' + id + '" value="' + esc(value || '') + '" autocomplete="off">';
  }
  function bodyForTab() {
    if (ST.tab === 'count') return countTab();
    if (ST.tab === 'limits') return limitsTab();
    if (ST.tab === 'value') return valueTab();
    return ledgerTab();
  }
  function paint() {
    injectCSS();
    var v = $('view');
    if (!v) return;
    var active = document.activeElement, aid = (active && active.id) ? active.id : '';
    var sel = null;
    try { if (aid && active.selectionStart != null) sel = active.selectionStart; } catch (e) {}
    v.innerHTML = head() + tabs() + bodyForTab();
    ST.mounted = true;
    var crumb = $('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>' + esc(TITLE) + '</b>';
    try {
      if (window.QUI && window.QUI.bindDate) { window.QUI.bindDate('spFrom'); window.QUI.bindDate('spTo'); window.QUI.bindDate('spCountDate'); }
    } catch (e) {}
    if (aid) {
      try {
        var el = $(aid);
        if (el && el.focus) { el.focus(); if (sel != null && el.setSelectionRange) el.setSelectionRange(sel, sel); }
      } catch (e2) {}
    }
    afterPaint();
  }
  function show(tab) {
    if (!canSee()) { toast('المخزون المتقدم محتاج صلاحية «المخزون» — كلّم المالك', true); return; }
    if (tab) ST.tab = tab;
    if (ST.tab === 'count' && !ST.countDate) ST.countDate = today();
    try { if (window.__sideClose) window.__sideClose(); } catch (e) {}
    paint();
  }

  /* ================= التسويات: نافذة ================= */
  var ADJ_KINDS = ['تسوية جرد', 'تالف', 'فقد', 'هدية', 'تصحيح إدخال', 'رصيد أول'];
  function adjModal(itemId) {
    var its = items();
    if (!its.length) { toast('مفيش أصناف في المخزون', true); return; }
    var sel = itemId || '';
    var opts = '<option value="">اختار الصنف</option>' + its.map(function (it) {
      return '<option value="' + esc(it.id) + '"' + (sel === it.id ? ' selected' : '') + '>' + esc(it.name) + ' — ' + esc(it.sku || it.id) + '</option>';
    }).join('');
    var cur = sel ? itemById(sel) : null;
    var body = '<div class="sp-row c2">' +
      '<div><div class="sp-k">الصنف</div><select class="sp-in" id="spAdjItem">' + opts + '</select></div>' +
      '<div><div class="sp-k">نوع التسوية</div><select class="sp-in" id="spAdjKind">' + ADJ_KINDS.map(function (k) {
        return '<option value="' + esc(k) + '">' + esc(k) + '</option>';
      }).join('') + '</select></div>' +
      '</div>' +
      '<div class="sp-row c3" style="margin-top:10px">' +
      '<div><div class="sp-k">الاتجاه</div><select class="sp-in" id="spAdjDir"><option value="in">زيادة (+)</option><option value="out">نقص (−)</option></select></div>' +
      '<div><div class="sp-k">الكمية</div><input class="sp-in num" id="spAdjQty" inputmode="decimal" placeholder="0"></div>' +
      '<div><div class="sp-k">التاريخ</div>' + dateField('spAdjDate', arDate(today()), 'تاريخ التسوية') + '</div>' +
      '</div>' +
      '<div style="margin-top:10px"><div class="sp-k">السبب (إجباري)</div><input class="sp-in" id="spAdjWhy" placeholder="مثال: كسر في النقل، فرق جرد، رصيد أول"></div>' +
      '<div class="sp-note" id="spAdjHint" style="margin-top:10px">' +
      (cur ? 'الرصيد الحالي لـ «' + esc(cur.name) + '»: <b>' + qtyF(cur.stock) + '</b> ' + esc(unitOf(cur)) : 'التسوية بتتسجل في دفتر الصنف بسببها ومرجعها، وبتظهر في سجل التعديلات.') +
      '</div>';
    var api = window.QUI.modal({
      title: 'تسوية مخزون', sub: 'مفيش تسوية من غير سبب مكتوب، ومفيش رصيد بيتحول لسالب.', okText: 'سجّل التسوية', cancelText: 'إلغاء',
      body: body,
      onOk: function (h, m) {
        var id = h.querySelector('#spAdjItem').value;
        var it = itemById(id);
        if (!it) { m.msg('اختار الصنف', true); return false; }
        var q = num(h.querySelector('#spAdjQty').value);
        if (!(q > 0)) { m.msg('اكتب كمية أكبر من صفر', true); return false; }
        var dir = h.querySelector('#spAdjDir').value;
        var why = String(h.querySelector('#spAdjWhy').value || '').trim();
        if (why.length < 4) { m.msg('اكتب سبب التسوية — مفيش تسوية من غير سبب', true); return false; }
        var date = today();
        try { date = (window.QUI.dateValue('spAdjDate') || today()).slice(0, 10); } catch (e) { date = today(); }
        var res = addAdjustment({ itemId: id, delta: dir === 'in' ? q : -q, kind: h.querySelector('#spAdjKind').value, reason: why, date: date });
        if (!res.ok) { m.msg(res.msg || 'ماحصلش', true); return false; }
        toast('التسوية اتسجلت — ' + it.name + ' بقى ' + qtyF(num(it.stock) + (dir === 'in' ? q : -q)));
        ST.item = id;
        ST.tab = 'ledger';
        paint();
      }
    });
    try { if (window.QUI && window.QUI.bindDate) window.QUI.bindDate('spAdjDate'); } catch (e) {}
    return api;
  }
  function postCountModal() {
    var s = countStats(countRows());
    if (!s.counted) { toast('مفيش أصناف اتعدّت — اكتب المعدود الأول', true); return; }
    if (!s.diffs) { toast('مفيش فروقات — كل المعدود مطابق للمسجل', true); return; }
    if (String(ST.countNote || '').trim().length < 4) {
      toast('اكتب سبب الجرد الأول', true);
      var n = $('spCountNote');
      if (n && n.focus) n.focus();
      return;
    }
    var api = window.QUI.modal({
      title: 'ترحيل الجرد', sub: 'الفرق هيتحول لتسويات بسبب مكتوب على كل صنف.',
      okText: 'رحّل الجرد', cancelText: 'راجع تاني',
      body: '<div class="sp-note">أصناف فيها فرق: <b>' + fmt(s.diffs) + '</b><br>زيادة: <b>' + qtyF(s.plus) + '</b> · نقص: <b>' + qtyF(s.minus) + '</b><br>' +
        'صافي قيمة الفرق: <b>' + money(s.value) + '</b><br>السبب: ' + esc(ST.countNote) + '</div>',
      onOk: function (h, m) {
        var date = today();
        try { date = (window.QUI.dateValue('spCountDate') || today()).slice(0, 10); } catch (e) { date = today(); }
        var lines = [];
        items().forEach(function (it) {
          var d = ST.draft[it.id];
          if (!d || String(d.counted).trim() === '') return;
          var diff = r2(num(d.counted) - num(it.stock));
          if (Math.abs(diff) < 0.005) return;
          lines.push({ itemId: it.id, name: it.name, system: num(it.stock), counted: num(d.counted), diff: diff, reason: String(d.reason || '').trim() });
        });
        var res = postCount({ lines: lines, note: ST.countNote, date: date });
        if (!res.ok) { m.msg(res.msg || 'ماحصلش', true); return false; }
        ST.draft = {};
        ST.countNote = '';
        toast(res.warn || 'الجرد اترحّل — الفروقات بقت تسويات مكتوبة');
        paint();
      }
    });
    return api;
  }

  /* ================= تصدير ================= */
  function exportCsv() {
    /* بوابة وهمي/تالف قبل الصلاحية وقبل أي Blob: صفر تنزيل حتى بنقر قسري */
    var eg = exportGate('تصدير تقييم المخزون');
    if (eg) { toast(eg.msg, true); return eg; }
    try { if (window.QSec && window.QSec.can && !window.QSec.can('export')) { toast('التصدير محتاج صلاحية «تصدير وطباعة»', true); return { ok: false, msg: 'التصدير محتاج صلاحية «تصدير وطباعة»' }; } } catch (e) {}
    var v = valuation();
    var lines = ['الكود,الصنف,الفئة,الوحدة,الكمية,متوسط التكلفة,القيمة,آخر بيع'];
    v.rows.forEach(function (r) {
      lines.push([r.sku, r.name, r.cat, r.unit, r.qty, r.cost, r.value, r.lastSale || ''].map(function (x) {
        var s = String(x == null ? '' : x);
        if (typeof x !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s;
        return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
      }).join(','));
    });
    lines.push(['', 'الإجمالي', '', '', '', '', v.total, ''].join(','));
    try {
      var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'تقييم-المخزون-' + today() + '.csv';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
      audit('تصدير تقييم المخزون (' + v.rows.length + ' صنف)', { module: 'stockpro' });
      toast('الملف اتنزّل');
      return { ok: true, rows: v.rows.length, total: v.total };
    } catch (e) { toast('التصدير ماحصلش', true); return { ok: false, msg: 'التصدير ماحصلش' }; }
  }

  /* ================= الأحداث ================= */
  function handle(act, el) {
    var v = el ? el.getAttribute('data-v') : '';
    if (act === 'tab') { ST.tab = v; ST.item = ''; if (v === 'count' && !ST.countDate) ST.countDate = today(); paint(); return; }
    if (act === 'open') { ST.item = v; ST.tab = 'ledger'; paint(); return; }
    if (act === 'back') { ST.item = ''; paint(); return; }
    if (act === 'toggle') { ST[v] = !ST[v]; paint(); return; }
    if (act === 'refresh') { toast('اتحدّث من بيانات المخزون'); paint(); return; }
    if (act === 'adj') { adjModal(v || ST.item || ''); return; }
    if (act === 'print') {
      /* بوابة داخل المعالج: صفر QUI.print على وهمي/تالف حتى بنقر قسري */
      var egp = exportGate('طباعة المخزون');
      if (egp) { toast(egp.msg, true); return; }
      try { if (window.QUI && window.QUI.print) window.QUI.print($('spMain')); } catch (e) { toast('الطباعة ماحصلت', true); } return;
    }
    if (act === 'go') { try { if (window.QShell && window.QShell.go) window.QShell.go(v); } catch (e) {} return; }
    if (act === 'period') {
      var to = today();
      if (v === 'month') { ST.from = monthStart(to); ST.to = to; }
      else if (v === 'd30') { ST.from = addDays(to, -29); ST.to = to; }
      else if (v === 'd90') { ST.from = addDays(to, -89); ST.to = to; }
      else if (v === 'year') { ST.from = to.slice(0, 4) + '-01-01'; ST.to = to; }
      paint(); return;
    }
    if (act === 'applyperiod') {
      var f = null, t = null;
      try { f = window.QUI.dateValue('spFrom'); t = window.QUI.dateValue('spTo'); } catch (e) {}
      if (!f || !t) { toast('التاريخ مش مفهوم — اكتبه زي: 17 ديسمبر 2026', true); return; }
      ST.from = f.slice(0, 10); ST.to = t.slice(0, 10);
      if (ST.from > ST.to) { toast('تاريخ البداية بعد النهاية — عكستهم', true); var tmp = ST.from; ST.from = ST.to; ST.to = tmp; }
      paint(); return;
    }
    if (act === 'fillall') {
      countRows().forEach(function (it) {
        var d = draftOf(it.id);
        if (String(d.counted).trim() === '') d.counted = String(num(it.stock));
      });
      paint(); return;
    }
    if (act === 'clearall') { ST.draft = {}; paint(); return; }
    if (act === 'postcount') { postCountModal(); return; }
    if (act === 'savelimits') {
      var map = {}, n = 0;
      items().forEach(function (it) {
        var d = (ST.limDraft || {})[it.id];
        if (!d) return;
        map[it.id] = { min: d.min, max: d.max };
        n++;
      });
      if (!n) { toast('مفيش حدود اتغيرت', true); return; }
      var res = setLimits(map);
      if (!res.ok) { toast(res.msg || 'ماحصلش', true); return; }
      ST.limDraft = {};
      toast('الحدود اتحفظت (' + res.saved + ' صنف)');
      paint(); return;
    }
    if (act === 'autolimits') {
      items().forEach(function (it) {
        var daily = num(it.daily);
        if (!(daily > 0)) return;
        var d = limDraftOf({ id: it.id });
        d.min = String(Math.max(1, Math.round(daily * 14)));
        d.max = String(Math.max(Math.round(daily * 45), num(d.min) + 1));
      });
      toast('الاقتراح جاهز — راجعه واضغط «احفظ الحدود»');
      paint(); return;
    }
    if (act === 'export') { exportCsv(); return; }
  }
  var qTimer = null;
  function wire() {
    if (wire.done) return;
    wire.done = true;
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var el = t.closest('[data-sp-act]');
      if (!el) return;
      if (el.tagName === 'TR' && t.closest('button')) return;
      ev.preventDefault();
      handle(el.getAttribute('data-sp-act'), el);
    });
    document.addEventListener('input', function (ev) {
      var t = ev.target;
      if (!t || !t.getAttribute) return;
      if (t.hasAttribute('data-sp-count')) {
        var id = t.getAttribute('data-sp-count'), d = draftOf(id), it = itemById(id);
        d.counted = t.value;
        var cell = $('spd-' + id);
        if (cell && it) {
          var has = String(t.value).trim() !== '';
          var diff = has ? r2(num(t.value) - num(it.stock)) : 0;
          cell.textContent = !has ? '—' : (diff > 0 ? '+' + qtyF(diff) : (diff < 0 ? qtyF(diff) : '0'));
          cell.className = 'num sp-mono ' + (!has || Math.abs(diff) < 0.005 ? '' : (diff > 0 ? 'sp-plus' : 'sp-minus'));
        }
        var tot = $('spTotals');
        if (tot) {
          var s = countStats(countRows());
          tot.innerHTML = '<td colspan="3">الإجمالي</td>' +
            '<td class="num sp-mono">' + qtyF(s.counted) + ' صنف</td>' +
            '<td class="num sp-mono">+' + qtyF(s.plus) + ' / −' + qtyF(s.minus) + '</td>' +
            '<td class="sp-dim">صافي قيمة الفرق: <b>' + money(s.value) + '</b></td>';
        }
        return;
      }
      if (t.hasAttribute('data-sp-reason')) { draftOf(t.getAttribute('data-sp-reason')).reason = t.value; return; }
      if (t.hasAttribute('data-sp-min')) { limDraftOf({ id: t.getAttribute('data-sp-min') }).min = t.value; return; }
      if (t.hasAttribute('data-sp-max')) { limDraftOf({ id: t.getAttribute('data-sp-max') }).max = t.value; return; }
      if (t.id === 'spCountNote') { ST.countNote = t.value; return; }
      if (t.hasAttribute('data-sp-countq')) { ST.countQ = t.value; clearTimeout(qTimer); qTimer = setTimeout(paint, 260); return; }
      if (t.hasAttribute('data-sp-valq')) { ST.valQ = t.value; clearTimeout(qTimer); qTimer = setTimeout(paint, 260); return; }
      if (t.hasAttribute('data-sp-q')) { ST.q = t.value; clearTimeout(qTimer); qTimer = setTimeout(paint, 260); return; }
    });
    document.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t && t.id === 'spValCat') { ST.valCat = t.value; paint(); }
    });
  }

  /* ================= التركيب في التطبيق ================= */
  function register() {
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, {
          label: TITLE, group: GROUP, icon: 'stock',
          render: function () { paint(); }
        });
      }
    } catch (e) {}
  }
  function boot() {
    injectCSS();
    wire();
    var tries = 0;
    (function tick() {
      injectCSS();
      register();
      if (tries++ < 40) setTimeout(tick, 250);
    })();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* تبديل حساب: مسودة جرد/حدود/بحث حساب ما تترحّلش على أصناف غيره */
  try { window.addEventListener('qarar:account', function () {
    ST.draft = {}; ST.limDraft = {}; ST.countNote = ''; ST.countQ = '';
    ST.q = ''; ST.valQ = ''; ST.item = '';
  }); } catch (e) {}

  /* ================= الواجهة البرمجية ================= */
  window.QStockPro = {
    ROUTE: ROUTE, TITLE: TITLE,
    render: paint, show: show, openItem: function (id) { ST.item = id; ST.tab = 'ledger'; paint(); },
    items: items, itemById: itemById, movesOf: movesOf, lastSaleOf: lastSaleOf,
    ledger: ledgerOf, all: allLedger, totals: ledgerTotals, valuation: valuation,
    limits: limitRows, minOf: minOf, maxOf: maxOf, setLimits: setLimits,
    addAdjustment: addAdjustment, applyAdjust: applyAdjust, postCount: postCount,
    counts: counts, adjustments: adjustments,
    exportCsv: exportCsv, exportGate: exportGate,
    setPeriod: function (from, to) { ST.from = from; ST.to = to; }
  };
})();
