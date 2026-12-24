/* QARAR — مباني المحل: مشهد تشغيلي أصلي بهوية «قرار» (كريمي/كحلي/كورال/
   خوخي/تيل) مستوحى من مبدأ عرض المنشأة كمبانٍ فقط، بلا نسخ أصول أو
   تخطيط أي منتج آخر. كل مبنى مربوط ببيانات حقيقية متاحة (فرع/مخزون/
   استلام/خزنة/مستحق مورد/مزامنة) وحالته نصية لا لون فقط. غياب البيانات
   = حالة فارغة صادقة وخطوة إدخال، بلا أرقام أو فروع مخترعة.
   SVG خفيف + transform/opacity، دخول مرة واحدة، وreduced motion أو
   Save-Data/2G = حالة نهائية هادئة. */
(function () {
  'use strict';
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(num(n)) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '⁦' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '⁩ ج'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var STATUS = {
    ok: { label: 'تمام', color: '#0B5E57' },
    warn: { label: 'محتاج متابعة', color: '#B7791F' },
    danger: { label: 'تنبيه', color: '#C7431F' },
    neutral: { label: 'هادي', color: '#12233F' }
  };
  var ROOF = { shop: '#C7431F', branch: '#12233F', warehouse: '#0B5E57',
    receiving: '#E8A87C', cashier: '#12233F', supplier: '#8A5A44', sync: '#52637A' };

  /* حالة نقية قابلة للاختبار: المدخلات أرقام/قوائم حقيقية أو null عند
     غياب المصدر، والمخرجات مبانٍ بحالة وتفاصيل ومسار إجراء. */
  function stateFromData(input) {
    input = input || {};
    var branches = Array.isArray(input.branches) ? input.branches.filter(Boolean) : [];
    var items = Array.isArray(input.items) ? input.items.filter(Boolean) : [];
    var hasData = !!(branches.length || items.length || input.drawer != null ||
      num(input.supplierDue) > 0 || num(input.openPOs) > 0 || input.shopName);
    if (!hasData) return { empty: true, buildings: [] };
    var out = [], low = 0, outStock = 0, stockValue = 0;
    items.forEach(function (it) {
      var st = num(it.stock), min = num(it.min != null ? it.min : it.reorder);
      if (st <= 0) outStock++;
      else if (min > 0 && st <= min) low++;
      stockValue += st * num(it.cost);
    });
    if (branches.length) {
      branches.slice(0, 4).forEach(function (b, i) {
        out.push({ id: 'branch-' + (b.id || i), kind: i === 0 ? 'shop' : 'branch',
          name: String(b.name || ('فرع ' + (i + 1))),
          status: i === 0 && outStock > 0 ? 'danger' : i === 0 && low > 0 ? 'warn' : 'ok',
          badge: i === 0 && outStock > 0 ? outStock + ' نفد' : i === 0 && low > 0 ? low + ' قرب يخلص' : '',
          detail: [b.city ? 'المدينة: ' + b.city : 'فرع مسجل في بيانات المحل',
            i === 0 && items.length ? 'أصناف مسجلة: ' + fmt(items.length) : ''],
          route: 'branches', action: 'افتح الفروع' });
      });
      if (branches.length > 4) out.push({ id: 'branch-more', kind: 'branch',
        name: '+' + (branches.length - 4) + ' فروع', status: 'neutral', badge: '',
        detail: ['كل الفروع في شاشة الفروع'], route: 'branches', action: 'افتح الفروع' });
    } else if (input.shopName || items.length) {
      out.push({ id: 'shop-main', kind: 'shop', name: String(input.shopName || 'المحل'),
        status: outStock > 0 ? 'danger' : low > 0 ? 'warn' : 'ok',
        badge: outStock > 0 ? outStock + ' نفد' : low > 0 ? low + ' قرب يخلص' : '',
        detail: [items.length ? 'أصناف مسجلة: ' + fmt(items.length) : 'لسه مفيش أصناف مسجلة',
          'مفيش فروع مسجلة — ده مبنى المحل نفسه مش فرع مخترع'],
        route: 'branches', action: 'سجّل فرع' });
    }
    if (items.length) {
      out.push({ id: 'warehouse', kind: 'warehouse', name: 'المخزن',
        status: outStock > 0 ? 'danger' : low > 0 ? 'warn' : 'ok',
        badge: outStock > 0 ? outStock + ' نفد' : low > 0 ? low + ' منخفض' : fmt(items.length) + ' صنف',
        detail: ['قيمة المخزون بالتكلفة: ' + money(stockValue),
          'نفد: ' + fmt(outStock) + ' · قرب يخلص: ' + fmt(low)],
        route: 'shortages', action: 'شوف النواقص' });
    }
    if (num(input.openPOs) > 0 || num(input.purchasingOpen) > 0) {
      out.push({ id: 'receiving', kind: 'receiving', name: 'الاستلام',
        status: 'warn', badge: num(input.openPOs) > 0 ? fmt(input.openPOs) + ' طلب وارد' : money(input.purchasingOpen),
        detail: [num(input.openPOs) > 0 ? 'طلبات شراء مفتوحة/في الطريق: ' + fmt(input.openPOs) : '',
          num(input.purchasingOpen) > 0 ? 'مفتوح فواتير مشتريات: ' + money(input.purchasingOpen) : ''],
        route: 'purchasing', action: 'افتح دفتر الموردين' });
    }
    if (input.drawer != null || input.bank != null || input.wallet != null) {
      var drawer = num(input.drawer);
      out.push({ id: 'cashier', kind: 'cashier', name: 'الكاشير والخزنة',
        status: drawer < 0 ? 'danger' : 'ok',
        badge: 'درج ' + money(drawer),
        detail: ['الدرج: ' + money(drawer) + ' · البنك: ' + money(input.bank) + ' · المحفظة: ' + money(input.wallet),
          input.salesToday != null ? 'مبيعات النهارده المسجلة: ' + money(input.salesToday) : ''],
        route: 'cashbox', action: 'افتح الخزنة' });
    }
    if (num(input.supplierDue) > 0 || num(input.supplierAdvance) > 0 || num(input.purchasingOpen) > 0) {
      out.push({ id: 'suppliers', kind: 'supplier', name: 'الموردين',
        status: num(input.supplierDue) > 0 ? 'warn' : 'ok',
        badge: num(input.supplierDue) > 0 ? 'مستحق ' + money(input.supplierDue) : 'مقدمة ' + money(input.supplierAdvance),
        detail: ['مستحق دفتر المورد: ' + money(input.supplierDue),
          num(input.supplierAdvance) > 0 ? 'دفعات مقدمة عند الموردين: ' + money(input.supplierAdvance) : '',
          num(input.purchasingOpen) > 0 && num(input.supplierDue) > 0
            ? 'تنبيه مطابقة: فيه مفتوح فواتير مشتريات ' + money(input.purchasingOpen) +
              ' جنب مستحق الدفتر — مصادر متوازية تاريخيًا، راجع قبل الجمع عشان نفس الدين ما يتحسبش مرتين'
            : ''],
        route: 'purchasing', action: 'افتح دفتر الموردين' });
    }
    if (input.pendingSync != null || input.syncError) {
      out.push({ id: 'sync', kind: 'sync', name: 'المزامنة',
        status: input.syncError ? 'danger' : num(input.pendingSync) > 0 ? 'warn' : 'ok',
        badge: input.syncError ? 'فيه خطأ' : num(input.pendingSync) > 0 ? fmt(input.pendingSync) + ' معلّق' : 'متزامن',
        detail: [input.syncError ? String(input.syncError)
          : num(input.pendingSync) > 0 ? 'عمليات مستنية المزامنة: ' + fmt(input.pendingSync) + ' — البيع المحلي شغال'
          : 'مفيش عمليات معلّقة'],
        route: 'settings', action: 'افتح الإعدادات' });
    }
    out.forEach(function (b) { b.detail = b.detail.filter(Boolean); });
    return { empty: false, buildings: out };
  }

  function collect() {
    var input = {};
    try {
      var D = window.QD && window.QD.load ? window.QD.load() : null;
      if (D) {
        input.branches = D.branches || [];
        input.items = D.items || [];
        input.shopName = (D.profile && (D.profile.shopName || D.profile.storeName)) || D.shopName || '';
        if (D.blank && !input.items.length && !input.branches.length) input.shopName = '';
      }
    } catch (e) {}
    try {
      if (window.QCashbox && window.QCashbox.load) {
        var p = window.QCashbox.load();
        input.drawer = window.QCashbox.drawer(p);
        input.bank = window.QCashbox.bank(p);
        input.wallet = window.QCashbox.wallet(p);
        if (window.QCashbox.salesToday) input.salesToday = window.QCashbox.salesToday(p);
      }
    } catch (e2) {}
    try {
      if (window.QCRM && window.QCRM.suppliers) {
        var due = 0, adv = 0, open = 0;
        window.QCRM.suppliers({}).forEach(function (s) {
          if (num(s.balance) > 0) due += num(s.balance); else adv += -num(s.balance);
          open += num(s.posOpen);
        });
        input.supplierDue = Math.round(due * 100) / 100;
        input.supplierAdvance = Math.round(adv * 100) / 100;
        input.openPOs = open;
      }
    } catch (e3) {}
    try {
      if (window.QPurchasing && window.QPurchasing.totalPayable) {
        var tp = window.QPurchasing.totalPayable(window.QPurchasing.load());
        input.purchasingOpen = num(tp && tp.total != null ? tp.total : tp);
      }
    } catch (e4) {}
    try {
      var sy = window.QSync && window.QSync.state ? window.QSync.state() : null;
      if (sy) { input.pendingSync = num(sy.pending); input.syncError = sy.error || ''; }
    } catch (e5) {}
    return stateFromData(input);
  }

  function svgFor(b) {
    var roof = ROOF[b.kind] || ROOF.shop;
    var win = STATUS[b.status] ? STATUS[b.status].color : STATUS.neutral.color;
    var tall = b.kind === 'warehouse' || b.kind === 'supplier';
    var bodyY = tall ? 18 : 26, bodyH = tall ? 40 : 32;
    var wins = '';
    for (var r = 0; r < (tall ? 3 : 2); r++) for (var c = 0; c < 3; c++) {
      var lit = (r * 3 + c) % 3 !== 2;
      wins += '<rect x="' + (16 + c * 14) + '" y="' + (bodyY + 6 + r * 11) +
        '" width="8" height="7" rx="1.5" fill="' + (lit ? win : '#EAD9C2') +
        '" opacity="' + (lit ? '0.9' : '0.7') + '"/>';
    }
    return '<svg viewBox="0 0 72 64" width="72" height="64" aria-hidden="true" focusable="false">' +
      '<polygon points="6,' + bodyY + ' 36,' + (bodyY - 14) + ' 66,' + bodyY + '" fill="' + roof + '"/>' +
      '<rect x="10" y="' + bodyY + '" width="52" height="' + bodyH + '" rx="3" fill="#FFFFFF" stroke="#12233F" stroke-width="2"/>' +
      wins +
      '<rect x="31" y="' + (bodyY + bodyH - 14) + '" width="10" height="14" rx="2" fill="#FDEEE6" stroke="#12233F" stroke-width="1.6"/>' +
      '<circle cx="36" cy="' + (bodyY - 6) + '" r="3" fill="' + win + '" stroke="#FFFFFF" stroke-width="1.4"/></svg>';
  }

  var selectedId = '', userPicked = false;
  function calm() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      var c = navigator.connection || {};
      return !!(c.saveData || /2g/.test(String(c.effectiveType || '')));
    } catch (e) { return false; }
  }
  function renderHTML(state) {
    state = state || collect();
    if (state.empty || !state.buildings.length) {
      return '<section class="qb-card" id="qBuildingsCard" aria-label="مباني المحل">' +
        '<div class="qb-head"><h2>مباني المحل</h2><span class="qb-sub">مشهد تشغيلي من بياناتك الحقيقية</span></div>' +
        '<div class="qb-empty"><p>لسه مفيش بيانات نبني عليها المشهد — لا فروع ولا أصناف مسجلة.</p>' +
        '<p>ابدأ بإضافة صنف أو تسجيل فرع، والمباني هتظهر بحالتها الحقيقية هنا.</p>' +
        '<button type="button" class="btn primary qb-cta" data-go="start">ابدأ من هنا</button></div></section>';
    }
    if (!userPicked || !state.buildings.some(function (b) { return b.id === selectedId; })) {
      var urgent = state.buildings.filter(function (b) { return b.status === 'danger'; })[0] ||
        state.buildings.filter(function (b) { return b.status === 'warn'; })[0] || state.buildings[0];
      selectedId = urgent.id;
    }
    var sel = state.buildings.filter(function (b) { return b.id === selectedId; })[0];
    var scene = state.buildings.map(function (b, i) {
      var st = STATUS[b.status] || STATUS.neutral;
      return '<button type="button" class="qb-b' + (b.id === selectedId ? ' qb-sel' : '') +
        '" data-qb="' + esc(b.id) + '" style="--d:' + (i * 50) + 'ms" aria-pressed="' +
        (b.id === selectedId) + '" aria-label="' + esc(b.name + ' — الحالة: ' + st.label +
          (b.badge ? ' — ' + b.badge : '')) + '">' + svgFor(b) +
        '<span class="qb-name">' + esc(b.name) + '</span>' +
        '<span class="qb-badge qb-' + b.status + '">' + esc(b.badge || st.label) + '</span></button>';
    }).join('');
    var legend = Object.keys(STATUS).map(function (k) {
      return '<span class="qb-leg"><i style="background:' + STATUS[k].color + '"></i>' + STATUS[k].label + '</span>';
    }).join('');
    var list = state.buildings.map(function (b) {
      return '<li><b>' + esc(b.name) + '</b> — ' + esc((STATUS[b.status] || STATUS.neutral).label) +
        (b.badge ? ' · ' + esc(b.badge) : '') + '</li>';
    }).join('');
    return '<section class="qb-card' + (calm() ? ' qb-calm' : '') + '" id="qBuildingsCard" aria-label="مباني المحل">' +
      '<div class="qb-head"><h2>مباني المحل</h2><span class="qb-sub">اضغط مبنى لعرض حالته الحقيقية</span>' +
      '<button type="button" class="btn sm ghost qb-open" data-go="buildings">المشهد الكامل</button></div>' +
      '<div class="qb-scene" role="group" aria-label="مباني المحل وحالتها">' + scene + '</div>' +
      '<div class="qb-ground" aria-hidden="true"></div>' +
      '<div class="qb-legend" aria-label="دليل الحالات">' + legend + '</div>' +
      '<div class="qb-inspector" aria-live="polite"><h3>' + esc(sel.name) +
      ' <span class="qb-badge qb-' + sel.status + '">' + esc((STATUS[sel.status] || STATUS.neutral).label) + '</span></h3>' +
      sel.detail.map(function (d) { return '<p>' + esc(d) + '</p>'; }).join('') +
      '<button type="button" class="btn sm primary qb-cta" data-go="' + esc(sel.route) + '">' + esc(sel.action) + '</button></div>' +
      '<details class="qb-list"><summary>قائمة نصية بالمباني والحالات</summary><ul>' + list + '</ul></details>' +
      '</section>';
  }

  function rerender(card) {
    if (!card || !card.parentNode) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = renderHTML(collect());
    var next = tmp.firstChild;
    card.parentNode.replaceChild(next, card);
    var btn = next.querySelector('[data-qb="' + selectedId + '"]');
    if (btn) btn.focus({ preventScroll: true });
  }
  var bound = false;
  function bindDelegation() {
    if (bound || typeof document === 'undefined') return;
    bound = true;
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest ? e.target.closest('[data-qb]') : null;
      if (!t) return;
      selectedId = t.getAttribute('data-qb'); userPicked = true;
      rerender(t.closest('#qBuildingsCard'));
    });
  }
  function mountHub() {
    try {
      var view = document.getElementById('view');
      if (!view || window.__lastRoute !== 'hub') return;
      if (view.querySelector('#qBuildingsCard')) return;
      var kpis = view.querySelector('.kpis');
      if (!kpis) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = renderHTML(collect());
      kpis.parentNode.insertBefore(tmp.firstChild, kpis.nextSibling);
    } catch (e) {}
  }
  function install() {
    bindDelegation();
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen('buildings', { label: 'مباني المحل', group: 'نظرة عامة', icon: 'hub',
          render: function () {
            return '<div class="page-head"><div><h1>مباني المحل</h1>' +
              '<div class="desc">كل مبنى بحالته الحقيقية من بيانات المحل — اضغط أي مبنى للتفاصيل.</div></div></div>' +
              renderHTML(collect());
          } });
      }
    } catch (e) {}
    try {
      var view = document.getElementById('view');
      if (view && window.MutationObserver) {
        var scheduled = false;
        new MutationObserver(function () {
          if (scheduled) return;
          scheduled = true;
          setTimeout(function () { scheduled = false; mountHub(); }, 60);
        }).observe(view, { childList: true });
      }
      mountHub();
    } catch (e2) {}
  }
  window.QBuildings = { collect: collect, renderHTML: renderHTML, stateFromData: stateFromData,
    select: function (id) { selectedId = String(id || ''); userPicked = true; } };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
    else install();
  }
})();
