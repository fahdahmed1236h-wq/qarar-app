/* QARAR 2 — شبكة أمان للرسم (render-guard)
   لو أي شاشة رمت خطأ أو رجّعت فاضي، المستخدم ميشوفش صفحة بيضا:
   بيشوف رسالة عربي واضحة + زر يرجّعه للوحة المالك + زر إعادة محاولة.
   وبيتسجل آخر خطأ في localStorage عشان نقدر نشخصه بعدين. */
(function () {
  var LAST = 'qarar2.lasterr';
  var last = null, timer = null;

  function save(msg, where) {
    try { localStorage.setItem(LAST, JSON.stringify({ m: String(msg || '').slice(0, 400), w: String(where || ''), t: Date.now() })); } catch (e) {}
  }
  function read() {
    try { var d = JSON.parse(localStorage.getItem(LAST) || 'null'); return d && d.m ? d : null; } catch (e) { return null; }
  }
  function view() { return document.getElementById('view'); }
  function isEmpty(el) {
    if (!el) return false;
    var t = (el.innerText || '').replace(/\s+/g, '');
    if (t.length > 0) return false;
    return el.querySelectorAll('table,input,button,.panel,.card,.kpi').length === 0;
  }
  function fallback(reason) {
    var el = view();
    if (!el) return;
    el.innerHTML =
      '<div class="page-head"><div><h1>الشاشة مش راضية تفتح</h1>' +
      '<div class="desc">حصلت مشكلة وقت رسم الشاشة دي. بياناتك سليمة ومحفوظة — جرّب تفتحها تاني أو ارجع للوحة المالك.</div></div></div>' +
      '<div class="panel"><div style="padding:20px;text-align:center">' +
      '<div style="font-size:12.5px;color:var(--text-2);line-height:1.9;margin-bottom:14px">' +
      (reason ? 'تفاصيل تقنية: ' + String(reason).replace(/[<>&]/g, '') : 'الشاشة رجّعت محتوى فاضي.') +
      '</div>' +
      '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
      '<button class="btn primary" data-go="owner-dash">لوحة المالك</button>' +
      '<button class="btn ghost" id="qrGuardRetry">أعد المحاولة</button>' +
      '</div></div></div>';
    try {
      var b = document.getElementById('qrGuardRetry');
      if (b) b.onclick = function () { try { window.__qarar2.go(location.hash.replace('#', '') || 'owner-dash'); } catch (e) { location.reload(); } };
    } catch (e) {}
    try { window.scrollTo(0, 0); } catch (e) {}
  }
  function knownRoutes() {
    var out = {};
    try {
      Array.prototype.forEach.call(document.querySelectorAll('.nav-item[data-go]'), function (i) { out[i.getAttribute('data-go')] = 1; });
      if (window.QShell && window.QShell.screens) window.QShell.screens().forEach(function (r) { out[r] = 1; });
    } catch (e) {}
    return out;
  }
  function curRoute() {
    var h = String(location.hash || '').replace(/^#\/?/, '');
    if (h) return h;
    try { if (window.__qarar2 && window.__qarar2.route) return window.__qarar2.route; } catch (e) {}
    return '';
  }
  function check() {
    var el = view();
    if (!el) return;
    if (isEmpty(el)) {
      var r = curRoute(), kn = knownRoutes();
      if (r && !kn[r] && !window.__qrGuardRedirect) {
        /* المسار مش موجود في النسخة الحالية (بيانات جاية من جهاز تاني) — رجّعه للوحة المالك */
        window.__qrGuardRedirect = 1;
        try { window.__qarar2.go('owner-dash'); } catch (e) {}
        setTimeout(function () { window.__qrGuardRedirect = 0; check(); }, 900);
        return;
      }
    }
    if (document.getElementById('authScreen') && document.getElementById('authScreen').style.display !== 'none' && !document.getElementById('app')) return;
    if (isEmpty(el)) {
      var e = last || read();
      fallback(e ? e.m : '');
    }
  }
  function soon(ms) { clearTimeout(timer); timer = setTimeout(check, ms || 700); }

  window.addEventListener('error', function (ev) {
    last = { m: (ev && ev.message) || 'خطأ غير معروف', w: (ev && ev.filename) || '' };
    save(last.m, last.w);
    soon(500);
  }, true);
  window.addEventListener('unhandledrejection', function (ev) {
    var r = ev && ev.reason;
    last = { m: (r && (r.message || r)) || 'وعد فشل', w: 'promise' };
    save(last.m, last.w);
    soon(500);
  });
  document.addEventListener('click', function (e) {
    if (e.target && e.target.closest && e.target.closest('[data-go],.nav-item')) soon(900);
  }, true);
  window.addEventListener('hashchange', function () { soon(900); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { soon(1200); });
  else soon(1200);

  window.QRenderGuard = { check: check, last: read, fallback: fallback };
})();
