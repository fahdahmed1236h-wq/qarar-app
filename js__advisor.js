/* QARAR 2 — محرك الخطط: بيحوّل بيانات المحل لأرقام قرار (مخزون ROP/ABC، هامش، قائمة، إنتاجية، كاش فلو ٣٠ يوم، ذروة).
   كل رقم هنا محسوب من بيانات المستخدم. لو حاجة ناقصة، بنقول إنها ناقصة ومش بنخترعها. */
(function () {
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(Number(n) || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function pct(n) { return (Math.round((Number(n) || 0) * 10) / 10) + '%'; }
  function dayISO(d) { try { return window.QDay.iso(d); } catch (e) { return d.toISOString().slice(0, 10); } }

  /* بوابة كفاية البيانات: مفيش نصيحة ولا طمأنة («مفيش قرار عاجل») من غير بيانات تكفي للحكم.
     لو سكربت البوابة لسه ما اتربطش في index، فحص محلي محافظ: أصناف + طلبات مسجلة. */
  function gateOf(D) {
    try { if (window.QDataGate) return window.QDataGate.evaluate(D); } catch (e) {}
    var ok = !!D && (D.items || []).length > 0 && (D.orders || []).length > 0;
    return { level: ok ? 'usable' : 'insufficient', canJudge: ok, canRecommend: false,
      isDemo: !!(D && D.demo), missing: [], checks: null,
      headline: 'البيانات الحالية مش كفاية لحكم موثوق', detail: '',
      nextStep: 'سجّل أصنافك بالتكلفة وسعر البيع والكمية، وسجّل مبيعات حديثة، وبعدين ارجع للنصيحة.' };
  }
  function gateBlock(A, what) {
    var body;
    try { body = window.QDataGate ? window.QDataGate.text(A.gate) : A.gate.headline + '\n• ' + A.gate.nextStep; }
    catch (e) { body = A.gate.headline + '\n• ' + A.gate.nextStep; }
    return '**مش قادر أديك ' + what + ' موثوقة لسه**\n' + body +
      '\n\nمن غير البيانات دي أي رقم أو طمأنة هيبقى تخمين، فمش هخترعه.';
  }
  function gateCaveat(A) {
    if (!A.gate || !A.gate.missing || !A.gate.missing.length) return '';
    return '⚠️ تنبيه بيانات: ' + A.gate.missing.slice(0, 3).map(function (m) { return m.label; }).join(' · ') + '.\n\n';
  }

  /* أيام الصلاحية الفاضلة: رقم صغير = أيام، نص = تاريخ (Origin) */
  function expDays(v) {
    if (v == null || v === '') return null;
    var n = Number(v);
    if (isFinite(n) && String(v).trim() !== '' && n < 20000) return Math.floor(n);
    var s = String(v).trim(), d = null, m;
    if ((m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/))) d = new Date(+m[1], +m[2] - 1, +m[3]);
    else if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) { var y = +m[3]; if (y < 100) y += 2000; d = new Date(y, +m[2] - 1, +m[1]); }
    else { var t = Date.parse(s); if (isFinite(t)) d = new Date(t); }
    if (!d || !isFinite(d.getTime())) return null;
    var t0 = new Date(new Date().toDateString());
    return Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - t0) / 86400000);
  }
  var SAFETY_DAYS = 14;

  function data() {
    var D = {};
    try { D = window.QD.load() || {}; } catch (e) {}
    /* DIOS: dailyCalc/leadCalc/expiryDaysCalc من المبيعات والمورد، مش الحقول الخام الصفرية */
    try { if (window.QD && window.QD.metrics) window.QD.metrics(D); } catch (e) {}
    var items = (D.items || []).map(function (i) {
      var price = num(i.price), cost = num(i.cost), qty = num(i.stock);
      var daily = i.dailyCalc != null && isFinite(Number(i.dailyCalc)) ? Number(i.dailyCalc) : num(i.daily);
      var lead = i.leadCalc != null && isFinite(Number(i.leadCalc)) && Number(i.leadCalc) > 0 ? Number(i.leadCalc)
        : (num(i.lead) > 0 ? num(i.lead) : 7);
      var exp = i.expiryDaysCalc != null && isFinite(Number(i.expiryDaysCalc)) ? Math.floor(Number(i.expiryDaysCalc))
        : i.expiryDays != null && isFinite(Number(i.expiryDays)) ? Math.floor(Number(i.expiryDays))
        : expDays(i.expiry);
      /* نقطة إعادة الطلب = استهلاك مهلة التوريد + 20% أمان.
         كمية الطلب = استهلاك (المهلة + 14 يوم أمان) ناقص اللي عندك،
         وبسقف صلاحية: اللي يتباع قبل الانتهاء ناقص المخزون الحالي —
         اللي قرب ينتهي ما نشتريش منه، نبيعه الأول (Origin + سقف DIOS). */
      var ropUnits = daily * lead * 1.2;
      var targetUnits = daily * (lead + SAFETY_DAYS);
      var buyQty = Math.max(0, Math.ceil(targetUnits - qty));
      /* سقف DIOS الموحد: اللي يتباع في نافذة الصلاحية ناقص المخزون.
         لا نخصم lead مرة تانية هنا؛ مخاطرة الوصول بعد انتهاء الحالي
         تظهر في expiring، وسقف exp-lead كان بيخالف حاسبة إعادة الطلب. */
      var sellableCap = (exp !== null && daily > 0)
        ? Math.max(0, Math.floor(daily * exp) - qty) : null;
      var expiring = exp !== null && (daily > 0 ? (exp <= lead || sellableCap < 1) : exp <= 30);
      if (sellableCap !== null) buyQty = Math.min(buyQty, sellableCap);
      if (expiring) buyQty = 0;
      return {
        n: i.name || 'صنف', cat: i.cat || 'أصنافك', unit: i.unit || 'قطعة',
        qty: qty, daily: daily, price: price, cost: cost, lead: lead,
        margin: price > 0 ? (price - cost) / price : 0,
        revDay: price * daily, profitDay: (price - cost) * daily,
        cover: daily > 0 ? qty / daily : (qty > 0 ? 999 : 0),
        rop: ropUnits, ropUnits: ropUnits, targetUnits: targetUnits, safetyDays: SAFETY_DAYS,
        exp: exp, expiring: expiring,
        buyQty: buyQty
      };
    });
    var orders = D.orders || [];
    var today = new Date();
    var monthKey = dayISO(today).slice(0, 7);
    var dayOfMonth = Number(dayISO(today).slice(8, 10)) || 1;
    var mo = orders.filter(function (o) { return String(o.at || o.date || '').slice(0, 7) === monthKey; });
    var sales = mo.reduce(function (a, o) { return a + num(o.total); }, 0);
    var cogs = mo.reduce(function (a, o) { return a + num(o.cost); }, 0);
    var expenses = (D.expenses || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var dues = (D.customers || []).reduce(function (a, c) { return a + num(c.due); }, 0);
    var emps = [];
    try { emps = (window.QOps && window.QOps.employees('')) || []; } catch (e) {}
    var active = emps.filter(function (e) { return e.status !== 'مشي'; });
    var payroll = active.reduce(function (a, e) { return a + num(e.salary); }, 0);
    /* ذروة: لو الطلبات مسجلة بساعة */
    var hours = {};
    orders.forEach(function (o) {
      var t = String(o.at || o.time || '');
      var m = t.match(/T(\d{2}):/);
      if (m) hours[m[1]] = (hours[m[1]] || 0) + num(o.total);
    });
    var hourKeys = Object.keys(hours).sort(function (a, b) { return hours[b] - hours[a]; });
    return {
      items: items, orders: orders, ordersMonth: mo.length,
      sales: sales, cogs: cogs, gross: sales - cogs,
      expenses: expenses, dues: dues, emps: active, payroll: payroll,
      dayOfMonth: dayOfMonth, daysInMonth: new Date(today.getFullYear(), today.getMonth() + 1, 0).getDate(),
      perDay: sales / Math.max(1, dayOfMonth), gate: gateOf(D),
      peak: hourKeys.slice(0, 3).map(function (h) { return { h: h, v: hours[h] }; })
    };
  }

  /* ===== تحليل المخزون: ABC + نقطة إعادة الطلب + مخزون راكد ===== */
  function inventory(A) {
    var live = A.items.filter(function (i) { return i.revDay > 0; }).sort(function (a, b) { return b.revDay - a.revDay; });
    var totalRev = live.reduce(function (a, i) { return a + i.revDay; }, 0);
    var acc = 0;
    live.forEach(function (i) {
      acc += i.revDay;
      i.share = totalRev > 0 ? i.revDay / totalRev : 0;
      i.abc = acc <= totalRev * 0.7 ? 'A' : (acc <= totalRev * 0.9 ? 'B' : 'C');
    });
    var needOrder = A.items.filter(function (i) { return i.daily > 0 && i.qty < i.ropUnits; }); /* تحت نقطة إعادة الطلب شاملة الأمان */
    var outSoon = needOrder.slice().sort(function (a, b) { return a.cover - b.cover; });
    var lostPerDay = needOrder.reduce(function (a, i) { return a + i.profitDay; }, 0);
    var dead = A.items.filter(function (i) { return i.daily <= 0 && i.qty > 0; });
    var deadCash = dead.reduce(function (a, i) { return a + i.qty * i.cost; }, 0);
    var stockValue = A.items.reduce(function (a, i) { return a + i.qty * i.cost; }, 0);
    return { a: live.filter(function (i) { return i.abc === 'A'; }), b: live.filter(function (i) { return i.abc === 'B'; }), c: live.filter(function (i) { return i.abc === 'C'; }),
      needOrder: outSoon, lostPerDay: lostPerDay, dead: dead, deadCash: deadCash, stockValue: stockValue, totalRev: totalRev };
  }

  /* ===== الهامش والتسعير ===== */
  function pricing(A) {
    var withCost = A.items.filter(function (i) { return i.price > 0 && i.cost > 0; });
    var avgMargin = withCost.length ? withCost.reduce(function (a, i) { return a + i.margin; }, 0) / withCost.length : 0;
    var thin = withCost.filter(function (i) { return i.margin < 0.2 && i.daily > 0; })
      .sort(function (a, b) { return b.profitDay - a.profitDay; });
    var gain = thin.reduce(function (a, i) { var np = Math.round(i.cost / 0.75); return a + Math.max(0, (np - i.price)) * i.daily * 30; }, 0);
    return { avgMargin: avgMargin, thin: thin, gainMonth: gain };
  }

  /* ===== كاش فلو ٣٠ يوم ===== */
  function cash(A) {
    var runRate = A.perDay * 30;
    var grossRate = A.sales > 0 ? A.gross / A.sales : 0;
    var monthExpenses = A.expenses;
    var inFlow = runRate + A.dues;
    var outFlow = runRate * (1 - grossRate) + monthExpenses + A.payroll;
    return { runRate: runRate, grossRate: grossRate, inFlow: inFlow, outFlow: outFlow, net: inFlow - outFlow,
      assumed: ['المبيعات على نفس معدل الشهر الحالي', 'التحصيل من العملاء بالكامل خلال ٣٠ يوم', 'المصاريف على معدل الشهر الحالي'] };
  }

  /* ===== إنتاجية الموظفين ===== */
  function labor(A) {
    if (!A.emps.length) return { has: false, n: 0, payroll: 0, revPerHead: 0, payrollShare: 0, over: [] };
    var revPerHead = A.sales / A.emps.length;
    var share = A.sales > 0 ? A.payroll / A.sales : 0;
    var avgSalary = A.payroll / A.emps.length;
    var over = A.emps.filter(function (e) { return num(e.salary) > avgSalary * 1.3; })
      .map(function (e) { return { name: e.name || 'موظف', role: e.role || '', salary: num(e.salary), extra: num(e.salary) - avgSalary }; });
    return { has: true, n: A.emps.length, payroll: A.payroll, revPerHead: revPerHead, payrollShare: share, avgSalary: avgSalary, over: over };
  }

  /* ===== الخطط ===== */
  function planMonth() {
    var A = data();
    if (!A.gate.canJudge) return gateBlock(A, 'خطة شهر');
    var I = inventory(A), P = pricing(A), K = cash(A), L = labor(A);
    var out = [];
    out.push('**الوضع الحالي بالأرقام**');
    out.push('مبيعات الشهر: ' + money(A.sales) + ' من ' + fmt(A.ordersMonth) + ' طلب · متوسط اليوم: ' + money(A.perDay));
    out.push('تكلفة البضاعة: ' + money(A.cogs) + ' · الربح الإجمالي: ' + money(A.gross) + ' (هامش ' + pct(A.sales > 0 ? A.gross / A.sales * 100 : 0) + ')');
    out.push('مصاريف: ' + money(A.expenses) + ' · مرتبات: ' + money(A.payroll) + ' على ' + fmt(A.emps.length) + ' موظف · مستحقات عند العملاء: ' + money(A.dues));
    out.push('قيمة المخزون بالتكلفة: ' + money(I.stockValue) + ' · أصناف تحت نقطة الطلب: ' + fmt(I.needOrder.length));
    out.push('');
    var steps = [], impact = 0;
    if (I.needOrder.length) {
      var lost = Math.round(I.lostPerDay * 30);
      impact += lost;
      var buyList = I.needOrder.filter(function (i) { return !i.expiring && i.buyQty > 0; });
      var expList = I.needOrder.filter(function (i) { return i.expiring; });
      if (buyList.length) steps.push('اطلب بضاعة دلوقتي (' + fmt(buyList.length) + ' صنف تحت نقطة الطلب): ' +
        buyList.slice(0, 5).map(function (i) { return i.n + ' (' + fmt(i.buyQty) + ' ' + i.unit + ')'; }).join(' · ') +
        (buyList.length > 5 ? ' وغيره' : '') + '.');
      if (expList.length) steps.push('قرب ينتهي — ابيعه الأول (' + fmt(expList.length) + ' صنف): ' +
        expList.slice(0, 5).map(function (i) { return i.n + ' (فاضل ' + fmt(i.exp) + ' يوم، عندك ' + fmt(i.qty) + ' ' + i.unit + ')'; }).join(' · ') +
        '. مفيش شراء جديد منهم.');
    }
    if (P.thin.length) {
      impact += P.gainMonth;
      steps.push('راجع سعر ' + fmt(P.thin.length) + ' صنف هامشهم أقل من ٢٠٪: ' +
        P.thin.slice(0, 3).map(function (i) { return i.n + ' (هامش ' + pct(i.margin * 100) + ')'; }).join(' · ') +
        '. لو رفعتهم لهامش ٢٥٪ وثبت حجم البيع، الزيادة التقديرية ' + money(P.gainMonth) + ' في الشهر — متوقعة مش محققة.');
    }
    if (I.dead.length) {
      steps.push('مخزون راكد: ' + fmt(I.dead.length) + ' صنف بضاعة بـ ' + money(I.deadCash) +
        ' قاعد من غير حركة. اعمل عليهم عرض (خصم ١٥٪) بدل ما الفلوس تقعد.');
    }
    if (A.dues > 0) {
      impact += Math.round(A.dues);
      steps.push('حصّل ' + money(A.dues) + ' من العملاء — دي فلوس في إيد غيرك مش في الدرج.');
    }
    if (L.has && L.payrollShare > 0.35) {
      steps.push('المرتبات ' + (L.payrollShare > 1 ? (Math.round(L.payrollShare * 10) / 10) + ' ضعف المبيعات' : pct(L.payrollShare * 100) + ' من المبيعات') +
        '. إنتاجية الفرد ' + money(L.revPerHead) + ' في الشهر مقابل متوسط مرتب ' + money(L.avgSalary) +
        '. اللي مرتبه أعلى من المتوسط بـ٣٠٪ وأقل إنتاجية، ده اللي يتكلم معاه الأول.');
    }
    var ARN2 = ['١', '٢', '٣', '٤', '٥', '٦', '٧'];
    steps = steps.map(function (t, i) { return (ARN2[i] || (i + 1)) + ') ' + t; });
    out.push('**القرار المقترح**');
    out.push(steps.length ? 'ابدأ بالخطوة ١ و٢ الأسبوع ده — دول أسرع أثر.' : 'مفيش قرار عاجل: المخزون فوق نقطة الطلب والهامش مقبول. راقب أسبوع.');
    out.push('');
    out.push('**الخطوات بالترتيب**');
    out.push(steps.length ? steps.join('\n') : '١) سجّل أصنافك ومبيعاتك — من غير أرقام مفيش خطة.');
    out.push('');
    out.push('**الأثر المتوقع بالجنيه**');
    out.push('ده اللي أرقامك بتقوله: ' + money(impact) + ' في الشهر لو نفّذت اللي فوق. الحساب: مبيعات ضايعة من نقص المخزون ' +
      money(I.lostPerDay * 30) + ' + تحسين هامش تقديري ' + money(P.gainMonth) + ' + تحصيل ' + money(A.dues) + ' — أرقام متوقعة على افتراض ثبات الطلب والأسعار، مش ربح محقق.');
    out.push('');
    out.push('**المخاطرة**');
    out.push('رفع السعر ممكن يقلل الكمية — ارفعه على ٣ أصناف الأول وقيس أسبوع. شراء بضاعة زيادة بيحبس كاش: التزم بكمية ١٤ يوم بس. لو المبيعات مش منتظمة، توقع الـ٣٠ يوم ممكن يطلع أعلى من الحقيقة.');
    if (!A.ordersMonth) out.push('\n⚠️ مفيش طلبات مسجلة الشهر ده — الخطة دي مبنية على المخزون بس، والأرقام المالية ناقصة.');
    return gateCaveat(A) + out.join('\n');
  }

  function planWeek() {
    var A = data();
    if (!A.gate.canJudge) return gateBlock(A, 'خطة أسبوع');
    var I = inventory(A);
    if (!I.needOrder.length) return gateCaveat(A) + 'مفيش حاجة لازم تجيبها الأسبوع ده على البيانات المسجلة: الأصناف اللي ليها معدل بيع فوق نقطة إعادة الطلب. راجع تاني بعد أسبوع أو لما تسجل مبيعات أكتر.';
    var rows = I.needOrder.slice(0, 10).map(function (i, k) {
      if (i.expiring) return (k + 1) + ') ' + i.n + ' — قرب ينتهي — ابيعه الأول: فاضل ' + fmt(i.exp) + ' يوم للصلاحية، المخزون بيكفي ' +
        (i.cover === 999 ? '—' : fmt(i.cover) + ' يوم') + '، ومهلة التوريد ' + fmt(i.lead) + ' يوم. مفيش شراء منه.';
      return (k + 1) + ') ' + i.n + ' — هتخلص بعد ' + (i.cover === 999 ? '—' : fmt(i.cover) + ' يوم') +
        '، والتوريد بياخد ' + fmt(i.lead) + ' يوم (+20٪ أمان). عندك ' + fmt(i.qty) + ' ' + i.unit +
        '، ونقطة إعادة الطلب ' + fmt(i.ropUnits) + ' وحدة. اطلب ' + fmt(i.buyQty) + ' ' + i.unit +
        ' = استهلاك ' + fmt(i.lead + i.safetyDays) + ' يوم ناقص اللي عندك (تكلفة ' + money(i.buyQty * i.cost) + ').';
    });
    var cost = I.needOrder.slice(0, 10).filter(function (i) { return !i.expiring; })
      .reduce(function (a, i) { return a + i.buyQty * i.cost; }, 0);
    var nExp = I.needOrder.filter(function (i) { return i.expiring; }).length;
    return gateCaveat(A) + '**الوضع الحالي بالأرقام**\n' + fmt(I.needOrder.length) + ' صنف تحت نقطة إعادة الطلب (الكمية أقل من استهلاك التوريد + أمان).' +
      (nExp ? ' منهم ' + fmt(nExp) + ' قرب ينتهي — مش بنشتري منهم.' : '') + '\n\n' +
      '**القرار المقترح**\nاطلب دول الأسبوع ده — مش أكتر. قيمة الطلب حوالي ' + money(cost) + '.' +
      (nExp ? ' والأصناف اللي قرب تنتهي: ابيعها الأول قبل أي شراء جديد.' : '') + '\n\n' +
      '**الخطوات بالترتيب**\n' + rows.join('\n') + '\n\n' +
      '**الأثر المتوقع بالجنيه**\nلو استنيت، بتخسر ربح ' + money(I.lostPerDay * 30) + ' في الشهر من مبيعات مش هتحصل.\n\n' +
      '**المخاطرة**\nالكمية محسوبة على ١٤ يوم حركة فعلية. لو الطلب الموسمي بيزيد، زوّد ٢٠٪ بس — الزيادة بتحبس كاش.';
  }

  function planPrice() {
    var A = data(), P = pricing(A);
    /* حكم التسعير محتاج تكلفة/سعر معروفين ومعدل بيع — مش كاش مؤكد */
    var pricingOk = A.gate.checks
      ? (A.items.length > 0 && A.gate.checks.pricing.coverage >= 0.7 &&
         (A.gate.checks.sales.recentRows > 0 || A.gate.checks.sales.demandCoverage >= 0.7))
      : A.gate.canJudge;
    if (!pricingOk) return gateBlock(A, 'نصيحة تسعير');
    if (!P.thin.length) return gateCaveat(A) + 'مفيش صنف معروف التكلفة والسعر بهامش أقل من ٢٠٪ عندك دلوقتي. متوسط هامش الأصناف المعروفة ' + pct(P.avgMargin * 100) + ' — على البيانات دي متلمسش الأسعار.';
    var rows = P.thin.slice(0, 6).map(function (i, k) {
      var np = Math.round(i.cost / 0.75);
      return (k + 1) + ') ' + i.n + ': سعر ' + money(i.price) + ' · تكلفة ' + money(i.cost) + ' · هامش ' + pct(i.margin * 100) +
        ' → ارفعه لـ ' + money(np) + ' (هامش متوقع ٢٥٪) = زيادة تقديرية +' + money((np - i.price) * i.daily * 30) + ' في الشهر لو ثبت حجم البيع.';
    });
    return '**الوضع الحالي بالأرقام**\n' + fmt(P.thin.length) + ' صنف هامشهم أقل من ٢٠٪. متوسط هامش المحل ' + pct(P.avgMargin * 100) + '.\n\n' +
      '**القرار المقترح**\nارفع سعر الأصناف دي بهدوء — مش كلهم مرة واحدة.\n\n**الخطوات بالترتيب**\n' + rows.join('\n') + '\n\n' +
      '**الأثر المتوقع بالجنيه**\n+' + money(P.gainMonth) + ' في الشهر لو رفعتهم لهامش ٢٥٪ على نفس الكميات.\n\n' +
      '**المخاطرة**\nالكمية ممكن تقل. ابدأ بـ٣ أصناف، قيس أسبوع، وكمل لو الكمية ما نزلتش أكتر من ١٠٪.';
  }

  function planStaff() {
    var A = data(), L = labor(A);
    if (!L.has) return 'مفيش موظفين مسجلين، فمفيش إنتاجية أحسبها. سجّلهم من شاشة الموظفين (أو استورد إكسل) وأنا أحسب.';
    if (!(A.sales > 0)) return '**مش قادر أحكم على إنتاجية الفريق لسه**\nالموظفين مسجلين (' + fmt(L.n) +
      ') ومرتباتهم ' + money(A.payroll) + '، بس مفيش مبيعات مسجلة الشهر ده — نسبة المرتبات من المبيعات وإنتاجية الفرد مش هيتحكم عليهم من صفر مبيعات، ومش هقولك التوزيع متوازن أو النسبة مقبولة من غير بيع فعلي.\nالخطوة الجاية: سجّل مبيعات الشهر من الكاشير وارجع هنا.';
    var rows = L.over.length ? L.over.map(function (e, k) {
      return (k + 1) + ') ' + e.name + (e.role ? ' (' + e.role + ')' : '') + ': مرتب ' + money(e.salary) + ' — أعلى من متوسط ' +
        money(L.avgSalary) + ' بـ ' + money(e.extra) + ' في الشهر.';
    }) : ['مفيش حد مرتبه أعلى من المتوسط بـ٣٠٪ على المرتبات المسجلة — توزيع المرتبات متوازن، وده مش حكم على إنتاجية كل فرد.'];
    return '**الوضع الحالي بالأرقام**\nمرتبات: ' + money(L.payroll) + ' على ' + fmt(L.n) + ' موظف = ' + pct(L.payrollShare * 100) +
      ' من المبيعات. إنتاجية الفرد: ' + money(L.revPerHead) + ' مبيعات في الشهر.\n\n' +
      '**القرار المقترح**\n' + (L.payrollShare > 0.35 ? 'المرتبات عالية على مبيعاتك — راجع فرد واحد بالأرقام قبل أي تعيين جديد.' : 'النسبة تحت ٣٥٪ — مقبولة، ركّز على زيادة المبيعات مش تقليل الناس.') + '\n\n' +
      '**الخطوات بالترتيب**\n' + rows.join('\n') + '\n\n' +
      '**الأثر المتوقع بالجنيه**\nكل موظف زيادة بمرتب ' + money(L.avgSalary) + ' لازم يجيب مبيعات تغطي مرتبه + هامشك.\n\n' +
      '**المخاطرة**\nمبيعات الموظف مش مسجلة لوحدها في التطبيق، فالحكم هنا على التكلفة العامة مش على إنتاجية كل واحد. متاخدش قرار فصل من غير ما تسجل مبيعات كل واحد أسبوعين.';
  }

  function planCash() {
    var A = data(), K = cash(A), I = inventory(A);
    if (!(A.sales > 0)) return '**مش قادر أتوقع كاش ٣٠ يوم لسه**\nمفيش مبيعات مسجلة الشهر ده، فمعدل البيع اللي التوقع بيتبني عليه مجهول — مش صفر ومش موجب. اللي معروف فعلًا: مصاريف مسجلة ' +
      money(A.expenses) + ' · مرتبات ' + money(A.payroll) + ' · مستحقات عند العملاء ' + money(A.dues) +
      '.\nالخطوة الجاية: سجّل مبيعاتك من الكاشير أسبوع على الأقل وارجع هنا.';
    return '**الوضع الحالي بالأرقام**\nمعدل الشهر: ' + money(K.runRate) + ' مبيعات · هامش إجمالي ' + pct(K.grossRate * 100) + '.\n\n' +
      '**القرار المقترح**\n' + (K.net < 0 ? 'الشهر جاي سلبي — لازم تحصيل وبيع مخزون راكد قبل أي شراء جديد.' : 'الشهر جاي موجب — خلي جزء من الكاش احتياطي.') + '\n\n' +
      '**الخطوات بالترتيب**\n' +
      '١) داخل ٣٠ يوم: ' + money(K.inFlow) + ' (مبيعات + تحصيل ' + money(A.dues) + ').\n' +
      '٢) خارج ٣٠ يوم: ' + money(K.outFlow) + ' (بضاعة + مصاريف ' + money(A.expenses) + ' + مرتبات ' + money(A.payroll) + ').\n' +
      '٣) الصافي: ' + money(K.net) + '.\n' +
      (I.deadCash > 0 ? '٤) كاش محبوس في مخزون راكد: ' + money(I.deadCash) + ' — لو صفيته بخصم ١٥٪ يدخل ' + money(I.deadCash * 0.85) + '.\n' : '') +
      '\n**الأثر المتوقع بالجنيه**\nالصافي المتوقع ' + money(K.net) + ' في ٣٠ يوم.\n\n' +
      '**المخاطرة**\nالحساب مبني على افتراضات: ' + K.assumed.join(' · ') + '. أي تغيير فيهم بيغيّر النتيجة.';
  }

  function planBlockers() {
    var A = data(), I = inventory(A), L = labor(A), P = pricing(A);
    var rows = [];
    if (I.needOrder.length) rows.push('• نقص مخزون: ' + fmt(I.needOrder.length) + ' صنف — ربح مهدد تقديريًا ' + money(I.lostPerDay * 30) + ' في الشهر على معدل البيع الحالي.');
    if (I.deadCash > 0) rows.push('• مخزون راكد: ' + money(I.deadCash) + ' محبوس في ' + fmt(I.dead.length) + ' صنف مش بيتباع.');
    if (A.dues > 0) rows.push('• مستحقات: ' + money(A.dues) + ' عند العملاء — مش في الدرج.');
    if (P.thin.length) rows.push('• هوامش ضعيفة: ' + fmt(P.thin.length) + ' صنف تحت ٢٠٪ — بتشتغل وبتكسب قليل.');
    if (L.has && L.payrollShare > 0.35) rows.push('• مرتبات: ' + (L.payrollShare > 1 ? (Math.round(L.payrollShare * 10) / 10) + ' ضعف المبيعات' : pct(L.payrollShare * 100) + ' من المبيعات') + ' — أعلى من الحد الصحي.');
    if (!A.ordersMonth) rows.push('• مفيش طلبات مسجلة الشهر ده — كل الأرقام ناقصة.');
    if (!rows.length && !A.gate.canJudge) return gateBlock(A, 'حكم على عوائق الفلوس');
    return gateCaveat(A) + '**إيه اللي بيوقّف فلوسي**\n' + (rows.length ? rows.join('\n') : 'مفيش عائق واضح دلوقتي على البيانات المسجلة الكافية للحكم.') +
      '\n\nأكبر واحد فيهم ابدأ بيه النهاردة.';
  }

  function planPortfolio() {
    var A = data(), I = inventory(A);
    if (!I.a.length) return 'مفيش أصناف ليها حركة مسجلة، فمفيش تحليل قائمة. سجّل «بيع/يوم» لكل صنف الأول.';
    var stars = I.a.slice(0, 5).map(function (i) { return i.n + ' (' + money(i.revDay) + ' إيراد/يوم، ' + pct(i.margin * 100) + ' هامش)'; });
    var dogs = I.c.length ? I.c.slice(0, 5).map(function (i) { return i.n + ' (' + money(i.revDay) + ' إيراد/يوم)'; }) : [];
    return gateCaveat(A) + '**الوضع الحالي بالأرقام**\n' + fmt(I.a.length) + ' صنف بيعملوا ٧٠٪ من إيرادك اليومي المحسوب من «بيع/يوم» المسجل.\n\n' +
      '**القرار المقترح**\nنجوم القائمة: ' + stars.join(' · ') + '.\n' +
      (dogs.length ? 'كلاب القائمة (إيراد ضعيف): ' + dogs.join(' · ') + ' — قلل الكمية أو شيلهم.\n' : '') +
      '\n**الخطوات بالترتيب**\n١) خلّي النجوم متوفرة دايمًا (دي اللي بتجيب الفلوس).\n٢) اوقف شراء الكلاب.\n٣) جرّب عرض على ٣ أصناف من الكلاب.\n\n' +
      '**الأثر المتوقع بالجنيه**\nكاش يتحرر من الكلاب + مبيعات مش بتتوقف من النجوم.\n\n' +
      '**المخاطرة**\nصنف ممكن يكون «كلب» في الأرقام بس بيجيب عملاء. راجعه قبل ما تشيله.';
  }

  function peak() {
    var A = data();
    if (!A.peak.length) return 'مفيش توقيتات مسجلة للطلبات، فمش أقدر أحسب أوقات الذروة. لو الطلبات بتتسجل بالساعة، هحسبلك أعلى ٣ ساعات وأوزع الشيفتات عليها.';
    return '**أوقات الذروة (من الطلبات المسجلة)**\n' + A.peak.map(function (p, i) {
      return (i + 1) + ') الساعة ' + p.h + ':00 — مبيعات ' + money(p.v) + '.';
    }).join('\n') + '\n\nالقرار: الشيفت التاني يبدأ قبل أعلى ساعة بنص ساعة، وأي موظف إضافي في الساعات دي مش في غيرها.';
  }

  function overview() {
    var A = data();
    return { activity: (window.QD.load() || {}).profile ? (window.QD.load().profile.activity || '') : '', sales: A.sales, perDay: A.perDay,
      gross: A.gross, payroll: A.payroll, dues: A.dues, items: A.items.length, orders: A.ordersMonth,
      dataGate: { level: A.gate.level, canJudge: A.gate.canJudge, canRecommend: A.gate.canRecommend,
        missing: (A.gate.missing || []).map(function (m) { return m.key; }) } };
  }

  window.QAdvisor = {
    data: data, inventory: inventory, pricing: pricing, cash: cash, labor: labor,
    planMonth: planMonth, planWeek: planWeek, planPrice: planPrice, planStaff: planStaff,
    planCash: planCash, planBlockers: planBlockers, planPortfolio: planPortfolio, peak: peak, overview: overview
  };
})();
