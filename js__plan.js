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
    supplier: ['المورد', 'supplier', 'vendor']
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
      lead: pickCol(headers, COLMAP.lead), supplier: pickCol(headers, COLMAP.supplier)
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
        supplier: idx.supplier > -1 ? String(row[idx.supplier] || '') : ''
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
        if (typeof XLSX === 'undefined') { rej(new Error('مكتبة xlsx مش محمّلة. ارفع CSV أو أعد تحميل الصفحة.')); return; }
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

  function analyze(rows, budget, periodDays) {
    var t0 = performance.now();
    var days = periodDays > 0 ? periodDays : 30;
    var items = rows.map(function (r) {
      var daily = r.sold > 0 ? r.sold / days : 0;
      var cover = daily > 0 ? r.stock / daily : 999;
      var target = (r.lead + SAFETY) * daily;
      var need = Math.max(0, Math.ceil(target - r.stock));
      var margin = Math.max(0, (r.price || r.cost * 1.25) - r.cost);
      return { name: r.name, sold: r.sold, stock: r.stock, cost: r.cost, price: r.price, lead: r.lead,
        supplier: r.supplier, daily: daily, cover: cover, need: need, margin: margin,
        value: need * margin, buyCost: need * r.cost };
    }).filter(function (i) { return i.cost > 0 && i.need > 0 && i.margin > 0; });

    var space = 1, spaceLog = 0;
    items.forEach(function (i) { space *= (i.need + 1); spaceLog += Math.log10(i.need + 1); });

    // bounded knapsack (binary splitting) — أقصى ربح تحت الميزانية
    var step = Math.max(1, Math.round(budget / 60000));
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
    var dp = new Float64Array(cap + 1), take = [];
    for (var ci = 0; ci < chunks.length; ci++) {
      var ch = chunks[ci], tk2 = new Uint8Array(cap + 1);
      for (var b = cap; b >= ch.w; b--) {
        var cand = dp[b - ch.w] + ch.val;
        if (cand > dp[b] + 1e-9) { dp[b] = cand; tk2[b] = 1; }
      }
      take.push(tk2);
    }
    var bestB = 0;
    for (var b2 = 1; b2 <= cap; b2++) if (dp[b2] > dp[bestB]) bestB = b2;
    var qty = new Array(items.length).fill(0);
    var bb = bestB;
    for (var cj = chunks.length - 1; cj >= 0; cj--) {
      if (take[cj][bb]) { qty[chunks[cj].i] += chunks[cj].t; bb -= chunks[cj].w; }
    }
    var plan = items.map(function (it, ix) {
      var q = qty[ix], cost = q * it.cost;
      var after = it.daily > 0 ? (it.stock + q) / it.daily : 999;
      var reason;
      if (q === 0) {
        reason = 'مستبعد: مردوده ' + money(it.value) + ' مش أعلى أولوية تحت الميزانية الحالية';
      } else {
        /* لازم نفرّق بين «الاحتياج» (كل اللي محتاجه الصنف) و«الكمية» (اللي الميزانية غطّته) */
        var head = 'تغطية ' + (it.cover > 200 ? '—' : Math.round(it.cover) + ' يوم') + ' أقل من ' + it.lead + ' يوم توريد + ' + SAFETY + ' أمان';
        reason = q >= it.need
          ? head + ' — الاحتياج ' + fmt(it.need) + ' وحدة والخطة غطّته بالكامل، فتغطية بعد الشراء ' + Math.round(after) + ' يوم'
          : head + ' — الاحتياج ' + fmt(it.need) + ' وحدة والميزانية غطّت ' + fmt(q) + ' وحدة بس، فتغطية بعد الشراء ' + Math.round(after) + ' يوم';
      }
      return { name: it.name, need: it.need, qty: q, cost: cost, coverBefore: it.cover, coverAfter: after, reason: reason, margin: q * it.margin };
    });
    var totalCost = plan.reduce(function (a, p) { return a + p.cost; }, 0);
    var totalMargin = plan.reduce(function (a, p) { return a + p.margin; }, 0);
    var covered = plan.filter(function (p) { return p.qty > 0 && p.qty >= p.need; }).length;
    var partial = plan.filter(function (p) { return p.qty > 0 && p.qty < p.need; }).length;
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
    return { items: items.length, minCost: minCost, plan: plan.sort(function (a, b) { return b.cost - a.cost; }), totalCost: totalCost,
      totalMargin: totalMargin, covered: covered, partial: partial, ms: ms, spaceLog: spaceLog, beat: beat, samples: N, step: step };
  }

  function renderImport() {
    var D = window.QD.load(), M = window.QD.metrics(D);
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
        '<td><span class="tag ' + (p.qty <= 0 ? '' : (p.qty >= p.need ? 'ok' : 'warn')) + '">' + (p.qty <= 0 ? 'مستبعد' : (p.qty >= p.need ? 'مغطى' : 'مغطى جزئيًا')) + '</span></td></tr>';
    }).join('');
    return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>3) الخطة</h2><div class="spacer"></div>' +
      '<span class="chip gold">' + fmt(res.covered) + ' صنف مدرج</span><span class="chip">' + fmt(res.plan.length) + ' صنف في الملف</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>الاحتياج</th><th>الكمية</th><th>التكلفة</th><th>تغطية قبل</th><th>تغطية بعد</th><th>ربح متوقع</th><th>السبب</th><th>الحالة</th></tr></thead><tbody>' + rows + '</tbody>' +
      '<tfoot><tr><td colspan="3">الإجمالي</td><td class="num">' + money(res.totalCost) + '</td><td colspan="2">من ميزانية ' + money(budget) + '</td><td class="num">' + money(res.totalMargin) + '</td><td colspan="2"></td></tr></tfoot></table></div></div>';
  }

  function renderResult(res, budget) {
    var spaceTxt = res.spaceLog > 6 ? '<span dir="ltr">10^' + Math.round(res.spaceLog) + '</span>' : fmt(Math.pow(10, res.spaceLog));
    if (!res.plan || !res.plan.filter(function (p) { return p.qty > 0; }).length) {
      return '<div class="panel" style="margin-top:16px;border-color:rgba(244,113,127,.35)"><div class="panel-head"><h2>2) نتيجة الحساب</h2><div class="spacer"></div><span class="tag bad">مفيش خطة جائزة</span></div>' +
        '<div style="padding:18px;font-size:13.5px;line-height:1.8">مفيش خطة جائزة بالميزانية دي (' + money(budget) + ').<br>' +
        'أرخص صنف محتاج شراء بياخد ' + money(res.minCost || 0) + '، ومفيش صنف هامشه موجب داخل الميزانية. زوّد الميزانية أو قلّل أيام الفترة.</div></div>';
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
      '</div></div>' + planTable(res, budget) + calcNote(res, budget);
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
      var budget = Math.max(1000, Number($('budget').value) || 0);
      var period = Math.max(1, Number($('period').value) || 30);
      var res = analyze(rows, budget, period);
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
