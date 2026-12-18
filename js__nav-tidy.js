/* QARAR 2 — ترتيب القائمة الجانبية (nav-tidy)
   قائمة واحدة منطقية: الشاشات القديمة اللي ليها بديل أحدث بتتشال من القائمة (المسار شغال)،
   الأسماء تتوحد، والبنود تتوزع على المجموعات الموجودة نفسها بترتيب ثابت. */
(function () {
  var HIDE = ['stock', 'purchasing', 'tax', 'branches', 'plans', 'team', 'tasks', 'payroll', 'crm', 'money',
    'extras', 'coach', 'decide', 'nlu', 'hub', 'start', 'plan', 'orders', 'projects'];
  var RENAME = {
    assistant: 'المساعد الذكي', purchasepro: 'المشتريات', 'items-pro': 'الأصناف', 'stock-pro': 'المخزون',
    suppliers: 'الموردين', shortages: 'نواقص السوق', customers: 'العملاء والموردين', pricing: 'التسعير والهوامش',
    loyalty: 'برنامج الولاء', 'payments-pro': 'التحصيل والمدفوعات', recurring: 'الفواتير المتكررة',
    'reports-center': 'مركز التقارير', 'tax-pro': 'الضرائب', 'payroll-pro': 'مسير الرواتب', cashbox: 'الخزنة',
    employees: 'الموظفين', teamtasks: 'مهام الفريق', 'branches-pro': 'الفروع', subscription: 'الاشتراك',
    'search-pro': 'البحث الشامل', 'owner-dash': 'لوحة المالك', cashier: 'كاشير سريع', dayclose: 'قفل اليوم',
    'notify-pro': 'التنبيهات', expenses: 'المصاريف', invoices: 'الفواتير', settings: 'الإعدادات',
    periods: 'قفل الفترات', backup: 'النسخة الاحتياطية', security: 'الأمان والصلاحيات', mydata: 'بياناتي',
    growth: 'خطط النمو', analytics: 'التحليلات'
  };
  /* المجموعات الموجودة في الشل ← البنود بالترتيب */
  var PLAN = [
    ['لوحة المالك', ['owner-dash']],
    ['الشغل اليومي', ['cashier', 'dayclose', 'invoices', 'expenses', 'payments-pro', 'recurring', 'notify-pro', 'reports-center']],
    ['البيع والعملاء', ['customers', 'loyalty', 'pricing', 'growth']],
    ['المخزون والمشتريات', ['items-pro', 'stock-pro', 'purchasepro', 'suppliers', 'shortages']],
    ['الفلوس', ['cashbox', 'payroll-pro', 'tax-pro']],
    ['القرار', ['assistant', 'analytics']],
    ['الناس', ['employees', 'teamtasks']],
    ['إعدادات المحل', ['settings', 'branches-pro', 'subscription', 'periods', 'backup', 'security', 'mydata']],
    ['أدوات', ['search-pro', 'cloud-sync']]
  ];

  var obs = null, busy = false;

  function items() { return Array.prototype.slice.call(document.querySelectorAll('.nav-item[data-go]')); }
  function byRoute(r) { return items().filter(function (i) { return i.getAttribute('data-go') === r; })[0] || null; }
  function groups() { return Array.prototype.slice.call(document.querySelectorAll('.side-group')); }
  function gtitle(g) {
    var s = Array.prototype.slice.call(g.children).filter(function (c) { return c.className && /side-gtitle|side-gh/.test(c.className); })[0];
    if (!s) s = g.querySelector('.side-gtitle, .side-gh');
    if (!s) { var sp = Array.prototype.slice.call(g.querySelectorAll('span')).filter(function (x) { return !x.closest('.nav-item'); })[0]; s = sp; }
    return s ? String(s.textContent || '').trim() : '';
  }
  function gbody(g) { return g.querySelector('.side-gbody') || g; }
  function labelNode(it) {
    var ns = Array.prototype.slice.call(it.querySelectorAll('*')).filter(function (e) { return e.children.length === 0 && e.textContent.trim(); });
    return ns[0] || null;
  }

  function tidy() {
    if (busy) return 'busy';
    var host = document.querySelector('.side-scroll');
    if (!host) return 'no-host';
    /* أمان: منلمسش القائمة غير لما تكون مرسومة بالكامل — إعادة الرسم بعد مزامنة
       أو تسجيل دخول بتبني البنود على مراحل، والتدخل في النص بيسيب القائمة فاضية. */
    if (items().length < 20 || groups().length < 5) return 'not-ready';
    busy = true;
    if (obs) obs.disconnect();
    try {
      HIDE.forEach(function (r) { items().forEach(function (it) { if (it.getAttribute('data-go') === r) it.style.display = 'none'; }); });
      Object.keys(RENAME).forEach(function (r) {
        var it = byRoute(r);
        if (!it) return;
        var n = labelNode(it);
        if (n) n.textContent = RENAME[r];
      });
      var map = {};
      groups().forEach(function (g) { var t = gtitle(g); if (t) map[t] = g; });
      PLAN.forEach(function (p) {
        var g = map[p[0]];
        if (!g) return;
        var body = gbody(g);
        p[1].forEach(function (r) {
          var it = byRoute(r);
          if (!it) return;
          it.style.display = '';
          body.appendChild(it);
        });
      });
      var mapped = {};
      PLAN.forEach(function (p) { p[1].forEach(function (r) { mapped[r] = 1; }); });
      items().forEach(function (it) { if (!mapped[it.getAttribute('data-go')]) it.style.display = 'none'; });
      var visible = 0;
      groups().forEach(function (g) {
        var vis = Array.prototype.filter.call(gbody(g).querySelectorAll('.nav-item'), function (it) { return it.style.display !== 'none'; });
        visible += vis.length;
        g.style.display = vis.length ? '' : 'none';
      });
      if (visible < 5) {
        /* حماية: ترتيب فشل — نرجّع القائمة الأصلية بدل ما تسيب المستخدم من غير بنود */
        items().forEach(function (it) { it.style.display = ''; });
        groups().forEach(function (g) { g.style.display = ''; });
        return 'reverted';
      }
    } finally { busy = false; attach(); }
    return 'ok';
  }
  function attach() {
    try { if (obs) obs.observe(document.querySelector('.side-scroll') || document.body, { childList: true, subtree: true }); } catch (e) {}
  }
  function boot() {
    tidy();
    try { obs = new MutationObserver(function () { setTimeout(tidy, 150); }); } catch (e) {}
    attach();
  }
  window.QNavTidy = { tidy: tidy, PLAN: PLAN, HIDE: HIDE };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 700); });
  else setTimeout(boot, 700);
})();
