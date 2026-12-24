/* QARAR 2 — الوظائف اللي بتخلي المحل يشتغل من أول يوم:
   معالج ترحيب (بيانات ← استيراد ← رصيد افتتاحي ← أول فاتورة)، شاشة كاشير سريعة، وشاشة قفل اليوم.
   مفيش ستايل جديد: بتستخدم نفس الكلاسات الموجودة (panel / input / btn / kpi / page-head). */
(function () {
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function $id(id) { return document.getElementById(id); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function head(title, desc) { return '<div class="page-head"><div><h1>' + esc(title) + '</h1><div class="desc">' + esc(desc) + '</div></div></div>'; }

  /* ================= 1) شاشة كاشير سريعة ================= */
  var cart = [];
  /* مفتاح عدم ازدواج لمحاولة بيع السلة الحالية: نقر مزدوج/إعادة بعد فشل
     خزنة بنفس المفتاح يرجع نفس الفاتورة من QRetail بدل فاتورة ودين تانيين.
     بيتصفّر بعد نجاح البيع أو مسح السلة أو تبديل الحساب. */
  var sellKey = null;
  function newSellKey() {
    if (!sellKey) sellKey = 'quick-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e9).toString(36);
    return sellKey;
  }
  /* سلة معالج الترحيب ونافذته في ذاكرة الوحدة مش closure النافذة:
     مستمع تبديل الحساب لازم يوصلها ويصفّرها ويقفل النافذة، وإلا سلة
     حساب تتباع تحت حساب تاني بنفس SKU. acctGen بيبطل handlers
     النافذة القديمة وتنقّل خطواتها المؤجل بعد التبديل. */
  var wcart = [], wizardApi = null, acctGen = 0;
  function cartTotal() { return cart.reduce(function (a, l) { return a + num(l.qty) * num(l.price); }, 0); }
  function renderCart() {
    var body = $id('qsRows');
    if (!body) return;
    body.innerHTML = cart.length ? cart.map(function (l, i) {
      return '<tr><td>' + esc(l.label) + '</td>' +
        '<td class="num"><input class="input num" style="width:70px;min-height:44px" aria-label="كمية ' + esc(l.label) + '" data-qty="' + i + '" value="' + l.qty + '" inputmode="decimal"></td>' +
        '<td class="num">' + money(l.price) + '</td><td class="num">' + money(num(l.qty) * num(l.price)) + '</td>' +
        '<td><button class="btn sm ghost" style="min-height:44px" aria-label="شيل ' + esc(l.label) + ' من السلة" data-rm="' + i + '">شيل</button></td></tr>';
    }).join('') : '<tr class="qEmptyRow"><td colspan="5" style="padding:10px;color:var(--text-2)">امسح باركود أو ابحث عن صنف — Enter بيضيف.</td></tr>';
    var tot = $id('qsTotal');
    if (tot) {
      var vr = ($id('qsVat') || {}).value;
      var vp = String(vr == null ? '' : vr).trim() === '' ? null : num(vr);
      var base = cartTotal();
      if (vp != null && vp > 0 && base > 0) {
        var vv = base * vp / 100;
        tot.innerHTML = money(base) + ' + ضريبة ' + fmt(vp) + '٪ ' + money(vv) + ' = <b>' + money(base + vv) + '</b>';
      } else {
        tot.textContent = money(base);
      }
    }
    body.querySelectorAll('[data-rm]').forEach(function (b) {
      b.onclick = function () { cart.splice(Number(b.getAttribute('data-rm')), 1); renderCart(); };
    });
    body.querySelectorAll('[data-qty]').forEach(function (inp) {
      inp.onchange = function () { cart[Number(inp.getAttribute('data-qty'))].qty = num(inp.value) || 1; renderCart(); };
    });
  }
  function addByCode(code) {
    var it = window.QItems.find(code);
    var msg = $id('qsMsg');
    if (!it) { if (msg) { msg.textContent = 'الصنف مش موجود: ' + code; msg.className = 'qdate-hint bad'; } return; }
    newSellKey();
    var line = cart.filter(function (l) { return l.sku === it.sku; })[0];
    if (line) line.qty = num(line.qty) + 1;
    else cart.push({ sku: it.sku, label: window.QItems.label(it), qty: 1, price: window.QItems.priceFor(it, 'تجزئة') || num(it.priceRetail) });
    if (msg) { msg.textContent = 'اتضاف: ' + window.QItems.label(it); msg.className = 'qdate-hint ok'; }
    var inp = $id('qsCode'); if (inp) { inp.value = ''; inp.focus(); }
    renderCart();
  }
  function posCount() { try { return (window.QItems && window.QItems.list) ? window.QItems.list().length : 0; } catch (e) { return 0; } }
  function importFromStock() {
    var D = null;
    try { D = window.QD.load(); } catch (e) { return { ok: false, msg: 'مش قادر أقرا المخزون' }; }
    var items = (D && D.items) || [];
    if (!items.length) return { ok: false, msg: 'المخزون فاضي — ضيف أصناف الأول' };
    var lines = ['اسم,باركود,سعر البيع,جملة,تكلفة,رصيد'];
    items.forEach(function (i) {
      lines.push([String(i.name || '').replace(/,/g, '،'), String(i.id || ''), num(i.price), num(i.price), num(i.cost), num(i.stock)].join(','));
    });
    if (!window.QShop || !window.QShop.importItems) return { ok: false, msg: 'الاستيراد مش متاح' };
    return window.QShop.importItems(lines.join('\n'));
  }

  function cashierView() {
    setTimeout(function () {
      var ib = $id('qsImport');
      if (ib) ib.onclick = function () {
        var r = importFromStock();
        var msg = $id('qsMsg');
        if (!r || r.ok === false) { if (msg) { msg.textContent = (r && r.msg) || 'الاستيراد فشل'; msg.className = 'qdate-hint bad'; } return; }
        try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتضاف ' + fmt(r.added) + ' صنف للكاشير' + ((r.skipped && r.skipped.length) ? ' · اتخطى ' + fmt(r.skipped.length) : '')); } catch (e) {}
        if (window.__qarar2) window.__qarar2.go('cashier');
      };
      var inp = $id('qsCode');
      if (inp) inp.focus();
      var save = function () {
        var msg = $id('qsMsg');
        if (!cart.length) { if (msg) { msg.textContent = 'السلة فاضية — ضيف صنف الأول'; msg.className = 'qdate-hint bad'; } return; }
        /* trim قبل فحص الآجل: « عميل نقدي » بمسافات كان بيعدّي كاسم عميل
           والدين يتحسب على عميل وهمي. الاسم المبعوت للبيع هو المtrimّم. */
        var client = String(($id('qsClient') || {}).value || '').trim() || 'عميل نقدي';
        var method = ($id('qsMethod') || {}).value || 'كاش';
        var onCredit = method === 'آجل';
        if (onCredit && client === 'عميل نقدي') {
          if (msg) { msg.textContent = 'البيع الآجل محتاج اسم العميل عشان يتحسب عليه'; msg.className = 'qdate-hint bad'; }
          return;
        }
        var vatRaw = ($id('qsVat') || {}).value;
        var vatPct = String(vatRaw == null ? '' : vatRaw).trim() === '' ? null : num(vatRaw);
        if (vatPct != null && (vatPct < 0 || vatPct > 100)) { if (msg) { msg.textContent = 'نسبة الضريبة لازم تكون بين 0 و 100'; msg.className = 'qdate-hint bad'; } return; }
        var r = window.QRetail.sell({ client: client, customerType: 'تجزئة', method: method, onCredit: onCredit,
          idemKey: newSellKey(),
          vatPct: vatPct == null ? undefined : vatPct,
          lines: cart.map(function (l) { return { sku: l.sku, qty: l.qty, price: l.price }; }) });
        if (!r.ok) { if (msg) { msg.textContent = r.msg; msg.className = 'qdate-hint bad'; } return; }
        var inv = r.invoice;
        cart = []; sellKey = null; renderCart();
        /* المدفوع والمتبقي في وش الكاشير وقت البيع، مش الإجمالي بس —
           الآجل لازم يبان متبقيه قبل ما العميل يمشي */
        var exact = function (n) { return String(Math.round(num(n) * 100) / 100) + ' ج'; };
        var payInfo = ' · مدفوع ' + exact(inv.paid) +
          (num(inv.remaining) > 0.004 ? ' · متبقي آجل ' + exact(inv.remaining) + ' على ' + client : '') +
          (num(inv.change) > 0.004 ? ' · الباقي للعميل ' + exact(inv.change) : '') +
          (r.warning ? ' · ' + r.warning : '');
        if (msg) { msg.textContent = 'فاتورة ' + inv.no + ' — ' + money(inv.total) + payInfo; msg.className = 'qdate-hint ok'; }
        var last = $id('qsLast');
        /* بوابة وهمي/تالف (موجة 3): الزرارين disabled والسبب ظاهر جنبهم،
           والحارس الحقيقي إعادة فحص جوه المعالج نفسه فالنقر القسري أو
           إزالة disabled صفر طباعة وصفر واتساب/نسخ، والسبب العربي بيظهر
           في رسالة الكاشير. canJudge وحده ما يقفلش (انظر QShop.receiptGate). */
        var gateOf = function (what) {
          try { return (window.QShop && window.QShop.receiptGate) ? window.QShop.receiptGate(what, inv) : null; }
          catch (e) { return null; }
        };
        var pGate = gateOf('طباعة الإيصال'), wGate = gateOf('إرسال الإيصال واتساب');
        var gateAttr = function (g) { return g ? ' disabled title="' + esc(g.msg) + '"' : ''; };
        if (last) last.innerHTML = 'آخر فاتورة: <b>' + esc(inv.no) + '</b> · ' + money(inv.total) + esc(payInfo) +
          ' <button class="btn sm" id="qsPrint"' + gateAttr(pGate) + '>اطبع</button>' +
          ' <button class="btn sm ghost" id="qsWa"' + gateAttr(wGate) + '>واتساب</button>' +
          (pGate || wGate ? '<div class="qdate-hint bad">' + esc((pGate || wGate).msg) + '</div>' : '');
        var showGate = function (g) {
          var m = $id('qsMsg');
          if (m) { m.textContent = g.msg; m.className = 'qdate-hint bad'; }
        };
        var pb = $id('qsPrint');
        if (pb) pb.onclick = function () {
          var g = gateOf('طباعة الإيصال');
          if (g) { showGate(g); return; }
          var pr = window.QShop.print(inv);
          if (pr && pr.ok === false && pr.msg) showGate(pr);
        };
        var wb = $id('qsWa');
        if (wb) wb.onclick = function () {
          var g = gateOf('إرسال الإيصال واتساب');
          if (g) { showGate(g); return; }
          var txt = window.QShop.waText(inv);
          if (!txt) { var g2 = gateOf('إرسال الإيصال واتساب'); if (g2) showGate(g2); return; }
          alert(txt);
        };
      };
      var add = function () { var v = ($id('qsCode') || {}).value; if (v) addByCode(v); };
      if (inp) inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } };
      var ab = $id('qsAdd'); if (ab) ab.onclick = add;
      var sv = $id('qsSave'); if (sv) sv.onclick = save;
      var vf = $id('qsVat'); if (vf) vf.oninput = function () { renderCart(); };
      var cl = $id('qsClear'); if (cl) cl.onclick = function () { cart = []; sellKey = null; renderCart(); };
      document.onkeydown = function (e) {
        if (!document.getElementById('qsCode')) return; /* الشاشة اتقفلت — مفيش اختصارات */
        if (e.key === 'F2') { e.preventDefault(); if (inp) inp.focus(); }
        else if (e.key === 'F4') { e.preventDefault(); save(); }
        else if (e.key === 'F8') { e.preventDefault(); cart = []; sellKey = null; renderCart(); }
      };
      renderCart();
    }, 30);
    var posN = posCount(), stockN = 0;
    try { stockN = ((window.QD.load() || {}).items || []).length; } catch (e) { stockN = 0; }
    var emptyBanner = (posN || !stockN) ? '' :
      '<div class="panel" style="padding:14px;margin-bottom:12px;border-color:rgba(194,65,12,.35)"><b>الكاشير لسه مفيهوش أصناف</b>' +
      '<div style="font-size:12.5px;color:var(--text-2);margin-top:4px;line-height:1.7">عندك <b>' + fmt(stockN) + '</b> صنف في المخزون، بس كتالوج الكاشير فاضي — يعني أي باركود هتقوله «الصنف مش موجود». استوردهم مرة واحدة.</div>' +
      '<button class="btn primary" id="qsImport" style="margin-top:10px">استورد أصناف المخزون (' + fmt(stockN) + ')</button></div>';
    return head('كاشير', 'بيع من شاشة واحدة: امسح/اكتب الصنف، ضيفه للسلة، اختار الدفع، واحفظ. الآجل محتاج اسم عميل. F2 باركود · F4 حفظ · F8 مسح') +
      emptyBanner +
      '<div class="panel qCashPanel" style="padding:14px">' +
      '<div class="qCashGrid" style="display:grid;grid-template-columns:2fr auto 1fr 1fr .8fr;gap:8px;align-items:end">' +
      '<label><div class="fl">باركود أو اسم الصنف</div><input class="input" id="qsCode" placeholder="امسح الباركود هنا"></label>' +
      '<button class="btn sm primary" id="qsAdd" style="min-height:44px">ضيف للسلة</button>' +
      '<label><div class="fl">العميل</div><input class="input" id="qsClient" value="عميل نقدي"></label>' +
      '<label><div class="fl">الدفع</div><select class="input" id="qsMethod"><option>كاش</option><option>كارت</option><option>تحويل</option><option>آجل</option></select></label>' +
      '<label><div class="fl">ضريبة % (اختياري)</div><input class="input num" id="qsVat" inputmode="decimal" placeholder="سيبه فاضي لو مفيش"></label></div>' +
      '<div style="font-size:11.5px;color:var(--text-2);margin-top:6px">الضريبة سطر منفصل في الفاتورة — مش بتتضاف على سعر الصنف. سيبها فاضية والفواتير تفضل زي ما هي.</div>' +
      '<div id="qsMsg" class="qdate-hint" role="status" aria-live="polite"></div>' +
      '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>الصنف</th><th>كمية</th><th>سعر</th><th>إجمالي</th><th></th></tr></thead><tbody id="qsRows"></tbody></table>' +
      '<div class="qCashTotals" style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">' +
      '<div style="font-size:20px;font-weight:700">الإجمالي: <span id="qsTotal">0 ج</span></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn sm ghost" id="qsClear" style="min-height:44px">مسح السلة</button>' +
      '<button class="btn sm primary" id="qsSave" style="min-height:44px">حفظ الفاتورة (F4)</button></div></div>' +
      '<div id="qsLast" class="qm-note" style="margin-top:10px"></div></div>';
  }

  /* ================= 2) شاشة قفل اليوم ================= */
  /* يوم القاهرة صراحةً مهما كان توقيت الجهاز: فاتورة 22:47 UTC هي
     00:47 القاهرة اليوم اللي بعده، فتتحسب على يوم القاهرة في كل الأسطح.
     التاريخ المجرد YYYY-MM-DD تاريخ مقصود بيمر زي ما هو. */
  function cairoDay(v) {
    var t = String(v == null ? '' : v).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
    var d = v ? new Date(v) : new Date();
    if (!isFinite(d.getTime())) return '';
    try {
      var parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Cairo',
        year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(d);
      var o = {};
      parts.forEach(function (p) { o[p.type] = p.value; });
      return o.year + '-' + o.month + '-' + o.day;
    } catch (e) {
      try { return window.QDay.iso(d); } catch (e2) { return t.slice(0, 10); }
    }
  }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  /* ملخص يوم واحد بمصدر واحد لكل رقم — نفس مصدر النظرة العامة:
     مبيعات/آجل جديد من QD.salesRows (طلبات+كاشير+يدوي، شامل الضريبة)،
     تحصيل من دفعات الفواتير بتاريخ الدفعة نفسها، مرتجعات من إشعارات
     الكاشير، مصروفات ودرج من حركات الخزنة. قبل كده قفل اليوم كان
     بيحسب مبيعات فواتير الكاشير بس، والنظرة العامة شهر من salesRows،
     والخزنة طلبات مسطحة بس — تلات أرقام لليوم الواحد. الفرق المقصود
     الوحيد الباقي: «مبيعات الشهر» في النظرة العامة فترة شهر موسومة،
     وده ملخص يوم واحد موسوم بتاريخه. */
  function daySummary(day) {
    var k = /^\d{4}-\d{2}-\d{2}$/.test(String(day || '')) ? String(day) : cairoDay(day || Date.now());
    var rows = [];
    try {
      var D = (window.QD && window.QD.load) ? window.QD.load() : {};
      rows = (window.QD && window.QD.salesRows) ? (window.QD.salesRows(D) || []) : [];
    } catch (e) { rows = []; }
    var dayRows = rows.filter(function (r) { return r && String(r.date || '') === k; });
    var sales = r2(dayRows.reduce(function (a, r) { return a + num(r.total) + num(r.tax); }, 0));
    var creditDue = r2(dayRows.reduce(function (a, r) { return a + Math.max(0, num(r.due)); }, 0));
    var NON_CASH = ['رصيد عميل', 'تخفيض متبقي آجل', 'آجل', 'استبدال'];
    var byMethod = {}, collections = 0;
    function addPay(p, invAt) {
      if (!p || p.kind === 'مرتجع') return;
      var m = String(p.method || 'كاش').trim() || 'كاش';
      if (NON_CASH.indexOf(m) > -1) return;
      var amt = r2(p.amount);
      if (!amt || cairoDay(p.at || invAt) !== k) return;
      byMethod[m] = r2((byMethod[m] || 0) + amt);
      collections = r2(collections + amt);
    }
    try {
      ((window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [])
        .forEach(function (inv) { (inv.payments || []).forEach(function (p) { addPay(p, inv.at); }); });
    } catch (e2) {}
    try {
      if (window.QInvoices && window.QInvoices.list)
        window.QInvoices.list({}).forEach(function (inv) {
          if (!inv || inv.src === 'retail' || inv.status === 'ملغية') return;
          (inv.payments || []).forEach(function (p) { addPay(p, inv.at || inv.date); });
        });
    } catch (e3) {}
    var cns = [];
    try {
      cns = ((window.QRetail && window.QRetail.creditNotes) ? window.QRetail.creditNotes() : [])
        .filter(function (c) { return cairoDay(c.at) === k; });
    } catch (e4) { cns = []; }
    var returnsTotal = r2(cns.reduce(function (a, c) { return a + num(c.refundTotal); }, 0));
    var cashReturns = r2(cns.filter(function (c) { return c.settle === 'رد نقدي'; })
      .reduce(function (a, c) { return a + num(c.refundTotal); }, 0));
    var expenses = 0, expensesDrawer = 0, drawer = null, wallet = null, bank = null;
    try {
      if (window.QCashbox && window.QCashbox.load) {
        var p0 = window.QCashbox.load();
        drawer = r2(window.QCashbox.drawer(p0));
        wallet = r2(window.QCashbox.wallet(p0));
        bank = r2(window.QCashbox.bank(p0));
        (p0.moves || []).forEach(function (m) {
          if (!m || cairoDay(m.ts) !== k) return;
          var sign = (m.type === 'مصروف' || m.type === 'مصروف ثابت') ? 1
            : m.type === 'عكس مصروف' ? -1 : 0;
          if (!sign) return;
          expenses = r2(expenses + sign * num(m.amount));
          if ((m.account || 'درج') === 'درج') expensesDrawer = r2(expensesDrawer + sign * num(m.amount));
        });
      }
    } catch (e5) { drawer = null; }
    return { day: k, timezone: 'Africa/Cairo', invoices: dayRows.length,
      sales: sales, returns: cns.length, returnsTotal: returnsTotal, cashReturns: cashReturns,
      net: r2(sales - returnsTotal), collections: collections, byMethod: byMethod,
      collectedCash: byMethod['كاش'] || 0,
      creditDue: creditDue, expenses: expenses, expensesDrawer: expensesDrawer,
      drawer: drawer, wallet: wallet, bank: bank,
      source: 'مبيعات وآجل من مصدر المبيعات الموحد (طلبات+كاشير+يدوي) · تحصيل بتاريخ الدفعة · مرتجع بإشعاراته · مصروفات ودرج من حركات الخزنة · اليوم بتوقيت القاهرة' };
  }
  function dayCloseView() {
    var dc = window.QShop.dayClose();
    var sum = daySummary(dc.day);
    var rcv = window.QShop.receivables();
    var shifts = (window.QShift && window.QShift.all) ? window.QShift.all() : [];
    var open = shifts.filter(function (s) { return !s.closed; });
    var pending = (window.QShift && window.QShift.pending) ? window.QShift.pending() : [];
    /* byMethod تحصيل فعلي بتاريخ الدفعة بس (حتى على فاتورة قديمة).
       تخفيض المتبقي بالمرتجع دين نقص مش فلوس دخلت، فكارت مستقل صريح
       بره «تحصيل اليوم» — كان بيظهر كوسيلة تحصيل وده مضلل. */
    var byM = Object.keys(sum.byMethod).map(function (k) {
      return '<div class="kpi"><div class="k"><span class="mono">تحصيل ' + esc(k) + '</span></div><div class="v num">' + money(sum.byMethod[k]) + '</div><div class="d">دفعات دخلت النهاردة بتاريخها</div></div>';
    }).join('') +
      (num(dc.debtCutReturn) > 0.004
        ? '<div class="kpi"><div class="k"><span class="mono">تخفيض متبقي بمرتجع</span></div><div class="v num">' + money(dc.debtCutReturn) +
          '</div><div class="d">مش تحصيل نقدي — دين نقص بمرتجع</div></div>'
        : '');
    var treasuryNote = (dc.treasuryCashIn != null && Math.abs(sum.collectedCash - num(dc.treasuryCashIn)) <= 0.01)
      ? '<div class="qm-note" style="margin-top:10px">تحصيل الكاش النهاردة (' + money(sum.collectedCash) +
        ') مطابق لداخل الخزنة النهاردة (درج ' + money(dc.treasuryCashIn) + ') — نفس اليوم بتوقيت القاهرة ونفس المصدر.</div>'
      : dc.treasuryMatch === true
      ? '<div class="qm-note" style="margin-top:10px">تحصيل الكاش والمحفظة النهاردة مطابق لداخل الخزنة النهاردة (درج ' +
        money(dc.treasuryCashIn) + ' · محفظة ' + money(dc.treasuryWalletIn) + ').</div>'
      : (dc.treasuryMatch === false
        ? '<div class="qm-note bad" style="margin-top:10px">تحصيل اليوم (كاش ' + money(dc.collectedCash) + ' · محفظة ' + money(dc.collectedWallet) +
          ') مش مطابق لداخل خزنة اليوم (درج ' + money(dc.treasuryCashIn) + ' · محفظة ' + money(dc.treasuryWalletIn) +
          ') — راجع حركات الخزنة المعلّقة أو تحصيل اتسجل بره الفواتير.</div>'
        : '');
    var rcvRows = rcv.map(function (r) {
      var late = num(r.oldestDays) >= 30;
      return '<tr><td>' + esc(r.client) + (r.count > 1 ? ' <span style="font-size:10.5px;color:var(--text-2)">(' + fmt(r.count) + ' فاتورة)</span>' : '') + '</td>' +
        '<td class="num" style="color:' + (late ? 'var(--red)' : 'inherit') + '">' + (r.oldestDays == null ? '—' : (r.oldestDays === 0 ? 'النهاردة' : 'من ' + fmt(r.oldestDays) + ' يوم')) + '</td>' +
        '<td class="num">' + money(r.due) + '</td></tr>';
    }).join('');
    /* طباعة تقرير قفل اليوم هي الطباعة التانية الوحيدة في quick: نفس
       بوابة الوهمي/التالف (تقرير من بيانات تجريبية/تالفة ما يتطبعش
       كأنه قفل يوم حقيقي)، disabled بسبب ظاهر + إعادة فحص جوه المعالج
       ضد النقر القسري. أرقام الشاشة نفسها ما بتتغيرش. مفيش نسخ/تنزيل/
       مشاركة تانية في الملف. */
    var dcGate = null;
    try { dcGate = (window.QShop && window.QShop.receiptGate) ? window.QShop.receiptGate('طباعة تقرير قفل اليوم') : null; }
    catch (e) { dcGate = null; }
    setTimeout(function () {
      var b = $id('dcPrint');
      if (b) b.onclick = function () {
        var g = null;
        try { g = (window.QShop && window.QShop.receiptGate) ? window.QShop.receiptGate('طباعة تقرير قفل اليوم') : null; }
        catch (e2) { g = null; }
        if (g) {
          var m = $id('dcGateMsg');
          if (m) { m.textContent = g.msg; m.className = 'qdate-hint bad'; }
          return;
        }
        window.print();
      };
    }, 30);
    var verdict = sum.invoices || sum.collections || sum.expenses
      ? 'حكم اليوم (' + sum.day + ' بتوقيت القاهرة): بعت ' + money(sum.sales) +
        '، صافي بعد المرتجعات ' + money(sum.net) + '، حصّلت ' + money(sum.collections) +
        '، ولسه آجل من مبيعات اليوم ' + money(sum.creditDue) +
        '، مصروفات اليوم ' + money(sum.expenses) +
        (sum.drawer != null ? '، والدرج المسجل دلوقتي ' + money(sum.drawer) : '') + '.'
      : 'حكم اليوم (' + sum.day + ' بتوقيت القاهرة): لسه مفيش بيع ولا تحصيل ولا مصروف مسجل النهاردة — أول فاتورة من الكاشير هتظهر هنا وفي النظرة العامة بنفس الرقم.';
    return head('قفل اليوم', 'تقرير واحد ليوم واحد بتوقيت القاهرة: بعت · حصّلت · آجل · مرتجعات · مصروفات · الدرج · مين مديون') +
      '<div class="panel" style="padding:14px;margin-bottom:12px"><b>' + esc(verdict) + '</b>' +
      '<div style="font-size:11.5px;color:var(--text-2);margin-top:6px;line-height:1.8">' + esc(sum.source) +
      '. «مبيعات الشهر» في النظرة العامة فترة شهر موسومة، فطبيعي تختلف عن يوم واحد — أما رقم اليوم نفسه فمصدره واحد هنا وهناك.</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
      '<button class="btn primary" style="min-height:44px" onclick="window.__qarar2&&window.__qarar2.go(\'cashier\')">افتح الكاشير</button>' +
      '<button class="btn" style="min-height:44px" onclick="window.__qarar2&&window.__qarar2.go(\'hub\')">النظرة العامة</button></div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<div class="kpi"><div class="k"><span class="mono">فواتير/طلبات اليوم</span></div><div class="v num">' + fmt(sum.invoices) + '</div><div class="d">' + esc(sum.day) + ' · القاهرة</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">مبيعات اليوم</span></div><div class="v num">' + money(sum.sales) + '</div><div class="d">شامل الضريبة · مصدر موحد</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">مرتجعات اليوم</span></div><div class="v num">' + money(sum.returnsTotal) + '</div><div class="d">' + fmt(sum.returns) + ' إشعار النهاردة</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">صافي مبيعات اليوم</span></div><div class="v num">' + money(sum.net) + '</div><div class="d">مبيعات اليوم − مرتجعات اليوم</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">تحصيل اليوم</span></div><div class="v num">' + money(sum.collections) + '</div><div class="d">دفعات دخلت النهاردة أيًا كان تاريخ فاتورتها</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">آجل مبيعات اليوم</span></div><div class="v num">' + money(sum.creditDue) + '</div><div class="d">متبقي على عملاء من بيع النهاردة</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">مصروفات اليوم</span></div><div class="v num">' + money(sum.expenses) + '</div><div class="d">من حركات الخزنة · منها درج ' + money(sum.expensesDrawer) + '</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">رصيد الدرج المسجل</span></div><div class="v num">' + (sum.drawer == null ? '—' : money(sum.drawer)) + '</div><div class="d">كل حركات الدرج لحد دلوقتي، مش يوم واحد</div></div>' +
      byM + '</div>' + treasuryNote +
      (num(dc.vatNet) > 0.004
        ? '<div class="qm-note" style="margin-top:10px">من إجمالي «بعت»: <b>' + money(dc.vatNet) + '</b> ضريبة قيمة مضافة — دي بتتورد، مش إيراد' +
          (num(dc.vatBack) > 0.004 ? ' (بعد ما اتخصم ' + money(dc.vatBack) + ' ضريبة مرتجعات)' : '') + '.</div>'
        : '') +
      '<div class="panel" style="padding:14px;margin-top:12px"><b>الدرج</b>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px">' +
      '<div>المفروض في درج الوردية<br><b>' + money(dc.shiftExpected) + '</b></div>' +
      '<div>رصيد الدرج المسجل كله<br><b>' + (sum.drawer == null ? '—' : money(sum.drawer)) + '</b></div>' +
      '<div>المعدود<br><b>' + money(dc.shiftCounted) + '</b></div>' +
      '<div>الفرق<br><b>' + money(dc.difference) + '</b></div>' +
      '<div>ورديات مفتوحة<br><b>' + fmt(open.length) + '</b></div></div>' +
      (shifts.length ? '' : '<div class="qm-note" style="margin-top:8px">مفيش وردية اتفتحت النهارده، فالدرج مالوش رقم متوقع. افتح وردية من شاشة الدرج قبل أول بيع عشان الفرق يتحسب صح.</div>') +
      (open.length ? '<div class="qm-note bad" style="margin-top:8px">فيه ' + fmt(open.length) + ' وردية مفتوحة (' + open.map(function (s) { return esc(s.by); }).join(' · ') + ') — اليوم مايتقفلش قبل قفلها.</div>' : '') +
      (pending.length ? '<div class="qm-note" style="margin-top:8px">فروقات تحت المراجعة: ' + fmt(pending.length) + ' وردية</div>' : '') +
      (function () {
        var C = null;
        try { C = (window.QBiz && window.QBiz.codSummary) ? window.QBiz.codSummary() : null; } catch (e) { C = null; }
        if (!C || !C.openCount) return '';
        return '<div class="qm-note" style="margin-top:8px">مع السواقين (تحصيل عند التسليم): <b>' + money(C.total) + '</b> من ' + fmt(C.openCount) +
          ' شحنة' + (C.oldestDays ? ' — أقدم واحدة من ' + fmt(C.oldestDays) + ' يوم' : '') +
          '. الفلوس دي مش في الدرج، وبتتسوّى من شاشة الخزنة.</div>';
      })() +
      '</div>' +
      '<div class="panel" style="padding:14px;margin-top:12px"><b>مين مديون</b>' +
      '<table class="q-numrtl" style="margin-top:8px"><thead><tr><th>العميل</th><th>أقدم فاتورة</th><th>مستحق</th></tr></thead><tbody>' +
      (rcvRows || '<tr><td colspan="3" style="padding:8px;color:var(--text-2)">مفيش مستحقات — كل الفواتير مدفوعة.</td></tr>') + '</tbody></table>' +
      '<div style="margin-top:8px">إجمالي المستحق: <b>' + money(rcv.reduce(function (a, r) { return a + r.due; }, 0)) + '</b></div></div>' +
      '<div style="margin-top:12px"><button class="btn sm" id="dcPrint"' +
      (dcGate ? ' disabled title="' + esc(dcGate.msg) + '"' : '') + '>اطبع تقرير اليوم</button>' +
      '<div id="dcGateMsg" class="' + (dcGate ? 'qdate-hint bad' : 'qdate-hint') + '">' +
      (dcGate ? esc(dcGate.msg) : '') + '</div></div>';
  }

  /* ================= 3) معالج الترحيب ================= */
  function wizard(step) {
    step = num(step) || 1;
    var S = window.QShop, st = S.get();
    var body = '';
    if (step === 1) {
      body = '<div class="qm-note">الخطوة 1 من 4 — بيانات المحل (بتظهر على الإيصال)</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">' +
        '<label><div class="fl">اسم المحل</div><input class="input" id="wName" value="' + esc(st.name) + '"></label>' +
        '<label><div class="fl">الرقم الضريبي</div><input class="input" id="wTax" value="' + esc(st.taxNo) + '"></label>' +
        '<label><div class="fl">التليفون</div><input class="input" id="wPhone" value="' + esc(st.phone) + '"></label>' +
        '<label><div class="fl">مدة المرتجع (يوم)</div><input class="input num" id="wRet" value="' + fmt(st.returnDays) + '"></label></div>' +
        '<button class="btn sm primary" id="wNext" style="margin-top:10px">التالي: استيراد الأصناف</button>';
    } else if (step === 2) {
      body = '<div class="qm-note">الخطوة 2 من 4 — الصق أصنافك من إكسل (الاسم، الباركود، سعر البيع، سعر الشراء، الرصيد)</div>' +
        '<textarea class="input" id="wImp" style="height:110px;width:100%;margin-top:8px" placeholder="اسم الصنف,الباركود,سعر البيع,سعر الشراء,الرصيد"></textarea>' +
        '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm primary" id="wDoImp">استورد</button>' +
        '<button class="btn sm ghost" id="wSkip">اتخطى الخطوة دي</button></div><div id="wMsg" class="qdate-hint"></div>';
    } else if (step === 3) {
      var op = S.opening();
      body = '<div class="qm-note">الخطوة 3 من 4 — الأرصدة الافتتاحية (اللي موجود في الخزنة والبنك وعلينا وعلينا للناس)</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px">' +
        '<label><div class="fl">نقدية بالخزنة</div><input class="input num" id="wCash" value="' + fmt(op.cash) + '"></label>' +
        '<label><div class="fl">رصيد البنك</div><input class="input num" id="wBank" value="' + fmt(op.bank) + '"></label>' +
        '<label><div class="fl">مستحق على العملاء</div><input class="input num" id="wRec" value="' + fmt(op.receivables) + '"></label>' +
        '<label><div class="fl">مستحق للموردين</div><input class="input num" id="wPay" value="' + fmt(op.payables) + '"></label></div>' +
        '<button class="btn sm primary" id="wNext3" style="margin-top:10px">التالي: أول فاتورة</button>';
    } else {
      body = '<div class="qm-note">الخطوة 4 من 4 — أول فاتورة: امسح باركود أو اكتب اسم الصنف</div>' +
        '<div style="display:grid;grid-template-columns:2fr auto;gap:8px;margin-top:8px;align-items:end">' +
        '<label><div class="fl">باركود أو اسم الصنف</div><input class="input" id="wCode" placeholder="امسح أو اكتب"></label>' +
        '<button class="btn sm primary" id="wAdd">ضيف للسلة</button></div>' +
        '<div id="wMsg" class="qdate-hint"></div>' +
        '<table class="q-numrtl" style="margin-top:8px"><thead><tr><th>الصنف</th><th>كمية</th><th>سعر</th></tr></thead><tbody id="wRows"><tr><td colspan="3" style="padding:8px;color:var(--text-2)">السلة فاضية</td></tr></tbody></table>' +
        '<button class="btn sm primary" id="wSell" style="margin-top:8px">احفظ الفاتورة</button>';
    }
    wizardApi = window.QUI.modal({
      title: 'ابدأ من هنا', sub: 'أربع خطوات ويبقى المحل شغال', okText: 'إغلاق', body: body,
      onMount: function (h) {
        var gen0 = acctGen;
        var q = function (id) { return h.querySelector(id); };
        var go = function (n) { h.querySelector('#qmX').click(); setTimeout(function () { if (gen0 === acctGen) wizard(n); }, 150); };
        if (q('#wNext')) q('#wNext').onclick = function () {
          if (gen0 !== acctGen) return; /* فورم حساب سابق ما يتكتبش في مخزن الجديد */
          S.set({ name: q('#wName').value, taxNo: q('#wTax').value, phone: q('#wPhone').value, returnDays: num(q('#wRet').value) });
          go(2);
        };
        if (q('#wDoImp')) q('#wDoImp').onclick = function () {
          if (gen0 !== acctGen) return;
          var r = S.importItems(q('#wImp').value);
          if (!r.ok) { q('#wMsg').textContent = r.msg; q('#wMsg').className = 'qdate-hint bad'; return; }
          go(3);
        };
        if (q('#wSkip')) q('#wSkip').onclick = function () { go(3); };
        if (q('#wNext3')) q('#wNext3').onclick = function () {
          if (gen0 !== acctGen) return;
          S.opening({ cash: num(q('#wCash').value), bank: num(q('#wBank').value), receivables: num(q('#wRec').value), payables: num(q('#wPay').value), at: new Date().toISOString() });
          go(4);
        };
        wcart = [];
        var renderW = function () {
          q('#wRows').innerHTML = wcart.length ? wcart.map(function (l) { return '<tr><td>' + esc(l.label) + '</td><td class="num">' + fmt(l.qty) + '</td><td class="num">' + money(l.price) + '</td></tr>'; }).join('')
            : '<tr><td colspan="3" style="padding:8px;color:var(--text-2)">السلة فاضية</td></tr>';
        };
        if (q('#wAdd')) q('#wAdd').onclick = function () {
          if (gen0 !== acctGen) return; /* نافذة حساب سابق: ما تضيفش تحت الجديد */
          var it = window.QItems.find(q('#wCode').value);
          if (!it) { q('#wMsg').textContent = 'الصنف مش موجود'; q('#wMsg').className = 'qdate-hint bad'; return; }
          wcart.push({ sku: it.sku, label: window.QItems.label(it), qty: 1, price: window.QItems.priceFor(it, 'تجزئة') || num(it.priceRetail) });
          q('#wCode').value = ''; renderW();
        };
        if (q('#wSell')) q('#wSell').onclick = function () {
          if (gen0 !== acctGen) return; /* سلة حساب سابق ما تتباعش تحت الجديد */
          if (!wcart.length) return;
          var r = window.QRetail.sell({ client: 'عميل نقدي', customerType: 'تجزئة', method: 'كاش', lines: wcart });
          if (!r.ok) { q('#wMsg').textContent = r.msg; q('#wMsg').className = 'qdate-hint bad'; return; }
          q('#wMsg').textContent = 'تم — فاتورة ' + r.invoice.no + ' بمبلغ ' + money(r.invoice.total) + '. المحل جاهز.';
          q('#wMsg').className = 'qdate-hint ok';
          wcart = []; renderW();
        };
      }
    });
  }

  /* إعداد واحد بس في التطبيق كله: معالج «إعداد المحل». الشاشة دي بوابة ليه مش معالج تاني،
     ومفيش نافذة بتفتح لوحدها تحجب الأزرار. */
  function startView() {
    setTimeout(function () {
      var b = $id('stOpen');
      if (b) b.onclick = function () { if (window.QSetup) window.QSetup.open(window.QAuth && window.QAuth.session()); };
      var c = $id('stCash');
      if (c) c.onclick = function () { if (window.__qarar2) window.__qarar2.go('cashier'); };
    }, 30);
    return head('ابدأ من هنا', 'إعداد المحل مرة واحدة: بياناته وأصنافه وموردينه وعملاءه ومصاريفه') +
      '<div class="panel" style="padding:16px;line-height:2">' +
      '<div>الإعداد بيتم مرة واحدة بس من معالج «إعداد المحل» — مفيش إعدادات مكررة.</div>' +
      '<div>بعدها البيع من الكاشير، والأرقام بتتحدث في اللوحة والعقل الذكي من نفس الفواتير.</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
      '<button class="btn sm primary" id="stOpen">افتح إعداد المحل</button>' +
      '<button class="btn sm" id="stCash">افتح الكاشير</button></div></div>';
  }
  /* تبديل حساب: سلة حساب ما تتباعش تحت غيره بنفس SKU، وآخر فاتورة
     (زرار طباعة/واتساب وclosures بتاعته) وحقول العميل/البحث/الضريبة
     ما يظهروش عند غيره. تصفير ذاكرة وعرض بس — quick مفيهوش حفظ سلة. */
  try {
    window.addEventListener('qarar:account', function () {
      cart = []; sellKey = null;
      /* معالج الترحيب: سلة الحساب السابق تتصفّر ونافذته تتقفل —
         كانت محبوسة في closure النافذة والمستمع ما بيوصلهاش، فكانت
         تفضل قابلة للبيع تحت الحساب الجديد. quick مفيهوش كاميرا
         مسح (الكاميرات في pos-pro/specialty/power-docs) — إيقاف
         tracks أي video معروض مسؤولية الشل عند نفس الحدث. */
      acctGen++;
      wcart = [];
      try { if (wizardApi && wizardApi.close) wizardApi.close(); } catch (e) {}
      wizardApi = null;
      try {
        var code = $id('qsCode'); if (code) code.value = '';
        var vat = $id('qsVat'); if (vat) vat.value = '';
        var client = $id('qsClient'); if (client) client.value = 'عميل نقدي';
        var method = $id('qsMethod'); if (method) method.value = 'كاش';
        var last = $id('qsLast'); if (last) last.innerHTML = '';
        var msg = $id('qsMsg'); if (msg) { msg.textContent = ''; msg.className = 'qdate-hint'; }
        renderCart();
      } catch (e) {}
    });
  } catch (e) {}

  window.QQuick = { cashierView: cashierView, dayCloseView: dayCloseView, wizard: wizard, startView: startView,
    daySummary: daySummary, cairoDay: cairoDay };
})();
