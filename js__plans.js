/* QARAR 2 · الباقات — وحدة مستقلة في ملف واحد
   بتقرا: حالة الاشتراك (QSub) · نوع النشاط (QVerticals.current) · العدّ الفعلي من بيانات المحل:
   الأصناف من بيانات المحل، الموظفين من شاشة الموظفين، الفروع من شاشة الفروع.
   بتكتب: مفيش. الدفع يدوي على المحفظة من شاشة «الاشتراك» (اللي بيفتحها زرار الترقية)، ومفتاح التفعيل بيتحقق على السيرفر. */
(function () {
  'use strict';

  var ROUTE = 'plans';
  var TITLE = 'الباقات';
  var GROUP = 'إعدادات المحل';
  var DAY = 86400000;

  /* ===== حدود كل باقة: مصدر واحد للحدود في التطبيق كله =====
     0 = بلا حد. الأرقام دي حدود الباقة، والعدّ اللي بيتقارن بيها بيتقرأ من بيانات المحل نفسها. */
  var TIERS = [
    { key: 'basic', name: 'أساسية', price: 399, items: 300, employees: 3, branches: 1 },
    { key: 'pro', name: 'احترافية', price: 699, items: 0, employees: 25, branches: 1 }
  ];
  /* 599 مش باقة — ده سعر فرع إضافي شهري: كل فرع زيادة على الباقة بيتدفع لوحده. */
  var BRANCH_PRICE = 599;
  var UNLIMITED = { items: 0, employees: 0, branches: 0 };

  /* ===== أدوات ===== */
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fx(n) { var v = Math.round(num(n)); return v.toLocaleString('en-US'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function arDate(iso) {
    if (!iso) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(String(iso)); } catch (e) {}
    return String(iso).slice(0, 10);
  }
  function arTime(iso) {
    try { if (window.QAr && window.QAr.time) return window.QAr.time(iso); } catch (e) {}
    return '';
  }
  function load() { try { return window.QD.load() || {}; } catch (e) { return {}; } }
  function vertical() {
    try { return (window.QVerticals && window.QVerticals.current()) || null; } catch (e) { return null; }
  }
  function subStatus() {
    try { return (window.QSub && window.QSub.status) ? window.QSub.status() : null; } catch (e) { return null; }
  }
  function toast(t) { if (window.QUI && window.QUI.toast) window.QUI.toast(t); }

  /* ===== تسمية الباقات: 599 = «فرع إضافي» في كل الشاشات =====
     الأسعار: أساسية 399، احترافية 699، وكل فرع إضافي 599 شهريًا. الـ599 مش باقة تالتة،
     والتصحيح هنا شبكة أمان لو رجع الاسم القديم «متقدمة» من نسخة أقدم. */
  function syncNames() {
    try {
      var P = window.QSub && window.QSub.PLANS;
      if (!P) return false;
      Object.keys(P).forEach(function (k) {
        var p = P[k];
        if (!p || Number(p.price) !== 599) return;
        if (p.name !== 'فرع إضافي') p.name = 'فرع إضافي';
      });
      return true;
    } catch (e) { return false; }
  }

  function tierOf(st) {
    var p = Number((st && st.price) || 0);
    for (var i = 0; i < TIERS.length; i++) if (TIERS[i].price === p) return TIERS[i];
    return null;
  }
  function planName(st) {
    if (!st) return '—';
    if (st.family || st.plan === 'family') return 'نسخة العائلة';
    if (st.plan === 'trial') return 'تجربة';
    var t = tierOf(st);
    if (t) return t.name;
    return st.name ? String(st.name) : '—';
  }
  function limitsFor(st) {
    if (!st) return { items: 0, employees: 0, branches: 0, unknown: true };
    if (st.family || st.plan === 'family') return { items: UNLIMITED.items, employees: UNLIMITED.employees, branches: UNLIMITED.branches };
    if (st.plan === 'trial') {
      var top = TIERS[TIERS.length - 1];
      return { items: top.items, employees: top.employees, branches: top.branches };
    }
    /* اشتراك فرع إضافي (599) مش باقة كاملة: حدوده بتتحدد من الباقة الأساسية اللي معاه،
       ومش بيتخزن محليًا — فبنقول كده صريح بدل ما نعرض أصفار غلط. */
    if (st.plan === 'branch') return { items: 0, employees: 0, branches: 0, addon: true };
    var t = tierOf(st);
    return t ? { items: t.items, employees: t.employees, branches: t.branches } : { items: 0, employees: 0, branches: 0, unknown: true };
  }

  /* ===== العدّ الفعلي: كل رقم بيتقرأ من المخزن اللي الشاشة بتاعته بتكتب فيه ===== */
  function usage() {
    var D = load();
    var out = { items: 0, employees: 0, branches: 0, srcItems: '', srcEmp: '', srcBr: '', at: new Date().toISOString() };

    out.items = Array.isArray(D.items) ? D.items.length : 0;
    out.srcItems = 'بيانات المحل';

    var emp = null;
    try { if (window.QOps && window.QOps.stats) emp = Number(window.QOps.stats().employees); } catch (e) { emp = null; }
    if (emp) { out.employees = emp; out.srcEmp = 'شاشة الموظفين'; }
    else {
      var t = Array.isArray(D.team) ? D.team.length : 0;
      out.employees = t;
      out.srcEmp = t ? 'فريق بيانات المحل' : 'مفيش موظفين مسجلين';
    }

    var br = null;
    try {
      var L = window.QStore ? window.QStore.kv('branches') : null;
      if (Array.isArray(L) && L.length) br = L.length;
    } catch (e) { br = null; }
    if (br) { out.branches = br; out.srcBr = 'شاشة الفروع'; }
    else {
      var b = Array.isArray(D.branches) ? D.branches.length : 0;
      out.branches = b;
      out.srcBr = b ? 'بيانات المحل' : 'مفيش فروع مسجلة';
    }
    return out;
  }

  /* ===== التنسيق ===== */
  function injectStyle() {
    if (document.getElementById('qpStyle')) return;
    var st = document.createElement('style');
    st.id = 'qpStyle';
    st.textContent =
      '.qp-hero{display:flex;gap:20px;align-items:center;flex-wrap:wrap;padding:18px;margin-bottom:14px}' +
      '.qp-main{flex:1;min-width:230px}' +
      '.qp-eyebrow{font-size:11.5px;color:var(--text-2)}' +
      '.qp-name{font-size:26px;font-weight:800;letter-spacing:-.02em;margin-top:2px;display:flex;align-items:center;gap:10px;flex-wrap:wrap;line-height:1.3}' +
      '.qp-price{font-size:13px;font-weight:700;color:var(--gold)}' +
      '.qp-meta{font-size:12.5px;color:var(--text-2);margin-top:7px;line-height:1.95}' +
      '.qp-side{text-align:center;min-width:120px}' +
      '.qp-days{font-size:36px;font-weight:800;line-height:1.1;font-variant-numeric:tabular-nums}' +
      '.qp-days-l{font-size:11.5px;color:var(--text-2);margin-top:2px}' +
      '.qp-bar{height:8px;border-radius:99px;background:rgba(255,255,255,.09);overflow:hidden;margin-top:12px;max-width:560px}' +
      '.qp-bar i{display:block;height:100%;border-radius:99px}' +
      '.qp-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(235px,1fr));gap:12px;padding:14px}' +
      '.qp-lim{border:1px solid var(--line);border-radius:14px;padding:14px;background:rgba(255,255,255,.02)}' +
      '.qp-lim-top{display:flex;align-items:center;justify-content:space-between;gap:8px}' +
      '.qp-lim-top b{font-size:13.5px}' +
      '.qp-nums{display:flex;align-items:baseline;gap:6px;margin-top:10px;flex-wrap:wrap}' +
      '.qp-used{font-size:28px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1}' +
      '.qp-of{font-size:12px;color:var(--text-2)}' +
      '.qp-lim-foot{font-size:11.5px;color:var(--text-2);margin-top:8px;line-height:1.8}' +
      '.qp-foot{padding:11px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--text-2);line-height:1.85}' +
      '.qp-tiers{display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:12px;padding:0 14px 14px}' +
      '.qp-tier{border:1px solid var(--line);border-radius:14px;padding:14px;background:rgba(255,255,255,.02)}' +
      '.qp-tier.on{border-color:var(--gold);background:rgba(255,199,0,.06)}' +
      '.qp-tier-h{display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap}' +
      '.qp-tier-h b{font-size:14.5px}' +
      '.qp-tier-p{font-size:20px;font-weight:800;margin-top:8px;font-variant-numeric:tabular-nums}' +
      '.qp-tier-cta{margin-top:12px}.qp-tier-cta .btn{width:100%}' +
      '.qp-tier-p small{font-size:11.5px;font-weight:600;color:var(--text-2);margin-right:4px}' +
      '.qp-tline{display:flex;justify-content:space-between;gap:8px;font-size:12px;color:var(--text-2);margin-top:7px}' +
      '.qp-tline b{color:var(--text);font-weight:700;font-variant-numeric:tabular-nums}' +
      '.qp-up{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:14px}' +
      '.qp-up-txt{flex:1;min-width:230px;font-size:12.5px;color:var(--text-2);line-height:1.95}' +
      '@media (max-width:600px){' +
      '.qp-hero{padding:14px;gap:12px}.qp-name{font-size:21px}.qp-days{font-size:30px}' +
      '.qp-side{display:flex;align-items:center;gap:10px;text-align:right;min-width:0}' +
      '.qp-side .qp-bar{flex:1;margin-top:0;min-width:80px;max-width:none}' +
      '.qp-grid,.qp-tiers{padding:12px}.qp-up{padding:12px}.qp-up .btn{width:100%}' +
      '}';
    document.head.appendChild(st);
  }

  /* ===== الأقسام ===== */
  function heroHtml(st, lim) {
    var name = planName(st);
    var expired = !!(st && st.expired);
    var fam = !!(st && (st.family || st.plan === 'family'));
    var trial = !!(st && st.plan === 'trial');
    var tone = expired ? 'var(--red)' : (st && st.daysLeft <= 5 ? '#FFB65C' : 'var(--gold)');
    var total = 30, pct = 100;
    try {
      if (fam) { total = 0; pct = 100; }
      else {
        var s = new Date(st.start).getTime(), e = new Date(st.expires).getTime();
        if (isFinite(s) && isFinite(e) && e > s) total = Math.max(1, Math.round((e - s) / DAY));
        pct = Math.max(0, Math.min(100, Math.round((Number(st.daysLeft || 0) / total) * 100)));
      }
    } catch (e) { pct = 100; }

    var chip = fam ? '<span class="tag ok">مفعّلة دايمًا</span>'
      : expired ? '<span class="tag bad">انتهت</span>'
        : trial ? ''
          : '<span class="tag ok">شغّالة</span>';

    var meta;
    if (fam) {
      meta = 'النسخة دي مفعّلة دايمًا — مفيش أيام ولا تجديد ولا مفتاح. كل المميزات مفتوحة على الجهاز ده.';
    } else if (expired) {
      meta = 'انتهت في ' + arDate(st.expires) + ' — الإدخال الجديد مقفول، وبياناتك كلها موجودة وبتتقرأ عادي.';
    } else {
      meta = 'بدأت في ' + arDate(st.start) + ' · شغّالة لحد ' + arDate(st.expires) +
        ' · من أصل ' + fx(total) + ' يوم في الدورة.';
      if (st.daysLeft <= 5) meta += ' باقي ' + fx(st.daysLeft) + ' يوم بس — التفعيل بمفتاح من شاشة الاشتراك.';
    }

    var price = fam ? 'مجانًا' : (trial ? 'مجانًا' : fx(st.price) + ' ج / شهر');

    return '<div class="panel qp-hero">' +
      '<div class="qp-main">' +
      '<div class="qp-eyebrow">الباقة الحالية</div>' +
      '<div class="qp-name">' + esc(name) + chip + '<span class="qp-price">' + esc(price) + '</span></div>' +
      '<div class="qp-meta">' + esc(meta) + '</div>' +
      (fam ? '' : '<div class="qp-bar"><i style="width:' + pct + '%;background:' + tone + '"></i></div>') +
      '</div>' +
      (fam ? '' : '<div class="qp-side"><div class="qp-days" style="color:' + tone + '">' + fx(st.daysLeft) + '</div>' +
        '<div class="qp-days-l">يوم باقي</div></div>') +
      '</div>';
  }

  function rowHtml(label, used, limit, src) {
    var unlimited = !limit;
    var pct = unlimited ? 100 : Math.max(0, Math.min(100, Math.round((used / limit) * 100)));
    var over = !unlimited && used >= limit;
    var near = !unlimited && !over && pct >= 80;
    var tag = unlimited ? '<span class="tag ok">بلا حد</span>'
      : over ? '<span class="tag bad">وصلت الحد</span>'
        : near ? '<span class="tag warn">قربت</span>'
          : '<span class="tag ok">تمام</span>';
    var tone = over ? 'var(--red)' : (near ? '#FFB65C' : '#48D597');
    var rest = unlimited ? 'بلا حد' : (over ? 'مفيش باقي' : 'الباقي ' + fx(limit - used));
    return '<div class="qp-lim">' +
      '<div class="qp-lim-top"><b>' + esc(label) + '</b>' + tag + '</div>' +
      '<div class="qp-nums"><span class="qp-used">' + fx(used) + '</span>' +
      '<span class="qp-of">' + (unlimited ? 'من غير حد في الباقة' : 'من ' + fx(limit) + ' في الباقة') + '</span></div>' +
      (unlimited ? '' : '<div class="qp-bar"><i style="width:' + Math.max(2, pct) + '%;background:' + tone + '"></i></div>') +
      '<div class="qp-lim-foot">' + esc(rest) + ' · المصدر: ' + esc(src) + '</div>' +
      '</div>';
  }

  function limitsHtml(st, u) {
    var lim = limitsFor(st);
    var v = vertical();
    var act = v && v.name ? String(v.name) : '';
    var when = arTime(u.at);
    return '<div class="panel" style="margin-bottom:14px">' +
      '<div class="panel-head"><h2>حدود الاستخدام الفعلية</h2><div class="spacer"></div>' +
      (act ? '<span class="chip">النشاط: ' + esc(act) + '</span>' : '') +
      '<span class="chip gold">من بياناتك دلوقتي</span></div>' +
      (lim.addon
        ? '<div style="padding:14px;font-size:13px;line-height:1.9;color:var(--text-2)">الاشتراك الحالي اشتراك <b>فرع إضافي</b> — حدوده بتتحدد من باقتك الأساسية، ومش متخزنة على الجهاز. افتح شاشة «الاشتراك» تشوف الأيام الباقية، وباقتك الأساسية من لوحة التاجر.</div>'
        : (lim.unknown
          ? '<div style="padding:14px;font-size:13px;line-height:1.9;color:var(--text-2)">حدود الباقة مش معروفة على الجهاز ده — حالة الاشتراك جاية من السيرفر من غير حدود محلية. مش بنعرض أرقام مش متأكدين منها.</div>'
          : '<div class="qp-grid">' +
            rowHtml('الأصناف', u.items, lim.items, u.srcItems) +
            rowHtml('الموظفين', u.employees, lim.employees, u.srcEmp) +
            rowHtml('الفروع', u.branches, lim.branches, u.srcBr) +
            '</div>')) +
      '<div class="qp-foot">العدّ بيتقرأ من بيانات المحفوظة على الجهاز في كل مرة تفتح الشاشة' +
      (when ? ' — آخر قراءة ' + esc(when) : '') + '. مفيش رقم ثابت ومفيش رقم متخمّن: لو زوّدت صنف أو موظف أو فرع الرقم بيتغيّر معاه.</div>' +
      '</div>';
  }

  function tierCard(t, st) {
    var on = Number((st && st.price) || 0) === t.price;
    return '<div class="qp-tier' + (on ? ' on' : '') + '">' +
      '<div class="qp-tier-h"><b>' + esc(t.name) + '</b>' + (on ? '<span class="tag ok">خطتك الحالية</span>' : '') + '</div>' +
      '<div class="qp-tier-p">' + fx(t.price) + ' <small>ج / شهر</small></div>' +
      '<div class="qp-tline"><span>الأصناف</span><b>' + (t.items ? fx(t.items) : 'بلا حد') + '</b></div>' +
      '<div class="qp-tline"><span>الموظفين</span><b>' + (t.employees ? fx(t.employees) : 'بلا حد') + '</b></div>' +
      '<div class="qp-tline"><span>الفروع</span><b>' + (t.branches ? fx(t.branches) : 'بلا حد') + '</b></div>' +
      '<div class="qp-tier-cta">' + (on
        ? '<button class="btn" type="button" disabled aria-disabled="true">باقتك الحالية</button>'
        : '<button class="btn primary" type="button" data-plans-act="pick" data-plan="' + esc(t.key) + '">اشترك في الباقة دي</button>') +
      '</div>' +
      '</div>';
  }

  /* المسار الشغال: الدفع اليدوي على المحفظة + مفتاح تفعيل من شاشة «الاشتراك».
     مفيش أرقام مخترعة ومفيش طرق دفع مش موجودة في الكود. */
  function howToHtml() {
    return '<div class="qp-prev">' +
      '<div class="qp-prev-head"><span class="qp-prev-tag">إزاي تشترك</span>' +
      '<span class="qp-prev-note">الدفع يدوي على المحفظة، ومفتاح التفعيل بيتحقق على السيرفر</span></div>' +
      '<div class="qp-prev-body">' +
      '<div class="qp-prev-row"><span>١</span><b>اختار الباقة من شاشة «الاشتراك»</b></div>' +
      '<div class="qp-prev-row"><span>٢</span><b>حوّل المبلغ على رقم المحفظة اللي في الشاشة، وابعت الإيصال على واتساب</b></div>' +
      '<div class="qp-prev-row"><span>٣</span><b>هيوصلك مفتاح تفعيل — اكتبه في الشاشة وبيتحقق على السيرفر مرة واحدة</b></div>' +
      '<div class="qp-prev-actions"><button class="btn primary" type="button" data-plans-act="sub">افتح شاشة الاشتراك</button>' +
      '<span class="qp-prev-hint">مفيش خصم تلقائي من أي بطاقة، والاشتراك مش بيتجدد لوحده</span></div>' +
      '</div></div>';
  }

  function upgradeHtml(st) {
    var fam = !!(st && (st.family || st.plan === 'family'));
    return '<div class="panel">' +
      '<div class="panel-head"><h2>الترقية</h2><div class="spacer"></div><span class="chip">الدفع على المحفظة + مفتاح تفعيل</span></div>' +
      '<div class="qp-up">' +
      '<div class="qp-up-txt">' + (fam
        ? 'النسخة دي مفعّلة دايمًا، فمش محتاجة ترقية. الباقات اللي تحت للمرجع بس.'
        : 'الترقية بتفتح حدود أعلى على نفس بياناتك، ومفيش أي حاجة بتتمسح. الدفع يدوي على المحفظة من شاشة «الاشتراك»، وبعد التحويل بتاخد مفتاح تفعيل بيتحقق على السيرفر.') +
      '</div>' +
      '<button class="btn primary" type="button" data-plans-act="up">ترقية الباقة</button>' +
      '<button class="btn" type="button" data-plans-act="sub">شاشة الاشتراك</button>' +
      '</div>' +
      howToHtml() +
      '<div class="qp-tiers">' + TIERS.map(function (t) { return tierCard(t, st); }).join('') + '</div>' +
      '<div class="qp-foot">الحدود دي بتاعة كل باقة. فرع إضافي: ' + fx(BRANCH_PRICE) + ' ج / شهر لكل فرع زيادة. لو عندك مفتاح تفعيل، بيفعّل من شاشة الاشتراك على طول، وبياناتك بتفضل زي ما هي.</div>' +
      '</div>';
  }

  function fallbackHtml() {
    return '<div class="page-head"><div><h1>' + TITLE + '</h1>' +
      '<div class="desc">حالة الاشتراك مش متاحة على الجهاز ده دلوقتي.</div></div></div>' +
      '<div class="panel" style="padding:18px;font-size:13px;line-height:1.95;color:var(--text-2)">' +
      'الشاشة بتقرا حالة الاشتراك من التطبيق نفسه. جرّب تحديث الصفحة، ولو فضلت كده افتح شاشة «الاشتراك».' +
      '<div style="margin-top:12px"><button class="btn primary" type="button" data-plans-act="sub">افتح شاشة الاشتراك</button></div></div>';
  }

  function render() {
    syncNames();
    try { var c = document.getElementById('crumb'); if (c) c.innerHTML = '<span>قرار</span> / <b>' + TITLE + '</b>'; } catch (e) {}
    var st = subStatus();
    if (!st) return fallbackHtml();
    var u = usage();
    return '<div class="page-head"><div><h1>' + TITLE + '</h1>' +
      '<div class="desc">خطتك الحالية، حدود الاستخدام محسوبة من بياناتك، والترقية. الدفع على السيرفر — مفيش بوابة دفع جوه التطبيق.</div></div>' +
      '</div>' +
      heroHtml(st, limitsFor(st)) +
      limitsHtml(st, u) +
      upgradeHtml(st);
  }

  function wire() {
    if (wire.done) return;
    wire.done = true;
    document.addEventListener('click', function (ev) {
      var b = ev.target && ev.target.closest ? ev.target.closest('[data-plans-act]') : null;
      if (!b) return;
      ev.preventDefault();
      ev.stopPropagation();
      var act = b.getAttribute('data-plans-act');
      if (act === 'up') { try { window.QShell.go('subscription'); } catch (e) {} return; }
      if (act === 'sub') { try { window.QShell.go('subscription'); } catch (e) {} }
      if (act === 'pick') {
        var key = b.getAttribute('data-plan');
        var t = TIERS.filter(function (x) { return x.key === key; })[0];
        if (t) {
          window.QPlanPick = { key: t.key, name: t.name, price: t.price };
          toast('هتشترك في باقة ' + t.name + ' — ' + fx(t.price) + ' ج / شهر');
        }
        try { window.QShell.go('subscription'); } catch (e) {}
      }
    }, true);
  }

  function boot() {
    try { injectStyle(); } catch (e) {}
    wire();
    syncNames();
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, { label: TITLE, group: GROUP, icon: 'plan', render: render });
      }
    } catch (e) {}
  }

  /* واجهة للاختبار وللوحدات التانية: حدود الباقات واسم كل باقة من مكان واحد */
  window.QPlans = {
    route: ROUTE, TIERS: TIERS, render: render, usage: usage,
    limitsFor: limitsFor, planName: planName, syncNames: syncNames
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { boot(); setTimeout(syncNames, 600); });
  } else {
    boot();
    setTimeout(syncNames, 600);
  }
})();
