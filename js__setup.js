/* QARAR 2 — معالج إعداد المحل بعد تسجيل الدخول (خطوات، حفظ محلي، رجوع/تخطي) */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var s = String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x6F0); })
      .replace(/[,\u066C](?=\d{3}\b)/g, '').replace(/\u066B/g, '.').replace(/,/g, '.')
      .replace(/[^\d.\-]/g, ''); var n = parseFloat(s); return isFinite(n) ? n : 0; }
  var STEPS = [
    { t: 'بيانات المحل', d: 'الاسم والنشاط والمدينة' },
    { t: 'الأصناف', d: 'إدخال سريع أو رفع إكسل' },
    { t: 'الموردين', d: 'الاسم ومدة التوريد والرصيد' },
    { t: 'العملاء والديون', d: 'كل عميل وعليه كام' },
    { t: 'المصاريف الشهرية', d: 'إيجار ومرتبات وفواتير' },
    { t: 'تم', d: 'مراجعة وفتح الداشبورد' }
  ];
  var PROBLEMS = [
    ['طلب وتخطيط', [['forecast','التوقع بالعين أو إكسل'],['season','مواسم وعروض صعب تتخطط'],['orders','طلبات كتير بتتلخبط']]],
    ['مخزون وتوافر', [['stockout','أصناف بتخلص وبيع بيضيع'],['tied','مخزون زيادة وحابس كاش'],['expiry','صلاحية وهالك بياكلوا الربح']]],
    ['تشغيل وفلوس', [['supplier','موردين وتوريد بيتأخر'],['cash','سيولة وديون عملاء'],['staff','عمالة وجدولة مش مظبوطة']]]
  ];
  var SECTORS = [['shop','محل','بيع ومخزون وكاشير'],['factory','مصنع','خامات وإنتاج وجودة وشحن'],['warehouse','مخزن','استلام وتخزين وتجهيز'],['distribution','توزيع','طلبات ومسارات وتحصيل']];
  var SECTOR_STAGES = {
    shop: ['شراء', 'مخزون', 'بيع', 'تحصيل'],
    factory: ['خامات', 'إنتاج', 'جودة', 'شحن'],
    warehouse: ['استلام', 'تخزين', 'جرد', 'تجهيز'],
    distribution: ['طلبات', 'تجهيز', 'توصيل', 'تحصيل']
  };
  function sectorLabel(id){ var x=SECTORS.filter(function(y){return y[0]===id;})[0]; return x?x[1]:'محل'; }
  function problemLabel(id){ var f=''; PROBLEMS.forEach(function(g){ g[1].forEach(function(x){ if(x[0]===id) f=x[1]; }); }); return f || id; }
  /* القطاع والمشاكل مش تجميل: بيشتقوا هدف قرار الشراء وأوزانه والوحدات المقترحة،
     وبيتحفظوا في profile.setupPlan + إعدادات brain (goal/weights) عند الإنهاء. */
  var GOAL_LABELS = { profit: 'أعلى ربح', availability: 'توافر على الرف', liquidity: 'سيولة وكاش حر', balanced: 'متوازن' };
  var MODULE_LABELS = { forecast:'Q1 طلب وتوقع', purchasing:'Q2 شراء', suppliers:'Q3 موردين', customers:'Q4 عملاء وتحصيل',
    expenses:'Q5 مصاريف', inventory:'مخزون وتوافر', expiry:'صلاحية وهالك', cashbox:'خزنة وسيولة', staff:'عمالة وجدولة',
    pos:'كاشير وبيع', production:'إنتاج', quality:'جودة', materials:'خامات', receiving:'استلام', stocktake:'جرد',
    picking:'تجهيز طلبات', orders:'طلبات', routes:'مسارات توصيل', collection:'تحصيل' };
  var PROBLEM_PLAN = {
    forecast: { goal:'availability', w:{availability:15}, modules:['forecast'], why:'مشكلتك التوقع — وحدة الطلب والتوقع أولوية' },
    season:   { goal:'availability', w:{availability:15, profit:10}, modules:['forecast'], why:'المواسم محتاجة توقع وخطة طلب قبل الموسم' },
    orders:   { goal:'availability', w:{availability:10, energy:10}, modules:['orders','forecast'], why:'لخبطة الطلبات — تنظيم الطلبات والتوقع أولوية' },
    stockout: { goal:'availability', w:{availability:25}, modules:['inventory','forecast'], why:'النفاد بيضيّع بيع — التوافر ومخزون الأمان أولوية' },
    tied:     { goal:'liquidity', w:{liquidity:25, profit:10}, modules:['purchasing','inventory'], why:'مخزون حابس كاش — شراء أقل وسيولة حرة أولوية' },
    expiry:   { goal:'liquidity', w:{liquidity:15, profit:10}, modules:['expiry','purchasing'], why:'الهالك بياكل الربح — الصلاحية وشراء محسوب أولوية' },
    supplier: { goal:'availability', w:{availability:15, delivery:15}, modules:['suppliers','purchasing'], why:'تأخير التوريد — الموردين ونقطة إعادة الطلب أولوية' },
    cash:     { goal:'liquidity', w:{liquidity:30}, modules:['cashbox','customers'], why:'السيولة والديون — الخزنة والتحصيل أولوية' },
    staff:    { goal:'balanced', w:{energy:20, liquidity:5}, modules:['staff','expenses'], why:'العمالة والجدولة — وحدة العمالة والمصاريف أولوية' }
  };
  var SECTOR_MODULES = {
    shop: [['pos','قطاع محل: البيع والكاشير قلب الشغل'],['inventory','قطاع محل: توافر الرف'],['customers','قطاع محل: عملاء وتحصيل']],
    factory: [['materials','قطاع مصنع: الخامات قبل الإنتاج'],['production','قطاع مصنع: خطوط الإنتاج'],['quality','قطاع مصنع: الجودة قبل الشحن']],
    warehouse: [['receiving','قطاع مخزن: الاستلام والفحص'],['stocktake','قطاع مخزن: الجرد الدوري'],['picking','قطاع مخزن: تجهيز الطلبات']],
    distribution: [['orders','قطاع توزيع: الطلبات أولًا'],['routes','قطاع توزيع: مسارات التوصيل'],['collection','قطاع توزيع: التحصيل مع التسليم']]
  };
  function derivePlan(profile, ctx) {
    profile = profile || {}; ctx = ctx || {};
    var sector = SECTOR_STAGES[profile.sector] ? profile.sector : 'shop';
    var problems = (profile.problems || []).filter(function (id) { return !!PROBLEM_PLAN[id]; });
    var score = { profit: 0, availability: 0, liquidity: 0, balanced: 0 };
    var weights = { profit: 30, availability: 30, liquidity: 20, energy: 10, delivery: 10 };
    var mods = [], seen = {};
    function addMod(id, why) { if (seen[id]) return; seen[id] = 1; mods.push({ id: id, label: MODULE_LABELS[id] || id, why: why }); }
    problems.forEach(function (id) {
      var pp = PROBLEM_PLAN[id]; score[pp.goal]++;
      Object.keys(pp.w).forEach(function (k) { weights[k] = Math.max(0, Math.min(100, weights[k] + pp.w[k])); });
      pp.modules.forEach(function (m) { addMod(m, pp.why); });
    });
    (SECTOR_MODULES[sector] || []).forEach(function (m) { addMod(m[0], m[1]); });
    addMod('purchasing', 'قرار الشراء أساسي في كل قطاع'); addMod('expenses', 'المصاريف بتحدد صافي الربح الحقيقي');
    var goal = 'balanced', best = 0;
    ['availability', 'liquidity', 'profit'].forEach(function (g) { if (score[g] > best) { best = score[g]; goal = g; } });
    var readyBy = { forecast: ctx.items > 0, purchasing: ctx.items > 0, inventory: ctx.items > 0, expiry: ctx.items > 0,
      pos: ctx.items > 0, production: ctx.items > 0, quality: ctx.items > 0, materials: ctx.items > 0,
      receiving: ctx.items > 0, stocktake: ctx.items > 0, picking: ctx.items > 0, orders: ctx.items > 0, routes: ctx.items > 0,
      suppliers: ctx.suppliers > 0, customers: ctx.customers > 0, collection: ctx.customers > 0,
      expenses: ctx.expenses > 0, cashbox: ctx.cash > 0, staff: ctx.team > 0 };
    mods.forEach(function (m) { m.ready = !!readyBy[m.id]; });
    return { sector: sector, sectorLabel: sectorLabel(sector), stages: (SECTOR_STAGES[sector] || []).slice(),
      problems: problems, goal: goal, goalLabel: GOAL_LABELS[goal], goalSource: problems.length ? 'problems' : 'default',
      weights: weights, modules: mods };
  }
  function planCtx() {
    return { items: w.items.length, suppliers: w.suppliers.length, customers: w.customers.length,
      expenses: num(w.expenses.rent) + num(w.expenses.salary) + num(w.expenses.bills) + num(w.expenses.other),
      cash: num(w.cash && w.cash.value), team: 0 };
  }
  function cashSourceLabel(src) { return src === 'user' ? 'منك' : 'افتراضي قابل للتعديل'; }
  function sectorNoteText() {
    var sec = sectorLabel(w.profile && w.profile.sector);
    var act = String((w.profile && w.profile.activity) || '').trim();
    return act
      ? 'قطاع ' + sec + ' × نشاط ' + act + ': المراحل والوحدات المقترحة وهدف قرار الشراء هيتظبطوا على قطاع ' + sec + ' ومشاكلك، والأصناف والمصطلحات على نشاط ' + act + '.'
      : 'قطاع ' + sec + ' × النشاط: القطاع بيظبط المراحل والشاشات، واختار النشاط فوق عشان الأصناف والمصطلحات تبقى على شغلك.';
  }
  function sectorHtml() {
    var cur = (w.profile && w.profile.sector) || 'shop';
    var stages = SECTOR_STAGES[cur] || SECTOR_STAGES.shop;
    return '<div class="q-problems q-sectors"><div class="q-problems-head"><b>إنت قطاع إيه؟</b><span>اختيار واحد — النموذج والمراحل هيتظبطوا على قطاعك</span></div>' +
      '<div class="q-sector-grid" role="radiogroup" aria-label="قطاع الشغل">' +
      SECTORS.map(function (x) { var on = cur === x[0];
        return '<button type="button" role="radio" class="q-problem q-sector' + (on ? ' on' : '') + '" data-sector="' + x[0] + '" aria-checked="' + on + '"><span aria-hidden="true">' + (on ? '✓' : '') + '</span><b>' + x[1] + '</b><small>' + x[2] + '</small></button>';
      }).join('') + '</div>' +
      '<div class="q-sector-preview" aria-live="polite"><b>مراحل ' + sectorLabel(cur) + ':</b>' +
      stages.map(function (st) { return '<span class="q-sector-stage">' + esc(st) + '</span>'; }).join('<i aria-hidden="true">←</i>') +
      '</div><p class="q-sector-note" id="qSectorNote">' + esc(sectorNoteText()) + '</p></div>';
  }
  function problemsHtml() {
    var chosen = (w.profile && w.profile.problems) || [];
    return '<div class="q-problems"><div class="q-problems-head"><b>إيه اللي بيوجعك في الشغل؟</b><span>' + fmt(chosen.length) + ' مختارة — هنقترح الوحدات على أساسها</span></div>' +
      PROBLEMS.map(function (g) {
        return '<div class="q-problem-group"><small>' + esc(g[0]) + '</small><div>' + g[1].map(function (x) {
          var on = chosen.indexOf(x[0]) >= 0;
          return '<button type="button" class="q-problem' + (on ? ' on' : '') + '" data-problem="' + x[0] + '" aria-pressed="' + on + '"><span>' + (on ? '✓' : '+') + '</span>' + esc(x[1]) + '</button>';
        }).join('') + '</div></div>';
      }).join('') + '</div>';
  }
  var DRAFT = 'qarar2.setup.draft'; /* المفتاح العام القديم — ترحيل/تجاهل آمن بس، مبيتكتبش عليه لحساب معروف */
  var CASH_DEFAULT = 10000;
  var currentId = ''; /* هوية حساب المسودة الحالية — بتتثبت عند الفتح ومبتتغيرش وانت جوه المعالج */
  function freshW() { return { step: 0, profile: {}, items: [], suppliers: [], customers: [],
    expenses: { rent: '', salary: '', bills: '', other: '' },
    cash: { value: String(CASH_DEFAULT), source: 'default' } }; }
  var w = freshW();
  function rawId(sess) { var r = sess && (sess.email || sess.id || sess.userId); return r ? String(r).trim().toLowerCase() : ''; }
  function identity(sess) { return rawId(sess) || rawId(window.QAuth && window.QAuth.session()); }
  function draftKey(id) { return id ? DRAFT + '.' + id : DRAFT; } /* نفس صيغة مفتاح done: qarar2.setup.<email> */
  function key(s) { return 'qarar2.setup.' + (identity(s) || 'local'); }
  function brainSettings() { try { return (window.QStore && window.QStore.kv('brain')) || {}; } catch (e) { return {}; } }
  /* الكاش المحفوظ قبل كده: من البروفايل أو إعدادات brain. قيمة brain من غير علامة مصدر
     معناها اتكتبت من شاشة خطة الشراء (bmCash) = من المستخدم، مش افتراضي صامت. */
  function savedCash(D) {
    var pr = (D && D.profile) || {};
    if (num(pr.cashBudget) > 0) return { value: String(Math.round(num(pr.cashBudget))), source: pr.cashBudgetSource === 'default' ? 'default' : 'user' };
    var b = brainSettings();
    if (num(b.cashBudget) > 0) return { value: String(Math.round(num(b.cashBudget))), source: b.cashBudgetSource === 'default' ? 'default' : 'user' };
    return { value: String(CASH_DEFAULT), source: 'default' };
  }
  function normalizeW(o, D) {
    o = (o && typeof o === 'object') ? o : {};
    o.step = Math.max(0, Math.min(STEPS.length - 1, Number(o.step) || 0));
    o.profile = (o.profile && typeof o.profile === 'object') ? o.profile : {};
    ['items', 'suppliers', 'customers'].forEach(function (k) { if (!Array.isArray(o[k])) o[k] = []; });
    o.expenses = Object.assign({ rent: '', salary: '', bills: '', other: '' }, o.expenses || {});
    if (!o.cash || typeof o.cash !== 'object' || o.cash.value == null || o.cash.value === '') o.cash = savedCash(D);
    else o.cash = { value: String(o.cash.value), source: o.cash.source === 'user' ? 'user' : 'default' };
    return o;
  }
  /* إغلاق المعالج بـ✕ = «اتشاف» لهذا الحساب: ما يفتحش لوحده كل تحميل ويحجب
     إعادة فحص تعديل صنف. يفضل قابل للفتح يدويًا من الإعدادات (open ما بتفحصش needed). */
  function dismiss(sess) {
    try {
      var k = key(sess || {});
      if (localStorage.getItem(k) !== 'done') localStorage.setItem(k, 'seen');
    } catch (e) {}
  }
  function needed(s) {
    try { var seen = localStorage.getItem(key(s)); if (seen === 'done' || seen === 'seen') return false; } catch (e) {}
    /* حساب موجود عنده بيانات محل فعلًا = الإعداد اتعمل قبل كده، مانعيدوش عليه */
    try {
      var D = window.QD.load() || {};
      if ((D.items || []).length || (D.orders || []).length || (D.customers || []).length || (D.suppliers || []).length || (D.profile && (D.profile.shop || D.profile.activity))) {
        try { localStorage.setItem(key(s), 'done'); } catch (e2) {}
        return false;
      }
    } catch (e3) {}
    return true;
  }
  function readDraft(k) {
    try { var r = localStorage.getItem(k); if (!r) return null; var o = JSON.parse(r);
      return (o && typeof o === 'object' && typeof o.step === 'number') ? o : null; } catch (e) { return null; }
  }
  function loadDraft(sess) {
    currentId = rawId(sess) || identity(null);
    w = freshW(); /* تبديل حساب = حالة نضيفة، مفيش تسريب من حساب لحساب في الذاكرة */
    var D = null; try { D = window.QD.load(); } catch (e0) {}
    var mine = readDraft(draftKey(currentId));
    if (mine && (!mine._owner || mine._owner === currentId)) { w = normalizeW(mine, D); return; }
    if (currentId) {
      /* مسودة عامة قديمة من غير صاحب: مبتتسلّمش لحساب بالحظ (جهاز مشترك = بيانات غيرك).
         بتترحّل بس لو مختومة بنفس الحساب أو اسم محلها مطابق لمحل الحساب الحالي،
         وغير كده بتتساب مكانها سليمة لصاحبها ومبتتمسحش. */
      var legacy = readDraft(DRAFT);
      if (legacy) {
        var legacyShop = String((legacy.profile && legacy.profile.shop) || '').trim().replace(/\s+/g, ' ');
        var myShop = String((D && D.profile && D.profile.shop) || '').trim().replace(/\s+/g, ' ');
        if (legacy._owner === currentId || (legacyShop && myShop && legacyShop === myShop)) {
          w = normalizeW(legacy, D); saveDraft();
          try { localStorage.removeItem(DRAFT); } catch (e1) {}
          return;
        }
      }
    }
    // مفيش درافت للحساب ده: بنبدأ من بيانات المحل الموجودة عشان الملخص ما يطلعش أصفار وبيانات موجودة
    try {
      if (D && (D.profile && (D.profile.activity || D.profile.shop))) {
        w.profile = Object.assign({}, D.profile);
      }
      if (w.profile && !w.profile.shop) { try { var st = window.QShop && window.QShop.get(); if (st && st.name && st.name !== 'محل قرار') w.profile.shop = st.name; } catch (e4) {} }
      w.cash = savedCash(D);
      if (D && ((D.items || []).length || (D.customers || []).length || (D.suppliers || []).length)) {
        w = {
          step: 0,
          profile: Object.assign({}, D.profile || {}, w.profile.shop ? { shop: w.profile.shop } : {}),
          items: (D.items || []).map(function (i) { return { name: i.name, price: i.price, cost: i.cost, stock: i.stock, daily: i.daily || 0 }; }),
          suppliers: (D.suppliers || []).map(function (x) { return { name: x.name, lead: x.lead, balance: x.balance }; }),
          customers: (D.customers || []).map(function (c) { return { name: c.name, due: c.due }; }),
          expenses: {
            rent: String(((D.expenses || []).filter(function (x) { return x.name === 'إيجار'; })[0] || {}).amount || ''),
            salary: String(((D.expenses || []).filter(function (x) { return x.name === 'مرتبات'; })[0] || {}).amount || ''),
            bills: String(((D.expenses || []).filter(function (x) { return /كهربا/.test(x.name); })[0] || {}).amount || ''),
            other: String(((D.expenses || []).filter(function (x) { return /تانية/.test(x.name); })[0] || {}).amount || '')
          },
          cash: savedCash(D)
        };
      }
    } catch (e) {}
  }
  function saveDraft() {
    try { w._owner = currentId || ''; localStorage.setItem(draftKey(currentId), JSON.stringify(w)); } catch (e) {}
  }

  function progress() {
    var pct = Math.round(((w.step + 1) / STEPS.length) * 100);
    return '<div style="display:flex;align-items:center;gap:12px;margin:14px 0 4px">' +
      '<span class="mono" style="color:var(--gold)">خطوة ' + fmt(w.step + 1) + ' من ' + fmt(STEPS.length) + '</span>' +
      '<div style="flex:1;height:6px;background:var(--surface-2);border-radius:99px;overflow:hidden"><div style="height:100%;width:' + Math.min(100, pct) + '%;background:#E4572E"></div></div>' +
      '<span class="mono" style="color:var(--dim)">' + Math.min(100, pct) + '%</span></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">' + STEPS.map(function (s, i) {
        return '<span class="chip' + (i === w.step ? ' gold' : '') + '" style="opacity:' + (i <= w.step ? 1 : .45) + '">' + fmt(i + 1) + '. ' + esc(s.t) + '</span>';
      }).join('') + '</div>';
  }

  function field(id, label, val, type, hint) {
    return '<label style="display:block;margin-bottom:12px"><div style="font-size:12px;color:var(--muted);margin-bottom:5px">' + esc(label) + '</div>' +
      '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '"' + (type === 'number' ? ' inputmode="decimal" min="0" step="any"' : '') + (type === 'tel' ? ' inputmode="tel" autocomplete="tel"' : '') +
      ' style="width:100%;height:48px;min-height:48px;box-sizing:border-box;background:#fff;border:1.5px solid #8A97A9;border-radius:12px;padding:10px 12px;color:var(--dq-ink,#12233F);font:inherit;font-size:16px">' +
      (hint ? '<div style="font-size:11px;color:var(--dim);margin-top:4px">' + esc(hint) + '</div>' : '') + '</label>';
  }

  function stepBody() {
    if (w.step === 0) {
      return '<h2 style="margin:0 0 4px;font-size:21px">بيانات المحل والنشاط</h2>' +
        '<div style="color:var(--muted);font-size:12.5px;margin-bottom:14px">بندخلها مرة واحدة، وكل الأرقام بعد كده بتتحسب منها.</div>' +
        field('sShop', 'اسم المحل', w.profile.shop) +
        '<div style="margin-bottom:12px">' +
        '<input type="hidden" id="sAct" value="' + esc(w.profile.activity || '') + '">' +
        (w.profile.activity
          ? '<div style="font-size:13px;color:var(--muted)">نوع النشاط: <span class="chip gold">' + esc(w.profile.activity) + '</span> <span style="font-size:11.5px">(اخترته عند إنشاء الحساب — تقدر تغيّره بعدين من الإعدادات)</span></div>'
          : (window.QVerticals && window.QVerticals.chooseHtml ? window.QVerticals.chooseHtml('') :
            '<select id="sAct2" style="width:100%"><option>بقالة</option><option>نشاط تاني</option></select>')) +
        '</div>' +
        sectorHtml() +
        problemsHtml() +
        field('sCity', 'المدينة / المنطقة', w.profile.city) +
        field('sPhone', 'تليفون المحل (اختياري)', w.profile.phone, 'tel');
    }
    if (w.step === 1) {
      var totalCost = w.items.reduce(function (a, i) { return a + i.stock * i.cost; }, 0);
      var avgMargin = w.items.length ? Math.round(w.items.reduce(function (a, i) { return a + (i.price > 0 ? (i.price - i.cost) / i.price : 0); }, 0) / w.items.length * 1000) / 10 : 0;
      return '<h2 style="margin:0 0 4px;font-size:21px">الأصناف</h2>' +
        '<div style="color:var(--muted);font-size:12.5px;margin-bottom:14px">اكتب صنف صنف، أو ارفع ملف إكسل/CSV بأعمدة: الصنف، سعر البيع، التكلفة، الكمية.</div>' +
        '<div class="setup-form setup-item-form">' +
        '<label class="setup-field setup-field-name" for="qName"><span>اسم الصنف</span><input id="qName" type="text" autocomplete="off"></label>' +
        '<label class="setup-field" for="qPrice"><span>سعر البيع</span><input id="qPrice" type="number" inputmode="decimal" min="0" step="any"></label>' +
        '<label class="setup-field" for="qCost"><span>التكلفة</span><input id="qCost" type="number" inputmode="decimal" min="0" step="any"></label>' +
        '<label class="setup-field" for="qStock"><span>الكمية</span><input id="qStock" type="number" inputmode="decimal" min="0" step="any"></label>' +
        '<label class="setup-field" for="qDaily"><span>بيع/يوم</span><input id="qDaily" type="number" inputmode="decimal" min="0" step="any"></label>' +
        '<button type="button" class="btn primary setup-add" id="qAdd">أضف الصنف</button></div>' +
        '<div id="sMsg" class="setup-error" role="alert" aria-live="polite"></div>' +
        '<div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">' +
        (window.QCatalog && QCatalog.has((w.profile && w.profile.activity) || '') ? '<button class="btn primary" id="sCat">افتح كتالوج ' + esc(w.profile.activity) + ' (' + fmt(QCatalog.count(w.profile.activity)) + ' صنف)</button>' : '') +
        '<input type="file" id="sFile" accept=".xlsx,.xls,.csv" style="display:none">' +
        '<button class="btn" id="sUpload">ارفع إكسل / CSV</button>' +
        '<span id="sFileState" style="font-size:11.5px;color:var(--dim)">مفيش ملف مرفوع.</span></div>' +
        (w.items.length ? '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>الأصناف اللي دخلتها</h2><div class="spacer"></div><span class="chip">' + fmt(w.items.length) + ' صنف</span></div>' +
          '<div style="max-height:340px;overflow:auto"><table class="tbl"><thead><tr><th>الصنف</th><th>بيع</th><th>تكلفة</th><th>الكمية</th><th>بيع/يوم</th><th></th></tr></thead><tbody>' +
          w.items.map(function (it, i) {
            return '<tr><td>' + esc(it.name) + '</td><td>' + money(it.price) + '</td><td>' + money(it.cost) + '</td><td>' + fmt(it.stock) + '</td><td>' + fmt(it.daily) + '</td>' +
              '<td><button class="btn ghost" data-del="' + i + '" style="padding:3px 8px;font-size:11px">حذف</button></td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<div class="telemetry" style="max-width:none;border-top:1px solid var(--line)"><div class="row"><span>قيمة المخزون بالتكلفة</span><b>' + money(totalCost) + '</b></div>' +
          '<div class="row"><span>متوسط الهامش</span><b>' + avgMargin + '%</b></div></div></div>'
          : '<div style="margin-top:12px;color:var(--text-2);font-size:13px;line-height:1.8">لسه مفيش أصناف. تقدر تكمل دلوقتي وتضيف أول صنف بعدين من شاشة المخزون — مش هنخترع بيانات مكانك.</div>');
    }
    if (w.step === 2) {
      return '<h2 style="margin:0 0 4px;font-size:21px">الموردين</h2>' +
        '<div style="color:var(--muted);font-size:12.5px;margin-bottom:14px">مدة التوريد بتحدد نقطة إعادة الطلب في خطة الشهر.</div>' +
        '<div class="setup-form setup-supplier-form">' +
        '<label class="setup-field setup-field-name" for="pName"><span>اسم المورد</span><input id="pName" type="text" autocomplete="off"></label>' +
        '<label class="setup-field" for="pLead"><span>مدة التوريد (يوم)</span><input id="pLead" type="number" inputmode="numeric" min="1" step="1"></label>' +
        '<label class="setup-field" for="pBal"><span>الرصيد عليه</span><input id="pBal" type="number" inputmode="decimal" min="0" step="any"></label>' +
        '<button type="button" class="btn primary setup-add" id="pAdd">أضف المورد</button></div>' +
        (w.suppliers.length ? '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>الموردين</h2><div class="spacer"></div><span class="chip">' + fmt(w.suppliers.length) + ' مورد</span></div>' +
          '<table class="tbl"><thead><tr><th>المورد</th><th>مدة التوريد</th><th>الرصيد</th><th></th></tr></thead><tbody>' +
          w.suppliers.map(function (s, i) { return '<tr><td>' + esc(s.name) + '</td><td>' + fmt(s.lead) + ' يوم</td><td>' + money(s.balance) + '</td><td><button class="btn ghost" data-dels="' + i + '" style="padding:3px 8px;font-size:11px">حذف</button></td></tr>'; }).join('') +
          '</tbody></table></div>' : '');
    }
    if (w.step === 3) {
      return '<h2 style="margin:0 0 4px;font-size:21px">العملاء والديون</h2>' +
        '<div style="color:var(--muted);font-size:12.5px;margin-bottom:14px">الديون دي اللي هتظهر في الموجز الصباحي كتحصيل.</div>' +
        '<div class="setup-form setup-customer-form">' +
        '<label class="setup-field setup-field-name" for="cName"><span>اسم العميل</span><input id="cName" type="text" autocomplete="off"></label>' +
        '<label class="setup-field setup-field-wide" for="cDue"><span>عليه كام</span><input id="cDue" type="number" inputmode="decimal" min="0" step="any"></label>' +
        '<button type="button" class="btn primary setup-add" id="cAdd">أضف العميل</button></div>' +
        (w.customers.length ? '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>العملاء</h2><div class="spacer"></div><span class="chip">إجمالي الديون ' + money(w.customers.reduce(function (a, c) { return a + c.due; }, 0)) + '</span></div>' +
          '<table class="tbl"><thead><tr><th>العميل</th><th>عليه</th><th></th></tr></thead><tbody>' +
          w.customers.map(function (c, i) { return '<tr><td>' + esc(c.name) + '</td><td>' + money(c.due) + '</td><td><button class="btn ghost" data-delc="' + i + '" style="padding:3px 8px;font-size:11px">حذف</button></td></tr>'; }).join('') +
          '</tbody></table></div>' : '');
    }
    if (w.step === 4) {
      var e = w.expenses, tot = num(e.rent) + num(e.salary) + num(e.bills) + num(e.other);
      return '<h2 style="margin:0 0 4px;font-size:21px">المصاريف الشهرية</h2>' +
        '<div style="color:var(--muted);font-size:12.5px;margin-bottom:14px">بتتخصم من هامش الشهر عشان تعرف صافي الربح الحقيقي.</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
        field('eRent', 'إيجار', e.rent, 'number') + field('eSalary', 'مرتبات', e.salary, 'number') +
        field('eBills', 'كهربا / ميه / نت', e.bills, 'number') + field('eOther', 'مصاريف تانية', e.other, 'number') + '</div>' +
        field('sCash', 'كاش متاح للشراء (ج) — بيقيّد خطة الشراء', w.cash.value, 'number',
          w.cash.source === 'user' ? 'ده الرقم اللي كتبته بنفسك، وهيتسجل بمصدره «منك».'
            : 'الرقم ده افتراضي (' + fmt(CASH_DEFAULT) + ' ج) قابل للتعديل — مش كاشك الفعلي إلا لو أكدته. غيّره لكاشك الحقيقي، ولو سبته هيتسجل بمصدره «افتراضي» مش كأنه منك.') +
        '<div style="display:flex;gap:8px;align-items:center;margin:-4px 0 12px;flex-wrap:wrap">' +
        '<span class="chip' + (w.cash.source === 'user' ? ' gold' : '') + '" id="sCashSrc">مصدر الكاش: ' + cashSourceLabel(w.cash.source) + '</span>' +
        (w.cash.source === 'user' ? '<button type="button" class="btn ghost" id="sCashDefault" style="padding:4px 10px;font-size:11.5px">ارجع للافتراضي ' + fmt(CASH_DEFAULT) + ' ج</button>' : '') +
        '</div>' +
        '<div class="panel"><div class="telemetry" style="max-width:none;border:0"><div class="row"><span>إجمالي المصاريف الشهرية</span><b id="eTot">' + money(tot) + '</b></div></div></div>';
    }
    var items = w.items, costVal = items.reduce(function (a, i) { return a + i.stock * i.cost; }, 0);
    var dueTot = w.customers.reduce(function (a, c) { return a + c.due; }, 0);
    var exp = num(w.expenses.rent) + num(w.expenses.salary) + num(w.expenses.bills) + num(w.expenses.other);
    return '<h2 style="margin:0 0 4px;font-size:21px">كل حاجة جاهزة</h2>' +
      '<div style="color:var(--muted);font-size:12.5px;margin-bottom:14px">دي خلاصة اللي دخلته — محفوظة على الجهاز، والمزامنة بين الأجهزة اختيارية من الإعدادات بعدين.</div>' +
      '<div class="kpis">' +
      '<div class="kpi"><div class="k"><span class="mono">أصناف</span></div><div class="v num">' + fmt(items.length) + '</div><div class="d">' + (items.length ? 'قيمة مخزون ' + money(costVal) : 'أول خطوة بعد الفتح: ضيف صنف') + '</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">موردين</span></div><div class="v num">' + fmt(w.suppliers.length) + '</div><div class="d">' + (w.suppliers.length ? 'أقصر مدة توريد ' + Math.min.apply(null, w.suppliers.map(function (s) { return s.lead; })) + ' يوم' : 'لسه مفيش') + '</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">ديون عليك تحصيلها</span></div><div class="v num">' + money(dueTot) + '</div><div class="d">من ' + fmt(w.customers.length) + ' عميل</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">مصاريف شهرية</span></div><div class="v num">' + money(exp) + '</div><div class="d">إيجار ومرتبات وفواتير</div></div>' +
      '</div>' +
      (function () { var plan = derivePlan(w.profile, planCtx());
        return '<div class="q-final-problems"><b>قطاع ' + esc(plan.sectorLabel) + ':</b> ' + plan.stages.map(esc).join(' ← ') +
        '<br><b>المشاكل اللي اخترتها:</b> ' + (plan.problems.length ? plan.problems.map(function (id) { return esc(problemLabel(id)); }).join(' · ') : 'لسه مخترتش — تقدر ترجع لخطوة بيانات المحل وتختار.') +
        '<br><b>هدف قرار الشراء:</b> ' + esc(plan.goalLabel) + (plan.goalSource === 'problems' ? ' (مشتق من مشاكلك)' : ' (افتراضي — اختار مشاكل عشان يتظبط عليك)') +
        ' · أوزان: ربح ' + fmt(plan.weights.profit) + ' · توافر ' + fmt(plan.weights.availability) + ' · سيولة ' + fmt(plan.weights.liquidity) +
        '<br><b>وحدات مقترحة:</b> ' + plan.modules.map(function (m) { return esc(m.label) + (m.ready ? ' ✓' : ' (ناقص بيانات)'); }).join(' · ') +
        '<br><b>كاش الشراء:</b> ' + money(num(w.cash.value)) + ' — مصدره: ' + cashSourceLabel(w.cash.source) + (w.cash.source === 'default' ? '، عدّله من خطوة المصاريف لو مش كاشك الفعلي' : '') + '</div>'; })() +
      '<div style="margin-top:14px;font-size:12px;color:var(--dim)">تقدر ترجع لأي خطوة من فوق، أو تعدّل أي وقت من الإعدادات.</div>';
  }


  function summaryHtml() {
    var stockVal = w.items.reduce(function (a, i) { return a + num(i.stock) * num(i.cost); }, 0);
    var due = w.customers.reduce(function (a, c) { return a + num(c.due); }, 0);
    var exp = num(w.expenses.rent) + num(w.expenses.salary) + num(w.expenses.bills) + num(w.expenses.other);
    var plan = derivePlan(w.profile, planCtx());
    var shown = plan.modules.slice(0, 6), rest = plan.modules.length - shown.length;
    return '<div class="q-setup-summary" id="sLiveSummary">' +
      '<div><small>الكيان</small><b>' + esc((w.profile && w.profile.shop) || 'محلك') + '</b><em>' + esc(plan.sectorLabel) + ' · ' + esc((w.profile && w.profile.activity) || 'اختار النشاط') + ' · هدف: ' + esc(plan.goalLabel) + (plan.goalSource === 'default' ? ' (افتراضي)' : '') + '</em></div>' +
      '<div><small>أصناف</small><b>' + fmt(w.items.length) + '</b><em>مخزون ' + money(stockVal) + ' · مراحل: ' + plan.stages.map(esc).join(' ← ') + '</em></div>' +
      '<div><small>موردين / عملاء</small><b>' + fmt(w.suppliers.length) + ' / ' + fmt(w.customers.length) + '</b><em>ديون ' + money(due) + ' · ' + fmt(plan.problems.length) + ' مشكلة مختارة</em></div>' +
      '<div><small>مصاريف شهرية</small><b>' + money(exp) + '</b><em>كاش شراء ' + money(num(w.cash.value)) + ' (' + cashSourceLabel(w.cash.source) + ') · وحدات: ' +
      shown.map(function (m) { return '<span class="' + (m.ready ? 'on' : '') + '" title="' + esc(m.why) + '">' + esc(m.label) + '</span>'; }).join(' ') +
      (rest > 0 ? ' <span>+' + fmt(rest) + '</span>' : '') + '</em></div></div>';
  }

  function render() {
    var host = $('setupHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'setupHost';
      document.body.appendChild(host);
    }
    host.style.cssText = 'position:fixed;inset:0;z-index:120;background:#070B11;overflow:hidden;padding:18px 16px 0;display:flex;flex-direction:column';
    var last = w.step === STEPS.length - 1;
    host.innerHTML = '<div style="max-width:980px;margin:0 auto;width:100%;display:flex;flex-direction:column;flex:1 1 auto;min-height:0">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;flex:0 0 auto">' +
      '<div style="width:34px;height:34px;border-radius:9px;background:#C7431F;display:grid;place-items:center;color:#fff;font-weight:700">ق</div>' +
      '<div><div style="font-weight:700">إعداد المحل</div><div style="font-size:11.5px;color:var(--dim)">خطوة واحدة كل مرة — وتقدر تتخطى أي حاجة</div></div>' +
      '<div style="margin-right:auto;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="chip">حفظ على الجهاز</span><span class="chip gold">مزامنة اختيارية</span>' +
      '<button class="btn" id="sClose" title="اقفل الإعداد وافتح الداشبورد" aria-label="اقفل الإعداد" style="height:44px;width:44px;min-width:44px;padding:0;font-size:16px;line-height:1">✕</button></div></div>' +
      '<div style="flex:0 0 auto">' + progress() + '</div>' +
      '<div class="setup-scroll" style="flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding-bottom:8px">' +
      summaryHtml() + '<div class="panel"><div style="padding:18px">' + stepBody() + '</div></div></div>' +
      '<div id="sStepMsg" class="setup-error" role="alert" aria-live="polite"></div>' +
      '<div class="setup-actions" style="display:flex;gap:8px;align-items:center;flex:0 0 auto;padding:8px 0 14px;border-top:1px solid rgba(255,255,255,.08);background:#070B11">' +
      '<button class="btn" id="sBack"' + (w.step === 0 ? ' disabled' : '') + '>رجوع</button>' +
      (last ? '<button class="btn primary" id="sDone">افتح الداشبورد</button>' : '<button class="btn" id="sSkip">تخطي</button><button class="btn primary" id="sNext">التالي</button>') +
      '<span style="margin-right:auto;font-size:11.5px;color:var(--dim)">' + esc(STEPS[w.step].d) + '</span>' +
      '</div></div>';
    bind();
  }

  function collect() {
    if (w.step === 0) {
      w.profile = Object.assign({}, w.profile, { shop: ($('sShop') || {}).value || '', activity: ($('sAct') || {}).value || (w.profile && w.profile.activity) || '', city: ($('sCity') || {}).value || '', phone: ($('sPhone') || {}).value || '' });
    }
    if (w.step === 4) {
      w.expenses = { rent: ($('eRent') || {}).value || '', salary: ($('eSalary') || {}).value || '', bills: ($('eBills') || {}).value || '', other: ($('eOther') || {}).value || '' };
      if ($('sCash')) w.cash = { value: $('sCash').value, source: (w.cash && w.cash.source) || 'default' };
    }
    saveDraft();
  }

  function bind() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-sector]'), function (b) {
      b.onclick = function () {
        collect(); w.profile.sector = b.getAttribute('data-sector'); saveDraft();
        var sc = document.querySelector('#setupHost .setup-scroll'), top = sc ? sc.scrollTop : 0;
        render();
        var sc2 = document.querySelector('#setupHost .setup-scroll'); if (sc2) sc2.scrollTop = top;
        var sel = document.querySelector('[data-sector="' + w.profile.sector + '"]');
        if (sel) sel.focus({ preventScroll: true });
      };
      b.onkeydown = function (ev) {
        if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(ev.key) < 0) return;
        ev.preventDefault();
        var all = Array.prototype.slice.call(document.querySelectorAll('[data-sector]'));
        var dir = (ev.key === 'ArrowLeft' || ev.key === 'ArrowDown') ? 1 : -1; /* RTL: الشمال = اللي بعده */
        var nxt = all[(all.indexOf(b) + dir + all.length) % all.length];
        if (nxt) nxt.click();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-problem]'), function (b) {
      b.onclick = function () {
        collect();
        var list = (w.profile.problems || []).slice(), id = b.getAttribute('data-problem'), i = list.indexOf(id);
        if (i >= 0) list.splice(i, 1); else list.push(id);
        w.profile.problems = list; saveDraft(); render();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('#setupHost input, #setupHost select'), function (el) {
      el.addEventListener('input', function () { collect(); var h = $('sLiveSummary'); if (h) h.outerHTML = summaryHtml(); });
    });
    var sc = $('sCat');
    if (sc) sc.onclick = function () {
      var act = (w.profile && w.profile.activity) || '';
      if (!window.QCatalog || !QCatalog.has(act)) return;
      QCatalog.open(act, function (picked) {
        var n = 0;
        picked.forEach(function (x) {
          if (w.items.some(function (i) { return i.name === x.n; })) return;
          w.items.push({ name: x.n, price: x.p, cost: x.co, stock: 0, daily: 0, unit: x.u, cat: x.c });
          n++;
        });
        saveDraft();
        render();
        try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتضاف ' + fmt(n) + ' صنف للخطوة'); } catch (e) {}
      });
    };
    if (window.QVerticals && window.QVerticals.bindChoose) {
      window.QVerticals.bindChoose(function (d) {
        var a = $('sAct'); if (a) a.value = d.name;
        w.profile.activity = d.name;
        w.profile.typeId = d.id || '';
        saveDraft();
        var note = $('qSectorNote'); if (note) note.textContent = sectorNoteText();
      });
    }
    function stepMsg(t, focusId) {
      var m = $('sStepMsg') || $('sMsg'); if (m) m.textContent = t || '';
      if (focusId && $(focusId)) $(focusId).focus();
      return !t;
    }
    var cashEl = $('sCash');
    if (cashEl) cashEl.addEventListener('input', function () {
      /* أي كتابة بإيد المستخدم = الرقم بقى منه، حتى لو كتب نفس الافتراضي */
      w.cash = { value: cashEl.value, source: 'user' }; saveDraft();
      var chip = $('sCashSrc'); if (chip) { chip.textContent = 'مصدر الكاش: ' + cashSourceLabel('user'); chip.className = 'chip gold'; }
      var h = $('sLiveSummary'); if (h) h.outerHTML = summaryHtml();
    });
    var cashDef = $('sCashDefault');
    if (cashDef) cashDef.onclick = function () {
      w.cash = { value: String(CASH_DEFAULT), source: 'default' }; saveDraft(); render();
    };
    function cashOk() { return num(w.cash && w.cash.value) > 0; }
    function validStep() {
      collect();
      if (w.step === 4 && !cashOk()) return stepMsg('اكتب الكاش المتاح للشراء، أو اكتب ' + fmt(CASH_DEFAULT) + ' لو عايز الافتراضي — مش هنخترع رقم مكانك.', 'sCash');
      if (w.step === 0) {
        if (!String(w.profile.shop || '').trim()) return stepMsg('اكتب اسم المحل عشان يظهر على الفواتير والإيصالات.', 'sShop');
        if (!String(w.profile.activity || '').trim()) return stepMsg('اختار نوع النشاط عشان الشاشات تبقى مناسبة لشغلك.', 'tcSearch');
      }
      return stepMsg('');
    }
    var closeBtn = $('sClose');
    /* ✕ = حفظ مسودة وإغلاق فقط — عمره ما يحفظ نهائي ولا يمسح بيانات قائمة */
    if (closeBtn) closeBtn.onclick = function () { collect(); saveDraft(); dismiss(currentId ? { email: currentId } : null); close(); };
    var next = $('sNext'), back = $('sBack'), skip = $('sSkip'), done = $('sDone');
    if (next) next.onclick = function () { if (!validStep()) return; w.step = Math.min(STEPS.length - 1, w.step + 1); saveDraft(); render(); };
    if (skip) skip.onclick = function () { collect(); /* تخطي يعني تخطي: لا حجب باسم المحل هنا؛ الإنهاء النهائي وحده يطلب الاسم/الكاش برسالة واضحة */ w.step = Math.min(STEPS.length - 1, w.step + 1); saveDraft(); render(); };
    if (back) back.onclick = function () { collect(); w.step = Math.max(0, w.step - 1); saveDraft(); render(); };
    if (done) done.onclick = function () { collect();
      if (!String(w.profile.shop || '').trim()) { w.step = 0; render(); var m=$('sStepMsg'); if(m)m.textContent='اكتب اسم المحل الأول عشان يظهر على الفواتير.'; var f=$('sShop'); if(f)f.focus(); return; }
      if (!cashOk()) { w.step = 4; render(); var m2=$('sStepMsg'); if(m2)m2.textContent='اكتب الكاش المتاح للشراء، أو اكتب ' + fmt(CASH_DEFAULT) + ' لو عايز الافتراضي المعلّم — مش هنخترع رقم مكانك.'; var f2=$('sCash'); if(f2)f2.focus(); return; }
      finish(); };

    ['eRent', 'eSalary', 'eBills', 'eOther'].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.addEventListener('input', function () {
        var t = num(($('eRent') || {}).value) + num(($('eSalary') || {}).value) + num(($('eBills') || {}).value) + num(($('eOther') || {}).value);
        var host = $('eTot'); if (host) host.textContent = money(t);
      });
    });
    var qAdd = $('qAdd');
    if (qAdd) qAdd.onclick = function () {
      var name = ($('qName').value || '').trim();
      if (!name) { var m1=$('sMsg'); if(m1)m1.textContent='اكتب اسم الصنف الأول.'; $('qName').focus(); return; }
      if (!(num($('qPrice').value) > 0) && !(num($('qCost').value) > 0)) { var m2=$('sMsg'); if(m2)m2.textContent='اكتب سعر البيع أو التكلفة عشان الحسابات تبقى صح.'; $('qPrice').focus(); return; }
      var price = num($('qPrice').value), cost = num($('qCost').value);
      w.items.push({ name: name, price: price || Math.round(cost * 1.25), cost: cost || Math.round((price || 10) / 1.25), stock: num($('qStock').value), daily: num($('qDaily').value) });
      saveDraft(); render();
    };
    var up = $('sUpload'), file = $('sFile');
    if (up && file) {
      up.onclick = function () { file.click(); };
      file.onchange = function () {
        var f = file.files && file.files[0]; if (!f) return;
        if (!window.QPlan || !window.QPlan.parseFile) { $('sFileState').textContent = 'مكتبة القراءة مش محمّلة.'; return; }
        $('sFileState').textContent = 'بيقرا ' + f.name + '…';
        window.QPlan.parseFile(f).then(function (t) {
          if (!t || !t.rows || !t.rows.length) { $('sFileState').textContent = 'الملف مفيهوش صفوف واضحة. اتأكد من الأعمدة.'; return; }
          t.rows.forEach(function (r) {
            var daily = r.sold > 0 ? Math.round((r.sold / 30) * 10) / 10 : 0;
            w.items.push({ name: r.name, price: r.price, cost: r.cost, stock: r.stock, daily: daily });
          });
          $('sFileState').textContent = 'اتقرأ ' + f.name + ' — ' + fmt(t.rows.length) + ' صنف.';
          saveDraft(); render();
        }).catch(function (e) { $('sFileState').textContent = e.message || 'الملف مش مقروء.'; });
      };
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () { w.items.splice(Number(b.getAttribute('data-del')), 1); saveDraft(); render(); };
    });
    var pAdd = $('pAdd');
    if (pAdd) pAdd.onclick = function () {
      var n = ($('pName').value || '').trim(); if (!n) { var mp=$('sStepMsg'); if(mp)mp.textContent='اكتب اسم المورد الأول.'; $('pName').focus(); return; }
      w.suppliers.push({ name: n, lead: Math.max(1, num($('pLead').value) || 7), balance: num($('pBal').value) });
      saveDraft(); render();
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-dels]'), function (b) {
      b.onclick = function () { w.suppliers.splice(Number(b.getAttribute('data-dels')), 1); saveDraft(); render(); };
    });
    var cAdd = $('cAdd');
    if (cAdd) cAdd.onclick = function () {
      var n = ($('cName').value || '').trim(); if (!n) { var mc=$('sStepMsg'); if(mc)mc.textContent='اكتب اسم العميل الأول.'; $('cName').focus(); return; }
      w.customers.push({ name: n, due: num($('cDue').value) });
      saveDraft(); render();
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-delc]'), function (b) {
      b.onclick = function () { w.customers.splice(Number(b.getAttribute('data-delc')), 1); saveDraft(); render(); };
    });
  }

  function finish(sess) {
    var D = window.QD.load();
    /* إعادة فتح المعالج على بيانات قائمة = تعديل ودمج، مش استبدال ومسح.
       الاستبدال الكامل للبيانات التجريبية/أول إعداد بس. */
    var firstSetup = D.demo === true || !(D.profile && D.profile.shop) || !(D.items && D.items.length);
    var finId = rawId(sess) || currentId || identity(null);
    /* القطاع/المشاكل اتغيروا عن المحفوظ؟ بس ساعتها نكتب الهدف/الأوزان في إعدادات brain —
       إعادة فتح من غير تغيير مبتدوسش على تظبيط المستخدم عمله بنفسه في خطة الشراء. */
    var prevProfile = D.profile || {};
    var normProblems = function (x) { return (x || []).filter(function (id) { return !!PROBLEM_PLAN[id]; }).slice().sort().join(','); };
    var planChanged = (prevProfile.sector || 'shop') !== ((w.profile && w.profile.sector) || 'shop') ||
      normProblems(prevProfile.problems) !== normProblems(w.profile && w.profile.problems);
    var plan = derivePlan(w.profile, planCtx());
    /* كاش افتراضي في المعالج مينزّلش كاش حقيقي المستخدم كتبه قبل كده */
    var priorCash = savedCash(D);
    var effCash = (w.cash.source === 'default' && priorCash.source === 'user' && !D.demo)
      ? priorCash : { value: String(Math.round(num(w.cash.value))), source: w.cash.source === 'user' ? 'user' : 'default' };
    if (w.profile && (w.profile.shop || w.profile.activity)) D.profile = Object.assign({}, D.profile || {}, w.profile);
    D.profile = D.profile || {};
    D.profile.sector = plan.sector; D.profile.problems = plan.problems;
    D.profile.cashBudget = num(effCash.value); D.profile.cashBudgetSource = effCash.source;
    D.profile.cashBudgetAt = new Date().toISOString();
    D.profile.setupPlan = { version: 1, sector: plan.sector, stages: plan.stages, problems: plan.problems,
      goal: plan.goal, goalLabel: plan.goalLabel, goalSource: plan.goalSource, weights: plan.weights,
      modules: plan.modules.map(function (m) { return { id: m.id, label: m.label, why: m.why, ready: m.ready }; }),
      cashBudget: num(effCash.value), cashBudgetSource: effCash.source, derivedAt: new Date().toISOString() };
    function normName(x) { return String(x || '').trim().replace(/\s+/g, ' '); }
    if (w.items.length) {
      if (firstSetup) {
        D.items = w.items.map(function (it, i) {
          var daily = it.daily > 0 ? it.daily : 0;
          return {
            id: it.id || ('IT-' + (9001 + i)), sku: it.sku || it.id || ('IT-' + (9001 + i)), name: it.name,
            cat: it.cat || 'مُدخل يدوي', cost: it.cost, price: it.price,
            stock: it.stock, daily: daily, lead: it.lead > 0 ? it.lead : 7,
            supplier: it.supplier || (w.suppliers[0] && w.suppliers[0].name) || 'مورد المحل',
            days: daily > 0 ? Math.round((it.stock / daily) * 10) / 10 : 999
          };
        });
        D.orders = [];
      } else {
        var byName = {}; (D.items || []).forEach(function (it) { byName[normName(it.name)] = it; });
        var usedIds = {}; (D.items || []).forEach(function (it) { usedIds[it.id] = 1; });
        w.items.forEach(function (it, i) {
          var ex = byName[normName(it.name)];
          if (ex) { /* حدّث المعروض بس، وحافظ على id/باركود/صلاحية/وحدة/مورد */
            if (it.cost > 0) ex.cost = it.cost;
            if (it.price > 0) ex.price = it.price;
            if (it.stock != null && it.stock !== '') ex.stock = it.stock;
            if (it.daily > 0) ex.daily = it.daily;
          } else {
            var nid = 'IT-' + (9001 + i); while (usedIds[nid]) nid += 'x'; usedIds[nid] = 1;
            D.items.push({ id: nid, sku: nid, name: it.name, cat: it.cat || 'مُدخل يدوي', cost: it.cost, price: it.price,
              stock: it.stock, daily: it.daily > 0 ? it.daily : 0, lead: it.lead > 0 ? it.lead : 7,
              supplier: it.supplier || (w.suppliers[0] && w.suppliers[0].name) || 'مورد المحل', days: 999 });
          }
        });
      }
    }
    if (w.suppliers.length) {
      if (firstSetup) {
        D.suppliers = w.suppliers.map(function (sp, i) { return { id: 'SP-' + (901 + i), name: sp.name, items: 0, lead: sp.lead, otif: 0, balance: sp.balance, rating: 0 }; });
      } else {
        var supBy = {}; (D.suppliers || []).forEach(function (sp) { supBy[normName(sp.name)] = sp; });
        w.suppliers.forEach(function (sp, i) {
          var ex = supBy[normName(sp.name)];
          if (ex) { if (sp.lead > 0) ex.lead = sp.lead; if (sp.balance) ex.balance = sp.balance; }
          else D.suppliers.push({ id: 'SP-' + (901 + i) + '-' + Date.now().toString(36), name: sp.name, items: 0, lead: sp.lead, otif: 0, balance: sp.balance, rating: 0 });
        });
      }
    }
    if (w.customers.length) {
      if (firstSetup) {
        D.customers = w.customers.map(function (c, i) { return { id: 'CU-' + (901 + i), name: c.name, orders: 0, revenue: 0, due: c.due }; })
          .sort(function (a, b) { return b.due - a.due; });
      } else {
        var cuBy = {}; (D.customers || []).forEach(function (c) { cuBy[normName(c.name)] = c; });
        w.customers.forEach(function (c, i) {
          var ex = cuBy[normName(c.name)];
          if (ex) { if (c.due) ex.due = c.due; if (c.phone) ex.phone = c.phone; }
          else D.customers.push({ id: 'CU-' + (901 + i) + '-' + Date.now().toString(36), name: c.name, phone: c.phone || '', orders: 0, revenue: 0, due: c.due });
        });
      }
    }
    if (firstSetup) {
      /* أول إعداد: شيل التجريبي عشان مفيش أرقام ديمو جنب أرقام حقيقية */
      D.projects = [];
      D.team = [{ name: (w.profile && w.profile.shop) ? 'صاحب ' + w.profile.shop : 'المالك', role: 'مالك', email: '', tasks: 0, open: 0, commission: 0 }];
      D.branches = [{ id: 'BR-01', name: 'الفرع الرئيسي', city: (w.profile && w.profile.city) || '' }];
      D.demo = false;
    }
    var e = w.expenses;
    var newExp = [
      { name: 'إيجار', amount: num(e.rent) }, { name: 'مرتبات', amount: num(e.salary) },
      { name: 'كهربا / ميه / نت', amount: num(e.bills) }, { name: 'مصاريف تانية', amount: num(e.other) }
    ].filter(function (x) { return x.amount > 0; });
    if (firstSetup) { if (newExp.length) D.expenses = newExp; }
    else if (newExp.length) {
      var expBy = {}; (D.expenses || []).forEach(function (x) { expBy[normName(x.name)] = x; });
      newExp.forEach(function (x) { var ex = expBy[normName(x.name)]; if (ex) ex.amount = x.amount; else (D.expenses = D.expenses || []).push(x); });
    }
    if (window.QD.save(D) === false) {
      if (window.alert) alert('الحفظ فشل — بياناتك لسه في المعالج ومتمسحتش. جرّب تاني أو فضّي مساحة على الجهاز.');
      return;
    }
    /* إعدادات brain هي اللي خطة الشراء بتقراها فعلًا (goal/weights/cashBudget) —
       بنحدّثها بعد نجاح حفظ البيانات بس، وبنحافظ على باقي مفاتيحها. */
    try {
      if (window.QStore && window.QStore.setKv) {
        var patch = { cashBudget: num(effCash.value), cashBudgetSource: effCash.source };
        if (firstSetup || planChanged) { patch.goal = plan.goal; patch.weights = plan.weights; patch.goalSource = 'setup-' + plan.goalSource; }
        window.QStore.setKv('brain', Object.assign({}, brainSettings(), patch));
      }
    } catch (err) {}
    try { localStorage.setItem(key(finId ? { email: finId } : {}), 'done'); } catch (err) {}
    /* بنمسح مسودة الحساب ده بس — مسودة عامة/حساب تاني على نفس الجهاز بتتساب لصاحبها */
    try { localStorage.removeItem(draftKey(finId)); } catch (err) {}
    try { var gen = readDraft(DRAFT); if (gen && (!finId || gen._owner === finId)) localStorage.removeItem(DRAFT); } catch (err) {}
    w = freshW(); currentId = '';
    close();
    if (window.QShell) window.QShell.start(sess || (finId ? { email: finId } : (window.QAuth && window.QAuth.session())) || {}, true);
  }
  function close() { var h = $('setupHost'); if (h) h.remove(); }

  window.QSetup = {
    needed: needed,
    dismiss: dismiss,
    open: function (sess) { loadDraft(sess); render(); return true; },
    reset: function (sess) { try { localStorage.removeItem(key(sess || {})); } catch (e) {} },
    key: key,
    draftKey: function (sess) { return draftKey(rawId(sess) || identity(null)); },
    /* للواجهة: نفس الاشتقاق اللي اتحفظ في profile.setupPlan وإعدادات brain */
    planFor: function (profile, ctx) { return derivePlan(profile || {}, ctx || {}); },
    cashDefault: CASH_DEFAULT
  };
})();
