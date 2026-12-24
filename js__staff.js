/* QARAR — نواة نظام الموظفين (محلي فقط، بدون UI)
   العقد: window.QStaff في المتصفح، وmodule.exports في Node للاختبار.
   التخزين: localStorage بمفتاح 'qarar.staff.v1' والجلسة 'qarar.staff.session'.
   الأمان: الـPIN وكود الدعوة لا يُحفظان صريحين أبدًا — SHA-256 نقي متزامن
   + salt عشوائي لكل موظف + 1000 تكرار. الرد اللي فيه PIN/دعوة يظهر مرة واحدة.
   المزامنة الحقيقية (Worker + D1) لسه عقد موثّق في API_CONTRACT + mockMerge تجريبي.
   أمان جهاز مشترك (رادع محلي، مش حماية ضد استخراج localStorage):
   - غياب جلسة موظف لا يعني مالك. المالك المثبت = جلسة QAuth (تلقائيًا من
     qarar2.session أو QAuth.session) أو setOwnerProof({email}) صراحة من الواجهة.
     fallback موثّق بس: أول إعداد من غير أي موظفين (bootstrap)، أو بيئة Node
     للاختبارات القديمة (test-fallback) — ودول legacy مش proven، فـcan() بتفضل
     false من غير جلسة موظف زي العقد القديم، لكن guard/إدارة الموظفين بيعدّوا.
     في المتصفح مع وجود موظفين ومن غير QAuth = anonymous وبيترفض من
     staff/approve/settings/reports وإدارة الموظفين والتدقيق وطلبات الأجهزة.
   - قفل دخول تصاعدي لكل ID+جهاز محفوظ في التخزين (يصمد reload): بعد 5 فشل
     30 ثانية وبيتضاعف لحد 15 دقيقة، والنجاح بيصفّر. الرسائل عامة ومابتكشفش
     وجود الحساب (القفل بيتحسب للـID الغلط كمان).
   - كود الدعوة = سر ثانٍ: مطلوب مرة واحدة على كل جهاز جديد للموظفين الجدد/
     بعد resetInvite، وبعدها الجهاز يتوثّق. جهاز معتمد من قبل الميزة دي
     (حساب قديم من غير secondSecretRequired) بيترحّل ويتوثّق تلقائيًا.
     حساب قديم من غير inviteHash يدخل بالـPIN مؤقتًا مع needsSecondSecret
     وتنبيه للمالك، والعلاج resetInvite من المالك — من غير قفل مفاجئ.
     حدّ التوافق: نداء login القديم بثلاثة وسائط في Node (من غير invite في
     opts ومن غير setOwnerProof صريح) بيترحّل كـlegacy؛ واجهة المتصفح بتبعت
     invite دايمًا فالتشديد شغال فيها.
   تبديل حساب (qarar:account من auth بعد عزل الخزنة، وقبل كتابة جلسة
   الحساب الجديد): إثبات المالك الصريح بيتصفّر لـanonymous صريح فورًا —
   مش «تلقائي»، لأن التلقائي كان هيقرأ جلسة QAuth القديمة (لسه بتاعة
   الحساب اللي فات لحظة الحدث) ويرجّع إثباته تحت الحساب الجديد. الإثبات
   الجديد بييجي بس من مزامنة auth (setOwnerProof في showApp). ولو
   localStorage محجوب وmemoryShim شغال، قاعدة الموظفين متقسمة buckets
   بهوية إيميل المالك المثبت: قاعدة حساب ما تتقراش ولا تتكتب فوقها تحت
   غيره، والعودة لحساب بتسترجع قاعدته هو بس. مفاتيح الجهاز (جلسة
   الموظف/القفل/معرف الجهاز) بره التقسيم زي DEVICE_KEEP في auth: الجلسة
   ما بتتمسحش بالحدث، وsession() بتعيد قراءتها والتحقق منها ضد قاعدة
   الحساب الحالي (لو الموظف مش فيها بتتلغي هناك)، والقفل ما بيتصفرش
   بالتبديل. كتابات «الليمبو» بين الحدث ومزامنة الإثبات (تدقيق دخول
   فاشل مثلًا) في bucket مؤقت ما بيندمجش ولا يطغى على قاعدة حساب مثبت
   موجودة؛ ولو الحساب الجديد مالوش قاعدة أصلًا بيتبنّاها (bootstrap). */
(function () {
  'use strict';

  var KEY = 'qarar.staff.v1';
  var SESSION_KEY = 'qarar.staff.session';
  var DEVICE_KEY = 'qarar.staff.deviceId';
  var LOCK_KEY = 'qarar.staff.lock.v1';
  var LOCK_AFTER = 5, LOCK_BASE_SEC = 30, LOCK_MAX_SEC = 900;
  var SENSITIVE_PERMS = ['staff', 'approve', 'settings', 'reports', 'credit_approve', 'refund_approve', 'qc_release', 'price_change'];
  var AUDIT_MAX = 300;
  var HASH_ROUNDS = 1000;
  var INVITE_DAYS = 7;

  var PERMS = [
    { k: 'view', t: 'عرض' },
    { k: 'sell', t: 'بيع/كاشير' },
    { k: 'stock', t: 'مخزون' },
    { k: 'purchase', t: 'شراء' },
    { k: 'approve', t: 'اعتماد' },
    { k: 'reports', t: 'تقارير' },
    { k: 'settings', t: 'إعدادات' },
    { k: 'staff', t: 'إدارة موظفين' }
  ];
  /* صلاحيات تخصصية أصلية (power pack): منفصلة عن PERMS الأساسية عشان
     العقود/الاختبارات القديمة (8 صلاحيات + 5 أدوار) ما تتكسرش، لكن
     cleanPerms/can/guard بيتعاملوا مع ALL_PERMS كلها بنفس الطريقة. */
  var SPECIALTY_PERMS = [
    { k: 'dispense',       t: 'صرف أدوية/روشتات',   en: 'Dispense',        d: 'صرف الروشتات والأدوية للعملاء', specialty: true },
    { k: 'qc_release',     t: 'إفراج جودة (QC)',     en: 'QC release',      d: 'اعتماد إفراج المنتج بعد فحص الجودة', specialty: true },
    { k: 'recipe_edit',    t: 'تعديل وصفات',         en: 'Edit recipes',    d: 'إنشاء وتعديل وصفات التصنيع/المطبخ', specialty: true },
    { k: 'credit_approve', t: 'اعتماد آجل/ائتمان',   en: 'Approve credit',  d: 'الموافقة على البيع الآجل وحدود الائتمان', specialty: true },
    { k: 'coldchain',      t: 'سلسلة التبريد',       en: 'Cold chain',      d: 'متابعة حرارة التبريد وتسجيل الانحرافات', specialty: true },
    { k: 'repair_close',   t: 'إغلاق إصلاح',         en: 'Close repairs',   d: 'إغلاق أوامر الإصلاح وتسليمها', specialty: true },
    { k: 'price_change',   t: 'تغيير أسعار',         en: 'Change prices',   d: 'تعديل أسعار البيع المعروضة', specialty: true },
    { k: 'refund_approve', t: 'اعتماد مرتجع/استرداد', en: 'Approve refunds', d: 'الموافقة على المرتجعات ورد الفلوس', specialty: true }
  ];
  var ALL_PERMS = PERMS.concat(SPECIALTY_PERMS);
  var PERM_KEYS = ALL_PERMS.map(function (p) { return p.k; });
  function permLabel(k) {
    for (var i = 0; i < ALL_PERMS.length; i++) if (ALL_PERMS[i].k === k) return ALL_PERMS[i].t;
    return k;
  }

  var ROLES = {
    cashier: { k: 'cashier', t: 'كاشير', perms: ['view', 'sell'] },
    stock:   { k: 'stock',   t: 'أمين مخزون', perms: ['view', 'stock'] },
    sales:   { k: 'sales',   t: 'مبيعات', perms: ['view', 'sell', 'stock', 'reports'] },
    manager: { k: 'manager', t: 'مدير فرع', perms: ['view', 'sell', 'stock', 'purchase', 'approve', 'reports'] },
    viewer:  { k: 'viewer',  t: 'مشاهد فقط', perms: ['view'] }
  };
  /* أدوار مقترحة للصلاحيات التخصصية: createEmployee/setRole بيقبلوها فعليًا
     (ALL_ROLES)، وROLES الأساسية زي ما هي للتوافق. المالك يقدر يعدّل perms بعدين. */
  var SUGGESTED_ROLES = {
    pharmacist:     { k: 'pharmacist',     t: 'صيدلي متخصص',    perms: ['view', 'sell', 'stock', 'dispense', 'coldchain'] },
    qc_officer:     { k: 'qc_officer',     t: 'مسؤول جودة',      perms: ['view', 'stock', 'reports', 'qc_release', 'coldchain'] },
    head_chef:      { k: 'head_chef',      t: 'شيف/خباز رئيسي',  perms: ['view', 'stock', 'recipe_edit'] },
    credit_officer: { k: 'credit_officer', t: 'مسؤول آجل',       perms: ['view', 'sell', 'reports', 'credit_approve'] },
    coldchain_tech: { k: 'coldchain_tech', t: 'فني تبريد',       perms: ['view', 'stock', 'coldchain'] },
    repair_tech:    { k: 'repair_tech',    t: 'فني إصلاح',       perms: ['view', 'stock', 'repair_close'] },
    shift_lead:     { k: 'shift_lead',     t: 'مشرف وردية',      perms: ['view', 'sell', 'stock', 'approve', 'price_change', 'refund_approve'] }
  };
  var ALL_ROLES = {};
  Object.keys(ROLES).forEach(function (k) { ALL_ROLES[k] = ROLES[k]; });
  Object.keys(SUGGESTED_ROLES).forEach(function (k) { ALL_ROLES[k] = SUGGESTED_ROLES[k]; });

  var TASK_STATUSES = ['جديدة', 'شغالة', 'خلصت', 'محتاجة مراجعة'];
  var TASK_PRIORITIES = ['عالية', 'عادية', 'منخفضة'];
  /* توافق واجهة: الإدخال يقبل عربي أو إنجليزي، والتخزين دايمًا بالعربي (صيغة واحدة).
     والمخرجات فيها status/priority بالعربي للعرض + statusKey/priorityKey بالإنجليزي. */
  var TASK_STATUS_KEYS = { 'جديدة': 'new', 'شغالة': 'doing', 'خلصت': 'done', 'محتاجة مراجعة': 'review' };
  var TASK_PRIORITY_KEYS = { 'عالية': 'high', 'عادية': 'normal', 'منخفضة': 'low' };
  var STATUS_ALIASES = {
    'new': 'جديدة', 'todo': 'جديدة', 'open': 'جديدة',
    'doing': 'شغالة', 'in_progress': 'شغالة', 'in-progress': 'شغالة', 'inprogress': 'شغالة',
    'done': 'خلصت', 'completed': 'خلصت', 'complete': 'خلصت',
    'review': 'محتاجة مراجعة', 'needs_review': 'محتاجة مراجعة', 'needs-review': 'محتاجة مراجعة'
  };
  var PRIORITY_ALIASES = {
    'high': 'عالية', 'urgent': 'عالية',
    'normal': 'عادية', 'medium': 'عادية', 'mid': 'عادية',
    'low': 'منخفضة'
  };
  function normalizeStatus(v) {
    v = str(v);
    if (TASK_STATUSES.indexOf(v) >= 0) return v;
    return STATUS_ALIASES[v.toLowerCase()] || null;
  }
  function normalizePriority(v) {
    v = str(v);
    if (TASK_PRIORITIES.indexOf(v) >= 0) return v;
    return PRIORITY_ALIASES[v.toLowerCase()] || null;
  }

  /* ---------- أدوات عامة ---------- */
  function err(msg) { return { ok: false, msg: msg }; }
  function str(v) { return v == null ? '' : String(v).trim(); }
  var nowOverride = null; /* حقن وقت للاختبار فقط (_setNow / login opts.now) */
  function nowMs() { return nowOverride != null ? nowOverride : Date.now(); }
  function nowISO() { return new Date(nowMs()).toISOString(); }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  /* أرقام عربية-هندية -> لاتينية (للـPIN والـID اللي بيكتبهم الموظف) */
  function latinDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function touch(e) {
    var prev = e && e.updatedAt ? Date.parse(e.updatedAt) : 0;
    var t = nowMs();
    if (prev && t <= prev) t = prev + 1; /* updatedAt لازم يتقدم فعلًا عشان الدمج */
    e.updatedAt = new Date(t).toISOString();
    return e;
  }
  function randBytes(n) {
    var a = new Array(n), i;
    try {
      var c = (typeof crypto !== 'undefined' && crypto.getRandomValues) ? crypto : null;
      if (c) { var u = new Uint8Array(n); c.getRandomValues(u); for (i = 0; i < n; i++) a[i] = u[i]; return a; }
    } catch (e) { /* نكمل بالبديل */ }
    for (i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    return a;
  }
  function randHex(nBytes) {
    return randBytes(nBytes).map(function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
  }
  function randFrom(chars, n) {
    var bytes = randBytes(n), out = '';
    for (var i = 0; i < n; i++) out += chars.charAt(bytes[i] % chars.length);
    return out;
  }
  function genPin() {
    var b = randBytes(3);
    var n = ((b[0] << 16) | (b[1] << 8) | b[2]) % 1000000;
    return ('000000' + n).slice(-6);
  }
  function uid(prefix) {
    return prefix + '-' + Date.now().toString(36).toUpperCase() + '-' + randFrom('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 4);
  }

  /* ---------- SHA-256 نقي متزامن ---------- */
  var K256 = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function sha256(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var mathPow = Math.pow, maxWord = mathPow(2, 32);
    var result = '', words = [], bitLen = ascii.length * 8;
    var hash = sha256.h = sha256.h || [], i, j;
    var isPrime = {};
    for (var candidate = 2; hash.length < 8; candidate++) {
      if (!isPrime[candidate]) {
        for (i = 0; i < 313; i += candidate) isPrime[i] = candidate;
        hash[hash.length] = (mathPow(candidate, 0.5) * maxWord) | 0;
      }
    }
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) {
      j = ascii.charCodeAt(i); /* المدخل دايمًا UTF-8 bytes من sha256Utf8 */
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = (bitLen / maxWord) | 0;
    words[words.length] = bitLen;
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), oldHash = hash;
      hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2];
        var a = hash[0], e = hash[4];
        var temp1 = hash[7]
          + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25))
          + ((e & hash[5]) ^ (~e & hash[6]))
          + K256[i]
          + (w[i] = (i < 16) ? w[i] : (
              w[i - 16]
              + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3))
              + w[i - 7]
              + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))
            ) | 0);
        var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) {
      for (j = 3; j + 1; j--) {
        var b = (hash[i] >> (j * 8)) & 255;
        result += ((b < 16) ? '0' : '') + b.toString(16);
      }
    }
    return result;
  }
  function sha256Utf8(s) { return sha256(unescape(encodeURIComponent(String(s)))); }
  function hashSecret(secret, salt) {
    var h = sha256Utf8(salt + ':' + secret);
    for (var i = 1; i < HASH_ROUNDS; i++) h = sha256Utf8(h + ':' + salt);
    return h;
  }
  function safeEqual(a, b) {
    a = String(a || ''); b = String(b || '');
    if (a.length !== b.length) return false;
    var d = 0;
    for (var i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  }

  /* ---------- التخزين ---------- */
  var storageOverride = null;
  /* بديل تخزين عند حجب localStorage (وضع خاص مثلًا): خزنة الحسابات في
     auth بتشتغل على localStorage فما بتأثرش فيه، فالعزل هنا مسؤوليتنا.
     قاعدة الموظفين (KEY) بس هي اللي بتتقسم buckets بهوية إيميل المالك
     المثبت (identity)؛ قبل أي إثبات/بعد حدث تبديل وقبل مزامنة الإثبات
     الجديد الكتابات بتروح bucket مؤقت (pending) ما بيظهرش تحت حساب
     مثبت عنده قاعدة أصلًا. باقي المفاتيح (جلسة موظف/قفل/معرف جهاز/
     qarar2.session) جهازية مشتركة زي DEVICE_KEEP في auth. في وضع
     localStorage الطبيعي الـshim ما بيستخدمش أصلًا وتتبّع الهوية فيه
     بلا أثر على السطح — بس لو الحجب حصل في نص الجلسة بيكون مربوط صح. */
  var memoryShim = (function () {
    var device = {};
    var buckets = {}; /* email -> {KEY: raw} */
    var pending = {};
    var identity = ''; /* email الحساب المربوط، أو '' = pending */
    function normEmail(v) { return str(v).toLowerCase(); }
    function accountBucket() {
      if (!identity) return pending;
      if (!buckets[identity]) buckets[identity] = {};
      return buckets[identity];
    }
    function bucketFor(k) { return k === KEY ? accountBucket() : device; }
    return {
      getItem: function (k) {
        var m = bucketFor(k);
        return Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null;
      },
      setItem: function (k, v) { bucketFor(k)[k] = String(v); },
      removeItem: function (k) { delete bucketFor(k)[k]; },
      /* حدث تبديل حساب: القاعدة الحالية تتجمّد تحت هوية صاحبها (المربوطة
         أصلًا، أو outgoing المستنتجة لحظة الحدث لو لسه pending من
         bootstrap) وبعدين سطح فاضي مؤقت — قاعدة اللي فات ما تتقراش ولا
         تتكتب فوقها تحت اللي جاي. pending مالوش صاحب معروف بيترمي
         (fail-closed: ما يتسابش يظهر تحت حساب غير صاحبه). */
      _switchAccount: function (outgoingEmail) {
        var out = identity || normEmail(outgoingEmail);
        if (!identity && out && pending[KEY] != null && !buckets[out]) buckets[out] = pending;
        pending = {};
        identity = '';
      },
      /* إثبات مالك بإيميل: اربط القاعدة بهويته. لو عنده قاعدة محفوظة هي
         اللي تظهر وكتابات الليمبو المؤقتة بتترمي (ما تندمجش ولا تطغى)؛
         لو مالوش وقاعدة الليمبو فيها بيانات (bootstrap قبل أول إثبات)
         بيتبنّاها زي ما هي. تغيير إيميل مثبت من غير حدث تبديل بيبدّل
         الـbucket برضه دفاعيًا. */
      _bindIdentity: function (email) {
        var id = normEmail(email);
        if (!id || id === identity) return;
        if (!identity) {
          if (!buckets[id] && pending[KEY] != null) buckets[id] = pending;
          pending = {};
        }
        identity = id;
        if (!buckets[id]) buckets[id] = {};
      },
      _clearAll: function () { device = {}; buckets = {}; pending = {}; identity = ''; }
    };
  })();
  function store() {
    if (storageOverride) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        var probe = '__qarar_staff_probe__';
        localStorage.setItem(probe, '1'); localStorage.removeItem(probe);
        return localStorage;
      }
    } catch (e) { /* وضع خاص/محجوب — ذاكرة مؤقتة */ }
    return memoryShim;
  }
  function emptyDb() {
    return { v: 1, employees: [], tasks: [], messages: [], notifications: [], audit: [], pendingDevices: [] };
  }
  function load() {
    try {
      var raw = store().getItem(KEY);
      if (!raw) return emptyDb();
      var db = JSON.parse(raw);
      if (!db || typeof db !== 'object') return emptyDb();
      ['employees', 'tasks', 'messages', 'notifications', 'audit', 'pendingDevices'].forEach(function (k) {
        if (!Array.isArray(db[k])) db[k] = [];
      });
      db.v = 1;
      return db;
    } catch (e) { return emptyDb(); }
  }
  function save(db) {
    try { store().setItem(KEY, JSON.stringify(db)); return true; }
    catch (e) { return false; }
  }
  function readSessionRaw() {
    try {
      var raw = store().getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function writeSession(s) {
    try {
      if (s) store().setItem(SESSION_KEY, JSON.stringify(s));
      else store().removeItem(SESSION_KEY);
    } catch (e) { /* تجاهل */ }
  }

  /* ---------- مساعدات داخلية ---------- */
  function findEmp(db, id) {
    id = str(id).toUpperCase();
    for (var i = 0; i < db.employees.length; i++) if (db.employees[i].id === id) return db.employees[i];
    return null;
  }
  function publicEmp(e) {
    if (!e) return null;
    return {
      id: e.id, name: e.name, role: e.role, branch: e.branch || '',
      perms: (e.perms || []).slice(), status: e.status || 'active',
      devices: clone(e.devices || []), deviceLimit: e.deviceLimit || 2,
      inviteExpiresAt: e.inviteExpiresAt || null,
      needsPinReset: !e.pinHash,
      /* ترحيل السر الثاني: من غير inviteHash = محتاج resetInvite من المالك،
         وpending = عنده كود بس لسه ما اتوثّقش على أي جهاز */
      needsSecondSecret: !e.inviteHash,
      hasSecondSecret: !!e.inviteHash,
      secondSecretEnrolled: Array.isArray(e.secondSecretDevices) && e.secondSecretDevices.length > 0,
      secondSecretPending: !!e.inviteHash && !(Array.isArray(e.secondSecretDevices) && e.secondSecretDevices.length),
      createdAt: e.createdAt, updatedAt: e.updatedAt || e.createdAt
    };
  }
  function cleanPerms(perms) {
    if (!Array.isArray(perms)) return null;
    var out = [];
    perms.forEach(function (p) { if (PERM_KEYS.indexOf(p) >= 0 && out.indexOf(p) < 0) out.push(p); });
    return out;
  }
  function actorOf(db) {
    var s = readSessionRaw();
    if (s && s.empId && findEmp(db, s.empId)) return s.empId;
    return ownerProof() ? 'owner' : 'anonymous';
  }
  function auditLog(db, actor, action, detail) {
    var at = nowISO();
    db.audit.push({ id: uid('AUD'), at: at, actor: actor || 'owner', action: action, detail: detail || '', updatedAt: at });
    if (db.audit.length > AUDIT_MAX) db.audit = db.audit.slice(db.audit.length - AUDIT_MAX);
  }
  function notifyIn(db, forId, title, body, kind) {
    var at = nowISO();
    var n = {
      id: uid('NTF'), forId: forId, title: str(title), body: str(body), kind: kind || 'info',
      read: false, at: at, createdAt: at, updatedAt: at
    };
    db.notifications.push(n);
    return n;
  }
  function validParty(db, id) {
    id = str(id);
    if (id === 'owner') return true;
    if (id.indexOf('branch:') === 0) return str(id.slice(7)).length > 0;
    return !!findEmp(db, id);
  }
  function partyName(db, id) {
    if (id === 'owner') return 'المالك';
    if (str(id).indexOf('branch:') === 0) return 'فرع ' + str(id).slice(7);
    var e = findEmp(db, id);
    return e ? e.name : str(id);
  }
  function threadId(a, b) {
    a = str(a); b = str(b);
    if (a.indexOf('branch:') === 0) return a;
    if (b.indexOf('branch:') === 0) return b;
    var pair = [a, b].sort();
    return 'thr:' + pair[0] + '|' + pair[1];
  }
  function genEmpId(db) {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (var tries = 0; tries < 200; tries++) {
      var id = 'QR-' + randFrom(chars, 4) + '-' + randFrom('0123456789', 4);
      if (!findEmp(db, id)) return id;
    }
    return 'QR-' + randFrom(chars, 4) + '-' + String(Date.now() % 10000);
  }
  function genInvite() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return 'INV-' + randFrom(chars, 4) + '-' + randFrom(chars, 4);
  }
  function setPinOn(emp, pin) {
    emp.pinSalt = randHex(16);
    emp.pinHash = hashSecret(pin, emp.pinSalt);
  }
  function setInviteOn(emp) {
    var invite = genInvite();
    emp.inviteSalt = randHex(16);
    emp.inviteHash = hashSecret(invite, emp.inviteSalt);
    emp.inviteExpiresAt = new Date(nowMs() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
    /* كود جديد (إنشاء أو reset) = سر ثانٍ لازم يتوثّق من جديد على كل جهاز */
    emp.secondSecretRequired = true;
    emp.secondSecretDevices = [];
    emp.secondSecretEnrolledAt = null;
    emp.secondSecretAlertAt = null;
    return invite;
  }
  function wrap(fn, fallback) {
    return function () {
      try { return fn.apply(null, arguments); }
      catch (e) { return fallback !== undefined ? clone(fallback) : err('حصلت مشكلة غير متوقعة — جرّب تاني'); }
    };
  }

  /* ---------- الموظفين ---------- */
  function createEmployee(input) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    input = input || {};
    var name = str(input.name);
    if (!name) return err('اكتب اسم الموظف الأول');
    var role = str(input.role) || 'viewer';
    if (!ALL_ROLES[role]) return err('الدور ده مش معروف — اختار دور من القائمة');
    var perms;
    if (input.perms !== undefined) {
      perms = cleanPerms(input.perms);
      if (!perms) return err('الصلاحيات لازم تكون قائمة');
    } else perms = ALL_ROLES[role].perms.slice();
    var pin = input.pin == null || input.pin === '' ? genPin() : latinDigits(str(input.pin));
    if (!/^\d{6}$/.test(pin)) return err('الـPIN لازم يكون 6 أرقام بالظبط');
    var deviceLimit = parseInt(input.deviceLimit, 10);
    if (!(deviceLimit >= 1 && deviceLimit <= 10)) deviceLimit = 2;

    var db = load();
    var at = nowISO();
    var emp = {
      id: genEmpId(db), name: name, role: role, branch: str(input.branch),
      perms: perms, status: 'active', devices: [], deviceLimit: deviceLimit,
      createdAt: at, updatedAt: at
    };
    setPinOn(emp, pin);
    var invite = setInviteOn(emp);
    db.employees.push(emp);
    auditLog(db, actorOf(db), 'employee.create', 'اتعمل حساب موظف ' + emp.name + ' (' + emp.id + ') بدور ' + ALL_ROLES[role].t);
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    /* الـPIN والدعوة بيظهروا هنا مرة واحدة بس ومش بيتحفظوا صريحين */
    return { ok: true, employee: publicEmp(emp), pin: pin, invite: invite };
  }

  function listEmployees(filter) {
    var db = load();
    var list = db.employees.map(publicEmp);
    if (filter && typeof filter === 'object') {
      if (filter.status) list = list.filter(function (e) { return e.status === filter.status; });
      if (filter.branch) list = list.filter(function (e) { return e.branch === filter.branch; });
      if (filter.role) list = list.filter(function (e) { return e.role === filter.role; });
    }
    return list;
  }
  function getEmployee(id) { return publicEmp(findEmp(load(), id)); }

  function mutateEmp(id, fn, action, detailFn) {
    var db = load();
    var emp = findEmp(db, id);
    if (!emp) return err('الموظف ده مش موجود');
    var r = fn(emp, db);
    if (r && r.ok === false) return r;
    touch(emp);
    if (action) auditLog(db, actorOf(db), action, detailFn ? detailFn(emp) : '');
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    var out = { ok: true, employee: publicEmp(emp) };
    if (r && typeof r === 'object') Object.keys(r).forEach(function (k) { if (k !== 'ok') out[k] = r[k]; });
    return out;
  }

  function setStatus(id, status) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    if (status !== 'active' && status !== 'disabled') return err('الحالة لازم تكون active أو disabled');
    var r = mutateEmp(id, function (emp) { emp.status = status; },
      status === 'disabled' ? 'employee.disable' : 'employee.enable',
      function (emp) { return (status === 'disabled' ? 'اتعطّل حساب ' : 'اتفعّل حساب ') + emp.name + ' (' + emp.id + ')'; });
    if (r.ok && status === 'disabled') {
      var s = readSessionRaw();
      if (s && s.empId === r.employee.id) writeSession(null);
    }
    return r;
  }
  function setPerms(id, perms) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    var clean = cleanPerms(perms);
    if (!clean) return err('الصلاحيات لازم تكون قائمة');
    return mutateEmp(id, function (emp) { emp.perms = clean; }, 'employee.perms',
      function (emp) { return 'اتغيّرت صلاحيات ' + emp.name + ' (' + emp.id + ') إلى: ' + (clean.join(', ') || 'بدون صلاحيات'); });
  }
  function setRole(id, role) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    role = str(role);
    if (!ALL_ROLES[role]) return err('الدور ده مش معروف — اختار دور من القائمة');
    return mutateEmp(id, function (emp) { emp.role = role; emp.perms = ALL_ROLES[role].perms.slice(); }, 'employee.role',
      function (emp) { return 'اتغيّر دور ' + emp.name + ' (' + emp.id + ') إلى ' + ALL_ROLES[role].t + ' واتظبطت صلاحياته على الافتراضي'; });
  }
  function setDeviceLimit(id, n) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    n = parseInt(n, 10);
    if (!(n >= 1 && n <= 10)) return err('حد الأجهزة لازم يكون من 1 لـ10');
    return mutateEmp(id, function (emp) { emp.deviceLimit = n; }, 'device.limit',
      function (emp) { return 'اتغيّر حد أجهزة ' + emp.name + ' إلى ' + n; });
  }
  function resetPin(id) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    var pin = genPin();
    var r = mutateEmp(id, function (emp) { setPinOn(emp, pin); }, 'employee.pin_reset',
      function (emp) { return 'اتعمل PIN جديد لـ' + emp.name + ' (' + emp.id + ')'; });
    if (!r.ok) return r;
    return { ok: true, pin: pin, employee: r.employee };
  }
  function changePin(id, oldPin, newPin) {
    newPin = latinDigits(str(newPin));
    if (!/^\d{6}$/.test(newPin)) return err('الـPIN الجديد لازم يكون 6 أرقام بالظبط');
    var db = load(), emp = findEmp(db, id);
    if (!emp) return err('الموظف ده مش موجود');
    if (!emp.pinHash || !safeEqual(hashSecret(latinDigits(str(oldPin)), emp.pinSalt), emp.pinHash)) {
      return err('الـPIN الحالي غلط');
    }
    setPinOn(emp, newPin); touch(emp);
    auditLog(db, emp.id, 'employee.pin_change', 'غيّر ' + emp.name + ' الـPIN بتاعه بنفسه');
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, employee: publicEmp(emp) };
  }
  function resetInvite(id) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    var invite = null;
    var r = mutateEmp(id, function (emp) { invite = setInviteOn(emp); }, 'employee.invite_reset',
      function (emp) { return 'اتعمل كود دعوة جديد لـ' + emp.name + ' (' + emp.id + ') صالح ' + INVITE_DAYS + ' أيام'; });
    if (!r.ok) return r;
    return { ok: true, invite: invite, inviteExpiresAt: r.employee.inviteExpiresAt, employee: r.employee };
  }
  function verifyInvite(id, invite) {
    var db = load(), emp = findEmp(db, id);
    if (!emp) return err('الموظف ده مش موجود');
    if (!emp.inviteHash) return err('مفيش كود دعوة فعّال للحساب ده');
    if (emp.inviteExpiresAt && Date.parse(emp.inviteExpiresAt) < nowMs()) return err('كود الدعوة انتهت صلاحيته — اعمل كود جديد');
    var code = str(invite).toUpperCase();
    if (!safeEqual(hashSecret(code, emp.inviteSalt), emp.inviteHash)) return err('كود الدعوة غلط');
    return { ok: true, valid: true, employee: publicEmp(emp) };
  }

  /* ---------- الدخول والجلسة والأجهزة ---------- */
  function deviceId() {
    try {
      var d = store().getItem(DEVICE_KEY);
      if (!d) { d = 'dev-' + randHex(6); store().setItem(DEVICE_KEY, d); }
      return d;
    } catch (e) { return 'dev-' + randHex(6); }
  }

  /* ---------- إثبات المالك: غياب جلسة موظف ≠ مالك ---------- */
  var ownerProofExplicit; /* undefined=تلقائي، null=anonymous صريح، object=مالك مثبت */
  function isBrowserEnv() {
    return typeof window !== 'undefined' && typeof document !== 'undefined';
  }
  function qauthSession() {
    try {
      var g = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
      if (g && g.QAuth && typeof g.QAuth.session === 'function') {
        var a = g.QAuth.session();
        if (a && a.email) return { email: str(a.email), name: str(a.name) };
      }
    } catch (e) { /* نكمل لقراءة الجلسة المحفوظة */ }
    try {
      var raw = store().getItem('qarar2.session');
      var s = raw ? JSON.parse(raw) : null;
      if (s && s.email && !(s.exp && s.exp < nowMs())) return { email: str(s.email), name: str(s.name) };
    } catch (e) { /* تجاهل */ }
    return null;
  }
  /* بيرجع {kind, proven, legacy?, email?} أو null لو anonymous.
     proven=true بس لجلسة QAuth أو إثبات صريح؛ bootstrap/test-fallback
     legacy=true وproven=false عشان عقد can() القديم ما يتكسرش. */
  function ownerProof() {
    if (ownerProofExplicit !== undefined) return ownerProofExplicit ? clone(ownerProofExplicit) : null;
    var qa = qauthSession();
    if (qa) return { kind: 'qauth', email: qa.email, name: qa.name, proven: true };
    if (!load().employees.length) return { kind: 'bootstrap', proven: false, legacy: true };
    if (!isBrowserEnv()) return { kind: 'test-fallback', proven: false, legacy: true };
    return null;
  }
  /* setOwnerProof({email, name?}) أو (true) = مالك مثبت؛ (false|null) =
     anonymous صريح (جهاز مشترك/دخول ID)؛ (undefined) = رجوع للتلقائي. */
  function setOwnerProof(proof) {
    if (proof === undefined) ownerProofExplicit = undefined;
    else if (proof === null || proof === false) ownerProofExplicit = null;
    else if (proof === true) ownerProofExplicit = { kind: 'explicit', proven: true };
    else if (proof && typeof proof === 'object' && (proof.email || proof.kind)) {
      ownerProofExplicit = { kind: str(proof.kind) || 'explicit', email: str(proof.email), name: str(proof.name), proven: true };
      /* اربط قاعدة memoryShim بهوية المالك المثبت (بلا أثر في وضع
         localStorage الطبيعي). false/true/undefined ما بيبدّلوش الـbucket:
         دخول ID (false) لازم يفضل شايف قاعدة نفس المحل عشان الموظف
         يدخل، والإثبات بلا إيميل مالوش هوية يتقسم عليها. */
      if (ownerProofExplicit.email) {
        try { memoryShim._bindIdentity(ownerProofExplicit.email); } catch (e) { /* تجاهل */ }
      }
    } else return err('إثبات المالك لازم يكون جلسة QAuth فيها email، أو true/false');
    return { ok: true, ownerProof: ownerProof(), isOwnerMode: isOwnerMode() };
  }
  function isAnonymous() { return !session() && !ownerProof(); }

  /* تبديل حساب (qarar:account): صفّر حالة الحساب في الذاكرة فورًا.
     الإثبات بيبقى anonymous صريح (null) مش تلقائي (undefined): الحدث
     بيتبعت من isolateForAccount قبل ما جلسة الحساب الجديد تتكتب، فلسه
     QAuth/qarar2.session ممكن يكونوا بتوع اللي فات، والتلقائي كان
     هيرجّع إثباته تحت الجديد. كده أي مسار تبديل ما يعدّيش على مزامنة
     auth في showApp يفضل مقفول لحد إثبات جديد صريح. مفيش حالة حساب
     تانية في الذاكرة: القاعدة والجلسة بيتقروا من التخزين كل مرة
     (load/readSessionRaw)، وجلسة الموظف جهازية ما بتتمسش هنا —
     session() بتعيد التحقق منها ضد قاعدة الحساب الحالي. */
  function resetAccountMemory() {
    var outgoing = (ownerProofExplicit && ownerProofExplicit.email) || '';
    if (!outgoing) {
      var qa = qauthSession(); /* لحظة الحدث دي لسه هوية اللي فات — لتسمية bucket الـshim بس */
      if (qa) outgoing = qa.email;
    }
    ownerProofExplicit = null;
    try { memoryShim._switchAccount(outgoing); } catch (e) { /* تجاهل */ }
  }
  try {
    if (typeof window !== 'undefined' && window.addEventListener) {
      window.addEventListener('qarar:account', resetAccountMemory);
    }
  } catch (e) { /* تجاهل */ }

  /* ---------- قفل محاولات الدخول (ID+جهاز، يصمد reload) ---------- */
  function loadLocks() {
    try {
      var raw = store().getItem(LOCK_KEY);
      var o = raw ? JSON.parse(raw) : null;
      return (o && typeof o === 'object' && !Array.isArray(o)) ? o : {};
    } catch (e) { return {}; }
  }
  function saveLocks(o) {
    var now = nowMs(), keys = Object.keys(o);
    keys.forEach(function (k) {
      var e = o[k];
      if (!e || (now - (e.lastAt || 0) > 24 * 60 * 60 * 1000 && !(e.lockUntil > now))) delete o[k];
    });
    keys = Object.keys(o);
    if (keys.length > 200) {
      keys.sort(function (a, b) { return (o[a].lastAt || 0) - (o[b].lastAt || 0); });
      keys.slice(0, keys.length - 200).forEach(function (k) { delete o[k]; });
    }
    try { store().setItem(LOCK_KEY, JSON.stringify(o)); } catch (e) { /* تجاهل */ }
  }
  function lockKeyFor(id, dev) { return str(id).toUpperCase() + '|' + str(dev); }
  function lockState(id, dev) {
    var e = loadLocks()[lockKeyFor(id, dev)];
    var retry = e && e.lockUntil > nowMs() ? Math.ceil((e.lockUntil - nowMs()) / 1000) : 0;
    return { locked: retry > 0, retryAfterSec: retry, lockUntil: retry ? e.lockUntil : null, fails: e ? (e.fails || 0) : 0 };
  }
  function waitText(sec) {
    sec = Math.max(1, Math.ceil(sec));
    if (sec < 60) return sec + ' ثانية';
    var m = Math.floor(sec / 60), r = sec % 60;
    return m + ' دقيقة' + (r ? ' و' + r + ' ثانية' : '');
  }
  function recordLoginFail(id, dev) {
    var o = loadLocks(), k = lockKeyFor(id, dev);
    var e = o[k] || { fails: 0, lockUntil: 0, lastAt: 0 };
    e.fails = (e.fails || 0) + 1;
    e.lastAt = nowMs();
    if (e.fails >= LOCK_AFTER) {
      var sec = Math.min(LOCK_BASE_SEC * Math.pow(2, e.fails - LOCK_AFTER), LOCK_MAX_SEC);
      e.lockUntil = nowMs() + sec * 1000;
    }
    o[k] = e; saveLocks(o);
    return lockState(id, dev);
  }
  function clearLoginFails(id, dev) {
    var o = loadLocks(), k = lockKeyFor(id, dev);
    if (o[k]) { delete o[k]; saveLocks(o); }
  }
  function loginLock(id, devId) { return lockState(id, str(devId) || deviceId()); }
  function inviteState(emp, invite) {
    if (!emp.inviteHash) return 'none';
    if (emp.inviteExpiresAt && Date.parse(emp.inviteExpiresAt) < nowMs()) return 'expired';
    if (!str(invite)) return 'missing';
    return safeEqual(hashSecret(str(invite).toUpperCase(), emp.inviteSalt), emp.inviteHash) ? 'ok' : 'wrong';
  }

  function login(id, pin, devId, opts) {
    /* opts: نص = كود دعوة، أو {invite|secondSecret, strict, now} — now لحقن وقت الاختبار */
    if (opts && typeof opts === 'object' && typeof opts.now === 'number') {
      var prevNow = nowOverride;
      nowOverride = opts.now;
      try { return loginCore(id, pin, devId, opts); }
      finally { nowOverride = prevNow; }
    }
    return loginCore(id, pin, devId, opts);
  }
  function loginCore(id, pin, devId, opts) {
    var invite = '', inviteSupplied = false, strictOpt = false;
    if (typeof opts === 'string') { invite = opts; inviteSupplied = true; }
    else if (opts && typeof opts === 'object') {
      if ('invite' in opts || 'secondSecret' in opts) inviteSupplied = true;
      invite = str(opts.invite != null ? opts.invite : opts.secondSecret);
      strictOpt = !!opts.strict;
    }
    /* التشديد شغال في المتصفح، أو مع إثبات مالك صريح، أو لو الواجهة بعتت
       حقل الدعوة (حتى فاضي). النداء القديم في Node من غير opts = ترحيل legacy. */
    var strictSecond = strictOpt || inviteSupplied || isBrowserEnv() || ownerProofExplicit !== undefined;
    var db = load();
    var emp = findEmp(db, id);
    var dev = str(devId) || deviceId();
    var GENERIC = 'بيانات الدخول غلط — راجع الرقم والـPIN' + (strictSecond ? ' وكود الدعوة لو مطلوب' : '');
    function fail(msg, extra, count) {
      var st = null;
      if (count) {
        st = recordLoginFail(id, dev);
        if (st.locked) msg += ' — اتقفل الدخول مؤقتًا عشان محاولات غلط كتير، استنى ' + waitText(st.retryAfterSec) + ' وجرّب تاني.';
      }
      auditLog(db, emp ? emp.id : (str(id).toUpperCase() || 'unknown'), 'login.fail', 'محاولة دخول فاشلة' + (emp ? ' لـ' + emp.name + ' (' + emp.id + ')' : ' برقم غير معروف') + ': ' + msg);
      save(db);
      var out = err(msg);
      if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
      if (st && st.locked) { out.locked = true; out.retryAfterSec = st.retryAfterSec; out.lockUntil = st.lockUntil; }
      return out;
    }
    var lock = lockState(id, dev);
    if (lock.locked) {
      return fail('محاولات دخول غلط كتير — استنى ' + waitText(lock.retryAfterSec) + ' وجرّب تاني، وراجع بيانات الدخول كويس.',
        { locked: true, retryAfterSec: lock.retryAfterSec, lockUntil: lock.lockUntil }, false);
    }
    /* رسالة واحدة للـID الغلط والـPIN الغلط والحساب اللي محتاج reset PIN:
       مفيش كشف لوجود الحساب، والقفل بيتحسب في كل الحالات */
    if (!emp || !emp.pinHash ||
        !safeEqual(hashSecret(latinDigits(str(pin)), emp.pinSalt), emp.pinHash)) {
      return fail(GENERIC, null, true);
    }

    /* ----- السر الثاني (كود الدعوة) بعد صحة الـPIN ----- */
    var needsSecondSecret = !emp.inviteHash;
    var trustedDevices = Array.isArray(emp.secondSecretDevices) ? emp.secondSecretDevices.slice() : [];
    var secondEnrolled = false;
    emp.devices = Array.isArray(emp.devices) ? emp.devices : [];
    var known = null;
    emp.devices.forEach(function (d) { if (d && d.id === dev) known = d; });
    if (needsSecondSecret) {
      /* حساب قديم من غير كود: يدخل بالـPIN مؤقتًا، علم + تنبيه مالك مرة واحدة */
      if (!emp.secondSecretAlertAt) {
        emp.secondSecretAlertAt = nowISO();
        notifyIn(db, 'owner', 'حساب موظف من غير سر ثانٍ',
          emp.name + ' (' + emp.id + ') دخل بالـPIN بس لأنه معندوش كود دعوة. اعمل له «إعادة كود دعوة» من إدارة الموظفين وابعت له الكود، وهيتطلب منه مرة واحدة على كل جهاز.',
          'security');
      }
    } else {
      var trusted = trustedDevices.indexOf(dev) >= 0;
      /* جهاز معتمد من قبل الميزة وحساب قديم: يترحّل ويتوثّق من غير قفل مفاجئ */
      var grandfather = !trusted && !!known && known.status === 'approved' && !emp.secondSecretRequired;
      var mustProve = !trusted && !grandfather;
      if (mustProve && !strictSecond && !invite) {
        trustedDevices.push(dev); secondEnrolled = true; /* ترحيل legacy في Node بس */
      } else if (mustProve || invite) {
        var ist = inviteState(emp, invite);
        if (ist === 'wrong') return fail(GENERIC, { needSecondSecret: true }, true);
        if (mustProve && ist === 'missing') {
          return fail('الدخول على الجهاز ده محتاج كود الدعوة كسر ثانٍ مرة واحدة — اكتبه مع الـID والـPIN. لو الكود مش معاك، اطلب من المالك يعملك «إعادة كود دعوة».',
            { needSecondSecret: true }, false);
        }
        if (mustProve && ist === 'expired') {
          return fail('كود الدعوة انتهت صلاحيته — اطلب من المالك يعملك «إعادة كود دعوة» وابعت الكود الجديد هنا مرة واحدة عشان الجهاز يتوثّق.',
            { needSecondSecret: true, ownerResetInvite: true }, false);
        }
        if (ist === 'ok' && !trusted) {
          trustedDevices.push(dev); secondEnrolled = true;
          emp.secondSecretEnrolledAt = nowISO();
        }
      }
      if (grandfather) { trustedDevices.push(dev); secondEnrolled = true; }
      emp.secondSecretDevices = trustedDevices;
    }

    if (emp.status === 'disabled') {
      clearLoginFails(id, dev);
      return fail('الحساب ده معطّل — كلّم المالك يفعّله', null, false);
    }

    if (!known) {
      if (emp.devices.length === 0) {
        /* أول جهاز يتعتمد تلقائيًا */
        known = { id: dev, status: 'approved', addedAt: nowISO(), lastSeenAt: nowISO() };
        emp.devices.push(known);
        auditLog(db, emp.id, 'device.auto_approve', 'اتعتمد أول جهاز لـ' + emp.name + ' تلقائيًا (' + dev + ')');
      } else {
        var pending = null;
        db.pendingDevices.forEach(function (p) { if (p.empId === emp.id && p.deviceId === dev) pending = p; });
        if (!pending) {
          pending = { empId: emp.id, deviceId: dev, at: nowISO(), updatedAt: nowISO(), status: 'pending' };
          db.pendingDevices.push(pending);
          auditLog(db, emp.id, 'device.pending', 'طلب اعتماد جهاز جديد لـ' + emp.name + ' (' + dev + ')');
          notifyIn(db, 'owner', 'طلب اعتماد جهاز', emp.name + ' بيحاول يدخل من جهاز جديد ومحتاج موافقتك', 'device');
        } else { pending.at = nowISO(); touch(pending); }
        var over = emp.devices.length >= (emp.deviceLimit || 2);
        clearLoginFails(id, dev); /* البيانات صح، الاعتماد بس اللي ناقص */
        return fail(
          over ? 'وصلت لحد الأجهزة المسموح (' + (emp.deviceLimit || 2) + ') — الجهاز ده محتاج موافقة المالك'
               : 'الجهاز ده جديد ومش معتمد — استنى موافقة المالك وبعدين ادخل تاني',
          { needApproval: true, needsSecondSecret: needsSecondSecret, secondSecretEnrolled: secondEnrolled }, false
        );
      }
    }
    known.lastSeenAt = nowISO();
    touch(emp);
    var session = {
      empId: emp.id, name: emp.name, role: emp.role, branch: emp.branch || '',
      perms: (emp.perms || []).slice(), deviceId: dev, at: nowISO(),
      needsSecondSecret: needsSecondSecret
    };
    auditLog(db, emp.id, 'login.success', 'دخل ' + emp.name + ' (' + emp.id + ') من جهاز ' + dev +
      (needsSecondSecret ? ' (بالـPIN بس — محتاج سر ثانٍ)' : secondEnrolled ? ' (اتوثّق الجهاز بالسر الثاني)' : ''));
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    clearLoginFails(id, dev); /* النجاح بيصفّر عداد القفل */
    writeSession(session);
    var out = { ok: true, session: clone(session), employee: publicEmp(emp),
      needsSecondSecret: needsSecondSecret, secondSecretEnrolled: !needsSecondSecret && trustedDevices.indexOf(dev) >= 0 };
    if (needsSecondSecret) {
      out.warning = 'دخلت بالـPIN مؤقتًا لأن حسابك معندوش كود دعوة لسه — اطلب من المالك يعملك «إعادة كود دعوة»، وبعدها الكود هيتطلب مرة واحدة على كل جهاز.';
    }
    return out;
  }
  function session() {
    var s = readSessionRaw();
    if (!s || !s.empId) return null;
    var db = load(), emp = findEmp(db, s.empId);
    if (!emp || emp.status === 'disabled') { writeSession(null); return null; }
    if (s.deviceId && Array.isArray(emp.devices) && emp.devices.length) {
      var approved = emp.devices.some(function (d) { return d && d.id === s.deviceId && d.status === 'approved'; });
      if (!approved) { writeSession(null); return null; }
    }
    /* الصلاحيات دايمًا من الحساب الحالي مش من نسخة الجلسة القديمة */
    return {
      empId: emp.id, name: emp.name, role: emp.role, branch: emp.branch || '',
      perms: (emp.perms || []).slice(), deviceId: s.deviceId || '', at: s.at || null,
      needsSecondSecret: !emp.inviteHash
    };
  }
  function logout() { writeSession(null); return { ok: true }; }
  function isOwnerMode() { return !session() && !!ownerProof(); }
  function can(perm) {
    if (PERM_KEYS.indexOf(perm) < 0) return false; /* صلاحية مش معرفة = مرفوضة دايمًا */
    var s = session();
    if (s) return s.perms.indexOf(perm) >= 0;
    var proof = ownerProof();
    /* مالك مثبت بـQAuth/إثبات صريح = كل الصلاحيات. bootstrap/test-fallback
       legacy مش proven، فـcan بتفضل false من غير جلسة موظف (العقد القديم). */
    return !!(proof && proof.proven);
  }
  /* فرض إدارة الموظفين في الـAPI المحلي: مالك مثبت (أو bootstrap/اختبار
     legacy) يعدّي، موظف بصلاحية staff يعدّي، وanonymous يترفض — غياب جلسة
     الموظف لوحده مش مالك، فالموظف/الزائر مايزوّدش صلاحياته بنفسه. */
  function requireStaffAdmin() {
    var s = session();
    if (s) {
      if (s.perms.indexOf('staff') >= 0) return null;
      return err('مش مسموح لك بـ«إدارة موظفين» — الإجراء ده محتاج صلاحية إدارة موظفين، اطلبها من المالك');
    }
    if (ownerProof()) return null;
    return err('مش مسموح بـ«إدارة موظفين» — سجّل دخول كمالك الأول بحسابك (QAuth)، أو كموظف له صلاحية إدارة موظفين. غياب جلسة الموظف مش معناه مالك.');
  }
  function guard(perm) {
    if (can(perm)) return { ok: true };
    var s = session();
    var proof = ownerProof();
    /* أول إعداد/اختبار legacy: المالك المحلي يعدّي من البوابة، لكن can()
       بتفضل false لحد ما يبقى فيه إثبات QAuth فعلي (توافق مقصود وموثّق) */
    if (!s && proof && proof.legacy) return { ok: true };
    var label = permLabel(perm);
    return err(s
      ? 'مش مسموح لك بـ«' + label + '» — اطلب الصلاحية من المالك'
      : 'مش مسموح بـ«' + label + '» — سجّل دخول كمالك الأول بحسابك (QAuth) أو كموظف له الصلاحية. غياب جلسة الموظف مش معناه مالك.');
  }
  function pendingDevices() {
    var s = session();
    if (s ? s.perms.indexOf('staff') < 0 : !ownerProof()) return [];
    var db = load();
    return db.pendingDevices.map(function (p) {
      var emp = findEmp(db, p.empId);
      return {
        empId: p.empId, employeeName: emp ? emp.name : '', deviceId: p.deviceId,
        at: p.at, updatedAt: p.updatedAt || p.at, status: 'pending'
      };
    });
  }
  function approveDevice(empId, devId) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    var db = load(), emp = findEmp(db, empId), dev = str(devId);
    if (!emp) return err('الموظف ده مش موجود');
    if (!dev) return err('حدّد الجهاز الأول');
    emp.devices = Array.isArray(emp.devices) ? emp.devices : [];
    var already = emp.devices.some(function (d) { return d && d.id === dev; });
    if (!already && emp.devices.length >= (emp.deviceLimit || 2)) {
      return err('الموظف وصل لحد الأجهزة (' + (emp.deviceLimit || 2) + ') — ارفع الحد أو شيل جهاز قديم الأول');
    }
    db.pendingDevices = db.pendingDevices.filter(function (p) { return !(p.empId === emp.id && p.deviceId === dev); });
    if (!already) emp.devices.push({ id: dev, status: 'approved', addedAt: nowISO(), lastSeenAt: null });
    touch(emp);
    auditLog(db, actorOf(db), 'device.approve', 'اتعتمد جهاز ' + dev + ' لـ' + emp.name + ' (' + emp.id + ')');
    notifyIn(db, emp.id, 'اتعتمد جهازك', 'المالك وافق على جهازك الجديد — تقدر تدخل دلوقتي', 'device');
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, employee: publicEmp(emp) };
  }
  function rejectDevice(empId, devId) {
    var denied = requireStaffAdmin(); if (denied) return denied;
    var db = load(), emp = findEmp(db, empId), dev = str(devId);
    if (!emp) return err('الموظف ده مش موجود');
    if (!dev) return err('حدّد الجهاز الأول');
    var beforePending = db.pendingDevices.length;
    db.pendingDevices = db.pendingDevices.filter(function (p) { return !(p.empId === emp.id && p.deviceId === dev); });
    var beforeDevices = (emp.devices || []).length;
    emp.devices = (emp.devices || []).filter(function (d) { return !(d && d.id === dev); });
    if (db.pendingDevices.length === beforePending && emp.devices.length === beforeDevices) {
      return err('الجهاز ده مش موجود لا في الطلبات ولا في المعتمدة');
    }
    touch(emp);
    auditLog(db, actorOf(db), 'device.reject', 'اترفض/اتشال جهاز ' + dev + ' من حساب ' + emp.name + ' (' + emp.id + ')');
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, employee: publicEmp(emp) };
  }

  /* ---------- المهام ---------- */
  function publicTask(t) {
    var out = clone(t);
    out.status = normalizeStatus(out.status) || out.status;
    out.priority = normalizePriority(out.priority) || out.priority;
    out.statusKey = TASK_STATUS_KEYS[out.status] || '';
    out.priorityKey = TASK_PRIORITY_KEYS[out.priority] || '';
    return out;
  }
  function createTask(input) {
    input = input || {};
    var title = str(input.title);
    if (!title) return err('اكتب عنوان المهمة الأول');
    var priority = normalizePriority(str(input.priority) || 'عادية');
    if (!priority) return err('الأولوية لازم تكون: عالية/عادية/منخفضة أو high/normal/low');
    var db = load();
    var assigneeId = str(input.assigneeId).toUpperCase();
    var assignee = null;
    if (assigneeId) {
      assignee = findEmp(db, assigneeId);
      if (!assignee) return err('الموظف المسندة له المهمة مش موجود');
      if (assignee.status === 'disabled') return err('الموظف ده حسابه معطّل — فعّله أو اختار غيره');
    }
    var at = nowISO();
    var task = {
      id: uid('TSK'), title: title, assigneeId: assigneeId, priority: priority,
      due: str(input.due), note: str(input.note), status: 'جديدة', comments: [],
      proof: '', from: str(input.from) || actorOf(db),
      messageId: str(input.messageId), createdAt: at, updatedAt: at
    };
    db.tasks.push(task);
    if (assignee) notifyIn(db, assignee.id, 'مهمة جديدة: ' + title,
      'أولوية ' + priority + (task.due ? ' — التسليم ' + task.due : ''), 'task');
    auditLog(db, task.from, 'task.create', 'اتعملت مهمة «' + title + '»' + (assignee ? ' لـ' + assignee.name : ' بدون إسناد'));
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, task: publicTask(task) };
  }
  function listTasks(filter) {
    var db = load();
    var list = db.tasks.slice();
    if (filter && typeof filter === 'object') {
      if (filter.assigneeId) list = list.filter(function (t) { return t.assigneeId === str(filter.assigneeId).toUpperCase(); });
      if (filter.status) {
        var wantStatus = normalizeStatus(filter.status) || filter.status;
        list = list.filter(function (t) { return (normalizeStatus(t.status) || t.status) === wantStatus; });
      }
      if (filter.priority) {
        var wantPriority = normalizePriority(filter.priority) || filter.priority;
        list = list.filter(function (t) { return (normalizePriority(t.priority) || t.priority) === wantPriority; });
      }
      if (filter.from) list = list.filter(function (t) { return t.from === filter.from; });
    }
    list.sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });
    return list.map(publicTask);
  }
  function findTask(db, id) {
    for (var i = 0; i < db.tasks.length; i++) if (db.tasks[i].id === id) return db.tasks[i];
    return null;
  }
  function setTaskStatus(id, status, proof) {
    status = normalizeStatus(status);
    if (!status) return err('حالة المهمة لازم تكون: ' + TASK_STATUSES.join(' / ') + ' أو new/doing/done/review');
    var db = load(), task = findTask(db, id);
    if (!task) return err('المهمة دي مش موجودة');
    task.status = status;
    if (proof !== undefined && proof !== null && str(proof)) task.proof = str(proof);
    touch(task);
    var actor = actorOf(db);
    if (task.from && task.from !== actor && (task.from === 'owner' || findEmp(db, task.from))) {
      notifyIn(db, task.from, 'المهمة بقت «' + status + '»', task.title, 'task');
    }
    if (task.assigneeId && task.assigneeId !== actor && task.assigneeId !== task.from) {
      notifyIn(db, task.assigneeId, 'المهمة بقت «' + status + '»', task.title, 'task');
    }
    auditLog(db, actor, 'task.status', 'المهمة «' + task.title + '» بقت ' + status);
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, task: publicTask(task) };
  }
  function commentTask(id, input) {
    if (typeof input === 'string') input = { text: input };
    input = input || {};
    var text = str(input.text);
    if (!text) return err('اكتب التعليق الأول');
    var db = load(), task = findTask(db, id);
    if (!task) return err('المهمة دي مش موجودة');
    var by = str(input.by) || actorOf(db);
    var comment = { by: by, text: text, at: nowISO() };
    task.comments = Array.isArray(task.comments) ? task.comments : [];
    task.comments.push(comment);
    touch(task);
    [task.assigneeId, task.from].forEach(function (who, idx, arr) {
      if (who && who !== by && arr.indexOf(who) === idx && (who === 'owner' || findEmp(db, who))) {
        notifyIn(db, who, 'تعليق جديد على مهمة', task.title + ': ' + text.slice(0, 80), 'task');
      }
    });
    auditLog(db, by, 'task.comment', 'تعليق على المهمة «' + task.title + '»');
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, task: publicTask(task), comment: clone(comment) };
  }
  function deleteTask(id) {
    var db = load(), task = findTask(db, id);
    if (!task) return err('المهمة دي مش موجودة');
    db.tasks = db.tasks.filter(function (t) { return t.id !== id; });
    auditLog(db, actorOf(db), 'task.delete', 'اتمسحت المهمة «' + task.title + '»');
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true };
  }

  /* ---------- الشات ---------- */
  function sendMessage(input) {
    input = input || {};
    var from = str(input.from) || actorOf(load());
    var to = str(input.to);
    var text = str(input.text);
    var attachmentName = str(input.attachmentName);
    if (!to) return err('حدّد الرسالة رايحة لمين');
    if (!text && !attachmentName) return err('اكتب الرسالة الأول');
    var db = load();
    if (!validParty(db, from)) return err('المرسِل مش معروف');
    if (!validParty(db, to)) return err('المستقبِل مش موجود — راجع الرقم أو اسم الفرع');
    if (from === to) return err('مش هينفع تبعت رسالة لنفسك');
    var at = nowISO();
    var msg = {
      id: uid('MSG'), thread: threadId(from, to), from: from, to: to, text: text,
      at: at, readBy: [from], replyTo: str(input.replyTo), attachmentName: attachmentName,
      createdAt: at, updatedAt: at
    };
    db.messages.push(msg);
    var preview = text ? text.slice(0, 80) : 'مرفق: ' + attachmentName;
    if (to === 'owner') {
      notifyIn(db, 'owner', 'رسالة من ' + partyName(db, from), preview, 'message');
    } else if (to.indexOf('branch:') === 0) {
      var branch = to.slice(7);
      db.employees.forEach(function (e) {
        if (e.branch === branch && e.id !== from && e.status !== 'disabled') {
          notifyIn(db, e.id, 'رسالة لفرع ' + branch + ' من ' + partyName(db, from), preview, 'message');
        }
      });
    } else {
      notifyIn(db, to, 'رسالة من ' + partyName(db, from), preview, 'message');
    }
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, message: clone(msg) };
  }
  function threadVisibleTo(db, msg, forId) {
    if (msg.from === forId || msg.to === forId) return true;
    if (msg.to.indexOf('branch:') === 0) {
      if (forId === 'owner') return true; /* المالك يشوف رسائل الفروع */
      var emp = findEmp(db, forId);
      return !!(emp && emp.branch === msg.to.slice(7));
    }
    return false;
  }
  function listThreads(forId) {
    forId = str(forId) || actorOf(load());
    var db = load();
    var byThread = {};
    db.messages.forEach(function (m) {
      if (!threadVisibleTo(db, m, forId)) return;
      if (!byThread[m.thread]) byThread[m.thread] = [];
      byThread[m.thread].push(m);
    });
    var out = Object.keys(byThread).map(function (thread) {
      var msgs = byThread[thread].slice().sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); });
      var last = msgs[msgs.length - 1];
      var unread = msgs.filter(function (m) {
        return m.from !== forId && (m.readBy || []).indexOf(forId) < 0;
      }).length;
      var title;
      if (thread.indexOf('branch:') === 0) title = 'فرع ' + thread.slice(7);
      else {
        var other = last.from === forId ? last.to : last.from;
        title = partyName(db, other);
      }
      return { thread: thread, last: clone(last), unread: unread, title: title, updatedAt: last.updatedAt || last.at };
    });
    out.sort(function (a, b) { return String(b.last.at).localeCompare(String(a.last.at)); });
    return out;
  }
  function listMessages(thread) {
    var db = load();
    return db.messages
      .filter(function (m) { return m.thread === thread; })
      .sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); })
      .map(clone);
  }
  function markRead(thread, by) {
    by = str(by) || actorOf(load());
    if (!str(thread)) return err('حدّد المحادثة الأول');
    var db = load(), count = 0;
    db.messages.forEach(function (m) {
      if (m.thread === thread && (m.readBy || []).indexOf(by) < 0) {
        m.readBy = (m.readBy || []).concat([by]);
        touch(m); count++;
      }
    });
    if (count && !save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, count: count };
  }
  function taskFromMessage(messageId, opts) {
    opts = opts || {};
    var db = load();
    var msg = null;
    db.messages.forEach(function (m) { if (m.id === messageId) msg = m; });
    if (!msg) return err('الرسالة دي مش موجودة');
    var assigneeId = str(opts.assigneeId).toUpperCase();
    if (!assigneeId) {
      if (msg.to !== 'owner' && msg.to.indexOf('branch:') !== 0) assigneeId = msg.to;
      else if (msg.from !== 'owner') assigneeId = msg.from;
    }
    var title = str(opts.title) || (msg.text ? msg.text.slice(0, 90) : 'متابعة مرفق: ' + (msg.attachmentName || 'رسالة'));
    return createTask({
      title: title, assigneeId: assigneeId, priority: opts.priority, due: opts.due,
      note: 'اتعملت من رسالة شات (' + partyName(db, msg.from) + ' ← ' + partyName(db, msg.to) + '): ' + (msg.text || msg.attachmentName || ''),
      from: str(opts.from) || actorOf(db), messageId: msg.id
    });
  }

  /* ---------- الإشعارات ---------- */
  function notify(forId, input) {
    input = input || {};
    forId = str(forId);
    if (!forId) return err('حدّد الإشعار رايح لمين');
    if (!str(input.title) && !str(input.body)) return err('اكتب عنوان أو نص الإشعار');
    var db = load();
    if (forId !== 'owner' && !findEmp(db, forId)) return err('المستقبِل مش موجود');
    var n = notifyIn(db, forId, input.title, input.body, input.kind);
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, notification: clone(n) };
  }
  function listNotifications(forId) {
    forId = str(forId);
    return load().notifications
      .filter(function (n) { return n.forId === forId; })
      .sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); })
      .map(clone);
  }
  function unreadCount(forId) {
    forId = str(forId);
    return load().notifications.filter(function (n) { return n.forId === forId && !n.read; }).length;
  }
  function markNotificationsRead(forId) {
    forId = str(forId);
    if (!forId) return err('حدّد الإشعارات بتاعة مين');
    var db = load(), count = 0;
    db.notifications.forEach(function (n) {
      if (n.forId === forId && !n.read) { n.read = true; touch(n); count++; }
    });
    if (count && !save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, count: count };
  }

  /* ---------- التدقيق ---------- */
  function audit() {
    var s = session();
    /* التدقيق حساس: مالك (مثبت/legacy) أو موظف reports/staff بس */
    if (s ? (s.perms.indexOf('reports') < 0 && s.perms.indexOf('staff') < 0) : !ownerProof()) return [];
    return load().audit.slice().reverse().map(clone); /* الأحدث الأول */
  }

  /* ---------- عقد المزامنة (Worker + D1) — توثيق + mock ---------- */
  var API_CONTRACT = {
    note: 'عقد مزامنة مستقبلي على Cloudflare Worker + D1. دلوقتي كل حاجة محلية في localStorage، ' +
      'وexportSyncPayload/mockMerge تجريبيين (mock) بدمج last-write-wins على updatedAt. ' +
      'عند التفعيل: الـPIN وكود الدعوة يتحقق منهما السيرفر فقط (hashed بـsalt + تكرار، والأفضل PBKDF2/Argon2 على السيرفر)، ' +
      'وممنوع أي PIN صريح في الطلبات بعد أول إعداد أو في الردود أو اللوجز. كل طلب موظف لازم توكن جلسة قصير العمر، ' +
      'والمالك له مصادقة منفصلة. حدّد محاولات الدخول (rate limit) على السيرفر، واعتماد الأجهزة يفضل بموافقة المالك.',
    endpoints: [
      { method: 'POST', path: '/staff/auth/login', auth: 'public+ratelimit', body: '{id, pin, deviceId, invite?} — invite سر ثانٍ مرة على كل جهاز جديد، مع قفل تصاعدي بعد فشل متكرر', returns: '{sessionToken, employee} أو {needApproval:true} أو {needSecondSecret:true} أو {locked:true, retryAfterSec}' },
      { method: 'POST', path: '/staff/auth/logout', auth: 'employee', body: '{}', returns: '{ok}' },
      { method: 'GET', path: '/staff/employees', auth: 'owner|perm:staff', returns: '{employees:[...بدون أي hashes]}' },
      { method: 'POST', path: '/staff/employees', auth: 'owner|perm:staff', body: '{name, role, branch, perms}', returns: '{employee, pin, invite} — الـPIN والدعوة مرة واحدة فقط' },
      { method: 'PATCH', path: '/staff/employees/:id', auth: 'owner|perm:staff', body: '{status?, role?, perms?, branch?, deviceLimit?}', returns: '{employee}' },
      { method: 'POST', path: '/staff/employees/:id/reset-pin', auth: 'owner|perm:staff', returns: '{pin} — مرة واحدة فقط' },
      { method: 'POST', path: '/staff/employees/:id/reset-invite', auth: 'owner|perm:staff', returns: '{invite, inviteExpiresAt} — مرة واحدة فقط' },
      { method: 'POST', path: '/staff/employees/:id/devices/:deviceId/approve', auth: 'owner|perm:staff', returns: '{employee}' },
      { method: 'POST', path: '/staff/employees/:id/devices/:deviceId/reject', auth: 'owner|perm:staff', returns: '{employee}' },
      { method: 'GET', path: '/staff/devices/pending', auth: 'owner|perm:staff', returns: '{pendingDevices:[...]}' },
      { method: 'GET', path: '/staff/tasks?assigneeId=&status=', auth: 'employee', returns: '{tasks:[...]}' },
      { method: 'POST', path: '/staff/tasks', auth: 'employee', body: '{title, assigneeId, priority, due, note}', returns: '{task}' },
      { method: 'PATCH', path: '/staff/tasks/:id', auth: 'employee', body: '{status?, proof?}', returns: '{task}' },
      { method: 'POST', path: '/staff/tasks/:id/comments', auth: 'employee', body: '{text}', returns: '{task, comment}' },
      { method: 'DELETE', path: '/staff/tasks/:id', auth: 'owner|creator', returns: '{ok}' },
      { method: 'GET', path: '/staff/threads', auth: 'employee|owner', returns: '{threads:[{thread,last,unread,title}]}' },
      { method: 'GET', path: '/staff/messages?thread=', auth: 'participant', returns: '{messages:[...]}' },
      { method: 'POST', path: '/staff/messages', auth: 'employee|owner', body: '{to, text, replyTo?, attachmentName?}', returns: '{message}' },
      { method: 'POST', path: '/staff/messages/read', auth: 'participant', body: '{thread}', returns: '{ok, count}' },
      { method: 'GET', path: '/staff/notifications', auth: 'employee|owner', returns: '{notifications:[...], unread}' },
      { method: 'POST', path: '/staff/notifications/read', auth: 'employee|owner', returns: '{ok, count}' },
      { method: 'GET', path: '/staff/audit', auth: 'owner|perm:reports', returns: '{audit:[...]}' },
      { method: 'POST', path: '/staff/sync', auth: 'employee|owner', body: '{since, payload}', returns: '{payload, report:{added,updated,conflicts}} — دمج last-write-wins على updatedAt' }
    ],
    schema: [
      'CREATE TABLE employees (',
      '  id TEXT PRIMARY KEY, name TEXT NOT NULL, role TEXT NOT NULL, branch TEXT DEFAULT \'\',',
      '  perms TEXT NOT NULL DEFAULT \'[]\', status TEXT NOT NULL DEFAULT \'active\',',
      '  device_limit INTEGER NOT NULL DEFAULT 2,',
      '  pin_salt TEXT, pin_hash TEXT, invite_salt TEXT, invite_hash TEXT, invite_expires_at TEXT,',
      '  created_at TEXT NOT NULL, updated_at TEXT NOT NULL',
      ');',
      'CREATE TABLE devices (',
      '  emp_id TEXT NOT NULL REFERENCES employees(id), device_id TEXT NOT NULL,',
      '  status TEXT NOT NULL DEFAULT \'pending\', added_at TEXT, last_seen_at TEXT, updated_at TEXT NOT NULL,',
      '  PRIMARY KEY (emp_id, device_id)',
      ');',
      'CREATE TABLE sessions (',
      '  token_hash TEXT PRIMARY KEY, emp_id TEXT NOT NULL REFERENCES employees(id),',
      '  device_id TEXT, created_at TEXT NOT NULL, expires_at TEXT NOT NULL',
      ');',
      'CREATE TABLE tasks (',
      '  id TEXT PRIMARY KEY, title TEXT NOT NULL, assignee_id TEXT, priority TEXT DEFAULT \'عادية\',',
      '  due TEXT DEFAULT \'\', note TEXT DEFAULT \'\', status TEXT NOT NULL DEFAULT \'جديدة\',',
      '  comments TEXT NOT NULL DEFAULT \'[]\', proof TEXT DEFAULT \'\', from_id TEXT, message_id TEXT,',
      '  created_at TEXT NOT NULL, updated_at TEXT NOT NULL',
      ');',
      'CREATE TABLE messages (',
      '  id TEXT PRIMARY KEY, thread TEXT NOT NULL, from_id TEXT NOT NULL, to_id TEXT NOT NULL,',
      '  text TEXT DEFAULT \'\', reply_to TEXT DEFAULT \'\', attachment_name TEXT DEFAULT \'\',',
      '  read_by TEXT NOT NULL DEFAULT \'[]\', at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL',
      ');',
      'CREATE INDEX idx_messages_thread ON messages(thread, at);',
      'CREATE TABLE notifications (',
      '  id TEXT PRIMARY KEY, for_id TEXT NOT NULL, title TEXT DEFAULT \'\', body TEXT DEFAULT \'\',',
      '  kind TEXT DEFAULT \'info\', read INTEGER NOT NULL DEFAULT 0,',
      '  at TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL',
      ');',
      'CREATE INDEX idx_notifications_for ON notifications(for_id, read);',
      'CREATE TABLE audit (',
      '  id TEXT PRIMARY KEY, at TEXT NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL,',
      '  detail TEXT DEFAULT \'\', updated_at TEXT NOT NULL',
      ');'
    ].join('\n')
  };

  function exportSyncPayload() {
    if (isAnonymous()) return err('مش مسموح بتصدير بيانات الموظفين — سجّل دخول كمالك أو كموظف الأول');
    var db = load();
    return {
      kind: 'qarar.staff.sync', version: 1, mock: true, exportedAt: nowISO(),
      /* بدون pinHash/inviteHash عمدًا: الأسرار ما تسافرش في حمولة عميل */
      employees: db.employees.map(publicEmp),
      tasks: db.tasks.map(publicTask), messages: clone(db.messages),
      notifications: clone(db.notifications), audit: clone(db.audit),
      pendingDevices: clone(db.pendingDevices)
    };
  }

  function stableStringify(v) {
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).sort().map(function (k) {
        return JSON.stringify(k) + ':' + stableStringify(v[k]);
      }).join(',') + '}';
    }
    return JSON.stringify(v);
  }
  function mergeCollection(db, key, incoming, keyOf, report, onReplace) {
    if (!Array.isArray(incoming)) return;
    var local = {};
    db[key].forEach(function (item, idx) { local[keyOf(item)] = idx; });
    incoming.forEach(function (item) {
      if (!item || typeof item !== 'object') { report.conflicts++; return; }
      var k = keyOf(item);
      if (!k) { report.conflicts++; return; }
      if (!(k in local)) {
        db[key].push(clone(item));
        local[k] = db[key].length - 1;
        report.added++;
        return;
      }
      var cur = db[key][local[k]];
      var inT = Date.parse(item.updatedAt || item.at || item.createdAt || '') || 0;
      var curT = Date.parse(cur.updatedAt || cur.at || cur.createdAt || '') || 0;
      if (inT > curT) {
        var next = clone(item);
        if (onReplace) next = onReplace(cur, next);
        db[key][local[k]] = next;
        report.updated++;
      } else if (inT <= curT) {
        /* نسخة أقدم/متزامنة مختلفة: المحلي يكسب ويتحسب تعارض (ما عدا تطابق تام) */
        var comparable = clone(item), curComparable = clone(cur);
        if (onReplace) comparable = onReplace(cur, comparable);
        if (stableStringify(comparable) !== stableStringify(curComparable)) report.conflicts++;
      }
    });
  }

  function mockMerge(payload) {
    if (payload && payload.payload && typeof payload.payload === 'object') payload = payload.payload;
    if (!payload || typeof payload !== 'object') return err('حمولة المزامنة مش صالحة');
    payload = clone(payload);
    if (Array.isArray(payload.tasks)) payload.tasks.forEach(function (t) {
      if (!t || typeof t !== 'object') return;
      t.status = normalizeStatus(t.status) || t.status;
      t.priority = normalizePriority(t.priority) || t.priority;
      delete t.statusKey; delete t.priorityKey; /* مفاتيح عرض بس، مش تخزين */
    });
    if (isAnonymous()) return err('مش مسموح بدمج بيانات الموظفين — سجّل دخول كمالك أو كموظف الأول');
    var db = load();
    var report = { added: 0, updated: 0, conflicts: 0 };
    var byCollection = {};
    function run(key, keyOf, onReplace) {
      var r = { added: 0, updated: 0, conflicts: 0 };
      mergeCollection(db, key, payload[key], keyOf, r, onReplace);
      byCollection[key] = r;
      report.added += r.added; report.updated += r.updated; report.conflicts += r.conflicts;
    }
    run('employees', function (e) { return e.id; }, function (cur, next) {
      /* الحمولة مفيهاش أسرار: نحافظ على الـhashes المحلية دايمًا */
      next.pinSalt = cur.pinSalt; next.pinHash = cur.pinHash;
      next.inviteSalt = cur.inviteSalt; next.inviteHash = cur.inviteHash;
      if (!next.inviteExpiresAt) next.inviteExpiresAt = cur.inviteExpiresAt;
      next.secondSecretRequired = cur.secondSecretRequired;
      next.secondSecretDevices = clone(cur.secondSecretDevices || []);
      next.secondSecretEnrolledAt = cur.secondSecretEnrolledAt || null;
      next.secondSecretAlertAt = cur.secondSecretAlertAt || null;
      delete next.needsPinReset; delete next.needsSecondSecret;
      delete next.hasSecondSecret; delete next.secondSecretEnrolled; delete next.secondSecretPending;
      return next;
    });
    /* موظف جاي من الدمج من غير PIN محلي: يدخل بعد resetPin من المالك */
    db.employees.forEach(function (e) { delete e.needsPinReset; delete e.needsSecondSecret; delete e.hasSecondSecret; delete e.secondSecretEnrolled; delete e.secondSecretPending; });
    run('tasks', function (t) { return t.id; });
    run('messages', function (m) { return m.id; });
    run('notifications', function (n) { return n.id; });
    run('audit', function (a) { return a.id || (a.at + '|' + a.actor + '|' + a.action + '|' + a.detail); });
    run('pendingDevices', function (p) { return p.empId + '|' + p.deviceId; });
    if (db.audit.length > AUDIT_MAX) db.audit = db.audit.slice(db.audit.length - AUDIT_MAX);
    auditLog(db, actorOf(db), 'sync.mock_merge',
      'دمج تجريبي (mock): اتضاف ' + report.added + '، اتحدّث ' + report.updated + '، تعارضات ' + report.conflicts);
    if (!save(db)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return {
      ok: true, mock: true,
      added: report.added, updated: report.updated, conflicts: report.conflicts,
      byCollection: byCollection
    };
  }

  /* ---------- اختبار فقط ---------- */
  function _setStorage(shim) {
    if (shim === null || shim === undefined) { storageOverride = null; return { ok: true }; }
    if (!shim || typeof shim.getItem !== 'function' || typeof shim.setItem !== 'function' || typeof shim.removeItem !== 'function') {
      return err('التخزين البديل لازم يكون فيه getItem/setItem/removeItem');
    }
    storageOverride = shim;
    return { ok: true };
  }
  function _reset() {
    try {
      store().removeItem(KEY); store().removeItem(SESSION_KEY); store().removeItem(DEVICE_KEY); store().removeItem(LOCK_KEY);
    } catch (e) { /* تجاهل */ }
    try { memoryShim._clearAll(); } catch (e) { /* تجاهل */ } /* buckets كل الحسابات، مش الحالي بس */
    ownerProofExplicit = undefined;
    nowOverride = null;
    return { ok: true };
  }
  function _setNow(ms) { nowOverride = (typeof ms === 'number' ? ms : null); return { ok: true, now: nowMs() }; }

  var QStaff = {
    PERMS: PERMS,
    SENSITIVE_PERMS: SENSITIVE_PERMS,
    SPECIALTY_PERMS: SPECIALTY_PERMS,
    ALL_PERMS: ALL_PERMS,
    permLabel: permLabel,
    ROLES: ROLES,
    SUGGESTED_ROLES: SUGGESTED_ROLES,
    ALL_ROLES: ALL_ROLES,
    TASK_STATUSES: TASK_STATUSES,
    TASK_PRIORITIES: TASK_PRIORITIES,
    TASK_STATUS_KEYS: TASK_STATUS_KEYS,
    TASK_PRIORITY_KEYS: TASK_PRIORITY_KEYS,
    API_CONTRACT: API_CONTRACT,
    createEmployee: wrap(createEmployee),
    listEmployees: wrap(listEmployees, []),
    getEmployee: wrap(getEmployee, null),
    setStatus: wrap(setStatus),
    setPerms: wrap(setPerms),
    setRole: wrap(setRole),
    setDeviceLimit: wrap(setDeviceLimit),
    resetPin: wrap(resetPin),
    changePin: wrap(changePin),
    resetInvite: wrap(resetInvite),
    verifyInvite: wrap(verifyInvite),
    login: wrap(login),
    logout: wrap(logout),
    session: wrap(session, null),
    isOwnerMode: wrap(isOwnerMode, false),
    isAnonymous: wrap(isAnonymous, true),
    ownerProof: wrap(ownerProof, null),
    setOwnerProof: wrap(setOwnerProof),
    loginLock: wrap(loginLock, { locked: false, retryAfterSec: 0, fails: 0 }),
    can: wrap(can, false),
    guard: wrap(guard),
    deviceId: wrap(deviceId, ''),
    pendingDevices: wrap(pendingDevices, []),
    approveDevice: wrap(approveDevice),
    rejectDevice: wrap(rejectDevice),
    createTask: wrap(createTask),
    listTasks: wrap(listTasks, []),
    setTaskStatus: wrap(setTaskStatus),
    commentTask: wrap(commentTask),
    deleteTask: wrap(deleteTask),
    sendMessage: wrap(sendMessage),
    threadId: threadId,
    listThreads: wrap(listThreads, []),
    listMessages: wrap(listMessages, []),
    markRead: wrap(markRead),
    taskFromMessage: wrap(taskFromMessage),
    notify: wrap(notify),
    listNotifications: wrap(listNotifications, []),
    unreadCount: wrap(unreadCount, 0),
    markNotificationsRead: wrap(markNotificationsRead),
    audit: wrap(audit, []),
    exportSyncPayload: wrap(exportSyncPayload),
    mockMerge: wrap(mockMerge),
    _setStorage: _setStorage,
    _reset: _reset,
    _setNow: _setNow,
    _sha256: sha256Utf8 /* للاختبار فقط */
  };

  var root = (typeof window !== 'undefined') ? window
    : (typeof globalThis !== 'undefined' ? globalThis : this);
  root.QStaff = QStaff;
  if (typeof module !== 'undefined' && module.exports) module.exports = QStaff;
})();
