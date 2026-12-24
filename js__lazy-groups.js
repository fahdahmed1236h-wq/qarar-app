/* QARAR 2 — تحميل كسول لمجموعات شاشات تقيلة (lazy groups)
   المجموعة ما بتتحمّلش مع إقلاع التطبيق؛ مكانها بنسجّل شاشات مؤقتة (placeholder)
   بنفس الاسم والمجموعة والأيقونة، فتظهر في القائمة والبحث من أول لحظة.
   أول ما المستخدم يفتح أي شاشة من المجموعة، بنحمّل CSS ثم ملفات JS بالترتيب
   الأصلي اللي كانت عليه في index.html، والوحدات الحقيقية بتسجّل نفسها فوق
   المؤقتة عبر QShell.registerScreen، وبعدين نعيد فتح الشاشة المطلوبة.
   الملفات الكسولة داخلة في precache الـPWA (js__pwa.js + sw.js) فتشتغل أوفلاين
   بعد أول زيارة حتى لو الشاشة ما اتفتحتش قبل كده.
   ملحوظة اعتماد: power-ops بيستخدم QSpecialty اختياريًا وقت التأكيد، وspecialty
   لسه eager قبلنا في index.html (لها كارت لوحة واختصارات)، فالاعتماد محفوظ.
   batch-guard بيقرا أقفال الدفعات من localStorage مباشرة، وQPowerOps عنده
   fallback للاختبارات بس، فتأجيل power-ops ما بيكسرش الحارس. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : globalThis;

  var GROUPS = {
    power: {
      css: [
        'css__power.css?v=power110-20261223',
        'css__power-new10.css?v=audit-motion4-20261223'
      ],
      js: [
        'js__power-ops.js?v=power110-20261223',
        'js__power-docs.js?v=wave4-20261224',
        'js__power-insights.js?v=wave3-20261224',
        'js__power-admin.js?v=wave3-20261224',
        'js__power-new10.js?v=wave3-20261224',
        'js__power-catalog.js?v=wave4-20261224'
      ],
      globals: ['QPowerOps', 'QPowerDocs', 'QPowerInsights', 'QPowerAdmin', 'QPowerNew10', 'QPowerCatalog'],
      routes: [
        { id: 'power-ops', label: 'الحضور والتبريد', group: 'أدوات', icon: 'team' },
        { id: 'power-docs', label: 'فواتير وملصقات', group: 'أدوات', icon: 'doc', perm: 'export' },
        { id: 'power-insights', label: 'ذكاء وتقارير', group: 'أدوات', icon: 'team', perm: 'sensitive' },
        { id: 'power-admin', label: 'ورديات ونسخ', group: 'أدوات', icon: 'team', perm: 'settings' },
        { id: 'power-new10', label: '10 ميزات جديدة', group: 'أدوات', icon: 'hub' },
        { id: 'power-catalog', label: '110 ميزة', group: 'أدوات', icon: 'hub' }
      ]
    },
    reports: {
      css: [],
      js: ['js__reports-center.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QReportsCenter'],
      routes: [
        { id: 'reports-center', label: 'مركز التقارير', group: 'القرار', icon: 'analytics', perm: 'export' }
      ]
    },
    /* a31g: DIOS/العقل الذكي أتقل وحدة (قرار+solver+ops-plan+brainmath)
       ومش لازمة للرئيسية/الكاشير. route ثابت في الشل (brain) فالـplaceholder
       بييجي من placeholderFor قبل الرندر الثابت، وبعد التحميل الشل بيرندر
       QBrainMath.view زي ما كان. الاستخدامات الاختيارية بره الشاشة
       (specialty solverPreview واستيراد data-io) بتطلب تحميل المجموعة
       صراحة بدل ما ترجع «غير متاح». */
    dios: {
      css: [],
      js: [
        'js__decision.js?v=beta-20261224-a31h-merge-a38',
        'js__solver-client.js?v=beta-20261224-a31h-merge-a38',
        'js__ops-plan.js?v=beta-20261224-a31h-merge-a38',
        'js__brainmath.js?v=beta-20261224-a31h-merge-a38'
      ],
      globals: ['QDecision', 'QSolver', 'QOpsPlan', 'QBrainMath'],
      routes: [
        { id: 'brain', label: 'العقل الذكي', aliases: ['قرار شراء', 'DIOS', 'خطة الشراء'], group: 'القرار', icon: 'decide', perm: 'sensitive', static: true }
      ]
    },
    devices: {
      css: [],
      js: ['js__devices.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QDevices'],
      routes: [
        { id: 'dv', label: 'استلام جهاز', group: 'شاشات نشاطك', icon: 'orders', static: true },
        { id: 'dv-board', label: 'تذاكر الإصلاح', group: 'شاشات نشاطك', icon: 'clinic', static: true },
        { id: 'dv-parts', label: 'القطع والمخزون', group: 'شاشات نشاطك', icon: 'stock', static: true },
        { id: 'dv-report', label: 'تقارير المحل', group: 'شاشات نشاطك', icon: 'analytics', static: true }
      ]
    },
    mydata: {
      css: [],
      js: ['js__mydata.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QMyData'],
      routes: [
        { id: 'mydata', label: 'بياناتي', group: 'إعدادات المحل', icon: 'settings', perm: 'export', static: true }
      ]
    },
    tax: {
      css: [],
      js: ['js__tax-pro.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QTaxPro'],
      routes: [
        { id: 'tax-pro', label: 'الضرائب — ض.ق.م', aliases: ['الضرائب'], group: 'الفلوس', icon: 'money', perm: 'sensitive' }
      ]
    },
    owner: {
      css: [],
      js: ['js__owner-dash.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QOwnerDash'],
      routes: [
        { id: 'owner-dash', label: 'لوحة المالك', group: 'لوحة المالك', icon: 'hub', perm: 'sensitive' }
      ]
    },
    loyalty: {
      css: [],
      js: ['js__loyalty.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QLoyalty'],
      routes: [
        { id: 'loyalty', label: 'برنامج الولاء', group: 'الناس', icon: 'customers' }
      ]
    },
    branches: {
      css: [],
      js: ['js__branches-pro.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QBranchesPro'],
      routes: [
        { id: 'branches-pro', label: 'الفروع برو', aliases: ['الفروع'], group: 'إعدادات المحل', icon: 'projects', perm: 'sensitive' }
      ]
    },
    payroll: {
      css: [],
      js: ['js__payroll-pro.js?v=beta-20261224-a31h-merge-a38'],
      globals: ['QPayPro2'],
      routes: [
        { id: 'payroll-pro', label: 'مسير الرواتب', aliases: ['الرواتب', 'المرتبات'], group: 'الفلوس', icon: 'money', perm: 'payroll' }
      ]
    },
    /* التنبيهات بتقرا الفواتير المتكررة اختياريًا، فالاتنين مجموعة واحدة
       عشان تنبيهات المتكرر ما تختفيش لو التنبيهات اتفتحت الأول. */
    bills: {
      css: [],
      js: [
        'js__recurring.js?v=beta-20261224-a31h-merge-a38',
        'js__notify-pro.js?v=beta-20261224-a31h-merge-a38'
      ],
      globals: ['QRecurring', 'QNotifyPro'],
      routes: [
        { id: 'recurring', label: 'الفواتير المتكررة', group: 'الفلوس', icon: 'money', perm: 'sensitive' },
        { id: 'notify-pro', label: 'التنبيهات', group: 'الشغل اليومي', icon: 'analytics' }
      ]
    }
  };

  var state = {};   /* name -> {status:'idle|loading|loaded|error', promise, done:{url:1}, error} */
  var routeGroup = {};
  Object.keys(GROUPS).forEach(function (name) {
    var g = GROUPS[name];
    var already = g.globals.every(function (k) { return !!root[k]; });
    state[name] = { status: already ? 'loaded' : 'idle', promise: null, done: {}, error: null };
    if (already) g.js.forEach(function (u) { state[name].done[u] = 1; });
    g.routes.forEach(function (r) { routeGroup[r.id] = name; });
  });

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function routeLabel(id) {
    var g = GROUPS[routeGroup[id]];
    if (g) for (var i = 0; i < g.routes.length; i++) if (g.routes[i].id === id) return g.routes[i].label;
    return id;
  }

  function skeletonHtml(id) {
    var bar = 'height:14px;border-radius:8px;background:var(--panel-2,#E8EDF4);margin:0 0 12px;opacity:.75';
    return '<div data-lazy-skeleton="' + esc(id) + '" role="status" aria-live="polite" aria-busy="true" style="padding:6px 2px">' +
      '<div class="page-head"><div><h1>' + esc(routeLabel(id)) + '</h1>' +
      '<div class="desc">بنجهّز الشاشة دي لأول مرة… ثواني وتفتح لوحدها.</div></div></div>' +
      '<div class="panel" style="padding:20px 18px">' +
      '<div style="' + bar + ';width:42%"></div>' +
      '<div style="' + bar + ';width:88%"></div>' +
      '<div style="' + bar + ';width:71%"></div>' +
      '<div style="' + bar + ';width:55%;margin-bottom:0"></div>' +
      '</div></div>';
  }

  function errorHtml(id) {
    var st = state[routeGroup[id]] || {};
    var offline = typeof navigator !== 'undefined' && navigator && navigator.onLine === false;
    return '<div data-lazy-error="' + esc(id) + '" role="alert" style="padding:6px 2px">' +
      '<div class="page-head"><div><h1>' + esc(routeLabel(id)) + '</h1>' +
      '<div class="desc">الشاشة دي ما اتحمّلتش.</div></div></div>' +
      '<div class="panel" style="padding:22px 18px;text-align:center">' +
      '<div style="font-size:15px;font-weight:800;margin-bottom:6px">حصلت مشكلة واحنا بنجهّز الشاشة</div>' +
      '<div style="font-size:13px;color:var(--text-2);line-height:1.9;max-width:440px;margin:0 auto 14px">' +
      (offline
        ? 'إنت أوفلاين دلوقتي، وملفات الشاشة دي لسه ما اتحفظتش على الجهاز. وصّل النت مرة واحدة ودوس إعادة المحاولة، وبعدها هتشتغل أوفلاين.'
        : 'ممكن تكون الشبكة قطعت لحظة التحميل. بياناتك زي ما هي — دوس إعادة المحاولة.') +
      '</div>' +
      '<button type="button" class="btn primary" data-lazy-retry="' + esc(id) + '">إعادة المحاولة</button>' +
      (st.error ? '<div style="font-size:11px;color:var(--dim);margin-top:10px" dir="ltr">' + esc(st.error) + '</div>' : '') +
      '</div></div>';
  }

  function loadCss(url) {
    return new Promise(function (resolve) {
      if (typeof document === 'undefined') return resolve(false);
      var existing = document.querySelector('link[data-lazy-css="' + url + '"]');
      if (existing) return resolve(true);
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = url;
      link.setAttribute('data-lazy-css', url);
      var settled = false;
      var timer = setTimeout(function () { done(false); }, 8000);
      var done = function (ok) {
        if (!settled) { settled = true; clearTimeout(timer); resolve(ok); }
      };
      link.onload = function () { done(true); };
      /* فشل CSS مش بيوقف الشاشة: بتفتح من غير تنسيق المجموعة بدل ما ما تفتحش خالص */
      link.onerror = function () { done(false); };
      document.head.appendChild(link);
    });
  }

  function loadJs(url) {
    return new Promise(function (resolve, reject) {
      if (typeof document === 'undefined') return reject(new Error('no-document'));
      var s = document.createElement('script');
      s.src = url;
      s.async = false;
      var timer = setTimeout(function () {
        cleanup();
        reject(new Error('timeout:' + url));
      }, 25000);
      function cleanup() { clearTimeout(timer); s.onload = s.onerror = null; }
      s.onload = function () { cleanup(); resolve(url); };
      s.onerror = function () {
        cleanup();
        if (s.parentNode) s.parentNode.removeChild(s);
        reject(new Error('load-failed:' + url));
      };
      document.body.appendChild(s);
    });
  }

  function loadGroup(name) {
    var g = GROUPS[name], st = state[name];
    if (!g || !st) return Promise.reject(new Error('unknown-group:' + name));
    if (st.status === 'loaded') return Promise.resolve(name);
    if (st.status === 'loading' && st.promise) return st.promise;
    st.status = 'loading';
    st.error = null;
    var chain = Promise.all(g.css.map(loadCss));
    g.js.forEach(function (url) {
      chain = chain.then(function () {
        if (st.done[url]) return null;
        return loadJs(url).then(function () { st.done[url] = 1; });
      });
    });
    st.promise = chain.then(function () {
      var missing = g.globals.filter(function (k) { return !root[k]; });
      if (missing.length) throw new Error('missing-globals:' + missing.join(','));
      st.status = 'loaded';
      st.promise = null;
      return name;
    }).catch(function (err) {
      st.status = 'error';
      st.error = String((err && err.message) || err);
      st.promise = null;
      throw err;
    });
    return st.promise;
  }

  /* بعد ما المجموعة تتحمّل، الوحدات الحقيقية سجّلت نفسها فوق المؤقتة.
     نعيد فتح الشاشة بس لو المستخدم لسه واقف على الـskeleton بتاعها —
     لو مشي لشاشة تانية ما بنشدّهوش راجع. */
  function reopenIfWaiting(id) {
    if (typeof document === 'undefined') return;
    var view = document.getElementById('view');
    if (!view) return;
    var waiting = view.querySelector('[data-lazy-skeleton="' + id + '"],[data-lazy-error="' + id + '"]');
    if (waiting && root.QShell && root.QShell.go) root.QShell.go(id);
  }

  function placeholderRender(id) {
    return function () {
      var name = routeGroup[id], st = state[name];
      if (st.status === 'error') return errorHtml(id);
      if (st.status === 'loaded') return errorHtml(id); /* اتحمّلت بس ما سجّلتش نفسها — خطأ صريح بدل صفحة فاضية */
      loadGroup(name).then(function () { reopenIfWaiting(id); })
        .catch(function () { reopenIfWaiting(id); });
      return skeletonHtml(id);
    };
  }

  function registerPlaceholders() {
    if (!root.QShell || typeof root.QShell.registerScreen !== 'function') return false;
    var screens = typeof root.QShell.screens === 'function' ? root.QShell.screens() : [];
    Object.keys(GROUPS).forEach(function (name) {
      if (state[name].status === 'loaded') return;
      GROUPS[name].routes.forEach(function (r) {
        if (r.static) return; /* route ثابت في الشل: placeholderFor بيغطيه */
        if (screens.indexOf(r.id) > -1) return;
        root.QShell.registerScreen(r.id, {
          label: r.label, aliases: r.aliases || [], group: r.group, icon: r.icon, perm: r.perm || null,
          render: placeholderRender(r.id)
        });
      });
    });
    return true;
  }

  /* nav-tidy بيخفي أي بند مش في خطته، وشاشات المجموعات الكسولة مش فيها،
     فكانت هتختفي من القائمة والبحث قبل التحميل وبعده. بنرجّع إظهار بنودنا بس
     (هي أصلًا عدّت فلتر الصلاحيات والدور في renderNav قبل ما توصل للـDOM). */
  function unhideNavItems() {
    if (typeof document === 'undefined') return;
    Object.keys(routeGroup).forEach(function (id) {
      /* الـroutes الثابتة الخاصة بنشاط (dv/mydata) إظهارها قرار الشل/nav-tidy
         مش قرارنا؛ بنرجّع بس بنود الـplaceholder ومدخل العقل الذكي. */
      var grp0 = GROUPS[routeGroup[id]];
      var def = grp0 && grp0.routes.filter(function (r) { return r.id === id; })[0];
      if (def && def.static && id !== 'brain') return;
      var items = document.querySelectorAll('#navList [data-go="' + id + '"]');
      Array.prototype.forEach.call(items, function (it) {
        if (it.style.display === 'none') it.style.display = '';
        var grp = it.closest && it.closest('.side-group');
        if (grp && grp.style.display === 'none') grp.style.display = '';
      });
    });
  }
  function watchNav() {
    if (typeof document === 'undefined' || !root.MutationObserver) return;
    var host = document.getElementById('navList');
    if (!host) return;
    /* بنراقب تغيير style نفسه: أول ما nav-tidy يخفي بند من بنودنا نرجّعه.
       إظهارنا بيغيّر style مرة كمان فينده المراقب، بس ساعتها مفيش حاجة
       تتغيّر فبيقف — مفيش حلقة. إعادة رسم القائمة (childList) بتتغطى برضه. */
    var obs = new MutationObserver(function () { unhideNavItems(); });
    obs.observe(host, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    setTimeout(unhideNavItems, 900);
    setTimeout(unhideNavItems, 2500);
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', function (ev) {
      var btn = ev.target && ev.target.closest && ev.target.closest('[data-lazy-retry]');
      if (!btn) return;
      var id = btn.getAttribute('data-lazy-retry');
      var name = routeGroup[id];
      if (!name) return;
      state[name].status = 'idle';
      state[name].error = null;
      var view = document.getElementById('view');
      if (view) view.innerHTML = skeletonHtml(id);
      loadGroup(name).then(function () { reopenIfWaiting(id); })
        .catch(function () { reopenIfWaiting(id); });
    });
  }

  function allUrls() {
    var urls = [];
    Object.keys(GROUPS).forEach(function (name) {
      GROUPS[name].css.concat(GROUPS[name].js).forEach(function (u) { urls.push(u); });
    });
    return urls;
  }

  /* للـroutes الثابتة في الشل (brain/dv/mydata): الشل بينده هنا قبل
     الرندر الثابت؛ لو المجموعة لسه ما اتحملتش بنرجع skeleton ونبدأ
     التحميل، وبعد ما يخلص reopenIfWaiting يعيد فتح نفس الشاشة فتترندر
     حقيقية. لو اتحملت أو الـroute مش كسول بنرجع null والشل يكمل عادي. */
  function placeholderFor(id) {
    var name = routeGroup[id];
    if (!name) return null;
    var st = state[name];
    if (st.status === 'loaded') return null;
    if (st.status === 'error') return errorHtml(id);
    loadGroup(name).then(function () { reopenIfWaiting(id); })
      .catch(function () { reopenIfWaiting(id); });
    return skeletonHtml(id);
  }

  root.QLazyGroups = {
    groups: GROUPS,
    routes: Object.keys(routeGroup),
    urls: allUrls,
    load: loadGroup,
    placeholderFor: placeholderFor,
    state: function (name) {
      var st = state[name];
      return st ? { status: st.status, error: st.error, done: Object.keys(st.done) } : null;
    },
    _skeletonHtml: skeletonHtml,
    _errorHtml: errorHtml
  };

  if (!registerPlaceholders() && typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      registerPlaceholders();
      watchNav();
    });
  } else {
    watchNav();
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = root.QLazyGroups;
})();
