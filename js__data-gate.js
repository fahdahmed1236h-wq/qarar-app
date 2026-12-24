/* QARAR — بوابة كفاية البيانات (QDataGate) — محلية بالكامل، قراءة بس، مفيش كتابة ولا نشر.
   الغرض: حكم واحد مشترك قبل أي طمأنة («محلك متوازن» / «مفيش نفاد» / «مفيش مشاكل»)
   أو توصية شراء/نصيحة: هل البيانات المسجلة كفاية أصلًا للحكم ده؟
   القاعدة الحاكمة: المجهول مش صفر. غياب التكلفة/السعر/المخزون/المبيعات/الكاش
   بيظهر في missing[] بخطوة تالية عربية، ومش بيتحوّل لرقم مخترع ولا لطمأنة.
   العقد:
     QDataGate.evaluate(input?, opts?) → {
       level: 'empty'|'insufficient'|'usable'|'strong', levelAr, levelRank,
       canJudge,        // كفاية للحكم/الطمأنة على البيانات دي (مش إثبات إنها بيانات حقيقية — شوف isDemo)
       canRecommend,    // كفاية لتوصية فعلية (شراء: + كاش مؤكد؛ وبيتقفل مع demo/corrupt)
       missing: [{key, severity:'blocker'|'warn', label, detail, nextStep}],
       headline, detail, nextStep, isDemo, isCorrupt, purpose,
       checks: {items, pricing, stock, sales, cash, supplier}, counts: {...} }
     input: فاضي = QD.load() · أو مستند D {items, orders, suppliers, ...}
            أو مدخلات صريحة {items, salesRows|sales|orders, suppliers, cash, cashConfirmed, cashSource}
     opts: {today|now, recentDays=30, purpose:'general'|'purchase'|'pricing'|'stock'|'quality',
            salesRows, cash, cashConfirmed, cashSource}
     QDataGate.banner(resultOrInput?, opts?) → HTML آمن (كل النصوص escaped) أو '' لو مفيش داعي
     QDataGate.text(result) → نص عربي عادي (لردود advisor/الشات)
     QDataGate.stationsGate(stations) → نفس الشكل + canClaimBalanced (لتوأم الاختناق)
     QDataGate.ledgerGate(rows) → نفس الشكل + canClaimBalanced (لدفتر الحركة؛ rows فيها moves[])
   التحميل (المنسق): بعد js__data.js وقبل brainmath وadvisor وowner-dash وملفات power وstock-pro:
     <script defer src="js__data-gate.js"></script>
   كل مستهلك بيتحقق من وجود QDataGate وبيقع على فحص محلي محافظ لو السكربت لسه ما اتربطش. */
(function (root) {
  'use strict';

  /* ---------- أدوات ---------- */
  function arr(v) { return Array.isArray(v) ? v : []; }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function numStr(v) {
    return String(v).replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 1632); })
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 1776); })
      .replace(/[,٬\s]/g, '');
  }
  /* رقم معروف فعلًا؟ '' وnull وundefined وNaN = مجهول، والصفر المكتوب = صفر معروف */
  function hasNum(v) {
    if (v == null || v === '' || typeof v === 'boolean') return false;
    return isFinite(Number(typeof v === 'string' ? numStr(v) : v));
  }
  function num(v) { return hasNum(v) ? Number(typeof v === 'string' ? numStr(v) : v) : 0; }
  function txt(v) { return String(v == null ? '' : v).trim(); }
  function ratio(part, total) { return total > 0 ? part / total : 0; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function validDay(s) {
    s = txt(s).slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return (d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]) ? s : '';
  }
  function dayNum(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function todayOf(opts) {
    var t = opts && (opts.today || opts.now);
    if (t instanceof Date && isFinite(t.getTime())) {
      return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
    }
    if (validDay(t)) return validDay(t);
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  var CANCELLED = { 'ملغية': 1, 'ملغي': 1, cancelled: 1, canceled: 1 };
  var LEVEL_AR = { empty: 'مفيش بيانات', insufficient: 'بيانات غير كافية للحكم', usable: 'بيانات قابلة للاستخدام بحذر', strong: 'بيانات قوية' };
  var LEVEL_RANK = { empty: 0, insufficient: 1, usable: 2, strong: 3 };

  function missingEntry(key, severity, label, detail, nextStep) {
    return { key: key, severity: severity, label: label, detail: detail || '', nextStep: nextStep || '' };
  }

  /* ---------- قراءة المدخلات ---------- */
  function resolveInput(input, opts) {
    var fromQD = false, D = null;
    if (isObj(opts) && isObj(opts.data)) D = opts.data;
    else if (isObj(opts) && isObj(opts.D)) D = opts.D;
    else if (isObj(input) && isObj(input.data)) D = input.data;
    else if (isObj(input) && isObj(input.D)) D = input.D;
    else if (isObj(input)) D = input;
    if (!D) {
      try { if (root.QD && root.QD.load) { D = root.QD.load() || {}; fromQD = true; } } catch (e) { D = {}; }
      if (!D) D = {};
    }
    return { D: D, fromQD: fromQD };
  }

  function resolveSales(D, opts, fromQD) {
    if (Array.isArray(opts.salesRows)) return opts.salesRows;
    if (Array.isArray(D.salesRows)) return D.salesRows;
    if (Array.isArray(D.sales)) return D.sales;
    /* مستند كامل (من QD.load أو فيه orders) → QD.salesRows بيجمع فواتير الكاشير + الطلبات.
       مدخلات صريحة جزئية {items} بس ما بتسحبش فواتير من بره — اللي اتمرر هو اللي يتحسب. */
    if ((fromQD || Array.isArray(D.orders)) && root.QD && typeof root.QD.salesRows === 'function') {
      try { var r = root.QD.salesRows(D); if (Array.isArray(r)) return r; } catch (e) {}
    }
    return arr(D.orders);
  }

  function resolveCash(D, opts, fromQD) {
    var raw = opts.cash !== undefined ? opts.cash : D.cash;
    var amount = null, known = false, confirmed = false, source = txt(opts.cashSource || D.cashSource);
    if (isObj(raw)) {
      if (hasNum(raw.amount)) { amount = num(raw.amount); known = raw.known !== false; }
      confirmed = raw.confirmed === true;
      if (!source) source = txt(raw.source);
    } else if (hasNum(raw)) {
      amount = num(raw); known = true;
    }
    if (opts.cashKnown === true || D.cashKnown === true) known = known || amount != null;
    if (opts.cashKnown === false) { known = false; confirmed = false; }
    if (opts.cashConfirmed === true || D.cashConfirmed === true) confirmed = true;
    /* مصادر مؤكدة: المستخدم كتبه بنفسه، أو دفتر خزنة بحركات مسجلة. «computed» تقدير مش تأكيد. */
    if (source === 'user' || source === 'ledger' || source === 'confirmed') confirmed = true;
    if (!known && fromQD && root.QCashbox && root.QCashbox.load) {
      try {
        var cb = root.QCashbox.load();
        if (cb && arr(cb.moves).length && root.QCashbox.drawer) {
          amount = num(root.QCashbox.drawer(cb)); known = true; confirmed = true; source = source || 'ledger';
        }
      } catch (e) {}
    }
    if (!known) { amount = null; confirmed = false; }
    return { known: known, confirmed: confirmed, amount: amount, source: source || (known ? 'explicit' : 'none') };
  }

  /* ---------- التقييم الأساسي ---------- */
  function evaluate(input, opts) {
    opts = isObj(opts) ? opts : {};
    var resolved = resolveInput(input, opts);
    var D = resolved.D, fromQD = resolved.fromQD;
    var purpose = txt(opts.purpose || D.purpose) || 'general';
    var recentDays = hasNum(opts.recentDays) && num(opts.recentDays) > 0 ? num(opts.recentDays) : 30;
    var today = todayOf(opts);
    var items = arr(D.items).filter(function (i) { return isObj(i); });
    var suppliers = arr(D.suppliers).filter(function (s) { return isObj(s); });
    var salesAll = resolveSales(D, opts, fromQD).filter(function (r) { return isObj(r) && !CANCELLED[txt(r.status)]; });
    var cash = resolveCash(D, opts, fromQD);
    var isDemo = D.demo === true;
    var isCorrupt = D.corrupt === true;

    /* --- الأصناف: تكلفة/سعر/مخزون/طلب يومي/مورد/مهلة --- */
    var supByKey = {};
    suppliers.forEach(function (s) {
      if (s.id != null && txt(s.id)) supByKey[txt(s.id)] = s;
      if (txt(s.name)) supByKey[txt(s.name)] = s;
    });
    function leadOfItem(it) {
      var direct = [it.lead, it.leadDays, it.deliveryDays, it.leadTimeDays];
      for (var i = 0; i < direct.length; i++) if (hasNum(direct[i]) && num(direct[i]) > 0) return num(direct[i]);
      var links = arr(it.supplierLinks);
      for (var j = 0; j < links.length; j++) {
        if (links[j] && hasNum(links[j].lead) && num(links[j].lead) > 0) return num(links[j].lead);
      }
      var key = txt(it.supplierId || it.supplier || it.supplierName || it.vendor);
      var sp = key ? supByKey[key] : null;
      if (sp) {
        var sv = [sp.lead, sp.leadDays, sp.deliveryDays, sp.leadTimeDays];
        for (var k = 0; k < sv.length; k++) if (hasNum(sv[k]) && num(sv[k]) > 0) return num(sv[k]);
      }
      return null; /* مهلة مجهولة — مش ٧ أيام مخترعة */
    }
    function supplierLinked(it) {
      if (txt(it.supplierId || it.supplier || it.supplierName || it.vendor)) return true;
      return arr(it.supplierLinks).some(function (l) { return l && txt(l.name || l.supplier || l.id); });
    }
    function stockOf(it) {
      var v = it.stock !== undefined ? it.stock : (it.qty !== undefined ? it.qty : it.quantity);
      return hasNum(v) ? num(v) : null; /* صفر مكتوب = معروف، غياب الحقل = مجهول */
    }
    var withCost = 0, withPrice = 0, withBoth = 0, stockKnown = 0, stockZero = 0, stockNegative = 0;
    var demandKnown = 0, linked = 0, withLead = 0;
    items.forEach(function (it) {
      var c = hasNum(it.cost) && num(it.cost) > 0;
      var p = hasNum(it.price) && num(it.price) > 0;
      if (c) withCost++;
      if (p) withPrice++;
      if (c && p) withBoth++;
      var st = stockOf(it);
      if (st != null) { stockKnown++; if (st === 0) stockZero++; if (st < 0) stockNegative++; }
      var daily = it.daily !== undefined ? it.daily : (it.dailySales !== undefined ? it.dailySales : it.salesPerDay);
      if (hasNum(daily) && num(daily) > 0) demandKnown++;
      if (supplierLinked(it)) linked++;
      if (leadOfItem(it) != null) withLead++;
    });
    var nItems = items.length;
    var pricingCov = ratio(withBoth, nItems);
    var stockCov = ratio(stockKnown, nItems);
    var demandCov = ratio(demandKnown, nItems);
    var linkedCov = ratio(linked, nItems);
    var leadCov = ratio(withLead, nItems);

    /* --- المبيعات: حداثة وتاريخ --- */
    var dated = 0, recent = 0, future = 0, firstDate = '', lastDate = '';
    var distinctDays = {}, distinctRecentDays = {};
    salesAll.forEach(function (r) {
      var day = validDay(r.date || r.at || r.createdAt);
      if (!day) return;
      dated++;
      distinctDays[day] = 1;
      if (!firstDate || day < firstDate) firstDate = day;
      if (!lastDate || day > lastDate) lastDate = day;
      var age = dayNum(today) - dayNum(day);
      if (age < 0) future++;
      else if (age < recentDays) { recent++; distinctRecentDays[day] = 1; }
    });
    var lastAge = lastDate ? dayNum(today) - dayNum(lastDate) : null;
    var datedCov = ratio(dated, salesAll.length);
    var distinctCount = Object.keys(distinctDays).length;
    var distinctRecentCount = Object.keys(distinctRecentDays).length;
    var spanDays = firstDate && lastDate ? (dayNum(lastDate) - dayNum(firstDate) + 1) : 0;
    var hasRecentSales = recent > 0 && lastAge != null && lastAge >= 0 && lastAge < recentDays;
    var hasDemandSignal = hasRecentSales || demandCov >= 0.7;

    /* --- النواقص --- */
    var missing = [];
    if (isCorrupt) missing.push(missingEntry('data-corrupt', 'blocker', 'البيانات المسجلة مش مقروءة سليم',
      'المستند الموجود تالف أو غير سليم، فأي حكم عليه هيبقى تخمين.',
      'استعيد نسخة احتياطية سليمة أو راجع شاشة النسخ الاحتياطي قبل أي قرار.'));
    if (isDemo) missing.push(missingEntry('demo-data', 'blocker', 'دي بيانات تجريبية (محل وهمي)',
      'الأرقام دي للتجربة بس ومش أرقام محلك الحقيقي.',
      'امسح البيانات التجريبية وسجّل أصنافك وفواتيرك الحقيقية قبل أي شراء.'));
    if (!nItems) missing.push(missingEntry('items-empty', 'blocker', 'مفيش أصناف مسجلة',
      'من غير أصناف مفيش مخزون ولا تكلفة ولا نفاد يتحكم عليه.',
      'ضيف أصنافك (أو استوردها) بالتكلفة وسعر البيع والكمية الحالية.'));
    else {
      if (withCost < nItems) missing.push(missingEntry('item-cost', pricingCov < 0.7 ? 'blocker' : 'warn',
        'تكلفة ناقصة عند ' + (nItems - withCost) + ' من ' + nItems + ' صنف',
        'الهامش وقيمة المخزون بيتحسبوا على الجزء معروف التكلفة بس.',
        'كمّل تكلفة شراء كل صنف ناقص من شاشة الأصناف.'));
      if (withPrice < nItems) missing.push(missingEntry('item-price', pricingCov < 0.7 ? 'blocker' : 'warn',
        'سعر بيع ناقص عند ' + (nItems - withPrice) + ' من ' + nItems + ' صنف',
        'من غير سعر بيع مفيش هامش ولا حكم تسعير.',
        'حط سعر بيع لكل صنف نشط.'));
      if (stockKnown < nItems) missing.push(missingEntry('stock-unknown', stockCov < 0.8 ? 'blocker' : 'warn',
        'كمية مخزون غير مسجلة عند ' + (nItems - stockKnown) + ' من ' + nItems + ' صنف',
        'الكمية المجهولة مش صفر — ممكن تكون خلصانة وإحنا مش عارفين.',
        'اعمل جرد سريع وسجّل الكمية الحالية لكل صنف (الصفر نفسه معلومة).'));
      if (stockNegative > 0) missing.push(missingEntry('stock-negative', 'blocker',
        stockNegative + ' صنف مخزونه سالب',
        'المخزون السالب بيبوّظ أي حكم نفاد أو توازن.',
        'صلّح الأصناف السالبة بجرد/تسوية بسبب مكتوب.'));
      if (linked < nItems) missing.push(missingEntry('supplier-missing', 'warn',
        (nItems - linked) + ' من ' + nItems + ' صنف من غير مورد مربوط',
        'خطة الشراء مش هتجمع الأصناف دي في طلب مورد.',
        'اربط كل صنف بمورده من شاشة الأصناف.'));
      if (withLead < nItems) missing.push(missingEntry('lead-missing', 'warn',
        'مهلة توريد غير مسجلة عند ' + (nItems - withLead) + ' من ' + nItems + ' صنف',
        'من غير مهلة حقيقية، توقيت إعادة الطلب تقدير مش محسوب.',
        'سجّل مهلة التوريد بالأيام لكل صنف أو مورده.'));
    }
    if (!salesAll.length) missing.push(missingEntry('sales-none', demandCov >= 0.7 && nItems ? 'warn' : 'blocker',
      'مفيش مبيعات مسجلة',
      demandCov >= 0.7 && nItems
        ? 'الحكم الحالي على «بيع/يوم» المُدخل يدويًا بس، من غير فواتير تثبته.'
        : 'من غير مبيعات مفيش معدل طلب، فمفيش حكم نفاد ولا توازن.',
      'سجّل أول فواتير بيع من الكاشير (أو استورد مبيعاتك) وارجع للحكم.'));
    else {
      if (!hasRecentSales && lastAge != null && lastAge >= recentDays) missing.push(missingEntry('sales-stale', 'blocker',
        'آخر بيع مسجل من ' + lastAge + ' يوم (' + lastDate + ')',
        'المبيعات القديمة مش بتمثل طلب النهاردة.',
        'سجّل مبيعات الفترة اللي فاتت لو المحل كان شغال، وبعدين احكم.'));
      if (dated < salesAll.length) missing.push(missingEntry('sales-undated', datedCov < 0.5 ? 'blocker' : 'warn',
        (salesAll.length - dated) + ' من ' + salesAll.length + ' عملية بيع من غير تاريخ سليم',
        'العمليات دي مش داخلة في حساب الحداثة ولا معدل الطلب.',
        'صلّح تاريخ كل عملية بيع ناقصة.'));
      if (future > 0) missing.push(missingEntry('sales-future', 'warn',
        future + ' عملية بيع بتاريخ في المستقبل',
        'تواريخ المستقبل مش بتتحسب مبيعات حديثة.',
        'راجع تواريخ العمليات دي وصلّحها.'));
      if (hasRecentSales && (recent < 10 || distinctRecentCount < 7)) missing.push(missingEntry('sales-thin', 'warn',
        'تاريخ المبيعات الحديث قصير (' + recent + ' عملية في آخر ' + recentDays + ' يوم)',
        'معدل الطلب لسه مش ثابت، فالحكم تقريبي.',
        'كمّل تسجيل المبيعات يوم بيوم؛ الحكم بيقوى مع كل أسبوع فواتير.'));
    }
    if (!cash.known) missing.push(missingEntry('cash-unknown', 'warn', 'الكاش المتاح غير مؤكد',
      'من غير رقم كاش مؤكد، أي خطة شراء ممكن تتجاوز اللي معاك فعلًا.',
      'سجّل حركة خزنة أو اكتب الكاش المتاح للشراء بنفسك وأكّده.'));
    else if (!cash.confirmed) missing.push(missingEntry('cash-unconfirmed', 'warn', 'الكاش محسوب/افتراضي ومش مؤكد',
      'الرقم الحالي تقدير أو قيمة افتراضية، مش تأكيد منك ولا من دفتر الخزنة.',
      'أكّد الكاش المتاح بنفسك قبل اعتماد أي خطة شراء.'));

    /* --- المستوى والحكم --- */
    var coreOk = nItems > 0 && pricingCov >= 0.7 && stockCov >= 0.8 && stockNegative === 0 &&
      hasDemandSignal && (salesAll.length === 0 || datedCov >= 0.5);
    var level;
    if (isCorrupt || (!nItems && !salesAll.length)) level = 'empty';
    else if (!coreOk) level = 'insufficient';
    else if (nItems >= 3 && pricingCov >= 0.9 && stockCov >= 0.95 && recent >= 10 &&
      distinctRecentCount >= 7 && lastAge != null && lastAge <= 7 && cash.confirmed &&
      linkedCov >= 0.7 && leadCov >= 0.7) level = 'strong';
    else level = 'usable';

    var canJudge;
    if (isCorrupt) canJudge = false;
    else if (purpose === 'quality') canJudge = nItems > 0 && salesAll.length > 0 && datedCov >= 0.5;
    else if (purpose === 'pricing') canJudge = nItems > 0 && pricingCov >= 0.7 && hasDemandSignal;
    else if (purpose === 'stock') canJudge = nItems > 0 && stockCov >= 0.8 && stockNegative === 0 && hasDemandSignal;
    else canJudge = coreOk;

    var canRecommend;
    if (!canJudge || isDemo || isCorrupt) canRecommend = false;
    else if (purpose === 'pricing') canRecommend = pricingCov >= 0.8;
    else if (purpose === 'stock' || purpose === 'quality') canRecommend = true;
    else canRecommend = cash.confirmed; /* توصية شراء/عامة من غير كاش مؤكد = مخاطرة مش توصية */

    var blockers = missing.filter(function (m) { return m.severity === 'blocker' && m.key !== 'demo-data'; });
    var headline, detail;
    if (isCorrupt) { headline = 'البيانات مش مقروءة سليم — مفيش حكم دلوقتي'; detail = 'المستند المسجل تالف أو غير سليم. استعيد نسخة سليمة الأول.'; }
    else if (level === 'empty') { headline = 'لسه مفيش بيانات نحكم منها'; detail = 'مفيش أصناف ولا مبيعات مسجلة، فأي كلام عن توازن أو نفاد هيبقى تخمين.'; }
    else if (level === 'insufficient') { headline = 'البيانات الحالية مش كفاية لحكم موثوق'; detail = 'فيه بيانات، بس ناقصها أساسيات — الحكم والطمأنة مقفولين لحد ما تكتمل.'; }
    else if (level === 'usable') { headline = 'البيانات قابلة للحكم بحذر'; detail = 'الأساسيات موجودة، وفيه نواقص مذكورة تحت بتقلل الثقة في أي توصية.'; }
    else { headline = 'البيانات قوية بما يكفي للحكم والتوصية'; detail = 'أصناف ومبيعات حديثة وكاش مؤكد وموردين/مهل مسجلة.'; }
    if (isDemo && !isCorrupt) detail += ' ودي بيانات تجريبية — مش أرقام محلك الحقيقي.';

    var firstBlocker = blockers[0] || missing[0] || null;
    return {
      level: level, levelAr: LEVEL_AR[level], levelRank: LEVEL_RANK[level],
      canJudge: canJudge, canRecommend: canRecommend,
      missing: missing, headline: headline, detail: detail,
      nextStep: firstBlocker ? firstBlocker.nextStep : '',
      isDemo: isDemo, isCorrupt: isCorrupt, purpose: purpose,
      checks: {
        items: { count: nItems, state: nItems ? 'ok' : 'missing' },
        pricing: { total: nItems, withCost: withCost, withPrice: withPrice, withBoth: withBoth, coverage: pricingCov },
        stock: { total: nItems, known: stockKnown, unknown: nItems - stockKnown, zero: stockZero, negative: stockNegative, coverage: stockCov },
        sales: { rows: salesAll.length, datedRows: dated, recentRows: recent, recentDays: recentDays,
          distinctDays: distinctCount, distinctRecentDays: distinctRecentCount, spanDays: spanDays,
          firstDate: firstDate || null, lastDate: lastDate || null, lastAgeDays: lastAge, futureRows: future,
          demandKnownItems: demandKnown, demandCoverage: demandCov },
        cash: cash,
        supplier: { suppliers: suppliers.length, linkedItems: linked, withLeadItems: withLead, totalItems: nItems, linkedCoverage: linkedCov, leadCoverage: leadCov }
      },
      counts: { items: nItems, salesRows: salesAll.length, recentSalesRows: recent, suppliers: suppliers.length }
    };
  }

  /* ---------- بوابات مدخلات صريحة (خط إنتاج / دفتر حركة) ---------- */
  function gateResult(level, canJudge, canClaim, missing, headline, detail, checks) {
    return { level: level, levelAr: LEVEL_AR[level], levelRank: LEVEL_RANK[level],
      canJudge: canJudge, canRecommend: canJudge && canClaim, canClaimBalanced: canClaim,
      missing: missing, headline: headline, detail: detail,
      nextStep: missing.length ? missing[0].nextStep : '',
      isDemo: false, isCorrupt: false, purpose: 'explicit', checks: checks || {}, counts: {} };
  }

  /* محطات: الطاقة والطلب لازم يكونوا معروفين فعلًا. طلب مجهول مش صفر،
     ومحطة ناقصة واحدة بتقفل ادعاء «الخط متوازن» على الخط كله. */
  function stationsGate(stations) {
    var list = arr(stations).filter(function (s) { return isObj(s); });
    var valid = 0, incomplete = 0;
    list.forEach(function (s) {
      var cap = s.capacityPerHour !== undefined ? s.capacityPerHour : s.capacity;
      var dem = s.demandPerHour !== undefined ? s.demandPerHour : s.demand;
      if (hasNum(cap) && num(cap) > 0 && hasNum(dem) && num(dem) >= 0) valid++;
      else incomplete++;
    });
    var missing = [];
    if (!list.length) missing.push(missingEntry('stations-empty', 'blocker', 'مفيش محطات/خطوط مدخلة',
      'من غير طاقة وطلب لكل محطة مفيش حكم اختناق ولا توازن.',
      'سجّل كل محطة: الطاقة/ساعة والطلب/ساعة (والعمال والطابور لو معروفين).'));
    else if (incomplete > 0) missing.push(missingEntry('stations-incomplete', 'blocker',
      incomplete + ' من ' + list.length + ' محطة ناقصها طاقة أو طلب معروف',
      'الطلب أو الطاقة المجهولين مش صفر — المحطة الناقصة ممكن تكون هي الاختناق.',
      'كمّل الطاقة/ساعة والطلب/ساعة لكل محطة قبل حكم التوازن.'));
    var canClaim = valid > 0 && incomplete === 0;
    var level = !list.length ? 'empty' : (!canClaim ? 'insufficient' : (valid >= 3 ? 'strong' : 'usable'));
    return gateResult(level, valid > 0, canClaim, missing,
      canClaim ? 'مدخلات المحطات كاملة للحكم على الاختناق' : 'مدخلات الخط مش كفاية لحكم التوازن',
      canClaim ? 'الحكم على المحطات المدخلة بس (' + valid + ' محطة كاملة).'
        : 'أي كلام عن «الخط متوازن» دلوقتي هيبقى من غير مدخلات كاملة.',
      { stations: { total: list.length, valid: valid, incomplete: incomplete } });
  }

  /* دفتر حركة: التوازن معادلة على حركات مسجلة. أصناف من غير أي حركة
     «متوازنة» شكليًا بس — ده مش تحقق، فالادعاء مقفول. */
  function ledgerGate(rows) {
    var list = arr(rows).filter(function (r) { return isObj(r); });
    var moves = 0, movedRows = 0;
    list.forEach(function (r) {
      var n = Array.isArray(r.moves) ? r.moves.length
        : (hasNum(r.movesCount) ? num(r.movesCount) : (hasNum(r.moveCount) ? num(r.moveCount) : 0));
      moves += n;
      if (n > 0) movedRows++;
    });
    var missing = [];
    if (!list.length) missing.push(missingEntry('ledger-no-items', 'blocker', 'مفيش أصناف في الدفتر',
      'من غير أصناف مفيش دفتر يتوازن أصلًا.',
      'ضيف أصنافك الأول من شاشة المخزون.'));
    else if (!moves) missing.push(missingEntry('ledger-no-moves', 'blocker', 'مفيش حركات مسجلة في الفترة',
      'رصيد أول = رصيد آخر شكليًا لأن مفيش حركة اتسجلت — ده مش إثبات توازن.',
      'سجّل البيع والاستلام والجرد، وبعدها الدفتر يتحقق منه فعلًا.'));
    var canClaim = list.length > 0 && moves > 0;
    var level = !list.length ? 'empty' : (!canClaim ? 'insufficient' : 'usable');
    return gateResult(level, canClaim, canClaim, missing,
      canClaim ? 'فيه حركات مسجلة يتحقق منها توازن الدفتر' : 'توازن الدفتر مش متحقق منه لسه',
      canClaim ? moves + ' حركة مسجلة على ' + movedRows + ' صنف في الفترة.'
        : 'ممنوع نقول «كل الأصناف متوازنة» من غير أصناف وحركات مسجلة.',
      { ledger: { rows: list.length, moves: moves, movedRows: movedRows } });
  }

  /* ---------- عرض آمن ---------- */
  function isResult(v) { return isObj(v) && typeof v.level === 'string' && Array.isArray(v.missing) && 'canJudge' in v; }

  function text(result) {
    var r = isResult(result) ? result : evaluate(result);
    var lines = [r.headline + ' — ' + r.detail];
    r.missing.slice(0, 4).forEach(function (m) {
      lines.push('• ' + m.label + (m.nextStep ? ' ← ' + m.nextStep : ''));
    });
    if (r.missing.length > 4) lines.push('• و' + (r.missing.length - 4) + ' نقص تاني مذكور في شاشة البيانات.');
    return lines.join('\n');
  }

  /* بانر HTML: كل قيمة جاية من بره (عنوان/تفاصيل/نواقص) بتتهرب قبل الدمج.
     بيظهر عند empty/insufficient أو وجود blocker أو نواقص في usable؛
     strong السليم بيرجع '' إلا لو opts.always. */
  function banner(resultOrInput, opts) {
    opts = isObj(opts) ? opts : {};
    var r = isResult(resultOrInput) ? resultOrInput : evaluate(resultOrInput, opts);
    var hasBlocker = r.missing.some(function (m) { return m.severity === 'blocker'; });
    var show = opts.always === true || r.level === 'empty' || r.level === 'insufficient' ||
      hasBlocker || (r.level === 'usable' && r.missing.length > 0);
    if (!show) return '';
    var tone = (r.level === 'empty' || r.level === 'insufficient' || hasBlocker)
      ? 'border-color:rgba(220,120,90,.55);background:rgba(220,120,90,.08)'
      : 'border-color:rgba(216,183,120,.55);background:rgba(216,183,120,.08)';
    var max = hasNum(opts.maxMissing) ? Math.max(0, num(opts.maxMissing)) : 4;
    var itemsHtml = r.missing.slice(0, max).map(function (m) {
      return '<li style="margin:2px 0"><b>' + esc(m.label) + '</b>' +
        (m.nextStep ? ' <span style="opacity:.85">← ' + esc(m.nextStep) + '</span>' : '') + '</li>';
    }).join('');
    if (r.missing.length > max) itemsHtml += '<li style="margin:2px 0">و' + (r.missing.length - max) + ' نقص تاني.</li>';
    return '<div class="q-data-gate" data-level="' + esc(r.level) + '" role="' +
      (r.level === 'usable' && !hasBlocker ? 'status' : 'alert') + '" dir="rtl" style="border:1px solid;' + tone +
      ';border-radius:12px;padding:12px 14px;margin:0 0 14px;line-height:1.9;font-size:13px">' +
      '<b>' + esc(opts.title || r.headline) + '</b>' +
      '<div style="opacity:.9">' + esc(opts.detail || r.detail) + '</div>' +
      (itemsHtml ? '<ul style="margin:6px 0 0;padding-inline-start:18px">' + itemsHtml + '</ul>' : '') +
      '</div>';
  }

  /* طمأنة مشروطة: النص المطمئن ما يطلعش إلا لو البوابة سامحة بالحكم */
  function reassurance(result, okText, blockedText) {
    var r = isResult(result) ? result : evaluate(result);
    if (r.canJudge && !r.isDemo && !r.isCorrupt) return okText;
    return blockedText || ('مش قادر أحكم لسه: ' + r.headline + (r.nextStep ? ' — ' + r.nextStep : ''));
  }

  var api = { evaluate: evaluate, banner: banner, text: text, reassurance: reassurance,
    stationsGate: stationsGate, ledgerGate: ledgerGate, esc: esc, version: 1 };
  root.QDataGate = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
