/* QARAR 2 — بوابة الاستخدام الحقيقي: إعدادات المحل، استيراد من إكسل/CSV، أرصدة افتتاحية،
   إيصال 80مم + نص واتساب، وقفل اليوم في تقرير واحد. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  /* القروش بتظهر لو موجودة فعلًا — تقريب 33.33 لـ33 على إيصال عميل رقم غلط */
  function money(n) {
    var v = r2(n), a = Math.abs(v);
    var s = a.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return (v < 0 ? '-' : '') + s + ' ج';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function arDT(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  function dayKey(d) { return window.QDay.iso(d || Date.now()); }

  /* ===== إعدادات المحل ===== */
  function get() {
    var d = load('shop.settings', {});
    if (d.name == null) d.name = 'محل قرار';
    if (d.taxNo == null) d.taxNo = '';
    if (d.phone == null) d.phone = '';
    if (d.address == null) d.address = '';
    if (d.logoText == null) d.logoText = 'قرار';
    if (d.returnDays == null) d.returnDays = 14;
    if (d.footer == null) d.footer = 'شكرًا لتعاملكم معنا';
    return d;
  }
  function set(o) {
    var d = get();
    Object.keys(o || {}).forEach(function (k) { d[k] = o[k]; });
    save('shop.settings', d);
    return d;
  }

  /* ===== استيراد CSV/إكسل (لصق) ===== */
  function splitLine(line) {
    var sep = line.indexOf('\t') > -1 ? '\t' : (line.indexOf(';') > -1 ? ';' : ',');
    return line.split(sep).map(function (x) { return String(x).trim().replace(/^"|"$/g, ''); });
  }
  function parseCsv(text) {
    var lines = String(text || '').split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (!lines.length) return { ok: false, msg: 'مفيش صفوف' };
    var rows = lines.map(splitLine);
    var head = rows[0].map(function (h) { return h.toLowerCase(); });
    var hasHeader = head.some(function (h) { return /name|اسم|صنف|باركود|barcode|سعر|price|عميل|customer|phone|موبايل/.test(h); });
    var cols = {};
    if (hasHeader) {
      head.forEach(function (h, i) {
        if (/اسم|name|صنف|item/.test(h)) cols.name = i;
        else if (/باركود|barcode|كود|sku/.test(h)) cols.barcode = i;
        else if (/سعر البيع|بيع|price|retail/.test(h)) cols.price = i;
        else if (/جملة|wholesale/.test(h)) cols.wholesale = i;
        else if (/شراء|cost|تكلفة/.test(h)) cols.cost = i;
        else if (/رصيد|كمية|stock|qty/.test(h)) cols.stock = i;
        else if (/مقاس|size/.test(h)) cols.size = i;
        else if (/لون|color/.test(h)) cols.color = i;
        else if (/موبايل|هاتف|phone|mobile/.test(h)) cols.phone = i;
        else if (/عميل|customer|client/.test(h)) cols.customer = i;
      });
      rows = rows.slice(1);
    } else {
      cols = { name: 0, barcode: 1, price: 2, cost: 3, stock: 4 };
    }
    var out = rows.map(function (r) {
      var o = {};
      Object.keys(cols).forEach(function (k) { if (cols[k] != null) o[k] = r[cols[k]]; });
      return o;
    }).filter(function (o) { return o && (o.name || o.customer); });
    return { ok: true, rows: out, cols: cols, hasHeader: hasHeader };
  }
  function importItems(text) {
    var p = parseCsv(text);
    if (!p.ok) return p;
    var added = 0, skipped = [];
    p.rows.forEach(function (r, i) {
      if (!r.name) { skipped.push({ row: i + 1, reason: 'مفيش اسم صنف' }); return; }
      var res = window.QItems.add({ name: r.name, barcode: r.barcode || '', stock: num(r.stock),
        cost: num(r.cost), priceRetail: num(r.price), priceWholesale: num(r.wholesale) || num(r.price),
        variant: { size: r.size || '', color: r.color || '' } });
      if (res.ok) added++; else skipped.push({ row: i + 1, reason: res.msg, name: r.name });
    });
    return { ok: true, added: added, skipped: skipped, total: p.rows.length };
  }
  function importCustomers(text) {
    var p = parseCsv(text);
    if (!p.ok) return p;
    var d = load('shop.customers', { items: [] }); d.items = d.items || [];
    var added = 0, skipped = [];
    p.rows.forEach(function (r, i) {
      var nm = r.customer || r.name;
      if (!nm) { skipped.push({ row: i + 1, reason: 'مفيش اسم عميل' }); return; }
      if (d.items.some(function (x) { return x.name === nm; })) { skipped.push({ row: i + 1, reason: 'العميل موجود', name: nm }); return; }
      d.items.push({ name: nm, phone: r.phone || '', at: new Date().toISOString() });
      added++;
    });
    save('shop.customers', d);
    return { ok: true, added: added, skipped: skipped, total: p.rows.length };
  }
  function customers() { return load('shop.customers', { items: [] }).items || []; }

  /* ===== الأرصدة الافتتاحية ===== */
  function opening(o) {
    if (o) save('shop.opening', o);
    var d = load('shop.opening', {});
    return { cash: num(d.cash), bank: num(d.bank), receivables: num(d.receivables), payables: num(d.payables), at: d.at || '' };
  }

  /* ===== الإيصال: 80مم + نص واتساب ===== */
  /* ملخص الدفع للإيصال/الواتساب (موجة 3): إجمالي ومدفوع ومتبقي آجل وفكة،
     من حقول الفاتورة نفسها. قيود «تخفيض متبقي آجل» بتاعة المرتجع مش دفع
     فما تدخلش المدفوع، لكنها بتنقص المتبقي المشتق. فاتورة قديمة بلا
     paid/remaining وبلا دفعات: حالة الدفع مش معروفة — بنعرض الإجمالي
     موسومًا بس، من غير اختراع مدفوع/متبقي. ولو الدفعات موجودة بنشتق
     منها بصدق. المتبقي = الأصغر بين المحفوظ والمشتق (نفس قاعدة
     QRetail.effectiveRemaining) عشان تخصيص خارجي/مرتجع ما يزودوش الدين. */
  var NON_CASH_METHODS = ['تخفيض متبقي آجل', 'آجل', 'استبدال', 'رصيد للعميل', 'رصيد'];
  function paySummary(inv) {
    inv = inv || {};
    var total = num(inv.total) || r2(num(inv.gross) + num(inv.vat));
    var pays = Array.isArray(inv.payments) ? inv.payments : null;
    var actual = (pays || []).filter(function (p) {
      return p && p.kind !== 'مرتجع' && NON_CASH_METHODS.indexOf(String(p.method || '')) < 0;
    });
    var debtCut = (pays || []).filter(function (p) { return p && String(p.method || '') === 'تخفيض متبقي آجل'; })
      .reduce(function (a, p) { return a + num(p.amount); }, 0);
    var paidFromPays = actual.reduce(function (a, p) { return a + num(p.amount); }, 0);
    var known = inv.paid != null || inv.remaining != null || (pays && pays.length > 0);
    var paidRaw = inv.paid != null ? Math.max(0, num(inv.paid)) : Math.max(0, paidFromPays);
    var paid = total > 0 ? Math.min(paidRaw, total) : paidRaw;
    var derived = Math.max(0, r2(total - paidFromPays - debtCut));
    var remaining = inv.remaining != null
      ? Math.max(0, Math.min(num(inv.remaining), (pays && pays.length) ? derived : num(inv.remaining)))
      : Math.max(0, r2(total - paid - debtCut));
    var tendered = inv.tendered != null ? Math.max(0, num(inv.tendered)) : null;
    var change = inv.change != null ? Math.max(0, num(inv.change))
      : (tendered != null ? Math.max(0, r2(tendered - total))
        : (paidRaw > total && total > 0 ? r2(paidRaw - total) : 0));
    if (tendered == null && change > 0.004) tendered = r2(paid + change);
    var client = String(inv.client || (inv.customer && inv.customer.name) || '').trim();
    return { total: r2(total), known: !!known, paid: r2(paid), remaining: r2(remaining),
      tendered: tendered, change: r2(change), client: client, actual: actual };
  }
  /* ===== بوابة إيصال/واتساب (موجة 3 — نفس سياسة invoices/gtype/devices) =====
     بيانات وهمية/demo أو تالفة/corrupt = قفل فعلي داخل معالج الطباعة/
     الواتساب نفسه (مش disabled بس)، فالنقر القسري أو إزالة disabled ما
     يفتحش نافذة طباعة ولا يولّد نص واتساب يتبني عليه رابط wa.me لعميل
     حقيقي من داتاسِت تجريبي. «ناقص للقرار» (canJudge=false) وحده ما
     يقفلش إيصال سجل فعلي: من QDataGate بنقرا isDemo/isCorrupt بس
     وبنتجاهل canJudge عمدًا.
     مصادر الحكم: علم demo/corrupt على مستند QD، QD.load يقع = تالف،
     isDemo/isCorrupt من QDataGate، QTestData.active إن توفر، صنف موسوم
     demo في QD.items، الفاتورة نفسها أو بند فيها موسوم demo، وبذرة
     quickstart.demo. فاتورة موسومة وحدها (من غير إشارة عامة) تقفل
     إيصالها هي بس، ونظيفة جنبها تشتغل. حدّ موثق: مخزن QRetail لا يعرض
     علم corrupt، فتلفه نفسه مش مكشوف من هنا — الإشارة من مستند QD.
     قرارات صريحة بعد مسح onboard/quick: receiptHtml أثر طباعة 80مم
     مالوش مستدعي معاينة شاشة، فبيتقفل هو كمان ويرجع سبب القفل بدل
     الإيصال (خلاف sheetHtml في invoices اللي معاينة شاشة). paySummary
     حساب أرقام داخلي بس (قفل اليوم/التقارير بيبنوا عليه) فلا يُقفل.
     مفيش نسخ/تنزيل/مشاركة تانية في الملفين غير طباعة قفل اليوم في
     quick (مقفولة بنفس البوابة)، ونسخة بيانات المستخدم الاحتياطية
     مش هنا ولا تُقفل أصلًا. */
  function receiptGate(what, inv) {
    what = what || 'طباعة/إرسال الإيصال';
    var D = null, loadFailed = false;
    try { D = (window.QD && window.QD.load) ? window.QD.load() : null; }
    catch (e) { loadFailed = true; }
    var corrupt = loadFailed || !!(D && D.corrupt === true);
    var demo = !!(D && D.demo === true);
    if (window.QDataGate && window.QDataGate.evaluate) {
      try {
        var g = window.QDataGate.evaluate(D || undefined);
        if (g) { corrupt = corrupt || g.isCorrupt === true; demo = demo || g.isDemo === true; }
      } catch (e2) {}
    }
    if (!demo) {
      try { if (window.QTestData && window.QTestData.active) demo = !!window.QTestData.active(); } catch (e3) {}
    }
    if (!demo && D && Array.isArray(D.items))
      demo = D.items.some(function (x) { return x && x.demo === true; });
    if (!demo && inv)
      demo = inv.demo === true ||
        (Array.isArray(inv.lines) && inv.lines.some(function (l) { return l && l.demo === true; }));
    if (!demo) {
      try {
        var made = load('quickstart.demo', null);
        if (made && Array.isArray(made.items) && made.items.length) demo = true;
      } catch (e4) {}
    }
    if (corrupt) return { ok: false, blocked: true, gate: 'corrupt',
      msg: 'مقفول: البيانات تالفة/غير مقروءة سليم — ' + what + ' واقف لحد ما تسترجع نسخة سليمة من النسخ الاحتياطي، عشان ما يطلعش إيصال بأرقام غلط لعميل.' };
    if (demo) return { ok: false, blocked: true, gate: 'demo',
      msg: 'مقفول: دي بيانات وهمية/تجريبية — ' + what + ' واقف لحد ما تمسح البيانات التجريبية وتدخل فواتيرك الحقيقية، عشان إيصال وهمي ما يروحش لعميل حقيقي.' };
    return null;
  }
  function receiptHtml(inv) {
    var s = get();
    if (!inv) return '<div style="padding:8px">مفيش فاتورة</div>';
    var rg = receiptGate('طباعة الإيصال', inv);
    if (rg) return '<div style="padding:8px">' + esc(rg.msg) + '</div>';
    var ps = paySummary(inv);
    var row = function (label, val, bold) {
      return '<div style="display:flex;justify-content:space-between' + (bold ? ';font-size:13px;font-weight:700' : '') +
        '"><span>' + label + '</span><b>' + val + '</b></div>';
    };
    var payRows = !ps.known
      ? '<div style="text-align:center">حالة الدفع غير مسجلة في الفاتورة القديمة — الإجمالي بس هو المؤكد</div>'
      : row('المدفوع الآن', money(ps.paid)) +
        (ps.remaining > 0.004
          ? row('المتبقي آجل' + (ps.client ? ' على ' + esc(ps.client) : ''), money(ps.remaining), true)
          : '') +
        (ps.change > 0.004
          ? (ps.tendered != null ? row('المستلم', money(ps.tendered)) : '') + row('الباقي للعميل (فكة)', money(ps.change))
          : '') +
        (ps.actual.length
          ? '<div style="display:flex;justify-content:space-between"><span>طريقة الدفع</span><span>' +
            esc(ps.actual.map(function (p) { return p.method + ' ' + money(p.amount); }).join(' · ')) + '</span></div>'
          : (ps.remaining > 0.004
            ? '<div style="display:flex;justify-content:space-between"><span>طريقة الدفع</span><span>آجل — لسه ما اتدفعش</span></div>' : ''));
    var lines = (inv.lines || []).map(function (l) {
      return '<tr><td style="color:#000;padding:1mm;font-size:11px">' + esc(l.label || l.name) + '</td>' +
        '<td style="color:#000;text-align:center;padding:1mm;font-size:11px">' + fmt(l.qty) + '</td>' +
        '<td style="color:#000;text-align:left;padding:1mm;font-size:11px">' + money(num(l.unitNet != null ? l.unitNet : l.price) * num(l.qty)) + '</td></tr>';
    }).join('');
    return '<div class="qr" style="width:80mm;font-family:system-ui,Tahoma,sans-serif;font-size:11px;color:#000;background:#fff;padding:2mm;' +
      '-webkit-print-color-adjust:exact;print-color-adjust:exact;line-height:1.5">' +
      '<div style="text-align:center;font-weight:700;font-size:15px">' + esc(s.logoText || s.name) + '</div>' +
      '<div style="text-align:center">' + esc(s.name) + '</div>' +
      (s.taxNo ? '<div style="text-align:center">الرقم الضريبي: ' + esc(s.taxNo) + '</div>' : '') +
      (s.phone ? '<div style="text-align:center">' + esc(s.phone) + '</div>' : '') +
      (s.address ? '<div style="text-align:center">' + esc(s.address) + '</div>' : '') +
      '<hr style="border:none;border-top:1px dashed #000;margin:2mm 0">' +
      '<div>فاتورة: ' + esc(inv.no) + '</div><div>' + esc(arDT(inv.at)) + '</div>' +
      (ps.client ? '<div>العميل: ' + esc(ps.client) + '</div>' : '') +
      '<hr style="border:none;border-top:1px dashed #000;margin:2mm 0">' +
      '<table style="width:100%;border-collapse:collapse;color:#000"><thead><tr>' +
      '<th style="text-align:right;background:#eee;color:#000;font-size:10px;padding:1mm;border-bottom:1px solid #000">الصنف</th>' +
      '<th style="background:#eee;color:#000;font-size:10px;padding:1mm;border-bottom:1px solid #000">كمية</th>' +
      '<th style="text-align:left;background:#eee;color:#000;font-size:10px;padding:1mm;border-bottom:1px solid #000">قيمة</th>' +
      '</tr></thead><tbody>' + lines + '</tbody></table>' +
      '<hr style="border:none;border-top:1px dashed #000;margin:2mm 0">' +
      '<div style="display:flex;justify-content:space-between"><span>الإجمالي قبل الضريبة</span><b>' + money(inv.gross) + '</b></div>' +
      (num(inv.vat) ? '<div style="display:flex;justify-content:space-between"><span>الضريبة' + vatRateLabel(inv) + '</span><b>' + money(inv.vat) + '</b></div>' : '') +
      (num(inv.wht) ? '<div style="display:flex;justify-content:space-between"><span>خصم منبع</span><b>' + money(inv.wht) + '</b></div>' : '') +
      '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:700"><span>الإجمالي المطلوب</span><b>' + money(ps.total) + '</b></div>' +
      payRows +
      '<hr style="border:none;border-top:1px dashed #000;margin:2mm 0">' +
      '<div style="text-align:center">المرتجع خلال ' + fmt(s.returnDays) + ' يوم بفاتورة الأصل</div>' +
      '<div style="text-align:center">' + esc(s.footer) + '</div>' +
      '</div>';
  }
  /* نسبة الضريبة على الفاتورة: بتظهر بس لو كل السطور بنفس النسبة — وإلا بنكتب «مختلطة» */
  function vatRateLabel(inv) {
    var L = (inv && inv.lines) || [];
    if (!L.length) return '';
    var r0 = num(L[0].vatPct), same = L.every(function (l) { return Math.abs(num(l.vatPct) - r0) < 0.001; });
    if (!same) return ' (نسب مختلفة)';
    return r0 > 0 ? ' (' + fmt(r0) + '٪)' : '';
  }

  function waText(inv) {
    var s = get();
    if (!inv) return '';
    /* توليد النص نفسه مقفول على وهمي/تالف: بيرجع فاضي فلا رابط مشاركة
       wa.me يتولد منه، والسبب العربي بيظهر من receiptGate عند المعالج */
    if (receiptGate('إرسال الإيصال واتساب', inv)) return '';
    var ps = paySummary(inv);
    var lines = (inv.lines || []).map(function (l) {
      return '• ' + (l.label || l.name) + ' × ' + l.qty + ' = ' + money(num(l.unitNet != null ? l.unitNet : l.price) * num(l.qty));
    }).join('\n');
    /* نفس أرقام الإيصال المطبوع بالظبط: مدفوع ومتبقي آجل باسم العميل
       وفكة، والقديمة بلا حقول دفع إجمالي موسوم بس من غير اختراع */
    var payTxt = !ps.known
      ? 'حالة الدفع غير مسجلة في الفاتورة القديمة — الإجمالي بس هو المؤكد\n'
      : 'المدفوع الآن: ' + money(ps.paid) + '\n' +
        (ps.remaining > 0.004
          ? 'المتبقي آجل: ' + money(ps.remaining) + (ps.client ? ' على ' + ps.client : '') + '\n' : '') +
        (ps.change > 0.004
          ? (ps.tendered != null ? 'المستلم: ' + money(ps.tendered) + '\n' : '') +
            'الباقي للعميل (فكة): ' + money(ps.change) + '\n' : '') +
        (ps.actual.length
          ? 'طريقة الدفع: ' + ps.actual.map(function (p) { return p.method + ' ' + money(p.amount); }).join(' · ') + '\n'
          : (ps.remaining > 0.004 ? 'طريقة الدفع: آجل — لسه ما اتدفعش\n' : ''));
    return (s.name || '') + (s.phone ? ' — ' + s.phone : '') + '\n' +
      'فاتورة ' + inv.no + '\n' + arDT(inv.at) + '\n' +
      (ps.client ? 'العميل: ' + ps.client + '\n' : '') + lines + '\n' +
      'الإجمالي: ' + money(ps.total) + '\n' +
      (num(inv.vat) ? 'منها ضريبة: ' + money(inv.vat) + '\n' : '') +
      payTxt + s.footer;
  }
  function print(inv) {
    if (!inv) return { ok: false, msg: 'مفيش فاتورة' };
    /* القفل جوه المعالج نفسه قبل أي window.open: صفر نافذة وصفر طباعة */
    var rg = receiptGate('طباعة الإيصال', inv);
    if (rg) return rg;
    var w = window.open('', '_blank', 'width=420,height=700');
    if (!w) return { ok: false, msg: 'المتصفح منع فتح نافذة الطباعة' };
    w.document.write('<html dir="rtl"><head><meta charset="utf-8"><title>' + esc(inv.no) + '</title>' +
      '<style>@page{size:80mm auto;margin:0}body{margin:0}</style></head><body>' + receiptHtml(inv) + '</body></html>');
    w.document.close();
    w.focus();
    setTimeout(function () { try { w.print(); } catch (e) {} }, 300);
    return { ok: true };
  }

  /* ===== قفل اليوم: تقرير واحد =====
     مبيعات اليوم بتاريخ الفاتورة، لكن تحصيل اليوم بتاريخ الدفعة نفسها
     أيًا كان تاريخ فاتورتها: تحصيل النهاردة على فاتورة أمس تحصيل النهاردة.
     الدفعة الأولى على فاتورة الكاشير مالهاش at فتاريخها تاريخ فاتورتها،
     وقيود التحصيل اللاحق ليها at. قيود «تخفيض متبقي آجل» بتاعة المرتجع
     مش تحصيل نقدي أبدًا: بتطلع في بند مستقل debtCutReturn، وbyMethod
     للدفع الفعلي بس (كاش/محفظة/كارت/تحويل) فبيطابق داخل خزنة اليوم.
     فواتير QInvoices اليدوية (مش src=retail عشان ما تتعدش مرتين)
     دفعاتها بتاريخها بتدخل التحصيل برضه، وقيد التسوية السالب بيخصم.
     تخصيص QDocs.allocate بيخصم دين من غير دفعة ولا خزنة فمش تحصيل هنا. */
  function dayClose(day) {
    var k = day || dayKey();
    var allInvs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
    var invs = allInvs.filter(function (x) { return dayKey(x.at) === k; });
    var cns = (window.QRetail && window.QRetail.creditNotes) ? window.QRetail.creditNotes().filter(function (c) { return dayKey(c.at) === k; }) : [];
    var byMethod = {};
    function addCollection(p, invAt) {
      if (!p || p.kind === 'مرتجع') return;
      var method = String(p.method || 'كاش');
      if (NON_CASH_METHODS.indexOf(method) > -1) return;
      var amt = r2(p.amount);
      if (!amt) return;
      if (dayKey(p.at || invAt) !== k) return;
      byMethod[method] = r2((byMethod[method] || 0) + amt);
    }
    allInvs.forEach(function (inv) { (inv.payments || []).forEach(function (p) { addCollection(p, inv.at); }); });
    try {
      if (window.QInvoices && window.QInvoices.list) {
        window.QInvoices.list({}).forEach(function (inv) {
          if (!inv || inv.src === 'retail' || inv.status === 'ملغية') return;
          (inv.payments || []).forEach(function (p) { addCollection(p, inv.at || inv.date); });
        });
      }
    } catch (e) {}
    Object.keys(byMethod).forEach(function (m) { if (!byMethod[m]) delete byMethod[m]; });
    var collections = r2(Object.keys(byMethod).reduce(function (a, m) { return a + byMethod[m]; }, 0));
    /* تخفيض المتبقي بالمرتجع النهاردة: من إشعارات اليوم (debtCut مختوم،
       وإشعار قديم من خطة التسوية) — دين نقص، مش فلوس دخلت */
    var debtCutReturn = r2(cns.reduce(function (a, c) {
      return a + (c.debtCut != null ? num(c.debtCut)
        : (c.plan || []).filter(function (p) { return p.method === 'تخفيض متبقي آجل'; })
            .reduce(function (b, p) { return b + num(p.amount); }, 0));
    }, 0));
    /* داخل خزنة اليوم للمطابقة: مبيعات كاش/تحصيل آجل للدرج، ومحفظة/
       تحصيل آجل لحساب المحفظة، ناقص عكس التحصيل بنفس الحساب. مرتجع
       نقدي خارج مش بيخصم من التحصيل — ده بند مرتجعات لوحده. */
    var treasuryCashIn = null, treasuryWalletIn = null;
    try {
      if (window.QCashbox && window.QCashbox.load) {
        treasuryCashIn = 0; treasuryWalletIn = 0;
        (window.QCashbox.load().moves || []).forEach(function (m) {
          if (!m || dayKey(m.ts) !== k) return;
          var acct = m.account || 'درج', amt = num(m.amount);
          if (acct === 'محفظة') {
            if (m.type === 'محفظة' || m.type === 'تحصيل آجل') treasuryWalletIn += amt;
            else if (m.type === 'عكس تحصيل') treasuryWalletIn -= amt;
          } else if (acct === 'درج') {
            if (m.type === 'مبيعات كاش' || m.type === 'تحصيل آجل') treasuryCashIn += amt;
            else if (m.type === 'عكس تحصيل') treasuryCashIn -= amt;
          }
        });
        treasuryCashIn = r2(treasuryCashIn); treasuryWalletIn = r2(treasuryWalletIn);
      }
    } catch (e2) { treasuryCashIn = null; treasuryWalletIn = null; }
    var treasuryMatch = treasuryCashIn == null ? null
      : (Math.abs((byMethod['كاش'] || 0) - treasuryCashIn) <= 0.01 &&
         Math.abs((byMethod['محفظة'] || 0) - treasuryWalletIn) <= 0.01);
    var sales = invs.reduce(function (a, x) { return a + num(x.total); }, 0);
    var returnsTotal = cns.reduce(function (a, c) { return a + num(c.refundTotal); }, 0);
    var cashReturns = cns.filter(function (c) { return c.settle === 'رد نقدي'; }).reduce(function (a, c) { return a + num(c.refundTotal); }, 0);
    var shifts = (window.QShift && window.QShift.all) ? window.QShift.all().filter(function (s) { return dayKey(s.openedAt) === k; }) : [];
    var shiftExpected = shifts.reduce(function (a, s) { return a + num(s.expected); }, 0);
    var shiftCounted = shifts.reduce(function (a, s) { return a + num(s.counted); }, 0);
    var vatOut = invs.reduce(function (a, x) { return a + num(x.vat); }, 0);
    var vatBack = cns.reduce(function (a, x) { return a + num(x.vat); }, 0);
    return { day: k, invoices: invs.length, sales: sales, byMethod: byMethod,
      collections: collections, collectedCash: byMethod['كاش'] || 0, collectedWallet: byMethod['محفظة'] || 0,
      debtCutReturn: debtCutReturn,
      treasuryCashIn: treasuryCashIn, treasuryWalletIn: treasuryWalletIn, treasuryMatch: treasuryMatch,
      returns: cns.length, returnsTotal: r2(returnsTotal), cashReturns: cashReturns,
      vatOut: vatOut, vatBack: vatBack, vatNet: vatOut - vatBack,
      net: sales - returnsTotal,
      shifts: shifts.length, shiftExpected: shiftExpected, shiftCounted: shiftCounted,
      difference: shiftCounted - shiftExpected, opening: opening() };
  }
  /* مين مديون: مستحق على العملاء */
  function receivables() {
    var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
    var D = window.QDocs;
    if (!D) return [];
    var by = {}, oldest = {}, cnt = {};
    var todayMs = new Date().setHours(0, 0, 0, 0);
    invs.forEach(function (x) {
      var d = D.invoiceDue(x);
      if (d > 0.004) {
        var c = x.client || 'بدون اسم';
        by[c] = (by[c] || 0) + d;
        cnt[c] = (cnt[c] || 0) + 1;
        var age = Math.max(0, Math.round((todayMs - new Date(x.at).setHours(0, 0, 0, 0)) / 86400000));
        if (oldest[c] == null || age > oldest[c]) oldest[c] = age;
      }
    });
    return Object.keys(by).map(function (c) { return { client: c, due: by[c], count: cnt[c], oldestDays: oldest[c] }; });
  }

  window.QShop = { get: get, set: set, parseCsv: parseCsv, importItems: importItems, importCustomers: importCustomers,
    customers: customers, opening: opening, receiptHtml: receiptHtml, waText: waText, print: print, paySummary: paySummary,
    receiptGate: receiptGate,
    dayClose: dayClose, receivables: receivables };
})();
