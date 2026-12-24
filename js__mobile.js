/* QARAR — كروت على الموبايل + مقاسات لمس مريحة */
(function () {
  'use strict';
  var MAX = 760;

  function labelTable(t) {
    var heads = [].slice.call(t.querySelectorAll('thead th')).map(function (th) {
      return (th.innerText || '').trim().replace(/\s+/g, ' ');
    });
    if (!heads.length) return false;
    [].slice.call(t.querySelectorAll('tbody tr')).forEach(function (tr) {
      if (tr.cells.length === 1 && tr.cells[0].hasAttribute('colspan')) tr.classList.add('qEmptyRow');
      [].slice.call(tr.children).forEach(function (td, i) {
        if (td.tagName !== 'TD') return;
        if (td.hasAttribute('colspan')) return;
        if (!td.hasAttribute('data-l') && heads[i]) td.setAttribute('data-l', heads[i]);
      });
    });
    return true;
  }

  function run() {
    var narrow = (window.innerWidth || 0) <= MAX;
    var tables = [].slice.call(document.querySelectorAll('#view table'));
    tables.forEach(function (t) {
      if (t.closest('.qm-body') || t.closest('.qmodal')) return;   // جداول المودال تفضل جدول
      if (narrow) {
        if (!t.classList.contains('qcards') && labelTable(t)) t.classList.add('qcards');
      } else if (t.classList.contains('qcards')) {
        t.classList.remove('qcards');
      }
    });
  }

  var t0 = null;
  window.addEventListener('resize', function () {
    clearTimeout(t0);
    t0 = setTimeout(run, 180);
  });

  window.QMobile = { run: run };
})();

/* ===== تنقل سفلي للموبايل + خصوصية/شروط/دعم ===== */
(function () {
  'use strict';
  function legalPage(title, intro, sections) {
    return '<div class="page-head"><div><h1>' + title + '</h1><div class="desc">' + intro + '</div></div></div>' +
      '<div class="panel" style="padding:18px;line-height:2;font-size:14px">' + sections + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">' +
      '<button class="btn" data-go="privacy">الخصوصية</button><button class="btn" data-go="terms">الشروط</button>' +
      '<button class="btn" data-go="support">الدعم</button><button class="btn primary" data-go="backup">النسخة الاحتياطية</button></div>';
  }
  function registerLegal() {
    if (!window.QShell || !window.QShell.registerScreen) return false;
    window.QShell.registerScreen('privacy', { label: 'الخصوصية', group: 'إعدادات المحل', icon: 'settings', render: function () {
      return legalPage('الخصوصية', 'بيانات محلك بتتخزن على الجهاز ده في النسخة الحالية.',
        '<h2>البيانات فين؟</h2><p>الأصناف والفواتير والعملاء والخزنة محفوظة محليًا في متصفح الجهاز. مسح بيانات المتصفح أو تغيير الجهاز من غير نسخة احتياطية ممكن يضيّعها.</p>' +
        '<h2>إيه اللي بيخرج من الجهاز؟</h2><p>بيانات المحل بتفضل على جهازك طول ما المزامنة مش مفعّلة. لو فعّلت المزامنة الاختيارية من الإعدادات، بيانات المحل بتتزامن لخادم المزامنة عشان توصل لأجهزتك التانية. ولو فعّلت اشتراك أو بعت إيصال دعم، اللي بيتبعت هو بيانات التفعيل أو الرسالة اللي اخترت تبعتها بس.</p>' +
        '<h2>مسؤوليتك</h2><p>خد نسخة احتياطية مشفرة بانتظام واحفظ كلمة سرها في مكان أمين. من غير كلمة السر مش هنقدر نفتح النسخة.</p>');
    }});
    window.QShell.registerScreen('terms', { label: 'الشروط', group: 'إعدادات المحل', icon: 'settings', render: function () {
      return legalPage('شروط الاستخدام', 'استخدم قرار كأداة تنظيم وقرار، وراجع الأرقام المهمة قبل الاعتماد عليها.',
        '<h2>طبيعة الخدمة</h2><p>قرار بيساعدك تسجل البيع والمخزون والفلوس وتطلع اقتراحات من بياناتك. الاقتراح مش ضمان ربح، وقرار الشراء والتسعير والائتمان مسؤوليتك.</p>' +
        '<h2>الاشتراك والدفع</h2><p>الدفع الحالي يدوي خارج التطبيق، ومفيش بوابة دفع أو تجديد تلقائي جوه التطبيق. راجع الباقة والمبلغ قبل التحويل، واحتفظ بالإيصال لحد ما التفعيل يوصلك.</p>' +
        '<h2>البيانات والنسخ</h2><p>البيانات محلية حاليًا، فالنسخة الاحتياطية المنتظمة جزء أساسي من الاستخدام الآمن. لا تشارك كلمة سر النسخة أو مفتاح التفعيل مع حد مش موثوق.</p>');
    }});
    window.QShell.registerScreen('support', { label: 'الدعم', group: 'إعدادات المحل', icon: 'chat', render: function () {
      return legalPage('الدعم', 'قبل ما تبعت، جهّز وصف المشكلة وخطوات تكرارها من غير كلمات سر.',
        '<h2>لو رقم مش مظبوط</h2><p>افتح النسخة الاحتياطية وخد نسخة الأول، وبعدين ابعت اسم الشاشة، الرقم اللي شايفه، والرقم اللي متوقعه، وآخر عملية عملتها.</p>' +
        '<h2>لو الدفع أو التفعيل</h2><p>استخدم زرار واتساب في شاشة الاشتراك وابعت صورة الإيصال واسم المحل والباقة. متبعتش كلمة سر حسابك أو كلمة سر النسخة الاحتياطية أبدًا.</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="btn primary" data-go="subscription">الاشتراك والدفع</button><button class="btn" data-go="backup">اعمل نسخة احتياطية</button></div>');
    }});
    return true;
  }
  var tries = 0;
  (function waitLegal() { if (!registerLegal() && ++tries < 40) setTimeout(waitLegal, 250); })();

  function bottomNav() {
    if (document.getElementById('qBottomNav')) return;
    var nav = document.createElement('nav');
    nav.id = 'qBottomNav'; nav.setAttribute('aria-label', 'التنقل الرئيسي');
    nav.innerHTML = [
      ['hub', 'الرئيسية', '⌂'], ['cashier', 'الكاشير', '▣'], ['stock', 'المخزون', '▦'],
      ['money', 'الفلوس', '◉'], ['__more', 'المزيد', '☰']
    ].map(function (x) {
      return '<button type="button" data-qnav="' + x[0] + '" aria-label="' + x[1] + '"><span aria-hidden="true">' + x[2] + '</span><b>' + x[1] + '</b></button>';
    }).join('');
    document.body.appendChild(nav);
    nav.addEventListener('click', function (ev) {
      var b = ev.target.closest && ev.target.closest('[data-qnav]'); if (!b) return;
      var route = b.getAttribute('data-qnav');
      if (route === '__more') {
        var menu = document.getElementById('btnMenu') || document.getElementById('mobMenu');
        if (menu) menu.click(); else if (window.__sideOpen) window.__sideOpen();
        return;
      }
      if (window.QShell && window.QShell.go) window.QShell.go(route);
      setTimeout(sync, 60);
    });
    /* التظليل بيتبع الشاشة الحالية مهما اتفتحت منين (شريط سفلي، قائمة، زر جوه شاشة) */
    var MAP = { hub: 'hub', start: 'hub', cashier: 'cashier', stock: 'stock', items: 'stock',
      'items-pro': 'stock', money: 'money', cashbox: 'money', dayclose: 'money' };
    function sync() {
      var act = document.querySelector('.nav-item.active[data-go]');
      var route = act ? act.getAttribute('data-go') : '';
      /* شاشات مش في القائمة الجانبية (زي العقل الذكي) بتسيب تظليل قديم — العنوان بيحسم */
      var crumb = (document.getElementById('crumb') || {}).textContent || '';
      if (/العقل الذكي/.test(crumb)) route = 'brain';
      else if (/كاشير/.test(crumb)) route = 'cashier';
      else if (/نظرة عامة/.test(crumb)) route = 'hub';
      var target = MAP[route] || (route ? '__more' : 'hub');
      nav.querySelectorAll('button').forEach(function (x) {
        var on = x.getAttribute('data-qnav') === target;
        x.classList.toggle('on', on);
        if (on) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current');
      });
    }
    sync();
    setInterval(sync, 400);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bottomNav);
  else bottomNav();
})();

/* ===== موجة مكوك 1: اللغة والنشاط على الموبايل يتنقلوا للقائمة الجانبية =====
   الهيدر عند ≤760 بيوري القائمة والفرع بس من غير قص؛ عناصر اللغة
   (#qLangWrap) والنشاط (#spCoverageBadge) بتتنقل لآخر القائمة الجانبية
   فتفضل شغالة، وترجع للهيدر على الشاشات الأوسع. */
(function () {
  'use strict';
  var IDS = ['qLangWrap', 'spCoverageBadge'];
  function sideTools() {
    var side = document.getElementById('sidebar');
    if (!side) return null;
    var host = document.getElementById('qSideTools');
    if (!host) {
      host = document.createElement('div');
      host.id = 'qSideTools'; host.className = 'q-side-tools';
      host.setAttribute('aria-label', 'اللغة ونشاط المحل');
      var foot = side.querySelector('.side-foot');
      if (foot) side.insertBefore(host, foot); else side.appendChild(host);
    }
    return host;
  }
  function place() {
    var narrow = (window.innerWidth || 0) <= 760;
    var top = document.querySelector('.topbar');
    var anchor = document.getElementById('demoChip');
    IDS.forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      if (narrow) {
        var host = sideTools();
        if (host && el.parentNode !== host) host.appendChild(el);
      } else if (top && el.parentNode !== top) {
        if (anchor && anchor.parentNode === top) top.insertBefore(el, anchor);
        else top.appendChild(el);
      }
    });
  }
  var pending = null;
  function schedule() { clearTimeout(pending); pending = setTimeout(place, 60); }
  window.addEventListener('resize', schedule);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', schedule);
  else schedule();
  if (window.MutationObserver) {
    new MutationObserver(function () {
      var narrow = (window.innerWidth || 0) <= 760;
      var misplaced = IDS.some(function (id) {
        var el = document.getElementById(id);
        if (!el) return false;
        var inTop = !!(el.closest && el.closest('.topbar'));
        return narrow ? inTop : !inTop && !!document.querySelector('.topbar');
      });
      if (misplaced) schedule();
    }).observe(document.body, { childList: true, subtree: true });
  }
})();
