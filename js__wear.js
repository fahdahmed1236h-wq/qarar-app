/* QARAR 2 — محل الملابس: موديلات بمقاسات وألوان، بيع، استبدال ومرتجع، وتقارير بالمقاس.
   كل رقم محسوب من مخزونك ومبيعاتك. بيانات البداية موسومة إنها بداية وتتعدل. */
(function () {
  var KEY = 'wear';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  var SIZES = ['S', 'M', 'L', 'XL', 'XXL'];

  function blank() { return { settings: { name: 'محل ستايل', phone: '0235556666', addr: 'شارع العشرين — فيصل', deadDays: 60, lowQty: 2 }, seeded: false, models: [], sales: [], log: [] }; }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.models = p.models || []; p.sales = p.sales || []; p.log = p.log || [];
    if (!p.seeded) { seed(p); p.seeded = true; save(p); }
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function seed(p) {
    var M = [
      ['قميص كلاسيك', 'قمصان', 'قطن', 'صيف', 450, 210, ['أبيض', 'أزرق'], [4, 6, 5, 3, 1]],
      ['تيشيرت أوفرسايز', 'تيشيرتات', 'قطن', 'صيف', 320, 140, ['أسود', 'أوف وايت'], [6, 8, 7, 4, 2]],
      ['بنطلون جينز', 'بناطيل', 'دنيم', 'كل المواسم', 750, 380, ['أزرق غامق', 'أزرق فاتح'], [2, 4, 6, 4, 2]],
      ['فستان سواريه', 'فساتين', 'شيفون', 'صيف', 1200, 620, ['نبيتي', 'أسود'], [1, 2, 3, 2, 1]],
      ['بلوزة ساتان', 'بلوزات', 'ساتان', 'كل المواسم', 520, 240, ['بيج', 'وردي'], [3, 5, 4, 2, 0]],
      ['جاكيت جلد', 'جاكيتات', 'جلد صناعي', 'شتا', 1450, 780, ['أسود', 'بني'], [0, 1, 2, 2, 1]],
      ['تونيك كتان', 'تونيكات', 'كتان', 'صيف', 380, 175, ['لبني', 'أخضر'], [5, 6, 4, 3, 1]],
      ['بنطلون قماش', 'بناطيل', 'قماش', 'كل المواسم', 620, 300, ['رمادي', 'كحلي'], [3, 4, 5, 3, 2]],
      ['هودي قطن', 'سويترات', 'قطن مبطن', 'شتا', 680, 320, ['رمادي', 'أسود'], [2, 3, 4, 3, 1]],
      ['عباية سادة', 'عبايات', 'كريبي', 'كل المواسم', 900, 430, ['أسود', 'كحلي'], [2, 3, 4, 2, 1]]
    ];
    M.forEach(function (m, i) {
      var variants = [];
      m[6].forEach(function (color, ci) {
        m[7].forEach(function (q, si) {
          if (q === 0) return;
          variants.push({ id: 'V' + (i + 1) + '-' + ci + si, size: SIZES[si], color: color, qty: q });
        });
      });
      p.models.push({ id: 'MD-' + ('00' + (i + 1)).slice(-3), name: m[0], cat: m[1], fabric: m[2], season: m[3],
        price: m[4], cost: m[5], variants: variants, active: true, added: today() });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بيانات بداية المحل: ' + p.models.length + ' موديل بمقاساتهم — عدّلها من المخزون' });
  }

  /* ---------- حسابات ---------- */
  function qtyOf(m) { return (m.variants || []).reduce(function (a, v) { return a + (v.qty || 0); }, 0); }
  function sizeQty(m, size) { return (m.variants || []).filter(function (v) { return v.size === size; }).reduce(function (a, v) { return a + (v.qty || 0); }, 0); }
  function lastSaleOf(p, modelId) {
    var best = null;
    p.sales.forEach(function (s) {
      if (s.status === 'مرتجع') return;
      (s.lines || []).forEach(function (l) { if (l.modelId === modelId && (!best || s.ts > best)) best = s.ts; });
    });
    return best;
  }
  function deadModels(p) {
    var cut = new Date(); cut.setDate(cut.getDate() - (p.settings.deadDays || 60));
    return p.models.filter(function (m) {
      if (qtyOf(m) <= 0) return false;
      var added = m.added ? new Date(m.added) : null;
      if (!added || added > cut) return false;
      var l = lastSaleOf(p, m.id);
      return !l || new Date(l) < cut;
    });
  }
  function singleSizes(p) {
    var out = [];
    p.models.forEach(function (m) { (m.variants || []).forEach(function (v) { if (v.qty === 1) out.push({ model: m, v: v }); }); });
    return out;
  }
  function sizeSales(p) {
    var by = {};
    SIZES.forEach(function (s) { by[s] = 0; });
    p.sales.forEach(function (s) {
      if (s.status === 'مرتجع') return;
      (s.lines || []).forEach(function (l) { by[l.size] = (by[l.size] || 0) + l.qty; });
    });
    return by;
  }

  function stats() {
    var p = load(), d0 = today(), m0 = d0.slice(0, 7);
    var ok = p.sales.filter(function (s) { return s.status !== 'مرتجع'; });
    var td = ok.filter(function (s) { return (s.ts || '').slice(0, 10) === d0; });
    var mo = ok.filter(function (s) { return (s.ts || '').slice(0, 7) === m0; });
    function sum(L, k) { return L.reduce(function (a, s) { return a + (s[k] || 0); }, 0); }
    var units = p.models.reduce(function (a, m) { return a + qtyOf(m); }, 0);
    var value = p.models.reduce(function (a, m) { return a + qtyOf(m) * m.cost; }, 0);
    var rets = p.sales.filter(function (s) { return (s.returnedTotal || 0) > 0; });
    return {
      models: p.models.length, units: units, stockValue: value,
      todayCount: td.length, todayTotal: sum(td, 'total'), todayCost: sum(td, 'cost'),
      monthCount: mo.length, monthTotal: sum(mo, 'total'), monthCost: sum(mo, 'cost'),
      singles: singleSizes(p).length, dead: deadModels(p).length,
      returns: rets.length, returnValue: rets.reduce(function (a, s) { return a + (s.returnedTotal || 0); }, 0), settings: p.settings
    };
  }

  function rules() {
    var p = load(), out = [];
    var sg = singleSizes(p);
    if (sg.length) out.push({ t: 'مقاسات فردية: ' + fmt(sg.length), d: 'آخر قطعة في مقاسها (مثال: ' + sg[0].model.name + ' — ' + sg[0].v.size + ') — اعرضها في ركن المقاسات الفردية بدل ما تقعد', c: 'orange', go: 'wear-stock' });
    var dead = deadModels(p);
    if (dead.length) out.push({ t: 'موديلات واقفة: ' + fmt(dead.length), d: 'من غير بيع من ' + fmt(p.settings.deadDays) + ' يوم · قيمة ' + money(dead.reduce(function (a, m) { return a + qtyOf(m) * m.cost; }, 0)) + ' — خصم على الموديل', c: 'orange', go: 'wear-report' });
    var by = sizeSales(p), best = Object.keys(by).sort(function (a, b) { return by[b] - by[a]; })[0];
    if (best && by[best] > 0) out.push({ t: 'أكتر مقاس بيتباع: ' + best, d: fmt(by[best]) + ' قطعة من فواتيرك — زوّد طلبه في الموديلات الجديدة', c: 'green', go: 'wear-report' });
    var empty = p.models.filter(function (m) { return qtyOf(m) === 0; });
    if (empty.length) out.push({ t: 'موديلات خلصت: ' + fmt(empty.length), d: 'مفيش ولا مقاس متاح (مثال: ' + empty[0].name + ') — اطلب أو وقّف الموديل', c: 'red', go: 'wear-stock' });
    if (!out.length) out.push({ t: 'الدنيا مظبوطة', d: 'مفيش مقاس فردي ولا موديل واقف', c: 'green', go: 'wear-stock' });
    return out;
  }

  /* ---------- السلة ---------- */
  function cart() { window.__wc = window.__wc || []; return window.__wc; }
  function addVariant(modelId, variantId) {
    var p = load(), m = p.models.filter(function (x) { return x.id === modelId; })[0];
    if (!m) return;
    var v = (m.variants || []).filter(function (x) { return x.id === variantId; })[0];
    if (!v || v.qty <= 0) return;
    var c = cart(), l = c.filter(function (x) { return x.variantId === variantId; })[0];
    if (l) { if (l.qty < v.qty) l.qty++; } else c.push({ modelId: m.id, variantId: v.id, name: m.name, size: v.size, color: v.color, price: m.price, cost: m.cost, qty: 1, max: v.qty });
    paintCart();
  }
  function paintCart() {
    var host = $('wCart'); if (!host) return;
    var C = cart();
    if (!C.length) { host.innerHTML = '<div style="padding:16px;color:var(--muted);font-size:12.5px">الفاتورة فاضية — اختار موديل وبعده المقاس واللون.</div>'; paintTot(); return; }
    host.innerHTML = C.map(function (l, i) {
      return '<div style="display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--border)">' +
        '<div style="flex:1"><b style="font-size:12.5px">' + esc(l.name) + '</b><div style="font-size:10.5px;color:var(--dim)">مقاس ' + esc(l.size) + ' · ' + esc(l.color) + ' · ' + money(l.price) + '</div></div>' +
        '<input class="input" data-wq="' + i + '" value="' + l.qty + '" inputmode="numeric" style="width:58px;text-align:center;padding:6px">' +
        '<span class="mono" style="font-size:11.5px;color:var(--gold);min-width:58px;text-align:left">' + money(l.price * l.qty) + '</span>' +
        '<button class="btn sm" data-wdel="' + i + '">شيل</button></div>';
    }).join('');
    paintTot();
    host.querySelectorAll('[data-wdel]').forEach(function (b) { b.onclick = function () { cart().splice(Number(this.getAttribute('data-wdel')), 1); paintCart(); }; });
    host.querySelectorAll('[data-wq]').forEach(function (b) {
      b.onchange = function () {
        var i = Number(this.getAttribute('data-wq'));
        cart()[i].qty = Math.max(1, Math.min(Number(this.value) || 1, cart()[i].max || 1));
        paintCart();
      };
    });
  }
  function cartTotal() { return cart().reduce(function (a, l) { return a + l.price * l.qty; }, 0); }
  function cartCost() { return cart().reduce(function (a, l) { return a + l.cost * l.qty; }, 0); }
  function paintTot() {
    var t = $('wTotal'); if (t) t.textContent = money(cartTotal());
    var c = $('wCount'); if (c) c.textContent = fmt(cart().reduce(function (a, l) { return a + l.qty; }, 0)) + ' قطعة';
  }

  function checkout() {
    var p = load(), C = cart();
    if (!C.length) return { ok: false, msg: 'الفاتورة فاضية' };
    var bad = C.filter(function (l) {
      var m = p.models.filter(function (x) { return x.id === l.modelId; })[0];
      var v = m ? (m.variants || []).filter(function (x) { return x.id === l.variantId; })[0] : null;
      return !v || v.qty < l.qty;
    });
    if (bad.length) return { ok: false, msg: 'الكمية مش متاحة: ' + bad[0].name };
    C.forEach(function (l) {
      var m = p.models.filter(function (x) { return x.id === l.modelId; })[0];
      var v = (m.variants || []).filter(function (x) { return x.id === l.variantId; })[0];
      v.qty -= l.qty;
    });
    var total = cartTotal(), paid = Number(($('wPaid') || {}).value || total);
    if (!isFinite(paid) || paid < 0) paid = total;
    var sale = { id: uid('SL'), ts: new Date().toISOString(), status: 'تم',
      lines: C.map(function (l) { return { modelId: l.modelId, variantId: l.variantId, name: l.name, size: l.size, color: l.color, qty: l.qty, price: l.price, cost: l.cost }; }),
      total: total, cost: cartCost(), paid: Math.min(paid, total),
      customer: (($('wCust') || {}).value || '').trim() || 'عميل نقدي', phone: (($('wPhone') || {}).value || '').trim() };
    p.sales.push(sale);
    p.log.push({ ts: sale.ts, txt: 'بيع ' + sale.id + ' — ' + money(sale.total) + ' — ' + sale.customer });
    save(p);
    window.__wc = [];
    return { ok: true, sale: sale };
  }

  /* ---------- استبدال ومرتجع ---------- */
  function returnLine(saleId, lineIdx, mode) {
    var p = load(), s = p.sales.filter(function (x) { return x.id === saleId; })[0];
    if (!s) return;
    var l = s.lines[lineIdx];
    if (!l) return;
    var m = p.models.filter(function (x) { return x.id === l.modelId; })[0];
    var v = m ? (m.variants || []).filter(function (x) { return x.id === l.variantId; })[0] : null;
    if (v) v.qty += l.qty;
    s.returnedTotal = (s.returnedTotal || 0) + l.price * l.qty;
    s.status = s.lines.length > 1 ? 'مرتجع جزئي' : 'مرتجع';
    s.returnedAt = new Date().toISOString();
    s.returnMode = mode;
    s.lines.splice(lineIdx, 1);
    if (!s.lines.length) s.total = 0;
    else s.total = s.lines.reduce(function (a, x) { return a + x.price * x.qty; }, 0);
    p.log.push({ ts: s.returnedAt, txt: (mode === 'استبدال' ? 'استبدال ' : 'مرتجع ') + s.id + ' — ' + l.name + ' مقاس ' + l.size });
    save(p);
  }

  /* ---------- الشاشات ---------- */
  function head(t, d, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + d + '</div></div><div style="display:flex;gap:8px;align-items:center">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }

  function viewSell() {
    var p = load(), S = stats();
    var picked = window.__wModel || '';
    var models = p.models.filter(function (m) { return m.active; });
    var cards = models.map(function (m) {
      var q = qtyOf(m);
      return '<div class="panel" data-wmodel="' + esc(m.id) + '" style="padding:10px 12px;cursor:pointer;border-color:' + (picked === m.id ? 'rgba(216,183,120,.6)' : 'var(--line)') + '">' +
        '<div style="display:flex;justify-content:space-between;gap:6px"><b style="font-size:12.5px">' + esc(m.name) + '</b><b class="num" style="color:var(--gold);font-size:12.5px">' + money(m.price) + '</b></div>' +
        '<div style="font-size:10.5px;color:var(--dim);margin-top:3px">' + esc(m.cat) + ' · ' + esc(m.fabric) + ' · ' + esc(m.season) + '</div>' +
        '<div style="margin-top:7px"><span class="tag ' + (q === 0 ? 'bad' : (q <= 2 ? 'warn' : 'ok')) + '">' + (q === 0 ? 'خلص' : fmt(q) + ' قطعة') + '</span></div></div>';
    }).join('');

    var vm = p.models.filter(function (m) { return m.id === picked; })[0];
    var picker = '';
    if (vm) {
      var colors = [];
      (vm.variants || []).forEach(function (v) { if (colors.indexOf(v.color) < 0) colors.push(v.color); });
      picker = '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>' + esc(vm.name) + ' — اختار المقاس واللون</h2><div class="spacer"></div>' +
        '<span class="chip">' + fmt(qtyOf(vm)) + ' قطعة</span></div><div style="padding:12px 14px">' +
        colors.map(function (c) {
          return '<div style="margin-bottom:10px"><div style="font-size:11.5px;color:var(--dim);margin-bottom:6px">' + esc(c) + '</div>' +
            '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
            (vm.variants || []).filter(function (v) { return v.color === c; }).map(function (v) {
              return '<button class="btn sm' + (v.qty <= 0 ? '' : '') + '" data-wadd="' + esc(vm.id) + '|' + esc(v.id) + '"' + (v.qty <= 0 ? ' disabled' : '') + '>' +
                esc(v.size) + (v.qty > 0 ? ' · ' + fmt(v.qty) : ' · خلص') + '</button>';
            }).join('') + '</div></div>';
        }).join('') + '</div></div>';
    }

    return head('المحل — البيع', 'اختار الموديل، وبعده المقاس واللون. الكمية بتتخصم من المقاس نفسه مش من الموديل كله.',
      '<button class="btn" data-go="wear-stock">المخزون</button><button class="btn primary" data-go="wear-return">استبدال ومرتجع</button>',
      '<span class="chip gold">' + esc(p.settings.name) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات النهارده', money(S.todayTotal), fmt(S.todayCount) + ' فاتورة', S.todayTotal ? 'gold' : '') +
      kpi('مكسب النهارده', money(S.todayTotal - S.todayCost), 'بيع ناقص تكلفة', (S.todayTotal - S.todayCost) > 0 ? 'green' : '') +
      kpi('قطع في المخزون', fmt(S.units), fmt(S.models) + ' موديل · قيمة ' + money(S.stockValue), 'blue') +
      kpi('مقاسات فردية', fmt(S.singles), S.singles ? 'آخر قطعة في مقاسها' : 'مفيش', S.singles ? 'orange' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div>' + picker + '<div class="panel" style="margin-top:' + (picker ? '12px' : '0') + '"><div class="panel-head"><h2>الموديلات</h2><div class="spacer"></div><span class="chip">' + fmt(models.length) + ' موديل</span></div>' +
      '<div style="padding:12px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;max-height:420px;overflow:auto">' + cards + '</div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>الفاتورة</h2><div class="spacer"></div><span class="chip gold" id="wCount">0 قطعة</span></div>' +
      '<div id="wCart"></div>' +
      '<div style="padding:12px 14px;border-top:1px solid var(--line)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><span style="font-size:12px;color:var(--muted)">الإجمالي</span><b class="num" id="wTotal" style="font-size:20px;color:var(--gold)">0 ج</b></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
      '<label><div class="fl">العميل</div><input class="input" id="wCust" placeholder="اسم العميل (اختياري)"></label>' +
      '<label><div class="fl">التليفون</div><input class="input" id="wPhone" dir="ltr" placeholder="01…"></label>' +
      '<label><div class="fl">المدفوع</div><input class="input" id="wPaid" inputmode="decimal" placeholder="فاضي = كاش كامل"></label></div>' +
      '<button class="btn primary" id="wCheckout" style="margin-top:10px">تم البيع</button>' +
      '<div id="wMsg" style="font-size:11.5px;color:var(--muted);margin-top:8px;min-height:16px"></div></div></div></div>';
  }

  function viewStock() {
    var p = load(), S = stats();
    var tab = window.__wTab || 'all';
    var rows = [];
    p.models.forEach(function (m) {
      (m.variants || []).forEach(function (v) {
        rows.push({ m: m, v: v });
      });
    });
    if (tab === 'single') rows = rows.filter(function (r) { return r.v.qty === 1; });
    if (tab === 'out') rows = rows.filter(function (r) { return r.v.qty <= 0; });
    if (tab === 'low') rows = rows.filter(function (r) { return r.v.qty > 0 && r.v.qty <= p.settings.lowQty; });
    rows.sort(function (a, b) { return (a.m.name + a.v.color).localeCompare(b.m.name + b.v.color, 'ar') || SIZES.indexOf(a.v.size) - SIZES.indexOf(b.v.size); });

    var body = rows.map(function (r) {
      return '<tr><td><b>' + esc(r.m.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.m.cat) + ' · ' + esc(r.m.fabric) + '</div></td>' +
        '<td><b class="mono">' + esc(r.v.size) + '</b></td><td>' + esc(r.v.color) + '</td>' +
        '<td class="num" style="color:' + (r.v.qty <= 0 ? 'var(--red)' : (r.v.qty <= p.settings.lowQty ? 'var(--orange)' : 'inherit')) + '">' + fmt(r.v.qty) + '</td>' +
        '<td class="num">' + money(r.m.price) + '</td><td class="num">' + money(r.m.cost) + '</td>' +
        '<td><button class="btn sm" data-wedit="' + esc(r.m.id) + '|' + esc(r.v.id) + '">عدّل</button></td></tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--muted)">مفيش صفوف في التصنيف ده.</td></tr>';

    var chips = [['all', 'الكل'], ['low', 'قرب يخلص'], ['single', 'مقاسات فردية'], ['out', 'خلص']]
      .map(function (c) { return '<button class="btn sm' + (tab === c[0] ? ' primary' : '') + '" data-wtab="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join(' ');

    var grid = SIZES.map(function (s) {
      var q = p.models.reduce(function (a, m) { return a + sizeQty(m, s); }, 0);
      return '<div><div class="mono" style="font-size:10px;color:var(--dim)">' + s + '</div><b class="num">' + fmt(q) + '</b></div>';
    }).join('');

    return head('المخزون بالمقاسات', 'كل موديل متقسّم مقاس ولون — عشان تعرف إيه اللي ناقص فعلًا.',
      '<button class="btn" data-go="wear">رجع للبيع</button>', '<span class="chip gold">' + fmt(S.units) + ' قطعة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('قيمة المخزون', money(S.stockValue), 'بتكلفة الشراء', 'blue') +
      kpi('موديلات', fmt(S.models), fmt(S.units) + ' قطعة', 'gold') +
      kpi('مقاسات فردية', fmt(S.singles), 'آخر قطعة في مقاسها', S.singles ? 'orange' : 'green') +
      kpi('موديلات واقفة', fmt(S.dead), 'من غير بيع ' + fmt(p.settings.deadDays) + ' يوم', S.dead ? 'orange' : 'green') + '</div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>توزيع المقاسات</h2><div class="spacer"></div><span class="chip">قطع</span></div>' +
      '<div style="padding:12px 14px;display:grid;grid-template-columns:repeat(5,1fr);gap:10px;text-align:center">' + grid + '</div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>كل المقاسات</h2><div class="spacer"></div><span class="chip">' + fmt(rows.length) + ' صف</span></div>' +
      '<div style="padding:12px 14px;border-bottom:1px solid var(--line);display:flex;gap:6px;flex-wrap:wrap">' + chips + '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الموديل</th><th>المقاس</th><th>اللون</th><th>الكمية</th><th>السعر</th><th>التكلفة</th><th></th></tr></thead><tbody>' + body + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ضيف موديل</h2><div class="spacer"></div><span class="chip">بيتحفظ فورًا</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px">' +
      '<label><div class="fl">اسم الموديل</div><input class="input" id="mName" placeholder="مثال: قميص كتان"></label>' +
      '<label><div class="fl">التصنيف</div><input class="input" id="mCat" placeholder="قمصان"></label>' +
      '<label><div class="fl">الخامة</div><input class="input" id="mFab" placeholder="قطن"></label>' +
      '<label><div class="fl">الموسم</div><input class="input" id="mSeason" placeholder="صيف"></label>' +
      '<label><div class="fl">السعر</div><input class="input" id="mPrice" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">التكلفة</div><input class="input" id="mCost" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">الألوان (بفاصلة)</div><input class="input" id="mColors" placeholder="أبيض, أزرق"></label>' +
      '<label><div class="fl">كمية لكل مقاس (بفاصلة S,M,L,XL,XXL)</div><input class="input" id="mQty" placeholder="2,3,3,2,1"></label>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn primary" id="mAdd">ضيف الموديل</button></div></div></div>';
  }

  function viewReturn() {
    var p = load();
    var sales = p.sales.slice().reverse().slice(0, 12);
    var rows = sales.length ? sales.map(function (s) {
      return '<tr><td class="mono" style="font-size:11px">' + esc(s.id) + '</td><td>' + esc(s.customer) + '</td>' +
        '<td style="font-size:11px;color:var(--dim)">' + esc(window.QAr ? window.QAr.date(s.ts) : '') + '</td>' +
        '<td class="num">' + money(s.total) + '</td>' +
        '<td><span class="tag ' + (s.status === 'تم' ? 'ok' : 'warn') + '">' + esc(s.status) + '</span></td>' +
        '<td>' + (s.status === 'مرتجع' ? '—' : s.lines.map(function (l, i) {
          return '<button class="btn sm" data-wret="' + esc(s.id) + '|' + i + '">' + esc(l.name) + ' ' + esc(l.size) + ' ← رجّع</button>';
        }).join(' ')) + '</td></tr>';
    }).join('') : '<tr><td colspan="6" style="padding:16px;color:var(--muted)">مفيش فواتير لسه.</td></tr>';

    return head('استبدال ومرتجع', 'القطعة بترجع للمقاس بتاعها في المخزون، والفاتورة بتتعدّل. الاستبدال = رجّع القديم وبيع الجديد في نفس الوقت.',
      '<button class="btn" data-go="wear">رجع للبيع</button>', '<span class="chip gold">' + fmt(stats().returns) + ' مرتجع</span>') +
      '<div class="panel"><div class="panel-head"><h2>آخر الفواتير</h2><div class="spacer"></div><span class="chip">' + fmt(p.sales.length) + ' فاتورة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>رقم</th><th>العميل</th><th>التاريخ</th><th>الإجمالي</th><th>الحالة</th><th>رجّع قطعة</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '<div style="padding:14px;font-size:11.5px;color:var(--dim)">ملاحظة: المرتجع بيرجّع القطعة للمخزون وبيخصمها من إجمالي الفاتورة. مفيش رد فلوس تلقائي — التحصيل والرد بيتسجلوا في «الفلوس».</div>';
  }

  function viewReport() {
    var p = load(), S = stats();
    var by = sizeSales(p);
    var maxS = Math.max.apply(null, SIZES.map(function (s) { return by[s] || 0; }).concat([1]));
    var sizeHtml = SIZES.map(function (s) {
      return '<div style="padding:8px 14px;border-top:1px solid var(--border)"><div style="display:flex;justify-content:space-between;font-size:12px"><b>' + s + '</b><span class="num">' + fmt(by[s] || 0) + ' قطعة</span></div>' +
        '<div style="height:6px;background:var(--surface-2);border-radius:4px;margin-top:6px"><div style="height:6px;width:' + Math.round((by[s] || 0) / maxS * 100) + '%;background:var(--gold);border-radius:4px"></div></div></div>';
    }).join('');
    var byCat = {};
    p.sales.forEach(function (s) {
      if (s.status === 'مرتجع') return;
      s.lines.forEach(function (l) {
        var m = p.models.filter(function (x) { return x.id === l.modelId; })[0];
        var c = m ? m.cat : 'غير معروف';
        byCat[c] = (byCat[c] || 0) + l.qty * l.price;
      });
    });
    var catHtml = Object.keys(byCat).length ? Object.keys(byCat).sort(function (a, b) { return byCat[b] - byCat[a]; }).map(function (k) {
      return '<div style="display:flex;justify-content:space-between;padding:9px 14px;border-top:1px solid var(--border);font-size:12px"><span>' + esc(k) + '</span><b class="num">' + money(byCat[k]) + '</b></div>';
    }).join('') : '<div style="padding:16px;color:var(--muted)">مفيش مبيعات مسجلة.</div>';
    var dead = deadModels(p);
    var deadHtml = dead.length ? dead.map(function (m) {
      return '<tr><td><b>' + esc(m.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(m.cat) + '</div></td><td class="num">' + fmt(qtyOf(m)) + '</td>' +
        '<td class="num">' + money(qtyOf(m) * m.cost) + '</td><td style="font-size:11px;color:var(--dim)">' + esc(lastSaleOf(p, m.id) ? 'آخر بيع ' + (window.QAr ? window.QAr.date(lastSaleOf(p, m.id)) : '') : 'مفيش بيع مسجل') + '</td></tr>';
    }).join('') : '<tr><td colspan="4" style="padding:16px;color:var(--muted)">مفيش موديلات واقفة — مفيش موديل عدّى عليه ' + fmt(p.settings.deadDays || 60) + ' يوم من غير بيع (الموديلات الجديدة لسه في المدة).</td></tr>';

    return head('تقارير المحل', 'مقاسات وأصناف ومرتجعات — كله من فواتيرك.', '<button class="btn" data-go="wear">رجع للبيع</button>', '<span class="chip">' + fmt(S.monthCount) + ' فاتورة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات الشهر', money(S.monthTotal), fmt(S.monthCount) + ' فاتورة', 'gold') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), S.monthTotal ? 'هامش ' + fmt(Math.round((S.monthTotal - S.monthCost) / S.monthTotal * 100)) + '%' : 'مفيش مبيعات', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('مرتجعات', money(S.returnValue), fmt(S.returns) + ' فاتورة مرتجع', S.returns ? 'orange' : 'green') +
      kpi('متوسط الفاتورة', money(S.monthCount ? S.monthTotal / S.monthCount : 0), 'من ' + fmt(S.monthCount) + ' فاتورة', 'blue') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>المقاسات اللي بتتباع</h2><div class="spacer"></div><span class="chip">من فواتيرك</span></div>' + sizeHtml + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>مبيعات بالتصنيف</h2><div class="spacer"></div><span class="chip">جنيه</span></div>' + catHtml + '</div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>موديلات واقفة</h2><div class="spacer"></div><span class="chip">' + fmt(dead.length) + ' موديل</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الموديل</th><th>القطع</th><th>قيمتها</th><th>آخر بيع</th></tr></thead><tbody>' + deadHtml + '</tbody></table></div></div>';
  }

  function viewHub() {
    var p = load(), S = stats(), R = rules();
    var alerts = R.slice(0, 6).map(function (a) {
      return '<div data-go="' + a.go + '" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--border);cursor:pointer">' +
        '<span class="tag ' + a.c + '">' + esc(a.t) + '</span><div style="flex:1;font-size:12.5px;color:var(--text-2)">' + esc(a.d) + '</div>' +
        '<span class="go" style="color:var(--gold);font-weight:800">فتح ←</span></div>';
    }).join('');
    var cards = [
      { id: 'wear', t: 'البيع', d: 'موديل ومقاس', st: [[money(S.todayTotal), 'النهارده'], [fmt(S.todayCount), 'فاتورة']] },
      { id: 'wear-stock', t: 'المخزون', d: 'مقاسات وألوان', st: [[fmt(S.units), 'قطعة'], [money(S.stockValue), 'قيمة']] },
      { id: 'wear-return', t: 'استبدال ومرتجع', d: 'رجّع قطعة', st: [[fmt(S.returns), 'مرتجع'], [money(S.returnValue), 'قيمته']] },
      { id: 'wear-report', t: 'التقارير', d: 'مقاسات وتصنيفات', st: [[money(S.monthTotal - S.monthCost), 'مكسب الشهر'], [fmt(S.models), 'موديل']] },
      { id: 'employees', t: 'الموظفين', d: 'الفريق', st: [[fmt(window.QOps ? window.QOps.stats().employees : 0), 'موظف'], ['—', '']] },
      { id: 'money', t: 'الفلوس', d: 'داخل وخارج', st: [[money(S.monthTotal), 'مبيعات'], ['—', '']] },
      { id: 'decide', t: 'القرار الأمثل', d: 'مقاسات الطلب', st: [['—', 'يحتاج بيانات']] },
      { id: 'settings', t: 'الإعدادات', d: 'النشاط والبيانات', st: [['ملابس', 'النشاط'], ['محلي', 'التخزين']] }
    ];
    var mods = cards.map(function (m, i) {
      return '<div class="mod" data-go="' + m.id + '"><div class="top"><div class="ico"><span style="font-size:18px">👕</span></div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">WR-' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + m.st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(p.settings.name) + '</span><span class="go">فتح ←</span></div></div>';
    }).join('');
    return head('نظرة عامة — المحل', [p.settings.name, p.settings.addr, (window.QAr ? window.QAr.date(new Date()) : '')].filter(function(x){return String(x||'').trim()}).map(esc).join(' · '),
      '<button class="btn" data-go="wear-stock">المخزون</button><button class="btn primary" data-go="wear">بيع جديد</button>',
      '<span class="chip gold">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات النهارده', money(S.todayTotal), fmt(S.todayCount) + ' فاتورة', 'gold') +
      kpi('مكسب النهارده', money(S.todayTotal - S.todayCost), 'بيع ناقص تكلفة', (S.todayTotal - S.todayCost) > 0 ? 'green' : '') +
      kpi('قطع في المخزون', fmt(S.units), fmt(S.models) + ' موديل', 'blue') +
      kpi('مقاسات فردية', fmt(S.singles), 'آخر قطعة في مقاسها', S.singles ? 'orange' : 'green') +
      kpi('مرتجعات', fmt(S.returns), money(S.returnValue), S.returns ? 'orange' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px">' +
      '<div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' + fmt(R.length) + ' تنبيه</span></div>' + alerts + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>توزيع المقاسات</h2><div class="spacer"></div><span class="chip gold">قطع</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المقاس</th><th>القطع</th></tr></thead><tbody>' +
      SIZES.map(function (s) { return '<tr><td><b class="mono">' + s + '</b></td><td class="num">' + fmt(p.models.reduce(function (a, m) { return a + sizeQty(m, s); }, 0)) + '</td></tr>'; }).join('') +
      '</tbody></table></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات المحل</h2><div class="spacer"></div><span class="chip gold">' + fmt(cards.length) + ' وحدة</span></div>' +
      '<div style="padding:14px" class="mods-grid">' + mods + '</div></div>';
  }

  /* ---------- الربط ---------- */
  function bind() {
    document.querySelectorAll('[data-wmodel]').forEach(function (b) { b.onclick = function () { window.__wModel = this.getAttribute('data-wmodel'); window.__qarar2.go('wear'); }; });
    document.querySelectorAll('[data-wadd]').forEach(function (b) {
      b.onclick = function () { var a = this.getAttribute('data-wadd').split('|'); addVariant(a[0], a[1]); };
    });
    document.querySelectorAll('[data-wtab]').forEach(function (b) { b.onclick = function () { window.__wTab = this.getAttribute('data-wtab'); window.__qarar2.go('wear-stock'); }; });
    document.querySelectorAll('[data-wedit]').forEach(function (b) {
      b.onclick = function () {
        var a = this.getAttribute('data-wedit').split('|'), p = load();
        var m = p.models.filter(function (x) { return x.id === a[0]; })[0];
        var v = m ? (m.variants || []).filter(function (x) { return x.id === a[1]; })[0] : null;
        if (!v) return;
        var q = prompt('الكمية الجديدة لـ ' + m.name + ' مقاس ' + v.size + ' (' + v.color + ')', v.qty);
        if (q == null) return;
        v.qty = Math.max(0, Number(q) || 0);
        save(p); window.__qarar2.go('wear-stock');
      };
    });
    document.querySelectorAll('[data-wret]').forEach(function (b) {
      b.onclick = function () {
        var a = this.getAttribute('data-wret').split('|');
        if (!confirm('ترجّع القطعة للمخزون وتخصمها من الفاتورة؟')) return;
        returnLine(a[0], Number(a[1]), 'مرتجع');
        window.__qarar2.go('wear-return');
      };
    });
    paintCart();
    var co = $('wCheckout');
    if (co) co.onclick = function () {
      var r = checkout(), m = $('wMsg');
      if (!r.ok) { if (m) m.textContent = r.msg; return; }
      window.__qarar2.go('wear');
      var m2 = $('wMsg'); if (m2) m2.textContent = 'تم البيع — ' + money(r.sale.total);
    };
    var add = $('mAdd');
    if (add) add.onclick = function () {
      var p = load(), nm = ($('mName').value || '').trim();
      if (!nm) { $('mName').focus(); return; }
      var colors = ($('mColors').value || 'أسود').split(',').map(function (c) { return c.trim(); }).filter(Boolean);
      var qs = ($('mQty').value || '0,0,0,0,0').split(',').map(function (q) { return Math.max(0, Number(q) || 0); });
      var variants = [];
      colors.forEach(function (c, ci) { SIZES.forEach(function (s, si) { var q = qs[si] || 0; if (q > 0) variants.push({ id: 'V' + Date.now().toString().slice(-5) + ci + si, size: s, color: c, qty: q }); }); });
      p.models.push({ id: uid('MD'), name: nm, cat: ($('mCat').value || 'عام').trim(), fabric: ($('mFab').value || '—').trim(),
        season: ($('mSeason').value || 'كل المواسم').trim(), price: Number($('mPrice').value) || 0, cost: Number($('mCost').value) || 0,
        variants: variants, active: true, added: today() });
      save(p); window.__qarar2.go('wear-stock');
    };
  }

  window.QWear = { render: function (r) { return r === 'stock' ? viewStock() : r === 'return' ? viewReturn() : r === 'report' ? viewReport() : viewSell(); },
    bind: bind, stats: stats, rules: rules, load: load, save: save, viewHub: viewHub };
})();
