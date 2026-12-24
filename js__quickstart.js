/* QARAR 2 — بداية المستخدم الجديد (إضافة فوق الشاشات الموجودة، مش تعديل فيها):
   ١) سؤال واحد عند أول دخول: نوع النشاط، وبعدها يبدأ فورًا.
   ٢) كارت «ابدأ في ٣ خطوات» مرقّم على النظرة العامة: ضيف أول صنف ← افتح الكاشير ← اطبع أول فاتورة.
   ٣) مؤشّر «١ من ٣» بيقفل لوحده لما الخطوات تخلص ومش بيرجع تاني.
   ٤) بيانات تجريبية بزرار «جرّب بيانات جاهزة» وزرار «امسح البيانات التجريبية» جنبه على طول.
   كل الأرقام بتتحسب من بيانات المحل نفسه — مفيش رقم مخترع. */
(function () {
  'use strict';
  var KV = 'quickstart.v1', DEMO = 'quickstart.demo';

  function kv(k, dflt) { try { var v = window.QStore.kv(k); return v == null ? dflt : v; } catch (e) { return dflt; } }
  function setKv(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function st() { return kv(KV, {}) || {}; }
  function save(o) { var d = st(); Object.keys(o || {}).forEach(function (k) { d[k] = o[k]; }); return setKv(KV, d); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function toast(m, bad) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(m, bad ? 3400 : 2400); } catch (e) {} }
  function go(r) { try { window.__qarar2.go(r); } catch (e) {} }

  function profile() { try { return (window.QD.load() || {}).profile || {}; } catch (e) { return {}; } }
  function activity() { return String(profile().activity || '').trim(); }
  function items() { try { return window.QItems.list() || []; } catch (e) { return []; } }
  function invoices() {
    try { var r = window.QStore.kv('retail.invoices'); r = r && r.items ? r.items : (r || []); return Array.isArray(r) ? r : []; } catch (e) { return []; }
  }
  function demoTouched() { return !!(kv(DEMO, null) && (kv(DEMO, {}) || {}).items); }

  /* ================= ١) سؤال نوع النشاط ================= */
  var WANT = ['بقالة', 'سوبر ماركت', 'كافيه', 'مطعم', 'صيدلية', 'ورشة', 'حلاق', 'ملابس', 'جزارة', 'مكتبة'];
  function defs() { try { return (window.QVerticals && window.QVerticals.all) || []; } catch (e) { return []; } }
  function popular() {
    var D = defs(), out = [];
    WANT.forEach(function (w) {
      var d = D.filter(function (x) { return x && x.name === w; })[0];
      if (d && out.indexOf(d.name) < 0) out.push(d.name);
    });
    if (out.length < 6) {
      D.forEach(function (d) { if (d && d.name && out.length < 10 && out.indexOf(d.name) < 0) out.push(d.name); });
    }
    return out.length ? out : WANT;
  }
  function defByName(n) { var D = defs(); return D.filter(function (x) { return x && x.name === n; })[0] || null; }

  /* حساب لسه فاضي ١٠٠٪: مفيش أصناف ولا فواتير ولا عملاء ولا أوردرات ولا بيانات تجريبية */
  function fullyEmpty() {
    if (demoTouched()) return false;
    try {
      var d = window.QD.load() || {};
      var n = (d.items || []).length + (d.orders || []).length + (d.customers || []).length + invoices().length;
      return n === 0;
    } catch (e) { return false; }
  }

  function hasData() {
    try {
      var d = window.QD.load() || {};
      var n = (d.items || []).length + (d.orders || []).length + (d.customers || []).length + invoices().length;
      return n > 0;
    } catch (e) { return false; }
  }

  function loggedIn() {
    try {
      return !!((window.QAuth && window.QAuth.session && window.QAuth.session()) ||
        (window.QIDs && window.QIDs.session && window.QIDs.session()));
    } catch (e) { return false; }
  }
  function pendingActivity() {
    try {
      var p = JSON.parse(localStorage.getItem('qarar2.acct.activity') ||
        localStorage.getItem('qarar2.acct.pending') || 'null');
      return p && p.activity ? String(p.activity) : '';
    } catch (e) { return ''; }
  }
  function askActivity(force) {
    /* قبل الدخول مفيش سؤال نشاط: شاشة الدخول وبس (origin). ونشاط اختير
       وقت التسجيل ولسه ما اتكتبش في المستند ما يتسألش تاني. */
    if (!loggedIn()) return false;
    if (!force) {
      if (activity() || pendingActivity() || st().asked) return false;
      /* حساب قديم عنده بيانات: مش بنسأله تاني — النشاط بيظهر من بياناته */
      if (hasData()) { save({ asked: 1 }); return false; }
    }
    if (!window.QUI || !window.QUI.modal) return false;
    var chips = popular().map(function (n) {
      return '<button class="btn" type="button" data-qsact="' + esc(n) + '" style="margin:0 0 8px 8px">' + esc(n) + '</button>';
    }).join('');
    if (!force) save({ asked: 1 });
    var m = window.QUI.modal({
      title: force ? 'غيّر نوع نشاطك' : 'إيه نوع نشاطك؟',
      sub: 'اختار مرة واحدة وهنبدأ على طول — تقدر تغيّره بعدين من إعدادات المحل',
      body: '<div style="font-size:13.5px;line-height:1.9;margin-bottom:12px">ده اللي بيحدّد أسماء الحاجات في التطبيق (أصناف، فئات، كاشير).</div>' +
        '<div style="display:flex;flex-wrap:wrap">' + chips + '</div>' +
        '<button class="btn ghost" type="button" id="qsActOther" style="margin-top:6px">نشاط تاني…</button>',
      okText: 'بعدين', cancelText: 'اختار من الشاشة',
      onMount: function () {
        var host = document.getElementById('qmBack');
        if (!host) return;
        host.querySelectorAll('[data-qsact]').forEach(function (b) {
          b.onclick = function () { pickActivity(b.getAttribute('data-qsact')); try { m.close(); } catch (e) {} };
        });
        var o = host.querySelector('#qsActOther');
        if (o) o.onclick = function () { try { m.close(); } catch (e) {} go('settings'); };
      }
    });
    return true;
  }

  function pickActivity(name) {
    try {
      var d = window.QD.load() || {};
      d.profile = d.profile || {};
      d.profile.activity = name;
      var def = defByName(name);
      d.profile.typeId = def ? (def.id || '') : (d.profile.typeId || '');
      if (window.QD.save) window.QD.save(d);
    } catch (e) {}
    save({ asked: 1 });
    toast('تمام — «' + name + '». يلا نبدأ');
    /* نروح للنظرة العامة بعد اختيار النشاط — مش نسيب المستخدم على شاشة الاختيار */
    try { window.__qarar2 && window.__qarar2.go('hub'); } catch (e) {}
    setTimeout(function () { try { window.QShellRefresh && window.QShellRefresh(); } catch (e) {} render(); }, 400);
  }

  /* ================= ٢) كارت الخطوات ================= */
  /* الخطوات بتتحسب على البيانات الحقيقية بس — البيانات التجريبية مش بتخلّص الخطوات */
  function realItems() {
    var made = kv(DEMO, null) || {};
    var ids = made.items || [];
    return items().filter(function (x) { return x && x.demo !== true && ids.indexOf(x.id) === -1; });
  }
  function realInvoices() {
    var made = kv(DEMO, null) || {};
    var ids = made.invoices || [];
    return invoices().filter(function (x) { return ids.indexOf(x.id || x.no) === -1; });
  }

  function stepsState() {
    var it = realItems().length, inv = realInvoices().length;
    return {
      s1: it > 0,
      s2: !!(st().cashierOpened || inv > 0),
      s3: inv > 0,
      items: it, invoices: inv
    };
  }

  function cardHtml() {
    var s = stepsState();
    var empty = fullyEmpty();
    var doneCount = (s.s1 ? 1 : 0) + (s.s2 ? 1 : 0) + (s.s3 ? 1 : 0);
    var rows = [
      { n: 1, t: 'ضيف أول صنف', d: s.s1 ? 'تم — عندك ' + s.items + ' صنف' : 'اسم وسعر وكمية، وخلاص', ok: s.s1, btn: 'ضيف صنف', act: 'item' },
      { n: 2, t: 'افتح الكاشير', d: s.s2 ? 'تم — جربت الكاشير' : 'دوس على الصنف وادفعه', ok: s.s2, btn: 'افتح الكاشير', act: 'cashier' },
      { n: 3, t: 'اطبع أول فاتورة', d: s.s3 ? 'تم — عندك ' + s.invoices + ' فاتورة' : 'بعد الدفع اطبع الإيصال', ok: s.s3, btn: 'افتح الكاشير واطبع', act: 'cashier' }
    ];
    var next = 0;
    for (var i = 0; i < rows.length; i++) { if (!rows[i].ok) { next = i; break; } }
    var lead = empty
      ? '<div id="qsLead" style="padding:12px 14px 0;font-size:12.5px;line-height:1.95;color:var(--text-2)">' +
        'لسه مفيش أي بيانات على المحل، عشان كده كل الأرقام في الشاشة أصفار. ابدأ بأول صنف وهتلاقي كل حاجة بتتحرك لوحدها.' +
        '<div style="margin-top:8px"><span class="tag">أول خطوة: ضيف صنف</span></div></div>'
      : '';
    return '<div class="panel qs-card" id="qsCard" style="margin-bottom:14px">' +
      '<div class="panel-head"><h2>' + (empty ? 'ابدأ بإيه؟' : 'ابدأ في ٣ خطوات') + '</h2><div class="spacer"></div>' +
      '<span class="chip gold">' + (doneCount + 1 > 3 ? 3 : doneCount + 1) + ' من ٣</span>' +
      '<button class="btn sm ghost" type="button" id="qsHide" style="margin-inline-start:8px">إخفاء</button></div>' +
      lead +
      '<div style="padding:12px 14px 14px;display:grid;gap:10px">' +
      rows.map(function (r, i) {
        var active = i === next;
        return '<div style="display:flex;align-items:center;gap:10px;padding:10px 12px;border:1px solid ' + (active ? 'var(--gold)' : 'var(--line)') + ';border-radius:12px;' + (r.ok ? 'opacity:.65' : '') + '">' +
          '<span style="width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-weight:800;font-size:13px;' +
          (r.ok ? 'background:var(--green);color:#fff' : 'background:var(--surface-2);color:var(--text)') + '">' + (r.ok ? '✓' : r.n) + '</span>' +
          '<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:13.5px">' + r.t + '</div>' +
          '<div style="font-size:11.5px;color:var(--text-2);margin-top:2px">' + esc(r.d) + '</div></div>' +
          (r.ok ? '' : '<button class="btn ' + (active ? 'primary' : '') + ' sm" type="button" data-qsstep="' + r.act + '">' + r.btn + '</button>') +
          '</div>';
      }).join('') +
      '<div style="border-top:1px solid var(--line);padding-top:10px;margin-top:2px">' + demoBar() + '</div>' +
      '</div></div>';
  }

  function demoBar() {
    var has = demoTouched();
    return '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
      '<span class="tag warn">بيانات تجريبية</span>' +
      '<span style="font-size:11.5px;color:var(--text-2);flex:1;min-width:140px">عايز تشوف التطبيق شغال قبل ما تدخّل بياناتك؟ املأه بأصناف تجريبية موسومة — الاعتماد والتصدير بيقفلوا عليها، وتقدر تمسحها في أي وقت من غير ما بياناتك الحقيقية تتلمس.</span>' +
      (has
        ? '<button class="btn sm" type="button" data-qsdemo="clear">امسح البيانات التجريبية</button>'
        : '<button class="btn sm primary" type="button" data-qsdemo="seed">جرّب بيانات جاهزة</button>') +
      '</div>';
  }

  /* ================= ٤) بيانات تجريبية ================= */
  var DEMO_ITEMS = [
    ['زيت عافية ١ لتر', 50, 65, 24, 'زجاجة', 'زيوت'],
    ['سكر ١ كيلو', 20, 28, 30, 'كيس', 'بقالة'],
    ['شاي العروسة ١٠٠ فتلة', 45, 62, 15, 'علبة', 'مشروبات'],
    ['لبن جهينة ١ لتر', 22, 30, 18, 'كرتونة', 'ألبان'],
    ['مكرونة إيطالية ٤٠٠ جم', 12, 18, 40, 'كيس', 'بقالة'],
    ['صابون سائل ١ لتر', 28, 42, 12, 'زجاجة', 'منظفات'],
    ['أرز مصري ١ كيلو', 25, 34, 25, 'كيس', 'بقالة'],
    ['مياه ١.٥ لتر', 5, 8, 60, 'زجاجة', 'مشروبات']
  ];

  /* شفاء حالة قديمة: أصناف موسومة demo من زرع سابق بلا علم داتاست —
     نفعّل العلم بأثر رجعي عشان البانر وبوابات القفل يشوفوها. ما بنمسحش
     ولا نوسم أي صنف هنا؛ المسح للمتتبع بالIDs بس في clearDemo. */
  function healLegacyDemo() {
    try {
      var d = window.QD.load() || {};
      var hasDemoItems = (d.items || []).some(function (x) { return x && x.demo === true; });
      if ((hasDemoItems || demoTouched()) && d.demo !== true) {
        d.demo = true;
        if (!d.demoSeededBy) d.demoSeededBy = demoTouched() ? 'quickstart' : 'legacy-items';
        if (window.QD.save) window.QD.save(d);
        return true;
      }
    } catch (e) {}
    return false;
  }

  function hasRealData() {
    try {
      var d = window.QD.load() || {};
      var made = kv(DEMO, null) || {};
      var demoIds = made.items || [];
      var realItems = (d.items || []).filter(function (x) {
        return x && x.demo !== true && demoIds.indexOf(x.id) === -1;
      }).length;
      var demoInv = made.invoices || [];
      var realInv = invoices().filter(function (x) { return demoInv.indexOf(x.id || x.no) === -1; }).length;
      return realItems > 0 || realInv > 0 || (d.orders || []).length > 0 ||
        (d.customers || []).length > 0 || (d.suppliers || []).length > 0;
    } catch (e) { return true; }
  }

  function seedDemo() {
    healLegacyDemo();
    if (demoTouched()) { toast('البيانات التجريبية موجودة بالفعل'); return { ok: false, msg: 'البيانات التجريبية موجودة بالفعل' }; }
    var d0 = {};
    try { d0 = window.QD.load() || {}; } catch (e) {}
    if (d0.demo === true) {
      toast('فيه بيانات تجريبية شغالة — امسحها الأول قبل ما تزرع تاني', true);
      return { ok: false, msg: 'بيانات تجريبية قائمة' };
    }
    if (hasRealData()) {
      toast('عندك بيانات حقيقية خلاص — مش هنخلطها ببيانات تجريبية', true);
      return { ok: false, msg: 'زرع تجريبي فوق بيانات حقيقية مرفوض' };
    }
    var before = {};
    items().forEach(function (x) { if (x && x.id) before[x.id] = 1; });
    var made = { items: [], invoices: [], setDemoFlag: true, at: new Date().toISOString() };
    try {
      DEMO_ITEMS.forEach(function (r) {
        var res = window.QItems.add({ name: r[0], cost: r[1], price: r[2], stock: r[3], unit: r[4], cat: r[5] });
        /* الIDs من نتيجة الإضافة أو فرق قبل/بعد — أبدًا بمطابقة الاسم،
           عشان صنف حقيقي بنفس الاسم ما يتوسمش ولا يتمسح. */
        if (res && res.ok && res.item && res.item.id && !before[res.item.id]) made.items.push(res.item.id);
      });
      if (!made.items.length) {
        items().forEach(function (x) { if (x && x.id && !before[x.id]) made.items.push(x.id); });
      }
      var d = window.QD.load() || {};
      (d.items || []).forEach(function (x) {
        if (x && made.items.indexOf(x.id) > -1) x.demo = true;
      });
      /* حالة تجريبية معلنة كاملة: علم الداتاست هو مدخل بوابة البيانات
         والبانر، والتسجيل في QTestData بيخلي purge يعرف البذرة. */
      d.demo = true;
      d.demoSeededBy = 'quickstart';
      if (window.QD.save) window.QD.save(d);
    } catch (e) { toast('مش قادر أضيف الأصناف التجريبية', true); return { ok: false, msg: 'إضافة الأصناف التجريبية فشلت' }; }
    /* لا فواتير تجريبية عبر بيع حقيقي: آثار الخزنة/المخزون/العميل مش
       قابلة للتراجع النظيف، فالبذرة أصناف موسومة بس وبصدق في النص. */
    setKv(DEMO, made);
    try {
      if (window.QTestData && window.QTestData.record) {
        made.items.forEach(function (id) { window.QTestData.record('quickstart.items', id); });
      }
    } catch (e) {}
    toast('اتملّى المحل بأصناف تجريبية موسومة — الاعتماد والتصدير مقفولين عليها، وامسحها في أي وقت من نفس الكارت');
    render();
    return { ok: true, items: made.items.slice() };
  }

  function clearDemo() {
    var made = kv(DEMO, null);
    if (!made) { toast('مفيش بيانات تجريبية'); return { ok: false, msg: 'مفيش بيانات تجريبية' }; }
    var removed = 0;
    try {
      var d = window.QD.load() || {};
      if (Array.isArray(d.items)) {
        var ids = (made.items || []);
        var beforeN = d.items.length;
        /* المتتبع بالIDs بس — أي demo:true غير متتبع ممكن يكون حقيقي
           اتوسم خطأً بمطابقة اسم قديمة، فما يتمسحش. */
        d.items = d.items.filter(function (x) { return x && ids.indexOf(x.id) === -1; });
        removed = beforeN - d.items.length;
      }
      /* علم الداتاست يتشال لو إحنا اللي حطيناه ومفيش تجريبي متبقي معلن */
      var stillDemo = (d.items || []).some(function (x) { return x && x.demo === true; });
      if ((made.setDemoFlag || d.demoSeededBy === 'quickstart' || d.demoSeededBy === 'legacy-items') && !stillDemo) {
        d.demo = false;
        delete d.demoSeededBy;
      }
      window.QD.save(d);
    } catch (e) {}
    try {
      var raw = window.QStore.kv('retail.invoices');
      var arr = raw && raw.items ? raw.items : raw;
      if (Array.isArray(arr) && made.invoices && made.invoices.length) {
        var keep = arr.filter(function (x) { return made.invoices.indexOf(x.id || x.no) === -1; });
        if (raw && raw.items) { raw.items = keep; window.QStore.setKv('retail.invoices', raw); }
        else window.QStore.setKv('retail.invoices', keep);
      }
    } catch (e) {}
    setKv(DEMO, null);
    try {
      if (window.QTestData && window.QTestData.untrack) window.QTestData.untrack('quickstart.items', made.items || []);
    } catch (e) {}
    toast('اتمسحت البيانات التجريبية — بياناتك الحقيقية زي ما هي');
    render();
    return { ok: true, removed: removed };
  }

  /* ================= الحقن في النظرة العامة ================= */
  function routeNow() { try { return (window.QShell && window.QShell.route) ? window.QShell.route : ''; } catch (e) { return ''; } }

  function stepsNeeded() {
    var s = st();
    if (s.done || s.hidden) return false;
    var x = stepsState();
    if (x.s1 && x.s2 && x.s3) { save({ done: 1 }); return false; }
    return true;
  }
  function shouldShow() { return stepsNeeded() || demoTouched(); }

  /* الكارت بيتحط تحت عنوان الشاشة، مش فوقه */
  function place(html) {
    var host = document.getElementById('view');
    if (!host) return;
    var hdr = null, kids = host.children || [];
    for (var i = 0; i < kids.length; i++) {
      var el = kids[i];
      if (!el || !el.tagName) continue;
      var cn = String(el.className || '');
      if (el.tagName === 'H1' || /page-head|pg-head|head/.test(cn) || (el.querySelector && el.querySelector('h1'))) { hdr = el; break; }
    }
    if (hdr && hdr.insertAdjacentHTML) hdr.insertAdjacentHTML('afterend', html);
    else host.insertAdjacentHTML('afterbegin', html);
  }

  function render() {
    healLegacyDemo();
    var host = document.getElementById('view');
    if (!host) return;
    if (!shouldShow()) { var old = document.getElementById('qsCard'); if (old) old.remove(); return; }
    var existing = document.getElementById('qsCard');
    if (existing) existing.remove();
    if (stepsNeeded()) {
      place(cardHtml());
    } else {
      /* الخطوات خلصت بس فيه بيانات تجريبية — لازم يفضل زرار المسح ظاهر */
      place(
        '<div class="panel" id="qsCard" style="margin-bottom:14px"><div class="panel-head"><h2>بيانات تجريبية</h2>' +
        '<div class="spacer"></div><span class="chip gold">مش بياناتك الحقيقية</span></div>' +
        '<div style="padding:12px 14px 14px">' + demoBar() + '</div></div>');
    }
    bind();
  }

  function bind() {
    var card = document.getElementById('qsCard');
    if (!card) return;
    var hide = card.querySelector('#qsHide');
    if (hide) hide.onclick = function () { save({ hidden: 1 }); render(); };
    card.querySelectorAll('[data-qsstep]').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-qsstep');
        if (a === 'item') {
          if (window.__qNewItem) { window.__qNewItem(); return; }
          go('items-pro'); return;
        }
        if (a === 'cashier') { save({ cashierOpened: 1 }); go('cashier'); return; }
      };
    });
    card.querySelectorAll('[data-qsdemo]').forEach(function (b) {
      b.onclick = function () { b.getAttribute('data-qsdemo') === 'seed' ? seedDemo() : clearDemo(); };
    });
  }

  /* نراقب تغيير الشاشة عشان الكارت يظهر على النظرة العامة بس */
  function watch() {
    var view = document.getElementById('view');
    if (!view || !window.MutationObserver) return;
    var last = '';
    var obs = new MutationObserver(function () {
      var crumb = document.getElementById('crumb');
      var key = crumb ? crumb.textContent.trim() : '';
      if (key === last) return;
      last = key;
      setTimeout(function () {
        var crumb = (document.getElementById('crumb') || {}).textContent || '';
        if (/نظرة عامة/.test(crumb) || document.getElementById('qsCard')) render();
        if (/الإعدادات/.test(crumb)) settingsPanel();
      }, 160);
    });
    obs.observe(view, { childList: true });
  }

  /* إضافة (مش تعديل): لوحة «نوع النشاط» جوه شاشة الإعدادات عشان المستخدم يقدر يغيّره في أي وقت */
  function settingsPanel() {
    if (document.getElementById('qsActPanel')) return;
    var host = document.getElementById('view');
    if (!host) return;
    var cur = activity() || 'لسه مش متحدد';
    host.insertAdjacentHTML('beforeend',
      '<div class="panel" id="qsActPanel" style="margin-top:14px"><div class="panel-head"><h2>نوع النشاط</h2>' +
      '<div class="spacer"></div><span class="chip">' + esc(cur) + '</span></div>' +
      '<div style="padding:14px;display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:160px;font-size:12.5px;color:var(--text-2);line-height:1.9">النشاط بيحدّد أسماء الحاجات وشاشات المحل. تغييره مابيمسحش بياناتك.</div>' +
      '<button class="btn" type="button" id="qsChangeAct">غيّر نوع النشاط</button></div></div>');
    var b2 = document.getElementById('qsChangeAct');
    if (b2) b2.onclick = function () { askActivity(true); };
  }

  function boot() {
    try { watch(); } catch (e) {}
    /* سؤال النشاط بعد تسجيل الدخول بس — قبل كده كان بيحجب شاشة إنشاء الحساب */
    var tries = 0;
    var waitLogin = setInterval(function () {
      tries++;
      var signed = false;
      try { signed = !!(window.QAuth && window.QAuth.session && window.QAuth.session()); } catch (e) {}
      if (signed || tries > 120) {
        clearInterval(waitLogin);
        if (signed) { askActivity(); render(); }
      }
    }, 1000);
    /* لما يرجع من شاشة الكاشير بعد أول فاتورة، الكارت يتحدّث */
    setInterval(function () {
      if (document.getElementById('qsCard')) render();
    }, 4000);
  }

  window.QQuickStart = {
    render: render, ask: askActivity, seed: seedDemo, clear: clearDemo, heal: healLegacyDemo,
    state: function () { return { steps: stepsState(), flags: st(), demo: demoTouched() }; },
    reset: function () { setKv(KV, {}); render(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
