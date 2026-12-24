/* QARAR — بانر المحل الوهمي على كل الشاشات + قفل اعتماد/تصدير البيانات الوهمية.
   بيشتغل بس لما QTestData.active() أو الداتاسِت demo:true. الهوية: كريمي/خوخي/
   كحلي/كورال هادي — باين من غير برتقالي صارخ. مفيش تعديل على البيانات. */
(function () {
  'use strict';
  var DISABLE_IDS = ['bmApprove', 'bmPlanCsv', 'bmAlertsCsv', 'bmWhats',
    'qVerdictApprove', 'btnExport', 'btnExportXlsx'];
  function fakeActive() {
    try { if (window.QTestData && window.QTestData.active) return !!window.QTestData.active(); } catch (e) {}
    try {
      var made = window.QStore && window.QStore.kv ? window.QStore.kv('quickstart.demo') : null;
      if (made && Array.isArray(made.items) && made.items.length) return true;
    } catch (e) {}
    try {
      var d = window.QD && window.QD.load ? window.QD.load() : null;
      if (!d) return false;
      if (d.demo === true) return true;
      /* حالة قديمة: أصناف موسومة بلا علم داتاست */
      return (d.items || []).some(function (x) { return x && x.demo === true; });
    } catch (e) { return false; }
  }
  function apply() {
    var view = document.getElementById('view');
    if (!view) return;
    var active = fakeActive();
    var existing = view.querySelector('.q-fake-global');
    if (!active) {
      if (existing) existing.remove();
      /* إعادة تفعيل ما عطّلناه إحنا بس ومسح سبب القفل */
      DISABLE_IDS.forEach(function (id) {
        var b = document.getElementById(id);
        if (b && b.dataset && b.dataset.qFakeDisabled) {
          b.disabled = false;
          b.title = '';
          delete b.dataset.qFakeDisabled;
        }
      });
      return;
    }
    /* شاشة العقل فيها بانرها الكامل بزر المسح — ما نكررش فوقها */
    if (!view.querySelector('.q-fake-banner') && !existing) {
      var banner = document.createElement('div');
      banner.className = 'q-fake-banner q-fake-global q-fake-slim';
      banner.setAttribute('role', 'alert');
      banner.innerHTML = '<p><b>بيانات تجريبية</b> — مش أرقام محلك، والاعتماد والتصدير مقفولين عليها.</p>' +
        '<button type="button" class="q-fake-clear" data-go="settings">امسح من الإعدادات</button>';
      view.insertBefore(banner, view.firstChild);
    }
    DISABLE_IDS.forEach(function (id) {
      var b = document.getElementById(id);
      if (b && !b.disabled) {
        b.disabled = true;
        if (b.dataset) b.dataset.qFakeDisabled = '1';
        b.title = 'بيانات وهمية — الاعتماد والتصدير مقفولين لحد ما تمسح التجريبي وتدخل أرقامك';
      }
    });
  }
  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    setTimeout(function () { scheduled = false; apply(); }, 30);
  }
  function start() {
    apply();
    var view = document.getElementById('view');
    if (view && window.MutationObserver) {
      new MutationObserver(schedule).observe(view, { childList: true, subtree: true });
    }
    document.addEventListener('click', schedule, true);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
  window.QFakeBanner = { apply: apply, active: fakeActive };
})();
