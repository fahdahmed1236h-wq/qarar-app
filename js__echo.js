/* QARAR 2 — محرك فهم المساعد الذكي المحلي: مرادفات كتير، كيانات (صنف/عميل/مورد/موظف)، فترات، متابعة حوار، وتفسير الأرقام.
   كل رقم محسوب من بيانات المستخدم. مفيش تخمين: اللي مش موجود بيقول إنه مش موجود. */
(function () {
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(Number(n) || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function pct(n) { return (Math.round((Number(n) || 0) * 10) / 10) + '%'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; })[0] || s; }
  function norm(v) {
    return String(v || '')
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/[؟?،,.:;!"'«»]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : iso; } catch (e) { return iso; } }
  function iso(d) { try { return window.QDay.iso(d); } catch (e) { return d.toISOString().slice(0, 10); } }
  function D() { try { return window.QD.load() || {}; } catch (e) { return {}; } }
  function emps() { try { return (window.QOps && window.QOps.employees('')) || []; } catch (e) { return []; } }
  function storeK(k, def) { try { return window.QStore.kv(k) || def; } catch (e) { return def; } }
  function setStoreK(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} }

  /* ===== الفترات ===== */
  function period(q) {
    var t = norm(q), now = new Date();
    var y = now.getFullYear(), m = now.getMonth();
    if (/الشهر اللي فات|الشهر الماضي|شهر اللي فات|الشهرالسابق/.test(t)) return { key: 'lastMonth', from: iso(new Date(y, m - 1, 1)), to: iso(new Date(y, m, 0)), label: 'الشهر اللي فات' };
    if (/الشهر ده|الشهر الحالي|هذا الشهر|شهر ده/.test(t)) return { key: 'month', from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)), label: 'الشهر ده' };
    if (/النهارده|النهاردة|اليوم/.test(t)) return { key: 'today', from: iso(now), to: iso(now), label: 'النهاردة' };
    if (/امبارح|أمس/.test(t)) { var yd = new Date(now); yd.setDate(yd.getDate() - 1); return { key: 'yesterday', from: iso(yd), to: iso(yd), label: 'امبارح' }; }
    if (/الاسبوع ده|هذا الاسبوع/.test(t)) { var st = new Date(now); st.setDate(st.getDate() - ((st.getDay() + 1) % 7)); return { key: 'week', from: iso(st), to: iso(now), label: 'الأسبوع ده' }; }
    var mDays = t.match(/(اخر|آخر)\s*(\d+)\s*يوم/);
    if (mDays) { var d2 = new Date(now); d2.setDate(d2.getDate() - Number(mDays[2])); return { key: 'ndays', from: iso(d2), to: iso(now), label: 'آخر ' + mDays[2] + ' يوم' }; }
    var mYear = t.match(/(\d{4})/);
    if (mYear) return { key: 'year', from: mYear[1] + '-01-01', to: mYear[1] + '-12-31', label: 'سنة ' + mYear[1] };
    return { key: 'month', from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)), label: 'الشهر ده' };
  }

  /* ===== النوايا: كلمات + مرادفات ===== */
  var INTENTS = [
    { id: 'greet', w: ['ازيك', 'عامل ايه', 'اخبارك', 'صباح الخير', 'مساء الخير', 'السلام عليكم', 'اهلا', 'هاي'] },
    { id: 'plan', w: ['خطه', 'خطط', 'اعمل ايه', 'اعمل ايه الشهر', 'ازود', 'اقترح', 'استراتيجيه', 'خطه الشهر', 'افضل طريقه', 'ابدأ منين', 'الشهر الجاي', 'نصيحه', 'نصايح', 'حاجه غلط في شغلي', 'فيه مشكله', 'مشاكل', 'وريني وضعي'] },
    { id: 'sales', w: ['مبيعات', 'بيعنا', 'بعت', 'ايراد', 'دخل', 'كسبت', 'دخلت كام', 'مبيعاتي', 'الايراد', 'تيرن اوفر', 'بعت كام', 'دخل المحل', 'الايرادات', 'كسبنا كام', 'جاب كام', 'شغلت كام', 'مبيعات النهارده', 'المبيعات'] },
    { id: 'profit', w: ['صافي', 'ربح', 'مكسب', 'هامش', 'ربحت', 'بكسب', 'مكسبي', 'صافي الربح', 'كسبان ولا خسران', 'باقي بعد المصاريف', 'صافي الشهر', 'الربح'] },
    { id: 'expenses', w: ['مصاريف', 'مصروف', 'صرفت', 'تكاليف', 'اجار', 'ايجار', 'كهربا', 'فاتوره', 'مصاريفي', 'دفعت كام', 'خرج كام', 'المصاريف الشهريه', 'فاتوره الكهربا'] },
    { id: 'payroll', w: ['مرتب', 'مرتبات', 'رواتب', 'راتب', 'اجور', 'اجر', 'موظفين مرتب'] },
    { id: 'dues', w: ['مستحق', 'مستحقات', 'عليه فلوس', 'عليهم فلوس', 'مديونيه', 'مديون', 'اللي عند العملاء', 'لمين فلوس', 'دين', 'فلوس عند', 'اكتر فلوس', 'متاخرين في الدفع', 'مين مديون', 'فلوسي عند مين', 'اللي عليه فلوس', 'تحصيل'] },
    { id: 'stock', w: ['مخزون', 'نواقص', 'ناقص', 'خلص', 'قرب يخلص', 'اصناف ناقصه', 'اطلب ايه', 'حد الطلب', 'المخزن', 'هتخلص امتي', 'اشتري ايه', 'محتاج اطلب', 'حد اعاده الطلب'] },
    { id: 'item', w: ['صنف', 'منتج', 'بضاعه', 'كاميه', 'كام قطعه', 'فاضل كام'] },
    { id: 'customer', w: ['عميل', 'عملا', 'زبون', 'عملاء'] },
    { id: 'supplier', w: ['مورد', 'موردين', 'توريد'] },
    { id: 'employee', w: ['موظف', 'شغل الموظف', 'انتاجيه', 'حضور', 'غياب', 'شيفت', 'شيفتات', 'الطقم', 'الشغل ماشي', 'العمال'] },
    { id: 'tasks', w: ['تاسك', 'مهام', 'مهمه', 'متاخر', 'مشغول', 'فاضي'] },
    { id: 'why', w: ['ليه', 'لماذا', 'ازاي', 'اشرح', 'فسر', 'تفصيل', 'منين'] },
    { id: 'help', w: ['بتعرف تعمل ايه', 'ساعدني', 'مساعدة', 'تعمل ايه', 'امكانيات'] }
  ];
  function score(q, intent) {
    var t = norm(q), best = 0;
    intent.w.forEach(function (w) {
      var nw = norm(w);
      if (!nw) return;
      if (t.indexOf(nw) > -1) best = Math.max(best, nw.length + 2);
      else {
        /* تسامح مع الأخطاء: كلمة واحدة فرق حرف */
        var tw = t.split(' ');
        for (var i = 0; i < tw.length; i++) {
          if (Math.abs(tw[i].length - nw.length) <= 1 && dist(tw[i], nw) <= 1 && nw.length >= 4) { best = Math.max(best, nw.length - 1); break; }
        }
      }
    });
    return best;
  }
  function dist(a, b) {
    var m = a.length, n = b.length, dp = [];
    for (var i = 0; i <= m; i++) { dp[i] = [i]; }
    for (var j = 0; j <= n; j++) { dp[0][j] = j; }
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return dp[m][n];
  }
  function bestIntent(q) {
    var top = null, topScore = 0;
    INTENTS.forEach(function (it) { var s = score(q, it); if (s > topScore) { topScore = s; top = it.id; } });
    return { id: top, score: topScore };
  }

  /* ===== كيانات ===== */
  function allItems() { return (D().items || []).map(function (i) {
    var price = num(i.price), cost = num(i.cost), daily = num(i.daily), qty = num(i.stock);
    return { id: i.id, name: i.name || '', cat: i.cat || '', price: price, cost: cost, daily: daily, qty: qty,
      margin: price > 0 ? (price - cost) / price : 0, cover: daily > 0 ? qty / daily : 999, extra: i.extra || {} };
  }); }
  function stripAl(w) { return w.replace(/^ال/, ''); }
  function wl(v) { return norm(v).split(' ').filter(function (w) { return w.length > 1; }).map(stripAl); }
  function matchByName(list, q, field) {
    var qw = wl(q); if (!qw.length) return [];
    var scored = list.map(function (x) {
      var nw = wl(x[field] || ''), hits = 0;
      qw.forEach(function (w) { if (nw.indexOf(w) > -1) hits++; });
      return { x: x, s: hits / qw.length };
    }).filter(function (r) { return r.s === 1; }).sort(function (a, b) { return wl(a.x[field] || '').length - wl(b.x[field] || '').length; });
    return scored.map(function (r) { return r.x; });
  }
  function entityIn(q, list, field) { return matchByName(list, q, field); }
  /* مطابقة مرنة: أي كلمة في السؤال تلاقيها في الاسم (للأسئلة اللي مفيهاش «صنف/عميل») */
  function looseMatch(list, q, field) {
    var qw = wl(q).filter(function (w) { return w.length > 2; });
    if (!qw.length) return [];
    return list.filter(function (x) {
      var nw = wl(x[field] || '');
      return qw.some(function (w) { return nw.indexOf(w) > -1; });
    });
  }

  /* ===== بناء الردود ===== */
  function orders(per) {
    var all = D().orders || [];
    return all.filter(function (o) { var d = String(o.date || o.at || '').slice(0, 10); return d >= per.from && d <= per.to; });
  }
  function salesOf(per) {
    var os = orders(per);
    var sales = os.reduce(function (a, o) { return a + num(o.total); }, 0);
    var cost = os.reduce(function (a, o) { return a + num(o.cost); }, 0);
    return { os: os, sales: sales, cost: cost, gross: sales - cost, n: os.length };
  }
  function expensesOf(per) {
    var ex = (D().expenses || []).filter(function (x) { var d = String(x.date || x.at || '').slice(0, 10); return d >= per.from && d <= per.to; });
    return { list: ex, total: ex.reduce(function (a, x) { return a + num(x.amount); }, 0) };
  }
  function payrollOf() {
    var es = emps().filter(function (e) { return e.status !== 'مشي'; });
    return { list: es, total: es.reduce(function (a, e) { return a + num(e.salary); }, 0) };
  }
  function duesOf() {
    var cs = (D().customers || []);
    var list = cs.map(function (c) { return { name: c.name || '', due: num(c.due), phone: c.phone || '' }; }).filter(function (c) { return c.due > 0; });
    return { list: list, total: list.reduce(function (a, c) { return a + c.due; }, 0) };
  }

  function explainSales(per) {
    var s = salesOf(per);
    if (!s.n) return 'مفيش طلبات مسجلة في ' + per.label + '. لو سجّلت الطلبات هحسبلك كل حاجة منها.';
    var lines = s.os.slice(0, 5).map(function (o) { return '• ' + (o.customer || 'عميل') + ' — ' + money(num(o.total)) + (o.status ? ' (' + o.status + ')' : ''); });
    return '**مبيعات ' + per.label + ': ' + money(s.sales) + '**\nمن ' + fmt(s.n) + ' طلب. أكبر ' + Math.min(5, s.os.length) + ':\n' + lines.join('\n') +
      '\nتكلفة البضاعة ' + money(s.cost) + ' → ربح إجمالي ' + money(s.gross) + ' (هامش ' + pct(s.sales > 0 ? s.gross / s.sales * 100 : 0) + ').';
  }
  function explainProfit(per) {
    var s = salesOf(per), ex = expensesOf(per), pr = payrollOf();
    var net = s.sales - s.cost - ex.total - pr.total;
    return '**الربح في ' + per.label + '**\nمبيعات ' + money(s.sales) + ' − تكلفة بضاعة ' + money(s.cost) + ' = ربح إجمالي ' + money(s.gross) +
      '\n− مصاريف ' + money(ex.total) + ' − مرتبات ' + money(pr.total) + ' = **صافي ' + money(net) + '**' +
      '\n(المرتبات محسوبة بالشهر كامل، مش بنسبة أيام الفترة).';
  }

  /* ===== الحوار: آخر نية + آخر كيان ===== */
  var MEM = storeK('echo.mem', { intent: '', entity: '', period: 'month' });
  function remember(o) { MEM = Object.assign({}, MEM, o); setStoreK('echo.mem', MEM); }

  function followUp(q) {
    var t = norm(q);
    if (!/^(و|ثم|طيب|طب|وبعدين|امال|يعني)/.test(t) && t.split(' ').length > 4) return false;
    return /الشهر اللي فات|الشهر الماضي|الشهر ده|النهارده|امبارح|الاسبوع|اخر \d+ يوم|التاني|التانيه|اللي بعده|كمان|برضه/.test(t);
  }

  /* ===== شخصية Echo: كلام عادي، هزار، وأسئلة عامة ===== */
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function hourNow() { return new Date().getHours(); }
  function firstName() {
    try {
      var me = window.QSec && window.QSec.me ? window.QSec.me() : null;
      var nm = String((me && me.name) || '').trim();
      if (!nm) return '';
      if (/محل|شركه|شركة|مؤسسه|مؤسسة|ستور|ماركت|مركز|عياده|عيادة|مطعم|كافيه|صيدليه|صيدلية|ورشه|ورشة|مكتب|مدرسه|مدرسة/.test(nm)) return '';
      var parts = nm.split(' ').filter(function (x) { return x; });
      return parts.length <= 2 ? parts[0] : '';
    } catch (e) { return ''; }
  }
  function dayWord() {
    var h = hourNow();
    return h < 12 ? 'صباح الخير' : h < 18 ? 'مساء الخير' : 'مساء الخير';
  }
  /* حسابات سريعة: ١٢ × ٣٤ · ١٥٪ من ٢٤٠ · (١٠٠+٢٠)×٢ */
  function calc(t) {
    var s = String(t || '')
      .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
      .replace(/(\d+(?:\.\d+)?)\s*٪\s*(?:من|فى|في)\s*(\d+(?:\.\d+)?)/g, '($1/100*$2)')
      .replace(/[×xX✕]/g, '*').replace(/[÷]/g, '/').replace(/٪/g, '%');
    var clean = s.replace(/[^0-9+\-*/().%\s]/g, '');
    if (!/[0-9]/.test(clean) || !/[+\-*/%]/.test(clean)) return null;
    if (clean.replace(/\s/g, '').length < 3) return null;
    try {
      var v = Function('"use strict";return (' + clean + ')')();
      if (typeof v !== 'number' || !isFinite(v)) return null;
      return v;
    } catch (e) { return null; }
  }
  /* كلام عادي: بيرجع نص لو السؤال مش شغل، أو null لو شغل */
  function smalltalk(q) {
    var t = norm(q).replace(/[؟?!.،,]/g, ' ').replace(/\s+/g, ' ').trim();
    var w = t.split(' ').filter(function (x) { return x; });
    var nm = firstName();
    var hi = nm ? ' يا ' + nm : '';
    var short = w.length <= 8;
    if (short && /(السلام عليكم|سلام عليكم|ازيك|ازايك|ازيك يا|عامل ايه|عامله ايه|اخبارك|ايه الاخبار|صباح الخير|صباح الفل|صباح النور|صباحو|مساء الخير|مساء الفل|اهلا|هاي|هلا|مرحبا|الو|hello|hi\b)/.test(t))
      return pick([
        dayWord() + hi + ' — تمام الحمد لله. أخبار المحل؟ تحب نبدأ بفلوس الشهر ولا الأصناف اللي قربت تخلص؟',
        'أهلاً' + hi + '. أنا جاهز — اسألني أي حاجة في شغلك، أو قول لي «علمني التسعير» وأشرحلك المبدأ وأربطه بأرقامك.',
        dayWord() + hi + '. الدنيا ماشية — نراجع حاجة معينة ولا نبدأ من نظرة سريعة على الشهر؟'
      ]);
    if (short && /(شكرا|متشكر|تسلم|جزاك الله|برافو|حبيبي|ربنا يخليك|يسلمو)/.test(t))
      return pick([
        'العفو' + hi + ' — ده شغلي. لو عايز نكمل، قول «الأصناف اللي هتخلص» وأنا أطلعها.',
        'تسلم' + hi + '. تحت أمرك في أي رقم من أرقام المحل.'
      ]);
    if (short && /(باي|سلام|تصبح علي خير|مع السلامه|اشوفك بعدين)/.test(t))
      return pick(['مع السلامة' + hi + ' — أنا هنا في أي وقت.', 'سلام' + hi + '. تلاقيني في التطبيق أول ما ترجع.']);
    if (short && /(نكته|هزر|ضحكني|هزار|فرفش|ضحكه|تضحك|ضحك|فرفشني)/.test(t))
      return pick([
        'واحد صاحب محل بيسأل المحاسب: «أنا رابح ولا خسران؟» قاله: «لو تعرف تجاوب السؤال ده بنفسك، يبقى رابح». 😄',
        'الزبون: «عندك اللي يريّح القلب؟» البائع: «أيوه، تقرير المخزون… كل اللي واقف بيقولك اتحرك». 😅',
        'سألوا صاحب محل ناجح: إيه سر نجاحك؟ قال: «بطلت أقول الشهر ده أحسن من اللي فات… بقيت أفتح التقرير». 📊'
      ]);
    if (short && /(انت مين|اسمك ايه|الاسم ايه|اسمك|انت ايه|مين انت|بتعمل ايه)/.test(t))
      return 'أنا Echo — مساعد القرار جوه «قرار». شغلي: أقرأ أرقام محلك وأقولك تعمل إيه وليه، وأشرحلك مبادئ التشغيل (تسعير، مخزون، كاش، موظفين، عملاء). مفيش كلام عام — كل رد بأرقامك.';
    if (short && /^(تمام|ماشي|اوكي|اوك|طيب|خلاص|براحتك|حاضر|ايوه|لا)(\s|$)/.test(t))
      return pick(['تمام — قولي عايز نعمل إيه: أرقام الشهر، ولا الأصناف اللي هتخلص، ولا خطة؟', 'ماشي. أنا معاك — اسأل براحتك.']);
    var v = calc(t);
    if (v !== null) return 'الحساب: **' + (Math.round(v * 1000) / 1000).toLocaleString('en-US') + '**';
    return null;
  }

  function answer(q) {
    var t = norm(q);
    var per = period(q);
    var bi = bestIntent(q);
    var isWhy = /ليه|لماذا|ازاي|اشرح|فسر|تفصيل|منين/.test(t);
    var chat = smalltalk(q);
    if (chat) return chat;

    /* متابعة: «والشهر اللي فات؟» / «والصنف التاني؟» */
    if (followUp(q) && MEM.intent && (!bi.id || bi.score < 6)) {
      if (/التاني|التانيه|اللي بعده/.test(t) && MEM.entity) return nextEntity(MEM.entity, per);
      return run(MEM.intent, per, MEM.entity, isWhy);
    }

    /* كيان صريح */
    var items = allItems();
    var mItem = t.match(/(?:صنف|منتج|بضاعه)\s+(.+)/);
    if (mItem) {
      var found = entityIn(mItem[1], items, 'name');
      if (found.length === 1) { remember({ intent: 'item', entity: found[0].name }); return itemCard(found[0]); }
      if (found.length > 1) return askOne('فيه ' + fmt(found.length) + ' أصناف بالاسم ده: ' + found.slice(0, 4).map(function (x) { return '«' + x.name + '»'; }).join(' · ') + '. أنهي واحد تقصد؟');
    }
    var mCust = t.match(/(?:عميل|زبون)\s+(.+)/);
    if (mCust) {
      var cs = (D().customers || []).map(function (c) { return { name: c.name || '', due: num(c.due), orders: num(c.orders), revenue: num(c.revenue), phone: c.phone || '' }; });
      var cf = entityIn(mCust[1], cs, 'name');
      if (cf.length === 1) { remember({ intent: 'customer', entity: cf[0].name }); return customerCard(cf[0]); }
      if (cf.length > 1) return askOne('عندك أكتر من عميل بالاسم ده: ' + cf.slice(0, 4).map(function (x) { return x.name; }).join(' · ') + '. مين فيهم؟');
    }
    var mSup = t.match(/(?:مورد)\s+(.+)/);
    if (mSup) {
      var sups = (D().suppliers || []).map(function (s) { return { name: s.name || '', balance: num(s.balance), lead: num(s.lead), items: num(s.items) }; });
      var sf = entityIn(mSup[1], sups, 'name');
      if (sf.length === 1) { remember({ intent: 'supplier', entity: sf[0].name }); return supplierCard(sf[0]); }
      if (sf.length > 1) return askOne('أكتر من مورد بالاسم ده: ' + sf.slice(0, 4).map(function (x) { return x.name; }).join(' · ') + '. مين فيهم؟');
    }
    var mEmp = t.match(/(?:موظف|الموظف)\s+(.+)/);
    if (mEmp) {
      var es = emps().map(function (e) { return { name: e.name || '', role: e.role || '', salary: num(e.salary), status: e.status || 'شغال', code: (window.QTeam && window.QTeam.codeOf) ? window.QTeam.codeOf(e.id) : '' }; });
      var ef = entityIn(mEmp[1], es, 'name');
      if (ef.length === 1) { remember({ intent: 'employee', entity: ef[0].name }); return employeeCard(ef[0]); }
      if (ef.length > 1) return askOne('أكتر من موظف بالاسم ده: ' + ef.slice(0, 4).map(function (x) { return x.name; }).join(' · ') + '. مين فيهم؟');
    }

    /* قاعدة المعرفة: شرح مبادئ + ربط بأرقام المحل */
    var kb = window.QKB ? window.QKB.find(q) : { topic: null, score: 0 };
    var teach = /اشرح|علمني|علمنى|نصيحه|نصيحة|نصايح|يعني ايه|ايه معني|تنصح|ازاي|ازاى|مبدا|مبدأ|فهمني/.test(t);
    if (kb.topic && (teach || !bi.id || bi.score < 7 || kb.score >= 10 || kb.score > bi.score)) {
      remember({ intent: 'kb', topic: kb.topic.id });
      return window.QKB.text(kb.topic.id, kbVars(), teach ? 4 : 3);
    }

    /* لو مفيش نية واضحة: جرّب تلاقي صنف/عميل/مورد بالاسم جوه السؤال */
    if (!bi.id || bi.score < 5) {
      var anyItem = matchByName(allItems(), q, 'name');
      if (!anyItem.length) anyItem = looseMatch(allItems(), q, 'name');
      if (anyItem.length === 1) { remember({ intent: 'item', entity: anyItem[0].name }); return itemCard(anyItem[0]); }
      var anyCust = matchByName((D().customers || []).map(function (c) { return { name: c.name || '', due: num(c.due), orders: num(c.orders), revenue: num(c.revenue), phone: c.phone || '' }; }), q, 'name');
      if (!anyCust.length) anyCust = looseMatch((D().customers || []).map(function (c) { return { name: c.name || '', due: num(c.due), orders: num(c.orders), revenue: num(c.revenue), phone: c.phone || '' }; }), q, 'name');
      if (anyCust.length === 1) { remember({ intent: 'customer', entity: anyCust[0].name }); return customerCard(anyCust[0]); }
      var anyEmp = matchByName(emps().map(function (e) { return { name: e.name || '', role: e.role || '', salary: num(e.salary), status: e.status || 'شغال', code: (window.QTeam && window.QTeam.codeOf) ? window.QTeam.codeOf(e.id) : '' }; }), q, 'name');
      if (anyEmp.length === 1) { remember({ intent: 'employee', entity: anyEmp[0].name }); return employeeCard(anyEmp[0]); }
    }
    if (bi.id === 'why') { remember({ period: per.key }); return explainLast(per); }
    if (bi.id && bi.score >= 5) { remember({ intent: bi.id, entity: MEM.entity, period: per.key }); return run(bi.id, per, MEM.entity, isWhy); }
    if (isWhy) { remember({ intent: 'profit' }); return explainProfit(per); }

    /* مش فاهم: سؤال واحد ذكي */
    return askOne('مش لاقي الشغلة دي في بياناتك — ممكن تكون صياغة تانية. جرّب: «مبيعات ' + per.label + '» · «الأصناف اللي هتخلص» · «صافي الربح» · «مين عليه فلوس».\nولو سؤالك عن مبدأ شغل (تسعير، مخزون، كاش، موظفين، عملاء، مشتريات) اكتب «اشرح التسعير» وأنا أفصّلها وأربطها بأرقامك.');
  }

  function run(intent, per, entity, isWhy) {
    switch (intent) {
      case 'sales': return isWhy ? explainSales(per) : ('مبيعات ' + per.label + ': ' + money(salesOf(per).sales) + ' من ' + fmt(salesOf(per).n) + ' طلب.\nاسأل «ليه؟» وأفصّلها.');
      case 'profit': return explainProfit(per);
      case 'expenses': var ex = expensesOf(per);
        if (!ex.list.length) return 'مفيش مصاريف مسجلة في ' + per.label + '.';
        var top = ex.list.slice().sort(function (a, b) { return num(b.amount) - num(a.amount); }).slice(0, 4);
        return 'مصاريف ' + per.label + ': ' + money(ex.total) + ' من ' + fmt(ex.list.length) + ' بند.\nأكبر بنود: ' +
          top.map(function (x) { return (x.type || 'بند') + ' ' + money(num(x.amount)); }).join(' · ');
      case 'payroll': var pr = payrollOf();
        if (!pr.list.length) return 'مفيش موظفين مسجلين، فمفيش مرتبات أحسبها.';
        var hi = pr.list.slice().sort(function (a, b) { return num(b.salary) - num(a.salary); })[0];
        return 'مرتبات الشهر: ' + money(pr.total) + ' على ' + fmt(pr.list.length) + ' موظف شغال. أعلى واحد: ' + hi.name + ' — ' + money(num(hi.salary)) + '.';
      case 'dues': var du = duesOf();
        if (!du.list.length) return 'مفيش حد عليه فلوس دلوقتي — كل المستحقات مصفّرة.';
        return 'مستحقات عند العملاء: ' + money(du.total) + ' من ' + fmt(du.list.length) + ' عميل.\n' +
          du.list.slice().sort(function (a, b) { return b.due - a.due; }).slice(0, 5).map(function (c) { return '• ' + c.name + ' — ' + money(c.due); }).join('\n');
      case 'stock': var low = allItems().filter(function (i) { return i.daily > 0 && i.cover < 7; }).sort(function (a, b) { return a.cover - b.cover; });
        if (!low.length) return 'مفيش صنف تحت ٧ أيام تغطية دلوقتي.';
        return 'أصناف هتخلص قريب (' + fmt(low.length) + '):\n' + low.slice(0, 6).map(function (i) { return '• ' + i.name + ' — فاضل ' + fmt(i.qty) + '، يكفي ' + fmt(i.cover) + ' يوم'; }).join('\n');
      case 'item': if (entity) { var it = allItems().filter(function (i) { return i.name === entity; })[0]; if (it) return itemCard(it); }
        return 'اكتب اسم الصنف بعد كلمة «صنف» وأنا أقولك رصيده وهامشه ومتى يخلص.';
      case 'customer': if (entity) { var c2 = (D().customers || []).filter(function (c) { return c.name === entity; })[0]; if (c2) return customerCard({ name: c2.name, due: num(c2.due), orders: num(c2.orders), revenue: num(c2.revenue), phone: c2.phone || '' }); }
        return 'اكتب اسم العميل بعد كلمة «عميل» وأنا أقولك مستحقاته وطلباته.';
      case 'supplier': if (entity) { var s2 = (D().suppliers || []).filter(function (s) { return s.name === entity; })[0]; if (s2) return supplierCard({ name: s2.name, balance: num(s2.balance), lead: num(s2.lead), items: num(s2.items) }); }
        return 'اكتب اسم المورد بعد كلمة «مورد» وأنا أقولك رصيده ومدة التوريد.';
      case 'employee': if (entity) { var e2 = emps().filter(function (e) { return e.name === entity; })[0]; if (e2) return employeeCard({ name: e2.name, role: e2.role, salary: num(e2.salary), status: e2.status, code: (window.QTeam && window.QTeam.codeOf) ? window.QTeam.codeOf(e2.id) : '' }); }
        return 'اكتب اسم الموظف بعد كلمة «موظف» أو كوده (EMP-01).';
      case 'tasks': return window.QTeam ? tasksAnswer() : 'مهام الفريق مش محمّلة.';
      case 'why': return explainLast(per);
      case 'plan': return window.QAdvisor ? window.QAdvisor.planMonth() : 'محرك الخطط مش محمّل.';
      case 'help': return 'أقدر أقولك: مبيعات أي فترة · صافي الربح وتفصيله · المصاريف · المرتبات · المستحقات · الأصناف اللي هتخلص · أي صنف أو عميل أو مورد أو موظف بالاسم · خطة الشهر · مهام الفريق.\nوأشرحلك مبادئ الشغل: التسعير والهامش · المخزون والدوران · الكاش فلو · الموظفين والإنتاجية · العملاء والاحتفاظ · الهالك · المشتريات · أداء الفرع · التوسع · الضرايب والمحاسبة.\nوأقدر أنفّذ: تغيير سعر · إضافة صنف · مصروف · مسح صنف · مهمة لموظف · إضافة موظف — بمعاينة وتأكيد وتراجع.';
      default: return askOne('مش متأكد إيه بالظبط — تحب مبيعات، ولا الأصناف اللي هتخلص، ولا صافي الربح؟');
    }
  }

  /* «ليه؟» = فسّر آخر إجابة بالأرقام */
  function explainLast(per) {
    var it = MEM.intent;
    if (it === 'sales' || it === 'why' || !it) return explainSales(per);
    if (it === 'expenses') {
      var ex = expensesOf(per);
      if (!ex.list.length) return 'مفيش مصاريف في ' + per.label + ' عشان أفسّرها.';
      return '**تفصيل مصاريف ' + per.label + '**\n' + ex.list.slice(0, 8).map(function (x) { return '• ' + (x.type || 'بند') + ' — ' + money(num(x.amount)) + (x.date ? ' (' + arD(x.date) + ')' : ''); }).join('\n') + '\nالإجمالي ' + money(ex.total) + '.';
    }
    if (it === 'payroll') {
      var pr = payrollOf();
      return '**تفصيل المرتبات**\n' + pr.list.map(function (e) { return '• ' + e.name + ' — ' + money(num(e.salary)) + (e.role ? ' (' + e.role + ')' : ''); }).join('\n') + '\nالإجمالي ' + money(pr.total) + '.';
    }
    if (it === 'dues') {
      var du = duesOf();
      return '**تفصيل المستحقات**\n' + (du.list.length ? du.list.map(function (c) { return '• ' + c.name + ' — ' + money(c.due); }).join('\n') : 'مفيش') + '\nالإجمالي ' + money(du.total) + '.';
    }
    return explainProfit(per);
  }

  function tasksAnswer() {
    var wl2 = window.QTeam.workload(), sm = window.QTeam.summary();
    if (!wl2.length) return 'مفيش موظفين مسجلين، فمفيش مهام.';
    return '**الشغل متوزع كده**\n' + wl2.map(function (w) { return '• ' + w.code + ' ' + w.name + ' — مفتوح ' + fmt(w.open) + (w.late ? ' · متأخر ' + fmt(w.late) : ''); }).join('\n') +
      '\nالإجمالي: ' + fmt(sm.total) + ' مهمة · مفتوح ' + fmt(sm.open) + ' · متأخر ' + fmt(sm.late) + '.';
  }
  function itemCard(i) {
    return '**' + i.name + '**\nسعر البيع ' + money(i.price) + ' · التكلفة ' + money(i.cost) + ' · الهامش ' + pct(i.margin * 100) +
      '\nالمخزون ' + fmt(i.qty) + ' · بيتباع ' + fmt(i.daily) + ' في اليوم · يكفي ' + (i.cover >= 999 ? 'من غير حركة' : fmt(i.cover) + ' يوم') +
      (i.cat ? '\nالفئة: ' + i.cat : '');
  }
  function customerCard(c) {
    return '**' + c.name + '**\nمستحق عليه ' + money(c.due) + ' · طلبات ' + fmt(c.orders) + ' · إجمالي شراء ' + money(c.revenue) + (c.phone ? '\nتليفون: ' + c.phone : '');
  }
  function supplierCard(s) {
    return '**' + s.name + '**\nرصيد ' + money(s.balance) + ' · مدة التوريد ' + fmt(s.lead) + ' يوم · أصناف ' + fmt(s.items);
  }
  function employeeCard(e) {
    return '**' + e.name + '**' + (e.code ? ' (' + e.code + ')' : '') + '\n' + (e.role || 'موظف') + ' · مرتب ' + money(e.salary) + ' · الحالة ' + (e.status || 'شغال');
  }
  function nextEntity(current, per) {
    var items = allItems();
    var ix = items.map(function (i) { return i.name; }).indexOf(current);
    if (ix > -1 && items[ix + 1]) return itemCard(items[ix + 1]);
    var cs = (D().customers || []);
    var ci = cs.map(function (c) { return c.name; }).indexOf(current);
    if (ci > -1 && cs[ci + 1]) return customerCard({ name: cs[ci + 1].name, due: num(cs[ci + 1].due), orders: num(cs[ci + 1].orders), revenue: num(cs[ci + 1].revenue) });
    return 'مفيش عنصر تاني بعد «' + current + '».';
  }
  function askOne(text) { return text; }

  /* أرقام المحل اللي بتتحط في شرح المبادئ */
  function kbVars() {
    var per = period('');
    var s = salesOf(per), du = duesOf(), pr = payrollOf(), it = allItems(), ex = expensesOf(per);
    var stockVal = it.reduce(function (a, i) { return a + num(i.qty) * num(i.cost); }, 0);
    var cogs = num(s.cost);
    var needOrder = it.filter(function (i) { return i.daily > 0 && i.cover < 7; }).length;
    var cash = 0;
    try { cash = window.QCash ? num(window.QCash.balance()) : 0; } catch (e) { cash = 0; }
    if (!cash) { try { cash = num(storeK('cash.balance', 0)); } catch (e2) {} }
    var fixed = num(ex.total);
    var labor = num(pr.total);
    var sales = num(s.sales);
    return {
      items: fmt(it.length),
      stockValue: money(stockVal),
      cash: money(cash),
      dues: money(du.total),
      customers: fmt((D().customers || []).length),
      emps: fmt(pr.list.length),
      payroll: money(labor),
      laborPct: sales ? pct((labor / sales) * 100) : '—',
      waste: money(num(storeK('waste.total', 0))),
      cogs: money(cogs),
      needOrder: fmt(needOrder),
      supplierDue: money(num((D().suppliers || []).reduce(function (a, x) { return a + num(x.balance); }, 0))),
      branches: fmt((D().branches || []).length || 1),
      fixed: money(fixed),
      cover: fixed > 0 ? (Math.round((cash / fixed) * 10) / 10).toLocaleString('en-US') : '—'
    };
  }

  window.QEcho = { answer: answer, period: period, intents: INTENTS, memory: function () { return MEM; } };
})();
