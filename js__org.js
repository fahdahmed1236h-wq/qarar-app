/* QARAR 2 — طبقة التنظيم: الموظفين والشغل.
   كانت ناقصة تمامًا: شاشات «الموظفين» و«شغلي» و«مكسب الموظفين» كانت بتنادي QOps ومفيش QOps.
   هنا المصدر الحقيقي: employees + work في المخزن المحلي، وكل رقم (شغل منجز، قيمة، مرتب) بيتحسب منهم. */
(function () {
  function load(k, dflt) { try { var v = window.QStore.kv(k); return v || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function nowIso() { return new Date().toISOString(); }
  function todayISO() { return window.QDay.iso(); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }

  function empDb() { var d = load('org.employees', { items: [] }); d.items = d.items || []; return d; }
  function workDb() { var d = load('org.work', { items: [] }); d.items = d.items || []; return d; }

  /* عزل الفروع (Origin): لو QScope مربوط، طلب فرع معيّن بيرجّع بتاعه بس.
     لو مش مربوط لسه (ملف هوية عند المنسق)، السلوك القديم يفضل: السجلات
     اللي من غير فرع ما تختفيش من أي عرض. */
  function empBranch(e) { try { return window.QScope ? window.QScope.idOf(e) : (e && (e.bid || e.branchId)) || ''; } catch (x) { return (e && e.bid) || ''; } }
  function activeBranch() { try { return window.QScope ? window.QScope.active() : ''; } catch (e) { return ''; } }
  function scopeBid(bid) { return bid === '*' ? '' : (bid || activeBranch()); }
  function employees(bid) {
    if (!window.QScope) return empDb().items.filter(function (e) { return !bid || bid === '*' || e.bid === bid || !e.bid; });
    var b = scopeBid(bid);
    return empDb().items.filter(function (e) { return !b || empBranch(e) === b; });
  }
  function work(bid) {
    var rows = !window.QScope
      ? workDb().items.filter(function (w) { return !bid || bid === '*' || w.bid === bid || !w.bid; })
      : workDb().items.filter(function (w) { var b = scopeBid(bid); return !b || empBranch(w) === b; });
    return rows.sort(function (a, b2) { return new Date(b2.at) - new Date(a.at); });
  }
  /* التوثيق اللي مكسب الموظفين بيعتمد عليه */
  function loadFor(bid) { return { employees: employees(bid), work: work(bid), clients: clients() }; }
  function load2() { return loadFor(''); }
  function clients() {
    var out = {};
    try {
      (window.QRetail.invoices() || []).forEach(function (i) { if (i.client && i.client !== 'عميل نقدي') out[i.client] = 1; });
    } catch (e) {}
    return Object.keys(out);
  }
  function stats() {
    var w = work('');
    return { employees: employees('').length, open: w.filter(function (x) { return x.status !== 'خلص'; }).length,
      done: w.filter(function (x) { return x.status === 'خلص'; }).length };
  }

  function addEmployee(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الموظف' };
    var d = empDb();
    var rec = { id: uid('EM'), name: name, role: o.role || 'موظف', dept: o.dept || '', salary: num(o.salary),
      commissionPct: num(o.commissionPct), phone: o.phone || '', hire: o.hire || '',
      status: o.status || 'شغال', active: (o.status || 'شغال') !== 'مشي',
      shift: o.shift || 'شيفت واحد', shiftFrom: o.shiftFrom || '٩:٠٠ ص', shiftTo: o.shiftTo || '٥:٠٠ م',
      workdays: o.workdays || 'السبت — الخميس', at: nowIso(),
      bid: (window.QScope ? (window.QScope.match(o.bid) || window.QScope.current()) : String(o.bid || '')) };
    d.items.push(rec); save('org.employees', d);
    return { ok: true, emp: rec };
  }

  /* ===== حضور اليوم: حاضر/غايب/متأخر + كام شيفت اشتغل ===== */
  function attDb() { var d = load('org.attendance', { days: {} }); d.days = d.days || {}; return d; }
  function attGet(date, empId) {
    var d = attDb(); var day = d.days[date] || {};
    return day[empId] || null;
  }
  function attSet(date, empId, rec) {
    var d = attDb(); d.days[date] = d.days[date] || {};
    d.days[date][empId] = rec; save('org.attendance', d); return rec;
  }
  /* أجر اليوم من المرتب ونظام الشيفت (٢٦ يوم شغل في الشهر) */
  function dayRate(e) { return Math.round(num(e.salary) / 26); }
  function shiftRate(e) { var s = e.shift === 'شيفتين' ? 2 : 1; return Math.round(dayRate(e) / s); }
  function todayReport() {
    var t = todayISO();
    var list = employees('').filter(function (e) { return e.status !== 'مشي'; });
    var out = { total: list.length, present: 0, absent: 0, late: 0, twoShifts: 0, oneShift: 0, none: 0, due: 0 };
    list.forEach(function (e) {
      var a = attGet(t, e.id);
      if (!a) { out.none++; return; }
      if (a.status === 'غايب') { out.absent++; return; }
      out.present++;
      if (a.status === 'متأخر') out.late++;
      if (num(a.shifts) >= 2) { out.twoShifts++; out.due += dayRate(e); }
      else { out.oneShift++; out.due += shiftRate(e); }
    });
    return out;
  }
  function saveEmp(rec) {
    var d = empDb();
    var i = d.items.map(function (x) { return x.id; }).indexOf(rec.id);
    if (i < 0) d.items.push(rec); else d.items[i] = rec;
    save('org.employees', d); return rec;
  }
  function setActive(id, on) {
    var d = empDb(), e = d.items.filter(function (x) { return x.id === id; })[0];
    if (!e) return { ok: false, msg: 'الموظف مش موجود' };
    e.active = !!on; save('org.employees', d); return { ok: true, emp: e };
  }
  function addWork(o) {
    o = o || {};
    var title = String(o.title || '').trim();
    if (!title) return { ok: false, msg: 'اكتب اسم الشغلانة' };
    var d = workDb();
    var rec = { id: uid('WK'), title: title, empId: o.empId || '', value: num(o.value), status: 'مفتوح', at: nowIso() };
    d.items.push(rec); save('org.work', d);
    return { ok: true, work: rec };
  }
  function setWorkStatus(id, status) {
    var d = workDb(), w = d.items.filter(function (x) { return x.id === id; })[0];
    if (!w) return { ok: false, msg: 'الشغلانة مش موجودة' };
    w.status = status; w.statusAt = nowIso(); save('org.work', d);
    return { ok: true, work: w };
  }

  function head(t, d) { return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + esc(d) + '</div></div></div>'; }

  function viewEmployees() {
    var list = employees('');
    var w = work('');
    var rows = list.map(function (e) {
      var mine = w.filter(function (x) { return x.empId === e.id; });
      var doneV = mine.filter(function (x) { return x.status === 'خلص'; }).reduce(function (a, x) { return a + num(x.value); }, 0);
      var _code = (window.QTeam && window.QTeam.codeOf) ? window.QTeam.codeOf(e.id) : '';
      return '<tr><td>' + esc(e.name) + (_code ? ' <span class="mono" style="font-size:11px;color:var(--dim);border:1px solid var(--line);border-radius:5px;padding:1px 4px">' + esc(_code) + '</span>' : '') + '</td><td>' + esc(e.role) + '</td>' +
        '<td class="num">' + money(e.salary) + '</td><td class="num">' + fmt(e.commissionPct) + '٪</td>' +
        '<td class="num">' + fmt(mine.filter(function (x) { return x.status === 'خلص'; }).length) + '</td>' +
        '<td class="num">' + money(doneV) + '</td>' +
        '<td>' + (e.status === 'مشي' ? '<span class="tag bad">مشي</span>' : e.status === 'إجازة' ? '<span class="tag warn">إجازة</span>' : '<span class="tag ok">شغال</span>') + '</td>' +
        '<td style="font-size:11.5px">' + esc(e.shift || 'شيفت واحد') + '<div style="color:var(--dim)">' + esc((e.shiftFrom || '') + ' — ' + (e.shiftTo || '')) + '</div></td>' +
        '<td>' + (function () {
          var a = attGet(todayISO(), e.id);
          var cur = a ? a.status + (num(a.shifts) >= 2 ? ' · شيفتين' : ' · شيفت') : 'مسجلش';
          return '<div style="font-size:11.5px;margin-bottom:4px">' + esc(cur) + '</div>' +
            '<button class="btn sm" data-att="' + e.id + '" data-st="حاضر">حاضر</button> ' +
            '<button class="btn sm" data-att="' + e.id + '" data-st="متأخر">متأخر</button> ' +
            '<button class="btn sm" data-att="' + e.id + '" data-st="غايب">غايب</button> ' +
            '<button class="btn sm ghost" data-att="' + e.id + '" data-st="شيفتين">خلّص شيفتين</button>';
        })() + '</td>' +
        '<td><button class="btn sm ghost" data-emp-toggle="' + e.id + '">' + (e.status === 'مشي' ? 'رجّعه' : 'وقّفه') + '</button></td></tr>';
    }).join('');
    var opt = list.filter(function (e) { return e.active !== false; })
      .map(function (e) { return '<option value="' + esc(e.id) + '">' + esc(e.name) + '</option>'; }).join('');
    setTimeout(function () {
      var b = document.getElementById('empAdd');
      if (b) b.onclick = function () {
        var r = addEmployee({ name: (document.getElementById('empName') || {}).value, role: (document.getElementById('empRole') || {}).value,
          salary: (document.getElementById('empSalary') || {}).value, commissionPct: (document.getElementById('empComm') || {}).value });
        var m = document.getElementById('empMsg');
        if (m) { m.textContent = r.ok ? 'اتضاف: ' + r.emp.name : r.msg; m.className = 'qdate-hint ' + (r.ok ? 'ok' : 'bad'); }
        if (r.ok) window.QShell.go('employees');
      };
      [].forEach.call(document.querySelectorAll('[data-att]'), function (x) {
        x.onclick = function () {
          var id = x.getAttribute('data-att'), st = x.getAttribute('data-st');
          var e = employees('').filter(function (y) { return y.id === id; })[0];
          var prev = attGet(todayISO(), id) || {};
          if (st === 'شيفتين') { attSet(todayISO(), id, { status: prev.status || 'حاضر', shifts: 2, at: nowIso() }); }
          else { attSet(todayISO(), id, { status: st, shifts: num(prev.shifts) || (st === 'غايب' ? 0 : 1), at: nowIso() }); }
          window.QShell.go('employees');
        };
      });
      var impBtn = document.getElementById('empImport');
      if (impBtn) impBtn.onclick = function () { if (window.QIO) window.QIO.open('employees'); };
      [].forEach.call(document.querySelectorAll('[data-emp-toggle]'), function (x) {
        x.onclick = function () {
          var id = x.getAttribute('data-emp-toggle');
          var e = employees('').filter(function (y) { return y.id === id; })[0];
          setActive(id, !(e && e.active !== false));
          window.QShell.go('employees');
        };
      });
    }, 30);
    var R = todayReport();
    return '<div class="page-head"><div><h1>الموظفين</h1><div class="desc">الاسم والدور والمرتب والشيفت — ونفس البيانات هي اللي مكسب الموظفين بيحسب منها</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" id="empImport">استيراد إكسل</button></div></div>' +
      '<div class="panel" style="padding:14px;margin-bottom:12px"><div class="panel-head" style="padding:0 0 10px"><h2>يوم ' + esc(arD(new Date().toISOString())) + '</h2><div class="spacer"></div><span class="chip">' + fmt(R.total) + ' موظف</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px">' +
      '<div class="kpi"><div class="k"><span>حاضر</span></div><div class="v num">' + fmt(R.present) + '</div></div>' +
      '<div class="kpi"><div class="k"><span>غايب</span></div><div class="v num">' + fmt(R.absent) + '</div></div>' +
      '<div class="kpi"><div class="k"><span>متأخر</span></div><div class="v num">' + fmt(R.late) + '</div></div>' +
      '<div class="kpi"><div class="k"><span>خلّص شيفتين</span></div><div class="v num">' + fmt(R.twoShifts) + '</div></div>' +
      '<div class="kpi"><div class="k"><span>لسه مسجلش</span></div><div class="v num">' + fmt(R.none) + '</div></div>' +
      '<div class="kpi"><div class="k"><span>أجر اليوم المستحق</span></div><div class="v num">' + money(R.due) + '</div></div>' +
      '</div></div>' +
      '<div class="panel" style="padding:14px"><div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr auto;gap:8px;align-items:end">' +
      '<label><div class="fl">اسم الموظف</div><input class="input" id="empName"></label>' +
      '<label><div class="fl">الدور</div><input class="input" id="empRole" value="موظف"></label>' +
      '<label><div class="fl">المرتب الشهري</div><input class="input num" id="empSalary" value="0" inputmode="decimal"></label>' +
      '<label><div class="fl">نسبة من الشغل ٪</div><input class="input num" id="empComm" value="0" inputmode="decimal"></label>' +
      '<button class="btn sm primary" id="empAdd">ضيف موظف</button></div>' +
      '<div id="empMsg" class="qdate-hint"></div></div>' +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>الفريق</h2><div class="spacer"></div><span class="chip">' + fmt(list.length) + '</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الاسم</th><th>الدور</th><th>المرتب</th><th>النسبة</th><th>شغل خلص</th><th>قيمته</th><th>الحالة</th><th>الشيفت</th><th>حضور اليوم</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="10" style="padding:14px;color:var(--text-2)">مفيش موظفين مسجلين. ضيف أول موظف من الفورم فوق، أو استورد ملف إكسل.</td></tr>') +
      '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:12px;padding:14px"><b>شغلانة جديدة</b>' +
      '<div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:end;margin-top:8px">' +
      '<label><div class="fl">الشغلانة</div><input class="input" id="wkTitle"></label>' +
      '<label><div class="fl">الموظف</div><select class="input" id="wkEmp">' + (opt || '<option value="">—</option>') + '</select></label>' +
      '<label><div class="fl">قيمتها</div><input class="input num" id="wkValue" value="0" inputmode="decimal"></label>' +
      '<button class="btn sm primary" id="wkAdd">ضيف</button></div>' +
      '<div id="wkMsg" class="qdate-hint"></div></div>' +
      '<script>0</script>';
  }

  function viewWork() {
    var w = work('');
    var list = employees('');
    var nameOf = function (id) { var e = list.filter(function (x) { return x.id === id; })[0]; return e ? e.name : '—'; };
    var open = w.filter(function (x) { return x.status !== 'خلص'; });
    var done = w.filter(function (x) { return x.status === 'خلص'; });
    var rows = w.map(function (x) {
      return '<tr><td>' + esc(x.title) + '</td><td>' + esc(nameOf(x.empId)) + '</td><td class="num">' + money(x.value) + '</td>' +
        '<td>' + (x.status === 'خلص' ? '<span class="tag ok">خلص</span>' : '<span class="tag warn">مفتوح</span>') + '</td>' +
        '<td class="mono" style="font-size:11.5px">' + esc(arD(x.at)) + '</td>' +
        '<td>' + (x.status === 'خلص' ? '<button class="btn sm ghost" data-wk-open="' + x.id + '">رجّعه مفتوح</button>'
          : '<button class="btn sm" data-wk-done="' + x.id + '">خلّصه</button>') + '</td></tr>';
    }).join('');
    setTimeout(function () {
      [].forEach.call(document.querySelectorAll('[data-wk-done]'), function (b) {
        b.onclick = function () { setWorkStatus(b.getAttribute('data-wk-done'), 'خلص'); window.QShell.go('work'); };
      });
      [].forEach.call(document.querySelectorAll('[data-wk-open]'), function (b) {
        b.onclick = function () { setWorkStatus(b.getAttribute('data-wk-open'), 'مفتوح'); window.QShell.go('work'); };
      });
      var ab = document.getElementById('wkAdd2');
      if (ab) ab.onclick = function () {
        var r = addWork({ title: (document.getElementById('wkTitle2') || {}).value, empId: (document.getElementById('wkEmp2') || {}).value,
          value: (document.getElementById('wkValue2') || {}).value });
        var m = document.getElementById('wkMsg2');
        if (m) { m.textContent = r.ok ? 'اتضافت' : r.msg; m.className = 'qdate-hint ' + (r.ok ? 'ok' : 'bad'); }
        if (r.ok) window.QShell.go('work');
      };
    }, 30);
    var opt = list.filter(function (e) { return e.active !== false; })
      .map(function (e) { return '<option value="' + esc(e.id) + '">' + esc(e.name) + '</option>'; }).join('');
    return head('شغلي', 'كل شغلانة مربوطة بموظف وقيمة — والمنجز منها هو اللي مكسب الموظفين بيحسب عليه') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<div class="kpi"><div class="k"><span class="mono">شغل مفتوح</span></div><div class="v num">' + fmt(open.length) + '</div><div class="d">لسه شغال</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">خلص</span></div><div class="v num">' + fmt(done.length) + '</div><div class="d">منجز</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">قيمة المنجز</span></div><div class="v num">' + money(done.reduce(function (a, x) { return a + num(x.value); }, 0)) + '</div><div class="d">اللي اتحسب عليه النسبة</div></div></div>' +
      '<div class="panel" style="padding:14px;margin-top:12px"><b>شغلانة جديدة</b>' +
      '<div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:end;margin-top:8px">' +
      '<label><div class="fl">الشغلانة</div><input class="input" id="wkTitle2"></label>' +
      '<label><div class="fl">الموظف</div><select class="input" id="wkEmp2">' + (opt || '<option value="">—</option>') + '</select></label>' +
      '<label><div class="fl">قيمتها</div><input class="input num" id="wkValue2" value="0" inputmode="decimal"></label>' +
      '<button class="btn sm primary" id="wkAdd2">ضيف</button></div>' +
      '<div id="wkMsg2" class="qdate-hint"></div></div>' +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>الشغل</h2><div class="spacer"></div><span class="chip">' + fmt(w.length) + '</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الشغلانة</th><th>الموظف</th><th>القيمة</th><th>الحالة</th><th>التاريخ</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" style="padding:14px;color:var(--text-2)">مفيش شغل مسجل لسه.</td></tr>') + '</tbody></table></div></div>';
  }

  /* العملاء: رصيد كل عميل من فواتيره الحقيقية */
  function viewCrm() {
    var by = {};
    try {
      (window.QRetail.invoices() || []).forEach(function (i) {
        if (!i.client) return;
        by[i.client] = by[i.client] || { client: i.client, count: 0, total: 0, paid: 0, due: 0, last: i.at };
        var st = window.QDocs ? window.QDocs.clientStatement(i.client) : null;
        if (st) { by[i.client].count = st.invoices.length; by[i.client].total = st.total; by[i.client].paid = st.paid; by[i.client].due = st.due; }
        if (String(i.at) > String(by[i.client].last)) by[i.client].last = i.at;
      });
    } catch (e) {}
    /* أقدم فاتورة لسه عليها فلوس — بتفرّق في التحصيل */
    var todayMs = new Date().setHours(0, 0, 0, 0);
    try {
      (window.QRetail.invoices() || []).forEach(function (i) {
        var c = by[i.client];
        if (!c || !window.QDocs) return;
        var d = window.QDocs.invoiceDue(i);
        if (!(d > 0.004)) return;
        var age = Math.max(0, Math.round((todayMs - new Date(i.at).setHours(0, 0, 0, 0)) / 86400000));
        if (c.oldest == null || age > c.oldest) c.oldest = age;
      });
    } catch (e) {}
    var list = Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.due - a.due; });
    var rows = list.map(function (c) {
      var late = c.due > 0.004 && c.oldest != null && c.oldest >= 30;
      var ageTxt = (c.due > 0.004 && c.oldest != null) ? (c.oldest === 0 ? 'النهاردة' : 'من ' + fmt(c.oldest) + ' يوم') : '—';
      return '<tr><td>' + esc(c.client) + '</td><td class="num">' + fmt(c.count) + '</td><td class="num">' + money(c.total) + '</td>' +
        '<td class="num">' + money(c.paid) + '</td><td class="num">' + money(c.due) + '</td>' +
        '<td class="num"' + (late ? ' style="color:var(--red)"' : '') + '>' + ageTxt + '</td>' +
        '<td class="mono" style="font-size:11.5px">' + esc(arD(c.last)) + '</td>' +
        '<td>' + (c.due > 0.004 ? '<button class="btn sm" data-alloc="' + esc(c.client) + '">دفعة</button>' : '') + '</td></tr>';
    }).join('');
    var dueAll = list.reduce(function (a, c) { return a + c.due; }, 0);
    return head('العملاء', 'كل عميل وفواتيره والمتبقي عليه — محسوب من الفواتير المسجلة') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<div class="kpi"><div class="k"><span class="mono">عملاء</span></div><div class="v num">' + fmt(list.length) + '</div><div class="d">لهم فواتير</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">مستحق</span></div><div class="v num">' + money(dueAll) + '</div><div class="d">على العملاء</div></div></div>' +
      '<div class="panel" style="margin-top:12px"><div class="tbl-wrap"><table><thead><tr><th>العميل</th><th>فواتير</th><th>إجمالي</th><th>مدفوع</th><th>متبقي</th><th>أقدم مستحق</th><th>آخر فاتورة</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="8" style="padding:14px;color:var(--text-2)">مفيش عملاء لسه — أول فاتورة باسم عميل بتسجله.</td></tr>') +
      '</tbody></table></div></div>';
  }

  function bind(route) {
    if (route === 'customers') {
      document.querySelectorAll('[data-alloc]').forEach(function (b) {
        b.onclick = function () {
          var c = b.getAttribute('data-alloc');
          try { if (window.QPanels && window.QPanels.open) window.QPanels.open('alloc', { client: c }); } catch (e) {}
        };
      });
    }
    if (route === 'employees') {
      var b = document.getElementById('wkAdd');
      if (b) b.onclick = function () {
        var r = addWork({ title: (document.getElementById('wkTitle') || {}).value, empId: (document.getElementById('wkEmp') || {}).value,
          value: (document.getElementById('wkValue') || {}).value });
        var m = document.getElementById('wkMsg');
        if (m) { m.textContent = r.ok ? 'اتضافت' : r.msg; m.className = 'qdate-hint ' + (r.ok ? 'ok' : 'bad'); }
        if (r.ok) window.QShell.go('employees');
      };
    }
  }

  window.QOps = { load: load2, loadFor: loadFor, stats: stats, viewEmployees: viewEmployees, viewWork: viewWork, viewCrm: viewCrm, bind: bind,
    addEmployee: addEmployee, saveEmp: saveEmp, employees: employees, attGet: attGet, attSet: attSet, todayReport: todayReport, dayRate: dayRate, shiftRate: shiftRate,
    setActive: setActive, addWork: addWork, setWorkStatus: setWorkStatus, work: work };
})();
