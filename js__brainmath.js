/* QARAR 2 — العقل الذكي: كل اقتراح بيتحسب بمعادلة مكتوبة من بيانات المحل نفسها.
   حتمي: نفس المدخلات تطلع نفس المخرجات بالظبط (مفيش عشوائية ولا ترتيب بيتغير). */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function fmt1(n) { return (Math.round((Number(n) || 0) * 10) / 10).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
  function fmt2(n) { return (Math.round((Number(n) || 0) * 100) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function todayISO(off) { var d = new Date(); d.setDate(d.getDate() + (off || 0)); return window.QDay.iso(d); }
  function num(n, d) { var v = Number(n); return isFinite(v) ? v : (d || 0); }
  function pct(n) { return fmt1((Number(n) || 0) * 100) + '%'; }

  /* ---------- المدخلات القابلة للتعديل (بتتحفظ وتتكتب تحت كل معادلة) ---------- */
  var DEFAULTS = { orderCost: 150, holdRate: 0.2, z: 1.65, lead: 7, mapeWindow: 30 };
  function settings() {
    var s = {};
    try { s = window.QStore.kv('brain') || {}; } catch (e) { s = {}; }
    return Object.assign({}, DEFAULTS, s || {});
  }
  function saveSettings(patch) {
    var s = Object.assign(settings(), patch || {});
    try { window.QStore.setKv('brain', s); } catch (e) {}
    return s;
  }

  /* ---------- قراءة البيانات الحقيقية ---------- */
  function data() {
    var D = {};
    try { D = window.QD.load() || {}; } catch (e) { D = {}; }
    var O = { employees: [], expenses: [] };
    try { O = window.QOps.load() || O; } catch (e) {}
    var items = D.items || [], orders = D.orders || [];
    var from = todayISO(-89);
    var recent = orders.filter(function (o) { return o.date >= from; });
    var last30 = orders.filter(function (o) { return o.date >= todayISO(-29); });

    /* سلسلة الطلب اليومية لكل صنف (90 يوم، الأيام الفاضية = صفر) */
    var days = [];
    for (var i = 89; i >= 0; i--) days.push(todayISO(-i));
    var idx = {};
    days.forEach(function (d, i) { idx[d] = i; });
    var byItem = {};
    items.forEach(function (it) { byItem[it.id] = { item: it, qty: days.map(function () { return 0; }) }; });
    recent.forEach(function (o) {
      var b = byItem[o.itemId];
      if (!b || idx[o.date] == null) return;
      b.qty[idx[o.date]] += num(o.qty);
    });

    var rows = items.map(function (it) {
      var b = byItem[it.id];
      var q = b ? b.qty : days.map(function () { return 0; });
      var total = q.reduce(function (a, x) { return a + x; }, 0);
      var mean = total / days.length;
      var varc = q.reduce(function (a, x) { return a + (x - mean) * (x - mean); }, 0) / days.length;
      var sd = Math.sqrt(varc);
      var rev = 0, cst = 0;
      recent.forEach(function (o) { if (o.itemId === it.id) { rev += num(o.total); cst += num(o.cost); } });
      var nz = q.filter(function (x) { return x > 0; });
      var nzMean = nz.length ? nz.reduce(function (a, x) { return a + x; }, 0) / nz.length : 0;
      var nzSd = nz.length > 1 ? Math.sqrt(nz.reduce(function (a, x) { return a + (x - nzMean) * (x - nzMean); }, 0) / nz.length) : 0;
      var adi = nz.length ? q.length / nz.length : null;
      var cvsq = nzMean > 0 ? (nzSd / nzMean) * (nzSd / nzMean) : 0;
      var wk = weeksOf(q), wm = wk.length ? wk.reduce(function (a, x) { return a + x; }, 0) / wk.length : 0;
      var wsd = wk.length ? Math.sqrt(wk.reduce(function (a, x) { return a + (x - wm) * (x - wm); }, 0) / wk.length) : 0;
      return {
        id: it.id, name: it.name, cat: it.cat, cost: num(it.cost), price: num(it.price), stock: num(it.stock),
        lead: num(it.lead, 7), daily: mean, sd: sd, qty90: total, rev90: rev, cost90: cst,
        cv: wm > 0 ? wsd / wm : 0, wk: wk, wMean: wm, adi: adi, cvsq: cvsq, nzCount: nz.length,
        pattern: adi == null ? 'مفيش طلب' : (adi < 1.32 ? (cvsq < 0.49 ? 'منتظم' : 'متقلب') : (cvsq < 0.49 ? 'متقطع' : 'متقطع ومتقلب')),
        cover: mean > 0 ? num(it.stock) / mean : null
      };
    });

    var totRev90 = rows.reduce(function (a, r) { return a + r.rev90; }, 0);
    var sorted = rows.slice().sort(function (a, b) { return (b.rev90 - a.rev90) || a.name.localeCompare(b.name, 'ar'); });
    var cum = 0;
    sorted.forEach(function (r) {
      cum += r.rev90;
      r.share = totRev90 ? r.rev90 / totRev90 : 0;
      r.cumShare = totRev90 ? cum / totRev90 : 0;
      r.abc = r.cumShare <= 0.8 ? 'A' : (r.cumShare <= 0.95 ? 'B' : 'C');
      r.xyz = r.cv < 0.5 ? 'X' : (r.cv < 1 ? 'Y' : 'Z');
    });
    var aCount = sorted.filter(function (r) { return r.abc === 'A'; }).length;

    /* سلسلة إجمالي الطلب اليومي */
    var dailyTotal = days.map(function (d, i) { return rows.reduce(function (a, r) { return a + (byItem[r.id] ? byItem[r.id].qty[i] : 0); }, 0); });

    /* تقسيم لأسابيع (7 أيام) — للطلب المتقطّع التقلب على اليوم بيبقى مضخّم، والأسبوع أدق */
    function weeksOf(series) {
      var out = [], n = series.length, start = n - Math.floor(n / 7) * 7;
      for (var i = start; i < n; i += 7) {
        var sum = 0; for (var j = i; j < i + 7 && j < n; j++) sum += series[j];
        out.push(sum);
      }
      return out;
    }
    function ma(n) { var s = dailyTotal.slice(-n); return s.reduce(function (a, x) { return a + x; }, 0) / s.length; }
    var ma7 = ma(7), ma30 = ma(30), ma90 = ma(90);

    /* MAPE أسبوعي: توقّع كل أسبوع بمتوسط الـ4 أسابيع اللي قبله */
    var weekly = weeksOf(dailyTotal);
    var errs = [], hit = 0;
    for (var k = 4; k < weekly.length; k++) {
      var pred = (weekly[k - 1] + weekly[k - 2] + weekly[k - 3] + weekly[k - 4]) / 4;
      var act = weekly[k];
      if (act > 0) { errs.push(Math.abs(pred - act) / act); hit++; }
    }
    var mape = errs.length ? errs.reduce(function (a, x) { return a + x; }, 0) / errs.length : null;

    /* التكاليف الثابتة من الموظفين والمصاريف */
    var payroll = (O.employees || []).filter(function (e) { return e.status === 'شغال'; }).reduce(function (a, e) { return a + num(e.salary); }, 0);
    var expenses = (O.expenses || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var fixed = payroll + expenses;

    /* متوسط هامش الوحدة من آخر 30 يوم */
    var q30 = last30.reduce(function (a, o) { return a + num(o.qty); }, 0);
    var rev30 = last30.reduce(function (a, o) { return a + num(o.total); }, 0);
    var cst30 = last30.reduce(function (a, o) { return a + num(o.cost); }, 0);
    var contrib = q30 > 0 ? (rev30 - cst30) / q30 : 0;
    var avgPrice = q30 > 0 ? rev30 / q30 : 0;

    /* كاش 30 يوم */
    var paid30 = last30.filter(function (o) { return o.status === 'مدفوع'; }).reduce(function (a, o) { return a + num(o.total); }, 0);
    var collectRate = rev30 > 0 ? paid30 / rev30 : 0;
    var due = 0;
    try { due = num((window.QD.metrics(D) || {}).receivables); } catch (e) { due = 0; }
    var payables = (D.suppliers || []).reduce(function (a, s) { return a + num(s.balance); }, 0);

    var stockValue = rows.reduce(function (a, r) { return a + r.stock * r.cost; }, 0);
    var slow = rows.filter(function (r) { return r.cover == null || r.cover > 60; });
    var slowValue = slow.reduce(function (a, r) { return a + r.stock * r.cost; }, 0);

    var top20 = sorted.slice(0, Math.max(1, Math.round(sorted.length * 0.2)));
    var top20Share = totRev90 ? top20.reduce(function (a, r) { return a + r.rev90; }, 0) / totRev90 : 0;

    return {
      weekly: weekly, top20Share: top20Share, top20N: top20.length,
      rows: rows, sorted: sorted, days: days, dailyTotal: dailyTotal, totRev90: totRev90, aCount: aCount,
      ma7: ma7, ma30: ma30, ma90: ma90, mape: mape, mapeN: hit,
      payroll: payroll, expenses: expenses, fixed: fixed, contrib: contrib, avgPrice: avgPrice,
      q30: q30, rev30: rev30, cst30: cst30, paid30: paid30, collectRate: collectRate,
      due: due, payables: payables, stockValue: stockValue, slowValue: slowValue, slowCount: slow.length
    };
  }

  /* ---------- المعادلات (كل واحدة بتاخد أرقام وترجّع نتيجة + مدخلاتها) ---------- */
  function eoq(annualDemand, orderCost, unitCost, holdRate) {
    var H = unitCost * holdRate;
    if (!(annualDemand > 0) || !(H > 0)) return { ok: false };
    return { ok: true, H: H, value: Math.sqrt((2 * annualDemand * orderCost) / H), orders: annualDemand / Math.sqrt((2 * annualDemand * orderCost) / H) };
  }
  function safetyStock(z, sd, lead) { return z * sd * Math.sqrt(lead); }
  function rop(daily, lead, ss) { return daily * lead + ss; }
  function breakEven(fixed, contrib) { return contrib > 0 ? fixed / contrib : null; }
  function cashForecast(collectRate, rev30, fixed) { return collectRate * rev30 - fixed; }

  /* ---------- عرض ---------- */
  function head(t, d, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + d + '</div></div><div style="display:flex;gap:8px;align-items:center">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }
  function eqCard(o) {
    return '<div class="panel" style="padding:14px 16px">' +
      '<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">' +
      '<div><b style="font-size:13.5px">' + esc(o.title) + '</b>' +
      '<div class="mono" dir="ltr" style="font-size:11.5px;color:var(--gold);margin-top:6px;letter-spacing:0">' + esc(o.formula) + '</div></div>' +
      (o.go ? '<button class="btn sm" data-brain-go="' + esc(o.go) + '">' + esc(o.goLabel || 'افتح الشاشة') + '</button>' : '') + '</div>' +
      '<div style="margin-top:10px;font-size:11.5px;color:var(--muted);line-height:2">' + o.inputs.map(function (x) {
        return '<div style="display:flex;justify-content:space-between;gap:10px;border-top:1px solid var(--border);padding:3px 0"><span>' + esc(x[0]) + '</span><b class="mono" dir="ltr" style="color:var(--text)">' + esc(x[1]) + '</b></div>';
      }).join('') + '</div>' +
      '<div style="margin-top:10px;padding:10px 12px;border-radius:9px;background:var(--surface-2);border:1px solid rgba(216,183,120,.3)">' +
      '<div style="font-size:11px;color:var(--dim)">النتيجة</div><div style="font-size:15px;color:var(--gold);margin-top:2px">' + o.result + '</div>' +
      (o.note ? '<div style="font-size:11px;color:var(--muted);margin-top:6px;line-height:1.9">' + o.note + '</div>' : '') + '</div></div>';
  }

  function avgOf(rows, k) {
    var v = rows.filter(function (r) { return r[k] != null && isFinite(r[k]); });
    return v.length ? v.reduce(function (a, r) { return a + r[k]; }, 0) / v.length : 0;
  }
  function countPattern(rows, p) { return rows.filter(function (r) { return r.pattern === p; }).length; }

  function view() {
    var S = settings(), d = data();
    var totalDaily = d.dailyTotal.reduce(function (a, x) { return a + x; }, 0) / d.dailyTotal.length;
    var annual = totalDaily * 365;
    var wCost = d.rows.reduce(function (a, r) { return a + r.cost * r.qty90; }, 0) / (d.rows.reduce(function (a, r) { return a + r.qty90; }, 0) || 1);
    var e = eoq(annual, S.orderCost, wCost, S.holdRate);
    var sd = Math.sqrt(d.dailyTotal.reduce(function (a, x) { var m = totalDaily; return a + (x - m) * (x - m); }, 0) / d.dailyTotal.length);
    var ss = safetyStock(S.z, sd, S.lead);
    var rp = rop(totalDaily, S.lead, ss);
    var be = breakEven(d.fixed, d.contrib);
    var cash = cashForecast(d.collectRate, d.rev30, d.fixed);
    var topItems = d.sorted.filter(function (r) { return r.qty90 > 0; }).slice(0, 3);
    var coverAll = totalDaily > 0 ? d.rows.reduce(function (a, r) { return a + r.stock; }, 0) / totalDaily : 0;

    var cards = [];

    cards.push(eqCard({
      title: 'كمية الطلب الاقتصادية (EOQ)',
      formula: 'EOQ = √(2 · D · S / H)   H = تكلفة الوحدة × نسبة التخزين',
      inputs: [
        ['D — الطلب السنوي', fmt(annual) + ' وحدة'],
        ['S — تكلفة طلب واحد', money(S.orderCost)],
        ['H — تكلفة تخزين الوحدة/سنة', money(wCost * S.holdRate) + '  (' + money(wCost) + ' × ' + pct(S.holdRate) + ')'],
        ['المصدر', fmt(d.days.length) + ' يوم مبيعات · ' + fmt(d.rows.length) + ' صنف']
      ],
      result: e.ok ? 'اطلب ' + fmt(e.value) + ' وحدة في الطلب الواحد · حوالي ' + fmt1(e.orders) + ' طلب في السنة' : 'محتاج مبيعات ومخزون مسجلين',
      note: e.ok ? 'اطلب الكمية دي كل مرة بدل ما تطلب شوية كل يوم — أرخص في التوريد وأخف على المخزن.' : '',
      go: 'stock', goLabel: 'المخزون'
    }));

    cards.push(eqCard({
      title: 'نقطة إعادة الطلب (ROP) + مخزون الأمان',
      formula: 'SS = Z · σ · √L      ROP = (متوسط الاستهلاك اليومي × L) + SS',
      inputs: [
        ['متوسط الاستهلاك اليومي', fmt1(totalDaily) + ' وحدة/يوم'],
        ['σ — الانحراف المعياري للطلب اليومي', fmt2(sd) + ' وحدة (من ' + fmt(d.days.length) + ' يوم)'],
        ['L — مدة التوريد', fmt(S.lead) + ' يوم'],
        ['Z — مستوى الخدمة', fmt2(S.z) + '  (يعني خدمة 95٪)']
      ],
      result: 'اطلب لما المخزون يوصل ' + fmt(rp) + ' وحدة · منها ' + fmt(ss) + ' مخزون أمان',
      note: 'لو استنيت لحد ما يخلص، هتقف ' + fmt(S.lead) + ' يوم في المتوسط. الـSS بيغطي تقلب الطلب في المدة دي.',
      go: 'stock', goLabel: 'المخزون'
    }));

    cards.push(eqCard({
      title: 'تصنيف ABC (باريتو 80/20)',
      formula: 'ABC = ترتيب الأصناف بقيمة البيع تنازليًا، والتجميع التراكمي: A حتى 80٪ · B حتى 95٪ · C الباقي',
      inputs: [
        ['قيمة المبيعات (90 يوم)', money(d.totRev90)],
        ['عدد الأصناف', fmt(d.rows.length) + ' صنف'],
        ['أصناف A', fmt(d.aCount) + ' صنف = ' + fmt(d.aCount / (d.rows.length || 1) * 100) + '% من الأصناف']
      ],
      result: d.aCount + ' صنف من ' + d.rows.length + ' (' + fmt(d.aCount / (d.rows.length || 1) * 100) + '%) بيعملوا 80% من فلوسك',
      note: 'اختبار باريتو الحقيقي: أعلى ' + fmt(d.top20N) + ' صنف (20٪ من أصنافك) بيعملوا ' + pct(d.top20Share) + ' من المبيعات. ' +
        (d.top20Share >= 0.7 ? 'يعني عندك شوية أصناف مسيطرة — دي اللي تتابعها يوميًا.' : 'يعني مبيعاتك موزّعة على أصناف كتير — مفيش شوية أصناف شايلة المحل، وده بيصعّب الإدارة ويحتاج مراجعة تشكيلة.'),
      go: 'analytics', goLabel: 'التحليلات'
    }));

    cards.push(eqCard({
      title: 'تصنيف XYZ (ثبات الطلب)',
      formula: 'CV = σ / μ      X: CV < 0.5   ·   Y: 0.5 – 1.0   ·   Z: CV ≥ 1.0',
      inputs: [
        ['σ و μ', fmt2(sd) + ' / ' + fmt1(totalDaily) + ' وحدة'],
        ['CV على أساس أسبوعي', fmt2(d.rows.filter(function (r) { return r.wMean > 0; }).reduce(function (a, r) { return a + r.cv; }, 0) / (d.rows.filter(function (r) { return r.wMean > 0; }).length || 1)) + ' (متوسط الأصناف)'],
        ['أصناف X', fmt(d.rows.filter(function (r) { return r.xyz === 'X' && r.qty90 > 0; }).length) + ' · Y ' + fmt(d.rows.filter(function (r) { return r.xyz === 'Y' && r.qty90 > 0; }).length) + ' · Z ' + fmt(d.rows.filter(function (r) { return r.xyz === 'Z' && r.qty90 > 0; }).length)],
        ['ADI — الفترة بين الطلبات (متوسط الأصناف)', fmt2(avgOf(d.rows, 'adi')) + ' يوم'],
        ['CV² للطلبات الفعلية', fmt2(avgOf(d.rows, 'cvsq'))]
      ],
      result: (function () {
        var withSales = d.rows.filter(function (r) { return r.wMean > 0; });
        if (!withSales.length) return 'محتاج مبيعات مسجلة';
        var avgCv = withSales.reduce(function (a, r) { return a + r.cv; }, 0) / withSales.length;
        return 'متوسط تقلب الأصناف ' + fmt2(avgCv) + ' → ' + (avgCv < 0.5 ? 'الطلب ثابت (X) — ينفع تعتمد على متوسط بسيط' : (avgCv < 1 ? 'تقلب متوسط (Y) — خُد مخزون أمان' : 'تقلب عالي (Z) — اطلب على الحاجة، مش تخزين'));
      })(),
      note: 'تصنيف سينتيتوس-بويلان للأصناف المتقطعة (ADI × CV²): منتظم ' + fmt(countPattern(d.rows, 'منتظم')) + ' · متقلب ' + fmt(countPattern(d.rows, 'متقلب')) + ' · متقطع ' + fmt(countPattern(d.rows, 'متقطع')) + ' · متقطع ومتقلب ' + fmt(countPattern(d.rows, 'متقطع ومتقلب')) + '. الأصناف المتقطعة تتعامل بحد إعادة طلب أعلى مش بمتوسط يومي.',
      go: 'analytics', goLabel: 'التحليلات'
    }));

    cards.push(eqCard({
      title: 'تنبؤ الطلب (متوسط متحرك) + الخطأ',
      formula: 'MA(n) = مجموع آخر n يوم ÷ n      MAPE = متوسط |التوقع − الفعلي| ÷ الفعلي',
      inputs: [
        ['MA 7 أيام', fmt1(d.ma7) + ' وحدة/يوم'],
        ['MA 30 يوم', fmt1(d.ma30) + ' وحدة/يوم'],
        ['MA 90 يوم', fmt1(d.ma90) + ' وحدة/يوم'],
        ['MAPE على ' + fmt(d.mapeN) + ' يوم', d.mape == null ? '—' : pct(d.mape)]
      ],
      result: 'توقع الشهر الجاي ' + fmt(d.ma7 * 30) + ' وحدة (على MA7) · ' + fmt(d.ma30 * 30) + ' وحدة (على MA30)',
      note: d.mape == null ? 'محتاج مبيعات كفاية لحساب الخطأ.' : 'خطأ التوقع ' + pct(d.mape) + ' — كل ما يقل، المتوسط ده يبقى أدق للطلب.',
      go: 'analytics', goLabel: 'التحليلات'
    }));

    cards.push(eqCard({
      title: 'نقطة التعادل',
      formula: 'BE (وحدات) = التكاليف الثابتة ÷ هامش الوحدة      هامش الوحدة = سعر البيع − التكلفة',
      inputs: [
        ['التكاليف الثابتة/شهر', money(d.fixed) + '  (مرتبات ' + money(d.payroll) + ' + مصاريف ' + money(d.expenses) + ')'],
        ['هامش الوحدة', money(d.contrib)],
        ['متوسط سعر البيع', money(d.avgPrice)]
      ],
      result: be == null ? 'محتاج مبيعات مسجلة' : 'لازم تبيع ' + fmt(be) + ' وحدة/شهر (' + money(be * d.avgPrice) + ') عشان تغطي مصاريفك',
      note: be == null ? '' : 'اللي بعد كده مكسب. آخر 30 يوم بعت ' + fmt(d.q30) + ' وحدة — ' + (d.q30 >= be ? 'فوق التعادل بـ' + fmt(d.q30 - be) + ' وحدة' : 'ناقص ' + fmt(be - d.q30) + ' وحدة'),
      go: 'money', goLabel: 'الفلوس'
    }));

    cards.push(eqCard({
      title: 'توقع الكاش 30 يوم',
      formula: 'الكاش المتوقع = (نسبة التحصيل × إيراد الشهر) − التكاليف الثابتة',
      inputs: [
        ['نسبة التحصيل (مدفوع ÷ إجمالي)', pct(d.collectRate)],
        ['إيراد آخر 30 يوم', money(d.rev30)],
        ['المدفوع فعلًا', money(d.paid30)],
        ['مستحق على العملاء', money(d.due) + ' · مستحق للموردين ' + money(d.payables)]
      ],
      result: (cash >= 0 ? 'فاضي ' : 'ناقص ') + money(Math.abs(cash)) + ' كاش حر آخر الشهر',
      note: 'لو حصّلت نص المستحق (' + money(d.due * 0.5) + ') الكاش يبقى ' + money(cash + d.due * 0.5) + '.',
      go: 'money', goLabel: 'الفلوس'
    }));

    cards.push(eqCard({
      title: 'عمر المخزون والفلوس المحبوسة',
      formula: 'أيام التغطية = المخزون ÷ متوسط الاستهلاك اليومي      الفلوس المحبوسة = المخزون × التكلفة',
      inputs: [
        ['قيمة المخزون', money(d.stockValue)],
        ['تغطية إجمالية', fmt1(coverAll) + ' يوم'],
        ['أصناف فوق 60 يوم', fmt(d.slowCount) + ' صنف'],
        ['فلوس محبوسة فيها', money(d.slowValue)]
      ],
      result: fmt(d.slowCount) + ' صنف بيحبسوا ' + money(d.slowValue) + ' من كاشك',
      note: 'دي فلوس واقفة على الرف — عرض أو تخفيض بيرجّعها كاش.',
      go: 'stock', goLabel: 'المخزون'
    }));

    /* جدول ABC/XYZ */
    var abcRows = d.sorted.filter(function (r) { return r.qty90 > 0; }).slice(0, 8).map(function (r) {
      return '<tr><td><b>' + esc(r.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.cat) + '</div></td>' +
        '<td class="num">' + fmt(r.qty90) + '</td><td class="num">' + money(r.rev90) + '</td>' +
        '<td class="num">' + pct(r.share) + '</td><td class="num">' + pct(r.cumShare) + '</td>' +
        '<td><span class="tag ' + (r.abc === 'A' ? 'ok' : (r.abc === 'B' ? 'warn' : '')) + '">' + r.abc + '</span></td>' +
        '<td><span class="tag ' + (r.xyz === 'X' ? 'ok' : (r.xyz === 'Y' ? 'warn' : 'bad')) + '">' + r.xyz + '</span></td>' +
        '<td class="num">' + fmt2(r.cv) + '</td>' +
        '<td class="num">' + (r.adi == null ? '—' : fmt2(r.adi)) + '</td>' +
        '<td><span class="tag">' + esc(r.pattern) + '</span></td></tr>';
    }).join('') || '<tr><td colspan="10" style="padding:16px;color:var(--muted)">مفيش مبيعات في آخر 90 يوم.</td></tr>';

    var eoqRows = topItems.map(function (r) {
      var it = eoq(r.daily * 365, S.orderCost, r.cost, S.holdRate);
      var ssI = safetyStock(S.z, r.sd, r.lead);
      var rpI = rop(r.daily, r.lead, ssI);
      return '<tr><td><b>' + esc(r.name) + '</b></td>' +
        '<td class="num">' + fmt1(r.daily) + '</td>' +
        '<td class="num">' + (it.ok ? fmt(it.value) : '—') + '</td>' +
        '<td class="num">' + fmt(ssI) + '</td>' +
        '<td class="num">' + fmt(rpI) + '</td>' +
        '<td class="num" style="color:' + (r.stock < rpI ? 'var(--red)' : 'var(--green)') + '">' + fmt(r.stock) + '</td>' +
        '<td>' + (r.stock < rpI ? '<span class="tag bad">اطلب دلوقتي</span>' : '<span class="tag ok">مغطّى</span>') + '</td></tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--muted)">محتاج أصناف اتباعت في آخر 90 يوم.</td></tr>';

    return head('العقل الذكي', 'كل اقتراح هنا بيتحسب بمعادلة مكتوبة من بيانات محلك — نفس المدخلات تطلع نفس المخرجات بالظبط.',
      '<button class="btn" data-brain-go="hub">نظرة عامة</button>',
      '<span class="chip gold">' + fmt(cards.length) + ' معادلة</span><span class="chip">' + fmt(d.days.length) + ' يوم بيانات</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('متوسط الطلب اليومي', fmt1(totalDaily) + ' وحدة', 'من ' + fmt(d.days.length) + ' يوم', 'blue') +
      kpi('أصناف A', fmt(d.aCount) + ' من ' + fmt(d.rows.length), 'ببيعوا 80% من الفلوس', 'gold') +
      kpi('خطأ التوقع (MAPE أسبوعي)', d.mape == null ? '—' : pct(d.mape), d.mape == null ? 'محتاج بيانات' : 'أقل = أدق · ' + fmt(d.weekly.length) + ' أسبوع', d.mape != null && d.mape < 0.3 ? 'green' : 'orange') +
      kpi('كاش متوقع 30 يوم', money(cash), 'بعد التكاليف الثابتة', cash >= 0 ? 'green' : 'red') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' + cards.join('') + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ABC / XYZ — أعلى 8 أصناف بقيمة البيع (90 يوم)</h2><div class="spacer"></div><span class="chip">باريتو + معامل التباين</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>الكمية</th><th>قيمة البيع</th><th>النسبة</th><th>تراكمي</th><th>ABC</th><th>XYZ</th><th>CV أسبوعي</th><th>ADI</th><th>نمط الطلب</th></tr></thead><tbody>' + abcRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>EOQ و ROP لأهم 3 أصناف</h2><div class="spacer"></div><span class="chip">بالمعادلة على كل صنف</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>معدل الطلب/يوم</th><th>EOQ</th><th>مخزون أمان</th><th>نقطة الطلب</th><th>المخزون الحالي</th><th>الحالة</th></tr></thead><tbody>' + eoqRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مدخلات المعادلات (بتتحفظ وتتدخل في كل حساب)</h2><div class="spacer"></div><span class="chip gold">حتمي</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:end">' +
      '<label><div class="fl">تكلفة طلب واحد (S)</div><input class="input" id="bmS" inputmode="decimal" value="' + fmt(S.orderCost) + '"></label>' +
      '<label><div class="fl">نسبة التخزين السنوية (H)</div><input class="input" id="bmH" inputmode="decimal" value="' + fmt(S.holdRate * 100) + '"></label>' +
      '<label><div class="fl">مدة التوريد (L) بالأيام</div><input class="input" id="bmL" inputmode="numeric" value="' + fmt(S.lead) + '"></label>' +
      '<div style="justify-self:start"><button class="btn primary" id="bmSave">احسب تاني</button></div>' +
      '<div style="grid-column:1/5;font-size:11px;color:var(--dim)">Z ثابت على ' + fmt2(S.z) + ' (خدمة 95٪). الحساب كله جمع وضرب وقسمة وجذر تربيعي على بياناتك — مفيش عشوائية ولا ترتيب بيتغير.</div></div></div>';
  }

  function bind() {
    document.querySelectorAll('[data-brain-go]').forEach(function (b) {
      b.onclick = function () { if (window.__qarar2) window.__qarar2.go(this.getAttribute('data-brain-go')); };
    });
    var sv = $('bmSave');
    if (sv) sv.onclick = function () {
      saveSettings({
        orderCost: num(String(($('bmS') || {}).value || '').replace(/[^\d.]/g, ''), 150),
        holdRate: num(String(($('bmH') || {}).value || '').replace(/[^\d.]/g, ''), 20) / 100,
        lead: Math.max(1, num(String(($('bmL') || {}).value || '').replace(/[^\d.]/g, ''), 7))
      });
      if (window.__qarar2) window.__qarar2.go('brain');
    };
  }

  window.QBrainMath = { view: view, bind: bind, data: data, settings: settings, eoq: eoq, safetyStock: safetyStock, rop: rop, breakEven: breakEven, cashForecast: cashForecast };
})();
