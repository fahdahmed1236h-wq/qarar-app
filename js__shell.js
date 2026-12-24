!(function () {
  var t,
    i,
    n = { role: "manager", kind: "user" },
    e = { route: "hub" },
    a = function (t) {
      return document.getElementById(t);
    };
  function s(t) {
    return (Math.round(t) || 0).toLocaleString("en-US");
  }
  function r(t) {
    var i = Math.round(t || 0);
    return "⁦" + (i < 0 ? "-" : "") + s(Math.abs(i)) + "⁩ ج";
  }
  function d(t) {
    return Math.round(100 * (t || 0)) + "٪";
  }
  function o(t) {
    return String(null == t ? "" : t).replace(/[&<>"]/g, function (t) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[t];
    });
  }
  /* QSales (واجهة Origin) فوق مصدر DIOS الموحد QD.salesRows — مش قارئ تخزين
     تاني يعدّ المرايا مرتين. index: مبيعات 30 يوم بالكود/الاسم؛ items:
     معدل ومهلة وصلاحية محسوبين، والمجهول null مش صفر «تمام». */
  function qSalesNorm(v) {
    return String(v == null ? '' : v).toLowerCase()
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ').trim();
  }
  function qSalesIndex(D) {
    var bySku = {}, byName = {}, rows = [];
    try { rows = (window.QD && window.QD.salesRows) ? (window.QD.salesRows(D || {}) || []) : []; } catch (e) { rows = []; }
    var start = new Date(); start.setDate(start.getDate() - 29);
    var startIso = start.getFullYear() + '-' + ('0' + (start.getMonth() + 1)).slice(-2) + '-' + ('0' + start.getDate()).slice(-2);
    var used = 0;
    rows.forEach(function (r) {
      if (!r || String(r.date || '') < startIso) return;
      used++;
      (r.lines || []).forEach(function (l) {
        var q = Number(l && l.qty);
        if (!isFinite(q) || q === 0) return; /* المرتجع بسالب بينقص، زي salesRows */
        var sku = l.itemId || l.sku || l.id || '';
        var nm = qSalesNorm(l.label || l.name || l.item || '');
        if (sku) bySku[String(sku)] = (bySku[String(sku)] || 0) + q;
        else if (nm) byName[nm] = (byName[nm] || 0) + q;
      });
    });
    return { bySku: bySku, byName: byName, days: 30, diag: ['QD.salesRows: ' + used + ' سطر في 30 يوم'] };
  }
  window.QSales = {
    index: function (D) { return qSalesIndex(D || {}); },
    norm: qSalesNorm,
    items: function (D) {
      D = D || {};
      try { if (window.QD && window.QD.metrics) window.QD.metrics(D); } catch (e) {}
      var idx = qSalesIndex(D);
      return (D.items || []).map(function (it) {
        var x = {}, k;
        for (k in it) if (Object.prototype.hasOwnProperty.call(it, k)) x[k] = it[k];
        var sku = String(it.sku || it.id || '');
        x.sold30 = (idx.bySku[sku] || 0) + (idx.byName[qSalesNorm(it.name)] || 0);
        var rate = it.dailyCalc != null && isFinite(Number(it.dailyCalc)) ? Number(it.dailyCalc)
          : (typeof it.daily === 'number' && isFinite(it.daily) && it.daily > 0 ? it.daily : null);
        x.daily = rate; x.rateKnown = rate !== null && rate > 0;
        var lead = it.leadCalc != null && isFinite(Number(it.leadCalc)) && Number(it.leadCalc) > 0 ? Number(it.leadCalc)
          : (typeof it.lead === 'number' && isFinite(it.lead) && it.lead > 0 ? Number(it.lead) : null);
        x.lead = lead; x.leadKnown = lead !== null; x.leadSrc = it.leadSource || '';
        x.stock = Number(it.stock) || 0;
        x.days = x.rateKnown ? Math.round((x.stock / rate) * 10) / 10 : null;
        x.expiryDays = it.expiryDaysCalc != null && isFinite(Number(it.expiryDaysCalc)) ? Number(it.expiryDaysCalc)
          : it.expiryDays != null && isFinite(Number(it.expiryDays)) ? Number(it.expiryDays)
          : typeof it.expiry === 'number' && isFinite(it.expiry) ? it.expiry : null;
        return x;
      });
    }
  };
  /* حذف مورد (Origin): يتشال من دفتر الموردين وبيانات المحل، والأصناف
     المرتبطة بتفضل باسمه لحد ما تتربط من جديد — مفيش بيانات بتتوه. */
  window.__qSupDel = function (btn) {
    var nm = btn && btn.getAttribute ? String(btn.getAttribute('data-sup-del') || '').trim() : '';
    if (!nm) return;
    var ok = true;
    try { if (window.confirm) ok = window.confirm('تحذف المورد «' + nm + '»؟ الأصناف المرتبطة بيه هتفضل باسمه، وتربطها من جديد من نموذج الصنف.'); } catch (e) {}
    if (!ok) return;
    try {
      var p = window.QPurchasing && window.QPurchasing.load ? window.QPurchasing.load() : null;
      if (p && p.suppliers) {
        p.suppliers = p.suppliers.filter(function (x) { return String(x.name || '').trim() !== nm; });
        if (window.QPurchasing.save) window.QPurchasing.save(p);
      }
    } catch (e2) {}
    try {
      var d = window.QD.load();
      if (d && d.suppliers) {
        d.suppliers = d.suppliers.filter(function (x) { return String(x.name || '').trim() !== nm; });
        window.QD.save(d);
      }
    } catch (e3) {}
    try { window.QShell.go('suppliers'); } catch (e4) {}
  };
  var c = {
    hub: "M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z",
    orders: "M4 6h16M4 12h16M4 18h10",
    stock: "M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8",
    customers:
      "M16 20v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 7a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM21 20v-1a4 4 0 0 0-3-3.9",
    suppliers:
      "M3 7h11v8H3zM14 10h4l3 3v2h-7zM7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    money: "M12 3v18M8 7h6a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h7",
    projects: "M4 5h6l2 3h8v11H4z",
    team: "M12 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM5 20a7 7 0 0 1 14 0",
    analytics: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    plan: "M5 4h14v16H5zM8 9h8M8 13h8M8 17h5",
    decide:
      "M12 3l2.6 6.4 6.4.5-4.9 4.2 1.5 6.4L12 17l-5.6 3.5L7.9 14 3 9.9l6.4-.5z",
    chat: "M21 12a8 8 0 0 1-8 8H8l-4 3v-5.5A8 8 0 0 1 12 4a8 8 0 0 1 9 8zM8 11h8M8 15h5",
    clinic: "M12 7v10M7 12h10M4 5h16v14H4z",
    settings:
      "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a7.9 7.9 0 0 0 0-6l2-1.2-2-3.5-2 1.2a8 8 0 0 0-5.2-3L12 0 8 0l-.2 2.5a8 8 0 0 0-5.2 3l-2-1.2-2 3.5L.6 9a7.9 7.9 0 0 0 0 6l-2 1.2 2 3.5 2-1.2a8 8 0 0 0 5.2 3L8 24h4l.2-2.5a8 8 0 0 0 5.2-3l2 1.2 2-3.5z",
  };
  function l(t, i) {
    return (
      '<svg class="' +
      (i || "ic") +
      '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="' +
      (c[t] || c.hub) +
      '"/></svg>'
    );
  }
  var p = [
    {
      g: "البيع والعملاء",
      items: [
        { id: "hub", t: "نظرة عامة", ic: "hub" },
        { id: "orders", t: "الطلبات", ic: "orders" },
        { id: "customers", t: "العملاء", ic: "customers" },
        { id: "shortages", t: "نواقص السوق", ic: "stock" },
      ],
    },
    {
      g: "المخزون والمشتريات",
      items: [
        { id: "stock", t: "المخزون", ic: "stock" },
        { id: "suppliers", t: "الموردين", ic: "suppliers" },
        { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
      ],
    },
    {
      g: "الفلوس",
      items: [
        { id: "money", t: "الفلوس", ic: "money" },
        { id: "cashbox", t: "الخزنة", ic: "money" },
        { id: "tax", t: "تقرير الضريبة", ic: "analytics" },
      ],
    },
    {
      g: "القرار",
      items: [
        { id: "assistant", t: "المساعد الذكي", ic: "chat" },
        { id: "coach", t: "العقل الذكي", ic: "decide" },
        { id: "plan", t: "خطة الشهر", ic: "plan" },
        { id: "analytics", t: "التحليلات", ic: "analytics" },
        { id: "decide", t: "القرار", ic: "decide" },
        { id: "nlu", t: "فهم الكلام", ic: "chat" },
      ],
    },
    {
      g: "الناس",
      items: [
        { id: "employees", t: "الموظفين", ic: "team" },
        { id: "teamtasks", t: "مهام الفريق", ic: "check" },
        { id: "payroll", t: "مكسب الموظفين", ic: "money" },
        { id: "team", t: "الفريق", ic: "team" },
        { id: "tasks", t: "المهام والشات", ic: "chat" },
        { id: "staffhub", t: "الموظفين والمساعد", ic: "team" },
      ],
    },
    {
      g: "إعدادات المحل",
      items: [
        { id: "mydata", t: "بياناتي", ic: "settings" },
        { id: "branches", t: "الفروع", ic: "projects" },
        { id: "periods", t: "قفل الفترات", ic: "analytics" },
        { id: "backup", t: "النسخة الاحتياطية", ic: "projects" },
        { id: "security", t: "الأمان والصلاحيات", ic: "settings" },
        { id: "settings", t: "الإعدادات", ic: "settings" },
      ],
    },
    {
      g: "شاشات نشاطك",
      items: [
        {
          id: "clinic",
          t: u(),
          ic: "clinic",
          when: function () {
            try {
              return "appointments" === window.QVerticals.current().core;
            } catch (t) {
              return !1;
            }
          },
        },
        {
          id: "work",
          t: "شغلي",
          ic: "tasks",
          when: function () {
            try {
              return "tickets" === window.QVerticals.current().core;
            } catch (t) {
              return !1;
            }
          },
        },
        {
          id: "projects",
          t: "المشاريع",
          ic: "projects",
          when: function () {
            return v(["مقاولات", "مشاريع", "تشطيبات"]);
          },
        },
        {
          id: "hadada",
          t: "حدادة وألوميتال",
          ic: "projects",
          when: function () {
            return v(["حدادة", "ألوميتال"]);
          },
        },
        {
          id: "mokawalat",
          t: "مقاولات",
          ic: "projects",
          when: function () {
            return v(["مقاولات"]);
          },
        },
        {
          id: "sebaka",
          t: "سباكة",
          ic: "projects",
          when: function () {
            return v(["سباكة"]) && !v(["أدوات صحية"]);
          },
        },
        {
          id: "electric",
          t: "كهرباء",
          ic: "projects",
          when: function () {
            return v(["كهرباء"]) && !v(["كهربائيات"]);
          },
        },
        {
          id: "gtype",
          t: "شاشة من التعريف",
          ic: "projects",
          when: function () {
            return v(["تصنيع", "بطلب"]);
          },
        },
      ],
    },
  ];
  function u() {
    var t = "";
    try {
      t = ((window.QD && window.QD.load().profile) || {}).activity || "";
    } catch (t) {}
    if (!t)
      try {
        t = (window.QVerticals.current() || {}).name || "";
      } catch (t) {}
    return t.indexOf("مستشفى") > -1
      ? "المستشفى"
      : t.indexOf("معمل") > -1
        ? "المعمل"
        : t.indexOf("أشعة") > -1
          ? "مركز الأشعة"
          : t.indexOf("مركز") > -1
            ? "المركز"
            : t.indexOf("تغذية") > -1
              ? "عيادة التغذية"
              : "العيادة";
  }
  function v(t) {
    var i = "";
    try {
      i = (window.QD.load().profile || {}).activity || "";
    } catch (t) {}
    for (var n = 0; n < t.length; n++) if (i.indexOf(t[n]) > -1) return !0;
    return !1;
  }
  function w(t) {
    return window.QSec && !window.QSec.can("sensitive") ? "•••" : t;
  }
  /* نسخة مستقلة الاسم عشان مفيش متغير محلي اسمه w أو h يغطي عليها جوه أي دالة */
  function msk(t) {
    try {
      return window.QSec && window.QSec.can && !window.QSec.can("sensitive") ? "•••" : t;
    } catch (e) { return t; }
  }
  function h(t) {
    return w(r(t));
  }
  function sumOf(list) {
    return (list || []).reduce(function (a, b) { return a + (Number(b && b.total) || 0); }, 0);
  }
  var m = {
    assistant: "المساعد الذكي",
    staffhub: "الموظفين والمساعد",
    coach: "العقل الذكي",
    subscription: "الاشتراك",
    growth: "خطط",
    cashier: "كاشير سريع",
    dayclose: "قفل اليوم",
    start: "ابدأ من هنا",
    expenses: "المصاريف",
    invoices: "الفواتير",
    crm: "العملاء والموردين",
    cashbox: "الخزنة",
    purchasing: "دفتر الموردين",
    "clinic-setup": "إعدادات العيادة",
    "clinic-book": "الحجوزات",
    "clinic-patients": "المرضى",
    "clinic-history": "تاريخ الزيارات",
    "clinic-report": "تقارير العيادة",
  };
  function f() {
    var i = 0,
      n = 0,
      e = {};
    t.orders.forEach(function (t) {
      "مدفوع" !== t.status &&
        ((i += t.total), (e[t.customer] = (e[t.customer] || 0) + t.total));
    });
    var a = [];
    return (
      t.customers.forEach(function (t) {
        var i = e[t.name] || 0,
          s = Math.max(0, (t.due || 0) - i);
        s > 0 &&
          ((n += s), a.push({ name: t.name, amount: s }), (e[t.name] = i + s));
      }),
      { ordersDue: i, opening: n, total: i + n, byCust: e, openingList: a }
    );
  }
  p.forEach(function (t) {
    t.items.forEach(function (t) {
      m[t.id] = t.t;
    });
  });
  var b = {
      sales: [
        "orders",
        "cashier",
        "dayclose",
        "money",
        "cashbox",
        "wear",
        "wear-return",
        "rest",
        "rest-kitchen",
        "pharm",
      ],
      expenses: ["expenses"],
      stock: [
        "stock",
        "wear-stock",
        "shortages",
        "purchasing",
        "ws-parts",
        "mb-parts",
        "dv-parts",
        "ngr-mats",
        "rest-stock",
        "pharm-stock",
        "suppliers",
      ],
      customers: [
        "customers",
        "clinic",
        "clinic-book",
        "clinic-patients",
        "clinic-setup",
      ],
      employees: ["employees", "payroll", "team", "work", "tasks"],
      reports: [
        "analytics",
        "periods",
        "tax",
        "projects",
        "reports",
        "wear-report",
        "rest-report",
        "pharm-report",
        "ws-report",
        "mb-report",
        "dv-report",
        "ngr-report",
        "clinic-report",
        "clinic-history",
        "hadada",
        "mokawalat",
        "sebaka",
        "electric",
      ],
      plans: ["growth", "plan", "decide", "nlu", "brain"],
      settings: [
        "settings",
        "mydata",
        "backup",
        "security",
        "branches",
        "gtype",
        "start",
        "extras",
      ],
    },
    g = {};
  function y(t) {
    if (!t) return "";
    if (g[t]) return g[t];
    var i = String(t).split("-")[0];
    return g[i] ? g[i] : "";
  }
  !(function () {
    for (var t in b)
      b[t].forEach(function (i) {
        g[i] = t;
      });
  })();
  var x = [
    {
      g: "المحل",
      items: [
        { id: "hub", t: "نظرة عامة", ic: "hub" },
        { id: "wear", t: "البيع", ic: "orders" },
        { id: "wear-stock", t: "المخزون", ic: "stock" },
        { id: "wear-return", t: "استبدال ومرتجع", ic: "orders" },
        { id: "wear-report", t: "التقارير", ic: "analytics" },
      ],
    },
    {
      g: "الإدارة",
      items: [
        { id: "money", t: "الفلوس", ic: "money" },
        { id: "cashbox", t: "الخزنة", ic: "money" },
        { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
        { id: "customers", t: "العملاء", ic: "customers" },
        { id: "employees", t: "الموظفين", ic: "team" },
        { id: "payroll", t: "مكسب الموظفين", ic: "money" },
        { id: "work", t: "شغلي", ic: "tasks" },
        { id: "shortages", t: "نواقص السوق", ic: "stock" },
        { id: "branches", t: "الفروع", ic: "projects" },
      ],
    },
    {
      g: "طبقة القرار",
      items: [
        { id: "decide", t: "القرار الأمثل", ic: "decide" },
        { id: "nlu", t: "فهم الكلام", ic: "chat" },
        { id: "settings", t: "الإعدادات", ic: "settings" },
      ],
    },
  ];
  function Q() {
    var t = (function () {
      try {
        return "كافيه" === ((window.QVerticals.current() || {}).name || "");
      } catch (t) {
        return !1;
      }
    })();
    return (
      (m["rest-kitchen"] = t ? "البار" : "المطبخ"),
      (m["rest-report"] = t ? "تقارير الكافيه" : "تقارير المطعم"),
      [
        {
          g: t ? "الكافيه" : "المطعم",
          items: [
            { id: "hub", t: "نظرة عامة", ic: "hub" },
            { id: "rest", t: "الطلبات", ic: "orders" },
            { id: "rest-kitchen", t: t ? "البار" : "المطبخ", ic: "clinic" },
            { id: "rest-stock", t: "المكونات", ic: "stock" },
            { id: "rest-report", t: "التقارير", ic: "analytics" },
          ],
        },
        {
          g: "الإدارة",
          items: [
            { id: "money", t: "الفلوس", ic: "money" },
            { id: "cashbox", t: "الخزنة", ic: "money" },
            { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
            { id: "customers", t: "العملاء", ic: "customers" },
            { id: "employees", t: "الموظفين", ic: "team" },
            { id: "payroll", t: "مكسب الموظفين", ic: "money" },
            { id: "work", t: "شغلي", ic: "tasks" },
            { id: "shortages", t: "نواقص السوق", ic: "stock" },
            { id: "branches", t: "الفروع", ic: "projects" },
          ],
        },
        {
          g: "طبقة القرار",
          items: [
            { id: "decide", t: "القرار الأمثل", ic: "decide" },
            { id: "nlu", t: "فهم الكلام", ic: "chat" },
            { id: "settings", t: "الإعدادات", ic: "settings" },
          ],
        },
      ]
    );
  }
  ((m.wear = "البيع"),
    (m["wear-stock"] = "المخزون"),
    (m["wear-return"] = "استبدال ومرتجع"),
    (m["wear-report"] = "تقارير المحل"),
    (m.rest = "الطلبات"),
    (m["rest-kitchen"] = "المطبخ"),
    (m["rest-stock"] = "المكونات"),
    (m["rest-report"] = "تقارير المطعم"));
  var k = [
    {
      g: "الصيدلية",
      items: [
        { id: "hub", t: "نظرة عامة", ic: "hub" },
        { id: "pharm", t: "البيع", ic: "orders" },
        { id: "pharm-stock", t: "المخزون", ic: "stock" },
        { id: "pharm-rx", t: "الروشتات", ic: "clinic" },
        { id: "pharm-report", t: "التقارير", ic: "analytics" },
      ],
    },
    {
      g: "الإدارة",
      items: [
        { id: "money", t: "الفلوس", ic: "money" },
        { id: "cashbox", t: "الخزنة", ic: "money" },
        { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
        { id: "customers", t: "العملاء", ic: "customers" },
        { id: "employees", t: "الموظفين", ic: "team" },
        { id: "payroll", t: "مكسب الموظفين", ic: "money" },
        { id: "work", t: "شغلي", ic: "tasks" },
        { id: "shortages", t: "نواقص السوق", ic: "stock" },
        { id: "branches", t: "الفروع", ic: "projects" },
      ],
    },
    {
      g: "طبقة القرار",
      items: [
        { id: "decide", t: "القرار الأمثل", ic: "decide" },
        { id: "nlu", t: "فهم الكلام", ic: "chat" },
        { id: "settings", t: "الإعدادات", ic: "settings" },
      ],
    },
  ];
  ((m.pharm = "البيع"),
    (m["pharm-stock"] = "المخزون"),
    (m["pharm-rx"] = "الروشتات"),
    (m["pharm-report"] = "تقارير الصيدلية"));
  var M = [
    {
      g: "الورشة",
      items: [
        { id: "hub", t: "نظرة عامة", ic: "hub" },
        { id: "ws", t: "استقبال عربية", ic: "orders" },
        { id: "ws-board", t: "تذاكر الشغل", ic: "clinic" },
        { id: "ws-parts", t: "القطع والمخزون", ic: "stock" },
        { id: "ws-report", t: "التقارير", ic: "analytics" },
      ],
    },
    {
      g: "الإدارة",
      items: [
        { id: "money", t: "الفلوس", ic: "money" },
        { id: "cashbox", t: "الخزنة", ic: "money" },
        { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
        { id: "customers", t: "العملاء", ic: "customers" },
        { id: "employees", t: "الموظفين", ic: "team" },
        { id: "payroll", t: "مكسب الموظفين", ic: "money" },
        { id: "work", t: "شغلي", ic: "tasks" },
        { id: "shortages", t: "نواقص السوق", ic: "stock" },
        { id: "branches", t: "الفروع", ic: "projects" },
      ],
    },
    {
      g: "طبقة القرار",
      items: [
        { id: "decide", t: "القرار الأمثل", ic: "decide" },
        { id: "nlu", t: "فهم الكلام", ic: "chat" },
        { id: "settings", t: "الإعدادات", ic: "settings" },
      ],
    },
  ];
  ((m.brain = "العقل الذكي"),
    (m.ws = "استقبال عربية"),
    (m["ws-board"] = "تذاكر الشغل"),
    (m["ws-parts"] = "القطع والمخزون"),
    (m["ws-report"] = "تقارير الورشة"));
  var S = [
    {
      g: "المحل",
      items: [
        { id: "hub", t: "نظرة عامة", ic: "hub" },
        { id: "mb", t: "استلام جهاز", ic: "orders" },
        { id: "mb-board", t: "تذاكر الإصلاح", ic: "clinic" },
        { id: "mb-parts", t: "القطع والمخزون", ic: "stock" },
        { id: "mb-report", t: "التقارير", ic: "analytics" },
      ],
    },
    {
      g: "الإدارة",
      items: [
        { id: "money", t: "الفلوس", ic: "money" },
        { id: "cashbox", t: "الخزنة", ic: "money" },
        { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
        { id: "customers", t: "العملاء", ic: "customers" },
        { id: "employees", t: "الموظفين", ic: "team" },
        { id: "payroll", t: "مكسب الموظفين", ic: "money" },
        { id: "work", t: "شغلي", ic: "tasks" },
        { id: "shortages", t: "نواقص السوق", ic: "stock" },
        { id: "branches", t: "الفروع", ic: "projects" },
      ],
    },
    {
      g: "طبقة القرار",
      items: [
        { id: "decide", t: "القرار الأمثل", ic: "decide" },
        { id: "nlu", t: "فهم الكلام", ic: "chat" },
        { id: "settings", t: "الإعدادات", ic: "settings" },
      ],
    },
  ];
  ((m.mb = "استلام جهاز"),
    (m["mb-board"] = "تذاكر الإصلاح"),
    (m["mb-parts"] = "القطع والمخزون"),
    (m["mb-report"] = "تقارير المحل"));
  var O = [
    {
      g: "المركز",
      items: [
        { id: "hub", t: "نظرة عامة", ic: "hub" },
        { id: "dv", t: "استلام جهاز", ic: "orders" },
        { id: "dv-board", t: "تذاكر الإصلاح", ic: "clinic" },
        { id: "dv-parts", t: "القطع والمخزون", ic: "stock" },
        { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
        { id: "dv-report", t: "التقارير", ic: "analytics" },
      ],
    },
    {
      g: "الإدارة",
      items: [
        { id: "money", t: "الفلوس", ic: "money" },
        { id: "customers", t: "العملاء", ic: "customers" },
        { id: "employees", t: "الموظفين", ic: "team" },
        { id: "payroll", t: "مكسب الموظفين", ic: "money" },
        { id: "work", t: "شغلي", ic: "tasks" },
        { id: "shortages", t: "نواقص السوق", ic: "stock" },
        { id: "branches", t: "الفروع", ic: "projects" },
      ],
    },
    {
      g: "طبقة القرار",
      items: [
        { id: "decide", t: "القرار الأمثل", ic: "decide" },
        { id: "nlu", t: "فهم الكلام", ic: "chat" },
        { id: "settings", t: "الإعدادات", ic: "settings" },
      ],
    },
  ];
  ((m.dv = "استلام جهاز"),
    (m["dv-board"] = "تذاكر الإصلاح"),
    (m["dv-parts"] = "القطع والمخزون"),
    (m["dv-report"] = "تقارير المركز"));
  var D = [
    {
      g: "الورشة",
      items: [
        { id: "hub", t: "نظرة عامة", ic: "hub" },
        { id: "ngr", t: "مشروع جديد", ic: "orders" },
        { id: "ngr-board", t: "المشاريع", ic: "clinic" },
        { id: "ngr-mats", t: "الخامات والمخزون", ic: "stock" },
        { id: "purchasing", t: "دفتر الموردين", ic: "suppliers" },
        { id: "ngr-report", t: "التقارير", ic: "analytics" },
      ],
    },
    {
      g: "الإدارة",
      items: [
        { id: "money", t: "الفلوس", ic: "money" },
        { id: "customers", t: "العملاء", ic: "customers" },
        { id: "employees", t: "الموظفين", ic: "team" },
        { id: "payroll", t: "مكسب الموظفين", ic: "money" },
        { id: "work", t: "شغلي", ic: "tasks" },
        { id: "branches", t: "الفروع", ic: "projects" },
      ],
    },
    {
      g: "طبقة القرار",
      items: [
        { id: "decide", t: "القرار الأمثل", ic: "decide" },
        { id: "nlu", t: "فهم الكلام", ic: "chat" },
        { id: "settings", t: "الإعدادات", ic: "settings" },
      ],
    },
  ];
  function I() {
    try {
      var t = window.QVerticals.current();
      return (
        !(!t || "appointments" !== t.core) &&
        -1 === (t.name || "").indexOf("صيدلية")
      );
    } catch (t) {
      return !1;
    }
  }
  function q() {
    try {
      return window.QClinic ? window.QClinic.stats() : null;
    } catch (t) {
      return null;
    }
  }
  /* خريطة الشاشة → الصلاحية المطلوبة. الشاشات اللي مش في الخريطة مفتوحة لأي دور،
     والمالك دايمًا بيعدّي. الغرض: الموظف مايشوفش فلوس ولا مرتبات ولا تقارير ولا لوحة المالك. */
  var ROUTE_PERM = {
    /* لوحة المالك والضريبة والتقارير المالية والفواتير المتكررة بتكشف أرباح وتكاليف،
       فمحتاجة صلاحية «الحساس» مش مجرد «الفلوس» اللي الكاشير معاه عشان يحصّل. */
    "owner-dash": "sensitive",
    analytics: "sensitive", decide: "sensitive", growth: "sensitive",
    branches: "sensitive", "branches-pro": "sensitive",
    tax: "sensitive", "tax-pro": "sensitive", recurring: "sensitive",
    expenses: "sensitive", pricing: "sensitive", money: "money", invoices: "money",
    payroll: "payroll", "payroll-pro": "payroll",
    cashier: "cashbox", dayclose: "cashbox", cashbox: "cashbox",
    "stock-pro": "stock", "items-pro": "stock", stock: "stock", shortages: "stock",
    purchasing: "purchase", purchasepro: "purchase",
    "reports-center": "export", backup: "export", mydata: "export",
    settings: "settings", security: "settings",
    /* wave5: شاشات كانت مفتوحة لأي دور وهي بتكشف فلوس/بيانات ناس:
       العقل وخطة الشهر والفترات (أرباح وتكاليف)، العملاء/CRM (ديون وبيانات
       تواصل)، الموردين (ديون شراء)، الموظفين/الفريق، تقارير الأنواع،
       والمزامنة السحابية (كود المتجر وفصل الجهاز = إعدادات). */
    brain: "sensitive", plan: "sensitive", periods: "sensitive",
    crm: "money", customers: "money", suppliers: "purchase",
    employees: "sensitive", team: "sensitive", staffhub: "sensitive",
    "clinic-patients": "sensitive", "clinic-report": "sensitive",
    "pharm-report": "sensitive", "rest-report": "sensitive",
    "wear-report": "sensitive", "ws-report": "sensitive",
    "dv-report": "sensitive", "mb-report": "sensitive",
    "ngr-report": "sensitive", "cloud-sync": "settings",
    "power-admin": "settings", "power-insights": "sensitive",
    "power-docs": "export"
  };
  function permOK(t) {
    var perm = ROUTE_PERM[t] ||
      (typeof EXTRA !== "undefined" && EXTRA && EXTRA[t] && EXTRA[t].perm) || null;
    if (!perm) return !0;
    try {
      /* fail-closed: غياب/عطل QSec ما يفتحش شاشة حساسة لأي دور.
         المالك بيعدّي من QSec.can نفسها (owner/bootstrap) لما الملف سليم؛
         لو ملف الأمان ما اتحمّلش، الحساس يقفل برسالة واضحة بدل ما يتكشف. */
      if (!window.QSec || !window.QSec.can) return !1;
      return !!window.QSec.can(perm);
    } catch (e) { return !1; }
  }
  var PERM_LABELS = {
    "owner-dash": "لوحة المالك", expenses: "المصاريف", money: "الفلوس",
    analytics: "التحليلات", decide: "قرارات", tax: "تقرير الضريبة",
    "tax-pro": "الضرائب المتقدمة", recurring: "الفواتير المتكررة",
    invoices: "الفواتير", payroll: "المرتبات", "payroll-pro": "مسير الرواتب",
    cashier: "كاشير سريع", dayclose: "قفل اليوم", cashbox: "الخزنة",
    purchasing: "المشتريات", purchasepro: "المشتريات المتقدمة",
    "reports-center": "مركز التقارير", backup: "النسخ الاحتياطي",
    mydata: "بياناتي", settings: "الإعدادات", security: "الأمان والصلاحيات"
  };
  function noPermPanel(t) {
    var label = PERM_LABELS[t] || (m && m[t]) || t;
    return '<div class="page-head"><div><h1>' + label + '</h1>' +
      '<div class="desc">الشاشة دي محتاجة صلاحية من مالك المحل.</div></div></div>' +
      '<div class="panel" style="padding:18px;font-size:13px;line-height:1.95;color:var(--text-2)">' +
      'دورك الحالي مش مسموح له يفتح «' + label + '». بياناتك محدش لمسها — كلّم المالك لو محتاج الصلاحية، وهو يفتحها لك من شاشة الأمان والصلاحيات.' +
      '</div>';
  }
  function C(t) {
    var i = n && n.role;
    var boss = (!i || "owner" === i || "manager" === i);
    var e0 = window.QIDs && window.QIDs.roles[i];
    var inRole = function (x) { return !e0 || (e0.nav || []).indexOf(x) > -1; };
    if (typeof EXTRA !== "undefined" && EXTRA && EXTRA[t]) {
      var ex = EXTRA[t];
      try { if (ex.when && !ex.when()) return !1; } catch (e) { return !1; }
      if (!permOK(t)) return !1;
      if (boss) return !0;
      return inRole(t);
    }
    if (boss) return permOK(t);
    if (!permOK(t)) return !1;
    return inRole(t);
  }

  /* ===== wave5: شاشة مفتوحة تتحدث مع البيانات من غير ما تضيّع مسودة =====
     السبب الجذري للقدم (٢٩ فاتورة/١٥٤٨ فضلت بعد ما بقت ٣٠/١٦١٢):
     QShellRefresh القديمة كانت بتعيد قراءة QD والتنقّل بس، ومش بترسم #view،
     ومفيش بثّ مركزي لتغيّر البيانات أصلًا — فأي بيع/تعديل من مودال أو تاب
     تانية أو مزامنة واردة كان بيبان بس بعد تنقّل يدوي.
     هنا: حدث qarar:data (من QStore/هوك المزامنة) + storage (تاب تانية) +
     QShellRefresh الصريحة بعد أي تعديل، كلها بتتجمّع debounce وترسم نفس
     الـroute مع حفظ: الحقول المعدّلة (dirty) بس، التركيز وموضع المؤشر،
     سكرول النافذة والحاويات المعروفة. مودال مفتوح أو تركيب IME شغال =
     تأجيل لحد ما يخلص، مش رسم فوقه. منع الحلقة: رسم جوه رسم بيتلغي،
     والتحديث التلقائي المتسلسل من غير تفاعل مستخدم بيقف بعد مرتين
     (شاشة بتكتب timestamp كل رسم ما تعملش حلقة لا نهائية على موبايل ضعيف). */
  var qsrTimer = null, qsrPending = false, qsrRendering = false,
    qsrChain = 0, qsrModalTimer = null, qsrComposing = false,
    qsrRestoring = false, qsrCount = 0;
  function qsrModalOpen() {
    /* مضيف المودال .qm-back موجود في DOM دايمًا وهو مخفي وفارغ —
       مجرد وجوده كان false-positive بيجمّد أي تحديث مؤجل للأبد
       (سبب جذري لشاشة قديمة). المودال المفتوح فعلًا = ظاهر وله محتوى. */
    try {
      var els = document.querySelectorAll(
        ".qm-back, #setupHost, dialog[open], [data-qmodal-open]");
      if (!els.length && document.querySelector) {
        var one = document.querySelector(
          ".qm-back, #setupHost, dialog[open], [data-qmodal-open]");
        if (one && !(one.style && one.style.display === "none")) return true;
      }
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        if (el.open) return true;
        var disp = "";
        try { disp = window.getComputedStyle(el).display; } catch (t) {}
        if (disp === "none" || (el.style && el.style.display === "none")) continue;
        if (el.innerHTML && el.innerHTML.trim()) return true;
        if (el.offsetHeight > 0 && el.children && el.children.length) return true;
      }
      return false;
    } catch (t) { return false; }
  }
  function qsrAppVisible() {
    try {
      var app = a("app");
      return !(app && app.classList && app.classList.contains("hidden"));
    } catch (t) { return true; }
  }
  function qsrFieldKey(el, idx) {
    if (el.id) return "#" + el.id;
    var d = el.getAttribute && el.getAttribute("data-qdraft");
    if (d) return "d:" + d;
    return "i:" + idx + ":" + (el.name || "") + ":" + (el.type || el.tagName || "");
  }
  function qsrFields(view) {
    try {
      return Array.prototype.slice.call(view.querySelectorAll(
        "input, textarea, select, [contenteditable='true']"));
    } catch (t) { return []; }
  }
  function qsrCapture() {
    var cap = { fields: [], winY: 0, viewTop: 0, scrolls: [] };
    try { cap.winY = window.scrollY || 0; } catch (t) {}
    var view = a("view");
    if (!view) return cap;
    try { cap.viewTop = view.scrollTop || 0; } catch (t) {}
    qsrFields(view).forEach(function (el, idx) {
      var dirty = (el.dataset && el.dataset.qDirty === "1") ||
        el === document.activeElement;
      if (!dirty && el !== document.activeElement) return;
      cap.fields.push({
        key: qsrFieldKey(el, idx), id: el.id || "",
        value: el.isContentEditable ? el.textContent : el.value,
        checked: !!el.checked, type: el.type || "",
        focused: el === document.activeElement,
        selStart: typeof el.selectionStart === "number" ? el.selectionStart : null,
        selEnd: typeof el.selectionEnd === "number" ? el.selectionEnd : null,
        top: el.scrollTop || 0
      });
    });
    try {
      Array.prototype.forEach.call(
        view.querySelectorAll(".tbl-wrap, .qpos-lines, .qpos-grid, [data-qscroll]"),
        function (el, idx) {
          if (el.scrollTop) cap.scrolls.push({ idx: idx, top: el.scrollTop });
        });
    } catch (t) {}
    return cap;
  }
  function qsrRestore(cap) {
    var view = a("view");
    if (!view || !cap) return;
    var fields = qsrFields(view), byKey = {};
    fields.forEach(function (el, idx) { byKey[qsrFieldKey(el, idx)] = el; });
    qsrRestoring = true;
    try {
      cap.fields.forEach(function (f) {
        /* حقل الشاشة نفسها أولًا: id مكرر بره #view ما يسرقش المسودة */
        var el = byKey[f.key] || (f.id && document.getElementById(f.id));
        if (!el || (view.contains && !view.contains(el))) return;
        if (el.type === "checkbox" || el.type === "radio") {
          if (el.checked !== f.checked) el.checked = f.checked;
        } else if (el.isContentEditable) {
          if (el.textContent !== f.value) el.textContent = f.value;
        } else if (typeof el.value !== "undefined" && el.value !== f.value) {
          el.value = f.value;
          /* بحث/فلتر معدّل: الشاشة رسمت بقيمتها الداخلية، فبنبلّغها بقيمة
             المسودة مرة واحدة عشان القايمة تطابق النص — وكتابات المعالج
             أثناء الاسترجاع ما بتعملش تحديث تاني (qsrRestoring). */
          try {
            el.dispatchEvent(new Event("input", { bubbles: true }));
          } catch (t) {}
        }
        if (f.top) try { el.scrollTop = f.top; } catch (t) {}
        if (f.focused) {
          try { el.focus({ preventScroll: true }); }
          catch (t) { try { el.focus(); } catch (t2) {} }
          if (f.selStart !== null && el.setSelectionRange) {
            try { el.setSelectionRange(f.selStart, f.selEnd); } catch (t) {}
          }
        }
      });
    } finally { qsrRestoring = false; }
    try {
      var boxes = view.querySelectorAll(
        ".tbl-wrap, .qpos-lines, .qpos-grid, [data-qscroll]");
      cap.scrolls.forEach(function (sc) {
        if (boxes[sc.idx]) boxes[sc.idx].scrollTop = sc.top;
      });
    } catch (t) {}
    try { if (cap.viewTop) view.scrollTop = cap.viewTop; } catch (t) {}
    try { if (cap.winY > 0) window.scrollTo(0, cap.winY); } catch (t) {}
  }
  function qsrWatchModal() {
    if (qsrModalTimer) return;
    var tries = 0;
    qsrModalTimer = setInterval(function () {
      tries++;
      if (!qsrPending || tries > 750) { /* ~٥ دقايق سقف للمراقبة */
        clearInterval(qsrModalTimer); qsrModalTimer = null; return;
      }
      if (!qsrModalOpen() && !qsrComposing) {
        clearInterval(qsrModalTimer); qsrModalTimer = null;
        qsrDoRefresh(true);
      }
    }, 400);
  }
  function qsrDoRefresh(force) {
    if (qsrRendering) { qsrPending = true; return false; }
    if (!qsrAppVisible()) { qsrPending = false; return false; }
    if (qsrModalOpen() || qsrComposing) {
      qsrPending = true; qsrWatchModal(); return false;
    }
    var route = e.route && e.route !== "denied" ? e.route
      : (window.__lastRoute || "hub");
    var cap = qsrCapture();
    qsrPending = false;
    qsrRendering = true;
    try { et(route); } catch (t) {} finally { qsrRendering = false; }
    qsrCount++;
    qsrRestore(cap);
    try { pendingRetChip(); } catch (t) {}
    if (qsrPending) qsrSchedule({ force: !!force, delay: 120 });
    return true;
  }
  function qsrSchedule(opts) {
    opts = opts || {};
    if (qsrRestoring) return;
    if (!opts.force && qsrChain >= 2) { qsrPending = true; return; }
    if (qsrTimer) clearTimeout(qsrTimer);
    qsrTimer = setTimeout(function () {
      qsrTimer = null;
      if (!opts.force) qsrChain++;
      qsrDoRefresh(!!opts.force);
    }, opts.delay == null ? 600 : opts.delay);
  }
  function qsrKeyRelevant(k) {
    k = String(k || "");
    if (!k) return true;
    if (/\.snapshot$/.test(k)) return false;
    if (/^(qarar2\.(session|idsession|theme|lang|nav\.|sync\.|backup|audit|log\.|cmdlog|brief|lastplan|refresh|clock\.|setup\.|wizard)|qarar\.(staff\.session|staff\.lock))/.test(k))
      return false;
    if (/(pos\.cart|pos\.attempt|\.draft|ui\.state)/.test(k)) return false;
    /* مفاتيح bookkeeping بتتكتب أثناء الرسم نفسه (gtypes بيتزرع كل render
       ومعاه audit): اعتبارها تغيّر بيانات كان بيعمل رسمين زيادة لكل شاشة
       وحلقة لحد سقف السلسلة. تعديلها الحقيقي بيبان مع أول تنقّل/رسم صريح. */
    if (/\.kv\.(gtypes|audit|security|typeperms|ids\.|sub\.|extras\.|media\.|assistant\.|cmd\.|quickstart\.|testdata|wizard|setup\.|migrated|fixdigits|democleared|brief|lastplan|refresh|clock\.|catalog\.|ui\.|nav\.)/.test(k))
      return false;
    return /^(qarar2\.|qbk\.)/.test(k);
  }
  try {
    document.addEventListener("input", function (ev) {
      var el = ev && ev.target;
      if (!el || !el.dataset) return;
      var view = a("view");
      if (view && view.contains && view.contains(el) &&
          /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ""))
        el.dataset.qDirty = "1";
    }, true);
    document.addEventListener("change", function (ev) {
      var el = ev && ev.target;
      if (el && el.dataset && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName || ""))
        el.dataset.qDirty = "1";
    }, true);
    document.addEventListener("compositionstart", function () {
      qsrComposing = true;
    }, true);
    document.addEventListener("compositionend", function () {
      qsrComposing = false;
      if (qsrPending) qsrSchedule({ force: true, delay: 120 });
    }, true);
    /* تفاعل حقيقي بيصفّر عدّاد السلسلة التلقائية */
    ["pointerdown", "keydown"].forEach(function (type) {
      document.addEventListener(type, function () { qsrChain = 0; }, true);
    });
    window.addEventListener("qarar:data", function (ev) {
      var key = ev && ev.detail && ev.detail.key;
      if (qsrKeyRelevant(key)) qsrSchedule({});
    });
    window.addEventListener("storage", function (ev) {
      /* تاب تانية على نفس الجهاز باعت/عدّلت: الشاشة المفتوحة هنا تتحدث */
      if (ev && qsrKeyRelevant(ev.key) && ev.oldValue !== ev.newValue)
        qsrSchedule({});
    });
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible" && qsrPending &&
          !qsrModalOpen())
        qsrSchedule({ force: true, delay: 120 });
    });
  } catch (t) {}

  ((m.ngr = "مشروع جديد"),
    (m["ngr-board"] = "المشاريع"),
    (m["ngr-mats"] = "الخامات والمخزون"),
    (m["ngr-report"] = "تقارير الورشة"));
  var j = {
    g: "الشغل اليومي",
    items: [
      { id: "start", t: "ابدأ من هنا", ic: "hub" },
      { id: "growth", t: "خطط", ic: "plan" },
      { id: "expenses", t: "مصاريف", ic: "money" },
      { id: "invoices", t: "فواتير", ic: "money" },
      { id: "crm", t: "العملاء والموردين", ic: "customers" },
      { id: "cashier", t: "كاشير سريع", ic: "orders" },
      { id: "dayclose", t: "قفل اليوم", ic: "money" },
    ],
  };
  function z() {
    var t = document.getElementById("demoChip");
    if (t) {
      var i = !1;
      try {
        i = !(!window.QTestData || !window.QTestData.active());
      } catch (t) {}
      ((t.style.display = i ? "" : "none"),
        (t.onclick = function () {
          et("settings");
        }));
    }
  }
  /* شارة المرتجعات المعلّقة: تنبيه gtype ما بيظهرش غير على شاشة النوع،
     فالشل بيقرأ العدد بس (QRetail.pendingReturns().length) عند كل
     تنقّل — وفتح التطبيق وتبديل الحساب بيعدّوا على et — وبيعرض شارة
     في التوب بار توجّه لشاشة نوع نشاط المحل حيث أزرار الاستكمال.
     قراءة وعرض بس: ممنوع resumePendingReturn تلقائيًا (حركة مخزون/
     خزنة لازم فعل مستخدم واعٍ هناك) ومفيش أي كتابة تخزين من الشارة.
     حد التوجيه: لو نوع المحل legacyView أو الدور مالوش صلاحية عرض
     النوع، شاشة gtype بترجع بدري من غير أزرار الاستكمال — إصلاح ده
     في gtype مش الشل. */
  function pendingRetChip() {
    var n = 0;
    try {
      var list =
        window.QRetail && window.QRetail.pendingReturns
          ? window.QRetail.pendingReturns()
          : null;
      n = list && list.length ? list.length : 0;
    } catch (t) {
      n = 0;
    }
    var chip = null;
    try {
      chip = a("pendingRetChip");
    } catch (t) {}
    if (!n) {
      if (chip) {
        chip.style.display = "none";
        chip.textContent = "";
      }
      return;
    }
    if (!chip) {
      try {
        chip = document.createElement("span");
        chip.id = "pendingRetChip";
        chip.className = "chip";
        chip.style.cssText =
          "background:#FFEDD5;border:1px solid #B45309;color:#7C2D12;font-weight:800;cursor:pointer";
        var anchor = a("demoChip") || a("trialChip");
        if (anchor && anchor.parentElement)
          anchor.parentElement.insertBefore(chip, anchor);
        else {
          var bar =
            document.querySelector && document.querySelector(".topbar");
          if (bar) bar.appendChild(chip);
          else return;
        }
      } catch (t) {
        return;
      }
    }
    var typeId = "";
    try {
      typeId = (t && t.profile && t.profile.typeId) || window.__gtype || "";
    } catch (e) {}
    if (!/^[a-z0-9_-]+$/i.test(typeId)) typeId = "";
    chip.setAttribute("data-go", typeId ? "gtype:" + typeId : "gtype");
    chip.title =
      "فيه مرتجعات اتسجلت وخطوة لاحقة وقفت. دوس تفتح شاشة نوع نشاطك حيث أزرار الاستكمال — مفيش حاجة هتتكمل لوحدها.";
    chip.textContent = "⚠ مرتجعات معلّقة: " + s(n) + " — راجعها واستكملها";
    chip.style.display = "";
  }
  function T() {
    var t = null;
    try {
      t = window.QVerticals && window.QVerticals.current();
    } catch (t) {}
    if (!t) return p;
    var i = t.name || "";
    return i.indexOf("صيدلية") > -1
      ? k
      : "appointments" === t.core
        ? [
            {
              g: u(),
              items: [
                { id: "hub", t: "نظرة عامة", ic: "hub" },
                { id: "clinic", t: u(), ic: "clinic" },
                { id: "clinic-book", t: "الحجوزات", ic: "orders" },
                { id: "clinic-patients", t: "المرضى", ic: "customers" },
                { id: "clinic-history", t: "تاريخ الزيارات", ic: "analytics" },
              ],
            },
            {
              g: "الإدارة",
              items: [
                { id: "money", t: "الفلوس", ic: "money" },
                { id: "clinic-report", t: "التقارير", ic: "plan" },
                { id: "employees", t: "الموظفين", ic: "team" },
                { id: "payroll", t: "مكسب الموظفين", ic: "money" },
                { id: "work", t: "شغلي", ic: "tasks" },
                { id: "tasks", t: "المهام والشات", ic: "chat" },
              ],
            },
            {
              g: "طبقة القرار",
              items: [
                { id: "decide", t: "القرار الأمثل", ic: "decide" },
                { id: "nlu", t: "فهم الكلام", ic: "chat" },
                { id: "settings", t: "الإعدادات", ic: "settings" },
              ],
            },
          ]
        : i.indexOf("نجارة") > -1
          ? D
          : i.indexOf("ورشة") > -1 || i.indexOf("تكييف") > -1
            ? M
            : i.indexOf("مطعم") > -1 || i.indexOf("كافيه") > -1
              ? Q()
              : i.indexOf("ملابس") > -1 ||
                  i.indexOf("أحذية") > -1 ||
                  i.indexOf("شنط") > -1 ||
                  i.indexOf("أقمشة") > -1
                ? x
                : i.indexOf("صيانة موبايل") > -1
                  ? S
                  : i.indexOf("صيانة أجهزة") > -1 ||
                      i.indexOf("إلكترونيات") > -1
                    ? O
                    : p;
  }
  function _() {
    var n =
        ((t && t.orders) || (t = window.QD.load() || {}),
        (i && null != i.revenue) || (i = window.QD.metrics(t)),
        {
          orders: s(t.orders.length) + " إجمالي",
          stock: s(i.items),
          customers: s(i.customers),
          employees: window.QOps ? s(window.QOps.stats().employees) : "",
          work: window.QOps ? s(window.QOps.stats().open) : "",
          suppliers: s(i.suppliers),
          money: "",
          projects: s(i.projects),
          team: s(i.team),
          teamtasks: (function () {
            try {
              var t = window.QTeam ? window.QTeam.summary() : null;
              return t
                ? t.late
                  ? s(t.late) + " متأخر"
                  : t.open
                    ? s(t.open) + " مفتوح"
                    : ""
                : "";
            } catch (t) {
              return "";
            }
          })(),
          mytasks: "",
          clinic: "",
          "clinic-setup": "",
          "clinic-book": "",
          "clinic-patients": "",
          "clinic-history": "",
          "clinic-report": "",
          ws: "",
          "ws-board": "",
          "ws-parts": "",
          "ws-report": "",
          mb: "",
          "mb-board": "",
          "mb-parts": "",
          "mb-report": "",
          ngr: "",
          "ngr-board": "",
          "ngr-mats": "",
          "ngr-report": "",
          dv: "",
          "dv-board": "",
          "dv-parts": "",
          "dv-report": "",
          brain: "",
          analytics: "",
          plan: "",
          nlu: "",
          decide: "",
          settings: "",
          hub: "",
        }),
      r = T();
    ((r = (r = [j].concat(r).concat([
      { g: "أدوات", items: [{ id: "extras", t: "الإضافات", ic: "settings" }] },
      {
        g: "الحساب",
        items: [{ id: "subscription", t: "الاشتراك", ic: "money" }],
      },
    ])).map(function (t) {
      return "طبقة القرار" !== t.g ||
        t.items.some(function (t) {
          return "brain" === t.id;
        })
        ? t
        : {
            g: t.g,
            items: [{ id: "brain", t: "العقل الذكي", ic: "decide" }].concat(
              t.items,
            ),
          };
    })),
      renderNav(r, n));
  }

  /* ===== القائمة: بحث + مجموعات بتتفتح وتتقفل + وصول لأي شاشة ===== */
  var NAVQ = "";
  var NAVKEY = "qarar2.nav.closed";
  /* شاشات تسجّلها الوحدات من برّه بدل ما تلف على الـclosure بـ MutationObserver */
  var EXTRA = {};
  window.QShell = window.QShell || {};
  window.QShell.registerScreen = function (id, opt) {
    opt = opt || {};
    if (!id) return false;
    EXTRA[id] = {
      id: id,
      label: String(opt.label || id),
      aliases: Array.isArray(opt.aliases) ? opt.aliases.map(String) : [],
      group: String(opt.group || "أدوات"),
      icon: opt.icon || "tools",
      when: typeof opt.when === "function" ? opt.when : null,
      perm: opt.perm || null,
      render: typeof opt.render === "function" ? opt.render : function () { return ""; }
    };
    return true;
  };
  window.QShell.screens = function () { return Object.keys(EXTRA); };
  /* قائمة الشاشات المسجلة بأسمائها ومرادفاتها — البحث الشامل بيفتش فيها
     عشان اسم شاشة كامل زي «مشتريات برو» يرجع الشاشة نفسها مش صفر. */
  window.QShell.screenList = function () {
    return Object.keys(EXTRA).map(function (k) {
      var e = EXTRA[k];
      return { id: k, label: e.label, group: e.group, aliases: e.aliases || [] };
    });
  };
  function navNorm(t) {
    return String(null == t ? "" : t)
      .replace(/[\u064B-\u0652\u0640]/g, "")
      .replace(/ة/g, "ه")
      .replace(/[أإآ]/g, "ا")
      .replace(/[ىئ]/g, "ي")
      .replace(/ؤ/g, "و")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  }
  /* أسماء بديلة لبحث القائمة (من a38): التاجر بيدوّر بالاسم اللي شايفه
     في الشاشة نفسها أو اللي اتعوّد عليه، مش لازم اسم القايمة حرفيًا. */
  var NAV_ALIAS = {
    hub: "نظرة عامة الرئيسية الملخص",
    purchasepro: "مشتريات برو مشتريات متقدمة مستحقات الموردين اعمار الديون اوامر شراء استلام بضاعة مرتجعات المشتريات مقارنة الاسعار سجل الاصناف دفعات الموردين",
    purchasing: "دفتر الموردين فواتير الموردين فاتورة مورد اوامر الشراء موردين المستحقات",
    suppliers: "الموردين مورد جديد دفتر الموردين",
    customers: "العملاء والموردين العملاء عميل جديد",
    cashbox: "الخزنة الدرج حركة الخزنة",
    "items-pro": "الاصناف صنف جديد المخزون الاسعار",
    "stock-pro": "المخزون الكميات نواقص",
    expenses: "المصاريف مصروف",
    invoices: "الفواتير فاتورة بيع",
    "payments-pro": "التحصيل المدفوعات",
    "reports-center": "مركز التقارير التقارير",
    "owner-dash": "لوحة المالك الاداء",
    subscription: "الاشتراك الباقة الدفع",
    security: "الامان الصلاحيات",
    settings: "الاعدادات الضبط",
    assistant: "المساعد الذكي",
    analytics: "التحليلات",
    "tax-pro": "الضرايب الضريبة",
    "branches-pro": "الفروع فرع"
  };
  function navClosedGet() {
    try {
      var a = JSON.parse(localStorage.getItem(NAVKEY) || "null");
      return a && a.length !== undefined ? a : null;
    } catch (t) {
      return null;
    }
  }
  function navClosedSet(a) {
    try {
      localStorage.setItem(NAVKEY, JSON.stringify(a));
    } catch (t) {}
  }
  function navLabel(t) {
    return "clinic" === t.id ? u() : t.t;
  }
  function renderNav(groups, counts) {
    var host = a("navList");
    if (!host) return;
    try {
      var insAt = 0;
      Object.keys(EXTRA).forEach(function (k) {
        var e = EXTRA[k];
        if (!e) return;
        var target = null;
        groups.forEach(function (g) { if (g && g.g === e.group) target = g; });
        if (!target) { target = { g: e.group, items: [] }; groups.splice(insAt++, 0, target); }
        if (!target.items.some(function (it) { return it.id === k; })) {
          target.items.push({ id: k, t: e.label, ic: e.icon, when: e.when || undefined, aliases: e.aliases || [] });
        }
      });
    } catch (err) {}
    var vis = groups
      .map(function (t) {
        return {
          g: t.g,
          items: t.items.filter(function (t) {
            return C(t.id) && (!t.when || t.when());
          }),
        };
      })
      .filter(function (t) {
        return t.items.length;
      });
    var q = navNorm(NAVQ);
    var activeGroup = null;
    vis.forEach(function (t) {
      t.items.forEach(function (i) {
        if (i.id === e.route) activeGroup = t.g;
      });
    });
    var closed = navClosedGet();
    if (!closed) {
      closed = vis
        .map(function (t) {
          return t.g;
        })
        .filter(function (t) {
          return t !== activeGroup && t !== "الشغل اليومي";
        });
      navClosedSet(closed);
    }
    function item(it, gname) {
      return (
        '<div class="nav-item' +
        (it.id === e.route ? " active" : "") +
        '" data-go="' +
        it.id +
        '"' +
        (y(it.id) ? ' data-sec="' + y(it.id) + '"' : "") +
        ">" +
        l(it.ic) +
        "<span>" +
        o(navLabel(it)) +
        "</span>" +
        (q && navNorm(gname) !== navNorm(navLabel(it))
          ? '<span class="nav-gtag">' + o(gname) + "</span>"
          : "") +
        (counts[it.id] ? '<span class="cnt">' + counts[it.id] + "</span>" : "") +
        "</div>"
      );
    }
    var html;
    if (q) {
      var hits = [];
      var qtoks = q.split(" ").filter(Boolean);
      vis.forEach(function (t) {
        t.items.forEach(function (it) {
          var hay = navNorm(navLabel(it) + " " + (it.aliases || []).join(" ") + " " + (NAV_ALIAS[it.id] || "") + " " + t.g);
          if (qtoks.every(function (tk) { return hay.indexOf(tk) > -1; }))
            hits.push({ g: t.g, it: it });
        });
      });
      html = hits.length
        ? '<div class="nav-hits">' +
          hits
            .map(function (h) {
              return item(h.it, h.g);
            })
            .join("") +
          "</div>"
        : '<div class="nav-empty"><b>مفيش شاشة بالاسم ده</b><br><span>جرّب كلمة تانية، أو امسح البحث وشوف المجموعات.</span></div>';
    } else {
      html = vis
        .map(function (t) {
          var shut = closed.indexOf(t.g) > -1 && t.g !== activeGroup;
          return (
            '<div class="side-group' +
            (shut ? " closed" : "") +
            '"><button type="button" class="side-ghead" data-gtoggle="' +
            o(t.g) +
            '" aria-expanded="' +
            (shut ? "false" : "true") +
            '"><span class="mono">' +
            o(t.g) +
            '</span><svg class="ic gchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button><div class="side-gbody">' +
            t.items
              .map(function (it) {
                return item(it, t.g);
              })
              .join("") +
            "</div></div>"
          );
        })
        .join("");
    }
    host.innerHTML = html;
  }
  function navWire() {
    if (window.__navWired) return;
    window.__navWired = 1;
    document.addEventListener("click", function (ev) {
      var go = ev.target && ev.target.closest && ev.target.closest("#navList [data-go]");
      if (go && NAVQ) {
        NAVQ = "";
        var qi = document.getElementById("navSearch");
        if (qi) qi.value = "";
        var qc = document.getElementById("navSearchClear");
        if (qc) qc.style.display = "none";
      }
      var b = ev.target && ev.target.closest && ev.target.closest("[data-gtoggle]");
      if (!b) return;
      var g = b.getAttribute("data-gtoggle");
      var arr = navClosedGet() || [];
      var i = arr.indexOf(g);
      if (i > -1) arr.splice(i, 1);
      else arr.push(g);
      navClosedSet(arr);
      var box = b.parentNode;
      if (box) {
        box.classList.toggle("closed");
        b.setAttribute("aria-expanded", box.classList.contains("closed") ? "false" : "true");
      }
    });
    document.addEventListener("input", function (ev) {
      if (!ev.target || ev.target.id !== "navSearch") return;
      NAVQ = ev.target.value || "";
      var c = document.getElementById("navSearchClear");
      if (c) c.style.display = NAVQ ? "grid" : "none";
      _();
    });
    document.addEventListener("click", function (ev) {
      var c = ev.target && ev.target.closest && ev.target.closest("#navSearchClear");
      if (!c) return;
      var inp = document.getElementById("navSearch");
      if (inp) {
        inp.value = "";
        inp.focus();
      }
      NAVQ = "";
      c.style.display = "none";
      _();
    });
    document.addEventListener("keydown", function (ev) {
      var inp = document.getElementById("navSearch");
      if ((ev.ctrlKey || ev.metaKey) && (ev.key === "k" || ev.key === "K")) {
        ev.preventDefault();
        if (window.__sideOpen) window.__sideOpen();
        if (inp) {
          inp.focus();
          inp.select();
        }
        return;
      }
      if (!inp || document.activeElement !== inp) return;
      if (ev.key === "Escape") {
        inp.value = "";
        NAVQ = "";
        var c = document.getElementById("navSearchClear");
        if (c) c.style.display = "none";
        _();
        inp.blur();
      } else if (ev.key === "Enter") {
        var first = document.querySelector("#navList .nav-item");
        if (first) {
          first.click();
          inp.value = "";
          NAVQ = "";
          var c2 = document.getElementById("navSearchClear");
          if (c2) c2.style.display = "none";
        }
      }
    });
  }
  navWire();
  function A(t, i, n, e, a, s, r) {
    return (
      '<div class="kpi' +
      (s ? " tone-" + s : "") +
      '"' +
      (r ? ' data-sec="' + r + '"' : "") +
      '><div class="k"><span class="mono">' +
      o(t) +
      "</span>" +
      (e
        ? '<span class="delta ' +
          (a || "flat") +
          '">' +
          o(
            ((d = e),
            (d = String(null == d ? "" : d)),
            /^[-+\u2212]/.test(d) ? "‎" + d : d),
          ) +
          "</span>"
        : "") +
      '</div><div class="v num">' +
      i +
      '</div><div class="d">' +
      o(n) +
      "</div></div>"
    );
    var d;
  }
  function E(t) {
    if (t) {
      var i = t.querySelectorAll(
        ".kpi .v, .kpi .v *, .mod .stats b, .coach-cell b, td.num b",
      );
      Array.prototype.forEach.call(i, function (t) {
        t.style.fontSize = "";
        var i = t.clientWidth,
          n = t.scrollWidth;
        if (i && !(n <= i + 1)) {
          var e = parseFloat(getComputedStyle(t).fontSize) || 20,
            a = Math.max(10.5, Math.floor(e * (i / n) * 0.97 * 10) / 10);
          t.style.fontSize = a + "px";
        }
      });
    }
  }
  function P(t) {
    if (t) {
      var i = [],
        n = t.querySelectorAll(".kpi .v, .mod .stats b");
      (Array.prototype.forEach.call(n, function (n) {
        var e = (n.closest && (n.closest(".kpis") || n.closest(".mod"))) || t,
          a = i.filter(function (t) {
            return t.host === e;
          })[0];
        (a || ((a = { host: e, els: [] }), i.push(a)), a.els.push(n));
      }),
        i.forEach(function (t) {
          var i = 99;
          (t.els.forEach(function (t) {
            t.style.fontSize = "";
            for (
              var n = parseFloat(getComputedStyle(t).fontSize) || 16, e = 0;
              t.scrollWidth > t.clientWidth + 1 && n > 11 && e < 40;
            )
              ((n -= 1), e++, (t.style.fontSize = n + "px"));
            n < i && (i = n);
          }),
            i < 99 &&
              t.els.forEach(function (t) {
                t.style.fontSize = i + "px";
              }));
        }));
    }
  }
  function N(t) {
    if (t) {
      try {
        if (
          window.matchMedia &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        )
          return;
      } catch (t) {}
      var i = t.querySelectorAll(".kpi .v, .mod .stats b");
      Array.prototype.forEach.call(i, function (t) {
        if (!t.getAttribute("data-counted")) {
          var i = t.textContent || "",
            n = i.match(/-?\d[\d,]*(?:\.\d+)?/);
          if (n) {
            var e = n[0].replace(/,/g, ""),
              a = parseFloat(e);
            if (isFinite(a) && !(Math.abs(a) < 3)) {
              t.setAttribute("data-counted", "1");
              var s = i.slice(0, n.index),
                r = i.slice(n.index + n[0].length),
                d = (e.split(".")[1] || "").length,
                o = performance.now();
              requestAnimationFrame(function n(e) {
                var c = Math.min(1, (e - o) / 700),
                  l = 1 - Math.pow(1 - c, 3),
                  p = a * l;
                ((t.textContent =
                  s +
                  p.toLocaleString("en-US", {
                    minimumFractionDigits: d,
                    maximumFractionDigits: d,
                  }) +
                  r),
                  c < 1 ? requestAnimationFrame(n) : (t.textContent = i));
              });
            }
          }
        }
      });
    }
  }
  function L(t, i, n, e) {
    return (
      '<div class="page-head"><div><h1>' +
      o(t) +
      '</h1><div class="desc">' +
      o(i) +
      "</div>" +
      (e
        ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px">' +
          e +
          "</div>"
        : "") +
      "</div>" +
      (n ? '<div class="actions">' + n + "</div>" : "") +
      "</div>"
    );
  }
  function U() {
    if ((H(), I()))
      return (function () {
        var t = window.QClinic.load(),
          i = q(),
          n = window.QClinic.today(),
          e = t.visits
            .filter(function (t) {
              return t.date === n;
            })
            .sort(function (t, i) {
              return (t.time || "") < (i.time || "") ? -1 : 1;
            }),
          a = e.filter(function (t) {
            return "منتظر" === t.status || "داخل" === t.status;
          })[0],
          d = {};
        t.visits
          .filter(function (t) {
            return "خلص" === t.status;
          })
          .forEach(function (t) {
            var i = (t.dx || "").trim();
            i && (d[i] = (d[i] || 0) + 1);
          });
        var c = Object.keys(d)
            .map(function (t) {
              return [t, d[t]];
            })
            .sort(function (t, i) {
              return i[1] - t[1];
            })
            .slice(0, 3),
          p = t.visits
            .filter(function (t) {
              return (
                "خلص" === t.status &&
                window.QClinic.visitTotal(t) - (t.paid || 0) > 0
              );
            })
            .map(function (i) {
              return {
                name:
                  (
                    t.patients.filter(function (t) {
                      return t.id === i.pid;
                    })[0] || {}
                  ).name || "—",
                rest: window.QClinic.visitTotal(i) - (i.paid || 0),
              };
            })
            .sort(function (t, i) {
              return i.rest - t.rest;
            }),
          u = [];
        (a &&
          u.push({
            t: "أقرب مريض مستني",
            d:
              a.time +
              " — " +
              ((
                t.patients.filter(function (t) {
                  return t.id === a.pid;
                })[0] || {}
              ).name || ""),
            c:
              (a.time || "") <= new Date().toTimeString().slice(0, 5)
                ? "red"
                : "gold",
            go: "clinic",
          }),
          p.length &&
            u.push({
              t: "أقساط على " + s(p.length) + " زيارة",
              d: "أكبر متبقي: " + p[0].name + " — " + r(p[0].rest),
              c: "red",
              go: "clinic-history",
            }),
          i.canceledToday &&
            u.push({
              t: "حجوزات ملغية النهارده",
              d: s(i.canceledToday) + " حجز — تقدر تعيد توزيع الميعاد",
              c: "orange",
              go: "clinic-book",
            }),
          i.upcoming &&
            u.push({
              t: "حجوزات جاية",
              d: s(i.upcoming) + " حجز محجوز بعد النهارده",
              c: "blue",
              go: "clinic-book",
            }),
          u.length ||
            u.push({
              t: "الدنيا هادية",
              d: "مفيش حجز مستني ولا قسط متأخر",
              c: "green",
              go: "clinic",
            }));
        var v = u
            .map(function (t) {
              return (
                '<div data-go="' +
                t.go +
                '" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--border);cursor:pointer"><span class="tag ' +
                t.c +
                '">' +
                o(t.t) +
                '</span><div style="flex:1;font-size:12.5px;color:var(--text-2)">' +
                o(t.d) +
                '</div><span class="go" style="color:var(--text-2);font-weight:600">فتح ←</span></div>'
              );
            })
            .join(""),
          w = [
            {
              id: "clinic",
              t: "النهارده",
              d: "الطابور والحالات",
              st: [
                [s(i.todayCount), "حجز"],
                [s(i.waiting + i.inside), "مستني"],
              ],
            },
            {
              id: "clinic-book",
              t: "الحجوزات",
              d: "حجز بالميعاد واليوم",
              st: [
                [s(i.todayCount), "النهارده"],
                [s(i.upcoming), "جاي"],
              ],
            },
            {
              id: "clinic-patients",
              t: "المرضى",
              d: "ملف كل مريض وتاريخه",
              st: [
                [s(i.patients), "مريض"],
                [r(i.dues), "متبقي"],
              ],
            },
            {
              id: "clinic-history",
              t: "تاريخ الزيارات",
              d: "كل زيارة وحسابها",
              st: [
                [s(i.monthVisits), "زيارة الشهر"],
                [r(i.revenue), "محصّل"],
              ],
            },
            {
              id: "clinic-report",
              t: "التقارير",
              d: "إيراد وتشخيصات ومتوسط",
              st: [
                [r(i.avgVisit), "متوسط الزيارة"],
                [s(i.reVisits), "إعادة"],
              ],
            },
            {
              id: "decide",
              t: "القرار الأمثل",
              d: "سعر الكشف والساعات",
              st: [
                [r(i.feeNew), "سعر الكشف"],
                [r(i.feeRe), "الإعادة"],
              ],
            },
            {
              id: "money",
              t: "الفلوس",
              d: "داخل وخارج ورصيد",
              st: [
                [r(i.revenue), "محصّل الشهر"],
                [r(i.dues), "متبقي"],
              ],
            },
            {
              id: "settings",
              t: "الإعدادات",
              d: "نوع النشاط والبيانات",
              st: [
                ["عيادة", "النشاط"],
                ["محلي", "التخزين"],
              ],
            },
          ],
          h = w
            .map(function (t, n) {
              return (
                '<div class="mod" data-go="' +
                t.id +
                '"><div class="top"><div class="ico">' +
                l(
                  "clinic" === t.id.replace("clinic-", "")
                    ? "clinic"
                    : "clinic-report" === t.id
                      ? "plan"
                      : t.id.replace("clinic-", ""),
                  "ic",
                ) +
                "</div><h3>" +
                o(t.t) +
                '</h3><span class="code">CL-' +
                ("0" + (n + 1)).slice(-2) +
                '</span></div><div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' +
                o(t.d) +
                '</div><div class="stats">' +
                t.st
                  .map(function (t) {
                    return (
                      '<div><b class="num">' +
                      t[0] +
                      "</b><span>" +
                      o(t[1]) +
                      "</span></div>"
                    );
                  })
                  .join("") +
                '</div><div class="foot"><span>' +
                o(i.settings.doctor) +
                '</span><span class="arrow">←</span></div></div>'
              );
            })
            .join(""),
          m = e.length
            ? e
                .slice(0, 5)
                .map(function (i) {
                  var n = t.patients.filter(function (t) {
                    return t.id === i.pid;
                  })[0] || { name: "—" };
                  return (
                    '<tr><td class="mono">' +
                    o(i.time) +
                    "</td><td><b>" +
                    o(n.name) +
                    '</b></td><td><span class="tag ' +
                    ("خلص" === i.status
                      ? "ok"
                      : "ملغي" === i.status
                        ? "bad"
                        : "warn") +
                    '">' +
                    o(i.status) +
                    '</span></td><td class="num">' +
                    r(window.QClinic.visitTotal(i)) +
                    "</td></tr>"
                  );
                })
                .join("")
            : '<tr><td colspan="4" style="color:var(--muted);padding:16px">مفيش حجوزات النهارده.</td></tr>';
        return (
          L(
            "نظرة عامة — العيادة",
            o(i.settings.clinicName) +
              " · " +
              o(i.settings.doctor) +
              " · " +
              new Date().toLocaleDateString("ar-EG-u-nu-latn", {
                weekday: "long",
                day: "numeric",
                month: "long",
              }),
            '<button class="btn" data-go="clinic-book">حجز جديد</button><button class="btn primary" data-go="clinic">الطابور</button>',
            '<span class="chip gold">' +
              o(window.QMethods ? window.QMethods.badge() : "") +
              '</span><span class="chip green">' +
              o(window.QGuard ? window.QGuard.badge() : "") +
              "</span>",
          ) +
          '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
          A(
            "حجوزات النهارده",
            s(i.todayCount),
            (i.canceledToday ? s(i.canceledToday) + " ملغي · " : "") +
              (i.firstTime ? "أول واحد " + i.firstTime : "مفيش حجوزات"),
            "",
            "blue",
          ) +
          A(
            "مستنيين",
            s(i.waiting + i.inside),
            i.inside ? s(i.inside) + " جوه دلوقتي" : "مفيش حد جوه",
            "",
            i.waiting + i.inside ? "orange" : "green",
          ) +
          A(
            "محصّل النهارده",
            r(i.paidToday),
            s(i.doneToday) + " كشف خلص",
            "",
            "gold",
          ) +
          A(
            "محصّل الشهر",
            r(i.revenue),
            s(i.monthVisits) + " زيارة · متوسط " + r(i.avgVisit),
            "",
            "green",
          ) +
          A(
            "متبقي على المرضى",
            r(i.dues),
            "أقساط مش متحصّلة",
            "",
            i.dues > 0 ? "red" : "green",
          ) +
          '</div><div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px"><div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' +
          s(u.length) +
          " تنبيه</span></div>" +
          v +
          '</div><div class="panel"><div class="panel-head"><h2>طابور النهارده</h2><div class="spacer"></div><span class="chip gold">' +
          o(window.QAr ? window.QAr.date(new Date()) : "") +
          '</span></div><div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>الساعة</th><th>المريض</th><th>الحالة</th><th>الحساب</th></tr></thead><tbody>' +
          m +
          '</tbody></table></div><div style="padding:10px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--muted)">' +
          (c.length
            ? "أكتر تشخيص متكرر: " +
              c
                .map(function (t) {
                  return o(t[0]) + " (" + s(t[1]) + ")";
                })
                .join(" · ")
            : "مفيش تشخيصات مسجلة لسه") +
          '</div></div></div><div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات العيادة</h2><div class="spacer"></div><span class="chip gold">' +
          s(w.length) +
          ' وحدة</span></div><div style="padding:14px" class="mods-grid">' +
          h +
          "</div></div>"
        );
      })();
    if (
      (function () {
        try {
          var t = window.QVerticals.current();
          return !!t && (t.name || "").indexOf("صيدلية") > -1;
        } catch (t) {
          return !1;
        }
      })() &&
      window.QPharm &&
      window.QPharm.viewHub
    )
      return window.QPharm.viewHub();
    if (
      (function () {
        try {
          var t = window.QVerticals.current(),
            i = (t && t.name) || "";
          return "مطعم" === i || "كافيه" === i;
        } catch (t) {
          return !1;
        }
      })() &&
      window.QRest &&
      window.QRest.viewHub
    )
      return window.QRest.viewHub();
    if (
      (function () {
        try {
          var t = window.QVerticals.current(),
            i = (t && t.name) || "";
          return ["ملابس", "أحذية", "شنط", "أقمشة"].some(function (t) {
            return i.indexOf(t) > -1;
          });
        } catch (t) {
          return !1;
        }
      })() &&
      window.QWear &&
      window.QWear.viewHub
    )
      return window.QWear.viewHub();
    if (
      (function () {
        try {
          var t = window.QVerticals.current(),
            i = (t && t.name) || "";
          return i.indexOf("ورشة") > -1 || i.indexOf("تكييف") > -1;
        } catch (t) {
          return !1;
        }
      })() &&
      window.QWorkshop
    )
      return window.QWorkshop.viewHub();
    if (
      (function () {
        try {
          var t = window.QVerticals.current();
          return !!t && (t.name || "").indexOf("صيانة موبايل") > -1;
        } catch (t) {
          return !1;
        }
      })() &&
      window.QMobile &&
      window.QMobile.viewHub
    )
      return window.QMobile.viewHub();
    if (
      (function () {
        try {
          var t = window.QVerticals.current();
          return !!t && (t.name || "").indexOf("صيانة أجهزة") > -1;
        } catch (t) {
          return !1;
        }
      })() &&
      window.QDevices
    )
      return window.QDevices.viewHub();
    if (
      (function () {
        try {
          var t = window.QVerticals.current();
          return !!t && (t.name || "").indexOf("نجارة") > -1;
        } catch (t) {
          return !1;
        }
      })() &&
      window.QCarpentry
    )
      return window.QCarpentry.viewHub();
    var n,
      e,
      a,
      c,
      p,
      u,
      v,
      w,
      h,
      m,
      f,
      b,
      g,
      x,
      Q,
      k,
      M,
      S,
      O = (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).slice(-8).reverse(),
      D = [
        {
          id: "orders",
          code: "وحدة ١",
          t: "الطلبات",
          d: "كل أمر بيع وشراء في مكان واحد",
          stats: function () {
            return [
              [s(i.ordersMonth), "طلب الشهر"],
              [r(i.revenue), "قيمة الشهر"],
            ];
          },
          foot: function () {
            return "متأخرات " + r(i.receivables);
          },
        },
        {
          id: "stock",
          code: "وحدة ٢",
          t: "المخزون",
          d: "كميات، تغطية أيام، وأصناف تحت الخطر",
          stats: function () {
            return [
              [s(i.items), "صنف"],
              [s(i.lowCount), "تحت 7 أيام"],
            ];
          },
          foot: function () {
            return "قيمة المخزون " + msk(r(i.stockValue));
          },
        },
        {
          id: "customers",
          code: "وحدة ٣",
          t: "العملاء",
          d: "أرصدة، تكرار شراء، وأعلى عملاء",
          stats: function () {
            return [
              [s(i.customers), "عميل"],
              [r(i.receivables), "مستحق"],
            ];
          },
          foot: function () {
            return t.customers.length
              ? "أعلى عميل: " + t.customers[0].name
              : "لسه مفيش عملاء مسجلين";
          },
        },
        {
          id: "suppliers",
          code: "وحدة ٤",
          t: "الموردين",
          d: "مهل توريد، التزام، وأرصدة",
          stats: function () {
            return [
              [s(i.suppliers), "مورد"],
              [r(i.payables), "مستحق عليك"],
            ];
          },
          foot: function () {
            return t.suppliers.length
              ? "متوسط المهلة " +
                  Math.round(
                    t.suppliers.reduce(function (t, i) {
                      return t + (i.lead || 0);
                    }, 0) / t.suppliers.length,
                  ) +
                  " يوم"
              : "لسه مفيش موردين مسجلين";
          },
        },
        {
          id: "money",
          code: "وحدة ٥",
          t: "الفلوس",
          d: "داخل وخارج ورصيد جاري",
          stats: function () {
            return [
              [R(), i.cashKnown ? "صافي الحركة" : "الخزنة مش مسجلة"],
              [msk(d(i.margin)), "هامش"],
            ];
          },
          foot: function () {
            return "تصدير ملف إكسل";
          },
        },
        {
          id: "projects",
          code: "وحدة ٦",
          t: "المشاريع",
          d: "ميزانية مقابل مصروف وإنجاز",
          stats: function () {
            return [
              [s(i.projects), "مشروع"],
              [
                r(
                  t.projects.reduce(function (t, i) {
                    return t + (i.budget - i.spent);
                  }, 0),
                ),
                "باقي ميزانيات",
              ],
            ];
          },
          foot: function () {
            return t.projects.length
              ? "أقرب تسليم " +
                  t.projects.slice().sort(function (t, i) {
                    return t.due < i.due ? -1 : 1;
                  })[0].due
              : "مفيش مشاريع مسجلة";
          },
        },
        {
          id: "team",
          code: "وحدة ٧",
          t: "الفريق",
          d: "أعضاء، أدوار، ومهام مفتوحة",
          stats: function () {
            return [
              [s(i.team), "عضو"],
              [
                s(
                  t.team.reduce(function (t, i) {
                    return t + i.open;
                  }, 0),
                ),
                "مهمة مفتوحة",
              ],
            ];
          },
          foot: function () {
            return "الأدوار تنظيم مش حماية";
          },
        },
        {
          id: "analytics",
          code: "وحدة ٨",
          t: "التحليلات",
          d: "مبيعات بالفئة واتجاه 30 يوم",
          stats: function () {
            return [
              [s((window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length), "فاتورة بيع"],
              [msk(d(i.margin)), "هامش إجمالي"],
            ];
          },
          foot: function () {
            return "كل رقم من بياناتك";
          },
        },
        {
          id: "plan",
          code: "وحدة ٩",
          t: "خطة الشهر",
          d: "ارفع ملف إكسل وطلع أحسن خطة",
          stats: function () {
            return [
              [s(i.lowCount), "صنف محتاج طلب"],
              [msk(r(i.stockValue)), "رأس مال مخزون"],
            ];
          },
          foot: function () {
            return "رفع ملف إكسل";
          },
        },
        {
          id: "nlu",
          code: "وحدة ١٠",
          t: "فهم الكلام",
          d: "لهجات وأرقام وإملاء غلط — يفهم من محلك",
          stats: function () {
            return [
              ["5", "لهجات"],
              ["70٪", "عتبة القبول"],
            ];
          },
          foot: function () {
            return "قواعد إحصائية بدون إنترنت";
          },
        },
        {
          id: "decide",
          code: "وحدة ١١",
          t: "القرار",
          d: "قرار واحد محسوب بسببه",
          stats: function () {
            return [
              ["—", "لسه مفيش خطة"],
              ["0", "قرارات منفذة"],
            ];
          },
          foot: function () {
            return "بيتولد من خطة الشهر";
          },
        },
        {
          id: "settings",
          code: "وحدة ١٢",
          t: "الإعدادات",
          d: "الحساب، البيانات، والتصدير",
          stats: function () {
            return [
              ["محلي", "التخزين"],
              ["2.0", "الإصدار"],
            ];
          },
          foot: function () {
            return "نسخة تجريبية";
          },
        },
      ]
        .filter(function (t) { return permOK(t.id); })
        .map(function (t) {
          var i = t.stats();
          return (
            '<div class="mod" data-go="' +
            t.id +
            '"' +
            (y(t.id) ? ' data-sec="' + y(t.id) + '"' : "") +
            '><div class="top"><div class="ico">' +
            l("hub" === t.id ? "hub" : t.id, "ic") +
            "</div><h3>" +
            o(t.t) +
            '</h3><span class="code">' +
            t.code +
            '</span></div><div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' +
            o(t.d) +
            '</div><div class="stats">' +
            i
              .map(function (t) {
                return (
                  '<div><b class="num">' +
                  t[0] +
                  "</b><span>" +
                  o(t[1]) +
                  "</span></div>"
                );
              })
              .join("") +
            '</div><div class="foot"><span>' +
            o(t.foot()) +
            '</span><span class="arrow">←</span></div></div>'
          );
        })
        .join("");
    return (
      L(
        "نظرة عامة",
        "قرار واحد محسوب تحت كل قيود محلك — " +
          (window.QAr ? window.QAr.date(new Date()) : ""),
        "",
      ) +
      ((n = new Date()),
      (e = n.getFullYear()),
      (a = n.getMonth()),
      (p = (c = function (t) {
        return (
          t.getFullYear() +
          "-" +
          String(t.getMonth() + 1).padStart(2, "0") +
          "-" +
          String(t.getDate()).padStart(2, "0")
        );
      })(new Date(e, a, 1))),
      (u = c(new Date(e, a - 1, 1))),
      (v = (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).filter(function (t) {
        return t.date >= p;
      })),
      (w = (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).filter(function (t) {
        return t.date >= u && t.date < p;
      })),
      (m = (function (t) {
        return t.reduce(function (t, i) {
          return t + i.total;
        }, 0);
      })(v)),
      (f = (function (t) {
        return t.reduce(function (t, i) {
          return t + i.total;
        }, 0);
      })(w)),
      (g = (b = function (t) {
        var i = (t || []).reduce(function (a, x2) {
            return a + (Number(x2 && x2.total) || 0);
          }, 0),
          n = t.reduce(function (t, i) {
            return t + (i.cost || 0);
          }, 0),
          miss = t.some(function (r) {
            return r && r.costKnown === false;
          });
        /* لو فيه فاتورة تكلفتها مش متسجلة، الهامش مش متاح — مش بنحسبه صفر */
        return (i > 0 && !miss) ? (i - n) / i : null;
      })(v)),
      (x = b(w)),
      (Q = f > 0 ? Math.round(((m - f) / f) * 1e3) / 10 + "٪" : ""),
      (k =
        null !== g && null !== x
          ? Math.round(1e3 * (g - x)) / 10 + " نقطة"
          : ""),
      (M =
        v.length +
        " فاتورة الشهر ده · " +
        (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length +
        " إجمالي" +
        (f > 0 ? " · عن الشهر اللي فات" : "")),
      (S =
        v.some(function (r) { return r && r.costKnown === false; })
          ? "تكلفة البضاعة مش متاحة — فيه فواتير اتسجلت قبل ما نحفظ التكلفة"
          : "تكلفة البضاعة " +
            r(
              v.reduce(function (t, i) {
                return t + (i.cost || 0);
              }, 0),
            ) +
            (null !== g && null !== x ? " · عن الشهر اللي فات" : "")),
      (function(){var gate=null;try{gate=window.QDataGate?window.QDataGate.evaluate(t):null}catch(e){}var canJudge=!gate||gate.canJudge;var head=i.lowCount?('اطلب '+s(i.lowCount)+' صنف قبل ما يخلصوا'):(canJudge?'محلك متوازن النهاردة':gate.headline);var body=i.lowCount?'قرار واحد تحت قيود الكاش والصلاحية والمساحة، وسببه مكتوب في العقل الذكي.':(canJudge?'مفيش نفاد قريب. راجع خطة الشراء قبل ما تزود مخزون.':(gate.detail+(gate.nextStep?' الخطوة الجاية: '+gate.nextStep:'')));return '<section class="decision-hero q-enter"><div class="dh-top"><span>01 · قرار اليوم</span><span class="dh-live">'+(canJudge?'محسوب من بيانات محلك':'لسه بنجمع بيانات كفاية')+'</span></div><h2>'+head+'</h2><p>'+body+'</p>'})() + '<div class="dh-chain"><span><b>01</b> طلب</span><i></i><span><b>02</b> شراء</span><i></i><span><b>03</b> تحضير</span><i></i><span><b>04</b> توصيل</span></div><div class="dh-foot"><div><small>مبيعات الشهر</small><strong>' + r(m) + '</strong></div><div><small>أصناف تحت الخطر</small><strong>' + s(i.lowCount) + '</strong></div><button class="btn primary" data-go="brain">شوف القرار وسببه</button></div></section>' +
      ((!t.items.length && !(window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length)
        ? '<div class="panel" style="margin:0 0 14px;padding:18px;border-color:rgba(216,183,120,.45)"><div data-q-empty data-title="لسه مفيش أصناف" data-body="ضيف أول صنف عشان القرار يبقى مبني على بياناتك."></div><div style="font-size:17px;font-weight:800;margin-bottom:6px">ابدأ بأول صنف</div><div style="font-size:13.5px;line-height:1.9;color:var(--text-2);margin-bottom:12px">ضيف صنف واحد بسعره وتكلفته وكميته، وبعدها اعمل أول فاتورة من الكاشير. الأرقام هنا هتتحدث من نفس الفاتورة.</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-go="stock">ضيف أول صنف</button><button class="btn" data-go="cashier">افتح الكاشير</button></div></div>'
        : "") +
      '<div class="kpis top">' +
        A(
          "مبيعات الشهر",
          r(m),
          M,
          Q,
          f > 0 ? (m >= f ? "up" : "down") : "flat",
          "green",
          "sales",
        ) +
        A(
          "هامش إجمالي",
          null === g ? "—" : msk(d(g)),
          S,
          k,
          null !== g && null !== x ? (g >= x ? "up" : "down") : "flat",
          "gold",
          "sales",
        ) +
        A(
          "مستحق على العملاء",
          msk(r(window.QD.metrics(t).receivables)),
          s(
            (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).filter(function (r) {
              return r.due > 0;
            }).length,
          ) + " فاتورة غير مدفوعة + أرصدة افتتاحية",
          "",
          "",
          "red",
          "customers",
        ) +
        A(
          "مستحق للموردين",
          msk(r(i.payables)),
          s(i.suppliers) + " مورد",
          "",
          "",
          "orange",
          "stock",
        ) +
        A(
          "أصناف تحت الخطر",
          s(i.lowCount),
          "تغطية أقل من 7 أيام",
          "",
          "",
          "purple",
          "stock",
        ) +
        "</div>") +
      (function () {
        var n = [],
          e = t.items.filter(function (t) {
            var dly = t.dailyCalc != null ? t.dailyCalc : t.daily, ld = t.leadCalc !== undefined ? t.leadCalc : t.lead;
            return dly > 0 && ld != null && t.stock <= dly * ld;
          });
        e.length &&
          n.push({
            t: "أصناف هتخلص قبل ما يوصل التوريد",
            v: s(e.length) + " صنف",
            go: "stock",
            cls: "bad",
            why: e
              .slice(0, 3)
              .map(function (t) {
                return t.name;
              })
              .join("، "),
          });
        var a = t.items.filter(function (t) {
          return "number" == typeof t.expiry && t.expiry <= 14;
        });
        a.length &&
          n.push({
            t: "صلاحية قربت تنتهي",
            v: s(a.length) + " صنف",
            go: "stock",
            cls: "bad",
            why:
              "خسارة محتملة " +
              r(
                a.reduce(function (t, i) {
                  return t + i.stock * i.cost;
                }, 0),
              ),
          });
        var d = t.items.filter(function (t) {
          return t.price < t.cost;
        });
        d.length &&
          n.push({
            t: "أصناف سعرها أقل من تكلفتها",
            v: s(d.length) + " صنف",
            go: "stock",
            cls: "bad",
            why:
              "خسارة الوحدة لحد " +
              r(
                Math.max.apply(
                  null,
                  d.map(function (t) {
                    return t.cost - t.price;
                  }),
                ),
              ),
          });
        var c = new Date();
        c.setHours(0, 0, 0, 0);
        var l = t.orders.filter(function (t) {
          return (
            "مدفوع" !== t.status &&
            t.due &&
            (c - new Date(t.due + "T00:00:00")) / 864e5 > 30
          );
        });
        l.length &&
          n.push({
            t: "ديون متأخرة أكتر من 30 يوم",
            v: r(
              l.reduce(function (t, i) {
                return t + i.total;
              }, 0),
            ),
            go: "money",
            cls: "bad",
            why: s(l.length) + " طلب",
          });
        var p = (i.expenses || 0) / 30;
        p > 0 &&
          i.cashKnown &&
          i.cash / p < 14 &&
          n.push({
            t: "الكاش يكفي أقل من أسبوعين",
            v: Math.max(0, Math.floor(i.cash / p)) + " يوم",
            go: "money",
            cls: "warn",
            why: "بمصاريف " + r(i.expenses) + " في الشهر",
          });
        var u = t.items.filter(function (t) {
          return t.days > 60;
        });
        return (
          u.length &&
            n.push({
              t: "مخزون واقف أكتر من 60 يوم",
              v: r(
                u.reduce(function (t, i) {
                  return t + i.stock * i.cost;
                }, 0),
              ),
              go: "stock",
              cls: "warn",
              why: s(u.length) + " صنف",
            }),
          '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div>' +
            (n.length
              ? '<span class="tag bad">' + s(n.length) + " تنبيه مفتوح</span>"
              : '<span class="tag ok">مفيش تنبيهات</span>') +
            "</div>" +
            (n.length
              ? n
                  .map(function (t) {
                    return (
                      '<div data-go="' +
                      t.go +
                      '" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--border);cursor:pointer"><span class="tag ' +
                      t.cls +
                      '">' +
                      o(t.v) +
                      '</span><div style="flex:1"><div style="font-size:13px">' +
                      o(t.t) +
                      '</div><div style="font-size:11.5px;color:var(--dim);margin-top:3px">' +
                      o(t.why) +
                      '</div></div><span style="color:var(--gold);font-size:12px">افتح ←</span></div>'
                    );
                  })
                  .join("")
              : '<div style="padding:18px;color:var(--muted);font-size:13px">مفيش تنبيهات دلوقتي — المخزون والكاش والديون كله في النطاق.</div>') +
            "</div>"
        );
      })() +
      '<div class="page-head" style="margin:6px 0 12px"><div><h1 style="font-size:15px">الوحدات</h1></div><div class="actions"><span class="chip">12 وحدة</span></div></div><div class="mod-grid">' +
      D +
      '</div><div class="panel" style="margin-top:16px"><div class="panel-head"><h2>آخر الطلبات</h2><div class="spacer"></div><span class="chip">' +
      s((window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length) +
      " إجمالي</span></div>" +
      (O.length
        ? '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>رقم الطلب</th><th>التاريخ</th><th>العميل</th><th>الصنف</th><th>كمية</th><th>القيمة</th><th>الحالة</th></tr></thead><tbody>' +
          O.map(function (t) {
            var i =
              "مدفوع" === t.status
                ? "ok"
                : "متأخر" === t.status
                  ? "bad"
                  : "warn";
            return (
              '<tr><td class="num mono" style="font-size:11px">' +
              o(t.id) +
              '</td><td class="num">' +
              o(window.QAr ? window.QAr.date(t.date) : t.date) +
              "</td><td>" +
              o(t.customer) +
              "</td><td>" +
              o(t.item) +
              '</td><td class="num">' +
              s(t.qty) +
              '</td><td class="num">' +
              r(t.total) +
              '</td><td><span class="tag ' +
              i +
              '">' +
              o(t.status) +
              "</span></td></tr>"
            );
          }).join("") +
          "</tbody></table></div>"
        : '<div style="padding:22px 18px;color:var(--muted);font-size:13px">لسه مفيش مبيعات. ضيف أول صنف وبعدين اعمل أول فاتورة من الكاشير، وهتظهر هنا على طول.</div>') +
      "</div>"
    );
  }
  function B() {
    var i = null;
    try {
      i = window.QPurchasing ? window.QPurchasing.load() : null;
    } catch (t) {
      i = null;
    }
    /* عدد أصناف المورد حي من الأصناف نفسها (اسم أو رابط مورد)، مش رقم مخزن قديم (Origin) */
    var supCount = function (nm) {
      var want = String(nm || '').trim();
      return ((t && t.items) || []).filter(function (x) {
        if (String(x.supplier || '').trim() === want) return true;
        return (x.supplierLinks || []).some(function (l) { return String(l && l.name || '').trim() === want; });
      }).length;
    };
    if (!i || !i.suppliers || !i.suppliers.length)
      return (t.suppliers || []).map(function (n) {
        var c2 = {}; for (var k2 in n) c2[k2] = n[k2]; c2.items = supCount(n.name); return c2;
      });
    return i.suppliers.map(function (n) {
      var e,
        a,
        s =
          (t.suppliers || []).filter(function (t) {
            return String(t.name).trim() === String(n.name).trim();
          })[0] || {},
        r = 0;
      try {
        r = window.QPurchasing.netOf(i, n.id);
      } catch (t) {
        r = 0;
      }
      return {
        id: n.id,
        name: n.name,
        items: supCount(n.name),
        lead:
          ((e = n.lead),
          (a = Number(String(null == e ? "" : e).replace(/[^\d.-]/g, ""))),
          (isFinite(a) ? a : 0) || s.lead || 0),
        otif: s.otif || 0,
        balance: r,
        rating: s.rating || 0,
      };
    });
  }
  function H() {
    try {
      if (!window.QCashbox) return null;
      var t = window.QCashbox.load();
      if (!t || !(t.moves || []).length) return i.cashKnown ? i.cash : null;
      var n = window.QCashbox.balance(t);
      return (
        (i.cash = n),
        (i.cashKnown = !0),
        (i.cashSource = "ledger"),
        (i.cashNote = "من حركات الخزنة المسجلة"),
        n
      );
    } catch (t) {
      return null;
    }
  }
  function R() {
    return i.cashKnown ? r(i.cash) : "—";
  }
  function V() {
    var t = "";
    try {
      t = window.QVerticals.current().name || "";
    } catch (t) {}
    return /جزارة|دواجن|أسماك|خضار|فاكهة/.test(t)
      ? "كيلو"
      : /عصائر|كافيه/.test(t)
        ? "كوب"
        : /مخبز/.test(t)
          ? "رغيف"
          : /غاز|أسطوانات/.test(t)
            ? "أسطوانة"
            : /أقمشة|ستائر/.test(t)
              ? "متر"
              : "قطعة";
  }
  function W() {
    var t = "";
    try {
      t = window.QVerticals.current().name || "";
    } catch (t) {}
    return /جزارة/.test(t)
      ? "لحوم / دواجن / مصنعات"
      : /دواجن/.test(t)
        ? "فراخ / بط / حمام"
        : /أسماك/.test(t)
          ? "بلطي / بوري / جمبري"
          : /خضار|فاكهة/.test(t)
            ? "خضار / فاكهة"
            : /صيدلية/.test(t)
              ? "مضاد حيوي / مسكن / فيتامين"
              : /مخبز/.test(t)
                ? "خبز / معجنات"
                : /حلويات/.test(t)
                  ? "شرقي / غربي"
                  : /عصائر|كافيه/.test(t)
                    ? "عصير / مشروب ساخن"
                    : /ورشة|تكييف/.test(t)
                      ? "قطع غيار / زيوت"
                      : /نجارة/.test(t)
                        ? "خشب / دهانات / مسامير"
                        : /ملابس|أحذية|شنط/.test(t)
                          ? "رجالي / حريمي / أطفال"
                          : /موبايل|كمبيوتر|أجهزة/.test(t)
                            ? "إكسسوار / شواحن"
                            : /سوبر|بقالة|هايبر/.test(t)
                              ? "بقالة / منظفات / مشروبات"
                              : /أقمشة|ستائر/.test(t)
                                ? "قطن / كتان / حرير"
                                : /مواد بناء|دهانات|أدوات صحية|كهربائيات/.test(
                                      t,
                                    )
                                  ? "أدوات / مواد / مستلزمات"
                                  : "فئة الصنف";
  }
  function F() {
    var t = "";
    try {
      t = ((window.QD.load().profile || {}).activity || "").trim();
    } catch (t) {}
    if (t) return t;
    try {
      return (window.QVerticals.current() || {}).name || "";
    } catch (t) {
      return "";
    }
  }
  function G() {
    var t = window.QClinic.load(),
      i = q(),
      n = window.QClinic.today(),
      e = new Date();
    e.setDate(e.getDate() - 30);
    var a = window.QDay.iso(e),
      s = t.visits.filter(function (t) {
        return "خلص" === t.status && t.date >= a && t.date <= n;
      });
    if (s.length < 3) return null;
    var r = s.filter(function (t) {
        return "كشف" === t.type;
      }).length,
      d = s.length - r,
      o = s.reduce(function (t, i) {
        return (
          t +
          (i.items || []).reduce(function (t, i) {
            return t + i.price * i.qty;
          }, 0)
        );
      }, 0),
      c = o / s.length,
      l = i.feeNew,
      p = i.feeRe,
      u = r * l + d * p + o,
      v = {};
    s.forEach(function (t) {
      var i = (t.time || "").slice(0, 2);
      i && (v[i] = (v[i] || 0) + 1);
    });
    var w = Object.keys(v).sort();
    w.length || (w = ["18"]);
    var h = performance.now(),
      m = 0,
      f = null,
      b = [0, 0.1, 0.2];
    function g(t, i, n, e) {
      var a = 1 - e,
        o = v[n] || 0;
      return (
        r * a * (l + t) + d * a * (p + i) + c * (s.length * a + o) + o * (l + t)
      );
    }
    for (
      var y = 5 * Math.floor((0.25 * l) / 5),
        x = 5 * Math.floor((0.25 * p) / 5),
        Q = 0;
      Q <= y;
      Q += 5
    )
      for (var k = 0; k <= x; k += 5)
        for (var M = 0; M < w.length; M++) {
          m++;
          var S = w[M],
            O = g(Q, k, S, 0.2);
          if (O >= u) {
            var D = 1e6 * (Q + k) + O;
            (!f || D > f.score) &&
              (f = { f: Q, r: k, hour: S, worst: O, score: D });
          }
        }
    f || (f = { f: 0, r: 0, hour: w[0], worst: u, score: 0 });
    for (var I = performance.now() - h, C = 0, j = 0; j < 1e4; j++) {
      var z = 5 * Math.round(12 * Math.random()),
        T = 5 * Math.round(8 * Math.random()),
        _ = w[Math.floor(Math.random() * w.length)],
        A = 1 - b[Math.floor(Math.random() * b.length)],
        E = v[_] || 0;
      r * A * (l + z) +
        d * A * (p + T) +
        c * (s.length * A + E) +
        E * (l + z) <=
        f.worst && C++;
    }
    var P = Math.round((C / 1e4) * 1e3) / 10,
      N = [0, 0.1, 0.2].map(function (t) {
        var i = 1 - t,
          n = v[f.hour] || 0,
          e =
            r * i * (l + f.f) +
            d * i * (p + f.r) +
            c * (s.length * i + n) +
            n * (l + f.f);
        return { loss: t, rev: e, diff: e - u };
      }),
      L = N[0].rev - u;
    return {
      baseRev: u,
      newN: r,
      reN: d,
      itemsRev: o,
      itemsPer: c,
      visits: s.length,
      best: f,
      space: m,
      ms: I,
      capF: y,
      capR: x,
      beatPct: P,
      scen: N,
      gain: L,
      feeNew: l,
      feeRe: p,
      hour: f.hour,
      perHour: v[f.hour] || 0,
      fromISO: a,
      todayISO: n,
    };
  }
  function K() {
    var t = null,
      i = null,
      n = null;
    try {
      t = JSON.parse(
        localStorage.getItem("qarar2.migrated.singleSource.report") || "null",
      );
    } catch (t) {}
    try {
      i = JSON.parse(
        localStorage.getItem("qarar2.migrated.supIds.report") || "null",
      );
    } catch (t) {}
    try {
      n = localStorage.getItem("qarar2.snapshot.premigrate.v1");
    } catch (t) {}
    var e = null,
      a = null;
    try {
      e = JSON.parse(
        localStorage.getItem("qarar2.fixdigits.report.v1") || "null",
      );
    } catch (t) {}
    try {
      a = localStorage.getItem("qarar2.snapshot.fixdigits.v1");
    } catch (t) {}
    if (!(t || n || e || a)) return "";
    var r = t
        ? t.ok
          ? '<span class="tag ok">اتوحّد</span>'
          : '<span class="tag bad">فيه فرق</span>'
        : e
          ? '<span class="tag ok">اتصلّحت</span>'
          : '<span class="tag warn">لسه</span>',
      d = t ? "توحيد المصدر" : "ترحيلات البيانات",
      c =
        t && t.at
          ? window.QAr
            ? window.QAr.date(String(t.at).slice(0, 10))
            : String(t.at).slice(0, 10)
          : "—";
    return (
      '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>' +
      o(d) +
      '</h2><div class="spacer"></div>' +
      r +
      '</div><div style="padding:14px"><div class="telemetry">' +
      (t
        ? '<div class="row"><span>تاريخ الترحيل</span><b>' + o(c) + "</b></div>"
        : "") +
      (t
        ? '<div class="row"><span>أصناف قبل الترحيل</span><b class="mono">' +
          s(t.itemsBefore) +
          "</b></div>"
        : "") +
      (t
        ? '<div class="row"><span>أصناف بعد الترحيل</span><b class="mono">' +
          s(t.itemsAfter) +
          "</b></div>"
        : "") +
      (t
        ? '<div class="row"><span>موردين قبل الترحيل</span><b class="mono">' +
          s(t.supBefore) +
          "</b></div>"
        : "") +
      (t
        ? '<div class="row"><span>موردين بعد الترحيل</span><b class="mono">' +
          s(t.supAfter) +
          "</b></div>"
        : "") +
      (t
        ? '<div class="row"><span>أكواد موردين اتصلحت</span><b>' +
          s(t.supIdsFixed || (i && i.fixed) || 0) +
          "</b></div>"
        : "") +
      '<div class="row"><span>نسخة ما قبل الترحيل</span><b>' +
      (n ? s(Math.round(n.length / 1024)) + " كيلو بايت محفوظة" : "مش موجودة") +
      "</b></div>" +
      (function () {
        var t = null,
          i = null;
        try {
          t = JSON.parse(
            localStorage.getItem("qarar2.fixdigits.report.v1") || "null",
          );
        } catch (t) {}
        try {
          i = localStorage.getItem("qarar2.snapshot.fixdigits.v1");
        } catch (t) {}
        return t || i
          ? (t
              ? '<div class="row"><span>أرقام في الأسماء اتصلحت</span><b>' +
                s(t.itemsChanged) +
                " صنف · " +
                s(t.fieldsChanged) +
                " خانة</b></div>"
              : "") +
              '<div class="row"><span>نسخة ما قبل تصحيح الأرقام</span><b>' +
              (i
                ? s(Math.round(i.length / 1024)) + " كيلو بايت محفوظة"
                : "مش موجودة") +
              "</b></div>"
          : "";
      })() +
      '</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      (n
        ? '<button class="btn" onclick="window.__qSnapDownload&&window.__qSnapDownload()">نزّل نسخة ما قبل الترحيل (JSON)</button>'
        : "") +
      (localStorage.getItem("qarar2.snapshot.fixdigits.v1")
        ? '<button class="btn" onclick="window.__qDigitsSnapDownload&&window.__qDigitsSnapDownload()">نزّل نسخة ما قبل تصحيح الأرقام (JSON)</button>'
        : "") +
      '<button class="btn" onclick="window.__qarar2&&window.__qarar2.go(\'backup\')">النسخ الاحتياطي</button></div><div style="font-size:11.5px;color:var(--text-2);margin-top:8px;line-height:1.7">' +
      (t
        ? "الصنف والمورد بقى لهم مصدر واحد: الأصناف في المخزون والكاشير بيقرا منها، والموردين في دفتر الموردين. "
        : "") +
      (e
        ? "تصحيح الأرقام مس أسماء الأصناف ووصفها بس — الأرقام المالية والمخزون والباركود ما اتلمسوش. "
        : "") +
      "النسخ اللي فوق اتاخدت تلقائيًا قبل أي تعديل.</div></div></div>"
    );
  }
  function J() {
    try {
      return (window.QBUILD && window.QBUILD.id) || "dev";
    } catch (t) {
      return "dev";
    }
  }
  var SET_TABS = [
    { id: "acc", t: "الحساب", keys: ["الحساب", "تحديث النسخة", "إعداد المحل", "سجل الدخول", "معالج"] },
    { id: "look", t: "الشكل", keys: ["شكل التطبيق"] },
    { id: "data", t: "البيانات", keys: ["توحيد المصدر", "البيانات التجريبية", "استيراد", "نسخة احتياطية"] },
    { id: "act", t: "نشاطك", keys: ["أنواع النشاط"] },
    { id: "more", t: "متقدم", keys: [] }
  ];
  function settingsTabs() {
    try {
      var v = document.getElementById("view");
      if (!v || v.querySelector(".set-tabs")) return;
      var head = null, panels = [];
      [].slice.call(v.children).forEach(function (el) {
        if (!head && el.tagName === "H1") { head = el; return; }
        if (el.nodeType === 1 && !el.classList.contains("set-tabs")) panels.push(el);
      });
      if (panels.length < 3) return;
      function groupOf(el) {
        var h = el.querySelector ? el.querySelector("h2,h3") : null;
        var t = (h ? h.textContent : (el.textContent || "").slice(0, 80)) || "";
        for (var i = 0; i < SET_TABS.length; i++) {
          var ks = SET_TABS[i].keys;
          for (var j = 0; j < ks.length; j++) if (t.indexOf(ks[j]) > -1) return SET_TABS[i].id;
        }
        return "more";
      }
      var counts = {};
      panels.forEach(function (el) {
        var g = groupOf(el);
        el.setAttribute("data-set", g);
        counts[g] = (counts[g] || 0) + 1;
      });
      var bar = document.createElement("div");
      bar.className = "set-tabs";
      bar.setAttribute("role", "tablist");
      var html = "";
      SET_TABS.forEach(function (x) {
        if (!counts[x.id]) return;
        html += '<button type="button" class="set-tab" role="tab" data-set-tab="' + x.id + '">' + x.t + "</button>";
      });
      bar.innerHTML = html;
      var firstBody = null;
      for (var pi = 0; pi < panels.length; pi++) {
        if (!panels[pi].querySelector || !panels[pi].querySelector("h1")) { firstBody = panels[pi]; break; }
      }
      v.insertBefore(bar, firstBody || panels[0]);
      function pick(id) {
        [].slice.call(bar.children).forEach(function (b) {
          var on = b.getAttribute("data-set-tab") === id;
          b.classList.toggle("on", on);
          b.setAttribute("aria-selected", on ? "true" : "false");
        });
        panels.forEach(function (el) {
          el.style.display = el.getAttribute("data-set") === id ? "" : "none";
        });
        try { window.scrollTo(0, 0); } catch (e) {}
      }
      bar.addEventListener("click", function (e) {
        var b = e.target && e.target.closest ? e.target.closest("[data-set-tab]") : null;
        if (b) pick(b.getAttribute("data-set-tab"));
      });
      pick(bar.children.length ? bar.children[0].getAttribute("data-set-tab") : "acc");
    } catch (e) {}
  }
  function Y(i) {
    return (
      (function (i) {
        return (
          L("الإعدادات", "الحساب والبيانات والإصدار", "") +
          K() +
          (window.QTheme
            ? '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>شكل التطبيق</h2><div class="spacer"></div><span class="chip">احترافي نهاري — افتراضي</span></div><div style="padding:14px">' +
              window.QTheme.picker() +
              '<div style="font-size:11.5px;color:var(--text-2);margin-top:10px">الوضع النهاري السريع موجود كزرار في الهيدر. الاختيار بيتحفظ على الجهاز.</div></div></div>'
            : "") +
          '<div class="panel"><div class="panel-head"><h2>الحساب</h2></div><div style="padding:14px"><div class="telemetry"><div class="row"><span>الاسم</span><b>' +
          o((i && i.name) || "—") +
          '</b></div><div class="row"><span>البريد</span><b class="mono" style="letter-spacing:0">' +
          o((i && i.email) || "—") +
          '</b></div><div class="row"><span>كلمة السر</span><b>مشفّرة على جهازك</b></div><div class="row"><span>مكان التخزين</span><b>على الجهاز — والمزامنة اختيارية</b></div><div class="row"><span>مزامنة بين موبايلات</span><b>اختيارية من «المزامنة والسحابة»</b></div><div class="row"><span>مزامنة حية مع جوجل شيت</span><b style="color:var(--orange)">مش متاحة لسه</b></div><div class="row"><span>تطبيق أندرويد</span><b style="color:var(--muted)">بيتثبت من المتصفح</b></div><div class="row"><span>فهم الكلام</span><b style="color:var(--muted)">بالاحصاء من بيانات محلك — مش موديل متدرب</b></div><div class="row"><span>المحل</span><b>' +
          o((t.profile && t.profile.shop) || "مش متسجل") +
          '</b></div><div class="row"><span>النشاط</span><b>' +
          o((t.profile && t.profile.activity) || ((window.QD && window.QD.load && (window.QD.load() || {}).profile) || {}).activity || "—") +
          '</b></div><div class="row"><span>نسخة الكود</span><b class="mono" style="letter-spacing:0">' +
          o(J()) +
          '</b></div><div class="row"><span>المدينة</span><b>' +
          o((t.profile && t.profile.city) || "—") +
          '</b></div></div></div></div><div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تحديث النسخة</h2><div class="spacer"></div><span class="chip">' +
          o(J()) +
          '</span></div><div style="padding:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn primary" onclick="window.__qForceUpdate&&window.__qForceUpdate()">حدّث النسخة دلوقتي</button><span style="font-size:11.5px;color:var(--dim);flex:1;min-width:220px">بيمسح الكاش القديم ويجيب آخر نسخة من الشبكة. بياناتك مش بتتمسح — الكاش بس.</span></div></div><div id="methHost" style="margin-top:14px">' +
          (window.QMethods ? window.QMethods.render() : "") +
          '</div><div id="guardHost" style="margin-top:14px">' +
          (window.QGuard ? window.QGuard.render() : "") +
          '</div><div id="vTypesHost" style="margin-top:14px">' +
          (window.QVerticals ? window.QVerticals.picker() : "") +
          '</div><div class="panel" style="margin-top:14px"><div class="panel-head"><h2>إعداد المحل</h2><div class="spacer"></div><span class="chip">خطوات</span></div><div style="padding:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn" id="btnSetup">شغّل معالج الإعداد من الأول</button><span style="font-size:11.5px;color:var(--dim)">بيفتح نفس خطوات أول دخول: المحل، الأصناف، الموردين، العملاء، المصاريف.</span></div></div>' +
          (window.QTestData &&
          ((e = window.QTestData.details()).dataset || e.tracked)
            ? '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>البيانات التجريبية</h2><div class="spacer"></div><span class="tag warn">موجودة</span></div><div style="padding:14px"><div class="telemetry">' +
              (e.dataset
                ? '<div class="row"><span>داتاسِت التطبيق التجريبي</span><b>' +
                  s(e.datasetRows) +
                  " سجل (أصناف، طلبات، عملاء، موردين، مشاريع)</b></div>"
                : "") +
              (e.tracked
                ? '<div class="row"><span>سجلات اتسجلت في وضع الاختبار</span><b>' +
                  s(e.tracked) +
                  " سجل</b></div>"
                : "") +
              '<div class="row"><span>بياناتك انت</span><b style="color:var(--ok)">مش هتتلمس — المسح بيمسح التجريبي بس</b></div></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px"><button class="btn primary" id="btnPurgeDemo">امسح البيانات التجريبية</button></div><div style="font-size:11.5px;color:var(--dim);margin-top:8px">المسح بيرجّع التطبيق فاضي (مش بيرجّع داتا وهمية تانية)، والشارة «بيانات تجريبية» في الهيدر بتختفي أول ما تمسح.</div></div></div>'
            : "") +
          '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>📥 استيراد وتصدير إكسل (أوفلاين)</h2><div class="spacer"></div><span class="chip">بدون إنترنت</span></div><div style="padding:14px;display:flex;gap:10px;flex-wrap:wrap;align-items:center"><button class="btn primary" id="btnImport">استيراد من إكسل</button><button class="btn" id="btnExportXlsx">تصدير إكسل</button><button class="btn" id="btnPrint">اطبع / احفظ PDF</button><button class="btn" id="btnExport">تصدير JSON</button><span style="flex-basis:100%;font-size:11.5px;color:var(--dim)">الاستيراد بيقرا إكسل أو CSV ويعرض أول 5 صفوف وتقرير أخطاء قبل الحفظ. التصدير بيعمل ملف باسم فيه تاريخ النهاردة. PDF بيطلع من نافذة الطباعة في المتصفح (احفظ كـPDF) — مفيش مكتبة PDF خارجية.</span></div></div>' +
          (n && ("owner" === n.role || "manager" === n.role) && window.QIDs
            ? '<div id="ownerIdsHost">' + window.QIDs.ownerPanel() + "</div>"
            : "")
        );
        var e;
      })(i) +
      (window.QActs && window.QActs.logPanel ? window.QActs.logPanel() : "")
    );
  }
  function $() {
    return window.QClinic
      ? window.QClinic.render()
      : '<div class="panel"><div style="padding:20px">العيادة مش محمّلة.</div></div>';
  }
  function X(t) {
    return ((window.__cTab = t), $());
  }
  function Z(t) {
    return "⁦" + Math.round(t || 0).toLocaleString("en-US") + "⁩ ج";
  }
  ((window.__cmpUpdate = function () {
    var i = a("cmpItem"),
      n = a("cmpPrice"),
      e = a("cmpOut");
    if (i && n && e) {
      var d = t.items.filter(function (t) {
        return t.id === i.value;
      })[0];
      if (d) {
        var o = Number(String(n.value).replace(/[^\d.]/g, "")) || 0,
          c = Math.round(30 * (d.daily || 0)),
          l = d.price - d.cost,
          p = d.price - 1 - d.cost,
          u = p > 0 ? Math.ceil((c * l) / p) : 0,
          v = Math.max(0, u - c),
          w = c * l;
        e.innerHTML =
          '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px"><div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">سعرك مقابل المنافس</div><div style="font-size:13px;line-height:1.7;margin-top:6px">سعرك ' +
          r(d.price) +
          " · المنافس " +
          (o > 0 ? r(o) : "مش متسجل") +
          (o > 0 ? " · فرق " + r(d.price - o) : "") +
          '</div></div><div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">لو نزلت جنيه</div><div style="font-size:13px;line-height:1.7;margin-top:6px">هامش الوحدة من ' +
          r(l) +
          " لـ " +
          r(p) +
          ". عشان تحافظ على ربح الشهر (" +
          r(w) +
          ") محتاج تبيع <b>" +
          s(u) +
          "</b> وحدة بدل " +
          s(c) +
          (v > 0
            ? " — يعني <b>+" + s(v) + " وحدة</b> في الشهر."
            : " — يعني مفيش فرق.") +
          '</div></div><div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">لو ثبت سعرك</div><div style="font-size:13px;line-height:1.7;margin-top:6px">ربحك ثابت ' +
          r(w) +
          " على " +
          s(c) +
          " وحدة. أي نزول في الكمية بيقلله بنفس نسبة الهامش (" +
          r(l) +
          " للوحدة).</div></div></div>";
      } else e.textContent = "اختار صنف.";
    }
  }),
    (window.QClinicDecision = G),
    (window.__qDigitsSnapDownload = function () {
      try {
        var t = localStorage.getItem("qarar2.snapshot.fixdigits.v1");
        if (!t) return;
        var i = new Blob([t], { type: "application/json" }),
          n = document.createElement("a");
        ((n.href = URL.createObjectURL(i)),
          (n.download =
            "qarar-predigits-" +
            new Date().toISOString().slice(0, 10) +
            ".json"),
          document.body.appendChild(n),
          n.click(),
          n.remove(),
          setTimeout(function () {
            URL.revokeObjectURL(n.href);
          }, 2e3));
        try {
          window.QUI &&
            window.QUI.toast &&
            window.QUI.toast("اتنزلت نسخة ما قبل تصحيح الأرقام");
        } catch (t) {}
      } catch (t) {}
    }),
    (window.__qSnapDownload = function () {
      try {
        var t = localStorage.getItem("qarar2.snapshot.premigrate.v1");
        if (!t) return;
        var i = new Blob([t], { type: "application/json" }),
          n = document.createElement("a");
        ((n.href = URL.createObjectURL(i)),
          (n.download =
            "qarar-premigrate-" +
            new Date().toISOString().slice(0, 10) +
            ".json"),
          document.body.appendChild(n),
          n.click(),
          n.remove(),
          setTimeout(function () {
            URL.revokeObjectURL(n.href);
          }, 2e3));
        try {
          window.QUI &&
            window.QUI.toast &&
            window.QUI.toast("اتنزلت نسخة ما قبل الترحيل");
        } catch (t) {}
      } catch (t) {}
    }),
    (m.extras = "الإضافات"));
  function missingPanel(title, detail) {
    return '<div class="page-head"><div><h1>' + o(title || "الشاشة دي") + '</h1>' +
      '<div class="desc">الشاشة دي مش متاحة في النسخة الحالية.</div></div></div>' +
      '<div class="panel" style="padding:22px;line-height:1.95" role="alert">' +
      '<b>مش هنعرض شاشة فاضية ونعمل نفسنا شغالين.</b><br>' + o(detail || "وحدة الشاشة دي مش محمّلة أو لسه ما اتبنتش. بياناتك زي ما هي ومفيش حاجة اتغيرت.") +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      '<button class="btn primary" data-go="hub" style="min-height:48px">ارجع للرئيسية</button>' +
      '<button class="btn" data-go="cashier" style="min-height:48px">الكاشير</button>' +
      '<button class="btn" data-go="stock" style="min-height:48px">المخزون</button></div></div>';
  }
  function mbUnavailable(title) {
    return missingPanel(title, "شاشات صيانة الموبايل (استلام جهاز / تذاكر إصلاح / قطع / تقارير) لسه ما اتبنتش كوحدة شغالة في النسخة دي، فمش هنفتحها كأنها جاهزة. لحد ما تتبني: استخدم «الأجهزة» لاستلام وتتبع الأجهزة، أو «الورشة» لتذاكر الشغل، والمخزون للقطع.");
  }

  var tt = {
      extras: function () {
        return window.QExtras ? window.QExtras.render() : "";
      },
      subscription: function () {
        return (window.QSub ? window.QSub.render() : "") +
          (window.QManualPay ? window.QManualPay.render() : "");
      },
      expenses: function () {
        return window.QExpenses ? window.QExpenses.render() : "";
      },
      invoices: function () {
        return window.QInvoices ? window.QInvoices.render() : "";
      },
      crm: function () {
        return window.QCRM ? window.QCRM.render() : "";
      },
      growth: function () {
        return window.QGrowth ? window.QGrowth.render() : "";
      },
      cashier: function () {
        return window.QQuick ? window.QQuick.cashierView() : "";
      },
      dayclose: function () {
        return window.QQuick ? window.QQuick.dayCloseView() : "";
      },
      start: function () {
        return window.QQuick ? window.QQuick.startView() : "";
      },
      hub: function () {
        return (
          U() +
          (function () {
            if (!window.QAll) return "";
            var t = window.QAll.totals();
            if (!t.count) return "";
            var i = Object.keys(t.byType),
              n = i
                .map(function (i) {
                  var n = t.byType[i];
                  return (
                    "<tr><td><b>" +
                    o(n.name) +
                    '</b></td><td class="num">' +
                    s(n.count) +
                    '</td><td class="num">' +
                    s(n.open) +
                    '</td><td class="num">' +
                    (n.late
                      ? '<span class="tag bad">' + s(n.late) + "</span>"
                      : s(0)) +
                    '</td><td class="num">' +
                    Z(n.due) +
                    "</td></tr>"
                  );
                })
                .join(""),
              e =
                null == t.margin
                  ? '<div class="kpi-v">•••</div><div class="kpi-d">الهامش مخفي — صلاحية التكلفة مش مفتوحة</div>'
                  : '<div class="kpi-v">' +
                    Z(t.margin) +
                    '</div><div class="kpi-d">بعد التكلفة المسجلة</div>',
              a =
                window.QExpenses && window.QExpenses.allSummary
                  ? window.QExpenses.allSummary()
                  : { due: 0, count: 0 },
              r = window.QAll.alerts ? window.QAll.alerts() : [],
              d = r.length
                ? '<div style="padding:0 14px 12px"><div class="qm-note warn" style="margin-bottom:8px">' +
                  s(r.length) +
                  " تنبيه محسوب من قواعد التعريف (متأخر بعد 7 أيام من الاستحقاق · ضمان قبل انتهائه بـ30 يوم)</div>" +
                  r
                    .slice(0, 6)
                    .map(function (t) {
                      return (
                        '<div style="display:flex;gap:8px;padding:7px 0;border-bottom:1px solid var(--border);font-size:12px"><span class="tag ' +
                        ("late" === t.kind ? "bad" : "warn") +
                        '">' +
                        ("late" === t.kind ? "متأخرة" : "ضمان") +
                        '</span><span style="color:var(--text-2)">' +
                        o(t.text) +
                        "</span></div>"
                      );
                    })
                    .join("") +
                  "</div>"
                : "";
            return (
              '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>كل الأنواع — من المخزن الموحّد</h2><div class="spacer"></div><span class="chip">' +
              s(i.length) +
              ' نوع</span><span class="chip' +
              (t.late ? " red" : "") +
              '">' +
              s(t.late) +
              ' متأخر</span></div><div class="kpis" style="grid-template-columns:repeat(6,1fr);padding:0 14px 10px"><div class="kpi"><div class="kpi-t">إجمالي الشغل</div><div class="kpi-v">' +
              s(t.count) +
              '</div><div class="kpi-d">في كل الأنواع</div></div><div class="kpi"><div class="kpi-t">مفتوح</div><div class="kpi-v">' +
              s(t.open) +
              '</div><div class="kpi-d">لسه ماخلصش</div></div><div class="kpi"><div class="kpi-t">متأخر</div><div class="kpi-v">' +
              s(t.late) +
              '</div><div class="kpi-d">عدّى استحقاقه</div></div><div class="kpi"><div class="kpi-t">مستحق لي (على العملاء)</div><div class="kpi-v">' +
              Z(t.due) +
              '</div><div class="kpi-d">بعد التحصيل</div></div><div class="kpi"><div class="kpi-t">مستحق عليّ (مصاريف)</div><div class="kpi-v">' +
              Z(a.due) +
              '</div><div class="kpi-d">' +
              s(a.count) +
              ' بند لسه متدفعش</div></div><div class="kpi"><div class="kpi-t">الهامش</div>' +
              e +
              "</div>" +
              (t.depositsHeld > 0
                ? '<div class="kpi"><div class="kpi-t">تأمينات محجوزة</div><div class="kpi-v">' +
                  Z(t.depositsHeld) +
                  '</div><div class="kpi-d">التزام على المحل — مش إيراد ولا داخل الهامش</div></div>'
                : "") +
              '</div><div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>النوع</th><th>الشغل</th><th>مفتوح</th><th>متأخر</th><th>مستحق</th></tr></thead><tbody>' +
              n +
              "</tbody></table></div>" +
              d +
              (t.costHidden
                ? '<div style="padding:10px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">' +
                  s(t.costHidden) +
                  " شغلة تكلفتها مش ظاهرة لدورك، فمجموع الهامش مش محسوب بدقة.</div>"
                : "") +
              "</div>"
            );
          })()
        );
      },
      wear: function () {
        return window.QWear ? window.QWear.render("sell") : "";
      },
      "wear-stock": function () {
        return window.QWear ? window.QWear.render("stock") : "";
      },
      "wear-return": function () {
        return window.QWear ? window.QWear.render("return") : "";
      },
      "wear-report": function () {
        return window.QWear ? window.QWear.render("report") : "";
      },
      ws: function () {
        return window.QWorkshop ? window.QWorkshop.render("reception") : "";
      },
      "ws-board": function () {
        return window.QWorkshop ? window.QWorkshop.render("board") : "";
      },
      "ws-parts": function () {
        return window.QWorkshop ? window.QWorkshop.render("parts") : "";
      },
      "ws-report": function () {
        return window.QWorkshop ? window.QWorkshop.render("report") : "";
      },
      /* شاشات صيانة الموبايل (mb) ما عندهاش وحدة تنفيذ أصلًا — QMobile
         بتاعة جداول الموبايل ومفيهاش render. بديل صريح بدل TypeError/فراغ. */
      mb: function () { return mbUnavailable("استلام جهاز"); },
      "mb-board": function () { return mbUnavailable("تذاكر الإصلاح"); },
      "mb-parts": function () { return mbUnavailable("القطع والمخزون"); },
      "mb-report": function () { return mbUnavailable("تقارير المحل"); },
      ngr: function () {
        return window.QCarpentry ? window.QCarpentry.render("new") : "";
      },
      "ngr-board": function () {
        return window.QCarpentry ? window.QCarpentry.render("board") : "";
      },
      "ngr-mats": function () {
        return window.QCarpentry ? window.QCarpentry.render("mats") : "";
      },
      "ngr-report": function () {
        return window.QCarpentry ? window.QCarpentry.render("report") : "";
      },
      dv: function () {
        return window.QDevices ? window.QDevices.render("intake") : "";
      },
      "dv-board": function () {
        return window.QDevices ? window.QDevices.render("board") : "";
      },
      "dv-parts": function () {
        return window.QDevices ? window.QDevices.render("parts") : "";
      },
      "dv-report": function () {
        return window.QDevices ? window.QDevices.render("report") : "";
      },
      brain: function () {
        return window.QBrainMath ? window.QBrainMath.view() : "";
      },
      rest: function () {
        return window.QRest ? window.QRest.render("orders") : "";
      },
      "rest-kitchen": function () {
        return window.QRest ? window.QRest.render("kitchen") : "";
      },
      "rest-stock": function () {
        return window.QRest ? window.QRest.render("stock") : "";
      },
      "rest-report": function () {
        return window.QRest ? window.QRest.render("report") : "";
      },
      pharm: function () {
        return window.QPharm ? window.QPharm.render("sell") : "";
      },
      "pharm-stock": function () {
        return window.QPharm ? window.QPharm.render("stock") : "";
      },
      "pharm-rx": function () {
        return window.QPharm ? window.QPharm.render("rx") : "";
      },
      "pharm-report": function () {
        return window.QPharm ? window.QPharm.render("report") : "";
      },
      clinic: function () {
        return ((window.__cTab = "today"), $());
      },
      "clinic-book": function () {
        return X("book");
      },
      "clinic-patients": function () {
        return X("patients");
      },
      "clinic-history": function () {
        return X("history");
      },
      "clinic-report": function () {
        return X("report");
      },
      "clinic-setup": function () {
        return X("setup");
      },
      orders: function () {
        var i = (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).slice(-120).reverse(),
          n = i.reduce(function (t, i) {
            return t + i.total;
          }, 0);
        return (
          L(
            "الطلبات",
            "كل أمر بيع مسجل بالتاريخ والعميل والصنف والحالة",
            '<button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير اكسل</button><button class="btn" onclick="window.QIO&&window.QIO.print()">اطبع / PDF</button><button class="btn primary" onclick="window.__qarar2.go(&quot;cashier&quot;)">طلب جديد</button>',
          ) +
          '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
          A("فواتير معروضة", s(i.length), "آخر 120 فاتورة بيع") +
          A("قيمتها", r(n), "قبل التحصيل") +
          A(
            "مدفوع",
            r(
              i
                .filter(function (t) {
                  return "مدفوع" === t.status;
                })
                .reduce(function (t, i) {
                  return t + i.total;
                }, 0),
            ),
            s(
              i.filter(function (t) {
                return "مدفوع" === t.status;
              }).length,
            ) + " طلب",
          ) +
          A(
            "متأخر",
            r(
              i
                .filter(function (t) {
                  return "متأخر" === t.status;
                })
                .reduce(function (t, i) {
                  return t + i.total;
                }, 0),
            ),
            s(
              i.filter(function (t) {
                return "متأخر" === t.status;
              }).length,
            ) + " طلب",
          ) +
          '</div><div class="panel"><div class="panel-head"><h2>سجل الطلبات</h2><div class="spacer"></div><span class="chip">' +
          s(i.length) +
          ' صف</span></div><div class="tbl-wrap"><table><thead><tr><th>رقم الطلب</th><th>التاريخ</th><th>العميل</th><th>الصنف</th><th>كمية</th><th>القيمة</th><th>التكلفة</th><th>هامش</th><th>الحالة</th><th>المتبقي</th></tr></thead><tbody>' +
          i
            .map(function (t) {
              var i = t.total
                  ? Math.round(((t.total - t.cost) / t.total) * 100)
                  : 0,
                n =
                  "مدفوع" === t.status
                    ? "ok"
                    : "متأخر" === t.status
                      ? "bad"
                      : "warn";
              return (
                '<tr><td class="num mono" style="font-size:11px">' +
                o(t.id) +
                '</td><td class="num">' +
                o(window.QAr ? window.QAr.date(t.date) : t.date) +
                "</td><td>" +
                o(t.customer) +
                "</td><td>" +
                o(t.item) +
                '</td><td class="num">' +
                s(t.qty) +
                '</td><td class="num">' +
                r(t.total) +
                '</td><td class="num" style="color:var(--muted)">' +
                h(t.cost) +
                '</td><td class="num">' +
                w(i + "٪") +
                '</td><td><span class="tag ' +
                n +
                '">' +
                o(t.status) +
                '</span></td><td class="num" style="color:var(--dim)">' +
                (t.due > 0 ? r(t.due) : "—") +
                "</td></tr>"
              );
            })
            .join("") +
          '</tbody><tfoot><tr><td colspan="5">الإجمالي</td><td class="num">' +
          r(n) +
          '</td><td class="num">' +
          r(
            i.reduce(function (t, i) {
              return t + i.cost;
            }, 0),
          ) +
          '</td><td colspan="3"></td></tr></tfoot></table></div></div>'
        );
      },
      stock: function () {
        var n,
          e,
          a,
          d,
          c,
          l,
          p,
          u,
          v,
          w = t.items.slice().sort(function (t, i) {
            return t.days - i.days;
          });
        return (
          L(
            "المخزون",
            "تغطية كل صنف بالأيام ومتى يحتاج طلب",
            '<button class="btn" onclick="window.__qCatalogOpen&&window.__qCatalogOpen()">كتالوج ' +
              o(F()) +
              '</button><button class="btn" onclick="window.__qNewItem&&window.__qNewItem()">صنف جديد</button><button class="btn" onclick="window.__qStocktake&&window.__qStocktake()">جرد</button><button class="btn primary" onclick="window.__qarar2&&window.__qarar2.go(\'purchasing\')">أمر شراء</button>',
          ) +
          '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
          A("أصناف", s(w.length), "في الكتالوج") +
          A("قيمة المخزون", msk(r(i.stockValue)), "بسعر التكلفة") +
          A("تحت 7 أيام", s(i.lowCount), "محتاجة طلب") +
          (function () {
            /* المتوسط على الأصناف اللي ليها مبيعات فعلية بس — الصنف اللي مبيعاته صفر
               مفيش ليه تغطية أصلًا، ولو دخل المتوسط بيرفع رقم مش حقيقي */
            var cov = w
              .filter(function (x) {
                var d = x.dailyCalc != null ? x.dailyCalc : x.daily;
                return typeof d === "number" && isFinite(d) && d > 0;
              })
              .map(function (x) { return x.days; })
              .filter(function (d) { return typeof d === "number" && isFinite(d) && d > 0; });
            var avg = cov.length
              ? Math.round(cov.reduce(function (t, d) { return t + d; }, 0) / cov.length)
              : null;
            return A(
              "متوسط التغطية",
              avg === null ? "—" : avg + " يوم",
              cov.length ? "على " + cov.length + " صنف ليه مبيعات" : "مفيش مبيعات متسجلة لسه",
            );
          })() +
          '</div><div class="panel"><div class="panel-head"><h2>أصناف مرتبة بالتغطية</h2><div class="spacer"></div><span class="chip">أقل تغطية الأول</span></div><div class="tbl-wrap"><table><thead><tr><th>الصنف</th><th>الكود</th><th>الفئة</th><th>المخزون</th><th>بيع/يوم</th><th>تغطية</th><th></th><th>تكلفة</th><th>سعر</th><th>مورد</th><th></th></tr></thead><tbody>' +
          w
            .map(function (t) {
              var i = Math.max(
                  3,
                  Math.min(100, (Math.min(t.days, 60) / 60) * 100),
                ),
                n = t.days < 7 ? "bad" : t.days < 14 ? "warn" : "ok";
              return (
                '<tr><td style="font-weight:700">' +
                o(t.name) +
                (t.extra && Object.keys(t.extra).length
                  ? '<div style="font-size:10.5px;color:var(--dim)">' +
                    Object.keys(t.extra)
                      .map(function (i) {
                        return o(i) + ": " + o(t.extra[i]);
                      })
                      .join(" · ") +
                    "</div>"
                  : "") +
                '</td><td class="num mono" style="font-size:11px;color:var(--muted)">' +
                o(t.id) +
                '</td><td style="color:var(--muted)">' +
                o(t.cat) +
                '</td><td class="num">' +
                s(t.stock) +
                '<span style="font-size:10px;color:var(--dim)"> ' +
                o(t.unit || "") +
                '</span></td><td class="num">' +
                (t.dailyCalc != null ? t.dailyCalc : t.daily) +
                '</td><td class="num"><span class="tag ' +
                n +
                '">' +
                (t.days > 200 ? "—" : t.days + " يوم") +
                '</span></td><td><div class="bar' +
                (t.days < 7 ? " gold" : "") +
                '"><i style="width:' +
                i +
                '%"></i></div></td><td class="num">' +
                h(t.cost) +
                '</td><td class="num">' +
                r(t.price) +
                '</td><td style="color:var(--muted)">' +
                o(t.supplier) +
                '</td><td><button type="button" class="btn sm ghost" data-id="' + o(t.id) +
                '" aria-label="تعديل صنف ' + o(t.name) +
                '" onclick="try{sessionStorage.setItem(\'qarar.editItemId\',this.dataset.id)}catch(e){};window.__qarar2&&window.__qarar2.go(\'items-pro\')">✎ تعديل</button></td></tr>'
              );
            })
            .join("") +
          "</tbody></table></div></div>" +
          ((p = (function () {
            /* حاسبة إعادة طلب موصولة: بيع/يوم آخر 30 يوم من الفواتير ناقص
               المرتجع، مدة توريد من الصنف/المورد، سقف صلاحية، وسقف كاش مؤكد
               من الخزنة. بيانات ناقصة = حالة صريحة، عمرها ما تبقى «تمام». */
            var budget = i && i.cashKnown ? Math.max(0, Math.round(i.cash)) : null;
            var rows = t.items.map(function (it) {
              var daily = it.dailyCalc != null ? it.dailyCalc : (Number(it.daily) || 0);
              var lead = it.leadCalc !== undefined ? it.leadCalc : (it.lead == null || it.lead === "" ? null : Number(it.lead));
              var stock = Number(it.stock) || 0, unitCost = Number(it.cost) || 0;
              var missing = [];
              if (!(daily > 0)) missing.push("مبيعات آخر 30 يوم");
              if (lead == null || !isFinite(lead)) missing.push("مدة التوريد (صنف/مورد)");
              var point = missing.length ? null : Math.round(daily * lead + 7 * daily);
              var need = missing.length ? 0 : Math.max(0, Math.ceil(daily * (lead + 14)) - stock);
              var qty0 = need, notes = [];
              var exp = it.expiryDaysCalc !== undefined ? it.expiryDaysCalc : (typeof it.expiry === "number" ? it.expiry : null);
              if (!missing.length && exp != null && need > 0) {
                var sellable = Math.floor(daily * Math.max(0, exp));
                /* سقف DIOS الموحد: يتباع في نافذة الصلاحية ناقص مخزون؛
                   لا خصم lead مرة تانية حتى لا تخالف الحاسبة الذهبية 18. */
                var cap = Math.max(0, sellable - stock);
                if (cap < qty0) { qty0 = cap; notes.push("سقف صلاحية: يتباع ~" + sellable + " قبل انتهاء " + exp + " يوم"); }
              }
              var state, cls;
              if (stock <= 0 && missing.length) { state = "نفد — بيانات ناقصة"; cls = "bad"; }
              else if (stock <= 0) { state = "نفد — اطلب دلوقتي"; cls = "bad"; }
              else if (missing.length) { state = "بيانات ناقصة"; cls = "warn"; }
              else if (stock <= daily * lead) { state = "اطلب دلوقتي"; cls = "bad"; }
              else if (stock <= point) { state = "قرب يخلص"; cls = "warn"; }
              else { state = "تمام"; cls = "ok"; }
              if (missing.length) notes.push("ناقص: " + missing.join(" + ") + " — كمّلها من تعديل الصنف/المورد أو سجّل مبيعات");
              return { i: it, daily: daily, lead: lead, leadSource: it.leadSource || "", stock: stock,
                point: point, need: need, qty0: qty0, orderQty: qty0, unitCost: unitCost,
                cost: 0, state: state, cls: cls, missing: missing, notes: notes, exp: exp,
                urgency: cls === "bad" ? 0 : cls === "warn" ? 1 : 2 };
            }).sort(function (a, b) {
              return a.urgency - b.urgency || (a.stock - (a.point || 0)) - (b.stock - (b.point || 0));
            });
            var rem = budget;
            rows.forEach(function (row) {
              if (budget != null && row.qty0 > 0) {
                var afford = row.unitCost > 0 ? Math.floor(rem / row.unitCost) : row.qty0;
                if (afford < row.qty0) { row.orderQty = Math.max(0, afford); row.notes.push("سقف ميزانية: الكاش المؤكد يكفي " + row.orderQty + " من " + row.qty0); }
                rem -= row.orderQty * row.unitCost;
              }
              row.cost = row.orderQty * row.unitCost;
            });
            rows.budget = budget; rows.remaining = rem;
            rows.needCost = rows.reduce(function (a, x) { return a + x.qty0 * x.unitCost; }, 0);
            rows.missingCount = rows.filter(function (x) { return x.missing.length; }).length;
            return rows;
          })()),
          (u = p.filter(function (t) {
            return t.cls !== "ok" && t.orderQty > 0;
          })),
          (v = u.reduce(function (t, i) {
            return t + i.cost;
          }, 0)),
          '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>حاسبة إعادة الطلب</h2><div class="spacer"></div><span class="chip">بيع/يوم: آخر 30 يوم ناقص مرتجع</span><span class="chip">أمان 7 أيام</span><span class="tag ' +
            (u.length ? "bad" : p.missingCount ? "warn" : "ok") +
            '">' +
            s(u.length) +
            ' صنف محتاج طلب</span>' +
            (p.missingCount ? '<span class="tag warn">' + s(p.missingCount) + ' بيانات ناقصة</span>' : "") +
            '<span class="tag warn">تكلفة مقترحة بعد الصلاحية/الميزانية ' + h(v) + '</span>' +
            (p.budget != null
              ? '<span class="tag ' + (p.remaining >= 0 ? "ok" : "bad") + '">كاش مؤكد ' + h(p.budget) + ' · متبقي بعد الشراء ' + h(p.remaining) + '</span>'
              : '<span class="tag warn">الكاش غير مؤكد — التوصية توضيحية ومش قابلة اعتماد لحد ما الخزنة تتسجل</span>') +
            '</div><div class="tbl-wrap"><table><thead><tr><th>الصنف</th><th>المخزون</th><th>بيع/يوم (30 يوم)</th><th>مدة التوريد</th><th>نقطة إعادة الطلب</th><th>الكمية المقترحة</th><th>تكلفة الطلب</th><th>الحالة والسبب</th></tr></thead><tbody>' +
            p.map(function (t) {
              return (
                "<tr><td>" + o(t.i.name) +
                '</td><td class="num">' + s(t.stock) +
                '</td><td class="num">' + (t.daily > 0 ? t.daily : "0 — مفيش مبيعات") +
                '</td><td class="num">' + (t.lead == null ? "ناقصة" : t.lead + " يوم" + (t.leadSource ? " (" + o(t.leadSource) + ")" : "")) +
                '</td><td class="num">' + (t.point == null ? "—" : s(t.point)) +
                '</td><td class="num"><b>' + (t.orderQty ? s(t.orderQty) : "—") + "</b>" +
                (t.qty0 > t.orderQty ? '<div style="font-size:10.5px;color:var(--dim)">الاحتياج قبل الميزانية ' + s(t.qty0) + "</div>" : "") +
                '</td><td class="num">' + (t.cost ? r(t.cost) : "—") +
                '</td><td><span class="tag ' + t.cls + '">' + t.state + "</span>" +
                (t.notes.length ? '<div style="font-size:10.5px;color:var(--dim);max-width:220px">' + o(t.notes.join(" · ")) + "</div>" : "") +
                "</td></tr>"
              );
            }).join("") +
            '</tbody></table></div><div style="padding:0 14px 14px;color:var(--dim);font-size:11.5px">نقطة إعادة الطلب = (بيع/يوم × مدة التوريد) + أمان 7 أيام، والكمية تغطي التوريد + 14 يوم ثم تتسقف بالصلاحية (اللي يتباع قبل الانتهاء) وبالكاش المؤكد من الخزنة بالأولوية. صفر مبيعات أو مدة توريد ناقصة = «بيانات ناقصة» مش «تمام»، ورصيد صفر = نفد. الاعتماد الفعلي من شاشة قرار الشراء/أمر الشراء بعد مراجعة السبب.</div></div>') +
          ((n = t.items
            .filter(function (t) {
              return "number" == typeof t.expiry && t.expiry <= 14;
            })
            .sort(function (t, i) {
              return t.expiry - i.expiry;
            })),
          (e = n.map(function (t) {
            var i = Math.min(t.stock, Math.round((t.dailyCalc != null ? t.dailyCalc : t.daily) * t.expiry)),
              n = Math.max(0, t.stock - i),
              e = t.expiry <= 3 ? 0.3 : t.expiry <= 7 ? 0.2 : 0.1;
            return {
              i: t,
              stuck: n,
              disc: e,
              net: n * (t.price * (1 - e) - t.cost),
              lost: n * t.cost,
            };
          })),
          (a = e.reduce(function (t, i) {
            return t + i.lost;
          }, 0)),
          (d = e.reduce(function (t, i) {
            return t + i.net;
          }, 0)),
          (c = e.reduce(function (t, i) {
            return t + i.stuck;
          }, 0)),
          (l = t.items.filter(function (t) {
            return t.price < t.cost;
          })),
          '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>خصم ذكي قبل انتهاء الصلاحية</h2><div class="spacer"></div><span class="chip">' +
            s(n.length) +
            ' صنف خلال 14 يوم</span><span class="tag ' +
            (n.length ? "bad" : "ok") +
            '">خسارة محتملة ' +
            r(a) +
            "</span></div>" +
            (n.length
              ? '<div class="tbl-wrap"><table><thead><tr><th>الصنف</th><th>المخزون</th><th>هيتبيع قبل الانتهاء</th><th>كمية هتفضل</th><th>أيام متبقية</th><th>خصم مقترح</th><th>خسارة لو انتهت</th><th>صافي لو اتصرفت بالخصم</th></tr></thead><tbody>' +
                e
                  .map(function (t) {
                    var i = t.i;
                    return (
                      "<tr><td>" +
                      o(i.name) +
                      '</td><td class="num">' +
                      s(i.stock) +
                      '</td><td class="num">' +
                      s(Math.min(i.stock, Math.round((i.dailyCalc != null ? i.dailyCalc : i.daily) * i.expiry))) +
                      '</td><td class="num"><b>' +
                      s(t.stuck) +
                      '</b></td><td class="num"><span class="tag ' +
                      (i.expiry <= 5 ? "bad" : "warn") +
                      '">' +
                      i.expiry +
                      ' يوم</span></td><td class="num">' +
                      Math.round(100 * t.disc) +
                      '٪</td><td class="num" style="color:var(--red)">' +
                      r(t.lost) +
                      '</td><td class="num" style="color:' +
                      (t.net >= 0 ? "var(--green)" : "var(--red)") +
                      '">' +
                      r(t.net) +
                      "</td></tr>"
                    );
                  })
                  .join("") +
                '</tbody></table></div><div class="telemetry" style="max-width:none;border-top:1px solid var(--line)"><div class="row"><span>كمية مش هتتبيع قبل الانتهاء</span><b>' +
                s(c) +
                ' وحدة</b></div><div class="row"><span>الخسارة لو سبناها تنتهي</span><b style="color:var(--red)">' +
                r(a) +
                '</b></div><div class="row"><span>الصافي لو اتصرفت بالخصم المقترح</span><b style="color:' +
                (d >= 0 ? "var(--green)" : "var(--red)") +
                '">' +
                r(d) +
                '</b></div><div class="row"><span>الفرق مقابل تركها تنتهي</span><b>' +
                r(d + a) +
                '</b></div></div><div style="padding:0 14px 14px;color:var(--dim);font-size:11.5px">الكمية المتاحة للبيع قبل الانتهاء = بيع/يوم × الأيام الباقية. الخصم المقترح: 30٪ لو فاضل 3 أيام أو أقل، 20٪ لحد 7 أيام، 10٪ لحد 14 يوم.</div>'
              : '<div style="padding:20px;color:var(--muted);font-size:13px">مفيش صنف صلاحيته قربت تخلص في الفترة الجاية.</div>') +
            "</div>" +
            (l.length
              ? '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>أصناف بتتبيع بأقل من تكلفتها</h2><div class="spacer"></div><span class="tag bad">' +
                s(l.length) +
                ' صنف</span></div><div class="tbl-wrap"><table><thead><tr><th>الصنف</th><th>التكلفة</th><th>سعر البيع</th><th>خسارة الوحدة</th><th>لو بعت المخزون كله</th></tr></thead><tbody>' +
                l
                  .map(function (t) {
                    return (
                      "<tr><td>" +
                      o(t.name) +
                      '</td><td class="num">' +
                      h(t.cost) +
                      '</td><td class="num">' +
                      r(t.price) +
                      '</td><td class="num" style="color:var(--red)">' +
                      r(t.cost - t.price) +
                      '</td><td class="num" style="color:var(--red)">' +
                      r((t.cost - t.price) * t.stock) +
                      "</td></tr>"
                    );
                  })
                  .join("") +
                "</tbody></table></div></div>"
              : ""))
        );
      },
      customers: function () {
        return window.QOps
          ? window.QOps.viewCrm()
          : L(
              "العملاء",
              "أرصدة وتكرار شراء لكل عميل",
              '<button class="btn" onclick="window.QIO&&window.QIO.open(\'customers\')">استيراد من اكسل</button><button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير Excel</button><button class="btn">عميل جديد</button>',
            ) +
              '<div class="panel"><div class="panel-head"><h2>سجل العملاء</h2><div class="spacer"></div><span class="chip">' +
              s(t.customers.length) +
              ' عميل</span></div><div class="tbl-wrap"><table><thead><tr><th>الكود</th><th>العميل</th><th>عدد الطلبات</th><th>إجمالي الشراء</th><th>مستحق</th><th>متوسط الطلب</th><th>الحالة</th></tr></thead><tbody>' +
              t.customers
                .map(function (t) {
                  var i = t.orders ? t.revenue / t.orders : 0,
                    n = f().byCust[t.name] || 0,
                    e = n > 2e4 ? "bad" : n > 0 ? "warn" : "ok";
                  return (
                    '<tr><td class="num mono" style="font-size:11px">' +
                    o(t.id) +
                    "</td><td>" +
                    o(t.name) +
                    '</td><td class="num">' +
                    s(t.orders) +
                    '</td><td class="num">' +
                    r(t.revenue) +
                    '</td><td class="num">' +
                    r(n) +
                    '</td><td class="num">' +
                    r(i) +
                    '</td><td><span class="tag ' +
                    e +
                    '">' +
                    (n > 0 ? "عليه مستحق" : "مسدد") +
                    "</span></td></tr>"
                  );
                })
                .join("") +
              "</tbody></table></div></div>";
      },
      employees: function () {
        return window.QOps ? window.QOps.viewEmployees() : "";
      },
      payroll: function () {
        return window.QPay ? window.QPay.view() : "";
      },
      shortages: function () {
        return window.QBranch ? window.QBranch.viewShortages() : "";
      },
      branches: function () {
        return window.QBranch ? window.QBranch.viewBranches() : "";
      },
      work: function () {
        return window.QOps ? window.QOps.viewWork() : "";
      },
      suppliers: function () {
        return (
          L(
            "الموردين",
            "مهل التوريد والالتزام والأرصدة",
            '<button class="btn" onclick="window.QIO&&window.QIO.open(\'suppliers\')">استيراد من اكسل</button><button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير Excel</button><button class="btn" onclick="window.__qNewSupplier&&window.__qNewSupplier()">مورد جديد</button>',
          ) +
          '<div class="panel"><div class="panel-head"><h2>سجل الموردين</h2><div class="spacer"></div><span class="chip">' +
          s(B().length) +
          ' مورد</span></div><div class="tbl-wrap"><table><thead><tr><th>الكود</th><th>المورد</th><th>أصناف</th><th>مهلة</th><th>التزام (OTIF)</th><th></th><th>رصيد</th><th>تقييم</th><th></th></tr></thead><tbody>' +
          B()
            .map(function (t) {
              var otif = Number(t.otif),
                hasOtif = t.otif != null && t.otif !== '' && isFinite(otif),
                i = !hasOtif,
                n = otif >= 90 ? "ok" : otif >= 80 ? "warn" : "bad";
              return (
                '<tr><td class="num mono" style="font-size:11px">' +
                o(t.id) +
                "</td><td>" +
                o(t.name) +
                '</td><td class="num">' +
                s(t.items || 0) +
                '</td><td class="num">' +
                (isFinite(Number(t.lead)) && t.lead != null && t.lead !== '' ? Number(t.lead) + ' يوم' : '—') +
                '</td><td class="num">' +
                (i
                  ? '<span class="tag">لسه</span>'
                  : '<span class="tag ' + n + '">' + otif + "٪</span>") +
                "</td><td>" +
                (i
                  ? '<span style="font-size:11px;color:var(--dim)">مفيش توريدات بعد</span>'
                  : '<div class="bar' +
                    (otif >= 90 ? "" : " gold") +
                    '"><i style="width:' +
                    Math.max(0, Math.min(100, otif || 0)) +
                    '%"></i></div>') +
                '</td><td class="num">' +
                r(t.balance) +
                '</td><td class="num">' +
                (t.rating ? t.rating + " / 5" : "—") +
                '</td><td><button type="button" class="btn sm ghost" data-sup-del="' + o(t.name) +
                '" aria-label="احذف المورد ' + o(t.name) + '" title="احذف المورد" onclick="window.__qSupDel&&window.__qSupDel(this)">✕</button></td></tr>'
              );
            })
            .join("") +
          "</tbody></table></div>" +
          (B().length
            ? ""
            : '<div class="empty"><b>لسه مفيش موردين</b><p>ضيف أول مورد عشان مهل التوريد والالتزام والأرصدة تتحسب من بيانات حقيقية، أو استورد قايمتك من Excel.</p><button class="btn primary" onclick="window.__qNewSupplier&&window.__qNewSupplier()">ضيف أول مورد</button></div>') +
          "</div>"
        );
      },
      money: function () {
        H();
        var n,
          e,
          a = t.orders.slice(-40).reverse(),
          d = a
            .filter(function (t) {
              return "مدفوع" === t.status;
            })
            .reduce(function (t, i) {
              return t + i.total;
            }, 0),
          c = a.reduce(function (t, i) {
            return t + i.cost;
          }, 0),
          l = i.expenses || 0,
          p = l / 30,
          u = p > 0 && i.cashKnown ? Math.floor(i.cash / p) : null,
          v = f(),
          w = Object.keys(v.byCust).sort(function (t, i) {
            return v.byCust[i] - v.byCust[t];
          })[0],
          h = w ? { name: w, due: v.byCust[w] } : null,
          m = Math.round(
            t.items
              .filter(function (t) {
                return t.days > 60;
              })
              .reduce(function (t, i) {
                return t + i.stock * i.cost;
              }, 0),
          ),
          b = (t.expenses || [])
            .filter(function (t) {
              return /تانية|كهربا|ميه|نت/.test(t.name);
            })
            .reduce(function (t, i) {
              return t + i.amount;
            }, 0),
          g =
            '<div class="panel" style="margin-bottom:14px;border-color:rgba(216,183,120,.32)"><div class="panel-head"><h2>تنبيه الكاش</h2><div class="spacer"></div><span class="tag ' +
            (null === u ? "warn" : u < 14 ? "bad" : u < 45 ? "warn" : "ok") +
            '">' +
            (null === u ? "مش محسوبة" : u < 0 ? "الكاش سالب" : u + " يوم") +
            '</span><span class="chip">محسوب من مصاريفك</span></div><div style="padding:14px"><div style="font-size:13.5px;line-height:1.7;margin-bottom:10px">' +
            (null === u
              ? "مسجّلتش مصاريف شهرية، فمش قادر أحسب الكاش هيكفي كام يوم. سجّلها من الإعدادات وهحسبها على طول."
              : u < 14
                ? "بمصاريفك الحالية (" +
                  r(l) +
                  " في الشهر) الكاش اللي معاك (" +
                  r(i.cash) +
                  ") بيكفي حوالي <b>" +
                  u +
                  " يوم</b>."
                : "الكاش (" +
                  r(i.cash) +
                  ") يغطي مصاريف حوالي <b>" +
                  u +
                  " يوم</b>. تحت الثلاثين يوم بيبقى وقت التحرك.") +
            '</div><div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px"><div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">حل 1 · تحصيل</div><div style="font-size:13px;line-height:1.65;margin-top:6px">' +
            (h && h.due > 0
              ? "حصّل من <b>" +
                o(h.name) +
                "</b> " +
                r(h.due) +
                " → الكاش يبقى " +
                r(i.cash + h.due) +
                (p > 0
                  ? " (يعني " + Math.floor((i.cash + h.due) / p) + " يوم)"
                  : "")
              : "مفيش ديون على العملاء تتحصل.") +
            '</div></div><div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">حل 2 · بضاعة واقفة</div><div style="font-size:13px;line-height:1.65;margin-top:6px">' +
            (m > 0
              ? "عندك <b>" +
                r(m) +
                "</b> مخزون تغطيته أكبر من 60 يوم. تصفيته حتى بالتكلفة يدخّل نفس المبلغ."
              : "مفيش مخزون واقف أكتر من 60 يوم.") +
            '</div></div><div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--gold)">حل 3 · تأجيل مصروف</div><div style="font-size:13px;line-height:1.65;margin-top:6px">' +
            (b > 0
              ? "فواتير ومصاريف مرنة: <b>" +
                r(b) +
                "</b> في الشهر. لو أجّلتها شهر، المدة تزيد " +
                (p > 0 ? Math.round(b / p) + " يوم." : "—")
              : "مفيش مصاريف مرنة مسجلة.") +
            "</div></div></div></div></div>";
        return (
          L(
            "الفلوس",
            "داخل وخارج ورصيد جاري — نفس منطق شيت الإكسل",
            '<button class="btn" onclick="window.QIO&&window.QIO.exportAll()">تصدير Excel</button><button class="btn" onclick="window.QIO&&window.QIO.print()">اطبع / PDF</button><button class="btn primary" onclick="window.__qNewMove&&window.__qNewMove()">حركة جديدة</button>',
          ) +
          g +
          (function () {
            var n = new Date();
            n.setHours(0, 0, 0, 0);
            var e,
              a =
                (e = n).getFullYear() +
                "-" +
                String(e.getMonth() + 1).padStart(2, "0") +
                "-" +
                String(e.getDate()).padStart(2, "0"),
              d = t.orders.filter(function (t) {
                return t.date === a;
              }),
              c = d.reduce(function (t, i) {
                return t + i.total;
              }, 0),
              l = d.reduce(function (t, i) {
                return t + (i.cost || 0);
              }, 0),
              p = d
                .filter(function (t) {
                  return "مدفوع" === t.status;
                })
                .reduce(function (t, i) {
                  return t + i.total;
                }, 0),
              u = Math.round(((i.expenses || 0) / 30) * 100) / 100,
              v = p - l - u,
              w = [];
            try {
              w = (window.QStore && window.QStore.kv("closes")) || [];
            } catch (t) {
              w = [];
            }
            Array.isArray(w) || (w = []);
            var h = w.filter(function (t) {
              return t.date === a;
            })[0];
            return (
              '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>الإغلاق اليومي</h2><div class="spacer"></div><span class="chip">' +
              o(window.QAr ? window.QAr.date(a) : a) +
              "</span>" +
              (h
                ? '<span class="tag ok">اتقفل</span>'
                : '<span class="tag warn">مفتوح</span>') +
              '</div><div class="telemetry"><div class="row"><span>مبيعات النهاردة (' +
              s(d.length) +
              " طلب)</span><b>" +
              r(c) +
              '</b></div><div class="row"><span>تكلفة البضاعة المباعة</span><b>' +
              r(l) +
              '</b></div><div class="row"><span>محصّل فعلي النهاردة</span><b>' +
              r(p) +
              '</b></div><div class="row"><span>مصاريف يومية تقديرية</span><b>' +
              r(u) +
              '</b></div><div class="row"><span>صافي تقديري للنهاردة</span><b style="color:' +
              (v >= 0 ? "var(--green)" : "var(--red)") +
              '">' +
              r(v) +
              '</b></div></div><div style="padding:12px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button class="btn primary" onclick="window.__closeDay&&window.__closeDay()">' +
              (h ? "حدّث إغلاق النهاردة" : "اقفل اليوم") +
              '</button><span style="font-size:11.5px;color:var(--dim)">الإغلاق بيتحفظ على الجهاز بس (مفيش سيرفر). المصاريف اليومية تقديرية = المصاريف الشهرية ÷ 30.</span></div>' +
              (w.length
                ? '<div class="tbl-wrap"><table><thead><tr><th>اليوم</th><th>مبيعات</th><th>محصّل</th><th>تكلفة</th><th>مصاريف تقديرية</th><th>صافي تقديري</th></tr></thead><tbody>' +
                  w
                    .slice()
                    .sort(function (t, i) {
                      return t.date < i.date ? 1 : -1;
                    })
                    .slice(0, 7)
                    .map(function (t) {
                      return (
                        '<tr><td class="num mono">' +
                        o(window.QAr ? window.QAr.date(t.date) : t.date) +
                        '</td><td class="num">' +
                        r(t.sales) +
                        '</td><td class="num">' +
                        r(t.collected) +
                        '</td><td class="num">' +
                        r(t.cogs) +
                        '</td><td class="num">' +
                        r(t.estExp) +
                        '</td><td class="num" style="color:' +
                        (t.net >= 0 ? "var(--green)" : "var(--red)") +
                        '">' +
                        r(t.net) +
                        "</td></tr>"
                      );
                    })
                    .join("") +
                  "</tbody></table></div>"
                : "") +
              "</div>"
            );
          })() +
          (function () {
            var i = new Date();
            i.setHours(0, 0, 0, 0);
            var n = t.orders.filter(function (t) {
                return "مدفوع" !== t.status;
              }),
              e = {
                "في الميعاد": 0,
                "1-30 يوم": 0,
                "31-60 يوم": 0,
                "أكتر من 60 يوم": 0,
              },
              a = {};
            n.forEach(function (t) {
              var n = t.due
                ? Math.floor((i - new Date(t.due + "T00:00:00")) / 864e5)
                : 0;
              e[
                n <= 0
                  ? "في الميعاد"
                  : n <= 30
                    ? "1-30 يوم"
                    : n <= 60
                      ? "31-60 يوم"
                      : "أكتر من 60 يوم"
              ] += t.total;
              var s =
                a[t.customer] || (a[t.customer] = { total: 0, worst: -999 });
              ((s.total += t.total), (s.worst = Math.max(s.worst, n)));
            });
            var d = f(),
              c = n.reduce(function (t, i) {
                return t + i.total;
              }, 0),
              l = c,
              p = l - e["في الميعاد"],
              u = Object.keys(a)
                .map(function (t) {
                  return { name: t, total: a[t].total, days: a[t].worst };
                })
                .sort(function (t, i) {
                  return i.days - t.days;
                })
                .slice(0, 5);
            return (
              '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>أعمار الديون</h2><div class="spacer"></div><span class="chip">' +
              s(n.length) +
              " طلب غير مدفوع · " +
              r(c) +
              '</span><span class="tag ' +
              (p > 0 ? "bad" : "ok") +
              '">متأخر ' +
              r(p) +
              '</span></div><div class="telemetry" style="max-width:none;border-bottom:1px solid var(--line)"><div class="row"><span>مستحق من طلبات مسجلة (اللي تحت بالسلال)</span><b>' +
              r(c) +
              '</b></div><div class="row"><span>أرصدة افتتاحية من الإعداد (مش مربوطة بطلبات)</span><b>' +
              r(d.opening) +
              '</b></div><div class="row"><span>إجمالي مستحق على العملاء</span><b style="color:var(--gold)">' +
              r(d.total) +
              "</b></div></div>" +
              (n.length
                ? '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:14px">' +
                  Object.keys(e)
                    .map(function (t) {
                      var i =
                        "في الميعاد" === t
                          ? "ok"
                          : "أكتر من 60 يوم" === t
                            ? "bad"
                            : "warn";
                      return (
                        '<div style="background:var(--surface-2);border:1px solid var(--line);border-radius:10px;padding:12px"><div class="mono" style="color:var(--muted)">' +
                        t +
                        '</div><div class="num" style="font-size:19px;margin-top:6px">' +
                        r(e[t]) +
                        '</div><div style="margin-top:6px"><span class="tag ' +
                        i +
                        '">' +
                        (l ? Math.round((e[t] / l) * 100) : 0) +
                        "٪ من الديون</span></div></div>"
                      );
                    })
                    .join("") +
                  '</div><div class="tbl-wrap"><table><thead><tr><th>العميل</th><th>إجمالي غير مدفوع</th><th>أقدم تأخير</th></tr></thead><tbody>' +
                  u
                    .map(function (t) {
                      return (
                        "<tr><td>" +
                        o(t.name) +
                        '</td><td class="num">' +
                        r(t.total) +
                        '</td><td class="num"><span class="tag ' +
                        (t.days > 60 ? "bad" : t.days > 0 ? "warn" : "ok") +
                        '">' +
                        (t.days > 0 ? t.days + " يوم" : "في الميعاد") +
                        "</span></td></tr>"
                      );
                    })
                    .join("") +
                  "</tbody></table></div>"
                : '<div style="padding:18px;color:var(--muted);font-size:13px">مفيش طلبات غير مدفوعة مسجلة' +
                  (d.opening > 0
                    ? " — بس فيه أرصدة افتتاحية " +
                      r(d.opening) +
                      " من الإعداد."
                    : " — وكل الطلبات المسجلة مدفوعة.") +
                  "</div>") +
              (d.opening > 0
                ? '<div class="tbl-wrap"><table><thead><tr><th>عميل</th><th>رصيد افتتاحي من الإعداد</th></tr></thead><tbody>' +
                  d.openingList
                    .map(function (t) {
                      return (
                        "<tr><td>" +
                        o(t.name) +
                        '</td><td class="num">' +
                        r(t.amount) +
                        "</td></tr>"
                      );
                    })
                    .join("") +
                  "</tbody></table></div>"
                : "") +
              "</div>"
            );
          })() +
          '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
          A(
            "داخل",
            r(d),
            "من " +
              s(
                a.filter(function (t) {
                  return "مدفوع" === t.status;
                }).length,
              ) +
              " طلب محصّل",
          ) +
          A("خارج", r(c), "تكلفة بضاعة") +
          A("الصافي", r(d - c), "للفترة المعروضة") +
          A(
            "الرصيد الجاري",
            R(),
            ((e = "آخر الحركات"),
            i.cashKnown ? e || i.cashNote : "الخزنة مش مسجلة — متسجلش رقم"),
          ) +
          "</div>" +
          (t.expenses && t.expenses.length
            ? '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>المصاريف الشهرية</h2><div class="spacer"></div><span class="chip gold">إجمالي ' +
              r(i.expenses) +
              '</span></div><table class="tbl"><thead><tr><th>البند</th><th>المبلغ</th><th>النسبة من المصاريف</th></tr></thead><tbody>' +
              t.expenses
                .map(function (t) {
                  return (
                    "<tr><td>" +
                    o(t.name) +
                    '</td><td class="num">' +
                    r(t.amount) +
                    '</td><td class="num">' +
                    (i.expenses
                      ? Math.round((t.amount / i.expenses) * 100)
                      : 0) +
                    "%</td></tr>"
                  );
                })
                .join("") +
              "</tbody></table></div>"
            : "") +
          '<div class="panel"><div class="panel-head"><h2>دفتر الحركات</h2><div class="spacer"></div><span class="chip">آخر ' +
          s(a.length) +
          ' حركة</span></div><div class="tbl-wrap"><table><thead><tr><th>التاريخ</th><th>البيان</th><th>التصنيف</th><th>داخل</th><th>خارج</th><th>الرصيد</th></tr></thead><tbody>' +
          ((n = (i.cashKnown ? i.cash : 0) - d + c),
          a
            .map(function (t) {
              var i = "مدفوع" === t.status;
              return (
                (n += i ? t.total : -t.cost),
                '<tr><td class="num">' +
                  o(window.QAr ? window.QAr.date(t.date) : t.date) +
                  "</td><td>" +
                  o((i ? "تحصيل " : "تكلفة ") + t.item + " — " + t.customer) +
                  '</td><td><span class="tag">' +
                  (i ? "مبيعات" : "مشتريات") +
                  '</span></td><td class="num" style="color:var(--green)">' +
                  (i ? r(t.total) : "—") +
                  '</td><td class="num" style="color:var(--red)">' +
                  (i ? "—" : r(t.cost)) +
                  '</td><td class="num">' +
                  r(n) +
                  "</td></tr>"
              );
            })
            .join("") + "</tbody></table></div></div>")
        );
      },
      cashbox: function () {
        return window.QCashbox ? window.QCashbox.render() : "";
      },
      security: function () {
        return window.QSec ? window.QSec.render() : "";
      },
      backup: function () {
        return window.QBackup ? window.QBackup.render() : "";
      },
      periods: function () {
        return window.QPeriod ? window.QPeriod.render() : "";
      },
      tax: function () {
        return window.QTax ? window.QTax.render() : "";
      },
      mydata: function () {
        return window.QMyData ? window.QMyData.render() : "";
      },
      hadada: function () {
        return window.QHadada ? window.QHadada.render() : "";
      },
      mokawalat: function () {
        return window.QMokawalat ? window.QMokawalat.render() : "";
      },
      sebaka: function () {
        return window.QSebaka ? window.QSebaka.render() : "";
      },
      electric: function () {
        return window.QElectric ? window.QElectric.render() : "";
      },
      gtype: function () {
        return window.QGType ? window.QGType.render() : "";
      },
      purchasing: function () {
        return window.QPurchasing ? window.QPurchasing.render() : "";
      },
      projects: function () {
        return (
          L(
            "المشاريع",
            "ميزانية مقابل مصروف فعلي وإنجاز مهام",
            '<button class="btn primary" onclick="window.__qNewProject&&window.__qNewProject()">مشروع جديد</button>',
          ) +
          '<div class="panel"><div class="panel-head"><h2>المشاريع المفتوحة</h2><div class="spacer"></div><span class="chip">' +
          s(t.projects.length) +
          ' مشروع</span></div><div class="tbl-wrap"><table><thead><tr><th>الكود</th><th>المشروع</th><th>الميزانية</th><th>المصروف</th><th>الباقي</th><th>الاستهلاك</th><th></th><th>المهام</th><th>التسليم</th></tr></thead><tbody>' +
          t.projects
            .map(function (t) {
              var i = t.spent / t.budget,
                n = Math.round(100 * i);
              return (
                '<tr><td class="num mono" style="font-size:11px">' +
                o(t.id) +
                "</td><td>" +
                o(t.name) +
                '</td><td class="num">' +
                r(t.budget) +
                '</td><td class="num">' +
                r(t.spent) +
                '</td><td class="num">' +
                r(t.budget - t.spent) +
                '</td><td class="num">' +
                d(i) +
                '</td><td><div class="bar' +
                (i > 0.85 ? " gold" : "") +
                '"><i style="width:' +
                n +
                '%"></i></div></td><td class="num">' +
                t.done +
                " / " +
                t.tasks +
                '</td><td class="num">' +
                o(window.QAr ? window.QAr.date(t.due) : t.due) +
                "</td></tr>"
              );
            })
            .join("") +
          (t.projects.length
            ? ""
            : '<tr><td colspan="9" style="color:var(--muted);font-size:12.5px">مفيش مشاريع مسجلة. أول مشروع تضيفه هيتحسب هنا بميزانيته ومصروفه.</td></tr>') +
          "</tbody></table></div></div>"
        );
      },
      team: function () {
        return (
          L(
            "الفريق",
            "أعضاء وأدوار ومهام — والأدوار بتنظّم الشاشات على نفس الجهاز، مش حماية",
            '<button class="btn primary" onclick="window.QIDs&&window.QIDs.invite()">دعوة عضو</button>',
          ) +
          '<div class="panel"><div class="panel-head"><h2>الأعضاء</h2><div class="spacer"></div><span class="chip">' +
          s(t.team.length) +
          ' عضو</span></div><div class="tbl-wrap"><table><thead><tr><th>الاسم</th><th>الدور</th><th>البريد</th><th>مهام</th><th>مفتوحة</th><th>الحالة</th></tr></thead><tbody>' +
          t.team
            .map(function (t) {
              return (
                "<tr><td>" +
                o(t.name) +
                '</td><td><span class="tag warn">' +
                o(t.role) +
                '</span></td><td class="mono" style="font-size:11.5px;letter-spacing:0">' +
                o(t.email) +
                '</td><td class="num">' +
                s(t.tasks) +
                '</td><td class="num">' +
                s(t.open) +
                '</td><td><span class="tag ok">نشط</span></td></tr>'
              );
            })
            .join("") +
          (t.team.length
            ? ""
            : '<tr><td colspan="6" style="color:var(--muted);font-size:12.5px">مفيش أعضاء مسجلين. أضف أعضاء المحل وأدوارهم من هنا.</td></tr>') +
          '</tbody></table></div></div><div class="panel" style="margin-top:14px"><div class="panel-head"><h2>المزامنة</h2></div><div style="padding:14px;color:var(--muted);font-size:12.5px">الحساب وكلمة السر على الجهاز ده. بيانات المحل محلية افتراضيًا، والمزامنة بين الأجهزة اختيارية وبتتفعّل من شاشة «المزامنة والسحابة» — لو مش مفعّلها، مفيش حاجة بتخرج من الجهاز.</div></div>'
        );
      },
      analytics: function () {
        return (
          (function () {
            var n = {};
            (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).forEach(function (i) {
              var e = t.items.filter(function (t) {
                  return t.id === i.itemId;
                })[0],
                a = e ? e.cat : "أخرى";
              n[a] = (n[a] || 0) + i.total;
            });
            var e = Object.keys(n),
              a = e.length
                ? Math.max.apply(
                    null,
                    e.map(function (t) {
                      return n[t];
                    }),
                  )
                : 0,
              c = e
                .map(function (t) {
                  var i = Math.round((n[t] / a) * 100);
                  return (
                    '<div style="display:flex;align-items:center;gap:12px;padding:9px 14px;border-bottom:1px solid var(--border)"><span style="width:90px;font-size:12.5px">' +
                    o(t) +
                    '</span><div class="bar" style="flex:1"><i style="width:' +
                    i +
                    '%"></i></div><span class="num" style="width:110px;text-align:left;font-size:12.5px">' +
                    r(n[t]) +
                    "</span></div>"
                  );
                })
                .join("");
            return (
              L(
                "التحليلات",
                "توزيع المبيعات على الفئات — محسوب من فواتير البيع المسجلة",
                "",
              ) +
              '<div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
              A(
                "إجمالي المبيعات",
                r(
                  (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).reduce(function (t, i) {
                    return t + i.total;
                  }, 0),
                ),
                s((window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length) + " فاتورة",
              ) +
              A("الهامش", (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length ? d(i.margin) : "—", (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length ? "بعد تكلفة البضاعة" : "مفيش مبيعات مسجلة") +
              A(
                "متوسط الطلب",
                (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length
                  ? r(
                      (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).reduce(function (t, i) {
                        return t + i.total;
                      }, 0) / (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length,
                    )
                  : "—",
                (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).length ? "لكل فاتورة" : "مفيش مبيعات مسجلة",
              ) +
              A("فئات", s(Object.keys(n).length), "في الكتالوج") +
              '</div><div class="panel"><div class="panel-head"><h2>المبيعات بالفئة</h2></div>' +
              (c || '<div style="padding:16px 14px;color:var(--muted);font-size:12.5px">مفيش مبيعات مسجلة بالفئة لسه. أول ما تسجّل طلبات هتتوزّع هنا على الفئات.</div>') +
              "</div>" +
              (function () {
                var i = (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).filter(function (t) {
                    return t.time && /^\d{1,2}:/.test(t.time);
                  }),
                  n = new Array(24).fill(0);
                i.forEach(function (t) {
                  var i = parseInt(t.time.split(":")[0], 10);
                  i >= 0 && i < 24 && (n[i] += t.total);
                });
                var e = [0, 0, 0, 0, 0, 0, 0];
                (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).forEach(function (t) {
                  var i = new Date(t.date + "T00:00:00");
                  isNaN(i) || (e[i.getDay()] += t.total);
                });
                var a = [
                    "الأحد",
                    "الاتنين",
                    "التلات",
                    "الأربع",
                    "الخميس",
                    "الجمعة",
                    "السبت",
                  ],
                  d = Math.max.apply(null, n),
                  o = Math.max.apply(null, e),
                  c = n.indexOf(d),
                  l = e.indexOf(o),
                  p = n
                    .map(function (t, i) {
                      return t
                        ? '<div style="display:flex;align-items:center;gap:10px;padding:4px 14px"><span class="mono" style="width:44px;color:' +
                            (i === c ? "var(--gold)" : "var(--dim)") +
                            '">' +
                            String(i).padStart(2, "0") +
                            ':00</span><div class="bar" style="flex:1"><i style="width:' +
                            Math.round((t / d) * 100) +
                            '%"></i></div><span class="num" style="width:90px;text-align:left;font-size:12px">' +
                            r(t) +
                            "</span></div>"
                        : "";
                    })
                    .join(""),
                  u = a
                    .map(function (t, i) {
                      return (
                        '<div style="display:flex;align-items:center;gap:10px;padding:4px 14px"><span style="width:60px;font-size:12px;color:' +
                        (i === l ? "var(--gold)" : "var(--muted)") +
                        '">' +
                        t +
                        '</span><div class="bar gold" style="flex:1"><i style="width:' +
                        (o ? Math.round((e[i] / o) * 100) : 0) +
                        '%"></i></div><span class="num" style="width:90px;text-align:left;font-size:12px">' +
                        r(e[i]) +
                        "</span></div>"
                      );
                    })
                    .join("");
                return (
                  '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مبيعات الساعة وأيام الأسبوع</h2><div class="spacer"></div><span class="chip">' +
                  s(i.length) +
                  " من " +
                  s(t.orders.length) +
                  " طلب عندهم وقت مسجل</span>" +
                  (i.length
                    ? '<span class="tag ok">أعلى ساعة ' +
                      String(c).padStart(2, "0") +
                      ":00 · أعلى يوم " +
                      a[l] +
                      "</span>"
                    : "") +
                  "</div>" +
                  (i.length
                    ? '<div style="display:grid;grid-template-columns:1fr 1fr;gap:0"><div><div class="mono" style="padding:10px 14px 4px">حسب الساعة</div>' +
                      p +
                      '</div><div style="border-right:1px solid var(--line)"><div class="mono" style="padding:10px 14px 4px">حسب اليوم</div>' +
                      u +
                      "</div></div>"
                    : '<div style="padding:18px;color:var(--muted);font-size:13px">مفيش طلبات مسجلة بوقت. لما تتسجل أوقات الطلبات (أو تستوردها بعمود وقت) التحليل ده يشتغل لوحده — مفيش أرقام مقدّرة.</div>') +
                  "</div>"
                );
              })() +
              (function () {
                var i = {};
                (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).forEach(function (t) {
                  t.seller && (i[t.seller] = (i[t.seller] || 0) + t.total);
                });
                var n = Object.keys(i),
                  e = (t.team || []).filter(function (t) {
                    return (t.commission || 0) > 0 || i[t.name];
                  });
                if (!n.length && !e.length)
                  return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>عمولات الفريق</h2></div><div style="padding:18px;color:var(--muted);font-size:13px">مفيش بائعين مسجلين على الطلبات ولا نسب عمولة. سجّل اسم البائع على الطلب ونسبة العمولة في بيانات العضو، والحساب يظهر هنا.</div></div>';
                var a = 0,
                  d = e
                    .map(function (t) {
                      var n = i[t.name] || 0,
                        e = t.commission || 0,
                        s = Math.round(n * e) / 100;
                      return (
                        (a += s),
                        "<tr><td>" +
                          o(t.name) +
                          "</td><td>" +
                          o(t.role || "") +
                          '</td><td class="num">' +
                          r(n) +
                          '</td><td class="num">' +
                          (e ? e + "٪" : "—") +
                          '</td><td class="num">' +
                          (e ? r(s) : "—") +
                          "</td></tr>"
                      );
                    })
                    .join("");
                return (
                  '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>عمولات الفريق</h2><div class="spacer"></div><span class="chip">' +
                  s(n.length) +
                  ' بائع على الطلبات</span><span class="tag warn">إجمالي العمولات ' +
                  r(a) +
                  '</span></div><div class="tbl-wrap"><table><thead><tr><th>العضو</th><th>الدور</th><th>مبيعاته</th><th>نسبة العمولة</th><th>العمولة</th></tr></thead><tbody>' +
                  d +
                  '</tbody></table></div><div style="padding:0 14px 12px;color:var(--dim);font-size:11.5px">المبيعات من الطلبات اللي عليها اسم البائع، والنسبة من بيانات العضو. العضو اللي نسبة عمولته صفر بتظهر مبيعاته من غير عمولة.</div></div>'
                );
              })() +
              (function () {
                var i = {};
                (window.QD && window.QD.salesRows ? window.QD.salesRows(t) : t.orders).forEach(function (t) {
                  var n = t.branch || "غير محدد",
                    e = i[n] || (i[n] = { rev: 0, cost: 0, n: 0 });
                  ((e.rev += t.total), (e.cost += t.cost || 0), e.n++);
                });
                var n = Object.keys(i);
                if (!n.length) return "";
                var e = n
                    .map(function (t) {
                      var n = i[t],
                        e = n.rev ? (n.rev - n.cost) / n.rev : 0;
                      return (
                        "<tr><td>" +
                        o(t) +
                        '</td><td class="num">' +
                        s(n.n) +
                        '</td><td class="num">' +
                        r(n.rev) +
                        '</td><td class="num">' +
                        r(n.cost) +
                        '</td><td class="num">' +
                        r(n.rev - n.cost) +
                        '</td><td class="num" style="color:' +
                        (e >= 0.15
                          ? "var(--green)"
                          : e > 0
                            ? "var(--gold)"
                            : "var(--red)") +
                        '">' +
                        d(e) +
                        "</td></tr>"
                      );
                    })
                    .join(""),
                  a = n.slice().sort(function (t, n) {
                    return i[n].rev - i[n].cost - (i[t].rev - i[t].cost);
                  })[0];
                return (
                  '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ربح لكل فرع</h2><div class="spacer"></div><span class="tag ok">أعلى ربح: ' +
                  o(a) +
                  " · " +
                  r(i[a].rev - i[a].cost) +
                  '</span></div><div class="tbl-wrap"><table><thead><tr><th>الفرع</th><th>طلبات</th><th>مبيعات</th><th>تكلفة</th><th>ربح</th><th>هامش</th></tr></thead><tbody>' +
                  e +
                  "</tbody></table></div></div>"
                );
              })() +
              '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مقارنة سعر المنافس</h2><div class="spacer"></div><span class="chip">حساب صريح · مفيش تخمين</span></div><div style="padding:14px;display:grid;grid-template-columns:2fr 1fr;gap:10px;align-items:end"><label style="display:block"><div style="font-size:12px;color:var(--muted);margin-bottom:5px">الصنف</div><select id="cmpItem" onchange="window.__cmpUpdate()" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:8px;padding:10px;color:var(--text);font:inherit;font-size:13px">' +
              t.items
                .map(function (t) {
                  return (
                    '<option value="' +
                    o(t.id) +
                    '">' +
                    o(t.name) +
                    " — سعرك " +
                    Math.round(t.price) +
                    " ج</option>"
                  );
                })
                .join("") +
              '</select></label><label style="display:block"><div style="font-size:12px;color:var(--muted);margin-bottom:5px">سعر المنافس (ج)</div><input id="cmpPrice" inputmode="decimal" oninput="window.__cmpUpdate()" style="width:100%;background:var(--surface-2);border:1px solid var(--line2);border-radius:8px;padding:10px;color:var(--text);font:inherit;font-size:13px"></label></div><div id="cmpOut" style="padding:0 14px 14px;font-size:13px;color:var(--muted)">اختار صنف واكتب سعر المنافس، والحساب يظهر هنا.</div></div>'
            );
          })() +
          (function () {
            if (!window.QAll) return "";
            var t = window.QAll.taxByWhType();
            if (!t.length) return "";
            var i = t
                .map(function (t) {
                  return (
                    "<tr" +
                    (t.separate
                      ? ' style="background:rgba(216,183,120,.07)"'
                      : "") +
                    "><td><b>" +
                    o(t.whType) +
                    "</b>" +
                    (t.separate
                      ? '<div style="font-size:10.5px;color:var(--text-3)">بند منفصل — مش من إيراد الشغل نفسه</div>'
                      : "") +
                    '</td><td class="num">' +
                    s(t.count) +
                    '</td><td class="num">' +
                    Z(t.subtotal) +
                    '</td><td class="num">' +
                    Z(t.vat) +
                    '</td><td class="num">' +
                    Z(t.wh) +
                    '</td><td class="num"><b>' +
                    Z(t.net) +
                    "</b></td></tr>"
                  );
                })
                .join(""),
              n = t.reduce(
                function (t, i) {
                  return (
                    (t.subtotal += i.subtotal),
                    (t.vat += i.vat),
                    (t.wh += i.wh),
                    (t.net += i.net),
                    t
                  );
                },
                { subtotal: 0, vat: 0, wh: 0, net: 0 },
              );
            return (
              '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>الضريبة وخصم المنبع حسب نوع العملية</h2><div class="spacer"></div><span class="chip">' +
              s(t.length) +
              ' نوع عملية</span></div><div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>نوع العملية</th><th>عدد الشغلات</th><th>قبل الضريبة</th><th>الضريبة</th><th>خصم المنبع</th><th>الصافي</th></tr></thead><tbody>' +
              i +
              '<tr><td><b>الإجمالي</b></td><td class="num">' +
              s(
                t.reduce(function (t, i) {
                  return t + i.count;
                }, 0),
              ) +
              '</td><td class="num"><b>' +
              Z(n.subtotal) +
              '</b></td><td class="num"><b>' +
              Z(n.vat) +
              '</b></td><td class="num"><b>' +
              Z(n.wh) +
              '</b></td><td class="num"><b>' +
              Z(n.net) +
              '</b></td></tr></tbody></table></div><div style="padding:10px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">كل سطر محسوب بمحرك الضريبة نفسه اللي بيحسب في شاشة النوع، ونوع العملية جاي من تعريف النوع — مش من الشاشة.' +
              (t.every(function (t) {
                return !t.vat && !t.wh;
              })
                ? ' <b style="color:var(--warning-text)">مفيش نسب ضريبة أو خصم منبع مضبوطة في الإعدادات، فالأرقام دي قبل الضريبة — اضبط النسب من شاشة المحرك.</b>'
                : "") +
              "</div></div>"
            );
          })() +
          (function () {
            if (!window.QDeposit || !window.QDeposit.report) return "";
            var t = window.QDeposit.report();
            if (!t.movements.length && !t.opening) return "";
            var i = t.current
              .map(function (t) {
                return (
                  "<tr><td><b>" +
                  o(t.client || "—") +
                  "</b></td><td>" +
                  o(t.serial || "—") +
                  '</td><td class="num">' +
                  Z(t.balance) +
                  "</td><td>" +
                  o(window.QAr ? window.QAr.date(t.since) : "") +
                  "</td></tr>"
                );
              })
              .join("");
            return (
              '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تأمينات العملاء (التزام — مش إيراد)</h2><div class="spacer"></div><span class="chip">' +
              s(t.current.length) +
              ' محجوز حالي</span></div><div class="kpis" style="grid-template-columns:repeat(5,1fr);padding:0 14px 10px"><div class="kpi"><div class="kpi-t">محجوز أول الفترة</div><div class="kpi-v">' +
              Z(t.opening) +
              '</div></div><div class="kpi"><div class="kpi-t">اتحجز</div><div class="kpi-v">' +
              Z(t.held) +
              '</div></div><div class="kpi"><div class="kpi-t">اترد</div><div class="kpi-v">' +
              Z(t.refunded) +
              '</div></div><div class="kpi"><div class="kpi-t">اتخصم تلف</div><div class="kpi-v">' +
              Z(t.damageDeducted + t.forfeited) +
              '</div></div><div class="kpi"><div class="kpi-t">محجوز آخر الفترة</div><div class="kpi-v">' +
              Z(t.closing) +
              '</div></div></div><div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>العميل</th><th>المعدة</th><th>المبلغ المحجوز</th><th>من امتى</th></tr></thead><tbody>' +
              (i ||
                '<tr><td colspan="4" style="padding:14px;color:var(--text-2)">مفيش تأمين محجوز دلوقتي.</td></tr>') +
              '</tbody></table></div><div style="padding:10px 18px;border-top:1px solid var(--border);font-size:11.5px;color:var(--text-2)">الجزء المخصوم بس هو اللي بيتحسب إيراد تعويض، ولحظة التسوية. المحجوز مايدخلش الإيراد ولا الهامش، والحركات ماتتعدلش — الغلطة بتتصلح بحركة عكسية.</div></div>'
            );
          })()
        );
      },
      plan: function () {
        return (
          L(
            "خطة الشهر",
            "ارفع ملف الشهر (إكسل أو CSV) — التحليل و«أحسن خطة» بيتولدوا من أرقامك",
            '<span class="chip">محسوب محليًا</span>',
          ) + window.QPlan.render()
        );
      },
      assistant: function () {
        return window.QAssistant ? window.QAssistant.render() : "";
      },
      coach: function () {
        return window.QCoach ? window.QCoach.render() : "";
      },
      nlu: function () {
        return window.QNLU.render();
      },
      tasks: function () {
        return window.QIDs.tasksView(n);
      },
      decide: function () {
        if (I())
          return (function () {
            var t = G();
            if (!t)
              return (
                L(
                  "القرار الأمثل — العيادة",
                  "بيتولد من زيارات آخر 30 يوم",
                  "",
                ) +
                '<div class="panel"><div style="padding:26px;text-align:center"><div class="empty" style="padding:0"><h3>محتاج 3 زيارات مخلّصة على الأقل</h3><p>القرار بيتحسب من زياراتك الحقيقية — مفيش أرقام تقديرية.</p></div><button class="btn" style="margin-top:16px" data-go="clinic">سجّل زيارة</button></div></div>'
              );
            var i = t.scen
                .map(function (t) {
                  return (
                    "<tr><td>" +
                    o(
                      0 === t.loss
                        ? "لو عدد المرضى زي ما هو"
                        : "لو خسرت " + Math.round(100 * t.loss) + "٪ من المرضى",
                    ) +
                    '</td><td class="num">' +
                    r(t.rev) +
                    '</td><td class="num" style="color:' +
                    (t.diff >= 0 ? "var(--green)" : "var(--red)") +
                    '">' +
                    (t.diff >= 0 ? "+" : "") +
                    r(t.diff) +
                    "</td></tr>"
                  );
                })
                .join(""),
              n =
                t.beatPct >= 100
                  ? "غلب كل العشوائي"
                  : "غلب " + t.beatPct + "٪ من العشوائي";
            return (
              L(
                "القرار الأمثل — العيادة",
                "محسوب من " +
                  s(t.visits) +
                  " زيارة مخلّصة في آخر 30 يوم (من " +
                  t.fromISO +
                  " لـ " +
                  t.todayISO +
                  ")",
                "",
              ) +
              '<div class="panel"><div class="panel-head"><h2>القرار</h2><div class="spacer"></div><span class="chip purple">محسوب من بياناتك</span></div><div style="padding:16px"><div style="background:var(--surface-2);border:1px solid rgba(191,90,242,.45);border-radius:12px;padding:16px"><div style="font-size:19px;line-height:1.8">' +
              (t.best.f > 0
                ? "زوّد سعر الكشف <b>" + s(t.best.f) + " ج</b>"
                : "خلّي سعر الكشف زي ما هو") +
              (t.best.r > 0 ? " والإعادة <b>" + s(t.best.r) + " ج</b>" : "") +
              (t.best.hour
                ? "، وافتح ساعة إضافية في <b>" + o(t.best.hour) + ":00</b>"
                : "") +
              ' — <b style="color:var(--gold)">' +
              (t.gain >= 0 ? "هتكسبك " : "هتخسرك ") +
              r(Math.abs(t.gain)) +
              ' في الشهر</b>، وتفضل مكسب حتى لو خسرت 20٪ من المرضى.</div><div style="color:var(--muted);font-size:12.5px;margin-top:6px">قاعدة محسوبة: مفيش زيادة أكتر من 25٪ على السعر مرة واحدة (أقصى زيادة مسموحة النهارده: ' +
              s(t.capF) +
              " ج كشف · " +
              s(t.capR) +
              ' ج إعادة) — عشان ماتخسرش مرضى.</div><div style="color:var(--muted);font-size:12.5px;margin-top:8px;line-height:1.8">السبب: عندك ' +
              s(t.newN) +
              " كشف و" +
              s(t.reN) +
              " إعادة في 30 يوم، ومتوسط أدوية على الزيارة " +
              r(t.itemsPer) +
              '. الحساب على عدد مرضاك الفعلي، وبيقل لو خسرت مرضى من زيادة السعر (الجدول تحت).</div></div><div class="kpis" style="margin-top:14px;grid-template-columns:repeat(4,1fr)">' +
              A(
                "إيراد آخر 30 يوم",
                r(t.baseRev),
                s(t.visits) + " زيارة مخلّصة",
                "",
                "blue",
              ) +
              A(
                "بعد القرار",
                r(t.scen[0].rev),
                "لو المرضى زي ما هم",
                "",
                "green",
              ) +
              A(
                "الزيادة",
                (t.gain >= 0 ? "+" : "") + r(t.gain),
                "على نفس عدد المرضى",
                "",
                t.gain >= 0 ? "gold" : "red",
              ) +
              A(
                "الساعة الأعلى",
                t.hour + ":00",
                s(t.perHour) + " زيارة فيها",
                "",
                "purple",
              ) +
              '</div><div style="display:grid;grid-template-columns:1.2fr 1fr;gap:14px;margin-top:14px"><div class="panel"><div class="panel-head"><h2>لو خسرت مرضى من زيادة السعر</h2><div class="spacer"></div><span class="chip">3 سيناريوهات</span></div><div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>السيناريو</th><th>إيراد الشهر</th><th>الفرق</th></tr></thead><tbody>' +
              i +
              '</tbody></table></div></div><div class="panel"><div class="panel-head"><h2>حساب القرار</h2><div class="spacer"></div><span class="chip">قياس فعلي</span></div><div class="telemetry" style="max-width:none;border:none"><div class="row"><span>فضاء القرار</span><b class="mono" dir="ltr">' +
              s(t.space) +
              '</b></div><div class="row"><span>الحل الأمثل محسوب في</span><b class="mono" dir="ltr">' +
              Math.round(100 * t.ms) / 100 +
              ' ثانية</b></div><div class="row"><span>المقارنة العشوائية</span><b>' +
              o(n) +
              " (" +
              s(1e4) +
              ' خطة عشوائية)</b></div><div class="row"><span>سعر الكشف الحالي</span><b>' +
              r(t.feeNew) +
              '</b></div><div class="row"><span>سعر الإعادة الحالي</span><b>' +
              r(t.feeRe) +
              '</b></div><div class="row"><span>حارس الفلوس</span><b>' +
              (function () {
                try {
                  var t = window.QGuard.summary();
                  return t.risk
                    ? s(t.risk) +
                        " خطر مفتوح — أولهم: " +
                        t.rows.filter(function (t) {
                          return "risk" === t.state;
                        })[0].name
                    : "مفيش خطر على الكاش";
                } catch (t) {
                  return "—";
                }
              })() +
              '</b></div></div><div style="padding:0 14px 14px"><button class="btn primary" data-go="clinic-setup">طبّق من إعدادات العيادة</button></div></div></div></div></div>'
            );
          })();
        var t = (function () {
          try {
            var t = localStorage.getItem("qarar2.lastplan");
            return t ? JSON.parse(t) : null;
          } catch (t) {
            return null;
          }
        })();
        if (!t || !t.plan || !t.plan.length)
          return (
            L("القرار", "قرار واحد محسوب مع السبب والأثر", "") +
            '<div class="panel"><div style="padding:26px 20px;text-align:center"><div class="empty" style="padding:0"><h3>القرار بيتولد من خطة الشهر</h3><p>ارفع ملف الشهر الأول، وبعدها القرار والبدائل والأثر بيظهروا هنا.</p></div><button class="btn" style="margin-top:16px" data-go="plan">روح لخطة الشهر</button></div></div>'
          );
        var n = t.plan.slice().sort(function (t, i) {
            return i.margin - t.margin;
          }),
          e = n[0],
          a = n[1],
          d = e.cost > 0 ? Math.round((e.margin / e.cost) * 1e3) / 10 : 0,
          c = new Date(t.ts).toLocaleString("ar-EG-u-nu-latn", {
            day: "numeric",
            month: "long",
            hour: "2-digit",
            minute: "2-digit",
          }),
          l =
            t.beat >= 100
              ? "غلب كل العشوائي"
              : "غلب " + t.beat + "% من العشوائي";
        return (
          L("القرار", "قرار واحد محسوب مع السبب والأثر", "") +
          '<div class="panel"><div class="panel-head"><h2>القرار</h2><div class="spacer"></div><span class="chip gold">محسوب ' +
          o(c) +
          '</span></div><div style="padding:16px"><div style="background:var(--surface-2);border:1px solid rgba(216,183,120,.35);border-radius:10px;padding:16px"><div style="font-size:19px;line-height:1.7">اشتري <b>' +
          s(e.qty) +
          "</b> من <b>" +
          o(e.name) +
          "</b> بتكلفة " +
          r(e.cost) +
          " — هتكسبك " +
          r(e.margin) +
          '.</div><div style="color:var(--muted);font-size:12.5px;margin-top:8px;line-height:1.7">السبب: ' +
          o(e.reason) +
          '</div></div><div class="kpis" style="margin-top:14px"><div class="kpi"><span class="k-label">العائد على التكلفة</span><b class="k-val">' +
          d +
          '%</b><span class="k-sub">ربح ' +
          r(e.margin) +
          " على تكلفة " +
          r(e.cost) +
          '</span></div><div class="kpi"><span class="k-label">التغطية بعد الشراء</span><b class="k-val">' +
          Math.round(e.coverAfter) +
          ' يوم</b><span class="k-sub">كانت ' +
          Math.round(e.coverBefore) +
          ' يوم</span></div><div class="kpi"><span class="k-label">البديل</span><b class="k-val" style="font-size:15px">' +
          (a ? o(a.name) : "—") +
          '</b><span class="k-sub">' +
          (a
            ? s(a.qty) + " وحدة · " + r(a.margin)
            : "مفيش بديل تاني تحت الميزانية") +
          '</span></div><div class="kpi"><span class="k-label">الأثر على الخطة</span><b class="k-val">' +
          r(t.totalMargin) +
          '</b><span class="k-sub">ربح متوقع للخطة كلها بتكلفة ' +
          r(t.totalCost) +
          '</span></div></div><div class="telemetry" style="max-width:none;margin-top:14px"><div class="row"><span>فضاء القرار</span><b class="mono" dir="ltr">10^' +
          Math.round(10 * t.spaceLog) / 10 +
          '</b></div><div class="row"><span>الحل الأمثل محسوب في</span><b class="mono" dir="ltr">' +
          Math.round(100 * t.ms) / 100 +
          ' ثانية</b></div><div class="row"><span>المقارنة العشوائية</span><b>' +
          o(l) +
          " (" +
          s(t.samples) +
          ' خطة عشوائية)</b></div><div class="row"><span>الميزانية</span><b>' +
          r(t.budget) +
          " · " +
          s(t.period) +
          ' يوم</b></div><div class="row"><span>حارس الفلوس</span><b>' +
          (function () {
            try {
              if (!i.cashKnown) return "محتاج رصيد الخزنة مسجل عشان يتحسب";
              var n = Math.max(0, i.cash - i.payables - t.totalCost);
              return n > 0
                ? "القرار بيسيب كاش حر " + r(n) + " — مش هيجمّدك"
                : "القرار هيجمّد الكاش — ناقص " + r(Math.abs(n));
            } catch (t) {
              return "—";
            }
          })() +
          '</b></div></div><div style="margin-top:14px"><button class="btn" data-go="plan">عدّل الخطة</button></div></div></div>'
        );
      },
      teamtasks: function () {
        return window.QTeam ? window.QTeam.view() : "";
      },
      mytasks: function () {
        return window.QTeam ? window.QTeam.viewMine() : "";
      },
      staffhub: function () {
        return window.QStaffUI ? window.QStaffUI.view() : "";
      },
    },
    it = {
      growth: "خطط النمو الشهرية",
      security: "صلاحيات الموظفين والأدوار",
      branches: "أكتر من فرع",
    };
  function nt(t) {
    var i = it[t];
    if (!i || !window.QSub || !window.QSub.has) return "";
    if (window.QSub.has(i)) return "";
    var n = "branches" === t ? "الفرع" : "الاحترافية";
    return (function (t, i, n) {
      return (
        '<div class="page-head"><div><h1>' +
        o(t) +
        '</h1><div class="desc">الميزة دي مش داخلة في خطتك الحالية.</div></div></div><div class="panel" style="padding:30px 20px;text-align:center"><svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="#B45309" stroke-width="1.8" stroke-linecap="round" style="margin-bottom:6px"><rect x="4" y="10" width="16" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="15" r="1.4" fill="#B45309" stroke="none"/></svg><div style="font-size:16.5px;font-weight:800;margin:4px 0 6px">«' +
        o(i) +
        "» في الخطة " +
        o(n || "الاحترافية") +
        '</div><div style="font-size:13px;color:var(--text-2);max-width:430px;margin:0 auto 16px;line-height:1.9">خطتك الحالية مفيهاش الميزة دي. الترقية بتفتحها على طول، وكل بياناتك بتفضل زي ما هي — مفيش أي حاجة بتتمسح.</div><button class="btn primary" onclick="window.QShell.go(\'subscription\')">شوف الباقات</button></div>'
      );
    })(m[t] || "", i, n);
  }
  function et(r) {
    /* alias موثق لمكرر منخفض الخطر: nlu سطح تجريبي لنفس مساعد الكلام */
    if ("nlu" === r) r = "assistant";
    (0 === r.indexOf("gtype:") &&
      ((window.__gtype = r.slice(6)), (r = "gtype")),
      0 === r.indexOf("expenses:") &&
        ((window.__expType = r.slice(9)), (r = "expenses")),
      tt[r] || EXTRA[r] || "settings" === r || (r = "hub"));
    window.__lastRoute = r; /* من أول التنقل: شاشات بترندر نفسها/كسولة ما تسيبش route قديم */
    if (!qsrRendering) { qsrPending = false; qsrChain = 0; }
    /* كل تنقّل بيقرا البيانات من جديد — اللوحة ماتفضلش على أرقام قبل آخر فاتورة */
    try { (t = window.QD.load()), (i = window.QD.metrics(t)); } catch (e2) {}
    /* شارة المرتجعات المعلّقة تتحدث مع كل تنقّل (وفتح التطبيق وتبديل
       الحساب بيوصلوا هنا عبر et) — قراءة عدد بس، بلا استكمال ولا كتابة */
    try { pendingRetChip(); } catch (e2) {}
    if (!permOK(r)) {
      try { window.QUI && window.QUI.closeAll && window.QUI.closeAll(); } catch (t) {}
      e.route = "denied";
      _();
      z();
      var dv = a("view");
      if (dv) dv.innerHTML = noPermPanel(r);
      var cr = a("crumb");
      if (cr) cr.innerHTML = '<span>قرار</span> / <b>مش مسموح</b>';
      return;
    }
    try {
      window.QUI && window.QUI.closeAll && window.QUI.closeAll();
    } catch (t) {}
    ((e.route = r), _(), z());
    try {
      window.QSub && window.QSub.chip();
    } catch (t) {}
    try {
      var d = a("view");
      if (d) {
        var c = y(r);
        c ? d.setAttribute("data-sec", c) : d.removeAttribute("data-sec");
      }
    } catch (t) {}
    a("crumb").innerHTML =
      "<span>قرار</span> / <b>" +
      o(m[r] || (EXTRA[r] && EXTRA[r].label) || "نظرة عامة") +
      "</b>";
    try {
      ("staffhub" === r && window.QStaffUI && setTimeout(window.QStaffUI.bind, 30),
        "teamtasks" === r && window.QTeam && setTimeout(window.QTeam.bind, 30),
        "mytasks" === r &&
          window.QTeam &&
          setTimeout(window.QTeam.bindMine, 30));
    } catch (t) {}
    if ("settings" === r && window.QSec && !window.QSec.can("settings"))
      return (
        (a("view").innerHTML =
          '<div class="page-head"><div><h1>الإعدادات</h1><div class="desc">محتاجة صلاحية «الإعدادات والنسخ الاحتياطي».</div></div></div><div class="panel"><div style="padding:22px;font-size:13px;color:var(--text-2)">الدور الحالي مش مسموح له يفتح الإعدادات. المالك يقدر يفتحها من شاشة «الأمان والصلاحيات».</div></div>'),
        void window.scrollTo(0, 0)
      );
    var l = nt(r);
    if (l)
      return (
        (a("view").innerHTML = l),
        N(a("view")),
        void window.scrollTo(0, 0)
      );
    if ("settings" === r) a("view").innerHTML = Y(window.QAuth.session());
    else {
      var _ownHtml;
      try {
        var _lazyHtml = window.QLazyGroups && window.QLazyGroups.placeholderFor
          ? window.QLazyGroups.placeholderFor(r) : null;
        _ownHtml = _lazyHtml != null
          ? _lazyHtml
          : tt[r]
            ? tt[r]()
            : EXTRA[r] && EXTRA[r].render
              ? EXTRA[r].render()
              : "";
      } catch (_renderErr) {
        _ownHtml = missingPanel(m[r] || "الشاشة دي", "حصل خطأ أثناء فتح الشاشة دي فوقفناها بدل ما نسيبها فاضية. بياناتك زي ما هي — جرّب تاني، ولو اتكرر ابعت للدعم اسم الشاشة.");
        try { console.error("[qarar] render failed:", r, _renderErr); } catch (_e) {}
      }
      if ("string" == typeof _ownHtml && !_ownHtml.trim() && "hub" !== r)
        _ownHtml = missingPanel(m[r] || (EXTRA[r] && EXTRA[r].label) || "الشاشة دي");
      if ("string" == typeof _ownHtml) a("view").innerHTML = _ownHtml;
    }
    try {
      window.QDataGuard && window.QDataGuard.afterRender();
    } catch (t) {}
    if (
      (setTimeout(function () {
        var t = document.getElementById("stOpen");
        t &&
          (t.onclick = function () {
            /* إعداد واحد بس: «ابدأ من هنا» بتفتح معالج إعداد المحل، مش معالج تاني */
            window.QSetup && window.QSetup.open(window.QAuth && window.QAuth.session());
          });
      }, 80),
      /* مفيش نافذة إعداد بتفتح لوحدها فوق الشاشات — الإعداد الواحد هو QSetup وبيفتح مرة عند الحاجة */
      "hub" === r &&
        window.QBrain &&
        (a("view").insertAdjacentHTML("beforeend", window.QBrain.panel()),
        window.QBrain.bind()),
      "subscription" === r && window.QSub && window.QSub.bind(),
      "subscription" === r && window.QManualPay && window.QManualPay.bind(),
      "extras" === r && window.QExtras && window.QExtras.bind(),
      "settings" === r && window.QTheme && window.QTheme.bind(),
      "settings" === r &&
        window.QCmd &&
        a("view").insertAdjacentHTML("beforeend", window.QCmd.logPanel()),
      "settings" === r && setTimeout(settingsTabs, 0),
      N(a("view")),
      P(a("view")),
      E(a("view")),
      "plan" === r && window.QPlan && window.QPlan.bind(),
      "assistant" === r && window.QAssistant && window.QAssistant.bind(),
      "coach" === r && window.QCoach && window.QCoach.bind(),
      "nlu" === r && window.QNLU && window.QNLU.bind(),
      "tasks" === r && window.QIDs && window.QIDs.bindTasks(n),
      ("clinic" !== r && 0 !== r.indexOf("clinic-")) ||
        !window.QClinic ||
        window.QClinic.bind(),
      ("employees" !== r && "customers" !== r && "work" !== r) ||
        !window.QOps ||
        window.QOps.bind(r),
      "cashbox" === r && window.QCashbox && window.QCashbox.bind(),
      "purchasing" === r && window.QPurchasing && window.QPurchasing.bind(),
      "security" === r && window.QSec && window.QSec.bind(),
      "backup" === r && window.QBackup && window.QBackup.bind(),
      "periods" === r && window.QPeriod && window.QPeriod.bind(),
      "tax" === r && window.QTax && window.QTax.bind(),
      "mydata" === r && window.QMyData && window.QMyData.bind(),
      "hadada" === r && window.QHadada && window.QHadada.bind(),
      "mokawalat" === r && window.QMokawalat && window.QMokawalat.bind(),
      "sebaka" === r && window.QSebaka && window.QSebaka.bind(),
      "electric" === r && window.QElectric && window.QElectric.bind(),
      0 === r.indexOf("gtype") && window.QGType && window.QGType.bind(),
      "payroll" === r && window.QPay && window.QPay.bind(),
      0 === r.indexOf("pharm") && window.QPharm && window.QPharm.bind(),
      0 === r.indexOf("rest") && window.QRest && window.QRest.bind(),
      0 === r.indexOf("wear") && window.QWear && window.QWear.bind(),
      0 === r.indexOf("ws") && window.QWorkshop && window.QWorkshop.bind(),
      0 === r.indexOf("mb") && window.QMobile && window.QMobile.bind && window.QMobile.bind(),
      0 === r.indexOf("dv") && window.QDevices && window.QDevices.bind(),
      0 === r.indexOf("ngr") && window.QCarpentry && window.QCarpentry.bind(),
      "brain" === r && window.QBrainMath && window.QBrainMath.bind(),
      (window.__lastRoute = r),
      window.QBranch && window.QBranch.renderSwitch(),
      "branches" === r && window.QBranch && window.QBranch.bindBranches(),
      "shortages" === r && window.QBranch && window.QBranch.bindShortages(),
      "settings" === r)
    ) {
      (window.QIDs && a("ownerIdsHost") && window.QIDs.bindOwner(),
        window.QVerticals && window.QVerticals.bindPicker(),
        window.QMethods && window.QMethods.bind());
      var p = a("btnExport");
      p &&
        (p.onclick = function () {
          if (!window.QSec || window.QSec.can("export")) {
            var i = new Blob([JSON.stringify(t, null, 2)], {
                type: "application/json",
              }),
              n = document.createElement("a");
            ((n.href = URL.createObjectURL(i)),
              (n.download = "qarar-data.json"),
              n.click());
          } else alert("التصدير محتاج صلاحية «تصدير وطباعة» — كلّم المالك.");
        });
      var u = a("btnPurgeDemo");
      u &&
        (u.onclick = function () {
          var n = window.QTestData.details(),
            e =
              "هيتمسح: " +
              (n.dataset
                ? "الداتاسِت التجريبي (" + s(n.datasetRows) + " سجل)"
                : "") +
              (n.dataset && n.tracked ? " + " : "") +
              (n.tracked ? s(n.tracked) + " سجل من وضع الاختبار" : "") +
              ". بياناتك انت مش هتتلمس. تحب نكمل؟";
          if (confirm(e)) {
            var a = window.QTestData.purge();
            ((t = window.QD.load()),
              (i = window.QD.metrics(t)),
              z(),
              et("settings"),
              setTimeout(function () {
                alert(
                  "اتمسح: " +
                    (a.dataset ? "الداتاسِت التجريبي · " : "") +
                    s(a.rows) +
                    " سجل من السجلات التجريبية. باقي بياناتك زي ما هي.",
                );
              }, 120));
          }
        });
      var v = a("btnReset");
      v &&
        (v.onclick = function () {
          ((t = window.QD.reset()), (i = window.QD.metrics(t)), et("hub"));
        });
      var w = a("btnSetup");
      w &&
        (w.onclick = function () {
          window.QSetup && window.QSetup.open(n);
        });
      var h = a("btnImport"),
        f = a("btnExportXlsx"),
        b = a("btnPrint");
      (h &&
        (h.onclick = function () {
          window.QIO && window.QIO.open("items");
        }),
        f &&
          (f.onclick = function () {
            window.QIO && window.QIO.exportAll();
          }),
        b &&
          (b.onclick = function () {
            window.QIO && window.QIO.print();
          }));
    }
    window.scrollTo(0, 0);
  }
  function at() {
    var t = document.getElementById("sidebar");
    if (t) {
      (t.classList.add("open"), document.body.classList.add("side-open"));
      try {
        history.pushState({ side: 1 }, "");
      } catch (t) {}
    }
  }
  function st(t) {
    var i = document.getElementById("sidebar");
    if (i) {
      var n = i.classList.contains("open");
      if (
        (i.classList.remove("open"),
        document.body.classList.remove("side-open"),
        n && !t)
      )
        try {
          history.state && history.state.side && history.back();
        } catch (t) {}
    }
  }
  ((window.__closeDay = function () {
    var n = new Date();
    n.setHours(0, 0, 0, 0);
    var e =
        n.getFullYear() +
        "-" +
        String(n.getMonth() + 1).padStart(2, "0") +
        "-" +
        String(n.getDate()).padStart(2, "0"),
      a = t.orders.filter(function (t) {
        return t.date === e;
      }),
      s = {
        date: e,
        sales: Math.round(
          a.reduce(function (t, i) {
            return t + i.total;
          }, 0),
        ),
        collected: Math.round(
          a
            .filter(function (t) {
              return "مدفوع" === t.status;
            })
            .reduce(function (t, i) {
              return t + i.total;
            }, 0),
        ),
        cogs: Math.round(
          a.reduce(function (t, i) {
            return t + (i.cost || 0);
          }, 0),
        ),
        estExp: Math.round(((i.expenses || 0) / 30) * 100) / 100,
        orders: a.length,
      };
    s.net = Math.round(s.collected - s.cogs - s.estExp);
    var r = [];
    try {
      r = (window.QStore && window.QStore.kv("closes")) || [];
    } catch (t) {}
    (Array.isArray(r) || (r = []),
      (r = r.filter(function (t) {
        return t.date !== e;
      })).push(s));
    try {
      window.QStore.setKv("closes", r);
    } catch (t) {}
    return (et("money"), s);
  }),
    (window.__qNewItem = function () {
      if (window.QUI) {
        var n,
          e,
          a = (t.suppliers || []).map(function (t) {
            return String(t.name);
          }),
          r = (function () {
            try {
              return window.QSuggest ? window.QSuggest.for(F()) : [];
            } catch (t) {
              return [];
            }
          })(),
          d = r[0] || null,
          c = r.length
            ? '<div class="q-sug"><div class="q-sug-t">اقتراحات جاهزة من نشاطك «' +
              o(F()) +
              '» — دوس على واحد يتعبّى النموذج كله</div><div class="q-sug-list">' +
              r
                .map(function (t, i) {
                  return (
                    '<button type="button" class="q-sug-b" data-sug="' +
                    i +
                    '"><b>' +
                    o(t.n) +
                    "</b><span>" +
                    o(String(t.p)) +
                    " ج · " +
                    o(t.u) +
                    "</span></button>"
                  );
                })
                .join("") +
              "</div></div>"
            : "";
        window.QUI.modal({
          title: "صنف جديد",
          sub: "بيتضاف للمخزون والكاشير مع بعض — مصدر واحد",
          okText: "أضف الصنف",
          body:
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
            (window.QCatalog && QCatalog.has(F())
              ? '<button type="button" class="btn" id="niCatOpen">اختار من كتالوج ' +
                o(F()) +
                " (" +
                s(QCatalog.count(F())) +
                " صنف)</button>"
              : "") +
            "</div>" +
            c +
            '<label><div class="fl">اسم الصنف</div><input class="input" id="niName" placeholder="' +
            o(d ? "مثال: " + d.n : W()) +
            '"></label><label style="display:block;margin-top:10px"><div class="fl">الفئة</div><input class="input" id="niCat" value="' +
            o(d ? d.c : "") +
            '" placeholder="' +
            o(W()) +
            '"></label><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><label><div class="fl">الرصيد الافتتاحي</div><input class="input" id="niStock" inputmode="decimal" placeholder="0"></label><label><div class="fl">التكلفة (ج)</div><input class="input" id="niCost" inputmode="decimal" value="' +
            (d ? d.co : "") +
            '" placeholder="0"></label></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><label><div class="fl">سعر البيع (ج)</div><input class="input" id="niPrice" inputmode="decimal" value="' +
            (d ? d.p : "") +
            '" placeholder="0"></label><label><div class="fl">الوحدة</div><select class="input" id="niUnit">' +
            ((n = r.map(function (t) {
              return t.u;
            })),
            (e = [
              "قطعة",
              "كيلو",
              "لتر",
              "متر",
              "علبة",
              "كرتونة",
              "كيس",
              "دستة",
              "رغيف",
              "كوب",
              "طبق",
              "زوج",
              "طقم",
              "أسطوانة",
              "خدمة",
              "شهر",
              "جلسة",
              "ليلة",
              "يوم",
              "زيارة",
            ].slice()),
            (n || []).forEach(function (t) {
              t && e.indexOf(t) < 0 && e.push(t);
            }),
            e)
              .map(function (t) {
                return (
                  "<option" +
                  (t === (d ? d.u : V()) ? " selected" : "") +
                  ">" +
                  t +
                  "</option>"
                );
              })
              .join("") +
            '</select></label></div><div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><label><div class="fl">المورد (اختياري)</div><input class="input" id="niSup" placeholder="' +
            o(a[0] || "") +
            '" list="niSupList"><datalist id="niSupList">' +
            a
              .map(function (t) {
                return '<option value="' + o(t) + '"></option>';
              })
              .join("") +
            "</datalist></label></div>" +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px"><label><div class="fl">تاريخ الصلاحية (اختياري)</div><input class="input" id="niExp" type="date"></label>' +
            '<div style="font-size:11.5px;color:var(--dim);align-self:end;padding-bottom:8px">بيستخدم في «قرب ينتهي» وفي منع شراء اللي هيخلص قبل ما يتباع. المورد اختياري واسم «مش في القايمة» بيتخزن زي ما هو.</div></div>' +
            (function () {
              var t = null;
              try {
                t = window.QVerticals.current();
              } catch (t) {}
              return t && t.fields && t.fields.length
                ? '<div class="qm-note" style="margin-top:12px"><b>حقول «' +
                    o(t.name) +
                    "»</b> — بتتسجل مع الصنف وتظهر في تفاصيله.</div>" +
                    t.fields
                      .map(function (t, i) {
                        return (
                          '<label style="display:block;margin-top:8px"><div class="fl">' +
                          o(t) +
                          '</div><input class="input" id="niX' +
                          i +
                          '" data-vf="' +
                          o(t) +
                          '"></label>'
                        );
                      })
                      .join("")
                : "";
            })(),
          onMount: function (t, i) {
            var n = t.querySelector("#niCatOpen");
            (n &&
              (n.onclick = function () {
                (i.close(), window.__qCatalogOpen && window.__qCatalogOpen());
              }),
              t.querySelectorAll("[data-sug]").forEach(function (i) {
                i.onclick = function () {
                  var n = r[Number(i.getAttribute("data-sug"))];
                  if (n) {
                    ((t.querySelector("#niName").value = n.n),
                      (t.querySelector("#niCat").value = n.c),
                      (t.querySelector("#niCost").value = n.co),
                      (t.querySelector("#niPrice").value = n.p));
                    var e = t.querySelector("#niUnit");
                    if (e) {
                      var a = !1;
                      if (
                        ([].forEach.call(e.options, function (t) {
                          (t.value !== n.u && t.text !== n.u) || (a = !0);
                        }),
                        !a)
                      ) {
                        var s = document.createElement("option");
                        ((s.text = n.u), e.appendChild(s));
                      }
                      e.value = n.u;
                    }
                    t.querySelectorAll("[data-sug]").forEach(function (t) {
                      t.classList.toggle("on", t === i);
                    });
                  }
                };
              }));
          },
          onOk: function (n, e) {
            var a = String(n.querySelector("#niName").value || "").trim();
            if (!a) return (e.msg("اكتب اسم الصنف", !0), !1);
            if (
              t.items.some(function (t) {
                return String(t.name).trim() === a;
              })
            )
              return (e.msg("فيه صنف بنفس الاسم — عدّل رصيده من الجرد", !0), !1);
            var s = function (t) {
                var i = Number(
                  String(null == t ? "" : t).replace(/[^\d.-]/g, ""),
                );
                return isFinite(i) ? i : 0;
              },
              r = s(n.querySelector("#niStock").value),
              d = s(n.querySelector("#niCost").value),
              o = s(n.querySelector("#niPrice").value);
            if (r < 0 || d < 0 || o < 0)
              return (e.msg("الأرقام لازم تكون صفر أو أكبر", !0), !1);
            if (!(o > 0))
              return (e.msg("سعر البيع لازم يكون أكبر من صفر", !0), !1);
            var c,
              l = 1001;
            (t.items.forEach(function (t) {
              var i = /^IT-(\d+)$/.exec(String(t.id || ""));
              i && (l = Math.max(l, Number(i[1]) + 1));
            }),
              t.items.push({
                id: "IT-" + l,
                name: a,
                cat:
                  String(n.querySelector("#niCat").value || "").trim() || "عام",
                stock: r,
                daily: 0,
                days: 999,
                cost: d,
                price: o,
                supplier: String(n.querySelector("#niSup").value || "").trim(),
                expiry: (function () {
                  var v = String((n.querySelector("#niExp") || {}).value || "").trim();
                  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
                })(),
                sku: "IT-" + l,
                barcode: "",
                unit: String((n.querySelector("#niUnit") || {}).value || V()),
                variant: {},
                priceRetail: o,
                priceWholesale: o,
                extra:
                  ((c = {}),
                  n.querySelectorAll("[data-vf]").forEach(function (t) {
                    var i = String(t.value || "").trim();
                    i && (c[t.getAttribute("data-vf")] = i);
                  }),
                  c),
              }),
              QD.save(t));
            try {
              i = QD.metrics(t);
            } catch (t) {}
            (e.close(), et("stock"));
            try {
              window.QUI &&
                window.QUI.toast &&
                window.QUI.toast("اتضاف الصنف: " + a);
            } catch (t) {}
          },
        });
      }
    }),
    (window.__qCatalogOpen = function (n) {
      if (window.QCatalog) {
        var e = F();
        if (QCatalog.has(e))
          QCatalog.open(e, function (e) {
            n
              ? n(e)
              : (function (n) {
                  var e = 0,
                    a = 0,
                    r = 1001;
                  (t.items.forEach(function (t) {
                    var i = /^IT-(\d+)$/.exec(String(t.id || ""));
                    i && (r = Math.max(r, Number(i[1]) + 1));
                  }),
                    n.forEach(function (i) {
                      t.items.some(function (t) {
                        return String(t.name).trim() === i.n;
                      })
                        ? a++
                        : (t.items.push({
                            id: "IT-" + r++,
                            name: i.n,
                            cat: i.c || "عام",
                            stock: 0,
                            daily: 0,
                            days: 999,
                            cost: i.co || 0,
                            price: i.p || 0,
                            supplier: "",
                            sku: "IT-" + r,
                            barcode: "",
                            unit: i.u || V(),
                            variant: {},
                            priceRetail: i.p || 0,
                            priceWholesale: i.p || 0,
                            extra: {},
                          }),
                          e++);
                    }),
                    QD.save(t));
                  try {
                    i = QD.metrics(t);
                  } catch (t) {}
                  et("stock");
                  try {
                    window.QUI &&
                      window.QUI.toast &&
                      window.QUI.toast(
                        "اتضاف " +
                          s(e) +
                          " صنف من كتالوج " +
                          F() +
                          (a ? " · " + s(a) + " كانوا موجودين" : ""),
                      );
                  } catch (t) {}
                })(e);
          });
        else
          try {
            window.QUI &&
              window.QUI.toast &&
              window.QUI.toast(
                "مفيش كتالوج جاهز للنشاط ده لسه — استخدم «صنف جديد»",
              );
          } catch (t) {}
      }
    }),
    (window.__qStocktake = function () {
      if (window.QUI && t.items.length) {
        var n = t.items
          .slice()
          .sort(function (t, i) {
            return String(t.name).localeCompare(String(i.name), "ar");
          })
          .map(function (t) {
            return (
              '<option value="' +
              o(t.id) +
              '">' +
              o(t.name) +
              " — النظام: " +
              s(t.stock) +
              "</option>"
            );
          })
          .join("");
        window.QUI.modal({
          title: "جرد صنف",
          sub: "اكتب الكمية اللي عدّيتها فعليًا — الفرق بيتحسب قبل ما تطبّق",
          okText: "طبّق الجرد",
          body:
            '<label><div class="fl">الصنف</div><select class="input" id="stItem">' +
            n +
            '</select></label><label style="display:block;margin-top:10px"><div class="fl">الكمية المعدودة فعليًا</div><input class="input" id="stQty" inputmode="numeric" placeholder="0"></label><div class="qm-note" id="stNote" style="margin-top:10px">اختار الكمية المعدودة عشان الفرق يظهر هنا.</div>',
          onOk: function (n, e) {
            var a = n.querySelector("#stItem").value,
              r = String(n.querySelector("#stQty").value || "").trim();
            if (!r) return (e.msg("اكتب الكمية اللي عدّيتها", !0), !1);
            var d = Number(r.replace(/[^\d.-]/g, ""));
            if (!isFinite(d) || d < 0)
              return (e.msg("الكمية لازم رقم صفر أو أكبر", !0), !1);
            var o = null;
            if (
              (t.items.forEach(function (t) {
                t.id === a && (o = t);
              }),
              !o)
            )
              return (e.msg("الصنف مش موجود", !0), !1);
            var c = d - o.stock;
            ((o.stock = d),
              (o.days = (o.dailyCalc != null ? o.dailyCalc : o.daily) > 0 ? Math.round(d / (o.dailyCalc != null ? o.dailyCalc : o.daily)) : 999),
              QD.save(t));
            try {
              i = QD.metrics(t);
            } catch (t) {}
            (e.close(), et("stock"));
            try {
              window.QUI &&
                window.QUI.toast &&
                window.QUI.toast(
                  "اتسجل الجرد — الفرق " +
                    (0 === c ? "صفر" : "‎" + (c > 0 ? "+" : "") + s(c) + "‎"),
                );
            } catch (t) {}
          },
        });
        !(function () {
          var i = document.getElementById("stItem"),
            n = document.getElementById("stQty"),
            e = document.getElementById("stNote");
          function a() {
            var a = null;
            if (
              (t.items.forEach(function (t) {
                t.id === i.value && (a = t);
              }),
              a)
            ) {
              var r = String(n.value || "").trim();
              if (!r)
                return (
                  (e.textContent =
                    "النظام بيقول " + s(a.stock) + " — اكتب اللي عدّيته."),
                  void (e.className = "qm-note")
                );
              var d = Number(r.replace(/[^\d.-]/g, ""));
              if (!isFinite(d))
                return (
                  (e.textContent = "الكمية مش رقم."),
                  void (e.className = "qm-note bad")
                );
              var o = d - a.stock;
              ((e.textContent =
                "النظام: " +
                s(a.stock) +
                " · المعدود: " +
                s(d) +
                " · الفرق: " +
                (0 === o ? "صفر" : "‎" + (o > 0 ? "+" : "") + s(o) + "‎") +
                (o < 0 ? " (عجز)" : o > 0 ? " (زيادة)" : "")),
                (e.className = "qm-note" + (o < 0 ? " bad" : "")));
            }
          }
          i && n && e && ((i.onchange = a), (n.oninput = a), a());
        })();
      }
    }),
    (window.__qNewMove = function () {
      window.QUI &&
        window.QCashbox &&
        window.QUI.modal({
          title: "حركة خزنة جديدة",
          sub: "بتتسجل في الخزنة وبتتحسب في رصيد الدرج على طول",
          okText: "سجّل الحركة",
          body:
            '<label><div class="fl">نوع الحركة</div><select class="input" id="nmType">' +
            ["مصروف", "سحب مالك", "تحصيل آجل", "مبيعات كاش", "إيداع مالك"]
              .map(function (t) {
                return "<option>" + o(t) + "</option>";
              })
              .join("") +
            '</select></label><label style="display:block;margin-top:10px"><div class="fl">المبلغ (ج)</div><input class="input" id="nmAmount" inputmode="decimal" placeholder="150"></label><label style="display:block;margin-top:10px"><div class="fl">السبب / البيان</div><input class="input" id="nmReason" placeholder="مثال: فاتورة كهربا"></label>',
          onOk: function (t, i) {
            var n = window.QCashbox.addMove(
              t.querySelector("#nmType").value,
              t.querySelector("#nmAmount").value,
              t.querySelector("#nmReason").value,
              {},
            );
            if (!n || !1 === n.ok)
              return (i.msg((n && n.msg) || "مش قادر أسجّل الحركة", !0), !1);
            (i.close(), et("money"));
          },
        });
    }),
    (window.__qNewSupplier = function () {
      window.QUI &&
        window.QUI.modal({
          title: "مورد جديد",
          sub: "بيتضاف لسجل الموردين وبدفتر الموردين مع بعض",
          okText: "أضف المورد",
          body: '<label><div class="fl">اسم المورد</div><input class="input" id="ns2Name" placeholder="مثال: أسواق المستقبل"></label><label style="display:block;margin-top:10px"><div class="fl">مهلة التوريد (يوم)</div><input class="input" id="ns2Lead" inputmode="numeric" placeholder="7"></label><label style="display:block;margin-top:10px"><div class="fl">أيام السماح للدفع</div><input class="input" id="ns2Credit" inputmode="numeric" placeholder="30"></label><label style="display:block;margin-top:10px"><div class="fl">رصيد افتتاحي (ج)</div><input class="input" id="ns2Open" inputmode="decimal" placeholder="0"></label>',
          onOk: function (i, n) {
            var e = String(i.querySelector("#ns2Name").value || "").trim();
            if (!e) return (n.msg("اسم المورد مطلوب", !0), !1);
            var a =
                Number(
                  String(i.querySelector("#ns2Lead").value || "").replace(
                    /[^\d.]/g,
                    "",
                  ),
                ) || 0,
              s =
                Number(
                  String(i.querySelector("#ns2Credit").value || "").replace(
                    /[^\d.]/g,
                    "",
                  ),
                ) || 30,
              r =
                Number(
                  String(i.querySelector("#ns2Open").value || "").replace(
                    /[^\d.-]/g,
                    "",
                  ),
                ) || 0;
            if (
              t.suppliers.some(function (t) {
                return String(t.name).trim() === e;
              })
            )
              return (n.msg("فيه مورد بنفس الاسم مسجل", !0), !1);
            var d = 201;
            (t.suppliers.forEach(function (t) {
              var i = /^SP-(\d+)$/.exec(t.id);
              i && (d = Math.max(d, Number(i[1]) + 1));
            }),
              t.suppliers.push({
                id: "SP-" + d,
                name: e,
                items: 0,
                lead: a,
                otif: 0,
                balance: r,
                rating: 0,
              }),
              QD.save(t));
            try {
              window.QPurchasing &&
                window.QPurchasing.addSupplier &&
                window.QPurchasing.addSupplier(e, a, s, r);
            } catch (t) {}
            (n.close(), et("suppliers"));
          },
        });
    }),
    (window.__qNewProject = function () {
      window.QUI &&
        (window.QUI.modal({
          title: "مشروع جديد",
          sub: "الميزانية والمهام والتسليم — الباقي بيتحسب لوحده",
          okText: "أضف المشروع",
          body:
            '<label><div class="fl">اسم المشروع</div><input class="input" id="npName" placeholder="مثال: افتتاح فرع"></label><label style="display:block;margin-top:10px"><div class="fl">الميزانية (ج)</div><input class="input" id="npBudget" inputmode="decimal" placeholder="50000"></label><label style="display:block;margin-top:10px"><div class="fl">عدد المهام</div><input class="input" id="npTasks" inputmode="numeric" placeholder="10"></label><label style="display:block;margin-top:10px"><div class="fl">تاريخ التسليم</div>' +
            window.QUI.dateField("npDue", {
              hint: "اكتب التاريخ بالعربي — مثال: 17 يناير 2027",
            }) +
            "</label>",
          onOk: function (i, n) {
            var e = (i.querySelector("#npName").value || "").trim(),
              a =
                Number(
                  String(i.querySelector("#npBudget").value || "").replace(
                    /[^\d.]/g,
                    "",
                  ),
                ) || 0,
              s =
                parseInt(
                  String(i.querySelector("#npTasks").value || "").replace(
                    /[^\d]/g,
                    "",
                  ),
                  10,
                ) || 0;
            if (!e) return (n.msg("اكتب اسم المشروع", !0), !1);
            if (!a) return (n.msg("اكتب ميزانية أكبر من صفر", !0), !1);
            var r = window.QUI.dateValue("npDue");
            if (!r)
              return (n.msg("التاريخ مش مفهوم — اكتبه زي المثال", !0), !1);
            var d = 1;
            (t.projects.forEach(function (t) {
              var i = /^PR-(\d+)$/.exec(t.id);
              i && (d = Math.max(d, Number(i[1]) + 1));
            }),
              t.projects.push({
                id: "PR-" + ("0" + d).slice(-2),
                name: e,
                budget: a,
                spent: 0,
                tasks: s,
                done: 0,
                due: r,
              }),
              QD.save(t),
              n.close(),
              et("projects"));
          },
        }),
        setTimeout(function () {
          window.QUI.bindDate("npDue");
        }, 0));
    }),
    (window.__qarar2 = { go: et }),
    (window.QShellRefresh = function (opts) {
      /* wave5: قبل كده كانت بتحدّث التنقّل بس والشاشة تفضل قديمة.
         دلوقتي إعادة رسم آمنة لنفس الـroute (مسودة/تركيز/سكرول محفوظة،
         مودال مفتوح = تأجيل) بعد تجميع قصير يلمّ كتابات العملية الواحدة. */
      try {
        ((t = window.QD.load()), (i = window.QD.metrics(t)), _());
      } catch (t) {}
      try { pendingRetChip(); } catch (t) {}
      qsrSchedule({ force: true, delay: opts && opts.delay != null ? opts.delay : 30 });
      return true;
    }),
    (window.QShellRefreshNow = function () { return qsrDoRefresh(true); }),
    (window.__sideOpen = at),
    (window.__sideClose = st),
    window.addEventListener("popstate", function () {
      st(!0);
    }),
    document.addEventListener("click", function (t) {
      var i,
        n = t.target.closest("[data-go]");
      if (n) return (et(n.getAttribute("data-go")), void st(!1));
      t.target.closest("#btnBrief")
        ? window.QBrief && window.QBrief.show()
        : t.target.closest("#btnMenu")
          ? (i = document.getElementById("sidebar")) &&
            (i.classList.contains("open") ? st(!1) : at())
          : t.target.closest("#sideClose") || t.target.closest("#sideBackdrop")
            ? st(!1)
            : t.target.closest("#btnOut") &&
              (st(!1),
              clearAccountDom(),
              window.QAuth.clear(),
              window.QIDs && window.QIDs.clear(),
              window.QAuth.showAuth());
    }),
    document.addEventListener("keydown", function (t) {
      if ("Escape" === t.key)
        try {
          st(!1);
        } catch (t) {}
    }),
    (window.QShell = {
      go: function (t) {
        et(t);
      },
      registerScreen: function (id, opt) {
        opt = opt || {};
        if (!id) return false;
        EXTRA[id] = {
          id: id,
          label: String(opt.label || id),
          aliases: Array.isArray(opt.aliases) ? opt.aliases.map(String) : [],
          group: String(opt.group || "أدوات"),
          icon: opt.icon || "tools",
          when: typeof opt.when === "function" ? opt.when : null,
          perm: opt.perm || null,
          render: typeof opt.render === "function" ? opt.render : function () { return ""; }
        };
        try { _(); } catch (e) {}
        return true;
      },
      screens: function () { return Object.keys(EXTRA); },
      screenList: function () {
        return Object.keys(EXTRA).map(function (k) {
          var e = EXTRA[k];
          return { id: k, label: e.label, group: e.group, aliases: e.aliases || [] };
        });
      },
      refresh: function (opts) { return window.QShellRefresh(opts); },
      refreshNow: function () { return qsrDoRefresh(true); },
      refreshState: function () {
        return { pending: qsrPending, rendering: qsrRendering,
          chain: qsrChain, count: qsrCount, modal: qsrModalOpen() };
      },
      _routePerms: ROUTE_PERM,
      _permOK: permOK,
      /* أسماء Origin لنفس جدول الصلاحيات */
      canOpen: function (t) { return permOK(t); },
      routePerms: ROUTE_PERM,
      catHint: W,
      unitFor: V,
      start: function (e) {
        n = e || n;
        try {
          window.QMigrate1 &&
            (window.QMigrate1.run(), window.QMigrate1.repair());
        } catch (t) {}
        try {
          window.QFixDigits && window.QFixDigits.run();
        } catch (t) {}
        if (
          ((t = window.QD.load()),
          (i = window.QD.metrics(t)),
          (t.profile || {}).activity)
        ) {
          var r;
          ((a("whoName").textContent = e.name || "مستخدم"),
            (a("whoMail").textContent = e.email || ""),
            (a("avatar").textContent = (e.name || "م").trim().charAt(0)));
          var d,
            c = a("q");
          if (
            (c &&
              !c.dataset.bound &&
              ((c.dataset.bound = "1"),
              c.addEventListener("keydown", function (i) {
                if ("Enter" === i.key) {
                  var n = c.value.trim();
                  if (n) {
                    var e = n.toLowerCase(),
                      a = t.items
                        .filter(function (t) {
                          return (
                            String(t.name || "")
                              .toLowerCase()
                              .indexOf(e) > -1
                          );
                        })
                        .slice(0, 5);
                    !(function (t, i, n) {
                      var e = document.getElementById("qsearch");
                      e && e.remove();
                      var a = document.createElement("div");
                      ((a.id = "qsearch"),
                        (a.style.cssText =
                          "position:fixed;top:64px;right:290px;width:560px;max-height:70vh;overflow:auto;z-index:9000;background:var(--panel,#111c33);border:1px solid var(--border);border-radius:14px;box-shadow:0 18px 40px rgba(0,0,0,.45)"));
                      var r = i
                          .map(function (t) {
                            var i = !1;
                            try {
                              i = !(
                                !window.QMigrate ||
                                !window.QMigrate.hasLegacyPayload(t.typeId)
                              );
                            } catch (t) {}
                            return (
                              '<div class="qhit" data-go="' +
                              o(
                                t.customer
                                  ? "customers"
                                  : i
                                    ? t.typeId
                                    : "gtype:" + t.typeId,
                              ) +
                              '" style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--border);cursor:pointer"><span class="tag">' +
                              o(t.typeName) +
                              '</span><div style="flex:1"><b>' +
                              o(t.label) +
                              "</b>" +
                              (t.client ? " — " + o(t.client) : "") +
                              '<div style="font-size:11px;color:var(--text-3)">' +
                              o(t.stage || "") +
                              '</div></div><span style="color:var(--text-2)">فتح ←</span></div>'
                            );
                          })
                          .join(""),
                        d = n
                          .map(function (t) {
                            return (
                              '<div class="qhit" data-go="stock" style="display:flex;align-items:center;gap:10px;padding:10px 14px;border-top:1px solid var(--border);cursor:pointer"><span class="tag teal">صنف</span><div style="flex:1"><b>' +
                              o(t.name) +
                              '</b><div style="font-size:11px;color:var(--text-3)">' +
                              o(t.cat || "") +
                              '</div></div><span style="color:var(--text-2)">فتح ←</span></div>'
                            );
                          })
                          .join(""),
                        c =
                          i.length || n.length
                            ? ""
                            : '<div style="padding:18px;font-size:12.5px;color:var(--text-2)">مفيش نتيجة لـ «' +
                              o(t) +
                              "» في الشغل ولا الأصناف. البحث بيغطي اسم العميل والموبايل والحقول النوعية للأشغال المسموح لك تشوفها.</div>";
                      ((a.innerHTML =
                        '<div style="display:flex;align-items:center;gap:8px;padding:10px 14px"><b style="font-size:12.5px">نتيجة البحث</b><span class="chip">' +
                        s(i.length) +
                        ' شغلة</span><span class="chip">' +
                        s(n.length) +
                        ' صنف</span><div style="flex:1"></div><button class="btn sm ghost" id="qClose">إغلاق</button></div>' +
                        r +
                        d +
                        c),
                        document.body.appendChild(a),
                        (a.querySelector("#qClose").onclick = function () {
                          a.remove();
                        }),
                        a.querySelectorAll(".qhit").forEach(function (t) {
                          t.onclick = function () {
                            var i = t.getAttribute("data-go");
                            (a.remove(), et(i));
                          };
                        }));
                    })(
                      n,
                      window.QAll && window.QAll.search
                        ? window.QAll.search(n)
                        : [],
                      a,
                    );
                  }
                }
              })),
            et(C("hub") ? "hub" : C("tasks") ? "tasks" : "hub"),
            !window.QSetup ||
              ("owner" !== n.role && "manager" !== n.role) ||
              !window.QSetup.needed(n))
          )
            (window.QBrief &&
              window.QBrief.shouldShow() &&
              ("owner" === n.role || "manager" === n.role) &&
              (window.QBrief.show(), window.QBrief.markShown()),
              window.addEventListener("resize", function () {
                (clearTimeout(d),
                  (d = setTimeout(function () {
                    (P(document), E(document));
                  }, 120)));
              }));
          else window.QSetup.open(n);
        } else
          (r = a("view")) &&
            window.QVerticals &&
            (_(),
            pendingRetChip(),
            (a("crumb").innerHTML = "<span>قرار</span> / <b>نوع النشاط</b>"),
            (r.innerHTML =
              '<div class="page-head"><div><h1>اختار نوع نشاطك</h1><div class="desc">التطبيق كله بيتبني على النشاط: الشاشات، الأصناف، الوحدات، والأسعار. اختاره مرة واحدة، وتقدر تغيّره بعدين من «بياناتي».</div></div></div><div class="panel"><div style="padding:14px">' +
              window.QVerticals.chooseHtml("") +
              "</div></div>"),
            window.QVerticals.bindChoose(function (n) {
              var e = window.QD.load();
              ((e.profile = e.profile || {}),
                (e.profile.activity = n.name),
                (e.profile.typeId = n.id || ""),
                window.QD.save(e),
                (t = window.QD.load()),
                (i = window.QD.metrics(t)),
                et("hub"));
            }));
      },
    }));
  /* ===== تبديل حساب (qarar:account): إعادة رسم بعد التبديل =====
     الوحدات بتصفّر ذاكرتها عند الحدث، بس اللي ما بيلمسش DOM كان بيسيب
     محتوى/حقول فورم الحساب السابق باينة بصريًا تحت الحساب الجديد لحد
     أول تنقّل. المسار الفعلي للدخول: auth بيطلق الحدث قبل setSession
     وshowApp/start، وstart بيرسم hub (أو اختيار النشاط) — فإعادة الرسم
     هنا لازمة لما التبديل يحصل والتطبيق ظاهر أصلًا، وممنوعة لما لسه
     على شاشة الدخول عشان ما نقفلش معالج إعداد/ملخص فتحه start.
     التنضيف فوري ومتزامن (مفيش لحظة يبان فيها السابق)، وإعادة رسم
     المسار الحالي مؤجلة microtask: كل مستمعي الوحدات يصفّروا ذاكرتهم
     الأول مهما كان ترتيب تحميل السكربتات، والجلسة الجديدة تكون
     اتكتبت. عرض بس — مفيش أي كتابة بيانات هنا. */
  var acctSwitchGen = 0;
  function clearAccountDom() {
    try {
      window.QUI && window.QUI.closeAll && window.QUI.closeAll();
    } catch (t) {}
    try {
      st(!0);
    } catch (t) {}
    try {
      var qs = a("qsearch");
      if (qs && qs.remove) qs.remove();
    } catch (t) {}
    /* كاميرا مسح مفتوحة لحظة التبديل (posVid/pdCamVideo/sp-camera):
       أوقف tracks أي video معروض قبل مسح DOM — مسارات الإيقاف
       الداخلية للوحدات (watcher الكاشير مثلًا) بتكمّل تنضيف حالتها.
       كاميرا لسه بتتفتح (getUserMedia ما ردّش) مسؤولية وحدتها. */
    try {
      if (document.querySelectorAll)
        Array.prototype.forEach.call(
          document.querySelectorAll("video"),
          function (v) {
            try {
              var s = v.srcObject;
              if (s && s.getTracks)
                s.getTracks().forEach(function (tr) {
                  try {
                    tr.stop();
                  } catch (e) {}
                });
              v.srcObject = null;
            } catch (e) {}
          },
        );
    } catch (t) {}
    try {
      var view = a("view");
      if (view) view.innerHTML = "";
      var nav = a("navList");
      if (nav) nav.innerHTML = "";
    } catch (t) {}
    try {
      NAVQ = "";
      var q = a("q");
      if (q) q.value = "";
      var ns = a("navSearch");
      if (ns) ns.value = "";
      var nsc = a("navSearchClear");
      if (nsc && nsc.style) nsc.style.display = "none";
    } catch (t) {}
    /* هوية الشريط ما تفضلش باسم/إيميل السابق لو start ما حدّثهاش
       (فرع اختيار النشاط ما بيكتبش whoName/whoMail/avatar) */
    try {
      ["whoName", "whoMail", "avatar"].forEach(function (id) {
        var el = a(id);
        if (el) el.textContent = "";
      });
    } catch (t) {}
    /* عدد مرتجعات الحساب السابق المعلّقة ما يبانش تحت الجديد ولا على
       شاشة الدخول — et اللي بعد التبديل/الدخول بيعيد قراءته من الحساب
       الحالي وبيعرضه لو فيه */
    try {
      var chip = a("pendingRetChip");
      if (chip) {
        chip.style.display = "none";
        chip.textContent = "";
      }
    } catch (t) {}
  }
  try {
    window.addEventListener("qarar:account", function () {
      var gen = ++acctSwitchGen;
      var app = null;
      try {
        app = a("app");
      } catch (t) {}
      var appVisible = !(
        app &&
        app.classList &&
        app.classList.contains("hidden")
      );
      clearAccountDom();
      if (!appVisible) return; /* دخول جديد: start() هو اللي هيرسم */
      var defer =
        window.queueMicrotask ||
        function (f) {
          setTimeout(f, 0);
        };
      defer(function () {
        if (gen !== acctSwitchGen) return; /* تبديلة أحدث سبقتنا */
        try {
          var app2 = a("app");
          if (app2 && app2.classList && app2.classList.contains("hidden"))
            return;
        } catch (t) {}
        try {
          et(e.route || "hub");
        } catch (t) {
          try {
            et("hub");
          } catch (e2) {}
        }
      });
    });
  } catch (t) {}
})();
