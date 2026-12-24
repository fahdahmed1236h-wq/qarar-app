/* QARAR 2 — الأمان: PIN، صلاحيات بالأدوار، وسجل تعديلات لكل كتابة في التخزين. */
(function () {
  var KEY = 'security', AUD = 'audit', ACT = 'security.unlockAt';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function arDT(ts) { try { return window.QAr ? window.QAr.dateTime(new Date(ts).toISOString()) : ''; } catch (e) { return ''; } }
  function now() { return Date.now(); }

  var PERMS = [
    { k: 'money', t: 'يشوف الفلوس والأرباح', short: 'الفلوس' },
    { k: 'cashbox', t: 'يحرّك الخزنة ويقفّل الوردية', short: 'الخزنة' },
    { k: 'purchase', t: 'يعتمد فواتير ودفعات الموردين', short: 'فواتير الموردين' },
    { k: 'cancel', t: 'يلغي مستند معتمد', short: 'إلغاء مستند' },
    { k: 'stock', t: 'يعدّل المخزون والأسعار', short: 'المخزون' },
    { k: 'payroll', t: 'يشوف المرتبات', short: 'المرتبات' },
    { k: 'settings', t: 'الإعدادات والنسخ الاحتياطي', short: 'الإعدادات' },
    { k: 'otherBranches', t: 'يشوف فروع تانية', short: 'فروع تانية' },
    { k: 'export', t: 'يصدّر ويطبع البيانات', short: 'تصدير وطباعة' },
    { k: 'sensitive', t: 'يشوف الحساس (تكلفة، ربح، رقم كامل)', short: 'حساس' }
  ];
  var ROLES = [
    { k: 'owner', t: 'المالك', all: true, desc: 'كل حاجة' },
    { k: 'manager', t: 'مدير فرع', desc: 'فرعه بس، من غير تكلفة ولا اعتماد' },
    { k: 'technician', t: 'فني', desc: 'شغلاته المسندة: مراحل وإثبات واختبارات، من غير أسعار' },
    { k: 'cashier', t: 'كاشير', desc: 'تحصيل وإيصال للمستحق، من غير مراحل ولا تعديل أسعار' },
    { k: 'stock', t: 'مسؤول مخزون', desc: 'مخزون وأصناف بس — من غير فلوس ولا مصاريف' },
    { k: 'sales', t: 'مبيعات', desc: 'فواتير وعملاء وتحصيل — من غير تكلفة ولا اعتماد' },
    { k: 'employee', t: 'موظف (دور قديم)', desc: 'الدور العام القديم — بيتحوّل لفني أو كاشير' },
    { k: 'viewer', t: 'مطّلع', desc: 'قراءة بس' }
  ];
  var DEFAULTS = {
    owner: { money: 1, cashbox: 1, purchase: 1, cancel: 1, stock: 1, payroll: 1, settings: 1, otherBranches: 1, export: 1, sensitive: 1 },
    manager: { money: 1, cashbox: 1, purchase: 1, cancel: 0, stock: 1, payroll: 0, settings: 0, otherBranches: 0, export: 1, sensitive: 1 },
    technician: { money: 0, cashbox: 0, purchase: 0, cancel: 0, stock: 0, payroll: 0, settings: 0, otherBranches: 0, export: 0, sensitive: 0 },
    cashier: { money: 1, cashbox: 1, purchase: 0, cancel: 0, stock: 0, payroll: 0, settings: 0, otherBranches: 0, export: 0, sensitive: 0 },
    stock: { money: 0, cashbox: 0, purchase: 0, cancel: 0, stock: 1, payroll: 0, settings: 0, otherBranches: 0, export: 0, sensitive: 0 },
    sales: { money: 1, cashbox: 1, purchase: 0, cancel: 0, stock: 0, payroll: 0, settings: 0, otherBranches: 0, export: 0, sensitive: 0 },
    /* employee افتراضيًا صفر (origin): الدور القديم اتحوّل لفني/كاشير، وأي
       صف محفوظ صراحة في إعدادات المحل يفضل زي ما المالك ظبطه */
    employee: { money: 0, cashbox: 0, purchase: 0, cancel: 0, stock: 0, payroll: 0, settings: 0, otherBranches: 0, export: 0, sensitive: 0 },
    viewer: { money: 0, cashbox: 0, purchase: 0, cancel: 0, stock: 0, payroll: 0, settings: 0, otherBranches: 0, export: 0, sensitive: 0 }
  };

  function blank() { return { pin: null, autolock: 10, perms: null }; }
  function load() {
    var s = null;
    try { s = window.QStore.kv(KEY); } catch (e) {}
    if (!s || typeof s !== 'object') s = blank();
    if (!s.perms) s.perms = JSON.parse(JSON.stringify(DEFAULTS));
    ROLES.forEach(function (r) { s.perms[r.k] = s.perms[r.k] || JSON.parse(JSON.stringify(DEFAULTS[r.k])); });
    return s;
  }
  function save(s) { try { return !!window.QStore.setKv(KEY, s); } catch (e) { return false; } }

  /* ---------- الصلاحيات ---------- */
  function roleOf() {
    try {
      if (window.QIDs && window.QIDs.session) {
        var id = window.QIDs.session();
        if (id && id.role && id.role !== 'customer') return id.role === 'manager' ? 'manager' : 'employee';
      }
    } catch (e) {}
    return 'owner';
  }
  function can(perm) {
    var r = roleOf(), s = load();
    if (r === 'owner') return true;
    return !!(s.perms[r] && s.perms[r][perm]);
  }
  function guard(perm, what) {
    if (can(perm)) return { ok: true };
    return { ok: false, msg: 'مش مسموح — ' + (what || 'العملية دي') + ' محتاجة صلاحية من المالك.' };
  }

  /* ---------- هوية اللي شغال ---------- */
  var ROLE_MAP = { owner: 'owner', manager: 'manager', technician: 'technician', cashier: 'cashier',
    stock: 'stock', sales: 'sales', employee: 'employee', viewer: 'viewer', customer: 'viewer' };
  function me() {
    var email = '', name = 'فهد', role = 'owner', branch = '';
    try { var a = window.QAuth && window.QAuth.session && window.QAuth.session(); if (a) { email = a.email || ''; name = a.name || name; } } catch (e) {}
    try {
      if (window.QIDs && window.QIDs.session) {
        var id = window.QIDs.session();
        if (id) {
          name = id.name || name;
          /* دور الـID زي ما هو من غير تحويل لدور تاني (stock/sales كانوا
             بيبقوا employee بخزنة+مخزون). عميل أو دور مش معروف = مطّلع
             قراءة بس — الأمان بيقفل مش بيفتح (origin ROLE_MAP). */
          role = ROLE_MAP[String(id.role || '')] || 'viewer';
          branch = id.branch || id.branchId || '';
          return { key: 'id:' + id.id, name: name, role: role, branch: branch };
        }
      }
    } catch (e) {}
    return { key: 'acc:' + (email || 'local'), name: name, role: 'owner', branch: '' };
  }
  function roleOf() { return me().role; }
  function branchOf() { return me().branch; }

  /* ---------- الصلاحيات ---------- */
  function can(perm, branch) {
    var u = me(), s = load();
    if (u.role === 'owner') return true;
    if (!(s.perms[u.role] && s.perms[u.role][perm])) return false;
    if (branch && u.branch && branch !== u.branch) return !!(s.perms[u.role] && s.perms[u.role]['otherBranches']);
    if (branch && !u.branch) return true;
    return true;
  }
  function guard(perm, what, branch) {
    if (can(perm, branch)) return { ok: true };
    return { ok: false, msg: 'مش مسموح — ' + (what || 'العملية دي') + ' محتاجة صلاحية من المالك.' };
  }
  /* إخفاء الحساس */
  function mask(perm, text) { return can(perm || 'sensitive') ? text : '•••'; }
  function inScope(branch) {
    var u = me();
    if (u.role === 'owner') return true;
    if (!u.branch) return true;
    return !branch || branch === u.branch || can('otherBranches');
  }

  /* ---------- صلاحيات على مستوى النوع ----------
     مصفوفة كل نوع × كل دور بخمس قدرات:
     view (يشوف النوع) · price (سعر البيع والمستحق) · cost (التكلفة والهامش وأسعار الشراء)
     privileged (تعديل سعر/خصم، تجاوز بوابة، حذف بعد بدء التنفيذ) · export (تصدير النوع وتقاريره المالية)
     النوع الجديد بيبدأ بأضيق افتراضي «قابل للشغل»: مدير الفرع يشوف ويشغّل وبيعرف سعر البيع، من غير تكلفة
     ولا اعتماد ولا تصدير؛ والفني يشوف بس؛ والمطّلع مايشوفش. المالك هو اللي يوسّع. */
  var TYPE_ROLES = ['manager', 'technician', 'cashier', 'employee', 'viewer'];
  var TYPE_CAPS = [
    { k: 'view', t: 'يشوف النوع', short: 'يشوف' },
    { k: 'price', t: 'يشوف سعر البيع والمستحق', short: 'سعر' },
    { k: 'cost', t: 'يشوف التكلفة والهامش', short: 'تكلفة' },
    { k: 'privileged', t: 'يعدّل سعر أو خصم أو يتجاوز بوابة أو يحذف بعد بدء التنفيذ', short: 'اعتماد' },
    { k: 'export', t: 'يصدّر النوع وتقاريره المالية', short: 'تصدير' }
  ];
  var SEED_KEY = 'qarar2.typePerms.seeded';
  function zeroRow() { return { view: 0, price: 0, cost: 0, privileged: 0, export: 0 }; }
  function narrowRow() { return { view: 1, price: 0, cost: 0, privileged: 0, export: 0 }; }
  /* أضيق افتراضي للنوع الجديد: شغل ممكن، فلوس ممنوعة */
  function newTypeDefault() {
    var m = narrowRow(); m.price = 1;
    var tech = narrowRow();                 /* الفني: يشوف بس، من غير أي سعر */
    var cash = narrowRow(); cash.price = 1; /* الكاشير: يشوف سعر البيع والمستحق عشان يحصّل */
    return { manager: m, technician: tech, cashier: cash, employee: narrowRow(), viewer: zeroRow() };
  }
  /* الأنواع الموجودة قبل النظام ده: محافظة على اللي هي شغالة بيه دلوقتي (المدير كان بيشوف التكلفة) */
  function typeDefaults() {
    var out = {};
    ['hadada', 'mokawalat', 'sebaka', 'electric', 'najara', 'takyif', 'devices'].forEach(function (id) {
      out[id] = { manager: { view: 1, price: 1, cost: 1, privileged: 1, export: 1 },
        technician: { view: 1, price: 0, cost: 0, privileged: 0, export: 0 },
        cashier: { view: 1, price: 1, cost: 0, privileged: 0, export: 0 },
        employee: { view: 1, price: 1, cost: 0, privileged: 0, export: 0 },
        viewer: { view: 1, price: 1, cost: 0, privileged: 0, export: 0 } };
    });
    return out;
  }
  function ensureTypes(ids) {
    var s = load();
    if (!s.typePerms) s.typePerms = {};
    var seeded = false;
    try { seeded = localStorage.getItem(SEED_KEY) === '1'; } catch (e) {}
    var changed = false;
    if (!seeded) {
      var d = typeDefaults();
      Object.keys(d).forEach(function (id) { if (!s.typePerms[id]) { s.typePerms[id] = d[id]; changed = true; } });
      try { localStorage.setItem(SEED_KEY, '1'); } catch (e) {}
    }
    /* ترقية الصفوف القديمة (كانت بتتكلم عن «فلوس» واحدة) للمصفوفة الجديدة */
    Object.keys(s.typePerms).forEach(function (id) {
      var t = s.typePerms[id];
      if (!t || typeof t !== 'object') return;
      var legacy = false;
      TYPE_ROLES.forEach(function (r) { var row = t[r]; if (row && (row.money != null || row.price == null)) legacy = true; });
      if (!legacy) return;
      var base = (typeDefaults()[id] || newTypeDefault()), keep = {}, wasInherited = !!t.inherited;
      TYPE_ROLES.forEach(function (r) {
        var old = t[r] || {}, bb = base[r];
        var money = (old.money != null) ? !!old.money : null;
        keep[r] = {
          view: old.view ? 1 : 0,
          price: money == null ? (bb.price ? 1 : 0) : (money ? 1 : 0),
          cost: money == null ? (bb.cost ? 1 : 0) : (money ? 1 : 0),
          privileged: bb.privileged ? 1 : 0,
          export: bb.export ? 1 : 0
        };
      });
      if (wasInherited) keep.inherited = true;
      s.typePerms[id] = keep;
      changed = true;
    });
    /* أي دور جديد يتضاف للنظام: بيدخل على النوع بالقاعدة الافتراضية، من غير ما نلمس صفوف موجودة */
    Object.keys(s.typePerms).forEach(function (id) {
      var t = s.typePerms[id];
      if (!t || typeof t !== 'object') return;
      var base = (typeDefaults()[id] || newTypeDefault());
      TYPE_ROLES.forEach(function (r) {
        if (!t[r]) {
          var bb = base[r] || zeroRow();
          t[r] = { view: bb.view ? 1 : 0, price: bb.price ? 1 : 0, cost: bb.cost ? 1 : 0, privileged: bb.privileged ? 1 : 0, export: bb.export ? 1 : 0 };
          changed = true;
        }
      });
    });
    (ids || []).forEach(function (id) {
      if (!s.typePerms[id]) {
        var nd = newTypeDefault();
        nd.inherited = true; nd.at = new Date().toISOString();
        s.typePerms[id] = nd;
        changed = true;
      }
    });
    if (changed) save(s);
    return s.typePerms;
  }
  function canType(typeId, cap) {
    var u = me();
    if (u.role === 'owner') return true;
    var s = load(), t = (s.typePerms || {})[typeId];
    if (!t) return false;
    var row = t[u.role];
    if (!row || !row.view) return false;
    if (cap === 'view' || !cap) return true;
    if (cap === 'price') return !!row.price;
    if (cap === 'cost') return !!(row.price && row.cost);
    return !!row[cap];
  }
  function typeMatrix(ids) {
    var s = load();
    return (ids || []).map(function (id) {
      var t = (s.typePerms || {})[id] || {};
      var roles = {};
      TYPE_ROLES.forEach(function (r) {
        var row = t[r] || {};
        var o = {};
        TYPE_CAPS.forEach(function (c) { o[c.k] = !!row[c.k]; });
        roles[r] = o;
      });
      return { id: id, inherited: !!t.inherited, activated: !t.inherited, roles: roles };
    });
  }
  function setTypePerm(typeId, role, cap, on) {
    if (!can('settings')) return { ok: false, msg: 'تعديل صلاحيات الأنواع للمالك بس — دورك الحالي مش مسموح.' };
    var s = load();
    s.typePerms = s.typePerms || {};
    s.typePerms[typeId] = s.typePerms[typeId] || newTypeDefault();
    s.typePerms[typeId][role] = s.typePerms[typeId][role] || zeroRow();
    var row = s.typePerms[typeId][role];
    row[cap] = on ? 1 : 0;
    if (on) {
      /* التوسيع بيجرّ معاه اللي أقل منه */
      if (cap === 'cost' || cap === 'price') row.view = 1;
      if (cap === 'cost') row.price = 1;
    } else {
      /* التضييق بيقفل اللي فوقه */
      if (cap === 'view') { row.price = 0; row.cost = 0; row.privileged = 0; row.export = 0; }
      if (cap === 'price') row.cost = 0;
    }
    if (!save(s)) return { ok: false, msg: 'الكتابة على إعدادات الصلاحيات اترفضت — مفيش حاجة اتغيرت.' };
    audit((on ? 'فتح' : 'قفل') + ' صلاحية «' + ((TYPE_CAPS.filter(function (c) { return c.k === cap; })[0] || {}).t || cap) + '» على نوع «' + typeId + '» لـ ' +
      ((ROLES.filter(function (x) { return x.k === role; })[0] || {}).t || role), { module: 'security' });
    return { ok: true, row: row };
  }
  /* تفعيل النوع مالياً لدور: سعر + تكلفة، وبيخرج من حالة «وارث» */
  function activateType(typeId, role) {
    if (!can('settings')) return { ok: false, msg: 'تفعيل النوع للمالك بس.' };
    var s = load();
    s.typePerms = s.typePerms || {};
    s.typePerms[typeId] = s.typePerms[typeId] || newTypeDefault();
    var t = s.typePerms[typeId];
    t[role] = t[role] || zeroRow();
    t[role].view = 1; t[role].price = 1; t[role].cost = 1;
    delete t.inherited;
    t.activatedAt = new Date().toISOString();
    if (!save(s)) return { ok: false, msg: 'التفعيل ماتحفظش — مفيش حاجة اتغيرت.' };
    audit('فعّل النوع «' + typeId + '» مالياً لـ ' + ((ROLES.filter(function (x) { return x.k === role; })[0] || {}).t || role), { module: 'security' });
    return { ok: true };
  }

  /* ---------- PIN لكل مستخدم ---------- */
  function buf(b) { return Array.prototype.map.call(new Uint8Array(b), function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); }
  function hash(v, saltHex) {
    var enc = new TextEncoder();
    var salt = new Uint8Array((String(saltHex).match(/.{2}/g) || []).map(function (h) { return parseInt(h, 16); }));
    return crypto.subtle.importKey('raw', enc.encode(String(v)), { name: 'PBKDF2' }, false, ['deriveBits'])
      .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: 120000, hash: 'SHA-256' }, k, 256); })
      .then(buf);
  }
  function myPin() { var s = load(); return s.pins && s.pins[me().key] ? s.pins[me().key] : null; }
  function ownerPin() { var s = load(); var keys = Object.keys(s.pins || {}); return keys.length ? s.pins[keys[0]] : null; }
  function hasPin() { return !!myPin(); }
  function anyPin() { var s = load(); return !!(s.pins && Object.keys(s.pins).length); }
  function weakPin(pin) {
    var p = String(pin || '');
    if (!/^\d{4,8}$/.test(p)) return 'الرمز السري أرقام بس، من 4 لـ 8';
    if (/^(\d)\1+$/.test(p)) return 'الرمز السري كله رقم واحد مكرر — ضعيف';
    if (['1234','12345','123456','1234567','12345678','4321','9876','98765','654321','0000','1111','2222','3333','4444','5555','6666','7777','8888','9999'].indexOf(p) >= 0) return 'الرمز السري ده من أشهر الأرقام — ضعيف';
    var asc = true, desc = true;
    for (var i = 1; i < p.length; i++) {
      if (+p[i] !== +p[i - 1] + 1) asc = false;
      if (+p[i] !== +p[i - 1] - 1) desc = false;
    }
    if (asc || desc) return 'الرمز السري متسلسل (زي 3456) — ضعيف';
    if (/^(19|20)\d\d$/.test(p)) return 'الرمز السري شبه سنة — ضعيف';
    if (['11082008','1182008','2008','0811','1108'].indexOf(p) >= 0) return 'الرمز السري ده تاريخ ميلاد — ضعيف';
    return '';
  }
  function setPin(pin) {
    var weak = weakPin(pin);
    if (weak) return Promise.resolve({ ok: false, msg: weak });
    var salt = buf(crypto.getRandomValues(new Uint8Array(16)));
    var rcode = (function () { var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', o = '', b = crypto.getRandomValues(new Uint8Array(10)); for (var i = 0; i < 10; i++) o += A[b[i] % A.length]; return o; })();
    var rsalt = buf(crypto.getRandomValues(new Uint8Array(16)));
    return Promise.all([hash(pin, salt), hash(rcode, rsalt)]).then(function (r) {
      var s = load(); s.pins = s.pins || {};
      s.pins[me().key] = { salt: salt, hash: r[0], at: now(), name: me().name, recovery: { salt: rsalt, hash: r[1] } };
      save(s);
      audit('حدّد PIN للشاشة', { module: 'security', after: me().name });
      return { ok: true, recovery: rcode };
    });
  }
  function verifyPin(pin, who) {
    var s = load(), rec = who ? (s.pins || {})[who] : myPin();
    if (!rec) return Promise.resolve(true);
    return hash(pin, rec.salt).then(function (h) { return h === rec.hash; });
  }
  function clearPin(pin) {
    return verifyPin(pin).then(function (ok) {
      if (!ok) { noteFail('محاولة إلغاء PIN'); return { ok: false, msg: 'الرمز السري غلط' }; }
      var s = load(); delete s.pins[me().key]; save(s);
      audit('شال PIN الشاشة', { module: 'security' });
      return { ok: true };
    });
  }
  function resetWithRecovery(code, newPin) {
    var rec = myPin();
    if (!rec || !rec.recovery) return Promise.resolve({ ok: false, msg: 'مفيش كود استرداد متسجل' });
    if (rec.recovery.used) return Promise.resolve({ ok: false, msg: 'كود الاسترداد ده استُخدم قبل كده — اعمل PIN جديد وكود جديد' });
    if ((rec.recovery.fails || 0) >= 5) return Promise.resolve({ ok: false, msg: 'محاولات كود الاسترداد خلصت — لازم المالك يعمل PIN وكود جديد من شاشة الأمان' });
    var weak = weakPin(newPin);
    if (weak) return Promise.resolve({ ok: false, msg: weak });
    return hash(code, rec.recovery.salt).then(function (h) {
      if (h !== rec.recovery.hash) {
        var s2 = load();
        s2.pins[me().key].recovery.fails = (rec.recovery.fails || 0) + 1;
        save(s2);
        noteFail('كود استرداد غلط');
        return { ok: false, msg: 'كود الاسترداد غلط (' + s2.pins[me().key].recovery.fails + ' من 5)' };
      }
      return setPin(newPin).then(function (r) {
        if (r.ok) audit('استرداد PIN بكود الاسترداد — الكود اتلغى', { module: 'security' });
        return r;
      });
    });
  }

  /* ---------- محاولات غلط: قفل بيطول مع كل محاولة ---------- */
  function fails() { var s = load(); return (s.fails && s.fails[me().key]) || { n: 0, until: 0 }; }
  function noteFail(why) {
    var s = load(); s.fails = s.fails || {};
    var f = s.fails[me().key] || { n: 0, until: 0 };
    f.n = (f.n || 0) + 1;
    if (f.n >= 5) { f.until = now() + Math.min(15, Math.pow(2, f.n - 5)) * 60000; }
    s.fails[me().key] = f; save(s);
    audit('محاولة PIN غلط' + (f.until > now() ? ' — قفل مؤقت ' + Math.round((f.until - now()) / 60000) + ' دقيقة' : '') + (why ? ' · ' + why : ''), { module: 'security' });
    return f;
  }
  function clearFails() { var s = load(); s.fails = s.fails || {}; s.fails[me().key] = { n: 0, until: 0 }; save(s); }
  function lockLeft() { var f = fails(); return f.until && f.until > now() ? Math.ceil((f.until - now()) / 1000) : 0; }

  /* ---------- قفل الشاشة ---------- */
  var lockHost = null;
  function lockUI() {
    if (lockHost) return;
    lockHost = document.createElement('div');
    lockHost.className = 'q-lock';
    lockHost.innerHTML = '<div class="q-lock-card"><div class="q-lock-mark">ق</div><h2>الشاشة مقفولة</h2>' +
      '<p>اكتب الرمز السري بتاعك عشان تكمّل.</p>' +
      '<input class="input q-lock-in" id="qLockPin" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="••••">' +
      '<div class="q-lock-msg" id="qLockMsg"></div>' +
      '<button class="btn primary wide" id="qLockGo">افتح</button></div>';
    document.body.appendChild(lockHost);
    var inp = document.getElementById('qLockPin');
    setTimeout(function () { if (inp) inp.focus(); }, 60);
    function go() {
      var left = lockLeft();
      if (left) { document.getElementById('qLockMsg').textContent = 'مقفول — استنى ' + left + ' ثانية'; return; }
      verifyPin(inp.value).then(function (ok) {
        if (!ok) {
          var f = noteFail('فتح الشاشة');
          document.getElementById('qLockMsg').textContent = f.until > now() ? 'محاولات كتير — مقفول ' + Math.round((f.until - now()) / 60000) + ' دقيقة' : 'الرمز السري غلط (' + f.n + ' من 5)';
          inp.value = ''; inp.focus(); return;
        }
        clearFails(); sessionStorage.setItem(ACT, String(now()));
        lockHost.remove(); lockHost = null;
        audit('فتح الشاشة بالرمز السري', { module: 'security' });
      });
    }
    document.getElementById('qLockGo').onclick = go;
    inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
  }
  function lock() { if (!anyPin()) return { ok: false, msg: 'مفيش PIN متسجل — حدّده الأول من شاشة الأمان.' }; lockUI(); return { ok: true }; }

  /* تأكيد الحركات الحساسة: PIN صاحب الصلاحية، والقفل بيطول مع المحاولات الغلط */
  function ask(reason, perm) {
    var needOwner = perm && !can(perm);
    var rec = needOwner ? ownerPin() : myPin();
    if (!rec) return Promise.resolve(true);
    var last = +(sessionStorage.getItem(ACT) || 0);
    if (!needOwner && last && now() - last < 10 * 60 * 1000) return Promise.resolve(true);
    var left = lockLeft();
    if (left) return Promise.resolve(false);
    return new Promise(function (resolve) {
      var m = window.QUI.modal({
        title: needOwner ? 'موافقة المالك بالرمز السري' : 'تأكيد بالرمز السري',
        sub: esc(reason || 'العملية دي محتاجة تأكيد') + (needOwner ? ' — دورك مش مسموح له بالحركة دي، فمحتاج PIN صاحب الصلاحية.' : ''),
        okText: 'تأكيد',
        body: '<input class="input" id="qAskPin" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="••••" style="height:46px;font-size:20px;text-align:center;letter-spacing:8px">' +
          '<div class="qdate-hint" id="qAskMsg" style="margin-top:8px">4 أرقام على الأقل</div>',
        onMount: function (h) { setTimeout(function () { var i = h.querySelector('#qAskPin'); if (i) i.focus(); }, 60); },
        onOk: function (h, api) {
          var v = h.querySelector('#qAskPin').value;
          verifyPin(v, needOwner ? (Object.keys(load().pins || {})[0]) : null).then(function (ok) {
            if (!ok) {
              var f = noteFail('تأكيد: ' + (reason || ''));
              api.msg(f.until > now() ? 'محاولات كتير — مقفول ' + Math.round((f.until - now()) / 60000) + ' دقيقة' : 'الرمز السري غلط (' + f.n + ' من 5)', true);
              return;
            }
            clearFails(); sessionStorage.setItem(ACT, String(now()));
            if (needOwner) audit('اعتماد المالك بالرمز السري: ' + (reason || ''), { module: 'security', after: 'تم' });
            resolve(true); api.close();
          });
          return false;
        }
      });
      var cancel = m.el.querySelector('#qmCancel'), x = m.el.querySelector('#qmX');
      function no() { resolve(false); }
      if (cancel) cancel.addEventListener('click', no);
      if (x) x.addEventListener('click', no);
    });
  }

  /* ---------- سجل إضافة فقط + سلسلة تحقق ---------- */
  function auditList() { try { return window.QStore.kv(AUD) || []; } catch (e) { return []; } }
  function sigOf(prev, row) {
    var raw = String(prev) + '|' + row.ts + '|' + row.user + '|' + row.text + '|' + (row.before || '') + '|' + (row.after || '');
    var h = 5381;
    for (var i = 0; i < raw.length; i++) h = ((h * 33) ^ raw.charCodeAt(i)) >>> 0;
    return h.toString(16);
  }
  function audit(text, meta) {
    meta = meta || {};
    var all = auditList(), u = me();
    /* طيّ المتتالي المتشابه من الهوك بس (meta.fold): أول 3 سطور متشابهة (نفس
       النص والموديول والتفاصيل والمستخدم) في الدقيقة بتتسجل سطور مستقلة —
       التغيير الحقيقي الواحد دايمًا له سطره — واللي بعدها بيطوى في رأس السجل
       بعدّاد ×N بدل عشرات السطور اللي بتطرد التاريخ الحقيقي من سقف الـ800.
       الأحداث الأمنية الصريحة (PIN/صلاحيات) بتتنادى من غير fold وبتتسجل
       واحدة واحدة زي ما هي. الطيّ على رأس السجل بس، فمفيش سطر لاحق بيشاور
       على sig قديم، وبنعيد حساب sig بعد تحديث الوقت عشان سلسلة التحقق تفضل
       سليمة. متتالية متناوبة بين مفتاحين لسه بتعمل سطر لكل تغيير حقيقي —
       السقف الـ800 هو حدها، والحفظ بلا تغيير (المصدر الأساسي) مقفول أصلًا. */
    if (meta.fold && all.length) {
      var head = all[0], age = head ? now() - new Date(head.ts).getTime() : -1;
      var matches = function (r) {
        return !!(r && r.fold && r.text === String(text || '') && r.module === (meta.module || '') &&
          r.detail === (meta.detail || '') && r.before === (meta.before || '') &&
          r.after === (meta.after || '') && r.user === u.name && r.role === u.role);
      };
      if (matches(head) && age >= 0 && age < 60000) {
        var recent = 0;
        for (var i = 0; i < all.length; i++) {
          if (now() - new Date(all[i].ts).getTime() >= 60000) break;
          if (matches(all[i])) recent++;
        }
        if (recent >= 3) {
          head.n = (head.n || 1) + 1;
          head.ts = new Date().toISOString();
          head.sig = sigOf(head.prev || '', head);
          try { window.QStore.setKv(AUD, all); } catch (e) {}
          return head;
        }
      }
    }
    var prev = all.length ? (all[0].sig || '') : '';
    var row = { id: 'AU-' + now() + Math.floor(Math.random() * 90 + 10), ts: new Date().toISOString(),
      user: u.name, role: u.role, text: String(text || ''), module: meta.module || '',
      detail: meta.detail || '', before: meta.before || '', after: meta.after || '', prev: prev };
    if (meta.fold) { row.fold = 1; row.n = 1; }
    row.sig = sigOf(prev, row);
    all.unshift(row); all = all.slice(0, 800);
    try { window.QStore.setKv(AUD, all); } catch (e) {}
    return row;
  }
  /* مرساة رأس السجل برة السجل نفسه (kv.audit.head): مسح/تقليص السجل
     من برة بوابة الكتابة بيبان هنا حتى لو السلسلة الباقية سليمة داخليًا */
  var AUDHEAD = 'audit.head';
  function auditHead() { try { return window.QStore.kv(AUDHEAD) || null; } catch (e) { return null; } }
  function setHead(h) {
    try { localStorage.setItem('qarar2.kv.' + AUDHEAD, JSON.stringify(h)); return true; } catch (e) { return false; }
  }
  function verifyChain() {
    var list = auditList();
    var all = list.slice().reverse(), i = 0;
    while (i < all.length && !all[i].sig) i++;
    var legacy = i, prev = '';
    for (; i < all.length; i++) {
      if (all[i].prev !== prev) return { ok: false, at: all[i].id, index: i, legacy: legacy, why: 'السلسلة مقطوعة' };
      if (all[i].sig !== sigOf(prev, all[i])) return { ok: false, at: all[i].id, index: i, legacy: legacy, why: 'سطر اتعدّل بعد كتابته' };
      prev = all[i].sig;
    }
    var head = auditHead();
    if (head && head.sig) {
      var cur = list.length ? list[0] : null;
      if (!cur) return { ok: false, at: head.id || '', index: 0, legacy: legacy, why: 'السجل اتمسح — المرساة بتقول إن فيه ' + (head.total || 0) + ' سطر' };
      if (cur.sig !== head.sig) return { ok: false, at: head.id || '', index: 0, legacy: legacy, why: 'رأس السجل مش مطابق للمرساة' };
    }
    return { ok: true, count: all.length - legacy, legacy: legacy, head: head || null };
  }
  function summarize(k, v, old) {
    if (!v || typeof v !== 'object') return '';
    var bits = [];
    Object.keys(v).forEach(function (key) {
      var val = v[key], oldVal = old ? old[key] : null;
      if (Object.prototype.toString.call(val) === '[object Array]') {
        var oLen = Object.prototype.toString.call(oldVal) === '[object Array]' ? oldVal.length : 0;
        bits.push(key + ': ' + val.length + (oLen !== val.length ? ' (كان ' + oLen + ')' : ''));
      } else if (val && typeof val === 'object') {
        bits.push(key + ': كائن');
      }
    });
    return bits.slice(0, 4).join(' · ');
  }
  /* تساوي قيمة محفوظة بقيمة جاية: نفس اللي هيتخزن JSON فعلًا. ترتيب مفاتيح
     الكائن مش تغيير، فالمقارنة التانية بترتّب المفاتيح. كائن غير عادي (Date
     وغيره) ما بنخمّنش تساويه — بيتحسب تغيير وبيتسجل. */
  function stable(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v === undefined ? null : v) || 'null';
    if (Object.prototype.toString.call(v) === '[object Array]')
      return '[' + v.map(function (x) { return stable(x === undefined ? null : x); }).join(',') + ']';
    var proto = Object.getPrototypeOf(v);
    if (proto !== Object.prototype && proto !== null) return null;
    var keys = Object.keys(v).filter(function (key) {
      return v[key] !== undefined && typeof v[key] !== 'function' && typeof v[key] !== 'symbol';
    }).sort();
    return '{' + keys.map(function (key) { return JSON.stringify(key) + ':' + stable(v[key]); }).join(',') + '}';
  }
  function sameValue(a, b) {
    try {
      if (JSON.stringify(a === undefined ? null : a) === JSON.stringify(b === undefined ? null : b)) return true;
    } catch (e) { return false; }
    try {
      var sa = stable(a === undefined ? null : a), sb = stable(b === undefined ? null : b);
      return sa !== null && sa === sb;
    } catch (e) { return false; }
  }
  /* بوابة البيانات على مستوى الكتابة نفسها مش الشاشة (origin موسّعة ومكيّفة):
     كل مفتاح شغل له صلاحية كتابته، وقيمة مصفوفة = أي واحدة تكفي للمستند
     المجمّع. مستثنى عمدًا: ids.v1 (دخول العضو وتوثيق جهازه بيكتبوه بنفسهم،
     قفله بـsettings كان بيكسر السر الثاني)، وorg.work (الفني بيحدّث شغله)،
     ومفاتيح الاشتراك/الترخيص (وحداتها برة الملكية وحكمها سيرفر/مالك).
     حدود صادقة: QWrite.put والكتابة المباشرة على localStorage برة البوابة
     دي أصلًا — دي طبقة fail-closed على مسار QStore، مش حماية سيرفر. */
  var PROTECT = {
    purchasing: 'purchase', purchasepro: 'purchase', cashbox: 'cashbox',
    periods: 'settings', security: 'settings', backup: 'export', access: 'settings',
    'invoices.v1': 'money', invoices: 'money', retail: 'money', 'retail.invoices': 'money',
    crm: 'money', 'crm.v1': 'money',
    'expenses.v1': 'sensitive', pricing: 'sensitive', 'pricing.v1': 'sensitive',
    items: 'stock', 'items-pro': 'stock', stock: 'stock', 'stock-pro': 'stock',
    'org.employees': 'payroll', payroll: 'payroll', 'payroll-pro': 'payroll', 'payroll.v1': 'payroll',
    branches: 'settings', 'branch.settings': 'settings',
    'data.v1': ['money', 'stock', 'payroll', 'settings', 'cashbox']
  };
  function permFor(k) {
    var key = String(k == null ? '' : k).replace(/^qarar2\.kv\./, '').replace(/^qarar2\./, '');
    key = key.replace(/@.*$/, ''); /* مفاتيح الفروع: items@BR-1 ← items */
    if (Object.prototype.hasOwnProperty.call(PROTECT, key)) return PROTECT[key];
    if (key.indexOf('audit') === 0) return 'settings';
    return null;
  }
  function permOK(need) {
    if (!need) return true;
    if (Object.prototype.toString.call(need) === '[object Array]') {
      for (var i = 0; i < need.length; i++) if (can(need[i])) return true;
      return false;
    }
    return !!can(need);
  }
  /* السجل إضافة فقط: رأس جديد فوق القديم، أو طيّ ×N على نفس الرأس.
     مسح/تقليص/استبدال = صلاحية settings وبيتسجل ومرساته بتتحدث. */
  function appendOnly(oldList, v) {
    if (!Array.isArray(v)) return false;
    if (!oldList.length) return true;
    if (!v.length) return false;
    if (v[0] && oldList[0] && v[0].id === oldList[0].id) return true;
    if (v[1] && oldList[0] && v[1].id === oldList[0].id) return true;
    return false;
  }
  function hookStore() {
    if (!window.QStore || window.QStore.__audited) return;
    var orig = window.QStore.setKv;
    var origWrite = window.QStore.write;
    window.QStore.setKv = function (k, v) {
      var key = String(k == null ? '' : k);
      if (key === AUD) {
        var oldList = auditList();
        if (!appendOnly(oldList, v)) {
          if (!can('settings')) {
            audit('رفض محاولة مسح أو تعديل سجل التعديلات (' + (Array.isArray(v) ? v.length : '?') + ' سجل بدل ' + oldList.length + ')', { module: 'audit', fold: true });
            return false;
          }
          var gone = Math.max(0, oldList.length - (Array.isArray(v) ? v.length : 0));
          var r0 = orig.apply(window.QStore, arguments);
          if (r0 !== false) {
            var top0 = Array.isArray(v) && v.length ? v[0] : null;
            setHead({ total: Array.isArray(v) ? v.length : 0, sig: top0 ? top0.sig : '', id: top0 ? top0.id : '',
              at: new Date().toISOString(), cleared: true, by: me().name, gone: gone });
            audit('مسح/تقليص سجل التعديلات — ' + gone + ' سجل اتشالوا', { module: 'audit' });
          }
          return r0;
        }
        var r1 = orig.apply(window.QStore, arguments);
        if (r1 !== false && Array.isArray(v) && v.length) {
          var top = v[0], prevH = auditHead() || { total: 0 };
          var isNew = !(oldList[0] && top.id === oldList[0].id);
          setHead({ total: (Number(prevH.total) || 0) + (isNew ? 1 : 0), sig: top.sig || '', id: top.id || '',
            at: top.ts || new Date().toISOString() });
        }
        return r1;
      }
      var need = permFor(key);
      if (need && !permOK(need)) {
        /* الرفض حدث أمني وبيتسجل، بس تكراره بسرعة بيطوى ×N عشان ما يغرقش السجل */
        audit('رفض كتابة على ' + label(key) + ' — الدور (' + roleOf() + ') مالوش صلاحية', { module: key, before: 'مرفوض', after: 'مفيش كتابة', fold: true });
        try { if (window.QUI && window.QUI.toast) window.QUI.toast('مش مسموح — دورك مالوش صلاحية الحفظ في «' + label(key) + '»', true); } catch (eT) {}
        return false;
      }
      var old = null;
      try { old = window.QStore.kv(k); } catch (e) {}
      var r = orig.apply(window.QStore, arguments);
      try {
        /* حفظ بلا تغيير مش تعديل: وحدات كتير بتحفظ نفس القيمة مع كل رسم،
           وتسجيلها كان بيملأ السجل ضوضاء. وكتابة فشلت (بوابة/حصة) ما اتحفظتش
           أصلًا، فتسجيل «حفظ» عنها كذب وسبام. الكتابة نفسها بتتنفذ زي ما هي
           في الحالتين — اللي بيتلغي هو سطر السجل بس. وسجل extras.audit لو
           اتكتب عبر setKv واتغير فعلًا بيتسجل، بس بيطوى ×N فمش بيغرق السجل؛
           وحفظه المباشر في localStorage برّه الهوك أصلًا ومش بيولّد سطر هنا. */
        if (r !== false && k !== AUD && k !== KEY && !sameValue(old, v))
          audit('حفظ ' + label(k), { module: k, detail: summarize(k, v, old), before: old == null ? 'جديد' : 'قبل', after: 'بعد', fold: true });
      } catch (e) {}
      return r;
    };
    /* المستند الأساسي (QD.save ← QStore.write): دور قراءة بس (مطّلع/عميل/
       مجهول/فني) ما يكتبش فوق بيانات المحل. QD.load بيكتب المستند زي ما
       هو عند القراءة — الرفض هناك بيرجع false والقراءة بتكمل عادي. */
    if (origWrite && !window.QStore.__writeGated) {
      window.QStore.write = function (doc) {
        if (doc && typeof doc === 'object' && !permOK(permFor('data.v1'))) {
          audit('رفض حفظ البيانات الأساسية — الدور (' + roleOf() + ') مالوش صلاحية كتابة', { module: 'data', before: 'مرفوض', after: 'مفيش كتابة', fold: true });
          return false;
        }
        return origWrite.apply(window.QStore, arguments);
      };
      window.QStore.__writeGated = true;
    }
    window.QStore.__audited = true;
  }
  var LABELS = { purchasing: 'دفتر الموردين', cashbox: 'الخزنة', items: 'المخزون', orders: 'الطلبات', devices: 'الأجهزة', clinic: 'العيادة', payroll: 'المرتبات', branches: 'الفروع', access: 'الصلاحيات', backup: 'النسخ الاحتياطي', periods: 'قفل الفترات', security: 'الأمان' };
  function label(k) { return LABELS[k] || k; }

  /* ---------- الشاشة ---------- */
  var tab = 'pin';
  function kpi(t, v, d, tone) { return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v num">' + v + '</div><div class="d">' + esc(d) + '</div></div>'; }

  function view() {
    var s = load(), r = roleOf(), pinOn = hasPin();
    var tabs = [['pin', 'القفل والرمز السري'], ['perms', 'الصلاحيات'], ['audit', 'سجل التعديلات']];
    var head = '<div class="page-head"><div><h1>الأمان والصلاحيات</h1><div class="desc">قفل بالرمز السري، صلاحيات لكل دور، وسجل لكل تعديل اتعمل على البيانات.</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center"><span class="chip">دورك: ' + esc((ROLES.filter(function (x) { return x.k === r; })[0] || {}).t || '') + '</span>' +
      '<button class="btn" id="secLock">اقفل الشاشة</button></div></div>';
    var tabsHtml = '<div class="qtabs">' + tabs.map(function (t) {
      return '<button class="qtab' + (tab === t[0] ? ' on' : '') + '" data-sectab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';

    var body = '';
    if (tab === 'pin') {
      body = '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
        kpi('حالة القفل', pinOn ? 'مفعّل' : 'مقفول لأ', pinOn ? 'بيتطلب قبل الحركات الحساسة' : 'مفيش PIN متسجل', pinOn ? 'green' : 'red') +
        kpi('قفل تلقائي', fmt(s.autolock) + ' د', 'بعد آخر لمسة على الشاشة', 'gold') +
        kpi('دورك الحالي', esc((ROLES.filter(function (x) { return x.k === r; })[0] || {}).t || ''), 'من تسجيل الدخول', 'blue') +
        kpi('محاولات غلط', fmt(fails().n || 0), (lockLeft() ? 'مقفول ' + lockLeft() + ' ثانية' : 'قبل القفل المؤقت'), (fails().n ? 'red' : 'blue')) +
        kpi('حركات في السجل', fmt(auditList().length), 'آخر 800 حركة محفوظة', 'blue') + '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
        '<div class="panel"><div class="panel-head"><h2>' + (pinOn ? 'غيّر الرمز السري' : 'حدّد PIN') + '</h2><div class="spacer"></div><span class="chip">4 أرقام أو أكتر</span></div>' +
        '<div style="padding:14px;display:grid;gap:10px">' +
        '<label><div class="fl">الرمز السري الجديد</div><input class="input" id="pinNew" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="••••" style="letter-spacing:8px;text-align:center"></label>' +
        '<label><div class="fl">أكّده تاني</div><input class="input" id="pinNew2" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="••••" style="letter-spacing:8px;text-align:center"></label>' +
        (pinOn ? '<label><div class="fl">الرمز السري الحالي (مطلوب عشان تشيله)</div><input class="input" id="pinOld" inputmode="numeric" maxlength="8" autocomplete="off" placeholder="••••" style="letter-spacing:8px;text-align:center"></label>' : '') +
        '<div style="display:flex;gap:8px"><button class="btn primary" id="pinSave">' + (pinOn ? 'غيّر الرمز السري' : 'احفظ الرمز السري') + '</button>' +
        (pinOn ? '<button class="btn ghost" id="pinClear">شيل الرمز السري</button>' : '') +
        (pinOn ? '<button class="btn ghost" id="pinRecover">استرداد بكود</button>' : '') + '</div>' +
        '<div id="pinMsg" class="qdate-hint"></div>' +
        '<div class="qm-note">الرمز السري مش بيتحفظ زي ما هو — بيتحول لشكل مشفّر ومحدش يقدر يقراه من التخزين.</div></div></div>' +
        '<div class="panel"><div class="panel-head"><h2>القفل التلقائي</h2></div><div style="padding:14px;display:grid;gap:10px">' +
        '<label><div class="fl">يقفل بعد كام دقيقة سكون</div><select class="input" id="autoLock">' +
        [0, 5, 10, 15, 30, 60].map(function (n) { return '<option value="' + n + '"' + (Number(s.autolock) === n ? ' selected' : '') + '>' + (n ? fmt(n) + ' دقيقة' : 'مقفول (مفيش قفل تلقائي)') + '</option>'; }).join('') +
        '</select></label>' +
        '<div class="qm-note">القفل التلقائي بيشتغل لما مفيش لمس للشاشة للمدة دي.</div>' +
        '<div class="qm-note">الرمز السري بيتطلب في: إلغاء مستند، اعتماد فاتورة مورد، تقفيل وردية، تغيير الرمز السري. والصلاحيات بتتحكم في: الخزنة، فواتير الموردين، المرتبات، الإعدادات، والفروع.</div></div></div></div>';
    } else if (tab === 'perms') {
      var rows = ROLES.map(function (rl) {
        var cells = PERMS.map(function (pm) {
          var on = rl.all ? true : !!(s.perms[rl.k] && s.perms[rl.k][pm.k]);
          return '<td style="text-align:center">' + (rl.all
            ? '<span class="tag ok">دائمًا</span>'
            : '<input type="checkbox" class="permBox" data-role="' + rl.k + '" data-perm="' + pm.k + '"' + (on ? ' checked' : '') + ' style="width:17px;height:17px;accent-color:var(--primary);cursor:pointer">') + '</td>';
        }).join('');
        return '<tr><td><b>' + esc(rl.t) + '</b><div style="font-size:11px;color:var(--text-3);margin-top:3px">' + esc(rl.desc) + '</div></td>' + cells + '</tr>';
      }).join('');
      body = '<div class="panel"><div class="panel-head"><h2>صلاحيات الأدوار</h2><div class="spacer"></div><span class="chip">بيتحفظ فورًا</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:20%">الدور</th>' +
        PERMS.map(function (pm) { return '<th style="text-align:center;width:10%;white-space:normal;font-size:10.5px" title="' + esc(pm.t) + '">' + esc(pm.short || pm.t) + '</th>'; }).join('') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">' +
        'المالك دايمًا معاه كل الصلاحيات. مدير الفرع بيشوف فرعه بس، والموظف مايشوفش فرع تاني. الصلاحيات بتتحقق فعليًا في: دفتر الموردين (اعتماد فاتورة وإلغاء مستند) والخزنة والإعدادات.</div></div>' +
        typePanel();
    } else {
      var all = auditList();
      var rows2 = all.slice(0, 120).map(function (a) {
        return '<tr><td style="white-space:nowrap">' + esc(arDT(a.ts)) + '</td><td>' + esc(a.user) + '</td>' +
          '<td><span class="tag">' + esc((ROLES.filter(function (x) { return x.k === a.role; })[0] || {}).t || a.role) + '</span></td>' +
          '<td>' + esc(a.text) + (a.n > 1 ? ' <span class="tag">×' + fmt(a.n) + '</span>' : '') + (a.detail ? '<div style="font-size:11px;color:var(--text-3);margin-top:3px">' + esc(a.detail) + '</div>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="4" style="padding:16px;color:var(--text-2)">مفيش حركات مسجلة لسه.</td></tr>';
      body = '<div class="panel"><div class="panel-head"><h2>سجل التعديلات</h2><div class="spacer"></div>' +
        '<input class="input" id="audSearch" placeholder="دوّر بالكلمة" style="width:220px;height:32px">' +
        '<span class="chip">' + fmt(all.length) + ' حركة</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table id="audTable" class="q-numrtl"><thead><tr><th style="width:22%">الوقت</th><th style="width:14%">مين</th><th style="width:12%">الدور</th><th>العملية</th></tr></thead><tbody>' + rows2 + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">كل تغيير حقيقي في التخزين بيتسجل لوحده (أي حفظ غيّر قيمة في أي شاشة)؛ الحفظ بلا تغيير مش بيتسجل، والمتتالي المتشابه في أقل من دقيقة بيطوى في سطر واحد بعدّاد ×N. والحركات الحساسة بتتسجل باسمها: إلغاء مستند، اعتماد فاتورة، تغيير صلاحية، تغيير PIN.</div></div>';
    }
    return head + tabsHtml + body;
  }

  function typeIds() {
    var ids = (window.QTypes && window.QTypes.list) ? window.QTypes.list() : [];
    try { Object.keys(window.QStore.kv('gtypes') || {}).forEach(function (k) { if (ids.indexOf(k) < 0) ids.push(k); }); } catch (e) {}
    return ids;
  }
  /* الموظفين اللي لسه على الدور العام القديم */
  function genericStaff() {
    var out = [];
    try {
      var d = window.QIDs && window.QIDs.load ? window.QIDs.load() : null;
      (d && d.members || []).forEach(function (m) {
        if (['manager', 'technician', 'cashier', 'customer'].indexOf(m.role) < 0) out.push(m);
      });
    } catch (e) {}
    return out;
  }
  function genericStaffNotice() {
    var g = genericStaff();
    if (!g.length) return '';
    return '<div class="qm-note warn">عندك ' + fmt(g.length) + ' موظف لسه على الدور العام («موظف») — حدد لكل واحد فني ولا كاشير، ' +
      'لأن الفني بيسجل مراحل وإثبات من غير أسعار، والكاشير بيحصّل من غير ما يعدّل مراحل. ' +
      'الدور العام شغال بصلاحياته القديمة لحد ما يتنقل.</div>';
  }

  function typePanel() {
    var ids = typeIds();
    ensureTypes(ids);
    var mx = typeMatrix(ids);
    var head = '<tr><th style="width:22%">النوع</th>' + TYPE_ROLES.map(function (r) {
      return '<th colspan="' + TYPE_CAPS.length + '" style="text-align:center">' + esc((ROLES.filter(function (x) { return x.k === r; })[0] || {}).t || r) + '</th>';
    }).join('') + '</tr>' +
      '<tr><th></th>' + TYPE_ROLES.map(function () {
        return TYPE_CAPS.map(function (c) { return '<th style="text-align:center;font-size:10px;font-weight:400" title="' + esc(c.t) + '">' + esc(c.short) + '</th>'; }).join('');
      }).join('') + '</tr>';
    var rows = mx.map(function (m) {
      var nm = (window.QTypes && window.QTypes.get(m.id) ? window.QTypes.get(m.id).name : m.id);
      var cells = TYPE_ROLES.map(function (r) {
        return TYPE_CAPS.map(function (c) {
          var on = m.roles[r][c.k];
          var locked = (c.k !== 'view' && !m.roles[r].view);
          return '<td style="text-align:center"><input type="checkbox" class="typePermBox" data-tid="' + esc(m.id) + '" data-trole="' + r + '" data-tcap="' + c.k + '"' +
            (on ? ' checked' : '') + (locked ? ' disabled' : '') + ' style="width:15px;height:15px;accent-color:var(--primary);cursor:pointer"></td>';
        }).join('');
      }).join('');
      var isLegacy = false;
      try { isLegacy = !!(window.QMigrate && window.QMigrate.hasLegacyPayload(m.id)); } catch (e) {}
      return '<tr><td><b>' + esc(nm) + '</b><div style="font-size:10.5px;color:var(--text-3)">' + esc(m.id) +
        (m.inherited ? ' · <span style="color:var(--warning-text)">وارث أضيق صلاحية — مش مفعّل مالياً</span>' : '') +
        (isLegacy ? ' · <span style="color:var(--warning-text)">تكلفة مفتوحة لمدير الفرع — مختلفة عن القاعدة الجديدة</span>' : '') + '</div></td>' + cells + '</tr>';
    }).join('') || '<tr><td colspan="' + (1 + TYPE_ROLES.length * TYPE_CAPS.length) + '" style="padding:14px;color:var(--text-2)">مفيش أنواع مسجلة.</td></tr>';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>صلاحيات الأنواع</h2><div class="spacer"></div><span class="chip">النوع الجديد = أضيق افتراضي</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>' +
      (genericStaffNotice() ? '<div style="padding:12px 18px;border-bottom:1px solid var(--border)">' + genericStaffNotice() + '</div>' : '') +
      '<div style="padding:12px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">' +
      'النوع الجديد بيدخل على: مدير الفرع يشوف ويشغّل ويشوف سعر البيع (من غير تكلفة ولا اعتماد ولا تصدير)، الفني يشوف بس، الكاشير يشوف ويحصّل، والمطّلع مايشوفش. ' +
      '«التكلفة» مش بتتفتح غير لما «السعر» يكون مفتوح، و«يشوف» لو اتقفل بيقفل اللي فوقه. المالك دايمًا كل حاجة.</div></div>';
  }

  /* تفويض على مستوى الصفحة: زرار «اقفل الشاشة» بيشتغل حتى لو bind اتنادى قبل ما الشاشة تترسم */
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('#secLock') : null;
    if (!t) return;
    var r;
    try { r = lock(); } catch (e) { return; }
    if (r && r.ok) return;
    var msg = (r && r.msg) || 'مش قادر يقفل الشاشة';
    var oldEl = document.getElementById('pinMsgLive');
    if (oldEl) { try { oldEl.remove(); } catch (e) {} }
    {
      var d = document.createElement('div');
      d.id = 'pinMsgLive';
      d.setAttribute('role', 'alert');
      d.style.cssText = 'position:fixed;top:10px;left:8px;right:8px;z-index:9999;background:#b3261e;color:#fff;' +
        'padding:12px 16px;border-radius:12px;text-align:center;font-weight:700;font-size:14px;line-height:1.6;' +
        'box-shadow:0 8px 24px rgba(0,0,0,.28);font-family:inherit;direction:rtl';
      d.textContent = msg;
      document.body.appendChild(d);
      setTimeout(function () { try { d.remove(); } catch (e) {} }, 6000);
    }
  }, true);

  function bind() {
    document.querySelectorAll('[data-sectab]').forEach(function (b) {
      b.onclick = function () { tab = this.getAttribute('data-sectab'); window.__qarar2.go('security'); };
    });
    var lk = $('secLock');
    if (lk) lk.onclick = function () {
      var r = lock();
      if (!r.ok) {
        var m = $('pinMsg');
        if (m) { m.textContent = r.msg; m.className = 'qdate-hint bad'; }
        else {
          try { window.QUI && window.QUI.toast ? window.QUI.toast(r.msg) : alert(r.msg); } catch (e) {}
          var host = document.getElementById('secLock') ? document.getElementById('secLock').closest('.panel') : null;
          if (host && !document.getElementById('pinMsgLive')) {
            var d = document.createElement('div');
            d.id = 'pinMsgLive'; d.className = 'qdate-hint bad'; d.style.marginTop = '8px';
            d.textContent = r.msg;
            host.appendChild(d);
            setTimeout(function () { try { d.remove(); } catch (e) {} }, 6000);
          }
        }
      }
    };
    var sv = $('pinSave');
    if (sv) sv.onclick = function () {
      var a = $('pinNew').value, b = $('pinNew2').value, msg = $('pinMsg');
      if (a !== b) { msg.textContent = 'الرقمين مش زي بعض'; msg.className = 'qdate-hint bad'; return; }
      setPin(a).then(function (r) {
        if (!r.ok) { msg.textContent = r.msg; msg.className = 'qdate-hint bad'; return; }
        sessionStorage.setItem(ACT, String(now()));
        window.QUI.modal({
          title: 'كود الاسترداد — اكتبه في مكان أمين',
          sub: 'لو نسيت الرمز السري، الكود ده هو الطريق الوحيد لاسترجاعه. مش هيتعرض تاني.',
          okText: 'حفظته',
          body: '<div style="font-family:ui-monospace,monospace;font-size:24px;letter-spacing:6px;text-align:center;padding:16px;background:var(--surface-2);border:1px solid var(--border-strong);border-radius:12px;direction:ltr">' + esc(r.recovery) + '</div>' +
            '<div class="qm-note" style="margin-top:10px">الكود مش مخزّن زي ما هو، وبيتحول لنفس تشفير الرمز السري.</div>',
          onOk: function () { window.__qarar2.go('security'); }
        });
      });
    };
    var cl = $('pinClear');
    if (cl) cl.onclick = function () {
      var old = $('pinOld'), msg = $('pinMsg');
      clearPin(old ? old.value : '').then(function (r) {
        if (!r.ok) { msg.textContent = r.msg; msg.className = 'qdate-hint bad'; return; }
        window.__qarar2.go('security');
      });
    };
    var rc = $('pinRecover');
    if (rc) rc.onclick = function () {
      window.QUI.modal({
        title: 'استرداد الرمز السري بكود الاسترداد',
        sub: 'الكود اللي اتكتب مرة واحدة وقت ما حدّدت الرمز السري.',
        okText: 'غيّر الرمز السري',
        body: '<label><div class="fl">كود الاسترداد</div><input class="input" id="rcCode" placeholder="XXXXXXXXXX" style="letter-spacing:3px;direction:ltr;text-align:center"></label>' +
          '<label style="display:block;margin-top:10px"><div class="fl">الرمز السري الجديد</div><input class="input" id="rcPin" inputmode="numeric" maxlength="8" style="letter-spacing:8px;text-align:center"></label>',
        onOk: function (h, api) {
          resetWithRecovery(h.querySelector('#rcCode').value.trim().toUpperCase(), h.querySelector('#rcPin').value).then(function (r) {
            if (!r.ok) { api.msg(r.msg, true); return; }
            window.__qarar2.go('security');
          });
          return false;
        }
      });
    };
    var al = $('autoLock');
    if (al) al.onchange = function () { var s = load(); s.autolock = Number(this.value) || 0; save(s); window.__qarar2.go('security'); };
    document.querySelectorAll('.permBox').forEach(function (cb) {
      cb.onchange = function () {
        var s = load(), role = this.getAttribute('data-role'), perm = this.getAttribute('data-perm');
        s.perms[role] = s.perms[role] || {};
        s.perms[role][perm] = this.checked ? 1 : 0;
        save(s);
        audit((this.checked ? 'فتح' : 'قفل') + ' صلاحية «' + ((PERMS.filter(function (p) { return p.k === perm; })[0] || {}).t || perm) + '» لـ ' + ((ROLES.filter(function (x) { return x.k === role; })[0] || {}).t || role), { module: 'security' });
      };
    });
    document.querySelectorAll('.typePermBox').forEach(function (cb) {
      cb.onchange = function () {
        var tid = this.getAttribute('data-tid'), role = this.getAttribute('data-trole'), cap = this.getAttribute('data-tcap');
        var res = setTypePerm(tid, role, cap, this.checked);
        if (!res || !res.ok) { alert((res && res.msg) || 'مقدرناش نحفظ التغيير'); }
        window.__qarar2.go('security');
      };
    });
    var srch = $('audSearch');
    if (srch) srch.oninput = function () {
      var q = this.value.trim();
      document.querySelectorAll('#audTable tbody tr').forEach(function (tr) {
        tr.style.display = !q || tr.innerText.indexOf(q) >= 0 ? '' : 'none';
      });
    };
  }

  /* قفل تلقائي بعد سكون */
  var lastTouch = now();
  ['mousedown', 'keydown', 'touchstart', 'wheel'].forEach(function (ev) {
    document.addEventListener(ev, function () { lastTouch = now(); }, { passive: true });
  });
  setInterval(function () {
    var s = load();
    if (!s.pin || !s.autolock || lockHost) return;
    if (now() - lastTouch > s.autolock * 60000) lockUI();
  }, 20000);

  function hook() { hookStore(); try { if (window.QTypes) ensureTypes(window.QTypes.list()); } catch (e) {} }
  if (document.readyState !== 'loading') hook(); else document.addEventListener('DOMContentLoaded', hook);

  window.QSec = { render: view, bind: bind, can: can, guard: guard, roleOf: roleOf, branchOf: branchOf, me: me, inScope: inScope, mask: mask,
    ask: ask, lock: lock, hasPin: hasPin, anyPin: anyPin, setPin: setPin, verifyPin: verifyPin, clearPin: clearPin, resetWithRecovery: resetWithRecovery,
    noteFail: noteFail, clearFails: clearFails, lockLeft: lockLeft, fails: fails,
    audit: audit, log: auditList, verifyChain: verifyChain, PERMS: PERMS, ROLES: ROLES,
    canType: canType, ensureTypes: ensureTypes, typeMatrix: typeMatrix, setTypePerm: setTypePerm, activateType: activateType, TYPE_ROLES: TYPE_ROLES, TYPE_CAPS: TYPE_CAPS };
})();
