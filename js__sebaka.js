/* QARAR 2 — سباكة (نوع 58): طلبات صيانة وتمديدات، قطع بتتخصم من المخزون، مصنعية،
   موعد زيارة، ضمان بعد الشغل، وتحصيل. كل رقم من طلباتك وقطعك. */
(function () {
  var KEY = 'sebaka';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  function sens(v) { return (window.QSec && !window.QSec.can('sensitive')) ? '•••' : v; }

  var STAGES = ['طلب', 'ميعاد', 'شغال', 'خلص', 'متحصّل'];
  /* «مفيش شغل» حالة نهائية: بتتحصّل فيها زيارة بس، والشغلانة بتتقفل من غير إصلاح */
  var CLOSED = ['متحصّل', 'مفيش شغل'];

  function blank() { return { parts: [], jobs: [], seeded: false, log: [] }; }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.parts = p.parts || []; p.jobs = p.jobs || []; p.log = p.log || [];
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    [['مواسير PPR 1/2', 'PPR-12', 'مواسير', 'متر', 60, 22, 40], ['كوع PPR', 'ELB-12', 'وصلات', 'قطعة', 80, 8, 18],
     ['خلاط حوض', 'MIX-BS', 'خلاطات', 'قطعة', 12, 320, 520], ['سيفون كامل', 'SIF-01', 'أدوات', 'طقم', 15, 180, 300],
     ['سخان 50 لتر', 'HTR-50', 'سخانات', 'قطعة', 4, 3200, 4300], ['شريط تفلون', 'TFL-01', 'مستهلكات', 'لفة', 40, 5, 12]].forEach(function (x, i) {
      p.parts.push({ id: 'SB-' + ('00' + (i + 1)).slice(-3), name: x[0], sku: x[1], group: x[2], unit: x[3], qty: x[4], cost: x[5], price: x[6], minQty: 5 });
    });
    var now = Date.now(), D = 86400000;
    [['تسليك حمام', 'أ. سعاد — فيصل', 'خلص', 350, 1], ['تركيب سخان', 'م. طارق — الهرم', 'شغال', 900, 0],
     ['كشف تسريب', 'شركة الأمل', 'طلب', 0, 2], ['تغيير خلاط مطبخ', 'أ. هاني — الدقي', 'متحصّل', 450, 6]].forEach(function (x, i) {
      p.jobs.push({ id: 'SJ-' + ('00' + (i + 1)).slice(-3), kind: x[0], client: x[1], stage: x[2], labor: x[3],
        parts: [], extras: [], approved: x[2] !== 'طلب', approvedAt: x[2] !== 'طلب' ? new Date(now - x[4] * D).toISOString() : null,
        paid: x[2] === 'متحصّل' ? x[3] : 0, visit: new Date(now + (x[4] ? x[4] * D : 0)).toISOString(),
        warranty: x[2] === 'متحصّل' ? 90 : 0, warrantyFrom: x[2] === 'متحصّل' ? new Date(now - 6 * D).toISOString() : null, opened: new Date(now - x[4] * D).toISOString(), closed: x[2] === 'متحصّل' ? new Date(now - 6 * D).toISOString() : null });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بداية: ' + p.parts.length + ' قطعة و' + p.jobs.length + ' طلب' });
  }

  function partsCost(j) { return (j.parts || []).reduce(function (a, l) { return a + num(l.cost) * num(l.qty); }, 0); }
  function partsPrice(j) { return (j.parts || []).reduce(function (a, l) { return a + num(l.price) * num(l.qty); }, 0); }
  function extrasApproved(j) { return (j.extras || []).filter(function (e) { return e.approved; }).reduce(function (a, e) { return a + num(e.amount); }, 0); }
  function extrasPending(j) { return (j.extras || []).filter(function (e) { return !e.approved; }).reduce(function (a, e) { return a + num(e.amount); }, 0); }
  function jobTotal(j) { return num(j.labor) + partsPrice(j) + extrasApproved(j) + (j.noWork ? num(j.visitFee) : 0); }
  function jobCost(j) { return partsCost(j); }
  function jobRest(j) { return Math.max(0, jobTotal(j) - num(j.paid)); }
  function openJobs(p) { return p.jobs.filter(function (j) { return CLOSED.indexOf(j.stage) < 0; }); }

  function addJob(o) {
    var p = load();
    if (!String(o.kind || '').trim()) return { ok: false, msg: 'اكتب نوع الشغل' };
    if (!String(o.client || '').trim()) return { ok: false, msg: 'اكتب العميل والعنوان' };
    var j = { id: uid('SJ'), kind: String(o.kind).trim(), client: String(o.client).trim(), stage: 'طلب', labor: num(o.labor),
      parts: [], extras: [], approved: false, approvedAt: null, paid: 0, visitFee: num(o.visitFee),
      visit: new Date(Date.now() + (num(o.days) || 1) * 86400000).toISOString(), warranty: 0, opened: new Date().toISOString(), closed: null };
    p.jobs.unshift(j); save(p);
    if (window.QSec) window.QSec.audit('طلب سباكة: ' + j.kind + ' — ' + j.client, { module: 'sebaka' });
    return { ok: true, job: j };
  }
  function addPart(jobId, partId, qty) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0], m = p.parts.filter(function (x) { return x.id === partId; })[0];
    if (!j || !m) return { ok: false, msg: 'الطلب أو القطعة مش موجودة' };
    if (!(num(qty) > 0)) return { ok: false, msg: 'الكمية لازم أكبر من صفر' };
    if (num(qty) > num(m.qty)) return { ok: false, msg: 'القطعة مش كفاية: فاضل ' + fmt(m.qty) + ' ' + m.unit };
    j.parts.push({ partId: m.id, name: m.name, unit: m.unit, qty: num(qty), cost: num(m.cost), price: num(m.price) });
    m.qty = num(m.qty) - num(qty);
    save(p);
    return { ok: true, left: m.qty, total: jobTotal(j) };
  }
  function approve(jobId, amount) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الطلب مش موجود' };
    var v = num(amount);
    if (!(v >= 0)) return { ok: false, msg: 'اكتب المبلغ المتفق عليه' };
    j.approved = true; j.approvedAt = new Date().toISOString(); j.approvedTotal = v;
    if (v > 0) { var rest = v - partsPrice(j) - extrasApproved(j); if (rest >= 0) j.labor = rest; }
    save(p);
    if (window.QSec) window.QSec.audit('اعتماد سعر طلب ' + j.kind + ': ' + money(v), { module: 'sebaka' });
    return { ok: true, total: jobTotal(j) };
  }
  function addExtra(jobId, desc, amount) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الطلب مش موجود' };
    if (!String(desc || '').trim()) return { ok: false, msg: 'اكتب الشغل الزيادة' };
    var v = num(amount); if (!(v > 0)) return { ok: false, msg: 'اكتب مبلغ الشغل الزيادة' };
    j.extras = j.extras || [];
    j.extras.push({ id: uid('EX'), desc: String(desc).trim(), amount: v, approved: false, at: new Date().toISOString() });
    save(p); return { ok: true };
  }
  function approveExtra(jobId, extraId) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    var e = (j.extras || []).filter(function (x) { return x.id === extraId; })[0];
    if (!e) return { ok: false };
    e.approved = true; e.approvedAt = new Date().toISOString(); save(p); return { ok: true };
  }
  function noWork(jobId, fee) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    j.noWork = true; j.visitFee = num(fee); j.stage = 'مفيش شغل'; j.closed = new Date().toISOString();
    save(p);
    if (window.QSec) window.QSec.audit('زيارة بدون شغل — ' + j.client + ': ' + money(j.visitFee), { module: 'sebaka' });
    return { ok: true };
  }
  function setStage(jobId, stage) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j || STAGES.indexOf(stage) < 0) return { ok: false };
    if (stage === 'شغال' && !j.approved) return { ok: false, msg: 'السعر لسه ماتعتمدش — اعتمد السعر مع العميل الأول' };
    if (stage === 'شغال' && extrasPending(j) > 0) return { ok: false, msg: 'في شغل زيادة لسه ماتعتمدش (' + money(extrasPending(j)) + ')' };
    j.stage = stage;
    if (stage === 'خلص') { j.warranty = j.warranty || 90; j.warrantyFrom = new Date().toISOString(); }
    if (stage === 'متحصّل') { j.paid = jobTotal(j); j.closed = new Date().toISOString(); }
    save(p);
    if (window.QSec) window.QSec.audit('طلب ' + j.kind + ' بقى «' + stage + '»', { module: 'sebaka' });
    return { ok: true };
  }
  /* الفاتورة = قيمة الأعمال + الضريبة؛ خصم المنبع بيتسجل كوسيلة سداد بشهادته */
  function inv(j) {
    return window.QEngine ? window.QEngine.invoice(jobTotal(j), { type: 'خدمة', customer: j.client })
      : { subtotal: jobTotal(j), vat: 0, gross: jobTotal(j), wh: 0, net: jobTotal(j), enabled: false };
  }
  function jobDue(j) { return Math.max(0, inv(j).gross - num(j.paid)); }
  function collect(jobId, amount, method, certNo) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الطلب مش موجود' };
    var v = num(amount);
    if (!(v > 0)) return { ok: false, msg: 'المبلغ لازم أكبر من صفر' };
    j.collections = j.collections || [];
    j.collections.push({ id: uid('CO'), at: new Date().toISOString(), amount: v, method: method || 'كاش', certNo: String(certNo || '').trim() });
    j.paid = num(j.paid) + v; save(p);
    if (window.QSec) window.QSec.audit('تحصيل سباكة (' + (method || 'كاش') + '): ' + money(v) + ' — ' + j.kind, { module: 'sebaka' });
    return { ok: true, rest: jobDue(j) };
  }
  /* مطالبة ضمان: مربوطة بالطلب الأصلي، بتحدد النطاق من مدة الضمان، والتكلفة على الأصل */
  function linkWarranty(jobId, origId) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    var orig = p.jobs.filter(function (x) { return x.id === origId; })[0];
    if (!j || !orig) return { ok: false, msg: 'الطلب أو الأصل مش موجود' };
    if (j.id === orig.id) return { ok: false, msg: 'مش ممكن تربط الطلب بنفسه' };
    var r = window.QEngine ? window.QEngine.linkWarranty(j, orig) : { ok: false };
    if (!r.ok) return r;
    j.chargeTo = orig.id;
    orig.warrantyClaims = orig.warrantyClaims || [];
    orig.warrantyClaims.push({ id: j.id, at: new Date().toISOString(), inScope: r.inScope });
    save(p);
    if (window.QSec) window.QSec.audit('مطالبة ضمان سباكة على «' + orig.kind + '» — ' + (r.inScope ? 'داخل النطاق' : 'خارج النطاق'), { module: 'sebaka' });
    return r;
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
    if (r.ok) save(p); return r;
  }
  function stageEnd(jobId, stage) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    var r = window.QEngine ? window.QEngine.stageEnd(j, stage) : { ok: false };
    if (r.ok) save(p); return r;
  }
  function addPartStock(o) {
    var p = load();
    if (!String(o.name || '').trim()) return { ok: false, msg: 'اسم القطعة مطلوب' };
    p.parts.push({ id: uid('SB'), name: String(o.name).trim(), sku: '', group: 'قطع', unit: o.unit || 'قطعة', qty: num(o.qty), cost: num(o.cost), price: num(o.price), minQty: 5 });
    save(p); return { ok: true };
  }

  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v));
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }

  var tab = 'jobs';
  function view(which) {
    if (which) tab = which;
    var p = load(), open = openJobs(p);
    var rest = open.reduce(function (a, j) { return a + jobRest(j); }, 0);
    var done = p.jobs.filter(function (j) { return j.stage === 'متحصّل'; });
    var revenue = done.reduce(function (a, j) { return a + jobTotal(j); }, 0);
    var tabs = [['jobs', 'الطلبات'], ['parts', 'القطع'], ['report', 'الحساب']];
    var head = '<div class="page-head"><div><h1>سباكة</h1><div class="desc">طلبات صيانة وتمديدات: موعد زيارة، قطع بتتخصم من المخزون، مصنعية، ضمان بعد الشغل، وتحصيل.</div></div>' +
      '<div style="display:flex;gap:8px"><span class="chip">' + fmt(open.length) + ' طلب مفتوح</span></div></div>';
    var tabsHtml = '<div class="qtabs">' + tabs.map(function (t) { return '<button class="qtab' + (tab === t[0] ? ' on' : '') + '" data-sbtab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>';
    var body = '';

    if (tab === 'jobs') {
      var rows = p.jobs.map(function (j) {
        var idx = STAGES.indexOf(j.stage), next = (idx >= 0 && idx < STAGES.length - 1) ? STAGES[idx + 1] : null;
        if (j.stage === 'مفيش شغل') next = null;
        return '<tr><td><b>' + esc(j.kind) + '</b><div style="font-size:11px;color:var(--text-3);margin-top:3px">' + esc(j.client) + '</div></td>' +
          '<td><span class="tag ' + (j.stage === 'متحصّل' ? 'ok' : (j.stage === 'خلص' ? 'warn' : '')) + '">' + esc(j.stage) + '</span>' +
          (j.approved ? '<div style="font-size:10.5px;color:var(--success-text);margin-top:3px">معتمد ' + money(j.approvedTotal || jobTotal(j)) + '</div>' : '<div style="font-size:10.5px;color:var(--warning-text);margin-top:3px">سعر غير معتمد</div>') +
          (extrasPending(j) > 0 ? '<div style="font-size:10.5px;color:var(--danger-text)">زيادة غير معتمدة ' + money(extrasPending(j)) + '</div>' : '') +
          (j.warrantyOf ? '<div style="font-size:10.5px">' + (window.QEngine ? window.QEngine.warrantyTag(j) : '') + '</div>' : '') +
          (window.QEngine && window.QEngine.proofComplete(j.proof) ? '<div style="font-size:10.5px;color:var(--success-text)">إثبات كامل</div>' : '') + '</td>' +
          '<td style="white-space:nowrap">' + esc(arD(j.visit)) + '</td>' +
          '<td class="num">' + money(num(j.labor)) + '</td>' +
          '<td class="num">' + money(partsPrice(j)) + '</td>' +
          '<td class="num"><b>' + money(jobTotal(j)) + '</b></td>' +
          '<td class="num">' + money(jobDue(j)) + (inv(j).enabled ? '<div style="font-size:10.5px;color:var(--text-3)">فاتورة ' + money(inv(j).gross) + '</div>' : '') + '</td>' +
          '<td style="white-space:nowrap;width:1%">' +
          '<button class="btn sm" data-sbpart="' + esc(j.id) + '">قطعة</button> ' +
          (!j.approved ? '<button class="btn sm primary" data-sbappr="' + esc(j.id) + '">اعتماد السعر</button> ' : '') +
          '<button class="btn sm ghost" data-sbextra="' + esc(j.id) + '">شغل زيادة</button> ' +
          '<button class="btn sm ghost" data-sbwar="' + esc(j.id) + '">ضمان</button> ' +
          '<button class="btn sm ghost" data-sbproof="' + esc(j.id) + '">إثبات</button> ' +
          '<button class="btn sm ghost" data-sbtime="' + esc(j.id) + '">وقت المراحل</button> ' +
          (j.stage === 'ميعاد' ? '<button class="btn sm ghost" data-sbnowork="' + esc(j.id) + '">مفيش شغل</button> ' : '') +
          (next ? '<button class="btn sm primary" data-sbnext="' + esc(j.id) + '">' + esc(next) + '</button> ' : '') +
          (jobRest(j) > 0 ? '<button class="btn sm ghost" data-sbpay="' + esc(j.id) + '">تحصيل</button>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="8" style="padding:16px;color:var(--text-2)">مفيش طلبات — ضيف أول طلب من تحت.</td></tr>';
      body = '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
        kpi('طلبات مفتوحة', fmt(open.length), 'من ' + fmt(p.jobs.length) + ' طلب', 'green') +
        kpi('باقي عند العملاء', money(rest), 'لسه ماتحصّلش', 'gold') +
        kpi('إيراد متحصّل', sens(money(revenue)), fmt(done.length) + ' شغلانة خلصت', 'blue') +
        kpi('تكلفة القطع', sens(money(done.reduce(function (a, j) { return a + jobCost(j); }, 0))), 'في الشغل المتحصّل', 'red') +
        kpi('قطع ناقصة', fmt(p.parts.filter(function (m) { return num(m.qty) <= num(m.minQty); }).length), 'محتاجة توريد', 'gold') + '</div>' +
        '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>الطلبات</h2><div class="spacer"></div><span class="chip">' + fmt(p.jobs.length) + '</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الطلب</th><th>المرحلة</th><th>الزيارة</th><th>مصنعية</th><th>قطع</th><th>الإجمالي</th><th>الباقي</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div style="padding:10px 18px;border-top:1px solid var(--border)">' + (window.QEngine ? window.QEngine.invoiceLine(p.jobs.reduce(function (a, j) { return a + jobTotal(j); }, 0), 'إجمالي الطلبات قبل الضريبة') : '') + '</div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.2fr 1.4fr .8fr .6fr .6fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">الشغل</div><input class="input" id="sjKind" placeholder="تسليك / تركيب سخان"></label>' +
        '<label><div class="fl">العميل والعنوان</div><input class="input" id="sjClient" placeholder="أ. محمد — فيصل"></label>' +
        '<label><div class="fl">مصنعية</div><input class="input num" id="sjLabor" inputmode="decimal"></label>' +
        '<label><div class="fl">بعد (يوم)</div><input class="input num" id="sjDays" inputmode="numeric" value="1"></label>' +
        '<label><div class="fl">قيمة الزيارة</div><input class="input num" id="sjVisitFee" inputmode="decimal" value="150"></label>' +
        '<div style="display:flex;align-items:flex-end;gap:8px"><button class="btn primary" id="sjAdd">ضيف طلب</button><div id="sjMsg" class="qdate-hint"></div></div></div></div>';
    } else if (tab === 'parts') {
      var mrows = p.parts.map(function (m) {
        var low = num(m.qty) <= num(m.minQty);
        return '<tr><td><b>' + esc(m.name) + '</b><div style="font-size:11px;color:var(--text-3)">' + esc(m.group) + '</div></td>' +
          '<td>' + esc(m.unit) + '</td><td class="num" style="color:' + (low ? 'var(--danger-text)' : 'var(--text)') + '">' + fmt(m.qty) + '</td>' +
          '<td class="num">' + sens(money(m.cost)) + '</td><td class="num">' + money(m.price) + '</td>' +
          '<td style="width:1%"><button class="btn sm" data-sbrestock="' + esc(m.id) + '">توريد</button></td></tr>';
      }).join('') || '<tr><td colspan="6" style="padding:16px;color:var(--text-2)">مفيش قطع.</td></tr>';
      body = '<div class="panel"><div class="panel-head"><h2>القطع</h2><div class="spacer"></div><span class="chip">بتتخصم مع كل طلب</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>القطعة</th><th>الوحدة</th><th>المخزون</th><th>التكلفة</th><th>البيع</th><th></th></tr></thead><tbody>' + mrows + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.4fr .7fr .8fr .8fr .8fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">قطعة جديدة</div><input class="input" id="spName" placeholder="مواسير 3/4"></label>' +
        '<label><div class="fl">الوحدة</div><input class="input" id="spUnit" value="قطعة"></label>' +
        '<label><div class="fl">المخزون</div><input class="input num" id="spQty" inputmode="decimal"></label>' +
        '<label><div class="fl">التكلفة</div><input class="input num" id="spCost" inputmode="decimal"></label>' +
        '<label><div class="fl">البيع</div><input class="input num" id="spPrice" inputmode="decimal"></label>' +
        '<button class="btn primary" id="spAdd">ضيف</button></div></div>';
    } else {
      var rows2 = done.map(function (j) {
        return '<tr><td>' + esc(j.kind) + ' — ' + esc(j.client) + '</td><td class="num">' + money(num(j.labor)) + '</td>' +
          '<td class="num">' + money(partsPrice(j)) + '</td><td class="num">' + money(jobTotal(j)) + '</td>' +
          '<td class="num">' + sens(money(jobCost(j))) + '</td><td class="num">' + sens(money(jobTotal(j) - jobCost(j))) + '</td>' +
          '<td>' + esc(j.closed ? arD(j.closed) : '—') + '</td><td class="num">' + fmt(j.warranty) + ' يوم</td></tr>';
      }).join('') || '<tr><td colspan="8" style="padding:16px;color:var(--text-2)">مفيش شغل متحصّل لسه.</td></tr>';
      var cost = done.reduce(function (a, j) { return a + jobCost(j); }, 0);
      body = '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
        kpi('إيراد متحصّل', sens(money(revenue)), fmt(done.length) + ' شغلانة', 'green') +
        kpi('تكلفة القطع', sens(money(cost)), 'اللي اتصرف فعليًا', 'gold') +
        kpi('المكسب', sens(money(revenue - cost)), 'بعد القطع', (revenue - cost) >= 0 ? 'green' : 'red') +
        kpi('هامش', sens(revenue ? Math.round(((revenue - cost) / revenue) * 100) + '٪' : '—'), 'من الإيراد', 'blue') + '</div>' +
        '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>الشغل المتحصّل</h2></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الطلب</th><th>مصنعية</th><th>قطع</th><th>الإجمالي</th><th>التكلفة</th><th>المكسب</th><th>اتسلّم</th><th>الضمان</th></tr></thead><tbody>' + rows2 + '</tbody></table></div></div>';
    }
    return head + tabsHtml + body;
  }

  function bind() {
    document.querySelectorAll('[data-sbtab]').forEach(function (b) {
      b.onclick = function () { tab = this.getAttribute('data-sbtab'); window.__qarar2.go('sebaka'); };
    });
    var a = $('sjAdd');
    if (a) a.onclick = function () {
      var r = addJob({ kind: $('sjKind').value, client: $('sjClient').value, labor: $('sjLabor').value, days: $('sjDays').value, visitFee: $('sjVisitFee') ? $('sjVisitFee').value : 0 });
      if (!r.ok) { $('sjMsg').textContent = r.msg; $('sjMsg').className = 'qdate-hint bad'; return; }
      window.__qarar2.go('sebaka');
    };
    var sp = $('spAdd');
    if (sp) sp.onclick = function () {
      var r = addPartStock({ name: $('spName').value, unit: $('spUnit').value, qty: $('spQty').value, cost: $('spCost').value, price: $('spPrice').value });
      if (!r.ok) { alert(r.msg); return; }
      window.__qarar2.go('sebaka');
    };
    document.querySelectorAll('[data-sbappr]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-sbappr'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        window.QUI.modal({
          title: 'اعتماد السعر قبل الشغل',
          sub: 'اتكلمت مع العميل ووافق على المبلغ ده؟',
          okText: 'اعتمد',
          body: '<label><div class="fl">المبلغ المتفق عليه</div><input class="input num" id="saAmt" value="' + num(jobTotal(j)) + '" inputmode="decimal"></label>' +
            '<div style="margin-top:10px;font-size:11.5px;color:var(--text-2)">الإجمالي الحالي: مصنعية ' + money(j.labor) + ' + قطع ' + money(partsPrice(j)) + '.</div>',
          onOk: function (h, api) {
            var r = approve(id, h.querySelector('#saAmt').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('sebaka');
          }
        });
      };
    });
    document.querySelectorAll('[data-sbextra]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-sbextra'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var pend = (j.extras || []).filter(function (e) { return !e.approved; }).map(function (e) {
          return '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--border)"><span style="flex:1">' + esc(e.desc) + ' — ' + money(e.amount) + '</span><button class="btn sm primary" data-exappr="' + esc(e.id) + '">اعتماد</button></div>';
        }).join('');
        window.QUI.modal({
          title: 'شغل زيادة اتكشف في الموقع',
          sub: 'أي زيادة لازم موافقة العميل قبل تنفيذها.',
          okText: 'ضيف الزيادة',
          body: '<label><div class="fl">الشغل الزيادة</div><input class="input" id="sxDesc" placeholder="مثال: تغيير محبس مكسور"></label>' +
            '<label style="display:block;margin-top:10px"><div class="fl">المبلغ</div><input class="input num" id="sxAmt" inputmode="decimal"></label>' +
            (pend ? '<div style="margin-top:12px"><div class="fl">زيادات مستنية موافقة</div>' + pend + '</div>' : ''),
          onMount: function (h) {
            h.querySelectorAll('[data-exappr]').forEach(function (bb) {
              bb.onclick = function () { approveExtra(id, bb.getAttribute('data-exappr')); window.__qarar2.go('sebaka'); };
            });
          },
          onOk: function (h, api) {
            var r = addExtra(id, h.querySelector('#sxDesc').value, h.querySelector('#sxAmt').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('sebaka');
          }
        });
      };
    });
    document.querySelectorAll('[data-sbproof]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-sbproof'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        window.QUI.modal({
          title: 'إثبات الإنجاز — ' + j.kind,
          sub: 'صورة قبل وصورة بعد وتأكيد العميل بوقته — الصورة اللي ماتاخدتش يوم الشغل مش هتتاخد بعد شهر.', okText: 'إغلاق',
          body: window.QEngine ? window.QEngine.proofPanel(id, j.proof, function (pr) { saveProof(id, pr); }, { jobType: 'sebaka', branch: j.branch }) : '',
          onMount: function () {
            if (window.QEngine) window.QEngine.bindProof(id, j.proof, function (pr) { saveProof(id, pr); window.__qarar2.go('sebaka'); }, { jobType: 'sebaka', branch: j.branch });
          },
          onOk: function () { window.__qarar2.go('sebaka'); }
        });
      };
    });
    document.querySelectorAll('[data-sbtime]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-sbtime'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var stages = ['ميعاد', 'شغال', 'خلص'];
        var rows = window.QEngine ? window.QEngine.stageRows(j, stages) : '';
        var btns = stages.map(function (st) {
          var cur = (j.timing || {})[st] || {};
          if (!cur.start) return '<button class="btn sm" data-tstart="' + st + '">ابدأ ' + st + '</button>';
          if (!cur.end) return '<button class="btn sm primary" data-tend="' + st + '">اقفل ' + st + '</button>';
          return '<span class="chip">' + st + ' خلصت</span>';
        }).join(' ');
        window.QUI.modal({
          title: 'وقت المراحل — ' + j.kind,
          sub: 'الفني بيضغط بنفسه — الساعات من الأوقات دي.', okText: 'تمام',
          body: '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + btns + '</div>' +
            '<table class="q-numrtl"><thead><tr><th>المرحلة</th><th>بدأت</th><th>خلصت</th><th>المدة</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div style="margin-top:10px;font-size:12px">إجمالي الساعات المسجلة: <b>' + (window.QEngine ? window.QEngine.stageHours(j) : 0) + ' ساعة</b></div>',
          onMount: function (h) {
            h.querySelectorAll('[data-tstart]').forEach(function (bb) { bb.onclick = function () { stageStart(id, bb.getAttribute('data-tstart')); }; });
            h.querySelectorAll('[data-tend]').forEach(function (bb) { bb.onclick = function () { stageEnd(id, bb.getAttribute('data-tend')); }; });
          },
          onOk: function () { window.__qarar2.go('sebaka'); }
        });
      };
    });
    document.querySelectorAll('[data-sbwar]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-sbwar'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var cands = p.jobs.filter(function (x) { return x.id !== id && x.warrantyFrom && (x.client === j.client || x.kind === j.kind); });
        var opts = cands.map(function (x) {
          var end = window.QEngine ? window.QEngine.warrantyEndOf(x) : null;
          var active = end && new Date(end).getTime() > Date.now();
          return '<option value="' + esc(x.id) + '">' + esc(x.kind) + ' — ' + esc(x.client) + ' · ' + (active ? 'في الضمان لحد ' + esc(arD(end)) : 'الضمان خلص ' + esc(arD(end))) + '</option>';
        }).join('');
        window.QUI.modal({
          title: 'مطالبة ضمان — ' + j.kind,
          sub: 'بتتربط بالطلب الأصلي، والنظام بيحكم لو داخل الضمان ولا لأ.',
          okText: 'اربط',
          body: cands.length ? '<label><div class="fl">الطلب الأصلي</div><select class="input" id="sbwOrig">' + opts + '</select></label>' +
            '<div style="margin-top:10px;font-size:11.5px;color:var(--text-2)">داخل الضمان = التكلفة على الطلب الأصلي. بره الضمان = شغلانة عادية.</div>'
            : '<div style="font-size:12px;color:var(--text-2)">مفيش طلب أصلي بنفس العميل أو النوع عليه ضمان. لازم يتسجل «خلص» الأول.</div>',
          onOk: function (h, api) {
            if (!cands.length) return;
            var r = linkWarranty(id, h.querySelector('#sbwOrig').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('sebaka');
          }
        });
      };
    });
    document.querySelectorAll('[data-sbnowork]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-sbnowork');
        var fee = prompt('مفيش شغل تم — قيمة الزيارة اللي بتتحصّل (ج):', '150');
        if (fee === null) return;
        noWork(id, fee); window.__qarar2.go('sebaka');
      };
    });
    document.querySelectorAll('[data-sbnext]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-sbnext'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0];
        if (!j) return;
        var next = STAGES[STAGES.indexOf(j.stage) + 1];
        if (!next) return;
        setStage(id, next);
        window.__qarar2.go('sebaka');
      };
    });
    document.querySelectorAll('[data-sbpay]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-sbpay'), amt = prompt('المبلغ المحصّل (ج)');
        if (amt == null) return;
        collect(id, amt);
        if (window.QSec) window.QSec.audit('تحصيل طلب سباكة', { module: 'sebaka', after: money(amt) });
        window.__qarar2.go('sebaka');
      };
    });
    document.querySelectorAll('[data-sbrestock]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-sbrestock'), p = load();
        var m = p.parts.filter(function (x) { return x.id === id; })[0];
        if (!m) return;
        var q = prompt('كام ' + m.unit + ' وصلوا؟');
        if (q == null || !(num(q) > 0)) return;
        m.qty = num(m.qty) + num(q); save(p);
        window.__qarar2.go('sebaka');
      };
    });
    document.querySelectorAll('[data-sbpart]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-sbpart'), p = load();
        var opts = p.parts.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.name) + ' — فاضل ' + fmt(m.qty) + ' ' + esc(m.unit) + '</option>'; }).join('');
        window.QUI.modal({
          title: 'قطعة على الطلب',
          sub: 'الكمية بتتخصم من المخزون وبتدخل حساب الطلب بسعر البيع.',
          okText: 'خصم وإضافة',
          body: '<label><div class="fl">القطعة</div><select class="input" id="sbpMat">' + opts + '</select></label>' +
            '<label style="display:block;margin-top:10px"><div class="fl">الكمية</div><input class="input num" id="sbpQty" inputmode="decimal" placeholder="0"></label>',
          onOk: function (h, api) {
            var r = addPart(id, h.querySelector('#sbpMat').value, h.querySelector('#sbpQty').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            if (window.QSec) window.QSec.audit('قطعة اتخصمت على طلب سباكة', { module: 'sebaka' });
            window.__qarar2.go('sebaka');
          }
        });
      };
    });
  }

  window.QSebaka = { render: view, bind: bind, load: load, save: save, addJob: addJob, addPart: addPart, setStage: setStage, collect: collect, approve: approve, addExtra: addExtra, approveExtra: approveExtra, noWork: noWork, extrasApproved: extrasApproved, extrasPending: extrasPending, addPartStock: addPartStock,
    jobTotal: jobTotal, jobCost: jobCost, jobRest: jobRest, inv: inv, jobDue: jobDue, STAGES: STAGES, CLOSED: CLOSED, linkWarranty: linkWarranty, saveProof: saveProof, stageStart: stageStart, stageEnd: stageEnd };
})();
