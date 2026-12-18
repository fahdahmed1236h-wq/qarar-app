/* QARAR 2 — shell: sidebar, header, hub, modules */
(function () {
  var D, M, SESS = { role: 'manager', kind: 'user' }, state = { route: 'hub' };
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function pct(x) { return Math.round((x || 0) * 100) + '٪'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  var ICONS = {
    hub: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
    orders: 'M4 6h16M4 12h16M4 18h10',
    stock: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8',
    customers: 'M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 7a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM21 20v-1a4 4 0 0 0-3-3.9',
    suppliers: 'M3 7h11v8H3zM14 10h4l3 3v2h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    money: 'M12 3v18M8 7h6a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h7',
    projects: 'M4 5h6l2 3h8v11H4z',
    team: 'M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20a7 7 0 0 1 14 0',
    analytics: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
    plan: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
    decide: 'M12 3l2.6 6.4 6.4.5-4.9 4.2 1.5 6.4L12 17l-5.6 3.5L7.9 14 3 9.9l6.4-.5z',
    chat: 'M21 12a8 8 0 0 1-8 8H8l-4 3v-5.5A8 8 0 0 1 12 4a8 8 0 0 1 9 8zM8 11h8M8 15h5',
    clinic: 'M12 7v10M7 12h10M4 5h16v14H4z',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a7.9 7.9 0 0 0 0-6l2-1.2-2-3.5-2 1.2a8 8 0 0 0-5.2-3L12 0 8 0l-.2 2.5a8 8 0 0 0-5.2 3l-2-1.2-2 3.5L.6 9a7.9 7.9 0 0 0 0 6l-2 1.2 2 3.5 2-1.2a8 8 0 0 0 5.2 3L8 24h4l.2-2.5a8 8 0 0 0 5.2-3l2 1.2 2-3.5z'
  };
  function icon(k, cls) { return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' + (ICONS[k] || ICONS.hub) + '"/></svg>'; }

  var NAV = [
    { g: 'المنصة', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'orders', t: 'الطلبات', ic: 'orders' },
      { id: 'clinic', t: 'العيادة', ic: 'clinic' },
      { id: 'stock', t: 'المخزون', ic: 'stock' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'shortages', t: 'نواقص السوق', ic: 'stock' },
      { id: 'branches', t: 'الفروع', ic: 'projects' },
      { id: 'suppliers', t: 'الموردين', ic: 'suppliers' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'cashbox', t: 'الخزنة', ic: 'money' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'projects', t: 'المشاريع', ic: 'projects' },
      { id: 'team', t: 'الفريق', ic: 'team' },
      { id: 'tasks', t: 'المهام والشات', ic: 'chat' },
      { id: 'hadada', t: 'حدادة وألوميتال', ic: 'projects' },
      { id: 'mokawalat', t: 'مقاولات', ic: 'projects' },
      { id: 'sebaka', t: 'سباكة', ic: 'projects' },
      { id: 'electric', t: 'كهرباء', ic: 'projects' },
      { id: 'gtype', t: 'شاشة من التعريف', ic: 'projects' },
      { id: 'mydata', t: 'بياناتي', ic: 'settings' },
      { id: 'analytics', t: 'التحليلات', ic: 'analytics' },
      { id: 'periods', t: 'قفل الفترات', ic: 'analytics' },
      { id: 'tax', t: 'تقرير الضريبة', ic: 'analytics' },
      { id: 'backup', t: 'النسخة الاحتياطية', ic: 'projects' },
      { id: 'security', t: 'الأمان والصلاحيات', ic: 'settings' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'plan', t: 'خطة الشهر', ic: 'plan' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'decide', t: 'القرار', ic: 'decide' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];

  /* إخفاء الحساس حسب الدور: التكلفة والربح مش للكل */
  function sens(v) { return (window.QSec && !window.QSec.can('sensitive')) ? '•••' : v; }
  function mmoney(v) { return sens(money(v)); }
  var TITLES = { subscription: 'الاشتراك', growth: 'خطط', cashier: 'كاشير سريع', dayclose: 'قفل اليوم', start: 'ابدأ من هنا', expenses: 'المصاريف', cashbox: 'الخزنة', purchasing: 'دفتر الموردين', 'clinic-setup': 'إعدادات العيادة', 'clinic-book': 'الحجوزات', 'clinic-patients': 'المرضى', 'clinic-history': 'تاريخ الزيارات', 'clinic-report': 'تقارير العيادة' };
  NAV.forEach(function (g) { g.items.forEach(function (i) { TITLES[i.id] = i.t; }); });

  function counts() {
    if (!D || !D.orders) D = window.QD.load() || {};
    if (!M || M.revenue == null) M = window.QD.metrics(D);
    return {
      orders: fmt(D.orders.length) + ' إجمالي', stock: fmt(M.items), customers: fmt(M.customers), employees: (window.QOps ? fmt(window.QOps.stats().employees) : ''), work: (window.QOps ? fmt(window.QOps.stats().open) : ''),
      suppliers: fmt(M.suppliers), money: '', projects: fmt(M.projects), team: fmt(M.team),
      clinic: '', 'clinic-setup': '', 'clinic-book': '', 'clinic-patients': '', 'clinic-history': '', 'clinic-report': '', ws: '', 'ws-board': '', 'ws-parts': '', 'ws-report': '', mb: '', 'mb-board': '', 'mb-parts': '', 'mb-report': '', ngr: '', 'ngr-board': '', 'ngr-mats': '', 'ngr-report': '', dv: '', 'dv-board': '', 'dv-parts': '', 'dv-report': '', brain: '', analytics: '', plan: '', nlu: '', decide: '', settings: '', hub: ''
    };
  }

  // مصدر واحد للمستحق: أرصدة افتتاحية من الإعداد + طلبات غير مدفوعة
  function recSplit() {
    var ordersDue = 0, opening = 0, byCust = {};
    D.orders.forEach(function (o) {
      if (o.status === 'مدفوع') return;
      ordersDue += o.total;
      byCust[o.customer] = (byCust[o.customer] || 0) + o.total;
    });
    var openingList = [];
    D.customers.forEach(function (c) {
      var od = byCust[c.name] || 0;
      var op = Math.max(0, (c.due || 0) - od);
      if (op > 0) { opening += op; openingList.push({ name: c.name, amount: op }); byCust[c.name] = od + op; }
    });
    return { ordersDue: ordersDue, opening: opening, total: ordersDue + opening, byCust: byCust, openingList: openingList };
  }



  /* ===== أقسام التطبيق وألوانها: لون واحد ثابت لكل قسم في كل شاشة ===== */
  var SEC_MAP = {
    sales: ['orders', 'cashier', 'dayclose', 'money', 'cashbox', 'wear', 'wear-return', 'rest', 'rest-kitchen', 'pharm'],
    expenses: ['expenses'],
    stock: ['stock', 'wear-stock', 'shortages', 'purchasing', 'ws-parts', 'mb-parts', 'dv-parts', 'ngr-mats', 'rest-stock', 'pharm-stock', 'suppliers'],
    customers: ['customers', 'clinic', 'clinic-book', 'clinic-patients', 'clinic-setup'],
    employees: ['employees', 'payroll', 'team', 'work', 'tasks'],
    reports: ['analytics', 'periods', 'tax', 'projects', 'reports', 'wear-report', 'rest-report', 'pharm-report', 'ws-report', 'mb-report', 'dv-report', 'ngr-report', 'clinic-report', 'clinic-history', 'hadada', 'mokawalat', 'sebaka', 'electric'],
    plans: ['growth', 'plan', 'decide', 'nlu', 'brain'],
    settings: ['settings', 'mydata', 'backup', 'security', 'branches', 'gtype', 'start', 'extras']
  };
  var SEC_OF = {};
  (function () { for (var k in SEC_MAP) SEC_MAP[k].forEach(function (id) { SEC_OF[id] = k; }); })();
  function secOf(route) {
    if (!route) return '';
    if (SEC_OF[route]) return SEC_OF[route];
    var base = String(route).split('-')[0];
    if (SEC_OF[base]) return SEC_OF[base];
    return '';
  }

  function isWear() { try { var d = window.QVerticals.current(); return !!d && (d.id === 'v5' || d.name === 'محل ملابس'); } catch (e) { return false; } }
  var WEAR_NAV = [
    { g: 'المحل', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'wear', t: 'البيع', ic: 'orders' },
      { id: 'wear-stock', t: 'المخزون', ic: 'stock' },
      { id: 'wear-return', t: 'استبدال ومرتجع', ic: 'orders' },
      { id: 'wear-report', t: 'التقارير', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'cashbox', t: 'الخزنة', ic: 'money' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'shortages', t: 'نواقص السوق', ic: 'stock' },
      { id: 'branches', t: 'الفروع', ic: 'projects' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];
  TITLES.wear = 'البيع'; TITLES['wear-stock'] = 'المخزون'; TITLES['wear-return'] = 'استبدال ومرتجع'; TITLES['wear-report'] = 'تقارير المحل';
  function isRest() { try { var d = window.QVerticals.current(); return !!d && (d.id === 'v31' || d.name === 'مطعم'); } catch (e) { return false; } }
  var REST_NAV = [
    { g: 'المطعم', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'rest', t: 'الطلبات', ic: 'orders' },
      { id: 'rest-kitchen', t: 'المطبخ', ic: 'clinic' },
      { id: 'rest-stock', t: 'المكونات', ic: 'stock' },
      { id: 'rest-report', t: 'التقارير', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'cashbox', t: 'الخزنة', ic: 'money' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'shortages', t: 'نواقص السوق', ic: 'stock' },
      { id: 'branches', t: 'الفروع', ic: 'projects' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];
  TITLES.rest = 'الطلبات'; TITLES['rest-kitchen'] = 'المطبخ'; TITLES['rest-stock'] = 'المكونات'; TITLES['rest-report'] = 'تقارير المطعم';
  function isPharm() { try { var d = window.QVerticals.current(); return !!d && (d.id === 'v4' || d.name === 'صيدلية'); } catch (e) { return false; } }
  var PHARM_NAV = [
    { g: 'الصيدلية', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'pharm', t: 'البيع', ic: 'orders' },
      { id: 'pharm-stock', t: 'المخزون', ic: 'stock' },
      { id: 'pharm-rx', t: 'الروشتات', ic: 'clinic' },
      { id: 'pharm-report', t: 'التقارير', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'cashbox', t: 'الخزنة', ic: 'money' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'shortages', t: 'نواقص السوق', ic: 'stock' },
      { id: 'branches', t: 'الفروع', ic: 'projects' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];
  TITLES.pharm = 'البيع'; TITLES['pharm-stock'] = 'المخزون'; TITLES['pharm-rx'] = 'الروشتات'; TITLES['pharm-report'] = 'تقارير الصيدلية';
  function isWorkshop() { try { var d = window.QVerticals.current(); return !!d && (d.id === 'v51' || d.name === 'ورشة سيارات'); } catch (e) { return false; } }
  var WORKSHOP_NAV = [
    { g: 'الورشة', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'ws', t: 'استقبال عربية', ic: 'orders' },
      { id: 'ws-board', t: 'تذاكر الشغل', ic: 'clinic' },
      { id: 'ws-parts', t: 'القطع والمخزون', ic: 'stock' },
      { id: 'ws-report', t: 'التقارير', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'cashbox', t: 'الخزنة', ic: 'money' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'shortages', t: 'نواقص السوق', ic: 'stock' },
      { id: 'branches', t: 'الفروع', ic: 'projects' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];
  TITLES.brain = 'العقل الذكي'; TITLES.ws = 'استقبال عربية'; TITLES['ws-board'] = 'تذاكر الشغل'; TITLES['ws-parts'] = 'القطع والمخزون'; TITLES['ws-report'] = 'تقارير الورشة';
  function isMobile() { try { var d = window.QVerticals.current(); return !!d && (d.id === 'v53' || d.name === 'صيانة موبايلات'); } catch (e) { return false; } }
  var MOBILE_NAV = [
    { g: 'المحل', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'mb', t: 'استلام جهاز', ic: 'orders' },
      { id: 'mb-board', t: 'تذاكر الإصلاح', ic: 'clinic' },
      { id: 'mb-parts', t: 'القطع والمخزون', ic: 'stock' },
      { id: 'mb-report', t: 'التقارير', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'cashbox', t: 'الخزنة', ic: 'money' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'shortages', t: 'نواقص السوق', ic: 'stock' },
      { id: 'branches', t: 'الفروع', ic: 'projects' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];
  TITLES.mb = 'استلام جهاز'; TITLES['mb-board'] = 'تذاكر الإصلاح'; TITLES['mb-parts'] = 'القطع والمخزون'; TITLES['mb-report'] = 'تقارير المحل';
  function isDevices() { try { var d = window.QVerticals.current(); return !!d && (d.id === 'v54' || d.name === 'صيانة أجهزة'); } catch (e) { return false; } }
  var DEVICES_NAV = [
    { g: 'المركز', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'dv', t: 'استلام جهاز', ic: 'orders' },
      { id: 'dv-board', t: 'تذاكر الإصلاح', ic: 'clinic' },
      { id: 'dv-parts', t: 'القطع والمخزون', ic: 'stock' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'dv-report', t: 'التقارير', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'shortages', t: 'نواقص السوق', ic: 'stock' },
      { id: 'branches', t: 'الفروع', ic: 'projects' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];
  TITLES.dv = 'استلام جهاز'; TITLES['dv-board'] = 'تذاكر الإصلاح'; TITLES['dv-parts'] = 'القطع والمخزون'; TITLES['dv-report'] = 'تقارير المركز';
  function isCarpentry() { try { var d = window.QVerticals.current(); return !!d && (d.id === 'v55' || d.name === 'نجارة'); } catch (e) { return false; } }
  var CARPENTRY_NAV = [
    { g: 'الورشة', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'ngr', t: 'مشروع جديد', ic: 'orders' },
      { id: 'ngr-board', t: 'المشاريع', ic: 'clinic' },
      { id: 'ngr-mats', t: 'الخامات والمخزون', ic: 'stock' },
      { id: 'purchasing', t: 'دفتر الموردين', ic: 'suppliers' },
      { id: 'ngr-report', t: 'التقارير', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'customers', t: 'العملاء', ic: 'customers' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'branches', t: 'الفروع', ic: 'projects' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];
  TITLES.ngr = 'مشروع جديد'; TITLES['ngr-board'] = 'المشاريع'; TITLES['ngr-mats'] = 'الخامات والمخزون'; TITLES['ngr-report'] = 'تقارير الورشة';
  function isClinic() { try { return !!(window.QVerticals && window.QVerticals.current().core === 'appointments'); } catch (e) { return false; } }
  function cStats() { try { return window.QClinic ? window.QClinic.stats() : null; } catch (e) { return null; } }
  var CLINIC_NAV = [
    { g: 'العيادة', items: [
      { id: 'hub', t: 'نظرة عامة', ic: 'hub' },
      { id: 'clinic', t: 'النهارده', ic: 'clinic' },
      { id: 'clinic-book', t: 'الحجوزات', ic: 'orders' },
      { id: 'clinic-patients', t: 'المرضى', ic: 'customers' },
      { id: 'clinic-history', t: 'تاريخ الزيارات', ic: 'analytics' }
    ]},
    { g: 'الإدارة', items: [
      { id: 'money', t: 'الفلوس', ic: 'money' },
      { id: 'clinic-report', t: 'التقارير', ic: 'plan' },
      { id: 'employees', t: 'الموظفين', ic: 'team' },
      { id: 'payroll', t: 'مكسب الموظفين', ic: 'money' },
      { id: 'work', t: 'شغلي', ic: 'tasks' },
      { id: 'tasks', t: 'المهام والشات', ic: 'chat' }
    ]},
    { g: 'طبقة القرار', items: [
      { id: 'decide', t: 'القرار الأمثل', ic: 'decide' },
      { id: 'nlu', t: 'فهم الكلام', ic: 'chat' },
      { id: 'settings', t: 'الإعدادات', ic: 'settings' }
    ]}
  ];

  function allowed(id) {
    var r = SESS && SESS.role;
    if (!r || r === 'owner' || r === 'manager') return true;
    var cfg = window.QIDs && window.QIDs.roles[r];
    if (!cfg) return true;
    return (cfg.nav || []).indexOf(id) > -1;
  }
  var DAILY_NAV = { g: 'الشغل اليومي', items: [
    { id: 'start', t: 'ابدأ من هنا', ic: 'hub' },
    { id: 'growth', t: 'خطط', ic: 'plan' },
    { id: 'expenses', t: 'مصاريف', ic: 'money' },
    { id: 'cashier', t: 'كاشير سريع', ic: 'orders' },
    { id: 'dayclose', t: 'قفل اليوم', ic: 'money' }
  ] };
  /* شارة «بيانات تجريبية» في الهيدر: بتظهر بس لما يكون فيه داتا تجريبية فعلًا */
  function syncDemoChip() {
    var el = document.getElementById('demoChip');
    if (!el) return;
    var on = false;
    try { on = !!(window.QTestData && window.QTestData.active()); } catch (e) {}
    el.style.display = on ? '' : 'none';
    el.onclick = function () { go('settings'); };
  }

  function renderNav() {
    var c = counts();
    var navSrc = isClinic() ? CLINIC_NAV : (isPharm() ? PHARM_NAV : (isRest() ? REST_NAV : (isWear() ? WEAR_NAV : (isWorkshop() ? WORKSHOP_NAV : (isMobile() ? MOBILE_NAV : (isDevices() ? DEVICES_NAV : (isCarpentry() ? CARPENTRY_NAV : NAV)))))));
    navSrc = [DAILY_NAV].concat(navSrc).concat([{ g: 'أدوات', items: [{ id: 'extras', t: 'الإضافات', ic: 'settings' }] }, { g: 'الحساب', items: [{ id: 'subscription', t: 'الاشتراك', ic: 'money' }] }]);
    navSrc = navSrc.map(function (g) {
      if (g.g !== 'طبقة القرار') return g;
      var has = g.items.some(function (i) { return i.id === 'brain'; });
      if (has) return g;
      return { g: g.g, items: [{ id: 'brain', t: 'العقل الذكي', ic: 'decide' }].concat(g.items) };
    });
    $('navList').innerHTML = navSrc.map(function (g) {
      var items = g.items.filter(function (i) { return allowed(i.id); });
      if (!items.length) return '';
      return '<div class="side-group"><span class="mono">' + esc(g.g) + '</span>' + items.map(function (i) {
        return '<div class="nav-item' + (i.id === state.route ? ' active' : '') + '" data-go="' + i.id + '"' + (secOf(i.id) ? ' data-sec="' + secOf(i.id) + '"' : '') + '>' +
          icon(i.ic) + '<span>' + esc(i.t) + '</span>' + (c[i.id] ? '<span class="cnt">' + c[i.id] + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    }).join('');
  }

  /* ---------- pieces ---------- */
  /* علامة السالب/الموجب بتتقلب في RTL — LRM قبل الرقم بيثبّت الترتيب */
  function dl(s) { s = String(s == null ? '' : s); return /^[-+\u2212]/.test(s) ? '\u200E' + s : s; }
  function kpi(label, value, sub, delta, cls, tone, sec) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"' + (sec ? ' data-sec="' + sec + '"' : '') + '><div class="k"><span class="mono">' + esc(label) + '</span>' +
      (delta ? '<span class="delta ' + (cls || 'flat') + '">' + esc(dl(delta)) + '</span>' : '') + '</div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }

  // يظبط حجم الأرقام الكبيرة جوه الكارت (مهما كان عدد الخانات) — قياس فعلي مش تخمين.
  // بيوحّد المقاس على كل أرقام الصف عشان الشكل يبقى مظبوط.
  function fitNumbers(root) {
    if (!root) return;
    var groups = [];
    var els = root.querySelectorAll('.kpi .v, .mod .stats b');
    Array.prototype.forEach.call(els, function (el) {
      var host = el.closest ? (el.closest('.kpis') || el.closest('.mod') || root) : root;
      var g = groups.filter(function (x) { return x.host === host; })[0];
      if (!g) { g = { host: host, els: [] }; groups.push(g); }
      g.els.push(el);
    });
    groups.forEach(function (g) {
      var minFit = 99;
      g.els.forEach(function (el) {
        el.style.fontSize = '';
        var size = parseFloat(getComputedStyle(el).fontSize) || 16;
        var guard = 0;
        while (el.scrollWidth > el.clientWidth + 1 && size > 11 && guard < 40) { size -= 1; guard++; el.style.fontSize = size + 'px'; }
        if (size < minFit) minFit = size;
      });
      if (minFit < 99) g.els.forEach(function (el) { el.style.fontSize = minFit + 'px'; });
    });
  }

  // عدادات متحركة على الأرقام الكبيرة (CSS/RAF، بدون مكتبات)
  function animateCounts(root) {
    if (!root) return;
    try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (e) {}
    var els = root.querySelectorAll('.kpi .v, .mod .stats b');
    Array.prototype.forEach.call(els, function (el) {
      if (el.getAttribute('data-counted')) return;
      var txt = el.textContent || '';
      var m = txt.match(/-?\d[\d,]*(?:\.\d+)?/);
      if (!m) return;
      var raw = m[0].replace(/,/g, ''), target = parseFloat(raw);
      if (!isFinite(target) || Math.abs(target) < 3) return;
      el.setAttribute('data-counted', '1');
      var pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length);
      var dec = (raw.split('.')[1] || '').length;
      var t0 = performance.now(), dur = 700;
      function frame(t) {
        var pr = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - pr, 3);
        var val = target * e;
        el.textContent = pre + val.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) + post;
        if (pr < 1) requestAnimationFrame(frame); else el.textContent = txt;
      }
      requestAnimationFrame(frame);
    });
  }

  function pageHead(title, desc, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1><div class="desc">' + esc(desc) + '</div>' +
      (badges ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px">' + badges + '</div>' : '') + '</div>' +
      (actions ? '<div class="actions">' + actions + '</div>' : '') + '</div>';
  }

  function mods() {
    return [
      { id: 'orders', code: 'MOD-01', t: 'الطلبات', d: 'كل أمر بيع وشراء في مكان واحد', stats: function () { return [[fmt(M.ordersMonth), 'طلب الشهر'], [money(M.revenue), 'قيمة الشهر']]; }, foot: function () { return 'متأخرات ' + money(M.receivables); } },
      { id: 'stock', code: 'MOD-02', t: 'المخزون', d: 'كميات، تغطية أيام، وأصناف تحت الخطر', stats: function () { return [[fmt(M.items), 'صنف'], [fmt(M.lowCount), 'تحت 7 أيام']]; }, foot: function () { return 'قيمة المخزون ' + money(M.stockValue); } },
      { id: 'customers', code: 'MOD-03', t: 'العملاء', d: 'أرصدة، تكرار شراء، وأعلى عملاء', stats: function () { return [[fmt(M.customers), 'عميل'], [money(M.receivables), 'مستحق']]; }, foot: function () { return 'أعلى عميل: ' + D.customers[0].name; } },
      { id: 'suppliers', code: 'MOD-04', t: 'الموردين', d: 'مهل توريد، التزام، وأرصدة', stats: function () { return [[fmt(M.suppliers), 'مورد'], [money(M.payables), 'مستحق عليك']]; }, foot: function () { return 'متوسط المهلة ' + Math.round(D.suppliers.reduce(function (a, s) { return a + s.lead; }, 0) / D.suppliers.length) + ' يوم'; } },
      { id: 'money', code: 'MOD-05', t: 'الفلوس', d: 'داخل وخارج ورصيد جاري', stats: function () { return [[cashVal(), M.cashKnown ? 'صافي الحركة' : 'الخزنة مش مسجلة'], [pct(M.margin), 'هامش']]; }, foot: function () { return 'تصدير Excel وCSV'; } },
      { id: 'projects', code: 'MOD-06', t: 'المشاريع', d: 'ميزانية مقابل مصروف وإنجاز', stats: function () { return [[fmt(M.projects), 'مشروع'], [money(D.projects.reduce(function (a, p) { return a + (p.budget - p.spent); }, 0)), 'باقي ميزانيات']]; }, foot: function () { return D.projects.length ? 'أقرب تسليم ' + D.projects.slice().sort(function (a, b) { return a.due < b.due ? -1 : 1; })[0].due : 'مفيش مشاريع مسجلة'; } },
      { id: 'team', code: 'MOD-07', t: 'الفريق', d: 'أعضاء، أدوار، ومهام مفتوحة', stats: function () { return [[fmt(M.team), 'عضو'], [fmt(D.team.reduce(function (a, t) { return a + t.open; }, 0)), 'مهمة مفتوحة']]; }, foot: function () { return 'الأدوار تنظيم مش حماية'; } },
      { id: 'analytics', code: 'MOD-08', t: 'التحليلات', d: 'مبيعات بالفئة واتجاه 30 يوم', stats: function () { return [[fmt(D.orders.length), 'حركة مسجلة'], [pct(M.margin), 'هامش إجمالي']]; }, foot: function () { return 'كل رقم من بياناتك'; } },
      { id: 'plan', code: 'MOD-09', t: 'خطة الشهر', d: 'ارفع ملف إكسل وطلع أحسن خطة', stats: function () { return [[fmt(M.lowCount), 'صنف محتاج طلب'], [money(M.stockValue), 'رأس مال مخزون']]; }, foot: function () { return 'رفع xlsx / csv'; } },
      { id: 'nlu', code: 'MOD-12', t: 'فهم الكلام', d: 'لهجات وأرقام وإملاء غلط — يفهم من محلك', stats: function () { return [['5', 'لهجات'], ['70٪', 'عتبة القبول']]; }, foot: function () { return 'قواعد إحصائية offline'; } },
      { id: 'decide', code: 'MOD-10', t: 'القرار', d: 'قرار واحد محسوب بسببه', stats: function () { return [['—', 'لسه مفيش خطة'], ['0', 'قرارات منفذة']]; }, foot: function () { return 'بيتولد من خطة الشهر'; } },
      { id: 'settings', code: 'MOD-11', t: 'الإعدادات', d: 'الحساب، البيانات، والتصدير', stats: function () { return [['محلي', 'التخزين'], ['v2.0', 'الإصدار']]; }, foot: function () { return 'نسخة تجريبية'; } }
    ];
  }


  function viewHubClinic() {
    var c = window.QClinic.load(), S = cStats();
    var today = window.QClinic.today();
    var tv = c.visits.filter(function (v) { return v.date === today; }).sort(function (a, b) { return (a.time || '') < (b.time || '') ? -1 : 1; });
    var next = tv.filter(function (v) { return v.status === 'منتظر' || v.status === 'داخل'; })[0];
    var dx = {};
    c.visits.filter(function (v) { return v.status === 'خلص'; }).forEach(function (v) { var k = (v.dx || '').trim(); if (k) dx[k] = (dx[k] || 0) + 1; });
    var topDx = Object.keys(dx).map(function (k) { return [k, dx[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3);
    var duesList = c.visits.filter(function (v) { return v.status === 'خلص' && window.QClinic.visitTotal(v) - (v.paid || 0) > 0; })
      .map(function (v) { return { name: (c.patients.filter(function (p) { return p.id === v.pid; })[0] || {}).name || '—', rest: window.QClinic.visitTotal(v) - (v.paid || 0) }; })
      .sort(function (a, b) { return b.rest - a.rest; });

    var alerts = [];
    if (next) alerts.push({ t: 'أقرب مريض مستني', d: next.time + ' — ' + ((c.patients.filter(function (p) { return p.id === next.pid; })[0] || {}).name || ''), c: (next.time || '') <= new Date().toTimeString().slice(0, 5) ? 'red' : 'gold', go: 'clinic' });
    if (duesList.length) alerts.push({ t: 'أقساط على ' + fmt(duesList.length) + ' زيارة', d: 'أكبر متبقي: ' + duesList[0].name + ' — ' + money(duesList[0].rest), c: 'red', go: 'clinic-history' });
    if (S.canceledToday) alerts.push({ t: 'حجوزات ملغية النهارده', d: fmt(S.canceledToday) + ' حجز — تقدر تعيد توزيع الميعاد', c: 'orange', go: 'clinic-book' });
    if (S.upcoming) alerts.push({ t: 'حجوزات جاية', d: fmt(S.upcoming) + ' حجز محجوز بعد النهارده', c: 'blue', go: 'clinic-book' });
    if (!alerts.length) alerts.push({ t: 'الدنيا هادية', d: 'مفيش حجز مستني ولا قسط متأخر', c: 'green', go: 'clinic' });

    var alertHtml = alerts.map(function (a) {
      return '<div data-go="' + a.go + '" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--border);cursor:pointer">' +
        '<span class="tag ' + a.c + '">' + esc(a.t) + '</span><div style="flex:1;font-size:12.5px;color:var(--text-2)">' + esc(a.d) + '</div><span class="go" style="color:var(--text-2);font-weight:600">فتح ←</span></div>';
    }).join('');

    var cards = [
      { id: 'clinic', t: 'النهارده', d: 'الطابور والحالات', st: [[fmt(S.todayCount), 'حجز'], [fmt(S.waiting + S.inside), 'مستني']] },
      { id: 'clinic-book', t: 'الحجوزات', d: 'حجز بالميعاد واليوم', st: [[fmt(S.todayCount), 'النهارده'], [fmt(S.upcoming), 'جاي']] },
      { id: 'clinic-patients', t: 'المرضى', d: 'ملف كل مريض وتاريخه', st: [[fmt(S.patients), 'مريض'], [money(S.dues), 'متبقي']] },
      { id: 'clinic-history', t: 'تاريخ الزيارات', d: 'كل زيارة وحسابها', st: [[fmt(S.monthVisits), 'زيارة الشهر'], [money(S.revenue), 'محصّل']] },
      { id: 'clinic-report', t: 'التقارير', d: 'إيراد وتشخيصات ومتوسط', st: [[money(S.avgVisit), 'متوسط الزيارة'], [fmt(S.reVisits), 'إعادة']] },
      { id: 'decide', t: 'القرار الأمثل', d: 'سعر الكشف والساعات', st: [[money(S.feeNew), 'سعر الكشف'], [money(S.feeRe), 'الإعادة']] },
      { id: 'money', t: 'الفلوس', d: 'داخل وخارج ورصيد', st: [[money(S.revenue), 'محصّل الشهر'], [money(S.dues), 'متبقي']] },
      { id: 'settings', t: 'الإعدادات', d: 'نوع النشاط والبيانات', st: [['عيادة', 'النشاط'], ['محلي', 'التخزين']] }
    ];
    var modsHtml = cards.map(function (m, i) {
      return '<div class="mod" data-go="' + m.id + '"><div class="top"><div class="ico">' + icon(m.id.replace('clinic-', '') === 'clinic' ? 'clinic' : (m.id === 'clinic-report' ? 'plan' : m.id.replace('clinic-', '')), 'ic') + '</div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">CL-' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + m.st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(S.settings.doctor) + '</span><span class="arrow">←</span></div></div>';
    }).join('');

    var queue = tv.length ? tv.slice(0, 5).map(function (v) {
      var p = c.patients.filter(function (x) { return x.id === v.pid; })[0] || { name: '—' };
      return '<tr><td class="mono">' + esc(v.time) + '</td><td><b>' + esc(p.name) + '</b></td>' +
        '<td><span class="tag ' + (v.status === 'خلص' ? 'ok' : (v.status === 'ملغي' ? 'bad' : 'warn')) + '">' + esc(v.status) + '</span></td>' +
        '<td class="num">' + money(window.QClinic.visitTotal(v)) + '</td></tr>';
    }).join('') : '<tr><td colspan="4" style="color:var(--muted);padding:16px">مفيش حجوزات النهارده.</td></tr>';

    return pageHead('نظرة عامة — العيادة', esc(S.settings.clinicName) + ' · ' + esc(S.settings.doctor) + ' · ' + new Date().toLocaleDateString('ar-EG-u-nu-latn', { weekday: 'long', day: 'numeric', month: 'long' }),
      '<button class="btn" data-go="clinic-book">حجز جديد</button><button class="btn primary" data-go="clinic">الطابور</button>',
      '<span class="chip gold">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span><span class="chip green">' + esc(window.QGuard ? window.QGuard.badge() : '') + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('حجوزات النهارده', fmt(S.todayCount), (S.canceledToday ? fmt(S.canceledToday) + ' ملغي · ' : '') + (S.firstTime ? 'أول واحد ' + S.firstTime : 'مفيش حجوزات'), '', 'blue') +
      kpi('مستنيين', fmt(S.waiting + S.inside), S.inside ? fmt(S.inside) + ' جوه دلوقتي' : 'مفيش حد جوه', '', (S.waiting + S.inside) ? 'orange' : 'green') +
      kpi('محصّل النهارده', money(S.paidToday), fmt(S.doneToday) + ' كشف خلص', '', 'gold') +
      kpi('محصّل الشهر', money(S.revenue), fmt(S.monthVisits) + ' زيارة · متوسط ' + money(S.avgVisit), '', 'green') +
      kpi('متبقي على المرضى', money(S.dues), 'أقساط مش متحصّلة', '', S.dues > 0 ? 'red' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px">' +
      '<div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' + fmt(alerts.length) + ' تنبيه</span></div>' + alertHtml + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>طابور النهارده</h2><div class="spacer"></div><span class="chip gold">' + esc(window.QAr ? window.QAr.date(new Date()) : '') + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الساعة</th><th>المريض</th><th>الحالة</th><th>الحساب</th></tr></thead><tbody>' + queue + '</tbody></table></div>' +
      '<div style="padding:10px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--muted)">' +
      (topDx.length ? 'أكتر تشخيص متكرر: ' + topDx.map(function (x) { return esc(x[0]) + ' (' + fmt(x[1]) + ')'; }).join(' · ') : 'مفيش تشخيصات مسجلة لسه') + '</div></div>' +
      '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات العيادة</h2><div class="spacer"></div><span class="chip gold">' + fmt(cards.length) + ' وحدة</span></div>' +
      '<div style="padding:14px" class="mods-grid">' + modsHtml + '</div></div>';
  }

  function hubBase() {
    syncCash();
    if (isClinic()) return viewHubClinic();
    if (isPharm() && window.QPharm) return window.QPharm.viewHub();
    if (isRest() && window.QRest) return window.QRest.viewHub();
    if (isWear() && window.QWear) return window.QWear.viewHub();
    if (isWorkshop() && window.QWorkshop) return window.QWorkshop.viewHub();
    if (isMobile() && window.QMobile) return window.QMobile.viewHub();
    if (isDevices() && window.QDevices) return window.QDevices.viewHub();
    if (isCarpentry() && window.QCarpentry) return window.QCarpentry.viewHub();
    var rows = D.orders.slice(-8).reverse();
    var cards = mods().map(function (m) {
      var st = m.stats();
      return '<div class="mod" data-go="' + m.id + '"' + (secOf(m.id) ? ' data-sec="' + secOf(m.id) + '"' : '') + '>' +
        '<div class="top"><div class="ico">' + icon(m.id === 'hub' ? 'hub' : m.id, 'ic') + '</div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">' + m.code + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(m.foot()) + '</span><span class="arrow">←</span></div></div>';
    }).join('');

    return pageHead('نظرة عامة', 'كل وحدات التشغيل والقرار في شاشة واحدة — ' + (window.QAr ? window.QAr.date(new Date()) : ''),
      '<span class="chip gold" style="margin-inline-end:8px">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span><span class="chip green" style="margin-inline-end:8px">' + esc(window.QGuard ? window.QGuard.badge() : '') + '</span><button class="btn">تصدير</button><button class="btn primary" data-go="plan">خطة الشهر</button>') +
      (function () {
        // مقارنة الشهر بالشهر اللي فات من تواريخ الطلبات نفسها — مفيش أرقام مزخرفة
        var now = new Date(), y = now.getFullYear(), mo = now.getMonth();
        var iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        var fc = iso(new Date(y, mo, 1)), fp = iso(new Date(y, mo - 1, 1));
        var cur = D.orders.filter(function (o) { return o.date >= fc; });
        var prev = D.orders.filter(function (o) { return o.date >= fp && o.date < fc; });
        var sum = function (a) { return a.reduce(function (x, o) { return x + o.total; }, 0); };
        var sc = sum(cur), sp = sum(prev);
        var mrg = function (a) {
          var t = sum(a), c = a.reduce(function (x, o) { return x + (o.cost || 0); }, 0);
          return t > 0 ? (t - c) / t : null;
        };
        var mc = mrg(cur), mp = mrg(prev);
        var revDelta = sp > 0 ? (Math.round(((sc - sp) / sp) * 1000) / 10 + '٪') : '';
        var mrgDelta = (mc !== null && mp !== null) ? (Math.round((mc - mp) * 1000) / 10 + ' نقطة') : '';
        var revSub = cur.length + ' طلب الشهر · ' + D.orders.length + ' إجمالي' + (sp > 0 ? ' · عن الشهر اللي فات' : '');
        var mrgSub = 'تكلفة البضاعة ' + money(cur.reduce(function (a, o) { return a + (o.cost || 0); }, 0)) + ((mc !== null && mp !== null) ? ' · عن الشهر اللي فات' : '');
        return '<div class="kpis top">' +
          kpi('مبيعات الشهر', money(sc), revSub, revDelta, sp > 0 ? (sc >= sp ? 'up' : 'down') : 'flat', 'green', 'sales') +
          kpi('هامش إجمالي', mc === null ? '—' : pct(mc), mrgSub, mrgDelta, (mc !== null && mp !== null) ? (mc >= mp ? 'up' : 'down') : 'flat', 'gold', 'sales') +
          kpi('مستحق على العملاء', money(M.receivables), fmt(D.orders.filter(function (o) { return o.status !== 'مدفوع'; }).length) + ' طلب غير مدفوع + أرصدة افتتاحية', '', '', 'red', 'customers') +
          kpi('مستحق للموردين', money(M.payables), fmt(M.suppliers) + ' مورد', '', '', 'orange', 'stock') +
          kpi('أصناف تحت الخطر', fmt(M.lowCount), 'تغطية أقل من 7 أيام', '', '', 'purple', 'stock') +
          '</div>';
      })() +
      (function () {
        // المرحلة 2: التنبيهات الذكية — كل رقم محسوب من بيانات المحل
        var A = [];
        var risky = D.items.filter(function (i) { return i.daily > 0 && i.stock <= i.daily * i.lead; });
        if (risky.length) A.push({ t: 'أصناف هتخلص قبل ما يوصل التوريد', v: fmt(risky.length) + ' صنف', go: 'stock', cls: 'bad', why: risky.slice(0, 3).map(function (i) { return i.name; }).join('، ') });
        var expSoon = D.items.filter(function (i) { return typeof i.expiry === 'number' && i.expiry <= 14; });
        if (expSoon.length) A.push({ t: 'صلاحية قربت تنتهي', v: fmt(expSoon.length) + ' صنف', go: 'stock', cls: 'bad', why: 'خسارة محتملة ' + money(expSoon.reduce(function (a, i) { return a + i.stock * i.cost; }, 0)) });
        var negM = D.items.filter(function (i) { return i.price < i.cost; });
        if (negM.length) A.push({ t: 'أصناف سعرها أقل من تكلفتها', v: fmt(negM.length) + ' صنف', go: 'stock', cls: 'bad', why: 'خسارة الوحدة لحد ' + money(Math.max.apply(null, negM.map(function (i) { return i.cost - i.price; }))) });
        var today2 = new Date(); today2.setHours(0, 0, 0, 0);
        var late30 = D.orders.filter(function (o) { return o.status !== 'مدفوع' && o.due && (today2 - new Date(o.due + 'T00:00:00')) / 86400000 > 30; });
        if (late30.length) A.push({ t: 'ديون متأخرة أكتر من 30 يوم', v: money(late30.reduce(function (a, o) { return a + o.total; }, 0)), go: 'money', cls: 'bad', why: fmt(late30.length) + ' طلب' });
        var burn2 = (M.expenses || 0) / 30;
        if (burn2 > 0 && M.cashKnown && M.cash / burn2 < 14) A.push({ t: 'الكاش يكفي أقل من أسبوعين', v: Math.max(0, Math.floor(M.cash / burn2)) + ' يوم', go: 'money', cls: 'warn', why: 'بمصاريف ' + money(M.expenses) + ' في الشهر' });
        var slow2 = D.items.filter(function (i) { return i.days > 60; });
        if (slow2.length) A.push({ t: 'مخزون واقف أكتر من 60 يوم', v: money(slow2.reduce(function (a, i) { return a + i.stock * i.cost; }, 0)), go: 'stock', cls: 'warn', why: fmt(slow2.length) + ' صنف' });
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div>' +
          (A.length ? '<span class="tag bad">' + fmt(A.length) + ' تنبيه مفتوح</span>' : '<span class="tag ok">مفيش تنبيهات</span>') + '</div>' +
          (A.length ? A.map(function (a) {
            return '<div data-go="' + a.go + '" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--border);cursor:pointer">' +
              '<span class="tag ' + a.cls + '">' + esc(a.v) + '</span>' +
              '<div style="flex:1"><div style="font-size:13px">' + esc(a.t) + '</div><div style="font-size:11.5px;color:var(--dim);margin-top:3px">' + esc(a.why) + '</div></div>' +
              '<span style="color:var(--gold);font-size:12px">افتح ←</span></div>';
          }).join('') : '<div style="padding:18px;color:var(--muted);font-size:13px">مفيش تنبيهات دلوقتي — المخزون والكاش والديون كله في النطاق.</div>') +
          '</div>';
      })() +
      '<div class="page-head" style="margin:6px 0 12px"><div><h1 style="font-size:15px">الوحدات</h1></div><div class="actions"><span class="chip">11 وحدة</span></div></div>' +
      '<div class="mod-grid">' + cards + '</div>' +
      '<div class="panel" style="margin-top:16px">' +
      '<div class="panel-head"><h2>آخر الطلبات</h2><div class="spacer"></div><span class="chip">' + fmt(D.orders.length) + ' إجمالي</span></div>' +
      (rows.length ? '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>رقم الطلب</th><th>التاريخ</th><th>العميل</th><th>الصنف</th><th>كمية</th><th>القيمة</th><th>الحالة</th></tr></thead><tbody>' +
      rows.map(function (o) {
        var cls = o.status === 'مدفوع' ? 'ok' : (o.status === 'متأخر' ? 'bad' : 'warn');
        return '<tr><td class="num mono" style="font-size:11px">' + esc(o.id) + '</td><td class="num">' + esc(window.QAr ? window.QAr.date(o.date) : o.date) + '</td><td>' + esc(o.customer) + '</td><td>' + esc(o.item) + '</td><td class="num">' + fmt(o.qty) + '</td><td class="num">' + money(o.total) + '</td><td><span class="tag ' + cls + '">' + esc(o.status) + '</span></td></tr>';
      }).join('') + '</tbody></table></div>'
        : '<div style="padding:22px 18px;color:var(--muted);font-size:13px">لسه مفيش طلبات مسجلة. أول ما تسجّل طلب من شاشة الطلبات هيظهر هنا بالحسابات.</div>') +
      '</div>';
  }

  function viewOrders() {
    var rows = D.orders.slice(-120).reverse();
    var total = rows.reduce(function (a, o) { return a + o.total; }, 0);
    return pageHead('الطلبات', 'كل أمر بيع مسجل بالتاريخ والعميل والصنف والحالة', '<button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير اكسل</button><button class="btn" onclick="window.QIO&&window.QIO.print()">اطبع / PDF</button><button class="btn primary">طلب جديد</button>') +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('طلبات معروضة', fmt(rows.length), 'آخر 120 حركة') +
      kpi('قيمتها', money(total), 'قبل التحصيل') +
      kpi('مدفوع', money(rows.filter(function (o) { return o.status === 'مدفوع'; }).reduce(function (a, o) { return a + o.total; }, 0)), fmt(rows.filter(function (o) { return o.status === 'مدفوع'; }).length) + ' طلب') +
      kpi('متأخر', money(rows.filter(function (o) { return o.status === 'متأخر'; }).reduce(function (a, o) { return a + o.total; }, 0)), fmt(rows.filter(function (o) { return o.status === 'متأخر'; }).length) + ' طلب') +
      '</div>' +
      '<div class="panel"><div class="panel-head"><h2>سجل الطلبات</h2><div class="spacer"></div><span class="chip">' + fmt(rows.length) + ' صف</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>رقم الطلب</th><th>التاريخ</th><th>العميل</th><th>الصنف</th><th>كمية</th><th>القيمة</th><th>التكلفة</th><th>هامش</th><th>الحالة</th><th>استحقاق</th></tr></thead><tbody>' +
      rows.map(function (o) {
        var mg = o.total ? Math.round(((o.total - o.cost) / o.total) * 100) : 0;
        var cls = o.status === 'مدفوع' ? 'ok' : (o.status === 'متأخر' ? 'bad' : 'warn');
        return '<tr><td class="num mono" style="font-size:11px">' + esc(o.id) + '</td><td class="num">' + esc(window.QAr ? window.QAr.date(o.date) : o.date) + '</td><td>' + esc(o.customer) + '</td><td>' + esc(o.item) + '</td><td class="num">' + fmt(o.qty) + '</td><td class="num">' + money(o.total) + '</td><td class="num" style="color:var(--muted)">' + mmoney(o.cost) + '</td><td class="num">' + sens(mg + '٪') + '</td><td><span class="tag ' + cls + '">' + esc(o.status) + '</span></td><td class="num" style="color:var(--dim)">' + esc(o.due ? window.QAr.date(o.due) : '—') + '</td></tr>';
      }).join('') + '</tbody><tfoot><tr><td colspan="5">الإجمالي</td><td class="num">' + money(total) + '</td><td class="num">' + money(rows.reduce(function (a, o) { return a + o.cost; }, 0)) + '</td><td colspan="3"></td></tr></tfoot></table></div></div>';
  }

  function viewStock() {
    var rows = D.items.slice().sort(function (a, b) { return a.days - b.days; });
    return pageHead('المخزون', 'تغطية كل صنف بالأيام ومتى يحتاج طلب', '<button class="btn" onclick="window.__qNewItem&&window.__qNewItem()">صنف جديد</button><button class="btn" onclick="window.__qStocktake&&window.__qStocktake()">جرد</button><button class="btn primary" onclick="window.__qarar2&&window.__qarar2.go(\'purchasing\')">أمر شراء</button>') +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('أصناف', fmt(rows.length), 'في الكتالوج') +
      kpi('قيمة المخزون', money(M.stockValue), 'بسعر التكلفة') +
      kpi('تحت 7 أيام', fmt(M.lowCount), 'محتاجة طلب') +
      kpi('متوسط التغطية', Math.round(rows.reduce(function (a, i) { return a + Math.min(i.days, 200); }, 0) / rows.length) + ' يوم', 'على كل الأصناف') +
      '</div>' +
      '<div class="panel"><div class="panel-head"><h2>أصناف مرتبة بالتغطية</h2><div class="spacer"></div><span class="chip">أقل تغطية الأول</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الكود</th><th>الصنف</th><th>الفئة</th><th>المخزون</th><th>بيع/يوم</th><th>تغطية</th><th></th><th>تكلفة</th><th>سعر</th><th>مورد</th></tr></thead><tbody>' +
      rows.map(function (i) {
        var w = Math.max(3, Math.min(100, (Math.min(i.days, 60) / 60) * 100));
        var cls = i.days < 7 ? 'bad' : (i.days < 14 ? 'warn' : 'ok');
        return '<tr><td class="num mono" style="font-size:11px">' + esc(i.id) + '</td><td>' + esc(i.name) + '</td><td style="color:var(--muted)">' + esc(i.cat) + '</td><td class="num">' + fmt(i.stock) + '</td><td class="num">' + i.daily + '</td><td class="num"><span class="tag ' + cls + '">' + (i.days > 200 ? '—' : i.days + ' يوم') + '</span></td><td><div class="bar' + (i.days < 7 ? ' gold' : '') + '"><i style="width:' + w + '%"></i></div></td><td class="num">' + mmoney(i.cost) + '</td><td class="num">' + money(i.price) + '</td><td style="color:var(--muted)">' + esc(i.supplier) + '</td></tr>';
      }).join('') + '</tbody></table></div></div>' +
      (function () {
        // المرحلة 2: حاسبة إعادة الطلب — نقطة إعادة الطلب = بيع/يوم × مدة التوريد + مخزون أمان
        var SAFE = 7;
        var rows3 = D.items.map(function (i) {
          var point = Math.round(i.daily * i.lead + i.daily * SAFE);
          var orderQty = Math.max(0, Math.round(i.daily * (i.lead + 14)) - i.stock);
          var state = i.stock <= i.daily * i.lead ? 'اطلب دلوقتي' : (i.stock <= point ? 'قرب يخلص' : 'تمام');
          return { i: i, point: point, orderQty: orderQty, cost: orderQty * i.cost, state: state };
        }).sort(function (a, b) { return (a.i.stock - a.point) - (b.i.stock - b.point); });
        var must = rows3.filter(function (r) { return r.state === 'اطلب دلوقتي'; });
        var costAll = must.reduce(function (a, r) { return a + r.cost; }, 0);
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>حاسبة إعادة الطلب</h2><div class="spacer"></div>' +
          '<span class="chip">مخزون أمان 7 أيام</span><span class="tag ' + (must.length ? 'bad' : 'ok') + '">' + fmt(must.length) + ' صنف محتاج طلب</span>' +
          '<span class="tag warn">تكلفة الطلب ' + mmoney(costAll) + '</span></div>' +
          '<div class="tbl-wrap"><table><thead><tr><th>الصنف</th><th>المخزون</th><th>بيع/يوم</th><th>مدة التوريد</th><th>نقطة إعادة الطلب</th><th>الكمية المقترحة</th><th>تكلفة الطلب</th><th>الحالة</th></tr></thead><tbody>' +
          rows3.map(function (r) {
            var cls = r.state === 'اطلب دلوقتي' ? 'bad' : (r.state === 'قرب يخلص' ? 'warn' : 'ok');
            return '<tr><td>' + esc(r.i.name) + '</td><td class="num">' + fmt(r.i.stock) + '</td><td class="num">' + r.i.daily + '</td>' +
              '<td class="num">' + r.i.lead + ' يوم</td><td class="num">' + fmt(r.point) + '</td>' +
              '<td class="num"><b>' + (r.orderQty ? fmt(r.orderQty) : '—') + '</b></td><td class="num">' + (r.cost ? money(r.cost) : '—') + '</td>' +
              '<td><span class="tag ' + cls + '">' + r.state + '</span></td></tr>';
          }).join('') + '</tbody></table></div>' +
          '<div style="padding:0 14px 14px;color:var(--dim);font-size:11.5px">نقطة إعادة الطلب = (بيع/يوم × مدة التوريد) + مخزون أمان 7 أيام. الكمية المقترحة تغطي مدة التوريد + 14 يوم.</div></div>';
      })() +
      (function () {
        // #6 خصم ذكي قبل انتهاء الصلاحية: الكمية اللي مش هتتبيع قبل الانتهاء + نسبة الخصم المقترحة
        var exp = D.items.filter(function (i) { return typeof i.expiry === 'number' && i.expiry <= 14; })
          .sort(function (a, b) { return a.expiry - b.expiry; });
        var rows2 = exp.map(function (i) {
          var sellable = Math.min(i.stock, Math.round(i.daily * i.expiry));
          var stuck = Math.max(0, i.stock - sellable);
          var disc = i.expiry <= 3 ? 0.30 : (i.expiry <= 7 ? 0.20 : 0.10);
          var net = stuck * (i.price * (1 - disc) - i.cost);
          return { i: i, stuck: stuck, disc: disc, net: net, lost: stuck * i.cost };
        });
        var lostAll = rows2.reduce(function (a, r) { return a + r.lost; }, 0);
        var netAll = rows2.reduce(function (a, r) { return a + r.net; }, 0);
        var stuckAll = rows2.reduce(function (a, r) { return a + r.stuck; }, 0);
        var neg = D.items.filter(function (i) { return i.price < i.cost; });
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>خصم ذكي قبل انتهاء الصلاحية</h2><div class="spacer"></div>' +
          '<span class="chip">' + fmt(exp.length) + ' صنف خلال 14 يوم</span><span class="tag ' + (exp.length ? 'bad' : 'ok') + '">خسارة محتملة ' + money(lostAll) + '</span></div>' +
          (exp.length ? '<div class="tbl-wrap"><table><thead><tr><th>الصنف</th><th>المخزون</th><th>هيتبيع قبل الانتهاء</th><th>كمية هتفضل</th><th>أيام متبقية</th><th>خصم مقترح</th><th>خسارة لو انتهت</th><th>صافي لو اتصرفت بالخصم</th></tr></thead><tbody>' +
            rows2.map(function (r) {
              var i = r.i;
              return '<tr><td>' + esc(i.name) + '</td><td class="num">' + fmt(i.stock) + '</td><td class="num">' + fmt(Math.min(i.stock, Math.round(i.daily * i.expiry))) + '</td>' +
                '<td class="num"><b>' + fmt(r.stuck) + '</b></td>' +
                '<td class="num"><span class="tag ' + (i.expiry <= 5 ? 'bad' : 'warn') + '">' + i.expiry + ' يوم</span></td>' +
                '<td class="num">' + Math.round(r.disc * 100) + '٪</td>' +
                '<td class="num" style="color:var(--red)">' + money(r.lost) + '</td>' +
                '<td class="num" style="color:' + (r.net >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(r.net) + '</td></tr>';
            }).join('') + '</tbody></table></div>' +
            '<div class="telemetry" style="max-width:none;border-top:1px solid var(--line)"><div class="row"><span>كمية مش هتتبيع قبل الانتهاء</span><b>' + fmt(stuckAll) + ' وحدة</b></div>' +
            '<div class="row"><span>الخسارة لو سبناها تنتهي</span><b style="color:var(--red)">' + money(lostAll) + '</b></div>' +
            '<div class="row"><span>الصافي لو اتصرفت بالخصم المقترح</span><b style="color:' + (netAll >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(netAll) + '</b></div>' +
            '<div class="row"><span>الفرق مقابل تركها تنتهي</span><b>' + money(netAll + lostAll) + '</b></div></div>' +
            '<div style="padding:0 14px 14px;color:var(--dim);font-size:11.5px">الكمية المتاحة للبيع قبل الانتهاء = بيع/يوم × الأيام الباقية. الخصم المقترح: 30٪ لو فاضل 3 أيام أو أقل، 20٪ لحد 7 أيام، 10٪ لحد 14 يوم.</div>'
            : '<div style="padding:20px;color:var(--muted);font-size:13px">مفيش صنف صلاحيته قربت تخلص في الفترة الجاية.</div>') +
          '</div>' +
          (neg.length ? '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>أصناف بتتبيع بأقل من تكلفتها</h2><div class="spacer"></div><span class="tag bad">' + fmt(neg.length) + ' صنف</span></div>' +
            '<div class="tbl-wrap"><table><thead><tr><th>الصنف</th><th>التكلفة</th><th>سعر البيع</th><th>خسارة الوحدة</th><th>لو بعت المخزون كله</th></tr></thead><tbody>' +
            neg.map(function (i) {
              return '<tr><td>' + esc(i.name) + '</td><td class="num">' + mmoney(i.cost) + '</td><td class="num">' + money(i.price) + '</td>' +
                '<td class="num" style="color:var(--red)">' + money(i.cost - i.price) + '</td><td class="num" style="color:var(--red)">' + money((i.cost - i.price) * i.stock) + '</td></tr>';
            }).join('') + '</tbody></table></div></div>' : '');
      })();
  }

  function viewCustomers() {
    return pageHead('العملاء', 'أرصدة وتكرار شراء لكل عميل', '<button class="btn" onclick="window.QIO&&window.QIO.open(\'customers\')">استيراد من اكسل</button><button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير Excel</button><button class="btn">عميل جديد</button>') +
      '<div class="panel"><div class="panel-head"><h2>سجل العملاء</h2><div class="spacer"></div><span class="chip">' + fmt(D.customers.length) + ' عميل</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الكود</th><th>العميل</th><th>عدد الطلبات</th><th>إجمالي الشراء</th><th>مستحق</th><th>متوسط الطلب</th><th>الحالة</th></tr></thead><tbody>' +
      D.customers.map(function (c) {
        var avg = c.orders ? c.revenue / c.orders : 0;
        var dueAmt = (recSplit().byCust[c.name] || 0);
        var cls = dueAmt > 20000 ? 'bad' : (dueAmt > 0 ? 'warn' : 'ok');
        return '<tr><td class="num mono" style="font-size:11px">' + esc(c.id) + '</td><td>' + esc(c.name) + '</td><td class="num">' + fmt(c.orders) + '</td><td class="num">' + money(c.revenue) + '</td><td class="num">' + money(dueAmt) + '</td><td class="num">' + money(avg) + '</td><td><span class="tag ' + cls + '">' + (dueAmt > 0 ? 'عليه مستحق' : 'مسدد') + '</span></td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* الموردين: دفتر الموردين هو المصدر (أرصدة وكشوف وأوامر شراء)، والسجل القديم بيضيف مؤشرات الأداء لو موجود */
  function supplierRows() {
    var P = null;
    try { P = window.QPurchasing ? window.QPurchasing.load() : null; } catch (e) { P = null; }
    if (!P || !P.suppliers || !P.suppliers.length) return D.suppliers || [];
    var n = function (v) { var x = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(x) ? x : 0; };
    return P.suppliers.map(function (s) {
      var legacy = (D.suppliers || []).filter(function (x) { return String(x.name).trim() === String(s.name).trim(); })[0] || {};
      var bal = 0;
      try { bal = window.QPurchasing.netOf(P, s.id); } catch (e) { bal = 0; }
      return { id: s.id, name: s.name, items: legacy.items || 0, lead: n(s.lead) || legacy.lead || 0,
        otif: legacy.otif || 0, balance: bal, rating: legacy.rating || 0 };
    });
  }

  function viewSuppliers() {
    return pageHead('الموردين', 'مهل التوريد والالتزام والأرصدة', '<button class="btn" onclick="window.QIO&&window.QIO.open(\'suppliers\')">استيراد من اكسل</button><button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير Excel</button><button class="btn" onclick="window.__qNewSupplier&&window.__qNewSupplier()">مورد جديد</button>') +
      '<div class="panel"><div class="panel-head"><h2>سجل الموردين</h2><div class="spacer"></div><span class="chip">' + fmt(supplierRows().length) + ' مورد</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الكود</th><th>المورد</th><th>أصناف</th><th>مهلة</th><th>التزام (OTIF)</th><th></th><th>رصيد</th><th>تقييم</th></tr></thead><tbody>' +
      supplierRows().map(function (s) {
        var fresh = !s.items && !s.otif;
        var cls = s.otif >= 90 ? 'ok' : (s.otif >= 80 ? 'warn' : 'bad');
        return '<tr><td class="num mono" style="font-size:11px">' + esc(s.id) + '</td><td>' + esc(s.name) + '</td><td class="num">' + fmt(s.items) + '</td><td class="num">' + s.lead + ' يوم</td>' +
          '<td class="num">' + (fresh ? '<span class="tag">لسه</span>' : '<span class="tag ' + cls + '">' + s.otif + '٪</span>') + '</td>' +
          '<td>' + (fresh ? '<span style="font-size:11px;color:var(--dim)">مفيش توريدات بعد</span>' : '<div class="bar' + (s.otif >= 90 ? '' : ' gold') + '"><i style="width:' + s.otif + '%"></i></div>') + '</td>' +
          '<td class="num">' + money(s.balance) + '</td><td class="num">' + (s.rating ? s.rating + ' / 5' : '—') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';
  }

  /* مصدر واحد للنقد: رصيد الخزنة */
  function syncCash() {
    try {
      if (!window.QCashbox) return null;
      var p = window.QCashbox.load();
      if (!p || !(p.moves || []).length) return M.cashKnown ? M.cash : null;
      var cb = window.QCashbox.balance(p);
      M.cash = cb; M.cashKnown = true; M.cashSource = 'ledger'; M.cashNote = 'من حركات الخزنة المسجلة';
      return cb;
    } catch (e) { return null; }
  }
  function cashVal() { return M.cashKnown ? money(M.cash) : '—'; }
  function cashSub(def) { return M.cashKnown ? (def || M.cashNote) : 'الخزنة مش مسجلة — متسجلش رقم'; }

  function viewMoney() {
    var CB = syncCash();
    var rows = D.orders.slice(-40).reverse();
    var inn = rows.filter(function (o) { return o.status === 'مدفوع'; }).reduce(function (a, o) { return a + o.total; }, 0);
    var out = rows.reduce(function (a, o) { return a + o.cost; }, 0);
    var expM = M.expenses || 0, burn = expM / 30;
    var runway = (burn > 0 && M.cashKnown) ? Math.floor(M.cash / burn) : null;
    var REC = recSplit();
    var topName = Object.keys(REC.byCust).sort(function (a, b) { return REC.byCust[b] - REC.byCust[a]; })[0];
    var topDue = topName ? { name: topName, due: REC.byCust[topName] } : null;
    var slowVal = Math.round(D.items.filter(function (i) { return i.days > 60; }).reduce(function (a, i) { return a + i.stock * i.cost; }, 0));
    var softExp = (D.expenses || []).filter(function (x) { return /تانية|كهربا|ميه|نت/.test(x.name); }).reduce(function (a, x) { return a + x.amount; }, 0);
    var runwayCls = runway === null ? 'warn' : (runway < 14 ? 'bad' : (runway < 45 ? 'warn' : 'ok'));
    var runwayTxt = runway === null ? 'مش محسوبة' : (runway < 0 ? 'الكاش سالب' : runway + ' يوم');
    var cashCard = '<div class="panel" style="margin-bottom:14px;border-color:rgba(216,183,120,.32)"><div class="panel-head"><h2>تنبيه الكاش</h2><div class="spacer"></div>' +
      '<span class="tag ' + runwayCls + '">' + runwayTxt + '</span><span class="chip">محسوب من مصاريفك</span></div>' +
      '<div style="padding:14px">' +
      '<div style="font-size:13.5px;line-height:1.7;margin-bottom:10px">' +
      (runway === null
        ? 'مسجّلتش مصاريف شهرية، فمش قادر أحسب الكاش هيكفي كام يوم. سجّلها من الإعدادات وهحسبها على طول.'
        : (runway < 14
          ? 'بمصاريفك الحالية (' + money(expM) + ' في الشهر) الكاش اللي معاك (' + money(M.cash) + ') بيكفي حوالي <b>' + runway + ' يوم</b>.'
          : 'الكاش (' + money(M.cash) + ') يغطي مصاريف حوالي <b>' + runway + ' يوم</b>. تحت الثلاثين يوم بيبقى وقت التحرك.')) +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">' +
      '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px">' +
      '<div class="mono" style="color:var(--gold)">حل 1 · تحصيل</div>' +
      '<div style="font-size:13px;line-height:1.65;margin-top:6px">' + (topDue && topDue.due > 0 ? 'حصّل من <b>' + esc(topDue.name) + '</b> ' + money(topDue.due) + ' → الكاش يبقى ' + money(M.cash + topDue.due) + (burn > 0 ? ' (يعني ' + Math.floor((M.cash + topDue.due) / burn) + ' يوم)' : '') : 'مفيش ديون على العملاء تتحصل.') + '</div></div>' +
      '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px">' +
      '<div class="mono" style="color:var(--gold)">حل 2 · بضاعة واقفة</div>' +
      '<div style="font-size:13px;line-height:1.65;margin-top:6px">' + (slowVal > 0 ? 'عندك <b>' + money(slowVal) + '</b> مخزون تغطيته أكبر من 60 يوم. تصفيته حتى بالتكلفة يدخّل نفس المبلغ.' : 'مفيش مخزون واقف أكتر من 60 يوم.') + '</div></div>' +
      '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px">' +
      '<div class="mono" style="color:var(--gold)">حل 3 · تأجيل مصروف</div>' +
      '<div style="font-size:13px;line-height:1.65;margin-top:6px">' + (softExp > 0 ? 'فواتير ومصاريف مرنة: <b>' + money(softExp) + '</b> في الشهر. لو أجّلتها شهر، المدة تزيد ' + (burn > 0 ? Math.round(softExp / burn) + ' يوم.' : '—') : 'مفيش مصاريف مرنة مسجلة.') + '</div></div>' +
      '</div></div></div>';
    return pageHead('الفلوس', 'داخل وخارج ورصيد جاري — نفس منطق شيت الإكسل', '<button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير Excel</button><button class="btn" onclick="window.QIO&&window.QIO.print()">اطبع / PDF</button><button class="btn primary" onclick="window.__qNewMove&&window.__qNewMove()">حركة جديدة</button>') +
      cashCard +
      (function () {
        // المرحلة 2: الإغلاق اليومي المتقدم — محسوب من طلبات النهاردة، والتقديري متسمّى تقديري
        var t0 = new Date(); t0.setHours(0, 0, 0, 0);
        var iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
        var todayKey = iso(t0);
        var todays = D.orders.filter(function (o) { return o.date === todayKey; });
        var sales = todays.reduce(function (a, o) { return a + o.total; }, 0);
        var cogs = todays.reduce(function (a, o) { return a + (o.cost || 0); }, 0);
        var collected = todays.filter(function (o) { return o.status === 'مدفوع'; }).reduce(function (a, o) { return a + o.total; }, 0);
        var estExp = Math.round(((M.expenses || 0) / 30) * 100) / 100;
        var net = collected - cogs - estExp;
        var closes = [];
        try { closes = (window.QStore && window.QStore.kv('closes')) || []; } catch (e) { closes = []; }
        if (!Array.isArray(closes)) closes = [];
        var done = closes.filter(function (c) { return c.date === todayKey; })[0];
        return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>الإغلاق اليومي</h2><div class="spacer"></div>' +
          '<span class="chip">' + esc(window.QAr ? window.QAr.date(todayKey) : todayKey) + '</span>' + (done ? '<span class="tag ok">اتقفل</span>' : '<span class="tag warn">مفتوح</span>') + '</div>' +
          '<div class="telemetry">' +
          '<div class="row"><span>مبيعات النهاردة (' + fmt(todays.length) + ' طلب)</span><b>' + money(sales) + '</b></div>' +
          '<div class="row"><span>تكلفة البضاعة المباعة</span><b>' + money(cogs) + '</b></div>' +
          '<div class="row"><span>محصّل فعلي النهاردة</span><b>' + money(collected) + '</b></div>' +
          '<div class="row"><span>مصاريف يومية تقديرية</span><b>' + money(estExp) + '</b></div>' +
          '<div class="row"><span>صافي تقديري للنهاردة</span><b style="color:' + (net >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(net) + '</b></div>' +
          '</div>' +
          '<div style="padding:12px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
          '<button class="btn primary" onclick="window.__closeDay&&window.__closeDay()">' + (done ? 'حدّث إغلاق النهاردة' : 'اقفل اليوم') + '</button>' +
          '<span style="font-size:11.5px;color:var(--dim)">الإغلاق بيتحفظ على الجهاز بس (مفيش سيرفر). المصاريف اليومية تقديرية = المصاريف الشهرية ÷ 30.</span></div>' +
          (closes.length ? '<div class="tbl-wrap"><table><thead><tr><th>اليوم</th><th>مبيعات</th><th>محصّل</th><th>تكلفة</th><th>مصاريف تقديرية</th><th>صافي تقديري</th></tr></thead><tbody>' +
            closes.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 7).map(function (c) {
              return '<tr><td class="num mono">' + esc(window.QAr ? window.QAr.date(c.date) : c.date) + '</td><td class="num">' + money(c.sales) + '</td><td class="num">' + money(c.collected) + '</td>' +
                '<td class="num">' + money(c.cogs) + '</td><td class="num">' + money(c.estExp) + '</td>' +
                '<td class="num" style="color:' + (c.net >= 0 ? 'var(--green)' : 'var(--red)') + '">' + money(c.net) + '</td></tr>';
            }).join('') + '</tbody></table></div>' : '') +
          '</div>';
      })() +
      (function () {
        // المرحلة 2: أعمار الديون — من تواريخ استحقاق الطلبات غير المدفوعة
        var t = new Date(); t.setHours(0, 0, 0, 0);
        var open = D.orders.filter(function (o) { return o.status !== 'مدفوع'; });
        var buckets = { 'في الميعاد': 0, '1-30 يوم': 0, '31-60 يوم': 0, 'أكتر من 60 يوم': 0 };
        var byCust = {};
        open.forEach(function (o) {
          var d = o.due ? Math.floor((t - new Date(o.due + 'T00:00:00')) / 86400000) : 0;
          var k = d <= 0 ? 'في الميعاد' : (d <= 30 ? '1-30 يوم' : (d <= 60 ? '31-60 يوم' : 'أكتر من 60 يوم'));
          buckets[k] += o.total;
          var c = byCust[o.customer] || (byCust[o.customer] = { total: 0, worst: -999 });
          c.total += o.total; c.worst = Math.max(c.worst, d);
        });
        var R = recSplit();
        var ordersTotal = open.reduce(function (a, o) { return a + o.total; }, 0);
        var total = ordersTotal;
        var late = total - buckets['في الميعاد'];
        var worst = Object.keys(byCust).map(function (k) { return { name: k, total: byCust[k].total, days: byCust[k].worst }; })
          .sort(function (a, b) { return b.days - a.days; }).slice(0, 5);
        return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>أعمار الديون</h2><div class="spacer"></div>' +
          '<span class="chip">' + fmt(open.length) + ' طلب غير مدفوع · ' + money(ordersTotal) + '</span><span class="tag ' + (late > 0 ? 'bad' : 'ok') + '">متأخر ' + money(late) + '</span></div>' +
          '<div class="telemetry" style="max-width:none;border-bottom:1px solid var(--line)">' +
          '<div class="row"><span>مستحق من طلبات مسجلة (اللي تحت بالسلال)</span><b>' + money(ordersTotal) + '</b></div>' +
          '<div class="row"><span>أرصدة افتتاحية من الإعداد (مش مربوطة بطلبات)</span><b>' + money(R.opening) + '</b></div>' +
          '<div class="row"><span>إجمالي مستحق على العملاء</span><b style="color:var(--gold)">' + money(R.total) + '</b></div></div>' +
          (open.length ? '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:14px">' +
            Object.keys(buckets).map(function (k) {
              var cls = k === 'في الميعاد' ? 'ok' : (k === 'أكتر من 60 يوم' ? 'bad' : 'warn');
              return '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px">' +
                '<div class="mono" style="color:var(--muted)">' + k + '</div>' +
                '<div class="num" style="font-size:19px;margin-top:6px">' + money(buckets[k]) + '</div>' +
                '<div style="margin-top:6px"><span class="tag ' + cls + '">' + (total ? Math.round((buckets[k] / total) * 100) : 0) + '٪ من الديون</span></div></div>';
            }).join('') + '</div>' +
            '<div class="tbl-wrap"><table><thead><tr><th>العميل</th><th>إجمالي غير مدفوع</th><th>أقدم تأخير</th></tr></thead><tbody>' +
            worst.map(function (c) {
              return '<tr><td>' + esc(c.name) + '</td><td class="num">' + money(c.total) + '</td>' +
                '<td class="num"><span class="tag ' + (c.days > 60 ? 'bad' : (c.days > 0 ? 'warn' : 'ok')) + '">' + (c.days > 0 ? c.days + ' يوم' : 'في الميعاد') + '</span></td></tr>';
            }).join('') + '</tbody></table></div>'
            : '<div style="padding:18px;color:var(--muted);font-size:13px">مفيش طلبات غير مدفوعة مسجلة' + (R.opening > 0 ? ' — بس فيه أرصدة افتتاحية ' + money(R.opening) + ' من الإعداد.' : ' — وكل الطلبات المسجلة مدفوعة.') + '</div>') +
          (R.opening > 0 ? '<div class="tbl-wrap"><table><thead><tr><th>عميل</th><th>رصيد افتتاحي من الإعداد</th></tr></thead><tbody>' +
            R.openingList.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td class="num">' + money(c.amount) + '</td></tr>'; }).join('') +
            '</tbody></table></div>' : '') +
          '</div>';
      })() +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('داخل', money(inn), 'من ' + fmt(rows.filter(function (o) { return o.status === 'مدفوع'; }).length) + ' طلب محصّل') +
      kpi('خارج', money(out), 'تكلفة بضاعة') +
      kpi('الصافي', money(inn - out), 'للفترة المعروضة') +
      kpi('الرصيد الجاري', cashVal(), cashSub('آخر الحركات')) +
      '</div>' +
      (D.expenses && D.expenses.length ? '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>المصاريف الشهرية</h2><div class="spacer"></div><span class="chip gold">إجمالي ' + money(M.expenses) + '</span></div>' +
        '<table class="tbl"><thead><tr><th>البند</th><th>المبلغ</th><th>النسبة من المصاريف</th></tr></thead><tbody>' +
        D.expenses.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td class="num">' + money(x.amount) + '</td><td class="num">' + (M.expenses ? Math.round((x.amount / M.expenses) * 100) : 0) + '%</td></tr>'; }).join('') +
        '</tbody></table></div>' : '') +
      '<div class="panel"><div class="panel-head"><h2>دفتر الحركات</h2><div class="spacer"></div><span class="chip">آخر ' + fmt(rows.length) + ' حركة</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>التاريخ</th><th>البيان</th><th>التصنيف</th><th>داخل</th><th>خارج</th><th>الرصيد</th></tr></thead><tbody>' +
      (function () { var bal = (M.cashKnown ? M.cash : 0) - inn + out; return rows.map(function (o) {
        var isIn = o.status === 'مدفوع';
        bal += isIn ? o.total : -o.cost;
        return '<tr><td class="num">' + esc(window.QAr ? window.QAr.date(o.date) : o.date) + '</td><td>' + esc((isIn ? 'تحصيل ' : 'تكلفة ') + o.item + ' — ' + o.customer) + '</td><td><span class="tag">' + (isIn ? 'مبيعات' : 'مشتريات') + '</span></td><td class="num" style="color:var(--green)">' + (isIn ? money(o.total) : '—') + '</td><td class="num" style="color:var(--red)">' + (isIn ? '—' : money(o.cost)) + '</td><td class="num">' + money(bal) + '</td></tr>';
      }).join(''); })() + '</tbody></table></div></div>';
  }

  function viewProjects() {
    return pageHead('المشاريع', 'ميزانية مقابل مصروف فعلي وإنجاز مهام', '<button class="btn primary" onclick="window.__qNewProject&&window.__qNewProject()">مشروع جديد</button>') +
      '<div class="panel"><div class="panel-head"><h2>المشاريع المفتوحة</h2><div class="spacer"></div><span class="chip">' + fmt(D.projects.length) + ' مشروع</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الكود</th><th>المشروع</th><th>الميزانية</th><th>المصروف</th><th>الباقي</th><th>الاستهلاك</th><th></th><th>المهام</th><th>التسليم</th></tr></thead><tbody>' +
      D.projects.map(function (p) {
        var use = p.spent / p.budget, w = Math.round(use * 100);
        return '<tr><td class="num mono" style="font-size:11px">' + esc(p.id) + '</td><td>' + esc(p.name) + '</td><td class="num">' + money(p.budget) + '</td><td class="num">' + money(p.spent) + '</td><td class="num">' + money(p.budget - p.spent) + '</td><td class="num">' + pct(use) + '</td><td><div class="bar' + (use > 0.85 ? ' gold' : '') + '"><i style="width:' + w + '%"></i></div></td><td class="num">' + p.done + ' / ' + p.tasks + '</td><td class="num">' + esc(window.QAr ? window.QAr.date(p.due) : p.due) + '</td></tr>';
      }).join('') + (D.projects.length ? '' : '<tr><td colspan="9" style="color:var(--muted);font-size:12.5px">مفيش مشاريع مسجلة. أول مشروع تضيفه هيتحسب هنا بميزانيته ومصروفه.</td></tr>') + '</tbody></table></div></div>';
  }

  function newItemModal() {
    if (!window.QUI) return;
    var sup = (D.suppliers || []).map(function (x) { return String(x.name); });
    window.QUI.modal({
      title: 'صنف جديد',
      sub: 'بيتضاف للمخزون والكاشير مع بعض — مصدر واحد',
      okText: 'أضف الصنف',
      body: '<label><div class="fl">اسم الصنف</div><input class="input" id="niName" placeholder="مثال: أرز مصري 5 كيلو"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">الفئة</div><input class="input" id="niCat" placeholder="بقالة"></label>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">' +
        '<label><div class="fl">الرصيد الافتتاحي</div><input class="input" id="niStock" inputmode="decimal" placeholder="0"></label>' +
        '<label><div class="fl">التكلفة (ج)</div><input class="input" id="niCost" inputmode="decimal" placeholder="0"></label></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">' +
        '<label><div class="fl">سعر البيع (ج)</div><input class="input" id="niPrice" inputmode="decimal" placeholder="0"></label>' +
        '<label><div class="fl">المورد (اختياري)</div><input class="input" id="niSup" placeholder="' + esc(sup[0] || '') + '" list="niSupList"><datalist id="niSupList">' + sup.map(function (x) { return '<option value="' + esc(x) + '"></option>'; }).join('') + '</datalist></label></div>',
      onOk: function (h, api) {
        var name = String(h.querySelector('#niName').value || '').trim();
        if (!name) { api.msg('اكتب اسم الصنف', true); return false; }
        if (D.items.some(function (x) { return String(x.name).trim() === name; })) { api.msg('فيه صنف بنفس الاسم — عدّل رصيده من الجرد', true); return false; }
        var n = function (v) { var x = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(x) ? x : 0; };
        var stock = n(h.querySelector('#niStock').value), cost = n(h.querySelector('#niCost').value), price = n(h.querySelector('#niPrice').value);
        if (stock < 0 || cost < 0 || price < 0) { api.msg('الأرقام لازم تكون صفر أو أكبر', true); return false; }
        if (!(price > 0)) { api.msg('سعر البيع لازم يكون أكبر من صفر', true); return false; }
        var id = 1001;
        D.items.forEach(function (x) { var m = /^IT-(\d+)$/.exec(String(x.id || '')); if (m) id = Math.max(id, Number(m[1]) + 1); });
        D.items.push({ id: 'IT-' + id, name: name, cat: String(h.querySelector('#niCat').value || '').trim() || 'عام',
          stock: stock, daily: 0, days: 999, cost: cost, price: price,
          supplier: String(h.querySelector('#niSup').value || '').trim(), sku: 'IT-' + id, barcode: '', unit: 'قطعة', variant: {},
          priceRetail: price, priceWholesale: price });
        QD.save(D);
        try { M = QD.metrics(D); } catch (e) {}
        api.close();
        go('stock');
        try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتضاف الصنف: ' + name); } catch (e) {}
      }
    });
  }

  function stocktakeModal() {
    if (!window.QUI || !D.items.length) return;
    var opts = D.items.slice().sort(function (a, b) { return String(a.name).localeCompare(String(b.name), 'ar'); })
      .map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.name) + ' — النظام: ' + fmt(i.stock) + '</option>'; }).join('');
    var api0 = window.QUI.modal({
      title: 'جرد صنف',
      sub: 'اكتب الكمية اللي عدّيتها فعليًا — الفرق بيتحسب قبل ما تطبّق',
      okText: 'طبّق الجرد',
      body: '<label><div class="fl">الصنف</div><select class="input" id="stItem">' + opts + '</select></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">الكمية المعدودة فعليًا</div><input class="input" id="stQty" inputmode="numeric" placeholder="0"></label>' +
        '<div class="qm-note" id="stNote" style="margin-top:10px">اختار الكمية المعدودة عشان الفرق يظهر هنا.</div>',
      onOk: function (h, api) {
        var id = h.querySelector('#stItem').value;
        var raw = String(h.querySelector('#stQty').value || '').trim();
        if (!raw) { api.msg('اكتب الكمية اللي عدّيتها', true); return false; }
        var qty = Number(raw.replace(/[^\d.-]/g, ''));
        if (!isFinite(qty) || qty < 0) { api.msg('الكمية لازم رقم صفر أو أكبر', true); return false; }
        var it = null;
        D.items.forEach(function (x) { if (x.id === id) it = x; });
        if (!it) { api.msg('الصنف مش موجود', true); return false; }
        var diff = qty - it.stock;
        it.stock = qty;
        it.days = it.daily > 0 ? Math.round(qty / it.daily) : 999;
        QD.save(D);
        try { M = QD.metrics(D); } catch (e) {}
        api.close();
        go('stock');
        try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتسجل الجرد — الفرق ' + (diff === 0 ? 'صفر' : '\u200e' + (diff > 0 ? '+' : '') + fmt(diff) + '\u200e')); } catch (e) {}
      }
    });
    (function () {
      var sel = document.getElementById('stItem'), q = document.getElementById('stQty'), note = document.getElementById('stNote');
      if (!sel || !q || !note) return;
      function upd() {
        var it = null;
        D.items.forEach(function (x) { if (x.id === sel.value) it = x; });
        if (!it) return;
        var raw = String(q.value || '').trim();
        if (!raw) { note.textContent = 'النظام بيقول ' + fmt(it.stock) + ' — اكتب اللي عدّيته.'; note.className = 'qm-note'; return; }
        var qty = Number(raw.replace(/[^\d.-]/g, ''));
        if (!isFinite(qty)) { note.textContent = 'الكمية مش رقم.'; note.className = 'qm-note bad'; return; }
        var diff = qty - it.stock;
        note.textContent = 'النظام: ' + fmt(it.stock) + ' · المعدود: ' + fmt(qty) + ' · الفرق: ' + (diff === 0 ? 'صفر' : '\u200e' + (diff > 0 ? '+' : '') + fmt(diff) + '\u200e') + (diff < 0 ? ' (عجز)' : (diff > 0 ? ' (زيادة)' : ''));
        note.className = 'qm-note' + (diff < 0 ? ' bad' : '');
      }
      sel.onchange = upd; q.oninput = upd; upd();
    })();
  }

  /* ===== نوافذ الإضافة: كل زرار أساسي في الشاشات دي بيعمل حاجة حقيقية ===== */
  function newMoveModal() {
    if (!window.QUI || !window.QCashbox) return;
    window.QUI.modal({
      title: 'حركة خزنة جديدة',
      sub: 'بتتسجل في الخزنة وبتتحسب في رصيد الدرج على طول',
      okText: 'سجّل الحركة',
      body: '<label><div class="fl">نوع الحركة</div><select class="input" id="nmType">' +
        ['مصروف', 'سحب مالك', 'تحصيل آجل', 'مبيعات كاش', 'إيداع مالك'].map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') +
        '</select></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">المبلغ (ج)</div><input class="input" id="nmAmount" inputmode="decimal" placeholder="150"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">السبب / البيان</div><input class="input" id="nmReason" placeholder="مثال: فاتورة كهربا"></label>',
      onOk: function (h, api) {
        var r = window.QCashbox.addMove(h.querySelector('#nmType').value, h.querySelector('#nmAmount').value, h.querySelector('#nmReason').value, {});
        if (!r || r.ok === false) { api.msg((r && r.msg) || 'مش قادر أسجّل الحركة', true); return false; }
        api.close(); go('money');
      }
    });
  }

  function newSupplierModal() {
    if (!window.QUI) return;
    window.QUI.modal({
      title: 'مورد جديد',
      sub: 'بيتضاف لسجل الموردين وبدفتر الموردين مع بعض',
      okText: 'أضف المورد',
      body: '<label><div class="fl">اسم المورد</div><input class="input" id="ns2Name" placeholder="مثال: أسواق المستقبل"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">مهلة التوريد (يوم)</div><input class="input" id="ns2Lead" inputmode="numeric" placeholder="7"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">أيام السماح للدفع</div><input class="input" id="ns2Credit" inputmode="numeric" placeholder="30"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">رصيد افتتاحي (ج)</div><input class="input" id="ns2Open" inputmode="decimal" placeholder="0"></label>',
      onOk: function (h, api) {
        var name = String(h.querySelector('#ns2Name').value || '').trim();
        if (!name) { api.msg('اسم المورد مطلوب', true); return false; }
        var lead = Number(String(h.querySelector('#ns2Lead').value || '').replace(/[^\d.]/g, '')) || 0;
        var credit = Number(String(h.querySelector('#ns2Credit').value || '').replace(/[^\d.]/g, '')) || 30;
        var opening = Number(String(h.querySelector('#ns2Open').value || '').replace(/[^\d.-]/g, '')) || 0;
        if (D.suppliers.some(function (x) { return String(x.name).trim() === name; })) {
          api.msg('فيه مورد بنفس الاسم مسجل', true); return false;
        }
        var n = 201;
        D.suppliers.forEach(function (x) { var m = /^SP-(\d+)$/.exec(x.id); if (m) n = Math.max(n, Number(m[1]) + 1); });
        D.suppliers.push({ id: 'SP-' + n, name: name, items: 0, lead: lead, otif: 0, balance: opening, rating: 0 });
        QD.save(D);
        try { if (window.QPurchasing && window.QPurchasing.addSupplier) window.QPurchasing.addSupplier(name, lead, credit, opening); } catch (e) {}
        api.close(); go('suppliers');
      }
    });
  }

  function newProjectModal() {
    if (!window.QUI) return;
    window.QUI.modal({
      title: 'مشروع جديد',
      sub: 'الميزانية والمهام والتسليم — الباقي بيتحسب لوحده',
      okText: 'أضف المشروع',
      body: '<label><div class="fl">اسم المشروع</div><input class="input" id="npName" placeholder="مثال: افتتاح فرع"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">الميزانية (ج)</div><input class="input" id="npBudget" inputmode="decimal" placeholder="50000"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">عدد المهام</div><input class="input" id="npTasks" inputmode="numeric" placeholder="10"></label>' +
        '<label style="display:block;margin-top:10px"><div class="fl">تاريخ التسليم</div>' + window.QUI.dateField('npDue', { hint: 'اكتب التاريخ بالعربي — مثال: 17 يناير 2027' }) + '</label>',
      onOk: function (h, api) {
        var name = (h.querySelector('#npName').value || '').trim();
        var budget = Number(String(h.querySelector('#npBudget').value || '').replace(/[^\d.]/g, '')) || 0;
        var tasks = parseInt(String(h.querySelector('#npTasks').value || '').replace(/[^\d]/g, ''), 10) || 0;
        if (!name) { api.msg('اكتب اسم المشروع', true); return false; }
        if (!budget) { api.msg('اكتب ميزانية أكبر من صفر', true); return false; }
        var due = window.QUI.dateValue('npDue');
        if (!due) { api.msg('التاريخ مش مفهوم — اكتبه زي المثال', true); return false; }
        var n = 1;
        D.projects.forEach(function (p) { var m = /^PR-(\d+)$/.exec(p.id); if (m) n = Math.max(n, Number(m[1]) + 1); });
        D.projects.push({ id: 'PR-' + ('0' + n).slice(-2), name: name, budget: budget, spent: 0, tasks: tasks, done: 0, due: due });
        QD.save(D);
        api.close(); go('projects');
      }
    });
    setTimeout(function () { window.QUI.bindDate('npDue'); }, 0);
  }

  function viewTeam() {
    return pageHead('الفريق', 'أعضاء وأدوار ومهام — والأدوار بتنظّم الشاشات على نفس الجهاز، مش حماية', '<button class="btn primary">دعوة عضو</button>') +
      '<div class="panel"><div class="panel-head"><h2>الأعضاء</h2><div class="spacer"></div><span class="chip">' + fmt(D.team.length) + ' عضو</span></div>' +
      '<div class="tbl-wrap"><table><thead><tr><th>الاسم</th><th>الدور</th><th>البريد</th><th>مهام</th><th>مفتوحة</th><th>الحالة</th></tr></thead><tbody>' +
      D.team.map(function (t) {
        return '<tr><td>' + esc(t.name) + '</td><td><span class="tag warn">' + esc(t.role) + '</span></td><td class="mono" style="font-size:11.5px;letter-spacing:0">' + esc(t.email) + '</td><td class="num">' + fmt(t.tasks) + '</td><td class="num">' + fmt(t.open) + '</td><td><span class="tag ok">نشط</span></td></tr>';
      }).join('') + (D.team.length ? '' : '<tr><td colspan="6" style="color:var(--muted);font-size:12.5px">مفيش أعضاء مسجلين. أضف أعضاء المحل وأدوارهم من هنا.</td></tr>') + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>المزامنة</h2></div><div style="padding:14px;color:var(--muted);font-size:12.5px">' +
      'الحسابات والبيانات على الجهاز ده بس. مزامنة بين أجهزة مختلفة محتاجة سيرفر — مش مفعّلة ومش مقدّمة على إنها شغالة.</div></div>';
  }

  function analyticsBase() {
    var byCat = {};
    D.orders.forEach(function (o) {
      var it = D.items.filter(function (i) { return i.id === o.itemId; })[0];
      var c = it ? it.cat : 'أخرى';
      byCat[c] = (byCat[c] || 0) + o.total;
    });
    var keysCat = Object.keys(byCat);
    var max = keysCat.length ? Math.max.apply(null, keysCat.map(function (k) { return byCat[k]; })) : 0;
    var bars = keysCat.map(function (k) {
      var w = Math.round((byCat[k] / max) * 100);
      return '<div style="display:flex;align-items:center;gap:12px;padding:9px 14px;border-bottom:1px solid var(--border)">' +
        '<span style="width:90px;font-size:12.5px">' + esc(k) + '</span>' +
        '<div class="bar" style="flex:1"><i style="width:' + w + '%"></i></div>' +
        '<span class="num" style="width:110px;text-align:left;font-size:12.5px">' + money(byCat[k]) + '</span></div>';
    }).join('');
    return pageHead('التحليلات', 'توزيع المبيعات على الفئات — محسوب من الطلبات المسجلة', '') +
      '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('إجمالي المبيعات', money(D.orders.reduce(function (a, o) { return a + o.total; }, 0)), fmt(D.orders.length) + ' طلب') +
      kpi('الهامش', pct(M.margin), 'بعد تكلفة البضاعة') +
      kpi('متوسط الطلب', D.orders.length ? money(D.orders.reduce(function (a, o) { return a + o.total; }, 0) / D.orders.length) : '—', D.orders.length ? 'لكل طلب' : 'مفيش طلبات مسجلة') +
      kpi('فئات', fmt(Object.keys(byCat).length), 'في الكتالوج') +
      '</div><div class="panel"><div class="panel-head"><h2>المبيعات بالفئة</h2></div>' + bars + '</div>' +
      (function () {
        // المرحلة 2: مبيعات الساعة + أيام الأسبوع — من وقت الطلب نفسه
        var withTime = D.orders.filter(function (o) { return o.time && /^\d{1,2}:/.test(o.time); });
        var hours = new Array(24).fill(0);
        withTime.forEach(function (o) { var h = parseInt(o.time.split(':')[0], 10); if (h >= 0 && h < 24) hours[h] += o.total; });
        var days = [0, 0, 0, 0, 0, 0, 0];
        D.orders.forEach(function (o) { var d = new Date(o.date + 'T00:00:00'); if (!isNaN(d)) days[d.getDay()] += o.total; });
        var dayNames = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
        var maxH = Math.max.apply(null, hours), maxD = Math.max.apply(null, days);
        var peakH = hours.indexOf(maxH), peakD = days.indexOf(maxD);
        var barsH = hours.map(function (v, h) {
          if (!v) return '';
          return '<div style="display:flex;align-items:center;gap:10px;padding:4px 14px"><span class="mono" style="width:44px;color:' + (h === peakH ? 'var(--gold)' : 'var(--dim)') + '">' + String(h).padStart(2, '0') + ':00</span>' +
            '<div class="bar" style="flex:1"><i style="width:' + Math.round((v / maxH) * 100) + '%"></i></div>' +
            '<span class="num" style="width:90px;text-align:left;font-size:12px">' + money(v) + '</span></div>';
        }).join('');
        var barsD = dayNames.map(function (n, i) {
          return '<div style="display:flex;align-items:center;gap:10px;padding:4px 14px"><span style="width:60px;font-size:12px;color:' + (i === peakD ? 'var(--gold)' : 'var(--muted)') + '">' + n + '</span>' +
            '<div class="bar gold" style="flex:1"><i style="width:' + (maxD ? Math.round((days[i] / maxD) * 100) : 0) + '%"></i></div>' +
            '<span class="num" style="width:90px;text-align:left;font-size:12px">' + money(days[i]) + '</span></div>';
        }).join('');
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مبيعات الساعة وأيام الأسبوع</h2><div class="spacer"></div>' +
          '<span class="chip">' + fmt(withTime.length) + ' من ' + fmt(D.orders.length) + ' طلب عندهم وقت مسجل</span>' +
          (withTime.length ? '<span class="tag ok">أعلى ساعة ' + String(peakH).padStart(2, '0') + ':00 · أعلى يوم ' + dayNames[peakD] + '</span>' : '') + '</div>' +
          (withTime.length ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0">' +
            '<div><div class="mono" style="padding:10px 14px 4px">حسب الساعة</div>' + barsH + '</div>' +
            '<div style="border-right:1px solid var(--line)"><div class="mono" style="padding:10px 14px 4px">حسب اليوم</div>' + barsD + '</div></div>'
            : '<div style="padding:18px;color:var(--muted);font-size:13px">مفيش طلبات مسجلة بوقت. لما تتسجل أوقات الطلبات (أو تستوردها بعمود وقت) التحليل ده يشتغل لوحده — مفيش أرقام مقدّرة.</div>') +
          '</div>';
      })() +
      (function () {
        // المرحلة 2: عمولات الفريق — نسبة العمولة من بيانات العضو، والمبيعات من الطلبات
        var sellers = {};
        D.orders.forEach(function (o) { if (o.seller) sellers[o.seller] = (sellers[o.seller] || 0) + o.total; });
        var names = Object.keys(sellers);
        var rows = (D.team || []).filter(function (m) { return (m.commission || 0) > 0 || sellers[m.name]; });
        if (!names.length && !rows.length) {
          return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>عمولات الفريق</h2></div><div style="padding:18px;color:var(--muted);font-size:13px">مفيش بائعين مسجلين على الطلبات ولا نسب عمولة. سجّل اسم البائع على الطلب ونسبة العمولة في بيانات العضو، والحساب يظهر هنا.</div></div>';
        }
        var totalComm = 0;
        var body = rows.map(function (m) {
          var sales = sellers[m.name] || 0, pctv = m.commission || 0, comm = Math.round(sales * pctv) / 100;
          totalComm += comm;
          return '<tr><td>' + esc(m.name) + '</td><td>' + esc(m.role || '') + '</td><td class="num">' + money(sales) + '</td>' +
            '<td class="num">' + (pctv ? pctv + '٪' : '—') + '</td><td class="num">' + (pctv ? money(comm) : '—') + '</td></tr>';
        }).join('');
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>عمولات الفريق</h2><div class="spacer"></div>' +
          '<span class="chip">' + fmt(names.length) + ' بائع على الطلبات</span><span class="tag warn">إجمالي العمولات ' + money(totalComm) + '</span></div>' +
          '<div class="tbl-wrap"><table><thead><tr><th>العضو</th><th>الدور</th><th>مبيعاته</th><th>نسبة العمولة</th><th>العمولة</th></tr></thead><tbody>' + body + '</tbody></table></div>' +
          '<div style="padding:0 14px 12px;color:var(--dim);font-size:11.5px">المبيعات من الطلبات اللي عليها اسم البائع، والنسبة من بيانات العضو. العضو اللي نسبة عمولته صفر بتظهر مبيعاته من غير عمولة.</div></div>';
      })() +
      (function () {
        // المرحلة 2: ربح لكل فرع
        var by = {};
        D.orders.forEach(function (o) {
          var b = o.branch || 'غير محدد';
          var x = by[b] || (by[b] = { rev: 0, cost: 0, n: 0 });
          x.rev += o.total; x.cost += (o.cost || 0); x.n++;
        });
        var keys = Object.keys(by);
        if (!keys.length) return '';
        var rows = keys.map(function (k) {
          var x = by[k], m = x.rev ? (x.rev - x.cost) / x.rev : 0;
          return '<tr><td>' + esc(k) + '</td><td class="num">' + fmt(x.n) + '</td><td class="num">' + money(x.rev) + '</td>' +
            '<td class="num">' + money(x.cost) + '</td><td class="num">' + money(x.rev - x.cost) + '</td>' +
            '<td class="num" style="color:' + (m >= 0.15 ? 'var(--green)' : (m > 0 ? 'var(--gold)' : 'var(--red)')) + '">' + pct(m) + '</td></tr>';
        }).join('');
        var best = keys.slice().sort(function (a, b) { return (by[b].rev - by[b].cost) - (by[a].rev - by[a].cost); })[0];
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ربح لكل فرع</h2><div class="spacer"></div>' +
          '<span class="tag ok">أعلى ربح: ' + esc(best) + ' · ' + money(by[best].rev - by[best].cost) + '</span></div>' +
          '<div class="tbl-wrap"><table><thead><tr><th>الفرع</th><th>طلبات</th><th>مبيعات</th><th>تكلفة</th><th>ربح</th><th>هامش</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>';
      })() +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مقارنة سعر المنافس</h2><div class="spacer"></div><span class="chip">حساب صريح · مفيش تخمين</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:2fr 1fr;gap:10px;align-items:end">' +
      '<label style="display:block"><div style="font-size:12px;color:var(--muted);margin-bottom:5px">الصنف</div>' +
      '<select id="cmpItem" onchange="window.__cmpUpdate()" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:8px;padding:10px;color:var(--text);font:inherit;font-size:13px">' +
      D.items.map(function (i) { return '<option value="' + esc(i.id) + '">' + esc(i.name) + ' — سعرك ' + Math.round(i.price) + ' ج</option>'; }).join('') + '</select></label>' +
      '<label style="display:block"><div style="font-size:12px;color:var(--muted);margin-bottom:5px">سعر المنافس (ج)</div>' +
      '<input id="cmpPrice" inputmode="decimal" oninput="window.__cmpUpdate()" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:8px;padding:10px;color:var(--text);font:inherit;font-size:13px"></label>' +
      '</div><div id="cmpOut" style="padding:0 14px 14px;font-size:13px;color:var(--muted)">اختار صنف واكتب سعر المنافس، والحساب يظهر هنا.</div></div>';
  }

  window.__cmpUpdate = function () {
    var sel = $('cmpItem'), inp = $('cmpPrice'), out = $('cmpOut');
    if (!sel || !inp || !out) return;
    var it = D.items.filter(function (i) { return i.id === sel.value; })[0];
    if (!it) { out.textContent = 'اختار صنف.'; return; }
    var comp = Number(String(inp.value).replace(/[^\d.]/g, '')) || 0;
    var units = Math.round((it.daily || 0) * 30), margin = it.price - it.cost, nm = it.price - 1 - it.cost;
    var need = nm > 0 ? Math.ceil((units * margin) / nm) : 0;
    var extra = Math.max(0, need - units);
    var monthly = units * margin, after = need * nm;
    out.innerHTML = '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px">' +
      '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">سعرك مقابل المنافس</div>' +
      '<div style="font-size:13px;line-height:1.7;margin-top:6px">سعرك ' + money(it.price) + ' · المنافس ' + (comp > 0 ? money(comp) : 'مش متسجل') +
      (comp > 0 ? ' · فرق ' + money(it.price - comp) : '') + '</div></div>' +
      '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">لو نزلت جنيه</div>' +
      '<div style="font-size:13px;line-height:1.7;margin-top:6px">هامش الوحدة من ' + money(margin) + ' لـ ' + money(nm) + '. عشان تحافظ على ربح الشهر (' + money(monthly) + ') محتاج تبيع <b>' + fmt(need) + '</b> وحدة بدل ' + fmt(units) + (extra > 0 ? ' — يعني <b>+' + fmt(extra) + ' وحدة</b> في الشهر.' : ' — يعني مفيش فرق.') + '</div></div>' +
      '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">لو ثبت سعرك</div>' +
      '<div style="font-size:13px;line-height:1.7;margin-top:6px">ربحك ثابت ' + money(monthly) + ' على ' + fmt(units) + ' وحدة. أي نزول في الكمية بيقلله بنفس نسبة الهامش (' + money(margin) + ' للوحدة).</div></div>' +
      '</div>';
  };


  function viewPlan() {
    return pageHead('خطة الشهر', 'ارفع ملف الشهر (xlsx أو csv) — التحليل و«أحسن خطة» بيتولدوا من أرقامك', '<span class="chip">محسوب محليًا</span>') + window.QPlan.render();
  }
  function viewNlu() { return window.QNLU.render(); }
  function viewTasks() { return window.QIDs.tasksView(SESS); }
  function lastPlan() {
    try { var s = localStorage.getItem('qarar2.lastplan'); return s ? JSON.parse(s) : null; } catch (e) { return null; }
  }

  /* ---------- القرار الأمثل للعيادة: كل الاحتمالات من بيانات العيادة نفسها ---------- */
  function clinicDecision() {
    var c = window.QClinic.load(), S = cStats();
    var todayISO = window.QClinic.today();
    var from = new Date(); from.setDate(from.getDate() - 30);
    var fromISO = window.QDay.iso(from);
    var vs = c.visits.filter(function (v) { return v.status === 'خلص' && v.date >= fromISO && v.date <= todayISO; });
    if (vs.length < 3) return null;

    var newN = vs.filter(function (v) { return v.type === 'كشف'; }).length;
    var reN = vs.length - newN;
    var itemsRev = vs.reduce(function (a, v) { return a + (v.items || []).reduce(function (b, i) { return b + i.price * i.qty; }, 0); }, 0);
    var itemsPer = itemsRev / vs.length;
    var feeNew = S.feeNew, feeRe = S.feeRe;
    var baseRev = newN * feeNew + reN * feeRe + itemsRev;

    // ساعات العيادة من بياناتها: عدد الزيارات في كل ساعة
    var perHour = {};
    vs.forEach(function (v) { var h = (v.time || '').slice(0, 2); if (h) perHour[h] = (perHour[h] || 0) + 1; });
    var hours = Object.keys(perHour).sort();
    if (!hours.length) hours = ['18'];

    var t0 = performance.now();
    var space = 0, best = null;
    var losses = [0, 0.1, 0.2];
    function revAt(f, r, h, loss) {
      var keep = 1 - loss, ex = perHour[h] || 0;
      return (newN * keep) * (feeNew + f) + (reN * keep) * (feeRe + r) + itemsPer * (vs.length * keep + ex) + ex * (feeNew + f);
    }
    // القرار = أكبر زيادة سعر تفضل مكسبة في أسوأ سيناريو (خسارة 20٪ من المرضى)
    // قاعدة ظاهرة على الشاشة: مفيش زيادة أكتر من 25٪ على السعر مرة واحدة
    var capF = Math.floor((feeNew * 0.25) / 5) * 5;
    var capR = Math.floor((feeRe * 0.25) / 5) * 5;
    for (var f = 0; f <= capF; f += 5) {
      for (var r = 0; r <= capR; r += 5) {
        for (var hi = 0; hi < hours.length; hi++) {
          space++;
          var h = hours[hi];
          var worst = revAt(f, r, h, 0.2);
          var safe = worst >= baseRev;
          if (!safe) continue;
          var score = (f + r) * 1000000 + worst;
          if (!best || score > best.score) best = { f: f, r: r, hour: h, worst: worst, score: score };
        }
      }
    }
    if (!best) best = { f: 0, r: 0, hour: hours[0], worst: baseRev, score: 0 };
    var ms = performance.now() - t0;

    // مقارنة بـ10,000 خطة عشوائية على نفس القيود
    var beat = 0, N = 10000;
    for (var i = 0; i < N; i++) {
      var rf = Math.round(Math.random() * 12) * 5, rr = Math.round(Math.random() * 8) * 5;
      var rh = hours[Math.floor(Math.random() * hours.length)];
      var rl = losses[Math.floor(Math.random() * losses.length)];
      var rkeep = 1 - rl, rex = perHour[rh] || 0;
      var rrev = (newN * rkeep) * (feeNew + rf) + (reN * rkeep) * (feeRe + rr) + itemsPer * (vs.length * rkeep + rex) + rex * (feeNew + rf);
      if (rrev <= best.worst) beat++;
    }
    var beatPct = Math.round((beat / N) * 1000) / 10;

    // السيناريوهات على القرار المختار (بافتراض عدد مرضى ثابت / -10٪ / -20٪)
    var scen = [0, 0.1, 0.2].map(function (loss) {
      var keep = 1 - loss, ex = perHour[best.hour] || 0;
      var rev = (newN * keep) * (feeNew + best.f) + (reN * keep) * (feeRe + best.r) + itemsPer * (vs.length * keep + ex) + ex * (feeNew + best.f);
      return { loss: loss, rev: rev, diff: rev - baseRev };
    });
    var gain = scen[0].rev - baseRev;

    return {
      baseRev: baseRev, newN: newN, reN: reN, itemsRev: itemsRev, itemsPer: itemsPer, visits: vs.length,
      best: best, space: space, ms: ms, capF: capF, capR: capR, beatPct: beatPct, scen: scen, gain: gain,
      feeNew: feeNew, feeRe: feeRe, hour: best.hour, perHour: perHour[best.hour] || 0, fromISO: fromISO, todayISO: todayISO
    };
  }

  window.QClinicDecision = clinicDecision;

  function viewDecideClinic() {
    var d = clinicDecision();
    if (!d) {
      return pageHead('القرار الأمثل — العيادة', 'بيتولد من زيارات آخر 30 يوم', '') +
        '<div class="panel"><div style="padding:26px;text-align:center"><div class="empty" style="padding:0"><h3>محتاج 3 زيارات مخلّصة على الأقل</h3>' +
        '<p>القرار بيتحسب من زياراتك الحقيقية — مفيش أرقام تقديرية.</p></div>' +
        '<button class="btn" style="margin-top:16px" data-go="clinic">سجّل زيارة</button></div></div>';
    }
    var scenRows = d.scen.map(function (s) {
      var lbl = s.loss === 0 ? 'لو عدد المرضى زي ما هو' : 'لو خسرت ' + Math.round(s.loss * 100) + '٪ من المرضى';
      return '<tr><td>' + esc(lbl) + '</td><td class="num">' + money(s.rev) + '</td>' +
        '<td class="num" style="color:' + (s.diff >= 0 ? 'var(--green)' : 'var(--red)') + '">' + (s.diff >= 0 ? '+' : '') + money(s.diff) + '</td></tr>';
    }).join('');
    var beatTxt = d.beatPct >= 100 ? 'غلب كل العشوائي' : 'غلب ' + d.beatPct + '٪ من العشوائي';

    return pageHead('القرار الأمثل — العيادة', 'محسوب من ' + fmt(d.visits) + ' زيارة مخلّصة في آخر 30 يوم (من ' + d.fromISO + ' لـ ' + d.todayISO + ')', '') +
      '<div class="panel"><div class="panel-head"><h2>القرار</h2><div class="spacer"></div><span class="chip purple">محسوب من بياناتك</span></div>' +
      '<div style="padding:16px">' +
      '<div style="background:var(--surface-2);border:1px solid rgba(191,90,242,.45);border-radius:12px;padding:16px">' +
      '<div style="font-size:19px;line-height:1.8">' +
      (d.best.f > 0 ? 'زوّد سعر الكشف <b>' + fmt(d.best.f) + ' ج</b>' : 'خلّي سعر الكشف زي ما هو') +
      (d.best.r > 0 ? ' والإعادة <b>' + fmt(d.best.r) + ' ج</b>' : '') +
      (d.best.hour ? '، وافتح ساعة إضافية في <b>' + esc(d.best.hour) + ':00</b>' : '') +
      ' — <b style="color:var(--gold)">' + (d.gain >= 0 ? 'هتكسبك ' : 'هتخسرك ') + money(Math.abs(d.gain)) + ' في الشهر</b>، وتفضل مكسب حتى لو خسرت 20٪ من المرضى.</div>' +
      '<div style="color:var(--muted);font-size:12.5px;margin-top:6px">قاعدة محسوبة: مفيش زيادة أكتر من 25٪ على السعر مرة واحدة (أقصى زيادة مسموحة النهارده: ' + fmt(d.capF) + ' ج كشف · ' + fmt(d.capR) + ' ج إعادة) — عشان ماتخسرش مرضى.</div>' +
      '<div style="color:var(--muted);font-size:12.5px;margin-top:8px;line-height:1.8">السبب: عندك ' + fmt(d.newN) + ' كشف و' + fmt(d.reN) + ' إعادة في 30 يوم، ومتوسط أدوية على الزيارة ' + money(d.itemsPer) + '. الحساب على عدد مرضاك الفعلي، وبيقل لو خسرت مرضى من زيادة السعر (الجدول تحت).</div>' +
      '</div>' +
      '<div class="kpis" style="margin-top:14px;grid-template-columns:repeat(4,1fr)">' +
      kpi('إيراد آخر 30 يوم', money(d.baseRev), fmt(d.visits) + ' زيارة مخلّصة', '', 'blue') +
      kpi('بعد القرار', money(d.scen[0].rev), 'لو المرضى زي ما هم', '', 'green') +
      kpi('الزيادة', (d.gain >= 0 ? '+' : '') + money(d.gain), 'على نفس عدد المرضى', '', d.gain >= 0 ? 'gold' : 'red') +
      kpi('الساعة الأعلى', d.hour + ':00', fmt(d.perHour) + ' زيارة فيها', '', 'purple') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.2fr 1fr;gap:14px;margin-top:14px">' +
      '<div class="panel"><div class="panel-head"><h2>لو خسرت مرضى من زيادة السعر</h2><div class="spacer"></div><span class="chip">3 سيناريوهات</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>السيناريو</th><th>إيراد الشهر</th><th>الفرق</th></tr></thead><tbody>' + scenRows + '</tbody></table></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>حساب القرار</h2><div class="spacer"></div><span class="chip">قياس فعلي</span></div>' +
      '<div class="telemetry" style="max-width:none;border:none">' +
      '<div class="row"><span>فضاء القرار</span><b class="mono" dir="ltr">' + fmt(d.space) + '</b></div>' +
      '<div class="row"><span>الحل الأمثل محسوب في</span><b class="mono" dir="ltr">' + (Math.round(d.ms * 100) / 100) + ' ثانية</b></div>' +
      '<div class="row"><span>المقارنة العشوائية</span><b>' + esc(beatTxt) + ' (' + fmt(10000) + ' خطة عشوائية)</b></div>' +
      '<div class="row"><span>سعر الكشف الحالي</span><b>' + money(d.feeNew) + '</b></div>' +
      '<div class="row"><span>سعر الإعادة الحالي</span><b>' + money(d.feeRe) + '</b></div>' +
      '<div class="row"><span>حارس الفلوس</span><b>' + (function(){ try { var s2 = window.QGuard.summary(); return s2.risk ? (fmt(s2.risk) + ' خطر مفتوح — أولهم: ' + s2.rows.filter(function(r){return r.state==='risk';})[0].name) : 'مفيش خطر على الكاش'; } catch(e){ return '—'; } })() + '</b></div>' +
      '</div>' +
      '<div style="padding:0 14px 14px"><button class="btn primary" data-go="clinic-setup">طبّق من إعدادات العيادة</button></div></div>' +
      '</div></div></div>';
  }

  function viewDecide() {
    if (isClinic()) return viewDecideClinic();
    var lp = lastPlan();
    if (!lp || !lp.plan || !lp.plan.length) {
      return pageHead('القرار', 'قرار واحد محسوب مع السبب والأثر', '') +
        '<div class="panel"><div style="padding:26px 20px;text-align:center"><div class="empty" style="padding:0"><h3>القرار بيتولد من خطة الشهر</h3><p>ارفع ملف الشهر الأول، وبعدها القرار والبدائل والأثر بيظهروا هنا.</p></div>' +
        '<button class="btn" style="margin-top:16px" data-go="plan">روح لخطة الشهر</button></div></div>';
    }
    var sorted = lp.plan.slice().sort(function (a, b) { return b.margin - a.margin; });
    var top = sorted[0], alt = sorted[1];
    var ratio = top.cost > 0 ? Math.round((top.margin / top.cost) * 1000) / 10 : 0;
    var when = new Date(lp.ts).toLocaleString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    var beatTxt = lp.beat >= 100 ? 'غلب كل العشوائي' : 'غلب ' + lp.beat + '% من العشوائي';
    return pageHead('القرار', 'قرار واحد محسوب مع السبب والأثر', '') +
      '<div class="panel"><div class="panel-head"><h2>القرار</h2><div class="spacer"></div><span class="chip gold">محسوب ' + esc(when) + '</span></div>' +
      '<div style="padding:16px">' +
      '<div style="background:var(--surface-2);border:1px solid rgba(216,183,120,.35);border-radius:10px;padding:16px">' +
      '<div style="font-size:19px;line-height:1.7">اشتري <b>' + fmt(top.qty) + '</b> من <b>' + esc(top.name) + '</b> بتكلفة ' + money(top.cost) + ' — هتكسبك ' + money(top.margin) + '.</div>' +
      '<div style="color:var(--muted);font-size:12.5px;margin-top:8px;line-height:1.7">السبب: ' + esc(top.reason) + '</div>' +
      '</div>' +
      '<div class="kpis" style="margin-top:14px">' +
      '<div class="kpi"><span class="k-label">العائد على التكلفة</span><b class="k-val">' + ratio + '%</b><span class="k-sub">ربح ' + money(top.margin) + ' على تكلفة ' + money(top.cost) + '</span></div>' +
      '<div class="kpi"><span class="k-label">التغطية بعد الشراء</span><b class="k-val">' + Math.round(top.coverAfter) + ' يوم</b><span class="k-sub">كانت ' + Math.round(top.coverBefore) + ' يوم</span></div>' +
      '<div class="kpi"><span class="k-label">البديل</span><b class="k-val" style="font-size:15px">' + (alt ? esc(alt.name) : '—') + '</b><span class="k-sub">' + (alt ? fmt(alt.qty) + ' وحدة · ' + money(alt.margin) : 'مفيش بديل تاني تحت الميزانية') + '</span></div>' +
      '<div class="kpi"><span class="k-label">الأثر على الخطة</span><b class="k-val">' + money(lp.totalMargin) + '</b><span class="k-sub">ربح متوقع للخطة كلها بتكلفة ' + money(lp.totalCost) + '</span></div>' +
      '</div>' +
      '<div class="telemetry" style="max-width:none;margin-top:14px">' +
      '<div class="row"><span>فضاء القرار</span><b class="mono" dir="ltr">10^' + (Math.round(lp.spaceLog * 10) / 10) + '</b></div>' +
      '<div class="row"><span>الحل الأمثل محسوب في</span><b class="mono" dir="ltr">' + (Math.round(lp.ms * 100) / 100) + ' ثانية</b></div>' +
      '<div class="row"><span>المقارنة العشوائية</span><b>' + esc(beatTxt) + ' (' + fmt(lp.samples) + ' خطة عشوائية)</b></div>' +
      '<div class="row"><span>الميزانية</span><b>' + money(lp.budget) + ' · ' + fmt(lp.period) + ' يوم</b></div>' +
      '<div class="row"><span>حارس الفلوس</span><b>' + (function(){ try { if (!M.cashKnown) return 'محتاج رصيد الخزنة مسجل عشان يتحسب'; var fr = Math.max(0, M.cash - M.payables - lp.totalCost); return fr > 0 ? ('القرار بيسيب كاش حر ' + money(fr) + ' — مش هيجمّدك') : ('القرار هيجمّد الكاش — ناقص ' + money(Math.abs(fr))); } catch(e){ return '—'; } })() + '</b></div>' +
      '</div>' +
      '<div style="margin-top:14px"><button class="btn" data-go="plan">عدّل الخطة</button></div>' +
      '</div></div>';
  }
  /* لوحة توحيد المصدر: بتورّي نتيجة الترحيل والنسخة الاحتياطية اللي اتاخدت قبله */
  function migrationCard() {
    var rep = null, ids = null, snap = null;
    try { rep = JSON.parse(localStorage.getItem('qarar2.migrated.singleSource.report') || 'null'); } catch (e) {}
    try { ids = JSON.parse(localStorage.getItem('qarar2.migrated.supIds.report') || 'null'); } catch (e) {}
    try { snap = localStorage.getItem('qarar2.snapshot.premigrate.v1'); } catch (e) {}
    var fxRep = null, fxRaw = null;
    try { fxRep = JSON.parse(localStorage.getItem('qarar2.fixdigits.report.v1') || 'null'); } catch (e) {}
    try { fxRaw = localStorage.getItem('qarar2.snapshot.fixdigits.v1'); } catch (e) {}
    if (!rep && !snap && !fxRep && !fxRaw) return '';
    var okTag = rep ? (rep.ok ? '<span class="tag ok">اتوحّد</span>' : '<span class="tag bad">فيه فرق</span>')
      : (fxRep ? '<span class="tag ok">اتصلّحت</span>' : '<span class="tag warn">لسه</span>');
    var cardTitle = rep ? 'توحيد المصدر' : 'ترحيلات البيانات';
    var when = rep && rep.at ? (window.QAr ? window.QAr.date(String(rep.at).slice(0, 10)) : String(rep.at).slice(0, 10)) : '—';
    return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>' + esc(cardTitle) + '</h2><div class="spacer"></div>' + okTag + '</div>' +
      '<div style="padding:14px"><div class="telemetry">' +
      (rep ? '<div class="row"><span>تاريخ الترحيل</span><b>' + esc(when) + '</b></div>' : '') +
      (rep ? '<div class="row"><span>أصناف قبل الترحيل</span><b class="mono">' + fmt(rep.itemsBefore) + '</b></div>' : '') +
      (rep ? '<div class="row"><span>أصناف بعد الترحيل</span><b class="mono">' + fmt(rep.itemsAfter) + '</b></div>' : '') +
      (rep ? '<div class="row"><span>موردين قبل الترحيل</span><b class="mono">' + fmt(rep.supBefore) + '</b></div>' : '') +
      (rep ? '<div class="row"><span>موردين بعد الترحيل</span><b class="mono">' + fmt(rep.supAfter) + '</b></div>' : '') +
      (rep ? '<div class="row"><span>أكواد موردين اتصلحت</span><b>' + fmt(rep.supIdsFixed || (ids && ids.fixed) || 0) + '</b></div>' : '') +
      '<div class="row"><span>نسخة ما قبل الترحيل</span><b>' + (snap ? fmt(Math.round(snap.length / 1024)) + ' كيلو بايت محفوظة' : 'مش موجودة') + '</b></div>' +
      fixDigitsRows() +
      '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      (snap ? '<button class="btn" onclick="window.__qSnapDownload&&window.__qSnapDownload()">نزّل نسخة ما قبل الترحيل (JSON)</button>' : '') +
      (localStorage.getItem('qarar2.snapshot.fixdigits.v1') ? '<button class="btn" onclick="window.__qDigitsSnapDownload&&window.__qDigitsSnapDownload()">نزّل نسخة ما قبل تصحيح الأرقام (JSON)</button>' : '') +
      '<button class="btn" onclick="window.__qarar2&&window.__qarar2.go(\'backup\')">النسخ الاحتياطي</button>' +
      '</div>' +
      '<div style="font-size:11.5px;color:var(--text-2);margin-top:8px;line-height:1.7">' +
      (rep ? 'الصنف والمورد بقى لهم مصدر واحد: الأصناف في المخزون والكاشير بيقرا منها، والموردين في دفتر الموردين. ' : '') +
      (fxRep ? 'تصحيح الأرقام مس أسماء الأصناف ووصفها بس — الأرقام المالية والمخزون والباركود ما اتلمسوش. ' : '') +
      'النسخ اللي فوق اتاخدت تلقائيًا قبل أي تعديل.</div>' +
      '</div></div>';
  }

  /* سطر تصحيح الأرقام في الأسماء: كام صنف اتغيّر وكام خانة — والنسخة اللي اتاخدت قبله */
  function fixDigitsRows() {
    var r = null, raw = null;
    try { r = JSON.parse(localStorage.getItem('qarar2.fixdigits.report.v1') || 'null'); } catch (e) {}
    try { raw = localStorage.getItem('qarar2.snapshot.fixdigits.v1'); } catch (e) {}
    if (!r && !raw) return '';
    return (r ? '<div class="row"><span>أرقام في الأسماء اتصلحت</span><b>' + fmt(r.itemsChanged) + ' صنف · ' + fmt(r.fieldsChanged) + ' خانة</b></div>' : '') +
      '<div class="row"><span>نسخة ما قبل تصحيح الأرقام</span><b>' + (raw ? fmt(Math.round(raw.length / 1024)) + ' كيلو بايت محفوظة' : 'مش موجودة') + '</b></div>';
  }

  window.__qDigitsSnapDownload = function () {
    try {
      var raw = localStorage.getItem('qarar2.snapshot.fixdigits.v1');
      if (!raw) return;
      var blob = new Blob([raw], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'qarar-predigits-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتنزلت نسخة ما قبل تصحيح الأرقام'); } catch (e) {}
    } catch (e) {}
  };

  window.__qSnapDownload = function () {
    try {
      var raw = localStorage.getItem('qarar2.snapshot.premigrate.v1');
      if (!raw) return;
      var blob = new Blob([raw], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'qarar-premigrate-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
      try { if (window.QUI && window.QUI.toast) window.QUI.toast('اتنزلت نسخة ما قبل الترحيل'); } catch (e) {}
    } catch (e) {}
  };

  function viewSettings(s) {
    return pageHead('الإعدادات', 'الحساب والبيانات والإصدار', '') +
      migrationCard() +
      (window.QTheme ? '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>شكل التطبيق</h2><div class="spacer"></div><span class="chip">احترافي نهاري — افتراضي</span></div><div style="padding:14px">' + window.QTheme.picker() + '<div style="font-size:11.5px;color:var(--text-2);margin-top:10px">الوضع النهاري السريع موجود كزرار في الهيدر. الاختيار بيتحفظ على الجهاز.</div></div></div>' : '') +
      '<div class="panel"><div class="panel-head"><h2>الحساب</h2></div><div style="padding:14px">' +
      '<div class="telemetry">' +
      '<div class="row"><span>الاسم</span><b>' + esc(s.name) + '</b></div>' +
      '<div class="row"><span>البريد</span><b class="mono" style="letter-spacing:0">' + esc(s.email) + '</b></div>' +
      '<div class="row"><span>كلمة السر</span><b>مشفّرة على جهازك</b></div>' +
      '<div class="row"><span>مكان التخزين</span><b>على الجهاز ده بس</b></div>' +
      '<div class="row"><span>مزامنة بين موبايلات</span><b style="color:var(--orange)">قريب — محتاج سيرفر</b></div>' +
      '<div class="row"><span>مزامنة حية مع جوجل شيت / OneDrive</span><b style="color:var(--orange)">قريب — محتاج سيرفر</b></div>' +
      '<div class="row"><span>APK</span><b style="color:var(--muted)">بيتثبت من المتصفح</b></div>' +
      '<div class="row"><span>فهم الكلام</span><b style="color:var(--muted)">بالاحصاء من بيانات محلك — مش موديل متدرب</b></div>' +
      '<div class="row"><span>المحل</span><b>' + esc((D.profile && D.profile.shop) || 'مش متسجل') + '</b></div>' +
      '<div class="row"><span>النشاط</span><b>' + esc((D.profile && D.profile.activity) || '—') + '</b></div>' +
      '<div class="row"><span>المدينة</span><b>' + esc((D.profile && D.profile.city) || '—') + '</b></div>' +
      '</div></div></div>' +
      '<div id="methHost" style="margin-top:14px">' + (window.QMethods ? window.QMethods.render() : '') + '</div>' +
      '<div id="guardHost" style="margin-top:14px">' + (window.QGuard ? window.QGuard.render() : '') + '</div>' +
      '<div id="vTypesHost" style="margin-top:14px">' + (window.QVerticals ? window.QVerticals.picker() : '') + '</div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>إعداد المحل</h2><div class="spacer"></div><span class="chip">خطوات</span></div><div style="padding:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn" id="btnSetup">شغّل معالج الإعداد من الأول</button>' +
      '<span style="font-size:11.5px;color:var(--dim)">بيفتح نفس خطوات أول دخول: المحل، الأصناف، الموردين، العملاء، المصاريف.</span></div></div>' +
      (window.QTestData ? (function () {
        var d = window.QTestData.details();
        if (!d.dataset && !d.tracked) {
          return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>البيانات التجريبية</h2><div class="spacer"></div><span class="tag ok">مفيش بيانات تجريبية</span></div>' +
            '<div style="padding:14px;font-size:12px;color:var(--text-2)">كل اللي في التطبيق بياناتك انت. لو عايز تجرب على بيانات وهمية فيه زرار «ولّد بيانات تجريبية» تحت، وهيتوسم باسم «بيانات تجريبية» وتقدر تمسحه في أي وقت.</div></div>';
        }
        return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>البيانات التجريبية</h2><div class="spacer"></div><span class="tag warn">موجودة</span></div>' +
          '<div style="padding:14px">' +
          '<div class="telemetry">' +
          (d.dataset ? '<div class="row"><span>داتاسِت التطبيق التجريبي</span><b>' + fmt(d.datasetRows) + ' سجل (أصناف، طلبات، عملاء، موردين، مشاريع)</b></div>' : '') +
          (d.tracked ? '<div class="row"><span>سجلات اتسجلت في وضع الاختبار</span><b>' + fmt(d.tracked) + ' سجل</b></div>' : '') +
          '<div class="row"><span>بياناتك انت</span><b style="color:var(--ok)">مش هتتلمس — المسح بيمسح التجريبي بس</b></div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
          '<button class="btn primary" id="btnPurgeDemo">امسح البيانات التجريبية</button>' +
          '<button class="btn" id="btnDemoAgain">ولّد بيانات تجريبية جديدة</button>' +
          '</div>' +
          '<div style="font-size:11.5px;color:var(--dim);margin-top:8px">المسح بيرجّع التطبيق فاضي (مش بيرجّع داتا وهمية تانية)، والشارة «بيانات تجريبية» في الهيدر بتختفي أول ما تمسح.</div>' +
          '</div></div>';
      })() : '') +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>📥 استيراد وتصدير إكسل (أوفلاين)</h2><div class="spacer"></div><span class="chip">بدون إنترنت</span></div>' +
      '<div style="padding:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<button class="btn primary" id="btnImport">استيراد من إكسل</button>' +
      '<button class="btn" id="btnExportXlsx">تصدير إكسل</button>' +
      '<button class="btn" id="btnPrint">اطبع / احفظ PDF</button>' +
      '<button class="btn" id="btnExport">تصدير JSON</button>' +
      '<span style="flex-basis:100%;font-size:11.5px;color:var(--dim)">الاستيراد بيقرا xlsx/xls/csv ويعرض أول 5 صفوف وتقرير أخطاء قبل الحفظ. التصدير بيعمل ملف باسم فيه تاريخ النهاردة. PDF بيطلع من نافذة الطباعة في المتصفح (احفظ كـPDF) — مفيش مكتبة PDF خارجية.</span>' +
      '</div></div>' +
      (SESS && (SESS.role === 'owner' || SESS.role === 'manager') && window.QIDs ? '<div id="ownerIdsHost">' + window.QIDs.ownerPanel() + '</div>' : '');
  }

  function viewClinic() { return window.QClinic ? window.QClinic.render() : '<div class="panel"><div style="padding:20px">العيادة مش محمّلة.</div></div>'; }

  function clinicTab(tab) { window.__cTab = tab; return viewClinic(); }


  /* ===== طبقة القراءة الواحدة: كل الأنواع من المخزن الموحّد ===== */
  function whMoney(n) { return '\u2066' + (Math.round(n || 0)).toLocaleString('en-US') + '\u2069 ج'; }
  function allPanel() {
    if (!window.QAll) return '';
    var t = window.QAll.totals();
    if (!t.count) return '';
    var ids = Object.keys(t.byType);
    var rows = ids.map(function (id) {
      var b = t.byType[id];
      return '<tr><td><b>' + esc(b.name) + '</b></td><td class="num">' + fmt(b.count) + '</td><td class="num">' + fmt(b.open) + '</td>' +
        '<td class="num">' + (b.late ? '<span class="tag bad">' + fmt(b.late) + '</span>' : fmt(0)) + '</td>' +
        '<td class="num">' + whMoney(b.due) + '</td></tr>';
    }).join('');
    var margin = (t.margin == null)
      ? '<div class="kpi-v">•••</div><div class="kpi-d">الهامش مخفي — صلاحية التكلفة مش مفتوحة</div>'
      : '<div class="kpi-v">' + whMoney(t.margin) + '</div><div class="kpi-d">بعد التكلفة المسجلة</div>';
    var ex = (window.QExpenses && window.QExpenses.allSummary) ? window.QExpenses.allSummary() : { due: 0, count: 0 };
    var al = (window.QAll.alerts ? window.QAll.alerts() : []);
    var alHtml = al.length ? ('<div style="padding:0 14px 12px"><div class="qm-note warn" style="margin-bottom:8px">' +
      fmt(al.length) + ' تنبيه محسوب من قواعد التعريف (متأخر بعد 7 أيام من الاستحقاق · ضمان قبل انتهائه بـ30 يوم)</div>' +
      al.slice(0, 6).map(function (a) {
        return '<div style="display:flex;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:12px">' +
          '<span class="tag ' + (a.kind === 'late' ? 'bad' : 'warn') + '">' + (a.kind === 'late' ? 'متأخرة' : 'ضمان') + '</span>' +
          '<span style="color:var(--text-2)">' + esc(a.text) + '</span></div>';
      }).join('') + '</div>') : '';
    return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>كل الأنواع — من المخزن الموحّد</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(ids.length) + ' نوع</span><span class="chip' + (t.late ? ' red' : '') + '">' + fmt(t.late) + ' متأخر</span></div>' +
      '<div class="kpis" style="grid-template-columns:repeat(6,1fr);padding:0 14px 10px">' +
      '<div class="kpi"><div class="kpi-t">إجمالي الشغل</div><div class="kpi-v">' + fmt(t.count) + '</div><div class="kpi-d">في كل الأنواع</div></div>' +
      '<div class="kpi"><div class="kpi-t">مفتوح</div><div class="kpi-v">' + fmt(t.open) + '</div><div class="kpi-d">لسه ماخلصش</div></div>' +
      '<div class="kpi"><div class="kpi-t">متأخر</div><div class="kpi-v">' + fmt(t.late) + '</div><div class="kpi-d">عدّى استحقاقه</div></div>' +
      '<div class="kpi"><div class="kpi-t">مستحق لي (على العملاء)</div><div class="kpi-v">' + whMoney(t.due) + '</div><div class="kpi-d">بعد التحصيل</div></div>' +
      '<div class="kpi"><div class="kpi-t">مستحق عليّ (مصاريف)</div><div class="kpi-v">' + whMoney(ex.due) + '</div><div class="kpi-d">' + fmt(ex.count) + ' بند لسه متدفعش</div></div>' +
      '<div class="kpi"><div class="kpi-t">الهامش</div>' + margin + '</div>' +
      ((t.depositsHeld > 0) ? '<div class="kpi"><div class="kpi-t">تأمينات محجوزة</div><div class="kpi-v">' + whMoney(t.depositsHeld) + '</div><div class="kpi-d">التزام على المحل — مش إيراد ولا داخل الهامش</div></div>' : '') + '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>النوع</th><th>الشغل</th><th>مفتوح</th><th>متأخر</th><th>مستحق</th></tr></thead><tbody>' +
      rows + '</tbody></table></div>' +
      alHtml +
      (t.costHidden ? '<div style="padding:10px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">' + fmt(t.costHidden) + ' شغلة تكلفتها مش ظاهرة لدورك، فمجموع الهامش مش محسوب بدقة.</div>' : '') +
      '</div>';
  }
  function viewHub() { return hubBase() + allPanel(); }

  function whReport() {
    if (!window.QAll) return '';
    var rows = window.QAll.taxByWhType();
    if (!rows.length) return '';
    var tr = rows.map(function (r) {
      return '<tr' + (r.separate ? ' style="background:rgba(216,183,120,.07)"' : '') + '><td><b>' + esc(r.whType) + '</b>' +
        (r.separate ? '<div style="font-size:10.5px;color:var(--text-3)">بند منفصل — مش من إيراد الشغل نفسه</div>' : '') + '</td><td class="num">' + fmt(r.count) + '</td><td class="num">' + whMoney(r.subtotal) + '</td>' +
        '<td class="num">' + whMoney(r.vat) + '</td><td class="num">' + whMoney(r.wh) + '</td><td class="num"><b>' + whMoney(r.net) + '</b></td></tr>';
    }).join('');
    var tot = rows.reduce(function (a, r) { a.subtotal += r.subtotal; a.vat += r.vat; a.wh += r.wh; a.net += r.net; return a; }, { subtotal: 0, vat: 0, wh: 0, net: 0 });
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>الضريبة وخصم المنبع حسب نوع العملية</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(rows.length) + ' نوع عملية</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>نوع العملية</th><th>عدد الشغلات</th><th>قبل الضريبة</th><th>الضريبة</th><th>خصم المنبع</th><th>الصافي</th></tr></thead><tbody>' +
      tr + '<tr><td><b>الإجمالي</b></td><td class="num">' + fmt(rows.reduce(function (a, r) { return a + r.count; }, 0)) + '</td><td class="num"><b>' + whMoney(tot.subtotal) + '</b></td>' +
      '<td class="num"><b>' + whMoney(tot.vat) + '</b></td><td class="num"><b>' + whMoney(tot.wh) + '</b></td><td class="num"><b>' + whMoney(tot.net) + '</b></td></tr>' +
      '</tbody></table></div>' +
      '<div style="padding:10px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">' +
      'كل سطر محسوب بمحرك الضريبة نفسه اللي بيحسب في شاشة النوع، ونوع العملية جاي من تعريف النوع — مش من الشاشة.' +
      (rows.every(function (r) { return !r.vat && !r.wh; })
        ? ' <b style="color:var(--warning-text)">مفيش نسب ضريبة أو خصم منبع مضبوطة في الإعدادات، فالأرقام دي قبل الضريبة — اضبط النسب من شاشة المحرك.</b>'
        : '') + '</div></div>';
  }
  /* تقرير التأمينات: التزام، مش إيراد */
  function depositsPanel() {
    if (!window.QDeposit || !window.QDeposit.report) return '';
    var r = window.QDeposit.report();
    if (!r.movements.length && !r.opening) return '';
    var rows = r.current.map(function (c) {
      return '<tr><td><b>' + esc(c.client || '—') + '</b></td><td>' + esc(c.serial || '—') + '</td>' +
        '<td class="num">' + whMoney(c.balance) + '</td><td>' + esc(window.QAr ? window.QAr.date(c.since) : '') + '</td></tr>';
    }).join('');
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تأمينات العملاء (التزام — مش إيراد)</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(r.current.length) + ' محجوز حالي</span></div>' +
      '<div class="kpis" style="grid-template-columns:repeat(5,1fr);padding:0 14px 10px">' +
      '<div class="kpi"><div class="kpi-t">محجوز أول الفترة</div><div class="kpi-v">' + whMoney(r.opening) + '</div></div>' +
      '<div class="kpi"><div class="kpi-t">اتحجز</div><div class="kpi-v">' + whMoney(r.held) + '</div></div>' +
      '<div class="kpi"><div class="kpi-t">اترد</div><div class="kpi-v">' + whMoney(r.refunded) + '</div></div>' +
      '<div class="kpi"><div class="kpi-t">اتخصم تلف</div><div class="kpi-v">' + whMoney(r.damageDeducted + r.forfeited) + '</div></div>' +
      '<div class="kpi"><div class="kpi-t">محجوز آخر الفترة</div><div class="kpi-v">' + whMoney(r.closing) + '</div></div></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>العميل</th><th>المعدة</th><th>المبلغ المحجوز</th><th>من امتى</th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" style="padding:14px;color:var(--text-2)">مفيش تأمين محجوز دلوقتي.</td></tr>') + '</tbody></table></div>' +
      '<div style="padding:10px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">' +
      'الجزء المخصوم بس هو اللي بيتحسب إيراد تعويض، ولحظة التسوية. المحجوز مايدخلش الإيراد ولا الهامش، والحركات ماتتعدلش — الغلطة بتتصلح بحركة عكسية.</div></div>';
  }
  function viewAnalytics() { return analyticsBase() + whReport() + depositsPanel(); }

  TITLES.extras = 'الإضافات';
  var VIEWS = { extras: function () { return window.QExtras ? window.QExtras.render() : ''; }, subscription: function () { return window.QSub ? window.QSub.render() : ''; }, expenses: function () { return window.QExpenses ? window.QExpenses.render() : ''; }, growth: function () { return window.QGrowth ? window.QGrowth.render() : ''; }, cashier: function () { return window.QQuick ? window.QQuick.cashierView() : ''; }, dayclose: function () { return window.QQuick ? window.QQuick.dayCloseView() : ''; }, start: function () { return window.QQuick ? window.QQuick.startView() : ''; }, hub: viewHub, wear: function () { return window.QWear ? window.QWear.render('sell') : ''; }, 'wear-stock': function () { return window.QWear ? window.QWear.render('stock') : ''; }, 'wear-return': function () { return window.QWear ? window.QWear.render('return') : ''; }, 'wear-report': function () { return window.QWear ? window.QWear.render('report') : ''; }, ws: function () { return window.QWorkshop ? window.QWorkshop.render('reception') : ''; }, 'ws-board': function () { return window.QWorkshop ? window.QWorkshop.render('board') : ''; }, 'ws-parts': function () { return window.QWorkshop ? window.QWorkshop.render('parts') : ''; }, 'ws-report': function () { return window.QWorkshop ? window.QWorkshop.render('report') : ''; }, mb: function () { return window.QMobile ? window.QMobile.render('intake') : ''; }, 'mb-board': function () { return window.QMobile ? window.QMobile.render('board') : ''; }, 'mb-parts': function () { return window.QMobile ? window.QMobile.render('parts') : ''; }, 'mb-report': function () { return window.QMobile ? window.QMobile.render('report') : ''; }, ngr: function () { return window.QCarpentry ? window.QCarpentry.render('new') : ''; }, 'ngr-board': function () { return window.QCarpentry ? window.QCarpentry.render('board') : ''; }, 'ngr-mats': function () { return window.QCarpentry ? window.QCarpentry.render('mats') : ''; }, 'ngr-report': function () { return window.QCarpentry ? window.QCarpentry.render('report') : ''; }, dv: function () { return window.QDevices ? window.QDevices.render('intake') : ''; }, 'dv-board': function () { return window.QDevices ? window.QDevices.render('board') : ''; }, 'dv-parts': function () { return window.QDevices ? window.QDevices.render('parts') : ''; }, 'dv-report': function () { return window.QDevices ? window.QDevices.render('report') : ''; }, brain: function () { return window.QBrainMath ? window.QBrainMath.view() : ''; }, rest: function () { return window.QRest ? window.QRest.render('orders') : ''; }, 'rest-kitchen': function () { return window.QRest ? window.QRest.render('kitchen') : ''; }, 'rest-stock': function () { return window.QRest ? window.QRest.render('stock') : ''; }, 'rest-report': function () { return window.QRest ? window.QRest.render('report') : ''; }, pharm: function () { return window.QPharm ? window.QPharm.render('sell') : ''; }, 'pharm-stock': function () { return window.QPharm ? window.QPharm.render('stock') : ''; }, 'pharm-rx': function () { return window.QPharm ? window.QPharm.render('rx') : ''; }, 'pharm-report': function () { return window.QPharm ? window.QPharm.render('report') : ''; }, clinic: function () { window.__cTab = 'today'; return viewClinic(); }, 'clinic-book': function () { return clinicTab('book'); }, 'clinic-patients': function () { return clinicTab('patients'); }, 'clinic-history': function () { return clinicTab('history'); }, 'clinic-report': function () { return clinicTab('report'); }, 'clinic-setup': function () { return clinicTab('setup'); }, orders: viewOrders, stock: viewStock, customers: function () { return window.QOps ? window.QOps.viewCrm() : viewCustomers(); }, employees: function () { return window.QOps ? window.QOps.viewEmployees() : ''; }, payroll: function () { return window.QPay ? window.QPay.view() : ''; }, shortages: function () { return window.QBranch ? window.QBranch.viewShortages() : ''; }, branches: function () { return window.QBranch ? window.QBranch.viewBranches() : ''; }, work: function () { return window.QOps ? window.QOps.viewWork() : ''; }, suppliers: viewSuppliers, money: viewMoney, cashbox: function () { return window.QCashbox ? window.QCashbox.render() : ''; }, security: function () { return window.QSec ? window.QSec.render() : ''; }, backup: function () { return window.QBackup ? window.QBackup.render() : ''; }, periods: function () { return window.QPeriod ? window.QPeriod.render() : ''; }, tax: function () { return window.QTax ? window.QTax.render() : ''; }, mydata: function () { return window.QMyData ? window.QMyData.render() : ''; }, hadada: function () { return window.QHadada ? window.QHadada.render() : ''; }, mokawalat: function () { return window.QMokawalat ? window.QMokawalat.render() : ''; }, sebaka: function () { return window.QSebaka ? window.QSebaka.render() : ''; }, electric: function () { return window.QElectric ? window.QElectric.render() : ''; }, gtype: function () { return window.QGType ? window.QGType.render() : ''; }, purchasing: function () { return window.QPurchasing ? window.QPurchasing.render() : ''; }, projects: viewProjects, team: viewTeam, analytics: viewAnalytics, plan: viewPlan, nlu: viewNlu, tasks: viewTasks, decide: viewDecide };

  /* بوابة الميزات: الشاشة بتتقفل لو الخطة الحالية مفيهاش الميزة */
  var GATE = { growth: 'خطط النمو الشهرية', security: 'صلاحيات الموظفين والأدوار', branches: 'أكتر من فرع' };

  function lockPanel(title, feat, planName) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1>' +
      '<div class="desc">الميزة دي مش داخلة في خطتك الحالية.</div></div></div>' +
      '<div class="panel" style="padding:30px 20px;text-align:center">' +
      '<svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#B45309" stroke-width="1.8" stroke-linecap="round" style="margin-bottom:6px">' +
      '<rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.4" fill="#B45309" stroke="none"/></svg>' +
      '<div style="font-size:16.5px;font-weight:800;margin:4px 0 6px">«' + esc(feat) + '» في الخطة ' + esc(planName || 'الاحترافية') + '</div>' +
      '<div style="font-size:13px;color:var(--text-2);max-width:430px;margin:0 auto 16px;line-height:1.9">خطتك الحالية مفيهاش الميزة دي. الترقية بتفتحها على طول، وكل بياناتك بتفضل زي ما هي — مفيش أي حاجة بتتمسح.</div>' +
      '<button class="btn primary" onclick="window.QShell.go(\'subscription\')">شوف الباقات</button></div>';
  }

  function gated(route) {
    var feat = GATE[route];
    if (!feat || !window.QSub || !window.QSub.has) return '';
    if (window.QSub.has(feat)) return '';
    var planName = (route === 'branches') ? 'الفرع' : 'الاحترافية';
    return lockPanel(TITLES[route] || '', feat, planName);
  }

  function go(route) {
    /* مسار مركّب للنوع: gtype:<id> — الشاشة العامة بتقرا النوع من هنا */
    if (route.indexOf('gtype:') === 0) { window.__gtype = route.slice(6); route = 'gtype'; }
    if (route.indexOf('expenses:') === 0) { window.__expType = route.slice(9); route = 'expenses'; }
    if (!VIEWS[route] && route !== 'settings') route = 'hub';
    try { if (window.QUI && window.QUI.closeAll) window.QUI.closeAll(); } catch (eQ) {}
    state.route = route;
    renderNav();
    syncDemoChip();
    try { if (window.QSub) window.QSub.chip(); } catch (e) {}
    try { var vw = $('view'); if (vw) { var sc2 = secOf(route); if (sc2) vw.setAttribute('data-sec', sc2); else vw.removeAttribute('data-sec'); } } catch (e) {}
    $('crumb').innerHTML = '<span>قرار</span> / <b>' + esc(TITLES[route] || 'نظرة عامة') + '</b>';
    if (route === 'settings' && window.QSec && !window.QSec.can('settings')) {
      $('view').innerHTML = '<div class="page-head"><div><h1>الإعدادات</h1><div class="desc">محتاجة صلاحية «الإعدادات والنسخ الاحتياطي».</div></div></div>' +
        '<div class="panel"><div style="padding:22px;font-size:13px;color:var(--text-2)">الدور الحالي مش مسموح له يفتح الإعدادات. المالك يقدر يفتحها من شاشة «الأمان والصلاحيات».</div></div>';
      window.scrollTo(0, 0);
      return;
    }
    var lockedHtml = gated(route);
    if (lockedHtml) { $('view').innerHTML = lockedHtml; animateCounts($('view')); window.scrollTo(0, 0); return; }
    $('view').innerHTML = route === 'settings' ? viewSettings(window.QAuth.session()) : VIEWS[route]();
    try { if (window.QDataGuard) window.QDataGuard.afterRender(); } catch (e) {}
    setTimeout(function () { var b = document.getElementById('stOpen'); if (b) b.onclick = function () { window.QQuick.wizard(1); }; }, 80);
    if (window.QQuick && window.QStore && !window.QStore.kv('wizard.done')) {
      setTimeout(function () {
        try { window.QQuick.wizard(1); window.QStore.setKv('wizard.done', '1'); } catch (e) {}
      }, 500);
    }
    if (route === 'hub' && window.QBrain) { $('view').insertAdjacentHTML('beforeend', window.QBrain.panel()); window.QBrain.bind(); }
    if (route === 'subscription' && window.QSub) window.QSub.bind();
    if (route === 'extras' && window.QExtras) window.QExtras.bind();
    if (route === 'settings' && window.QTheme) window.QTheme.bind();
    if (route === 'settings' && window.QCmd) { $('view').insertAdjacentHTML('beforeend', window.QCmd.logPanel()); }
    animateCounts($('view'));
    fitNumbers($('view'));
    if (route === 'plan' && window.QPlan) window.QPlan.bind();
    if (route === 'nlu' && window.QNLU) window.QNLU.bind();
    if (route === 'tasks' && window.QIDs) window.QIDs.bindTasks(SESS);
    if ((route === 'clinic' || route.indexOf('clinic-') === 0) && window.QClinic) window.QClinic.bind();
    if ((route === 'employees' || route === 'customers' || route === 'work') && window.QOps) window.QOps.bind(route);
    if (route === 'cashbox' && window.QCashbox) window.QCashbox.bind();
    if (route === 'purchasing' && window.QPurchasing) window.QPurchasing.bind();
    if (route === 'security' && window.QSec) window.QSec.bind();
    if (route === 'backup' && window.QBackup) window.QBackup.bind();
    if (route === 'periods' && window.QPeriod) window.QPeriod.bind();
    if (route === 'tax' && window.QTax) window.QTax.bind();
    if (route === 'mydata' && window.QMyData) window.QMyData.bind();
    if (route === 'hadada' && window.QHadada) window.QHadada.bind();
    if (route === 'mokawalat' && window.QMokawalat) window.QMokawalat.bind();
    if (route === 'sebaka' && window.QSebaka) window.QSebaka.bind();
    if (route === 'electric' && window.QElectric) window.QElectric.bind();
    if (route.indexOf('gtype') === 0 && window.QGType) window.QGType.bind();
    if (route === 'payroll' && window.QPay) window.QPay.bind();
    if (route.indexOf('pharm') === 0 && window.QPharm) window.QPharm.bind();
    if (route.indexOf('rest') === 0 && window.QRest) window.QRest.bind();
    if (route.indexOf('wear') === 0 && window.QWear) window.QWear.bind();
    if (route.indexOf('ws') === 0 && window.QWorkshop) window.QWorkshop.bind();
    if (route.indexOf('mb') === 0 && window.QMobile) window.QMobile.bind();
    if (route.indexOf('dv') === 0 && window.QDevices) window.QDevices.bind();
    if (route.indexOf('ngr') === 0 && window.QCarpentry) window.QCarpentry.bind();
    if (route === 'brain' && window.QBrainMath) window.QBrainMath.bind();
    window.__lastRoute = route;
    if (window.QBranch) window.QBranch.renderSwitch();
    if (route === 'branches' && window.QBranch) window.QBranch.bindBranches();
    if (route === 'shortages' && window.QBranch) window.QBranch.bindShortages();
    if (route === 'settings') {
      if (window.QIDs && $('ownerIdsHost')) window.QIDs.bindOwner();
      if (window.QVerticals) window.QVerticals.bindPicker();
      if (window.QMethods) window.QMethods.bind();
      var ex = $('btnExport');
      if (ex) ex.onclick = function () {
        if (window.QSec && !window.QSec.can('export')) { alert('التصدير محتاج صلاحية «تصدير وطباعة» — كلّم المالك.'); return; }
        var blob = new Blob([JSON.stringify(D, null, 2)], { type: 'application/json' });
        var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'qarar-data.json'; a.click();
      };
      var pg = $('btnPurgeDemo');
      if (pg) pg.onclick = function () {
        var d = window.QTestData.details();
        var msg = 'هيتمسح: ' + (d.dataset ? 'الداتاسِت التجريبي (' + fmt(d.datasetRows) + ' سجل)' : '') +
          (d.dataset && d.tracked ? ' + ' : '') + (d.tracked ? fmt(d.tracked) + ' سجل من وضع الاختبار' : '') +
          '. بياناتك انت مش هتتلمس. تحب نكمل؟';
        if (!confirm(msg)) return;
        var r = window.QTestData.purge();
        D = window.QD.load(); M = window.QD.metrics(D);
        syncDemoChip();
        go('settings');
        setTimeout(function () { alert('اتمسح: ' + (r.dataset ? 'الداتاسِت التجريبي · ' : '') + fmt(r.rows) + ' سجل من السجلات التجريبية. باقي بياناتك زي ما هي.'); }, 120);
      };
      var dg = $('btnDemoAgain');
      if (dg) dg.onclick = function () { if (window.QTestData) window.QTestData.begin(); D = window.QD.reset(); M = window.QD.metrics(D); syncDemoChip(); go('hub'); };
      var rs = $('btnReset');
      if (rs) rs.onclick = function () { D = window.QD.reset(); M = window.QD.metrics(D); go('hub'); };
      var st = $('btnSetup');
      if (st) st.onclick = function () { if (window.QSetup) window.QSetup.open(SESS); };
      var bi = $('btnImport'), bx = $('btnExportXlsx'), bp = $('btnPrint');
      if (bi) bi.onclick = function () { if (window.QIO) window.QIO.open('items'); };
      if (bx) bx.onclick = function () { if (window.QIO) window.QIO.exportAll(); };
      if (bp) bp.onclick = function () { if (window.QIO) window.QIO.print(); };
    }
    window.scrollTo(0, 0);
  }
  window.__closeDay = function () {
    var t0 = new Date(); t0.setHours(0, 0, 0, 0);
    var key = t0.getFullYear() + '-' + String(t0.getMonth() + 1).padStart(2, '0') + '-' + String(t0.getDate()).padStart(2, '0');
    var todays = D.orders.filter(function (o) { return o.date === key; });
    var rec = {
      date: key,
      sales: Math.round(todays.reduce(function (a, o) { return a + o.total; }, 0)),
      collected: Math.round(todays.filter(function (o) { return o.status === 'مدفوع'; }).reduce(function (a, o) { return a + o.total; }, 0)),
      cogs: Math.round(todays.reduce(function (a, o) { return a + (o.cost || 0); }, 0)),
      estExp: Math.round(((M.expenses || 0) / 30) * 100) / 100,
      orders: todays.length
    };
    rec.net = Math.round(rec.collected - rec.cogs - rec.estExp);
    var closes = [];
    try { closes = (window.QStore && window.QStore.kv('closes')) || []; } catch (e) {}
    if (!Array.isArray(closes)) closes = [];
    closes = closes.filter(function (c) { return c.date !== key; });
    closes.push(rec);
    try { window.QStore.setKv('closes', closes); } catch (e) {}
    go('money');
    return rec;
  };

  window.__qNewItem = newItemModal;
  window.__qStocktake = stocktakeModal;
  window.__qNewMove = newMoveModal;
  window.__qNewSupplier = newSupplierModal;
  window.__qNewProject = newProjectModal;

  window.__qarar2 = { go: go };
  window.QShellRefresh = function () { try { D = window.QD.load(); M = window.QD.metrics(D); renderNav(); } catch (e) {} };

  /* ===== منيو الموبايل: فتح/قفل واضح، وزر الرجوع يقفله الأول ===== */
  function sideOpen() {
    var sb = document.getElementById('sidebar');
    if (!sb) return;
    sb.classList.add('open');
    document.body.classList.add('side-open');
    try { history.pushState({ side: 1 }, ''); } catch (e) {}
  }
  function sideClose(fromPop) {
    var sb = document.getElementById('sidebar');
    if (!sb) return;
    var was = sb.classList.contains('open');
    sb.classList.remove('open');
    document.body.classList.remove('side-open');
    if (was && !fromPop) { try { if (history.state && history.state.side) history.back(); } catch (e) {} }
  }
  function sideToggle() {
    var sb = document.getElementById('sidebar');
    if (!sb) return;
    if (sb.classList.contains('open')) sideClose(false); else sideOpen();
  }
  window.__sideOpen = sideOpen;
  window.__sideClose = sideClose;
  window.addEventListener('popstate', function () { sideClose(true); });

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-go]');
    if (t) { go(t.getAttribute('data-go')); sideClose(false); return; }
    if (e.target.closest('#btnBrief')) { if (window.QBrief) window.QBrief.show(); return; }
    if (e.target.closest('#btnMenu')) { sideToggle(); return; }
    if (e.target.closest('#sideClose')) { sideClose(false); return; }
    if (e.target.closest('#sideBackdrop')) { sideClose(false); return; }
    if (e.target.closest('#btnOut')) { window.QAuth.clear(); if (window.QIDs) window.QIDs.clear(); window.QAuth.showAuth(); }
  });
  /* Escape كمان */
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { try { sideClose(false); } catch (e2) {} }
  });

  /* ===== البحث الشامل: بالعميل والموبايل والصنف — من طبقة القراءة ===== */
  function showSearch(q, jobs, items) {
    var old = document.getElementById('qsearch');
    if (old) old.remove();
    var box = document.createElement('div');
    box.id = 'qsearch';
    box.style.cssText = 'position:fixed;top:64px;right:290px;width:560px;max-height:70vh;overflow:auto;z-index:9000;' +
      'background:var(--panel,#111c33);border:1px solid var(--border);border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.45)';
    var rows = jobs.map(function (h) {
      var legacy = false;
      try { legacy = !!(window.QMigrate && window.QMigrate.hasLegacyPayload(h.typeId)); } catch (e) {}
      var route = h.customer ? 'customers' : (legacy ? h.typeId : ('gtype:' + h.typeId));
      return '<div class="qhit" data-go="' + esc(route) + '" style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--border);cursor:pointer">' +
        '<span class="tag">' + esc(h.typeName) + '</span>' +
        '<div style="flex:1"><b>' + esc(h.label) + '</b>' + (h.client ? ' — ' + esc(h.client) : '') +
        '<div style="font-size:11px;color:var(--text-3)">' + esc(h.stage || '') + '</div></div>' +
        '<span style="color:var(--text-2)">فتح ←</span></div>';
    }).join('');
    var itemRows = items.map(function (i) {
      return '<div class="qhit" data-go="stock" style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--border);cursor:pointer">' +
        '<span class="tag teal">صنف</span><div style="flex:1"><b>' + esc(i.name) + '</b><div style="font-size:11px;color:var(--text-3)">' +
        esc(i.cat || '') + '</div></div><span style="color:var(--text-2)">فتح ←</span></div>';
    }).join('');
    var none = (!jobs.length && !items.length)
      ? '<div style="padding:18px;font-size:12.5px;color:var(--text-2)">مفيش نتيجة لـ «' + esc(q) + '» في الشغل ولا الأصناف. البحث بيغطي اسم العميل والموبايل والحقول النوعية للأشغال المسموح لك تشوفها.</div>' : '';
    box.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:10px 14px">' +
      '<b style="font-size:12.5px">نتيجة البحث</b><span class="chip">' + fmt(jobs.length) + ' شغلة</span>' +
      '<span class="chip">' + fmt(items.length) + ' صنف</span><div style="flex:1"></div>' +
      '<button class="btn sm ghost" id="qClose">إغلاق</button></div>' + rows + itemRows + none;
    document.body.appendChild(box);
    box.querySelector('#qClose').onclick = function () { box.remove(); };
    box.querySelectorAll('.qhit').forEach(function (h) {
      h.onclick = function () { var r = h.getAttribute('data-go'); box.remove(); go(r); };
    });
  }

  window.QShell = {
    go: function (r) { go(r); },
    start: function (s) {
      SESS = s || SESS;
      /* الترحيلات بتشتغل مرة واحدة قبل ما نقرا البيانات: توحيد المصدر، إصلاح أكواد الموردين، تصحيح الأرقام في الأسماء */
      try { if (window.QMigrate1) { window.QMigrate1.run(); window.QMigrate1.repair(); } } catch (eM1) {}
      try { if (window.QFixDigits) window.QFixDigits.run(); } catch (eFD) {}
      D = window.QD.load(); M = window.QD.metrics(D);
      $('whoName').textContent = s.name || 'مستخدم';
      $('whoMail').textContent = s.email || '';
      $('avatar').textContent = (s.name || 'م').trim().charAt(0);
      var q = $('q');
      if (q && !q.dataset.bound) {
        q.dataset.bound = '1';
        q.addEventListener('keydown', function (ev) {
          if (ev.key !== 'Enter') return;
          var raw = q.value.trim();
          if (!raw) return;
          var v = raw.toLowerCase();
          var items = D.items.filter(function (i) { return String(i.name || '').toLowerCase().indexOf(v) > -1; }).slice(0, 5);
          var jobs = (window.QAll && window.QAll.search) ? window.QAll.search(raw) : [];
          showSearch(raw, jobs, items);
        });
      }
      go(allowed('hub') ? 'hub' : (allowed('tasks') ? 'tasks' : 'hub'));
      if (window.QSetup && (SESS.role === 'owner' || SESS.role === 'manager') && window.QSetup.needed(SESS)) { window.QSetup.open(SESS); return; }
      if (window.QBrief && window.QBrief.shouldShow() && (SESS.role === 'owner' || SESS.role === 'manager')) { window.QBrief.show(); window.QBrief.markShown(); }
      var rz;
      window.addEventListener('resize', function () {
        clearTimeout(rz);
        rz = setTimeout(function () { fitNumbers(document); }, 120);
      });
    }
  };
})();
