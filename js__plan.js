/* QARAR 2 — ربط إكسل + خطة الشهر: تحليل الملف، الحل الأمثل تحت الميزانية، وسبب لكل بند */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function norm(s) {
    return String(s || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[0-9]/g, function (d) { return String('0123456789'.indexOf(d)); })
      .replace(/\s+/g, ' ').trim();
  }

  var COLMAP = {
    name: ['اسم الصنف', 'الصنف', 'اسم المنتج', 'المنتج', 'البيان', 'item', 'product', 'name', 'sku name', 'description'],
    sold: ['الكمية المباعة', 'مبيعات', 'الكمية', 'كمية', 'عدد', 'sold', 'qty', 'quantity', 'units', 'sales qty'],
    stock: ['المخزون', 'الرصيد', 'المتاح', 'stock', 'on hand', 'onhand', 'balance', 'qty on hand'],
    cost: ['التكلفة', 'سعر الشراء', 'سعر التكلفة', 'cost', 'unit cost', 'purchase price'],
    price: ['سعر البيع', 'سعر', 'البيع', 'price', 'sell price', 'retail'],
    lead: ['مهلة', 'مدة التوريد', 'lead', 'lead time', 'days to deliver'],
    supplier: ['المورد', 'supplier', 'vendor'],
    expiry: ['تاريخ الانتهاء', 'تاريخ الصلاحية', 'الصلاحية', 'الانتهاء', 'ينتهي', 'expiry', 'expiry date', 'exp date', 'exp', 'best before', 'use by']
  };
  function pickCol(headers, keys) {
    var H = headers.map(norm);
    for (var k = 0; k < keys.length; k++) {
      var want = norm(keys[k]);
      for (var i = 0; i < H.length; i++) {
        if (H[i] === want) return i;
      }
    }
    for (var k2 = 0; k2 < keys.length; k2++) {
      var w2 = norm(keys[k2]);
      for (var j = 0; j < H.length; j++) { if (H[j].indexOf(w2) > -1) return j; }
    }
    return -1;
  }
  /* صلاحية من ملف: رقم صغير = أيام فاضلة، رقم كبير = تاريخ إكسل، نص = تاريخ (Origin) */
  function expiryDaysLeft(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) {
      if (isNaN(v.getTime())) return null;
      var t0 = new Date(new Date().toDateString());
      return Math.floor((new Date(v.getFullYear(), v.getMonth(), v.getDate()) - t0) / 86400000);
    }
    var n = Number(v);
    if (typeof v === 'number' && n > 20000 && n < 80000) {
      return expiryDaysLeft(new Date(Date.UTC(1899, 11, 30) + Math.round(n) * 86400000));
    }
    if (isFinite(n) && String(v).trim() !== '' && n < 20000) return Math.floor(n);
    var s = String(v).trim(), m, d = null;
    if ((m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/))) d = new Date(+m[1], +m[2] - 1, +m[3]);
    else if ((m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/))) { var y = +m[3]; if (y < 100) y += 2000; d = new Date(y, +m[2] - 1, +m[1]); }
    else { var t = Date.parse(s); if (isFinite(t)) d = new Date(t); }
    return d ? expiryDaysLeft(d) : null;
  }
  function num(v) {
    if (typeof v === 'number') return v;
    var s = String(v == null ? '' : v).replace(/[0-9]/g, function (d) { return String('0123456789'.indexOf(d)); })
      .replace(/[^\d.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }

  function tableFromAoa(aoa) {
    if (!aoa || !aoa.length) return null;
    var headerIdx = -1, best = -1;
    for (var i = 0; i < Math.min(aoa.length, 8); i++) {
      var cells = aoa[i].map(norm);
      var score = 0;
      Object.keys(COLMAP).forEach(function (k) { if (pickCol(cells, COLMAP[k]) > -1) score++; });
      if (score > best) { best = score; headerIdx = i; }
    }
    if (headerIdx < 0 || best < 2) { headerIdx = 0; }
    var headers = (aoa[headerIdx] || []).map(function (h) { return String(h == null ? '' : h); });
    var idx = {
      name: pickCol(headers, COLMAP.name), sold: pickCol(headers, COLMAP.sold), stock: pickCol(headers, COLMAP.stock),
      cost: pickCol(headers, COLMAP.cost), price: pickCol(headers, COLMAP.price),
      lead: pickCol(headers, COLMAP.lead), supplier: pickCol(headers, COLMAP.supplier),
      expiry: pickCol(headers, COLMAP.expiry)
    };
    var rows = [];
    for (var r = headerIdx + 1; r < aoa.length; r++) {
      var row = aoa[r];
      if (!row) continue;
      var name = idx.name > -1 ? String(row[idx.name] == null ? '' : row[idx.name]).trim() : '';
      if (!name) continue;
      rows.push({
        name: name,
        sold: idx.sold > -1 ? num(row[idx.sold]) : 0,
        stock: idx.stock > -1 ? num(row[idx.stock]) : 0,
        cost: idx.cost > -1 ? num(row[idx.cost]) : 0,
        price: idx.price > -1 ? num(row[idx.price]) : 0,
        lead: idx.lead > -1 && String(row[idx.lead] == null ? '' : row[idx.lead]).trim() !== ''
          ? Math.max(0, num(row[idx.lead])) : null,
        leadSource: idx.lead > -1 && String(row[idx.lead] == null ? '' : row[idx.lead]).trim() !== ''
          ? 'من عمود المهلة في الملف' : '',
        supplier: idx.supplier > -1 ? String(row[idx.supplier] || '') : '',
        expiry: idx.expiry > -1 ? row[idx.expiry] : null,
        expiryDays: idx.expiry > -1 ? expiryDaysLeft(row[idx.expiry]) : null
      });
    }
    return { headers: headers, idx: idx, rows: rows };
  }

  function parseFile(file) {
    return new Promise(function (res, rej) {
      var name = (file.name || '').toLowerCase();
      var rd = new FileReader();
      if (name.slice(-4) === '.csv' || name.slice(-4) === '.txt') {
        rd.onload = function () {
          var txt = String(rd.result || '');
          var lines = txt.split(/\r?\n/).filter(function (l) { return l.trim(); });
          var sep = (lines[0].match(/;/g) || []).length > (lines[0].match(/,/g) || []).length ? ';' : ',';
          var aoa = lines.map(function (l) { return l.split(sep).map(function (c) { return c.replace(/^"|"$/g, '').trim(); }); });
          res(tableFromAoa(aoa));
        };
        rd.onerror = function () { rej(new Error('مش قادر أقرا الملف.')); };
        rd.readAsText(file, 'utf-8');
      } else {
        if (typeof XLSX === 'undefined') { window.QEnsureXLSX().then(function () { parseFile(file).then(res, rej); }, function () { rej(new Error('مقدرناش نحمّل مكتبة xlsx. ارفع CSV أو اتأكد من النت أول مرة.')); }); return; }
        rd.onload = function () {
          try {
            var wb = XLSX.read(new Uint8Array(rd.result), { type: 'array' });
            var ws = wb.Sheets[wb.SheetNames[0]];
            var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, blankrows: false });
            res(tableFromAoa(aoa));
          } catch (e) { rej(new Error('الملف مش مقروء كـExcel.')); }
        };
        rd.onerror = function () { rej(new Error('مش قادر أقرا الملف.')); };
        rd.readAsArrayBuffer(file);
      }
    });
  }

  var HORIZON = 30, SAFETY = 14;

  function analyze(rows, budget, periodDays, opts) {
    opts = opts || {};
    var capacity = Math.max(0, Math.floor(Number(opts.capacity) || 0)); /* سعة رف/مخزن بالوحدة، 0 = بلا سقف */
    budget = Math.max(0, num(budget));
    var t0 = performance.now();
    var days = periodDays > 0 ? periodDays : 30;
    rows = rows || [];
    var mapped = rows.map(function (r) {
      /* a15: lead غير موجودة كانت NaN تقفل كل الأصناف، وdaily المخزنة صفر
         لأصناف الكاشير. هنا: مدة من الصنف/المورد/افتراضي معلّم، ومبيعات
         من sold المحسوبة من dailyCalc في shopRows، وناقص بالاسم. */
      var leadMissing = !(r.lead != null && r.lead !== '' && isFinite(Number(r.lead)));
      var lead = leadMissing ? 7 : Math.max(0, Number(r.lead));
      var leadSource = r.leadSource || (leadMissing
        ? 'افتراضي معلّم 7 يوم (مفيش مدة على الصنف ولا المورد) — سجّل مدة المورد لتصحيحها'
        : 'من الصنف/الملف');
      var sold = Math.max(0, num(r.sold)), stock = Math.max(0, num(r.stock));
      var daily = sold > 0 ? sold / days : 0;
      var cover = daily > 0 ? stock / daily : 999;
      var target = (lead + SAFETY) * daily;
      var needBeforeCaps = Math.max(0, Math.ceil(target - stock));
      var expiryDays = r.expiryDays != null && isFinite(Number(r.expiryDays)) ? Math.max(0, Number(r.expiryDays))
        : r.expiryDaysCalc != null && isFinite(Number(r.expiryDaysCalc)) ? Math.max(0, Number(r.expiryDaysCalc))
        : r.expiry != null ? (function () { var e = expiryDaysLeft(r.expiry); return e == null ? null : Math.max(0, e); })() : null;
      /* سقف DIOS الموحد: يتباع في نافذة الصلاحية ناقص مخزون.
         خصم lead مرة تانية (exp-lead) خالف الذهبي 18 وحاسبة إعادة الطلب. */
      var expiryCap = expiryDays == null ? null
        : Math.max(0, Math.floor(daily * expiryDays) - stock);
      var need = expiryCap == null ? needBeforeCaps : Math.min(needBeforeCaps, expiryCap);
      var priceAssumed = !(num(r.price) > 0) && num(r.cost) > 0;
      var margin = Math.max(0, (r.price || r.cost * 1.25) - r.cost);
      var missing = [];
      if (!(num(r.cost) > 0)) missing.push({ key: 'cost', label: 'تكلفة الشراء', step: 'اكتب تكلفة شراء الوحدة على الصنف من شاشة المخزون' });
      if (!(sold > 0)) missing.push({ key: 'sales', label: 'مبيعات الفترة أو معدل بيع/يوم', step: 'سجّل فواتير بيع للصنف أو اكتب معدل بيع/يوم عليه' });
      if (r.stock == null || r.stock === '') missing.push({ key: 'stock', label: 'المخزون الحالي', step: 'اكتب رصيد الصنف من شاشة المخزون/الجرد' });
      if (!(num(r.price) > 0)) missing.push({ key: 'price', label: 'سعر البيع', step: 'اكتب سعر بيع الوحدة — من غيره الهامش افتراضي معلّم مش حقيقي' });
      var rop = daily * lead + 7 * daily;
      /* معادلة الاحتياج بوحدتها: طلب الفترة + أمان − مخزون = احتياج.
         شكل بيانات الملف ما فيهوش وارد/أوامر مفتوحة، فمفيش بند وارد مخترع. */
      var periodDemand = daily * lead, safetyUnits = daily * SAFETY;
      var r1 = function (v) { return Math.round(v * 10) / 10; };
      return { name: r.name, id: r.id || null, sold: sold, stock: stock, cost: num(r.cost), price: num(r.price), lead: lead,
        leadSource: leadSource, leadIsDefault: leadMissing,
        supplier: r.supplier || '', daily: daily, dailyUnit: 'وحدة/يوم', cover: cover, need: need,
        needBeforeCaps: needBeforeCaps, expiryDays: expiryDays, expiryCap: expiryCap,
        cappedByExpiry: expiryCap != null && need < needBeforeCaps,
        reorderPoint: Math.round(rop * 100) / 100, missing: missing, priceAssumed: priceAssumed,
        margin: margin,
        periodDemand: periodDemand, safetyUnits: safetyUnits,
        needEquation: { unit: 'وحدة', dailyUnit: 'وحدة/يوم', daily: daily, periodDays: lead,
          safetyDays: SAFETY, periodDemand: periodDemand, safetyStock: safetyUnits,
          stock: stock, onOrder: 0, need: need,
          text: 'طلب الفترة ' + r1(periodDemand) + ' وحدة (' + r1(daily) + ' وحدة/يوم × ' + lead +
            ' يوم مهلة) + أمان ' + r1(safetyUnits) + ' وحدة (' + SAFETY + ' يوم) − مخزون ' +
            r1(stock) + ' وحدة = احتياج ' + needBeforeCaps + ' وحدة' +
            (expiryCap != null && need < needBeforeCaps ? '، وسقف الصلاحية (' + expiryDays + ' يوم) نزّله لـ' + need + ' وحدة' : '') },
        value: need * margin, buyCost: need * r.cost };
    });
    /* تشخيص صريح لحالات الفراغ الثلاث: لا أصناف أصلًا / أصناف ببيانات ناقصة
       أو بلا احتياج / ميزانية أقل من أرخص احتياج فعلي. من غيره كانت الرسالة
       تقول «أرخص صنف 0ج» عند صفر أصناف. */
    var diag = { totalRows: rows.length, eligible: 0, noCost: 0, noNeed: 0, noMargin: 0,
      missingPrice: 0, noSales: 0, covered: 0, leadDefault: 0, expiryCapped: 0, expiryFull: 0 };
    mapped.forEach(function (i) {
      if (!(i.price > 0)) diag.missingPrice++;
      if (i.leadIsDefault) diag.leadDefault++;
      if (i.cappedByExpiry) diag.expiryCapped++;
      if (!(i.cost > 0)) diag.noCost++;
      else if (!(i.sold > 0)) { diag.noSales++; diag.noNeed++; }
      else if (!(i.need > 0)) {
        diag.noNeed++;
        if (i.expiryCap === 0 && i.needBeforeCaps > 0) diag.expiryFull++; else diag.covered++;
      }
      else if (!(i.margin > 0)) diag.noMargin++;
      else diag.eligible++;
    });
    var excludedRows = mapped.filter(function (i) {
      return !(i.cost > 0 && i.need > 0 && i.margin > 0);
    }).map(function (i) {
      var why = !(i.cost > 0) ? 'محتاج بيانات: تكلفة الشراء — اكتبها على الصنف من شاشة المخزون'
        : !(i.sold > 0) ? 'محتاج بيانات: مبيعات الفترة أو معدل بيع/يوم — سجّل فاتورة بيع أو اكتب المعدل على الصنف'
        : i.expiryCap === 0 && i.needBeforeCaps > 0
          ? 'مفيش شراء سليم: المخزون عند/فوق سقف الصلاحية (' + i.expiryDays + ' يوم) — أي شراء الآن هالك متوقع'
        : !(i.need > 0) ? 'مخزونه يغطي مهلة التوريد + 14 يوم أفق تغطية بمعدل بيعه الحالي — مفيش شراء مطلوب'
        : 'هامشه صفر أو سالب بسعر البيع الحالي — ارفع السعر أو قلّل التكلفة قبل الشراء';
      return { name: i.name, id: i.id, stock: i.stock, sold: i.sold, daily: i.daily,
        lead: i.lead, leadSource: i.leadSource, supplier: i.supplier, need: i.need,
        needBeforeCaps: i.needBeforeCaps, expiryCap: i.expiryCap, missing: i.missing, why: why };
    });
    var items = mapped.filter(function (i) { return i.cost > 0 && i.need > 0 && i.margin > 0; });

    /* ترتيب ثابت بالتكلفة ثم الاسم: التعادل ما يتحلش بترتيب الملف (Origin) */
    items.sort(function (a, b) {
      if (a.cost !== b.cost) return a.cost - b.cost;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    var spaceLog = 0;
    items.forEach(function (i) { spaceLog += Math.log10(i.need + 1); });

    /* bounded knapsack (binary splitting) — أقصى ربح تحت الميزانية.
       الخانات محدودة عشان موبايل ضعيف: خطوة الخانة بتكبر مع الميزانية وعدد
       الأصناف، وتقريب التكلفة لفوق فالخطة عمرها ما تتعدى الميزانية (Origin). */
    var maxBuckets = Math.max(1500, Math.min(14000, Math.floor(25000000 / Math.max(1, items.length * 7))));
    var step = Math.max(1, Math.round(budget / 60000));
    if (Math.floor(budget / step) > maxBuckets) step = Math.max(1, Math.ceil(budget / maxBuckets));
    var cap = Math.floor(budget / step);
    var chunks = [];
    items.forEach(function (it, ix) {
      var c = Math.max(1, Math.ceil(it.cost / step));
      var q = Math.min(it.need, Math.floor(cap / c));
      var k = 1;
      while (q > 0) {
        var tk = Math.min(k, q);
        chunks.push({ i: ix, t: tk, w: c * tk, val: it.margin * tk });
        q -= tk; k *= 2;
      }
    });
    /* قرارات DP بت واحد لكل (قطعة، خانة) — 1/8 ذاكرة مصفوفة لكل قطعة (Origin) */
    var stride = cap + 1;
    var bits = new Uint8Array(((chunks.length * stride) + 7) >> 3);
    var dp = new Float64Array(stride);
    for (var ci = 0; ci < chunks.length; ci++) {
      var ch = chunks[ci];
      if (ch.w > cap) continue;
      var base = ci * stride;
      for (var b = cap; b >= ch.w; b--) {
        var cand = dp[b - ch.w] + ch.val;
        if (cand > dp[b] + 1e-9) { dp[b] = cand; var pp = base + b; bits[pp >> 3] |= (1 << (pp & 7)); }
      }
    }
    var bestB = 0;
    for (var b2 = 1; b2 <= cap; b2++) if (dp[b2] > dp[bestB]) bestB = b2;
    var qty = new Array(items.length).fill(0);
    var bb = bestB;
    for (var cj = chunks.length - 1; cj >= 0; cj--) {
      var pj = cj * stride + bb;
      if (bits[pj >> 3] & (1 << (pj & 7))) { qty[chunks[cj].i] += chunks[cj].t; bb -= chunks[cj].w; }
    }

    /* سعة تخزينية + ملء باقي الميزانية بوحدات حقيقية بالأولوية (ربح/جنيه،
       تعادل بالتكلفة ثم الاسم) — الخانات الخشنة ما تسيبش فلوس نايمة (Origin) */
    var needUnits = items.reduce(function (a, it) { return a + it.need; }, 0);
    var capHit = false;
    var prio = items.map(function (it, ix) { return ix; }).sort(function (a, b) {
      var ra = items[a].margin / items[a].cost, rb = items[b].margin / items[b].cost;
      if (Math.abs(rb - ra) > 1e-12) return rb - ra;
      if (items[a].cost !== items[b].cost) return items[a].cost - items[b].cost;
      return items[a].name < items[b].name ? -1 : (items[a].name > items[b].name ? 1 : 0);
    });
    if (capacity > 0 && qty.reduce(function (a, q) { return a + q; }, 0) > capacity) {
      capHit = true;
      var leftU = capacity, leftB = budget, nq = new Array(items.length).fill(0);
      prio.forEach(function (ix) {
        if (leftU <= 0) return;
        var it2 = items[ix], q2 = Math.min(qty[ix], leftU, Math.floor(leftB / it2.cost));
        if (q2 <= 0) return;
        nq[ix] = q2; leftU -= q2; leftB -= q2 * it2.cost;
      });
      qty = nq;
    }
    var spentExact = 0, unitsExact = 0;
    items.forEach(function (it, ix) { spentExact += qty[ix] * it.cost; unitsExact += qty[ix]; });
    var leftB2 = budget - spentExact, pass = 0, changed = true;
    while (changed && pass++ < 20 && leftB2 > 0) {
      changed = false;
      for (var pi = 0; pi < prio.length; pi++) {
        var ix2 = prio[pi], it3 = items[ix2];
        if (qty[ix2] >= it3.need || it3.cost > leftB2) continue;
        if (capacity > 0 && unitsExact >= capacity) break;
        var add = Math.min(it3.need - qty[ix2], Math.floor(leftB2 / it3.cost));
        if (capacity > 0) add = Math.min(add, capacity - unitsExact);
        if (add > 0) { qty[ix2] += add; leftB2 -= add * it3.cost; unitsExact += add; changed = true; }
      }
    }
    var plan = items.map(function (it, ix) {
      var q = qty[ix], cost = q * it.cost;
      /* تغطية «بعد» بتشمل الشراء المقترح فعلًا: (مخزون + شراء) ÷ معدل يومي.
         «مغطى/كامل» بس لما الشراء >= الاحتياج؛ أي شراء موجب أقل من
         الاحتياج جزئي صراحة بنسبة ومتبقي وسبب، مش «مدرج/اتغطى». */
      var after = it.daily > 0 ? (it.stock + q) / it.daily : 999;
      var pct = it.need > 0 ? Math.round(q / it.need * 100) : null;
      var shortfall = Math.max(0, it.need - q);
      var status = q >= it.need && it.need > 0 ? 'full' : (q > 0 ? 'partial' : 'none');
      var label = status === 'full' ? 'مغطى بالكامل' : (status === 'partial' ? 'جزئي' : 'مستبعد');
      var coverTxt = 'تغطية بعد الشراء (مخزون ' + fmt(it.stock) + ' + شراء مقترح ' + fmt(q) +
        ') ÷ ' + (Math.round(it.daily * 100) / 100) + ' وحدة/يوم = ' +
        (after > 200 ? '—' : Math.round(after) + ' يوم') + ' (قبل الشراء ' +
        (it.cover > 200 ? '—' : Math.round(it.cover) + ' يوم') + ')';
      var reason = status === 'full'
        ? 'مغطى بالكامل: شراء ' + fmt(q) + ' من احتياج ' + fmt(it.need) + ' وحدة (' + pct +
          '٪)، متبقي 0 — الاحتياج من مهلة ' + it.lead + ' يوم + ' + SAFETY + ' يوم أفق تغطية (غير أمان نقطة إعادة الطلب 7 أيام) ناقص المخزون؛ ' + coverTxt
        : status === 'partial'
        ? 'جزئي مش مغطى بالكامل: شراء ' + fmt(q) + ' من احتياج ' + fmt(it.need) + ' وحدة (' + pct +
          '٪)، متبقي ' + fmt(shortfall) + ' وحدة — السبب: الميزانية الحالية وأولوية المردود بين الأصناف ما كفّوش الاحتياج كله؛ ' + coverTxt
        : 'مستبعد: شراء 0 من احتياج ' + fmt(it.need) + ' وحدة (0٪)، متبقي ' + fmt(shortfall) +
          ' وحدة — السبب: مردوده ' + money(it.value) + ' مش أعلى أولوية تحت الميزانية الحالية؛ ' + coverTxt;
      reason += ' · اطلب النهاردة من ' + (it.supplier ? '«' + it.supplier + '»' : 'مورد غير مربوط (اربطه قبل أمر الشراء)') +
        ' والوصول المتوقع بعد ' + it.lead + ' يوم (' + it.leadSource + ')' +
        (it.cappedByExpiry ? ' · سقف الصلاحية ' + it.expiryDays + ' يوم نزّل الاحتياج من ' + it.needBeforeCaps + ' لـ' + it.need : '') +
        (it.priceAssumed ? ' · سعر البيع ناقص فالهامش افتراضي معلّم (تكلفة×1.25) مش حقيقي' : '');
      return { name: it.name, id: it.id, need: it.need, needBeforeCaps: it.needBeforeCaps,
        expiryCap: it.expiryCap, expiryDays: it.expiryDays, cappedByExpiry: it.cappedByExpiry,
        reorderPoint: it.reorderPoint, lead: it.lead, leadSource: it.leadSource,
        leadIsDefault: it.leadIsDefault, supplier: it.supplier, missing: it.missing,
        priceAssumed: it.priceAssumed,
        qty: q, cost: cost, stock: it.stock,
        coverBefore: it.cover, coverAfter: after, reason: reason, margin: q * it.margin,
        daily: it.daily, dailyUnit: it.dailyUnit, needEquation: it.needEquation,
        coverageStatus: status, coverageLabel: label,
        quantityCoveragePct: pct, quantityShortfall: shortfall };
    });
    var totalCost = plan.reduce(function (a, p) { return a + p.cost; }, 0);
    var totalMargin = plan.reduce(function (a, p) { return a + p.margin; }, 0);
    /* covered = مغطى بالكامل بس (شراء >= احتياج)؛ الجزئي والمستبعد منفصلين */
    var covered = plan.filter(function (p) { return p.coverageStatus === 'full'; }).length;
    var partialCovered = plan.filter(function (p) { return p.coverageStatus === 'partial'; }).length;
    var excluded = plan.filter(function (p) { return p.coverageStatus === 'none'; }).length;
    var included = plan.filter(function (p) { return p.qty > 0; }).length;
    var ms = performance.now() - t0;

    // real beat %: random feasible plans
    var N = 10000, better = 0, rnd = (function (s) { return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })(42);
    for (var t = 0; t < N; t++) {
      var tot = 0, val = 0;
      for (var z = 0; z < items.length; z++) {
        var it2 = items[z];
        var qq = Math.floor(rnd() * (it2.need + 1));
        var cst = qq * it2.cost;
        if (tot + cst > budget) continue;
        tot += cst; val += qq * it2.margin;
      }
      if (val < totalMargin) better++;
    }
    var beat = Math.round((better / N) * 1000) / 10;
    var minCost = items.length ? Math.min.apply(null, items.map(function (i) { return i.cost; })) : 0;
    return { items: items.length, totalRows: rows.length, diag: diag, excludedRows: excludedRows,
      cashLeft: Math.round((num(budget) - totalCost) * 100) / 100,
      minCost: minCost, plan: plan.sort(function (a, b) { return b.cost !== a.cost ? b.cost - a.cost : (a.name < b.name ? -1 : (a.name > b.name ? 1 : 0)); }), totalCost: totalCost,
      totalMargin: totalMargin, covered: covered, fullCovered: covered, partialCovered: partialCovered,
      excluded: excluded, included: included, capacity: capacity, capacityHit: capHit, needUnits: needUnits,
      planUnits: plan.reduce(function (a, p) { return a + p.qty; }, 0),
      ms: ms, spaceLog: spaceLog, beat: beat, samples: N, step: step };
  }

  /* صفوف بيانات المحل بمصادرها الحقيقية — a15 كان هنا: sold من i.daily
     المخزنة (صفر لأصناف الكاشير) وlead من i.lead الخام (غير موجودة = NaN)
     فكل الأصناف «محتاج بيانات» وكمية «—» رغم مبيعات. الصح: QD.metrics
     بيحسب dailyCalc (مبيعات 30 يوم صافي مرتجع ÷30) وleadCalc (صنف/مورد)
     وexpiryDaysCalc، وبنقراهم هنا مع بدائل مسماة وافتراضي معلّم في analyze. */
  function shopRows(D) {
    D = D || {};
    try { if (window.QD && window.QD.metrics) window.QD.metrics(D); } catch (e) {}
    var supLead = {};
    (D.suppliers || []).forEach(function (sp) {
      if (sp && sp.lead != null && sp.lead !== '' && isFinite(Number(sp.lead))) {
        if (sp.id != null) supLead[String(sp.id)] = Number(sp.lead);
        if (sp.name != null) supLead[String(sp.name)] = Number(sp.lead);
      }
    });
    return (D.items || []).map(function (i) {
      var daily = i.dailyCalc != null && isFinite(Number(i.dailyCalc)) ? Number(i.dailyCalc)
        : num(i.daily);
      var lead = null, leadSource = '';
      if (i.lead != null && i.lead !== '' && isFinite(Number(i.lead))) {
        lead = Number(i.lead); leadSource = 'من الصنف نفسه';
      } else if (i.leadCalc != null && isFinite(Number(i.leadCalc))) {
        lead = Number(i.leadCalc); leadSource = i.leadSource || 'محسوبة من الصنف/المورد';
      } else if (supLead[String(i.supplier)] != null) {
        lead = supLead[String(i.supplier)]; leadSource = 'من المورد «' + i.supplier + '»';
      } else if (supLead[String(i.supplierId)] != null) {
        lead = supLead[String(i.supplierId)]; leadSource = 'من المورد';
      } else {
        var links = Array.isArray(i.supplierLinks) ? i.supplierLinks : [];
        for (var k = 0; k < links.length; k++) {
          if (links[k] && links[k].lead != null && isFinite(Number(links[k].lead))) {
            lead = Number(links[k].lead);
            leadSource = 'من رابط المورد' + (links[k].name ? ' «' + links[k].name + '»' : '');
            if (links[k].primary) break;
          }
        }
      }
      return { id: i.id, name: i.name, sold: Math.round(daily * 30 * 100) / 100,
        stock: i.stock, cost: i.cost, price: i.price, lead: lead, leadSource: leadSource,
        supplier: i.supplier || i.supplierId || '',
        expiryDays: i.expiryDaysCalc != null ? i.expiryDaysCalc
          : i.expiryDays != null ? i.expiryDays
          : typeof i.expiry === 'number' ? i.expiry : null };
    });
  }
  function excludedHtml(res) {
    var ex = (res && res.excludedRows) || [];
    if (!ex.length) return '';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>أصناف بره الخطة — ليه بالاسم</h2>' +
      '<div class="spacer"></div><span class="chip">' + fmt(ex.length) + ' صنف</span></div>' +
      '<div style="padding:12px 14px;font-size:12.5px;line-height:1.9">' +
      ex.slice(0, 12).map(function (r) {
        return '<div><b>' + esc(r.name) + '</b> — ' + esc(r.why) +
          ' <span style="color:var(--dim)">(مخزون ' + fmt(r.stock) + ' · مبيعات فترة ' + fmt(r.sold) +
          ' · توريد ' + fmt(r.lead) + ' يوم: ' + esc(r.leadSource) + ')</span></div>';
      }).join('') +
      (ex.length > 12 ? '<div style="color:var(--dim)">و' + fmt(ex.length - 12) + ' صنف تاني بنفس التشخيص في البيانات.</div>' : '') +
      '</div></div>';
  }

  function renderImport() {
    var D = (window.QD && window.QD.load && window.QD.load()) || {};
    var M = (window.QD && window.QD.metrics ? window.QD.metrics(D) : {}) || {};
    return '<div class="panel"><div class="panel-head"><h2>1) ارفع ملف الشهر</h2><div class="spacer"></div><span class="chip">xlsx · csv</span></div>' +
      '<div style="padding:18px">' +
      '<div id="drop" style="border:1px dashed var(--line2);border-radius:10px;padding:26px;text-align:center;cursor:pointer;transition:.15s">' +
      '<div class="mono" style="margin-bottom:8px">اسحب الملف هنا</div>' +
      '<div style="font-size:14px;margin-bottom:4px">اسحب ملف الشهر هنا أو اضغط للاختيار</div>' +
      '<div class="tiny" style="color:var(--dim);font-size:11.5px">الأعمدة المفهومة: اسم الصنف، الكمية المباعة، المخزون، التكلفة، سعر البيع، المهلة، المورد، تاريخ الصلاحية</div>' +
      '<input type="file" id="file" accept=".xlsx,.xls,.csv" style="display:none">' +
      '</div>' +
      '<div id="fileState" style="margin-top:12px;color:var(--muted);font-size:12.5px">مفيش ملف مرفوع. تقدر تجرب على بيانات المحل الحالية كأنها ملف.</div>' +
      '<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;align-items:flex-end">' +
      '<div class="field" style="margin:0"><label>ميزانية الشهر (ج)</label><input class="input" id="budget" type="number" value="' + Math.round(Math.max(20000, num(M.cash))) + '" style="width:180px"></div>' +
      '<div class="field" style="margin:0"><label>أيام الفترة في الملف</label><input class="input" id="period" type="number" value="30" style="width:140px"></div>' +
      '<div class="field" style="margin:0"><label>سعة الرف/المخزن (وحدة، 0 = بلا سقف)</label><input class="input" id="shelf" type="number" min="0" value="0" style="width:190px"></div>' +
      '<button class="btn primary" id="btnPlan">احسب أحسن خطة</button>' +
      '<button class="btn" id="btnDemo">استخدم بيانات المحل</button>' +
      '</div></div></div>' +
      '<div id="planOut"></div>';
  }

  function planTable(res, budget) {
    var rows = res.plan.map(function (p) {
      var status = p.coverageStatus || (p.qty >= p.need && p.need > 0 ? 'full' : (p.qty > 0 ? 'partial' : 'none'));
      var pct = p.quantityCoveragePct != null ? p.quantityCoveragePct : (p.need > 0 ? Math.round(p.qty / p.need * 100) : 0);
      var shortfall = p.quantityShortfall != null ? p.quantityShortfall : Math.max(0, p.need - p.qty);
      var cls = status === 'full' ? 'ok' : (status === 'partial' ? 'warn' : '');
      var tag = status === 'full'
        ? 'مغطى بالكامل ' + fmt(p.qty) + '/' + fmt(p.need) + ' (' + pct + '٪)'
        : status === 'partial'
        ? 'جزئي ' + fmt(p.qty) + '/' + fmt(p.need) + ' (' + pct + '٪) · متبقي ' + fmt(shortfall)
        : 'مستبعد 0/' + fmt(p.need) + ' (0٪) · متبقي ' + fmt(shortfall);
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + fmt(p.need) + '</td><td class="num"><b>' + fmt(p.qty) + '</b></td>' +
        '<td class="num">' + money(p.cost) + '</td>' +
        '<td class="num">' + (p.coverBefore > 200 ? '—' : Math.round(p.coverBefore) + ' يوم') + '</td>' +
        '<td class="num">' + (p.coverAfter > 200 ? '—' : Math.round(p.coverAfter) + ' يوم') + '</td>' +
        '<td class="num">' + money(p.margin) + '</td>' +
        '<td style="white-space:normal;color:var(--muted);font-size:11.5px;min-width:260px">' + esc(p.reason) + '</td>' +
        '<td><span class="tag ' + cls + '">' + tag + '</span></td></tr>';
    }).join('');
    return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>3) الخطة</h2><div class="spacer"></div>' +
      '<span class="chip gold">' + fmt(res.covered) + ' مغطى بالكامل</span>' +
      '<span class="chip">' + fmt(res.partialCovered || 0) + ' جزئي</span>' +
      '<span class="chip">' + fmt(res.excluded || 0) + ' مستبعد</span>' +
      '<span class="chip">' + fmt(res.plan.length) + ' صنف في الملف</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>الاحتياج</th><th>الكمية</th><th>التكلفة</th><th>تغطية قبل</th><th>تغطية بعد</th><th>ربح متوقع</th><th>السبب</th><th>الحالة</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td colspan="3">الإجمالي</td><td class="num">' + money(res.totalCost) + '</td><td colspan="2">من ميزانية ' + money(budget) + '</td><td class="num">' + money(res.totalMargin) + '</td><td colspan="2"></td></tr></tfoot></table></div></div>';
  }

  function renderResult(res, budget) {
    var spaceTxt = res.spaceLog > 6 ? '<span dir="ltr">10^' + Math.round(res.spaceLog) + '</span>' : fmt(Math.pow(10, res.spaceLog));
    if (!res.plan || !res.plan.filter(function (p) { return p.qty > 0; }).length) {
      var d = res.diag || { totalRows: res.totalRows || 0, eligible: res.items || 0, noCost: 0, noNeed: 0, noMargin: 0, missingPrice: 0 };
      var head, body, tag;
      if (!d.totalRows) {
        tag = 'لا توجد أصناف'; head = 'لا توجد أصناف أصلًا';
        body = 'مفيش ولا صنف مسجل، فمفيش احتياج يتحسب ولا خطة تتكون — وده مش موضوع ميزانية.<br>' +
          '<b>الخطوة الجاية:</b> ضيف أول صنف بسعره وتكلفته وكميته من شاشة المخزون، أو ارفع ملف فيه أصناف، وبعدها احسب الخطة.' +
          '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" onclick="window.QShell&&window.QShell.go(\'stock\')">ضيف أول صنف من المخزون</button></div>';
      } else if (!d.eligible) {
        tag = 'بيانات ناقصة'; head = 'فيه أصناف، بس مفيش احتياج قابل للحساب';
        var parts = [];
        if (d.noCost) parts.push(fmt(d.noCost) + ' صنف من غير تكلفة شراء — محتاج بيانات: تكلفة الشراء (اكتبها على الصنف من شاشة المخزون)');
        if (d.noSales) parts.push(fmt(d.noSales) + ' صنف محتاج بيانات: مبيعات الفترة أو معدل بيع/يوم (سجّل فاتورة بيع أو اكتب المعدل على الصنف)');
        if (d.expiryFull) parts.push(fmt(d.expiryFull) + ' صنف مخزونه عند/فوق سقف الصلاحية — مفيش شراء سليم دلوقتي');
        if (d.covered) parts.push(fmt(d.covered) + ' صنف مخزونه يغطي مهلة التوريد + 14 يوم أفق تغطية — مفيش شراء مطلوب، دي مش بيانات ناقصة');
        if (d.noMargin) parts.push(fmt(d.noMargin) + ' صنف هامشه صفر أو سالب (سعر البيع لا يزيد عن التكلفة)');
        if (d.missingPrice) parts.push(fmt(d.missingPrice) + ' صنف من غير سعر بيع (الهامش افتراضي معلّم لحد ما تكتبه)');
        if (d.leadDefault) parts.push(fmt(d.leadDefault) + ' صنف مدة توريده افتراضية معلّمة 7 يوم — سجّل مدة مورده لتصحيحها');
        body = 'عندك ' + fmt(d.totalRows) + ' صنف مسجل، لكن ولا واحد دخل الحساب: ' + parts.join(' · ') + '.<br>' +
          '<b>الخطوة الجاية:</b> كمّل تكلفة وسعر بيع الأصناف الناقصة من شاشة المخزون وسجّل مبيعاتها، وبعدها احسب الخطة. مش هنخترع تكلفة أو احتياج مكانك.' +
          '<div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" onclick="window.QShell&&window.QShell.go(\'stock\')">كمّل بيانات الأصناف</button></div>';
      } else {
        tag = 'الميزانية أقل من أرخص احتياج'; head = 'مفيش خطة جائزة بالميزانية دي';
        body = 'الميزانية ' + money(budget) + ' أقل من أرخص وحدة محتاجة شراء فعلًا: ' + money(res.minCost || 0) + ' للوحدة' +
          (res.minCost > budget ? ' — ناقص ' + money(res.minCost - budget) + ' عشان تشتري وحدة واحدة من أرخص احتياج' : '') + '.<br>' +
          '<b>الخطوة الجاية:</b> زوّد الميزانية لحد أرخص احتياج على الأقل، أو قلّل أيام الفترة، وبعدها احسب تاني.';
      }
      return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>2) نتيجة الحساب — ' + head + '</h2><div class="spacer"></div><span class="tag warn">' + tag + '</span></div>' +
        '<div style="padding:18px;font-size:13.5px;line-height:1.8">' + body + '</div></div>' +
        (res.plan && res.plan.length ? planTable(res, budget) : '') + excludedHtml(res);
    }
    var budgetUse = budget > 0 ? Math.round((res.totalCost / budget) * 100) : 0;
    return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>2) نتيجة الحساب</h2><div class="spacer"></div><span class="chip teal">محسوب من ملفك</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:14px">' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">تكلفة الخطة</span></div><div class="v num">' + money(res.totalCost) + '</div><div class="d">من ' + money(budget) + '</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">ربح متوقع</span></div><div class="v num">' + money(res.totalMargin) + '</div><div class="d">على هامش كل صنف</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">أصناف مغطاة بالكامل</span></div><div class="v num">' + fmt(res.covered) + ' من ' + fmt(res.items) + '</div><div class="d">' + fmt(res.partialCovered || 0) + ' جزئي · ' + fmt(res.excluded || 0) + ' مستبعد — الجزئي مش مغطى، والمغطى بس شراءه قد احتياجه أو أكتر</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">استخدمت من الميزانية</span></div><div class="v num">' + budgetUse + '٪</div><div class="d">' + money(res.totalCost) + ' من ' + money(budget) + '</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">فضاء القرار</span></div><div class="v num" style="font-size:19px">' + spaceTxt + '</div><div class="d">الحل الأمثل محسوب في ' + (res.ms / 1000).toFixed(2) + ' ثانية</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">أحسن من</span></div><div class="v num">' + res.beat + '٪</div><div class="d">من ' + fmt(res.samples) + ' خطة عشوائية جائزة على نفس الميزانية</div></div>' +
      '</div>' + (res.capacityHit ? '<div style="padding:0 14px 14px"><div class="qm-note bad">تحذير السعة: الاحتياج ' + fmt(res.needUnits) + ' وحدة وسعة الرف/المخزن ' + fmt(res.capacity) + ' وحدة — الخطة اتقيدت بـ ' + fmt(res.planUnits) + ' وحدة، والباقي بره السعة.</div></div>' : '') + '</div>' + planTable(res, budget) + excludedHtml(res) + calcNote(res, budget);
  }

  function calcNote(res, budget) {
    var box = 'background:#0E1729;border:1px solid #22314D;border-radius:8px;padding:10px 12px;color:#8FE3D0;font-size:12.5px';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>اتحسبت إزاي</h2><div class="spacer"></div><span class="chip">نفس المدخلات = نفس الخطة بالظبط</span></div>' +
      '<div style="padding:16px;font-size:13px;line-height:2">' +
      '<div class="fl">1) الكمية المطلوبة من كل صنف</div>' +
      '<div dir="ltr" class="mono" style="' + box + '">need = max(0, ceil((leadDays + 14) * dailySales - stock))</div>' +
      '<div style="margin-top:6px">مدة التوريد (بمصدرها: صنف/مورد/افتراضي معلّم) + 14 يوم أمان، ناقص اللي في المخزن، وبسقف صلاحية floor(معدل البيع × أيام الصلاحية) − مخزون لو الصلاحية مسجلة. اللي مش محتاج شراء بيطلع صفر وسببه مسمى تحت الخطة.</div>' +
      '<div class="fl" style="margin-top:14px">2) الهدف والشرط</div>' +
      '<div dir="ltr" class="mono" style="' + box + '">maximize SUM(qty_i * margin_i)   subject to   SUM(qty_i * cost_i) &lt;= ' + fmt(budget) + '</div>' +
      '<div style="margin-top:6px">أقصى ربح متوقع تحت ميزانية الشهر (' + money(budget) + ')، من غير ما تتعدى الميزانية بجنيه.</div>' +
      '<div class="fl" style="margin-top:14px">3) طريقة الحل</div>' +
      '<div dir="ltr" class="mono" style="' + box + '">DP[b] = max(DP[b], DP[b - w] + v)   // step = ' + fmt(res.step) + ' EGP, buckets = ' + fmt(Math.floor(budget / (res.step || 1))) + '</div>' +
      '<div style="margin-top:6px">مسألة حقيبة محدودة (bounded knapsack) مفتوحة بتقسيم ثنائي، والـDP ماشي على خانات ميزانية خطوتها ' + money(res.step) + '. الترتيب بيفصل بالتكلفة ثم بالاسم، فمفيش تعادل بيتحل عشوائي.</div>' +
      '<div class="fl" style="margin-top:14px">الأرقام اللي دخلت</div>' +
      '<div style="margin-top:4px;color:var(--text-2)">' + fmt(res.items) + ' صنف محتاج شراء · ميزانية ' + money(budget) + ' · فضاء القرار <span dir="ltr">10^' + Math.round(res.spaceLog) + '</span> · الحل اتوجد في ' + (res.ms / 1000).toFixed(2) + ' ثانية.</div>' +
      '<div style="margin-top:8px;color:var(--text-2)">نسبة «أحسن من» جاية من ' + fmt(res.samples) + ' خطة عشوائية جائزة على نفس الميزانية، والبذرة ثابتة (42) فالرقم نفسه بيطلع كل مرة.</div>' +
      '</div></div>';
  }

  function bindPlan() {
    var drop = $('drop'), fileIn = $('file'), state = $('fileState'), out = $('planOut');
    if (!drop) return;
    var rows = null, rowsSource = null; /* 'file' ملف رفعه المستخدم | 'shop' بيانات المحل */
    window.QPlan._set = function (r, label) { rows = r; rowsSource = 'file'; state.innerHTML = label || 'الأعمدة اتقرأت'; };
    drop.onclick = function () { fileIn.click(); };
    drop.ondragover = function (e) { e.preventDefault(); drop.style.borderColor = 'var(--gold)'; };
    drop.ondragleave = function () { drop.style.borderColor = 'var(--line2)'; };
    drop.ondrop = function (e) {
      e.preventDefault(); drop.style.borderColor = 'var(--line2)';
      if (e.dataTransfer.files && e.dataTransfer.files[0]) handle(e.dataTransfer.files[0]);
    };
    fileIn.onchange = function () { if (fileIn.files[0]) handle(fileIn.files[0]); };

    function handle(f) {
      state.textContent = 'بيقرا ' + f.name + '…';
      parseFile(f).then(function (t) {
        if (!t || !t.rows.length) throw new Error('مفيش صفوف مفهومة في الملف.');
        rows = t.rows; rowsSource = 'file';
        state.innerHTML = 'اتقرأ <b style="color:var(--text)">' + esc(f.name) + '</b> — ' + fmt(t.rows.length) + ' صنف. الأعمدة اللي اتعرّفت: ' +
          ['name', 'sold', 'stock', 'cost', 'price', 'lead', 'expiry'].filter(function (k) { return t.idx[k] > -1; })
            .map(function (k) { return '<span class="tag">' + ({ name: 'الصنف', sold: 'المباع', stock: 'المخزون', cost: 'التكلفة', price: 'البيع', lead: 'المهلة', expiry: 'الصلاحية' })[k] + '</span>'; }).join(' ');
      }).catch(function (e) { state.innerHTML = '<span style="color:var(--red)">' + esc(e.message) + '</span>'; });
    }

    $('btnDemo').onclick = function () {
      var D = window.QD.load();
      rowsSource = 'shop';
      rows = shopRows(D);
      state.innerHTML = 'بينفّذ على <b style="color:var(--text)">بيانات المحل الحالية</b> (' + fmt(rows.length) + ' صنف) — مبيعات آخر 30 يوم ومدة توريد الصنف/المورد بمصدرها، والافتراضي معلّم.';
    };

    $('btnPlan').onclick = function () {
      if (!rows) {
        var D = window.QD.load();
        rowsSource = 'shop';
        rows = shopRows(D);
      }
      var budget = Math.max(0, Number($('budget').value) || 0); /* صفر ميزانية = صفر، مش 1000 مخترعة */
      var period = Math.max(1, Number($('period').value) || 30);
      var shelf = Math.max(0, Math.floor(Number($('shelf') && $('shelf').value) || 0));
      var res = analyze(rows, budget, period, { capacity: shelf });
      /* الحفظ هنا مش مجرد عرض: qarar2.lastplan/__lastPlan بيقراه الموجز
         الصباحي كـ«أفضل قرار النهاردة: اشتري…» — فخطة محسوبة من بيانات
         محل وهمية/تالفة/ناقصة (canJudge=false) تتعرض على الشاشة زي ما
         المستخدم طلب الحساب، بس ما تتحفظش كتوصية شراء. خطة ملف رفعه
         المستخدم مصدرها ملفه هو فتتحفظ، وخطة محل سليم تتحفظ زي ما هي.
         غياب QDataGate ما يفتحش الوهمي/التالف: العلمين الخام وسجلات
         الاختبار المتتبعة بيقفلوا لوحدهم. */
      var canPersist = true;
      if (rowsSource === 'shop') {
        var D2 = null;
        try { D2 = window.QD.load() || {}; } catch (e) {}
        var fakeTracked = false;
        try { fakeTracked = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
        if (fakeTracked || (D2 && (D2.demo === true || D2.corrupt === true))) canPersist = false;
        else if (window.QDataGate && D2) {
          try {
            var salesRows = [];
            try { salesRows = window.QD.salesRows ? (window.QD.salesRows(D2) || []) : []; } catch (e2) {}
            var g = window.QDataGate.evaluate({ items: D2.items || [], suppliers: D2.suppliers || [],
              salesRows: salesRows, demo: D2.demo === true, corrupt: D2.corrupt === true }, {});
            if (g && g.canJudge === false) canPersist = false;
          } catch (e3) {}
        }
      }
      if (canPersist) {
      window.__lastPlan = res;
      try {
        localStorage.setItem('qarar2.lastplan', JSON.stringify({
          source: rowsSource || 'file',
          ts: Date.now(), budget: budget, period: period, items: res.items,
          totalCost: res.totalCost, totalMargin: res.totalMargin, covered: res.covered,
          partialCovered: res.partialCovered, excluded: res.excluded, included: res.included,
          ms: res.ms, spaceLog: res.spaceLog, beat: res.beat, samples: res.samples,
          plan: res.plan.filter(function (x) { return x.qty > 0; }).map(function (x) {
            return { name: x.name, qty: x.qty, cost: x.cost, margin: x.margin, need: x.need, stock: x.stock, coverBefore: x.coverBefore, coverAfter: x.coverAfter, reason: x.reason, coverageStatus: x.coverageStatus, coverageLabel: x.coverageLabel, quantityCoveragePct: x.quantityCoveragePct, quantityShortfall: x.quantityShortfall };
          })
        }));
      } catch (e) {}
      }
      out.innerHTML = renderResult(res, budget);
    };
  }

  try { var __lp = localStorage.getItem('qarar2.lastplan'); if (__lp) window.__lastPlan = JSON.parse(__lp); } catch (e) {}

  window.QPlan = { render: renderImport, bind: bindPlan, analyze: analyze, parseFile: parseFile,
    planTable: planTable, renderResult: renderResult, shopRows: shopRows };
})();
