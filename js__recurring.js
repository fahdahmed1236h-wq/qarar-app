/* QARAR 2 — الفواتير المتكررة (recurring)
   قوالب فواتير شهرية: كل قالب بيتولّد مرة واحدة بس في الشهر، الفاتورة بتتسجل في وحدة الفواتير
   (QInvoices.create) فبتظهر في التقارير واللوحة من نفس المصدر. كل الأرقام من بيانات المستخدم. */
(function () {
  var ROUTE = 'recurring';
  var KEY = 'recurring.v1';
  var OPEN = null;   /* قالب مفتوح للتعديل */

  /* تبديل حساب: قالب مفتوح للتعديل من حساب ما يترسمش ولا يتحفظ في مخزن غيره.
     تصفير ذاكرة بس — صفر كتابة في مخزن الحساب الجديد أثناء التصفير. */
  try { window.addEventListener('qarar:account', function () { OPEN = null; }); } catch (e) {}

  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  function fmt(n) { return (Math.round(num(n)) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function todayIso() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function monthNow() { return todayIso().slice(0, 7); }
  var MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
  function monthLabel(m) { var p = String(m || '').split('-'); var i = Number(p[1]) - 1; return (MONTHS[i] || '') + ' ' + p[0]; }
  function arDate(iso) { try { return window.QAr && window.QAr.date ? window.QAr.date(iso) : String(iso || ''); } catch (e) { return String(iso || ''); } }
  function toast(m) { try { window.QUI.toast(m); } catch (e) {} }
  function go() { try { window.__qarar2.go(ROUTE); } catch (e) {} }
  function audit(t, m) { try { window.QA && window.QA.log && window.QA.log(t, m); } catch (e) {} }
  function uid(p) { return p + '-' + Math.random().toString(36).slice(2, 8).toUpperCase(); }

  /* ===== التخزين ===== */
  function store() {
    var d = null;
    try { d = window.QStore.kv(KEY); } catch (e) {}
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.templates)) d.templates = [];
    if (!d.settings || typeof d.settings !== 'object') d.settings = { auto: true };
    if (d.settings.auto == null) d.settings.auto = true;
    d.templates.forEach(function (t) { if (!t.lastGen || typeof t.lastGen !== 'object') t.lastGen = {}; });
    return d;
  }
  function save(d) { try { window.QStore.setKv(KEY, d); return true; } catch (e) { return false; } }
  function templates() { return store().templates; }

  /* ===== أدوات مساعدة ===== */
  function dayOfMonth(iso) { return Number(String(iso || '').slice(8, 10)) || 1; }
  function isoForDay(month, day) {
    var p = String(month).split('-'), y = Number(p[0]), m = Number(p[1]);
    var last = new Date(y, m, 0).getDate();
    var dd = Math.min(Math.max(1, Number(day) || 1), last);
    return y + '-' + String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }
  function plusDays(iso, n) {
    var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function items() { try { return window.QD.load().items || []; } catch (e) { return []; } }
  function customers() { try { return window.QD.load().customers || []; } catch (e) { return []; } }

  /* ===== توليد الفواتير ===== */
  function alreadyGenerated(t, month) {
    if (t.lastGen && t.lastGen[month]) return t.lastGen[month];
    /* احتياطي: لو الفاتورة اتولدت وعلامة الشهر ضاعت، نشوف مصدرها في سجل الفواتير */
    try {
      var hit = (window.QInvoices.all() || []).filter(function (x) {
        return String(x.source || '').indexOf(t.no) >= 0 && String(x.date || '').slice(0, 7) === month;
      })[0];
      if (hit) return hit.no;
    } catch (e) {}
    return '';
  }
  function generate(month, opts) {
    opts = opts || {};
    month = month || monthNow();
    var d = store(), made = [], skipped = [], failed = [];
    var t = todayIso(), todayMonth = t.slice(0, 7);
    d.templates.forEach(function (tp) {
      if (!tp.active) return;
      if (!opts.force && !tp.auto) return;
      var dueIso = isoForDay(month, tp.day);
      /* الشهر الحالي: ما نتولدش قبل يوم الاستحقاق */
      if (!opts.force && month === todayMonth && dayOfMonth(t) < Number(tp.day || 1)) { skipped.push(tp.name); return; }
      var prev = alreadyGenerated(tp, month);
      if (prev) { skipped.push(tp.name); return; }
      var res = null;
      try {
        res = window.QInvoices.create({
          date: dueIso, due: plusDays(dueIso, 15),
          customer: { name: tp.client || '', phone: tp.phone || '' },
          lines: (tp.lines || []).map(function (l) { return { name: l.name, qty: l.qty, price: l.price, disc: l.disc || 0 }; }),
          taxPct: num(tp.taxPct), discount: num(tp.discount), paid: 0,
          note: 'فاتورة متكررة · ' + tp.name, source: 'متكررة ' + tp.no
        });
      } catch (e) { res = { ok: false, msg: String(e.message || e) }; }
      if (res && res.ok) {
        tp.lastGen[month] = res.invoice.no;
        made.push({ name: tp.name, no: res.invoice.no, total: res.totals.total });
      } else failed.push({ name: tp.name, msg: (res && res.msg) || 'فشل' });
    });
    save(d);
    if (made.length) audit('توليد فواتير متكررة ' + monthLabel(month) + ' · ' + made.length + ' فاتورة', { module: 'recurring' });
    return { ok: true, made: made, skipped: skipped, failed: failed, month: month };
  }
  function autoRun() {
    var d = store();
    if (!d.settings.auto) return { ok: true, made: [], skipped: [], failed: [] };
    return generate(monthNow(), {});
  }

  /* ===== إدارة القوالب ===== */
  function blank() {
    return { id: uid('RC'), no: '', name: '', client: '', phone: '', day: 1, active: true, auto: true,
      lines: [], taxPct: 0, discount: 0, lastGen: {}, createdAt: new Date().toISOString() };
  }
  function upsert(tpl) {
    var d = store();
    if (!tpl.id) tpl.id = uid('RC');
    if (!tpl.no) {
      var mx = 0;
      d.templates.forEach(function (x) { var n = Number(String(x.no || '').replace(/\D/g, '')); if (n > mx) mx = n; });
      tpl.no = 'RC-' + String(mx + 1).padStart(3, '0');
    }
    if (!String(tpl.name || '').trim()) return { ok: false, msg: 'اكتب اسم القالب' };
    if (!(tpl.lines || []).length) return { ok: false, msg: 'ضيف بند واحد على الأقل' };
    var i = -1;
    d.templates.forEach(function (x, k) { if (x.id === tpl.id) i = k; });
    if (i >= 0) d.templates[i] = tpl; else d.templates.push(tpl);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ القالب على الجهاز' };
    audit((i >= 0 ? 'تعديل' : 'إضافة') + ' قالب فاتورة متكررة · ' + tpl.name, { module: 'recurring' });
    return { ok: true, tpl: tpl };
  }
  function remove(id) {
    var d = store();
    d.templates = d.templates.filter(function (x) { return x.id !== id; });
    save(d);
    return { ok: true };
  }
  function toggle(id, field) {
    var d = store(), t = null;
    d.templates.forEach(function (x) { if (x.id === id) t = x; });
    if (!t) return { ok: false, msg: 'القالب مش موجود' };
    t[field || 'active'] = !t[field || 'active'];
    save(d);
    return { ok: true, tpl: t };
  }
  function templateTotal(t) {
    var sub = (t.lines || []).reduce(function (a, l) { return a + r2((num(l.price) - num(l.disc)) * num(l.qty)); }, 0);
    var disc = Math.min(num(t.discount), sub);
    var tax = r2((sub - disc) * num(t.taxPct) / 100);
    return r2(sub - disc + tax);
  }
  function nextDue(t) {
    var m = monthNow(), d = dayOfMonth(todayIso());
    if (Number(t.day) >= d) return isoForDay(m, t.day);
    var p = m.split('-'), y = Number(p[0]), mo = Number(p[1]) + 1;
    if (mo > 12) { mo = 1; y++; }
    return isoForDay(y + '-' + String(mo).padStart(2, '0'), t.day);
  }

  /* ===== الواجهة ===== */
  function injectCss() {
    if (document.getElementById('rcCss')) return;
    var css = '' +
      '#rcRoot .rc-tbl{width:100%;border-collapse:collapse;font-size:13px}' +
      '#rcRoot .rc-tbl th{font-weight:600;color:var(--text-2);text-align:right;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap}' +
      '#rcRoot .rc-tbl td{padding:10px;border-bottom:1px solid var(--line)}' +
      '#rcRoot .rc-num{font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '#rcRoot .rc-kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin:12px 0}' +
      '#rcRoot .rc-kpi{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px}' +
      '#rcRoot .rc-kpi b{display:block;font-size:19px;margin-top:4px;font-variant-numeric:tabular-nums}' +
      '#rcRoot .rc-kpi span{font-size:11.5px;color:var(--text-2)}' +
      '#rcRoot .rc-chip{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;border:1px solid var(--line);color:var(--text-2)}' +
      '#rcRoot .rc-chip.on{border-color:#2f7d4f;color:#5fd08a;background:rgba(47,125,79,.12)}' +
      '#rcRoot .rc-chip.off{border-color:#7d3f3f;color:#e08a8a;background:rgba(125,63,63,.12)}' +
      '#rcRoot .rc-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:10px 0}' +
      '#rcRoot .rc-form{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}' +
      '#rcRoot .rc-line{display:grid;grid-template-columns:1fr 80px 110px 90px 40px;gap:8px;align-items:center;margin-bottom:6px}' +
      '@media(max-width:900px){#rcRoot .rc-form{grid-template-columns:1fr 1fr}#rcRoot .rc-kpis{grid-template-columns:repeat(2,1fr)}}' +
      '@media(max-width:560px){#rcRoot .rc-form{grid-template-columns:1fr}#rcRoot .rc-kpis{grid-template-columns:1fr}#rcRoot .rc-line{grid-template-columns:1fr 60px 90px}}';
    var st = document.createElement('style'); st.id = 'rcCss'; st.textContent = css; document.head.appendChild(st);
  }
  function head() {
    return '<div class="page-head"><div><h1>الفواتير المتكررة</h1>' +
      '<div class="desc">قالب لكل عميل بيتولّد مرة واحدة كل شهر في نفس اليوم، والفاتورة بتتسجل في «فواتير» فبتظهر في التقارير ولوحة المالك من نفس المصدر.</div></div>' +
      '<div class="actions"><button class="btn primary" data-rc="new">قالب جديد</button></div></div>';
  }
  function kpis() {
    var L = templates(), active = L.filter(function (t) { return t.active; });
    var gen = 0;
    L.forEach(function (t) { if (t.lastGen && t.lastGen[monthNow()]) gen++; });
    var monthly = active.reduce(function (a, t) { return a + templateTotal(t); }, 0);
    return '<div class="rc-kpis">' +
      '<div class="rc-kpi"><span>قوالب مفعّلة</span><b>' + fmt(active.length) + '</b></div>' +
      '<div class="rc-kpi"><span>اتولّد الشهر ده</span><b>' + fmt(gen) + '</b></div>' +
      '<div class="rc-kpi"><span>قيمة الشهر المتكررة</span><b>' + money(monthly) + '</b></div>' +
      '<div class="rc-kpi"><span>إجمالي القوالب</span><b>' + fmt(L.length) + '</b></div>' +
      '</div>';
  }
  function table() {
    var L = templates();
    if (!L.length) {
      return '<div class="panel"><div class="panel-head"><b>القوالب</b></div>' +
        '<div style="padding:18px;color:var(--text-2)">مفيش قوالب لسه. اعمل قالب جديد وحدّد العميل والبنود ويوم الشهر، وهيتولّد لوحده كل شهر.</div></div>';
    }
    var rows = L.map(function (t) {
      var gen = t.lastGen && t.lastGen[monthNow()];
      return '<tr><td><b>' + esc(t.name) + '</b><div style="font-size:11px;color:var(--text-2)">' + esc(t.no) + (t.client ? ' · ' + esc(t.client) : '') + '</div></td>' +
        '<td class="rc-num">' + fmt(t.day) + '</td>' +
        '<td class="rc-num">' + money(templateTotal(t)) + '</td>' +
        '<td>' + (gen ? '<span class="rc-chip on">اتولّد · ' + esc(gen) + '</span>' : '<span class="rc-chip">مستحق ' + esc(arDate(nextDue(t))) + '</span>') + '</td>' +
        '<td>' + (t.active ? '<span class="rc-chip on">مفعّل</span>' : '<span class="rc-chip off">موقوف</span>') + '</td>' +
        '<td style="white-space:nowrap"><button class="btn sm ghost" data-rc="gen" data-id="' + esc(t.id) + '">ولّد الآن</button> ' +
        '<button class="btn sm ghost" data-rc="edit" data-id="' + esc(t.id) + '">تعديل</button> ' +
        '<button class="btn sm ghost" data-rc="toggle" data-id="' + esc(t.id) + '">' + (t.active ? 'إيقاف' : 'تشغيل') + '</button> ' +
        '<button class="btn sm ghost" data-rc="del" data-id="' + esc(t.id) + '">حذف</button></td></tr>';
    }).join('');
    return '<div class="panel"><div class="panel-head"><b>القوالب</b><span class="spacer"></span><span class="rc-chip">' + fmt(L.length) + ' قالب</span></div>' +
      '<div class="tbl-wrap"><table class="rc-tbl"><thead><tr><th>القالب</th><th>يوم الشهر</th><th>قيمة الفاتورة</th><th>الشهر الحالي</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }
  function form() {
    var t = OPEN || blank();
    var opts = customers().map(function (c) {
      return '<option value="' + esc(c.name) + '"' + (c.name === t.client ? ' selected' : '') + '>' + esc(c.name) + '</option>';
    }).join('');
    var itemOpts = items().map(function (it) {
      return '<option value="' + esc(it.name) + '">' + esc(it.name) + ' · ' + fmt(it.price) + ' ج</option>';
    }).join('');
    var lines = (t.lines || []).map(function (l, i) {
      return '<div class="rc-line" data-line="' + i + '">' +
        '<select class="input" data-lf="name">' + itemOpts.replace('value="' + esc(l.name) + '"', 'value="' + esc(l.name) + '" selected') + '</select>' +
        '<input class="input" data-lf="qty" inputmode="decimal" value="' + num(l.qty) + '" aria-label="الكمية">' +
        '<input class="input" data-lf="price" inputmode="decimal" value="' + num(l.price) + '" aria-label="السعر">' +
        '<input class="input" data-lf="disc" inputmode="decimal" value="' + num(l.disc) + '" aria-label="خصم">' +
        '<button class="btn sm ghost" data-rc="rmline" data-i="' + i + '" aria-label="احذف البند">✕</button>' +
        '</div>';
    }).join('');
    return '<div class="panel" id="rcForm"><div class="panel-head"><b>' + (OPEN ? 'تعديل قالب' : 'قالب جديد') + '</b></div>' +
      '<div style="padding:12px"><div class="rc-form">' +
      '<label><div class="fl">اسم القالب</div><input class="input" id="rcName" value="' + esc(t.name) + '"></label>' +
      '<label><div class="fl">العميل</div><select class="input" id="rcClient"><option value="">بدون عميل</option>' + opts + '</select></label>' +
      '<label><div class="fl">يوم الشهر (١–٢٨)</div><input class="input" id="rcDay" inputmode="numeric" value="' + num(t.day || 1) + '"></label>' +
      '<label><div class="fl">نسبة الضريبة ٪</div><input class="input" id="rcTax" inputmode="decimal" value="' + num(t.taxPct) + '"></label>' +
      '<label><div class="fl">خصم على الفاتورة (ج)</div><input class="input" id="rcDisc" inputmode="decimal" value="' + num(t.discount) + '"></label>' +
      '<label><div class="fl">توليد تلقائي</div><select class="input" id="rcAuto"><option value="1"' + (t.auto ? ' selected' : '') + '>مفتوح</option><option value="0"' + (t.auto ? '' : ' selected') + '>مقفول</option></select></label>' +
      '</div>' +
      '<div style="margin:14px 0 6px;font-size:12px;color:var(--text-2)">بنود الفاتورة</div>' +
      '<div id="rcLines">' + lines + '</div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn sm ghost" data-rc="addline">ضيف بند</button>' +
      '<span class="spacer"></span><button class="btn sm ghost" data-rc="cancel">إلغاء</button>' +
      '<button class="btn sm primary" data-rc="save">حفظ القالب</button></div>' +
      '</div></div>';
  }
  function render() {
    injectCss();
    return '<div id="rcRoot">' + head() + kpis() + (OPEN ? form() : '') + table() +
      '<div class="qm-note" style="margin-top:12px">التوليد بيشتغل مرة واحدة لكل قالب في الشهر — لو ولّدت نفس الشهر مرتين مش هتتكرر الفاتورة. الفاتورة بتتسجل في «فواتير» وبتتحسب في التقارير واللوحة مرة واحدة.</div></div>';
  }

  /* قراءة القالب من الفورم */
  function readForm() {
    var t = OPEN ? JSON.parse(JSON.stringify(OPEN)) : blank();
    t.name = (document.getElementById('rcName') || {}).value || '';
    t.client = (document.getElementById('rcClient') || {}).value || '';
    t.day = Math.min(28, Math.max(1, num((document.getElementById('rcDay') || {}).value) || 1));
    t.taxPct = num((document.getElementById('rcTax') || {}).value);
    t.discount = num((document.getElementById('rcDisc') || {}).value);
    t.auto = ((document.getElementById('rcAuto') || {}).value || '1') === '1';
    var host = document.getElementById('rcLines');
    var lines = [];
    if (host) {
      Array.prototype.forEach.call(host.querySelectorAll('.rc-line'), function (row) {
        var g = function (k) { var el = row.querySelector('[data-lf="' + k + '"]'); return el ? el.value : ''; };
        var name = String(g('name') || '').trim();
        var qty = num(g('qty')), price = num(g('price'));
        if (!name || !(qty > 0)) return;
        lines.push({ name: name, qty: qty, price: price, disc: num(g('disc')) });
      });
    }
    t.lines = lines;
    return t;
  }

  function install() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-rc]') : null;
      if (!el) return;
      if (!document.getElementById('rcRoot')) return;
      e.preventDefault(); e.stopPropagation();
      var act = el.getAttribute('data-rc'), id = el.getAttribute('data-id');
      if (act === 'new') { OPEN = blank(); go(); return; }
      if (act === 'cancel') { OPEN = null; go(); return; }
      if (act === 'edit') {
        templates().forEach(function (t) { if (t.id === id) OPEN = JSON.parse(JSON.stringify(t)); });
        go(); return;
      }
      if (act === 'save') {
        var r = upsert(readForm());
        if (!r.ok) { toast(r.msg); return; }
        OPEN = null; toast('القالب اتحفظ'); go(); return;
      }
      if (act === 'addline') {
        var host = document.getElementById('rcLines');
        if (!host) return;
        var first = items()[0];
        var div = document.createElement('div');
        div.className = 'rc-line';
        div.innerHTML = '<select class="input" data-lf="name">' + items().map(function (it) {
          return '<option value="' + esc(it.name) + '">' + esc(it.name) + ' · ' + fmt(it.price) + ' ج</option>';
        }).join('') + '</select>' +
          '<input class="input" data-lf="qty" inputmode="decimal" value="1" aria-label="الكمية">' +
          '<input class="input" data-lf="price" inputmode="decimal" value="' + (first ? num(first.price) : 0) + '" aria-label="السعر">' +
          '<input class="input" data-lf="disc" inputmode="decimal" value="0" aria-label="خصم">' +
          '<button class="btn sm ghost" data-rc="rmline" aria-label="احذف البند">✕</button>';
        host.appendChild(div);
        return;
      }
      if (act === 'rmline') { var row = el.closest('.rc-line'); if (row) row.remove(); return; }
      if (act === 'toggle') { var tg = toggle(id, 'active'); toast(tg.ok ? (tg.tpl.active ? 'القالب اتفعّل' : 'القالب اتوقف') : tg.msg); go(); return; }
      if (act === 'del') {
        if (!window.confirm('تحذف القالب؟ الفواتير اللي اتولدت بتفضل في السجل.')) return;
        remove(id); toast('القالب اتمسح'); go(); return;
      }
      if (act === 'gen') {
        var t = null;
        templates().forEach(function (x) { if (x.id === id) t = x; });
        if (!t) return;
        var d = store(), idx = d.templates.map(function (x) { return x.id; }).indexOf(id);
        if (idx < 0) return;
        var one = d.templates[idx];
        one.active = true;
        save(d);
        var res = generate(monthNow(), { force: true });
        if (res.made.length) toast('اتولدت فاتورة ' + res.made[0].no + ' بـ' + money(res.made[0].total));
        else toast(res.failed.length ? res.failed[0].msg : 'الفاتورة متولدة بالفعل الشهر ده');
        go(); return;
      }
    }, true);
    /* تحديث السعر لما يختار صنف في الفورم */
    document.addEventListener('change', function (e) {
      var el = e.target;
      if (!el || !el.getAttribute || el.getAttribute('data-lf') !== 'name') return;
      if (!document.getElementById('rcRoot')) return;
      var row = el.closest('.rc-line');
      var it = items().filter(function (x) { return x.name === el.value; })[0];
      if (row && it) { var p = row.querySelector('[data-lf="price"]'); if (p) p.value = num(it.price); }
    }, true);
  }

  window.QRecurring = {
    ROUTE: ROUTE, render: render, generate: generate, autoRun: autoRun, templates: templates,
    upsert: upsert, remove: remove, toggle: toggle, total: templateTotal, nextDue: nextDue
  };

  function reg() {
    if (!window.QShell || !window.QShell.registerScreen) return false;
    window.QShell.registerScreen(ROUTE, { label: 'الفواتير المتكررة', group: 'الفلوس', icon: 'money', render: render });
    return true;
  }
  if (!reg()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reg);
    else setTimeout(reg, 400);
  }
  install();
  /* تشغيل التوليد التلقائي بعد تحميل التطبيق */
  function boot() { try { autoRun(); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1200); });
  else setTimeout(boot, 1200);
})();
