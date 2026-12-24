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
  function toDate(v) {
    if (v == null || v === '') return null;
    if (v instanceof Date) return isNaN(v) ? null : v;
    if (typeof v === 'number') {
      if (v > 20000 && v < 80000) return new Date(Date.UTC(1899, 11, 30) + Math.round(v) * 86400000);
      return null;
    }
    var s = String(v).trim();
    if (!s) return null;
    var m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3]);
    m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/);
    if (m) { var y = +m[3]; if (y < 100) y += 2000; return new Date(y, +m[2] - 1, +m[1]); }
    var t = Date.parse(s);
    return isFinite(t) ? new Date(t) : null;
  }
  /* عدد الأيام الفاضلة للصلاحية: رقم صغير = أيام فاضلة، رقم كبير = تاريخ إكسل، نص = تاريخ */
  function daysLeft(v, today) {
    if (v == null || v === '') return null;
    var n = Number(v);
    if (typeof v === 'number' || (String(v).trim() !== '' && isFinite(n) && n < 20000)) return Math.floor(n);
    var d = toDate(v);
    if (!d) return null;
    var t0 = today ? new Date(today.getFullYear(), today.getMonth(), today.getDate()) : new Date(new Date().toDateString());
    return Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - t0) / 86400000);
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
        lead: idx.lead > -1 ? Math.max(1, num(row[idx.lead])) : 7,
        supplier: idx.supplier > -1 ? String(row[idx.supplier] || '') : '',
        expiry: idx.expiry > -1 ? row[idx.expiry] : null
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
        if (typeof XLSX === 'undefined') {
          if (window.QNeedXLSX) {
            window.QNeedXLSX().then(function () { parseFile(file).then(res, rej); })
              .catch(function () { rej(new Error('مكتبة إكسل مش محمّلة — ارفع CSV أو جرّب تاني.')); });
            return;
          }
          rej(new Error('مكتبة xlsx مش محمّلة. ارفع CSV أو أعد تحميل الصفحة.')); return;
        }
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
    var t0 = performance.now();
    opts = opts || {};
    var today = opts.today ? new Date(opts.today) : new Date();
    var days = periodDays > 0 ? periodDays : 30;
    var capacity = Math.max(0, Math.floor(Number(opts.capacity) || 0));
    var skipped = [], items = [];
    rows.forEach(function (r) {
      var daily = r.sold > 0 ? r.sold / days : 0;
      var cover = daily > 0 ? r.stock / daily : (r.stock > 0 ? 999 : 0);
      var target = (r.lead + SAFETY) * daily;
      var need = Math.max(0, Math.ceil(target - r.stock));
      var margin = Math.max(0, (r.price || r.cost * 1.25) - r.cost);
      var exp = daysLeft(r.expiry, today);
      var it = { name: r.name, sold: r.sold, stock: r.stock, cost: r.cost, price: r.price, lead: r.lead,
        supplier: r.supplier, daily: daily, cover: cover, need: need, margin: margin,
        value: need * margin, buyCost: need * r.cost, exp: exp };
      var skip = function (status, reason) {
        it.status = status; it.reason = reason; it.qty = 0; it.cost = 0; it.margin = 0;
        it.coverBefore = cover; it.coverAfter = cover;
        skipped.push(it);
      };
      if (exp !== null) {
        /* الصلاحية: اللي بيخلص قبل ما يتباع ماينفعش يتشرا منه — المخزون الحالي يتصرف الأول */
        var sellable = daily > 0 ? Math.max(0, Math.floor(daily * (exp - r.lead))) : 0;
        if (sellable < 1) return skip('expiring', 'قرب ينتهي — ابيعه الأول: فاضل ' + exp + ' يوم للصلاحية' +
          (daily > 0 ? '، والمخزون الحالي بيكفي ' + Math.round(cover) + ' يوم' : '، ومفيش مبيعات مسجلة') +
          '، ومهلة التوريد ' + r.lead + ' يوم — أي شراء جديد بيوصل بعد الانتهاء.');
        if (sellable < need) { it.need = sellable; it.expiryCapped = true; it.value = sellable * margin; it.buyCost = sellable * r.cost; }
      }
      if (!(it.cost > 0)) return skip('nocost', 'مفيش تكلفة شراء مسجلة للصنف — مش داخل حساب الميزانية. سجّل سعر الشراء عشان يخش الخطة.');
      if (!(it.margin > 0)) return skip('nomargin', 'سعر البيع ' + money(r.price || 0) + ' مش أعلى من التكلفة ' + money(r.cost) + ' — الشراء مش هيكسب، راجع السعر الأول.');
      if (it.stock <= 0 && it.daily <= 0) return skip('outofstock', 'خلص من المخزون — ومفيش مبيعات مسجلة في الفترة، فمش قادر أحسب احتياجه. سجّل مبيعاته أو اشتري كمية صغيرة تجربه.');
      if (it.need <= 0) return skip('enough', 'مخزونك يكفي ' + (cover > 200 ? 'فترة طويلة' : Math.round(cover) + ' يوم') + ' — أكتر من ' + (r.lead + SAFETY) + ' يوم (مهلة التوريد + الأمان)، مفيش شراء مطلوب.');
      items.push(it);
    });

    /* ترتيب ثابت: التكلفة ثم الاسم — التعادل بين صنفين متطابقين بيتحل بيه مش بترتيب الملف */
    items.sort(function (a, b) {
      if (a.cost !== b.cost) return a.cost - b.cost;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
    var spaceLog = 0;
    items.forEach(function (i) { spaceLog += Math.log10(i.need + 1); });

    /* bounded knapsack (binary splitting) — أقصى ربح تحت الميزانية.
       الخانات محدودة بـ14 ألف عشان المحرك يفضل سريع على الموبايل: خطوة الخانة بتكبر مع الميزانية،
       وتقريب التكلفة لفوق فالسعة المحسوبة أكبر من الحقيقية، يعني الخطة عمرها ما تتعدى الميزانية. */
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
    /* قرارات الـDP محفوظة كبت واحد لكل (قطعة، خانة) — 1/8 الذاكرة القديمة */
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

    /* السعة التخزينية: كمية الشراء الكلية تتقيد بالرف/المخزن */
    var capHit = false, needUnits = 0;
    items.forEach(function (it) { needUnits += it.need; });
    if (capacity > 0) {
      var units0 = qty.reduce(function (a, q) { return a + q; }, 0);
      if (units0 > capacity) {
        capHit = true;
        var order = items.map(function (it, ix) { return ix; }).sort(function (a, b) {
          var ra = items[a].margin / items[a].cost, rb = items[b].margin / items[b].cost;
          if (Math.abs(rb - ra) > 1e-12) return rb - ra;
          if (items[a].cost !== items[b].cost) return items[a].cost - items[b].cost;
          return items[a].name < items[b].name ? -1 : (items[a].name > items[b].name ? 1 : 0);
        });
        var leftU = capacity, leftB = budget, nq = new Array(items.length).fill(0);
        order.forEach(function (ix) {
          if (leftU <= 0) return;
          var it2 = items[ix], q2 = Math.min(qty[ix], leftU);
          if (it2.cost > 0) q2 = Math.min(q2, Math.floor(leftB / it2.cost));
          if (q2 <= 0) return;
          nq[ix] = q2; leftU -= q2; leftB -= q2 * it2.cost;
        });
        qty = nq;
      }
    }

    /* ملء الباقي: فلوس فاضلة بعد الخانات الخشنة تتستخدم بوحدات حقيقية بالأولوية (ربح/جنيه) */
    var spentExact = 0, unitsExact = 0;
    items.forEach(function (it, ix) { spentExact += qty[ix] * it.cost; unitsExact += qty[ix]; });
    var leftB2 = budget - spentExact;
    if (leftB2 > 0 && items.length) {
      var prio = items.map(function (it, ix) { return ix; }).sort(function (a, b) {
        var ra = items[a].margin / items[a].cost, rb = items[b].margin / items[b].cost;
        if (Math.abs(rb - ra) > 1e-12) return rb - ra;
        if (items[a].cost !== items[b].cost) return items[a].cost - items[b].cost;
        return items[a].name < items[b].name ? -1 : (items[a].name > items[b].name ? 1 : 0);
      });
      var pass = 0, changed = true;
      while (changed && pass++ < 20) {
        changed = false;
        for (var pi = 0; pi < prio.length; pi++) {
          var ix2 = prio[pi], it3 = items[ix2];
          if (qty[ix2] >= it3.need) continue;
          if (capacity > 0 && unitsExact >= capacity) break;
          if (it3.cost > leftB2) continue;
          var add = Math.min(it3.need - qty[ix2], Math.floor(leftB2 / it3.cost));
          if (capacity > 0) add = Math.min(add, capacity - unitsExact);
          if (add > 0) { qty[ix2] += add; leftB2 -= add * it3.cost; unitsExact += add; changed = true; }
        }
      }
    }

    var spent = 0, unitsUsed = 0;
    items.forEach(function (it, ix) { spent += qty[ix] * it.cost; unitsUsed += qty[ix]; });
    var plan = items.map(function (it, ix) {
      var q = qty[ix], cost = q * it.cost;
      var after = it.daily > 0 ? (it.stock + q) / it.daily : 999;
      var reason, status;
      if (q === 0) {
        status = 'excluded';
        if (it.cost > budget) reason = 'مستبعد: سعر الوحدة (' + money(it.cost) + ') أكبر من الميزانية كلها (' + money(budget) + ') — محتاج ميزانية أكبر من كده عشان يخش.';
        else if (capHit && capacity > 0 && unitsUsed >= capacity) reason = 'مستبعد: السعة التخزينية (' + fmt(capacity) + ' وحدة) اتملّت — محتاج ' + fmt(it.need) + ' وحدة زيادة.';
        else reason = 'مستبعد: مردوده المحتمل ' + money(it.value) + ' والميزانية اتصرفت على أصناف ربحها لكل جنيه أعلى (اتصرف ' + money(spent) + ' من ' + money(budget) + ').';
      } else {
        status = q >= it.need ? 'full' : 'partial';
        /* لازم نفرّق بين «الاحتياج» (كل اللي محتاجه الصنف) و«الكمية» (اللي الميزانية غطّته) */
        var head = 'تغطية ' + (it.cover > 200 ? '—' : Math.round(it.cover) + ' يوم') + ' أقل من ' + it.lead + ' يوم توريد + ' + SAFETY + ' أمان';
        if (capHit && q < it.need) head += ' — والسعة التخزينية (' + fmt(capacity) + ' وحدة) حدّت الكمية';
        if (it.expiryCapped) head += ' — والصلاحية بتسمح ببيع ' + fmt(it.need) + ' وحدة بس قبل الانتهاء';
        reason = q >= it.need
          ? head + ' — الاحتياج ' + fmt(it.need) + ' وحدة والخطة غطّته بالكامل، فتغطية بعد الشراء ' + Math.round(after) + ' يوم'
          : head + ' — الاحتياج ' + fmt(it.need) + ' وحدة والميزانية غطّت ' + fmt(q) + ' وحدة بس، فتغطية بعد الشراء ' + Math.round(after) + ' يوم';
      }
      return { name: it.name, need: it.need, qty: q, cost: cost, coverBefore: it.cover, coverAfter: after, reason: reason, margin: q * it.margin, status: status };
    });
    skipped.forEach(function (it) {
      plan.push({ name: it.name, need: it.need, qty: 0, cost: 0, coverBefore: it.cover, coverAfter: it.cover,
        reason: it.reason, margin: 0, status: it.status });
    });
    var totalCost = plan.reduce(function (a, p) { return a + p.cost; }, 0);
    var totalMargin = plan.reduce(function (a, p) { return a + p.margin; }, 0);
    var covered = plan.filter(function (p) { return p.qty > 0 && p.qty >= p.need; }).length;
    var partial = plan.filter(function (p) { return p.qty > 0 && p.qty < p.need; }).length;
    var ms = performance.now() - t0;

    // real beat %: random feasible plans
    var N = Math.max(500, Math.min(10000, Math.floor(3000000 / Math.max(1, items.length)))), better = 0, rnd = (function (s) { return function () { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; }; })(42);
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
    var minFullCost = items.length ? Math.min.apply(null, items.map(function (i) { return i.buyCost; })) : 0;
    var noReason = plan.filter(function (p) { return !p.reason; }).length;
    var counts = {};
    plan.forEach(function (p) { counts[p.status] = (counts[p.status] || 0) + 1; });
    return { rows: rows.length, counts: counts, items: items.length, expiring: skipped.filter(function (i) { return i.status === 'expiring'; }).length,
      minCost: minCost, minFullCost: minFullCost, noReason: noReason,
      capacity: capacity, capacityHit: capHit, needUnits: needUnits,
      planUnits: plan.reduce(function (a, p) { return a + p.qty; }, 0),
      plan: plan.sort(function (a, b) { return b.cost !== a.cost ? b.cost - a.cost : (a.name < b.name ? -1 : (a.name > b.name ? 1 : 0)); }), totalCost: totalCost,
      totalMargin: totalMargin, covered: covered, partial: partial, ms: ms, spaceLog: spaceLog, beat: beat, samples: N, step: step };
  }

  function renderImport() {
    /* الشاشة لازم تفتح حتى لو مفيش جلسة/بيانات محمّلة — كانت بترمي خطأ في فحص المسارات */
    var D = (window.QD && window.QD.load && window.QD.load()) || {};
    var M = (window.QD && window.QD.metrics ? window.QD.metrics(D) : {}) || {};
    return '<div class="panel"><div class="panel-head"><h2>1) ارفع ملف الشهر</h2><div class="spacer"></div><span class="chip">xlsx · csv</span></div>' +
      '<div style="padding:18px">' +
      '<div id="drop" style="border:1px dashed var(--line2);border-radius:10px;padding:26px;text-align:center;cursor:pointer;transition:.15s">' +
      '<div class="mono" style="margin-bottom:8px">اسحب الملف هنا</div>' +
      '<div style="font-size:14px;margin-bottom:4px">اسحب ملف الشهر هنا أو اضغط للاختيار</div>' +
      '<div class="tiny" style="color:var(--dim);font-size:11.5px">الأعمدة المفهومة: اسم الصنف، الكمية المباعة، المخزون، التكلفة، سعر البيع، المهلة، المورد</div>' +
      '<input type="file" id="file" accept=".xlsx,.xls,.csv" style="display:none">' +
      '</div>' +
      '<div id="fileState" style="margin-top:12px;color:var(--muted);font-size:12.5px">مفيش ملف مرفوع. تقدر تجرب على بيانات المحل الحالية كأنها ملف.</div>' +
      '<div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;align-items:flex-end">' +
      '<div class="field" style="margin:0"><label>ميزانية الشهر (ج)</label><input class="input" id="budget" type="number" value="' + Math.round(Math.max(20000, M.cash)) + '" style="width:180px"></div>' +
      '<div class="field" style="margin:0"><label>أيام الفترة في الملف</label><input class="input" id="period" type="number" value="30" style="width:140px"></div>' +
      '<div class="field" style="margin:0"><label>سعة الرف/المخزن (وحدة)</label><input class="input" id="shelf" type="number" min="0" value="0" style="width:170px"></div>' +
      '<button class="btn primary" id="btnPlan">احسب أحسن خطة</button>' +
      '<button class="btn" id="btnDemo">استخدم بيانات المحل</button>' +
      '</div></div></div>' +
      '<div id="planOut"></div>';
  }

  function planTable(res, budget) {
    var rows = res.plan.map(function (p) {
      var cls = p.qty > 0 ? 'ok' : '';
      return '<tr><td>' + esc(p.name) + '</td><td class="num">' + fmt(p.need) + '</td><td class="num"><b>' + fmt(p.qty) + '</b></td>' +
        '<td class="num">' + money(p.cost) + '</td>' +
        '<td class="num">' + (p.coverBefore > 200 ? '—' : Math.round(p.coverBefore) + ' يوم') + '</td>' +
        '<td class="num">' + (p.coverAfter > 200 ? '—' : Math.round(p.coverAfter) + ' يوم') + '</td>' +
        '<td class="num">' + money(p.margin) + '</td>' +
        '<td style="white-space:normal;color:var(--muted);font-size:11.5px;min-width:260px">' + esc(p.reason) + '</td>' +
        '<td><span class="tag ' + ({ full: 'ok', partial: 'warn', expiring: 'warn', outofstock: 'bad', nocost: 'warn', nomargin: 'warn', enough: '' }[p.status] || '') + '">' +
        ({ full: 'مغطى', partial: 'مغطى جزئيًا', excluded: 'مستبعد', expiring: 'قرب ينتهي', outofstock: 'خلص من المخزون', nocost: 'ناقص تكلفة', nomargin: 'هامش ضعيف', enough: 'مخزون كافي' }[p.status] || (p.qty > 0 ? 'مغطى' : 'مستبعد')) + '</span></td></tr>';
    }).join('');
    return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>3) الخطة</h2><div class="spacer"></div>' +
      '<span class="chip gold">' + fmt(res.covered) + ' صنف مدرج</span><span class="chip">' + fmt(res.plan.length) + ' صنف في الملف</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>الاحتياج</th><th>الكمية</th><th>التكلفة</th><th>تغطية قبل</th><th>تغطية بعد</th><th>ربح متوقع</th><th>السبب</th><th>الحالة</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td colspan="3">الإجمالي</td><td class="num">' + money(res.totalCost) + '</td><td colspan="2">من ميزانية ' + money(budget) + '</td><td class="num">' + money(res.totalMargin) + '</td><td colspan="2"></td></tr></tfoot></table></div></div>';
  }

  function renderResult(res, budget) {
    var spaceTxt = res.spaceLog > 6 ? '<span dir="ltr">10^' + Math.round(res.spaceLog) + '</span>' : fmt(Math.pow(10, res.spaceLog));
    if (!res.plan || !res.plan.filter(function (p) { return p.qty > 0; }).length) {
      var why, title = 'مفيش خطة جائزة', budgetLine = '';
      if (!res.rows) {
        /* 1) المتجر فاضي — مفيش كلام عن الميزانية */
        title = 'مفيش أصناف';
        why = 'مفيش أصناف في المتجر — ضيف أصناف الأول. من غير أصناف مفيش خطة شراء تتحسب.';
      } else if (!res.items) {
        /* 2) فيه أصناف بس مفيش حاجة محتاجة شراء */
        title = 'كل الأصناف مغطّاة';
        var cc = res.counts || {}, bits = [];
        if (cc.enough) bits.push(fmt(cc.enough) + ' مخزونهم كافي');
        if (cc.expiring) bits.push(fmt(cc.expiring) + ' قرب ينتهي — ابيعهم الأول');
        if (cc.outofstock) bits.push(fmt(cc.outofstock) + ' خلص من المخزون ومفيش مبيعات مسجلة');
        if (cc.nocost) bits.push(fmt(cc.nocost) + ' ناقص تكلفة');
        if (cc.nomargin) bits.push(fmt(cc.nomargin) + ' هامش ضعيف');
        why = 'كل الأصناف مغطّاة — مفيش حاجة محتاجة شراء دلوقتي.' + (bits.length ? '<br>التفصيل: ' + bits.join(' · ') + '.' : '');
      } else if (budget <= 0) {
        why = 'الميزانية صفر — اكتب المبلغ اللي مخصصه للشراء.';
      } else if (budget < (res.minCost || 0)) {
        /* 3) ميزانية أقل من أرخص احتياج حقيقي */
        why = 'الميزانية ' + money(budget) + ' أقل من تكلفة أرخص وحدة في الملف (' + money(res.minCost) + ') — مش ممكن تشتري ولا وحدة بيها. محتاج ' + money(res.minCost) + ' على الأقل لوحدة واحدة.';
        budgetLine = 'مفيش خطة جائزة بالميزانية دي (' + money(budget) + ').<br>';
      } else {
        why = 'الميزانية ' + money(budget) + ' أقل من تكلفة تغطية احتياج أرخص صنف (' + money(res.minFullCost || 0) + '). زوّد الميزانية شوية أو قلّل أيام الفترة.';
        budgetLine = 'مفيش خطة جائزة بالميزانية دي (' + money(budget) + ').<br>';
      }
      return '<div class="panel" style="margin-top:16px;border-color:rgba(244,113,127,.35)"><div class="panel-head"><h2>2) نتيجة الحساب</h2><div class="spacer"></div><span class="tag bad">' + title + '</span></div>' +
        '<div style="padding:18px;font-size:13.5px;line-height:1.8">' + budgetLine + why + '</div></div>';
    }
    var budgetUse = budget > 0 ? Math.round((res.totalCost / budget) * 100) : 0;
    return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>2) نتيجة الحساب</h2><div class="spacer"></div><span class="chip teal">محسوب من ملفك</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:14px">' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">تكلفة الخطة</span></div><div class="v num">' + money(res.totalCost) + '</div><div class="d">من ' + money(budget) + '</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">ربح متوقع</span></div><div class="v num">' + money(res.totalMargin) + '</div><div class="d">على هامش كل صنف</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">أصناف اتغطت بالكامل</span></div><div class="v num">' + fmt(res.covered) + ' من ' + fmt(res.items) + '</div><div class="d">' + (res.partial ? fmt(res.partial) + ' مغطى جزئيًا (الكمية أقل من الاحتياج)' : 'مفيش تغطية جزئية في الخطة') + '</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">استخدمت من الميزانية</span></div><div class="v num">' + budgetUse + '٪</div><div class="d">' + money(res.totalCost) + ' من ' + money(budget) + '</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">فضاء القرار</span></div><div class="v num" style="font-size:19px">' + spaceTxt + '</div><div class="d">الحل الأمثل محسوب في ' + (res.ms / 1000).toFixed(2) + ' ثانية</div></div>' +
      '<div class="kpi" style="margin:0"><div class="k"><span class="mono">أحسن من</span></div><div class="v num">' + res.beat + '٪</div><div class="d">من ' + fmt(res.samples) + ' خطة عشوائية جائزة على نفس الميزانية</div></div>' +
      '</div>' + (res.capacityHit ? '<div style="padding:0 14px 14px"><div style="background:rgba(244,113,127,.1);border:1px solid rgba(244,113,127,.35);border-radius:8px;padding:10px 12px;font-size:12.5px">تحذير السعة: الاحتياج ' + fmt(res.needUnits) + ' وحدة والسعة ' + fmt(res.capacity) + ' وحدة — ' + fmt(Math.max(0, res.needUnits - res.capacity)) + ' وحدة هتفضل برة السعة. الخطة اتقيدت بـ ' + fmt(res.planUnits) + ' وحدة.</div></div>' : '') + '</div>' + planTable(res, budget) + calcNote(res, budget);
  }

  function calcNote(res, budget) {
    var box = 'background:#0E1729;border:1px solid #22314D;border-radius:8px;padding:10px 12px;color:#8FE3D0;font-size:12.5px';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>اتحسبت إزاي</h2><div class="spacer"></div><span class="chip">نفس المدخلات = نفس الخطة بالظبط</span></div>' +
      '<div style="padding:16px;font-size:13px;line-height:2">' +
      '<div class="fl">1) الكمية المطلوبة من كل صنف</div>' +
      '<div dir="ltr" class="mono" style="' + box + '">need = max(0, ceil((leadDays + 14) * dailySales - stock))</div>' +
      '<div style="margin-top:6px">مدة التوريد + 14 يوم أمان، ناقص اللي في المخزن. اللي مش محتاج شراء بيطلع صفر وبيدخل مستبعد.</div>' +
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
    var rows = null;
    window.QPlan._set = function (r, label) { rows = r; state.innerHTML = label || 'الأعمدة اتقرأت'; };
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
        rows = t.rows;
        state.innerHTML = 'اتقرأ <b style="color:var(--text)">' + esc(f.name) + '</b> — ' + fmt(t.rows.length) + ' صنف. الأعمدة اللي اتعرّفت: ' +
          ['name', 'sold', 'stock', 'cost', 'price', 'lead'].filter(function (k) { return t.idx[k] > -1; })
            .map(function (k) { return '<span class="tag">' + ({ name: 'الصنف', sold: 'المباع', stock: 'المخزون', cost: 'التكلفة', price: 'البيع', lead: 'المهلة' })[k] + '</span>'; }).join(' ');
      }).catch(function (e) { state.innerHTML = '<span style="color:var(--red)">' + esc(e.message) + '</span>'; });
    }

    $('btnDemo').onclick = function () {
      var D = window.QD.load();
      rows = D.items.map(function (i) { return { name: i.name, sold: Math.round(i.daily * 30), stock: i.stock, cost: i.cost, price: i.price, lead: i.lead, supplier: i.supplier }; });
      state.innerHTML = 'بينفّذ على <b style="color:var(--text)">بيانات المحل الحالية</b> (' + fmt(rows.length) + ' صنف) — نفس مسار الملف بالظبط.';
    };

    $('btnPlan').onclick = function () {
      if (!rows) {
        var D = window.QD.load();
        rows = D.items.map(function (i) { return { name: i.name, sold: Math.round(i.daily * 30), stock: i.stock, cost: i.cost, price: i.price, lead: i.lead, supplier: i.supplier }; });
      }
      var budget = Math.max(0, Number($('budget').value) || 0);
      var period = Math.max(1, Number($('period').value) || 30);
      var shelf = Math.max(0, Math.floor(Number($('shelf') && $('shelf').value) || 0));
      var res = analyze(rows, budget, period, { capacity: shelf });
      window.__lastPlan = res;
      try {
        localStorage.setItem('qarar2.lastplan', JSON.stringify({
          ts: Date.now(), budget: budget, period: period, items: res.items,
          totalCost: res.totalCost, totalMargin: res.totalMargin, covered: res.covered,
          ms: res.ms, spaceLog: res.spaceLog, beat: res.beat, samples: res.samples,
          plan: res.plan.filter(function (x) { return x.qty > 0; }).map(function (x) {
            return { name: x.name, qty: x.qty, cost: x.cost, margin: x.margin, need: x.need, coverBefore: x.coverBefore, coverAfter: x.coverAfter, reason: x.reason };
          })
        }));
      } catch (e) {}
      out.innerHTML = renderResult(res, budget);
    };
  }

  try { var __lp = localStorage.getItem('qarar2.lastplan'); if (__lp) window.__lastPlan = JSON.parse(__lp); } catch (e) {}

  window.QPlan = { render: renderImport, bind: bindPlan, analyze: analyze, parseFile: parseFile };
})();
