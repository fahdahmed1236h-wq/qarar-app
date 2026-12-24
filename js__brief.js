/* QARAR 2 — الموجز الصباحي (7–11 ص): 10 ثواني، نص + صوت عربي من متصفحك، كله من بياناتك */
(function () {
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function plural(n) { if (n === 1) return 'صنف'; if (n === 2) return 'صنفين'; if (n >= 3 && n <= 10) return 'أصناف'; return 'صنف'; }
  function dayName() { return new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }); }
  function inWindow() { var h = new Date().getHours(); return h >= 7 && h < 11; }

  function isClinic() { try { return !!(window.QVerticals && window.QVerticals.current().core === 'appointments'); } catch (e) { return false; } }

  /* بوابة توصية الشراء في الموجز: الخطة المحفوظة (qarar2.lastplan/__lastPlan)
     والـfallback من الأصناف الاتنين توصية شراء، فمايتعرضوش من بيانات محل
     وهمية/demo (QTestData.active أو علم demo أو صنف موسوم demo) أو تالفة
     (corrupt) أو ناقصة للحكم (QDataGate.canJudge=false عند توفره؛ ولو
     التقييم نفسه فشل فالحالة «مش متحققة» وتتقفل، مش تتفتح).
     خطة قديمة بلا source (قبل وسم plan.js) أو source مجهول: مش موثوقة
     لوحدها — تتعرض بس لو بيانات المحل الحالية سليمة وقابلة للحكم، وإلا
     رسالة قفل صريحة بلا أي رقم شراء، ومفيش سقوط للـfallback بعدها.
     قرار source='file': خطة ملف رفعه المستخدم مصدرها ملفه هو، وplan.js
     بيحفظها قصدًا حتى لو بيانات المحل وهمية، فقفلها يضيّع تحليل ملفه؛
     الأصدق عرضها موسومة صراحة «من ملف رفعته، مش من بيانات محلك» وبصيغة
     «الخطة بتقول» مش «أفضل قرار النهاردة»، مع تنبيه يراجعها على أرقام
     محله قبل التنفيذ. ملحوظة: __lastPlan في الذاكرة من حساب لسه حاصل
     مالوش source، فبيتعامل كقديم/مجهول المصدر (محافظ) لو مفيش نسخة
     محفوظة موسومة في localStorage. */
  function shopGate(D) {
    var demo = false, corrupt = false, insufficient = false;
    try { demo = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
    if (D) {
      if (D.demo === true) demo = true;
      if (D.corrupt === true) corrupt = true;
      if (!demo && Array.isArray(D.items)) {
        demo = D.items.some(function (x) { return x && x.demo === true; });
      }
    }
    if (!demo && !corrupt && window.QDataGate && window.QDataGate.evaluate) {
      try {
        var salesRows = [];
        try { salesRows = (window.QD && window.QD.salesRows) ? (window.QD.salesRows(D) || []) : []; } catch (e2) {}
        var g = window.QDataGate.evaluate({
          items: (D && D.items) || [], suppliers: (D && D.suppliers) || [],
          salesRows: salesRows, demo: !!(D && D.demo === true), corrupt: !!(D && D.corrupt === true)
        }, {});
        if (g) {
          if (g.isDemo) demo = true;
          if (g.isCorrupt) corrupt = true;
          if (g.canJudge === false) insufficient = true;
        } else insufficient = true;
      } catch (e3) { insufficient = true; }
    }
    return {
      demo: demo, corrupt: corrupt, insufficient: insufficient,
      ok: !demo && !corrupt && !insufficient,
      reason: corrupt ? 'corrupt' : (demo ? 'demo' : (insufficient ? 'insufficient' : ''))
    };
  }
  /* صدق عرض الموجز كله (مش توصية الشراء بس): على وهمي/تالف السطور
     الرقمية كلها (قرب النفاد، التحصيل، العهدة، حارس الفلوس، وقرار
     العيادة) بتتقفل برسالة واحدة صريحة بلا أرقام ولا أسماء — وسم كل
     سطر «تجريبي» كان هيفضل ينطق أسماء عملاء ومبالغ وهمية بصوت عالٍ
     ويعرّض صاحب المحل يتصرّف عليها، و«تجريبي» على التالف كذبة أصلًا؛
     القفل الواحد أصدق وأقل إزعاجًا من خمسة سطور موسومة. الاستثناء
     الوحيد خطة ملف المستخدم (source='file') بتفضل موسومة بمصدرها.
     على «ناقص للحكم» بس (canJudge=false من غير وهمي/تالف) سطور
     السجلات الفعلية بتفضل (تحصيل مستحق مسجل، عهدة سواقين مسجلة،
     حجوزات/أقساط عيادة مسجلة) وسطور التنبؤ والتوصية بتتقفل بتنبيه
     صريح (قرب النفاد مبني على معدل بيع، حارس الفلوس حكم خطر، قرار
     العيادة توصية سعر/ساعة) بدل ما تختفي ساكتة فيبان إن مفيش خطر.
     show() والصوت بياخدوا نفس السطور المقفولة، فمفيش نطق لأرقام
     وهمية كحقيقية. السليم بيشتغل زي قبل بالحرف. مفيش في الملف ده
     نسخ/تصدير/طباعة/مشاركة تانية: صوت ونص وتنقّل لشاشة الخطة بس،
     وspeak(text) العامة بتنطق نص اللي بيناديها مش بيانات محل. */
  function briefLockLine(reason) {
    if (reason === 'corrupt') return 'الموجز مقفول: البيانات الحالية تالفة ومش مقروءة سليم، فمش هعرض أرقامها أو أسماءها كأنها حقيقية. صلّح البيانات أو استرجع نسخة سليمة الأول.';
    return 'الموجز مقفول: البيانات الحالية تجريبية وهمية، فمش هعرض أرقامها أو أسماءها كأنها حقيقية. امسح التجريبي وادخل أرقامك الحقيقية الأول.';
  }
  /* قفل كامل بلا خطة ملف: رسالة واحدة بتغطي الموجز وتوصية الشراء */
  function briefFullLockLine(reason) {
    if (reason === 'corrupt') return 'الموجز مقفول: البيانات الحالية تالفة ومش مقروءة سليم، فمش هعرض أرقامها أو أسماءها كأنها حقيقية — وتوصية الشراء مقفولة لنفس السبب. صلّح البيانات أو استرجع نسخة سليمة وبعدين أعد حساب الخطة.';
    return 'الموجز مقفول: البيانات الحالية تجريبية وهمية، فمش هعرض أرقامها أو أسماءها كأنها حقيقية — وتوصية الشراء مقفولة لنفس السبب. امسح التجريبي وادخل أرقامك الحقيقية وبعدين أعد حساب الخطة.';
  }
  function insufficientNote() {
    return 'تنبيه: سطور التنبؤ والتوصية مقفولة لأن البيانات ناقصة للحكم — اللي ظاهر ده سجلات مسجلة بس، مش حكم على المحل. كمّل بياناتك عشان ترجع.';
  }
  /* رسالة القفل: سبب عربي صريح وخطوة تالية، بلا اسم صنف ولا أي رقم شراء */
  function buyLockLine(reason) {
    if (reason === 'corrupt') return 'توصية الشراء مقفولة: بيانات المحل الحالية تالفة ومش مقروءة سليم، فمش هعرض خطة محفوظة كأنها قرار لمحلك. صلّح البيانات أو استرجع نسخة سليمة وبعدين أعد حساب الخطة.';
    if (reason === 'demo') return 'توصية الشراء مقفولة: بيانات المحل الحالية تجريبية وهمية، فمش هعرض خطة محفوظة كأنها قرار لمحلك. امسح التجريبي وادخل أرقامك الحقيقية وبعدين أعد حساب الخطة.';
    return 'توصية الشراء مقفولة: بيانات المحل الحالية ناقصة أو مش متحققة كفاية للحكم، فمش هخمّن تشتري إيه. كمّل بيانات الأصناف والمبيعات وبعدين أعد حساب الخطة.';
  }
  function validPlanEntry(x) {
    return !!(x && typeof x.name === 'string' && x.name.trim() &&
      isFinite(Number(x.qty)) && Number(x.qty) > 0 &&
      isFinite(Number(x.margin)) && Number(x.margin) > 0);
  }
  function buyLine(f) {
    if (f.buyState === 'locked') return buyLockLine(f.buyLockReason);
    if (f.buyName && f.buyQty > 0) {
      if (f.buyState === 'file') return 'من ملف رفعته (مش من بيانات محلك): الخطة بتقول اشتري ' + fmt(f.buyQty) + ' ' + f.buyName +
        '، وربحها المحسوب من الملف ' + money(f.profit) + ' — راجعها على أرقام محلك الحقيقية قبل ما تنفذ.';
      return 'أفضل قرار النهاردة: اشتري ' + fmt(f.buyQty) + ' ' + f.buyName + '، هتكسبك ' + money(f.profit) + '.';
    }
    if (f.hasItems) return 'مفيش توصية شراء محسوبة النهاردة من بياناتك الحالية — يا المخزون مغطي الاحتياج يا مفيش صنف بطلب وهامش واضحين.';
    return 'مفيش أصناف في المخزن لسه — ضيف أصنافك الأول عشان أقدر أقولك تشتري إيه.';
  }

  function clinicLines(f) {
    /* وهمي/تالف: قفل قبل ما نقرا إحصاءات العيادة أصلًا، فلا أسماء
       مرضى ولا أقساط ولا قرار سعر يتقالوا كأنهم حقيقيين */
    if (f && (f.gateDemo || f.gateCorrupt)) return [briefLockLine(f.gateCorrupt ? 'corrupt' : 'demo')];
    var insufficient = !!(f && f.gateInsufficient);
    var S = window.QClinic.stats();
    var L = ['صباح الفل يا دكتور، النهاردة ' + dayName() + '.'];
    if (S.todayCount > 0) {
      L.push('عندك ' + fmt(S.todayCount) + ' حجز' + (S.canceledToday ? '، ' + fmt(S.canceledToday) + ' ملغي' : '') +
        (S.firstTime ? '، أول واحد الساعة ' + S.firstTime + (S.firstPatient ? ' (' + S.firstPatient + ')' : '') : '') + '.');
    } else {
      L.push('مفيش حجوزات النهارده لسه' + (S.upcoming ? '، وعندك ' + fmt(S.upcoming) + ' حجز جاي' : '') + '.');
    }
    if (S.waiting + S.inside > 0) L.push('مستني دلوقتي ' + fmt(S.waiting + S.inside) + ' ' + (S.inside ? '(واحد جوه)' : '') + '.');
    if (S.dues > 0) L.push('عليك ' + money(S.dues) + ' أقساط متبقية على المرضى.');
    else L.push('ومفيش أقساط متأخرة على حد.');
    /* قرار العيادة توصية/تنبؤ: على ناقص للحكم ما يتحسبش ولا يتعرض،
       والحجوزات والأقساط والعهدة المسجلة بتفضل زي ما هي */
    var d = null;
    if (!insufficient) {
      try { d = window.QClinicDecision ? window.QClinicDecision() : null; } catch (e) { d = null; }
    }
    if (d && d.best) {
      var txt = 'أفضل قرار: ' + (d.best.f > 0 ? 'زوّد سعر الكشف ' + fmt(d.best.f) + ' ج' : 'خلّي سعر الكشف زي ما هو') +
        (d.best.r > 0 ? ' والإعادة ' + fmt(d.best.r) + ' ج' : '') +
        (d.best.hour ? '، وافتح ساعة إضافية في ' + d.best.hour + ':00' : '') +
        ' — ' + (d.gain >= 0 ? 'هتكسبك ' : 'هتخسرك ') + money(Math.abs(d.gain)) + ' في الشهر.';
      L.push(txt);
    }
    var cl = custodyLine(); if (cl) L.push(cl);
    if (insufficient) L.push(insufficientNote());
    else { var gl = guardLine(); if (gl) L.push(gl); }
    return L;
  }

  function facts() {
    var D = null;
    try { D = window.QD.load() || {}; } catch (e) { D = { corrupt: true }; }
    if (!Array.isArray(D.items)) { if (D.items != null) D.corrupt = true; D.items = []; }
    if (!Array.isArray(D.customers)) D.customers = [];
    var M = null;
    try { M = window.QD.metrics(D) || {}; } catch (e2) { M = { cash: 0 }; }
    var soon = D.items.filter(function (i) { return i.days < 1.5; });
    var soonLabel = 'هتخلص النهاردة';
    if (!soon.length) { soon = D.items.filter(function (i) { return i.days < 7; }).sort(function (a, b) { return a.days - b.days; }); soonLabel = 'قربت تخلص'; }
    soon = soon.sort(function (a, b) { return a.days - b.days; });
    var cust = D.customers.slice().sort(function (a, b) { return b.due - a.due; })[0];
    /* أهم عميل عليه فلوس + أقدم فاتورة لسه مفتوحة (نفس حساب قفل اليوم والعملاء) */
    var rcv = [];
    try { rcv = (window.QShop && window.QShop.receivables) ? (window.QShop.receivables() || []) : []; } catch (e) { rcv = []; }
    rcv.sort(function (a, b) { return b.due - a.due; });
    var topRcv = rcv[0] || null;
    var gate = shopGate(D);
    var lp = null;
    try { var raw = localStorage.getItem('qarar2.lastplan'); lp = raw ? JSON.parse(raw) : null; } catch (e) {}
    if (!lp && window.__lastPlan) lp = window.__lastPlan;
    var src = (lp && typeof lp.source === 'string') ? lp.source : '';
    var plan = (lp && Array.isArray(lp.plan))
      ? lp.plan.filter(validPlanEntry).sort(function (a, b) { return Number(b.margin) - Number(a.margin); })[0] || null
      : null;
    var best = null, buyState = 'none', buySource = '';
    if (plan && src === 'file') {
      /* ملف المستخدم: يتعرض موسومًا كمصدر ملف حتى لو المحل وهمي/تالف/ناقص */
      best = plan; buyState = 'file'; buySource = 'file';
    } else if (plan && gate.ok) {
      /* shop سليم، أو قديمة بلا source/مجهولة والبيانات الحالية سليمة قابلة للحكم */
      best = plan; buyState = 'ok'; buySource = (src === 'shop') ? 'shop' : 'legacy';
    } else if (plan || !gate.ok) {
      /* خطة محفوظة على بيانات وهمية/تالفة/ناقصة، أو مفيش خطة والبيانات
         نفسها مش صالحة: قفل صريح، ومفيش fallback يلف حوالين القفل */
      buyState = 'locked';
    } else {
      /* fallback الأصناف على بيانات سليمة بس، وبأرقام معلومة فعلًا:
         طلب يومي موجب ومخزون وتكلفة وسعر بهامش موجب واحتياج موجب —
         المجهول ما يتحولش لطلب مخترع ولا شراء قسري بواحد */
      var cand = D.items.filter(function (i) {
        return i && typeof i.name === 'string' && i.name.trim() &&
          isFinite(Number(i.daily)) && Number(i.daily) > 0 &&
          isFinite(Number(i.stock)) && Number(i.stock) >= 0 &&
          isFinite(Number(i.cost)) && Number(i.cost) >= 0 &&
          isFinite(Number(i.price)) && Number(i.price) > Number(i.cost);
      }).map(function (i) {
        var lead = (isFinite(Number(i.lead)) && Number(i.lead) > 0) ? Number(i.lead) : 7;
        var q = Math.ceil(Number(i.daily) * (lead + 14) - Number(i.stock));
        var margin = Number(i.price) - Number(i.cost);
        return { name: i.name, qty: q, profit: q * margin, cost: q * Number(i.cost), score: q * margin };
      }).filter(function (c) { return c.qty > 0 && c.profit > 0; })
        .sort(function (a, b) { return b.score - a.score; })[0];
      if (cand) {
        best = { name: cand.name, qty: cand.qty, margin: cand.profit, cost: cand.cost };
        buyState = 'ok'; buySource = 'fallback';
      }
    }
    return {
      lowCount: soon.length, lowNames: soon.slice(0, 3).map(function (i) { return i.name; }), soonLabel: soonLabel,
      custName: topRcv ? topRcv.client : (cust ? cust.name : ''), custDue: topRcv ? topRcv.due : (cust ? cust.due : 0),
      custDays: topRcv ? topRcv.oldestDays : null, custCount: topRcv ? topRcv.count : 0,
      buyName: best ? best.name : '', buyQty: best ? Number(best.qty) : 0,
      profit: best ? (Number(best.margin) || 0) : 0, buyCost: best ? (Number(best.cost) || 0) : 0,
      buyState: buyState, buySource: buySource,
      buyLockReason: buyState === 'locked' ? gate.reason : '',
      gateDemo: gate.demo, gateCorrupt: gate.corrupt,
      gateInsufficient: gate.insufficient, gateReason: gate.reason,
      shopOk: gate.ok, hasItems: D.items.length > 0,
      cash: M.cash
    };
  }

  function lines(f) {
    if (isClinic()) return clinicLines(f);
    /* وهمي/تالف: رسالة قفل واحدة بلا أرقام/أسماء، وخطة ملف المستخدم
       بس بتفضل موسومة بمصدرها بعدها — لا قرب نفاد ولا تحصيل ولا
       عهدة ولا حارس فلوس من بيانات مش حقيقية */
    if (f.gateDemo || f.gateCorrupt) {
      var reason = f.gateCorrupt ? 'corrupt' : 'demo';
      if (f.buyState === 'file') return [briefLockLine(reason), buyLine(f)];
      return [briefFullLockLine(reason)];
    }
    var L = ['صباح الفل يا مدير، النهاردة ' + dayName() + '.'];
    /* قرب النفاد تنبؤ بمعدل البيع: على ناقص للحكم بيقفل (والتنبيه
       تحت بيقول كده صراحة) بدل «مفيش صنف قرب يخلص» المضللة */
    if (!f.gateInsufficient) {
      if (f.lowCount > 0) {
        L.push('عندك ' + fmt(f.lowCount) + ' ' + plural(f.lowCount) + ' ' + f.soonLabel + ': ' + f.lowNames.join('، ') + '.');
      } else {
        L.push('مفيش صنف قرب يخلص.');
      }
    }
    /* التحصيل المستحق سجل فعلي: بيبقى حتى على ناقص للحكم */
    if (f.custDue > 0) {
      L.push('عليك تحصيل ' + money(f.custDue) + ' من ' + (f.custName || 'عميل') +
        (f.custCount > 1 ? ' (' + fmt(f.custCount) + ' فاتورة)' : '') +
        (f.custDays > 0 ? '، أقدمها من ' + fmt(f.custDays) + ' يوم' + (f.custDays >= 30 ? ' — متأخرة' : '') : '') + '.');
    }
    else L.push('ومفيش تحصيل متأخر على العملاء.');
    L.push(buyLine(f));
    /* عهدة السواقين سجل فعلي: بتبقى على ناقص، وحارس الفلوس حكم
       خطر/توفير فبيقفل مع باقي التنبؤ */
    var c = custodyLine(); if (c) L.push(c);
    if (f.gateInsufficient) L.push(insufficientNote());
    else { var g = guardLine(); if (g) L.push(g); }
    return L;
  }
  /* الفلوس اللي مع السواقين: مش في الدرج، ولسه ما اتسوّتش */
  function custodyLine() {
    try {
      var C = (window.QBiz && window.QBiz.codSummary) ? window.QBiz.codSummary() : null;
      if (!C || !C.openCount) return '';
      return 'ومع السواقين ' + money(C.total) + ' تحصيل عند التسليم من ' + fmt(C.openCount) + ' شحنة' +
        (C.oldestDays ? '، أقدمها من ' + fmt(C.oldestDays) + ' يوم' : '') + ' — بتتسوّى من شاشة الخزنة.';
    } catch (e) { return ''; }
  }

  function guardLine() {
    try {
      var g = window.QGuard.summary();
      if (g.risk) {
        var top = g.rows.filter(function (r) { return r.state === 'risk'; }).sort(function (a, b) { return b.save - a.save; })[0];
        return 'حارس الفلوس: ' + fmt(g.risk) + ' خطر — أهمهم ' + top.name + ' (' + money(top.save || 0) + ').';
      }
      if (g.warn) return 'حارس الفلوس: ' + fmt(g.warn) + ' حاجة محتاجة انتباه، ومفيش خطر كبير.';
      return 'حارس الفلوس: مفيش خطر على الفلوس النهاردة.';
    } catch (e) { return ''; }
  }

  function quiet(f) { return f.lowCount === 0 && f.custDue === 0; }

  function speak(text) {
    try {
      if (!('speechSynthesis' in window)) return false;
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(text);
      u.lang = 'ar-EG'; u.rate = 1.02; u.pitch = 1;
      var vs = window.speechSynthesis.getVoices() || [];
      var ar = vs.filter(function (v) { return /ar(-|_)?(EG|SA)?/i.test(v.lang); })[0];
      if (ar) u.voice = ar;
      window.speechSynthesis.speak(u);
      return true;
    } catch (e) { return false; }
  }

  function show(opts) {
    if (document.getElementById('briefModal')) return;
    var f = facts(), L = lines(f), canSpeak = 'speechSynthesis' in window;
    /* الصوت والعرض بياخدوا نفس حكم lines(): أي حالة مش سليمة
       (وهمي/تالف/ناقص) جسمها هو السطور المقفولة/المسجلة نفسها،
       فمفيش رقم وهمي يتنطق كحقيقي ولا «الدنيا تمام» من بيانات
       مش صالحة، وخطة الملف بتتوسم كمصدر ملف حتى هنا. مسار الهدوء
       المختصر للسليم بس زي قبل. */
    var body = !f.shopOk ? L
      : quiet(f) && f.lowCount === 0 && f.custDue === 0
      ? (f.buyState === 'locked'
        ? [buyLine(f)]
        : [f.shopOk ? 'الدنيا تمام، مفيش حاجة مستعجلة النهاردة.' : 'دي خطة من ملفك، وبيانات المحل الحالية مش أساس الحكم عليها.',
           buyLine(f)])
      : L;
    var el = document.createElement('div');
    el.id = 'briefModal';
    el.style.cssText = 'position:fixed;inset:0;background:rgba(4,7,11,.74);backdrop-filter:blur(6px);z-index:90;display:grid;place-items:center;padding:20px';
    var lineColors = ['#0A84FF', '#FF3B30', '#FF9500', '#FFC700'];
    el.innerHTML = '<div style="width:100%;max-width:660px;background:linear-gradient(150deg,#2A1758,#141B33 60%,var(--surface-2));border:1px solid rgba(191,90,242,.45);border-radius:22px;padding:24px;box-shadow:0 30px 90px rgba(30,6,60,.65)">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><span class="mono" style="color:#D89BFF">MORNING BRIEF · ' + today() + '</span>' +
      '<span class="chip gold" style="margin-right:auto">10 ثواني</span></div>' +
      '<h2 style="margin:0 0 4px;font-size:28px;font-weight:800;color:#fff">🌞 موجز الصباح</h2>' +
      '<div style="color:var(--text);font-size:13px;margin-bottom:16px">من مخزونك وديونك والقرار المحسوب — مفيش سيرفر ولا موديل.</div>' +
      '<div style="display:flex;flex-direction:column;gap:10px">' + body.map(function (x, i) {
        var c = lineColors[i % lineColors.length];
        return '<div class="brief-line" style="border-right-color:' + c + '">' +
          '<span class="mono" style="color:' + c + ';flex:0 0 auto;font-weight:700">0' + (i + 1) + '</span><div style="font-size:14px;line-height:1.7;color:var(--text)">' + esc(x) + '</div></div>';
      }).join('') + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:16px;align-items:center;flex-wrap:wrap">' +
      '<button class="btn primary" id="briefAgain" style="min-width:160px"' + (canSpeak ? '' : ' disabled') + '>🔊 اسمع تاني</button>' +
      '<button class="btn" id="briefPlan" style="background:#fff;color:#161000;border:0;font-weight:800">شوف الخطة كاملة</button>' +
      '<button class="btn ghost" id="briefClose">مش دلوقتي</button>' +
      '<span style="margin-right:auto;font-size:11px;color:var(--text-2)">' + (canSpeak ? 'الصوت من متصفحك (ar-EG) — بيشتغل أوفلاين' : 'المتصفح ده مش بيدعم الصوت — النص فوق') + '</span>' +
      '</div></div>';
    document.body.appendChild(el);
    var txt = body.join(' ');
    document.getElementById('briefClose').onclick = function () { el.remove(); };
    document.getElementById('briefPlan').onclick = function () { el.remove(); if (window.__qarar2) window.__qarar2.go('plan'); };
    document.getElementById('briefAgain').onclick = function () { speak(txt); };
    speak(txt);
  }

  window.QBrief = {
    show: show, speak: speak, lines: function () { return lines(facts()); },
    shouldShow: function () {
      try { if (localStorage.getItem('qarar2.brief') === today()) return false; } catch (e) {}
      return inWindow();
    },
    markShown: function () { try { localStorage.setItem('qarar2.brief', today()); } catch (e) {} }
  };
})();
