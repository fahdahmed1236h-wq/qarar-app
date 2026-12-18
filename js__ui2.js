/* QARAR — بحث في القوائم + قائمة «المزيد» لصفوف الجداول */
(function () {
  'use strict';

  function norm(s) {
    return String(s == null ? '' : s)
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[0-9]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  /* ---------- 1) بحث في القوائم الطويلة ---------- */
  function addSearch() {
    var v = document.getElementById('view');
    if (!v || v.querySelector('.qSearchBar')) return;
    var tbl = v.querySelector('table');
    if (!tbl) return;
    var rows = [].slice.call(tbl.querySelectorAll('tbody tr'));
    if (rows.length < 4) return;                       // القوائم القصيرة مش محتاجة بحث

    var wrap = tbl.closest('.tbl-wrap') || tbl;
    var bar = document.createElement('div');
    bar.className = 'qSearchBar';
    bar.innerHTML = '<input class="input qSearchIn" type="search" placeholder="دوّر بالاسم أو الكود" aria-label="بحث في القائمة">' +
                    '<span class="qSearchCount"></span>';
    wrap.parentNode.insertBefore(bar, wrap);

    var inp = bar.querySelector('input');
    var cnt = bar.querySelector('.qSearchCount');
    var empty = document.createElement('div');
    empty.className = 'qSearchEmpty';
    empty.textContent = 'مفيش نتايج مطابقة.';
    empty.style.display = 'none';
    wrap.parentNode.insertBefore(empty, wrap.nextSibling);

    function upd() {
      var q = norm(inp.value);
      var n = 0;
      rows.forEach(function (r) {
        var hit = !q || norm(r.textContent).indexOf(q) >= 0;
        r.style.display = hit ? '' : 'none';
        if (hit) n++;
      });
      cnt.textContent = n + ' من ' + rows.length;
      empty.style.display = n ? 'none' : '';
    }
    inp.addEventListener('input', upd);
    upd();
  }

  /* ---------- 2) أزرار الصف: زر أساسي واحد + «المزيد» ---------- */
  function collapseRowActions() {
    var v = document.getElementById('view');
    if (!v) return;
    [].slice.call(v.querySelectorAll('tbody tr')).forEach(function (tr) {
      if (tr.getAttribute('data-qmore') === '1') return;
      var btns = [].slice.call(tr.querySelectorAll('td .btn, td button'));
      if (btns.length < 2) return;
      // الأساسي = الأول اللي مش ghost/خطر؛ الباقي جوّه المزيد
      var primary = null, rest = [];
      btns.forEach(function (b) {
        var ghost = b.classList.contains('ghost') || b.classList.contains('danger') || b.classList.contains('del');
        if (!primary && !ghost) primary = b; else rest.push(b);
      });
      if (!primary) { primary = btns[0]; rest = btns.slice(1); }
      if (!rest.length) { tr.setAttribute('data-qmore', '1'); return; }

      var host = rest[0].parentNode;
      var box = document.createElement('span');
      box.className = 'qMore';
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'btn sm ghost qMoreBtn';
      toggle.setAttribute('aria-label', 'المزيد');
      toggle.textContent = '⋯';
      var menu = document.createElement('span');
      menu.className = 'qMoreMenu';
      rest.forEach(function (b) { b.classList.remove('sm'); menu.appendChild(b); });
      box.appendChild(toggle);
      box.appendChild(menu);
      host.appendChild(box);
      toggle.addEventListener('click', function (e) {
        e.stopPropagation();
        var open = box.classList.contains('on');
        [].slice.call(document.querySelectorAll('.qMore.on')).forEach(function (o) { o.classList.remove('on'); });
        if (open) return;
        box.classList.add('on');
        var r = toggle.getBoundingClientRect();
        var w = Math.max(140, menu.offsetWidth || 0);
        var h = menu.offsetHeight || 60;
        var left = r.right - w;
        if (left < 8) left = 8;
        if (left + w > window.innerWidth - 8) left = window.innerWidth - w - 8;
        var top = r.bottom + 6;
        if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
        menu.style.position = 'fixed';
        menu.style.minWidth = w + 'px';
        menu.style.left = left + 'px';
        menu.style.top = top + 'px';
      });
      tr.setAttribute('data-qmore', '1');
    });
  }

  var closed = false;
  document.addEventListener('click', function () {
    if (closed) return;
    [].slice.call(document.querySelectorAll('.qMore.on')).forEach(function (o) { o.classList.remove('on'); });
  });

  /* ---------- 3) صفوف التنبيهات: الإجراء جنب النص ---------- */
  function tidyAlerts() {
    var v = document.getElementById('view');
    if (!v) return;
    [].slice.call(v.querySelectorAll('[data-go]')).forEach(function (row) {
      if (row.getAttribute('data-qa') === '1') return;
      var kids = [].slice.call(row.children);
      if (kids.length < 3) return;
      var act = null;
      kids.forEach(function (k) {
        if (!act && k.children.length === 0 && /افتح/.test(k.textContent)) act = k;
      });
      if (!act) return;
      var box = kids[1];
      row.setAttribute('data-qa', '1');
      row.classList.add('qAlertRow');
      if (box) { box.style.flex = '0 1 auto'; box.style.minWidth = '0'; }
      act.classList.add('qAlertAct');
    });
  }

  function run() {
    try { tidyAlerts(); } catch (eA) {}
    try { collapseRowActions(); } catch (e) {}
    try { addSearch(); } catch (e2) {}
  }

  window.QUI2 = { run: run, norm: norm };
})();
