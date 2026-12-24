/* QARAR 2 — نافذة حوار واحدة يعاد استخدامها في كل الشاشات (نماذج، تأكيدات، طباعة). */
(function () {
  var host = null;
  function ensure() {
    if (host && document.body.contains(host)) return host;
    host = document.createElement('div');
    host.className = 'qm-back';
    host.id = 'qmBack';
    host.style.display = 'none';
    document.body.appendChild(host);
    return host;
  }
  var current = null;
  function closeAll() {
    try { if (current) current.close(); } catch (e) {}
    current = null;
    try {
      var h2 = ensure();
      h2.style.display = 'none'; h2.innerHTML = '';
      document.body.style.overflow = '';
    } catch (e2) {}
  }
  function modal(o) {
    var h = ensure();
    h.style.display = 'grid';
    h.innerHTML = '<div class="qm-card" role="dialog" aria-modal="true">' +
      '<div class="qm-head"><div><div class="qm-title">' + (o.title || '') + '</div>' + (o.sub ? '<div class="qm-sub">' + o.sub + '</div>' : '') + '</div>' +
      '<button class="qm-x" id="qmX" aria-label="إغلاق">×</button></div>' +
      '<div class="qm-body">' + (o.body || '') + '</div>' +
      '<div class="qm-foot"><div class="qm-msg" id="qmMsg"></div>' +
      '<button class="btn" id="qmCancel">' + (o.cancelText || 'إلغاء') + '</button>' +
      '<button class="btn primary" id="qmOk">' + (o.okText || 'حفظ') + '</button></div></div>';
    var api = {
      el: h,
      close: function () { h.style.display = 'none'; h.innerHTML = ''; document.body.style.overflow = ''; if (current === api) current = null; },
      msg: function (t, isErr) {
        var m = h.querySelector('#qmMsg');
        if (!m) return;
        m.textContent = t || '';
        m.className = 'qm-msg' + (isErr ? ' err' : '');
      }
    };
    document.body.style.overflow = 'hidden';
    h.querySelector('#qmX').onclick = api.close;
    h.querySelector('#qmCancel').onclick = api.close;
    h.querySelector('#qmOk').onclick = function () {
      if (!o.onOk) return api.close();
      if (o.onOk(h, api) === false) return;
      api.close();
    };
    h.onclick = function (e) { if (e.target === h) api.close(); };
    current = api;
    if (o.onMount) o.onMount(h, api);
    return api;
  }
  function printEl(el) {
    if (!el) return;
    el.classList.add('print-target');
    document.body.classList.add('printing');
    window.print();
    setTimeout(function () { el.classList.remove('print-target'); document.body.classList.remove('printing'); }, 400);
  }
  /* ===== حقول التاريخ: عربي دايمًا، مفيش MM/DD/YYYY من المتصفح ===== */
  var AR_MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  function p2(n) { return (n < 10 ? '0' : '') + n; }
  function mkIso(y, m, d) {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (!(y > 1900 && y < 2200) || !(m >= 1 && m <= 12) || !(d >= 1 && d <= 31)) return null;
    var dt = new Date(y, m - 1, d);
    if (isNaN(dt.getTime()) || dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    return y + '-' + p2(m) + '-' + p2(d);
  }
  function parseArDate(text) {
    var t = String(text || '').replace(/\u200f|\u200e/g, '').trim();
    if (!t) return null;
    var m;
    if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/))) return mkIso(m[1], m[2], m[3]);
    if ((m = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})$/))) return mkIso(m[3], m[2], m[1]);
    if ((m = t.match(/^(\d{1,2})[\/\-](\d{1,2})$/))) return mkIso(new Date().getFullYear(), m[2], m[1]);
    var parts = t.split(/\s+/).filter(function (x) { return x; });
    if (parts.length >= 2) {
      var d = parseInt(parts[0], 10), mon = -1;
      for (var i = 0; i < AR_MONTHS.length; i++) {
        if (parts[1].indexOf(AR_MONTHS[i]) === 0 || AR_MONTHS[i].indexOf(parts[1]) === 0) { mon = i + 1; break; }
      }
      if (mon < 0) { var nm = parseInt(parts[1], 10); if (nm >= 1 && nm <= 12) mon = nm; }
      var y = parts[2] ? parseInt(parts[2], 10) : new Date().getFullYear();
      if (d && mon > 0 && y) return mkIso(y, mon, d);
    }
    return null;
  }
  function dateField(id, opts) {
    opts = opts || {};
    return '<div class="qdate-wrap">' +
      '<input class="input" id="' + id + '" autocomplete="off" placeholder="' + (opts.placeholder || '17 ديسمبر 2026') + '" value="' + (opts.value || '') + '">' +
      '<button type="button" class="qdate-btn" id="' + id + '_btn" tabindex="-1" aria-label="افتح التقويم" title="افتح التقويم" onclick="window.__qdateOpen(\'' + id + '\')">' +
        '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/></svg>' +
      '</button>' +
      '</div>' +
      '<div class="qdate-hint" id="' + id + '_hint">' + (opts.hint || 'اكتب التاريخ بالعربي — مثال: 17 ديسمبر 2026') + '</div>';
  }
  /* تقويم منبثق: بنعمل حقل التاريخ لحظة الضغط بره أي فورم، عشان مايعطلش حفظ أي نموذج */
  window.__qdateOpen = function (id) {
    try {
      var el = document.getElementById(id);
      if (!el) return;
      var iso = parseArDate(String(el.value || '').trim());
      var d0 = new Date();
      if (!iso) iso = d0.getFullYear() + '-' + ('0' + (d0.getMonth() + 1)).slice(-2) + '-' + ('0' + d0.getDate()).slice(-2);
      var btn = document.getElementById(id + '_btn');
      var r = btn ? btn.getBoundingClientRect() : { left: 40, bottom: 120 };
      /* حقول التاريخ المخفية كانت بتتراكم في الصفحة: كل فتحة بتسيب واحد وراها لو اتقفل التقويم
         من غير اختيار (أو الـblur ماجاش). بنشيل أي واحد قديم الأول، وبنحط شبكة أمان بالوقت. */
      try {
        [].forEach.call(document.querySelectorAll('input[data-qdate-nat]'), function (x) { try { x.remove(); } catch (e0) {} });
      } catch (eC) {}
      var nat = document.createElement('input');
      nat.type = 'date';
      nat.value = iso;
      nat.setAttribute('data-qdate-nat', '1');
      nat.setAttribute('aria-hidden', 'true');
      nat.style.cssText = 'position:fixed;left:' + Math.max(8, Math.round(r.left)) + 'px;top:' + Math.round(r.bottom + 6) + 'px;width:1px;height:1px;opacity:0;border:0;padding:0;z-index:9999';
      document.body.appendChild(nat);
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        try { nat.remove(); } catch (e) {}
      }
      nat.onchange = function () {
        if (!nat.value) { finish(); return; }
        var dt = new Date(nat.value + 'T12:00:00');
        el.value = (window.QAr && window.QAr.date) ? window.QAr.date(dt) : nat.value;
        try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
        try { el.dispatchEvent(new Event('change', { bubbles: true })); } catch (e) {}
        var hint = document.getElementById(id + '_hint');
        if (hint) { hint.textContent = 'هيتسجل: ' + el.value; hint.className = 'qdate-hint ok'; }
        finish();
      };
      nat.onblur = function () { setTimeout(finish, 400); };
      setTimeout(finish, 30000);
      try { if (nat.showPicker) nat.showPicker(); else nat.click(); } catch (e) { try { nat.click(); } catch (x) {} }
    } catch (e) {}
  };
  function bindDate(id) {
    var el = document.getElementById(id), hint = document.getElementById(id + '_hint');
    if (!el || el.__qdateBound) return;
    el.__qdateBound = true;
    function upd() {
      var v = String(el.value || '').trim();
      if (!hint) return;
      if (!v) { hint.textContent = 'اكتب التاريخ بالعربي — مثال: 17 ديسمبر 2026'; hint.className = 'qdate-hint'; return; }
      var iso = parseArDate(v);
      if (iso) { hint.textContent = 'هيتسجل: ' + (window.QAr ? window.QAr.date(iso) : iso); hint.className = 'qdate-hint ok'; }
      else { hint.textContent = 'مش فاهم التاريخ ده — اكتبه زي: 17 ديسمبر 2026'; hint.className = 'qdate-hint bad'; }
    }
    el.addEventListener('input', upd);
    upd();
  }
  function dateValue(id) { var el = document.getElementById(id); return el ? parseArDate(el.value) : null; }
  function toast(msg, ms) {
    try {
      var old = document.querySelector('.qToast'); if (old) old.remove();
      var d = document.createElement('div');
      d.className = 'qToast';
      d.setAttribute('role', 'status');
      d.textContent = String(msg == null ? '' : msg);
      document.body.appendChild(d);
      setTimeout(function () { d.remove(); }, ms || 2400);
    } catch (e) {}
  }

  /* ===== إكسل عند الطلب: المكتبة الثقيلة (930 كيلو) مش بتتحمل مع أول رسم ===== */
  var xlsxP = null;
  function needXLSX() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (xlsxP) return xlsxP;
    xlsxP = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = 'js__vendor__xlsx.full.min.js?v=56e27b47';
      s.async = true;
      s.onload = function () { if (window.XLSX) res(window.XLSX); else { xlsxP = null; rej(new Error('xlsx')); } };
      s.onerror = function () { xlsxP = null; rej(new Error('xlsx')); };
      document.head.appendChild(s);
    });
    return xlsxP;
  }
  window.QNeedXLSX = needXLSX;
  /* مفيش تحميل مسبق: إكسل (330 كيلو مضغوط) بتتحمل أول ما حد يطلب تصدير/استيراد فعليًا. */

  window.QUI = { modal: modal, needXLSX: needXLSX, toast: toast, closeAll: closeAll, print: printEl, parseArDate: parseArDate, dateField: dateField, bindDate: bindDate, dateValue: dateValue };
})();
