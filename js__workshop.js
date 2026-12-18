/* QARAR 2 — ورشة عربيات: تذاكر شغل بحالة الإصلاح، قطع غيار ومخزون، فنيين، وتقارير بالمصنعية.
   كل رقم محسوب من تذاكرك ومخزونك. بيانات البداية موسومة إنها بداية وتتعدل. */
(function () {
  var KEY = 'workshop';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  var STATUS = ['مستنية', 'شغال', 'جاهزة', 'متسلّمة'];
  function pieces(n) { n = Number(n) || 0; if (n === 1) return 'قطعة'; if (n === 2) return 'قطعتين'; if (n > 2 && n <= 10) return 'قطع'; return 'قطعة'; }
  function hrs(n) { n = Number(n) || 0; if (n === 1) return 'ساعة'; if (n === 2) return 'ساعتين'; if (n > 2 && n <= 10) return 'ساعات'; return 'ساعة'; }
  function hLabel(n) { n = Number(n) || 0; return n === 2 ? 'ساعتين' : fmt(n) + ' ' + hrs(n); }
  function pLabel(n) { n = Number(n) || 0; return n === 2 ? 'قطعتين' : fmt(n) + ' ' + pieces(n); }
  function ar(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }

  function blank() {
    return { settings: { name: 'ورشة', phone: '', addr: '', rate: 120, lowQty: 2, promiseHours: 24 }, seeded: false,
      vehicles: [], parts: [], jobs: [], log: [] };
  }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.vehicles = p.vehicles || []; p.parts = p.parts || []; p.jobs = p.jobs || []; p.log = p.log || [];
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    var V = [
      ['أ ب ج 1245', 'تويوتا كورولا 2018', 'محمود السيد', '01001234567'],
      ['س ص ع 3371', 'هيونداي إلنترا 2020', 'هالة فؤاد', '01112345678'],
      ['د ن ر 9902', 'شيفروليه أوبترا 2015', 'أحمد جابر', '01223456789'],
      ['ط ق م 5544', 'نيسان صني 2019', 'سلمى منير', '01034567890'],
      ['ك ل ن 7713', 'فيات تيبو 2021', 'عمرو زكي', '01145678901'],
      ['ه و ي 2286', 'سكودا أوكتافيا 2017', 'نادية سمير', '01256789012']
    ];
    V.forEach(function (v, i) { p.vehicles.push({ id: 'VH-' + ('00' + (i + 1)).slice(-3), plate: v[0], model: v[1], customer: v[2], phone: v[3] }); });

    var P = [
      ['فلتر زيت', 'FLT-OIL', 8, 95, 160], ['فلتر هوا', 'FLT-AIR', 6, 110, 190], ['تيل فرامل أمامي', 'BRK-F', 4, 480, 750],
      ['تيل فرامل خلفي', 'BRK-R', 3, 420, 680], ['بوجيهات (طقم)', 'SPK-4', 5, 260, 420], ['سير كاتينة', 'BLT-T', 2, 540, 850],
      ['طرمبة بنزين', 'PMP-F', 1, 1450, 2100], ['بطارية 70 أمبير', 'BAT-70', 3, 2200, 2900], ['مساحات (زوج)', 'WPR-2', 7, 120, 210],
      ['زيت موتور 4 لتر', 'OIL-4', 12, 680, 950], ['ردياتير', 'RAD-1', 1, 1900, 2700], ['مقصات أمامية', 'ARM-F', 2, 780, 1200]
    ];
    P.forEach(function (x, i) {
      p.parts.push({ id: 'PT-' + ('00' + (i + 1)).slice(-3), name: x[0], sku: x[1], qty: x[2], cost: x[3], price: x[4], minQty: 2 });
    });

    var now = Date.now(), H = 3600000;
    var J = [
      ['VH-001', 'صوت خبط في العجل الأمامي', 'محمد فتحي', 'شغال', 3],
      ['VH-002', 'العربية بتسخن والساعة بتعلى', 'حسن علي', 'شغال', 5],
      ['VH-003', 'مش بتدور الصبح', 'سامي رجب', 'مستنية', 1],
      ['VH-004', 'صيانة دورية وزيت', 'كريم مصطفى', 'جاهزة', 8]
    ];
    J.forEach(function (j, i) {
      var v = p.vehicles.filter(function (x) { return x.id === j[0]; })[0] || p.vehicles[0];
      p.jobs.push({ id: 'JB-' + ('00' + (i + 1)).slice(-3), vehicleId: v.id, plate: v.plate, model: v.model,
        customer: v.customer, phone: v.phone, complaint: j[1], tech: j[2], status: j[3],
        lines: [], hours: 1, rate: p.settings.rate, labor: p.settings.rate,
        opened: new Date(now - j[4] * H).toISOString(), promised: new Date(now + (p.settings.promiseHours - j[4]) * H).toISOString(),
        paid: 0, closed: null, note: '' });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بيانات بداية الورشة: ' + p.vehicles.length + ' عربية و' + p.parts.length + ' قطعة غيار — عدّلها من القطع والمخزون' });
  }

  /* ---------- حسابات ---------- */
  function jobParts(j) { return (j.lines || []).reduce(function (a, l) { return a + l.price * l.qty; }, 0); }
  function jobCost(j) { return (j.lines || []).reduce(function (a, l) { return a + l.cost * l.qty; }, 0); }
  function jobTotal(j) { return jobParts(j) + (Number(j.labor) || 0); }
  function jobHours(j) { return (j.hours || 0) * (j.rate || 0); }
  function openJobs(p) { return p.jobs.filter(function (j) { return j.status !== 'متسلّمة'; }); }
  function lateJobs(p) {
    var now = Date.now();
    return openJobs(p).filter(function (j) { return j.promised && new Date(j.promised).getTime() < now; });
  }
  function partQty(p, partId) { var x = p.parts.filter(function (q) { return q.id === partId; })[0]; return x ? x.qty : 0; }
  function lowParts(p) { return p.parts.filter(function (x) { return x.qty <= (x.minQty || 0); }); }
  function outParts(p) { return p.parts.filter(function (x) { return x.qty <= 0; }); }
  function ageHours(j) { return Math.max(0, (Date.now() - new Date(j.opened).getTime()) / 3600000); }
  function partUsage(p) {
    var by = {};
    p.jobs.forEach(function (j) {
      if (j.status !== 'متسلّمة') return;
      (j.lines || []).forEach(function (l) {
        if (!by[l.partId]) by[l.partId] = { name: l.name, qty: 0, value: 0 };
        by[l.partId].qty += l.qty; by[l.partId].value += l.price * l.qty;
      });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.qty - a.qty; });
  }
  function repeatFaults(p) {
    var by = {};
    p.jobs.forEach(function (j) {
      var k = String(j.complaint || '').trim();
      if (!k) return;
      if (!by[k]) by[k] = { txt: k, n: 0, models: {} };
      by[k].n++; by[k].models[j.model] = 1;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (x) { return x.n > 1; }).sort(function (a, b) { return b.n - a.n; });
  }
  function avgRepairHours(p) {
    var done = p.jobs.filter(function (j) { return j.status === 'متسلّمة' && j.closed; });
    if (!done.length) return null;
    var h = done.reduce(function (a, j) { return a + (new Date(j.closed) - new Date(j.opened)) / 3600000; }, 0) / done.length;
    return Math.round(h * 10) / 10;
  }

  function stats() {
    var p = load(), d0 = today(), m0 = d0.slice(0, 7);
    var done = p.jobs.filter(function (j) { return j.status === 'متسلّمة'; });
    var td = done.filter(function (j) { return (j.closed || '').slice(0, 10) === d0; });
    var mo = done.filter(function (j) { return (j.closed || '').slice(0, 7) === m0; });
    function sum(L, f) { return L.reduce(function (a, j) { return a + f(j); }, 0); }
    var stockValue = p.parts.reduce(function (a, x) { return a + x.qty * x.cost; }, 0);
    var due = done.reduce(function (a, j) { return a + Math.max(0, jobTotal(j) - (j.paid || 0)); }, 0);
    return {
      jobs: p.jobs.length, open: openJobs(p).length, late: lateJobs(p).length,
      todayCount: td.length, todayTotal: sum(td, jobTotal), todayCost: sum(td, jobCost), todayLabor: sum(td, function (j) { return Number(j.labor) || 0; }),
      monthCount: mo.length, monthTotal: sum(mo, jobTotal), monthCost: sum(mo, jobCost), monthLabor: sum(mo, function (j) { return Number(j.labor) || 0; }),
      parts: p.parts.length, units: p.parts.reduce(function (a, x) { return a + x.qty; }, 0), stockValue: stockValue,
      low: lowParts(p).length, out: outParts(p).length,
      wip: openJobs(p).reduce(function (a, j) { return a + jobTotal(j); }, 0),
      due: due, vehicles: p.vehicles.length, avgRepair: avgRepairHours(p), settings: p.settings
    };
  }

  function rules() {
    var p = load(), out = [];
    var out2 = outParts(p);
    if (out2.length) out.push({ t: 'قطع خلصت: ' + fmt(out2.length), d: 'شغل هيتوقف (مثال: ' + out2[0].name + ') — اطلبها أو ابلّغ العميل قبل ما تسلّمه', c: 'red', go: 'ws-parts' });
    var low = lowParts(p).filter(function (x) { return x.qty > 0; });
    if (low.length) out.push({ t: 'قطع قرب تخلص: ' + fmt(low.length), d: 'آخر كام قطعة (مثال: ' + low[0].name + ' — ' + fmt(low[0].qty) + ' متبقي) — اطلب قبل ما تخلص', c: 'orange', go: 'ws-parts' });
    var late = lateJobs(p);
    if (late.length) out.push({ t: 'تذاكر عدّت الميعاد: ' + fmt(late.length), d: 'أقدمها ' + late[0].plate + ' (' + esc(late[0].customer) + ') — اتصل بالعميل قبل ما يزعل', c: 'red', go: 'ws-board' });
    var wait = openJobs(p).filter(function (j) { return j.status === 'مستنية'; });
    if (wait.length) out.push({ t: 'مستنية موافقة أو قطعة: ' + fmt(wait.length), d: 'مثال: ' + wait[0].plate + ' — ' + esc(wait[0].complaint), c: 'orange', go: 'ws-board' });
    var ready = openJobs(p).filter(function (j) { return j.status === 'جاهزة'; });
    if (ready.length) out.push({ t: 'جاهزة للتسليم: ' + fmt(ready.length), d: 'قيمتها ' + money(ready.reduce(function (a, j) { return a + jobTotal(j); }, 0)) + ' — سلّم وحصّل', c: 'green', go: 'ws-board' });
    var rep = repeatFaults(p);
    if (rep.length) out.push({ t: 'عطل متكرر: ' + esc(rep[0].txt), d: fmt(rep[0].n) + ' عربية بنفس الشكوى — دوّر على السبب الأساسي مش بس الإصلاح', c: 'orange', go: 'ws-report' });
    if (!out.length) out.push({ t: 'الورشة مظبوطة', d: 'مفيش تذكرة متأخرة ولا قطعة ناقصة', c: 'green', go: 'ws-board' });
    return out;
  }

  /* ---------- تذكرة جديدة ---------- */
  function draft() {
    window.__wsd = window.__wsd || { plate: '', model: '', customer: '', phone: '', complaint: '', tech: '', hours: 1, lines: [] };
    return window.__wsd;
  }
  function paintDraftParts() {
    var host = $('wsLines'); if (!host) return;
    var D = draft();
    if (!D.lines.length) { host.innerHTML = '<div style="padding:14px;color:var(--muted);font-size:12.5px">مفيش قطع في التذكرة — دور على القطعة وضيفها.</div>'; }
    else {
      host.innerHTML = D.lines.map(function (l, i) {
        return '<div style="display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--border)">' +
          '<div style="flex:1"><b style="font-size:12.5px">' + esc(l.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(l.sku) + ' · ' + money(l.price) + ' · متاح ' + fmt(l.max) + '</div></div>' +
          '<input class="input" data-wsq="' + i + '" value="' + l.qty + '" inputmode="numeric" style="width:58px;text-align:center;padding:6px">' +
          '<span class="mono" style="font-size:11.5px;color:var(--gold);min-width:62px;text-align:left">' + money(l.price * l.qty) + '</span>' +
          '<button class="btn sm" data-wsdel="' + i + '">شيل</button></div>';
      }).join('');
      host.querySelectorAll('[data-wsdel]').forEach(function (b) { b.onclick = function () { draft().lines.splice(Number(this.getAttribute('data-wsdel')), 1); paintDraftParts(); paintDraftTot(); }; });
      host.querySelectorAll('[data-wsq]').forEach(function (b) {
        b.onchange = function () {
          var i = Number(this.getAttribute('data-wsq'));
          draft().lines[i].qty = Math.max(1, Math.min(Number(this.value) || 1, draft().lines[i].max));
          paintDraftParts(); paintDraftTot();
        };
      });
    }
    paintDraftTot();
  }
  function paintDraftTot() {
    var D = draft(), p = load();
    var hv = $('wsHours') ? Number($('wsHours').value) : NaN;
    if (isFinite(hv) && hv >= 0) D.hours = hv;
    var parts = D.lines.reduce(function (a, l) { return a + l.price * l.qty; }, 0);
    var labor = (Number(D.hours) || 0) * p.settings.rate;
    var t = $('wsTotal'); if (t) t.textContent = money(parts + labor);
    var b = $('wsBreak'); if (b) b.textContent = 'قطع ' + money(parts) + ' · مصنعية ' + hLabel(D.hours) + ' × ' + money(p.settings.rate) + ' = ' + money(labor);
  }
  function addPart(partId) {
    var p = load(), x = p.parts.filter(function (q) { return q.id === partId; })[0];
    if (!x || x.qty <= 0) return;
    var D = draft(), l = D.lines.filter(function (q) { return q.partId === partId; })[0];
    if (l) { if (l.qty < x.qty) l.qty++; } else D.lines.push({ partId: x.id, sku: x.sku, name: x.name, qty: 1, price: x.price, cost: x.cost, max: x.qty });
    paintDraftParts();
  }
  function openJob() {
    var p = load(), D = draft();
    if (!D.plate.trim()) return { ok: false, msg: 'اكتب رقم العربية' };
    if (!D.complaint.trim()) return { ok: false, msg: 'اكتب شكوى العميل' };
    var bad = D.lines.filter(function (l) { return partQty(p, l.partId) < l.qty; });
    if (bad.length) return { ok: false, msg: 'القطعة مش متاحة: ' + bad[0].name };
    var v = p.vehicles.filter(function (x) { return x.plate === D.plate.trim(); })[0];
    if (!v) {
      v = { id: uid('VH'), plate: D.plate.trim(), model: D.model.trim() || '—', customer: D.customer.trim() || 'عميل نقدي', phone: D.phone.trim() };
      p.vehicles.push(v);
    } else {
      if (D.model.trim()) v.model = D.model.trim();
      if (D.customer.trim()) v.customer = D.customer.trim();
      if (D.phone.trim()) v.phone = D.phone.trim();
    }
    D.lines.forEach(function (l) {
      var x = p.parts.filter(function (q) { return q.id === l.partId; })[0];
      if (x) x.qty -= l.qty;
    });
    var hours = Number(D.hours) || 0;
    var job = { id: uid('JB'), vehicleId: v.id, plate: v.plate, model: v.model, customer: v.customer, phone: v.phone,
      complaint: D.complaint.trim(), tech: D.tech.trim() || 'غير محدد', status: 'مستنية',
      lines: D.lines.map(function (l) { return { partId: l.partId, sku: l.sku, name: l.name, qty: l.qty, price: l.price, cost: l.cost }; }),
      hours: hours, rate: p.settings.rate, labor: hours * p.settings.rate,
      opened: new Date().toISOString(), promised: new Date(Date.now() + (p.settings.promiseHours || 24) * 3600000).toISOString(),
      paid: 0, closed: null, note: '' };
    p.jobs.push(job);
    p.log.push({ ts: job.opened, txt: 'تذكرة ' + job.id + ' — ' + job.plate + ' — ' + job.complaint + ' — ' + money(jobTotal(job)) });
    save(p);
    window.__wsd = null;
    return { ok: true, job: job };
  }
  function setStatus(jobId, st) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return;
    j.status = st;
    if (st === 'متسلّمة') {
      j.closed = new Date().toISOString();
      if (!j.paid) j.paid = jobTotal(j);
    }
    p.log.push({ ts: new Date().toISOString(), txt: 'تذكرة ' + j.id + ' — ' + j.plate + ' بقت ' + st });
    save(p);
  }
  function returnParts(jobId) {
    var p = load(), j = p.jobs.filter(function (x) { return x.id === jobId; })[0];
    if (!j) return;
    (j.lines || []).forEach(function (l) {
      var x = p.parts.filter(function (q) { return q.id === l.partId; })[0];
      if (x) x.qty += l.qty;
    });
    j.lines = [];
    p.log.push({ ts: new Date().toISOString(), txt: 'قطع رجعت للمخزون من تذكرة ' + j.id });
    save(p);
  }

  /* ---------- الشاشات ---------- */
  function head(t, d, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + d + '</div></div><div style="display:flex;gap:8px;align-items:center">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function tagFor(st) { return st === 'متسلّمة' ? 'ok' : (st === 'جاهزة' ? 'ok' : (st === 'شغال' ? 'warn' : '')); }

  function viewReception() {
    var p = load(), S = stats(), D = draft();
    var parts = p.parts.filter(function (x) { return x.qty > 0; });
    var partCards = parts.map(function (x) {
      return '<div class="panel" data-wspart="' + esc(x.id) + '" style="padding:10px 12px;cursor:pointer">' +
        '<div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:12.5px">' + esc(x.name) + '</b><b class="num" style="color:var(--gold);font-size:12.5px">' + money(x.price) + '</b></div>' +
        '<div style="font-size:10.5px;color:var(--dim);margin-top:3px">' + esc(x.sku) + '</div>' +
        '<div style="margin-top:7px"><span class="tag ' + (x.qty <= (x.minQty || 0) ? 'warn' : 'ok') + '">' + fmt(x.qty) + ' متاح</span></div></div>';
    }).join('') || '<div style="padding:14px;color:var(--muted)">مفيش قطع متاحة — اطلب من شاشة القطع.</div>';

    var techs = [];
    try { techs = (window.QOps ? window.QOps.stats().team || [] : []); } catch (e) { techs = []; }
    var techList = ['غير محدد'].concat((techs || []).map(function (t) { return t.name || t; }));

    return head('الورشة — استقبال عربية', 'اكتب رقم العربية والشكوى، ضيف القطع والمصنعية، وافتح تذكرة. القطع بتتخصم من المخزون أول ما تفتح التذكرة.',
      '<button class="btn" data-go="ws-board">تذاكر الشغل</button><button class="btn primary" data-go="ws-parts">القطع والمخزون</button>',
      '<span class="chip gold">' + esc(p.settings.name) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('تذاكر شغال عليها', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.open ? 'gold' : '') +
      kpi('قيمة الشغل المفتوح', money(S.wip), 'من غير ما يتسلّم', 'blue') +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة متسلّمة', S.monthTotal ? 'gold' : '') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'إيراد ناقص تكلفة قطع', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.15fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>تذكرة جديدة</h2><div class="spacer"></div><span class="chip">JB</span></div>' +
      '<div style="padding:14px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<label><div class="fl">رقم العربية</div><input class="input" id="wsPlate" placeholder="أ ب ج 1234" value="' + esc(D.plate) + '"></label>' +
      '<label><div class="fl">الموديل</div><input class="input" id="wsModel" placeholder="تويوتا كورولا 2018" value="' + esc(D.model) + '"></label>' +
      '<label><div class="fl">العميل</div><input class="input" id="wsCust" placeholder="اسم العميل" value="' + esc(D.customer) + '"></label>' +
      '<label><div class="fl">التليفون</div><input class="input" id="wsPhone" dir="ltr" placeholder="01…" value="' + esc(D.phone) + '"></label>' +
      '<label style="grid-column:1/3"><div class="fl">شكوى العميل</div><input class="input" id="wsComplaint" placeholder="صوت خبط في العجل الأمامي" value="' + esc(D.complaint) + '"></label>' +
      '<label><div class="fl">الفني</div><select class="input" id="wsTech">' + techList.map(function (t) { return '<option' + (D.tech === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">ساعات المصنعية</div><input class="input" id="wsHours" inputmode="decimal" value="' + fmt(Number(D.hours) || 0) + '"></label>' +
      '</div>' +
      '<div class="panel-head" style="margin:12px -14px 0;padding:10px 14px;border-top:1px solid var(--line)"><h2 style="font-size:12px">القطع</h2><div class="spacer"></div><span class="chip">' + fmt(D.lines.length) + ' بند</span></div>' +
      '<div id="wsLines" style="margin:0 -14px"></div>' +
      '<div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center"><div id="wsBreak" style="font-size:11px;color:var(--dim)">قطع 0 ج · مصنعية 0</div><b class="num" id="wsTotal" style="font-size:20px;color:var(--gold)">0 ج</b></div>' +
      '<button class="btn primary" id="wsOpen" style="margin-top:10px">افتح تذكرة</button>' +
      '<div id="wsMsg" style="font-size:11.5px;color:var(--muted);margin-top:8px;min-height:16px"></div>' +
      '</div></div>' +
      '<div class="panel"><div class="panel-head"><h2>قطع الغيار المتاحة</h2><div class="spacer"></div><span class="chip">' + fmt(parts.length) + ' قطعة</span></div>' +
      '<div style="padding:12px;display:grid;grid-template-columns:repeat(2,1fr);gap:10px;max-height:520px;overflow:auto">' + partCards + '</div></div></div>';
  }

  function jobCard(p, j) {
    var late = j.promised && new Date(j.promised).getTime() < Date.now() && j.status !== 'متسلّمة';
    var h = Math.round(ageHours(j));
    return '<div class="panel" style="padding:12px 14px;border-color:' + (late ? 'rgba(239,68,68,.45)' : 'var(--line)') + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">' +
      '<div><b style="font-size:13px">' + esc(j.plate) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(j.model) + ' · ' + esc(j.customer) + '</div></div>' +
      '<span class="tag ' + tagFor(j.status) + '">' + esc(j.status) + '</span></div>' +
      '<div style="font-size:12px;color:var(--muted);margin-top:7px">' + esc(j.complaint) + '</div>' +
      '<div style="font-size:10.5px;color:var(--dim);margin-top:6px">فني: ' + esc(j.tech) + ' · فتحت ' + esc(ar(j.opened)) + ' · ' + hLabel(h) + '</div>' +
      (late ? '<div style="font-size:10.5px;color:var(--red);margin-top:4px">عدّت الميعاد المتفق — اتصل بالعميل</div>' : '') +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:9px"><span style="font-size:10.5px;color:var(--dim)">' + fmt((j.lines || []).length) + ' قطعة + مصنعية</span><b class="num" style="color:var(--gold);font-size:13px">' + money(jobTotal(j)) + '</b></div>' +
      '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">' +
      (j.status === 'مستنية' ? '<button class="btn sm primary" data-wsst="' + esc(j.id) + '|شغال">ابدأ الشغل</button>' : '') +
      (j.status === 'شغال' ? '<button class="btn sm primary" data-wsst="' + esc(j.id) + '|جاهزة">جاهزة</button>' : '') +
      (j.status === 'جاهزة' ? '<button class="btn sm primary" data-wsst="' + esc(j.id) + '|متسلّمة">تسليم وتحصيل</button>' : '') +
      (j.status !== 'متسلّمة' && (j.lines || []).length ? '<button class="btn sm" data-wsret="' + esc(j.id) + '">أرجع القطع</button>' : '') +
      '</div></div>';
  }

  function viewBoard() {
    var p = load(), S = stats();
    var cols = ['مستنية', 'شغال', 'جاهزة'].map(function (st) {
      var list = p.jobs.filter(function (j) { return j.status === st; }).sort(function (a, b) { return new Date(a.opened) - new Date(b.opened); });
      return '<div><div class="panel-head" style="padding:0 0 8px"><h2 style="font-size:12.5px">' + esc(st) + '</h2><div class="spacer"></div><span class="chip">' + fmt(list.length) + '</span></div>' +
        '<div style="display:grid;gap:10px">' + (list.map(function (j) { return jobCard(p, j); }).join('') || '<div class="panel" style="padding:14px;color:var(--muted);font-size:12px">مفيش تذاكر هنا.</div>') + '</div></div>';
    }).join('');
    var done = p.jobs.filter(function (j) { return j.status === 'متسلّمة'; }).slice(-6).reverse();
    var doneRows = done.map(function (j) {
      return '<tr><td><b>' + esc(j.plate) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(j.customer) + '</div></td>' +
        '<td>' + esc(j.complaint) + '</td><td class="num">' + money(jobTotal(j)) + '</td>' +
        '<td class="num">' + money(Math.max(0, jobTotal(j) - (j.paid || 0))) + '</td><td>' + esc(arD(j.closed)) + '</td></tr>';
    }).join('') || '<tr><td colspan="5" style="padding:16px;color:var(--muted)">لسه مفيش تذاكر متسلّمة.</td></tr>';

    return head('تذاكر الشغل', 'كل تذكرة بحالتها: مستنية موافقة، شغال، جاهزة للتسليم. اللي عدّى ميعاده بيحمرّ.',
      '<button class="btn" data-go="ws">تذكرة جديدة</button><button class="btn" data-go="ws-report">التقارير</button>',
      '<span class="chip gold">' + fmt(S.open) + ' مفتوحة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مفتوحة', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.late ? 'red' : 'green') +
      kpi('قيمتها', money(S.wip), 'شغل لسه ما اتحصّلش', 'blue') +
      kpi('متسلّمة النهارده', fmt(S.todayCount), money(S.todayTotal), S.todayCount ? 'gold' : '') +
      kpi('متوسط زمن الإصلاح', S.avgRepair == null ? '—' : (S.avgRepair < 1 ? 'أقل من ساعة' : hLabel(S.avgRepair)), S.avgRepair == null ? 'محتاج تذاكر متسلّمة' : 'من الفتح للتسليم', 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:16px;align-items:start">' + cols + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>آخر تذاكر متسلّمة</h2><div class="spacer"></div><span class="chip">' + fmt(S.monthCount) + ' الشهر ده</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>العربية</th><th>الشغل</th><th>الإجمالي</th><th>متبقي</th><th>التسليم</th></tr></thead><tbody>' + doneRows + '</tbody></table></div></div>';
  }

  function viewParts() {
    var p = load(), S = stats(), tab = window.__wsTab || 'all';
    var rows = p.parts.slice();
    if (tab === 'low') rows = rows.filter(function (x) { return x.qty > 0 && x.qty <= (x.minQty || 0); });
    if (tab === 'out') rows = rows.filter(function (x) { return x.qty <= 0; });
    rows.sort(function (a, b) { return a.qty - b.qty || a.name.localeCompare(b.name, 'ar'); });
    var body = rows.map(function (x) {
      return '<tr><td><b>' + esc(x.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(x.sku) + '</div></td>' +
        '<td class="num" style="color:' + (x.qty <= 0 ? 'var(--red)' : (x.qty <= (x.minQty || 0) ? 'var(--orange)' : 'inherit')) + '">' + fmt(x.qty) + '</td>' +
        '<td class="num">' + fmt(x.minQty || 0) + '</td><td class="num">' + money(x.cost) + '</td><td class="num">' + money(x.price) + '</td>' +
        '<td class="num">' + money(x.qty * x.cost) + '</td>' +
        '<td><button class="btn sm" data-wsedit="' + esc(x.id) + '">عدّل</button></td></tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--muted)">مفيش صفوف في التصنيف ده.</td></tr>';
    var chips = [['all', 'الكل'], ['low', 'قرب تخلص'], ['out', 'خلص']]
      .map(function (c) { return '<button class="btn sm' + (tab === c[0] ? ' primary' : '') + '" data-wstab="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join(' ');
    return head('القطع والمخزون', 'كل قطعة بعددها وتكلفتها وسعرها. اللي قرب يخلص بيظهر قبل ما يوقف شغل.',
      '<button class="btn" data-go="ws-board">تذاكر الشغل</button>', '<span class="chip gold">' + fmt(S.units) + ' قطعة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('قيمة المخزون', money(S.stockValue), fmt(S.parts) + ' صنف · ' + fmt(S.units) + ' قطعة', 'blue') +
      kpi('قرب تخلص', fmt(S.low), 'عند حد الطلب', S.low ? 'orange' : 'green') +
      kpi('خلص', fmt(S.out), 'بيوقف شغل', S.out ? 'red' : 'green') +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة', 'gold') + '</div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>القطع</h2><div class="spacer"></div>' + chips + '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>القطعة</th><th>العدد</th><th>حد الطلب</th><th>التكلفة</th><th>البيع</th><th>قيمة المخزون</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>أضف قطعة</h2><div class="spacer"></div><span class="chip">بتتضاف للمخزون</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr 1fr 1fr;gap:10px;align-items:end">' +
      '<label><div class="fl">اسم القطعة</div><input class="input" id="wsPName" placeholder="فلتر بنزين"></label>' +
      '<label><div class="fl">الكود</div><input class="input" id="wsPSku" dir="ltr" placeholder="FLT-F"></label>' +
      '<label><div class="fl">العدد</div><input class="input" id="wsPQty" inputmode="numeric" placeholder="5"></label>' +
      '<label><div class="fl">التكلفة</div><input class="input" id="wsPCost" inputmode="decimal" placeholder="200"></label>' +
      '<label><div class="fl">البيع</div><input class="input" id="wsPPrice" inputmode="decimal" placeholder="320"></label>' +
      '<button class="btn primary" id="wsPAdd">أضف</button></div></div>';
  }

  function viewReport() {
    var p = load(), S = stats();
    var usage = partUsage(p), top = usage.slice(0, 6);
    var maxQ = top.length ? top[0].qty : 1;
    var bars = top.map(function (u) {
      return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>' + esc(u.name) + '</span><span class="mono">' + pLabel(u.qty) + '</span></div>' +
        '<div style="height:8px;background:rgba(255,255,255,.06);border-radius:6px;margin-top:5px"><div style="height:8px;width:' + Math.round(u.qty / maxQ * 100) + '%;background:linear-gradient(90deg,#d8b778,#f0d9a8);border-radius:6px"></div></div></div>';
    }).join('') || '<div style="padding:14px;color:var(--muted);font-size:12.5px">لسه مفيش تذاكر متسلّمة تحسب منها.</div>';
    var rep = repeatFaults(p);
    var repRows = rep.map(function (r) {
      return '<tr><td>' + esc(r.txt) + '</td><td class="num">' + fmt(r.n) + '</td><td class="num">' + fmt(Object.keys(r.models).length) + '</td></tr>';
    }).join('') || '<tr><td colspan="3" style="padding:16px;color:var(--muted)">مفيش شكوى متكررة لحد دلوقتي.</td></tr>';
    var laborShare = S.monthTotal ? Math.round(S.monthLabor / S.monthTotal * 100) : 0;
    var partsShare = S.monthTotal ? 100 - laborShare : 0;
    return head('تقارير الورشة', 'مقاسات الشغل: إيراد، مصنعية، قطع، مكسب — كله من تذاكرك المتسلّمة.',
      '<button class="btn" data-go="ws-board">تذاكر الشغل</button>', '<span class="chip">' + fmt(S.monthCount) + ' تذكرة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة متسلّمة', 'gold') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'هامش ' + (S.monthTotal ? Math.round((S.monthTotal - S.monthCost) / S.monthTotal * 100) : 0) + '%', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('مصنعية', money(S.monthLabor), laborShare + '% من الإيراد', 'blue') +
      kpi('قطع غيار', money(S.monthTotal - S.monthLabor), partsShare + '% من الإيراد · تكلفتها ' + money(S.monthCost), 'orange') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أكتر القطع استهلاكًا</h2><div class="spacer"></div><span class="chip">من التذاكر المتسلّمة</span></div><div style="padding:14px">' + bars + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h2>أعطال متكررة</h2><div class="spacer"></div><span class="chip">' + fmt(rep.length) + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الشكوى</th><th>مرات</th><th>موديلات</th></tr></thead><tbody>' + repRows + '</tbody></table></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>المعادلة</h2><div class="spacer"></div><span class="chip gold">الشهر</span></div>' +
      '<div style="padding:14px;font-size:12.5px;color:var(--muted)">قطع غيار ' + money(S.monthTotal - S.monthLabor) + ' + مصنعية ' + money(S.monthLabor) + ' = إيراد ' + money(S.monthTotal) +
      ' · تكلفة القطع ' + money(S.monthCost) + ' · المكسب ' + money(S.monthTotal - S.monthCost) + ' · مستحق على العملاء ' + money(S.due) + '</div></div>';
  }

  function viewHub() {
    var p = load(), S = stats(), R = rules();
    var alerts = R.map(function (a) {
      return '<div style="display:flex;gap:10px;padding:11px 14px;border-top:1px solid var(--border)">' +
        '<span style="width:6px;height:6px;border-radius:50%;margin-top:7px;background:' + (a.c === 'red' ? 'var(--red)' : (a.c === 'green' ? 'var(--green)' : 'var(--orange)')) + '"></span>' +
        '<div style="flex:1"><b style="font-size:12.5px">' + a.t + '</b><div style="font-size:11px;color:var(--dim);margin-top:2px">' + a.d + '</div></div>' +
        (a.go ? '<button class="btn sm" data-go="' + a.go + '">فتح</button>' : '') + '</div>';
    }).join('');
    var cards = [
      { id: 'ws', t: 'الاستقبال', d: 'تذكرة جديدة: عربية، شكوى، قطع، مصنعية', ic: '🧾', st: [[fmt(S.open), 'مفتوحة'], [fmt(S.vehicles), 'عربية']] },
      { id: 'ws-board', t: 'تذاكر الشغل', d: 'حالة الإصلاح من مستنية لحد التسليم', ic: '🔧', st: [[fmt(S.late), 'متأخرة'], [money(S.wip), 'قيمة الشغل']] },
      { id: 'ws-parts', t: 'القطع والمخزون', d: 'عدد وتكلفة وحد طلب لكل قطعة', ic: '⚙️', st: [[fmt(S.units), 'قطعة'], [money(S.stockValue), 'قيمة المخزون']] },
      { id: 'ws-report', t: 'التقارير', d: 'إيراد ومصنعية وقطع وأعطال متكررة', ic: '📊', st: [[money(S.monthTotal), 'الشهر'], [money(S.monthTotal - S.monthCost), 'مكسب']] }
    ];
    var mods = cards.map(function (m, i) {
      return '<div class="mod" data-go="' + m.id + '"><div class="top"><div class="ico"><span style="font-size:18px">' + m.ic + '</span></div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">WS-' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + m.st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(p.settings.name) + '</span><span class="go">فتح ←</span></div></div>';
    }).join('');
    return head('نظرة عامة — الورشة', [p.settings.name, p.settings.addr, (window.QAr ? window.QAr.date(new Date()) : '')].filter(function(x){return String(x||'').trim()}).map(esc).join(' · '),
      '<button class="btn" data-go="ws-board">تذاكر الشغل</button><button class="btn primary" data-go="ws">استقبال عربية</button>',
      '<span class="chip gold">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مفتوحة', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.late ? 'red' : 'green') +
      kpi('قيمة الشغل المفتوح', money(S.wip), 'لسه ما اتحصّلش', 'blue') +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة', 'gold') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'بعد تكلفة القطع', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('قطع قرب تخلص', fmt(S.low), fmt(S.out) + ' خلصت', (S.out ? 'red' : (S.low ? 'orange' : 'green'))) + '</div>' +
      '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px">' +
      '<div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' + fmt(R.length) + ' تنبيه</span></div>' + alerts + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>حالة التذاكر</h2><div class="spacer"></div><span class="chip gold">تذكرة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الحالة</th><th>عدد</th><th>قيمة</th></tr></thead><tbody>' +
      STATUS.slice(0, 3).map(function (st) {
        var L = p.jobs.filter(function (j) { return j.status === st; });
        return '<tr><td><span class="tag ' + tagFor(st) + '">' + esc(st) + '</span></td><td class="num">' + fmt(L.length) + '</td><td class="num">' + money(L.reduce(function (a, j) { return a + jobTotal(j); }, 0)) + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات الورشة</h2><div class="spacer"></div><span class="chip gold">' + fmt(cards.length) + ' وحدة</span></div>' +
      '<div style="padding:14px" class="mods-grid">' + mods + '</div></div>';
  }

  /* ---------- الربط ---------- */
  function bind() {
    document.querySelectorAll('[data-wspart]').forEach(function (b) { b.onclick = function () { addPart(this.getAttribute('data-wspart')); }; });
    document.querySelectorAll('[data-wsst]').forEach(function (b) {
      b.onclick = function () {
        var a = this.getAttribute('data-wsst').split('|'), p = load();
        var j = p.jobs.filter(function (x) { return x.id === a[0]; })[0];
        if (a[1] === 'متسلّمة' && !this.getAttribute('data-armed')) {
          this.setAttribute('data-armed', '1');
          this.className = 'btn sm primary';
          this.textContent = 'تأكيد التحصيل · ' + money(j ? jobTotal(j) : 0);
          return;
        }
        setStatus(a[0], a[1]);
        window.__qarar2.go('ws-board');
      };
    });
    document.querySelectorAll('[data-wsret]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('ترجّع القطع للمخزون وتشيلها من التذكرة؟')) return;
        returnParts(this.getAttribute('data-wsret'));
        window.__qarar2.go('ws-board');
      };
    });
    document.querySelectorAll('[data-wstab]').forEach(function (b) { b.onclick = function () { window.__wsTab = this.getAttribute('data-wstab'); window.__qarar2.go('ws-parts'); }; });
    document.querySelectorAll('[data-wsedit]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-wsedit'), p = load();
        var x = p.parts.filter(function (q) { return q.id === id; })[0];
        if (!x) return;
        var q = prompt('عدد ' + x.name + ' في المخزون', x.qty);
        if (q == null) return;
        x.qty = Math.max(0, Number(q) || 0);
        save(p); window.__qarar2.go('ws-parts');
      };
    });
    paintDraftParts();
    var H = $('wsHours');
    if (H) H.onchange = function () { draft().hours = Math.max(0, Number(this.value) || 0); paintDraftTot(); };
    var T = $('wsTech');
    if (T) T.onchange = function () { draft().tech = this.value; };
    var O = $('wsOpen');
    if (O) O.onclick = function () {
      var D = draft();
      D.plate = ($('wsPlate') || {}).value || ''; D.model = ($('wsModel') || {}).value || '';
      D.customer = ($('wsCust') || {}).value || ''; D.phone = ($('wsPhone') || {}).value || '';
      D.complaint = ($('wsComplaint') || {}).value || ''; D.tech = ($('wsTech') || {}).value || '';
      D.hours = Number(($('wsHours') || {}).value) || 0;
      var r = openJob(), m = $('wsMsg');
      if (!r.ok) { if (m) m.textContent = r.msg; return; }
      window.__qarar2.go('ws-board');
    };
    var A = $('wsPAdd');
    if (A) A.onclick = function () {
      var p = load(), nm = ($('wsPName').value || '').trim();
      if (!nm) { $('wsPName').focus(); return; }
      p.parts.push({ id: uid('PT'), name: nm, sku: ($('wsPSku').value || '').trim() || '—',
        qty: Math.max(0, Number($('wsPQty').value) || 0), cost: Number($('wsPCost').value) || 0,
        price: Number($('wsPPrice').value) || 0, minQty: 2 });
      save(p); window.__qarar2.go('ws-parts');
    };
  }

  window.QWorkshop = { render: function (r) { return r === 'board' ? viewBoard() : r === 'parts' ? viewParts() : r === 'report' ? viewReport() : viewReception(); },
    bind: bind, stats: stats, rules: rules, load: load, save: save, viewHub: viewHub, openJob: openJob, setStatus: setStatus, draft: draft, addPart: addPart };
})();
