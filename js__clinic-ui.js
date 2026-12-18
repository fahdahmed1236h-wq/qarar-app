/* QARAR 2 — شاشة العيادة: النهارده · الحجوزات · المرضى · تاريخ الزيارات · التقارير · الإعدادات.
   كانت بتنادي QClinic.render ومش موجودة، فكل تاب في العيادة كان بيطلع فاضي.
   كل رقم هنا محسوب من المواعيد والملفات المسجلة فعلًا. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function arDT(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  function todayISO() { return window.QDay.iso(); }
  function head(t, d) { return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + esc(d) + '</div></div></div>'; }
  function kpi(label, value, sub) {
    return '<div class="kpi"><div class="k"><span class="mono">' + esc(label) + '</span></div><div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function settings() {
    var s = load('clinic.settings', {});
    if (s.feeNew == null) s.feeNew = 0;
    if (s.feeRe == null) s.feeRe = 0;
    if (!s.doctor) s.doctor = 'العيادة';
    return s;
  }
  function provs() { try { return window.QClinic.providers(); } catch (e) { return []; } }
  function provOptions(sel) {
    var p = provs();
    if (!p.length) return '<option value="">سجّل مقدم خدمة الأول</option>';
    return p.map(function (x) { return '<option' + (x.name === sel ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('');
  }
  var ST = { 'محجوز': 'منتظر', 'حضر': 'خلص', 'ملغي': 'ملغي', 'لم يحضر': 'لم يحضر', 'تأجيل': 'مؤجل' };

  /* ===== النهارده ===== */
  function tabToday() {
    var S = window.QClinic.stats();
    var list = window.QClinic.appts({ day: todayISO() });
    var rows = list.map(function (a) {
      return '<tr><td class="mono">' + esc(arDT(a.at)) + '</td><td>' + esc(a.patient) + '</td><td>' + esc(a.provider) + '</td>' +
        '<td class="num">' + fmt(a.durationMin) + ' د</td><td>' + esc(ST[a.status] || a.status) + '</td>' +
        '<td style="white-space:nowrap">' +
        (a.status === 'محجوز' || a.status === 'تأجيل'
          ? '<button class="btn sm" data-st="' + esc(a.id) + '|حضر">حضر</button> ' +
            '<button class="btn sm ghost" data-st="' + esc(a.id) + '|لم يحضر">لم يحضر</button> ' +
            '<button class="btn sm ghost" data-st="' + esc(a.id) + '|ملغي">ملغي</button>'
          : '<span class="qm-note" style="display:inline">—</span>') +
        '</td></tr>';
    }).join('');
    return head('العيادة — النهارده', 'طابور النهارده وحالاته، وكل تغيير بيتسجل على الموعد') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      kpi('حجوزات النهارده', fmt(S.todayCount), arD(new Date())) +
      kpi('مستني', fmt(S.waiting), 'داخل الطابور') +
      kpi('زيارات خلصت النهارده', fmt(S.doneToday), 'ملفات اتفتحت') +
      kpi('أقساط متبقية', money(S.dues), 'على المرضى') + '</div>' +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>طابور النهارده</h2><div class="spacer"></div>' +
      '<button class="btn sm primary" data-go="clinic-book">حجز جديد</button></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الميعاد</th><th>المريض</th><th>مقدم الخدمة</th><th>المدة</th><th>الحالة</th><th>تحريك</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" style="padding:14px;color:var(--text-2)">مفيش حجوزات النهارده. اضغط «حجز جديد».</td></tr>') +
      '</tbody></table></div></div>';
  }

  /* ===== الحجوزات ===== */
  function tabBook() {
    var days = [], d = new Date();
    for (var i = 0; i < 14; i++) {
      var x = new Date(d.getTime() + i * 864e5);
      days.push('<option value="' + window.QDay.iso(x) + '">' + esc(arD(x)) + '</option>');
    }
    var up = window.QClinic.appts({}).filter(function (a) { return String(a.at).slice(0, 10) >= todayISO(); }).slice(0, 12);
    var rows = up.map(function (a) {
      return '<tr><td class="mono">' + esc(arDT(a.at)) + '</td><td>' + esc(a.patient) + '</td><td>' + esc(a.provider) + '</td>' +
        '<td>' + esc(ST[a.status] || a.status) + '</td></tr>';
    }).join('');
    return head('الحجوزات', 'حجز بميعاد ومدة ومقدم خدمة — والتطبيق بيرفض التعارض على نفس المقدم') +
      '<div class="panel" style="padding:14px">' +
      '<div style="display:grid;grid-template-columns:2fr 1.4fr 1.2fr .9fr .8fr .8fr auto;gap:8px;align-items:end">' +
      '<label><div class="fl">اسم المريض</div><input class="input" id="cbName"></label>' +
      '<label><div class="fl">مقدم الخدمة</div><select class="input" id="cbProv">' + provOptions('') + '</select></label>' +
      '<label><div class="fl">اليوم</div><select class="input" id="cbDay">' + days.join('') + '</select></label>' +
      '<label><div class="fl">الوقت</div><input class="input" id="cbTime" value="10:00" placeholder="10:00"></label>' +
      '<label><div class="fl">المدة</div><select class="input" id="cbDur"><option>15</option><option selected>30</option><option>45</option><option>60</option></select></label>' +
      '<label><div class="fl">السعر</div><input class="input num" id="cbPrice" value="' + fmt(settings().feeNew) + '" inputmode="decimal"></label>' +
      '<button class="btn sm primary" id="cbGo">احجز</button></div>' +
      '<div id="cbMsg" class="qdate-hint"></div></div>' +
      '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>الحجوزات الجاية</h2><div class="spacer"></div><span class="chip">' + fmt(up.length) + '</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الميعاد</th><th>المريض</th><th>مقدم الخدمة</th><th>الحالة</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" style="padding:14px;color:var(--text-2)">مفيش حجوزات جاية.</td></tr>') + '</tbody></table></div></div>';
  }

  /* ===== المرضى ===== */
  function tabPatients() {
    var c = window.QClinic.load();
    var canSee = window.QClinic.canSeeClinical();
    var rows = c.patients.map(function (p) {
      var vs = c.visits.filter(function (v) { return v.pid === p.id; });
      var due = vs.reduce(function (a, v) { return a + Math.max(0, num(v.total) - num(v.paid)); }, 0);
      var last = vs.slice().sort(function (a, b) { return (b.at || '') < (a.at || '') ? -1 : 1; })[0];
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + fmt(vs.length) + '</td>' +
        '<td class="mono" style="font-size:11.5px">' + esc(last ? arD(last.at) : '—') + '</td>' +
        '<td class="num">' + money(due) + '</td>' +
        '<td>' + (canSee ? '<button class="btn sm ghost" data-file="' + esc(p.name) + '">الملف</button>' : '<span class="qm-note" style="display:inline">التشخيص محتاج صلاحية</span>') + '</td></tr>';
    }).join('');
    return head('المرضى', 'كل مريض وعدد زياراته والمتبقي عليه' + (canSee ? '' : ' — والتشخيص مخفي بصلاحيتك')) +
      '<div class="panel" style="padding:12px;display:flex;gap:8px;align-items:center">' +
      '<input class="input" id="ptSearch" placeholder="ابحث باسم المريض" style="max-width:280px">' +
      '<span class="chip">' + fmt(c.patients.length) + '</span></div>' +
      '<div class="panel" style="margin-top:12px"><div class="tbl-wrap"><table><thead><tr><th>المريض</th><th>زيارات</th><th>آخر زيارة</th><th>متبقي</th><th></th></tr></thead><tbody id="ptRows">' +
      (rows || '<tr><td colspan="5" style="padding:14px;color:var(--text-2)">مفيش مرضى مسجلين لسه — أول حجز بيسجل المريض.</td></tr>') + '</tbody></table></div></div>' +
      '<div id="ptFile"></div>';
  }

  /* ===== تاريخ الزيارات ===== */
  function tabHistory() {
    var c = window.QClinic.load();
    var canSee = window.QClinic.canSeeClinical();
    var vs = c.visits.slice().sort(function (a, b) { return (b.at || '') < (a.at || '') ? -1 : 1; }).slice(0, 100);
    var rows = vs.map(function (v) {
      var name = (c.patients.filter(function (p) { return p.id === v.pid; })[0] || {}).name || '—';
      return '<tr><td class="mono" style="font-size:11.5px">' + esc(arD(v.at)) + '</td><td>' + esc(name) + '</td>' +
        '<td>' + esc(v.provider || '—') + '</td><td>' + (canSee ? esc(v.dx || '—') : '—') + '</td>' +
        '<td class="num">' + money(v.total) + '</td><td class="num">' + money(num(v.total) - num(v.paid)) + '</td></tr>';
    }).join('');
    return head('تاريخ الزيارات', 'كل زيارة وحسابها — واللي متبقي عليها') +
      '<div class="panel"><div class="tbl-wrap"><table><thead><tr><th>التاريخ</th><th>المريض</th><th>مقدم الخدمة</th><th>التشخيص</th><th>قيمة الزيارة</th><th>متبقي</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" style="padding:14px;color:var(--text-2)">مفيش زيارات مسجلة.</td></tr>') + '</tbody></table></div></div>';
  }

  /* ===== التقارير ===== */
  function tabReport() {
    var S = window.QClinic.stats();
    var c = window.QClinic.load();
    var byProv = {};
    c.visits.forEach(function (v) { if (v.status === 'خلص' && !v.appt) byProv[v.provider || '—'] = (byProv[v.provider || '—'] || 0) + 1; });
    var provRows = Object.keys(byProv).map(function (k) {
      return '<tr><td>' + esc(k) + '</td><td class="num">' + fmt(byProv[k]) + '</td></tr>';
    }).join('');
    var dx = {};
    c.visits.forEach(function (v) { if (v.appt) return; var k = (v.dx || '').trim(); if (k) dx[k] = (dx[k] || 0) + 1; });
    var dxRows = Object.keys(dx).sort(function (a, b) { return dx[b] - dx[a]; }).slice(0, 6).map(function (k) {
      return '<tr><td>' + esc(k) + '</td><td class="num">' + fmt(dx[k]) + '</td></tr>';
    }).join('');
    return head('تقارير العيادة', 'إيراد الشهر ومتوسط الزيارة والتشخيصات — كله من الزيارات المسجلة') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      kpi('زيارات الشهر', fmt(S.monthVisits), 'اللي خلصت') +
      kpi('قيمة الزيارات', money(S.charged), 'الزيارات اللي خلصت') +
      kpi('متوسط الزيارة', money(S.avgVisit), 'قيمة الكشف') +
      kpi('متبقي على المرضى', money(S.dues), 'أقساط') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:12px">' +
      '<div class="panel"><div class="panel-head"><h2>زيارات لكل مقدم خدمة</h2></div><div class="tbl-wrap"><table><thead><tr><th>مقدم الخدمة</th><th>زيارات</th></tr></thead><tbody>' +
      (provRows || '<tr><td colspan="2" style="padding:12px;color:var(--text-2)">مفيش زيارات لسه</td></tr>') + '</tbody></table></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>أكثر التشخيصات</h2></div><div class="tbl-wrap"><table><thead><tr><th>التشخيص</th><th>مرات</th></tr></thead><tbody>' +
      (dxRows || '<tr><td colspan="2" style="padding:12px;color:var(--text-2)">مفيش تشخيصات مسجلة</td></tr>') + '</tbody></table></div></div></div>';
  }

  /* ===== الإعدادات ===== */
  function tabSetup() {
    var s = settings(), p = provs();
    var rows = p.map(function (x) {
      return '<tr><td>' + esc(x.name) + '</td><td>' + esc(x.role) + '</td><td class="num">' + fmt(x.commissionPct) + '٪</td></tr>';
    }).join('');
    return head('إعدادات العيادة', 'سعر الكشف والإعادة ومقدمي الخدمة — دي اللي الحجز والتقارير بيقروا منها') +
      '<div class="panel" style="padding:14px"><b>أسعار الكشف</b>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1.4fr auto;gap:8px;align-items:end;margin-top:8px">' +
      '<label><div class="fl">كشف جديد</div><input class="input num" id="csFeeNew" value="' + fmt(s.feeNew) + '" inputmode="decimal"></label>' +
      '<label><div class="fl">إعادة</div><input class="input num" id="csFeeRe" value="' + fmt(s.feeRe) + '" inputmode="decimal"></label>' +
      '<label><div class="fl">اسم العيادة على الشاشات</div><input class="input" id="csDoctor" value="' + esc(s.doctor) + '"></label>' +
      '<button class="btn sm primary" id="csSave">احفظ</button></div>' +
      '<div id="csMsg" class="qdate-hint"></div></div>' +
      '<div class="panel" style="padding:14px;margin-top:12px"><b>مقدمي الخدمة</b>' +
      '<div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:end;margin-top:8px">' +
      '<label><div class="fl">الاسم</div><input class="input" id="csProvName"></label>' +
      '<label><div class="fl">الدور</div><input class="input" id="csProvRole" value="طبيب"></label>' +
      '<label><div class="fl">نسبته ٪</div><input class="input num" id="csProvComm" value="0" inputmode="decimal"></label>' +
      '<button class="btn sm primary" id="csProvAdd">ضيف</button></div>' +
      '<div id="csProvMsg" class="qdate-hint"></div>' +
      '<div class="tbl-wrap" style="margin-top:10px"><table><thead><tr><th>الاسم</th><th>الدور</th><th>النسبة</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" style="padding:12px;color:var(--text-2)">مفيش مقدمي خدمة — ضيف واحد عشان تقدر تحجز.</td></tr>') + '</tbody></table></div></div>';
  }

  var TABS = [['clinic', 'النهارده', tabToday], ['clinic-book', 'الحجوزات', tabBook], ['clinic-patients', 'المرضى', tabPatients],
    ['clinic-history', 'تاريخ الزيارات', tabHistory], ['clinic-report', 'التقارير', tabReport], ['clinic-setup', 'الإعدادات', tabSetup]];

  function bar(cur) {
    return '<div class="panel" style="padding:8px;display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px">' +
      TABS.map(function (t) {
        return '<button class="btn sm' + (t[0] === cur ? ' primary' : ' ghost') + '" data-go="' + t[0] + '">' + esc(t[1]) + '</button>';
      }).join('') + '</div>';
  }

  function render() {
    var tab = window.__cTab || 'today';
    var route = 'clinic';
    if (tab === 'book') route = 'clinic-book';
    else if (tab === 'patients') route = 'clinic-patients';
    else if (tab === 'history') route = 'clinic-history';
    else if (tab === 'report') route = 'clinic-report';
    else if (tab === 'setup') route = 'clinic-setup';
    var fn = { clinic: tabToday, 'clinic-book': tabBook, 'clinic-patients': tabPatients, 'clinic-history': tabHistory,
      'clinic-report': tabReport, 'clinic-setup': tabSetup }[route];
    var html = bar(route) + fn();
    setTimeout(function () { bind(route); }, 30);
    return html;
  }

  function bind(route) {
    function msg(id, text, ok) { var m = document.getElementById(id); if (m) { m.textContent = text; m.className = 'qdate-hint ' + (ok ? 'ok' : 'bad'); } }
    [].forEach.call(document.querySelectorAll('[data-st]'), function (b) {
      b.onclick = function () {
        var p = b.getAttribute('data-st').split('|');
        var r = window.QClinic.setApptStatus(p[0], p[1]);
        if (!r.ok) alert(r.msg);
        window.QShell.go('clinic');
      };
    });
    var cb = document.getElementById('cbGo');
    if (cb) cb.onclick = function () {
      var day = (document.getElementById('cbDay') || {}).value || todayISO();
      var tm = (document.getElementById('cbTime') || {}).value || '10:00';
      var r = window.QClinic.book({ patient: (document.getElementById('cbName') || {}).value,
        provider: (document.getElementById('cbProv') || {}).value, at: day + 'T' + (tm.length === 4 ? '0' + tm : tm) + ':00',
        durationMin: num((document.getElementById('cbDur') || {}).value), price: (document.getElementById('cbPrice') || {}).value });
      if (!r.ok) return msg('cbMsg', r.msg, false);
      msg('cbMsg', 'اتحجز: ' + r.appt.patient + ' — ' + arDT(r.appt.at), true);
      setTimeout(function () { window.QShell.go('clinic-book'); }, 700);
    };
    var ps = document.getElementById('ptSearch');
    if (ps) ps.oninput = function () {
      var q = ps.value.trim();
      [].forEach.call(document.querySelectorAll('#ptRows tr'), function (tr) {
        tr.style.display = (!q || tr.textContent.indexOf(q) > -1) ? '' : 'none';
      });
    };
    [].forEach.call(document.querySelectorAll('[data-file]'), function (b) {
      b.onclick = function () {
        var f = window.QClinic.patientFile(b.getAttribute('data-file'));
        var host = document.getElementById('ptFile');
        if (!host) return;
        if (f.hidden) { host.innerHTML = '<div class="panel" style="padding:14px">' + esc(f.note) + '</div>'; return; }
        host.innerHTML = '<div class="panel" style="padding:14px"><b>ملف ' + esc(f.patient) + '</b> — ' + fmt(f.visits) + ' زيارة · متبقي ' + money(f.due) +
          '<div class="tbl-wrap" style="margin-top:8px"><table><thead><tr><th>التاريخ</th><th>التشخيص</th><th>مقدم الخدمة</th><th>متبقي</th><th>وصفات</th></tr></thead><tbody>' +
          f.rows.map(function (r) {
            return '<tr><td class="mono" style="font-size:11.5px">' + esc(arD(r.at)) + '</td><td>' + esc(r.diagnosis || '—') + '</td>' +
              '<td>' + esc(r.provider || '—') + '</td><td class="num">' + money(r.due) + '</td><td class="num">' + fmt((r.rx || []).length) + '</td></tr>';
          }).join('') + '</tbody></table></div></div>';
      };
    });
    var cs = document.getElementById('csSave');
    if (cs) cs.onclick = function () {
      var s = settings();
      s.feeNew = num((document.getElementById('csFeeNew') || {}).value);
      s.feeRe = num((document.getElementById('csFeeRe') || {}).value);
      s.doctor = (document.getElementById('csDoctor') || {}).value || 'العيادة';
      save('clinic.settings', s);
      msg('csMsg', 'اتحفظ', true);
      setTimeout(function () { window.QShell.go('clinic-setup'); }, 500);
    };
    var cp = document.getElementById('csProvAdd');
    if (cp) cp.onclick = function () {
      var r = window.QClinic.addProvider({ name: (document.getElementById('csProvName') || {}).value,
        role: (document.getElementById('csProvRole') || {}).value, commissionPct: (document.getElementById('csProvComm') || {}).value });
      if (!r.ok) return msg('csProvMsg', r.msg, false);
      msg('csProvMsg', 'اتضاف: ' + r.provider.name, true);
      setTimeout(function () { window.QShell.go('clinic-setup'); }, 500);
    };
  }

  function currentRoute() {
    var t = window.__cTab || 'today';
    if (t === 'book') return 'clinic-book';
    if (t === 'patients') return 'clinic-patients';
    if (t === 'history') return 'clinic-history';
    if (t === 'report') return 'clinic-report';
    if (t === 'setup') return 'clinic-setup';
    return 'clinic';
  }
  /* الهيكل بينادي QClinic.bind بعد كل رسم — الربط بيتم هنا */
  function bindCurrent() { bind(currentRoute()); }

  if (window.QClinic) { window.QClinic.render = render; window.QClinic.bind = bindCurrent; }
  else setTimeout(function () { if (window.QClinic) { window.QClinic.render = render; window.QClinic.bind = bindCurrent; } }, 0);
})();
