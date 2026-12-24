/* QARAR 2 — الفروع + نواقص السوق.
   الفروع: كل فرع بياناته لوحده (موظفين/شغل/مرتبات/نواقص) — المفتاح بيتغير مع الفرع النشط.
   نواقص السوق: «عندك» محسوبة من مخزونك فعليًا. «في السوق» بلاغات يدوية منك — مش مراقبة سوق. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Math.floor(1000 + Math.random() * 9000)); }

  /* ---------- الفروع ---------- */
  function branches() { try { return window.QStore.kv('branches') || []; } catch (e) { return []; } }
  function saveBranches(L) { try { window.QStore.setKv('branches', L); } catch (e) {} }
  function active() { try { return window.QStore.kv('branch') || ''; } catch (e) { return ''; } }
  function setActive(id) { try { window.QStore.setKv('branch', id || ''); } catch (e) {} }
  function activeObj() { var a = active(); return branches().filter(function (b) { return b.id === a; })[0] || null; }
  /* مفتاح التخزين حسب الفرع النشط */
  function key(base) { var a = active(); return a ? base + '@' + a : base; }

  function addBranch(o) {
    var L = branches();
    L.push({ id: uid('BR'), name: o.name, addr: o.addr || '', phone: o.phone || '', type: o.type || 'فرع', manager: o.manager || '', created: today() });
    saveBranches(L);
    return L[L.length - 1];
  }
  /* نفس مصدر شاشة مكسب الموظفين: صافي المرتب بعد الخصومات والإضافات */
  function branchStats(b) {
    var O = null;
    try { O = window.QOps ? window.QOps.loadFor(b.id) : { employees: [], customers: [], work: [] }; } catch (e) { O = { employees: [], customers: [], work: [] }; }
    var emp = (O.employees || []).length;
    var open = (O.work || []).filter(function (w) { return w.status !== 'خلص'; }).length;
    var payroll = 0;
    try { payroll = window.QPay ? window.QPay.netForBranch(b.id) : 0; } catch (e) { payroll = 0; }
    return { employees: emp, customers: (O.customers || []).length, open: open, payroll: payroll };
  }

  function viewBranches() {
    var L = branches(), a = active();
    var cards = L.map(function (b) {
      var s = branchStats(b);
      return '<div class="panel bcard" style="padding:14px;display:flex;flex-direction:column;height:100%"><div style="display:flex;align-items:center;gap:8px"><b style="font-size:14px">' + esc(b.name) + '</b>' +
        (b.id === a ? '<span class="tag ok">الفرع النشط</span>' : '') + '</div>' +
        '<div style="font-size:11.5px;color:var(--dim);margin-top:3px">' + esc(b.addr || 'بدون عنوان') + (b.phone ? ' · ' + esc(b.phone) : '') + '</div>' +
        '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px">' +
        '<div><div class="mono" style="font-size:9.5px;color:var(--dim)">موظفين</div><b class="num">' + fmt(s.employees) + '</b></div>' +
        '<div><div class="mono" style="font-size:9.5px;color:var(--dim)">عملاء</div><b class="num">' + fmt(s.customers) + '</b></div>' +
        '<div><div class="mono" style="font-size:9.5px;color:var(--dim)">شغل مفتوح</div><b class="num">' + fmt(s.open) + '</b></div></div>' +
        '<div style="margin-top:8px;font-size:11.5px;color:var(--text-2)">صافي المرتبات: ' + money(s.payroll) + '</div>' +
        '<div style="margin-top:auto;padding-top:10px;display:flex;gap:6px"><button class="btn sm primary" data-benter="' + b.id + '">ادخل الفرع</button>' +
        '<button class="btn sm" data-bexit="1">كل الفروع</button></div></div>';
    }).join('') || '<div class="panel" style="padding:16px;color:var(--muted)">مفيش فروع مسجلة. ضيف أول فرع من الفورم تحت.</div>';

    var cmp = L.length ? '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>قارن الفروع</h2><div class="spacer"></div><span class="chip">' + fmt(L.length) + ' فرع</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الفرع</th><th>العنوان</th><th>موظفين</th><th>عملاء</th><th>شغل مفتوح</th><th>صافي المرتبات</th><th></th></tr></thead><tbody>' +
      L.map(function (b) { var s = branchStats(b); return '<tr><td><b>' + esc(b.name) + '</b></td><td>' + esc(b.addr || '—') + '</td>' +
        '<td class="num">' + fmt(s.employees) + '</td><td class="num">' + fmt(s.customers) + '</td><td class="num">' + fmt(s.open) + '</td>' +
        '<td class="num">' + money(s.payroll) + '</td><td><button class="btn sm" data-benter="' + b.id + '">ادخل</button></td></tr>'; }).join('') +
      '</tbody></table></div></div>' : '';

    return '<div class="page-head"><div><h1>كل الفروع</h1><div class="desc">كل فرع بموظفينه وعملائه وشغله ومرتباته لوحده — والتبديل من فوق يغيّر كل الشاشات</div></div></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;align-items:stretch">' + cards + '</div>' + cmp +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>فرع جديد</h2><div class="spacer"></div><span class="chip">بيتحفظ فورًا</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px">' +
      '<label><div class="fl">اسم الفرع</div><input class="input" id="bName" placeholder="مثال: فرع إمبابة"></label>' +
      '<label><div class="fl">العنوان</div><input class="input" id="bAddr" placeholder="الشارع / المنطقة"></label>' +
      '<label><div class="fl">التليفون</div><input class="input" id="bPhone" dir="ltr" placeholder="02…"></label>' +
      '<label><div class="fl">المدير</div><input class="input" id="bMgr" placeholder="اسم المسؤول"></label>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn primary" id="bAdd">ضيف الفرع</button></div>' +
      '</div></div>';
  }

  /* ---------- نواقص السوق ---------- */
  function reports() { try { return window.QStore.kv(key('shortages')) || []; } catch (e) { return []; } }
  function saveReports(L) { try { window.QStore.setKv(key('shortages'), L); } catch (e) {} }

  function mine() {
    var D = {};
    try { D = window.QD.load() || {}; } catch (e) {}
    var out = [];
    (D.items || []).forEach(function (i) {
      if ((i.stock || 0) <= 0 || (i.days != null && i.days <= 7)) {
        out.push({ name: i.name, stock: i.stock || 0, days: i.days, cost: i.cost, why: (i.stock || 0) <= 0 ? 'المخزون صفر' : 'يكفي ' + fmt(i.days) + ' يوم' });
      }
    });
    var R = reports();
    out.forEach(function (o) {
      o.asked = R.filter(function (r) { return r.item && o.name.indexOf(r.item) > -1; }).reduce(function (a, r) { return a + (Number(r.asked) || 0); }, 0);
    });
    return out.sort(function (a, b) { return (a.days == null ? 99 : a.days) - (b.days == null ? 99 : b.days); });
  }

  function viewShortages() {
    var M = mine(), R = reports();
    var mineRows = M.length ? M.slice(0, 25).map(function (o) {
      return '<tr><td><b>' + esc(o.name) + '</b></td><td>' + esc(o.why) + '</td>' +
        '<td class="num">' + fmt(o.stock) + '</td>' +
        '<td class="num">' + (o.asked ? fmt(o.asked) + ' طلبوه' : '—') + '</td>' +
        '<td><button class="btn sm" data-srep="' + esc(o.name) + '">بلّغ إنه ناقص في السوق</button></td></tr>';
    }).join('') : '<tr><td colspan="5" style="padding:16px;color:var(--muted)">مفيش نواقص عندك دلوقتي — كل الأصناف فوق حد الخطر.</td></tr>';

    var repRows = R.length ? R.map(function (r) {
      return '<tr><td><b>' + esc(r.item) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.when || '—') + '</div></td>' +
        '<td>' + esc(r.why || '—') + '</td><td>' + esc(r.alt || '—') + '</td>' +
        '<td class="num">' + fmt(r.asked || 0) + '</td><td style="font-size:11px;color:var(--dim)">' + esc(window.QAr ? window.QAr.date(r.ts) : r.ts) + '</td>' +
        '<td><button class="btn sm" data-sdel="' + r.id + '">شيل</button></td></tr>';
    }).join('') : '<tr><td colspan="6" style="padding:16px;color:var(--muted)">مفيش بلاغات.</td></tr>';

    return '<div class="page-head"><div><h1>نواقص السوق</h1><div class="desc">«عندك» محسوبة من مخزونك · «في السوق» بلاغات بتكتبها أنت — مفيش مصدر بيانات سوق أوفلاين، فمش بنقول إننا بنراقب السوق</div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>نواقص عندك (محسوبة من مخزونك)</h2><div class="spacer"></div><span class="chip gold">' + fmt(M.length) + ' صنف</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>ليه ناقص</th><th>المخزون</th><th>ناس طلبته وملقتهوش</th><th></th></tr></thead><tbody>' + mineRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>بلاغات السوق (منك)</h2><div class="spacer"></div>' +
      '<span class="tag warn">بلاغ منك — مش مراقبة سوق</span><span class="chip">' + fmt(R.length) + ' بلاغ</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>ليه ناقص</th><th>البديل</th><th>كام واحد طلبه</th><th>وقت البلاغ</th><th></th></tr></thead><tbody>' + repRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>بلاغ جديد</h2><div class="spacer"></div><span class="chip">بتكتبه بنفسك</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px">' +
      '<label><div class="fl">الصنف</div><input class="input" id="sItem" placeholder="اسم الصنف"></label>' +
      '<label><div class="fl">ليه ناقص</div><input class="input" id="sWhy" placeholder="مثال: المورد وقف التوريد"></label>' +
      '<label><div class="fl">امتى يتوفر</div><input class="input" id="sWhen" placeholder="مثال: الأسبوع الجاي"></label>' +
      '<label><div class="fl">البديل</div><input class="input" id="sAlt" placeholder="اسم البديل"></label>' +
      '<label><div class="fl">كام واحد طلبه وملقهوش</div><input class="input" id="sAsked" inputmode="numeric" placeholder="0"></label>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn primary" id="sAdd">ضيف البلاغ</button></div>' +
      '</div></div>';
  }

  function bindBranches() {
    var b = $('bAdd');
    if (b) b.onclick = function () {
      var nm = ($('bName').value || '').trim();
      if (!nm) { $('bName').focus(); return; }
      addBranch({ name: nm, addr: $('bAddr').value, phone: $('bPhone').value, manager: $('bMgr').value });
      window.__qarar2.go('branches');
    };
    document.querySelectorAll('[data-benter]').forEach(function (x) {
      x.onclick = function () { setActive(this.getAttribute('data-benter')); renderSwitch(); window.__qarar2.go('hub'); };
    });
    document.querySelectorAll('[data-bexit]').forEach(function (x) {
      x.onclick = function () { setActive(''); renderSwitch(); window.__qarar2.go('hub'); };
    });
  }

  function bindShortages() {
    document.querySelectorAll('[data-srep]').forEach(function (x) {
      x.onclick = function () {
        var item = this.getAttribute('data-srep');
        var R = reports();
        R.unshift({ id: uid('S'), item: item, why: 'ناقص عندي', when: '', alt: '', asked: 0, ts: today() });
        saveReports(R);
        window.__qarar2.go('shortages');
      };
    });
    document.querySelectorAll('[data-sdel]').forEach(function (x) {
      x.onclick = function () {
        var id = this.getAttribute('data-sdel');
        saveReports(reports().filter(function (r) { return r.id !== id; }));
        window.__qarar2.go('shortages');
      };
    });
    var a = $('sAdd');
    if (a) a.onclick = function () {
      var nm = ($('sItem').value || '').trim();
      if (!nm) { $('sItem').focus(); return; }
      var R = reports();
      R.unshift({ id: uid('S'), item: nm, why: $('sWhy').value, when: $('sWhen').value, alt: $('sAlt').value, asked: Number($('sAsked').value) || 0, ts: today() });
      saveReports(R);
      window.__qarar2.go('shortages');
    };
  }

  /* ---------- مبدّل الفرع فوق ---------- */
  function renderSwitch() {
    var host = $('branchHost');
    if (!host) return;
    var L = branches(), a = active(), cur = activeObj();
    host.innerHTML = '<select id="branchSel" class="input" aria-label="اختيار الفرع" style="height:30px;font-size:12px;padding:0 8px;min-width:140px">' +
      '<option value="">كل الفروع</option>' +
      L.map(function (b) { return '<option value="' + b.id + '"' + (b.id === a ? ' selected' : '') + '>' + esc(b.name) + '</option>'; }).join('') + '</select>' +
      (cur ? '<span class="chip gold">' + esc(cur.name) + '</span>' : '');
    var sel = $('branchSel');
    if (sel) sel.onchange = function () { setActive(this.value); window.__qarar2.go('hub'); renderSwitch(); };
  }

  window.QBranch = { branches: branches, add: addBranch, active: active, activeObj: activeObj, setActive: setActive, key: key,
    viewBranches: viewBranches, viewShortages: viewShortages, bindBranches: bindBranches, bindShortages: bindShortages,
    renderSwitch: renderSwitch, reports: reports, saveReports: saveReports, mine: mine, branchStats: branchStats };
  document.addEventListener('DOMContentLoaded', function () { renderSwitch(); });
})();
