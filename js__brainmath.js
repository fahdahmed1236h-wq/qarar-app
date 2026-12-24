/* QARAR 2 — العقل الذكي: كل اقتراح بيتحسب بمعادلة مكتوبة من بيانات المحل نفسها.
   حتمي: نفس المدخلات تطلع نفس المخرجات بالظبط (مفيش عشوائية ولا ترتيب بيتغير). */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function fmt1(n) { return (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function fmt2(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function todayISO(off) { var d = new Date(); d.setDate(d.getDate() + (off || 0)); return window.QDay.iso(d); }
  function num(n, d) { var v = Number(n); return isFinite(v) ? v : (d || 0); }
  function pct(n) { return fmt1((Number(n) || 0) * 100) + '%'; }

  /* ---------- المدخلات القابلة للتعديل (بتتحفظ وتتكتب تحت كل معادلة) ---------- */
  var DEFAULTS = { orderCost: 150, holdRate: 0.2, z: 1.65, lead: 7, mapeWindow: 30 };
  function settings() {
    var s = {};
    try { s = window.QStore.kv('brain') || {}; } catch (e) { s = {}; }
    return Object.assign({}, DEFAULTS, s || {});
  }
  function weightsOf(S) { var w=(S&&S.weights)||{}; return {profit:num(w.profit,30),availability:num(w.availability,30),liquidity:num(w.liquidity,20),energy:num(w.energy,10),delivery:num(w.delivery,10)}; }
  /* الكاش الافتراضي معلّم صراحة — مش رقم مخترع صامت */
  function cashOf(S) { return (S && S.cashBudget != null && S.cashBudget !== '' && isFinite(Number(S.cashBudget))) ? Math.max(0, Number(S.cashBudget)) : 10000; }
  function cashStateOf(S) {
    if (!S || S.cashBudget == null || S.cashBudget === '' || !isFinite(Number(S.cashBudget))) return 'default';
    return S.cashBudgetSource === 'user' ? 'user' : 'unconfirmed';
  }
  function cashIsDefault(S) { return cashStateOf(S) !== 'user'; }
  /* بوابة كفاية البيانات على المدخلات الخام (مش rows المحولة: مهلتها الافتراضية ٧ ومخزونها
     المجهول بيبقى صفر في التحويل — البوابة لازم تشوف المجهول مجهول).
     الكاش المؤكد = اللي المستخدم كتبه بنفسه؛ الافتراضي/غير المؤكد بيقفل canRecommend. */
  function gateOf(d, S) {
    var input = (d && d.gateInput) || { items: [], salesRows: (d && d.sales) || [] };
    var opts = S ? { cash: cashOf(S), cashConfirmed: cashStateOf(S) === 'user',
      cashSource: cashStateOf(S) === 'user' ? 'user' : cashStateOf(S) } : {};
    try { if (window.QDataGate) return window.QDataGate.evaluate(input, opts); } catch (e) {}
    var ok = (input.items || []).length > 0 && (input.salesRows || []).length > 0;
    return { level: ok ? 'usable' : 'insufficient', canJudge: ok, canRecommend: false, missing: [],
      headline: 'البيانات الحالية مش كفاية لحكم موثوق', detail: '',
      nextStep: 'سجّل أصناف بالتكلفة والسعر والكمية وفواتير بيع حديثة وارجع هنا.' };
  }
  function gateBannerHtml(gate) {
    try { if (window.QDataGate && !fakeDataActive()) return window.QDataGate.banner(gate); } catch (e) {}
    return '';
  }
  function objectiveConfig(S) {
    var goal = S.goal || 'balanced';
    return { goal: goal, tradeoff: num(S.tradeoff, 0.5), weights: weightsOf(S), cash: cashOf(S),
      space: S.spaceBudget === '' || S.spaceBudget == null ? null : num(S.spaceBudget),
      orderCost: S.orderCost, holdRate: S.holdRate, z: S.z,
      /* سقف صلاحية احتمالي: هدف التوافر بيرفعه صراحة، السيولة/الربح بيوطوه */
      expiryServiceZ: S.expiryServiceZ != null ? num(S.expiryServiceZ)
        : goal === 'availability' ? 1.0 : goal === 'liquidity' ? 0 : goal === 'profit' ? 0.25 : 0.5,
      branchId: S.branchId || null, defaultLead: S.lead,
      energyBudget: S.energyBudget === '' || S.energyBudget == null ? null : num(S.energyBudget),
      capacityMinutes: S.capacityMinutes === '' || S.capacityMinutes == null ? null : num(S.capacityMinutes) };
  }
  /* تأكيد الكاش فعل مستخدم صريح، مش وجود رقم في الحقل:
     - كتابة فعلية في الحقل (حدث input بيعلّم data-cash-typed) = مؤكد بالكتابة.
     - ضغط «إعادة تحسين» = تأكيد صريح للرقم المعروض (بيتسجل confirm-button).
     - رقم ممتلئ مسبقًا (افتراضي/محسوب/غير مؤكد) واتساب زي ما هو، أو اتغير
       برمجيًا من غير كتابة، يفضل غير مؤكد وبيقفل الاعتماد.
     - رقم كان مؤكد قبل كده ولسه زي ما هو = مؤكد سابقًا بمصدره المحفوظ. */
  function cashFromScreen(S) {
    var el = $('bmCash');
    if (!el) return { cashBudget: S.cashBudget, cashBudgetSource: S.cashBudgetSource,
      cashConfirmedVia: S.cashConfirmedVia || null };
    var raw = String(el.value || '').replace(/[^\d.]/g, '');
    if (raw === '') return { cashBudget: null, cashBudgetSource: 'default', cashConfirmedVia: null };
    var value = Math.max(0, num(raw));
    var typed = !!(el.dataset && el.dataset.cashTyped === '1');
    var unchanged = S.cashBudget != null && S.cashBudget !== '' &&
      isFinite(Number(S.cashBudget)) && Math.abs(value - Number(S.cashBudget)) <= 0.004;
    if (typed) return { cashBudget: value, cashBudgetSource: 'user', cashConfirmedVia: 'typed' };
    if (unchanged && cashStateOf(S) === 'user')
      return { cashBudget: value, cashBudgetSource: 'user',
        cashConfirmedVia: S.cashConfirmedVia || 'previously-confirmed' };
    return { cashBudget: value, cashBudgetSource: 'unconfirmed', cashConfirmedVia: null };
  }
  /* إعدادات الشاشة الحالية (مش المحفوظة) للاعتماد/التصدير */
  function screenSettings() {
    var S = settings();
    if (!$('bmGoal') && !$('bmCash')) return S;
    var cash = cashFromScreen(S);
    var spaceRaw = String(($('bmSpace') || {}).value || '').replace(/[^\d.]/g, '');
    /* حقل فاضي/غير رقمي = القيمة المحفوظة زي ما هي، مش صفر صامت:
       مسح حقل نسبة التخزين مثلًا كان بيحوّلها 0 وبيتخزن عند الاعتماد. */
    function fieldNum(id, fallback) {
      var el = $(id);
      if (!el) return fallback;
      var raw = String(el.value == null ? '' : el.value).trim();
      if (raw === '') return fallback;
      var v = Number(raw.replace(/[^\d.\-]/g, ''));
      return isFinite(v) ? v : fallback;
    }
    var holdPct = fieldNum('bmH', null);
    var cap = fieldNum('bmCapacity', null);
    var batch = fieldNum('bmBatch', null);
    return Object.assign({}, S, {
      goal: ($('bmGoal') || {}).value || S.goal || 'balanced',
      tradeoff: fieldNum('bmTrade', num(S.tradeoff, 0.5)),
      weights: { profit: fieldNum('bmWProfit', weightsOf(S).profit), availability: fieldNum('bmWAvail', weightsOf(S).availability), liquidity: fieldNum('bmWLiq', weightsOf(S).liquidity), energy: fieldNum('bmWEnergy', weightsOf(S).energy), delivery: fieldNum('bmWDelivery', weightsOf(S).delivery) },
      cashBudget: cash.cashBudget,
      cashBudgetSource: cash.cashBudgetSource,
      cashConfirmedVia: cash.cashConfirmedVia,
      spaceBudget: spaceRaw === '' ? '' : Math.max(0, num(spaceRaw)),
      holdRate: holdPct == null ? S.holdRate : Math.max(0, holdPct) / 100,
      prodCapacity: cap == null ? S.prodCapacity : Math.max(0, cap),
      branchId: ($('bmBranch') || {}).value || S.branchId || null,
      prodBatch: batch == null ? S.prodBatch : Math.max(1, batch)
    });
  }
  var _objCache = { key: '', obj: null };
  function objectiveCacheKey(d, cfg) {
    var hash = 2166136261;
    d.rows.forEach(function (r) {
      var str = [r.id, r.stock, r.cost, r.price, r.lead, r.expiryDays, r.shelfLifeDays, r.size,
        Math.round(r.daily * 1000), r.qty90,
        (r.supplierOffers || []).length, (r.branchStock || []).length, (r.batches || []).length,
        r.energyPerUnit, r.minutesPerUnit, r.capacityLeft, r.maxOrderQty, r.onOrder || 0,
        (r.batches || []).reduce(function (a, b) { return a + num(b.qty); }, 0),
        (r.branchStock || []).reduce(function (a, b) { return a + num(b.stock != null ? b.stock : b.qty); }, 0)
      ].join(':');
      for (var i = 0; i < str.length; i++) { hash ^= str.charCodeAt(i); hash = Math.imul(hash, 16777619); }
    });
    return JSON.stringify(cfg) + '|' + d.rows.length + '|' + (d.sales || []).length + '|' + hash + '|' + Math.round(d.rev30 || 0);
  }
  function objectiveFor(d, S) {
    var cfg = objectiveConfig(S);
    var key = objectiveCacheKey(d, cfg);
    if (_objCache.key === key && _objCache.obj) return _objCache.obj;
    var obj = window.QDecision.objectivePlan(decisionItems(d), cfg);
    _objCache = { key: key, obj: obj };
    return obj;
  }
  function saveSettings(patch) {
    var s = Object.assign(settings(), patch || {});
    try { window.QStore.setKv('brain', s); } catch (e) {}
    return s;
  }

  /* ---------- أوامر شراء مفتوحة (on-order) ----------
     المصدر الحقيقي: أوامر CRM (crm.v1.pos، حالة «مفتوح») وأي D.purchaseOrders/D.pos.
     المستلم والملغي بره. المطابقة بالمعرف/SKU/الباركود، أو بالاسم لو الاسم وحيد
     غير غامض — الاسم المكرر أو غير الموجود بيتحسب «غير مربوط» ويظهر تحذيره،
     مش بيتلزق في صنف غلط ولا بيختفي صامت. الكمية = المطلوب − المستلم جزئيًا. */
  function normItemName(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }
  /* حالات مفتوحة من الأنظمة الثلاثة: CRM (مفتوح/جزئي) + purchasepro
     (مرسل/مستلم جزئي — المسودة لا تُخصم لأنها لم تُرسل) + purchasing
     (أمر شراء/مستلم جزئي). المستلم/المفوتر/الملغي خارج الحساب. */
  var PO_OPEN = { 'مفتوح': 1, 'open': 1, 'pending': 1, 'ordered': 1, 'approved': 1, 'partial': 1, 'جزئي': 1,
    'مستلم جزئيا': 1, 'مستلم جزئيًا': 1, 'مستلم جزئي': 1, 'مرسل': 1, 'أمر شراء': 1, 'sent': 1 };
  function kvRead(key) {
    try {
      var v = (window.QStore && window.QStore.kv) ? window.QStore.kv(key) : null;
      if (v && typeof v === 'object') return v;
      var raw = window.localStorage.getItem('qarar2.kv.' + key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  /* تطبيع أمر من أي نظام لشكل واحد {id,no,status,lines:[{itemId,item,qty,receivedQty}]}
     الاستلام في purchasepro/purchasing سجلات منفصلة، فبيتجمع على البند هنا —
     من غير ما نعدّل مخزن أي نظام. ده توحيد قراءة للسولفر، مش دمج كتابة. */
  function normalizePO(po, receipts, source) {
    var rawLines = Array.isArray(po.lines) ? po.lines : Array.isArray(po.items) ? po.items : [];
    var lines = rawLines.map(function (l) {
      var received = Math.max(0, num(l.receivedQty != null ? l.receivedQty
        : l.qtyReceived != null ? l.qtyReceived : l.received));
      (receipts || []).forEach(function (r) {
        if (!r || r.cancelled || String(r.poId) !== String(po.id)) return;
        (Array.isArray(r.lines) ? r.lines : []).forEach(function (rl) {
          var sameItem = (l.itemId != null && rl.itemId != null && String(rl.itemId) === String(l.itemId)) ||
            (l.itemId == null && normItemName(rl.name || rl.item) === normItemName(l.name || l.item) && normItemName(l.name || l.item));
          if (sameItem) received += Math.max(0, num(rl.qty));
        });
      });
      return { itemId: l.itemId || null, sku: l.sku || null, barcode: l.barcode || null,
        item: l.item || l.name || '', name: l.name || l.item || '',
        qty: num(l.qty), receivedQty: Math.min(num(l.qty), received) };
    });
    return { id: po.id, no: po.no, status: po.status, source: source, lines: lines };
  }
  function openPurchaseOrders(D) {
    var lists = [];
    var crm = kvRead('crm.v1');
    if (crm && Array.isArray(crm.pos)) lists.push({ pos: crm.pos, receipts: [], source: 'crm' });
    var pp = kvRead('purchasepro');
    if (pp && Array.isArray(pp.pos)) lists.push({ pos: pp.pos, receipts: pp.receipts || [], source: 'purchasepro' });
    var pu = kvRead('purchasing');
    if (pu && Array.isArray(pu.pos)) lists.push({ pos: pu.pos, receipts: pu.receipts || [], source: 'purchasing' });
    if (D && Array.isArray(D.purchaseOrders)) lists.push({ pos: D.purchaseOrders, receipts: [], source: 'doc' });
    if (D && Array.isArray(D.pos)) lists.push({ pos: D.pos, receipts: [], source: 'doc' });
    var seen = {}, out = [];
    lists.forEach(function (entry) {
      entry.pos.forEach(function (po) {
        if (!po || typeof po !== 'object' || po.cancelled) return;
        var status = String(po.status == null ? 'مفتوح' : po.status).trim().toLowerCase();
        if (!PO_OPEN[status]) return;
        /* مفتاح بمصدره: نفس الرقم في نظامين أمرين مختلفين، ونفس الأمر
           المكرر داخل نفس المصدر ما يتحسبش مرتين */
        var key = entry.source + ':' + String(po.id || po.no || '');
        if ((po.id || po.no) && seen[key]) return;
        if (po.id || po.no) seen[key] = 1;
        out.push(normalizePO(po, entry.receipts, entry.source));
      });
    });
    return out;
  }
  function onOrderMap(D, items) {
    var byKey = {}, byName = {}, nameCount = {};
    (items || []).forEach(function (it) {
      [it.id, it.sku, it.barcode].forEach(function (k) {
        if (k != null && String(k).trim() !== '' && !byKey[String(k)]) byKey[String(k)] = it.id;
      });
      var n = normItemName(it.name);
      if (n) { nameCount[n] = (nameCount[n] || 0) + 1; byName[n] = it.id; }
    });
    var map = {}, unmatchedLines = 0, unmatchedQty = 0;
    var pos = openPurchaseOrders(D);
    pos.forEach(function (po) {
      (Array.isArray(po.lines) ? po.lines : []).forEach(function (l) {
        if (!l) return;
        var qty = Math.max(0, num(l.qty) - Math.max(0,
          num(l.receivedQty != null ? l.receivedQty : l.qtyReceived != null ? l.qtyReceived : l.received)));
        if (!(qty > 0)) return;
        var ref = l.itemId != null ? l.itemId : l.id != null ? l.id : l.sku != null ? l.sku : l.barcode;
        var id = ref != null && byKey[String(ref)] ? byKey[String(ref)] : null;
        if (!id) {
          var n = normItemName(l.item != null ? l.item : l.name);
          if (n && nameCount[n] === 1) id = byName[n];
        }
        if (id) map[id] = (map[id] || 0) + qty;
        else { unmatchedLines++; unmatchedQty += qty; }
      });
    });
    return { map: map, openOrders: pos.length,
      unmatchedLines: unmatchedLines, unmatchedQty: Math.round(unmatchedQty * 100) / 100 };
  }

  /* ---------- قراءة البيانات الحقيقية ---------- */
  function data() {
    var D = {};
    try { D = window.QD.load() || {}; } catch (e) { D = {}; }
    var O = { employees: [], expenses: [] };
    try { O = window.QOps.load() || O; } catch (e) {}
    var items = D.items || [];
    /* نفس مصدر اللوحة: طلبات + فواتير كاشير من QD.salesRows — مش دفتر الطلبات لوحده */
    var orders = [];
    try { orders = window.QD.salesRows(D) || []; } catch (e) { orders = D.orders || []; }
    var from = todayISO(-89);
    var recent = orders.filter(function (o) { return o.date >= from; });
    var last30 = orders.filter(function (o) { return o.date >= todayISO(-29); });

    /* سلسلة الطلب اليومية لكل صنف (90 يوم، الأيام الفاضية = صفر) */
    var days = [];
    for (var i = 89; i >= 0; i--) days.push(todayISO(-i));
    var idx = {};
    days.forEach(function (d, i) { idx[d] = i; });
    var byItem = {}, alias = {};
    items.forEach(function (it) { byItem[it.id] = { item: it, qty: days.map(function () { return 0; }) }; alias[it.id] = it.id; });
    /* سطور الكاشير شايلة sku — لو مختلف عن id لازم يتربط، وإلا طلب الصنف بيختفي صامت */
    items.forEach(function (it) {
      if (it.sku && !alias[it.sku]) alias[it.sku] = it.id;
      if (it.barcode && !alias[it.barcode]) alias[it.barcode] = it.id;
    });
    recent.forEach(function (o) {
      if (idx[o.date] == null) return;
      (o.lines && o.lines.length ? o.lines : [o]).forEach(function (l) {
        var b = byItem[alias[l.itemId || l.sku || l.barcode]];
        if (b) b.qty[idx[o.date]] += num(l.qty);
      });
    });

    /* صافي الطلب: المرتجعات بتتخصم من سلسلة الطلب قبل التنبؤ/السولفر،
       وإلا المعدل بيتبالغ فيه ونشتري على طلب رجع لينا.
       الشكل الموجود فعلًا في الكود: إشعارات دائنة QRetail.creditNotes()
       (مخزن retail.cn في js__retail.js) بسطور {sku, qty, unitNet, base}
       وتاريخ at. الفواتير الملغية أصلًا بره QD.salesRows، والكمية السالبة
       في سطر بيع مش مستند مرتجع معتمد (dataQuality بيعلّمها خطأ) فمش
       بتتخصم هنا. سجل tx «مرتجع» نسخة من نفس الإشعار فمش بيتحسب تاني.
       الخصم بيتنسب ليوم الإشعار ويرجع لورا لأقرب أيام بيع سابقة لنفس
       الصنف (المرتجع بياكل من بيع حصل فعلًا) عشان السلسلة ما تبقاش سالبة؛
       اللي يزيد عن كل بيع النافذة بيتحسب unmatched وبيظهر، مش بيختفي. */
    Object.keys(byItem).forEach(function (id) {
      byItem[id].grossQty = byItem[id].qty.reduce(function (a, x) { return a + x; }, 0);
      byItem[id].returnsQty = 0; byItem[id].returnsUnmatchedQty = 0;
    });
    var creditNotes = [];
    try {
      if (window.QRetail && window.QRetail.creditNotes) creditNotes = window.QRetail.creditNotes() || [];
    } catch (e) { creditNotes = []; }
    if (!Array.isArray(creditNotes)) creditNotes = [];
    var retByItem = {}, retBaseByDate = {};
    var returnsInfo = { source: 'QRetail.creditNotes (إشعارات دائنة)', creditNotes: 0,
      qty90: 0, unmatchedQty: 0, qty30: 0, base30: 0 };
    creditNotes.slice().sort(function (a, b) {
      return String((a && (a.at || a.date)) || '') < String((b && (b.at || b.date)) || '') ? -1 : 1;
    }).forEach(function (cn) {
      if (!cn || typeof cn !== 'object') return;
      var date = String(cn.at || cn.date || '').slice(0, 10);
      if (idx[date] == null) return;
      returnsInfo.creditNotes++;
      (Array.isArray(cn.lines) ? cn.lines : []).forEach(function (l) {
        var qty = Math.max(0, num(l && l.qty));
        if (!(qty > 0)) return;
        var base = l.base != null ? num(l.base) : num(l.unitNet) * qty;
        returnsInfo.qty90 += qty;
        if (date >= todayISO(-29)) { returnsInfo.qty30 += qty; returnsInfo.base30 += base; }
        retBaseByDate[date] = (retBaseByDate[date] || 0) + base;
        var rid = alias[l.itemId || l.sku];
        var b = rid ? byItem[rid] : null;
        if (!b) { returnsInfo.unmatchedQty += qty; return; }
        b.returnsQty += qty;
        var agg = retByItem[rid] || (retByItem[rid] = { qty: 0, base: 0 });
        agg.qty += qty; agg.base += base;
        var remaining = qty;
        for (var j = idx[date]; j >= 0 && remaining > 0; j--) {
          var take = Math.min(Math.max(0, b.qty[j]), remaining);
          b.qty[j] -= take; remaining -= take;
        }
        if (remaining > 0) {
          b.returnsUnmatchedQty += remaining;
          returnsInfo.unmatchedQty += remaining;
        }
      });
    });

    /* تجميع إيراد/تكلفة كل صنف في مرور واحد — مش أصناف × فواتير (بيقتل الأداء عند 17.5 ألف صنف) */
    var revByItem = {}, cstByItem = {};
    recent.forEach(function (o) {
      (o.lines && o.lines.length ? o.lines : [o]).forEach(function (l) {
        var rid = alias[l.itemId || l.sku]; if (!rid) return;
        revByItem[rid] = (revByItem[rid] || 0) + num(l.total);
        cstByItem[rid] = (cstByItem[rid] || 0) + num(l.cost);
      });
    });
    /* إيراد الصنف صافي من قيمة المرتجع الفعلية (base الإشعار)، وتكلفته
       بتنقص بكمية المرتجع × تكلفة الصنف الحالية — الإشعار ما فيهوش تكلفة،
       فده تقريب معلن هنا مش رقم محاسبي دقيق. */
    items.forEach(function (it) {
      var agg = retByItem[it.id];
      if (!agg) return;
      revByItem[it.id] = (revByItem[it.id] || 0) - agg.base;
      cstByItem[it.id] = (cstByItem[it.id] || 0) - agg.qty * num(it.cost);
    });
    /* خرائط توصيل الحقول الموسعة: موردين بالاسم/المعرف، ودفعات QFood بالـsku */
    var supplierByKey = {};
    (D.suppliers || []).forEach(function (sp) {
      if (sp.id) supplierByKey[String(sp.id)] = sp;
      if (sp.name) supplierByKey[String(sp.name)] = sp;
    });
    var foodBatchesBySku = {};
    try {
      if (window.QFood && window.QFood.batches) window.QFood.batches().forEach(function (b) {
        if (num(b.qty) > 0) (foodBatchesBySku[b.sku] = foodBatchesBySku[b.sku] || []).push(
          { id: b.id || b.lot, qty: num(b.qty), expiryDate: b.expiry, branchId: b.branchId || b.branch || null });
      });
    } catch (e) {}
    var onOrderInfo = onOrderMap(D, items);
    function wiredFields(it) {
      var shelf = it.shelfLifeDays != null ? num(it.shelfLifeDays)
        : it.shelfLife != null ? num(it.shelfLife) : null;
      var offers = it.supplierOffers || it.supplierOptions || it.vendorOffers || it.offers || null;
      if (!Array.isArray(offers) || !offers.length) {
        /* روابط موردين من شاشة الأصناف (supplierLinks) بسعر مسجل = عروض حقيقية */
        var links = Array.isArray(it.supplierLinks) ? it.supplierLinks.filter(function (l) {
          return l && String(l.name || '').trim() && num(l.price) > 0;
        }) : [];
        offers = links.length ? links.map(function (l) {
          var sp = supplierByKey[String(l.name)] || {};
          return { supplierId: sp.id || l.name, name: l.name, cost: num(l.price),
            lead: num(l.lead) > 0 ? num(l.lead) : (num(sp.lead) > 0 ? num(sp.lead) : num(it.lead, 7)),
            moq: l.moq, packSize: l.packSize || it.packSize || it.pack,
            supplierFixedCost: l.supplierFixedCost, lineFixedCost: l.lineFixedCost,
            shelfLifeDays: shelf, priceBreaks: l.priceBreaks || l.discountTiers };
        }) : null;
      }
      var batches = it.batches || it.lots || it.batchStock || null;
      if (!Array.isArray(batches) || !batches.length)
        batches = foodBatchesBySku[it.sku || it.id] || foodBatchesBySku[it.id] || null;
      return {
        shelfLifeDays: shelf,
        supplierOffers: offers,
        branchStock: it.branchStock || it.stockByBranch || it.branchStocks || it.warehouseStock || null,
        batches: batches,
        energyPerUnit: it.energyPerUnit != null ? num(it.energyPerUnit)
          : it.kwhPerUnit != null ? num(it.kwhPerUnit)
          : it.energyKwhPerUnit != null ? num(it.energyKwhPerUnit) : null,
        minutesPerUnit: it.minutesPerUnit != null ? num(it.minutesPerUnit)
          : it.prepMinutesPerUnit != null ? num(it.prepMinutesPerUnit)
          : it.handlingMinutesPerUnit != null ? num(it.handlingMinutesPerUnit) : null,
        capacityLeft: it.capacityLeft != null ? num(it.capacityLeft)
          : it.remainingCapacity != null ? num(it.remainingCapacity) : null,
        capacityTotal: it.capacityTotal != null ? num(it.capacityTotal)
          : it.maxStock != null ? num(it.maxStock) : null,
        maxOrderQty: it.maxOrderQty != null ? num(it.maxOrderQty)
          : it.maxBuy != null ? num(it.maxBuy) : null,
        /* أمر شراء مفتوح مربوط بالصنف يسبق حقل onOrder اليدوي على الصنف
           (الاتنين مع بعض كانوا هيعدّوا نفس الكمية مرتين) */
        onOrder: num(onOrderInfo.map[it.id]) > 0 ? num(onOrderInfo.map[it.id])
          : Math.max(0, num(it.onOrder != null ? it.onOrder : it.onOrderQty != null ? it.onOrderQty
            : it.incomingQty != null ? it.incomingQty : it.openOrderQty)),
        onOrderSource: num(onOrderInfo.map[it.id]) > 0 ? 'أمر شراء مفتوح' : '',
        stockoutDays: Array.isArray(it.stockoutDays) ? it.stockoutDays
          : Array.isArray(it.stockout) ? it.stockout : null,
        promoDays: Array.isArray(it.promoDays) ? it.promoDays
          : Array.isArray(it.promo) ? it.promo : null
      };
    }
    var defaultLeadSetting = settings().lead;
    var rows = items.map(function (it) {
      var b = byItem[it.id];
      var q = b ? b.qty : days.map(function () { return 0; });
      var total = q.reduce(function (a, x) { return a + x; }, 0);
      var mean = total / days.length;
      var varc = q.reduce(function (a, x) { return a + (x - mean) * (x - mean); }, 0) / days.length;
      var sd = Math.sqrt(varc);
      var rev = revByItem[it.id] || 0, cst = cstByItem[it.id] || 0;
      var nz = q.filter(function (x) { return x > 0; });
      var nzMean = nz.length ? nz.reduce(function (a, x) { return a + x; }, 0) / nz.length : 0;
      var nzSd = nz.length > 1 ? Math.sqrt(nz.reduce(function (a, x) { return a + (x - nzMean) * (x - nzMean); }, 0) / nz.length) : 0;
      var adi = nz.length ? q.length / nz.length : null;
      var cvsq = nzMean > 0 ? (nzSd / nzMean) * (nzSd / nzMean) : 0;
      var wired = wiredFields(it);
      /* a15: المدة من الصنف ← leadCalc ← المورد (اسم/معرف/رابط) ← افتراضي
         الشاشة المعلّم؛ قبل كده num(it.lead,7) كان بيحوّل null لصفر وبيتجاهل
         المورد. والصلاحية الرقمية/expiryDaysCalc كانت بتضيع. والمعدل:
         سلسلة صفر + dailyCalc موجب (مبيعات كاشير 30 يوم) = معدل حقيقي. */
      var leadInfo = (window.QDecision && window.QDecision.resolveLead)
        ? window.QDecision.resolveLead(it, { suppliers: D.suppliers || [],
            defaultLead: defaultLeadSetting })
        : { lead: num(it.lead, 7), label: 'من الصنف/افتراضي', isDefault: it.lead == null };
      var dailyCalc = it.dailyCalc != null && isFinite(Number(it.dailyCalc)) ? Number(it.dailyCalc) : null;
      var dailyEff = mean > 0 ? mean : (dailyCalc > 0 ? dailyCalc : mean);
      var expiryEff = it.expiryDaysCalc != null && isFinite(Number(it.expiryDaysCalc)) ? Number(it.expiryDaysCalc)
        : it.expiryDays != null ? it.expiryDays
        : typeof it.expiry === 'number' ? it.expiry : null;
      var wk = weeksOf(q), wm = wk.length ? wk.reduce(function (a, x) { return a + x; }, 0) / wk.length : 0;
      var wsd = wk.length ? Math.sqrt(wk.reduce(function (a, x) { return a + (x - wm) * (x - wm); }, 0) / wk.length) : 0;
      return {
        id: it.id, sku: it.sku || it.id, name: it.name, cat: it.cat, cost: num(it.cost), price: num(it.price), stock: num(it.stock),
        lead: leadInfo.lead, leadSource: leadInfo.label, leadIsDefault: !!leadInfo.isDefault,
        daily: dailyEff, dailyCalc: dailyCalc,
        dailySource: mean > 0 ? 'من سلسلة مبيعات 90 يوم' : (dailyCalc > 0 ? 'من مبيعات آخر 30 يوم ÷ 30 (dailyCalc)' : 'مفيش مبيعات مسجلة'),
        dailyUnit: 'وحدة/يوم', sd: sd, qty90: total, rev90: rev, cost90: cst,
        /* طلب 90 يوم بوحدته: إجمالي − مرتجع = صافي (qty90 هو الصافي اللي
           السلسلة والتنبؤ شغالين عليه) */
        grossQty90: b ? b.grossQty : total, returnsQty90: b ? b.returnsQty : 0,
        netQty90: total, returnsUnmatchedQty90: b ? b.returnsUnmatchedQty : 0,
        demandUnit: 'وحدة',
        cv: wm > 0 ? wsd / wm : 0, wk: wk, wMean: wm, adi: adi, cvsq: cvsq, nzCount: nz.length,
        pattern: adi == null ? 'مفيش طلب' : (adi < 1.32 ? (cvsq < 0.49 ? 'منتظم' : 'متقلب') : (cvsq < 0.49 ? 'متقطع' : 'متقطع ومتقلب')),
        cover: dailyEff > 0 ? num(it.stock) / dailyEff : null,
        series: q, expiryDays: expiryEff, expiryDaysCalc: it.expiryDaysCalc != null ? it.expiryDaysCalc : null, expiryDate: it.expiryDate || (typeof it.expiry === 'string' ? it.expiry : null), size: it.size,
        supplier: it.supplier || it.supplierId || it.vendor,
        moq: it.moq, minOrder: it.minOrder, minOrderQty: it.minOrderQty, packSize: it.packSize || it.pack,
        fixedCost: it.fixedCost, orderFixedCost: it.orderFixedCost, lineFixedCost: it.lineFixedCost,
        supplierFixedCost: it.supplierFixedCost,
        shelfLifeDays: wired.shelfLifeDays, supplierOffers: wired.supplierOffers,
        branchStock: wired.branchStock, batches: wired.batches,
        energyPerUnit: wired.energyPerUnit, minutesPerUnit: wired.minutesPerUnit,
        capacityLeft: wired.capacityLeft, capacityTotal: wired.capacityTotal,
        maxOrderQty: wired.maxOrderQty, onOrder: wired.onOrder, onOrderSource: wired.onOrderSource,
        stockoutDays: wired.stockoutDays, promoDays: wired.promoDays
      };
    });

    var totRev90 = rows.reduce(function (a, r) { return a + r.rev90; }, 0);
    var sorted = rows.slice().sort(function (a, b) { return (b.rev90 - a.rev90) || a.name.localeCompare(b.name, 'ar'); });
    var cum = 0;
    sorted.forEach(function (r) {
      cum += r.rev90;
      r.share = totRev90 ? r.rev90 / totRev90 : 0;
      r.cumShare = totRev90 ? cum / totRev90 : 0;
      r.abc = r.cumShare <= 0.8 ? 'A' : (r.cumShare <= 0.95 ? 'B' : 'C');
      r.xyz = r.cv < 0.5 ? 'X' : (r.cv < 1 ? 'Y' : 'Z');
    });
    var aCount = sorted.filter(function (r) { return r.abc === 'A'; }).length;

    /* سلسلة إجمالي الطلب اليومي */
    var dailyTotal = days.map(function (d, i) { return rows.reduce(function (a, r) { return a + (byItem[r.id] ? byItem[r.id].qty[i] : 0); }, 0); });
    /* سلسلة إيراد يومي بالجنيه — سبركلاين المبيعات لازم يرسم جنيه مش وحدات */
    var dailyRevenue = days.map(function () { return 0; });
    recent.forEach(function (o) {
      if (idx[o.date] == null) return;
      dailyRevenue[idx[o.date]] += num(o.total); /* نفس مصدر rev30: إجمالي الفاتورة بعد الخصم */
    });
    Object.keys(retBaseByDate).forEach(function (date) {
      if (idx[date] != null) dailyRevenue[idx[date]] -= retBaseByDate[date];
    });

    /* تقسيم لأسابيع (7 أيام) — للطلب المتقطّع التقلب على اليوم بيبقى مضخّم، والأسبوع أدق */
    function weeksOf(series) {
      var out = [], n = series.length, start = n - Math.floor(n / 7) * 7;
      for (var i = start; i < n; i += 7) {
        var sum = 0; for (var j = i; j < i + 7 && j < n; j++) sum += series[j];
        out.push(sum);
      }
      return out;
    }
    function ma(n) { var s = dailyTotal.slice(-n); return s.reduce(function (a, x) { return a + x; }, 0) / s.length; }
    var ma7 = ma(7), ma30 = ma(30), ma90 = ma(90);

    /* MAPE أسبوعي: توقّع كل أسبوع بمتوسط الـ4 أسابيع اللي قبله */
    var weekly = weeksOf(dailyTotal);
    var errs = [], hit = 0;
    for (var k = 4; k < weekly.length; k++) {
      var pred = (weekly[k - 1] + weekly[k - 2] + weekly[k - 3] + weekly[k - 4]) / 4;
      var act = weekly[k];
      if (act > 0) { errs.push(Math.abs(pred - act) / act); hit++; }
    }
    var mape = errs.length ? errs.reduce(function (a, x) { return a + x; }, 0) / errs.length : null;

    /* التكاليف الثابتة من الموظفين والمصاريف */
    var payroll = (O.employees || []).filter(function (e) { return e.status === 'شغال'; }).reduce(function (a, e) { return a + num(e.salary); }, 0);
    var expenses = (O.expenses || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var fixed = payroll + expenses;

    /* متوسط هامش الوحدة من آخر 30 يوم */
    var q30 = Math.max(0, last30.reduce(function (a, o) { return a + num(o.qty); }, 0) - returnsInfo.qty30);
    var rev30 = Math.max(0, last30.reduce(function (a, o) { return a + num(o.total); }, 0) - returnsInfo.base30);
    var cst30 = last30.reduce(function (a, o) { return a + num(o.cost); }, 0);
    var contrib = q30 > 0 ? (rev30 - cst30) / q30 : 0;
    var avgPrice = q30 > 0 ? rev30 / q30 : 0;

    /* كاش 30 يوم */
    var paid30 = last30.filter(function (o) { return o.status === 'مدفوع'; }).reduce(function (a, o) { return a + num(o.total); }, 0);
    var collectRate = rev30 > 0 ? paid30 / rev30 : 0;
    var due = 0;
    try { due = num((window.QD.metrics(D) || {}).receivables); } catch (e) { due = 0; }
    var payables = 0;
    try { payables = num((window.QD.metrics(D) || {}).payables); } catch (e) { payables = (D.suppliers || []).reduce(function (a, s) { return a + num(s.balance); }, 0); }

    var stockValue = rows.reduce(function (a, r) { return a + r.stock * r.cost; }, 0);
    /* تعريف موحد: راكد = مخزون موجود وتغطيته فوق 60 يوم أو من غير بيع؛
       الفلوس الراكدة = قيمة الزيادة فوق 60 يوم بس، زي valueReport بالظبط */
    var slow = rows.filter(function (r) { return r.stock > 0 && (r.daily <= 0 || (r.cover != null && r.cover > 60)); });
    var slowValue = slow.reduce(function (a, r) {
      var excess = r.daily > 0 ? Math.max(0, r.stock - r.daily * 60) : r.stock;
      return a + excess * r.cost;
    }, 0);
    var factsCount = null;
    try { /* تعريف واحد: نفس classifyItem/انكماش التنبؤ بتاع التنبيهات والقيمة والتخفيض */
      if (window.QDecision && window.QDecision.itemFacts) {
        var _facts = window.QDecision.itemFacts(decisionItems({ rows: rows }), {});
        slow = _facts.filter(function (r) { return r.tiedCash > 0; });
        slowValue = slow.reduce(function (a, r) { return a + r.tiedCash; }, 0);
        factsCount = { atRisk: _facts.filter(function (r) { return r.isAtRisk; }).length,
          dead: _facts.filter(function (r) { return r.isDead; }).length,
          slowOnly: _facts.filter(function (r) { return r.isSlow; }).length };
      }
    } catch (e) {}

    var top20 = sorted.slice(0, Math.max(1, Math.round(sorted.length * 0.2)));
    var top20Share = totRev90 ? top20.reduce(function (a, r) { return a + r.rev90; }, 0) / totRev90 : 0;

    /* طلب كل فرع من مبيعات آخر 90 يوم (حقل branch على الفاتورة) */
    var branchQty = {};
    recent.forEach(function (o) { var b = o.branch || ''; if (b) branchQty[b] = (branchQty[b] || 0) + num(o.qty); });
    var branchDaily = Object.keys(branchQty).map(function (b) {
      return { id: b, name: b, daily: branchQty[b] / days.length, stock: 0 };
    }).sort(function (a, b) { return b.daily - a.daily; });
    /* فواتير متوقعة لكل يوم أسبوع: متوسط آخر 90 يوم لنفس اليوم */
    var wdSum = [0, 0, 0, 0, 0, 0, 0], wdCnt = [0, 0, 0, 0, 0, 0, 0];
    var invByDate = {};
    recent.forEach(function (o) { invByDate[o.date] = (invByDate[o.date] || 0) + 1; });
    days.forEach(function (dt) {
      var wd = new Date(dt + 'T12:00:00').getDay();
      wdSum[wd] += invByDate[dt] || 0; wdCnt[wd]++;
    });
    var wdNames = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var weekdayInvoices = wdNames.map(function (n, i) {
      return { day: n, expectedInvoices: wdCnt[i] ? wdSum[i] / wdCnt[i] : 0 };
    });
    var staffNames = (O.employees || []).filter(function (e) { return e.status === 'شغال' && e.name; })
      .map(function (e) { return e.name; });

    /* فواتير بيع موحدة (عميل/تاريخ/قيمة/آجل) لتنبيه اختفاء العملاء وإرسال طلبات اليوم */
    var sales = [];
    try { sales = window.QD.salesRows(D) || []; } catch (e) { sales = []; }
    /* منتجات بوصفات BOM موجودة فعلًا في التطبيق (QFood) — من غير وصفات مفيش إنتاج وهمي */
    var bySku = {};
    rows.forEach(function (r) { bySku[r.sku] = r; bySku[r.id] = r; });
    var products = [];
    try {
      products = (window.QFood && window.QFood.recipes ? window.QFood.recipes() : []).map(function (rc) {
        var out = bySku[rc.sku] || {};
        var outQty = Math.max(1, num(rc.outputQty, 1));
        return {
          id: rc.id, name: rc.name || out.name || rc.sku,
          daily: num(out.daily), stock: num(out.stock),
          bom: (rc.components || []).map(function (c) {
            var m = bySku[c.sku] || {};
            return { id: c.sku, name: c.label || m.name || c.sku, qtyPer: num(c.qty) / outQty, stock: num(m.stock), cost: num(m.cost) };
          })
        };
      });
    } catch (e) { products = []; }

    /* جودة/ربط البيانات: اكتمال وتطابق وحداثة — مش مجرد وجود سجل */
    var seenSku = {}, dupSku = 0;
    items.forEach(function (it) { var k = String(it.sku || it.id || '').trim(); if (k && seenSku[k]) dupSku++; seenSku[k] = 1; });
    var unknownLines = 0, totalLines = 0;
    recent.forEach(function (o) {
      (o.lines && o.lines.length ? o.lines : [o]).forEach(function (l) {
        totalLines++; if (!alias[l.itemId || l.sku]) unknownLines++;
      });
    });
    var lastSaleDate = orders.reduce(function (a, o) { return o.date > a ? o.date : a; }, '');
    var quality = {
      itemsTotal: items.length,
      itemsComplete: items.filter(function (it) { return it.name && num(it.cost) > 0 && num(it.price) > 0; }).length,
      itemsNoCat: items.filter(function (it) { return !it.cat; }).length,
      dupSku: dupSku, unknownLines: unknownLines, totalLines: totalLines,
      lastSaleDate: lastSaleDate,
      lastSaleAgeDays: lastSaleDate ? Math.max(0, Math.round((new Date(todayISO(0)) - new Date(lastSaleDate)) / 86400000)) : null,
      customersNoPhone: (D.customers || []).filter(function (c) { return !c.phone; }).length,
      suppliersNoPhone: (D.suppliers || []).filter(function (c) { return !c.phone; }).length
    };
    try { if (window.QD.dataQuality) quality.dq = window.QD.dataQuality(D); } catch (e) {}
    var gateInput = { items: items, suppliers: D.suppliers || [], salesRows: sales,
      demo: D.demo === true, corrupt: D.corrupt === true };
    return {
      gateInput: gateInput, gate: gateOf({ gateInput: gateInput }),
      quality: quality, dailyRevenue: dailyRevenue, returnsInfo: returnsInfo,
      sales: sales, products: products, recentOrders: recent, profile: D.profile || {}, suppliersCount: (D.suppliers || []).length, customersCount: (D.customers || []).length, branchesCount: (D.branches || []).length,
      branchDaily: branchDaily, weekdayInvoices: weekdayInvoices, staffNames: staffNames,
      weekly: weekly, top20Share: top20Share, top20N: top20.length,
      rows: rows, sorted: sorted, days: days, dailyTotal: dailyTotal, totRev90: totRev90, aCount: aCount,
      ma7: ma7, ma30: ma30, ma90: ma90, mape: mape, mapeN: hit,
      payroll: payroll, expenses: expenses, fixed: fixed, contrib: contrib, avgPrice: avgPrice,
      q30: q30, rev30: rev30, cst30: cst30, paid30: paid30, collectRate: collectRate,
      due: due, payables: payables, stockValue: stockValue, slowValue: slowValue, slowCount: slow.length, factsCount: factsCount,
      revPrev30: orders.filter(function (o) { return o.date >= todayISO(-59) && o.date < todayISO(-29); }).reduce(function (a, o) { return a + num(o.total); }, 0),
      onOrderInfo: onOrderInfo,
      branchNames: (D.branches || []).map(function (b) { return b.name || b.id; }).filter(Boolean),
      categories: Object.keys(rows.reduce(function (a, r) { if (r.cat) a[r.cat] = (a[r.cat] || 0) + 1; return a; }, {})).length
    };
  }

  /* ---------- المعادلات (كل واحدة بتاخد أرقام وترجّع نتيجة + مدخلاتها) ---------- */
  function eoq(annualDemand, orderCost, unitCost, holdRate) {
    var H = unitCost * holdRate;
    if (!(annualDemand > 0) || !(H > 0)) return { ok: false };
    return { ok: true, H: H, value: Math.sqrt((2 * annualDemand * orderCost) / H), orders: annualDemand / Math.sqrt((2 * annualDemand * orderCost) / H) };
  }
  function safetyStock(z, sd, lead) { return z * sd * Math.sqrt(lead); }
  function rop(daily, lead, ss) { return daily * lead + ss; }
  function breakEven(fixed, contrib) { return contrib > 0 ? fixed / contrib : null; }
  function cashForecast(collectRate, rev30, fixed) { return collectRate * rev30 - fixed; }

  /* ---------- عرض ---------- */
  function head(t, d, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + d + '</div></div><div style="display:flex;gap:8px;align-items:center">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num" data-q-key="' + esc(label) + '">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function eqCard(o) {
    return '<div class="panel" style="padding:14px 16px">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">' +
      '<div><b style="font-size:13.5px">' + esc(o.title) + '</b>' +
      '<div class="mono" dir="ltr" style="font-size:11.5px;color:var(--gold);margin-top:6px;letter-spacing:0">' + esc(o.formula) + '</div></div>' +
      (o.go ? '<button class="btn sm" data-brain-go="' + esc(o.go) + '">' + esc(o.goLabel || 'افتح الشاشة') + '</button>' : '') + '</div>' +
      '<div style="margin-top:10px;font-size:11.5px;color:var(--muted);line-height:2">' + o.inputs.map(function (x) {
        return '<div style="display:flex;justify-content:space-between;gap:10px;border-top:1px solid var(--border);padding:3px 0"><span>' + esc(x[0]) + '</span><b class="mono" dir="ltr" style="color:var(--text)">' + esc(x[1]) + '</b></div>';
      }).join('') + '</div>' +
      '<div style="margin-top:10px;padding:10px 12px;border-radius:9px;background:var(--surface-2);border:1px solid rgba(216,183,120,.3)">' +
      '<div style="font-size:11px;color:var(--dim)">النتيجة</div><div style="font-size:15px;color:var(--gold);margin-top:2px">' + o.result + '</div>' +
      (o.note ? '<div style="font-size:11px;color:var(--muted);margin-top:6px;line-height:1.9">' + o.note + '</div>' : '') + '</div></div>';
  }

  function avgOf(rows, k) {
    var v = rows.filter(function (r) { return r[k] != null && isFinite(r[k]); });
    return v.length ? v.reduce(function (a, r) { return a + r[k]; }, 0) / v.length : 0;
  }
  function countPattern(rows, p) { return rows.filter(function (r) { return r.pattern === p; }).length; }


  /* لوحة السولفر: عدادات وفحوص وتشغيلات حقيقية من آخر تشغيل — مش أرقام عرض */
  function solverHtml(obj) {
    var sv = obj.solver || (obj.plan && obj.plan.solver);
    if (!sv) return '';
    var planRows = (obj.plan && obj.plan.rows) || [];
    var fcShare = planRows.length ? Math.round(planRows.filter(function (r) { return r.confidence === 'عالية' || r.confidence === 'متوسطة'; }).length / planRows.length * 100) : null;
    var counters = [[fmt(sv.variables), 'متغير قرار (شرائح)'], [fmt(sv.hardConstraints), 'قيد صلب'],
      [fmt(sv.softConstraints), 'قيد لين'], [fmt1(sv.gapPct) + '%', 'فجوة الحل عن حد أعلى مرخّي'],
      [fcShare == null ? '—' : fmt(fcShare) + '%', 'أصناف بثقة تنبؤ متوسطة/عالية'], [fmt(sv.runtimeMs) + 'ms', 'وقت التشغيل'],
      [fmt(sv.starts), 'بداية بحث'], [fmt(sv.iterations), 'تبديل اتفحص']];
    var rules = sv.hardRules.map(function (r) { return '<span class="q-rule hard">' + esc(r.name) + ' ×' + fmt(r.count) + '</span>'; }).join('') +
      sv.softRules.map(function (r) { return '<span class="q-rule soft">' + esc(r.name) + ' ×' + fmt(r.count) + '</span>'; }).join('');
    var binds = sv.binding.map(function (b) {
      return '<div class="q-bind' + (b.binding ? ' on' : '') + '"><span>' + esc(b.name) + (b.binding ? ' — قافل' : '') + '</span>' +
        '<i><em style="width:' + Math.min(100, b.pct) + '%"></em></i><b>' + fmt1(b.pct) + '%</b><small>فاضي ' + fmt(b.slack) + '</small></div>';
    }).join('');
    var maxObj = Math.max.apply(null, sv.runs.map(function (r) { return r.objective; }).concat([1]));
    var runs = sv.runs.slice(0, 8).map(function (r, i) {
      return '<div class="q-run" style="--q-d:' + (i * 70) + 'ms"><span>' + esc(r.name) + '</span>' +
        '<i><em style="width:' + Math.max(4, Math.round(Math.max(0, r.objective) / maxObj * 100)) + '%"></em></i>' +
        '<b>' + fmt(r.objective) + '</b><small>' + fmt(r.runtimeMs) + 'ms ✓</small></div>';
    }).join('');
    var bt = sv.checks.backtest
      ? 'باك تست آخر 14 يوم على ' + fmt(sv.checks.backtest.items) + ' صنف: خطأ توقع ' + fmt1(sv.checks.backtest.mapePct) + '%'
      : 'باك تست: ناقص بيانات — محتاج 28 يوم مبيعات على الأقل';
    var parts = sv.parts;
    return '<div class="q-solver"><div class="q-solver-head"><div><small>محرك التحسين — بحث متعدد البدايات + تحسين محلي</small>' +
      '<b>قرار واحد تحت كل القيود، بفجوة معلنة</b></div><span class="chip gold">أفق ' + fmt(obj.horizonDays) + ' يوم</span></div>' +
      '<div class="q-solver-counters">' + counters.map(function (c) {
        return '<div><b>' + c[0] + '</b><small>' + c[1] + '</small></div>';
      }).join('') + '</div>' +
      '<div class="q-rules">' + rules + '</div>' +
      (binds ? '<div class="q-binds">' + binds + '</div>' : '') +
      '<div class="q-solver-grid"><div><h4>تشغيلات البحث</h4>' + runs + '</div>' +
      '<div><h4>فحوص قبل الاعتماد</h4><ul class="q-checks">' +
      '<li>' + (sv.checks.feasible ? '✓' : '×') + ' جدوى: القيود الصلبة ' + (sv.checks.feasible ? 'مش مكسورة' : 'مكسورة — ما تعتمدش') + '</li>' +
      '<li>' + (sv.checks.invalidItems ? '!' : '✓') + ' وحدات وأبعاد: ' + fmt(sv.checks.invalidItems) + ' صنف بسعر/تكلفة ناقصة</li>' +
      '<li>✓ سقوف صلاحية مطبقة على ' + fmt(sv.checks.expiryCapsApplied) + ' صنف</li>' +
      '<li>' + (sv.checks.energyKnownItems ? '✓' : '!') + ' طاقة معروفة لـ' + fmt(sv.checks.energyKnownItems) + '/' + fmt(sv.items) + ' صنف' + (sv.checks.energyKnownItems ? '' : ' — وزن الطاقة مش هيأثر لحد ما تسجلها') + '</li>' +
      '<li>• ' + esc(bt) + '</li>' +
      '<li>• توافر بعد وصول الطلب: ' + fmt1(sv.availabilityPct) + '%</li></ul>' +
      '<h4>المقايضة بالأرقام</h4><p class="q-trade">ربح متوقع (مساهمة هدف) ' + fmt(parts.profit) + ' · توافر ' + fmt(parts.availability) +
      ' · تسليم ' + fmt(parts.delivery) + ' · سيولة ' + fmt(parts.liquidity) + ' · طاقة ' + fmt(parts.energy) +
      ' · عقوبات لينة ' + fmt(parts.soft - sv.softPenalty) + ' — دي مساهمات دالة هدف تقديرية على افتراض بيع الكميات المتوقعة بمعدل طلبك المسجل وبالأسعار والتكاليف الحالية، مش ربح محقق ولا فلوس مضمونة.</p></div></div></div>';
  }

  /* خطة شراء بالسولفر — قيود صلبة/لينة وأهداف موزونة */
  function decisionPanel(d, S) {
    if (!window.QDecision) return '';
    var budget = cashOf(S);
    var items = decisionItems(d);
    /* إعداد قرار منظم: هدف + قيود (كاش/مساحة) + مقايضة — الخطة بتتغير فعليًا والفرق بيتشرح */
    var goal = S.goal || 'balanced', trade = num(S.tradeoff, 0.5);
    var obj = objectiveFor(d, S);
    var p = obj.plan;
    /* سيناريوهات الكاش من نفس خطة الهدف/السولفر — مش خطة خام بأرقام تانية */
    var sc = [Math.round(budget / 2), budget, budget * 2].map(function (b) {
      if (b === budget) return { cash: b, spend: p.totalSpend, lines: p.rows.filter(function (r) { return r.buy > 0; }).length };
      var alt = window.QDecision.objectivePlan(items, Object.assign(objectiveConfig(S), { cash: b, skipBaseline: true }));
      return { cash: b, spend: alt.plan.totalSpend, lines: alt.plan.rows.filter(function (r) { return r.buy > 0; }).length };
    });
    var goalOpts = [['balanced', 'متوازن'], ['profit', 'أعلى ربح'], ['availability', 'توافر على الرف'], ['liquidity', 'سيولة وكاش حر']]
      .map(function (g) { return '<option value="' + g[0] + '"' + (goal === g[0] ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('');
    var tradeOpts = [[0.25, 'خفيفة'], [0.5, 'متوسطة'], [1, 'قوية']]
      .map(function (t) { return '<option value="' + t[0] + '"' + (trade === t[0] ? ' selected' : '') + '>' + t[1] + '</option>'; }).join('');
    var branchIds = {};
    d.rows.forEach(function (r) {
      var bs = r.branchStock;
      if (Array.isArray(bs)) bs.forEach(function (b) {
        var id = b.branchId || b.id || b.branch || b.warehouseId || b.warehouse;
        if (id) branchIds[String(id)] = b.name || b.branchName || String(id);
      });
      else if (bs && typeof bs === 'object') Object.keys(bs).forEach(function (k) { branchIds[k] = k; });
    });
    var branchOpts = '<option value="">كل الفروع (إجمالي)</option>' + Object.keys(branchIds).map(function (id) {
      return '<option value="' + esc(id) + '"' + (S.branchId === id ? ' selected' : '') + '>' + esc(branchIds[id]) + '</option>';
    }).join('');
    var fake = fakeDataActive();
    var fakeDis = fake ? ' disabled title="بيانات وهمية — الاعتماد والتصدير مقفولين لحد ما تمسح التجريبي وتدخل أرقامك"' : '';
    var gateP = gateOf(d, S);
    var buyCount = p.rows.filter(function (r) { return r.buy > 0; }).length;
    var approveWhy = fake ? 'بيانات تجريبية — امسحها وادخل أرقامك'
      : !gateP.canJudge ? 'بيانات ناقصة للحكم — ' + (gateP.nextStep || gateP.headline || 'كمّل بياناتك')
      : cashIsDefault(S) ? 'أكّد كاش الشراء الحقيقي بنفسك (اكتبه أو اضغط إعادة تحسين) — الرقم المعروض لوحده مش تأكيد'
      : (obj.solver && obj.solver.checks && obj.solver.checks.feasible === false) ? 'الخطة غير قابلة للتنفيذ — قيد صلب مكسور، راجع القيود'
      : !buyCount ? 'مفيش سطر شراء في الخطة' : '';
    var approveDis = approveWhy ? ' disabled aria-describedby="bmApproveWhy"' : '';
    var cards = p.rows.slice(0, 12).map(function (r) {
      var covered = !(r.buy > 0) && r.onOrder > 0;
      var total = Math.max(1, (r.stock || 0) + (r.onOrder || 0) + (r.buy || 0));
      var seg = function (cls, qty, label) {
        return qty > 0 ? '<i class="' + cls + '" style="--q-w:' + Math.max(3, Math.round(qty / total * 100)) + '%" title="' + label + ' ' + fmt(qty) + '"></i>' : '';
      };
      var cover = isFinite(r.positionCoverDays) ? fmt(Math.round(r.positionCoverDays)) + ' يوم' : '—';
      return '<article class="q-buy-card' + (covered ? ' is-covered' : '') + '" data-q-key="buy|' + esc(r.name) + '|' + fmt(r.buy) + '|' + fmt(r.onOrder || 0) + '">' +
        '<header class="q-buy-head"><h3>' + esc(r.name) + '</h3>' +
        '<span class="tag ' + (r.confidence === 'عالية' ? 'ok' : (r.confidence === 'متوسطة' ? 'warn' : '')) + '">ثقة ' + esc(r.confidence) + '</span></header>' +
        (covered
          ? '<div class="q-buy-state ok">✓ جاي في الطريق — مفيش شراء جديد</div>'
          : (r.onOrder > 0 ? '<div class="q-buy-state peach">+' + fmt(r.onOrder) + ' جاي في أمر شراء مفتوح — اتخصم من الاحتياج</div>' : '')) +
        '<div class="q-buy-main"><div class="q-buy-qty"><small>' + (covered ? 'اشتري' : 'اشتري النهاردة') + '</small><b>' + fmt(r.buy) + '</b><span>وحدة</span></div>' +
        '<div class="q-buy-cost"><small>التكلفة</small><b>' + money(r.spend) + '</b></div></div>' +
        '<div class="q-stockbar" role="img" aria-label="على الرف ' + fmt(r.stock) + (r.onOrder > 0 ? '، جاي ' + fmt(r.onOrder) : '') + '، شراء جديد ' + fmt(r.buy) + '">' +
        seg('seg-stock', r.stock, 'على الرف') + seg('seg-coming', r.onOrder, 'جاي') + seg('seg-buy', r.buy, 'شراء جديد') + '</div>' +
        '<div class="q-stockbar-legend"><span><i class="seg-stock"></i>على الرف ' + fmt(r.stock) + '</span>' +
        (r.onOrder > 0 ? '<span><i class="seg-coming"></i>جاي +' + fmt(r.onOrder) + '</span>' : '') +
        (r.buy > 0 ? '<span><i class="seg-buy"></i>شراء ' + fmt(r.buy) + '</span>' : '') + '</div>' +
        '<dl class="q-buy-meta">' +
        '<div><dt>معدل البيع</dt><dd>' + fmt1(r.daily) + ' وحدة/يوم</dd></div>' +
        '<div><dt>التغطية بعدها</dt><dd>' + cover + '</dd></div>' +
        '<div><dt>الاحتياج قبل القادم</dt><dd>' + fmt(r.needBeforeOnOrder != null ? r.needBeforeOnOrder : r.need) + ' وحدة</dd></div>' +
        '<div><dt>الاحتياج بعد القادم</dt><dd>' + fmt(r.need) + ' وحدة</dd></div>' +
        (r.need > 0 ? '<div><dt>تغطية الكمية (مش تحقق قيود)</dt><dd>' + fmt(r.buy) + '/' + fmt(r.need) + ' وحدة (' +
            fmt(r.quantityCoveragePct != null ? r.quantityCoveragePct : Math.round(r.buy / r.need * 100)) + '%)</dd></div>' +
            (r.need > r.buy ? '<div><dt>ناقص</dt><dd>' + fmt(r.quantityShortfall != null ? r.quantityShortfall : r.need - r.buy) + ' وحدة</dd></div>' : '')
          : '<div><dt>التغطية</dt><dd>مفيش احتياج</dd></div>') + '</dl>' +
        (r.needEquation ? '<p class="q-buy-reason">معادلة الاحتياج: ' + esc(r.needEquation.text) + '</p>' : '') +
        (r.demandReturns90 > 0 ? '<p class="q-buy-reason">طلب آخر 90 يوم: إجمالي ' + fmt(r.demandGross90) +
          ' − مرتجع ' + fmt(r.demandReturns90) + ' = صافي ' + fmt(r.demandNet90) + ' وحدة (الصافي هو مدخل التنبؤ)</p>' : '') +
        (r.need > r.buy && window.QPlanLoop ? '<div class="q-buy-state peach">' +
          esc(window.QPlanLoop.coverageLabel(r.need, r.buy,
            (p.totalSpend >= budget * 0.985 || p.totalSpend + num(r.cost) > budget) ? 'الميزانية (الباقي ما يكفيش وحدة كمان من الصنف ده)'
              : 'قيود/أوزان فعلية غير الميزانية (مساحة/صلاحية/حد أدنى/أولوية أصناف تانية)').text) + '</div>' : '') +
        '<p class="q-buy-reason">' + esc(r.reason) + '</p>' +
        (r.explanation ? '<p class="q-buy-reason"><b>القرار:</b> ' + esc(r.explanation.text) +
          ' · مدة التوريد ' + fmt(r.lead) + ' يوم (' + esc(r.leadSource || 'مصدر غير مسجل') + ')' +
          (r.dailySource ? ' · معدل البيع: ' + esc(r.dailySource) : '') + '</p>' : '') +
        '</article>';
    }).join('') || '<div class="q-buy-empty">مفيش صنف محتاج طلب دلوقتي على البيانات المسجلة. سجّل مبيعات وأصناف وارجع هنا.</div>';
    /* تشخيص قيد رابط/ناقص بالاسم — بيظهر بس لما فيه ناقص أو احتياج مش متغطي،
       وكل «محتاج بيانات» بالناقص وخطوة إدخاله، وأقل تغيير يفتح حلًا */
    var diagHtml = '';
    var unfilled = p.rows.filter(function (r) { return r.need > r.buy; });
    if (window.QDecision.diagnose &&
        ((p.dataDiagnosis && p.dataDiagnosis.missingCount > 0) || unfilled.length || !buyCount)) {
      try {
        var dg = window.QDecision.diagnose(items,
          Object.assign(objectiveConfig(S), { cash: obj.effectiveCash != null ? obj.effectiveCash : budget }), p);
        var miss = (dg.dataDiagnosis.missingItems || []).slice(0, 5).map(function (m) {
          return '<div>• <b>' + esc(m.name) + '</b>: ' + esc(m.text) + '</div>';
        }).join('');
        var binds = dg.binding.slice(0, 3).map(function (b) {
          return '<div>• <b>' + esc(b.label) + '</b> — ' + esc(b.detail) +
            '<br><span style="color:var(--dim)">أقل تغيير: ' + esc(b.minimalChange) + '</span></div>';
        }).join('');
        diagHtml = '<div class="q-soft-warn" role="status"><b>تشخيص القرار:</b> ' +
          esc(dg.headline) + binds + miss + '</div>';
      } catch (e) { diagHtml = ''; }
    }
    var unmatchedWarn = (d.onOrderInfo && d.onOrderInfo.unmatchedLines > 0)
      ? '<div class="q-soft-warn" role="status"><b>تنبيه هادي:</b> فيه ' + fmt(d.onOrderInfo.unmatchedLines) + ' بند في أوامر شراء مفتوحة (' + fmt(d.onOrderInfo.unmatchedQty) + ' وحدة) مش مربوط بصنف معروف أو اسمه مكرر — ما اتخصمش من أي احتياج. راجع اسم الصنف في أمر الشراء عشان ما تشتريش مكرر.</div>' : '';
    return '<div class="panel q-plan" style="margin-top:14px"><div class="panel-head"><h2>خطة الشراء الجاية</h2><div class="spacer"></div>' +
      '<span class="chip gold">إجمالي ' + money(p.totalSpend) + '</span></div>' +
      '<div class="q-plan-bar">' +
      '<label class="q-plan-cash"><span class="fl">ميزانية الشراء (جنيه)' + (cashStateOf(S) === 'default' ? ' — افتراضية، اكتب الحقيقي' : cashStateOf(S) === 'unconfirmed' ? ' — غير مؤكدة، أكّدها بإعادة التحسين' : '') + '</span>' +
      '<input class="input" id="bmCash" inputmode="decimal" placeholder="اكتب كاش الشراء المتاح" value="' + (cashStateOf(S) === 'default' ? '' : fmt(budget)) + '"></label>' +
      '<button class="btn primary" id="bmCashSave">إعادة تحسين بالسولفر</button>' +
      '<button class="btn" id="bmApprove"' + approveDis + '>اعتمد الخطة</button>' +
      (approveWhy ? '<span class="q-approve-why" id="bmApproveWhy">الاعتماد مقفول: ' + esc(approveWhy) + '</span>' : '') +
      '<span id="bmDirty" class="chip q-dirty" style="display:none">⚠ إعدادات اتغيرت — اعمل إعادة تحسين قبل الاعتماد/التصدير</span>' +
      '<div id="bmSolverProgress" class="q-solver-progress" hidden></div>' +
      (fake ? '<span class="chip q-fake-chip">محاكاة وهمية — الاعتماد والتصدير مقفولين</span>' : '') +
      (cashIsDefault(S) ? '<div class="q-plan-cashwarn">⚠ الميزانية دي ' + (cashStateOf(S) === 'default' ? 'افتراضية' : 'غير مؤكدة') + ' (' + money(budget) + ') — أكّد الرقم الحقيقي واعمل إعادة تحسين؛ الاعتماد مقفول لحد التأكيد.</div>' : '') +
      '</div>' +
      unmatchedWarn + diagHtml +
      '<div class="q-buy-list">' + cards + '</div>' +
      '<details class="q-plan-more"><summary>إعدادات الخطة والمقايضة والتصدير</summary><div class="q-plan-settings">' +
      '<label><div class="fl">الهدف</div><select class="input" id="bmGoal">' + goalOpts + '</select></label>' +
      '<label><div class="fl">المقايضة</div><select class="input" id="bmTrade">' + tradeOpts + '</select></label>' +
      '<label><div class="fl">مساحة المخزن (وحدة، فاضي = بلا حد)</div><input class="input" id="bmSpace" inputmode="decimal" value="' + (S.spaceBudget == null ? '' : fmt(num(S.spaceBudget))) + '"></label>' +
      (Object.keys(branchIds).length ? '<label><div class="fl">الفرع/المخزن (رصيد وطلب وسعة الفرع)</div><select class="input" id="bmBranch">' + branchOpts + '</select></label>' : '') +
      '<div class="q-weights">' + [['bmWProfit','وزن الربح/الهامش',weightsOf(S).profit],['bmWAvail','وزن التوافر OTIF',weightsOf(S).availability],['bmWLiq','وزن السيولة/المخزون',weightsOf(S).liquidity],['bmWEnergy','وزن الطاقة/التغييرات',weightsOf(S).energy],['bmWDelivery','وزن التسليم',weightsOf(S).delivery]].map(function(x){return '<label><span>'+x[1]+' <b id="'+x[0]+'Val">'+fmt(x[2])+'</b></span><input type="range" min="0" max="100" step="5" id="'+x[0]+'" value="'+fmt(x[2])+'"></label>';}).join('') + '</div>' +
      '<div class="q-plan-tools"><button class="btn" id="bmWorker">تحسين في الخلفية (Worker)</button>' +
      '<span id="bmWorkerStatus" class="chip" style="display:none"></span>' +
      '<button class="btn" id="bmPlanCsv"' + fakeDis + '>تصدير CSV</button>' +
      '<button class="btn" id="bmWhats"' + fakeDis + '>نسخ نص واتساب</button></div>' +
      '<div class="q-plan-notes">' +
      '<div>هامش محمي صافي تقديري ' + money(p.protectedMarginNet != null ? p.protectedMarginNet : p.protectedMargin) + ' · سيولة −' + money(p.liquidityDiscount || 0) + ' · ثابتات ' + money(p.fixedCostTotal || 0) + ' — تقدير لو اتباعت الكميات المتوقعة بمعدل الطلب المسجل خلال الأفق، مش ربح محقق.</div>' +
      obj.why.map(function (w) { return '<div>• ' + esc(w) + '</div>'; }).join('') +
      '<div class="q-plan-note-dim">' + esc(p.note) + ' سيناريوهات كاش: ' +
      sc.map(function (x) { return money(x.cash) + ' ← شراء ' + money(x.spend) + ' (' + fmt(x.lines) + ' صنف)'; }).join(' · ') + '</div></div>' +
      '</div></details>' +
      '<details class="q-solver-more"><summary>إثبات السولفر: العدادات والقيود والفحوص</summary>' + solverHtml(obj) + '</details></div>';
  }


  /* نموذج الكيان الأيزومتريك + شجرة ومفتش + KPI بدلتا + ربط بيانات بفحوص
     + خطة مجدولة شريط متصل: قطاع محل/مصنع/مخزن/توزيع، بهوية قرار الأصلية،
     وكل رقم من بيانات حقيقية — اللي ناقص بيقول ناقص بيانات. */
  var SECTOR_STAGES = {
    shop: ['طلب العملاء', 'شراء واستلام', 'مخزون وعرض', 'بيع وكاشير', 'توصيل وتحصيل'],
    factory: ['خامات', 'إنتاج', 'جودة', 'مخزون تام', 'شحن'],
    warehouse: ['استلام', 'تخزين', 'تجهيز طلب', 'تحميل', 'توزيع'],
    distribution: ['طلبات', 'تجهيز', 'مسارات', 'توصيل', 'تحصيل']
  };
  var SECTOR_NAMES = { shop: 'محل', factory: 'مصنع', warehouse: 'مخزن', distribution: 'توزيع' };
  var SECTOR_SHORT = { shop: ['طلب', 'شراء', 'مخزون', 'بيع', 'توصيل'], factory: ['خامات', 'إنتاج', 'جودة', 'مخزون تام', 'شحن'], warehouse: ['استلام', 'تخزين', 'تجهيز', 'تحميل', 'توزيع'], distribution: ['طلبات', 'تجهيز', 'مسارات', 'توصيل', 'تحصيل'] };
  function deltaHtml(cur, prev, invert) {
    if (!(prev > 0)) return '<em class="q-delta flat">مفيش فترة قبلها — ناقص بيانات</em>';
    var pc = (cur - prev) / prev * 100, good = invert ? pc < 0 : pc > 0;
    if (Math.abs(pc) < 0.5) return '<em class="q-delta flat">ثابت عن الفترة اللي قبلها</em>';
    return '<em class="q-delta ' + (good ? 'up' : 'down') + '">' +
      (pc >= 0 ? '▲ +' : '▼ ') + fmt1(Math.abs(pc)) + '% عن الفترة اللي قبلها</em>';
  }
  function spark(series, color, label) {
    var v = (series || []).slice(-30); if (v.length < 2 || !v.some(function (x) { return x > 0; })) return '';
    var mx = Math.max.apply(null, v) || 1;
    var pts = v.map(function (x, i) { return (i / (v.length - 1) * 100).toFixed(1) + ',' + (26 - x / mx * 22).toFixed(1); }).join(' ');
    return '<svg class="q-spark" viewBox="0 0 100 30" preserveAspectRatio="none" role="img" aria-label="' + esc(label || 'منحنى آخر 30 يوم') + '"><polygon points="0,30 ' + pts + ' 100,30" fill="' + color + '" opacity=".14"/><polyline class="q-spark-line" pathLength="100" points="' + pts + '" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>';
  }
  function isoSvg(stages, sector) {
    /* مجمّع أيزومتريك: منصة بسمك + شبكة أرضية + سير ناقل + 5 مبانٍ بنوافذ
       وأسطح وتفاصيل قطاع + ظلال وملصقات حالة ونقط تدفق — هوية قرار الأصلية */
    var cols = { ok: ['#0B5E57', '#0F766E', '#5EEAD4', '#CCFBF1'], warn: ['#92400E', '#D97706', '#FBBF24', '#FEF3C7'], bad: ['#9A3412', '#E4572E', '#FDA27B', '#FDEEE6'], off: ['#64748B', '#94A3B8', '#CBD5E1', '#F1F5F9'] };
    var icons = { ok: '✓', warn: '!', bad: '×', off: '?' };
    var heights = [86, 118, 96, 108, 78];
    function win(x, y, w, h, skew) {
      return '<polygon points="' + x + ',' + y + ' ' + (x + w) + ',' + (y + skew) + ' ' + (x + w) + ',' + (y + skew + h) + ' ' + x + ',' + (y + h) + '" fill="#E0F2FE" opacity=".88" stroke="#FFFFFF" stroke-opacity=".45" stroke-width=".8"/>';
    }
    function building(st, i) {
      var cx = 612 - i * 122, base = 318 - i * 24, h = heights[i], state = cols[st.state] ? st.state : 'off', c = cols[state];
      var top = base - h, hw = 52, hd = 27; /* نصف عرض/عمق البصمة */
      var L = (cx - hw) + ',' + (top + hd) + ' ' + cx + ',' + (top + hd * 2) + ' ' + cx + ',' + (base + hd) + ' ' + (cx - hw) + ',' + base;
      var R = (cx + hw) + ',' + (top + hd) + ' ' + cx + ',' + (top + hd * 2) + ' ' + cx + ',' + (base + hd) + ' ' + (cx + hw) + ',' + base;
      var roof = cx + ',' + top + ' ' + (cx + hw) + ',' + (top + hd) + ' ' + cx + ',' + (top + hd * 2) + ' ' + (cx - hw) + ',' + (top + hd);
      var wins = '', r, col;
      for (r = 0; r < 3; r++) for (col = 0; col < 2; col++) {
        if ((r + col + i) % 4 === 3) continue;
        wins += win(cx - 38 + col * 22, top + 62 + r * 24 - col * 0, 13, 11, 6.5);
        wins += win(cx + 8 + col * 22, top + 68 + r * 24, 13, 11, -6.5);
      }
      var detail = '';
      if (sector === 'factory' && i === 0) detail = /* صوامع خامات */
        '<g><rect x="' + (cx + 30) + '" y="' + (top - 34) + '" width="17" height="66" rx="8" fill="#E2E8F0" stroke="#94A3B8"/><rect x="' + (cx + 48) + '" y="' + (top - 22) + '" width="14" height="54" rx="7" fill="#CBD5E1" stroke="#94A3B8"/><path d="M' + (cx + 38) + ' ' + (top - 34) + ' q6 -12 12 0" fill="#94A3B8"/></g>';
      if (sector === 'factory' && i === 1) detail = /* مدخنة ملتصقة + دخان */
        '<g><rect x="' + (cx - 44) + '" y="' + (top - 52) + '" width="15" height="72" rx="4" fill="#334155"/><rect x="' + (cx - 44) + '" y="' + (top - 52) + '" width="15" height="9" fill="#E4572E"/><circle class="q-smoke" cx="' + (cx - 36) + '" cy="' + (top - 62) + '" r="7" fill="#CBD5E1"/><circle class="q-smoke s2" cx="' + (cx - 28) + '" cy="' + (top - 76) + '" r="9" fill="#E2E8F0"/><circle class="q-smoke s3" cx="' + (cx - 18) + '" cy="' + (top - 92) + '" r="11" fill="#F1F5F9"/></g>';
      if (sector === 'factory' && i === 2) detail = '<polygon points="' + (cx - 30) + ',' + (top + 20) + ' ' + cx + ',' + (top + 5) + ' ' + (cx + 30) + ',' + (top + 20) + ' ' + cx + ',' + (top + 35) + '" fill="#BAE6FD" opacity=".8"/>'; /* سقف زجاجي جودة */
      if (sector === 'shop') detail = /* مظلة مخططة + واجهة زجاج */
        '<g><polygon points="' + (cx - 52) + ',' + (base - 34) + ' ' + cx + ',' + (base - 8) + ' ' + cx + ',' + (base + 4) + ' ' + (cx - 52) + ',' + (base - 20) + '" fill="#E4572E"/><polygon points="' + (cx - 39) + ',' + (base - 27) + ' ' + (cx - 26) + ',' + (base - 20) + ' ' + (cx - 26) + ',' + (base - 8) + ' ' + (cx - 39) + ',' + (base - 15) + '" fill="#FFF7ED"/><polygon points="' + (cx - 13) + ',' + (base - 14) + ' ' + cx + ',' + (base - 8) + ' ' + cx + ',' + (base + 4) + ' ' + (cx - 13) + ',' + (base - 2) + '" fill="#FFF7ED"/></g>';
      if ((sector === 'warehouse' || sector === 'factory') && i >= 3) detail += /* باب تحميل */
        '<polygon points="' + (cx + 12) + ',' + (base - 26) + ' ' + (cx + 42) + ',' + (base - 41) + ' ' + (cx + 42) + ',' + (base - 3) + ' ' + (cx + 12) + ',' + (base + 12) + '" fill="#1E293B" opacity=".82"/><path d="M' + (cx + 12) + ' ' + (base - 14) + ' L' + (cx + 42) + ' ' + (base - 29) + ' M' + (cx + 12) + ' ' + (base - 2) + ' L' + (cx + 42) + ' ' + (base - 17) + '" stroke="#64748B" stroke-width="2"/>';
      if (i === 4) detail += /* عربية شحن/توصيل عند آخر مرحلة */
        '<g class="q-truck"><ellipse cx="' + (cx - 34) + '" cy="' + (base + 30) + '" rx="38" ry="8" fill="url(#qIsoShadow)"/><rect x="' + (cx - 66) + '" y="' + (base - 2) + '" width="42" height="26" rx="5" fill="#fff" stroke="#CBD5E1"/><rect x="' + (cx - 66) + '" y="' + (base - 2) + '" width="42" height="8" rx="4" fill="' + c[1] + '"/><path d="M' + (cx - 24) + ' ' + (base + 8) + ' h14 l10 10 v6 h-24z" fill="#12233F"/><circle cx="' + (cx - 52) + '" cy="' + (base + 26) + '" r="6" fill="#1E293B"/><circle cx="' + (cx - 52) + '" cy="' + (base + 26) + '" r="2.4" fill="#E2E8F0"/><circle cx="' + (cx - 12) + '" cy="' + (base + 26) + '" r="6" fill="#1E293B"/><circle cx="' + (cx - 12) + '" cy="' + (base + 26) + '" r="2.4" fill="#E2E8F0"/></g>';
      var crates = '<g opacity=".95"><polygon points="' + (cx + 34) + ',' + (base + 16) + ' ' + (cx + 48) + ',' + (base + 9) + ' ' + (cx + 62) + ',' + (base + 16) + ' ' + (cx + 48) + ',' + (base + 23) + '" fill="#FDE68A"/><polygon points="' + (cx + 34) + ',' + (base + 16) + ' ' + (cx + 48) + ',' + (base + 23) + ' ' + (cx + 48) + ',' + (base + 36) + ' ' + (cx + 34) + ',' + (base + 29) + '" fill="#D97706"/><polygon points="' + (cx + 62) + ',' + (base + 16) + ' ' + (cx + 48) + ',' + (base + 23) + ' ' + (cx + 48) + ',' + (base + 36) + ' ' + (cx + 62) + ',' + (base + 29) + '" fill="#B45309"/></g>';
      return '<g class="q-iso-block" style="--q-d:' + (i * 130) + 'ms">' +
        '<ellipse cx="' + cx + '" cy="' + (base + hd + 9) + '" rx="72" ry="17" fill="url(#qIsoShadow)"/>' +
        '<ellipse cx="' + cx + '" cy="' + (base + hd + 7) + '" rx="46" ry="10.5" fill="url(#qIsoShadow)" opacity=".5"/>' +
        '<polygon points="' + L + '" fill="url(#qIsoL-' + state + ')"/><polygon points="' + R + '" fill="url(#qIsoR-' + state + ')"/>' +
        '<polygon points="' + roof + '" fill="url(#qIsoRoof-' + state + ')" stroke="' + c[0] + '" stroke-width="1.6"/>' +
        '<polygon points="' + cx + ',' + (top + 9) + ' ' + (cx + 34) + ',' + (top + hd) + ' ' + cx + ',' + (top + hd * 2 - 9) + ' ' + (cx - 34) + ',' + (top + hd) + '" fill="#fff" opacity=".38"/>' +
        wins + detail + crates +
        '<g aria-hidden="true"><circle cx="' + cx + '" cy="' + (top + hd + 2.5) + '" r="17.5" fill="#12233F" opacity=".18"/>' +
        '<circle class="q-beacon-halo" cx="' + cx + '" cy="' + (top + hd) + '" r="20" fill="' + c[1] + '" opacity=".25"/>' +
        '<circle cx="' + cx + '" cy="' + (top + hd) + '" r="17.5" fill="' + c[1] + '" stroke="#fff" stroke-width="2"/>' +
        '<circle cx="' + cx + '" cy="' + (top + hd) + '" r="14" fill="#12233F"/>' +
        '<text x="' + cx + '" y="' + (top + hd + 5.5) + '" text-anchor="middle" font-size="16" font-weight="800" fill="#fff">' + fmt(i + 1) + '</text>' +
        '<circle cx="' + (cx + 14) + '" cy="' + (top + hd - 14) + '" r="8.5" fill="#fff" stroke="' + c[0] + '" stroke-width="2"/>' +
        '<text x="' + (cx + 14) + '" y="' + (top + hd - 10) + '" text-anchor="middle" font-size="11.5" font-weight="800" fill="' + c[0] + '">' + icons[state] + '</text></g>' +
        '<g class="q-iso-label"><path d="M' + cx + ' ' + (base + hd + 4) + ' L' + cx + ' ' + (base + hd + 14 + (i % 2) * 38) + '" stroke="' + c[2] + '" stroke-width="2" stroke-dasharray="3 4"/><rect x="' + (cx - 63) + '" y="' + (base + hd + 14 + (i % 2) * 38) + '" width="126" height="35" rx="17.5" fill="#fff" stroke="' + c[2] + '" stroke-width="1.8"/><circle cx="' + (cx + 47) + '" cy="' + (base + hd + 31.5 + (i % 2) * 38) + '" r="5.5" fill="' + c[1] + '"/><text x="' + (cx - 7) + '" y="' + (base + hd + 39 + (i % 2) * 38) + '" text-anchor="middle" font-size="20" font-weight="800" fill="#12233F">' + esc(st.short || st.label) + '</text></g></g>';
    }
    var grid = '';
    for (var g = 0; g < 9; g++) {
      grid += '<path d="M' + (70 + g * 72) + ' ' + (392 - g * 18) + ' L' + (430 + g * 36) + ' ' + (212 - g * 9) + '" stroke="#E7DCC6" stroke-width="1.4"/>';
      grid += '<path d="M' + (70 + g * 72) + ' ' + (212 + g * 18) + ' L' + (430 + g * 36) + ' ' + (392 - g * 9) + '" stroke="#EFE3CC" stroke-width="1.2" opacity=".7"/>';
    }
    var trees = [[86, 300], [676, 238], [640, 356], [116, 176]].map(function (t) {
      return '<g><ellipse cx="' + t[0] + '" cy="' + (t[1] + 16) + '" rx="17" ry="5" fill="#12233F" opacity=".1"/><rect x="' + (t[0] - 2.5) + '" y="' + t[1] + '" width="5" height="16" rx="2" fill="#92400E"/><circle cx="' + t[0] + '" cy="' + (t[1] - 8) + '" r="15" fill="#0F766E"/><circle cx="' + (t[0] - 10) + '" cy="' + t[1] + '" r="10" fill="#14B8A6"/><circle cx="' + (t[0] + 10) + '" cy="' + t[1] + '" r="10" fill="#0B5E57"/></g>';
    }).join('');
    /* تدرجات أسطح لكل حالة: شمال فاتح→غامق، يمين أغمق، سقف قطري + ظل تماس شعاعي */
    var grads = Object.keys(cols).map(function (k) {
      var c = cols[k];
      return '<linearGradient id="qIsoL-' + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[2] + '"/><stop offset=".45" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[0] + '"/></linearGradient>' +
        '<linearGradient id="qIsoR-' + k + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + c[1] + '"/><stop offset="1" stop-color="' + c[0] + '"/></linearGradient>' +
        '<linearGradient id="qIsoRoof-' + k + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFFFFF"/><stop offset=".55" stop-color="' + c[3] + '"/><stop offset="1" stop-color="' + c[2] + '"/></linearGradient>';
    }).join('') +
      '<radialGradient id="qIsoShadow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#12233F" stop-opacity=".3"/><stop offset=".55" stop-color="#12233F" stop-opacity=".16"/><stop offset="1" stop-color="#12233F" stop-opacity="0"/></radialGradient>';
    return '<svg class="q-iso" viewBox="0 0 720 486" role="img" aria-label="نموذج أيزومتريك لمراحل ' + esc(SECTOR_NAMES[sector] || 'الكيان') + '">' +
      '<defs><linearGradient id="qSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFFDF6"/><stop offset=".62" stop-color="#FBF1DE"/><stop offset="1" stop-color="#F6E7CC"/></linearGradient>' +
      '<linearGradient id="qBelt" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="#F59E7B"/><stop offset="1" stop-color="#E4572E"/></linearGradient>' + grads + '</defs>' +
      '<rect width="720" height="486" fill="url(#qSky)"/>' +
      '<circle cx="646" cy="58" r="27" fill="#FDE68A" opacity=".8"/><circle cx="646" cy="58" r="42" fill="#FDE68A" opacity=".22"/>' +
      '<g fill="#EADFC8" opacity=".65"><polygon points="30,190 86,162 142,190 142,238 30,238"/><polygon points="560,128 622,98 684,128 684,176 560,176"/><polygon points="300,104 348,80 396,104 396,140 300,140"/></g>' +
      '<polygon points="360,150 696,318 360,438 24,318" fill="#EFE0C4"/>' +
      '<polygon points="24,318 360,438 360,452 24,332" fill="#D9C49C"/><polygon points="696,318 360,438 360,452 696,332" fill="#C9AE7E"/>' +
      '<polygon points="360,164 676,318 360,426 44,318" fill="#FBF3E2"/>' + grid + trees +
      /* سير ناقل سميك يربط المراحل + بكرات */
      '<path d="M612 332 L490 308 L370 284 L250 260 L130 236" fill="none" stroke="#12233F" stroke-width="17" stroke-linecap="round" opacity=".16"/>' +
      '<path d="M612 328 L490 304 L370 280 L250 256 L130 232" fill="none" stroke="url(#qBelt)" stroke-width="11" stroke-linecap="round"/>' +
      '<path class="q-flow-line" d="M612 328 L490 304 L370 280 L250 256 L130 232" fill="none" stroke="#FFF7ED" stroke-width="3" stroke-dasharray="10 12" stroke-linecap="round"/>' +
      stages.map(building).join('') +
      '<circle class="q-flow-dot" cx="612" cy="328" r="7" fill="#fff" stroke="#E4572E" stroke-width="3"/><circle class="q-flow-dot d2" cx="612" cy="328" r="6" fill="#fff" stroke="#0F766E" stroke-width="3"/><circle class="q-flow-dot d3" cx="612" cy="328" r="5" fill="#fff" stroke="#D97706" stroke-width="3"/>' +
      '</svg>';
  }
  function modelPanel(d, S) {
    if (!window.QDecision) return '';
    var sector = (d.profile && SECTOR_STAGES[d.profile.sector]) ? d.profile.sector : 'shop';
    var obj = currentObjective(d, S);
    var todayOrders = (d.sales || []).filter(function (o) { return o.date === todayISO(0); }).length;
    var atRisk = d.factsCount ? d.factsCount.atRisk : d.rows.filter(function (r) { return r.daily > 0 && r.cover != null && r.cover < num(r.lead, 7); }).length;
    var avail = d.rows.length ? Math.round(d.rows.filter(function (r) { return r.stock > 0; }).length / d.rows.length * 100) : null;
    var buyUnits = obj.plan.rows.reduce(function (a, r) { return a + r.buy; }, 0);
    var todayRev = (d.sales || []).filter(function (o) { return o.date === todayISO(0); })
      .reduce(function (a, o) { return a + num(o.total); }, 0);
    var expiryRisk = d.rows.filter(function (r) { return r.expiryDays != null && num(r.expiryDays) <= 7 && r.stock > 0; }).length;
    var bomMats = {};
    (d.products || []).forEach(function (pr) {
      (pr.bom || []).forEach(function (c) {
        var m = bomMats[c.id || c.name] = bomMats[c.id || c.name] || { required: 0, stock: num(c.stock), cost: num(c.cost) };
        m.required += Math.max(0, pr.daily * 7 - pr.stock) * num(c.qtyPer);
      });
    });
    var matShort = Object.keys(bomMats).reduce(function (a, k) {
      var m = bomMats[k]; return a + Math.max(0, m.required - m.stock) * m.cost;
    }, 0);
    var prodDaily = (d.products || []).reduce(function (a, pr) { return a + num(pr.daily); }, 0);
    var noSales = !(d.sales || []).length, noItems = !d.rows.length;
    var gate = gateOf(d, S);
    var demandStage = [fmt1(d.ma7) + ' وحدة/يوم', noSales ? 'ناقص بيانات: مفيش فواتير' : 'متوسط طلب آخر 7 أيام من الفواتير', noSales ? 'off' : (d.ma7 >= d.ma30 ? 'ok' : 'warn')];
    var buyStage = [money(obj.plan.totalSpend), noItems ? 'ناقص بيانات: مفيش أصناف' : fmt(buyUnits) + ' وحدة بالسولفر تحت قيود الكاش والصلاحية', noItems ? 'off' : (obj.plan.rows.some(function (r) { return r.buy > 0; }) ? 'warn' : 'ok')];
    var stockStage = [money(d.stockValue), fmt(d.slowCount) + ' صنف زيادة فوق 60 يوم · ' + fmt(atRisk) + ' مهدد بالنفاد', noItems ? 'off' : (atRisk ? 'bad' : d.slowCount ? 'warn' : 'ok')];
    var availStage = [avail == null ? 'ناقص بيانات' : fmt(avail) + '% لها رصيد', atRisk ? fmt(atRisk) + ' صنف هيخلص قبل التوريد' : (gate.canJudge ? 'مفيش صنف مهدد بالنفاد قبل التوريد على البيانات المسجلة' : 'مش قادرين نحكم على النفاد — بيانات ناقصة'), avail == null || (!atRisk && !gate.canJudge) ? 'off' : (atRisk ? 'bad' : 'ok')];
    var collectStage = [fmt(todayOrders) + ' طلب النهاردة', 'ديون عملاء ' + money(d.due) + ' · مستحق موردين ' + money(d.payables), d.due > 0 ? 'warn' : 'ok'];
    var stageVals = sector === 'factory' ? [
      (d.products || []).length ? [matShort > 0 ? 'ناقص خامات ' + money(matShort) : 'خامات مغطاة أسبوع',
        'احتياج BOM لأسبوع إنتاج من ' + fmt((d.products || []).length) + ' وصفة', matShort > 0 ? 'warn' : 'ok']
        : ['ناقص بيانات BOM', 'ضيف وصفات إنتاج عشان الخامات تتحسب', 'off'],
      (d.products || []).length ? [fmt1(prodDaily) + ' وحدة/يوم منتج', fmt((d.products || []).length) + ' وصفة · خطة شراء خامات ' + money(obj.plan.totalSpend), atRisk ? 'warn' : 'ok']
        : ['ناقص بيانات إنتاج', 'مفيش وصفات BOM مسجلة', 'off'],
      expiryRisk ? [fmt(expiryRisk) + ' صنف قرب صلاحية', 'صلاحية 7 أيام أو أقل ومخزون موجود — راجع الجودة والتخفيض', 'bad']
        : ['مفيش خطر صلاحية قريب', 'فحص جودة فعلي مش مسجل — دي قراءة صلاحية بس', d.rows.length ? 'ok' : 'off'],
      availStage, collectStage
    ] : sector === 'warehouse' ? [
      buyStage, stockStage,
      [fmt(todayOrders) + ' طلب تجهيز النهاردة', 'قيمة طلبات اليوم ' + money(todayRev), todayOrders ? 'ok' : 'warn'],
      [fmt(buyUnits) + ' وحدة تحميل/استلام', 'من خطة السولفر · مساحة وأصناف ' + fmt(d.rows.length), buyUnits ? 'warn' : 'ok'],
      [fmt((d.branchDaily || []).length || d.branchesCount || 1) + ' وجهة/فرع', 'ديون عملاء ' + money(d.due), (d.branchDaily || []).length > 1 ? 'ok' : 'warn']
    ] : sector === 'distribution' ? [
      [fmt(todayOrders) + ' طلب النهاردة', 'طلب يومي متوسط ' + fmt1(d.ma7) + ' وحدة', noSales ? 'off' : 'ok'],
      [fmt(buyUnits) + ' وحدة تجهيز', 'شراء/تجهيز بالسولفر ' + money(obj.plan.totalSpend), buyUnits ? 'warn' : 'ok'],
      [fmt((d.branchDaily || []).length || 0) + ' مسار/فرع مسجل', (d.branchDaily || []).length > 1 ? 'من مبيعات كل فرع آخر 90 يوم' : 'ناقص بيانات: سجّل فرع كل فاتورة', (d.branchDaily || []).length > 1 ? 'ok' : 'off'],
      [money(todayRev) + ' توصيل اليوم', fmt(todayOrders) + ' طلب · آجل إجمالي ' + money(d.due), todayOrders ? 'ok' : 'warn'],
      [money(d.due) + ' تحصيل مستحق', 'مستحق موردين ' + money(d.payables) + ' · نسبة تحصيل 30 يوم ' + fmt(Math.round((d.collectRate || 0) * 100)) + '%', d.due > 0 ? 'warn' : 'ok']
    ] : [demandStage, buyStage, stockStage,
      [money(d.rev30) + ' بيع 30 يوم', fmt(todayOrders) + ' طلب النهاردة · أصناف لها رصيد ' + (avail == null ? 'مش مقاس' : fmt(avail) + '%'), noSales ? 'off' : (atRisk ? 'warn' : 'ok')],
      collectStage];
    var stages = SECTOR_STAGES[sector].map(function (label, i) {
      return { label: label, short: SECTOR_SHORT[sector][i], value: stageVals[i][0], proof: stageVals[i][1], state: stageVals[i][2] };
    });
    var sources = [
      ['أصناف ومخزون', d.rows.length, 'صنف'], ['فواتير بيع', (d.sales || []).length, 'فاتورة'],
      ['موردين', d.suppliersCount || 0, 'مورد'], ['عملاء', d.customersCount || 0, 'عميل'],
      ['فريق شغال', (d.staffNames || []).length, 'فرد'], ['وصفات إنتاج', (d.products || []).length, 'وصفة']
    ];
    var essIdx = sector === 'factory' ? [0, 1, 2, 5] : sector === 'distribution' ? [0, 1, 3] : [0, 1, 2];
    var ready = essIdx.filter(function (i) { return sources[i][1] > 0; }).length, essTotal = essIdx.length;
    var buyRows = obj.plan.rows.filter(function (r) { return r.buy > 0; });
    var needRows = obj.plan.rows.filter(function (r) { return r.need > 0; });
    var unfilledRows = needRows.filter(function (r) { return r.buy < r.need; });
    var checks = [
      ['ربط المصادر', ready + '/' + essTotal + ' مصادر أساسية لقطاعك فيها بيانات (الباقي إضافي)', ready === essTotal ? 'ok' : ready >= 2 ? 'warn' : 'bad'],
      ['فحص الأصناف', d.rows.length ? fmt(d.rows.filter(function (r) { return r.cost > 0 && r.price > 0; }).length) + '/' + fmt(d.rows.length) + ' صنف بسعر وتكلفة' : 'ناقص بيانات: مفيش أصناف', !d.rows.length ? 'bad' : d.rows.every(function (r) { return r.cost > 0 && r.price > 0; }) ? 'ok' : 'warn'],
      ['فحص الطلب', (d.sales || []).length ? fmt((d.sales || []).length) + ' فاتورة · خطأ توقع ' + (d.mape == null ? 'لسه مش مقاس' : pct(d.mape)) : 'ناقص بيانات: مفيش فواتير بيع', (d.sales || []).length ? (d.mape == null ? 'warn' : 'ok') : 'bad'],
      ['فحص القيود', 'كاش ' + money(cashOf(S)) + (cashIsDefault(S) ? ' (افتراضي — عدّله)' : '') + ' · أوزان ربح ' + fmt(obj.weights.profit) + '% توافر ' + fmt(obj.weights.availability) + '% سيولة ' + fmt(obj.weights.liquidity) + '% طاقة ' + fmt(obj.weights.energy || 0) + '% تسليم ' + fmt(obj.weights.delivery || 0) + '% (بتتطبع نسبيًا في السولفر)', cashIsDefault(S) ? 'warn' : 'ok'],
      ['جاهزية القرار', buyRows.length ? fmt(buyRows.length) + ' سطر شراء محسوب بسبب لكل سطر' + (unfilledRows.length ? ' · ' + fmt(unfilledRows.length) + ' صنف احتياجه مش متغطي كامل بالقيود (كاش/مساحة/صلاحية)' : '') : (needRows.length ? fmt(needRows.length) + ' صنف محتاج شراء لكن الخطة صفر — الكاش أو المساحة قافلين، راجع القيود' : (gate.canJudge ? 'تمام — مفيش شراء مطلوب على البيانات الحالية' : 'ناقص بيانات عشان نحكم: ' + gate.headline)), buyRows.length && !unfilledRows.length ? 'ok' : (needRows.length || buyRows.length) ? 'warn' : gate.canJudge ? 'ok' : 'warn']
    ];
    /* فحوص اكتمال/تطابق/حداثة من QD.dataQuality — مصدر واحد، مش وجود سجل */
    if (!(d.quality && d.quality.dq && d.quality.dq.checks)) {
      var _q = d.quality || {};
      checks.push(['اكتمال وتطابق البيانات', fmt(_q.itemsComplete || 0) + '/' + fmt(_q.itemsTotal || 0) + ' صنف كامل · ' + fmt(_q.dupSku || 0) + ' كود مكرر · ' + fmt(_q.unknownLines || 0) + ' سطر غير مربوط', (!_q.dupSku && !_q.unknownLines && _q.itemsTotal > 0) ? 'ok' : 'warn']);
      checks.push(['حداثة البيانات', _q.lastSaleDate ? 'آخر فاتورة بيع ' + _q.lastSaleDate + ' (من ' + fmt(_q.lastSaleAgeDays) + ' يوم)' : 'مفيش فواتير بيع مسجلة', _q.lastSaleAgeDays == null ? 'bad' : _q.lastSaleAgeDays <= 7 ? 'ok' : _q.lastSaleAgeDays <= 30 ? 'warn' : 'bad']);
    }
    if (d.quality && d.quality.dq && d.quality.dq.checks) {
      checks = checks.concat(d.quality.dq.checks.filter(function (c) { return c.state !== 'off'; }).slice(0, 8)
        .map(function (c) { return [c.label, c.detail, c.state]; }));
      checks.push(['درجة جودة البيانات', fmt(d.quality.dq.score) + '/100 · ' + (d.quality.dq.grade || '') + ' · ' + fmt(d.quality.dq.errors || 0) + ' خطأ و' + fmt(d.quality.dq.warnings || 0) + ' تحذير',
        d.quality.dq.score >= 85 ? 'ok' : d.quality.dq.score >= 60 ? 'warn' : 'bad']);
    }
    var dqScore = d.quality && d.quality.dq ? d.quality.dq.score : null;
    var srcState = sources.map(function (x) {
      if (!x[1]) return 'off';
      if (dqScore != null && dqScore < 60) return 'warn';
      return 'ok';
    });
    var modules = [
      ['Q1', 'طلب وتوقع', (d.sales || []).length >= 7, (d.sales || []).length + ' فاتورة' + ((d.sales || []).length && (d.sales || []).length < 7 ? ' — قليلة لتوقع يعتمد عليه' : ' من الفواتير')],
      ['Q2', 'مخزون وشراء', d.rows.length > 0 && d.rows.some(function (r) { return r.cost > 0 && r.price > 0; }), 'قيود كاش وصلاحية'],
      ['Q3', sector === 'factory' ? 'إنتاج وBOM' : 'تحضير وإنتاج', (d.products || []).length > 0, 'وصفات BOM'],
      ['Q4', sector === 'distribution' ? 'مسارات وتوزيع' : 'توزيع فروع', (d.branchDaily || []).length > 1, 'بنسبة طلب الفرع'],
      ['Q5', 'جدولة عمالة', (d.staffNames || []).length > 0, 'من فواتير اليوم'],
      ['Q6', 'عملاء وتحصيل', (d.customersCount || 0) > 0 && (d.sales || []).length > 0, 'غياب وديون']
    ];
    var schedAll = buyRows.map(function (r) {
      var cover = isFinite(r.coverDays) ? r.coverDays : 0;
      var inDays = r.daily > 0 ? Math.max(0, Math.floor((r.stock - r.rop) / r.daily)) : 0;
      return { r: r, inDays: inDays, cover: cover };
    }).sort(function (a, b) { return a.inDays - b.inDays || b.r.spend - a.r.spend; });
    var schedRows = schedAll.slice(0, 6), schedExtra = schedAll.length - schedRows.length;
    var maxDay = Math.max(14, Math.ceil(schedRows.reduce(function (a, x) { return Math.max(a, x.cover); }, 0) / 7) * 7);
    var gantt = schedRows.length ? '<div class="q-gantt">' + schedRows.map(function (x, i) {
      var left = Math.round(x.inDays / maxDay * 100), width = Math.max(3, Math.round(Math.min(x.cover, maxDay) / maxDay * 100));
      return '<div class="q-gantt-row"><div class="q-gantt-name"><b>' + esc(x.r.name) + '</b><small>اطلب النهاردة في الخطة · نقطة الطلب ' + (x.inDays === 0 ? 'اتعدّت خلاص' : 'بعد ' + fmt(x.inDays) + ' يوم (' + esc(todayISO(x.inDays)) + ')') + ' · اشتري ' + fmt(x.r.buy) + ' بـ' + money(x.r.spend) + '</small></div>' +
        '<div class="q-gantt-track" role="img" aria-label="' + esc(x.r.name) + ': الطلب النهاردة في الخطة، نقطة الطلب بعد ' + fmt(x.inDays) + ' يوم، اشتري ' + fmt(x.r.buy) + '، ينفد بعد ' + fmt(Math.round(x.cover)) + ' يوم"><i class="q-gantt-bar' + (x.inDays === 0 ? ' now' : x.inDays <= 3 ? ' soon' : '') + '" style="inset-inline-start:0;width:' + width + '%;--q-d:' + (i * 90) + 'ms"></i><em style="inset-inline-start:' + left + '%"></em><b class="q-gantt-end" style="inset-inline-start:' + width + '%"></b><span class="q-gantt-co" style="inset-inline-start:min(calc(' + left + '% + 5px),calc(100% - 44px))">طلب</span></div>' +
        '<div class="q-gantt-why">' + esc(x.r.reason) + '</div></div>';
    }).join('') + '<div class="q-gantt-legend">الخطة: ' + fmt(buyRows.length) + ' سطر شراء بـ' + money(obj.plan.totalSpend) + ' · الشريط من النهاردة لحد النفاد بلا فراغات · علامة «طلب» الكحلي = يوم الوصول لنقطة الطلب، والكمية محسوبة للطلب النهاردة' + (schedExtra > 0 ? ' · +' + fmt(schedExtra) + ' صنف تاني في خطة الشراء' : '') + (unfilledRows.length ? ' · ⚠ ' + fmt(unfilledRows.length) + ' صنف احتياجه مش متغطي كامل بالقيود' : '') + '</div><div class="q-gantt-axis"><span>النهاردة</span><span>+' + fmt(Math.round(maxDay / 2)) + ' يوم</span><span>+' + fmt(maxDay) + ' يوم</span></div></div>'
      : '<div class="q-empty">' + (needRows.length ? '⚠ ' + fmt(needRows.length) + ' صنف محتاج شراء لكن الخطة صفر — الكاش أو المساحة أو الصلاحية قافلين. زوّد الميزانية أو راجع القيود فوق.' : !gate.canJudge ? 'ناقص بيانات — ' + esc(gate.nextStep || 'سجّل أصناف وفواتير بيع عشان الشريط يتحسب.') : 'تمام — مفيش طلب شراء مطلوب دلوقتي على بياناتك المسجلة.') + '</div>';
    var tree = '<div class="q-tree"><div class="q-tree-root"><span class="q-tree-dot"></span><b>' + esc((d.profile && d.profile.shop) || 'الكيان') + '</b><small>' + esc(SECTOR_NAMES[sector]) + ((d.profile && d.profile.activity) ? ' · ' + esc(d.profile.activity) : '') + '</small></div>' +
      [['الفروع/المواقع', (d.branchNames && d.branchNames.length ? d.branchNames.join(' · ') : fmt(d.branchesCount || 1) + ' موقع مسجل')],
       ['الأصناف والتصنيفات', fmt(d.rows.length) + ' صنف · ' + fmt(d.categories || 0) + ' تصنيف'],
       ['الموردين والعملاء', fmt(d.suppliersCount || 0) + ' مورد · ' + fmt(d.customersCount || 0) + ' عميل'],
       ['الفريق والوصفات', fmt((d.staffNames || []).length) + ' شغال · ' + fmt((d.products || []).length) + ' وصفة']
      ].map(function (x) { return '<div class="q-tree-node"><span></span><div><b>' + esc(x[0]) + '</b><small>' + esc(x[1]) + '</small></div></div>'; }).join('') + '</div>';
    var inspector = '<div class="q-inspector">' +
      [['S', 'إيه ده — الكيان ومراحله', 'نموذج ' + SECTOR_NAMES[sector] + ' واحد: ' + SECTOR_STAGES[sector].join(' ← ')],
       ['K', 'بيتحرك إزاي — التدفق', 'طلب ' + fmt1(d.ma7) + ' وحدة/يوم، والخطة محسوبة من الطلب والقيود: شراء ' + money(obj.plan.totalSpend) + ' وبعده مخزون وبيع وتحصيل'],
       ['D', 'حالته دلوقتي — الحالة الحية', (avail == null ? 'أصناف لها رصيد مش مقاسة — ناقص بيانات' : 'أصناف لها رصيد ' + fmt(avail) + '%') + ' · ' + fmt(atRisk) + ' صنف مهدد · محبوس فوق 60 يوم ' + money(d.slowValue) + ' · اتحسب من ' + fmt((d.sales || []).length) + ' فاتورة و' + fmt(d.rows.length) + ' صنف'],
       ['A', 'قرار بيطلع منه — الاعتماد', buyRows.length ? 'اطلب ' + fmt(buyRows.length) + ' صنف بـ' + money(obj.plan.totalSpend) + ' — راجع التاريخ والسبب في الشريط تحت واعتمد الخطة من خطة الشراء' : (gate.canJudge ? 'مفيش طلب شراء دلوقتي على البيانات المسجلة؛ راقب التنبيهات' : 'مش قادرين نحكم شراء لسه — بيانات ناقصة، كمّلها الأول')]
      ].map(function (x) { return '<div class="q-insp-row"><span class="q-insp-' + x[0].toLowerCase() + '">' + x[0] + '</span><div><small>' + esc(x[1]) + '</small><b>' + esc(x[2]) + '</b></div></div>'; }).join('') + '</div>';
    return '<div class="panel q-model" style="margin-top:14px"><div class="panel-head"><h2>نموذج ' + esc(SECTOR_NAMES[sector]) + 'ك — مبنى ومراحل وقرار واحد</h2><div class="spacer"></div>' +
      '<span class="chip gold">قطاع: ' + esc(SECTOR_NAMES[sector]) + '</span><span class="chip">ربط البيانات ' + fmt(ready) + '/' + fmt(essTotal) + ' أساسي</span></div>' +
      '<div class="q-kpi-delta">' +
      '<div><small>مبيعات 30 يوم</small><b>' + money(d.rev30) + '</b>' + spark(d.dailyRevenue, '#0F766E', 'مبيعات يومية بالجنيه آخر 30 يوم') + deltaHtml(d.rev30, d.revPrev30) + '</div>' +
      '<div><small>طلب يومي (7 أيام)</small><b>' + fmt1(d.ma7) + ' وحدة</b>' + spark(d.dailyTotal, '#E4572E', 'طلب يومي بالوحدة آخر 30 يوم') + '<em class="q-delta flat">مقابل متوسط 30 يوم: ' + fmt1(d.ma30) + ' وحدة</em></div>' +
      '<div><small>أصناف على الرف دلوقتي</small><b>' + (avail == null ? '—' : fmt(avail) + '%') + '</b><em class="q-delta ' + (atRisk ? 'down' : 'up') + '">' + fmt(atRisk) + ' صنف مهدد بالنفاد</em></div>' +
      '<div><small>فلوس راكدة</small><b>' + money(d.slowValue) + '</b><em class="q-delta ' + (d.slowValue > 0 ? 'down' : 'up') + '">' + fmt(d.slowCount) + ' صنف فوق 60 يوم تغطية</em></div></div>' +
      '<div class="q-iso-wrap">' + isoSvg(stages, sector) +
      '<div class="q-legend"><span><i class="ok"></i>شغال</span><span><i class="warn"></i>خامل/متابعة</span><span><i class="bad"></i>متوقف/خطر</span><span><i class="cip"></i>تنضيف/صيانة</span><span><i class="off"></i>ناقص بيانات</span><small>النقط المتحركة = تدفق الطلب · إثبات كل مرحلة تحتها</small></div>' +
      '<div class="q-ground-strip"><span><strong>' + fmt(d.rows.length) + '</strong> صنف/كيان</span><span><strong>' + fmt((d.sales || []).length) + '</strong> فاتورة</span><span><strong>' + fmt(ready) + '/' + fmt(essTotal) + '</strong> مصدر أساسي</span><span><strong>' + fmt(buyRows.length) + '</strong> قرار للاعتماد</span><em>النموذج · 5 مراحل</em></div></div>' +
      '<div class="q-stages">' + stages.map(function (st, i) {
        return '<div class="q-stage q-stage-on q-state-' + st.state + '" style="--q-d:' + (i * 120) + 'ms"><span class="q-stage-n">' + fmt(i + 1) + '</span><small>' + esc(st.label) + '</small><b>' + esc(st.value) + '</b><em>' + esc(st.proof) + '</em></div>';
      }).join('') + '</div>' +
      '<div class="q-model-grid"><div><h3 class="q-subhead">شجرة الكيانات</h3>' + tree + '</div><div><h3 class="q-subhead">المفتش — إثبات النموذج</h3>' + inspector + '</div></div>' +
      '<div class="q-decision-actions"><div><small>قرار النهاردة</small><b>' + (buyRows.length ? 'اطلب ' + fmt(buyRows.length) + ' صنف بـ' + money(obj.plan.totalSpend) + (unfilledRows.length ? ' · و' + fmt(unfilledRows.length) + ' صنف ناقص تغطية بالقيود' : '') : (needRows.length ? fmt(needRows.length) + ' صنف محتاج والخطة صفر — القيود قافلة' : (gate.canJudge ? 'مفيش شراء مطلوب دلوقتي على البيانات المسجلة' : 'مش قادرين نحكم شراء لسه — بيانات ناقصة'))) + '</b></div><button type="button" class="btn" id="qGoGantt"' + (buyRows.length ? '' : ' disabled') + '>راجع الشريط</button><button type="button" class="btn primary" id="qGoApprove"' + (buyRows.length ? '' : ' disabled') + '>اعتمد الخطة ←</button></div>' +
      '<div class="q-phases">' + [['اكتشاف', ready > 0], ['نموذج', d.rows.length > 0], ['تركيب وحدات', modules.some(function (m) { return m[2]; })], ['ربط وفحص', ready === essTotal], ['خطة واعتماد', buyRows.length > 0]].map(function (ph, i) {
        return '<span class="' + (ph[1] ? 'done' : '') + '"><i>' + (ph[1] ? '✓' : fmt(i + 1)) + '</i>' + ph[0] + '</span>';
      }).join('<em>←</em>') + '</div>' +
      '<div class="q-modules">' + modules.map(function (m) {
        return '<div class="q-module' + (m[2] ? ' on' : '') + '"><span>' + m[0] + '</span><b>' + esc(m[1]) + '</b><small>' + (m[2] ? 'شغالة · ' + esc(m[3]) : 'ناقص بيانات · ' + esc(m[3])) + '</small></div>';
      }).join('') + '</div>' +
      '<div class="panel-head" style="border-top:1px solid var(--dq-line-soft)"><h2>ربط البيانات — خطوات وفحوص متتابعة</h2><div class="spacer"></div><span class="chip">' + fmt(ready) + '/' + fmt(essTotal) + ' أساسي</span></div>' +
      '<div class="q-connect">' + sources.map(function (x, i) {
        var st = srcState[i];
        return '<div class="q-connect-row' + (st === 'ok' ? ' on' : '') + ' q-state-' + st + '" style="--q-d:' + Math.min(i * 45, 270) + 'ms"><span class="q-connect-n">' + (st === 'ok' ? '✓' : st === 'warn' ? '!' : fmt(i + 1)) + '</span><b>' + esc(x[0]) + '</b><small>' + (x[1] > 0 ? fmt(x[1]) + ' ' + esc(x[2]) + ' مسجلة' + (st === 'warn' ? ' — جودة البيانات ' + fmt(dqScore) + '/100، راجع الفحوص تحت' : ' من بياناتك') : 'ناقص بيانات — لسه ما اتسجلش') + '</small><i><em style="width:' + (st === 'ok' ? 100 : st === 'warn' ? 55 : 8) + '%"></em></i></div>';
      }).join('') + checks.map(function (c, i) {
        return '<div class="q-check-row q-state-' + c[2] + '" style="--q-d:' + ((i + 6) * 110) + 'ms"><span>' + (c[2] === 'ok' ? '✓' : '!') + '</span><b>' + esc(c[0]) + '</b><small>' + esc(c[1]) + '</small></div>';
      }).join('') + '</div>' +
      '<div class="q-success"><b>' + (ready === essTotal && (dqScore == null || dqScore >= 85) ? 'بياناتك الأساسية مربوطة وجودتها عالية — كل شاشة بتتملى من بياناتك' : ready === essTotal ? 'المصادر الأساسية موجودة بس جودة البيانات ' + fmt(dqScore) + '/100 — صلّح الفحوص قبل ما تعتمد أرقام كبيرة' : 'لسه بنربط بياناتك الأساسية') + '</b><div><span><strong>' + fmt(sources.reduce(function (a, x) { return a + x[1]; }, 0)) + '</strong> سجل مربوط</span><span><strong>' + fmt(ready) + '/' + fmt(essTotal) + '</strong> مصدر أساسي</span><span><strong>' + fmt(modules.filter(function (m) { return m[2]; }).length) + '/6</strong> وحدة شغالة</span><span><strong>' + fmt(buyRows.length) + '</strong> قرار محتاج اعتمادك</span></div></div>' +
      '<div class="q-compose"><div><small>تركيبة السولفر</small><b>' + fmt(obj.solver ? obj.solver.variables : 0) + ' متغير · ' + fmt(obj.solver ? obj.solver.hardConstraints : 0) + ' قيد صلب · ' + fmt(obj.solver ? obj.solver.softConstraints : 0) + ' لين</b><em>فجوة ' + (obj.solver ? fmt1(obj.solver.gapPct) : '—') + '% · تشغيل ' + (obj.solver ? fmt(obj.solver.runtimeMs) : '—') + 'ms · أفق ' + fmt(obj.horizonDays) + ' يوم</em></div>' +
      '<div><small>وحدات شغالة</small><b>' + fmt(modules.filter(function (m) { return m[2]; }).length) + '/6</b><em>اللي ناقص بياناته بيقول ناقص، مش بيخترع</em></div>' +
      '<div><small>أهداف بأوزان</small><b>ربح ' + fmt(obj.weights.profit) + '% · توافر ' + fmt(obj.weights.availability) + '% · سيولة ' + fmt(obj.weights.liquidity) + '% · طاقة ' + fmt(obj.weights.energy || 0) + '% · تسليم ' + fmt(obj.weights.delivery || 0) + '%</b><em>غيّرها في خطة الشراء واعمل إعادة حساب</em></div>' +
      '<div><small>مشاكل مختارة</small><b>' + fmt(((d.profile && d.profile.problems) || []).length) + '</b><em>' + (((d.profile && d.profile.problems) || []).length ? 'الوحدات المقترحة مبنية عليها' : 'اختارها من إعداد المحل') + '</em></div></div>' +
      '<div class="panel-head" style="border-top:1px solid var(--dq-line-soft)"><h2>الخطة المجدولة — شريط متصل: اطلب إمتى وليه</h2><div class="spacer"></div><span class="chip">تغطية ناقص مدة توريد</span></div>' +
      gantt + '</div>';
  }

  /* توزيع الشراء على الفروع + جدولة عمالة — من بيانات المحل، وبيقول ناقص إيه لو مفيش بيانات */
  function opsPanel(d, S) {
    if (!window.QDecision) return '';
    var p = objectiveFor(d, S).plan; /* نفس خطة السولفر المعروضة — مش خطة خام تانية */
    var totalBuy = p.rows.reduce(function (a, r) { return a + r.buy; }, 0);
    var allocHtml;
    if (d.branchDaily.length > 1 && totalBuy > 0) {
      var al = window.QDecision.allocate(totalBuy, d.branchDaily, objectiveFor(d, S).horizonDays || 14, { byShare: true });
      allocHtml = '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الفرع والسبب</th><th>طلب/يوم</th><th>ياخد</th><th>تغطية بعدها</th></tr></thead><tbody>' +
        al.rows.map(function (r) {
          return '<tr><td><b>' + esc(r.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.reason) + '</div></td>' +
            '<td class="num">' + fmt1(r.daily) + '</td><td class="num"><b>' + fmt(r.give) + '</b></td>' +
            '<td class="num">' + (r.coverAfter == null ? '—' : fmt1(r.coverAfter) + ' يوم') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div style="padding:10px 14px;font-size:11px;color:var(--dim)">بيوزع إجمالي شراء الخطة (' + fmt(totalBuy) + ' وحدة) على الفروع بنسبة طلب كل فرع آخر 90 يوم. مخزون كل فرع لوحده مش مسجل، فالتوزيع بنسبة الطلب بس — راجعه قبل النقل.' + (al.note ? ' ' + esc(al.note) : '') + '</div>';
    } else {
      allocHtml = '<div style="padding:14px;color:var(--muted);font-size:12.5px;line-height:1.9">' +
        (totalBuy <= 0 ? 'مفيش شراء مقترح دلوقتي عشان يتوزع.' : 'التوزيع محتاج مبيعات مسجلة باسم الفرع لأكتر من فرع — سجّل فرع كل فاتورة وارجع هنا.') + '</div>';
    }
    var sp = window.QDecision.staffPlan(d.weekdayInvoices, d.staffNames, { invoicesPerStaff: num(S.invoicesPerStaff, 40) });
    var staffHtml = d.staffNames.length
      ? '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>اليوم</th><th>فواتير متوقعة</th><th>محتاج</th><th>الوردية المقترحة</th></tr></thead><tbody>' +
        sp.rows.map(function (r) {
          return '<tr><td><b>' + esc(r.day) + '</b></td><td class="num">' + fmt(r.expectedInvoices) + '</td>' +
            '<td class="num">' + fmt(r.need) + (r.short ? ' <span class="tag bad">ناقص ' + fmt(r.short) + '</span>' : '') + '</td>' +
            '<td>' + esc(r.crew.join(' · ') || '—') + '</td></tr>';
        }).join('') + '</tbody></table></div><div style="padding:10px 14px;font-size:11px;color:var(--dim)">' + esc(sp.note) + ' الفواتير المتوقعة متوسط نفس اليوم آخر 90 يوم.</div>'
      : '<div style="padding:14px;color:var(--muted);font-size:12.5px;line-height:1.9">الجدولة محتاجة موظفين مسجلين بحالة «شغال» — ضيف فريقك وارجع هنا.</div>';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>توزيع الشراء على الفروع</h2><div class="spacer"></div><span class="chip">بنسبة طلب كل فرع</span></div>' + allocHtml + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>جدولة العمالة الأسبوعية</h2><div class="spacer"></div><span class="chip">من فواتير كل يوم</span></div>' + staffHtml + '</div>';
  }

  function decisionItems(d) {
    return d.rows.map(function (r) {
      return { id: r.id, name: r.name, cat: r.cat, cost: r.cost, price: r.price, stock: r.stock, lead: r.lead,
        leadSource: r.leadSource, leadIsDefault: r.leadIsDefault, daily: r.daily, dailyCalc: r.dailyCalc,
        dailySource: r.dailySource, series: r.series, expiryDays: r.expiryDays,
        expiryDaysCalc: r.expiryDaysCalc, expiryDate: r.expiryDate, size: r.size,
        grossQty90: r.grossQty90, returnsQty90: r.returnsQty90, netQty90: r.netQty90,
        supplier: r.supplier, moq: r.moq, minOrder: r.minOrder, minOrderQty: r.minOrderQty, packSize: r.packSize,
        fixedCost: r.fixedCost, orderFixedCost: r.orderFixedCost, lineFixedCost: r.lineFixedCost, supplierFixedCost: r.supplierFixedCost,
        shelfLifeDays: r.shelfLifeDays, supplierOffers: r.supplierOffers, branchStock: r.branchStock,
        batches: r.batches, onOrder: r.onOrder || 0, energyPerUnit: r.energyPerUnit, minutesPerUnit: r.minutesPerUnit,
        capacityLeft: r.capacityLeft, capacityTotal: r.capacityTotal, maxOrderQty: r.maxOrderQty,
        stockoutDays: r.stockoutDays, promoDays: r.promoDays };
    });
  }

  /* لوحة إثبات القيمة: فلوس محبوسة/مهددة من بيانات المحل — تقديرات معلنة، مش وعود */
  function valuePanel(d, S) {
    if (!window.QDecision) return '';
    var v = window.QDecision.valueReport(decisionItems(d), objectiveConfig(S));
    var _obj = objectiveFor(d, S);
    v.protectedMargin = _obj.plan.protectedMargin; v.planSpend = _obj.plan.totalSpend; /* من خطة السولفر نفسها */
    v.protectedMarginNet = _obj.plan.protectedMarginNet; v.liquidityDiscount = _obj.plan.liquidityDiscount; v.fixedCostTotal = _obj.plan.fixedCostTotal;
    var deadRows = (v.tiedTop || v.deadTop).map(function (r) {
      return '<tr><td><b>' + esc(r.name) + '</b></td><td class="num">' + fmt(r.stock) + '</td>' +
        '<td class="num">' + (isFinite(r.coverDays) ? fmt(r.coverDays) + ' يوم' : 'من غير بيع') + '</td>' +
        '<td class="num"><b>' + money(r.tiedCash) + '</b></td></tr>';
    }).join('');
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وفّرت كام؟ — فلوسك المحبوسة والمهددة</h2><div class="spacer"></div>' +
      '<span class="chip gold">تقديرات من بياناتك</span></div>' +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));padding:12px 14px 0">' +
      kpi('فلوس محبوسة فوق 60 يوم', money(v.tiedCash), (v.excessCount != null ? v.excessCount : v.deadCount) + ' صنف زيادة فوق 60 يوم · ' + (v.deadCount || 0) + ' راكد فعلًا', v.tiedCash > 0 ? 'orange' : 'green') +
      kpi('هامش مهدد تقديريًا بالنفاد', money(v.stockoutRisk), v.stockoutCount + ' صنف هيخلص قبل التوريد — تقدير على معدل البيع الحالي', v.stockoutRisk > 0 ? 'red' : 'green') +
      kpi('معرض يبوظ (تقديري)', money(v.wasteRisk), 'مخزون مش هيتلحق قبل الصلاحية بمعدل البيع الحالي', v.wasteRisk > 0 ? 'red' : 'green') +
      kpi('فرق هامش شهري تقديري', money(v.marginUplift30), 'لو الأسعار وصلت للهامش المستهدف وثبت حجم البيع', 'blue') +
      kpi('هامش محمي صافي تقديري بالخطة', money(v.protectedMarginNet != null ? v.protectedMarginNet : v.protectedMargin), 'شراء ' + money(v.planSpend) + ' · سيولة −' + money(v.liquidityDiscount || 0) + ' · ثابتات ' + money(v.fixedCostTotal || 0) + ' — لو اتباع المتوقع، مش ربح محقق', 'gold') + '</div>' +
      (deadRows ? '<div class="tbl-wrap" style="max-height:none"><table style="min-width:0"><thead><tr><th>أكبر أصناف محبوسة</th><th>المخزون</th><th>التغطية</th><th>المحبوس</th></tr></thead><tbody>' + deadRows + '</tbody></table></div>' : '') +
      '<div style="padding:10px 14px;font-size:11px;color:var(--dim)">' + esc(v.note) + '</div></div>';
  }

  /* تنبيهات قرار يومية مرتبة بالأثر المالي، كل تنبيه بإجراء واحد */
  function alertsPanel(d, S) {
    if (!window.QDecision) return '';
    var list = window.QDecision.alerts(decisionItems(d),
      { cash: cashOf(S), horizonDays: 14, z: S.z, orderCost: S.orderCost, holdRate: S.holdRate }).slice(0, 8);
    var gate = gateOf(d, S);
    var _planById = {}, _planByName = {};
    objectiveFor(d, S).plan.rows.forEach(function (r) { _planById[r.id] = r; if (!_planByName[r.name]) _planByName[r.name] = r; });
    var body = list.length ? list.map(function (a) {
      return '<div class="q-alert-row" style="display:flex;gap:10px;align-items:center;padding:10px 14px;border-top:1px solid var(--border)">' +
        '<div style="flex:1;min-width:0"><b style="font-size:13px">' + esc(a.title) + '</b>' +
        '<div style="font-size:11.5px;color:var(--muted);line-height:1.8">' + esc(a.detail) +
        (function () { var pr = (a.id && _planById[a.id]) || _planByName[a.item]; return pr && pr.buy > 0 ? ' · داخل خطة السولفر: اشتري ' + fmt(pr.buy) + ' بـ' + money(pr.spend) : (pr && pr.need > 0 ? ' · محتاج ' + fmt(pr.need) + ' والخطة صفر/ناقصة بالقيود' : ''); })() +
        '</div></div>' +
        '<span class="chip gold">' + money(a.impact) + '</span>' +
        '<button class="btn sm" data-brain-go="' + esc(a.go) + '">' + esc(a.action) + '</button></div>';
    }).join('')
      : '<div style="padding:14px;color:var(--muted);font-size:12.5px">' + (gate.canJudge
        ? 'مفيش تنبيهات قرار النهاردة على البيانات المسجلة الكافية للحكم — المخزون مغطي والأسعار في المستهدف.'
        : 'مش قادرين نقول مفيش تنبيهات لسه: ' + esc(gate.headline) + (gate.nextStep ? ' — ' + esc(gate.nextStep) : '') + ' غياب التنبيه هنا نقص بيانات، مش طمأنة.') + '</div>';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تنبيهات القرار النهاردة</h2><div class="spacer"></div>' +
      '<span class="chip">مرتبة بالأثر المالي</span><button class="btn sm" id="bmAlertsCsv"' +
      (fakeDataActive() || gate.isDemo || gate.isCorrupt || !gate.canJudge
        ? ' disabled title="تصدير التنبيهات مقفول: البيانات وهمية أو ناقصة أو تالفة — مش صالحة للحكم"' : '') +
      '>تصدير CSV</button></div>' + body + '</div>';
  }

  /* سلسلة قرار واحدة: طلب → شراء → إنتاج/تحضير (BOM) → إرسال طلبات اليوم */
  function chainPanel(d, S) {
    if (!window.QDecision) return '';
    var capacity = num(S.prodCapacity, 0), batch = Math.max(1, num(S.prodBatch, 1));
    var products = (d.products || []).map(function (p) {
      return Object.assign({}, p, { batchSize: batch, capacityPerDay: capacity > 0 ? capacity : undefined });
    });
    var chain = window.QDecision.chainPlan({
      items: decisionItems(d), products: products, orders: d.sales || [], today: todayISO(0),
      config: objectiveConfig(S), objective: objectiveFor(d, S)
    });
    var stages = chain.stages.map(function (s, i) {
      return '<div style="flex:1;min-width:140px;padding:10px 12px;border:1px solid var(--border);border-radius:9px;background:var(--surface-2)">' +
        '<div style="font-size:11px;color:var(--dim)">خطوة ' + (i + 1) + '</div><b style="font-size:13px">' + esc(s.title) + '</b>' +
        '<div style="font-size:11.5px;color:var(--muted);line-height:1.8;margin-top:4px">' + esc(s.detail) + '</div></div>' +
        (i < chain.stages.length - 1 ? '<div style="align-self:center;color:var(--gold);font-size:16px">←</div>' : '');
    }).join('');
    var prodHtml = '';
    if (chain.production && chain.production.rows.length) {
      prodHtml = '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>التسلسل والمنتج والسبب</th><th>احتياج</th><th>دفعات</th><th>ينتج</th><th>يبدأ</th></tr></thead><tbody>' +
        chain.production.rows.map(function (r) {
          return '<tr><td><b>' + fmt(r.sequence) + '. ' + esc(r.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.reason) + '</div></td>' +
            '<td class="num">' + fmt(r.need) + '</td><td class="num">' + fmt(r.batches) + ' × ' + fmt(r.batchSize) + '</td>' +
            '<td class="num"><b>' + fmt(r.produce) + '</b>' + (r.feasible ? '' : ' <span class="tag bad">طاقة قافلة</span>') + '</td>' +
            '<td class="num">يوم ' + fmt(r.startDay) + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (chain.production.materials.length
          ? '<div style="padding:10px 14px;font-size:11.5px;color:var(--muted);line-height:1.9">خامات: ' +
            chain.production.materials.map(function (m) {
              return esc(m.name) + ' محتاج ' + fmt1(m.required) + ' (عندك ' + fmt1(m.stock) + ')' +
                (m.shortage > 0 ? ' — ناقص ' + fmt1(m.shortage) + ' بـ' + money(m.buyCost) : ' — مغطاة');
            }).join(' · ') + '</div>' : '');
    }
    var dispHtml = '';
    if (chain.dispatch && chain.dispatch.rows.length) {
      dispHtml = '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>ترتيب الإرسال والسبب</th><th>القيمة</th><th>الآجل</th></tr></thead><tbody>' +
        chain.dispatch.rows.slice(0, 8).map(function (r) {
          return '<tr><td><b>' + fmt(r.sequence) + '. ' + esc(r.customer) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.reason) + '</div></td>' +
            '<td class="num">' + money(r.total) + '</td><td class="num">' + money(r.due) + '</td></tr>';
        }).join('') + '</tbody></table></div><div style="padding:8px 14px;font-size:11px;color:var(--dim)">' + esc(chain.dispatch.note) + '</div>';
    }
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>سلسلة القرار — طلب لشراء لإنتاج لإرسال</h2><div class="spacer"></div>' +
      '<span class="chip gold">كاش مطلوب ' + money(chain.totalCashNeeded) + '</span></div>' +
      '<div style="padding:12px 14px;display:flex;gap:8px;flex-wrap:wrap;align-items:stretch">' + stages + '</div>' +
      '<div style="padding:0 14px 12px;display:flex;gap:10px;align-items:end;flex-wrap:wrap">' +
      '<label><div class="fl">طاقة إنتاج يومية (وحدة، 0 = بلا حد)</div><input class="input" id="bmCapacity" inputmode="decimal" value="' + fmt(capacity) + '"></label>' +
      '<label><div class="fl">حجم الدفعة</div><input class="input" id="bmBatch" inputmode="numeric" value="' + fmt(batch) + '"></label>' +
      '<button class="btn" id="bmProdSave">احسب الإنتاج</button>' +
      '<div style="font-size:11px;color:var(--dim)">' + esc(chain.note) + '</div></div>' +
      prodHtml + dispHtml + '</div>';
  }

  /* تجزئة: تخفيض راكد/صلاحية + عملاء بيختفوا */
  function retailPanel(d, S) {
    if (!window.QDecision) return '';
    var md = window.QDecision.markdownPlan(decisionItems(d),
      { horizonDays: 14, z: S.z, orderCost: S.orderCost, holdRate: S.holdRate });
    var gate = gateOf(d, S);
    var mdHtml = md.rows.length
      ? '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف والسبب</th><th>وحدات زيادة</th><th>تخفيض</th><th>سعر جديد</th><th>هامش متوقع بعدها</th><th>استرداد تقديري</th></tr></thead><tbody>' +
        md.rows.slice(0, 8).map(function (r) {
          return '<tr><td><b>' + esc(r.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.reason) + (r.atCost ? ' — وصل لأرضية التكلفة+2٪' : '') + '</div></td>' +
            '<td class="num">' + fmt(r.units) + '</td><td class="num">' + fmt1(r.discountPct) + '%</td>' +
            '<td class="num"><b>' + money(r.newPrice) + '</b></td><td class="num">' + money(r.marginAfter) + '</td>' +
            '<td class="num">' + money(r.recovery) + '</td></tr>';
        }).join('') + '</tbody></table></div><div style="padding:8px 14px;font-size:11px;color:var(--dim)">' + esc(md.note) + '</div>'
      : '<div style="padding:14px;color:var(--muted);font-size:12.5px">' + (gate.canJudge
        ? 'مفيش راكد أو قرب صلاحية محتاج تخفيض على البيانات المسجلة الكافية للحكم.'
        : 'مش قادرين نحكم على الراكد والصلاحية لسه: ' + esc(gate.headline) + (gate.nextStep ? ' — ' + esc(gate.nextStep) : '')) + '</div>';
    var ch = window.QDecision.churnRisk(d.sales || [], { today: todayISO(0) });
    var chHtml = ch.rows.length
      ? '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>العميل والإجراء</th><th>غايب</th><th>فترته المعتادة</th><th>مشترياته</th><th>الخطر</th></tr></thead><tbody>' +
        ch.rows.slice(0, 8).map(function (r) {
          return '<tr><td><b>' + esc(r.customer) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.action) + ' · ' + fmt(r.orders) + ' فاتورة</div></td>' +
            '<td class="num">' + fmt(r.sinceDays) + ' يوم</td><td class="num">كل ' + fmt1(r.typicalGapDays) + ' يوم</td>' +
            '<td class="num">' + money(r.revenue) + '</td>' +
            '<td><span class="tag ' + (r.risk === 'عالي' ? 'bad' : 'warn') + '">' + esc(r.risk) + '</span></td></tr>';
        }).join('') + '</tbody></table></div><div style="padding:8px 14px;font-size:11px;color:var(--dim)">' + esc(ch.note) + '</div>'
      : '<div style="padding:14px;color:var(--muted);font-size:12.5px">مفيش عميل مسجل غايب عن فترته المعتادة — أو لسه مفيش فواتير كفاية باسم العملاء.</div>';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>قرارات التخفيض — راكد وقرب صلاحية</h2><div class="spacer"></div>' +
      '<span class="chip gold">استرداد تقديري ' + money(md.totalRecovery) + '</span></div>' + mdHtml + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>عملاء بيختفوا</h2><div class="spacer"></div><span class="chip">من فواتيرك المسجلة</span></div>' + chHtml + '</div>';
  }

  function currentObjective(d, S) { return objectiveFor(d, S); }
  /* وسم المحل الوهمي: نفس علم شيب التوب بار (QTestData.active = داتاسِت demo:true أو سجلات اختبار متتبعة)،
     ولو QTestData مش محمّل نرجع لعلم الداتاسِت نفسه. من غير علم = مفيش بانر ولا شارة. */
  function fakeDataActive() {
    try { if (window.QTestData && window.QTestData.active) return !!window.QTestData.active(); } catch (e) {}
    try { var d = window.QD && window.QD.load ? window.QD.load() : null; return !!(d && d.demo === true); } catch (e) { return false; }
  }
  function fakeBanner() {
    if (!fakeDataActive()) return '';
    return '<div class="q-fake-banner q-fake-slim" role="alert"><p><b>بيانات تجريبية</b> — مش أرقام محلك، والاعتماد والتصدير مقفولين عليها.</p>' +
      (window.QTestData && window.QTestData.purge
        ? '<button type="button" class="q-fake-clear" id="qFakeClear">امسح وابدأ بأرقامي</button>' : '') + '</div>';
  }
  /* سطر الحكم الواحد فوق — القرار قبل كل اللوحات */
  function verdictPanel(d, S) {
    if (!window.QDecision) return '';
    var obj = objectiveFor(d, S), p = obj.plan;
    var buy = p.rows.filter(function (r) { return r.buy > 0; });
    var need = p.rows.filter(function (r) { return r.need > 0; });
    var unfilled = need.filter(function (r) { return r.buy < r.need; });
    var budget = cashOf(S);
    var effective = obj.effectiveCash != null ? num(obj.effectiveCash) : budget;
    var left = Math.max(0, budget - p.totalSpend);
    var reserve = Math.max(0, budget - effective);
    var feasible = !(obj.solver && obj.solver.checks && obj.solver.checks.feasible === false);
    var q = d.quality || {};
    var qualityWarn = (q.unknownLines > 0 || q.dupSku > 0 || (q.lastSaleAgeDays != null && q.lastSaleAgeDays > 30))
      ? ' تنبيه جودة بيانات: ' + fmt(q.unknownLines || 0) + ' سطر غير مربوط، ' + fmt(q.dupSku || 0) + ' كود مكرر، آخر بيع من ' + fmt(q.lastSaleAgeDays || 0) + ' يوم — راجع قبل الاعتماد.' : '';
    var gate = gateOf(d, S);
    var line;
    if (!gate.canJudge) line = 'مش قادر أحكم شراء لسه — ' + gate.headline + '.' + (gate.nextStep ? ' ' + gate.nextStep : '');
    else if (!feasible) line = 'ما تعتمدش الخطة دي — فحص جدوى السولفر بيقول فيه قيد صلب مكسور. راجع القيود والبيانات الأول.';
    else if (buy.length) line = (cashIsDefault(S) ? 'حكم توضيحي (كاش غير مؤكد): اشتري ' : 'اشتري ') + fmt(buy.length) + ' صنف بـ' + money(p.totalSpend) + ' — يفضل ' + money(left) + ' كاش' +
      (unfilled.length ? '، و' + fmt(unfilled.length) + ' صنف ناقص تغطية بالقيود' : '') + '.';
    else if (need.length) line = fmt(need.length) + ' صنف محتاج شراء لكن الخطة صفر — الكاش أو المساحة أو الصلاحية قافلين. راجع القيود قبل ما تعتمد أي حاجة.';
    else {
      var coveredRows = p.rows.filter(function (r) { return !(r.buy > 0) && r.onOrder > 0; });
      line = coveredRows.length
        ? 'مفيش شراء جديد النهاردة — فيه ' + fmt(coveredRows.length) + ' صنف جاي في أوامر شراء مفتوحة ومغطي الاحتياج، فمش هنشتري مكرر.'
        : 'مفيش شراء مطلوب النهاردة على بياناتك المسجلة الكافية للحكم — المخزون مغطي الأفق والقيود.';
    }
    var spendPct = budget > 0 ? Math.min(100, Math.round(p.totalSpend / budget * 100)) : 0;
    var vm = function (label, value, key, sub) {
      return '<div class="q-vm"><small>' + label + '</small><b class="v" data-q-key="' + key + '">' + value + '</b>' +
        (sub ? '<em>' + sub + '</em>' : '') + '</div>';
    };
    /* الحكم والإجراء أولًا، وتفاصيل بوابة البيانات بعده — الحكم نفسه بيقول
       لو مش قادر يحكم وخطوته الجاية، فالبانر الطويل ما يدفنش الإجراء */
    return '<div class="panel q-verdict" data-q-key="verdict">' +
      '<div class="q-verdict-top"><small class="q-verdict-eyebrow">حكم النهاردة · هدف ' + esc(obj.goalLabel || 'متوازن') + ' · كاش ' + money(budget) + (cashStateOf(S) === 'default' ? ' (افتراضي — اكتبه في خطة الشراء)' : cashStateOf(S) === 'unconfirmed' ? ' (غير مؤكد — أكّده بإعادة التحسين)' : '') + '</small>' +
      (fakeDataActive() ? '<span class="q-sim-badge">محاكاة — بيانات وهمية</span>' : '') + '</div>' +
      '<div class="q-verdict-line">' + esc(line) + '</div>' +
      '<div class="q-verdict-metrics">' +
      vm('شراء النهاردة', money(p.totalSpend), 'verdict-spend', fmt(buy.length) + ' صنف') +
      vm('يفضل كاش', money(left), 'verdict-left', reserve > 0 ? 'احتياطي ' + money(reserve) : 'بعد الخطة') +
      vm('هامش محمي صافي تقديري', money(p.protectedMarginNet != null ? p.protectedMarginNet : p.protectedMargin), 'verdict-margin', 'تقدير، مش ضمان') +
      vm('فجوة الحل', obj.solver ? fmt1(obj.solver.gapPct) + '%' : '—', 'verdict-gap', 'عن حد أعلى مرخّي · جودة بيانات ' + (q.dq ? fmt(q.dq.score) + '/100' : 'مش مقاسة')) +
      '</div>' +
      '<div class="q-cashbar" role="img" aria-label="الخطة بتستخدم ' + fmt(spendPct) + '% من كاش الشراء ويتبقى ' + money(left) + '">' +
      '<i class="q-cashbar-fill" style="--q-pct:' + spendPct + '%"></i></div>' +
      '<div class="q-cashbar-legend"><span>مستخدم في الخطة ' + fmt(spendPct) + '%</span><span>كاش الشراء ' + money(budget) + '</span></div>' +
      '<div class="q-verdict-actions"><button type="button" class="btn primary" id="qVerdictApprove"' + (buy.length && feasible && gate.canJudge && !cashIsDefault(S) && !fakeDataActive() ? '' : ' disabled aria-describedby="qApproveWhy"') + '>اعتمد الخطة</button>' +
      '<button type="button" class="btn" id="qVerdictReview">راجع الخطة والإثبات</button>' +
      (buy.length && feasible && gate.canJudge && !cashIsDefault(S) && !fakeDataActive() ? ''
        : '<span class="q-approve-why" id="qApproveWhy">الاعتماد مقفول: ' +
          esc(fakeDataActive() ? 'بيانات تجريبية — امسحها وادخل أرقامك'
            : !gate.canJudge ? 'بيانات ناقصة للحكم — ' + (gate.nextStep || gate.headline || 'كمّل بياناتك')
            : cashIsDefault(S) ? 'أكّد كاش الشراء الحقيقي واعمل إعادة تحسين'
            : !feasible ? 'فيه قيد صلب مكسور — راجع القيود'
            : 'مفيش سطر شراء في الخطة') + '</span>') + '</div>' +
      '<div class="q-verdict-proof"><span>' + (feasible ? 'قيود صلبة سليمة ✓' : 'قيد صلب مكسور ×') + '</span>' +
      '<span>ثقة تنبؤ: ' + (p.rows.length ? fmt(Math.round(p.rows.filter(function (r) { return r.confidence === 'عالية' || r.confidence === 'متوسطة'; }).length / p.rows.length * 100)) + '% من الأصناف متوسطة/عالية' : 'مش مقاسة') + '</span>' +
      '<span>جودة بيانات ' + (q.dq ? fmt(q.dq.score) + '/100' : 'مش مقاسة') + '</span>' +
      '<span>أفق ' + fmt(obj.horizonDays) + ' يوم</span></div>' +
      '<details class="q-verdict-more"><summary>ليه الحكم ده؟ المقايضة والإثبات</summary>' +
      '<div class="q-verdict-detail">' +
      (buy.length ? 'هامش محمي صافي تقديري ' + money(p.protectedMarginNet != null ? p.protectedMarginNet : p.protectedMargin) + ' بعد خصم سيولة ' + money(p.liquidityDiscount || 0) + ' وثابتات ' + money(p.fixedCostTotal || 0) + (reserve > 0 ? ' · احتياطي سيولة محجوز ' + money(reserve) + ' وكاش فعّال ' + money(effective) : '') + ' — تقدير من طلبك المسجل، مش ضمان. ' : '') +
      (obj.why && obj.why[0] ? esc(obj.why[0]) + ' ' : '') +
      'المقايضة والسيولة والقيود القافلة مشروحة بالأرقام في خطة الشراء تحت — والاعتماد والتصدير بياخدوا إعدادات الشاشة الحالية، ولو غيّرتها من غير إعادة تحسين هنعرض الخطة الجديدة الأول.' + esc(qualityWarn) + '</div></details></div>' + gateBannerHtml(gate);
  }
  function decisionLog() {
    try { return window.QStore.kv('decisionLog') || []; } catch (e) { return []; }
  }

  /* سيناريوهات ماذا لو: صدمات طلب/كاش/توريد على نفس الهدف والقيود */
  var _diosCache = { key: '', html: '' };
  function diosSensitivityHtml(d, S) {
    if (!window.QDecision.sensitivity || !window.QDecision.pareto) return '';
    if (d.rows.length > 400)
      return '<div style="padding:10px 14px;font-size:11px;color:var(--dim)">حساسية/Pareto متوقفة فوق 400 صنف في العرض المتزامن عشان الواجهة ما تتجمدش — السولفر الأساسي شغال، والتحليل الكامل من الـWorker.</div>';
    var cfg = objectiveConfig(S);
    var key = objectiveCacheKey(d, cfg);
    if (_diosCache.key === key && _diosCache.html) return _diosCache.html;
    var items = decisionItems(d), html = '';
    try {
      var sen = window.QDecision.sensitivity(items, cfg);
      var par = window.QDecision.pareto(items, cfg);
      var srows = sen.rows.map(function (r) {
        return '<tr' + (r.key === 'base' ? ' style="background:var(--surface-2)"' : '') + '><td><b>' + esc(r.label) + '</b></td>' +
          '<td class="num">' + money(r.spend) + '</td><td class="num">' + (r.cashLeft == null ? '—' : money(r.cashLeft)) + '</td>' +
          '<td class="num">' + fmt1(r.availabilityPct) + '%</td>' +
          '<td class="num">' + money(r.protectedMarginNet) + '</td>' +
          '<td class="num">' + fmt(r.shortfallUnits) + ' وحدة</td></tr>';
      }).join('');
      var prows = par.rows.map(function (r) {
        return '<tr><td><b>' + esc(r.label) + '</b>' + (r.onFrontier ? ' <span class="tag ok">على جبهة Pareto</span>' : ' <span class="tag">فيه بديل أحسن منه في التلاتة</span>') + '</td>' +
          '<td class="num">' + money(r.spend) + '</td><td class="num">' + (r.cashLeft == null ? '—' : money(r.cashLeft)) + '</td>' +
          '<td class="num">' + fmt1(r.availabilityPct) + '%</td>' +
          '<td class="num">' + money(r.protectedMarginNet) + '</td><td class="num">' + fmt(r.lines) + '</td></tr>';
      }).join('');
      html = '<div class="panel-head" style="border-top:1px solid var(--dq-line-soft)"><h2>حساسية: ميزانية × طلب × مدة توريد</h2>' +
        '<div class="spacer"></div><span class="chip">كل سطر حل سولفر كامل بنفس القيود</span></div>' +
        '<div class="tbl-wrap"><table><thead><tr><th>السيناريو</th><th>شراء</th><th>كاش متبقٍ</th><th>توافر متوقع</th><th>هامش صافي تقديري</th><th>احتياج ناقص</th></tr></thead><tbody>' + srows + '</tbody></table></div>' +
        '<div style="padding:8px 14px;font-size:11px;color:var(--dim)">' + esc(sen.note) + '</div>' +
        '<div class="panel-head" style="border-top:1px solid var(--dq-line-soft)"><h2>بدائل Pareto: ربح / توافر / سيولة</h2>' +
        '<div class="spacer"></div><span class="chip">نفس البيانات والقيود الصلبة</span></div>' +
        '<div class="tbl-wrap"><table><thead><tr><th>الهدف</th><th>شراء</th><th>كاش متبقٍ</th><th>توافر متوقع</th><th>هامش صافي تقديري</th><th>أصناف</th></tr></thead><tbody>' + prows + '</tbody></table></div>' +
        '<div style="padding:8px 14px;font-size:11px;color:var(--dim)">' + esc(par.note) + '</div>';
    } catch (e) { html = ''; }
    _diosCache = { key: key, html: html };
    return html;
  }
  function whatIfPanel(d, S) {
    if (!window.QDecision) return '';
    var w = window.QDecision.whatIf(decisionItems(d), Object.assign(objectiveConfig(S), { baseObjective: objectiveFor(d, S) }));
    function delta(v, suffix) {
      if (!v) return '<span style="color:var(--dim)">—</span>';
      return '<span style="color:' + (v > 0 ? 'var(--gold)' : 'var(--muted)') + '">' + (v > 0 ? '+' : '') + fmt(v) + (suffix || '') + '</span>';
    }
    var rows = w.rows.map(function (r) {
      return '<tr' + (r.key === 'base' ? ' style="background:var(--surface-2)"' : '') + '><td><b>' + esc(r.label) + '</b></td>' +
        '<td class="num">' + money(r.spend) + '<div style="font-size:10.5px">' + delta(r.spendDelta) + '</div></td>' +
        '<td class="num">' + fmt1(r.availabilityPct) + '%<div style="font-size:10.5px">' + delta(r.availabilityDelta, '%') + '</div></td>' +
        '<td class="num">' + money(r.protectedMarginNet != null ? r.protectedMarginNet : r.protectedMargin) + '<div style="font-size:10.5px">' + delta(r.marginDelta) + '</div></td>' +
        '<td class="num">' + money(r.tiedCash) + '</td><td class="num">' + fmt(r.lines) + '</td></tr>';
    }).join('');
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ماذا لو؟ — صدمات على نفس الخطة</h2><div class="spacer"></div>' +
      '<span class="chip">توافر متوقع وفلوس محبوسة وهامش تقديري</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>السيناريو</th><th>شراء</th><th>توافر متوقع</th><th>هامش محمي صافي تقديري</th><th>فلوس محبوسة</th><th>أصناف</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div style="padding:10px 14px;font-size:11px;color:var(--dim)">' + esc(w.note) + '</div>' +
      diosSensitivityHtml(d, S) + '</div>';
  }

  /* سجل قرارات معتمدة + متابعة فعلية لقياس الدقة من مبيعات مسجلة بعد الاعتماد */
  function logPanel(d, S) {
    if (!window.QDecision) return '';
    var log = decisionLog();
    var stockNow = {};
    d.rows.forEach(function (r) { stockNow[r.id] = r.stock; });
    var body = log.length ? log.slice().reverse().slice(0, 6).map(function (rec) {
      var sold = {}, _alias = {};
      d.rows.forEach(function (r) { _alias[r.id] = r.id; if (r.sku) _alias[r.sku] = r.id; });
      (d.recentOrders || []).forEach(function (o) {
        if (o.date < rec.date) return;
        (o.lines && o.lines.length ? o.lines : [o]).forEach(function (l) {
          var id = _alias[l.itemId || l.sku]; if (id) sold[id] = (sold[id] || 0) + num(l.qty);
        });
      });
      var actuals = {};
      (rec.lines || []).forEach(function (l) { actuals[l.id] = { sold: sold[l.id] || 0, stockNow: stockNow[l.id] }; });
      var sc = window.QDecision.scoreRecord(rec, actuals);
      return '<div style="padding:10px 14px;border-top:1px solid var(--border)">' +
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><b style="font-size:13px">' + esc(rec.date) + ' · هدف ' + esc(rec.goalLabel) + '</b>' +
        '<span class="chip">شراء معتمد ' + money(rec.expected.spend) + '</span>' +
        '<span class="chip gold">هامش متوقع ' + money(rec.expected.protectedMargin) + '</span>' +
        (sc.accuracyPct == null ? '<span class="chip">الدقة لسه ما اتقاستش</span>'
          : '<span class="chip">محقق ' + money(sc.realizedMargin) + ' (' + fmt1(sc.accuracyPct) + '% من المتوقع)</span>') +
        (rec.poNos && rec.poNos.length ? '<span class="chip">أوامر: ' + esc(rec.poNos.join('، ')) + '</span>' : '') +
        (rec.pendingSupplier && rec.pendingSupplier.length ? '<span class="chip">⚠ ' + fmt(rec.pendingSupplier.length) + ' بند من غير أمر (مورد غير مربوط)</span>' : '') + '</div>' +
        '<div style="font-size:11.5px;color:var(--muted);line-height:1.9;margin-top:4px">' +
        'قيود: كاش ' + (rec.constraints.cash == null ? 'بلا حد' : money(rec.constraints.cash)) + ' · أفق ' + fmt(rec.constraints.horizonDays) + ' يوم · ' +
        fmt(sc.totalLines) + ' صنف · اتباع ' + fmt(sc.soldUnits) + ' من ' + fmt(sc.buyUnits) + ' وحدة معتمدة' +
        (sc.sellThroughPct == null ? '' : ' (' + fmt1(sc.sellThroughPct) + '%)') +
        (sc.stockedOutLines ? ' · ' + fmt(sc.stockedOutLines) + ' صنف خلص من المخزون' : '') +
        '<div style="color:var(--dim)">' + esc(sc.note) + '</div></div></div>';
    }).join('')
      : '<div style="padding:14px;color:var(--muted);font-size:12.5px;line-height:1.9">لسه مفيش قرار معتمد. راجع خطة الشراء ودوس «اعتمد الخطة» — هتتسجل بهدفها وقيودها وتوقعها، وبعدين نقيس دقتها من مبيعاتك الفعلية.</div>';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>سجل القرارات المعتمدة</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(log.length) + ' قرار</span></div>' + body + '</div>';
  }

  /* لوحة تشغيل/تكامل: اللي مربوط فعليًا بالبيانات + محاكاة موسومة بوضوح.
     مفيش ادعاء تكامل حي: CSV/API/مزامنة هنا mock في الذاكرة بس. */
  function wiringPanel(d, S) {
    var offers = 0, branches = 0, batches = 0, energy = 0, shelf = 0;
    d.rows.forEach(function (r) {
      if (r.supplierOffers && r.supplierOffers.length) offers++;
      if (r.branchStock && (Array.isArray(r.branchStock) ? r.branchStock.length : Object.keys(r.branchStock).length)) branches++;
      if (r.batches && r.batches.length) batches++;
      if (r.energyPerUnit != null) energy++;
      if (r.shelfLifeDays != null) shelf++;
    });
    var chip = function (label, n) {
      return '<span class="chip" style="' + (n ? 'background:#E6F4F1;border:1px solid #0F766E;color:#12233F' : '') + '">' +
        esc(label) + ': ' + fmt(n) + '/' + fmt(d.rows.length) + ' صنف</span>';
    };
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>توصيل البيانات والتشغيل</h2><div class="spacer"></div>' +
      '<span class="chip" style="background:#FDEEE6;border:1px solid #E4572E;color:#12233F">تكامل/مزامنة = محاكاة موسومة، مش حي</span></div>' +
      '<div style="padding:12px 14px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      chip('عروض موردين للسولفر', offers) + chip('أرصدة فروع', branches) +
      chip('دفعات صلاحية FEFO', batches) + chip('طاقة/وحدة', energy) + chip('عمر رف', shelf) +
      '</div><div style="padding:0 14px 12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn" id="bmOpsMock">فحص إنتاج/مسارات (محاكاة)</button>' +
      '<button class="btn" id="bmIntegMock">فحص استيراد/API (محاكاة)</button>' +
      '<button class="btn" id="bmSyncMock">فحص مزامنة جهازين (محاكاة)</button>' +
      '<span id="bmMockStatus" style="font-size:11.5px;color:var(--muted);line-height:1.9;flex:1;min-width:220px">الفحوص دي بتشغل الوحدات المحلية على بيانات الشاشة/سيناريو جاهز في الذاكرة — مفيش شبكة ولا حفظ ولا إرسال.</span>' +
      '</div></div>';
  }

  function view() {
    var S = settings(), d = data();
    var totalDaily = d.dailyTotal.reduce(function (a, x) { return a + x; }, 0) / d.dailyTotal.length;
    var annual = totalDaily * 365;
    var wCost = d.rows.reduce(function (a, r) { return a + r.cost * r.qty90; }, 0) / (d.rows.reduce(function (a, r) { return a + r.qty90; }, 0) || 1);
    var e = eoq(annual, S.orderCost, wCost, S.holdRate);
    var sd = Math.sqrt(d.dailyTotal.reduce(function (a, x) { var m = totalDaily; return a + (x - m) * (x - m); }, 0) / d.dailyTotal.length);
    var ss = safetyStock(S.z, sd, S.lead);
    var rp = rop(totalDaily, S.lead, ss);
    var be = breakEven(d.fixed, d.contrib);
    var cash = cashForecast(d.collectRate, d.rev30, d.fixed);
    var topItems = d.sorted.filter(function (r) { return r.qty90 > 0; }).slice(0, 3);
    var coverAll = totalDaily > 0 ? d.rows.reduce(function (a, r) { return a + r.stock; }, 0) / totalDaily : 0;

    var cards = [];

    cards.push(eqCard({
      title: 'كمية الطلب الاقتصادية (EOQ)',
      formula: 'EOQ = √(2 · D · S / H)   H = تكلفة الوحدة × نسبة التخزين',
      inputs: [
        ['D — الطلب السنوي', fmt(annual) + ' وحدة'],
        ['S — تكلفة طلب واحد', money(S.orderCost)],
        ['H — تكلفة تخزين الوحدة/سنة', money(wCost * S.holdRate) + '  (' + money(wCost) + ' × ' + pct(S.holdRate) + ')'],
        ['المصدر', fmt(d.days.length) + ' يوم مبيعات · ' + fmt(d.rows.length) + ' صنف']
      ],
      result: e.ok ? 'اطلب ' + fmt(e.value) + ' وحدة في الطلب الواحد · حوالي ' + fmt1(e.orders) + ' طلب في السنة' : 'محتاج مبيعات ومخزون مسجلين',
      note: e.ok ? 'اطلب الكمية دي كل مرة بدل ما تطلب شوية كل يوم — أرخص في التوريد وأخف على المخزن.' : '',
      go: 'stock', goLabel: 'المخزون'
    }));

    cards.push(eqCard({
      title: 'نقطة إعادة الطلب (ROP) + مخزون الأمان',
      formula: 'SS = Z · σ · √L      ROP = (متوسط الاستهلاك اليومي × L) + SS',
      inputs: [
        ['متوسط الاستهلاك اليومي', fmt1(totalDaily) + ' وحدة/يوم'],
        ['σ — الانحراف المعياري للطلب اليومي', fmt2(sd) + ' وحدة (من ' + fmt(d.days.length) + ' يوم)'],
        ['L — مدة التوريد', fmt(S.lead) + ' يوم'],
        ['Z — مستوى الخدمة', fmt2(S.z) + '  (يعني خدمة 95٪)']
      ],
      result: 'اطلب لما المخزون يوصل ' + fmt(rp) + ' وحدة · منها ' + fmt(ss) + ' مخزون أمان',
      note: 'دي نقطة إحصائية: معدل × توريد + أمان Z·σ·√L. حاسبة إعادة الطلب في قرار الشراء أمانها 7 أيام ثابتة (معدل × (توريد+7)) فالرقمين ممكن يختلفوا — كل واحد موسوم بصيغته ومدخلاته، ما تقارنش رقم من غير صيغته.',
      go: 'stock', goLabel: 'المخزون'
    }));

    cards.push(eqCard({
      title: 'تصنيف ABC (باريتو 80/20)',
      formula: 'ABC = ترتيب الأصناف بقيمة البيع تنازليًا، والتجميع التراكمي: A حتى 80٪ · B حتى 95٪ · C الباقي',
      inputs: [
        ['قيمة المبيعات (90 يوم)', money(d.totRev90)],
        ['عدد الأصناف', fmt(d.rows.length) + ' صنف'],
        ['أصناف A', fmt(d.aCount) + ' صنف = ' + fmt(d.aCount / (d.rows.length || 1) * 100) + '% من الأصناف']
      ],
      result: d.aCount + ' صنف من ' + d.rows.length + ' (' + fmt(d.aCount / (d.rows.length || 1) * 100) + '%) بيعملوا 80% من فلوسك',
      note: 'اختبار باريتو الحقيقي: أعلى ' + fmt(d.top20N) + ' صنف (20٪ من أصنافك) بيعملوا ' + pct(d.top20Share) + ' من المبيعات. ' +
        (d.top20Share >= 0.7 ? 'يعني عندك شوية أصناف مسيطرة — دي اللي تتابعها يوميًا.' : 'يعني مبيعاتك موزّعة على أصناف كتير — مفيش شوية أصناف شايلة المحل، وده بيصعّب الإدارة ويحتاج مراجعة تشكيلة.'),
      go: 'analytics', goLabel: 'التحليلات'
    }));

    cards.push(eqCard({
      title: 'تصنيف XYZ (ثبات الطلب)',
      formula: 'CV = σ / μ      X: CV < 0.5   ·   Y: 0.5 – 1.0   ·   Z: CV ≥ 1.0',
      inputs: [
        ['σ و μ', fmt2(sd) + ' / ' + fmt1(totalDaily) + ' وحدة'],
        ['CV على أساس أسبوعي', fmt2(d.rows.filter(function (r) { return r.wMean > 0; }).reduce(function (a, r) { return a + r.cv; }, 0) / (d.rows.filter(function (r) { return r.wMean > 0; }).length || 1)) + ' (متوسط الأصناف)'],
        ['أصناف X', fmt(d.rows.filter(function (r) { return r.xyz === 'X' && r.qty90 > 0; }).length) + ' · Y ' + fmt(d.rows.filter(function (r) { return r.xyz === 'Y' && r.qty90 > 0; }).length) + ' · Z ' + fmt(d.rows.filter(function (r) { return r.xyz === 'Z' && r.qty90 > 0; }).length)],
        ['ADI — الفترة بين الطلبات (متوسط الأصناف)', fmt2(avgOf(d.rows, 'adi')) + ' يوم'],
        ['CV² للطلبات الفعلية', fmt2(avgOf(d.rows, 'cvsq'))]
      ],
      result: (function () {
        var withSales = d.rows.filter(function (r) { return r.wMean > 0; });
        if (!withSales.length) return 'محتاج مبيعات مسجلة';
        var avgCv = withSales.reduce(function (a, r) { return a + r.cv; }, 0) / withSales.length;
        return 'متوسط تقلب الأصناف ' + fmt2(avgCv) + ' → ' + (avgCv < 0.5 ? 'الطلب ثابت (X) — ينفع تعتمد على متوسط بسيط' : (avgCv < 1 ? 'تقلب متوسط (Y) — خُد مخزون أمان' : 'تقلب عالي (Z) — اطلب على الحاجة، مش تخزين'));
      })(),
      note: 'تصنيف سينتيتوس-بويلان للأصناف المتقطعة (ADI × CV²): منتظم ' + fmt(countPattern(d.rows, 'منتظم')) + ' · متقلب ' + fmt(countPattern(d.rows, 'متقلب')) + ' · متقطع ' + fmt(countPattern(d.rows, 'متقطع')) + ' · متقطع ومتقلب ' + fmt(countPattern(d.rows, 'متقطع ومتقلب')) + '. الأصناف المتقطعة تتعامل بحد إعادة طلب أعلى مش بمتوسط يومي.',
      go: 'analytics', goLabel: 'التحليلات'
    }));

    cards.push(eqCard({
      title: 'تنبؤ الطلب (متوسط متحرك) + الخطأ',
      formula: 'MA(n) = مجموع آخر n يوم ÷ n      MAPE = متوسط |التوقع − الفعلي| ÷ الفعلي',
      inputs: [
        ['MA 7 أيام', fmt1(d.ma7) + ' وحدة/يوم'],
        ['MA 30 يوم', fmt1(d.ma30) + ' وحدة/يوم'],
        ['MA 90 يوم', fmt1(d.ma90) + ' وحدة/يوم'],
        ['MAPE على ' + fmt(d.mapeN) + ' يوم', d.mape == null ? '—' : pct(d.mape)]
      ],
      result: 'توقع الشهر الجاي ' + fmt(d.ma7 * 30) + ' وحدة (على MA7) · ' + fmt(d.ma30 * 30) + ' وحدة (على MA30)',
      note: d.mape == null ? 'محتاج مبيعات كفاية لحساب الخطأ.' : 'خطأ التوقع ' + pct(d.mape) + ' — كل ما يقل، المتوسط ده يبقى أدق للطلب.',
      go: 'analytics', goLabel: 'التحليلات'
    }));

    cards.push(eqCard({
      title: 'نقطة التعادل',
      formula: 'BE (وحدات) = التكاليف الثابتة ÷ هامش الوحدة      هامش الوحدة = سعر البيع − التكلفة',
      inputs: [
        ['التكاليف الثابتة/شهر', money(d.fixed) + '  (مرتبات ' + money(d.payroll) + ' + مصاريف ' + money(d.expenses) + ')'],
        ['هامش الوحدة', money(d.contrib)],
        ['متوسط سعر البيع', money(d.avgPrice)]
      ],
      result: be == null ? 'محتاج مبيعات مسجلة' : 'لازم تبيع ' + fmt(be) + ' وحدة/شهر (' + money(be * d.avgPrice) + ') عشان تغطي مصاريفك',
      note: be == null ? '' : 'اللي بعد كده مكسب. آخر 30 يوم بعت ' + fmt(d.q30) + ' وحدة — ' + (d.q30 >= be ? 'فوق التعادل بـ' + fmt(d.q30 - be) + ' وحدة' : 'ناقص ' + fmt(be - d.q30) + ' وحدة'),
      go: 'money', goLabel: 'الفلوس'
    }));

    cards.push(eqCard({
      title: 'توقع الكاش 30 يوم',
      formula: 'الكاش المتوقع = (نسبة التحصيل × إيراد الشهر) − التكاليف الثابتة',
      inputs: [
        ['نسبة التحصيل (مدفوع ÷ إجمالي)', pct(d.collectRate)],
        ['إيراد آخر 30 يوم', money(d.rev30)],
        ['المدفوع فعلًا', money(d.paid30)],
        ['مستحق على العملاء', money(d.due) + ' · مستحق للموردين ' + money(d.payables)]
      ],
      result: (cash >= 0 ? 'فاضي ' : 'ناقص ') + money(Math.abs(cash)) + ' كاش حر آخر الشهر',
      note: 'لو حصّلت نص المستحق (' + money(d.due * 0.5) + ') الكاش يبقى ' + money(cash + d.due * 0.5) + '.',
      go: 'money', goLabel: 'الفلوس'
    }));

    cards.push(eqCard({
      title: 'عمر المخزون والفلوس المحبوسة',
      formula: 'أيام التغطية = المخزون ÷ متوسط الاستهلاك اليومي      الفلوس المحبوسة = المخزون × التكلفة',
      inputs: [
        ['قيمة المخزون', money(d.stockValue)],
        ['تغطية إجمالية', fmt1(coverAll) + ' يوم'],
        ['أصناف فوق 60 يوم', fmt(d.slowCount) + ' صنف'],
        ['فلوس محبوسة فيها', money(d.slowValue)]
      ],
      result: fmt(d.slowCount) + ' صنف بيحبسوا ' + money(d.slowValue) + ' من كاشك',
      note: 'دي فلوس واقفة على الرف — عرض أو تخفيض بيرجّعها كاش.',
      go: 'stock', goLabel: 'المخزون'
    }));

    /* جدول ABC/XYZ */
    var abcRows = d.sorted.filter(function (r) { return r.qty90 > 0; }).slice(0, 8).map(function (r) {
      return '<tr><td><b>' + esc(r.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.cat) + '</div></td>' +
        '<td class="num">' + fmt(r.qty90) + '</td><td class="num">' + money(r.rev90) + '</td>' +
        '<td class="num">' + pct(r.share) + '</td><td class="num">' + pct(r.cumShare) + '</td>' +
        '<td><span class="tag ' + (r.abc === 'A' ? 'ok' : (r.abc === 'B' ? 'warn' : '')) + '">' + r.abc + '</span></td>' +
        '<td><span class="tag ' + (r.xyz === 'X' ? 'ok' : (r.xyz === 'Y' ? 'warn' : 'bad')) + '">' + r.xyz + '</span></td>' +
        '<td class="num">' + fmt2(r.cv) + '</td>' +
        '<td class="num">' + (r.adi == null ? '—' : fmt2(r.adi)) + '</td>' +
        '<td><span class="tag">' + esc(r.pattern) + '</span></td></tr>';
    }).join('') || '<tr><td colspan="10" style="padding:16px;color:var(--muted)">مفيش مبيعات في آخر 90 يوم.</td></tr>';

    var eoqRows = topItems.map(function (r) {
      var it = eoq(r.daily * 365, S.orderCost, r.cost, S.holdRate);
      var ssI = safetyStock(S.z, r.sd, r.lead);
      var rpI = rop(r.daily, r.lead, ssI);
      return '<tr><td><b>' + esc(r.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' +
        fmt2(r.daily) + '/يوم × توريد ' + fmt(r.lead) + ' يوم = ' + fmt1(r.daily * r.lead) +
        ' + أمان إحصائي ' + fmt1(ssI) + ' (Z=' + fmt2(S.z) + ' · σ=' + fmt2(r.sd) + ' · √' + fmt(r.lead) + ')</div></td>' +
        '<td class="num">' + fmt2(r.daily) + '</td>' +
        '<td class="num">' + (it.ok ? fmt(it.value) : '—') + '</td>' +
        '<td class="num">' + fmt1(ssI) + '</td>' +
        '<td class="num">' + fmt1(rpI) + '</td>' +
        '<td class="num" style="color:' + (r.stock < rpI ? 'var(--red)' : 'var(--green)') + '">' + fmt(r.stock) + '</td>' +
        '<td>' + (r.stock < rpI ? '<span class="tag bad">تحت نقطة الطلب نظريًا</span>' : '<span class="tag ok">فوق نقطة الطلب</span>') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--muted)">محتاج أصناف اتباعت في آخر 90 يوم.</td></tr>';

    try { _renderedFingerprint = planFingerprint(S, objectiveFor(d, S)); } catch (e) { _renderedFingerprint = ''; }
    /* الحكم أولًا: بانر تجريبي مضغوط ثم الحكم والإجراء، والعنوان بعده */
    return fakeBanner() + verdictPanel(d, S) +
      head('العقل الذكي', 'كل اقتراح هنا بيتحسب بمعادلة مكتوبة من بيانات محلك — نفس المدخلات تطلع نفس المخرجات بالظبط.',
      '<button class="btn" data-brain-go="hub">نظرة عامة</button>',
      '<span class="chip gold">' + fmt(cards.length) + ' معادلة</span><span class="chip">' + fmt(d.days.length) + ' يوم بيانات</span>') +
      decisionPanel(d, S) +
      '<div class="kpis top q-kpis-4">' +
      kpi('متوسط الطلب اليومي', fmt1(totalDaily) + ' وحدة', 'من ' + fmt(d.days.length) + ' يوم', 'blue') +
      kpi('أصناف A', fmt(d.aCount) + ' / ' + fmt(d.rows.length), 'ببيعوا 80% من الفلوس', 'gold') +
      kpi('خطأ التوقع (MAPE أسبوعي)', d.mape == null ? '—' : pct(d.mape), d.mape == null ? 'محتاج بيانات' : 'أقل = أدق · ' + fmt(d.weekly.length) + ' أسبوع', d.mape != null && d.mape < 0.3 ? 'green' : 'orange') +
      kpi('كاش متوقع 30 يوم', money(cash), 'بعد التكاليف الثابتة', cash >= 0 ? 'green' : 'red') + '</div>' +
      modelPanel(d, S) + alertsPanel(d, S) + valuePanel(d, S) +
      whatIfPanel(d, S) + logPanel(d, S) + chainPanel(d, S) + retailPanel(d, S) + opsPanel(d, S) + wiringPanel(d, S) +
      '<div class="panel" style="margin-top:18px"><div class="panel-head"><h2>المعادلات والإثبات التفصيلي</h2><div class="spacer"></div><span class="chip">لمن عايز يدقق</span></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;padding:14px;align-items:start" class="q-eq-grid">' + cards.join('') + '</div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ABC / XYZ — أعلى 8 أصناف بقيمة البيع (90 يوم)</h2><div class="spacer"></div><span class="chip">باريتو + معامل التباين</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>الكمية</th><th>قيمة البيع</th><th>النسبة</th><th>تراكمي</th><th>ABC</th><th>XYZ</th><th>CV أسبوعي</th><th>ADI</th><th>نمط الطلب</th></tr></thead><tbody>' + abcRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>EOQ و ROP لأهم 3 أصناف</h2><div class="spacer"></div><span class="chip">نقطة إحصائية: معدل×توريد + Z·σ·√L</span></div>' +
      '<div style="padding:10px 14px 0;font-size:11.5px;color:var(--dim);line-height:1.8">كل سطر مكتوب تحته مدخلاته بالأرقام. دي غير نقطة حاسبة إعادة الطلب (أمان 7 أيام: معدل × (توريد+7)) — اختلاف الرقم بين الشاشتين سببه اختلاف الأمان، والصيغة مكتوبة في الاتنين.</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>معدل الطلب/يوم</th><th>EOQ</th><th>مخزون أمان</th><th>نقطة الطلب</th><th>المخزون الحالي</th><th>الحالة</th></tr></thead><tbody>' + eoqRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مدخلات المعادلات (بتتحفظ وتتدخل في كل حساب)</h2><div class="spacer"></div><span class="chip gold">حتمي</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:end">' +
      '<label><div class="fl">تكلفة طلب واحد (S)</div><input class="input" id="bmS" inputmode="decimal" value="' + fmt(S.orderCost) + '"></label>' +
      '<label><div class="fl">نسبة التخزين السنوية (H)</div><input class="input" id="bmH" inputmode="decimal" value="' + fmt(S.holdRate * 100) + '"></label>' +
      '<label><div class="fl">مدة التوريد (L) بالأيام</div><input class="input" id="bmL" inputmode="numeric" value="' + fmt(S.lead) + '"></label>' +
      '<div style="justify-self:start"><button class="btn primary" id="bmSave">احسب تاني</button></div>' +
      '<div style="grid-column:1/5;font-size:11px;color:var(--dim)">Z ثابت على ' + fmt2(S.z) + ' (خدمة 95٪). الحساب كله جمع وضرب وقسمة وجذر تربيعي على بياناتك — مفيش عشوائية ولا ترتيب بيتغير.</div></div></div>';
  }

  var _renderedFingerprint = '';
  function planFingerprint(S, obj) {
    /* البصمة بتشمل الإعدادات (منها الكاش) وكل سطر له احتياج أو شراء:
       كمية/صرف/مورد/احتياج/مخزون/تكلفة — تغيير أي رقم معروض أو مورد
       الأمر في الخلفية بيكسر البصمة وبيجبر إعادة عرض قبل الاعتماد. */
    return JSON.stringify([objectiveConfig(S), obj.plan.totalSpend,
      obj.plan.rows.filter(function (r) { return r.buy > 0 || r.need > 0; })
        .map(function (r) { return [r.id, r.buy, r.spend, r.supplier || null, r.need, r.stock, r.cost]; })]);
  }
  function toast(msg) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(msg, 3600); } catch (e) {} }
  /* بوابة اعتماد/تصدير فعلية لا شكلية: الفحص هنا وقت التنفيذ نفسه، فتعطيل
     الزر في الواجهة مش هو الحماية — النقر القسري البرمجي (onclick مباشرة أو
     إزالة disabled) بيعدي على نفس الفحوص وبيتقفل بسبب عربي واضح، ومفيش
     قرار ولا أمر شراء بيتنشأ في أي حالة مقفولة.
     purpose: 'approve' (افتراضي) بيطلب سطر شراء فعلي فوق باقي الشروط،
     و'export' بيطلب نفس سلامة البيانات/الكاش/الجدوى من غير شرط سطر الشراء. */
  function gateScreenPlan(purpose) {
    var act = purpose === 'export' ? 'التصدير' : 'الاعتماد';
    if (fakeDataActive()) {
      toast('دي بيانات وهمية للتجربة — الاعتماد والتصدير مقفولين. امسح التجريبي وادخل أرقامك الأول.');
      return null;
    }
    var S = screenSettings(), d = data();
    var gate = gateOf(d, S);
    /* gi بيغطي غياب/وقوع QDataGate: fallback gateOf ما بيرجعش
       isDemo/isCorrupt وبيحكم canJudge بوجود أصناف ومبيعات بس، فالعلمين
       الخام من gateInput يقفلوا هنا زي بوابة التنبيهات بالظبط — بيانات
       تالفة من غير وحدة البوابة ما تعديش اعتماد ولا تصدير خطة/واتساب. */
    var gi = (d && d.gateInput) || {};
    if (!gate.canJudge || gate.isDemo || gate.isCorrupt || gi.demo || gi.corrupt ||
        (window.QDataGate && gate.canRecommend === false && cashStateOf(S) === 'user')) {
      toast(act + ' مقفول: ' +
        ((gate.isCorrupt || gi.corrupt) ? 'البيانات تالفة أو غير مقروءة سليم — '
          : (gate.isDemo || gi.demo) ? 'دي بيانات وهمية للتجربة — '
          : 'البيانات ناقصة أو غير صالحة للحكم — ') +
        (gate.nextStep || gate.headline || 'كمّل أصنافك ومبيعاتك الحقيقية وارجع هنا.'));
      return null;
    }
    if (cashStateOf(S) !== 'user') {
      toast('أكّد ميزانية الكاش الحقيقية بنفسك (اكتب الرقم أو اضغط إعادة تحسين لتأكيد المعروض) — الرقم الممتلئ مسبقًا لوحده مش تأكيد، و' + act + ' مقفول لحد التأكيد الصريح.');
      var c = $('bmCash'); if (c) { c.focus(); c.scrollIntoView({ block: 'center' }); }
      return null;
    }
    var obj = currentObjective(d, S);
    if (obj && obj.solver && obj.solver.checks && obj.solver.checks.feasible === false) {
      toast(act + ' مقفول: الخطة غير قابلة للتنفيذ — فحص جدوى السولفر بيقول فيه قيد صلب مكسور (كاش/مساحة/صلاحية/حد أدنى). راجع القيود والبيانات الأول.');
      return null;
    }
    /* مفيش بصمة معروضة أصلًا (bind من غير view/حساب البصمة فشل) =
       مفيش خطة شافها المستخدم، فالاعتماد/التصدير يقف ويعيد العرض —
       مش يعدي على خطة غير معروضة. وكسر البصمة (كاش جديد مكتوب ونقر
       فوري مثلًا) بيحفظ الإعدادات الجديدة ويعيد العرض برسالة واضحة،
       ومفيش قرار/أمر/تصدير من أرقام قديمة ولا جديدة قبل ما يشوفها. */
    if (!_renderedFingerprint || planFingerprint(S, obj) !== _renderedFingerprint) {
      saveSettings({ goal: S.goal, tradeoff: S.tradeoff, weights: S.weights, cashBudget: S.cashBudget, cashBudgetSource: S.cashBudgetSource, cashConfirmedVia: S.cashConfirmedVia, spaceBudget: S.spaceBudget, holdRate: S.holdRate, branchId: S.branchId || null });
      toast(_renderedFingerprint
        ? 'الإعدادات أو البيانات اتغيرت عن الخطة المعروضة — دي الخطة الجديدة، راجعها و' + (purpose === 'export' ? 'صدّر' : 'اعتمد') + ' تاني. مفيش حاجة اتنفذت من الأرقام القديمة.'
        : 'مفيش خطة معروضة متسجلة — الشاشة اتعادت عشان تراجع الخطة الحالية الأول، وبعدين ' + (purpose === 'export' ? 'صدّر' : 'اعتمد') + '. مفيش حاجة اتنفذت.');
      if (window.__qarar2) window.__qarar2.go('brain');
      return null;
    }
    if (purpose !== 'export') {
      var buyLines = ((obj && obj.plan && obj.plan.rows) || []).filter(function (r) { return r.buy > 0; });
      if (!buyLines.length) {
        toast('الاعتماد مقفول: مفيش سطر شراء في الخطة الحالية — المخزون والوارد مغطيين الاحتياج أو القيود قافلة الشراء، فمفيش قرار شراء يتعتمد ولا أمر يتنشأ.');
        return null;
      }
    }
    return { S: S, d: d, obj: obj, gate: gate };
  }
  /* بوابة تصدير التنبيهات — أخف من بوابة الخطة عمدًا: تنبيهات CSV تقرير
     حالة، مش خطة شراء، فالكاش غير المؤكد وغياب سطر الشراء ما يقفلوش
     (عشان كده canRecommend مش بيتفحص هنا: هو بيطوي تأكيد الكاش جواه).
     اللي بيقفل: بيانات وهمية/ناقصة/تالفة — تنبيه مبني على بيانات مش
     صالحة للحكم (canJudge=false أو isDemo/isCorrupt) مضلل حتى لو تقرير.
     الفحص وقت التنفيذ نفسه ضد النقر القسري، والتصدير قراءة بس: عمره ما
     بينشئ قرار ولا أمر شراء. gi بيغطي غياب QDataGate (fallback gateOf
     ما بيرجعش isDemo/isCorrupt، بس gateInput شايل العلمين خام). */
  function gateAlertsExport() {
    if (fakeDataActive()) {
      toast('تصدير التنبيهات مقفول: دي بيانات وهمية للتجربة — امسح التجريبي وادخل أرقامك الأول.');
      return null;
    }
    var S = screenSettings(), d = data();
    var gate = gateOf(d, S);
    var gi = (d && d.gateInput) || {};
    if (!gate.canJudge || gate.isDemo || gate.isCorrupt || gi.demo || gi.corrupt) {
      toast('تصدير التنبيهات مقفول: ' +
        ((gate.isCorrupt || gi.corrupt) ? 'البيانات تالفة أو غير مقروءة سليم — '
          : (gate.isDemo || gi.demo) ? 'دي بيانات وهمية للتجربة — '
          : 'البيانات ناقصة أو غير صالحة للحكم — ') +
        (gate.nextStep || gate.headline || 'كمّل أصنافك ومبيعاتك الحقيقية وارجع هنا.'));
      return null;
    }
    return { S: S, d: d, gate: gate };
  }
  function bind() {
    document.querySelectorAll('[data-brain-go]').forEach(function (b) {
      b.onclick = function () { if (window.__qarar2) window.__qarar2.go(this.getAttribute('data-brain-go')); };
    });
    ['bmWProfit','bmWAvail','bmWLiq','bmWEnergy','bmWDelivery'].forEach(function(id){var el=$(id);if(el)el.addEventListener('input',function(){var v=$(id+'Val');if(v)v.textContent=el.value;});});
    /* كتابة فعلية في حقل الكاش = فعل تأكيد صريح؛ مجرد وجود رقم ممتلئ
       مسبقًا أو تغييره برمجيًا من غير حدث input مش تأكيد. */
    var cashEl = $('bmCash');
    if (cashEl) cashEl.addEventListener('input', function () {
      if (cashEl.dataset) cashEl.dataset.cashTyped = '1';
    });
    /* مؤشر إعدادات غير مطبقة: أي تغيير يقفل الاعتماد/التصدير لحد إعادة التحسين */
    ['bmGoal','bmTrade','bmCash','bmSpace','bmBranch','bmWProfit','bmWAvail','bmWLiq','bmWEnergy','bmWDelivery'].forEach(function (id) {
      var el = $(id); if (!el) return;
      ['input', 'change'].forEach(function (ev) { el.addEventListener(ev, function () {
        var dirty = $('bmDirty'); if (dirty) dirty.style.display = '';
        ['bmApprove', 'bmPlanCsv', 'bmWhats', 'qVerdictApprove'].forEach(function (bid) {
          var b = $(bid); if (b) { b.disabled = true; b.title = 'اعمل إعادة تحسين الأول عشان تعتمد الخطة اللي شايفها'; }
        });
      }); });
    });
    var cs = $('bmCashSave');
    if (cs) cs.onclick = function () {
      /* سطح تقدم عربي صادق: مراحل تحضير + نسبة تقديرية + إلغاء قبل بدء
         الحساب المتزامن. النسبة مش قياس داخلي من السولفر. */
      var host = $('bmSolverProgress');
      if (host && !host.hidden) return;
      var stages = ['بنجهّز بيانات الأصناف والمبيعات', 'بنفحص القيود: كاش ومساحة وصلاحية', 'بنحسب الخطة ونراجع الفجوة'];
      var started = Date.now(), cancelled = false, timer = null;
      if (host) {
        host.hidden = false;
        host.innerHTML = '<div class="q-sp-head"><b>إعادة تحسين بالسولفر</b>' +
          '<button type="button" class="btn sm" id="bmSolverCancel">إلغاء</button></div>' +
          '<div class="q-sp-bar" role="progressbar" aria-label="تقدم إعادة التحسين (نسبة تقديرية)" aria-valuemin="0" aria-valuemax="100" aria-valuenow="8"><i style="width:8%"></i></div>' +
          '<div class="q-sp-meta" role="status"></div>';
        var cb0 = $('bmSolverCancel');
        if (cb0) cb0.onclick = function () {
          cancelled = true; clearInterval(timer);
          host.innerHTML = '<div class="q-sp-meta" role="status">اتلغت إعادة التحسين — الخطة اللي شايفها زي ما هي، ومفيش حاجة اتعتمدت.</div>';
          setTimeout(function () { host.hidden = true; host.innerHTML = ''; }, 2600);
        };
      }
      function paint(pct, stage) {
        if (!host || cancelled) return;
        var bar = host.querySelector('.q-sp-bar'), fill = host.querySelector('.q-sp-bar i'), meta = host.querySelector('.q-sp-meta');
        if (bar) bar.setAttribute('aria-valuenow', pct);
        if (fill) fill.style.width = pct + '%';
        if (meta) meta.textContent = stages[stage] + ' · حوالي ' + pct + '% (تقديرية) · ' +
          Math.max(0, Math.round((Date.now() - started) / 100) / 10) + ' ث';
      }
      paint(8, 0);
      timer = setInterval(function () {
        var el = Date.now() - started;
        paint(Math.min(92, 8 + Math.round(el / 9)), el < 220 ? 0 : el < 460 ? 1 : 2);
      }, 90);
      setTimeout(function () {
        clearInterval(timer);
        if (cancelled) return;
        paint(96, 2);
      var spaceRaw = String(($('bmSpace') || {}).value || '').replace(/[^\d.]/g, '');
      var _cashEl = $('bmCash');
      var _cashRaw = String((_cashEl || {}).value || '').replace(/[^\d.]/g, '');
      /* ضغط «إعادة تحسين» فعل تأكيد صريح للرقم المعروض — ده الطريق اللي
         الرقم الممتلئ مسبقًا بيبقى بيه مؤكد، وطريقته بتتخزن مع مصدره. */
      saveSettings({
        cashBudget: _cashRaw === '' ? null : Math.max(0, num(_cashRaw)),
        cashBudgetSource: _cashRaw === '' ? 'default' : 'user',
        cashConfirmedVia: _cashRaw === '' ? null
          : (_cashEl && _cashEl.dataset && _cashEl.dataset.cashTyped === '1' ? 'typed' : 'confirm-button'),
        goal: ($('bmGoal') || {}).value || 'balanced',
        tradeoff: num(($('bmTrade') || {}).value, 0.5),
        weights: { profit: num(($('bmWProfit') || {}).value, 30), availability: num(($('bmWAvail') || {}).value, 30), liquidity: num(($('bmWLiq') || {}).value, 20), energy: num(($('bmWEnergy') || {}).value, 10), delivery: num(($('bmWDelivery') || {}).value, 10) },
        spaceBudget: spaceRaw === '' ? '' : Math.max(0, num(spaceRaw)),
        branchId: ($('bmBranch') || {}).value || null
      });
        if (window.__qarar2) window.__qarar2.go('brain');
      }, 650);
    };
    /* تنزيل CSV: مستدعياه الوحيدان bmPlanCsv (بوابة خطة كاملة) و
       bmAlertsCsv (بوابة بيانات بلا كاش) وكل واحد بيعدي بوابته قبلها —
       أي مستدعي جديد لازم يعدي بوابة نوعه الأول. */
    function download(name, text) {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
      a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    }
    function toastBtn(btn, label) {
      if (!btn) return;
      var old = btn.textContent; btn.textContent = label;
      setTimeout(function () { btn.textContent = old; }, 2000);
    }
    /* مسح التجريبي: نفس QTestData.purge الآمن بتاع الإعدادات (داتاسِت demo:true + سجلات متتبعة بالـid بس)،
       بتأكيد بيقول بالظبط إيه هيروح قبل ما يتنفذ. */
    var qfc = $('qFakeClear');
    if (qfc) qfc.onclick = function () {
      if (!window.QTestData || !window.QTestData.purge) return;
      var n = window.QTestData.details ? window.QTestData.details() : { dataset: false, datasetRows: 0, tracked: 0 };
      var msg = 'هيتمسح: ' +
        (n.dataset ? 'الداتاسِت التجريبي كله (' + fmt(n.datasetRows) + ' سجل) ويبدأ فاضي — أي حاجة ضفتها جواه هتروح معاه' : '') +
        (n.dataset && n.tracked ? ' + ' : '') +
        (n.tracked ? fmt(n.tracked) + ' سجل متتبع من وضع الاختبار بس' : '') +
        '. بياناتك الحقيقية بره دول مش هتتلمس. تكمل؟';
      if (!confirm(msg)) return;
      var res = window.QTestData.purge();
      toast('اتمسح التجريبي' + (res && res.rows ? ' (' + fmt(res.rows) + ' سجل متتبع)' : '') + ' — ابدأ بأرقامك');
      if (window.__qarar2) window.__qarar2.go('brain');
    };
    var qva = $('qVerdictApprove');
    if (qva) qva.onclick = function () { var t = $('bmApprove'); if (t) t.click(); };
    var qvr = $('qVerdictReview');
    if (qvr) qvr.onclick = function () { var t = $('bmCashSave'); if (t) t.scrollIntoView({ behavior: (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth', block: 'center' }); };
    var qga = $('qGoApprove');
    if (qga) qga.onclick = function () { var t = $('bmApprove'); if (t) { t.scrollIntoView({ behavior: (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth', block: 'center' }); t.focus(); } };
    var qgg = $('qGoGantt');
    if (qgg) qgg.onclick = function () { var t = document.querySelector('.q-gantt'); if (t) t.scrollIntoView({ behavior: (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) ? 'auto' : 'smooth', block: 'center' }); };
    var ap = $('bmApprove');
    if (ap) ap.onclick = function () {
      var gate = gateScreenPlan(); if (!gate) return;
      var S = gate.S, d = gate.d, obj = gate.obj;
      saveSettings({ goal: S.goal, tradeoff: S.tradeoff, weights: S.weights, cashBudget: S.cashBudget, cashBudgetSource: S.cashBudgetSource, cashConfirmedVia: S.cashConfirmedVia, spaceBudget: S.spaceBudget, holdRate: S.holdRate, branchId: S.branchId || null });
      var rec = window.QDecision.makeRecord(obj, {
        cash: cashOf(S), effectiveCash: obj.effectiveCash, cashSource: cashStateOf(S),
        cashConfirmedVia: S.cashConfirmedVia || null,
        space: S.spaceBudget === '' || S.spaceBudget == null ? null : num(S.spaceBudget)
      }, todayISO(0));
      var log = decisionLog();
      /* حلقة التنفيذ: نفس الخطة بنفس المحتوى لا تتكرر — لا سجل ولا أوامر.
         مفتاح محتوى من QDecision + توافق مع مفتاح QPlanLoop القديم في السجل. */
      var legacyKey = window.QPlanLoop ? window.QPlanLoop.approvalKey(rec.lines, rec.goal, cashOf(S)) : null;
      var aKey = window.QDecision.approvalKey
        ? window.QDecision.approvalKey(rec.lines, rec.goal, cashOf(S)) : (legacyKey || rec.id);
      var dupRec = null;
      log.forEach(function (x) {
        if (x.approvalKey === aKey || (legacyKey && x.approvalKey === legacyKey) ||
            x.approvalKeyLegacy === aKey || (legacyKey && x.approvalKeyLegacy === legacyKey)) dupRec = x;
      });
      if (dupRec) {
        toast('الخطة دي معتمدة قبل كده بنفس السطور — مفيش أوامر مكررة. أوامرها: ' +
          ((dupRec.poNos || []).join('، ') || 'من غير أوامر (مورد غير مربوط)'));
        if (window.__qarar2) window.__qarar2.go('brain');
        return;
      }
      rec.approvalKey = aKey; rec.approvalKeyLegacy = legacyKey; rec.poIds = []; rec.poNos = []; rec.pendingSupplier = [];
      var poMsg = '';
      if (window.QPlanLoop && window.QCRM && window.QCRM.addPO) {
        var suppliers = [];
        try { suppliers = window.QCRM.suppliers() || []; } catch (e) {}
        if (!suppliers.length) { try { suppliers = (window.QD.load() || {}).suppliers || []; } catch (e) {} }
        var grouped = window.QPlanLoop.groupBySupplier(rec.lines, suppliers);
        grouped.groups.forEach(function (g) {
          var r = window.QCRM.addPO({ supplierId: g.supplierId, lines: g.lines,
            sourceKey: aKey + '|' + g.supplierId, decisionId: rec.id,
            note: 'من خطة شراء معتمدة ' + rec.date + ' — هدف ' + rec.goalLabel });
          if (r && r.ok && r.po) { rec.poIds.push(r.po.id); rec.poNos.push(r.po.no); }
          else rec.pendingSupplier.push({ supplier: g.supplierName, msg: (r && r.msg) || 'فشل إنشاء الأمر' });
        });
        rec.pendingSupplier = rec.pendingSupplier.concat(grouped.pending.map(function (l) {
          return { item: l.item, qty: l.qty, msg: 'صنف من غير مورد مربوط — اربطه بمورد واعمل أمره يدويًا' };
        }));
        poMsg = rec.poNos.length ? ' واتعمل ' + rec.poNos.length + ' أمر شراء مفتوح (' + rec.poNos.join('، ') + ') هيتخصم من الاحتياج الجاي'
          : ' — بس مفيش أمر شراء اتعمل: اربط الأصناف بموردين الأول';
        if (rec.pendingSupplier.length && rec.poNos.length)
          poMsg += ' · ' + rec.pendingSupplier.length + ' بند لسه من غير مورد مربوط';
      } else poMsg = ' — وحدة أوامر الشراء مش محملة، فالاعتماد اتسجل بس';
      rec.execution = { status: rec.poIds.length ? 'أوامر مفتوحة' : 'معتمد بلا أوامر', at: new Date().toISOString() };
      log.push(rec);
      try { window.QStore.setKv('decisionLog', log.slice(-50)); } catch (e) {}
      toast('الخطة اتعتمدت واتسجلت للقياس' + poMsg);
      toastBtn(ap, 'اتسجلت ✓');
      try { document.dispatchEvent(new CustomEvent('qarar:approved')); } catch (e) {} /* إشارة نجاح حقيقية للموشن — الاحتفال مش على الدوسة */
      if (window.__qarar2) window.__qarar2.go('brain');
    };
    var pc = $('bmPlanCsv');
    if (pc) pc.onclick = function () {
      var gate = gateScreenPlan('export'); if (!gate) return;
      var obj = gate.obj;
      download('qarar-plan-' + todayISO(0) + '.csv', window.QDecision.planCSV(obj.plan));
      toastBtn(pc, 'نزل ✓');
    };
    var ac = $('bmAlertsCsv');
    if (ac) ac.onclick = function () {
      var gate = gateAlertsExport(); if (!gate) return;
      if (!window.QDecision || !window.QDecision.alerts || !window.QDecision.alertsCSV) {
        toast('تصدير التنبيهات مقفول: وحدة التنبيهات مش محملة في الصفحة دي.');
        return;
      }
      var S = gate.S;
      var list = window.QDecision.alerts(decisionItems(gate.d),
        { cash: cashOf(S), horizonDays: 14, z: S.z, orderCost: S.orderCost, holdRate: S.holdRate });
      /* صفر تنبيهات على بيانات صالحة للحكم: ملف بترويسة بس (alertsCSV
         بيطلع الترويسة لوحدها) + رسالة صريحة إنه صفر، مش تنزيل صامت
         يتفهم غلط — وده مختلف عن غياب التنبيه بسبب نقص البيانات،
         اللي البوابة فوق بتقفله أصلًا من غير أي ملف. */
      download('qarar-alerts-' + todayISO(0) + '.csv', window.QDecision.alertsCSV(list));
      if (!list.length) toast('مفيش تنبيهات على البيانات المسجلة الكافية للحكم — الملف اللي نزل ترويسة بس (صفر تنبيهات).');
      toastBtn(ac, list.length ? 'نزل ✓' : 'نزل: صفر تنبيهات ✓');
    };
    var wa = $('bmWhats');
    if (wa) wa.onclick = function () {
      var gate = gateScreenPlan('export'); if (!gate) return;
      var S = gate.S, d = gate.d, obj = gate.obj;
      var list = window.QDecision.alerts(decisionItems(d),
        { cash: cashOf(S), horizonDays: 14, z: S.z, orderCost: S.orderCost, holdRate: S.holdRate });
      var text = window.QDecision.whatsappText(obj.plan, list);
      function done() { toastBtn(wa, 'اتنسخ ✓ الصقه في واتساب'); }
      /* رفض clipboard (صلاحية/سياق غير آمن) مش «اتنسخ»: fallback
         الـtextarea ينسخ فعلًا، ولو هو كمان فشل الرسالة بتقول كده
         صراحة بدل نجاح كاذب والمستخدم يلصق حاجة قديمة في واتساب. */
      function fallback() {
        var ta = document.createElement('textarea');
        ta.value = text; document.body.appendChild(ta); ta.select();
        var copied = false;
        try { copied = document.execCommand('copy') !== false; } catch (e) {}
        ta.remove();
        if (copied) done(); else toastBtn(wa, 'النسخ اترفض — انسخ الخطة يدويًا');
      }
      try {
        if (navigator.clipboard && navigator.clipboard.writeText)
          navigator.clipboard.writeText(text).then(done, fallback);
        else fallback();
      } catch (e) { fallback(); }
    };
    var wk = $('bmWorker');
    if (wk) wk.onclick = function () {
      var status = $('bmWorkerStatus');
      if (wk._running && wk._promise && wk._promise.cancel) { wk._promise.cancel(); return; }
      if (!window.QSolver || !window.QSolver.objectivePlanAsync) {
        if (status) { status.style.display = ''; status.textContent = 'الـWorker مش متاح في المتصفح ده — استخدم إعادة التحسين العادية'; }
        return;
      }
      var S = screenSettings(), d = data(), cfg = objectiveConfig(S);
      var key = objectiveCacheKey(d, cfg);
      wk._running = true; wk.textContent = 'إلغاء التحسين';
      if (status) { status.style.display = ''; status.textContent = 'السولفر شغال في الخلفية… الواجهة حرة'; }
      var promise = window.QSolver.objectivePlanAsync(decisionItems(d), cfg, {
        onProgress: function (p) {
          if (status) status.textContent = 'Worker: ' + p.stage + ' · ' + Math.round(p.pct || 0) + '%' +
            (p.estimated ? ' (تقديري)' : '') + ' · ' + Math.round((p.elapsedMs || 0) / 100) / 10 + ' ث';
        }
      });
      wk._promise = promise;
      promise.then(function (obj) {
        wk._running = false; wk.textContent = 'تحسين في الخلفية (Worker)';
        _objCache = { key: key, obj: obj };
        saveSettings({ goal: S.goal, tradeoff: S.tradeoff, weights: S.weights,
          cashBudget: S.cashBudget, cashBudgetSource: S.cashBudgetSource,
          cashConfirmedVia: S.cashConfirmedVia,
          spaceBudget: S.spaceBudget, holdRate: S.holdRate, branchId: S.branchId || null });
        toast('خلص تحسين الـWorker — دي الخطة الجديدة');
        if (window.__qarar2) window.__qarar2.go('brain');
      }).catch(function (err) {
        wk._running = false; wk.textContent = 'تحسين في الخلفية (Worker)';
        if (status) status.textContent = err && err.code === 'CANCELLED'
          ? 'اتلغى تحسين الـWorker — الخطة المعروضة زي ما هي'
          : 'الـWorker ما كملش (' + ((err && err.message) || 'خطأ') + ') — الخطة المعروضة زي ما هي';
      });
    };
    function mockStatus(msg) { var el = $('bmMockStatus'); if (el) el.textContent = msg; }
    var om = $('bmOpsMock');
    if (om) om.onclick = function () {
      if (!window.QOpsPlan) { mockStatus('وحدة الإنتاج/المسارات مش محملة.'); return; }
      var d = data(), parts = [];
      var prod = (d.products || [])[0];
      if (prod && prod.bom && prod.bom.length) {
        var inv = {}; d.rows.forEach(function (r) { inv[r.id] = r.stock; inv[r.sku] = r.stock; });
        var boms = {}; boms[prod.id] = prod.bom.map(function (c) {
          return { itemId: c.id, qtyPer: c.qtyPer };
        });
        try {
          var ex = window.QOpsPlan.explodeBom({ productId: prod.id,
            qty: Math.max(1, Math.ceil(num(prod.daily) * 7)), boms: boms, inventory: inv });
          var reqs = ex.requirements || ex.materials || [];
          parts.push('إنتاج (محاكاة): تفجير BOM لـ«' + prod.name + '» طلع ' +
            (Array.isArray(reqs) ? reqs.length : Object.keys(reqs).length) + ' خامة' +
            (ex.complete === false ? ' — ناقص بيانات معلنة في النتيجة' : ''));
        } catch (e) { parts.push('إنتاج (محاكاة): ' + e.message); }
      } else parts.push('إنتاج: مفيش وصفة BOM مسجلة — سجل وصفة الأول، مش هنخترع إنتاج');
      try {
        var del = window.QOpsPlan.planDelivery({ depot: null, stops: [], vehicles: [] });
        parts.push('مسارات (محاكاة): ناقص ' + (del.missing || []).map(function (m) { return m.field; }).join('، ') +
          ' — محتاجة إحداثيات وعربيات حقيقية عشان تبقى خطة');
      } catch (e) { parts.push('مسارات (محاكاة): ' + e.message); }
      mockStatus(parts.join(' · '));
    };
    var im = $('bmIntegMock');
    if (im) im.onclick = function () {
      if (!window.QararIntegrationsMock) { mockStatus('وحدة التكامل المحاكاة مش محملة.'); return; }
      var d = data();
      var sample = d.rows.slice(0, 20).map(function (r) {
        return { sku: r.sku, name: r.name, price: r.price, cost: r.cost, qty: r.stock };
      });
      var dry = window.QararIntegrationsMock.dryRunImport(sample, sample);
      var api = window.QararIntegrationsMock.createMockApi({ products: sample });
      mockStatus('تكامل (محاكاة موسومة): dry-run على ' + sample.length + ' صنف من الشاشة = ' +
        dry.summary.create + ' إنشاء / ' + dry.summary.update + ' تحديث / ' + dry.summary.unchanged +
        ' ثابت، من غير حفظ. بنجرب API mock…');
      Promise.resolve(api.request('GET', '/v1/products?limit=5')).then(function (res) {
        mockStatus('تكامل (محاكاة موسومة): dry-run على ' + sample.length + ' صنف = ' +
          dry.summary.create + ' إنشاء / ' + dry.summary.update + ' تحديث / ' + dry.summary.unchanged +
          ' ثابت، من غير حفظ. API mock رد ' + res.status + ' — مفيش خادم حقيقي ولا شبكة.');
      }).catch(function (e) { mockStatus('تكامل (محاكاة): API mock فشل — ' + e.message); });
    };
    var sm = $('bmSyncMock');
    if (sm) sm.onclick = function () {
      if (!window.QararSyncSim) { mockStatus('وحدة مزامنة المحاكاة مش محملة.'); return; }
      var r = window.QararSyncSim.runTwoDeviceScenario();
      var ok = r.finalA && r.finalB && r.finalA.fields.price === 32 && r.finalA.fields.qty === 8 &&
        r.finalB.fields.price === 32 && r.finalB.fields.qty === 8;
      mockStatus('مزامنة (محاكاة موسومة): جهازان عدلوا سعر وكمية مع انقطاع، النتيجة ' +
        (ok ? 'اتدمجت صح (سعر 32 وكمية 8 على الجهازين)' : 'ما اتدمجتش زي المتوقع — راجع السيناريو') +
        '. دي محاكاة ذاكرة، مش مزامنة خادم حية.');
    };
    var ps = $('bmProdSave');
    if (ps) ps.onclick = function () {
      saveSettings({
        prodCapacity: Math.max(0, num(String(($('bmCapacity') || {}).value || '').replace(/[^\d.]/g, ''), 0)),
        prodBatch: Math.max(1, num(String(($('bmBatch') || {}).value || '').replace(/[^\d.]/g, ''), 1))
      });
      if (window.__qarar2) window.__qarar2.go('brain');
    };
    var sv = $('bmSave');
    if (sv) sv.onclick = function () {
      saveSettings({
        orderCost: num(String(($('bmS') || {}).value || '').replace(/[^\d.]/g, ''), 150),
        holdRate: num(String(($('bmH') || {}).value || '').replace(/[^\d.]/g, ''), 20) / 100,
        lead: Math.max(1, num(String(($('bmL') || {}).value || '').replace(/[^\d.]/g, ''), 7))
      });
      if (window.__qarar2) window.__qarar2.go('brain');
    };
  }

  window.QBrainMath = { view: view, bind: bind, data: data, settings: settings, eoq: eoq, safetyStock: safetyStock, rop: rop, breakEven: breakEven, cashForecast: cashForecast };
})();
