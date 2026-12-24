/* QARAR — الحضور والتبريد (QPowerOps) — محلي بالكامل، بدون نشر/إرسال.
   1) ورديات مجدولة + clock in/out + تأخير/غياب محسوب من الجدول والحضور.
   2) اكتشاف غياب متخصص تلقائيًا واقتراح تفعيل تغطية — الاقتراح بس،
      والتفعيل لا يحصل إلا بتأكيد صريح (confirmCoverage) وبصلاحية approve،
      وبيمر على QSpecialty.activateCoverage إن وُجد.
   3) حرارة ثلاجات/معدات: مواعيد فحص مجدولة، نطاقات، تنبيه خروج عن النطاق،
      وقفل دفعات محلي مرتبط بدفعات QD (item.batches) إن وُجدت، وإفراجه
      بصلاحية qc_release أو المالك فقط. منع البيع/الصرف/التحويل فعليًا
      بيفرضه js__batch-guard.js (QBatchGuard) في مسارات الخصم المركزية
      (QRetail.sell/QItems.adjust وQStock وصيدلية وتسويات المخزون) —
      لازم يتحمّل قبل js__retail.js في index.html.
   الصلاحيات مفروضة في الـAPI وفي الشاشة (أزرار معطّلة + سبب)، والمالك
   (من غير جلسة موظف في QStaff) بيعدّي — الفرض الخادمي محتاج backend.
   العقد: window.QPowerOps في المتصفح، module.exports في Node، _setStorage للاختبار. */
(function (root) {
  'use strict';
  var KEY = 'qarar.powerops.v1';
  var SPECIALTY_PERMS = ['dispense', 'qc_release', 'recipe_edit', 'credit_approve',
    'coldchain', 'repair_close', 'price_change', 'refund_approve'];
  var EQUIP_PRESETS = {
    fridge:  { t: 'ثلاجة',        minC: 2,   maxC: 8 },
    chiller: { t: 'مبرد عرض',     minC: 0,   maxC: 5 },
    freezer: { t: 'فريزر',        minC: -25, maxC: -18 },
    oven:    { t: 'فرن/سخّان',    minC: 60,  maxC: 90 },
    other:   { t: 'معدة أخرى',    minC: 2,   maxC: 8 }
  };

  /* ميزات مميزة منفذة فعلًا في الوحدة دي (مش عدّ بنود فرعية) */
  var FEATURES = [
    { title: 'جدولة ورديات وحضور clock in/out مع حساب تأخير وغياب وساعات عمل', status: 'شغالة محليًا', screen: 'power-ops' },
    { title: 'اكتشاف غياب المتخصص تلقائيًا من الجدول والحضور واقتراح تغطية لا تُفعَّل إلا بتأكيد بشري بصلاحية اعتماد', status: 'شغالة محليًا', screen: 'power-ops' },
    { title: 'سجل حرارة ثلاجات/معدات بمواعيد فحص مجدولة ونطاقات وتنبيه فحص فائت وخروج عن النطاق (إدخال يدوي، لا حساسات)', status: 'شغالة محليًا', screen: 'power-ops' },
    { title: 'قفل دفعات عند تجاوز الحرارة أو يدويًا بقرار QC يمنع فعليًا بيع/صرف/تحويل الكمية المقفولة في مسارات الخصم المركزية (QBatchGuard) وإفراجه بصلاحية qc_release أو المالك فقط', status: 'شغالة محليًا', screen: 'power-ops' },
    { title: 'صلاحيات تخصصية أصلية في QStaff (8) وأدوار مقترحة مفروضة في الشاشة والـAPI (الفرض الخادمي محتاج backend)', status: 'شغالة محليًا', screen: 'power-ops' }
  ];

  /* ---------- تخزين ---------- */
  var storageOverride = null, mem = {};
  function storage() {
    if (storageOverride) return storageOverride;
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) {}
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; }
    };
  }
  function _setStorage(shim) {
    if (shim === null || shim === undefined) { storageOverride = null; return { ok: true }; }
    if (!shim || typeof shim.getItem !== 'function' || typeof shim.setItem !== 'function' ||
        typeof shim.removeItem !== 'function') {
      return { ok: false, msg: 'التخزين البديل لازم يكون فيه getItem/setItem/removeItem' };
    }
    storageOverride = shim;
    return { ok: true };
  }
  function _reset() { try { storage().removeItem(KEY); } catch (e) {} return { ok: true }; }
  function blank() {
    return { v: 1, shifts: [], punches: [], equipment: [], readings: [],
      batchLocks: [], suggestions: [], coverageLog: [], audit: [],
      settings: { graceMin: 10, absentAfterMin: 30, checkWindowMin: 90 } };
  }
  function load() {
    try {
      var s = JSON.parse(storage().getItem(KEY) || 'null');
      var b = blank();
      if (!s || typeof s !== 'object') return b;
      Object.keys(b).forEach(function (k) { if (s[k] !== undefined) b[k] = s[k]; });
      ['shifts', 'punches', 'equipment', 'readings', 'batchLocks', 'suggestions', 'coverageLog', 'audit']
        .forEach(function (k) { if (!Array.isArray(b[k])) b[k] = []; });
      b.settings = Object.assign(blank().settings, b.settings || {});
      return b;
    } catch (e) { return blank(); }
  }
  function save(s) {
    try { storage().setItem(KEY, JSON.stringify(s)); return true; } catch (e) { return false; }
  }

  /* ---------- أدوات ---------- */
  function err(msg) { return { ok: false, msg: msg }; }
  function str(v) { return v == null ? '' : String(v).trim(); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid(p) {
    return p + '-' + Date.now().toString(36).toUpperCase() + '-' +
      Math.floor(Math.random() * 1679616).toString(36).toUpperCase();
  }
  function nowOf(opts) {
    var n = opts && opts.now;
    if (n == null) return new Date();
    var d = n instanceof Date ? n : new Date(n);
    return isNaN(d) ? new Date() : d;
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function timeKey(d) { return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function validDate(s) { return /^\d{4}-\d{2}-\d{2}$/.test(str(s)); }
  function validTime(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(str(s)); }
  function atDateTime(date, time, plusDays) {
    var d = date.split('-'), t = time.split(':');
    return new Date(+d[0], +d[1] - 1, +d[2] + (plusDays || 0), +t[0], +t[1], 0, 0);
  }
  function shiftStart(sh) { return atDateTime(sh.date, sh.start); }
  function shiftEnd(sh) { /* وردية ليلية: النهاية قبل البداية = تاني يوم */
    return atDateTime(sh.date, sh.end, sh.end <= sh.start ? 1 : 0);
  }
  function minsBetween(a, b) { return Math.round((b - a) / 60000); }
  function audit(s, actor, action, detail) {
    s.audit.push({ id: uid('AUD'), at: new Date().toISOString(), actor: actor || 'owner',
      action: action, detail: detail || '' });
    if (s.audit.length > 300) s.audit = s.audit.slice(-300);
  }
  function notifyOwner(opts, title, body) {
    if (opts && opts.notify === false) return;
    try {
      var st = (opts && opts.staff) || root.QStaff;
      if (st && st.notify) st.notify('owner', { title: title, body: body, kind: 'power-ops' });
    } catch (e) {}
  }
  function employees(opts) {
    if (opts && Array.isArray(opts.employees)) return opts.employees;
    try {
      var st = (opts && opts.staff) || root.QStaff;
      return st && st.listEmployees ? arr(st.listEmployees()) : [];
    } catch (e) { return []; }
  }
  function empName(opts, empId, fallback) {
    var e = employees(opts).filter(function (x) { return String(x.id) === String(empId); })[0];
    return (e && e.name) || fallback || str(empId);
  }

  /* ---------- الصلاحيات ---------- */
  function actor(opts) {
    if (opts && opts.actor) {
      var a = opts.actor;
      return { id: a.id || (a.owner ? 'owner' : ''), name: a.name || (a.owner ? 'المالك' : ''),
        role: a.role || (a.owner ? 'owner' : ''), perms: arr(a.perms), owner: !!a.owner };
    }
    try {
      var st = (opts && opts.staff) || root.QStaff;
      var s = st && st.session ? st.session() : null;
      if (s) return { id: s.empId || s.id, name: s.name, role: s.role, perms: arr(s.perms), owner: false };
    } catch (e) {}
    return { id: 'owner', name: 'المالك', role: 'owner', perms: [], owner: true };
  }
  /* كل إجراء وصلاحياته البديلة (أي واحدة تكفي) — المالك دايمًا يعدّي */
  var ACTION_PERMS = {
    view: ['view'],
    clock_self: ['view'],
    clock_others: ['staff', 'approve'],
    schedule: ['staff', 'approve'],
    coverage_confirm: ['approve'],
    temp_record: ['coldchain', 'stock'],
    equipment_manage: ['coldchain', 'settings'],
    batch_lock: ['coldchain', 'qc_release'],
    batch_release: ['qc_release']
  };
  function can(action, opts) {
    var a = actor(opts);
    if (a.owner) return { ok: true, actor: a };
    var need = ACTION_PERMS[action] || [action];
    var has = need.some(function (p) { return a.perms.indexOf(p) >= 0; });
    if (has) return { ok: true, actor: a };
    var label = need.join(' / ');
    try {
      if (root.QStaff && root.QStaff.permLabel) label = need.map(root.QStaff.permLabel).join(' / ');
    } catch (e) {}
    return { ok: false, actor: a, msg: 'مش مسموح: الإجراء ده محتاج صلاحية «' + label + '» — اطلبها من المالك' };
  }

  /* ---------- الورديات والحضور ---------- */
  function isSpecialistShift(sh, opts) {
    if (sh.specialist === true) return true;
    if (sh.specialistPerm && SPECIALTY_PERMS.indexOf(sh.specialistPerm) >= 0) return true;
    var e = employees(opts).filter(function (x) { return String(x.id) === String(sh.empId); })[0];
    if (e && arr(e.perms).some(function (p) { return SPECIALTY_PERMS.indexOf(p) >= 0; })) return true;
    return false;
  }
  function specialistPermOf(sh, opts) {
    if (sh.specialistPerm) return sh.specialistPerm;
    var e = employees(opts).filter(function (x) { return String(x.id) === String(sh.empId); })[0];
    if (e) {
      var p = arr(e.perms).filter(function (x) { return SPECIALTY_PERMS.indexOf(x) >= 0; })[0];
      if (p) return p;
    }
    return '';
  }
  function addShift(input, opts) {
    opts = opts || {}; input = input || {};
    var gate = can('schedule', opts); if (!gate.ok) return gate;
    var empId = str(input.empId);
    if (!empId) return err('اختار الموظف الأول');
    var date = str(input.date) || dateKey(nowOf(opts));
    if (!validDate(date)) return err('تاريخ الوردية لازم يكون YYYY-MM-DD');
    if (!validTime(input.start) || !validTime(input.end)) return err('وقت بداية ونهاية الوردية لازم يكون HH:MM');
    if (input.start === input.end) return err('نهاية الوردية ماينفعش تساوي بدايتها');
    var specPerm = str(input.specialistPerm);
    if (specPerm && SPECIALTY_PERMS.indexOf(specPerm) < 0) return err('صلاحية التخصص دي مش معروفة');
    var s = load();
    var cand = { date: date, start: input.start, end: input.end };
    var overlap = s.shifts.some(function (sh) {
      return sh.empId === empId && sh.date === date &&
        shiftStart(cand) < shiftEnd(sh) && shiftStart(sh) < shiftEnd(cand);
    });
    if (overlap) return err('الموظف عنده وردية متداخلة في نفس اليوم');
    var at = new Date().toISOString();
    var sh = {
      id: uid('SHF'), empId: empId, empName: str(input.empName) || empName(opts, empId),
      date: date, start: input.start, end: input.end,
      role: str(input.role), branch: str(input.branch), note: str(input.note),
      specialist: input.specialist === true || !!specPerm, specialistPerm: specPerm,
      createdAt: at, updatedAt: at
    };
    if (!sh.specialistPerm) sh.specialistPerm = specialistPermOf(sh, opts);
    if (sh.specialistPerm) sh.specialist = true;
    s.shifts.push(sh);
    audit(s, gate.actor.id, 'shift.add', sh.empName + ' ' + date + ' ' + sh.start + '–' + sh.end);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, shift: clone(sh) };
  }
  function removeShift(id, opts) {
    opts = opts || {};
    var gate = can('schedule', opts); if (!gate.ok) return gate;
    var s = load(), sh = s.shifts.filter(function (x) { return x.id === id; })[0];
    if (!sh) return err('الوردية دي مش موجودة');
    s.shifts = s.shifts.filter(function (x) { return x.id !== id; });
    audit(s, gate.actor.id, 'shift.remove', sh.empName + ' ' + sh.date + ' ' + sh.start);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true };
  }
  function listShifts(filter) {
    filter = filter || {};
    return load().shifts.filter(function (sh) {
      if (filter.date && sh.date !== filter.date) return false;
      if (filter.empId && sh.empId !== filter.empId) return false;
      return true;
    }).sort(function (a, b) {
      return (a.date + a.start).localeCompare(b.date + b.start);
    }).map(clone);
  }
  function openPunch(s, empId) {
    return s.punches.filter(function (p) { return p.empId === empId && !p.outAt; })[0] || null;
  }
  function clockGate(empId, opts) {
    var a = actor(opts);
    if (a.owner || String(a.id) === String(empId)) return can('clock_self', opts);
    return can('clock_others', opts);
  }
  function clockIn(empId, opts) {
    opts = opts || {}; empId = str(empId);
    if (!empId) return err('حدّد الموظف الأول');
    var gate = clockGate(empId, opts); if (!gate.ok) return gate;
    var s = load(), now = nowOf(opts), today = dateKey(now);
    if (openPunch(s, empId)) return err('الموظف ده مسجّل دخول أصلًا ولسه ماخرجش');
    var sh = null;
    if (opts.shiftId) sh = s.shifts.filter(function (x) { return x.id === opts.shiftId; })[0] || null;
    if (!sh) {
      sh = s.shifts.filter(function (x) { return x.empId === empId && x.date === today; })
        .sort(function (a, b) {
          return Math.abs(shiftStart(a) - now) - Math.abs(shiftStart(b) - now);
        })[0] || null;
    }
    var lateMin = sh ? Math.max(0, minsBetween(shiftStart(sh), now)) : 0;
    var grace = opts.graceMin != null ? opts.graceMin : s.settings.graceMin;
    var punch = {
      id: uid('PUN'), empId: empId, empName: empName(opts, empId, sh && sh.empName),
      date: sh ? sh.date : today, shiftId: sh ? sh.id : '',
      inAt: now.toISOString(), outAt: null,
      lateMin: lateMin, late: !!(sh && lateMin > grace)
    };
    s.punches.push(punch);
    audit(s, gate.actor.id, 'clock.in', punch.empName + (punch.late ? ' متأخر ' + lateMin + ' دقيقة' : ' في ميعاده'));
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, punch: clone(punch), late: punch.late, lateMin: lateMin,
      msg: punch.late ? 'اتسجل الدخول — متأخر ' + lateMin + ' دقيقة عن الوردية' : 'اتسجل الدخول في الميعاد' };
  }
  function clockOut(empId, opts) {
    opts = opts || {}; empId = str(empId);
    if (!empId) return err('حدّد الموظف الأول');
    var gate = clockGate(empId, opts); if (!gate.ok) return gate;
    var s = load(), now = nowOf(opts);
    var punch = openPunch(s, empId);
    if (!punch) return err('مفيش دخول مفتوح للموظف ده عشان يتقفل');
    if (now < new Date(punch.inAt)) return err('وقت الخروج قبل وقت الدخول — راجع الساعة');
    punch.outAt = now.toISOString();
    punch.workedMin = minsBetween(new Date(punch.inAt), now);
    var sh = s.shifts.filter(function (x) { return x.id === punch.shiftId; })[0];
    punch.earlyLeaveMin = sh ? Math.max(0, minsBetween(now, shiftEnd(sh))) : 0;
    audit(s, gate.actor.id, 'clock.out', punch.empName + ' اشتغل ' + punch.workedMin + ' دقيقة');
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, punch: clone(punch), workedMin: punch.workedMin,
      msg: 'اتسجل الخروج — ساعات العمل ' + Math.floor(punch.workedMin / 60) + ':' + pad(punch.workedMin % 60) };
  }
  function attendanceReport(date, opts) {
    opts = opts || {};
    var s = load(), now = nowOf(opts);
    date = validDate(date) ? date : dateKey(now);
    var grace = opts.graceMin != null ? opts.graceMin : s.settings.graceMin;
    var absentAfter = opts.absentAfterMin != null ? opts.absentAfterMin : s.settings.absentAfterMin;
    var rows = s.shifts.filter(function (sh) { return sh.date === date; }).map(function (sh) {
      var punch = s.punches.filter(function (p) {
        return p.shiftId === sh.id || (p.empId === sh.empId && p.date === date);
      })[0] || null;
      var status, lateMin = 0, workedMin = null;
      if (punch) {
        lateMin = punch.lateMin || 0;
        if (punch.outAt) { status = 'completed'; workedMin = punch.workedMin; }
        else status = lateMin > grace ? 'late' : 'present';
      } else if (now.getTime() > shiftStart(sh).getTime() + absentAfter * 60000) status = 'absent';
      else status = 'pending';
      return { shift: clone(sh), punch: punch ? clone(punch) : null, status: status,
        lateMin: lateMin, workedMin: workedMin,
        specialist: isSpecialistShift(sh, opts), specialistPerm: specialistPermOf(sh, opts) };
    });
    /* حضور من غير وردية مجدولة يظهر برضه، مش بيختفي */
    var covered = {};
    rows.forEach(function (r) { if (r.punch) covered[r.punch.id] = 1; });
    s.punches.filter(function (p) { return p.date === date && !covered[p.id]; }).forEach(function (p) {
      rows.push({ shift: null, punch: clone(p), status: p.outAt ? 'completed' : 'present',
        lateMin: p.lateMin || 0, workedMin: p.outAt ? p.workedMin : null,
        specialist: false, specialistPerm: '' });
    });
    var summary = { total: rows.length, present: 0, late: 0, absent: 0, pending: 0, completed: 0 };
    rows.forEach(function (r) { summary[r.status] = (summary[r.status] || 0) + 1; });
    return { date: date, rows: rows, summary: summary };
  }

  /* ---------- اكتشاف غياب المتخصص + اقتراح تغطية (بدون تفعيل تلقائي) ---------- */
  function detectAbsences(opts) {
    opts = opts || {};
    var s = load(), now = nowOf(opts);
    var date = validDate(opts.date) ? opts.date : dateKey(now);
    var rep = attendanceReport(date, opts);
    /* لو متخصص تاني بنفس الصلاحية حاضر فعلًا، مفيش غياب يستاهل تغطية */
    var presentPerms = {};
    rep.rows.forEach(function (r) {
      if (!r.punch || r.status === 'absent') return;
      var e = employees(opts).filter(function (x) {
        return String(x.id) === String(r.punch.empId);
      })[0];
      arr(e && e.perms).forEach(function (p) { presentPerms[p] = r.punch.empId; });
      if (r.specialistPerm) presentPerms[r.specialistPerm] = r.punch.empId;
    });
    var created = [];
    rep.rows.forEach(function (r) {
      if (!r.shift || r.status !== 'absent' || !r.specialist) return;
      if (r.specialistPerm && presentPerms[r.specialistPerm] &&
          String(presentPerms[r.specialistPerm]) !== String(r.shift.empId)) return;
      var exists = s.suggestions.some(function (x) { return x.shiftId === r.shift.id; });
      if (exists) return; /* لا تكرار، ولا إحياء لاقتراح اترفض/اتأكد */
      var sug = {
        id: uid('SUG'), shiftId: r.shift.id, empId: r.shift.empId,
        empName: r.shift.empName, date: date,
        shiftLabel: r.shift.start + '–' + r.shift.end,
        specialistPerm: r.specialistPerm, status: 'suggested',
        requiresConfirmation: true, autoActivated: false,
        reason: 'المتخصص ' + r.shift.empName + ' عنده وردية ' + r.shift.start +
          ' ولسه مفيش حضور بعد ' + (opts.absentAfterMin != null ? opts.absentAfterMin : s.settings.absentAfterMin) +
          ' دقيقة من بدايتها، ومفيش بديل حاضر بنفس الصلاحية.',
        createdAt: now.toISOString(), confirmedAt: null, confirmedBy: ''
      };
      s.suggestions.push(sug);
      created.push(clone(sug));
      audit(s, 'system', 'coverage.suggest', sug.reason);
      notifyOwner(opts, 'غياب متخصص محتمل', sug.reason + ' الاقتراح مستني تأكيدك — مفيش تغطية اتفعّلت تلقائيًا.');
    });
    if (created.length && !save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    var pending = s.suggestions.filter(function (x) {
      return x.status === 'suggested' && (!opts.date || x.date === date);
    }).map(clone);
    return { ok: true, date: date, created: created.length, suggestions: pending,
      autoActivated: false,
      msg: created.length ? 'اتكشف غياب متخصص واتعمل اقتراح تغطية — مستني تأكيدك، مفيش حاجة اتفعّلت لوحدها'
        : 'مفيش غياب متخصص جديد يستاهل اقتراح تغطية' };
  }
  function listSuggestions(filter) {
    filter = filter || {};
    return load().suggestions.filter(function (x) {
      if (filter.status && x.status !== filter.status) return false;
      if (filter.date && x.date !== filter.date) return false;
      return true;
    }).map(clone);
  }
  function confirmCoverage(suggestionId, opts) {
    opts = opts || {};
    var gate = can('coverage_confirm', opts); if (!gate.ok) return gate;
    var s = load();
    var sug = s.suggestions.filter(function (x) { return x.id === suggestionId; })[0];
    if (!sug) return err('الاقتراح ده مش موجود');
    if (sug.status !== 'suggested') return err('الاقتراح ده اتحسم قبل كده (' + sug.status + ')');
    /* التفعيل الحقيقي بيمر على QSpecialty إن وُجد؛ غير كده تأكيد محلي موثّق بس */
    var activation = null, via = 'local';
    var spec = (opts && opts.specialtyApi) || root.QSpecialty;
    if (spec && spec.activateCoverage && opts.activateSpecialty !== false) {
      try {
        activation = spec.activateCoverage({
          absentId: sug.empId, absentName: sug.empName,
          shift: sug.shiftLabel, specialty: opts.specialty || undefined
        }, opts.specialtyOpts || {});
        if (activation && activation.ok) via = 'QSpecialty';
      } catch (e) { activation = { ok: false, msg: String(e && e.message || e) }; }
    }
    sug.status = 'confirmed';
    sug.confirmedAt = nowOf(opts).toISOString();
    sug.confirmedBy = gate.actor.id;
    sug.activationVia = via;
    var log = { id: uid('COV'), suggestionId: sug.id, empId: sug.empId, empName: sug.empName,
      date: sug.date, at: sug.confirmedAt, by: gate.actor.id, via: via,
      specialtyOk: !!(activation && activation.ok) };
    s.coverageLog.push(log);
    audit(s, gate.actor.id, 'coverage.confirm',
      'تأكيد تغطية لغياب ' + sug.empName + ' عبر ' + via);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, suggestion: clone(sug), coverage: clone(log), activation: activation,
      msg: via === 'QSpecialty'
        ? 'اتأكدت التغطية واتفعّلت في شاشة التخصص بمهامها'
        : 'اتأكدت التغطية محليًا واتوثّقت — وحدة التخصص مش متاحة هنا فمفيش مهام SOP اتعملت' };
  }
  function dismissSuggestion(suggestionId, opts) {
    opts = opts || {};
    var gate = can('coverage_confirm', opts); if (!gate.ok) return gate;
    var s = load();
    var sug = s.suggestions.filter(function (x) { return x.id === suggestionId; })[0];
    if (!sug) return err('الاقتراح ده مش موجود');
    if (sug.status !== 'suggested') return err('الاقتراح ده اتحسم قبل كده (' + sug.status + ')');
    sug.status = 'dismissed';
    sug.confirmedBy = gate.actor.id;
    audit(s, gate.actor.id, 'coverage.dismiss', 'رفض اقتراح تغطية لغياب ' + sug.empName);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, suggestion: clone(sug), msg: 'اترفض الاقتراح ومش هيتكرر لنفس الوردية' };
  }

  /* ---------- سلسلة التبريد ---------- */
  function addEquipment(input, opts) {
    opts = opts || {}; input = input || {};
    var gate = can('equipment_manage', opts); if (!gate.ok) return gate;
    var name = str(input.name);
    if (!name) return err('اكتب اسم الثلاجة/المعدة الأول');
    var kind = EQUIP_PRESETS[input.kind] ? input.kind : 'fridge';
    var preset = EQUIP_PRESETS[kind];
    var minC = input.minC == null || input.minC === '' ? preset.minC : Number(input.minC);
    var maxC = input.maxC == null || input.maxC === '' ? preset.maxC : Number(input.maxC);
    if (!isFinite(minC) || !isFinite(maxC) || minC >= maxC) return err('نطاق الحرارة لازم يكون حد أدنى أصغر من حد أقصى');
    var times = arr(input.checkTimes).map(str).filter(validTime);
    if (!times.length) times = ['08:00', '14:00', '20:00'];
    times = times.filter(function (t, i) { return times.indexOf(t) === i; }).sort();
    var s = load();
    if (s.equipment.some(function (e) { return e.active !== false && e.name === name; })) {
      return err('في معدة بنفس الاسم مسجلة أصلًا');
    }
    var eq = {
      id: uid('EQP'), name: name, kind: kind, minC: minC, maxC: maxC,
      checkTimes: times, branch: str(input.branch), active: true,
      linkedBatches: arr(input.linkedBatches).map(function (b) {
        return { itemId: str(b.itemId), itemName: str(b.itemName), batch: str(b.batch) };
      }).filter(function (b) { return b.batch || b.itemId; }),
      createdAt: new Date().toISOString()
    };
    s.equipment.push(eq);
    audit(s, gate.actor.id, 'equipment.add', name + ' نطاق ' + minC + '–' + maxC + '° فحص ' + times.join('/'));
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, equipment: clone(eq) };
  }
  function listEquipment() {
    return load().equipment.filter(function (e) { return e.active !== false; }).map(clone);
  }
  function deactivateEquipment(id, opts) {
    opts = opts || {};
    var gate = can('equipment_manage', opts); if (!gate.ok) return gate;
    var s = load(), eq = s.equipment.filter(function (e) { return e.id === id; })[0];
    if (!eq) return err('المعدة دي مش موجودة');
    eq.active = false;
    audit(s, gate.actor.id, 'equipment.deactivate', eq.name);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, equipment: clone(eq) };
  }
  function dueChecks(opts) {
    opts = opts || {};
    var s = load(), now = nowOf(opts), date = validDate(opts.date) ? opts.date : dateKey(now);
    var windowMin = opts.checkWindowMin != null ? opts.checkWindowMin : s.settings.checkWindowMin;
    var out = [];
    s.equipment.filter(function (e) { return e.active !== false; }).forEach(function (eq) {
      var times = arr(eq.checkTimes).slice().sort();
      times.forEach(function (slot, i) {
        var slotAt = atDateTime(date, slot);
        var nextAt = i + 1 < times.length ? atDateTime(date, times[i + 1]) : atDateTime(date, '23:59');
        var reading = s.readings.filter(function (r) {
          if (r.equipmentId !== eq.id) return false;
          var at = new Date(r.at);
          return dateKey(at) === date && at >= slotAt && at < nextAt;
        }).sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); })[0] || null;
        var status = reading ? 'done'
          : now > new Date(slotAt.getTime() + windowMin * 60000) ? 'overdue'
          : now >= slotAt ? 'due' : 'upcoming';
        out.push({ equipmentId: eq.id, equipmentName: eq.name, date: date, slot: slot,
          status: status, reading: reading ? clone(reading) : null });
      });
    });
    return out;
  }
  /* دفعات مرتبطة بالمعدة: ربط صريح + اكتشاف من QD (item.equipmentId أو batch.equipmentId/fridgeId) */
  function linkedBatchesFor(eq, opts) {
    var out = arr(eq.linkedBatches).map(function (b) {
      return { itemId: b.itemId || '', itemName: b.itemName || '', batch: b.batch || '', qty: null, source: 'linked' };
    });
    var data = (opts && opts.data) || null;
    if (!data) { try { data = root.QD && root.QD.load ? root.QD.load() : null; } catch (e) {} }
    arr(data && data.items).forEach(function (it) {
      var batches = arr(it.batches || it.lots || it.batchStock);
      if (!batches.length && (it.expiry || it.expiryDate)) {
        batches = [{ id: it.batch || it.lot || 'دفعة رئيسية', qty: it.stock }];
      }
      batches.forEach(function (b) {
        var match = String(b.equipmentId || b.fridgeId || '') === eq.id ||
          String(it.equipmentId || it.fridgeId || '') === eq.id ||
          str(it.storage) === eq.name;
        if (!match) return;
        out.push({ itemId: str(it.id || it.sku), itemName: str(it.name),
          batch: str(b.id || b.lot || b.batch || 'دفعة رئيسية'),
          qty: b.qty != null ? Number(b.qty) : (b.stock != null ? Number(b.stock) : null),
          expiry: b.expiry || b.expiryDate || '', source: 'qd' });
      });
    });
    var seen = {};
    return out.filter(function (b) {
      var k = b.itemId + '|' + b.batch;
      if (seen[k]) return false;
      seen[k] = 1; return true;
    });
  }
  function recordTemp(equipmentId, tempC, opts) {
    opts = opts || {};
    var gate = can('temp_record', opts); if (!gate.ok) return gate;
    var s = load();
    var eq = s.equipment.filter(function (e) { return e.id === equipmentId && e.active !== false; })[0];
    if (!eq) return err('المعدة دي مش موجودة أو معطّلة');
    var t = Number(String(tempC == null ? '' : tempC)
      .replace(/[٠-٩]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); }).replace(',', '.'));
    if (!isFinite(t) || t < -60 || t > 120) return err('اكتب حرارة صحيحة بين -60 و120');
    var now = nowOf(opts);
    var status = t < eq.minC ? 'low' : t > eq.maxC ? 'high' : 'ok';
    var reading = {
      id: uid('TMP'), equipmentId: eq.id, equipmentName: eq.name,
      at: now.toISOString(), date: dateKey(now), time: timeKey(now),
      tempC: t, minC: eq.minC, maxC: eq.maxC, status: status,
      deviation: status === 'ok' ? 0 : Math.round((t < eq.minC ? eq.minC - t : t - eq.maxC) * 10) / 10,
      by: gate.actor.id, byName: gate.actor.name || gate.actor.id, note: str(opts.note)
    };
    s.readings.push(reading);
    if (s.readings.length > 2000) s.readings = s.readings.slice(-2000);
    var locks = [];
    if (status !== 'ok') {
      /* تجاوز النطاق = قفل محلي فوري للدفعات المرتبطة لحد قرار جودة */
      var batches = linkedBatchesFor(eq, opts).concat(arr(opts.batches).map(function (b) {
        return { itemId: str(b.itemId), itemName: str(b.itemName), batch: str(b.batch),
          qty: b.qty != null ? Number(b.qty) : null, source: 'manual' };
      }));
      batches.forEach(function (b) {
        var already = s.batchLocks.some(function (l) {
          return l.status === 'locked' && l.itemId === b.itemId && l.batch === b.batch;
        });
        if (already) return;
        var lock = {
          id: uid('LCK'), itemId: b.itemId, itemName: b.itemName, batch: b.batch,
          qty: b.qty, expiry: b.expiry || '', source: b.source,
          equipmentId: eq.id, equipmentName: eq.name, readingId: reading.id,
          reason: 'حرارة ' + eq.name + ' خرجت عن النطاق: ' + t + '° (المسموح ' + eq.minC + '–' + eq.maxC + '°)',
          status: 'locked', at: now.toISOString(), releasedAt: null, releasedBy: ''
        };
        s.batchLocks.push(lock);
        locks.push(clone(lock));
      });
      audit(s, gate.actor.id, 'temp.alert', reading.reason || (eq.name + ' ' + t + '° خارج ' + eq.minC + '–' + eq.maxC + '°') +
        (locks.length ? ' — اتقفلت ' + locks.length + ' دفعة محليًا' : ''));
      notifyOwner(opts, 'تنبيه حرارة: ' + eq.name,
        'اتسجلت ' + t + '° والمسموح ' + eq.minC + '–' + eq.maxC + '°.' +
        (locks.length ? ' اتقفلت ' + locks.length + ' دفعة محليًا لحد قرار جودة (qc_release).' : ' مفيش دفعات مرتبطة تتقفل.'));
    } else {
      audit(s, gate.actor.id, 'temp.record', eq.name + ' ' + t + '° داخل النطاق');
    }
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, reading: clone(reading), alert: status !== 'ok', locks: locks,
      msg: status === 'ok'
        ? 'اتسجلت حرارة ' + eq.name + ' ' + t + '° — داخل النطاق'
        : 'تنبيه: ' + eq.name + ' ' + t + '° خارج النطاق (' + eq.minC + '–' + eq.maxC + '°)' +
          (locks.length ? ' — اتقفلت ' + locks.length + ' دفعة محليًا لحد إفراج جودة' : ' — مفيش دفعات مرتبطة بالمعدة دي') };
  }
  function listReadings(filter) {
    filter = filter || {};
    return load().readings.filter(function (r) {
      if (filter.equipmentId && r.equipmentId !== filter.equipmentId) return false;
      if (filter.date && r.date !== filter.date) return false;
      if (filter.alertsOnly && r.status === 'ok') return false;
      return true;
    }).slice().sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); }).map(clone);
  }
  function listBatchLocks(filter) {
    filter = filter || {};
    return load().batchLocks.filter(function (l) {
      if (filter.status && l.status !== filter.status) return false;
      if (filter.equipmentId && l.equipmentId !== filter.equipmentId) return false;
      return true;
    }).slice().reverse().map(clone);
  }
  function isBatchLocked(itemId, batch) {
    return load().batchLocks.some(function (l) {
      return l.status === 'locked' &&
        String(l.itemId) === String(itemId == null ? '' : itemId) &&
        String(l.batch) === String(batch == null ? '' : batch);
    });
  }
  /* قفل يدوي بقرار جودة/تبريد (غير قفل الحرارة التلقائي): الكمية لو
     مش متسجلة (qty=null) الحارس بيعتبر رصيد الصنف كله مقفول. */
  function lockBatch(input, opts) {
    opts = opts || {}; input = input || {};
    var gate = can('batch_lock', opts);
    if (!gate.ok) return err(gate.msg + ' (قفل الدفعات محتاج coldchain أو qc_release أو المالك)');
    var itemId = str(input.itemId), itemName = str(input.itemName || input.name);
    var batch = str(input.batch || input.lot);
    if (!itemId && !itemName) return err('حدّد الصنف اللي هتتقفل دفعته (itemId أو اسم)');
    if (!batch) return err('حدّد رقم التشغيلة/الدفعة اللي هتتقفل');
    var reason = str(input.reason);
    if (!reason) return err('اكتب سبب قفل الدفعة — القفل من غير سبب مرفوض');
    var qty = input.qty == null || input.qty === '' ? null : Number(input.qty);
    if (qty != null && (!isFinite(qty) || qty <= 0)) return err('كمية الدفعة المقفولة لازم تكون أكبر من صفر أو تسيبها فاضية لقفل الرصيد كله');
    var s = load();
    var already = s.batchLocks.filter(function (l) {
      return l.status === 'locked' && String(l.batch) === batch &&
        ((itemId && String(l.itemId) === itemId) ||
         (!l.itemId && itemName && String(l.itemName) === itemName));
    })[0];
    if (already) return err('الدفعة دي مقفولة أصلًا من ' + String(already.at || '').slice(0, 10) +
      ' — الإفراج بصلاحية «إفراج جودة (qc_release)» أو المالك بس');
    var lock = {
      id: uid('LCK'), itemId: itemId, itemName: itemName, batch: batch,
      qty: qty, expiry: str(input.expiry), source: 'manual-qc',
      equipmentId: str(input.equipmentId), equipmentName: str(input.equipmentName),
      readingId: '', reason: reason, status: 'locked',
      at: nowOf(opts).toISOString(), lockedBy: gate.actor.id,
      releasedAt: null, releasedBy: ''
    };
    s.batchLocks.push(lock);
    audit(s, gate.actor.id, 'batch.lock',
      'قفل دفعة ' + batch + ' (' + (itemName || itemId) + ')' +
      (qty != null ? ' كمية ' + qty : ' الرصيد كله') + ' — ' + reason);
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    notifyOwner(opts, 'اتقفلت دفعة بقرار جودة: ' + batch,
      (itemName || itemId) + ' — ' + reason +
      '. البيع/الصرف/التحويل للكمية المقفولة ممنوع لحد إفراج qc_release.');
    return { ok: true, lock: clone(lock),
      msg: 'اتقفلت دفعة ' + batch + ' — ممنوع بيع/صرف/تحويل كميتها لحد إفراج جودة (qc_release) أو المالك' };
  }
  function releaseBatchLock(lockId, opts) {
    opts = opts || {};
    var gate = can('batch_release', opts);
    if (!gate.ok) return err('مش مسموح: إفراج الدفعة المقفولة محتاج صلاحية «إفراج جودة (qc_release)» أو المالك بس — ' + gate.msg);
    var s = load();
    var lock = s.batchLocks.filter(function (l) { return l.id === lockId; })[0];
    if (!lock) return err('قفل الدفعة ده مش موجود');
    if (lock.status !== 'locked') return err('الدفعة دي مفرج عنها قبل كده');
    lock.status = 'released';
    lock.releasedAt = nowOf(opts).toISOString();
    lock.releasedBy = gate.actor.id;
    lock.releaseNote = str(opts.note);
    audit(s, gate.actor.id, 'batch.release',
      'إفراج جودة عن دفعة ' + lock.batch + ' (' + (lock.itemName || lock.itemId) + ')');
    if (!save(s)) return err('مش قادر أحفظ — مساحة التخزين مليانة؟');
    return { ok: true, lock: clone(lock), msg: 'اتفرج عن الدفعة بقرار جودة واتوثّق مين ومتى' };
  }
  function summary(opts) {
    opts = opts || {};
    var rep = attendanceReport(opts.date, opts);
    var checks = dueChecks(opts);
    return {
      date: rep.date, attendance: rep.summary,
      pendingSuggestions: listSuggestions({ status: 'suggested' }).length,
      equipment: listEquipment().length,
      checksDue: checks.filter(function (c) { return c.status === 'due'; }).length,
      checksOverdue: checks.filter(function (c) { return c.status === 'overdue'; }).length,
      tempAlertsToday: listReadings({ date: rep.date, alertsOnly: true }).length,
      lockedBatches: listBatchLocks({ status: 'locked' }).length
    };
  }

  /* ---------- الشاشة ---------- */
  var lastMsg = '';
  function isEn() {
    try { return typeof document !== 'undefined' && /^en/i.test(document.documentElement.lang || ''); }
    catch (e) { return false; }
  }
  function T(ar, en) { return isEn() ? en : ar; }
  var STATUS_T = {
    present: ['حاضر', 'Present'], late: ['متأخر', 'Late'], absent: ['غائب', 'Absent'],
    pending: ['لسه ما جاش ميعاد الحكم', 'Pending'], completed: ['خلّص ورديته', 'Completed'],
    done: ['اتسجل', 'Recorded'], due: ['مستحق دلوقتي', 'Due now'],
    overdue: ['فحص فائت', 'Overdue'], upcoming: ['لسه جاي', 'Upcoming'],
    ok: ['داخل النطاق', 'In range'], high: ['أعلى من النطاق', 'Above range'],
    low: ['أقل من النطاق', 'Below range'], locked: ['مقفولة', 'Locked'],
    released: ['مفرج عنها', 'Released'], suggested: ['مستني تأكيد', 'Awaiting confirmation']
  };
  function statusT(k) { var v = STATUS_T[k]; return v ? T(v[0], v[1]) : k; }
  function permOptions(selected) {
    var labels = {};
    try {
      arr(root.QStaff && root.QStaff.SPECIALTY_PERMS).forEach(function (p) { labels[p.k] = p.t; });
    } catch (e) {}
    return '<option value="">' + T('مش متخصص / بدون صلاحية تخصصية', 'Not a specialist') + '</option>' +
      SPECIALTY_PERMS.map(function (k) {
        return '<option value="' + k + '"' + (k === selected ? ' selected' : '') + '>' +
          esc(labels[k] || k) + ' (' + k + ')</option>';
      }).join('');
  }
  function view() {
    var en = isEn();
    var a = actor({});
    var today = dateKey(new Date());
    var rep = attendanceReport(today, {});
    var checks = dueChecks({});
    var equip = listEquipment();
    var locks = listBatchLocks({ status: 'locked' });
    var suggestions = listSuggestions({ status: 'suggested' });
    var emps = employees({});
    var sum = summary({});
    function dis(action) {
      var g = can(action, {});
      return g.ok ? '' : ' disabled title="' + esc(g.msg) + '"';
    }
    var css = '<style>' +
      '.po-root{background:#FFF8EE;color:#12233F;font-family:system-ui,-apple-system,"Segoe UI",Tahoma,Arial,sans-serif;' +
      'border:1px solid #ead9c2;border-radius:16px;padding:16px;box-sizing:border-box}' +
      '.po-root *{box-sizing:border-box}.po-root h1{font-size:22px;margin:0 0 4px;color:#12233F}' +
      '.po-root h2{font-size:17px;margin:0 0 10px;color:#12233F}' +
      '.po-sub{color:#5b6b82;font-size:13px;line-height:1.8;margin-bottom:12px}' +
      '.po-card{background:#fff;border:1px solid #ead9c2;border-radius:14px;padding:14px;margin-bottom:14px}' +
      '.po-chips{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:14px}' +
      '.po-chip{background:#12233F;color:#FFF8EE;border-radius:999px;padding:7px 12px;font-size:13px}' +
      '.po-chip b{color:#ffb59d}.po-chip.alert{background:#e4572e;color:#fff}.po-chip.alert b{color:#fff}' +
      '.po-row{display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin-bottom:10px}' +
      '.po-field{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#5b6b82;flex:1 1 130px}' +
      '.po-field input,.po-field select{min-height:44px;border:1px solid #d8c6ab;border-radius:10px;' +
      'padding:8px 10px;font-size:15px;background:#FFF8EE;color:#12233F;width:100%}' +
      '.po-btn{min-height:44px;border:0;border-radius:10px;padding:10px 16px;font-size:15px;cursor:pointer;' +
      'background:#12233F;color:#FFF8EE;font-family:inherit}' +
      '.po-btn.coral{background:#e4572e;color:#fff}.po-btn.ghost{background:#fff;color:#12233F;border:1px solid #12233F}' +
      '.po-btn:disabled{opacity:.45;cursor:not-allowed}' +
      '.po-item{border-top:1px solid #f0e2cd;padding:10px 0;display:flex;flex-wrap:wrap;gap:8px;align-items:center}' +
      '.po-item:first-of-type{border-top:0}.po-grow{flex:1 1 200px;line-height:1.7;font-size:14px}' +
      '.po-tag{border-radius:999px;padding:3px 10px;font-size:12px;background:#e8f3e8;color:#1d5c2e}' +
      '.po-tag.bad{background:#fde3da;color:#9c2b0e}.po-tag.warn{background:#fff0d6;color:#7a4d00}' +
      '.po-msg{background:#12233F;color:#FFF8EE;border-radius:10px;padding:10px 14px;margin-bottom:14px;font-size:14px;line-height:1.8}' +
      '.po-empty{color:#5b6b82;font-size:14px;line-height:1.8}' +
      '@media(max-width:640px){.po-btn{flex:1 1 auto}.po-field{flex:1 1 45%}}' +
      '</style>';
    var h = css + '<div class="po-root" dir="' + (en ? 'ltr' : 'rtl') + '">' +
      '<h1>' + T('الحضور والتبريد', 'Attendance & Cold Chain') + '</h1>' +
      '<div class="po-sub">' + T(
        'ورديات وحضور فعلي، اكتشاف غياب المتخصص واقتراح تغطية بتأكيدك بس (مفيش تفعيل تلقائي)، وحرارة ثلاجات بنطاقات وقفل دفعات محلي. إدخال الحرارة يدوي — مفيش حساسات مربوطة. أنت داخل كـ: ',
        'Shifts and real attendance, specialist-absence detection with coverage only on your confirmation (never automatic), and fridge temperatures with ranges and local batch locks. Temperature entry is manual — no sensors connected. Signed in as: ') +
      '<b>' + esc(a.owner ? T('المالك', 'Owner') : (a.name || a.id)) + '</b></div>' +
      (lastMsg ? '<div class="po-msg" role="status">' + esc(lastMsg) + '</div>' : '') +
      '<div class="po-chips">' +
      '<span class="po-chip">' + T('حاضر', 'Present') + ' <b>' + (sum.attendance.present + sum.attendance.completed) + '</b></span>' +
      '<span class="po-chip">' + T('متأخر', 'Late') + ' <b>' + sum.attendance.late + '</b></span>' +
      '<span class="po-chip' + (sum.attendance.absent ? ' alert' : '') + '">' + T('غائب', 'Absent') + ' <b>' + sum.attendance.absent + '</b></span>' +
      '<span class="po-chip' + (sum.pendingSuggestions ? ' alert' : '') + '">' + T('اقتراحات تغطية', 'Coverage suggestions') + ' <b>' + sum.pendingSuggestions + '</b></span>' +
      '<span class="po-chip' + (sum.checksOverdue ? ' alert' : '') + '">' + T('فحوصات حرارة فائتة', 'Overdue temp checks') + ' <b>' + sum.checksOverdue + '</b></span>' +
      '<span class="po-chip' + (sum.lockedBatches ? ' alert' : '') + '">' + T('دفعات مقفولة', 'Locked batches') + ' <b>' + sum.lockedBatches + '</b></span>' +
      '</div>';

    /* الورديات والحضور */
    h += '<section class="po-card"><h2>' + T('الورديات والحضور — النهارده', 'Shifts & Attendance — Today') + '</h2>';
    if (emps.length) {
      h += '<div class="po-row">' +
        '<label class="po-field">' + T('الموظف', 'Employee') + '<select id="poEmp">' +
        emps.filter(function (e) { return e.status !== 'disabled'; }).map(function (e) {
          return '<option value="' + esc(e.id) + '">' + esc(e.name) + '</option>';
        }).join('') + '</select></label>' +
        '<label class="po-field">' + T('التاريخ', 'Date') + '<input id="poDate" type="date" value="' + today + '"></label>' +
        '<label class="po-field">' + T('من', 'From') + '<input id="poStart" type="time" value="09:00"></label>' +
        '<label class="po-field">' + T('لحد', 'To') + '<input id="poEnd" type="time" value="17:00"></label>' +
        '<label class="po-field">' + T('تخصص الوردية', 'Shift specialty') + '<select id="poSpec">' + permOptions('') + '</select></label>' +
        '<button type="button" class="po-btn" data-po-act="add-shift"' + dis('schedule') + '>' +
        T('ضيف وردية', 'Add shift') + '</button></div>';
    } else {
      h += '<div class="po-empty">' + T(
        'مفيش موظفين مسجلين في QStaff لسه — اعمل موظفين من شاشة الموظفين الأول وبعدين جدوّل وردياتهم هنا.',
        'No employees in QStaff yet — create employees first, then schedule their shifts here.') + '</div>';
    }
    if (!rep.rows.length) {
      h += '<div class="po-empty">' + T('مفيش ورديات مجدولة النهارده.', 'No shifts scheduled today.') + '</div>';
    }
    rep.rows.forEach(function (r) {
      var name = r.shift ? r.shift.empName : (r.punch && r.punch.empName) || '';
      var empId = r.shift ? r.shift.empId : (r.punch && r.punch.empId) || '';
      var tagCls = r.status === 'absent' ? 'bad' : (r.status === 'late' || r.status === 'pending') ? 'warn' : '';
      h += '<div class="po-item"><div class="po-grow"><b>' + esc(name) + '</b> ' +
        (r.shift ? esc(r.shift.start + '–' + r.shift.end) : T('حضور بدون وردية', 'Walk-in')) +
        (r.specialist ? ' · ' + T('متخصص', 'Specialist') + (r.specialistPerm ? ' (' + esc(r.specialistPerm) + ')' : '') : '') +
        (r.punch ? ' · ' + T('دخل', 'In') + ' ' + esc(timeKey(new Date(r.punch.inAt))) +
          (r.punch.outAt ? ' · ' + T('خرج', 'Out') + ' ' + esc(timeKey(new Date(r.punch.outAt))) : '') : '') +
        (r.lateMin ? ' · ' + T('تأخير', 'Late by') + ' ' + r.lateMin + ' ' + T('دقيقة', 'min') : '') +
        '</div><span class="po-tag ' + tagCls + '">' + esc(statusT(r.status)) + '</span>' +
        (!r.punch || r.punch.outAt
          ? '<button type="button" class="po-btn coral" data-po-act="clock-in" data-emp="' + esc(empId) + '">' + T('تسجيل دخول', 'Clock in') + '</button>'
          : '<button type="button" class="po-btn" data-po-act="clock-out" data-emp="' + esc(empId) + '">' + T('تسجيل خروج', 'Clock out') + '</button>') +
        (r.shift ? '<button type="button" class="po-btn ghost" data-po-act="remove-shift" data-id="' + esc(r.shift.id) + '"' +
          dis('schedule') + '>' + T('شيل الوردية', 'Remove') + '</button>' : '') +
        '</div>';
    });
    h += '</section>';

    /* اقتراحات التغطية */
    h += '<section class="po-card"><h2>' + T('غياب المتخصص والتغطية', 'Specialist Absence & Coverage') + '</h2>' +
      '<div class="po-sub">' + T(
        'الاكتشاف تلقائي من الجدول والحضور، لكن التفعيل عمره ما بيحصل لوحده — لازم تأكيد بصلاحية اعتماد.',
        'Detection is automatic from schedule + attendance, but activation never happens on its own — it needs confirmation with the approve permission.') + '</div>' +
      '<div class="po-row"><button type="button" class="po-btn" data-po-act="detect">' +
      T('افحص غياب المتخصصين دلوقتي', 'Check specialist absence now') + '</button></div>';
    if (!suggestions.length) {
      h += '<div class="po-empty">' + T('مفيش اقتراحات تغطية مستنية تأكيد.', 'No coverage suggestions awaiting confirmation.') + '</div>';
    }
    suggestions.forEach(function (sg) {
      h += '<div class="po-item"><div class="po-grow"><b>' + esc(sg.empName) + '</b> · ' +
        esc(sg.date + ' ' + sg.shiftLabel) +
        (sg.specialistPerm ? ' · ' + esc(sg.specialistPerm) : '') + '<br>' + esc(sg.reason) + '</div>' +
        '<span class="po-tag warn">' + esc(statusT(sg.status)) + '</span>' +
        '<button type="button" class="po-btn coral" data-po-act="confirm-coverage" data-id="' + esc(sg.id) + '"' +
        dis('coverage_confirm') + '>' + T('أكّد وفعّل التغطية', 'Confirm & activate coverage') + '</button>' +
        '<button type="button" class="po-btn ghost" data-po-act="dismiss-coverage" data-id="' + esc(sg.id) + '"' +
        dis('coverage_confirm') + '>' + T('ارفض الاقتراح', 'Dismiss') + '</button></div>';
    });
    h += '</section>';

    /* سلسلة التبريد */
    h += '<section class="po-card"><h2>' + T('سلسلة التبريد — ثلاجات ومعدات', 'Cold Chain — Fridges & Equipment') + '</h2>' +
      '<div class="po-row">' +
      '<label class="po-field">' + T('اسم المعدة', 'Equipment name') + '<input id="poEqName" placeholder="' +
      T('ثلاجة الأدوية', 'Medicine fridge') + '"></label>' +
      '<label class="po-field">' + T('النوع', 'Type') + '<select id="poEqKind">' +
      Object.keys(EQUIP_PRESETS).map(function (k) {
        return '<option value="' + k + '">' + esc(EQUIP_PRESETS[k].t) + ' (' +
          EQUIP_PRESETS[k].minC + '–' + EQUIP_PRESETS[k].maxC + '°)</option>';
      }).join('') + '</select></label>' +
      '<label class="po-field">' + T('أدنى °', 'Min °C') + '<input id="poEqMin" type="number" step="0.1" placeholder="2"></label>' +
      '<label class="po-field">' + T('أقصى °', 'Max °C') + '<input id="poEqMax" type="number" step="0.1" placeholder="8"></label>' +
      '<label class="po-field">' + T('مواعيد الفحص', 'Check times') +
      '<input id="poEqTimes" value="08:00,14:00,20:00"></label>' +
      '<button type="button" class="po-btn" data-po-act="add-equipment"' + dis('equipment_manage') + '>' +
      T('ضيف معدة', 'Add equipment') + '</button></div>';
    if (!equip.length) {
      h += '<div class="po-empty">' + T(
        'مفيش معدات مسجلة — ضيف أول ثلاجة بنطاقها ومواعيد فحصها، واربط دفعاتها من بيانات الأصناف (equipmentId على الصنف/الدفعة) عشان تتقفل محليًا عند تجاوز الحرارة.',
        'No equipment yet — add your first fridge with its range and check times; link batches via equipmentId on the item/batch so they lock locally on a temperature excursion.') + '</div>';
    }
    equip.forEach(function (eq) {
      var eqChecks = checks.filter(function (c) { return c.equipmentId === eq.id; });
      var last = listReadings({ equipmentId: eq.id })[0];
      h += '<div class="po-item"><div class="po-grow"><b>' + esc(eq.name) + '</b> · ' +
        esc((EQUIP_PRESETS[eq.kind] || {}).t || eq.kind) + ' · ' + eq.minC + '–' + eq.maxC + '°<br>' +
        eqChecks.map(function (c) {
          var cls = c.status === 'overdue' ? 'bad' : c.status === 'due' ? 'warn' : '';
          return '<span class="po-tag ' + cls + '">' + esc(c.slot) + ' ' + esc(statusT(c.status)) +
            (c.reading ? ' · ' + c.reading.tempC + '°' : '') + '</span>';
        }).join(' ') +
        (last ? '<br>' + T('آخر قراءة', 'Last reading') + ': ' + last.tempC + '° · ' +
          esc(last.date + ' ' + last.time) + ' · ' + esc(statusT(last.status)) : '') +
        '</div>' +
        '<label class="po-field" style="flex:0 1 130px">' + T('الحرارة دلوقتي °', 'Temperature now °C') +
        '<input type="number" step="0.1" id="poTemp-' + esc(eq.id) + '" inputmode="decimal"></label>' +
        '<button type="button" class="po-btn coral" data-po-act="record-temp" data-id="' + esc(eq.id) + '"' +
        dis('temp_record') + '>' + T('سجّل الحرارة', 'Record temperature') + '</button></div>';
    });
    h += '</section>';

    /* الدفعات المقفولة */
    h += '<section class="po-card"><h2>' + T('دفعات مقفولة محليًا', 'Locally Locked Batches') + '</h2>';
    if (!locks.length) {
      h += '<div class="po-empty">' + T(
        'مفيش دفعات مقفولة. القفل بيحصل تلقائيًا محليًا لما حرارة معدة تخرج عن نطاقها والدفعة مرتبطة بيها، والإفراج بصلاحية إفراج جودة (qc_release) بس.',
        'No locked batches. A lock happens automatically (locally) when equipment temperature leaves its range and a batch is linked to it; release requires the QC release permission only.') + '</div>';
    }
    locks.forEach(function (l) {
      h += '<div class="po-item"><div class="po-grow"><b>' + esc(l.itemName || l.itemId || '—') + '</b> · ' +
        T('دفعة', 'Batch') + ' ' + esc(l.batch) +
        (l.qty != null ? ' · ' + l.qty : '') +
        (l.expiry ? ' · ' + T('صلاحية', 'Expiry') + ' ' + esc(l.expiry) : '') +
        '<br>' + esc(l.reason) + '</div>' +
        '<span class="po-tag bad">' + esc(statusT(l.status)) + '</span>' +
        '<button type="button" class="po-btn" data-po-act="release-lock" data-id="' + esc(l.id) + '"' +
        dis('batch_release') + '>' + T('إفراج جودة (QC)', 'QC release') + '</button></div>';
    });
    h += '</section></div>';
    return h;
  }
  function rerender() {
    try {
      var r = document.querySelector('.po-root');
      if (r && r.parentNode) { r.parentNode.innerHTML = view(); bind(); }
    } catch (e) {}
  }
  function val(id) {
    var el = document.getElementById(id);
    return el ? el.value : '';
  }
  function bind() {
    if (typeof document === 'undefined') return;
    var rootEl = document.querySelector('.po-root');
    if (!rootEl || rootEl.__poBound) return;
    rootEl.__poBound = true;
    rootEl.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest && ev.target.closest('[data-po-act]');
      if (!btn || btn.disabled) return;
      var act = btn.getAttribute('data-po-act'), id = btn.getAttribute('data-id');
      var r = null;
      if (act === 'add-shift') {
        r = addShift({ empId: val('poEmp'), date: val('poDate'), start: val('poStart'),
          end: val('poEnd'), specialistPerm: val('poSpec') });
        if (r.ok) r.msg = 'اتضافت الوردية لـ' + r.shift.empName + ' ' + r.shift.date + ' ' + r.shift.start + '–' + r.shift.end;
      } else if (act === 'remove-shift') r = removeShift(id), r.msg = r.ok ? 'اتشالت الوردية' : r.msg;
      else if (act === 'clock-in') r = clockIn(btn.getAttribute('data-emp'));
      else if (act === 'clock-out') r = clockOut(btn.getAttribute('data-emp'));
      else if (act === 'detect') r = detectAbsences({});
      else if (act === 'confirm-coverage') r = confirmCoverage(id, {});
      else if (act === 'dismiss-coverage') r = dismissSuggestion(id, {});
      else if (act === 'add-equipment') {
        r = addEquipment({ name: val('poEqName'), kind: val('poEqKind'),
          minC: val('poEqMin'), maxC: val('poEqMax'),
          checkTimes: val('poEqTimes').split(/[,\s]+/).filter(Boolean) });
        if (r.ok) r.msg = 'اتضافت ' + r.equipment.name + ' بنطاق ' + r.equipment.minC + '–' + r.equipment.maxC +
          '° وفحص ' + r.equipment.checkTimes.join(' / ');
      } else if (act === 'record-temp') r = recordTemp(id, val('poTemp-' + id), {});
      else if (act === 'release-lock') r = releaseBatchLock(id, {});
      lastMsg = r ? (r.msg || (r.ok ? 'تمام' : 'حصلت مشكلة')) : '';
      rerender();
    });
  }
  function render() {
    if (typeof document !== 'undefined') setTimeout(bind, 0);
    return view();
  }
  var registered = false;
  function register() {
    if (registered) return true;
    try {
      if (root.QShell && root.QShell.registerScreen) {
        root.QShell.registerScreen('power-ops',
          { label: 'الحضور والتبريد', group: 'أدوات', icon: 'team', render: render });
        registered = true;
      }
    } catch (e) {}
    return registered;
  }

  var api = {
    FEATURES: FEATURES,
    SPECIALTY_PERMS: SPECIALTY_PERMS,
    EQUIP_PRESETS: EQUIP_PRESETS,
    ACTION_PERMS: ACTION_PERMS,
    actor: actor, can: can,
    addShift: addShift, removeShift: removeShift, listShifts: listShifts,
    clockIn: clockIn, clockOut: clockOut, attendanceReport: attendanceReport,
    detectAbsences: detectAbsences, listSuggestions: listSuggestions,
    confirmCoverage: confirmCoverage, dismissSuggestion: dismissSuggestion,
    addEquipment: addEquipment, listEquipment: listEquipment,
    deactivateEquipment: deactivateEquipment, dueChecks: dueChecks,
    recordTemp: recordTemp, listReadings: listReadings,
    listBatchLocks: listBatchLocks, isBatchLocked: isBatchLocked,
    lockBatch: lockBatch,
    releaseBatchLock: releaseBatchLock, linkedBatchesFor: linkedBatchesFor,
    summary: summary, view: view, render: render, bind: bind, register: register,
    _setStorage: _setStorage, _reset: _reset
  };
  root.QPowerOps = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  register();
  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', register);
  }
})(typeof window !== 'undefined' ? window : globalThis);
