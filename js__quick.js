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
  function cartTotal() { return cart.reduce(function (a, l) { return a + num(l.qty) * num(l.price); }, 0); }
  function renderCart() {
    var body = $id('qsRows');
    if (!body) return;
    body.innerHTML = cart.length ? cart.map(function (l, i) {
      return '<tr><td>' + esc(l.label) + '</td>' +
        '<td class="num"><input class="input num" style="width:70px" data-qty="' + i + '" value="' + l.qty + '" inputmode="decimal"></td>' +
        '<td class="num">' + money(l.price) + '</td><td class="num">' + money(num(l.qty) * num(l.price)) + '</td>' +
        '<td><button class="btn sm ghost" data-rm="' + i + '">شيل</button></td></tr>';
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
        var client = ($id('qsClient') || {}).value || 'عميل نقدي';
        var method = ($id('qsMethod') || {}).value || 'كاش';
        var onCredit = method === 'آجل';
        if (onCredit && (!client || client === 'عميل نقدي')) {
          if (msg) { msg.textContent = 'البيع الآجل محتاج اسم العميل عشان يتحسب عليه'; msg.className = 'qdate-hint bad'; }
          return;
        }
        var vatRaw = ($id('qsVat') || {}).value;
        var vatPct = String(vatRaw == null ? '' : vatRaw).trim() === '' ? null : num(vatRaw);
        if (vatPct != null && (vatPct < 0 || vatPct > 100)) { if (msg) { msg.textContent = 'نسبة الضريبة لازم تكون بين 0 و 100'; msg.className = 'qdate-hint bad'; } return; }
        var r = window.QRetail.sell({ client: client, customerType: 'تجزئة', method: method, onCredit: onCredit,
          vatPct: vatPct == null ? undefined : vatPct,
          lines: cart.map(function (l) { return { sku: l.sku, qty: l.qty, price: l.price }; }) });
        if (!r.ok) { if (msg) { msg.textContent = r.msg; msg.className = 'qdate-hint bad'; } return; }
        var inv = r.invoice;
        cart = []; renderCart();
        if (msg) { msg.textContent = 'فاتورة ' + inv.no + ' — ' + money(inv.total); msg.className = 'qdate-hint ok'; }
        var last = $id('qsLast');
        if (last) last.innerHTML = 'آخر فاتورة: <b>' + esc(inv.no) + '</b> · ' + money(inv.total) +
          ' <button class="btn sm" id="qsPrint">اطبع</button> <button class="btn sm ghost" id="qsWa">واتساب</button>';
        var pb = $id('qsPrint');
        if (pb) pb.onclick = function () { window.QShop.print(inv); };
        var wb = $id('qsWa');
        if (wb) wb.onclick = function () { alert(window.QShop.waText(inv)); };
      };
      var add = function () { var v = ($id('qsCode') || {}).value; if (v) addByCode(v); };
      if (inp) inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } };
      var ab = $id('qsAdd'); if (ab) ab.onclick = add;
      var sv = $id('qsSave'); if (sv) sv.onclick = save;
      var vf = $id('qsVat'); if (vf) vf.oninput = function () { renderCart(); };
      var cl = $id('qsClear'); if (cl) cl.onclick = function () { cart = []; renderCart(); };
      document.onkeydown = function (e) {
        if (!document.getElementById('qsCode')) return; /* الشاشة اتقفلت — مفيش اختصارات */
        if (e.key === 'F2') { e.preventDefault(); if (inp) inp.focus(); }
        else if (e.key === 'F4') { e.preventDefault(); save(); }
        else if (e.key === 'F8') { e.preventDefault(); cart = []; renderCart(); }
      };
      renderCart();
    }, 30);
    var posN = posCount(), stockN = 0;
    try { stockN = ((window.QD.load() || {}).items || []).length; } catch (e) { stockN = 0; }
    var emptyBanner = (posN || !stockN) ? '' :
      '<div class="panel" style="padding:14px;margin-bottom:12px;border-color:rgba(194,65,12,.35)"><b>الكاشير لسه مفيهوش أصناف</b>' +
      '<div style="font-size:0.78125rem;color:var(--text-2);margin-top:4px;line-height:1.7">عندك <b>' + fmt(stockN) + '</b> صنف في المخزون، بس كتالوج الكاشير فاضي — يعني أي باركود هتقوله «الصنف مش موجود». استوردهم مرة واحدة.</div>' +
      '<button class="btn primary" id="qsImport" style="margin-top:10px">استورد أصناف المخزون (' + fmt(stockN) + ')</button></div>';
    return head('كاشير', 'بيع من شاشة واحدة: باركود · بحث · عميل نقدي افتراضي · F2 للباركود · F4 للحفظ · F8 للمسح') +
      emptyBanner +
      '<div class="panel qCashPanel" style="padding:14px">' +
      '<div class="qCashGrid" style="display:grid;grid-template-columns:2fr auto 1fr 1fr .8fr;gap:8px;align-items:end">' +
      '<label><div class="fl">باركود أو اسم الصنف</div><input class="input" id="qsCode" placeholder="امسح الباركود هنا"></label>' +
      '<button class="btn sm primary" id="qsAdd">ضيف</button>' +
      '<label><div class="fl">العميل</div><input class="input" id="qsClient" value="عميل نقدي"></label>' +
      '<label><div class="fl">الدفع</div><select class="input" id="qsMethod"><option>كاش</option><option>كارت</option><option>تحويل</option><option>آجل</option></select></label>' +
      '<label><div class="fl">ضريبة % (اختياري)</div><input class="input num" id="qsVat" inputmode="decimal" placeholder="سيبه فاضي لو مفيش"></label></div>' +
      '<div style="font-size:0.71875rem;color:var(--text-2);margin-top:6px">الضريبة سطر منفصل في الفاتورة — مش بتتضاف على سعر الصنف. سيبها فاضية والفواتير تفضل زي ما هي.</div>' +
      '<div id="qsMsg" class="qdate-hint"></div>' +
      '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>الصنف</th><th>كمية</th><th>سعر</th><th>إجمالي</th><th></th></tr></thead><tbody id="qsRows"></tbody></table>' +
      '<div class="qCashTotals" style="display:flex;justify-content:space-between;align-items:center;margin-top:10px">' +
      '<div style="font-size:1.25rem;font-weight:700">الإجمالي: <span id="qsTotal">0 ج</span></div>' +
      '<div style="display:flex;gap:8px"><button class="btn sm ghost" id="qsClear">مسح</button>' +
      '<button class="btn sm primary" id="qsSave">حفظ الفاتورة (F4)</button></div></div>' +
      '<div id="qsLast" class="qm-note" style="margin-top:10px"></div></div>';
  }

  /* ================= 2) شاشة قفل اليوم ================= */
  function dayCloseView() {
    var dc = window.QShop.dayClose();
    var rcv = window.QShop.receivables();
    var shifts = (window.QShift && window.QShift.all) ? window.QShift.all() : [];
    var open = shifts.filter(function (s) { return !s.closed; });
    var pending = (window.QShift && window.QShift.pending) ? window.QShift.pending() : [];
    var byM = Object.keys(dc.byMethod).map(function (k) {
      return '<div class="kpi"><div class="k"><span class="mono">' + esc(k) + '</span></div><div class="v num">' + money(dc.byMethod[k]) + '</div><div class="d">تحصيل اليوم</div></div>';
    }).join('');
    var rcvRows = rcv.map(function (r) {
      var late = num(r.oldestDays) >= 30;
      return '<tr><td>' + esc(r.client) + (r.count > 1 ? ' <span style="font-size:0.65625rem;color:var(--text-2)">(' + fmt(r.count) + ' فاتورة)</span>' : '') + '</td>' +
        '<td class="num" style="color:' + (late ? 'var(--red)' : 'inherit') + '">' + (r.oldestDays == null ? '—' : (r.oldestDays === 0 ? 'النهاردة' : 'من ' + fmt(r.oldestDays) + ' يوم')) + '</td>' +
        '<td class="num">' + money(r.due) + '</td></tr>';
    }).join('');
    setTimeout(function () {
      var b = $id('dcPrint');
      if (b) b.onclick = function () { window.print(); };
    }, 30);
    return head('قفل اليوم', 'تقرير واحد: بعت بكام · كاش/كارت · مرتجعات · الدرج فيه كام · مين مديون') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<div class="kpi"><div class="k"><span class="mono">فواتير اليوم</span></div><div class="v num">' + fmt(dc.invoices) + '</div><div class="d">' + esc(dc.day) + '</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">بعت</span></div><div class="v num">' + money(dc.sales) + '</div><div class="d">إجمالي الفواتير</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">مرتجعات</span></div><div class="v num">' + money(dc.sales - dc.net) + '</div><div class="d">' + fmt(dc.returns) + ' حركة</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">صافي</span></div><div class="v num">' + money(dc.net) + '</div><div class="d">بعد المرتجعات</div></div>' +
      byM + '</div>' +
      '<div class="qm-note" style="margin-top:10px">«بعت» هنا = إجمالي فواتير الكاشير النهارده <b>شامل الضريبة</b> (' + fmt(dc.invoices) + ' فاتورة). ' +
        'لوحة المالك بتعرض <b>قبل الضريبة</b> وبتعدّ فواتير شاشة الفواتير كمان' +
        (num(dc.manualCount) > 0 ? ' (' + fmt(dc.manualCount) + ' فاتورة بـ' + money(dc.manualTotal) + ')' : ' (مفيش)') +
        ' — عشان كده رقمين «النهارده» مش لازم يتساووا.</div>' +
      (num(dc.vatNet) > 0.004
        ? '<div class="qm-note" style="margin-top:10px">من إجمالي «بعت»: <b>' + money(dc.vatNet) + '</b> ضريبة قيمة مضافة — دي بتتورد، مش إيراد' +
          (num(dc.vatBack) > 0.004 ? ' (بعد ما اتخصم ' + money(dc.vatBack) + ' ضريبة مرتجعات)' : '') + '.</div>'
        : '') +
      '<div class="panel" style="padding:14px;margin-top:12px"><b>الدرج</b>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px">' +
      '<div>المفروض في الدرج<br><b>' + money(dc.shiftExpected) + '</b></div>' +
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
      '<div style="margin-top:12px"><button class="btn sm" id="dcPrint">اطبع تقرير اليوم</button></div>';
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
      body = '<div class="qm-note">الخطوة 2 من 4 — ضيف أصنافك واحد واحد، أو الصقهم من إكسل</div>' +
        '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
        '<button class="btn sm primary" id="wAddOne">+ ضيف صنف</button>' +
        '<button class="btn sm ghost" id="wNext2">التالي: الأرصدة الافتتاحية</button></div>' +
        '<div id="wOne" style="display:none;margin-top:10px;padding:10px;border:1px solid var(--border);border-radius:10px">' +
        '<div style="display:grid;grid-template-columns:2fr 1fr 1fr;gap:8px;align-items:end">' +
        '<label><div class="fl">اسم الصنف</div><input class="input" id="wIName" placeholder="مثال: سكر ناعم"></label>' +
        '<label><div class="fl">سعر البيع (ج)</div><input class="input num" id="wIPrice" inputmode="decimal" placeholder="0"></label>' +
        '<label><div class="fl">الرصيد</div><input class="input num" id="wIStock" inputmode="decimal" placeholder="0"></label></div>' +
        '<div style="display:flex;gap:10px;margin-top:8px;align-items:center;flex-wrap:wrap"><button class="btn sm primary" id="wISave">حفظ الصنف</button>' +
        '<span id="wICount" class="qdate-hint"></span></div></div>' +
        '<details style="margin-top:12px"><summary style="cursor:pointer;font-size:0.8125rem;color:var(--text-2)">أو الصق أصنافك من إكسل</summary>' +
        '<textarea class="input" id="wImp" style="height:110px;width:100%;margin-top:8px" placeholder="اسم الصنف,الباركود,سعر البيع,سعر الشراء,الرصيد"></textarea>' +
        '<div style="display:flex;gap:8px;margin-top:8px"><button class="btn sm primary" id="wDoImp">استورد</button></div></details>' +
        '<div id="wMsg" class="qdate-hint"></div>';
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
    window.QUI.modal({
      title: 'ابدأ من هنا', sub: 'أربع خطوات ويبقى المحل شغال', okText: 'إغلاق', body: body,
      onMount: function (h) {
        var q = function (id) { return h.querySelector(id); };
        var go = function (n) { h.querySelector('#qmX').click(); setTimeout(function () { wizard(n); }, 150); };
        if (q('#wNext')) q('#wNext').onclick = function () {
          S.set({ name: q('#wName').value, taxNo: q('#wTax').value, phone: q('#wPhone').value, returnDays: num(q('#wRet').value) });
          go(2);
        };
        if (q('#wDoImp')) q('#wDoImp').onclick = function () {
          var r = S.importItems(q('#wImp').value);
          if (!r.ok) { q('#wMsg').textContent = r.msg; q('#wMsg').className = 'qdate-hint bad'; return; }
          go(3);
        };
        if (q('#wNext2')) q('#wNext2').onclick = function () { go(3); };
        if (q('#wAddOne')) q('#wAddOne').onclick = function () {
          var box = q('#wOne');
          box.style.display = box.style.display === 'none' ? 'block' : 'none';
          if (box.style.display === 'block') { try { q('#wIName').focus(); } catch (e) {} }
        };
        if (q('#wISave')) q('#wISave').onclick = function () {
          var nm = String(q('#wIName').value || '').trim();
          var msg = q('#wMsg');
          if (!nm) { msg.textContent = 'اكتب اسم الصنف الأول.'; msg.className = 'qdate-hint bad'; q('#wIName').focus(); return; }
          if (!window.QItems || !window.QItems.add) { msg.textContent = 'إضافة الأصناف مش متاحة دلوقتي.'; msg.className = 'qdate-hint bad'; return; }
          var pr = num(q('#wIPrice').value), stk = num(q('#wIStock').value);
          if (!(pr > 0)) { msg.textContent = 'اكتب سعر بيع أكبر من صفر.'; msg.className = 'qdate-hint bad'; q('#wIPrice').focus(); return; }
          var r = window.QItems.add({ name: nm, priceRetail: pr, price: pr, cost: 0, stock: stk });
          if (!r.ok) { msg.textContent = r.msg || 'الصنف ماتحفظش.'; msg.className = 'qdate-hint bad'; return; }
          q('#wIName').value = ''; q('#wIPrice').value = ''; q('#wIStock').value = '';
          var n = (window.QItems.list() || []).length;
          msg.textContent = 'تم — «' + nm + '» اتضاف. عندك ' + n + ' صنف.';
          msg.className = 'qdate-hint ok';
          q('#wICount').textContent = 'أصنافك: ' + n;
          q('#wIName').focus();
        };
        if (q('#wNext3')) q('#wNext3').onclick = function () {
          S.opening({ cash: num(q('#wCash').value), bank: num(q('#wBank').value), receivables: num(q('#wRec').value), payables: num(q('#wPay').value), at: new Date().toISOString() });
          go(4);
        };
        var wcart = [];
        var renderW = function () {
          q('#wRows').innerHTML = wcart.length ? wcart.map(function (l) { return '<tr><td>' + esc(l.label) + '</td><td class="num">' + fmt(l.qty) + '</td><td class="num">' + money(l.price) + '</td></tr>'; }).join('')
            : '<tr><td colspan="3" style="padding:8px;color:var(--text-2)">السلة فاضية</td></tr>';
        };
        if (q('#wAdd')) q('#wAdd').onclick = function () {
          var it = window.QItems.find(q('#wCode').value);
          if (!it) { q('#wMsg').textContent = 'الصنف مش موجود'; q('#wMsg').className = 'qdate-hint bad'; return; }
          wcart.push({ sku: it.sku, label: window.QItems.label(it), qty: 1, price: window.QItems.priceFor(it, 'تجزئة') || num(it.priceRetail) });
          q('#wCode').value = ''; renderW();
        };
        if (q('#wSell')) q('#wSell').onclick = function () {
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

  function startView() {
    setTimeout(function () { wizard(1); }, 60);
    return head('ابدأ من هنا', 'أربع خطوات: بيانات المحل ← استيراد ← رصيد افتتاحي ← أول فاتورة') +
      '<div class="panel" style="padding:16px;line-height:2">' +
      '<div>1. بيانات المحل — الاسم والرقم الضريبي والتليفون (بتظهر على الإيصال)</div>' +
      '<div>2. استيراد الأصناف — لصق من إكسل أو CSV</div>' +
      '<div>3. الأرصدة الافتتاحية — الخزنة والبنك والمستحق</div>' +
      '<div>4. أول فاتورة — بيع حقيقي بيخصم من المخزون</div>' +
      '<button class="btn sm primary" id="stOpen" style="margin-top:10px">افتح المعالج</button></div>';
  }
  window.QQuick = { cashierView: cashierView, dayCloseView: dayCloseView, wizard: wizard, startView: startView };
})();
