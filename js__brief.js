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

  function clinicLines() {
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
    var d = null;
    try { d = window.QClinicDecision ? window.QClinicDecision() : null; } catch (e) { d = null; }
    if (d && d.best) {
      var txt = 'أفضل قرار: ' + (d.best.f > 0 ? 'زوّد سعر الكشف ' + fmt(d.best.f) + ' ج' : 'خلّي سعر الكشف زي ما هو') +
        (d.best.r > 0 ? ' والإعادة ' + fmt(d.best.r) + ' ج' : '') +
        (d.best.hour ? '، وافتح ساعة إضافية في ' + d.best.hour + ':00' : '') +
        ' — ' + (d.gain >= 0 ? 'هتكسبك ' : 'هتخسرك ') + money(Math.abs(d.gain)) + ' في الشهر.';
      L.push(txt);
    }
    var cl = custodyLine(); if (cl) L.push(cl);
    var gl = guardLine(); if (gl) L.push(gl);
    return L;
  }

  function facts() {
    var D = window.QD.load(), M = window.QD.metrics(D);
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
    var lp = null;
    try { var raw = localStorage.getItem('qarar2.lastplan'); lp = raw ? JSON.parse(raw) : null; } catch (e) {}
    if (!lp && window.__lastPlan) lp = window.__lastPlan;
    var plan = lp && lp.plan && lp.plan.length ? lp.plan.slice().sort(function (a, b) { return b.margin - a.margin; })[0] : null;
    var best = plan;
    if (!best) {
      var cand = D.items.map(function (i) {
        var q = Math.max(1, Math.ceil((i.daily || 1) * ((i.lead || 7) + 14) - i.stock));
        var margin = Math.max(0, i.price - i.cost);
        return { name: i.name, qty: q, profit: q * margin, cost: q * i.cost, score: q * margin };
      }).sort(function (a, b) { return b.score - a.score; })[0];
      best = cand ? { name: cand.name, qty: cand.qty, margin: cand.profit, cost: cand.cost } : { name: '', qty: 0, margin: 0, cost: 0 };
    }
    return {
      lowCount: soon.length, lowNames: soon.slice(0, 3).map(function (i) { return i.name; }), soonLabel: soonLabel,
      custName: topRcv ? topRcv.client : (cust ? cust.name : ''), custDue: topRcv ? topRcv.due : (cust ? cust.due : 0),
      custDays: topRcv ? topRcv.oldestDays : null, custCount: topRcv ? topRcv.count : 0,
      buyName: best.name, buyQty: best.qty, profit: best.margin || 0, buyCost: best.cost || 0,
      cash: M.cash
    };
  }

  function lines(f) {
    if (isClinic()) return clinicLines();
    var L = ['صباح الفل يا مدير، النهاردة ' + dayName() + '.'];
    if (f.lowCount > 0) {
      L.push('عندك ' + fmt(f.lowCount) + ' ' + plural(f.lowCount) + ' ' + f.soonLabel + ': ' + f.lowNames.join('، ') + '.');
    } else {
      L.push('مفيش صنف قرب يخلص.');
    }
    if (f.custDue > 0) {
      L.push('عليك تحصيل ' + money(f.custDue) + ' من ' + (f.custName || 'عميل') +
        (f.custCount > 1 ? ' (' + fmt(f.custCount) + ' فاتورة)' : '') +
        (f.custDays > 0 ? '، أقدمها من ' + fmt(f.custDays) + ' يوم' + (f.custDays >= 30 ? ' — متأخرة' : '') : '') + '.');
    }
    else L.push('ومفيش تحصيل متأخر على العملاء.');
    if (f.buyName && f.buyQty > 0) L.push('أفضل قرار النهاردة: اشتري ' + fmt(f.buyQty) + ' ' + f.buyName + '، هتكسبك ' + money(f.profit) + '.');
    else L.push('مفيش أصناف في المخزن لسه — ضيف أصنافك الأول عشان أقدر أقولك تشتري إيه.');
    var c = custodyLine(); if (c) L.push(c);
    var g = guardLine(); if (g) L.push(g);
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
    var body = quiet(f) && f.lowCount === 0 && f.custDue === 0
      ? (f.buyName && f.buyQty > 0
        ? ['الدنيا تمام، مفيش حاجة مستعجلة النهاردة.', 'أفضل قرار لو حبيت تتحرك: اشتري ' + fmt(f.buyQty) + ' ' + f.buyName + '.']
        : ['الدنيا تمام، مفيش حاجة مستعجلة النهاردة.', 'لسه مفيش أصناف في المخزن — أول ما تضيف أصناف هحسبلك أفضل قرار شراء.'])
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
    show: show, speak: speak, lines: function () { return isClinic() ? clinicLines() : lines(facts()); },
    shouldShow: function () {
      try { if (localStorage.getItem('qarar2.brief') === today()) return false; } catch (e) {}
      return inWindow();
    },
    markShown: function () { try { localStorage.setItem('qarar2.brief', today()); } catch (e) {} }
  };
})();
