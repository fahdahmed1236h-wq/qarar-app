/* QARAR 2 — نظام Company ID محلي: ID شركة + IDs مؤقتة بأدوار وصلاحية، مهام وشات مربوطين برقم الشغل
   أمان جهاز مشترك (رادع محلي بس، مش حماية ضد استخراج localStorage):
   الـID لوحده بقى معرّف مش سر. الأعضاء الجدد/بعد إعادة الكود بياخدوا كود
   دعوة (سر ثانٍ، hash+salt بس) بيتطلب مرة واحدة على كل جهاز وبعدها الجهاز
   يتوثّق. العضو القديم من غير كود يدخل بالـID مؤقتًا مع needsSecondSecret
   وتنبيه ظاهر للمالك وزر «اعمل كود دعوة» — من غير قفل مفاجئ.
   محاولات غلط متكررة بتتقفل تصاعديًا لكل ID (محفوظة، تصمد reload)،
   والرسائل عامة ومابتكشفش وجود الـID. */
(function () {
  var KEY = 'qarar2.ids.v1', SKEY = 'qarar2.idsession', LOCK_KEY = 'qarar2.ids.lock.v1', DEV_KEY = 'qarar2.deviceId';
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }

  var ROLES = {
    manager: { label: 'مدير', desc: 'يشوف كل حاجة', nav: null },
    stock: { label: 'مخزون', desc: 'مخزون ومهام بس — من غير فلوس', nav: ['hub', 'stock', 'items-pro', 'stock-pro', 'tasks', 'notify-pro', 'search-pro', 'settings'] },
    sales: { label: 'مبيعات', desc: 'مهام وطلبات بس', nav: ['hub', 'orders', 'invoices', 'customers', 'tasks', 'notify-pro', 'search-pro', 'settings'] },
    technician: { label: 'فني', desc: 'شغلاته المسندة — مراحل وإثبات واختبارات، من غير أسعار', nav: ['hub', 'tasks', 'notify-pro', 'settings'] },
    cashier: { label: 'كاشير', desc: 'تحصيل وإيصال للمستحق في فرعه، من غير مراحل ولا أسعار تعديل', nav: ['hub', 'cashier', 'invoices', 'orders', 'customers', 'tasks', 'notify-pro', 'search-pro', 'settings'] },
    customer: { label: 'عميل', desc: 'مهمته هو والشات بتاعه بس', nav: ['tasks'] }
  };

  function blank() { return { company: null, members: [], log: [], tasks: [], chats: {}, taskChats: {} }; }
  function load() {
    try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && d.members) return d; } catch (e) {}
    return blank();
  }
  function save(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch (e) {} }
  function now() { return Date.now(); }
  function rnd(n) { var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '', b = new Uint8Array(n); crypto.getRandomValues(b); for (var i = 0; i < n; i++) s += A[b[i] % A.length]; return s; }
  function companyId() { return 'QARAR-' + rnd(4) + '-' + rnd(2); }
  var AR2EN = { 'ا': 'a', 'أ': 'a', 'إ': 'e', 'آ': 'a', 'ب': 'b', 'ت': 't', 'ث': 'th', 'ج': 'g', 'ح': 'h', 'خ': 'kh', 'د': 'd', 'ذ': 'z', 'ر': 'r', 'ز': 'z', 'س': 's', 'ش': 'sh', 'ص': 's', 'ض': 'd', 'ط': 't', 'ظ': 'z', 'ع': 'a', 'غ': 'gh', 'ف': 'f', 'ق': 'q', 'ك': 'k', 'ل': 'l', 'م': 'm', 'ن': 'n', 'ه': 'h', 'و': 'o', 'ي': 'y', 'ى': 'a', 'ة': 'a', 'ء': '', 'ئ': 'e', 'ؤ': 'o' };
  function latinize(s) { return String(s || '').split('').map(function (c) { return AR2EN[c] != null ? AR2EN[c] : c; }).join(''); }
  function memberId(name) {
    var base = latinize(String(name || '').trim().split(' ')[0]).toUpperCase().replace(/[^A-Z]/g, '');
    if (base.length < 2) base = 'USER';
    return base.slice(0, 7) + '-' + (1000 + Math.floor(Math.random() * 9000));
  }
  function logIt(d, id, name, text) { d.log.unshift({ at: now(), id: id, name: name, text: text }); d.log = d.log.slice(0, 60); }

  /* ---------- السر الثاني (كود دعوة) + قفل المحاولات ---------- */
  var lastInvite = null; /* كود جديد يظهر للمالك مرة واحدة بس */

  /* تبديل حساب (qarar:account): كود دعوة حساب ما يترسمش تحت حساب غيره،
     ولو اللوحة/النافذة/شات المهام معروضين أصلًا بنفضّي الـDOM فورًا
     ونمسح معرف الدخول والكود المكتوبين ومسودة الشات واختيار المهمة.
     تصفير ذاكرة بس — من غير أي كتابة في مخزن الحساب الجديد، ومن غير
     لمس منطق إنشاء الكود أو الجلسة (session بتعيد القراءة وتتحقق). */
  function resetAccountMemory() {
    lastInvite = null;
    try { delete window.__qTaskSel; } catch (e) { window.__qTaskSel = undefined; }
    try {
      var host = $('ownerIdsHost'); if (host) host.innerHTML = '';
      if (window.QUI && window.QUI.closeAll) window.QUI.closeAll();
      else {
        var qm = $('qmBack');
        if (qm) { qm.innerHTML = ''; if (qm.style) qm.style.display = 'none'; }
      }
      ['idInput', 'idInvite', 'chatIn'].forEach(function (id) {
        var el = $(id); if (el) el.value = '';
      });
      var lg = $('idLegacy'); if (lg) lg.checked = false;
      var err = $('idErr'); if (err) err.textContent = '';
      /* شاشة المهام/الشات المعروضة أصلًا في #view بتتفضّى لو هي الظاهرة */
      if ($('chatIn') || $('chatSend')) { var v = $('view'); if (v) v.innerHTML = ''; }
    } catch (e) {}
  }
  try {
    if (window.addEventListener) window.addEventListener('qarar:account', resetAccountMemory);
  } catch (e) {}
  function deviceId() {
    try {
      var d = localStorage.getItem(DEV_KEY);
      if (!d) { d = 'dev-' + rnd(8).toLowerCase(); localStorage.setItem(DEV_KEY, d); }
      return d;
    } catch (e) { return 'dev-unknown'; }
  }
  function hashInvite(code, salt) {
    /* SHA-256 المتزامن من نواة الموظفين لو محمّلة؛ من غيرها مانخزّنش صريح أبدًا */
    var sha = window.QStaff && window.QStaff._sha256;
    if (!sha) return null;
    var h = sha(salt + ':' + code);
    for (var i = 1; i < 1000; i++) h = sha(h + ':' + salt);
    return h;
  }
  function setInviteOn(m) {
    var code = 'INV-' + rnd(4) + '-' + rnd(4);
    var salt = rnd(16).toLowerCase();
    var h = hashInvite(code, salt);
    if (!h) return null;
    m.inviteSalt = salt; m.inviteHash = h;
    m.trustedDevices = []; /* كود جديد = توثيق الأجهزة من الأول */
    m.needsSecondSecret = false; m.secondSecretAlertAt = null;
    return code;
  }
  function inviteOk(m, code) {
    if (!m.inviteHash || !code) return false;
    var h = hashInvite(String(code).trim().toUpperCase(), m.inviteSalt || '');
    if (!h || h.length !== m.inviteHash.length) return false;
    var diff = 0;
    for (var i = 0; i < h.length; i++) diff |= h.charCodeAt(i) ^ m.inviteHash.charCodeAt(i);
    return diff === 0;
  }
  function loadLocks() {
    try { var o = JSON.parse(localStorage.getItem(LOCK_KEY) || 'null'); return (o && typeof o === 'object') ? o : {}; }
    catch (e) { return {}; }
  }
  function saveLocks(o) { try { localStorage.setItem(LOCK_KEY, JSON.stringify(o)); } catch (e) {} }
  function lockState(id) {
    var e = loadLocks()[id];
    var retry = e && e.lockUntil > now() ? Math.ceil((e.lockUntil - now()) / 1000) : 0;
    return { locked: retry > 0, retryAfterSec: retry, fails: e ? (e.fails || 0) : 0 };
  }
  function waitText(sec) {
    sec = Math.max(1, Math.ceil(sec));
    if (sec < 60) return sec + ' ثانية';
    var m = Math.floor(sec / 60), r = sec % 60;
    return m + ' دقيقة' + (r ? ' و' + r + ' ثانية' : '');
  }
  function recordFail(id) {
    var o = loadLocks(), e = o[id] || { fails: 0, lockUntil: 0, lastAt: 0 };
    e.fails = (e.fails || 0) + 1; e.lastAt = now();
    if (e.fails >= 5) e.lockUntil = now() + Math.min(30 * Math.pow(2, e.fails - 5), 900) * 1000;
    o[id] = e;
    Object.keys(o).forEach(function (k) { if (now() - (o[k].lastAt || 0) > 864e5 && !(o[k].lockUntil > now())) delete o[k]; });
    saveLocks(o);
    return lockState(id);
  }
  function clearFails(id) { var o = loadLocks(); if (o[id]) { delete o[id]; saveLocks(o); } }

  /* ---------- session ---------- */
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (!s || !s.id) return null;
      var d = load(), m = d.members.filter(function (x) { return x.id === s.id; })[0];
      if (!m) return null;
      if (m.revoked) return null;
      if (m.exp && m.exp < now()) return null;
      return { kind: 'id', id: m.id, name: m.name, role: m.role, exp: m.exp, oneTime: m.oneTime, needsSecondSecret: !m.inviteHash,
        branch: m.branchId || m.branch || '' };
    } catch (e) { return null; }
  }
  function setSession(m) { localStorage.setItem(SKEY, JSON.stringify({ id: m.id })); }
  function clearSession() { localStorage.removeItem(SKEY); }

  function memberStatus(m) {
    if (m.revoked) return { key: 'revoked', label: 'ملغي', cls: 'bad' };
    if (m.oneTime && m.usedAt) return { key: 'used', label: 'خلص (مرة واحدة)', cls: 'bad' };
    if (m.exp && m.exp < now()) return { key: 'expired', label: 'خلص', cls: 'bad' };
    if (m.exp) {
      var h = Math.round((m.exp - now()) / 36e5);
      return { key: 'live', label: h >= 24 ? Math.round(h / 24) + ' يوم باقي' : h + ' ساعة باقي', cls: 'ok' };
    }
    return { key: 'live', label: 'شغال', cls: 'ok' };
  }

  /* tryLogin(id, inviteOrOpts): opts = {invite, legacy} — legacy يعني
     «معنديش كود دعوة» وبيشتغل بس للحسابات القديمة من غير كود. */
  function tryLogin(raw, inviteOrOpts) {
    var id = String(raw || '').trim().toUpperCase();
    var invite = '', legacy = false;
    if (typeof inviteOrOpts === 'string') invite = inviteOrOpts;
    else if (inviteOrOpts && typeof inviteOrOpts === 'object') {
      invite = String(inviteOrOpts.invite || '');
      legacy = !!inviteOrOpts.legacy;
    }
    invite = invite.trim().toUpperCase();
    var d = load();
    if (!d.company) return { ok: false, error: 'مفيش ID شركة متعمل لسه. صاحب الشغل يعمله من الإعدادات.' };
    if (!id) return { ok: false, error: 'اكتب رقم الشغل.' };
    var lock = lockState(id);
    if (lock.locked) {
      return { ok: false, locked: true, retryAfterSec: lock.retryAfterSec,
        error: 'محاولات دخول غلط كتير — استنى ' + waitText(lock.retryAfterSec) + ' وجرّب تاني، وراجع الـID وكود الدعوة كويس.' };
    }
    var GENERIC = 'بيانات الدخول غلط — راجع الـID وكود الدعوة لو مطلوب.';
    function failGeneric() {
      var st = recordFail(id);
      return { ok: false, locked: st.locked, retryAfterSec: st.retryAfterSec,
        error: GENERIC + (st.locked ? ' اتقفل الدخول مؤقتًا، استنى ' + waitText(st.retryAfterSec) + ' وجرّب تاني.' : '') };
    }
    var m = d.members.filter(function (x) { return x.id === id; })[0];
    if (!m) {
      /* من غير كود ومن غير legacy: نفس طلب الكود اللي بيظهر لعضو حقيقي غير
         موثّق على الجهاز، فمفيش كشف لوجود الـID ومفيش عدّ فشل على طلب إدخال */
      if (!invite && !legacy) {
        return { ok: false, needSecondSecret: true,
          error: 'الدخول على الجهاز ده محتاج كود الدعوة كسر ثانٍ مرة واحدة — اكتبه مع الـID. لو حسابك قديم ومعندكش كود، علّم على «معنديش كود دعوة».' };
      }
      return failGeneric(); /* نفس رسالة الكود الغلط */
    }
    var dev = deviceId();
    m.trustedDevices = Array.isArray(m.trustedDevices) ? m.trustedDevices : [];
    var needsSecondSecret = !m.inviteHash;
    var enrolled = false;
    if (!needsSecondSecret) {
      var trusted = m.trustedDevices.indexOf(dev) >= 0;
      if (!trusted && !invite && !legacy) {
        /* طلب الكود بيظهر لأي ID غير موثّق على الجهاز ده من غير تأكيد وجوده:
           الواجهة بتبعت legacy صراحة للحسابات القديمة بس */
        return { ok: false, needSecondSecret: true,
          error: 'الدخول على الجهاز ده محتاج كود الدعوة كسر ثانٍ مرة واحدة — اكتبه مع الـID. لو حسابك قديم ومعندكش كود، علّم على «معنديش كود دعوة».' };
      }
      if (legacy && !invite) return failGeneric(); /* عنده كود: الـID لوحده مش كفاية */
      if (invite && !inviteOk(m, invite)) return failGeneric();
      if (!trusted && invite) { m.trustedDevices.push(dev); enrolled = true; }
    }
    var st2 = memberStatus(m);
    if (st2.key !== 'live') {
      /* الحالة بتتقال بس بعد إثبات السر (أو حساب قديم من غير سر) */
      return { ok: false, error: 'الـ ID ده خلص أو اتلغى، اطلب واحد جديد من صاحب الشغل.' };
    }
    if (needsSecondSecret) {
      m.needsSecondSecret = true;
      if (!m.secondSecretAlertAt) {
        m.secondSecretAlertAt = now();
        logIt(d, m.id, 'تنبيه للمالك', m.name + ' (' + m.id + ') دخل بالـID بس لأنه معندوش كود دعوة — اعمل له كود من لوحة الـIDs.');
      }
    }
    m.usedAt = now(); m.lastLogin = now();
    logIt(d, m.id, m.name, 'دخل برقم الشغل الساعة ' + new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) +
      (needsSecondSecret ? ' (من غير سر ثانٍ — محتاج كود دعوة)' : enrolled ? ' (اتوثّق الجهاز بكود الدعوة)' : ''));
    if (m.oneTime) m.revoked = false;
    save(d);
    clearFails(id); /* النجاح بيصفّر عداد القفل */
    setSession(m);
    return { ok: true, member: m, needsSecondSecret: needsSecondSecret, secondSecretEnrolled: enrolled,
      warning: needsSecondSecret
        ? 'دخلت بالـID القديم مؤقتًا لأن حسابك معندوش كود دعوة لسه — اطلب من صاحب الشغل يعملك كود، وبعدها هيتطلب مرة واحدة على كل جهاز.'
        : '' };
  }
  /* ---------- owner panel ---------- */
  /* أعضاء الفرع النشط + اللي بلا فرع (قدامى): إخفاء القدامى كان بيمنع
     المالك يشوفهم أو يلغيهم؛ عضو فرع تاني صريح ما يظهرش هنا (origin) */
  function myMembers(d) {
    var L = (d && d.members) || [];
    var a = '';
    try { a = window.QScope ? window.QScope.active() : (window.QStore ? window.QStore.kv('branch') : ''); } catch (e) {}
    if (!a) return L;
    return L.filter(function (m) {
      var b = '';
      try { b = window.QScope ? window.QScope.idOf(m) : (m.branchId || m.branch || ''); } catch (e) {}
      return !b || b === a;
    });
  }
  function ownerPanel() {
    var d = load();
    var MEM = myMembers(d);
    var cid = d.company;
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ID الشركة</h2><div class="spacer"></div><span class="chip gold">تنظيم مش حماية</span></div>' +
      '<div style="padding:14px">' +
      '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
      (cid
        ? '<div class="recovery" style="margin:0;flex:1;min-width:240px">' + esc(cid) + '</div><button class="btn" id="btnNewCompany">غيّره</button>'
        : '<button class="btn primary" id="btnNewCompany">اعمل ID شركتي</button>') +
      '</div>' +
      '<div class="note" style="margin-top:12px"><span>ⓘ</span><div>الـID لوحده معرّف مش سر: الأعضاء الجدد بياخدوا كود دعوة (سر ثانٍ) بيتطلب مرة واحدة على كل جهاز وبعدها الجهاز يتوثّق. العضو القديم من غير كود بيدخل مؤقتًا وبيظهر عليه تنبيه لحد ما تعمله كود. ده رادع جهاز مشترك محلي، مش حماية ضد استخراج بيانات المتصفح. لو غيّرت ID الشركة، القديم بيبطل فورًا.</div></div>' +
      (lastInvite
        ? '<div class="note" style="margin-top:12px"><span>🔑</span><div>كود دعوة <b>' + esc(lastInvite.name) + '</b> (<span dir="ltr">' + esc(lastInvite.id) + '</span>): <b dir="ltr">' + esc(lastInvite.invite) + '</b> — ابعته في رسالة خاصة، مش هيظهر تاني. هيتطلب منه مرة واحدة على كل جهاز جديد.</div></div>'
        : '') +
      '</div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>IDs مؤقتة للأشخاص</h2><div class="spacer"></div><span class="chip">' + fmt(MEM.filter(function (m) { return memberStatus(m).key === 'live'; }).length) + ' شغال</span></div>' +
      '<div style="padding:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
      '<div class="field" style="margin:0"><label>الاسم</label><input class="input" id="midName" placeholder="أحمد" style="width:150px"></div>' +
      '<div class="field" style="margin:0"><label>الدور</label><select class="input" id="midRole" style="width:200px">' +
      Object.keys(ROLES).map(function (r) { return '<option value="' + r + '">' + ROLES[r].label + ' — ' + ROLES[r].desc + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field" style="margin:0"><label>الصلاحية</label><select class="input" id="midExp" style="width:170px">' +
      '<option value="7">7 أيام</option><option value="1">يوم واحد</option><option value="0.04">ساعة</option><option value="once">مرة واحدة</option></select></div>' +
      '<button class="btn primary" id="btnNewMember">اعمل ID</button>' +
      '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الـ ID</th><th>الاسم</th><th>الدور</th><th>الصلاحية</th><th>آخر دخول</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      (MEM.length ? MEM.map(function (m) {
        var st = memberStatus(m);
        return '<tr><td class="mono" style="letter-spacing:.06em;text-transform:none;font-size:12px">' + esc(m.id) + '</td><td>' + esc(m.name) + '</td>' +
          '<td><span class="tag">' + esc(ROLES[m.role] ? ROLES[m.role].label : m.role) + '</span></td>' +
          '<td style="color:var(--muted)">' + (m.oneTime ? 'مرة واحدة' : m.exp ? (window.QAr ? window.QAr.date(m.exp) : '—') : '—') + '</td>' +
          '<td style="color:var(--dim);font-size:11.5px">' + (m.lastLogin ? new Date(m.lastLogin).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—') + '</td>' +
          '<td><span class="tag ' + st.cls + '">' + esc(st.label) + '</span>' +
          (!m.inviteHash && st.key === 'live' ? ' <span class="tag bad">⚠ من غير سر ثانٍ</span>' : '') + '</td>' +
          '<td style="white-space:nowrap">' +
          (st.key === 'live' ? '<button class="btn" data-reset-invite="' + esc(m.id) + '" style="height:26px;font-size:11px">' + (m.inviteHash ? 'إعادة كود دعوة' : 'اعمل كود دعوة') + '</button> ' : '') +
          (st.key === 'live' ? '<button class="btn" data-revoke="' + esc(m.id) + '" style="height:26px;font-size:11px">الغي</button>' : '') + '</td></tr>';
      }).join('') : '<tr><td colspan="7" style="color:var(--muted)">مفيش IDs لسه. اعمل واحد من فوق.</td></tr>') +
      '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>سجل الدخول</h2></div><div style="padding:12px 14px">' +
      (d.log.length ? d.log.slice(0, 8).map(function (l) {
        return '<div style="display:flex;gap:10px;padding:6px 0;border-bottom:1px solid var(--border);font-size:12.5px">' +
          '<span class="mono" style="color:var(--dim);letter-spacing:0">' + new Date(l.at).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }) + '</span>' +
          '<span>' + esc(l.name) + ' — ' + esc(l.text) + '</span></div>';
      }).join('') : '<div style="color:var(--muted);font-size:12.5px">مفيش دخول مسجل.</div>') +
      '</div></div>';
  }

  function bindOwner() {
    var d = load();
    var b1 = $('btnNewCompany');
    if (b1) b1.onclick = function () {
      d = load();
      d.company = companyId();
      d.members.forEach(function (m) { m.revoked = true; });
      logIt(d, d.company, 'المالك', 'عمل ID شركة جديد وألغى القديم');
      save(d); rerender();
    };
    var b2 = $('btnNewMember');
    if (b2) b2.onclick = function () {
      d = load();
      if (!d.company) { alert('اعمل ID الشركة الأول.'); return; }
      var name = ($('midName').value || '').trim() || 'موظف';
      var role = $('midRole').value, expv = $('midExp').value;
      var m = {
        id: memberId(name), name: name, role: role, created: now(),
        exp: expv === 'once' ? now() + 864e5 : now() + Number(expv) * 864e5,
        oneTime: expv === 'once', usedAt: null, revoked: false, lastLogin: null,
        branchId: (window.QScope ? window.QScope.current() : '')
      };
      var invite = setInviteOn(m);
      lastInvite = invite ? { id: m.id, name: name, invite: invite } : null;
      if (!invite) alert('اتعمل الـID، بس كود الدعوة ما اتعملش لأن وحدة الموظفين لسه ما اتحمّلتش — جرّب «اعمل كود دعوة» من الجدول بعد ما الصفحة تكمل تحميل.');
      d.members.unshift(m);
      d.tasks.push({ id: 'T-' + rnd(4), memberId: m.id, title: 'مهمة أولى لـ ' + name, status: 'مفتوحة', due: new Date(now() + 3 * 864e5).toISOString().slice(0, 10) });
      d.chats[m.id] = d.chats[m.id] || [{ from: 'owner', text: 'أهلًا ' + name + '، دي مهمتك الأولى.', at: now() }];
      logIt(d, m.id, 'المالك', 'عمل ID لـ ' + name + ' (' + ROLES[role].label + ')');
      save(d); rerender();
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-reset-invite]'), function (b) {
      b.onclick = function () {
        var d2 = load(), id = b.getAttribute('data-reset-invite');
        var m2 = d2.members.filter(function (x) { return x.id === id; })[0];
        if (!m2) return;
        var code = setInviteOn(m2);
        if (!code) { alert('كود الدعوة ما اتعملش لأن وحدة الموظفين لسه ما اتحمّلتش — استنى الصفحة تكمل وجرّب تاني.'); return; }
        lastInvite = { id: m2.id, name: m2.name, invite: code };
        logIt(d2, m2.id, 'المالك', 'عمل كود دعوة جديد لـ ' + m2.name + ' — هيتطلب مرة واحدة على كل جهاز، والقديم بطل');
        save(d2); rerender();
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-revoke]'), function (b) {
      b.onclick = function () {
        var d2 = load(), id = b.getAttribute('data-revoke');
        d2.members.forEach(function (m) { if (m.id === id) { m.revoked = true; } });
        logIt(d2, id, 'المالك', 'ألغى الـ ID');
        save(d2); rerender();
      };
    });
    function rerender() {
      var host = $('ownerIdsHost');
      if (host) { host.innerHTML = ownerPanel(); bindOwner(); }
    }
  }

  /* ---------- login pane ---------- */
  function loginPane() {
    return '<div id="pane-id" class="hidden">' +
      '<h2>دخل ID الشغل</h2>' +
      '<p class="sub">اكتب الـ ID اللي صاحب الشغل بعتهولك، وكود الدعوة أول مرة على الجهاز ده بس — بعدها الجهاز بيبقى موثّق.</p>' +
      '<form id="formId">' +
      '<div class="field"><label for="idInput">ID الشغل</label><input class="input" id="idInput" placeholder="AHMED-4821" style="font-family:var(--mono);letter-spacing:.14em;text-transform:uppercase" autocomplete="username" required></div>' +
      '<div class="field"><label for="idInvite">كود الدعوة (سر ثانٍ — مرة على كل جهاز جديد)</label><input class="input" id="idInvite" placeholder="INV-XXXX-XXXX" style="font-family:var(--mono);letter-spacing:.1em;text-transform:uppercase" autocomplete="one-time-code"></div>' +
      '<label style="display:flex;gap:8px;align-items:center;font-size:12.5px;color:var(--muted);margin:4px 0 10px"><input type="checkbox" id="idLegacy"> معنديش كود دعوة (حساب قديم) — هدخل بالـID مؤقتًا</label>' +
      '<div class="err" id="idErr"></div>' +
      '<button class="btn primary wide" type="submit" id="idBtn">دخول</button>' +
      '</form>' +
      '<div class="auth-alt"><a id="goLogin3">رجوع لتسجيل الدخول</a><span class="mono" style="letter-spacing:.08em">LOCAL</span></div>' +
      '<div class="note"><span>ⓘ</span><div>الـID لوحده مش سر — كود الدعوة هو السر الثاني وبيتوثّق بيه الجهاز مرة واحدة. المحاولات الغلط الكتير بتقفل الدخول مؤقتًا. الحساب القديم من غير كود يدخل مؤقتًا لحد ما صاحب الشغل يعمله كود.</div></div>' +
      '</div>';
  }

  function bindLogin() {
    var f = $('formId');
    if (!f) return;
    f.onsubmit = function (e) {
      e.preventDefault();
      var btn = $('idBtn'), err = $('idErr');
      err.textContent = '';
      var legacyBox = $('idLegacy');
      var r = tryLogin($('idInput').value, {
        invite: $('idInvite') ? $('idInvite').value : '',
        legacy: !!(legacyBox && legacyBox.checked)
      });
      if (!r.ok) {
        err.textContent = r.error;
        if (r.needSecondSecret && $('idInvite')) $('idInvite').focus();
        return;
      }
      btn.textContent = 'بيدخل…';
      var go = function () {
        window.QAuth.showApp({ name: r.member.name, email: r.member.id, role: r.member.role, kind: 'id', needsSecondSecret: !!r.needsSecondSecret });
      };
      if (r.warning) {
        /* رسالة الترحيل تتشاف قبل الدخول، مش تتخطف */
        err.style.color = 'var(--gold, #d8b778)';
        err.textContent = r.warning;
        setTimeout(go, 1800);
      } else setTimeout(go, 200);
    };
  }

  /* ---------- tasks + chat (per task) ---------- */
  function taskChats(d) { d.taskChats = d.taskChats || {}; return d.taskChats; }

  function tasksView(sess) {
    var d = load();
    var isOwner = !sess || sess.kind !== 'id';
    var mine = isOwner ? d.tasks : d.tasks.filter(function (t) { return t.memberId === sess.id; });
    var m = sess && sess.kind === 'id' ? d.members.filter(function (x) { return x.id === sess.id; })[0] : null;
    var idDead = m ? memberStatus(m).key !== 'live' : false;
    var tc = taskChats(d);

    if (!mine.length) {
      return '<div class="page-head"><div><h1>المهام والشات</h1><div class="desc">كل مهمة ليها شاتها لوحدها، مربوط برقم الشغل.</div></div></div>' +
        '<div class="panel"><div style="padding:26px;text-align:center;color:var(--muted)">مفيش مهام لسه.<div style="margin-top:12px"><button class="btn primary sm" data-go="teamtasks">اعمل مهمة</button></div>' +
        (isOwner ? ' اعمل مهمة من الإعدادات.' : '') + '</div></div>';
    }
    var selId = window.__qTaskSel;
    var sel = mine.filter(function (t) { return t.id === selId; })[0] || mine[0];

    var rows = mine.map(function (t) {
      var n = (tc[t.id] || []).length;
      var on = t.id === sel.id;
      return '<tr class="trow" data-task="' + esc(t.id) + '" style="cursor:pointer' + (on ? ';background:rgba(216,183,120,.07)' : '') + '">' +
        '<td>' + esc(t.title) + '</td>' +
        '<td class="mono" style="letter-spacing:.06em;text-transform:none;font-size:11.5px">' + esc(t.memberId) + '</td>' +
        '<td><span class="tag ' + (t.status === 'خلصت' ? 'ok' : 'warn') + '">' + esc(t.status) + '</span></td>' +
        '<td class="num">' + esc(window.QAr ? window.QAr.date(t.due) : t.due) + '</td>' +
        '<td class="num">' + (n ? fmt(n) : '—') + '</td></tr>';
    }).join('');

    var thread = tc[sel.id] || [];
    var closed = sel.status === 'خلصت' || idDead;
    var msgs = thread.length ? thread.map(function (c) {
      var own = (c.from === 'member');
      return '<div style="align-self:' + (own ? 'flex-end' : 'flex-start') + ';max-width:72%;background:' + (own ? 'rgba(216,183,120,.13)' : '#141C28') +
        ';border:1px solid var(--line);border-radius:10px;padding:8px 11px;font-size:12.5px">' + esc(c.text) +
        '<div class="mono" style="font-size:10px;color:var(--muted);margin-top:4px">' + (own ? 'العضو' : 'صاحب الشغل') + ' · ' +
        new Date(c.at).toLocaleString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) + '</div></div>';
    }).join('') : '<div style="color:var(--muted);font-size:12.5px">مفيش رسائل على المهمة دي لسه.</div>';

    return '<div class="page-head"><div><h1>المهام والشات</h1><div class="desc">' +
        (isOwner ? 'كل مهمة ليها شاتها لوحدها — الرسايل مربوطة بالمهمة والـ ID.' : 'مهمتك انت وشاتها — مربوطين برقم الشغل: ' + esc(sess.id)) +
        '</div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>المهام</h2><div class="spacer"></div><span class="chip">' + fmt(mine.length) + ' مهمة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المهمة</th><th>الـ ID</th><th>الحالة</th><th>التسليم</th><th>رسايل</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>' +
      '<div style="padding:10px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--muted)">دوس على أي مهمة تفتح شاتها.</div></div>' +

      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>شات: ' + esc(sel.title) + '</h2><div class="spacer"></div>' +
      '<span class="chip ' + (closed ? 'red' : 'teal') + '">' + (closed ? 'مقفول' : 'مفتوح') + '</span></div>' +
      '<div style="padding:14px;display:flex;flex-direction:column;gap:8px;max-height:300px;overflow:auto">' + msgs + '</div>' +
      (closed
        ? '<div style="padding:12px 14px;border-top:1px solid var(--line);color:var(--red);font-size:12.5px">' +
          (idDead ? 'الـ ID انتهى — الشات مقفول.' : 'المهمة خلصت — الشات مقفول.') + '</div>'
        : '<div style="padding:12px 14px;border-top:1px solid var(--line);display:flex;gap:8px">' +
          '<input class="input" id="chatIn" placeholder="اكتب رسالة على المهمة دي…" style="flex:1"><button class="btn primary" id="chatSend">ابعت</button></div>') +
      '</div>';
  }

  function bindTasks(sess) {
    var rows = document.querySelectorAll('.trow');
    for (var i = 0; i < rows.length; i++) {
      rows[i].onclick = function () {
        window.__qTaskSel = this.getAttribute('data-task');
        var v = document.getElementById('view');
        v.innerHTML = tasksView(sess);
        bindTasks(sess);
      };
    }
    var b = document.getElementById('chatSend');
    if (!b) return;
    var selId = window.__qTaskSel;
    var d0 = load();
    var mine = (!sess || sess.kind !== 'id') ? d0.tasks : d0.tasks.filter(function (t) { return t.memberId === sess.id; });
    var sel = mine.filter(function (t) { return t.id === selId; })[0] || mine[0];
    b.onclick = function () {
      if (!sel) return;
      var v = (document.getElementById('chatIn').value || '').trim();
      if (!v) return;
      var d = load();
      var tc = taskChats(d);
      tc[sel.id] = tc[sel.id] || [];
      tc[sel.id].push({ from: (sess && sess.kind === 'id') ? 'member' : 'owner', text: v, at: now() });
      save(d);
      var host = document.getElementById('view');
      host.innerHTML = tasksView(sess);
      bindTasks(sess);
    };
  }

  /* دعوة عضو من شاشة الفريق: نفس لوحة الـIDs (كود الشركة + IDs مؤقتة للأشخاص) في نافذة */
  function invite() {
    try {
      if (!window.QUI || !window.QUI.modal) { alert('الشاشة دي محتاجة المتصفح يفتح نافذة'); return; }
      window.QUI.modal({
        title: 'دعوة عضو', sub: 'كود الشركة و IDs مؤقتة للأشخاص', okText: 'تمام',
        body: ownerPanel(),
        onMount: function () { try { bindOwner(); } catch (e) {} }
      });
    } catch (e) {}
  }
  window.QIDs = {
    invite: invite,
    session: session, clear: clearSession, tryLogin: tryLogin, roles: ROLES,
    ownerPanel: ownerPanel, bindOwner: bindOwner, loginPane: loginPane, bindLogin: bindLogin,
    tasksView: tasksView, bindTasks: bindTasks, load: load, save: save, memberStatus: memberStatus
  };
})();
