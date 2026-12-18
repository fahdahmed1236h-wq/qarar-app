/* QARAR 2 — طبقة تحقق الكتابة + قياس المساحة
   قاعدة واحدة: الكتابة مش ناجحة غير لما تتقرا تاني وتطابق حرف بحرف.
   أي كتابة تفشل بتتسجل بسببها وبتظهر في شاشة النسخة الاحتياطية — مفيش فشل صامت.
   والمساحة بتتقاس بالبايت الحقيقي (UTF-8) لكل قسم، مش بعدد المفاتيح. */
(function () {
  var NS = 'qarar2';
  var FAIL = NS + '.write.failures';
  var TEST = NS + '.write.selftest';

  function full(k) { return k.indexOf(NS + '.') === 0 ? k : NS + '.' + k; }
  function bytes(s) {
    try { return new TextEncoder().encode(String(s)).length; } catch (e) { return String(s).length; }
  }
  function took(t0) { return Math.round((performance.now() - t0) * 10) / 10; }

  var fails = [];
  try { fails = JSON.parse(localStorage.getItem(FAIL) || '[]') || []; } catch (e) { fails = []; }
  function record(f) {
    fails.unshift(f);
    if (fails.length > 40) fails = fails.slice(0, 40);
    try { localStorage.setItem(FAIL, JSON.stringify(fails)); } catch (e) {}
  }

  /* اكتب ← اقرا ← قارن. النجاح معناه: اللي اتكتب هو اللي اترجع. */
  function put(key, value) {
    var k = full(key), txt;
    try { txt = JSON.stringify(value); } catch (e) { return { ok: false, key: k, error: 'القيمة مش قابلة للحفظ: ' + e.message }; }
    if (txt == null) return { ok: false, key: k, error: 'مفيش قيمة تتحفظ' };
    var size = bytes(txt), t0 = performance.now(), err = null;
    try { localStorage.setItem(k, txt); } catch (e) {
      err = (/quota|exceed/i.test(String(e && e.name) + String(e && e.message)))
        ? 'المساحة المتاحة في المتصفح خلصت' : 'المتصفح رفض الكتابة: ' + (e && e.message || e);
    }
    if (err) { var r = { ok: false, key: k, bytes: size, error: err, at: new Date().toISOString() }; record(r); return r; }
    var back = null;
    try { back = localStorage.getItem(k); } catch (e) {}
    if (back !== txt) {
      var r2 = { ok: false, key: k, bytes: size, ms: took(t0), mismatch: true, at: new Date().toISOString(),
        error: 'اتكتبت بس اترجعت مختلفة — الكتابة مش مضمونة' };
      record(r2); return r2;
    }
    return { ok: true, key: k, bytes: size, ms: took(t0) };
  }

  /* فحص مفتاح موجود: يقرا، يفك، ويعيد كتابة نفس النص ويقارن */
  function verify(key) {
    var k = full(key), v1 = null, t0 = performance.now();
    try { v1 = localStorage.getItem(k); } catch (e) { return { ok: false, key: k, error: 'القراءة فشلت' }; }
    if (v1 == null) return { ok: false, key: k, error: 'المفتاح مش موجود' };
    var parsed = null, jsonOk = true;
    try { parsed = JSON.parse(v1); } catch (e) { jsonOk = false; }
    try { localStorage.setItem(k, v1); } catch (e) { return { ok: false, key: k, error: 'إعادة الكتابة فشلت: ' + (e && e.message || e) }; }
    var v2 = null;
    try { v2 = localStorage.getItem(k); } catch (e) {}
    return { ok: v2 === v1, key: k, jsonOk: jsonOk, bytes: bytes(v1), ms: took(t0),
      error: v2 === v1 ? (jsonOk ? null : 'المحتوى مش JSON سليم') : 'النص اتغير بعد إعادة الكتابة' };
  }

  /* اختبار كتابة حقيقي على المفتاح المؤقت — بيقيس النجاح والزمن */
  function selfTest() {
    var payload = { at: new Date().toISOString(), r: Math.random().toString(36).slice(2), pad: new Array(400).join('x') };
    var w = put('write.selftest', payload);
    var back = null;
    try { back = JSON.parse(localStorage.getItem(TEST) || 'null'); } catch (e) { back = null; }
    var same = !!(back && back.r === payload.r);
    try { localStorage.removeItem(TEST); } catch (e) {}
    return { ok: !!(w.ok && same), ms: w.ms, bytes: w.bytes,
      error: w.error || (same ? null : 'اللي اترجع مش اللي اتكتب') };
  }

  var LABELS = {
    'qarar2.data.v1': 'البيانات الأساسية (أصناف/طلبات/عملاء)',
    'qarar2.kv.gtypes': 'الأنواع الموحّدة (شغلانات كل نوع)',
    'qarar2.kv.gtype': 'شاشات الأنواع',
    'qarar2.kv.backup.pre': 'الحالة المحفوظة قبل آخر استرجاع',
    'qarar2.kv.backup.last': 'سجل آخر نسخة',
    'qarar2.kv.write.failures': 'سجل كتابات فاشلة',
    'qarar2.kv.sec.log': 'سجل التعديلات',
    'qarar2.kv.media.report': 'تقرير ترحيل الصور',
    'qarar2.kv.pharm': 'الصيدلية',
    'qarar2.kv.purchasing': 'دفتر الموردين',
    'qarar2.kv.audit': 'سجل التعديلات',
    'qarar2.kv.cashbox': 'الخزنة',
    'qarar2.kv.mydata': 'بياناتي',
    'qarar2.kv.hadada': 'حدادة وألوميتال',
    'qarar2.kv.mokawalat': 'مقاولات',
    'qarar2.kv.sebaka': 'سباكة',
    'qarar2.kv.electric': 'كهرباء',
    'qarar2.kv.clinic': 'العيادة',
    'qarar2.kv.rest': 'المطعم',
    'qarar2.kv.wear': 'محل الملابس'
  };
  function label(k) {
    if (LABELS[k]) return LABELS[k];
    var s = k.replace(/^qarar2\.kv\./, '').replace(/^qarar2\./, '');
    if (s.indexOf('gtype.') === 0) return 'نوع: ' + s.slice(6);
    return s;
  }

  /* المساحة: البايت المقاس لكل قسم + تقدير المتصفح للمخزن كله (صور الإثبات داخله) */
  function space() {
    var byKey = [], total = 0, n = 0, i, k, v;
    for (i = 0; i < localStorage.length; i++) {
      k = localStorage.key(i);
      if (!k || k.indexOf(NS) !== 0 || k === 'qarar2.session') continue;
      v = localStorage.getItem(k) || '';
      var b = bytes(k) + bytes(v);
      total += b; n++;
      byKey.push({ key: k, label: label(k), bytes: b });
    }
    byKey.sort(function (a, b) { return b.bytes - a.bytes; });
    var est = (window.QMedia && window.QMedia.space) ? window.QMedia.space() : Promise.resolve({ used: 0, quota: 0, pct: 0 });
    var metas = (window.QMedia && window.QMedia.meta) ? window.QMedia.meta().catch(function () { return []; }) : Promise.resolve([]);
    return Promise.all([est, metas]).then(function (r) {
      var st = r[0] || {}, list = r[1] || [];
      var imgBytes = list.reduce(function (a, m) { return a + (m.bytes || 0); }, 0);
      return { totalBytes: total, keys: n, byKey: byKey,
        images: { count: list.length, bytes: imgBytes },
        origin: { used: st.used || 0, quota: st.quota || 0, pct: st.pct || 0 } };
    });
  }

  /* كل كتابة في التطبيق تعدي من هنا: المخزن الموحّد والمفاتيح */
  if (window.QStore) {
    window.QStore.setKv = function (k, v) { return put('kv.' + k, v).ok; };
    window.QStore.write = function (doc) { return put('data.v1', doc).ok; };
    window.QStore.verified = put;
  }

  window.QWrite = { put: put, verify: verify, selfTest: selfTest, space: space, failures: function () { return fails.slice(); }, clearFailures: function () { fails = []; try { localStorage.removeItem(FAIL); } catch (e) {} }, bytes: bytes, label: label };
})();
