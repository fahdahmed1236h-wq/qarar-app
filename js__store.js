/* QARAR 2 — طبقة التخزين: واجهة واحدة، محوّل محلي الآن، ومحوّل سحابي يتركب بعدين بدون لمس الشاشات */
(function () {
  var NS = 'qarar2';
  var KEY = 'data.v1';
  var local = {
    mode: 'local',
    ready: function () { return Promise.resolve(true); },
    get: function (k) { try { var v = localStorage.getItem(NS + '.' + k); return v ? JSON.parse(v) : null; } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(NS + '.' + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
    del: function (k) { try { localStorage.removeItem(NS + '.' + k); } catch (e) {} }
  };
  var adapter = local;
  window.QStore = {
    get mode() { return adapter.mode; },
    use: function (a) { adapter = a; },
    ready: function () { return adapter.ready(); },
    /* المستند الكامل — للشاشات الحالية */
    read: function () { return adapter.get(KEY); },
    write: function (doc) {
      if (window.QSub && !window.QSub.allowWrite('data.v1', doc)) { window.QSub.blocked(); return false; }
      return adapter.set(KEY, doc);
    },
    /* جداول — الواجهة اللي الشاشات هتتنقل لها، ومحوّل السحابة بيطبقها بنفس الشكل */
    list: function (table) { var d = adapter.get(KEY) || {}; return d[table] || []; },
    kv: function (k) { return adapter.get('kv.' + k); },
    setKv: function (k, v) {
      if (window.QSub && !window.QSub.allowWrite(k)) { window.QSub.blocked(); return false; }
      return adapter.set('kv.' + k, v);
    }
  };
})();

/* اليوم بتوقيت الجهاز — مش UTC. عميل بيبيع 12:30 بالليل لازم يتحسب على نفس اليوم اللي هو شايفه */
(function () {
  window.QDay = {
    /* يوم محلي من أي توقيت: ISO مخزّن UTC، فـ slice(0,10) بيغلط بعد نص الليل */
    local: function (ts) {
      var d = ts ? new Date(ts) : new Date();
      if (isNaN(d.getTime())) return String(ts == null ? '' : ts).slice(0, 10);
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    },
    iso: function (d) {
      var x = d ? new Date(d) : new Date();
      if (!isFinite(x.getTime())) x = new Date();
      return x.getFullYear() + '-' + ('0' + (x.getMonth() + 1)).slice(-2) + '-' + ('0' + x.getDate()).slice(-2);
    }
  };
})();

/* تاريخ عربي موحّد: 17 ديسمبر 2026 — ممنوع صيغة رقمية أو AM/PM في أي شاشة */
(function () {
  var M = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
  var W = ['الأحد','الاثنين','الثلاثاء','الأربعاء','الخميس','الجمعة','السبت'];
  function d(iso) {
    if (!iso) return '—';
    var t = String(iso);
    var dt = new Date(t.length === 10 ? t + 'T00:00:00' : t);
    if (isNaN(dt.getTime())) return t;
    return dt.getDate() + ' ' + M[dt.getMonth()] + ' ' + dt.getFullYear();
  }
  function wd(iso) { var dt = new Date(String(iso).length === 10 ? iso + 'T00:00:00' : iso); return isNaN(dt.getTime()) ? '' : W[dt.getDay()]; }
  function tm(iso) { var dt = new Date(iso); if (isNaN(dt.getTime())) return ''; var h = dt.getHours(), m = dt.getMinutes(); return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m; }
  function dt(iso) { return d(iso) + ' — ' + tm(iso); }
  /* فك تاريخ مكتوب: 17 ديسمبر 2026 أو 2026-12-17 أو 17/12/2026 */
  function parse(v) {
    var t = String(v == null ? '' : v).trim();
    if (!t) return null;
    var iso = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (iso) return new Date(+iso[1], +iso[2] - 1, +iso[3]).toISOString();
    var sl = t.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (sl) return new Date(+sl[3], +sl[2] - 1, +sl[1]).toISOString();
    var dm = t.match(/^(\d{1,2})\s+([\u0600-\u06FF]+)\s+(\d{4})$/);
    if (dm) { var idx = M.indexOf(dm[2]); if (idx > -1) return new Date(+dm[3], idx, +dm[1]).toISOString(); }
    var dd = new Date(t);
    return isNaN(dd.getTime()) ? null : dd.toISOString();
  }
  window.QAr = { date: d, weekday: wd, time: tm, dateTime: dt, parse: parse };
})();
