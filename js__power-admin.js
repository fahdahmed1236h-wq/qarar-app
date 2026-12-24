/* QARAR — QPowerAdmin: ورديات أسبوعية + رواتب تقديرية + قائمة انتظار أوفلاين
   + نسخ كامل واستعادة آمنة. محلي بالكامل (localStorage) — لا خادم، لا مزامنة،
   لا إرسال. الرواتب تقديرية موسومة، مش كشف مرتب رسمي. قائمة الانتظار محلية:
   إعادة المحاولة بتنفّذ handler محلي مسجّل فقط، ومفيش أي ادعاء مزامنة.
   النسخ: مفاتيح qarar./qarar2. فقط، استبعاد session/PIN/أسرار صريحة،
   checksum بسيط (FNV-1a — كشف تلف، مش توقيع أمني)، معاينة قبل الاستعادة،
   نسخة أمان تلقائية قبل أي استبدال، وrollback لو فشل الحفظ في النص.
   موجة 3 (استرجاع الخزنة): قسم خزنة تالف في النسخة = رفض قبل أي كتابة؛
   لو الخزنة الحالية فيها حركات مش موجودة في النسخة (أو replace هيمسحها)
   فالاستعادة بتترفض لحد تأكيد صريح إضافي confirmTreasuryRegression بعد
   معاينة بالأرقام، ولو هوية النسخة (profile.ownerEmail) مختلفة عن حساب
   الجهاز الحالي فمحتاجة allowDifferentAccount صريح. لقطة الأمان بتتكتب
   وتتقرأ وتتحقق (checksum) قبل أول كتابة بيانات، واللقطة السابقة بتتدوّر
   لخانة مميزة (safety.prev) بدل ما تتكتب فوقها بصمت — جيلان بس محفوظين.
   فشل كتابة في النص = rollback لكل مفتاح مع قوائم مكتوب/مش مكتوب/فشل
   رجوعه، ومفيش نجاح كاذب. حد الهوية: النسخة مفيهاش بريد جلسة (مستبعد
   دايمًا)، فالهوية بتتقرأ من ownerEmail بس؛ غيابها = «غير معروف» معلن،
   مش اختراع هوية ولا منع استرجاع مشروع على جهاز جديد.
   تبديل الحساب (حدث qarar:account على window) بيصفّر فورًا كل حالة الشاشة
   في الذاكرة (نسخة/معاينة/تصدير قائمة/نسخة أمان/فلاش) وبيععيد رسم الشاشة
   لو مفتوحة، عشان محتوى حساب ما يظهرش ولا يتنزّل تحت حساب غيره.
   العقد: window.QPowerAdmin في المتصفح + module.exports في Node للاختبار. */
(function (root) {
  'use strict';

  var KEY = 'qarar.power.admin.v1';
  var SAFETY_KEY = 'qarar.power.admin.safety.v1';
  var SAFETY_PREV_KEY = 'qarar.power.admin.safety.prev.v1';
  var CASHBOX_KEY = 'qarar2.kv.cashbox'; /* مخزن الخزنة (QStore kv.cashbox) */
  var DATA_KEY = 'qarar2.data.v1';
  var SESSION_KEY = 'qarar2.session';
  var BACKUP_KIND = 'qarar-full-backup';
  var BACKUP_SCHEMA = 1;
  var MAX_BACKUP_BYTES = 8 * 1024 * 1024;
  var MAX_ENTRY_BYTES = 4 * 1024 * 1024;
  var MAX_KEYS = 500;
  var MAX_QUEUE = 500;
  var MAX_PAYLOAD_BYTES = 32 * 1024;
  var DISCLAIMER_PAY = 'تقديري فقط للمراجعة الداخلية — مش كشف مرتب رسمي، ومش شامل تأمينات/ضرائب/أي التزامات قانونية.';
  var DISCLAIMER_QUEUE = 'قائمة انتظار محلية على الجهاز ده بس — مفيش مزامنة خادم، والتنفيذ بيحصل بـ handler محلي مسجّل أو يدويًا بعد التصدير.';
  var DISCLAIMER_BACKUP = 'ملف النسخة فيه بيانات المحل وقد يحتوي hashes لكلمات/أكواد دخول الموظفين (مش صريحة) — عامله كملف حساس ومتشاركهوش.';

  var FEATURES = [
    { title: 'تخطيط ورديات أسبوعي بفحص تعارض وراحة وساعات', status: 'live-local', screen: 'power-admin' },
    { title: 'رواتب تقديرية (ساعة/يوم/شهر) ببدلات وخصومات موسومة تقديرية', status: 'live-local-estimate', screen: 'power-admin' },
    { title: 'قائمة انتظار أوفلاين محلية بحالة وإعادة محاولة وتصدير/حذف (بدون مزامنة خادم)', status: 'live-local-no-sync', screen: 'power-admin' },
    { title: 'نسخ كامل لمفاتيح قرار مع checksum واستبعاد session/PIN الصريح', status: 'live-local', screen: 'power-admin' },
    { title: 'استعادة آمنة: معاينة + تحقق schema/حجم + نسخة أمان تلقائية + rollback عند الفشل', status: 'live-local', screen: 'power-admin' }
  ];

  /* ---------- تخزين ---------- */
  var storageOverride = null, mem = {};
  var memStore = {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
    setItem: function (k, v) { mem[k] = String(v); },
    removeItem: function (k) { delete mem[k]; },
    key: function (i) { return Object.keys(mem)[i] || null; },
    get length() { return Object.keys(mem).length; }
  };
  function storage() {
    if (storageOverride) return storageOverride;
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) {}
    return memStore;
  }
  function _setStorage(s) { storageOverride = s || null; return { ok: true }; }
  function allKeys(store) {
    var out = [], i, k;
    try {
      if (typeof store.length === 'number' && typeof store.key === 'function') {
        for (i = 0; i < store.length; i++) { k = store.key(i); if (k != null) out.push(String(k)); }
        return out;
      }
    } catch (e) {}
    try { return Object.keys(store); } catch (e2) { return out; }
  }

  /* ---------- أدوات ---------- */
  function err(msg, extra) { var o = { ok: false, msg: msg }; if (extra) for (var k in extra) o[k] = extra[k]; return o; }
  function str(v) { return v == null ? '' : String(v).trim(); }
  function num(v, d) {
    var n = Number(String(v == null ? '' : v)
      .replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 0x0660; })
      .replace(/,/g, ''));
    return isFinite(n) ? n : (d || 0);
  }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function round2(n) { return Math.round(num(n) * 100) / 100; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid(p) {
    return p + '-' + Date.now().toString(36).toUpperCase() + '-' +
      Math.floor(Math.random() * 1679616).toString(36).toUpperCase();
  }
  function byteLen(s) { /* تقريب UTF-8 بدون TextEncoder عشان Node/متصفح قديم */
    s = String(s); var n = 0;
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      n += c < 0x80 ? 1 : c < 0x800 ? 2 : (c >= 0xD800 && c <= 0xDBFF) ? 4 : 3;
      if (c >= 0xD800 && c <= 0xDBFF) i++;
    }
    return n;
  }
  /* FNV-1a 32-bit — كشف تلف/تعديل عارض فقط، مش حماية أمنية */
  function checksum(text) {
    var h = 0x811c9dc5, s = String(text), i, c;
    for (i = 0; i < s.length; i++) {
      c = s.charCodeAt(i);
      h ^= (c & 0xff); h = Math.imul(h, 0x01000193);
      h ^= ((c >> 8) & 0xff); h = Math.imul(h, 0x01000193);
    }
    return 'fnv1a:' + ('0000000' + (h >>> 0).toString(16)).slice(-8) + ':' + byteLen(s);
  }
  function canonicalEntries(entries) {
    return Object.keys(entries).sort().map(function (k) { return k + '\u0000' + entries[k]; }).join('\u0001');
  }

  /* ---------- خزنة/هوية النسخة مقابل الحالي (موجة 3) ---------- */
  /* قراءة قسم الخزنة من قيمة خام: غايب ≠ تالف. التالف في النسخة = رفض؛
     التالف في الحالي = عدد حركاته غير معروف، فالاستبدال محتاج تأكيد صريح
     (لقطة الأمان بتحفظ الخام زي ما هو للرجوع). */
  function treasuryInfo(raw) {
    if (raw == null) return { present: false, readable: true, moves: 0, ids: [], idsComplete: true, latestTs: null };
    var p;
    try { p = JSON.parse(raw); } catch (e) { return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null }; }
    if (!p || typeof p !== 'object' || Array.isArray(p) || !Array.isArray(p.moves)) {
      return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null };
    }
    var ids = [], complete = true, latest = null;
    for (var i = 0; i < p.moves.length; i++) {
      var m = p.moves[i];
      if (!m || typeof m !== 'object' || Array.isArray(m)) {
        return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null };
      }
      if (m.amount != null && !isFinite(Number(m.amount))) {
        return { present: true, readable: false, moves: null, ids: [], idsComplete: false, latestTs: null };
      }
      if (m.id != null && String(m.id) !== '') ids.push(String(m.id)); else complete = false;
      if (typeof m.ts === 'string' && m.ts && (!latest || m.ts > latest)) latest = m.ts;
    }
    return { present: true, readable: true, moves: p.moves.length, ids: ids, idsComplete: complete, latestTs: latest };
  }
  function ownerEmailOf(raw) {
    if (raw == null) return null;
    try {
      var d = JSON.parse(raw);
      var e = d && d.profile && d.profile.ownerEmail;
      return (typeof e === 'string' && e.indexOf('@') > 0) ? e : null;
    } catch (e2) { return null; }
  }
  function currentEmail(store) {
    try {
      var s = JSON.parse(store.getItem(SESSION_KEY) || 'null');
      if (s && typeof s.email === 'string' && s.email.indexOf('@') > 0) return s.email;
    } catch (e) {}
    try { return ownerEmailOf(store.getItem(DATA_KEY)); } catch (e2) { return null; }
  }
  /* مقارنة قبل أي كتابة: أرقام الخزنة + الهوية + تحذيرات عربية صريحة.
     regression = الاستعادة هتمحو حركات حالية مش في النسخة (استبدال قسم
     الخزنة، أو مسحه في replace لو النسخة مفيهاش خزنة). في merge وغياب
     قسم الخزنة من النسخة، الخزنة الحالية بتفضل زي ما هي — مش تراجع. */
  function compareRestore(entries, store, mode, createdAt) {
    var curRaw = null;
    try { curRaw = store.getItem(CASHBOX_KEY); } catch (e) {}
    var cur = treasuryInfo(curRaw);
    var bak = treasuryInfo(Object.prototype.hasOwnProperty.call(entries, CASHBOX_KEY) ? entries[CASHBOX_KEY] : null);
    function regressionFor(m) {
      if (!cur.present) return false;
      if (!cur.readable) return bak.present || m === 'replace'; /* الحالي تالف: عدده مجهول */
      if (!cur.moves) return false;
      if (!bak.present) return m === 'replace';
      var missing = missingMoves(cur, bak);
      if (missing > 0) return true;
      /* حركات من غير id: المقارنة بالأعداد/الأحدث بس */
      if (!(cur.idsComplete && bak.idsComplete) && cur.latestTs && bak.latestTs && cur.latestTs > bak.latestTs) return true;
      return false;
    }
    function missingMoves(c, b) {
      if (!c.readable || !b.readable) return null;
      if (c.idsComplete && b.idsComplete) {
        var inBak = {};
        b.ids.forEach(function (id) { inBak[id] = 1; });
        return c.ids.filter(function (id) { return !inBak[id]; }).length;
      }
      return Math.max(0, c.moves - b.moves);
    }
    var missing = (bak.present && cur.readable) ? missingMoves(cur, bak)
      : (!bak.present && cur.readable ? cur.moves : null);
    var regression = regressionFor(mode);
    var potentialRegression = regressionFor('merge') || regressionFor('replace');
    var curEmail = currentEmail(store);
    var bakEmail = ownerEmailOf(Object.prototype.hasOwnProperty.call(entries, DATA_KEY) ? entries[DATA_KEY] : null);
    var mismatch = !!(curEmail && bakEmail && curEmail.toLowerCase() !== bakEmail.toLowerCase());
    var warnings = [];
    var dateTxt = createdAt ? String(createdAt).slice(0, 16).replace('T', ' ') : 'غير معروف';
    if (bak.present && cur.readable) {
      warnings.push('الخزنة: الحالية ' + cur.moves + ' حركة، والنسخة (بتاريخ ' + dateTxt + ') فيها ' + bak.moves + ' حركة.');
    } else if (!bak.present && cur.readable && cur.moves) {
      warnings.push('النسخة مفيهاش قسم خزنة، والحالية فيها ' + cur.moves + ' حركة: الدمج (merge) هيسيبها زي ما هي، والاستبدال الكامل (replace) هيمسحها.');
    } else if (cur.present && !cur.readable) {
      warnings.push('قسم الخزنة الحالي على الجهاز تالف/مش مقروء، فعدد حركاته غير معروف — الاستبدال هيكتب فوقه، ولقطة الأمان هتحفظ الخام الحالي للرجوع.');
    }
    if (regression) {
      warnings.push('تحذير صريح: الاسترجاع ده هيمحو ' + (missing == null ? 'حركات' : missing + ' حركة') +
        ' من الخزنة الحالية مش موجودة في النسخة' +
        (cur.latestTs ? ' (أحدث حركة حالية: ' + String(cur.latestTs).slice(0, 16).replace('T', ' ') + ')' : '') +
        '. لقطة الأمان اللي هتتاخد وتتحقق قبل الكتابة هي طريق الرجوع للحركات دي.');
    }
    if (mismatch) {
      warnings.push('تحذير حساب: النسخة دي بتاعة حساب مختلف (' + bakEmail + ') عن حساب الجهاز الحالي (' + curEmail +
        ') — الاسترجاع هيخلط بيانات الحسابين على الجهاز ده. محتاج تأكيد صريح منفصل.');
    } else if (!bakEmail || !curEmail) {
      warnings.push('هوية النسخة غير مؤكدة: ' + (!bakEmail ? 'النسخة مفيهاش بريد مالك (ownerEmail) يثبت صاحبها' : 'مفيش حساب حالي معروف على الجهاز') +
        ' — مفيش تحقق هوية ممكن هنا، فاتأكد بنفسك إن دي نسختك قبل التأكيد.');
    }
    return {
      treasury: {
        currentMoves: cur.readable ? cur.moves : null, currentPresent: cur.present, currentReadable: cur.readable,
        currentLatestTs: cur.latestTs, backupMoves: bak.readable ? bak.moves : null, backupPresent: bak.present,
        backupLatestTs: bak.latestTs, missingMoves: missing,
        regression: regression, potentialRegression: potentialRegression, mode: mode
      },
      identity: { current: curEmail, backup: bakEmail, mismatch: mismatch, unknown: !curEmail || !bakEmail },
      warnings: warnings
    };
  }

  /* ---------- حالة محلية ---------- */
  function blank() { return { v: 1, localNames: [], shifts: [], pay: {}, queue: [] }; }
  function load() {
    try {
      var raw = storage().getItem(KEY);
      if (!raw) return blank();
      var d = JSON.parse(raw);
      if (!d || typeof d !== 'object') return blank();
      d.localNames = Array.isArray(d.localNames) ? d.localNames : [];
      d.shifts = Array.isArray(d.shifts) ? d.shifts : [];
      d.pay = (d.pay && typeof d.pay === 'object' && !Array.isArray(d.pay)) ? d.pay : {};
      d.queue = Array.isArray(d.queue) ? d.queue : [];
      return d;
    } catch (e) { return blank(); }
  }
  function save(d) {
    try { storage().setItem(KEY, JSON.stringify(d)); return true; }
    catch (e) { return false; }
  }
  function _reset() { try { storage().removeItem(KEY); } catch (e) {} return { ok: true }; }

  /* ---------- موظفون: QStaff إن وجد + أسماء محلية ---------- */
  function staffEmployees() {
    try {
      var qs = root && root.QStaff;
      if (qs && typeof qs.listEmployees === 'function') {
        var list = qs.listEmployees() || [];
        return list.filter(function (e) { return e && e.id && e.name && e.status !== 'disabled' && e.status !== 'inactive'; })
          .map(function (e) { return { id: String(e.id), name: String(e.name), source: 'staff', role: e.role || '', branch: e.branch || '' }; });
      }
    } catch (e) {}
    return [];
  }
  function employees() {
    var d = load(), seen = {}, out = [];
    staffEmployees().forEach(function (e) { seen[e.id] = 1; out.push(e); });
    d.localNames.forEach(function (e) {
      if (e && e.id && e.name && !seen[e.id]) out.push({ id: e.id, name: e.name, source: 'local', role: '', branch: '' });
    });
    return out;
  }
  function findEmployee(id) {
    var list = employees();
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }
  function addLocalName(name) {
    name = str(name);
    if (name.length < 2) return err('اكتب اسم الموظف (حرفين على الأقل).');
    if (name.length > 80) return err('الاسم طويل زيادة.');
    var d = load();
    var dup = d.localNames.some(function (e) { return e.name === name; }) ||
      staffEmployees().some(function (e) { return e.name === name; });
    if (dup) return err('الاسم ده موجود بالفعل.');
    var emp = { id: uid('LOC'), name: name };
    d.localNames.push(emp);
    if (!save(d)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, employee: { id: emp.id, name: emp.name, source: 'local' } };
  }
  function removeLocalName(id) {
    var d = load(), before = d.localNames.length;
    d.localNames = d.localNames.filter(function (e) { return e.id !== id; });
    if (d.localNames.length === before) return err('الاسم المحلي ده مش موجود (موظفي QStaff بيتداورا من شاشة الموظفين).');
    /* الورديات القديمة بتفضل باسمها المحفوظ كسجل تاريخي */
    if (!save(d)) return err('مش قادر أحفظ.');
    return { ok: true };
  }

  /* ---------- ورديات ---------- */
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/, TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
  function parseDate(s) {
    if (!DATE_RE.test(str(s))) return null;
    var p = str(s).split('-'), d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    if (d.getUTCFullYear() !== +p[0] || d.getUTCMonth() !== +p[1] - 1 || d.getUTCDate() !== +p[2]) return null;
    return d;
  }
  function fmtDate(d) { return d.toISOString().slice(0, 10); }
  function addDays(dateStr, n) {
    var d = parseDate(dateStr); if (!d) return null;
    d.setUTCDate(d.getUTCDate() + n); return fmtDate(d);
  }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  /* بداية الأسبوع: السبت (أسبوع الشغل المصري الشائع) */
  function weekStartOf(dateStr) {
    var d = parseDate(dateStr || todayStr()); if (!d) return null;
    var back = (d.getUTCDay() + 1) % 7; /* السبت=6 -> 0، الأحد=0 -> 1 ... الجمعة=5 -> 6 */
    d.setUTCDate(d.getUTCDate() - back);
    return fmtDate(d);
  }
  var DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
  function dayName(dateStr) { var d = parseDate(dateStr); return d ? DAY_NAMES[d.getUTCDay()] : ''; }
  function timeMin(t) { var p = String(t).split(':'); return (+p[0]) * 60 + (+p[1]); }
  /* مدى الوردية بالدقائق المطلقة (UTC) — end<=start يعني وردية ليلية لليوم اللي بعده */
  function shiftRange(s) {
    var d = parseDate(s.date); if (!d || !TIME_RE.test(s.start || '') || !TIME_RE.test(s.end || '')) return null;
    var base = d.getTime() / 60000;
    var a = base + timeMin(s.start), b = base + timeMin(s.end);
    if (b <= a) b += 1440;
    return { from: a, to: b, grossMin: b - a, netMin: Math.max(0, (b - a) - num(s.breakMin)) };
  }
  function validateShiftInput(input) {
    input = input || {};
    var emp = findEmployee(str(input.empId));
    if (!emp) return err('اختار موظف موجود (من QStaff أو ضيف اسم محلي الأول).');
    if (!parseDate(input.date)) return err('تاريخ الوردية مش صالح (YYYY-MM-DD).');
    if (!TIME_RE.test(str(input.start)) || !TIME_RE.test(str(input.end))) return err('وقت البداية/النهاية لازم HH:MM (24 ساعة).');
    if (str(input.start) === str(input.end)) return err('البداية والنهاية نفس الوقت — دي مش وردية.');
    var breakMin = Math.round(num(input.breakMin));
    if (breakMin < 0 || breakMin > 240) return err('الاستراحة لازم بين 0 و240 دقيقة.');
    var probe = { date: str(input.date), start: str(input.start), end: str(input.end), breakMin: breakMin };
    var r = shiftRange(probe);
    if (!r || r.grossMin > 18 * 60) return err('الوردية أطول من 18 ساعة — راجع الأوقات.');
    if (breakMin >= r.grossMin) return err('الاستراحة أكبر من مدة الوردية نفسها.');
    return { ok: true, emp: emp, shift: {
      empId: emp.id, empName: emp.name, date: probe.date,
      start: probe.start, end: probe.end, breakMin: breakMin,
      note: str(input.note).slice(0, 200)
    } };
  }
  function conflictsFor(candidate, shifts, ignoreId) {
    var cr = shiftRange(candidate); if (!cr) return [];
    return shifts.filter(function (s) {
      if (s.empId !== candidate.empId || s.id === ignoreId) return false;
      var r = shiftRange(s);
      return r && cr.from < r.to && r.from < cr.to;
    });
  }
  function addShift(input, opts) {
    var v = validateShiftInput(input);
    if (!v.ok) return v;
    var d = load();
    var conf = conflictsFor(v.shift, d.shifts);
    if (conf.length && !(opts && opts.force)) {
      return err('تعارض: ' + v.emp.name + ' عنده وردية متداخلة (' +
        conf.map(function (c) { return c.date + ' ' + c.start + '–' + c.end; }).join('، ') +
        '). عدّل الوقت أو أكّد الإضافة رغم التعارض.', { conflicts: clone(conf) });
    }
    var shift = v.shift;
    shift.id = uid('SH'); shift.createdAt = new Date().toISOString();
    if (conf.length) shift.forcedConflict = true;
    d.shifts.push(shift);
    if (!save(d)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, shift: clone(shift), hours: round2(shiftRange(shift).netMin / 60),
             warnings: analyzeShifts(d.shifts).filter(function (w) { return w.empId === shift.empId; }) };
  }
  function removeShift(id) {
    var d = load(), before = d.shifts.length;
    d.shifts = d.shifts.filter(function (s) { return s.id !== id; });
    if (d.shifts.length === before) return err('الوردية دي مش موجودة.');
    if (!save(d)) return err('مش قادر أحفظ.');
    return { ok: true };
  }
  function listShifts(filter) {
    filter = filter || {};
    return load().shifts.filter(function (s) {
      if (filter.empId && s.empId !== filter.empId) return false;
      if (filter.from && s.date < filter.from) return false;
      if (filter.to && s.date > filter.to) return false;
      return true;
    }).sort(function (a, b) { return (a.date + a.start).localeCompare(b.date + b.start); })
      .map(function (s) {
        var c = clone(s), r = shiftRange(s);
        c.hours = r ? round2(r.netMin / 60) : 0;
        c.overnight = r ? (timeMin(s.end) <= timeMin(s.start)) : false;
        return c;
      });
  }
  /* تحليل: تعارض، راحة أقل من الحد، يوم/أسبوع طويل، أيام متتالية بدون راحة */
  function analyzeShifts(shifts, opts) {
    opts = opts || {};
    var minRestH = num(opts.minRestHours, 11) || 11;
    var maxDayH = num(opts.maxDayHours, 12) || 12;
    var maxWeekH = num(opts.maxWeekHours, 48) || 48;
    var warnings = [], byEmp = {};
    (shifts || []).forEach(function (s) {
      var r = shiftRange(s); if (!r) return;
      (byEmp[s.empId] = byEmp[s.empId] || { name: s.empName, items: [] }).items.push({ s: s, r: r });
    });
    Object.keys(byEmp).forEach(function (empId) {
      var g = byEmp[empId];
      g.items.sort(function (a, b) { return a.r.from - b.r.from; });
      var i, j;
      for (i = 0; i < g.items.length; i++) {
        for (j = i + 1; j < g.items.length; j++) {
          if (g.items[j].r.from >= g.items[i].r.to) break;
          warnings.push({ type: 'conflict', empId: empId, empName: g.name, date: g.items[j].s.date,
            msg: 'تعارض ورديات لـ' + g.name + ' يوم ' + g.items[j].s.date + ' (' +
              g.items[i].s.start + '–' + g.items[i].s.end + ' مع ' + g.items[j].s.start + '–' + g.items[j].s.end + ').' });
        }
        if (i > 0) {
          var prev = g.items[i - 1], gapH = (g.items[i].r.from - prev.r.to) / 60;
          if (gapH >= 0 && gapH < minRestH) {
            warnings.push({ type: 'rest', empId: empId, empName: g.name, date: g.items[i].s.date,
              msg: 'راحة قصيرة لـ' + g.name + ': ' + round2(gapH) + ' ساعة بس قبل وردية ' +
                g.items[i].s.date + ' ' + g.items[i].s.start + ' (الحد المريح ' + minRestH + ' ساعة).' });
          }
        }
      }
      var perDay = {}, perWeek = {}, dates = {};
      g.items.forEach(function (it) {
        perDay[it.s.date] = (perDay[it.s.date] || 0) + it.r.netMin / 60;
        var wk = weekStartOf(it.s.date);
        perWeek[wk] = (perWeek[wk] || 0) + it.r.netMin / 60;
        dates[it.s.date] = 1;
      });
      Object.keys(perDay).forEach(function (date) {
        if (perDay[date] > maxDayH) warnings.push({ type: 'long-day', empId: empId, empName: g.name, date: date,
          msg: g.name + ' شغال ' + round2(perDay[date]) + ' ساعة صافي يوم ' + date + ' (أكتر من ' + maxDayH + ').' });
      });
      Object.keys(perWeek).forEach(function (wk) {
        if (perWeek[wk] > maxWeekH) warnings.push({ type: 'long-week', empId: empId, empName: g.name, date: wk,
          msg: g.name + ' عنده ' + round2(perWeek[wk]) + ' ساعة في أسبوع ' + wk + ' (أكتر من ' + maxWeekH + ').' });
      });
      var sortedDates = Object.keys(dates).sort(), run = 1;
      for (i = 1; i <= sortedDates.length; i++) {
        if (i < sortedDates.length && addDays(sortedDates[i - 1], 1) === sortedDates[i]) { run++; continue; }
        if (run >= 7) warnings.push({ type: 'no-rest-day', empId: empId, empName: g.name, date: sortedDates[i - 1],
          msg: g.name + ' شغال ' + run + ' أيام متتالية لحد ' + sortedDates[i - 1] + ' من غير يوم راحة.' });
        run = 1;
      }
    });
    return warnings;
  }
  function weekView(weekStart) {
    var start = parseDate(weekStart) ? str(weekStart) : weekStartOf(todayStr());
    var end = addDays(start, 6);
    var shifts = listShifts({ from: start, to: end });
    var days = [], i;
    for (i = 0; i < 7; i++) {
      var date = addDays(start, i);
      days.push({ date: date, dayName: dayName(date),
        shifts: shifts.filter(function (s) { return s.date === date; }) });
    }
    var totals = {};
    shifts.forEach(function (s) {
      var t = totals[s.empId] || (totals[s.empId] = { empId: s.empId, empName: s.empName, hours: 0, shifts: 0, dates: {} });
      t.hours = round2(t.hours + s.hours); t.shifts++; t.dates[s.date] = 1;
    });
    var perEmployee = Object.keys(totals).map(function (id) {
      var t = totals[id], worked = Object.keys(t.dates).length;
      return { empId: t.empId, empName: t.empName, hours: t.hours, shifts: t.shifts,
               daysWorked: worked, restDays: 7 - worked };
    }).sort(function (a, b) { return b.hours - a.hours; });
    return { ok: true, weekStart: start, weekEnd: end, days: days, perEmployee: perEmployee,
             totalHours: round2(perEmployee.reduce(function (a, t) { return a + t.hours; }, 0)),
             warnings: analyzeShifts(load().shifts.filter(function (s) {
               return s.date >= addDays(start, -1) && s.date <= end;
             })) };
  }
  function hoursFor(empId, from, to) {
    var list = listShifts({ empId: empId, from: from, to: to });
    var dates = {};
    list.forEach(function (s) { dates[s.date] = 1; });
    return { empId: empId, hours: round2(list.reduce(function (a, s) { return a + s.hours; }, 0)),
             shifts: list.length, daysWorked: Object.keys(dates).length };
  }

  /* ---------- رواتب تقديرية ---------- */
  var PAY_MODES = { hour: 'بالساعة', day: 'باليوم', month: 'بالشهر' };
  function setPay(empId, cfg) {
    cfg = cfg || {};
    var emp = findEmployee(str(empId));
    if (!emp) return err('الموظف ده مش موجود.');
    var mode = PAY_MODES[cfg.mode] ? cfg.mode : null;
    if (!mode) return err('طريقة الحساب لازم hour أو day أو month.');
    var rate = num(cfg.rate), allowance = num(cfg.allowance), deduction = num(cfg.deduction);
    var daysPerMonth = Math.round(num(cfg.daysPerMonth, 26)) || 26;
    if (rate < 0 || allowance < 0 || deduction < 0) return err('الأرقام ماينفعش تكون سالبة.');
    if (rate > 10000000 || allowance > 10000000 || deduction > 10000000) return err('رقم كبير زيادة — راجع الإدخال.');
    if (daysPerMonth < 1 || daysPerMonth > 31) return err('أيام الشهر لازم بين 1 و31.');
    var d = load();
    d.pay[emp.id] = { mode: mode, rate: round2(rate), allowance: round2(allowance),
                      deduction: round2(deduction), daysPerMonth: daysPerMonth };
    if (!save(d)) return err('مش قادر أحفظ.');
    return { ok: true, empId: emp.id, empName: emp.name, pay: clone(d.pay[emp.id]), estimate: true, disclaimer: DISCLAIMER_PAY };
  }
  function getPay(empId) {
    var p = load().pay[str(empId)];
    return p ? clone(p) : null;
  }
  /* تقدير لفترة: ساعة=صافي ساعات×أجر، يوم=أيام حضور×أجر،
     شهر=أجر شهري × (أيام الحضور ÷ أيام الشهر المتفق عليها) تناسبيًا.
     البدلات/الخصومات بتتضاف/تتخصم مرة واحدة عن الفترة كما أُدخلت. */
  function estimatePay(opts) {
    opts = opts || {};
    var from = parseDate(opts.from) ? str(opts.from) : weekStartOf(todayStr());
    var to = parseDate(opts.to) ? str(opts.to) : addDays(from, 6);
    if (to < from) return err('نهاية الفترة قبل بدايتها.');
    var d = load();
    var ids = {};
    d.shifts.forEach(function (s) { if (s.date >= from && s.date <= to) ids[s.empId] = s.empName; });
    Object.keys(d.pay).forEach(function (id) { if (!(id in ids)) { var e = findEmployee(id); ids[id] = e ? e.name : id; } });
    var rows = Object.keys(ids).map(function (empId) {
      var h = hoursFor(empId, from, to);
      var cfg = d.pay[empId] || null;
      var row = { empId: empId, empName: ids[empId], hours: h.hours, daysWorked: h.daysWorked,
                  shifts: h.shifts, configured: !!cfg, mode: cfg ? cfg.mode : null,
                  modeLabel: cfg ? PAY_MODES[cfg.mode] : 'غير مُعدّ', rate: cfg ? cfg.rate : 0,
                  gross: 0, allowance: cfg ? cfg.allowance : 0, deduction: cfg ? cfg.deduction : 0,
                  net: 0, basis: '' };
      if (cfg) {
        if (cfg.mode === 'hour') { row.gross = round2(h.hours * cfg.rate); row.basis = h.hours + ' ساعة صافي × ' + cfg.rate + ' ج'; }
        else if (cfg.mode === 'day') { row.gross = round2(h.daysWorked * cfg.rate); row.basis = h.daysWorked + ' يوم حضور × ' + cfg.rate + ' ج'; }
        else {
          row.gross = round2(cfg.rate * h.daysWorked / cfg.daysPerMonth);
          row.basis = cfg.rate + ' ج/شهر × (' + h.daysWorked + ' ÷ ' + cfg.daysPerMonth + ' يوم) تناسبيًا';
        }
        row.net = round2(row.gross + row.allowance - row.deduction);
        if (row.net < 0) row.warning = 'الصافي سالب — الخصومات أكبر من المستحق التقديري.';
      } else {
        row.basis = 'مفيش إعداد أجر للموظف ده لسه.';
      }
      return row;
    }).sort(function (a, b) { return b.net - a.net; });
    var totals = { gross: 0, allowance: 0, deduction: 0, net: 0, hours: 0 };
    rows.forEach(function (r) {
      totals.gross = round2(totals.gross + r.gross);
      totals.allowance = round2(totals.allowance + r.allowance);
      totals.deduction = round2(totals.deduction + r.deduction);
      totals.net = round2(totals.net + r.net);
      totals.hours = round2(totals.hours + r.hours);
    });
    return { ok: true, estimate: true, official: false, disclaimer: DISCLAIMER_PAY,
             from: from, to: to, rows: rows, totals: totals };
  }

  /* ---------- قائمة انتظار أوفلاين (محلية فقط) ---------- */
  var queueHandler = null;
  function registerQueueHandler(fn) {
    queueHandler = (typeof fn === 'function') ? fn : null;
    return { ok: true, registered: !!queueHandler, note: DISCLAIMER_QUEUE };
  }
  var SECRET_FIELD_RE = /^(pin|password|passwd|secret|token|session|invite|api[_-]?key|auth)$/i;
  function findSecretField(v, path, depth) {
    if (!v || typeof v !== 'object' || depth > 8) return null;
    var keys = Object.keys(v);
    for (var i = 0; i < keys.length; i++) {
      if (SECRET_FIELD_RE.test(keys[i])) return (path ? path + '.' : '') + keys[i];
      var hit = findSecretField(v[keys[i]], (path ? path + '.' : '') + keys[i], depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  function enqueue(input) {
    input = input || {};
    var type = str(input.type).slice(0, 60), label = str(input.label).slice(0, 160);
    if (!type) return err('اكتب نوع العملية (مثال: sale، stock-adjust، note).');
    if (!label) label = type;
    var payload = (input.payload == null) ? {} : input.payload;
    var secretAt = findSecretField(payload, '', 0);
    if (secretAt) return err('العملية فيها حقل حساس (' + secretAt + ') — الأسرار مبتتحطش في قائمة الانتظار.');
    var payloadJson;
    try { payloadJson = JSON.stringify(payload); } catch (e) { return err('بيانات العملية مش قابلة للحفظ كـ JSON.'); }
    if (payloadJson == null) return err('بيانات العملية فاضية/غير صالحة.');
    if (byteLen(payloadJson) > MAX_PAYLOAD_BYTES) return err('بيانات العملية أكبر من 32KB — صغّرها أو قسّمها.');
    var d = load();
    if (d.queue.filter(function (q) { return q.status !== 'done'; }).length >= MAX_QUEUE) {
      return err('قائمة الانتظار مليانة (' + MAX_QUEUE + ' عملية غير منتهية) — صدّرها أو احذف القديم.');
    }
    var item = { id: uid('Q'), type: type, label: label, payload: JSON.parse(payloadJson),
      status: 'pending', attempts: 0, createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(), lastError: null, doneAt: null };
    d.queue.push(item);
    if (!save(d)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, item: clone(item), note: DISCLAIMER_QUEUE };
  }
  function listQueue(filter) {
    filter = filter || {};
    return load().queue.filter(function (q) { return !filter.status || q.status === filter.status; })
      .map(clone);
  }
  function queueStats() {
    var q = load().queue, s = { total: q.length, pending: 0, failed: 0, done: 0, handlerRegistered: !!queueHandler, note: DISCLAIMER_QUEUE };
    q.forEach(function (i) { if (s[i.status] != null) s[i.status]++; });
    return s;
  }
  function mutateQueue(id, fn) {
    var d = load(), item = null;
    d.queue.forEach(function (q) { if (q.id === id) item = q; });
    if (!item) return err('العملية دي مش في القائمة.');
    var r = fn(item, d);
    if (r && r.ok === false) return r;
    item.updatedAt = new Date().toISOString();
    if (!save(d)) return err('مش قادر أحفظ.');
    return { ok: true, item: clone(item) };
  }
  /* إعادة محاولة = تنفيذ handler محلي حقيقي. من غير handler منرفض بصراحة
     بدل ما نمثّل إن حصلت مزامنة. */
  function attemptItem(item, handler) {
    item.attempts++;
    item.updatedAt = new Date().toISOString();
    try {
      var r = handler(clone(item));
      if (r === false) throw new Error('المعالج المحلي رفض العملية (رجّع false).');
      item.status = 'done'; item.doneAt = new Date().toISOString(); item.lastError = null;
      return { id: item.id, ok: true };
    } catch (e) {
      item.status = 'failed';
      item.lastError = String((e && e.message) || e).slice(0, 300);
      return { id: item.id, ok: false, msg: item.lastError };
    }
  }
  function retryQueueItem(id, handler) {
    var h = (typeof handler === 'function') ? handler : queueHandler;
    if (!h) return err('مفيش معالج محلي مسجّل ومفيش مزامنة خادم — العملية هتفضل محفوظة محليًا. صدّر القائمة ونفّذها يدويًا، أو سجّل handler محلي الأول.', { note: DISCLAIMER_QUEUE });
    var d = load(), item = null;
    d.queue.forEach(function (q) { if (q.id === id) item = q; });
    if (!item) return err('العملية دي مش في القائمة.');
    if (item.status === 'done') return err('العملية دي خلصت بالفعل.');
    var res = attemptItem(item, h);
    if (!save(d)) return err('اتنفذت المحاولة بس مش قادر أحفظ حالتها.');
    return { ok: res.ok, item: clone(item), msg: res.ok ? 'اتنفذت محليًا.' : res.msg, note: DISCLAIMER_QUEUE };
  }
  function processQueue(handler) {
    var h = (typeof handler === 'function') ? handler : queueHandler;
    if (!h) return err('مفيش معالج محلي مسجّل ومفيش مزامنة خادم — مفيش حاجة هتتنفذ لوحدها. صدّر القائمة أو سجّل handler محلي.', { note: DISCLAIMER_QUEUE });
    var d = load(), results = [];
    d.queue.forEach(function (item) {
      if (item.status === 'pending' || item.status === 'failed') results.push(attemptItem(item, h));
    });
    if (!save(d)) return err('مش قادر أحفظ حالات القائمة بعد التنفيذ.');
    return { ok: true, attempted: results.length,
             done: results.filter(function (r) { return r.ok; }).length,
             failed: results.filter(function (r) { return !r.ok; }).length,
             results: results, note: DISCLAIMER_QUEUE };
  }
  function markQueueDone(id) {
    return mutateQueue(id, function (item) {
      item.status = 'done'; item.doneAt = new Date().toISOString(); item.lastError = null;
      item.manualDone = true;
    });
  }
  function removeQueueItem(id) {
    var d = load(), before = d.queue.length;
    d.queue = d.queue.filter(function (q) { return q.id !== id; });
    if (d.queue.length === before) return err('العملية دي مش في القائمة.');
    if (!save(d)) return err('مش قادر أحفظ.');
    return { ok: true };
  }
  function clearDoneQueue() {
    var d = load(), before = d.queue.length;
    d.queue = d.queue.filter(function (q) { return q.status !== 'done'; });
    if (!save(d)) return err('مش قادر أحفظ.');
    return { ok: true, removed: before - d.queue.length };
  }
  function exportQueue() {
    var items = listQueue();
    return { ok: true, note: DISCLAIMER_QUEUE, count: items.length,
      json: JSON.stringify({ app: 'qarar', kind: 'qarar-offline-queue', schema: 1,
        exportedAt: new Date().toISOString(), note: DISCLAIMER_QUEUE, items: items }, null, 2) };
  }

  /* ---------- نسخ كامل واستعادة آمنة ---------- */
  var ALLOWED_KEY_RE = /^qarar2?([.\-_]|$)/;
  var EXCLUDED_KEY_RE = /(session|pin|token|secret|password|passwd|credential|api[_-]?key)/i;
  function isSafetyKey(k) {
    return k === SAFETY_KEY || k === SAFETY_PREV_KEY || k.indexOf('qarar.power.admin.safety.') === 0;
  }
  function isBackupKey(k) {
    return ALLOWED_KEY_RE.test(k) && !EXCLUDED_KEY_RE.test(k) && !isSafetyKey(k);
  }
  function exclusionReason(k) {
    if (!ALLOWED_KEY_RE.test(k)) return 'مش مفتاح قرار';
    if (isSafetyKey(k)) return 'لقطة أمان داخلية (مش بتتنسخ جوه نفسها ولا بتتسترجع من ملف)';
    if (EXCLUDED_KEY_RE.test(k)) return 'جلسة/سر صريح — مستبعد دايمًا';
    return null;
  }
  /* تنقية حقول سرية صريحة جوه قيم JSON (pin/password/token...) مع الإبقاء على hashes */
  function scrubValue(raw) {
    var parsed;
    try { parsed = JSON.parse(raw); } catch (e) { return { value: raw, scrubbed: 0 }; }
    if (!parsed || typeof parsed !== 'object') return { value: raw, scrubbed: 0 };
    var count = 0;
    (function walk(v, depth) {
      if (!v || typeof v !== 'object' || depth > 12) return;
      Object.keys(v).forEach(function (k) {
        if (SECRET_FIELD_RE.test(k)) { delete v[k]; count++; }
        else walk(v[k], depth + 1);
      });
    })(parsed, 0);
    return count ? { value: JSON.stringify(parsed), scrubbed: count } : { value: raw, scrubbed: 0 };
  }
  function collectEntries(store) {
    var entries = {}, excluded = [], scrubbedFields = 0, bytes = 0;
    allKeys(store).sort().forEach(function (k) {
      var reason = exclusionReason(k);
      if (reason) { if (ALLOWED_KEY_RE.test(k)) excluded.push({ key: k, reason: reason }); return; }
      var raw;
      try { raw = store.getItem(k); } catch (e) { raw = null; }
      if (raw == null) return;
      var s = scrubValue(String(raw));
      entries[k] = s.value; scrubbedFields += s.scrubbed;
      bytes += byteLen(k) + byteLen(s.value);
    });
    return { entries: entries, excluded: excluded, scrubbedFields: scrubbedFields, bytes: bytes };
  }
  function buildBackup(store) {
    var c = collectEntries(store);
    var backup = {
      app: 'qarar', kind: BACKUP_KIND, schema: BACKUP_SCHEMA,
      createdAt: new Date().toISOString(),
      meta: {
        keys: Object.keys(c.entries).length, bytes: c.bytes,
        excludedKeys: c.excluded, scrubbedSecretFields: c.scrubbedFields,
        checksumNote: 'FNV-1a لكشف التلف/التعديل العارض فقط — مش توقيع أمني.',
        warning: DISCLAIMER_BACKUP
      },
      entries: c.entries,
      checksum: checksum(canonicalEntries(c.entries))
    };
    return backup;
  }
  function createBackup() {
    var backup = buildBackup(storage());
    var json = JSON.stringify(backup, null, 2);
    return { ok: true, backup: backup, json: json, bytes: byteLen(json),
             filename: 'qarar-backup-' + backup.createdAt.slice(0, 10) + '.json',
             warning: DISCLAIMER_BACKUP };
  }
  function parseBackupInput(input) {
    var text = null, obj = null;
    if (typeof input === 'string') {
      if (byteLen(input) > MAX_BACKUP_BYTES) return err('ملف النسخة أكبر من الحد المسموح (8MB) — مرفوض قبل أي معالجة.');
      text = input;
      try { obj = JSON.parse(input); } catch (e) { return err('الملف مش JSON صالح.'); }
    } else if (input && typeof input === 'object') {
      obj = input;
      try { text = JSON.stringify(input); } catch (e) { return err('النسخة مش قابلة للقراءة.'); }
      if (byteLen(text) > MAX_BACKUP_BYTES) return err('النسخة أكبر من الحد المسموح (8MB).');
    } else return err('مفيش نسخة للمعاينة — الصق محتوى الملف أو اختاره.');
    if (!obj || obj.app !== 'qarar' || obj.kind !== BACKUP_KIND) {
      return err('ده مش ملف نسخة قرار معروف (app/kind مش مطابقين) — مفيش استعادة عمياء.');
    }
    if (obj.schema !== BACKUP_SCHEMA) return err('إصدار مخطط النسخة (' + obj.schema + ') مش مدعوم هنا (المدعوم ' + BACKUP_SCHEMA + ').');
    if (!obj.entries || typeof obj.entries !== 'object' || Array.isArray(obj.entries)) return err('النسخة مفيهاش entries صالحة.');
    var keys = Object.keys(obj.entries);
    if (!keys.length) return err('النسخة فاضية — مفيش مفاتيح للاستعادة.');
    if (keys.length > MAX_KEYS) return err('النسخة فيها مفاتيح أكتر من الحد (' + MAX_KEYS + ').');
    for (var i = 0; i < keys.length; i++) {
      if (typeof obj.entries[keys[i]] !== 'string') return err('قيمة المفتاح ' + keys[i] + ' مش نص — النسخة تالفة أو معدّلة.');
      if (byteLen(obj.entries[keys[i]]) > MAX_ENTRY_BYTES) return err('قيمة المفتاح ' + keys[i] + ' أكبر من 4MB — مرفوضة.');
    }
    if (typeof obj.checksum !== 'string' || obj.checksum !== checksum(canonicalEntries(obj.entries))) {
      return err('الـ checksum مش مطابق — الملف تالف أو اتعدّل بعد إنشائه. الاستعادة مرفوضة.');
    }
    /* سلامة بنية قبل أي كتابة: تاريخ صالح لو موجود، وقسم خزنة مقروء لو
       موجود (خزنة تالفة في النسخة ماينفعش تكتب فوق خزنة سليمة)، ومستند
       البيانات لو شكله JSON object لازم يتقرأ. قيم قديمة غير object في
       data.v1 بتعدي (توافق خلفي) بس هويتها بتفضل غير معروفة. */
    if (obj.createdAt != null && isNaN(new Date(obj.createdAt).getTime())) {
      return err('تاريخ النسخة (createdAt) تالف — الاستعادة مرفوضة قبل أي كتابة.');
    }
    if (Object.prototype.hasOwnProperty.call(obj.entries, CASHBOX_KEY) &&
        !treasuryInfo(obj.entries[CASHBOX_KEY]).readable) {
      return err('قسم الخزنة في النسخة تالف/مش مقروء (مش JSON بحركات صالحة) — الاستعادة مرفوضة قبل أي كتابة، والخزنة الحالية زي ما هي.');
    }
    if (Object.prototype.hasOwnProperty.call(obj.entries, DATA_KEY)) {
      var dv = String(obj.entries[DATA_KEY]).trim();
      if (dv.charAt(0) === '{') {
        try { JSON.parse(dv); } catch (e) {
          return err('مستند البيانات (data.v1) في النسخة تالف/مقطوع — الاستعادة مرفوضة قبل أي كتابة.');
        }
      }
    }
    return { ok: true, backup: obj, bytes: byteLen(text) };
  }
  /* معاينة فقط — مفيش أي تعديل على التخزين هنا. opts.mode بيحدد حساب
     تراجع الخزنة (replace بيمسح خزنة غايبة من النسخة، merge لأ). */
  function previewRestore(input, opts) {
    var p = parseBackupInput(input);
    if (!p.ok) return p;
    var store = storage(), willApply = [], dropped = [], totalBytes = 0;
    Object.keys(p.backup.entries).sort().forEach(function (k) {
      var reason = exclusionReason(k);
      if (reason) { dropped.push({ key: k, reason: reason }); return; }
      var current = null;
      try { current = store.getItem(k); } catch (e) {}
      var bytes = byteLen(p.backup.entries[k]);
      totalBytes += bytes;
      willApply.push({ key: k, bytes: bytes, existsNow: current != null,
                       willChange: current !== p.backup.entries[k] });
    });
    if (!willApply.length) return err('بعد استبعاد مفاتيح الجلسة/الأسرار وغير قرار، مفيش حاجة صالحة للاستعادة.', { dropped: dropped });
    var mode = (opts && opts.mode === 'replace') ? 'replace' : 'merge';
    var cmp = compareRestore(p.backup.entries, store, mode, p.backup.createdAt);
    return { ok: true, preview: true, mutated: false,
      createdAt: p.backup.createdAt || null, schema: p.backup.schema,
      meta: p.backup.meta || {}, fileBytes: p.bytes, entriesBytes: totalBytes,
      keys: willApply, dropped: dropped,
      newKeys: willApply.filter(function (k) { return !k.existsNow; }).length,
      changedKeys: willApply.filter(function (k) { return k.willChange && k.existsNow; }).length,
      unchangedKeys: willApply.filter(function (k) { return !k.willChange; }).length,
      treasury: cmp.treasury, identity: cmp.identity, warnings: cmp.warnings,
      needsTreasuryConfirm: cmp.treasury.regression,
      needsAccountConfirm: cmp.identity.mismatch,
      warning: 'المعاينة دي معدلتش أي حاجة. الاستعادة محتاجة تأكيد صريح، وقبلها هتتعمل لقطة أمان من الحالة الحالية وتتحقق قراءتها.' };
  }
  function safetyInfoOf(raw) {
    if (!raw) return null;
    try {
      var b = JSON.parse(raw);
      return { createdAt: b.createdAt || null, keys: b.meta ? b.meta.keys : Object.keys(b.entries || {}).length,
               bytes: byteLen(raw) };
    } catch (e) { return { createdAt: null, keys: null, bytes: byteLen(raw), unreadable: true }; }
  }
  /* which: 'prev' للقطة اللي قبل الأخيرة (المدوّرة)، غير كده الأحدث */
  function lastSafety(which) {
    try { return safetyInfoOf(storage().getItem(which === 'prev' ? SAFETY_PREV_KEY : SAFETY_KEY)); }
    catch (e) { return null; }
  }
  function exportSafety(which) {
    var raw = null;
    try { raw = storage().getItem(which === 'prev' ? SAFETY_PREV_KEY : SAFETY_KEY); } catch (e) {}
    if (!raw) return err(which === 'prev'
      ? 'مفيش لقطة أمان سابقة مدوّرة محفوظة.'
      : 'مفيش نسخة أمان محفوظة لسه (بتتعمل تلقائيًا قبل أي استعادة).');
    return { ok: true, json: raw, bytes: byteLen(raw), which: which === 'prev' ? 'prev' : 'latest', warning: DISCLAIMER_BACKUP };
  }
  /* لقطة أمان قبل أول كتابة بيانات: اللقطة السابقة بتتدوّر لخانة prev
     المميزة وتتحقق، ثم اللقطة الجديدة بتتكتب وتتقرأ ويتحقق checksumها.
     أي فشل = throw بمرحلة معلنة، والبيانات لسه ما اتلمستش. المحفوظ
     جيلان بس (الأحدث + اللي قبلها) — اللي قبل كده بيستبدل عند التدوير. */
  function writeSafety(store) {
    var existingRaw = null;
    try { existingRaw = store.getItem(SAFETY_KEY); } catch (e) {}
    var rotated = null;
    if (existingRaw != null) {
      try {
        store.setItem(SAFETY_PREV_KEY, existingRaw);
        if (store.getItem(SAFETY_PREV_KEY) !== existingRaw) throw new Error('اتكتبت واترجعت مختلفة');
      } catch (e2) {
        var rotErr = new Error('مش قادر أدوّر لقطة الأمان السابقة لخانتها المميزة (' + String((e2 && e2.message) || e2) +
          ') — وقفت قبل أي كتابة عشان ما أكتبش فوقها بصمت. فضّي مساحة وحاول تاني.');
        rotErr.stage = 'safety-rotate';
        throw rotErr;
      }
      rotated = safetyInfoOf(existingRaw);
    }
    var safety = buildBackup(store);
    var txt = JSON.stringify(safety);
    try {
      store.setItem(SAFETY_KEY, txt);
      var back = store.getItem(SAFETY_KEY);
      if (back !== txt) throw new Error('اتكتبت واترجعت مختلفة');
      var parsed = JSON.parse(back);
      if (!parsed || parsed.checksum !== safety.checksum ||
          parsed.checksum !== checksum(canonicalEntries(parsed.entries || {}))) {
        throw new Error('checksum اللقطة بعد قراءتها مش مطابق');
      }
    } catch (e3) {
      var wErr = new Error('مش قادر أحفظ لقطة الأمان وأتحقق من قراءتها قبل الاستعادة (' + String((e3 && e3.message) || e3) +
        ') — وقفت قبل أي كتابة بيانات، والحالة الحالية زي ما هي' +
        (rotated ? '، ولقطة الأمان السابقة محفوظة في خانة prev المميزة' : '') + '. فضّي مساحة وحاول تاني.');
      wErr.stage = 'safety-write';
      throw wErr;
    }
    return { safety: safety,
             info: { createdAt: safety.createdAt, keys: safety.meta.keys, verified: true,
                     key: SAFETY_KEY, rotatedPrevious: rotated } };
  }
  /* استعادة: تأكيد صريح + بوابتي تراجع خزنة/اختلاف حساب + لقطة أمان
     موثّقة القراءة أولًا + تطبيق بتحقق قراءة لكل مفتاح + rollback مفصّل
     عند فشل الحفظ في النص (مفيش نجاح كاذب ولا حالة جزئية صامتة).
     mode: 'merge' (افتراضي، يكتب مفاتيح الملف بس) أو 'replace'
     (كمان يمسح مفاتيح قرار الحالية غير الموجودة في الملف — ما عدا المستبعدة).
     opts.confirmTreasuryRegression / opts.allowDifferentAccount: تأكيدان
     صريحان منفصلان بعد المعاينة بالأرقام؛ من غيرهم الرفض بيحصل قبل أي
     كتابة (حتى لقطة الأمان ما بتتكتبش). */
  function restoreBackup(input, opts) {
    opts = opts || {};
    if (opts.confirm !== true) {
      return err('الاستعادة محتاجة تأكيد صريح بعد المعاينة — مفيش استعادة عمياء.', { needsConfirm: true });
    }
    var mode = opts.mode === 'replace' ? 'replace' : 'merge';
    var prev = previewRestore(input, { mode: mode });
    if (!prev.ok) return prev;
    if (prev.needsTreasuryConfirm && opts.confirmTreasuryRegression !== true) {
      return err('الاستعادة مرفوضة لحد تأكيد صريح على تراجع الخزنة: ' + prev.warnings.join(' ') +
        ' لو متأكد، أكّد خيار «هيمحو حركات أحدث» بعد مراجعة الأرقام — مفيش أي كتابة حصلت.',
        { needsTreasuryConfirm: true, treasury: prev.treasury, identity: prev.identity,
          warnings: prev.warnings, preview: prev });
    }
    if (prev.needsAccountConfirm && opts.allowDifferentAccount !== true) {
      return err('الاستعادة مرفوضة لحد تأكيد صريح على اختلاف الحساب: ' + prev.warnings.join(' ') +
        ' مفيش أي كتابة حصلت.',
        { needsAccountConfirm: true, treasury: prev.treasury, identity: prev.identity,
          warnings: prev.warnings, preview: prev });
    }
    var p = parseBackupInput(input);
    var store = storage();
    /* 1) لقطة أمان موثّقة من الحالة الحالية — لو فشلت منكملش */
    var safety, safetyInfo;
    try {
      var sw = writeSafety(store);
      safety = sw.safety; safetyInfo = sw.info;
    } catch (e) {
      return err(String((e && e.message) || e),
        { safetyFailed: true, stage: (e && e.stage) || 'safety', treasury: prev.treasury,
          identity: prev.identity, warnings: prev.warnings });
    }
    /* 2) تطبيق بتحقق قراءة لكل مفتاح */
    var applied = [], removed = [], failed = null;
    var applyKeys = prev.keys.map(function (k) { return k.key; });
    for (var i = 0; i < applyKeys.length && !failed; i++) {
      var k = applyKeys[i];
      try {
        store.setItem(k, p.backup.entries[k]);
        if (store.getItem(k) !== p.backup.entries[k]) throw new Error('اتكتب واترجع مختلف');
        applied.push(k);
      } catch (e2) { failed = { key: k, msg: String((e2 && e2.message) || e2) }; }
    }
    if (!failed && mode === 'replace') {
      var toRemove = allKeys(store).filter(function (kk) {
        return isBackupKey(kk) && !(kk in p.backup.entries);
      });
      for (var j = 0; j < toRemove.length && !failed; j++) {
        var rk = toRemove[j];
        try {
          store.removeItem(rk);
          if (store.getItem(rk) != null) throw new Error('اتمسح ولسه موجود');
          removed.push(rk);
        } catch (e3) { failed = { key: rk, msg: String((e3 && e3.message) || e3) }; }
      }
    }
    var notWritten = applyKeys.filter(function (kk) { return applied.indexOf(kk) < 0; });
    /* 3) rollback من لقطة الأمان لو حصل فشل في النص: كل مفتاح لوحده،
       الفشل في مفتاح ما بيوقفش رجوع الباقي، وكل رجوع بيتحقق بقراءة. */
    if (failed) {
      var restored = [], rollbackFailed = [];
      applied.slice().reverse().forEach(function (kk) {
        try {
          if (kk in safety.entries) {
            store.setItem(kk, safety.entries[kk]);
            if (store.getItem(kk) !== safety.entries[kk]) throw new Error('رجع مختلف');
          } else {
            store.removeItem(kk);
            if (store.getItem(kk) != null) throw new Error('لسه موجود بعد المسح');
          }
          restored.push(kk);
        } catch (e4) { rollbackFailed.push({ key: kk, msg: String((e4 && e4.message) || e4) }); }
      });
      removed.forEach(function (kk) {
        try {
          if (kk in safety.entries) {
            store.setItem(kk, safety.entries[kk]);
            if (store.getItem(kk) !== safety.entries[kk]) throw new Error('رجع مختلف');
          }
          restored.push(kk);
        } catch (e5) { rollbackFailed.push({ key: kk, msg: String((e5 && e5.message) || e5) }); }
      });
      var rollbackOk = rollbackFailed.length === 0;
      return err('الاستعادة وقفت عند المفتاح ' + (failed.key || '?') + ' (' + failed.msg + '). اتكتب قبل الفشل ' +
        applied.length + ' من ' + applyKeys.length + ' مفتاح' +
        (removed.length ? ' واتمسح ' + removed.length : '') +
        '، وماتكتبش: ' + (notWritten.length ? notWritten.join('، ') : 'لا شيء') + '. ' +
        (rollbackOk
          ? 'الرجوع التلقائي من لقطة الأمان اكتمل واتحقق (' + restored.length + ' مفتاح رجع) — الحالة زي ما كانت قبل الاستعادة.'
          : 'الرجوع التلقائي مكملش: فشل رجوع ' + rollbackFailed.length + ' مفتاح (' +
            rollbackFailed.map(function (x) { return x.key; }).join('، ') +
            ') — دي حالة جزئية معلنة، مش نجاح. لقطة الأمان محفوظة على الجهاز (والمُدوّرة قبلها في خانة prev لو موجودة): صدّرها واستعد منها.'),
        { safety: safetyInfo, appliedBeforeFailure: applied.length, rollbackOk: rollbackOk,
          partial: !rollbackOk, writtenKeys: applied, notWrittenKeys: notWritten,
          removedKeys: removed, failedKey: failed.key,
          rollback: { ok: rollbackOk, restoredKeys: restored, failedKeys: rollbackFailed },
          treasury: prev.treasury, identity: prev.identity, warnings: prev.warnings });
    }
    return { ok: true, mode: mode, applied: applied.length, removed: removed.length,
             writtenKeys: applied, removedKeys: removed,
             dropped: prev.dropped, safety: safetyInfo,
             treasury: prev.treasury, identity: prev.identity, warnings: prev.warnings,
             msg: 'تمت الاستعادة (' + (mode === 'replace' ? 'استبدال كامل' : 'دمج') + '): ' +
               applied.length + ' مفتاح' + (removed.length ? ' واتمسح ' + removed.length + ' مفتاح قديم' : '') +
               '. لقطة أمان موثّقة من الحالة السابقة محفوظة على الجهاز' +
               (safetyInfo.rotatedPrevious ? '، واللقطة اللي قبلها مدوّرة في خانة prev المميزة' : '') +
               ' — دي طريق الرجوع لو النسخة كانت أقدم من شغلك. أعد تحميل التطبيق عشان كل الشاشات تقرأ البيانات الجديدة.' };
  }

  /* ---------- شاشة power-admin ---------- */
  var UI = { weekStart: null, flash: '', flashKind: 'ok', backupJson: '', queueJson: '',
             preview: null, previewInput: '', safetyJson: '' };
  function money(n) { return round2(n).toLocaleString('en-US') + ' ج'; }
  function empOptions(selected) {
    var list = employees();
    if (!list.length) return '<option value="">— مفيش موظفين لسه —</option>';
    return list.map(function (e) {
      return '<option value="' + esc(e.id) + '"' + (e.id === selected ? ' selected' : '') + '>' +
        esc(e.name) + (e.source === 'local' ? ' (محلي)' : '') + '</option>';
    }).join('');
  }
  function view() {
    if (!UI.weekStart) UI.weekStart = weekStartOf(todayStr());
    var wk = weekView(UI.weekStart);
    var est = estimatePay({ from: wk.weekStart, to: wk.weekEnd });
    var q = listQueue(), qs = queueStats(), safety = lastSafety(), safetyPrev = lastSafety('prev');
    var emps = employees();
    var h = '<div class="qp-wrap" dir="rtl">';
    h += '<div class="qp-hero"><div class="qp-hero-main">' +
      '<div class="qp-eyebrow">إدارة محلية</div><h1 class="qp-title">ورديات ونسخ</h1>' +
      '<p class="qp-subtitle">تخطيط ورديات الأسبوع، رواتب <b>تقديرية</b>، قائمة انتظار أوفلاين، ونسخ كامل باستعادة آمنة — كل ده على الجهاز ده بس.</p></div>' +
      '<div class="qp-hero-side qp-dark"><b>' + wk.totalHours + ' ساعة صافي</b><span>أسبوع ' +
      esc(wk.weekStart) + ' ← ' + esc(wk.weekEnd) + ' · ' + emps.length + ' موظف · ' +
      qs.pending + qs.failed + ' عملية انتظار</span></div></div>';
    if (UI.flash) h += '<div class="qp-flash' + (UI.flashKind === 'err' ? ' qp-err' : UI.flashKind === 'warn' ? ' qp-warn' : '') + '">' + esc(UI.flash) + '</div>';
    h += '<div class="qp-note qp-warn"><b>بصراحة:</b> مفيش مزامنة خادم هنا، والرواتب تقديرية مش كشف رسمي، وملف النسخة حساس — متشاركهوش.</div>';

    /* الورديات */
    h += '<section class="qp-card"><h2 class="qp-h2">🗓️ ورديات الأسبوع</h2>' +
      '<div class="qp-row"><button type="button" class="qp-btn qp-sm" data-qp="prev-week">الأسبوع اللي فات</button>' +
      '<button type="button" class="qp-btn qp-sm qp-ghost" data-qp="this-week">الأسبوع ده</button>' +
      '<button type="button" class="qp-btn qp-sm" data-qp="next-week">الأسبوع الجاي</button>' +
      '<span class="qp-muted">' + esc(wk.weekStart) + ' ← ' + esc(wk.weekEnd) + ' (بيبدأ السبت)</span></div>';
    if (wk.warnings.length) {
      h += '<div class="qp-note qp-warn"><b>تنبيهات جدول:</b><ul class="qp-bullets">' +
        wk.warnings.map(function (w) { return '<li>' + esc(w.msg) + '</li>'; }).join('') + '</ul></div>';
    }
    h += '<div class="qp-tablewrap"><table class="qp-table"><thead><tr><th>اليوم</th><th>الورديات</th></tr></thead><tbody>' +
      wk.days.map(function (d) {
        return '<tr><td><b>' + esc(d.dayName) + '</b><br><span class="qp-small">' + esc(d.date) + '</span></td><td>' +
          (d.shifts.length ? d.shifts.map(function (s) {
            return '<span class="qp-badge' + (s.forcedConflict ? ' qp-err' : ' qp-coral') + '">' + esc(s.empName) + ' ' +
              esc(s.start) + '–' + esc(s.end) + (s.overnight ? ' (ليلي)' : '') + ' · ' + s.hours + 'س</span> ' +
              '<button type="button" class="qp-link" data-qp="del-shift" data-id="' + esc(s.id) + '">حذف</button>';
          }).join('<br>') : '<span class="qp-muted">راحة / فاضي</span>') + '</td></tr>';
      }).join('') + '</tbody></table></div>';
    if (wk.perEmployee.length) {
      h += '<div class="qp-grid">' + wk.perEmployee.map(function (t) {
        return '<div class="qp-stat"><b>' + t.hours + ' ساعة</b><span>' + esc(t.empName) + ' · ' +
          t.daysWorked + ' يوم شغل · ' + t.restDays + ' يوم راحة</span></div>';
      }).join('') + '</div>';
    }
    h += '<h3 class="qp-h3">إضافة وردية</h3><div class="qp-form">' +
      '<label class="qp-field"><span>الموظف</span><select class="qp-select" id="qpShiftEmp">' + empOptions() + '</select></label>' +
      '<label class="qp-field"><span>التاريخ</span><input class="qp-input" type="date" id="qpShiftDate" value="' + esc(todayStr()) + '"></label>' +
      '<label class="qp-field"><span>من</span><input class="qp-input" type="time" id="qpShiftStart" value="09:00"></label>' +
      '<label class="qp-field"><span>إلى</span><input class="qp-input" type="time" id="qpShiftEnd" value="17:00">' +
      '<span class="qp-hint">نهاية قبل البداية = وردية ليلية لليوم اللي بعده.</span></label>' +
      '<label class="qp-field"><span>استراحة (دقيقة)</span><input class="qp-input" type="number" min="0" max="240" id="qpShiftBreak" value="30"></label>' +
      '<label class="qp-field"><span>ملحوظة</span><input class="qp-input" id="qpShiftNote" maxlength="200" placeholder="اختياري"></label></div>' +
      '<label class="qp-check"><input type="checkbox" id="qpShiftForce"><span>أضف رغم التعارض لو فيه تداخل (هيتعلّم في الجدول)</span></label>' +
      '<div class="qp-row"><button type="button" class="qp-btn qp-primary" data-qp="add-shift">إضافة الوردية</button></div>' +
      '<h3 class="qp-h3">اسم محلي جديد</h3><p class="qp-muted">موظفي QStaff بيظهروا تلقائيًا لو موجودين. الاسم المحلي للي مش ليه حساب موظف.</p>' +
      '<div class="qp-row"><input class="qp-input qp-grow" id="qpLocalName" maxlength="80" placeholder="اسم الموظف">' +
      '<button type="button" class="qp-btn" data-qp="add-local">إضافة اسم</button></div>';
    var locals = load().localNames;
    if (locals.length) h += '<div class="qp-chips">' + locals.map(function (e) {
      return '<span class="qp-chip">' + esc(e.name) +
        ' <button type="button" class="qp-link" data-qp="del-local" data-id="' + esc(e.id) + '">حذف</button></span>';
    }).join('') + '</div>';
    h += '</section>';

    /* الرواتب التقديرية */
    h += '<section class="qp-card"><h2 class="qp-h2">💵 رواتب تقديرية — أسبوع ' + esc(wk.weekStart) + '</h2>' +
      '<div class="qp-note qp-warn">' + esc(DISCLAIMER_PAY) + ' البدلات/الخصومات بتتحسب مرة واحدة عن الفترة كما أُدخلت، والشهري تناسبي بأيام الحضور.</div>' +
      '<div class="qp-form">' +
      '<label class="qp-field"><span>الموظف</span><select class="qp-select" id="qpPayEmp">' + empOptions() + '</select></label>' +
      '<label class="qp-field"><span>طريقة الحساب</span><select class="qp-select" id="qpPayMode">' +
      '<option value="hour">بالساعة</option><option value="day">باليوم</option><option value="month">بالشهر</option></select></label>' +
      '<label class="qp-field"><span>الأجر (ج)</span><input class="qp-input" type="number" min="0" step="any" id="qpPayRate" placeholder="0"></label>' +
      '<label class="qp-field"><span>بدلات الفترة (ج)</span><input class="qp-input" type="number" min="0" step="any" id="qpPayAllow" value="0"></label>' +
      '<label class="qp-field"><span>خصومات الفترة (ج)</span><input class="qp-input" type="number" min="0" step="any" id="qpPayDeduct" value="0"></label>' +
      '<label class="qp-field"><span>أيام الشهر (للشهري)</span><input class="qp-input" type="number" min="1" max="31" id="qpPayDays" value="26"></label></div>' +
      '<div class="qp-row"><button type="button" class="qp-btn qp-primary" data-qp="save-pay">حفظ إعداد الأجر</button></div>';
    if (est.rows.length) {
      h += '<div class="qp-tablewrap"><table class="qp-table"><thead><tr><th>الموظف</th><th>الأساس التقديري</th>' +
        '<th>إجمالي</th><th>بدلات</th><th>خصومات</th><th>صافي تقديري</th></tr></thead><tbody>' +
        est.rows.map(function (r) {
          return '<tr><td><b>' + esc(r.empName) + '</b><br><span class="qp-small">' + r.hours + ' ساعة · ' +
            r.daysWorked + ' يوم · ' + esc(r.modeLabel) + '</span></td><td>' + esc(r.basis) +
            (r.warning ? '<br><span class="qp-badge qp-err">' + esc(r.warning) + '</span>' : '') + '</td>' +
            '<td class="qp-num">' + money(r.gross) + '</td><td class="qp-num">' + money(r.allowance) + '</td>' +
            '<td class="qp-num">' + money(r.deduction) + '</td><td class="qp-num"><b>' + money(r.net) + '</b></td></tr>';
        }).join('') +
        '<tr class="qp-total"><td>الإجمالي التقديري</td><td>' + est.totals.hours + ' ساعة</td>' +
        '<td class="qp-num">' + money(est.totals.gross) + '</td><td class="qp-num">' + money(est.totals.allowance) + '</td>' +
        '<td class="qp-num">' + money(est.totals.deduction) + '</td><td class="qp-num">' + money(est.totals.net) + '</td></tr>' +
        '</tbody></table></div>';
    } else h += '<div class="qp-empty">مفيش ورديات أو إعدادات أجر في الأسبوع ده لسه.</div>';
    h += '</section>';

    /* قائمة الانتظار */
    h += '<section class="qp-card"><h2 class="qp-h2">📥 قائمة انتظار أوفلاين</h2>' +
      '<div class="qp-note qp-info">' + esc(DISCLAIMER_QUEUE) + '</div>' +
      '<div class="qp-grid"><div class="qp-stat"><b>' + qs.pending + '</b><span>في الانتظار</span></div>' +
      '<div class="qp-stat"><b>' + qs.failed + '</b><span>فشلت محليًا</span></div>' +
      '<div class="qp-stat"><b>' + qs.done + '</b><span>خلصت</span></div></div>' +
      '<div class="qp-form">' +
      '<label class="qp-field"><span>نوع العملية</span><input class="qp-input" id="qpQType" maxlength="60" placeholder="مثال: متابعة مورد"></label>' +
      '<label class="qp-field"><span>وصفها</span><input class="qp-input" id="qpQLabel" maxlength="160" placeholder="إيه اللي المفروض يتعمل؟"></label></div>' +
      '<div class="qp-row"><button type="button" class="qp-btn qp-primary" data-qp="enqueue">إضافة للقائمة</button>' +
      '<button type="button" class="qp-btn" data-qp="process-queue">إعادة محاولة الكل (محلي)</button>' +
      '<button type="button" class="qp-btn qp-ghost" data-qp="export-queue">تصدير القائمة JSON</button>' +
      '<button type="button" class="qp-btn qp-ghost" data-qp="clear-done">مسح المنتهي</button></div>';
    if (q.length) {
      h += '<ul class="qp-list">' + q.slice().reverse().map(function (item) {
        var badge = item.status === 'done' ? '<span class="qp-badge qp-ok">خلصت</span>' :
          item.status === 'failed' ? '<span class="qp-badge qp-err">فشلت</span>' :
          '<span class="qp-badge qp-warn">في الانتظار</span>';
        return '<li class="qp-item"><div class="qp-item-main"><b>' + esc(item.label) + '</b><span>' +
          esc(item.type) + ' · محاولات: ' + item.attempts +
          (item.lastError ? ' · آخر خطأ: ' + esc(item.lastError) : '') + '</span></div>' + badge +
          (item.status !== 'done' ? '<button type="button" class="qp-btn qp-sm" data-qp="retry-q" data-id="' + esc(item.id) + '">إعادة محاولة</button>' +
            '<button type="button" class="qp-btn qp-sm qp-ghost" data-qp="done-q" data-id="' + esc(item.id) + '">تم يدويًا</button>' : '') +
          '<button type="button" class="qp-btn qp-sm qp-danger" data-qp="del-q" data-id="' + esc(item.id) + '">حذف</button></li>';
      }).join('') + '</ul>';
    } else h += '<div class="qp-empty">القائمة فاضية.</div>';
    if (UI.queueJson) h += '<label class="qp-field"><span>تصدير القائمة (انسخه أو نزّله)</span>' +
      '<textarea class="qp-textarea qp-mono" id="qpQueueJson" readonly>' + esc(UI.queueJson) + '</textarea></label>' +
      '<div class="qp-row"><button type="button" class="qp-btn" data-qp="download-queue">تنزيل ملف القائمة</button></div>';
    h += '</section>';

    /* النسخ والاستعادة */
    h += '<section class="qp-card"><h2 class="qp-h2">🛟 نسخ كامل واستعادة آمنة</h2>' +
      '<p class="qp-muted">النسخة بتجمع مفاتيح قرار المحلية (qarar./qarar2.) بس، وبتستبعد مفاتيح الجلسة وأي PIN/سر صريح، ' +
      'ومعاها checksum لكشف التلف (مش توقيع أمني). الاستعادة: معاينة الأول، ثم تأكيد صريح، وقبل أي استبدال بتتحفظ نسخة أمان من الحالة الحالية تلقائيًا.</p>' +
      '<div class="qp-note qp-warn">' + esc(DISCLAIMER_BACKUP) + '</div>' +
      '<div class="qp-row"><button type="button" class="qp-btn qp-primary" data-qp="make-backup">إنشاء نسخة كاملة دلوقتي</button>' +
      (safety ? '<span class="qp-badge qp-navy">نسخة أمان محفوظة: ' + esc(String(safety.createdAt || '').slice(0, 16).replace('T', ' ')) +
        ' · ' + safety.keys + ' مفتاح</span>' +
        '<button type="button" class="qp-btn qp-ghost" data-qp="export-safety">تصدير نسخة الأمان</button>' : '') +
      (safetyPrev ? '<span class="qp-badge">ولقطة قبلها مدوّرة: ' + esc(String(safetyPrev.createdAt || '').slice(0, 16).replace('T', ' ')) +
        ' · ' + safetyPrev.keys + ' مفتاح</span>' : '') + '</div>';
    if (UI.backupJson) h += '<label class="qp-field"><span>محتوى النسخة (نزّله واحفظه في مكان آمن)</span>' +
      '<textarea class="qp-textarea qp-mono" id="qpBackupJson" readonly>' + esc(UI.backupJson) + '</textarea></label>' +
      '<div class="qp-row"><button type="button" class="qp-btn" data-qp="download-backup">تنزيل ملف النسخة</button></div>';
    if (UI.safetyJson) h += '<label class="qp-field"><span>نسخة الأمان (الحالة قبل آخر استعادة)</span>' +
      '<textarea class="qp-textarea qp-mono" id="qpSafetyJson" readonly>' + esc(UI.safetyJson) + '</textarea></label>';
    h += '<hr class="qp-divider"><h3 class="qp-h3">استعادة من ملف نسخة</h3>' +
      '<label class="qp-field"><span>الصق محتوى ملف النسخة هنا</span>' +
      '<textarea class="qp-textarea qp-mono" id="qpRestoreInput" placeholder="الصق JSON النسخة هنا…">' + esc(UI.previewInput) + '</textarea></label>' +
      '<div class="qp-row"><button type="button" class="qp-btn" data-qp="preview-restore">معاينة قبل الاستعادة</button></div>';
    if (UI.preview) {
      var p = UI.preview;
      h += '<div class="qp-note qp-info"><b>معاينة (لسه مفيش أي تعديل):</b> نسخة بتاريخ ' +
        esc(String(p.createdAt || 'غير معروف').slice(0, 16).replace('T', ' ')) + ' · ' + p.keys.length +
        ' مفتاح هيتكتب (' + p.newKeys + ' جديد، ' + p.changedKeys + ' هيتغير، ' + p.unchangedKeys + ' زي ما هو)' +
        (p.dropped.length ? ' · اتستبعد ' + p.dropped.length + ' مفتاح (جلسة/سر/غير قرار)' : '') + '.</div>' +
        '<div class="qp-tablewrap"><table class="qp-table"><thead><tr><th>المفتاح</th><th>الحجم</th><th>الحالة</th></tr></thead><tbody>' +
        p.keys.map(function (k) {
          return '<tr><td dir="ltr">' + esc(k.key) + '</td><td class="qp-num">' + k.bytes + ' بايت</td><td>' +
            (!k.existsNow ? '<span class="qp-badge qp-ok">جديد</span>' :
              k.willChange ? '<span class="qp-badge qp-warn">هيتغير</span>' : '<span class="qp-badge">زي ما هو</span>') +
            '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        (p.warnings && p.warnings.length
          ? '<div class="qp-note ' + ((p.needsTreasuryConfirm || p.needsAccountConfirm || (p.treasury && p.treasury.potentialRegression)) ? 'qp-warn' : 'qp-info') + '"><b>الخزنة والحساب قبل أي كتابة:</b><ul class="qp-bullets">' +
            p.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') + '</ul></div>'
          : '') +
        '<label class="qp-field"><span>طريقة الاستعادة</span><select class="qp-select" id="qpRestoreMode">' +
        '<option value="merge">دمج — اكتب مفاتيح النسخة بس وسيب الباقي (الأأمن)</option>' +
        '<option value="replace">استبدال كامل — وامسح مفاتيح قرار الحالية غير الموجودة في النسخة</option></select></label>' +
        ((p.treasury && p.treasury.potentialRegression)
          ? '<label class="qp-check"><input type="checkbox" id="qpRestoreTreasuryConfirm"><span>فاهم إن الاسترجاع هيمحو حركات خزنة حالية مش موجودة في النسخة (الأرقام فوق)، وإن لقطة الأمان اللي هتتاخد قبل الكتابة هي طريق الرجوع ليها</span></label>'
          : '') +
        (p.needsAccountConfirm
          ? '<label class="qp-check"><input type="checkbox" id="qpRestoreAccountConfirm"><span>فاهم إن النسخة دي بتاعة حساب مختلف عن حساب الجهاز الحالي، وموافق أخلط بياناتها على الجهاز ده</span></label>'
          : '') +
        '<label class="qp-check"><input type="checkbox" id="qpRestoreConfirm"><span>راجعت المعاينة ومتأكد — استعد دلوقتي (هتتعمل لقطة أمان من الحالة الحالية وتتحقق قراءتها قبل أي كتابة)</span></label>' +
        '<div class="qp-row"><button type="button" class="qp-btn qp-navy" data-qp="do-restore">تنفيذ الاستعادة</button>' +
        '<button type="button" class="qp-btn qp-ghost" data-qp="cancel-preview">إلغاء المعاينة</button></div>';
    }
    h += '</section></div>';
    return h;
  }
  function download(filename, text) {
    try {
      var blob = new Blob([text], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
      return true;
    } catch (e) { return false; }
  }
  /* تنزيل من ذاكرة الشاشة: نص فاضي (لسه متعملش، أو اتصفّر بتبديل حساب)
     = مفيش تنزيل أصلًا، مش ملف فاضي ولا محتوى حساب سابق. */
  function tryDownload(filename, text) {
    if (!text) return false;
    return download(filename, text);
  }
  function rerender() {
    if (typeof document === 'undefined') return;
    var wrap = document.querySelector('.qp-wrap');
    if (wrap && wrap.parentNode) { var tmp = document.createElement('div'); tmp.innerHTML = view(); wrap.replaceWith(tmp.firstChild); bind(); }
  }
  function bind() {
    if (typeof document === 'undefined') return;
    var rootEl = document.querySelector('.qp-wrap');
    if (!rootEl || rootEl.__qpBound) return;
    rootEl.__qpBound = true;
    function val(id) { var el = document.getElementById(id); return el ? el.value : ''; }
    function checked(id) { var el = document.getElementById(id); return !!(el && el.checked); }
    function flash(msg, kind) { UI.flash = msg || ''; UI.flashKind = kind || 'ok'; rerender(); }
    rootEl.addEventListener('click', function (ev) {
      var btn = ev.target.closest ? ev.target.closest('[data-qp]') : null;
      if (!btn) return;
      var act = btn.getAttribute('data-qp'), id = btn.getAttribute('data-id'), r;
      if (act === 'prev-week') { UI.weekStart = addDays(UI.weekStart, -7); rerender(); }
      else if (act === 'next-week') { UI.weekStart = addDays(UI.weekStart, 7); rerender(); }
      else if (act === 'this-week') { UI.weekStart = weekStartOf(todayStr()); rerender(); }
      else if (act === 'add-local') { r = addLocalName(val('qpLocalName')); flash(r.ok ? 'اتضاف ' + r.employee.name + ' كاسم محلي.' : r.msg, r.ok ? 'ok' : 'err'); }
      else if (act === 'del-local') { r = removeLocalName(id); flash(r.ok ? 'اتحذف الاسم المحلي (وردياته القديمة فضلت كسجل).' : r.msg, r.ok ? 'ok' : 'err'); }
      else if (act === 'add-shift') {
        r = addShift({ empId: val('qpShiftEmp'), date: val('qpShiftDate'), start: val('qpShiftStart'),
          end: val('qpShiftEnd'), breakMin: val('qpShiftBreak'), note: val('qpShiftNote') },
          { force: checked('qpShiftForce') });
        if (r.ok) UI.weekStart = weekStartOf(r.shift.date);
        flash(r.ok ? 'اتضافت الوردية (' + r.hours + ' ساعة صافي).' +
          (r.warnings.length ? '\nتنبيهات: ' + r.warnings.map(function (w) { return w.msg; }).join(' ') : '') : r.msg,
          r.ok ? (r.warnings.length ? 'warn' : 'ok') : 'err');
      }
      else if (act === 'del-shift') { r = removeShift(id); flash(r.ok ? 'اتحذفت الوردية.' : r.msg, r.ok ? 'ok' : 'err'); }
      else if (act === 'save-pay') {
        r = setPay(val('qpPayEmp'), { mode: val('qpPayMode'), rate: val('qpPayRate'),
          allowance: val('qpPayAllow'), deduction: val('qpPayDeduct'), daysPerMonth: val('qpPayDays') });
        flash(r.ok ? 'اتحفظ إعداد الأجر التقديري لـ' + r.empName + '.' : r.msg, r.ok ? 'ok' : 'err');
      }
      else if (act === 'enqueue') {
        r = enqueue({ type: val('qpQType'), label: val('qpQLabel'), payload: {} });
        flash(r.ok ? 'اتضافت للقائمة المحلية. ' + DISCLAIMER_QUEUE : r.msg, r.ok ? 'ok' : 'err');
      }
      else if (act === 'retry-q') { r = retryQueueItem(id); flash(r.ok ? r.msg : (r.msg || 'فشلت المحاولة.'), r.ok ? 'ok' : 'warn'); }
      else if (act === 'process-queue') {
        r = processQueue();
        flash(r.ok ? 'اتحاول ' + r.attempted + ' عملية محليًا: ' + r.done + ' خلصت، ' + r.failed + ' فشلت.' : r.msg,
          r.ok ? 'ok' : 'warn');
      }
      else if (act === 'done-q') { r = markQueueDone(id); flash(r.ok ? 'اتعلّمت كمنتهية يدويًا.' : r.msg, r.ok ? 'ok' : 'err'); }
      else if (act === 'del-q') { r = removeQueueItem(id); flash(r.ok ? 'اتحذفت العملية من القائمة.' : r.msg, r.ok ? 'ok' : 'err'); }
      else if (act === 'clear-done') { r = clearDoneQueue(); flash('اتمسح ' + r.removed + ' عملية منتهية.', 'ok'); }
      else if (act === 'export-queue') { r = exportQueue(); UI.queueJson = r.json; flash('اتجهز تصدير القائمة (' + r.count + ' عملية). ' + DISCLAIMER_QUEUE, 'ok'); }
      else if (act === 'download-queue') { if (!UI.queueJson) flash('مفيش تصدير قائمة جاهز للتنزيل — صدّر القائمة الأول.', 'warn'); else if (!tryDownload('qarar-offline-queue.json', UI.queueJson)) flash('التنزيل مش متاح هنا — انسخ النص يدويًا.', 'warn'); }
      else if (act === 'make-backup') {
        r = createBackup(); UI.backupJson = r.json;
        flash('اتعملت نسخة كاملة: ' + r.backup.meta.keys + ' مفتاح، ' + r.bytes + ' بايت. ' + DISCLAIMER_BACKUP, 'warn');
      }
      else if (act === 'download-backup') { if (!UI.backupJson) flash('مفيش نسخة جاهزة للتنزيل — اعمل نسخة كاملة الأول.', 'warn'); else if (!tryDownload('qarar-backup-' + todayStr() + '.json', UI.backupJson)) flash('التنزيل مش متاح هنا — انسخ النص يدويًا.', 'warn'); }
      else if (act === 'export-safety') { r = exportSafety(); UI.safetyJson = r.ok ? r.json : ''; flash(r.ok ? 'دي نسخة الأمان من قبل آخر استعادة — تقدر تستعيد منها بنفس خطوات المعاينة.' : r.msg, r.ok ? 'warn' : 'err'); }
      else if (act === 'preview-restore') {
        UI.previewInput = val('qpRestoreInput');
        r = previewRestore(UI.previewInput);
        UI.preview = r.ok ? r : null;
        flash(r.ok ? 'دي معاينة بس — لسه مفيش أي تعديل. راجع الجدول وبعدين أكّد.' : r.msg, r.ok ? 'ok' : 'err');
      }
      else if (act === 'cancel-preview') { UI.preview = null; UI.previewInput = ''; flash('اتلغت المعاينة — مفيش حاجة اتغيرت.', 'ok'); }
      else if (act === 'do-restore') {
        if (!checked('qpRestoreConfirm')) { flash('علّم على تأكيد المراجعة الأول — مفيش استعادة من غير تأكيد صريح.', 'err'); return; }
        r = restoreBackup(UI.previewInput, { confirm: true, mode: val('qpRestoreMode'),
          confirmTreasuryRegression: checked('qpRestoreTreasuryConfirm'),
          allowDifferentAccount: checked('qpRestoreAccountConfirm') });
        if (r.ok) { UI.preview = null; UI.previewInput = ''; UI.backupJson = ''; }
        flash(r.msg, r.ok ? 'ok' : 'err');
      }
    });
  }
  function mount(el) {
    if (!el || typeof document === 'undefined') return { ok: false, msg: 'مفيش عنصر للعرض.' };
    el.innerHTML = view(); bind();
    return { ok: true };
  }
  function register() {
    try {
      if (root && root.QShell && typeof root.QShell.registerScreen === 'function') {
        root.QShell.registerScreen('power-admin', {
          label: 'ورديات ونسخ', group: 'أدوات', icon: 'team',
          render: function () { setTimeout(bind, 0); return view(); }
        });
        return true;
      }
    } catch (e) {}
    return false;
  }

  /* ---------- تبديل حساب: تصفير ذاكرة الشاشة فورًا ----------
     المستمع بيتسجّل عند تحميل الملف نفسه (مش عند فتح الشاشة)، لأن الملف
     بيتحمّل كسولًا: لو اتحمّل قبل التبديل لازم يلقط الحدث، ولو اتحمّل أول
     مرة بعد التبديل فالذاكرة بتبدأ فاضية أصلًا والمستمع جاهز للتبديل الجاي.
     بيتصفّر: النسخة الكاملة، تصدير القائمة، نسخة الأمان، المعاينة ومدخلها
     (مسودة لصق)، الفلاش (قد يحمل أسماء/أعداد من الحساب السابق)، أسبوع
     العرض، ومعالج القائمة المسجّل (قد يكون مقفولًا على سياق الحساب السابق؛
     إعادة تسجيله مسؤولية الكود المسجِّل، وبدونه إعادة المحاولة بترفض بصراحة).
     التخزين نفسه مش بيتمس: تبديله مسؤولية طبقة الحساب اللي بتطلق الحدث. */
  function resetAccountMemory() {
    UI.weekStart = null; UI.flash = ''; UI.flashKind = 'ok';
    UI.backupJson = ''; UI.queueJson = ''; UI.safetyJson = '';
    UI.preview = null; UI.previewInput = '';
    queueHandler = null;
    if (typeof document !== 'undefined') {
      /* الشاشة ممكن تكون مفتوحة وقت التبديل وفيها محتوى الحساب السابق
         معروضًا فعلًا (textarea نسخة/مسودة لصق لم تُرسل بعد): امسحها
         فورًا قبل أي إعادة رسم. */
      try {
        ['qpBackupJson', 'qpQueueJson', 'qpSafetyJson', 'qpRestoreInput'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el) el.value = '';
        });
      } catch (e) {}
      /* إعادة رسم من حالة الحساب الحالي الفارغة الذاكرة؛ ولو فشل الرسم
         لأي سبب، فرّغ الشاشة بدل ما يفضل محتوى الحساب السابق معروضًا
         (جدول معاينة/فلاش/مسودات فورم) تحت الحساب الجديد. */
      try { rerender(); }
      catch (e) {
        try { var w = document.querySelector('.qp-wrap'); if (w) w.innerHTML = ''; } catch (e2) {}
      }
    }
    return { ok: true };
  }
  try {
    if (root && typeof root.addEventListener === 'function') {
      root.addEventListener('qarar:account', resetAccountMemory);
    }
  } catch (e) {}

  var QPowerAdmin = {
    FEATURES: FEATURES,
    DISCLAIMERS: { pay: DISCLAIMER_PAY, queue: DISCLAIMER_QUEUE, backup: DISCLAIMER_BACKUP },
    /* موظفون وورديات */
    employees: employees, addLocalName: addLocalName, removeLocalName: removeLocalName,
    addShift: addShift, removeShift: removeShift, listShifts: listShifts,
    weekView: weekView, weekStartOf: weekStartOf, analyzeShifts: analyzeShifts, hoursFor: hoursFor,
    /* رواتب تقديرية */
    PAY_MODES: PAY_MODES, setPay: setPay, getPay: getPay, estimatePay: estimatePay,
    /* قائمة انتظار أوفلاين */
    enqueue: enqueue, listQueue: listQueue, queueStats: queueStats,
    retryQueueItem: retryQueueItem, processQueue: processQueue,
    registerQueueHandler: registerQueueHandler, markQueueDone: markQueueDone,
    removeQueueItem: removeQueueItem, clearDoneQueue: clearDoneQueue, exportQueue: exportQueue,
    /* نسخ واستعادة */
    createBackup: createBackup, previewRestore: previewRestore, restoreBackup: restoreBackup,
    lastSafety: lastSafety, exportSafety: exportSafety,
    /* شاشة + اختبار */
    view: view, mount: mount, register: register,
    _setStorage: _setStorage, _reset: _reset, _checksum: checksum,
    _ui: UI, _resetAccountMemory: resetAccountMemory, _tryDownload: tryDownload,
    _keys: { state: KEY, safety: SAFETY_KEY, safetyPrev: SAFETY_PREV_KEY, cashbox: CASHBOX_KEY }
  };

  root.QPowerAdmin = QPowerAdmin;
  if (typeof module !== 'undefined' && module.exports) module.exports = QPowerAdmin;
  register();
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
