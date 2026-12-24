/* QARAR — واجهة الموظفين + المهام + الشات + مساعد الأوامر.
   تعتمد على عقدين بيتبنوا بالتوازي: window.QStaff و window.QAICmd.
   دفاعية بالكامل: لو العقد مش موجود أو شكل البيانات مختلف، تعرض رسالة
   واضحة بدل ما تقع. التكامل في index/shell برّه الملف ده. */
(function () {
  'use strict';

  /* ---------- أدوات ---------- */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function safe(fn, fb) { try { var r = fn(); return r == null ? fb : r; } catch (e) { return fb; } }
  function call(obj, method, args, fb) {
    if (!obj || typeof obj[method] !== 'function') return fb;
    try { var r = obj[method].apply(obj, args || []); return r == null ? fb : r; }
    catch (e) { return { ok: false, msg: 'حصلت مشكلة: ' + (e && e.message ? e.message : e) }; }
  }
  function fmtAt(v) {
    if (!v) return '';
    var d = new Date(v);
    if (isNaN(d.getTime())) return String(v);
    return safe(function () {
      return d.toLocaleString('ar-EG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
    }, String(v).slice(0, 16).replace('T', ' '));
  }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------- حالة الشاشة ---------- */
  var S = {
    tab: 'staff',
    flash: null,            /* {type:'ok'|'err'|'info', text} */
    cred: null,             /* بيانات موظف جديد — بتتعرض مرة واحدة */
    resetCred: null,        /* PIN جديد بعد إعادة تعيين — مرة واحدة */
    aiCred: null,           /* بيانات موظف اتعمل من مساعد الأوامر — مرة واحدة */
    loginErr: '',
    loginInfo: '',
    loginId: '',            /* يفضل مكتوب بعد طلب كود الدعوة/القفل */
    loginNeedInvite: false, /* النواة طلبت السر الثاني على الجهاز ده */
    form: { name: '', branch: '', role: '', perms: null, permsTouched: false },
    thread: null,           /* {key,to,title,raw} */
    replyTo: null,          /* {id,text} */
    convertMsg: null,       /* id رسالة هتتحول لمهمة */
    aiText: '',
    aiParsed: null,
    aiResult: null
  };

  /* تبديل حساب (qarar:account): اعتماد/PIN/كود دعوة مرة واحدة ومحادثة
     ومسودة ونتيجة AI ومعرف دخول حساب ما يترسموش تحت حساب غيره، ولو
     الشاشة مفتوحة أصلًا بنفضّي الـDOM المعروض فورًا قبل أي رسم جديد.
     تصفير ذاكرة بس — من غير أي كتابة في مخزن الحساب الجديد، ومن غير
     لمس منطق إنشاء الاعتماد أو الجلسة (session بتعيد القراءة وتتحقق). */
  function resetAccountMemory() {
    S.tab = 'staff';
    S.flash = null;
    S.cred = null; S.resetCred = null; S.aiCred = null;
    S.loginErr = ''; S.loginInfo = ''; S.loginId = ''; S.loginNeedInvite = false;
    S.form = { name: '', branch: '', role: '', perms: null, permsTouched: false };
    S.thread = null; S.replyTo = null; S.convertMsg = null;
    S.aiText = ''; S.aiParsed = null; S.aiResult = null;
    var r = safe(function () { return document.getElementById('staffHub'); }, null);
    if (r) r.innerHTML = '';
  }
  try {
    if (window.addEventListener) window.addEventListener('qarar:account', resetAccountMemory);
  } catch (e) {}

  /* ---------- الوصول للعقود ---------- */
  function QS() { return window.QStaff || null; }
  function QA() { return window.QAICmd || null; }
  function session() {
    var s = call(QS(), 'session', [], null);
    return (s && typeof s === 'object' && (s.empId || s.employeeId || s.id || s.employee)) ? s : null;
  }
  function meId() {
    var s = session();
    if (s) return s.empId || s.employeeId || s.id || (s.employee && s.employee.id) || 'anonymous';
    return isOwner() ? 'owner' : 'anonymous';
  }
  function meName() {
    var s = session();
    if (s) return s.name || (s.employee && s.employee.name) || meId();
    return isOwner() ? 'المالك' : 'زائر';
  }
  /* غياب جلسة موظف مش معناه مالك: المالك لازم إثبات QAuth عند النواة
     (أو bootstrap أول إعداد). من غير كده = زائر، تبويب الدخول بس. */
  function isOwner() {
    if (session()) return false;
    var q = QS();
    if (q && typeof q.isOwnerMode === 'function') return !!call(q, 'isOwnerMode', [], false);
    return !!(window.QAuth && window.QAuth.session && window.QAuth.session());
  }
  function isAnonymous() { return !session() && !isOwner(); }
  function canStaff() {
    if (isOwner()) return true;
    if (!session()) return false;
    return !!call(QS(), 'can', ['staff'], false);
  }

  /* وصف قصير احتياطي للصلاحيات التخصصية لو النواة رجّعتها من غير وصف */
  var SPECIALTY_DESC = {
    dispense: 'صرف الروشتات والأدوية للعملاء',
    qc_release: 'اعتماد إفراج المنتج بعد فحص الجودة',
    recipe_edit: 'إنشاء وتعديل وصفات التصنيع/المطبخ',
    credit_approve: 'الموافقة على البيع الآجل وحدود الائتمان',
    coldchain: 'متابعة حرارة التبريد وتسجيل الانحرافات',
    repair_close: 'إغلاق أوامر الإصلاح وتسليمها',
    price_change: 'تعديل أسعار البيع المعروضة',
    refund_approve: 'الموافقة على المرتجعات ورد الفلوس'
  };
  function perms() {
    var q = QS() || {};
    /* ALL_PERMS = الأساسية + التخصصية الثمانية؛ PERMS لوحدها أساسية بس */
    var raw = arr(q.ALL_PERMS).length ? arr(q.ALL_PERMS)
      : arr(q.PERMS).concat(arr(q.SPECIALTY_PERMS));
    var seen = {}, out = [];
    raw.forEach(function (p) {
      var o = typeof p === 'string'
        ? { k: p, t: p, d: SPECIALTY_DESC[p] || '', specialty: !!SPECIALTY_DESC[p] }
        : {
            k: p.k || p.key || p.id,
            t: p.t || p.title || p.name || p.k || p.key,
            d: p.d || p.desc || p.description || SPECIALTY_DESC[p.k || p.key || p.id] || '',
            specialty: !!(p.specialty || SPECIALTY_DESC[p.k || p.key || p.id])
          };
      if (o.k && !seen[o.k]) { seen[o.k] = 1; out.push(o); }
    });
    return out;
  }
  function permTitle(k) {
    var p = perms().filter(function (x) { return x.k === k; })[0];
    return p ? p.t : k;
  }
  function normRoles(R, suggested) {
    if (!R) return [];
    if (Array.isArray(R)) {
      return R.map(function (r) {
        return typeof r === 'string'
          ? { k: r, t: r, perms: [], suggested: !!suggested }
          : { k: r.k || r.key || r.id || r.name, t: r.t || r.title || r.name || r.k, perms: arr(r.perms || r.permissions), suggested: !!suggested };
      }).filter(function (r) { return r.k; });
    }
    return Object.keys(R).map(function (k) {
      var r = R[k];
      if (Array.isArray(r)) return { k: k, t: k, perms: r, suggested: !!suggested };
      if (typeof r === 'string') return { k: k, t: r, perms: [], suggested: !!suggested };
      return { k: k, t: (r && (r.t || r.title || r.name)) || k, perms: arr(r && (r.perms || r.permissions)), suggested: !!suggested };
    });
  }
  function roles() {
    var q = QS() || {};
    /* الأدوار الأساسية + الأدوار التخصصية المقترحة (SUGGESTED_ROLES) */
    var seen = {}, out = [];
    normRoles(q.ROLES, false).concat(normRoles(q.SUGGESTED_ROLES, true)).forEach(function (r) {
      if (!seen[r.k]) { seen[r.k] = 1; out.push(r); }
    });
    if (!out.length) out = normRoles(q.ALL_ROLES, false);
    return out;
  }
  /* تغيير الدور: لو المستخدم عدّل الصلاحيات يدويًا (touched) مانمسحهاش —
     نرجّع تعديله زي ما هو، وافتراضيات الدور تتطبق بس بزرار صريح.
     لو ماعدّلش، perms=null يعني «خد افتراضيات الدور الجديد». */
  function mergeRolePerms(manualPerms, touched, roleKey) {
    if (touched) return { perms: arr(manualPerms).slice(), keptManual: true };
    return { perms: null, keptManual: false, defaults: rolePerms(roleKey) };
  }
  /* فرض الواجهة: إجراءات إدارة الموظفين محتاجة صلاحية «staff» (المالك يعدّي) */
  function denyStaff(actionLabel) {
    if (canStaff()) return false;
    setFlash('err', 'مش مسموح لك بـ«إدارة موظفين» — ' + actionLabel + ' محتاج صلاحية إدارة موظفين. اطلبها من المالك.');
    rerender();
    return true;
  }
  function roleTitle(k) {
    var r = roles().filter(function (x) { return x.k === k; })[0];
    return r ? r.t : (k || '—');
  }
  function rolePerms(k) {
    var r = roles().filter(function (x) { return x.k === k; })[0];
    return r ? r.perms.slice() : [];
  }

  function normEmp(e) {
    if (!e || typeof e !== 'object') return null;
    var active;
    if (e.status != null) active = ['active', 'enabled', 'نشط', 'مفعّل', 'مفعل'].indexOf(String(e.status)) >= 0;
    else active = e.active !== false && !e.disabled;
    return {
      id: e.id || e.employeeId || '',
      name: e.name || 'بدون اسم',
      role: e.role || '',
      branch: e.branch || '',
      perms: arr(e.perms || e.permissions),
      active: active,
      needsSecondSecret: !!e.needsSecondSecret,
      secondSecretPending: !!e.secondSecretPending,
      secondSecretEnrolled: !!e.secondSecretEnrolled
    };
  }
  function employees() {
    return arr(call(QS(), 'listEmployees', [], [])).map(normEmp).filter(Boolean);
  }
  function empName(id) {
    if (id === 'owner') return 'المالك';
    var e = employees().filter(function (x) { return x.id === id; })[0];
    return e ? e.name : id;
  }
  function branches() {
    var seen = {}, out = [];
    employees().forEach(function (e) {
      if (e.branch && !seen[e.branch]) { seen[e.branch] = 1; out.push(e.branch); }
    });
    return out;
  }
  function deviceId() {
    return safe(function () {
      var id = window.localStorage.getItem('qarar.deviceId');
      if (!id) {
        id = 'dev-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
        window.localStorage.setItem('qarar.deviceId', id);
      }
      return id;
    }, 'dev-unknown');
  }

  /* ---------- مهام ---------- */
  var PRI = {
    high: { t: 'عالية', cls: 'st-pri-high' }, 'عالية': { t: 'عالية', cls: 'st-pri-high' }, urgent: { t: 'عاجلة', cls: 'st-pri-high' },
    normal: { t: 'عادية', cls: 'st-pri-normal' }, medium: { t: 'عادية', cls: 'st-pri-normal' }, 'عادية': { t: 'عادية', cls: 'st-pri-normal' },
    low: { t: 'منخفضة', cls: 'st-pri-low' }, 'منخفضة': { t: 'منخفضة', cls: 'st-pri-low' }
  };
  function taskStatus(t) {
    var s = String(t.status || 'new');
    if (['done', 'completed', 'خلصت', 'منجزة'].indexOf(s) >= 0) return 'done';
    if (['doing', 'in_progress', 'inProgress', 'شغالة', 'جارية'].indexOf(s) >= 0) return 'doing';
    return 'new';
  }
  function normTask(t) {
    return {
      id: t.id, title: t.title || 'مهمة', assigneeId: t.assigneeId || t.assignee || '',
      priority: t.priority || 'normal', due: t.due || t.dueDate || '', note: t.note || '',
      from: t.from || '', status: taskStatus(t), proof: t.proof || '',
      comments: arr(t.comments), createdAt: t.createdAt || t.at || ''
    };
  }
  function tasks() {
    var raw = isOwner()
      ? call(QS(), 'listTasks', [{}], null)
      : call(QS(), 'listTasks', [{ assigneeId: meId() }], null);
    if (!Array.isArray(raw)) raw = call(QS(), 'listTasks', [], []);
    var list = arr(raw).map(normTask);
    if (!isOwner()) list = list.filter(function (t) { return t.assigneeId === meId(); });
    var priW = { high: 0, urgent: 0, 'عالية': 0, normal: 1, medium: 1, 'عادية': 1, low: 2, 'منخفضة': 2 };
    return list.sort(function (a, b) {
      var ao = isOverdue(a) ? 0 : 1, bo = isOverdue(b) ? 0 : 1;
      if (ao !== bo) return ao - bo;
      var ap = priW[a.priority] == null ? 1 : priW[a.priority];
      var bp = priW[b.priority] == null ? 1 : priW[b.priority];
      if (ap !== bp) return ap - bp;
      return String(a.due || '9999').localeCompare(String(b.due || '9999'));
    });
  }
  function isOverdue(t) {
    return t.status !== 'done' && t.due && String(t.due).slice(0, 10) < todayISO();
  }

  /* ---------- شات ---------- */
  function normThread(t) {
    if (typeof t === 'string') return { key: t, to: t, title: empName(t), unread: 0, last: '', raw: t };
    var peer = t.with || t.peerId || t.otherId || t.to || t.employeeId || '';
    var key = t.id || t.thread || t.key || peer;
    var title = t.title || t.name || (peer ? empName(peer) : '') ||
      (t.branch ? 'جماعي — ' + t.branch : 'محادثة');
    return {
      key: key, to: peer || key, title: title,
      unread: Number(t.unread != null ? t.unread : t.unreadCount) || 0,
      last: t.lastText || t.last || t.preview || '',
      raw: t
    };
  }
  function threads() {
    var real = arr(call(QS(), 'listThreads', [meId()], [])).map(normThread);
    var synth = [];
    if (isOwner()) {
      employees().forEach(function (e) { synth.push({ key: e.id, to: e.id, title: e.name, unread: 0, last: '', raw: null }); });
      branches().forEach(function (b) {
        synth.push({ key: 'branch:' + b, to: 'branch:' + b, title: 'جماعي — ' + b, unread: 0, last: '', raw: null });
      });
    } else {
      synth.push({ key: 'owner', to: 'owner', title: 'المالك', unread: 0, last: '', raw: null });
      var me = employees().filter(function (e) { return e.id === meId(); })[0];
      var br = (me && me.branch) || (session() && session().branch) || '';
      if (br) synth.push({ key: 'branch:' + br, to: 'branch:' + br, title: 'جماعي — ' + br, unread: 0, last: '', raw: null });
    }
    synth.forEach(function (s) {
      var dup = real.some(function (r) { return r.key === s.key || r.to === s.to || r.title === s.title; });
      if (!dup) real.push(s);
    });
    return real;
  }
  function normMsg(m) {
    return {
      id: m.id, from: m.from || m.senderId || '', fromName: m.fromName || m.senderName || '',
      text: m.text || m.body || '', at: m.at || m.createdAt || m.time || '',
      read: !!m.read || (Array.isArray(m.readBy) && m.readBy.length > 1),
      replyTo: m.replyTo || null,
      attachmentName: m.attachmentName || (typeof m.attachment === 'string' ? m.attachment : '') || ''
    };
  }
  function messages(thread) {
    var raw = call(QS(), 'listMessages', [thread.key], null);
    if ((!Array.isArray(raw) || !raw.length) && thread.raw && thread.raw !== thread.key) {
      var alt = call(QS(), 'listMessages', [thread.raw], null);
      if (Array.isArray(alt) && alt.length) raw = alt;
    }
    return arr(raw).map(normMsg).sort(function (a, b) {
      return String(a.at).localeCompare(String(b.at));
    });
  }
  function notifications() {
    return arr(call(QS(), 'listNotifications', [meId()], [])).map(function (n) {
      if (typeof n === 'string') return { text: n, at: '', read: false };
      return { text: n.text || n.title || n.body || n.msg || '', at: n.at || n.createdAt || '', read: !!n.read };
    }).filter(function (n) { return n.text; });
  }
  function unread() {
    var n = call(QS(), 'unreadCount', [meId()], null);
    if (typeof n === 'number') return n;
    return notifications().filter(function (x) { return !x.read; }).length;
  }

  /* ---------- قطع HTML مشتركة ---------- */
  function flashHtml() {
    if (!S.flash) return '';
    return '<div class="st-flash st-flash-' + esc(S.flash.type) + '" role="status">' +
      '<span>' + esc(S.flash.text) + '</span>' +
      '<button type="button" class="st-flash-x" data-act="dismiss-flash" aria-label="إغلاق">✕</button></div>';
  }
  function credCard(cred, act) {
    if (!cred) return '';
    return '<div class="st-cred" role="alert">' +
      '<div class="st-cred-title"><span class="q-motion-success q-motion-success-sm" data-q-motion="success" aria-hidden="true"></span> اتعمل بنجاح' + (cred.name ? ' — ' + esc(cred.name) : '') + '</div>' +
      '<div class="st-cred-rows">' +
      (cred.id ? '<div><span>رقم الموظف (ID)</span><b dir="ltr">' + esc(cred.id) + '</b></div>' : '') +
      (cred.pin ? '<div><span>الرقم السري (PIN)</span><b dir="ltr">' + esc(cred.pin) + '</b></div>' : '') +
      (cred.invite ? '<div><span>كود الدعوة (سر ثانٍ — مرة على كل جهاز جديد)</span><b dir="ltr">' + esc(cred.invite) + '</b></div>' : '') +
      '</div>' +
      '<p class="st-cred-warn">⚠️ ابعتها للموظف دلوقتي في رسالة خاصة، مش هتظهر تاني بعد ما تقفل البطاقة دي.' +
      (cred.invite ? ' كود الدعوة هيتطلب منه مع الـPIN أول دخول على كل جهاز جديد، وبعدها الجهاز بيبقى موثّق.' : '') + '</p>' +
      '<div class="st-row">' +
      '<button type="button" class="btn primary" data-act="copy-cred" data-which="' + esc(act) + '">📋 نسخ البيانات</button>' +
      '<button type="button" class="btn" data-act="dismiss-cred" data-which="' + esc(act) + '">تمام، بعتّها</button>' +
      '</div></div>';
  }
  function extractCred(res) {
    if (!res || typeof res !== 'object') return null;
    var src = res.employee || res.result || res.data || res;
    var emp = normEmp(src && typeof src === 'object' ? src : {});
    var id = (emp && emp.id) || res.id || res.employeeId || (src && src.id) || '';
    var pin = res.pin || (src && src.pin) || '';
    var invite = res.invite || res.inviteCode || (src && (src.invite || src.inviteCode)) || '';
    if (!id && !pin && !invite) return null;
    return { id: id, pin: pin, invite: invite, name: (emp && emp.name !== 'بدون اسم') ? emp.name : (res.name || '') };
  }
  function missingModule(name) {
    return '<div class="panel st-empty"><div class="st-empty-ic">🧩</div>' +
      '<p>جزء «' + esc(name) + '» لسه بيتحمّل أو مش مربوط في الصفحة دي.</p>' +
      '<p class="st-muted">لو الرسالة دي فضلت ظاهرة، يبقى ملف الجزء ده مش مضاف في index لسه — دي خطوة التكامل.</p></div>';
  }

  /* ---------- تبويب الموظفين (مالك) ---------- */
  function staffTab() {
    if (!canStaff()) {
      return '<div class="panel st-empty"><div class="st-empty-ic">🔒</div>' +
        '<p>' + (isAnonymous()
          ? 'الشاشة دي للمالك أو لموظف له صلاحية إدارة موظفين. سجّل دخول كمالك بحسابك الأول — غياب جلسة الموظف مش وضع مالك.'
          : 'مش مسموح لك بـ«إدارة موظفين» — الشاشة دي محتاجة صلاحية إدارة موظفين. اطلبها من المالك.') + '</p></div>';
    }
    var emps = employees();
    var rs = roles();
    var ps = perms();
    if (!S.form.role && rs.length) S.form.role = rs[0].k;
    var checked = S.form.perms != null ? S.form.perms : rolePerms(S.form.role);

    function roleOpt(r) {
      return '<option value="' + esc(r.k) + '"' + (r.k === S.form.role ? ' selected' : '') + '>' + esc(r.t) + '</option>';
    }
    var basicRoles = rs.filter(function (r) { return !r.suggested; });
    var suggRoles = rs.filter(function (r) { return r.suggested; });
    var roleOpts = rs.length
      ? (basicRoles.length ? '<optgroup label="أدوار أساسية">' + basicRoles.map(roleOpt).join('') + '</optgroup>' : '') +
        (suggRoles.length ? '<optgroup label="أدوار تخصصية مقترحة">' + suggRoles.map(roleOpt).join('') + '</optgroup>' : '')
      : '<option value="">موظف</option>';

    function permBox(p) {
      return '<label class="st-check' + (p.specialty ? ' st-check-spec' : '') + '">' +
        '<input type="checkbox" name="perm" value="' + esc(p.k) + '"' +
        (checked.indexOf(p.k) >= 0 ? ' checked' : '') + '>' +
        '<span class="st-check-txt"><span class="st-check-t">' + esc(p.t) + '</span>' +
        (p.d ? '<span class="st-check-d">' + esc(p.d) + '</span>' : '') + '</span></label>';
    }
    function permGroup(title, list) {
      if (!list.length) return '';
      return '<div class="st-perm-group"><span class="st-perm-group-t">' + esc(title) + '</span>' +
        '<div class="st-checks">' + list.map(permBox).join('') + '</div></div>';
    }
    var permBoxes = ps.length
      ? permGroup('صلاحيات أساسية', ps.filter(function (p) { return !p.specialty; })) +
        permGroup('صلاحيات تخصصية', ps.filter(function (p) { return p.specialty; }))
      : '<p class="st-muted">مفيش صلاحيات معرفة لسه من وحدة الموظفين.</p>';

    var branchList = branches().map(function (b) { return '<option value="' + esc(b) + '">'; }).join('');

    var addForm =
      '<section class="panel st-card"><h2 class="st-h2">➕ إضافة موظف جديد</h2>' +
      '<form data-form="add-emp" class="st-form">' +
      '<label class="st-field"><span class="st-label">اسم الموظف</span>' +
      '<input class="st-input" name="name" required autocomplete="off" placeholder="مثال: أحمد محمد" value="' + esc(S.form.name) + '"></label>' +
      '<div class="st-grid2">' +
      '<label class="st-field"><span class="st-label">الدور</span>' +
      '<select class="st-input" name="role" data-role-select>' + roleOpts + '</select></label>' +
      '<label class="st-field"><span class="st-label">الفرع</span>' +
      '<input class="st-input" name="branch" list="stBranches" autocomplete="off" placeholder="مثال: الفرع الرئيسي" value="' + esc(S.form.branch) + '">' +
      '<datalist id="stBranches">' + branchList + '</datalist></label>' +
      '</div>' +
      '<div class="st-field"><span class="st-label">الصلاحيات (بتتعبى من الدور وتقدر تعدّلها)</span>' +
      permBoxes +
      '<p class="st-muted st-form-note">' +
      (S.form.permsTouched
        ? 'إنت عدّلت الصلاحيات يدويًا — تغيير الدور مش هيمسح تعديلك. لو عايز افتراضيات الدور الحالي دوس الزرار اللي تحت.'
        : 'اختيار دور تخصصي مقترح بيعبّي صلاحياته الافتراضية، وتقدر تعدّل أي صلاحية يدويًا بعدها.') +
      '</p>' +
      '<button type="button" class="btn st-apply-role" data-act="apply-role-perms">تطبيق افتراضيات الدور الحالي</button></div>' +
      '<button type="submit" class="btn primary st-wide">إنشاء الموظف وتوليد ID + PIN</button>' +
      '</form></section>';

    var pending = arr(call(QS(), 'pendingDevices', [], [])).map(function (d) {
      if (!d || typeof d !== 'object') return null;
      return {
        empId: d.empId || d.employeeId || (d.employee && d.employee.id) || '',
        deviceId: d.deviceId || d.device || d.id || '',
        name: d.name || d.empName || (d.employee && d.employee.name) || '',
        at: d.at || d.createdAt || ''
      };
    }).filter(function (d) { return d && d.empId && d.deviceId; });

    var pendingHtml = pending.length
      ? '<section class="panel st-card st-pending"><h2 class="st-h2">📱 طلبات دخول من أجهزة جديدة (' + pending.length + ')</h2>' +
        pending.map(function (d) {
          return '<div class="st-emp-row"><div class="st-grow"><b>' + esc(d.name || empName(d.empId)) + '</b>' +
            '<div class="st-muted">الجهاز: <span dir="ltr">' + esc(d.deviceId) + '</span>' +
            (d.at ? ' · ' + esc(fmtAt(d.at)) : '') + '</div></div>' +
            '<button type="button" class="btn primary" data-act="approve-device" data-emp="' + esc(d.empId) + '" data-dev="' + esc(d.deviceId) + '">موافقة</button>' +
            '<button type="button" class="btn" data-act="reject-device" data-emp="' + esc(d.empId) + '" data-dev="' + esc(d.deviceId) + '">رفض</button>' +
            '</div>';
        }).join('') + '</section>'
      : '';

    var listHtml = emps.length
      ? emps.map(function (e) {
          function chip(p) {
            var on = e.perms.indexOf(p.k) >= 0;
            return '<button type="button" class="qchip st-perm' + (p.specialty ? ' st-perm-spec' : '') + (on ? ' st-perm-on' : '') + '"' +
              ' data-act="toggle-perm" data-emp="' + esc(e.id) + '" data-perm="' + esc(p.k) + '"' +
              ' aria-pressed="' + on + '" title="' + esc((p.d ? p.d + ' — ' : '') + 'دوس للتفعيل أو الإلغاء') + '">' +
              (on ? '✓ ' : '') + esc(p.t) + '</button>';
          }
          var chips = ps.length
            ? '<div class="st-perms">' + ps.filter(function (p) { return !p.specialty; }).map(chip).join('') + '</div>' +
              (ps.some(function (p) { return p.specialty; })
                ? '<div class="st-perm-group"><span class="st-perm-group-t">صلاحيات تخصصية</span>' +
                  '<div class="st-perms">' + ps.filter(function (p) { return p.specialty; }).map(chip).join('') + '</div></div>'
                : '')
            : '<div class="st-perms">' + e.perms.map(function (k) { return '<span class="qchip st-perm st-perm-on">' + esc(permTitle(k)) + '</span>'; }).join('') + '</div>';
          return '<article class="panel st-card st-emp' + (e.active ? '' : ' st-emp-off') + '">' +
            '<div class="st-emp-head"><div class="st-grow">' +
            '<b class="st-emp-name">' + esc(e.name) + '</b>' +
            '<div class="st-muted"><span dir="ltr">' + esc(e.id) + '</span> · ' + esc(roleTitle(e.role)) +
            (e.branch ? ' · ' + esc(e.branch) : '') + '</div></div>' +
            '<span class="st-status ' + (e.active ? 'st-status-on' : 'st-status-off') + '">' + (e.active ? 'نشط' : 'معطّل') + '</span></div>' +
            (e.needsSecondSecret
              ? '<div class="st-flash st-flash-err" role="alert"><span>⚠ الحساب ده معندوش سر ثانٍ (كود دعوة) وبيدخل بالـPIN بس مؤقتًا — دوس «إعادة كود دعوة» وابعت له الكود، وهيتطلب منه مرة واحدة على كل جهاز.</span></div>'
              : e.secondSecretPending
                ? '<div class="st-muted">كود الدعوة لسه ما اتوثّقش على أي جهاز — هيتطلب من الموظف أول دخول على جهازه.</div>'
                : '') +
            (chips || '<span class="st-muted">من غير صلاحيات</span>') +
            '<div class="st-row">' +
            '<button type="button" class="btn" data-act="toggle-status" data-emp="' + esc(e.id) + '" data-next="' + (e.active ? 'disabled' : 'active') + '">' +
            (e.active ? 'تعطيل' : 'تفعيل') + '</button>' +
            '<button type="button" class="btn" data-act="reset-pin" data-emp="' + esc(e.id) + '">إعادة PIN</button>' +
            '<button type="button" class="btn" data-act="reset-invite" data-emp="' + esc(e.id) + '">إعادة كود دعوة</button>' +
            '</div></article>';
        }).join('')
      : '<div class="panel st-empty"><div class="st-empty-ic">👥</div><p>لسه مفيش موظفين. ضيف أول موظف من النموذج اللي فوق، وهيتولد له ID وPIN يدخل بيهم.</p></div>';

    var audit = arr(call(QS(), 'audit', [], [])).slice(-10).reverse();
    var auditHtml = audit.length
      ? '<section class="panel st-card"><h2 class="st-h2">🧾 سجل التدقيق (آخر ١٠)</h2><ul class="st-audit">' +
        audit.map(function (a) {
          if (typeof a === 'string') return '<li>' + esc(a) + '</li>';
          var txt = a.text || a.action || a.msg || a.detail || '';
          var by = a.by ? empName(a.by) : '';
          var at = a.at || a.time || a.createdAt || '';
          return '<li><span>' + esc(txt) + (by ? ' — ' + esc(by) : '') + '</span>' +
            (at ? '<time>' + esc(fmtAt(at)) + '</time>' : '') + '</li>';
        }).join('') + '</ul></section>'
      : '';

    var syncHtml =
      '<section class="panel st-card st-sync"><h2 class="st-h2">🔄 المزامنة بين الموبايلات — بصراحة</h2>' +
      '<p>الموظفين والمهام والشات اللي هنا شغالين <b>محليًا على الجهاز ده بس</b> دلوقتي. يعني لو الموظف فتح التطبيق على موبايله، مش هيشوف المهام والرسائل دي لسه.</p>' +
      '<p>الاستلام الفعلي على موبايل تاني هيحصل بعد نشر الـbackend (Worker + قاعدة D1) وربط حسابات الموظفين بيه. لحد ما ده يتم، اعتبر الشاشة دي تجهيز وتجربة على جهاز المالك — من غير ما نوعد بحاجة مش شغالة.</p></section>';

    return credCard(S.cred, 'cred') + credCard(S.resetCred, 'resetCred') +
      addForm + pendingHtml +
      '<h2 class="st-h2 st-section-title">الموظفين (' + emps.length + ')</h2>' + listHtml +
      syncHtml + auditHtml;
  }

  /* ---------- تبويب دخول موظف ---------- */
  function loginTab() {
    var s = session();
    if (s) {
      return '<section class="panel st-card st-empty"><div class="st-empty-ic">👋</div>' +
        '<p>إنت داخل كـ<b>' + esc(meName()) + '</b> (<span dir="ltr">' + esc(meId()) + '</span>)</p>' +
        '<p class="st-muted">مهامك وشاتك مقيدين بحسابك إنت بس.</p>' +
        '<button type="button" class="btn primary" data-act="logout">خروج</button></section>';
    }
    return '<section class="panel st-card"><h2 class="st-h2">🔑 دخول موظف</h2>' +
      '<p class="st-muted">الموظف بيدخل بالـID والـPIN اللي المالك عملهم له. على جهاز جديد هيتطلب كمان <b>كود الدعوة كسر ثانٍ مرة واحدة</b> وبعدها الجهاز بيبقى موثّق ويدخل بالـPIN بس. أول دخول من جهاز جديد ممكن يحتاج موافقة المالك، والمحاولات الغلط الكتير بتقفل الدخول مؤقتًا.</p>' +
      (isAnonymous() ? '<p class="st-muted">إنت دلوقتي زائر على الجهاز ده — غياب جلسة الموظف مش وضع مالك. المالك يسجّل دخول بحسابه الأول عشان يدير الموظفين.</p>' : '') +
      (S.loginErr ? '<div class="st-flash st-flash-err" role="alert"><span>' + esc(S.loginErr) + '</span></div>' : '') +
      (S.loginInfo ? '<div class="st-flash st-flash-info" role="status"><span>' + esc(S.loginInfo) + '</span></div>' : '') +
      '<form data-form="login" class="st-form">' +
      '<label class="st-field"><span class="st-label">رقم الموظف (ID)</span>' +
      '<input class="st-input" name="id" required autocomplete="username" dir="ltr" placeholder="QR-XXXX-0000" value="' + esc(S.loginId) + '"></label>' +
      '<label class="st-field"><span class="st-label">الرقم السري (PIN)</span>' +
      '<input class="st-input" name="pin" required inputmode="numeric" autocomplete="current-password" dir="ltr" placeholder="••••••"></label>' +
      '<label class="st-field"><span class="st-label">كود الدعوة (سر ثانٍ — أول مرة على الجهاز ده بس' + (S.loginNeedInvite ? '، مطلوب دلوقتي' : '') + ')</span>' +
      '<input class="st-input" name="invite" autocomplete="one-time-code" dir="ltr" placeholder="INV-XXXX-XXXX"' + (S.loginNeedInvite ? ' required autofocus' : '') + '></label>' +
      '<p class="st-muted st-form-note">حساب قديم معندوش كود دعوة؟ سيب الخانة فاضية وادخل بالـPIN مؤقتًا، واطلب من المالك «إعادة كود دعوة» — بعدها الكود هيبقى مطلوب مرة على كل جهاز.</p>' +
      '<button type="submit" class="btn primary st-wide">دخول</button>' +
      '</form>' +
      '<p class="st-muted st-device">رقم الجهاز ده: <span dir="ltr">' + esc(deviceId()) + '</span></p></section>';
  }

  /* ---------- تبويب المهام ---------- */
  function taskCard(t) {
    var pri = PRI[t.priority] || PRI.normal;
    var stT = { new: 'جديدة', doing: 'شغالة', done: 'خلصت ✅' }[t.status];
    var overdue = isOverdue(t);
    var canAct = isOwner() || t.assigneeId === meId();
    var comments = t.comments.map(function (c) {
      if (typeof c === 'string') return '<div class="st-comment">' + esc(c) + '</div>';
      return '<div class="st-comment"><b>' + esc(c.by ? empName(c.by) : '') + '</b> ' + esc(c.text || '') +
        (c.at ? ' <time>' + esc(fmtAt(c.at)) + '</time>' : '') + '</div>';
    }).join('');
    return '<article class="panel st-card st-task' + (overdue ? ' st-task-late' : '') + (t.status === 'done' ? ' st-task-done' : '') + '">' +
      '<div class="st-emp-head"><b class="st-grow">' + esc(t.title) + '</b>' +
      '<span class="st-pri ' + pri.cls + '">' + esc(pri.t) + '</span></div>' +
      '<div class="st-muted">' +
      (isOwner() ? 'لـ' + esc(empName(t.assigneeId)) + ' · ' : '') +
      'الحالة: ' + esc(stT) +
      (t.due ? ' · الموعد: ' + esc(String(t.due).slice(0, 10)) : '') +
      (overdue ? ' · <b class="st-late-txt">⏰ متأخرة</b>' : '') + '</div>' +
      (t.note ? '<p class="st-note">' + esc(t.note) + '</p>' : '') +
      (t.proof ? '<p class="st-proof">🧾 إثبات الإنجاز: ' + esc(t.proof) + '</p>' : '') +
      (comments ? '<div class="st-comments">' + comments + '</div>' : '') +
      (canAct && t.status !== 'done'
        ? '<div class="st-form st-task-actions">' +
          '<input class="st-input" data-proof="' + esc(t.id) + '" placeholder="إثبات الإنجاز (اختياري) — مثال: اتسلمت الفاتورة رقم ٥">' +
          '<div class="st-row">' +
          (t.status === 'new' ? '<button type="button" class="btn" data-act="task-status" data-task="' + esc(t.id) + '" data-status="doing">▶️ بدأت / شغالة</button>' : '') +
          '<button type="button" class="btn primary" data-act="task-status" data-task="' + esc(t.id) + '" data-status="done">✅ خلصت</button>' +
          '</div></div>'
        : '') +
      '<div class="st-inline-form">' +
      '<input class="st-input st-grow" data-comment="' + esc(t.id) + '" placeholder="اكتب تعليق...">' +
      '<button type="button" class="btn" data-act="task-comment" data-task="' + esc(t.id) + '">تعليق</button></div>' +
      '</article>';
  }
  function tasksTab() {
    var emps = employees().filter(function (e) { return e.active; });
    var create = '';
    if (isOwner()) {
      create = '<section class="panel st-card"><h2 class="st-h2">📌 إرسال مهمة لموظف</h2>' +
        (emps.length
          ? '<form data-form="task" class="st-form">' +
            '<label class="st-field"><span class="st-label">الموظف</span><select class="st-input" name="assigneeId" required>' +
            emps.map(function (e) { return '<option value="' + esc(e.id) + '">' + esc(e.name) + (e.branch ? ' — ' + esc(e.branch) : '') + '</option>'; }).join('') +
            '</select></label>' +
            '<label class="st-field"><span class="st-label">عنوان المهمة</span>' +
            '<input class="st-input" name="title" required placeholder="مثال: جرد رف المشروبات"></label>' +
            '<div class="st-grid2">' +
            '<label class="st-field"><span class="st-label">الأولوية</span><select class="st-input" name="priority">' +
            '<option value="normal">عادية</option><option value="high">عالية</option><option value="low">منخفضة</option></select></label>' +
            '<label class="st-field"><span class="st-label">الموعد</span><input class="st-input" name="due" type="date"></label>' +
            '</div>' +
            '<label class="st-field"><span class="st-label">ملحوظة (اختياري)</span>' +
            '<textarea class="st-input" name="note" rows="2" placeholder="أي تفاصيل تساعد الموظف"></textarea></label>' +
            '<button type="submit" class="btn primary st-wide">إرسال المهمة</button></form>'
          : '<p class="st-muted">ضيف موظف نشط الأول من تبويب «الموظفين» عشان تقدر تبعت له مهام.</p>') +
        '</section>';
    }
    var list = tasks();
    var listHtml = list.length
      ? list.map(taskCard).join('')
      : '<div class="panel st-empty"><div class="st-empty-ic">🎉</div><p>' +
        (isOwner() ? 'مفيش مهام لسه. ابعت أول مهمة من النموذج اللي فوق.' : 'مفيش مهام عليك دلوقتي. لما المالك يبعت لك مهمة هتظهر هنا.') +
        '</p></div>';
    return create + '<h2 class="st-h2 st-section-title">' + (isOwner() ? 'كل المهام' : 'مهامي') + ' (' + list.length + ')</h2>' + listHtml;
  }

  /* ---------- تبويب الشات ---------- */
  function notifHtml() {
    var ns = notifications();
    if (!ns.length) return '';
    var un = ns.filter(function (n) { return !n.read; }).length;
    return '<section class="panel st-card"><div class="st-emp-head"><h2 class="st-h2 st-grow">🔔 الإشعارات' +
      (un ? ' (' + un + ' غير مقروء)' : '') + '</h2>' +
      (un ? '<button type="button" class="btn" data-act="notif-read">علّم الكل مقروء</button>' : '') + '</div>' +
      '<ul class="st-audit">' + ns.slice(-8).reverse().map(function (n) {
        return '<li class="' + (n.read ? '' : 'st-notif-new') + '"><span>' + esc(n.text) + '</span>' +
          (n.at ? '<time>' + esc(fmtAt(n.at)) + '</time>' : '') + '</li>';
      }).join('') + '</ul></section>';
  }
  function chatTab() {
    if (!S.thread) {
      var ts = threads();
      var list = ts.length
        ? ts.map(function (t) {
            return '<button type="button" class="panel st-thread" data-act="open-thread"' +
              ' data-key="' + esc(t.key) + '" data-to="' + esc(t.to) + '" data-title="' + esc(t.title) + '">' +
              '<span class="st-avatar" aria-hidden="true">' + esc(String(t.title || '؟').trim().charAt(0) || '؟') + '</span>' +
              '<span class="st-grow st-thread-main"><b>' + esc(t.title) + '</b>' +
              (t.last ? '<span class="st-muted st-thread-last">' + esc(t.last) + '</span>' : '') + '</span>' +
              (t.unread ? '<span class="st-badge">' + esc(t.unread) + '</span>' : '') +
              '</button>';
          }).join('')
        : '<div class="panel st-empty"><div class="st-empty-ic">💬</div><p>' +
          (isOwner() ? 'ضيف موظفين الأول وهتظهر محادثة مع كل واحد، ومحادثة جماعية لكل فرع.' : 'مفيش محادثات متاحة لحسابك لسه.') +
          '</p></div>';
      return notifHtml() + '<h2 class="st-h2 st-section-title">المحادثات</h2><div class="st-threads">' + list + '</div>';
    }

    var msgs = messages(S.thread);
    var byId = {};
    msgs.forEach(function (m) { byId[m.id] = m; });
    var bubbles = msgs.length
      ? msgs.map(function (m) {
          var mine = m.from === meId() || (isOwner() && m.from === 'owner');
          var quoted = m.replyTo && byId[m.replyTo]
            ? '<div class="st-quote">' + esc(byId[m.replyTo].text) + '</div>' : '';
          return '<div class="st-bubble-wrap ' + (mine ? 'st-mine' : 'st-theirs') + '">' +
            '<div class="st-bubble">' +
            (!mine ? '<div class="st-bubble-from">' + esc(m.fromName || empName(m.from)) + '</div>' : '') +
            quoted +
            '<div class="st-bubble-text">' + esc(m.text) + '</div>' +
            (m.attachmentName ? '<div class="st-attach">📎 ' + esc(m.attachmentName) + '</div>' : '') +
            '<div class="st-bubble-meta"><time>' + esc(fmtAt(m.at)) + '</time>' +
            (mine ? '<span class="st-ticks" title="' + (m.read ? 'اتقرت' : 'اتبعتت') + '">' + (m.read ? '✓✓' : '✓') + '</span>' : '') +
            '</div></div>' +
            '<div class="st-msg-actions">' +
            '<button type="button" class="st-mini" data-act="reply" data-msg="' + esc(m.id) + '" data-text="' + esc(m.text.slice(0, 80)) + '">↩️ رد</button>' +
            '<button type="button" class="st-mini" data-act="convert" data-msg="' + esc(m.id) + '">📌 حوّل لمهمة</button>' +
            '</div></div>';
        }).join('')
      : '<div class="st-empty st-chat-empty"><p>مفيش رسائل لسه. ابعت أول رسالة 👇</p></div>';

    var convertBar = '';
    if (S.convertMsg) {
      var emps = employees().filter(function (e) { return e.active; });
      convertBar = '<div class="st-convert"><b>📌 تحويل الرسالة لمهمة</b>' +
        (isOwner()
          ? '<select class="st-input" data-convert-assignee>' +
            emps.map(function (e) { return '<option value="' + esc(e.id) + '">' + esc(e.name) + '</option>'; }).join('') + '</select>'
          : '<span class="st-muted">هتتسجل كمهمة عليك إنت</span>') +
        '<div class="st-row"><button type="button" class="btn primary" data-act="convert-confirm">تأكيد التحويل</button>' +
        '<button type="button" class="btn" data-act="convert-cancel">إلغاء</button></div></div>';
    }

    return '<section class="panel st-card st-chat">' +
      '<div class="st-chat-head">' +
      '<button type="button" class="btn st-back" data-act="close-thread" aria-label="رجوع للمحادثات">→</button>' +
      '<b class="st-grow">' + esc(S.thread.title) + '</b></div>' +
      '<div class="st-bubbles">' + bubbles + '</div>' +
      convertBar +
      (S.replyTo
        ? '<div class="st-reply-bar"><span class="st-grow">↩️ بترد على: ' + esc(S.replyTo.text) + '</span>' +
          '<button type="button" class="st-mini" data-act="reply-cancel" aria-label="إلغاء الرد">✕</button></div>'
        : '') +
      '<form data-form="chat" class="st-chat-form">' +
      '<input class="st-input st-grow" name="text" required autocomplete="off" placeholder="اكتب رسالة...">' +
      '<input class="st-input st-attach-input" name="attachmentName" autocomplete="off" placeholder="📎 اسم مرفق (اختياري)">' +
      '<button type="submit" class="btn primary">إرسال</button></form>' +
      '<p class="st-muted st-chat-note">المرفق هنا اسم نصي بس (زي «فاتورة-٥.pdf») — رفع ملفات فعلي هييجي مع الـbackend.</p>' +
      '</section>';
  }

  /* ---------- تبويب مساعد الأوامر ---------- */
  function fieldVal(v) {
    if (v == null || v === '') return '';
    if (Array.isArray(v)) return v.join('، ');
    if (typeof v === 'object') return safe(function () { return JSON.stringify(v); }, '');
    return String(v);
  }
  function aiTab() {
    var qa = QA();
    if (!qa || typeof qa.parse !== 'function') return missingModule('مساعد الأوامر');
    var sug = arr(qa.SUGGESTIONS).map(function (s) {
      return typeof s === 'string' ? s : (s && (s.t || s.text || s.title)) || '';
    }).filter(Boolean);
    var note = qa.MODEL_NOTE || 'المساعد ده محلل أوامر محلي (parser) بيشتغل على الجهاز، مش نموذج ذكاء اصطناعي حي (LLM) — بيفهم صيغ معينة وبيطلب تأكيدك قبل أي تنفيذ.';

    var html = '<section class="panel st-card"><h2 class="st-h2">🤖 مساعد الأوامر</h2>' +
      '<p class="st-muted">اكتب أمرك بالعربي البسيط، وهراجعه معاك قبل ما أنفّذ أي حاجة.</p>' +
      '<form data-form="ai" class="st-form">' +
      '<textarea class="st-input" name="text" rows="2" required placeholder="مثال: ضيف موظف اسمه أحمد كاشير في الفرع الرئيسي">' + esc(S.aiText) + '</textarea>' +
      '<button type="submit" class="btn primary st-wide">راجع الأمر</button></form>' +
      (sug.length
        ? '<div class="st-sugs"><span class="st-label">أمثلة جاهزة — دوس عليها:</span><div class="st-perms">' +
          sug.map(function (s) {
            return '<button type="button" class="qchip st-sug" data-act="ai-suggest" data-text="' + esc(s) + '">' + esc(s) + '</button>';
          }).join('') + '</div></div>'
        : '') +
      '<p class="st-model-note">ℹ️ ' + esc(note) + '</p></section>';

    if (S.aiParsed) {
      var p = S.aiParsed;
      var fields = p.fields && typeof p.fields === 'object' ? Object.keys(p.fields) : [];
      var fieldRows = fields.map(function (k) {
        var v = fieldVal(p.fields[k]);
        var KL={name:'الاسم',role:'الدور',branch:'الفرع',title:'المهمة',assigneeName:'الموظف',toName:'إلى',text:'النص',due:'الموعد',priority:'الأولوية',price:'السعر',cost:'التكلفة',stock:'المخزون',phone:'التليفون',city:'المدينة',itemName:'الصنف',threshold:'حد التنبيه',note:'ملحوظة'};
        return v ? '<div class="st-field-row"><span>' + esc(KL[k]||k) + '</span><b>' + esc(v) + '</b></div>' : '';
      }).join('');
      var missing = arr(p.missing).map(function (m) {
        if (typeof m === 'string') return { k: m, q: m };
        return { k: m.k || m.key || '', q: m.q || m.question || m.k || '' };
      }).filter(function (m) { return m.k; });
      html += '<section class="panel st-card st-confirm"><h2 class="st-h2">🧾 تأكيد قبل التنفيذ</h2>' +
        (p.summary ? '<p class="st-summary">' + esc(p.summary) + '</p>' : '') +
        (p.intent ? '<p class="st-muted">نوع الأمر: ' + esc(p.intent) +
          (p.confidence != null ? ' · درجة الفهم: ' + esc(Math.round(Number(p.confidence) <= 1 ? Number(p.confidence) * 100 : Number(p.confidence))) + '٪' : '') + '</p>' : '') +
        (fieldRows ? '<div class="st-field-rows">' + fieldRows + '</div>' : '') +
        (missing.length
          ? '<div class="st-form"><span class="st-label">ناقص شوية بيانات — كمّلها:</span>' +
            missing.map(function (m) {
              return '<label class="st-field"><span class="st-label">' + esc(m.q) + '</span>' +
                '<input class="st-input" data-missing="' + esc(m.k) + '" autocomplete="off"></label>';
            }).join('') + '</div>'
          : '') +
        '<div class="st-row"><button type="button" class="btn primary st-grow" data-act="ai-execute">✅ نفّذ</button>' +
        '<button type="button" class="btn" data-act="ai-cancel">إلغاء</button></div></section>';
    }

    if (S.aiResult) {
      var r = S.aiResult;
      html += '<section class="panel st-card ' + (r.ok === false ? 'st-result-err' : 'st-result-ok') + '">' +
        '<h2 class="st-h2">' + (r.ok === false ? '⚠️ منفّذش' : '✅ اتنفّذ') + '</h2>' +
        '<p>' + esc(r.msg || r.message || (r.ok === false ? 'حصلت مشكلة من غير تفاصيل.' : 'تمام، الأمر اتنفذ.')) + '</p></section>' +
        credCard(S.aiCred, 'aiCred');
    }

    var log = arr(call(qa, 'log', [], [])).slice(-8).reverse();
    if (log.length) {
      html += '<section class="panel st-card"><h2 class="st-h2">🕘 آخر الأوامر</h2><ul class="st-audit">' +
        log.map(function (l) {
          if (typeof l === 'string') return '<li>' + esc(l) + '</li>';
          var txt = l.text || l.summary || l.msg || l.intent || '';
          var at = l.at || l.time || l.createdAt || '';
          return '<li><span>' + (l.ok === false ? '⚠️ ' : '') + esc(txt) + '</span>' +
            (at ? '<time>' + esc(fmtAt(at)) + '</time>' : '') + '</li>';
        }).join('') + '</ul></section>';
    }
    return html;
  }

  /* ---------- الهيكل العام ---------- */
  function tabsDef() {
    var openTasks = safe(function () {
      return tasks().filter(function (t) { return t.status !== 'done' && (isOwner() || t.assigneeId === meId()); }).length;
    }, 0);
    var defs = [];
    if (canStaff()) defs.push({ k: 'staff', t: 'الموظفين' });
    if (!isAnonymous()) {
      defs.push({ k: 'tasks', t: isOwner() ? 'المهام' : 'مهامي', badge: openTasks });
      defs.push({ k: 'chat', t: 'الشات', badge: safe(unread, 0) });
      defs.push({ k: 'ai', t: 'مساعد الأوامر 🤖' });
    }
    defs.push({ k: 'login', t: 'دخول موظف' });
    return defs;
  }
  function inner() {
    if (!QS()) {
      return '<div class="page-head"><div><h1>الموظفين والشات</h1>' +
        '<div class="desc">إدارة فريق المحل ومهامه ومحادثاته</div></div></div>' +
        missingModule('الموظفين (QStaff)');
    }
    var defs = tabsDef();
    if (!defs.some(function (d) { return d.k === S.tab; })) S.tab = defs[0].k;
    var s = session();
    var body = S.tab === 'staff' ? staffTab()
      : S.tab === 'tasks' ? tasksTab()
      : S.tab === 'chat' ? chatTab()
      : S.tab === 'ai' ? aiTab()
      : loginTab();
    return '<div class="page-head"><div><h1>الموظفين والشات</h1>' +
      '<div class="desc">فريقك ومهامه ومحادثاته ومساعد أوامر — كله من مكان واحد</div></div></div>' +
      (s
        ? '<div class="st-session-bar"><span class="st-grow">👤 داخل كـ<b>' + esc(meName()) + '</b> (<span dir="ltr">' + esc(meId()) + '</span>)</span>' +
          '<button type="button" class="btn st-logout" data-act="logout">خروج</button></div>'
        : '') +
      '<nav class="st-tabs" role="tablist" aria-label="أقسام الموظفين">' +
      defs.map(function (d) {
        return '<button type="button" role="tab" aria-selected="' + (d.k === S.tab) + '"' +
          ' class="st-tab' + (d.k === S.tab ? ' st-tab-on' : '') + '" data-act="tab" data-tab="' + esc(d.k) + '">' +
          esc(d.t) + (d.badge ? '<span class="st-badge">' + esc(d.badge) + '</span>' : '') + '</button>';
      }).join('') + '</nav>' +
      flashHtml() +
      '<div class="st-body">' + body + '</div>';
  }
  function view() {
    return '<div id="staffHub" class="st-wrap">' + safe(inner, missingModule('الموظفين')) + '</div>';
  }
  function root() { return safe(function () { return document.getElementById('staffHub'); }, null); }
  function rerender() {
    var r = root();
    if (!r) return;
    r.innerHTML = safe(inner, missingModule('الموظفين'));
    bind();
    if (S.tab === 'chat' && S.thread) {
      var box = r.querySelector('.st-bubbles');
      if (box) box.scrollTop = box.scrollHeight;
    }
  }
  function setFlash(type, text) { S.flash = { type: type, text: text }; }
  function resultFlash(res, okText) {
    if (res && res.ok === false) setFlash('err', res.msg || res.message || 'العملية منفّذتش، جرّب تاني.');
    else setFlash('ok', (res && (res.msg || res.message)) || okText);
    return !(res && res.ok === false);
  }

  /* ---------- الأفعال ---------- */
  function copyText(text, done) {
    var fallback = function () {
      safe(function () {
        var ta = document.createElement('textarea');
        ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        document.execCommand('copy'); document.body.removeChild(ta);
      });
      done();
    };
    if (window.navigator && navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, fallback);
    } else fallback();
  }
  function inputVal(r, selector) {
    var el = r && r.querySelector(selector);
    return el ? String(el.value || '').trim() : '';
  }
  function attrSel(name, val) {
    return '[' + name + '="' + String(val).replace(/["\\]/g, '\\$&') + '"]';
  }

  function onClick(ev) {
    var btn = ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!btn) return;
    var act = btn.getAttribute('data-act');
    var r = root();
    S.flash = null;

    if (act === 'tab') { S.tab = btn.getAttribute('data-tab'); rerender(); }
    else if (act === 'dismiss-flash') { rerender(); }
    else if (act === 'dismiss-cred') { S[btn.getAttribute('data-which')] = null; rerender(); }
    else if (act === 'copy-cred') {
      var cred = S[btn.getAttribute('data-which')];
      if (cred) {
        var lines = [];
        if (cred.name) lines.push('الموظف: ' + cred.name);
        if (cred.id) lines.push('ID: ' + cred.id);
        if (cred.pin) lines.push('PIN: ' + cred.pin);
        if (cred.invite) lines.push('كود الدعوة: ' + cred.invite);
        copyText(lines.join('\n'), function () { setFlash('ok', 'اتنسخت البيانات 📋 ابعتها للموظف في رسالة خاصة.'); rerender(); });
      }
    }
    else if (act === 'logout') {
      call(QS(), 'logout', [], null);
      S.thread = null; S.replyTo = null; S.tab = 'login';
      setFlash('info', isOwner()
        ? 'خرجت من حساب الموظف. الشاشة دلوقتي في وضع المالك (حسابك مسجّل).'
        : 'خرجت من حساب الموظف. عشان تدير الموظفين سجّل دخول كمالك بحسابك الأول، أو ادخل كموظف تاني.');
      rerender();
    }
    else if (act === 'toggle-status') {
      if (denyStaff('تعطيل/تفعيل موظف')) return;
      var res1 = call(QS(), 'setStatus', [btn.getAttribute('data-emp'), btn.getAttribute('data-next')], { ok: false, msg: 'تعطيل/تفعيل الموظف مش متاح في وحدة الموظفين لسه.' });
      resultFlash(res1, btn.getAttribute('data-next') === 'active' ? 'الموظف اتفعّل ✅' : 'الموظف اتعطّل، مش هيقدر يدخل.');
      rerender();
    }
    else if (act === 'reset-pin') {
      if (denyStaff('إعادة PIN موظف')) return;
      var empId = btn.getAttribute('data-emp');
      var res2 = call(QS(), 'resetPin', [empId], { ok: false, msg: 'إعادة الـPIN مش متاحة في وحدة الموظفين لسه.' });
      if (res2 && res2.ok !== false && (res2.pin || res2.newPin)) {
        S.resetCred = { id: empId, pin: res2.pin || res2.newPin, invite: '', name: empName(empId) };
        setFlash('ok', 'اتعمل PIN جديد — ابعته للموظف، القديم مبقاش شغال.');
      } else resultFlash(res2, 'اتعمل PIN جديد.');
      rerender();
    }
    else if (act === 'reset-invite') {
      if (denyStaff('إعادة كود دعوة موظف')) return;
      var empId2 = btn.getAttribute('data-emp');
      var resInv = call(QS(), 'resetInvite', [empId2], { ok: false, msg: 'إعادة كود الدعوة مش متاحة في وحدة الموظفين لسه.' });
      if (resInv && resInv.ok !== false && resInv.invite) {
        S.resetCred = { id: empId2, pin: '', invite: resInv.invite, name: empName(empId2) };
        setFlash('ok', 'اتعمل كود دعوة جديد — ابعته للموظف في رسالة خاصة. هيتطلب منه مع الـPIN أول دخول جاي على كل جهاز، والكود القديم بطل يشتغل.');
      } else resultFlash(resInv, 'اتعمل كود دعوة جديد.');
      rerender();
    }
    else if (act === 'toggle-perm') {
      if (denyStaff('تعديل صلاحيات موظف')) return;
      var eid = btn.getAttribute('data-emp'), pk = btn.getAttribute('data-perm');
      var emp = employees().filter(function (e) { return e.id === eid; })[0];
      if (emp) {
        var next = emp.perms.indexOf(pk) >= 0
          ? emp.perms.filter(function (x) { return x !== pk; })
          : emp.perms.concat([pk]);
        var res3 = call(QS(), 'setPerms', [eid, next], { ok: false, msg: 'تعديل الصلاحيات مش متاح في وحدة الموظفين لسه.' });
        resultFlash(res3, 'صلاحية «' + permTitle(pk) + '» لـ' + emp.name + (next.indexOf(pk) >= 0 ? ' اتفعّلت ✓' : ' اتلغت.'));
      }
      rerender();
    }
    else if (act === 'apply-role-perms') {
      if (denyStaff('تعديل صلاحيات موظف')) return;
      S.form.perms = rolePerms(S.form.role);
      S.form.permsTouched = false;
      setFlash('ok', 'اتطبقت افتراضيات دور «' + roleTitle(S.form.role) + '» — راجع الصلاحيات قبل الإنشاء.');
      rerender();
    }
    else if (act === 'approve-device') {
      if (denyStaff('اعتماد أجهزة الموظفين')) return;
      var res4 = call(QS(), 'approveDevice', [btn.getAttribute('data-emp'), btn.getAttribute('data-dev')],
        { ok: false, msg: 'موافقة الأجهزة مش متاحة في وحدة الموظفين لسه.' });
      resultFlash(res4, 'الجهاز اتوافق عليه، الموظف يقدر يدخل منه دلوقتي ✅');
      rerender();
    }
    else if (act === 'reject-device') {
      if (denyStaff('رفض أجهزة الموظفين')) return;
      if (QS() && typeof QS().rejectDevice === 'function') {
        resultFlash(call(QS(), 'rejectDevice', [btn.getAttribute('data-emp'), btn.getAttribute('data-dev')], null), 'طلب الجهاز اترفض.');
      } else {
        setFlash('info', 'رفض الأجهزة مش موجود في عقد وحدة الموظفين الحالي — سيب الطلب معلّق من غير موافقة، والموظف مش هيقدر يدخل من الجهاز ده.');
      }
      rerender();
    }
    else if (act === 'task-status') {
      var tid = btn.getAttribute('data-task'), st = btn.getAttribute('data-status');
      var proof = inputVal(r, attrSel('data-proof', tid));
      var res5 = call(QS(), 'setTaskStatus', [tid, st, proof], { ok: false, msg: 'تغيير حالة المهمة مش متاح لسه.' });
      resultFlash(res5, st === 'done' ? 'المهمة خلصت 🎉' : 'المهمة بقت شغالة ▶️');
      rerender();
    }
    else if (act === 'task-comment') {
      var tid2 = btn.getAttribute('data-task');
      var text = inputVal(r, attrSel('data-comment', tid2));
      if (!text) { setFlash('err', 'اكتب التعليق الأول.'); rerender(); return; }
      var res6 = call(QS(), 'commentTask', [tid2, { by: meId(), text: text }], { ok: false, msg: 'التعليق مش متاح لسه.' });
      resultFlash(res6, 'التعليق اتضاف 💬');
      rerender();
    }
    else if (act === 'open-thread') {
      var key = btn.getAttribute('data-key');
      var found = threads().filter(function (t) { return t.key === key; })[0];
      S.thread = found || { key: key, to: btn.getAttribute('data-to'), title: btn.getAttribute('data-title'), raw: null };
      S.replyTo = null; S.convertMsg = null;
      call(QS(), 'markRead', [S.thread.key, meId()], null);
      rerender();
    }
    else if (act === 'close-thread') { S.thread = null; S.replyTo = null; S.convertMsg = null; rerender(); }
    else if (act === 'reply') {
      S.replyTo = { id: btn.getAttribute('data-msg'), text: btn.getAttribute('data-text') || '' };
      rerender();
      var inp = r && r.querySelector('[data-form="chat"] [name="text"]');
      if (inp) inp.focus();
    }
    else if (act === 'reply-cancel') { S.replyTo = null; rerender(); }
    else if (act === 'convert') { S.convertMsg = btn.getAttribute('data-msg'); rerender(); }
    else if (act === 'convert-cancel') { S.convertMsg = null; rerender(); }
    else if (act === 'convert-confirm') {
      var assignee = isOwner() ? inputVal(r, '[data-convert-assignee]') : meId();
      if (!assignee) { setFlash('err', 'اختار موظف الأول — أو ضيف موظف نشط.'); rerender(); return; }
      var res7 = call(QS(), 'taskFromMessage', [S.convertMsg, { assigneeId: assignee }],
        { ok: false, msg: 'تحويل الرسالة لمهمة مش متاح في وحدة الموظفين لسه.' });
      if (resultFlash(res7, 'الرسالة اتحولت لمهمة على ' + empName(assignee) + ' 📌')) S.convertMsg = null;
      rerender();
    }
    else if (act === 'notif-read') {
      call(QS(), 'markNotificationsRead', [meId()], null);
      setFlash('ok', 'كل الإشعارات بقت مقروءة ✓');
      rerender();
    }
    else if (act === 'ai-suggest') {
      S.aiText = btn.getAttribute('data-text') || '';
      S.aiParsed = null; S.aiResult = null;
      rerender();
      var ta = r && r.querySelector('[data-form="ai"] [name="text"]');
      if (ta) ta.focus();
    }
    else if (act === 'ai-cancel') { S.aiParsed = null; setFlash('info', 'اتلغى الأمر، مفيش حاجة اتنفذت.'); rerender(); }
    else if (act === 'ai-execute') {
      if (!S.aiParsed || !QA()) { rerender(); return; }
      var parsed = safe(function () { return JSON.parse(JSON.stringify(S.aiParsed)); }, S.aiParsed);
      parsed.fields = parsed.fields || {};
      var stillMissing = [];
      arr(parsed.missing).forEach(function (m) {
        var k = typeof m === 'string' ? m : (m.k || m.key);
        if (!k) return;
        var v = inputVal(r, attrSel('data-missing', k));
        if (v) parsed.fields[k] = v;
        else stillMissing.push(typeof m === 'string' ? m : (m.q || k));
      });
      if (stillMissing.length) {
        setFlash('err', 'كمّل البيانات الناقصة الأول: ' + stillMissing.join('، '));
        rerender(); return;
      }
      var res8 = call(QA(), 'execute', [parsed, { confirmed: true }],
        { ok: false, msg: 'تنفيذ الأوامر مش متاح في مساعد الأوامر لسه.' });
      S.aiResult = (res8 && typeof res8 === 'object') ? res8 : { ok: true, msg: String(res8 || '') };
      S.aiCred = extractCred(S.aiResult);
      S.aiParsed = null;
      rerender();
    }
  }

  function onSubmit(ev) {
    var form = ev.target;
    if (!form || !form.getAttribute || !form.getAttribute('data-form')) return;
    ev.preventDefault();
    var kind = form.getAttribute('data-form');
    var fd = safe(function () { return new FormData(form); }, null);
    var get = function (n) { return fd ? String(fd.get(n) || '').trim() : ''; };
    S.flash = null;

    if (kind === 'add-emp') {
      if (!canStaff()) {
        setFlash('err', 'مش مسموح لك بـ«إدارة موظفين» — إنشاء موظف محتاج صلاحية إدارة موظفين. اطلبها من المالك.');
        rerender(); return;
      }
      var permsChecked = fd ? fd.getAll('perm').map(String) : [];
      var payload = { name: get('name'), role: get('role'), branch: get('branch'), perms: permsChecked };
      if (!payload.name) { setFlash('err', 'اكتب اسم الموظف الأول.'); rerender(); return; }
      var res = call(QS(), 'createEmployee', [payload],
        { ok: false, msg: 'إنشاء الموظفين مش متاح في وحدة الموظفين لسه.' });
      if (res && res.ok !== false) {
        S.cred = extractCred(res) || { id: '', pin: '', invite: '', name: payload.name };
        S.form = { name: '', branch: payload.branch, role: payload.role, perms: null, permsTouched: false };
        setFlash('ok', 'الموظف «' + payload.name + '» اتعمل ✅ ابعت له بيانات الدخول اللي تحت.');
      } else resultFlash(res, '');
      rerender();
    }
    else if (kind === 'login') {
      S.loginErr = ''; S.loginInfo = '';
      var id = get('id'), pin = get('pin'), invite = get('invite');
      S.loginId = id;
      if (!id || !pin) { S.loginErr = 'اكتب الـID والـPIN الاتنين.'; rerender(); return; }
      if (S.loginNeedInvite && !invite) {
        S.loginErr = 'اكتب كود الدعوة كمان — الجهاز ده محتاجه مرة واحدة كسر ثانٍ. لو مش معاك اطلب من المالك «إعادة كود دعوة».';
        rerender(); return;
      }
      /* حقل الدعوة بيتبعت دايمًا (حتى فاضي) عشان النواة تفرض السر الثاني */
      var res2 = call(QS(), 'login', [id, pin, deviceId(), { invite: invite }],
        { ok: false, msg: 'دخول الموظفين مش متاح في وحدة الموظفين لسه.' });
      if (res2 && res2.ok !== false && (res2.session || session())) {
        S.tab = 'tasks'; S.loginNeedInvite = false; S.loginId = '';
        if (res2.needsSecondSecret || res2.warning) {
          setFlash('info', 'أهلًا بيك يا ' + meName() + ' 👋 ' + (res2.warning || 'حسابك محتاج كود دعوة كسر ثانٍ — اطلبه من المالك.'));
        } else {
          setFlash('ok', 'أهلًا بيك يا ' + meName() + ' 👋 دي مهامك.' +
            (res2.secondSecretEnrolled ? ' الجهاز ده بقى موثّق، المرة الجاية هتدخل بالـPIN بس.' : ''));
        }
      } else if (res2 && res2.needSecondSecret) {
        S.loginNeedInvite = true;
        S.loginInfo = res2.msg || 'اكتب كود الدعوة كسر ثانٍ مرة واحدة على الجهاز ده، وبعدها هتدخل بالـPIN بس.';
      } else if (res2 && res2.needApproval) {
        S.loginNeedInvite = false;
        S.loginInfo = res2.msg || 'الجهاز ده جديد ومحتاج موافقة المالك الأول. اطلب منه يوافق من تبويب «الموظفين» على جهازه، وبعدين جرّب تدخل تاني.';
      } else {
        /* رسالة النواة عامة عمدًا (قفل/بيانات غلط) ومابتكشفش وجود الحساب */
        S.loginErr = (res2 && (res2.msg || res2.message)) || 'بيانات الدخول غلط — راجع الـID والـPIN وكود الدعوة لو مطلوب، وجرّب تاني.';
      }
      rerender();
    }
    else if (kind === 'task') {
      var payload2 = {
        title: get('title'), assigneeId: get('assigneeId'), priority: get('priority') || 'normal',
        due: get('due'), note: get('note'), from: meId()
      };
      if (!payload2.title || !payload2.assigneeId) { setFlash('err', 'اختار الموظف واكتب عنوان المهمة.'); rerender(); return; }
      var res3 = call(QS(), 'createTask', [payload2], { ok: false, msg: 'إنشاء المهام مش متاح لسه.' });
      resultFlash(res3, 'المهمة اتبعتت لـ' + empName(payload2.assigneeId) + ' 📌');
      rerender();
    }
    else if (kind === 'chat') {
      if (!S.thread) { rerender(); return; }
      var payload3 = {
        from: meId(), to: S.thread.to, text: get('text'),
        replyTo: S.replyTo ? S.replyTo.id : null,
        attachmentName: get('attachmentName')
      };
      if (!payload3.text) { setFlash('err', 'اكتب الرسالة الأول.'); rerender(); return; }
      var res4 = call(QS(), 'sendMessage', [payload3], { ok: false, msg: 'إرسال الرسائل مش متاح لسه.' });
      if (resultFlash(res4, 'الرسالة اتبعتت ✓')) { S.flash = null; S.replyTo = null; }
      rerender();
    }
    else if (kind === 'ai') {
      S.aiText = get('text');
      S.aiResult = null; S.aiCred = null;
      if (!S.aiText) { setFlash('err', 'اكتب الأمر الأول، أو دوس على مثال جاهز.'); rerender(); return; }
      var parsed = call(QA(), 'parse', [S.aiText], null);
      if (!parsed || typeof parsed !== 'object' || parsed.ok === false) {
        S.aiParsed = null;
        setFlash('err', (parsed && parsed.msg) || 'مفهمتش الأمر ده. جرّب صيغة أبسط أو مثال من الأمثلة الجاهزة.');
      } else {
        S.aiParsed = parsed;
        if (!parsed.intent || parsed.intent === 'unknown') {
          setFlash('info', 'مش متأكد إني فهمت الأمر — راجع البطاقة اللي تحت قبل ما تدوس «نفّذ».');
        }
      }
      rerender();
    }
  }

  function onChange(ev) {
    var el = ev.target;
    if (!el || !el.hasAttribute) return;
    var form = el.closest ? el.closest('form') : null;
    function captureForm() {
      if (!form) return;
      var nameInp = form.querySelector('[name="name"]');
      var branchInp = form.querySelector('[name="branch"]');
      if (nameInp) S.form.name = nameInp.value;
      if (branchInp) S.form.branch = branchInp.value;
    }
    function checkedPerms() {
      if (!form || !form.querySelectorAll) return arr(S.form.perms);
      return Array.prototype.slice.call(form.querySelectorAll('input[name="perm"]:checked'))
        .map(function (i) { return i.value; });
    }
    /* تعديل يدوي لصلاحية: نسجّله من غير إعادة رسم (عشان التركيز/السكرول مايضيعوش) */
    if (el.getAttribute && el.getAttribute('name') === 'perm') {
      captureForm();
      S.form.perms = checkedPerms();
      S.form.permsTouched = true;
      return;
    }
    if (!el.hasAttribute('data-role-select')) return;
    captureForm();
    var merged = mergeRolePerms(checkedPerms(), S.form.permsTouched, el.value);
    S.form.role = el.value;
    S.form.perms = merged.perms; /* null = افتراضيات الدور الجديد، أو تعديلك اليدوي زي ما هو */
    if (merged.keptManual) {
      setFlash('info', 'غيّرت الدور لـ«' + roleTitle(el.value) + '» وسبت صلاحياتك المعدّلة يدويًا زي ما هي. ' +
        'لو عايز افتراضيات الدور الجديد دوس «تطبيق افتراضيات الدور الحالي».');
    }
    rerender();
  }

  function bind() {
    var r = root();
    if (!r || r.dataset.stBound) return;
    r.dataset.stBound = '1';
    r.addEventListener('click', onClick);
    r.addEventListener('submit', onSubmit);
    r.addEventListener('change', onChange);
  }

  window.QStaffUI = {
    view: view, bind: bind,
    /* للاختبار المحلي بس: نفس دوال الواجهة من غير DOM */
    _test: { perms: perms, roles: roles, rolePerms: rolePerms, mergeRolePerms: mergeRolePerms, canStaff: canStaff, isOwner: isOwner, isAnonymous: isAnonymous, loginTab: loginTab, staffTab: staffTab }
  };
})();
