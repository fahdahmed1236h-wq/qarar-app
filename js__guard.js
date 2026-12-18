/* QARAR 2 — حارس البيانات: فشل الحفظ بصوت عالي · بيانات تالفة · مراقبة المساحة
   القاعدة: مفيش فشل صامت. أي كتابة تفشل بتظهر للمستخدم، ومفيش كتابة فوق بيانات تالفة. */
(function () {
  var failBanner = null;      /* رسالة فشل الحفظ الحالية */
  var spacePct = null, spaceWarned = 0;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function bar(opts) {
    var id = 'qgBar';
    var old = document.getElementById(id);
    if (old) old.remove();
    var d = document.createElement('div');
    d.id = id;
    d.style.cssText = 'position:fixed;left:0;right:0;margin:0 auto;width:fit-content;bottom:18px;max-width:min(680px,94vw);z-index:99996;' +
      'background:' + opts.bg + ';color:#fff;border-radius:14px;padding:12px 16px;box-shadow:0 14px 40px rgba(15,23,42,.3);' +
      'display:flex;gap:12px;align-items:center;flex-wrap:wrap;font-size:13.5px;line-height:1.75 !important;' +
      "font-family:'Cairo',system-ui,sans-serif !important";
    var t = document.createElement('div');
    t.style.cssText = 'flex:1;min-width:200px;line-height:1.75 !important;font-size:13.5px !important';
    var lines = opts.lines || [opts.html || ''];
    lines.forEach(function (ln) {
      if (!ln) return;
      var row = document.createElement('div');
      row.style.cssText = 'display:block !important;font-size:13.5px !important;line-height:1.85 !important;' +
        "margin:0 0 3px 0 !important;font-weight:400 !important;font-family:'Cairo',system-ui,sans-serif !important";
      row.innerHTML = ln;
      Array.prototype.forEach.call(row.querySelectorAll('b,strong,span,em'), function (n) {
        n.style.setProperty('line-height', '1.85', 'important');
        n.style.setProperty('font-size', '13.5px', 'important');
        n.style.setProperty('font-weight', '700', 'important');
      });
      t.appendChild(row);
    });
    d.appendChild(t);
    (opts.actions || []).forEach(function (a) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = a.t;
      b.style.cssText = 'border:0;border-radius:10px;padding:9px 14px;font-weight:800;font-size:13px;cursor:pointer;' +
        (a.primary ? 'background:#fff;color:#B91C1C;' : 'background:rgba(255,255,255,.18);color:#fff;');
      b.onclick = a.fn;
      d.appendChild(b);
    });
    if (opts.close) {
      var x = document.createElement('button');
      x.type = 'button'; x.textContent = '×';
      x.style.cssText = 'border:0;background:transparent;color:#fff;font-size:20px;line-height:1;cursor:pointer;padding:0 2px';
      x.onclick = function () { d.remove(); };
      d.appendChild(x);
    }
    document.body.appendChild(d);
    return d;
  }

  /* ===== فشل الحفظ ===== */
  function openBackup() {
    try { if (window.QExtras && window.QExtras.tab) window.QExtras.tab('backup'); } catch (e) {}
    try { window.QShell.go('extras'); } catch (e2) {}
  }

  function chip(id, txt, bg) {
    var c = document.getElementById(id);
    if (!c) return null;
    c.textContent = txt;
    c.style.display = '';
    c.style.background = bg;
    return c;
  }

  function saveFailed(info) {
    failBanner = info || { error: 'الكتابة على الجهاز فشلت' };
    var c = chip('saveChip', 'الحفظ فاشل', '#B91C1C');
    if (c && !c.__bound) {
      c.__bound = 1;
      c.onclick = openBackup;
    }
    if (window.__saveModalOpen) return;
    var body = '<div style="font-size:14px;line-height:2">' +
      '<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:10px;padding:12px;color:#7F1D1D;margin-bottom:12px">' +
      '<b>العملية مش مسجلة.</b><br>السبب: ' + esc(failBanner.error) + '.</div>' +
      '<div>البيانات اللي على الشاشة لسه موجودة، بس مش محفوظة على الجهاز — لو قفلت الصفحة هتضيع.</div>' +
      '<div style="margin-top:8px">اعمل نسخة احتياطية على طول، وبعدها فضّي مساحة على الجهاز وكمّل شغل.</div></div>';
    if (window.QUI && window.QUI.modal) {
      window.__saveModalOpen = true;
      window.QUI.modal({
        title: 'الحفظ فشل', body: body, okText: 'النسخة الاحتياطية', cancelText: 'فهمت',
        onOk: function () { window.__saveModalOpen = false; openBackup(); },
        onCancel: function () { window.__saveModalOpen = false; }
      });
    }
  }

  function saveOk() {
    if (!failBanner) return;
    failBanner = null;
    var c = document.getElementById('saveChip');
    if (c) c.style.display = 'none';
  }

  /* ===== البيانات التالفة ===== */
  function corruptPanel() {
    var info = window.__dataCorrupt || {};
    return '<div class="page-head"><div><h1>البيانات على الجهاز مش سليمة</h1>' +
      '<div class="desc">وقفنا كل حاجة عشان محصلش أي كتابة فوق بياناتك.</div></div></div>' +
      '<div class="panel" style="padding:20px">' +
      '<div style="background:#FEF2F2;border:1px solid #FECACA;border-radius:12px;padding:14px;font-size:13.5px;line-height:1.95;color:#7F1D1D">' +
      '<b>مفيش أي حاجة اتمسحت ومفيش أي حاجة اتكتبت فوقها.</b><br>' +
      'البرنامج لقى بيانات محفوظة على الجهاز بس مش قادر يقراها صح (النوع: ' + esc(info.kind || 'غير معروف') + '). ' +
      'عشان كده وقف بدل ما يبني بيانات جديدة ويكتب فوق اللي عندك.</div>' +
      '<div style="margin-top:14px;font-size:13.5px;line-height:1.9">إيه اللي تعمله دلوقتي، بالترتيب:</div>' +
      '<ol style="font-size:13.5px;line-height:2;padding-right:22px;margin:6px 0 0">' +
      '<li>نزّل نسخة من البيانات الخام اللي على الجهاز (ملف) عشان تبقى معاك.</li>' +
      '<li>استرجع آخر نسخة احتياطية من شاشة «النسخة الاحتياطية».</li>' +
      '<li>لو مفيش نسخة، ابدأ من جديد — بس بعد ما تنزّل الملف الأول.</li></ol>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">' +
      '<button class="btn" id="qgRaw">نزّل البيانات الخام</button>' +
      '<button class="btn primary" id="qgGoBk">افتح النسخة الاحتياطية</button>' +
      '<button class="btn" id="qgFresh" style="color:#B91C1C">ابدأ من جديد</button>' +
      '</div></div>';
  }

  function showCorrupt() {
    var v = document.getElementById('view');
    if (!v || v.getAttribute('data-corrupt') === '1') return;
    v.setAttribute('data-corrupt', '1');
    v.innerHTML = corruptPanel();
    try {
      var keep = [].slice.call(v.children);
      var n = 0;
      var iv = setInterval(function () {
        n++;
        [].slice.call(v.children).forEach(function (k) { if (keep.indexOf(k) < 0) k.remove(); });
        if (n > 40 || !document.body.contains(v)) clearInterval(iv);
      }, 250);
    } catch (e0) {}
    var raw = document.getElementById('qgRaw');
    if (raw) raw.onclick = function () {
      try {
        var txt = '';
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.indexOf('qarar2') === 0) txt += '=== ' + k + ' ===\n' + (localStorage.getItem(k) || '') + '\n\n';
        }
        var b = new Blob([txt], { type: 'text/plain;charset=utf-8' });
        var a = document.createElement('a');
        a.href = URL.createObjectURL(b);
        a.download = 'qarar-raw-' + Date.now() + '.txt';
        document.body.appendChild(a); a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1200);
      } catch (e) {}
    };
    var bk = document.getElementById('qgGoBk');
    if (bk) bk.onclick = function () { try { window.QShell.go('backup'); } catch (e) {} };
    var fr = document.getElementById('qgFresh');
    if (fr) fr.onclick = function () {
      var go = function () { try { window.QD.reset(); window.__dataCorrupt = null; location.reload(); } catch (e) {} };
      if (window.QUI && window.QUI.modal) {
        window.QUI.modal({ title: 'ابدأ من جديد', body: '<div style="font-size:13.5px;line-height:1.9">هيتم مسح البيانات التالفة وبناء بيانات جديدة. متعملش كده قبل ما تنزّل الملف الخام.</div>', okText: 'امسح وابدأ', cancelText: 'إلغاء', onOk: go });
      } else if (window.confirm('مسح البيانات التالفة والبدء من جديد؟')) go();
    };
  }

  /* ===== مراقبة المساحة ===== */
  function checkSpace() {
    if (!navigator.storage || !navigator.storage.estimate) return Promise.resolve(null);
    return navigator.storage.estimate().then(function (e) {
      if (!e || !e.quota) return null;
      var pct = Math.round((e.usage / e.quota) * 1000) / 10;
      spacePct = pct;
      window.__spacePct = pct;
      if (pct >= 80) {
        var c = chip('spaceChip', 'المساحة ' + pct + '%', pct >= 95 ? '#B91C1C' : '#B45309');
        if (c && !c.__bound) {
          c.__bound = 1;
          c.onclick = openBackup;
        }
      } else {
        var c2 = document.getElementById('spaceChip');
        if (c2) c2.style.display = 'none';
      }
      if (pct >= 95 && spaceWarned < 2) {
        spaceWarned = 2;
        if (window.QUI && window.QUI.modal) {
          window.QUI.modal({
            title: 'مساحة الجهاز خلصت (' + pct + '%)',
            body: '<div style="font-size:14px;line-height:2">الحفظ الجديد هيفشل. نزّل نسخة احتياطية دلوقتي، وبعدها امسح الملفات والصور اللي مش محتاجها.</div>',
            okText: 'النسخة الاحتياطية', cancelText: 'بعدين',
            onOk: openBackup
          });
        }
      } else if (pct >= 80 && spaceWarned < 1) {
        spaceWarned = 1;
      }
      return pct;
    }).catch(function () { return null; });
  }

  function afterRender() {
    try { if (window.QMobile) window.QMobile.run(); } catch (eM) {}
    try { if (window.QUI2) window.QUI2.run(); } catch (eU) {}
    if (window.__dataCorrupt) { showCorrupt(); return; }
    if (failBanner) saveFailed(failBanner);
  }

  window.QDataGuard = {
    saveFailed: saveFailed, saveOk: saveOk, afterRender: afterRender,
    corrupt: function () { return !!window.__dataCorrupt; },
    showCorrupt: showCorrupt, checkSpace: checkSpace,
    spacePct: function () { return spacePct; }
  };

  function boot() {
    setTimeout(function () {
      afterRender();
      checkSpace();
      setInterval(checkSpace, 5 * 60 * 1000);
    }, 900);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
