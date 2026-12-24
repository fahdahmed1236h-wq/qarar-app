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
  function coverage(i) {
    var daily = Number(i && (i.dailyCalc != null ? i.dailyCalc : i.daily)) || 0, stock = Number(i && i.stock) || 0;
    return daily > 0 ? Math.round((stock / daily) * 10) / 10 : 999;
  }
  function normalize(D) {
    if (D && Array.isArray(D.items)) D.items.forEach(function (i) { if (i) i.days = coverage(i); });
    return D;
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
      /* توافق a26: مالك المستند كان doc.owner بس — بنملأ profile.ownerEmail
         منه (نسبة صحيحة لصاحب السطح أيًا كانت الجلسة) والعكس في save */
      try {
        if (raw.owner && !(raw.profile && raw.profile.ownerEmail)) {
          raw.profile = raw.profile || {};
          raw.profile.ownerEmail = String(raw.owner).toLowerCase();
        }
      } catch (eOwn) {}
      normalize(raw);
      try { if (store()) store().write(raw); } catch (e) {}
      return raw;
    }
    /* مفيش بيانات خالص: التطبيق يفتح فاضي — المستخدم يسجل كل حاجاته بنفسه */
    var d = blank();
    try { if (store()) store().write(d); else localStorage.setItem('qarar2.' + KEY, JSON.stringify(d)); } catch (e) {}
    return d;
  }
  /* الحفظ بيرجع true/false. لو فشل: العملية بتفشل بصوت عالي — مفيش نجاح كداب */
  function save(D) {
    /* صيغتا المالك متزامنتين دايمًا: profile.ownerEmail (عزل Wave5) و
       doc.owner (a26) — ترقية/رجوع مؤقت ما يفقدش نسبة السطح لصاحبه.
       مالك صريح في المستند يكسب جلسة مختلفة (حفظ أثناء عزل/استرجاع). */
    try {
      if (D && typeof D === 'object') {
        var oe = D.profile && D.profile.ownerEmail;
        if (oe) D.owner = String(oe).toLowerCase();
        else if (!D.owner) {
          var sess = window.QAuth && window.QAuth.session ? window.QAuth.session() : null;
          if (sess && sess.email) {
            D.owner = String(sess.email).toLowerCase();
            D.profile = D.profile || {}; D.profile.ownerEmail = D.owner;
          }
        } else {
          D.profile = D.profile || {}; D.profile.ownerEmail = String(D.owner).toLowerCase();
        }
      }
    } catch (eOwn2) {}
    var ok = true, err = null;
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
    try { if (window.QDataGuard && window.QDataGuard.saveOk) window.QDataGuard.saveOk(); } catch (e4) {}
    return true;
  }
  /* داتاسِت فاضي: بعد مسح البيانات التجريبية التطبيق بيفضل فاضي لحد ما المستخدم يدخل بياناته */
  function blank() {
    var d = { profile: null, items: [], orders: [], suppliers: [], customers: [], expenses: [],
      projects: [], team: [], branches: [], blank: true, demo: false, created: new Date().toISOString() };
    try { if (store()) store().write(d); else localStorage.setItem('qarar2.' + KEY, JSON.stringify(d)); } catch (e) {}
    return d;
  }
  function reset() { try { if (store()) store().write(null); else localStorage.removeItem('qarar2.' + KEY); } catch (e) {} return load(); }

  /* ===== أدوات ربط/أرقام مشتركة بين المبيعات وفحص الجودة ===== */
  function numStr(v) {
    return String(v).replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 1632); })
      .replace(/[۰-۹]/g, function (c) { return String(c.charCodeAt(0) - 1776); })
      .replace(/[,٬\s]/g, '');
  }
  function num(v) {
    var n = Number(typeof v === 'string' ? numStr(v) : v);
    return isFinite(n) ? n : 0;
  }
  function hasNum(v) { return v != null && v !== '' && isFinite(Number(typeof v === 'string' ? numStr(v) : v)); }
  function txt(v) { return String(v == null ? '' : v).trim(); }
  function r2(v) { return Math.round(num(v) * 100) / 100; }
  /* تطبيع اسم للمطابقة بس (مش للعرض): همزات/ى/ة/مسافات */
  function normName(s) {
    return txt(s).replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ').toLowerCase();
  }
  function validDay(s) {
    s = txt(s).slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return '';
    var d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return (d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]) ? s : '';
  }
  function dayNum(s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }

  /* فهرس أصناف: id وsku وbarcode وcode كلهم alias لنفس الصنف، والاسم/الليبل احتياطي.
     الاسم المكرر بين صنفين مختلفين بيبقى غامض (null) وممنوع الربط بيه تخمينًا. */
  function itemIndex(items) {
    var idx = { byRef: {}, byName: {}, dupRefs: {}, dupNames: {}, count: 0 };
    (items || []).forEach(function (it) {
      if (!it) return;
      idx.count++;
      var id = txt(it.id) || txt(it.sku);
      [it.id, it.sku, it.barcode, it.code].forEach(function (ref) {
        ref = txt(ref);
        if (!ref || !id) return;
        if (idx.byRef[ref] && idx.byRef[ref] !== id) idx.dupRefs[ref] = 1;
        else idx.byRef[ref] = id;
      });
      var names = [it.name];
      var v = it.variant || {};
      if (it.name && (v.size || v.color)) names.push([it.name, v.size, v.color].filter(Boolean).join(' — '));
      names.forEach(function (n) {
        var k = normName(n);
        if (!k || !id) return;
        if (k in idx.byName && idx.byName[k] !== id) { idx.byName[k] = null; idx.dupNames[k] = 1; }
        else if (!(k in idx.byName)) idx.byName[k] = id;
      });
    });
    return idx;
  }
  /* ربط مرجع سطر بصنف: المرجع الصريح الأول، بعده الاسم، بعده اسم الليبل قبل « — ».
     لو مفيش ربط بنرجّع المرجع زي ما هو (السطر مايسقطش) وlinked=false عشان الجودة تبلّغ. */
  function resolveItem(idx, refs, name) {
    var list = (Array.isArray(refs) ? refs : [refs]).map(txt).filter(Boolean);
    for (var i = 0; i < list.length; i++) {
      if (idx.byRef[list[i]]) return { id: idx.byRef[list[i]], ref: list[i], linked: true, via: 'ref' };
    }
    var n = txt(name);
    var cands = [n, n.split(' — ')[0]];
    for (var j = 0; j < cands.length; j++) {
      var hit = idx.byName[normName(cands[j])];
      if (hit) return { id: hit, ref: list[0] || '', linked: true, via: j ? 'label' : 'name' };
    }
    for (var k = 0; k < list.length; k++) {
      var byRefName = idx.byName[normName(list[k])];
      if (byRefName) return { id: byRefName, ref: list[k], linked: true, via: 'name' };
    }
    return { id: list[0] || '', ref: list[0] || '', linked: false, via: list.length ? 'unresolved' : 'none' };
  }
  function resolveItemId(D, ref, name) {
    var r = resolveItem(itemIndex((D && D.items) || []), ref, name);
    return r.linked ? r.id : '';
  }

  /* سطر بيع موحّد من أي شكل: يدوي/كاشير/طلب متعدد الأسطر/مستورد.
     التكلفة هنا إجمالية للسطر (وحدة×كمية) زي ما الكاشير واليدوي بيخزنوها؛ unitCost لو جت بتتحول. */
  function normLine(l, idx) {
    l = l || {};
    var qty = num(l.qty != null ? l.qty : l.quantity);
    var price = hasNum(l.price) ? num(l.price) : (hasNum(l.unitPrice) ? num(l.unitPrice) : null);
    var disc = Math.max(0, num(l.disc != null ? l.disc : l.discount));
    if (price != null && disc > price) disc = price;
    var total = hasNum(l.total) ? num(l.total)
      : hasNum(l.amount) ? num(l.amount)
      : price != null ? (price - disc) * qty : 0;
    var cost = (l.cost != null && l.cost !== '') ? num(l.cost)
      : hasNum(l.unitCost) ? num(l.unitCost) * qty : null;
    var name = txt(l.label || l.name || l.item || '');
    /* l.id ممكن يكون id سطر مش صنف: بيتحسب مرجع بس لو اتربط فعلًا بصنف */
    var r = resolveItem(idx, [l.itemId, l.sku, l.barcode, l.code, l.id], name);
    return { itemId: r.id, sku: r.ref, name: name, qty: qty, price: price, disc: disc,
      total: r2(total), cost: cost == null ? null : r2(cost), linked: r.linked, via: r.via };
  }
  function linesSummary(lines) {
    var qty = 0, total = 0, cost = 0, costKnown = lines.length > 0, sameId = lines.length ? lines[0].itemId : '';
    lines.forEach(function (l) {
      qty += l.qty; total += l.total;
      if (l.cost == null) costKnown = false; else cost += l.cost;
      if (l.itemId !== sameId) sameId = '';
    });
    return { qty: qty, total: r2(total), cost: r2(cost), costKnown: costKnown, itemId: sameId,
      item: lines.length === 1 ? lines[0].name : (lines.length ? lines.length + ' أصناف' : '') };
  }
  var CANCELLED = { 'ملغية': 1, 'ملغي': 1, 'cancelled': 1, 'canceled': 1 };

  /* مصدر المبيعات الموحّد: دفتر الطلبات + فواتير الكاشير/اليدوية مع بعض في كل الشاشات.
     قبل كده أول فاتورة كاشير كانت بتلغي الطلبات من الحساب فاللوحة تنهار والعقل يفضل على القديم.
     فاتورة معمولة من طلب (orderId) بتحل محل الطلب عشان مفيش عدّ مزدوج.
     ضمانات: مفيش سطر بيسقط عشان تاريخ/مرجع ناقص، مفيش ازدواج بنفس رقم الفاتورة/الطلب،
     أسطر الطلب اليدوي متعدد الأسطر بتتوسع كلها، وsku/id/barcode/الاسم بيتربطوا بـ id الصنف. */
  function salesRows(D) {
    D = D || {};
    var idx = itemIndex(D.items || []);
    var inv = [];
    try {
      var INV = window.QInvoices;
      var all = (INV && INV.all) ? (INV.all() || []) : [];
      if (!Array.isArray(all)) all = [];
      var seenInv = {};
      all.forEach(function (it) {
        if (!it || CANCELLED[txt(it.status)]) return;
        var key = txt(it.no) || txt(it.id);
        if (key) { if (seenInv[key]) return; seenInv[key] = 1; }
        var day = txt(it.date || String(it.at || '').slice(0, 10)).slice(0, 10);
        var c = null;
        try { c = INV.calc ? INV.calc(it) : null; } catch (e) { c = null; }
        var rawLines = Array.isArray(it.lines) ? it.lines : [];
        var lines = rawLines.map(function (l) { return normLine(l, idx); });
        var sum = linesSummary(lines);
        /* خصم الفاتورة الكلي بيتوزع على الأسطر بنسبتها، وإلا إيراد كل صنف يطلع أكبر من إيراد الفاتورة */
        var invDisc = c ? num(c.discount) : Math.max(0, num(it.discount));
        if (invDisc > 0 && sum.total > 0 && lines.length) {
          var factor = Math.max(0, sum.total - invDisc) / sum.total, acc = 0, big = 0;
          lines.forEach(function (l, i) {
            l.total = r2(l.total * factor); acc += l.total;
            if (Math.abs(l.total) > Math.abs(lines[big].total)) big = i;
          });
          lines[big].total = r2(lines[big].total + (r2(sum.total - invDisc) - acc));
          sum = linesSummary(lines);
        }
        var tax = c ? num(c.tax) : num(it.vat);
        var total = c ? num(c.total) : (hasNum(it.total) ? num(it.total) : sum.total + tax);
        var paidAmt = (it.payments || []).reduce(function (a, p) { return a + num(p && p.amount); }, 0);
        if (!paidAmt && hasNum(it.paid)) paidAmt = num(it.paid);
        var dueAmt = c ? num(c.due) : Math.max(0, total - paidAmt);
        var cust = it.customer;
        inv.push({ id: key, orderId: txt(it.orderId), src: 'invoice',
          source: txt(it.source) || (it.src === 'retail' ? 'كاشير' : 'يدوي'), ref: txt(it.ref),
          date: day, time: String(it.at || '').slice(11, 16),
          customer: txt((cust && typeof cust === 'object' ? cust.name : cust) || it.client) || 'عميل نقدي',
          customerId: txt(it.customerId || (cust && typeof cust === 'object' ? cust.id : '')),
          item: sum.item, itemId: sum.itemId, qty: lines.length ? sum.qty : num(it.qty),
          total: Math.max(0, r2(total - tax)), tax: r2(tax), cost: sum.cost, costKnown: sum.costKnown,
          due: r2(Math.max(0, dueAmt)), status: dueAmt > 0.004 ? 'آجل' : 'مدفوع',
          seller: txt(it.by || it.seller), branch: txt(it.branch), lines: lines });
      });
    } catch (e) { inv = []; }
    var invoiced = {};
    inv.forEach(function (r) { if (r.orderId) invoiced[r.orderId] = 1; });
    var seenOrd = {}, ord = [];
    (Array.isArray(D.orders) ? D.orders : []).forEach(function (o) {
      if (!o || CANCELLED[txt(o.status)]) return;
      var oid = txt(o.id);
      if (oid) {
        if (seenOrd[oid] || invoiced[oid]) return;
        seenOrd[oid] = 1;
      }
      var rawLines = Array.isArray(o.lines) && o.lines.length ? o.lines
        : (Array.isArray(o.items) && o.items.length && typeof o.items[0] === 'object' ? o.items : null);
      var lines, sum;
      if (rawLines) {
        lines = rawLines.map(function (l) { return normLine(l, idx); });
        sum = linesSummary(lines);
      } else {
        lines = [normLine({ itemId: o.itemId, sku: o.sku, barcode: o.barcode, name: o.item,
          qty: o.qty, total: o.total, cost: o.cost }, idx)];
        sum = linesSummary(lines);
      }
      var total = hasNum(o.total) ? num(o.total) : sum.total;
      var cost = hasNum(o.cost) ? num(o.cost) : sum.cost;
      var paid = num(o.paid);
      ord.push({ id: oid, src: 'order', source: txt(o.source) || 'طلب يدوي',
        date: txt(o.date).slice(0, 10), time: txt(o.time),
        customer: txt(o.customer && typeof o.customer === 'object' ? o.customer.name : o.customer),
        customerId: txt(o.customerId || (o.customer && typeof o.customer === 'object' ? o.customer.id : '')),
        item: rawLines ? sum.item : txt(o.item), itemId: sum.itemId,
        qty: rawLines && sum.qty ? sum.qty : num(o.qty),
        total: r2(total), tax: 0, cost: r2(cost),
        costKnown: hasNum(o.cost) || sum.costKnown,
        due: txt(o.status) !== 'مدفوع' ? r2(Math.max(0, total - paid)) : 0,
        status: txt(o.status), seller: txt(o.seller), branch: txt(o.branch), lines: lines });
    });
    /* ترتيب زمني ثابت: «آخر» في أي شاشة تبقى آخر فعلًا، واللي من غير تاريخ في الأول مش بيتصدر */
    return ord.concat(inv).map(function (r, i) { r._seq = i; return r; })
      .sort(function (a, b) {
        var ka = (a.date || '') + ' ' + (a.time || ''), kb = (b.date || '') + ' ' + (b.time || '');
        return ka < kb ? -1 : ka > kb ? 1 : a._seq - b._seq;
      }).map(function (r) { delete r._seq; return r; });
  }

  /* ===== فحص ربط وجودة البيانات =====
     QD.dataQuality(D, opts?) → { ok, score, grade, counts, checks[], issues[], linkage, freshness }
     checks: [{id,label,state:'ok|warn|bad|off',detail,count,total,examples[]}] جاهزة للعرض زي ما هي.
     issues: [{severity:'error|warn',code,message,ref,hint}] رسائل عربية واضحة بمثال وتصليح مقترح.
     opts: { now, staleSaleDays=7, stalePurchaseDays=45, staleUpdateDays=30, examples=5,
             rows (بديل salesRows), purchases (مصفوفة أوامر/فواتير شراء لو المصدر بره D) }
     مفيش رقم مخترع: مصدر مش موجود = state 'off' وبيقول مش مربوط، مش صفر متخفي. */
  function dataQuality(D, opts) {
    D = D || {}; opts = opts || {};
    var exMax = Math.max(1, num(opts.examples) || 5);
    var nowD = opts.now ? new Date(opts.now) : new Date();
    if (isNaN(nowD)) nowD = new Date();
    var today = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
    var items = Array.isArray(D.items) ? D.items : [];
    var customers = (Array.isArray(D.customers) ? D.customers : []).slice();
    var suppliers = (Array.isArray(D.suppliers) ? D.suppliers : []).slice();
    /* ملف CRM هو مرجع العملاء/الموردين الحقيقي لو محمّل: بنضم أسماءه لفحص الربط بس */
    try {
      var CRM = window.QCRM;
      if (CRM && CRM.customers) { var cc = CRM.customers(); if (Array.isArray(cc)) customers = customers.concat(cc); }
      if (CRM && CRM.suppliers) { var cs = CRM.suppliers(); if (Array.isArray(cs)) suppliers = suppliers.concat(cs); }
    } catch (e) {}
    var rows = Array.isArray(opts.rows) ? opts.rows : salesRows(D);
    var idx = itemIndex(items);
    var checks = [], issues = [];
    function ex(list) { return list.slice(0, exMax); }
    function check(id, label, state, detail, count, total, examples) {
      checks.push({ id: id, label: label, state: state, detail: detail,
        count: count == null ? null : count, total: total == null ? null : total, examples: ex(examples || []) });
    }
    function issue(sev, code, message, ref, hint) {
      issues.push({ severity: sev, code: code, message: message, ref: ref || '', hint: hint || '' });
    }
    function dupScan(list, keyFn) {
      var seen = {}, dups = [];
      list.forEach(function (x) {
        var k = keyFn(x); if (!k) return;
        if (seen[k]) { if (dups.indexOf(k) < 0) dups.push(k); } else seen[k] = 1;
      });
      return dups;
    }
    function partySet(list) {
      var s = { byId: {}, byName: {} };
      list.forEach(function (p) {
        if (!p) return;
        if (txt(p.id)) s.byId[txt(p.id)] = 1;
        if (normName(p.name)) s.byName[normName(p.name)] = 1;
      });
      return s;
    }
    var custSet = partySet(customers), supSet = partySet(suppliers);

    /* --- اكتمال الأصناف --- */
    var badItem = [], noCost = [], noPrice = [], noStock = [], negStock = [], noSupplier = [], orphanSupplier = [];
    var supLinked = 0, supTotal = 0;
    items.forEach(function (it) {
      if (!it) return;
      var tag = txt(it.name) || txt(it.id) || txt(it.sku) || '(صنف من غير اسم/كود)';
      if (!txt(it.name) || !(txt(it.id) || txt(it.sku))) badItem.push(tag);
      if (!hasNum(it.cost) || num(it.cost) <= 0) noCost.push(tag);
      if (!hasNum(it.price) || num(it.price) <= 0) noPrice.push(tag);
      if (!hasNum(it.stock)) noStock.push(tag);
      else if (num(it.stock) < 0) negStock.push(tag + ' (' + num(it.stock) + ')');
      var sup = txt(it.supplierId || it.supplier);
      if (!sup) noSupplier.push(tag);
      else {
        supTotal++;
        if (supSet.byId[sup] || supSet.byName[normName(sup)]) supLinked++;
        else orphanSupplier.push(tag + ' ← «' + sup + '»');
      }
    });
    var dupItemIds = dupScan(items, function (i) { return txt(i && i.id); });
    var dupSkus = Object.keys(idx.dupRefs);
    if (!items.length) {
      check('items', 'الأصناف والمخزون', 'off', 'ناقص بيانات — لسه مفيش أصناف مسجلة', 0, 0);
      issue('warn', 'items-empty', 'مفيش أصناف مسجلة، فالمبيعات مش هتتربط بمخزون ولا تكلفة.', '', 'سجّل الأصناف أو استوردها من ملف.');
    } else {
      var itemBad = badItem.length + negStock.length + dupItemIds.length;
      check('items', 'اكتمال الأصناف',
        itemBad ? 'bad' : (noCost.length || noPrice.length || noStock.length || dupSkus.length ? 'warn' : 'ok'),
        items.length + ' صنف · ' + (items.length - noCost.length) + ' بتكلفة · ' + (items.length - noPrice.length) + ' بسعر بيع' +
          (negStock.length ? ' · ' + negStock.length + ' مخزونه بالسالب' : '') +
          (dupItemIds.length ? ' · ' + dupItemIds.length + ' كود مكرر' : ''),
        items.length - Math.max(noCost.length, noPrice.length), items.length,
        ex(badItem.concat(negStock, noCost)));
      if (badItem.length) issue('error', 'item-identity', badItem.length + ' صنف من غير اسم أو كود (id/sku) — مش هيتربط بأي بيع.', ex(badItem).join('، '), 'كمّل الاسم والكود لكل صنف.');
      if (negStock.length) issue('error', 'item-negative-stock', negStock.length + ' صنف مخزونه بالسالب — البيع اتسجل من غير رصيد أو الاستلام ناقص.', ex(negStock).join('، '), 'راجع الاستلامات أو اعمل جرد وصحّح الرصيد.');
      if (dupItemIds.length) issue('error', 'item-duplicate-id', 'كود صنف مكرر: ' + ex(dupItemIds).join('، ') + ' — الربط هيروح لأول واحد بس.', ex(dupItemIds).join('، '), 'ادّي كل صنف كود فريد وادمج المكرر.');
      if (dupSkus.length) issue('warn', 'item-duplicate-ref', 'مرجع (sku/barcode) مشترك بين أكثر من صنف: ' + ex(dupSkus).join('، ') + '.', ex(dupSkus).join('، '), 'خلّي الباركود/الـsku فريد لكل صنف.');
      if (noCost.length) issue('warn', 'item-no-cost', noCost.length + ' صنف من غير تكلفة — هامشه هيطلع متفائل غلط.', ex(noCost).join('، '), 'سجّل تكلفة الشراء لكل صنف.');
      if (noPrice.length) issue('warn', 'item-no-price', noPrice.length + ' صنف من غير سعر بيع.', ex(noPrice).join('، '), 'سجّل سعر البيع.');
      if (noStock.length) issue('warn', 'item-no-stock', noStock.length + ' صنف رصيده مش مسجل (مش صفر مؤكد).', ex(noStock).join('، '), 'سجّل الرصيد الحالي أو اعمل جرد.');
    }
    check('item-supplier', 'ربط الأصناف بالموردين',
      !items.length ? 'off' : orphanSupplier.length ? 'bad' : (noSupplier.length ? 'warn' : 'ok'),
      !items.length ? 'مفيش أصناف' : supLinked + '/' + supTotal + ' صنف مربوط بمورد مسجل' +
        (noSupplier.length ? ' · ' + noSupplier.length + ' من غير مورد' : '') +
        (orphanSupplier.length ? ' · ' + orphanSupplier.length + ' مورده مش في ملف الموردين' : ''),
      supLinked, supTotal, ex(orphanSupplier.concat(noSupplier)));
    if (orphanSupplier.length) issue('error', 'item-supplier-orphan', orphanSupplier.length + ' صنف مربوط بمورد مش موجود في ملف الموردين — طلب الشراء مش هيعرف يروح لمين.', ex(orphanSupplier).join('، '), 'ضيف المورد في ملفه أو صحّح اسم/كود المورد على الصنف.');
    if (items.length && noSupplier.length) issue('warn', 'item-no-supplier', noSupplier.length + ' صنف من غير مورد — خطة الشراء مش هتجمعه مع طلب مورد.', ex(noSupplier).join('، '), 'اربط كل صنف بمورده.');

    /* --- حقول القرار الموسعة: عروض موردين/أرصدة فروع/دفعات (بتتفحص بس لو موجودة) --- */
    var dfItems = 0, dfBadOffers = [], dfBranchMismatch = [], dfBatchMismatch = [], dfExpired = [], dfOverCap = [];
    items.forEach(function (it) {
      if (!it) return;
      var df = decisionFields(it, { today: today });
      if (!df.supplierOffers.length && !df.branchStock.length && !df.batches.length) return;
      dfItems++;
      var tag = txt(it.name) || txt(it.id) || '(صنف)';
      df.supplierOffers.forEach(function (o) {
        if (!o.supplier || o.cost == null || !(o.cost > 0))
          dfBadOffers.push(tag + ' ← عرض ' + (o.supplier || 'من غير مورد') + (o.cost == null ? ' من غير تكلفة' : ''));
      });
      if (df.branchStock.length) {
        var bSum = df.branchStock.reduce(function (a, b) { return a + b.stock; }, 0);
        if (hasNum(it.stock) && Math.abs(bSum - num(it.stock)) > 0.001)
          dfBranchMismatch.push(tag + ': مجموع الفروع ' + bSum + ' ≠ رصيد الصنف ' + num(it.stock));
        df.branchStock.forEach(function (b) {
          if (b.capacityTotal != null && b.stock > b.capacityTotal)
            dfOverCap.push(tag + ' / ' + b.name + ': رصيد ' + b.stock + ' فوق سعة ' + b.capacityTotal);
        });
      }
      if (df.batches.length) {
        var qSum = df.batches.reduce(function (a, b) { return a + b.qty; }, 0);
        var refStock = df.branchStock.length
          ? df.branchStock.reduce(function (a, b) { return a + b.stock; }, 0)
          : (hasNum(it.stock) ? num(it.stock) : null);
        if (refStock != null && Math.abs(qSum - refStock) > 0.001)
          dfBatchMismatch.push(tag + ': مجموع الدفعات ' + qSum + ' ≠ الرصيد ' + refStock);
        var expQty = df.batches.filter(function (b) { return b.expiryDays != null && b.expiryDays < 0; })
          .reduce(function (a, b) { return a + b.qty; }, 0);
        if (expQty > 0) dfExpired.push(tag + ': ' + expQty + ' وحدة منتهية الصلاحية');
      }
    });
    if (dfItems) {
      var dfBad = dfBadOffers.length + dfOverCap.length;
      var dfWarn = dfBranchMismatch.length + dfBatchMismatch.length + dfExpired.length;
      check('decision-fields', 'عروض الموردين والفروع والدفعات',
        dfBad ? 'bad' : dfWarn ? 'warn' : 'ok',
        dfItems + ' صنف بحقول موسعة' +
          (dfBadOffers.length ? ' · ' + dfBadOffers.length + ' عرض ناقص مورد/تكلفة' : '') +
          (dfBranchMismatch.length ? ' · ' + dfBranchMismatch.length + ' مجموع فروعه مش مطابق رصيده' : '') +
          (dfBatchMismatch.length ? ' · ' + dfBatchMismatch.length + ' مجموع دفعاته مش مطابق رصيده' : '') +
          (dfExpired.length ? ' · ' + dfExpired.length + ' فيه دفعات منتهية' : '') +
          (!dfBad && !dfWarn ? ' · كلها متطابقة' : ''),
        dfItems, items.length,
        ex(dfBadOffers.concat(dfBranchMismatch, dfBatchMismatch, dfExpired, dfOverCap)));
      if (dfBadOffers.length) issue('error', 'offer-incomplete',
        'عروض موردين ناقصة (مورد أو تكلفة): ' + ex(dfBadOffers).join('، ') + ' — العرض الناقص بيستبعد من اختيار المورد.',
        ex(dfBadOffers).join('، '), 'كمّل المورد وتكلفة الوحدة لكل عرض.');
      if (dfOverCap.length) issue('error', 'branch-over-capacity',
        'رصيد فرع فوق سعته المسجلة: ' + ex(dfOverCap).join('، ') + ' — سعة الشراء للفرع هتبقى صفر لحد ما يفضى.',
        ex(dfOverCap).join('، '), 'صحّح السعة أو انقل الزيادة لفرع/مخزن تاني.');
      if (dfBranchMismatch.length) issue('warn', 'branch-stock-mismatch',
        'مجموع أرصدة الفروع مش مطابق رصيد الصنف: ' + ex(dfBranchMismatch).join('، ') + ' — القرار بيعتبر مجموع الفروع هو المرجع.',
        ex(dfBranchMismatch).join('، '), 'وحّد الرصيد: يا تعدّل أرصدة الفروع يا رصيد الصنف.');
      if (dfBatchMismatch.length) issue('warn', 'batch-qty-mismatch',
        'مجموع كميات الدفعات مش مطابق الرصيد: ' + ex(dfBatchMismatch).join('، ') + ' — الجزء من غير دفعة بيتحسب غير منتهي.',
        ex(dfBatchMismatch).join('، '), 'سجّل الدفعات الناقصة أو صحّح الكميات بعد جرد.');
      if (dfExpired.length) issue('warn', 'batch-expired',
        'دفعات منتهية الصلاحية لسه في الرصيد: ' + ex(dfExpired).join('، ') + ' — بتتخصم من القابل للبيع في القرار.',
        ex(dfExpired).join('، '), 'اعزل المنتهي من الرصيد القابل للبيع وسجّل إعدامه/مرتجعه.');
    }

    /* --- العملاء والموردين: اكتمال وتكرار --- */
    [['customers', 'العملاء', customers], ['suppliers', 'الموردين', suppliers]].forEach(function (cfg) {
      var list = cfg[2], noName = [], noPhone = [];
      list.forEach(function (p) {
        if (!p) return;
        if (!txt(p.name)) noName.push(txt(p.id) || '(من غير اسم)');
        else if (!txt(p.phone)) noPhone.push(txt(p.name));
      });
      var dupIds = dupScan(list, function (p) { return txt(p && p.id); });
      var dupNames = dupScan(list, function (p) { return normName(p && p.name); });
      check(cfg[0], 'ملف ' + cfg[1],
        !list.length ? 'off' : (noName.length || dupIds.length ? 'bad' : (dupNames.length || noPhone.length ? 'warn' : 'ok')),
        !list.length ? 'ناقص بيانات — الملف فاضي' : list.length + ' سجل · ' + (list.length - noPhone.length) + ' برقم تليفون' +
          (dupNames.length ? ' · ' + dupNames.length + ' اسم مكرر' : ''),
        list.length - noName.length, list.length, ex(noName.concat(noPhone)));
      if (!list.length) issue('warn', cfg[0] + '-empty', 'ملف ' + cfg[1] + ' فاضي — أي اسم في فاتورة هيبقى غير مربوط.', '', 'سجّل ' + cfg[1] + ' أو استوردهم.');
      if (noName.length) issue('error', cfg[0] + '-no-name', noName.length + ' سجل في ' + cfg[1] + ' من غير اسم.', ex(noName).join('، '), 'كمّل الاسم أو امسح السجل الفاضي.');
      if (dupIds.length) issue('error', cfg[0] + '-duplicate-id', 'كود مكرر في ' + cfg[1] + ': ' + ex(dupIds).join('، ') + '.', ex(dupIds).join('، '), 'ادمج السجلات المكررة في سجل واحد.');
      if (dupNames.length) issue('warn', cfg[0] + '-duplicate-name', 'اسم مكرر في ' + cfg[1] + ' (' + dupNames.length + ') — الربط بالاسم ممكن يروح للسجل الغلط.', '', 'ميّز الأسماء أو ادمج المكرر فعلًا.');
      if (list.length && noPhone.length) issue('warn', cfg[0] + '-no-phone', noPhone.length + ' من ' + cfg[1] + ' من غير رقم تليفون — المتابعة والتحصيل أصعب.', ex(noPhone).join('، '), 'ضيف رقم التليفون عند أول تعامل.');
    });

    /* --- ربط المبيعات: أسطر/عملاء/تواريخ/ازدواج --- */
    var linesTotal = 0, linesLinked = 0, orphanLines = [], orphanRefs = {}, noRefLines = 0;
    var custRows = 0, custLinked = 0, custOrphans = {};
    var noDate = [], badDate = [], futureDate = [], zeroRows = [], noCostRows = [], badQtyLines = 0;
    var lastSale = '', replaced = 0;
    rows.forEach(function (r) {
      var d = validDay(r.date);
      if (!txt(r.date)) noDate.push(r.id || '(من غير رقم)');
      else if (!d) badDate.push((r.id || '?') + ' (' + txt(r.date) + ')');
      else {
        if (d > today) futureDate.push((r.id || '?') + ' (' + d + ')');
        if (d > lastSale) lastSale = d;
      }
      if (!(num(r.total) > 0)) zeroRows.push(r.id || '(من غير رقم)');
      if (!r.costKnown) noCostRows.push(r.id || '(من غير رقم)');
      var cn = normName(r.customer);
      if (cn && cn !== normName('عميل نقدي') && cn !== normName('نقدي')) {
        custRows++;
        if ((r.customerId && custSet.byId[txt(r.customerId)]) || custSet.byName[cn]) custLinked++;
        else custOrphans[txt(r.customer)] = (custOrphans[txt(r.customer)] || 0) + 1;
      }
      (r.lines || []).forEach(function (l) {
        linesTotal++;
        if (!(num(l.qty) > 0)) badQtyLines++;
        if (l.linked || (l.itemId && idx.byRef[txt(l.itemId)])) linesLinked++;
        else if (txt(l.sku) || txt(l.itemId)) {
          var ref = txt(l.sku || l.itemId);
          orphanRefs[ref] = (orphanRefs[ref] || 0) + 1;
          if (orphanLines.length < exMax) orphanLines.push((r.id || '?') + ': «' + (l.name || ref) + '» (' + ref + ')');
        } else {
          noRefLines++;
          if (orphanLines.length < exMax) orphanLines.push((r.id || '?') + ': «' + (l.name || 'بند من غير اسم') + '» من غير كود');
        }
      });
    });
    var rawOrders = Array.isArray(D.orders) ? D.orders : [];
    var dupOrders = dupScan(rawOrders, function (o) { return txt(o && o.id); });
    var orderIds = {}; rawOrders.forEach(function (o) { if (o && txt(o.id)) orderIds[txt(o.id)] = 1; });
    var invRows = rows.filter(function (r) { return r.src === 'invoice'; });
    var orphanOrderLinks = invRows.filter(function (r) { return r.orderId && !orderIds[r.orderId]; })
      .map(function (r) { return r.id + ' ← طلب ' + r.orderId; });
    replaced = invRows.filter(function (r) { return r.orderId && orderIds[r.orderId]; }).length;
    var orphanRefList = Object.keys(orphanRefs).sort(function (a, b) { return orphanRefs[b] - orphanRefs[a]; })
      .map(function (k) { return k + ' ×' + orphanRefs[k]; });
    var orphanLineCount = linesTotal - linesLinked;

    check('sales-link', 'ربط أسطر البيع بالأصناف',
      !linesTotal ? 'off' : orphanLineCount ? (linesLinked ? 'warn' : 'bad') : 'ok',
      !linesTotal ? 'مفيش أسطر بيع مسجلة' : linesLinked + '/' + linesTotal + ' سطر مربوط بصنف' +
        (orphanLineCount ? ' · ' + orphanLineCount + ' سطر مش مربوط (طلبه مش هيتحسب للصنف)' : ''),
      linesLinked, linesTotal, orphanLines);
    if (orphanRefList.length) issue('error', 'sale-line-orphan-ref',
      'أسطر بيع بكود صنف مش موجود في الأصناف: ' + ex(orphanRefList).join('، ') + ' — طلب الصنف ده بيختفي من التوقع.',
      ex(orphanLines).join('، '), 'ضيف الصنف بنفس الكود أو صحّح الكود على الفاتورة/الطلب.');
    if (noRefLines) issue('warn', 'sale-line-no-ref',
      noRefLines + ' سطر بيع من غير كود واسمه مش مطابق لصنف مسجل — بيتحسب في الإيراد بس مش في طلب صنف.',
      ex(orphanLines).join('، '), 'اختار الصنف من القائمة وقت البيع بدل كتابة الاسم حر.');
    check('sales-customer', 'ربط البيع بالعملاء',
      !custRows ? 'off' : custLinked === custRows ? 'ok' : (custLinked ? 'warn' : 'bad'),
      !custRows ? 'مفيش بيع آجل/باسم عميل (كله نقدي أو فاضي)' : custLinked + '/' + custRows + ' عملية مربوطة بعميل مسجل' +
        (Object.keys(custOrphans).length ? ' · ' + Object.keys(custOrphans).length + ' اسم مش في ملف العملاء' : ''),
      custLinked, custRows, ex(Object.keys(custOrphans)));
    if (Object.keys(custOrphans).length) issue('warn', 'sale-customer-orphan',
      'أسماء عملاء في البيع مش في ملف العملاء: ' + ex(Object.keys(custOrphans)).join('، ') + ' — ديونهم ومتابعتهم مش هتتجمع في ملف.',
      ex(Object.keys(custOrphans)).join('، '), 'ضيفهم في ملف العملاء بنفس الاسم أو صحّح الاسم في الفاتورة.');
    var dateBad = noDate.length + badDate.length + futureDate.length;
    check('sales-dates', 'تواريخ البيع',
      !rows.length ? 'off' : dateBad ? 'bad' : 'ok',
      !rows.length ? 'مفيش بيع مسجل' : rows.length + ' عملية بيع' +
        (noDate.length ? ' · ' + noDate.length + ' من غير تاريخ' : '') +
        (badDate.length ? ' · ' + badDate.length + ' تاريخها مش سليم' : '') +
        (futureDate.length ? ' · ' + futureDate.length + ' بتاريخ في المستقبل' : '') +
        (!dateBad ? ' · كلها بتاريخ سليم' : ''),
      rows.length - dateBad, rows.length, ex(noDate.concat(badDate, futureDate)));
    if (noDate.length) issue('error', 'sale-no-date', noDate.length + ' عملية بيع من غير تاريخ — بره أي فترة (شهر/90 يوم) فمش هتظهر في التقارير الزمنية.', ex(noDate).join('، '), 'سجّل تاريخ كل فاتورة/طلب.');
    if (badDate.length) issue('error', 'sale-bad-date', 'تواريخ بيع مش سليمة: ' + ex(badDate).join('، ') + '.', ex(badDate).join('، '), 'صحّح التاريخ بصيغة يوم/شهر/سنة سليمة.');
    if (futureDate.length) issue('error', 'sale-future-date', 'بيع بتاريخ في المستقبل: ' + ex(futureDate).join('، ') + ' — غالبًا تاريخ جهاز أو إدخال غلط.', ex(futureDate).join('، '), 'راجع تاريخ الجهاز وصحّح تاريخ العملية.');
    check('sales-values', 'قيم البيع والتكلفة',
      !rows.length ? 'off' : (zeroRows.length || badQtyLines ? 'warn' : (noCostRows.length ? 'warn' : 'ok')),
      !rows.length ? 'مفيش بيع مسجل' : rows.length + ' عملية · ' + (rows.length - noCostRows.length) + ' بتكلفة معروفة' +
        (zeroRows.length ? ' · ' + zeroRows.length + ' إجماليها صفر/سالب' : '') +
        (badQtyLines ? ' · ' + badQtyLines + ' سطر كميته صفر/سالبة' : ''),
      rows.length - noCostRows.length, rows.length, ex(zeroRows.concat(noCostRows)));
    if (zeroRows.length) issue('warn', 'sale-zero-total', zeroRows.length + ' عملية بيع إجماليها صفر أو سالب — خصم كامل ولا إدخال ناقص؟', ex(zeroRows).join('، '), 'راجع بنودها وأسعارها.');
    if (badQtyLines) issue('warn', 'sale-bad-qty', badQtyLines + ' سطر بيع كميته صفر أو سالبة (مرتجع لازم يبقى مستند مرتجع مش كمية سالبة).', '', 'صحّح الكمية أو سجّل المرتجع في مكانه.');
    if (noCostRows.length) issue('warn', 'sale-no-cost', noCostRows.length + ' عملية بيع تكلفتها مش معروفة — هامشها مش محسوب صح.', ex(noCostRows).join('، '), 'اربط البنود بأصناف ليها تكلفة.');
    check('sales-dup', 'ازدواج البيع',
      dupOrders.length || orphanOrderLinks.length ? 'warn' : 'ok',
      (dupOrders.length ? dupOrders.length + ' رقم طلب مكرر في الدفتر (بيتحسب مرة واحدة في المبيعات) · ' : '') +
        (replaced ? replaced + ' طلب اتحول لفاتورة وبيتحسب من الفاتورة بس · ' : '') +
        (orphanOrderLinks.length ? orphanOrderLinks.length + ' فاتورة مربوطة بطلب مش موجود · ' : '') +
        (!dupOrders.length && !orphanOrderLinks.length ? 'مفيش ازدواج: كل طلب/فاتورة بيتحسب مرة واحدة' : ''),
      null, null, ex(dupOrders.concat(orphanOrderLinks)));
    if (dupOrders.length) issue('warn', 'order-duplicate-id', 'رقم طلب مكرر في الدفتر: ' + ex(dupOrders).join('، ') + ' — المبيعات بتحسب أول نسخة بس، والباقي محتاج مراجعة (مزامنة؟).', ex(dupOrders).join('، '), 'امسح النسخة المكررة أو غيّر رقم الطلب المختلف فعلًا.');
    if (orphanOrderLinks.length) issue('warn', 'invoice-order-orphan', 'فواتير مربوطة بطلبات مش في الدفتر: ' + ex(orphanOrderLinks).join('، ') + ' — الفاتورة بتتحسب عادي، بس أصلها مش متتبع.', ex(orphanOrderLinks).join('، '), 'اتأكد إن الطلب ما اتمسحش، أو فك الربط.');

    /* --- الحداثة: آخر بيع/شراء/تحديث --- */
    function fresh(label, date, source, staleDays, emptyDetail) {
      if (!date) return { label: label, date: '', daysAgo: null, source: source || '', state: 'off', detail: emptyDetail };
      var ago = Math.round(dayNum(today) - dayNum(date));
      return { label: label, date: date, daysAgo: ago, source: source || '',
        state: ago < 0 ? 'bad' : ago <= staleDays ? 'ok' : 'warn',
        detail: ago < 0 ? 'التاريخ في المستقبل (' + date + ')'
          : ago === 0 ? 'النهاردة (' + date + ')'
          : 'من ' + ago + ' يوم (' + date + ')' + (ago > staleDays ? ' — أقدم من حد الحداثة ' + staleDays + ' يوم' : '') };
    }
    var purchases = Array.isArray(opts.purchases) ? opts.purchases
      : (Array.isArray(D.purchases) ? D.purchases : Array.isArray(D.pos) ? D.pos
        : Array.isArray(D.purchaseOrders) ? D.purchaseOrders : null);
    var lastPurchase = '', purchaseSource = '';
    if (purchases) {
      purchases.forEach(function (p) {
        if (!p || CANCELLED[txt(p.status)]) return;
        var d = validDay(p.date || p.at || p.receivedAt);
        if (d && d > lastPurchase) { lastPurchase = d; purchaseSource = 'أوامر/فواتير شراء مسجلة'; }
      });
    }
    if (!lastPurchase) {
      items.concat(suppliers).forEach(function (x) {
        var d = x && validDay(x.lastPurchase || x.lastBuy || x.lastOrderAt);
        if (d && d > lastPurchase) { lastPurchase = d; purchaseSource = 'حقل آخر شراء على الصنف/المورد'; }
      });
    }
    var lastUpdate = '', updateSource = '';
    [[D.updatedAt, 'ختم تحديث البيانات'], [D.modifiedAt, 'ختم تحديث البيانات']].forEach(function (c) {
      var d = validDay(c[0]); if (d && d > lastUpdate) { lastUpdate = d; updateSource = c[1]; }
    });
    items.forEach(function (it) {
      var d = it && validDay(it.updatedAt);
      if (d && d > lastUpdate) { lastUpdate = d; updateSource = 'آخر تعديل صنف'; }
    });
    if (!lastUpdate && validDay(D.created)) { lastUpdate = validDay(D.created); updateSource = 'تاريخ إنشاء البيانات (مفيش ختم تحديث)'; }
    var freshness = {
      lastSale: fresh('آخر بيع', lastSale, rows.length ? 'طلبات + فواتير كاشير/يدوية' : '',
        num(opts.staleSaleDays) || 7, rows.length ? 'فيه بيع بس من غير تاريخ سليم' : 'مفيش بيع مسجل لسه'),
      lastPurchase: fresh('آخر شراء', lastPurchase, purchaseSource,
        num(opts.stalePurchaseDays) || 45, purchases ? 'مصدر الشراء مربوط بس فاضي' : 'مصدر الشراء مش مربوط بفحص الجودة (أوامر الشراء مش مصدّرة من CRM)'),
      lastUpdate: fresh('آخر تحديث', lastUpdate, updateSource,
        num(opts.staleUpdateDays) || 30, 'مفيش تاريخ تحديث/إنشاء معروف')
    };
    ['lastSale', 'lastPurchase', 'lastUpdate'].forEach(function (k) {
      var f = freshness[k];
      check('fresh-' + k, f.label, f.state,
        f.detail + (f.source ? ' · المصدر: ' + f.source : ''), null, null, []);
      if (f.state === 'warn') issue('warn', 'stale-' + k, f.label + ' ' + f.detail + ' — القرارات ممكن تبقى على بيانات قديمة.', f.date,
        k === 'lastSale' ? 'سجّل مبيعات الفترة اللي فاتت أو اتأكد إن المحل كان قافل فعلًا.'
          : k === 'lastPurchase' ? 'سجّل آخر استلام/فاتورة شراء.' : 'حدّث الأصناف والأرصدة قبل الاعتماد على الخطة.');
      if (f.state === 'off' && k !== 'lastPurchase') issue('warn', 'missing-' + k, f.label + ': ' + f.detail + '.', '', 'سجّل أول عملية عشان الحداثة تتقاس.');
    });

    var errors = issues.filter(function (i) { return i.severity === 'error'; }).length;
    var warns = issues.length - errors;
    var score = Math.max(0, 100 - Math.min(56, errors * 8) - Math.min(30, warns * 3));
    if (!items.length && !rows.length) score = Math.min(score, 20);
    return {
      ok: errors === 0, score: score,
      grade: score >= 90 ? 'ممتازة' : score >= 75 ? 'كويسة' : score >= 55 ? 'محتاجة شغل' : 'ضعيفة',
      at: new Date().toISOString(), today: today,
      counts: { items: items.length, customers: customers.length, suppliers: suppliers.length,
        orders: rawOrders.length, invoices: invRows.length, salesRows: rows.length, lines: linesTotal },
      linkage: {
        linesLinked: linesLinked, linesTotal: linesTotal,
        linesPct: linesTotal ? Math.round(linesLinked / linesTotal * 100) : null,
        orphanRefs: orphanRefList.slice(0, 20), noRefLines: noRefLines,
        itemSupplierLinked: supLinked, itemSupplierTotal: supTotal,
        customerLinked: custLinked, customerTotal: custRows,
        replacedOrders: replaced, duplicateOrders: dupOrders
      },
      freshness: freshness, checks: checks, issues: issues,
      errors: errors, warnings: warns
    };
  }

  /* ===== حقول قرار موسعة على الصنف: عقد بيانات واحد مع js__decision.js =====
     supplierOffers: [{supplierId|supplier|vendor, cost|unitCost|price, lead|leadDays,
       moq|minOrderQty, packSize, supplierFixedCost|fixedCost, lineFixedCost,
       shelfLifeDays, priceBreaks:[{minQty,cost|discountPct|discount}]}]
     branchStock: [{branchId|id|branch, stock|qty, daily?, capacityTotal|maxStock|capacity,
       capacityLeft?}] أو خريطة {branchId: qty|{...}} — مرجع تقسيم الرصيد لو موجودة.
     batches: [{id|batchNo|lotNo, qty|stock, expiryDays|expiryDate|expiry, branchId?}]
     طاقة: size|volumePerUnit|spacePerUnit، minutesPerUnit، energyPerUnit|kwhPerUnit،
       maxOrderQty، capacityLeft|capacityTotal.
     decisionFields بيطبّع الشكل بس (من غير تعديل الصنف ولا حساب قرار) —
     الاختيار والحساب في QDecision.prepareItems/plan/solve. */
  function pickF(o, keys) {
    if (!o) return null;
    for (var i = 0; i < keys.length; i++) if (o[keys[i]] != null && o[keys[i]] !== '') return o[keys[i]];
    return null;
  }
  function expiryDaysOf(b, today) {
    var d = pickF(b, ['expiryDays', 'daysToExpiry', 'shelfDaysLeft']);
    if (d != null) return num(d);
    var dateRaw = pickF(b, ['expiryDate', 'expireDate', 'bestBefore', 'expiry']);
    if (typeof dateRaw === 'number') return dateRaw;
    var s = validDay(dateRaw);
    if (!s) return null;
    var nowD = new Date();
    var localToday = nowD.getFullYear() + '-' + String(nowD.getMonth() + 1).padStart(2, '0') + '-' + String(nowD.getDate()).padStart(2, '0');
    var t = validDay(today) || localToday;
    return t ? Math.round(dayNum(s) - dayNum(t)) : null;
  }
  function decisionFields(it, opts) {
    it = it || {}; opts = opts || {};
    var offersRaw = pickF(it, ['supplierOffers', 'supplierOptions', 'vendorOffers', 'offers']);
    var supplierOffers = (Array.isArray(offersRaw) ? offersRaw : [])
      .filter(function (o) { return o && typeof o === 'object'; }).map(function (o) {
        var sup = pickF(o, ['supplierId', 'supplier', 'vendorId', 'vendor', 'name']);
        var cost = pickF(o, ['cost', 'unitCost', 'price']);
        var lead = pickF(o, ['lead', 'leadDays', 'deliveryDays']);
        var pack = pickF(o, ['packSize', 'pack']);
        var shelf = pickF(o, ['shelfLifeDays', 'shelfLife']);
        var maxQ = pickF(o, ['maxQty', 'maxOrderQty']);
        var breaksRaw = pickF(o, ['priceBreaks', 'discountTiers', 'quantityDiscounts']);
        return {
          supplier: sup == null ? null : String(sup),
          name: pickF(o, ['supplierName', 'name']) || (sup == null ? null : String(sup)),
          cost: cost == null ? null : Math.max(0, num(cost)),
          lead: lead == null ? null : Math.max(0, num(lead)),
          moq: Math.max(0, Math.ceil(num(pickF(o, ['moq', 'minOrder', 'minOrderQty', 'minimumOrder']), 0))),
          packSize: pack == null ? null : Math.max(1, Math.floor(num(pack, 1))),
          supplierFixedCost: Math.max(0, num(pickF(o, ['supplierFixedCost', 'fixedCost', 'orderFixedCost']), 0)),
          lineFixedCost: Math.max(0, num(pickF(o, ['lineFixedCost']), 0)),
          shelfLifeDays: shelf == null ? null : Math.max(0, num(shelf)),
          maxQty: maxQ == null ? null : Math.max(0, Math.floor(num(maxQ))),
          priceBreaks: (Array.isArray(breaksRaw) ? breaksRaw : []).map(function (b) {
            if (!b || typeof b !== 'object') return null;
            var minQty = Math.ceil(num(pickF(b, ['minQty', 'qty', 'from', 'threshold']), 0));
            var bc = pickF(b, ['cost', 'unitCost', 'price']);
            var pct = pickF(b, ['discountPct', 'discountPercent', 'pct']);
            var disc = pickF(b, ['discount', 'discountEGP']);
            if (!(minQty > 0) || (bc == null && pct == null && disc == null)) return null;
            return { minQty: minQty, cost: bc == null ? null : Math.max(0, num(bc)),
              discountPct: pct == null ? null : num(pct), discount: disc == null ? null : num(disc) };
          }).filter(Boolean).sort(function (a, b) { return a.minQty - b.minQty; })
        };
      });
    var branchRaw = pickF(it, ['branchStock', 'stockByBranch', 'branchStocks', 'warehouseStock']);
    var branchList = [];
    if (Array.isArray(branchRaw)) branchList = branchRaw.map(function (b) { return { key: null, b: b }; });
    else if (branchRaw && typeof branchRaw === 'object')
      branchList = Object.keys(branchRaw).map(function (k) {
        return { key: k, b: (branchRaw[k] && typeof branchRaw[k] === 'object') ? branchRaw[k] : { stock: branchRaw[k] } };
      });
    var branchStock = branchList.filter(function (x) { return x.b && typeof x.b === 'object'; }).map(function (x) {
      var b = x.b;
      var id = pickF(b, ['branchId', 'id', 'branch', 'warehouseId', 'warehouse']) || x.key;
      var stock = Math.max(0, num(pickF(b, ['stock', 'qty', 'onHand']), 0));
      var daily = pickF(b, ['daily', 'dailySales', 'salesPerDay']);
      var total = pickF(b, ['capacityTotal', 'maxStock', 'totalCapacity', 'capacity']);
      var left = pickF(b, ['capacityLeft', 'remainingCapacity']);
      return { branchId: id == null ? null : String(id),
        name: pickF(b, ['name', 'branchName', 'warehouseName']) || (id == null ? null : String(id)),
        stock: stock, daily: daily == null ? null : Math.max(0, num(daily)),
        capacityTotal: total == null ? null : Math.max(0, num(total)),
        capacityLeft: left != null ? Math.max(0, num(left))
          : total != null ? Math.max(0, num(total) - stock) : null };
    }).filter(function (b) { return b.branchId; });
    var batchesRaw = pickF(it, ['batches', 'lots', 'batchStock']);
    var batches = (Array.isArray(batchesRaw) ? batchesRaw : [])
      .filter(function (b) { return b && typeof b === 'object'; }).map(function (b) {
        var br = pickF(b, ['branchId', 'branch', 'warehouseId', 'warehouse']);
        return { id: pickF(b, ['id', 'batchNo', 'lotNo', 'lot']),
          qty: Math.max(0, num(pickF(b, ['qty', 'stock', 'onHand']), 0)),
          expiryDays: expiryDaysOf(b, opts.today),
          branchId: br == null ? null : String(br) };
      });
    var sizeRaw = pickF(it, ['size', 'volumePerUnit', 'spacePerUnit', 'volume']);
    var energyRaw = pickF(it, ['energyPerUnit', 'kwhPerUnit', 'energyKwhPerUnit']);
    var maxRaw = pickF(it, ['maxOrderQty', 'maxBuy']);
    var leftRaw = pickF(it, ['capacityLeft', 'remainingCapacity']);
    var totalRaw = pickF(it, ['capacityTotal', 'maxStock']);
    return { supplierOffers: supplierOffers, branchStock: branchStock, batches: batches,
      capacity: {
        size: sizeRaw == null ? 1 : Math.max(0, num(sizeRaw)),
        minutesPerUnit: Math.max(0, num(pickF(it, ['minutesPerUnit', 'prepMinutesPerUnit', 'handlingMinutesPerUnit']), 0)),
        energyPerUnit: energyRaw == null ? null : Math.max(0, num(energyRaw)),
        maxOrderQty: maxRaw == null ? null : Math.max(0, Math.floor(num(maxRaw))),
        capacityLeft: leftRaw == null ? null : Math.max(0, num(leftRaw)),
        capacityTotal: totalRaw == null ? null : Math.max(0, num(totalRaw))
      } };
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
    /* توصيل حاسبة إعادة الطلب بمصادر حقيقية: بيع/يوم من فواتير آخر 30 يوم
       (ملغية مستبعدة في salesRows، مرتجع بإشعارات دائنة بينقص)، مدة توريد من
       الصنف أو مورده، صلاحية من الصنف/التشغيلات. daily/lead المخزنة على صنف
       الكاشير ثابتة (0/غير موجودة) فممنوع الاعتماد عليها وحدها. */
    (function deriveReorder() {
      var from = todayISO(-29), net = {}, idx = itemIndex(D.items);
      rows.forEach(function (row) {
        if (!row || !row.date || row.date < from || row.date > today) return;
        (row.lines || []).forEach(function (l) {
          if (l && l.itemId) net[l.itemId] = (net[l.itemId] || 0) + num(l.qty);
        });
      });
      try {
        var cns = (window.QRetail && window.QRetail.creditNotes) ? (window.QRetail.creditNotes() || []) : [];
        cns.forEach(function (cn) {
          var day = '';
          try { day = window.QDay ? window.QDay.iso(new Date(cn.at)) : String(cn.at || '').slice(0, 10); } catch (e) {}
          if (!day || day < from || day > today) return;
          (cn.lines || []).forEach(function (l) {
            var r = resolveItem(idx, [l.sku, l.itemId], l.label || l.name);
            if (r.linked) net[r.id] = (net[r.id] || 0) - num(l.qty);
          });
        });
      } catch (e) {}
      var supLead = {};
      (D.suppliers || []).forEach(function (sp) {
        if (sp && hasNum(sp.lead)) { supLead[txt(sp.id)] = num(sp.lead); supLead[txt(sp.name)] = num(sp.lead); }
      });
      D.items.forEach(function (i) {
        if (!i) return;
        var id = txt(i.id) || txt(i.sku);
        i.dailyCalc = Math.max(0, Math.round(((net[id] || 0) / 30) * 100) / 100);
        i.dailyWindow = 'آخر 30 يوم ÷ 30';
        if (hasNum(i.lead)) { i.leadCalc = num(i.lead); i.leadSource = 'من الصنف'; }
        else if (supLead[txt(i.supplier)] != null) { i.leadCalc = supLead[txt(i.supplier)]; i.leadSource = 'من المورد ' + txt(i.supplier); }
        else if (supLead[txt(i.supplierId)] != null) { i.leadCalc = supLead[txt(i.supplierId)]; i.leadSource = 'من المورد'; }
        else { i.leadCalc = null; i.leadSource = ''; }
        var exp = expiryDaysOf(i, today);
        try {
          var batches = decisionFields(i, { today: today }).batches || [];
          batches.forEach(function (b) { if (b.expiryDays != null && (exp == null || b.expiryDays < exp)) exp = b.expiryDays; });
        } catch (e) {}
        i.expiryDaysCalc = exp;
      });
    })();
    D.items.forEach(function (i) { if (i) i.days = coverage(i); });
    var low = D.items.filter(function (i) { return i.days < 7; });
    var stockVal = D.items.reduce(function (a, i) { return a + i.stock * i.cost; }, 0);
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
      var collected = rows.reduce(function (a, o) { return a + Math.max(0, (Number(o.total) || 0) - (Number(o.due) || 0)); }, 0);
      var expPaid = (D.expenses || []).reduce(function (a, x) { return a + Number(x.amount || 0); }, 0);
      if (collected || expPaid) {
        cash = Math.round(collected - expPaid); cashSource = 'computed';
        cashNote = 'محصّل ناقص مصروفات — المشتريات المدفوعة مش مسجلة';
      }
    }
    /* رقم «مستحق» واحد في التطبيق كله: لو ملف العملاء والموردين فيه سجلات، هو المرجع.
       مش بنجمع الاتنين — ده كان هيعمل حساب مزدوج. لو ملف CRM فاضي، بنرجع للحساب القديم. */
    var recv = Math.round(due), pay = Math.round(D.suppliers.reduce(function (a, s) { return a + s.balance; }, 0));
    try {
      var CRM = window.QCRM;
      if (CRM && CRM.totals) {
        var ct = CRM.totals();
        if (ct && ct.suppliers) pay = Math.round(ct.dueToSuppliers);
        if (ct && ct.customers) {
          /* ملف العملاء فيه الأرصدة الافتتاحية وديون الطلبات ودفتر التحصيل،
             بس مش فيه آجل فواتير الكاشير — بنضيفه من نفس صفوف المبيعات الموحدة.
             قبل كده وجود أي فاتورة كان بيصفّر المستحق كله لو الفاتورة مدفوعة. */
          var invDue = rows.filter(function (r) { return r.src === 'invoice' && r.due > 0; })
            .reduce(function (a, r) { return a + r.due; }, 0);
          recv = Math.round(ct.dueFromCustomers + invDue);
        }
      }
    } catch (e) {}
    return {
      revenue: Math.round(revenue), cost: Math.round(cost), margin: revenue ? (revenue - cost) / revenue : 0,
      ordersMonth: mOrders.length, receivables: recv, payables: pay,
      lowCount: low.length, stockValue: Math.round(stockVal), cash: cash,
      cashKnown: cash !== null, cashSource: cashSource, cashNote: cashNote,
      items: D.items.length, customers: D.customers.length, suppliers: D.suppliers.length,
      projects: D.projects.length, orders: rows.length, team: D.team.length,
      branches: (D.branches || []).length,
      expenses: Math.round((D.expenses || []).reduce(function (a, x) { return a + (x.amount || 0); }, 0)),
      profile: D.profile || null
    };
  }

  window.QD = { load: load, save: save, reset: reset, blank: blank, metrics: metrics, todayISO: todayISO, salesRows: salesRows, coverage: coverage,
    dataQuality: dataQuality, itemIndex: itemIndex, resolveItemId: resolveItemId,
    decisionFields: decisionFields };
})();
