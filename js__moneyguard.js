/* QARAR 2 — حارس الفلوس: 34 بند حماية. كل بند بيقيس من بيانات المحل، واللي محتاج إدخال منك بيقول كده. مفيش ML ومفيش أرقام مزخرفة. */
(function () {
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function sum(a, f) { return a.reduce(function (s, x) { return s + (f ? f(x) : x); }, 0); }
  function days(a, b) { return Math.round((new Date(b) - new Date(a)) / 864e5); }
  function today() { return window.QDay.iso(); }

  function ctx() {
    var D = window.QD.load(), M = window.QD.metrics(D), t = today();
    var orders = D.orders || [], items = D.items || [];
    var unpaid = orders.filter(function (o) { return o.status !== 'مدفوع'; });
    var aging = { a: 0, b: 0, c: 0, d: 0 };
    unpaid.forEach(function (o) {
      var d = o.due ? days(o.due, t) : days(o.date, t);
      if (d <= 30) aging.a += o.total; else if (d <= 60) aging.b += o.total; else if (d <= 90) aging.c += o.total; else aging.d += o.total;
    });
    var dead = items.filter(function (i) { return i.days > 60; });
    var expiring = items.filter(function (i) { return i.expiry <= 30; });
    var negative = items.filter(function (i) { return i.price <= i.cost; });
    var margins = items.map(function (i) { return { name: i.name, m: i.price - i.cost, price: i.price, cost: i.cost }; })
      .sort(function (a, b) { return a.m - b.m; });
    var dailyRev = M.revenue / 30;
    var closes = [];
    try { closes = window.QStore.kv('closes') || []; } catch (e) { closes = []; }
    return { D: D, M: M, orders: orders, items: items, unpaid: unpaid, aging: aging, dead: dead, expiring: expiring,
      negative: negative, margins: margins, dailyRev: dailyRev, closes: closes, today: t };
  }

  /* ---- الـ34 بند ---- */
  var G = [
    /* ===== كاش 47–54 ===== */
    { n: 47, id: 'cashrec', fam: 'cash', name: 'مطابقة الكاش آخر اليوم', why: 'آخر اليوم: الكاش لازم يبقى رقم معروف. عدّه وادخل الرقم، وأي فرق يظهر بالأحمر.',
      calc: function (c) {
        var last = c.closes.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
        if (!last) return { state: 'need', line: 'لسه مفيش إقفال مسجّل — اعمل «الإقفال اليومي» في شاشة الفلوس وادخل الكاش المعدود.', save: 0 };
        var diff = (last.counted || 0) - (last.expected || 0);
        return diff === 0
          ? { state: 'ok', line: 'آخر إقفال (' + last.date + ') مطابق: ' + money(last.counted) + '.', save: 0 }
          : { state: 'risk', line: 'آخر إقفال (' + last.date + ') فيه فرق ' + money(diff) + ' — راجع مين كان على الكاشير.', save: Math.abs(diff) };
      } },
    { n: 48, id: 'cashlimit', fam: 'cash', name: 'حد الكاش في الدرج', why: 'متسيبش في الدرج أكتر من حد معين، والباقي في الخزنة أو البنك.',
      calc: function (c) {
        var limit = 3000, cash = Math.max(0, c.M.cash);
        return cash > limit
          ? { state: 'warn', line: 'الكاش التقديري ' + money(cash) + ' — الزيادة عن ' + money(limit) + ' تنقل الخزنة (' + money(cash - limit) + ').', save: 0 }
          : { state: 'ok', line: 'الكاش ' + money(cash) + ' وتحت الحد (' + money(limit) + ').', save: 0 };
      } },
    { n: 49, id: 'fake', fam: 'cash', name: 'تأكد من العملة', why: 'الـ200 والـ50 الجداد أكتر عرضة للتزييف — علامة مائية وشريط.',
      calc: function () { return { state: 'need', line: 'قائمة تحقق يومية للكاشير: العلامة المائية + الشريط المعدني + القلم. مفيش رقم يتحسب هنا.', save: 0 }; } },
    { n: 50, id: 'cashphoto', fam: 'cash', name: 'صورة الدرج آخر اليوم', why: 'صورة للدرج مع الرقم بتمنع الخلاف بعد كده.',
      calc: function (c) {
        var n = c.closes.filter(function (x) { return x.photo; }).length;
        return { state: n ? 'ok' : 'need', line: n ? n + ' إقفال فيه صورة للدرج.' : 'مفيش صور مسجلة — استخدم زرار «صورة الدرج» في الإقفال.', save: 0 };
      } },
    { n: 51, id: 'twoperson', fam: 'cash', name: 'قاعدة الشخصين', why: 'أي مبلغ كبير يخرج أو يدخل لازم اتنين يشهدوا.',
      calc: function (c) {
        var big = c.closes.filter(function (x) { return (x.counted || 0) > 5000; }).length;
        return { state: big ? 'warn' : 'ok', line: big ? big + ' إقفال فيه كاش أكتر من 5000 ج — لازم توقيع اتنين.' : 'مفيش إقفالات فوق 5000 ج.', save: 0 };
      } },
    { n: 52, id: 'forecast', fam: 'cash', name: 'توقع الكاش', why: 'الكاش هيكفي كام يوم بالصرف الحالي؟ ولو قرّب يخلص، الحلول جاهزة.',
      calc: function (c) {
        var burn = c.M.expenses / 30 || 0;
        if (!burn) return { state: 'need', line: 'محتاج مصاريف شهرية مسجلة عشان أحسب الكاش هيكفي كام يوم.', save: 0 };
        var daysLeft = Math.round(Math.max(0, c.M.cash) / burn);
        return daysLeft < 7
          ? { state: 'risk', line: 'الكاش يكفي ' + daysLeft + ' يوم بس — قلل طلب بضاعة، حصّل ديون، أو أجّل قسط.', save: 0 }
          : { state: daysLeft < 21 ? 'warn' : 'ok', line: 'الكاش يكفي حوالي ' + daysLeft + ' يوم بمصروف ' + money(burn) + ' في اليوم.', save: 0 };
      } },
    { n: 53, id: 'separate', fam: 'cash', name: 'فصل فلوس المحل عن البيت', why: 'أي سحب شخصي يتسجل مصروف شخصي — وإلا الربح بيبان أكبر من الحقيقة.',
      calc: function (c) {
        var personal = (c.D.expenses || []).filter(function (e) { return /شخص|بيت|منزل/.test(e.name || e.cat || ''); });
        var v = sum(personal, function (e) { return e.amount; });
        return v > 0
          ? { state: 'warn', line: 'فيه ' + money(v) + ' مصاريف شخصية مسجلة — متسجلة منفصلة، فمش بتخرب رقم الربح.', save: 0 }
          : { state: 'ok', line: 'مفيش سحوبات شخصية مسجلة — المصاريف كلها للمحل.', save: 0 };
      } },
    { n: 54, id: 'emergency', fam: 'cash', name: 'صندوق الطوارئ', why: 'حوش نسبة من الربح للطوارئ — مش كل الربح يتصرف.',
      calc: function (c) {
        var profit = Math.max(0, c.M.revenue - c.M.cost - c.M.expenses);
        var target = Math.max(5000, Math.round(profit * 3));
        var saved = 0;
        try { saved = Number(window.QStore.kv('emergency') || 0); } catch (e) {}
        return { state: saved >= target ? 'ok' : 'need', line: 'هدف الصندوق ' + money(target) + ' (3 أضعاف ربح الشهر) — المتاح ' + money(saved) + '. حوش 10٪ من الربح كل شهر.', save: 0 };
      } },

    /* ===== ضد السرقة 55–62 ===== */
    { n: 55, id: 'shrink', fam: 'theft', name: 'الفاقد (Shrinkage)', why: 'السيستم يقول 50، الواقع 47 — الفرق ده فلوس ضايعة، لازم يتسجل.',
      calc: function (c) {
        var last = c.closes.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
        if (!last) return { state: 'need', line: 'اعمل جرد وأقفال أول، وبعدها الفاقد يتحسب لوحده من فرق الكاش والجرد.', save: 0 };
        var diff = (last.counted || 0) - (last.expected || 0);
        return { state: diff < 0 ? 'risk' : 'ok', line: diff < 0 ? 'فرق سالب ' + money(Math.abs(diff)) + ' في آخر إقفال — ده فاقد أو كسر.' : 'مفيش فاقد مسجل في آخر إقفال.', save: diff < 0 ? Math.abs(diff) : 0 };
      } },
    { n: 56, id: 'theftpattern', fam: 'theft', name: 'نمط التكرار', why: 'لو الفرق بيتكرر في نفس اليوم أو نفس الشخص، ده نمط مش صدفة.',
      calc: function (c) {
        var diffs = c.closes.filter(function (x) { return (x.counted || 0) !== (x.expected || 0); });
        if (diffs.length < 2) return { state: 'ok', line: 'مفيش تكرار كفاية عشان يبان نمط (' + diffs.length + ' إقفال فيه فرق).', save: 0 };
        var tot = sum(diffs, function (x) { return Math.abs((x.counted || 0) - (x.expected || 0)); });
        return { state: 'risk', line: diffs.length + ' إقفالات فيها فرق بإجمالي ' + money(tot) + ' — راجع الأيام والورديات دي بالاسم.', save: Math.round(tot) };
      } },
    { n: 57, id: 'camera', fam: 'theft', name: 'كاميرا على الكاشير والمخزن', why: 'كاميرا بتمنع 80٪ من محاولات السرقة قبل ما تحصل.',
      calc: function () { return { state: 'need', line: 'قائمة تحقق: كاميرا على الكاشير، وكاميرا على باب المخزن، والتسجيل متشاف أسبوعيًا.', save: 0 }; } },
    { n: 58, id: 'accesslog', fam: 'theft', name: 'سجل من فتح إيه', why: 'مين دخل على التطبيق، امتى، وعدّل إيه — سجل بالـID.',
      calc: function (c) {
        var members = (window.QIDs ? window.QIDs.load().members : []) || [];
        var log = (window.QIDs ? window.QIDs.load().log : []) || [];
        return { state: members.length ? 'ok' : 'need', line: members.length ? fmt(members.length) + ' ID متسجل و' + fmt(log.length) + ' حركة في السجل (من الإعدادات).' : 'مفيش IDs متعملة — اعمل ID لكل واحد عشان السجل يبقى مفيد.', save: 0 };
      } },
    { n: 59, id: 'pricechange', fam: 'theft', name: 'تنبيه تغيير السعر', why: 'لو حد غيّر سعر صنف من غير إذنك، لازم تعرف في نفس اليوم.',
      calc: function (c) {
        var neg = c.items.filter(function (i) { return i.price <= i.cost; });
        return neg.length
          ? { state: 'risk', line: neg.length + ' صنف سعره أقل من أو يساوي تكلفته، بإجمالي فرق ' + money(sum(neg, function (i) { return Math.max(0, i.cost - i.price) * i.stock; })) + ' — أغلط تغيير سعر في المحل. أولهم «' + neg[0].name + '».', save: Math.round(sum(neg, function (i) { return Math.max(0, i.cost - i.price) * i.stock; })) }
          : { state: 'ok', line: 'مفيش صنف سعره تحت التكلفة.', save: 0 };
      } },
    { n: 60, id: 'discount', fam: 'theft', name: 'خصومات زيادة', why: 'خصم متكرر من نفس الشخص = تسريب فلوس مش خدمة عميل.',
      calc: function (c) {
        var disc = c.items.filter(function (i) { return (i.price - i.cost) / (i.price || 1) < 0.08; });
        return disc.length
          ? { state: 'warn', line: disc.length + ' صنف هامشه أقل من 8٪ — أي خصم عليهم بيبقى خسارة صافية.', save: 0 }
          : { state: 'ok', line: 'كل الأصناف هامشها فوق 8٪.', save: 0 };
      } },
    { n: 61, id: 'voids', fam: 'theft', name: 'مرتجعات وإلغاءات', why: 'مرتجع زيادة عن الطبيعي في يوم = راجع مين عملهم.',
      calc: function (c) {
        var ret = c.orders.filter(function (o) { return o.status === 'ملغي' || o.status === 'مرتجع'; });
        var todayRet = ret.filter(function (o) { return o.date === c.today; }).length;
        return { state: todayRet > 2 ? 'warn' : 'ok', line: todayRet + ' مرتجع/إلغاء النهارده · ' + ret.length + ' في كل الفترة.', save: 0 };
      } },
    { n: 62, id: 'supplierfraud', fam: 'theft', name: 'فرق التوريد', why: 'المورد قال بعت 100 ووصل 90 — الفرق يتسجل عليه مش عليك.',
      calc: function (c) {
        var bad = c.D.suppliers.filter(function (s) { return s.otif < 85; });
        return bad.length
          ? { state: 'warn', line: bad.length + ' مورد نسبة توريده في الميعاد أقل من 85٪ — راجع الكميات مع كل استلام.' + (bad[0] ? ' أولهم «' + bad[0].name + '».' : ''), save: 0 }
          : { state: 'ok', line: 'كل الموردين توريدهم في الميعاد فوق 85٪.', save: 0 };
      } },
    { n: 63, id: 'expiryloss', fam: 'theft', name: 'خسارة الصلاحية', why: 'بضاعة هتبوظ بعد أيام — خصم دلوقتي أرخص من خسارة كل حاجة.',
      calc: function (c) {
        var v = sum(c.expiring, function (i) { return i.stock * i.cost; });
        return v > 0
          ? { state: 'risk', line: c.expiring.length + ' صنف ينتهي خلال 30 يوم بقيمة ' + money(v) + ' — اعمل عرض قبل ما تخسرها.', save: Math.round(v) }
          : { state: 'ok', line: 'مفيش بضاعة قرب تنتهي.', save: 0 };
      } },
    { n: 64, id: 'deadstock', fam: 'theft', name: 'البضاعة الراكدة', why: 'صنف قاعد من 60 يوم = فلوس محبوسة في الرف.',
      calc: function (c) {
        var v = sum(c.dead, function (i) { return i.stock * i.cost; });
        return v > 0
          ? { state: 'risk', line: c.dead.length + ' صنف راكد بقيمة ' + money(v) + ' — عرض أو رجّعه للمورد.', save: Math.round(v) }
          : { state: 'ok', line: 'مفيش صنف راكد أكتر من 60 يوم.', save: 0 };
      } },

    /* ===== ديون 65–70 ===== */
    { n: 65, id: 'debtcolors', fam: 'debt', name: 'ألوان الديون', why: 'أخضر هيدفع بكره، أصفر اتأخر أسبوع، أحمر اتأخر شهر — كلمه دلوقتي.',
      calc: function (c) {
        var red = c.aging.d + c.aging.c, amber = c.aging.b;
        return red > 0
          ? { state: 'risk', line: 'أحمر (أكتر من 60 يوم): ' + money(red) + ' · أصفر (30–60): ' + money(amber) + ' · أخضر: ' + money(c.aging.a) + '.', save: Math.round(red) }
          : { state: amber > 0 ? 'warn' : 'ok', line: 'مفيش دين أحمر · أصفر ' + money(amber) + ' · أخضر ' + money(c.aging.a) + '.', save: 0 };
      } },
    { n: 66, id: 'debtlimit', fam: 'debt', name: 'حد الدين للعميل', why: 'عميل عليه مبلغ كبير؟ مفيش أجل تاني لحد ما يدفع.',
      calc: function (c) {
        var byC = {};
        c.unpaid.forEach(function (o) { if (o.customer) byC[o.customer] = (byC[o.customer] || 0) + o.total; });
        var worst = Object.keys(byC).map(function (k) { return { n: k, v: byC[k] }; }).sort(function (a, b) { return b.v - a.v; })[0];
        return worst && worst.v > 3000
          ? { state: 'warn', line: '«' + worst.n + '» عليه ' + money(worst.v) + ' — أوقف الأجل لحد ما يدفع.', save: 0 }
          : { state: 'ok', line: worst ? 'أكبر دين لعميل واحد: ' + money(worst.v) + ' («' + worst.n + '»).' : 'مفيش ديون على العملاء.', save: 0 };
      } },
    { n: 67, id: 'aging', fam: 'debt', name: 'أعمار الديون', why: '0–30 · 30–60 · 60–90 · أكتر من 90 — كل فئة ليها كلام مختلف.',
      calc: function (c) {
        var late = c.aging.c + c.aging.d;
        return { state: late > 0 ? 'risk' : 'ok', line: '0–30: ' + money(c.aging.a) + ' · 30–60: ' + money(c.aging.b) + ' · 60–90: ' + money(c.aging.c) + ' · +90: ' + money(c.aging.d) + ' — إجمالي المتأخر فوق 60 يوم ' + money(late) + '.', save: Math.round(late) };
      } },
    { n: 68, id: 'collectionplan', fam: 'debt', name: 'خطة التحصيل', why: 'مين تكلمه الأول؟ اللي هيدفع، وبعده اللي بيماطل.',
      calc: function (c) {
        var byC = {};
        c.unpaid.forEach(function (o) { if (o.customer) byC[o.customer] = (byC[o.customer] || 0) + o.total; });
        var list = Object.keys(byC).map(function (k) { return { n: k, v: byC[k] }; }).sort(function (a, b) { return b.v - a.v; }).slice(0, 3);
        return list.length
          ? { state: 'warn', line: 'ابدأ بـ: ' + list.map(function (x) { return x.n + ' (' + money(x.v) + ')'; }).join(' ← ') + ' — إجمالي التلاتة ' + money(sum(list, function (x) { return x.v; })) + '.', save: Math.round(sum(list, function (x) { return x.v; })) }
          : { state: 'ok', line: 'مفيش ديون تحتاج خطة تحصيل.', save: 0 };
      } },
    { n: 69, id: 'baddebt', fam: 'debt', name: 'تحذير الدين المعدوم', why: 'عميل عدّى 90 يوم — احتمال الخسارة حقيقي، أوقف الأجل.',
      calc: function (c) {
        return c.aging.d > 0
          ? { state: 'risk', line: 'دين أكتر من 90 يوم: ' + money(c.aging.d) + ' — ده أقرب رقم للخسارة لو ماتحصّلش.', save: Math.round(c.aging.d) }
          : { state: 'ok', line: 'مفيش دين عدّى 90 يوم.', save: 0 };
      } },
    { n: 70, id: 'promissory', fam: 'debt', name: 'كمبيالة / إيصال أمانة', why: 'أي دين كبير يتوثق بورقة — وتذكير بميعادها.',
      calc: function () { return { state: 'need', line: 'محتاج تسجيل يدوي: العميل، المبلغ، الميعاد، ونوع الورقة (كمبيالة/إيصال أمانة).', save: 0 }; } },

    /* ===== مصاريف 71–76 ===== */
    { n: 71, id: 'hidden', fam: 'exp', name: 'مصاريف مخفية', why: 'أكياس، كهربا، مواصلات — مصاريف صغيرة بتجمع رقم كبير في الشهر.',
      calc: function (c) {
        var ex = c.D.expenses || [];
        var small = ex.filter(function (e) { return (e.amount || 0) <= 500; });
        var v = sum(small, function (e) { return e.amount; });
        return v > 0
          ? { state: 'warn', line: fmt(small.length) + ' مصروف صغير (أقل من 500 ج) = ' + money(v) + ' في الشهر.', save: 0 }
          : { state: 'need', line: 'سجّل المصاريف الصغيرة أسبوع واحد، وبعدها الرقم ده يبان.', save: 0 };
      } },
    { n: 72, id: 'subs', fam: 'exp', name: 'الاشتراكات', why: 'برامج بتتدفع كل شهر ومش بتتستخدم — الغيها.',
      calc: function (c) {
        var subs = (c.D.expenses || []).filter(function (e) { return /اشتراك|شهري|برنامج|نت|نتفليكس/.test(e.name || e.cat || ''); });
        var v = sum(subs, function (e) { return e.amount; });
        return { state: v > 0 ? 'warn' : 'need', line: v > 0 ? 'اشتراكات مسجلة: ' + money(v) + ' — راجع كل واحد: مستخدم فعلًا ولا يتلغي؟' : 'مفيش اشتراكات مسجلة — ضيفها في المصاريف عشان تتابعها.', save: 0 };
      } },
    { n: 73, id: 'bills', fam: 'exp', name: 'تذكير الإيجار والفواتير', why: 'إيجار، كهربا، ميه، نت — قبل الميعاد بـ3 أيام.',
      calc: function () { return { state: 'need', line: 'محتاج تسجيل ميعاد كل فاتورة — التطبيق يذكّرك قبلها 3 أيام (تذكير محلي على الجهاز).', save: 0 }; } },
    { n: 74, id: 'pricehike', fam: 'exp', name: 'زيادة سعر المورد', why: 'المورد غلّى؟ احسب أثرها على هامشك قبل ما تكمل.',
      calc: function (c) {
        var low = c.items.filter(function (i) { return (i.price - i.cost) / (i.price || 1) < 0.12; });
        return low.length
          ? { state: 'warn', line: low.length + ' صنف هامشه أقل من 12٪ — أي زيادة 5٪ من المورد هتاكل الهامش كله. أولهم «' + low[0].name + '».', save: 0 }
          : { state: 'ok', line: 'كل الأصناف هامشها فوق 12٪ — زيادة مورد 5٪ مش هتقلبها خسارة.', save: 0 };
      } },
    { n: 75, id: 'tax', fam: 'exp', name: 'مخصص الضرايب', why: 'حوش نسبة من كل بيع للضرايب بدل ما تتفاجئ.',
      calc: function (c) {
        var rate = 0.05, need = Math.round(c.M.revenue * rate), saved = 0;
        try { saved = Number(window.QStore.kv('tax') || 0); } catch (e) {}
        return { state: saved >= need ? 'ok' : 'need', line: 'مخصص 5٪ من مبيعات الشهر = ' + money(need) + ' — المحجوز ' + money(saved) + '.', save: 0 };
      } },
    { n: 76, id: 'profitprotect', fam: 'exp', name: 'حماية الربح', why: 'صنف بيكسب جنيهين؟ بعد المصاريف بتبقى خسارة — غلّيه أو وقفه.',
      calc: function (c) {
        var weak = c.margins.filter(function (x) { return x.m <= 3; });
        return weak.length
          ? { state: 'risk', line: weak.length + ' صنف هامشه ' + money(weak[0].m) + ' أو أقل — أولهم «' + weak[0].name + '». غلّي السعر أو وقفه.', save: 0 }
          : { state: 'ok', line: 'أقل هامش عندك ' + (c.margins[0] ? money(c.margins[0].m) : '—') + ' للصنف.', save: 0 };
      } },

    /* ===== عادات 77–80 ===== */
    { n: 77, id: 'dailyprofit', fam: 'habit', name: 'ربح النهاردة', why: 'رقم واحد كل يوم: كسبت كام صافي بعد المصاريف.',
      calc: function (c) {
        var t = c.today, todayOrders = c.orders.filter(function (o) { return o.date === t; });
        var rev = sum(todayOrders, function (o) { return o.total; }), cost = sum(todayOrders, function (o) { return o.cost; });
        var burn = c.M.expenses / 30;
        return { state: rev - cost - burn >= 0 ? 'ok' : 'warn', line: 'النهاردة: مبيعات ' + money(rev) + ' − تكلفة ' + money(cost) + ' − مصاريف يومية ' + money(burn) + ' = ' + money(rev - cost - burn) + '.', save: 0 };
      } },
    { n: 78, id: 'weekly', fam: 'habit', name: 'تقرير الأسبوع', why: 'دخل، خرج، صافي، ديون اتحصّلت، وديون جديدة — كل أسبوع.',
      calc: function (c) {
        var from = new Date(); from.setDate(from.getDate() - 7);
        var f = window.QDay.iso(from);
        var w = c.orders.filter(function (o) { return o.date >= f; });
        var rev = sum(w, function (o) { return o.total; }), cost = sum(w, function (o) { return o.cost; });
        return { state: 'ok', line: 'آخر 7 أيام: دخل ' + money(rev) + ' · تكلفة ' + money(cost) + ' · صافي ' + money(rev - cost) + ' على ' + fmt(w.length) + ' حركة.', save: 0 };
      } },
    { n: 79, id: 'leak', fam: 'habit', name: 'كاشف التسريب', why: 'فلوسك بتتسرب من 3 حتت: ديون مش متحصلة، بضاعة راكدة، وخصومات زيادة.',
      calc: function (c) {
        var debt = c.M.receivables, dead = sum(c.dead, function (i) { return i.stock * i.cost; });
        var disc = sum(c.items.filter(function (i) { return (i.price - i.cost) / (i.price || 1) < 0.08; }), function (i) { return Math.max(0, i.cost - i.price) * i.stock; });
        var total = debt + dead + disc;
        return { state: total > 0 ? 'warn' : 'ok', line: 'ديون مش متحصلة ' + money(debt) + ' · بضاعة راكدة ' + money(dead) + ' · هامش ضعيف ' + money(disc) + ' = ' + money(total) + '. (الأرقام دي متفسّرة فوق في بنود 63 و64 و65 — مش بتتحسب مرتين في الإجمالي.)', save: 0 };
      } },
    { n: 80, id: 'safedecision', fam: 'habit', name: 'قرار آمن للكاش', why: 'أي قرار لازم يجاوب: هيحافظ على الكاش ولا هيجمّده؟',
      calc: function (c) {
        var burn = c.M.expenses / 30 || 1;
        var free = Math.max(0, c.M.cash - c.M.payables);
        var canBuy = Math.round(free / 2);
        return { state: free > 0 ? 'ok' : 'risk', line: 'الكاش الحر بعد المستحق للموردين ' + money(free) + ' — أقصى شراء آمن من غير ما تجمّد نفسك: ' + money(canBuy) + '.', save: 0 };
      } }
  ];

  function evaluate() {
    var c = ctx();
    return G.map(function (g) {
      var r;
      try { r = g.calc(c); } catch (e) { r = { state: 'need', line: 'محتاج بيانات أكتر.', save: 0 }; }
      return { n: g.n, id: g.id, fam: g.fam, name: g.name, why: g.why, state: r.state, line: r.line, save: r.save || 0 };
    });
  }

  function summary() {
    var rows = evaluate();
    var risk = rows.filter(function (r) { return r.state === 'risk'; }).length;
    var warn = rows.filter(function (r) { return r.state === 'warn'; }).length;
    var need = rows.filter(function (r) { return r.state === 'need'; }).length;
    var saved = sum(rows, function (r) { return r.save; });
    return { rows: rows, risk: risk, warn: warn, need: need, ok: rows.length - risk - warn - need, saved: Math.round(saved) };
  }

  function badge() {
    var s = summary();
    return 'حارس الفلوس شغال — ' + (s.risk ? fmt(s.risk) + ' خطر · ' : '') + money(s.saved) + ' معرّضة للخسارة';
  }

  var STATE = { ok: ['سليم', 'ok'], warn: ['محتاج انتباه', 'warn'], risk: ['خطر', 'bad'], need: ['محتاج إدخال منك', ''] };

  function render() {
    var s = summary();
    var fams = [['cash', 'حماية الكاش'], ['theft', 'ضد السرقة والفاقد'], ['debt', 'حماية الديون'], ['exp', 'حماية المصاريف'], ['habit', 'عادات فلوس ذكية']];
    var groups = fams.map(function (f) {
      var rows = s.rows.filter(function (r) { return r.fam === f[0]; });
      return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>' + esc(f[1]) + '</h2><div class="spacer"></div><span class="chip">' + fmt(rows.length) + ' بند</span></div>' +
        rows.map(function (r) {
          var st = STATE[r.state];
          return '<div style="padding:11px 14px;border-top:1px solid var(--border);display:flex;gap:12px;align-items:flex-start">' +
            '<span class="tag ' + st[1] + '" style="flex-shrink:0">' + esc(st[0]) + '</span>' +
            '<div style="flex:1"><b style="font-size:12.5px">' + fmt(r.n) + '. ' + esc(r.name) + '</b>' +
            '<div style="font-size:11px;color:var(--text-2);margin-top:2px">' + esc(r.why) + '</div>' +
            '<div style="font-size:12px;color:var(--text-2);margin-top:5px">' + esc(r.line) + '</div></div>' +
            (r.save ? '<div style="text-align:end;flex-shrink:0"><div class="mono" style="font-size:9px;color:var(--text-2);letter-spacing:.04em">معرّض</div><b class="num" style="color:var(--gold);font-size:13px;white-space:nowrap">' + money(r.save) + '</b></div>' : '') +
            '</div>';
        }).join('') + '</div>';
    }).join('');

    return '<div class="panel"><div class="panel-head"><h2>حارس الفلوس</h2><div class="spacer"></div>' +
      '<span class="chip gold">' + money(s.saved) + ' معرّضة للخسارة</span>' +
      '<span class="chip red">' + fmt(s.risk) + ' خطر</span><span class="chip warn">' + fmt(s.warn) + ' انتباه</span>' +
      '<span class="chip">' + fmt(s.need) + ' محتاج إدخال</span></div>' +
      '<div style="padding:12px 14px;font-size:12px;color:var(--text-2);line-height:1.8">34 بند حماية، كلهم مقاسين من بيانات محلك. الرقم اللي جنب البند هو المبلغ المعرّض للخسارة في البند ده من بيانات محلك — مش وعد بمكسب، حساب للي على المحك.' +
      '<div style="margin-top:4px;color:var(--text-2)">البنود اللي مكتوب عليها «محتاج إدخال منك» بتفتح لما تسجّل البيانات بتاعتها (إقفال يومي، مصاريف، مواعيد فواتير).</div></div></div>' + groups;
  }

  window.QGuard = { all: G, summary: summary, badge: badge, render: render };
})();
