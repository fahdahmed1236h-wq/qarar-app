/* QARAR 2 — بيانات كل حساب لوحدها على الجهاز.
   كل مفاتيح التطبيق (الفواتير، الحركات، المشتريات والموردين، التصنيفات، سجل النشاط،
   الصلاحيات والمستخدمين، إعدادات الاشتراك والمزامنة، النسخ الاحتياطية، المستند نفسه)
   بتتبدّل كلها مع الحساب: بناخد نسخة الحساب اللي على الجهاز، ونمسح، ونرجّع نسخة اللي داخل.
   بيشتغل أول حاجة قبل أي موديول، عشان مفيش شاشة تقدر تقرا بيانات حساب تاني. */
(function () {
  var CUR = 'qarar2.acct.current';
  var FRESH = 'qarar2.acct.fresh';
  var P = 'qarar2.acct.';
  var DEVICE = ['qarar2.session', 'qarar2.idsession', 'qarar2.theme', 'qarar2.theme2', 'qarar2.nav.closed',
    'qarar2.sync.cfg', 'qarar2.sync.meta', 'qarar2.sync.out', 'qarar2.sync.pre', 'qarar2.sync.dev'];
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
  /* اللقطة بتتقلّل قبل الحفظ: السجلات والنسخ الاحتياطية القديمة هي اللي بتاكل المساحة
     وتخلّي الكتابة تفشل في نص الطريق (وده اللي كان بيضيّع أصناف وموردين) */
  function trimSnap(o) {
    Object.keys(o || {}).forEach(function (k) {
      try {
        if (/audit$/.test(k)) {
          var a = JSON.parse(o[k]);
          if (Array.isArray(a) && a.length > 200) o[k] = JSON.stringify(a.slice(0, 200));
        } else if (/backups$/.test(k)) {
          var b = JSON.parse(o[k]);
          if (Array.isArray(b) && b.length > 2) o[k] = JSON.stringify(b.slice(0, 2));
        } else if (/snapshot\./.test(k) && String(o[k] || '').length > 40000) {
          delete o[k];
        }
      } catch (e) {}
    });
    return o;
  }
  function saveArchive(k, o) {
    var json = JSON.stringify(o);
    if (set(k, json)) return true;
    /* المساحة ضاقت: نشيل السجلات والنسخ ونحاول تاني */
    var slim = trimSnap(JSON.parse(json));
    Object.keys(slim).forEach(function (x) { if (/audit$|backups$|snapshot\./.test(x)) delete slim[x]; });
    return set(k, JSON.stringify(slim));
  }
  function swap(to) {
    keys().forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    var fails = [];
    Object.keys(to || {}).forEach(function (k) {
      if (!set(k, to[k])) fails.push(k);
    });
    if (fails.length) {
      /* الكتابة فشلت في نص الطريق: نفضّي الحاجات اللي مش أساسية ونكتب تاني */
      Object.keys(to || {}).forEach(function (k) { if (/audit$|backups$|snapshot\./.test(k)) { try { localStorage.removeItem(k); } catch (e) {} } });
      fails = [];
      Object.keys(to || {}).forEach(function (k) {
        if (/audit$|backups$|snapshot\./.test(k)) return;
        if (!set(k, to[k])) fails.push(k);
      });
    }
    return fails;
  }
  function stKey(e) { return P + (e || 'guest') + '.state'; }
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  function session() {
    try { var s = JSON.parse(get('qarar2.session') || 'null'); return s && s.email ? String(s.email).toLowerCase() : ''; } catch (e) { return ''; }
  }
  function archiveOf(e) { try { return JSON.parse(get(stKey(e)) || 'null'); } catch (x) { return null; } }

  /* بيانات الحساب اللي على الجهاز دلوقتي (من غير ما نعتمد على أي موديول لسه ما اتحمّلش) */
  function liveDocOwner() {
    try {
      var d = JSON.parse(get('qarar2.data.v1') || 'null');
      if (!d || typeof d !== 'object') return '';
      var o = d.owner ? String(d.owner).toLowerCase() : '';
      var rows = (d.items || []).length + (d.orders || []).length + (d.customers || []).length + (d.suppliers || []).length;
      return (o && rows) ? o : '';
    } catch (e) { return ''; }
  }
  /* النشاط اللي اتختار في التسجيل بيتكتب في مستند الحساب من أول لحظة.
     المشكلة القديمة: شاشة الدخول كانت بتقرا المستند من غير جلسة، فتستهلك «pending»
     والنشاط يضيع — فيرجع يسأله تاني بعد ما جاوب. */
  function seedPending() {
    var p = null;
    try { p = JSON.parse(get('qarar2.acct.activity') || get('qarar2.acct.pending') || 'null'); } catch (e) { return; }
    if (!p || !p.email || !p.activity) return;
    var e = session();
    if (!e || String(p.email).toLowerCase() !== e) return;
    var KEY = 'qarar2.data.v1', MIR = 'qarar2.data.v1.acct.' + e;
    function seed(d) {
      if (!d || typeof d !== 'object') return false;
      d.profile = d.profile || {};
      if (d.profile.activity) return false;
      d.profile.activity = p.activity;
      d.profile.typeId = p.typeId || '';
      return true;
    }
    try {
      var live = null;
      try { live = JSON.parse(get(KEY) || 'null'); } catch (x) {}
      var mine = (live && (!live.owner || String(live.owner).toLowerCase() === e)) ? live : null;
      if (!mine) {
        /* حساب جديد لسه مفيش له مستند: بنعمل مستند فاضي ونحط فيه النشاط */
        mine = { profile: {}, items: [], orders: [], suppliers: [], customers: [], expenses: [], projects: [],
          team: [], branches: [], blank: true, demo: false, owner: e, created: new Date().toISOString() };
      }
      if (seed(mine)) { mine.owner = e; set(KEY, JSON.stringify(mine)); set(MIR, JSON.stringify(mine)); }
      else if (!get(MIR)) set(MIR, JSON.stringify(mine));
    } catch (x2) {}
    del('qarar2.acct.pending');
    del('qarar2.acct.activity');
  }

  function boot() {
    var e = session();
    if (!e) {
      /* الجلسة اتقطعت (تاب اتقفل، المتصفح وقع، النت قطع) والبيانات لسه موجودة:
         بنرجّع الجلسة بدل ما نرمي المستخدم على شاشة دخول وحساب فاضي.
         لو هو خرج بنفسه (زرار خروج) بنحترم ده ومش بنرجّع حاجة. */
      var owner = liveDocOwner();
      if (owner && get('qarar2.acct.loggedout') !== '1') {
        try { localStorage.setItem('qarar2.session', JSON.stringify({ email: owner, name: owner.split('@')[0], exp: Date.now() + 7 * 864e5, restored: true })); } catch (x) {}
        set(CUR, owner);
        window.__qSessionRestored = { email: owner, at: new Date().toISOString() };
        e = owner;
      } else return false;
    }
    var cur = String(get(CUR) || '').toLowerCase();
    if (cur === e) { del(FRESH); seedPending(); return false; }
    var fresh = String(get(FRESH) || '').toLowerCase() === e;
    /* نأرشف حالة اللي على الجهاز قبل أي مسح. مفيش مالك معروف = «guest» (هجرة نسخة قديمة) */
    saveArchive(stKey(cur || 'guest'), trimSnap(snap()));
    /* نسخة الحساب اللي داخل: نسخته، أو نسخة الهجرة لو هو أول حساب يدخل، أو فاضي */
    var to = fresh ? null : archiveOf(e);
    if (!to && !fresh) {
      to = archiveOf('guest');
      if (to) { set(stKey(e), JSON.stringify(to)); del(stKey('guest')); }
    }
    swap(to || {});
    set(CUR, e);
    del(FRESH);
    seedPending();
    return true;
  }

  window.QAccount = {
    boot: boot,
    session: session,
    current: function () { return String(get(CUR) || ''); },
    /* بيتنادى وقت تسجيل حساب جديد: الحساب الجديد ما يرثش حاجة من اللي قبله */
    markFresh: function (e) { if (e) set(FRESH, String(e).toLowerCase()); },
    snapshot: snap,
    keys: keys,
    /* نسخة الحساب على الجهاز تتحدّث مع كل حفظ — مش عند الخروج بس */
    syncArchive: function () {
      var e = session();
      if (!e) return false;
      try {
        var o = trimSnap(snap());
        /* الأرشيف ده للتبديل بين الحسابات، مش نسخة كاملة: السجل والنسخ الاحتياطية بتفضل في مكانها
           الأساسي — تكرارها كان بيستهلك المساحة ويفشل الحفظ */
        Object.keys(o).forEach(function (k) {
          /* السجل والنسخ الاحتياطية وطابور المزامنة مش بتتكرر في أرشيف الحساب */
          if (/audit$|backups$|snapshot\./.test(k) || k.indexOf('qarar2.sync.') === 0) delete o[k];
        });
        return set(stKey(e), JSON.stringify(o));
      } catch (x) { return false; }
    }
  };
  boot();
})();
