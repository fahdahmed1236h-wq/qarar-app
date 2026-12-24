/* QARAR 2 — تقرير الضريبة: كل رقم بيتحسب من الفواتير والإشعارات الدائنة المسجلة على الجهاز.
   مفيش أرقام مقدّرة ومفيش نسبة افتراضية: النسبة بتتقرا من كل سطر في الفاتورة زي ما اتسجل.
   الإقرار الرسمي مسؤولية المحاسب — الشاشة دي بتجمع اللي عندك وبتصدّره. */
(function () {
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  /* LRM حول العملة: في RTL السالب بيتقلب مكانه */
  function money(n) { var v = Math.round(n || 0); return '\u200E' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u200E ج'; }
  function today() { return window.QDay.iso(); }
  function monthKey(iso) { return String(iso || today()).slice(0, 7); }
  var MN = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function monthLabel(m) { var p = String(m).split('-'); return MN[(+p[1]) - 1] + ' ' + p[0]; }
  function monthRange(m) {
    var y = +String(m).slice(0, 4), mo = +String(m).slice(5, 7);
    return { from: m + '-01', to: window.QDay.iso(new Date(y, mo, 0)) };
  }
  function months(n) {
    var out = [], d = new Date();
    for (var i = 0; i < n; i++) {
      var dt = new Date(d.getFullYear(), d.getMonth() - i, 1);
      out.push(dt.getFullYear() + '-' + ('0' + (dt.getMonth() + 1)).slice(-2));
    }
    return out;
  }
  function dayOf(iso) { return String(iso || '').slice(0, 10); }

  /* بوابة تصدير/طباعة التقرير الضريبي (موجة 3): مستند مالي بيروح للمحاسب/
     مصلحة الضرائب، فبيانات وهمية/تجريبية أو تالفة = قفل فعلي جوه المعالج
     نفسه (النقر القسري أو إزالة disabled ما يتجاوزهوش، وصفر Blob/print).
     الإشارات: علم demo/corrupt على مستند QD (نفس ما QDataGate بيقراه) +
     أصناف موسومة demo بلا علم + QTestData.active() إن توفر + بذرة
     quickstart.demo احتياطيًا. مفيش قفل canJudge: دي سجلات فواتير فعلية
     مسجلة، مش توصية ولا حكم كفاية. ملحوظة حدّ: مخزن فواتير الكاشير نفسه
     ما بيعرّضش علم corrupt، فإشارة التلف المتاحة هنا هي علم مستند QD. */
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
    if (corrupt) return label + ' مقفول: بيانات المحل تالفة ومش مقروءة سليم — صلّح البيانات أو استرجع نسخة احتياطية الأول، عشان ما يطلعش تقرير ضريبي ناقص أو غلط للمحاسب.';
    if (demo) return label + ' مقفول: دي بيانات وهمية/تجريبية مش أرقام محلك الحقيقي — امسح التجريبي من الإعدادات ودخّل أرقامك الأول، عشان ما يطلعش تقرير ضريبي بأرقام وهمية للمحاسب.';
    return '';
  }
  function exportBlocked(what) {
    var r = exportBlockReason(what);
    if (!r) return false;
    if (window.QUI && window.QUI.toast) window.QUI.toast(r); else alert(r);
    return true;
  }

  function invoices() { try { return (window.QRetail && window.QRetail.invoices()) ? window.QRetail.invoices() : []; } catch (e) { return []; } }
  function notes() { try { return (window.QRetail && window.QRetail.creditNotes()) ? window.QRetail.creditNotes() : []; } catch (e) { return []; } }

  /* ===== الحساب: مستندات الفترة → مبيعات، مرتجعات، تفصيل بالنسبة ===== */
  function compute(from, to) {
    var inRange = function (iso) { var d = dayOf(iso); return d >= from && d <= to; };
    var invs = invoices().filter(function (x) { return inRange(x.at); });
    var cns = notes().filter(function (x) { return inRange(x.at); });

    var r = { from: from, to: to, invCount: invs.length, cnCount: cns.length,
      salesBase: 0, salesVat: 0, salesWht: 0, cnBase: 0, cnVat: 0, cnWht: 0,
      rates: {}, docs: [], missingRate: 0 };

    function bump(rate, k, base, vat) {
      var key = String(rate);
      var row = r.rates[key] || (r.rates[key] = { rate: num(rate), salesBase: 0, salesVat: 0, cnBase: 0, cnVat: 0, count: 0 });
      row[k + 'Base'] += base; row[k + 'Vat'] += vat; row.count++;
    }

    invs.forEach(function (inv) {
      var base = num(inv.gross), vat = num(inv.vat);
      r.salesBase += base; r.salesVat += vat; r.salesWht += num(inv.wht);
      (inv.lines || []).forEach(function (l) {
        var lb = num(l.unitNet) * num(l.qty), lv = lb * num(l.vatPct) / 100;
        bump(num(l.vatPct), 'sales', lb, lv);
        if (!num(l.vatPct)) r.missingRate++;
      });
      r.docs.push({ kind: 'فاتورة', no: inv.no || inv.id, at: inv.at, party: inv.client || '', base: base, vat: vat, wht: num(inv.wht), total: num(inv.total) });
    });
    cns.forEach(function (cn) {
      var base = num(cn.base), vat = num(cn.vat);
      r.cnBase += base; r.cnVat += vat; r.cnWht += num(cn.wht);
      (cn.lines || []).forEach(function (l) {
        var lb = num(l.base != null ? l.base : num(l.unitNet) * num(l.qty));
        var lv = num(l.vat != null ? l.vat : lb * num(l.vatPct) / 100);
        var rate = (l.base != null && num(l.base)) ? (lv / num(l.base) * 100) : num(l.vatPct);
        bump(Math.round(rate * 100) / 100, 'cn', lb, lv);
      });
      r.docs.push({ kind: 'إشعار دائن', no: cn.creditNote || cn.id, at: cn.at, party: cn.client || '', base: -base, vat: -vat, wht: -num(cn.wht), total: -num(cn.refundTotal) });
    });

    r.netBase = r.salesBase - r.cnBase;
    r.netVat = r.salesVat - r.cnVat;
    r.netWht = r.salesWht - r.cnWht;
    r.docs.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });
    return r;
  }

  /* الشهر المختار: لو محفوظ وصالح نستخدمه، وإلا الشهر الحالي. 'all' اختيار صريح مش رجوع للافتراضي */
  function selMonth(ms, cur) {
    var m = window.__taxMonth;
    if (m === 'all') return 'all';
    if (m && ms.indexOf(m) >= 0) return m;
    return cur;
  }
  function rangeOf(m) { return m === 'all' ? { from: '2000-01-01', to: '2999-12-31' } : monthRange(m); }

  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v));
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }

  function view() {
    var cur = monthKey(today()), ms = months(13);
    var m = selMonth(ms, cur);
    var range = rangeOf(m);
    var r = compute(range.from, range.to);
    var hasDocs = (r.invCount + r.cnCount) > 0;
    var shopTaxNo = '';
    try { shopTaxNo = String((window.QShop && window.QShop.get ? window.QShop.get() : {}).taxNo || '').trim(); } catch (e) { shopTaxNo = ''; }
    var vatOnDocs = Object.keys(r.rates).some(function (k) { return num(k) > 0 && (num(r.rates[k].salesVat) > 0 || num(r.rates[k].cnVat) > 0); });

    var opts = ms.map(function (x) { return '<option value="' + x + '"' + (x === m ? ' selected' : '') + '>' + esc(monthLabel(x)) + '</option>'; }).join('') +
      '<option value="all"' + (m === 'all' ? ' selected' : '') + '>كل الفترة</option>';

    var rateRows = Object.keys(r.rates).sort(function (a, b) { return num(a) - num(b); }).map(function (k) {
      var x = r.rates[k];
      return '<tr><td class="num">' + fmt(x.rate) + '٪</td>' +
        '<td class="num">' + money(x.salesBase) + '</td><td class="num">' + money(x.salesVat) + '</td>' +
        '<td class="num">' + money(x.cnBase) + '</td><td class="num">' + money(x.cnVat) + '</td>' +
        '<td class="num"><b>' + money(x.salesVat - x.cnVat) + '</b></td>' +
        '<td class="num">' + fmt(x.count) + '</td></tr>';
    }).join('');

    var docRows = r.docs.slice(0, 12).map(function (d) {
      return '<tr><td><span class="tag ' + (d.kind === 'فاتورة' ? 'ok' : 'bad') + '">' + esc(d.kind) + '</span></td>' +
        '<td class="mono">' + esc(d.no) + '</td>' +
        '<td style="white-space:nowrap">' + esc(window.QAr ? window.QAr.date(d.at) : dayOf(d.at)) + '</td>' +
        '<td>' + esc(d.party || '—') + '</td>' +
        '<td class="num">' + money(d.base) + '</td><td class="num">' + money(d.vat) + '</td>' +
        '<td class="num">' + money(d.total) + '</td></tr>';
    }).join('');

    return '<div class="page-head no-print"><div><h1>تقرير الضريبة</h1>' +
      '<div class="desc">ضريبة القيمة المضافة وخصم المنبع من فواتيرك وإشعاراتك المرتجعة. كل رقم هنا مجموع من مستند اتسجل فعلاً على الجهاز — مفيش تقديرات ولا نسب مفترضة.</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center"><span class="chip gold">' + esc(m === 'all' ? 'كل الفترة' : monthLabel(m)) + '</span></div></div>' +

      (vatOnDocs && !shopTaxNo
        ? '<div class="panel no-print" style="padding:14px;margin-bottom:12px;border-color:rgba(180,83,9,.35)"><b>فيه فواتير بضريبة، والمحل مالوش رقم ضريبي متسجل</b>' +
          '<div style="font-size:12.5px;color:var(--text-2);margin-top:4px;line-height:1.7">الفاتورة اللي فيها ضريبة لازم يكون عليها رقم تسجيل المحل في الضريبة. الرقم ده مش بيأثر على أي حساب — بس من غيره الفاتورة مش نظامية.</div>' +
          '<button class="btn sm" id="taxGoShop" style="margin-top:8px">سجّل الرقم الضريبي</button></div>'
        : '') +
      '<div class="panel no-print" style="margin-bottom:14px"><div style="display:flex;gap:10px;align-items:center;padding:11px 16px;flex-wrap:wrap">' +
      '<span style="font-size:12.5px;font-weight:700;color:var(--text-2)">الفترة</span>' +
      '<select class="input" id="taxMonth" style="min-width:158px;max-width:190px;height:38px">' + opts + '</select>' +
      '<span class="spacer" style="flex:1"></span>' +
      '<button class="btn" id="taxCsv">تصدير ملف</button>' +
      '<button class="btn" id="taxPrint">طباعة</button></div></div>' +

      '<div class="print-only" style="padding:8px 0 10px;font-size:13px;color:#333">' +
      (function () {
        var sh = {};
        try { sh = (window.QShop && window.QShop.get) ? window.QShop.get() : {}; } catch (e) { sh = {}; }
        var l1 = (sh.name ? esc(sh.name) + ' — ' : '') + 'تقرير الضريبة — ' + esc(m === 'all' ? 'كل الفترة' : monthLabel(m));
        var l2 = (sh.taxNo ? 'الرقم الضريبي: ' + esc(sh.taxNo) + ' · ' : '') + (sh.phone ? 'ت: ' + esc(sh.phone) + ' · ' : '') + (sh.address ? esc(sh.address) : '');
        return '<b>' + l1 + '</b>' + (l2 ? '<div style="font-size:11.5px">' + l2 + '</div>' : '');
      })() +
      '<div style="font-size:11.5px">اتطبع من «قرار» بتاريخ ' + esc(window.QAr ? window.QAr.date(today()) : today()) +
      ' — الأرقام من الفواتير والإشعارات المسجلة، مش تقديرات.</div></div>' +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('صافي الضريبة المستحقة', money(r.netVat), m === 'all' ? 'كل الفترة' : monthLabel(m), 'gold') +
      kpi('ضريبة المخرجات', money(r.salesVat), fmt(r.invCount) + ' فاتورة', 'blue') +
      kpi('ضريبة المرتجعات', money(r.cnVat), fmt(r.cnCount) + ' إشعار دائن', 'red') +
      kpi('صافي المبيعات قبل الضريبة', money(r.netBase), 'بعد خصم المرتجعات', 'green') +
      '</div>' +

      (r.invCount > 0 && !Object.keys(r.rates).some(function (k) { return num(k) > 0; })
        ? '<div class="panel" style="margin-top:16px"><div class="qm-note" style="margin:0">كل فواتير الفترة دي متسجلة بنسبة 0% — يعني الضريبة مش بتتسجل وقت البيع. ' +
          'الشاشة دي بتحسب اللي اتسجل فعلاً، ومش بتفترض نسبة من عندها. لو محلك مسجل في الضريبة، لازم النسبة تتسجل مع كل فاتورة.</div></div>'
        : '') +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>التفصيل بالنسبة</h2><div class="spacer"></div><span class="chip">' +
      (Object.keys(r.rates).length ? fmt(Object.keys(r.rates).length) + ' نسبة' : 'مفيش نسب') + '</span></div>' +
      (hasDocs && Object.keys(r.rates).length
        ? '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr>' +
          '<th style="width:9%">النسبة</th><th style="width:17%">مبيعات قبل الضريبة</th><th style="width:14%">ضريبة المبيعات</th>' +
          '<th style="width:16%">مرتجع قبل الضريبة</th><th style="width:14%">ضريبة المرتجع</th><th style="width:15%">صافي الضريبة</th><th style="width:9%">سطور</th>' +
          '</tr></thead><tbody>' + rateRows + '</tbody></table></div>'
        : '<div style="padding:26px 18px;text-align:center;color:var(--text-2);font-size:13px">مفيش فواتير أو مرتجعات في الفترة دي. سجّل بيع من الكاشير أو رجّع صنف، والأرقام هتظهر هنا على طول.</div>') +
      '<div style="padding:12px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2);line-height:1.9">' +
      'خصم المنبع المسجل في نفس الفترة: <b>' + money(r.netWht) + '</b> — ده مش جزء من ضريبة القيمة المضافة وبيتحسب لوحده في الإقرار.' +
      (r.missingRate ? ' <span class="tag gold">' + fmt(r.missingRate) + ' سطر بنسبة 0٪</span>' : '') +
      '</div></div>' +

      (r.docs.length
        ? '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>المستندات</h2><div class="spacer"></div><span class="chip">' +
          (r.docs.length > 12 ? 'آخر 12 من ' + fmt(r.docs.length) : fmt(r.docs.length)) + '</span></div>' +
          '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr>' +
          '<th style="width:11%">النوع</th><th style="width:13%">الرقم</th><th style="width:15%">التاريخ</th><th style="width:20%">العميل</th>' +
          '<th style="width:14%">قبل الضريبة</th><th style="width:13%">الضريبة</th><th style="width:14%">الإجمالي</th>' +
          '</tr></thead><tbody>' + docRows + '</tbody></table></div></div>'
        : '') +

      '<div class="panel no-print" style="margin-top:14px"><div class="panel-head"><h2>اللي الشاشة دي مش بتعمله</h2></div>' +
      '<div style="padding:14px 18px;font-size:12.5px;color:var(--text-2);line-height:2">' +
      '· مش بترسل إقرار لمصلحة الضرائب — بتجهّز الأرقام والملف اللي توديه للمحاسب.<br>' +
      '· مش بتفترض نسبة ضريبة: النسبة اللي بتظهر هي اللي اتسجلت على كل سطر وقت البيع.<br>' +
      '· ضريبة المشتريات (اللي دفعتها للموردين) مش محسوبة هنا — دفتر الموردين بيسجل صافي التوريد، والخصم بيتم في الإقرار نفسه.</div></div>';
  }

  function csvText(r) {
    var head = ['النوع', 'الرقم', 'التاريخ', 'العميل', 'قبل الضريبة', 'الضريبة', 'خصم منبع', 'الإجمالي'];
    var lines = [head.join(',')];
    r.docs.forEach(function (d) {
      var cell = function (v) { var s = String(v == null ? '' : v).replace(/,/g, ' '); if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; return s; };
      lines.push([cell(d.kind), cell(d.no), dayOf(d.at), cell(d.party || ''),
        Math.round(d.base * 100) / 100, Math.round(d.vat * 100) / 100, Math.round(d.wht * 100) / 100, Math.round(d.total * 100) / 100].join(','));
    });
    lines.push('');
    lines.push(['الإجمالي', '', '', '', Math.round(r.netBase * 100) / 100, Math.round(r.netVat * 100) / 100, Math.round(r.netWht * 100) / 100, ''].join(','));
    return '\ufeff' + lines.join('\r\n');
  }

  function bind() {
    var gs = document.getElementById('taxGoShop');
    if (gs) gs.onclick = function () {
      try { if (window.QPanels && window.QPanels.open) { window.QPanels.open('shop'); return; } } catch (e) {}
      try { window.QShell.go('settings'); } catch (e2) {}
    };
    var sel = document.getElementById('taxMonth');
    if (sel) sel.onchange = function () { window.__taxMonth = this.value; window.__qarar2.go('tax'); };
    var c = document.getElementById('taxCsv');
    if (c) c.onclick = function () {
      if (exportBlocked('تصدير ملف الضريبة')) return;
      var m = selMonth(months(13), monthKey(today()));
      var range = rangeOf(m);
      var r = compute(range.from, range.to);
      if (!r.docs.length) { if (window.QUI && window.QUI.toast) window.QUI.toast('مفيش مستندات في الفترة دي'); return; }
      try {
        var b = new Blob([csvText(r)], { type: 'text/csv;charset=utf-8' });
        var u = URL.createObjectURL(b), a = document.createElement('a');
        a.href = u; a.download = 'qarar-tax-' + (m === 'all' ? 'all' : m) + '.csv';
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
        if (window.QUI && window.QUI.toast) window.QUI.toast('اتصدّر ' + fmt(r.docs.length) + ' مستند');
      } catch (e) { alert('التصدير مش متاح في المتصفح ده.'); }
    };
    var p = document.getElementById('taxPrint');
    if (p) p.onclick = function () {
      if (exportBlocked('طباعة تقرير الضريبة')) return;
      var v = document.getElementById('view');
      if (window.QUI && window.QUI.print) window.QUI.print(v);
      else window.print();
    };
  }

  window.QTax = { render: view, bind: bind, compute: compute, csv: csvText, exportBlockReason: exportBlockReason };
})();
