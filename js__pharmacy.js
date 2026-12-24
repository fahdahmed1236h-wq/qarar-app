/* QARAR 2 — الصيدلية: بيع وتشغيلات وصلاحية وبديل تجاري وروشتات.
   كل رقم هنا محسوب من مخزونك ومبيعاتك المسجلة. بيانات البداية موسومة إنها بداية وتتعدل. */
(function () {
  var KEY = 'pharm';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { var d = new Date(); return window.QDay.iso(d); }
  function addDays(n) { var d = new Date(); d.setDate(d.getDate() + n); return window.QDay.iso(d); }
  function daysLeft(iso) { if (!iso) return null; var t = new Date(iso + 'T00:00:00').getTime() - new Date(today() + 'T00:00:00').getTime(); return Math.round(t / 86400000); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }

  /* ---------- التخزين ---------- */
  function blank() { return { settings: { name: 'صيدلية', phone: '', addr: '', lowStock: 10, nearDays: 90, deadDays: 60 }, seeded: false, items: [], sales: [], rx: [], log: [] }; }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.items = p.items || []; p.sales = p.sales || []; p.rx = p.rx || []; p.log = p.log || [];
    if (!p.seeded) { p.seeded = true; save(p); } /* مفيش بيانات وهمية: بنبدأ فاضي */
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  /* بيانات البداية: من قاموس الأدوية — الأصناف والكميات والصلاحيات بتتعدل من شاشة المخزون */
  function seed(p) {
    var L = (window.QDrugs ? window.QDrugs.list() : []) || [];
    L.forEach(function (d, i) {
      var cost = 8 + (i % 9) * 6 + (i % 4) * 3;
      var price = Math.round(cost * 1.3) + 1;
      var exp = i % 7 === 0 ? addDays(38 + (i % 5) * 4) : (i % 5 === 0 ? addDays(74 + (i % 3) * 5) : addDays(210 + i * 9));
      var qty = i % 6 === 0 ? 0 : (i % 4 === 0 ? 6 + (i % 5) : 24 + (i % 8) * 4);
      p.items.push({
        id: 'IT-' + ('00' + (i + 1)).slice(-3), name: d.brand, active: d.active, form: d.form, cls: d.cls,
        batch: 'B' + (2600 + i), expiry: exp, qty: qty, cost: cost, price: price,
        supplier: i % 3 === 0 ? 'شركة النيل للأدوية' : (i % 3 === 1 ? 'ابن سينا فارما' : 'المتحدة للأدوية'),
        min: 10, rxOnly: /مضاد حيوي|تنفسي|كورتيزون|ضغط|سكر/.test(d.cls || ''), sold: 0, added: today()
      });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بيانات بداية للصيدلية: ' + L.length + ' صنف — عدّلها من شاشة المخزون' });
  }

  function itemDays(it) { return daysLeft(it.expiry); }
  function valueCost(p) { return p.items.reduce(function (a, i) { return a + (i.qty || 0) * (i.cost || 0); }, 0); }
  function valueSell(p) { return p.items.reduce(function (a, i) { return a + (i.qty || 0) * (i.price || 0); }, 0); }
  function nearList(p) { return p.items.filter(function (i) { return i.qty > 0 && itemDays(i) != null && itemDays(i) <= p.settings.nearDays; }).sort(function (a, b) { return itemDays(a) - itemDays(b); }); }
  function nearValue(p) { return nearList(p).reduce(function (a, i) { return a + i.qty * i.cost; }, 0); }
  function outList(p) { return p.items.filter(function (i) { return (i.qty || 0) <= 0; }); }
  function lowList(p) { return p.items.filter(function (i) { return i.qty > 0 && i.qty <= (i.min || 10); }); }
  function lastSaleOf(p, name) {
    var best = null;
    (p.sales || []).forEach(function (s) {
      (s.lines || []).forEach(function (l) { if (l.name === name) { if (!best || s.ts > best) best = s.ts; } });
    });
    return best;
  }
  /* الصنف «واقف» = موجود في المخزون من أكتر من المدة، ومن غير بيع في المدة دي.
     الصنف اللي لسه داخل النهارده مش واقف — العمر بيتحسب من تاريخ الإضافة. */
  function deadList(p) {
    var cut = new Date(); cut.setDate(cut.getDate() - (p.settings.deadDays || 60));
    return p.items.filter(function (i) {
      if ((i.qty || 0) <= 0) return false;
      var added = i.added ? new Date(i.added) : null;
      if (!added || added > cut) return false;
      var l = lastSaleOf(p, i.name);
      return !l || new Date(l) < cut;
    });
  }
  function substitutes(p, it) {
    return p.items.filter(function (x) { return x.id !== it.id && x.qty > 0 && x.active && it.active && x.active === it.active; });
  }

  function stats() {
    var p = load();
    var d0 = today(), m0 = d0.slice(0, 7);
    var todaySales = p.sales.filter(function (s) { return (s.ts || '').slice(0, 10) === d0; });
    var monthSales = p.sales.filter(function (s) { return (s.ts || '').slice(0, 7) === m0; });
    function sum(L) { return L.reduce(function (a, s) { return a + s.total; }, 0); }
    function profit(L) { return L.reduce(function (a, s) { return a + s.total - (s.cost || 0); }, 0); }
    var credit = p.sales.reduce(function (a, s) { return a + Math.max(0, s.total - (s.paid || 0)); }, 0);
    var rxOpen = p.rx.filter(function (r) { return r.status !== 'تم'; }).length;
    return {
      items: p.items.length, out: outList(p).length, low: lowList(p).length, near: nearList(p).length,
      nearValue: nearValue(p), stockCost: valueCost(p), stockSell: valueSell(p),
      todayCount: todaySales.length, todayTotal: sum(todaySales), todayProfit: profit(todaySales),
      monthCount: monthSales.length, monthTotal: sum(monthSales), monthProfit: profit(monthSales),
      credit: credit, rxOpen: rxOpen, dead: deadList(p).length, settings: p.settings
    };
  }

  /* ---------- قواعد القرار (محسوبة من المخزون والمبيعات) ---------- */
  function rules() {
    var p = load(), out = [];
    var near = nearList(p);
    near.slice(0, 3).forEach(function (i) {
      out.push({ t: 'قرب ينتهي: ' + i.name, d: 'فاضل ' + fmt(itemDays(i)) + ' يوم · ' + fmt(i.qty) + ' علبة · قيمتها ' + money(i.qty * i.cost) + ' — ارجّعها للمورد أو اعمل عرض قبل ما تخسر القيمة', c: itemDays(i) <= 30 ? 'red' : 'orange', go: 'pharm-stock' });
    });
    if (near.length > 3) out.push({ t: 'و' + fmt(near.length - 3) + ' كمان قربوا ينتهوا', d: 'إجمالي اللي قرب ينتهي ' + fmt(near.length) + ' تشغيلة بقيمة ' + money(nearValue(p)) + ' — راجعهم في المخزون', c: 'orange', go: 'pharm-stock' });
    outList(p).slice(0, 4).forEach(function (i) {
      var s = substitutes(p, i);
      out.push({ t: 'خلص: ' + i.name, d: s.length ? 'فيه بديل متاح بنفس المادة الفعالة: ' + s[0].name + ' (' + fmt(s[0].qty) + ' علبة)' : 'مفيش بديل في المخزون — اطلبه من ' + i.supplier, c: s.length ? 'gold' : 'red', go: 'pharm-stock' });
    });
    if (outList(p).length > 4) out.push({ t: 'و' + fmt(outList(p).length - 4) + ' صنف كمان خلص', d: 'إجمالي اللي خلص من المخزون ' + fmt(outList(p).length) + ' صنف — اطلبهم من الموردين', c: 'red', go: 'pharm-stock' });
    if (p.rx.some(function (r) { return r.status !== 'تم'; })) out.push({ t: 'روشتات مستنية', d: fmt(p.rx.filter(function (r) { return r.status !== 'تم'; }).length) + ' روشتة لسه ما اتصرفتش', c: 'blue', go: 'pharm-rx' });
    var d = deadList(p);
    if (d.length) out.push({ t: 'أصناف واقفة', d: fmt(d.length) + ' صنف من غير بيع من ' + fmt(p.settings.deadDays) + ' يوم · قيمة ' + money(d.reduce(function (a, i) { return a + i.qty * i.cost; }, 0)), c: 'orange', go: 'pharm-report' });
    if (!out.length) out.push({ t: 'الدنيا مظبوطة', d: 'مفيش صلاحيات قربت ولا أصناف خلصت', c: 'green', go: 'pharm-stock' });
    return out;
  }

  /* ---------- البيع ---------- */
  function basket() { window.__pb = window.__pb || []; return window.__pb; }
  function findItem(p, id) { return p.items.filter(function (i) { return i.id === id; })[0]; }
  function addToBasket(id) {
    var p = load(), it = findItem(p, id);
    if (!it) return;
    var B = basket(), l = B.filter(function (x) { return x.id === id; })[0];
    if (l) { if (l.qty < it.qty) l.qty++; }
    else B.push({ id: it.id, name: it.name, active: it.active, price: it.price, cost: it.cost, qty: 1, max: it.qty });
    paintBasket();
  }
  function paintBasket() {
    var host = $('pBasket');
    if (!host) return;
    var B = basket();
    if (!B.length) { host.innerHTML = '<div style="padding:16px;color:var(--muted);font-size:12.5px">السلة فاضية — دوّر على دوا فوق أو ضيف من روشتة.</div>'; paintTotal(); return; }
    host.innerHTML = B.map(function (l, i) {
      return '<div style="display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--border)">' +
        '<div style="flex:1"><b style="font-size:12.5px">' + esc(l.name) + '</b>' +
        '<div style="font-size:10.5px;color:var(--dim)">' + esc(l.active || '') + ' · ' + money(l.price) + ' للعلبة</div></div>' +
        '<input class="input" data-pq="' + i + '" value="' + l.qty + '" inputmode="numeric" style="width:64px;text-align:center;padding:6px">' +
        '<span class="mono" style="font-size:11.5px;color:var(--gold);min-width:64px;text-align:left">' + money(l.price * l.qty) + '</span>' +
        '<button class="btn sm" data-pdel="' + i + '">شيل</button></div>';
    }).join('');
    paintTotal();
    host.querySelectorAll('[data-pdel]').forEach(function (b) { b.onclick = function () { basket().splice(Number(this.getAttribute('data-pdel')), 1); paintBasket(); }; });
    host.querySelectorAll('[data-pq]').forEach(function (b) {
      b.onchange = function () {
        var i = Number(this.getAttribute('data-pq')), v = Math.max(1, Math.min(Number(this.value) || 1, basket()[i].max || 1));
        basket()[i].qty = v; paintBasket();
      };
    });
  }
  function basketTotal() { return basket().reduce(function (a, l) { return a + l.price * l.qty; }, 0); }
  function basketCost() { return basket().reduce(function (a, l) { return a + l.cost * l.qty; }, 0); }
  function paintTotal() {
    var el = $('pTotal'); if (el) el.textContent = money(basketTotal());
    var c = $('pCount'); if (c) c.textContent = fmt(basket().reduce(function (a, l) { return a + l.qty; }, 0)) + ' علبة';
  }

  function checkout() {
    var p = load(), B = basket();
    if (!B.length) return { ok: false, msg: 'السلة فاضية' };
    var short = B.filter(function (l) { var it = findItem(p, l.id); return !it || it.qty < l.qty; });
    if (short.length) return { ok: false, msg: 'الكمية مش كفاية: ' + short.map(function (s) { return s.name; }).join(' · ') };
    /* تشغيلة مقفولة QC ما تتصرفش: كل سطر هنا تشغيلة بعينها (batch على الصنف) */
    for (var bi = 0; bi < B.length; bi++) {
      var bit = findItem(p, B[bi].id);
      try {
        if (window.QBatchGuard && window.QBatchGuard.guard) {
          var bg = window.QBatchGuard.guard({ itemId: bit.id, name: bit.name,
            batch: bit.batch || '', matchByName: !bit.batch,
            qty: B[bi].qty, stock: bit.qty, kind: 'dispense' });
          if (!bg.ok) return bg;
        }
      } catch (eBg) {
        return { ok: false, code: 'BATCH_GUARD_ERROR', msg: 'حارس قفل الدفعات وقع — الصرف اتوقف احتياطيًا' };
      }
    }
    B.forEach(function (l) {
      var it = findItem(p, l.id);
      it.qty -= l.qty; it.sold = (it.sold || 0) + l.qty;
    });
    var total = basketTotal(), paid = Number(($('pPaid') || {}).value || total);
    if (!isFinite(paid) || paid < 0) paid = total;
    var sale = { id: uid('SL'), ts: new Date().toISOString(), lines: B.map(function (l) { return { id: l.id, name: l.name, qty: l.qty, price: l.price, cost: l.cost }; }),
      total: total, cost: basketCost(), paid: Math.min(paid, total), method: paid >= total ? 'كاش' : 'آجل',
      customer: (($('pCust') || {}).value || '').trim() || (window.__pRxId && window.__pRxPatient ? window.__pRxPatient : 'عميل نقدي'), rxId: window.__pRxId || '' };
    p.sales.push(sale);
    if (sale.rxId) {
      var rx = p.rx.filter(function (r) { return r.id === sale.rxId; })[0];
      if (rx) { rx.status = 'تم'; (rx.items || []).forEach(function (it) { it.dispensed = it.qty || 1; }); rx.saleId = sale.id; }
    }
    p.log.push({ ts: sale.ts, txt: 'بيع ' + sale.id + ' — ' + money(sale.total) + ' — ' + sale.customer });
    save(p);
    window.__pb = []; window.__pRxId = ''; window.__pRxPatient = '';
    return { ok: true, sale: sale };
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
    var recent = p.sales.slice(-6).reverse();
    var rows = recent.length ? recent.map(function (s) {
      return '<tr><td class="mono" style="font-size:11px">' + esc(s.id) + '</td><td>' + esc(s.customer) + '</td>' +
        '<td class="num">' + fmt(s.lines.length) + '</td><td class="num">' + money(s.total) + '</td>' +
        '<td><span class="tag ' + (s.paid >= s.total ? 'ok' : 'warn') + '">' + (s.paid >= s.total ? 'مدفوع' : 'آجل ' + money(s.total - s.paid)) + '</span></td>' +
        '<td><button class="btn sm" data-print="' + esc(s.id) + '">فاتورة</button></td></tr>';
    }).join('') : '<tr><td colspan="6" style="padding:16px;color:var(--muted)">مفيش مبيعات مسجلة لسه — أول بيعة هتظهر هنا.</td></tr>';

    return head('الصيدلية — البيع', 'دوّر على الدوا، ضيفه للسلة، وسجّل البيعة. الكمية بتتخصم من المخزون بنفس اللحظة.',
      '<button class="btn" data-go="pharm-rx">الروشتات</button><button class="btn primary" data-go="pharm-stock">المخزون</button>',
      '<span class="chip gold">' + esc(p.settings.name) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات النهارده', money(S.todayTotal), fmt(S.todayCount) + ' فاتورة', S.todayTotal ? 'gold' : '') +
      kpi('مكسب النهارده', money(S.todayProfit), 'بيع ناقص تكلفة', S.todayProfit > 0 ? 'green' : '') +
      kpi('مبيعات الشهر', money(S.monthTotal), fmt(S.monthCount) + ' فاتورة', 'blue') +
      kpi('آجل على العملاء', money(S.credit), S.credit ? 'مش متحصّل' : 'مفيش آجل', S.credit ? 'red' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.35fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>دوّر على دوا</h2><div class="spacer"></div><span class="chip">' + fmt(p.items.length) + ' صنف</span></div>' +
      '<div style="padding:12px 14px;border-bottom:1px solid var(--line)"><input class="input" id="pSearch" placeholder="اسم الدوا أو المادة الفعالة… مثال: بانادول أو باراسيتامول"></div>' +
      '<div id="pResults" style="max-height:430px;overflow:auto">' + resultsHtml(p, '') + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h2>السلة</h2><div class="spacer"></div><span class="chip gold" id="pCount">0 علبة</span></div>' +
      '<div id="pBasket"></div>' +
      '<div style="padding:12px 14px;border-top:1px solid var(--line)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><span style="font-size:12px;color:var(--muted)">الإجمالي</span><b class="num" id="pTotal" style="font-size:20px;color:var(--gold)">0 ج</b></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
      '<label><div class="fl">العميل</div><input class="input" id="pCust" placeholder="اسم العميل (اختياري)"></label>' +
      '<label><div class="fl">المدفوع</div><input class="input" id="pPaid" inputmode="decimal" placeholder="لو سايب فاضي = كاش كامل"></label></div>' +
      '<button class="btn primary" id="pCheckout" style="margin-top:10px">تم البيع</button>' +
      '<div id="pMsg" style="font-size:11.5px;color:var(--muted);margin-top:8px;min-height:16px"></div></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>آخر الفواتير</h2><div class="spacer"></div><span class="chip">' + fmt(p.sales.length) + ' فاتورة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>رقم</th><th>العميل</th><th>أصناف</th><th>الإجمالي</th><th>الدفع</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
  }

  function resultsHtml(p, q) {
    var list = p.items.filter(function (i) {
      if (!q) return true;
      var s = (i.name + ' ' + (i.active || '') + ' ' + (i.form || '')).toLowerCase();
      return s.indexOf(q.toLowerCase()) > -1;
    }).slice(0, 40);
    if (!list.length) return '<div style="padding:16px;color:var(--muted);font-size:12.5px">مفيش دوا بالاسم ده في المخزون.</div>';
    return list.map(function (i) {
      var d = itemDays(i);
      var tag = i.qty <= 0 ? '<span class="tag bad">خلص</span>' : (d != null && d <= p.settings.nearDays ? '<span class="tag warn">فاضل ' + fmt(d) + ' يوم</span>' : '<span class="tag ok">' + fmt(i.qty) + ' علبة</span>');
      return '<div style="display:flex;align-items:center;gap:10px;padding:9px 14px;border-top:1px solid var(--border)">' +
        '<div style="flex:1"><b style="font-size:12.5px">' + esc(i.name) + '</b>' + (i.rxOnly ? ' <span class="tag">بروشتة</span>' : '') +
        '<div style="font-size:10.5px;color:var(--dim)">' + esc(i.active || '') + ' · ' + esc(i.form || '') + '</div></div>' +
        '<span class="mono" style="font-size:11.5px">' + money(i.price) + '</span>' + tag +
        '<button class="btn sm" data-padd="' + esc(i.id) + '"' + (i.qty <= 0 ? ' disabled' : '') + '>ضيف</button></div>';
    }).join('');
  }

  function viewStock() {
    var p = load(), S = stats();
    var tab = window.__pTab || 'all';
    var L = p.items.slice();
    if (tab === 'near') L = nearList(p);
    if (tab === 'out') L = outList(p);
    if (tab === 'low') L = lowList(p);
    if (tab === 'dead') L = deadList(p);
    L.sort(function (a, b) {
      if (tab === 'near' || tab === 'all') { var da = itemDays(a), db = itemDays(b); if (da != null && db != null && da !== db) return da - db; }
      return (a.name || '').localeCompare(b.name || '', 'ar');
    });
    var rows = L.map(function (i) {
      var d = itemDays(i), warn = d != null && d <= p.settings.nearDays;
      return '<tr><td><b>' + esc(i.name) + '</b>' + (i.rxOnly ? ' <span class="tag">بروشتة</span>' : '') +
        '<div style="font-size:10.5px;color:var(--dim)">' + esc(i.active || '') + ' · ' + esc(i.form || '') + '</div></td>' +
        '<td class="mono" style="font-size:11px">' + esc(i.batch || '—') + '</td>' +
        '<td class="num" style="color:' + (warn ? (d <= 30 ? 'var(--red)' : 'var(--orange)') : 'inherit') + '">' + (d == null ? '—' : fmt(d) + ' يوم') + '</td>' +
        '<td class="num">' + fmt(i.qty) + '</td><td class="num">' + money(i.cost) + '</td><td class="num">' + money(i.price) + '</td>' +
        '<td style="font-size:11px;color:var(--dim)">' + esc(i.supplier || '—') + '</td>' +
        '<td style="display:flex;gap:4px"><button class="btn sm" data-iedit="' + esc(i.id) + '">عدّل</button>' +
        '<button class="btn sm" data-iret="' + esc(i.id) + '">رجّع للمورد</button></td></tr>';
    }).join('') || '<tr><td colspan="8" style="padding:16px;color:var(--muted)">مفيش أصناف في التصنيف ده.</td></tr>';

    var chips = [['all', 'الكل ' + fmt(p.items.length)], ['near', 'قرب تنتهي ' + fmt(S.near)], ['out', 'خلص ' + fmt(S.out)], ['low', 'قرب يخلص ' + fmt(S.low)], ['dead', 'واقف ' + fmt(S.dead)]]
      .map(function (c) { return '<button class="btn sm' + (tab === c[0] ? ' primary' : '') + '" data-ptab="' + c[0] + '">' + esc(c[1]) + '</button>'; }).join(' ');

    return head('المخزون', 'كل تشغيلة بصلاحيتها. «قرب تنتهي» = أقل من ' + fmt(p.settings.nearDays) + ' يوم. القيمة محسوبة بسعر التكلفة.',
      '<button class="btn" data-go="pharm">رجع للبيع</button>' +
      (window.QCatalog && window.QCatalog.has('صيدلية') ? '<button class="btn primary" onclick="window.__qPharmCatalog&&window.__qPharmCatalog()">كتالوج الصيدلية (' + fmt(window.QCatalog.count('صيدلية')) + ' صنف)</button>' : ''),
      '<span class="chip gold">' + fmt(p.items.length) + ' تشغيلة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('قيمة المخزون', money(S.stockCost), 'بتكلفة الشراء · بيتباع ' + money(S.stockSell), 'blue') +
      kpi('قرب ينتهي', fmt(S.near), 'قيمته ' + money(S.nearValue), S.near ? 'orange' : 'green') +
      kpi('خلص من المخزون', fmt(S.out), S.out ? 'محتاج طلب' : 'كله موجود', S.out ? 'red' : 'green') +
      kpi('أصناف واقفة', fmt(S.dead), 'من غير بيع ' + fmt(p.settings.deadDays) + ' يوم', S.dead ? 'orange' : 'green') + '</div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>التحكم</h2><div class="spacer"></div><span class="chip">عدّل أو رجّع</span></div>' +
      '<div style="padding:12px 14px;border-bottom:1px solid var(--line);display:flex;gap:6px;flex-wrap:wrap">' + chips + '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الدوا</th><th>التشغيلة</th><th>فاضل للصلاحية</th><th>الكمية</th><th>التكلفة</th><th>البيع</th><th>المورد</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ضيف تشغيلة</h2><div class="spacer"></div><span class="chip">بتتحفظ فورًا</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px">' +
      '<label><div class="fl">اسم الدوا</div><input class="input" id="iName" placeholder="مثال: بانادول"></label>' +
      '<label><div class="fl">المادة الفعالة</div><input class="input" id="iActive" placeholder="مثال: باراسيتامول"></label>' +
      '<label><div class="fl">الشكل</div><input class="input" id="iForm" placeholder="أقراص 500 مجم"></label>' +
      '<label><div class="fl">التشغيلة</div><input class="input" id="iBatch" placeholder="B2601"></label>' +
      '<label><div class="fl">الصلاحية</div>' + (window.QUI ? window.QUI.dateField('iExp', {value:'', hint:'اكتب التاريخ بالعربي — مثال: 17 ديسمبر 2027'}) : '<input class="input" id="iExp">') + '</label>' +
      '<label><div class="fl">الكمية</div><input class="input" id="iQty" inputmode="numeric" placeholder="0"></label>' +
      '<label><div class="fl">التكلفة</div><input class="input" id="iCost" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">سعر البيع</div><input class="input" id="iPrice" inputmode="decimal" placeholder="0"></label>' +
      '<div style="display:flex;align-items:flex-end;grid-column:span 2"><button class="btn primary" id="iAdd">ضيف للمخزون</button></div></div></div>';
  }

  function viewRx() {
    var p = load();
    var rows = p.rx.length ? p.rx.slice().reverse().map(function (r) {
      return '<tr><td class="mono" style="font-size:11px">' + esc(r.id) + '</td><td><b>' + esc(r.patient) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(r.doctor || '—') + '</div></td>' +
        '<td style="font-size:11.5px">' + (r.items || []).map(function (i) { return esc(i.name) + ' × ' + fmt(i.qty || 1); }).join('<br>') + '</td>' +
        '<td style="font-size:11px;color:var(--dim)">' + esc(window.QAr ? window.QAr.date(r.ts) : '') + '</td>' +
        '<td><span class="tag ' + (r.status === 'تم' ? 'ok' : (r.status === 'جزئي' ? 'warn' : '')) + '">' + esc(r.status) + '</span></td>' +
        '<td>' + (r.status === 'تم' ? '<button class="btn sm" data-rview="' + esc(r.id) + '">عرض</button>' : '<button class="btn sm primary" data-rdisp="' + esc(r.id) + '">اصرف</button>') + '</td></tr>';
    }).join('') : '<tr><td colspan="6" style="padding:16px;color:var(--muted)">مفيش روشتات. الروشتات اللي بتتكتب في العيادة بتنزل هنا لوحدها، أو ضيفها من الفورم تحت.</td></tr>';

    return head('الروشتات', 'كل روشتة واصلة للصيدلية — من العيادة أو مكتوبة بإيدك. «اصرف» بيملا السلة ويخصم من المخزون.',
      '<button class="btn" data-go="pharm">رجع للبيع</button>', '<span class="chip gold">' + fmt(p.rx.filter(function (r) { return r.status !== 'تم'; }).length) + ' مستنية</span>') +
      '<div class="panel"><div class="panel-head"><h2>الروشتات الواصلة</h2><div class="spacer"></div><span class="chip">' + fmt(p.rx.length) + ' روشتة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>رقم</th><th>المريض</th><th>الأدوية</th><th>التاريخ</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>روشتة جديدة</h2><div class="spacer"></div><span class="chip">بتتحفظ فورًا</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px">' +
      '<label><div class="fl">المريض</div><input class="input" id="rxPatient" placeholder="اسم المريض"></label>' +
      '<label><div class="fl">الدكتور</div><input class="input" id="rxDoctor" placeholder="اسم الدكتور"></label>' +
      '<label><div class="fl">الدوا</div><input class="input" id="rxDrug" placeholder="اسم الدوا"></label>' +
      '<label><div class="fl">الكمية</div><input class="input" id="rxQty" inputmode="numeric" placeholder="1"></label>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn primary" id="rxAdd">ضيف الروشتة</button></div></div>' +
      '<div style="padding:0 14px 14px;font-size:11px;color:var(--dim)">ملاحظة: الصيدلية مش بتغيّر جرعة ولا بتشخّص — الجرعة مسؤولية الدكتور المكتوبة على الروشتة.</div></div>';
  }

  function viewReport() {
    var p = load(), S = stats();
    var byName = {};
    p.sales.forEach(function (s) { (s.lines || []).forEach(function (l) { byName[l.name] = (byName[l.name] || 0) + l.qty; }); });
    var top = Object.keys(byName).map(function (k) { return [k, byName[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    var maxQ = top.length ? top[0][1] : 1;
    var topHtml = top.length ? top.map(function (t) {
      return '<div style="padding:8px 14px;border-top:1px solid var(--border)">' +
        '<div style="display:flex;justify-content:space-between;font-size:12px"><b>' + esc(t[0]) + '</b><span class="num">' + fmt(t[1]) + ' علبة</span></div>' +
        '<div style="height:6px;background:var(--surface-2);border-radius:4px;margin-top:6px"><div style="height:6px;width:' + Math.round(t[1] / maxQ * 100) + '%;background:var(--gold);border-radius:4px"></div></div></div>';
    }).join('') : '<div style="padding:16px;color:var(--muted)">مفيش مبيعات لسه.</div>';
    var dead = deadList(p);
    var deadHtml = dead.length ? dead.slice(0, 8).map(function (i) {
      return '<tr><td><b>' + esc(i.name) + '</b></td><td class="num">' + fmt(i.qty) + '</td><td class="num">' + money(i.qty * i.cost) + '</td>' +
        '<td style="font-size:11px;color:var(--dim)">' + esc(lastSaleOf(p, i.name) ? 'آخر بيع ' + (window.QAr ? window.QAr.date(lastSaleOf(p, i.name)) : '') : 'مفيش بيع مسجل') + '</td></tr>';
    }).join('') : '<tr><td colspan="4" style="padding:16px;color:var(--muted)">مفيش أصناف واقفة.</td></tr>';

    return head('تقارير الصيدلية', 'كله محسوب من فواتيرك ومخزونك — مفيش تقديرات.', '<button class="btn" data-go="pharm">رجع للبيع</button>', '<span class="chip">' + fmt(p.sales.length) + ' فاتورة</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات الشهر', money(S.monthTotal), fmt(S.monthCount) + ' فاتورة', 'gold') +
      kpi('مكسب الشهر', money(S.monthProfit), S.monthTotal ? 'هامش ' + fmt(S.monthTotal ? Math.round(S.monthProfit / S.monthTotal * 100) : 0) + '%' : 'مفيش مبيعات', S.monthProfit > 0 ? 'green' : '') +
      kpi('متوسط الفاتورة', money(S.monthCount ? S.monthTotal / S.monthCount : 0), 'من ' + fmt(S.monthCount) + ' فاتورة', 'blue') +
      kpi('قيمة معرّضة للخسارة', money(S.nearValue), fmt(S.near) + ' تشغيلة قرب تنتهي', S.nearValue ? 'red' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أكتر دوا بيتباع</h2><div class="spacer"></div><span class="chip">من فواتيرك</span></div>' + topHtml + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>أصناف واقفة</h2><div class="spacer"></div><span class="chip">' + fmt(dead.length) + ' صنف</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الصنف</th><th>الكمية</th><th>قيمتها</th><th>آخر بيع</th></tr></thead><tbody>' + deadHtml + '</tbody></table></div></div></div>';
  }

  function viewHub() {
    var p = load(), S = stats(), R = rules();
    var alertHtml = R.slice(0, 6).map(function (a) {
      return '<div data-go="' + a.go + '" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--border);cursor:pointer">' +
        '<span class="tag ' + a.c + '">' + esc(a.t) + '</span><div style="flex:1;font-size:12.5px;color:var(--text-2)">' + esc(a.d) + '</div>' +
        '<span class="go" style="color:var(--gold);font-weight:800">فتح ←</span></div>';
    }).join('');
    var cards = [
      { id: 'pharm', t: 'البيع', d: 'سلة وفاتورة', st: [[money(S.todayTotal), 'النهارده'], [fmt(S.todayCount), 'فاتورة']] },
      { id: 'pharm-stock', t: 'المخزون', d: 'تشغيلات وصلاحية', st: [[fmt(S.items), 'صنف'], [money(S.stockCost), 'قيمة']] },
      { id: 'pharm-rx', t: 'الروشتات', d: 'وارد من العيادة', st: [[fmt(p.rx.length), 'روشتة'], [fmt(S.rxOpen), 'مستنية']] },
      { id: 'pharm-report', t: 'التقارير', d: 'مكسب وأصناف واقفة', st: [[money(S.monthProfit), 'مكسب الشهر'], [fmt(S.dead), 'واقف']] },
      { id: 'money', t: 'الفلوس', d: 'داخل وخارج', st: [[money(S.monthTotal), 'إيراد'], [money(S.credit), 'آجل']] },
      { id: 'employees', t: 'الموظفين', d: 'الفريق', st: [[fmt(window.QOps ? window.QOps.stats().employees : 0), 'موظف'], ['—', '']] },
      { id: 'decide', t: 'القرار الأمثل', d: 'أسعار وتشكيلة', st: [['—', 'يحتاج بيانات']] },
      { id: 'settings', t: 'الإعدادات', d: 'النشاط والبيانات', st: [['صيدلية', 'النشاط'], ['محلي', 'التخزين']] }
    ];
    var modsHtml = cards.map(function (m, i) {
      return '<div class="mod" data-go="' + m.id + '"><div class="top"><div class="ico">' + '<span style="font-size:18px">💊</span>' + '</div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">PH-' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + m.st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(p.settings.name) + '</span><span class="go">فتح ←</span></div></div>';
    }).join('');

    return head('نظرة عامة — الصيدلية', [p.settings.name, p.settings.addr, new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' })].filter(function(x){return String(x||'').trim()}).map(esc).join(' · '),
      '<button class="btn" data-go="pharm-stock">المخزون</button><button class="btn primary" data-go="pharm">بيع جديد</button>',
      '<span class="chip gold">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات النهارده', money(S.todayTotal), fmt(S.todayCount) + ' فاتورة', 'gold') +
      kpi('مكسب النهارده', money(S.todayProfit), 'بيع ناقص تكلفة', S.todayProfit > 0 ? 'green' : '') +
      kpi('قيمة المخزون', money(S.stockCost), fmt(S.items) + ' تشغيلة', 'blue') +
      kpi('قرب ينتهي', fmt(S.near), 'قيمته ' + money(S.nearValue), S.near ? 'orange' : 'green') +
      kpi('روشتات مستنية', fmt(S.rxOpen), fmt(p.rx.length) + ' روشتة إجمالًا', S.rxOpen ? 'purple' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px">' +
      '<div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' + fmt(R.length) + ' تنبيه</span></div>' + alertHtml + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>أقرب صلاحيات</h2><div class="spacer"></div><span class="chip gold">' + fmt(S.near) + ' صنف</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الدوا</th><th>فاضل</th><th>الكمية</th></tr></thead><tbody>' +
      (nearList(p).slice(0, 6).map(function (i) { return '<tr><td><b>' + esc(i.name) + '</b></td><td class="num" style="color:' + (itemDays(i) <= 30 ? 'var(--red)' : 'var(--orange)') + '">' + fmt(itemDays(i)) + ' يوم</td><td class="num">' + fmt(i.qty) + '</td></tr>'; }).join('') || '<tr><td colspan="3" style="padding:16px;color:var(--muted)">مفيش صلاحيات قربت.</td></tr>') +
      '</tbody></table></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات الصيدلية</h2><div class="spacer"></div><span class="chip gold">' + fmt(cards.length) + ' وحدة</span></div>' +
      '<div style="padding:14px" class="mods-grid">' + modsHtml + '</div></div>';
  }

  /* ---------- فاتورة ---------- */
  function receipt(id) {
    var p = load();
    var s = p.sales.filter(function (x) { return x.id === id; })[0];
    if (!s) return;
    var host = $('rxPrint');
    if (!host) { host = document.createElement('div'); host.id = 'rxPrint'; document.body.appendChild(host); }
    var rest = s.total - (s.paid || 0);
    host.innerHTML = '<div class="rx-sheet">' +
      '<div class="rx-top"><div><div class="rx-clinic">' + esc(p.settings.name) + '</div>' +
      '<div class="rx-doc">' + esc(p.settings.addr) + '</div><div class="rx-meta">' + esc(p.settings.phone) + '</div></div>' +
      '<div class="rx-r"><div class="rx-meta">' + new Date(s.ts).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' }) + '</div>' +
      '<div class="rx-meta">فاتورة: <span class="mono">' + esc(s.id) + '</span></div></div></div>' +
      '<div class="rx-line"></div>' +
      '<div class="rx-pt"><b>' + esc(s.customer) + '</b></div>' +
      '<ol class="rx-items">' + s.lines.map(function (l) {
        return '<li class="rx-drug"><div class="rx-dname">' + esc(l.name) + '</div>' +
          '<div class="rx-dline"><span>الكمية:</span> ' + fmt(l.qty) + ' · <span>السعر:</span> ' + money(l.price) + ' · <span>الإجمالي:</span> ' + money(l.price * l.qty) + '</div></li>';
      }).join('') + '</ol>' +
      '<div class="rx-foot"><div><b>الحساب:</b> الإجمالي ' + money(s.total) + ' · مدفوع ' + money(s.paid) + ' · متبقي ' + money(rest) + '</div>' +
      '<div class="rx-sign">شكرًا — ' + esc(p.settings.name) + '</div></div>' +
      '<div class="rx-disc">الفاتورة دي صادرة من بيانات الصيدلية على الجهاز — الدوا بروشتة الدكتور، والجرعة مسؤولية الدكتور.</div></div>';
    document.body.classList.add('rx-printing');
    setTimeout(function () { window.print(); setTimeout(function () { document.body.classList.remove('rx-printing'); }, 400); }, 60);
  }

  /* ---------- الاستيراد من العيادة ---------- */
  function syncFromClinic() {
    var p = load();
    if (!window.QClinic) return 0;
    var c = window.QClinic.load(), added = 0;
    (c.visits || []).forEach(function (v) {
      if (v.status !== 'خلص' || !(v.items || []).length) return;
      if (p.rx.some(function (r) { return r.visitId === v.id; })) return;
      var pt = (c.patients || []).filter(function (x) { return x.id === v.pid; })[0] || {};
      p.rx.push({ id: uid('RX'), visitId: v.id, ts: (v.date || today()) + 'T' + (v.time || '09:00') + ':00',
        patient: pt.name || 'مريض', doctor: (c.settings && c.settings.doctor) || '—',
        items: v.items.map(function (i) { return { name: i.name, qty: i.qty || 1, dispensed: 0 }; }), status: 'مستنية' });
      added++;
    });
    if (added) save(p);
    return added;
  }

  function dispense(id) {
    var p = load();
    var r = p.rx.filter(function (x) { return x.id === id; })[0];
    if (!r) return;
    window.__pb = [];
    (r.items || []).forEach(function (it) {
      var hit = p.items.filter(function (x) { return x.name === it.name && x.qty > 0; })[0];
      if (!hit) hit = p.items.filter(function (x) { return x.name.indexOf(it.name) > -1 && x.qty > 0; })[0];
      if (hit) {
        var l = basket().filter(function (x) { return x.id === hit.id; })[0];
        if (l) l.qty += (it.qty || 1); else basket().push({ id: hit.id, name: hit.name, active: hit.active, price: hit.price, cost: hit.cost, qty: it.qty || 1, max: hit.qty });
      }
    });
    window.__pRxId = r.id; window.__pRxPatient = r.patient;
    window.__qarar2.go('pharm');
  }

  /* ---------- الربط ---------- */
  function bind() {
    var s = $('pSearch');
    if (s) {
      s.oninput = function () {
        var host = $('pResults');
        if (host) { host.innerHTML = resultsHtml(load(), this.value); bindAdd(); }
      };
    }
    bindAdd();
    paintBasket();
    var c = $('pCheckout');
    if (c) c.onclick = function () {
      var res = checkout();
      var msg = $('pMsg');
      if (!res.ok) { if (msg) msg.textContent = res.msg; return; }
      window.__qarar2.go('pharm');
      var m2 = $('pMsg');
      if (m2) m2.textContent = 'تم البيع — ' + money(res.sale.total);
    };
    document.querySelectorAll('[data-print]').forEach(function (b) { b.onclick = function () { receipt(this.getAttribute('data-print')); }; });

    document.querySelectorAll('[data-ptab]').forEach(function (b) { b.onclick = function () { window.__pTab = this.getAttribute('data-ptab'); window.__qarar2.go('pharm-stock'); }; });
    document.querySelectorAll('[data-iret]').forEach(function (b) {
      b.onclick = function () {
        var p = load(), it = findItem(p, this.getAttribute('data-iret'));
        if (!it) return;
        p.log.push({ ts: new Date().toISOString(), txt: 'مرتجع للمورد: ' + it.name + ' × ' + it.qty + ' — ' + it.supplier });
        it.qty = 0; it.returned = true; save(p);
        window.__qarar2.go('pharm-stock');
      };
    });
    document.querySelectorAll('[data-iedit]').forEach(function (b) {
      b.onclick = function () {
        var p = load(), it = findItem(p, this.getAttribute('data-iedit'));
        if (!it) return;
        var q = prompt('الكمية الجديدة لـ ' + it.name, it.qty);
        if (q == null) return;
        it.qty = Math.max(0, Number(q) || 0);
        var pr = prompt('سعر البيع', it.price);
        if (pr != null) it.price = Math.max(0, Number(pr) || it.price);
        var ex = prompt('الصلاحية — اكتبها بالعربي (مثال: 17 ديسمبر 2027)', window.QAr ? window.QAr.date(it.expiry) : it.expiry);
        if (ex != null) { var isoEx = window.QUI ? window.QUI.parseArDate(ex) : null; if (!isoEx) { alert('مش فاهم التاريخ — اكتبه زي: 17 ديسمبر 2027'); return; } ex = isoEx; }
        if (ex && /^\d{4}-\d{2}-\d{2}$/.test(ex)) it.expiry = ex;
        save(p);
        window.__qarar2.go('pharm-stock');
      };
    });
    if (window.QUI && $('iExp')) window.QUI.bindDate('iExp');
    var ia = $('iAdd');
    if (ia) ia.onclick = function () {
      var p = load();
      var nm = ($('iName').value || '').trim();
      if (!nm) { $('iName').focus(); return; }
      p.items.push({ id: uid('IT'), name: nm, active: ($('iActive').value || '').trim(), form: ($('iForm').value || '').trim(),
        batch: ($('iBatch').value || '').trim() || 'B' + String(Date.now()).slice(-4), expiry: (window.QUI ? window.QUI.dateValue('iExp') : null) || addDays(365),
        qty: Number($('iQty').value) || 0, cost: Number($('iCost').value) || 0, price: Number($('iPrice').value) || 0,
        supplier: '', min: 10, rxOnly: false, sold: 0, added: today() });
      save(p);
      window.__qarar2.go('pharm-stock');
    };
    var ra = $('rxAdd');
    if (ra) ra.onclick = function () {
      var p = load();
      var pt = ($('rxPatient').value || '').trim();
      var dr = ($('rxDrug').value || '').trim();
      if (!pt || !dr) { if (!pt) $('rxPatient').focus(); else $('rxDrug').focus(); return; }
      p.rx.push({ id: uid('RX'), ts: new Date().toISOString(), patient: pt, doctor: ($('rxDoctor').value || '').trim() || '—',
        items: [{ name: dr, qty: Number($('rxQty').value) || 1, dispensed: 0 }], status: 'مستنية' });
      save(p);
      window.__qarar2.go('pharm-rx');
    };
    document.querySelectorAll('[data-rdisp]').forEach(function (b) { b.onclick = function () { dispense(this.getAttribute('data-rdisp')); }; });
    document.querySelectorAll('[data-rview]').forEach(function (b) {
      b.onclick = function () {
        var p = load(), r = p.rx.filter(function (x) { return x.id === this.getAttribute('data-rview'); }.bind(this))[0];
        if (!r) return;
        alert('روشتة ' + r.id + '\n' + r.patient + '\n' + (r.items || []).map(function (i) { return i.name + ' × ' + i.qty; }).join('\n'));
      };
    });
  }
  function bindAdd() {
    document.querySelectorAll('[data-padd]').forEach(function (b) { b.onclick = function () { addToBasket(this.getAttribute('data-padd')); }; });
  }

  /* كتالوج الصيدلية: الأصناف المختارة بتتحول لدفعات في المخزون بسعرها وتكلفتها */
  window.__qPharmCatalog = function () {
    if (!window.QCatalog) return;
    QCatalog.open('صيدلية', function (picked) {
      var p = load(), n = 0;
      picked.forEach(function (x) {
        if (p.items.some(function (i) { return String(i.name).trim() === x.n; })) return;
        p.items.push({ id: uid('IT'), name: x.n, active: '', form: x.u || '', qty: 0, cost: x.co || 0, price: x.p || 0,
          batch: '', exp: '', supplier: '', rxOnly: false, added: today() });
        n++;
      });
      save(p);
      window.__qarar2.go('pharm-stock');
      try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتضاف ' + fmt(n) + ' صنف لكتالوج الصيدلية'); } catch (e) {}
    });
  };

  window.QPharm = { render: function (r) { return r === 'stock' ? viewStock() : r === 'rx' ? viewRx() : r === 'report' ? viewReport() : r === 'hub' ? viewHub() : viewSell(); },
    bind: bind, stats: stats, rules: rules, load: load, save: save, receipt: receipt, syncFromClinic: syncFromClinic, viewHub: viewHub };
  document.addEventListener('DOMContentLoaded', function () { setTimeout(function () { try { syncFromClinic(); } catch (e) {} }, 500); });
})();
