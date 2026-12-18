/* QARAR 2 — مقاولات (نوع 57): مشروع بعقد وبنود (BOQ)، مصاريف على المشروع، تحصيلات بمراحل،
   نسبة تنفيذ، ومحتجز ضمان. كل رقم محسوب من بنودك ومصاريفك. */
(function () {
  var KEY = 'mokawalat';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  function sens(v) { return (window.QSec && !window.QSec.can('sensitive')) ? '•••' : v; }
  var COST_KINDS = ['خامات', 'مقاول باطن', 'عمالة', 'معدات', 'نقل', 'مصاريف إدارية'];

  function blank() { return { projects: [], seeded: false, log: [] }; }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.projects = p.projects || []; p.log = p.log || [];
    p.projects.forEach(function (pr) {
      pr.releases = pr.releases || []; pr.deductions = pr.deductions || [];
      (pr.boq || []).forEach(function (b) { if (b.done == null) b.done = 0; });
      if ((pr.boq || []).length) pr.contract = boqTotal(pr);
    });
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    var now = Date.now(), D = 86400000;
    var P = [
      ['فيلا 6 أكتوبر — تشطيب', 'م. شريف عادل', 0, 5, 45, 120, 20],
      ['محل تجاري — الهرم', 'شركة النور', 0, 5, 100, 60, 5],
      ['شقة سكنية — حدائق أكتوبر', 'أ. منى سامي', 0, 10, 70, 90, 30]
    ];
    P.forEach(function (x, i) {
      var id = 'MK-' + ('00' + (i + 1)).slice(-3);
      p.projects.push({ id: id, name: x[0], client: x[1], contract: x[2], retention: x[3], progress: x[4],
        start: new Date(now - x[5] * D).toISOString(), end: new Date(now + x[6] * D).toISOString(),
        boq: [], costs: [], payments: [], releases: [], deductions: [], closed: null });
    });
    var A = p.projects[0];
    A.boq.push({ id: uid('BQ'), desc: 'أعمال محارة', qty: 420, unit: 'م²', price: 180, done: 420 });
    A.boq.push({ id: uid('BQ'), desc: 'أعمال كهرباء', qty: 1, unit: 'مقطوعية', price: 145000, done: 1 });
    A.boq.push({ id: uid('BQ'), desc: 'دهانات', qty: 520, unit: 'م²', price: 95, done: 300 });
    A.costs.push({ id: uid('CS'), kind: 'خامات', amount: 120000, note: 'حديد وأسمنت', date: new Date(now - 40 * D).toISOString() });
    A.costs.push({ id: uid('CS'), kind: 'مقاول باطن', amount: 45000, note: 'محارة', date: new Date(now - 20 * D).toISOString() });
    A.payments.push({ id: uid('PM'), amount: 200000, kind: 'دفعة تعاقد', date: new Date(now - 100 * D).toISOString() });
    A.deductions.push({ id: uid('DD'), at: new Date(now - 10 * D).toISOString(), note: 'تأخير 5 أيام', amount: 8000 });
    var B = p.projects[1];
    B.boq.push({ id: uid('BQ'), desc: 'أعمال كاملة — تسليم مفتاح', qty: 1, unit: 'مقطوعية', price: 420000, done: 1 });
    B.costs.push({ id: uid('CS'), kind: 'خامات', amount: 190000, note: 'توريدات', date: new Date(now - 30 * D).toISOString() });
    B.payments.push({ id: uid('PM'), amount: 399000, kind: 'تحصيل بعد المحتجز', date: new Date(now - 5 * D).toISOString() });
    B.releases.push({ id: uid('RL'), at: new Date(now - 3 * D).toISOString(), kind: 'التسليم الابتدائي', amount: 10500 });
    var C = p.projects[2];
    C.boq.push({ id: uid('BQ'), desc: 'تشطيب شقة', qty: 1, unit: 'مقطوعية', price: 165000, done: 0.7 });
    C.payments.push({ id: uid('PM'), amount: 120000, kind: 'مقدم', date: new Date(now - 80 * D).toISOString() });
    C.boq.push({ id: uid('BQ'), desc: 'أعمال سباكة', qty: 1, unit: 'مقطوعية', price: 95000, done: 0.4 });
    p.log.push({ ts: new Date().toISOString(), txt: 'بداية: ' + p.projects.length + ' مشاريع — عدّلها من الشاشة' });
  }

  function boqTotal(pr) { return (pr.boq || []).reduce(function (a, b) { return a + num(b.qty) * num(b.price); }, 0); }
  function costTotal(pr) { return (pr.costs || []).reduce(function (a, c) { return a + num(c.amount); }, 0); }
  function collected(pr) { return (pr.payments || []).reduce(function (a, x) { return a + num(x.amount); }, 0); }
  function contractValue(pr) { return num(pr.contract) || boqTotal(pr); }
  /* قيمة الأعمال المنفذة من كميات البنود نفسها — مش نسبة واحدة مكتوبة */
  function execValue(pr) { return (pr.boq || []).reduce(function (a, b) { return a + num(b.done) * num(b.price); }, 0); }
  function execPct(pr) { var bt = boqTotal(pr) || contractValue(pr); return bt ? Math.min(100, Math.round((execValue(pr) / bt) * 100)) : 0; }
  /* المحتجز بيتراكم على المنفذ وبيسقف عند نسبة من العقد */
  function retentionAccrued(pr) { return Math.min(execValue(pr) * num(pr.retention) / 100, contractValue(pr) * num(pr.retention) / 100); }
  function retentionReleased(pr) { return (pr.releases || []).reduce(function (a, r) { return a + num(r.amount); }, 0); }
  function retentionHeld(pr) { return Math.max(0, retentionAccrued(pr) - retentionReleased(pr)); }
  function advanceTotal(pr) { return (pr.payments || []).filter(function (x) { return x.kind === 'مقدم'; }).reduce(function (a, x) { return a + num(x.amount); }, 0); }
  function advanceUsed(pr) { return advanceTotal(pr) * execPct(pr) / 100; }
  function deductions(pr) { return (pr.deductions || []).reduce(function (a, d) { return a + num(d.amount); }, 0); }
  /* المستخلص: منفذ − محتجز نسبته من المنفذ − استهلاك المقدم − خصومات − المحصّل نقدًا (من غير المقدم نفسه) */
  function collectedCash(pr) { return collected(pr) - advanceTotal(pr); }
  function advanceOpen(pr) { return Math.max(0, advanceTotal(pr) - advanceUsed(pr)); }
  /* المستخلص بيعتمد على المحتجز *المحتفظ به* مش المتراكم: لما يتحرر جزء، بيرجع مستحق على العميل
     ومايتخصمش مرتين (لو خصمنا المتراكم بعد التحرير، المبلغ المحرر كان هيضيع). */
  function dueNow(pr) { return execValue(pr) - retentionHeld(pr) - advanceUsed(pr) - deductions(pr) - collectedCash(pr); }
  /* الهامش = المنفذ − التكلفة. المحتجز مش تكلفة، بيظهر لوحده كأصل */
  function margin(pr) { return execValue(pr) - costTotal(pr); }
  function marginFull(pr) { return contractValue(pr) - costTotal(pr); }
  function lateProjects(p) { var n = Date.now(); return p.projects.filter(function (x) { return !x.closed && x.end && new Date(x.end).getTime() < n && num(x.progress) < 100; }); }

  function addProject(o) {
    var p = load();
    if (!String(o.name || '').trim()) return { ok: false, msg: 'اكتب اسم المشروع' };
    if (!(num(o.contract) > 0)) return { ok: false, msg: 'اكتب قيمة العقد' };
    var pr = { id: uid('MK'), name: String(o.name).trim(), client: String(o.client || '').trim(), contract: num(o.contract),
      retention: num(o.retention), progress: 0, start: new Date().toISOString(),
      end: new Date(Date.now() + (num(o.days) || 90) * 86400000).toISOString(), boq: [], costs: [], payments: [], releases: [], deductions: [], closed: null };
    p.projects.unshift(pr); save(p);
    if (window.QSec) window.QSec.audit('مشروع مقاولات جديد: ' + pr.name, { module: 'mokawalat', after: money(pr.contract) });
    return { ok: true, project: pr };
  }
  function addBoq(id, o) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return { ok: false, msg: 'المشروع مش موجود' };
    if (!String(o.desc || '').trim()) return { ok: false, msg: 'اكتب وصف البند' };
    if (!(num(o.qty) > 0) || !(num(o.price) > 0)) return { ok: false, msg: 'الكمية والسعر لازم يكونوا أكبر من صفر' };
    pr.boq.push({ id: uid('BQ'), desc: String(o.desc).trim(), qty: num(o.qty), unit: o.unit || 'وحدة', price: num(o.price) });
    save(p); return { ok: true, total: boqTotal(pr) };
  }
  function addCost(id, o) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return { ok: false, msg: 'المشروع مش موجود' };
    if (!(num(o.amount) > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    if (!String(o.note || '').trim()) return { ok: false, msg: 'اكتب المصروف على إيه' };
    pr.costs.push({ id: uid('CS'), kind: o.kind || 'خامات', amount: num(o.amount), note: String(o.note).trim(), date: new Date().toISOString() });
    save(p);
    if (window.QSec) window.QSec.audit('مصروف على مشروع ' + pr.name + ': ' + money(num(o.amount)), { module: 'mokawalat' });
    return { ok: true, cost: costTotal(pr) };
  }
  function addPayment(id, o) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return { ok: false, msg: 'المشروع مش موجود' };
    if (!(num(o.amount) > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    pr.payments.push({ id: uid('PM'), amount: num(o.amount), kind: o.kind || 'دفعة', date: new Date().toISOString(),
      method: o.method || 'كاش', certNo: String(o.certNo || '').trim() });
    save(p);
    if (window.QSec) window.QSec.audit('تحصيل مقاولات (' + (o.method || 'كاش') + '): ' + money(num(o.amount)) + ' — ' + pr.name, { module: 'mokawalat' });
    return { ok: true, collected: collected(pr), due: dueNow(pr) };
  }
  function setProgress(id, pct) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return { ok: false };
    pr.progress = Math.max(0, Math.min(100, num(pct)));
    if (pr.progress >= 100) pr.closed = pr.closed || new Date().toISOString();
    save(p); return { ok: true, due: dueNow(pr) };
  }

  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v));
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }

  var tab = 'projects', openId = null;
  function saveProof(id, proof) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return { ok: false };
    pr.proof = proof; save(p); return { ok: true };
  }
  function setDone(id, boqId, v) {
    var p = load(); var pr = p.projects.find(function (x) { return x.id === id; }); if (!pr) return { ok: false, msg: 'المشروع مش موجود' };
    var b = (pr.boq || []).find(function (x) { return x.id === boqId; }); if (!b) return { ok: false, msg: 'البند مش موجود' };
    if (pr.closed) return { ok: false, msg: 'المشروع مقفول — افتحه الأول' };
    var d = num(v);
    if (d < 0) return { ok: false, msg: 'الكمية المنفذة مش بالسالب' };
    var before = num(b.done); b.done = d;
    p.log.unshift({ id: uid('LG'), at: new Date().toISOString(), txt: 'منفذ «' + b.desc + '»: ' + fmt(before) + ' ← ' + fmt(d) });
    save(p); return { ok: true };
  }
  function releaseRetention(id) {
    var p = load(); var pr = p.projects.find(function (x) { return x.id === id; }); if (!pr) return;
    var held = retentionHeld(pr);
    if (held <= 0) { alert('مفيش محتجز محتفظ به لسه.'); return; }
    var kind = prompt('نوع التحرير:\n1 — نص عند التسليم الابتدائي\n2 — نص بعد فترة الضمان\nاكتب 1 أو 2', '1');
    if (kind !== '1' && kind !== '2') return;
    var half = kind === '1';
    var def = half ? Math.round(held / 2) : held;
    var amt = prompt('المبلغ المطلوب تحريره (المتاح ' + fmt(held) + '):', String(def));
    if (amt === null) return;
    var v = num(amt);
    if (!(v > 0) || v > held + 0.5) { alert('المبلغ لازم يكون أكبر من صفر وأقل من أو يساوي ' + money(held)); return; }
    pr.releases = pr.releases || [];
    pr.releases.push({ id: uid('RL'), at: new Date().toISOString(), kind: half ? 'التسليم الابتدائي' : 'بعد الضمان', amount: v });
    p.log.unshift({ id: uid('LG'), at: new Date().toISOString(), txt: 'تحرير محتجز (' + (half ? 'التسليم الابتدائي' : 'بعد الضمان') + '): ' + money(v) });
    save(p); window.__qarar2.go('mokawalat');
  }
  function addDeduction(id) {
    var p = load(); var pr = p.projects.find(function (x) { return x.id === id; }); if (!pr) return;
    var note = prompt('سبب الغرامة / الخصم (مثال: تأخير 5 أيام):', '');
    if (note === null) return;
    var amt = prompt('المبلغ:', '');
    if (amt === null) return;
    var v = num(amt); if (!(v > 0)) { alert('اكتب مبلغ أكبر من صفر'); return; }
    pr.deductions = pr.deductions || [];
    pr.deductions.push({ id: uid('DD'), at: new Date().toISOString(), note: note || 'خصم', amount: v });
    p.log.unshift({ id: uid('LG'), at: new Date().toISOString(), txt: 'خصم «' + (note || 'خصم') + '»: ' + money(v) });
    save(p); window.__qarar2.go('mokawalat');
  }

  function view(which) {
    if (which) tab = which;
    var p = load();
    var totalC = p.projects.reduce(function (a, x) { return a + contractValue(x); }, 0);
    var totalCost = p.projects.reduce(function (a, x) { return a + costTotal(x); }, 0);
    var totalCol = p.projects.reduce(function (a, x) { return a + collected(x); }, 0);
    var totalDue = p.projects.reduce(function (a, x) { return a + dueNow(x); }, 0);
    var totalExec = p.projects.reduce(function (a, x) { return a + execValue(x); }, 0);
    var totalRet = p.projects.reduce(function (a, x) { return a + retentionHeld(x); }, 0);
    var tabs = [['projects', 'المشاريع'], ['boq', 'بنود ومصاريف'], ['report', 'الحساب']];
    var head = '<div class="page-head"><div><h1>مقاولات</h1><div class="desc">مشروع بعقد وبنود (BOQ)، مصاريف على المشروع، تحصيلات بمراحل، نسبة تنفيذ، ومحتجز ضمان محسوب.</div></div>' +
      '<div style="display:flex;gap:8px"><span class="chip">' + fmt(p.projects.length) + ' مشروع</span>' + (lateProjects(p).length ? '<span class="chip red">' + fmt(lateProjects(p).length) + ' متأخر</span>' : '') + '</div></div>';
    var tabsHtml = '<div class="qtabs">' + tabs.map(function (t) { return '<button class="qtab' + (tab === t[0] ? ' on' : '') + '" data-mktab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var body = '';

    if (tab === 'projects') {
      var rows = p.projects.map(function (pr) {
        var cv = contractValue(pr), prog = execPct(pr);
        return '<tr><td><b>' + esc(pr.name) + '</b><div style="font-size:11px;color:var(--text-3);margin-top:3px">' + esc(pr.client) + '</div></td>' +
          '<td class="num">' + money(cv) + '</td>' +
          '<td class="num" style="white-space:nowrap"><b>' + fmt(prog) + '٪</b><div style="font-size:11px;color:var(--text-2);margin-top:2px">' + money(execValue(pr)) + '</div></td>' +
          '<td class="num">' + sens(money(costTotal(pr))) + '</td>' +
          '<td class="num" style="color:' + (margin(pr) >= 0 ? 'var(--success-text)' : 'var(--danger-text)') + '">' + sens(money(margin(pr))) + '</td>' +
          '<td class="num">' + money(retentionHeld(pr)) + '</td>' +
          '<td class="num">' + money(collected(pr)) + '</td>' +
          '<td class="num" style="color:' + (dueNow(pr) > 0 ? 'var(--warning-text)' : (dueNow(pr) < 0 ? 'var(--info-text)' : 'var(--text-2)')) + '">' + money(dueNow(pr)) +
            (dueNow(pr) < 0 ? '<div style="font-size:10.5px;color:var(--info-text)">مدفوع زيادة</div>' : '') + '</td>' +
          '<td style="white-space:nowrap">' + esc(arD(pr.end)) + '</td>' +
          '<td style="white-space:nowrap;width:1%"><button class="btn sm" data-mkopen="' + esc(pr.id) + '">بنود ومصاريف</button></td></tr>';
      }).join('') || '<tr><td colspan="10" style="padding:16px;color:var(--text-2)">مفيش مشاريع — ضيف أول مشروع من تحت.</td></tr>';
      body = '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
        kpi('قيمة التعاقدات', money(totalC), fmt(p.projects.length) + ' مشروع', 'green') +
        kpi('الأعمال المنفذة', money(totalExec), 'من كميات البنود', 'blue') +
        kpi('الهامش المحقق', sens(money(totalExec - totalCost)), 'المنفذ ناقص التكلفة', (totalExec - totalCost) >= 0 ? 'green' : 'red') +
        kpi('محتجز عند العملاء', money(totalRet), 'أصل ليك — مش تكلفة', 'gold') +
        kpi('المستحق دلوقتي', money(totalDue), 'بعد المحتجز والمقدم', 'gold') + '</div>' +
        '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>المشاريع</h2><div class="spacer"></div><span class="chip">' + fmt(p.projects.length) + '</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المشروع</th><th>قيمة العقد</th><th>المنفذ</th><th>التكلفة</th><th>الهامش</th><th>محتجز</th><th>المحصّل</th><th>المستحق</th><th>التسليم</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.4fr 1.2fr .9fr .7fr .7fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">المشروع</div><input class="input" id="mkName" placeholder="فيلا — تشطيب"></label>' +
        '<label><div class="fl">العميل</div><input class="input" id="mkClient" placeholder="اسم العميل"></label>' +
        '<label><div class="fl">قيمة العقد</div><input class="input num" id="mkVal" inputmode="decimal"></label>' +
        '<label><div class="fl">محتجز ٪</div><input class="input num" id="mkRet" inputmode="decimal" value="5"></label>' +
        '<label><div class="fl">المدة (يوم)</div><input class="input num" id="mkDays" inputmode="numeric" value="90"></label>' +
        '<div style="display:flex;align-items:flex-end;gap:8px"><button class="btn primary" id="mkAdd">ضيف مشروع</button><div id="mkMsg" class="qdate-hint"></div></div></div></div>';
    } else if (tab === 'boq') {
      if (!openId && p.projects.length) openId = p.projects[0].id;
      var pr = p.projects.filter(function (x) { return x.id === openId; })[0] || p.projects[0];
      if (!pr) { return head + tabsHtml + '<div class="panel"><div style="padding:20px;color:var(--text-2)">ضيف مشروع الأول.</div></div>'; }
      var opts = p.projects.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === pr.id ? ' selected' : '') + '>' + esc(x.name) + '</option>'; }).join('');
      var boqRows = (pr.boq || []).map(function (b) {
        var over = num(b.done) > num(b.qty);
        return '<tr><td>' + esc(b.desc) + (over ? ' <span class="tag bad">أكتر من العقد</span>' : '') + '</td>' +
          '<td class="num">' + fmt(b.qty) + '</td><td>' + esc(b.unit) + '</td><td class="num">' + money(b.price) + '</td>' +
          '<td style="width:92px"><input class="input num" data-bqdone="' + esc(b.id) + '" value="' + num(b.done) + '" inputmode="decimal" style="height:30px"></td>' +
          '<td class="num"><b>' + money(num(b.done) * num(b.price)) + '</b></td></tr>';
      }).join('') || '<tr><td colspan="6" style="padding:14px;color:var(--text-2)">مفيش بنود لسه.</td></tr>';
      var costRows = (pr.costs || []).map(function (c) {
        return '<tr><td>' + esc(arD(c.date)) + '</td><td>' + esc(c.kind) + '</td><td>' + esc(c.note) + '</td><td class="num">' + sens(money(c.amount)) + '</td></tr>';
      }).join('') || '<tr><td colspan="4" style="padding:14px;color:var(--text-2)">مفيش مصاريف على المشروع.</td></tr>';
      var payRows = (pr.payments || []).map(function (x) {
        return '<tr><td>' + esc(arD(x.date)) + '</td><td>' + esc(x.kind) + '</td><td class="num">' + money(x.amount) + '</td></tr>';
      }).join('') || '<tr><td colspan="3" style="padding:14px;color:var(--text-2)">مفيش تحصيلات.</td></tr>';
      var kinds = COST_KINDS.map(function (k) { return '<option>' + k + '</option>'; }).join('');
      body = '<div class="panel"><div class="panel-head"><h2>المشروع</h2><div class="spacer"></div>' +
        '<select class="input" id="mkPick" style="width:280px;height:34px">' + opts + '</select></div>' +
        '<div style="padding:14px;display:grid;grid-template-columns:repeat(6,1fr);gap:12px">' +
        '<div><div class="fl">قيمة العقد</div><div style="font-size:16px;font-weight:700">' + money(contractValue(pr)) + '</div></div>' +
        '<div><div class="fl">الأعمال المنفذة</div><div style="font-size:16px;font-weight:700">' + money(execValue(pr)) + ' · ' + fmt(execPct(pr)) + '٪</div></div>' +
        '<div><div class="fl">محتجز محتفظ به</div><div style="font-size:16px;font-weight:700;color:var(--warning-text)">' + money(retentionHeld(pr)) + '</div></div>' +
        '<div><div class="fl">مقدم مستهلك</div><div style="font-size:14px">' + money(advanceUsed(pr)) + ' من ' + money(advanceTotal(pr)) + '<div style="font-size:10.5px;color:var(--text-3)">متبقي ' + money(advanceOpen(pr)) + '</div></div></div>' +
        '<div><div class="fl">المحصّل</div><div style="font-size:16px;font-weight:700">' + money(collected(pr)) + '</div></div>' +
        '<div><div class="fl">المستخلص المستحق</div><div style="font-size:16px;font-weight:700;color:var(--warning-text)">' + money(dueNow(pr)) + '</div></div></div>' +
        '<div style="padding:0 14px 10px">' + (window.QEngine ? window.QEngine.invoiceLine(dueNow(pr), 'قيمة المستخلص قبل الضريبة', { type: 'مقاولات', customer: pr.client }) : '') + '</div>' +
        '<div style="padding:0 14px 14px;display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn sm" data-mkrel="' + esc(pr.id) + '">تحرير محتجز</button>' +
        '<button class="btn sm ghost" data-mkded="' + esc(pr.id) + '">غرامة / خصم</button>' +
        '<span class="chip">محتجز متراكم ' + money(retentionAccrued(pr)) + ' · محرر ' + money(retentionReleased(pr)) + '</span></div></div>' +

        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px;align-items:start">' +
        '<div class="panel"><div class="panel-head"><h2>بنود العقد (BOQ)</h2></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th style="width:34%">البند</th><th style="width:12%">كمية العقد</th><th style="width:12%">الوحدة</th><th style="width:14%">السعر</th><th style="width:12%">المنفذ</th><th style="width:16%">قيمة المنفذ</th></tr></thead><tbody>' + boqRows + '</tbody></table></div>' +
        '<div style="padding:12px;display:grid;grid-template-columns:1.4fr .7fr .7fr .8fr;gap:8px;align-items:end">' +
        '<label><div class="fl">بند جديد</div><input class="input" id="bqDesc" placeholder="أعمال محارة"></label>' +
        '<label><div class="fl">الكمية</div><input class="input num" id="bqQty" inputmode="decimal"></label>' +
        '<label><div class="fl">الوحدة</div><input class="input" id="bqUnit" value="م²"></label>' +
        '<label><div class="fl">السعر</div><input class="input num" id="bqPrice" inputmode="decimal"></label>' +
        '<button class="btn primary" id="bqAdd" style="grid-column:1/5">ضيف البند</button></div></div>' +

        '<div class="panel"><div class="panel-head"><h2>مصاريف المشروع</h2><div class="spacer"></div><span class="chip">' + sens(money(costTotal(pr))) + '</span></div>' +
        '<div class="tbl-wrap" style="max-height:240px"><table><thead><tr><th style="width:26%">التاريخ</th><th style="width:24%">النوع</th><th style="width:30%">البيان</th><th style="width:20%">المبلغ</th></tr></thead><tbody>' + costRows + '</tbody></table></div>' +
        '<div style="padding:12px;display:grid;grid-template-columns:1fr .8fr 1.2fr;gap:8px;align-items:end">' +
        '<label><div class="fl">النوع</div><select class="input" id="csKind">' + kinds + '</select></label>' +
        '<label><div class="fl">المبلغ</div><input class="input num" id="csAmt" inputmode="decimal"></label>' +
        '<label><div class="fl">البيان</div><input class="input" id="csNote" placeholder="حديد وأسمنت"></label>' +
        '<button class="btn primary" id="csAdd" style="grid-column:1/4">سجّل المصروف</button></div></div></div>' +

        '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تحصيلات العميل</h2><div class="spacer"></div><span class="chip">' + money(collected(pr)) + '</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th style="width:30%">التاريخ</th><th style="width:40%">النوع</th><th style="width:30%">المبلغ</th></tr></thead><tbody>' + payRows + '</tbody></table></div>' +
        '<div style="padding:12px;display:grid;grid-template-columns:1fr 1.4fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">المبلغ</div><input class="input num" id="pmAmt" inputmode="decimal"></label>' +
        '<label><div class="fl">النوع</div><input class="input" id="pmKind" placeholder="دفعة تعاقد / مستخلص"></label>' +
        '<label><div class="fl">وسيلة السداد</div><select class="input" id="pmMethod">' + (window.QEngine ? window.QEngine.PAY_METHODS : ['كاش']).map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></label>' +
        '<label><div class="fl">رقم شهادة الخصم</div><input class="input" id="pmCert" placeholder="لو خصم منبع"></label>' +
        '<button class="btn primary" id="pmAdd">سجّل التحصيل</button></div></div>';
    } else {
      var rows3 = p.projects.map(function (pr) {
        var cv = contractValue(pr), ex = execValue(pr), mg = margin(pr);
        return '<tr><td>' + esc(pr.name) + '</td><td class="num">' + money(cv) + '</td><td class="num">' + money(ex) + '</td>' +
          '<td class="num">' + sens(money(costTotal(pr))) + '</td>' +
          '<td class="num" style="color:' + (mg >= 0 ? 'var(--success-text)' : 'var(--danger-text)') + '">' + sens(money(mg)) + '</td>' +
          '<td class="num">' + (ex ? Math.round((mg / ex) * 100) + '٪' : '—') + '</td>' +
          '<td class="num">' + money(retentionHeld(pr)) + '</td><td class="num">' + money(collected(pr)) + '</td><td class="num">' + money(dueNow(pr)) + '</td></tr>';
      }).join('');
      body = '<div class="panel"><div class="panel-head"><h2>حساب كل مشروع</h2><div class="spacer"></div><span class="chip">العقد ناقص التكلفة والمحتجز</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المشروع</th><th>قيمة العقد</th><th>المنفذ</th><th>التكلفة</th><th>الهامش</th><th>هامش المنفذ ٪</th><th>محتجز محتفظ به</th><th>المحصّل</th><th>المستخلص</th></tr></thead><tbody>' + rows3 + '</tbody></table></div>' +
        '<div style="padding:10px 18px;border-top:1px solid var(--border)">' + (window.QEngine ? window.QEngine.invoiceLine(p.projects.reduce(function (a, x) { return a + dueNow(x); }, 0), 'إجمالي المستخلصات قبل الضريبة') : '') + '</div>' +
      '<div style="padding:12px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">الهامش = قيمة الأعمال المنفذة − التكلفة الفعلية (المحتجز مش تكلفة — بيظهر كأصل). المستخلص = المنفذ − محتجز نسبته من المنفذ − استهلاك المقدم − خصومات − المحصّل.</div></div>';
    }
    return head + tabsHtml + body;
  }

  function bind() {
    document.querySelectorAll('[data-mktab]').forEach(function (b) {
      b.onclick = function () { tab = this.getAttribute('data-mktab'); window.__qarar2.go('mokawalat'); };
    });
    document.querySelectorAll('[data-mkopen]').forEach(function (b) {
      b.onclick = function () { openId = this.getAttribute('data-mkopen'); tab = 'boq'; window.__qarar2.go('mokawalat'); };
    });
    var pk = $('mkPick');
    if (pk) pk.onchange = function () { openId = this.value; window.__qarar2.go('mokawalat'); };
    var a = $('mkAdd');
    if (a) a.onclick = function () {
      var r = addProject({ name: $('mkName').value, client: $('mkClient').value, contract: $('mkVal').value, retention: $('mkRet').value, days: $('mkDays').value });
      if (!r.ok) { $('mkMsg').textContent = r.msg; $('mkMsg').className = 'qdate-hint bad'; return; }
      window.__qarar2.go('mokawalat');
    };
    var bq = $('bqAdd');
    if (bq) bq.onclick = function () {
      var r = addBoq(openId, { desc: $('bqDesc').value, qty: $('bqQty').value, unit: $('bqUnit').value, price: $('bqPrice').value });
      if (!r.ok) { alert(r.msg); return; }
      window.__qarar2.go('mokawalat');
    };
    var cs = $('csAdd');
    if (cs) cs.onclick = function () {
      var r = addCost(openId, { kind: $('csKind').value, amount: $('csAmt').value, note: $('csNote').value });
      if (!r.ok) { alert(r.msg); return; }
      window.__qarar2.go('mokawalat');
    };
    var pm = $('pmAdd');
    if (pm) pm.onclick = function () {
      var r = addPayment(openId, { amount: $('pmAmt').value, kind: $('pmKind').value, method: $('pmMethod') ? $('pmMethod').value : 'كاش', certNo: $('pmCert') ? $('pmCert').value : '' });
      if (!r.ok) { alert(r.msg); return; }
      window.__qarar2.go('mokawalat');
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-bqdone]'), function (el) {
      el.onchange = function () { setDone(openId, el.getAttribute('data-bqdone'), el.value); window.__qarar2.go('mokawalat'); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mkrel]'), function (el) {
      el.onclick = function () { releaseRetention(el.getAttribute('data-mkrel')); };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mkproof]'), function (el) {
      el.onclick = function () {
        var id = el.getAttribute('data-mkproof'), p = load();
        var pr = p.projects.filter(function (x) { return x.id === id; })[0]; if (!pr) return;
        window.QUI.modal({
          title: 'إثبات الإنجاز — ' + pr.name,
          sub: 'صور قبل وبعد وتأكيد العميل — بتتخزن في مخزن الملفات وبيتسجل المرجع بس.',
          okText: 'إغلاق',
          body: window.QEngine ? window.QEngine.proofPanel(id, pr.proof, function (pf) { saveProof(id, pf); }, { jobType: 'mokawalat', branch: pr.branch }) : '',
          onMount: function () {
            if (window.QEngine) window.QEngine.bindProof(id, pr.proof, function (pf) { saveProof(id, pf); window.__qarar2.go('mokawalat'); }, { jobType: 'mokawalat', branch: pr.branch });
          },
          onOk: function () { window.__qarar2.go('mokawalat'); }
        });
      };
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-mkded]'), function (el) {
      el.onclick = function () { addDeduction(el.getAttribute('data-mkded')); };
    });
  }

  window.QMokawalat = { render: view, bind: bind, load: load, save: save, addProject: addProject, addBoq: addBoq, addCost: addCost, addPayment: addPayment, setProgress: setProgress, setDone: setDone, saveProof: saveProof, releaseRetention: releaseRetention, addDeduction: addDeduction,
    contractValue: contractValue, costTotal: costTotal, collected: collected, dueNow: dueNow, margin: margin, marginFull: marginFull, boqTotal: boqTotal,
    execValue: execValue, execPct: execPct, retentionAccrued: retentionAccrued, retentionHeld: retentionHeld, advanceUsed: advanceUsed, advanceTotal: advanceTotal, deductions: deductions, collectedCash: collectedCash, advanceOpen: advanceOpen };
})();
