/* QARAR 2 — محرك طرق الإدارة: 46 طريقة (24 مخزون + 22 إدارة شركة). كل رقم محسوب من بيانات المحل، واللي محتاج معلومة منك بيقول كده. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function pct(x) { return Math.round((x || 0) * 100) + '٪'; }
  function sum(a, f) { return a.reduce(function (s, x) { return s + (f ? f(x) : x); }, 0); }
  function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 864e5); }

  /* ---- مدخلات مساعدة من بيانات المحل ---- */
  function ctx() {
    var D = window.QD.load(), M = window.QD.metrics(D);
    var orders = D.orders || [];
    var items = D.items || [];
    // إيراد وتكلفة كل صنف من الطلبات الفعلية
    var perItem = {};
    orders.forEach(function (o) {
      var k = o.itemId || o.item;
      perItem[k] = perItem[k] || { rev: 0, cost: 0, qty: 0, name: o.item };
      perItem[k].rev += o.total; perItem[k].cost += o.cost; perItem[k].qty += o.qty;
    });
    var ranked = Object.keys(perItem).map(function (k) { return { id: k, name: perItem[k].name, rev: perItem[k].rev, qty: perItem[k].qty }; })
      .sort(function (a, b) { return b.rev - a.rev; });
    var totalRev = sum(ranked, function (x) { return x.rev; }) || 1;
    var acc = 0, aCount = 0;
    for (var i = 0; i < ranked.length; i++) { acc += ranked[i].rev; aCount++; if (acc / totalRev >= 0.8) break; }

    // تقلب الطلب لكل صنف (XYZ): معامل الاختلاف على مبيعات الأيام
    var byItemDay = {};
    orders.forEach(function (o) {
      var k = o.itemId || o.item;
      byItemDay[k] = byItemDay[k] || {};
      byItemDay[k][o.date] = (byItemDay[k][o.date] || 0) + o.qty;
    });
    function cvOf(k) {
      var days = byItemDay[k] || {}, vals = Object.keys(days).map(function (d) { return days[d]; });
      if (vals.length < 3) return null;
      var mean = sum(vals) / vals.length;
      if (!mean) return null;
      var varr = sum(vals, function (v) { return (v - mean) * (v - mean); }) / vals.length;
      return Math.sqrt(varr) / mean;
    }
    return { D: D, M: M, orders: orders, items: items, perItem: perItem, ranked: ranked, totalRev: totalRev, aCount: aCount, cvOf: cvOf };
  }

  var ORDER_COST = 50;     // تكلفة أمر الشراء (افتراض ظاهر على الشاشة)
  var HOLD_RATE = 0.20;    // تكلفة تخزين سنوية من قيمة الصنف (افتراض ظاهر)

  /* ---- الطرق الـ46 ---- */
  var M = [
    /* ===== مخزون 1–24 ===== */
    { n: 1, id: 'abc', fam: 'inv', name: 'تحليل الأصناف', why: 'رتّب أصنافك بالفلوس مش بالعدد: 20٪ من الأصناف بتعمل 80٪ من مبيعاتك، فهي اللي تتجرد كل أسبوع.',
      calc: function (c) {
        var share = c.ranked.length ? Math.round((c.aCount / c.ranked.length) * 100) : 0;
        return { line: c.aCount + ' صنف (A) بيعملوا 80٪ من مبيعتك — يعني ' + share + '٪ من الأصناف. جردهم كل أسبوع، والباقي شهري.', v: c.aCount, u: 'صنف A' };
      } },
    { n: 2, id: 'xyz', fam: 'inv', name: 'تقسيم الأصناف', why: 'قسّم الأصناف بتقلب الطلب: X طلبه ثابت، Y متقلب، Z عشوائي. مع ABC بتطلع 9 فئات، كل فئة ليها سياسة طلب.',
      calc: function (c) {
        var x = 0, y = 0, z = 0, none = 0;
        c.items.forEach(function (it) { var v = c.cvOf(it.id); if (v === null) none++; else if (v < 0.5) x++; else if (v < 1) y++; else z++; });
        return { line: 'X: ' + x + ' صنف · Y: ' + y + ' · Z: ' + z + (none ? ' · ' + none + ' صنف مبيعاته قليلة' : '') + '. Z محتاج مخزون أمان أعلى.', v: z, u: 'صنف Z' };
      } },
    { n: 3, id: 'eoq', fam: 'inv', name: 'الكمية الاقتصادية', why: 'أرخص كمية تطلبها في المرة: توازن بين تكلفة الطلب وتكلفة التخزين.',
      calc: function (c) {
        var it = c.items.slice().sort(function (a, b) { return b.daily * b.price - a.daily * a.price; })[0];
        if (!it || !it.daily) return null;
        var D = it.daily * 365, H = Math.max(1, it.cost * HOLD_RATE);
        var eoq = Math.sqrt((2 * D * ORDER_COST) / H);
        return { line: 'لـ«' + it.name + '»: اطلب ' + fmt(Math.round(eoq)) + ' وحدة كل مرة (بيعك اليومي ' + fmt(it.daily) + ').', v: Math.round(eoq), u: 'وحدة' };
      } },
    { n: 4, id: 'rop', fam: 'inv', name: 'نقطة إعادة الطلب + مخزون أمان', why: 'اطلب قبل ما تخلص بمدة التوريد + هامش أمان، مش لما توصل صفر.',
      calc: function (c) {
        var soon = c.items.filter(function (i) { return i.days < 7; }).sort(function (a, b) { return a.days - b.days; })[0] || c.items[0];
        if (!soon) return null;
        var lead = soon.lead == null ? 0 : soon.lead;
        var rop = Math.round(soon.daily * (lead + 7)), safe = Math.round(soon.daily * 7);
        return { line: '«' + soon.name + '»: اطلب لما توصل ' + fmt(rop) + ' = معدل ' + fmt(soon.daily) + '/يوم × (توريد ' + lead + ' يوم + أمان 7 أيام ' + fmt(safe) + ').', v: rop, u: 'نقطة الطلب' };
      } },
    { n: 5, id: 'minmax', fam: 'inv', name: 'حد أدنى وأقصى', why: 'حد أدنى وحد أقصى بسيط: لما توصل للحد الأدنى اطلب لحد الأقصى — أسهل طريقة للمحلات الصغيرة.',
      calc: function (c) {
        var it = c.items.slice().sort(function (a, b) { return b.daily - a.daily; })[0];
        if (!it) return null;
        var mn = Math.round(it.daily * it.lead), mx = Math.round(it.daily * (it.lead + 10));
        return { line: 'مثال على «' + it.name + '»: لما يوصل ' + fmt(mn) + ' اطلب لحد ' + fmt(mx) + '.', v: mn + '→' + mx, u: 'حد أدنى/أقصى' };
      } },
    { n: 6, id: 'jit', fam: 'inv', name: 'التوريد في وقته', why: 'مخزون قليل جدًا وطلب قبل ما يخلص بيوم. بيحرر كاش، بس خطر لو المورد بيتأخر.',
      calc: function (c) {
        var risky = c.D.suppliers.filter(function (s) { return s.lead > 7; });
        return { line: 'عندك ' + risky.length + ' مورد مدة توريده أكتر من 7 أيام — التوريد في الوقت المناسب معاهم مخاطرة. استخدمه مع الموردين السريعين بس.', v: risky.length, u: 'مورد بطيء' };
      } },
    { n: 7, id: 'jic', fam: 'inv', name: 'التخزين للأمان', why: 'خزّن ضعف الكمية قبل المواسم والأزمات عشان ماتقفش.',
      calc: function (c) {
        var stockVal = c.M.stockValue;
        return { line: 'مخزونك الحالي بيساوي ' + money(stockVal) + '. لو خزّنت ضعف الكمية للموسم، ده هيحبس ' + money(stockVal) + ' زيادة في البضاعة.', v: Math.round(stockVal), u: 'كاش إضافي' };
      } },
    { n: 8, id: 'kanban', fam: 'inv', name: 'نظام الكارتين', why: 'كارتين للصنف: لما الأول يخلص اطلب، والتاني يكفي لحد ما الطلب يوصل.',
      calc: function (c) {
        var n = c.items.filter(function (i) { return i.days < 7; }).length;
        return { line: n + ' صنف محتاج «كارت تاني» دلوقتي (تغطية أقل من 7 أيام).', v: n, u: 'كارت' };
      } },
    { n: 9, id: 'fifo', fam: 'inv', name: 'الأول داخل أول خارج', why: 'اللي دخل الأول يتباع الأول — للأكل والأدوية عشان ماتبوظش.',
      calc: function (c) {
        var exp = c.items.filter(function (i) { return i.expiry <= 30; });
        return { line: exp.length + ' صنف صلاحيته أقل من 30 يوم — لازم يخرج قبل غيره (الأقرب انتهاءً أدق ليهم).', v: exp.length, u: 'صنف' };
      } },
    { n: 10, id: 'fefo', fam: 'inv', name: 'الأقرب انتهاءً يخرج الأول', why: 'الأقرب صلاحية يتباع الأول — للصيدلية والمخبز والألبان.',
      calc: function (c) {
        var list = c.items.filter(function (i) { return i.expiry <= 45; }).sort(function (a, b) { return a.expiry - b.expiry; });
        var val = sum(list, function (i) { return i.stock * i.cost; });
        return { line: list.length ? list.length + ' صنف قرب ينتهي بقيمة ' + money(val) + ' — أولهم «' + list[0].name + '» (' + list[0].expiry + ' يوم).' : 'مفيش أصناف قرب تنتهي.', v: Math.round(val), u: 'قيمة معرّضة' };
      } },
    { n: 11, id: 'lifo', fam: 'inv', name: 'الأخير داخل أول خارج', why: 'للحسابات بس (تكلفة أحدث بضاعة). مش مناسب للبضاعة اللي بتفسد.',
      calc: function () { return { line: 'محاسبيًا بس: بيغيّر رقم تكلفة البضاعة المبيعة، مش بيغيّر الكاش اللي في إيدك.', v: '—', u: 'محاسبي' }; } },
    { n: 12, id: 'wavg', fam: 'inv', name: 'متوسط التكلفة المرجّح', why: 'متوسط تكلفة بعد كل شراء — بيدي ربح حقيقي مش تقديري.',
      calc: function (c) {
        var it = c.items.slice().sort(function (a, b) { return b.stock - a.stock; })[0];
        if (!it) return null;
        return { line: '«' + it.name + '» عندك ' + fmt(it.stock) + ' وحدة بتكلفة ' + money(it.cost) + ' للوحدة = ' + money(it.stock * it.cost) + ' في المخزن.', v: Math.round(it.stock * it.cost), u: 'قيمة' };
      } },
    { n: 13, id: 'cycle', fam: 'inv', name: 'الجرد بالدور', why: 'جرد على دفعات من غير ما تقفل المحل: A أسبوعي، B شهري، C كل 3 شهور.',
      calc: function (c) {
        var a = c.aCount, b = Math.round((c.items.length - a) * 0.4), cc = c.items.length - a - b;
        return { line: 'خطة الجرد: ' + a + ' صنف كل أسبوع (A) · ' + b + ' كل شهر (B) · ' + cc + ' كل 3 شهور (C).', v: a + '/' + b + '/' + cc, u: 'A/B/C' };
      } },
    { n: 14, id: 'perpetual', fam: 'inv', name: 'مخزون لحظي', why: 'المخزون بيتحدث مع كل بيع وشراء — الرقم اللي على الشاشة هو اللي على الرف.',
      calc: function (c) { return { line: 'شغال: كل بيع وكل استيراد بيحدّث المخزون في نفس اللحظة (' + fmt(c.orders.length) + ' حركة مسجلة).', v: fmt(c.orders.length), u: 'حركة' }; } },
    { n: 15, id: 'periodic', fam: 'inv', name: 'جرد دوري', why: 'جرد كل فترة وتسجيل الفرق بين السيستم والواقع.',
      calc: function () { return { line: 'محتاج جرد فعلي: اطبع كشف الأصناف، عدّ الرف، وسجّل الفرق — الفرق ده هو اللي بيبان كسر أو خطأ.', v: '—', u: 'محتاج عدّ' }; } },
    { n: 16, id: 'vmi', fam: 'inv', name: 'المورد يدير المخزون', why: 'المورد يشوف مخزونك ويبعت لما يقل. النسخة المتاحة هنا: تقرير جاهز تبعته للمورد.',
      calc: function (c) {
        var soon = c.items.filter(function (i) { return i.days < 7; }).length;
        return { line: 'تقرير المورد جاهز لـ ' + soon + ' صنف محتاج طلب — ابعته للمورد بدل ما تطلبه بكلام.', v: soon, u: 'صنف' };
      } },
    { n: 17, id: 'consign', fam: 'inv', name: 'بضاعة أمانة عندك', why: 'بضاعة المورد عندك، وتدفع لما تتباع بس — بيقلل الكاش المحبوس.',
      calc: function (c) { return { line: 'لو خليت ' + money(c.M.stockValue) + ' من المخزون أمانة، الكاش المحبوس ينزل لنفس الرقم تقريبًا.', v: Math.round(c.M.stockValue), u: 'كاش محبوس' }; } },
    { n: 18, id: 'dropship', fam: 'inv', name: 'شحن مباشر من المورد', why: 'متخزنش: المورد يبعت للعميل على طول — للمنتجات الغالية اللي بتتباع قليل.',
      calc: function (c) {
        var slow = c.items.filter(function (i) { return i.days > 60; });
        return { line: slow.length + ' صنف تغطيته أكتر من 60 يوم — دول مرشحين للتوصيل المباشر بدل التخزين.', v: slow.length, u: 'صنف' };
      } },
    { n: 19, id: 'crossdock', fam: 'inv', name: 'عبور مباشر من غير مخزن', why: 'البضاعة تيجي وتتبعت على طول من غير ما تدخل المخزن — بتوفر مساحة ووقت.',
      calc: function () { return { line: 'محتاج طلبات معروفة قبل التسليم — استخدمه مع العملاء اللي بيطلبوا بكميات ثابتة.', v: '—', u: 'تشغيلي' }; } },
    { n: 20, id: 'mrp', fam: 'inv', name: 'تخطيط المكونات — لو بتصنع', why: 'قائمة المكونات: عشان تعمل 100 قطعة محتاج كام كيلو خام.',
      calc: function () { return { line: 'محتاج قائمة مكونات (BOM) لكل منتج بتعمله — لو بتبيع بضاعة جاهزة، الطريقة دي مش لازمة.', v: '—', u: 'محتاج BOM' }; } },
    { n: 21, id: 'fsn', fam: 'inv', name: 'FSN — سريع/بطيء/راكد', why: 'صنّف حركة كل صنف: سريع، بطيء، راكد — والراكد هو فلوس نايمة.',
      calc: function (c) {
        var fast = 0, slow = 0, dead = 0;
        c.items.forEach(function (i) { if (i.days <= 15) fast++; else if (i.days <= 60) slow++; else dead++; });
        var deadVal = sum(c.items.filter(function (i) { return i.days > 60; }), function (i) { return i.stock * i.cost; });
        return { line: 'سريع ' + fast + ' · بطيء ' + slow + ' · راكد ' + dead + ' (راكد بقيمة ' + money(deadVal) + ').', v: Math.round(deadVal), u: 'كاش نايم' };
      } },
    { n: 22, id: 'hml', fam: 'inv', name: 'HML — غالي/متوسط/رخيص', why: 'قسّم بالسعر: الغالي محتاج رقابة وأمان أعلى، والرخيص بيتجرد بالعينة.',
      calc: function (c) {
        var prices = c.items.map(function (i) { return i.price; }).sort(function (a, b) { return a - b; });
        var hi = prices[Math.floor(prices.length * 0.8)] || 0;
        var count = c.items.filter(function (i) { return i.price >= hi; }).length;
        return { line: count + ' صنف فوق ' + money(hi) + ' — دول اللي محتاجين رقابة وجرد أدق.', v: count, u: 'صنف غالي' };
      } },
    { n: 23, id: 'ved', fam: 'inv', name: 'VED — حيوي/أساسي/مرغوب', why: 'للصيدلية: الحيوي مينفعش يخلص أبدًا، الأساسي مهم، المرغوب كمالي.',
      calc: function (c) {
        var vital = c.items.filter(function (i) { return i.days < 7; }).length;
        return { line: vital + ' صنف تغطيته أقل من أسبوع — دول «حيوي» لازم يتأمنوا قبل أي حاجة.', v: vital, u: 'صنف حيوي' };
      } },
    { n: 24, id: 'sde', fam: 'inv', name: 'سهل/متوسط/صعب التوريد', why: 'بعض الأصناف موردها واحد أو توريدها بطيء — دول محتاجين مخزون أمان أعلى.',
      calc: function (c) {
        var hard = c.D.suppliers.filter(function (s) { return s.lead >= 10; }).length;
        return { line: hard + ' مورد مدة توريده 10 أيام أو أكتر — أصنافه محتاجة مخزون أمان أعلى.', v: hard, u: 'مورد' };
      } },

    /* ===== إدارة شركة 25–46 ===== */
    { n: 25, id: 'lean', fam: 'biz', name: 'Lean — 8 أنواع هدر', why: 'الهدر مش بس بضاعة تبوظ: انتظار، نقل، حركة زيادة، مخزون راكد، معالجة مكررة.',
      calc: function (c) {
        var dead = sum(c.items.filter(function (i) { return i.days > 60; }), function (i) { return i.stock * i.cost; });
        var exp = sum(c.items.filter(function (i) { return i.expiry <= 30; }), function (i) { return i.stock * i.cost; });
        return { line: 'هدر محسوب: مخزون راكد ' + money(dead) + ' + بضاعة قرب تنتهي ' + money(exp) + '.', v: Math.round(dead + exp), u: 'هدر' };
      } },
    { n: 26, id: 'kaizen', fam: 'biz', name: 'Kaizen — تحسين صغير كل يوم', why: 'مهمة واحدة صغيرة كل يوم تصلّح حاجة — مش مشروع كبير مرة واحدة.',
      calc: function (c) {
        var it = c.items.filter(function (i) { return i.days > 60; })[0] || c.items[0];
        return { line: 'مهمة النهاردة: ' + (it ? 'رتّب رف «' + it.cat + '» وابدأ بـ«' + it.name + '».' : 'رتّب رف واحد.'), v: '1', u: 'مهمة/يوم' };
      } },
    { n: 27, id: '5s', fam: 'biz', name: '5S — تنظيم المكان', why: 'رتّب، حدّد مكان، نظّف، وحّد الطريقة، وحافظ على الاستمرار.',
      calc: function (c) { return { line: 'قائمة تحقق: ' + c.items.length + ' صنف في ' + Object.keys(c.items.reduce(function (a, i) { a[i.cat] = 1; return a; }, {})).length + ' فئة — كل فئة ليها مكان ثابت؟', v: '5 خطوات', u: 'قائمة' }; } },
    { n: 28, id: 'dmaic', fam: 'biz', name: 'Six Sigma — DMAIC', why: 'عرّف المشكلة، قيسها، حلّل السبب، حسّن، وثبّت — لأي مشكلة متكررة.',
      calc: function (c) {
        var late = c.D.orders.filter(function (o) { return o.status === 'متأخر'; }).length;
        return { line: 'مشكلة قابلة للقياس دلوقتي: ' + late + ' طلب متأخر — ابدأ بتعريف السبب (مين/إمتى) قبل الحل.', v: late, u: 'طلب متأخر' };
      } },
    { n: 29, id: 'pdca', fam: 'biz', name: 'PDCA — خطط/جرّب/قيس/ثبّت', why: 'أي قرار: خطّط، جرّب على نطاق صغير، قيس النتيجة، وثبّت أو غيّر.',
      calc: function () { return { line: 'استخدمه مع القرار الأمثل: طبّق التغيير أسبوع واحد، قيس الإيراد، وبعدها كبّر أو ارجع.', v: 'دورة', u: 'أسبوع' }; } },
    { n: 30, id: 'toc', fam: 'biz', name: 'TOC — لاقي الاختناق', why: 'فيه نقطة واحدة بتوقف كل حاجة — صلّحها هي الأول.',
      calc: function (c) {
        var peak = {};
        c.orders.forEach(function (o) { var h = (o.time || '').slice(0, 2); if (h) peak[h] = (peak[h] || 0) + 1; });
        var top = Object.keys(peak).sort(function (a, b) { return peak[b] - peak[a]; })[0];
        return { line: top ? 'أكبر زحمة عندك الساعة ' + top + ':00 (' + peak[top] + ' حركة) — الاختناق هنا، زوّد عمالة في الوقت ده.' : 'محتاج حركات بوقت مسجل عشان نلاقي الاختناق.', v: top ? top + ':00' : '—', u: 'ساعة الزحمة' };
      } },
    { n: 31, id: 'bsc', fam: 'biz', name: 'Balanced Scorecard', why: '4 جوانب: فلوس، عملاء، عمليات، تعلّم — متحكمش بالفلوس لوحدها.',
      calc: function (c) {
        return { line: 'الفلوس: هامش ' + pct(c.M.margin) + ' · العملاء: ' + fmt(c.M.customers) + ' · العمليات: ' + fmt(c.M.lowCount) + ' صنف تحت الخطر · التعلّم: ' + fmt(c.M.team) + ' عضو.', v: pct(c.M.margin), u: 'هامش' };
      } },
    { n: 32, id: 'okr', fam: 'biz', name: 'OKR — هدف و3 نتايج', why: 'هدف واحد الشهر ده و3 أرقام تقيسه — مش 20 هدف.',
      calc: function (c) {
        var target = Math.round(c.M.revenue * 1.2);
        return { line: 'هدف الشهر: مبيعات ' + money(target) + ' (زيادة 20٪ على ' + money(c.M.revenue) + ').', v: Math.round(target), u: 'هدف' };
      } },
    { n: 33, id: 'kpi', fam: 'biz', name: 'لوحة مؤشرات KPI', why: '12 مؤشر أساسي بدل ما تتفرج على كل حاجة.',
      calc: function (c) {
        var dio = c.M.revenue ? Math.round((c.M.stockValue / (c.M.cost || 1)) * 30) : 0;
        return { line: 'دوران المخزون ≈ ' + fmt(dio) + ' يوم · هامش ' + pct(c.M.margin) + ' · تحت الخطر ' + fmt(c.M.lowCount) + ' صنف · تحصيل ' + money(c.M.receivables) + '.', v: fmt(dio), u: 'يوم مخزون' };
      } },
    { n: 34, id: 'pareto', fam: 'biz', name: 'Pareto 80/20', why: '20٪ من أسبابك بتعمل 80٪ من نتيجتك — ركّز عليهم.',
      calc: function (c) {
        var top20 = c.ranked.slice(0, Math.max(1, Math.round(c.ranked.length * 0.2)));
        var share = Math.round((sum(top20, function (x) { return x.rev; }) / c.totalRev) * 100);
        return { line: 'أعلى ' + top20.length + ' صنف بيعملوا ' + share + '٪ من مبيعتك.', v: share, u: '٪' };
      } },
    { n: 35, id: 'swot', fam: 'biz', name: 'SWOT', why: 'قوة وضعف من عندك، وفرصة وتهديد من برّه — من بياناتك مش من إحساسك.',
      calc: function (c) {
        var top = c.ranked[0], dead = c.items.filter(function (i) { return i.days > 60; }).length;
        return { line: 'قوة: «' + (top ? top.name : '—') + '» أعلى مبيع · ضعف: ' + dead + ' صنف راكد · فرصة: ' + fmt(c.M.customers) + ' عميل مسجل · تهديد: ' + fmt(c.M.payables) + ' مستحق للموردين.', v: dead, u: 'صنف راكد' };
      } },
    { n: 36, id: 'pestel', fam: 'biz', name: 'PESTEL', why: 'عوامل برّه المحل: سياسة، اقتصاد، مجتمع، تكنولوجيا، بيئة، قانون.',
      calc: function () { return { line: 'محتاج تحديث يدوي منك: أسعار الموردين، قرارات الضرايب، والمواسم — التطبيق مابيقراهاش لوحده.', v: '—', u: 'محتاج إدخال' }; } },
    { n: 37, id: 'porter', fam: 'biz', name: 'Porter — 5 قوى', why: 'منافسين، موردين، عملاء، بدائل، وداخلين جدد — مين بيضغط على ربحك.',
      calc: function (c) {
        var sup = c.D.suppliers.length, cus = c.M.customers;
        return { line: 'عندك ' + sup + ' مورد و' + fmt(cus) + ' عميل. لو مورد واحد مسيطر على أهم صنف، قوّته عليك عالية.', v: sup, u: 'مورد' };
      } },
    { n: 38, id: 'blueocean', fam: 'biz', name: 'Blue Ocean', why: 'بدل ما تنافس على السعر، اعمل حاجة مش موجودة عند حد (توصيل، ضمان، خدمة).',
      calc: function () { return { line: 'محتاج قرار منك: خدمة واحدة تنافس بيها. التطبيق بيقيس أثرها بعد ما تشتغل.', v: '—', u: 'قرار' }; } },
    { n: 39, id: 'eos', fam: 'biz', name: 'EOS — اجتماع 15 دقيقة', why: 'اجتماع أسبوعي قصير: مشاكل، أهداف، مهام — بنفس الشات والمهام في التطبيق.',
      calc: function (c) { return { line: 'استخدم «المهام والشات»: كل مهمة ليها شاتها — ' + fmt(c.D.team.length) + ' عضو في الفريق.', v: c.D.team.length, u: 'عضو' }; } },
    { n: 40, id: 'scrum', fam: 'biz', name: 'شغل بالمهام', why: 'شغل على شكل مهام: هعمل / بعمل / خلص — واضح للكل.',
      calc: function (c) {
        var open = c.D.team.reduce(function (a, t) { return a + (t.open || 0); }, 0);
        return { line: open + ' مهمة مفتوحة على ' + fmt(c.D.team.length) + ' عضو.', v: open, u: 'مهمة' };
      } },
    { n: 41, id: 'raci', fam: 'biz', name: 'RACI — مين مسؤول', why: 'لكل مهمة: مسؤول، محاسب، مستشار، يعرف — بيمنع «محدش عملها».',
      calc: function (c) { return { line: 'الأدوار في التطبيق بتنظّم الشاشات (' + fmt(c.M.team) + ' عضو) — سمّي لكل مهمة مسؤول واحد بالاسم.', v: c.M.team, u: 'عضو' }; } },
    { n: 42, id: 'smart', fam: 'biz', name: 'SMART — هدف محدد', why: 'هدف محدد، قابل للقياس، ممكن، مهم، وبوقت — مش «نزود المبيعات».',
      calc: function (c) { return { line: 'مثال من أرقامك: «أوصل لمبيعات ' + money(Math.round(c.M.revenue * 1.1)) + ' الشهر الجاي» بدل «نبيع أكتر».', v: Math.round(c.M.revenue * 1.1), u: 'هدف' }; } },
    { n: 43, id: 'ccc', fam: 'biz', name: 'دورة تحويل الكاش CCC', why: 'فلوسك بترجع بعد كام يوم؟ أيام مخزون + أيام تحصيل − أيام دفع.',
      calc: function (c) {
        var dio = c.M.cost ? Math.round((c.M.stockValue / c.M.cost) * 30) : 0;
        var dso = c.M.revenue ? Math.round((c.M.receivables / c.M.revenue) * 30) : 0;
        var dpo = c.M.cost ? Math.round((c.M.payables / c.M.cost) * 30) : 0;
        return { line: 'مخزون ' + fmt(dio) + ' يوم + تحصيل ' + fmt(dso) + ' يوم − دفع ' + fmt(dpo) + ' يوم = ' + fmt(dio + dso - dpo) + ' يوم دورة كاش.', v: dio + dso - dpo, u: 'يوم' };
      } },
    { n: 44, id: 'breakeven', fam: 'biz', name: 'نقطة التعادل', why: 'لازم تبيع كام في الشهر عشان تغطي مصاريفك وبس.',
      calc: function (c) {
        var gm = c.M.revenue ? (c.M.revenue - c.M.cost) / c.M.revenue : 0;
        if (!gm || !c.M.expenses) return null;
        var be = Math.round(c.M.expenses / gm);
        return { line: 'مصاريفك ' + money(c.M.expenses) + ' وهامشك ' + pct(gm) + ' → لازم تبيع ' + money(be) + ' في الشهر عشان تغطي.', v: be, u: 'تعادل' };
      } },
    { n: 45, id: 'elasticity', fam: 'biz', name: 'حساسية السعر', why: 'لو زوّدت جنيه، هتخسر كام عميل وتكسب كام؟ لازم تجرب وتقيس.',
      calc: function (c) {
        var n = c.orders.length || 1;
        var per = c.M.revenue / n;
        return { line: 'متوسط الطلب عندك ' + money(per) + ' على ' + fmt(n) + ' حركة — زيادة 1٪ في السعر تساوي ' + money(c.M.revenue * 0.01) + ' في الشهر لو الكمية ثابتة.', v: Math.round(c.M.revenue * 0.01), u: 'زيادة/1٪' };
      } },
    { n: 46, id: 'rfm', fam: 'biz', name: 'RFM — مين عميلك الغالي', why: 'آخر شراء (Recency) + عدد المرات (Frequency) + المبلغ (Monetary) = مين VIP ومين هيسيبك.',
      calc: function (c) {
        var today = window.QD.todayISO(0);
        var byC = {};
        c.orders.forEach(function (o) {
          var k = o.customer; if (!k) return;
          byC[k] = byC[k] || { last: o.date, n: 0, total: 0 };
          if (o.date > byC[k].last) byC[k].last = o.date;
          byC[k].n++; byC[k].total += o.total;
        });
        var list = Object.keys(byC).map(function (k) { return { name: k, days: daysBetween(byC[k].last, today), n: byC[k].n, total: byC[k].total }; });
        var vip = list.filter(function (x) { return x.days <= 14 && x.n >= 3; });
        var gone = list.filter(function (x) { return x.days > 45; });
        return { line: 'VIP: ' + vip.length + ' عميل · هيطير: ' + gone.length + ' عميل (آخر شراء أكتر من 45 يوم).', v: vip.length, u: 'VIP' };
      } }
  ];

  /* ---- الاختيار (2–3 طرق) ---- */
  function chosen() { try { var v = window.QStore.kv('methods'); return Array.isArray(v) ? v : ['abc', 'rop']; } catch (e) { return ['abc', 'rop']; } }
  function saveChosen(ids) { try { window.QStore.setKv('methods', ids); } catch (e) {} }
  function badge() {
    var ids = chosen();
    var names = ids.map(function (id) { var m = M.filter(function (x) { return x.id === id; })[0]; return m ? m.name : null; }).filter(Boolean);
    return names.length ? 'طريقتك: ' + names.join(' · ') : 'مفيش طريقة إدارة مختارة';
  }

  function render() {
    var c = ctx();
    var ids = chosen();
    function row(m) {
      var on = ids.indexOf(m.id) > -1;
      var r = null;
      try { r = m.calc(c); } catch (e) { r = null; }
      return '<div class="meth' + (on ? ' on' : '') + '">' +
        '<label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer">' +
        '<input type="checkbox" data-meth="' + m.id + '"' + (on ? ' checked' : '') + ' style="margin-top:4px;width:16px;height:16px;accent-color:#FFC700">' +
        '<div style="flex:1"><div style="display:flex;gap:8px;align-items:center"><b>' + fmt(m.n) + '. ' + esc(m.name) + '</b>' +
        '<span class="chip" style="font-size:10px">' + (m.fam === 'inv' ? 'مخزون' : 'إدارة' ) + '</span></div>' +
        '<div style="font-size:11.5px;color:var(--text-2);line-height:1.7;margin-top:3px">' + esc(m.why) + '</div>' +
        (r ? '<div style="font-size:12px;color:var(--text-2);margin-top:6px;background:rgba(255,199,0,.06);border:1px solid rgba(255,199,0,.18);border-radius:8px;padding:7px 9px">' + esc(r.line) + '</div>'
           : '<div style="font-size:11.5px;color:var(--muted);margin-top:6px">محتاج بيانات أكتر عشان يتحسب.</div>') +
        '</div></label></div>';
    }
    var inv = M.filter(function (m) { return m.fam === 'inv'; }).map(row).join('');
    var biz = M.filter(function (m) { return m.fam === 'biz'; }).map(row).join('');
    return '<div class="panel"><div class="panel-head"><h2>طرق الإدارة</h2><div class="spacer"></div>' +
      '<span class="chip gold">' + fmt(ids.length) + ' مختارة</span><span class="chip">46 طريقة</span></div>' +
      '<div style="padding:12px 14px;border-bottom:1px solid var(--line);font-size:12px;color:var(--text-2);line-height:1.8">' +
      'اختار 2–3 طرق بس — النظام بيبني عليها تنبيهات المخزون والقرارات. كل رقم تحت الطريقة محسوب من بيانات محلك، واللي محتاج معلومة منك بيقول كده.' +
      '<div style="margin-top:6px">الافتراضات: تكلفة أمر الشراء ' + money(ORDER_COST) + ' · تكلفة التخزين السنوية ' + pct(HOLD_RATE) + ' من قيمة الصنف.</div></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<div><div class="mono" style="color:var(--gold);margin-bottom:8px">24 طريقة مخزون</div>' + inv + '</div>' +
      '<div><div class="mono" style="color:var(--gold);margin-bottom:8px">22 طريقة إدارة شركة</div>' + biz + '</div>' +
      '</div></div>';
  }

  function bind() {
    document.querySelectorAll('[data-meth]').forEach(function (b) {
      b.onchange = function () {
        var id = this.getAttribute('data-meth');
        var ids = chosen();
        if (this.checked) {
          if (ids.length >= 3) { this.checked = false; alert('اختار 3 طرق بالكتير — أكتر من كده بيلخبط التنبيهات.'); return; }
          ids.push(id);
        } else {
          ids = ids.filter(function (x) { return x !== id; });
        }
        saveChosen(ids);
        var host = document.getElementById('methHost');
        if (host) { host.innerHTML = render(); bind(); }
      };
    });
  }

  window.QMethods = { all: M, render: render, bind: bind, chosen: chosen, badge: badge, orderCost: ORDER_COST, holdRate: HOLD_RATE };
})();
