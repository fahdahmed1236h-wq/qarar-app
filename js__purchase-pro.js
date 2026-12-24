/* QARAR 2 — مشتريات برو (Purchase Pro)
   وحدة مشتريات كاملة: أمر شراء ← استلام بمتوسط تكلفة مرجّح ← مرتجع للمورد ← مقارنة أسعار الموردين
   ← كشف مستحقات وأعمار ديون (30/60/90+) ← تنبيه الأصناف اللي تحت حد الطلب وليها مورد متأخر.
   ملف واحد. بيركب بسطر <script> في index.html، وبيضيف شاشته في القائمة لوحده — مابيلمسش أي ملف تاني.
   بيستخدم نفس طبقات التطبيق: QD/QStore.kv/QUI/QSec/QAr/QDay، ونفس كلاسات الستايل. مفيش أي مكتبة خارجية. */
(function () {
  'use strict';
  var KEY = 'purchasepro';
  var ROUTE = 'purchasepro';
  var VER = 1;
  var TABS = [
    { id: 'orders', t: 'أوامر الشراء' },
    { id: 'receive', t: 'استلام بضاعة' },
    { id: 'returns', t: 'مرتجعات المشتريات' },
    { id: 'prices', t: 'مقارنة الأسعار' },
    { id: 'payables', t: 'المستحقات والأعمار' },
    { id: 'ledger', t: 'سجل الأصناف' }
  ];
  var PO_STATES = ['مسودة', 'مرسل', 'مستلم جزئي', 'مستلم', 'ملغي'];
  var st = { tab: 'orders', po: null, supplier: null, filter: 'الكل', item: '', mounted: false };

  /* ================= أدوات ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c];
    });
  }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function fmt(n) { return Math.round(Number(n) || 0).toLocaleString('en-US'); }
  /* نفس شكل الأرقام في التطبيق كله: 1,234 ج — علامة عزل عشان الـ RTL */
  function money(n) {
    var v = Number(n) || 0;
    var body = Math.abs(v - Math.round(v)) > 0.005
      ? Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : fmt(Math.abs(v));
    return '\u2066' + (v < -0.005 ? '-' : '') + body + '\u2069 ج';
  }
  function qty(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function today() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function arD(iso) {
    if (!iso) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(iso); } catch (e) {}
    return String(iso);
  }
  function addDays(iso, n) {
    var d = new Date((String(iso || today()).slice(0, 10)) + 'T00:00:00');
    d.setDate(d.getDate() + (Number(n) || 0));
    try { return window.QDay.iso(d); } catch (e) { return d.toISOString().slice(0, 10); }
  }
  function dayDiff(a, b) {
    var x = new Date((String(a || today()).slice(0, 10)) + 'T00:00:00').getTime();
    var y = new Date((String(b || today()).slice(0, 10)) + 'T00:00:00').getTime();
    if (!isFinite(x) || !isFinite(y)) return 0;
    return Math.round((y - x) / 86400000);
  }
  function nowIso() { return new Date().toISOString(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function meName() { try { return (window.QSec && window.QSec.me) ? (window.QSec.me().name || '') : ''; } catch (e) { return ''; } }
  function audit(t, m) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, m || { module: 'purchasepro' }); } catch (e) {} }
  function guard(perm, what) {
    try { if (window.QSec && window.QSec.guard) return window.QSec.guard(perm, what); } catch (e) {}
    return { ok: true };
  }
  function toast(msg) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(msg); } catch (e) {} }
  function canSee() {
    try { if (window.QSec && window.QSec.can) return !!window.QSec.can('purchase'); } catch (e) {}
    return true;
  }
  function refreshShell() { try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {} }

  /* ================= التخزين (QStore.kv) ================= */
  function blank() {
    return { v: VER, seq: { po: 1000, rc: 1000, rt: 1000 }, pos: [], receipts: [], returns: [], moves: [],
      pays: [], mins: {}, credit: {}, created: nowIso() };
  }
  function load() {
    var p = null;
    try { p = window.QStore && window.QStore.kv ? window.QStore.kv(KEY) : null; } catch (e) { p = null; }
    if (!p || typeof p !== 'object') p = blank();
    p.seq = p.seq || { po: 1000, rc: 1000, rt: 1000 };
    ['pos', 'receipts', 'returns', 'moves', 'pays'].forEach(function (k) { if (!Array.isArray(p[k])) p[k] = []; });
    if (!p.mins || typeof p.mins !== 'object') p.mins = {};
    if (!p.credit || typeof p.credit !== 'object') p.credit = {};
    p.pos.forEach(function (po) {
      po.lines = Array.isArray(po.lines) ? po.lines : [];
      po.discountPct = num(po.discountPct); po.taxPct = num(po.taxPct);
    });
    p.receipts.forEach(function (r) { r.lines = Array.isArray(r.lines) ? r.lines : []; });
    p.returns.forEach(function (r) { r.lines = Array.isArray(r.lines) ? r.lines : []; });
    return p;
  }
  function save(p) {
    try {
      if (!window.QStore || !window.QStore.setKv) return false;
      return window.QStore.setKv(KEY, p) !== false;
    } catch (e) { return false; }
  }
  function nextNo(p, kind, prefix) {
    p.seq[kind] = num(p.seq[kind]) + 1;
    return prefix + '-' + p.seq[kind];
  }

  /* ================= جسر بيانات التطبيق (QD) ================= */
  function doc() {
    var D = { items: [], suppliers: [] };
    try {
      var d = window.QD && window.QD.load ? window.QD.load() : null;
      if (d && typeof d === 'object') { D = d; }
    } catch (e) {}
    D.items = Array.isArray(D.items) ? D.items : [];
    D.suppliers = Array.isArray(D.suppliers) ? D.suppliers : [];
    /* نفس موردين دفتر الموردين (مصدر واحد) — الوحدة دي كانت شايفة قايمة فاضية
       لأن الدفتر بيسجل موردينه في مخزنه هو */
    try {
      var pl = window.QPurchasing && window.QPurchasing.load ? window.QPurchasing.load() : null;
      if (pl && Array.isArray(pl.suppliers) && pl.suppliers.length) {
        var have = {};
        D.suppliers.forEach(function (x) { have[String(x.name || '').trim()] = 1; });
        var haveId = {};
        D.suppliers.forEach(function (x) { if (x && x.id) haveId[String(x.id)] = 1; });
        pl.suppliers.forEach(function (x) {
          var nm = String((x && x.name) || '').trim();
          if (!nm || have[nm] || (x.id && haveId[String(x.id)])) return;
          D.suppliers.push({ id: x.id, name: nm, lead: num(x.lead), creditDays: num(x.creditDays), balance: 0, opening: num(x.opening) });
          have[nm] = 1;
        });
      }
    } catch (e) {}
    return D;
  }
  function itemOf(id) {
    var a = doc().items;
    for (var i = 0; i < a.length; i++) if (a[i] && a[i].id === id) return a[i];
    return null;
  }
  function supOf(id) {
    var a = doc().suppliers;
    for (var i = 0; i < a.length; i++) if (a[i] && a[i].id === id) return a[i];
    return null;
  }
  function supName(id) { var s = supOf(id); return s ? s.name : '—'; }
  function itemName(id) { var it = itemOf(id); return it ? it.name : '—'; }
  function creditDays(sid) {
    var p = load();
    var d = p.credit[sid];
    return d == null ? 30 : num(d);
  }

  /* ================= الحسابات ================= */
  function lineNet(l) { return num(l.qty) * num(l.cost) * (1 - num(l.disc) / 100); }
  function poTotals(po) {
    var sub = (po.lines || []).reduce(function (a, l) { return a + lineNet(l); }, 0);
    var disc = sub * num(po.discountPct) / 100;
    var base = sub - disc;
    var tax = base * num(po.taxPct) / 100;
    var q = (po.lines || []).reduce(function (a, l) { return a + num(l.qty); }, 0);
    return { sub: r2(sub), disc: r2(disc), base: r2(base), tax: r2(tax), total: r2(base + tax), qty: r2(q) };
  }
  function receivedQty(poId, itemId, src) {
    var p = src || load();
    return p.receipts.filter(function (r) { return r.poId === poId; }).reduce(function (a, r) {
      return a + r.lines.filter(function (l) { return l.itemId === itemId; })
        .reduce(function (b, l) { return b + num(l.qty); }, 0);
    }, 0);
  }
  function poLines(po, src) {
    return (po.lines || []).map(function (l) {
      var rec = receivedQty(po.id, l.itemId, src);
      return { itemId: l.itemId, name: l.name, qty: num(l.qty), cost: num(l.cost), disc: num(l.disc),
        received: r2(rec), remaining: r2(Math.max(0, num(l.qty) - rec)) };
    });
  }
  function poProgress(po, src) {
    var ls = poLines(po, src);
    var ord = ls.reduce(function (a, l) { return a + l.qty; }, 0);
    var rec = ls.reduce(function (a, l) { return a + l.received; }, 0);
    var rem = ls.reduce(function (a, l) { return a + l.remaining; }, 0);
    return { lines: ls, ordered: r2(ord), received: r2(rec), remaining: r2(rem),
      pct: ord > 0 ? Math.min(100, Math.round(rec / ord * 100)) : 0 };
  }
  function syncStatus(po, src) {
    if (po.cancelled) { po.status = 'ملغي'; return po.status; }
    var pr = poProgress(po, src);
    if (!pr.ordered) { po.status = po.sentAt ? 'مرسل' : 'مسودة'; return po.status; }
    if (pr.remaining <= 0.0001 && pr.received > 0) po.status = 'مستلم';
    else if (pr.received > 0) po.status = 'مستلم جزئي';
    else po.status = po.sentAt ? 'مرسل' : 'مسودة';
    return po.status;
  }
  /* قيمة الاستلام المستحقة للمورد (بعد خصم وضريبة الأمر، من غير المصاريف الإضافية اللي بتتحمّل على المخزون) */
  function receiptPayable(r) {
    var base = (r.lines || []).reduce(function (a, l) { return a + num(l.qty) * num(l.cost); }, 0);
    return r2(base * (1 - num(r.discPct) / 100) * (1 + num(r.taxPct) / 100));
  }
  function unitPayable(r, l) { return r2(num(l.cost) * (1 - num(r.discPct) / 100) * (1 + num(r.taxPct) / 100)); }
  function returnsOfReceipt(rcId) { return load().returns.filter(function (x) { return x.receiptId === rcId; }); }
  function returnedQty(rcId, itemId) {
    return returnsOfReceipt(rcId).reduce(function (a, x) {
      return a + x.lines.filter(function (l) { return l.itemId === itemId; })
        .reduce(function (b, l) { return b + num(l.qty); }, 0);
    }, 0);
  }
  function returnsCredit(rc) {
    return returnsOfReceipt(rc.id).reduce(function (a, x) {
      return a + x.lines.reduce(function (b, l) { return b + num(l.qty) * unitPayable(rc, l); }, 0);
    }, 0);
  }
  /* مصدر رصيد واحد للمورد عبر دفتر CRM وPurchases Pro:
     الافتتاحي وتسويات/استلام أوامر الدفتر من CRM مرة واحدة، واستلامات
     Pro مرة واحدة، والدفعات من باب supplierPay في CRM مرة واحدة.
     دفعات Pro التاريخية بلا crmId فقط تُضاف لأنها لم تدخل الدفتر؛
     أما الدفعة الجديدة فلها crmId فلا تُحسب مرتين. هكذا افتتاحي أو
     مقدمة اتسجلوا في الدفتر يظهروا هنا، واستلام Pro لا يختفي لمجرد
     أن ملف CRM موجود. لو نفس الشراء اتسجل يدويًا في نظامين كدينين
     منفصلين فده إدخال مكرر يحتاج مراجعة، ولا نجمع رقمًا ثالثًا فوقه. */
  function crmSupplier(sid, s) {
    try {
      if (!window.QCRM) return null;
      var hit = window.QCRM.supplier ? window.QCRM.supplier(sid) : null;
      if (!hit && s && window.QCRM.suppliers) {
        var name = String(s.name || '').trim();
        hit = window.QCRM.suppliers({}).filter(function (x) {
          return String(x.name || '').trim() === name;
        })[0] || null;
      }
      return hit || null;
    } catch (e) { return null; }
  }
  function dues(sid) {
    var p = load(), s = supOf(sid), rows = [], credit = 0;
    var crm = crmSupplier(sid, s);
    var opening = crm ? num(crm.opening) : (s ? num(s.balance) : 0);
    if (opening > 0.005) rows.push({ kind: 'opening', ref: 'رصيد افتتاحي', date: null, due: today(), amount: r2(opening) });
    else if (opening < -0.005) credit += -opening;
    if (crm && num(crm.receivedTotal) > 0.005) rows.push({ kind: 'ledger-received',
      ref: 'استلام أوامر دفتر المورد', date: null, due: today(), amount: r2(crm.receivedTotal) });
    if (crm && num(crm.charges) > 0.005) rows.push({ kind: 'ledger-charge',
      ref: 'مستحقات دفتر المورد', date: null, due: today(), amount: r2(crm.charges) });
    p.receipts.filter(function (r) { return r.supplierId === sid; }).forEach(function (r) {
      var amt = r2(receiptPayable(r) - returnsCredit(r));
      if (amt > 0.005) rows.push({ kind: 'receipt', id: r.id, no: r.no, ref: 'استلام ' + r.no, date: r.date,
        due: addDays(r.date, creditDays(sid)), amount: amt });
      else if (amt < -0.005) credit += -amt;
    });
    rows.sort(function (a, b) { return String(a.due).localeCompare(String(b.due)); });
    var proPays = p.pays.filter(function (x) { return x.supplierId === sid; });
    var paid = credit + (crm
      ? num(crm.payments) + proPays.filter(function (x) { return !x.crmId; })
          .reduce(function (a, x) { return a + num(x.amount); }, 0)
      : proPays.reduce(function (a, x) { return a + num(x.amount); }, 0));
    rows.forEach(function (row) {
      var take = Math.min(paid, row.amount);
      row.paid = r2(take); row.open = r2(row.amount - take); paid = r2(paid - take);
    });
    var open = r2(rows.reduce(function (a, r) { return a + r.open; }, 0));
    var advance = r2(Math.max(0, paid));
    return { rows: rows, advance: advance, opening: r2(opening),
      net: r2(open - advance), crmBalance: crm ? r2(crm.balance) : null };
  }
  function netOf(sid) { return dues(sid).net; }
  function advanceOf(sid) { return dues(sid).advance; }
  function totalAdvance() {
    return r2(doc().suppliers.reduce(function (a, s) { return a + advanceOf(s.id); }, 0));
  }
  function payableOf(sid) { return r2(dues(sid).rows.reduce(function (a, r) { return a + r.open; }, 0)); }
  function overdueOf(sid) {
    var t = today();
    return r2(dues(sid).rows.reduce(function (a, r) { return a + (r.open > 0 && r.due < t ? r.open : 0); }, 0));
  }
  function oldestLate(sid) {
    var t = today(), best = 0;
    dues(sid).rows.forEach(function (r) {
      if (r.open > 0 && r.due < t) best = Math.max(best, dayDiff(r.due, t));
    });
    return best;
  }
  function totalPayable() { return r2(doc().suppliers.reduce(function (a, s) { return a + payableOf(s.id); }, 0)); }
  function totalOverdue() { return r2(doc().suppliers.reduce(function (a, s) { return a + overdueOf(s.id); }, 0)); }
  /* الأعمار: لم يستحق / 1–30 / 31–60 / 61–90 / أكثر من 90 */
  function agingOf(sid) {
    var b = { notdue: 0, d30: 0, d60: 0, d90: 0, d90p: 0 }, t = today();
    dues(sid).rows.forEach(function (r) {
      if (r.open <= 0) return;
      var late = dayDiff(r.due, t);
      if (late <= 0) b.notdue += r.open;
      else if (late <= 30) b.d30 += r.open;
      else if (late <= 60) b.d60 += r.open;
      else if (late <= 90) b.d90 += r.open;
      else b.d90p += r.open;
    });
    b.total = r2(b.notdue + b.d30 + b.d60 + b.d90 + b.d90p);
    b.notdue = r2(b.notdue); b.d30 = r2(b.d30); b.d60 = r2(b.d60); b.d90 = r2(b.d90); b.d90p = r2(b.d90p);
    return b;
  }
  function agingAll() {
    var tot = { notdue: 0, d30: 0, d60: 0, d90: 0, d90p: 0, total: 0 };
    doc().suppliers.forEach(function (s) {
      var a = agingOf(s.id);
      Object.keys(tot).forEach(function (k) { tot[k] = r2(tot[k] + (a[k] || 0)); });
    });
    return tot;
  }
  /* آخر مورد اتعاملنا معاه على الصنف: آخر استلام ← آخر أمر ← مورد الصنف في ملفه */
  function lastSupplierOf(itemId) {
    var p = load(), best = null;
    p.receipts.forEach(function (r) {
      if (!r.lines.some(function (l) { return l.itemId === itemId; })) return;
      if (!best || String(r.date) >= String(best.date)) best = { date: r.date, sid: r.supplierId };
    });
    if (best) return best.sid;
    p.pos.forEach(function (po) {
      if (!po.lines.some(function (l) { return l.itemId === itemId; })) return;
      if (!best || String(po.date) >= String(best.date)) best = { date: po.date, sid: po.supplierId };
    });
    if (best) return best.sid;
    var it = itemOf(itemId);
    if (it && it.supplier) {
      var s = doc().suppliers.filter(function (x) { return x.name === it.supplier; })[0];
      if (s) return s.id;
    }
    return null;
  }
  /* الموردين المتأخرين: أمر فات موعد توريده ولسه مفتوح، أو مستحق عليه عدّى استحقاقه */
  function lateSuppliers() {
    var p = load(), out = {}, t = today();
    p.pos.filter(function (po) { return !po.cancelled && po.status !== 'مستلم' && po.expected && po.expected < t; })
      .forEach(function (po) {
        var days = dayDiff(po.expected, t);
        var o = out[po.supplierId] || (out[po.supplierId] = { days: 0, reasons: [] });
        o.days = Math.max(o.days, days);
        o.reasons.push('أمر ' + po.no + ' متأخر ' + days + ' يوم');
      });
    doc().suppliers.forEach(function (s) {
      var od = overdueOf(s.id);
      if (od > 0.005) {
        var days = oldestLate(s.id);
        var o = out[s.id] || (out[s.id] = { days: 0, reasons: [] });
        o.days = Math.max(o.days, days);
        o.reasons.push('مستحق متأخر ' + money(od) + ' بقاله ' + days + ' يوم');
      }
    });
    return out;
  }
  function minOf(itemId) { var p = load(); return num(p.mins[itemId]); }
  function lowItems() {
    return doc().items.filter(function (it) { var m = minOf(it.id); return m > 0 && num(it.stock) < m; });
  }
  /* التنبيه المطلوب: صنف تحت حد الطلب وله مورد متأخر */
  function alerts() {
    var late = lateSuppliers(), out = [];
    lowItems().forEach(function (it) {
      var sid = lastSupplierOf(it.id);
      if (!sid || !late[sid]) return;
      var m = minOf(it.id), stock = num(it.stock);
      var suggest = Math.ceil(Math.max(m - stock, num(it.daily) * num(it.lead) || 0, 1));
      out.push({ item: it, min: m, stock: stock, short: r2(m - stock), supplierId: sid,
        days: late[sid].days, reasons: late[sid].reasons, suggest: suggest });
    });
    out.sort(function (a, b) { return b.days - a.days; });
    return out;
  }
  /* لوحة الأسعار: لكل صنف، آخر سعر من كل مورد + أرخص مورد */
  function priceBoard() {
    var p = load(), map = {};
    function slot(itId, name, sid) {
      var m = map[itId] || (map[itId] = { itemId: itId, name: name, bySup: {} });
      if (!m.name || m.name === '—') m.name = name;
      return m.bySup[sid] || (m.bySup[sid] = { sid: sid, last: 0, lastDate: '', min: 0, count: 0, from: '' });
    }
    p.receipts.forEach(function (r) {
      r.lines.forEach(function (l) {
        var s = slot(l.itemId, l.name, r.supplierId);
        var price = num(l.cost);
        if (!s.count || String(r.date) >= String(s.lastDate)) { s.last = price; s.lastDate = r.date; s.from = 'استلام'; }
        if (!s.min || price < s.min) s.min = price;
        s.count++;
      });
    });
    p.pos.filter(function (po) { return !po.cancelled && po.status !== 'مسودة'; }).forEach(function (po) {
      po.lines.forEach(function (l) {
        var s = slot(l.itemId, l.name, po.supplierId);
        if (!s.count) { if (!s.lastDate || String(po.date) >= String(s.lastDate)) { s.last = num(l.cost); s.lastDate = po.date; s.from = 'أمر'; } }
        if (!s.min || num(l.cost) < s.min) s.min = num(l.cost);
        if (s.from !== 'استلام') s.from = s.from || 'أمر';
      });
    });
    return Object.keys(map).map(function (k) {
      var m = map[k], rows = Object.keys(m.bySup).map(function (s) { return m.bySup[s]; });
      var withRec = rows.filter(function (r) { return r.from === 'استلام' && r.last > 0; });
      var pool = withRec.length ? withRec : rows.filter(function (r) { return r.last > 0; });
      var cheapest = pool.slice().sort(function (a, b) { return a.last - b.last; })[0] || null;
      var highest = pool.slice().sort(function (a, b) { return b.last - a.last; })[0] || null;
      m.rows = rows.sort(function (a, b) { return a.last - b.last; });
      m.cheapest = cheapest; m.highest = highest;
      m.saving = (cheapest && highest) ? r2(highest.last - cheapest.last) : 0;
      m.supCount = rows.length;
      return m;
    }).sort(function (a, b) { return (b.supCount - a.supCount) || String(a.name).localeCompare(String(b.name)); });
  }
  function itemMoves(itemId) {
    return load().moves.filter(function (m) { return m.itemId === itemId; })
      .sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); });
  }
  function openPOs() { return load().pos.filter(function (po) { return !po.cancelled && po.status !== 'مستلم'; }); }
  function openPOValue() {
    return r2(openPOs().reduce(function (a, po) {
      var pr = poProgress(po), t = poTotals(po);
      return a + (pr.ordered ? t.total * (pr.remaining / pr.ordered) : 0);
    }, 0));
  }

  /* ================= حركة المخزون (متوسط تكلفة مرجّح) ================= */
  /* تخطيط الحركة على نسخة QD في الذاكرة بس، من غير أي حفظ: اللي بينده يقرر ترتيب
     الحفظ (الاستلام بيحفظ مستنده الأول). QD.load بيرجع نسخة JSON كل مرة، فالتعديل
     هنا ما بيلمسش المخزون المحفوظ لحد QD.save صريح. */
  function planStock(lines, dir) {
    var D = doc();
    if (!D.items.length) return { ok: false, msg: 'مفيش أصناف في المخزون' };
    var plan = [], i, it;
    for (i = 0; i < lines.length; i++) {
      var l = lines[i];
      it = null;
      for (var j = 0; j < D.items.length; j++) if (D.items[j] && D.items[j].id === l.itemId) { it = D.items[j]; break; }
      if (!it) return { ok: false, msg: 'الصنف «' + (l.name || '') + '» مش موجود في المخزون' };
      var q = num(l.qty);
      if (!(q > 0)) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
      if (dir === 'out' && num(it.stock) + 0.0001 < q)
        return { ok: false, msg: 'مخزون «' + it.name + '» ' + qty(it.stock) + ' — أقل من الكمية المطلوبة ' + qty(q) };
      plan.push({ row: it, qty: q, unit: num(l.cost) });
    }
    var out = [];
    plan.forEach(function (x) {
      var oq = num(x.row.stock), oc = num(x.row.cost), nq, nc;
      if (dir === 'in') { nq = oq + x.qty; nc = nq > 0 ? r2((oq * oc + x.qty * x.unit) / nq) : r2(x.unit); }
      else { nq = Math.max(0, oq - x.qty); nc = nq > 0 ? r2(Math.max(0, (oq * oc - x.qty * x.unit) / nq)) : oc; }
      x.row.stock = r2(nq);
      x.row.cost = nc;
      if (num(x.row.daily) > 0) x.row.days = Math.round((nq / num(x.row.daily)) * 10) / 10;
      out.push({ itemId: x.row.id, name: x.row.name, qty: x.qty, unit: x.unit, before: oq, after: r2(nq), cost: nc });
    });
    return { ok: true, D: D, out: out };
  }
  function movesOf(out, dir, ref, refType, date) {
    var at = nowIso();
    return out.map(function (x) {
      return { id: uid('MV'), at: at, date: date || today(), itemId: x.itemId, name: x.name,
        kind: dir === 'in' ? 'in' : 'out', qty: x.qty, unit: x.unit, value: r2(x.qty * x.unit),
        balance: x.after, ref: ref || '', refType: refType || '', by: meName() };
    });
  }
  /* مفيش applyStock عام: الاستلام والمرتجع بيخططوا بـ planStock وبيحفظوا مستندهم
     وحركاتهم في kv قبل QD.save للمخزون، مع تعويض عند فشل QD — أي مسار مخزون جديد
     لازم يمشي على نفس الترتيب لا يحفظ المخزون الأول. */

  /* ================= الحركات ================= */
  function createPO(input) {
    input = input || {};
    var g = guard('purchase', 'إنشاء أمر شراء'); if (!g.ok) return g;
    var sid = String(input.supplierId || '');
    if (!sid) return { ok: false, msg: 'اختار المورد' };
    if (!supOf(sid)) return { ok: false, msg: 'المورد مش موجود' };
    var lines = (input.lines || []).filter(function (l) { return l && l.itemId && num(l.qty) > 0; });
    if (!lines.length) return { ok: false, msg: 'ضيف صنف واحد على الأقل بكمية أكبر من صفر' };
    if (input.expected && input.date && String(input.expected) < String(input.date))
      return { ok: false, msg: 'موعد التوريد قبل تاريخ الأمر — راجع التاريخين' };
    var seen = {};
    for (var i = 0; i < lines.length; i++) {
      if (seen[lines[i].itemId]) return { ok: false, msg: 'الصنف «' + itemName(lines[i].itemId) + '» متكرر في الأمر — جمّع الكمية في سطر واحد' };
      seen[lines[i].itemId] = 1;
      if (!itemOf(lines[i].itemId)) return { ok: false, msg: 'صنف مش موجود في المخزون' };
    }
    var p = load();
    var po = {
      id: uid('PO'), no: nextNo(p, 'po', 'PO'), supplierId: sid,
      date: input.date || today(), expected: input.expected || addDays(input.date || today(), num((supOf(sid) || {}).lead) || 7),
      lines: lines.map(function (l) { return { itemId: l.itemId, name: itemName(l.itemId), qty: r2(l.qty), cost: r2(l.cost), disc: num(l.disc) }; }),
      discountPct: num(input.discountPct), taxPct: num(input.taxPct), note: String(input.note || ''),
      status: 'مسودة', createdAt: nowIso(), sentAt: null, cancelled: null, by: meName()
    };
    p.pos.push(po); syncStatus(po);
    if (!save(p)) return { ok: false, msg: 'الحفظ فشل — الأمر ماتسجلش' };
    audit('أمر شراء ' + po.no + ' — ' + supName(sid) + ' ' + money(poTotals(po).total), { module: 'purchasepro' });
    return { ok: true, po: po };
  }
  function updatePO(id, input) {
    input = input || {};
    var g = guard('purchase', 'تعديل أمر شراء'); if (!g.ok) return g;
    var p = load(), po = p.pos.filter(function (x) { return x.id === id; })[0];
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي — مينفعش يتعدل' };
    if (num(poProgress(po).received) > 0) return { ok: false, msg: 'الأمر عليه استلام — التعديل ممنوع بعد الاستلام' };
    if (!supOf(input.supplierId)) return { ok: false, msg: 'اختار المورد' };
    if (input.expected && input.date && String(input.expected) < String(input.date))
      return { ok: false, msg: 'موعد التوريد قبل تاريخ الأمر — راجع التاريخين' };
    var lines = (input.lines || []).filter(function (l) { return l && l.itemId && num(l.qty) > 0; });
    if (!lines.length) return { ok: false, msg: 'ضيف صنف واحد على الأقل' };
    po.supplierId = input.supplierId;
    po.date = input.date || po.date;
    po.expected = input.expected || po.expected;
    po.lines = lines.map(function (l) { return { itemId: l.itemId, name: itemName(l.itemId), qty: r2(l.qty), cost: r2(l.cost), disc: num(l.disc) }; });
    po.discountPct = num(input.discountPct); po.taxPct = num(input.taxPct);
    po.note = String(input.note || '');
    po.editedAt = nowIso();
    syncStatus(po);
    if (!save(p)) return { ok: false, msg: 'الحفظ فشل — التعديل ماتسجلش' };
    audit('تعديل أمر شراء ' + po.no, { module: 'purchasepro' });
    return { ok: true, po: po };
  }
  function sendPO(id) {
    var p = load(), po = p.pos.filter(function (x) { return x.id === id; })[0];
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي' };
    if (po.status !== 'مسودة') return { ok: false, msg: 'الأمر مش مسودة' };
    po.sentAt = nowIso(); syncStatus(po, p);
    if (!save(p)) return { ok: false, msg: 'الحفظ فشل' };
    audit('إرسال أمر شراء ' + po.no + ' للمورد', { module: 'purchasepro' });
    return { ok: true, po: po };
  }
  function cancelPO(id, reason) {
    var g = guard('cancel', 'إلغاء أمر شراء'); if (!g.ok) return g;
    var p = load(), po = p.pos.filter(function (x) { return x.id === id; })[0];
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي بالفعل' };
    if (num(poProgress(po).received) > 0)
      return { ok: false, msg: 'الأمر عليه استلام — اعمل مرتجع للمورد الأول، بعدها الإلغاء' };
    po.cancelled = { at: nowIso(), reason: String(reason || '').trim() || 'بدون سبب مكتوب', by: meName() };
    po.status = 'ملغي';
    if (!save(p)) return { ok: false, msg: 'الحفظ فشل' };
    audit('إلغاء أمر شراء ' + po.no, { module: 'purchasepro' });
    return { ok: true, po: po };
  }
  /* استلام بضاعة: يدخل المخزون بمتوسط التكلفة المرجّح ويسجل الحركة في سجل الصنف.
     موجة 3 — ثلاث ضمانات:
     1) سطور نفس الصنف تتجمع قبل فحص المتبقي، فالمجموع ≤ المتبقي دائمًا والزائد
        مرفوض بالأرقام قبل أي حفظ (صفر أثر جزئي).
     2) idempotency بـ input.opKey (المودال بيولّد مفتاحًا لكل فتح ويثبّته عبر
        إعادة النقر/المحاولة): إعادة نفس المفتاح ترجع نفس المستند duplicate من غير
        مخزون/حركة ثانية — حتى لو الطلب اكتمل بالاستلام ده. مفتاح على أمر تاني مرفوض.
        من غير opKey بيتولّد مفتاح داخلي، فالحماية للمنده اللي بيمرر مفتاحه.
     3) ترتيب الحفظ: مستند الاستلام + الحركات + حالة الطلب يتحفظوا في kv الأول،
        وبعد نجاحهم بس يتحفظ المخزون (QD). فشل kv = المخزون ما اتلمسش وإعادة نفس
        المفتاح محاولة جديدة نظيفة. فشل QD بعدها = تعويض بإلغاء المستند والحركات
        وإرجاع الحالة، وإعادة نفس المفتاح تنجح مرة واحدة.
        حدّ متبقٍ موثق: انقطاع الجهاز بين حفظ المستند وحفظ المخزون يسيب مستندًا
        stockState:'pending' بلا زيادة مخزون؛ إعادة نفس المفتاح ترجع المستند ولا
        تزوّد، والحل الواعي pendingStockDocs/resumePendingStockDoc تحت (زر وتأكيد،
        لا استكمال تلقائي). علامة المخزون الموسومة برقم المستند على مستند QD
        نفسه بتميز «المخزون اتحرك وعلامة applied وقعت» من «المخزون ما اتحركش». */
  function receivePO(poId, input) {
    input = input || {};
    var g = guard('purchase', 'تسجيل استلام'); if (!g.ok) return g;
    var opKey = String(input.opKey || input.idemKey || '').trim() || uid('OP');
    var p = load();
    var prev = p.receipts.filter(function (r) { return r.opKey && r.opKey === opKey; })[0];
    if (prev) {
      if (prev.poId !== poId)
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في استلام على أمر تاني — ابدأ محاولة استلام جديدة' };
      return { ok: true, duplicate: true, receipt: prev, pending: prev.stockState === 'pending',
        po: p.pos.filter(function (x) { return x.id === poId; })[0] || null,
        msg: 'الاستلام ده مسجل قبل كده — ' + prev.no +
          (prev.stockState === 'pending' ? ' (لسه pending: استكمله من تنبيه المستندات المعلّقة)' : '') };
    }
    var po = p.pos.filter(function (x) { return x.id === poId; })[0];
    if (!po) return { ok: false, msg: 'الأمر مش موجود' };
    if (po.cancelled) return { ok: false, msg: 'الأمر ملغي — مفيش استلام عليه' };
    var pr = poProgress(po, p);
    if (pr.remaining <= 0.0001) return { ok: false, msg: 'الأمر مستلم بالكامل' };
    var want = (input.lines || []).filter(function (l) { return l && num(l.qty) > 0; });
    if (!want.length) return { ok: false, msg: 'اكتب كمية استلام في سطر واحد على الأقل' };
    /* تجميع سطور نفس الصنف قبل أي فحص — الفحص على المجموع مش على كل سطر لوحده */
    var agg = [];
    want.forEach(function (w) {
      var ex = null;
      agg.forEach(function (a) { if (a.itemId === w.itemId) ex = a; });
      if (ex) ex.qty = r2(ex.qty + num(w.qty));
      else agg.push({ itemId: w.itemId, qty: r2(num(w.qty)) });
    });
    var extra = Math.max(0, num(input.extras));
    var valueSum = 0;
    for (var i = 0; i < agg.length; i++) {
      var ln = pr.lines.filter(function (l) { return l.itemId === agg[i].itemId; })[0];
      if (!ln) return { ok: false, msg: 'الصنف مش في الأمر' };
      if (agg[i].qty > ln.remaining + 0.0001)
        return { ok: false, msg: 'مجموع كمية الاستلام في «' + ln.name + '» ' + qty(agg[i].qty) +
          ' أكبر من المتبقي ' + qty(ln.remaining) + ' — الاستلام ماتسجلش ومفيش حاجة اتغيرت' };
      agg[i].line = ln;
      valueSum += agg[i].qty * ln.cost;
    }
    var rlines = agg.map(function (a) {
      var share = valueSum > 0 ? (extra * (a.qty * a.line.cost) / valueSum) : 0;
      var landed = a.qty > 0 ? r2(a.line.cost + share / a.qty) : a.line.cost;
      return { itemId: a.line.itemId, name: a.line.name, qty: a.qty, cost: r2(a.line.cost), landed: landed, extra: r2(share) };
    });
    /* تخطيط المخزون في الذاكرة الأول: صنف مفقود/كمية غلط يفشل قبل أي حفظ */
    var pl = planStock(rlines.map(function (l) { return { itemId: l.itemId, name: l.name, qty: l.qty, cost: l.landed }; }), 'in');
    if (!pl.ok) return pl;
    var rc = {
      id: uid('RC'), no: nextNo(p, 'rc', 'RC'), poId: poId, supplierId: po.supplierId,
      date: input.date || today(), lines: rlines, extras: r2(extra),
      discPct: num(po.discountPct), taxPct: num(po.taxPct),
      note: String(input.note || ''), at: nowIso(), by: meName(),
      opKey: opKey, stockState: 'pending'
    };
    rc.amount = receiptPayable(rc);
    var moves = movesOf(pl.out, 'in', rc.no, 'استلام', rc.date);
    p.receipts.push(rc);
    moves.forEach(function (mv) { p.moves.push(mv); });
    syncStatus(po, p);
    if (!save(p))
      return { ok: false, msg: 'حفظ مستند الاستلام فشل — المخزون ما اتغيرش، حاول تاني' };
    tagStockDoc(pl.D, rc.no); /* العلامة تتحفظ مع المخزون في نفس QD.save */
    var qok = true;
    try { qok = window.QD.save(pl.D) !== false; } catch (e) { qok = false; }
    if (!qok) {
      /* تعويض: إلغاء المستند وحركاته وإرجاع حالة الطلب — صافي الأثر صفر */
      var p2 = load();
      p2.receipts = p2.receipts.filter(function (r) { return r.id !== rc.id; });
      var mids = {};
      moves.forEach(function (mv) { mids[mv.id] = 1; });
      p2.moves = p2.moves.filter(function (mv) { return !mids[mv.id]; });
      var po2 = p2.pos.filter(function (x) { return x.id === poId; })[0];
      if (po2) syncStatus(po2, p2);
      if (save(p2))
        return { ok: false, msg: 'حفظ المخزون فشل — الاستلام اتلغى ومفيش حاجة اتسجلت، حاول تاني' };
      return { ok: false, msg: 'حفظ المخزون فشل ومستند الاستلام ' + rc.no +
        ' لسه محفوظ — راجعه من الاستلامات قبل أي محاولة جديدة' };
    }
    rc.stockState = 'applied';
    save(p); /* لو فشل الحفظ ده، المستند يفضل pending وإعادة نفس المفتاح ترجعه بلا زيادة ثانية */
    refreshShell();
    audit('استلام ' + rc.no + ' على أمر ' + po.no + ' — ' + money(rc.amount), { module: 'purchasepro' });
    return { ok: true, receipt: rc, po: po };
  }
  /* مرتجع مشتريات: يخرج من المخزون ويعدّل المستحق (بيتخصم من مستحق نفس الاستلام).
     موجة 3 — نفس ضمانات الاستلام بالظبط:
     1) سطور نفس الصنف تتجمع قبل فحص المتاح (مستلم − مرتجع سابق)، فالمجموع ≤ المتاح
        دائمًا والزائد مرفوض بالأرقام قبل أي حفظ (صفر أثر جزئي حتى متعدد الأصناف).
     2) idempotency بـ input.opKey (المودال بيولّد مفتاحًا لكل فتح ويثبّته عبر إعادة
        النقر/المحاولة): إعادة نفس المفتاح ترجع نفس المستند duplicate من غير نقص
        مخزون/حركة/خصم مستحق ثانٍ — حتى لو الكمية المعادة مختلفة. مفتاح على استلام
        تاني أو مستخدم في مستند استلام مرفوض. من غير opKey بيتولّد مفتاح داخلي.
     3) ترتيب الحفظ: مستند المرتجع + حركاته يتحفظوا في kv الأول (والمستحق بينقص
        بالمستند ده مرة واحدة)، وبعد نجاحهم بس يتحفظ المخزون (QD). فشل kv = المخزون
        ما اتلمسش وإعادة نفس المفتاح محاولة نظيفة. فشل QD بعدها = تعويض بإلغاء
        المستند وحركاته (المستحق يرجع)، وإعادة نفس المفتاح تنجح مرة واحدة. فشل
        التعويض نفسه = رسالة تسمي رقم المستند للمراجعة اليدوية.
        حدّ متبقٍ موثق زي الاستلام: انقطاع بين الحفظين يسيب مستندًا
        stockState:'pending' — المستحق نقص بالمستند والمخزون قد يكون ما نقصش؛
        إعادة نفس المفتاح ترجع المستند duplicate معلنة pending ولا تنقص ثانية،
        والحل الواعي pendingStockDocs/resumePendingStockDoc تحت (زر وتأكيد، لا
        استكمال تلقائي، والعلامة الموسومة على QD بتمنع النقص مرتين).
     عقد الحالة: المرتجع ضد مستند الاستلام لا الطلب، فبيمر على طلب مكتمل، ولو
     الطلب موسوم ملغي وعليه استلام (الإلغاء من الواجهة ممنوع بعد الاستلام أصلًا)
     المرتجع بيمر عشان يصحح المخزون والمستحق. مرتجع من استلام pending مرفوض لحد
     مراجعته، وبلا استلام أصلًا مفيش مستند يترجع منه فمرفوض. */
  function createReturn(input) {
    input = input || {};
    var g = guard('purchase', 'تسجيل مرتجع مشتريات'); if (!g.ok) return g;
    var opKey = String(input.opKey || input.idemKey || '').trim() || uid('OP');
    var p = load();
    var prev = p.returns.filter(function (x) { return x.opKey && x.opKey === opKey; })[0];
    if (prev) {
      if (prev.receiptId !== (input.receiptId || ''))
        return { ok: false, msg: 'مفتاح العملية ده مستخدم في مرتجع على استلام تاني — ابدأ محاولة مرتجع جديدة' };
      return { ok: true, duplicate: true, ret: prev, pending: prev.stockState === 'pending',
        msg: 'المرتجع ده مسجل قبل كده — ' + prev.no +
          (prev.stockState === 'pending' ? ' (لسه pending: راجعه يدويًا قبل أي حركة تانية عليه)' : '') };
    }
    if (p.receipts.some(function (x) { return x.opKey && x.opKey === opKey; }))
      return { ok: false, msg: 'مفتاح العملية ده مستخدم في مستند استلام — ابدأ محاولة مرتجع جديدة' };
    var rc = p.receipts.filter(function (x) { return x.id === (input.receiptId || ''); })[0];
    if (!rc) return { ok: false, msg: 'اختار الاستلام اللي هترجع منه — المرتجع لازم يكون من استلام فعلي' };
    if (rc.stockState === 'pending')
      return { ok: false, msg: 'الاستلام ' + rc.no + ' لسه pending ومش مؤكد دخوله المخزون — راجعه يدويًا الأول، المرتجع ماتسجلش' };
    var want = (input.lines || []).filter(function (l) { return l && num(l.qty) > 0; });
    if (!want.length) return { ok: false, msg: 'اكتب كمية مرتجعة في سطر واحد على الأقل' };
    /* تجميع سطور نفس الصنف قبل أي فحص — الفحص على المجموع مش على كل سطر لوحده */
    var agg = [];
    want.forEach(function (w) {
      var ex = null;
      agg.forEach(function (a) { if (a.itemId === w.itemId) ex = a; });
      if (ex) ex.qty = r2(ex.qty + num(w.qty));
      else agg.push({ itemId: w.itemId, qty: r2(num(w.qty)) });
    });
    var rlines = [];
    for (var i = 0; i < agg.length; i++) {
      var rcLines = rc.lines.filter(function (l) { return l.itemId === agg[i].itemId; });
      if (!rcLines.length) return { ok: false, msg: 'الصنف مش في الاستلام ده' };
      var ln = rcLines[0];
      /* مستلم الصنف في الاستلام ده مجموع سطوره (استلامات قديمة قد تكون مكررة السطور) */
      var received = r2(rcLines.reduce(function (a, l) { return a + num(l.qty); }, 0));
      var already = r2(returnedQty(rc.id, ln.itemId));
      var left = r2(received - already);
      if (agg[i].qty > left + 0.0001)
        return { ok: false, msg: 'مجموع الكمية المرتجعة في «' + ln.name + '» ' + qty(agg[i].qty) +
          ' أكبر من المتاح للارتجاع ' + qty(left) + ' (مستلم ' + qty(received) +
          ' ومرتجع قبل كده ' + qty(already) + ') — المرتجع ماتسجلش ومفيش حاجة اتغيرت' };
      rlines.push({ itemId: ln.itemId, name: ln.name, qty: agg[i].qty, cost: r2(ln.cost), landed: r2(ln.landed) });
    }
    /* تخطيط المخزون في الذاكرة الأول: مخزون غير كافٍ/صنف مفقود يفشل قبل أي حفظ */
    var pl = planStock(rlines.map(function (l) { return { itemId: l.itemId, name: l.name, qty: l.qty, cost: l.landed }; }), 'out');
    if (!pl.ok) return pl;
    var rt = { id: uid('RT'), no: nextNo(p, 'rt', 'RT'), receiptId: rc.id, poId: rc.poId, supplierId: rc.supplierId,
      date: input.date || today(), lines: rlines, reason: String(input.reason || '').trim() || 'بدون سبب مكتوب',
      at: nowIso(), by: meName(), opKey: opKey, stockState: 'pending' };
    rt.amount = r2(rlines.reduce(function (a, l) { return a + num(l.qty) * unitPayable(rc, l); }, 0));
    var moves = movesOf(pl.out, 'out', rt.no, 'مرتجع', rt.date);
    p.returns.push(rt);
    moves.forEach(function (mv) { p.moves.push(mv); });
    if (!save(p))
      return { ok: false, msg: 'حفظ مستند المرتجع فشل — المخزون والمستحق ما اتغيروش، حاول تاني' };
    tagStockDoc(pl.D, rt.no); /* العلامة تتحفظ مع المخزون في نفس QD.save */
    var qok = true;
    try { qok = window.QD.save(pl.D) !== false; } catch (e) { qok = false; }
    if (!qok) {
      /* تعويض: إلغاء المستند وحركاته — المستحق يرجع وصافي الأثر صفر */
      var p2 = load();
      p2.returns = p2.returns.filter(function (x) { return x.id !== rt.id; });
      var mids = {};
      moves.forEach(function (mv) { mids[mv.id] = 1; });
      p2.moves = p2.moves.filter(function (mv) { return !mids[mv.id]; });
      if (save(p2))
        return { ok: false, msg: 'حفظ المخزون فشل — المرتجع اتلغى ومفيش حاجة اتسجلت، حاول تاني' };
      return { ok: false, pending: true, ret: rt, msg: 'حفظ المخزون فشل ومستند المرتجع ' + rt.no +
        ' لسه محفوظ pending والمستحق نقص بيه — راجعه يدويًا برقمه قبل أي محاولة جديدة' };
    }
    rt.stockState = 'applied';
    var appliedSaved = save(p); /* لو فشل، المستند يفضل pending معلن وإعادة نفس المفتاح ترجعه بلا نقص ثانٍ */
    refreshShell();
    audit('مرتجع ' + rt.no + ' — ' + supName(rc.supplierId) + ' ' + money(rt.amount), { module: 'purchasepro' });
    return { ok: true, ret: rt, pending: !appliedSaved,
      msg: appliedSaved ? '' : 'المرتجع ' + rt.no + ' اتسجل والمخزون نقص، بس علامة الاكتمال ماحفظتش (pending) — إعادة نفس المحاولة مش هتنقص تاني' };
  }

  /* ================= مستندات مخزون معلّقة: قائمة + استكمال واعٍ =================
     مستند stockState:'pending' يعني مستنده اتحفظ (وأثر المستحق حدث فعلًا)
     وخطوة المخزون مش مؤكدة: يا ما اتحركتش (انقطاع/فشل قبل QD.save)، يا
     اتحركت وحفظ علامة applied هو اللي وقع. التمييز بعلامة موسومة برقم
     المستند (__stockDocTags على مستند QD نفسه) بتتكتب في نفس QD.save اللي
     بيحرك الكميات، فهي ذرية مع المخزون: علامة موجودة = المخزون اتحرك مرة
     والاستكمال يعلّم applied بس؛ مفيش علامة = الاستكمال يطبق خطوة المخزون
     مرة واحدة ويوسمها. مستند قديم بلا stockState أو applied ما يظهرش.
     مفيش استكمال تلقائي عند الفتح/العرض أبدًا — زر وتأكيد بس. حدّ قديم:
     مستند pending اتعمل قبل العلامة دي ومخزونه اتحرك فعلًا بلا علامة لا
     يمكن تمييزه آليًا، فالتأكيد بيطلب مراجعة إن الحركة ما اتعملتش يدويًا. */
  var STOCK_TAG_PREFIX = 'purchasepro:';
  function stockTags(D) { return (D && Array.isArray(D.__stockDocTags)) ? D.__stockDocTags : []; }
  function tagStockDoc(D, no) {
    if (!D || typeof D !== 'object') return;
    var tag = STOCK_TAG_PREFIX + no, cur = stockTags(D), pend = {};
    try {
      var p = load();
      p.receipts.concat(p.returns).forEach(function (d) {
        if (d && d.stockState === 'pending') pend[STOCK_TAG_PREFIX + d.no] = 1;
      });
    } catch (e) {}
    /* تنقية آمنة: علامات وحدة تانية تفضل، وعلاماتي تفضل لو مستندها لسه
       معلّق أو من آخر 100 علامة — العلامة المطلوبة للاستكمال ما تتمسحش */
    var kept = cur.filter(function (t, i) {
      return t === tag || String(t).indexOf(STOCK_TAG_PREFIX) !== 0 || pend[t] || i >= cur.length - 100;
    });
    if (kept.indexOf(tag) < 0) kept.push(tag);
    D.__stockDocTags = kept;
  }
  function findStockDoc(p, no) {
    var rc = p.receipts.filter(function (x) { return x.no === no || x.id === no; })[0];
    if (rc) return { doc: rc, kind: 'استلام', dir: 'in' };
    var rt = p.returns.filter(function (x) { return x.no === no || x.id === no; })[0];
    if (rt) return { doc: rt, kind: 'مرتجع', dir: 'out' };
    return null;
  }
  function aggDocLines(d) {
    var agg = [];
    (d.lines || []).forEach(function (l) {
      if (!l || !(num(l.qty) > 0)) return;
      var ex = null;
      agg.forEach(function (a) { if (a.itemId === l.itemId) ex = a; });
      var c = num(l.landed != null ? l.landed : l.cost);
      if (ex) { ex.cost = r2((ex.qty * ex.cost + num(l.qty) * c) / (ex.qty + num(l.qty))); ex.qty = r2(ex.qty + num(l.qty)); }
      else agg.push({ itemId: l.itemId, name: l.name || itemName(l.itemId), qty: r2(num(l.qty)), cost: r2(c) });
    });
    return agg;
  }
  function pendingSummary(f, tags) {
    var d = f.doc, lines = aggDocLines(d);
    var amount = d.amount != null ? r2(d.amount) : (f.dir === 'in' ? receiptPayable(d) : 0);
    var tagged = tags.indexOf(STOCK_TAG_PREFIX + d.no) >= 0;
    var moveTxt = lines.map(function (l) {
      return (f.dir === 'in' ? 'زيادة' : 'نقص') + ' مخزون «' + l.name + '» ' + qty(l.qty);
    }).join('، ');
    var effect = f.dir === 'in'
      ? 'المستحق محسوب فعلًا بالمستند ده بقيمة ' + money(amount) + ' (زاد مستحق المورد بيه)'
      : 'المستحق نقص فعلًا بـ ' + money(amount) + ' بالمستند ده';
    var missing = tagged
      ? 'المخزون اتحرك فعلًا وعلامته محفوظة برقم المستند — الناقص علامة الاكتمال بس'
      : 'خطوة المخزون الناقصة: ' + moveTxt;
    return { no: d.no, id: d.id, kind: f.kind, supplierId: d.supplierId,
      supplierName: supName(d.supplierId), date: d.date || '',
      lines: lines.map(function (l) { return { itemId: l.itemId, name: l.name, qty: l.qty }; }),
      amount: amount, effect: effect, missingStep: missing, stockTagged: tagged,
      cancelled: !!d.cancelled,
      summary: f.kind + ' ' + d.no + ' — ' + lines.map(function (l) {
          return l.name + ' × ' + qty(l.qty); }).join('، ') + ' — ' + effect + ' — ' + missing,
      confirmText: tagged
        ? 'المخزون اتحرك فعلًا بعلامة ' + d.no + ' — الاستكمال هيعلّم المستند مكتمل بس، صفر حركة مخزون وصفر تغيير في المستحق.'
        : 'الاستكمال هيعمل خطوة المخزون الناقصة مرة واحدة: ' + moveTxt + '. ' + effect +
          '، فالاستكمال مش هيعيد خصم أو إضافة مستحق. اتأكد إن حركة المخزون دي ما اتعملتش يدويًا قبل كده.' };
  }
  function pendingStockDocs() {
    var p = load(), tags = stockTags(doc()), out = [];
    p.receipts.forEach(function (d) {
      if (d.stockState === 'pending') out.push(pendingSummary({ doc: d, kind: 'استلام', dir: 'in' }, tags));
    });
    p.returns.forEach(function (d) {
      if (d.stockState === 'pending') out.push(pendingSummary({ doc: d, kind: 'مرتجع', dir: 'out' }, tags));
    });
    out.sort(function (a, b) {
      return String(a.date).localeCompare(String(b.date)) || String(a.no).localeCompare(String(b.no));
    });
    return out;
  }
  function resumePendingStockDoc(noIn) {
    var g = guard('purchase', 'استكمال مستند مخزون معلّق'); if (!g.ok) return g;
    var no = String(noIn || '').trim();
    if (!no) return { ok: false, msg: 'اكتب رقم المستند المعلّق — ما اتعملش أي أثر' };
    var f = findStockDoc(load(), no);
    if (!f) return { ok: false, msg: 'مفيش مستند استلام/مرتجع برقم ' + no + ' — ما اتعملش أي أثر' };
    var d = f.doc;
    if (d.stockState !== 'pending')
      return { ok: true, duplicate: true, no: d.no, kind: f.kind,
        msg: 'المستند ' + d.no + ' مش معلّق (' +
          (d.stockState === 'applied' ? 'مكتمل' : 'قديم بلا علامة — يتعامل كمطبق') +
          ') — ما اتعملش أي أثر جديد' };
    if (d.cancelled)
      return { ok: false, pending: true, no: d.no,
        msg: 'المستند ' + d.no + ' ملغي ومعلّق في نفس الوقت — الاستكمال مرفوض ويفضل معلّق لمراجعة يدوية' };
    var tagged = stockTags(doc()).indexOf(STOCK_TAG_PREFIX + d.no) >= 0;
    if (!tagged) {
      var lines = aggDocLines(d);
      if (!lines.length)
        return { ok: false, pending: true, no: d.no,
          msg: 'المستند ' + d.no + ' مفيهوش سطور كميات — الاستكمال مرفوض ويفضل معلّق لمراجعة يدوية' };
      /* planStock بيرفض صنف مفقود ومخزون خروج غير كافٍ بالأرقام قبل أي حفظ،
         من غير قصّ لصفر — والرفض يسيب المستند معلّق زي ما هو */
      var pl = planStock(lines, f.dir);
      if (!pl.ok)
        return { ok: false, pending: true, no: d.no,
          msg: pl.msg + ' — المستند ' + d.no + ' لسه معلّق ومفيش حاجة اتغيرت؛ صلّح الصنف/المخزون وحاول الاستكمال تاني' };
      tagStockDoc(pl.D, d.no);
      var qok = true;
      try { qok = window.QD.save(pl.D) !== false; } catch (e) { qok = false; }
      if (!qok)
        return { ok: false, pending: true, no: d.no,
          msg: 'حفظ المخزون فشل — المستند ' + d.no + ' لسه معلّق والمخزون ما اتحركش، إعادة الاستكمال آمنة' };
    }
    var p2 = load(), f2 = findStockDoc(p2, d.no);
    if (!f2 || f2.doc.stockState !== 'pending')
      return { ok: true, duplicate: true, no: d.no, kind: f.kind,
        msg: 'المستند ' + d.no + ' اكتمل قبل ما نعلّمه — ما اتعملش أثر ثانٍ' };
    f2.doc.stockState = 'applied';
    f2.doc.stockResumedAt = nowIso();
    var saved = save(p2);
    var chk = saved ? findStockDoc(load(), d.no) : null;
    if (!saved || !chk || chk.doc.stockState !== 'applied')
      return { ok: false, pending: true, stockApplied: true, no: d.no,
        msg: 'المخزون اتحرك مرة واحدة بعلامة ' + d.no + '، بس علامة الاكتمال ماحفظتش — المستند لسه معلّق شكليًا وإعادة الاستكمال هتعلّم بس ومش هتحرك المخزون تاني' };
    refreshShell();
    audit('استكمال مستند معلّق ' + d.no + ' (' + f.kind + ')', { module: 'purchasepro' });
    return { ok: true, resumed: true, alreadyTagged: tagged, no: d.no, kind: f.kind,
      msg: tagged
        ? 'المستند ' + d.no + ' كان مخزونه متحرك فعلًا — اتعلّم مكتمل من غير حركة مخزون تانية ومن غير إعادة أثر المستحق'
        : 'اكتملت خطوة مخزون ' + f.kind + ' ' + d.no + ' مرة واحدة — المستحق ما اتغيرش في الاستكمال' };
  }
  function addPayment(input) {
    input = input || {};
    var g = guard('purchase', 'تسجيل دفعة لمورد'); if (!g.ok) return g;
    if (!input.supplierId || !supOf(input.supplierId)) return { ok: false, msg: 'اختار المورد' };
    if (!(num(input.amount) > 0)) return { ok: false, msg: 'اكتب مبلغ أكبر من صفر' };
    var p = load();
    var pay = { id: uid('PY'), supplierId: input.supplierId, amount: r2(input.amount), date: input.date || today(),
      method: String(input.method || 'نقدي'), note: String(input.note || ''), at: nowIso(), by: meName() };
    /* باب فلوس واحد QCRM.supplierPay: قيد مورد + حركة خزنة «دفع مورد»
       مرة واحدة. مفتاح المحاولة من الواجهة (نفس المحاولة = duplicate
       بلا قيد تانٍ هنا ولا في CRM)، ونفس المبلغ/التاريخ/الطريقة من
       محاولة جديدة = needConfirm بيرجع للواجهة تأكيدًا داخل التطبيق
       «ده قسط جديد مساوٍ مش تكرار» بدل confirm الأصلي؛ التأكيد
       confirmNew بيولد مفتاحًا جديدًا فيعدي القسط المساوي مرة واحدة. */
    var posted = { ok: true };
    var attemptKey = String(input.idemKey || input.opKey || '').trim();
    var contentKey = 'pp-' + pay.supplierId + '-' + pay.amount + '-' + pay.date + '-' + pay.method;
    if (attemptKey && p.pays.some(function (x) { return x && x.idemKey === attemptKey; })) {
      return { ok: true, duplicate: true, msg: 'دي نفس محاولة الدفعة — ما اتسجلش مبلغ تاني' };
    }
    /* نفس المحتوى من محاولة جديدة = قسط مساوٍ محتمل أو تكرار بالغلط:
       تأكيد صريح داخل التطبيق قبل أي قيد، مهما كان مفتاح المحاولة */
    if (!input.confirmNew && p.pays.some(function (x) {
      return x && x.supplierId === pay.supplierId && num(x.amount) === pay.amount &&
        x.date === pay.date && x.method === pay.method && x.idemKey !== attemptKey;
    })) {
      return { ok: false, needConfirm: true, duplicate: true,
        msg: 'فيه دفعة بنفس المبلغ (' + money(pay.amount) + ') والتاريخ والطريقة مسجلة قبل كده. لو ده قسط جديد مساوٍ فعلًا أكّد تسجيله كدفعة تانية، ولو تكرار بالغلط سيبه.' };
    }
    if (window.QCRM && window.QCRM.supplierPay) {
      var _s = supOf(input.supplierId);
      var _note = 'دفعة مشتريات' + (pay.note ? ' — ' + pay.note : '');
      var _idem = attemptKey ? 'pp-att-' + attemptKey
        : input.confirmNew ? contentKey + '-new-' + Date.now().toString(36) : contentKey;
      posted = window.QCRM.supplierPay({ partyId: pay.supplierId, name: _s ? _s.name : '', amount: pay.amount,
        method: pay.method, date: pay.date, note: _note, idemKey: _idem });
      if (posted && posted.duplicate && !attemptKey && !input.confirmNew) {
        return { ok: false, needConfirm: true, duplicate: true,
          msg: 'فيه دفعة بنفس المبلغ (' + money(pay.amount) + ') والتاريخ والطريقة مسجلة قبل كده. لو ده قسط جديد مساوٍ فعلًا أكّد تسجيله كدفعة تانية، ولو تكرار بالغلط سيبه.' };
      }
      if (posted && posted.duplicate && attemptKey) {
        return { ok: true, duplicate: true, msg: 'دي نفس محاولة الدفعة — ما اتسجلش مبلغ تاني' };
      }
    }
    if (!posted || !posted.ok) return { ok: false, msg: (posted && posted.msg) || 'الخزنة رفضت الحركة — الدفعة ماتسجلتش' };
    pay.crmId = (posted.move && posted.move.id) || '';
    pay.idemKey = attemptKey || undefined;
    pay.treasury = posted.treasury || '';
    p.pays.push(pay);
    if (!save(p)) return { ok: false, msg: 'الحفظ فشل — الدفعة ماتسجلتش' };
    audit('دفعة ' + money(pay.amount) + ' — ' + supName(pay.supplierId), { module: 'purchasepro' });
    return { ok: true, pay: pay };
  }
  function setMin(itemId, value) {
    var g = guard('stock', 'تعديل حد الطلب'); if (!g.ok) return g;
    var p = load();
    var v = Math.max(0, num(value));
    if (v > 0) p.mins[itemId] = v; else delete p.mins[itemId];
    if (!save(p)) return { ok: false, msg: 'الحفظ فشل' };
    return { ok: true, min: v };
  }
  function addItem(input) {
    input = input || {};
    var g = guard('stock', 'إضافة صنف'); if (!g.ok) return g;
    var name = String(input.name || '').trim();
    if (name.length < 2) return { ok: false, msg: 'اكتب اسم الصنف' };
    var D = doc();
    if (D.items.some(function (x) { return String(x.name).trim() === name; })) return { ok: false, msg: 'فيه صنف بنفس الاسم' };
    var n = 101, it;
    D.items.forEach(function (x) { var m = /^IT-(\d+)$/.exec(x.id || ''); if (m) n = Math.max(n, Number(m[1]) + 1); });
    var daily = Math.max(0, num(input.daily)), stock = Math.max(0, num(input.stock));
    it = { id: 'IT-' + n, name: name, cat: String(input.cat || 'مشتريات').trim() || 'مشتريات',
      cost: r2(input.cost), price: r2(input.price || (num(input.cost) * 1.25)), stock: r2(stock), daily: daily,
      lead: Math.max(1, num(input.lead) || 7), supplier: String(input.supplier || ''),
      expiry: null, days: daily > 0 ? Math.round((stock / daily) * 10) / 10 : 999 };
    D.items.push(it);
    var ok = true;
    try { ok = window.QD.save(D) !== false; } catch (e) { ok = false; }
    if (!ok) return { ok: false, msg: 'حفظ الصنف فشل' };
    if (num(input.min) > 0) setMin(it.id, input.min);
    refreshShell();
    audit('صنف جديد من المشتريات: ' + name, { module: 'purchasepro' });
    return { ok: true, item: it };
  }
  function addSupplier(input) {
    input = input || {};
    var g = guard('purchase', 'إضافة مورد'); if (!g.ok) return g;
    var name = String(input.name || '').trim();
    if (name.length < 2) return { ok: false, msg: 'اكتب اسم المورد' };
    var D = doc();
    if (D.suppliers.some(function (x) { return String(x.name).trim() === name; })) return { ok: false, msg: 'فيه مورد بنفس الاسم' };
    var n = 201;
    D.suppliers.forEach(function (x) { var m = /^SP-(\d+)$/.exec(x.id || ''); if (m) n = Math.max(n, Number(m[1]) + 1); });
    var sup = { id: 'SP-' + n, name: name, items: 0, lead: Math.max(1, num(input.lead) || 7),
      otif: 0, balance: r2(input.opening), rating: 0 };
    D.suppliers.push(sup);
    var ok = true;
    try { ok = window.QD.save(D) !== false; } catch (e) { ok = false; }
    if (!ok) return { ok: false, msg: 'حفظ المورد فشل' };
    var p = load();
    if (input.credit != null) p.credit[sup.id] = Math.max(0, num(input.credit));
    save(p);
    refreshShell();
    audit('مورد جديد: ' + name, { module: 'purchasepro' });
    return { ok: true, supplier: sup };
  }

  /* ================= عناصر الواجهة ================= */
  function head(title, desc, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1><div class="desc">' + desc + '</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function tag(text, cls) { return '<span class="tag ' + (cls || '') + '">' + esc(text) + '</span>'; }
  function statusTag(status) {
    var cls = { 'مسودة': '', 'مرسل': 'warn', 'مستلم جزئي': 'warn', 'مستلم': 'ok', 'ملغي': 'bad' }[status] || '';
    return tag(status, cls);
  }
  function btn(label, act, data, cls) {
    var attrs = ' data-pp-act="' + esc(act) + '"';
    if (data) Object.keys(data).forEach(function (k) { attrs += ' data-' + k + '="' + esc(data[k]) + '"'; });
    return '<button type="button" class="btn sm ' + (cls || '') + '"' + attrs + '>' + esc(label) + '</button>';
  }
  function tbl(cols, rows, emptyText) {
    var thead = '<thead><tr>' + cols.map(function (c) {
      return '<th' + (c.w ? ' style="width:' + c.w + '"' : '') + (c.n ? ' class="num"' : '') + '>' + esc(c.t) + '</th>';
    }).join('') + '</tr></thead>';
    var body;
    if (!rows.length) {
      body = '<tr class="qEmptyRow"><td colspan="' + cols.length + '" style="padding:16px;color:var(--text-2)">' +
        esc(emptyText || 'مفيش حاجة هنا لسه.') + '</td></tr>';
    } else {
      body = rows.map(function (cells) {
        return '<tr>' + cells.map(function (cell, i) {
          var c = (typeof cell === 'object' && cell !== null) ? cell : { h: cell };
          var label = c.l != null ? c.l : (cols[i] ? cols[i].t : '');
          var attrs = (label ? ' data-l="' + esc(label) + '"' : ' data-l=""') +
            (c.colspan ? ' colspan="' + c.colspan + '"' : '') +
            (c.cls ? ' class="' + c.cls + '"' : (c.n || (cols[i] && cols[i].n) ? ' class="num"' : ''));
          return '<td' + attrs + '>' + (c.h == null ? '' : c.h) + '</td>';
        }).join('') + '</tr>';
      }).join('');
    }
    return '<div class="tbl-wrap" style="max-height:none"><table class="qcards q-numrtl">' + thead + '<tbody>' + body + '</tbody></table></div>';
  }
  function panel(title, inner, right) {
    return '<div class="panel"><div class="panel-head"><h2>' + esc(title) + '</h2><div class="spacer"></div>' +
      (right || '') + '</div>' + inner + '</div>';
  }
  function note(text, cls) { return '<div class="pp-note' + (cls ? ' ' + cls : '') + '">' + text + '</div>'; }
  function emptyBox(title, text, action) {
    return '<div class="panel" style="padding:26px 18px;text-align:center">' +
      '<div style="font-size:15.5px;font-weight:800;margin-bottom:6px">' + esc(title) + '</div>' +
      '<div style="font-size:12.5px;color:var(--text-2);line-height:1.9;max-width:460px;margin:0 auto 14px">' + text + '</div>' +
      (action || '') + '</div>';
  }

  /* ================= الشاشة ================= */
  function tabsHTML() {
    return '<div class="qtabs">' + TABS.map(function (t) {
      return '<button type="button" class="qtab' + (st.tab === t.id ? ' on' : '') + '" data-pp-act="tab" data-v="' + t.id + '">' + esc(t.t) + '</button>';
    }).join('') + '</div>';
  }
  function alertsPanel(al) {
    if (!al.length) return '';
    var rows = al.map(function (a) {
      return '<div class="pp-alert">' +
        '<div style="flex:1 1 auto;min-width:0">' +
        '<div style="font-size:13px;font-weight:700">' + esc(a.item.name) + ' — تحت حد الطلب</div>' +
        '<div class="pp-k">المخزون ' + qty(a.stock) + ' من حد ' + qty(a.min) + ' · ناقص ' + qty(a.short) +
        ' · المورد ' + esc(supName(a.supplierId)) + ' متأخر ' + fmt(a.days) + ' يوم</div>' +
        '<div class="pp-k">' + esc(a.reasons.join(' · ')) + '</div></div>' +
        '<div style="flex:0 0 auto">' + btn('اطلب ' + qty(a.suggest), 'newpo', { item: a.item.id, sup: a.supplierId, qty: a.suggest }, 'primary') + '</div>' +
        '</div>';
    }).join('');
    return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>تنبيهات الشراء</h2>' +
      '<div class="spacer"></div><span class="tag bad">' + fmt(al.length) + ' صنف</span></div>' +
      '<div style="padding:2px 16px 8px">' + rows + '</div></div>';
  }

  function pendingPanel() {
    var list = [];
    try { list = pendingStockDocs(); } catch (e) { list = []; }
    if (!list.length) return '';
    var rows = list.map(function (s) {
      return '<div class="pp-alert">' +
        '<div style="flex:1 1 auto;min-width:0">' +
        '<div style="font-size:13px;font-weight:700">' + esc(s.kind) + ' ' + esc(s.no) + ' — معلّق</div>' +
        '<div class="pp-k">' + esc(s.summary) + '</div></div>' +
        '<div style="flex:0 0 auto">' + (s.cancelled
          ? tag('ملغي — مراجعة يدوية', 'bad')
          : btn('استكمال المخزون', 'resumepending', { no: s.no }, 'primary')) + '</div>' +
        '</div>';
    }).join('');
    return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>مستندات مخزون معلّقة</h2>' +
      '<div class="spacer"></div><span class="tag bad">' + fmt(list.length) + ' معلّق</span></div>' +
      '<div style="padding:2px 16px 8px"><div class="pp-k">العرض وحده ما بيستكملش حاجة ومفيش استكمال تلقائي عند الفتح — كل مستند بزر وتأكيد بيشرح حركة المخزون اللي هتحصل.</div>' +
      rows + '</div></div>';
  }
  function kpisHTML(p, D, al) {
    var low = lowItems().length;
    return '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(172px,1fr))">' +
      kpi('مستحق للموردين', money(totalPayable()), 'موحّد مع دفتر المورد والاستلامات', 'red') +
      kpi('متأخر عن الاستحقاق', money(totalOverdue()), 'عدّى تاريخ استحقاقه', totalOverdue() > 0 ? 'orange' : 'green') +
      kpi('أوامر مفتوحة', fmt(openPOs().length), money(openPOValue()) + ' لسه ما استلمتش', 'gold') +
      kpi('أصناف تحت حد الطلب', fmt(low), low ? 'محتاجة طلب' : 'كله فوق الحد', low ? 'orange' : 'green') +
      kpi('تنبيه مورد متأخر', fmt(al.length), al.length ? 'تحت الحد وموردها متأخر' : 'مفيش تنبيه', al.length ? 'red' : 'green') +
      '</div>';
  }
  function render() {
    var p = load(), D = doc(), al = alerts();
    /* شاشات التفاصيل بتاخد الصفحة كلها (زي كشف الحساب في باقي التطبيق) */
    if (st.tab === 'orders' && st.po) {
      var one = p.pos.filter(function (x) { return x.id === st.po; })[0];
      if (one) return poDetail(p, one);
      st.po = null;
    }
    if (st.tab === 'payables' && st.supplier) {
      var supOne = supOf(st.supplier);
      if (supOne) return supplierStatement(p, supOne);
      st.supplier = null;
    }
    var body;
    if (!D.items.length) {
      body = emptyBox('مفيش أصناف في المخزون',
        'المشتريات بتشتغل على أصناف المخزون عشان الاستلام يزوّد الرصيد بمتوسط التكلفة. ضيف صنف واحد على الأقل وابدأ.',
        btn('صنف جديد', 'newitem', null, 'primary'));
    } else if (!D.suppliers.length) {
      body = emptyBox('مفيش موردين',
        'أمر الشراء بيتسجل على مورد، والمستحقات والأعمار بتتحسب لكل مورد لوحده. ضيف مورد الأول.',
        btn('مورد جديد', 'newsupplier', null, 'primary'));
    } else {
      body = st.tab === 'receive' ? receiveView(p, D)
        : st.tab === 'returns' ? returnsView(p, D)
        : st.tab === 'prices' ? pricesView(p, D)
        : st.tab === 'payables' ? payablesView(p, D)
        : st.tab === 'ledger' ? ledgerView(p, D)
        : ordersView(p, D);
    }
    return head('مشتريات برو',
      'أمر شراء ← استلام بمتوسط تكلفة مرجّح ← مرتجع للمورد ← مقارنة أسعار ← مستحقات وأعمار ديون.',
      btn('أمر شراء جديد', 'newpo', null, 'primary') +
      btn('مورد جديد', 'newsupplier', null, 'ghost') +
      btn('صنف جديد', 'newitem', null, 'ghost'),
      '<span class="chip">' + fmt(D.suppliers.length) + ' مورد</span><span class="chip">' + fmt(p.pos.length) + ' أمر</span>') +
      tabsHTML() + kpisHTML(p, D, al) + alertsPanel(al) + pendingPanel() + body;
  }

  /* ================= 1) أوامر الشراء ================= */
  function ordersView(p, D) {
    var list = p.pos.slice().sort(function (a, b) { return String(b.createdAt || b.date).localeCompare(String(a.createdAt || a.date)); });
    if (st.filter !== 'الكل') list = list.filter(function (po) { return po.status === st.filter; });
    var chips = ['الكل'].concat(PO_STATES).map(function (f) {
      return '<button type="button" class="qchip' + (st.filter === f ? ' on' : '') + '" data-pp-act="filter" data-v="' + esc(f) + '">' + esc(f) + '</button>';
    }).join('');
    var rows = list.map(function (po) {
      var pr = poProgress(po), t = poTotals(po);
      var acts = btn('تفاصيل', 'openpo', { id: po.id }, 'ghost');
      if (!po.cancelled && pr.remaining > 0) acts += ' ' + btn('استلام', 'receive', { id: po.id }, 'primary');
      if (po.status === 'مسودة') acts += ' ' + btn('تعديل', 'editpo', { id: po.id });
      return [
        { h: '<b class="num">' + esc(po.no) + '</b><div style="margin-top:4px">' + statusTag(po.status) + '</div>', l: 'الأمر' },
        { h: esc(supName(po.supplierId)), l: 'المورد' },
        { h: esc(arD(po.date)) + (po.expected ? '<div class="pp-k">التوريد ' + esc(arD(po.expected)) + '</div>' : ''), l: 'التاريخ' },
        { h: qty(pr.received) + ' / ' + qty(pr.ordered) + '<div class="pp-k">' + pr.pct + '%</div>', l: 'المستلم', n: true },
        { h: money(t.total), l: 'القيمة', n: true },
        { h: acts, l: '' }
      ];
    });
    return panel('أوامر الشراء', '<div style="padding:12px 14px 2px"><div class="qchips">' + chips + '</div></div>' +
      tbl([{ t: 'الأمر', w: '16%' }, { t: 'المورد', w: '22%' }, { t: 'التاريخ', w: '16%' },
        { t: 'المستلم', w: '14%', n: true }, { t: 'القيمة', w: '14%', n: true }, { t: '', w: '18%' }],
        rows, st.filter === 'الكل' ? 'مفيش أوامر شراء لسه — ابدأ بأمر جديد.' : 'مفيش أوامر بالحالة دي.'),
      '<span class="chip">' + fmt(list.length) + ' أمر</span>');
  }
  function poDetail(p, po) {
    var pr = poProgress(po), t = poTotals(po);
    var lineRows = pr.lines.map(function (l) {
      return [esc(l.name), { h: qty(l.qty), n: true }, { h: money(l.cost), n: true },
        { h: num(l.disc) ? fmt(l.disc) + '%' : '—', n: true },
        { h: qty(l.received), n: true }, { h: qty(l.remaining), n: true },
        { h: money(num(l.qty) * num(l.cost) * (1 - num(l.disc) / 100)), n: true }];
    });
    var recs = p.receipts.filter(function (r) { return r.poId === po.id; });
    var recRows = recs.map(function (r) {
      var back = r2(receiptPayable(r) - returnsCredit(r));
      return [{ h: '<b class="num">' + esc(r.no) + '</b>', l: 'الاستلام' }, esc(arD(r.date)),
        { h: qty(r.lines.reduce(function (a, l) { return a + num(l.qty); }, 0)), n: true, l: 'الكمية' },
        { h: money(receiptPayable(r)), n: true, l: 'القيمة' },
        { h: money(back), n: true, l: 'المتبقي' },
        { h: money(returnsCredit(r)), n: true, l: 'مرتجع' }];
    });
    var acts = btn('رجوع', 'backpo', null, 'ghost');
    if (!po.cancelled && pr.remaining > 0) acts += ' ' + btn('استلام', 'receive', { id: po.id }, 'primary');
    if (po.status === 'مسودة') acts += ' ' + btn('إرسال للمورد', 'sendpo', { id: po.id }) + ' ' + btn('تعديل', 'editpo', { id: po.id });
    if (!po.cancelled && pr.received === 0) acts += ' ' + btn('إلغاء', 'cancelpo', { id: po.id }, 'ghost');
    return head('أمر شراء ' + po.no, esc(supName(po.supplierId)) + ' — ' + statusTag(po.status), acts) +
      '<div class="pp-2">' +
      panel('الأصناف', tbl([{ t: 'الصنف', w: '26%' }, { t: 'الكمية', w: '11%', n: true }, { t: 'السعر', w: '13%', n: true },
        { t: 'خصم', w: '9%', n: true }, { t: 'مستلم', w: '11%', n: true }, { t: 'متبقي', w: '11%', n: true }, { t: 'الصافي', w: '14%', n: true }],
        lineRows, 'مفيش أصناف.')) +
      panel('ملخص الأمر',
        '<div style="padding:14px 16px;display:grid;gap:8px;font-size:12.5px">' +
        '<div style="display:flex;justify-content:space-between"><span>تاريخ الأمر</span><b>' + esc(arD(po.date)) + '</b></div>' +
        '<div style="display:flex;justify-content:space-between"><span>موعد التوريد</span><b>' + esc(arD(po.expected)) + '</b></div>' +
        '<div style="display:flex;justify-content:space-between"><span>الإجمالي قبل الخصم</span><b class="num">' + money(t.sub) + '</b></div>' +
        '<div style="display:flex;justify-content:space-between"><span>خصم ' + fmt(po.discountPct) + '%</span><b class="num">− ' + money(t.disc) + '</b></div>' +
        '<div style="display:flex;justify-content:space-between"><span>ضريبة ' + fmt(po.taxPct) + '%</span><b class="num">' + money(t.tax) + '</b></div>' +
        '<div style="display:flex;justify-content:space-between;border-top:1px solid var(--line,var(--border));padding-top:8px;font-size:14px"><span>الإجمالي</span><b class="num">' + money(t.total) + '</b></div>' +
        '<div style="display:flex;justify-content:space-between"><span>اتستلم</span><b class="num">' + qty(pr.received) + ' من ' + qty(pr.ordered) + '</b></div>' +
        (po.note ? '<div class="pp-k">ملاحظة: ' + esc(po.note) + '</div>' : '') +
        (po.cancelled ? note('ملغي: ' + esc(po.cancelled.reason), 'bad') : '') +
        '</div>') +
      '</div>' +
      '<div style="margin-top:14px">' + panel('الاستلامات على الأمر',
        tbl([{ t: 'الاستلام' }, { t: 'التاريخ' }, { t: 'الكمية', n: true }, { t: 'القيمة', n: true }, { t: 'المتبقي', n: true }, { t: 'مرتجع', n: true }],
          recRows, 'لسه مفيش استلام على الأمر ده.')) + '</div>';
  }

  /* ================= 2) استلام بضاعة ================= */
  function receiveView(p, D) {
    var open = p.pos.filter(function (po) { return !po.cancelled && poProgress(po).remaining > 0; })
      .sort(function (a, b) { return String(a.expected || a.date).localeCompare(String(b.expected || b.date)); });
    var rows = open.map(function (po) {
      var pr = poProgress(po), late = po.expected ? dayDiff(po.expected, today()) : 0;
      return [
        { h: '<b class="num">' + esc(po.no) + '</b><div style="margin-top:4px">' + statusTag(po.status) + '</div>', l: 'الأمر' },
        esc(supName(po.supplierId)),
        { h: esc(arD(po.expected || po.date)), l: 'موعد التوريد' },
        { h: late > 0 ? '<span class="tag bad">متأخر ' + fmt(late) + ' يوم</span>' : tag('في الميعاد', 'ok'), l: 'التأخير' },
        { h: qty(pr.remaining) + ' من ' + qty(pr.ordered), n: true, l: 'المتبقي' },
        { h: btn('سجّل استلام', 'receive', { id: po.id }, 'primary'), l: '' }
      ];
    });
    var recs = p.receipts.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).slice(0, 20);
    var recRows = recs.map(function (r) {
      return [{ h: '<b class="num">' + esc(r.no) + '</b>', l: 'الاستلام' },
        { h: '<span class="num">' + esc((p.pos.filter(function (x) { return x.id === r.poId; })[0] || {}).no || '—') + '</span>', l: 'الأمر' },
        esc(supName(r.supplierId)), esc(arD(r.date)),
        { h: qty(r.lines.reduce(function (a, l) { return a + num(l.qty); }, 0)), n: true, l: 'الكمية' },
        { h: money(receiptPayable(r)), n: true, l: 'القيمة' },
        { h: num(r.extras) ? money(r.extras) : '—', n: true, l: 'مصاريف' },
        { h: btn('مرتجع', 'newreturn', { id: r.id }, 'ghost'), l: '' }];
    });
    return panel('أوامر مستنية استلام',
      tbl([{ t: 'الأمر', w: '16%' }, { t: 'المورد', w: '22%' }, { t: 'موعد التوريد', w: '16%' },
        { t: 'التأخير', w: '13%' }, { t: 'المتبقي', w: '14%', n: true }, { t: '', w: '14%' }],
        rows, 'مفيش أوامر مفتوحة للاستلام.'),
      '<span class="chip">' + fmt(open.length) + ' أمر</span>') +
      '<div style="margin-top:14px">' + panel('آخر الاستلامات',
        tbl([{ t: 'الاستلام' }, { t: 'الأمر' }, { t: 'المورد' }, { t: 'التاريخ' }, { t: 'الكمية', n: true },
          { t: 'القيمة', n: true }, { t: 'مصاريف', n: true }, { t: '' }], recRows, 'مفيش استلامات لسه.')) + '</div>' +
      '<div style="margin-top:14px">' + note('الاستلام بيدخل المخزون بمتوسط تكلفة مرجّح: (رصيد × متوسط التكلفة + كمية × تكلفة الوحدة) ÷ الرصيد الجديد. المصاريف الإضافية (شحن/جمارك) بتتحمّل على تكلفة المخزون وبتظهر في سجل الصنف — مش على حساب المورد.') + '</div>';
  }

  /* ================= 3) مرتجعات المشتريات ================= */
  function returnsView(p, D) {
    var rows = p.returns.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).map(function (rt) {
      var rc = p.receipts.filter(function (x) { return x.id === rt.receiptId; })[0];
      return [{ h: '<b class="num">' + esc(rt.no) + '</b>', l: 'المرتجع' }, esc(supName(rt.supplierId)),
        { h: '<span class="num">' + esc(rc ? rc.no : '—') + '</span>', l: 'الاستلام' }, esc(arD(rt.date)),
        { h: rt.lines.map(function (l) { return esc(l.name) + ' × ' + qty(l.qty); }).join('، '), l: 'الأصناف' },
        { h: money(rt.amount), n: true, l: 'القيمة' }, { h: esc(rt.reason), l: 'السبب' }];
    });
    var openRecs = p.receipts.slice().sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); }).map(function (rc) {
      var left = rc.lines.reduce(function (a, l) { return a + Math.max(0, num(l.qty) - returnedQty(rc.id, l.itemId)); }, 0);
      if (left <= 0) return null;
      return [{ h: '<b class="num">' + esc(rc.no) + '</b>', l: 'الاستلام' }, esc(supName(rc.supplierId)), esc(arD(rc.date)),
        { h: qty(left), n: true, l: 'متاح للارتجاع' },
        { h: btn('ارتجع منه', 'newreturn', { id: rc.id }), l: '' }];
    }).filter(Boolean);
    return panel('مرتجعات المشتريات',
      tbl([{ t: 'المرتجع' }, { t: 'المورد' }, { t: 'الاستلام' }, { t: 'التاريخ' }, { t: 'الأصناف' },
        { t: 'القيمة', n: true }, { t: 'السبب' }], rows, 'مفيش مرتجعات.'),
      btn('مرتجع جديد', 'newreturn', null, 'primary')) +
      '<div style="margin-top:14px">' + panel('استلامات فيها كمية قابلة للارتجاع',
        tbl([{ t: 'الاستلام' }, { t: 'المورد' }, { t: 'التاريخ' }, { t: 'متاح للارتجاع', n: true }, { t: '' }],
          openRecs, 'مفيش استلامات فيها كمية قابلة للارتجاع.')) + '</div>' +
      '<div style="margin-top:14px">' + note('المرتجع بيخرج الكمية من المخزون بنفس تكلفة الوحدة اللي دخلت بيها (مع نصيبها من المصاريف)، وبيقلل مستحق المورد بنفس القيمة من غير خصم ولا ضريبة زيادة.') + '</div>';
  }

  /* ================= 4) مقارنة أسعار الموردين ================= */
  function pricesView(p, D) {
    var board = priceBoard();
    if (!board.length) {
      return panel('مقارنة أسعار الموردين', emptyBox('لسه مفيش أسعار',
        'أول ما تعمل أمر شراء أو تستلم بضاعة، كل سعر بيتسجل على الصنف والمورد — والمقارنة بتتبني لوحدها.',
        btn('أمر شراء جديد', 'newpo', null, 'primary')), '');
    }
    var rows = [];
    board.forEach(function (m) {
      var headTxt = 'أرخص مورد: ' + (m.cheapest ? esc(supName(m.cheapest.sid)) + ' — ' + money(m.cheapest.last) : '—') +
        (m.saving > 0 ? ' · الفرق بين أرخص وأغلى مورد ' + money(m.saving) + ' للوحدة' : '');
      rows.push([{ h: '<b>' + esc(m.name) + '</b><div class="pp-k">' + headTxt + '</div>', colspan: 6, l: '' }]);
      m.rows.forEach(function (r) {
        var isCheap = m.cheapest && r.sid === m.cheapest.sid && m.rows.length > 1;
        rows.push([
          { h: esc(supName(r.sid)) + (isCheap ? ' ' + tag('أرخص', 'ok') : ''), l: 'المورد' },
          { h: money(r.last), n: true, l: 'آخر سعر اشترى منه' },
          { h: esc(arD(r.lastDate)), l: 'تاريخ آخر شراء' },
          { h: money(r.min), n: true, l: 'أقل سعر' },
          { h: fmt(r.count), n: true, l: 'مرات الشراء' },
          { h: r.from === 'أمر' ? tag('أمر لسه ما استلمش', 'warn') : tag('استلام فعلي', 'ok'), l: 'المصدر' }
        ]);
      });
    });
    return panel('مقارنة أسعار الموردين',
      tbl([{ t: 'المورد', w: '26%' }, { t: 'آخر سعر اشترى منه', w: '17%', n: true }, { t: 'تاريخ آخر شراء', w: '17%' },
        { t: 'أقل سعر', w: '13%', n: true }, { t: 'مرات الشراء', w: '11%', n: true }, { t: 'المصدر', w: '16%' }],
        rows, 'مفيش أسعار مسجلة.'),
      '<span class="chip">' + fmt(board.length) + ' صنف</span>') +
      '<div style="margin-top:14px">' + note('«آخر سعر اشترى منه» بيتحسب من الاستلامات الفعلية. الأمر اللي لسه ما استلمش بيتعرض بسعر مبدئي ومعلّم «أمر لسه ما استلمش» — عشان المقارنة تفضل على أرقام حقيقية.') + '</div>';
  }

  /* ================= 5) المستحقات والأعمار ================= */
  function payablesView(p, D) {
    var rows = D.suppliers.map(function (s) {
      var d = dues(s.id), pay = r2(Math.max(0, d.net)), od = overdueOf(s.id), old = oldestLate(s.id);
      var opening = d.opening;
      return [{ h: '<b>' + esc(s.name) + '</b><div class="pp-k">ائتمان ' + fmt(creditDays(s.id)) + ' يوم</div>', l: 'المورد' },
        { h: money(opening), n: true, l: 'رصيد افتتاحي' },
        { h: money(pay), n: true, l: 'الصافي المستحق' },
        { h: od > 0 ? '<span style="color:var(--danger-text,var(--red))">' + money(od) + '</span>' : money(0), n: true, l: 'منه متأخر' },
        { h: old > 0 ? fmt(old) + ' يوم' : '—', n: true, l: 'أقدم تأخير' },
        { h: d.advance > 0 ? money(d.advance) : '—', n: true, l: 'دفعة مقدمة' },
        { h: '<div class="pp-acts">' + btn('كشف حساب', 'stmt', { id: s.id }) + btn('دفعة', 'pay', { id: s.id }, 'primary') + '</div>', l: '' }];
    });
    var ag = agingAll();
    var agRows = D.suppliers.map(function (s) {
      var a = agingOf(s.id);
      if (a.total <= 0) return null;
      return [esc(s.name),
        { h: money(a.notdue), n: true, l: 'لم يستحق' }, { h: money(a.d30), n: true, l: '1–30' },
        { h: money(a.d60), n: true, l: '31–60' }, { h: money(a.d90), n: true, l: '61–90' },
        { h: money(a.d90p), n: true, l: 'أكثر من 90' }, { h: money(a.total), n: true, l: 'الإجمالي' }];
    }).filter(Boolean);
    agRows.push([{ h: '<b>الإجمالي</b>', l: '' }, { h: '<b>' + money(ag.notdue) + '</b>', n: true, l: 'لم يستحق' },
      { h: '<b>' + money(ag.d30) + '</b>', n: true, l: '1–30' }, { h: '<b>' + money(ag.d60) + '</b>', n: true, l: '31–60' },
      { h: '<b>' + money(ag.d90) + '</b>', n: true, l: '61–90' }, { h: '<b>' + money(ag.d90p) + '</b>', n: true, l: 'أكثر من 90' },
      { h: '<b>' + money(ag.total) + '</b>', n: true, l: 'الإجمالي' }]);
    var pays = p.pays.slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).slice(0, 12);
    var payRows = pays.map(function (x) {
      return [esc(arD(x.date)), esc(supName(x.supplierId)), { h: money(x.amount), n: true, l: 'المبلغ' },
        esc(x.method), { h: esc(x.note || '—'), l: 'ملاحظة' }];
    });
    return panel('مستحقات الموردين',
      tbl([{ t: 'المورد', w: '22%' }, { t: 'رصيد افتتاحي', w: '12%', n: true }, { t: 'الصافي المستحق', w: '13%', n: true },
        { t: 'منه متأخر', w: '12%', n: true }, { t: 'أقدم تأخير', w: '10%', n: true }, { t: 'دفعة مقدمة', w: '11%', n: true }, { t: '', w: '20%' }],
        rows, 'مفيش موردين.'), '<span class="chip">' + money(totalPayable()) + '</span>') +
      '<div style="margin-top:14px">' + panel('أعمار الديون',
        tbl([{ t: 'المورد' }, { t: 'لم يستحق', n: true }, { t: '1–30', n: true }, { t: '31–60', n: true },
          { t: '61–90', n: true }, { t: 'أكثر من 90', n: true }, { t: 'الإجمالي', n: true }],
          agRows, 'مفيش مستحقات مسجلة.'), '<span class="chip">من تاريخ الاستحقاق</span>') + '</div>' +
      '<div style="margin-top:14px">' + panel('آخر الدفعات',
        tbl([{ t: 'التاريخ' }, { t: 'المورد' }, { t: 'المبلغ', n: true }, { t: 'الطريقة' }, { t: 'ملاحظة' }],
          payRows, 'مفيش دفعات مسجلة.'), btn('تسجيل دفعة', 'pay', null, 'primary')) + '</div>' +
      '<div style="margin-top:14px">' + note('الرصيد هنا موحّد مع دفتر المورد: الافتتاحي والتسويات والدفعات من الدفتر مرة واحدة، واستلامات Purchases Pro مرة واحدة، والدفعات بتتخصم من الأقدم أول (FIFO). الاستحقاق = تاريخ الاستلام + مدة الائتمان.') + '</div>';
  }
  function supplierStatement(p, s) {
    var d = dues(s.id), rows = [], bal = 0, events = [];
    var crm = crmSupplier(s.id, s), crmLines = null;
    try {
      if (crm && window.QCRM && window.QCRM.statement) {
        var st = window.QCRM.statement('supplier', crm.id);
        if (st && st.ok && Array.isArray(st.lines)) crmLines = st.lines;
      }
    } catch (e) {}
    if (crmLines) {
      /* كشف الدفتر هو الأساس: افتتاحي + استلام أوامر CRM + تسويات +
         كل الدفعات من باب واحد. نضيف فوقه مستندات Pro فقط، ودفعات
         Pro الجديدة موجودة أصلًا في الدفتر بـcrmId فلا تتكرر. */
      crmLines.forEach(function (l) {
        if (num(l.plus) || num(l.minus)) events.push({ date: l.date || today(),
          label: l.kind + (l.ref ? ' ' + l.ref : ''), desc: l.desc || '',
          debit: num(l.minus), credit: num(l.plus) });
      });
    } else if (d.opening) {
      events.push({ date: today(), label: 'رصيد افتتاحي',
        desc: 'رصيد أول المدة من ملف المورد',
        debit: d.opening < 0 ? -d.opening : 0,
        credit: d.opening > 0 ? d.opening : 0 });
    }
    p.receipts.filter(function (r) { return r.supplierId === s.id; }).forEach(function (r) {
      events.push({ date: r.date, label: 'استلام ' + r.no,
        desc: r.lines.map(function (l) { return l.name + ' × ' + qty(l.qty); }).join('، '),
        debit: 0, credit: receiptPayable(r) });
    });
    p.returns.filter(function (r) { return r.supplierId === s.id; }).forEach(function (r) {
      events.push({ date: r.date, label: 'مرتجع ' + r.no, desc: r.reason,
        debit: r.amount, credit: 0 });
    });
    p.pays.filter(function (x) { return x.supplierId === s.id && (!crmLines || !x.crmId); })
      .forEach(function (x) {
        events.push({ date: x.date, label: 'دفعة',
          desc: x.method + (x.note ? ' — ' + x.note : ''),
          debit: x.amount, credit: 0 });
      });
    events.sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    events.forEach(function (e) {
      bal = r2(bal + e.credit - e.debit);
      rows.push([esc(arD(e.date)), esc(e.label),
        { h: esc(e.desc), l: 'البيان', cls: 'pp-wrap' },
        { h: e.debit ? money(e.debit) : '—', n: true, l: 'مدين' },
        { h: e.credit ? money(e.credit) : '—', n: true, l: 'دائن' },
        { h: money(bal), n: true, l: 'الرصيد' }]);
    });
    return head('كشف حساب · ' + s.name,
      'حركة موحّدة من دفتر المورد ومستندات Purchases Pro، والرصيد الأخير يطابق الصافي فوق.',
      btn('رجوع', 'backstmt', null, 'ghost') + ' ' + btn('دفعة', 'pay', { id: s.id }, 'primary') + ' ' + btn('مرتجع', 'newreturn', { sup: s.id }, 'ghost')) +
      panel('ملخص', '<div style="padding:14px 16px;display:flex;gap:22px;flex-wrap:wrap;font-size:12.5px">' +
        '<div>مدة الائتمان: <b>' + fmt(creditDays(s.id)) + ' يوم</b></div>' +
        '<div>رصيد افتتاحي: <b>' + money(d.opening) + '</b></div>' +
        '<div>الصافي المستحق: <b>' + money(Math.max(0, d.net)) + '</b></div>' +
        '<div>منه متأخر: <b>' + money(overdueOf(s.id)) + '</b></div>' +
        '<div>دفعة مقدمة: <b>' + money(d.advance) + '</b></div></div>') +
      '<div style="margin-top:14px">' + panel('حركة الحساب',
        tbl([{ t: 'التاريخ' }, { t: 'المستند' }, { t: 'البيان' }, { t: 'مدين', n: true }, { t: 'دائن', n: true }, { t: 'الرصيد', n: true }],
          rows, 'مفيش حركة على المورد ده.'), '<span class="chip">' + fmt(events.length) + ' حركة</span>') + '</div>' +
      '<div style="margin-top:14px">' + panel('مدة الائتمان', '<div style="padding:14px 16px;display:flex;gap:10px;align-items:end;flex-wrap:wrap">' +
        '<label><div class="fl">أيام الائتمان</div><input class="input num" id="ppCredit" inputmode="numeric" value="' + fmt(creditDays(s.id)) + '" style="width:110px"></label>' +
        '<button type="button" class="btn" data-pp-act="savecredit" data-id="' + esc(s.id) + '">احفظ</button></div>') + '</div>';
  }

  /* ================= 6) سجل الأصناف وحدود الطلب ================= */
  function ledgerView(p, D) {
    var items = D.items;
    var sel = st.item && itemOf(st.item) ? st.item : (items[0] ? items[0].id : '');
    st.item = sel;
    var it = itemOf(sel);
    var moves = itemMoves(sel).slice().reverse();
    var mvRows = moves.map(function (m) {
      return [esc(arD(m.date)), esc(m.ref || '—'),
        { h: m.kind === 'in' ? tag('دخول', 'ok') : tag('خروج', 'bad'), l: 'النوع' },
        { h: (m.kind === 'in' ? '+' : '−') + qty(m.qty), n: true, l: 'الكمية' },
        { h: money(m.unit), n: true, l: 'تكلفة الوحدة' },
        { h: money(m.value), n: true, l: 'القيمة' },
        { h: qty(m.balance), n: true, l: 'الرصيد بعد' }];
    });
    var opts = items.map(function (x) {
      return '<option value="' + esc(x.id) + '"' + (x.id === sel ? ' selected' : '') + '>' + esc(x.name) + '</option>';
    }).join('');
    var limRows = items.map(function (x) {
      var m = minOf(x.id), low = m > 0 && num(x.stock) < m;
      return [{ h: '<b>' + esc(x.name) + '</b><div class="pp-k">' + esc(x.cat || '') + '</div>', l: 'الصنف' },
        { h: qty(x.stock), n: true, l: 'المخزون' },
        { h: money(x.cost), n: true, l: 'متوسط التكلفة' },
        { h: '<input class="input num pp-min" data-pp-min="' + esc(x.id) + '" inputmode="decimal" value="' + (m > 0 ? qty(m) : '') + '" placeholder="0" style="width:92px;height:32px" aria-label="حد الطلب">', l: 'حد الطلب' },
        { h: num(x.daily) ? qty(x.daily) : '—', n: true, l: 'متوسط يومي' },
        { h: num(x.lead) ? fmt(x.lead) + ' يوم' : '—', n: true, l: 'مهلة التوريد' },
        { h: low ? tag('تحت الحد', 'bad') : (m > 0 ? tag('تمام', 'ok') : tag('مفيش حد')), l: 'الحالة' }];
    });
    return panel('سجل الصنف', '<div style="padding:12px 14px 0;display:flex;gap:10px;align-items:end;flex-wrap:wrap">' +
      '<label><div class="fl">اختار الصنف</div><select class="input" id="ppItemSel" data-pp-item style="min-width:220px">' + opts + '</select></label>' +
      (it ? '<div class="pp-k">المخزون الحالي ' + qty(it.stock) + ' · متوسط التكلفة ' + money(it.cost) + '</div>' : '') + '</div>' +
      tbl([{ t: 'التاريخ', w: '14%' }, { t: 'المستند', w: '14%' }, { t: 'النوع', w: '10%' }, { t: 'الكمية', w: '11%', n: true },
        { t: 'تكلفة الوحدة', w: '15%', n: true }, { t: 'القيمة', w: '14%', n: true }, { t: 'الرصيد بعد', w: '12%', n: true }],
        mvRows, 'مفيش حركة على الصنف ده لسه.'), '') +
      '<div style="margin-top:14px">' + panel('حدود الطلب',
        tbl([{ t: 'الصنف' }, { t: 'المخزون', n: true }, { t: 'متوسط التكلفة', n: true }, { t: 'حد الطلب' },
          { t: 'متوسط يومي', n: true }, { t: 'مهلة التوريد', n: true }, { t: 'الحالة' }], limRows, 'مفيش أصناف.'),
        '<button type="button" class="btn sm primary" data-pp-act="savemins">احفظ الحدود</button>') + '</div>' +
      '<div style="margin-top:14px">' + note('حد الطلب هو الرصيد اللي تحته الصنف يبقى محتاج طلب. لما الصنف ينزل تحت الحد وكان آخر مورد اتعاملت معاه متأخر (أمر فات موعده أو مستحق عدّى استحقاقه) بيظهر تنبيه فوق، وبزرار واحد تعمل منه أمر شراء.') + '</div>';
  }

  /* ================= النوافذ ================= */
  function df(id, value, hint) {
    try { if (window.QUI && window.QUI.dateField) return window.QUI.dateField(id, { value: value || today(), hint: hint }); } catch (e) {}
    return '<input class="input" id="' + id + '" value="' + esc(value || today()) + '">';
  }
  function bindDf(id) { try { if (window.QUI && window.QUI.bindDate) window.QUI.bindDate(id); } catch (e) {} }
  function dv(id) {
    try { if (window.QUI && window.QUI.dateValue) return window.QUI.dateValue(id); } catch (e) {}
    var el = $(id); return el ? String(el.value || '').slice(0, 10) : null;
  }
  function modal(opts) {
    if (!window.QUI || !window.QUI.modal) { toast('نافذة الإدخال مش متاحة'); return null; }
    return window.QUI.modal(opts);
  }
  function lineRowHTML(D, itemId, q, c, d) {
    var opts = D.items.map(function (x) {
      return '<option value="' + esc(x.id) + '" data-cost="' + num(x.cost) + '"' + (x.id === itemId ? ' selected' : '') + '>' + esc(x.name) + '</option>';
    }).join('');
    return '<div class="pp-line" data-row>' +
      '<label class="pp-lt"><div class="fl">الصنف</div><select class="input pp-it">' + opts + '</select></label>' +
      '<label><div class="fl">الكمية</div><input class="input num pp-qty" inputmode="decimal" value="' + (q == null ? 1 : q) + '"></label>' +
      '<label><div class="fl">سعر الوحدة</div><input class="input num pp-cost" inputmode="decimal" value="' + (c == null ? '' : c) + '"></label>' +
      '<label><div class="fl">خصم %</div><input class="input num pp-disc" inputmode="decimal" value="' + (d == null ? 0 : d) + '"></label>' +
      '<div class="pp-ltot"><div class="fl">الإجمالي</div><b class="pp-ltot-v num">—</b></div>' +
      '<button type="button" class="btn sm ghost pp-del" aria-label="امسح السطر">حذف</button>' +
      '</div>';
  }
  function poModal(opts) {
    opts = opts || {};
    var D = doc(), p = load();
    if (!D.suppliers.length) { toast('ضيف مورد الأول'); return supplierModal(); }
    if (!D.items.length) { toast('ضيف صنف الأول'); return itemModal(); }
    var po = opts.id ? p.pos.filter(function (x) { return x.id === opts.id; })[0] : null;
    var supOpts = D.suppliers.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + ((po && po.supplierId === s.id) || (!po && opts.sup === s.id) ? ' selected' : '') + '>' + esc(s.name) + '</option>';
    }).join('');
    var body = '<div class="pp-form">' +
      '<div class="pp-grid2">' +
      '<label><div class="fl">المورد</div><select class="input" id="ppSup">' + supOpts + '</select></label>' +
      '<div class="pp-dates">' +
      '<label style="flex:1 1 150px"><div class="fl">تاريخ الأمر</div>' + df('ppDate', po ? po.date : today()) + '</label>' +
      '<label style="flex:1 1 150px"><div class="fl">موعد التوريد</div>' + df('ppExp', po ? po.expected : addDays(today(), 7)) + '</label>' +
      '</div></div>' +
      '<div class="fl" style="margin-top:12px">الأصناف</div>' +
      '<div id="ppLines"></div>' +
      '<button type="button" class="btn sm ghost" id="ppAddLine">+ صنف تاني</button>' +
      '<div class="pp-grid3" style="margin-top:12px">' +
      '<label><div class="fl">خصم على الأمر %</div><input class="input num" id="ppDisc" inputmode="decimal" value="' + (po ? num(po.discountPct) : 0) + '"></label>' +
      '<label><div class="fl">ضريبة %</div><input class="input num" id="ppTax" inputmode="decimal" value="' + (po ? num(po.taxPct) : 0) + '"></label>' +
      '<label><div class="fl">ملاحظة</div><input class="input" id="ppNote" value="' + esc(po ? po.note : '') + '" placeholder="اتفاق سعر، مدة توريد…"></label>' +
      '</div>' +
      '<div id="ppTotals" class="pp-note" style="margin-top:12px"></div>' +
      '</div>';
    return modal({
      title: po ? 'تعديل أمر شراء · ' + po.no : 'أمر شراء جديد',
      sub: 'أصناف وكميات وأسعار، وخصم وضريبة على مستوى الأمر — الإجمالي بيتحسب لوحده.',
      okText: po ? 'احفظ التعديل' : 'أنشئ الأمر',
      body: body,
      onMount: function (h, api) {
        var wrap = h.querySelector('#ppLines');
        function recalc() {
          var sub = 0, rows = wrap.querySelectorAll('[data-row]');
          Array.prototype.forEach.call(rows, function (r) {
            var q = num(r.querySelector('.pp-qty').value), c = num(r.querySelector('.pp-cost').value), d = num(r.querySelector('.pp-disc').value);
            var net = q * c * (1 - d / 100);
            sub += net;
            r.querySelector('.pp-ltot-v').textContent = money(net);
          });
          var dp = num(h.querySelector('#ppDisc').value), tp = num(h.querySelector('#ppTax').value);
          var disc = sub * dp / 100, base = sub - disc, tax = base * tp / 100;
          h.querySelector('#ppTotals').innerHTML = 'الإجمالي قبل الخصم <b class="num">' + money(sub) + '</b> · خصم <b class="num">' + money(disc) +
            '</b> · ضريبة <b class="num">' + money(tax) + '</b> · <b class="num">الإجمالي ' + money(base + tax) + '</b>';
        }
        function addRow(itemId, q, c, d) {
          wrap.insertAdjacentHTML('beforeend', lineRowHTML(D, itemId || (D.items[0] || {}).id, q, c, d));
          var row = wrap.lastElementChild;
          var sel = row.querySelector('.pp-it');
          if (c == null) {
            var opt = sel.options[sel.selectedIndex];
            row.querySelector('.pp-cost').value = opt ? num(opt.getAttribute('data-cost')) : '';
          }
          sel.onchange = function () {
            var o = sel.options[sel.selectedIndex];
            row.querySelector('.pp-cost').value = o ? num(o.getAttribute('data-cost')) : '';
            recalc();
          };
          Array.prototype.forEach.call(row.querySelectorAll('input'), function (i) { i.oninput = recalc; });
          row.querySelector('.pp-del').onclick = function () {
            if (wrap.querySelectorAll('[data-row]').length <= 1) { api.msg('الأمر لازم يكون فيه صنف واحد على الأقل', true); return; }
            row.parentNode.removeChild(row); recalc();
          };
          recalc();
        }
        if (po) po.lines.forEach(function (l) { addRow(l.itemId, l.qty, l.cost, l.disc); });
        else if (opts.item) addRow(opts.item, opts.qty || 1, null, 0);
        else addRow(null, 1, null, 0);
        h.querySelector('#ppAddLine').onclick = function () { addRow(null, 1, null, 0); };
        h.querySelector('#ppDisc').oninput = recalc;
        h.querySelector('#ppTax').oninput = recalc;
        bindDf('ppDate'); bindDf('ppExp');
        recalc();
      },
      onOk: function (h, api) {
        var lines = [];
        Array.prototype.forEach.call(h.querySelectorAll('[data-row]'), function (r) {
          lines.push({ itemId: r.querySelector('.pp-it').value, qty: num(r.querySelector('.pp-qty').value),
            cost: num(r.querySelector('.pp-cost').value), disc: num(r.querySelector('.pp-disc').value) });
        });
        var date = dv('ppDate'), exp = dv('ppExp');
        if (!date) return api.msg('تاريخ الأمر مش مفهوم — اكتبه زي: 17 ديسمبر 2026', true), false;
        if (!exp) return api.msg('موعد التوريد مش مفهوم', true), false;
        if (exp < date) return api.msg('موعد التوريد قبل تاريخ الأمر — راجع التاريخين', true), false;
        var payload = { supplierId: h.querySelector('#ppSup').value, date: date, expected: exp, lines: lines,
          discountPct: num(h.querySelector('#ppDisc').value), taxPct: num(h.querySelector('#ppTax').value),
          note: h.querySelector('#ppNote').value };
        var res = po ? updatePO(po.id, payload) : createPO(payload);
        if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
        toast(po ? 'الأمر اتعدل' : 'أمر الشراء اتسجل — ' + res.po.no);
        if (!po) st.po = res.po.id;
        st.tab = 'orders'; paint();
      }
    });
  }
  function receiveModal(poId) {
    var p = load(), po = p.pos.filter(function (x) { return x.id === poId; })[0];
    if (!po) { toast('الأمر مش موجود'); return; }
    var pr = poProgress(po);
    if (pr.remaining <= 0) { toast('الأمر مستلم بالكامل'); return; }
    /* مفتاح عملية واحد لمحاولة الاستلام دي: ثابت عبر إعادة النقر وإعادة المحاولة
       بعد رسالة خطأ داخل نفس النافذة، وبيتجدد مع كل فتح جديد للنافذة */
    var opKey = uid('OP');
    var rows = pr.lines.map(function (l, i) {
      return '<tr><td>' + esc(l.name) + '</td><td class="num">' + qty(l.qty) + '</td><td class="num">' + qty(l.received) + '</td>' +
        '<td class="num">' + qty(l.remaining) + '</td><td class="num">' + money(l.cost) + '</td>' +
        '<td style="width:104px"><input class="input num" data-rq="' + i + '" inputmode="decimal" value="' + (l.remaining || 0) + '"' +
        (l.remaining > 0 ? '' : ' disabled') + '></td></tr>';
    }).join('');
    var body = '<div class="qm-note">الكمية اللي هتتسجل بتدخل المخزون بمتوسط تكلفة مرجّح، وبتتسجل حركة في سجل الصنف.</div>' +
      '<table style="margin-top:10px"><thead><tr><th>الصنف</th><th>مطلوب</th><th>مستلم قبل كده</th><th>متبقي</th><th>تكلفة الوحدة</th><th>استلام دلوقتي</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="pp-grid2" style="margin-top:12px">' +
      '<label><div class="fl">تاريخ الاستلام</div>' + df('ppRcDate', today()) + '</label>' +
      '<label><div class="fl">مصاريف إضافية (شحن/جمارك) — تتحمّل على تكلفة المخزون</div><input class="input num" id="ppRcExtra" inputmode="decimal" value="0"></label>' +
      '</div>' +
      '<label style="display:block;margin-top:10px"><div class="fl">ملاحظة</div><input class="input" id="ppRcNote" placeholder="رقم فاتورة المورد، حالة البضاعة…"></label>' +
      '<div id="ppRcPrev" class="pp-note" style="margin-top:12px"></div>';
    return modal({
      title: 'استلام · ' + po.no,
      sub: esc(supName(po.supplierId)) + ' — استلام كامل أو جزئي، والباقي بيفضل مفتوح على نفس الأمر.',
      okText: 'سجّل الاستلام',
      body: body,
      onMount: function (h, api) {
        var extra = h.querySelector('#ppRcExtra');
        function prev() {
          var sum = 0;
          Array.prototype.forEach.call(h.querySelectorAll('[data-rq]'), function (i) {
            sum += num(i.value) * pr.lines[+i.getAttribute('data-rq')].cost;
          });
          var ex = num(extra.value);
          h.querySelector('#ppRcPrev').innerHTML = 'قيمة الاستلام <b class="num">' + money(sum) + '</b> + مصاريف <b class="num">' + money(ex) +
            '</b> — المصاريف بتتوزع على الأصناف بنسبة قيمتها، وتكلفة المخزون بتبقى التكلفة الحقيقية.';
        }
        Array.prototype.forEach.call(h.querySelectorAll('[data-rq]'), function (i) { i.oninput = prev; });
        extra.oninput = prev;
        bindDf('ppRcDate');
        prev();
      },
      onOk: function (h, api) {
        var lines = [];
        Array.prototype.forEach.call(h.querySelectorAll('[data-rq]'), function (i) {
          var q = num(i.value);
          if (q > 0) lines.push({ itemId: pr.lines[+i.getAttribute('data-rq')].itemId, qty: q });
        });
        if (!lines.length) return api.msg('اكتب كمية استلام في سطر واحد على الأقل', true), false;
        var date = dv('ppRcDate');
        if (!date) return api.msg('تاريخ الاستلام مش مفهوم', true), false;
        var res = receivePO(po.id, { date: date, lines: lines, extras: num(h.querySelector('#ppRcExtra').value), note: h.querySelector('#ppRcNote').value, opKey: opKey });
        if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
        toast(res.duplicate ? 'الاستلام ده مسجل قبل كده — ' + res.receipt.no
          : 'الاستلام اتسجل — ' + res.receipt.no + ' · المخزون اتحدّث');
        st.po = po.id; st.tab = 'receive'; paint();
      }
    });
  }
  function returnModal(opts) {
    opts = opts || {};
    var p = load(), D = doc();
    if (!p.receipts.length) { toast('مفيش استلامات تعمل منها مرتجع'); return; }
    /* مفتاح عملية واحد لمحاولة المرتجع دي: ثابت عبر إعادة النقر وإعادة المحاولة
       بعد رسالة خطأ داخل نفس النافذة، وبيتجدد مع كل فتح جديد للنافذة */
    var opKey = uid('OP');
    function returnable(r) {
      return r.lines.some(function (l) { return num(l.qty) - returnedQty(r.id, l.itemId) > 0.0001; });
    }
    var supOpts = '<option value="">— اختار المورد —</option>' + D.suppliers.map(function (s) {
      return '<option value="' + esc(s.id) + '">' + esc(s.name) + '</option>';
    }).join('');
    var body = '<div class="pp-grid2">' +
      '<label><div class="fl">المورد</div><select class="input" id="ppRtSup">' + supOpts + '</select></label>' +
      '<label><div class="fl">الاستلام اللي بترجع منه</div><select class="input" id="ppRtRc"></select></label>' +
      '</div>' +
      '<div class="fl" style="margin-top:12px">الكميات المرتجعة</div>' +
      '<div id="ppRtLines" class="pp-note">اختار المورد والاستلام الأول.</div>' +
      '<div class="pp-grid2" style="margin-top:12px">' +
      '<label><div class="fl">تاريخ المرتجع</div>' + df('ppRtDate', today()) + '</label>' +
      '<label><div class="fl">السبب</div><input class="input" id="ppRtReason" placeholder="تالف، قريب الانتهاء، فرق كمية…"></label>' +
      '</div>';
    return modal({
      title: 'مرتجع مشتريات',
      sub: 'بيخرج الكمية من المخزون بنفس تكلفة الاستلام، وبيقلل مستحق المورد.',
      okText: 'سجّل المرتجع',
      body: body,
      onMount: function (h, api) {
        var supSel = h.querySelector('#ppRtSup'), rcSel = h.querySelector('#ppRtRc'), host = h.querySelector('#ppRtLines');
        function fillRc() {
          var sid = supSel.value;
          var recs = p.receipts.filter(function (r) { return r.supplierId === sid && returnable(r); });
          rcSel.innerHTML = recs.length ? recs.map(function (r) {
            return '<option value="' + esc(r.id) + '">' + esc(r.no) + ' — ' + esc(arD(r.date)) + '</option>';
          }).join('') : '<option value="">مفيش استلامات فيها كمية قابلة للارتجاع</option>';
          fillLines();
        }
        function fillLines() {
          var rc = p.receipts.filter(function (r) { return r.id === rcSel.value; })[0];
          if (!rc) { host.innerHTML = 'اختار المورد والاستلام الأول.'; return; }
          host.innerHTML = '<table><thead><tr><th>الصنف</th><th>كمية الاستلام</th><th>مرتجع قبل كده</th><th>متاح</th><th>الكمية المرتجعة</th></tr></thead><tbody>' +
            rc.lines.map(function (l, i) {
              var left = r2(num(l.qty) - returnedQty(rc.id, l.itemId));
              return '<tr><td>' + esc(l.name) + '</td><td class="num">' + qty(l.qty) + '</td><td class="num">' + qty(returnedQty(rc.id, l.itemId)) +
                '</td><td class="num">' + qty(left) + '</td><td style="width:104px"><input class="input num" data-rtq="' + i + '" inputmode="decimal" value="0"' +
                (left > 0 ? '' : ' disabled') + '></td></tr>';
            }).join('') + '</tbody></table>';
        }
        supSel.onchange = fillRc; rcSel.onchange = fillLines;
        bindDf('ppRtDate');
        var preset = opts.id ? p.receipts.filter(function (x) { return x.id === opts.id; })[0] : null;
        if (preset) { supSel.value = preset.supplierId; fillRc(); rcSel.value = preset.id; fillLines(); }
        else if (opts.sup) { supSel.value = opts.sup; fillRc(); }
        else fillRc();
      },
      onOk: function (h, api) {
        var rcId = h.querySelector('#ppRtRc').value;
        if (!rcId) return api.msg('اختار الاستلام', true), false;
        var rc = p.receipts.filter(function (r) { return r.id === rcId; })[0];
        var lines = [];
        Array.prototype.forEach.call(h.querySelectorAll('[data-rtq]'), function (i) {
          var q = num(i.value);
          if (q > 0) lines.push({ itemId: rc.lines[+i.getAttribute('data-rtq')].itemId, qty: q });
        });
        if (!lines.length) return api.msg('اكتب كمية مرتجعة في سطر واحد على الأقل', true), false;
        var date = dv('ppRtDate');
        if (!date) return api.msg('تاريخ المرتجع مش مفهوم', true), false;
        var res = createReturn({ receiptId: rcId, lines: lines, date: date, reason: h.querySelector('#ppRtReason').value, opKey: opKey });
        if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
        toast(res.duplicate ? 'المرتجع ده مسجل قبل كده — ' + res.ret.no
          : res.pending ? (res.msg || ('المرتجع ' + res.ret.no + ' pending — راجعه يدويًا'))
          : 'المرتجع اتسجل — ' + res.ret.no);
        st.tab = 'returns'; paint();
      }
    });
  }
  function payModal(sid) {
    var D = doc();
    if (!D.suppliers.length) { toast('ضيف مورد الأول'); return supplierModal(); }
    var supOpts = D.suppliers.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === sid ? ' selected' : '') + '>' + esc(s.name) + ' — مستحق ' + money(payableOf(s.id)) + '</option>';
    }).join('');
    var body = '<div class="pp-grid2">' +
      '<label><div class="fl">المورد</div><select class="input" id="ppPaySup">' + supOpts + '</select></label>' +
      '<label><div class="fl">المبلغ</div><input class="input num" id="ppPayAmt" inputmode="decimal" placeholder="0"></label>' +
      '</div><div class="pp-grid3" style="margin-top:12px">' +
      '<label><div class="fl">التاريخ</div>' + df('ppPayDate', today()) + '</label>' +
      '<label><div class="fl">الطريقة</div><select class="input" id="ppPayMethod">' +
      ['نقدي', 'تحويل بنكي', 'شيك', 'محفظة إلكترونية'].map(function (m) { return '<option>' + m + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">ملاحظة</div><input class="input" id="ppPayNote" placeholder="رقم التحويل…"></label>' +
      '</div>' +
      '<div class="pp-note" id="ppPaySplit" style="margin-top:12px">الدفعة بتتخصم من أقدم مستحق أول (FIFO)، وبيفضل الباقي دفعة مقدمة عند المورد.</div>';
    var attemptKey = 'ppui-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1679616).toString(36);
    var confirmArmed = '';
    return modal({
      title: 'تسجيل دفعة لمورد', sub: 'بتقلل المستحق وبتخرج من حساب وسيلتها في الخزنة مرة واحدة.', okText: 'سجّل الدفعة', body: body,
      onMount: function (h) {
        bindDf('ppPayDate');
        /* تقسيم حي قبل التسجيل: مستحق 150 ودفعة 200 = 150 سداد + 50 مقدمة،
           مش «الدفعة كلها مقدمة». بيقرا نفس payableOf الموحد. */
        function split() {
          var box = h.querySelector('#ppPaySplit'); if (!box) return;
          var amt = num(h.querySelector('#ppPayAmt').value);
          var due = payableOf(h.querySelector('#ppPaySup').value);
          if (!(amt > 0)) {
            box.textContent = 'المستحق الحالي ' + money(due) + ' — الدفعة بتتخصم من أقدم مستحق أول (FIFO)، والزيادة بس بتبقى دفعة مقدمة.';
            return;
          }
          var settled = Math.min(amt, due), adv = Math.max(0, amt - due);
          box.textContent = 'تقسيم الدفعة: ' + money(settled) + ' سداد مستحق' +
            (adv > 0.004 ? ' + ' + money(adv) + ' دفعة مقدمة عند المورد' : '، ومفيش مقدمة') +
            ' (المستحق الحالي ' + money(due) + ').';
        }
        h.querySelector('#ppPayAmt').oninput = split;
        h.querySelector('#ppPaySup').onchange = split;
        split();
      },
      onOk: function (h, api) {
        var date = dv('ppPayDate');
        if (!date) return api.msg('التاريخ مش مفهوم', true), false;
        var payload = { supplierId: h.querySelector('#ppPaySup').value, amount: num(h.querySelector('#ppPayAmt').value),
          date: date, method: h.querySelector('#ppPayMethod').value, note: h.querySelector('#ppPayNote').value };
        var sig = [payload.supplierId, payload.amount, payload.date, payload.method, payload.note].join('|');
        var res = addPayment(Object.assign({}, payload,
          confirmArmed === sig ? { confirmNew: true } : {}));
        if (!res.ok && res.needConfirm) {
          confirmArmed = sig;
          return api.msg(res.msg + ' اضغط «سجّل الدفعة» مرة كمان للتأكيد كقسط جديد.', true), false;
        }
        if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
        toast(res.duplicate ? 'دي نفس محاولة الدفعة — ما اتسجلش مبلغ تاني' : 'الدفعة اتسجلت وخرجت من الخزنة مرة واحدة');
        paint();
      }
    });
  }
  function itemModal() {
    var body = '<div class="pp-grid2">' +
      '<label><div class="fl">اسم الصنف</div><input class="input" id="ppItName" placeholder="لبن 1 لتر"></label>' +
      '<label><div class="fl">التصنيف</div><input class="input" id="ppItCat" value="مشتريات"></label>' +
      '</div><div class="pp-grid3" style="margin-top:12px">' +
      '<label><div class="fl">تكلفة الوحدة</div><input class="input num" id="ppItCost" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">سعر البيع</div><input class="input num" id="ppItPrice" inputmode="decimal" placeholder="اختياري"></label>' +
      '<label><div class="fl">الرصيد الافتتاحي</div><input class="input num" id="ppItStock" inputmode="decimal" value="0"></label>' +
      '</div><div class="pp-grid3" style="margin-top:12px">' +
      '<label><div class="fl">متوسط البيع اليومي</div><input class="input num" id="ppItDaily" inputmode="decimal" value="0"></label>' +
      '<label><div class="fl">مهلة التوريد (يوم)</div><input class="input num" id="ppItLead" inputmode="numeric" value="7"></label>' +
      '<label><div class="fl">حد الطلب</div><input class="input num" id="ppItMin" inputmode="decimal" placeholder="0"></label>' +
      '</div>' +
      '<div class="pp-note" style="margin-top:12px">حد الطلب بيستخدم في تنبيه «صنف تحت الحد وله مورد متأخر». لو سايبه فاضي مفيش تنبيه للصنف.</div>';
    return modal({
      title: 'صنف جديد', sub: 'بيتسجل في مخزون التطبيق وبيبقى متاح في أوامر الشراء.', okText: 'أضف الصنف', body: body,
      onOk: function (h, api) {
        var res = addItem({ name: h.querySelector('#ppItName').value, cat: h.querySelector('#ppItCat').value,
          cost: num(h.querySelector('#ppItCost').value), price: num(h.querySelector('#ppItPrice').value),
          stock: num(h.querySelector('#ppItStock').value), daily: num(h.querySelector('#ppItDaily').value),
          lead: num(h.querySelector('#ppItLead').value), min: num(h.querySelector('#ppItMin').value) });
        if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
        toast('الصنف اتضاف');
        paint();
      }
    });
  }
  function supplierModal() {
    var body = '<div class="pp-grid2">' +
      '<label><div class="fl">اسم المورد</div><input class="input" id="ppSupName" placeholder="شركة النيل للتوزيع"></label>' +
      '<label><div class="fl">مهلة التوريد (يوم)</div><input class="input num" id="ppSupLead" inputmode="numeric" value="7"></label>' +
      '</div><div class="pp-grid3" style="margin-top:12px">' +
      '<label><div class="fl">مدة الائتمان (يوم)</div><input class="input num" id="ppSupCredit" inputmode="numeric" value="30"></label>' +
      '<label><div class="fl">رصيد افتتاحي</div><input class="input num" id="ppSupOpen" inputmode="decimal" value="0"></label>' +
      '<div></div></div>' +
      '<div class="pp-note" style="margin-top:12px">مدة الائتمان بتحدد تاريخ استحقاق كل استلام، ومنها بتتحسب أعمار الديون (30/60/90+).</div>';
    return modal({
      title: 'مورد جديد', sub: 'بيتسجل في ملف الموردين، والمستحقات بتتحسب عليه.', okText: 'أضف المورد', body: body,
      onOk: function (h, api) {
        var res = addSupplier({ name: h.querySelector('#ppSupName').value, lead: num(h.querySelector('#ppSupLead').value),
          credit: num(h.querySelector('#ppSupCredit').value), opening: num(h.querySelector('#ppSupOpen').value) });
        if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
        toast('المورد اتضاف');
        paint();
      }
    });
  }
  function cancelModal(id) {
    var p = load(), po = p.pos.filter(function (x) { return x.id === id; })[0];
    if (!po) return;
    return modal({
      title: 'إلغاء أمر ' + po.no, sub: 'الإلغاء بيتسجل بسبب مكتوب في سجل التغييرات.',
      okText: 'الغي الأمر', body: '<label><div class="fl">سبب الإلغاء</div><input class="input" id="ppWhy" placeholder="المورد اعتذر، السعر اتغير…"></label>',
      onOk: function (h, api) {
        var res = cancelPO(id, h.querySelector('#ppWhy').value);
        if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
        toast('الأمر اتلغى');
        paint();
      }
    });
  }

  function setCredit(sid, days) {
    var g = guard('purchase', 'تعديل مدة الائتمان'); if (!g.ok) return g;
    if (!supOf(sid)) return { ok: false, msg: 'المورد مش موجود' };
    var p = load();
    p.credit[sid] = Math.max(0, num(days));
    if (!save(p)) return { ok: false, msg: 'الحفظ فشل' };
    return { ok: true, days: p.credit[sid] };
  }

  /* ================= الستايل (pp- بس، مفيش أي تعارض مع كلاسات التطبيق) ================= */
  var CSS = '' +
    '.pp-note{font-size:11.5px;color:var(--text-2,var(--muted));line-height:1.85;background:var(--surface-2,rgba(255,255,255,.03));border:1px solid var(--line,var(--border));border-radius:8px;padding:9px 11px}' +
    '.pp-note.bad{color:var(--danger-text,var(--red));border-color:rgba(242,109,109,.35)}' +
    '.pp-k{font-size:11.5px;color:var(--text-3,var(--dim));line-height:1.7;margin-top:3px}' +
    '.pp-alert{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line,var(--border))}' +
    '.pp-alert:last-child{border-bottom:0}' +
    '.pp-2{display:grid;grid-template-columns:1.6fr 1fr;gap:14px;align-items:start}' +
    '.pp-grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}' +
    '.pp-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:12px}' +
    '.pp-dates{display:flex;gap:10px;flex-wrap:wrap}' +
    '.pp-line{display:grid;grid-template-columns:2.1fr .8fr 1fr .7fr 92px 58px;gap:8px;align-items:end;margin-bottom:8px}' +
    '.pp-line .pp-del{height:32px}' +
    '.pp-ltot{font-size:12.5px;font-weight:700;white-space:nowrap;padding-bottom:9px}' +
    '.pp-ltot .fl{margin-bottom:2px}' +
    '.pp-min{text-align:center}' +
    '.pp-acts{display:flex;gap:6px;flex-wrap:wrap}' +
    '.pp-wrap{white-space:normal!important;overflow:visible!important;word-break:break-word;line-height:1.7}' +
    '@media (max-width:1180px){.pp-2{grid-template-columns:1fr}.pp-grid3{grid-template-columns:1fr 1fr}}' +
    '@media (max-width:760px){.pp-grid2,.pp-grid3{grid-template-columns:1fr}}' +
    '@media (max-width:600px){' +
    '.pp-line{grid-template-columns:1fr 1fr}' +
    '.pp-line .pp-lt{grid-column:1/-1}' +
    '.pp-line .pp-del{justify-self:start}' +
    '.pp-alert{flex-direction:column;align-items:stretch;gap:8px}' +
    '.pp-ltot{padding-bottom:0}' +
    '}';
  function injectCSS() {
    if ($('ppStyle')) return;
    var s = document.createElement('style');
    s.id = 'ppStyle';
    s.appendChild(document.createTextNode(CSS));
    (document.head || document.documentElement).appendChild(s);
  }

  /* ================= التركيب في التطبيق ================= */
  var ICON = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M3 6h2l2.2 10.4A2 2 0 0 0 9.2 18h8.4a2 2 0 0 0 2-1.6L21 9H6"/><circle cx="9.5" cy="20.5" r="1.2"/><circle cx="17.5" cy="20.5" r="1.2"/></svg>';
  function groupBodyFor(sel) {
    var host = $('navList'); if (!host) return null;
    var anchor = host.querySelector(sel);
    if (!anchor) return null;
    return anchor.closest ? anchor.closest('.side-gbody') : null;
  }
  function registerNav() {
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, { label: 'مشتريات برو', aliases: ['المشتريات', 'المشتريات المتقدمة', 'أوامر الشراء', 'مستحقات الموردين'], group: 'الشغل اليومي', icon: 'orders', render: function () { paint(); } });
      }
    } catch (e) {}
  }
  function markNav() {
    var host = $('navList'); if (!host) return;
    var mine = host.querySelector('[data-go="' + ROUTE + '"]');
    if (!mine) return;
    var on = st.mounted;
    mine.classList.toggle('active', on);
  }
  function setCrumb() {
    var c = $('crumb');
    if (c) c.innerHTML = '<span>قرار</span> / <b>مشتريات برو</b>';
  }
  function closeSide() { try { if (window.__sideClose) window.__sideClose(); } catch (e) {} }

  function paint() {
    var v = $('view');
    if (!v) return;
    var y = 0;
    try { y = window.scrollY || 0; } catch (e) {}
    v.innerHTML = render();
    st.mounted = true;
    markNav();
    setCrumb();
    try { window.scrollTo(0, y); } catch (e) {}
  }
  function show(tab) {
    if (!canSee()) { toast('مشتريات برو محتاجة صلاحية اعتماد فواتير الموردين'); return; }
    if (tab && tab !== st.tab) { st.tab = tab; st.po = null; st.supplier = null; }
    closeSide();
    paint();
  }
  function handle(act, el) {
    var d = el ? el.dataset || {} : {};
    if (act === 'tab') { st.tab = el.getAttribute('data-v'); st.po = null; st.supplier = null; paint(); return; }
    if (act === 'filter') { st.filter = el.getAttribute('data-v'); paint(); return; }
    if (act === 'openpo') { st.po = d.id; st.tab = 'orders'; paint(); return; }
    if (act === 'backpo') { st.po = null; paint(); return; }
    if (act === 'receive') { receiveModal(d.id); return; }
    if (act === 'editpo') { poModal({ id: d.id }); return; }
    if (act === 'sendpo') {
      var r = sendPO(d.id);
      toast(r.ok ? 'الأمر اتبعت للمورد' : (r.msg || 'ماحصلش'));
      if (r.ok) paint();
      return;
    }
    if (act === 'cancelpo') { cancelModal(d.id); return; }
    if (act === 'newpo') { poModal({ item: d.item, sup: d.sup, qty: num(d.qty) }); return; }
    if (act === 'newreturn') { returnModal({ id: d.id, sup: d.sup }); return; }
    if (act === 'newitem') { itemModal(); return; }
    if (act === 'newsupplier') { supplierModal(); return; }
    if (act === 'pay') { payModal(d.id); return; }
    if (act === 'resumepending') {
      var pno = d.no || (el.getAttribute ? el.getAttribute('data-no') : '');
      var ps = pendingStockDocs().filter(function (x) { return x.no === pno; })[0];
      if (!ps) { toast('المستند ' + pno + ' مش معلّق دلوقتي — ما اتعملش أي أثر'); paint(); return; }
      modal({
        title: 'استكمال مستند معلّق · ' + ps.no,
        sub: ps.kind + ' — ' + ps.supplierName,
        okText: 'استكمل مرة واحدة',
        body: '<div class="pp-note">' + esc(ps.confirmText) + '</div>' +
          '<div class="pp-note" style="margin-top:10px">' + esc(ps.summary) + '</div>',
        onOk: function (h, api) {
          var res = resumePendingStockDoc(ps.no);
          if (!res.ok) return api.msg(res.msg || 'ماحصلش', true), false;
          toast(res.msg);
          paint();
        }
      });
      return;
    }
    if (act === 'stmt') { st.supplier = d.id; st.tab = 'payables'; paint(); return; }
    if (act === 'backstmt') { st.supplier = null; paint(); return; }
    if (act === 'savecredit') {
      var el2 = $('ppCredit');
      var r2c = setCredit(d.id, el2 ? num(el2.value) : 0);
      toast(r2c.ok ? 'مدة الائتمان اتحفظت' : (r2c.msg || 'ماحصلش'));
      if (r2c.ok) paint();
      return;
    }
    if (act === 'savemins') {
      var inputs = document.querySelectorAll('[data-pp-min]'), bad = 0, done = 0;
      Array.prototype.forEach.call(inputs, function (i) {
        var res = setMin(i.getAttribute('data-pp-min'), num(i.value));
        if (!res.ok) bad++; else done++;
      });
      toast(bad ? 'في ' + bad + ' حد ماحفظش' : 'حدود الطلب اتحفظت (' + done + ')');
      if (!bad) paint();
      return;
    }
  }
  function wire() {
    if (wire.done) return;
    wire.done = true;
    document.addEventListener('click', function (ev) {
      var t = ev.target;
      if (!t || !t.closest) return;
      var nav = t.closest('[data-pp-nav]');
      if (nav) { show(st.tab); return; }
      var el = t.closest('[data-pp-act]');
      if (!el) return;
      ev.preventDefault();
      handle(el.getAttribute('data-pp-act'), el);
    });
    document.addEventListener('change', function (ev) {
      var t = ev.target;
      if (t && t.hasAttribute && t.hasAttribute('data-pp-item')) { st.item = t.value; paint(); }
    });
    document.addEventListener('keydown', function (ev) {
      var t = ev.target;
      if (ev.key === 'Enter' && t && t.hasAttribute && t.hasAttribute('data-pp-nav')) { show(st.tab); }
    });
  }
  function wrapGo() {
    var api = window.__qarar2;
    if (!api || typeof api.go !== 'function' || api.__ppWrapped) return !!api;
    var orig = api.go;
    api.go = function (route) {
      if (String(route).indexOf(ROUTE) === 0) {
        var tab = String(route).split(':')[1];
        show(tab || st.tab);
        return;
      }
      return orig.apply(this, arguments);
    };
    api.__ppWrapped = true;
    return true;
  }
  function boot() {
    injectCSS();
    wire();
    wrapGo();
    var tries = 0;
    (function tick() {
      injectCSS();
      registerNav();
      if (tries++ < 40) setTimeout(tick, 250);
    })();
  }

  /* ================= الواجهة البرمجية ================= */
  window.QPurchasePro = {
    ROUTE: ROUTE, TABS: TABS, render: render, show: show, paint: paint,
    load: load, save: save, doc: doc,
    createPO: createPO, updatePO: updatePO, sendPO: sendPO, cancelPO: cancelPO,
    receivePO: receivePO, createReturn: createReturn, addPayment: addPayment,
    pendingStockDocs: pendingStockDocs, resumePendingStockDoc: resumePendingStockDoc,
    setMin: setMin, setCredit: setCredit, addItem: addItem, addSupplier: addSupplier,
    poTotals: poTotals, poProgress: poProgress, poLines: poLines, receiptPayable: receiptPayable,
    returnedQty: returnedQty, dues: dues, payableOf: payableOf, netOf: netOf, advanceOf: advanceOf,
    totalAdvance: totalAdvance, overdueOf: overdueOf,
    agingOf: agingOf, agingAll: agingAll, priceBoard: priceBoard, alerts: alerts,
    lateSuppliers: lateSuppliers, lowItems: lowItems, itemMoves: itemMoves, minOf: minOf,
    lastSupplierOf: lastSupplierOf, totalPayable: totalPayable, totalOverdue: totalOverdue,
    openPOs: openPOs, openPOValue: openPOValue, creditDays: creditDays, itemOf: itemOf, supOf: supOf
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
