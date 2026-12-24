/* QARAR 2 — معالج إعداد المحل بعد تسجيل الدخول (خطوات، حفظ محلي، رجوع/تخطي) */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var s = String(v == null ? '' : v).replace(/[0-9]/g, function (d) { return String('0123456789'.indexOf(d)); }).replace(/[^\d.\-]/g, ''); var n = parseFloat(s); return isFinite(n) ? n : 0; }
  var STEPS = [
    { t: 'بيانات المحل', d: 'الاسم والنشاط والمدينة' },
    { t: 'الأصناف', d: 'إدخال سريع أو رفع إكسل' },
    { t: 'الموردين', d: 'الاسم ومدة التوريد والرصيد' },
    { t: 'العملاء والديون', d: 'كل عميل وعليه كام' },
    { t: 'المصاريف الشهرية', d: 'إيجار ومرتبات وفواتير' },
    { t: 'تم', d: 'مراجعة وفتح الداشبورد' }
  ];
  var DRAFT = 'qarar2.setup.draft';
  var w = { step: 0, profile: {}, items: [], suppliers: [], customers: [], expenses: { rent: '', salary: '', bills: '', other: '' } };

  function key(s) { return 'qarar2.setup.' + ((s && s.email) || 'local'); }
  function needed(s) {
    try {
      if (localStorage.getItem(key(s)) === 'done') return false;
      /* حساب فيه بيانات فعلية مش محتاج معالج الإعداد يفتح فوقه كل مرة */
      var D = window.QD && window.QD.load ? window.QD.load() : null;
      if (D && ((D.items || []).length || (D.orders || []).length || (D.customers || []).length || (D.profile && D.profile.activity))) {
        try { localStorage.setItem(key(s), 'done'); } catch (e2) {}
        return false;
      }
      return true;
    } catch (e) { return true; }
  }
  function loadDraft() {
    try { var r = localStorage.getItem(DRAFT); if (r) { var o = JSON.parse(r); if (o && typeof o.step === 'number') { w = o; return; } } } catch (e) {}
    // مفيش درافت: بنبدأ من بيانات المحل الموجودة عشان الملخص ما يطلعش أصفار وبيانات موجودة
    try {
      var D = window.QD.load();
      if (D && ((D.items || []).length || (D.customers || []).length || (D.suppliers || []).length)) {
        w = {
          step: 0,
          profile: D.profile || {},
          items: (D.items || []).map(function (i) { return { name: i.name, price: i.price, cost: i.cost, stock: i.stock, daily: i.daily || 0 }; }),
          suppliers: (D.suppliers || []).map(function (x) { return { name: x.name, lead: x.lead, balance: x.balance }; }),
          customers: (D.customers || []).map(function (c) { return { name: c.name, due: c.due }; }),
          expenses: {
            rent: String(((D.expenses || []).filter(function (x) { return x.name === 'إيجار'; })[0] || {}).amount || ''),
            salary: String(((D.expenses || []).filter(function (x) { return x.name === 'مرتبات'; })[0] || {}).amount || ''),
            bills: String(((D.expenses || []).filter(function (x) { return /كهربا/.test(x.name); })[0] || {}).amount || ''),
            other: String(((D.expenses || []).filter(function (x) { return /تانية/.test(x.name); })[0] || {}).amount || '')
          }
        };
      }
    } catch (e) {}
  }
  function saveDraft() { try { localStorage.setItem(DRAFT, JSON.stringify(w)); } catch (e) {} }

  function progress() {
    var pct = Math.round(((w.step + 1) / STEPS.length) * 100);
    return '<div style="display:flex;align-items:center;gap:12px;margin:14px 0 4px">' +
      '<span class="mono" style="color:var(--gold)">خطوة ' + fmt(w.step + 1) + ' من ' + fmt(STEPS.length) + '</span>' +
      '<div style="flex:1;height:6px;background:var(--surface-2);border-radius:99px;overflow:hidden"><div style="height:100%;width:' + Math.min(100, pct) + '%;background:linear-gradient(90deg,#8C6F32,#D8B778)"></div></div>' +
      '<span class="mono" style="color:var(--dim)">' + Math.min(100, pct) + '%</span></div>' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:16px">' + STEPS.map(function (s, i) {
        return '<span class="chip' + (i === w.step ? ' gold' : '') + '" style="opacity:' + (i <= w.step ? 1 : .45) + '">' + fmt(i + 1) + '. ' + esc(s.t) + '</span>';
      }).join('') + '</div>';
  }

  function field(id, label, val, type, hint) {
    return '<label style="display:block;margin-bottom:12px"><div style="font-size:0.75rem;color:var(--muted);margin-bottom:5px">' + esc(label) + '</div>' +
      '<input id="' + id + '" type="' + (type || 'text') + '" value="' + esc(val == null ? '' : val) + '"' + (type === 'number' ? ' inputmode="decimal"' : '') +
      ' style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:8px;padding:10px 12px;color:var(--text);font:inherit;font-size:0.84375rem">' +
      (hint ? '<div style="font-size:0.6875rem;color:var(--dim);margin-top:4px">' + esc(hint) + '</div>' : '') + '</label>';
  }

  function stepBody() {
    if (w.step === 0) {
      return '<h2 style="margin:0 0 4px;font-size:1.3125rem">بيانات المحل والنشاط</h2>' +
        '<div style="color:var(--muted);font-size:0.78125rem;margin-bottom:14px">بندخلها مرة واحدة، وكل الأرقام بعد كده بتتحسب منها.</div>' +
        field('sShop', 'اسم المحل', w.profile.shop) +
        '<div style="margin-bottom:12px">' +
        '<input type="hidden" id="sAct" value="' + esc(w.profile.activity || '') + '">' +
        (window.QVerticals && window.QVerticals.chooseHtml ? window.QVerticals.chooseHtml(w.profile.activity || '') :
          '<select id="sAct2" style="width:100%"><option>بقالة</option><option>نشاط تاني</option></select>') +
        '</div>' +
        field('sCity', 'المدينة / المنطقة', w.profile.city) +
        field('sPhone', 'تليفون المحل (اختياري)', w.profile.phone, 'tel');
    }
    if (w.step === 1) {
      var totalCost = w.items.reduce(function (a, i) { return a + i.stock * i.cost; }, 0);
      var avgMargin = w.items.length ? Math.round(w.items.reduce(function (a, i) { return a + (i.price > 0 ? (i.price - i.cost) / i.price : 0); }, 0) / w.items.length * 1000) / 10 : 0;
      return '<h2 style="margin:0 0 4px;font-size:1.3125rem">الأصناف</h2>' +
        '<div style="color:var(--muted);font-size:0.78125rem;margin-bottom:14px">اكتب صنف صنف، أو ارفع ملف إكسل/CSV بأعمدة: الصنف، سعر البيع، التكلفة، الكمية.</div>' +
        '<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr auto;gap:8px;align-items:end;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:10px">' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">اسم الصنف</div><input id="qName" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">سعر البيع</div><input id="qPrice" inputmode="decimal" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">التكلفة</div><input id="qCost" inputmode="decimal" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">الكمية</div><input id="qStock" inputmode="decimal" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">بيع/يوم</div><input id="qDaily" inputmode="decimal" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<button class="btn primary" id="qAdd" style="padding:9px 14px">أضف</button></div>' +
        '<div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap">' +
        (window.QCatalog && QCatalog.has((w.profile && w.profile.activity) || '') ? '<button class="btn primary" id="sCat">افتح كتالوج ' + esc(w.profile.activity) + ' (' + fmt(QCatalog.count(w.profile.activity)) + ' صنف)</button>' : '') +
        '<input type="file" id="sFile" accept=".xlsx,.xls,.csv" style="display:none">' +
        '<button class="btn" id="sUpload">ارفع إكسل / CSV</button>' +
        '<span id="sFileState" style="font-size:0.71875rem;color:var(--dim)">مفيش ملف مرفوع.</span></div>' +
        (w.items.length ? '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>الأصناف اللي دخلتها</h2><div class="spacer"></div><span class="chip">' + fmt(w.items.length) + ' صنف</span></div>' +
          '<div style="max-height:340px;overflow:auto"><table class="tbl"><thead><tr><th>الصنف</th><th>بيع</th><th>تكلفة</th><th>الكمية</th><th>بيع/يوم</th><th></th></tr></thead><tbody>' +
          w.items.map(function (it, i) {
            return '<tr><td>' + esc(it.name) + '</td><td>' + money(it.price) + '</td><td>' + money(it.cost) + '</td><td>' + fmt(it.stock) + '</td><td>' + fmt(it.daily) + '</td>' +
              '<td><button class="btn ghost" data-del="' + i + '" style="padding:3px 8px;font-size:0.6875rem">حذف</button></td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<div class="telemetry" style="max-width:none;border-top:1px solid var(--line)"><div class="row"><span>قيمة المخزون بالتكلفة</span><b>' + money(totalCost) + '</b></div>' +
          '<div class="row"><span>متوسط الهامش</span><b>' + avgMargin + '%</b></div></div></div>'
          : '<div style="margin-top:12px;color:var(--dim);font-size:0.75rem">لسه مفيش أصناف. لو سيبتها فاضية، هنفتحلك التطبيق على بيانات تجريبية توريك كل الشاشات شغالة.</div>');
    }
    if (w.step === 2) {
      return '<h2 style="margin:0 0 4px;font-size:1.3125rem">الموردين</h2>' +
        '<div style="color:var(--muted);font-size:0.78125rem;margin-bottom:14px">مدة التوريد بتحدد نقطة إعادة الطلب في خطة الشهر.</div>' +
        '<div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:8px;align-items:end;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:10px">' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">اسم المورد</div><input id="pName" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">مدة التوريد (يوم)</div><input id="pLead" inputmode="numeric" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">الرصيد عليه</div><input id="pBal" inputmode="decimal" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<button class="btn primary" id="pAdd" style="padding:9px 14px">أضف</button></div>' +
        (w.suppliers.length ? '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>الموردين</h2><div class="spacer"></div><span class="chip">' + fmt(w.suppliers.length) + ' مورد</span></div>' +
          '<table class="tbl"><thead><tr><th>المورد</th><th>مدة التوريد</th><th>الرصيد</th><th></th></tr></thead><tbody>' +
          w.suppliers.map(function (s, i) { return '<tr><td>' + esc(s.name) + '</td><td>' + fmt(s.lead) + ' يوم</td><td>' + money(s.balance) + '</td><td><button class="btn ghost" data-dels="' + i + '" style="padding:3px 8px;font-size:0.6875rem">حذف</button></td></tr>'; }).join('') +
          '</tbody></table></div>' : '');
    }
    if (w.step === 3) {
      return '<h2 style="margin:0 0 4px;font-size:1.3125rem">العملاء والديون</h2>' +
        '<div style="color:var(--muted);font-size:0.78125rem;margin-bottom:14px">الديون دي اللي هتظهر في الموجز الصباحي كتحصيل.</div>' +
        '<div style="display:grid;grid-template-columns:2fr 1fr auto;gap:8px;align-items:end;background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:10px">' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">اسم العميل</div><input id="cName" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<div><div style="font-size:0.6875rem;color:var(--muted);margin-bottom:4px">عليه كام</div><input id="cDue" inputmode="decimal" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:7px;padding:8px;color:var(--text);font:inherit;font-size:0.8125rem"></div>' +
        '<button class="btn primary" id="cAdd" style="padding:9px 14px">أضف</button></div>' +
        (w.customers.length ? '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>العملاء</h2><div class="spacer"></div><span class="chip">إجمالي الديون ' + money(w.customers.reduce(function (a, c) { return a + c.due; }, 0)) + '</span></div>' +
          '<table class="tbl"><thead><tr><th>العميل</th><th>عليه</th><th></th></tr></thead><tbody>' +
          w.customers.map(function (c, i) { return '<tr><td>' + esc(c.name) + '</td><td>' + money(c.due) + '</td><td><button class="btn ghost" data-delc="' + i + '" style="padding:3px 8px;font-size:0.6875rem">حذف</button></td></tr>'; }).join('') +
          '</tbody></table></div>' : '');
    }
    if (w.step === 4) {
      var e = w.expenses, tot = num(e.rent) + num(e.salary) + num(e.bills) + num(e.other);
      return '<h2 style="margin:0 0 4px;font-size:1.3125rem">المصاريف الشهرية</h2>' +
        '<div style="color:var(--muted);font-size:0.78125rem;margin-bottom:14px">بتتخصم من هامش الشهر عشان تعرف صافي الربح الحقيقي.</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
        field('eRent', 'إيجار', e.rent, 'number') + field('eSalary', 'مرتبات', e.salary, 'number') +
        field('eBills', 'كهربا / ميه / نت', e.bills, 'number') + field('eOther', 'مصاريف تانية', e.other, 'number') + '</div>' +
        '<div class="panel"><div class="telemetry" style="max-width:none;border:0"><div class="row"><span>إجمالي المصاريف الشهرية</span><b id="eTot">' + money(tot) + '</b></div></div></div>';
    }
    var items = w.items, costVal = items.reduce(function (a, i) { return a + i.stock * i.cost; }, 0);
    var dueTot = w.customers.reduce(function (a, c) { return a + c.due; }, 0);
    var exp = num(w.expenses.rent) + num(w.expenses.salary) + num(w.expenses.bills) + num(w.expenses.other);
    return '<h2 style="margin:0 0 4px;font-size:1.3125rem">كل حاجة جاهزة</h2>' +
      '<div style="color:var(--muted);font-size:0.78125rem;margin-bottom:14px">دي خلاصة اللي دخلته — كلها محفوظة على الجهاز بس، مفيش سيرفر.</div>' +
      '<div class="kpis">' +
      '<div class="kpi"><div class="k"><span class="mono">أصناف</span></div><div class="v num">' + fmt(items.length) + '</div><div class="d">' + (items.length ? 'قيمة مخزون ' + money(costVal) : 'هنستخدم البيانات التجريبية') + '</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">موردين</span></div><div class="v num">' + fmt(w.suppliers.length) + '</div><div class="d">' + (w.suppliers.length ? 'أقصر مدة توريد ' + Math.min.apply(null, w.suppliers.map(function (s) { return s.lead; })) + ' يوم' : 'لسه مفيش') + '</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">ديون عليك تحصيلها</span></div><div class="v num">' + money(dueTot) + '</div><div class="d">من ' + fmt(w.customers.length) + ' عميل</div></div>' +
      '<div class="kpi"><div class="k"><span class="mono">مصاريف شهرية</span></div><div class="v num">' + money(exp) + '</div><div class="d">إيجار ومرتبات وفواتير</div></div>' +
      '</div>' +
      '<div style="margin-top:14px;font-size:0.75rem;color:var(--dim)">تقدر ترجع لأي خطوة من فوق، أو تعدّل أي وقت من الإعدادات.</div>';
  }

  function render() {
    var host = $('setupHost');
    if (!host) {
      host = document.createElement('div');
      host.id = 'setupHost';
      document.body.appendChild(host);
    }
    host.style.cssText = 'position:fixed;inset:0;z-index:120;background:#070B11;overflow:hidden;padding:18px 16px 0;display:flex;flex-direction:column';
    var last = w.step === STEPS.length - 1;
    host.innerHTML = '<div style="max-width:980px;margin:0 auto;width:100%;display:flex;flex-direction:column;flex:1 1 auto;min-height:0">' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;flex:0 0 auto">' +
      '<div style="width:34px;height:34px;border-radius:9px;background:linear-gradient(180deg,#D8B778,#9A7B36);display:grid;place-items:center;color:#0B0F14;font-weight:700">ق</div>' +
      '<div><div style="font-weight:700">إعداد المحل</div><div style="font-size:0.71875rem;color:var(--dim)">خطوة واحدة كل مرة — وتقدر تتخطى أي حاجة</div></div>' +
      '<div style="margin-right:auto;display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="chip">حفظ محلي</span><span class="chip gold">مزامنة سحابية اختيارية</span>' +
      '<button class="btn" id="sClose" title="اقفل الإعداد وافتح الداشبورد" aria-label="اقفل الإعداد" style="height:30px;width:32px;padding:0;font-size:1rem;line-height:1">✕</button></div></div>' +
      '<div style="flex:0 0 auto">' + progress() + '</div>' +
      '<div class="setup-scroll" style="flex:1 1 auto;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding-bottom:8px">' +
      '<div class="panel"><div style="padding:18px">' + stepBody() + '</div></div></div>' +
      '<div class="setup-actions" style="display:flex;gap:8px;align-items:center;flex:0 0 auto;padding:12px 0 14px;border-top:1px solid rgba(255,255,255,.08);background:#070B11">' +
      '<button class="btn" id="sBack"' + (w.step === 0 ? ' disabled' : '') + '>رجوع</button>' +
      (last ? '<button class="btn primary" id="sDone">افتح الداشبورد</button>' : '<button class="btn" id="sSkip">تخطي</button><button class="btn primary" id="sNext">التالي</button>') +
      '<span style="margin-right:auto;font-size:0.71875rem;color:var(--dim)">' + esc(STEPS[w.step].d) + '</span>' +
      '</div></div>';
    bind();
  }

  function collect() {
    if (w.step === 0) {
      w.profile = { shop: ($('sShop') || {}).value || '', activity: ($('sAct') || {}).value || (w.profile && w.profile.activity) || '', city: ($('sCity') || {}).value || '', phone: ($('sPhone') || {}).value || '' };
    }
    if (w.step === 4) {
      w.expenses = { rent: ($('eRent') || {}).value || '', salary: ($('eSalary') || {}).value || '', bills: ($('eBills') || {}).value || '', other: ($('eOther') || {}).value || '' };
    }
    saveDraft();
  }

  function bind() {
    var sc = $('sCat');
    if (sc) sc.onclick = function () {
      var act = (w.profile && w.profile.activity) || '';
      if (!window.QCatalog || !QCatalog.has(act)) return;
      QCatalog.open(act, function (picked) {
        var n = 0;
        picked.forEach(function (x) {
          if (w.items.some(function (i) { return i.name === x.n; })) return;
          w.items.push({ name: x.n, price: x.p, cost: x.co, stock: 0, daily: 0, unit: x.u, cat: x.c });
          n++;
        });
        saveDraft();
        render();
        try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتضاف ' + fmt(n) + ' صنف للخطوة'); } catch (e) {}
      });
    };
    if (window.QVerticals && window.QVerticals.bindChoose) {
      window.QVerticals.bindChoose(function (d) {
        var a = $('sAct'); if (a) a.value = d.name;
        w.profile.activity = d.name;
        w.profile.typeId = d.id || '';
        saveDraft();
      });
    }
    var closeBtn = $('sClose');
    if (closeBtn) closeBtn.onclick = function () { try { collect(); } catch (e) {} finish(); };
    var next = $('sNext'), back = $('sBack'), skip = $('sSkip'), done = $('sDone');
    if (next) next.onclick = function () { collect(); w.step = Math.min(STEPS.length - 1, w.step + 1); saveDraft(); render(); };
    if (skip) skip.onclick = function () { collect(); w.step = Math.min(STEPS.length - 1, w.step + 1); saveDraft(); render(); };
    if (back) back.onclick = function () { collect(); w.step = Math.max(0, w.step - 1); saveDraft(); render(); };
    if (done) done.onclick = function () { collect(); finish(); };

    ['eRent', 'eSalary', 'eBills', 'eOther'].forEach(function (id) {
      var el = $(id); if (!el) return;
      el.addEventListener('input', function () {
        var t = num(($('eRent') || {}).value) + num(($('eSalary') || {}).value) + num(($('eBills') || {}).value) + num(($('eOther') || {}).value);
        var host = $('eTot'); if (host) host.textContent = money(t);
      });
    });
    var qAdd = $('qAdd');
    if (qAdd) qAdd.onclick = function () {
      var name = ($('qName').value || '').trim();
      if (!name) { $('qName').focus(); return; }
      var price = num($('qPrice').value), cost = num($('qCost').value);
      w.items.push({ name: name, price: price || Math.round(cost * 1.25), cost: cost || Math.round((price || 10) / 1.25), stock: num($('qStock').value), daily: num($('qDaily').value) });
      saveDraft(); render();
    };
    var up = $('sUpload'), file = $('sFile');
    if (up && file) {
      up.onclick = function () { file.click(); };
      file.onchange = function () {
        var f = file.files && file.files[0]; if (!f) return;
        if (!window.QPlan || !window.QPlan.parseFile) { $('sFileState').textContent = 'مكتبة القراءة مش محمّلة.'; return; }
        $('sFileState').textContent = 'بيقرا ' + f.name + '…';
        window.QPlan.parseFile(f).then(function (t) {
          if (!t || !t.rows || !t.rows.length) { $('sFileState').textContent = 'الملف مفيهوش صفوف واضحة. اتأكد من الأعمدة.'; return; }
          t.rows.forEach(function (r) {
            var daily = r.sold > 0 ? Math.round((r.sold / 30) * 10) / 10 : 0;
            w.items.push({ name: r.name, price: r.price, cost: r.cost, stock: r.stock, daily: daily });
          });
          $('sFileState').textContent = 'اتقرأ ' + f.name + ' — ' + fmt(t.rows.length) + ' صنف.';
          saveDraft(); render();
        }).catch(function (e) { $('sFileState').textContent = e.message || 'الملف مش مقروء.'; });
      };
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (b) {
      b.onclick = function () { w.items.splice(Number(b.getAttribute('data-del')), 1); saveDraft(); render(); };
    });
    var pAdd = $('pAdd');
    if (pAdd) pAdd.onclick = function () {
      var n = ($('pName').value || '').trim(); if (!n) { $('pName').focus(); return; }
      w.suppliers.push({ name: n, lead: Math.max(1, num($('pLead').value) || 7), balance: num($('pBal').value) });
      saveDraft(); render();
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-dels]'), function (b) {
      b.onclick = function () { w.suppliers.splice(Number(b.getAttribute('data-dels')), 1); saveDraft(); render(); };
    });
    var cAdd = $('cAdd');
    if (cAdd) cAdd.onclick = function () {
      var n = ($('cName').value || '').trim(); if (!n) { $('cName').focus(); return; }
      w.customers.push({ name: n, due: num($('cDue').value) });
      saveDraft(); render();
    };
    Array.prototype.forEach.call(document.querySelectorAll('[data-delc]'), function (b) {
      b.onclick = function () { w.customers.splice(Number(b.getAttribute('data-delc')), 1); saveDraft(); render(); };
    });
  }

  function finish(sess) {
    var D = window.QD.load();
    if (w.profile && (w.profile.shop || w.profile.activity)) D.profile = w.profile;
    if (w.items.length) {
      D.items = w.items.map(function (it, i) {
        var daily = it.daily > 0 ? it.daily : 0;
        return {
          id: 'IT-' + (9001 + i), name: it.name, cat: 'مُدخل يدوي', cost: it.cost, price: it.price,
          stock: it.stock, daily: daily, lead: 7, supplier: (w.suppliers[0] && w.suppliers[0].name) || 'مورد المحل',
          days: daily > 0 ? Math.round((it.stock / daily) * 10) / 10 : 999
        };
      });
      D.orders = [];
    }
    if (w.suppliers.length) {
      D.suppliers = w.suppliers.map(function (s, i) { return { id: 'SP-' + (901 + i), name: s.name, items: 0, lead: s.lead, otif: 0, balance: s.balance, rating: 0 }; });
    }
    if (w.customers.length) {
      D.customers = w.customers.map(function (c, i) { return { id: 'CU-' + (901 + i), name: c.name, orders: 0, revenue: 0, due: c.due }; })
        .sort(function (a, b) { return b.due - a.due; });
    }
    // الإعداد بيوصف محل واحد: المشاريع والفريق التجريبيين بيتشالوا عشان مفيش أرقام ديمو جنب أرقام حقيقية
    D.projects = [];
    D.team = [{ name: (w.profile && w.profile.shop) ? 'صاحب ' + w.profile.shop : 'المالك', role: 'مالك', email: '', tasks: 0, open: 0, commission: 0 }];
    D.branches = [{ id: 'BR-01', name: 'الفرع الرئيسي', city: (w.profile && w.profile.city) || '' }];
    var e = w.expenses;
    D.expenses = [
      { name: 'إيجار', amount: num(e.rent) }, { name: 'مرتبات', amount: num(e.salary) },
      { name: 'كهربا / ميه / نت', amount: num(e.bills) }, { name: 'مصاريف تانية', amount: num(e.other) }
    ].filter(function (x) { return x.amount > 0; });
    window.QD.save(D);
    try { localStorage.setItem(key(sess || (window.QAuth && window.QAuth.session()) || {}), 'done'); } catch (err) {}
    try { localStorage.removeItem(DRAFT); } catch (err) {}
    w = { step: 0, profile: {}, items: [], suppliers: [], customers: [], expenses: { rent: '', salary: '', bills: '', other: '' } };
    close();
    if (window.QShell) window.QShell.start(sess || (window.QAuth && window.QAuth.session()) || {}, true);
  }
  function close() { var h = $('setupHost'); if (h) h.remove(); }

  window.QSetup = {
    needed: needed,
    open: function (sess) { loadDraft(); render(); return true; },
    reset: function (sess) { try { localStorage.removeItem(key(sess || (window.QAuth && window.QAuth.session()) || {})); } catch (e) {} },
    key: key
  };
})();
