/* QARAR — محرك قرار الشراء للمحل: حتمي، من بيانات المحل نفسها، بقيود كاش/صلاحية/مساحة.
   كل قرار راجع بسبب مكتوب وأرقام مدخلاته — مفيش توفير وهمي. */
(function () {
  'use strict';
  function num(n, d) { var v = Number(n); return isFinite(v) ? v : (d || 0); }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : 0; }
  function sd(a) { var m = mean(a); return a.length ? Math.sqrt(mean(a.map(function (x) { return (x - m) * (x - m); }))) : 0; }
  function round2(v) { return Math.round(num(v) * 100) / 100; }
  function median(a) {
    if (!a.length) return 0;
    var b = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(b.length / 2);
    return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2;
  }
  /* توزيع طبيعي تقريبي لحساب المبيعات/النقص المتوقع مع عدم اليقين، مش رقم نقطة بس */
  function normPdf(x) { return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI); }
  function normCdf(x) {
    var t = 1 / (1 + 0.2316419 * Math.abs(x));
    var poly = t * (0.319381530 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
    var c = 1 - normPdf(x) * poly;
    return x >= 0 ? c : 1 - c;
  }
  /* E[min(K,D)] و E[(D-K)+] لطلب D~N(mu,sigma) — مقصوصة لحدود منطقية */
  function expectedMin(K, mu, sigma) {
    K = Math.max(0, num(K)); mu = Math.max(0, num(mu)); sigma = Math.max(0, num(sigma));
    if (K <= 0) return 0;
    if (sigma <= 1e-9) return Math.min(K, mu);
    var alpha = (K - mu) / sigma;
    return clamp(mu - sigma * normPdf(alpha) + (K - mu) * (1 - normCdf(alpha)), 0, K);
  }
  function expectedShortfall(stock, mu, sigma) {
    stock = Math.max(0, num(stock)); mu = Math.max(0, num(mu)); sigma = Math.max(0, num(sigma));
    if (sigma <= 1e-9) return Math.max(0, mu - stock);
    var alpha = (stock - mu) / sigma;
    return Math.max(0, sigma * normPdf(alpha) - (stock - mu) * (1 - normCdf(alpha)));
  }

  /* كمية جاية في أوامر شراء مفتوحة (on-order): بتتخصم من الاحتياج عشان
     المحرك ما يوصيش بشراء مكرر. غيابها = صفر = السلوك القديم بالحرف. */
  function onOrderOf(it) {
    if (!it) return 0;
    var v = it.onOrder != null ? it.onOrder
      : it.onOrderQty != null ? it.onOrderQty
      : it.incomingQty != null ? it.incomingQty
      : it.openOrderQty != null ? it.openOrderQty : 0;
    return Math.max(0, num(v));
  }
  function onOrderBit(onOrder, need) {
    if (!(onOrder > 0)) return '';
    return 'فيه ' + (Math.round(onOrder * 10) / 10) + ' وحدة جاية في أوامر شراء مفتوحة — اتخصمت من الاحتياج عشان ما تشتريش مكرر' +
      (need > 0 ? '' : '، وهي مغطية الاحتياج الحالي فمفيش شراء جديد');
  }

  /* ---------- مصدر كل رقم: مدة توريد/معدل بيع/بيانات ناقصة بالاسم ----------
     a15: صنف الكاشير daily المخزنة 0 وlead غير موجودة، والمورد وdailyCalc/
     leadCalc (من QD.metrics) ما كانوش بيوصلوا المحرك — فكل صنف يبان
     «محتاج بيانات» وكمية «—» رغم مبيعات مسجلة. القاعدة هنا:
     مدة التوريد = صنف ← leadCalc ← مورد (بالاسم/المعرف/رابط المورد) ←
     افتراضي معلّم بمصدره (مش «اختار مورد» ولا رقم صامت). الناقص الحقيقي
     بس هو اللي يتسمى، ومعاه خطوة إدخاله. */
  function hasNum(v) { return v != null && v !== '' && isFinite(Number(v)); }
  function supplierLeadOf(it, opts) {
    opts = opts || {};
    if (hasNum(it.supplierLead)) return { lead: Math.max(0, num(it.supplierLead)), name: it.supplierName || it.supplier || null };
    if (it.supplier && typeof it.supplier === 'object' && hasNum(it.supplier.lead))
      return { lead: Math.max(0, num(it.supplier.lead)), name: it.supplier.name || null };
    var links = Array.isArray(it.supplierLinks) ? it.supplierLinks : [];
    var link = null;
    links.forEach(function (l) { if (l && hasNum(l.lead) && (!link || l.primary)) link = l; });
    if (link) return { lead: Math.max(0, num(link.lead)), name: link.name || null };
    var sups = opts.suppliers || it.suppliers || null;
    var keys = [it.supplierId, it.supplier, it.vendorId, it.vendor]
      .filter(function (k) { return k != null && typeof k !== 'object' && String(k).trim() !== ''; })
      .map(function (k) { return String(k).trim(); });
    if (sups && keys.length) {
      var list = Array.isArray(sups) ? sups : Object.keys(sups).map(function (k) { return sups[k]; });
      for (var i = 0; i < list.length; i++) {
        var sp = list[i];
        if (!sp || !hasNum(sp.lead)) continue;
        if (keys.indexOf(String(sp.id)) > -1 || keys.indexOf(String(sp.name)) > -1)
          return { lead: Math.max(0, num(sp.lead)), name: sp.name || keys[0] };
      }
    }
    return null;
  }
  function resolveLead(it, opts) {
    it = it || {}; opts = opts || {};
    var own = it.lead != null ? it.lead : it.leadDays != null ? it.leadDays : it.deliveryDays;
    if (hasNum(own)) return { lead: Math.max(0, num(own)), source: 'item', isDefault: false,
      label: 'من الصنف نفسه' };
    if (hasNum(it.leadCalc)) return { lead: Math.max(0, num(it.leadCalc)), source: 'leadCalc',
      isDefault: false, label: it.leadSource || 'محسوبة من الصنف/المورد (QD.metrics)' };
    var sup = supplierLeadOf(it, opts);
    if (sup) return { lead: sup.lead, source: 'supplier', isDefault: false,
      label: 'من المورد' + (sup.name ? ' «' + sup.name + '»' : '') };
    if (opts.allowDefault === false) return { lead: null, source: 'missing', isDefault: false,
      label: 'مدة التوريد ناقصة — سجّلها على الصنف أو مورده من شاشة المخزون/الموردين' };
    var def = hasNum(opts.defaultLead) ? Math.max(0, num(opts.defaultLead)) : 7;
    return { lead: def, source: 'default', isDefault: true,
      label: 'افتراضي معلّم ' + def + ' يوم (مفيش مدة على الصنف ولا المورد) — سجّل مدة المورد من شاشة الموردين لتصحيحها' };
  }
  function resolveDaily(it) {
    it = it || {};
    var seriesSum = Array.isArray(it.series)
      ? it.series.reduce(function (a, x) { return a + Math.max(0, num(x)); }, 0) : 0;
    if (seriesSum > 0) return { daily: null, source: 'series', label: 'من سلسلة مبيعات مسجلة' };
    if (hasNum(it.dailyCalc) && num(it.dailyCalc) > 0)
      return { daily: num(it.dailyCalc), source: 'dailyCalc',
        label: 'من مبيعات آخر 30 يوم ÷ 30 (dailyCalc)' };
    var sold30 = it.sold30 != null ? it.sold30 : it.sales30 != null ? it.sales30 : it.sold;
    if (hasNum(sold30) && num(sold30) > 0)
      return { daily: num(sold30) / 30, source: 'sold30', label: 'مبيعات 30 يوم (' + num(sold30) + ') ÷ 30' };
    if (hasNum(it.daily) && num(it.daily) > 0)
      return { daily: num(it.daily), source: 'item', label: 'معدل بيع/يوم مسجل على الصنف' };
    return { daily: 0, source: 'missing',
      label: 'مفيش مبيعات مسجلة ولا معدل بيع — سجّل فاتورة بيع أو معدل بيع/يوم على الصنف' };
  }
  /* الناقص بالاسم وخطوة إدخاله — الافتراضي المعلّم افتراض مش «ناقص»،
     وسعر البيع الناقص بيقفل حكم الربح مش حساب الكمية. */
  function missingData(it, opts) {
    it = it || {}; opts = opts || {};
    var missing = [], assumptions = [];
    var lead = resolveLead(it, opts);
    if (lead.lead == null) missing.push({ key: 'lead', label: 'مدة التوريد', blocks: 'qty',
      step: 'سجّل مدة التوريد على الصنف أو مورده من شاشة المخزون/الموردين' });
    else if (lead.isDefault) assumptions.push({ key: 'lead', label: lead.label });
    var daily = resolveDaily(it);
    if (!(daily.daily > 0) && daily.source !== 'series')
      missing.push({ key: 'sales', label: 'مبيعات آخر 30 يوم أو معدل بيع/يوم', blocks: 'qty',
        step: 'سجّل فواتير بيع للصنف أو اكتب معدل بيع/يوم على الصنف من شاشة المخزون' });
    if (!(num(it.cost) > 0)) missing.push({ key: 'cost', label: 'تكلفة الشراء', blocks: 'qty',
      step: 'اكتب تكلفة شراء الوحدة على الصنف من شاشة المخزون' });
    if (!(num(it.price) > 0)) missing.push({ key: 'price', label: 'سعر البيع', blocks: 'margin',
      step: 'اكتب سعر بيع الوحدة على الصنف — الكمية تتحسب، حكم الربح لأ' });
    if (it.stock == null || it.stock === '' || !isFinite(Number(it.stock)))
      missing.push({ key: 'stock', label: 'المخزون الحالي', blocks: 'qty',
        step: 'اكتب رصيد الصنف الحالي من شاشة المخزون/الجرد' });
    return { missing: missing, assumptions: assumptions, lead: lead, daily: daily,
      canComputeQty: !missing.some(function (m) { return m.blocks === 'qty'; }),
      text: missing.length
        ? 'محتاج بيانات: ' + missing.map(function (m) { return m.label; }).join('، ') +
          ' — ' + missing.map(function (m) { return m.step; }).join('؛ ')
        : 'البيانات كافية لحساب كمية' + (assumptions.length ? ' (بافتراض معلّم: ' +
          assumptions.map(function (a) { return a.label; }).join('؛ ') + ')' : '') };
  }
  /* حاسبة إعادة الطلب المثبتة (نفس أرقام واجهة المخزون، مصدر واحد):
     نقطة = daily×lead + 7×daily · احتياج = ceil(daily×(lead+14)) − مخزون − وارد
     سقف صلاحية = floor(daily×أيام الصلاحية) − مخزون − وارد · سقف كاش = floor(كاش÷تكلفة)
     المقترح = أصغرهم (≥0) والقيد الرابط بيتسمى. مثال ذهبي: مخزون2، بيع60/30،
     توريد3، صلاحية10، كاش500، تكلفة10 ← نقطة20، مقترح18، تكلفة180، متبقي320. */
  function reorderCalc(input) {
    input = input || {};
    var stock = Math.max(0, num(input.stock)), onOrder = onOrderOf(input);
    var dailyInfo = resolveDaily(input);
    var daily = dailyInfo.source === 'series'
      ? (Array.isArray(input.series) && input.series.length
        ? input.series.reduce(function (a, x) { return a + Math.max(0, num(x)); }, 0) / input.series.length : 0)
      : dailyInfo.daily;
    var leadInfo = resolveLead(input, input);
    var lead = leadInfo.lead == null ? 0 : leadInfo.lead;
    var expiry = hasNum(input.expiryDays) ? Math.max(0, num(input.expiryDays))
      : hasNum(input.expiryDaysCalc) ? Math.max(0, num(input.expiryDaysCalc))
      : typeof input.expiry === 'number' ? Math.max(0, input.expiry) : null;
    var cost = Math.max(0, num(input.cost));
    var cash = input.cash == null ? null : Math.max(0, num(input.cash));
    var diag = missingData(Object.assign({}, input, { daily: daily }), input);
    var rop = daily * lead + 7 * daily;
    var needBeforeCaps = Math.max(0, Math.ceil(daily * (lead + 14)) - stock - onOrder);
    var expiryCap = expiry == null ? null : Math.max(0, Math.floor(daily * expiry) - stock - onOrder);
    var budgetCap = (cash == null || !(cost > 0)) ? null : Math.floor(cash / cost);
    var caps = [{ key: 'need', label: 'الاحتياج نفسه', qty: needBeforeCaps }];
    if (expiryCap != null) caps.push({ key: 'expiry', label: 'سقف الصلاحية (' + expiry + ' يوم)', qty: expiryCap });
    if (budgetCap != null) caps.push({ key: 'cash', label: 'سقف الكاش', qty: budgetCap });
    var binding = caps.slice().sort(function (a, b) { return a.qty - b.qty; })[0];
    var suggested = diag.canComputeQty ? Math.max(0, binding.qty) : null;
    var spend = suggested == null ? null : round2(suggested * cost);
    var ropFormula = 'نقطة إعادة الطلب ' + (Math.round(rop * 100) / 100) + ' = معدل ' +
      (Math.round(daily * 100) / 100) + '/يوم × توريد ' + lead + ' يوم (' +
      (Math.round(daily * lead * 100) / 100) + ') + أمان 7 أيام (' +
      (Math.round(7 * daily * 100) / 100) + ') — أمان ثابت بالأيام في الحاسبة دي، ' +
      'مش الأمان الإحصائي Z·σ·√L بتاع جدول EOQ/ROP';
    var needFormula = 'الاحتياج قبل السقوف ' + needBeforeCaps + ' = معدل ' +
      (Math.round(daily * 100) / 100) + '/يوم × (توريد ' + lead + ' + أفق مراجعة 14 يوم) − مخزون ' +
      stock + ' − وارد/محجوز ' + onOrder;
    return { daily: round2(daily * 100) / 100, dailySource: dailyInfo.label,
      safetyDays: 7, reviewDays: 14, leadDemand: Math.round(daily * lead * 100) / 100,
      safetyStock: Math.round(7 * daily * 100) / 100,
      ropFormula: ropFormula, needFormula: needFormula,
      lead: leadInfo.lead, leadSource: leadInfo.label, leadIsDefault: leadInfo.isDefault,
      stock: stock, onOrder: onOrder, coverDays: daily > 0 ? Math.round(stock / daily * 10) / 10 : null,
      reorderPoint: Math.round(rop * 100) / 100, needBeforeCaps: needBeforeCaps,
      expiryDays: expiry, expiryCap: expiryCap, budgetCap: budgetCap,
      suggestedQty: suggested, binding: binding.key, bindingLabel: binding.label,
      spend: spend, cashLeft: (cash == null || spend == null) ? null : round2(cash - spend),
      missing: diag.missing, assumptions: diag.assumptions, canComputeQty: diag.canComputeQty,
      text: suggested == null ? diag.text
        : 'اشتري ' + suggested + ' وحدة بـ' + spend + ' ج' +
          (cash != null ? ' ويتبقى ' + round2(cash - spend) + ' ج كاش' : '') +
          ' — القيد الرابط: ' + binding.label + ' · ' + ropFormula +
          ' · ' + needFormula +
          ' · مدة التوريد ' + lead + ' يوم (' + leadInfo.label + ') · معدل البيع ' +
          (Math.round(daily * 100) / 100) + '/يوم (' + dailyInfo.label + ')' };
  }
  /* تفسير توصية واحدة: كام/من مين/إمتى/ليه/كاش متبقٍ/مخاطرة — من أرقام السطر نفسه */
  function explainRow(r, ctx) {
    r = r || {}; ctx = ctx || {};
    var risks = [];
    if (r.leadIsDefault) risks.push('مدة التوريد افتراضية معلّمة — أكّدها من المورد قبل الاعتماد');
    if (r.confidence === 'منخفضة' || r.confidence === 'مفيش') risks.push('ثقة التنبؤ ' + r.confidence + ' — راجع معدل البيع');
    if (r.coverDays != null && isFinite(r.coverDays) && r.coverDays < num(r.lead))
      risks.push('المخزون يخلص قبل وصول الطلب (تغطية ' + Math.round(r.coverDays * 10) / 10 +
        ' يوم < توريد ' + r.lead + ' يوم) — الشراء بيحمي ما بعد الوصول مش فترة التوريد');
    if (r.expiryCap != null && isFinite(r.expiryCap) && r.buy >= r.expiryCap && r.expiryCap > 0)
      risks.push('الكمية عند سقف صلاحية احتمالي (هدف خدمة z=' +
        (r.expiryServiceZ != null ? r.expiryServiceZ : '—') +
        '، مش سقف المتوسط الصارم بتاع حاسبة إعادة الطلب) — أي زيادة هالك متوقع أعلى');
    if (r.moqBlocked) risks.push('حد أدنى طلب المورد أكبر مما يتباع قبل الصلاحية/السعة — الشراء ممنوع بالكمية دي');
    if (num(r.unitMargin) < 0) risks.push('هامش الوحدة سالب (سعر البيع أقل من التكلفة)');
    if (r.missing && r.missing.length) risks.push('ناقص: ' + r.missing.map(function (m) { return m.label; }).join('، '));
    var supplier = r.supplierName || r.supplier || null;
    return { qty: num(r.buy), supplier: supplier,
      when: num(r.buy) > 0 ? 'اطلب النهاردة — الوصول المتوقع بعد ' + num(r.lead) + ' يوم (' +
        (r.leadSource || 'مصدر المدة غير مسجل') + ')' : 'مفيش طلب النهاردة بالكمية دي',
      why: ((r.reason || (r.needEquation && r.needEquation.text) || '') +
        (r.needEquation && r.needEquation.ropFormula ? ' · ' + r.needEquation.ropFormula
          : r.ropFormula ? ' · ' + r.ropFormula : '')).trim(),
      spend: round2(num(r.spend) + num(r.fixedCost)),
      cashLeftAfter: ctx.cashLeftAfter != null ? round2(ctx.cashLeftAfter)
        : (ctx.cash != null ? round2(num(ctx.cash) - num(r.spend) - num(r.fixedCost)) : null),
      risks: risks,
      text: 'اشتري ' + num(r.buy) + ' وحدة' + (supplier ? ' من «' + supplier + '»' : ' (المورد غير مربوط — اربطه قبل إنشاء أمر شراء)') +
        ' · ' + (num(r.buy) > 0 ? 'اطلب النهاردة والوصول بعد ' + num(r.lead) + ' يوم' : 'لا طلب') +
        ' · التكلفة ' + round2(num(r.spend) + num(r.fixedCost)) + ' ج' +
        (ctx.cashLeftAfter != null ? ' ويتبقى بعدها ' + round2(ctx.cashLeftAfter) + ' ج من ميزانية الخطة' : '') +
        (risks.length ? ' · مخاطرة: ' + risks.join('؛ ') : ' · مفيش مخاطرة مسجلة على السطر ده') };
  }
  function attachExplanations(rows, cash) {
    var left = cash == null || !isFinite(cash) ? null : cash;
    (rows || []).forEach(function (r) {
      var lineCost = num(r.spend) + num(r.fixedCost);
      if (left != null) left = round2(left - lineCost);
      r.explanation = explainRow(r, { cashLeftAfter: left });
    });
    return rows;
  }

  /* ---------- تعريفات موحدة: مصدر واحد للواجهة والسولفر والتنبيهات ----------
     راكد ≠ بطيء ≠ زيادة محبوسة ≠ مهدد. أي شاشة لازم تستخدم classifyItem/الثوابت دي
     بدل ما تخترع حد خاص بيها. القيم قابلة للتعديل من opts.slowDays/deadCoverDays. */
  var DEFINITIONS_VERSION = '1.0';
  var THRESHOLDS = {
    slowCoverDays: 60,       /* تغطية فوق كده = بطيء/زيادة */
    deadCoverDays: 180,      /* تغطية فوق كده (أو مفيش بيع) = راكد */
    atRiskCoverVsLead: 1     /* مهدد لو التغطية < مدة التوريد × المعامل ده */
  };
  var DEFINITIONS = {
    dead: { key: 'dead', label: 'راكد', description: 'مخزون موجود ومفيش معدل بيع مسجل، أو تغطيته فوق ' + THRESHOLDS.deadCoverDays + ' يوم بمعدل البيع الحالي.' },
    slow: { key: 'slow', label: 'بطيء/زيادة', description: 'بيتباع، بس تغطيته فوق ' + THRESHOLDS.slowCoverDays + ' يوم وحتى ' + THRESHOLDS.deadCoverDays + ' يوم — الزيادة فوق ' + THRESHOLDS.slowCoverDays + ' يوم هي المحبوسة.' },
    excess: { key: 'excess', label: 'فلوس محبوسة في زيادة', description: 'وحدات فوق تغطية ' + THRESHOLDS.slowCoverDays + ' يوم × التكلفة (وكل المخزون لو مفيش بيع). دي مش مرادف لراكد.' },
    atRisk: { key: 'atRisk', label: 'مهدد بالنفاد', description: 'تغطية المخزون أقل من مدة التوريد: متوقع يخلص قبل ما طلب يتعمل النهاردة يوصل. الشراء بيحمي مبيعات ما بعد الوصول، مش بيمنع نفاد فترة التوريد نفسها.' },
    expiryRisk: { key: 'expiryRisk', label: 'معرض يبوظ', description: 'مخزون أكبر مما يتباع قبل انتهاء الصلاحية بمعدل البيع الحالي (expiryDays محسوبة من النهاردة على إجمالي المخزون).' },
    ok: { key: 'ok', label: 'سليم', description: 'مش راكد ولا بطيء ولا مهدد ولا معرض يبوظ بالتعريفات دي.' }
  };
  function classifyItem(input, opts) {
    input = input || {}; opts = opts || {};
    var slowDays = Math.max(7, num(opts.slowDays, THRESHOLDS.slowCoverDays));
    var deadDays = Math.max(slowDays, num(opts.deadCoverDays, THRESHOLDS.deadCoverDays));
    var stock = Math.max(0, num(input.stock)), cost = Math.max(0, num(input.cost));
    var daily = Math.max(0, num(input.daily)), lead = Math.max(0, num(input.lead, 7));
    var cover = daily > 0 ? stock / daily : (stock > 0 ? Infinity : 0);
    var excessUnits = daily > 0 ? Math.max(0, stock - daily * slowDays) : stock;
    var isDead = stock > 0 && (daily <= 0 || cover > deadDays);
    var isSlow = stock > 0 && daily > 0 && cover > slowDays && !isDead;
    var shortUnits = Math.max(0, daily * lead - stock);
    var isAtRisk = daily > 0 && lead > 0 && cover < lead * THRESHOLDS.atRiskCoverVsLead;
    var hasExpiry = input.expiryDays != null && isFinite(num(input.expiryDays));
    var wasteUnits = hasExpiry ? Math.max(0, stock - daily * Math.max(0, num(input.expiryDays))) : 0;
    var status = isDead ? 'dead' : isAtRisk ? 'atRisk' : wasteUnits > 0 ? 'expiryRisk' : isSlow ? 'slow' : 'ok';
    return {
      status: status, statusLabel: DEFINITIONS[status].label,
      isDead: isDead, isSlow: isSlow, isAtRisk: isAtRisk, isExpiryRisk: wasteUnits > 0,
      isExcess: excessUnits > 0, coverDays: cover, excessUnits: excessUnits,
      tiedCash: excessUnits * cost, shortUnits: shortUnits, wasteUnits: wasteUnits,
      wasteRisk: wasteUnits * cost,
      thresholds: { slowCoverDays: slowDays, deadCoverDays: deadDays, atRiskCoverVsLead: THRESHOLDS.atRiskCoverVsLead }
    };
  }

  /* ---------- تنبؤ بانكماش إحصائي (shrinkage) ----------
     المعدل الخام من سلسلة قصيرة/ضعيفة بيتبالغ فيه (بيع يومين ≠ معدل ثابت).
     بنشدّه نحو مرجع: متوسط نافذة الصنف نفسه لو مسجل وفيه فجوة قبل أول بيع،
     وإلا وسيط أصناف نفس الفئة (cat/category/sector/group/type) لو ≥5 أصناف بتبيع،
     وإلا الوسيط العام للأصناف اللي بتبيع. الوزن w = أيام التعرض/(أيام التعرض+k)
     وk أصغر كل ما الأصناف مختلفة عن بعضها (تشتت لوغاريتمي) عشان ما نسحقش صنف مختلف فعلًا.
     صفر بيع يفضل صفر — الانكماش ما بيخترعش طلب لصنف راكد. */
  function seriesFlags(meta, keys, n) {
    if (!meta) return null;
    for (var k = 0; k < keys.length; k++) {
      var a = meta[keys[k]];
      if (Array.isArray(a) && a.length) {
        /* الأعلام ممكن تكون أطول من السلسلة (تاريخ كامل) — بناخد آخر n يوم بمحاذاة النهاية */
        var off = Math.max(0, a.length - n), out = [];
        for (var i = 0; i < n; i++) out.push(a[off + i] ? 1 : 0);
        return out;
      }
    }
    return null;
  }
  function forecastRaw(series, fallback, meta) {
    var s = series || [], n = s.length, first = -1;
    var stockout = seriesFlags(meta, ['stockoutDays', 'stockout', 'censoredDays', 'outOfStockDays'], n);
    var promo = seriesFlags(meta, ['promoDays', 'promo', 'offerDays'], n);
    for (var i = 0; i < n; i++) if (num(s[i]) > 0) { first = i; break; }
    if (first < 0) return { rawDaily: Math.max(0, num(fallback)), daily: Math.max(0, num(fallback)), sd: 0,
      basis: fallback > 0 ? 'معدل مسجل يدويًا' : 'مفيش مبيعات', nDays: 0, saleDays: 0,
      seriesDays: n, leadingZeros: n, cv: 0, fallbackOnly: fallback > 0,
      stockoutDays: stockout ? stockout.reduce(function (a, x) { return a + x; }, 0) : 0 };
    /* أيام قبل أول بيع مش طلب صفر مؤكد. أيام النفاد المسجلة مبيعاتها مقصوصة
       (الطلب الحقيقي أكبر من المباع) فبتتشال من المقام والبسط بدل ما تخفض المعدل
       وتعمل حلقة نفاد←تنبؤ أقل←شراء أقل. أيام العرض بتتوزن 0.35: العرض بيرفع
       البيع مؤقتًا، لكن حذفه كليًا بيعمّق الانحياز لو عروض المستقبل هتحصل برضه. */
    var len = n - first, nz = 0, total = 0, totalW = 0;
    var sum7 = 0, cnt7 = 0, sumPrev7 = 0, cntPrev7 = 0;
    var sum30 = 0, sumSq30 = 0, cnt30 = 0, sum90 = 0, cnt90 = 0, stockoutN = 0, promoN = 0;
    /* أساس غير العرض عشان نرجّع مبيعات يوم العرض لقرب المعدل العادي:
       وزن أقل لوحده ما بيغيرش المتوسط المرجح لو كل أيام النافذة عرض. */
    var plainSum = 0, plainCnt = 0;
    for (var q = first; q < n; q++) {
      if ((stockout && stockout[q]) || (promo && promo[q])) continue;
      if (n - 1 - q < 90) { plainSum += Math.max(0, num(s[q])); plainCnt++; }
    }
    var plainMean = plainCnt >= 7 ? plainSum / plainCnt : null;
    for (var j = first; j < n; j++) {
      var v = Math.max(0, num(s[j])), age = n - 1 - j;
      if (v > 0) nz++;
      if (stockout && stockout[j]) { stockoutN++; continue; }
      var isPromo = !!(promo && promo[j]);
      if (isPromo) {
        promoN++;
        if (plainMean != null && v > plainMean) v = plainMean + (v - plainMean) * 0.25;
      }
      var wgt = isPromo ? 0.5 : 1;
      total += v * wgt; totalW += wgt;
      if (age < 7) { sum7 += v * wgt; cnt7 += wgt; }
      else if (age < 14) { sumPrev7 += v * wgt; cntPrev7 += wgt; }
      if (age < 30) { sum30 += v * wgt; sumSq30 += v * v * wgt; cnt30 += wgt; }
      if (age < 90) { sum90 += v * wgt; cnt90 += wgt; }
    }
    if (!(totalW > 0)) { /* كل الأيام نفاد مسجل: مفيش معدل قابل للقياس من السلسلة */
      return { rawDaily: Math.max(0, num(fallback)), daily: Math.max(0, num(fallback)), sd: 0,
        basis: 'كل أيام السلسلة نفاد مسجل — المعدل من التسجيل اليدوي', nDays: len, saleDays: nz,
        seriesDays: n, leadingZeros: first, cv: 0, fallbackOnly: fallback > 0, stockoutDays: stockoutN };
    }
    var last7 = cnt7 > 0 ? sum7 / cnt7 : null;
    var prev7 = cntPrev7 >= 3 ? sumPrev7 / cntPrev7 : 0;
    var last30 = cnt30 > 0 ? sum30 / cnt30 : total / totalW;
    var last90 = cnt90 > 0 ? sum90 / cnt90 : total / totalW;
    /* نوافذ أهدى: آخر 7 أيام ضوضاء غالبًا، فوزنها صغير والنافذة الطويلة هي الأساس.
       سلسلة قصيرة لسه محتاجة الحديث أكتر عشان مفيش تاريخ طويل أصلًا. */
    var base;
    if (len >= 60) base = 0.15 * (last7 == null ? last30 : last7) + 0.45 * last30 + 0.40 * last90;
    else if (len >= 28) base = 0.20 * (last7 == null ? last30 : last7) + 0.55 * last30 + 0.25 * (total / totalW);
    else base = 0.35 * (last7 == null ? last30 : last7) + 0.45 * last30 + 0.20 * (total / totalW);
    /* ترند أسبوع/أسبوع مضخّم للضوضاء والعروض — أثره بقى هامشي ومقصوص ضيق،
       وبيتطلب أيام صالحة كفاية في الأسبوعين. */
    var trend = prev7 > 0 && last7 != null && cnt7 >= 4 ? clamp(last7 / prev7, 0.85, 1.18) : 1;
    var daily = base * (0.92 + 0.08 * trend);
    var variance = cnt30 > 0 ? Math.max(0, sumSq30 / cnt30 - last30 * last30) : 0;
    var sdDaily = Math.sqrt(variance);
    return { rawDaily: daily, daily: daily, sd: sdDaily,
      basis: nz + ' يوم بيع في آخر ' + len + ' يوم' +
        (stockoutN ? ' · اتشال ' + stockoutN + ' يوم نفاد مقصوص من المعدل' : '') +
        (promoN ? ' · ' + promoN + ' يوم عرض مرجّع قرب المعدل العادي' : ''),
      nDays: len, saleDays: nz, validDays: Math.round(totalW * 10) / 10,
      stockoutDays: stockoutN, promoDays: promoN,
      seriesDays: n, leadingZeros: first, cv: daily > 0 ? sdDaily / daily : 0, fallbackOnly: false };
  }
  function applyShrink(f, prior) {
    var raw = Math.max(0, num(f.rawDaily));
    var hasPrior = !!(prior && num(prior.daily) > 0) && raw > 0;
    var k = hasPrior ? clamp(num(prior.k, 7), 1, 60) : 0;
    var nEff = f.nDays > 0 ? f.nDays : (f.fallbackOnly ? 7 : 0);
    var w = hasPrior ? nEff / (nEff + k) : 1;
    var daily = hasPrior ? w * raw + (1 - w) * num(prior.daily) : raw;
    /* بوابة راكد: صنف بيبيع نادرًا على نافذة طويلة ما يتشدش لفوق بوسيط فئته —
       ده كان بيخترع طلب لصنف شبه ميت. السقف مضاعف من معدله هو. */
    if (hasPrior && f.nDays >= 28 && f.saleDays <= 3) daily = Math.min(daily, raw * 1.5);
    else if (hasPrior && f.nDays >= 60 && raw > 0 && num(prior.daily) > raw * 6) daily = Math.min(daily, raw * 2);
    /* خطأ معياري للمعدل: تذبذب العينة + عدم يقين المرجع لما الوزن عليه كبير */
    var rawSe = f.sd / Math.sqrt(Math.max(1, f.nDays || 7));
    /* سلسلة قصيرة ثابتة القيمة (sd=0) مش يقين — أرضية عدم يقين للبيانات الضعيفة بس */
    if (f.nDays < 14 || f.saleDays < 7) rawSe = Math.max(rawSe, raw * 0.4 / Math.sqrt(Math.max(1, f.nDays)));
    var priorSe = hasPrior ? num(prior.daily) * clamp(num(prior.sdLog, 0.7), 0.1, 2) : 0;
    /* تباين posterior تقريبي: تشتت المرجع مش بيتلوث بيه صنف مستقر بياناته قوية */
    var se = hasPrior && rawSe > 0 && priorSe > 0
      ? 1 / Math.sqrt(1 / (rawSe * rawSe) + 1 / (priorSe * priorSe)) : rawSe;
    if (f.fallbackOnly) se = Math.max(se, daily * 0.5);
    var cv = daily > 0 ? f.sd / daily : 0;
    var score = raw <= 0 ? 0 : clamp(
      0.4 * (f.nDays / (f.nDays + 14)) + 0.3 * (f.saleDays / (f.saleDays + 7)) +
      0.2 / (1 + Math.min(cv, 3)) + 0.1 * w, 0, 1);
    var conf = raw <= 0 ? 'مفيش' : score >= 0.7 ? 'عالية' : score >= 0.45 ? 'متوسطة' : 'منخفضة';
    var basis = f.basis;
    if (hasPrior && w < 0.92) basis += ' · منكمش نحو ' + (prior.source || 'مرجع') +
      ' (' + Math.round(num(prior.daily) * 100) / 100 + '/يوم) بوزن بيانات الصنف ' + Math.round(w * 100) + '%';
    return { daily: daily, dailyUnit: 'وحدة/يوم', rawDaily: raw, sd: f.sd, se: se, basis: basis, confidence: conf,
      confidenceScore: Math.round(score * 1000) / 1000,
      dailyLow: Math.max(0, daily - 1.28 * se), dailyHigh: daily + 1.28 * se, intervalLevel: 80,
      nDays: f.nDays, saleDays: f.saleDays, seriesDays: f.seriesDays, leadingZeros: f.leadingZeros,
      cv: cv, shrinkWeight: Math.round(w * 1000) / 1000,
      priorDaily: hasPrior ? num(prior.daily) : null,
      priorSource: hasPrior ? (prior.source || 'مرجع') : null, priorK: hasPrior ? k : null };
  }
  function ownWindowPrior(f, fallback) {
    /* daily المسجل على الصنف (في الواجهة الحالية متوسط نافذة 90 يوم) مرجع للصنف نفسه
       لما السلسلة فيها فجوة طويلة قبل أول بيع — قوة المرجع بقدر الفجوة، بسقف. */
    if (!(num(fallback) > 0) || f.seriesDays < 28 || f.leadingZeros < 7 || !(f.rawDaily > 0)) return null;
    return { daily: num(fallback), k: clamp(f.leadingZeros, 7, 30), sdLog: 0.5,
      source: 'متوسط نافذة الصنف المسجل' };
  }
  /* forecast(series, fallback, prior?) — prior اختياري {daily,k,source,sdLog} أو رقم.
     من غير prior: انكماش نحو متوسط النافذة المسجل لو منطبق، وإلا المعدل الخام مع حد ثقة. */
  function forecast(series, fallback, prior, meta) {
    var f = forecastRaw(series, fallback, meta || (prior && typeof prior === 'object' ? prior : null));
    if (typeof prior === 'number') prior = { daily: prior, k: 7, source: 'معدل مرجعي مدخل' };
    return applyShrink(f, prior || ownWindowPrior(f, fallback));
  }
  function catKeyOf(it) {
    var c = it && (it.cat != null ? it.cat : it.category != null ? it.category :
      it.sector != null ? it.sector : it.group != null ? it.group : it.type);
    return c == null || c === '' ? '' : String(c);
  }
  function priorFromList(list, source) {
    if (!list || list.length < 3) return null;
    var logs = list.map(function (x) { return Math.log(x); });
    var sdLog = sd(logs);
    return { daily: median(list), sdLog: sdLog, n: list.length, source: source,
      k: clamp(14 / (1 + sdLog * sdLog), 3, 14) * (list.length / (list.length + 4)) };
  }
  /* تنبؤ كل الأصناف مرة واحدة بنفس المرجع — ده مصدر plan/solve/itemFacts الموحد */
  function forecastAll(items) {
    items = items || [];
    var raws = items.map(function (it) { return forecastRaw(it.series, it.daily, it); });
    var globalList = [], byCat = {};
    items.forEach(function (it, i) {
      if (!(raws[i].rawDaily > 0)) return;
      globalList.push(raws[i].rawDaily);
      var key = catKeyOf(it);
      if (key) (byCat[key] = byCat[key] || []).push(raws[i].rawDaily);
    });
    var globalPrior = priorFromList(globalList, 'وسيط الأصناف اللي بتبيع');
    var catPriors = {};
    Object.keys(byCat).forEach(function (key) {
      if (byCat[key].length >= 5) catPriors[key] = priorFromList(byCat[key], 'وسيط فئة «' + key + '»');
    });
    return items.map(function (it, i) {
      var prior = ownWindowPrior(raws[i], it.daily) || catPriors[catKeyOf(it)] || globalPrior;
      return applyShrink(raws[i], prior);
    });
  }

  /* ---------- هامش محمي صادق ----------
     مبيعات إضافية متوقعة بسبب الشراء نفسه: الطلب في فترة التوريد بيخدمه المخزون الحالي بس
     (الطلب الجديد لسه ما وصلش)، وبعد الوصول بيتباع من المتبقي + المشترى خلال الأفق،
     بسقف الطلب المتوقع والصلاحية. اللي كان هيتباع من المخزون الحالي مش بيتحسب حماية.
     عدم يقين الطلب والمعدل داخل في الحساب (شبكة كميات على طلب فترة التوريد + صيغة مغلقة بعدها).
     expiryDays: نافذة بيع من النهاردة على إجمالي المخزون (نفس افتراض سقف الصلاحية الحالي). */
  var GRID_Z = [-1.69, -1.10, -0.75, -0.47, -0.23, 0, 0.23, 0.47, 0.75, 1.10, 1.69];
  function demandWindow(o) {
    var lead = Math.max(0, num(o.lead, 7)), horizon = Math.max(0, num(o.horizonDays, 14));
    var hasExpiry = o.expiryDays != null && isFinite(num(o.expiryDays));
    var expiry = hasExpiry ? Math.max(0, num(o.expiryDays)) : Infinity;
    var leadEff = Math.min(lead, expiry);
    var horizonEff = Math.max(0, Math.min(horizon, expiry - lead));
    var daily = Math.max(0, num(o.daily)), sdD = Math.max(0, num(o.sd)), se = Math.max(0, num(o.se));
    return { lead: lead, horizon: horizon, leadEff: leadEff, horizonEff: horizonEff,
      mu1: daily * leadEff, sigma1: Math.sqrt(leadEff * sdD * sdD + Math.pow(leadEff * se, 2)),
      mu2: daily * horizonEff, sigma2: Math.sqrt(horizonEff * sdD * sdD + Math.pow(horizonEff * se, 2)) };
  }
  function protectedCalc(o) {
    o = o || {};
    var stock = Math.max(0, num(o.stock)), buy = Math.max(0, num(o.buy));
    var daily = Math.max(0, num(o.daily)), unitMargin = num(o.unitMargin);
    var w = demandWindow(o);
    var zero = { units: 0, margin: 0, baselineSales: 0, withBuySales: 0,
      demand: w.mu1 + w.mu2, demandAfterArrival: w.mu2, salesAfterArrival: 0,
      baselineAfterArrival: 0, windowDays: w.leadEff + w.horizonEff, sellableHorizonDays: w.horizonEff };
    if (daily <= 0 || w.horizonEff <= 0) {
      zero.baselineSales = zero.withBuySales = expectedMin(stock, w.mu1, w.sigma1);
      return zero;
    }
    var phase1 = 0, base2 = 0, with2 = 0;
    for (var i = 0; i < GRID_Z.length; i++) {
      var d1 = Math.max(0, w.mu1 + w.sigma1 * GRID_Z[i]);
      var left = Math.max(0, stock - d1);
      phase1 += Math.min(stock, d1);
      base2 += expectedMin(left, w.mu2, w.sigma2);
      with2 += expectedMin(left + buy, w.mu2, w.sigma2);
    }
    phase1 /= GRID_Z.length; base2 /= GRID_Z.length; with2 /= GRID_Z.length;
    var units = clamp(with2 - base2, 0, buy);
    return { units: units, margin: units * unitMargin,
      baselineSales: phase1 + base2, withBuySales: phase1 + with2,
      demand: w.mu1 + w.mu2, demandAfterArrival: w.mu2, salesAfterArrival: with2,
      baselineAfterArrival: base2, windowDays: w.leadEff + w.horizonEff,
      sellableHorizonDays: w.horizonEff };
  }
  /* خصم سيولة معلن بالجنيه: رأس مال مربوط في الشراء لحد ما الوحدات تتباع فعلًا.
     المعدل السنوي من liquidityAnnualRate/capitalCostRate وإلا holdRate — والمصدر بيتقال. */
  function liquidityRateOf(opts) {
    opts = opts || {};
    if (opts.liquidityAnnualRate != null) return { rate: clamp(num(opts.liquidityAnnualRate), 0, 2), source: 'liquidityAnnualRate مدخل' };
    if (opts.capitalCostRate != null) return { rate: clamp(num(opts.capitalCostRate), 0, 2), source: 'capitalCostRate مدخل' };
    return { rate: clamp(num(opts.holdRate, 0.2), 0, 2), source: 'holdRate (افتراضي معلن، مش تكلفة تمويل مقاسة)' };
  }
  function rowLiquidity(spend, stock, buy, daily, lead, horizon, rate) {
    if (!(spend > 0) || !(rate > 0) || !(buy > 0)) return { discount: 0, avgCapitalDays: 0 };
    var cover = daily > 0 ? stock / daily : lead + horizon;
    var start = Math.min(Math.max(lead, cover), lead + horizon);
    var duration = daily > 0 ? buy / daily : horizon;
    var avgDays = Math.min(365, start + duration / 2);
    return { discount: spend * rate * avgDays / 365, avgCapitalDays: avgDays };
  }
  function liquiditySummary(rows, rateInfo, merchandiseSpend) {
    var discount = 0, weightedDays = 0;
    rows.forEach(function (r) {
      discount += num(r.liquidityDiscount);
      weightedDays += num(r.spend) * num(r.avgCapitalDays);
    });
    return { discountEGP: round2(discount), annualRate: rateInfo.rate, rateSource: rateInfo.source,
      avgCapitalDays: merchandiseSpend > 0 ? Math.round(weightedDays / merchandiseSpend * 10) / 10 : 0,
      merchandiseSpend: round2(merchandiseSpend),
      note: 'خصم تقديري = صرف البضاعة × معدل سنوي معلن × متوسط أيام ربط رأس المال لحد البيع المتوقع ÷ 365.' };
  }

  /* ---------- MOQ وتكلفة ثابتة: من بيانات الصنف بس، ما بنخترعش ----------
     moq/minOrder/minOrderQty: حد أدنى لكمية السطر لو اتشرى.
     lineFixedCost: ثابتة لكل سطر. supplierFixedCost: ثابتة مرة لكل مورد.
     fixedCost/orderFixedCost العامة: لو فيه مورد (supplier/supplierId/vendor) بتتحسب مرة للمورد،
     وإلا لكل سطر — والتفسير ده معلن في المخرجات (fixedCostScope) عشان يتصحح لو البيانات قصدها غير كده. */
  function moqOf(it) {
    var v = it.moq != null ? it.moq : it.minOrder != null ? it.minOrder :
      it.minOrderQty != null ? it.minOrderQty : it.minimumOrder;
    return Math.max(0, Math.ceil(num(v, 0)));
  }
  function supplierKeyOf(it) {
    var k = it.supplierId != null ? it.supplierId : it.supplier != null ? it.supplier :
      it.vendorId != null ? it.vendorId : it.vendor;
    return k == null || k === '' ? null : String(k);
  }
  function fixedOf(it) {
    var key = supplierKeyOf(it);
    var line = Math.max(0, num(it.lineFixedCost, 0));
    var supplier = Math.max(0, num(it.supplierFixedCost, 0));
    var generic = Math.max(0, num(it.fixedCost != null ? it.fixedCost :
      it.orderFixedCost != null ? it.orderFixedCost : it.fixedOrderCost, 0));
    if (generic > 0) {
      if (key) supplier = Math.max(supplier, generic); else line = Math.max(line, generic);
    }
    return { line: line, supplier: supplier, supplierKey: key,
      scope: supplier > 0 && line > 0 ? 'سطر+مورد' : supplier > 0 ? 'مرة لكل مورد' : line > 0 ? 'لكل سطر' : 'مفيش' };
  }
  /* إجمالي ثابتات لقائمة سطور نشطة [{buy,fixedLine,fixedSupplier,supplierKey}] */
  function fixedTotalsFor(list) {
    var lineTotal = 0, bySupplier = {}, chargedLines = 0;
    list.forEach(function (r) {
      if (!(r.buy > 0)) return;
      chargedLines++;
      lineTotal += Math.max(0, num(r.fixedLine));
      if (r.supplierKey && num(r.fixedSupplier) > 0) {
        var cur = bySupplier[r.supplierKey] || { supplier: r.supplierKey, amount: 0, lines: 0 };
        cur.amount = Math.max(cur.amount, num(r.fixedSupplier)); /* قيم مختلفة لنفس المورد: الأكبر، معلن */
        cur.lines++; bySupplier[r.supplierKey] = cur;
      }
    });
    var suppliers = Object.keys(bySupplier).map(function (k) { return bySupplier[k]; });
    var supplierTotal = suppliers.reduce(function (a, x) { return a + x.amount; }, 0);
    return { total: round2(lineTotal + supplierTotal), lineTotal: round2(lineTotal),
      supplierTotal: round2(supplierTotal), suppliersCharged: suppliers, chargedLines: chargedLines,
      scopeNote: 'الثابتة العامة (fixedCost/orderFixedCost) بتتحسب مرة لكل مورد لو المورد مسجل، وإلا لكل سطر. قيم مختلفة لنفس المورد بتتاخد الأكبر.' };
  }
  /* تغطية الكمية بس: اشترينا كام من الاحتياج. دي نسبة كمية، مش حكم على
     تحقق القيود الصلبة (كاش/مساحة/صلاحية/MOQ) — الجدوى حقل منفصل
     (constraintsFeasible / solver.checks.feasible) وممكن التغطية تبقى
     55% والقيود سليمة، أو 100% وفيه قيد مكسور. */
  function quantityCoverage(need, buy) {
    var n = Math.max(0, num(need)), b = Math.max(0, num(buy));
    return { need: n, buy: b, unit: 'وحدة',
      pct: n > 0 ? Math.round(b / n * 100) : null,
      shortfall: Math.max(0, n - b),
      kind: 'تغطية كمية فقط — مش تحقق قيود',
      text: n > 0 ? b + '/' + n + ' وحدة (' + Math.round(b / n * 100) + '%)' +
        (n > b ? ' — ناقص ' + (n - b) + ' وحدة' : '') : 'مفيش احتياج' };
  }
  function fmtEq(v) { return String(Math.round(num(v) * 10) / 10); }
  /* احتياج وسقوف موحدة لخطة/سولفر: أمان بعدم يقين المعدل، صلاحية، MOQ، عبوة */
  function needCalc(it, f, horizon, z, opts) {
    opts = opts || {};
    var lead = Math.max(0, num(it.lead, 7)), stock = Math.max(0, num(it.stock));
    var onOrder = onOrderOf(it);
    /* مركز المخزون = الموجود فعلًا + الجاي في أوامر مفتوحة. الاحتياج وسقف
       الصلاحية على المركز، لكن تغطية الرف الحالية على الموجود بس (الجاي لسه ما وصلش). */
    var position = stock + onOrder;
    var safety = z * Math.sqrt(lead * f.sd * f.sd + Math.pow(lead * num(f.se), 2));
    var rop = f.daily * lead + safety;
    var needBeforeOnOrder = Math.max(0, Math.ceil(rop + f.daily * horizon - stock));
    var need = Math.max(0, Math.ceil(rop + f.daily * horizon - position));
    /* معادلة الاحتياج بأرقامها ووحدتها، متسقة مع الحساب نفسه:
       طلب الفترة (مهلة + أفق) + أمان − مخزون − وارد = احتياج قبل السقوف،
       وبعدها سقف الصلاحية ممكن ينزّله (need النهائي). */
    var periodDays = lead + horizon;
    var periodDemand = f.daily * periodDays;
    var needBeforeCaps = Math.max(0, Math.ceil(periodDemand + safety - stock - onOrder - 1e-9));
    /* المغطى بالقادم يتحسب قبل سقوف الصلاحية/السعة وبسقف القادم الفعلي —
       كبت الصلاحية مش «مغطى بقادم» */
    var coveredByOnOrder = Math.min(onOrder, Math.max(0, needBeforeOnOrder - need));
    var expiryCap = Infinity, expiryServiceZ = null, expiryWindowDays = null;
    var expiryTotalCap = null, expirySurplus = 0;
    if (it.expiryDays != null && isFinite(num(it.expiryDays))) {
      /* expiryDays هنا نافذة بيع إجمالية من النهاردة لحد انتهاء الشراء الجديد
         (مهلة وصول + عمره على الرف بعد الوصول — resolveStockAndExpiry بيبنيها كده
         من shelfLifeDays). السقف احتمالي مش عند المتوسط: قصّ عند المتوسط يعني
         قبول نفاد ~نصف المرات لما الطلب يعدي المتوسط. ze قابل للضبط
         (expiryServiceZ، افتراضي 0.5 توازن بعد تصحيح التنبؤ من قص النفاد —
         مستوى أعلى بيشتري توافر بهالك، وهدف التوافر بيرفعه صراحة) وبيتخفف لما الهامش ضعيف قدام
         تكلفة الهالك، وبيتصفر لو الهامش سالب/صفر. */
      expiryWindowDays = Math.max(0, num(it.expiryDays));
      var ze = clamp(num(opts.expiryServiceZ, 0.5), 0, 2.33);
      var cost0 = Math.max(0, num(it.cost)), price0 = Math.max(0, num(it.price));
      if (price0 > 0 && cost0 > 0) {
        var marginRatio = (price0 - cost0) / cost0;
        ze *= marginRatio <= 0 ? 0 : marginRatio < 0.12 ? 0.6 : marginRatio < 0.3 ? 0.85 : 1;
      }
      expiryServiceZ = Math.round(ze * 100) / 100;
      var expirySigma = Math.sqrt(expiryWindowDays * f.sd * f.sd +
        Math.pow(expiryWindowDays * num(f.se), 2));
      expiryTotalCap = Math.floor(f.daily * expiryWindowDays + ze * expirySigma);
      expiryCap = Math.max(0, expiryTotalCap - position);
      expirySurplus = Math.max(0, position - expiryTotalCap);
      need = Math.min(need, expiryCap);
    }
    var pack = Math.max(1, Math.floor(num(it.packSize, 1)));
    var moq = moqOf(it);
    var effectiveMoq = moq > 0 ? Math.ceil(moq / pack) * pack : 0;
    /* سقف طاقة/سعة لكل صنف: capacityLeft (سعة فرع/مخزن فاضلة) وmaxOrderQty (حد شراء للصنف) */
    var capacityCap = Infinity;
    if (it.capacityLeft != null) capacityCap = Math.min(capacityCap, Math.max(0, Math.floor(num(it.capacityLeft))));
    if (it.maxOrderQty != null) capacityCap = Math.min(capacityCap, Math.max(0, Math.floor(num(it.maxOrderQty))));
    var hardCap = Math.min(expiryCap, capacityCap);
    var orderCap = Math.min(need, capacityCap), moqBlocked = false;
    if (effectiveMoq > 0 && need > 0 && orderCap < effectiveMoq) {
      /* MOQ أكبر من الاحتياج: مسموح نطلع له بس لو بيتباع قبل الصلاحية ويسع في السعة، وإلا السطر ممنوع */
      if (effectiveMoq <= hardCap) orderCap = effectiveMoq;
      else { moqBlocked = true; orderCap = 0; }
    }
    var needEquation = { unit: 'وحدة', dailyUnit: 'وحدة/يوم', daily: f.daily,
      periodDays: periodDays, leadDays: lead, horizonDays: horizon,
      periodDemand: periodDemand, safetyStock: safety, stock: stock, onOrder: onOrder,
      needBeforeCaps: needBeforeCaps,
      expiryCap: expiryCap === Infinity ? null : expiryCap,
      cappedByExpiry: need < needBeforeCaps, need: need,
      rop: rop, ropFormula: 'نقطة الطلب ' + fmtEq(rop) + ' = معدل ' + fmtEq(f.daily) +
        '/يوم × توريد ' + fmtEq(lead) + ' يوم (' + fmtEq(f.daily * lead) + ') + أمان إحصائي ' +
        fmtEq(safety) + ' وحدة (من تقلب الطلب وخطأ المعدل) — دي نقطة السولفر، ' +
        'غير نقطة حاسبة إعادة الطلب اللي أمانها 7 أيام ثابتة',
      text: 'طلب الفترة ' + fmtEq(periodDemand) + ' وحدة (' + fmtEq(f.daily) + ' وحدة/يوم × ' +
        fmtEq(periodDays) + ' يوم مهلة+أفق) + أمان ' + fmtEq(safety) + ' وحدة − مخزون ' +
        fmtEq(stock) + ' وحدة − وارد ' + fmtEq(onOrder) + ' وحدة = احتياج ' + needBeforeCaps + ' وحدة' +
        (need < needBeforeCaps ? '، وسقف الصلاحية نزّله لـ' + need + ' وحدة' : '') };
    return { lead: lead, stock: stock, onOrder: onOrder, inventoryPosition: position,
      needBeforeOnOrder: needBeforeOnOrder, coveredByOnOrder: coveredByOnOrder,
      safety: safety, safetyStock: safety, periodDemand: periodDemand, periodDays: periodDays,
      needBeforeCaps: needBeforeCaps, needEquation: needEquation, rop: rop, need: need,
      expiryCap: expiryCap, expiryTotalCap: expiryTotalCap, expirySurplus: expirySurplus,
      expiryServiceZ: expiryServiceZ, expiryWindowDays: expiryWindowDays, capacityCap: capacityCap, hardCap: hardCap,
      capacityBlocked: capacityCap < need, pack: pack, moq: moq, effectiveMoq: effectiveMoq,
      orderCap: orderCap, moqBlocked: moqBlocked,
      coverDays: f.daily > 0 ? stock / f.daily : Infinity,
      positionCoverDays: f.daily > 0 ? position / f.daily : Infinity };
  }
  /* تقريب كمية لعبوة/MOQ من غير كسر سقف: يا كمية صالحة يا صفر */
  function adjustBuyQty(maxQty, nc) {
    var q = Math.min(Math.floor(maxQty), nc.orderCap);
    if (q <= 0) return 0;
    if (nc.pack > 1) q = Math.floor(q / nc.pack) * nc.pack;
    if (nc.effectiveMoq > 0 && q < nc.effectiveMoq) {
      q = (Math.floor(maxQty) >= nc.effectiveMoq && nc.effectiveMoq <= nc.orderCap) ? nc.effectiveMoq : 0;
    }
    return Math.max(0, q);
  }


  /* ---------- حقول قرار موسعة: مورد لكل صنف / فرع ومخزن / دفعات وصلاحية / طاقة صنف ----------
     عقد البيانات — كله اختياري، وغيابه = السلوك القديم بالحرف:
     supplierOffers|supplierOptions|vendorOffers: [{supplierId|supplier|vendor, name?,
       cost|unitCost|price, lead|leadDays, moq|minOrderQty, packSize|pack,
       supplierFixedCost|fixedCost, lineFixedCost, shelfLifeDays,
       priceBreaks|discountTiers: [{minQty, cost|discountPct|discount}]}]
     branchStock|stockByBranch|warehouseStock: [{branchId|id|branch, name?, stock|qty,
       daily?, capacityTotal|maxStock|capacity (إجمالي سعة الفرع للصنف) | capacityLeft?}]
       أو خريطة {branchId: qty | {...}}. لو موجودة فهي مرجع تقسيم الرصيد،
       وopts.branchId بيحل القرار لفرع/مخزن واحد (رصيده وطلبه وسعته).
     batches|lots: [{id|batchNo|lotNo, qty|stock, expiryDays|expiryDate|expiry, branchId?}]
       الهدر المتوقع FEFO بيتنقص من الرصيد القابل للبيع، والشراء الجديد طازج:
       سقفه shelfLifeDays لو مسجلة، وإلا مفيش سقف صلاحية من دفعات قديمة.
     طاقة الصنف: size|volumePerUnit|spacePerUnit (مساحة/وحدة)، minutesPerUnit،
       energyPerUnit|kwhPerUnit، maxOrderQty، capacityLeft|capacityTotal.
     اختيار المورد طبقة allocation موثقة، مش سولفر مشترك صنف×فرع×مورد:
     كل عرض بيتقيم عند كمية الاحتياج بتاعته (هامش محمي − ثابتة منسوبة − خصم سيولة)،
     وثابتة المورد بتتوزع على الأصناف اللي اختارته فعلًا (≤3 دورات حتمية)،
     وبعدين plan/solve بيحسّنوا الكميات بالمورد المختار وثابتته الدقيقة مرة واحدة.
     خصم الكمية المختار بيبقى حدًا أدنى للشراء، عشان سعره ما يبقاش وهميًا لو الكمية قلت.
     expandVariants بيعرض متغيرات صنف×فرع×مورد للمراجعة/التوزيع، من غير ادعاء أمثلية مشتركة. */
  function pickField(o, keys) {
    if (!o) return null;
    for (var i = 0; i < keys.length; i++) if (o[keys[i]] != null && o[keys[i]] !== '') return o[keys[i]];
    return null;
  }
  function dayDiffFrom(dateStr, todayStr) {
    var s = String(dateStr || '').slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return null;
    var t = todayStr ? String(todayStr).slice(0, 10) : null;
    var tm = t && /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
    var now = new Date();
    var base = tm ? Date.UTC(+tm[1], +tm[2] - 1, +tm[3])
      : Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((Date.UTC(+m[1], +m[2] - 1, +m[3]) - base) / 86400000);
  }
  function normalizeOffers(it) {
    var raw = pickField(it, ['supplierOffers', 'supplierOptions', 'vendorOffers', 'offers']);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (o) { return o && typeof o === 'object'; }).map(function (o) {
      var supplierRaw = pickField(o, ['supplierId', 'supplier', 'vendorId', 'vendor', 'name']);
      var costRaw = pickField(o, ['cost', 'unitCost', 'price']);
      var leadRaw = pickField(o, ['lead', 'leadDays', 'deliveryDays']);
      var packRaw = pickField(o, ['packSize', 'pack']);
      var shelfRaw = pickField(o, ['shelfLifeDays', 'shelfLife']);
      var maxRaw = pickField(o, ['maxQty', 'maxOrderQty']);
      var breaksRaw = pickField(o, ['priceBreaks', 'discountTiers', 'quantityDiscounts']);
      var breaks = (Array.isArray(breaksRaw) ? breaksRaw : []).map(function (b) {
        if (!b || typeof b !== 'object') return null;
        var minQty = Math.ceil(num(pickField(b, ['minQty', 'qty', 'from', 'threshold']), 0));
        var bc = pickField(b, ['cost', 'unitCost', 'price']);
        var pct = pickField(b, ['discountPct', 'discountPercent', 'pct']);
        var disc = pickField(b, ['discount', 'discountEGP']);
        if (!(minQty > 0) || (bc == null && pct == null && disc == null)) return null;
        return { minQty: minQty, cost: bc == null ? null : Math.max(0, num(bc)),
          discountPct: pct == null ? null : num(pct), discount: disc == null ? null : num(disc) };
      }).filter(Boolean).sort(function (a, b) { return a.minQty - b.minQty; });
      return {
        supplier: supplierRaw == null ? null : String(supplierRaw),
        name: pickField(o, ['supplierName', 'name']) || (supplierRaw == null ? null : String(supplierRaw)),
        cost: costRaw == null ? null : Math.max(0, num(costRaw)),
        lead: leadRaw == null ? null : Math.max(0, num(leadRaw)),
        moq: moqOf(o),
        packSize: packRaw == null ? null : Math.max(1, Math.floor(num(packRaw, 1))),
        supplierFixedCost: Math.max(0, num(pickField(o, ['supplierFixedCost', 'fixedCost', 'orderFixedCost']), 0)),
        lineFixedCost: Math.max(0, num(pickField(o, ['lineFixedCost']), 0)),
        shelfLifeDays: shelfRaw == null ? null : Math.max(0, num(shelfRaw)),
        maxQty: maxRaw == null ? null : Math.max(0, Math.floor(num(maxRaw))),
        priceBreaks: breaks
      };
    });
  }
  function offerCostAt(offer, qty) {
    var best = { cost: offer.cost, breakMinQty: 0 };
    (offer.priceBreaks || []).forEach(function (b) {
      if (qty < b.minQty) return;
      var c = b.cost != null ? b.cost
        : b.discountPct != null ? offer.cost * (1 - (b.discountPct > 1 ? b.discountPct / 100 : b.discountPct))
        : offer.cost - num(b.discount);
      c = Math.max(0, c);
      if (c < best.cost - 1e-9) best = { cost: c, breakMinQty: b.minQty };
    });
    return best;
  }
  function normalizeBranchStock(it) {
    var raw = pickField(it, ['branchStock', 'stockByBranch', 'branchStocks', 'warehouseStock']);
    var list = [];
    if (Array.isArray(raw)) list = raw.map(function (b) { return { key: null, b: b }; });
    else if (raw && typeof raw === 'object')
      list = Object.keys(raw).map(function (k) {
        return { key: k, b: (raw[k] && typeof raw[k] === 'object') ? raw[k] : { stock: raw[k] } };
      });
    return list.filter(function (x) { return x.b && typeof x.b === 'object'; }).map(function (x) {
      var b = x.b;
      var idRaw = pickField(b, ['branchId', 'id', 'branch', 'warehouseId', 'warehouse']) || x.key;
      var stock = Math.max(0, num(pickField(b, ['stock', 'qty', 'onHand']), 0));
      var dailyRaw = pickField(b, ['daily', 'dailySales', 'salesPerDay']);
      var totalRaw = pickField(b, ['capacityTotal', 'maxStock', 'totalCapacity', 'capacity']);
      var leftRaw = pickField(b, ['capacityLeft', 'remainingCapacity']);
      return {
        branchId: idRaw == null ? null : String(idRaw),
        name: pickField(b, ['name', 'branchName', 'warehouseName']) || (idRaw == null ? null : String(idRaw)),
        stock: stock,
        daily: dailyRaw == null ? null : Math.max(0, num(dailyRaw)),
        capacityTotal: totalRaw == null ? null : Math.max(0, num(totalRaw)),
        capacityLeft: leftRaw != null ? Math.max(0, num(leftRaw))
          : totalRaw != null ? Math.max(0, num(totalRaw) - stock) : null
      };
    }).filter(function (b) { return b.branchId; });
  }
  function normalizeBatches(it, opts) {
    opts = opts || {};
    var raw = pickField(it, ['batches', 'lots', 'batchStock']);
    if (!Array.isArray(raw)) return [];
    return raw.filter(function (b) { return b && typeof b === 'object'; }).map(function (b) {
      var daysRaw = pickField(b, ['expiryDays', 'daysToExpiry', 'shelfDaysLeft']);
      var expiryDays = daysRaw != null ? num(daysRaw) : null;
      if (expiryDays == null) {
        var dateRaw = pickField(b, ['expiryDate', 'expireDate', 'bestBefore', 'expiry']);
        if (typeof dateRaw === 'number') expiryDays = dateRaw;
        else if (dateRaw != null) expiryDays = dayDiffFrom(dateRaw, opts.today);
      }
      var branchRaw = pickField(b, ['branchId', 'branch', 'warehouseId', 'warehouse']);
      return {
        id: pickField(b, ['id', 'batchNo', 'lotNo', 'lot']),
        qty: Math.max(0, num(pickField(b, ['qty', 'stock', 'onHand']), 0)),
        expiryDays: expiryDays,
        branchId: branchRaw == null ? null : String(branchRaw)
      };
    });
  }
  function capacityFieldsOf(it) {
    var sizeRaw = pickField(it, ['size', 'volumePerUnit', 'spacePerUnit', 'volume']);
    var energyRaw = pickField(it, ['energyPerUnit', 'kwhPerUnit', 'energyKwhPerUnit']);
    var maxRaw = pickField(it, ['maxOrderQty', 'maxBuy']);
    var leftRaw = pickField(it, ['capacityLeft', 'remainingCapacity']);
    var totalRaw = pickField(it, ['capacityTotal', 'maxStock']);
    return {
      size: sizeRaw == null ? 1 : Math.max(0, num(sizeRaw)),
      minutesPerUnit: Math.max(0, num(pickField(it, ['minutesPerUnit', 'prepMinutesPerUnit', 'handlingMinutesPerUnit']), 0)),
      energyPerUnit: energyRaw == null ? null : Math.max(0, num(energyRaw)),
      maxOrderQty: maxRaw == null ? null : Math.max(0, Math.floor(num(maxRaw))),
      capacityLeft: leftRaw == null ? null : Math.max(0, num(leftRaw)),
      capacityTotal: totalRaw == null ? null : Math.max(0, num(totalRaw))
    };
  }
  function decisionFields(it, opts) {
    it = it || {};
    return { supplierOffers: normalizeOffers(it), branchStock: normalizeBranchStock(it),
      batches: normalizeBatches(it, opts || {}), capacity: capacityFieldsOf(it) };
  }
  /* هدر FEFO: أقصى فائض تراكمي عن الطلب لحد كل تاريخ صلاحية — اللي مش هيتلحق يتباع */
  function batchAnalysis(batches, daily, branchId) {
    var list = (batches || []).filter(function (b) { return b.qty > 0; });
    var unassignedQty = 0;
    if (branchId && list.some(function (b) { return b.branchId; })) {
      unassignedQty = list.filter(function (b) { return !b.branchId; })
        .reduce(function (a, b) { return a + b.qty; }, 0);
      list = list.filter(function (b) { return b.branchId === String(branchId); });
    }
    var sorted = list.slice().sort(function (a, b) {
      var ea = a.expiryDays == null ? Infinity : a.expiryDays;
      var eb = b.expiryDays == null ? Infinity : b.expiryDays;
      return ea - eb;
    });
    var cum = 0, waste = 0, expired = 0, total = 0;
    var rows = sorted.map(function (b) {
      cum += b.qty; total += b.qty;
      if (b.expiryDays != null) {
        waste = Math.max(waste, cum - Math.max(0, num(daily)) * Math.max(0, b.expiryDays));
        if (b.expiryDays < 0) expired += b.qty;
      }
      return { id: b.id, qty: b.qty, expiryDays: b.expiryDays, branchId: b.branchId,
        cumulativeQty: cum, wasteAfter: Math.min(total, Math.max(0, waste)) };
    });
    waste = Math.min(total, Math.max(0, waste));
    return { totalQty: total, wasteUnits: Math.round(waste * 100) / 100,
      expiredUnits: expired, sellableQty: Math.round((total - waste) * 100) / 100,
      unassignedQty: unassignedQty, batches: rows };
  }
  function prepareBranch(it, opts) {
    var out = Object.assign({}, it);
    var branches = normalizeBranchStock(it);
    var cap = capacityFieldsOf(it);
    var meta = { branchId: opts.branchId != null && opts.branchId !== '' ? String(opts.branchId) : null,
      branchName: null, branches: branches, branchMissing: false,
      physicalStock: Math.max(0, num(it.stock)), sellableStock: Math.max(0, num(it.stock)),
      stockMismatch: null, capacityLeft: null, dailyAssumedTotal: false,
      batchWasteUnits: null, expiredUnits: 0, batchTotalQty: null, batchMismatch: null,
      batchUnassignedQty: 0, supplierChoice: null, shelfLifeDays: null };
    out.size = cap.size; out.minutesPerUnit = cap.minutesPerUnit;
    if (cap.energyPerUnit != null) out.energyPerUnit = cap.energyPerUnit;
    out.maxOrderQty = cap.maxOrderQty;
    var capLefts = [];
    if (cap.capacityLeft != null) capLefts.push(cap.capacityLeft);
    if (branches.length) {
      if (meta.branchId) {
        var entry = null;
        branches.forEach(function (b) {
          if (!entry && (b.branchId === meta.branchId || b.name === meta.branchId)) entry = b;
        });
        if (!entry) {
          /* فرع مطلوب ومش مسجل للصنف: رصيد وطلب صفر بدل شراء لفرع غلط */
          meta.branchMissing = true; meta.physicalStock = 0; out.stock = 0;
          out.daily = 0; out.series = null;
        } else {
          meta.branchName = entry.name; meta.physicalStock = entry.stock; out.stock = entry.stock;
          if (entry.capacityLeft != null) capLefts.push(entry.capacityLeft);
          if (entry.daily != null) {
            var denom = num(it.daily) > 0 ? num(it.daily)
              : (Array.isArray(it.series) && it.series.length
                ? it.series.reduce(function (a, x) { return a + Math.max(0, num(x)); }, 0) / it.series.length : 0);
            if (Array.isArray(it.series) && denom > 0) {
              var scale = entry.daily / denom;
              out.series = it.series.map(function (x) { return Math.max(0, num(x)) * scale; });
            } else if (Array.isArray(it.series) && entry.daily === 0) {
              out.series = it.series.map(function () { return 0; });
            } else out.series = null;
            out.daily = entry.daily;
          } else meta.dailyAssumedTotal = true;
        }
      } else {
        var sum = branches.reduce(function (a, b) { return a + b.stock; }, 0);
        meta.stockMismatch = round2(sum - num(it.stock));
        meta.physicalStock = sum; out.stock = sum;
        if (branches.every(function (b) { return b.capacityLeft != null; }))
          capLefts.push(branches.reduce(function (a, b) { return a + b.capacityLeft; }, 0));
      }
    }
    if (cap.capacityTotal != null) capLefts.push(Math.max(0, cap.capacityTotal - meta.physicalStock));
    meta.capacityLeft = capLefts.length ? Math.floor(Math.min.apply(null, capLefts)) : null;
    out.capacityLeft = meta.capacityLeft;
    meta.sellableStock = meta.physicalStock;
    out.decisionMeta = meta;
    return out;
  }
  function resolveStockAndExpiry(out, daily, opts) {
    var meta = out.decisionMeta;
    var batches = normalizeBatches(out, opts);
    var lead = Math.max(0, num(out.lead, 7));
    var shelfRaw = pickField(out, ['shelfLifeDays', 'shelfLife']);
    var shelf = shelfRaw == null ? null : Math.max(0, num(shelfRaw));
    meta.shelfLifeDays = shelf;
    /* expiryDays ممكن تيجي تاريخًا نصيًا (YYYY-MM-DD) من شاشات الأصناف —
       تحويلها برقم كان بيطلع صفر ويقفل الشراء كله. التاريخ يتحسب أيامًا لحدّه. */
    var legacyExpiry = out.expiryDays != null && /^\d{4}-\d{2}-\d{2}/.test(String(out.expiryDays))
      ? dayDiffFrom(out.expiryDays, opts.today)
      : out.expiryDays != null && String(out.expiryDays).trim() !== '' && isFinite(Number(out.expiryDays)) ? num(out.expiryDays)
      : hasNum(out.expiryDaysCalc) ? num(out.expiryDaysCalc)
      : typeof out.expiry === 'number' ? out.expiry
      : out.expiry != null && /^\d{4}-\d{2}-\d{2}/.test(String(out.expiry)) ? dayDiffFrom(out.expiry, opts.today)
      : out.expiryDate != null ? dayDiffFrom(out.expiryDate, opts.today) : null;
    meta.legacyExpiryDays = legacyExpiry;
    if (batches.length) {
      var ba = batchAnalysis(batches, daily, meta.branchId);
      meta.batchTotalQty = ba.totalQty; meta.batchWasteUnits = ba.wasteUnits;
      meta.expiredUnits = ba.expiredUnits; meta.batchUnassignedQty = ba.unassignedQty;
      meta.batchMismatch = round2(ba.totalQty - meta.physicalStock);
      meta.batches = ba.batches;
      var nonBatch = Math.max(0, meta.physicalStock - ba.totalQty);
      meta.sellableStock = Math.min(meta.physicalStock, nonBatch + ba.sellableQty);
      out.stock = meta.sellableStock;
      /* الشراء الجديد مش وارث صلاحية الدفعات القديمة — سقفه عمره هو بس */
      out.expiryDays = shelf != null ? lead + shelf : null;
    } else {
      meta.sellableStock = meta.physicalStock; out.stock = meta.physicalStock;
      out.expiryDays = legacyExpiry != null && shelf != null
        ? Math.min(legacyExpiry, lead + shelf)
        : legacyExpiry != null ? legacyExpiry
        : shelf != null ? lead + shelf : null;
    }
    return out;
  }
  function evaluateOffer(it, f, offer, horizon, z, rate, supplierShare, opts) {
    var price = Math.max(0, num(it.price));
    var lead = offer.lead != null ? offer.lead : Math.max(0, num(it.lead, 7));
    var expiryDays = offer.shelfLifeDays != null ? lead + offer.shelfLifeDays : it.expiryDays;
    var maxOrderQty = it.maxOrderQty;
    if (offer.maxQty != null) maxOrderQty = maxOrderQty == null ? offer.maxQty : Math.min(maxOrderQty, offer.maxQty);
    var breakOptions = [0].concat(offer.priceBreaks.map(function (b) { return b.minQty; }));
    var best = null;
    breakOptions.forEach(function (breakMin) {
      var temp = { stock: it.stock, onOrder: onOrderOf(it), lead: lead, expiryDays: expiryDays,
        moq: Math.max(offer.moq, breakMin),
        packSize: offer.packSize != null ? offer.packSize : it.packSize,
        capacityLeft: it.capacityLeft, maxOrderQty: maxOrderQty };
      temp.cost = offer.cost; temp.price = it.price;
      var nc = needCalc(temp, f, horizon, z, opts);
      if (nc.moqBlocked) return;
      var qty = adjustBuyQty(nc.orderCap, nc);
      var needZero = !(nc.orderCap > 0);
      var qtyEval = qty > 0 ? qty : Math.max(nc.effectiveMoq, nc.pack, 1);
      if (!needZero && qty <= 0) return;
      var costInfo = offerCostAt(offer, qtyEval);
      if (breakMin > 0 && qtyEval < breakMin) return;
      var fixedShare = offer.lineFixedCost +
        (offer.supplierFixedCost > 0
          ? (supplierShare[offer.supplier] != null ? supplierShare[offer.supplier] : offer.supplierFixedCost) : 0);
      var pc = protectedCalc({ stock: Math.max(0, num(it.stock)) + onOrderOf(it), buy: qtyEval, daily: f.daily, sd: f.sd, se: f.se,
        lead: lead, horizonDays: horizon, expiryDays: expiryDays, unitMargin: price - costInfo.cost });
      var liq = rowLiquidity(qtyEval * costInfo.cost, it.stock, qtyEval, f.daily, lead, horizon, rate);
      var cand = { offer: offer, supplier: offer.supplier, name: offer.name, cost: costInfo.cost,
        breakMinQty: costInfo.breakMinQty, lead: lead, qty: qtyEval, needZero: needZero,
        moq: Math.max(offer.moq, costInfo.breakMinQty),
        packSize: temp.packSize, expiryDays: expiryDays, maxOrderQty: maxOrderQty,
        protectedMargin: pc.margin, protectedUnits: pc.units, fixedShare: fixedShare,
        liquidityDiscount: liq.discount,
        effectiveUnitCost: qtyEval > 0 ? (qtyEval * costInfo.cost + fixedShare) / qtyEval : costInfo.cost,
        score: pc.margin - fixedShare - liq.discount, feasible: true, reason: '' };
      if (!best || cand.score > best.score + 1e-9 ||
          (Math.abs(cand.score - best.score) <= 1e-9 && cand.effectiveUnitCost < best.effectiveUnitCost))
        best = cand;
    });
    if (best) return best;
    return { offer: offer, supplier: offer.supplier, name: offer.name, cost: offer.cost,
      lead: lead, feasible: false, score: null, effectiveUnitCost: null,
      reason: 'حد أدنى الطلب أكبر مما يتباع قبل الصلاحية أو ما يسعش في السعة' };
  }
  function chooseSupplierOffers(items, forecasts, opts) {
    opts = opts || {};
    var horizon = Math.max(1, num(opts.horizonDays, 14));
    var z = num(opts.z, 1.65);
    var rate = liquidityRateOf(opts).rate;
    var offersList = items.map(function (it) { return normalizeOffers(it); });
    if (!offersList.some(function (o) { return o.length; })) return items;
    /* ثابتة كل مورد: الأكبر المسجلة له، وبتتوزع على الأصناف اللي اختارته (+ أصناف قديمة عليه) */
    var supplierFixed = {}, legacyCount = {};
    items.forEach(function (it, i) {
      if (offersList[i].length) {
        offersList[i].forEach(function (o) {
          if (o.supplier && o.supplierFixedCost > 0)
            supplierFixed[o.supplier] = Math.max(supplierFixed[o.supplier] || 0, o.supplierFixedCost);
        });
      } else {
        var k = supplierKeyOf(it);
        if (k) {
          legacyCount[k] = (legacyCount[k] || 0) + 1;
          var fx = fixedOf(it);
          if (fx.supplier > 0) supplierFixed[k] = Math.max(supplierFixed[k] || 0, fx.supplier);
        }
      }
    });
    var candidateCount = {};
    offersList.forEach(function (offers) {
      var seen = {};
      offers.forEach(function (o) { if (o.supplier && !seen[o.supplier]) { seen[o.supplier] = 1; candidateCount[o.supplier] = (candidateCount[o.supplier] || 0) + 1; } });
    });
    var shares = {};
    Object.keys(supplierFixed).forEach(function (k) {
      shares[k] = supplierFixed[k] / Math.max(1, (candidateCount[k] || 0) + (legacyCount[k] || 0));
    });
    var chosen = null, prevKey = '', iterations = 0;
    for (var iter = 0; iter < 3; iter++) {
      iterations = iter + 1;
      chosen = items.map(function (it, i) {
        if (!offersList[i].length) return null;
        var alts = offersList[i].map(function (o) {
          if (!o.supplier || o.cost == null)
            return { offer: o, supplier: o.supplier, name: o.name, cost: o.cost, lead: o.lead,
              feasible: false, score: null, effectiveUnitCost: null,
              reason: !o.supplier ? 'العرض من غير مورد' : 'العرض من غير تكلفة' };
          return evaluateOffer(it, forecasts[i], o, horizon, z, rate, shares, opts);
        });
        var feasible = alts.filter(function (a) { return a.feasible; }).sort(function (a, b) {
          return (b.score - a.score) || (a.lead - b.lead) ||
            (a.effectiveUnitCost - b.effectiveUnitCost) ||
            String(a.supplier).localeCompare(String(b.supplier), 'ar');
        });
        return { best: feasible[0] || null, alternatives: alts };
      });
      var key = chosen.map(function (c) { return c && c.best ? c.best.supplier + '@' + c.best.breakMinQty : '-'; }).join('|');
      if (key === prevKey) break;
      prevKey = key;
      var chosenCount = {};
      chosen.forEach(function (c) {
        if (c && c.best) chosenCount[c.best.supplier] = (chosenCount[c.best.supplier] || 0) + 1;
      });
      Object.keys(supplierFixed).forEach(function (k) {
        shares[k] = supplierFixed[k] / Math.max(1, (chosenCount[k] || 0) + (legacyCount[k] || 0));
      });
    }
    items.forEach(function (it, i) {
      if (!offersList[i].length || !chosen[i]) return;
      var meta = it.decisionMeta;
      var alts = chosen[i].alternatives.map(function (a) {
        return { supplier: a.supplier, name: a.name, cost: a.cost, lead: a.lead,
          moq: a.offer ? a.offer.moq : null, feasible: !!a.feasible,
          score: a.score == null ? null : round2(a.score),
          effectiveUnitCost: a.effectiveUnitCost == null ? null : round2(a.effectiveUnitCost),
          evaluatedQty: a.qty || null, reason: a.reason || '' };
      });
      var best = chosen[i].best;
      if (!best) {
        meta.supplierChoice = { chosen: false, supplier: supplierKeyOf(it), alternatives: alts,
          reason: 'مفيش عرض صالح (تكلفة/مورد ناقص أو حد أدنى مش بيتباع قبل الصلاحية/السعة) — فضلنا على بيانات الصنف القديمة',
          method: 'allocation: تقييم كل عرض عند كمية احتياجه، مش سولفر مشترك صنف×فرع×مورد' };
        return;
      }
      var offer = best.offer;
      it.cost = best.cost; it.lead = best.lead;
      it.supplier = offer.supplier; it.supplierName = offer.name;
      it.moq = best.moq; delete it.minOrder; delete it.minOrderQty; delete it.minimumOrder;
      if (offer.packSize != null) it.packSize = offer.packSize;
      it.lineFixedCost = offer.lineFixedCost;
      it.supplierFixedCost = offer.supplierFixedCost;
      delete it.fixedCost; delete it.orderFixedCost; delete it.fixedOrderCost;
      if (offer.shelfLifeDays != null) { meta.shelfLifeDays = offer.shelfLifeDays; it.expiryDays = best.expiryDays; }
      if (best.maxOrderQty != null) it.maxOrderQty = best.maxOrderQty;
      meta.supplierChoice = { chosen: true, supplier: offer.supplier, name: offer.name,
        cost: best.cost, lead: best.lead, moq: best.moq, packSize: it.packSize || 1,
        fixedSupplier: offer.supplierFixedCost, fixedLine: offer.lineFixedCost,
        fixedShare: round2(best.fixedShare), priceBreakMinQty: best.breakMinQty,
        evaluatedQty: best.qty, needZero: best.needZero,
        protectedMargin: round2(best.protectedMargin),
        liquidityDiscount: round2(best.liquidityDiscount),
        effectiveUnitCost: round2(best.effectiveUnitCost), score: round2(best.score),
        alternatives: alts, iterations: iterations,
        method: 'allocation: كل عرض اتقيم عند كمية احتياجه (هامش محمي − ثابتة منسوبة − خصم سيولة) وثابتة المورد اتوزعت على اللي اختاروه؛ الكميات بعد كده من plan/solve. مش أمثلية مشتركة صنف×فرع×مورد.' };
    });
    return items;
  }
  /* تحضير موحد قبل plan/solve/itemFacts: فرع → تنبؤ → دفعات/صلاحية → اختيار مورد.
     بيرجع نسخ — مدخلات المستدعي ما بتتعدلش. */
  function prepareItems(items, opts) {
    opts = opts || {};
    var prepared = (items || []).map(function (it) {
      var out = prepareBranch(it || {}, opts);
      /* a15: المدة والمعدل بمصدرهما قبل أي حساب — مورد/leadCalc/dailyCalc
         بيوصلوا هنا بدل ما الصنف يقع في افتراضي صامت أو صفر مخزّن */
      var li = resolveLead(out, opts);
      /* مصدر جاي من طبقة البيانات (مورد/افتراضي معلّم) ما يتلخبطش لـ«من الصنف» */
      if (hasNum(out.lead) && out.leadSource)
        li = { lead: Math.max(0, num(out.lead)), label: out.leadSource,
          isDefault: !!out.leadIsDefault, source: out.leadIsDefault ? 'default' : 'upstream' };
      if (li.lead != null) out.lead = li.lead;
      out.leadSource = li.label; out.leadIsDefault = li.isDefault;
      out.decisionMeta.leadSource = li.label; out.decisionMeta.leadIsDefault = li.isDefault;
      var di = resolveDaily(out);
      out.dailySource = di.label;
      if (di.daily > 0 && !(num(out.daily) > 0) && !out.decisionMeta.branchMissing) out.daily = di.daily;
      out.dataDiagnosis = missingData(out, opts);
      return out;
    });
    var forecasts = forecastAll(prepared);
    prepared.forEach(function (it, i) {
      if (forecasts[i].fallbackOnly && it.dailySource &&
          forecasts[i].basis === 'معدل مسجل يدويًا') forecasts[i].basis = it.dailySource;
    });
    prepared.forEach(function (it, i) { resolveStockAndExpiry(it, forecasts[i].daily, opts); });
    chooseSupplierOffers(prepared, forecasts, opts);
    return { items: prepared, forecasts: forecasts,
      branchId: opts.branchId != null && opts.branchId !== '' ? String(opts.branchId) : null };
  }
  /* متغيرات صنف×فرع×مورد للمراجعة والتوزيع — طبقة عرض/allocation، مش حل مشترك */
  function expandVariants(items, opts) {
    opts = opts || {};
    var variants = [];
    (items || []).forEach(function (it) {
      var branches = normalizeBranchStock(it);
      var offers = normalizeOffers(it);
      var batches = normalizeBatches(it, opts);
      (branches.length ? branches : [null]).forEach(function (br) {
        (offers.length ? offers : [null]).forEach(function (o) {
          var ba = batches.length ? batchAnalysis(batches, br && br.daily != null ? br.daily : num(it.daily), br ? br.branchId : null) : null;
          variants.push({
            itemId: it.id, name: it.name,
            branchId: br ? br.branchId : null, branchName: br ? br.name : null,
            stock: br ? br.stock : Math.max(0, num(it.stock)),
            daily: br && br.daily != null ? br.daily : num(it.daily),
            capacityLeft: br ? br.capacityLeft : capacityFieldsOf(it).capacityLeft,
            supplier: o ? o.supplier : supplierKeyOf(it),
            supplierName: o ? o.name : null,
            cost: o ? o.cost : Math.max(0, num(it.cost)),
            lead: o && o.lead != null ? o.lead : Math.max(0, num(it.lead, 7)),
            moq: o ? o.moq : moqOf(it),
            packSize: o && o.packSize != null ? o.packSize : Math.max(1, Math.floor(num(it.packSize, 1))),
            fixedSupplier: o ? o.supplierFixedCost : fixedOf(it).supplier,
            fixedLine: o ? o.lineFixedCost : fixedOf(it).line,
            shelfLifeDays: o ? o.shelfLifeDays : null,
            priceBreaks: o ? o.priceBreaks : [],
            batchWasteUnits: ba ? ba.wasteUnits : null,
            expiredUnits: ba ? ba.expiredUnits : 0
          });
        });
      });
    });
    return { variants: variants, count: variants.length,
      note: 'متغيرات صنف×فرع×مورد للمراجعة والتوزيع. القرار الفعلي: اختيار مورد لكل صنف (allocation) + حل كميات plan/solve، وopts.branchId لحل فرع واحد، وallocate لتوزيع كمية على فروع — مش سولفر مشترك بيدّعي أمثلية كل المتغيرات مع بعض.' };
  }
  function metaReasonBits(meta, capacityCap) {
    var bits = [];
    if (!meta) return bits;
    if (meta.branchMissing) bits.push('الفرع المطلوب مش مسجل للصنف — الرصيد والطلب صفر للفرع ده');
    if (meta.supplierChoice && meta.supplierChoice.chosen && meta.supplierChoice.alternatives.length > 1)
      bits.push('المورد المختار ' + (meta.supplierChoice.name || meta.supplierChoice.supplier) +
        ' بتكلفة ' + meta.supplierChoice.cost + ' ج ومهلة ' + meta.supplierChoice.lead +
        ' يوم بعد مقارنة ' + meta.supplierChoice.alternatives.length + ' عرض' +
        (meta.supplierChoice.priceBreakMinQty > 0 ? ' (خصم كمية من ' + meta.supplierChoice.priceBreakMinQty + ' وحدة)' : ''));
    if (meta.supplierChoice && !meta.supplierChoice.chosen)
      bits.push('مفيش عرض مورد صالح — اتحسب ببيانات الصنف القديمة');
    if (meta.batchWasteUnits > 0)
      bits.push('هدر صلاحية متوقع ' + Math.round(meta.batchWasteUnits * 10) / 10 +
        ' وحدة من الدفعات (FEFO) اتخصم من الرصيد القابل للبيع' +
        (meta.expiredUnits > 0 ? ' منها ' + meta.expiredUnits + ' منتهية فعلًا' : ''));
    if (capacityCap != null && isFinite(capacityCap))
      bits.push('سقف سعة/طاقة الصنف ' + capacityCap + ' وحدة');
    if (meta.stockMismatch)
      bits.push('مجموع أرصدة الفروع مختلف عن رصيد الصنف المسجل بـ' + meta.stockMismatch + ' — اتحسب بمجموع الفروع');
    if (meta.batchMismatch)
      bits.push('مجموع الدفعات مختلف عن الرصيد بـ' + meta.batchMismatch + ' — الجزء من غير دفعة اتحسب غير منتهي');
    if (meta.batchUnassignedQty > 0)
      bits.push(meta.batchUnassignedQty + ' وحدة دفعات من غير فرع مسجل ما اتحسبتش لفرع «' + meta.branchId + '»');
    return bits;
  }

  /* خطة شراء واحدة بقيود (جشعة مرتبة بالأولوية — السولفر هو المحسّن، ودي خطة بسيطة معلنة).
     items: [{id,name,cat,cost,price,stock,lead,expiryDays,size,series,daily,packSize,moq,fixedCost,supplier}]
     opts: {cash, space, horizonDays, z, orderCost, holdRate, targetMargin, liquidityAnnualRate, weights} */
  function plan(items, opts) {
    opts = opts || {};
    items = items || [];
    var cash = opts.cash == null ? Infinity : Math.max(0, num(opts.cash));
    var space = opts.space == null ? Infinity : Math.max(0, num(opts.space));
    var horizon = Math.max(1, num(opts.horizonDays, 14));
    var z = num(opts.z, 1.65), orderCost = num(opts.orderCost, 150), holdRate = num(opts.holdRate, 0.2);
    var targetMargin = clamp(num(opts.targetMargin, 0.25), 0, 0.9);
    var rateInfo = liquidityRateOf(opts);
    var prep = prepareItems(items, Object.assign({}, opts, { horizonDays: horizon, z: z }));
    items = prep.items;
    var forecasts = prep.forecasts;
    var supplierCounts = {};
    items.forEach(function (it) { var k = supplierKeyOf(it); if (k) supplierCounts[k] = (supplierCounts[k] || 0) + 1; });

    var rows = items.map(function (it, ii) {
      var f = forecasts[ii];
      var nc = needCalc(it, f, horizon, z, opts);
      var cost = Math.max(0, num(it.cost)), price = Math.max(0, num(it.price));
      var H = cost * holdRate;
      var eoq = (f.daily > 0 && H > 0) ? Math.sqrt(2 * f.daily * 365 * orderCost / H) : 0;
      var unitMargin = price - cost;
      var marginPct = price > 0 ? unitMargin / price : 0;
      var suggestedPrice = targetMargin < 1 ? cost / (1 - targetMargin) : price;
      var fx = fixedOf(it);
      var fixedApprox = fx.line + (fx.supplierKey ? fx.supplier / Math.max(1, supplierCounts[fx.supplierKey]) : fx.supplier);
      var urgency = nc.coverDays === Infinity ? 0 : clamp(1 - nc.coverDays / (nc.lead + horizon), 0, 1);
      var cashReturn = cost > 0 ? Math.max(0, unitMargin - fixedApprox / Math.max(1, nc.orderCap)) / cost : 0;
      var w = opts.weights || {};
      var score = urgency * num(w.urgency, 2) + cashReturn * num(w.cashReturn, 1);
      var cls = classifyItem({ stock: nc.stock, cost: cost, daily: f.daily, lead: nc.lead, expiryDays: it.decisionMeta.batchWasteUnits != null ? null : it.expiryDays }, opts);
      return {
        id: it.id, name: it.name, cat: catKeyOf(it) || null, supplier: fx.supplierKey,
        cost: cost, price: price, stock: nc.stock, lead: nc.lead,
        daily: f.daily, rawDaily: f.rawDaily, priorDaily: f.priorDaily, shrinkWeight: f.shrinkWeight,
        dailyLow: f.dailyLow, dailyHigh: f.dailyHigh, sd: f.sd, se: f.se, basis: f.basis,
        confidence: f.confidence, confidenceScore: f.confidenceScore,
        safety: nc.safety, safetyStock: nc.safetyStock, periodDemand: nc.periodDemand,
        needBeforeCaps: nc.needBeforeCaps, needEquation: nc.needEquation, dailyUnit: 'وحدة/يوم',
        demandGross90: it.grossQty90 != null ? num(it.grossQty90) : null,
        demandReturns90: it.returnsQty90 != null ? num(it.returnsQty90) : null,
        demandNet90: it.netQty90 != null ? num(it.netQty90) : null,
        rop: nc.rop, coverDays: nc.coverDays, need: nc.need,
        onOrder: nc.onOrder, inventoryPosition: nc.inventoryPosition,
        needBeforeOnOrder: nc.needBeforeOnOrder, coveredByOnOrder: nc.coveredByOnOrder,
        positionCoverDays: nc.positionCoverDays,
        orderCap: nc.orderCap, expiryCap: nc.expiryCap, expiryTotalCap: nc.expiryTotalCap, expirySurplus: nc.expirySurplus, expiryDays: it.expiryDays != null ? num(it.expiryDays) : null, expiryServiceZ: nc.expiryServiceZ,
        moq: nc.moq, effectiveMoq: nc.effectiveMoq, moqBlocked: nc.moqBlocked, pack: nc.pack,
        fixedLine: fx.line, fixedSupplier: fx.supplier, fixedCostScope: fx.scope,
        eoq: eoq, unitMargin: unitMargin, marginPct: marginPct,
        suggestedPrice: Math.round(suggestedPrice * 100) / 100,
        priceFlag: price > 0 && marginPct < targetMargin ? 'الهامش أقل من المستهدف' : '',
        score: score, size: Math.max(0, num(it.size, 1)),
        minutesPerUnit: Math.max(0, num(it.minutesPerUnit, 0)),
        energyPerUnit: it.energyPerUnit == null ? null : Math.max(0, num(it.energyPerUnit)),
        capacityCap: nc.capacityCap === Infinity ? null : nc.capacityCap,
        capacityBlocked: nc.capacityBlocked,
        branchId: it.decisionMeta.branchId, branchName: it.decisionMeta.branchName,
        physicalStock: it.decisionMeta.physicalStock, sellableStock: nc.stock,
        batchWasteUnits: it.decisionMeta.batchWasteUnits, expiredUnits: it.decisionMeta.expiredUnits,
        supplierName: it.supplierName || null, supplierChoice: it.decisionMeta.supplierChoice,
        leadSource: it.leadSource || null, leadIsDefault: !!it.leadIsDefault,
        dailySource: it.dailySource || null,
        missing: it.dataDiagnosis ? it.dataDiagnosis.missing : [],
        assumptions: it.dataDiagnosis ? it.dataDiagnosis.assumptions : [],
        _meta: it.decisionMeta,
        status: cls.status, isDead: cls.isDead, isSlow: cls.isSlow, isAtRisk: cls.isAtRisk,
        buy: 0, spend: 0, fixedCost: 0, totalCost: 0, protectedUnits: 0, protectedMargin: 0,
        liquidityDiscount: 0, avgCapitalDays: 0, reason: '', _nc: nc
      };
    }).filter(function (r) { return r.daily > 0 && (r.need > 0 || r.coveredByOnOrder > 0 || r.expirySurplus > 0); })
      .sort(function (a, b) { return (b.score - a.score) || String(a.name).localeCompare(String(b.name), 'ar'); });

    var cashLeft = cash, spaceLeft = space, merchandiseSpend = 0, protectedMargin = 0, protectedUnits = 0;
    var minutesLeft = opts.capacityMinutes == null ? Infinity : Math.max(0, num(opts.capacityMinutes));
    var energyLeft = opts.energyBudget == null ? Infinity : Math.max(0, num(opts.energyBudget));
    var unitsLeft = opts.capacityUnits == null ? Infinity : Math.max(0, num(opts.capacityUnits));
    var supplierCharged = {};
    rows.forEach(function (r) {
      var fixedDue = r.fixedLine + (r.supplier && r.fixedSupplier > 0 && !supplierCharged[r.supplier] ? r.fixedSupplier : 0);
      var byCash = r.cost > 0 ? Math.floor(Math.max(0, cashLeft - fixedDue) / r.cost) : r.orderCap;
      var bySpace = r.size > 0 ? Math.floor(spaceLeft / r.size) : r.orderCap;
      var byMinutes = r.minutesPerUnit > 0 ? Math.floor(minutesLeft / r.minutesPerUnit) : r.orderCap;
      var byEnergy = r.energyPerUnit > 0 ? Math.floor(energyLeft / r.energyPerUnit) : r.orderCap;
      var byUnits = Math.floor(unitsLeft);
      r.buy = adjustBuyQty(Math.min(r.orderCap, byCash, bySpace, byMinutes, byEnergy, byUnits), r._nc);
      if (r.buy > 0) {
        r.fixedCost = fixedDue;
        if (r.supplier && r.fixedSupplier > 0) supplierCharged[r.supplier] = true;
      }
      r.spend = round2(r.buy * r.cost);
      var qc = quantityCoverage(r.need, r.buy);
      r.quantityCoveragePct = qc.pct; r.quantityShortfall = qc.shortfall;
      r.quantityCoverage = qc;
      /* الخطة الجشعة بتحترم سقوف الكاش/المساحة/الطاقة وسقف الصنف بالبناء —
         دي جدوى قيود، منفصلة تمامًا عن نسبة تغطية الكمية فوق. */
      r.constraintsFeasible = r.buy <= r.orderCap;
      r.totalCost = round2(r.spend + r.fixedCost);
      cashLeft -= r.totalCost; spaceLeft -= r.buy * r.size; merchandiseSpend += r.spend;
      minutesLeft -= r.buy * r.minutesPerUnit;
      energyLeft -= r.buy * (r.energyPerUnit || 0);
      unitsLeft -= r.buy;
      var pc = protectedCalc({ stock: r.inventoryPosition, buy: r.buy, daily: r.daily, sd: r.sd, se: r.se,
        lead: r.lead, horizonDays: horizon, expiryDays: r.expiryDays, unitMargin: r.unitMargin });
      r.protectedUnits = Math.round(pc.units * 100) / 100;
      r.protectedMargin = round2(pc.margin);
      protectedMargin += pc.margin; protectedUnits += pc.units;
      var liq = rowLiquidity(r.spend, r.stock, r.buy, r.daily, r.lead, horizon, rateInfo.rate);
      r.liquidityDiscount = round2(liq.discount); r.avgCapitalDays = Math.round(liq.avgCapitalDays * 10) / 10;
      var bits = [];
      bits.push('مخزونك يكفي ' + (r.coverDays === Infinity ? 'مدة طويلة' : Math.round(r.coverDays * 10) / 10 + ' يوم'));
      bits.push('نقطة الطلب ' + Math.ceil(r.rop) + ' وحدة');
      if (r.onOrder > 0) bits.push(onOrderBit(r.onOrder, r.need));
      if (r.buy > 0 && r.protectedUnits > 0) bits.push('متوقع يتباع من الشراء ' + Math.round(r.protectedUnits * 10) / 10 + ' وحدة بعد الوصول خلال الأفق');
      if (r.buy > 0 && r.protectedUnits === 0) bits.push('المخزون الحالي مغطي طلب الأفق — الشراء مش هيضيف بيع متوقع في الأفق ده');
      if (r.moqBlocked) bits.push('اتمنع الشراء: حد أدنى الطلب ' + r.effectiveMoq + ' أكبر مما يتباع قبل الصلاحية أو ما يسعش في سعة الفرع/الصنف');
      else if (r.buy < r.need) {
        var limiters = [['الكاش (شامل الثابتة)', byCash], ['المساحة', bySpace],
          ['دقائق التشغيل', byMinutes], ['ميزانية الطاقة', byEnergy], ['طاقة الوحدات', byUnits],
          ['سعة الفرع/الصنف', r.capacityCap == null ? Infinity : r.capacityCap]]
          .sort(function (a, b) { return a[1] - b[1]; });
        bits.push('اتقص من احتياج ' + r.need + ' لـ' + r.buy + ' بسبب ' + limiters[0][0] +
          (r.effectiveMoq > 0 && r.buy === 0 ? ' أو حد أدنى طلب ' + r.effectiveMoq + ' مش متغطي' : ''));
      }
      bits = bits.concat(metaReasonBits(r._meta, r.capacityBlocked ? r.capacityCap : null));
      if (r.buy > r.need && r.effectiveMoq > r.need) bits.push('اترفع لحد أدنى طلب المورد ' + r.effectiveMoq + ' فوق الاحتياج ' + r.need);
      if (r.fixedCost > 0) bits.push('تكلفة ثابتة ' + Math.round(r.fixedCost) + ' ج (' + r.fixedCostScope + ')');
      if (r.expiryCap !== Infinity && r.need >= r.expiryCap && r.expiryCap > 0) bits.push('سقف الصلاحية مطبق');
      if (r.expirySurplus > 0) bits.push('مفيش شراء: الموجود ومركز المخزون ' + r.inventoryPosition + ' فوق سقف الصلاحية الإجمالي ' + r.expiryTotalCap + ' — فائض ' + r.expirySurplus + ' وحدة فوق اللي يتباع قبل انتهاء نافذة الصلاحية، فأي شراء جديد هيبقى هالك');
      if (r.priceFlag) bits.push(r.priceFlag + ' — سعر مقترح ' + r.suggestedPrice + ' ج');
      r.reason = bits.join(' · ');
      delete r._nc; delete r._meta;
    });
    /* سطور الشراء الفعلية قبل المغطاة بأوامر مفتوحة (buy=0) في العرض */
    rows.sort(function (a, b) { return (b.buy > 0) - (a.buy > 0) || (b.score - a.score) || String(a.name).localeCompare(String(b.name), 'ar'); });
    var fixed = fixedTotalsFor(rows.map(function (r) {
      return { buy: r.buy, fixedLine: r.fixedLine, fixedSupplier: r.fixedSupplier, supplierKey: r.supplier };
    }));
    var totalSpend = round2(merchandiseSpend + fixed.total);
    var liquidity = liquiditySummary(rows, rateInfo, merchandiseSpend);
    attachExplanations(rows, cash === Infinity ? null : cash);
    return {
      engine: 'plan', definitionsVersion: DEFINITIONS_VERSION,
      dataDiagnosis: dataDiagnosisOf(items),
      rows: rows, totalSpend: totalSpend, merchandiseSpend: round2(merchandiseSpend),
      fixedCostTotal: fixed.total, fixedCosts: fixed,
      cashLeft: cash === Infinity ? null : round2(cash - totalSpend),
      protectedMargin: round2(protectedMargin), protectedUnits: Math.round(protectedUnits * 100) / 100,
      liquidityDiscount: liquidity.discountEGP, liquidity: liquidity,
      protectedMarginNet: round2(protectedMargin - liquidity.discountEGP - fixed.total),
      horizonDays: horizon, branchId: prep.branchId,
      note: 'الهامش المحمي = مبيعات إضافية متوقعة بسبب الشراء بعد وصوله وخلال الأفق، بعد خصم ما كان هيتباع من المخزون الحالي وبسقف الطلب والصلاحية — تقدير مش ضمان. الصافي بيخصم خصم السيولة المعلن والتكاليف الثابتة.' +
        (prep.branchId ? ' الخطة لفرع/مخزن «' + prep.branchId + '» بس (رصيده وطلبه وسعته).' : '')
    };
  }

  /* سيناريوهات كاش بنفس مصدر الخطة المعروضة:
     - opts.goal أو opts.objectiveConfig أو engine:'objective' → objectivePlan لكل ميزانية
       (عند ميزانية = الكاش الأصلي النتيجة تطابق خطة الهدف المختارة بالظبط).
     - engine:'solve' → solve. غير كده plan الجشعة (توافق خلفي) وengine معلن في كل سطر. */
  function scenarios(items, opts, budgets) {
    opts = opts || {};
    var mode = opts.engine || (opts.goal || opts.objectiveConfig ? 'objective' : 'plan');
    return (budgets || []).map(function (b) {
      var p, effectiveCash = null;
      if (mode === 'objective') {
        var cfg = Object.assign({}, opts.objectiveConfig || opts, { cash: b, skipBaseline: true });
        delete cfg.engine; delete cfg.objectiveConfig;
        var obj = objectivePlan(items, cfg);
        p = obj.plan; effectiveCash = obj.effectiveCash;
      } else if (mode === 'solve') {
        p = solve(items, Object.assign({}, opts, { cash: b }));
      } else {
        p = plan(items, Object.assign({}, opts, { cash: b }));
      }
      return { cash: b, spend: p.totalSpend, merchandiseSpend: p.merchandiseSpend,
        fixedCostTotal: p.fixedCostTotal, protectedMargin: p.protectedMargin,
        protectedMarginNet: p.protectedMarginNet, liquidityDiscount: p.liquidityDiscount,
        cashLeft: p.cashLeft, effectiveCash: effectiveCash, horizonDays: p.horizonDays,
        engine: mode, lines: p.rows.filter(function (r) { return r.buy > 0; }).length };
    });
  }

  /* توزيع كمية شراء على فروع/مخازن: حسب احتياج كل فرع (طلب متوقع في الأفق − مخزونه)
     وبسقف سعة، توزيع صحيح بأكبر باقي — المجموع يساوي الكمية بالظبط أو أقل لو السعات قفلت. */
  function allocate(qty, branches, horizonDays, opts) {
    opts = opts || {};
    qty = Math.max(0, Math.floor(num(qty)));
    var horizon = Math.max(1, num(horizonDays, 14));
    var rows = (branches || []).map(function (b) {
      b = b || {};
      var stock = Math.max(0, num(b.stock != null ? b.stock : b.qty));
      var need = Math.max(0, num(b.daily) * horizon - stock);
      /* capacity القديمة = سعة فاضلة للتوزيع؛ capacityTotal/maxStock = إجمالي سعة الفرع للصنف */
      var capRaw = b.capacityLeft != null ? num(b.capacityLeft)
        : b.capacityTotal != null ? Math.max(0, num(b.capacityTotal) - stock)
        : b.maxStock != null ? Math.max(0, num(b.maxStock) - stock)
        : b.capacity != null ? num(b.capacity) : null;
      var cap = capRaw == null ? Infinity : Math.max(0, Math.floor(capRaw));
      var branchId = b.branchId != null ? String(b.branchId) : b.id != null ? String(b.id) : null;
      return { id: b.id != null ? b.id : branchId, branchId: branchId,
        name: b.name || b.branchName || branchId, daily: Math.max(0, num(b.daily)),
        stock: stock, need: need, cap: cap, capacityLeft: cap === Infinity ? null : cap,
        give: 0, frac: 0 };
    });
    var totalNeed = rows.reduce(function (a, r) { return a + r.need; }, 0);
    if (!qty || !rows.length || totalNeed <= 0) {
      rows.forEach(function (r) { delete r.frac; r.coverAfter = r.daily > 0 ? Math.round(r.stock / r.daily * 10) / 10 : null; });
      return { rows: rows, allocated: 0, left: qty, note: totalNeed <= 0 ? 'مفيش احتياج فرع محسوب — سجّل مبيعات/رصيد لكل فرع الأول (branchStock).' : '' };
    }
    /* byShare: مخزون الفرع مش معروف، فالتوزيع بنسبة الطلب بس من غير سقف احتياج */
    var target = opts.byShare ? Math.min(qty, rows.reduce(function (a, r) { return a + r.cap; }, 0))
      : Math.min(qty, rows.reduce(function (a, r) { return a + Math.min(r.cap, Math.ceil(r.need)); }, 0));
    rows.forEach(function (r) {
      var exact = target * r.need / totalNeed;
      r.give = Math.min(r.cap, Math.floor(exact));
      r.frac = exact - Math.floor(exact);
    });
    var left = target - rows.reduce(function (a, r) { return a + r.give; }, 0);
    rows.slice().sort(function (a, b) { return b.frac - a.frac; }).forEach(function (r) {
      if (left > 0 && r.give < r.cap) { r.give++; left--; }
    });
    /* لو سقف فرع منع، وزّع الباقي على اللي لسه عنده سعة واحتياج */
    var guard = 0;
    while (left > 0 && guard++ < 10000) {
      var cand = rows.filter(function (r) { return r.give < r.cap && (opts.byShare || r.give < Math.ceil(r.need)); })
        .sort(function (a, b) { return (b.need - b.give) - (a.need - a.give); })[0];
      if (!cand) break;
      cand.give++; left--;
    }
    rows.forEach(function (r) {
      r.coverAfter = r.daily > 0 ? Math.round((r.stock + r.give) / r.daily * 10) / 10 : null;
      r.reason = 'طلب ' + Math.round(r.daily * 10) / 10 + '/يوم · مخزون ' + r.stock + ' · احتياج ' + Math.ceil(r.need) + ' في ' + horizon + ' يوم';
      delete r.frac;
    });
    var allocated = rows.reduce(function (a, r) { return a + r.give; }, 0);
    return { rows: rows, allocated: allocated, left: qty - allocated, note: allocated < qty ? 'الباقي ما اتوزعش لأن احتياج/سعة الفروع قفلت.' : '' };
  }

  /* جدولة عمالة بسيطة: موظفين مطلوبين كل يوم من فواتير متوقعة ÷ فواتير الموظف في الوردية،
     وتوزيع المتاحين بالتناوب مع حد أقصى أيام أسبوعيًا — اقتراح يتراجع يدويًا، مش أمر. */
  function staffPlan(days, staff, opts) {
    opts = opts || {};
    var perStaff = Math.max(1, num(opts.invoicesPerStaff, 40));
    var maxDays = clamp(Math.floor(num(opts.maxDaysPerWeek, 6)), 1, 7);
    var names = (staff || []).map(function (s) { return typeof s === 'string' ? s : (s && s.name) || ''; }).filter(Boolean);
    var assigned = {}; names.forEach(function (n) { assigned[n] = 0; });
    var rows = (days || []).map(function (d) {
      var expected = Math.max(0, num(d.expectedInvoices));
      var need = expected > 0 ? Math.max(1, Math.ceil(expected / perStaff)) : 0;
      var crew = names.slice().sort(function (a, b) { return assigned[a] - assigned[b]; })
        .filter(function (n) { return assigned[n] < maxDays; }).slice(0, need);
      crew.forEach(function (n) { assigned[n]++; });
      return { day: d.day, expectedInvoices: Math.round(expected), need: need, crew: crew, short: Math.max(0, need - crew.length) };
    });
    return { rows: rows, assigned: assigned, note: 'على أساس ' + perStaff + ' فاتورة للموظف في الوردية وحد ' + maxDays + ' أيام أسبوعيًا — عدّل الرقم حسب محلك.' };
  }

  /* مسار توصيل: أقرب جار + تحسين 2-opt على إحداثيات (x,y) أو (lat,lng).
     المسافة وحدات إحداثية تقريبية للترتيب، مش كيلومترات طريق حقيقية. */
  function route(stops, start) {
    var pts = (stops || []).filter(function (s) {
      if (!s) return false;
      var x = s.x != null ? s.x : s.lng, y = s.y != null ? s.y : s.lat;
      return x != null && y != null && isFinite(Number(x)) && isFinite(Number(y));
    })
      .map(function (s) { return { id: s.id, name: s.name, x: num(s.x != null ? s.x : s.lng), y: num(s.y != null ? s.y : s.lat) }; });
    if (!pts.length) return { order: [], distance: 0, note: 'محتاج إحداثيات لكل نقطة توصيل.' };
    var from = start ? { x: num(start.x != null ? start.x : start.lng), y: num(start.y != null ? start.y : start.lat) } : pts[0];
    function dist(a, b) { var dx = a.x - b.x, dy = a.y - b.y; return Math.sqrt(dx * dx + dy * dy); }
    var rest = start ? pts.slice() : pts.slice(1), order = start ? [] : [pts[0]], cur = from;
    while (rest.length) {
      var bi = 0;
      for (var i = 1; i < rest.length; i++) if (dist(cur, rest[i]) < dist(cur, rest[bi])) bi = i;
      cur = rest.splice(bi, 1)[0]; order.push(cur);
    }
    function total(o) { var t = dist(from, o[0]); for (var i = 1; i < o.length; i++) t += dist(o[i - 1], o[i]); return t; }
    var improved = true, guard = 0;
    while (improved && guard++ < 50) {
      improved = false;
      for (var a = 0; a < order.length - 1; a++) for (var b = a + 2; b < order.length; b++) {
        var cand = order.slice(0, a + 1).concat(order.slice(a + 1, b + 1).reverse(), order.slice(b + 1));
        if (total(cand) < total(order) - 1e-9) { order = cand; improved = true; }
      }
    }
    return { order: order, distance: Math.round(total(order) * 1000) / 1000, note: 'ترتيب تقريبي بالإحداثيات — الطريق الفعلي يتراجع على الخريطة.' };
  }

  /* ---------- إثبات القيمة والتنبيهات اليومية ----------
     كل رقم هنا تقدير من بيانات المحل الفعلية بمعدل البيع الحالي، ومعلن كده — مش وعد توفير. */
  function itemFacts(items, opts) {
    opts = opts || {};
    items = items || [];
    var horizon = Math.max(1, num(opts.horizonDays, 14));
    var targetMargin = clamp(num(opts.targetMargin, 0.25), 0, 0.9);
    var prep = prepareItems(items, Object.assign({}, opts, { horizonDays: horizon }));
    items = prep.items;
    var forecasts = prep.forecasts;
    return items.map(function (it, ii) {
      var f = forecasts[ii];
      var meta = it.decisionMeta;
      /* stock هنا القابل للبيع (بعد هدر الدفعات) للحساب؛ الفعلي في physicalStock والمخرجات */
      var stock = Math.max(0, num(it.stock)), cost = Math.max(0, num(it.cost)), price = Math.max(0, num(it.price));
      var lead = Math.max(0, num(it.lead, 7));
      var margin = price - cost;
      var cls = classifyItem({ stock: stock, cost: cost, daily: f.daily, lead: lead, expiryDays: it.decisionMeta.batchWasteUnits != null ? null : it.expiryDays }, opts);
      /* هامش مهدد: نقص متوقع قبل وصول طلب يتعمل النهاردة (بعدم يقين الطلب) × هامش موجب.
         ده تعرّض قائم؛ الشراء النهاردة بيحمي ما بعد الوصول ومش بيلغي نفاد فترة التوريد. */
      var w = demandWindow({ daily: f.daily, sd: f.sd, se: f.se, lead: lead, horizonDays: horizon, expiryDays: meta.batchWasteUnits != null ? null : it.expiryDays });
      var expectedShort = expectedShortfall(stock, w.mu1, w.sigma1);
      var stockoutRisk = expectedShort * Math.max(0, margin);
      var suggested = targetMargin < 1 ? cost / (1 - targetMargin) : price;
      var marginUplift30 = (price > 0 && margin / price < targetMargin && suggested > price)
        ? (suggested - price) * f.daily * 30 : 0;
      /* بدفعات مسجلة: الهدر FEFO أدق من سقف الصلاحية الإجمالي القديم */
      var wasteUnits = meta.batchWasteUnits != null ? meta.batchWasteUnits : cls.wasteUnits;
      return {
        id: it.id, name: it.name, cat: catKeyOf(it) || null, supplier: supplierKeyOf(it),
        supplierName: it.supplierName || null, supplierChoice: meta.supplierChoice,
        branchId: meta.branchId, branchName: meta.branchName,
        stock: meta.physicalStock, physicalStock: meta.physicalStock, sellableStock: stock,
        batchWasteUnits: meta.batchWasteUnits, expiredUnits: meta.expiredUnits,
        capacityLeft: meta.capacityLeft,
        cost: cost, price: price, lead: lead,
        expiryDays: it.expiryDays != null ? num(it.expiryDays) : null,
        daily: f.daily, rawDaily: f.rawDaily, priorDaily: f.priorDaily, shrinkWeight: f.shrinkWeight,
        dailyLow: f.dailyLow, dailyHigh: f.dailyHigh, sd: f.sd, se: f.se,
        confidence: f.confidence, confidenceScore: f.confidenceScore, basis: f.basis,
        coverDays: cls.coverDays, onOrder: onOrderOf(it),
        inventoryPosition: stock + onOrderOf(it),
        positionCoverDays: f.daily > 0 ? (stock + onOrderOf(it)) / f.daily : Infinity,
        margin: margin,
        status: cls.status, statusLabel: cls.statusLabel,
        isDead: cls.isDead, isSlow: cls.isSlow, isAtRisk: cls.isAtRisk, isExpiryRisk: wasteUnits > 0,
        tiedCash: cls.tiedCash, excessUnits: cls.excessUnits, stockoutRisk: stockoutRisk,
        shortUnits: cls.shortUnits, expectedShortUnits: expectedShort,
        wasteRisk: wasteUnits * cost, wasteUnits: wasteUnits, marginUplift30: marginUplift30,
        suggestedPrice: Math.round(suggested * 100) / 100, horizon: horizon,
        thresholds: cls.thresholds
      };
    });
  }

  function valueReport(items, opts) {
    opts = opts || {};
    var facts = itemFacts(items, opts);
    /* نفس مصدر خطة الشراء المعروضة لو اتطلب: goal/engine:'objective'|'solve'، وإلا plan */
    var p, engine = opts.engine || (opts.goal ? 'objective' : 'plan');
    if (engine === 'objective') p = objectivePlan(items, opts).plan;
    else if (engine === 'solve') p = solve(items, opts);
    else { engine = 'plan'; p = plan(items, opts); }
    function sum(k) { return round2(facts.reduce(function (a, r) { return a + r[k]; }, 0)); }
    function count(fn) { return facts.filter(fn).length; }
    var tied = facts.filter(function (r) { return r.tiedCash > 0; })
      .sort(function (a, b) { return b.tiedCash - a.tiedCash; });
    var deadTop = facts.filter(function (r) { return r.isDead && r.tiedCash > 0; })
      .sort(function (a, b) { return b.tiedCash - a.tiedCash; }).slice(0, 5);
    return {
      definitionsVersion: DEFINITIONS_VERSION, thresholds: facts.length ? facts[0].thresholds : THRESHOLDS,
      tiedCash: sum('tiedCash'),
      /* deadCount بالتعريف الموحد (راكد فعلًا). الرقم القديم (أي زيادة محبوسة) اسمه excessCount. */
      deadCount: count(function (r) { return r.isDead; }),
      slowCount: count(function (r) { return r.isSlow; }),
      excessCount: tied.length, tiedCount: tied.length,
      atRiskCount: count(function (r) { return r.isAtRisk; }),
      expiryRiskCount: count(function (r) { return r.isExpiryRisk; }),
      tiedTop: tied.slice(0, 5), deadTop: deadTop,
      stockoutRisk: sum('stockoutRisk'),
      stockoutCount: count(function (r) { return r.isAtRisk; }),
      wasteRisk: sum('wasteRisk'),
      marginUplift30: sum('marginUplift30'),
      protectedMargin: p.protectedMargin, protectedMarginNet: p.protectedMarginNet,
      liquidityDiscount: p.liquidityDiscount, fixedCostTotal: p.fixedCostTotal,
      planSpend: p.totalSpend, planEngine: engine,
      note: 'كل الأرقام تقديرات من معدل بيعك الحالي بعد انكماش البيانات الضعيفة وبياناتك المسجلة — بتتغير مع البيع الفعلي، ومش وعد بتوفير. راكد/بطيء/مهدد بالتعريفات الموحدة في DEFINITIONS.'
    };
  }

  /* تنبيهات مرتبة بالأثر المالي، وكل تنبيه بإجراء واحد واضح — التصنيف من classifyItem بس */
  function alerts(items, opts) {
    var facts = itemFacts(items, opts);
    var out = [];
    facts.forEach(function (r) {
      if (r.isAtRisk) out.push({
        kind: 'stockout', status: r.status, id: r.id, item: r.name, impact: Math.round(r.stockoutRisk),
        title: r.name + ' مهدد يخلص قبل ما الطلب يوصل',
        detail: 'مخزونك يكفي ' + Math.round(r.coverDays * 10) / 10 + ' يوم والتوريد بياخد ' + r.lead +
          ' يوم — نقص متوقع ' + Math.round(r.expectedShortUnits * 10) / 10 + ' وحدة وهامش مهدد تقديري ' + Math.round(r.stockoutRisk) +
          ' ج. الطلب النهاردة بيحمي مبيعات ما بعد الوصول، مش نفاد فترة التوريد نفسها',
        action: 'اطلب دلوقتي', go: 'brain'
      });
      if (r.isExpiryRisk) out.push({
        kind: 'expiry', status: r.status, id: r.id, item: r.name, impact: Math.round(r.wasteRisk),
        title: r.name + ' معرض يبوظ قبل ما يتباع',
        detail: 'بمعدل بيعك الحالي فيه ' + Math.round(r.wasteUnits) + ' وحدة قيمتها ' + Math.round(r.wasteRisk) + ' ج مش هتتلحق قبل الصلاحية',
        action: 'اعمل عرض أو تخفيض', go: 'stock'
      });
      if (r.isDead && r.tiedCash > 0) out.push({
        kind: 'dead', status: r.status, id: r.id, item: r.name, impact: Math.round(r.tiedCash),
        title: r.name + ' راكد' + (r.daily === 0 ? ' من غير بيع مسجل' : ' — تغطية ' + Math.round(r.coverDays) + ' يوم'),
        detail: 'محبوس في زيادته ' + Math.round(r.tiedCash) + ' ج على الرف (' + DEFINITIONS.dead.description + ')',
        action: 'حرّكه بعرض أو رجّعه للمورد', go: 'stock'
      });
      else if (r.isSlow && r.tiedCash > 0) out.push({
        kind: 'slow', status: r.status, id: r.id, item: r.name, impact: Math.round(r.tiedCash),
        title: r.name + ' بطيء — مخزونه زيادة عن اللزوم',
        detail: 'تغطية ' + Math.round(r.coverDays) + ' يوم — الزيادة فوق ' + r.thresholds.slowCoverDays + ' يوم محبوس فيها ' + Math.round(r.tiedCash) + ' ج',
        action: 'وقف الطلب لحد ما ينزل', go: 'stock'
      });
      if (r.marginUplift30 > 0) out.push({
        kind: 'margin', status: r.status, id: r.id, item: r.name, impact: Math.round(r.marginUplift30),
        title: 'هامش ' + r.name + ' أقل من المستهدف',
        detail: 'سعر مقترح ' + r.suggestedPrice + ' ج بدل ' + r.price + ' ج — فرق تقديري ' + Math.round(r.marginUplift30) + ' ج/شهر بمعدل بيعك لو البيع استمر بنفس المعدل',
        action: 'راجع السعر', go: 'stock'
      });
    });
    return out.sort(function (a, b) { return (b.impact - a.impact) || String(a.item).localeCompare(String(b.item), 'ar'); });
  }

  /* ---------- استيراد بداية أسرع: لصق من إكسل/CSV + تحقق قبل الحفظ ---------- */
  function cleanNum(v) {
    var s = String(v == null ? '' : v)
      .replace(/[٠-٩]/g, function (c) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(c)); })
      .replace(/[۰-۹]/g, function (c) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(c)); })
      .replace(/[,\u066C](?=\d{3}\b)/g, '') /* فاصل آلاف */
      .replace(/\u066B/g, '.') /* فاصلة عشرية عربي */
      .replace(/[^\d.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }

  /* نص ملصوق → رأس + صفوف. الفاصل بيتخمن: تاب (لصق إكسل) أو ; أو , */
  function parsePaste(text) {
    var lines = String(text || '').replace(/\r\n?/g, '\n').split('\n')
      .filter(function (l) { return l.trim() !== ''; });
    if (!lines.length) return { head: [], rows: [], errors: ['مفيش بيانات ملصوقة.'] };
    var delims = ['\t', ';', ','];
    var delim = delims.map(function (d) {
      return { d: d, n: lines.reduce(function (a, l) { return a + l.split(d).length - 1; }, 0) };
    }).sort(function (a, b) { return b.n - a.n; })[0];
    if (!delim.n) return { head: [], rows: [], errors: ['مش لاقي أعمدة — الصق من إكسل مباشرة أو افصل الأعمدة بتاب أو فاصلة.'] };
    var aoa = lines.map(function (l) {
      return l.split(delim.d).map(function (c) { return c.trim().replace(/^"|"$/g, ''); });
    });
    /* أول صف رأس لو فيه خلية نصية مش رقم في أول عمودين */
    var first = aoa[0];
    var hasHead = first.filter(function (c) { return c !== '' && isNaN(cleanNum(c)); }).length >= 2 &&
      aoa.length > 1 && aoa[1].some(function (c) { return !isNaN(cleanNum(c)); });
    return {
      head: hasHead ? first : first.map(function (_, i) { return 'عمود ' + (i + 1); }),
      rows: hasHead ? aoa.slice(1) : aoa,
      errors: []
    };
  }

  /* تحقق صفوف أصناف قبل الحفظ: أخطاء تمنع، وتحذيرات تعدي — من غير حفظ أي حاجة */
  function validateItems(rows, map, existingNames) {
    var seen = {};
    (existingNames || []).forEach(function (n) { seen[String(n || '').trim().toLowerCase()] = true; });
    var errors = [], warnings = [], ok = 0;
    function get(row, key) { var ix = map ? map[key] : -1; return ix >= 0 ? row[ix] : ''; }
    (rows || []).forEach(function (row, ri) {
      var line = ri + 2;
      var name = String(get(row, 'name') || '').trim();
      if (!name) { errors.push('صف ' + line + ': الاسم فاضي'); return; }
      var cost = cleanNum(get(row, 'cost'));
      if (isNaN(cost) || cost <= 0) { errors.push('صف ' + line + ' (' + name + '): التكلفة صفر أو مش رقم'); return; }
      var price = cleanNum(get(row, 'price'));
      var stock = cleanNum(get(row, 'stock'));
      if (!isNaN(stock) && stock < 0) { errors.push('صف ' + line + ' (' + name + '): الكمية سالبة'); return; }
      if (!isNaN(price) && price > 0 && price < cost)
        warnings.push('صف ' + line + ' (' + name + '): سعر البيع أقل من التكلفة — هتخسر في كل وحدة');
      if (isNaN(price) || price <= 0)
        warnings.push('صف ' + line + ' (' + name + '): مفيش سعر بيع — هيتحسب تكلفة + 25٪');
      var key = name.toLowerCase();
      if (seen[key]) warnings.push('صف ' + line + ' (' + name + '): الاسم موجود أصلًا — هيتضاف كصنف جديد مكرر');
      seen[key] = true;
      ok++;
    });
    return { ok: ok, errors: errors, warnings: warnings };
  }

  /* ---------- موجة 5: إعداد قرار منظم (هدف/قيود/مقايضة) على طريقة DIOS ----------
     الهدف بيغير أوزان الأولوية ومستوى الخدمة والأفق والكاش الفعلي — الخطة بتتغير فعليًا،
     والفرق عن الخطة المتوازنة بيتشرح بالأرقام. */
  var GOALS = {
    profit: { label: 'أعلى ربح', weights: { urgency: 0.5, cashReturn: 3 }, z: 1.28, horizon: 14, targetMargin: 0.35, cashUse: 1 },
    availability: { label: 'توافر على الرف', weights: { urgency: 3, cashReturn: 0.2 }, z: 2.05, horizon: 21, targetMargin: 0.2, cashUse: 1 },
    liquidity: { label: 'سيولة وكاش حر', weights: { urgency: 1.5, cashReturn: 1.5 }, z: 1.0, horizon: 7, targetMargin: 0.25, cashUse: 0.6 },
    balanced: { label: 'متوازن', weights: { urgency: 2, cashReturn: 1 }, z: 1.65, horizon: 14, targetMargin: 0.25, cashUse: 1 }
  };
  /* المقايضة 0..1 بتقوّي أبعاد الهدف الأساسي في أوزان السولفر فعلًا بمعامل معلن
     factor=0.6+0.8×tradeoff (0.6 خفيفة … 1.4 قوية) قبل التطبيع جوه solve. */
  var GOAL_DIMS = { profit: ['profit'], availability: ['availability', 'delivery'],
    liquidity: ['liquidity'], balanced: ['profit', 'availability'] };
  function objectivePlan(items, config) {
    config = config || {};
    var goalKey = GOALS[config.goal] ? config.goal : 'balanced';
    var g = GOALS[goalKey];
    var trade = clamp(num(config.tradeoff, 0.5), 0, 1);
    var tradeFactor = 0.6 + 0.8 * trade;
    var uw = config.weights || {};
    var requestedW = {
      profit: clamp(num(uw.profit, goalKey === 'profit' ? 60 : 34), 0, 100),
      availability: clamp(num(uw.availability, goalKey === 'availability' ? 60 : 33), 0, 100),
      liquidity: clamp(num(uw.liquidity, goalKey === 'liquidity' ? 60 : 33), 0, 100),
      energy: clamp(num(uw.energy, 10), 0, 100),
      delivery: clamp(num(uw.delivery, goalKey === 'availability' ? 20 : 10), 0, 100)
    };
    var rawW = Object.assign({}, requestedW);
    GOAL_DIMS[goalKey].forEach(function (d) { rawW[d] *= tradeFactor; });
    var wSum = Math.max(1, rawW.profit + rawW.availability + rawW.liquidity + rawW.energy + rawW.delivery);
    var wAvail = rawW.availability / wSum, wLiq = rawW.liquidity / wSum;
    var cash = config.cash == null ? null : Math.max(0, num(config.cash));
    var cashUseFrac = Math.max(0.35, Math.min(1, g.cashUse - wLiq * 0.35 * trade));
    var opts = {
      cash: cash == null ? undefined : cash * cashUseFrac,
      space: config.space == null || config.space === '' ? undefined : Math.max(0, num(config.space)),
      horizonDays: Math.max(5, Math.round(g.horizon * (0.8 + wAvail * 0.7))),
      z: g.z + wAvail * 0.5, targetMargin: g.targetMargin
    };
    var shared = { space: opts.space, capacityMinutes: config.capacityMinutes,
      capacityUnits: config.capacityUnits, energyBudget: config.energyBudget,
      branchId: config.branchId, today: config.today,
      energyPrice: config.energyPrice, holdRate: config.holdRate,
      liquidityAnnualRate: config.liquidityAnnualRate, capitalCostRate: config.capitalCostRate,
      liquidityScale: config.liquidityScale, availabilityTarget: config.availabilityTarget,
      slowDays: config.slowDays, deadCoverDays: config.deadCoverDays,
      suppliers: config.suppliers, defaultLead: config.defaultLead,
      expiryServiceZ: config.expiryServiceZ,
      timeBudgetMs: config.timeBudgetMs };
    /* احتياطي السيولة بيتحقق بتقليل الكاش الفعلي نفسه؛ عقوبة reservePct اللينة
       ما بتتفرضش فوقه تاني إلا لو اتطلبت صراحة (كانت ازدواجية). */
    var chosen = solve(items, Object.assign({}, shared, { cash: opts.cash,
      horizonDays: opts.horizonDays, z: opts.z, weights: rawW,
      reservePct: num(config.reservePct, 0), prev: config.prev }));
    var base = config.skipBaseline ? chosen
      : solve(items, Object.assign({}, shared, { cash: cash == null ? undefined : cash,
          horizonDays: 14, z: 1.65,
          weights: { profit: 30, availability: 30, liquidity: 20, energy: 10, delivery: 10 } }));
    var lines = function (p) { return p.rows.filter(function (r) { return r.buy > 0; }).length; };
    function d2(a, b) { return round2(num(a) - num(b)); }
    var diff = {
      spend: d2(chosen.totalSpend, base.totalSpend),
      protectedMargin: d2(chosen.protectedMargin, base.protectedMargin),
      protectedMarginNet: d2(chosen.protectedMarginNet, base.protectedMarginNet),
      liquidityDiscount: d2(chosen.liquidityDiscount, base.liquidityDiscount),
      fixedCostTotal: d2(chosen.fixedCostTotal, base.fixedCostTotal),
      availabilityPct: Math.round((chosen.solver.availabilityPct - base.solver.availabilityPct) * 10) / 10,
      cashLeft: (chosen.cashLeft == null || base.cashLeft == null) ? null : d2(chosen.cashLeft, base.cashLeft),
      lines: lines(chosen) - lines(base)
    };
    var reservedCash = (cash == null || opts.cash == null) ? null : round2(cash - opts.cash);
    var tradeoffDetail = {
      tradeoff: trade, factor: Math.round(tradeFactor * 100) / 100, goal: goalKey,
      goalDimensions: GOAL_DIMS[goalKey].slice(),
      weightsRequested: requestedW, weightsEffective: chosen.solver.weights,
      mapping: 'أوزان أبعاد الهدف (' + GOAL_DIMS[goalKey].join('+') + ') اتضربت في ' +
        (Math.round(tradeFactor * 100) / 100) + ' = 0.6+0.8×المقايضة، وبعدين اتطبعت في السولفر.',
      cash: cash, effectiveCash: opts.cash == null ? null : round2(opts.cash),
      reservedCash: reservedCash,
      cashUsePct: cash > 0 && opts.cash != null ? Math.round(opts.cash / cash * 1000) / 10 : null,
      horizonDays: opts.horizonDays, z: Math.round(opts.z * 100) / 100,
      liquidity: chosen.liquidity, liquidityDiscount: chosen.liquidityDiscount,
      protectedMargin: chosen.protectedMargin, protectedMarginNet: chosen.protectedMarginNet,
      fixedCostTotal: chosen.fixedCostTotal, vsBaseline: diff,
      note: 'المقايضة بالأرقام مقابل الخطة المتوازنة (نفس البيانات والقيود، كاش كامل وأفق 14): ' +
        'صرف ' + (diff.spend >= 0 ? '+' : '') + diff.spend + ' ج · هامش محمي صافي ' +
        (diff.protectedMarginNet >= 0 ? '+' : '') + diff.protectedMarginNet + ' ج · توافر بعد الوصول ' +
        (diff.availabilityPct >= 0 ? '+' : '') + diff.availabilityPct + ' نقطة · خصم سيولة ' +
        (diff.liquidityDiscount >= 0 ? '+' : '') + diff.liquidityDiscount + ' ج.'
    };
    var why = ['الهدف: ' + g.label + ' — أولوية ' +
      (goalKey === 'profit' ? 'الهامش لكل جنيه كاش' : goalKey === 'availability' ? 'منع النفاد بعد الوصول قبل الربح' :
        goalKey === 'liquidity' ? 'شراء أقل وأقصر أفقًا عشان الكاش يفضل حر' : 'توازن نفاد وهامش') + '.'];
    why.push('المقايضة ' + Math.round(trade * 100) + '%: ' + tradeoffDetail.mapping);
    if (cash != null && reservedCash > 0) why.push('الكاش الفعلي للشراء ' + Math.round(opts.cash) + ' من ' + Math.round(cash) + ' ج — محفوظ سيولة ' + Math.round(reservedCash) + ' ج بره الخطة.');
    if (goalKey === 'availability') why.push('مستوى خدمة أعلى (Z=' + opts.z.toFixed(2) + ') وأفق ' + opts.horizonDays + ' يوم — مخزون أمان أكبر.');
    why.push('خصم السيولة التقديري ' + Math.round(chosen.liquidityDiscount) + ' ج بمعدل سنوي ' +
      Math.round(chosen.liquidity.annualRate * 1000) / 10 + '% (' + chosen.liquidity.rateSource + ') على رأس مال مربوط متوسط ' +
      chosen.liquidity.avgCapitalDays + ' يوم — الهامش المحمي ' + Math.round(chosen.protectedMargin) +
      ' ج إجمالي و' + Math.round(chosen.protectedMarginNet) + ' ج صافي بعد خصم السيولة والثابتات (' + Math.round(chosen.fixedCostTotal) + ' ج).');
    why.push('أوزانك الفعالة بعد المقايضة: ربح ' + chosen.solver.weights.profit + '% · توافر ' + chosen.solver.weights.availability + '% · سيولة ' + chosen.solver.weights.liquidity + '% · طاقة ' + chosen.solver.weights.energy + '% · تسليم ' + chosen.solver.weights.delivery + '% — غيّرها واعمل إعادة تحسين، والفرق هيتشرح تحت.');
    why.push('السولفر: ' + chosen.solver.variables + ' متغير · ' + chosen.solver.hardConstraints + ' قيد صلب · ' + chosen.solver.softConstraints + ' قيد لين · فجوة عن حد أعلى مرخّي (من غير ثابتات/MOQ) ' + chosen.solver.gapPct + '% · (الفجوة دي مقياس قرب الحل من حد مرخّي، مش ثقة في البيانات) · ' + chosen.solver.starts + ' بداية و' + chosen.solver.lns.iterations + ' دورة LNS في ' + chosen.solver.runtimeMs + 'ms.');
    if (chosen.solver.binding.some(function (b) { return b.binding; }))
      why.push('قيود قافلة دلوقتي: ' + chosen.solver.binding.filter(function (b) { return b.binding; }).map(function (b) { return b.name + ' ' + b.pct + '%'; }).join(' · ') + ' — تخفيفها هو اللي هيغير الخطة.');
    chosen.solver.softHits.forEach(function (h) { why.push('قيد لين: ' + h + '.'); });
    if (chosen.solver.moq.blockedByExpiry > 0) why.push(chosen.solver.moq.blockedByExpiry + ' صنف اتمنع شراؤه لأن حد أدنى الطلب أكبر مما يتباع قبل الصلاحية.');
    why.push(tradeoffDetail.note);
    return { goal: goalKey, goalLabel: g.label, tradeoff: trade, tradeoffDetail: tradeoffDetail,
      weights: chosen.solver.weights, weightsRequested: requestedW, solver: chosen.solver,
      effectiveCash: opts.cash == null ? null : Math.round(opts.cash), reservedCash: reservedCash,
      liquidity: chosen.liquidity, liquidityDiscount: chosen.liquidityDiscount,
      protectedMargin: chosen.protectedMargin, protectedMarginNet: chosen.protectedMarginNet,
      horizonDays: opts.horizonDays, plan: chosen, baseline: base, diff: diff, why: why };
  }
  /* ---------- تجزئة: قرار تخفيض للراكد/قرب الصلاحية بهامش محسوب ---------- */
  function markdownPlan(items, opts) {
    opts = opts || {};
    var facts = itemFacts(items, opts);
    var rows = facts.filter(function (r) { return r.tiedCash > 0 || r.wasteRisk > 0; }).map(function (r) {
      var expiryUrgent = r.wasteRisk > 0;
      var cover = isFinite(r.coverDays) ? r.coverDays : 999;
      var want = expiryUrgent ? 0.4 : cover > 180 ? 0.35 : cover > 120 ? 0.25 : 0.15;
      /* أرضية السعر: التكلفة + 2٪ لو أمكن — التخفيض تحت التكلفة قرار خسارة معلن، مش افتراضي */
      var floor = r.cost * 1.02;
      var newPrice = Math.max(floor, r.price * (1 - want));
      if (r.price > 0 && newPrice >= r.price) newPrice = r.price;
      var discount = r.price > 0 ? Math.max(0, 1 - newPrice / r.price) : 0;
      var units = Math.max(r.excessUnits, expiryUrgent && r.cost > 0 ? r.wasteRisk / r.cost : 0);
      return {
        id: r.id, name: r.name, stock: r.stock, cost: r.cost, price: r.price,
        coverDays: r.coverDays, status: r.status, isDead: r.isDead, isSlow: r.isSlow, units: Math.round(units),
        discountPct: Math.round(discount * 1000) / 10,
        newPrice: Math.round(newPrice * 100) / 100,
        marginAfter: Math.round((newPrice - r.cost) * 100) / 100,
        atCost: newPrice <= floor + 0.01 && discount < want - 0.01,
        recovery: Math.round(units * newPrice),
        reason: expiryUrgent ? 'معرض يبوظ قبل الصلاحية — التخفيض دلوقتي أرخص من الخسارة الكاملة'
          : r.isDead ? 'راكد بالتعريف الموحد (' + (r.daily === 0 ? 'من غير بيع مسجل' : 'تغطية فوق ' + r.thresholds.deadCoverDays + ' يوم') + ') — حرّكه قبل ما قيمته تنزل أكتر'
          : 'تغطية ' + Math.round(cover) + ' يوم — الزيادة محبوس فيها كاش'
      };
    }).sort(function (a, b) { return b.recovery - a.recovery; });
    return { rows: rows, totalRecovery: rows.reduce(function (a, r) { return a + r.recovery; }, 0),
      note: 'الاسترداد تقدير لو الوحدات الزيادة اتباعت بالسعر الجديد — مش ضمان بيع. الأرضية تكلفة+2٪.' };
  }

  /* ---------- تجزئة: عملاء بيختفوا من بيانات المبيعات ---------- */
  function churnRisk(orders, opts) {
    opts = opts || {};
    var today = opts.today ? new Date(opts.today + 'T12:00:00') : new Date();
    var byCust = {};
    (orders || []).forEach(function (o) {
      var name = String(o.customer || '').trim();
      if (!name || /نقدي/.test(name) || !o.date) return;
      (byCust[name] = byCust[name] || []).push(o);
    });
    var rows = Object.keys(byCust).map(function (name) {
      var os = byCust[name].slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
      var dates = os.map(function (o) { return new Date(o.date + 'T12:00:00'); }).filter(function (d) { return !isNaN(d); });
      if (dates.length < 3) return null;
      var gaps = [];
      for (var i = 1; i < dates.length; i++) gaps.push((dates[i] - dates[i - 1]) / 86400000);
      gaps.sort(function (a, b) { return a - b; });
      var typical = gaps[Math.floor(gaps.length / 2)] || mean(gaps);
      var since = Math.round((today - dates[dates.length - 1]) / 86400000);
      var revenue = os.reduce(function (a, o) { return a + Math.max(0, num(o.total)); }, 0);
      var ratio = typical > 0 ? since / typical : 0;
      return { customer: name, orders: os.length, typicalGapDays: Math.round(typical * 10) / 10,
        sinceDays: since, ratio: Math.round(ratio * 10) / 10, revenue: Math.round(revenue),
        risk: ratio >= 2 && since >= 14 ? 'عالي' : ratio >= 1.5 && since >= 10 ? 'متوسط' : 'منخفض',
        action: ratio >= 2 ? 'كلمه النهاردة — غايب ضعف فترته المعتادة' : 'تابع معاه بعرض بسيط' };
    }).filter(function (r) { return r && r.risk !== 'منخفض'; })
      .sort(function (a, b) { return (b.ratio - a.ratio) || (b.revenue - a.revenue); });
    return { rows: rows, note: 'على أساس فواتير مسجلة باسم العميل (3 فواتير على الأقل) — العميل النقدي مش محسوب.' };
  }

  /* ---------- تصنيع خفيف: BOM + طاقة + حجم دفعة + جدولة تسلسل ---------- */
  function productionPlan(products, opts) {
    opts = opts || {};
    var horizon = Math.max(1, num(opts.horizonDays, 7));
    var rows = (products || []).map(function (p) {
      var daily = Math.max(0, num(p.daily)), stock = Math.max(0, num(p.stock));
      var batch = Math.max(1, Math.floor(num(p.batchSize, 1)));
      var capacity = Math.max(0, num(p.capacityPerDay, Infinity));
      var need = Math.max(0, Math.ceil(daily * horizon - stock));
      var batches = need > 0 ? Math.ceil(need / batch) : 0;
      var produce = batches * batch;
      var capTotal = capacity === Infinity ? Infinity : Math.floor(capacity * horizon);
      var feasible = produce <= capTotal;
      if (!feasible) { produce = Math.floor(capTotal / batch) * batch; batches = produce / batch; }
      var minutes = batches * Math.max(0, num(p.setupMinutes, 0)) + produce * Math.max(0, num(p.minutesPerUnit, 0));
      var cover = daily > 0 ? stock / daily : Infinity;
      return { id: p.id, name: p.name, daily: daily, stock: stock, need: need, batchSize: batch,
        batches: batches, produce: produce, capacityPerDay: capacity === Infinity ? null : capacity,
        feasible: feasible, short: Math.max(0, need - produce), minutes: Math.round(minutes),
        coverDays: cover, bom: p.bom || [],
        reason: need <= 0 ? 'المخزون مغطي الأفق — مفيش إنتاج مطلوب'
          : 'طلب ' + Math.round(daily * 10) / 10 + '/يوم × ' + horizon + ' يوم − مخزون ' + stock + ' = احتياج ' + need +
            ' → ' + batches + ' دفعة × ' + batch + (feasible ? '' : ' — الطاقة قفلت، ناقص ' + Math.max(0, need - produce)) };
    }).sort(function (a, b) { return (a.coverDays - b.coverDays) || String(a.name).localeCompare(String(b.name), 'ar'); });
    /* تسلسل: الأقرب للنفاد الأول، ووقت بداية تراكمي */
    var clock = 0;
    rows.forEach(function (r, i) {
      r.sequence = i + 1; r.startMinute = clock; clock += r.minutes;
      r.startDay = Math.floor(r.startMinute / Math.max(1, num(opts.minutesPerDay, 480))) + 1;
    });
    /* احتياج الخامات مجمع من BOM */
    var mats = {};
    rows.forEach(function (r) {
      (r.bom || []).forEach(function (c) {
        var key = c.id || c.name;
        var m = mats[key] = mats[key] || { id: c.id, name: c.name, required: 0, stock: Math.max(0, num(c.stock)), cost: Math.max(0, num(c.cost)) };
        m.required += r.produce * Math.max(0, num(c.qtyPer));
      });
    });
    var materials = Object.keys(mats).map(function (k) {
      var m = mats[k];
      m.required = Math.round(m.required * 100) / 100;
      m.shortage = Math.round(Math.max(0, m.required - m.stock) * 100) / 100;
      m.buyCost = Math.round(m.shortage * m.cost * 100) / 100;
      return m;
    }).sort(function (a, b) { return b.buyCost - a.buyCost; });
    return { rows: rows, materials: materials, horizonDays: horizon,
      totalMinutes: clock, materialBuyCost: Math.round(materials.reduce(function (a, m) { return a + m.buyCost; }, 0) * 100) / 100,
      note: 'التسلسل بالأقرب للنفاد. الخامات الناقصة لازم تتشرى قبل بدء الدفعات اللي محتاجاها.' };
  }

  /* ---------- لوجستيات: إرسال ديناميكي لطلبات اليوم (ترتيب وأولوية، من غير خرائط حية) ---------- */
  function dispatchPlan(orders, opts) {
    opts = opts || {};
    var today = opts.today || new Date().toISOString().slice(0, 10);
    var done = /ملغي|مرفوض|تم التوصيل|مستلم/;
    var rows = (orders || []).filter(function (o) {
      return o && String(o.date || today) === today && !done.test(String(o.status || ''));
    }).map(function (o) {
      var total = Math.max(0, num(o.total)), due = Math.max(0, num(o.due));
      var hour = o.time && /^\d{1,2}:\d{2}/.test(o.time) ? Number(o.time.slice(0, 2)) : 12;
      /* أولوية: آجل كبير + قيمة عالية + ميعاد بدري */
      var score = due / 100 + total / 500 + Math.max(0, 18 - hour);
      return { id: o.id || '', customer: o.customer || 'عميل', zone: o.zone || o.branch || '',
        total: total, due: due, time: o.time || '', status: o.status || '', score: Math.round(score * 10) / 10,
        reason: (due > 0 ? 'آجل ' + Math.round(due) + ' ج · ' : 'مدفوع · ') + 'قيمة ' + Math.round(total) + ' ج' +
          (o.time ? ' · ميعاد ' + o.time : '') + (o.zone || o.branch ? ' · ' + (o.zone || o.branch) : '') };
    }).sort(function (a, b) {
      return (b.score - a.score) || String(a.zone).localeCompare(String(b.zone), 'ar') || String(a.customer).localeCompare(String(b.customer), 'ar');
    });
    rows.forEach(function (r, i) { r.sequence = i + 1; });
    return { rows: rows, count: rows.length,
      totalValue: Math.round(rows.reduce(function (a, r) { return a + r.total; }, 0)),
      totalDue: Math.round(rows.reduce(function (a, r) { return a + r.due; }, 0)),
      note: 'ترتيب أولوية من فواتير النهاردة المسجلة (آجل وقيمة وميعاد) — مش مسار خرائط حي.' };
  }

  /* ---------- تنسيق عبر المجالات: طلب → شراء → إنتاج → إرسال في سلسلة واحدة ---------- */
  function chainPlan(input) {
    input = input || {};
    var items = input.items || [];
    var obj = input.objective || objectivePlan(items, input.config || {}); /* حقن خطة الشاشة: السلسلة ما تحسبش خطة تانية */
    var totalDaily = forecastAll(items).reduce(function (a, f) { return a + f.daily; }, 0);
    var prod = (input.products && input.products.length)
      ? productionPlan(input.products, { horizonDays: (input.config || {}).horizonDays || 7 })
      : null;
    var disp = (input.orders && input.orders.length)
      ? dispatchPlan(input.orders, { today: input.today })
      : null;
    var stages = [
      { key: 'demand', title: 'إشارة الطلب', detail: 'طلب متوقع ' + Math.round(totalDaily * 10) / 10 + ' وحدة/يوم من ' + items.length + ' صنف', value: Math.round(totalDaily * 10) / 10 },
      { key: 'buy', title: 'خطة الشراء (' + obj.goalLabel + ')', detail: 'شراء ' + Math.round(obj.plan.totalSpend) + ' ج · هامش محمي تقديري ' + Math.round(obj.plan.protectedMargin) + ' ج إجمالي و' + Math.round(obj.plan.protectedMarginNet) + ' ج صافي بعد خصم سيولة ' + Math.round(obj.plan.liquidityDiscount) + ' ج وثابتات ' + Math.round(obj.plan.fixedCostTotal) + ' ج', value: obj.plan.totalSpend },
      prod ? { key: 'produce', title: 'إنتاج/تحضير', detail: prod.rows.filter(function (r) { return r.produce > 0; }).length + ' منتج · خامات ناقصة بـ' + Math.round(prod.materialBuyCost) + ' ج · ' + prod.totalMinutes + ' دقيقة شغل', value: prod.materialBuyCost }
        : { key: 'produce', title: 'إنتاج/تحضير', detail: 'مفيش وصفات BOM مسجلة — سجّل وصفة عشان السلسلة تكمل', value: null },
      disp ? { key: 'dispatch', title: 'إرسال طلبات النهاردة', detail: disp.count + ' طلب · قيمة ' + disp.totalValue + ' ج · آجل ' + disp.totalDue + ' ج', value: disp.totalValue }
        : { key: 'dispatch', title: 'إرسال طلبات النهاردة', detail: 'مفيش طلبات مسجلة النهاردة', value: null }
    ];
    return { objective: obj, production: prod, dispatch: disp, stages: stages,
      totalCashNeeded: Math.round((obj.plan.totalSpend + (prod ? prod.materialBuyCost : 0)) * 100) / 100,
      note: 'كل مرحلة بتغذي اللي بعدها من نفس بيانات المحل — أرقام تقديرية بمعدل البيع الحالي.' };
  }

  /* ---------- موجة 6: سيناريوهات ماذا لو + سجل قرارات + تصدير ----------
     مقارنة صدمات على نفس الهدف والقيود: طلب زاد/قل، كاش قل، توريد اتأخر.
     التوافر تقدير: نسبة الطلب المتوقع في (التوريد+الأفق) اللي المخزون+الشراء بيغطيه. */
  /* مقاييس خطة بنفس تعريفات السولفر: التوافر = مبيعات متوقعة بعد وصول الطلب ÷ طلب ما بعد الوصول
     (الجزء القابل للتحكم بالشراء)، والهامش المحمي من protectedCalc نفسه. */
  function planMetrics(items, p, horizon) {
    var byId = {};
    p.rows.forEach(function (r) { byId[r.id] = r; });
    var facts = itemFacts(items, { horizonDays: horizon });
    var demandAfter = 0, salesAfter = 0, demandAll = 0, salesAll = 0;
    facts.forEach(function (r) {
      var buy = byId[r.id] ? byId[r.id].buy : 0;
      var pc = protectedCalc({ stock: r.stock, buy: buy, daily: r.daily, sd: r.sd, se: r.se,
        lead: r.lead, horizonDays: horizon, expiryDays: r.expiryDays, unitMargin: r.margin });
      demandAfter += pc.demandAfterArrival; salesAfter += pc.salesAfterArrival;
      demandAll += pc.demand; salesAll += pc.withBuySales;
    });
    function sum(k) { return round2(facts.reduce(function (a, r) { return a + r[k]; }, 0)); }
    return {
      engine: p.engine || null,
      spend: p.totalSpend, merchandiseSpend: p.merchandiseSpend, fixedCostTotal: p.fixedCostTotal,
      protectedMargin: p.protectedMargin, protectedMarginNet: p.protectedMarginNet,
      liquidityDiscount: p.liquidityDiscount,
      lines: p.rows.filter(function (r) { return r.buy > 0; }).length,
      availabilityPct: demandAfter > 0 ? Math.round(salesAfter / demandAfter * 1000) / 10 : 100,
      expectedAvailabilityPct: demandAll > 0 ? Math.round(salesAll / demandAll * 1000) / 10 : 100,
      tiedCash: sum('tiedCash'), stockoutRisk: sum('stockoutRisk'),
      deadCount: facts.filter(function (r) { return r.isDead; }).length,
      slowCount: facts.filter(function (r) { return r.isSlow; }).length,
      atRiskCount: facts.filter(function (r) { return r.isAtRisk; }).length
    };
  }
  function shockItems(items, demandFactor, leadExtra) {
    return (items || []).map(function (it) {
      var out = Object.assign({}, it, {
        daily: num(it.daily) * demandFactor,
        lead: Math.max(0, num(it.lead, 7)) + leadExtra,
        series: it.series ? it.series.map(function (x) { return num(x) * demandFactor; }) : it.series
      });
      /* الصدمة لازم توصل لعروض الموردين وطلب الفروع، وإلا الاختيار يفضل على القديم */
      ['supplierOffers', 'supplierOptions', 'vendorOffers', 'offers'].forEach(function (k) {
        if (Array.isArray(it[k])) out[k] = it[k].map(function (o) {
          var c = Object.assign({}, o);
          if (c.lead != null) c.lead = Math.max(0, num(c.lead)) + leadExtra;
          if (c.leadDays != null) c.leadDays = Math.max(0, num(c.leadDays)) + leadExtra;
          if (c.lead == null && c.leadDays == null && leadExtra) c.lead = Math.max(0, num(it.lead, 7)) + leadExtra;
          return c;
        });
      });
      ['branchStock', 'stockByBranch', 'branchStocks', 'warehouseStock'].forEach(function (k) {
        if (Array.isArray(it[k])) out[k] = it[k].map(function (b) {
          var c = Object.assign({}, b);
          if (c.daily != null) c.daily = num(c.daily) * demandFactor;
          return c;
        });
        else if (it[k] && typeof it[k] === 'object') {
          out[k] = {};
          Object.keys(it[k]).forEach(function (key) {
            var v = it[k][key];
            out[k][key] = (v && typeof v === 'object')
              ? Object.assign({}, v, v.daily != null ? { daily: num(v.daily) * demandFactor } : {})
              : v;
          });
        }
      });
      return out;
    });
  }
  function whatIf(items, config) {
    config = config || {};
    var horizon = Math.max(1, num(config.horizonDays, 14));
    var defs = [
      { key: 'base', label: 'الخطة الحالية', items: items, cash: config.cash },
      { key: 'demandUp', label: 'الطلب زاد 20٪', items: shockItems(items, 1.2, 0), cash: config.cash },
      { key: 'demandDown', label: 'الطلب قل 20٪', items: shockItems(items, 0.8, 0), cash: config.cash },
      { key: 'cashHalf', label: 'الكاش النص', items: items, cash: config.cash == null ? null : num(config.cash) / 2 },
      { key: 'leadLate', label: 'التوريد اتأخر أسبوع', items: shockItems(items, 1, 7), cash: config.cash }
    ];
    var rows = defs.map(function (d) {
      var cfg = Object.assign({}, config, { cash: d.cash == null ? undefined : d.cash, skipBaseline: true });
      var obj = (d.key === 'base' && config.baseObjective) ? config.baseObjective : objectivePlan(d.items, cfg); /* الأساس = خطة الشاشة بالظبط */
      var m = planMetrics(d.items, obj.plan, obj.horizonDays || horizon);
      return Object.assign({ key: d.key, label: d.label, engine: 'objective' }, m);
    });
    var base = rows[0];
    rows.forEach(function (r) {
      r.spendDelta = round2(r.spend - base.spend);
      r.availabilityDelta = Math.round((r.availabilityPct - base.availabilityPct) * 10) / 10;
      r.marginDelta = round2(r.protectedMargin - base.protectedMargin);
      r.marginNetDelta = round2(r.protectedMarginNet - base.protectedMarginNet);
      r.liquidityDelta = round2(r.liquidityDiscount - base.liquidityDiscount);
    });
    return { rows: rows, note: 'كل سيناريو بنفس محرك الهدف والتعريفات، والمرجع الإحصائي بيتحسب من بيانات السيناريو نفسه. التوافر = مبيعات متوقعة بعد وصول الطلب ÷ طلب ما بعد الوصول، والهامش صافي/إجمالي تقديرات مقارنة نسبية، مش تنبؤ مضمون.' };
  }

  /* سجل قرار معتمد: لقطة الهدف والقيود والتوقع، عشان الدقة تتقاس بعدين بالفعلي */
  function makeRecord(objective, config, dateISO) {
    config = config || {};
    var p = objective.plan;
    return {
      id: 'dec-' + (dateISO || '') + '-' + Math.round(p.totalSpend),
      date: dateISO || '', goal: objective.goal, goalLabel: objective.goalLabel,
      tradeoff: objective.tradeoff, definitionsVersion: DEFINITIONS_VERSION,
      constraints: { cash: config.cash == null ? null : num(config.cash),
        /* مصدر الكاش وطريقة تأكيده بيتسجلوا مع القرار — رقم ممتلئ مسبقًا
           من غير فعل مستخدم صريح مش «مؤكد» ومش بيعدي بوابة الاعتماد أصلًا */
        cashSource: config.cashSource || null,
        cashConfirmedVia: config.cashConfirmedVia || null,
        effectiveCash: config.effectiveCash == null ? null : num(config.effectiveCash),
        space: config.space == null || config.space === '' ? null : num(config.space),
        horizonDays: objective.horizonDays },
      expected: { spend: p.totalSpend, merchandiseSpend: p.merchandiseSpend,
        fixedCostTotal: p.fixedCostTotal, liquidityDiscount: p.liquidityDiscount,
        protectedMargin: p.protectedMargin, protectedMarginNet: p.protectedMarginNet,
        protectedUnits: p.protectedUnits,
        lines: p.rows.filter(function (r) { return r.buy > 0; }).length },
      lines: p.rows.filter(function (r) { return r.buy > 0; }).map(function (r) {
        return { id: r.id, name: r.name, buy: r.buy, cost: r.cost, price: r.price,
          supplier: r.supplier || null, branchId: r.branchId || null,
          stock: r.stock, lead: r.lead, horizonDays: p.horizonDays,
          daily: Math.round(r.daily * 100) / 100,
          protectedUnits: r.protectedUnits, protectedMargin: r.protectedMargin,
          fixedCost: r.fixedCost, liquidityDiscount: r.liquidityDiscount };
      })
    };
  }
  /* متابعة فعلية: مبيعات كل سطر من يوم الاعتماد (actuals: {id: {sold, stockNow}}).
     البيع المنسوب للشراء = الفعلي ناقص ما كان متوقع يتباع من المخزون القديم في النافذة،
     مقصوص عند كمية الشراء — تقريب معلن، والسجلات القديمة من غير stock بتتحسب بالطريقة القديمة. */
  function scoreRecord(record, actuals) {
    actuals = actuals || {};
    var soldUnits = 0, buyUnits = 0, realizedMargin = 0, stockedOut = 0, measured = 0, attributedUnits = 0;
    (record.lines || []).forEach(function (l) {
      buyUnits += l.buy;
      var a = actuals[l.id];
      if (!a) return;
      measured++;
      var sold = Math.max(0, num(a.sold));
      soldUnits += sold;
      var attributed;
      if (l.stock != null && l.daily > 0) {
        var windowDays = Math.max(0, num(l.lead, 7)) + Math.max(0, num(l.horizonDays, 14));
        var baselineSales = Math.min(num(l.stock), l.daily * windowDays);
        attributed = clamp(sold - baselineSales, 0, l.buy);
      } else attributed = Math.min(sold, l.buy);
      attributedUnits += attributed;
      realizedMargin += attributed * Math.max(0, l.price - l.cost);
      if (num(a.stockNow) <= 0 && l.daily > 0) stockedOut++;
    });
    var expected = record.expected ? record.expected.protectedMargin : 0;
    return {
      measuredLines: measured, totalLines: (record.lines || []).length,
      buyUnits: buyUnits, soldUnits: Math.round(soldUnits),
      attributedUnits: Math.round(attributedUnits * 100) / 100,
      sellThroughPct: buyUnits > 0 ? Math.round(Math.min(soldUnits, buyUnits) / buyUnits * 1000) / 10 : null,
      realizedMargin: round2(realizedMargin),
      expectedMargin: expected,
      accuracyPct: expected > 0 && measured ? Math.round(realizedMargin / expected * 1000) / 10 : null,
      stockedOutLines: stockedOut,
      note: measured ? 'الهامش المحقق من بيع منسوب للشراء (الفعلي ناقص ما كان هيتباع من المخزون القديم متوقعًا، مقصوص عند كمية الشراء) — تقريب للقياس، مش محاسبة دقيقة.'
        : 'لسه مفيش مبيعات مسجلة بعد الاعتماد عشان الدقة تتقاس.'
    };
  }

  /* تصدير: CSV (بـBOM عشان إكسل يقرأ العربي) ونص واتساب جاهز — من غير أي إرسال تلقائي.
     دي مولدات نص نقية: بتاخد خطة/قائمة جاهزة وما عندهاش سياق بيانات
     المحل (وهمي/ناقص/تالف/كاش) فمش هي البوابة — البوابة عند زر
     التصدير المستدعي وقت التنفيذ (خطة/واتساب = بوابة خطة كاملة في
     brainmath، تنبيهات = بوابة بيانات بلا كاش). أي مستدعي جديد
     لplanCSV/whatsappText/alertsCSV لازم يعدي بوابة نوعه قبل النداء،
     وإلا بيبقى مسار تصدير متجاوز للبوابة. */
  function csvCell(v) {
    var s = String(v == null ? '' : v);
    if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; /* منع حقن صيغ CSV */
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function planCSV(p) {
    var head = ['الصنف', 'اشتري (وحدة)', 'التكلفة (جنيه)', 'معدل البيع/يوم', 'المخزون', 'تغطية (يوم)', 'الثقة', 'السبب'];
    var lines = [head.join(',')];
    (p.rows || []).filter(function (r) { return r.buy > 0; }).forEach(function (r) {
      lines.push([r.name, r.buy, r.spend, Math.round(r.daily * 100) / 100, r.stock,
        isFinite(r.coverDays) ? Math.round(r.coverDays * 10) / 10 : '', r.confidence, r.reason].map(csvCell).join(','));
    });
    lines.push(['الإجمالي', '', p.totalSpend, '', '', '', '', p.note || ''].map(csvCell).join(','));
    return '\uFEFF' + lines.join('\n');
  }
  function alertsCSV(list) {
    var lines = [['التنبيه', 'الأثر المالي التقديري (جنيه)', 'التفاصيل', 'الإجراء'].join(',')];
    (list || []).forEach(function (a) {
      lines.push([a.title, a.impact, a.detail, a.action].map(csvCell).join(','));
    });
    return '\uFEFF' + lines.join('\n');
  }
  function whatsappText(p, list, shopName) {
    var buy = (p.rows || []).filter(function (r) { return r.buy > 0; });
    var out = ['خطة شراء ' + (shopName || 'المحل') + ' — قرار'];
    buy.slice(0, 20).forEach(function (r, i) {
      out.push((i + 1) + '. ' + r.name + ' × ' + r.buy + ' = ' + Math.round(r.spend) + ' ج');
    });
    if (buy.length > 20) out.push('… و' + (buy.length - 20) + ' صنف تاني في ملف CSV');
    out.push('الإجمالي: ' + Math.round(p.totalSpend) + ' ج' + (p.fixedCostTotal > 0 ? ' (منه ثابتات ' + Math.round(p.fixedCostTotal) + ' ج)' : '') + ' · هامش محمي تقديري: ' + Math.round(p.protectedMargin) + ' ج إجمالي' + (p.protectedMarginNet != null ? ' و' + Math.round(p.protectedMarginNet) + ' ج صافي بعد خصم السيولة والثابتات' : ''));
    if (list && list.length) {
      out.push('أهم تنبيهات النهاردة:');
      list.slice(0, 3).forEach(function (a) { out.push('- ' + a.title + ' (' + a.action + ')'); });
    }
    out.push('الأرقام تقديرات من معدل البيع الحالي.');
    return out.join('\n');
  }

  /* ---------- سولفر تحسين كبير: متغيرات شرائح + قيود صلبة/لينة + بحث متعدد البدايات ----------
     كل صنف بيتقسم شرائح متناقصة القيمة (نفاد قبل التوريد ← أمان ← أفق)، وكل شريحة
     متغير صحيح. القيود الصلبة: كاش/مساحة/طاقة/دقائق/سقف صنف/صلاحية. اللينة: احتياطي
     سيولة/هدف توافر/تغطية زايدة/هامش سالب — عقوبات في دالة الهدف. البحث: بدايات
     جشعة حتمية متعددة + تحسين محلي تبديل/إضافة/حذف، وحد أعلى كسري لحساب فجوة حقيقية.
     مفيش أرقام مختلقة: العدادات والوقت والفجوة من التشغيل الفعلي. */
  function seededRand(seed) {
    var s = (seed >>> 0) || 123456789;
    return function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  function solve(items, config) {
    config = config || {};
    items = items || [];
    var t0 = Date.now();
    var horizon = Math.max(1, num(config.horizonDays, 14));
    var z = num(config.z, 1.65), holdRate = num(config.holdRate, 0.2);
    var wIn = config.weights || {};
    var W = {
      profit: clamp(num(wIn.profit, 30), 0, 100), availability: clamp(num(wIn.availability, 30), 0, 100),
      liquidity: clamp(num(wIn.liquidity, 20), 0, 100), energy: clamp(num(wIn.energy, 10), 0, 100),
      delivery: clamp(num(wIn.delivery, 10), 0, 100)
    };
    var wSum = Math.max(1, W.profit + W.availability + W.liquidity + W.energy + W.delivery);
    Object.keys(W).forEach(function (k) { W[k] /= wSum; });
    var cashCap = config.cash == null ? Infinity : Math.max(0, num(config.cash));
    var spaceCap = config.space == null || config.space === '' ? Infinity : Math.max(0, num(config.space));
    var capUnits = config.capacityUnits == null ? Infinity : Math.max(0, num(config.capacityUnits));
    var capMinutes = config.capacityMinutes == null ? Infinity : Math.max(0, num(config.capacityMinutes));
    var energyCap = config.energyBudget == null ? Infinity : Math.max(0, num(config.energyBudget));
    var reservePct = clamp(num(config.reservePct, 0), 0, 0.9);
    var availTarget = clamp(num(config.availabilityTarget, 0.95), 0, 1);
    var energyPrice = Math.max(0, num(config.energyPrice, 0));
    var rateInfo = liquidityRateOf(Object.assign({}, config, { holdRate: holdRate }));
    /* مضاعف تفضيل معلن لوزن السيولة في دالة الهدف — مش تكلفة نقدية.
       الخصم النقدي المعلن بالجنيه بيتحسب لوحده في liquidity.discountEGP. */
    var liquidityScale = clamp(num(config.liquidityScale, 4), 0, 20);
    var fixedPenaltyWeight = W.profit + W.liquidity;
    var timeBudget = Math.max(20, num(config.timeBudgetMs, items.length > 5000 ? 900 : items.length > 1000 ? 350 : 140));
    var deadline = t0 + timeBudget;
    var mainDeadline = t0 + Math.max(30, timeBudget * 0.62); /* الباقي لـLNS والإصلاح */
    var slowDays = Math.max(7, num(config.slowDays, THRESHOLDS.slowCoverDays));

    /* بناء الأصناف والشرائح — تحضير موحد (فرع/دفعات/مورد مختار) وتنبؤ forecastAll واحتياج needCalc */
    var prep = prepareItems(items, Object.assign({}, config, { horizonDays: horizon, z: z }));
    items = prep.items;
    var forecasts = prep.forecasts;
    var skeletons = items.map(function (it, ii) {
      return { it: it, f: forecasts[ii], nc: needCalc(it, forecasts[ii], horizon, z, config), fx: fixedOf(it) };
    });
    var supplierCandidates = {};
    skeletons.forEach(function (sk) {
      if (sk.fx.supplierKey && sk.nc.orderCap > 0 && sk.f.daily > 0)
        supplierCandidates[sk.fx.supplierKey] = (supplierCandidates[sk.fx.supplierKey] || 0) + 1;
    });
    var facts = [], vars = [], invalid = 0, expiryCaps = 0, energyKnown = 0;
    skeletons.forEach(function (sk, ii) {
      var it = sk.it, f = sk.f, nc = sk.nc, fx = sk.fx;
      var cost = Math.max(0, num(it.cost)), price = Math.max(0, num(it.price));
      if (!(cost > 0) || !(price > 0)) invalid++;
      if (nc.expiryCap < nc.need || (nc.expiryCap !== Infinity && nc.expiryCap <= nc.need && nc.need > 0)) expiryCaps++;
      var cls = classifyItem({ stock: nc.stock, cost: cost, daily: f.daily, lead: nc.lead, expiryDays: it.decisionMeta.batchWasteUnits != null ? null : it.expiryDays }, config);
      var dw = demandWindow({ daily: f.daily, sd: f.sd, se: f.se, lead: nc.lead, horizonDays: horizon, expiryDays: it.expiryDays });
      var expLeft = Math.max(0, nc.stock - expectedMin(nc.stock, dw.mu1, dw.sigma1));
      var fixedApprox = fx.line + (fx.supplierKey ? fx.supplier / Math.max(1, supplierCandidates[fx.supplierKey] || 1) : fx.supplier);
      var fact = { idx: ii, id: it.id, name: it.name, cat: catKeyOf(it) || null, supplier: fx.supplierKey,
        cost: cost, price: price, stock: nc.stock, lead: nc.lead,
        daily: f.daily, rawDaily: f.rawDaily, priorDaily: f.priorDaily, shrinkWeight: f.shrinkWeight,
        dailyLow: f.dailyLow, dailyHigh: f.dailyHigh, sd: f.sd, se: f.se,
        basis: f.basis, confidence: f.confidence, confidenceScore: f.confidenceScore,
        safety: nc.safety, safetyStock: nc.safetyStock, periodDemand: nc.periodDemand,
        needBeforeCaps: nc.needBeforeCaps, needEquation: nc.needEquation, dailyUnit: 'وحدة/يوم',
        demandGross90: it.grossQty90 != null ? num(it.grossQty90) : null,
        demandReturns90: it.returnsQty90 != null ? num(it.returnsQty90) : null,
        demandNet90: it.netQty90 != null ? num(it.netQty90) : null,
        rop: nc.rop, coverDays: nc.coverDays, need: nc.need, orderCap: nc.orderCap,
        onOrder: nc.onOrder, inventoryPosition: nc.inventoryPosition,
        needBeforeOnOrder: nc.needBeforeOnOrder, coveredByOnOrder: nc.coveredByOnOrder,
        positionCoverDays: nc.positionCoverDays,
        expiryCap: nc.expiryCap, expiryTotalCap: nc.expiryTotalCap, expirySurplus: nc.expirySurplus, expiryDays: it.expiryDays != null ? num(it.expiryDays) : null,
        expiryServiceZ: nc.expiryServiceZ,
        size: Math.max(0, num(it.size, 1)), unitMargin: price - cost, pack: nc.pack,
        moq: nc.moq, effectiveMoq: nc.effectiveMoq, moqBlocked: nc.moqBlocked,
        fixedLine: fx.line, fixedSupplier: fx.supplier, fixedCostScope: fx.scope, fixedApprox: fixedApprox,
        status: cls.status, isDead: cls.isDead, isSlow: cls.isSlow, isAtRisk: cls.isAtRisk,
        capacityCap: nc.capacityCap, capacityBlocked: nc.capacityBlocked,
        branchId: it.decisionMeta.branchId, branchName: it.decisionMeta.branchName,
        physicalStock: it.decisionMeta.physicalStock,
        batchWasteUnits: it.decisionMeta.batchWasteUnits, expiredUnits: it.decisionMeta.expiredUnits,
        supplierName: it.supplierName || null, supplierChoice: it.decisionMeta.supplierChoice,
        leadSource: it.leadSource || null, leadIsDefault: !!it.leadIsDefault,
        dailySource: it.dailySource || null,
        missing: it.dataDiagnosis ? it.dataDiagnosis.missing : [],
        assumptions: it.dataDiagnosis ? it.dataDiagnosis.assumptions : [],
        meta: it.decisionMeta,
        energy: it.energyPerUnit == null ? null : Math.max(0, num(it.energyPerUnit)),
        minutes: Math.max(0, num(it.minutesPerUnit, 0)), buy: 0, tranches: [],
        mu1: dw.mu1, mu2: dw.mu2, sigma2: dw.sigma2, expLeft: expLeft,
        baselineAfter: expectedMin(expLeft + nc.onOrder, dw.mu2, dw.sigma2),
        phase1Sales: expectedMin(nc.stock, dw.mu1, dw.sigma1),
        urgentNeed: Math.max(0, Math.ceil(f.daily * nc.lead - nc.stock)) };
      if (fact.energy != null) energyKnown++;
      facts.push(fact);
      if (!(nc.orderCap > 0) || !(f.daily > 0)) return;
      var cap = nc.orderCap;
      var urgent = Math.min(cap, fact.urgentNeed);
      var safetyQ = Math.min(cap - urgent, Math.max(0, Math.ceil(nc.rop - nc.stock) - urgent));
      var bounds = [urgent, safetyQ, cap - urgent - safetyQ];
      var sellProb = [0.97, 0.85, 0.6], availFactor = [1, 0.65, 0.32];
      var urgency = nc.coverDays === Infinity ? 0 : clamp(1 - nc.coverDays / Math.max(1, nc.lead + horizon), 0, 1);
      var heldDays = [Math.max(1, nc.lead / 2), nc.lead + horizon / 3, nc.lead + horizon * 0.75];
      var fixedPerUnit = fixedPenaltyWeight * fixedApprox / Math.max(1, cap);
      var cashResPerUnit = cost + fixedApprox / Math.max(1, cap);
      var start = 0;
      for (var t = 0; t < 3; t++) {
        if (!(bounds[t] > 0)) continue;
        var profitV = Math.max(-cost, fact.unitMargin) * sellProb[t];
        var availV = (Math.max(0, fact.unitMargin) + price * 0.12) * availFactor[t] * (0.35 + 0.65 * urgency);
        var deliveryV = price * 0.06 * urgency * availFactor[t];
        var liqEGP = cost * rateInfo.rate * heldDays[t] / 365;
        var energyCost = fact.energy == null ? 0 : fact.energy * energyPrice;
        var soft = 0;
        if (fact.unitMargin < 0) soft += Math.abs(fact.unitMargin) * 0.8;
        if (nc.coverDays > slowDays && t === 2) soft += cost * 0.05;
        var parts = { profit: W.profit * profitV, availability: W.availability * availV,
          delivery: W.delivery * deliveryV, liquidity: -W.liquidity * liqEGP * liquidityScale,
          energy: -W.energy * energyCost, soft: -soft, fixed: -fixedPerUnit };
        var valueExFixed = parts.profit + parts.availability + parts.delivery +
          parts.liquidity + parts.energy + parts.soft;
        var v = { item: ii, tranche: t, qty: bounds[t], start: start,
          value: valueExFixed - fixedPerUnit, valueExFixed: valueExFixed,
          liquidityEGP: liqEGP, parts: parts,
          res: [cashResPerUnit, fact.size, 1, fact.minutes, fact.energy || 0] };
        vars.push(v);
        fact.tranches.push(v);
        start += bounds[t];
      }
    });
    var caps = [cashCap, spaceCap, capUnits, capMinutes, energyCap];
    var resNames = ['الكاش', 'المساحة', 'طاقة الوحدات', 'دقائق التشغيل', 'ميزانية الطاقة'];
    var activeRes = caps.map(function (c, i) { return isFinite(c) ? i : -1; }).filter(function (i) { return i >= 0; });
    function loadPerUnit(fact) {
      var res = [fact.cost + fact.fixedApprox / Math.max(1, fact.orderCap), fact.size, 1, fact.minutes, fact.energy || 0];
      var load = 0;
      activeRes.forEach(function (ri) { if (caps[ri] > 0) load += res[ri] / caps[ri]; });
      return load;
    }
    function trancheValueSum(fact, from, to, exFixed) {
      var total = 0;
      for (var i = 0; i < fact.tranches.length; i++) {
        var tr = fact.tranches[i];
        var lo = Math.max(from, tr.start), hi = Math.min(to, tr.start + tr.qty);
        if (hi > lo) total += (hi - lo) * (exFixed ? tr.valueExFixed : tr.value);
      }
      return total;
    }
    facts.forEach(function (fact) {
      var load = loadPerUnit(fact);
      fact.density = fact.orderCap > 0
        ? (trancheValueSum(fact, 0, fact.orderCap, false) / fact.orderCap) / (load > 0 ? load : 0.001)
        : -Infinity;
    });
    var candidateOrder = facts.map(function (_, i) { return i; })
      .filter(function (i) { return facts[i].orderCap > 0 && facts[i].daily > 0; })
      .sort(function (a, b) { return facts[b].density - facts[a].density; });

    function density(v, jitter, rand) {
      var load = 0;
      activeRes.forEach(function (ri) { if (caps[ri] > 0) load += v.res[ri] / caps[ri]; });
      var d = load > 0 ? v.value / load : v.value * 1000;
      return jitter ? d * (0.72 + rand() * 0.56) : d;
    }
    function emptySol() { return { x: new Int32Array(vars.length), used: [0, 0, 0, 0, 0], obj: 0 }; }
    function maxAdd(sol, vi) {
      var v = vars[vi], room = v.qty - sol.x[vi];
      for (var k = 0; k < activeRes.length; k++) {
        var ri = activeRes[k];
        if (v.res[ri] > 0) room = Math.min(room, Math.floor((caps[ri] - sol.used[ri]) / v.res[ri] + 1e-9));
      }
      return Math.max(0, room);
    }
    function add(sol, vi, q) {
      if (!q) return;
      sol.x[vi] += q; sol.obj += q * vars[vi].value;
      for (var ri = 0; ri < 5; ri++) sol.used[ri] += q * vars[vi].res[ri];
    }
    function greedy(order) {
      var sol = emptySol();
      order.forEach(function (vi) {
        if (vars[vi].value <= 0) return;
        add(sol, vi, maxAdd(sol, vi));
      });
      return sol;
    }
    function clone(sol) { return { x: Int32Array.from(sol.x), used: sol.used.slice(), obj: sol.obj }; }
    function localSearch(sol, dl, counter) {
      var improved = true, guard = 0;
      var byDensity = vars.map(function (_, i) { return i; })
        .sort(function (a, b) { return density(vars[b]) - density(vars[a]); });
      var candIn = byDensity.filter(function (vi) { return sol.x[vi] < vars[vi].qty && vars[vi].value > 0; }).slice(0, vars.length > 6000 ? 320 : 900);
      var candOut = byDensity.filter(function (vi) { return sol.x[vi] > 0; }).slice(-(vars.length > 6000 ? 320 : 900)).reverse();
      while (improved && guard++ < 40 && Date.now() < dl) {
        improved = false;
        for (var a = 0; a < candIn.length; a++) {
          var vi = candIn[a];
          if (vars[vi].value <= 0) continue;
          var room = maxAdd(sol, vi);
          if (room > 0) { add(sol, vi, room); improved = true; }
        }
        for (var b = 0; b < candIn.length && Date.now() < dl; b++) {
          var vin = candIn[b];
          if (sol.x[vin] >= vars[vin].qty || vars[vin].value <= 0) continue;
          for (var c = 0; c < candOut.length; c++) {
            var vout = candOut[c];
            if (vout === vin || sol.x[vout] <= 0) continue;
            counter.n++;
            if ((counter.n & 4095) === 0 && Date.now() >= dl) return sol;
            var qOut = Math.min(sol.x[vout], Math.max(1, Math.ceil(vars[vin].res[0] / Math.max(0.01, vars[vout].res[0]))));
            var before = sol.obj, snapXIn = sol.x[vin], snapXOut = sol.x[vout], snapUsed = sol.used.slice();
            add(sol, vout, -qOut);
            var qIn = maxAdd(sol, vin);
            if (qIn > 0) add(sol, vin, qIn);
            if (sol.obj > before + 1e-9) { improved = true; break; }
            sol.x[vin] = snapXIn; sol.x[vout] = snapXOut; sol.used = snapUsed; sol.obj = before;
          }
        }
        for (var d2 = 0; d2 < vars.length; d2++)
          if (sol.x[d2] > 0 && vars[d2].value < 0) { add(sol, d2, -sol.x[d2]); improved = true; }
      }
      return sol;
    }
    /* حد أعلى مرخّي: كسري ومن غير ثابتات/MOQ/عقوبات لينة — الفجوة بتشمل تكلفة دول، ومعلن كده */
    function fractionalBound(loadOf, capacity) {
      var order = vars.map(function (_, i) { return i; }).filter(function (i) { return vars[i].valueExFixed > 0; })
        .sort(function (a, b) { return (vars[b].valueExFixed / Math.max(1e-12, loadOf(vars[b]))) - (vars[a].valueExFixed / Math.max(1e-12, loadOf(vars[a]))); });
      var bound = 0, left = capacity;
      order.forEach(function (vi) {
        var load = loadOf(vars[vi]) * vars[vi].qty;
        if (load <= 0) { bound += vars[vi].valueExFixed * vars[vi].qty; return; }
        var take = Math.min(1, left / load);
        if (take > 0) { bound += take * vars[vi].valueExFixed * vars[vi].qty; left -= take * load; }
      });
      return bound;
    }
    var upper = vars.reduce(function (a, v) { return a + Math.max(0, v.valueExFixed) * v.qty; }, 0);
    activeRes.forEach(function (ri) {
      upper = Math.min(upper, fractionalBound(function (v) { return v.res[ri]; }, caps[ri]));
    });
    if (activeRes.length > 1) {
      upper = Math.min(upper, fractionalBound(function (v) {
        return activeRes.reduce(function (a, ri) { return a + (caps[ri] > 0 ? v.res[ri] / caps[ri] : 0); }, 0);
      }, activeRes.length));
    }

    /* ---------- تقييم دقيق لأي متجه شراء (MOQ/ثابتات/قيود/توافر/عقوبات لينة) ---------- */
    function evaluate(buys) {
      var merch = 0, spaceUsed = 0, units = 0, minutes = 0, energyUsed = 0;
      var lineFixed = 0, supplierMap = {}, supplierActive = {};
      var parts = { profit: 0, availability: 0, delivery: 0, liquidity: 0, energy: 0, soft: 0, fixed: 0 };
      var demandAfter = 0, salesAfter = 0, demandAll = 0, salesAll = 0;
      var urgentNeed = 0, urgentCovered = 0, moqViolations = 0;
      for (var i = 0; i < facts.length; i++) {
        var fact = facts[i], buy = buys[i] || 0;
        if (buy > 0 && fact.effectiveMoq > 0 && buy < fact.effectiveMoq) moqViolations++;
        if (fact.daily > 0) {
          var after = buy > 0 ? expectedMin(fact.expLeft + fact.onOrder + buy, fact.mu2, fact.sigma2) : fact.baselineAfter;
          demandAfter += fact.mu2; salesAfter += after;
          demandAll += fact.mu1 + fact.mu2; salesAll += fact.phase1Sales + after;
          urgentNeed += fact.urgentNeed; urgentCovered += Math.min(fact.urgentNeed, buy);
        }
        if (!(buy > 0)) continue;
        merch += buy * fact.cost; spaceUsed += buy * fact.size; units += buy;
        minutes += buy * fact.minutes; energyUsed += buy * (fact.energy || 0);
        lineFixed += fact.fixedLine;
        if (fact.supplier) {
          supplierActive[fact.supplier] = (supplierActive[fact.supplier] || 0) + 1;
          if (fact.fixedSupplier > 0)
            supplierMap[fact.supplier] = Math.max(supplierMap[fact.supplier] || 0, fact.fixedSupplier);
        }
        for (var t = 0; t < fact.tranches.length; t++) {
          var tr = fact.tranches[t];
          var take = clamp(buy - tr.start, 0, tr.qty);
          if (take > 0) Object.keys(parts).forEach(function (k) { if (k !== 'fixed') parts[k] += take * tr.parts[k]; });
        }
      }
      var supplierFixed = Object.keys(supplierMap).reduce(function (a, k) { return a + supplierMap[k]; }, 0);
      var fixedTotal = lineFixed + supplierFixed;
      parts.fixed = -fixedPenaltyWeight * fixedTotal;
      var totalSpend = merch + fixedTotal;
      var availPct = demandAfter > 0 ? salesAfter / demandAfter : 1;
      var softPenalty = 0, softHits = [];
      if (reservePct > 0 && isFinite(cashCap) && totalSpend > cashCap * (1 - reservePct)) {
        softPenalty += (totalSpend - cashCap * (1 - reservePct)) * 0.03;
        softHits.push('احتياطي السيولة اتاكل جزئيًا');
      }
      if (demandAfter > 0 && availPct < availTarget) {
        softPenalty += (availTarget - availPct) * Math.max(100, totalSpend * 0.05);
        softHits.push('هدف التوافر بعد الوصول ' + Math.round(availTarget * 100) + '% ما اتحققش كامل (' + Math.round(availPct * 100) + '%)');
      }
      var objective = parts.profit + parts.availability + parts.delivery + parts.liquidity +
        parts.energy + parts.soft + parts.fixed - softPenalty;
      var usedArr = [totalSpend, spaceUsed, units, minutes, energyUsed];
      var feasible = moqViolations === 0 && activeRes.every(function (ri) { return usedArr[ri] <= caps[ri] + 1e-6; });
      return { objective: objective, parts: parts, softPenalty: softPenalty, softHits: softHits,
        merchandiseSpend: merch, fixedTotal: fixedTotal, lineFixed: lineFixed,
        supplierFixed: supplierFixed, supplierMap: supplierMap, supplierActive: supplierActive,
        totalSpend: totalSpend, spaceUsed: spaceUsed, units: units, minutes: minutes,
        energyUsed: energyUsed, used: usedArr, feasible: feasible, moqViolations: moqViolations,
        availabilityPct: availPct * 100,
        expectedAvailabilityPct: demandAll > 0 ? salesAll / demandAll * 100 : 100,
        replenishmentCoveragePct: urgentNeed > 0 ? urgentCovered / urgentNeed * 100 : 100 };
    }
    function fixedDueFor(fact, supplierCharged) {
      return fact.fixedLine + (fact.supplier && fact.fixedSupplier > 0 && !supplierCharged[fact.supplier] ? fact.fixedSupplier : 0);
    }
    /* إصلاح: عبوة/MOQ (رفع أو حذف بالمكسب)، جدوى صلبة بحذف الأقل كثافة،
       حذف سطور خسرانة بعد الثابتة، وتفعيل سطور رابحة فاضية — كله بتقييم دقيق للثابتات */
    function repair(buys) {
      facts.forEach(function (fact, i) {
        var q = clamp(Math.floor(buys[i] || 0), 0, fact.orderCap);
        if (fact.pack > 1) q = Math.floor(q / fact.pack) * fact.pack;
        if (q > 0 && fact.effectiveMoq > 0 && q < fact.effectiveMoq) {
          var gain = trancheValueSum(fact, 0, fact.effectiveMoq, true) - fixedPenaltyWeight * fact.fixedApprox;
          q = gain > 0 ? fact.effectiveMoq : 0;
        }
        buys[i] = q;
      });
      for (var round = 0; round < 3; round++) {
        var ev = evaluate(buys);
        if (ev.feasible) break;
        var worstRi = -1, worstRatio = 1;
        activeRes.forEach(function (ri) {
          if (caps[ri] > 0 && ev.used[ri] / caps[ri] > worstRatio) { worstRatio = ev.used[ri] / caps[ri]; worstRi = ri; }
        });
        if (worstRi < 0) break;
        var used = ev.used.slice(), supplierActive = Object.assign({}, ev.supplierActive);
        var cands = facts.map(function (fact, i) { return i; }).filter(function (i) { return buys[i] > 0; })
          .sort(function (a, b) {
            function dens(i) {
              var fact = facts[i];
              var contrib = trancheValueSum(fact, 0, buys[i], true) - fixedPenaltyWeight * fact.fixedApprox;
              var resUse = [buys[i] * fact.cost + fact.fixedApprox, buys[i] * fact.size, buys[i],
                buys[i] * fact.minutes, buys[i] * (fact.energy || 0)][worstRi];
              return contrib / Math.max(1e-9, resUse);
            }
            return dens(a) - dens(b);
          });
        for (var ci = 0; ci < cands.length; ci++) {
          if (used[worstRi] <= caps[worstRi] + 1e-6) break;
          var idx = cands[ci], fact2 = facts[idx], q2 = buys[idx];
          var fixedSaving = fact2.fixedLine +
            (fact2.supplier && supplierActive[fact2.supplier] === 1 ? fact2.fixedSupplier : 0);
          used[0] -= q2 * fact2.cost + fixedSaving;
          used[1] -= q2 * fact2.size; used[2] -= q2;
          used[3] -= q2 * fact2.minutes; used[4] -= q2 * (fact2.energy || 0);
          if (fact2.supplier) supplierActive[fact2.supplier]--;
          buys[idx] = 0;
        }
      }
      /* حذف سطر مساهمته سالبة بعد ثابتته الفعلية */
      var ev2 = evaluate(buys), supActive = Object.assign({}, ev2.supplierActive);
      facts.forEach(function (fact, i) {
        if (!(buys[i] > 0)) return;
        var fixedExact = fact.fixedLine +
          (fact.supplier && supActive[fact.supplier] === 1 ? fact.fixedSupplier : 0);
        var contrib = trancheValueSum(fact, 0, buys[i], true) - fixedPenaltyWeight * fixedExact;
        if (contrib < 0) {
          buys[i] = 0;
          if (fact.supplier) supActive[fact.supplier]--;
        }
      });
      /* تفعيل سطور فاضية رابحة بترتيب الكثافة، بحجم MOQ أو السقف أيهما أكسب ويسع */
      var ev3 = evaluate(buys);
      var used3 = ev3.used.slice(), charged = {};
      Object.keys(ev3.supplierMap).forEach(function (k) { charged[k] = true; });
      candidateOrder.forEach(function (i) {
        var fact = facts[i];
        if (buys[i] > 0) return;
        var fixedDue = fixedDueFor(fact, charged);
        var sizes = [];
        var minSize = fact.effectiveMoq > 0 ? fact.effectiveMoq : Math.min(fact.orderCap, Math.max(1, fact.urgentNeed));
        [minSize, fact.orderCap].forEach(function (sz) {
          sz = adjustBuyQty(sz, fact);
          if (sz > 0 && sizes.indexOf(sz) < 0) sizes.push(sz);
        });
        var bestSize = 0, bestGain = 0;
        sizes.forEach(function (sz) {
          var addUsed = [sz * fact.cost + fixedDue, sz * fact.size, sz, sz * fact.minutes, sz * (fact.energy || 0)];
          var fits = activeRes.every(function (ri) { return used3[ri] + addUsed[ri] <= caps[ri] + 1e-6; });
          if (!fits) return;
          var gain = trancheValueSum(fact, 0, sz, true) - fixedPenaltyWeight * fixedDue;
          if (gain > bestGain) { bestGain = gain; bestSize = sz; }
        });
        if (bestSize > 0) {
          buys[i] = bestSize;
          used3[0] += bestSize * fact.cost + fixedDue; used3[1] += bestSize * fact.size;
          used3[2] += bestSize; used3[3] += bestSize * fact.minutes; used3[4] += bestSize * (fact.energy || 0);
          if (fact.supplier && fact.fixedSupplier > 0) charged[fact.supplier] = true;
        }
      });
      return buys;
    }

    /* بدايات متعددة حتمية + بداية دافئة من الحل السابق (إعادة تحسين) */
    var runs = [], counter = { n: 0 };
    var startsWanted = vars.length > 6000 ? 4 : vars.length > 1500 ? 6 : 10;
    var best = null;
    function consider(sol, name, started) {
      sol = localSearch(sol, Math.min(mainDeadline, Date.now() + Math.max(25, timeBudget / 6)), counter);
      runs.push({ name: name, objective: Math.round(sol.obj * 100) / 100,
        runtimeMs: Math.max(0, Date.now() - started), progressPct: 100 });
      if (!best || sol.obj > best.obj) best = clone(sol);
    }
    var baseOrder = vars.map(function (_, i) { return i; })
      .sort(function (a, b) { return density(vars[b]) - density(vars[a]); });
    var s0 = Date.now(); consider(greedy(baseOrder), 'جشع بكثافة القيمة/المورد', s0);
    var byValue = vars.map(function (_, i) { return i; })
      .sort(function (a, b) { return vars[b].value - vars[a].value; });
    if (Date.now() < mainDeadline) { s0 = Date.now(); consider(greedy(byValue), 'جشع بأعلى قيمة وحدة', s0); }
    if (config.prev) {
      s0 = Date.now();
      var warm = emptySol(), prevMap = {};
      (Array.isArray(config.prev) ? config.prev : []).forEach(function (r) { prevMap[r.id] = num(r.buy); });
      if (!Array.isArray(config.prev)) Object.keys(config.prev).forEach(function (k) { prevMap[k] = num(config.prev[k]); });
      vars.forEach(function (v, vi) {
        var want = Math.min(v.qty, Math.max(0, Math.floor(prevMap[facts[v.item].id] || 0)));
        prevMap[facts[v.item].id] = Math.max(0, (prevMap[facts[v.item].id] || 0) - want);
        add(warm, vi, Math.min(want, maxAdd(warm, vi)));
      });
      consider(warm, 'إعادة تحسين من الحل السابق', s0);
    }
    activeRes.forEach(function (ri) {
      if (Date.now() >= mainDeadline) return;
      var ord = vars.map(function (_, i) { return i; }).sort(function (a, b) {
        return (vars[b].value / Math.max(1e-9, vars[b].res[ri])) - (vars[a].value / Math.max(1e-9, vars[a].res[ri]));
      });
      s0 = Date.now(); consider(greedy(ord), 'جشع بقيد ' + resNames[ri], s0);
    });
    for (var st = 0; st < startsWanted && Date.now() < mainDeadline; st++) {
      var rand = seededRand(987654321 + st * 7919 + vars.length);
      var order = vars.map(function (_, i) { return i; })
        .sort(function (a, b) { return density(vars[b], true, rand) - density(vars[a], true, rand); });
      s0 = Date.now(); consider(greedy(order), 'بداية مضطربة حتمية ' + (st + 1), s0);
    }
    if (!best) best = emptySol();
    var buys = facts.map(function () { return 0; });
    vars.forEach(function (v, vi) { buys[v.item] += best.x[vi]; });
    buys = repair(buys);
    var bestEval = evaluate(buys);
    if (!bestEval.feasible) { buys = repair(buys.map(function () { return 0; })); bestEval = evaluate(buys); }

    /* ---------- LNS: تدمير جزء من الحل وإصلاحه جشعًا بتنويع حتمي ----------
       أنماط تدمير بالتناوب: عشوائي / الأسوأ كثافة / عنقود مورد-فئة.
       القبول بتحسن دالة الهدف الدقيقة (ثابتات/MOQ/عقوبات لينة داخلة) بس،
       وضمن نفس ميزانية الوقت — مفيش وعد أمثلية، والفجوة عن الحد المرخّي معلنة. */
    var lns = { iterations: 0, accepted: 0, destroyedAvg: 0, runtimeMs: 0,
      note: 'تدمير وإصلاح (LNS) حتمي البذرة داخل ميزانية الوقت؛ القبول بتحسن الهدف الدقيق بس.' };
    var lnsStart = Date.now();
    var rng = seededRand(1234567 + vars.length * 31 + facts.length);
    var maxIter = vars.length > 6000 ? 50 : vars.length > 1500 ? 100 : 250;
    var noImprove = 0, destroyedTotal = 0;
    function repairGreedy(cand, destroyedSet, strict) {
      var ev = evaluate(cand), used = ev.used.slice(), charged = {};
      Object.keys(ev.supplierMap).forEach(function (k) { charged[k] = true; });
      /* strict (مع تدمير الأسوأ): إصلاح بترتيب الكثافة الصارم عشان الكاش المتحرر يروح للأفضل فعلًا.
         غير كده تنويع ببداية عشوائية وتخطي، عشان ما نرجعش لنفس الحل كل مرة. */
      var offset = strict || !candidateOrder.length ? 0 : Math.floor(rng() * candidateOrder.length);
      for (var k = 0; k < candidateOrder.length; k++) {
        var i = candidateOrder[(offset + k) % candidateOrder.length];
        var fact = facts[i];
        if (cand[i] >= fact.orderCap) continue;
        if (!strict && rng() < 0.08) continue; /* تنويع: تخطي عشوائي حتمي البذرة */
        var capForItem = !strict && destroyedSet[i] && rng() < 0.5
          ? Math.max(fact.effectiveMoq, Math.min(fact.orderCap, fact.urgentNeed || fact.orderCap))
          : fact.orderCap;
        if (capForItem <= cand[i]) continue;
        var fixedDue = cand[i] > 0 ? 0 : fixedDueFor(fact, charged);
        var maxTarget = capForItem;
        var perUnit = [fact.cost, fact.size, 1, fact.minutes, fact.energy || 0];
        activeRes.forEach(function (ri) {
          var room = caps[ri] - used[ri] - (ri === 0 ? fixedDue : 0);
          if (perUnit[ri] > 0) maxTarget = Math.min(maxTarget, cand[i] + Math.floor(room / perUnit[ri] + 1e-9));
        });
        var target = adjustBuyQty(maxTarget, fact);
        if (target <= cand[i]) continue;
        if (cand[i] === 0 && fact.effectiveMoq > 0 && target < fact.effectiveMoq) continue;
        var gain = trancheValueSum(fact, cand[i], target, true) -
          (cand[i] === 0 ? fixedPenaltyWeight * fixedDue : 0);
        if (gain <= 0) continue;
        var delta = target - cand[i];
        used[0] += delta * fact.cost + fixedDue; used[1] += delta * fact.size;
        used[2] += delta; used[3] += delta * fact.minutes; used[4] += delta * (fact.energy || 0);
        cand[i] = target;
        if (fact.supplier && fact.fixedSupplier > 0) charged[fact.supplier] = true;
      }
      return cand;
    }
    while (Date.now() < deadline && lns.iterations < maxIter && noImprove < (vars.length > 1500 ? 25 : 60)) {
      var active = [];
      for (var ai = 0; ai < facts.length; ai++) if (buys[ai] > 0) active.push(ai);
      if (active.length < 2 || candidateOrder.length < 2) break;
      lns.iterations++;
      var frac = 0.05 + rng() * 0.2;
      var destroyCount = clamp(Math.round(active.length * frac), 2, 80);
      var mode = lns.iterations % 3, chosen = [];
      if (mode === 1) {
        chosen = active.slice().sort(function (a, b) {
          function dens(i) {
            var fact = facts[i];
            return (trancheValueSum(fact, 0, buys[i], true) - fixedPenaltyWeight * fact.fixedApprox) /
              Math.max(1, buys[i] * Math.max(1e-9, loadPerUnit(fact)));
          }
          return dens(a) - dens(b);
        }).slice(0, destroyCount);
      } else if (mode === 2) {
        var seedIdx = active[Math.floor(rng() * active.length)], seedFact = facts[seedIdx];
        var cluster = active.filter(function (i) {
          return i !== seedIdx && ((seedFact.supplier && facts[i].supplier === seedFact.supplier) ||
            (seedFact.cat && facts[i].cat === seedFact.cat));
        });
        chosen = [seedIdx].concat(cluster.slice(0, destroyCount - 1));
        var pool = active.filter(function (i) { return chosen.indexOf(i) < 0; });
        while (chosen.length < destroyCount && pool.length)
          chosen.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]);
      } else {
        var pool2 = active.slice();
        while (chosen.length < destroyCount && pool2.length)
          chosen.push(pool2.splice(Math.floor(rng() * pool2.length), 1)[0]);
      }
      var cand = buys.slice(), destroyedSet = {};
      chosen.forEach(function (i) {
        destroyedSet[i] = true;
        if (rng() < 0.3 && cand[i] > facts[i].effectiveMoq) {
          cand[i] = adjustBuyQty(Math.floor(cand[i] / 2), facts[i]);
        } else cand[i] = 0;
      });
      destroyedTotal += chosen.length;
      cand = repairGreedy(cand, destroyedSet, mode === 1);
      var candEval = evaluate(cand);
      if (candEval.feasible && candEval.objective > bestEval.objective + 1e-9) {
        buys = cand; bestEval = candEval; lns.accepted++; noImprove = 0;
      } else noImprove++;
    }
    lns.destroyedAvg = lns.iterations ? Math.round(destroyedTotal / lns.iterations * 10) / 10 : 0;
    lns.runtimeMs = Math.max(0, Date.now() - lnsStart);
    facts.forEach(function (fact, i) { fact.buy = buys[i]; });
    var finalEval = bestEval;

    /* تقييم نهائي معلن: هامش محمي دقيق لكل سطر + سيولة + ثابتات منسوبة */
    var protectedMargin = 0, protectedUnits = 0;
    var supplierAttributed = {};
    facts.forEach(function (fact) {
      fact.fixedCost = 0;
      if (!(fact.buy > 0)) return;
      fact.fixedCost = fact.fixedLine;
      if (fact.supplier && fact.fixedSupplier > 0 && !supplierAttributed[fact.supplier]) {
        fact.fixedCost += fact.fixedSupplier;
        supplierAttributed[fact.supplier] = true;
      }
      var pc = protectedCalc({ stock: fact.inventoryPosition, buy: fact.buy, daily: fact.daily, sd: fact.sd,
        se: fact.se, lead: fact.lead, horizonDays: horizon, expiryDays: fact.expiryDays,
        unitMargin: fact.unitMargin });
      fact.protectedUnits = Math.round(pc.units * 100) / 100;
      fact.protectedMargin = round2(pc.margin);
      protectedMargin += pc.margin; protectedUnits += pc.units;
      var liq = rowLiquidity(fact.buy * fact.cost, fact.stock, fact.buy, fact.daily, fact.lead, horizon, rateInfo.rate);
      fact.liquidityDiscount = round2(liq.discount);
      fact.avgCapitalDays = Math.round(liq.avgCapitalDays * 10) / 10;
    });
    var fixed = fixedTotalsFor(facts.map(function (fact) {
      return { buy: fact.buy, fixedLine: fact.fixedLine, fixedSupplier: fact.fixedSupplier, supplierKey: fact.supplier };
    }));
    var spend = round2(finalEval.totalSpend), merchandiseSpend = round2(finalEval.merchandiseSpend);
    var liquidity = liquiditySummary(facts.filter(function (f) { return f.buy > 0; }).map(function (f) {
      return { spend: f.buy * f.cost, liquidityDiscount: f.liquidityDiscount || 0, avgCapitalDays: f.avgCapitalDays || 0 };
    }), rateInfo, merchandiseSpend);
    var gapPct = upper > 0 ? Math.max(0, (upper - Math.max(0, finalEval.objective)) / upper * 100) : 0;
    var binding = activeRes.map(function (ri) {
      var used = finalEval.used[ri];
      return { name: resNames[ri], used: Math.round(used * 100) / 100, cap: caps[ri],
        slack: Math.round((caps[ri] - used) * 100) / 100,
        pct: caps[ri] > 0 ? Math.round(used / caps[ri] * 1000) / 10 : 0,
        binding: caps[ri] > 0 && used / caps[ri] >= 0.985 };
    });
    /* باك تست: توقع آخر 14 يوم من السلسلة مقابل الفعلي (بانكماش متوسط النافذة لو منطبق) */
    var btErr = [], btN = 0;
    items.forEach(function (it) {
      var s = it.series || []; if (s.length < 28) return;
      var train = s.slice(0, -14), actual = s.slice(-14).reduce(function (a, x) { return a + num(x); }, 0);
      var pred = forecast(train, it.daily).daily * 14;
      if (actual > 0) { btErr.push(Math.abs(pred - actual) / actual); btN++; }
    });
    var backtest = btN ? { items: btN, mapePct: Math.round(mean(btErr) * 1000) / 10 } : null;
    var confShare = facts.length ? facts.filter(function (f) { return f.confidence === 'عالية' || f.confidence === 'متوسطة'; }).length / facts.length : 0;
    var confidence = Math.round(clamp((1 - gapPct / 100) * 0.55 + confShare * 0.45, 0, 1) * 100);
    var changedLines = null;
    if (config.prev) {
      var pm = {};
      (Array.isArray(config.prev) ? config.prev : []).forEach(function (r) { pm[r.id] = num(r.buy); });
      if (!Array.isArray(config.prev)) Object.keys(config.prev).forEach(function (k) { pm[k] = num(config.prev[k]); });
      changedLines = facts.filter(function (f) { return (pm[f.id] || 0) !== f.buy; }).length;
    }
    var rows = facts.filter(function (f) { return f.daily > 0 && (f.need > 0 || f.coveredByOnOrder > 0 || f.expirySurplus > 0); }).map(function (fact) {
      var bits = ['مخزونك يكفي ' + (fact.coverDays === Infinity ? 'مدة طويلة' : Math.round(fact.coverDays * 10) / 10 + ' يوم'),
        'نقطة الطلب ' + Math.ceil(fact.rop) + ' وحدة'];
      if (fact.onOrder > 0) bits.push(onOrderBit(fact.onOrder, fact.need));
      if (fact.buy > 0 && fact.protectedUnits > 0) bits.push('متوقع يتباع من الشراء ' + Math.round(fact.protectedUnits * 10) / 10 + ' وحدة بعد الوصول خلال الأفق');
      if (fact.buy > 0 && !(fact.protectedUnits > 0)) bits.push('المخزون الحالي مغطي طلب الأفق — الشراء مش هيضيف بيع متوقع في الأفق ده');
      if (fact.moqBlocked) bits.push('اتمنع الشراء: حد أدنى الطلب ' + fact.effectiveMoq + ' أكبر مما يتباع قبل الصلاحية');
      else if (fact.buy < fact.need) bits.push('السولفر اختار ' + fact.buy + ' من احتياج ' + fact.need +
        ' (تغطية كمية ' + Math.round(fact.buy / fact.need * 100) + '% — نسبة كمية بس، مش تحقق قيود) تحت القيود والأوزان الفعلية' +
        (fact.effectiveMoq > 0 && fact.buy === 0 ? ' (أو حد أدنى طلب ' + fact.effectiveMoq + ' مش مجدي/مش متغطي)' : ''));
      if (fact.buy > fact.need && fact.effectiveMoq > fact.need) bits.push('اترفع لحد أدنى طلب المورد ' + fact.effectiveMoq + ' فوق الاحتياج ' + fact.need);
      if (fact.fixedCost > 0) bits.push('تكلفة ثابتة ' + Math.round(fact.fixedCost) + ' ج (' + fact.fixedCostScope + ')');
      if (fact.expiryCap !== Infinity && fact.need >= fact.expiryCap && fact.expiryCap > 0) bits.push('سقف الصلاحية مطبق');
      if (fact.expirySurplus > 0) bits.push('مفيش شراء: الموجود ومركز المخزون ' + fact.inventoryPosition + ' فوق سقف الصلاحية الإجمالي ' + fact.expiryTotalCap + ' — فائض ' + fact.expirySurplus + ' وحدة فوق اللي يتباع قبل انتهاء نافذة الصلاحية، فأي شراء جديد هيبقى هالك');
      if (fact.pack > 1) bits.push('عبوة ' + fact.pack);
      bits = bits.concat(metaReasonBits(fact.meta, fact.capacityBlocked ? fact.capacityCap : null));
      return { id: fact.id, name: fact.name, cat: fact.cat, supplier: fact.supplier,
        cost: fact.cost, price: fact.price, stock: fact.stock,
        lead: fact.lead, daily: fact.daily, rawDaily: fact.rawDaily, priorDaily: fact.priorDaily,
        shrinkWeight: fact.shrinkWeight, dailyLow: fact.dailyLow, dailyHigh: fact.dailyHigh,
        sd: fact.sd, se: fact.se, basis: fact.basis, confidence: fact.confidence,
        confidenceScore: fact.confidenceScore, safety: fact.safety, safetyStock: fact.safetyStock,
        periodDemand: fact.periodDemand, needBeforeCaps: fact.needBeforeCaps,
        needEquation: fact.needEquation, dailyUnit: 'وحدة/يوم',
        demandGross90: fact.demandGross90, demandReturns90: fact.demandReturns90,
        demandNet90: fact.demandNet90,
        quantityCoveragePct: quantityCoverage(fact.need, fact.buy).pct,
        quantityShortfall: quantityCoverage(fact.need, fact.buy).shortfall,
        quantityCoverage: quantityCoverage(fact.need, fact.buy),
        constraintsFeasible: !!finalEval.feasible,
        rop: fact.rop,
        coverDays: fact.coverDays, need: fact.need, orderCap: fact.orderCap,
        onOrder: fact.onOrder, inventoryPosition: fact.inventoryPosition,
        needBeforeOnOrder: fact.needBeforeOnOrder, coveredByOnOrder: fact.coveredByOnOrder,
        positionCoverDays: fact.positionCoverDays,
        expiryCap: fact.expiryCap, expiryTotalCap: fact.expiryTotalCap, expirySurplus: fact.expirySurplus, expiryDays: fact.expiryDays, expiryServiceZ: fact.expiryServiceZ, unitMargin: fact.unitMargin,
        size: fact.size, pack: fact.pack, moq: fact.moq, effectiveMoq: fact.effectiveMoq,
        moqBlocked: fact.moqBlocked, fixedLine: fact.fixedLine, fixedSupplier: fact.fixedSupplier,
        fixedCostScope: fact.fixedCostScope, status: fact.status, isDead: fact.isDead,
        isSlow: fact.isSlow, isAtRisk: fact.isAtRisk,
        minutesPerUnit: fact.minutes, energyPerUnit: fact.energy,
        capacityCap: fact.capacityCap === Infinity ? null : fact.capacityCap,
        capacityBlocked: fact.capacityBlocked,
        branchId: fact.branchId, branchName: fact.branchName,
        physicalStock: fact.physicalStock, sellableStock: fact.stock,
        batchWasteUnits: fact.batchWasteUnits, expiredUnits: fact.expiredUnits,
        supplierName: fact.supplierName, supplierChoice: fact.supplierChoice,
        leadSource: fact.leadSource, leadIsDefault: fact.leadIsDefault,
        dailySource: fact.dailySource, missing: fact.missing, assumptions: fact.assumptions,
        buy: fact.buy, spend: round2(fact.buy * fact.cost), fixedCost: round2(fact.fixedCost || 0),
        totalCost: round2(fact.buy * fact.cost + (fact.fixedCost || 0)),
        protectedUnits: fact.protectedUnits || 0, protectedMargin: fact.protectedMargin || 0,
        liquidityDiscount: fact.liquidityDiscount || 0, avgCapitalDays: fact.avgCapitalDays || 0,
        reason: bits.join(' · ') };
    }).sort(function (a, b) { return (b.buy > 0) - (a.buy > 0) || b.spend - a.spend || String(a.name).localeCompare(String(b.name), 'ar'); });
    attachExplanations(rows, isFinite(cashCap) ? cashCap : null);
    var moqInfo = {
      itemsWithMoq: facts.filter(function (f) { return f.moq > 0; }).length,
      blockedByExpiry: facts.filter(function (f) { return f.moqBlocked; }).length,
      raisedAboveNeed: facts.filter(function (f) { return f.buy > f.need && f.effectiveMoq > f.need; }).length,
      violations: finalEval.moqViolations,
      note: 'MOQ من moq/minOrder/minOrderQty في بيانات الصنف بس؛ الشراء يا صفر يا ≥الحد الأدنى (مقرب لعبوة)، وممنوع لو الحد أكبر مما يتباع قبل الصلاحية.'
    };
    var weightsOut = { profit: Math.round(W.profit * 100), availability: Math.round(W.availability * 100),
      liquidity: Math.round(W.liquidity * 100), energy: Math.round(W.energy * 100), delivery: Math.round(W.delivery * 100) };
    var partsOut = Object.keys(finalEval.parts).reduce(function (o, k) { o[k] = round2(finalEval.parts[k]); return o; }, {});
    var tradeoff = {
      weights: weightsOut, parts: partsOut, liquidityScale: liquidityScale,
      liquidity: liquidity, liquidityDiscount: liquidity.discountEGP,
      protectedMarginGross: round2(protectedMargin),
      protectedMarginNet: round2(protectedMargin - liquidity.discountEGP - fixed.total),
      fixedCostTotal: fixed.total, fixedCosts: fixed, moq: moqInfo,
      availabilityPct: Math.round(finalEval.availabilityPct * 10) / 10,
      expectedAvailabilityPct: Math.round(finalEval.expectedAvailabilityPct * 10) / 10,
      replenishmentCoveragePct: Math.round(finalEval.replenishmentCoveragePct * 10) / 10,
      cash: { cap: isFinite(cashCap) ? cashCap : null, spend: spend,
        left: isFinite(cashCap) ? round2(cashCap - spend) : null,
        reservePct: reservePct, reserveCash: isFinite(cashCap) ? round2(cashCap * reservePct) : null },
      note: 'parts مساهمات دالة هدف تفضيلية موزونة (مش فلوس مضمونة): ربح/توافر/تسليم موجب، وسيولة/طاقة/عقوبات/ثابتات سالب. ' +
        'خصم السيولة النقدي المعلن منفصل بالجنيه، ومضاعف وزن السيولة في الهدف ' + liquidityScale + '× معلن وقابل للتعديل (liquidityScale). ' +
        'التوافر = مبيعات متوقعة بعد وصول الطلب ÷ طلب ما بعد الوصول؛ والهامش الصافي = الإجمالي − خصم السيولة − الثابتات.'
    };
    var hardRules = [
      { name: 'سقف احتياج/صلاحية لكل صنف', count: facts.length },
      { name: 'كاش شامل الثابتات', count: isFinite(cashCap) ? 1 : 0 },
      { name: 'مساحة', count: isFinite(spaceCap) ? 1 : 0 },
      { name: 'طاقة وحدات', count: isFinite(capUnits) ? 1 : 0 },
      { name: 'دقائق تشغيل', count: isFinite(capMinutes) ? 1 : 0 },
      { name: 'طاقة', count: isFinite(energyCap) ? 1 : 0 },
      { name: 'عبوات صحيحة', count: facts.filter(function (f) { return f.pack > 1; }).length },
      { name: 'سعة فرع/مخزن أو حد شراء لكل صنف', count: facts.filter(function (f) { return f.capacityCap !== Infinity; }).length },
      { name: 'حد أدنى طلب MOQ', count: moqInfo.itemsWithMoq },
      { name: 'تكلفة ثابتة سطر/مورد', count: fixed.chargedLines }
    ].filter(function (r) { return r.count > 0; });
    var softRules = [
      { name: 'احتياطي سيولة', count: reservePct > 0 ? 1 : 0 },
      { name: 'هدف توافر بعد الوصول', count: 1 },
      { name: 'تغطية زايدة/راكد', count: facts.filter(function (f) { return f.isSlow || f.isDead; }).length },
      { name: 'هامش سالب', count: facts.filter(function (f) { return f.unitMargin < 0; }).length }
    ].filter(function (r) { return r.count > 0; });
    var runtimeMs = Math.max(1, Date.now() - t0);
    return {
      engine: 'solve', definitionsVersion: DEFINITIONS_VERSION,
      dataDiagnosis: dataDiagnosisOf(items),
      rows: rows, totalSpend: spend, merchandiseSpend: merchandiseSpend,
      fixedCostTotal: fixed.total, fixedCosts: fixed,
      cashLeft: isFinite(cashCap) ? round2(cashCap - spend) : null,
      protectedMargin: round2(protectedMargin), protectedUnits: Math.round(protectedUnits * 100) / 100,
      liquidityDiscount: liquidity.discountEGP, liquidity: liquidity,
      protectedMarginNet: tradeoff.protectedMarginNet,
      tradeoff: tradeoff, horizonDays: horizon, branchId: prep.branchId,
      note: 'خطة سولفر بقيود صلبة محفوظة (كاش شامل الثابتات وMOQ) وأهداف موزونة — الهامش المحمي مبيعات إضافية متوقعة بعد الوصول وخصم ما كان هيتباع من المخزون الحالي، والصافي بعد خصم السيولة المعلن والثابتات. تقديرات مش ضمان.',
      solver: {
        variables: vars.length, items: facts.length,
        hardConstraints: hardRules.reduce(function (a, r) { return a + r.count; }, 0),
        softConstraints: softRules.reduce(function (a, r) { return a + r.count; }, 0),
        hardRules: hardRules, softRules: softRules, softHits: finalEval.softHits,
        weights: weightsOut,
        objective: round2(finalEval.objective), upperBound: round2(upper),
        upperBoundBasis: 'استرخاء كسري من غير ثابتات/MOQ/عقوبات لينة — الفجوة بتشمل تكلفة دول',
        gapPct: Math.round(gapPct * 10) / 10, confidencePct: confidence,
        runtimeMs: runtimeMs, iterations: counter.n, starts: runs.length, runs: runs, lns: lns,
        binding: binding, parts: partsOut, liquidityScale: liquidityScale,
        availabilityPct: tradeoff.availabilityPct,
        expectedAvailabilityPct: tradeoff.expectedAvailabilityPct,
        replenishmentCoveragePct: tradeoff.replenishmentCoveragePct,
        softPenalty: round2(finalEval.softPenalty), moq: moqInfo, fixedCosts: fixed,
        checks: { invalidItems: invalid, expiryCapsApplied: expiryCaps, energyKnownItems: energyKnown,
          feasible: finalEval.feasible, moqViolations: finalEval.moqViolations, backtest: backtest },
        supplierSelection: {
          itemsWithOffers: facts.filter(function (f) { return f.supplierChoice; }).length,
          chosen: facts.filter(function (f) { return f.supplierChoice && f.supplierChoice.chosen; }).length,
          branchId: prep.branchId,
          method: 'allocation لكل صنف عند كمية احتياجه قبل حل الكميات — مش متغيرات صنف×فرع×مورد في السولفر (expandVariants للمراجعة)'
        },
        changedLines: changedLines, warmStarted: !!config.prev
      }
    };
  }
  function reoptimize(prevResult, items, config) {
    var cfg = Object.assign({}, config || {});
    cfg.prev = prevResult && prevResult.rows ? prevResult.rows : prevResult;
    return solve(items, cfg);
  }

  /* ---------- تشخيص: ليه مفيش حل/الحل ناقص، وأقل تغيير يفتحه ----------
     مش «القيود قافلة» وخلاص: كل قيد رابط بيتسمى برقمه وأقل تعديل محسوب
     (كاش +X ج لأول سطر/للاحتياج الكامل، MOQ ينزل لـY، صلاحية +Z يوم،
     بيانات ناقصة بالاسم وخطوتها). تقديرات من نفس needCalc بتاع السولفر. */
  function dataDiagnosisOf(prepared) {
    var missingItems = [], assumptionItems = [];
    (prepared || []).forEach(function (it) {
      var d = it.dataDiagnosis || missingData(it, {});
      if (d.missing.length) missingItems.push({ id: it.id, name: it.name,
        missing: d.missing, canComputeQty: d.canComputeQty, text: d.text });
      if (d.assumptions.length) assumptionItems.push({ id: it.id, name: it.name,
        assumptions: d.assumptions });
    });
    return { missingItems: missingItems, assumptionItems: assumptionItems,
      missingCount: missingItems.length, assumptionCount: assumptionItems.length };
  }
  function diagnose(items, config, result) {
    config = config || {};
    var horizon = Math.max(1, num(config.horizonDays, 14)), z = num(config.z, 1.65);
    var cash = config.cash == null ? null : Math.max(0, num(config.cash));
    var prep = prepareItems(items || [], Object.assign({}, config, { horizonDays: horizon, z: z }));
    var binding = [], perItem = [], minLine = null, fullNeedCost = 0, needUnits = 0, buyable = 0;
    var fixedRows = [];
    prep.items.forEach(function (it, i) {
      var f = prep.forecasts[i], nc = needCalc(it, f, horizon, z, config);
      var cost = Math.max(0, num(it.cost)), price = Math.max(0, num(it.price));
      var d = it.dataDiagnosis || missingData(it, config);
      var blockers = [];
      d.missing.filter(function (m) { return m.blocks === 'qty'; }).forEach(function (m) {
        blockers.push({ key: 'missing-' + m.key, label: 'بيانات ناقصة: ' + m.label,
          detail: '«' + it.name + '» مش هيتحسب لحد ما تكمل: ' + m.label,
          minimalChange: m.step });
      });
      if (nc.moqBlocked) {
        var shelfNeed = (f.daily > 0 && it.expiryDays != null)
          ? Math.max(0, Math.ceil((nc.effectiveMoq + nc.inventoryPosition) / f.daily) - num(it.expiryDays)) : null;
        blockers.push({ key: 'moq-expiry-capacity', label: 'حد أدنى الطلب ضد الصلاحية/السعة',
          detail: '«' + it.name + '»: حد أدنى ' + nc.effectiveMoq + ' وحدة أكبر من السقف الصلب ' +
            (nc.hardCap === Infinity ? '—' : nc.hardCap) + ' وحدة (صلاحية/سعة)',
          minimalChange: 'خفّض حد أدنى الطلب لـ' + Math.max(0, nc.hardCap === Infinity ? nc.effectiveMoq : nc.hardCap) +
            ' وحدة أو أقل' + (shelfNeed != null && shelfNeed > 0
              ? '، أو زوّد نافذة الصلاحية ' + shelfNeed + ' يوم على الأقل (عمر رف أطول/دفعة أطازج)' : '') +
            '، أو وسّع سعة الصنف/الفرع' });
      } else if (nc.expiryCap === 0 && nc.needBeforeCaps > 0) {
        blockers.push({ key: 'expiry-full', label: 'الصلاحية ممتلئة بالمخزون الحالي',
          detail: '«' + it.name + '»: مركز المخزون ' + nc.inventoryPosition +
            ' وحدة عند/فوق اللي يتباع قبل انتهاء نافذة الصلاحية (' + nc.expiryTotalCap + ' وحدة)',
          minimalChange: 'مفيش شراء سليم دلوقتي — استنى لما المركز ينزل تحت ' + nc.expiryTotalCap +
            ' وحدة ببيع فعلي، أو حرّك/خفّض المخزون الحالي؛ أي شراء الآن هالك متوقع' });
      }
      if (it.expiryDays != null && num(it.expiryDays) <= nc.lead && f.daily > 0 && nc.needBeforeCaps > 0)
        blockers.push({ key: 'lead-vs-expiry', label: 'التوريد يوصل بعد نافذة الصلاحية',
          detail: '«' + it.name + '»: مدة التوريد ' + nc.lead + ' يوم ≥ نافذة الصلاحية ' +
            num(it.expiryDays) + ' يوم — الطلب يوصل والبيع المسموح خلص/قرب يخلص',
          minimalChange: 'مورد أسرع بمدة أقل من ' + num(it.expiryDays) +
            ' يوم، أو عمر رف أطول للدفعة الجديدة (shelfLifeDays)' });
      if (cost > 0 && price > 0 && price <= cost && nc.need > 0)
        blockers.push({ key: 'negative-margin', label: 'هامش صفر/سالب',
          detail: '«' + it.name + '»: سعر البيع ' + price + ' ج ≤ التكلفة ' + cost + ' ج',
          minimalChange: 'ارفع سعر البيع فوق ' + cost + ' ج أو قلّل تكلفة الشراء — الشراء بالسعر الحالي خسارة لكل وحدة' });
      if (nc.capacityCap === 0 && nc.needBeforeCaps > 0)
        blockers.push({ key: 'capacity-zero', label: 'سعة الصنف/الفرع صفر',
          detail: '«' + it.name + '»: السعة الفاضلة المسجلة صفر',
          minimalChange: 'وسّع السعة المسجلة أو انقل مخزون — أو صحّح رقم السعة لو غلط' });
      var firstQty = Math.max(nc.effectiveMoq || 0, nc.pack || 1, 1);
      var fx = fixedOf(it);
      if (d.canComputeQty && nc.orderCap > 0 && cost > 0 && f.daily > 0) {
        buyable++;
        var lineCost = round2(firstQty * cost + fx.line + fx.supplier);
        if (!minLine || lineCost < minLine.cost)
          minLine = { id: it.id, name: it.name, qty: firstQty, cost: lineCost };
        fullNeedCost += nc.need * cost; needUnits += nc.need;
        fixedRows.push({ buy: nc.need, fixedLine: fx.line, fixedSupplier: fx.supplier,
          supplierKey: fx.supplierKey });
      }
      perItem.push({ id: it.id, name: it.name, daily: Math.round(f.daily * 100) / 100,
        lead: nc.lead, leadSource: it.leadSource, need: nc.need, needBeforeCaps: nc.needBeforeCaps,
        orderCap: nc.orderCap, expiryCap: nc.expiryCap === Infinity ? null : nc.expiryCap,
        missing: d.missing, assumptions: d.assumptions, blockers: blockers });
      blockers.forEach(function (b) { binding.push(Object.assign({ itemId: it.id, itemName: it.name }, b)); });
    });
    fullNeedCost = round2(fullNeedCost + fixedTotalsFor(fixedRows).total);
    var shortfall = null;
    if (result && Array.isArray(result.rows))
      shortfall = result.rows.reduce(function (a, r) {
        return a + Math.max(0, num(r.need) - num(r.buy)); }, 0);
    if (cash != null && minLine && cash < minLine.cost)
      binding.unshift({ key: 'cash-first-line', label: 'الكاش أقل من أرخص سطر قابل للشراء',
        detail: 'ميزانية ' + cash + ' ج، وأرخص سطر سليم «' + minLine.name + '» × ' +
          minLine.qty + ' وحدة = ' + minLine.cost + ' ج شامل الثابتات',
        minimalChange: 'زوّد الميزانية ' + round2(minLine.cost - cash) + ' ج على الأقل عشان أول سطر يفتح (' +
          minLine.cost + ' ج)، أو قلّل حد أدنى/ثابتة السطر ده' });
    else if (cash != null && fullNeedCost > cash && (shortfall == null || shortfall > 0) && needUnits > 0)
      binding.unshift({ key: 'cash-full-need', label: 'الكاش لا يغطي الاحتياج الكامل',
        detail: 'الاحتياج الكامل بعد سقوف الصلاحية/السعة ' + needUnits + ' وحدة بـ' + fullNeedCost +
          ' ج شامل الثابتات، والميزانية ' + cash + ' ج' +
          (shortfall != null ? ' — الناقص في الخطة الحالية ' + shortfall + ' وحدة' : ''),
        minimalChange: 'زوّد الميزانية ' + round2(fullNeedCost - cash) +
          ' ج لتغطية الاحتياج الكامل، أو اقبل تغطية جزئية مرتبة بالأولوية وسيب الباقي لدورة جاية' });
    var missingAll = perItem.length > 0 && perItem.every(function (r) {
      return r.missing.some(function (m) { return m.blocks === 'qty'; }); });
    var feasible = buyable > 0 && !(cash != null && minLine && cash < minLine.cost);
    return { feasible: feasible, canBuySomething: feasible, buyableItems: buyable,
      totalItems: perItem.length, needUnits: needUnits, fullNeedCost: fullNeedCost,
      cheapestLine: minLine, cash: cash, shortfallUnits: shortfall,
      binding: binding, perItem: perItem,
      dataDiagnosis: dataDiagnosisOf(prep.items),
      headline: !perItem.length ? 'مفيش أصناف أصلًا — ضيف صنف بتكلفته وسعره ورصيده الأول'
        : missingAll ? 'كل الأصناف ناقصها بيانات بتمنع حساب كمية — الناقص بالاسم وخطوته تحت، مش حكم عام'
        : !feasible && binding.length ? 'مفيش شراء سليم بالقيود الحالية — القيد الرابط: ' +
            binding[0].label + '. أقل تغيير: ' + binding[0].minimalChange
        : binding.length ? 'فيه شراء سليم، بس قيود رابطاه جزئيًا — أولها: ' + binding[0].label +
            '. أقل تغيير: ' + binding[0].minimalChange
        : 'القيود الحالية تسمح بشراء الاحتياج المحسوب من غير قيد رابط مسجل',
      note: 'تشخيص من نفس احتياج/سقوف السولفر (needCalc) — «أقل تغيير» حساب على الأرقام المسجلة، مش وعد إن المورد/السوق هيقبلوه.' };
  }
  function normalizedForShock(items, config) {
    return (items || []).map(function (it) {
      var li = resolveLead(it, config), di = resolveDaily(it);
      var out = Object.assign({}, it, { lead: li.lead == null ? 7 : li.lead });
      if (!(num(out.daily) > 0) && di.daily > 0) out.daily = di.daily;
      return out;
    });
  }
  function solveMetrics(p, cash) {
    var rows = (p && p.rows) || [];
    return { spend: p.totalSpend, cashLeft: p.cashLeft,
      lines: rows.filter(function (r) { return r.buy > 0; }).length,
      units: rows.reduce(function (a, r) { return a + num(r.buy); }, 0),
      shortfallUnits: rows.reduce(function (a, r) {
        return a + Math.max(0, num(r.need) - num(r.buy)); }, 0),
      protectedMarginNet: p.protectedMarginNet, protectedMargin: p.protectedMargin,
      liquidityDiscount: p.liquidityDiscount,
      availabilityPct: p.tradeoff ? p.tradeoff.availabilityPct : null,
      feasible: !(p.solver && p.solver.checks) || p.solver.checks.feasible !== false };
  }
  /* حساسية: ميزانية × طلب × مدة توريد على نفس السولفر والقيود — كل سيناريو
     حل كامل بأرقامه وفرقه عن الأساس، مش ضرب نسب في النتيجة. */
  function sensitivity(items, config) {
    config = config || {};
    var cash = config.cash == null ? null : Math.max(0, num(config.cash));
    var baseItems = normalizedForShock(items, config);
    var cfg = Object.assign({}, config, {
      timeBudgetMs: config.timeBudgetMs != null ? config.timeBudgetMs : 250 });
    function run(key, label, its, c) {
      var p = solve(its, Object.assign({}, cfg, { cash: c == null ? undefined : c }));
      var m = solveMetrics(p, c);
      m.availabilityPct = p.tradeoff ? p.tradeoff.availabilityPct : null;
      return Object.assign({ key: key, label: label, cash: c }, m);
    }
    var rows = [run('base', 'الأساس (ميزانية وطلب وتوريد حاليين)', baseItems, cash)];
    if (cash != null) {
      rows.push(run('cashHalf', 'ميزانية النص', baseItems, Math.round(cash / 2)));
      rows.push(run('cash150', 'ميزانية +50٪', baseItems, Math.round(cash * 1.5)));
      rows.push(run('cashDouble', 'ميزانية الضعف', baseItems, cash * 2));
    }
    rows.push(run('demandDown', 'طلب −20٪', shockItems(baseItems, 0.8, 0), cash));
    rows.push(run('demandUp', 'طلب +20٪', shockItems(baseItems, 1.2, 0), cash));
    rows.push(run('leadPlus3', 'توريد +3 أيام', shockItems(baseItems, 1, 3), cash));
    rows.push(run('leadPlus7', 'توريد +7 أيام', shockItems(baseItems, 1, 7), cash));
    var base = rows[0];
    rows.forEach(function (r) {
      r.spendDelta = round2(r.spend - base.spend);
      r.marginNetDelta = round2(num(r.protectedMarginNet) - num(base.protectedMarginNet));
      r.availabilityDelta = (r.availabilityPct == null || base.availabilityPct == null) ? null
        : Math.round((r.availabilityPct - base.availabilityPct) * 10) / 10;
      r.shortfallDelta = r.shortfallUnits - base.shortfallUnits;
    });
    return { rows: rows, base: base,
      note: 'كل سيناريو حل سولفر كامل بنفس القيود الصلبة (كاش/صلاحية/MOQ/سعة) مع تغيير عامل واحد — الهامش والتوافر تقديرات بمعدل الطلب المسجل، مش ضمان. مدة التوريد الأساس بمصدرها لكل صنف قبل الصدمة.' };
  }
  /* Pareto بسيط: 4 أوزان هدف على نفس القيود، والمُهيمن عليه بيتعلّم —
     ربح صافي أعلى وتوافر أعلى وكاش متبقٍ أعلى معًا = هيمنة. */
  function pareto(items, config) {
    config = config || {};
    var presets = [
      { key: 'profit', label: 'أعلى ربح', weights: { profit: 70, availability: 15, liquidity: 5, energy: 5, delivery: 5 } },
      { key: 'availability', label: 'أعلى توافر', weights: { profit: 15, availability: 70, liquidity: 5, energy: 0, delivery: 10 } },
      { key: 'liquidity', label: 'أعلى سيولة (كاش حر)', weights: { profit: 20, availability: 15, liquidity: 60, energy: 0, delivery: 5 } },
      { key: 'balanced', label: 'متوازن', weights: { profit: 30, availability: 30, liquidity: 20, energy: 10, delivery: 10 } }
    ];
    var rows = presets.map(function (pr) {
      var p = solve(items, Object.assign({}, config, { weights: pr.weights,
        timeBudgetMs: config.timeBudgetMs != null ? config.timeBudgetMs : 250 }));
      var m = solveMetrics(p, config.cash);
      return Object.assign({ key: pr.key, label: pr.label, weights: pr.weights,
        availabilityPct: p.tradeoff ? p.tradeoff.availabilityPct : null }, m);
    });
    rows.forEach(function (r) {
      r.dominated = rows.some(function (o) {
        return o !== r && num(o.protectedMarginNet) >= num(r.protectedMarginNet) &&
          num(o.availabilityPct) >= num(r.availabilityPct) &&
          num(o.cashLeft) >= num(r.cashLeft) &&
          (num(o.protectedMarginNet) > num(r.protectedMarginNet) ||
           num(o.availabilityPct) > num(r.availabilityPct) ||
           num(o.cashLeft) > num(r.cashLeft));
      });
      r.onFrontier = !r.dominated;
    });
    return { rows: rows, frontier: rows.filter(function (r) { return r.onFrontier; }),
      note: 'مقارنة 4 أوزان هدف على نفس البيانات والقيود الصلبة — اللي بره الجبهة فيه بديل أحسن منه في الربح الصافي والتوافر والكاش المتبقي معًا على التقديرات الحالية. مش أمثلية رياضية شاملة لكل الأوزان الممكنة.' };
  }
  /* اعتماد idempotent بمفتاح محتوى: نفس السطور/الهدف/الكاش = نفس المفتاح
     مهما اتداس الزر، وسطر واحد مختلف = مفتاح مختلف. */
  function approvalKey(recordOrLines, goal, cash) {
    var lines, g = goal, c = cash;
    if (Array.isArray(recordOrLines)) lines = recordOrLines;
    else if (recordOrLines && Array.isArray(recordOrLines.lines)) {
      lines = recordOrLines.lines;
      if (g == null) g = recordOrLines.goal;
      if (c == null && recordOrLines.constraints) c = recordOrLines.constraints.cash;
    } else lines = [];
    var canon = lines.filter(function (l) { return num(l.buy != null ? l.buy : l.qty) > 0; })
      .map(function (l) {
        return [l.id != null ? String(l.id) : String(l.name || l.item || ''),
          num(l.buy != null ? l.buy : l.qty), String(l.supplier || ''),
          round2(num(l.cost))].join(':');
      }).sort().join('|');
    var raw = canon + '#' + String(g || '') + '#' + (c == null ? '' : round2(num(c)));
    var h1 = 2166136261, h2 = 5381;
    for (var i = 0; i < raw.length; i++) {
      h1 ^= raw.charCodeAt(i); h1 = Math.imul(h1, 16777619);
      h2 = ((h2 << 5) + h2 + raw.charCodeAt(i)) | 0;
    }
    return 'apv-' + (h1 >>> 0).toString(36) + '-' + (h2 >>> 0).toString(36) + '-' + raw.length;
  }
  function approveOnce(log, record) {
    log = Array.isArray(log) ? log : [];
    var key = (record && record.approvalKey) || approvalKey(record);
    var legacy = record && record.approvalKeyLegacy;
    var dup = null;
    log.forEach(function (x) {
      if (x && (x.approvalKey === key || (legacy && x.approvalKey === legacy) ||
        (x.approvalKeyLegacy && x.approvalKeyLegacy === key))) dup = x;
    });
    if (dup) return { duplicate: true, key: key, record: dup, log: log.slice(),
      text: 'الخطة دي معتمدة قبل كده بنفس السطور — مفيش سجل ولا أوامر مكررة' };
    var rec = Object.assign({}, record, { approvalKey: key });
    return { duplicate: false, key: key, record: rec, log: log.concat([rec]),
      text: 'اعتماد جديد اتسجل بمفتاح محتوى ' + key };
  }

  var api = { forecast: forecast, forecastAll: forecastAll, plan: plan, scenarios: scenarios,
    allocate: allocate, staffPlan: staffPlan, route: route,
    whatIf: whatIf, makeRecord: makeRecord, scoreRecord: scoreRecord,
    planCSV: planCSV, alertsCSV: alertsCSV, whatsappText: whatsappText,
    valueReport: valueReport, alerts: alerts, itemFacts: itemFacts,
    parsePaste: parsePaste, validateItems: validateItems, cleanNum: cleanNum,
    objectivePlan: objectivePlan, markdownPlan: markdownPlan, churnRisk: churnRisk,
    productionPlan: productionPlan, dispatchPlan: dispatchPlan, chainPlan: chainPlan, GOALS: GOALS,
    solve: solve, reoptimize: reoptimize,
    /* حقول موسعة: تحضير (فرع/دفعات/اختيار مورد) ومتغيرات صنف×فرع×مورد للمراجعة */
    prepareItems: prepareItems, expandVariants: expandVariants,
    decisionFields: decisionFields, batchAnalysis: batchAnalysis,
    chooseSupplierOffers: function (items, opts) {
      var prep = prepareItems(items, opts || {});
      return { items: prep.items, branchId: prep.branchId,
        choices: prep.items.map(function (it) {
          return { id: it.id, name: it.name, supplierChoice: it.decisionMeta.supplierChoice };
        }) };
    },
    /* تعريفات موحدة للواجهة: ما تخترعش حدود راكد/مهدد خاصة بيها */
    THRESHOLDS: THRESHOLDS, DEFINITIONS: DEFINITIONS, DEFINITIONS_VERSION: DEFINITIONS_VERSION,
    classifyItem: classifyItem,
    /* هامش محمي لسطر واحد: {stock,buy,daily,sd,se,lead,horizonDays,expiryDays,unitMargin} */
    protectedFor: protectedCalc, onOrderOf: onOrderOf,
    /* تغطية كمية (need,buy) — منفصلة عن جدوى القيود */
    quantityCoverage: quantityCoverage,
    /* DIOS: مصدر الرقم/الناقص بالاسم/تشخيص قيد رابط/حساسية/Pareto/اعتماد مرة واحدة */
    resolveLead: resolveLead, resolveDaily: resolveDaily, missingData: missingData,
    reorderCalc: reorderCalc, explainRow: explainRow, diagnose: diagnose,
    sensitivity: sensitivity, pareto: pareto,
    approvalKey: approvalKey, approveOnce: approveOnce };
  if (typeof window !== 'undefined') window.QDecision = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
