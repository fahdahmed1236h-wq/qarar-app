/* QARAR 2 — مبدّل الثيمات الثلاثة. بيحفظ الاختيار على الجهاز وبيطبّقه قبل أول رسم. */
(function () {
  var KEY = 'qarar2.theme';
  var KEY2 = 'qarar2.theme2'; /* مفتاح جديد: أول تحميل بعد نظام الألوان بينقل الجميع للنسخة الاحترافية مرة واحدة */
  var NAMES = { b: 'احترافي نهاري', navy: 'كحلي القيادة', emerald: 'زمردي ليلي', sand: 'رمل نهاري' };
  var ORDER = ['b', 'navy', 'emerald', 'sand'];

  var DEFAULT = 'b'; /* الافتراضي: النسخة الاحترافية النهارية — ألوان لكل قسم */
  function get() {
    var t = DEFAULT;
    try {
      var saved = localStorage.getItem(KEY2);
      if (!saved) { localStorage.setItem(KEY2, DEFAULT); saved = DEFAULT; }
      t = saved;
    } catch (e) {}
    return ORDER.indexOf(t) > -1 ? t : DEFAULT;
  }
  function apply(t) {
    if (ORDER.indexOf(t) < 0) t = DEFAULT;
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(KEY, t); localStorage.setItem(KEY2, t); } catch (e) {}
    var btns = document.querySelectorAll('[data-theme-btn]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-theme-btn') === t ? '1' : '0';
      btns[i].setAttribute('data-on', on);
      btns[i].setAttribute('aria-pressed', on === '1' ? 'true' : 'false');
      btns[i].title = NAMES[btns[i].getAttribute('data-theme-btn')] || '';
    }
    var lbl = document.getElementById('themeLabel');
    if (lbl) lbl.textContent = NAMES[t] || '';
  }
  /* في الهيدر: زرار واحد بس — وضع نهاري سريع (رمل) وفاصلع زمردي */
  function markup() {
    var day = get() === 'sand';
    return '<button class="daybtn" id="themeDay" title="' + (day ? 'رجّع الوضع الليلي' : 'وضع نهاري') + '" aria-label="وضع نهاري">' +
      '<b>' + (day ? 'ليلي' : 'نهاري') + '</b></button>';
  }
  /* في الإعدادات: التلاتة كاملين */
  function picker() {
    var cur = get();
    return '<div class="theme-picker">' + ORDER.map(function (t, i) {
      return '<button class="tcard' + (cur === t ? ' on' : '') + '" data-theme-btn="' + t + '">' +
        '<i class="sw t' + (t === 'b' ? '0' : (ORDER.indexOf(t))) + '"></i><b>' + NAMES[t] + '</b>' +
        '<span>' + (t === 'b' ? 'الافتراضي — ألوان لكل قسم' : t === 'sand' ? 'وضع نهاري كلاسيكي' : 'وضع ليلي') + '</span></button>';
    }).join('') + '</div>';
  }
  function bind() {
    var host = document.getElementById('themeSwitch');
    if (!host) return;
    if (!host.getAttribute('data-ready')) {
      host.innerHTML = markup();
      host.setAttribute('data-ready', '1');
    }
    var day = document.getElementById('themeDay');
    if (day) day.onclick = function () { apply(get() === 'sand' ? 'b' : 'sand'); bind(); };
    apply(get());
  }
  function init() {
    apply(get());
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind);
    else bind();
  }
  window.QTheme = { get: get, apply: apply, bind: bind, names: NAMES, order: ORDER, markup: markup, picker: picker };
  init();
})();
