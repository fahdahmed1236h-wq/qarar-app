/* QARAR 2 — بوابة الاستخدام الحقيقي: إعدادات المحل، استيراد من إكسل/CSV، أرصدة افتتاحية،
   إيصال 80مم + نص واتساب، وقفل اليوم في تقرير واحد. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return (v < 0 ? '-' : '') + fmt(Math.abs(v)) + ' ج'; }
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
  function receiptHtml(inv) {
    var s = get();
    if (!inv) return '<div style="padding:8px">مفيش فاتورة</div>';
    var lines = (inv.lines || []).map(function (l) {
      return '<tr><td style="color:#000;padding:1mm;font-size:0.6875rem">' + esc(l.label) + '</td>' +
        '<td style="color:#000;text-align:center;padding:1mm;font-size:0.6875rem">' + fmt(l.qty) + '</td>' +
        '<td style="color:#000;text-align:left;padding:1mm;font-size:0.6875rem">' + money(num(l.unitNet != null ? l.unitNet : l.price) * num(l.qty)) + '</td></tr>';
    }).join('');
    return '<div class="qr" style="width:80mm;font-family:system-ui,Tahoma,sans-serif;font-size:0.6875rem;color:#000;background:#fff;padding:2mm;' +
      '-webkit-print-color-adjust:exact;print-color-adjust:exact;line-height:1.5">' +
      '<div style="text-align:center;font-weight:700;font-size:0.9375rem">' + esc(s.logoText || s.name) + '</div>' +
      '<div style="text-align:center">' + esc(s.name) + '</div>' +
      (s.taxNo ? '<div style="text-align:center">الرقم الضريبي: ' + esc(s.taxNo) + '</div>' : '') +
      (s.phone ? '<div style="text-align:center">' + esc(s.phone) + '</div>' : '') +
      (s.address ? '<div style="text-align:center">' + esc(s.address) + '</div>' : '') +
      '<hr style="border:none;border-top:1px dashed #000;margin:2mm 0">' +
      '<div>فاتورة: ' + esc(inv.no) + '</div><div>' + esc(arDT(inv.at)) + '</div>' +
      (inv.client ? '<div>العميل: ' + esc(inv.client) + '</div>' : '') +
      '<hr style="border:none;border-top:1px dashed #000;margin:2mm 0">' +
      '<table style="width:100%;border-collapse:collapse;color:#000"><thead><tr>' +
      '<th style="text-align:right;background:#eee;color:#000;font-size:0.625rem;padding:1mm;border-bottom:1px solid #000">الصنف</th>' +
      '<th style="background:#eee;color:#000;font-size:0.625rem;padding:1mm;border-bottom:1px solid #000">كمية</th>' +
      '<th style="text-align:left;background:#eee;color:#000;font-size:0.625rem;padding:1mm;border-bottom:1px solid #000">قيمة</th>' +
      '</tr></thead><tbody>' + lines + '</tbody></table>' +
      '<hr style="border:none;border-top:1px dashed #000;margin:2mm 0">' +
      '<div style="display:flex;justify-content:space-between"><span>الإجمالي قبل الضريبة</span><b>' + money(inv.gross) + '</b></div>' +
      (num(inv.vat) ? '<div style="display:flex;justify-content:space-between"><span>الضريبة' + vatRateLabel(inv) + '</span><b>' + money(inv.vat) + '</b></div>' : '') +
      (num(inv.wht) ? '<div style="display:flex;justify-content:space-between"><span>خصم منبع</span><b>' + money(inv.wht) + '</b></div>' : '') +
      '<div style="display:flex;justify-content:space-between;font-size:0.8125rem;font-weight:700"><span>المطلوب</span><b>' + money(inv.total) + '</b></div>' +
      '<div style="display:flex;justify-content:space-between"><span>طريقة الدفع</span><span>' + esc((inv.payments || []).map(function (p) { return p.method + ' ' + money(p.amount); }).join(' · ')) + '</span></div>' +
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
    var lines = (inv.lines || []).map(function (l) {
      return '• ' + l.label + ' × ' + l.qty + ' = ' + money(num(l.unitNet != null ? l.unitNet : l.price) * num(l.qty));
    }).join('\n');
    return (s.name || '') + (s.phone ? ' — ' + s.phone : '') + '\n' +
      'فاتورة ' + inv.no + '\n' + arDT(inv.at) + '\n' + lines + '\n' +
      'الإجمالي: ' + money(inv.total) + '\n' +
      (num(inv.vat) ? 'منها ضريبة: ' + money(inv.vat) + '\n' : '') +
      s.footer;
  }
  function print(inv) {
    if (!inv) return { ok: false, msg: 'مفيش فاتورة' };
    var w = window.open('', '_blank', 'width=420,height=700');
    if (!w) return { ok: false, msg: 'المتصفح منع فتح نافذة الطباعة' };
    w.document.write('<html dir="rtl"><head><meta charset="utf-8"><title>' + esc(inv.no) + '</title>' +
      '<style>@page{size:80mm auto;margin:0}body{margin:0}</style></head><body>' + receiptHtml(inv) + '</body></html>');
    w.document.close();
    w.focus();
    setTimeout(function () { try { w.print(); } catch (e) {} }, 300);
    return { ok: true };
  }

  /* ===== قفل اليوم: تقرير واحد ===== */
  function dayClose(day) {
    var k = day || dayKey();
    var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices().filter(function (x) { return dayKey(x.at) === k; }) : [];
    var cns = (window.QRetail && window.QRetail.creditNotes) ? window.QRetail.creditNotes().filter(function (c) { return dayKey(c.at) === k; }) : [];
    var byMethod = {};
    invs.forEach(function (inv) { (inv.payments || []).forEach(function (p) { byMethod[p.method] = (byMethod[p.method] || 0) + num(p.amount); }); });
    var sales = invs.reduce(function (a, x) { return a + num(x.total); }, 0);
    var cashReturns = cns.filter(function (c) { return c.settle === 'رد نقدي'; }).reduce(function (a, c) { return a + num(c.refundTotal); }, 0);
    var due = (window.QDocs && window.QDocs.clientStatement) ? null : null;
    var shifts = (window.QShift && window.QShift.all) ? window.QShift.all().filter(function (s) { return dayKey(s.openedAt) === k; }) : [];
    var shiftExpected = shifts.reduce(function (a, s) { return a + num(s.expected); }, 0);
    var shiftCounted = shifts.reduce(function (a, s) { return a + num(s.counted); }, 0);
    /* فواتير شاشة الفواتير (مش الكاشير) — بتظهر في لوحة المالك ومش في تقرير اليوم،
       فبنعدّها هنا عشان الفرق بين الشاشتين يبقى مكتوب مش محيّر */
    var manual = [];
    try {
      manual = (window.QInvoices && window.QInvoices.all) ? (window.QInvoices.all() || []).filter(function (x) {
        return x && x.src !== 'retail' && x.status !== 'ملغية' && dayKey(x.date || x.at) === k;
      }) : [];
    } catch (eM) { manual = []; }
    var manualTotal = manual.reduce(function (a, x) {
      var t = num(x.total);
      try { if (window.QInvoices && window.QInvoices.calc) { var c = window.QInvoices.calc(x); if (c && num(c.total) > t) t = num(c.total); } } catch (eC) {}
      return a + t;
    }, 0);
    var vatOut = invs.reduce(function (a, x) { return a + num(x.vat); }, 0);
    var vatBack = cns.reduce(function (a, x) { return a + num(x.vat); }, 0);
    return { day: k, invoices: invs.length, sales: sales, byMethod: byMethod, returns: cns.length, cashReturns: cashReturns,
      manualCount: manual.length, manualTotal: manualTotal,
      vatOut: vatOut, vatBack: vatBack, vatNet: vatOut - vatBack,
      net: sales - cns.reduce(function (a, c) { return a + num(c.refundTotal); }, 0),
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
    customers: customers, opening: opening, receiptHtml: receiptHtml, waText: waText, print: print,
    dayClose: dayClose, receivables: receivables };
})();
