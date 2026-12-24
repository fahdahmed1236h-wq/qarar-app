/* QARAR 2 — «بياناتي»: اسم المحل والفرع، الأصناف بتكلفتها وسعرها، المصاريف الثابتة، ومهل الموردين. */
(function () {
  var KEY = 'profile', EXP = 'fixedExpenses';
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function profile() { var p = null; try { p = window.QStore.kv(KEY); } catch (e) {} return p || { name: '', activity: '', city: '', phone: '', branch: '' }; }
  function saveProfile(p) { try { window.QStore.setKv(KEY, p); } catch (e) {} }
  function expenses() { var p = null; try { p = window.QStore.kv(EXP); } catch (e) {} return p || []; }
  function saveExpenses(x) { try { window.QStore.setKv(EXP, x); } catch (e) {} }
  var OKEY = 'opening';
  /* الأرصدة الافتتاحية: نقدية + مديونية موردين + أرصدة عملاء، بتاريخ بداية الدفاتر،
     ومابتتحسبش أي أرقام قبل ما صاحب المحل يأكد إنها صح. */
  function opening() {
    var o = null; try { o = window.QStore.kv(OKEY); } catch (e) {}
    o = o || {};
    o.startDate = o.startDate || null;
    o.drawer = num(o.drawer != null ? o.drawer : o.cash); o.bank = num(o.bank);
    o.suppliers = o.suppliers || {}; o.customers = o.customers || [];
    o.custAdv = o.custAdv || []; o.supAdv = o.supAdv || []; o.stock = o.stock || [];
    o.otherAssets = (o.otherAssets || []).map(normItem); o.otherLiab = (o.otherLiab || []).map(normItem); o.stockAdj = o.stockAdj || [];
    o.adjust = o.adjust || [];
    o.confirmed = !!o.confirmed; o.confirmedAt = o.confirmedAt || null;
    return o;
  }
  /* بند في سطر عام: بيان + مبلغ + تاريخ + نوع + طرف + استحقاق + حالة. الحقول اللي بتضيع لو ماتسجلتش */
  var ITEM_KINDS = ['أصل ثابت', 'قرض', 'إيجار مقدم', 'شيك', 'مستحق', 'أخرى'];
  var ITEM_STATES = ['قائم', 'اتسدد', 'اتباع', 'انتهى'];
  /* تسمية تاريخ الاستحقاق بتتغير بالنوع — الشيك له صرف، القرض له قسط جاي، الإيجار له انتهاء */
  var DUE_LABEL = { 'شيك': 'تاريخ الصرف', 'قرض': 'القسط الجاي', 'إيجار مقدم': 'تاريخ الانتهاء', 'أصل ثابت': '—', 'مستحق': 'تاريخ الاستحقاق', 'أخرى': 'تاريخ الاستحقاق' };
  function normItem(x) {
    return { id: x.id || ('OI-' + String(Date.now()).slice(-6)), name: x.name || '',
      amount: num(x.amount),            // المبلغ الافتتاحي — ثابت، مش بيتعدل بالتسويات
      date: x.date || null, kind: ITEM_KINDS.indexOf(x.kind) > -1 ? x.kind : 'أخرى',
      party: x.party || '', partyId: x.partyId || '',
      ref: x.ref || '', ident: x.ident || '',
      startDate: x.startDate || x.date || null, due: x.due || null, nextDueAmt: num(x.nextDueAmt),
      state: ITEM_STATES.indexOf(x.state) > -1 ? x.state : 'قائم',
      moves: x.moves || [], stateLog: x.stateLog || [] };
  }
  /* الرصيد الحالي = المبلغ الافتتاحي + التسويات والحركات */
  function itemBalance(x) { return num(x.amount) + (x.moves || []).reduce(function (a, m) { return a + num(m.delta); }, 0); }
  /* الرصيد بيتقفل بعد أول حركة فعلية: التصحيح بعد كده قيد تسوية بتاريخه وسببه، مش تعديل في الأصل */
  function hasMovements() {
    try {
      var cb = window.QCashbox ? window.QCashbox.load() : { moves: [] };
      var real = (cb.moves || []).filter(function (m) { return String(m.tag || '').indexOf('opening-') !== 0; });
      if (real.length) return true;
      var d = window.QD.load();
      if ((d.orders || []).length) return true;
    } catch (e) {}
    return false;
  }
  function openingLocked() { var o = opening(); return !!(o.confirmed && hasMovements()); }
  /* معادلة رأس المال: اللي عندك − اللي عليك */
  function capitalParts(o) {
    var items = (window.QD.load().items) || [];
    var stockVal = o.confirmed && o.stock.length
      ? o.stock.reduce(function (a, x) { return a + num(x.qty) * num(x.cost); }, 0)
      : items.reduce(function (a, i) { return a + num(i.stock) * num(i.cost); }, 0);
    var supDebt = Object.keys(o.suppliers || {}).reduce(function (a, k) { return a + num(o.suppliers[k]); }, 0);
    var cusOwe = (o.customers || []).reduce(function (a, c) { return a + num(c.amount); }, 0);
    var custAdv = (o.custAdv || []).reduce(function (a, c) { return a + num(c.amount); }, 0);
    var supAdv = (o.supAdv || []).reduce(function (a, c) { return a + num(c.amount); }, 0);
    /* البنود اللي حالتها «قائم» بس هي اللي بتدخل المعادلة — المسدد/المباع مابقاش أصل ولا التزام */
    var otherA = (o.otherAssets || []).filter(function (x) { return x.state === 'قائم'; }).reduce(function (a, x) { return a + itemBalance(x); }, 0);
    var otherL = (o.otherLiab || []).filter(function (x) { return x.state === 'قائم'; }).reduce(function (a, x) { return a + itemBalance(x); }, 0);
    var adj = (o.adjust || []).reduce(function (a, x) { return a + num(x.delta); }, 0);
    var assets = num(o.drawer) + num(o.bank) + stockVal + cusOwe + supAdv + otherA + adj;
    var liab = supDebt + custAdv + otherL;
    return { drawer: num(o.drawer), bank: num(o.bank), stockVal: stockVal, cusOwe: cusOwe, supAdv: supAdv,
      otherA: otherA, otherL: otherL, adj: adj, supDebt: supDebt, custAdv: custAdv, assets: assets, liab: liab, capital: assets - liab };
  }
  function saveOpening(o) { try { return window.QStore.setKv(OKEY, o) !== false; } catch (e) { return false; } }
  function openingReady() { var o = opening(); return !!(o.confirmed && o.startDate); }

  /* يقرأ اللي مكتوب في الخانات دلوقتي ويدمجه في المخزَّن — عشان أي إعادة رسم ماتضيعش أرقام */
  function collectOpening() {
    var o = opening();
    var sd = window.QUI && window.QUI.dateValue ? window.QUI.dateValue('opStart') : null;
    if (sd) o.startDate = sd;
    if ($('opDrawer')) o.drawer = num($('opDrawer').value);
    if ($('opBank')) o.bank = num($('opBank').value);
    document.querySelectorAll('[data-opsup]').forEach(function (el) { o.suppliers[el.getAttribute('data-opsup')] = num(el.value); });
    return o;
  }

  function D() { return window.QD.load(); }
  function saveD(d) { window.QD.save(d); }

  function kpi(t, v, d, tone) {
    var isText = /[\u0600-\u06FF]/.test(String(v));
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(t) + '</span></div><div class="v' + (isText ? '' : ' num') + '">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }

  /* جدول بنود للسطر العام: بند ← سطر ← رأس مال. التسوية بتبقى على البند نفسه */
  function itemTable(title, arr, key, locked, ph, sup) {
    var rows = (arr || []).map(function (x) {
      var moves = (x.moves || []).reduce(function (a, m) { return a + num(m.delta); }, 0);
      var bal = itemBalance(x);
      var partySel = '<select class="input" data-' + key + '="' + esc(x.id) + '" data-f="partyId"' + (locked ? ' disabled' : '') + '>' +
        '<option value="">— حر —</option>' +
        (sup || []).map(function (sp) { return '<option value="' + esc(sp.id) + '"' + (x.partyId === sp.id ? ' selected' : '') + '>' + esc(sp.name) + '</option>'; }).join('') + '</select>';
      return '<tr><td><input class="input" data-' + key + '="' + esc(x.id) + '" data-f="name" value="' + esc(x.name) + '"' + (locked ? ' disabled' : '') + '>' +
        '<div style="font-size:10.5px;color:var(--text-3);margin-top:3px">مرجع: ' + esc(x.ref || '—') + ' · معرّف: ' + esc(x.ident || '—') + '</div></td>' +
        '<td style="width:120px" class="num" data-l="مبلغ افتتاحي">' + money(x.amount) + '</td>' +
        '<td style="width:110px" class="num" data-l="تسويات وحركات">' + (moves ? money(moves) : '—') + '</td>' +
        '<td style="width:120px" class="num" data-l="الرصيد الحالي"><b>' + money(bal) + '</b></td>' +
        '<td style="width:120px" data-l="النوع"><select class="input" data-' + key + '="' + esc(x.id) + '" data-f="kind"' + (locked ? ' disabled' : '') + '>' + ITEM_KINDS.map(function (k) { return '<option' + (x.kind === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select></td>' +
        '<td style="width:150px" data-l="الطرف">' + partySel + '<input class="input" data-' + key + '="' + esc(x.id) + '" data-f="party" value="' + esc(x.party) + '" placeholder="اسم حر"' + (locked ? ' disabled' : '') + ' style="margin-top:4px;min-width:120px"></td>' +
        '<td style="width:160px" data-l="الاستحقاق"><div style="font-size:10px;color:var(--text-3)">' + esc(DUE_LABEL[x.kind] || 'الاستحقاق') + '</div>' +
        '<input class="input" data-' + key + '="' + esc(x.id) + '" data-f="due" value="' + esc(x.due ? window.QAr.date(new Date(x.due)) : '') + '" placeholder="17 ديسمبر 2026"' + (locked ? ' disabled' : '') + ' style="min-width:130px"></td>' +
        '<td style="width:110px" data-l="الحالة"><select class="input" data-' + key + '="' + esc(x.id) + '" data-f="state"' + (locked ? ' disabled' : '') + '>' + ITEM_STATES.map(function (k) { return '<option' + (x.state === k ? ' selected' : '') + '>' + k + '</option>'; }).join('') + '</select>' +
        '<div style="font-size:10px;color:var(--text-3);margin-top:3px">' + (x.stateLog && x.stateLog.length ? 'آخر تغيير: ' + esc(window.QAr.date(new Date(x.stateLog[x.stateLog.length - 1].at))) : '') + '</div></td>' +
        '<td style="width:1%" data-l="">' + (locked ? '<button class="btn sm ghost" data-' + key + 'settle="' + esc(x.id) + '">تسوية</button>' : '<button class="btn sm ghost" data-del' + key + '="' + esc(x.id) + '">حذف</button>') + '</td></tr>';
    }).join('') || '<tr><td colspan="9" style="padding:14px;color:var(--text-2)">مفيش بنود في «' + title + '» لسه.</td></tr>';
    return '<div><div class="fl" style="margin-bottom:6px">' + title + '</div>' +
      '<div class="tbl-wrap" style="max-height:none;overflow-x:auto"><table class="q-numrtl qcards tbl-wide"><thead><tr>' +
      '<th>البيان والمرجع</th><th>مبلغ افتتاحي</th><th>تسويات وحركات</th><th>الرصيد الحالي</th><th>النوع</th><th>الطرف</th><th>الاستحقاق</th><th>الحالة</th><th></th>' +
      '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
      (locked ? '' : '<div style="display:flex;gap:8px;align-items:end;margin-top:8px;flex-wrap:wrap">' +
        '<label style="flex:1;min-width:130px"><div class="fl">البيان</div><input class="input" id="' + key + 'Name" placeholder="' + ph + '"></label>' +
        '<label style="width:100px"><div class="fl">المبلغ</div><input class="input num" id="' + key + 'Amt" inputmode="decimal"></label>' +
        '<label style="width:110px"><div class="fl">النوع</div><select class="input" id="' + key + 'Kind">' + ITEM_KINDS.map(function (k) { return '<option>' + k + '</option>'; }).join('') + '</select></label>' +
        '<label style="width:110px"><div class="fl">الطرف</div><input class="input" id="' + key + 'Party" placeholder="البنك/المؤجر"></label>' +
        '<label style="width:110px"><div class="fl">مرجع</div><input class="input" id="' + key + 'Ref" placeholder="رقم عقد/شيك"></label>' +
        '<label style="width:110px"><div class="fl">معرّف</div><input class="input" id="' + key + 'Ident" placeholder="نمرة/سيريال"></label>' +
        '<label style="width:130px"><div class="fl">الاستحقاق</div><input class="input" id="' + key + 'Due" placeholder="17 ديسمبر 2026"></label>' +
        '<button class="btn" id="' + key + 'Add">ضيف</button></div>') + '</div>';
  }

  function openingPanel(sup, sens) {
    var o = opening(), locked = openingLocked(), K = capitalParts(o);
    function listRows(arr, key, amtKey) {
      return (arr || []).map(function (c) {
        return '<tr><td><input class="input" data-' + key + '="' + esc(c.id) + '" data-f="name" value="' + esc(c.name) + '"' + (locked ? ' disabled' : '') + '></td>' +
          '<td style="width:40%"><input class="input num" data-' + key + '="' + esc(c.id) + '" data-f="amount" value="' + num(c.amount) + '" inputmode="decimal"' + (locked ? ' disabled' : '') + '></td>' +
          '<td style="width:1%">' + (locked ? '' : '<button class="btn sm ghost" data-del' + key + '="' + esc(c.id) + '">حذف</button>') + '</td></tr>';
      }).join('');
    }
    var supRows = sup.map(function (s) {
      return '<tr><td>' + esc(s.name) + '</td><td style="width:40%"><input class="input num" data-opsup="' + esc(s.id) + '" value="' + num(o.suppliers[s.id]) + '" inputmode="decimal" placeholder="0"' + (locked ? ' disabled' : '') + '></td></tr>';
    }).join('') || '<tr><td colspan="2" style="padding:14px;color:var(--text-2)">مفيش موردين — ضيفهم من دفتر الموردين الأول.</td></tr>';
    var cusRows = (o.customers || []).map(function (c) {
      return '<tr><td><input class="input" data-opcus="' + esc(c.id) + '" data-f="name" value="' + esc(c.name) + '"' + (locked ? ' disabled' : '') + '></td>' +
        '<td style="width:40%"><input class="input num" data-opcus="' + esc(c.id) + '" data-f="amount" value="' + num(c.amount) + '" inputmode="decimal"' + (locked ? ' disabled' : '') + '></td>' +
        '<td style="width:1%">' + (locked ? '' : '<button class="btn sm ghost" data-delopcus="' + esc(c.id) + '">حذف</button>') + '</td></tr>';
    }).join('') || '<tr><td colspan="3" style="padding:14px;color:var(--text-2)">مفيش أرصدة عملاء مسجلة.</td></tr>';
    var warn = '';
    if (K.capital < 0) warn = '<div style="padding:10px 14px;color:var(--danger-text);font-size:12px">رأس المال الافتتاحي طالع بالسالب (' + money(K.capital) + ') — يعني فيه التزامات أكتر من الأصول. راجع الأرصدة قبل التأكيد.</div>';
    else if (K.assets === 0 && K.liab === 0) warn = '<div style="padding:10px 14px;color:var(--warning-text);font-size:12px">مفيش أي رصيد مسجل لسه — الأرصدة كلها صفر.</div>';

    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>الأرصدة الافتتاحية</h2><div class="spacer"></div>' +
      (locked ? '<span class="tag ok">مقفولة بعد أول حركة</span>' : (o.confirmed ? '<span class="tag ok">مؤكدة ' + esc(o.confirmedAt ? window.QAr.date(new Date(o.confirmedAt)) : '') + '</span>' : '<span class="tag warn">لسه ماتأكدتش</span>')) + '</div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1fr 1fr 1fr 1fr;gap:12px;align-items:end">' +
      '<label><div class="fl">تاريخ بداية الدفاتر</div>' + (window.QUI ? window.QUI.dateField('opStart', { value: o.startDate ? window.QAr.date(new Date(o.startDate)) : '' }) : '<input class="input" id="opStart">') + '</label>' +
      '<label><div class="fl">نقدية الدرج</div><input class="input num" id="opDrawer" value="' + num(o.drawer) + '" inputmode="decimal"' + (locked ? ' disabled' : '') + '></label>' +
      '<label><div class="fl">رصيد البنك</div><input class="input num" id="opBank" value="' + num(o.bank) + '" inputmode="decimal"' + (locked ? ' disabled' : '') + '></label>' +
      '<div><div class="fl">رأس المال يوم البداية</div><div style="font-size:16px;font-weight:700;color:' + (K.capital < 0 ? 'var(--danger-text)' : 'var(--success-text)') + '">' + (sens ? '•••' : money(K.capital)) + '</div></div></div>' +
      warn +
      '<div style="padding:0 14px 14px;display:grid;grid-template-columns:1fr;gap:16px">' +
      '<div><div class="fl" style="margin-bottom:6px">مديونية كل مورد عند البداية</div><table class="q-numrtl"><thead><tr><th>المورد</th><th>عليك له</th></tr></thead><tbody>' + supRows + '</tbody></table></div>' +
      '<div><div class="fl" style="margin-bottom:6px">أرصدة العملاء (ليهم عندك)</div><table class="q-numrtl"><thead><tr><th>العميل</th><th>عليه</th><th></th></tr></thead><tbody>' + cusRows + '</tbody></table>' +
      (locked ? '' : '<div style="display:flex;gap:8px;align-items:end;margin-top:8px"><label style="flex:1"><div class="fl">عميل</div><input class="input" id="opCusName" placeholder="اسم العميل"></label><label style="width:120px"><div class="fl">عليه</div><input class="input num" id="opCusAmt" inputmode="decimal"></label><button class="btn" id="opCusAdd">ضيف</button></div>') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start">' +
      '<div><div class="fl" style="margin-bottom:6px">مقدمات العملاء (فلوس عندك — التزام)</div><table class="q-numrtl"><thead><tr><th>العميل</th><th>المبلغ</th><th></th></tr></thead><tbody>' + (listRows(o.custAdv, 'opca') || '<tr><td colspan="3" style="padding:14px;color:var(--text-2)">مفيش مقدمات عملاء.</td></tr>') + '</tbody></table>' +
      (locked ? '' : '<div style="display:flex;gap:8px;align-items:end;margin-top:8px"><label style="flex:1"><div class="fl">عميل</div><input class="input" id="opCaName" placeholder="اسم العميل"></label><label style="width:110px"><div class="fl">المبلغ</div><input class="input num" id="opCaAmt" inputmode="decimal"></label><button class="btn" id="opCaAdd">ضيف</button></div>') + '</div>' +
      '<div><div class="fl" style="margin-bottom:6px">مقدمات للموردين (أصل ليك)</div><table class="q-numrtl"><thead><tr><th>المورد</th><th>المبلغ</th><th></th></tr></thead><tbody>' + (listRows(o.supAdv, 'opsa') || '<tr><td colspan="3" style="padding:14px;color:var(--text-2)">مفيش مقدمات موردين.</td></tr>') + '</tbody></table>' +
      (locked ? '' : '<div style="display:flex;gap:8px;align-items:end;margin-top:8px"><label style="flex:1"><div class="fl">مورد</div><input class="input" id="opSaName" placeholder="اسم المورد"></label><label style="width:110px"><div class="fl">المبلغ</div><input class="input num" id="opSaAmt" inputmode="decimal"></label><button class="btn" id="opSaAdd">ضيف</button></div>') + '</div></div>' +
      '<div style="display:grid;grid-template-columns:1fr;gap:16px;align-items:start">' +
      itemTable('أصول أخرى', o.otherAssets, 'opoa', locked, 'عربية نقل / ماكينة / تجهيزات', sup) +
      itemTable('التزامات أخرى', o.otherLiab, 'opol', locked, 'قرض تجهيزات / إيجار مقدم / شيك', sup) + '</div>' +
      (o.stockAdj.length ? '<div><div class="fl" style="margin-bottom:6px">تعديلات جرد بعد الرصيد الافتتاحي (مسجلة بالأثر — مش بتغيّر رأس المال يوم البداية)</div><table class="q-numrtl"><thead><tr><th>التاريخ</th><th>الصنف</th><th>من</th><th>إلى</th><th>الفرق بالقيمة</th></tr></thead><tbody>' +
        o.stockAdj.slice(-10).reverse().map(function (x) { return '<tr><td style="white-space:nowrap">' + esc(window.QAr.date(new Date(x.at))) + '</td><td>' + esc(x.name) + '</td><td class="num">' + fmt(x.from) + '</td><td class="num">' + fmt(x.to) + '</td><td class="num">' + money((num(x.to) - num(x.from)) * num(x.cost)) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      '<div style="font-size:11.5px;color:var(--text-2);line-height:2;border-top:1px solid var(--border);padding-top:10px">' +
      'المعادلة: (الدرج ' + money(K.drawer) + ' + البنك ' + money(K.bank) + ' + مخزون بالتكلفة ' + money(K.stockVal) + ' + ليك عند عملاء ' + money(K.cusOwe) + ' + مقدمات موردين ' + money(K.supAdv) + ' + أصول أخرى ' + money(K.otherA) + ') − (موردين ' + money(K.supDebt) + ' + مقدمات عملاء ' + money(K.custAdv) + ' + التزامات أخرى ' + money(K.otherL) + ') = <b style="color:var(--text)">رأس المال ' + money(K.capital) + '</b>' +
      (K.adj ? ' · تسويات ' + money(K.adj) : '') + '</div>' +
      '<div><div class="fl" style="margin-bottom:6px">المخزون الافتتاحي</div><div style="font-size:11.5px;color:var(--text-2);line-height:1.9">' +
      (o.confirmed && o.stock.length
        ? 'مختوم بتاريخ ' + esc(window.QAr.date(new Date(o.startDate))) + ': ' + fmt(o.stock.length) + ' صنف بقيمة ' + money(K.stockVal) + ' بكمية × تكلفة (مش سعر بيع). الرصيد الافتتاحي مقفول، وأي تعديل كمية بعد كده بيتسجل في «تعديلات الجرد» بأثره بالقيمة، ومش بيرجع يغيّر رأس المال يوم البداية.'
        : 'المخزون هيتختم برصيده وتكلفته يوم تأكيد الأرصدة، والقيمة دي هي اللي بتدخل معادلة رأس المال.') + '</div></div>' +
      (o.adjust.length ? '<div><div class="fl" style="margin-bottom:6px">قيود تسوية بعد القفل</div><table class="q-numrtl"><thead><tr><th>التاريخ</th><th>السبب</th><th>الفرق</th></tr></thead><tbody>' +
        o.adjust.map(function (x) { return '<tr><td style="white-space:nowrap">' + esc(window.QAr.date(new Date(x.at))) + '</td><td>' + esc(x.reason) + '</td><td class="num">' + money(x.delta) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
      '</div>' +
      '<div style="padding:12px 14px;border-top:1px solid var(--border);display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      (locked
        ? '<button class="btn primary" id="opAdjust">قيد تسوية على الرصيد الافتتاحي</button><span style="font-size:11.5px;color:var(--text-2)">الرصيد مقفول بعد أول حركة — التصحيح بيبقى قيد بتاريخه وسببه وبيظهر في السجل.</span>'
        : '<button class="btn primary" id="opSave">احفظ الأرصدة</button><button class="btn" id="opConfirm">' + (o.confirmed ? 'إعادة التأكيد' : 'أكدت إن الأرصدة صح') + '</button><div id="opMsg" class="qdate-hint"></div>') +
      '</div>' +
      '<div style="padding:0 14px 14px;font-size:11.5px;color:var(--text-2)">مفيش صنف جديد ولا حركة بتتحسب قبل تأكيد الأرصدة. النقدية بتتسجل كحركة افتتاحية في كشف الخزنة بتاريخ البداية (الدرج والبنك حسابين منفصلين).</div></div>';
  }

  /* تقرير ترحيل الصور: النسخة التلقائية + اللي اترحل واللي فشل والحجم قبل وبعد */
  function mediaPanel() {
    if (!window.QMedia) return '';
    var r = window.QMedia.lastReport ? window.QMedia.lastReport() : null;
    var body = r
      ? '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:12px">' +
        '<div><div class="fl">صور اترحلت</div><div style="font-size:16px;font-weight:700;color:var(--success-text)">' + fmt(r.moved || 0) + '</div></div>' +
        '<div><div class="fl">فشلت</div><div style="font-size:16px;font-weight:700;color:' + ((r.failed || 0) ? 'var(--danger-text)' : 'var(--text-2)') + '">' + fmt(r.failed || 0) + '</div></div>' +
        '<div><div class="fl">حجم المخزن قبل / بعد</div><div style="font-size:13px">' + fmt(r.bytesBefore || 0) + ' → ' + fmt(r.bytesAfter || 0) + ' بايت</div></div>' +
        '<div><div class="fl">النسخة التلقائية قبل الترحيل</div><div style="font-size:12.5px">' + (r.backup && r.backup.ok ? 'اتاخدت ' + fmt(r.backup.bytes || 0) + ' بايت' : (r.backup ? 'فشلت: ' + esc(r.backup.msg || '') : '—')) + '</div></div></div>' +
        ((r.reasons || []).length ? '<div style="padding:0 14px 12px;font-size:11.5px;color:var(--danger-text)">' + r.reasons.map(function (x) { return esc(x); }).join(' · ') + '</div>' : '')
      : '<div style="padding:14px;font-size:12px;color:var(--text-2)">لسه مفيش ترحيل اتعمل. الصور القديمة (نص مضمن) بتتحول لمخزن الملفات، والنظام بياخد نسخة احتياطية تلقائية قبلها.</div>';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>صور الإثبات</h2><div class="spacer"></div>' +
      (r ? '<span class="tag ok">آخر ترحيل ' + esc(window.QAr.date(new Date(r.at))) + '</span>' : '<span class="tag">مستني</span>') + '</div>' +
      body +
      '<div style="padding:12px 14px;border-top:1px solid var(--border);display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
      '<button class="btn primary" id="mgRun">رحّل صور الشغلات للمخزن الجديد</button>' +
      '<div id="mgMsg" class="qdate-hint"></div></div></div>';
  }

  function view() {
    var p = profile(), d = D(), items = d.items || [], ex = expenses();
    var stockCost = items.reduce(function (a, i) { return a + num(i.stock) * num(i.cost); }, 0);
    var exTotal = ex.reduce(function (a, x) { return a + num(x.amount); }, 0);
    var sup = window.QPurchasing ? window.QPurchasing.load().suppliers : [];
    var sens = window.QSec && !window.QSec.can('sensitive');

    var itemRows = items.slice(0, 60).map(function (i) {
      return '<tr data-row="' + esc(i.id) + '">' +
        '<td><input class="input" data-iid="' + esc(i.id) + '" data-f="name" value="' + esc(i.name) + '"></td>' +
        '<td><input class="input" data-iid="' + esc(i.id) + '" data-f="cat" value="' + esc(i.cat || '') + '"></td>' +
        '<td><input class="input num" data-iid="' + esc(i.id) + '" data-f="cost" value="' + num(i.cost) + '" inputmode="decimal"></td>' +
        '<td><input class="input num" data-iid="' + esc(i.id) + '" data-f="price" value="' + num(i.price) + '" inputmode="decimal"></td>' +
        '<td><input class="input num" data-iid="' + esc(i.id) + '" data-f="stock" value="' + num(i.stock) + '" inputmode="decimal"></td>' +
        '<td><input class="input num" data-iid="' + esc(i.id) + '" data-f="daily" value="' + num(i.daily) + '" inputmode="decimal"></td>' +
        '<td><input class="input" data-iid="' + esc(i.id) + '" data-f="supplier" value="' + esc(i.supplier || '') + '"></td>' +
        '<td style="width:1%"><button class="btn sm ghost" data-delitem="' + esc(i.id) + '">حذف</button></td></tr>';
    }).join('') || '<tr><td colspan="8" style="padding:16px;color:var(--text-2)">مفيش أصناف — ضيف أول صنف من تحت.</td></tr>';

    var exRows = ex.map(function (x) {
      return '<tr><td><input class="input" data-eid="' + esc(x.id) + '" data-f="name" value="' + esc(x.name) + '"></td>' +
        '<td><input class="input num" data-eid="' + esc(x.id) + '" data-f="amount" value="' + num(x.amount) + '" inputmode="decimal"></td>' +
        '<td style="width:1%"><button class="btn sm ghost" data-delexp="' + esc(x.id) + '">حذف</button></td></tr>';
    }).join('') || '<tr><td colspan="3" style="padding:16px;color:var(--text-2)">مفيش مصاريف ثابتة مسجلة.</td></tr>';

    var supRows = sup.map(function (s) {
      return '<tr><td>' + esc(s.name) + '</td>' +
        '<td><input class="input num" data-sid="' + esc(s.id) + '" data-f="lead" value="' + num(s.lead) + '" inputmode="numeric"></td>' +
        '<td><input class="input num" data-sid="' + esc(s.id) + '" data-f="creditDays" value="' + num(s.creditDays) + '" inputmode="numeric"></td>' +
        '<td class="num">' + (sens ? '•••' : money(window.QPurchasing ? window.QPurchasing.debtOf(window.QPurchasing.load(), s.id) : 0)) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" style="padding:16px;color:var(--text-2)">مفيش موردين — ضيفهم من دفتر الموردين.</td></tr>';

    return '<div class="page-head"><div><h1>بياناتي</h1>' +
      '<div class="desc">الأرقام اللي كل شاشة وكل قرار بيتبني عليها: اسم المحل، الأصناف بتكلفتها وسعرها، المصاريف الثابتة، ومهل الموردين. أي تعديل هنا بيمشي على طول.</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center"><span class="chip">' + ((function(){try{var dd=window.QD&&window.QD.load?window.QD.load():null;return (dd&&dd.demo===true)?'بيانات تجريبية':'بياناتك'}catch(e){return 'بياناتك'}})()) + '</span></div></div>' +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('أصناف', fmt(items.length), 'مسجلة باسمك', 'green') +
      kpi('قيمة المخزون', sens ? '•••' : money(stockCost), 'بسعر التكلفة', 'gold') +
      kpi('مصاريف ثابتة', sens ? '•••' : money(exTotal), 'في الشهر', 'blue') +
      kpi('موردين', fmt(sup.length), 'بمهلة ائتمان', 'blue') +
      kpi('الفرع', esc(p.branch || (d.branches && d.branches[0] ? d.branches[0].name : '—')), 'الفرع الأساسي', 'blue') + '</div>' +

      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>بيانات المحل</h2><div class="spacer"></div><span class="chip">بتظهر في التقارير</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1.3fr 1fr 1fr 1fr 1fr;gap:10px;align-items:end">' +
      '<label><div class="fl">اسم المحل</div><input class="input" id="pfName" value="' + esc(p.name) + '" placeholder="سوبر ماركت النور"></label>' +
      '<label><div class="fl">النشاط</div><input class="input" id="pfAct" value="' + esc(p.activity) + '" placeholder="بقالة / صيدلية"></label>' +
      '<label><div class="fl">المدينة</div><input class="input" id="pfCity" value="' + esc(p.city) + '" placeholder="الجيزة"></label>' +
      '<label><div class="fl">تليفون</div><input class="input" id="pfPhone" value="' + esc(p.phone) + '" inputmode="tel"></label>' +
      '<label><div class="fl">اسم الفرع</div><input class="input" id="pfBranch" value="' + esc(p.branch) + '" placeholder="الفرع الرئيسي"></label>' +
      '<div style="grid-column:1/6;display:flex;gap:10px;align-items:center"><button class="btn primary" id="pfSave">احفظ بيانات المحل</button><div id="pfMsg" class="qdate-hint"></div></div></div></div>' +

      openingPanel(sup, sens) +
      (window.QEngine ? window.QEngine.taxPanel() : '') +
      mediaPanel() +

      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>الأصناف</h2><div class="spacer"></div><span class="chip">التعديل بيتحفظ لحظيًا</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr>' +
      '<th style="width:22%">الصنف</th><th style="width:14%">الفئة</th><th style="width:11%">التكلفة</th><th style="width:11%">سعر البيع</th><th style="width:11%">المخزون</th><th style="width:10%">بيع/يوم</th><th style="width:16%">المورد</th><th style="width:5%"></th>' +
      '</tr></thead><tbody>' + itemRows + '</tbody></table></div>' +
      (function () {
        var sg = []; try { sg = window.QSuggest ? window.QSuggest.for((window.QVerticals.current() || {}).name || '') : []; } catch (eS) {}
        if (!sg.length) return '';
        return '<div style="padding:10px 18px 0" class="q-sug"><div class="q-sug-t">اقتراحات من نشاطك — دوس على واحد يتعبّى الصف</div>' +
          '<div class="q-sug-list">' + sg.map(function (x, i) {
            return '<button type="button" class="q-sug-b" data-msug="' + i + '"><b>' + esc(x.n) + '</b><span>' + esc(String(x.p)) + ' ج · ' + esc(x.u) + '</span></button>';
          }).join('') + '</div></div>';
      })() +
      '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:1.4fr 1fr .8fr .8fr .8fr 1.2fr;gap:8px;align-items:end">' +
      '<label><div class="fl">صنف جديد</div><input class="input" id="niName" placeholder="' + esc((function () { var g = []; try { g = window.QSuggest ? window.QSuggest.for((window.QVerticals.current() || {}).name || '') : []; } catch (e) {} return g.length ? ('مثال: ' + g[0].n) : 'اسم الصنف'; })()) + '"></label>' +
      '<label><div class="fl">الفئة</div><input class="input" id="niCat" placeholder="' + esc((window.QShell && window.QShell.catHint) ? window.QShell.catHint() : 'فئة الصنف') + '"></label>' +
      '<label><div class="fl">التكلفة</div><input class="input num" id="niCost" inputmode="decimal" placeholder="' + esc((function () { var g = []; try { g = window.QSuggest ? window.QSuggest.for((window.QVerticals.current() || {}).name || '') : []; } catch (e) {} return g.length ? String(g[0].co) : ''; })()) + '"></label>' +
      '<label><div class="fl">البيع</div><input class="input num" id="niPrice" inputmode="decimal" placeholder="' + esc((function () { var g = []; try { g = window.QSuggest ? window.QSuggest.for((window.QVerticals.current() || {}).name || '') : []; } catch (e) {} return g.length ? String(g[0].p) : ''; })()) + '"></label>' +
      '<label><div class="fl">المخزون</div><input class="input num" id="niStock" inputmode="decimal"></label>' +
      '<div style="display:flex;align-items:flex-end;gap:8px"><button class="btn primary" id="niAdd">ضيف الصنف</button><div id="niMsg" class="qdate-hint"></div></div></div></div>' +

      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>المصاريف الثابتة</h2><div class="spacer"></div><span class="chip">' + (sens ? '•••' : money(exTotal)) + ' في الشهر</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:58%">البند</th><th style="width:32%">المبلغ</th><th style="width:10%"></th></tr></thead><tbody>' + exRows + '</tbody></table></div>' +
      '<div style="padding:12px;display:flex;gap:8px;align-items:end"><label style="flex:1"><div class="fl">بند جديد</div><input class="input" id="exName" placeholder="إيجار / كهربا / مرتب"></label>' +
      '<label style="width:120px"><div class="fl">المبلغ</div><input class="input num" id="exAmt" inputmode="decimal"></label>' +
      '<button class="btn primary" id="exAdd">ضيف</button></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>مهل الموردين</h2><div class="spacer"></div><span class="chip">توريد / ائتمان</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th style="width:40%">المورد</th><th style="width:20%">مهلة التوريد</th><th style="width:20%">مدة الائتمان</th><th style="width:20%">المستحق</th></tr></thead><tbody>' + supRows + '</tbody></table></div></div></div>' +

      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ابدأ بأرقامك</h2></div>' +
      '<div style="padding:14px;display:flex;gap:14px;align-items:center;flex-wrap:wrap">' +
      (function () {
        /* الكلام يوصف الحساب فعلًا (Origin): كان بيقول «60 صنف و294 طلب
           تجريبيين» حتى لو البيانات حقيقية، وزرار المسح ظاهر عليها. */
        var dd = {};
        try { dd = (window.QD && window.QD.load) ? (window.QD.load() || {}) : {}; } catch (eD) {}
        var ni = (dd.items || []).length, no = (dd.orders || []).length;
        if (dd.demo === true) {
          return '<div style="flex:1;min-width:280px;font-size:12px;color:var(--text-2);line-height:1.9">الأرقام اللي في التطبيق دلوقتي تجريبية (' + ni + ' صنف و' + no + ' طلب مش بتوعك). الزرار ده بيمسح الأصناف والطلبات والعملاء التجريبيين ويسيب بيانات المحل والموردين والمصاريف اللي كتبتها.</div>' +
            '<button class="btn" id="mdReset" style="border-color:rgba(242,109,109,.4);color:var(--danger-text)">امسح البيانات التجريبية وابدأ بأرقامي</button>';
        }
        return '<div style="flex:1;min-width:280px;font-size:12px;color:var(--text-2);line-height:1.9">مفيش بيانات تجريبية في حسابك — اللي شايفه (' + ni + ' صنف و' + no + ' طلب) بياناتك انت، وكل رقم في التطبيق محسوب منها.</div>';
      })() + '</div></div>';
  }

  function bind() {
    (function () {
      var sg = []; try { sg = window.QSuggest ? window.QSuggest.for((window.QVerticals.current() || {}).name || '') : []; } catch (e) {}
      document.querySelectorAll('[data-msug]').forEach(function (b) {
        b.onclick = function () {
          var x = sg[Number(b.getAttribute('data-msug'))]; if (!x) return;
          if ($('niName')) $('niName').value = x.n;
          if ($('niCat')) $('niCat').value = x.c;
          if ($('niCost')) $('niCost').value = x.co;
          if ($('niPrice')) $('niPrice').value = x.p;
          document.querySelectorAll('[data-msug]').forEach(function (bb) { bb.classList.toggle('on', bb === b); });
        };
      });
    })();
    var mgRun = $('mgRun');
    if (mgRun) mgRun.onclick = function () {
      if (!confirm('هيتم أخذ نسخة احتياطية تلقائية، وبعدها تحويل صور الشغلات القديمة لمخزن الملفات. نكمل؟')) return;
      var m = $('mgMsg'); if (m) { m.textContent = 'بيشتغل...'; m.className = 'qdate-hint'; }
      window.QMedia.migrateAll({}).then(function (r) {
        if (window.QSec) window.QSec.audit('ترحيل صور: ' + r.moved + ' اترحلت · ' + r.failed + ' فشلت', { module: 'media' });
        window.__qarar2.go('mydata');
      });
    };
    if (window.QEngine) window.QEngine.bindTaxPanel();
    if (window.QUI && window.QUI.bindDate) window.QUI.bindDate('opStart');
    var opSave = $('opSave');
    if (opSave) opSave.onclick = function () {
      if (openingLocked()) { alert('الرصيد مقفول بعد أول حركة — استخدم «قيد تسوية».'); return; }
      var o = collectOpening();
      if (o.confirmed) { o.confirmed = false; o.confirmedAt = null; }
      saveOpening(o);
      $('opMsg').textContent = 'اتحفظت — محتاجة تأكيد'; $('opMsg').className = 'qdate-hint';
      if (window.QSec) window.QSec.audit('حفظ أرصدة افتتاحية: درج ' + money(o.drawer) + ' · بنك ' + money(o.bank), { module: 'mydata' });
    };
    var opConf = $('opConfirm');
    if (opConf) opConf.onclick = function () {
      if (openingLocked()) { alert('الرصيد مقفول بعد أول حركة — استخدم «قيد تسوية».'); return; }
      var o = collectOpening();
      if (!o.startDate) { $('opMsg').textContent = 'اكتب تاريخ بداية الدفاتر الأول'; $('opMsg').className = 'qdate-hint bad'; return; }
      var K = capitalParts(o);
      if (K.capital < 0) {
        if (!confirm('رأس المال الافتتاحي طالع بالسالب (' + money(K.capital) + ').\nده معناه إن الالتزامات أكتر من الأصول — غالبًا فيه رصيد ناقص أو غلط.\nتحب تأكد كده برضه؟')) return;
      }
      o.confirmed = true; o.confirmedAt = new Date().toISOString();
      o.stock = ((window.QD.load().items) || []).map(function (i) {
        return { id: i.id, name: i.name, qty: num(i.stock), cost: num(i.cost) };
      });
      /* حركات الافتتاح في الخزنة الأول وبنتيجتها: أي فشل (صلاحية/فترة/حفظ/
         مبلغ مختلف عن افتتاح مسجل) يوقف التأكيد ويبان هنا — مفيش تأكيد
         ناجح كداب ولا حفظ أرصدة مؤكدة فوق خزنة ما اتسجلتش. إعادة التأكيد
         بعد إصلاح السبب آمنة: اللي اتسجل بيرجع duplicate بلا تكرار. */
      var opFail = function (msg) { var m = $('opMsg'); if (m) { m.textContent = msg; m.className = 'qdate-hint bad'; } };
      if (!window.QCashbox || !window.QCashbox.setOpening) {
        opFail('الخزنة مش متاحة دلوقتي — الأرصدة لسه ما اتأكدتش ولا اتسجل رصيد افتتاحي');
        return;
      }
      var iso = new Date(o.startDate + 'T00:00:00').toISOString();
      var rd = window.QCashbox.setOpening('درج', o.drawer, iso, 'رصيد افتتاحي — درج');
      if (!rd || !rd.ok) {
        opFail('رصيد الدرج الافتتاحي ما اتسجلش: ' + ((rd && rd.msg) || 'فشل غير معروف') + ' — الأرصدة لسه ما اتأكدتش');
        return;
      }
      var rb = window.QCashbox.setOpening('بنك', o.bank, iso, 'رصيد افتتاحي — بنك');
      if (!rb || !rb.ok) {
        opFail('رصيد البنك الافتتاحي ما اتسجلش: ' + ((rb && rb.msg) || 'فشل غير معروف') +
          ' — الأرصدة لسه ما اتأكدتش (الدرج اتسجل خلاص وإعادة التأكيد مش هتكرره)');
        return;
      }
      if (!saveOpening(o)) {
        opFail('حركات الافتتاح اتسجلت في الخزنة لكن حفظ تأكيد الأرصدة فشل على الجهاز — دوس تأكيد تاني، إعادة المحاولة مش هتكرر الحركات');
        return;
      }
      if (window.QSec) window.QSec.audit('تأكيد الأرصدة الافتتاحية — درج ' + money(o.drawer) + ' · بنك ' + money(o.bank) + ' · مخزون ' + money(K.stockVal) + ' · رأس مال ' + money(K.capital), { module: 'mydata' });
      window.__qarar2.go('mydata');
    };
    /* التسوية على بند بعينه — مش على رأس المال مباشرة. رأس المال بيتحرك نتيجة */
    var opAdj = $('opAdjust');
    if (opAdj) opAdj.onclick = function () {
      var o0 = opening();
      var opts = '<optgroup label="النقدية"><option value="drawer">نقدية الدرج</option><option value="bank">رصيد البنك</option></optgroup>' +
        (o0.otherAssets.length ? '<optgroup label="أصول أخرى">' + o0.otherAssets.map(function (x) { return '<option value="oa:' + esc(x.id) + '">' + esc(x.name) + ' — ' + money(x.amount) + '</option>'; }).join('') + '</optgroup>' : '') +
        (o0.otherLiab.length ? '<optgroup label="التزامات أخرى">' + o0.otherLiab.map(function (x) { return '<option value="ol:' + esc(x.id) + '">' + esc(x.name) + ' — ' + money(x.amount) + '</option>'; }).join('') + '</optgroup>' : '') +
        '<optgroup label="موردين">' + Object.keys(o0.suppliers).map(function (sid) {
          var nm = sid;
          try { var sup = (window.QPurchasing ? window.QPurchasing.load().suppliers : []).filter(function (x) { return x.id === sid; })[0]; if (sup) nm = sup.name; } catch (e) {}
          return '<option value="sup:' + esc(sid) + '">' + esc(nm) + ' — ' + money(o0.suppliers[sid]) + '</option>';
        }).join('') + '</optgroup>';
      window.QUI.modal({
        title: 'قيد تسوية على بند في الأرصدة الافتتاحية',
        sub: 'التسوية بتتسجل على البند نفسه بتاريخها وسببها، ورأس المال بيتحرك نتيجتها.',
        okText: 'سجّل التسوية',
        body: '<label><div class="fl">البند</div><select class="input" id="adTarget">' + opts + '</select></label>' +
          '<label style="display:block;margin-top:10px"><div class="fl">الفرق (بالسالب لو بيقلل)</div><input class="input num" id="adDelta" inputmode="decimal"></label>' +
          '<label style="display:block;margin-top:10px"><div class="fl">السبب</div><input class="input" id="adReason" placeholder="رصيد افتتاحي ناقص عند الجرد"></label>',
        onOk: function (h, api) {
          var o = opening(), target = h.querySelector('#adTarget').value, delta = num(h.querySelector('#adDelta').value), reason = h.querySelector('#adReason').value.trim();
          if (!delta) { api.msg('اكتب فرق مش صفر', true); return false; }
          if (!reason) { api.msg('اكتب سبب التسوية', true); return false; }
          var tname = target;
          if (target === 'drawer') { o.drawer = num(o.drawer) + delta; tname = 'نقدية الدرج'; }
          else if (target === 'bank') { o.bank = num(o.bank) + delta; tname = 'رصيد البنك'; }
          else if (target.indexOf('oa:') === 0) {
            var ia = o.otherAssets.filter(function (x) { return x.id === target.slice(3); })[0];
            if (!ia) { api.msg('البند مش موجود', true); return false; }
            ia.amount = num(ia.amount) + delta; tname = 'أصل: ' + ia.name;
          } else if (target.indexOf('ol:') === 0) {
            var il = o.otherLiab.filter(function (x) { return x.id === target.slice(3); })[0];
            if (!il) { api.msg('البند مش موجود', true); return false; }
            il.amount = num(il.amount) + delta; tname = 'التزام: ' + il.name;
          } else if (target.indexOf('sup:') === 0) {
            var sid = target.slice(4);
            o.suppliers[sid] = num(o.suppliers[sid]) + delta; tname = 'مديونية مورد ' + sid;
          }
          o.adjust.push({ id: uid('AD'), at: new Date().toISOString(), target: tname, reason: reason, delta: delta });
          saveOpening(o);
          if (window.QSec) window.QSec.audit('قيد تسوية على ' + tname + ': ' + reason + ' — ' + money(delta), { module: 'mydata' });
          window.__qarar2.go('mydata');
        }
      });
    };
    function addList(idName, idAmt, key, btn) {
      var b = $(btn); if (!b) return;
      b.onclick = function () {
        var n = $(idName).value.trim(); if (!n) return;
        var o = collectOpening(); o[key] = o[key] || [];
        o[key].push({ id: uid('OA'), name: n, amount: num($(idAmt).value) });
        if (o.confirmed) { o.confirmed = false; o.confirmedAt = null; }
        saveOpening(o); window.__qarar2.go('mydata');
      };
    }
    addList('opCaName', 'opCaAmt', 'custAdv', 'opCaAdd');
    addList('opSaName', 'opSaAmt', 'supAdv', 'opSaAdd');
    ['opoa', 'opol'].forEach(function (key) {
      var store = key === 'opoa' ? 'otherAssets' : 'otherLiab';
      var addBtn = $(key + 'Add');
      if (addBtn) addBtn.onclick = function () {
        var n = $(key + 'Name').value.trim(); if (!n) return;
        var o = collectOpening();
        var dueTxt = $(key + 'Due').value.trim(), dueIso = null;
        if (dueTxt && window.QUI && window.QUI.parseArDate) { try { dueIso = window.QUI.parseArDate(dueTxt); } catch (e) {} }
        o[store].push({ id: uid('OI'), name: n, amount: num($(key + 'Amt').value), date: new Date().toISOString(),
          kind: $(key + 'Kind').value, party: $(key + 'Party').value.trim(), partyId: '',
          ref: $(key + 'Ref') ? $(key + 'Ref').value.trim() : '', ident: $(key + 'Ident') ? $(key + 'Ident').value.trim() : '',
          startDate: new Date().toISOString(), due: dueIso, nextDueAmt: 0, state: 'قائم', moves: [], stateLog: [] });
        saveOpening(o); window.__qarar2.go('mydata');
      };
      document.querySelectorAll('[data-' + key + ']').forEach(function (el) {
        el.onchange = function () {
          var o = opening(), id = el.getAttribute('data-' + key), f = el.getAttribute('data-f');
          var c = (o[store] || []).filter(function (x) { return x.id === id; })[0]; if (!c) return;
          if (f === 'due') { try { c.due = el.value.trim() ? window.QUI.parseArDate(el.value) : null; } catch (e) {} saveOpening(o); return; }
          if (f === 'state') {
            var newState = el.value;
            if (newState === c.state) return;
            el.value = c.state;
            window.QUI.modal({
              title: 'تغيير حالة البند إلى «' + newState + '»',
              sub: 'البند بيخرج من المعادلة لحظة تغيير الحالة — ده حدث مالي، لازم تاريخ وسبب.',
              okText: 'سجّل التغيير',
              body: '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
                '<label><div class="fl">التاريخ</div><input class="input" id="stDate" placeholder="17 ديسمبر 2026"></label>' +
                '<label><div class="fl">السبب</div><input class="input" id="stWhy" placeholder="اتسدد قسط / اتباع"></label></div>' +
                (newState === 'اتباع' ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">' +
                  '<label><div class="fl">تمن البيع رايح فين</div><select class="input" id="stWhere"><option>نقدية الدرج</option><option>دين على مشتري</option></select></label>' +
                  '<label><div class="fl">تمن البيع</div><input class="input num" id="stPrice" value="' + itemBalance(c) + '" inputmode="decimal"></label></div>' : ''),
              onOk: function (h, api) {
                var why = h.querySelector('#stWhy').value.trim();
                if (!why) { api.msg('اكتب سبب التغيير', true); return false; }
                var oo = opening();
                var it = oo[store].filter(function (x) { return x.id === id; })[0]; if (!it) { api.msg('البند مش موجود', true); return false; }
                var dt = h.querySelector('#stDate').value.trim(), iso = new Date().toISOString();
                if (dt && window.QUI && window.QUI.parseArDate) { try { iso = window.QUI.parseArDate(dt) || iso; } catch (e) {} }
                it.state = newState;
                it.stateLog = it.stateLog || [];
                it.stateLog.push({ at: iso, state: newState, reason: why });
                if (newState === 'اتباع') {
                  var price = num(h.querySelector('#stPrice').value), where = h.querySelector('#stWhere').value;
                  if (where === 'نقدية الدرج') {
                    oo.drawer = num(oo.drawer) + price;
                    it.moves.push({ id: uid('MV'), at: iso, delta: 0, reason: 'اتباع — التمن دخل الدرج ' + money(price) });
                  } else {
                    it.moves.push({ id: uid('MV'), at: iso, delta: 0, reason: 'اتباع — دين على مشتري ' + money(price) });
                    oo.customers.push({ id: uid('OC'), name: 'مشتري ' + it.name, amount: price });
                  }
                }
                saveOpening(oo);
                if (window.QSec) window.QSec.audit('حالة بند افتتاحي: ' + it.name + ' ← ' + newState + ' — ' + why, { module: 'mydata' });
                window.__qarar2.go('mydata');
              }
            });
            return;
          }
          if (f === 'name' || f === 'party' || f === 'partyId' || f === 'kind') c[f] = el.value;
          saveOpening(o);
          if (window.QSec) window.QSec.audit('تعديل بند افتتاحي: ' + (c.name || '') + ' — ' + f, { module: 'mydata' });
        };
      });
      document.querySelectorAll('[data-del' + key + ']').forEach(function (b) {
        b.onclick = function () {
          var o = opening(), id = b.getAttribute('data-del' + key);
          o[store] = (o[store] || []).filter(function (x) { return x.id !== id; });
          saveOpening(o); window.__qarar2.go('mydata');
        };
      });
      document.querySelectorAll('[data-' + key + 'settle]').forEach(function (b) {
        b.onclick = function () {
          var id = b.getAttribute('data-' + key + 'settle');
          window.QUI.modal({
            title: 'تسوية على البند',
            sub: 'التسوية بتتسجل كحركة على البند بتاريخها وسببها — المبلغ الافتتاحي ما بيتغيرش.',
            okText: 'سجّل التسوية',
            body: '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
              '<label><div class="fl">الفرق (بالسالب لو بيقلل)</div><input class="input num" id="itDelta" inputmode="decimal"></label>' +
              '<label><div class="fl">التاريخ</div><input class="input" id="itDate" placeholder="17 ديسمبر 2026"></label></div>' +
              '<label style="display:block;margin-top:10px"><div class="fl">السبب</div><input class="input" id="itWhy" placeholder="سداد قسط / فرق جرد"></label>',
            onOk: function (h, api) {
              var delta = num(h.querySelector('#itDelta').value), why = h.querySelector('#itWhy').value.trim();
              if (!delta) { api.msg('اكتب فرق مش صفر', true); return false; }
              if (!why) { api.msg('اكتب سبب التسوية', true); return false; }
              var oo = opening();
              var it = (oo[store] || []).filter(function (x) { return x.id === id; })[0]; if (!it) { api.msg('البند مش موجود', true); return false; }
              var dt = h.querySelector('#itDate').value.trim(), iso = new Date().toISOString();
              if (dt && window.QUI && window.QUI.parseArDate) { try { iso = window.QUI.parseArDate(dt) || iso; } catch (e) {} }
              it.moves = it.moves || [];
              it.moves.push({ id: uid('MV'), at: iso, delta: delta, reason: why });
              oo.adjust.push({ id: uid('AD'), at: iso, target: 'بند: ' + it.name, reason: why, delta: delta });
              saveOpening(oo);
              if (window.QSec) window.QSec.audit('تسوية على بند «' + it.name + '»: ' + why + ' — ' + money(delta), { module: 'mydata' });
              window.__qarar2.go('mydata');
            }
          });
        };
      });
    });
    var opAdd = $('opCusAdd');
    if (opAdd) opAdd.onclick = function () {
      var n = $('opCusName').value.trim(); if (!n) return;
      var o = collectOpening(); o.customers.push({ id: uid('OC'), name: n, amount: num($('opCusAmt').value) });
      o.confirmed = false; o.confirmedAt = null; saveOpening(o); window.__qarar2.go('mydata');
    };
    document.querySelectorAll('[data-opcus]').forEach(function (el) {
      el.onchange = function () {
        var o = opening(), id = el.getAttribute('data-opcus'), f = el.getAttribute('data-f');
        var c = o.customers.filter(function (x) { return x.id === id; })[0]; if (!c) return;
        c[f] = f === 'name' ? el.value : num(el.value);
        o.confirmed = false; o.confirmedAt = null; saveOpening(o);
      };
    });
    document.querySelectorAll('[data-delopcus]').forEach(function (b) {
      b.onclick = function () {
        var o = collectOpening(), id = b.getAttribute('data-delopcus');
        o.customers = o.customers.filter(function (x) { return x.id !== id; });
        o.confirmed = false; o.confirmedAt = null; saveOpening(o); window.__qarar2.go('mydata');
      };
    });
    var pf = $('pfSave');
    if (pf) pf.onclick = function () {
      var p = profile();
      p.name = $('pfName').value.trim(); p.activity = $('pfAct').value.trim(); p.city = $('pfCity').value.trim();
      p.phone = $('pfPhone').value.trim(); p.branch = $('pfBranch').value.trim();
      saveProfile(p);
      var d = D();
      if (p.branch) { d.branches = d.branches || []; if (d.branches[0]) d.branches[0].name = p.branch; else d.branches.push({ id: 'BR-01', name: p.branch, city: p.city }); saveD(d); }
      if (window.QSec) window.QSec.audit('حدّث بيانات المحل', { module: 'mydata', after: p.name });
      $('pfMsg').textContent = 'اتحفظت'; $('pfMsg').className = 'qdate-hint ok';
    };
    document.querySelectorAll('[data-iid]').forEach(function (inp) {
      inp.onchange = function () {
        var d = D(), id = this.getAttribute('data-iid'), f = this.getAttribute('data-f');
        var it = (d.items || []).filter(function (x) { return x.id === id; })[0];
        if (!it) return;
        var prevVal = it[f];
        it[f] = (f === 'name' || f === 'cat' || f === 'supplier') ? this.value : num(this.value);
        saveD(d);
        if (f === 'stock' && num(prevVal) !== num(it.stock)) {
          var o = opening();
          if (o.confirmed) {
            o.stockAdj.push({ id: uid('SA'), at: new Date().toISOString(), itemId: it.id, name: it.name, from: num(prevVal), to: num(it.stock), cost: num(it.cost) });
            saveOpening(o);
            if (window.QSec) window.QSec.audit('تعديل جرد بعد الرصيد الافتتاحي: ' + it.name + ' ' + fmt(prevVal) + ' ← ' + fmt(it.stock), { module: 'mydata' });
          }
        }
        if (window.QSec) window.QSec.audit('عدّل صنف: ' + it.name + ' — ' + f, { module: 'mydata', after: String(it[f]) });
        this.style.borderColor = 'var(--primary)';
        var el = this;
        setTimeout(function () { el.style.borderColor = ''; }, 900);
      };
    });
    document.querySelectorAll('[data-delitem]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-delitem'), d = D();
        var it = (d.items || []).filter(function (x) { return x.id === id; })[0];
        if (!it) return;
        if (!confirm('تحذف الصنف «' + it.name + '»؟')) return;
        d.items = (d.items || []).filter(function (x) { return x.id !== id; });
        saveD(d);
        if (window.QSec) window.QSec.audit('حذف صنف: ' + it.name, { module: 'mydata' });
        window.__qarar2.go('mydata');
      };
    });
    var na = $('niAdd');
    if (na) na.onclick = function () {
      if (!openingReady()) {
        $('niMsg').textContent = 'أكد الأرصدة الافتتاحية الأول (فوق) قبل ما تضيف صنف';
        $('niMsg').className = 'qdate-hint bad';
        return;
      }
      var name = $('niName').value.trim();
      if (!name) { $('niMsg').textContent = 'اكتب اسم الصنف'; $('niMsg').className = 'qdate-hint bad'; return; }
      var d = D(); d.items = d.items || [];
      d.items.unshift({ id: uid('IT'), name: name, cat: $('niCat').value.trim() || 'عام', cost: num($('niCost').value), price: num($('niPrice').value), stock: num($('niStock').value), daily: 0, lead: 7, supplier: '', expiry: null, days: 0 });
      saveD(d);
      if (window.QSec) window.QSec.audit('ضاف صنف: ' + name, { module: 'mydata' });
      window.__qarar2.go('mydata');
    };
    document.querySelectorAll('[data-eid]').forEach(function (inp) {
      inp.onchange = function () {
        var list = expenses(), id = this.getAttribute('data-eid'), f = this.getAttribute('data-f');
        var v = this.value;
        list.forEach(function (x) { if (x.id === id) x[f] = (f === 'name' ? v : num(v)); });
        saveExpenses(list);
        if (window.QSec) window.QSec.audit('عدّل مصروف ثابت', { module: 'mydata' });
      };
    });
    document.querySelectorAll('[data-delexp]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-delexp');
        saveExpenses(expenses().filter(function (x) { return x.id !== id; }));
        window.__qarar2.go('mydata');
      };
    });
    var ea = $('exAdd');
    if (ea) ea.onclick = function () {
      var name = $('exName').value.trim();
      if (!name || !(num($('exAmt').value) > 0)) { alert('اكتب اسم البند والمبلغ'); return; }
      var list = expenses(); list.push({ id: uid('EX'), name: name, amount: num($('exAmt').value) });
      saveExpenses(list);
      if (window.QSec) window.QSec.audit('ضاف مصروف ثابت: ' + name, { module: 'mydata' });
      window.__qarar2.go('mydata');
    };
    document.querySelectorAll('[data-sid]').forEach(function (inp) {
      inp.onchange = function () {
        var P = window.QPurchasing; if (!P) return;
        var p = P.load(), id = this.getAttribute('data-sid'), f = this.getAttribute('data-f'), v = num(this.value);
        p.suppliers.forEach(function (s) { if (s.id === id) s[f] = v; });
        P.save(p);
        if (window.QSec) window.QSec.audit('عدّل مهلة مورد', { module: 'mydata' });
      };
    });
    var rs = $('mdReset');
    if (rs) rs.onclick = function () {
      if (!confirm('هتمسح الأصناف والطلبات والعملاء التجريبيين. بيانات المحل والموردين والمصاريف هتفضل. تكمل؟')) return;
      var run = function () {
        var d = D();
        d.items = []; d.orders = []; d.customers = [];
        saveD(d);
        try { window.QStore.setKv('demoCleared', true); } catch (e) {}
        if (window.QSec) window.QSec.audit('مسح البيانات التجريبية وبدأ بأرقامه', { module: 'mydata' });
        window.__qarar2.go('mydata');
      };
      if (window.QSec && window.QSec.hasPin()) window.QSec.ask('مسح البيانات التجريبية').then(function (ok) { if (ok) run(); });
      else run();
    };
  }

  window.QMyData = { render: view, bind: bind, profile: profile, expenses: expenses, opening: opening, openingReady: openingReady, saveOpening: saveOpening, openingLocked: openingLocked, capitalParts: capitalParts };
})();
