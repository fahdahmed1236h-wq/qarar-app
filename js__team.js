/* QARAR 2 — الفريق: كود لكل موظف (EMP-01) + مهام بتنسب لموظف بالكود، بميعاد وأولوية ومتابعة حالة.
   كل حاجة محلية على الجهاز. مفيش إرسال ولا سيرفر. */
(function () {
  var TK = 'team.tasks', CK = 'team.codes';
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function uid(p) { return p + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 90 + 10); }
  function todayISO() { try { return window.QDay.iso(new Date()); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function arD(iso) { try { return window.QAr ? window.QAr.date(iso) : iso; } catch (e) { return iso; } }
  function store() { return window.QStore; }
  function loadK(k, def) { try { return (store().kv(k)) || def; } catch (e) { return def; } }
  function saveK(k, v) { try { store().setKv(k, v); } catch (e) {} return v; }

  /* ===== أكواد الموظفين: EMP-01، EMP-02… ثابتة ومش بتتغير لو الترتيب اتغيّر ===== */
  function codes() {
    var d = loadK(CK, { map: {}, next: 1 });
    d.map = d.map || {}; d.next = d.next || 1;
    var emps = [];
    try { emps = (window.QOps && window.QOps.employees('')) || []; } catch (e) {}
    var changed = false;
    emps.forEach(function (e) {
      if (!e || !e.id) return;
      if (!d.map[e.id]) {
        var n = d.next++;
        d.map[e.id] = 'EMP-' + (n < 10 ? '0' + n : n);
        changed = true;
      }
    });
    if (changed) saveK(CK, d);
    return d;
  }
  function codeOf(empId) { var d = codes(); return d.map[empId] || ''; }
  function empByCode(code) {
    var emps = [];
    try { emps = (window.QOps && window.QOps.employees('')) || []; } catch (e) {}
    for (var i = 0; i < emps.length; i++) { if (codeOf(emps[i].id) === code) return emps[i]; }
    return null;
  }
  function roster() {
    var emps = [];
    try { emps = (window.QOps && window.QOps.employees('')) || []; } catch (e) {}
    return emps.map(function (e) {
      return { id: e.id, name: e.name || 'موظف', role: e.role || '', status: e.status || 'شغال', code: codeOf(e.id), salary: Number(e.salary) || 0 };
    });
  }

  /* ===== المهام ===== */
  var ST = ['مطلوب', 'شغال', 'خلص'];
  function tasks() { var d = loadK(TK, { items: [] }); d.items = d.items || []; return d; }
  function saveTasks(d) { return saveK(TK, d); }
  function isLate(t) { return t.status !== 'خلص' && t.due && t.due < todayISO(); }
  function stateOf(t) { return isLate(t) ? 'متأخر' : t.status; }
  function list(filter) {
    var d = tasks();
    var items = d.items.map(function (t) {
      var e = empByCode(t.code);
      return { id: t.id, title: t.title, code: t.code, empName: e ? e.name : (t.empName || '—'), due: t.due || '', prio: t.prio || 'عادي',
        status: t.status || 'مطلوب', state: stateOf(t), at: t.at, doneAt: t.doneAt || '', note: t.note || '' };
    });
    if (filter && filter !== 'الكل') items = items.filter(function (t) { return t.state === filter; });
    items.sort(function (a, b) {
      if (a.state === 'متأخر' && b.state !== 'متأخر') return -1;
      if (b.state === 'متأخر' && a.state !== 'متأخر') return 1;
      return String(a.due || '9999').localeCompare(String(b.due || '9999'));
    });
    return items;
  }
  function add(o) {
    o = o || {};
    var title = String(o.title || '').trim();
    if (!title) return { ok: false, msg: 'اكتب عنوان المهمة' };
    var code = String(o.code || '').trim().toUpperCase();
    if (!code) return { ok: false, msg: 'اختار الموظف (الكود)' };
    var e = empByCode(code);
    if (!e) return { ok: false, msg: 'مفيش موظف بالكود ' + code };
    var d = tasks();
    var rec = { id: uid('TSK'), title: title, code: code, empName: e.name, due: o.due || '', prio: o.prio || 'عادي',
      status: 'مطلوب', at: new Date().toISOString(), note: o.note || '' };
    d.items.push(rec); saveTasks(d);
    return { ok: true, task: rec };
  }
  function setStatus(id, st) {
    var d = tasks(), t = null;
    d.items.forEach(function (x) { if (x.id === id) t = x; });
    if (!t) return { ok: false, msg: 'المهمة مش موجودة' };
    t.status = st; t.statusAt = new Date().toISOString();
    if (st === 'خلص') t.doneAt = todayISO();
    saveTasks(d);
    return { ok: true, task: t };
  }
  function remove(id) { var d = tasks(); d.items = d.items.filter(function (x) { return x.id !== id; }); saveTasks(d); return { ok: true }; }

  /* ===== تحليلات للـالمساعد الذكي ===== */
  function workload() {
    var rs = roster().filter(function (r) { return r.status !== 'مشي'; });
    var all = list('الكل');
    return rs.map(function (r) {
      var mine = all.filter(function (t) { return t.code === r.code; });
      var open = mine.filter(function (t) { return t.status !== 'خلص'; });
      return { code: r.code, name: r.name, role: r.role, open: open.length, late: mine.filter(function (t) { return t.state === 'متأخر'; }).length,
        total: mine.length };
    }).sort(function (a, b) { return b.open - a.open; });
  }
  function lateList() { return list('متأخر'); }
  function summary() {
    var all = list('الكل');
    return { total: all.length, open: all.filter(function (t) { return t.status !== 'خلص'; }).length,
      late: all.filter(function (t) { return t.state === 'متأخر'; }).length,
      done: all.filter(function (t) { return t.status === 'خلص'; }).length };
  }

  /* ===== شاشة مهام الفريق ===== */
  function view() {
    var s = summary(), items = list(window.__ttFilter || 'الكل'), rs = roster();
    var opts = rs.map(function (r) { return '<option value="' + esc(r.code) + '">' + esc(r.code + ' — ' + r.name) + '</option>'; }).join('');
    var chips = ['الكل', 'مطلوب', 'شغال', 'متأخر', 'خلص'].map(function (f) {
      var n = f === 'الكل' ? s.total : list(f).length;
      return '<button class="qchip' + ((window.__ttFilter || 'الكل') === f ? ' on' : '') + '" data-ttf="' + f + '">' + f + ' (' + fmt(n) + ')</button>';
    }).join('');
    var rows = items.map(function (t) {
      var cls = t.state === 'متأخر' ? 'bad' : (t.state === 'خلص' ? 'ok' : 'warn');
      return '<tr data-task="' + esc(t.id) + '">' +
        '<td>' + esc(t.title) + '</td>' +
        '<td><span class="mono" style="font-size:11.5px">' + esc(t.code) + '</span> ' + esc(t.empName) + '</td>' +
        '<td class="mono" style="font-size:11.5px">' + esc(t.due ? arD(t.due) : '—') + '</td>' +
        '<td>' + esc(t.prio) + '</td>' +
        '<td><span class="tag ' + cls + '">' + esc(t.state) + '</span></td>' +
        '<td style="white-space:nowrap">' +
          (t.status !== 'شغال' && t.status !== 'خلص' ? '<button class="btn sm" data-ts="شغال" data-id="' + esc(t.id) + '">ابدأ</button> ' : '') +
          (t.status !== 'خلص' ? '<button class="btn sm primary" data-ts="خلص" data-id="' + esc(t.id) + '">خلّص</button> ' : '<button class="btn sm ghost" data-ts="مطلوب" data-id="' + esc(t.id) + '">رجّع</button> ') +
          '<button class="btn sm ghost" data-tdel="' + esc(t.id) + '">حذف</button>' +
        '</td></tr>';
    }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--dim)">مفيش مهام في الفلتر ده.</td></tr>';
    return '<div class="page-head"><div><h1>مهام الفريق</h1><div class="desc">كل مهمة لمين بالكود، مستحقة إمتى، وحالتها — والمتأخر بيطلع فوق.</div></div></div>' +
      '<div class="kpis" style="margin-bottom:12px">' +
        '<div class="kpi"><div class="k">مفتوح</div><div class="v">' + fmt(s.open) + '</div></div>' +
        '<div class="kpi"><div class="k">متأخر</div><div class="v" style="color:var(--red)">' + fmt(s.late) + '</div></div>' +
        '<div class="kpi"><div class="k">خلص</div><div class="v">' + fmt(s.done) + '</div></div>' +
        '<div class="kpi"><div class="k">موظفين</div><div class="v">' + fmt(rs.length) + '</div></div>' +
      '</div>' +
      '<div class="panel" style="padding:14px;margin-bottom:12px">' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:end">' +
          '<div style="flex:2;min-width:180px"><label>المهمة</label><input class="input" id="ttTitle" placeholder="مثال: جرد رف المشروبات"></div>' +
          '<div style="flex:1;min-width:140px"><label>الموظف</label><select class="input" id="ttEmp">' + opts + '</select></div>' +
          '<div style="flex:1;min-width:130px"><label>مستحقة</label><input class="input" id="ttDue" value="' + todayISO() + '" readonly style="cursor:pointer"><div style="display:flex;gap:4px;margin-top:4px">' +
            '<button type="button" class="qchip" data-due="0">النهاردة</button><button type="button" class="qchip" data-due="1">بكرة</button><button type="button" class="qchip" data-due="3">+٣ أيام</button></div>' +
            '<div id="ttDueAr" style="font-size:11px;color:var(--dim);margin-top:4px">' + arD(todayISO()) + '</div></div>' +
          '<div style="flex:1;min-width:110px"><label>الأولوية</label><select class="input" id="ttPrio"><option>عادي</option><option>مهم</option><option>عاجل</option></select></div>' +
          '<button class="btn primary" id="ttAdd">أضف مهمة</button>' +
        '</div>' +
        '<div id="ttMsg" class="qdate-hint" style="margin-top:8px"></div>' +
      '</div>' +
      '<div class="qchips" style="margin-bottom:8px">' + chips + '</div>' +
      '<div class="panel tbl-wrap"><table class="tbl"><thead><tr><th>المهمة</th><th>لمين</th><th>مستحقة</th><th>الأولوية</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>';
  }

  function bind() {
    [].forEach.call(document.querySelectorAll('[data-due]'), function (b) {
      b.onclick = function () {
        var n = Number(b.getAttribute('data-due')) || 0, iso = todayISO(n);
        var f = document.getElementById('ttDue'); if (f) f.value = iso;
        var ar = document.getElementById('ttDueAr'); if (ar) ar.textContent = arD(iso);
        [].forEach.call(document.querySelectorAll('[data-due]'), function (x) { x.classList.remove('on'); });
        b.classList.add('on');
      };
    });
    var addBtn = document.getElementById('ttAdd');
    if (addBtn) addBtn.onclick = function () {
      var r = add({ title: (document.getElementById('ttTitle') || {}).value, code: (document.getElementById('ttEmp') || {}).value,
        due: (document.getElementById('ttDue') || {}).value, prio: (document.getElementById('ttPrio') || {}).value });
      var m = document.getElementById('ttMsg');
      if (m) { m.textContent = r.ok ? 'اتضافت مهمة لـ' + r.task.code : r.msg; m.className = 'qdate-hint ' + (r.ok ? 'ok' : 'bad'); }
      if (r.ok) window.QShell.go('teamtasks');
    };
    [].forEach.call(document.querySelectorAll('[data-ts]'), function (b) {
      b.onclick = function () { setStatus(b.getAttribute('data-id'), b.getAttribute('data-ts')); window.QShell.go('teamtasks'); };
    });
    [].forEach.call(document.querySelectorAll('[data-tdel]'), function (b) {
      b.onclick = function () { remove(b.getAttribute('data-tdel')); window.QShell.go('teamtasks'); };
    });
    [].forEach.call(document.querySelectorAll('[data-ttf]'), function (b) {
      b.onclick = function () { window.__ttFilter = b.getAttribute('data-ttf'); window.QShell.go('teamtasks'); };
    });
  }

  /* ===== شاشة الموظف: يشوف مهامه بس ===== */
  function viewMine(code) {
    var c = String(code || window.__myCode || '').trim().toUpperCase();
    window.__myCode = c;
    var e = c ? empByCode(c) : null;
    var mine = c ? list('الكل').filter(function (t) { return t.code === c; }) : [];
    var body = c && e
      ? (mine.length ? mine.map(function (t) {
          return '<div class="panel" style="padding:12px;margin-bottom:8px;display:flex;gap:10px;align-items:center;justify-content:space-between">' +
            '<div><b>' + esc(t.title) + '</b><div style="font-size:11.5px;color:var(--dim)">مستحقة ' + esc(t.due ? arD(t.due) : '—') + ' · ' + esc(t.prio) + '</div></div>' +
            '<div style="display:flex;gap:6px;align-items:center"><span class="tag ' + (t.state === 'متأخر' ? 'bad' : t.state === 'خلص' ? 'ok' : 'warn') + '">' + esc(t.state) + '</span>' +
            (t.status !== 'خلص' ? '<button class="btn sm primary" data-my="' + esc(t.id) + '">خلصتها</button>' : '') + '</div></div>';
        }).join('') : '<div class="panel" style="padding:16px;text-align:center;color:var(--dim)">مفيش مهام عليك دلوقتي.</div>')
      : (c ? '<div class="panel" style="padding:16px;text-align:center;color:var(--red)">مفيش موظف بالكود ' + esc(c) + '</div>' : '');
    return '<div class="page-head"><div><h1>مهامي</h1><div class="desc">اكتب كودك (زي EMP-01) وشوف اللي عليك وعلّم «خلصتها».</div></div></div>' +
      '<div class="panel" style="padding:14px;margin-bottom:12px"><div style="display:flex;gap:8px;align-items:end">' +
        '<div style="flex:1"><label>كود الموظف</label><input class="input" id="myCode" placeholder="EMP-01" value="' + esc(c) + '"></div>' +
        '<button class="btn primary" id="myGo">اعرض مهامي</button></div>' +
        (e ? '<div class="qdate-hint ok" style="margin-top:8px">' + esc(e.name) + ' — ' + esc(e.role || 'موظف') + ' · ' + esc(c) + '</div>' : '') +
      '</div>' + body;
  }
  function bindMine() {
    var g = document.getElementById('myGo');
    if (g) g.onclick = function () { window.__myCode = (document.getElementById('myCode') || {}).value; window.QShell.go('mytasks'); };
    var inp = document.getElementById('myCode');
    if (inp) inp.onkeydown = function (ev) { if (ev.key === 'Enter') { window.__myCode = inp.value; window.QShell.go('mytasks'); } };
    [].forEach.call(document.querySelectorAll('[data-my]'), function (b) {
      b.onclick = function () { setStatus(b.getAttribute('data-my'), 'خلص'); window.QShell.go('mytasks'); };
    });
  }

  window.QTeam = {
    codes: codes, roster: roster, codeOf: codeOf, empByCode: empByCode,
    list: list, add: add, setStatus: setStatus, remove: remove, summary: summary, workload: workload, lateList: lateList,
    view: view, bind: bind, viewMine: viewMine, bindMine: bindMine
  };
})();
