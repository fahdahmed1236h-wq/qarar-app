/* QARAR 2 — حدادة (نوع 56): مشغولات حديد بمراحل (قياس ← قص ← لحام ← دهان ← تركيب ← تسليم)،
   خامات بالوزن/المتر، تكلفة كل شغلة من خاماتها + ساعات اللحام، ومقدم وباقي. كل رقم من بياناتك. */
(function () {
  var KEY = 'hadada';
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

  var STAGES = ['قياس', 'قص', 'لحام', 'دهان', 'تركيب', 'متسلّم'];
  var KINDS = ['بوابة', 'شباك', 'درابزين', 'مظلة', 'سلم', 'كريتال', 'باب حديد', 'سرير حديد'];

  function blank() {
    return { settings: { name: 'ورشة حدادة', hourRate: 45, promiseDays: 14, warrantyMonths: 12 }, seeded: false,
      clients: [], materials: [], jobs: [], log: [] };
  }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.clients = p.clients || []; p.materials = p.materials || []; p.jobs = p.jobs || []; p.log = p.log || [];
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    [['مواسير 1 بوصة', 'PIPE-1', 'مواسير', 'متر', 120, 95, 130], ['زاوية 3×3', 'ANG-3', 'زوايا', 'متر', 80, 78, 110],
     ['صاج 2 مم', 'SHT-2', 'صاج', 'لوح', 25, 720, 950], ['مربع 2×2', 'SQ-2', 'مربعات', 'متر', 60, 68, 95],
     ['دهان حديد', 'PNT-IR', 'دهان', 'جالون', 8, 340, 480], ['أقطاب لحام', 'WLD-E', 'مستهلكات', 'كيلو', 30, 95, 140],
     ['أسطوانة أكسجين', 'GAS-O2', 'مستهلكات', 'أسطوانة', 4, 260, 340]].forEach(function (x, i) {
      p.materials.push({ id: 'HM-' + ('00' + (i + 1)).slice(-3), name: x[0], sku: x[1], group: x[2], unit: x[3], qty: x[4], cost: x[5], price: x[6], minQty: 3 });
    });
    [['مصطفى كامل', '01001112233'], ['سمير عبد الله', '01112223344'], ['هدى رمضان', '01223334455'], ['ورشة المقاول', '01034445566']].forEach(function (c, i) {
      p.clients.push({ id: 'HC-' + ('00' + (i + 1)).slice(-3), name: c[0], phone: c[1] });
    });
    var now = Date.now(), D = 86400000;
    [['بوابة', 'مصطفى كامل', 'قياس', 18000, 6000, 4, 6],
     ['شباك', 'سمير عبد الله', 'لحام', 6500, 2000, 6, 3],
     ['درابزين', 'هدى رمضان', 'دهان', 12000, 4000, 9, 2],
     ['مظلة', 'ورشة المقاول', 'متسلّم', 26000, 8000, 20, 0]].forEach(function (x, i) {
      p.jobs.push({ id: 'HJ-' + ('00' + (i + 1)).slice(-3), kind: x[0], client: x[1], stage: x[2], price: x[3], deposit: x[4],
        hours: 0, hourRate: p.settings.hourRate, h: [{ 'قياس': 1, 'قص': 3, 'لحام': 8, 'دهان': 3, 'تركيب': 4 },
        { 'قياس': 1, 'قص': 1, 'لحام': 4, 'دهان': 2, 'تركيب': 2 },
        { 'قياس': 2, 'قص': 4, 'لحام': 12, 'دهان': 4, 'تركيب': 6 },
        { 'قياس': 3, 'قص': 6, 'لحام': 16, 'دهان': 6, 'تركيب': 10 }][i], lines: [], opened: new Date(now - x[5] * D).toISOString(),
        due: new Date(now + x[6] * D).toISOString(), closed: x[2] === 'متسلّم' ? new Date(now - 2 * D).toISOString() : null, paid: x[2] === 'متسلّم' ? x[3] : x[4],
        warrantyFrom: x[2] === 'متسلّم' ? new Date(now - 2 * D).toISOString() : null, warrantyMonths: x[2] === 'متسلّم' ? 12 : 0, note: '' });
    });
    /* خامات على أول شغلتين عشان التكلفة تبان كاملة من أول فتح */
    p.jobs[0].lines = [{ matId: 'HM-001', name: 'مواسير 1 بوصة', unit: 'متر', qty: 18, cost: 95, price: 130 },
      { matId: 'HM-002', name: 'زاوية 3×3', unit: 'متر', qty: 24, cost: 78, price: 110 },
      { matId: 'HM-005', name: 'دهان حديد', unit: 'جالون', qty: 2, cost: 340, price: 480 }];
    p.jobs[1].lines = [{ matId: 'HM-004', name: 'مربع 2×2', unit: 'متر', qty: 12, cost: 68, price: 95 },
      { matId: 'HM-003', name: 'صاج 2 مم', unit: 'لوح', qty: 1, cost: 720, price: 950 }];
    p.jobs[0].outwork = 600; p.jobs[1].outwork = 0;
    p.log.push({ ts: new Date().toISOString(), txt: 'بداية الورشة: ' + p.materials.length + ' خامة و' + p.jobs.length + ' شغلانة — عدّلهم من الشاشة' });
  }

  /* ---------- حسابات ---------- */
  function jMatCost(j) { return (j.lines || []).reduce(function (a, l) { return a + num(l.cost) * num(l.qty); }, 0); }
  /* هالك القصاصات: نسبة من الخامة بتضيع في القص — مش خامة استهلكت في الشغلة */
  function jWastePct(j) { return j.wastePct == null ? 8 : num(j.wastePct); }
  function jWaste(j) { return jMatCost(j) * jWastePct(j) / 100; }
  /* ساعات كل مرحلة على حدة — اللحام مش كل الشغل */
  function jStageHours(j) { return STAGES.reduce(function (a, s) { return a + num((j.h || {})[s]); }, 0) || num(j.hours); }
  function jHoursOf(j, s) { return num((j.h || {})[s]); }
  /* الساعات المسجلة بالأزرار هي الأصل؛ ساعات المراحل المكتوبة يدوي بديل */
  function jLabor(j) { var t = window.QEngine ? window.QEngine.stageHours(j) : 0; return (t > 0 ? t : jStageHours(j)) * num(j.hourRate); }
  /* مستهلكات (أقطاب، غاز، أقراص قطع) — نسبة من قيمة ساعات اللحام */
  function jConsPct(j) { return j.consPct == null ? 15 : num(j.consPct); }
  function jCons(j) { return jLabor(j) * jConsPct(j) / 100; }
  /* شغل بره الورشة: جلفنة، دهان بودرة، خراطة */
  function jOut(j) { return num(j.outwork); }
  function jCost(j) { return jMatCost(j) + jWaste(j) + jLabor(j) + jCons(j) + jOut(j); }
  function jCostParts(j) {
    return [['خامة', jMatCost(j)], ['هالك قصاصات', jWaste(j)], ['ساعات (' + fmt(jStageHours(j)) + ' س)', jLabor(j)],
      ['مستهلكات', jCons(j)], ['شغل بره', jOut(j)]];
  }
  function jMargin(j) { return num(j.price) - jCost(j); }
  function jRest(j) { return Math.max(0, num(j.price) - num(j.paid)); }
  function openJobs(p) { return p.jobs.filter(function (j) { return j.stage !== 'متسلّم'; }); }
  function lateJobs(p) { var n = Date.now(); return openJobs(p).filter(function (j) { return j.due && new Date(j.due).getTime() < n; }); }

  /* ---------- حركات ---------- */
  function addJob(o) {
    var p = load();
    if (!String(o.kind || '').trim()) return { ok: false, msg: 'اكتب نوع الشغلة' };
    if (!String(o.client || '').trim()) return { ok: false, msg: 'اكتب اسم العميل' };
    var j = { id: uid('HJ'), kind: String(o.kind).trim(), client: String(o.client).trim(), stage: 'قياس',
      price: num(o.price), deposit: num(o.deposit), paid: num(o.deposit), hours: 0, hourRate: p.settings.hourRate, h: {}, wastePct: 8, consPct: 15, outwork: 0,
      lines: [], opened: new Date().toISOString(), due: new Date(Date.now() + p.settings.promiseDays * 86400000).toISOString(), closed: null, note: '' };
    p.jobs.unshift(j); save(p);
    if (window.QSec) window.QSec.audit('شغلة حدادة جديدة: ' + j.kind + ' — ' + j.client, { module: 'hadada', after: money(j.price) });
    return { ok: true, job: j };
  }
  function addLine(jobId, matId, qty) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0], m = p.materials.filter(function (x) { return x.id === matId; })[0];
    if (!j || !m) return { ok: false, msg: 'الشغلة أو الخامة مش موجودة' };
    if (!(num(qty) > 0)) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    if (num(qty) > num(m.qty)) return { ok: false, msg: 'الكمية أكبر من المخزون: فاضل ' + fmt(m.qty) + ' ' + m.unit };
    j.lines.push({ matId: m.id, name: m.name, unit: m.unit, qty: num(qty), cost: num(m.cost), price: num(m.price) });
    m.qty = num(m.qty) - num(qty);
    save(p);
    return { ok: true, left: m.qty };
  }
  function setJobCost(jobId, o) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الشغلة مش موجودة' };
    var h = {}; STAGES.forEach(function (s) { h[s] = num((o.h || {})[s]); });
    if (j.closed) return { ok: false, msg: 'الشغلة متسلّمة — التكلفة مقفولة' };
    j.h = h; j.wastePct = num(o.wastePct); j.consPct = num(o.consPct); j.outwork = num(o.outwork);
    save(p);
    if (window.QSec) window.QSec.audit('تكاليف شغلة ' + j.kind + ' اتعدلت', { module: 'hadada' });
    return { ok: true };
  }
  function setStage(jobId, stage) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false };
    if (STAGES.indexOf(stage) < 0) return { ok: false, msg: 'مرحلة غير معروفة' };
    j.stage = stage;
    if (stage === 'متسلّم') {
      j.closed = new Date().toISOString(); j.paid = num(j.price);
      j.warrantyFrom = j.warrantyFrom || j.closed;
      j.warrantyMonths = j.warrantyMonths || (load().settings.warrantyMonths || 12);
    }
    save(p);
    if (window.QSec) window.QSec.audit('شغلة ' + j.kind + ' بقت «' + stage + '»', { module: 'hadada' });
    return { ok: true };
  }
  /* الفاتورة = قيمة الشغلة + الضريبة؛ خصم المنبع وسيلة سداد بشهادته */
  function inv(j) {
    return window.QEngine ? window.QEngine.invoice(num(j.price), { type: 'خدمة', customer: j.client })
      : { subtotal: num(j.price), vat: 0, gross: num(j.price), wh: 0, net: num(j.price), enabled: false };
  }
  function jobDue(j) { return Math.max(0, inv(j).gross - num(j.paid)); }
  function payJob(jobId, amount, method, certNo) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return { ok: false, msg: 'الشغلة مش موجودة' };
    var v = num(amount);
    if (!(v > 0)) return { ok: false, msg: 'المبلغ لازم أكبر من صفر' };
    j.collections = j.collections || [];
    j.collections.push({ id: uid('CO'), at: new Date().toISOString(), amount: v, method: method || 'كاش', certNo: String(certNo || '').trim() });
    j.paid = num(j.paid) + v; save(p);
    if (window.QSec) window.QSec.audit('تحصيل حدادة (' + (method || 'كاش') + '): ' + money(v) + ' — ' + j.kind, { module: 'hadada' });
    return { ok: true, rest: jobDue(j) };
  }
  function linkWarranty(jobId, origId) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    var orig = p.jobs.filter(function (x) { return x.id === origId; })[0];
    if (!j || !orig) return { ok: false, msg: 'الشغلة أو الأصل مش موجود' };
    if (j.id === orig.id) return { ok: false, msg: 'مش ممكن تربط الشغلة بنفسها' };
    var r = window.QEngine ? window.QEngine.linkWarranty(j, orig) : { ok: false };
    if (!r.ok) return r;
    j.chargeTo = orig.id;
    save(p);
    if (window.QSec) window.QSec.audit('مطالبة ضمان حدادة على «' + orig.kind + '» — ' + (r.inScope ? 'داخل النطاق' : 'خارج النطاق'), { module: 'hadada' });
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
  function addMaterial(o) {
    var p = load();
    if (!String(o.name || '').trim()) return { ok: false, msg: 'اسم الخامة مطلوب' };
    p.materials.push({ id: uid('HM'), name: String(o.name).trim(), sku: '', group: o.group || 'خامات', unit: o.unit || 'متر', qty: num(o.qty), cost: num(o.cost), price: num(o.price), minQty: 3 });
    save(p); return { ok: true };
  }

  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v));
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }

  var tab = 'board';
  function view(which) {
    if (which) tab = which;
    var p = load();
    var open = openJobs(p), late = lateJobs(p);
    var val = open.reduce(function (a, j) { return a + num(j.price); }, 0);
    var rest = open.reduce(function (a, j) { return a + jRest(j); }, 0);
    var tabs = [['board', 'المشغولات'], ['stock', 'الخامات'], ['report', 'الحساب']];
    var head = '<div class="page-head"><div><h1>حدادة</h1><div class="desc">كل شغلة بمراحلها من القياس للتسليم، وخاماتها بتتخصم من المخزون، والتكلفة بتتحسب من الخامة وساعات اللحام.</div></div>' +
      '<div style="display:flex;gap:8px"><span class="chip">' + fmt(open.length) + ' شغلة مفتوحة</span>' + (late.length ? '<span class="chip red">' + fmt(late.length) + ' متأخرة</span>' : '') + '</div></div>';
    var tabsHtml = '<div class="qtabs">' + tabs.map(function (t) {
      return '<button class="qtab' + (tab === t[0] ? ' on' : '') + '" data-hdtab="' + t[0] + '">' + t[1] + '</button>';
    }).join('') + '</div>';
    var body = '';

    if (tab === 'board') {
      var rows = p.jobs.map(function (j) {
        var idx = STAGES.indexOf(j.stage);
        var next = idx >= 0 && idx < STAGES.length - 1 ? STAGES[idx + 1] : null;
        return '<tr><td><b>' + esc(j.kind) + '</b><div style="font-size:11px;color:var(--text-3);margin-top:3px">' + esc(j.client) + '</div></td>' +
          '<td><span class="tag ' + (j.stage === 'متسلّم' ? 'ok' : (j.due && new Date(j.due) < new Date() ? 'bad' : 'warn')) + '">' + esc(j.stage) + '</span></td>' +
          '<td class="num">' + money(j.price) + '</td>' +
          '<td class="num">' + sens(money(jCost(j))) + '<div style="font-size:10.5px;color:var(--text-3);margin-top:2px">' + fmt(jStageHours(j)) + ' ساعة</div></td>' +
          '<td class="num" style="color:' + (jMargin(j) >= 0 ? 'var(--success-text)' : 'var(--danger-text)') + '">' + sens(money(jMargin(j))) + '</td>' +
          '<td class="num">' + money(jobDue(j)) + (inv(j).enabled ? '<div style="font-size:10.5px;color:var(--text-3)">فاتورة ' + money(inv(j).gross) + '</div>' : '') + '</td>' +
          '<td style="white-space:nowrap">' + esc(arD(j.due)) + '</td>' +
          '<td style="white-space:nowrap;width:1%">' +
          '<button class="btn sm" data-hdline="' + esc(j.id) + '">خامة</button> ' +
          '<button class="btn sm ghost" data-hdcost="' + esc(j.id) + '">تكاليف</button> ' +
          '<button class="btn sm ghost" data-hdproof="' + esc(j.id) + '">إثبات</button> ' +
          '<button class="btn sm ghost" data-hdtime="' + esc(j.id) + '">وقت المراحل</button> ' +
          '<button class="btn sm ghost" data-hdwar="' + esc(j.id) + '">ضمان</button> ' +
          (next ? '<button class="btn sm primary" data-hdnext="' + esc(j.id) + '">' + esc(next) + '</button> ' : '') +
          (jRest(j) > 0 ? '<button class="btn sm ghost" data-hdpay="' + esc(j.id) + '">تحصيل</button>' : '') + '</td></tr>';
      }).join('') || '<tr><td colspan="8" style="padding:16px;color:var(--text-2)">مفيش مشغولات — ضيف أول شغلة من تحت.</td></tr>';
      body = '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
        kpi('قيمة الشغل المفتوح', money(val), 'بسعر البيع', 'green') +
        kpi('باقي عند العملاء', money(rest), 'لسه ماتحصّلش', 'gold') +
        kpi('شغل مفتوح', fmt(open.length), 'من ' + fmt(p.jobs.length) + ' شغلة', 'blue') +
        kpi('متأخر', fmt(late.length), 'عدّى ميعاده', late.length ? 'red' : 'green') +
        kpi('خامات ناقصة', fmt(p.materials.filter(function (m) { return num(m.qty) <= num(m.minQty); }).length), 'محتاجة توريد', 'gold') + '</div>' +
        '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>المشغولات</h2><div class="spacer"></div><span class="chip">' + fmt(p.jobs.length) + '</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الشغلة</th><th>المرحلة</th><th>السعر</th><th>التكلفة</th><th>المكسب</th><th>الباقي</th><th>التسليم</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.1fr 1.1fr .8fr .8fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">الشغلة</div><input class="input" id="hjKind" placeholder="بوابة / درابزين"></label>' +
        '<label><div class="fl">العميل</div><input class="input" id="hjClient" placeholder="اسم العميل"></label>' +
        '<label><div class="fl">السعر</div><input class="input num" id="hjPrice" inputmode="decimal"></label>' +
        '<label><div class="fl">المقدم</div><input class="input num" id="hjDep" inputmode="decimal"></label>' +
        '<div style="display:flex;align-items:flex-end;gap:8px"><button class="btn primary" id="hjAdd">ضيف شغلة</button><div id="hjMsg" class="qdate-hint"></div></div></div></div>';
    } else if (tab === 'stock') {
      var mrows = p.materials.map(function (m) {
        var low = num(m.qty) <= num(m.minQty);
        return '<tr><td><b>' + esc(m.name) + '</b><div style="font-size:11px;color:var(--text-3)">' + esc(m.group) + '</div></td>' +
          '<td>' + esc(m.unit) + '</td><td class="num" style="color:' + (low ? 'var(--danger-text)' : 'var(--text)') + '">' + fmt(m.qty) + '</td>' +
          '<td class="num">' + sens(money(m.cost)) + '</td><td class="num">' + money(m.price) + '</td>' +
          '<td class="num">' + fmt(m.minQty) + '</td>' +
          '<td style="width:1%"><button class="btn sm" data-hdrestock="' + esc(m.id) + '">توريد</button></td></tr>';
      }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--text-2)">مفيش خامات.</td></tr>';
      body = '<div class="panel"><div class="panel-head"><h2>الخامات</h2><div class="spacer"></div><span class="chip">بتتخصم مع كل شغلة</span></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الخامة</th><th>الوحدة</th><th>المخزون</th><th>التكلفة</th><th>سعر البيع</th><th>حد التنبيه</th><th></th></tr></thead><tbody>' + mrows + '</tbody></table></div>' +
        '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.4fr .7fr .8fr .8fr .8fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">خامة جديدة</div><input class="input" id="hmName" placeholder="مواسير 2 بوصة"></label>' +
        '<label><div class="fl">الوحدة</div><input class="input" id="hmUnit" placeholder="متر" value="متر"></label>' +
        '<label><div class="fl">المخزون</div><input class="input num" id="hmQty" inputmode="decimal"></label>' +
        '<label><div class="fl">التكلفة</div><input class="input num" id="hmCost" inputmode="decimal"></label>' +
        '<label><div class="fl">البيع</div><input class="input num" id="hmPrice" inputmode="decimal"></label>' +
        '<button class="btn primary" id="hmAdd">ضيف</button></div></div>';
    } else {
      var done = p.jobs.filter(function (j) { return j.stage === 'متسلّم'; });
      var sales = done.reduce(function (a, j) { return a + num(j.price); }, 0);
      var costs = done.reduce(function (a, j) { return a + jCost(j); }, 0);
      var rows2 = done.map(function (j) {
        return '<tr><td>' + esc(j.kind) + ' — ' + esc(j.client) + '</td><td class="num">' + money(j.price) + '</td>' +
          '<td class="num">' + sens(money(jCost(j))) + '</td><td class="num">' + sens(money(jMargin(j))) + '</td>' +
          '<td class="num">' + (num(j.price) ? Math.round((jMargin(j) / num(j.price)) * 100) + '٪' : '—') + '</td>' +
          '<td>' + esc(j.closed ? arD(j.closed) : '—') + '</td></tr>';
      }).join('') || '<tr><td colspan="6" style="padding:16px;color:var(--text-2)">مفيش شغل متسلّم لسه.</td></tr>';
      body = '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
        kpi('مبيعات مسلّمة', sens(money(sales)), fmt(done.length) + ' شغلة', 'green') +
        kpi('تكلفتها', sens(money(costs)), 'خامة + لحام', 'gold') +
        kpi('المكسب', sens(money(sales - costs)), 'صافي بعد التكلفة', (sales - costs) >= 0 ? 'green' : 'red') +
        kpi('هامش', sens(sales ? Math.round(((sales - costs) / sales) * 100) + '٪' : '—'), 'من المبيعات', 'blue') + '</div>' +
        '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>الشغل المسلّم</h2></div>' +
        '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>الشغلة</th><th>السعر</th><th>التكلفة</th><th>المكسب</th><th>الهامش</th><th>اتسلّمت</th></tr></thead><tbody>' + rows2 + '</tbody></table></div></div>';
    }
    return head + tabsHtml + body;
  }

  function bind() {
    document.querySelectorAll('[data-hdtab]').forEach(function (b) {
      b.onclick = function () { tab = this.getAttribute('data-hdtab'); window.__qarar2.go('hadada'); };
    });
    var a = $('hjAdd');
    if (a) a.onclick = function () {
      var r = addJob({ kind: $('hjKind').value, client: $('hjClient').value, price: $('hjPrice').value, deposit: $('hjDep').value });
      if (!r.ok) { $('hjMsg').textContent = r.msg; $('hjMsg').className = 'qdate-hint bad'; return; }
      window.__qarar2.go('hadada');
    };
    var ma = $('hmAdd');
    if (ma) ma.onclick = function () {
      var r = addMaterial({ name: $('hmName').value, unit: $('hmUnit').value, qty: $('hmQty').value, cost: $('hmCost').value, price: $('hmPrice').value });
      if (!r.ok) { alert(r.msg); return; }
      window.__qarar2.go('hadada');
    };
    document.querySelectorAll('[data-hdnext]').forEach(function (b) {
      b.onclick = function () {
        var p = load(), j = p.jobs.filter(function (x) { return x.id === this.getAttribute('data-hdnext'); }, this)[0];
        if (!j) return;
        var idx = STAGES.indexOf(j.stage), next = STAGES[idx + 1];
        if (!next) return;
        setStage(j.id, next);
        window.__qarar2.go('hadada');
      };
    });
    document.querySelectorAll('[data-hdpay]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-hdpay'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var I = inv(j);
        var methods = (window.QEngine ? window.QEngine.PAY_METHODS : ['كاش']).map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('');
        var hist = (j.collections || []).map(function (c) {
          return '<tr><td>' + esc(arD(c.at)) + '</td><td>' + esc(c.method) + (c.certNo ? ' — ' + esc(c.certNo) : '') + '</td><td class="num">' + money(c.amount) + '</td></tr>';
        }).join('');
        window.QUI.modal({
          title: 'تحصيل — ' + j.kind,
          sub: 'الفاتورة ' + money(I.gross) + ' — التحصيل بيتقسم نقدي + شهادة خصم لو فيه خصم منبع.',
          okText: 'سجّل التحصيل',
          body: '<div style="font-size:11.5px;color:var(--text-2);margin-bottom:10px">قيمة الأعمال ' + money(I.subtotal) + ' + ضريبة ' + money(I.vat) + ' = فاتورة ' + money(I.gross) + (I.wh ? ' · خصم منبع متوقع ' + money(I.wh) + ' → صافي ' + money(I.net) : '') + '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
            '<label><div class="fl">المبلغ</div><input class="input num" id="hdcAmt" value="' + num(jobDue(j)) + '" inputmode="decimal"></label>' +
            '<label><div class="fl">وسيلة السداد</div><select class="input" id="hdcMethod">' + methods + '</select></label></div>' +
            '<label style="display:block;margin-top:10px"><div class="fl">رقم شهادة الخصم</div><input class="input" id="hdcCert" placeholder="رقم الشهادة"></label>' +
            (hist ? '<div style="margin-top:12px"><div class="fl">تحصيلات سابقة</div><table class="q-numrtl"><thead><tr><th>التاريخ</th><th>الوسيلة</th><th>المبلغ</th></tr></thead><tbody>' + hist + '</tbody></table></div>' : ''),
          onOk: function (h, api) {
            var r = payJob(id, h.querySelector('#hdcAmt').value, h.querySelector('#hdcMethod').value, h.querySelector('#hdcCert').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('hadada');
          }
        });
      };
    });
    document.querySelectorAll('[data-hdrestock]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-hdrestock'), p = load();
        var m = p.materials.filter(function (x) { return x.id === id; })[0];
        if (!m) return;
        var q = prompt('كام ' + m.unit + ' وصلوا؟');
        if (q == null || !(num(q) > 0)) return;
        m.qty = num(m.qty) + num(q); save(p);
        if (window.QSec) window.QSec.audit('توريد خامة: ' + m.name + ' +' + fmt(q), { module: 'hadada' });
        window.__qarar2.go('hadada');
      };
    });
    document.querySelectorAll('[data-hdcost]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-hdcost'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var hh = j.h || {};
        var stageIn = STAGES.filter(function (s) { return s !== 'متسلّم'; }).map(function (s) {
          return '<label><div class="fl">' + s + '</div><input class="input num" data-hs="' + s + '" value="' + num(hh[s]) + '" inputmode="decimal" style="height:32px"></label>';
        }).join('');
        window.QUI.modal({
          title: 'تكاليف الشغلة — ' + j.kind,
          sub: 'كل بنود التكلفة: خامة + هالك + ساعات كل مرحلة + مستهلكات + شغل بره.',
          okText: 'حفظ',
          body: '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">' + stageIn + '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:12px">' +
            '<label><div class="fl">هالك قصاصات ٪</div><input class="input num" id="hcWaste" value="' + jWastePct(j) + '" inputmode="decimal"></label>' +
            '<label><div class="fl">مستهلكات ٪ من الساعات</div><input class="input num" id="hcCons" value="' + jConsPct(j) + '" inputmode="decimal"></label>' +
            '<label><div class="fl">شغل بره (جلفنة/بودرة)</div><input class="input num" id="hcOut" value="' + num(j.outwork) + '" inputmode="decimal"></label></div>' +
            '<div style="margin-top:12px;font-size:11.5px;color:var(--text-2)">سعر الساعة ' + money(j.hourRate) + ' — بتتغير من إعدادات الورشة.</div>',
          onOk: function (h, api) {
            var o = { h: {}, wastePct: h.querySelector('#hcWaste').value, consPct: h.querySelector('#hcCons').value, outwork: h.querySelector('#hcOut').value };
            h.querySelectorAll('[data-hs]').forEach(function (el) { o.h[el.getAttribute('data-hs')] = el.value; });
            var r = setJobCost(id, o);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('hadada');
          }
        });
      };
    });
    document.querySelectorAll('[data-hdproof]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-hdproof'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        window.QUI.modal({
          title: 'إثبات الإنجاز — ' + j.kind,
          sub: 'صورة قبل وصورة بعد وتأكيد العميل بوقته.', okText: 'إغلاق',
          body: window.QEngine ? window.QEngine.proofPanel(id, j.proof, function (proof) { saveProof(id, proof); }, { jobType: 'hadada', branch: j.branch }) : '',
          onMount: function () {
            if (window.QEngine) window.QEngine.bindProof(id, j.proof, function (proof) { saveProof(id, proof); window.__qarar2.go('hadada'); }, { jobType: 'hadada', branch: j.branch });
          },
          onOk: function () { window.__qarar2.go('hadada'); }
        });
      };
    });
    document.querySelectorAll('[data-hdtime]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-hdtime'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var rows = window.QEngine ? window.QEngine.stageRows(j, STAGES.slice(0, 5)) : '';
        var btns = STAGES.slice(0, 5).map(function (st) {
          var cur = (j.timing || {})[st] || {};
          if (!cur.start) return '<button class="btn sm" data-tstart="' + st + '">ابدأ ' + st + '</button>';
          if (!cur.end) return '<button class="btn sm primary" data-tend="' + st + '">اقفل ' + st + '</button>';
          return '<span class="chip">' + st + ' خلصت</span>';
        }).join(' ');
        window.QUI.modal({
          title: 'وقت المراحل — ' + j.kind,
          sub: 'الفني بيضغط بنفسه — الساعات من الأوقات دي مش من الذاكرة.', okText: 'تمام',
          body: '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + btns + '</div>' +
            '<table class="q-numrtl"><thead><tr><th>المرحلة</th><th>بدأت</th><th>خلصت</th><th>المدة</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div style="margin-top:10px;font-size:12px">إجمالي الساعات المسجلة: <b>' + (window.QEngine ? window.QEngine.stageHours(j) : 0) + ' ساعة</b> — بتتحسب في التكلفة بدل الساعات اليدوية.</div>',
          onMount: function (h) {
            h.querySelectorAll('[data-tstart]').forEach(function (bb) { bb.onclick = function () { stageStart(id, bb.getAttribute('data-tstart')); }; });
            h.querySelectorAll('[data-tend]').forEach(function (bb) { bb.onclick = function () { stageEnd(id, bb.getAttribute('data-tend')); }; });
          },
          onOk: function () { window.__qarar2.go('hadada'); }
        });
      };
    });
    document.querySelectorAll('[data-hdwar]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-hdwar'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var cands = p.jobs.filter(function (x) { return x.id !== id && x.closed; });
        var opts = cands.map(function (x) {
          var end = window.QEngine ? window.QEngine.warrantyEndOf(x) : null;
          return '<option value="' + esc(x.id) + '">' + esc(x.kind) + ' — ' + esc(x.client) + ' · ' + (end ? 'ضمان لحد ' + esc(arD(end)) : 'مفيش ضمان مسجل') + '</option>';
        }).join('');
        window.QUI.modal({
          title: 'مطالبة ضمان — ' + j.kind,
          sub: 'مربوطة بالشغلة الأصلية، والنظام بيحكم لو داخل الضمان.', okText: 'اربط',
          body: cands.length ? '<label><div class="fl">الشغلة الأصلية</div><select class="input" id="hdwOrig">' + opts + '</select></label>'
            : '<div style="font-size:12px;color:var(--text-2)">مفيش شغلة متسلّمة تربطها بيها. لازم الشغلة الأصلية تتسلم الأول.</div>',
          onOk: function (h, api) {
            if (!cands.length) return;
            var r = linkWarranty(id, h.querySelector('#hdwOrig').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            window.__qarar2.go('hadada');
          }
        });
      };
    });
    document.querySelectorAll('[data-hdline]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-hdline'), p = load();
        var opts = p.materials.map(function (m) { return '<option value="' + esc(m.id) + '">' + esc(m.name) + ' — فاضل ' + fmt(m.qty) + ' ' + esc(m.unit) + '</option>'; }).join('');
        window.QUI.modal({
          title: 'خامة على الشغلة',
          sub: 'الكمية بتتخصم من المخزون وبتدخل تكلفة الشغلة.',
          okText: 'خصم وإضافة',
          body: '<label><div class="fl">الخامة</div><select class="input" id="hlMat">' + opts + '</select></label>' +
            '<label style="display:block;margin-top:10px"><div class="fl">الكمية</div><input class="input num" id="hlQty" inputmode="decimal" placeholder="0"></label>',
          onOk: function (h, api) {
            var r = addLine(id, h.querySelector('#hlMat').value, h.querySelector('#hlQty').value);
            if (!r.ok) { api.msg(r.msg, true); return false; }
            if (window.QSec) window.QSec.audit('خامة اتخصمت على شغلة', { module: 'hadada' });
            window.__qarar2.go('hadada');
          }
        });
      };
    });
  }

  window.QHadada = { render: view, bind: bind, load: load, save: save, addJob: addJob, addLine: addLine, setStage: setStage, payJob: payJob, addMaterial: addMaterial, STAGES: STAGES, jCost: jCost, jMargin: jMargin, setJobCost: setJobCost, jCostParts: jCostParts, inv: inv, jobDue: jobDue, linkWarranty: linkWarranty, saveProof: saveProof, stageStart: stageStart, stageEnd: stageEnd };
})();
