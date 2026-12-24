/* QARAR 2 — بيانات تشغيل حقيقية محسوبة (مولّدة بشكل ثابت لكل مستخدم) */
(function () {
  var KEY = 'data.v1';
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  var CATS = ['بقالة', 'مشروبات', 'منظفات', 'عناية', 'مخبوزات', 'معلبات'];
  var NAMES = ['أرز مصري 5 كيلو', 'سكر ناعم 1 كيلو', 'زيت عافية 2 لتر', 'شاي العروسة 250 جم', 'لبن جهينة 1 لتر',
    'مكرونة إيطالية 400 جم', 'عصير مانجو 1 لتر', 'مياه معدنية 1.5 لتر', 'صابون سائل 2 لتر', 'كلور 1 لتر',
    'شامبو هيد آند شولدرز', 'معجون أسنان سيجنال', 'خبز فينو', 'توست أبيض', 'تونة صن شاين', 'فول مدمس 400 جم',
    'صلصة طماطم 320 جم', 'دقيق فاخر 1 كيلو', 'قهوة تركي 100 جم', 'نسكافيه 200 جم', 'شيكولاتة كادبوري',
    'بسكويت أوريو', 'جبنة رومي كيلو', 'جبنة بيضاء 500 جم', 'زبادي 170 جم', 'بيض 30 بيضة',
    'فراخ مجمدة كيلو', 'لحمة مفرومة كيلو', 'سمك بلطي كيلو', 'زيتون أخضر 500 جم',
    'عسل نحل 500 جم', 'مربى مشمش', 'حلاوة طحينية', 'طحينة 400 جم', 'كمون 100 جم', 'فلفل أسود 50 جم',
    'ملح 1 كيلو', 'سكر بني 500 جم', 'شوفان 500 جم', 'كورن فليكس 375 جم', 'لبن بودرة 400 جم',
    'كريمة خفق 250 مل', 'زبد 250 جم', 'جبنة شيدر شرائح', 'بيبروني 250 جم', 'دجاج شاورما مجمد',
    'أرز بسمتي 5 كيلو', 'عدس أصفر 1 كيلو', 'فاصوليا بيضاء 500 جم', 'لوبيا 500 جم',
    'شاي أخضر 100 جم', 'كركديه 100 جم', 'تمر سيوي 500 جم', 'مكسرات مشكلة 250 جم',
    'شيبسي كبير', 'مياه غازية 1 لتر', 'ريد بُل 250 مل', 'قهوة سريعة 100 جم', 'سكر ستيفيا', 'عصير برتقال 1 لتر'];
  var SUP = ['شركة النيل للتوزيع', 'مخازن الدلتا', 'يونيليفر مصر', 'جهينة للصناعات الغذائية', 'الشرق للمواد الغذائية',
    'بيتسي مصر', 'كوكاكولا مصر', 'العربية للأدوية', 'مصنع الصفا', 'مجموعة طيبة', 'التوفيق للتجارة', 'سمنود للتوزيع'];
  var CUST = ['سوبرماركت الأمانة', 'بقالة النور', 'ميني ماركت الصفوة', 'هايبر السلام', 'أسواق الخير', 'بقالة البركة',
    'ماركت الوفاء', 'سوبر ماركت المدينة', 'بقالة الهدى', 'مخبز السنابل', 'كافيتيريا النخيل', 'أسواق الرحمة',
    'بقالة الأمل', 'ماركت الفتح', 'سوبر ماركت مصر', 'بقالة الصديق', 'هايبر العائلة', 'ماركت الريف',
    'بقالة الشروق', 'سوبر ماركت النصر', 'بقالة الحرمين', 'ماركت الإخلاص', 'أسواق المستقبل', 'بقالة الزهور',
    'سوبر ماركت النخبة', 'بقالة السلام', 'ماركت الندى', 'أسواق الأصيل', 'بقالة الفردوس', 'سوبر ماركت الرواد'];

  function todayISO(offset) { var d = new Date(); d.setDate(d.getDate() + (offset || 0)); return window.QDay.iso(d); }

  function build(seed) {
    var r = rng(seed || 20261217);
    var items = NAMES.map(function (n, i) {
      var cost = Math.round((12 + r() * 180) * 100) / 100;
      var stock = Math.round(r() * 240);
      var daily = Math.round((1 + r() * 18) * 10) / 10;
      return {
        id: 'IT-' + String(1001 + i), name: n, cat: CATS[i % CATS.length],
        cost: cost, price: Math.round(cost * (1.18 + r() * 0.35) * 100) / 100,
        stock: stock, daily: daily, lead: 2 + Math.round(r() * 12),
        supplier: SUP[Math.floor(r() * SUP.length)],
        expiry: Math.round(2 + r() * 120),
        days: daily > 0 ? Math.round((stock / daily) * 10) / 10 : 999
      };
    });
    var orders = [];
    for (var d = 150; d >= 0; d--) {
      var n = 1 + Math.floor(r() * 3);
      for (var k = 0; k < n; k++) {
        var it = items[Math.floor(r() * items.length)];
        var qty = 1 + Math.floor(r() * 24);
        var c = CUST[Math.floor(r() * CUST.length)];
        var paid = r() > 0.28;
        var hour = 9 + Math.floor(r() * 13);           // من 9 الصبح لـ10 بالليل
        var minute = Math.floor(r() * 12) * 5;
        var BR = ['الفرع الرئيسي', 'فرع فيصل'];
        var SELLERS = ['سارة محمود', 'نورهان سامي', 'محمود عبد الله'];
        orders.push({
          id: 'SO-' + (2600 - d) + '-' + (k + 1), date: todayISO(-d),
          time: String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0'),
          branch: BR[Math.floor(r() * BR.length)], seller: SELLERS[Math.floor(r() * SELLERS.length)],
          customer: c,
          item: it.name, itemId: it.id, qty: qty,
          total: Math.round(qty * it.price * 100) / 100,
          cost: Math.round(qty * it.cost * 100) / 100,
          status: paid ? 'مدفوع' : (r() > 0.5 ? 'آجل' : 'متأخر'),
          due: paid ? '' : todayISO(Math.round(r() * 20) - 6)
        });
      }
    }
    var suppliers = SUP.map(function (s, i) {
      var it = items.filter(function (x) { return x.supplier === s; });
      return {
        id: 'SP-' + (201 + i), name: s, items: it.length,
        lead: 3 + Math.round(r() * 10), otif: 72 + Math.round(r() * 27),
        balance: Math.round(r() * 60000), rating: Math.round((3.2 + r() * 1.7) * 10) / 10
      };
    });
    var customers = CUST.map(function (c, i) {
      var os = orders.filter(function (o) { return o.customer === c; });
      var rev = os.reduce(function (a, o) { return a + o.total; }, 0);
      var due = os.filter(function (o) { return o.status !== 'مدفوع'; }).reduce(function (a, o) { return a + o.total; }, 0);
      return { id: 'CU-' + (301 + i), name: c, orders: os.length, revenue: Math.round(rev), due: Math.round(due) };
    }).sort(function (a, b) { return b.revenue - a.revenue; });
    var projects = [
      { id: 'PR-01', name: 'افتتاح فرع الشيخ زايد', budget: 450000, spent: 312400, tasks: 24, done: 16, due: todayISO(38) },
      { id: 'PR-02', name: 'إطلاق المتجر الإلكتروني', budget: 180000, spent: 96750, tasks: 18, done: 7, due: todayISO(72) },
      { id: 'PR-03', name: 'توسعة مخزن 6 أكتوبر', budget: 260000, spent: 228900, tasks: 12, done: 11, due: todayISO(9) },
      { id: 'PR-04', name: 'خطة تسويق رمضان', budget: 95000, spent: 41300, tasks: 15, done: 5, due: todayISO(120) }
    ];
    var team = [
      { name: 'فهد أحمد', role: 'مالك', email: 'fahd@qarar.local', tasks: 8, open: 3, commission: 0 },
      { name: 'سارة محمود', role: 'مشرف مخزون', email: 'sara@qarar.local', tasks: 12, open: 5, commission: 0 },
      { name: 'محمود عبد الله', role: 'محاسب', email: 'mahmoud@qarar.local', tasks: 6, open: 2, commission: 0 },
      { name: 'نورهان سامي', role: 'مبيعات', email: 'nour@qarar.local', tasks: 9, open: 4, commission: 1.5 }
    ];
    var branches = [{ id: 'BR-01', name: 'الفرع الرئيسي', city: 'الجيزة' }, { id: 'BR-02', name: 'فرع فيصل', city: 'الجيزة' }];
    return { items: items, orders: orders, suppliers: suppliers, customers: customers, projects: projects, team: team, branches: branches,
      expenses: [{ name: 'إيجار', amount: 0 }, { name: 'مرتبات', amount: 0 }, { name: 'كهربا ومياه', amount: 0 }],
      demo: true, created: new Date().toISOString() };
  }

  function store() { return window.QStore || null; }
  function validDoc(x) {
    return !!(x && typeof x === 'object' && (x.blank === true || Array.isArray(x.items)));
  }
  /* البيانات التالفة مش «مفيش بيانات»: لو فيه مستند موجود ومش سليم، ممنوع أي كتابة فوقه */
  function corruptState(raw) {
    window.__dataCorrupt = { at: new Date().toISOString(), kind: (raw == null ? 'غير مقروء' : 'مستند غير سليم') };
    return { items: [], orders: [], suppliers: [], customers: [], expenses: [], projects: [], team: [], branches: [],
      blank: true, demo: false, corrupt: true, created: new Date().toISOString() };
  }
  /* ===== حساب لكل مستخدم: بيانات كل حساب على الجهاز لوحده =====
     الجهاز الواحد ممكن يبقى فيه أكتر من حساب (حساب صاحب المحل، حساب تجربة، نسخة العيلة).
     القاعدة: الحساب الجديد يفتح فاضي، والحساب القديم ما يخسرش حاجته — بنحفظ نسخة كل حساب
     تحت مفتاحه (qarar2.data.v1.acct.<email>) ونرجّعها أول ما يدخل تاني. */
  function sessEmail() {
    try {
      var s = window.QAuth && window.QAuth.session ? window.QAuth.session() : null;
      return s && s.email ? String(s.email).toLowerCase() : '';
    } catch (e) { return ''; }
  }
  function acctKey(e) { return 'qarar2.data.v1.acct.' + e; }
  function readAcct(e) { try { var r = localStorage.getItem(acctKey(e)); return r ? JSON.parse(r) : null; } catch (x) { return null; } }
  function writeAcct(e, D) { if (!e || !D || typeof D !== 'object') return; try { localStorage.setItem(acctKey(e), JSON.stringify(D)); } catch (x) {} }
  /* نسخة أمان من مستند المحل باسم الحساب: لو المستند الأساسي رجع فاضي لأي سبب، بنرجّعه منها */
  function mirrorKey(e) { return 'qarar2.data.v1.acct.' + e; }
  function readMirror(e) { try { var r = localStorage.getItem(mirrorKey(e)); return r ? JSON.parse(r) : null; } catch (x) { return null; } }
  function writeMirror(e, D) { if (!e || !D || typeof D !== 'object') return; try { localStorage.setItem(mirrorKey(e), JSON.stringify(D)); } catch (x) {} }
  function ownerOf(D) { return D && D.owner ? String(D.owner).toLowerCase() : ''; }
  function hasRows(D) {
    if (!D || typeof D !== 'object') return false;
    return !!((D.items || []).length || (D.orders || []).length || (D.customers || []).length ||
      (D.suppliers || []).length || (D.expenses || []).length || (D.projects || []).length || (D.team || []).length);
  }
  /* بنأرشف أي مستند قبل ما نكتب فوقه، عشان حساب تاني ما يخسرش بياناته */
  function park(D) { if (hasRows(D)) writeAcct(ownerOf(D) || 'guest', D); }

  /* ===== حالة الحساب كاملة =====
     مش المستند بس: الفواتير والكاشير والخزنة والرواتب... كلها مفاتيح في نفس المتصفح.
     عشان كده عند تبديل الحساب بناخد نسخة من كل مفاتيح التطبيق بتاعة الحساب الحالي،
     ونمسحها، ونرجّع نسخة الحساب الجديد (أو نبدأ فاضي). مفيش قراءة تقدر تشوف حساب تاني. */
  var DEVICE_KEYS = ['qarar2.session', 'qarar2.idsession', 'qarar2.theme', 'qarar2.theme2', 'qarar2.nav.closed'];
  function isDeviceKey(k) {
    if (k.indexOf('qarar2.acct.') === 0) return true;      /* أرشيفات الحسابات نفسها */
    for (var i = 0; i < DEVICE_KEYS.length; i++) if (k === DEVICE_KEYS[i]) return true;
    return false;
  }
  function stateKeys() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf('qarar2.') !== 0) continue;
        if (isDeviceKey(k)) continue;
        out.push(k);
      }
    } catch (e) {}
    return out;
  }
  function snapshotState() {
    var o = {};
    stateKeys().forEach(function (k) { try { o[k] = localStorage.getItem(k); } catch (e) {} });
    return o;
  }
  function restoreState(o) {
    stateKeys().forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    Object.keys(o || {}).forEach(function (k) { try { localStorage.setItem(k, o[k]); } catch (e) {} });
  }
  function acctStateKey(e) { return 'qarar2.acct.' + (e || 'guest') + '.state'; }

  /* دخول أو حساب جديد: نأرشف اللي على الجهاز، وبعدين نجيب بيانات الحساب ده أو نبدأ فاضي.
     fresh = حساب جديد اتعمل دلوقتي: يفتح فاضي دايمًا. */
  function beginAccount(email, fresh) {
    var e = String(email || sessEmail() || '').toLowerCase();
    var cur = null;
    try { cur = store() ? store().read() : null; } catch (x) {}
    var o = ownerOf(cur);
    var switching = !!fresh || (o && o !== e);

    if (switching) {
      /* نأرشف حالة الحساب اللي على الجهاز (كل مفاتيح التطبيق) قبل أي مسح */
      try { localStorage.setItem(acctStateKey(o || 'guest'), JSON.stringify(snapshotState())); } catch (x) {}
      /* نفصل المزامنة من الذاكرة فورًا: مفيش سحب بيانات حساب تاني في الجلسة دي */
      try { if (window.QSync && window.QSync.detach) window.QSync.detach(); } catch (x) {}
      var mineState = null;
      try { mineState = e ? JSON.parse(localStorage.getItem(acctStateKey(e)) || 'null') : null; } catch (x) {}
      /* هجرة: بيانات النسخة القديمة (من غير مالك) بتتربط بأول حساب بيدخل — صاحبها الأصلي —
         وبتتشال من المخزن العام عشان ما تبانش لحساب تاني */
      if (!mineState && !fresh) {
        try {
          var legacyState = JSON.parse(localStorage.getItem(acctStateKey('guest')) || 'null');
          if (legacyState) {
            mineState = legacyState;
            try { localStorage.setItem(acctStateKey(e), JSON.stringify(legacyState)); localStorage.removeItem(acctStateKey('guest')); } catch (x2) {}
          }
        } catch (x3) {}
      }
      restoreState(mineState || {});
      cur = null;
      try { cur = store() ? store().read() : null; } catch (x) {}
      o = ownerOf(cur);
    }

    /* مستند الحساب لو موجود على الجهاز دلوقتي، هو بياناته — ما نضيّعوش */
    if (cur && (!o || o === e) && hasRows(cur)) {
      cur.owner = e;
      writeAcct(e, cur);
      try { if (store()) store().write(cur); } catch (x) {}
      return cur;
    }
    var mine = e ? readAcct(e) : null;
    var d = (mine && validDoc(mine) && hasRows(mine)) ? mine : blankDoc();
    d.owner = e;
    try { if (store()) store().write(d); else localStorage.setItem('qarar2.' + KEY, JSON.stringify(d)); } catch (x) {}
    if (!(mine && hasRows(mine))) { try { if (window.QStore && window.QStore.setKv) window.QStore.setKv('quickstart.demo', null); } catch (x) {} }
    return d;
  }

  function load() {
    var raw = null, bad = false;
    try {
      raw = store() ? store().read() : null;
    } catch (e) { bad = true; }
    if (!bad && !raw) {
      try {
        var legacy = localStorage.getItem('qarar2.data.v1');
        if (legacy) raw = JSON.parse(legacy);
      } catch (e2) { bad = true; }
    }
    if (!bad && raw != null && !validDoc(raw)) bad = true;
    if (bad) return corruptState(raw);
    if (raw) {
      var e = sessEmail(), o = ownerOf(raw);
      if (e && o && o !== e) {
        /* المستند اللي على الجهاز بتاع حساب تاني: نأرشفه ونفتح بيانات الحساب ده أو نبدأ فاضي */
        park(raw);
        var mine = readAcct(e);
        raw = (mine && validDoc(mine) && hasRows(mine)) ? mine : null;
        if (raw) raw.owner = e;
      } else if (e && !o) {
        raw.owner = e;      /* مستند قديم من غير مالك: بيتحسب لصاحب الجلسة الحالية */
        writeAcct(e, raw);
      }
      if (raw) {
        try { if (store()) store().write(raw); } catch (e2) {}
        writeMirror(sessEmail(), raw);
        applyPending(raw);
        return raw;
      }
    }
    /* المستند مش موجود بس فيه نسخة أمان باسم الحساب؟ نرجّعها (حماية من ضياع الكتالوج) */
    try {
      var me = sessEmail();
      if (me) {
        var mir = readMirror(me);
        if (mir && validDoc(mir) && hasRows(mir)) {
          mir.owner = me;
          try { if (store()) store().write(mir); } catch (e3) {}
          applyPending(mir);
          return mir;
        }
      }
    } catch (e4) {}
    /* مفيش بيانات خالص: التطبيق يفتح فاضي — المستخدم يسجل كل حاجاته بنفسه */
    var d = blank();
    try { if (store()) store().write(d); else localStorage.setItem('qarar2.' + KEY, JSON.stringify(d)); } catch (e) {}
    applyPending(d);
    return d;
  }
  /* النشاط اللي اتختار وقت الدخول/التسجيل بيتكتب في مستند الحساب بعد إعادة التحميل */
  function applyPending(D) {
    try {
      var p = JSON.parse(localStorage.getItem('qarar2.acct.pending') || 'null');
      if (!p || !p.email || !D) return;
      if (sessEmail() && String(p.email).toLowerCase() !== sessEmail()) return;
      if (p.activity) {
        D.profile = D.profile || {};
        if (!D.profile.activity) { D.profile.activity = p.activity; D.profile.typeId = p.typeId || ''; }
      }
      localStorage.removeItem('qarar2.acct.pending');
      try { if (store()) store().write(D); } catch (e2) {}
    } catch (e) {}
  }
  /* الحفظ بيرجع true/false. لو فشل: العملية بتفشل بصوت عالي — مفيش نجاح كداب */
  function save(D) {
    var ok = true, err = null;
    try { var oe = sessEmail(); if (oe && D && typeof D === 'object') D.owner = oe; } catch (x0) {}
    try {
      if (store()) ok = store().write(D) !== false;
      else localStorage.setItem('qarar2.' + KEY, JSON.stringify(D));
    } catch (e) { ok = false; err = e; }
    if (!ok) {
      var why = '';
      try { var f = window.QWrite && window.QWrite.failures(); if (f && f.length) why = f[0].error; } catch (e2) {}
      var info = { at: new Date().toISOString(), error: why || (err && err.message) || 'الكتابة على الجهاز فشلت' };
      window.QD.lastSaveError = info;
      try { if (window.QDataGuard && window.QDataGuard.saveFailed) window.QDataGuard.saveFailed(info); } catch (e3) {}
      return false;
    }
    window.QD.lastSaveError = null;
    try { writeMirror(sessEmail(), D); } catch (e5) {}
    try { if (window.QDataGuard && window.QDataGuard.saveOk) window.QDataGuard.saveOk(); } catch (e4) {}
    return true;
  }
  /* داتاسِت فاضي: بعد مسح البيانات التجريبية التطبيق بيفضل فاضي لحد ما المستخدم يدخل بياناته */
  function blankDoc() {
    return { profile: null, owner: sessEmail(), items: [], orders: [], suppliers: [], customers: [], expenses: [],
      projects: [], team: [], branches: [], blank: true, demo: false, created: new Date().toISOString() };
  }
  function blank() {
    var d = blankDoc();
    try { if (store()) store().write(d); else localStorage.setItem('qarar2.' + KEY, JSON.stringify(d)); } catch (e) {}
    return d;
  }
  function reset() { try { if (store()) store().write(null); else localStorage.removeItem('qarar2.' + KEY); } catch (e) {} return load(); }

  /* مصدر المبيعات الموحّد: الفواتير لو موجودة، وإلا دفتر الطلبات — نفس ترتيب شاشة «نظرة عامة»
     عشان الرقم يبقى واحد في كل الشاشات. */
  function salesRows(D) {
    var inv = null;
    try {
      var INV = window.QInvoices;
      if (INV && INV.all) {
        var all = INV.all() || [];
        if (all.length) {
          inv = [];
          all.forEach(function (it) {
            if (!it || it.status === 'ملغية') return;
            var day = String(it.date || String(it.at || '').slice(0, 10));
            if (!day) return;
            var c = null;
            try { c = INV.calc(it); } catch (e) { c = null; }
            var total = c ? c.total : (Number(it.total) || 0);
            var tax = c ? c.tax : (Number(it.vat) || 0);
            var costMissing = false;
            var cost = (it.lines || []).reduce(function (a, l) {
              if (!l || l.cost == null || l.cost === '') { costMissing = true; return a; }
              return a + (Number(l.cost) || 0);
            }, 0);
            inv.push({ date: day, total: Math.max(0, total - tax), cost: cost, costKnown: !costMissing, due: c ? (c.due || 0) : 0 });
          });
        }
      }
    } catch (e) { inv = null; }
    if (inv) return inv;
    return (D.orders || []).map(function (o) {
      var total = Number(o.total) || 0;
      return { date: String(o.date || ''), total: total, cost: Number(o.cost) || 0,
        due: o.status !== 'مدفوع' ? total : 0 };
    });
  }

  function metrics(D) {
    /* حماية: أي جهاز جاي من مزامنة قديمة ممكن يكون ناقصه مصفوفات */
    D = D || {};
    D.customers = D.customers || []; D.orders = D.orders || []; D.items = D.items || [];
    D.suppliers = D.suppliers || []; D.expenses = D.expenses || []; D.projects = D.projects || [];
    var today = todayISO(0), month = today.slice(0, 7);
    var rows = salesRows(D);
    var mOrders = rows.filter(function (o) { return String(o.date || '').slice(0, 7) === month; });
    var revenue = mOrders.reduce(function (a, o) { return a + o.total; }, 0);
    var cost = mOrders.reduce(function (a, o) { return a + o.cost; }, 0);
    var ordersDue = rows.filter(function (o) { return o.due > 0; }).reduce(function (a, o) { return a + o.due; }, 0);
    // رصيد افتتاحي = رصيد العميل المسجل ناقص اللي جاي من طلباته (عشان مايتحسبش مرتين)
    var opening = D.customers.reduce(function (a, c) {
      var od = D.orders.filter(function (o) { return o.customer === c.name && o.status !== 'مدفوع'; }).reduce(function (x, o) { return x + o.total; }, 0);
      return a + Math.max(0, (c.due || 0) - od);
    }, 0);
    var due = ordersDue + opening;
    /* الأصناف من نفس مصدر شاشة المخزون/الكاشير (QItems)، مش من نسخة قديمة في المستند */
    var ITEMS = (D.items || []).slice();
    try {
      if (window.QItems && QItems.list) {
        var liveItems = QItems.list() || [];
        if (liveItems.length) {
          ITEMS = liveItems.map(function (i) {
            var st = Number(i.stock) || 0, dl = Number(i.daily) || 0;
            return { stock: st, cost: Number(i.cost) || 0,
              days: (i.days != null ? i.days : (dl > 0 ? Math.round((st / dl) * 10) / 10 : 999)) };
          });
        }
      }
    } catch (e) {}
    var low = ITEMS.filter(function (i) { return i.days < 7; });
    var stockVal = ITEMS.reduce(function (a, i) { return a + i.stock * i.cost; }, 0);
    /* الكاش: من حركات الخزنة الحقيقية. لو مفيش حركات مسجلة، بنحسب من المحصّل ناقص المصروفات
       وبنقول إن المشتريات المدفوعة مش مسجلة — مفيش رقم مخترع. */
    var cash = null, cashSource = 'none', cashNote = 'الخزنة مفيهاش حركات مسجلة';
    try {
      var cb = window.QCashbox && window.QCashbox.load ? window.QCashbox.load() : null;
      if (cb && (cb.moves || []).length) {
        cash = Math.round(window.QCashbox.drawer(cb));
        cashSource = 'ledger'; cashNote = 'من حركات الخزنة المسجلة';
      }
    } catch (e) {}
    if (cash === null) {
      var collected = D.orders.filter(function (o) { return o.status === 'مدفوع'; }).reduce(function (a, o) { return a + Number(o.total || 0); }, 0);
      var expPaid = (D.expenses || []).reduce(function (a, x) { return a + Number(x.amount || 0); }, 0);
      if (collected || expPaid) {
        cash = Math.round(collected - expPaid); cashSource = 'computed';
        cashNote = 'محصّل ناقص مصروفات — المشتريات المدفوعة مش مسجلة';
      }
    }
    /* رقم «مستحق» واحد في التطبيق كله: لو ملف العملاء والموردين فيه سجلات، هو المرجع.
       مش بنجمع الاتنين — ده كان هيعمل حساب مزدوج. لو ملف CRM فاضي، بنرجع للحساب القديم. */
    var recv = Math.round(due), pay = Math.round(D.suppliers.reduce(function (a, s) { return a + s.balance; }, 0));
    /* ديون الموردين من نفس حساب دفتر الموردين (الافتتاحي + الفواتير − الدفعات)،
       عشان النظرة العامة ما تطلعش صفر قبل ما شاشة تانية تفتح وتحمّل الأرقام. */
    try {
      var PUd = window.QPurchasing;
      if (PUd && PUd.totalPayable) {
        var puTot = PUd.totalPayable(PUd.load ? PUd.load() : null);
        if (typeof puTot === 'number' && isFinite(puTot)) pay = Math.round(puTot);
      }
    } catch (ePU) {}
    try {
      var CRM = window.QCRM;
      if (CRM && CRM.totals) {
        var ct = CRM.totals();
        if (ct && ct.customers) recv = Math.round(ct.dueFromCustomers);
        /* من غير دفتر موردين محمّل، بنرجع لملف العملاء والموردين */
        if (ct && ct.suppliers && !(window.QPurchasing && window.QPurchasing.totalPayable)) pay = Math.round(ct.dueToSuppliers);
      }
    } catch (e) {}
    /* لو فيه فواتير، «المتبقي على العملاء» في النظرة العامة = نفس رقم شاشة الفواتير */
    try {
      var INVd = window.QInvoices;
      if (INVd && INVd.all) {
        var allD = INVd.all() || [];
        if (allD.length) {
          var idue = 0;
          allD.forEach(function (it) {
            if (!it || it.status === 'ملغية') return;
            try { var cc = INVd.calc(it); if (cc) idue += Number(cc.due) || 0; } catch (e) {}
          });
          recv = Math.round(idue);
        }
      }
    } catch (e) {}
    /* العملاء والموردين من نفس مصدر شاشاتهم (CRM / المشتريات) */
    var CUST = D.customers || [], SUP = D.suppliers || [];
    try { if (window.QCRM && QCRM.customers) { var c1 = QCRM.customers() || []; if (c1.length) CUST = c1; } } catch (e) {}
    try {
      var s1 = (window.QCRM && QCRM.suppliers) ? (QCRM.suppliers() || []) : [];
      if (s1.length) SUP = s1;
      else if (window.QPurchasing && QPurchasing.load) {
        var s2 = (QPurchasing.load() || {}).suppliers || [];
        if (s2.length) SUP = s2;
      }
    } catch (e) {}
    return {
      revenue: Math.round(revenue), cost: Math.round(cost), margin: revenue ? (revenue - cost) / revenue : 0,
      ordersMonth: mOrders.length, receivables: recv, payables: pay,
      lowCount: low.length, stockValue: Math.round(stockVal), cash: cash,
      cashKnown: cash !== null, cashSource: cashSource, cashNote: cashNote,
      items: ITEMS.length, customers: CUST.length, suppliers: SUP.length,
      projects: D.projects.length, orders: D.orders.length, team: D.team.length,
      branches: (D.branches || []).length,
      expenses: (function () {
        var base = Math.round((D.expenses || []).reduce(function (a, x) { return a + (x.amount || 0); }, 0));
        try {
          if (window.QExpenses && QExpenses.allSummary) {
            var es = QExpenses.allSummary();
            if (es && es.monthTotal > 0) return Math.round(es.monthTotal);
          }
        } catch (e) {}
        return base;
      })(),
      profile: D.profile || null
    };
  }

  window.QD = { load: load, save: save, reset: reset, blank: blank, blankDoc: blankDoc, beginAccount: beginAccount, owner: ownerOf, metrics: metrics, todayISO: todayISO, salesRows: salesRows };
})();
