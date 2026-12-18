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
