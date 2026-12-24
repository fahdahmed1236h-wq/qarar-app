/* QARAR — ذكاء وتقارير (QPowerInsights) — محلي بالكامل، بدون نشر/إرسال.
   المبيعات من QD.salesRows إن توفرت وإلا من orders مباشرة (المصدر مذكور دايمًا).
   الهامش بيتحسب بس على الصفوف اللي تكلفتها معروفة — مفيش رقم مخترع.
   أداء الموردين من سجلات شراء فعلية فقط، وغيابها = «بيانات غير كافية»
   (مش بنستخدم rating/otif الجاهزة لأنها ممكن تكون تجريبية).
   المرتجعات/الضمان/الإصلاح والتوصيل والموافقات والميزانيات والأهداف
   سجلات محلية في qarar.powerInsights.v1. الخط الزمني بيجمع QStaff.audit + المحلي.
   العقد: window.QPowerInsights، module.exports في Node، _setStorage للاختبار.
   تبديل الحساب (حدث qarar:account على window): بيصفّر فورًا إجابة المساعد
   والفلاش في الذاكرة، ويمسح الشاشة المفتوحة ويعيد رسمها من حساب B —
   بلا أي كتابة في مخزن B أثناء التصفير. */
(function (root) { 'use strict';
  var KEY = 'qarar.powerInsights.v1';
  var CASE_TYPES = { return: 'مرتجع', warranty: 'ضمان', repair: 'تذكرة إصلاح' };
  var CASE_STATUSES = { open: 'مفتوحة', in_progress: 'جارية', resolved: 'اتحلت', closed: 'مقفولة', rejected: 'مرفوضة' };
  var DELIVERY_STATUSES = { pending: 'في الانتظار', preparing: 'بيتجهز', out_for_delivery: 'خرج للتوصيل', delivered: 'اتسلم', failed: 'فشل التسليم', cancelled: 'ملغي' };
  var DELIVERY_FLOW = { pending: ['preparing', 'out_for_delivery', 'cancelled'], preparing: ['out_for_delivery', 'cancelled'], out_for_delivery: ['delivered', 'failed'], failed: ['out_for_delivery', 'cancelled'], delivered: [], cancelled: [] };
  var APPROVAL_ROLES = ['مشرف', 'مدير', 'مالك'];
  var FEATURES = [ { title: 'تقرير موحد مبيعات/هامش/أصناف من QD.salesRows أو orders مع ذكر المصدر وتغطية التكلفة', status: 'شغالة محليًا', screen: 'power-insights' }, { title: 'أداء موردين محسوب من سجلات شراء فعلية (التزام موعد/اكتمال كمية) أو «بيانات غير كافية» صراحة', status: 'شغالة محليًا', screen: 'power-insights' }, { title: 'شرائح عملاء RFM (حداثة/تكرار/قيمة) محسوبة من صفوف البيع نفسها', status: 'شغالة محليًا', screen: 'power-insights' }, { title: 'سجلات محلية للمرتجعات والضمان وتذاكر الإصلاح والتوصيل بحالات وانتقالات مضبوطة', status: 'شغالة محليًا', screen: 'power-insights' }, { title: 'موافقات شراء متعددة المستويات بالتسلسل + ميزانيات شهرية بتحذير تجاوز + أهداف بتقدم محسوب', status: 'شغالة محليًا', screen: 'power-insights' }, { title: 'خط زمني تدقيق (QStaff + محلي)، مدرب جودة بيانات، تنبيهات مجمعة بدون تكرار، ومساعد أسئلة عربي/إنجليزي بإجابة محسوبة ومصدرها', status: 'شغالة محليًا', screen: 'power-insights' } ];
  /* ---------- تخزين ---------- */
  var storageOverride = null, mem = {};
  function storage() { if (storageOverride) return storageOverride;
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) {}
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  }
  function _setStorage(shim) {
    if (shim === null || shim === undefined) { storageOverride = null; return { ok: true }; }
    if (!shim || typeof shim.getItem !== 'function' || typeof shim.setItem !== 'function' || typeof shim.removeItem !== 'function') return { ok: false, msg: 'التخزين البديل لازم يكون فيه getItem/setItem/removeItem' };
    storageOverride = shim; return { ok: true };
  }
  function _reset() { try { storage().removeItem(KEY); } catch (e) {} return { ok: true }; }
  function blank() { return { v: 1, cases: [], deliveries: [], approvals: [], budgets: [], goals: [], audit: [] }; }
  function load() { try { var s = JSON.parse(storage().getItem(KEY) || 'null'), b = blank();
      if (!s || typeof s !== 'object') return b;
      Object.keys(b).forEach(function (k) { if (s[k] !== undefined) b[k] = s[k]; });
      ['cases', 'deliveries', 'approvals', 'budgets', 'goals', 'audit'].forEach(function (k) { if (!Array.isArray(b[k])) b[k] = [];
      });
      return b;
    } catch (e) { return blank(); }
  }
  function save(s) { try { storage().setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; } }
  /* ---------- أدوات ---------- */
  function err(msg) { return { ok: false, msg: msg }; }
  function str(v) { return v == null ? '' : String(v).trim(); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function hasNum(v) { return v != null && v !== '' && isFinite(Number(v)); }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>\"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid(p) { return p + '-' + Date.now().toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 1679616).toString(36).toUpperCase();
  }
  function dayOf(v) { var d = str(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }
  function dayNum(d) { var p = d.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function daysBetween(a, b) { return (a && b) ? Math.round(dayNum(b) - dayNum(a)) : null; }
  function nowDate(opts) { var n = opts && opts.now ? new Date(opts.now) : new Date();
    return isNaN(n) ? new Date() : n;
  }
  function today(opts) { if (opts && dayOf(opts.today)) return dayOf(opts.today);
    var n = nowDate(opts);
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
  }
  function nowISO(opts) { return nowDate(opts).toISOString(); }
  function money(n) { return r2(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function logLocal(s, action, detail, opts) {
    s.audit.push({ id: uid('PIA'), at: nowISO(opts), actor: str(opts && opts.by) || 'owner', action: action, detail: detail || '' });
    if (s.audit.length > 500) s.audit = s.audit.slice(s.audit.length - 500);
  }
  /* ---------- مصدر البيانات ---------- */
  function getData(opts) { opts = opts || {};
    if (opts.data && typeof opts.data === 'object') return opts.data;
    if (opts.D && typeof opts.D === 'object') return opts.D;
    try { if (root.QD && root.QD.load) return root.QD.load() || {}; } catch (e) {}
    return {};
  }
  function normOrder(o) { o = o || {};
    var lines = arr(o.lines).length ? arr(o.lines) : (arr(o.items).length && typeof o.items[0] === 'object' ? o.items : null);
    var normLines = lines ? lines.map(function (l) { l = l || {};
      var qty = num(l.qty != null ? l.qty : l.quantity);
      var total = hasNum(l.total) ? num(l.total) : hasNum(l.amount) ? num(l.amount) : hasNum(l.price) ? num(l.price) * qty : hasNum(l.unitPrice) ? num(l.unitPrice) * qty : 0;
      var cost = hasNum(l.cost) ? num(l.cost) : hasNum(l.unitCost) ? num(l.unitCost) * qty : null;
      return { itemId: str(l.itemId || l.sku || l.code), name: str(l.name || l.label || l.item), qty: qty, total: r2(total), cost: cost == null ? null : r2(cost), linked: l.linked };
    }) : null;
    var lineTotal = normLines ? normLines.reduce(function (a, l) { return a + l.total; }, 0) : 0;
    var lineCostKnown = !!normLines && normLines.length > 0 && normLines.every(function (l) { return l.cost != null; });
    var lineCost = normLines ? normLines.reduce(function (a, l) { return a + num(l.cost); }, 0) : 0;
    var total = hasNum(o.total) ? num(o.total) : lineTotal;
    var paid = num(o.paid);
    return { id: str(o.id), src: 'order', date: dayOf(o.date || o.at), customer: str(o.customer && typeof o.customer === 'object' ? o.customer.name : o.customer), customerId: str(o.customerId || (o.customer && typeof o.customer === 'object' ? o.customer.id : '')), item: str(o.item), itemId: str(o.itemId || o.sku), qty: hasNum(o.qty) ? num(o.qty) : normLines ? normLines.reduce(function (a, l) { return a + l.qty; }, 0) : 0, total: r2(total), cost: hasNum(o.cost) ? r2(o.cost) : r2(lineCost), costKnown: hasNum(o.cost) || lineCostKnown, due: hasNum(o.due) ? r2(o.due) : (str(o.status) === 'مدفوع' || str(o.status) === 'paid' ? 0 : r2(Math.max(0, total - paid))), status: str(o.status), lines: normLines || [] };
  }
  var CANCELLED = { 'ملغية': 1, 'ملغي': 1, cancelled: 1, canceled: 1 };
  function getRows(opts, D) { opts = opts || {}; D = D || getData(opts);
    if (Array.isArray(opts.rows)) return { rows: opts.rows, source: 'rows (ممررة للاختبار/الاستدعاء)' };
    try { if (root.QD && typeof root.QD.salesRows === 'function') { var r = root.QD.salesRows(D);
        if (Array.isArray(r)) return { rows: r, source: 'QD.salesRows' };
      }
    } catch (e) {}
    return { rows: arr(D.orders).filter(function (o) { return o && !CANCELLED[str(o.status)]; }).map(normOrder), source: 'orders (QD.salesRows غير متاحة)' };
  }
  /* بوابة كفاية البيانات: «مفيش مشاكل جودة/تنبيهات» ما تتقالش إلا لو فيه أصناف ومبيعات اتفحصت فعلًا.
     بنمرر صفوف البيع اللي الشاشة حسبتها صراحة — مفيش مصدر تاني ولا إعادة حساب. */
  function gateOf(opts, D, rows, purpose) {
    opts = opts || {}; D = D || {};
    try {
      if (root.QDataGate) return root.QDataGate.evaluate(
        { items: arr(D.items), suppliers: arr(D.suppliers), salesRows: rows || [],
          demo: D.demo === true, corrupt: D.corrupt === true },
        { today: opts.today || opts.now, purpose: purpose || 'quality' });
    } catch (e) {}
    var ok = arr(D.items).length > 0 && (rows || []).length > 0;
    return { level: ok ? 'usable' : 'insufficient', canJudge: ok, canRecommend: false, missing: [],
      headline: 'البيانات الحالية مش كفاية لحكم موثوق', detail: '',
      nextStep: 'سجّل أصناف ومبيعات الأول عشان الجودة تتفحص فعلًا.' };
  }
  function inPeriod(row, opts) { var d = dayOf(row.date);
    if (opts.month) return d.slice(0, 7) === str(opts.month).slice(0, 7);
    if (opts.from && (!d || d < dayOf(opts.from))) return false;
    if (opts.to && (!d || d > dayOf(opts.to))) return false;
    return true;
  }
  /* ---------- تقرير موحد ---------- */
  function report(opts) { opts = opts || {};
    var D = getData(opts), got = getRows(opts, D);
    var rows = got.rows.filter(function (r) { return r && inPeriod(r, opts); });
    var t = { orders: rows.length, revenue: 0, qty: 0, due: 0, costKnownRevenue: 0, cost: 0, unknownCostRows: 0, margin: null, marginPct: null, costCoveragePct: 0, avgOrder: 0 };
    var items = {}, months = {}, customers = {}; rows.forEach(function (r) { var total = num(r.total); t.revenue += total; t.qty += num(r.qty); t.due += num(r.due);
      if (r.costKnown) { t.costKnownRevenue += total; t.cost += num(r.cost); } else t.unknownCostRows++;
      var m = dayOf(r.date).slice(0, 7) || 'بدون تاريخ';
      months[m] = months[m] || { month: m, orders: 0, revenue: 0 }; months[m].orders++; months[m].revenue += total;
      var cust = str(r.customer) || 'بدون عميل';
      customers[cust] = customers[cust] || { customer: cust, orders: 0, revenue: 0, due: 0 };
      customers[cust].orders++; customers[cust].revenue += total; customers[cust].due += num(r.due);
      var lines = arr(r.lines).length ? r.lines : [{ itemId: r.itemId, name: r.item, qty: r.qty, total: total, cost: r.costKnown ? num(r.cost) : null }];
      lines.forEach(function (l) { var name = str(l.name) || str(l.itemId) || 'صنف غير مسمى';
        var key = name; /* التجميع بالاسم عشان السطر غير المربوط ما ينفصلش عن صنفه */
        var it = items[key] = items[key] || { itemId: str(l.itemId), name: name, qty: 0, revenue: 0, knownRevenue: 0, cost: 0, unknownCostLines: 0, margin: null, marginPct: null, sharePct: 0 };
        if (!it.itemId && str(l.itemId)) it.itemId = str(l.itemId);
        it.qty += num(l.qty); it.revenue += num(l.total);
        if (l.cost == null) it.unknownCostLines++;
        else { it.knownRevenue += num(l.total); it.cost += num(l.cost); }
      });
    });
    t.revenue = r2(t.revenue); t.cost = r2(t.cost); t.costKnownRevenue = r2(t.costKnownRevenue); t.due = r2(t.due); t.qty = r2(t.qty); t.avgOrder = t.orders ? r2(t.revenue / t.orders) : 0;
    t.costCoveragePct = t.revenue ? r2(t.costKnownRevenue / t.revenue * 100) : 0;
    if (t.costKnownRevenue > 0) { t.margin = r2(t.costKnownRevenue - t.cost); t.marginPct = r2(t.margin / t.costKnownRevenue * 100);
    }
    var byItem = Object.keys(items).map(function (k) { var it = items[k];
      it.revenue = r2(it.revenue); it.cost = r2(it.cost); it.knownRevenue = r2(it.knownRevenue); it.qty = r2(it.qty);
      it.sharePct = t.revenue ? r2(it.revenue / t.revenue * 100) : 0;
      if (it.knownRevenue > 0) { it.margin = r2(it.knownRevenue - it.cost); it.marginPct = r2(it.margin / it.knownRevenue * 100); }
      return it;
    }).sort(function (a, b) { return b.revenue - a.revenue; });
    return { ok: true, source: got.source, rows: rows.length, period: { from: dayOf(opts.from), to: dayOf(opts.to), month: str(opts.month).slice(0, 7) }, totals: t, byItem: byItem, byMonth: Object.keys(months).sort().map(function (k) { months[k].revenue = r2(months[k].revenue); return months[k];
      }), topCustomers: Object.keys(customers).map(function (k) {
        customers[k].revenue = r2(customers[k].revenue); customers[k].due = r2(customers[k].due); return customers[k];
      }).sort(function (a, b) { return b.revenue - a.revenue; }).slice(0, 10), note: t.unknownCostRows ? 'الهامش محسوب على ' + t.costCoveragePct + '% من الإيراد اللي تكلفته معروفة بس؛ ' + t.unknownCostRows + ' صف تكلفته ناقصة ومش داخلة في الهامش.' : 'التكلفة معروفة لكل الصفوف.' };
  }
  /* ---------- أداء الموردين ---------- */
  function purchasesOf(D, opts) { if (opts && Array.isArray(opts.purchases)) return opts.purchases;
    if (Array.isArray(D.purchases)) return D.purchases;
    if (Array.isArray(D.pos)) return D.pos;
    if (Array.isArray(D.purchaseOrders)) return D.purchaseOrders;
    return null;
  }
  function supplierPerformance(opts) { opts = opts || {};
    var D = getData(opts), purchases = purchasesOf(D, opts);
    var map = {};
    arr(D.suppliers).forEach(function (s) { var name = str(s && (s.name || s.supplier)); if (!name) return;
      map[name] = { supplier: name, supplierId: str(s.id), orders: 0, spend: 0, onTimeSamples: 0, onTime: 0, onTimePct: null, orderedQty: 0, receivedQty: 0, fillPct: null, score: null, sufficient: false, status: 'بيانات غير كافية' };
    });
    if (purchases) purchases.forEach(function (p) { if (!p || CANCELLED[str(p.status)]) return;
      var name = str(p.supplierName || p.vendor || (p.supplier && typeof p.supplier === 'object' ? p.supplier.name : p.supplier)) || 'مورد غير مسمى';
      var s = map[name] = map[name] || { supplier: name, supplierId: str(p.supplierId), orders: 0, spend: 0, onTimeSamples: 0, onTime: 0, onTimePct: null, orderedQty: 0, receivedQty: 0, fillPct: null, score: null, sufficient: false, status: 'بيانات غير كافية' };
      s.orders++;
      var lines = arr(p.lines).length ? p.lines : arr(p.items);
      s.spend += hasNum(p.total) ? num(p.total) : hasNum(p.amount) ? num(p.amount) : hasNum(p.grandTotal) ? num(p.grandTotal) : lines.reduce(function (a, l) { return a + (hasNum(l && l.total) ? num(l.total) : num(l && l.qty) * num(l && (l.price || l.cost || l.unitCost))); }, 0);
      var expected = dayOf(p.expectedDate || p.dueDate || p.eta || p.promisedDate);
      var received = dayOf(p.receivedAt || p.deliveredAt || p.receiptDate || p.receivedDate);
      if (expected && received) { s.onTimeSamples++; if (received <= expected) s.onTime++; }
      var ordered = hasNum(p.qtyOrdered) ? num(p.qtyOrdered) : hasNum(p.orderedQty) ? num(p.orderedQty) : null;
      var gotQty = hasNum(p.qtyReceived) ? num(p.qtyReceived) : hasNum(p.receivedQty) ? num(p.receivedQty) : null;
      if (ordered == null && lines.length) {
        ordered = lines.reduce(function (a, l) { return a + num(l && (l.qtyOrdered != null ? l.qtyOrdered : l.qty)); }, 0);
        gotQty = lines.some(function (l) { return l && (l.qtyReceived != null || l.receivedQty != null); }) ? lines.reduce(function (a, l) { return a + num(l && (l.qtyReceived != null ? l.qtyReceived : l.receivedQty)); }, 0) : null;
      }
      if (ordered > 0 && gotQty != null) { s.orderedQty += ordered; s.receivedQty += gotQty; }
    });
    var list = Object.keys(map).map(function (k) { var s = map[k]; s.spend = r2(s.spend);
      if (s.onTimeSamples) s.onTimePct = r2(s.onTime / s.onTimeSamples * 100);
      if (s.orderedQty > 0) s.fillPct = r2(Math.min(100, s.receivedQty / s.orderedQty * 100));
      var signals = [];
      if (s.onTimePct != null) signals.push(s.onTimePct);
      if (s.fillPct != null) signals.push(s.fillPct);
      if (s.orders > 0 && signals.length) {
        s.score = r2(signals.reduce(function (a, x) { return a + x; }, 0) / signals.length); s.sufficient = true;
        s.status = s.orders < 2 ? 'محسوب من سجل شراء فعلي واحد (مبدئي)' : 'محسوب من سجلات شراء فعلية';
      }
      return s;
    }).sort(function (a, b) {
      if ((b.score == null) !== (a.score == null)) return a.score == null ? 1 : -1;
      return (b.score || 0) - (a.score || 0) || b.spend - a.spend;
    });
    var anySufficient = list.some(function (s) { return s.sufficient; });
    return { ok: true, sufficient: anySufficient, suppliers: list, source: purchases ? 'سجلات شراء فعلية (' + purchases.length + ')' : 'لا توجد سجلات شراء مربوطة', msg: anySufficient ? '' : 'بيانات غير كافية: مفيش سجلات شراء فيها موعد متوقع/استلام أو كمية مطلوبة ومستلمة، فمش هنخترع تقييم مورد.' };
  }
  /* ---------- شرائح RFM ---------- */
  function rfm(opts) { opts = opts || {};
    var D = getData(opts), got = getRows(opts, D), ref = today(opts);
    var map = {}, unnamed = 0; got.rows.forEach(function (r) { var name = str(r.customer);
      if (!name || name === 'عميل نقدي' || name === 'بدون عميل') { unnamed++; return; }
      var c = map[name] = map[name] || { customer: name, customerId: str(r.customerId), frequency: 0, monetary: 0, due: 0, lastDate: '' };
      c.frequency++; c.monetary += num(r.total); c.due += num(r.due);
      var d = dayOf(r.date); if (d && d > c.lastDate) c.lastDate = d;
    });
    var list = Object.keys(map).map(function (k) { return map[k]; });
    var sortedMoney = list.map(function (c) { return c.monetary; }).sort(function (a, b) { return a - b; });
    list.forEach(function (c) { c.monetary = r2(c.monetary); c.due = r2(c.due);
      c.recencyDays = c.lastDate ? Math.max(0, daysBetween(c.lastDate, ref)) : null;
      c.R = c.recencyDays == null ? 1 : c.recencyDays <= 7 ? 5 : c.recencyDays <= 30 ? 4 : c.recencyDays <= 90 ? 3 : c.recencyDays <= 180 ? 2 : 1;
      c.F = c.frequency >= 10 ? 5 : c.frequency >= 5 ? 4 : c.frequency >= 3 ? 3 : c.frequency >= 2 ? 2 : 1;
      if (sortedMoney.length <= 1) c.M = 3; else {
        var rank = sortedMoney.filter(function (x) { return x < c.monetary; }).length;
        c.M = Math.min(5, Math.max(1, Math.ceil(rank / (sortedMoney.length - 1) * 5) || 1));
      }
      c.segment = (c.R >= 4 && c.F >= 4 && c.M >= 4) ? 'أبطال' : (c.F >= 4 && c.R >= 3) ? 'أوفياء' : (c.R <= 2 && (c.F >= 3 || c.M >= 4)) ? 'معرضون للفقد' : c.R <= 2 ? 'نائمون' : (c.R >= 4 && c.F <= 2) ? 'جدد/واعدون' : 'عاديون';
    });
    list.sort(function (a, b) { return b.monetary - a.monetary; });
    var segments = {}; list.forEach(function (c) {
      var s = segments[c.segment] = segments[c.segment] || { segment: c.segment, customers: 0, revenue: 0 }; s.customers++; s.revenue = r2(s.revenue + c.monetary);
    });
    return { ok: true, source: got.source, referenceDate: ref, customers: list, segments: Object.keys(segments).map(function (k) { return segments[k]; }) .sort(function (a, b) { return b.revenue - a.revenue; }), unnamedRows: unnamed, note: unnamed ? unnamed + ' صف من غير عميل مسمى (نقدي/فاضي) مش داخل في الشرائح.' : '' };
  }
  /* ---------- مرتجعات / ضمان / إصلاح ---------- */
  function addCase(input, opts) { input = input || {}; opts = opts || {};
    var type = str(input.type);
    if (!CASE_TYPES[type]) return err('نوع الحالة لازم يكون return أو warranty أو repair');
    var title = str(input.title) || str(input.item) || str(input.customer);
    if (!title) return err('اكتب عنوان أو صنف أو عميل للحالة');
    var amount = hasNum(input.amount) ? num(input.amount) : 0;
    if (amount < 0) return err('المبلغ ماينفعش يكون سالب');
    var s = load();
    var c = { id: uid('CASE'), type: type, typeLabel: CASE_TYPES[type], title: title, customer: str(input.customer), item: str(input.item), itemId: str(input.itemId), amount: r2(amount), status: CASE_STATUSES[str(input.status)] ? str(input.status) : 'open', openedAt: dayOf(input.openedAt) || today(opts), dueDate: dayOf(input.dueDate), note: str(input.note), createdAt: nowISO(opts), updatedAt: nowISO(opts) };
    s.cases.push(c);
    logLocal(s, 'case.add', CASE_TYPES[type] + ': ' + title, opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, case: clone(c) };
  }
  function updateCase(id, patch, opts) { patch = patch || {}; opts = opts || {};
    var s = load(), c = null; s.cases.forEach(function (x) { if (x.id === id) c = x; });
    if (!c) return err('الحالة مش موجودة');
    if (patch.status !== undefined) {
      if (!CASE_STATUSES[str(patch.status)]) return err('حالة غير معروفة: ' + patch.status); c.status = str(patch.status);
    }
    if (patch.dueDate !== undefined) c.dueDate = dayOf(patch.dueDate);
    if (patch.note !== undefined) c.note = str(patch.note);
    if (patch.amount !== undefined) {
      if (!hasNum(patch.amount) || num(patch.amount) < 0) return err('مبلغ غير صالح'); c.amount = r2(patch.amount);
    } c.updatedAt = nowISO(opts);
    logLocal(s, 'case.update', c.title + ' ← ' + CASE_STATUSES[c.status], opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, case: clone(c) };
  }
  function isOpenCase(c) { return c.status === 'open' || c.status === 'in_progress'; }
  function listCases(filter, opts) { filter = filter || {};
    return load().cases.filter(function (c) {
      return (!filter.type || c.type === filter.type) && (!filter.status || c.status === filter.status) && (!filter.openOnly || isOpenCase(c));
    }).map(function (c) {
      var x = clone(c); x.statusLabel = CASE_STATUSES[c.status] || c.status;
      x.overdue = isOpenCase(c) && !!c.dueDate && c.dueDate < today(opts);
      return x;
    }).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  }
  function caseSummary(opts) { var list = listCases({}, opts), by = {}; Object.keys(CASE_TYPES).forEach(function (t) {
      by[t] = { type: t, label: CASE_TYPES[t], total: 0, open: 0, overdue: 0, amount: 0, openAmount: 0 };
    });
    list.forEach(function (c) { var b = by[c.type]; if (!b) return; b.total++; b.amount = r2(b.amount + num(c.amount));
      if (isOpenCase(c)) { b.open++; b.openAmount = r2(b.openAmount + num(c.amount)); }
      if (c.overdue) b.overdue++;
    });
    return { ok: true, total: list.length, open: list.filter(isOpenCase).length, overdue: list.filter(function (c) { return c.overdue; }).length, byType: Object.keys(by).map(function (k) { return by[k]; }), cases: list };
  }
  /* ---------- توصيل محلي ---------- */
  function addDelivery(input, opts) { input = input || {}; opts = opts || {};
    var title = str(input.title) || str(input.customer) || str(input.orderId);
    if (!title) return err('اكتب عميل أو رقم طلب أو عنوان للتوصيلة');
    var s = load();
    var d = { id: uid('DLV'), title: title, customer: str(input.customer), orderId: str(input.orderId), address: str(input.address), driver: str(input.driver), fee: hasNum(input.fee) ? r2(Math.max(0, num(input.fee))) : 0, status: DELIVERY_STATUSES[str(input.status)] ? str(input.status) : 'pending', eta: dayOf(input.eta || input.dueDate), note: str(input.note), history: [{ status: DELIVERY_STATUSES[str(input.status)] ? str(input.status) : 'pending', at: nowISO(opts) }], createdAt: nowISO(opts), updatedAt: nowISO(opts) };
    s.deliveries.push(d); logLocal(s, 'delivery.add', 'توصيلة: ' + title, opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, delivery: clone(d) };
  }
  function setDeliveryStatus(id, status, opts) { opts = opts || {}; status = str(status);
    if (!DELIVERY_STATUSES[status]) return err('حالة توصيل غير معروفة: ' + status);
    var s = load(), d = null;
    s.deliveries.forEach(function (x) { if (x.id === id) d = x; });
    if (!d) return err('التوصيلة مش موجودة');
    if (d.status === status) return { ok: true, delivery: clone(d), unchanged: true };
    if ((DELIVERY_FLOW[d.status] || []).indexOf(status) < 0) {
      return err('ماينفعش تنقل التوصيلة من «' + DELIVERY_STATUSES[d.status] + '» لـ«' + DELIVERY_STATUSES[status] + '» مباشرة');
    } d.status = status; d.updatedAt = nowISO(opts);
    d.history = arr(d.history); d.history.push({ status: status, at: nowISO(opts), by: str(opts.by) });
    logLocal(s, 'delivery.status', d.title + ' ← ' + DELIVERY_STATUSES[status], opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, delivery: clone(d) };
  }
  function listDeliveries(filter, opts) { filter = filter || {};
    return load().deliveries.filter(function (d) { return !filter.status || d.status === filter.status; }) .map(function (d) {
        var x = clone(d); x.statusLabel = DELIVERY_STATUSES[d.status] || d.status;
        x.late = !!d.eta && d.eta < today(opts) && ['delivered', 'cancelled'].indexOf(d.status) < 0;
        return x;
      }).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  }
  function deliverySummary(opts) { var list = listDeliveries({}, opts), byStatus = {};
    Object.keys(DELIVERY_STATUSES).forEach(function (k) { byStatus[k] = { status: k, label: DELIVERY_STATUSES[k], count: 0 };
    });
    list.forEach(function (d) { if (byStatus[d.status]) byStatus[d.status].count++; });
    return { ok: true, total: list.length, late: list.filter(function (d) { return d.late; }).length, active: list.filter(function (d) { return ['pending', 'preparing', 'out_for_delivery', 'failed'].indexOf(d.status) >= 0; }).length, deliveredFees: r2(list.filter(function (d) { return d.status === 'delivered'; }) .reduce(function (a, d) { return a + num(d.fee); }, 0)), byStatus: Object.keys(byStatus).map(function (k) { return byStatus[k]; }), deliveries: list };
  }
  /* ---------- موافقات شراء + ميزانيات + أهداف ---------- */
  function levelsFor(amount, input) { if (Array.isArray(input.levels) && input.levels.length) {
      return input.levels.map(function (l) { return str(l && l.role ? l.role : l); }).filter(Boolean).slice(0, 5);
    }
    var n = hasNum(input.levelCount) ? Math.min(3, Math.max(1, Math.round(num(input.levelCount)))) : amount <= 5000 ? 1 : amount <= 25000 ? 2 : 3;
    return APPROVAL_ROLES.slice(0, n);
  }
  function budgetStatus(opts) { opts = opts || {};
    var s = load();
    return { ok: true, budgets: s.budgets.map(function (b) { var committed = 0, approved = 0, pending = 0; s.approvals.forEach(function (a) {
        if (a.category !== b.category || a.period !== b.period || a.status === 'rejected') return; committed += num(a.amount);
        if (a.status === 'approved') approved += num(a.amount); else pending += num(a.amount);
      });
      return { id: b.id, category: b.category, period: b.period, limit: r2(b.limit), committed: r2(committed), approved: r2(approved), pending: r2(pending), remaining: r2(b.limit - committed), usedPct: b.limit > 0 ? r2(committed / b.limit * 100) : null, over: committed > b.limit };
    }).sort(function (a, b) { return String(b.period).localeCompare(String(a.period)); }) };
  }
  function createApproval(input, opts) { input = input || {}; opts = opts || {};
    var title = str(input.title) || str(input.supplier);
    if (!title) return err('اكتب عنوان طلب الشراء أو المورد');
    if (!hasNum(input.amount) || num(input.amount) <= 0) return err('مبلغ طلب الشراء لازم يكون أكبر من صفر');
    var amount = r2(input.amount);
    var roles = levelsFor(amount, input);
    if (!roles.length) return err('لازم مستوى موافقة واحد على الأقل');
    var period = /^\d{4}-\d{2}$/.test(str(input.period)) ? str(input.period) : today(opts).slice(0, 7);
    var s = load();
    var a = { id: uid('APR'), title: title, supplier: str(input.supplier), category: str(input.category) || 'عام', amount: amount, period: period, status: 'pending', currentLevel: 0, requestedBy: str(input.requestedBy || opts.by), levels: roles.map(function (role) { return { role: role, status: 'pending', by: '', at: '', note: '' }; }), createdAt: nowISO(opts), updatedAt: nowISO(opts) };
    s.approvals.push(a);
    logLocal(s, 'approval.create', title + ' — ' + money(amount) + ' ج (' + roles.length + ' مستوى)', opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    var warning = '';
    budgetStatus(opts).budgets.forEach(function (b) { if (b.category === a.category && b.period === a.period && b.over) {
        warning = 'تحذير: ملتزمات ميزانية «' + b.category + '» ' + b.period + ' بقت ' + money(b.committed) + ' ج من حد ' + money(b.limit) + ' ج (' + b.usedPct + '%). الطلب اتسجل ولسه محتاج موافقاته.';
      }
    });
    return { ok: true, approval: clone(a), warning: warning };
  }
  function decideApproval(id, decision, opts) { opts = opts || {}; decision = str(decision).toLowerCase();
    if (['approve', 'approved', 'موافقة'].indexOf(decision) >= 0) decision = 'approve';
    else if (['reject', 'rejected', 'رفض'].indexOf(decision) >= 0) decision = 'reject'; else return err('القرار لازم يكون approve أو reject');
    var s = load(), a = null; s.approvals.forEach(function (x) { if (x.id === id) a = x; });
    if (!a) return err('طلب الموافقة مش موجود');
    if (a.status !== 'pending') return err('الطلب ده خلاص ' + (a.status === 'approved' ? 'اتعتمد' : 'اترفض') + ' ومش بيقبل قرارات تانية');
    var level = a.levels[a.currentLevel];
    if (!level || level.status !== 'pending') return err('مفيش مستوى موافقة منتظر في الطلب ده');
    if (opts.level !== undefined && Math.round(num(opts.level)) !== a.currentLevel) {
      return err('الموافقات بالتسلسل: المستوى المنتظر دلوقتي هو «' + level.role + '» (رقم ' + (a.currentLevel + 1) + ')');
    }
    level.status = decision === 'approve' ? 'approved' : 'rejected';
    level.by = str(opts.by) || level.role; level.at = nowISO(opts); level.note = str(opts.note);
    if (decision === 'reject') a.status = 'rejected';
    else if (a.currentLevel >= a.levels.length - 1) a.status = 'approved'; else a.currentLevel++; a.updatedAt = nowISO(opts);
    logLocal(s, 'approval.' + decision, a.title + ' — مستوى ' + level.role + ' ← ' + (a.status === 'pending' ? 'منتظر ' + a.levels[a.currentLevel].role : a.status), opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, approval: clone(a) };
  }
  function listApprovals(filter) { filter = filter || {};
    return load().approvals.filter(function (a) { return !filter.status || a.status === filter.status; }) .map(clone).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  }
  function setBudget(input, opts) { input = input || {}; opts = opts || {};
    var category = str(input.category);
    if (!category) return err('اكتب تصنيف الميزانية');
    if (!hasNum(input.limit) || num(input.limit) < 0) return err('حد الميزانية لازم يكون رقم صفر أو أكتر');
    var period = /^\d{4}-\d{2}$/.test(str(input.period)) ? str(input.period) : today(opts).slice(0, 7);
    var s = load(), found = null;
    s.budgets.forEach(function (b) { if (b.category === category && b.period === period) found = b; });
    if (found) { found.limit = r2(input.limit); found.updatedAt = nowISO(opts); } else {
      found = { id: uid('BGT'), category: category, period: period, limit: r2(input.limit), createdAt: nowISO(opts), updatedAt: nowISO(opts) }; s.budgets.push(found);
    }
    logLocal(s, 'budget.set', 'ميزانية ' + category + ' ' + period + ' = ' + money(found.limit) + ' ج', opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, budget: clone(found), status: budgetStatus(opts).budgets.filter(function (b) { return b.id === found.id; })[0] || null };
  }
  function addGoal(input, opts) { input = input || {}; opts = opts || {};
    if (!str(input.title)) return err('اكتب عنوان الهدف');
    if (!hasNum(input.target) || num(input.target) <= 0) return err('قيمة الهدف لازم تكون أكبر من صفر');
    var s = load();
    var g = { id: uid('GOAL'), title: str(input.title), target: r2(input.target), current: hasNum(input.current) ? r2(Math.max(0, num(input.current))) : 0, unit: str(input.unit) || 'ج', dueDate: dayOf(input.dueDate), createdAt: nowISO(opts), updatedAt: nowISO(opts) };
    s.goals.push(g);
    logLocal(s, 'goal.add', 'هدف: ' + g.title + ' (' + money(g.target) + ' ' + g.unit + ')', opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, goal: goalView(g, opts) };
  }
  function goalView(g, opts) { var x = clone(g);
    x.progressPct = g.target > 0 ? r2(Math.min(100, num(g.current) / g.target * 100)) : 0;
    x.remaining = r2(Math.max(0, g.target - num(g.current))); x.done = num(g.current) >= g.target; x.overdue = !x.done && !!g.dueDate && g.dueDate < today(opts);
    return x;
  }
  function updateGoal(id, patch, opts) { patch = patch || {}; opts = opts || {};
    var s = load(), g = null; s.goals.forEach(function (x) { if (x.id === id) g = x; });
    if (!g) return err('الهدف مش موجود');
    if (patch.current !== undefined) {
      if (!hasNum(patch.current) || num(patch.current) < 0) return err('القيمة الحالية غير صالحة'); g.current = r2(patch.current);
    }
    if (patch.add !== undefined) { if (!hasNum(patch.add)) return err('قيمة الإضافة غير صالحة'); g.current = r2(Math.max(0, num(g.current) + num(patch.add)));
    }
    if (patch.target !== undefined) {
      if (!hasNum(patch.target) || num(patch.target) <= 0) return err('قيمة الهدف لازم تكون أكبر من صفر'); g.target = r2(patch.target);
    }
    if (patch.dueDate !== undefined) g.dueDate = dayOf(patch.dueDate); g.updatedAt = nowISO(opts);
    logLocal(s, 'goal.update', g.title + ' ← ' + money(g.current) + '/' + money(g.target) + ' ' + g.unit, opts);
    if (!save(s)) return err('مقدرناش نحفظ محليًا');
    return { ok: true, goal: goalView(g, opts) };
  }
  function listGoals(opts) { return load().goals.map(function (g) { return goalView(g, opts); }) .sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
  }
  /* ---------- خط زمني تدقيق ---------- */
  function auditTimeline(opts) { opts = opts || {};
    var out = load().audit.map(function (a) {
      return { id: a.id, at: a.at, actor: a.actor || '', action: a.action || '', detail: a.detail || '', source: 'محلي (powerInsights)' };
    });
    try { if (root.QStaff && typeof root.QStaff.audit === 'function') { arr(root.QStaff.audit()).forEach(function (a) { if (!a) return;
          out.push({ id: a.id || '', at: a.at || a.updatedAt || '', actor: a.actor || '', action: a.action || '', detail: a.detail || '', source: 'QStaff.audit' });
        });
      }
    } catch (e) {}
    out.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    var limit = Math.max(1, Math.round(num(opts.limit)) || 100);
    return { ok: true, total: out.length, entries: out.slice(0, limit) };
  }
  /* ---------- مدرب جودة البيانات ---------- */
  function dataQuality(opts) { opts = opts || {};
    var D = getData(opts), got = getRows(opts, D), rows = got.rows, items = arr(D.items);
    var issues = [];
    function issue(severity, code, count, message, fix) {
      if (count > 0) issues.push({ severity: severity, code: code, count: count, message: message, fix: fix });
    }
    var noDate = rows.filter(function (r) { return !dayOf(r.date); }).length;
    var unknownCost = rows.filter(function (r) { return !r.costKnown; }).length;
    var noCustomer = rows.filter(function (r) { return !str(r.customer); }).length;
    var badTotal = rows.filter(function (r) { return !hasNum(r.total) || num(r.total) <= 0; }).length;
    var unlinked = 0, seen = {}, dup = 0; rows.forEach(function (r) {
      arr(r.lines).forEach(function (l) { if (l && l.linked === false) unlinked++; });
      var id = str(r.id); if (id) { if (seen[id]) dup++; seen[id] = 1; }
    });
    issue('error', 'no-sale-date', noDate, noDate + ' صف بيع من غير تاريخ سليم', 'سجّل تاريخ كل عملية عشان الفترات والحداثة تتحسب صح.');
    issue('warn', 'unknown-cost', unknownCost, unknownCost + ' صف بيع تكلفته ناقصة (الهامش بيتحسب على الباقي بس)', 'كمّل تكلفة الأصناف/الأسطر الناقصة قبل الاعتماد على الهامش.');
    issue('warn', 'no-customer', noCustomer, noCustomer + ' صف بيع من غير عميل', 'اربط البيع بعميل عشان شرائح RFM والآجل يبقوا دقيقين (النقدي الصريح مقبول).');
    issue('error', 'bad-total', badTotal, badTotal + ' صف بيع إجماليه صفر أو سالب أو ناقص', 'راجع الصفوف دي: غالبًا إدخال ناقص أو مرتجع متسجل كبيع.');
    issue('warn', 'unlinked-lines', unlinked, unlinked + ' سطر بيع مش مربوط بصنف معروف', 'وحّد اسم/كود الصنف مع كتالوج الأصناف عشان تقرير الأصناف ما يتفتتش.');
    issue('error', 'duplicate-ids', dup, dup + ' رقم عملية مكرر في صفوف البيع', 'اتأكد إن مفيش فاتورة متسجلة مرتين قبل ما تثق في الإجماليات.');
    var noItemCost = items.filter(function (i) { return !hasNum(i && i.cost) || num(i.cost) <= 0; }).length;
    var noItemPrice = items.filter(function (i) { return !hasNum(i && i.price) || num(i.price) <= 0; }).length;
    var negStock = items.filter(function (i) { return hasNum(i && i.stock) && num(i.stock) < 0; }).length;
    issue('warn', 'item-no-cost', noItemCost, noItemCost + ' صنف من غير تكلفة', 'حط تكلفة شراء لكل صنف عشان الهامش وقيمة المخزون يطلعوا صح.');
    issue('warn', 'item-no-price', noItemPrice, noItemPrice + ' صنف من غير سعر بيع', 'حط سعر بيع لكل صنف نشط.');
    issue('error', 'negative-stock', negStock, negStock + ' صنف مخزونه سالب', 'اعمل جرد/تسوية للأصناف دي؛ المخزون السالب بيبوّظ قرارات الشراء.');
    var lastSale = rows.reduce(function (a, r) { var d = dayOf(r.date); return d > a ? d : a; }, '');
    var staleDays = lastSale ? daysBetween(lastSale, today(opts)) : null;
    if (rows.length && staleDays != null && staleDays > 7) {
      issue('warn', 'stale-sales', 1, 'آخر بيع مسجل من ' + staleDays + ' يوم (' + lastSale + ')', 'لو المحل شغال، سجّل مبيعات الفترة اللي فاتت؛ التقارير على بيانات قديمة بتضلّل.');
    }
    if (!rows.length) issue('error', 'no-sales', 1, 'مفيش صفوف بيع أصلًا', 'سجّل أول عملية بيع أو استورد بياناتك عشان التقارير تشتغل.');
    var score = 100; issues.forEach(function (i) {
      score -= Math.min(i.severity === 'error' ? 24 : 12, (i.severity === 'error' ? 8 : 3) + Math.min(10, i.count));
    });
    if (!rows.length && !items.length) score = Math.min(score, 20);
    /* غياب المبيعات أو الأصناف مش «جودة جيدة»: الدرجة بتتقفّل لحد ما يبقى فيه بيانات تتفحص */
    else if (!rows.length || !items.length) score = Math.min(score, 49);
    score = Math.max(0, Math.round(score)); issues.sort(function (a, b) {
      return (a.severity === b.severity ? b.count - a.count : a.severity === 'error' ? -1 : 1);
    });
    return { ok: true, source: got.source, score: score, grade: score >= 90 ? 'ممتازة' : score >= 75 ? 'جيدة' : score >= 50 ? 'محتاجة شغل' : 'ضعيفة', counts: { salesRows: rows.length, items: items.length, lastSale: lastSale, staleDays: staleDays }, issues: issues, nextActions: issues.slice(0, 3).map(function (i) { return i.fix; }),
      dataGate: gateOf(opts, D, rows, 'quality') };
  }
  /* ---------- تنبيهات مجمعة بدون تكرار ---------- */
  function alerts(opts) { opts = opts || {};
    var map = {};
    function push(key, severity, title, detail, source) {
      var a = map[key] = map[key] || { key: key, severity: severity, title: title, detail: detail, sources: [], count: 0 };
      if (severity === 'critical') a.severity = 'critical';
      else if (severity === 'warn' && a.severity === 'info') a.severity = 'warn';
      if (a.sources.indexOf(source) < 0) a.sources.push(source); a.count++;
    } caseSummary(opts).cases.forEach(function (c) {
      if (c.overdue) push('case-overdue:' + c.id, 'critical', c.typeLabel + ' متأخرة: ' + c.title, 'الاستحقاق كان ' + c.dueDate + ' ولسه ' + c.statusLabel, 'حالات محلية');
    }); deliverySummary(opts).deliveries.forEach(function (d) {
      if (d.late) push('delivery-late:' + d.id, 'warn', 'توصيلة متأخرة: ' + d.title, 'الموعد كان ' + d.eta + ' والحالة ' + d.statusLabel, 'توصيل محلي');
      if (d.status === 'failed') push('delivery-failed:' + d.id, 'warn', 'فشل تسليم: ' + d.title, 'محتاجة إعادة محاولة أو إلغاء', 'توصيل محلي');
    });
    listApprovals({ status: 'pending' }).forEach(function (a) { var age = daysBetween(dayOf(a.createdAt), today(opts));
      push('approval-pending:' + a.id, age != null && age >= 3 ? 'warn' : 'info', 'موافقة شراء منتظرة: ' + a.title, money(a.amount) + ' ج — منتظرة مستوى «' + a.levels[a.currentLevel].role + '»' + (age != null ? ' من ' + age + ' يوم' : ''), 'موافقات محلية');
    }); budgetStatus(opts).budgets.forEach(function (b) {
      if (b.over) push('budget-over:' + b.category + ':' + b.period, 'critical', 'ميزانية «' + b.category + '» ' + b.period + ' اتجاوزت', 'ملتزم ' + money(b.committed) + ' ج من حد ' + money(b.limit) + ' ج (' + b.usedPct + '%)', 'ميزانيات محلية');
      else if (b.usedPct != null && b.usedPct >= 85) push('budget-near:' + b.category + ':' + b.period, 'warn', 'ميزانية «' + b.category + '» ' + b.period + ' قربت تخلص', 'مستخدم ' + b.usedPct + '% والمتبقي ' + money(b.remaining) + ' ج', 'ميزانيات محلية');
    }); listGoals(opts).forEach(function (g) {
      if (g.overdue) push('goal-overdue:' + g.id, 'warn', 'هدف فات موعده: ' + g.title, 'وصل ' + g.progressPct + '% (' + money(g.current) + '/' + money(g.target) + ' ' + g.unit + ')', 'أهداف محلية');
    });
    var D = getData(opts);
    arr(D.items).forEach(function (i) { if (!i || !hasNum(i.stock)) return;
      var threshold = hasNum(i.minStock) ? num(i.minStock) : hasNum(i.reorderPoint) ? num(i.reorderPoint) : null;
      if (num(i.stock) <= 0) push('stock-out:' + (str(i.id) || str(i.name)), 'warn', 'صنف خلص من المخزون: ' + (str(i.name) || str(i.id)), 'المخزون ' + num(i.stock), 'أصناف QD');
      else if (threshold != null && num(i.stock) <= threshold) { push('stock-low:' + (str(i.id) || str(i.name)), 'info', 'مخزون قرب يخلص: ' + (str(i.name) || str(i.id)), 'المخزون ' + num(i.stock) + ' وحد إعادة الطلب ' + threshold, 'أصناف QD');
      }
    });
    var rep = report(opts); rep.byItem.forEach(function (it) {
      if (it.marginPct != null && it.marginPct < 0) push('negative-margin:' + (it.itemId || it.name), 'critical', 'صنف بيتباع بخسارة: ' + it.name, 'هامشه ' + it.marginPct + '% على إيراد معروف التكلفة ' + money(it.knownRevenue) + ' ج', rep.source);
    });
    if (rep.totals.due > 0) push('receivables', 'info', 'آجل مستحق على العملاء', money(rep.totals.due) + ' ج من ' + rep.totals.orders + ' عملية', rep.source);
    var dq = dataQuality(opts);
    dq.issues.filter(function (i) { return i.severity === 'error'; }).forEach(function (i) {
      push('dq:' + i.code, 'warn', 'جودة بيانات: ' + i.message, i.fix, dq.source);
    });
    var rank = { critical: 0, warn: 1, info: 2 };
    var list = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) {
      return rank[a.severity] - rank[b.severity] || b.count - a.count || a.title.localeCompare(b.title);
    });
    var groups = { critical: 0, warn: 0, info: 0 }; list.forEach(function (a) { groups[a.severity]++; });
    return { ok: true, total: list.length, groups: groups, alerts: list };
  }
  /* ---------- مساعد أسئلة بيانات ---------- */
  function ask(question, opts) { opts = opts || {};
    var q = str(question), low = q.toLowerCase();
    var en = !/[\u0600-\u06FF]/.test(q);
    function has() {
      for (var i = 0; i < arguments.length; i++) if (low.indexOf(arguments[i]) >= 0) return true;
      return false;
    }
    function answer(ar, enText, source, data) { return { ok: true, understood: true, lang: en ? 'en' : 'ar', answer: en ? enText : ar, source: source, data: data || null };
    }
    var rep = null;
    function getRep() { if (!rep) rep = report(opts); return rep; }
    if (has('أفضل صنف', 'اكتر صنف', 'أكثر صنف', 'top item', 'best item', 'top product', 'best selling')) { var r1 = getRep(), top = r1.byItem[0];
      if (!top) return answer('بيانات غير كافية: مفيش مبيعات مسجلة لسه.', 'Insufficient data: no sales recorded yet.', r1.source, r1.totals);
      return answer('أفضل صنف بالإيراد: «' + top.name + '» — ' + money(top.revenue) + ' ج (' + top.sharePct + '% من الإيراد)، كمية ' + top.qty + (top.marginPct != null ? '، هامشه ' + top.marginPct + '%' : '، هامشه غير معروف لنقص التكلفة') + '.', 'Top item by revenue: "' + top.name + '" — ' + money(top.revenue) + ' EGP (' + top.sharePct + '% of revenue), qty ' + top.qty + (top.marginPct != null ? ', margin ' + top.marginPct + '%' : ', margin unknown (missing cost)') + '.', r1.source + ' (' + r1.rows + ' صف)', top);
    }
    if (has('أفضل عميل', 'اكتر عميل', 'أكثر عميل', 'top customer', 'best customer')) { var seg = rfm(opts), c0 = seg.customers[0];
      if (!c0) return answer('بيانات غير كافية: مفيش عملاء مسميين في المبيعات.', 'Insufficient data: no named customers in sales.', seg.source, null);
      return answer('أعلى عميل قيمة: «' + c0.customer + '» — ' + money(c0.monetary) + ' ج في ' + c0.frequency + ' عملية، شريحة «' + c0.segment + '» (R' + c0.R + ' F' + c0.F + ' M' + c0.M + ')' + (c0.due ? '، وعليه آجل ' + money(c0.due) + ' ج' : '') + '.', 'Top customer: "' + c0.customer + '" — ' + money(c0.monetary) + ' EGP over ' + c0.frequency + ' orders, segment "' + c0.segment + '" (R' + c0.R + ' F' + c0.F + ' M' + c0.M + ')' + (c0.due ? ', owes ' + money(c0.due) + ' EGP' : '') + '.', seg.source, c0);
    }
    if (has('هامش', 'ربح', 'margin', 'profit')) { var r2x = getRep(), t2 = r2x.totals;
      if (t2.margin == null) return answer('بيانات غير كافية لحساب الهامش: تكلفة الصفوف ناقصة (' + t2.unknownCostRows + ' صف). الإيراد ' + money(t2.revenue) + ' ج.', 'Insufficient data for margin: costs missing on ' + t2.unknownCostRows + ' rows. Revenue is ' + money(t2.revenue) + ' EGP.', r2x.source, t2);
      return answer('الهامش ' + money(t2.margin) + ' ج (' + t2.marginPct + '%) محسوب على إيراد معروف التكلفة ' + money(t2.costKnownRevenue) + ' ج من إجمالي ' + money(t2.revenue) + ' ج (تغطية تكلفة ' + t2.costCoveragePct + '%).', 'Margin is ' + money(t2.margin) + ' EGP (' + t2.marginPct + '%) on cost-known revenue of ' + money(t2.costKnownRevenue) + ' EGP out of ' + money(t2.revenue) + ' EGP (cost coverage ' + t2.costCoveragePct + '%).', r2x.source + ' (' + r2x.rows + ' صف)', t2);
    }
    if (has('مورد', 'supplier', 'vendor')) { var sup = supplierPerformance(opts);
      if (!sup.sufficient) return answer(sup.msg, 'Insufficient data: no purchase records with expected/received dates or ordered/received quantities, so no supplier score is invented.', sup.source, sup.suppliers);
      var best = sup.suppliers.filter(function (s) { return s.sufficient; })[0];
      return answer('أفضل مورد محسوب من سجلات فعلية: «' + best.supplier + '» — نقاط ' + best.score + ' (التزام موعد ' + (best.onTimePct == null ? 'غير مقاس' : best.onTimePct + '%') + '، اكتمال كمية ' + (best.fillPct == null ? 'غير مقاس' : best.fillPct + '%') + ') من ' + best.orders + ' أمر شراء بمشتريات ' + money(best.spend) + ' ج.', 'Best supplier from actual records: "' + best.supplier + '" — score ' + best.score + ' (on-time ' + (best.onTimePct == null ? 'n/a' : best.onTimePct + '%') + ', fill ' + (best.fillPct == null ? 'n/a' : best.fillPct + '%') + ') over ' + best.orders + ' purchase orders totalling ' + money(best.spend) + ' EGP.', sup.source, best);
    }
    if (has('مرتجع', 'ضمان', 'إصلاح', 'اصلاح', 'return', 'warranty', 'repair', 'ticket')) { var cs = caseSummary(opts);
      var parts = cs.byType.map(function (b) { return b.label + ': ' + b.open + ' مفتوحة من ' + b.total; }).join('، ');
      var partsEn = cs.byType.map(function (b) { return b.type + ': ' + b.open + ' open of ' + b.total; }).join(', ');
      return answer('الحالات المحلية — ' + parts + '. المتأخرة عن موعدها: ' + cs.overdue + '.', 'Local cases — ' + partsEn + '. Overdue: ' + cs.overdue + '.', 'سجلات محلية ' + KEY, cs.byType);
    }
    if (has('توصيل', 'شحن', 'delivery', 'shipping')) { var dl = deliverySummary(opts);
      return answer('التوصيل المحلي: ' + dl.active + ' توصيلة نشطة من ' + dl.total + '، المتأخرة ' + dl.late + '، ورسوم اللي اتسلم ' + money(dl.deliveredFees) + ' ج.', 'Local delivery: ' + dl.active + ' active of ' + dl.total + ', late ' + dl.late + ', delivered fees ' + money(dl.deliveredFees) + ' EGP.', 'سجلات محلية ' + KEY, dl.byStatus);
    }
    if (has('موافق', 'اعتماد شراء', 'approval', 'approve')) { var pend = listApprovals({ status: 'pending' });
      var sumPend = pend.reduce(function (a, x) { return a + num(x.amount); }, 0);
      return answer('طلبات شراء منتظرة موافقة: ' + pend.length + ' بإجمالي ' + money(sumPend) + ' ج' + (pend.length ? '، أحدثها «' + pend[0].title + '» منتظر مستوى «' + pend[0].levels[pend[0].currentLevel].role + '»' : '') + '.', 'Purchase approvals pending: ' + pend.length + ' totalling ' + money(sumPend) + ' EGP' + (pend.length ? ', latest "' + pend[0].title + '" awaiting level "' + pend[0].levels[pend[0].currentLevel].role + '"' : '') + '.', 'سجلات محلية ' + KEY, pend);
    }
    if (has('ميزانية', 'budget')) { var bs = budgetStatus(opts).budgets;
      if (!bs.length) return answer('مفيش ميزانيات مسجلة لسه — ضيف ميزانية بتصنيف وشهر وحد عشان أتابعها.', 'No budgets recorded yet — add one with category, month and limit.', 'سجلات محلية ' + KEY, []);
      var over = bs.filter(function (b) { return b.over; }).length;
      return answer('الميزانيات: ' + bs.length + ' مسجلة، المتجاوزة ' + over + '. ' + bs.slice(0, 3).map(function (b) {
          return '«' + b.category + '» ' + b.period + ': ملتزم ' + money(b.committed) + '/' + money(b.limit) + ' ج (' + b.usedPct + '%)';
        }).join('؛ ') + '.', 'Budgets: ' + bs.length + ' recorded, ' + over + ' over limit. ' + bs.slice(0, 3).map(function (b) {
          return '"' + b.category + '" ' + b.period + ': committed ' + money(b.committed) + '/' + money(b.limit) + ' EGP (' + b.usedPct + '%)';
        }).join('; ') + '.', 'سجلات محلية ' + KEY, bs);
    }
    if (has('هدف', 'أهداف', 'goal', 'target')) { var goals = listGoals(opts);
      if (!goals.length) return answer('مفيش أهداف مسجلة لسه.', 'No goals recorded yet.', 'سجلات محلية ' + KEY, []);
      return answer('الأهداف: ' + goals.map(function (g) {
        return '«' + g.title + '» ' + g.progressPct + '% (' + money(g.current) + '/' + money(g.target) + ' ' + g.unit + ')';
      }).join('؛ ') + '.', 'Goals: ' + goals.map(function (g) {
        return '"' + g.title + '" ' + g.progressPct + '% (' + money(g.current) + '/' + money(g.target) + ' ' + g.unit + ')';
      }).join('; ') + '.', 'سجلات محلية ' + KEY, goals);
    }
    if (has('تنبيه', 'alert', 'warning')) { var al = alerts(opts);
      return answer('التنبيهات المجمعة: ' + al.total + ' (حرجة ' + al.groups.critical + '، تحذير ' + al.groups.warn + '، معلومة ' + al.groups.info + ')' + (al.alerts.length ? '. أهمها: ' + al.alerts[0].title + ' — ' + al.alerts[0].detail : '.'), 'Grouped alerts: ' + al.total + ' (critical ' + al.groups.critical + ', warn ' + al.groups.warn + ', info ' + al.groups.info + ')' + (al.alerts.length ? '. Top: ' + al.alerts[0].title + ' — ' + al.alerts[0].detail : '.'), 'تجميع من المبيعات والسجلات المحلية بدون تكرار', al.groups);
    }
    if (has('جودة', 'quality', 'ناقص', 'missing data')) { var dq = dataQuality(opts);
      var qOk = !!(dq.dataGate && dq.dataGate.canJudge);
      return answer('درجة جودة البيانات ' + dq.score + '/100 (' + dq.grade + ')' + (dq.issues.length ? '. أهم مشكلة: ' + dq.issues[0].message + '. الإصلاح: ' + dq.issues[0].fix : (qOk ? '. مفيش مشاكل مكتشفة في الأصناف والمبيعات المسجلة اللي اتفحصت.' : '. مش قادر أقول مفيش مشاكل: لسه مفيش بيانات كفاية تتفحص — سجّل أصناف ومبيعات الأول.')), 'Data quality score ' + dq.score + '/100 (' + dq.grade + ')' + (dq.issues.length ? '. Top issue: ' + dq.issues[0].message + '. Fix: ' + dq.issues[0].fix : (qOk ? '. No issues found in the recorded items and sales that were checked.' : '. Cannot say there are no issues: not enough data to check yet — record items and sales first.')), dq.source, dq.issues);
    }
    if (has('آجل', 'مستحق', 'ديون', 'due', 'receivable', 'owed')) { var r3 = getRep();
      return answer('الآجل المستحق من صفوف البيع: ' + money(r3.totals.due) + ' ج (من إيراد ' + money(r3.totals.revenue) + ' ج).', 'Receivables from sales rows: ' + money(r3.totals.due) + ' EGP (of ' + money(r3.totals.revenue) + ' EGP revenue).', r3.source + ' (' + r3.rows + ' صف)', r3.totals);
    }
    if (has('مبيعات', 'إيراد', 'ايراد', 'بيعنا', 'sales', 'revenue', 'sold')) { var r4 = getRep(), t4 = r4.totals;
      return answer('إجمالي المبيعات ' + money(t4.revenue) + ' ج من ' + t4.orders + ' عملية (متوسط العملية ' + money(t4.avgOrder) + ' ج، كمية ' + t4.qty + ')' + (t4.marginPct != null ? '، والهامش ' + t4.marginPct + '% على الجزء معروف التكلفة' : '، والهامش غير محسوب لنقص التكلفة') + '.', 'Total sales ' + money(t4.revenue) + ' EGP from ' + t4.orders + ' orders (avg ' + money(t4.avgOrder) + ' EGP, qty ' + t4.qty + ')' + (t4.marginPct != null ? ', margin ' + t4.marginPct + '% on the cost-known part' : ', margin not computed (missing costs)') + '.', r4.source + ' (' + r4.rows + ' صف)', t4);
    }
    return { ok: true, understood: false, lang: en ? 'en' : 'ar', answer: en ? 'I answer from your actual data only. Try: total sales, margin, top item, top customer, supplier performance, returns/warranty/repairs, delivery, approvals, budget, goals, alerts, data quality, receivables.' : 'أنا بجاوب من بياناتك الفعلية بس. جرّب تسأل عن: إجمالي المبيعات، الهامش، أفضل صنف، أفضل عميل، أداء الموردين، المرتجعات/الضمان/الإصلاح، التوصيل، الموافقات، الميزانية، الأهداف، التنبيهات، جودة البيانات، الآجل المستحق.', source: 'لا مصدر — السؤال مش ضمن الأسئلة المدعومة', data: null };
  }
  /* ---------- ملخص + شاشة ---------- */
  function summary(opts) { opts = opts || {};
    var rep = report(opts), cs = caseSummary(opts), dl = deliverySummary(opts);
    var al = alerts(opts), dq = dataQuality(opts);
    return { ok: true, source: rep.source, totals: rep.totals, topItem: rep.byItem[0] || null, openCases: cs.open, overdueCases: cs.overdue, activeDeliveries: dl.active, lateDeliveries: dl.late, pendingApprovals: listApprovals({ status: 'pending' }).length, alerts: al.groups, alertsTotal: al.total, dataQuality: { score: dq.score, grade: dq.grade },
      dataGate: dq.dataGate ? { level: dq.dataGate.level, canJudge: dq.dataGate.canJudge, canRecommend: dq.dataGate.canRecommend,
        missing: (dq.dataGate.missing || []).map(function (m) { return m.key; }) } : null };
  }
  var lastMsg = '', lastAnswer = null;
  function stat(value, label, accent) {
    return '<div class="qp-stat' + (accent ? ' qp-accent' : '') + '"><b>' + esc(value) + '</b><span>' + esc(label) + '</span></div>';
  }
  function badge(text, kind) { return '<span class="qp-badge' + (kind ? ' qp-' + kind : '') + '">' + esc(text) + '</span>'; }
  function view(opts) { opts = opts || {};
    var rep = report(opts), sup = supplierPerformance(opts), seg = rfm(opts);
    var cs = caseSummary(opts), dl = deliverySummary(opts), al = alerts(opts), dq = dataQuality(opts);
    var budgets = budgetStatus(opts).budgets, goals = listGoals(opts);
    var approvals = listApprovals({}), timeline = auditTimeline({ limit: 15 });
    var t = rep.totals;
    var h = '<div class="qp-wrap" id="piRoot" dir="rtl">';
    h += '<div class="qp-hero"><div class="qp-hero-main"><div class="qp-eyebrow">قرار · ذكاء وتقارير</div>' + '<h1 class="qp-title">أرقامك الفعلية، بمصدرها</h1>' + '<p class="qp-subtitle">تقرير موحد وشرائح عملاء وأداء موردين من بياناتك المسجلة بس — اللي ناقص بنقول إنه ناقص، مش بنخترعه. ' + 'المرتجعات والتوصيل والموافقات والميزانيات والأهداف سجلات محلية على الجهاز ده.</p></div>' + '<div class="qp-hero-side"><b>المصدر: ' + esc(rep.source) + '</b><span>' + rep.rows + ' صف بيع · جودة البيانات ' + dq.score + '/100 (' + esc(dq.grade) + ')</span></div></div>';
    if (lastMsg) h += '<div class="qp-flash" role="status">' + esc(lastMsg) + '</div>';
    /* بانر البوابة بنواقص الشاشة دي بس (الكاش/المورد مش شرط لتقرير جودة) */
    try {
      if (root.QDataGate && dq.dataGate) {
        var gateView = Object.assign({}, dq.dataGate, { missing: (dq.dataGate.missing || []).filter(function (m) {
          return ['cash-unknown', 'cash-unconfirmed', 'supplier-missing', 'lead-missing'].indexOf(m.key) < 0;
        }) });
        h += root.QDataGate.banner(gateView);
      }
    } catch (e) {}
    h += '<section class="qp-card"><h2 class="qp-h2">التقرير الموحد</h2><div class="qp-grid">' + stat(money(t.revenue) + ' ج', 'إيراد (' + t.orders + ' عملية)') + stat(t.margin == null ? 'غير محسوب' : money(t.margin) + ' ج', 'هامش' + (t.marginPct == null ? '' : ' (' + t.marginPct + '%)'), true) + stat(money(t.due) + ' ج', 'آجل مستحق') + stat(money(t.avgOrder) + ' ج', 'متوسط العملية') + stat(t.costCoveragePct + '%', 'تغطية التكلفة') + stat(String(al.total), 'تنبيهات مجمعة (حرجة ' + al.groups.critical + ')') + '</div>' + '<p class="qp-small">' + esc(rep.note) + '</p>';
    if (rep.byItem.length) {
      h += '<div class="qp-tablewrap"><table class="qp-table"><thead><tr><th>الصنف</th><th>كمية</th><th>إيراد</th><th>حصة</th><th>هامش</th></tr></thead><tbody>' + rep.byItem.slice(0, 10).map(function (it) {
          return '<tr><td>' + esc(it.name) + '</td><td class="qp-num">' + it.qty + '</td><td class="qp-num">' + money(it.revenue) + ' ج</td><td class="qp-num">' + it.sharePct + '%</td><td class="qp-num">' + (it.marginPct == null ? 'غير معروف' : it.marginPct + '%') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    } else h += '<div class="qp-empty">مفيش مبيعات مسجلة لسه — سجّل أول عملية وهتظهر هنا فورًا.</div>'; h += '</section>';
    h += '<section class="qp-card"><h2 class="qp-h2">اسأل بياناتك</h2>' + '<div class="qp-form"><label class="qp-field"><span>سؤالك (عربي أو إنجليزي)</span>' + '<input class="qp-input" id="piAsk" placeholder="مثال: إيه أفضل صنف؟ / What is our margin?"></label></div>' + '<button type="button" class="qp-btn qp-primary" data-pi-act="ask">اسأل</button>';
    if (lastAnswer) {
      h += '<div class="qp-note qp-info"><b>الإجابة:</b> ' + esc(lastAnswer.answer) + '<br><span class="qp-small">المصدر: ' + esc(lastAnswer.source) + '</span></div>';
    } h += '</section>';
    h += '<section class="qp-card"><h2 class="qp-h2">أداء الموردين</h2>';
    if (!sup.sufficient) h += '<div class="qp-note qp-warn">' + esc(sup.msg) + '</div>';
    if (sup.suppliers.length) {
      h += '<ul class="qp-list">' + sup.suppliers.slice(0, 10).map(function (s) {
        return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(s.supplier) + '</b><span>' + s.orders + ' أمر شراء · مشتريات ' + money(s.spend) + ' ج · ' + esc(s.status) + '</span></div>' + (s.score == null ? badge('بيانات غير كافية', 'warn') : badge('نقاط ' + s.score, s.score >= 85 ? 'ok' : s.score >= 65 ? 'warn' : 'err')) + '</li>';
      }).join('') + '</ul>';
    }
    h += '<p class="qp-small">المصدر: ' + esc(sup.source) + ' — التقييمات الجاهزة مش بتتستخدم.</p></section>';
    h += '<section class="qp-card"><h2 class="qp-h2">شرائح العملاء RFM</h2>';
    if (seg.segments.length) { h += '<div class="qp-chips">' + seg.segments.map(function (s) {
        return '<span class="qp-chip">' + esc(s.segment) + ' <b>' + s.customers + '</b> · ' + money(s.revenue) + ' ج</span>';
      }).join('') + '</div><ul class="qp-list">' + seg.customers.slice(0, 8).map(function (c) {
        return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(c.customer) + '</b><span>' + money(c.monetary) + ' ج · ' + c.frequency + ' عملية · آخر شراء ' + esc(c.lastDate || 'غير معروف') + ' · R' + c.R + ' F' + c.F + ' M' + c.M + '</span></div>' + badge(c.segment, 'coral') + '</li>';
      }).join('') + '</ul>';
    } else h += '<div class="qp-empty">مفيش عملاء مسميين في المبيعات لسه.</div>';
    if (seg.note) h += '<p class="qp-small">' + esc(seg.note) + '</p>'; h += '</section>';
    h += '<section class="qp-card"><h2 class="qp-h2">تنبيهات مجمعة (بدون تكرار)</h2>';
    h += al.alerts.length ? '<ul class="qp-list">' + al.alerts.slice(0, 15).map(function (a) {
      return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(a.title) + '</b><span>' + esc(a.detail) + ' · المصدر: ' + esc(a.sources.join('، ')) + (a.count > 1 ? ' · اتكرر ' + a.count + ' مرة واتجمع' : '') + '</span></div>' + badge(a.severity === 'critical' ? 'حرج' : a.severity === 'warn' ? 'تحذير' : 'معلومة', a.severity === 'critical' ? 'err' : a.severity === 'warn' ? 'warn' : '') + '</li>';
    }).join('') + '</ul>' : '<div class="qp-empty">' + (dq.dataGate && dq.dataGate.canJudge
      ? 'مفيش تنبيهات دلوقتي على البيانات المسجلة الكافية للحكم.'
      : 'مش قادرين نقول مفيش تنبيهات لسه — البيانات مش كفاية للحكم. سجّل أصناف ومبيعات الأول؛ غياب التنبيه هنا نقص بيانات مش طمأنة.') + '</div>';
    h += '<h3 class="qp-h3">مدرب جودة البيانات — ' + dq.score + '/100 (' + esc(dq.grade) + ')</h3>';
    h += dq.issues.length ? '<ul class="qp-bullets">' + dq.issues.slice(0, 6).map(function (i) { return '<li><b>' + esc(i.message) + '</b> — ' + esc(i.fix) + '</li>';
    }).join('') + '</ul>' : '<p class="qp-muted">' + (dq.dataGate && dq.dataGate.canJudge
      ? 'مفيش مشاكل جودة مكتشفة في الأصناف والمبيعات المسجلة اللي اتفحصت.'
      : 'مش قادرين نقول مفيش مشاكل جودة: لسه مفيش بيانات كفاية تتفحص — سجّل أصناف ومبيعات الأول.') + '</p>'; h += '</section>';
    h += '<section class="qp-card"><h2 class="qp-h2">مرتجعات / ضمان / إصلاح (' + cs.open + ' مفتوحة، ' + cs.overdue + ' متأخرة)</h2>' + '<div class="qp-form">' + '<label class="qp-field"><span>النوع</span><select class="qp-input" id="piCaseType">' + Object.keys(CASE_TYPES).map(function (k) { return '<option value="' + k + '">' + CASE_TYPES[k] + '</option>'; }).join('') + '</select></label>' + '<label class="qp-field"><span>العنوان/الصنف</span><input class="qp-input" id="piCaseTitle"></label>' + '<label class="qp-field"><span>العميل</span><input class="qp-input" id="piCaseCustomer"></label>' + '<label class="qp-field"><span>المبلغ (ج)</span><input class="qp-input" id="piCaseAmount" type="number" min="0"></label>' + '<label class="qp-field"><span>موعد الاستحقاق</span><input class="qp-input" id="piCaseDue" type="date"></label></div>' + '<button type="button" class="qp-btn qp-navy" data-pi-act="add-case">ضيف حالة</button>';
    h += cs.cases.length ? '<ul class="qp-list">' + cs.cases.slice(0, 10).map(function (c) {
      return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(c.typeLabel) + ': ' + esc(c.title) + '</b><span>' + esc(c.customer || 'بدون عميل') + ' · ' + money(c.amount) + ' ج' + (c.dueDate ? ' · استحقاق ' + c.dueDate : '') + '</span></div>' + badge(c.statusLabel, c.overdue ? 'err' : isOpenCase(c) ? 'warn' : 'ok') + (isOpenCase(c) ? '<button type="button" class="qp-btn qp-sm" data-pi-act="resolve-case" data-id="' + esc(c.id) + '">اتحلت</button>' : '') + '</li>';
    }).join('') + '</ul>' : '<div class="qp-empty">مفيش حالات مسجلة.</div>'; h += '</section>';
    h += '<section class="qp-card"><h2 class="qp-h2">التوصيل المحلي (' + dl.active + ' نشطة، ' + dl.late + ' متأخرة)</h2>' + '<div class="qp-form">' + '<label class="qp-field"><span>العميل/الطلب</span><input class="qp-input" id="piDlvTitle"></label>' + '<label class="qp-field"><span>العنوان</span><input class="qp-input" id="piDlvAddress"></label>' + '<label class="qp-field"><span>رسوم التوصيل (ج)</span><input class="qp-input" id="piDlvFee" type="number" min="0"></label>' + '<label class="qp-field"><span>الموعد</span><input class="qp-input" id="piDlvEta" type="date"></label></div>' + '<button type="button" class="qp-btn qp-navy" data-pi-act="add-delivery">ضيف توصيلة</button>';
    h += dl.deliveries.length ? '<ul class="qp-list">' + dl.deliveries.slice(0, 10).map(function (d) { var next = (DELIVERY_FLOW[d.status] || [])[0];
      return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(d.title) + '</b><span>' + esc(d.address || 'بدون عنوان') + (d.eta ? ' · موعد ' + d.eta : '') + ' · رسوم ' + money(d.fee) + ' ج</span></div>' + badge(d.statusLabel, d.late ? 'err' : d.status === 'delivered' ? 'ok' : 'warn') + (next ? '<button type="button" class="qp-btn qp-sm" data-pi-act="advance-delivery" data-id="' + esc(d.id) + '" data-next="' + next + '">' + esc(DELIVERY_STATUSES[next]) + '</button>' : '') + '</li>';
    }).join('') + '</ul>' : '<div class="qp-empty">مفيش توصيلات مسجلة.</div>'; h += '</section>';
    h += '<section class="qp-card"><h2 class="qp-h2">موافقات شراء وميزانيات وأهداف</h2>' + '<div class="qp-form">' + '<label class="qp-field"><span>طلب شراء</span><input class="qp-input" id="piAprTitle"></label>' + '<label class="qp-field"><span>المورد</span><input class="qp-input" id="piAprSupplier"></label>' + '<label class="qp-field"><span>التصنيف</span><input class="qp-input" id="piAprCategory" placeholder="عام"></label>' + '<label class="qp-field"><span>المبلغ (ج)</span><input class="qp-input" id="piAprAmount" type="number" min="0"></label></div>' + '<button type="button" class="qp-btn qp-navy" data-pi-act="add-approval">اطلب موافقة</button> ' + '<span class="qp-small">المستويات تلقائية حسب المبلغ: ≤٥٠٠٠ مستوى، ≤٢٥٠٠٠ مستويين، أكبر ٣ مستويات — بالتسلسل.</span>';
    h += approvals.length ? '<ul class="qp-list">' + approvals.slice(0, 10).map(function (a) {
      return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(a.title) + '</b><span>' + money(a.amount) + ' ج · ' + esc(a.category) + ' ' + esc(a.period) + ' · ' + a.levels.map(function (l) { return esc(l.role) + ': ' + (l.status === 'approved' ? 'وافق' : l.status === 'rejected' ? 'رفض' : 'منتظر'); }).join(' ← ') + '</span></div>' + badge(a.status === 'approved' ? 'اتعتمد' : a.status === 'rejected' ? 'اترفض' : 'منتظر ' + a.levels[a.currentLevel].role, a.status === 'approved' ? 'ok' : a.status === 'rejected' ? 'err' : 'warn') + (a.status === 'pending' ? '<button type="button" class="qp-btn qp-sm qp-primary" data-pi-act="approve" data-id="' + esc(a.id) + '">موافقة</button>' + '<button type="button" class="qp-btn qp-sm qp-danger" data-pi-act="reject" data-id="' + esc(a.id) + '">رفض</button>' : '') + '</li>';
    }).join('') + '</ul>' : '<div class="qp-empty">مفيش طلبات موافقة.</div>';
    h += '<div class="qp-form">' + '<label class="qp-field"><span>تصنيف ميزانية</span><input class="qp-input" id="piBgtCategory"></label>' + '<label class="qp-field"><span>الشهر</span><input class="qp-input" id="piBgtPeriod" type="month" value="' + today(opts).slice(0, 7) + '"></label>' + '<label class="qp-field"><span>الحد (ج)</span><input class="qp-input" id="piBgtLimit" type="number" min="0"></label></div>' + '<button type="button" class="qp-btn" data-pi-act="set-budget">احفظ الميزانية</button>';
    if (budgets.length) h += '<ul class="qp-list">' + budgets.map(function (b) {
      return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(b.category) + ' — ' + esc(b.period) + '</b><span>ملتزم ' + money(b.committed) + ' من ' + money(b.limit) + ' ج · المتبقي ' + money(b.remaining) + ' ج</span>' + '<div class="qp-progress"><i style="width:' + Math.min(100, b.usedPct || 0) + '%"></i></div></div>' + badge((b.usedPct == null ? '—' : b.usedPct + '%'), b.over ? 'err' : b.usedPct >= 85 ? 'warn' : 'ok') + '</li>';
    }).join('') + '</ul>';
    h += '<div class="qp-form">' + '<label class="qp-field"><span>هدف جديد</span><input class="qp-input" id="piGoalTitle"></label>' + '<label class="qp-field"><span>القيمة المستهدفة</span><input class="qp-input" id="piGoalTarget" type="number" min="0"></label>' + '<label class="qp-field"><span>الحالي</span><input class="qp-input" id="piGoalCurrent" type="number" min="0"></label>' + '<label class="qp-field"><span>الوحدة</span><input class="qp-input" id="piGoalUnit" placeholder="ج"></label></div>' + '<button type="button" class="qp-btn" data-pi-act="add-goal">ضيف هدف</button>';
    if (goals.length) h += '<ul class="qp-list">' + goals.map(function (g) {
      return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(g.title) + '</b><span>' + money(g.current) + ' / ' + money(g.target) + ' ' + esc(g.unit) + ' · المتبقي ' + money(g.remaining) + '</span>' + '<div class="qp-progress"><i style="width:' + g.progressPct + '%"></i></div></div>' + badge(g.progressPct + '%', g.done ? 'ok' : g.overdue ? 'err' : 'coral') + '</li>';
    }).join('') + '</ul>'; h += '</section>';
    h += '<section class="qp-card"><h2 class="qp-h2">الخط الزمني للتدقيق</h2>' + '<p class="qp-small">بيجمع QStaff.audit مع سجل الشاشة دي المحلي — الأحدث الأول.</p>';
    h += timeline.entries.length ? '<ul class="qp-list">' + timeline.entries.map(function (e) {
      return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(e.action) + '</b><span>' + esc(e.detail) + ' · ' + esc(String(e.at).slice(0, 16).replace('T', ' ')) + ' · ' + esc(e.actor) + '</span></div>' + badge(e.source) + '</li>';
    }).join('') + '</ul>' : '<div class="qp-empty">مفيش أحداث تدقيق لسه.</div>'; h += '</section></div>';
    return h;
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function rerender() { try { var r = document.querySelector('#piRoot');
      if (r && r.parentNode) { r.parentNode.innerHTML = view(); bind(); }
    } catch (e) {}
  }
  function bind() { if (typeof document === 'undefined') return;
    var rootEl = document.querySelector('#piRoot');
    if (!rootEl || rootEl.__piBound) return; rootEl.__piBound = true; rootEl.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest && ev.target.closest('[data-pi-act]');
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute('data-pi-act'), id = btn.getAttribute('data-id'), r = null;
      if (act === 'ask') { lastAnswer = ask(val('piAsk')); lastMsg = ''; }
      else if (act === 'add-case') r = addCase({ type: val('piCaseType'), title: val('piCaseTitle'), customer: val('piCaseCustomer'), amount: val('piCaseAmount'), dueDate: val('piCaseDue') });
      else if (act === 'resolve-case') r = updateCase(id, { status: 'resolved' });
      else if (act === 'add-delivery') r = addDelivery({ title: val('piDlvTitle'), address: val('piDlvAddress'), fee: val('piDlvFee'), eta: val('piDlvEta') });
      else if (act === 'advance-delivery') r = setDeliveryStatus(id, btn.getAttribute('data-next'));
      else if (act === 'add-approval') r = createApproval({ title: val('piAprTitle'), supplier: val('piAprSupplier'), category: val('piAprCategory'), amount: val('piAprAmount') });
      else if (act === 'approve') r = decideApproval(id, 'approve'); else if (act === 'reject') r = decideApproval(id, 'reject');
      else if (act === 'set-budget') r = setBudget({ category: val('piBgtCategory'), period: val('piBgtPeriod'), limit: val('piBgtLimit') });
      else if (act === 'add-goal') r = addGoal({ title: val('piGoalTitle'), target: val('piGoalTarget'), current: val('piGoalCurrent'), unit: val('piGoalUnit') });
      if (r) lastMsg = r.ok ? (r.warning || 'اتسجل محليًا ✓') : r.msg; rerender();
    });
  }
  function render() { if (typeof document !== 'undefined') setTimeout(bind, 0);
    return view();
  }
  /* تبديل حساب: تصفير إجابة المساعد والفلاش فورًا (المخزن اتبدّل قبل الحدث،
     فأي قراءة هنا من حساب B وأي كتابة ممنوعة أثناء التصفير). الشاشة
     المفتوحة بتتمسح مدخلاتها (سؤال/مسودات فورم لم تُرسل) ثم يُعاد رسمها من
     B، ولو فشل الرسم تتفرّغ بدل عرض تحليل A تحت B. */
  function resetAccountMemory() {
    lastMsg = ''; lastAnswer = null;
    if (typeof document !== 'undefined') {
      var rootEl = null;
      try { rootEl = document.querySelector('#piRoot'); } catch (e) {}
      if (rootEl) {
        try {
          if (rootEl.querySelectorAll) rootEl.querySelectorAll('input, textarea, select').forEach(function (el) {
            if (el.type === 'checkbox' || el.type === 'radio') el.checked = false;
            else el.value = '';
          });
        } catch (e) {}
        if (!rootEl.parentNode) { try { rootEl.innerHTML = ''; } catch (e) {} }
        else {
          try { rerender(); }
          catch (e) { try { rootEl.innerHTML = ''; } catch (e2) {} }
        }
      }
    }
    return { ok: true };
  }
  try {
    if (root && typeof root.addEventListener === 'function') {
      root.addEventListener('qarar:account', resetAccountMemory);
    }
  } catch (e) {}
  function accountMemory() { return { lastMsg: lastMsg, lastAnswer: lastAnswer }; }
  var registered = false;
  function register() { if (registered) return true;
    try { if (root.QShell && root.QShell.registerScreen) { root.QShell.registerScreen('power-insights', { label: 'ذكاء وتقارير', group: 'أدوات', icon: 'team', render: render }); registered = true;
      }
    } catch (e) {}
    return registered;
  }
  var api = { FEATURES: FEATURES, KEY: KEY, CASE_TYPES: CASE_TYPES, CASE_STATUSES: CASE_STATUSES, DELIVERY_STATUSES: DELIVERY_STATUSES, report: report, supplierPerformance: supplierPerformance, rfm: rfm, customerSegments: rfm, addCase: addCase, updateCase: updateCase, listCases: listCases, caseSummary: caseSummary, addDelivery: addDelivery, setDeliveryStatus: setDeliveryStatus, listDeliveries: listDeliveries, deliverySummary: deliverySummary, createApproval: createApproval, decideApproval: decideApproval, listApprovals: listApprovals, setBudget: setBudget, budgetStatus: budgetStatus, addGoal: addGoal, updateGoal: updateGoal, listGoals: listGoals, auditTimeline: auditTimeline, dataQuality: dataQuality, qualityCoach: dataQuality, alerts: alerts, ask: ask, summary: summary, view: view, render: render, bind: bind, register: register, _setStorage: _setStorage, _reset: _reset, _load: load,
    _accountMemory: accountMemory, _resetAccountMemory: resetAccountMemory
  }; root.QPowerInsights = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api; register();
  if (typeof document !== 'undefined' && document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', register);
  }
})(typeof window !== 'undefined' ? window : globalThis);
