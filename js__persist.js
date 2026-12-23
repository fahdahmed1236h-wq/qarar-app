/* QARAR 2 — الاستمرارية: البيانات بتتحفظ في مكانها على طول، مش عند الخروج.
   ١) أي تعديل (صنف، فاتورة، عميل، خزنة، مصروف) بيتكتب على طول، ونسخة الحساب على الجهاز بتتحدّث معاه.
   ٢) حفظ دوري كل ٣٠ ثانية لو فيه تغيير لسه مااتحفظش.
   ٣) حفظ أخير قبل قفل الصفحة (beforeunload) ولما الصفحة تروح في الخلفية (visibilitychange).
   ٤) استرجاع الجلسة لو مفتاحها راح والبيانات موجودة (شغّال في js__account.js قبل أي موديول).
   كل ده بيشتغل على التخزين المحلي مباشرة — مفيش حاجة مستنية «خروج نظيف». */
(function () {
  var NS = 'qarar2.';
  var SESSION = 'qarar2.session';
  var LOGOUT = 'qarar2.acct.loggedout';
  var DEVICE = ['qarar2.session', 'qarar2.idsession', 'qarar2.theme', 'qarar2.theme2', 'qarar2.nav.closed', 'qarar2.acct.loggedout'];
  var dirty = false, dirtyAt = 0, lastFlushAt = 0, pending = null, flushes = 0, failures = 0;

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function session() { try { var s = JSON.parse(get(SESSION) || 'null'); return s && s.email ? s : null; } catch (e) { return null; } }

  /* كل مفاتيح بيانات الحساب (من غير مفاتيح الجهاز والجلسة) */
  function dataSnap() {
    var o = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (!k || k.indexOf(NS) !== 0) continue;
        if (k.indexOf('qarar2.acct.') === 0) continue;
        if (DEVICE.indexOf(k) > -1) continue;
        o[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    return o;
  }

  /* حفظ فعلي: نسخة الحساب + تأكيد إن المستند مكتوب */
  function flush(why) {
    var s = session();
    if (!s) return false;
    var ok = true;
    try {
      if (window.QAccount && window.QAccount.syncArchive) ok = window.QAccount.syncArchive() !== false;
      else ok = set('qarar2.acct.' + String(s.email).toLowerCase() + '.state', JSON.stringify(dataSnap()));
    } catch (e) { ok = false; }
    if (!ok) failures++;
    try { set('qarar2.acct.' + String(s.email).toLowerCase() + '.savedAt', new Date().toISOString()); } catch (e) {}
    dirty = false;
    lastFlushAt = Date.now();
    flushes++;
    window.__qPersist = { last: new Date().toISOString(), why: why || 'auto', flushes: flushes, failures: failures };
    return ok;
  }

  /* أي كتابة = تغيير محتاج حفظ. بنجمّع الكتابات المتتابعة في حفظ واحد بعد ٦٠٠ مللي */
  function mark(why) {
    dirty = true;
    dirtyAt = Date.now();
    if (pending) return;
    pending = setTimeout(function () { pending = null; if (dirty) flush(why || 'change'); }, 600);
  }

  function hook() {
    try {
      if (window.QStore && !window.QStore.__qPersist) {
        var origKv = window.QStore.setKv, origWrite = window.QStore.write;
        window.QStore.setKv = function () { var r = origKv.apply(this, arguments); mark('kv'); return r; };
        window.QStore.write = function () { var r = origWrite.apply(this, arguments); mark('doc'); return r; };
        window.QStore.__qPersist = true;
      }
      if (window.QD && !window.QD.__qPersist) {
        var origSave = window.QD.save;
        window.QD.save = function () { var r = origSave.apply(this, arguments); mark('doc'); return r; };
        window.QD.__qPersist = true;
      }
    } catch (e) {}
  }

  function boot() {
    hook();
    /* ٢) حفظ دوري كل ٣٠ ثانية لو فيه تغيير */
    setInterval(function () {
      hook();
      if (dirty) flush('interval');
    }, 30000);
    /* ٣) حفظ أخير قبل القفل أو لما الصفحة تروح في الخلفية */
    window.addEventListener('beforeunload', function () { if (dirty) flush('unload'); });
    window.addEventListener('pagehide', function () { if (dirty) flush('pagehide'); });
    document.addEventListener('visibilitychange', function () { if (document.hidden && dirty) flush('hidden'); });
    /* أول حفظ بعد التحميل: يثبّت نسخة الحساب على أحدث حالة */
    setTimeout(function () { if (dirty) flush('boot'); }, 1200);
  }

  window.QPersist = {
    flush: flush,
    mark: mark,
    isDirty: function () { return dirty; },
    stats: function () { return { dirty: dirty, flushes: flushes, failures: failures, lastFlushAt: lastFlushAt, dirtyAt: dirtyAt }; }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
