/* QARAR 2 — بيانات كل حساب لوحدها على الجهاز.
   كل مفاتيح التطبيق (الفواتير، الحركات، المشتريات والموردين، التصنيفات، سجل النشاط،
   الصلاحيات والمستخدمين، إعدادات الاشتراك والمزامنة، النسخ الاحتياطية، المستند نفسه)
   بتتبدّل كلها مع الحساب: بناخد نسخة الحساب اللي على الجهاز، ونمسح، ونرجّع نسخة اللي داخل.
   بيشتغل أول حاجة قبل أي موديول، عشان مفيش شاشة تقدر تقرا بيانات حساب تاني. */
(function () {
  var CUR = 'qarar2.acct.current';
  var FRESH = 'qarar2.acct.fresh';
  var P = 'qarar2.acct.';
  var DEVICE = ['qarar2.session', 'qarar2.idsession', 'qarar2.theme', 'qarar2.theme2', 'qarar2.nav.closed'];
  function isDevice(k) {
    if (k.indexOf(P) === 0) return true;
    for (var i = 0; i < DEVICE.length; i++) if (k === DEVICE[i]) return true;
    return false;
  }
  function keys() {
    var o = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('qarar2.') === 0 && !isDevice(k)) o.push(k);
      }
    } catch (e) {}
    return o;
  }
  function snap() {
    var o = {};
    keys().forEach(function (k) { try { o[k] = localStorage.getItem(k); } catch (e) {} });
    return o;
  }
  function swap(to) {
    keys().forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    Object.keys(to || {}).forEach(function (k) { try { localStorage.setItem(k, to[k]); } catch (e) {} });
  }
  function stKey(e) { return P + (e || 'guest') + '.state'; }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function session() {
    try { var s = JSON.parse(get('qarar2.session') || 'null'); return s && s.email ? String(s.email).toLowerCase() : ''; } catch (e) { return ''; }
  }
  function archiveOf(e) { try { return JSON.parse(get(stKey(e)) || 'null'); } catch (x) { return null; } }

  function boot() {
    var e = session();
    if (!e) return false;
    var cur = String(get(CUR) || '').toLowerCase();
    if (cur === e) { del(FRESH); return false; }
    var fresh = String(get(FRESH) || '').toLowerCase() === e;
    /* نأرشف حالة اللي على الجهاز قبل أي مسح. مفيش مالك معروف = «guest» (هجرة نسخة قديمة) */
    set(stKey(cur || 'guest'), JSON.stringify(snap()));
    /* نسخة الحساب اللي داخل: نسخته، أو نسخة الهجرة لو هو أول حساب يدخل، أو فاضي */
    var to = fresh ? null : archiveOf(e);
    if (!to && !fresh) {
      to = archiveOf('guest');
      if (to) { set(stKey(e), JSON.stringify(to)); del(stKey('guest')); }
    }
    swap(to || {});
    set(CUR, e);
    del(FRESH);
    return true;
  }

  window.QAccount = {
    boot: boot,
    session: session,
    current: function () { return String(get(CUR) || ''); },
    /* بيتنادى وقت تسجيل حساب جديد: الحساب الجديد ما يرثش حاجة من اللي قبله */
    markFresh: function (e) { if (e) set(FRESH, String(e).toLowerCase()); },
    snapshot: snap,
    keys: keys
  };
  boot();
})();
