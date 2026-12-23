/* QARAR 2 — نظام Company ID محلي: ID شركة + IDs مؤقتة بأدوار وصلاحية، مهام وشات مربوطين برقم الشغل */
(function () {
  var KEY = 'qarar2.ids.v1', SKEY = 'qarar2.idsession';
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

  /* ---------- session ---------- */
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SKEY) || 'null');
      if (!s || !s.id) return null;
      var d = load(), m = d.members.filter(function (x) { return x.id === s.id; })[0];
      if (!m) return null;
      if (m.revoked) return null;
      if (m.exp && m.exp < now()) return null;
      return { kind: 'id', id: m.id, name: m.name, role: m.role, exp: m.exp, oneTime: m.oneTime, branch: m.branchId || '' };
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

  function tryLogin(raw) {
    var id = String(raw || '').trim().toUpperCase();
    var d = load();
    if (!d.company) return { ok: false, error: 'مفيش ID شركة متعمل لسه. صاحب الشغل يعمله من الإعدادات.' };
    if (!id) return { ok: false, error: 'اكتب رقم الشغل.' };
    var m = d.members.filter(function (x) { return x.id === id; })[0];
    if (!m) return { ok: false, error: 'الـ ID ده مش موجود. اتأكد من الحروف والأرقام.' };
    var st = memberStatus(m);
    if (st.key !== 'live') return { ok: false, error: 'الـ ID ده خلص، اطلب واحد جديد من صاحب الشغل.' };
    m.usedAt = now(); m.lastLogin = now();
    logIt(d, m.id, m.name, 'دخل برقم الشغل الساعة ' + new Date().toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' }));
    if (m.oneTime) m.revoked = false;
    save(d);
    setSession(m);
    return { ok: true, member: m };
  }

  /* ---------- owner panel ---------- */
  /* عزل الفروع: قايمة الموظفين بتاعة الفرع النشط بس */
  function myMembers(d) {
    var L = (d && d.members) || [];
    if (!window.QScope) return L;
    try { return window.QScope.filter(L); } catch (e) { return L; }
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
      '<div class="note" style="margin-top:12px"><span>ⓘ</span><div>نسخة تجريبية — الـ ID ده للتنظيم مش حماية، أي حد معاه الـ ID يقدر يدخل. لو غيّرته، القديم بيبطل فورًا.</div></div>' +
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
          '<td><span class="tag ' + st.cls + '">' + esc(st.label) + '</span></td>' +
          '<td>' + (st.key === 'live' ? '<button class="btn" data-revoke="' + esc(m.id) + '" style="height:26px;font-size:11px">الغي</button>' : '') + '</td></tr>';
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
      d.members.unshift(m);
      d.tasks.push({ id: 'T-' + rnd(4), memberId: m.id, title: 'مهمة أولى لـ ' + name, status: 'مفتوحة', due: new Date(now() + 3 * 864e5).toISOString().slice(0, 10) });
      d.chats[m.id] = d.chats[m.id] || [{ from: 'owner', text: 'أهلًا ' + name + '، دي مهمتك الأولى.', at: now() }];
      logIt(d, m.id, 'المالك', 'عمل ID لـ ' + name + ' (' + ROLES[role].label + ')');
      save(d); rerender();
    };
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
      '<p class="sub">اكتب الـ ID اللي صاحب الشغل بعتهولك — من غير اسم ولا باسورد.</p>' +
      '<form id="formId">' +
      '<div class="field"><label for="idInput">ID الشغل</label><input class="input" id="idInput" placeholder="AHMED-4821" style="font-family:var(--mono);letter-spacing:.14em;text-transform:uppercase" autocomplete="off" required></div>' +
      '<div class="err" id="idErr"></div>' +
      '<button class="btn primary wide" type="submit" id="idBtn">دخول</button>' +
      '</form>' +
      '<div class="auth-alt"><a id="goLogin3">رجوع لتسجيل الدخول</a><span class="mono" style="letter-spacing:.08em">TRIAL · LOCAL</span></div>' +
      '<div class="note"><span>ⓘ</span><div>نسخة تجريبية: الـ ID للتنظيم مش حماية — أي حد معاه الـ ID يقدر يدخل، والأدوار بتنظّم الشاشات على نفس الجهاز.</div></div>' +
      '</div>';
  }

  function bindLogin() {
    var f = $('formId');
    if (!f) return;
    f.onsubmit = function (e) {
      e.preventDefault();
      var btn = $('idBtn'), err = $('idErr');
      err.textContent = '';
      var r = tryLogin($('idInput').value);
      if (!r.ok) { err.textContent = r.error; return; }
      btn.textContent = 'بيدخل…';
      setTimeout(function () { window.QAuth.showApp({ name: r.member.name, email: r.member.id, role: r.member.role, kind: 'id' }); }, 200);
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
