/* QARAR 2 — مكسب الموظفين + المرتب الصافي + خصم الغياب. كل رقم محسوب من الشغل المسجل والغياب المسجل. */
(function () {
  var KEY = 'payroll';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }

  function defaults() { return { absenceMult: 2, latePerHour: 20, workDays: 30 }; }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  function norm(p) {
    if (!p || typeof p !== 'object') p = { settings: defaults(), rows: {} };
    p.settings = Object.assign(defaults(), p.settings || {});
    p.rows = p.rows || {};
    return p;
  }
  function loadFor(bid) {
    var k = bid ? KEY + '@' + bid : KEY, p = null;
    try { p = window.QStore.kv(k); } catch (e) {}
    return norm(p);
  }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = { settings: defaults(), rows: {} };
    p.settings = Object.assign(defaults(), p.settings || {});
    p.rows = p.rows || {};
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function rowOf(p, empId) {
    if (!p.rows[empId]) p.rows[empId] = { mode: 'ثابت + نسبة', extra: { overtime: 0, bonus: 0, transport: 0 }, ded: { absence: 0, late: 0, penalty: 0, advance: 0 } };
    var r = p.rows[empId];
    r.extra = Object.assign({ overtime: 0, bonus: 0, transport: 0 }, r.extra || {});
    r.ded = Object.assign({ absence: 0, late: 0, penalty: 0, advance: 0 }, r.ded || {});
    return r;
  }

  /* حساب مرتب موظف: الصافي = (ثابت + نسبة) − خصومات + إضافات */
  function compute(emp, p, O) {
    var r = rowOf(p, emp.id);
    O = O || window.QOps.load();
    var done = O.work.filter(function (w) { return w.empId === emp.id && w.status === 'خلص'; });
    var income = done.reduce(function (a, w) { return a + (Number(w.value) || 0); }, 0);
    var jobs = done.length;
    var fixed = (r.mode.indexOf('ثابت') > -1) ? (emp.salary || 0) : 0;
    var pct = (r.mode.indexOf('نسبة') > -1) ? (emp.commissionPct || 0) : 0;
    var commission = Math.round(income * pct / 100);
    var gross = fixed + commission;
    var dayRate = (emp.salary || 0) / (p.settings.workDays || 30);
    var absenceCut = Math.round((r.ded.absence || 0) * dayRate * (p.settings.absenceMult || 2));
    var lateCut = Math.round((r.ded.late || 0) * (p.settings.latePerHour || 20));
    var penalty = Math.round(r.ded.penalty || 0);
    var advance = Math.round(r.ded.advance || 0);
    var deductions = absenceCut + lateCut + penalty + advance;
    var extras = Math.round((r.extra.overtime || 0) + (r.extra.bonus || 0) + (r.extra.transport || 0));
    var net = gross - deductions + extras;
    return { mode: r.mode, income: income, jobs: jobs, fixed: fixed, pct: pct, commission: commission, gross: gross,
      absenceCut: absenceCut, lateCut: lateCut, penalty: penalty, advance: advance, deductions: deductions, extras: extras,
      net: net, cost: gross + extras, profit: income - (gross + extras), row: r, dayRate: dayRate };
  }

  function all() {
    var p = load(), O = window.QOps.load();
    return O.employees.map(function (e) { return { emp: e, c: compute(e, p) }; });
  }
  function totals() {
    var L = all();
    return L.reduce(function (a, x) {
      a.income += x.c.income; a.cost += x.c.cost; a.net += x.c.net; a.profit += x.c.profit; a.people++;
      a.fixed += x.c.fixed; a.commission += x.c.commission; a.extras += x.c.extras;
      return a;
    }, { income: 0, cost: 0, net: 0, profit: 0, people: 0, fixed: 0, commission: 0, extras: 0 });
  }

  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }

  function view() {
    var p = load(), T = totals(), L = all();
    var rows = L.map(function (x) {
      var e = x.emp, c = x.c;
      var hasIncome = c.income > 0;
      var share = (T.profit && hasIncome) ? Math.round(c.profit / T.profit * 100) : null;
      return '<tr><td><b>' + esc(e.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(e.role) + '</div></td>' +
        '<td class="num">' + fmt(c.jobs) + '</td>' +
        '<td class="num">' + money(c.income) + '</td>' +
        '<td class="num">' + money(c.fixed) + '</td>' +
        '<td class="num">' + money(c.commission) + '</td>' +
        '<td class="num">' + money(c.extras) + '</td>' +
        '<td class="num">' + money(c.cost) + '</td>' +
        '<td class="num" style="color:' + (hasIncome ? (c.profit >= 0 ? 'var(--green)' : 'var(--red)') : 'var(--dim)') + '">' +
          (hasIncome ? money(c.profit) : '—') + (hasIncome ? '' : '<div style="font-size:10px;color:var(--dim)">مفيش دخل مُسند</div>') + '</td>' +
        '<td class="num">' + (share == null ? '—' : fmt(share) + '٪') + '</td>' +
        '<td class="num">' + money(c.net) + '<div style="font-size:10px;color:var(--dim)">' + esc(c.mode) + '</div></td>' +
        '<td style="white-space:nowrap"><button class="btn sm" data-pedit="' + e.id + '">المرتب</button> ' +
        '<button class="btn sm" data-psheet="' + e.id + '">كشف</button></td></tr>';
    }).join('') || '<tr><td colspan="11" style="padding:16px;color:var(--muted)">مفيش موظفين. ضيفهم من شاشة الموظفين الأول.</td></tr>';

    var sel = window.__payOpen ? L.filter(function (x) { return x.emp.id === window.__payOpen; })[0] : null;
    var editor = '';
    if (sel) {
      var e = sel.emp, c = sel.c, r = c.row;
      editor = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مرتب ' + esc(e.name) + '</h2><div class="spacer"></div>' +
        '<span class="chip gold">الصافي ' + money(c.net) + '</span><button class="btn sm" data-pclose="1">اقفل</button></div>' +
        '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px">' +
        '<label><div class="fl">طريقة المرتب</div><select class="input" data-pfield="mode">' +
        ['ثابت', 'نسبة', 'ثابت + نسبة'].map(function (m) { return '<option' + (m === r.mode ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></label>' +
        '<label><div class="fl">ساعات إضافية (ج)</div><input class="input" data-pfield="extra.overtime" inputmode="numeric" value="' + (r.extra.overtime || 0) + '"></label>' +
        '<label><div class="fl">مكافأة (ج)</div><input class="input" data-pfield="extra.bonus" inputmode="numeric" value="' + (r.extra.bonus || 0) + '"></label>' +
        '<label><div class="fl">بدل مواصلات (ج)</div><input class="input" data-pfield="extra.transport" inputmode="numeric" value="' + (r.extra.transport || 0) + '"></label>' +
        '<label><div class="fl">أيام غياب</div><input class="input" data-pfield="ded.absence" inputmode="numeric" value="' + (r.ded.absence || 0) + '"></label>' +
        '<label><div class="fl">ساعات تأخير</div><input class="input" data-pfield="ded.late" inputmode="numeric" value="' + (r.ded.late || 0) + '"></label>' +
        '<label><div class="fl">جزاء (ج)</div><input class="input" data-pfield="ded.penalty" inputmode="numeric" value="' + (r.ded.penalty || 0) + '"></label>' +
        '<label><div class="fl">سلفة تتخصم (ج)</div><input class="input" data-pfield="ded.advance" inputmode="numeric" value="' + (r.ded.advance || 0) + '"></label>' +
        '</div>' +
        '<div style="padding:0 14px 14px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px">' +
        '<div class="panel" style="padding:12px"><div class="mono" style="font-size:10px;color:var(--dim)">الإجمالي</div>' +
        '<div class="num" style="font-size:18px;font-weight:800;color:var(--gold)">' + money(c.gross) + '</div>' +
        '<div style="font-size:11px;color:var(--text-2)">ثابت ' + money(c.fixed) + ' + عمولة ' + money(c.commission) + ' (' + fmt(c.pct) + '٪ من ' + money(c.income) + ')</div></div>' +
        '<div class="panel" style="padding:12px"><div class="mono" style="font-size:10px;color:var(--dim)">الخصومات</div>' +
        '<div class="num" style="font-size:18px;font-weight:800;color:var(--red)">' + money(c.deductions) + '</div>' +
        '<div style="font-size:11px;color:var(--text-2)">غياب ' + money(c.absenceCut) + ' · تأخير ' + money(c.lateCut) + ' · جزاء ' + money(c.penalty) + ' · سلفة ' + money(c.advance) + '</div></div>' +
        '<div class="panel" style="padding:12px"><div class="mono" style="font-size:10px;color:var(--dim)">الصافي بعد الإضافات</div>' +
        '<div class="num" style="font-size:18px;font-weight:800;color:var(--green)">' + money(c.net) + '</div>' +
        '<div style="font-size:11px;color:var(--text-2)">إضافات ' + money(c.extras) + ' · الصافي = الإجمالي − الخصومات + الإضافات</div></div></div></div>';
    }

    return '<div class="page-head"><div><h1>مكسب الموظفين</h1><div class="desc">كل واحد: شغله ودخله ومصاريفه وصافي مكسبه ونسبته من المكان — والمرتب الصافي محسوب من الغياب والعمولة</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center">' +
      (T.people ? '<button class="btn" id="payAll">اطبع كل الكشوف (' + fmt(T.people) + ')</button>' : '') + '</div></div>' +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('دخل من الشغل', money(T.income), 'قيمة الشغل اللي خلص فعلاً', 'blue') +
      kpi('تكلفة الفريق', money(T.cost), 'ثابت ' + money(T.fixed) + ' + عمولة ' + money(T.commission) + ' + إضافات ' + money(T.extras), 'orange') +
      kpi('صافي مكسب الشهر', T.income ? money(T.profit) : 'مش متاح', T.income ? 'الدخل − التكلفة' : 'مفيش دخل مُسند للموظفين', T.income ? (T.profit >= 0 ? 'green' : 'red') : 'orange') +
      kpi('مرتبات الصافي', money(T.net), 'اللي هيتدفع فعلاً بعد الخصومات', 'gold') + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>الموظفين والمكسب</h2><div class="spacer"></div><span class="chip">' + fmt(T.people) + ' موظف</span>' +
      '<span class="chip">قاعدة الغياب: ×' + fmt(p.settings.absenceMult) + ' من أجر اليوم</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الموظف</th><th>شغل</th><th>دخل</th><th>ثابت</th><th>عمولة</th><th>إضافات</th><th>تكلفة</th><th>صافي مكسب</th><th>نسبة المكسب</th><th>مرتب</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div style="padding:10px 14px;border-top:1px solid var(--line);font-size:11px;color:var(--dim)">التكلفة = ثابت + عمولة + إضافات · إجمالي التكلفة ' + money(T.cost) + ' = ثابت ' + money(T.fixed || 0) + ' + عمولة ' + money(T.commission || 0) + ' + إضافات ' + money(T.extras || 0) + '.</div></div>' + editor +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>قواعد الحساب</h2><div class="spacer"></div><span class="chip">تقدر تغيّرها</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px">' +
      '<label><div class="fl">مضاعف الغياب</div><input class="input" id="pAbsMult" inputmode="numeric" value="' + p.settings.absenceMult + '"></label>' +
      '<label><div class="fl">خصم ساعة التأخير (ج)</div><input class="input" id="pLate" inputmode="numeric" value="' + p.settings.latePerHour + '"></label>' +
      '<label><div class="fl">أيام العمل في الشهر</div><input class="input" id="pDays" inputmode="numeric" value="' + p.settings.workDays + '"></label>' +
      '</div><div style="padding:0 14px 14px;font-size:11.5px;color:var(--text-2);line-height:1.8">' +
      'أجر اليوم = الثابت ÷ أيام العمل. خصم الغياب = أيام الغياب × أجر اليوم × المضاعف (الغياب بدون إذن بيتضاعف). ' +
      'الصافي = (ثابت + نسبة) − (غياب + تأخير + جزاء + سلفة) + (إضافي + مكافأة + مواصلات).</div></div>';
  }

  /* كشف مرتب A5 */
  function sheetHtml(empId) {
    var L = all(), x = L.filter(function (y) { return y.emp.id === empId; })[0];
    if (!x) return '';
    var e = x.emp, c = x.c, p = load();
    return '<div class="rx-sheet">' +
      '<div class="rx-top"><div><div class="rx-clinic">كشف مرتب</div><div class="rx-doc">' + esc(e.name) + ' — ' + esc(e.role) + '</div>' +
      '<div class="rx-meta">' + esc((window.QD.load().profile || {}).shop || '') + '</div></div>' +
      '<div class="rx-r"><div class="rx-meta">' + esc(new Date().toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' })) + '</div>' +
      '<div class="rx-meta">شهر: ' + esc((function(){var d=new Date();return (window.QAr?window.QAr.date(d):'').replace(/^\d+ /,'');})()) + '</div></div></div>' +
      '<div class="rx-line"></div>' +
      '<table style="width:100%;font-size:12px;color:#1F2A44;border-collapse:collapse">' +
      '<tr><td style="padding:4px 0">الثابت</td><td style="text-align:left">' + money(c.fixed) + '</td></tr>' +
      '<tr><td style="padding:4px 0">العمولة (' + fmt(c.pct) + '٪ من ' + money(c.income) + ')</td><td style="text-align:left">' + money(c.commission) + '</td></tr>' +
      '<tr><td style="padding:4px 0"><b>الإجمالي</b></td><td style="text-align:left"><b>' + money(c.gross) + '</b></td></tr>' +
      '<tr><td style="padding:4px 0">غياب (' + fmt(c.row.ded.absence) + ' يوم × أجر اليوم ' + money(c.dayRate) + ' × ' + fmt(p.settings.absenceMult) + ')</td><td style="text-align:left">−' + money(c.absenceCut) + '</td></tr>' +
      '<tr><td style="padding:4px 0">تأخير (' + fmt(c.row.ded.late) + ' ساعة × ' + money(p.settings.latePerHour) + ')</td><td style="text-align:left">−' + money(c.lateCut) + '</td></tr>' +
      '<tr><td style="padding:4px 0">جزاء</td><td style="text-align:left">−' + money(c.penalty) + '</td></tr>' +
      '<tr><td style="padding:4px 0">سلفة</td><td style="text-align:left">−' + money(c.advance) + '</td></tr>' +
      '<tr><td style="padding:6px 0;border-top:1px solid #E2E8F0"><b>إجمالي الخصومات</b></td><td style="text-align:left;border-top:1px solid #E2E8F0"><b>−' + money(c.deductions) + '</b></td></tr>' +
      '<tr><td style="padding:4px 0">إضافي (' + money(c.row.extra.overtime) + ') + مكافأة (' + money(c.row.extra.bonus) + ') + مواصلات (' + money(c.row.extra.transport) + ')</td><td style="text-align:left">+' + money(c.extras) + '</td></tr>' +
      '<tr><td style="padding:8px 0;border-top:1px dashed #B9C2D6"><b>الصافي المستحق</b></td><td style="text-align:left;border-top:1px dashed #B9C2D6"><b>' + money(c.net) + '</b></td></tr>' +
      '</table>' +
      '<div class="rx-follow"><b>المعادلة:</b> الصافي ' + money(c.net) + ' = الإجمالي ' + money(c.gross) + ' − الخصومات ' + money(c.deductions) + ' + الإضافات ' + money(c.extras) + '</div>' +
      '<div class="rx-foot"><div style="font-size:11px">توقيع الموظف بالاستلام: ____________________</div><div class="rx-sign">توقيع الإدارة: ____________</div></div></div>';
  }
  function rxHost() {
    var host = $('rxPrint');
    if (!host) { host = document.createElement('div'); host.id = 'rxPrint'; document.body.appendChild(host); }
    return host;
  }
  function doPrint() {
    document.body.classList.add('rx-printing');
    setTimeout(function () { window.print(); setTimeout(function () { document.body.classList.remove('rx-printing'); }, 400); }, 60);
  }
  function sheet(empId) {
    var html = sheetHtml(empId);
    if (!html) return;
    rxHost().innerHTML = html;
    doPrint();
  }
  /* طباعة كشوف الشهر كلها ورا بعض — ورقة لكل موظف */
  function sheetsAll() {
    var L = all();
    if (!L.length) { try { window.QUI.toast('مفيش موظفين'); } catch (e) {} return; }
    var html = L.map(function (x) {
      return '<div style="page-break-after:always;break-after:page">' + sheetHtml(x.emp.id) + '</div>';
    }).join('');
    rxHost().innerHTML = html;
    doPrint();
  }

  function bind() {
    var p = load();
    var pa = document.getElementById('payAll');
    if (pa) pa.onclick = function () { sheetsAll(); };
    document.querySelectorAll('[data-pedit]').forEach(function (b) { b.onclick = function () { window.__payOpen = this.getAttribute('data-pedit'); window.__qarar2.go('payroll'); }; });
    document.querySelectorAll('[data-pclose]').forEach(function (b) { b.onclick = function () { window.__payOpen = null; window.__qarar2.go('payroll'); }; });
    document.querySelectorAll('[data-psheet]').forEach(function (b) { b.onclick = function () { sheet(this.getAttribute('data-psheet')); }; });
    document.querySelectorAll('[data-pfield]').forEach(function (el) {
      el.onchange = function () {
        var p2 = load(), r = rowOf(p2, window.__payOpen), path = this.getAttribute('data-pfield').split('.');
        var v = this.value;
        if (path.length === 1) r[path[0]] = v; else r[path[0]][path[1]] = Number(v) || 0;
        save(p2); window.__qarar2.go('payroll');
      };
    });
    ['pAbsMult', 'pLate', 'pDays'].forEach(function (id) {
      var el = $(id);
      if (el) el.onchange = function () {
        var p2 = load();
        if (id === 'pAbsMult') p2.settings.absenceMult = Number(this.value) || 1;
        if (id === 'pLate') p2.settings.latePerHour = Number(this.value) || 0;
        if (id === 'pDays') p2.settings.workDays = Number(this.value) || 30;
        save(p2); window.__qarar2.go('payroll');
      };
    });
  }

  function netForBranch(bid) {
    var O = window.QOps.loadFor(bid), P = loadFor(bid);
    return (O.employees || []).reduce(function (a, e) { return a + compute(e, P, O).net; }, 0);
  }
  window.QPay = { view: view, bind: bind, compute: compute, totals: totals, sheet: sheet, sheetsAll: sheetsAll, load: load, save: save, loadFor: loadFor, netForBranch: netForBranch };
})();
