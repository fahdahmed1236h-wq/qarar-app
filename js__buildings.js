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

  function byKind(buildings, kinds) {
    return buildings.filter(function (b) { return kinds.indexOf(b.kind) >= 0; })[0] || null;
  }
  function beacon(x, y, b) {
    var c = b && STATUS[b.status] ? STATUS[b.status].color : '#9AA7B8';
    return '<circle cx="' + x + '" cy="' + y + '" r="11" fill="' + c +
      '" stroke="#FFFFFF" stroke-width="4"/>';
  }
  function windows(x, y, cols, rows, dx, dy, color) {
    var out = '';
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var lit = (r * 3 + c) % 4 !== 3;
      out += '<rect x="' + (x + c * dx) + '" y="' + (y + r * dy) +
        '" width="24" height="20" rx="3" fill="' + (lit ? color : '#EAD9C2') +
        '" opacity="' + (lit ? '.88' : '.75') + '"/>';
    }
    return out;
  }
  function tree(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<rect x="-4" y="18" width="8" height="34" rx="3" fill="#8A5A44"/>' +
      '<circle cx="0" cy="0" r="27" fill="#0B5E57"/><circle cx="-20" cy="14" r="19" fill="#17806F"/>' +
      '<circle cx="20" cy="14" r="20" fill="#0E6B60"/></g>';
  }
  /* مجمع واحد كبير متعدد الأجنحة، رسم أصلي بالكامل. الأقسام مربوطة
     بالمباني/الحالات الحقيقية، والأزرار الشفافة فوقه للضغط والوصول. */
  function complexSVG(state) {
    var bs = state && state.buildings ? state.buildings : [];
    var shop = byKind(bs, ['shop']), branch = byKind(bs, ['branch']),
      warehouse = byKind(bs, ['warehouse']), receiving = byKind(bs, ['receiving']),
      supplier = byKind(bs, ['supplier']), cashier = byKind(bs, ['cashier']),
      sync = byKind(bs, ['sync']);
    var shopName = shop ? String(shop.name).slice(0, 20) : 'المحل الرئيسي';
    var flow = receiving || supplier;
    return '<svg class="qb-svg" viewBox="40 45 720 535" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="qbSky" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#FFF3DF"/><stop offset="1" stop-color="#FDEEE6"/></linearGradient>' +
      '<linearGradient id="qbGlass" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#17806F"/><stop offset="1" stop-color="#0B3F4A"/></linearGradient></defs>' +
      '<rect width="800" height="620" fill="url(#qbSky)"/>' +
      '<circle cx="694" cy="76" r="34" fill="#F6C177" opacity=".85"/>' +
      '<g fill="#FFFFFF" opacity=".82"><ellipse cx="118" cy="82" rx="62" ry="20"/><ellipse cx="158" cy="70" rx="42" ry="18"/>' +
      '<ellipse cx="610" cy="112" rx="54" ry="16"/></g>' +
      '<g fill="#12233F" opacity=".07"><rect x="18" y="210" width="54" height="190"/><rect x="82" y="168" width="42" height="232"/>' +
      '<rect x="700" y="190" width="48" height="210"/><rect x="748" y="238" width="38" height="162"/></g>' +
      '<polygon points="24,452 400,316 776,452 400,602" fill="#DDEEE8"/>' +
      '<polygon points="112,454 400,348 688,454 400,562" fill="#F3E3CB"/>' +
      '<polygon points="344,448 456,448 512,566 288,566" fill="#EAD9C2"/>' +
      '<polygon points="0,548 800,468 800,620 0,620" fill="#33415C"/>' +
      '<path d="M0 590 L800 510" stroke="#FFF8EE" stroke-width="6" stroke-dasharray="34 26" opacity=".8"/>' +
      (flow ? '<path class="qb-flow-line" d="M512 492 C580 470 650 478 724 452" fill="none" stroke="#C7431F" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 16"/>' : '') +
      /* جناح الفروع الخلفي */
      '<g><polygon points="238,250 294,218 294,398 238,430" fill="#E8EDF3"/>' +
      '<polygon points="112,250 238,250 238,430 112,430" fill="#FFFFFF"/>' +
      '<polygon points="94,252 174,204 312,204 254,252" fill="#12233F"/>' +
      '<polygon points="174,204 312,204 294,218 238,250" fill="#243A5E"/>' +
      windows(132, 292, 3, 3, 36, 38, branch && branch.status === 'danger' ? '#C7431F' : '#F6C177') +
      '<rect x="126" y="260" width="98" height="26" rx="6" fill="#FDEEE6"/>' +
      '<text x="175" y="279" text-anchor="middle" font-size="17" font-weight="700" fill="#12233F">الفروع</text>' +
      '<rect x="160" y="392" width="34" height="38" rx="4" fill="url(#qbGlass)"/></g>' +
      /* المبنى الرئيسي الكبير */
      '<g><polygon points="510,205 594,156 594,402 510,452" fill="#FDEEE6"/>' +
      '<polygon points="292,205 510,205 510,452 292,452" fill="#FFFFFF"/>' +
      '<polygon points="510,205 594,156 594,402 510,452" fill="#F7DCC8" opacity=".72"/>' +
      '<polygon points="270,208 374,148 614,148 532,208" fill="#C7431F"/>' +
      '<polygon points="330,192 402,158 562,158 492,192" fill="#E4572E" opacity=".55"/>' +
      '<g fill="#12233F" opacity=".88"><polygon points="382,176 424,160 462,160 424,176"/>' +
      '<polygon points="468,176 506,160 544,160 510,176"/></g>' +
      '<rect x="318" y="216" width="174" height="34" rx="8" fill="#12233F"/>' +
      '<text x="405" y="239" text-anchor="middle" font-size="19" font-weight="700" fill="#FFFFFF">' + esc(shopName) + '</text>' +
      windows(316, 268, 2, 3, 42, 42, shop && shop.status === 'danger' ? '#C7431F' : '#F6C177') +
      windows(438, 268, 2, 3, 42, 42, shop && shop.status === 'warn' ? '#E8A33D' : '#9AD1C8') +
      '<g fill="#F6C177" opacity=".9"><polygon points="528,230 556,214 556,238 528,254"/>' +
      '<polygon points="528,276 556,260 556,284 528,300"/><polygon points="528,322 556,306 556,330 528,346"/></g>' +
      '<polygon points="360,368 470,368 450,342 380,342" fill="#C7431F"/>' +
      '<path d="M386 344 L398 368 M415 344 L415 368 M444 344 L432 368" stroke="#FFF8EE" stroke-width="5"/>' +
      '<rect x="378" y="368" width="74" height="84" fill="url(#qbGlass)"/>' +
      '<path d="M415 368 V452 M378 410 H452" stroke="#FFF8EE" stroke-width="4" opacity=".75"/></g>' +
      /* برج الإدارة والمزامنة */
      '<g><polygon points="470,118 508,96 508,190 470,212" fill="#FDEEE6"/>' +
      '<rect x="378" y="118" width="92" height="94" fill="#FFFFFF"/>' +
      '<polygon points="364,120 424,80 520,80 484,120" fill="#12233F"/>' +
      windows(394, 136, 2, 2, 36, 34, sync && sync.status === 'danger' ? '#C7431F' : '#9AD1C8') +
      '<circle cx="424" cy="104" r="17" fill="#C7431F"/><text x="424" y="111" text-anchor="middle" font-size="17" font-weight="800" fill="#FFFFFF">ق</text>' +
      '<path d="M548 148 V88" stroke="#12233F" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M526 104 Q548 84 570 104 M516 120 Q548 92 580 120" fill="none" stroke="#0B5E57" stroke-width="5" stroke-linecap="round"/></g>' +
      /* جناح المخزن ورصيف التحميل */
      '<g><polygon points="690,300 744,266 744,430 690,464" fill="#EAD9C2"/>' +
      '<polygon points="546,300 690,300 690,464 546,464" fill="#FFF8EE"/>' +
      '<polygon points="530,302 620,250 760,250 706,302" fill="#0B5E57"/>' +
      '<g fill="#DDEEE8"><polygon points="590,282 628,262 664,262 630,282"/><polygon points="652,282 688,264 720,264 688,282"/></g>' +
      '<rect x="566" y="316" width="104" height="28" rx="7" fill="#12233F"/>' +
      '<text x="618" y="336" text-anchor="middle" font-size="18" font-weight="700" fill="#FFFFFF">المخزن</text>' +
      '<rect x="590" y="356" width="78" height="108" fill="#CBD6E2" stroke="#12233F" stroke-width="3"/>' +
      '<path d="M590 374 H668 M590 392 H668 M590 410 H668 M590 428 H668 M590 446 H668" stroke="#8FA0B5" stroke-width="4"/>' +
      '<rect x="554" y="362" width="24" height="24" rx="3" fill="' +
        (warehouse && warehouse.status === 'danger' ? '#C7431F' : '#F6C177') + '"/>' +
      '<polygon points="536,464 724,464 758,496 506,496" fill="#B9C4D2"/>' +
      '<g fill="#E8A87C" stroke="#8A5A44" stroke-width="2"><rect x="540" y="438" width="34" height="28"/><rect x="552" y="412" width="30" height="26"/></g></g>' +
      /* جناح الكاشير الأمامي */
      '<g><polygon points="372,392 422,360 422,472 372,504" fill="#FDEEE6"/>' +
      '<polygon points="188,392 372,392 372,504 188,504" fill="#FFFFFF"/>' +
      '<polygon points="172,394 282,350 438,350 390,394" fill="#C7431F"/>' +
      '<path d="M224 372 L246 394 M282 356 L282 394 M340 372 L318 394" stroke="#FFF8EE" stroke-width="6"/>' +
      '<rect x="214" y="408" width="132" height="28" rx="7" fill="#12233F"/>' +
      '<text x="280" y="428" text-anchor="middle" font-size="18" font-weight="700" fill="#FFFFFF">الكاشير والخزنة</text>' +
      '<rect x="208" y="446" width="62" height="58" fill="url(#qbGlass)"/>' +
      '<rect x="286" y="446" width="62" height="58" fill="url(#qbGlass)"/>' +
      '<path d="M239 446 V504 M317 446 V504" stroke="#FFF8EE" stroke-width="4" opacity=".7"/></g>' +
      /* شاحنة الاستلام */
      '<g class="qb-truck"><rect x="536" y="478" width="158" height="76" rx="8" fill="#FFFFFF" stroke="#12233F" stroke-width="3"/>' +
      '<rect x="536" y="478" width="158" height="18" fill="#C7431F"/>' +
      '<text x="615" y="526" text-anchor="middle" font-size="22" font-weight="800" fill="#12233F">الاستلام</text>' +
      '<polygon points="694,502 748,502 776,532 776,558 694,558" fill="#12233F"/>' +
      '<polygon points="706,510 740,510 758,530 706,530" fill="#9AD1C8"/>' +
      '<circle cx="584" cy="558" r="17" fill="#12233F"/><circle cx="584" cy="558" r="7" fill="#FFF8EE"/>' +
      '<circle cx="656" cy="558" r="17" fill="#12233F"/><circle cx="656" cy="558" r="7" fill="#FFF8EE"/>' +
      '<circle cx="736" cy="558" r="17" fill="#12233F"/><circle cx="736" cy="558" r="7" fill="#FFF8EE"/></g>' +
      tree(66, 448, 1) + tree(128, 500, .82) + tree(742, 438, .9) + tree(486, 492, .62) +
      '<g fill="#0B5E57" opacity=".82"><ellipse cx="176" cy="452" rx="42" ry="15"/><ellipse cx="466" cy="466" rx="48" ry="15"/>' +
      '<ellipse cx="706" cy="466" rx="38" ry="13"/></g>' +
      '<g stroke="#12233F" stroke-width="4" stroke-linecap="round"><path d="M96 520 V468"/><path d="M500 540 V492"/></g>' +
      '<circle cx="96" cy="462" r="9" fill="#F6C177"/><circle cx="500" cy="486" r="9" fill="#F6C177"/>' +
      beacon(424, 80, shop) + beacon(174, 204, branch) + beacon(620, 250, warehouse) +
      beacon(282, 350, cashier) + beacon(615, 478, receiving || supplier) + beacon(548, 88, sync) +
      '</svg>';
  }
  function zoneStyle(b, buildings) {
    var hasReceiving = buildings.some(function (x) { return x.kind === 'receiving'; });
    if (b.kind === 'shop') return 'left:32%;top:9%;width:45%;height:67%;z-index:2';
    if (b.kind === 'branch') return 'left:0%;top:26%;width:33%;height:49%;z-index:3';
    if (b.kind === 'warehouse') return 'left:66%;top:36%;width:33%;height:44%;z-index:4';
    if (b.kind === 'cashier') return 'left:18%;top:58%;width:35%;height:32%;z-index:5';
    if (b.kind === 'sync') return 'left:61%;top:0%;width:20%;height:22%;z-index:6';
    if (b.kind === 'receiving') return 'left:65%;top:74%;width:35%;height:25%;z-index:7';
    if (b.kind === 'supplier') return hasReceiving
      ? 'left:44%;top:74%;width:23%;height:25%;z-index:7'
      : 'left:65%;top:74%;width:35%;height:25%;z-index:7';
    return 'left:35%;top:35%;width:30%;height:35%;z-index:3';
  }

  var selectedId = '', userPicked = false;
  function calm() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      var c = navigator.connection || {};
      return !!(c.saveData || /2g/.test(String(c.effectiveType || '')));
    } catch (e) { return false; }
  }
  function renderHTML(state, opts) {
    state = state || collect();
    opts = opts || {};
    var full = !!opts.full;
    if (state.empty || !state.buildings.length) {
      return '<section class="qb-card' + (full ? ' qb-full' : '') + (calm() ? ' qb-calm' : '') +
        '" id="qBuildingsCard" aria-label="مبنى المحل الكبير">' +
        '<div class="qb-head"><h2>مبنى المحل</h2><span class="qb-sub">مجمع واحد بحالة بياناتك الحقيقية</span></div>' +
        '<div class="qb-complex qb-quiet" role="img" aria-label="مبنى محل كبير هادئ لأن لسه مفيش بيانات مسجلة">' +
        complexSVG({ buildings: [] }) + '</div>' +
        '<div class="qb-empty"><p>المبنى هادي لسه — مفيش فروع ولا أصناف مسجلة نبني عليها حالته.</p>' +
        '<p>ابدأ بإضافة صنف أو تسجيل فرع، وكل قسم في المجمع هيتلون ويتكلم بأرقامه الحقيقية.</p>' +
        '<button type="button" class="btn primary qb-cta" data-go="start">ابدأ من هنا</button></div></section>';
    }
    if (!userPicked || !state.buildings.some(function (b) { return b.id === selectedId; })) {
      var urgent = state.buildings.filter(function (b) { return b.status === 'danger'; })[0] ||
        state.buildings.filter(function (b) { return b.status === 'warn'; })[0] || state.buildings[0];
      selectedId = urgent.id;
    }
    var sel = state.buildings.filter(function (b) { return b.id === selectedId; })[0];
    var usedZones = {};
    var zones = state.buildings.filter(function (b) {
      var key = b.kind === 'branch' ? 'branch' : b.kind;
      if (usedZones[key]) return false;
      usedZones[key] = true;
      return true;
    }).map(function (b) {
      var st = STATUS[b.status] || STATUS.neutral;
      return '<button type="button" class="qb-zone' + (b.id === selectedId ? ' qb-sel' : '') +
        '" data-qb="' + esc(b.id) + '" style="' + zoneStyle(b, state.buildings) +
        '" aria-pressed="' + (b.id === selectedId) + '" aria-label="' +
        esc(b.name + ' — الحالة: ' + st.label + (b.badge ? ' — ' + b.badge : '')) + '">' +
        (b.id === selectedId
          ? '<span class="qb-zone-chip"><b>' + esc(b.name) + '</b>' +
            '<span class="qb-badge qb-' + b.status + '">' + esc(b.badge || st.label) + '</span></span>'
          : '') + '</button>';
    }).join('');
    var chips = state.buildings.map(function (b) {
      var st = STATUS[b.status] || STATUS.neutral;
      return '<button type="button" class="qb-chip' + (b.id === selectedId ? ' qb-sel' : '') +
        '" data-qb="' + esc(b.id) + '" aria-pressed="' + (b.id === selectedId) + '">' +
        '<i style="background:' + st.color + '"></i><span>' + esc(b.name) + '</span>' +
        '<small>' + esc(b.badge || st.label) + '</small></button>';
    }).join('');
    var legend = Object.keys(STATUS).map(function (k) {
      return '<span class="qb-leg"><i style="background:' + STATUS[k].color + '"></i>' + STATUS[k].label + '</span>';
    }).join('');
    var list = state.buildings.map(function (b) {
      return '<li><b>' + esc(b.name) + '</b> — ' + esc((STATUS[b.status] || STATUS.neutral).label) +
        (b.badge ? ' · ' + esc(b.badge) : '') + '</li>';
    }).join('');
    return '<section class="qb-card' + (full ? ' qb-full' : '') + (calm() ? ' qb-calm' : '') +
      '" id="qBuildingsCard" aria-label="مبنى المحل الكبير">' +
      '<div class="qb-head"><h2>مبنى المحل</h2><span class="qb-sub">مجمع واحد — اضغط قسمًا للتفاصيل</span>' +
      (full ? '' : '<button type="button" class="btn sm ghost qb-open" data-go="buildings">الكامل</button>') + '</div>' +
      '<div class="qb-complex" role="group" aria-label="أقسام مبنى المحل الكبير وحالتها">' +
      complexSVG(state) + zones + '</div>' +
      '<div class="qb-chips" role="group" aria-label="اختيار قسم من المجمع">' + chips + '</div>' +
      '<div class="qb-legend" aria-label="دليل الحالات">' + legend + '</div>' +
      '<div class="qb-inspector" aria-live="polite"><h3>' + esc(sel.name) +
      ' <span class="qb-badge qb-' + sel.status + '">' + esc((STATUS[sel.status] || STATUS.neutral).label) + '</span></h3>' +
      sel.detail.map(function (d) { return '<p>' + esc(d) + '</p>'; }).join('') +
      '<button type="button" class="btn sm primary qb-cta" data-go="' + esc(sel.route) + '">' + esc(sel.action) + '</button></div>' +
      '<details class="qb-list"><summary>قائمة نصية بأقسام المجمع والحالات</summary><ul>' + list + '</ul></details>' +
      '</section>';
  }

  function rerender(card) {
    if (!card || !card.parentNode) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = renderHTML(collect(), { full: card.classList.contains('qb-full') });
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
        window.QShell.registerScreen('buildings', { label: 'مبنى المحل', group: 'نظرة عامة', icon: 'hub',
          render: function () {
            return '<div class="page-head"><div><h1>مبنى المحل الكبير</h1>' +
              '<div class="desc">مجمع واحد متعدد الأجنحة، وكل قسم بحالته الحقيقية من بيانات المحل — اضغط القسم للتفاصيل.</div></div></div>' +
              renderHTML(collect(), { full: true });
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
