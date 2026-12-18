/* QARAR 2 — ترحيل الأنواع الأربعة القدام للمخزن الموحّد + محوّل مفاتيح واحد
   البيانات بتتنقل بمحتواها زي ما هي (شكل كل نوع زي ما هو) لمفتاح واحد: gtypes
   والكتابة بعد الترحيل بتروح للمخزن الموحّد بس، والمفتاح القديم بيفضل زي ما هو للرجوع.
   كل ترحيل بيتحقق: اكتب ← اقرا ← قارن البصمة، والفشل بيظهر في التقرير مش بيعدّي بصمت. */
(function () {
  var NS = 'qarar2';
  var LEGACY = ['hadada', 'mokawalat', 'sebaka', 'electric'];
  var rawKv = window.QStore.kv, rawSet = window.QStore.setKv;
  function base(k) { return String(k || '').split('@')[0]; }
  function isLegacy(k) { return LEGACY.indexOf(base(k)) > -1; }
  function all() { return rawKv('gtypes') || {}; }
  function hash(o) {
    var s = JSON.stringify(o == null ? null : o), h = 5381;
    for (var i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(16) + ':' + s.length;
  }

  var report = { at: null, moved: [], skipped: [], failed: [] };

  function migrateKey(k) {
    var uni = all(), cur = uni[k], old = rawKv(k);
    if (!old || typeof old !== 'object') { report.skipped.push({ key: k, why: 'مفيش بيانات قديمة' }); return { ok: true, skipped: true }; }
    if (cur && cur.legacy) { report.skipped.push({ key: k, why: 'مترحّل قبل كده' }); return { ok: true, skipped: true }; }
    /* نسخة قبل أي تحريك: نفس المحتوى بالحرف في مفتاح مستقل للرجوع */
    try { localStorage.setItem(NS + '.kv.migrate.snapshot.' + k, JSON.stringify(old)); } catch (e) {
      report.failed.push({ key: k, why: 'مقدرناش ناخد نسخة قبل الترحيل — ماترحلش' });
      return { ok: false };
    }
    var h = hash(old);
    uni[k] = { legacy: old, from: k, migratedAt: new Date().toISOString(), hashBefore: h };
    var wrote = rawSet('gtypes', uni);
    var back = (rawKv('gtypes') || {})[k];
    var same = wrote && back && back.hashBefore === h;
    if (!same) { report.failed.push({ key: k, why: 'القراءة بعد الكتابة مش مطابقة — مفيش حاجة اتغيرت في الأصل' }); return { ok: false }; }
    report.moved.push({ key: k, records: (old.jobs || old.projects || []).length, bytes: JSON.stringify(old).length });
    return { ok: true, moved: true };
  }

  function migrateAll() {
    report = { at: new Date().toISOString(), moved: [], skipped: [], failed: [] };
    LEGACY.forEach(function (t) { migrateKey(t); });
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var lk = localStorage.key(i) || '';
        if (lk.indexOf(NS + '.kv.') !== 0) continue;
        var kk = lk.slice((NS + '.kv.').length);
        if (isLegacy(kk) && kk !== base(kk)) migrateKey(kk);   /* مفاتيح الفروع: hadada@BR-1 */
      }
    } catch (e) {}
    try { localStorage.setItem(NS + '.kv.migrate.report', JSON.stringify(report)); } catch (e) {}
    return report;
  }

  /* ---------- المحوّل: كل قراءة/كتابة على مفتاح نوع قديم بتروح للمخزن الموحّد ---------- */
  window.QStore.kv = function (k) {
    if (!isLegacy(k)) return rawKv(k);
    var uni = all(), rec = uni[k];
    if (rec && rec.legacy) return rec.legacy;
    return rawKv(k);            /* لسه ماترحلش: بنقرا من مكانه القديم زي ما هو */
  };
  window.QStore.setKv = function (k, v) {
    if (!isLegacy(k)) return rawSet(k, v);
    var uni = all(), rec = uni[k] || {}, h = hash(v);
    uni[k] = { legacy: v, from: k, migratedAt: rec.migratedAt || new Date().toISOString(), updatedAt: new Date().toISOString(), hash: h };
    var wrote = rawSet('gtypes', uni);
    var back = (rawKv('gtypes') || {})[k];
    return !!(wrote && back && back.hash === h);
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { try { migrateAll(); } catch (e) {} });
  else { try { migrateAll(); } catch (e) {} }

  window.QMigrate = {
    migrateAll: migrateAll,
    report: function () { try { return JSON.parse(localStorage.getItem(NS + '.kv.migrate.report') || 'null'); } catch (e) { return null; } },
    isLegacy: isLegacy,
    hasLegacyPayload: function (id) { var r = all()[id]; return !!(r && r.legacy); },
    legacyIds: function () { return Object.keys(all()).filter(function (k) { return !!(all()[k] || {}).legacy; }); }
  };
})();
