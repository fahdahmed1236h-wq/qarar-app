/* QARAR — مساعد أوامر AI محلي (QAICmd)
   Parser بقواعد محلية: بيفهم عربي مصري وفصحى وإنجليزي لأوامر محددة
   (موظف/مهمة/صنف/مورد/فرع/تقرير/تنبيه/رسالة)، وبيعرض ملخص للتأكيد قبل أي تنفيذ.
   التنفيذ عبر window.QStaff (موظفين/مهام/رسائل) وwindow.QD (بيانات المحل) دفاعيًا:
   لو أي خدمة مش متاحة بيرجع {ok:false,msg} من غير ما يوقع التطبيق.
   ملحوظة صريحة: ده مش LLM حي — شوف MODEL_NOTE وsetAdapter لربط موديل لاحقًا. */
(function (root) {
  'use strict';

  var MODEL_NOTE = 'المساعد الحالي parser محلي بقواعد، مش LLM حي؛ يتوصل بموديل لاحقًا عبر adapter';

  var SUGGESTIONS = [
    'ضيف موظف اسمه أحمد سمير كاشير فرع المعادي',
    'ابعت مهمة لسارة تراجع المخزون بكرة أولوية عالية',
    'ضيف صنف سكر كيلو سعره 35 تكلفته 28 مخزون 100',
    'ضيف مورد شركة النور تليفون 01001234567',
    'ضيف فرع جديد في مدينة نصر',
    'اعملي تقرير مبيعات النهاردة',
    'نبهني لما السكر يقل عن 10',
    'ابعت رسالة لأحمد: تعالى بدري بكرة'
  ];

  var LOG_KEY = 'qarar.ai.cmdlog';
  var ALERTS_KEY = 'qarar.ai.alerts';
  var LOG_MAX = 100;

  /* ---------- تخزين (localStorage أو بديل في الذاكرة / shim للاختبار) ---------- */
  var memStore = {};
  var memoryStorage = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(memStore, k) ? memStore[k] : null; },
    setItem: function (k, v) { memStore[k] = String(v); },
    removeItem: function (k) { delete memStore[k]; }
  };
  var storageOverride = null;

  function storage() {
    if (storageOverride) return storageOverride;
    try {
      if (typeof localStorage !== 'undefined' && localStorage) {
        var probe = '__qaicmd_probe__';
        localStorage.setItem(probe, '1');
        localStorage.removeItem(probe);
        return localStorage;
      }
    } catch (e) { /* localStorage مقفول — نكمل في الذاكرة */ }
    return memoryStorage;
  }
  function _setStorage(s) {
    storageOverride = (s && typeof s.getItem === 'function' && typeof s.setItem === 'function') ? s : null;
    return storage();
  }
  function readJSON(key, fallback) {
    try {
      var raw = storage().getItem(key);
      if (raw == null || raw === '') return fallback;
      var v = JSON.parse(raw);
      return v == null ? fallback : v;
    } catch (e) { return fallback; }
  }
  function writeJSON(key, value) {
    storage().setItem(key, JSON.stringify(value));
  }

  /* ---------- تطبيع النص للمطابقة (الاسم الأصلي بيتحفظ في fields) ---------- */
  function convDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); });
  }
  function norm(s) {
    return convDigits(s)
      .toLowerCase()
      .replace(/[ً-ٰٟ]/g, '')        /* تشكيل */
      .replace(/ـ/g, '')                     /* تطويل */
      .replace(/[إأآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و')
      .replace(/ئ/g, 'ي')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function cleanToken(tok) {
    return String(tok || '').replace(/^[،.:;!?؟«»"'()\[\]{}]+|[،.:;!?؟«»"'()\[\]{}]+$/g, '');
  }
  /* كلمات النص الأصلي ومطبّعها، بنفس الترتيب والعدد — عشان نحذف كلمات الأوامر
     ونحتفظ بالباقي بصيغته الأصلية (همزات/تاء مربوطة زي ما اتكتبت). */
  function tokens(t) {
    return String(t || '').split(/\s+/).filter(Boolean).map(function (w) {
      var orig = cleanToken(w);
      return { orig: orig, norm: norm(orig) };
    }).filter(function (x) { return x.orig !== ''; });
  }
  function dropTokens(toks, dropSet) {
    return toks.filter(function (x) { return !dropSet[x.norm]; })
      .map(function (x) { return x.orig; }).join(' ').trim();
  }
  function setOf(words) {
    var s = {};
    words.forEach(function (w) { s[norm(w)] = 1; });
    return s;
  }

  /* ---------- تواريخ نسبية ---------- */
  function isoOffset(days) {
    var d = new Date();
    d.setDate(d.getDate() + (days || 0));
    var m = String(d.getMonth() + 1), day = String(d.getDate());
    if (m.length < 2) m = '0' + m;
    if (day.length < 2) day = '0' + day;
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function parseRelativeDate(n) {
    if (/(^|\s)(بعد بكره|بعد غد|day after tomorrow)(\s|$)/.test(n)) return isoOffset(2);
    if (/(^|\s)(الاسبوع الجاي|الاسبوع القادم|next week)(\s|$)/.test(n)) return isoOffset(7);
    if (/(^|\s)(بكره|غدا|غد|tomorrow)(\s|$)/.test(n)) return isoOffset(1);
    if (/(^|\s)(النهارده|اليوم|today)(\s|$)/.test(n)) return isoOffset(0);
    return null;
  }
  function parsePriority(n) {
    if (/(اولويه عاليه|عاليه|عاجل|عاجله|high|urgent)/.test(n)) return 'عالية';
    if (/(اولويه منخفضه|منخفضه|منخفض|low)/.test(n)) return 'منخفضة';
    if (/(اولويه متوسطه|متوسطه|متوسط|medium|normal)/.test(n)) return 'متوسطة';
    return null;
  }

  /* ---------- أدوار الموظفين ---------- */
  /* الترتيب مهم: عبارات محددة الأول، و«مخزون» لوحدها آخر حاجة
     (عشان «مدير مخزون» تبقى manager مش stock). */
  var ROLE_DEFS = [
    { role: 'stock',   ar: 'أمين مخزن', phrases: ['امين مخزن', 'مسؤول مخزون', 'مسئول مخزون', 'مشرف مخزون', 'stock keeper', 'stockkeeper', 'warehouse keeper', 'warehouse'] },
    { role: 'cashier', ar: 'كاشير',     phrases: ['كاشير', 'كاشيره', 'cashier'] },
    { role: 'manager', ar: 'مدير',      phrases: ['مدير', 'مديره', 'manager'] },
    { role: 'sales',   ar: 'مبيعات',    phrases: ['مبيعات', 'بائع', 'بائعه', 'sales', 'salesperson'] },
    { role: 'viewer',  ar: 'مشاهد',     phrases: ['مشاهد فقط', 'مشاهد', 'مشاهده', 'viewer'] },
    { role: 'stock',   ar: 'أمين مخزن', phrases: ['مخزون', 'stock'] }
  ];
  var ROLE_AR = { cashier: 'كاشير', stock: 'أمين مخزن', sales: 'مبيعات', manager: 'مدير', viewer: 'مشاهد' };
  function detectRole(n) {
    var padded = ' ' + n + ' ';
    for (var i = 0; i < ROLE_DEFS.length; i++) {
      for (var j = 0; j < ROLE_DEFS[i].phrases.length; j++) {
        if (padded.indexOf(' ' + norm(ROLE_DEFS[i].phrases[j]) + ' ') !== -1) return ROLE_DEFS[i].role;
      }
    }
    return null;
  }
  var ROLE_WORDS = setOf(['امين', 'مخزن', 'مسؤول', 'مسئول', 'مشرف', 'مخزون', 'stock', 'keeper', 'stockkeeper',
    'warehouse', 'كاشير', 'كاشيره', 'cashier', 'مدير', 'مديره', 'manager', 'مبيعات', 'بائع', 'بائعه',
    'sales', 'salesperson', 'مشاهد', 'مشاهده', 'viewer', 'فقط']);

  var COMMAND_WORDS = setOf(['ضيف', 'اضف', 'اضيف', 'أضف', 'سجل', 'عين', 'وظف', 'اعمل', 'اعملي', 'انشئ', 'أنشئ',
    'ابعت', 'ارسل', 'أرسل', 'add', 'create', 'new', 'send', 'جديد', 'جديده', 'اسمه', 'اسمها', 'الاسم',
    'named', 'name', 'as', 'في', 'من', 'the', 'a', 'an', 'in', 'at', 'وظيفته', 'وظيفتها', 'منصب', 'بمنصب', 'دور', 'بدور']);

  /* ---------- خدمات خارجية (تتقرأ وقت التنفيذ، ممكن تتبني بالتوازي) ---------- */
  function getStaff() {
    var s = (root && root.QStaff) || (typeof globalThis !== 'undefined' ? globalThis.QStaff : null);
    return (s && typeof s === 'object') ? s : null;
  }
  function getQD() {
    var q = (root && root.QD) || (typeof globalThis !== 'undefined' ? globalThis.QD : null);
    return (q && typeof q === 'object' && typeof q.load === 'function') ? q : null;
  }
  function listEmployeesSafe() {
    var staff = getStaff();
    if (!staff || typeof staff.listEmployees !== 'function') return null;
    try {
      var r = staff.listEmployees();
      if (Array.isArray(r)) return r;
      if (r && Array.isArray(r.employees)) return r.employees;
      if (r && Array.isArray(r.list)) return r.list;
      return [];
    } catch (e) { return null; }
  }
  /* مطابقة اسم موظف: تطابق كامل مطبّع الأول، وبعده الاسم الأول.
     بيرجع مصفوفة المرشحين — التنفيذ بيطلب مرشح واحد بالظبط. */
  function matchEmployees(name) {
    var list = listEmployeesSafe();
    if (!list) return null;
    var target = norm(name);
    var exact = list.filter(function (e) { return e && norm(e.name) === target; });
    if (exact.length) return exact;
    return list.filter(function (e) {
      if (!e || !e.name) return false;
      var en = norm(e.name);
      return en.split(' ')[0] === target || en.indexOf(target + ' ') === 0;
    });
  }
  /* لو باقي الجملة بيبدأ باسم موظف كامل معروف، ناخده كله (أحمد سمير مش أحمد بس) */
  function employeePrefix(rest) {
    var list = listEmployeesSafe();
    if (!list || !list.length) return null;
    var restNorm = norm(rest);
    var best = null;
    list.forEach(function (e) {
      if (!e || !e.name) return;
      var en = norm(e.name);
      if (restNorm === en || restNorm.indexOf(en + ' ') === 0) {
        if (!best || en.length > norm(best.name).length) best = e;
      }
    });
    if (!best) return null;
    var nameTokenCount = String(best.name).trim().split(/\s+/).length;
    var restToks = tokens(rest);
    return {
      name: best.name,
      rest: restToks.slice(nameTokenCount).map(function (x) { return x.orig; }).join(' ')
    };
  }

  /* ============================ parse ============================ */
  function result(intent, fields, missing, summary, raw, confidence) {
    var conf = confidence;
    if (conf == null) conf = intent === 'unknown' ? 0.2 : Math.max(0.4, 0.95 - 0.2 * missing.length);
    return { intent: intent, fields: fields || {}, missing: missing || [], confidence: conf, summary: summary, raw: raw };
  }

  function parseEmployee(t, n, raw) {
    var toks = tokens(t);
    var role = detectRole(n);
    var branch = '';
    var branchIdx = -1;
    toks.forEach(function (x, i) { if (branchIdx === -1 && (x.norm === 'فرع' || x.norm === 'branch')) branchIdx = i; });
    if (branchIdx !== -1) {
      branch = dropTokens(toks.slice(branchIdx + 1), mergeSets(ROLE_WORDS, COMMAND_WORDS));
    }
    var drop = mergeSets(COMMAND_WORDS, ROLE_WORDS, setOf(['موظف', 'موظفه', 'employee', 'فرع', 'branch']));
    if (branch) branch.split(/\s+/).forEach(function (w) { drop[norm(w)] = 1; });
    var name = dropTokens(toks, drop);
    var fields = {};
    if (name) fields.name = name;
    if (role) fields.role = role;
    if (branch) fields.branch = branch;
    var missing = [];
    if (!name) missing.push({ k: 'name', q: 'اسم الموظف إيه؟' });
    if (!role) missing.push({ k: 'role', q: 'دوره إيه؟ (كاشير / أمين مخزن / مبيعات / مدير / مشاهد)' });
    var summary = 'إضافة موظف' + (name ? ': ' + name : '') +
      (role ? ' — دور: ' + ROLE_AR[role] : '') + (branch ? ' — فرع: ' + branch : '');
    return result('add_employee', fields, missing, summary, raw);
  }

  function mergeSets() {
    var out = {};
    for (var i = 0; i < arguments.length; i++) {
      var s = arguments[i] || {};
      Object.keys(s).forEach(function (k) { out[k] = 1; });
    }
    return out;
  }

  var TASK_STRIP = setOf(['النهارده', 'اليوم', 'بكره', 'غدا', 'غد', 'بعد', 'الاسبوع', 'الجاي', 'القادم',
    'اولويه', 'عاليه', 'عالي', 'منخفضه', 'منخفض', 'متوسطه', 'متوسط', 'عاجل', 'عاجله',
    'today', 'tomorrow', 'next', 'week', 'high', 'low', 'medium', 'priority', 'urgent', 'day', 'after']);
  function cleanTaskTitle(text) {
    var toks = tokens(text);
    /* «بعد» بتتشال بس لو بعدها «بكره» — غير كده ممكن تكون جزء من العنوان */
    var kept = toks.filter(function (x, i) {
      if (x.norm === 'بعد') return !(toks[i + 1] && toks[i + 1].norm === 'بكره');
      if (x.norm === 'day' || x.norm === 'after') return false;
      return !TASK_STRIP[x.norm];
    });
    if (kept.length && (kept[0].norm === 'ان' || kept[0].norm === 'to')) kept = kept.slice(1);
    return kept.map(function (x) { return x.orig; }).join(' ').trim();
  }

  function parseTask(t, n, raw) {
    var assigneeName = '', titleRaw = '';
    var mEn = t.match(/\btask\s+for\s+(.+)$/i) || t.match(/\bassign\s+(.+)$/i);
    var mAr = t.match(/(?:مهمة|مهمه)\s+(?:إلى|الى|ل)\s*(.+)$/);
    var mKallif = t.match(/(?:كلف|كلّف)\s+(.+)$/);
    var rest = null;
    if (mEn) rest = mEn[1];
    else if (mAr) rest = mAr[1];
    else if (mKallif) rest = mKallif[1].replace(/^(\S+)\s+ب/, '$1 ');

    if (rest != null) {
      rest = rest.replace(/^[:：]\s*/, '');
      var pref = employeePrefix(rest);
      if (pref) { assigneeName = pref.name; titleRaw = pref.rest; }
      else {
        var parts = rest.split(/\s+/);
        assigneeName = cleanToken(parts[0] || '');
        titleRaw = parts.slice(1).join(' ').replace(/^[:：]\s*/, '').replace(/^to\s+/i, '');
      }
    } else {
      var mBare = t.match(/(?:مهمة|مهمه|task)\s*[:：]?\s*(.*)$/i);
      titleRaw = mBare ? mBare[1] : '';
    }
    var title = cleanTaskTitle(titleRaw);
    var fields = {};
    if (assigneeName) fields.assigneeName = assigneeName;
    if (title) fields.title = title;
    var due = parseRelativeDate(n);
    if (due) fields.due = due;
    var priority = parsePriority(n);
    if (priority) fields.priority = priority;
    var missing = [];
    if (!assigneeName) missing.push({ k: 'assigneeName', q: 'المهمة دي لمين؟' });
    if (!title) missing.push({ k: 'title', q: 'المهمة المطلوبة إيه؟' });
    var summary = 'إنشاء مهمة' + (assigneeName ? ' لـ' + assigneeName : '') +
      (title ? ': «' + title + '»' : '') +
      (due ? ' — الاستحقاق ' + due : '') + (priority ? ' — أولوية ' + priority : '');
    return result('add_task', fields, missing, summary, raw);
  }

  function labeledNumber(t, labels) {
    for (var i = 0; i < labels.length; i++) {
      var re = new RegExp('(?:^|\\s)(?:' + labels[i] + ')\\s*[:=]?\\s*(\\d+(?:\\.\\d+)?)', 'i');
      var m = t.match(re);
      if (m) return Number(m[1]);
    }
    return null;
  }
  function parseItem(t, n, raw) {
    var price = labeledNumber(t, ['سعره', 'سعرها', 'سعر', 'بسعر', 'price']);
    var cost = labeledNumber(t, ['تكلفته', 'تكلفتها', 'تكلفه', 'تكلفة', 'cost']);
    var stock = labeledNumber(t, ['مخزونه', 'مخزونها', 'مخزون', 'الكميه', 'الكمية', 'كميه', 'كمية', 'stock', 'qty', 'quantity']);
    var labelWords = setOf(['سعره', 'سعرها', 'سعر', 'بسعر', 'price', 'تكلفته', 'تكلفتها', 'تكلفه', 'تكلفة', 'cost',
      'مخزونه', 'مخزونها', 'مخزون', 'الكميه', 'كميه', 'stock', 'qty', 'quantity', 'جنيه', 'egp', 'صنف', 'منتج', 'item', 'product']);
    var toks = tokens(t);
    var nameToks = [];
    for (var i = 0; i < toks.length; i++) {
      var x = toks[i];
      if (labelWords[x.norm]) {
        if (toks[i + 1] && /^\d+(?:\.\d+)?$/.test(toks[i + 1].orig)) i++; /* الرقم اللي بعد اللابل */
        continue;
      }
      if (COMMAND_WORDS[x.norm]) continue;
      nameToks.push(x.orig);
    }
    var name = nameToks.join(' ').trim();
    var fields = {};
    if (name) fields.name = name;
    if (price != null) fields.price = price;
    if (cost != null) fields.cost = cost;
    if (stock != null) fields.stock = stock;
    var missing = [];
    if (!name) missing.push({ k: 'name', q: 'اسم الصنف إيه؟' });
    if (price == null) missing.push({ k: 'price', q: 'سعر بيع الصنف كام؟' });
    var summary = 'إضافة صنف' + (name ? ': ' + name : '') +
      (price != null ? ' — سعر ' + price : '') +
      (cost != null ? ' — تكلفة ' + cost : '') +
      (stock != null ? ' — مخزون ' + stock : '');
    return result('add_item', fields, missing, summary, raw);
  }

  function parseSupplier(t, n, raw) {
    var phone = null;
    var pm = t.match(/(?:تليفون|هاتف|موبايل|phone|tel|mobile)\s*[:=]?\s*(\+?\d[\d\s-]{7,}\d)/i) ||
             t.match(/(\+?\d[\d\s-]{8,}\d)/);
    if (pm) phone = pm[1].replace(/[\s-]/g, '');
    var drop = mergeSets(COMMAND_WORDS, setOf(['مورد', 'مورده', 'supplier', 'vendor', 'تليفون', 'هاتف', 'موبايل', 'phone', 'tel', 'mobile']));
    var toks = tokens(t).filter(function (x) { return !/^\+?\d+$/.test(x.orig) || x.orig.length < 7; });
    var name = dropTokens(toks, drop);
    var fields = {};
    if (name) fields.name = name;
    if (phone) fields.phone = phone;
    var missing = [];
    if (!name) missing.push({ k: 'name', q: 'اسم المورد إيه؟' });
    var summary = 'إضافة مورد' + (name ? ': ' + name : '') + (phone ? ' — تليفون ' + phone : '');
    return result('add_supplier', fields, missing, summary, raw);
  }

  function parseBranch(t, n, raw) {
    var toks = tokens(t);
    var idx = -1;
    toks.forEach(function (x, i) { if (idx === -1 && (x.norm === 'فرع' || x.norm === 'branch')) idx = i; });
    var rest = idx === -1 ? toks : toks.slice(idx + 1);
    rest = rest.filter(function (x) { return !COMMAND_WORDS[x.norm]; });
    var restStr = rest.map(function (x) { return x.orig; }).join(' ').trim();
    var name = '', city = '';
    var mNamed = restStr.match(/^(.+?)\s+في\s+(.+)$/);
    if (mNamed && norm(mNamed[1]) !== '') {
      /* «فرع التجمع في القاهرة» أو «جديد في مدينة نصر» (جديد اتشالت فوق) */
      if (idx !== -1 && tokens(t).slice(idx + 1).some(function (x) { return x.norm === 'في'; }) &&
          rest.length && norm(rest[0].orig) === 'في') {
        city = rest.slice(1).map(function (x) { return x.orig; }).join(' ');
        name = city ? 'فرع ' + city : '';
      } else {
        name = mNamed[1].trim();
        if (!/^فرع\s/.test(name)) name = 'فرع ' + name;
        city = mNamed[2].trim();
      }
    } else if (rest.length && rest[0].norm === 'في') {
      city = rest.slice(1).map(function (x) { return x.orig; }).join(' ').trim();
      name = city ? 'فرع ' + city : '';
    } else if (restStr) {
      city = restStr.replace(/^فرع\s+/, '');
      name = /^فرع\s/.test(restStr) ? restStr : 'فرع ' + restStr;
    }
    var fields = {};
    if (name) fields.name = name;
    if (city) fields.city = city;
    var missing = [];
    if (!name) missing.push({ k: 'name', q: 'الفرع الجديد فين / اسمه إيه؟' });
    var summary = 'إضافة فرع' + (name ? ': ' + name : '') + (city && name.indexOf(city) === -1 ? ' — ' + city : '');
    return result('add_branch', fields, missing, summary, raw);
  }

  var REPORT_KINDS = [
    { kind: 'profit', ar: 'أرباح', words: ['ارباح', 'ربح', 'profit'] },
    { kind: 'expenses', ar: 'مصروفات', words: ['مصروفات', 'مصاريف', 'expenses'] },
    { kind: 'stock', ar: 'مخزون', words: ['مخزون', 'stock', 'inventory'] },
    { kind: 'sales', ar: 'مبيعات', words: ['مبيعات', 'بيع', 'sales'] }
  ];
  function parseReport(t, n, raw) {
    var kind = 'general', kindAr = 'عام';
    for (var i = 0; i < REPORT_KINDS.length; i++) {
      var hit = REPORT_KINDS[i].words.some(function (w) { return (' ' + n + ' ').indexOf(' ' + norm(w) + ' ') !== -1; });
      if (hit) { kind = REPORT_KINDS[i].kind; kindAr = REPORT_KINDS[i].ar; break; }
    }
    var date = parseRelativeDate(n) || isoOffset(0);
    var fields = { kind: kind, date: date };
    return result('report', fields, [], 'تقرير ' + kindAr + ' بتاريخ ' + date, raw);
  }

  function parseAlert(t, n, raw) {
    var itemName = '', threshold = null;
    var m = t.match(/(?:لما|عندما|when)\s+(?:مخزون\s+|stock\s+of\s+)?(.+?)\s+(?:يقل\s+عن|تقل\s+عن|أقل\s+من|اقل\s+من|تحت|يوصل\s+(?:لـ?|الى|إلى)?|يصل\s+(?:لـ?|الى|إلى)?|below|less\s+than|under|<=?)\s*(\d+(?:\.\d+)?)/i);
    if (m) {
      itemName = m[1].trim().replace(/^(?:مخزون|stock\s+of)\s+/i, '');
      threshold = Number(m[2]);
    } else {
      var nm = t.match(/(\d+(?:\.\d+)?)\s*$/);
      if (nm) threshold = Number(nm[1]);
      var drop = mergeSets(COMMAND_WORDS, setOf(['نبهني', 'نبه', 'تنبيه', 'اعمل', 'alert', 'remind', 'me', 'when',
        'لما', 'عندما', 'يقل', 'تقل', 'عن', 'اقل', 'أقل', 'من', 'تحت', 'مخزون', 'below', 'less', 'than', 'under', 'stock', 'of']));
      itemName = dropTokens(tokens(t).filter(function (x) { return !/^\d+(?:\.\d+)?$/.test(x.orig); }), drop);
    }
    var fields = {};
    if (itemName) fields.itemName = itemName;
    if (threshold != null) fields.threshold = threshold;
    var missing = [];
    if (!itemName) missing.push({ k: 'itemName', q: 'أنبهك على صنف إيه؟' });
    if (threshold == null) missing.push({ k: 'threshold', q: 'أنبهك لما يقل عن كام؟' });
    var summary = 'تنبيه' + (itemName ? ' لما ' + itemName : '') +
      (threshold != null ? ' يقل عن ' + threshold : '');
    return result('alert', fields, missing, summary, raw);
  }

  function parseMessage(t, n, raw) {
    var rest = null;
    var mAr = t.match(/(?:رسالة|رساله)\s+(?:إلى|الى|ل)\s*(.+)$/);
    var mEn = t.match(/\bmessage\s+(?:to\s+)?(.+)$/i);
    if (mAr) rest = mAr[1];
    else if (mEn) rest = mEn[1];
    var toName = '', text = '';
    if (rest != null) {
      rest = rest.trim();
      var colon = rest.match(/^([^:：]+)[:：]\s*(.+)$/);
      var pref = employeePrefix(rest.replace(/[:：].*$/, ''));
      if (pref && pref.rest === '') {
        toName = pref.name;
        text = colon ? colon[2].trim() : '';
      } else if (colon && colon[1].trim().split(/\s+/).length <= 3) {
        toName = colon[1].trim();
        text = colon[2].trim();
      } else {
        var p2 = employeePrefix(rest);
        if (p2) { toName = p2.name; text = p2.rest.replace(/^[:：]\s*/, ''); }
        else {
          var parts = rest.split(/\s+/);
          toName = cleanToken(parts[0] || '');
          text = parts.slice(1).join(' ').replace(/^[:：]\s*/, '').trim();
        }
      }
    }
    var fields = {};
    if (toName) fields.toName = toName;
    if (text) fields.text = text;
    var missing = [];
    if (!toName) missing.push({ k: 'toName', q: 'الرسالة دي لمين؟' });
    if (!text) missing.push({ k: 'text', q: 'نص الرسالة إيه؟' });
    var summary = 'إرسال رسالة' + (toName ? ' لـ' + toName : '') + (text ? ': «' + text + '»' : '');
    return result('send_message', fields, missing, summary, raw);
  }

  function parse(text) {
    var raw = String(text == null ? '' : text);
    var t = convDigits(raw).replace(/\s+/g, ' ').trim();
    var n = norm(t);
    if (!t) {
      return result('unknown', {}, [], 'الأمر فاضي — اكتب أمر زي: «' + SUGGESTIONS[0] + '»', raw, 0);
    }
    var has = function (words) {
      var padded = ' ' + n + ' ';
      return words.some(function (w) { return padded.indexOf(' ' + norm(w) + ' ') !== -1; });
    };
    /* الترتيب: تنبيه/مهمة/رسالة/تقرير قبل الموظف/الصنف/المورد/الفرع،
       عشان «موظف فرع المعادي» ما تتفهمش إضافة فرع، و«ابعت مهمة» ما تبقاش رسالة. */
    if (has(['نبهني', 'نبه', 'تنبيه', 'alert', 'remind'])) return parseAlert(t, n, raw);
    if (has(['مهمه', 'task', 'كلف'])) return parseTask(t, n, raw);
    if (has(['رساله', 'message', 'msg'])) return parseMessage(t, n, raw);
    if (has(['تقرير', 'report'])) return parseReport(t, n, raw);
    if (has(['موظف', 'موظفه', 'employee'])) return parseEmployee(t, n, raw);
    if (has(['صنف', 'منتج', 'item', 'product'])) return parseItem(t, n, raw);
    if (has(['مورد', 'مورده', 'supplier', 'vendor'])) return parseSupplier(t, n, raw);
    if (has(['فرع', 'branch'])) return parseBranch(t, n, raw);
    return result('unknown', {}, [],
      'مش فاهم الأمر ده — جرّب صيغة زي: «' + SUGGESTIONS[0] + '» أو «' + SUGGESTIONS[5] + '»', raw);
  }

  /* ============================ adapter لموديل لاحقًا ============================ */
  var adapter = null;
  function setAdapter(fn) {
    adapter = (typeof fn === 'function') ? fn : null;
    return !!adapter;
  }
  function parseAsync(text) {
    if (!adapter) return Promise.resolve(parse(text));
    return Promise.resolve()
      .then(function () { return adapter(text); })
      .then(function (r) {
        if (r && typeof r === 'object' && typeof r.intent === 'string') {
          return {
            intent: r.intent,
            fields: (r.fields && typeof r.fields === 'object') ? r.fields : {},
            missing: Array.isArray(r.missing) ? r.missing : [],
            confidence: (typeof r.confidence === 'number') ? r.confidence : 0.8,
            summary: r.summary || '',
            raw: String(text == null ? '' : text)
          };
        }
        var local = parse(text);
        local.adapterError = 'adapter رجّع شكل غير صالح — استخدمت المحلي';
        return local;
      })
      .catch(function (e) {
        var local = parse(text);
        local.adapterError = 'adapter فشل (' + (e && e.message ? e.message : e) + ') — استخدمت المحلي';
        return local;
      });
  }

  /* ============================ سجل الأوامر ============================ */
  function log() {
    var arr = readJSON(LOG_KEY, []);
    return Array.isArray(arr) ? arr.slice() : [];
  }
  function appendLog(entry) {
    try {
      var arr = log();
      arr.push(entry);
      if (arr.length > LOG_MAX) arr = arr.slice(arr.length - LOG_MAX);
      writeJSON(LOG_KEY, arr);
    } catch (e) { /* السجل مش سبب يوقع تنفيذ ناجح */ }
  }
  function alerts() {
    var arr = readJSON(ALERTS_KEY, []);
    return Array.isArray(arr) ? arr.slice() : [];
  }

  /* ============================ execute ============================ */
  function fail(parsed, msg) {
    var out = { ok: false, msg: msg, summary: parsed.summary || msg, intent: parsed.intent };
    appendLog({ at: new Date().toISOString(), raw: parsed.raw || '', intent: parsed.intent, ok: false, summary: msg });
    return out;
  }
  function succeed(parsed, extra) {
    var out = { ok: true, summary: parsed.summary || '', intent: parsed.intent };
    if (extra) Object.keys(extra).forEach(function (k) { out[k] = extra[k]; });
    if (out.summary == null || out.summary === '') out.summary = parsed.summary || '';
    appendLog({ at: new Date().toISOString(), raw: parsed.raw || '', intent: parsed.intent, ok: true, summary: out.summary });
    return out;
  }
  /* QStaff متعاقد sync، بس لو رجّع Promise بنكمّل عليه من غير ما نكسر الشكل */
  function maybeAsync(parsed, value, onOk) {
    if (value && typeof value.then === 'function') {
      return value.then(function (v) { return onOk(v); }, function (e) {
        return fail(parsed, 'التنفيذ فشل: ' + (e && e.message ? e.message : e));
      });
    }
    return onOk(value);
  }
  function staffResult(parsed, r, extra) {
    if (r && r.ok === false) return fail(parsed, r.msg || r.error || 'الخدمة رفضت التنفيذ من غير سبب واضح');
    var merged = { result: r == null ? null : r };
    if (extra) Object.keys(extra).forEach(function (k) { merged[k] = extra[k]; });
    if (r && typeof r === 'object') {
      if (r.employee) merged.employee = r.employee;
      if (r.pin != null) merged.pin = r.pin;
      if (r.invite != null) merged.invite = r.invite;
      if (r.task) merged.task = r.task;
      if (r.message) merged.message = r.message;
    }
    return succeed(parsed, merged);
  }
  function resolveEmployee(parsed, name, label) {
    var matches = matchEmployees(name);
    if (matches === null) return { error: 'خدمة الموظفين (QStaff) مش متاحة دلوقتي — ماتنفذش حاجة' };
    if (!matches.length) return { error: 'مش لاقي موظف اسمه «' + name + '» — اتأكد من الاسم أو ضيفه الأول' };
    if (matches.length > 1) {
      return { error: 'فيه أكتر من موظف ينطبق عليه «' + name + '» (' +
        matches.map(function (e) { return e.name; }).join('، ') + ') — اكتب الاسم كامل' };
    }
    return { employee: matches[0] };
  }
  function loadDoc(parsed) {
    var qd = getQD();
    if (!qd) return { error: 'بيانات المحل (QD) مش متاحة دلوقتي — ماتنفذش حاجة' };
    if (typeof qd.save !== 'function' && parsed.intent !== 'report') {
      return { error: 'بيانات المحل (QD) للقراءة بس (مفيش save) — ماتنفذش حاجة' };
    }
    var d;
    try { d = qd.load(); } catch (e) { return { error: 'قراءة بيانات المحل فشلت: ' + (e && e.message ? e.message : e) }; }
    if (!d || typeof d !== 'object') return { error: 'بيانات المحل فاضية أو مش سليمة — ماتنفذش حاجة' };
    if (d.corrupt) return { error: 'بيانات المحل فيها مشكلة (corrupt) — ممنوع الكتابة فوقها لحد ما تتصلح' };
    return { qd: qd, doc: d };
  }
  function saveDoc(parsed, loaded) {
    try {
      var r = loaded.qd.save(loaded.doc);
      if (r === false || (r && r.ok === false)) return (r && (r.msg || r.error)) || 'حفظ بيانات المحل فشل';
      return null;
    } catch (e) { return 'حفظ بيانات المحل فشل: ' + (e && e.message ? e.message : e); }
  }
  function newId(prefix) {
    return prefix + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1296).toString(36).toUpperCase();
  }
  function duplicateIn(arr, name) {
    var target = norm(name);
    return (arr || []).some(function (x) { return x && norm(x.name) === target; });
  }

  function execute(parsed, opts) {
    opts = opts || {};
    if (!parsed || typeof parsed !== 'object' || !parsed.intent) {
      return { ok: false, msg: 'مفيش أمر صالح للتنفيذ — اعمل parse الأول', summary: 'مفيش أمر صالح للتنفيذ' };
    }
    if (parsed.intent === 'unknown') {
      return fail(parsed, parsed.summary || 'أمر غير مفهوم — ماتنفذش حاجة');
    }
    if (!opts.confirmed) {
      return { ok: false, needConfirm: true, summary: parsed.summary || '', intent: parsed.intent, fields: parsed.fields || {} };
    }
    if (Array.isArray(parsed.missing) && parsed.missing.length) {
      return { ok: false, missing: parsed.missing, summary: parsed.summary || '', intent: parsed.intent };
    }
    var f = parsed.fields || {};
    var from = opts.from || 'المالك';

    try {
      switch (parsed.intent) {
        case 'add_employee': {
          var staff = getStaff();
          if (!staff || typeof staff.createEmployee !== 'function') {
            return fail(parsed, 'خدمة الموظفين (QStaff) مش متاحة دلوقتي — ماتنفذش حاجة');
          }
          var empInput = { name: f.name, role: f.role || 'viewer', branch: f.branch || '' };
          if (f.perms) empInput.perms = f.perms;
          return maybeAsync(parsed, staff.createEmployee(empInput), function (r) {
            return staffResult(parsed, r);
          });
        }
        case 'add_task': {
          var staff2 = getStaff();
          if (!staff2 || typeof staff2.createTask !== 'function') {
            return fail(parsed, 'خدمة الموظفين (QStaff) مش متاحة دلوقتي — ماتنفذش حاجة');
          }
          var res = resolveEmployee(parsed, f.assigneeName);
          if (res.error) return fail(parsed, res.error);
          return maybeAsync(parsed, staff2.createTask({
            title: f.title,
            assigneeId: res.employee.id,
            priority: f.priority || 'متوسطة',
            due: f.due || '',
            note: f.note || '',
            from: from
          }), function (r) { return staffResult(parsed, r, { assignee: res.employee }); });
        }
        case 'send_message': {
          var staff3 = getStaff();
          if (!staff3 || typeof staff3.sendMessage !== 'function') {
            return fail(parsed, 'خدمة الموظفين (QStaff) مش متاحة دلوقتي — ماتنفذش حاجة');
          }
          var res2 = resolveEmployee(parsed, f.toName);
          if (res2.error) return fail(parsed, res2.error);
          return maybeAsync(parsed, staff3.sendMessage({ from: from, to: res2.employee.id, text: f.text }),
            function (r) { return staffResult(parsed, r, { to: res2.employee }); });
        }
        case 'add_item': {
          var li = loadDoc(parsed);
          if (li.error) return fail(parsed, li.error);
          if (!Array.isArray(li.doc.items)) li.doc.items = [];
          if (duplicateIn(li.doc.items, f.name)) return fail(parsed, 'الصنف «' + f.name + '» موجود بالفعل — ماضفتش نسخة تانية');
          var item = {
            id: newId('IT'), name: f.name, cat: f.cat || 'عام',
            price: Number(f.price) || 0, cost: Number(f.cost) || 0, stock: Number(f.stock) || 0,
            daily: 0, lead: 0, supplier: f.supplier || '', expiry: 0, days: 999
          };
          li.doc.items.push(item);
          var errI = saveDoc(parsed, li);
          if (errI) { li.doc.items.pop(); return fail(parsed, errI); }
          return succeed(parsed, { item: item });
        }
        case 'add_supplier': {
          var ls = loadDoc(parsed);
          if (ls.error) return fail(parsed, ls.error);
          if (!Array.isArray(ls.doc.suppliers)) ls.doc.suppliers = [];
          if (duplicateIn(ls.doc.suppliers, f.name)) return fail(parsed, 'المورد «' + f.name + '» موجود بالفعل — ماضفتش نسخة تانية');
          var supplier = {
            id: newId('SP'), name: f.name, phone: f.phone || '',
            items: 0, lead: 0, otif: 0, balance: 0, rating: 0
          };
          ls.doc.suppliers.push(supplier);
          var errS = saveDoc(parsed, ls);
          if (errS) { ls.doc.suppliers.pop(); return fail(parsed, errS); }
          return succeed(parsed, { supplier: supplier });
        }
        case 'add_branch': {
          var lb = loadDoc(parsed);
          if (lb.error) return fail(parsed, lb.error);
          if (!Array.isArray(lb.doc.branches)) lb.doc.branches = [];
          if (duplicateIn(lb.doc.branches, f.name)) return fail(parsed, 'الفرع «' + f.name + '» موجود بالفعل — ماضفتش نسخة تانية');
          var branch = { id: newId('BR'), name: f.name, city: f.city || f.name };
          lb.doc.branches.push(branch);
          var errB = saveDoc(parsed, lb);
          if (errB) { lb.doc.branches.pop(); return fail(parsed, errB); }
          return succeed(parsed, { branch: branch });
        }
        case 'report': {
          var lr = loadDoc(parsed);
          if (lr.error) return fail(parsed, lr.error);
          var d = lr.doc;
          var items = Array.isArray(d.items) ? d.items : [];
          var orders = Array.isArray(d.orders) ? d.orders : [];
          var date = f.date || isoOffset(0);
          var dayOrders = orders.filter(function (o) { return o && o.date === date; });
          var salesToday = dayOrders.reduce(function (a, o) { return a + (Number(o.total) || 0); }, 0);
          var low = items.filter(function (it) { return it && (Number(it.stock) || 0) <= 5; });
          var stockValue = items.reduce(function (a, it) {
            return a + (Number(it && it.cost) || 0) * (Number(it && it.stock) || 0);
          }, 0);
          var report = {
            kind: f.kind || 'general', date: date,
            items: items.length,
            suppliers: Array.isArray(d.suppliers) ? d.suppliers.length : 0,
            branches: Array.isArray(d.branches) ? d.branches.length : 0,
            ordersToday: dayOrders.length,
            salesToday: Math.round(salesToday * 100) / 100,
            lowStockCount: low.length,
            lowStock: low.slice(0, 5).map(function (it) { return it.name; }),
            stockValue: Math.round(stockValue * 100) / 100
          };
          var summary = (parsed.summary || 'تقرير') + ': أصناف ' + report.items +
            '، موردين ' + report.suppliers + '، فروع ' + report.branches +
            '، طلبات اليوم ' + report.ordersToday + ' بمبيعات ' + report.salesToday +
            '، أصناف قربت تخلص ' + report.lowStockCount +
            (report.lowStock.length ? ' (' + report.lowStock.join('، ') + ')' : '') +
            '، قيمة المخزون بالتكلفة ' + report.stockValue;
          return succeed(parsed, { report: report, summary: summary });
        }
        case 'alert': {
          var list = alerts();
          var alert = {
            id: newId('AL'), itemName: f.itemName, threshold: Number(f.threshold),
            at: new Date().toISOString(), raw: parsed.raw || ''
          };
          list.push(alert);
          try { writeJSON(ALERTS_KEY, list); }
          catch (e) { return fail(parsed, 'حفظ التنبيه فشل: ' + (e && e.message ? e.message : e)); }
          return succeed(parsed, { alert: alert });
        }
        default:
          return fail(parsed, 'نية غير مدعومة: ' + parsed.intent + ' — ماتنفذش حاجة');
      }
    } catch (e) {
      return fail(parsed, 'التنفيذ فشل: ' + (e && e.message ? e.message : e));
    }
  }

  var api = {
    parse: parse,
    parseAsync: parseAsync,
    execute: execute,
    log: log,
    alerts: alerts,
    setAdapter: setAdapter,
    SUGGESTIONS: SUGGESTIONS,
    MODEL_NOTE: MODEL_NOTE,
    _setStorage: _setStorage,
    _norm: norm,
    _convDigits: convDigits
  };

  if (root) root.QAICmd = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
