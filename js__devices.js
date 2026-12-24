/* QARAR 2 — صيانة أجهزة: تذاكر إصلاح بنوع الجهاز والماركة والشاسيه، ورشة أو زيارة منزلية،
   قطع غيار بالموديل، ضمان إصلاح 90 يوم، وتقارير. كل رقم محسوب من تذاكرك ومخزونك. */
(function () {
  var KEY = 'devices';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  /* الحالات الفرعية (8) + تجميعها في 3 أعمدة عرض */
  var SUB = ['جديد', 'مستني موافقة', 'مستني قطعة', 'مستني رد العميل', 'بيتجرب', 'جاهز للتسليم', 'مايتصلحش', 'مسلّم'];
  var BUCKET = { 'جديد': 'جديد', 'مستني موافقة': 'شغال', 'مستني قطعة': 'شغال', 'مستني رد العميل': 'شغال', 'بيتجرب': 'شغال', 'جاهز للتسليم': 'جاهز', 'مايتصلحش': 'مغلق', 'مسلّم': 'مغلق' };
  var COLS = ['جديد', 'شغال', 'جاهز'];
  function isClosed(st) { return BUCKET[st] === 'مغلق'; }
  var CONDS = ['ممتاز', 'جيد', 'خدوش', 'مكسور'];
  var POWER = ['بيشتغل', 'بيشتغل بعطل', 'مش بيشتغل'];
  var ACCS = ['شاحن', 'ريموت', 'كابل', 'بطارية', 'فلتر', 'حقيبة', 'كرتونة'];
  var TYPES = ['غسالة', 'ثلاجة', 'تكييف', 'تلفزيون', 'ميكروويف', 'بوتاجاز', 'سخان', 'ديب فريزر', 'غسالة أطباق'];
  function ar(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function pieces(n) { n = Number(n) || 0; if (n === 1) return 'قطعة'; if (n === 2) return 'قطعتين'; if (n > 2 && n <= 10) return 'قطع'; return 'قطعة'; }
  function pLabel(n) { n = Number(n) || 0; return n === 2 ? 'قطعتين' : fmt(n) + ' ' + pieces(n); }
  function hrs(n) { n = Number(n) || 0; if (n === 1) return 'ساعة'; if (n === 2) return 'ساعتين'; if (n > 2 && n <= 10) return 'ساعات'; return 'ساعة'; }
  function hLabel(n) { n = Number(n) || 0; return n === 2 ? 'ساعتين' : fmt(n) + ' ' + hrs(n); }
  function tWord(n) { n = Number(n) || 0; if (n === 1) return 'تذكرة واحدة'; if (n === 2) return 'تذكرتين'; return fmt(n) + (n >= 3 && n <= 10 ? ' تذاكر' : ' تذكرة'); }

  function blank() {
    return { settings: { name: 'مركز صيانة أجهزة', phone: '', addr: '', rate: 120, visitFee: 150, inspectionFee: 100, storageFeeDay: 20, warrantyScope: 'الضمان على العطل اللي اتصلح والقطعة اللي اتركبت بس — مش على كسر أو سوء استخدام أو عطل جديد.', lowQty: 1, promiseHours: 72, warrantyDays: 90 }, seeded: false,
      devices: [], parts: [], tickets: [], log: [] };
  }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.devices = p.devices || []; p.parts = p.parts || []; p.tickets = p.tickets || []; p.log = p.log || [];
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    var P = [
      ['تايمر غسالة سامسونج', 'TMR-SM7', 'غسالة', 'سامسونج', 'أصلي', 2, 320, 620],
      ['سير غسالة سامسونج', 'BLT-SM7', 'غسالة', 'سامسونج', 'بديل', 4, 90, 220],
      ['مضخة طرد غسالة توشيبا', 'PMP-TS6', 'غسالة', 'توشيبا', 'بديل', 2, 260, 520],
      ['ترموستات ثلاجة توشيبا', 'TRM-TS3', 'ثلاجة', 'توشيبا', 'أصلي', 3, 210, 450],
      ['كومبريسور ثلاجة إل جي', 'CMP-LG4', 'ثلاجة', 'إل جي', 'أصلي', 1, 1750, 2600],
      ['كابستور تكييف كاريير', 'CAP-CR2', 'تكييف', 'كاريير', 'بديل', 5, 120, 300],
      ['ريموت تكييف كاريير', 'RMT-CR1', 'تكييف', 'كاريير', 'بديل', 6, 70, 200],
      ['باور تلفزيون إل جي 43', 'PWR-LG43', 'تلفزيون', 'إل جي', 'أصلي', 2, 480, 900],
      ['لمبة بروجيكتور تلفزيون سوني', 'LMP-SN1', 'تلفزيون', 'سوني', 'أصلي', 1, 900, 1500],
      ['مغناطيس ميكروويف شارب', 'MAG-SH1', 'ميكروويف', 'شارب', 'بديل', 3, 140, 340]
    ];
    P.forEach(function (x, i) {
      p.parts.push({ id: 'PT-' + ('00' + (i + 1)).slice(-3), name: x[0], sku: x[1], type: x[2], brand: x[3], grade: x[4], qty: x[5], cost: x[6], price: x[7], minQty: 1 });
    });
    var now = Date.now(), H = 3600000;
    var T = [
      ['غسالة', 'سامسونج', 'SM-7742-118', 'سعاد محمود', '01001112233', 'شارع العشرين — فيصل', 'بتنقط مياه من تحت', 'ورشة', 'شغال', 6, 'حسن عبد الله'],
      ['ثلاجة', 'توشيبا', 'TS-3390-204', 'أحمد فتحي', '01112223344', 'الدقي — الجيزة', 'مش بتبرد الكابينة السفلية', 'زيارة منزلية', 'شغال', 14, 'كريم صابر'],
      ['تكييف', 'كاريير', 'CR-5521-871', 'هالة فؤاد', '01223334455', 'الهرم — فيصل', 'بيرعش وما بيبردش', 'زيارة منزلية', 'مستنية', 3, 'غير محدد'],
      ['تلفزيون', 'إل جي', 'LG-4312-905', 'طارق سمير', '01034445566', 'فيصل — محطة حسن محمد', 'الشاشة بتنور وتطفي', 'ورشة', 'جاهزة', 22, 'حسن عبد الله'],
      ['ميكروويف', 'شارب', 'SH-2201-330', 'منى رشاد', '01045556677', 'العمرانية — الجيزة', 'مش بيسخّن', 'ورشة', 'مستنية', 1, 'غير محدد']
    ];
    T.forEach(function (t, i) {
      var dev = { id: 'DV-' + ('00' + (i + 1)).slice(-3), type: t[0], brand: t[1], serial: t[2], customer: t[3], phone: t[4], address: t[5] };
      p.devices.push(dev);
      var visit = t[7] === 'زيارة منزلية' ? p.settings.visitFee : 0;
      p.tickets.push({ id: 'TK-' + ('00' + (i + 1)).slice(-3), deviceId: dev.id, type: dev.type, brand: dev.brand, serial: dev.serial,
        customer: dev.customer, phone: dev.phone, address: dev.address, service: t[7],
        defect: t[6], complaint: t[6], cond: 'جيد', power: 'بيشتغل بعطل', powerNote: '', acc: [], photo: '', tech: t[10], status: ({ 'شغال': 'بيتجرب', 'مستنية': 'جديد', 'جاهزة': 'جاهز للتسليم' })[t[8]] || 'جديد', note: '', lines: [], hours: 1, rate: p.settings.rate, labor: p.settings.rate, visitFee: visit,
        opened: new Date(now - t[9] * H).toISOString(), promised: new Date(now + (p.settings.promiseHours - t[9]) * H).toISOString(),
        paid: 0, closed: null, warrantyTo: null });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بيانات بداية المركز: ' + p.parts.length + ' قطعة غيار و' + T.length + ' تذاكر — عدّلها من شاشاتها' });
  }

  /* ---------- حسابات ---------- */
  function tParts(t) { return (t.lines || []).reduce(function (a, l) { return a + l.price * l.qty; }, 0); }
  function tCost(t) { return (t.lines || []).reduce(function (a, l) { return a + l.cost * l.qty; }, 0); }
  function tVisit(t) { return Number(t.visitFee) || 0; }
  function tTotal(t) { return tParts(t) + (Number(t.labor) || 0) + tVisit(t); }
  function tFees(t) { return (Number(t.inspectionFee) || 0) + tVisit(t); }
  function tCharge(t) { if (t.warranty) return 0; return t.refused ? tFees(t) : tTotal(t); }
  function openT(p) { return p.tickets.filter(function (t) { return !isClosed(t.status); }); }
  /* القطع: محجوز مقابل متاح */
  function reservedOf(p, partId) {
    var n = 0;
    p.tickets.forEach(function (t) {
      if (isClosed(t.status)) return;
      (t.lines || []).forEach(function (l) { if (l.partId === partId && l.reserved) n += l.qty; });
    });
    return n;
  }
  function availOf(p, partId) { var x = p.parts.filter(function (q) { return q.id === partId; })[0]; return x ? Math.max(0, x.qty - reservedOf(p, partId)) : 0; }
  function reservedValue(p) { return p.parts.reduce(function (a, x) { return a + reservedOf(p, x.id) * x.cost; }, 0); }
  function lateT(p) { var n = Date.now(); return openT(p).filter(function (t) { return t.promised && new Date(t.promised).getTime() < n; }); }
  function partQty(p, id) { var x = p.parts.filter(function (q) { return q.id === id; })[0]; return x ? x.qty : 0; }
  function lowParts(p) { return p.parts.filter(function (x) { return x.qty > 0 && x.qty <= (x.minQty || 0); }); }
  function outParts(p) { return p.parts.filter(function (x) { return x.qty <= 0; }); }
  function activeWarranties(p) {
    var now = Date.now();
    return p.tickets.filter(function (t) { return t.warrantyTo && new Date(t.warrantyTo).getTime() > now; })
      .sort(function (a, b) { return new Date(a.warrantyTo) - new Date(b.warrantyTo); });
  }
  function defectCounts(p) {
    var by = {};
    p.tickets.forEach(function (t) { var k = String(t.defect || '').trim(); if (!k) return; by[k] = (by[k] || 0) + 1; });
    return Object.keys(by).map(function (k) { return { txt: k, n: by[k] }; }).sort(function (a, b) { return b.n - a.n || a.txt.localeCompare(b.txt, 'ar'); });
  }
  function typeCounts(p) {
    var by = {};
    p.tickets.forEach(function (t) { var k = String(t.type || '').trim() || 'غير محدد'; by[k] = (by[k] || 0) + 1; });
    return Object.keys(by).map(function (k) { return { txt: k, n: by[k] }; }).sort(function (a, b) { return b.n - a.n || a.txt.localeCompare(b.txt, 'ar'); });
  }
  function partUsage(p) {
    var by = {};
    p.tickets.forEach(function (t) {
      if (t.status !== 'مسلّم') return;
      (t.lines || []).forEach(function (l) { if (!by[l.partId]) by[l.partId] = { name: l.name, qty: 0 }; by[l.partId].qty += l.qty; });
    });
    return Object.keys(by).map(function (k) { return by[k]; }).sort(function (a, b) { return b.qty - a.qty || a.name.localeCompare(b.name, 'ar'); });
  }
  function avgRepair(p) {
    var done = p.tickets.filter(function (t) { return t.status === 'متسلّمة' && t.closed; });
    if (!done.length) return null;
    return Math.round(done.reduce(function (a, t) { return a + (new Date(t.closed) - new Date(t.opened)) / 3600000; }, 0) / done.length * 10) / 10;
  }
  function visitShare(p) {
    if (!p.tickets.length) return null;
    return Math.round(p.tickets.filter(function (t) { return t.service === 'زيارة منزلية'; }).length / p.tickets.length * 1000) / 10;
  }

  function stats() {
    var p = load(), d0 = today(), m0 = d0.slice(0, 7);
    var done = p.tickets.filter(function (t) { return t.status === 'متسلّمة'; });
    var td = done.filter(function (t) { return (t.closed || '').slice(0, 10) === d0; });
    var mo = done.filter(function (t) { return (t.closed || '').slice(0, 7) === m0; });
    function sum(L, f) { return L.reduce(function (a, t) { return a + f(t); }, 0); }
    return {
      tickets: p.tickets.length, open: openT(p).length, late: lateT(p).length,
      todayCount: td.length, todayTotal: sum(td, tTotal), todayCost: sum(td, tCost),
      monthCount: mo.length, monthTotal: sum(mo, tTotal), monthCost: sum(mo, tCost),
      monthLabor: sum(mo, function (t) { return Number(t.labor) || 0; }),
      monthVisit: sum(mo, tVisit),
      parts: p.parts.length, units: p.parts.reduce(function (a, x) { return a + x.qty; }, 0),
      stockValue: p.parts.reduce(function (a, x) { return a + x.qty * x.cost; }, 0),
      low: lowParts(p).length, out: outParts(p).length,
      wip: openT(p).reduce(function (a, t) { return a + tTotal(t); }, 0),
      devices: p.devices.length, warranties: activeWarranties(p).length, avgRepair: avgRepair(p),
      visitShare: visitShare(p), settings: p.settings
    };
  }

  function rules() {
    var p = load(), out = [];
    var o = outParts(p);
    if (o.length) out.push({ t: 'قطع خلصت: ' + fmt(o.length), d: 'إصلاح هيتأخر (مثال: ' + o[0].name + ') — اطلبها أو ابلّغ العميل', c: 'red', go: 'dv-parts' });
    var l = lowParts(p);
    if (l.length) out.push({ t: 'قطع قرب تخلص: ' + fmt(l.length), d: 'آخر قطعة (مثال: ' + l[0].name + ' — ' + fmt(l[0].qty) + ' متبقي)', c: 'orange', go: 'dv-parts' });
    var late = lateT(p);
    if (late.length) out.push({ t: 'تذاكر عدّت الميعاد: ' + fmt(late.length), d: 'أقدمها ' + esc(late[0].type) + ' ' + esc(late[0].brand) + ' (' + esc(late[0].customer) + ') — اتصل بالعميل', c: 'red', go: 'dv-board' });
    var ready = openT(p).filter(function (t) { return t.status === 'جاهز للتسليم'; });
    if (ready.length) out.push({ t: 'جاهزة للتسليم: ' + fmt(ready.length), d: 'قيمتها ' + money(ready.reduce(function (a, t) { return a + tTotal(t); }, 0)) + ' — سلّم وحصّل', c: 'green', go: 'dv-board' });
    var home = openT(p).filter(function (t) { return t.service === 'زيارة منزلية' && t.status === 'مستنية'; });
    if (home.length) out.push({ t: 'زيارات منزلية مستنية: ' + fmt(home.length), d: 'ميعادها بيعدّي — رتّب فني (مثال: ' + esc(home[0].type) + ' عند ' + esc(home[0].customer) + ')', c: 'orange', go: 'dv-board' });
    var w = activeWarranties(p);
    if (w.length) out.push({ t: 'ضمانات نشطة: ' + fmt(w.length), d: 'أقربها بينتهي ' + esc(arD(w[0].warrantyTo)) + ' — ' + esc(w[0].type) + ' ' + esc(w[0].brand), c: 'green', go: 'dv-report' });
    var d = defectCounts(p)[0];
    if (d && d.n > 1) out.push({ t: 'أكتر عطل: ' + esc(d.txt), d: fmt(d.n) + ' جهاز بنفس العطل — جهّز القطعة قبل ما تيجي', c: 'orange', go: 'dv-report' });
    if (!out.length) out.push({ t: 'المركز مظبوط', d: 'مفيش تذكرة متأخرة ولا قطعة ناقصة', c: 'green', go: 'dv-board' });
    return out;
  }

  /* ---------- تذكرة جديدة ---------- */
  function draft() {
    window.__dvd = window.__dvd || { type: 'غسالة', brand: '', serial: '', customer: '', phone: '', address: '', service: 'ورشة', defect: '', complaint: '', cond: 'جيد', power: 'بيشتغل بعطل', powerNote: '', accs: [], photos: [], feesPaid: 'هتتدفع', feeDeduct: true, cap: '', oldPart: 'ترجع للعميل', tech: '', hours: 1, note: '', lines: [] };
    return window.__dvd;
  }
  function paintLines() {
    var host = $('dvLines'); if (!host) return;
    var D = draft();
    if (!D.lines.length) host.innerHTML = '<div style="padding:14px;color:var(--muted);font-size:12.5px">مفيش قطع في التذكرة — دوّر على القطعة بنوع الجهاز وضيفها.</div>';
    else {
      host.innerHTML = D.lines.map(function (l, i) {
        return '<div style="display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--border)">' +
          '<div style="flex:1"><b style="font-size:12.5px">' + esc(l.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(l.sku) + ' · ' + money(l.price) + ' · متاح ' + fmt(l.max) + '</div></div>' +
          '<input class="input" data-dvq="' + i + '" value="' + l.qty + '" inputmode="numeric" style="width:58px;text-align:center;padding:6px">' +
          '<span class="mono" style="font-size:11.5px;color:var(--gold);min-width:62px;text-align:left">' + money(l.price * l.qty) + '</span>' +
          '<button class="btn sm" data-dvdel="' + i + '">شيل</button></div>';
      }).join('');
      host.querySelectorAll('[data-dvdel]').forEach(function (b) { b.onclick = function () { draft().lines.splice(Number(this.getAttribute('data-dvdel')), 1); paintLines(); paintTot(); }; });
      host.querySelectorAll('[data-dvq]').forEach(function (b) {
        b.onchange = function () {
          var i = Number(this.getAttribute('data-dvq'));
          draft().lines[i].qty = Math.max(1, Math.min(Number(this.value) || 1, draft().lines[i].max));
          paintLines(); paintTot();
        };
      });
    }
    paintTot();
  }
  function paintTot() {
    var D = draft(), p = load();
    var hv = $('dvHours') ? Number($('dvHours').value) : NaN;
    if (isFinite(hv) && hv >= 0) D.hours = hv;
    var parts = D.lines.reduce(function (a, l) { return a + l.price * l.qty; }, 0);
    var labor = (Number(D.hours) || 0) * p.settings.rate;
    var visit = D.service === 'زيارة منزلية' ? p.settings.visitFee : 0;
    var t = $('dvTotal'); if (t) t.textContent = money(parts + labor + visit);
    var b = $('dvBreak'); if (b) b.textContent = 'قطع ' + money(parts) + ' · مصنعية ' + hLabel(D.hours) + ' × ' + money(p.settings.rate) + ' = ' + money(labor) + (visit ? ' · زيارة ' + money(visit) : '');
  }
  function addPart(partId) {
    var p = load(), x = p.parts.filter(function (q) { return q.id === partId; })[0];
    if (!x || x.qty <= 0) return;
    var D = draft(), l = D.lines.filter(function (q) { return q.partId === partId; })[0];
    if (l) { if (l.qty < x.qty) l.qty++; } else D.lines.push({ partId: x.id, sku: x.sku, name: x.name, qty: 1, price: x.price, cost: x.cost, max: x.qty });
    paintLines();
  }
  function openTicket() {
    var p = load(), D = draft();
    if (!String(D.brand || '').trim()) return { ok: false, msg: 'اكتب ماركة الجهاز' };
    if (!String(D.serial || '').trim() || D.serial === '—') return { ok: false, msg: 'السيريال / IMEI إلزامي للاستلام' };
    if (!String(D.complaint || '').trim()) return { ok: false, msg: 'اكتب العطل بكلام العميل' };
    if (D.service === 'زيارة منزلية' && !String(D.address || '').trim()) return { ok: false, msg: 'الزيارة المنزلية محتاجة عنوان' };
    var bad = D.lines.filter(function (l) { return availOf(p, l.partId) < l.qty; });
    if (bad.length) return { ok: false, msg: 'القطعة مش متاحة (المتاح بعد الحجز): ' + bad[0].name };
    /* مفيش خصم هنا: القطع بتتحجز وتتخصم وقت التركيب/الاعتماد */
    var dev = { id: uid('DV'), type: D.type, brand: D.brand.trim(), serial: String(D.serial || '').trim() || '—', customer: String(D.customer || '').trim() || 'عميل نقدي', phone: String(D.phone || '').trim(), address: String(D.address || '').trim() };
    p.devices.push(dev);
    var now0 = Date.now();
    var orig = p.tickets.filter(function (x) {
      return x.serial && dev.serial && String(x.serial).trim() === String(dev.serial).trim() &&
        x.warrantyTo && new Date(x.warrantyTo).getTime() > now0;
    })[0];
    var hours = Number(D.hours) || 0;
    var visit = D.service === 'زيارة منزلية' ? p.settings.visitFee : 0;
    var t = { id: uid('TK'), deviceId: dev.id, type: dev.type, brand: dev.brand, serial: dev.serial,
      customer: dev.customer, phone: dev.phone, address: dev.address, service: D.service,
      defect: String(D.defect || '').trim() || 'لسه اتشخّصش', complaint: String(D.complaint || '').trim(),
      feesPaid: D.feesPaid || 'هتتدفع', feeDeduct: !!D.feeDeduct, cap: Number(D.cap) || 0, oldPart: D.oldPart || 'ترجع للعميل',
      cond: D.cond || 'جيد', power: D.power || 'بيشتغل بعطل', powerNote: String(D.powerNote || '').trim(),
      accs: (D.accs || []).slice(), acc: (D.accs || []).filter(function (x) { return !x.missing; }).map(function (x) { return x.name; }),
      photos: (D.photos || []).slice(), photo: (D.photos && D.photos[0]) ? D.photos[0].data : '', tech: String(D.tech || '').trim() || 'غير محدد', status: 'جديد', note: String(D.note || '').trim(),
      lines: D.lines.map(function (l) { return { partId: l.partId, sku: l.sku, name: l.name, qty: l.qty, price: l.price, cost: l.cost, reserved: true, installed: false }; }),
      hours: hours, rate: p.settings.rate, labor: hours * p.settings.rate, visitFee: visit, inspectionFee: p.settings.inspectionFee || 0, approved: null, approvedAt: null, refused: false,
      warrantyOf: orig ? orig.id : null, warranty: !!orig,
      opened: new Date().toISOString(), promised: new Date(Date.now() + (p.settings.promiseHours || 72) * 3600000).toISOString(),
      paid: 0, closed: null, warrantyTo: null };
    p.tickets.push(t);
    p.log.push({ ts: t.opened, txt: 'تذكرة ' + t.id + ' — ' + t.type + ' ' + t.brand + ' — ' + t.defect + ' — ' + money(tTotal(t)) });
    save(p);
    window.__dvd = null;
    return { ok: true, ticket: t };
  }
  function commitParts(p, t) {
    (t.lines || []).forEach(function (l) {
      if (!l.reserved) return;
      var x = p.parts.filter(function (q) { return q.id === l.partId; })[0];
      if (x) x.qty = Math.max(0, x.qty - l.qty);
      l.reserved = false; l.installed = true;
    });
  }
  function releaseReservation(id, reason) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return { ok: false };
    (t.lines || []).forEach(function (l) { l.reserved = false; });
    p.log.push({ ts: new Date().toISOString(), txt: 'فك حجز قطع تذكرة ' + t.id + ' — السبب: ' + (reason || 'غير مكتوب') });
    save(p);
    return { ok: true };
  }
  function overCap(t) { return Number(t.cap) > 0 && tCharge(t) > Number(t.cap); }
  function approveEstimate(id, ok, why, by) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    t.approved = ok ? 'موافق' : 'مرفوض';
    t.approvedBy = by || (p.settings.name || 'المركز');
    t.approvedAt = new Date().toISOString();
    if (ok) { t.refused = false; t.status = 'مستني قطعة'; }
    else {
      t.refused = true; t.refuseReason = why || 'العميل رفض التقدير';
      t.status = 'مايتصلحش';
      (t.lines || []).forEach(function (l) { l.reserved = false; });
    }
    p.log.push({ ts: t.approvedAt, txt: 'تقدير تذكرة ' + t.id + ': ' + t.approved + (ok ? '' : ' — ' + t.refuseReason) });
    save(p);
  }
  function newFault(id, txt) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    t.extraFault = txt || '';
    t.approved = null; t.approvedAt = null; t.status = 'مستني موافقة';
    p.log.push({ ts: new Date().toISOString(), txt: 'عطل جديد في تذكرة ' + t.id + ': ' + t.extraFault + ' — محتاج موافقة جديدة' });
    save(p);
  }
  function setStatus(id, st) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    /* الخصم الفعلي عند اعتماد الإصلاح (جاهز للتسليم) */
    if (st === 'بيتجرب') {
      if (!t.approved || t.approved !== 'موافق') return;
      if (overCap(t) && !t.capApproved) return;
      if (!t.techStart) t.techStart = new Date().toISOString();
      if (t.status !== 'بيتجرب') commitParts(p, t);
    }
    if (st === 'جاهز للتسليم' && !t.techEnd) t.techEnd = new Date().toISOString();
    if (isClosed(st)) (t.lines || []).forEach(function (l) { if (l.reserved) l.reserved = false; });
    t.status = st;
    if (st === 'مسلّم') {
      t.closed = new Date().toISOString();
      if (!t.paid) t.paid = tCharge(t);
      t.warrantyTo = new Date(Date.now() + (p.settings.warrantyDays || 90) * 86400000).toISOString();
    }
    p.log.push({ ts: new Date().toISOString(), txt: 'تذكرة ' + t.id + ' — ' + t.type + ' ' + t.brand + ' بقت ' + st });
    save(p);
  }
  function deliver(id, powerAfter, paid, method, signed) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return { ok: false, msg: 'التذكرة مش موجودة' };
    if (!powerAfter) return { ok: false, msg: 'سجّل اختبار التشغيل عند التسليم' };
    if (!signed) return { ok: false, msg: 'توقيع استلام العميل مطلوب' };
    t.powerAfter = powerAfter;
    t.paid = Number(paid) || 0;
    t.paidMethod = method || 'كاش';
    t.deliveredSig = { ts: new Date().toISOString(), ver: t.rcpVer || 1 };
    t.storageStoppedAt = new Date().toISOString();
    t.storageFee = storageFee(t);
    setStatus(id, 'مسلّم');
    return { ok: true, remaining: Math.max(0, tCharge(t) - t.paid) };
  }
  function storageFee(t) {
    var p = load();
    if (!t.notifStart) return 0;
    var end = t.storageStoppedAt || t.closed || new Date().toISOString();
    var days = Math.floor((new Date(end) - new Date(t.notifStart)) / 86400000);
    var extra = Math.max(0, days - 30);
    return extra * (Number(p.settings.storageFeeDay) || 0);
  }
  function warrantyClaim(originalId, fault) {
    var p = load(), o = p.tickets.filter(function (x) { return x.id === originalId; })[0];
    if (!o) return { ok: false };
    var now = Date.now();
    if (!o.warrantyTo || new Date(o.warrantyTo).getTime() < now) return { ok: false, msg: 'الضمان خلص' };
    var inScope = !fault || String(fault).trim() === '' || String(o.defect || '').indexOf(String(fault).trim()) > -1 ||
      String(o.complaint || '').indexOf(String(fault).trim()) > -1;
    var t = { id: uid('TK'), deviceId: o.deviceId, type: o.type, brand: o.brand, serial: o.serial,
      customer: o.customer, phone: o.phone, address: o.address, service: o.service,
      defect: String(fault || o.defect), complaint: String(fault || o.complaint), cond: o.cond, power: o.powerAfter || o.power, powerNote: '',
      accs: [], photos: [], feesPaid: 'مدفوعة', feeDeduct: false, cap: 0, oldPart: 'تفضل عندنا',
      tech: o.tech, status: 'جديد', note: '', lines: [], hours: 0, hourRate: 0, labor: 0, rate: 0,
      inspectionFee: 0, visitFee: 0, approved: null, refused: false,
      warrantyOf: o.id, warranty: true, inScope: inScope,
      opened: new Date().toISOString(), promised: new Date(now + (p.settings.promiseHours || 72) * 3600000).toISOString(),
      paid: 0, closed: null, warrantyTo: null };
    p.tickets.push(t);
    p.log.push({ ts: t.opened, txt: 'مطالبة ضمان على ' + o.id + ' — ' + (inScope ? 'داخل النطاق' : 'بره النطاق (عطل جديد)') });
    save(p);
    return { ok: true, ticket: t, inScope: inScope };
  }
  function returnParts(id) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    (t.lines || []).forEach(function (l) { var x = p.parts.filter(function (q) { return q.id === l.partId; })[0]; if (x) x.qty += l.qty; });
    t.lines = [];
    p.log.push({ ts: new Date().toISOString(), txt: 'قطع رجعت للمخزون من تذكرة ' + t.id });
    save(p);
  }


  /* ---------- إيصال استلام ---------- */
  /* بوابة موجة 3 الموحدة للإيصال (طباعة/PDF + رابط واتساب): وهمي/demo
     (QTestData.active أو علم demo على بيانات المحل أو صنف موسوم demo
     أو على مخزن الأجهزة/التذكرة نفسها) أو تالف/corrupt (علم corrupt
     أو QD.load بيقع) = قفل فعلي: الإيصال ما يتعرضش أصلًا ولا يتبني
     رابط wa.me، والمعالجان بيعيدوا الفحص لحظة النقر ضد النقر القسري
     وضد تبدّل الحالة بعد الفتح، بصفر طباعة/فتح واتساب/تسجيل إرسال
     أو نسخة. «ناقص للحكم» (canJudge=false) لوحده ما يقفلش: الإيصال
     سجل تذكرة فعلية مش توصية، فالبوابة ما بتسألش QDataGate أصلًا.
     مفيش في الملف نسخ/تصدير/مشاركة تانية: دول المساران الخارجيان
     الوحيدان (print وwa.me)، وباقي الأفعال سجلات داخلية. */
  function receiptGate(p, t) {
    var demo = false, corrupt = false;
    try { demo = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
    if (p && p.demo === true) demo = true;
    if (p && p.corrupt === true) corrupt = true;
    if (t && t.demo === true) demo = true;
    if (t && t.corrupt === true) corrupt = true;
    try {
      var d = (window.QD && window.QD.load) ? window.QD.load() : null;
      if (d) {
        if (d.demo === true) demo = true;
        if (d.corrupt === true) corrupt = true;
        if (!demo && Array.isArray(d.items)) {
          demo = d.items.some(function (x) { return x && x.demo === true; });
        }
      }
    } catch (e2) { corrupt = true; }
    if (corrupt) return { ok: false, reason: 'corrupt', msg: 'إيصال الاستلام مقفول: بيانات المحل تالفة ومش مقروءة سليم، فمش هطبع الإيصال ولا أفتح واتساب بأرقام مش موثوقة. صلّح البيانات أو استرجع نسخة سليمة الأول.' };
    if (demo) return { ok: false, reason: 'demo', msg: 'إيصال الاستلام مقفول: دي بيانات تجريبية وهمية مش تذكرة حقيقية، فمش هطبع الإيصال ولا أفتح واتساب بيه. امسح التجريبي وادخل بياناتك الحقيقية الأول.' };
    return { ok: true, reason: '', msg: '' };
  }
  function notifyGate(msg) {
    try { if (window.QUI && window.QUI.toast) { window.QUI.toast(msg); return; } } catch (e) {}
    try { alert(msg); } catch (e2) {}
  }
  function receiptHTML(t) {
    var p = load(), st = p.settings;
    var rows = [
      ['رقم التذكرة', t.id],
      ['الجهاز', t.type + ' ' + t.brand + ' · سيريال ' + (t.serial || '—')],
      ['حالة الجهاز الظاهرة', t.cond || '—'],
      ['اختبار التشغيل', (t.power || '—') + (t.powerNote ? ' — ' + t.powerNote : '')],
      ['الإكسسوارات', (t.accs && t.accs.length) ? t.accs.map(function (x) { return x.name + ': ' + (x.missing ? 'مش موجود' : fmt(x.count) + ' ' + x.kind); }).join(' · ') : 'مفيش'],
      ['العطل بكلام العميل', t.complaint || '—'],
      ['العميل', (t.customer || '—') + (t.phone ? ' · ' + t.phone : '')],
      ['اللي استلم الجهاز', t.tech || '—'],
      ['رسوم الكشف', money(t.inspectionFee || 0) + ' — ' + (t.feesPaid || 'هتتدفع') + ((t.feeDeduct !== false) ? ' · بتتخصم من الإصلاح لو وافق' : ' · مش بتتخصم')],
      ['رسوم الزيارة', (t.visitFee ? money(t.visitFee) + ' — ' + (t.feesPaid || 'هتتدفع') : 'مفيش (استلام من المركز)')],
      ['لو رفض الإصلاح', 'بيدفع رسوم الكشف' + (t.visitFee ? ' + الزيارة' : '') + ' = ' + money(tFees(t))],
      ['سقف التكلفة', (Number(t.cap) > 0 ? money(t.cap) + ' — أي زيادة محتاجة موافقة جديدة' : 'من غير سقف محدد')],
      ['ميعاد الرد بالتشخيص', t.promised ? arD(t.promised) : '—'],
      ['القطعة القديمة', t.oldPart || 'ترجع للعميل'],
      ['مدة الضمان', fmt(st.warrantyDays || 90) + ' يوم من يوم التسليم'],
      ['التخزين', 'الجهاز بيتحفظ ' + fmt(30) + ' يوم من الإبلاغ بالجاهزية، وبعدها ' + money(st.storageFeeDay || 0) + ' في اليوم'],
      ['الإبلاغ', 'كل محاولة إبلاغ بتتسجل على التذكرة بتاريخها ووسيلتها'],
      ['نطاق الضمان', st.warrantyScope || '—'],
      ['صور موثقة', (t.photos && t.photos.length ? fmt(t.photos.length) + ' صورة بتاريخ: ' + t.photos.map(function (ph) { return ar(ph.ts); }).join(' · ') : 'مفيش صور')],
      ['آخر إبلاغ', (t.notifs && t.notifs.length ? ar(t.notifs[t.notifs.length - 1].ts) + ' — ' + t.notifs[t.notifs.length - 1].via + ' (بدأ عد 30 يوم من ' + ar(t.notifStart || t.notifs[0].ts) + ')' : 'لسه مفيش إبلاغ')],
      ['توقيع العميل', (t.signature ? 'اتوقّع ' + ar(t.signature.ts) + ' على النسخة ' + fmt(t.signature.ver) : 'لسه ما اتوقّعش')]
    ];
    return '<div class="rcp" id="rcpBody">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid var(--primary);padding-bottom:10px;margin-bottom:12px">' +
      '<div><b style="font-size:17px">' + esc(st.name) + '</b><div style="font-size:11.5px;color:var(--text-2)">' + esc(st.addr) + ' · ' + esc(st.phone) + '</div></div>' +
      '<div style="text-align:left"><b style="font-size:13px">إيصال استلام جهاز</b><div style="font-size:11px;color:var(--text-2)">' + esc(ar(t.opened)) + '</div></div></div>' +
      '<table style="width:100%;font-size:12.5px"><tbody>' + rows.map(function (r) {
        return '<tr><td style="width:38%;color:var(--text-2);padding:6px 0">' + esc(r[0]) + '</td><td style="padding:6px 0">' + esc(r[1]) + '</td></tr>';
      }).join('') + '</tbody></table>' +
      '<div style="font-size:11px;color:var(--text-2);margin-top:10px;line-height:1.8">العميل بيوافق على فتح الجهاز وتجربته للكشف. أي عطل جديد بيحتاج موافقة جديدة قبل الشغل. الإيصال ده إقرار باستلام الجهاز بحالته وإكسسواراته المذكورة فوق.</div>' +
      '<div style="font-size:11px;color:var(--text-3);margin-top:8px">نسخة الإيصال رقم ' + fmt(t.rcpVer || 1) + (t.rcpHistory && t.rcpHistory.length ? ' · فيه ' + fmt(t.rcpHistory.length) + ' نسخة قديمة محفوظة' : '') + ' — أي تعديل بعد التوقيع بيطلع نسخة جديدة والقديمة بتفضل محفوظة.</div>' +
      '<div style="display:flex;gap:24px;margin-top:18px;font-size:11.5px;color:var(--text-2)"><div>توقيع العميل: ____________</div><div>توقيع المركز: ____________</div></div>' +
      '</div>';
  }
  function addNotif(id, via) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    t.notifs = t.notifs || [];
    t.notifs.push({ ts: new Date().toISOString(), via: via || 'مكالمة' });
    if (!t.notifStart) t.notifStart = t.notifs[0].ts;
    p.log.push({ ts: new Date().toISOString(), txt: 'إبلاغ العميل عن تذكرة ' + t.id + ' — ' + (via || 'مكالمة') });
    save(p);
  }
  function signReceipt(id) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    t.signature = { ts: new Date().toISOString(), ver: t.rcpVer || 1 };
    save(p);
  }
  function changeFees(id, inspection, visit) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return { ok: false };
    t.feeHistory = t.feeHistory || [];
    t.feeHistory.push({ ts: new Date().toISOString(), ver: t.rcpVer || 1, inspection: Number(t.inspectionFee) || 0, visit: Number(t.visitFee) || 0 });
    t.inspectionFee = Number(inspection) || 0;
    t.visitFee = Number(visit) || 0;
    if (t.signature) t.rcpVer = (t.rcpVer || 1) + 1;
    p.log.push({ ts: new Date().toISOString(), txt: 'تعديل رسوم تذكرة ' + t.id + ' — نسخة ' + fmt(t.rcpVer || 1) });
    save(p);
    return { ok: true, ver: t.rcpVer || 1 };
  }
  function openReceipt(id) {
    var p = load(), t = p.tickets.filter(function (x) { return x.id === id; })[0];
    if (!t) return;
    var host = document.createElement('div');
    host.className = 'rcp-host';
    var g = receiptGate(p, t);
    if (!g.ok) {
      /* مقفول: لا محتوى إيصال ولا رابط واتساب يتبني، ولا سجل «طبع»
         يتكتب — رسالة السبب وزر طباعة معطّل معالجه بيقفل برضه */
      host.innerHTML = '<div class="rcp-card">' +
        '<div style="font-size:13.5px;line-height:1.9">' + esc(g.msg) + '</div>' +
        '<div style="display:flex;gap:8px;margin-top:14px">' +
        '<button class="btn primary" id="rcpPrint" disabled aria-disabled="true" title="' + esc(g.msg) + '">طباعة / PDF</button>' +
        '<button class="btn" id="rcpClose">إغلاق</button></div></div>';
      document.body.appendChild(host);
      host.querySelector('#rcpClose').onclick = function () { host.remove(); };
      host.querySelector('#rcpPrint').onclick = function () {
        var pp = load(), tt = pp.tickets.filter(function (x) { return x.id === id; })[0];
        var gg = receiptGate(pp, tt);
        notifyGate(gg.ok ? 'الإيصال كان مقفول وقت فتحه — اقفله وافتحه تاني عشان يظهر بالبيانات السليمة.' : gg.msg);
        return false;
      };
      host.onclick = function (e) { if (e.target === host) host.remove(); };
      return;
    }
    host.innerHTML = '<div class="rcp-card">' + receiptHTML(t) +
      '<div style="display:flex;gap:8px;margin-top:14px">' +
      '<button class="btn primary" id="rcpPrint">طباعة / PDF</button>' +
      (t.phone ? '<a class="btn" target="_blank" rel="noopener" href="https://wa.me/' + encodeURIComponent('2' + String(t.phone).replace(/\D/g, '').replace(/^0/, '')) + '?text=' + encodeURIComponent('إيصال استلام ' + t.id + ' — ' + p.settings.name + '\n' + t.type + ' ' + t.brand + '\nسيريال ' + t.serial + '\nالعطل: ' + (t.complaint || '')) + '">إرسال واتساب</a>' : '') +
      '<button class="btn" id="rcpClose">إغلاق</button></div></div>';
    document.body.appendChild(host);
    host.querySelector('#rcpClose').onclick = function () { host.remove(); };
    host.querySelector('#rcpPrint').onclick = function () {
      /* إعادة فحص لحظة النقر: الحالة ممكن تتبدل بعد فتح الإيصال */
      var pp = load(), tt = pp.tickets.filter(function (x) { return x.id === id; })[0];
      if (!tt) return;
      var gg = receiptGate(pp, tt);
      if (!gg.ok) { notifyGate(gg.msg); return false; }
      tt.rcpHistory = tt.rcpHistory || [];
      tt.rcpHistory.push({ ver: tt.rcpVer || 1, ts: new Date().toISOString() });
      tt.rcpVer = (tt.rcpVer || 1) + 1;
      save(pp);
      window.print();
    };
    var wa = host.querySelector('a.btn');
    if (wa) wa.onclick = function (e) {
      var pp = load(), tt = pp.tickets.filter(function (x) { return x.id === id; })[0];
      var gg = receiptGate(pp, tt);
      if (!tt || !gg.ok) {
        if (e && e.preventDefault) e.preventDefault();
        if (!gg.ok) notifyGate(gg.msg);
        return false;
      }
      tt.sentLog = tt.sentLog || [];
      tt.sentLog.push({ ts: new Date().toISOString(), to: tt.phone || '', via: 'واتساب', ver: tt.rcpVer || 1 });
      save(pp);
    };
    host.onclick = function (e) { if (e.target === host) host.remove(); };
    p.log.push({ ts: new Date().toISOString(), txt: 'طبع إيصال استلام للتذكرة ' + t.id });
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
  function tagFor(st) { return st === 'متسلّمة' || st === 'جاهزة' ? 'ok' : (st === 'شغال' ? 'warn' : ''); }

  function viewIntake() {
    var p = load(), S = stats(), D = draft();
    var parts = p.parts.filter(function (x) { return x.qty > 0; });
    var cards = parts.map(function (x) {
      return '<div class="panel" data-dvpart="' + esc(x.id) + '" style="padding:10px 12px;cursor:pointer">' +
        '<div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:12.5px">' + esc(x.name) + '</b><b class="num" style="color:var(--gold);font-size:12.5px">' + money(x.price) + '</b></div>' +
        '<div style="font-size:10.5px;color:var(--dim);margin-top:3px">' + esc(x.type) + ' · ' + esc(x.brand) + ' · ' + esc(x.grade) + '</div>' +
        '<div style="margin-top:7px"><span class="tag ' + (x.qty <= (x.minQty || 0) ? 'warn' : 'ok') + '">' + fmt(x.qty) + ' متاح</span></div></div>';
    }).join('') || '<div style="padding:14px;color:var(--muted)">مفيش قطع متاحة — اطلب من شاشة القطع.</div>';
    var typeOpts = TYPES.map(function (t) { return '<option' + (D.type === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');

    return head('المركز — استلام جهاز', 'نوع الجهاز وماركته وعطله، ورشة أو زيارة منزلية. القطع بتتخصم من المخزون أول ما تفتح التذكرة.',
      '<button class="btn" data-go="dv-board">تذاكر الإصلاح</button><button class="btn primary" data-go="dv-parts">القطع</button>',
      '<span class="chip gold">' + esc(p.settings.name) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('شغال عليها', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.open ? 'gold' : '') +
      kpi('قيمة الشغل المفتوح', money(S.wip), 'لسه ما اتحصّلش', 'blue') +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة متسلّمة', S.monthTotal ? 'gold' : '') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'إيراد ناقص تكلفة القطع', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.15fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>تذكرة جديدة</h2><div class="spacer"></div><span class="chip">TK</span></div>' +
      '<div style="padding:14px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<label><div class="fl">نوع الجهاز</div><select class="input" id="dvType">' + typeOpts + '</select></label>' +
      '<label><div class="fl">الماركة</div><input class="input" id="dvBrand" placeholder="سامسونج / توشيبا / كاريير" value="' + esc(D.brand) + '"></label>' +
      '<label><div class="fl">رقم الشاسيه / السيريال</div><input class="input" id="dvSerial" dir="ltr" placeholder="SM-7742-118" value="' + esc(D.serial) + '"></label>' +
      '<label><div class="fl">الخدمة</div><select class="input" id="dvService"><option' + (D.service === 'ورشة' ? ' selected' : '') + '>ورشة</option><option' + (D.service === 'زيارة منزلية' ? ' selected' : '') + '>زيارة منزلية</option></select></label>' +
      '<label><div class="fl">العميل</div><input class="input" id="dvCust" placeholder="اسم العميل" value="' + esc(D.customer) + '"></label>' +
      '<label><div class="fl">تليفون العميل</div><input class="input" id="dvPhone" dir="ltr" placeholder="01…" value="' + esc(D.phone) + '"></label>' +
      '<label style="grid-column:1/3"><div class="fl">العنوان (للزيارة المنزلية)</div><input class="input" id="dvAddr" placeholder="فيصل — محطة حسن محمد" value="' + esc(D.address) + '"></label>' +
      '<label style="grid-column:1/3"><div class="fl">العطل بكلام العميل</div><input class="input" id="dvComplaint" placeholder="بتنقط مياه من تحت ومش بتعصر" value="' + esc(D.complaint) + '"></label>' +
      '<label style="grid-column:1/3"><div class="fl">تشخيص الفني (بعد الكشف)</div><input class="input" id="dvDefect" placeholder="تايمر بايظ / مضخة ضعيفة" value="' + esc(D.defect) + '"></label>' +
      '<label><div class="fl">اختبار التشغيل عند الاستلام</div><select class="input" id="dvPower">' + POWER.map(function (c) { return '<option' + (D.power === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">ملحوظة التشغيل</div><input class="input" id="dvPowerNote" placeholder="بيشتغل بس الصوت واطي" value="' + esc(D.powerNote) + '"></label>' +
      '<label><div class="fl">حالة الجهاز الظاهرة</div><select class="input" id="dvCond">' + CONDS.map(function (c) { return '<option' + (D.cond === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">صور الجهاز (لحد 3)</div><input class="input" id="dvPhoto" type="file" accept="image/*" multiple style="padding:6px"></label>' +
      '<div style="grid-column:1/3"><div class="fl">الإكسسوارات (العدد · أصلي/بديل · موجود ولا لأ)</div><div style="display:grid;grid-template-columns:1fr 64px 120px;gap:6px;align-items:center">' +
      ACCS.map(function (a) {
        var cur = (D.accs || []).filter(function (x) { return x.name === a; })[0] || { name: a, count: 1, kind: 'أصلي', missing: true };
        return '<span style="font-size:12px">' + esc(a) + '</span>' +
          '<input class="input" data-dvaccount="' + esc(a) + '" inputmode="numeric" value="' + fmt(cur.count) + '" style="height:30px;padding:0 6px;text-align:center">' +
          '<select class="input" data-dvaccsel="' + esc(a) + '" style="height:30px;padding:0 6px;font-size:11.5px">' +
          ['مش موجود', 'أصلي', 'بديل'].map(function (k) { return '<option' + ((cur.missing ? 'مش موجود' : cur.kind) === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') +
          '</select>';
      }).join('') + '</div></div>' +
      '<div id="dvPhotoPrev" style="grid-column:1/3"></div>' +
      '<label><div class="fl">الفني</div><input class="input" id="dvTech" placeholder="اسم الفني" value="' + esc(D.tech) + '"></label>' +
      '<label><div class="fl">ساعات المصنعية</div><input class="input" id="dvHours" inputmode="decimal" value="' + fmt(Number(D.hours) || 0) + '"></label>' +
      '<label><div class="fl">رسوم الكشف والزيارة</div><select class="input" id="dvFeesPaid"><option>هتتدفع</option><option>مدفوعة</option></select></label>' +
      '<label><div class="fl">سقف التكلفة بدون موافقة جديدة (ج)</div><input class="input" id="dvCap" inputmode="decimal" placeholder="1500" value="' + esc(D.cap) + '"></label>' +
      '<label><div class="fl">القطعة القديمة</div><select class="input" id="dvOldPart"><option>ترجع للعميل</option><option>تفضل عندنا</option></select></label>' +
      '<label style="display:flex;align-items:flex-end;gap:8px"><input type="checkbox" id="dvFeeDeduct" ' + (D.feeDeduct !== false ? 'checked' : '') + ' style="width:16px;height:16px"><span style="font-size:12px;color:var(--text-2)">الرسوم بتتخصم من الإصلاح لو وافق</span></label>' +
      '<label style="grid-column:1/3"><div class="fl">ملاحظات الجهاز (اختياري)</div><input class="input" id="dvNote" placeholder="خدوش في الباب، الريموت مش موجود…" value="' + esc(D.note) + '"></label>' +
      '</div>' +
      '<div class="panel-head" style="margin:12px -14px 0;padding:10px 14px;border-top:1px solid var(--line)"><h2 style="font-size:12px">القطع</h2><div class="spacer"></div><span class="chip">' + fmt(D.lines.length) + ' بند</span></div>' +
      '<div id="dvLines" style="margin:0 -14px"></div>' +
      '<div style="margin-top:12px;display:flex;justify-content:space-between;align-items:center"><div id="dvBreak" style="font-size:11px;color:var(--dim)">قطع 0 ج · مصنعية 0</div><b class="num" id="dvTotal" style="font-size:20px;color:var(--gold)">0 ج</b></div>' +
      '<button class="btn primary" id="dvOpen" style="margin-top:10px">افتح تذكرة</button>' +
      '<div id="dvMsg" style="font-size:11.5px;color:var(--muted);margin-top:8px;min-height:16px"></div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>قطع الغيار</h2><div class="spacer"></div><span class="chip">' + fmt(parts.length) + ' قطعة</span></div>' +
      '<div style="padding:12px;display:grid;grid-template-columns:repeat(2,1fr);gap:10px;max-height:560px;overflow:auto">' + cards + '</div></div></div>';
  }

  function ticketCard(t) {
    var late = t.promised && new Date(t.promised).getTime() < Date.now() && t.status !== 'متسلّمة';
    var h = Math.round(Math.max(0, (Date.now() - new Date(t.opened).getTime()) / 3600000));
    return '<div class="panel" style="padding:12px 14px;border-color:' + (late ? 'rgba(239,68,68,.45)' : 'var(--line)') + '">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">' +
      '<div><b style="font-size:13px">' + esc(t.type) + ' ' + esc(t.brand) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(t.customer) + (t.phone ? ' · ' + esc(t.phone) : '') + '</div></div>' +
      '<span class="tag ' + tagFor(t.status) + '">' + esc(t.status) + '</span></div>' +
      '<div style="font-size:11px;color:var(--text-3);margin-top:5px">سيريال ' + esc(t.serial || '—') + ' · تشغيل ' + esc(t.power || '—') + ' · حالة ' + esc(t.cond || '—') + ((t.acc || []).length ? ' · معاه: ' + esc((t.acc || []).join('، ')) : '') + '</div>' +
      (t.complaint ? '<div style="font-size:12px;color:var(--muted);margin-top:6px">العميل بيقول: ' + esc(t.complaint) + '</div>' : '') +
      '<div style="font-size:12px;color:var(--text);margin-top:3px">تشخيص: ' + esc(t.defect || 'لسه') + '</div>' +
      (t.photo ? '<img src="' + t.photo + '" alt="صورة الجهاز" style="margin-top:8px;width:100%;max-height:120px;object-fit:cover;border-radius:10px;border:1px solid var(--border)">' : '') +
      (t.service === 'زيارة منزلية' ? '<div style="font-size:10.5px;color:var(--blue);margin-top:5px">زيارة منزلية · ' + esc(t.address || 'بدون عنوان') + '</div>' : '') +
      '<div style="font-size:10.5px;color:var(--dim);margin-top:6px">فتحت ' + esc(ar(t.opened)) + ' · ' + hLabel(h) + '</div>' +
      (late ? '<div style="font-size:10.5px;color:var(--red);margin-top:4px">عدّت الميعاد — اتصل بالعميل</div>' : '') +
      (t.warranty ? '<div style="font-size:10.5px;color:var(--warning-text);margin-top:4px">رجوع تحت الضمان — التذكرة الأصلية ' + esc(t.warrantyOf || '') + ' · بدون إيراد جديد</div>' : '') +
      (t.warrantyTo ? '<div style="font-size:10.5px;color:var(--success-text);margin-top:4px">ضمان لحد ' + esc(arD(t.warrantyTo)) + '</div>' : '') +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:9px"><span style="font-size:10.5px;color:var(--dim)">' + ((t.lines || []).length ? pLabel((t.lines || []).length) + ' + ' : '') + 'مصنعية' + (tVisit(t) ? ' + زيارة منزلية' : '') + '</span><b class="num" style="color:var(--gold);font-size:13px">' + money(tTotal(t)) + '</b></div>' +
      '<div style="font-size:11px;color:var(--text-2);margin-top:8px">التقدير: قطع ' + money(tParts(t)) + ' · مصنعية ' + money(Number(t.labor) || 0) + ' · زيارة ' + money(tVisit(t)) + ' · <b style="color:var(--text)">' + money(tCharge(t)) + '</b>' + (t.approved ? ' · العميل ' + esc(t.approved) : ' · مستني موافقة') + (t.refused ? ' (بيدفع كشف + زيارة بس)' : '') + '</div>' +
      (overCap(t) && t.approved !== 'موافق' ? '<div style="font-size:11px;color:var(--warning-text);margin-top:6px">التكلفة عدّت السقف (' + money(t.cap) + ') — موافقة جديدة إلزامية قبل الشغل.</div>' : '') +
      (t.techStart ? '<div style="font-size:10.5px;color:var(--text-3);margin-top:4px">الفني ' + esc(t.tech || '—') + ' بدأ ' + esc(ar(t.techStart)) + (t.techEnd ? ' · خلّص ' + esc(ar(t.techEnd)) : '') + '</div>' : '') +
      (t.warranty ? '<div style="font-size:10.5px;color:var(--warning-text)">' + (t.inScope ? 'داخل نطاق الضمان' : 'بره نطاق الضمان — عطل جديد') + '</div>' : '') +
      (t.status === 'جاهز للتسليم' ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:8px">' +
        '<label><div class="fl">تشغيل بعد الإصلاح</div><select class="input" data-dvpa="' + esc(t.id) + '" style="height:30px;padding:0 6px;font-size:11.5px">' + POWER.map(function (x) { return '<option>' + esc(x) + '</option>'; }).join('') + '</select></label>' +
        '<label><div class="fl">المدفوع</div><input class="input" data-dvpaid="' + esc(t.id) + '" inputmode="decimal" value="' + fmt(tCharge(t)) + '" style="height:30px;padding:0 6px"></label>' +
        '<label><div class="fl">طريقة الدفع</div><select class="input" data-dvpm="' + esc(t.id) + '" style="height:30px;padding:0 6px;font-size:11.5px"><option>كاش</option><option>فودافون كاش</option><option>انستاباي</option><option>فيزا</option></select></label>' +
        '<label style="display:flex;align-items:flex-end;gap:6px"><input type="checkbox" data-dvsig="' + esc(t.id) + '" style="width:15px;height:15px"><span style="font-size:11px;color:var(--text-2)">العميل وقّع الاستلام</span></label>' +
        '</div><button class="btn sm primary" data-dvdel="' + esc(t.id) + '" style="margin-top:6px">تأكيد التسليم</button>' : '') +
      (t.status === 'مسلّم' && t.warrantyTo ? '<button class="btn sm" data-dvclaim="' + esc(t.id) + '" style="margin-top:6px">مطالبة ضمان</button>' : '') +
      '<div style="display:flex;gap:6px;margin-top:8px;flex-wrap:wrap">' +
      (!t.approved && t.status !== 'مسلّم' ? '<button class="btn sm primary" data-dvapp="' + esc(t.id) + '|1">موافق على التقدير</button><button class="btn sm" data-dvapp="' + esc(t.id) + '|0">العميل رفض</button>' : '') +
      (t.approved === 'موافق' && t.status !== 'مسلّم' ? '<button class="btn sm" data-dvnew="' + esc(t.id) + '">عطل جديد</button>' : '') +
      '</div>' +
      '<div style="display:flex;gap:6px;margin-top:10px;flex-wrap:wrap;align-items:center">' +
      '<select class="input" data-dvsel="' + esc(t.id) + '" style="height:30px;padding:0 8px;font-size:11.5px;width:auto">' +
      SUB.map(function (x) { return '<option' + (x === t.status ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm primary" data-dvgo="' + esc(t.id) + '">حدّث الحالة</button>' +
      (t.status === 'مسلّم' ? '' : '<button class="btn sm" data-dvret="' + esc(t.id) + '">فك الحجز</button>') +
      '<button class="btn sm" data-dvrcp="' + esc(t.id) + '">إيصال استلام</button>' +
      '<button class="btn sm" data-dvnotif="' + esc(t.id) + '">سجّل إبلاغ</button>' +
      '<button class="btn sm" data-dvsign="' + esc(t.id) + '">توقيع العميل</button>' +
      '<button class="btn sm" data-dvfee="' + esc(t.id) + '">تعديل الرسوم</button>' +
      '</div>' +
      ((t.lines || []).length ? '<div style="font-size:10.5px;color:var(--text-3);margin-top:6px">القطع: ' + (t.lines || []).map(function (l) { return esc(l.name) + (l.installed ? ' (اتركبت)' : l.reserved ? ' (محجوزة)' : ' (مرجّعة)'); }).join(' · ') + '</div>' : '') +
      '</div>';
  }

  function viewBoard() {
    var p = load(), S = stats();
    var cols = COLS.map(function (st) {
      var list = p.tickets.filter(function (t) { return BUCKET[t.status] === st; }).sort(function (a, b) { return new Date(a.opened) - new Date(b.opened) || String(a.id).localeCompare(String(b.id)); });
      return '<div><div class="panel-head" style="padding:0 0 8px"><h2 style="font-size:12.5px">' + esc(st) + '</h2><div class="spacer"></div><span class="chip">' + fmt(list.length) + '</span></div>' +
        '<div style="display:grid;gap:10px">' + (list.map(ticketCard).join('') || '<div class="panel" style="padding:14px;color:var(--muted);font-size:12px">مفيش تذاكر هنا.</div>') + '</div></div>';
    }).join('');
    var w = activeWarranties(p).slice(0, 5);
    var wRows = w.map(function (t) {
      return '<tr><td><b>' + esc(t.type) + ' ' + esc(t.brand) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(t.customer) + '</div></td>' +
        '<td>' + esc(t.defect) + '</td><td class="num">' + money(tTotal(t)) + '</td><td>' + esc(arD(t.warrantyTo)) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" style="padding:16px;color:var(--muted)">مفيش ضمانات نشطة.</td></tr>';
    return head('تذاكر الإصلاح', 'كل جهاز بحالته: مستني، شغال، جاهز. اللي عدّى ميعاده بيحمرّ، والضمان بيتسجل لوحده عند التسليم.',
      '<button class="btn" data-go="dv">استلام جهاز</button><button class="btn" data-go="dv-report">التقارير</button>',
      '<span class="chip gold">' + fmt(S.open) + ' مفتوحة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مفتوحة', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.late ? 'red' : 'green') +
      kpi('قيمتها', money(S.wip), 'شغل لسه ما اتحصّلش', 'blue') +
      kpi('متسلّمة النهارده', fmt(S.todayCount), money(S.todayTotal), S.todayCount ? 'gold' : '') +
      kpi('متوسط زمن الإصلاح', S.avgRepair == null ? '—' : (S.avgRepair < 1 ? 'أقل من ساعة' : hLabel(S.avgRepair)), S.avgRepair == null ? 'محتاج تذاكر متسلّمة' : 'من الاستلام للتسليم', 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-top:16px;align-items:start">' + cols + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ضمانات نشطة</h2><div class="spacer"></div><span class="chip">' + fmt(S.warranties) + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الجهاز</th><th>الإصلاح</th><th>المبلغ</th><th>الضمان لحد</th></tr></thead><tbody>' + wRows + '</tbody></table></div></div>';
  }

  function viewParts() {
    var p = load(), S = stats(), tab = window.__dvTab || 'all';
    var rows = p.parts.slice();
    if (tab === 'low') rows = rows.filter(function (x) { return x.qty > 0 && x.qty <= (x.minQty || 0); });
    if (tab === 'out') rows = rows.filter(function (x) { return x.qty <= 0; });
    rows.sort(function (a, b) { return a.qty - b.qty || a.name.localeCompare(b.name, 'ar'); });
    var body = rows.map(function (x) {
      return '<tr><td><b>' + esc(x.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(x.sku) + '</div></td>' +
        '<td>' + esc(x.type) + '</td><td>' + esc(x.brand) + '</td><td><span class="tag">' + esc(x.grade) + '</span></td>' +
        '<td class="num" style="color:' + (x.qty <= 0 ? 'var(--red)' : (x.qty <= (x.minQty || 0) ? 'var(--orange)' : 'inherit')) + '">' + fmt(x.qty) + '</td>' +
        '<td class="num">' + fmt(reservedOf(p, x.id)) + '</td>' +
        '<td class="num">' + fmt(Math.max(0, x.qty - reservedOf(p, x.id))) + '</td>' +
        '<td class="num">' + money(x.cost) + '</td><td class="num">' + money(x.price) + '</td><td class="num">' + money(x.qty * x.cost) + '</td>' +
        '<td><button class="btn sm" data-dvedit="' + esc(x.id) + '">عدّل</button></td></tr>';
    }).join('') || '<tr><td colspan="11" style="padding:16px;color:var(--muted)">مفيش صفوف في التصنيف ده.</td></tr>';
    var chips = [['all', 'الكل'], ['low', 'قرب تخلص'], ['out', 'خلص']]
      .map(function (c) { return '<button class="btn sm' + (tab === c[0] ? ' primary' : '') + '" data-dvtab="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join(' ');
    var typeOpts = TYPES.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('');
    return head('القطع والمخزون', 'كل قطعة بنوع جهازها وماركتها ونوعها (أصلي/بديل) وتكلفتها وسعرها.',
      '<button class="btn" data-go="dv-board">تذاكر الإصلاح</button>', '<span class="chip gold">' + fmt(S.units) + ' قطعة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('قيمة المخزون', money(S.stockValue), fmt(S.parts) + ' صنف · ' + fmt(S.units) + ' قطعة', 'blue') +
      kpi('قرب تخلص', fmt(S.low), 'عند حد الطلب', S.low ? 'orange' : 'green') +
      kpi('خلص', fmt(S.out), 'بيوقف إصلاح', S.out ? 'red' : 'green') +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة', 'gold') + '</div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>القطع</h2><div class="spacer"></div>' + chips + '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>القطعة</th><th>نوع الجهاز</th><th>الماركة</th><th>النوع</th><th>العدد</th><th>محجوز</th><th>متاح</th><th>التكلفة</th><th>البيع</th><th>قيمة المخزون</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>أضف قطعة</h2><div class="spacer"></div><span class="chip">بتتضاف للمخزون</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1.3fr 1fr 1fr .8fr .6fr .8fr .8fr .8fr;gap:10px;align-items:end">' +
      '<label><div class="fl">اسم القطعة</div><input class="input" id="dvPName" placeholder="تايمر غسالة سامسونج"></label>' +
      '<label><div class="fl">نوع الجهاز</div><select class="input" id="dvPType">' + typeOpts + '</select></label>' +
      '<label><div class="fl">الماركة</div><input class="input" id="dvPBrand" placeholder="سامسونج"></label>' +
      '<label><div class="fl">النوع</div><select class="input" id="dvPGrade"><option>أصلي</option><option>بديل</option></select></label>' +
      '<label><div class="fl">العدد</div><input class="input" id="dvPQty" inputmode="numeric" placeholder="2"></label>' +
      '<label><div class="fl">التكلفة</div><input class="input" id="dvPCost" inputmode="decimal" placeholder="320"></label>' +
      '<label><div class="fl">البيع</div><input class="input" id="dvPPrice" inputmode="decimal" placeholder="620"></label>' +
      '<button class="btn primary" id="dvPAdd">أضف</button></div></div>';
  }

  function viewReport() {
    var p = load(), S = stats();
    var usage = partUsage(p), top = usage.slice(0, 6), maxQ = top.length ? top[0].qty : 1;
    var bars = top.map(function (u) {
      return '<div style="margin-bottom:10px"><div style="display:flex;justify-content:space-between;font-size:11.5px"><span>' + esc(u.name) + '</span><span class="mono">' + pLabel(u.qty) + '</span></div>' +
        '<div style="height:8px;background:rgba(255,255,255,.06);border-radius:6px;margin-top:5px"><div style="height:8px;width:' + Math.round(u.qty / maxQ * 100) + '%;background:linear-gradient(90deg,#d8b778,#f0d9a8);border-radius:6px"></div></div></div>';
    }).join('') || '<div style="padding:14px;color:var(--muted);font-size:12.5px">لسه مفيش تذاكر متسلّمة تحسب منها.</div>';
    var def = defectCounts(p).slice(0, 6);
    var defRows = def.map(function (d) { return '<tr><td>' + esc(d.txt) + '</td><td class="num">' + fmt(d.n) + '</td></tr>'; }).join('')
      || '<tr><td colspan="2" style="padding:16px;color:var(--muted)">مفيش أعطال مسجلة.</td></tr>';
    var types = typeCounts(p);
    var typeRows = types.map(function (d) { return '<tr><td>' + esc(d.txt) + '</td><td class="num">' + fmt(d.n) + '</td></tr>'; }).join('')
      || '<tr><td colspan="2" style="padding:16px;color:var(--muted)">مفيش أجهزة مسجلة.</td></tr>';
    var laborShare = S.monthTotal ? Math.round(S.monthLabor / S.monthTotal * 100) : 0;
    return head('تقارير المركز', 'إيراد، مصنعية، زيارة منزلية، قطع، ضمانات — كله من تذاكرك المتسلّمة.',
      '<button class="btn" data-go="dv-board">تذاكر الإصلاح</button>', '<span class="chip">' + tWord(S.monthCount) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة متسلّمة', 'gold') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'هامش ' + (S.monthTotal ? Math.round((S.monthTotal - S.monthCost) / S.monthTotal * 100) : 0) + '%', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('مصنعية', money(S.monthLabor), laborShare + '% من الإيراد', 'blue') +
      kpi('زيارات منزلية', S.visitShare == null ? '—' : S.visitShare + '%', 'من إجمالي التذاكر' + (S.monthVisit ? ' · ' + money(S.monthVisit) + ' رسوم متسلّمة' : ''), 'orange') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أكتر القطع استهلاكًا</h2><div class="spacer"></div><span class="chip">من التذاكر المتسلّمة</span></div><div style="padding:14px">' + bars + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h2>الأعطال</h2><div class="spacer"></div><span class="chip">' + fmt(def.length) + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>العطل</th><th>عدد</th></tr></thead><tbody>' + defRows + '</tbody></table></div></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أكتر الأجهزة اللي بتجيلك</h2><div class="spacer"></div><span class="chip">' + fmt(types.length) + ' نوع</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>نوع الجهاز</th><th>عدد التذاكر</th></tr></thead><tbody>' + typeRows + '</tbody></table></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>المعادلة</h2><div class="spacer"></div><span class="chip gold">الشهر</span></div>' +
      '<div style="padding:14px;font-size:12.5px;color:var(--muted);line-height:2">قطع ' + money(S.monthTotal - S.monthLabor - S.monthVisit) + ' + مصنعية ' + money(S.monthLabor) + (S.monthVisit ? ' + رسوم زيارة ' + money(S.monthVisit) : '') + ' = إيراد ' + money(S.monthTotal) +
      '<br>تكلفة القطع ' + money(S.monthCost) + ' · المكسب ' + money(S.monthTotal - S.monthCost) + '</div></div></div>';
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
      { id: 'dv', t: 'استلام جهاز', d: 'نوع، ماركة، عطل، قطع، مصنعية', ic: '🧺', st: [[fmt(S.open), 'مفتوحة'], [fmt(S.devices), 'جهاز']] },
      { id: 'dv-board', t: 'تذاكر الإصلاح', d: 'من الاستلام لحد التسليم والضمان', ic: '🛠️', st: [[fmt(S.late), 'متأخرة'], [money(S.wip), 'قيمة الشغل']] },
      { id: 'dv-parts', t: 'القطع والمخزون', d: 'تايمرات وموتورات وكومبريسورات', ic: '⚙️', st: [[fmt(S.units), 'قطعة'], [money(S.stockValue), 'قيمة المخزون']] },
      { id: 'dv-report', t: 'التقارير', d: 'إيراد ومصنعية وأعطال وضمانات', ic: '📊', st: [[money(S.monthTotal), 'الشهر'], [money(S.monthTotal - S.monthCost), 'مكسب']] }
    ];
    var mods = cards.map(function (m, i) {
      return '<div class="mod" data-go="' + m.id + '"><div class="top"><div class="ico"><span style="font-size:18px">' + m.ic + '</span></div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">DV-' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + m.st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(p.settings.name) + '</span><span class="go">فتح ←</span></div></div>';
    }).join('');
    return head('نظرة عامة — المركز', [p.settings.name, p.settings.addr, (window.QAr ? window.QAr.date(new Date()) : '')].filter(function(x){return String(x||'').trim()}).map(esc).join(' · '),
      '<button class="btn" data-go="dv-board">تذاكر الإصلاح</button><button class="btn primary" data-go="dv">استلام جهاز</button>',
      '<span class="chip gold">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مفتوحة', fmt(S.open), fmt(S.late) + ' عدّت الميعاد', S.late ? 'red' : 'green') +
      kpi('قيمة الشغل المفتوح', money(S.wip), 'لسه ما اتحصّلش', 'blue') +
      kpi('إيراد الشهر', money(S.monthTotal), fmt(S.monthCount) + ' تذكرة', 'gold') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), 'بعد تكلفة القطع', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('ضمانات نشطة', fmt(S.warranties), 'أجهزة لسه في الضمان', S.warranties ? 'orange' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px">' +
      '<div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' + fmt(R.length) + ' تنبيه</span></div>' + alerts + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>حالة التذاكر</h2><div class="spacer"></div><span class="chip gold">تذكرة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الحالة</th><th>عدد</th><th>قيمة</th></tr></thead><tbody>' +
      COLS.map(function (st) {
        var L = p.tickets.filter(function (t) { return BUCKET[t.status] === st; });
        return '<tr><td><span class="tag ' + tagFor(st) + '">' + esc(st) + '</span></td><td class="num">' + fmt(L.length) + '</td><td class="num">' + money(L.reduce(function (a, t) { return a + tTotal(t); }, 0)) + '</td></tr>';
      }).join('') + '</tbody></table></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات المركز</h2><div class="spacer"></div><span class="chip gold">' + fmt(cards.length) + ' وحدة</span></div>' +
      '<div style="padding:14px" class="mods-grid">' + mods + '</div></div>';
  }

  /* ---------- الربط ---------- */
  function bind() {
    document.querySelectorAll('[data-dvpart]').forEach(function (b) { b.onclick = function () { addPart(this.getAttribute('data-dvpart')); }; });
    document.querySelectorAll('[data-dvrcp]').forEach(function (b) {
      b.onclick = function () { openReceipt(this.getAttribute('data-dvrcp')); };
    });
    document.querySelectorAll('[data-dvdel]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-dvdel');
        var pa = (document.querySelector('[data-dvpa="' + id + '"]') || {}).value;
        var paid = (document.querySelector('[data-dvpaid="' + id + '"]') || {}).value;
        var pm = (document.querySelector('[data-dvpm="' + id + '"]') || {}).value;
        var sg = !!(document.querySelector('[data-dvsig="' + id + '"]') || {}).checked;
        var r = deliver(id, pa, paid, pm, sg);
        if (!r.ok) { alert(r.msg); return; }
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvclaim]').forEach(function (b) {
      b.onclick = function () {
        var f = prompt('العطل اللي رجع (سيبه فاضي لو نفس العطل القديم)');
        if (f == null) return;
        var r = warrantyClaim(this.getAttribute('data-dvclaim'), f);
        if (!r.ok) { alert(r.msg || 'مش قادر أفتح مطالبة'); return; }
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvnotif]').forEach(function (b) {
      b.onclick = function () {
        var via = prompt('وسيلة الإبلاغ؟ (مكالمة / واتساب / رسالة)', 'مكالمة');
        if (via == null) return;
        addNotif(this.getAttribute('data-dvnotif'), via);
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvsign]').forEach(function (b) {
      b.onclick = function () {
        if (!confirm('العميل وقّع على نسخة الإيصال الحالية؟')) return;
        signReceipt(this.getAttribute('data-dvsign'));
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvfee]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-dvfee'), p = load();
        var t = p.tickets.filter(function (x) { return x.id === id; })[0];
        var ins = prompt('رسوم الكشف الجديدة (ج)', t ? (t.inspectionFee || 0) : 0);
        if (ins == null) return;
        var vis = prompt('رسوم الزيارة الجديدة (ج)', t ? (t.visitFee || 0) : 0);
        if (vis == null) return;
        changeFees(id, ins, vis);
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvapp]').forEach(function (b) {
      b.onclick = function () {
        var a = this.getAttribute('data-dvapp').split('|');
        if (a[1] === '1') { approveEstimate(a[0], true); }
        else {
          var why = prompt('سبب الرفض؟ (العميل مش عايز / التكلفة عالية / بيصلحها بره)', 'العميل رفض التقدير');
          if (why == null) return;
          approveEstimate(a[0], false, why);
        }
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvnew]').forEach(function (b) {
      b.onclick = function () {
        var txt = prompt('العطل الجديد اللي ظهر؟');
        if (txt == null) return;
        newFault(this.getAttribute('data-dvnew'), txt);
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvgo]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-dvgo');
        var sel = document.querySelector('[data-dvsel="' + id + '"]');
        var st = sel ? sel.value : '';
        if (!st) return;
        if (st === 'مسلّم' && !this.getAttribute('data-armed')) {
          var p0 = load(), t0 = p0.tickets.filter(function (x) { return x.id === id; })[0];
          this.setAttribute('data-armed', '1');
          this.textContent = 'تأكيد التحصيل · ' + money(t0 ? tCharge(t0) : 0);
          return;
        }
        setStatus(id, st);
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvret]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-dvret');
        var why = prompt('سبب فك الحجز؟ (مثال: العميل رفض / القطعة غلط / مفيش عطل)');
        if (why == null) return;
        releaseReservation(id, why);
        window.__qarar2.go('dv-board');
      };
    });
    document.querySelectorAll('[data-dvtab]').forEach(function (b) { b.onclick = function () { window.__dvTab = this.getAttribute('data-dvtab'); window.__qarar2.go('dv-parts'); }; });
    document.querySelectorAll('[data-dvedit]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-dvedit'), p = load();
        var x = p.parts.filter(function (q) { return q.id === id; })[0];
        if (!x) return;
        var q = prompt('عدد ' + x.name + ' في المخزون', x.qty);
        if (q == null) return;
        x.qty = Math.max(0, Number(q) || 0);
        save(p); window.__qarar2.go('dv-parts');
      };
    });
    function syncAccs() {
      var D = draft(); D.accs = D.accs || [];
      document.querySelectorAll('[data-dvaccsel]').forEach(function (sel) {
        var name = sel.getAttribute('data-dvaccsel');
        var cnt = document.querySelector('[data-dvaccount="' + name + '"]');
        var row = D.accs.filter(function (x) { return x.name === name; })[0];
        var v = sel.value;
        if (!row) { row = { name: name, count: 1, kind: 'أصلي', missing: true }; D.accs.push(row); }
        row.missing = v === 'مش موجود';
        row.kind = row.missing ? '' : v;
        row.count = Math.max(0, Number(cnt && cnt.value) || 0);
      });
    }
    document.querySelectorAll('[data-dvaccsel]').forEach(function (sel) { sel.onchange = syncAccs; });
    document.querySelectorAll('[data-dvaccount]').forEach(function (inp) { inp.onchange = syncAccs; });
    syncAccs();
    var PH = $('dvPhoto');
    if (PH) PH.onchange = function () {
      var files = Array.prototype.slice.call(this.files || []).slice(0, 3 - (draft().photos || []).length);
      files.forEach(function (f) {
        var rd = new FileReader();
        rd.onload = function () {
          var img = new Image();
          img.onload = function () {
            var c = document.createElement('canvas'), sc = Math.min(1, 520 / Math.max(img.width, img.height));
            c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            var D2 = draft(); D2.photos = D2.photos || [];
            D2.photos.push({ data: c.toDataURL('image/jpeg', 0.72), ts: new Date().toISOString() });
            if (D2.photos[0]) D2.photo = D2.photos[0].data;
            var prev = $('dvPhotoPrev');
            if (prev) prev.innerHTML = D2.photos.map(function (ph, i) {
              return '<div style="display:inline-block;width:31%;margin:4px 1% 0 0;vertical-align:top"><img src="' + ph.data + '" style="width:100%;height:64px;object-fit:cover;border-radius:8px;border:1px solid var(--border)"><div style="font-size:9.5px;color:var(--text-3)">' + esc(ar(ph.ts)) + '</div></div>';
            }).join('');
          };
          img.src = rd.result;
        };
        rd.readAsDataURL(f);
      });
    };
    var SV = $('dvService');
    if (SV) SV.onchange = function () { draft().service = this.value; paintTot(); };
    paintLines();
    var H = $('dvHours');
    if (H) H.onchange = function () { draft().hours = Math.max(0, Number(this.value) || 0); paintTot(); };
    var O = $('dvOpen');
    if (O) O.onclick = function () {
      var D = draft();
      D.type = ($('dvType') || {}).value || D.type; D.brand = ($('dvBrand') || {}).value || '';
      D.serial = ($('dvSerial') || {}).value || ''; D.customer = ($('dvCust') || {}).value || '';
      D.phone = ($('dvPhone') || {}).value || ''; D.address = ($('dvAddr') || {}).value || '';
      D.defect = ($('dvDefect') || {}).value || ''; D.complaint = ($('dvComplaint') || {}).value || '';
      D.cond = ($('dvCond') || {}).value || 'جيد'; D.power = ($('dvPower') || {}).value || 'بيشتغل بعطل';
      D.powerNote = ($('dvPowerNote') || {}).value || ''; D.tech = ($('dvTech') || {}).value || '';
      D.feesPaid = ($('dvFeesPaid') || {}).value || 'هتتدفع'; D.cap = ($('dvCap') || {}).value || '';
      D.oldPart = ($('dvOldPart') || {}).value || 'ترجع للعميل'; D.feeDeduct = !!($('dvFeeDeduct') || {}).checked;
      D.note = ($('dvNote') || {}).value || ''; D.hours = Number(($('dvHours') || {}).value) || 0;
      D.service = ($('dvService') || {}).value || 'ورشة';
      var r = openTicket(), m = $('dvMsg');
      if (!r.ok) { if (m) m.textContent = r.msg; return; }
      window.__qarar2.go('dv-board');
    };
    var A = $('dvPAdd');
    if (A) A.onclick = function () {
      var p = load(), nm = ($('dvPName').value || '').trim();
      if (!nm) { $('dvPName').focus(); return; }
      p.parts.push({ id: uid('PT'), name: nm, sku: '—', type: ($('dvPType') || {}).value || TYPES[0], brand: ($('dvPBrand').value || '—').trim(), grade: $('dvPGrade').value,
        qty: Math.max(0, Number($('dvPQty').value) || 0), cost: Number($('dvPCost').value) || 0, price: Number($('dvPPrice').value) || 0, minQty: 1 });
      save(p); window.__qarar2.go('dv-parts');
    };
  }

  window.QDevices = { render: function (r) { return r === 'board' ? viewBoard() : r === 'parts' ? viewParts() : r === 'report' ? viewReport() : viewIntake(); },
    bind: bind, stats: stats, rules: rules, load: load, save: save, viewHub: viewHub, openTicket: openTicket, setStatus: setStatus, draft: draft, addPart: addPart, approveEstimate: approveEstimate, deliver: deliver, warrantyClaim: warrantyClaim, storageFee: storageFee, overCap: overCap, addNotif: addNotif, signReceipt: signReceipt, changeFees: changeFees,
    openReceipt: openReceipt,
    receiptGate: function (id) { var p = load(); return receiptGate(p, p.tickets.filter(function (x) { return x.id === id; })[0]); } };
})();
