/* QARAR — 10 ميزات جديدة فوق الـ100 (QPowerNew10) — محلي بالكامل، بدون نشر/إرسال خارجي.
   1 كاشف تسرب ربح · 2 طيار نجاة كاش · 3 تفاوض موردين محلي (RFQ) · 4 حارس سعر رف
   5 توجيه مهام بالمهارة/الحضور/العبء · 6 كشف انكماش مخزون (مؤشر مراجعة لا اتهام)
   7 إنقاذ صلاحية بتحويل فروع وعروض · 8 توأم اختناق تشغيل/إنتاج
   9 إحاطة مالك صوتية + موافقات سريعة · 10 دمج تعارض أوفلاين ثلاثي (مش مزامنة حية)
   البيانات من QD.salesRows/QD.load وQStaff إن توفرت، وإلا إدخال يدوي موسوم كمصدر.
   الحالة والإجراءات في localStorage: qarar.powerNew10.v1
   العقد: window.QPowerNew10، module.exports في Node، _setStorage للاختبار.
   التحميل: css__power.css ثم css__power-new10.css، وبعد js__data/js__staff وقبل الكتالوج:
   <script src="js__power-new10.js"></script> (المنسق يدمجها في index — الملف ده ما بيعدلش index).
   تبديل الحساب (حدث qarar:account على window): بيصفّر فورًا حالة الذاكرة
   (نتيجة الدمج الثلاثي JSON كاملًا واختيارات التعارض، خطط الصلاحية، جولة
   التفاوض المقترحة، الفلاش، التبويب) ويوقف أي نطق إحاطة شغال ويمسح الشاشة
   المفتوحة ويعيد رسمها من حساب B — بلا أي كتابة في مخزن B أثناء التصفير. */
(function (root) { 'use strict';
  var KEY = 'qarar.powerNew10.v1';
  var FEATURES = [
    { title: 'كاشف تسرب ربح: هامش/خصومات/هالك/رسوم/سعر شراء شاذ بأثر بالجنيه وسبب لكل تسرب', status: 'شغالة محليًا', screen: 'power-new10' },
    { title: 'طيار نجاة كاش: توقع 30 يوم + سيناريو ضغط + خطة إجراءات مرتبة بأثر متوقع', status: 'شغالة محليًا (توقع محسوب، مش ضمان)', screen: 'power-new10' },
    { title: 'تفاوض موردين منظم محلي: RFQ وعروض وتقييم تكلفة واصلة/مهلة/ثقة وجولة مضادة مقترحة — بلا إرسال خارجي', status: 'شغالة محليًا', screen: 'power-new10' },
    { title: 'حارس سعر رف: سعر الرف مقابل النظام والهامش الأدنى وسعر منافس مُدخل، مع تصحيح مقترح', status: 'شغالة محليًا', screen: 'power-new10' },
    { title: 'توجيه مهام حسب المهارة والحضور والعبء الحالي مع سبب الاختيار وبديل', status: 'شغالة محليًا', screen: 'power-new10' },
    { title: 'كشف انكماش مخزون: فروق جرد/بيع بلا خصم/مرتجع شاذ بعلم إحصائي — مؤشر مراجعة لا اتهام سرقة', status: 'شغالة محليًا', screen: 'power-new10' },
    { title: 'إنقاذ صلاحية: كمية مهددة وفرع أسرع بيعًا وخصم آمن فوق التكلفة وأثر متوقع', status: 'شغالة محليًا (أثر تقديري بافتراض معلن)', screen: 'power-new10' },
    { title: 'توأم اختناق تشغيل/إنتاج: طاقة واستغلال وطابور ووقت انتظار واقتراح إعادة توزيع', status: 'شغالة محليًا (نموذج حسابي من إدخالك)', screen: 'power-new10' },
    { title: 'إحاطة مالك صوتية من ملخص محسوب + موافقات سريعة اعتماد/رفض موثق محليًا', status: 'شغالة محليًا (الصوت حسب دعم المتصفح)', screen: 'power-new10' },
    { title: 'دمج تعارض أوفلاين ذكي: دمج ثلاثي base/local/remote بقواعد حقلية وتقرير تعارض — لا يدعي مزامنة حية', status: 'شغالة محليًا (دمج فقط، مش مزامنة)', screen: 'power-new10' }
  ];
  /* ---------- تخزين ---------- */
  var storageOverride = null, mem = {};
  function storage() { if (storageOverride) return storageOverride;
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) {}
    return { getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  }
  function _setStorage(shim) {
    if (shim === null || shim === undefined) { storageOverride = null; return { ok: true }; }
    if (!shim || typeof shim.getItem !== 'function' || typeof shim.setItem !== 'function' || typeof shim.removeItem !== 'function')
      return { ok: false, msg: 'التخزين البديل لازم يكون فيه getItem/setItem/removeItem' };
    storageOverride = shim; return { ok: true };
  }
  function _reset() { try { storage().removeItem(KEY); } catch (e) {} return { ok: true }; }
  function blank() { return { v: 1, leakAcks: {}, cashActions: {}, rfqs: [], shelfChecks: [], assignments: [],
    counts: [], shrinkReviews: {}, expiryPlans: [], stations: [], approvals: [], merges: [], settings: {}, audit: [] }; }
  function load() { try { var s = JSON.parse(storage().getItem(KEY) || 'null'), b = blank();
      if (!s || typeof s !== 'object') return b;
      Object.keys(b).forEach(function (k) { if (s[k] !== undefined) b[k] = s[k]; });
      ['rfqs', 'shelfChecks', 'assignments', 'counts', 'expiryPlans', 'stations', 'approvals', 'merges', 'audit']
        .forEach(function (k) { if (!Array.isArray(b[k])) b[k] = []; });
      ['leakAcks', 'cashActions', 'shrinkReviews', 'settings'].forEach(function (k) {
        if (!b[k] || typeof b[k] !== 'object' || Array.isArray(b[k])) b[k] = {}; });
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
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, num(n))); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid(p) { return p + '-' + Date.now().toString(36).toUpperCase() + '-' +
    Math.floor(Math.random() * 1679616).toString(36).toUpperCase(); }
  function dayOf(v) { var d = str(v).slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; }
  function dayNum(d) { var p = d.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function addDays(d, n) { var t = new Date((dayNum(d) + n) * 86400000);
    return t.getUTCFullYear() + '-' + String(t.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(t.getUTCDate()).padStart(2, '0'); }
  function nowDate(opts) { var n = opts && opts.now ? new Date(opts.now) : new Date(); return isNaN(n) ? new Date() : n; }
  function today(opts) { if (opts && dayOf(opts.today)) return dayOf(opts.today);
    var n = nowDate(opts);
    return n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0'); }
  function nowISO(opts) { return nowDate(opts).toISOString(); }
  function money(n) { return r2(n).toLocaleString('en-US', { maximumFractionDigits: 2 }); }
  function median(xs) { if (!xs.length) return null; var s = xs.slice().sort(function (a, b) { return a - b; });
    var m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
  function logLocal(s, action, detail, opts) {
    s.audit.push({ id: uid('N10A'), at: nowISO(opts), actor: str(opts && opts.by) || 'owner', action: action, detail: detail || '' });
    if (s.audit.length > 500) s.audit = s.audit.slice(s.audit.length - 500);
  }
  /* ---------- مصدر البيانات ---------- */
  function getData(opts) { opts = opts || {};
    if (opts.data && typeof opts.data === 'object') return opts.data;
    if (opts.D && typeof opts.D === 'object') return opts.D;
    try { if (root.QD && root.QD.load) return root.QD.load() || {}; } catch (e) {}
    return {};
  }
  /* بوابة مدخلات المحطات: «الخط متوازن» ما تتقالش بلا مدخلات كاملة — الطلب/الطاقة
     المجهولين مش صفر. لو سكربت البوابة لسه ما اتربطش، نفس الفحص محليًا. */
  function stationsGateOf(stations) {
    try { if (root.QDataGate && root.QDataGate.stationsGate) return root.QDataGate.stationsGate(stations); } catch (e) {}
    var list = arr(stations), valid = 0, incomplete = 0;
    list.forEach(function (st) {
      st = st || {};
      if (hasNum(st.capacityPerHour) && num(st.capacityPerHour) > 0 &&
          hasNum(st.demandPerHour) && num(st.demandPerHour) >= 0) valid++;
      else incomplete++;
    });
    var canClaim = valid > 0 && incomplete === 0;
    return { level: !list.length ? 'empty' : (canClaim ? 'usable' : 'insufficient'),
      canJudge: valid > 0, canRecommend: canClaim, canClaimBalanced: canClaim,
      missing: canClaim ? [] : [{ key: list.length ? 'stations-incomplete' : 'stations-empty', severity: 'blocker',
        label: list.length ? incomplete + ' من ' + list.length + ' محطة ناقصها طاقة أو طلب معروف' : 'مفيش محطات/خطوط مدخلة',
        nextStep: 'سجّل الطاقة/ساعة والطلب/ساعة لكل محطة قبل حكم التوازن.' }],
      headline: canClaim ? 'مدخلات المحطات كاملة للحكم' : 'مدخلات الخط مش كفاية لحكم التوازن',
      detail: '', nextStep: canClaim ? '' : 'كمّل طاقة وطلب كل محطة.',
      checks: { stations: { total: list.length, valid: valid, incomplete: incomplete } } };
  }
  var CANCELLED = { 'ملغية': 1, 'ملغي': 1, cancelled: 1, canceled: 1 };
  function normOrder(o) { o = o || {};
    var lines = arr(o.lines).length ? arr(o.lines)
      : (arr(o.items).length && typeof o.items[0] === 'object' ? o.items : null);
    var normLines = lines ? lines.map(function (l) { l = l || {};
      var qty = num(l.qty != null ? l.qty : l.quantity);
      var total = hasNum(l.total) ? num(l.total) : hasNum(l.price) ? num(l.price) * qty
        : hasNum(l.unitPrice) ? num(l.unitPrice) * qty : 0;
      var cost = hasNum(l.cost) ? num(l.cost) : hasNum(l.unitCost) ? num(l.unitCost) * qty : null;
      return { itemId: str(l.itemId || l.sku || l.code), name: str(l.name || l.label || l.item),
        qty: qty, total: r2(total), cost: cost == null ? null : r2(cost) };
    }) : [{ itemId: str(o.itemId || o.sku), name: str(o.item), qty: num(o.qty),
      total: r2(num(o.total)), cost: hasNum(o.cost) ? r2(o.cost) : null }];
    var total = hasNum(o.total) ? num(o.total) : normLines.reduce(function (a, l) { return a + l.total; }, 0);
    var costKnown = hasNum(o.cost) || normLines.every(function (l) { return l.cost != null; });
    var cost = hasNum(o.cost) ? num(o.cost) : normLines.reduce(function (a, l) { return a + num(l.cost); }, 0);
    var paid = num(o.paid);
    return { id: str(o.id), date: dayOf(o.date || o.at), customer: str(o.customer && typeof o.customer === 'object' ? o.customer.name : o.customer),
      branch: str(o.branch), qty: normLines.reduce(function (a, l) { return a + l.qty; }, 0),
      total: r2(total), cost: r2(cost), costKnown: costKnown,
      due: hasNum(o.due) && dayOf(o.due) === '' ? r2(o.due)
        : (str(o.status) === 'مدفوع' || str(o.status) === 'paid' ? 0 : r2(Math.max(0, total - paid))),
      dueDate: dayOf(o.dueDate || o.due), status: str(o.status),
      discount: hasNum(o.discount) ? num(o.discount) : 0,
      fee: num(o.fee != null ? o.fee : (o.fees != null ? o.fees : o.deliveryFee)), lines: normLines };
  }
  function getRows(opts, D) { opts = opts || {}; D = D || getData(opts);
    if (Array.isArray(opts.rows)) return { rows: opts.rows.map(function (r) {
        return r && Array.isArray(r.lines) ? r : normOrder(r); }), source: 'rows (ممررة/مُدخلة)' };
    try { if (root.QD && typeof root.QD.salesRows === 'function') { var r = root.QD.salesRows(D);
        if (Array.isArray(r)) return { rows: r, source: 'QD.salesRows' }; } } catch (e) {}
    return { rows: arr(D.orders).filter(function (o) { return o && !CANCELLED[str(o.status)]; }).map(normOrder),
      source: 'orders (QD.salesRows غير متاحة)' };
  }
  function itemIndex(D) { var byId = {}, byName = {};
    arr(D && D.items).forEach(function (i) { if (!i) return;
      if (str(i.id)) byId[str(i.id)] = i; if (str(i.name)) byName[str(i.name)] = i; });
    return { byId: byId, byName: byName,
      find: function (id, name) { return byId[str(id)] || byName[str(name)] || null; } };
  }
  function recentRows(rows, opts, days) { var t = today(opts), from = addDays(t, -(days - 1));
    return rows.filter(function (r) { var d = dayOf(r.date); return d && d >= from && d <= t; }); }

  /* ================= 1) كاشف تسرب ربح =================
     كل تسرب له مبلغ جنيه وسبب ومصدر. الفئات ممكن تتداخل (خصم كبير بيسبب هامش
     قليل) فالإجمالي «أقصى أثر محتمل» مش جمع محاسبي نهائي — مكتوب صراحة في النتيجة. */
  function profitLeak(opts) { opts = opts || {};
    var D = getData(opts), got = getRows(opts, D), idx = itemIndex(D);
    var targetPct = hasNum(opts.targetMarginPct) ? clamp(opts.targetMarginPct, 0, 90) : 15;
    var rows = opts.days ? recentRows(got.rows, opts, num(opts.days)) : got.rows;
    var perItem = {}, revenue = 0, knownRevenue = 0, knownCost = 0, fees = 0, explicitDiscount = 0;
    rows.forEach(function (r) { revenue += num(r.total); fees += num(r.fee); explicitDiscount += num(r.discount);
      if (r.costKnown) { knownRevenue += num(r.total); knownCost += num(r.cost); }
      var lines = arr(r.lines).length ? r.lines
        : [{ itemId: r.itemId, name: r.item, qty: r.qty, total: r.total, cost: r.costKnown ? r.cost : null }];
      lines.forEach(function (l) { var name = str(l.name) || str(l.itemId) || 'صنف غير مسمى';
        var it = perItem[name] = perItem[name] || { name: name, itemId: str(l.itemId), qty: 0, revenue: 0, cost: 0, costLines: 0, lines: 0 };
        it.qty += num(l.qty); it.revenue += num(l.total); it.lines++;
        if (l.cost != null) { it.cost += num(l.cost); it.costLines++; }
        if (!it.itemId && str(l.itemId)) it.itemId = str(l.itemId);
      });
    });
    var leaks = [];
    function push(kind, title, amount, reason, ref) { amount = r2(amount);
      if (amount > 0.004) leaks.push({ id: kind + ':' + (ref || title), kind: kind, title: title,
        amount: amount, reason: reason, ref: ref || '' }); }
    Object.keys(perItem).forEach(function (k) { var it = perItem[k], item = idx.find(it.itemId, it.name);
      var price = item && hasNum(item.price) ? num(item.price) : null;
      if (price != null && it.qty > 0) { var expected = price * it.qty, disc = expected - it.revenue;
        if (disc > Math.max(1, expected * 0.02))
          push('discount', 'خصم/بيع تحت سعر النظام: ' + it.name, disc,
            'اتباع ' + r2(it.qty) + ' وحدة بـ' + money(it.revenue) + ' ج بدل ' + money(expected) +
            ' ج بسعر النظام ' + money(price) + ' ج (' + r2(disc / expected * 100) + '% تحت السعر). راجع صلاحيات الخصم وسعر الرف.', it.name);
      }
      if (it.costLines > 0 && it.cost > 0) { var marginPct = (it.revenue - it.cost) / it.revenue * 100;
        if (it.revenue > 0 && marginPct < targetPct) {
          var needed = it.cost / (1 - targetPct / 100);
          push('margin', 'هامش تحت الهدف ' + targetPct + '%: ' + it.name, needed - it.revenue,
            'إيراد ' + money(it.revenue) + ' ج وتكلفة ' + money(it.cost) + ' ج = هامش ' + r2(marginPct) +
            '%. عشان توصل لهدف ' + targetPct + '% محتاج إيراد ' + money(needed) + ' ج لنفس الكمية (رفع سعر أو خفض تكلفة شراء).', it.name);
        }
        if (it.revenue < it.cost)
          push('below-cost', 'بيع تحت التكلفة: ' + it.name, it.cost - it.revenue,
            'خسارة مباشرة: التكلفة ' + money(it.cost) + ' ج والإيراد ' + money(it.revenue) + ' ج.', it.name);
      }
    });
    /* هالك: من opts.waste أو D.waste أو حقول الصنف wasteQty/waste */
    var wasteRows = arr(opts.waste).length ? opts.waste : arr(D.waste);
    var wasteTotal = 0, wasteDetail = [];
    wasteRows.forEach(function (w) { w = w || {}; var item = idx.find(w.itemId, w.name || w.item);
      var unit = hasNum(w.unitCost) ? num(w.unitCost) : (item && hasNum(item.cost) ? num(item.cost) : null);
      var amt = hasNum(w.amount) ? num(w.amount) : (unit != null ? unit * num(w.qty) : 0);
      if (amt > 0) { wasteTotal += amt; wasteDetail.push(str(w.name || w.item) + ' ' + money(amt) + ' ج'); } });
    if (!wasteRows.length) arr(D.items).forEach(function (i) { var q = num(i.wasteQty != null ? i.wasteQty : i.waste);
      if (q > 0 && hasNum(i.cost)) { wasteTotal += q * num(i.cost); wasteDetail.push(str(i.name) + ' ' + money(q * num(i.cost)) + ' ج'); } });
    if (wasteTotal > 0) push('waste', 'هالك/تالف مسجل', wasteTotal,
      'قيمة تكلفة الهالك المسجل: ' + wasteDetail.slice(0, 5).join('، ') + '. راجع التخزين والصلاحية والجرد.', 'waste');
    /* رسوم: من الصفوف + مصروفات اسمها رسوم/عمولة */
    var expenseFees = arr(D.expenses).filter(function (x) { return /رسوم|عمولة|fee|commission/i.test(str(x && x.name)); })
      .reduce(function (a, x) { return a + num(x.amount); }, 0);
    if (fees + expenseFees > 0) push('fees', 'رسوم وعمولات', fees + expenseFees,
      'رسوم على عمليات البيع ' + money(fees) + ' ج + مصروفات رسوم/عمولات ' + money(expenseFees) +
      ' ج. قارنها بهامش العمليات اللي اتخصمت منها.', 'fees');
    if (explicitDiscount > 0 && !leaks.some(function (l) { return l.kind === 'discount'; }))
      push('discount', 'خصومات صريحة على الفواتير', explicitDiscount,
        'مجموع خصم الفواتير المسجل ' + money(explicitDiscount) + ' ج.', 'invoice-discount');
    /* سعر شراء شاذ: وحدة شراء أعلى من تكلفة النظام بأكتر من 10% */
    var purchases = arr(opts.purchases).length ? opts.purchases : arr(D.purchases);
    var purchaseChecked = 0;
    purchases.forEach(function (p) { p = p || {};
      var plines = arr(p.lines).length ? p.lines : [p];
      plines.forEach(function (l) { l = l || {};
        var item = idx.find(l.itemId, l.name || l.item);
        var unit = hasNum(l.unitCost) ? num(l.unitCost)
          : (hasNum(l.cost) && num(l.qty) > 0 ? num(l.cost) / num(l.qty)
          : (hasNum(l.price) ? num(l.price) : null));
        var qty = num(l.qty != null ? l.qty : (l.qtyReceived != null ? l.qtyReceived : l.qtyOrdered));
        if (!item || unit == null || !hasNum(item.cost) || num(item.cost) <= 0 || qty <= 0) return;
        purchaseChecked++;
        var over = (unit - num(item.cost)) / num(item.cost) * 100;
        if (over > 10) push('purchase-anomaly', 'سعر شراء شاذ: ' + str(item.name), (unit - num(item.cost)) * qty,
          'اشتريت الوحدة بـ' + money(unit) + ' ج مقابل تكلفة نظام ' + money(item.cost) + ' ج (+' + r2(over) +
          '%) × ' + r2(qty) + ' وحدة' + (str(p.supplier) ? ' من ' + str(p.supplier) : '') +
          '. اتأكد إنه مش خطأ إدخال، ولو حقيقي فاوض أو حدّث تكلفة النظام.', str(item.name) + ':' + str(p.id));
      });
    });
    leaks.sort(function (a, b) { return b.amount - a.amount; });
    var s = load();
    leaks.forEach(function (l) { l.acked = !!s.leakAcks[l.id]; });
    var total = r2(leaks.reduce(function (a, l) { return a + l.amount; }, 0));
    return { ok: true, source: got.source, targetMarginPct: targetPct, rows: rows.length,
      revenue: r2(revenue), margin: knownRevenue > 0 ? r2(knownRevenue - knownCost) : null,
      marginPct: knownRevenue > 0 ? r2((knownRevenue - knownCost) / knownRevenue * 100) : null,
      costCoveragePct: revenue > 0 ? r2(knownRevenue / revenue * 100) : 0,
      leaks: leaks, totalLeak: total,
      purchaseNote: purchases.length ? ('اتفحص ' + purchaseChecked + ' سطر شراء مقابل تكلفة النظام.')
        : 'مفيش سجلات شراء مربوطة (D.purchases فاضية) — فحص سعر الشراء الشاذ مش شغال لحد ما تتسجل مشتريات.',
      note: 'الإجمالي أقصى أثر محتمل: الفئات ممكن تتداخل (خصم كبير يظهر كمان كهامش قليل) فمتجمعهاش محاسبيًا من غير مراجعة كل سبب.' };
  }
  function ackLeak(id, opts) { opts = opts || {}; if (!str(id)) return err('حدد التسرب الأول');
    var s = load(); s.leakAcks[str(id)] = { at: nowISO(opts), by: str(opts.by) || 'owner', note: str(opts.note) };
    logLocal(s, 'leak.ack', str(id), opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, id: str(id), acked: true };
  }

  /* ================= 2) طيار نجاة كاش ================= */
  function cashPilot(opts) { opts = opts || {};
    var D = getData(opts), got = getRows(opts, D), t = today(opts);
    var last30 = recentRows(got.rows, opts, 30);
    var collected30 = last30.reduce(function (a, r) { return a + Math.max(0, num(r.total) - num(r.due)); }, 0);
    var spanDays = 30;
    if (last30.length) { var ds = last30.map(function (r) { return dayOf(r.date); }).filter(Boolean).sort();
      if (ds.length) spanDays = Math.max(1, Math.min(30, dayNum(t) - dayNum(ds[0]) + 1)); }
    var dailyIn = hasNum(opts.dailyIn) ? num(opts.dailyIn) : (last30.length ? collected30 / spanDays : 0);
    var monthlyExpenses = arr(D.expenses).reduce(function (a, x) { return a + num(x && x.amount); }, 0);
    var dailyOut = hasNum(opts.dailyOut) ? num(opts.dailyOut) : monthlyExpenses / 30;
    var receivables = hasNum(opts.receivables) ? num(opts.receivables)
      : got.rows.reduce(function (a, r) { return a + num(r.due); }, 0);
    var supplierDue = arr(D.suppliers).reduce(function (a, x) { return a + num(x && x.balance); }, 0);
    var payables = hasNum(opts.payables) ? num(opts.payables) : supplierDue;
    var opening = hasNum(opts.openingCash) ? num(opts.openingCash)
      : (hasNum(load().settings.openingCash) ? num(load().settings.openingCash) : 0);
    var openingKnown = hasNum(opts.openingCash) || hasNum(load().settings.openingCash);
    /* التحصيل الآجل بيتوزع على أول 14 يوم، والمستحقات للموردين على أيام 7..21 افتراضيًا */
    function simulate(inMul, outMul, collectMul, label) {
      var bal = opening, series = [], minBal = opening, minDay = 0, firstNeg = null;
      for (var d = 1; d <= 30; d++) {
        var inflow = dailyIn * inMul + (d <= 14 ? (receivables * collectMul) / 14 : 0);
        var outflow = dailyOut * outMul + (d >= 7 && d <= 21 ? payables / 15 : 0);
        bal = r2(bal + inflow - outflow);
        series.push({ day: d, date: addDays(t, d), balance: bal, inflow: r2(inflow), outflow: r2(outflow) });
        if (bal < minBal) { minBal = bal; minDay = d; }
        if (firstNeg == null && bal < 0) firstNeg = d;
      }
      return { label: label, series: series, endBalance: bal, minBalance: r2(minBal), minDay: minDay,
        firstNegativeDay: firstNeg, runwayDays: firstNeg == null ? 30 : firstNeg - 1 };
    }
    var base = simulate(1, 1, 0.7, 'الأساسي (تحصيل 70% من الآجل خلال 14 يوم)');
    var stress = simulate(0.7, 1.15, 0.4, 'ضغط (دخل −30%، مصروف +15%، تحصيل 40% بس)');
    var gap = Math.max(0, -stress.minBalance);
    var slowStockValue = arr(D.items).filter(function (i) { return num(i.daily) > 0 && num(i.stock) / num(i.daily) > 60; })
      .reduce(function (a, i) { return a + num(i.stock) * num(i.cost); }, 0);
    var actions = [];
    function act(id, title, impact, how, when) { if (impact > 0.004)
      actions.push({ id: id, title: title, impact: r2(impact), how: how, when: when }); }
    act('collect', 'حصّل جزء من الآجل المستحق', receivables * 0.5,
      'الآجل الحالي ' + money(receivables) + ' ج. مكالمات/رسائل لأكبر العملاء مديونية وعرض خصم سداد مبكر صغير أرخص من أزمة كاش.', 'أول 7 أيام');
    act('defer-purchase', 'أجّل/قلّل مشتريات غير عاجلة', payables * 0.4,
      'مستحقات موردين ' + money(payables) + ' ج. أجّل اللي مخزونه يكفي أكتر من مهلة التوريد، واتفق على تقسيط الباقي قبل الاستحقاق مش بعده.', 'قبل يوم 7');
    act('promo-slow', 'عرض تصفية على مخزون بطيء (>60 يوم تغطية)', slowStockValue * 0.25,
      'قيمة تكلفة المخزون البطيء ' + money(slowStockValue) + ' ج. خصم مدروس يحوّل ربعها كاش أسرع من قعدتها على الرف.', 'أسبوعين');
    var topDue = {};
    got.rows.forEach(function (r) { if (num(r.due) > 0) topDue[str(r.customer) || 'بدون عميل'] =
      (topDue[str(r.customer) || 'بدون عميل'] || 0) + num(r.due); });
    var topCust = Object.keys(topDue).sort(function (a, b) { return topDue[b] - topDue[a]; })[0];
    if (topCust) act('credit-limit', 'حد ائتمان مؤقت لأكبر مديونية: ' + topCust, topDue[topCust] * 0.3,
      'مديونيته ' + money(topDue[topCust]) + ' ج. وقّف آجل جديد لحد ما ينزّل 30% على الأقل، والبيع النقدي شغال عادي.', 'فورًا');
    actions.sort(function (a, b) { return b.impact - a.impact; });
    var saved = load().cashActions;
    actions.forEach(function (a) { a.status = saved[a.id] ? saved[a.id].status : 'مقترح'; });
    var covered = actions.filter(function (a) { return a.status === 'اتنفذ'; })
      .reduce(function (x, a) { return x + a.impact; }, 0);
    return { ok: true, source: got.source, openingCash: r2(opening), openingKnown: openingKnown,
      dailyIn: r2(dailyIn), dailyOut: r2(dailyOut), receivables: r2(receivables), payables: r2(payables),
      base: base, stress: stress, stressGap: r2(gap), actions: actions,
      coveredByDone: r2(covered), remainingGap: r2(Math.max(0, gap - covered)),
      verdict: (!openingKnown && !dailyIn && !dailyOut && !receivables && !payables)
        ? 'بيانات غير كافية للحكم: ادخل كاش الخزنة وسجّل مبيعات/مصروفات الأول.'
        : stress.firstNegativeDay == null ? 'الكاش بيعدي 30 يوم حتى في سيناريو الضغط حسب الأرقام دي.'
        : 'خطر: الرصيد بيبقى سالب في اليوم ' + stress.firstNegativeDay + ' في سيناريو الضغط — الفجوة ' + money(gap) + ' ج.',
      note: (openingKnown ? '' : 'رصيد الافتتاح مش مُدخل فاتحسب صفر — ادخل كاش الخزنة الفعلي عشان التوقع يبقى حقيقي. ') +
        'الدخل اليومي من المحصّل فعليًا آخر ' + spanDays + ' يوم، والمصروف من D.expenses/30 إلا لو عدّلته. ده توقع محسوب مش ضمان.' };
  }
  function setCashAction(id, status, opts) { opts = opts || {};
    if (!str(id)) return err('حدد الإجراء');
    if (['مقترح', 'شغال عليه', 'اتنفذ', 'اتأجل'].indexOf(str(status)) < 0) return err('حالة غير معروفة');
    var s = load(); s.cashActions[str(id)] = { status: str(status), at: nowISO(opts), by: str(opts.by) || 'owner' };
    logLocal(s, 'cash.action', str(id) + ' → ' + str(status), opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, id: str(id), status: str(status) };
  }
  function setSetting(k, v, opts) { if (!str(k)) return err('حدد الإعداد');
    var s = load(); s.settings[str(k)] = hasNum(v) ? num(v) : str(v);
    logLocal(s, 'settings.set', str(k), opts || {});
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, key: str(k), value: s.settings[str(k)] };
  }

  /* ================= 3) تفاوض موردين منظم محلي (RFQ) ================= */
  function createRFQ(input, opts) { input = input || {}; opts = opts || {};
    var item = str(input.item || input.name); if (!item) return err('اكتب الصنف المطلوب');
    var qty = num(input.qty); if (!(qty > 0)) return err('الكمية لازم تكون أكبر من صفر');
    var s = load();
    var rfq = { id: uid('RFQ'), item: item, qty: qty, unit: str(input.unit) || 'وحدة',
      targetPrice: hasNum(input.targetPrice) ? num(input.targetPrice) : null,
      needBy: dayOf(input.needBy), note: str(input.note), status: 'مفتوح',
      offers: [], createdAt: nowISO(opts), by: str(opts.by) || 'owner' };
    s.rfqs.unshift(rfq); logLocal(s, 'rfq.create', item + ' × ' + qty, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, rfq: clone(rfq),
      note: 'اتسجل محليًا بس — مفيش أي إرسال خارجي. ابعته للموردين بنفسك (واتساب/مكالمة) وسجّل عروضهم هنا.' };
  }
  function addOffer(rfqId, input, opts) { input = input || {}; opts = opts || {};
    var s = load(), rfq = null;
    s.rfqs.forEach(function (x) { if (x.id === str(rfqId)) rfq = x; });
    if (!rfq) return err('طلب العروض ده مش موجود');
    if (!str(input.supplier)) return err('اكتب اسم المورد');
    if (!(num(input.unitPrice) > 0)) return err('سعر الوحدة لازم يكون أكبر من صفر');
    var offer = { id: uid('OFR'), supplier: str(input.supplier), unitPrice: num(input.unitPrice),
      deliveryFee: Math.max(0, num(input.deliveryFee)), leadDays: hasNum(input.leadDays) ? num(input.leadDays) : null,
      trust: hasNum(input.trust) ? clamp(input.trust, 0, 100) : null,
      paymentDays: hasNum(input.paymentDays) ? num(input.paymentDays) : 0,
      minQty: hasNum(input.minQty) ? num(input.minQty) : null, note: str(input.note), at: nowISO(opts) };
    rfq.offers.push(offer); logLocal(s, 'rfq.offer', rfq.item + ' ← ' + offer.supplier, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, offer: clone(offer), evaluation: evaluateRFQ(rfq) };
  }
  /* تقييم نقي: تكلفة واصلة للوحدة = (سعر×كمية+شحن)/كمية. النقاط: تكلفة 55 + مهلة 20 + ثقة 15 + أجل دفع 10.
     الثقة/المهلة الناقصة بتاخد نص نقاطها وتتعلّم «غير معروفة» مش بتتخترع. */
  function evaluateRFQ(rfq) { rfq = rfq || {}; var qty = num(rfq.qty) || 1;
    var offers = arr(rfq.offers).map(function (o) { o = o || {};
      var landed = (num(o.unitPrice) * qty + Math.max(0, num(o.deliveryFee))) / qty;
      return { id: str(o.id), supplier: str(o.supplier), unitPrice: num(o.unitPrice),
        deliveryFee: Math.max(0, num(o.deliveryFee)), leadDays: hasNum(o.leadDays) ? num(o.leadDays) : null,
        trust: hasNum(o.trust) ? clamp(o.trust, 0, 100) : null, paymentDays: num(o.paymentDays),
        landedUnit: r2(landed), total: r2(landed * qty), score: null, parts: {}, flags: [] };
    });
    if (!offers.length) return { ok: true, offers: [], best: null,
      note: 'لسه مفيش عروض — سجّل عرض كل مورد وهيتقيّم هنا.' };
    var landeds = offers.map(function (o) { return o.landedUnit; });
    var minL = Math.min.apply(null, landeds), maxL = Math.max.apply(null, landeds);
    var leads = offers.filter(function (o) { return o.leadDays != null; }).map(function (o) { return o.leadDays; });
    var minLead = leads.length ? Math.min.apply(null, leads) : 0, maxLead = leads.length ? Math.max.apply(null, leads) : 0;
    var maxPay = Math.max.apply(null, offers.map(function (o) { return o.paymentDays; }).concat([0]));
    offers.forEach(function (o) {
      o.parts.cost = maxL === minL ? 55 : r2(55 * (maxL - o.landedUnit) / (maxL - minL));
      if (o.leadDays == null) { o.parts.lead = 10; o.flags.push('المهلة غير معروفة — اتحسبت نص النقاط'); }
      else o.parts.lead = maxLead === minLead ? 20 : r2(20 * (maxLead - o.leadDays) / (maxLead - minLead));
      if (o.trust == null) { o.parts.trust = 7.5; o.flags.push('الثقة غير مُقيّمة — اتحسبت نص النقاط'); }
      else o.parts.trust = r2(15 * o.trust / 100);
      o.parts.terms = maxPay > 0 ? r2(10 * o.paymentDays / maxPay) : 5;
      o.score = r2(o.parts.cost + o.parts.lead + o.parts.trust + o.parts.terms);
      if (rfq.targetPrice != null && o.landedUnit > num(rfq.targetPrice))
        o.flags.push('فوق السعر المستهدف ' + money(rfq.targetPrice) + ' ج بـ' + money(o.landedUnit - num(rfq.targetPrice)) + ' ج/وحدة');
    });
    offers.sort(function (a, b) { return b.score - a.score || a.landedUnit - b.landedUnit; });
    offers.forEach(function (o, i) { o.rank = i + 1;
      o.vsBestTotal = r2(o.total - offers[0].total); });
    return { ok: true, qty: qty, offers: offers, best: offers[0],
      cheapest: offers.slice().sort(function (a, b) { return a.landedUnit - b.landedUnit; })[0],
      note: 'النقاط: تكلفة واصلة 55 + مهلة 20 + ثقة 15 + أجل دفع 10. الأرخص واصلًا مش دايمًا الأفضل لو مهلته/ثقته ضعيفة.' };
  }
  function counterOffer(rfqId) { var s = load(), rfq = null;
    if (rfqId && typeof rfqId === 'object') rfq = rfqId;
    else s.rfqs.forEach(function (x) { if (x.id === str(rfqId)) rfq = x; });
    if (!rfq) return err('طلب العروض ده مش موجود');
    var ev = evaluateRFQ(rfq);
    if (!ev.offers.length) return err('مفيش عروض لسه عشان نقترح جولة مضادة');
    var best = ev.best, qty = num(rfq.qty) || 1;
    var anchor = rfq.targetPrice != null ? Math.min(num(rfq.targetPrice), best.landedUnit) : best.landedUnit;
    var askUnit = r2(anchor * 0.97);
    var second = ev.offers[1] || null;
    var targets = ev.offers.slice(0, 3).map(function (o) {
      return { supplier: o.supplier, currentLanded: o.landedUnit, askLanded: askUnit,
        savingIfAccepted: r2(Math.max(0, (o.landedUnit - askUnit) * qty)),
        message: 'أهلًا ' + o.supplier + '، بنجهز طلب ' + rfq.item + ' × ' + qty + ' ' + (rfq.unit || 'وحدة') +
          '. أفضل عرض واصل عندنا دلوقتي ' + money(best.landedUnit) + ' ج/وحدة شامل الشحن' +
          (rfq.targetPrice != null ? ' وهدفنا ' + money(rfq.targetPrice) + ' ج' : '') +
          '. لو تقدر توصل لـ' + money(askUnit) + ' ج/وحدة واصلة هنقفل معاك الطلب ده ونكرره. إيه أفضل ما عندك في السعر والمهلة وأجل الدفع؟' };
    });
    return { ok: true, rfqId: rfq.id, askLandedUnit: askUnit, bestSupplier: best.supplier,
      bestLanded: best.landedUnit, secondSupplier: second ? second.supplier : null, targets: targets,
      note: 'نص مقترح تنسخه وتبعته بنفسك — مفيش إرسال تلقائي من هنا. الخصم المطلوب 3% تحت الأفضل/الهدف أيهما أقل، وهو طلب تفاوضي مش سعر مضمون.' };
  }
  function listRFQs() { return load().rfqs.map(function (r) {
    var c = clone(r); c.evaluation = evaluateRFQ(r); return c; }); }
  function closeRFQ(rfqId, winnerSupplier, opts) { opts = opts || {};
    var s = load(), rfq = null;
    s.rfqs.forEach(function (x) { if (x.id === str(rfqId)) rfq = x; });
    if (!rfq) return err('طلب العروض ده مش موجود');
    rfq.status = 'اتقفل'; rfq.winner = str(winnerSupplier); rfq.closedAt = nowISO(opts);
    logLocal(s, 'rfq.close', rfq.item + ' → ' + rfq.winner, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, rfq: clone(rfq) };
  }

  /* ================= 4) حارس سعر رف ================= */
  function shelfGuard(opts) { opts = opts || {};
    var D = getData(opts), idx = itemIndex(D);
    var minMarginPct = hasNum(opts.minMarginPct) ? clamp(opts.minMarginPct, 0, 90)
      : (hasNum(load().settings.minMarginPct) ? num(load().settings.minMarginPct) : 12);
    var checks = arr(opts.checks).length ? opts.checks : load().shelfChecks.filter(function (c) { return !c.resolvedAt; });
    var alerts = [], checked = 0;
    checks.forEach(function (c) { c = c || {};
      var item = idx.find(c.itemId, c.name || c.item);
      var name = str(c.name || c.item) || (item ? str(item.name) : '');
      var systemPrice = hasNum(c.systemPrice) ? num(c.systemPrice) : (item && hasNum(item.price) ? num(item.price) : null);
      var cost = hasNum(c.cost) ? num(c.cost) : (item && hasNum(item.cost) ? num(item.cost) : null);
      var shelf = hasNum(c.shelfPrice) ? num(c.shelfPrice) : null;
      var competitor = hasNum(c.competitorPrice) ? num(c.competitorPrice) : null;
      if (!name || shelf == null) return;
      checked++;
      var minPrice = cost != null && cost > 0 ? r2(cost / (1 - minMarginPct / 100)) : null;
      var issues = [];
      if (systemPrice != null && Math.abs(shelf - systemPrice) > 0.004)
        issues.push({ kind: 'mismatch', severity: shelf < systemPrice ? 'warn' : 'info',
          text: 'سعر الرف ' + money(shelf) + ' ج ≠ سعر النظام ' + money(systemPrice) + ' ج (فرق ' +
            money(Math.abs(shelf - systemPrice)) + ' ج) — العميل بيتحاسب بسعر والرف بيقول سعر تاني.' });
      if (minPrice != null && shelf < minPrice)
        issues.push({ kind: 'below-min-margin', severity: 'critical',
          text: 'سعر الرف تحت حد الهامش الأدنى ' + minMarginPct + '%: الحد ' + money(minPrice) +
            ' ج (تكلفة ' + money(cost) + ' ج) والرف ' + money(shelf) + ' ج — كل وحدة بتخسر ' +
            money(minPrice - shelf) + ' ج من الهامش المطلوب' + (cost != null && shelf < cost ? ' وبتتباع تحت التكلفة أصلًا' : '') + '.' });
      if (competitor != null && competitor < shelf)
        issues.push({ kind: 'competitor-cheaper', severity: competitor < shelf * 0.95 ? 'warn' : 'info',
          text: 'المنافس المُدخل أرخص: ' + money(competitor) + ' ج مقابل رفك ' + money(shelf) +
            ' ج (فرق ' + money(shelf - competitor) + ' ج، ' + r2((shelf - competitor) / shelf * 100) + '%).' });
      if (!issues.length) return;
      var suggested = shelf;
      if (minPrice != null) suggested = Math.max(suggested, minPrice);
      if (systemPrice != null) suggested = Math.max(suggested, systemPrice);
      if (competitor != null && competitor < suggested && (minPrice == null || competitor >= minPrice))
        suggested = competitor;
      alerts.push({ id: str(c.id) || ('shelf:' + name), name: name, shelfPrice: r2(shelf),
        systemPrice: systemPrice == null ? null : r2(systemPrice), cost: cost == null ? null : r2(cost),
        minPrice: minPrice, competitorPrice: competitor == null ? null : r2(competitor),
        suggestedPrice: r2(suggested),
        action: suggested > shelf ? 'ارفع بطاقة الرف لـ' + money(suggested) + ' ج أو حدّث سعر النظام لو الرف هو الصح — المهم يطابقوا وفوق حد الهامش.'
          : suggested < shelf ? 'نزّل سعر الرف/النظام لـ' + money(suggested) + ' ج لمجاراة المنافس من غير كسر حد الهامش.'
          : 'طابق بطاقة الرف مع سعر النظام.',
        issues: issues,
        severity: issues.some(function (i) { return i.severity === 'critical'; }) ? 'critical'
          : issues.some(function (i) { return i.severity === 'warn'; }) ? 'warn' : 'info' });
    });
    var sevRank = { critical: 0, warn: 1, info: 2 };
    alerts.sort(function (a, b) { return sevRank[a.severity] - sevRank[b.severity]; });
    return { ok: true, minMarginPct: minMarginPct, checked: checked, alerts: alerts,
      source: arr(opts.checks).length ? 'فحوص ممررة' : 'فحوص رف محفوظة محليًا + أسعار/تكلفة QD',
      note: checked ? 'سعر المنافس مُدخل يدويًا منك — مش بيترصد تلقائيًا من السوق.'
        : 'مفيش فحوص رف لسه: امشِ على الرف وسجّل سعر البطاقة (وسعر المنافس لو تعرفه) وهيتقارن بالنظام والهامش الأدنى.' };
  }
  function saveShelfCheck(input, opts) { input = input || {}; opts = opts || {};
    if (!str(input.name || input.item)) return err('اكتب اسم الصنف');
    if (!(num(input.shelfPrice) > 0)) return err('اكتب سعر الرف اللي شفته');
    var s = load();
    var check = { id: uid('SHF'), name: str(input.name || input.item), itemId: str(input.itemId),
      shelfPrice: num(input.shelfPrice),
      competitorPrice: hasNum(input.competitorPrice) ? num(input.competitorPrice) : null,
      at: nowISO(opts), by: str(opts.by) || 'owner', resolvedAt: null };
    s.shelfChecks.unshift(check); logLocal(s, 'shelf.check', check.name + ' @ ' + check.shelfPrice, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, check: clone(check), guard: shelfGuard(opts) };
  }
  function resolveShelfCheck(id, opts) { opts = opts || {};
    var s = load(), found = null;
    s.shelfChecks.forEach(function (c) { if (c.id === str(id)) found = c; });
    if (!found) return err('فحص الرف ده مش موجود');
    found.resolvedAt = nowISO(opts); found.resolvedBy = str(opts.by) || 'owner';
    logLocal(s, 'shelf.resolve', found.name, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, check: clone(found) };
  }

  /* ================= 5) توجيه مهام بالمهارة/الحضور/العبء ================= */
  function staffPool(opts) { opts = opts || {};
    if (Array.isArray(opts.staff)) return { staff: opts.staff, source: 'قائمة ممررة/مُدخلة' };
    var D = getData(opts), pool = [], source = '';
    try { if (root.QStaff && root.QStaff.listEmployees) {
        var emps = root.QStaff.listEmployees() || [];
        var tasks = root.QStaff.listTasks ? (root.QStaff.listTasks() || []) : [];
        var openBy = {};
        tasks.forEach(function (t) { var st = str(t.statusKey || t.status);
          if (st !== 'done' && st !== 'منجزة' && st !== 'اتقفلت' && str(t.assigneeId))
            openBy[str(t.assigneeId).toUpperCase()] = (openBy[str(t.assigneeId).toUpperCase()] || 0) + 1; });
        pool = emps.map(function (e) { return { id: str(e.id), name: str(e.name), role: str(e.role),
          branch: str(e.branch), skills: arr(e.skills), perms: arr(e.perms),
          present: e.present != null ? !!e.present : (str(e.status) !== 'disabled'),
          attendanceKnown: e.present != null,
          openTasks: openBy[str(e.id).toUpperCase()] || 0, status: str(e.status) }; });
        if (pool.length) source = 'QStaff.listEmployees + عبء من QStaff.listTasks';
      } } catch (e) {}
    if (!pool.length && arr(D.team).length) {
      pool = arr(D.team).map(function (m) { return { id: str(m.id || m.email || m.name), name: str(m.name),
        role: str(m.role), branch: str(m.branch), skills: arr(m.skills), perms: [],
        present: m.present != null ? !!m.present : true, attendanceKnown: m.present != null,
        openTasks: hasNum(m.open) ? num(m.open) : num(m.tasks), status: 'active' }; });
      source = 'QD.team (QStaff فاضي)';
    }
    return { staff: pool, source: source || 'مفيش موظفين في QStaff ولا QD.team' };
  }
  var SKILL_HINTS = [
    { skill: 'مخزون', words: ['مخزون', 'جرد', 'رف', 'استلام', 'stock', 'inventory'] },
    { skill: 'حسابات', words: ['حساب', 'تحصيل', 'فاتورة', 'خزنة', 'كاش', 'cash', 'invoice'] },
    { skill: 'مبيعات', words: ['بيع', 'عميل', 'عرض', 'كاشير', 'sales', 'customer'] },
    { skill: 'توصيل', words: ['توصيل', 'مشوار', 'delivery'] },
    { skill: 'صيانة', words: ['صيانة', 'إصلاح', 'عطل', 'repair'] }
  ];
  function routeTask(task, opts) { task = task || {}; opts = opts || {};
    var title = str(task.title); if (!title) return err('اكتب عنوان المهمة');
    var pool = staffPool(opts);
    if (!pool.staff.length) return { ok: false, msg: 'مفيش موظفين متاحين للتوجيه — ' + pool.source,
      source: pool.source, ranked: [], chosen: null, alternative: null };
    var wanted = arr(task.skills).map(str).filter(Boolean);
    if (!wanted.length) SKILL_HINTS.forEach(function (h) {
      if (h.words.some(function (w) { return title.toLowerCase().indexOf(w) >= 0; })) wanted.push(h.skill); });
    var branch = str(task.branch);
    var ranked = pool.staff.map(function (p) {
      var hay = (arr(p.skills).join(' ') + ' ' + str(p.role) + ' ' + arr(p.perms).join(' ')).toLowerCase();
      var matched = wanted.filter(function (w) { return hay.indexOf(w.toLowerCase()) >= 0; });
      var skillScore = wanted.length ? 50 * matched.length / wanted.length : 25;
      var loadPenalty = Math.min(30, num(p.openTasks) * 6);
      var branchScore = branch ? (str(p.branch) === branch ? 10 : 0) : 5;
      var score = r2(skillScore + branchScore - loadPenalty + (p.present ? 15 : -100));
      var reasons = [];
      reasons.push(wanted.length
        ? (matched.length ? 'مهارة مطابقة: ' + matched.join('، ') : 'مفيش مهارة مطابقة مسجلة (' + wanted.join('، ') + ')')
        : 'المهمة من غير مهارة محددة — الاختيار بالحضور والعبء');
      reasons.push(p.present ? (p.attendanceKnown ? 'حاضر النهارده' : 'حسابه مفعّل (الحضور الفعلي غير مربوط — اتأكد إنه موجود)')
        : 'غايب/معطّل — مستبعد');
      reasons.push('عبء حالي: ' + num(p.openTasks) + ' مهمة مفتوحة');
      if (branch) reasons.push(str(p.branch) === branch ? 'نفس الفرع (' + branch + ')' : 'فرع تاني (' + (str(p.branch) || 'غير محدد') + ')');
      return { id: p.id, name: p.name, role: p.role, branch: p.branch, present: !!p.present,
        openTasks: num(p.openTasks), matchedSkills: matched, score: score, reasons: reasons,
        eligible: !!p.present };
    }).sort(function (a, b) { return b.score - a.score; });
    var eligible = ranked.filter(function (r) { return r.eligible; });
    var chosen = eligible[0] || null, alternative = eligible[1] || null;
    return { ok: !!chosen, source: pool.source, task: title, wantedSkills: wanted, ranked: ranked,
      chosen: chosen, alternative: alternative,
      msg: chosen ? '' : 'كل الموظفين غايبين/معطلين — مفيش توجيه آمن دلوقتي.',
      explanation: chosen ? ('اختارنا ' + chosen.name + ' (' + chosen.score + ' نقطة): ' + chosen.reasons.join('؛ ') + '.' +
        (alternative ? ' البديل ' + alternative.name + ' (' + alternative.score + ' نقطة) لو الأول اعتذر.' : ' مفيش بديل حاضر.')) : '' };
  }
  function assignTask(task, opts) { opts = opts || {};
    var routed = routeTask(task, opts);
    if (!routed.ok) return routed;
    var s = load();
    var rec = { id: uid('ASN'), title: routed.task, assigneeId: routed.chosen.id,
      assignee: routed.chosen.name, alternative: routed.alternative ? routed.alternative.name : '',
      score: routed.chosen.score, reasons: routed.chosen.reasons, status: 'مسندة محليًا',
      at: nowISO(opts), by: str(opts.by) || 'owner' };
    s.assignments.unshift(rec); logLocal(s, 'task.route', rec.title + ' → ' + rec.assignee, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, assignment: clone(rec), routing: routed,
      note: 'الإسناد اتسجل محليًا هنا بس — مش بيتبعت للموظف ولا بيتنشأ في QStaff تلقائيًا.' };
  }

  /* ================= 6) كشف انكماش مخزون =================
     مؤشر مراجعة إحصائي فقط: فرق جرد كبير/بيع بلا خصم/مرتجع شاذ يستاهل إعادة
     عدّ ومراجعة إدخال — مش دليل سرقة ومش اتهام لأي شخص. */
  function shrinkDetect(opts) { opts = opts || {};
    var D = getData(opts), idx = itemIndex(D);
    var counts = arr(opts.counts).length ? opts.counts : load().counts;
    var pctThreshold = hasNum(opts.pctThreshold) ? num(opts.pctThreshold) : 2;
    var rows = counts.map(function (c) { c = c || {};
      var item = idx.find(c.itemId, c.name || c.item);
      var name = str(c.name || c.item) || (item ? str(item.name) : 'صنف');
      var expected = hasNum(c.expected) ? num(c.expected) : null;
      var counted = hasNum(c.counted) ? num(c.counted) : null;
      var variance = (expected != null && counted != null) ? r2(expected - counted) : null;
      var variancePct = (variance != null && expected > 0) ? r2(variance / expected * 100) : null;
      var sold = hasNum(c.soldQty) ? num(c.soldQty) : null;
      var deducted = hasNum(c.deductedQty) ? num(c.deductedQty) : null;
      var noDeduct = (sold != null && deducted != null) ? r2(sold - deducted) : null;
      var returns = hasNum(c.returnsQty) ? num(c.returnsQty) : null;
      var returnRate = (returns != null && sold != null && sold > 0) ? r2(returns / sold * 100) : null;
      var unitCost = hasNum(c.unitCost) ? num(c.unitCost) : (item && hasNum(item.cost) ? num(item.cost) : null);
      return { id: str(c.id) || ('count:' + name), name: name, expected: expected, counted: counted,
        variance: variance, variancePct: variancePct, soldQty: sold, deductedQty: deducted,
        saleWithoutDeduction: noDeduct, returnsQty: returns, returnRatePct: returnRate,
        unitCost: unitCost, valueAtCost: (variance != null && unitCost != null) ? r2(variance * unitCost) : null,
        z: null, flags: [], severity: 'ok' };
    });
    var pcts = rows.filter(function (r) { return r.variancePct != null; }).map(function (r) { return r.variancePct; });
    var mean = pcts.length ? pcts.reduce(function (a, x) { return a + x; }, 0) / pcts.length : 0;
    var sd = pcts.length > 1 ? Math.sqrt(pcts.reduce(function (a, x) { return a + (x - mean) * (x - mean); }, 0) / (pcts.length - 1)) : 0;
    var rates = rows.filter(function (r) { return r.returnRatePct != null; }).map(function (r) { return r.returnRatePct; });
    var medRate = median(rates);
    rows.forEach(function (r) {
      if (r.variancePct != null && sd > 0) r.z = r2((r.variancePct - mean) / sd);
      if (r.variance != null && r.variance > 0 && r.variancePct >= pctThreshold)
        r.flags.push('نقص جرد ' + r.variance + ' وحدة (' + r.variancePct + '% من المتوقع' +
          (r.z != null ? '، z=' + r.z : '') + ')' +
          (r.valueAtCost != null ? ' قيمته بالتكلفة ' + money(r.valueAtCost) + ' ج' : '') + ' — إعادة عدّ ومراجعة حركات.');
      if (r.variance != null && r.variance < 0 && Math.abs(r.variancePct) >= pctThreshold)
        r.flags.push('زيادة جرد ' + Math.abs(r.variance) + ' وحدة (' + Math.abs(r.variancePct) +
          '%) — غالبًا استلام/إدخال مش مسجل، راجع قبل ما تفرح بيها.');
      if (r.z != null && r.z >= 2 && r.variance > 0)
        r.flags.push('شذوذ إحصائي: فرقه أعلى بكتير من باقي الأصناف (z=' + r.z + ' ≥ 2) — أولوية مراجعة.');
      if (r.saleWithoutDeduction != null && r.saleWithoutDeduction > 0)
        r.flags.push('بيع بلا خصم مخزون: اتباع ' + r.soldQty + ' واتخصم ' + r.deductedQty +
          ' بس (فرق ' + r.saleWithoutDeduction + ') — ربط الصنف بالكاشير أو إدخال يدوي ناقص.');
      if (r.returnRatePct != null && medRate != null && rates.length >= 3 &&
          r.returnRatePct > Math.max(medRate * 3, medRate + 10))
        r.flags.push('مرتجع شاذ: ' + r.returnRatePct + '% من المبيعات مقابل وسيط ' + r2(medRate) +
          '% لباقي الأصناف — راجع جودة/صلاحية وتسجيل المرتجعات.');
      r.severity = r.flags.some(function (f) { return f.indexOf('شذوذ') >= 0 || f.indexOf('بلا خصم') >= 0; }) ? 'high'
        : r.flags.length ? 'review' : 'ok';
      r.review = load().shrinkReviews[r.id] || null;
    });
    var flagged = rows.filter(function (r) { return r.flags.length; })
      .sort(function (a, b) { return num(b.valueAtCost) - num(a.valueAtCost); });
    return { ok: true, counts: rows.length, flagged: flagged, rows: rows,
      stats: { meanVariancePct: r2(mean), sdVariancePct: r2(sd), medianReturnRatePct: medRate == null ? null : r2(medRate),
        pctThreshold: pctThreshold },
      totalShortageValue: r2(rows.reduce(function (a, r) { return a + Math.max(0, num(r.valueAtCost)); }, 0)),
      disclaimer: 'ده مؤشر مراجعة إحصائي بس — مش اتهام سرقة لأي حد. الفرق ممكن يكون عدّ غلط، كسر/هالك مش مسجل، استلام ناقص، أو بيع بلا ربط. الخطوة الصح: إعادة عدّ بحد تاني ومراجعة الحركات.',
      note: rows.length ? '' : 'مفيش جرد مسجل لسه: سجّل (المتوقع من النظام، المعدود فعليًا) لكل صنف وهيتحسب الفرق والشذوذ.' };
  }
  function saveCount(input, opts) { input = input || {}; opts = opts || {};
    if (!str(input.name || input.item)) return err('اكتب اسم الصنف');
    if (!hasNum(input.expected) || !hasNum(input.counted)) return err('اكتب المتوقع والمعدود فعليًا');
    var s = load();
    var rec = { id: uid('CNT'), name: str(input.name || input.item), itemId: str(input.itemId),
      expected: num(input.expected), counted: num(input.counted),
      soldQty: hasNum(input.soldQty) ? num(input.soldQty) : null,
      deductedQty: hasNum(input.deductedQty) ? num(input.deductedQty) : null,
      returnsQty: hasNum(input.returnsQty) ? num(input.returnsQty) : null,
      at: nowISO(opts), by: str(opts.by) || 'owner' };
    s.counts.unshift(rec); logLocal(s, 'shrink.count', rec.name, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, count: clone(rec), detection: shrinkDetect(opts) };
  }
  function reviewShrink(id, decision, opts) { opts = opts || {};
    if (!str(id)) return err('حدد الصنف');
    if (['اتأكد الفرق', 'خطأ عدّ', 'هالك غير مسجل', 'إدخال ناقص', 'لسه بنراجع'].indexOf(str(decision)) < 0)
      return err('اختار نتيجة مراجعة معروفة');
    var s = load();
    s.shrinkReviews[str(id)] = { decision: str(decision), at: nowISO(opts), by: str(opts.by) || 'owner', note: str(opts.note) };
    logLocal(s, 'shrink.review', str(id) + ' → ' + str(decision), opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, id: str(id), decision: str(decision) };
  }

  /* ================= 7) إنقاذ صلاحية =================
     مهدد = مخزون − (بيع يومي × أيام متبقية). سرعة الفروع من صفوف البيع (branch)
     آخر 30 يوم إن وجدت. الخصم الآمن سقفه سعر ≥ تكلفة×1.02، والأثر بافتراض
     مرونة معلن: كل 10% خصم ≈ +25% سرعة بيع (تقدير تخطيطي مش وعد). */
  function expiryDaysLeft(item, opts) {
    if (hasNum(item.expiryDays)) return num(item.expiryDays);
    var d = dayOf(item.expiryDate || item.expireDate || item.expiry);
    if (d) return dayNum(d) - dayNum(today(opts));
    if (hasNum(item.expiry)) return num(item.expiry); /* QD: expiry = أيام متبقية */
    return null;
  }
  function expiryRescue(opts) { opts = opts || {};
    var D = getData(opts), got = getRows(opts, D);
    var horizon = hasNum(opts.horizonDays) ? num(opts.horizonDays) : 30;
    var elasticity = hasNum(opts.elasticityPer10Pct) ? num(opts.elasticityPer10Pct) : 0.25;
    /* سرعة بيع كل صنف في كل فرع آخر 30 يوم */
    var branchVel = {}, branchSeen = {};
    recentRows(got.rows, opts, 30).forEach(function (r) { var br = str(r.branch); if (!br) return;
      branchSeen[br] = 1;
      arr(r.lines).forEach(function (l) { var key = (str(l.name) || str(l.itemId)) + '|' + br;
        branchVel[key] = (branchVel[key] || 0) + num(l.qty); });
    });
    var items = arr(opts.items).length ? opts.items : arr(D.items);
    var plans = [];
    items.forEach(function (i) { i = i || {};
      var daysLeft = expiryDaysLeft(i, opts);
      var stock = num(i.stock), daily = num(i.daily);
      if (daysLeft == null || stock <= 0 || daysLeft > horizon) return;
      var sellableHere = Math.max(0, daily * Math.max(0, daysLeft));
      var atRisk = r2(Math.max(0, stock - sellableHere));
      if (atRisk <= 0 && daysLeft > 7) return;
      var price = hasNum(i.price) ? num(i.price) : null, cost = hasNum(i.cost) ? num(i.cost) : null;
      /* أسرع فرع للصنف ده */
      var bestBranch = null;
      Object.keys(branchSeen).forEach(function (br) {
        var v = (branchVel[str(i.name) + '|' + br] || branchVel[str(i.id) + '|' + br] || 0) / 30;
        if (!bestBranch || v > bestBranch.daily) bestBranch = { branch: br, daily: r2(v) };
      });
      if (opts.branchDaily && typeof opts.branchDaily === 'object') {
        Object.keys(opts.branchDaily).forEach(function (br) { var v = num(opts.branchDaily[br]);
          if (!bestBranch || v > bestBranch.daily) bestBranch = { branch: br, daily: r2(v) }; });
      }
      var transferQty = 0, transferGain = 0;
      if (bestBranch && bestBranch.daily > daily && atRisk > 0) {
        transferQty = r2(Math.min(atRisk, bestBranch.daily * Math.max(0, daysLeft)));
        transferGain = price != null ? r2(transferQty * price) : 0;
      }
      /* خصم آمن: السرعة المطلوبة لتصريف المهدد قبل الصلاحية */
      var remaining = Math.max(0, atRisk - transferQty);
      var neededDaily = daysLeft > 0 ? stock / daysLeft : stock;
      var upliftNeeded = daily > 0 ? Math.max(0, neededDaily / daily - 1) : (remaining > 0 ? 2 : 0);
      var discountPct = elasticity > 0 ? Math.ceil((upliftNeeded / elasticity) * 10) : 0;
      discountPct = clamp(discountPct, 0, 70);
      var floorPrice = cost != null ? r2(cost * 1.02) : null;
      var promoPrice = price != null ? r2(price * (1 - discountPct / 100)) : null;
      var cappedByFloor = false;
      if (promoPrice != null && floorPrice != null && promoPrice < floorPrice) {
        promoPrice = floorPrice; cappedByFloor = true;
        discountPct = price > 0 ? r2((1 - promoPrice / price) * 100) : 0;
      }
      var velocityAfter = daily * (1 + elasticity * (discountPct / 10));
      var expectedSold = r2(Math.min(stock, velocityAfter * Math.max(0, daysLeft) + transferQty));
      var expectedRevenue = promoPrice != null ? r2(Math.min(stock, velocityAfter * Math.max(0, daysLeft)) * promoPrice + transferGain) : null;
      var writeOffRisk = cost != null ? r2(atRisk * cost) : null;
      plans.push({ id: 'expiry:' + (str(i.id) || str(i.name)), itemId: str(i.id), name: str(i.name),
        stock: stock, daily: daily, daysLeft: daysLeft, atRiskQty: atRisk,
        price: price, cost: cost, writeOffRisk: writeOffRisk,
        bestBranch: bestBranch, transferQty: transferQty, transferGain: transferGain,
        discountPct: r2(discountPct), promoPrice: promoPrice, floorPrice: floorPrice,
        cappedByFloor: cappedByFloor, expectedSoldQty: expectedSold, expectedRevenue: expectedRevenue,
        urgency: daysLeft <= 3 ? 'critical' : daysLeft <= 7 ? 'warn' : 'info',
        action: atRisk <= 0 ? 'المخزون بيتباع قبل الصلاحية بالمعدل الحالي — راقب بس.'
          : (transferQty > 0 ? 'حوّل ' + transferQty + ' وحدة لفرع «' + bestBranch.branch + '» (بيبيع ' +
              bestBranch.daily + '/يوم مقابل ' + daily + ' هنا). ' : '') +
            (discountPct > 0 ? 'واعمل عرض −' + r2(discountPct) + '%' +
              (promoPrice != null ? ' بسعر ' + money(promoPrice) + ' ج' : '') +
              (cappedByFloor ? ' (اتوقف الخصم عند حد التكلفة+2% عشان ما تبيعش بخسارة)' : '') + '.'
              : 'من غير خصم إضافي.') });
    });
    plans.sort(function (a, b) { return num(b.writeOffRisk) - num(a.writeOffRisk) || a.daysLeft - b.daysLeft; });
    return { ok: true, source: got.source + ' + أصناف QD (expiry أيام متبقية)',
      horizonDays: horizon, plans: plans,
      totalAtRiskQty: r2(plans.reduce(function (a, p) { return a + p.atRiskQty; }, 0)),
      totalWriteOffRisk: r2(plans.reduce(function (a, p) { return a + num(p.writeOffRisk); }, 0)),
      branchDataKnown: Object.keys(branchSeen).length > 0 || !!opts.branchDaily,
      note: 'الأثر المتوقع تقدير بافتراض مرونة معلن (كل 10% خصم ≈ +' + Math.round(elasticity * 100) +
        '% سرعة) — مش وعد مبيعات. ' + (Object.keys(branchSeen).length ? 'سرعة الفروع من مبيعات آخر 30 يوم.'
        : 'مفيش فرع مسجل على صفوف البيع — اقتراح التحويل محتاج مبيعات بفرع أو إدخال سرعة فروع يدويًا.') };
  }
  function saveExpiryPlan(plan, opts) { plan = plan || {}; opts = opts || {};
    if (!str(plan.name)) return err('حدد الصنف');
    var s = load();
    var rec = { id: uid('EXP'), name: str(plan.name), atRiskQty: num(plan.atRiskQty),
      transferQty: num(plan.transferQty), toBranch: str(plan.toBranch ||
        (plan.bestBranch && plan.bestBranch.branch)), discountPct: num(plan.discountPct),
      promoPrice: hasNum(plan.promoPrice) ? num(plan.promoPrice) : null,
      status: str(plan.status) || 'مخططة', at: nowISO(opts), by: str(opts.by) || 'owner' };
    s.expiryPlans.unshift(rec); logLocal(s, 'expiry.plan', rec.name, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, plan: clone(rec), note: 'خطة محفوظة محليًا — التحويل الفعلي بين الفروع بيتنفذ من شاشة الفروع/المخزون.' };
  }

  /* ================= 8) توأم اختناق تشغيل/إنتاج =================
     نموذج حسابي من أرقامك: استغلال = طلب/طاقة، انتظار تقريبي M/M/1 لما
     الاستغلال <100%، وطابور بيكبر بمعدل (طلب−طاقة) لما الاستغلال ≥100%. */
  function bottleneck(opts) { opts = opts || {};
    var stations = arr(opts.stations).length ? opts.stations : load().stations;
    var gate = stationsGateOf(stations);
    if (!stations.length) return { ok: true, stations: [], bottleneck: null, dataGate: gate,
      suggestion: { bottleneck: null, extraCapacityNeededPerHour: null, moveWorkers: 0,
        text: 'مش قادرين نحكم على توازن الخط: مفيش محطات مدخلة أصلًا. سجّل كل محطة (طاقة/ساعة وطلب/ساعة) الأول — من غير مدخلات مفيش «خط متوازن».' },
      note: 'مفيش محطات/خطوط مسجلة: سجّل كل محطة (طاقة/ساعة، طلب/ساعة، عدد عمال، طابور حالي) وهيتحسب الاختناق. الأرقام إدخالك — النموذج ما بيخترعش طاقة.' };
    var rows = stations.map(function (st) { st = st || {};
      var capacity = num(st.capacityPerHour), demand = num(st.demandPerHour);
      var staff = Math.max(0, num(st.staff)), queue = Math.max(0, num(st.queue));
      var complete = capacity > 0 && hasNum(st.demandPerHour) && demand >= 0;
      var util = capacity > 0 ? demand / capacity : (demand > 0 ? Infinity : 0);
      var serviceMin = capacity > 0 ? 60 / capacity : null;
      var waitMin = null, queueGrowthPerHour = 0;
      if (util >= 1) { queueGrowthPerHour = r2(demand - capacity);
        waitMin = capacity > 0 ? r2(queue / capacity * 60) : null; }
      else if (serviceMin != null) waitMin = r2(util / (1 - util) * serviceMin + (capacity > 0 ? queue / capacity * 60 : 0));
      return { id: str(st.id) || ('station:' + str(st.name)), name: str(st.name) || 'محطة',
        capacityPerHour: capacity, demandPerHour: demand, staff: staff, queue: queue,
        inputComplete: complete, demandKnown: hasNum(st.demandPerHour),
        utilizationPct: complete && isFinite(util) ? r2(util * 100) : null,
        overloaded: complete && util >= 1,
        serviceMinutes: serviceMin == null ? null : r2(serviceMin),
        waitMinutes: complete ? waitMin : null, queueGrowthPerHour: complete ? queueGrowthPerHour : 0,
        perWorkerCapacity: staff > 0 && capacity > 0 ? r2(capacity / staff) : null,
        state: !complete ? 'بيانات ناقصة: طاقة أو طلب غير معروف — مفيش حكم عليها'
          : util >= 1 ? 'مخنوقة: الطلب أكبر من الطاقة والطابور بيكبر'
          : util >= 0.85 ? 'على الحافة: أي زيادة طلب هتعمل طابور'
          : util >= 0.6 ? 'شغالة كويس' : 'طاقة فاضية ممكن تتنقل منها عمالة' };
    }).sort(function (a, b) { return num(b.utilizationPct == null ? 999 : b.utilizationPct) -
      num(a.utilizationPct == null ? 999 : a.utilizationPct); });
    var bn = rows[0];
    /* الاقتراح بيتبني على أكمل محطة بيانات بس: محطة طاقتها/طلبها مجهول مش اختناق محسوب */
    var completeRows = rows.filter(function (r) { return r.inputComplete; });
    var bnC = completeRows[0] || null, donor = completeRows[completeRows.length - 1] || null;
    var suggestion = null;
    if (bnC && (bnC.overloaded || num(bnC.utilizationPct) >= 85)) { var bn = bnC;
      var neededCapacity = bn.demandPerHour / 0.85;
      var extraNeeded = r2(Math.max(0, neededCapacity - bn.capacityPerHour));
      var moveWorkers = 0, donorAfter = null, bnAfter = null;
      if (donor && donor.id !== bn.id && donor.inputComplete && donor.staff > 1 && donor.perWorkerCapacity) {
        moveWorkers = Math.max(1, Math.ceil(extraNeeded / (bn.perWorkerCapacity || donor.perWorkerCapacity || 1)));
        moveWorkers = Math.min(moveWorkers, donor.staff - 1);
        var gained = moveWorkers * (bn.perWorkerCapacity || donor.perWorkerCapacity);
        bnAfter = { capacityPerHour: r2(bn.capacityPerHour + gained),
          utilizationPct: bn.capacityPerHour + gained > 0 ? r2(bn.demandPerHour / (bn.capacityPerHour + gained) * 100) : null };
        var donorCap = Math.max(0, donor.capacityPerHour - moveWorkers * donor.perWorkerCapacity);
        donorAfter = { capacityPerHour: r2(donorCap),
          utilizationPct: donorCap > 0 ? r2(donor.demandPerHour / donorCap * 100) : null };
      }
      suggestion = { bottleneck: bn.name, extraCapacityNeededPerHour: extraNeeded,
        moveWorkers: moveWorkers, fromStation: moveWorkers ? donor.name : null,
        bottleneckAfter: bnAfter, donorAfter: donorAfter,
        text: 'الاختناق عند «' + bn.name + '» (استغلال ' + (bn.utilizationPct == null ? '∞' : bn.utilizationPct + '%') +
          '، انتظار تقريبي ' + (bn.waitMinutes == null ? 'غير محسوب' : bn.waitMinutes + ' دقيقة') +
          (bn.queueGrowthPerHour > 0 ? '، الطابور بيكبر ' + bn.queueGrowthPerHour + '/ساعة' : '') + '). ' +
          (moveWorkers ? 'انقل ' + moveWorkers + ' عامل من «' + donor.name + '» (استغلالها ' + donor.utilizationPct +
            '%) فيبقى استغلال الاختناق ≈' + (bnAfter ? bnAfter.utilizationPct : '—') + '% والمانحة ≈' +
            (donorAfter ? donorAfter.utilizationPct : '—') + '%.'
            : 'محتاج +' + extraNeeded + ' وحدة طاقة/ساعة (عامل إضافي أو وردية أطول أو تقليل زمن الخدمة) عشان الاستغلال ينزل لـ85%.') };
    } else if (bnC && gate.canClaimBalanced) suggestion = { bottleneck: bnC.name, extraCapacityNeededPerHour: 0, moveWorkers: 0,
      text: 'مفيش اختناق في المحطات المدخلة كاملة البيانات: أعلى استغلال عند «' + bnC.name + '» ' + bnC.utilizationPct +
        '% — الخط متوازن بالأرقام المدخلة دي بس (' + gate.checks.stations.valid + ' محطة).' };
    else if (bn) suggestion = { bottleneck: bnC ? bnC.name : null, extraCapacityNeededPerHour: null, moveWorkers: 0,
      text: 'مش قادرين نقول الخط متوازن: ' + (gate.missing[0] ? gate.missing[0].label + ' — ' + gate.missing[0].nextStep : gate.headline) +
        (bnC && bnC.utilizationPct != null
          ? ' أعلى استغلال محسوب من المحطات الكاملة عند «' + bnC.name + '» ' + bnC.utilizationPct + '%، وده مش حكم على الخط كله.'
          : ' المحطة الناقصة ممكن تكون هي الاختناق نفسه.') };
    if (suggestion && !gate.canClaimBalanced && bnC && (bnC.overloaded || num(bnC.utilizationPct) >= 85))
      suggestion.text += ' تنبيه: فيه محطات ناقصة البيانات، فالحكم على الخط كله لسه ناقص لحد ما تكتمل.';
    var totalDemand = completeRows.reduce(function (a, r) { return a + r.demandPerHour; }, 0);
    return { ok: true, stations: rows, bottleneck: bnC || bn, suggestion: suggestion, dataGate: gate,
      systemThroughputPerHour: bnC ? Math.min(bnC.capacityPerHour, totalDemand) : null,
      note: 'نموذج تقريبي (M/M/1 + قانون ليتل) من طاقة/طلب مُدخلين — مفيد للمقارنة واتخاذ قرار وردية، مش محاكاة مصنع كاملة.' };
  }
  function saveStation(input, opts) { input = input || {}; opts = opts || {};
    if (!str(input.name)) return err('اكتب اسم المحطة/الخط');
    if (!(num(input.capacityPerHour) > 0)) return err('الطاقة/ساعة لازم تكون أكبر من صفر');
    var s = load(), existing = null;
    s.stations.forEach(function (x) { if (str(x.name) === str(input.name)) existing = x; });
    var rec = existing || { id: uid('STN') };
    rec.name = str(input.name); rec.capacityPerHour = num(input.capacityPerHour);
    rec.demandPerHour = Math.max(0, num(input.demandPerHour));
    rec.staff = Math.max(0, num(input.staff)); rec.queue = Math.max(0, num(input.queue));
    rec.updatedAt = nowISO(opts);
    if (!existing) s.stations.push(rec);
    logLocal(s, 'station.save', rec.name, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, station: clone(rec), analysis: bottleneck(opts) };
  }
  function removeStation(name, opts) { opts = opts || {};
    var s = load(), before = s.stations.length;
    s.stations = s.stations.filter(function (x) { return str(x.name) !== str(name) && x.id !== str(name); });
    if (s.stations.length === before) return err('المحطة دي مش موجودة');
    logLocal(s, 'station.remove', str(name), opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true };
  }

  /* ================= 9) إحاطة مالك صوتية + موافقات سريعة ================= */
  function ownerBrief(opts) { opts = opts || {};
    var D = getData(opts), got = getRows(opts, D), t = today(opts);
    var last7 = recentRows(got.rows, opts, 7), prev7 = got.rows.filter(function (r) {
      var d = dayOf(r.date); return d && d >= addDays(t, -13) && d < addDays(t, -6); });
    function sum(rows, f) { return rows.reduce(function (a, r) { return a + f(r); }, 0); }
    var rev7 = sum(last7, function (r) { return num(r.total); });
    var revPrev = sum(prev7, function (r) { return num(r.total); });
    var known = last7.filter(function (r) { return r.costKnown; });
    var margin7 = known.length ? sum(known, function (r) { return num(r.total) - num(r.cost); }) : null;
    var due = sum(got.rows, function (r) { return num(r.due); });
    var lowStock = arr(D.items).filter(function (i) { return num(i.daily) > 0 && num(i.stock) / num(i.daily) <= 3; });
    var leak = profitLeak(Object.assign({}, opts, { days: 30 }));
    var expiry = expiryRescue(opts);
    var cash = cashPilot(opts);
    var pendingApprovals = load().approvals.filter(function (a) { return a.status === 'pending'; }).length;
    var changePct = revPrev > 0 ? r2((rev7 - revPrev) / revPrev * 100) : null;
    var lines = [
      'إحاطة ' + t + ': مبيعات آخر 7 أيام ' + money(rev7) + ' جنيه في ' + last7.length + ' عملية' +
        (changePct != null ? ' (' + (changePct >= 0 ? 'زيادة ' : 'نقص ') + Math.abs(changePct) + '% عن الأسبوع اللي قبله)' : '') + '.',
      margin7 != null ? 'الهامش المحسوب على العمليات معروفة التكلفة ' + money(margin7) + ' جنيه.' : 'الهامش مش محسوب لأن تكلفة العمليات ناقصة.',
      'الآجل المستحق من العملاء ' + money(due) + ' جنيه.',
      leak.leaks.length ? 'أكبر تسرب ربح مرصود: ' + leak.leaks[0].title + ' بأثر محتمل ' + money(leak.leaks[0].amount) + ' جنيه.' : 'مفيش تسرب ربح واضح في آخر 30 يوم بالأرقام المسجلة.',
      expiry.plans.length ? 'صلاحية مهددة: ' + expiry.plans.length + ' صنف، قيمة إعدام محتملة ' + money(expiry.totalWriteOffRisk) + ' جنيه — أولهم ' + expiry.plans[0].name + ' باقيله ' + expiry.plans[0].daysLeft + ' يوم.' : 'مفيش صلاحية مهددة قريبة.',
      lowStock.length ? 'مخزون بيخلص خلال 3 أيام أو أقل: ' + lowStock.slice(0, 3).map(function (i) { return str(i.name); }).join('، ') + (lowStock.length > 3 ? ' وغيرهم ' + (lowStock.length - 3) : '') + '.' : 'مفيش صنف على وشك النفاد خلال 3 أيام بالمعدل الحالي.',
      'الكاش: ' + cash.verdict,
      pendingApprovals ? 'عندك ' + pendingApprovals + ' موافقة مستنية قرارك في الشاشة دي.' : 'مفيش موافقات معلقة.'
    ];
    return { ok: true, date: t, source: got.source, revenue7: r2(rev7), revenuePrev7: r2(revPrev),
      changePct: changePct, orders7: last7.length, margin7: margin7 == null ? null : r2(margin7),
      due: r2(due), lowStock: lowStock.map(function (i) { return str(i.name); }),
      topLeak: leak.leaks[0] || null, expiryPlans: expiry.plans.length,
      writeOffRisk: expiry.totalWriteOffRisk, cashVerdict: cash.verdict,
      pendingApprovals: pendingApprovals, text: lines.join(' '), lines: lines };
  }
  function speakBrief(opts) { opts = opts || {};
    var brief = opts.text ? { text: str(opts.text) } : ownerBrief(opts);
    var synth = (typeof speechSynthesis !== 'undefined') ? speechSynthesis
      : (root && root.speechSynthesis) || null;
    if (!synth || typeof synth.speak !== 'function')
      return { ok: false, supported: false, text: brief.text,
        msg: 'المتصفح/الجهاز ده مش داعم نطق speechSynthesis — الإحاطة مكتوبة قدامك تقراها.' };
    try { var U = (typeof SpeechSynthesisUtterance !== 'undefined') ? SpeechSynthesisUtterance
        : root.SpeechSynthesisUtterance;
      var u = new U(brief.text); u.lang = 'ar-EG'; u.rate = hasNum(opts.rate) ? clamp(opts.rate, 0.5, 1.5) : 1;
      if (synth.cancel) synth.cancel();
      synth.speak(u);
      return { ok: true, supported: true, text: brief.text, msg: 'بيتقرأ دلوقتي بصوت الجهاز (ar-EG لو متاح).' };
    } catch (e) { return { ok: false, supported: false, text: brief.text,
      msg: 'النطق فشل على الجهاز ده — الإحاطة المكتوبة موجودة.' }; }
  }
  function addApproval(input, opts) { input = input || {}; opts = opts || {};
    if (!str(input.title)) return err('اكتب عنوان الموافقة');
    var s = load(), key = str(input.key);
    if (key && s.approvals.some(function (a) { return a.key === key && a.status === 'pending'; }))
      return { ok: true, duplicate: true, approval: clone(s.approvals.filter(function (a) {
        return a.key === key && a.status === 'pending'; })[0]) };
    var rec = { id: uid('APR'), key: key, title: str(input.title), detail: str(input.detail),
      amount: hasNum(input.amount) ? num(input.amount) : null, kind: str(input.kind) || 'عام',
      status: 'pending', createdAt: nowISO(opts), decidedAt: null, decidedBy: '', decisionNote: '' };
    s.approvals.unshift(rec); logLocal(s, 'approval.add', rec.title, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, approval: clone(rec) };
  }
  function decideApproval(id, decision, opts) { opts = opts || {};
    if (['approved', 'rejected'].indexOf(str(decision)) < 0) return err('القرار لازم اعتماد أو رفض');
    var s = load(), rec = null;
    s.approvals.forEach(function (a) { if (a.id === str(id)) rec = a; });
    if (!rec) return err('الموافقة دي مش موجودة');
    if (rec.status !== 'pending') return err('الموافقة دي اتقررت قبل كده (' + rec.status + ') — القرار الموثق ما بيتعدلش، اعمل موافقة جديدة لو لزم');
    rec.status = str(decision); rec.decidedAt = nowISO(opts);
    rec.decidedBy = str(opts.by) || 'owner'; rec.decisionNote = str(opts.note);
    logLocal(s, 'approval.' + rec.status, rec.title, opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, approval: clone(rec),
      note: 'قرار موثق محليًا (مين وإمتى) — التنفيذ الفعلي (شراء/خصم/تحويل) بيتم من شاشته الأصلية.' };
  }
  function listApprovals() { return clone(load().approvals); }
  function generateApprovals(opts) { opts = opts || {};
    var made = [];
    var leak = profitLeak(Object.assign({}, opts, { days: 30 }));
    leak.leaks.slice(0, 3).forEach(function (l) {
      var r = addApproval({ key: 'leak:' + l.id, kind: 'تسرب ربح', title: 'مراجعة: ' + l.title,
        detail: l.reason, amount: l.amount }, opts);
      if (r.ok && !r.duplicate) made.push(r.approval); });
    expiryRescue(opts).plans.filter(function (p) { return p.atRiskQty > 0; }).slice(0, 3).forEach(function (p) {
      var r = addApproval({ key: 'expiry:' + p.id, kind: 'صلاحية', title: 'إنقاذ صلاحية: ' + p.name,
        detail: p.action, amount: p.writeOffRisk }, opts);
      if (r.ok && !r.duplicate) made.push(r.approval); });
    var cash = cashPilot(opts);
    if (cash.stressGap > 0) { var rc = addApproval({ key: 'cash:gap:' + today(opts), kind: 'كاش',
      title: 'خطة نجاة كاش: فجوة ضغط ' + money(cash.stressGap) + ' ج',
      detail: cash.actions.map(function (a) { return a.title + ' (' + money(a.impact) + ' ج)'; }).join('؛ '),
      amount: cash.stressGap }, opts);
      if (rc.ok && !rc.duplicate) made.push(rc.approval); }
    return { ok: true, created: made, pending: listApprovals().filter(function (a) { return a.status === 'pending'; }).length,
      note: 'اتولدت من أرقام محسوبة واتسجلت محليًا — الاعتماد هنا توثيق قرار، مش تنفيذ تلقائي.' };
  }

  /* ================= 10) دمج تعارض أوفلاين ثلاثي =================
     قواعد حقلية: كميات/مخزون (stock/qty/count) تتدمج بالدلتا، فلوس (price/cost/
     amount/total) لو الطرفين غيّروها تبقى تعارض يحتاج قرار، نصوص كذلك،
     status الأحدث بـupdatedAt يكسب لو موجود، حذف مقابل تعديل = تعارض.
     ده دمج محلي لتقرير/قرار — مش مزامنة حية ومش بيكتب في أي سيرفر. */
  var DELTA_FIELDS = { stock: 1, qty: 1, quantity: 1, count: 1, counted: 1, openTasks: 1 };
  var MONEY_FIELDS = { price: 1, cost: 1, amount: 1, total: 1, balance: 1, due: 1, paid: 1 };
  function deepEq(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  function merge3(base, local, remote, opts) { opts = opts || {};
    var conflicts = [], auto = [];
    function mergeValue(path, field, b, l, r, ctx) {
      if (deepEq(l, r)) return clone(l);
      if (deepEq(b, l)) { auto.push({ path: path, rule: 'remote بس غيّر — اتاخد remote' }); return clone(r); }
      if (deepEq(b, r)) { auto.push({ path: path, rule: 'local بس غيّر — اتاخد local' }); return clone(l); }
      if (b === undefined) { conflicts.push({ path: path, base: null, local: clone(l), remote: clone(r),
          reason: 'الطرفين ضافوا قيم مختلفة لنفس الحقل', needsDecision: true }); return clone(l); }
      if (l === undefined || r === undefined) { conflicts.push({ path: path, base: clone(b),
          local: l === undefined ? null : clone(l), remote: r === undefined ? null : clone(r),
          reason: 'طرف حذف والتاني عدّل — الحذف ما بيتنفذش تلقائيًا', needsDecision: true });
        return clone(l === undefined ? r : l); }
      if (DELTA_FIELDS[field] && hasNum(b) && hasNum(l) && hasNum(r)) {
        var mergedQty = r2(num(b) + (num(l) - num(b)) + (num(r) - num(b)));
        auto.push({ path: path, rule: 'كمية بالدلتا: ' + b + ' + (' + l + '−' + b + ') + (' + r + '−' + b + ') = ' + mergedQty });
        return mergedQty;
      }
      if (field === 'status' && ctx && ctx.localAt && ctx.remoteAt && ctx.localAt !== ctx.remoteAt) {
        var winner = ctx.localAt > ctx.remoteAt ? 'local' : 'remote';
        auto.push({ path: path, rule: 'حالة: الأحدث (' + winner + ') كسب بـupdatedAt' });
        return clone(winner === 'local' ? l : r);
      }
      if (Array.isArray(b) && Array.isArray(l) && Array.isArray(r)) return mergeArray(path, b, l, r);
      if (b && l && r && typeof b === 'object' && typeof l === 'object' && typeof r === 'object' &&
          !Array.isArray(b)) return mergeObject(path, b, l, r);
      conflicts.push({ path: path, base: clone(b), local: clone(l), remote: clone(r),
        reason: MONEY_FIELDS[field] ? 'حقل فلوس اتغير من الطرفين — السعر/المبلغ ما بيندمجش تلقائيًا'
          : 'الطرفين غيّروا نفس الحقل لقيم مختلفة', needsDecision: true });
      return clone(l); /* مؤقتًا local لحد قرار صريح — معلّم في التقرير */
    }
    function mergeObject(path, b, l, r) { var out = {}, keys = {};
      [b, l, r].forEach(function (o) { Object.keys(o || {}).forEach(function (k) { keys[k] = 1; }); });
      var ctx = { localAt: str(l && l.updatedAt), remoteAt: str(r && r.updatedAt) };
      Object.keys(keys).forEach(function (k) {
        var v = mergeValue(path ? path + '.' + k : k, k, b ? b[k] : undefined,
          l ? l[k] : undefined, r ? r[k] : undefined, ctx);
        if (v !== undefined) out[k] = v;
      });
      return out;
    }
    function keyOf(x) { return x && typeof x === 'object' ? str(x.id || x.sku || x.name) : ''; }
    function mergeArray(path, b, l, r) {
      var bMap = {}, lMap = {}, rMap = {}, order = [];
      [[b, bMap], [l, lMap], [r, rMap]].forEach(function (pair) {
        pair[0].forEach(function (x) { var k = keyOf(x);
          if (k) { pair[1][k] = x; if (order.indexOf(k) < 0) order.push(k); } }); });
      if (!order.length) { /* مصفوفة قيم بسيطة مختلفة من الطرفين */
        conflicts.push({ path: path, base: clone(b), local: clone(l), remote: clone(r),
          reason: 'قائمة بلا مفاتيح اتغيرت من الطرفين', needsDecision: true });
        return clone(l);
      }
      var out = [];
      order.forEach(function (k) {
        var inB = k in bMap, inL = k in lMap, inR = k in rMap;
        if (inB && !inL && inR && deepEq(bMap[k], rMap[k])) { auto.push({ path: path + '[' + k + ']', rule: 'اتحذف local وremote ما غيّرش — الحذف اتقبل' }); return; }
        if (inB && inL && !inR && deepEq(bMap[k], lMap[k])) { auto.push({ path: path + '[' + k + ']', rule: 'اتحذف remote وlocal ما غيّرش — الحذف اتقبل' }); return; }
        if (inB && (!inL || !inR)) { conflicts.push({ path: path + '[' + k + ']', base: clone(bMap[k]),
            local: inL ? clone(lMap[k]) : null, remote: inR ? clone(rMap[k]) : null,
            reason: 'عنصر اتحذف من طرف واتعدل في التاني', needsDecision: true });
          out.push(clone(inL ? lMap[k] : rMap[k])); return; }
        if (!inB && inL && inR && !deepEq(lMap[k], rMap[k])) {
          out.push(mergeObject(path + '[' + k + ']', {}, lMap[k], rMap[k])); return; }
        if (!inB) { auto.push({ path: path + '[' + k + ']', rule: 'إضافة من طرف واحد — اتقبلت' });
          out.push(clone(inL ? lMap[k] : rMap[k])); return; }
        out.push(mergeObject(path + '[' + k + ']', bMap[k], lMap[k], rMap[k]));
      });
      return out;
    }
    var merged;
    if (Array.isArray(base) && Array.isArray(local) && Array.isArray(remote)) merged = mergeArray('', base, local, remote);
    else if (base && local && remote && typeof base === 'object') merged = mergeObject('', base, local, remote);
    else merged = mergeValue('', '', base, local, remote, null);
    return { ok: true, merged: merged, conflicts: conflicts, autoResolved: auto,
      stats: { conflicts: conflicts.length, autoResolved: auto.length },
      clean: conflicts.length === 0,
      note: conflicts.length
        ? 'فيه ' + conflicts.length + ' تعارض محتاج قرارك — القيم المؤقتة في المدموج هي local ومعلّمة هنا. ده دمج محلي، مش مزامنة حية ومفيش حاجة اتبعتت لأي سيرفر.'
        : 'اندمج نضيف من غير تعارض بالقواعد الحقلية. ده دمج محلي — تطبيقه/مزامنته خطوة منفصلة بره الشاشة دي.' };
  }
  function resolveMerge(result, choices) { result = result || {}; choices = choices || {};
    var merged = clone(result.merged), unresolved = [];
    function setPath(obj, path, value) {
      var parts = path.replace(/\[([^\]]+)\]/g, '.$1').split('.').filter(Boolean);
      var cur = obj;
      for (var i = 0; i < parts.length - 1; i++) {
        if (Array.isArray(cur)) { var found = null;
          cur.forEach(function (x) { if (x && str(x.id || x.sku || x.name) === parts[i]) found = x; });
          if (!found) return false; cur = found;
        } else { if (cur[parts[i]] == null) return false; cur = cur[parts[i]]; }
      }
      var last = parts[parts.length - 1];
      if (Array.isArray(cur)) { var idx = -1;
        cur.forEach(function (x, j) { if (x && str(x.id || x.sku || x.name) === last) idx = j; });
        if (idx < 0) return false;
        if (value === null) cur.splice(idx, 1); else cur[idx] = value;
        return true;
      }
      if (value === null && choices.__deleteNull) delete cur[last]; else cur[last] = value;
      return true;
    }
    arr(result.conflicts).forEach(function (c) {
      var choice = choices[c.path];
      if (choice !== 'local' && choice !== 'remote' && !(choice && typeof choice === 'object' && 'value' in choice)) {
        unresolved.push(c.path); return; }
      var value = choice === 'local' ? clone(c.local) : choice === 'remote' ? clone(c.remote) : clone(choice.value);
      if (!setPath(merged, c.path, value)) unresolved.push(c.path);
    });
    return { ok: unresolved.length === 0, merged: merged, unresolved: unresolved,
      note: unresolved.length ? 'لسه تعارضات من غير قرار: ' + unresolved.join('، ')
        : 'كل التعارضات اتقررت — الناتج جاهز للتطبيق اليدوي/المزامنة من نظامها الأصلي، مش من هنا.' };
  }
  function saveMergeRun(result, opts) { opts = opts || {}; result = result || {};
    var s = load();
    var rec = { id: uid('MRG'), at: nowISO(opts), by: str(opts.by) || 'owner',
      conflicts: arr(result.conflicts).length, autoResolved: arr(result.autoResolved).length,
      clean: !!result.clean, conflictPaths: arr(result.conflicts).map(function (c) { return c.path; }) };
    s.merges.unshift(rec); logLocal(s, 'merge.run', rec.conflicts + ' تعارض', opts);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, run: clone(rec) };
  }

  /* ================= الشاشة ================= */
  var uiTab = 'all', lastMsg = '', lastMerge = null, mergeChoices = {}, lastExpiry = null, lastCounter = null;
  var TABS = [['all', 'الكل'], ['leak', '١ تسرب ربح'], ['cash', '٢ نجاة كاش'], ['rfq', '٣ موردين'],
    ['shelf', '٤ سعر رف'], ['route', '٥ توجيه مهام'], ['shrink', '٦ انكماش'], ['expiry', '٧ صلاحية'],
    ['bottleneck', '٨ اختناق'], ['brief', '٩ إحاطة وموافقات'], ['merge', '١٠ دمج أوفلاين']];
  function badge(text, kind) { return '<span class="qp-badge' + (kind ? ' qp-' + kind : '') + '">' + esc(text) + '</span>'; }
  function stat(value, label, accent) { return '<div class="qp-stat' + (accent ? ' qp-accent' : '') +
    '"><b>' + esc(value) + '</b><span>' + esc(label) + '</span></div>'; }
  function field(label, id, attrs, hint) { return '<label class="qp-field"><span>' + esc(label) +
    (hint ? ' <span class="qp-hint">' + esc(hint) + '</span>' : '') + '</span><input class="qp-input" id="' +
    id + '" ' + (attrs || '') + '></label>'; }
  function card(id, title, sub, inner) {
    if (uiTab !== 'all' && uiTab !== id) return '';
    return '<section class="qp-card n10-card" data-n10-card="' + id + '"><h2 class="qp-h2">' + esc(title) +
      '</h2><p class="qp-muted">' + esc(sub) + '</p>' + inner + '</section>';
  }
  function listItems(items) { return items.length ? '<ul class="qp-list">' + items.join('') + '</ul>' : ''; }
  function item(main, sub, extra) { return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(main) +
    '</b><span>' + esc(sub) + '</span></div>' + (extra || '') + '</li>'; }

  function view(opts) { opts = opts || {};
    var D = getData(opts);
    var leak = profitLeak(Object.assign({}, opts, { days: 30 }));
    var cash = cashPilot(opts);
    var rfqs = listRFQs();
    var shelf = shelfGuard(opts);
    var shrink = shrinkDetect(opts);
    var expiry = expiryRescue(opts); lastExpiry = expiry;
    var bottle = bottleneck(opts);
    var brief = ownerBrief(opts);
    var approvals = listApprovals().filter(function (a) { return a.status === 'pending'; });
    var assignments = load().assignments.slice(0, 5);
    var h = '<div class="qp-wrap n10-wrap" id="n10Root" dir="rtl">';
    h += '<div class="qp-hero"><div class="qp-hero-main"><div class="qp-eyebrow">قرار · أدوات متقدمة</div>' +
      '<h1 class="qp-title">10 ميزات جديدة</h1><p class="qp-subtitle">فوق الـ100: كل ميزة بتحسب من بياناتك ' +
      'الفعلية (QD/QStaff) أو إدخال موسوم كمصدر، وبتحفظ إجراءاتها محليًا على الجهاز ده بس — مفيش إرسال خارجي.</p></div>' +
      '<div class="qp-hero-side qp-dark"><b>' + money(leak.totalLeak) + ' ج</b><span>أقصى تسرب ربح مرصود آخر 30 يوم</span>' +
      '<b>' + approvals.length + ' موافقة معلقة</b><span>' + esc(cash.verdict) + '</span></div></div>';
    if (lastMsg) h += '<div class="qp-flash" role="status">' + esc(lastMsg) + '</div>';
    h += '<div class="qp-tabs n10-tabs" role="tablist">' + TABS.map(function (t) {
      return '<button type="button" class="qp-tab' + (uiTab === t[0] ? ' qp-on' : '') +
        '" data-n10-act="tab" data-tab="' + t[0] + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>';

    /* 1 تسرب */
    h += card('leak', '١ · كاشف تسرب ربح', 'هامش/خصومات/هالك/رسوم/سعر شراء شاذ — كل تسرب بأثره بالجنيه وسببه. المصدر: ' + leak.source,
      '<div class="qp-grid">' + stat(money(leak.revenue) + ' ج', 'إيراد آخر 30 يوم') +
      stat(leak.marginPct == null ? 'غير محسوب' : leak.marginPct + '%', 'هامش (تغطية تكلفة ' + leak.costCoveragePct + '%)', true) +
      stat(money(leak.totalLeak) + ' ج', 'أقصى أثر تسرب محتمل') + '</div>' +
      (leak.leaks.length ? listItems(leak.leaks.slice(0, 8).map(function (l) {
        return item(l.title + ' — ' + money(l.amount) + ' ج', l.reason,
          l.acked ? badge('اتراجع ✓', 'ok')
            : '<button type="button" class="qp-btn qp-sm" data-n10-act="ack-leak" data-id="' + esc(l.id) + '">راجعتها</button>');
      })) : '<div class="qp-empty">مفيش تسرب واضح بالأرقام المسجلة آخر 30 يوم.</div>') +
      '<p class="qp-small">' + esc(leak.purchaseNote) + ' ' + esc(leak.note) + '</p>');

    /* 2 كاش */
    h += card('cash', '٢ · طيار نجاة كاش', 'توقع 30 يوم من المحصّل فعليًا والآجل والمصروفات ومستحقات الموردين، مع سيناريو ضغط.',
      '<div class="qp-grid">' + stat(money(cash.openingCash) + ' ج', cash.openingKnown ? 'كاش افتتاحي مُدخل' : 'كاش افتتاحي (مش مُدخل = صفر)') +
      stat(money(cash.dailyIn) + ' ج/يوم', 'دخل محصّل متوسط') + stat(money(cash.dailyOut) + ' ج/يوم', 'مصروف يومي') +
      stat(money(cash.receivables) + ' ج', 'آجل مستحق', true) +
      stat(money(cash.base.endBalance) + ' ج', 'رصيد يوم 30 (أساسي)') +
      stat(money(cash.stress.minBalance) + ' ج', 'أدنى رصيد في الضغط (يوم ' + cash.stress.minDay + ')', cash.stressGap > 0) + '</div>' +
      '<div class="qp-note ' + (cash.stressGap > 0 ? 'qp-warn' : 'qp-ok') + '">' + esc(cash.verdict) +
      (cash.stressGap > 0 ? ' اتغطى منها ' + money(cash.coveredByDone) + ' ج بإجراءات منفذة، الباقي ' + money(cash.remainingGap) + ' ج.' : '') + '</div>' +
      '<div class="qp-form">' + field('كاش الخزنة دلوقتي (ج)', 'n10Opening', 'type="number" min="0" inputmode="decimal"') +
      '</div><button type="button" class="qp-btn qp-navy" data-n10-act="cash-opening">احفظ الكاش وأعد الحساب</button>' +
      '<h3 class="qp-h3">خطة إجراءات مرتبة بالأثر</h3>' +
      (cash.actions.length ? listItems(cash.actions.map(function (a) {
        return item(a.title + ' — أثر ≈' + money(a.impact) + ' ج', a.how + ' · التوقيت: ' + a.when,
          badge(a.status, a.status === 'اتنفذ' ? 'ok' : 'warn') +
          (a.status !== 'اتنفذ' ? '<button type="button" class="qp-btn qp-sm qp-primary" data-n10-act="cash-done" data-id="' + esc(a.id) + '">اتنفذ</button>' : ''));
      })) : '<div class="qp-empty">مفيش إجراءات مقترحة — مفيش آجل/مستحقات/مخزون بطيء مسجل.</div>') +
      '<p class="qp-small">' + esc(cash.note) + '</p>');

    /* 3 RFQ */
    var rfqInner = '<div class="qp-form">' + field('الصنف', 'n10RfqItem') +
      field('الكمية', 'n10RfqQty', 'type="number" min="1" inputmode="decimal"') +
      field('سعر مستهدف للوحدة واصلة (ج)', 'n10RfqTarget', 'type="number" min="0" inputmode="decimal"', 'اختياري') +
      '</div><button type="button" class="qp-btn qp-navy" data-n10-act="rfq-create">افتح طلب عروض محلي</button>';
    if (rfqs.length) {
      rfqInner += '<div class="qp-form"><label class="qp-field"><span>طلب العروض</span><select class="qp-input" id="n10OfferRfq">' +
        rfqs.filter(function (r) { return r.status === 'مفتوح'; }).map(function (r) {
          return '<option value="' + esc(r.id) + '">' + esc(r.item) + ' × ' + r.qty + '</option>'; }).join('') + '</select></label>' +
        field('المورد', 'n10OfferSupplier') + field('سعر الوحدة (ج)', 'n10OfferPrice', 'type="number" min="0" inputmode="decimal"') +
        field('شحن إجمالي (ج)', 'n10OfferFee', 'type="number" min="0" inputmode="decimal"') +
        field('مهلة التوريد (يوم)', 'n10OfferLead', 'type="number" min="0" inputmode="numeric"') +
        field('ثقة 0-100', 'n10OfferTrust', 'type="number" min="0" max="100" inputmode="numeric"', 'تقديرك من تعامل سابق') +
        field('أجل دفع (يوم)', 'n10OfferPay', 'type="number" min="0" inputmode="numeric"') + '</div>' +
        '<button type="button" class="qp-btn qp-primary" data-n10-act="rfq-offer">سجّل العرض وقيّمه</button>';
      rfqInner += rfqs.slice(0, 4).map(function (r) {
        var ev = r.evaluation;
        return '<h3 class="qp-h3">' + esc(r.item) + ' × ' + r.qty + ' ' + badge(r.status, r.status === 'مفتوح' ? 'warn' : 'ok') + '</h3>' +
          (ev.offers.length ? listItems(ev.offers.map(function (o) {
            return item('#' + o.rank + ' ' + o.supplier + ' — ' + o.score + ' نقطة',
              'واصلة ' + money(o.landedUnit) + ' ج/وحدة · إجمالي ' + money(o.total) + ' ج' +
              (o.vsBestTotal > 0 ? ' (+' + money(o.vsBestTotal) + ' عن الأفضل)' : '') +
              ' · مهلة ' + (o.leadDays == null ? 'غير معروفة' : o.leadDays + ' يوم') +
              ' · ثقة ' + (o.trust == null ? 'غير مُقيّمة' : o.trust) +
              (o.flags.length ? ' · ' + o.flags.join('؛ ') : ''),
              o.rank === 1 ? badge('الأفضل', 'ok') : '');
          })) + '<button type="button" class="qp-btn qp-sm" data-n10-act="rfq-counter" data-id="' + esc(r.id) + '">اقترح جولة مضادة</button>'
          : '<div class="qp-empty">لسه مفيش عروض على الطلب ده.</div>');
      }).join('');
    } else rfqInner += '<div class="qp-empty">مفيش طلبات عروض لسه — افتح واحد وسجّل عروض الموردين اللي توصلك.</div>';
    if (lastCounter) rfqInner += '<div class="qp-note qp-info"><b>جولة مضادة مقترحة</b> (انسخ وابعت بنفسك — مفيش إرسال تلقائي):' +
      lastCounter.targets.map(function (t) { return '<br>• ' + esc(t.message) +
        ' <span class="qp-small">توفير لو اتقبل: ' + money(t.savingIfAccepted) + ' ج</span>'; }).join('') + '</div>';
    h += card('rfq', '٣ · تفاوض موردين منظم محلي', 'RFQ وعروض بتقييم تكلفة واصلة/مهلة/ثقة/أجل دفع وجولة مضادة — كله محلي، الإرسال عليك.', rfqInner);

    /* 4 رف */
    h += card('shelf', '٤ · حارس سعر رف', 'قارن بطاقة الرف بسعر النظام وحد الهامش الأدنى (' + shelf.minMarginPct + '%) وسعر منافس تدخله بنفسك.',
      '<div class="qp-form">' + field('الصنف (نفس اسم النظام)', 'n10ShelfName') +
      field('سعر بطاقة الرف (ج)', 'n10ShelfPrice', 'type="number" min="0" inputmode="decimal"') +
      field('سعر المنافس (ج)', 'n10ShelfComp', 'type="number" min="0" inputmode="decimal"', 'اختياري، من ملاحظتك') +
      field('هامش أدنى %', 'n10ShelfMargin', 'type="number" min="0" max="90" inputmode="decimal"', 'اختياري') + '</div>' +
      '<button type="button" class="qp-btn qp-navy" data-n10-act="shelf-save">سجّل فحص الرف</button>' +
      (shelf.alerts.length ? listItems(shelf.alerts.map(function (a) {
        return item(a.name + ' — رف ' + money(a.shelfPrice) + ' ج → مقترح ' + money(a.suggestedPrice) + ' ج',
          a.issues.map(function (i) { return i.text; }).join(' ') + ' الإجراء: ' + a.action,
          badge(a.severity === 'critical' ? 'حرج' : a.severity === 'warn' ? 'تحذير' : 'معلومة',
            a.severity === 'critical' ? 'err' : a.severity === 'warn' ? 'warn' : '') +
          '<button type="button" class="qp-btn qp-sm" data-n10-act="shelf-resolve" data-id="' + esc(a.id) + '">اتصلح</button>');
      })) : '<div class="qp-empty">' + esc(shelf.note) + '</div>') +
      '<p class="qp-small">المصدر: ' + esc(shelf.source) + '. سعر المنافس مش بيترصد تلقائيًا.</p>');

    /* 5 توجيه */
    var pool = staffPool(opts);
    h += card('route', '٥ · توجيه مهام بالمهارة والحضور والعبء', 'المصدر: ' + pool.source + '. الاختيار بسبب معلن وبديل جاهز.',
      '<div class="qp-form">' + field('عنوان المهمة', 'n10TaskTitle', '', 'مثال: جرد مخزون الرف الرئيسي') +
      field('مهارة مطلوبة', 'n10TaskSkill', '', 'اختياري: مخزون/حسابات/مبيعات/توصيل/صيانة') +
      field('الفرع', 'n10TaskBranch', '', 'اختياري') + '</div>' +
      '<button type="button" class="qp-btn qp-primary" data-n10-act="route-assign">وجّه وسجّل الإسناد محليًا</button>' +
      (pool.staff.length ? listItems(pool.staff.slice(0, 8).map(function (p) {
        return item(p.name + (p.role ? ' — ' + p.role : ''),
          (p.present ? 'متاح' : 'غايب/معطّل') + ' · عبء ' + num(p.openTasks) + ' مهمة مفتوحة' +
          (arr(p.skills).length ? ' · مهارات: ' + arr(p.skills).join('، ') : ' · مهارات غير مسجلة (بيتاخد الدور/الصلاحيات)'),
          badge(p.present ? 'حاضر/مفعّل' : 'مستبعد', p.present ? 'ok' : 'err'));
      })) : '<div class="qp-empty">مفيش موظفين في QStaff ولا QD.team — ضيف فريقك الأول.</div>') +
      (assignments.length ? '<h3 class="qp-h3">آخر إسنادات محلية</h3>' + listItems(assignments.map(function (a) {
        return item(a.title + ' → ' + a.assignee, a.reasons.join('؛ ') +
          (a.alternative ? ' · البديل: ' + a.alternative : ''), badge(a.score + ' نقطة', 'coral'));
      })) : '') +
      '<p class="qp-small">الحضور الفعلي مش مربوط بساعة حضور — «مفعّل» يعني حسابه شغال، اتأكد إنه موجود قبل الإسناد. الإسناد محلي هنا ومش بيتبعت للموظف.</p>');

    /* 6 انكماش */
    h += card('shrink', '٦ · كشف انكماش مخزون', shrink.disclaimer,
      '<div class="qp-form">' + field('الصنف', 'n10CountName') +
      field('المتوقع من النظام', 'n10CountExpected', 'type="number" min="0" inputmode="decimal"') +
      field('المعدود فعليًا', 'n10CountCounted', 'type="number" min="0" inputmode="decimal"') +
      field('اتباع (وحدة)', 'n10CountSold', 'type="number" min="0" inputmode="decimal"', 'اختياري') +
      field('اتخصم من المخزون', 'n10CountDeducted', 'type="number" min="0" inputmode="decimal"', 'اختياري') +
      field('مرتجعات (وحدة)', 'n10CountReturns', 'type="number" min="0" inputmode="decimal"', 'اختياري') + '</div>' +
      '<button type="button" class="qp-btn qp-navy" data-n10-act="count-save">سجّل الجرد وحلّل</button>' +
      '<div class="qp-grid">' + stat(String(shrink.counts), 'صنف مجرود') +
      stat(String(shrink.flagged.length), 'مؤشر مراجعة', shrink.flagged.length > 0) +
      stat(money(shrink.totalShortageValue) + ' ج', 'قيمة النقص بالتكلفة') + '</div>' +
      (shrink.flagged.length ? listItems(shrink.flagged.map(function (r) {
        return item(r.name, r.flags.join(' ') + (r.review ? ' · نتيجة المراجعة: ' + r.review.decision : ''),
          badge(r.severity === 'high' ? 'أولوية مراجعة' : 'مراجعة', r.severity === 'high' ? 'err' : 'warn') +
          '<button type="button" class="qp-btn qp-sm" data-n10-act="shrink-review" data-id="' + esc(r.id) + '">خطأ عدّ/اتأكد؟ سجّل</button>');
      })) : '<div class="qp-empty">' + esc(shrink.note || 'مفيش مؤشرات مراجعة في الجرد الحالي.') + '</div>'));

    /* 7 صلاحية */
    h += card('expiry', '٧ · إنقاذ صلاحية', 'كمية مهددة قبل انتهاء الصلاحية، تحويل لأسرع فرع، وخصم آمن فوق التكلفة. ' + expiry.note,
      '<div class="qp-grid">' + stat(String(expiry.plans.length), 'صنف قرب صلاحية') +
      stat(String(expiry.totalAtRiskQty), 'وحدة مهددة', expiry.totalAtRiskQty > 0) +
      stat(money(expiry.totalWriteOffRisk) + ' ج', 'قيمة إعدام محتملة بالتكلفة') + '</div>' +
      (expiry.plans.length ? listItems(expiry.plans.slice(0, 8).map(function (p) {
        return item(p.name + ' — باقي ' + p.daysLeft + ' يوم، مهدد ' + p.atRiskQty + ' من ' + p.stock,
          p.action + (p.expectedRevenue != null ? ' أثر متوقع ≈' + money(p.expectedRevenue) + ' ج إيراد لو اتنفذت الخطة (تقدير).' : ''),
          badge(p.urgency === 'critical' ? 'عاجل' : p.urgency === 'warn' ? 'قريب' : 'راقب',
            p.urgency === 'critical' ? 'err' : p.urgency === 'warn' ? 'warn' : '') +
          (p.atRiskQty > 0 ? '<button type="button" class="qp-btn qp-sm qp-primary" data-n10-act="expiry-plan" data-name="' + esc(p.name) + '">احفظ الخطة</button>' : ''));
      })) : '<div class="qp-empty">مفيش أصناف صلاحيتها مهددة خلال ' + expiry.horizonDays + ' يوم بالمعدل الحالي.</div>'));

    /* 8 اختناق */
    h += card('bottleneck', '٨ · توأم اختناق تشغيل/إنتاج', 'طاقة واستغلال وطابور ووقت انتظار من أرقام تدخلها لكل محطة/خط، واقتراح إعادة توزيع عمالة/وردية.',
      '<div class="qp-form">' + field('المحطة/الخط', 'n10StationName', '', 'مثال: تعبئة، كاشير، فرن') +
      field('طاقة/ساعة', 'n10StationCap', 'type="number" min="0" inputmode="decimal"') +
      field('طلب/ساعة', 'n10StationDemand', 'type="number" min="0" inputmode="decimal"') +
      field('عدد العمال', 'n10StationStaff', 'type="number" min="0" inputmode="numeric"') +
      field('طابور حالي', 'n10StationQueue', 'type="number" min="0" inputmode="decimal"') + '</div>' +
      '<button type="button" class="qp-btn qp-navy" data-n10-act="station-save">احفظ المحطة وحلّل</button>' +
      (bottle.stations.length ? listItems(bottle.stations.map(function (st) {
        return item(st.name + ' — استغلال ' + (st.inputComplete === false ? 'غير معروف' : st.utilizationPct == null ? '∞' : st.utilizationPct + '%'),
          'طاقة ' + (st.capacityPerHour > 0 ? st.capacityPerHour + '/ساعة' : 'غير معروفة') +
          ' · طلب ' + (st.demandKnown === false ? 'غير معروف' : st.demandPerHour + '/ساعة') + ' · عمال ' + st.staff +
          ' · طابور ' + st.queue + ' · انتظار تقريبي ' + (st.waitMinutes == null ? '—' : st.waitMinutes + ' دقيقة') +
          ' · ' + st.state,
          badge(st.inputComplete === false ? 'بيانات ناقصة' : st.overloaded ? 'مخنوقة' : st.utilizationPct >= 85 ? 'على الحافة' : 'تمام',
            st.inputComplete === false ? 'warn' : st.overloaded ? 'err' : st.utilizationPct >= 85 ? 'warn' : 'ok') +
          '<button type="button" class="qp-btn qp-sm qp-danger" data-n10-act="station-remove" data-id="' + esc(st.name) + '">شيل</button>');
      })) + (bottle.suggestion ? '<div class="qp-note qp-info">' + esc(bottle.suggestion.text) + '</div>' : '')
      : '<div class="qp-empty">' + esc(bottle.note) + '</div>') +
      '<p class="qp-small">' + esc(bottle.note) + '</p>');

    /* 9 إحاطة */
    h += card('brief', '٩ · إحاطة مالك صوتية وموافقات سريعة', 'ملخص محسوب من بياناتك يتقرأ بصوت الجهاز لو المتصفح داعم، وموافقات اعتماد/رفض موثقة محليًا.',
      '<div class="qp-note qp-info">' + esc(brief.text) + '</div>' +
      '<div class="qp-row"><button type="button" class="qp-btn qp-primary" data-n10-act="brief-speak">اسمع الإحاطة</button>' +
      '<button type="button" class="qp-btn" data-n10-act="approvals-generate">ولّد موافقات من التسرب/الصلاحية/الكاش</button></div>' +
      '<div class="qp-form">' + field('موافقة يدوية: العنوان', 'n10AprTitle') +
      field('التفاصيل', 'n10AprDetail') + field('المبلغ (ج)', 'n10AprAmount', 'type="number" min="0" inputmode="decimal"') +
      '</div><button type="button" class="qp-btn qp-navy" data-n10-act="approval-add">ضيف للموافقات</button>' +
      (approvals.length ? listItems(approvals.map(function (a) {
        return item(a.title + (a.amount != null ? ' — ' + money(a.amount) + ' ج' : ''), a.detail || a.kind,
          '<button type="button" class="qp-btn qp-sm qp-primary" data-n10-act="approval-decide" data-decision="approved" data-id="' + esc(a.id) + '">اعتماد</button>' +
          '<button type="button" class="qp-btn qp-sm qp-danger" data-n10-act="approval-decide" data-decision="rejected" data-id="' + esc(a.id) + '">رفض</button>');
      })) : '<div class="qp-empty">مفيش موافقات معلقة.</div>') +
      '<p class="qp-small">الاعتماد هنا توثيق قرار (مين وإمتى) — التنفيذ من شاشة الشراء/المخزون الأصلية، ومفيش حاجة بتتنفذ تلقائيًا.</p>');

    /* 10 دمج */
    var mergeInner = '<p class="qp-small">الصق 3 نسخ JSON لنفس السجل: الأساس قبل الانفصال، نسختك المحلية، والنسخة التانية. ' +
      'الكميات بتندمج بالدلتا، الفلوس والنصوص المتعارضة بتقف لقرارك. المثال اللي تحت توضيحي موسوم — امسحه وحط بياناتك.</p>' +
      '<div class="qp-form n10-merge-form">' +
      '<label class="qp-field"><span>base (الأساس)</span><textarea class="qp-textarea qp-mono" id="n10MergeBase">' +
      esc('{"id":"IT-1","name":"سكر","stock":100,"price":50,"status":"active"}') + '</textarea></label>' +
      '<label class="qp-field"><span>local (نسختك)</span><textarea class="qp-textarea qp-mono" id="n10MergeLocal">' +
      esc('{"id":"IT-1","name":"سكر","stock":92,"price":55,"status":"active"}') + '</textarea></label>' +
      '<label class="qp-field"><span>remote (النسخة التانية)</span><textarea class="qp-textarea qp-mono" id="n10MergeRemote">' +
      esc('{"id":"IT-1","name":"سكر ناعم","stock":97,"price":52,"status":"active"}') + '</textarea></label></div>' +
      '<button type="button" class="qp-btn qp-primary" data-n10-act="merge-run">ادمج وحلّل التعارض</button>';
    if (lastMerge) {
      mergeInner += '<div class="qp-note ' + (lastMerge.clean ? 'qp-ok' : 'qp-warn') + '">' + esc(lastMerge.note) +
        '<br>اتحل تلقائيًا: ' + lastMerge.stats.autoResolved + ' · تعارض محتاج قرار: ' + lastMerge.stats.conflicts + '</div>';
      if (lastMerge.autoResolved.length) mergeInner += '<ul class="qp-bullets">' + lastMerge.autoResolved.map(function (a) {
        return '<li><b>' + esc(a.path) + '</b> — ' + esc(a.rule) + '</li>'; }).join('') + '</ul>';
      if (lastMerge.conflicts.length) mergeInner += listItems(lastMerge.conflicts.map(function (c) {
        return item(c.path, c.reason + ' · أساس: ' + JSON.stringify(c.base) + ' · محلي: ' +
          JSON.stringify(c.local) + ' · تاني: ' + JSON.stringify(c.remote),
          badge(mergeChoices[c.path] ? 'اخترت ' + mergeChoices[c.path] : 'محتاج قرار', mergeChoices[c.path] ? 'ok' : 'err') +
          '<button type="button" class="qp-btn qp-sm" data-n10-act="merge-choose" data-choice="local" data-id="' + esc(c.path) + '">خد المحلي</button>' +
          '<button type="button" class="qp-btn qp-sm" data-n10-act="merge-choose" data-choice="remote" data-id="' + esc(c.path) + '">خد التاني</button>');
      })) + '<button type="button" class="qp-btn qp-navy" data-n10-act="merge-apply">طبّق القرارات واحفظ التقرير</button>';
      mergeInner += '<pre class="qp-report" dir="ltr">' + esc(JSON.stringify(lastMerge.merged, null, 2)) + '</pre>';
    }
    h += card('merge', '١٠ · دمج تعارض أوفلاين ذكي', 'دمج ثلاثي بقواعد حقلية وتقرير تعارض — أداة قرار محلية، مش مزامنة حية ومش بتكتب في سيرفر.', mergeInner);

    h += '<p class="qp-small n10-foot">كل الحالة في localStorage على الجهاز ده (qarar.powerNew10.v1). ' +
      'الأرقام التقديرية (توقع كاش، أثر عرض صلاحية، انتظار اختناق) افتراضاتها مكتوبة جنبها — راجعها قبل القرار.</p></div>';
    return h;
  }
  function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
  function rerender() { try { var r = document.querySelector('#n10Root');
      if (r && r.parentNode) { r.parentNode.innerHTML = view(); bind(); } } catch (e) {} }
  function bind() { if (typeof document === 'undefined') return;
    var rootEl = document.querySelector('#n10Root');
    if (!rootEl || rootEl.__n10Bound) return; rootEl.__n10Bound = true;
    rootEl.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest && ev.target.closest('[data-n10-act]');
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute('data-n10-act'), id = btn.getAttribute('data-id'), r = null;
      if (act === 'tab') { uiTab = btn.getAttribute('data-tab') || 'all'; lastMsg = ''; }
      else if (act === 'ack-leak') r = ackLeak(id);
      else if (act === 'cash-opening') r = setSetting('openingCash', val('n10Opening'));
      else if (act === 'cash-done') r = setCashAction(id, 'اتنفذ');
      else if (act === 'rfq-create') r = createRFQ({ item: val('n10RfqItem'), qty: val('n10RfqQty'), targetPrice: val('n10RfqTarget') });
      else if (act === 'rfq-offer') r = addOffer(val('n10OfferRfq'), { supplier: val('n10OfferSupplier'),
        unitPrice: val('n10OfferPrice'), deliveryFee: val('n10OfferFee'), leadDays: val('n10OfferLead'),
        trust: val('n10OfferTrust'), paymentDays: val('n10OfferPay') });
      else if (act === 'rfq-counter') { r = counterOffer(id); if (r.ok) lastCounter = r; }
      else if (act === 'shelf-save') { if (val('n10ShelfMargin')) setSetting('minMarginPct', val('n10ShelfMargin'));
        r = saveShelfCheck({ name: val('n10ShelfName'), shelfPrice: val('n10ShelfPrice'), competitorPrice: val('n10ShelfComp') }); }
      else if (act === 'shelf-resolve') r = resolveShelfCheck(id);
      else if (act === 'route-assign') { r = assignTask({ title: val('n10TaskTitle'),
          skills: val('n10TaskSkill') ? [val('n10TaskSkill')] : [], branch: val('n10TaskBranch') });
        if (r.ok) lastMsg = r.routing.explanation + ' ' + r.note; }
      else if (act === 'count-save') r = saveCount({ name: val('n10CountName'), expected: val('n10CountExpected'),
        counted: val('n10CountCounted'), soldQty: val('n10CountSold'),
        deductedQty: val('n10CountDeducted'), returnsQty: val('n10CountReturns') });
      else if (act === 'shrink-review') r = reviewShrink(id, 'لسه بنراجع');
      else if (act === 'expiry-plan') { var p = (lastExpiry ? lastExpiry.plans : []).filter(function (x) {
          return x.name === btn.getAttribute('data-name'); })[0];
        r = p ? saveExpiryPlan(p) : err('الخطة مش موجودة — حدّث الشاشة'); }
      else if (act === 'station-save') r = saveStation({ name: val('n10StationName'),
        capacityPerHour: val('n10StationCap'), demandPerHour: val('n10StationDemand'),
        staff: val('n10StationStaff'), queue: val('n10StationQueue') });
      else if (act === 'station-remove') r = removeStation(id);
      else if (act === 'brief-speak') { r = speakBrief(); lastMsg = r.msg; rerender(); return; }
      else if (act === 'approvals-generate') { r = generateApprovals();
        if (r.ok) lastMsg = 'اتولد ' + r.created.length + ' موافقة جديدة، المعلّق دلوقتي ' + r.pending + '. ' + r.note; }
      else if (act === 'approval-add') r = addApproval({ title: val('n10AprTitle'),
        detail: val('n10AprDetail'), amount: val('n10AprAmount') });
      else if (act === 'approval-decide') r = decideApproval(id, btn.getAttribute('data-decision'));
      else if (act === 'merge-run') { try {
          lastMerge = merge3(JSON.parse(val('n10MergeBase')), JSON.parse(val('n10MergeLocal')),
            JSON.parse(val('n10MergeRemote'))); mergeChoices = {}; r = { ok: true };
          lastMsg = lastMerge.note;
        } catch (e) { r = err('JSON غير سليم في واحدة من النسخ الثلاث — راجع الأقواس والفواصل'); } }
      else if (act === 'merge-choose') { mergeChoices[id] = btn.getAttribute('data-choice');
        lastMsg = 'اخترت ' + mergeChoices[id] + ' للحقل ' + id + ' — كمّل باقي التعارضات وبعدين طبّق.'; }
      else if (act === 'merge-apply') { if (!lastMerge) r = err('شغّل الدمج الأول');
        else { var resolved = resolveMerge(lastMerge, mergeChoices);
          if (resolved.ok) { saveMergeRun(lastMerge); lastMerge.merged = resolved.merged;
            lastMerge.conflicts = []; lastMerge.clean = true; }
          r = resolved; lastMsg = resolved.note; } }
      if (r && act !== 'route-assign' && act !== 'approvals-generate' && act !== 'merge-run' && act !== 'merge-choose')
        lastMsg = r.ok ? (r.note || r.msg || 'اتسجل محليًا ✓') : (r.msg || 'حصلت مشكلة');
      else if (r && !r.ok) lastMsg = r.msg || 'حصلت مشكلة';
      rerender();
    });
  }
  function render() { if (typeof document !== 'undefined') setTimeout(bind, 0); return view(); }
  /* تبديل حساب: تصفير كل حالة الذاكرة فورًا (المخزن اتبدّل قبل الحدث، فأي
     قراءة هنا من حساب B وأي كتابة ممنوعة أثناء التصفير) — نتيجة الدمج
     بتترسم JSON كاملًا واختياراتها وخطط الصلاحية وجولة التفاوض كلها خطط
     الحساب السابق. الشاشة المفتوحة بتتمسح مدخلاتها (JSON الدمج الملصق
     ومسودات الفورم) ثم يُعاد رسمها من B؛ إعادة الرسم بتحسب lastExpiry من
     بيانات B نفسها لزر «احفظ الخطة»، ولو فشل الرسم تتفرّغ الشاشة بدل عرض
     محتوى A تحت B. نطق إحاطة A الشغال بيقف كمان. */
  function resetAccountMemory() {
    uiTab = 'all'; lastMsg = '';
    lastMerge = null; mergeChoices = {}; lastExpiry = null; lastCounter = null;
    try {
      var synth = (root && root.speechSynthesis) ||
        (typeof speechSynthesis !== 'undefined' ? speechSynthesis : null);
      if (synth && synth.cancel) synth.cancel();
    } catch (e) {}
    if (typeof document !== 'undefined') {
      var rootEl = null;
      try { rootEl = document.querySelector('#n10Root'); } catch (e) {}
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
  function accountMemory() {
    return { uiTab: uiTab, lastMsg: lastMsg, lastMerge: lastMerge,
      mergeChoices: mergeChoices, lastExpiry: lastExpiry, lastCounter: lastCounter };
  }
  function summary(opts) { opts = opts || {};
    var s = load();
    return { features: FEATURES.length, screen: 'power-new10',
      pendingApprovals: s.approvals.filter(function (a) { return a.status === 'pending'; }).length,
      openRFQs: s.rfqs.filter(function (r) { return r.status === 'مفتوح'; }).length,
      shelfOpen: s.shelfChecks.filter(function (c) { return !c.resolvedAt; }).length,
      assignments: s.assignments.length, counts: s.counts.length,
      expiryPlans: s.expiryPlans.length, stations: s.stations.length, merges: s.merges.length };
  }
  var registered = false;
  function register() { if (registered) return true;
    try { if (root.QShell && root.QShell.registerScreen) {
        root.QShell.registerScreen('power-new10', { label: '10 ميزات جديدة', group: 'أدوات', icon: 'hub', render: render });
        registered = true; } } catch (e) {}
    return registered;
  }
  var api = { FEATURES: FEATURES, KEY: KEY,
    profitLeak: profitLeak, ackLeak: ackLeak,
    cashPilot: cashPilot, setCashAction: setCashAction, setSetting: setSetting,
    createRFQ: createRFQ, addOffer: addOffer, evaluateRFQ: evaluateRFQ, counterOffer: counterOffer,
    listRFQs: listRFQs, closeRFQ: closeRFQ,
    shelfGuard: shelfGuard, saveShelfCheck: saveShelfCheck, resolveShelfCheck: resolveShelfCheck,
    staffPool: staffPool, routeTask: routeTask, assignTask: assignTask,
    shrinkDetect: shrinkDetect, saveCount: saveCount, reviewShrink: reviewShrink,
    expiryRescue: expiryRescue, saveExpiryPlan: saveExpiryPlan,
    bottleneck: bottleneck, saveStation: saveStation, removeStation: removeStation,
    ownerBrief: ownerBrief, speakBrief: speakBrief, addApproval: addApproval,
    decideApproval: decideApproval, listApprovals: listApprovals, generateApprovals: generateApprovals,
    merge3: merge3, resolveMerge: resolveMerge, saveMergeRun: saveMergeRun,
    summary: summary, view: view, render: render, bind: bind, register: register,
    _setStorage: _setStorage, _reset: _reset, _load: load,
    _accountMemory: accountMemory, _resetAccountMemory: resetAccountMemory };
  root.QPowerNew10 = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  register();
  if (typeof document !== 'undefined' && document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', register);
})(typeof window !== 'undefined' ? window : globalThis);
