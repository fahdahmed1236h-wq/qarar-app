/* QARAR 2 — نجارة: مشاريع أثاث بمراحل (تصميم ← قص ← تجميع ← دهان ← تركيب ← تسليم)،
   خامات بأسعار، مقدم وباقي، وتكلفة كل مشروع. كل رقم محسوب من مشاريعك ومخزونك. */
(function () {
  var KEY = 'carpentry';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  var STAGES = ['تصميم', 'قص', 'تجميع', 'دهان', 'تركيب', 'متسلّم'];
  var ITEMS = ['دولاب', 'مطبخ', 'سرير', 'مكتب', 'طقم صالون', 'شباك', 'باب', 'رفوف', 'تسريحة'];
  var FINISH = ['لامع', 'مطفي', 'طبيعي', 'دهان بوية', 'فورمايكا'];
  function ar(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function pieces(n) { n = Number(n) || 0; if (n === 1) return 'قطعة'; if (n === 2) return 'قطعتين'; if (n > 2 && n <= 10) return 'قطع'; return 'قطعة'; }
  function pLabel(n) { n = Number(n) || 0; return n === 2 ? 'قطعتين' : fmt(n) + ' ' + pieces(n); }
  function hrs(n) { n = Number(n) || 0; if (n === 1) return 'ساعة'; if (n === 2) return 'ساعتين'; if (n > 2 && n <= 10) return 'ساعات'; return 'ساعة'; }
  function hLabel(n) { n = Number(n) || 0; return n === 2 ? 'ساعتين' : fmt(n) + ' ' + hrs(n); }
  function dLabel(n) { n = Number(n) || 0; if (n === 1) return 'يوم'; if (n === 2) return 'يومين'; if (n > 2 && n <= 10) return 'أيام'; return 'يوم'; }
  function prjWord(n) { n = Number(n) || 0; if (n === 1) return 'مشروع واحد'; if (n === 2) return 'مشروعين'; return fmt(n) + (n >= 3 && n <= 10 ? ' مشاريع' : ' مشروع'); }

  function blank() {
    return { settings: { name: 'ورشة نجارة', phone: '', addr: '', hourRate: 60, lowQty: 2, promiseDays: 21 }, seeded: false,
      clients: [], materials: [], projects: [], log: [] };
  }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.clients = p.clients || []; p.materials = p.materials || []; p.projects = p.projects || []; p.log = p.log || [];
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    var M = [
      ['ألواح MDF 18 مم', 'MDF-18', 'ألواح', 'لوح', 12, 950, 1250],
      ['ألواح كونتر 18 مم', 'KNT-18', 'ألواح', 'لوح', 8, 1150, 1500],
      ['خشب زان طبيعي', 'ZAN-25', 'خشب', 'متر', 20, 480, 720],
      ['مفصلات هيدروليك', 'HNG-HY', 'إكسسوار', 'طقم', 15, 85, 160],
      ['مجاري أدراج تلسكوبية', 'SLD-TL', 'إكسسوار', 'طقم', 10, 190, 330],
      ['دهان بولي يوريثان', 'PNT-PU', 'دهان', 'جالون', 4, 620, 950],
      ['قشرة خشب طبيعي', 'VNR-WD', 'تشطيب', 'لفة', 3, 700, 1100],
      ['مسامير وغراء', 'GLU-01', 'مستهلكات', 'عبوة', 25, 40, 70]
    ];
    M.forEach(function (x, i) {
      p.materials.push({ id: 'MT-' + ('00' + (i + 1)).slice(-3), name: x[0], sku: x[1], group: x[2], unit: x[3], qty: x[4], cost: x[5], price: x[6], minQty: 2 });
    });
    var now = Date.now(), D = 86400000;
    var C = [
      ['مها عبد الرحمن', '01001112233', 'فيصل — شارع الملك'],
      ['سيد إبراهيم', '01112223344', 'الهرم — الجيزة'],
      ['أمينة صابر', '01223334455', 'العمرانية'],
      ['كريم فتحي', '01034445566', 'الدقي']
    ];
    C.forEach(function (c, i) { p.clients.push({ id: 'CL-' + ('00' + (i + 1)).slice(-3), name: c[0], phone: c[1], addr: c[2] }); });
    var P = [
      ['دولاب', 'مها عبد الرحمن', 3, 'مطفي', 'دهان', 21000, 7000, 6, 1, 'محمد النجار'],
      ['مطبخ', 'سيد إبراهيم', 4, 'لامع', 'تركيب', 48000, 15000, 14, 2, 'محمد النجار'],
      ['سرير', 'أمينة صابر', 2, 'طبيعي', 'قص', 9500, 3000, 4, 3, 'عمرو النجار'],
      ['مكتب', 'كريم فتحي', 1, 'فورمايكا', 'تصميم', 7200, 2000, 2, 0, 'غير محدد']
    ];
    P.forEach(function (x, i) {
      p.projects.push({ id: 'PJ-' + ('00' + (i + 1)).slice(-3), item: x[0], client: x[1], qty: x[2], finish: x[3], stage: x[4],
        price: x[5], deposit: x[6], lines: [], hours: 0, hourRate: p.settings.hourRate, labor: 0, tech: x[9],
        opened: new Date(now - x[8] * D).toISOString(), due: new Date(now + (p.settings.promiseDays - x[8]) * D).toISOString(),
        closed: null, note: '' });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بيانات بداية الورشة: ' + p.materials.length + ' خامة و' + P.length + ' مشاريع — عدّلها من شاشاتها' });
  }

  /* ---------- حسابات ---------- */
  function pMats(pr) { return (pr.lines || []).reduce(function (a, l) { return a + l.price * l.qty; }, 0); }
  function pMatCost(pr) { return (pr.lines || []).reduce(function (a, l) { return a + l.cost * l.qty; }, 0); }
  function pLabor(pr) { return (Number(pr.hours) || 0) * (Number(pr.hourRate) || 0); }
  function pCost(pr) { return pMatCost(pr) + pLabor(pr); }
  function pMargin(pr) { return (Number(pr.price) || 0) - pCost(pr); }
  function pDue(pr) { return Math.max(0, (Number(pr.price) || 0) - (Number(pr.deposit) || 0)); }
  function openP(p) { return p.projects.filter(function (x) { return x.stage !== 'متسلّم'; }); }
  function lateP(p) { var n = Date.now(); return openP(p).filter(function (x) { return x.due && new Date(x.due).getTime() < n; }); }
  function matQty(p, id) { var x = p.materials.filter(function (q) { return q.id === id; })[0]; return x ? x.qty : 0; }
  function lowMats(p) { return p.materials.filter(function (x) { return x.qty > 0 && x.qty <= (x.minQty || 0); }); }
  function outMats(p) { return p.materials.filter(function (x) { return x.qty <= 0; }); }
  function avgStageDays(p) {
    var done = p.projects.filter(function (x) { return x.stage === 'متسلّم' && x.closed; });
    if (!done.length) return null;
    return Math.round(done.reduce(function (a, x) { return a + (new Date(x.closed) - new Date(x.opened)) / 86400000; }, 0) / done.length * 10) / 10;
  }
  function matUsage(p) {
    var by = {};
    p.projects.forEach(function (pr) {
      (pr.lines || []).forEach(function (l) { if (!by[l.matId]) by[l.matId] = { name: l.name, qty: 0, unit: l.unit || '' }; by[l.matId].qty += l.qty; });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.qty - a.qty || a.name.localeCompare(b.name, 'ar'); });
  }
  function itemCounts(p) {
    var by = {};
    p.projects.forEach(function (x) { var k = String(x.item || '').trim() || 'غير محدد'; by[k] = (by[k] || 0) + 1; });
    return Object.keys(by).map(function (k) { return { txt: k, n: by[k] }; }).sort(function (a, b) { return b.n - a.n || a.txt.localeCompare(b.txt, 'ar'); });
  }

  function stats() {
    var p = load(), d0 = today(), m0 = d0.slice(0, 7);
    var done = p.projects.filter(function (x) { return x.stage === 'متسلّم'; });
    var mo = done.filter(function (x) { return (x.closed || '').slice(0, 7) === m0; });
    var td = done.filter(function (x) { return (x.closed || '').slice(0, 10) === d0; });
    function sum(L, f) { return L.reduce(function (a, x) { return a + f(x); }, 0); }
    return {
      projects: p.projects.length, open: openP(p).length, late: lateP(p).length,
      todayCount: td.length, todayTotal: sum(td, function (x) { return Number(x.price) || 0; }),
      monthCount: mo.length, monthTotal: sum(mo, function (x) { return Number(x.price) || 0; }),
      monthCost: sum(mo, pCost), monthLabor: sum(mo, pLabor), monthMat: sum(mo, pMats),
      booked: sum(openP(p), function (x) { return Number(x.price) || 0; }),
      deposits: sum(p.projects, function (x) { return Number(x.deposit) || 0; }),
      receivables: sum(p.projects, pDue),
      mats: p.materials.length, units: p.materials.reduce(function (a, x) { return a + x.qty; }, 0),
      stockValue: p.materials.reduce(function (a, x) { return a + x.qty * x.cost; }, 0),
      low: lowMats(p).length, out: outMats(p).length,
      avgDays: avgStageDays(p), clients: p.clients.length, settings: p.settings
    };
  }

  function rules() {
    var p = load(), out = [];
    var o = outMats(p);
    if (o.length) out.push({ t: 'خامات خلصت: ' + fmt(o.length), d: 'شغل هيتوقف (مثال: ' + o[0].name + ') — اطلبها', c: 'red', go: 'ngr-mats' });
    var l = lowMats(p);
    if (l.length) out.push({ t: 'خامات قرب تخلص: ' + fmt(l.length), d: 'آخر كمية (مثال: ' + l[0].name + ' — ' + fmt(l[0].qty) + ' ' + esc(l[0].unit) + ')', c: 'orange', go: 'ngr-mats' });
    var late = lateP(p);
    if (late.length) out.push({ t: 'مشاريع عدّت الميعاد: ' + fmt(late.length), d: 'أقدمها ' + esc(late[0].item) + ' لـ' + esc(late[0].client) + ' — اتصل بالعميل', c: 'red', go: 'ngr-board' });
    var ready = openP(p).filter(function (x) { return x.stage === 'تركيب'; });
    if (ready.length) out.push({ t: 'جاهزة للتسليم: ' + fmt(ready.length), d: 'باقي ' + money(ready.reduce(function (a, x) { return a + pDue(x); }, 0)) + ' لسه ما اتحصّلش', c: 'green', go: 'ngr-board' });
    var rec = p.projects.filter(function (x) { return x.stage === 'متسلّم' && pDue(x) > 0; });
    if (rec.length) out.push({ t: 'باقي عند العملاء: ' + money(rec.reduce(function (a, x) { return a + pDue(x); }, 0)), d: prjWord(rec.length) + ' متسلّم وفيه باقي — حصّله', c: 'orange', go: 'ngr-report' });
    var d = itemCounts(p)[0];
    if (d && d.n > 1) out.push({ t: 'أكتر شغل: ' + esc(d.txt), d: fmt(d.n) + ' مشروع — جهّز الخامات قبل ما تبدأ', c: 'orange', go: 'ngr-report' });
    if (!out.length) out.push({ t: 'الورشة مظبوطة', d: 'مفيش مشروع متأخر ولا خامة ناقصة', c: 'green', go: 'ngr-board' });
    return out;
  }

  /* ---------- مشروع جديد ---------- */
  function draft() {
    window.__ngd = window.__ngd || { item: 'دولاب', client: '', phone: '', addr: '', qty: 1, finish: 'مطفي', price: '', deposit: '', due: '', tech: '', hours: 0, note: '', lines: [] };
    return window.__ngd;
  }
  function paintLines() {
    var host = $('ngLines'); if (!host) return;
    var D = draft();
    if (!D.lines.length) host.innerHTML = '<div style="padding:14px;color:var(--muted);font-size:12.5px">مفيش خامات في المشروع — ضيف الخام من القائمة.</div>';
    else {
      host.innerHTML = D.lines.map(function (l, i) {
        return '<div style="display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--border)">' +
          '<div style="flex:1"><b style="font-size:12.5px">' + esc(l.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(l.sku) + ' · ' + money(l.price) + ' · متاح ' + fmt(l.max) + ' ' + esc(l.unit) + '</div></div>' +
          '<input class="input" data-ngq="' + i + '" value="' + l.qty + '" inputmode="numeric" style="width:58px;text-align:center;padding:6px">' +
          '<span class="mono" style="font-size:11.5px;color:var(--gold);min-width:62px;text-align:left">' + money(l.price * l.qty) + '</span>' +
          '<button class="btn sm" data-ngdel="' + i + '">شيل</button></div>';
      }).join('');
      host.querySelectorAll('[data-ngdel]').forEach(function (b) { b.onclick = function () { draft().lines.splice(Number(this.getAttribute('data-ngdel')), 1); paintLines(); paintTot(); }; });
      host.querySelectorAll('[data-ngq]').forEach(function (b) {
        b.onchange = function () {
          var i = Number(this.getAttribute('data-ngq'));
          draft().lines[i].qty = Math.max(1, Math.min(Number(this.value) || 1, draft().lines[i].max));
          paintLines(); paintTot();
        };
      });
    }
    paintTot();
  }
  function paintTot() {
    var D = draft(), p = load();
    var hv = $('ngHours') ? Number($('ngHours').value) : NaN;
    if (isFinite(hv) && hv >= 0) D.hours = hv;
    var mats = D.lines.reduce(function (a, l) { return a + l.price * l.qty; }, 0);
    var labor = (Number(D.hours) || 0) * p.settings.hourRate;
    var t = $('ngTotal'); if (t) t.textContent = money(mats + labor);
    var b = $('ngBreak'); if (b) b.textContent = 'خامات ' + money(mats) + ' · مصنعية ' + hLabel(D.hours) + ' × ' + money(p.settings.hourRate) + ' = ' + money(labor);
  }
  function addMat(matId) {
    var p = load(), x = p.materials.filter(function (q) { return q.id === matId; })[0];
    if (!x || x.qty <= 0) return;
    var D = draft(), l = D.lines.filter(function (q) { return q.matId === matId; })[0];
    if (l) { if (l.qty < x.qty) l.qty++; } else D.lines.push({ matId: x.id, sku: x.sku, name: x.name, unit: x.unit, qty: 1, price: x.price, cost: x.cost, max: x.qty });
    paintLines();
  }
  function openProject() {
    var p = load(), D = draft();
    if (!String(D.client || '').trim()) return { ok: false, msg: 'اكتب اسم العميل' };
    var price = Number(D.price) || 0;
    if (price <= 0) return { ok: false, msg: 'اكتب سعر المشروع' };
    var deposit = Number(D.deposit) || 0;
    if (deposit > price) return { ok: false, msg: 'المقدم أكبر من السعر' };
    var bad = D.lines.filter(function (l) { return matQty(p, l.matId) < l.qty; });
    if (bad.length) return { ok: false, msg: 'الخامة مش متاحة: ' + bad[0].name };
    D.lines.forEach(function (l) { var x = p.materials.filter(function (q) { return q.id === l.matId; })[0]; if (x) x.qty -= l.qty; });
    var cl = p.clients.filter(function (c) { return c.name === String(D.client).trim(); })[0];
    if (!cl) { cl = { id: uid('CL'), name: String(D.client).trim(), phone: String(D.phone || '').trim(), addr: String(D.addr || '').trim() }; p.clients.push(cl); }
    var hours = Number(D.hours) || 0;
    var dueDays = Number(D.due) || p.settings.promiseDays || 21;
    var pr = { id: uid('PJ'), item: D.item, client: cl.name, phone: cl.phone, addr: cl.addr, qty: Math.max(1, Number(D.qty) || 1), finish: D.finish,
      stage: 'تصميم', price: price, deposit: deposit, lines: D.lines.map(function (l) { return { matId: l.matId, sku: l.sku, name: l.name, unit: l.unit, qty: l.qty, price: l.price, cost: l.cost }; }),
      hours: hours, hourRate: p.settings.hourRate, labor: hours * p.settings.hourRate, tech: String(D.tech || '').trim() || 'غير محدد',
      opened: new Date().toISOString(), due: new Date(Date.now() + dueDays * 86400000).toISOString(), closed: null, note: String(D.note || '').trim() };
    p.projects.push(pr);
    p.log.push({ ts: pr.opened, txt: 'مشروع ' + pr.id + ' — ' + pr.item + ' لـ' + pr.client + ' — ' + money(pr.price) });
    save(p);
    window.__ngd = null;
    return { ok: true, project: pr };
  }
  function setStage(id, st) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return;
    pr.stage = st;
    if (st === 'متسلّم') pr.closed = new Date().toISOString();
    p.log.push({ ts: new Date().toISOString(), txt: 'مشروع ' + pr.id + ' — ' + pr.item + ' بقاله ' + st });
    save(p);
  }
  function collectDeposit(id, amount) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return;
    pr.deposit = Math.min(Number(pr.price) || 0, (Number(pr.deposit) || 0) + (Number(amount) || 0));
    p.log.push({ ts: new Date().toISOString(), txt: 'تحصيل ' + money(amount) + ' على مشروع ' + pr.id });
    save(p);
  }
  function returnMats(id) {
    var p = load(), pr = p.projects.filter(function (x) { return x.id === id; })[0];
    if (!pr) return;
    (pr.lines || []).forEach(function (l) { var x = p.materials.filter(function (q) { return q.id === l.matId; })[0]; if (x) x.qty += l.qty; });
    pr.lines = [];
    p.log.push({ ts: new Date().toISOString(), txt: 'خامات رجعت للمخزون من مشروع ' + pr.id });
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
  function stageTag(st) { return st === 'متسلّم' || st === 'تركيب' ? 'ok' : (st === 'دهان' || st === 'تجميع' ? 'warn' : ''); }

  function viewNew() {
    var p = load(), S = stats(), D = draft();
    var mats = p.materials.filter(function (x) { return x.qty > 0; });
    var cards = mats.map(function (x) {
      return '<div class="panel" data-ngmat="' + esc(x.id) + '" style="padding:10px 12px;cursor:pointer">' +
        '<div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:12.5px">' + esc(x.name) + '</b><b class="num" style="color:var(--gold);font-size:12.5px">' + money(x.price) + '</b></div>' +
        '<div style="font-size:10.5px;color:var(--dim);margin-top:3px">' + esc(x.group) + ' · بالـ' + esc(x.unit) + '</div>' +
        '<div style="margin-top:7px"><span class="tag ' + (x.qty <= (x.minQty || 0) ? 'warn' : 'ok') + '">' + fmt(x.qty) + ' ' + esc(x.unit) + ' متاح</span></div></div>';
    }).join('') || '<div style="padding:14px;color:var(--muted)">مفيش خامات متاحة — اطلب من شاشة الخامات.</div>';
    var itemOpts = ITEMS.map(function (t) { return '<option' + (D.item === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
    var finOpts = FINISH.map(function (t) { return '<option' + (D.finish === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');

    return head('الورشة — مشروع جديد', 'نوع الشغل والعميل والسعر والمقدم، والخامات بتتخصم من المخزون أول ما تفتح المشروع.',
      '<button class="btn" data-go="ngr-board">المشاريع</button><button class="btn primary" data-go="ngr-mats">الخامات</button>',
      '<span class="chip gold">' + esc(p.settings.name) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مشاريع مفتوحة', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.open ? 'gold' : '') +
      kpi('قيمة الشغل المحجوز', money(S.booked), 'مشاريع لسه ما اتسلّمتش', 'blue') +
      kpi('إيراد الشهر', money(S.monthTotal), prjWord(S.monthCount) + ' متسلّم', S.monthTotal ? 'gold' : '') +
      kpi('باقي عند العملاء', money(S.receivables), 'لسه ما اتحصّلش', S.receivables ? 'orange' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.15fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>مشروع جديد</h2><div class="spacer"></div><span class="chip">PJ</span></div>' +
      '<div style="padding:14px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<label><div class="fl">نوع الشغل</div><select class="input" id="ngItem">' + itemOpts + '</select></label>' +
      '<label><div class="fl">التشطيب</div><select class="input" id="ngFinish">' + finOpts + '</select></label>' +
      '<label><div class="fl">العميل</div><input class="input" id="ngClient" placeholder="اسم العميل" value="' + esc(D.client) + '"></label>' +
      '<label><div class="fl">تليفون العميل</div><input class="input" id="ngPhone" dir="ltr" placeholder="01…" value="' + esc(D.phone) + '"></label>' +
      '<label><div class="fl">العدد</div><input class="input" id="ngQty" inputmode="numeric" value="' + fmt(Number(D.qty) || 1) + '"></label>' +
      '<label><div class="fl">الفني</div><input class="input" id="ngTech" placeholder="اسم النجار" value="' + esc(D.tech) + '"></label>' +
      '<label><div class="fl">سعر المشروع (ج)</div><input class="input" id="ngPrice" inputmode="decimal" placeholder="21000" value="' + esc(D.price) + '"></label>' +
      '<label><div class="fl">المقدم (ج)</div><input class="input" id="ngDeposit" inputmode="decimal" placeholder="7000" value="' + esc(D.deposit) + '"></label>' +
      '<label><div class="fl">ساعات المصنعية</div><input class="input" id="ngHours" inputmode="decimal" value="' + fmt(Number(D.hours) || 0) + '"></label>' +
      '<label><div class="fl">التسليم بعد كام يوم</div><input class="input" id="ngDue" inputmode="numeric" value="' + esc(D.due) + '" placeholder="21"></label>' +
      '<label style="grid-column:1/3"><div class="fl">العنوان</div><input class="input" id="ngAddr" placeholder="فيصل — شارع الملك" value="' + esc(D.addr) + '"></label>' +
      '<label style="grid-column:1/3"><div class="fl">ملاحظات المقاس (اختياري)</div><input class="input" id="ngNote" placeholder="240 سم × 200 سم — 3 أبواب" value="' + esc(D.note) + '"></label>' +
      '</div>' +
      '<div class="panel-head" style="margin:12px -14px 0;padding:10px 14px;border-top:1px solid var(--line)"><h2 style="font-size:12px">الخامات</h2><div class="spacer"></div><span class="chip">' + fmt(D.lines.length) + ' بند</span></div>' +
      '<div id="ngLines" style="margin:0 -14px"></div>' +
      '<div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center"><div id="ngBreak" style="font-size:11px;color:var(--dim)">خامات 0 ج · مصنعية 0</div><b class="num" id="ngTotal" style="font-size:20px;color:var(--gold)">0 ج</b></div>' +
      '<button class="btn primary" id="ngOpen" style="margin-top:10px">افتح مشروع</button>' +
      '<div id="ngMsg" style="font-size:11.5px;color:var(--muted);margin-top:8px;min-height:16px"></div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>الخامات</h2><div class="spacer"></div><span class="chip">' + fmt(mats.length) + ' خامة</span></div>' +
      '<div style="padding:12px;display:grid;grid-template-columns:repeat(2,1fr);gap:10px;max-height:560px;overflow:auto">' + cards + '</div></div></div>';
  }

  function projectCard(pr) {
    var late = pr.due && new Date(pr.due).getTime() < Date.now() && pr.stage !== 'متسلّم';
    var idx = STAGES.indexOf(pr.stage);
    var next = idx > -1 && idx < STAGES.length - 1 ? STAGES[idx + 1] : null;
    return '<div class="panel" style="padding:12px 14px;border-color:' + (late ? 'rgba(239,68,68,.45)' : 'var(--line)') + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">' +
      '<div><b style="font-size:13px">' + esc(pr.item) + (Number(pr.qty) > 1 ? ' × ' + fmt(pr.qty) : '') + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(pr.client) + (pr.phone ? ' · ' + esc(pr.phone) : '') + '</div></div>' +
      '<span class="tag ' + stageTag(pr.stage) + '">' + esc(pr.stage) + '</span></div>' +
      (pr.note ? '<div style="font-size:11px;color:var(--muted);margin-top:6px">' + esc(pr.note) + '</div>' : '') +
      '<div style="font-size:10.5px;color:var(--dim);margin-top:6px">' + esc(pr.finish) + ' · فتح ' + esc(arD(pr.opened)) + ' · تسليم ' + esc(arD(pr.due)) + '</div>' +
      (late ? '<div style="font-size:10.5px;color:var(--red);margin-top:4px">عدّى ميعاد التسليم — اتصل بالعميل</div>' : '') +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:8px;font-size:10.5px;color:var(--dim)"><span>مدفوع ' + money(pr.deposit) + '</span><span>باقي ' + money(pDue(pr)) + '</span></div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px"><span style="font-size:10.5px;color:var(--dim)">' + pLabel((pr.lines || []).length) + ' خام + مصنعية ' + hLabel(Number(pr.hours) || 0) + '</span><b class="num" style="color:var(--gold);font-size:13px">' + money(pr.price) + '</b></div>' +
      '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap">' +
      (next ? '<button class="btn sm primary" data-ngst="' + esc(pr.id) + '|' + esc(next) + '">' + (next === 'متسلّم' ? 'تسليم وتحصيل' : 'التالي: ' + esc(next)) + '</button>' : '') +
      (pr.stage !== 'متسلّم' && pDue(pr) > 0 ? '<button class="btn sm" data-ngdep="' + esc(pr.id) + '">تحصيل</button>' : '') +
      (pr.stage !== 'متسلّم' && (pr.lines || []).length ? '<button class="btn sm" data-ngret="' + esc(pr.id) + '">أرجع الخامات</button>' : '') +
      '</div></div>';
  }

  function viewBoard() {
    var p = load(), S = stats();
    var cols = STAGES.slice(0, 5).map(function (st) {
      var list = p.projects.filter(function (x) { return x.stage === st; }).sort(function (a, b) { return new Date(a.opened) - new Date(b.opened) || String(a.id).localeCompare(String(b.id)); });
      return '<div><div class="panel-head" style="padding:0 0 8px"><h2 style="font-size:12.5px">' + esc(st) + '</h2><div class="spacer"></div><span class="chip">' + fmt(list.length) + '</span></div>' +
        '<div style="display:grid;gap:10px">' + (list.map(projectCard).join('') || '<div class="panel" style="padding:14px;color:var(--muted);font-size:12px">مفيش مشاريع هنا.</div>') + '</div></div>';
    }).join('');
    var done = p.projects.filter(function (x) { return x.stage === 'متسلّم'; }).sort(function (a, b) { return new Date(b.closed) - new Date(a.closed); }).slice(0, 5);
    var doneRows = done.map(function (x) {
      return '<tr><td><b>' + esc(x.item) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(x.client) + '</div></td>' +
        '<td class="num">' + money(x.price) + '</td><td class="num">' + money(pCost(x)) + '</td>' +
        '<td class="num" style="color:' + (pMargin(x) >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(pMargin(x)) + '</td>' +
        '<td>' + esc(arD(x.closed)) + '</td></tr>';
    }).join('') || '<tr><td colspan="5" style="padding:16px;color:var(--muted)">مفيش مشاريع متسلّمة لسه.</td></tr>';
    return head('المشاريع', 'كل مشروع بمرحلته: تصميم ← قص ← تجميع ← دهان ← تركيب ← تسليم. اللي عدّى ميعاده بيحمرّ.',
      '<button class="btn" data-go="ngr">مشروع جديد</button><button class="btn" data-go="ngr-report">التقارير</button>',
      '<span class="chip gold">' + fmt(S.open) + ' مفتوح</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مفتوحة', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.late ? 'red' : 'green') +
      kpi('قيمة الشغل المحجوز', money(S.booked), 'مشاريع لسه ما اتسلّمتش', 'blue') +
      kpi('متسلّم الشهر', prjWord(S.monthCount), money(S.monthTotal), S.monthCount ? 'gold' : '') +
      kpi('متوسط مدة المشروع', S.avgDays == null ? '—' : dLabel(S.avgDays), S.avgDays == null ? 'محتاج مشروع متسلّم' : 'من الفتح للتسليم', 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin-top:16px;align-items:start">' + cols + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>آخر المتسلّم</h2><div class="spacer"></div><span class="chip">' + fmt(S.monthCount) + ' الشهر</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المشروع</th><th>السعر</th><th>التكلفة</th><th>المكسب</th><th>التسليم</th></tr></thead><tbody>' + doneRows + '</tbody></table></div></div>';
  }

  function viewMats() {
    var p = load(), S = stats(), tab = window.__ngTab || 'all';
    var rows = p.materials.slice();
    if (tab === 'low') rows = rows.filter(function (x) { return x.qty > 0 && x.qty <= (x.minQty || 0); });
    if (tab === 'out') rows = rows.filter(function (x) { return x.qty <= 0; });
    rows.sort(function (a, b) { return a.qty - b.qty || a.name.localeCompare(b.name, 'ar'); });
    var body = rows.map(function (x) {
      return '<tr><td><b>' + esc(x.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(x.sku) + '</div></td>' +
        '<td>' + esc(x.group) + '</td><td>' + esc(x.unit) + '</td>' +
        '<td class="num" style="color:' + (x.qty <= 0 ? 'var(--red)' : (x.qty <= (x.minQty || 0) ? 'var(--orange)' : 'inherit')) + '">' + fmt(x.qty) + '</td>' +
        '<td class="num">' + money(x.cost) + '</td><td class="num">' + money(x.price) + '</td><td class="num">' + money(x.qty * x.cost) + '</td>' +
        '<td><button class="btn sm" data-ngedit="' + esc(x.id) + '">عدّل</button></td></tr>';
    }).join('') || '<tr><td colspan="8" style="padding:16px;color:var(--muted)">مفيش صفوف في التصنيف ده.</td></tr>';
    var chips = [['all', 'الكل'], ['low', 'قرب تخلص'], ['out', 'خلص']]
      .map(function (c) { return '<button class="btn sm' + (tab === c[0] ? ' primary' : '') + '" data-ngtab="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join(' ');
    return head('الخامات والمخزون', 'ألواح وخشب وإكسسوار ودهان — كل خامة بوحدتها وتكلفتها وسعرها.',
      '<button class="btn" data-go="ngr-board">المشاريع</button>', '<span class="chip gold">' + fmt(S.units) + ' وحدة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('قيمة المخزون', money(S.stockValue), fmt(S.mats) + ' خامة', 'blue') +
      kpi('قرب تخلص', fmt(S.low), 'عند حد الطلب', S.low ? 'orange' : 'green') +
      kpi('خلص', fmt(S.out), 'بيوقف شغل', S.out ? 'red' : 'green') +
      kpi('إيراد الشهر', money(S.monthTotal), prjWord(S.monthCount), 'gold') + '</div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>الخامات</h2><div class="spacer"></div>' + chips + '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الخامة</th><th>المجموعة</th><th>الوحدة</th><th>العدد</th><th>التكلفة</th><th>البيع</th><th>قيمة المخزون</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>أضف خامة</h2><div class="spacer"></div><span class="chip">بتتضاف للمخزون</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1.4fr 1fr .7fr .6fr .8fr .8fr .8fr;gap:10px;align-items:end">' +
      '<label><div class="fl">اسم الخامة</div><input class="input" id="ngMName" placeholder="ألواح MDF 18 مم"></label>' +
      '<label><div class="fl">المجموعة</div><select class="input" id="ngMGroup"><option>ألواح</option><option>خشب</option><option>إكسسوار</option><option>دهان</option><option>تشطيب</option><option>مستهلكات</option></select></label>' +
      '<label><div class="fl">الوحدة</div><input class="input" id="ngMUnit" placeholder="لوح"></label>' +
      '<label><div class="fl">العدد</div><input class="input" id="ngMQty" inputmode="numeric" placeholder="10"></label>' +
      '<label><div class="fl">التكلفة</div><input class="input" id="ngMCost" inputmode="decimal" placeholder="950"></label>' +
      '<label><div class="fl">البيع</div><input class="input" id="ngMPrice" inputmode="decimal" placeholder="1250"></label>' +
      '<button class="btn primary" id="ngMAdd">أضف</button></div></div>';
  }

  function viewReport() {
    var p = load(), S = stats();
    var usage = matUsage(p).slice(0, 6), maxQ = usage.length ? usage[0].qty : 1;
    var bars = usage.map(function (u) {
      return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>' + esc(u.name) + '</span><span class="mono">' + fmt(u.qty) + ' ' + esc(u.unit) + '</span></div>' +
        '<div style="height:8px;background:rgba(255,255,255,.06);border-radius:6px;margin-top:5px"><div style="height:8px;width:' + Math.round(u.qty / maxQ * 100) + '%;background:linear-gradient(90deg,#d8b778,#f0d9a8);border-radius:6px"></div></div></div>';
    }).join('') || '<div style="padding:14px;color:var(--muted);font-size:12.5px">لسه مفيش مشاريع تحسب منها.</div>';
    var items = itemCounts(p);
    var itemRows = items.map(function (d) { return '<tr><td>' + esc(d.txt) + '</td><td class="num">' + fmt(d.n) + '</td></tr>'; }).join('')
      || '<tr><td colspan="2" style="padding:16px;color:var(--muted)">مفيش مشاريع مسجلة.</td></tr>';
    var stages = STAGES.slice(0, 5).map(function (st) {
      var L = p.projects.filter(function (x) { return x.stage === st; });
      return '<tr><td><span class="tag ' + stageTag(st) + '">' + esc(st) + '</span></td><td class="num">' + fmt(L.length) + '</td><td class="num">' + money(L.reduce(function (a, x) { return a + (Number(x.price) || 0); }, 0)) + '</td></tr>';
    }).join('');
    var laborShare = S.monthTotal ? Math.round(S.monthLabor / S.monthTotal * 100) : 0;
    return head('تقارير الورشة', 'إيراد، خامات، مصنعية، مكسب كل مشروع، وباقي العملاء — كله من مشاريعك.',
      '<button class="btn" data-go="ngr-board">المشاريع</button>', '<span class="chip">' + prjWord(S.monthCount) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('إيراد الشهر', money(S.monthTotal), prjWord(S.monthCount) + ' متسلّم', 'gold') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'هامش ' + (S.monthTotal ? Math.round((S.monthTotal - S.monthCost) / S.monthTotal * 100) : 0) + '%', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('خامات الشهر', money(S.monthMat), 'مصنعية ' + money(S.monthLabor) + ' (' + laborShare + '%)', 'blue') +
      kpi('باقي عند العملاء', money(S.receivables), 'من كل المشاريع', S.receivables ? 'orange' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أكتر الخامات استهلاكًا</h2><div class="spacer"></div><span class="chip">من المشاريع</span></div><div style="padding:14px">' + bars + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h2>حالة المشاريع</h2><div class="spacer"></div><span class="chip gold">مرحلة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المرحلة</th><th>عدد</th><th>قيمة</th></tr></thead><tbody>' + stages + '</tbody></table></div></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أكتر الشغل اللي بيجيلك</h2><div class="spacer"></div><span class="chip">' + fmt(items.length) + ' نوع</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>نوع الشغل</th><th>عدد المشاريع</th></tr></thead><tbody>' + itemRows + '</tbody></table></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>المعادلة</h2><div class="spacer"></div><span class="chip gold">الشهر</span></div>' +
      '<div style="padding:14px;font-size:12.5px;color:var(--muted);line-height:2">خامات ' + money(S.monthMat) + ' + مصنعية ' + money(S.monthLabor) + ' = تكلفة ' + money(S.monthCost) +
      '<br>الإيراد ' + money(S.monthTotal) + ' − التكلفة ' + money(S.monthCost) + ' = المكسب ' + money(S.monthTotal - S.monthCost) +
      '<br>المقدمات اللي اتقبضت: ' + money(S.deposits) + ' · الباقي عند العملاء: ' + money(S.receivables) + '</div></div></div>';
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
      { id: 'ngr', t: 'مشروع جديد', d: 'نوع الشغل، العميل، السعر، المقدم', ic: '📐', st: [[fmt(S.open), 'مفتوح'], [fmt(S.clients), 'عميل']] },
      { id: 'ngr-board', t: 'المشاريع', d: 'من التصميم لحد التسليم والتحصيل', ic: '🪚', st: [[fmt(S.late), 'متأخر'], [money(S.booked), 'محجوز']] },
      { id: 'ngr-mats', t: 'الخامات والمخزون', d: 'ألواح وخشب وإكسسوار ودهان', ic: '🪵', st: [[fmt(S.units), 'وحدة'], [money(S.stockValue), 'قيمة المخزون']] },
      { id: 'ngr-report', t: 'التقارير', d: 'إيراد وخامات ومصنعية ومكسب', ic: '📊', st: [[money(S.monthTotal), 'الشهر'], [money(S.receivables), 'باقي']] }
    ];
    var mods = cards.map(function (m, i) {
      return '<div class="mod" data-go="' + m.id + '"><div class="top"><div class="ico"><span style="font-size:18px">' + m.ic + '</span></div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">NG-' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + m.st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(p.settings.name) + '</span><span class="go">فتح ←</span></div></div>';
    }).join('');
    return head('نظرة عامة — الورشة', [p.settings.name, p.settings.addr, (window.QAr ? window.QAr.date(new Date()) : '')].filter(function(x){return String(x||'').trim()}).map(esc).join(' · '),
      '<button class="btn" data-go="ngr-board">المشاريع</button><button class="btn primary" data-go="ngr">مشروع جديد</button>',
      '<span class="chip gold">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مشاريع مفتوحة', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.late ? 'red' : 'green') +
      kpi('قيمة الشغل المحجوز', money(S.booked), 'لسه ما اتسلّمتش', 'blue') +
      kpi('إيراد الشهر', money(S.monthTotal), prjWord(S.monthCount), 'gold') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'بعد الخامات والمصنعية', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('باقي عند العملاء', money(S.receivables), 'مقدمات اتقبضت ' + money(S.deposits), S.receivables ? 'orange' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px">' +
      '<div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' + fmt(R.length) + ' تنبيه</span></div>' + alerts + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>حالة المشاريع</h2><div class="spacer"></div><span class="chip gold">مرحلة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المرحلة</th><th>عدد</th><th>قيمة</th></tr></thead><tbody>' +
      STAGES.slice(0, 5).map(function (st) {
        var L = p.projects.filter(function (x) { return x.stage === st; });
        return '<tr><td><span class="tag ' + stageTag(st) + '">' + esc(st) + '</span></td><td class="num">' + fmt(L.length) + '</td><td class="num">' + money(L.reduce(function (a, x) { return a + (Number(x.price) || 0); }, 0)) + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات الورشة</h2><div class="spacer"></div><span class="chip gold">' + fmt(cards.length) + ' وحدة</span></div>' +
      '<div style="padding:14px" class="mods-grid">' + mods + '</div></div>';
  }

  /* ---------- الربط ---------- */
  function bind() {
    document.querySelectorAll('[data-ngmat]').forEach(function (b) { b.onclick = function () { addMat(this.getAttribute('data-ngmat')); }; });
    document.querySelectorAll('[data-ngst]').forEach(function (b) {
      b.onclick = function () {
        var a = this.getAttribute('data-ngst').split('|'), p = load();
        var pr = p.projects.filter(function (x) { return x.id === a[0]; })[0];
        if (a[1] === 'متسلّم' && !this.getAttribute('data-armed')) {
          this.setAttribute('data-armed', '1');
          this.className = 'btn sm primary';
          this.textContent = 'تأكيد التسليم · باقي ' + money(pr ? pDue(pr) : 0);
          return;
        }
        setStage(a[0], a[1]);
        window.__qarar2.go('ngr-board');
      };
    });
    document.querySelectorAll('[data-ngdep]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-ngdep'), p = load();
        var pr = p.projects.filter(function (x) { return x.id === id; })[0];
        if (!pr) return;
        var v = prompt('تحصيل كام من ' + pr.client + '؟ (الباقي ' + Math.round(pDue(pr)) + ' ج)', Math.round(pDue(pr)));
        if (v == null) return;
        collectDeposit(id, Number(v) || 0);
        window.__qarar2.go('ngr-board');
      };
    });
    document.querySelectorAll('[data-ngret]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('ترجّع الخامات للمخزون وتشيلها من المشروع؟')) return;
        returnMats(this.getAttribute('data-ngret'));
        window.__qarar2.go('ngr-board');
      };
    });
    document.querySelectorAll('[data-ngtab]').forEach(function (b) { b.onclick = function () { window.__ngTab = this.getAttribute('data-ngtab'); window.__qarar2.go('ngr-mats'); }; });
    document.querySelectorAll('[data-ngedit]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-ngedit'), p = load();
        var x = p.materials.filter(function (q) { return q.id === id; })[0];
        if (!x) return;
        var q = prompt('عدد ' + x.name + ' في المخزون (' + x.unit + ')', x.qty);
        if (q == null) return;
        x.qty = Math.max(0, Number(q) || 0);
        save(p); window.__qarar2.go('ngr-mats');
      };
    });
    paintLines();
    var H = $('ngHours');
    if (H) H.onchange = function () { draft().hours = Math.max(0, Number(this.value) || 0); paintTot(); };
    var O = $('ngOpen');
    if (O) O.onclick = function () {
      var D = draft();
      D.item = ($('ngItem') || {}).value || D.item; D.finish = ($('ngFinish') || {}).value || D.finish;
      D.client = ($('ngClient') || {}).value || ''; D.phone = ($('ngPhone') || {}).value || '';
      D.addr = ($('ngAddr') || {}).value || ''; D.tech = ($('ngTech') || {}).value || '';
      D.price = ($('ngPrice') || {}).value || ''; D.deposit = ($('ngDeposit') || {}).value || '';
      D.qty = Number(($('ngQty') || {}).value) || 1; D.due = ($('ngDue') || {}).value || '';
      D.hours = Number(($('ngHours') || {}).value) || 0; D.note = ($('ngNote') || {}).value || '';
      var r = openProject(), m = $('ngMsg');
      if (!r.ok) { if (m) m.textContent = r.msg; return; }
      window.__qarar2.go('ngr-board');
    };
    var A = $('ngMAdd');
    if (A) A.onclick = function () {
      var p = load(), nm = ($('ngMName').value || '').trim();
      if (!nm) { $('ngMName').focus(); return; }
      p.materials.push({ id: uid('MT'), name: nm, sku: '—', group: ($('ngMGroup') || {}).value || 'ألواح', unit: ($('ngMUnit').value || 'وحدة').trim(),
        qty: Math.max(0, Number($('ngMQty').value) || 0), cost: Number($('ngMCost').value) || 0, price: Number($('ngMPrice').value) || 0, minQty: 2 });
      save(p); window.__qarar2.go('ngr-mats');
    };
  }

  window.QCarpentry = { render: function (r) { return r === 'board' ? viewBoard() : r === 'mats' ? viewMats() : r === 'report' ? viewReport() : viewNew(); },
    bind: bind, stats: stats, rules: rules, load: load, save: save, viewHub: viewHub, openProject: openProject, setStage: setStage, draft: draft, addMat: addMat };
})();
