/* QARAR 2 — كهرباء (نوع 59): شغل بالمراحل (معاينة ← عرض سعر ← تنفيذ ← اختبار ← تسليم ← تحصيل).
   كل رقم من بياناتك: نقاط الكهرباء بسعرها، خامات بتتخصم من المخزون، مصنعية، اختبار عزل مطلوب قبل التسليم، وضمان بيبدأ من التسليم. */
(function () {
  var KEY = 'electric';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  function sens(v) { return (window.QSec && !window.QSec.can('sensitive')) ? '•••' : v; }

  var STAGES = ['معاينة', 'عرض سعر', 'تنفيذ', 'اختبار', 'تسليم', 'متحصّل'];
  var CLOSED = ['متحصّل', 'مفيش شغل'];
  var KINDS = ['شقة سكنية', 'فيلا', 'محل تجاري', 'لوحة توزيع', 'إنارة حديقة', 'صيانة دورية'];

  function blank() {
    return { settings: { name: 'مكتب كهرباء', hourRate: 60, warrantyMonths: 12 }, seeded: false, parts: [], jobs: [], log: [] };
  }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.parts = p.parts || []; p.jobs = p.jobs || []; p.log = p.log || [];
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    [['كابل 3×2.5', 'CBL-25', 'كابلات', 'متر', 300, 28, 42], ['كابل 3×4', 'CBL-40', 'كابلات', 'متر', 180, 44, 65],
     ['ماسورة مرنة 20', 'CON-20', 'مواسير', 'متر', 400, 6, 11], ['مفتاح إنارة', 'SW-01', 'مفاتيح', 'قطعة', 60, 55, 95],
     ['فيشة 3 طرف', 'SKT-03', 'مفاتيح', 'قطعة', 80, 48, 85], ['قاطع 16 أمبير', 'BRK-16', 'قواطع', 'قطعة', 40, 130, 210],
     ['لوحة توزيع 12 خط', 'PNL-12', 'لوحات', 'قطعة', 10, 950, 1450], ['شريط لحام حراري', 'TAPE-01', 'مستهلكات', 'لفة', 50, 12, 25]].forEach(function (x, i) {
      p.parts.push({ id: 'EL-' + ('00' + (i + 1)).slice(-3), name: x[0], sku: x[1], group: x[2], unit: x[3], qty: x[4], cost: x[5], price: x[6], minQty: 10 });
    });
    var now = Date.now(), D = 86400000;
    var J = [
      ['شقة سكنية', 'أ. كريم — 6 أكتوبر', 'تسليم', 0, 8, 6, true, 90, 12],
      ['لوحة توزيع', 'ورشة الصفا', 'تنفيذ', 2500, 4, 0, false, 0, 0],
      ['صيانة دورية', 'عمارة الياسمين', 'عرض سعر', 0, 2, 0, false, 0, 0],
      ['فيلا', 'م. هشام — الشيخ زايد', 'متحصّل', 0, 30, 4, true, 40, 0]
    ];
    J.forEach(function (x, i) {
      var j = { id: 'EJ-' + ('00' + (i + 1)).slice(-3), kind: x[0], client: x[1], stage: x[2], labor: x[3],
        points: [], parts: [], hours: x[4], hourRate: p.settings.hourRate, paid: 0, visitFee: 250,
        approved: x[2] !== 'معاينة' && x[2] !== 'عرض سعر', approvedAt: x[2] !== 'معاينة' && x[2] !== 'عرض سعر' ? new Date(now - x[5] * D).toISOString() : null,
        tests: x[6] ? [{ id: uid('TS'), name: 'مقاومة العزل', value: 250, unit: 'ميجا أوم', pass: true, at: new Date(now - 6 * D).toISOString(), by: 'فني المكتب' }] : [],
        warrantyMonths: x[6] ? x[8] : 0, warrantyFrom: x[6] ? new Date(now - 6 * D).toISOString() : null,
        opened: new Date(now - x[5] * D).toISOString(), due: new Date(now + (x[7] ? 0 : 7) * D).toISOString(),
        closed: x[2] === 'متحصّل' ? new Date(now - 4 * D).toISOString() : null, note: '' };
      if (i === 0) {
        j.points = [{ id: uid('PT'), desc: 'نقاط إنارة', qty: 34, price: 320 }, { id: uid('PT'), desc: 'نقاط بريزة', qty: 22, price: 380 }];
        j.parts = [{ partId: 'EL-001', name: 'كابل 3×2.5', unit: 'متر', qty: 140, cost: 28, price: 42 }, { partId: 'EL-007', name: 'لوحة توزيع 12 خط', unit: 'قطعة', qty: 1, cost: 950, price: 1450 }];
        j.paid = 30000;
      }
      if (i === 1) {
        j.points = [{ id: uid('PT'), desc: 'نقاط قوى', qty: 12, price: 450 }];
        j.parts = [{ partId: 'EL-002', name: 'كابل 3×4', unit: 'متر', qty: 60, cost: 44, price: 65 }];
        j.paid = 5000;
      }
      if (i === 3) {
        j.points = [{ id: uid('PT'), desc: 'نقاط كاملة', qty: 60, price: 520 }];
        j.parts = [{ partId: 'EL-003', name: 'ماسورة مرنة 20', unit: 'متر', qty: 120, cost: 6, price: 11 }];
        j.paid = j.labor + 60 * 520 + 120 * 11;
      }
      p.jobs.push(j);
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بداية: ' + p.parts.length + ' خامة و' + p.jobs.length + ' شغلانة' });
  }

  /* ---------- حسابات ---------- */
  function pointsPrice(j) { return (j.points || []).reduce(function (a, p) { return a + num(p.qty) * num(p.price); }, 0); }
  function pointsCount(j) { return (j.points || []).reduce(function (a, p) { return a + num(p.qty); }, 0); }
  function partsPrice(j) { return (j.parts || []).reduce(function (a, l) { return a + num(l.price) * num(l.qty); }, 0); }
  function partsCost(j) { return (j.parts || []).reduce(function (a, l) { return a + num(l.cost) * num(l.qty); }, 0); }
  /* ساعات المرحلة المسجلة بالأزرار هي الأصل؛ الساعات المكتوبة يدوي بديل لو مفيش تسجيل */
  function hoursOf(j) { var sh = window.QEngine ? window.QEngine.stageHours(j) : 0; return sh > 0 ? sh : num(j.hours); }
  function laborCost(j) { return hoursOf(j) * num(j.hourRate); }
  function jobTotal(j) { return num(j.labor) + pointsPrice(j) + partsPrice(j) + (j.noWork ? num(j.visitFee) : 0); }
  function jobCost(j) { return partsCost(j) + laborCost(j); }
  function jobMargin(j) { return jobTotal(j) - jobCost(j); }
  /* قيمة الفاتورة = قيمة الأعمال + الضريبة. خصم المنبع مش بيقلل الفاتورة — بيتسجل كوسيلة سداد */
  function inv(j) {
    return window.QEngine ? window.QEngine.invoice(jobTotal(j), { type: 'خدمة', customer: j.client })
      : { subtotal: jobTotal(j), vat: 0, gross: jobTotal(j), wh: 0, net: jobTotal(j), enabled: false };
  }
  function jobRest(j) { return Math.max(0, inv(j).gross - num(j.paid)); }
  function openJobs(p) { return p.jobs.filter(function (j) { return CLOSED.indexOf(j.stage) < 0; }); }
  function testsPassed(j) { return (j.tests || []).length > 0 && (j.tests || []).every(function (t) { return t.pass; }); }
  function warrantyEnd(j) {
    if (!j.warrantyFrom || !num(j.warrantyMonths)) return null;
    var d = new Date(j.warrantyFrom); d.setMonth(d.getMonth() + num(j.warrantyMonths)); return d.toISOString();
  }
  function warrantyActive(j) { var e = warrantyEnd(j); return !!(e && new Date(e).getTime() > Date.now()); }

  /* ---------- حركات ---------- */
  function addJob(o) {
    var p = load();
    if (!String(o.kind || '').trim()) return { ok: false, msg: 'اكتب نوع الشغل' };
    if (!String(o.client || '').trim()) return { ok: false, msg: 'اكتب العميل والعنوان' };
    var j = { id: uid('EJ'), kind: String(o.kind).trim(), client: String(o.client).trim(), stage: 'معاينة', labor: num(o.labor),
      points: [], parts: [], hours: 0, hourRate: p.settings.hourRate, paid: 0, visitFee: num(o.visitFee) || 250,
      approved: false, approvedAt: null, tests: [], warrantyMonths: 0, warrantyFrom: null,
      opened: new Date().toISOString(), due: new Date(Date.now() + (num(o.days) || 7) * 86400000).toISOString(), closed: null, note: '' };
    p.jobs.unshift(j); save(p);
    if (window.QSec) window.QSec.audit('شغل كهرباء جديد: ' + j.kind + ' — ' + j.client, { module: 'electric' });
    return { ok: true, job: j };
  }
  function addPoint(jobId, desc, qty, price) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الشغلانة مش موجودة' };
    if (!String(desc || '').trim()) return { ok: false, msg: 'اكتب نوع النقطة' };
    if (!(num(qty) > 0)) return { ok: false, msg: 'عدد النقاط لازم أكبر من صفر' };
    j.points.push({ id: uid('PT'), desc: String(desc).trim(), qty: num(qty), price: num(price) });
    if (j.approved) { j.approved = false; j.approvedAt = null; }
    save(p);
    return { ok: true, total: jobTotal(j) };
  }
  function addPart(jobId, partId, qty) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0], m = p.parts.filter(function (x) { return x.id === partId; })[0];
    if (!j || !m) return { ok: false, msg: 'الشغلانة أو الخامة مش موجودة' };
    if (!(num(qty) > 0)) return { ok: false, msg: 'الكمية لازم أكبر من صفر' };
    if (num(qty) > num(m.qty)) return { ok: false, msg: 'الخامة مش كفاية: فاضل ' + fmt(m.qty) + ' ' + m.unit };
    j.parts.push({ partId: m.id, name: m.name, unit: m.unit, qty: num(qty), cost: num(m.cost), price: num(m.price) });
    m.qty = num(m.qty) - num(qty);
    save(p);
    return { ok: true, left: m.qty };
  }
  function setHours(jobId, hours) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    if (num(hours) < 0) return { ok: false, msg: 'الساعات مش بالسالب' };
    j.hours = num(hours); save(p); return { ok: true, cost: jobCost(j) };
  }
  /* السعر لازم يتعتمد قبل التنفيذ، وأي نقطة زيادة بترجّع الاعتماد */
  function approve(jobId, amount) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الشغلانة مش موجودة' };
    var v = num(amount);
    if (!(v > 0)) return { ok: false, msg: 'اكتب المبلغ المتفق عليه' };
    j.approved = true; j.approvedAt = new Date().toISOString(); j.approvedTotal = v;
    var rest = v - pointsPrice(j) - partsPrice(j);
    if (rest >= 0) j.labor = rest;
    save(p);
    if (window.QSec) window.QSec.audit('اعتماد عرض سعر كهرباء ' + j.kind + ': ' + money(v), { module: 'electric' });
    return { ok: true, total: jobTotal(j) };
  }
  /* اختبار العزل/التأريض — لازم يعدّي قبل التسليم */
  function addTest(jobId, o) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الشغلانة مش موجودة' };
    if (!String(o.name || '').trim()) return { ok: false, msg: 'اكتب اسم الاختبار' };
    j.tests.push({ id: uid('TS'), name: String(o.name).trim(), value: num(o.value), unit: String(o.unit || '').trim(),
      pass: !!o.pass, at: new Date().toISOString(), by: String(o.by || '').trim() });
    save(p);
    if (window.QSec) window.QSec.audit('اختبار «' + o.name + '» على ' + j.kind + ': ' + (o.pass ? 'عدّى' : 'ماعدّاش'), { module: 'electric' });
    return { ok: true, passed: testsPassed(j) };
  }
  function noWork(jobId, fee) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    j.noWork = true; j.visitFee = num(fee); j.stage = 'مفيش شغل'; j.closed = new Date().toISOString();
    save(p); return { ok: true };
  }
  function setStage(jobId, stage) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j || STAGES.indexOf(stage) < 0) return { ok: false, msg: 'مرحلة غير معروفة' };
    if (stage === 'تنفيذ' && !j.approved) return { ok: false, msg: 'عرض السعر لسه ماتعتمدش — اعتمده مع العميل الأول' };
    if (stage === 'تسليم' && !testsPassed(j)) return { ok: false, msg: 'لازم اختبار عزل أو تأريض يعدّي قبل التسليم' };
    j.stage = stage;
    if (stage === 'تسليم') {
      j.warrantyFrom = new Date().toISOString();
      j.warrantyMonths = j.warrantyMonths || (load().settings.warrantyMonths || 12);
    }
    if (stage === 'متحصّل') { j.paid = jobTotal(j); j.closed = new Date().toISOString(); }
    save(p);
    if (window.QSec) window.QSec.audit('شغل ' + j.kind + ' بقى «' + stage + '»', { module: 'electric' });
    return { ok: true };
  }
  function collect(jobId, amount, method, certNo) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الشغلانة مش موجودة' };
    var v = num(amount);
    if (!(v > 0)) return { ok: false, msg: 'المبلغ لازم أكبر من صفر' };
    j.collections = j.collections || [];
    j.collections.push({ id: uid('CO'), at: new Date().toISOString(), amount: v, method: method || 'كاش', certNo: String(certNo || '').trim() });
    j.paid = num(j.paid) + v;
    save(p);
    if (window.QSec) window.QSec.audit('تحصيل كهرباء (' + (method || 'كاش') + '): ' + money(v) + ' — ' + j.kind, { module: 'electric' });
    return { ok: true, rest: jobRest(j) };
  }
  function saveProof(jobId, proof) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    j.proof = proof; save(p); return { ok: true };
  }
  function stageStart(jobId, stage) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    var r = window.QEngine ? window.QEngine.stageStart(j, stage) : { ok: false };
    if (r.ok) save(p);
    return r;
  }
  function stageEnd(jobId, stage) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    var r = window.QEngine ? window.QEngine.stageEnd(j, stage) : { ok: false };
    if (r.ok) save(p);
    return r;
  }
  /* مطالبة ضمان: بتتربط بالشغلانة الأصلية، وبتحدد داخل النطاق ولا لأ، والتكلفة على الأصل */
  function linkWarranty(jobId, origId) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    var orig = p.jobs.filter(function (x) { return x.id === origId; })[0];
    if (!j || !orig) return { ok: false, msg: 'الشغلانة أو الأصل مش موجود' };
    if (j.id === orig.id) return { ok: false, msg: 'مش ممكن تربط الشغلانة بنفسها' };
    var r = window.QEngine ? window.QEngine.linkWarranty(j, orig) : { ok: false };
    if (!r.ok) return r;
    j.chargeTo = orig.id;
    orig.warrantyClaims = orig.warrantyClaims || [];
    orig.warrantyClaims.push({ id: j.id, at: new Date().toISOString(), inScope: r.inScope });
    save(p);
    if (window.QSec) window.QSec.audit('مطالبة ضمان على «' + orig.kind + '» — ' + (r.inScope ? 'داخل النطاق' : 'خارج النطاق'), { module: 'electric' });
    return r;
  }
  function addPartStock(o) {
    var p = load();
    if (!String(o.name || '').trim()) return { ok: false, msg: 'اسم الخامة مطلوب' };
    p.parts.push({ id: uid('EL'), name: String(o.name).trim(), sku: '', group: o.group || 'خامات', unit: o.unit || 'قطعة',
      qty: num(o.qty), cost: num(o.cost), price: num(o.price), minQty: 10 });
    save(p); return { ok: true };
  }

  function kpi(t, v, d, tone) {
    return '<div class="kpi ' + (tone || '') + '" style="flex:1 1 200px"><div class="kpi-t">' + t + '</div><div class="kpi-v">' + v + '</div><div class="kpi-d">' + d + '</div></div>';
  }

  var tab = 'jobs';
  function view(which) {
    if (which) tab = which;
    var p = load();
    var open = openJobs(p), done = p.jobs.filter(function (j) { return j.stage === 'متحصّل'; });
    var rest = open.reduce(function (a, j) { return a + jobRest(j); }, 0);
    var revenue = done.reduce(function (a, j) { return a + jobTotal(j); }, 0);
    var warranty = p.jobs.filter(warrantyActive);
    var tabs = [['jobs', 'الشغلانات'], ['parts', 'الخامات'], ['report', 'الحساب']];
    var head = '<div class="page-head"><div><h1>كهرباء</h1><div class="desc">شغل بالمراحل: معاينة، عرض سعر معتمد قبل التنفيذ، نقاط بسعرها، خامات بتتخصم من المخزون، اختبار عزل لازم يعدّي قبل التسليم، وضمان بيبدأ من التسليم.</div></div>' +
      '<div style="display:flex;gap:8px"><span class="chip">' + fmt(open.length) + ' شغلانة مفتوحة</span>' +
      (warranty.length ? '<span class="chip gold">' + fmt(warranty.length) + ' في الضمان</span>' : '') + '</div></div>';
    var tabsHtml = '<div class="qtabs">' + tabs.map(function (t) {
      return '<button class="qtab' + (tab === t[0] ? ' on' : '') + '" data-eltab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    var body = '';

    if (tab === 'jobs') {
      var rows = p.jobs.map(function (j) {
        var idx = STAGES.indexOf(j.stage), next = (idx >= 0 && idx < STAGES.length - 1) ? STAGES[idx + 1] : null;
        if (j.stage === 'مفيش شغل') next = null;
        return '<tr><td><b>' + esc(j.kind) + '</b><div style="font-size:11px;color:var(--text-3);margin-top:3px">' + esc(j.client) + '</div></td>' +
          '<td><span class="tag ' + (j.stage === 'متحصّل' ? 'ok' : (j.stage === 'تسليم' ? 'warn' : '')) + '">' + esc(j.stage) + '</span>' +
          (j.approved ? '<div style="font-size:10.5px;color:var(--success-text);margin-top:3px">معتمد ' + money(j.approvedTotal || jobTotal(j)) + '</div>' : '<div style="font-size:10.5px;color:var(--warning-text);margin-top:3px">سعر غير معتمد</div>') +
          (j.tests.length && testsPassed(j) ? '<div style="font-size:10.5px;color:var(--success-text)">اختبار عدّى</div>' : '') +
          (window.QEngine && window.QEngine.proofComplete(j.proof) ? '<div style="font-size:10.5px;color:var(--success-text)">إثبات كامل</div>' : '') +
          (window.QEngine && window.QEngine.stageHours(j) ? '<div style="font-size:10.5px;color:var(--text-3)">' + window.QEngine.stageHours(j) + ' ساعة مسجلة</div>' : '') +
          (j.warrantyOf ? '<div style="font-size:10.5px">' + (window.QEngine ? window.QEngine.warrantyTag(j) : '') + '</div>' : '') + '</td>' +
          '<td class="num">' + fmt(pointsCount(j)) + '</td>' +
          '<td class="num">' + money(jobTotal(j)) + '<div style="font-size:10.5px;color:var(--text-3)">فاتورة ' + money(inv(j).gross) + '</div></td>' +
          '<td class="num">' + sens(money(jobCost(j))) + '</td>' +
          '<td class="num" style="color:' + (jobMargin(j) >= 0 ? 'var(--success-text)' : 'var(--danger-text)') + '">' + sens(money(jobMargin(j))) + '</td>' +
          '<td class="num">' + money(jobRest(j)) + (inv(j).enabled ? '<div style="font-size:10.5px;color:var(--text-3)">فاتورة ' + money(inv(j).gross) + '</div>' : '') + '</td>' +
          '<td style="white-space:nowrap">' + esc(arD(j.due)) + '</td>' +
          '<td style="white-space:nowrap;width:1%">' +
          '<button class="btn sm" data-elpoint="' + esc(j.id) + '">نقطة</button> ' +
          '<button class="btn sm" data-elpart="' + esc(j.id) + '">خامة</button> ' +
          '<button class="btn sm ghost" data-elcost="' + esc(j.id) + '">تكاليف</button> ' +
          (!j.approved ? '<button class="btn sm primary" data-elappr="' + esc(j.id) + '">اعتماد السعر</button> ' : '') +
          '<button class="btn sm ghost" data-eltest="' + esc(j.id) + '">اختبار</button> ' +
          '<button class="btn sm ghost" data-elproof="' + esc(j.id) + '">إثبات</button> ' +
          '<button class="btn sm ghost" data-eltime="' + esc(j.id) + '">وقت المراحل</button> ' +
          '<button class="btn sm ghost" data-elwar="' + esc(j.id) + '">ضمان</button> ' +
          (next ? '<button class="btn sm primary" data-elnext="' + esc(j.id) + '">' + esc(next) + '</button> ' : '') +
          (j.stage === 'معاينة' ? '<button class="btn sm ghost" data-elnowork="' + esc(j.id) + '">مفيش شغل</button> ' : '') +
          (jobRest(j) > 0 ? '<button class="btn sm ghost" data-elpay="' + esc(j.id) + '">تحصيل</button>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="9" style="padding:16px;color:var(--text-2)">مفيش شغلانات — ضيف أول واحدة من تحت.</td></tr>';
      body = '<div class="kpis top" style="display:flex;flex-wrap:wrap;gap:12px">' +
        kpi('شغل مفتوح', fmt(open.length), 'من ' + fmt(p.jobs.length) + ' شغلانة', 'green') +
        kpi('قيمة الشغل المفتوح', money(open.reduce(function (a, j) { return a + jobTotal(j); }, 0)), 'بسعر البيع', 'blue') +
        kpi('باقي عند العملاء', money(rest), 'لسه ماتحصّلش', 'gold') +
        kpi('إيراد متحصّل', sens(money(revenue)), fmt(done.length) + ' شغلانة خلصت', 'blue') +
        kpi('هامش الشغل المتحصّل', sens(money(done.reduce(function (a, j) { return a + jobMargin(j); }, 0))), 'الإيراد ناقص التكلفة', 'green') +
        kpi('خامات ناقصة', fmt(p.parts.filter(function (m) { return num(m.qty) <= num(m.minQty); }).length), 'محتاجة توريد', 'gold') + '</div>' +
        '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>الشغلانات</h2><div class="spacer"></div><span class="chip">' + fmt(p.jobs.length) + '</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الشغلانة</th><th>المرحلة</th><th>نقاط</th><th>الإجمالي</th><th>التكلفة</th><th>الهامش</th><th>الباقي</th><th>التسليم</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div style="padding:10px 18px;border-top:1px solid var(--border)">' + (window.QEngine ? window.QEngine.invoiceLine(p.jobs.reduce(function (a, j) { return a + jobTotal(j); }, 0), 'إجمالي الشغلانات قبل الضريبة') : '') + '</div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.2fr 1.4fr .8fr .6fr .6fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">الشغل</div><input class="input" id="ejKind" placeholder="شقة / لوحة توزيع"></label>' +
        '<label><div class="fl">العميل والعنوان</div><input class="input" id="ejClient" placeholder="أ. كريم — 6 أكتوبر"></label>' +
        '<label><div class="fl">مصنعية مبدئية</div><input class="input num" id="ejLabor" inputmode="decimal"></label>' +
        '<label><div class="fl">بعد (يوم)</div><input class="input num" id="ejDays" inputmode="numeric" value="7"></label>' +
        '<label><div class="fl">قيمة المعاينة</div><input class="input num" id="ejVisitFee" inputmode="decimal" value="250"></label>' +
        '<div style="display:flex;align-items:flex-end;gap:8px"><button class="btn primary" id="ejAdd">ضيف شغلانة</button><div id="ejMsg" class="qdate-hint"></div></div></div></div>';
    } else if (tab === 'parts') {
      var mrows = p.parts.map(function (m) {
        var low = num(m.qty) <= num(m.minQty);
        return '<tr><td><b>' + esc(m.name) + '</b><div style="font-size:11px;color:var(--text-3)">' + esc(m.group) + '</div></td>' +
          '<td>' + esc(m.unit) + '</td><td class="num" style="color:' + (low ? 'var(--danger-text)' : 'var(--text)') + '">' + fmt(m.qty) + '</td>' +
          '<td class="num">' + sens(money(m.cost)) + '</td><td class="num">' + money(m.price) + '</td>' +
          '<td style="width:1%"><button class="btn sm" data-elrestock="' + esc(m.id) + '">توريد</button></td></tr>';
      }).join('') || '<tr><td colspan="6" style="padding:16px;color:var(--text-2)">مفيش خامات.</td></tr>';
      body = '<div class="panel"><div class="panel-head"><h2>الخامات</h2><div class="spacer"></div><span class="chip">بتتخصم مع كل شغلانة</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الخامة</th><th>الوحدة</th><th>المخزون</th><th>التكلفة</th><th>البيع</th><th></th></tr></thead><tbody>' + mrows + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.4fr .8fr .7fr .7fr .7fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">خامة جديدة</div><input class="input" id="emName" placeholder="كابل 3×2.5"></label>' +
        '<label><div class="fl">الوحدة</div><input class="input" id="emUnit" placeholder="متر"></label>' +
        '<label><div class="fl">الكمية</div><input class="input num" id="emQty" inputmode="decimal"></label>' +
        '<label><div class="fl">التكلفة</div><input class="input num" id="emCost" inputmode="decimal"></label>' +
        '<label><div class="fl">البيع</div><input class="input num" id="emPrice" inputmode="decimal"></label>' +
        '<div style="display:flex;align-items:flex-end;gap:8px"><button class="btn primary" id="emAdd">ضيف خامة</button><div id="emMsg" class="qdate-hint"></div></div></div></div>';
    } else {
      var rows3 = p.jobs.map(function (j) {
        var we = warrantyEnd(j);
        return '<tr><td>' + esc(j.kind) + '<div style="font-size:11px;color:var(--text-3)">' + esc(j.client) + '</div></td>' +
          '<td class="num">' + fmt(pointsCount(j)) + '</td><td class="num">' + money(jobTotal(j)) + '</td>' +
          '<td class="num">' + sens(money(jobCost(j))) + '</td>' +
          '<td class="num" style="color:' + (jobMargin(j) >= 0 ? 'var(--success-text)' : 'var(--danger-text)') + '">' + sens(money(jobMargin(j))) + '</td>' +
          '<td>' + (j.tests.length ? (testsPassed(j) ? '<span class="tag ok">عدّى</span>' : '<span class="tag bad">ماعدّاش</span>') : '<span class="tag">لسه</span>') + '</td>' +
          '<td>' + (we ? (warrantyActive(j) ? 'لحد ' + esc(arD(we)) : 'خلص ' + esc(arD(we))) : '—') + '</td></tr>';
      }).join('');
      body = '<div class="panel"><div class="panel-head"><h2>حساب الشغل</h2><div class="spacer"></div><span class="chip">الهامش = الإجمالي − التكلفة</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الشغلانة</th><th>نقاط</th><th>الإجمالي</th><th>التكلفة</th><th>الهامش</th><th>اختبار</th><th>الضمان</th></tr></thead><tbody>' + rows3 + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">التكلفة = خامات بسعر التكلفة + ساعات العمل × سعر الساعة. الضمان بيبدأ من يوم التسليم ومدته من إعدادات المكتب.</div></div>';
    }
    return head + tabsHtml + body;
  }

  function bind() {
    document.querySelectorAll('[data-eltab]').forEach(function (b) {
      b.onclick = function () { tab = b.getAttribute('data-eltab'); window.__qarar2.go('electric'); };
    });
    var add = $('ejAdd');
    if (add) add.onclick = function () {
      var r = addJob({ kind: $('ejKind').value, client: $('ejClient').value, labor: $('ejLabor').value, days: $('ejDays').value, visitFee: $('ejVisitFee').value });
      if (!r.ok) { $('ejMsg').textContent = r.msg; $('ejMsg').className = 'qdate-hint bad'; return; }
      window.__qarar2.go('electric');
    };
    document.querySelectorAll('[data-elnext]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elnext'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var idx = STAGES.indexOf(j.stage), next = STAGES[idx + 1];
        var r = setStage(id, next);
        if (!r.ok) { alert(r.msg); return; }
        window.__qarar2.go('electric');
      };
    });
    document.querySelectorAll('[data-elpoint]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elpoint');
        window.QUI.modal({
          title: 'نقطة كهرباء',
          sub: 'النقاط بسعرها هي أساس المقايسة — أي نقطة زيادة بترجّع اعتماد السعر.',
          okText: 'ضيف النقطة',
          body: '<label><div class="fl">نوع النقطة</div><input class="input" id="epDesc" placeholder="نقاط إنارة / بريزة / تكييف"></label>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">' +
            '<label><div class="fl">العدد</div><input class="input num" id="epQty" inputmode="decimal"></label>' +
            '<label><div class="fl">سعر النقطة</div><input class="input num" id="epPrice" inputmode="decimal"></label></div>',
          onOk: function (h, api) {
            var r = addPoint(id, h.querySelector('#epDesc').value, h.querySelector('#epQty').value, h.querySelector('#epPrice').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('electric');
          }
        });
      };
    });
    document.querySelectorAll('[data-elpart]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elpart'), p = load();
        var opts = p.parts.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.name) + ' — فاضل ' + fmt(m.qty) + ' ' + esc(m.unit) + '</option>'; }).join('');
        window.QUI.modal({
          title: 'خامة على الشغلانة', sub: 'الكمية بتتخصم من المخزون وبتدخل تكلفة الشغلانة.', okText: 'خصم وإضافة',
          body: '<label><div class="fl">الخامة</div><select class="input" id="elpMat">' + opts + '</select></label>' +
            '<label style="display:block;margin-top:10px"><div class="fl">الكمية</div><input class="input num" id="elpQty" inputmode="decimal"></label>',
          onOk: function (h, api) {
            var r = addPart(id, h.querySelector('#elpMat').value, h.querySelector('#elpQty').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('electric');
          }
        });
      };
    });
    document.querySelectorAll('[data-elcost]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elcost'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        window.QUI.modal({
          title: 'تكاليف الشغلانة — ' + j.kind, sub: 'ساعات العمل بسعر الساعة + خامات بسعر التكلفة.', okText: 'حفظ',
          body: '<label><div class="fl">ساعات العمل</div><input class="input num" id="elHours" value="' + num(j.hours) + '" inputmode="decimal"></label>' +
            '<div style="margin-top:10px;font-size:11.5px;color:var(--text-2)">سعر الساعة ' + money(j.hourRate) + ' — خامات ' + sens(money(partsCost(j))) + ' — إجمالي التكلفة ' + sens(money(jobCost(j))) + '.<br>' +
            (window.QEngine && window.QEngine.stageHours(j) > 0 ? 'الساعات المستخدمة في التكلفة: ' + window.QEngine.stageHours(j) + ' ساعة مسجلة من أزرار المراحل (المكتوب تحت بيتجاهل).' : 'مفيش ساعات مراحل مسجلة — التكلفة بتستخدم الساعات المكتوبة هنا.') + '</div>',
          onOk: function (h, api) {
            var r = setHours(id, h.querySelector('#elHours').value);
            if (!r.ok) { api.msg(r.msg || 'مش عارف أحفظ', true); return false; }
            window.__qarar2.go('electric');
          }
        });
      };
    });
    document.querySelectorAll('[data-elappr]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elappr'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        window.QUI.modal({
          title: 'اعتماد عرض السعر', sub: 'اتكلمت مع العميل ووافق على المبلغ ده؟', okText: 'اعتمد',
          body: '<label><div class="fl">المبلغ المتفق عليه</div><input class="input num" id="elaAmt" value="' + num(jobTotal(j)) + '" inputmode="decimal"></label>' +
            '<div style="margin-top:10px;font-size:11.5px;color:var(--text-2)">نقاط ' + money(pointsPrice(j)) + ' + خامات ' + money(partsPrice(j)) + ' + مصنعية ' + money(j.labor) + '.</div>',
          onOk: function (h, api) {
            var r = approve(id, h.querySelector('#elaAmt').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('electric');
          }
        });
      };
    });
    document.querySelectorAll('[data-eltest]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-eltest');
        window.QUI.modal({
          title: 'اختبار قبل التسليم', sub: 'اختبار العزل أو التأريض لازم يعدّي قبل ما الشغل يتسلّم.', okText: 'سجّل الاختبار',
          body: '<label><div class="fl">اسم الاختبار</div><input class="input" id="eltName" value="مقاومة العزل"></label>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px">' +
            '<label><div class="fl">القراءة</div><input class="input num" id="eltVal" inputmode="decimal"></label>' +
            '<label><div class="fl">الوحدة</div><input class="input" id="eltUnit" value="ميجا أوم"></label></div>' +
            '<label style="display:block;margin-top:10px"><div class="fl">مين عمل الاختبار</div><input class="input" id="eltBy" placeholder="اسم الفني"></label>' +
            '<label style="display:flex;gap:8px;align-items:center;margin-top:12px"><input type="checkbox" id="eltPass" checked> <span style="font-size:12px">الاختبار عدّى</span></label>',
          onOk: function (h, api) {
            var r = addTest(id, { name: h.querySelector('#eltName').value, value: h.querySelector('#eltVal').value,
              unit: h.querySelector('#eltUnit').value, by: h.querySelector('#eltBy').value, pass: h.querySelector('#eltPass').checked });
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('electric');
          }
        });
      };
    });
    document.querySelectorAll('[data-elproof]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elproof'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var m = window.QUI.modal({
          title: 'إثبات الإنجاز — ' + j.kind,
          sub: 'صورة قبل وصورة بعد وتأكيد العميل، بوقتها. الصورة اللي ماتاخدتش يوم الشغل مش هتتاخد بعد شهر.',
          okText: 'إغلاق',
          body: window.QEngine ? window.QEngine.proofPanel(id, j.proof, function (proof) { saveProof(id, proof); }, { jobType: 'electric', branch: j.branch }) : '',
          onMount: function (h) {
            if (window.QEngine) window.QEngine.bindProof(id, j.proof, function (proof) {
              saveProof(id, proof);
              var mm = window.QUI.modal({ title: 'اتحفظ الإثبات', sub: 'الصور والتأكيد اتسجلوا بوقتهم.', okText: 'تمام', body: '' });
              setTimeout(function () { mm.close(); window.__qarar2.go('electric'); }, 700);
            });
          },
          onOk: function () { window.__qarar2.go('electric'); }
        });
        return m;
      };
    });
    document.querySelectorAll('[data-eltime]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-eltime'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var rows = window.QEngine ? window.QEngine.stageRows(j, STAGES.slice(0, 5)) : '';
        var btns = STAGES.slice(0, 5).map(function (s) {
          var cur = (j.timing || {})[s] || {};
          if (!cur.start) return '<button class="btn sm" data-tstart="' + s + '">ابدأ ' + s + '</button>';
          if (!cur.end) return '<button class="btn sm primary" data-tend="' + s + '">اقفل ' + s + '</button>';
          return '<span class="chip">' + s + ' خلصت</span>';
        }).join(' ');
        window.QUI.modal({
          title: 'وقت المراحل — ' + j.kind,
          sub: 'الفني بيضغط بنفسه. الساعات بتتحسب من الأوقات دي، مش من الذاكرة.',
          okText: 'تمام',
          body: '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + btns + '</div>' +
            '<table class="q-numrtl"><thead><tr><th>المرحلة</th><th>بدأت</th><th>خلصت</th><th>المدة</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div style="margin-top:10px;font-size:12px">إجمالي الساعات المسجلة: <b>' + (window.QEngine ? window.QEngine.stageHours(j) : 0) + ' ساعة</b> — بتتحسب في التكلفة لو حبيت تستخدمها بدل الساعات اليدوية.</div>',
          onMount: function (h) {
            h.querySelectorAll('[data-tstart]').forEach(function (bb) {
              bb.onclick = function () { stageStart(id, bb.getAttribute('data-tstart')); };
            });
            h.querySelectorAll('[data-tend]').forEach(function (bb) {
              bb.onclick = function () { stageEnd(id, bb.getAttribute('data-tend')); };
            });
          },
          onOk: function () { window.__qarar2.go('electric'); }
        });
      };
    });
    document.querySelectorAll('[data-elwar]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elwar'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var cands = p.jobs.filter(function (x) { return x.id !== id && x.warrantyFrom && (x.client === j.client || x.kind === j.kind); });
        var opts = cands.map(function (x) {
          var end = window.QEngine ? window.QEngine.warrantyEndOf(x) : null;
          var active = end && new Date(end).getTime() > Date.now();
          return '<option value="' + esc(x.id) + '">' + esc(x.kind) + ' — ' + esc(x.client) + ' · ' + (active ? 'في الضمان لحد ' + esc(arD(end)) : 'الضمان خلص ' + esc(arD(end))) + '</option>';
        }).join('');
        window.QUI.modal({
          title: 'مطالبة ضمان — ' + j.kind,
          sub: 'المطالبة بتتربط بالشغلانة الأصلية، والنظام بيحكم لو داخل الضمان ولا لأ.',
          okText: 'اربط',
          body: cands.length ? '<label><div class="fl">الشغلانة الأصلية</div><select class="input" id="elwOrig">' + opts + '</select></label>' +
            '<div style="margin-top:10px;font-size:11.5px;color:var(--text-2)">لو المطالبة داخل الضمان، تكلفتها بتتحمل على الأصل. لو الضمان خلص، بتتحسب شغلانة عادية.</div>'
            : '<div style="font-size:12px;color:var(--text-2)">مفيش شغلانة أصلية بنفس العميل أو نفس النوع ليها ضمان مسجل. سجّل التسليم الأول.</div>',
          onOk: function (h, api) {
            if (!cands.length) return;
            var r = linkWarranty(id, h.querySelector('#elwOrig').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('electric');
          }
        });
      };
    });
    document.querySelectorAll('[data-elnowork]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elnowork');
        var fee = prompt('مفيش شغل تم — قيمة المعاينة اللي بتتحصّل (ج):', '250');
        if (fee === null) return;
        noWork(id, fee); window.__qarar2.go('electric');
      };
    });
    document.querySelectorAll('[data-elpay]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elpay'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var I = inv(j);
        var methods = (window.QEngine ? window.QEngine.PAY_METHODS : ['كاش']).map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('');
        var hist = (j.collections || []).map(function (c) {
          return '<tr><td>' + esc(window.QAr.date(new Date(c.at))) + '</td><td>' + esc(c.method) + (c.certNo ? ' — شهادة ' + esc(c.certNo) : '') + '</td><td class="num">' + money(c.amount) + '</td></tr>';
        }).join('');
        window.QUI.modal({
          title: 'تحصيل — ' + j.kind,
          sub: 'الفاتورة ' + money(I.gross) + ' والتحصيل بيتقسم نقدي + شهادة خصم لو العميل خصم تحت حساب الضريبة.',
          okText: 'سجّل التحصيل',
          body: '<div style="font-size:11.5px;color:var(--text-2);margin-bottom:10px">قيمة الأعمال ' + money(I.subtotal) + ' + ضريبة ' + money(I.vat) + ' = فاتورة ' + money(I.gross) + (I.wh ? ' · متوقع خصم منبع ' + money(I.wh) + ' → صافي ' + money(I.net) : '') + '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
            '<label><div class="fl">المبلغ</div><input class="input num" id="elcAmt" value="' + num(jobRest(j)) + '" inputmode="decimal"></label>' +
            '<label><div class="fl">وسيلة السداد</div><select class="input" id="elcMethod">' + methods + '</select></label></div>' +
            '<label style="display:block;margin-top:10px"><div class="fl">رقم شهادة الخصم (لو خصم منبع)</div><input class="input" id="elcCert" placeholder="رقم الشهادة"></label>' +
            (hist ? '<div style="margin-top:12px"><div class="fl">تحصيلات سابقة</div><table class="q-numrtl"><thead><tr><th>التاريخ</th><th>الوسيلة</th><th>المبلغ</th></tr></thead><tbody>' + hist + '</tbody></table></div>' : ''),
          onOk: function (h, api) {
            var r = collect(id, h.querySelector('#elcAmt').value, h.querySelector('#elcMethod').value, h.querySelector('#elcCert').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('electric');
          }
        });
      };
    });
    document.querySelectorAll('[data-elrestock]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-elrestock'), p = load();
        var m = p.parts.filter(function (x) { return x.id === id; })[0]; if (!m) return;
        var q = prompt('كام ' + m.unit + ' وصلوا؟');
        if (q == null || !(num(q) > 0)) return;
        m.qty = num(m.qty) + num(q); save(p);
        if (window.QSec) window.QSec.audit('توريد خامة كهرباء: ' + m.name + ' +' + fmt(q), { module: 'electric' });
        window.__qarar2.go('electric');
      };
    });
    var em = $('emAdd');
    if (em) em.onclick = function () {
      var r = addPartStock({ name: $('emName').value, unit: $('emUnit').value, qty: $('emQty').value, cost: $('emCost').value, price: $('emPrice').value });
      if (!r.ok) { $('emMsg').textContent = r.msg; $('emMsg').className = 'qdate-hint bad'; return; }
      window.__qarar2.go('electric');
    };
  }

  window.QElectric = { render: view, bind: bind, load: load, save: save, addJob: addJob, saveProof: saveProof, stageStart: stageStart, stageEnd: stageEnd, addPoint: addPoint, addPart: addPart,
    setHours: setHours, approve: approve, addTest: addTest, noWork: noWork, setStage: setStage, collect: collect, addPartStock: addPartStock,
    jobTotal: jobTotal, jobCost: jobCost, hoursOf: hoursOf, linkWarranty: linkWarranty, jobMargin: jobMargin, jobRest: jobRest, inv: inv, pointsCount: pointsCount, pointsPrice: pointsPrice,
    testsPassed: testsPassed, warrantyEnd: warrantyEnd, warrantyActive: warrantyActive, STAGES: STAGES, CLOSED: CLOSED };
})();
