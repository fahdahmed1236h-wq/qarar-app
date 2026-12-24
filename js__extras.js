/* QARAR 2 — الإضافات: نسخ احتياطي تلقائي · إشعار مستحقات · ملصقات · مخزون قليل · تصدير للمحاسب · سجل تعديلات */
(function () {
  var TAB = 'backup';
  var AUDIT_MAX = 120;

  function D() { try { return window.QD.load() || {}; } catch (e) { return {}; } }
  function money(n) { return Number(n || 0).toLocaleString('en-US'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function kv(k, v) { if (v === undefined) return window.QStore.kv(k); window.QStore.setKv(k, v); return v; }
  function nowISO() { return new Date().toISOString(); }
  function dt(iso) {
    if (!iso) return '—';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return (window.QAr && window.QAr.dateTime) ? window.QAr.dateTime(iso) : d.toLocaleString('en-GB');
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var AR_M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function monthName(m) {
    var y = String(m || '').slice(0, 4), mo = Number(String(m || '').slice(5, 7));
    return (AR_M[mo - 1] || m) + ' ' + y;
  }
  function stamp(iso) { var d = new Date(iso); return d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes()); }

  function download(name, text, mime) {
    try {
      var b = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
      var u = URL.createObjectURL(b);
      var a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function copy(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text); return true; }
    } catch (e) {}
    try {
      var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select();
      document.execCommand('copy'); t.remove(); return true;
    } catch (e2) { return false; }
  }
  function toast(msg) {
    try { if (window.QUI && window.QUI.toast) { window.QUI.toast(msg); return; } } catch (e) {}
    var d = document.createElement('div');
    d.textContent = msg;
    d.style.cssText = 'position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:#0F172A;color:#fff;padding:10px 16px;border-radius:12px;font-size:13.5px;z-index:99998;box-shadow:0 10px 30px rgba(0,0,0,.25)';
    document.body.appendChild(d);
    setTimeout(function () { d.remove(); }, 2200);
  }

  /* بوابة تصدير/نسخ/طباعة المستندات المالية والموجهة لطرف تالت (موجة 3):
     بيانات وهمية/تجريبية أو تالفة = قفل فعلي جوه المعالج نفسه، فالنقر القسري
     البرمجي أو إزالة disabled ما يتجاوزهوش، وصفر Blob/clipboard/print.
     الإشارات: علم demo/corrupt على مستند QD (نفس ما QDataGate بيقراه:
     isDemo=D.demo===true وisCorrupt=D.corrupt===true) + أصناف موسومة demo
     بلا علم داتاست + QTestData.active() إن توفر (سجلات اختبار متتبعة وبذرة
     quickstart) + بذرة quickstart.demo احتياطيًا لو QTestData مش محمّل.
     مفيش قفل بسبب «بيانات ناقصة للقرار» (canJudge): المستحقات وملخص
     المحاسب سجلات فعلية مسجلة، مش توصية. الاستثناء الموثق: lo-copy توصية
     شراء مقترحة فعلًا (الكمية = الحد الأدنى×2 − المتاح)، ومدخلاتها مخزون
     وحد أدنى مسجلين على الصنف نفسه لا كفاية مبيعات/كاش، فبتتقفل وهمي/تالف
     بس ومش canJudge — والحد الأدنى الافتراضي 5 عند غيابه سلوك قائم ما اتغيرش.
     مساران مش مقفولين عمدًا: bk-dl نسخة احتياطية من بيانات المستخدم نفسه
     (قفلها يمنع الإنقاذ/الاسترجاع)، وau-dl سجل تعديلات حقيقي الأحداث حتى
     أثناء التجريبي — لا أرقام مالية وهمية فيه. */
  function exportBlockReason(what) {
    var d = {};
    try { d = (window.QD && window.QD.load) ? (window.QD.load() || {}) : {}; } catch (e) { d = {}; }
    var corrupt = !!(d && d.corrupt === true);
    var demo = !!(d && (d.demo === true ||
      (Array.isArray(d.items) && d.items.some(function (x) { return x && x.demo === true; }))));
    if (!demo) {
      try { demo = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
    }
    if (!demo) {
      try {
        var made = (window.QStore && window.QStore.kv) ? window.QStore.kv('quickstart.demo') : null;
        demo = !!(made && Array.isArray(made.items) && made.items.length);
      } catch (e) {}
    }
    var label = what || 'التصدير';
    if (corrupt) return label + ' مقفول: بيانات المحل تالفة ومش مقروءة سليم — صلّح البيانات أو استرجع نسخة احتياطية الأول، عشان ما يطلعش مستند مالي ناقص أو غلط لطرف تاني.';
    if (demo) return label + ' مقفول: دي بيانات وهمية/تجريبية مش أرقام محلك الحقيقي — امسح التجريبي من الإعدادات ودخّل أرقامك الأول، عشان ما يطلعش مستند مالي بأرقام وهمية لطرف تاني.';
    return '';
  }

  /* ===== 1) نسخ احتياطي تلقائي ===== */
  var BK_MAX = 4;

  function backups() { return kv('extras.backups') || []; }

  function takeBackup(reason) {
    var doc = null;
    try { doc = window.QStore.read(); } catch (e) {}
    if (!doc) return null;
    var json = JSON.stringify(doc);
    var snap = { ts: nowISO(), reason: reason || 'يدوي', bytes: json.length, doc: doc };
    var list = backups();
    list.unshift(snap);
    while (list.length > BK_MAX) list.pop();
    var ok = kv('extras.backups', list);
    if (ok === false) { toast('مساحة الجهاز مش كفاية لحفظ النسخة'); return null; }
    kv('extras.lastBackup', snap.ts);
    return snap;
  }

  function autoBackup() {
    try {
      var last = kv('extras.lastBackup');
      var gap = last ? (Date.now() - new Date(last).getTime()) : Infinity;
      if (gap < 24 * 3600 * 1000) return;
      if (!window.QStore || !window.QStore.read()) return;
      takeBackup('تلقائي');
    } catch (e) {}
  }

  function tabBackup() {
    var list = backups();
    var last = kv('extras.lastBackup');
    var totalBytes = list.reduce(function (a, b) { return a + (b.bytes || 0); }, 0);
    var h = '<div class="panel" style="padding:18px;margin-bottom:14px">' +
      '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">' +
      '<div style="flex:1;min-width:200px">' +
      '<div style="font-size:12px;color:var(--text-2);margin-bottom:4px">آخر نسخة اتحفظت</div>' +
      '<div style="font-size:17px;font-weight:800">' + (last ? dt(last) : 'مفيش نسخة لسه') + '</div>' +
      '<div style="font-size:12.5px;color:var(--text-2);margin-top:6px">البرنامج بياخد نسخة لوحده كل 24 ساعة، وبيحفظ آخر ' + BK_MAX + ' نسخ على الجهاز.</div>' +
      '</div>' +
      '<div style="text-align:center;min-width:100px"><div class="num" style="font-size:28px;font-weight:800;color:var(--sec)">' + list.length + '</div><div style="font-size:11.5px;color:var(--text-2)">نسخة محفوظة</div></div>' +
      '<div style="text-align:center;min-width:100px"><div class="num" style="font-size:22px;font-weight:800">' + (totalBytes / 1024).toFixed(0) + '</div><div style="font-size:11.5px;color:var(--text-2)">كيلوبايت</div></div>' +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      '<button class="btn primary" data-x="bk-now">خد نسخة دلوقتي</button>' +
      '<button class="btn" data-x="bk-dl">نزّل آخر نسخة (ملف)</button>' +
      '<button class="btn" data-x="bk-restore">استرجاع آخر نسخة</button>' +
      '</div></div>';

    h += '<div class="panel" style="padding:0;overflow:hidden">' +
      '<div style="padding:12px 16px;background:var(--surface-2,#F8FAFC);font-size:13px;font-weight:700">النسخ المحفوظة</div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
      '<tr style="background:#fff"><th style="text-align:right;padding:9px 14px;border-bottom:1px solid #E2E8F0">الوقت</th>' +
      '<th style="text-align:right;padding:9px 14px;border-bottom:1px solid #E2E8F0">السبب</th>' +
      '<th style="text-align:right;padding:9px 14px;border-bottom:1px solid #E2E8F0">الحجم</th>' +
      '<th style="text-align:right;padding:9px 14px;border-bottom:1px solid #E2E8F0">الطلبات</th></tr>';
    if (!list.length) {
      h += '<tr><td colspan="4" style="padding:18px 14px;color:var(--text-2);font-size:13px">مفيش نسخ محفوظة بعد. دوس «خد نسخة دلوقتي».</td></tr>';
    } else {
      list.forEach(function (b, i) {
        var doc = b.doc || {};
        h += '<tr><td style="padding:9px 14px;border-bottom:1px solid #F1F5F9">' + dt(b.ts) + '</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9">' + esc(b.reason) + '</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + ((b.bytes || 0) / 1024).toFixed(0) + ' KB</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + ((doc.orders || []).length) + '</td></tr>';
      });
    }
    h += '</table></div>';
    h += '<div style="font-size:12.5px;color:var(--text-2);padding:0 4px">النسخ محفوظة على نفس الجهاز. لو الجهاز اتكسر أو اتمسح، النسخ دي بتتمسح معاه — عشان كده زرار «نزّل» بينزّل ملف تحفظه بره الجهاز.</div>';
    return h;
  }

  /* ===== 2) إشعار المستحقات ===== */
  function duesList() {
    var d = D();
    var map = {};
    (d.customers || []).forEach(function (c) {
      if (!c || !c.name) return;
      map[c.name] = map[c.name] || { name: c.name, phone: c.phone || '', due: 0, orders: 0 };
      map[c.name].due += Number(c.due || 0);
      if (c.phone && !map[c.name].phone) map[c.name].phone = c.phone;
    });
    (d.orders || []).forEach(function (o) {
      if (!o || o.status === 'مدفوع' || !o.customer) return;
      var k = o.customer;
      map[k] = map[k] || { name: k, phone: '', due: 0, orders: 0 };
      map[k].due += Number(o.total || 0);
      map[k].orders += 1;
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .filter(function (c) { return c.due > 0; })
      .sort(function (a, b) { return b.due - a.due; });
  }

  function duesText() {
    var list = duesList();
    var total = list.reduce(function (a, c) { return a + c.due; }, 0);
    var shop = (D().profile && (D().profile.shop || D().profile.name)) || 'المحل';
    var lines = ['مساء الخير، تذكير ودّي من ' + shop + ':'];
    list.slice(0, 12).forEach(function (c) { lines.push('• ' + c.name + ' — ' + money(c.due) + ' ج'); });
    lines.push('الإجمالي المستحق: ' + money(total) + ' ج');
    lines.push('لو حصل لبس في الأرقام، ابعتلنا وهنراجعها معاك.');
    return lines.join('\n');
  }

  function tabDues() {
    var list = duesList();
    var total = list.reduce(function (a, c) { return a + c.due; }, 0);
    var h = '<div class="panel" style="padding:18px;margin-bottom:14px">' +
      '<div style="display:flex;gap:14px;flex-wrap:wrap;align-items:center">' +
      '<div style="flex:1;min-width:200px"><div style="font-size:12px;color:var(--text-2)">إجمالي المستحق على العملاء</div>' +
      '<div class="num" style="font-size:26px;font-weight:800;color:var(--sec)">' + money(total) + ' ج</div>' +
      '<div style="font-size:12.5px;color:var(--text-2);margin-top:4px">' + list.length + ' عميل عليهم فلوس — محسوبة من الأرصدة والطلبات غير المدفوعة عندك.</div></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn primary" data-x="du-copyall">نسخ رسالة التذكير</button>' +
      '<button class="btn" data-x="du-dl">نزّل القايمة CSV</button></div>' +
      '</div></div>';

    h += '<div class="panel" style="padding:0;overflow:hidden;margin-bottom:12px">' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
      '<tr style="background:var(--surface-2,#F8FAFC)"><th style="text-align:right;padding:9px 14px">العميل</th>' +
      '<th style="text-align:right;padding:9px 14px">المستحق</th>' +
      '<th style="text-align:right;padding:9px 14px">طلبات مفتوحة</th>' +
      '<th style="text-align:right;padding:9px 14px">رسالة</th></tr>';
    if (!list.length) {
      h += '<tr><td colspan="4" style="padding:18px 14px;color:var(--text-2)">مفيش مستحقات على حد دلوقتي — كل الحسابات مسددة.</td></tr>';
    } else {
      list.forEach(function (c, i) {
        h += '<tr><td style="padding:9px 14px;border-bottom:1px solid #F1F5F9;font-weight:700">' + esc(c.name) +
          (c.phone ? '<div style="font-size:11.5px;color:var(--text-2);direction:ltr;text-align:right">' + esc(c.phone) + '</div>' : '') + '</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + money(c.due) + ' ج</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + c.orders + '</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9"><button class="btn" data-x="du-one" data-i="' + i + '" style="font-size:12px;padding:5px 10px">نسخ الرسالة</button></td></tr>';
      });
    }
    h += '</table></div>';
    h += '<div class="panel" style="padding:14px 16px"><div style="font-size:12.5px;color:var(--text-2);margin-bottom:8px">نص الرسالة اللي بيتنسخ</div>' +
      '<pre id="duPreview" style="white-space:pre-wrap;margin:0;background:#F8FAFC;color:#0F172A;padding:12px;border-radius:10px;font-size:13px;direction:rtl;text-align:right;font-family:inherit;line-height:1.9">' + esc(duesText()) + '</pre>' +
      '<div style="font-size:12px;color:#B45309;margin-top:8px">البرنامج بينسخ النص بس — مفيش إرسال واتساب أوتوماتيك، ده محتاج سيرفر. انت اللي بتلصقه وتبعت.</div></div>';
    return h;
  }

  /* ===== 3) ملصقات باركود (Code 39) ===== */
  var C39 = {
    '0': 'nnnwwnwnn', '1': 'wnnwnnnnw', '2': 'nnwwnnnnw', '3': 'wnwwnnnnn', '4': 'nnnwwnnnw',
    '5': 'wnnwwnnnn', '6': 'nnwwwnnnn', '7': 'nnnwnnwnw', '8': 'wnnwnnwnn', '9': 'nnwwnnwnn',
    'A': 'wnnnnwnnw', 'B': 'nnwnnwnnw', 'C': 'wnwnnwnnn', 'D': 'nnnnwwnnw', 'E': 'wnnnwwnnn',
    'F': 'nnwnwwnnn', 'G': 'nnnnnwwnw', 'H': 'wnnnnwwnn', 'I': 'nnwnnwwnn', 'J': 'nnnnwwwnn',
    'K': 'wnnnnnnww', 'L': 'nnwnnnnww', 'M': 'wnwnnnnwn', 'N': 'nnnnwnnww', 'O': 'wnnnwnnwn',
    'P': 'nnwnwnnwn', 'Q': 'nnnnnnwww', 'R': 'wnnnnnwwn', 'S': 'nnwnnnwwn', 'T': 'nnnnwnwwn',
    'U': 'wwnnnnnnw', 'V': 'nwwnnnnnw', 'W': 'wwwnnnnnn', 'X': 'nwnnwnnnw', 'Y': 'wwnnwnnnn',
    'Z': 'nwwnwnnnn', '-': 'nwnnnnwnw', '.': 'wwnnnnwnn', ' ': 'nwwnnnwnn', '$': 'nwnwnwnnn',
    '/': 'nwnwnnnwn', '+': 'nwnnnwnwn', '%': 'nnnwnwnwn', '*': 'nwnnwnwnn'
  };

  function c39ok() {
    var bad = 0;
    Object.keys(C39).forEach(function (k) {
      var p = C39[k];
      if (p.length !== 9 || p.split('').filter(function (c) { return c === 'w'; }).length !== 3) bad++;
    });
    return bad === 0;
  }

  function barcodeSVG(code, height) {
    var txt = String(code || '').toUpperCase().replace(/[^0-9A-Z\-. $/+%]/g, '-');
    if (!txt) txt = '0';
    var full = '*' + txt + '*';
    var bars = [];
    for (var i = 0; i < full.length; i++) {
      var p = C39[full[i]] || C39['-'];
      for (var j = 0; j < 9; j++) bars.push({ w: p[j] === 'w' ? 3 : 1, bar: j % 2 === 0 });
      if (i < full.length - 1) bars.push({ w: 1, bar: false });
    }
    var unit = 1.6, x = 0, rects = [];
    var H = height || 42;
    bars.forEach(function (b) {
      if (b.bar) rects.push('<rect x="' + x.toFixed(1) + '" y="0" width="' + (b.w * unit).toFixed(1) + '" height="' + H + '" fill="#0F172A"/>');
      x += b.w * unit;
    });
    var W = x;
    return '<svg width="' + W.toFixed(0) + '" height="' + H + '" viewBox="0 0 ' + W.toFixed(0) + ' ' + H + '" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges">' + rects.join('') + '</svg>';
  }

  function itemCode(it, i) {
    return String(it.sku || it.code || it.barcode || ('ITM' + pad((i + 1) % 100))).toUpperCase();
  }

  function tabLabels() {
    var d = D();
    var items = (d.items || []).slice(0, 40);
    var ok = c39ok();
    var h = '<div class="panel" style="padding:16px 18px;margin-bottom:12px">' +
      '<div style="font-size:13px;font-weight:700;margin-bottom:6px">ملصقات باركود للأصناف</div>' +
      '<div style="font-size:12.5px;color:var(--text-2)">الباركود بيتولد من كود الصنف اللي عندك (أو رقم الصنف لو مفيش كود). الفورمات Code 39 — أبسط فورمات وأكترها توافق مع الماسحات.</div>' +
      (ok ? '' : '<div style="font-size:12.5px;color:#B91C1C;margin-top:6px">فيه مشكلة في جدول الباركود — الملصقات متولّدة غلط. بلّغني.</div>') +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<label style="font-size:12.5px">عدد الملصقات لكل صنف <input id="lbQty" class="input" type="number" min="1" max="30" value="6" style="width:74px;padding:6px 8px;margin-inline-start:6px"></label>' +
      '<button class="btn primary" data-x="lb-build">توليد الملصقات</button>' +
      '<button class="btn" data-x="lb-print">طباعة</button></div></div>';

    h += '<div id="lbSheet" style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">';
    if (!items.length) {
      h += '<div class="panel" style="padding:18px;grid-column:1/-1;color:var(--text-2);font-size:13px">مفيش أصناف في المخزون. ضيف أصناف الأول.</div>';
    } else {
      items.slice(0, 9).forEach(function (it, i) {
        var code = itemCode(it, i);
        h += '<div class="panel lb" style="padding:10px;text-align:center;break-inside:avoid">' +
          '<div style="font-size:12.5px;font-weight:800;margin-bottom:2px">' + esc(it.name || 'صنف') + '</div>' +
          '<div style="font-size:11px;color:var(--text-2);margin-bottom:6px">' + money(it.price || it.sell || 0) + ' ج</div>' +
          '<div style="display:flex;justify-content:center;overflow:hidden">' + barcodeSVG(code, 40) + '</div>' +
          '<div style="font-size:10.5px;letter-spacing:2px;direction:ltr;margin-top:3px">' + esc(code) + '</div></div>';
      });
    }
    h += '</div>';
    h += '<div style="font-size:12.5px;color:var(--text-2);margin-top:10px">«طباعة» بتطبع الملصقات بس على ورقة بيضا. أول 9 أصناف في المعاينة، وعدد الملصقات لكل صنف بيتحدد من الخانة فوق.</div>';
    return h;
  }

  /* ===== 4) مخزون قليل + اقتراح أمر شراء ===== */
  function lowItems() {
    var d = D();
    return (d.items || []).map(function (it, i) {
      var stock = Number(it.stock || 0), min = Number(it.min || it.reorder || 5);
      return { it: it, i: i, stock: stock, min: min, code: itemCode(it, i) };
    }).filter(function (r) { return r.stock <= r.min; })
      .sort(function (a, b) { return (a.stock - a.min) - (b.stock - b.min); });
  }

  function tabLow() {
    var rows = lowItems();
    var total = 0;
    var h = '<div class="panel" style="padding:16px 18px;margin-bottom:12px">' +
      '<div style="font-size:13px;font-weight:700;margin-bottom:6px">مخزون قليل واقتراح أمر شراء</div>' +
      '<div style="font-size:12.5px;color:var(--text-2)">الصنف بيتحسب «قليل» لما المتاح يبقى أقل من أو يساوي الحد الأدنى بتاعه. الاقتراح = (الحد الأدنى × 2) − المتاح، وقيمته بسعر التكلفة.</div></div>';

    h += '<div class="panel" style="padding:0;overflow:hidden;margin-bottom:12px">' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
      '<tr style="background:var(--surface-2,#F8FAFC)"><th style="text-align:right;padding:9px 14px">الصنف</th><th style="text-align:right;padding:9px 14px">المتاح</th>' +
      '<th style="text-align:right;padding:9px 14px">الحد الأدنى</th><th style="text-align:right;padding:9px 14px">اقتراح الشراء</th><th style="text-align:right;padding:9px 14px">التكلفة</th></tr>';
    if (!rows.length) {
      h += '<tr><td colspan="5" style="padding:18px 14px;color:var(--text-2)">كل الأصناف فوق الحد الأدنى. مفيش حاجة محتاجة شراء.</td></tr>';
    } else {
      rows.forEach(function (r) {
        var qty = Math.max(1, r.min * 2 - r.stock);
        var cost = qty * Number(r.it.cost || 0);
        total += cost;
        h += '<tr><td style="padding:9px 14px;border-bottom:1px solid #F1F5F9;font-weight:700">' + esc(r.it.name || 'صنف') +
          '<div style="font-size:11px;color:var(--text-2);direction:ltr;text-align:right">' + esc(r.code) + '</div></td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + money(r.stock) + '</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + money(r.min) + '</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num" style="font-weight:800">' + money(qty) + '</td>' +
          '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + money(cost) + ' ج</td></tr>';
      });
    }
    h += '</table></div>';
    h += '<div class="panel" style="padding:14px 16px;display:flex;gap:14px;flex-wrap:wrap;align-items:center">' +
      '<div style="flex:1;min-width:180px"><div style="font-size:12px;color:var(--text-2)">قيمة أمر الشراء المقترح</div>' +
      '<div class="num" style="font-size:24px;font-weight:800;color:var(--sec)">' + money(total) + ' ج</div></div>' +
      '<button class="btn primary" data-x="lo-copy">نسخ أمر الشراء</button></div>';
    return h;
  }

  function poText() {
    var rows = lowItems();
    var lines = ['أمر شراء مقترح — ' + (window.QAr ? window.QAr.date(window.QDay.iso()) : window.QDay.iso())];
    rows.forEach(function (r) {
      var qty = Math.max(1, r.min * 2 - r.stock);
      lines.push('• ' + (r.it.name || 'صنف') + ' — ' + qty + ' وحدة (متاح ' + r.stock + ' / حد أدنى ' + r.min + ')');
    });
    lines.push('عدد الأصناف: ' + rows.length);
    return lines.join('\n');
  }

  /* ===== 5) تصدير للمحاسب ===== */
  function months() {
    var d = D();
    var set = {};
    (d.orders || []).forEach(function (o) { if (o.date) set[String(o.date).slice(0, 7)] = 1; });
    (d.expenses || []).forEach(function (e) { if (e.date) set[String(e.date).slice(0, 7)] = 1; });
    set[String(window.QDay.iso()).slice(0, 7)] = 1;
    return Object.keys(set).sort().reverse().slice(0, 8);
  }
  var MONTH = null;

  function acct(month) {
    var d = D();
    var m = month || MONTH || months()[0] || '';
    var orders = (d.orders || []).filter(function (o) { return String(o.date || '').slice(0, 7) === m; });
    var exps = (d.expenses || []).filter(function (e) { return String(e.date || '').slice(0, 7) === m; });
    var sales = orders.reduce(function (a, o) { return a + Number(o.total || 0); }, 0);
    var cost = orders.reduce(function (a, o) { return a + Number(o.cost || 0); }, 0);
    var exp = exps.reduce(function (a, e) { return a + Number(e.amount || 0); }, 0);
    var byCat = {};
    exps.forEach(function (e) {
      var k = e.cat || e.category || e.name || 'مصروفات عامة';
      byCat[k] = (byCat[k] || 0) + Number(e.amount || 0);
    });
    return { month: m, orders: orders, exps: exps, sales: sales, cost: cost, gross: sales - cost, exp: exp, net: sales - cost - exp, byCat: byCat };
  }

  function tabAcct() {
    var ms = months();
    var a = acct(MONTH || ms[0]);
    var h = '<div class="panel" style="padding:16px 18px;margin-bottom:12px">' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<label style="font-size:12.5px">الشهر <select id="acMonth" class="input" style="padding:6px 8px;margin-inline-start:6px">' +
      ms.map(function (m) { return '<option value="' + m + '"' + (m === a.month ? ' selected' : '') + '>' + monthName(m) + '</option>'; }).join('') +
      '</select></label>' +
      '<button class="btn" data-x="ac-csv">نزّل CSV للمحاسب</button>' +
      '<button class="btn" data-x="ac-print">طباعة الملخص</button></div>' +
      '<div style="font-size:12.5px;color:var(--text-2);margin-top:8px">الملخص محسوب من مبيعات ومصروفات الشهر ده عندك. التصدير ملف CSV بيفتح في Excel، فيه سطور المبيعات والمصروفات كلها.</div></div>';

    var kpi = function (label, val, tone) {
      return '<div class="panel" style="padding:14px"><div style="font-size:12px;color:var(--text-2)">' + label + '</div>' +
        '<div class="num" style="font-size:20px;font-weight:800;color:' + (tone || 'inherit') + '">' + val + '</div></div>';
    };
    h += '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px">' +
      kpi('المبيعات', money(a.sales) + ' ج') +
      kpi('تكلفة البضاعة', money(a.cost) + ' ج') +
      kpi('المصروفات', money(a.exp) + ' ج', '#B45309') +
      kpi('صافي الشهر', money(a.net) + ' ج', a.net >= 0 ? '#15803D' : '#B91C1C') + '</div>';

    var cats = Object.keys(a.byCat);
    h += '<div class="panel" style="padding:0;overflow:hidden">' +
      '<div style="padding:12px 16px;background:var(--surface-2,#F8FAFC);font-size:13px;font-weight:700">المصروفات حسب النوع — ' + a.exps.length + ' حركة</div>' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px">';
    if (!cats.length) h += '<tr><td style="padding:16px 14px;color:var(--text-2)">مفيش مصروفات مسجلة الشهر ده.</td></tr>';
    cats.sort(function (x, y) { return a.byCat[y] - a.byCat[x]; }).forEach(function (c) {
      h += '<tr><td style="padding:9px 14px;border-bottom:1px solid #F1F5F9">' + esc(c) + '</td>' +
        '<td style="padding:9px 14px;border-bottom:1px solid #F1F5F9" class="num">' + money(a.byCat[c]) + ' ج</td></tr>';
    });
    h += '</table></div>';
    return h;
  }

  function acctCSV(a) {
    var rows = [['النوع', 'التاريخ', 'البيان', 'العميل/النوع', 'المبلغ', 'التكلفة', 'الحالة']];
    a.orders.forEach(function (o) {
      rows.push(['مبيعات', String(o.date || '').slice(0, 10), o.id || o.no || '', o.customer || '', Number(o.total || 0), Number(o.cost || 0), o.status || '']);
    });
    a.exps.forEach(function (e) {
      rows.push(['مصروف', String(e.date || '').slice(0, 10), e.name || e.note || '', e.cat || e.category || '', Number(e.amount || 0), '', '']);
    });
    rows.push([]);
    rows.push(['الإجمالي', '', '', 'المبيعات', a.sales, a.cost, '']);
    rows.push(['', '', '', 'المصروفات', a.exp, '', '']);
    rows.push(['', '', '', 'الصافي', a.net, '', '']);
    return '\ufeff' + rows.map(function (r) { return r.map(function (c) { var s = String(c == null ? '' : c); if (typeof c !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
  }

  /* ===== 6) سجل التعديلات ===== */
  /* حفظ السجل نفسه بيروح localStorage مباشرة، مش عبر QStore.setKv: هوك الأمان
     بيسجل كل setKv «حفظ <مفتاح>»، فكل سطر audit كان بيولّد سطر «حفظ extras.audit»
     في سجل الأمان لحد ما بقى 793 من 800 سطر ضوضاء. المزامنة أصلًا مستثنية
     extras/audit من النقل، فالمباشر هنا مش بيغيّر أي سلوك تاني. */
  function saveAudit(list) {
    try { localStorage.setItem('qarar2.kv.extras.audit', JSON.stringify(list)); return true; }
    catch (e) { try { kv('extras.audit', list); return true; } catch (e2) { return false; } }
  }
  function log(entry) {
    try {
      var l = kv('extras.audit') || [];
      var head = l[0];
      /* تجميع آمن: نفس النوع والتفاصيل في أقل من دقيقة = سطر واحد بعدّاد،
         مش عشرات السطور المتطابقة بتزحم السجل وتطرد التعديلات الحقيقية. */
      if (head && head.kind === entry.kind && head.detail === entry.detail &&
          (Date.now() - new Date(head.ts).getTime()) < 60000) {
        head.n = (head.n || 1) + 1;
        head.ts = entry.ts;
      } else {
        l.unshift(entry);
        if (l.length > AUDIT_MAX) l = l.slice(0, AUDIT_MAX);
      }
      saveAudit(l);
    } catch (e) {}
  }

  function shape(v) {
    if (v == null) return 'فاضي';
    if (Array.isArray(v)) return v.length + ' عنصر';
    if (typeof v === 'object') {
      var k = Object.keys(v);
      return k.length + ' حقل (' + k.slice(0, 4).join(', ') + ')';
    }
    return String(v).slice(0, 40);
  }

  /* ضوضاء: سجلات النظام الداخلية وحالة الواجهة — مش تعديلات المستخدم */
  function noise(k) {
    var key = String(k || '');
    if (key === 'extras.audit' || key.indexOf('extras.') === 0) return true;
    if (key === 'audit' || key.indexOf('audit') === 0) return true;
    if (key.indexOf('testdata') === 0) return true;
    if (key.indexOf('ui.') === 0 || key.indexOf('wizard') === 0 || key.indexOf('cmd.') === 0) return true;
    if (key.indexOf('theme') === 0) return true;
    return false;
  }

  function installAudit() {
    try {
      var S = window.QStore;
      if (!S || S.__xaudit) return;
      var ow = S.write, okv = S.setKv;
      S.write = function (doc) {
        var before = null;
        try { before = S.read(); } catch (e) {}
        var r = ow.apply(S, arguments);
        /* حفظ بلا تغيير مش تعديل: QD.load بيكتب نفس المستند في كل قراءة،
           فتسجيله كان بيملأ السجل بضوضاء على كل فتح شاشة. */
        var unchanged = false;
        try { unchanged = JSON.stringify(before || null) === JSON.stringify(doc || null); } catch (e) {}
        if (r !== false && !unchanged) {
          var bo = before || {}, an = doc || {};
          var parts = [];
          ['orders', 'items', 'customers', 'expenses', 'suppliers'].forEach(function (t) {
            var x = (bo[t] || []).length, y = (an[t] || []).length;
            if (x !== y) parts.push(t + ': ' + x + ' → ' + y);
          });
          log({ ts: nowISO(), kind: 'مستند', detail: parts.length ? parts.join(' · ') : 'تعديل بيانات (' + shape(doc) + ')', ok: true });
        }
        return r;
      };
      S.setKv = function (k, v) {
        var old = null;
        try { old = S.kv(k); } catch (e) {}
        var r = okv.apply(S, arguments);
        var unchanged = false;
        try { unchanged = JSON.stringify(old || null) === JSON.stringify(v || null); } catch (e) {}
        if (r !== false && !unchanged && !noise(k)) log({ ts: nowISO(), kind: 'إعداد', detail: k + ' = ' + shape(v), ok: true });
        return r;
      };
      S.__xaudit = 1;
    } catch (e) {}
  }

  function tabAudit() {
    var l = kv('extras.audit') || [];
    var h = '<div class="panel" style="padding:16px 18px;margin-bottom:12px">' +
      '<div style="font-size:13px;font-weight:700;margin-bottom:6px">سجل التعديلات</div>' +
      '<div style="font-size:12.5px;color:var(--text-2)">كل حفظ أو تغيير في الإعدادات بيتسجل هنا بالوقت: مين عمله، وإيه اللي اتغير. بيسجل من أول ما الشاشة دي اشتغلت — اللي حصل قبل كده مش مسجل.</div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn" data-x="au-dl">نزّل السجل CSV</button>' +
      '<button class="btn" data-x="au-clear">مسح السجل</button></div></div>';

    h += '<div class="panel" style="padding:0;overflow:hidden">' +
      '<table style="width:100%;border-collapse:collapse;font-size:13px">' +
      '<tr style="background:var(--surface-2,#F8FAFC)"><th style="text-align:right;padding:9px 14px">الوقت</th><th style="text-align:right;padding:9px 14px">النوع</th>' +
      '<th style="text-align:right;padding:9px 14px">التفاصيل</th><th style="text-align:right;padding:9px 14px">المستخدم</th></tr>';
    if (!l.length) {
      h += '<tr><td colspan="4" style="padding:18px 14px;color:var(--text-2)">السجل فاضي. أي حفظ جديد هيظهر هنا.</td></tr>';
    } else {
      l.slice(0, 40).forEach(function (e) {
        h += '<tr><td style="padding:8px 14px;border-bottom:1px solid #F1F5F9;white-space:nowrap">' + dt(e.ts) + '</td>' +
          '<td style="padding:8px 14px;border-bottom:1px solid #F1F5F9">' + esc(e.kind) + '</td>' +
          '<td style="padding:8px 14px;border-bottom:1px solid #F1F5F9">' + esc(e.detail) + (e.n > 1 ? ' (×' + e.n + ')' : '') + '</td>' +
          '<td style="padding:8px 14px;border-bottom:1px solid #F1F5F9;color:var(--text-2)">' + esc(e.who || 'الجهاز') + '</td></tr>';
      });
    }
    h += '</table></div>';
    return h;
  }

  /* ===== الشاشة ===== */
  var TAB_FEAT = { backup: 'نسخة احتياطية تلقائية', audit: 'سجل تدقيق (مين عدّل إيه وامتى)' };

  function locked(k) {
    var f = TAB_FEAT[k];
    if (!f) return false;
    try { return !!(window.QSub && window.QSub.has && !window.QSub.has(f)); } catch (e) { return false; }
  }

  function lockBox(f) {
    return '<div class="panel" style="padding:30px 20px;text-align:center">' +
      '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#B45309" stroke-width="1.8" stroke-linecap="round" style="margin-bottom:6px">' +
      '<rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.4" fill="#B45309" stroke="none"/></svg>' +
      '<div style="font-size:16.5px;font-weight:800;margin:4px 0 6px">«' + esc(f) + '» في الخطة الاحترافية</div>' +
      '<div style="font-size:13px;color:var(--text-2);max-width:430px;margin:0 auto 16px;line-height:1.9">خطتك الحالية مفيهاش الميزة دي. الترقية بتفتحها على طول، وبياناتك كلها بتفضل زي ما هي.</div>' +
      '<button class="btn primary" data-x="go-sub">شوف الباقات</button></div>';
  }

  var TABS = [
    { k: 'backup', t: 'نسخ احتياطي تلقائي' },
    { k: 'dues', t: 'إشعار مستحقات' },
    { k: 'labels', t: 'ملصقات باركود' },
    { k: 'low', t: 'مخزون قليل' },
    { k: 'acct', t: 'تصدير للمحاسب' },
    { k: 'audit', t: 'سجل التعديلات' }
  ];

  function body() {
    if (locked(TAB)) return lockBox(TAB_FEAT[TAB]);
    if (TAB === 'dues') return tabDues();
    if (TAB === 'labels') return tabLabels();
    if (TAB === 'low') return tabLow();
    if (TAB === 'acct') return tabAcct();
    if (TAB === 'audit') return tabAudit();
    return tabBackup();
  }

  function render() {
    var tabs = '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">' +
      TABS.map(function (t) {
        var on = t.k === TAB;
        var lk = locked(t.k) ? ' · احترافية' : '';
        return '<button class="btn' + (on ? ' primary' : '') + '" data-x="tab" data-k="' + t.k + '" style="font-size:12.5px;padding:7px 12px">' + t.t + lk + '</button>';
      }).join('') + '</div>';
    return '<div class="page-head"><div><h1>الإضافات</h1>' +
      '<div class="desc">ستة أدوات بتشتغل على بياناتك الحقيقية: نسخة احتياطية لوحدها، تذكير المستحقات، ملصقات، تنبيه مخزون، تصدير للمحاسب، وسجل تعديلات.</div></div></div>' +
      tabs + '<div id="xBody">' + body() + '</div>';
  }

  function rerender() {
    var b = document.getElementById('xBody');
    if (b) b.innerHTML = body();
    bind();
  }

  function bind() {
    var root = document.getElementById('view');
    if (!root || root.__xbound) { /* نعيد الربط دايمًا على العناصر الجديدة */ }
    var nodes = root.querySelectorAll('[data-x]');
    for (var i = 0; i < nodes.length; i++) {
      (function (n) {
        if (n.__xb) return;
        n.__xb = 1;
        n.addEventListener('click', function () { act(n.getAttribute('data-x'), n); });
      })(nodes[i]);
    }
    var sel = document.getElementById('acMonth');
    if (sel && !sel.__xb) { sel.__xb = 1; sel.addEventListener('change', function () { MONTH = sel.value; rerender(); }); }
  }

  function act(a, n) {
    /* بوابة الوهمي/التالف جوه المعالج: كل مسار بيطلع مستند مالي أو نص
       لطرف تالت (عميل مستحقات/محاسب/مورد/ملصق سعر على رف) بيعدي هنا الأول.
       bk-dl وau-dl بره القايمة عمدًا — التعليل عند exportBlockReason. */
    var GATED = {
      'du-copyall': 'نسخ رسالة تذكير المستحقات',
      'du-one': 'نسخ رسالة تذكير المستحقات',
      'du-dl': 'تنزيل قائمة المستحقات CSV',
      'lb-print': 'طباعة ملصقات الباركود',
      'lo-copy': 'نسخ أمر الشراء المقترح',
      'ac-csv': 'تصدير ملف المحاسب',
      'ac-print': 'طباعة ملخص المحاسب'
    };
    if (GATED[a]) {
      var blocked = exportBlockReason(GATED[a]);
      if (blocked) { toast(blocked); return; }
    }
    if (a === 'go-sub') { try { window.QShell.go('subscription'); } catch (e) {} return; }
    if (a === 'tab') { TAB = n.getAttribute('data-k'); var v = document.getElementById('view'); if (v) v.innerHTML = render(); bind(); return; }
    if (a === 'bk-now') { var s = takeBackup('يدوي'); toast(s ? 'اتحفظت نسخة (' + (s.bytes / 1024).toFixed(0) + ' كيلوبايت)' : 'مقدرتش أحفظ'); rerender(); return; }
    if (a === 'bk-dl') {
      var list = backups();
      if (!list.length) { toast('مفيش نسخة تنزّلها'); return; }
      download('qarar-backup-' + stamp(list[0].ts) + '.json', JSON.stringify(list[0].doc), 'application/json');
      return;
    }
    if (a === 'bk-restore') {
      var l2 = backups();
      if (!l2.length) { toast('مفيش نسخة ترجعلها'); return; }
      var go = function () {
        var ok = window.QStore.write(l2[0].doc);
        if (ok === false) { toast('الاسترجاع اترفض — راجع الاشتراك'); return; }
        toast('اترجع آخر نسخة من ' + dt(l2[0].ts));
        setTimeout(function () { location.reload(); }, 700);
      };
      if (window.QUI && window.QUI.modal) {
        window.QUI.modal({ title: 'استرجاع آخر نسخة', body: '<div style="font-size:13.5px;line-height:1.9">هيتم استبدال البيانات الحالية بالنسخة اللي اتحفظت في <b>' + dt(l2[0].ts) + '</b>. أي شغل بعد الوقت ده هيضيع.</div>', okText: 'استرجع', cancelText: 'إلغاء', onOk: go });
      } else if (window.confirm('استرجاع آخر نسخة؟')) go();
      return;
    }
    if (a === 'du-copyall') { copy(duesText()); toast('اتنسخت رسالة التذكير — الصقها في واتساب'); return; }
    if (a === 'du-one') {
      var idx = Number(n.getAttribute('data-i'));
      var c = duesList()[idx];
      if (!c) return;
      var shop = (D().profile && (D().profile.shop || D().profile.name)) || 'المحل';
      copy('مساء الخير ' + c.name + '، تذكير ودّي من ' + shop + ': عليك ' + money(c.due) + ' ج. لو حصل لبس في الأرقام ابعتلنا وهنراجعها معاك.');
      toast('اتنسخت رسالة ' + c.name);
      return;
    }
    if (a === 'du-dl') {
      var rows = [['العميل', 'الهاتف', 'المستحق', 'طلبات مفتوحة']];
      duesList().forEach(function (x) { rows.push([x.name, x.phone, x.due, x.orders]); });
      download('qarar-dues-' + stamp(nowISO()) + '.csv', '\ufeff' + rows.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'), 'text/csv');
      return;
    }
    if (a === 'lb-print') { window.print(); return; }
    if (a === 'lb-build') {
      var q = document.getElementById('lbQty');
      var qty = Math.max(1, Math.min(30, Number(q && q.value) || 6));
      var d = D(), items = (d.items || []).slice(0, 9), html = '';
      items.forEach(function (it, i) {
        var code = itemCode(it, i);
        for (var k = 0; k < qty; k++) {
          html += '<div class="lb" style="border:1px dashed #CBD5E1;border-radius:8px;padding:6px;text-align:center;break-inside:avoid">' +
            '<div style="font-size:11.5px;font-weight:800">' + esc(it.name || 'صنف') + '</div>' +
            '<div style="font-size:10px;color:#64748B">' + money(it.price || it.sell || 0) + ' ج</div>' +
            '<div style="display:flex;justify-content:center;overflow:hidden;margin-top:3px">' + barcodeSVG(code, 34) + '</div>' +
            '<div style="font-size:9.5px;letter-spacing:1.5px;direction:ltr">' + esc(code) + '</div></div>';
        }
      });
      var sheet = document.getElementById('lbSheet');
      if (sheet) sheet.innerHTML = html || '<div class="panel" style="padding:18px;grid-column:1/-1">مفيش أصناف.</div>';
      toast('اتولد ' + (items.length * qty) + ' ملصق');
      return;
    }
    if (a === 'lo-copy') { copy(poText()); toast('اتنسخ أمر الشراء'); return; }
    if (a === 'ac-csv') { var A = acct(MONTH || months()[0]); download('qarar-accountant-' + A.month + '.csv', acctCSV(A), 'text/csv'); toast('اتنزّل ملف المحاسب'); return; }
    if (a === 'ac-print') { window.print(); return; }
    if (a === 'au-dl') {
      var L = kv('extras.audit') || [];
      var rws = [['الوقت', 'النوع', 'التفاصيل', 'المستخدم']];
      L.forEach(function (e) { rws.push([e.ts, e.kind, e.detail, e.who || 'الجهاز']); });
      download('qarar-audit-' + stamp(nowISO()) + '.csv', '\ufeff' + rws.map(function (r) { return r.map(function (v) { var s = String(v == null ? '' : v); if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n'), 'text/csv');
      return;
    }
    if (a === 'au-clear') {
      /* مسح السجل صلاحية إعدادات، والمسح نفسه بيتسجل في سجل الأمان (origin) */
      if (window.QSec && window.QSec.can && !window.QSec.can('settings')) {
        toast('مسح السجل محتاج صلاحية الإعدادات — كلّم المالك', true);
        return;
      }
      var _n = (kv('extras.audit') || []).length;
      var clr = function () {
        saveAudit([]);
        try { if (window.QSec && window.QSec.audit) window.QSec.audit('مسح سجل التعديلات — ' + _n + ' سطر اتشالوا', { module: 'audit' }); } catch (e) {}
        toast('اتمسح السجل'); rerender();
      };
      if (window.QUI && window.QUI.modal) window.QUI.modal({ title: 'مسح السجل', body: '<div style="font-size:13.5px">هيتشال كل السجل الحالي. الحفظ الجديد هيتسجل عادي.</div>', okText: 'امسح', cancelText: 'إلغاء', onOk: clr });
      else if (window.confirm('مسح السجل؟')) clr();
      return;
    }
  }

  window.QExtras = { render: render, bind: bind, autoBackup: autoBackup, takeBackup: takeBackup, installAudit: installAudit, tab: function (k) { TAB = k || TAB; return TAB; }, barcode: barcodeSVG, c39ok: c39ok, exportBlockReason: exportBlockReason };

  function boot() {
    try {
      if (kv('extras.audit.v') !== 2) { saveAudit([]);
        try { localStorage.setItem('qarar2.kv.extras.audit.v', '2'); } catch (e) { kv('extras.audit.v', 2); } }
    } catch (e) {}
    installAudit();
    setTimeout(installAudit, 1200);
    autoBackup();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
