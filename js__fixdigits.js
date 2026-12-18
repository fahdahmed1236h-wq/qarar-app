/* QARAR 2 — تصحيح الأرقام العربية-الهندية في أسماء الأصناف ووصفها
   القاعدة: كل الأرقام في الواجهة لاتينية (0-9). البيانات اللي اتزرعت زمان فيها ٠-٩ في الأسماء.
   الحدود: بنلمس نصوص الاسم والوصف بس (name / desc / description / note / variant.size|color|extra).
   ممنوع لمس أي رقم سعر أو تكلفة أو رصيد أو باركود — الأرقام مش بتتحوّل إلا جوه النص اللي بنعدّله.
   نسخة كاملة بتتاخد قبل أي تعديل، والترحيل بيتشغّل مرة واحدة بس (idempotent). */
(function () {
  var FLAG = 'qarar2.fixdigits.v1';
  var SNAP = 'qarar2.snapshot.fixdigits.v1';
  var REP = 'qarar2.fixdigits.report.v1';
  var TEXT_FIELDS = ['name', 'desc', 'description', 'note'];
  var VARIANT_FIELDS = ['size', 'color', 'extra'];

  function has(v) { return typeof v === 'string' && /[\u0660-\u0669]/.test(v); }
  function conv(v) {
    return String(v).replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
  }
  function done() { try { return !!localStorage.getItem(FLAG); } catch (e) { return false; } }

  function run() {
    if (done()) return null;
    var D = null;
    try { D = window.QD.load(); } catch (e) { return null; }
    if (!D || !Array.isArray(D.items)) { try { localStorage.setItem(FLAG, 'none'); } catch (e) {} return { changed: 0, items: 0 }; }

    /* نسخة قبل التعديل — لو مفيش مساحة، مفيش تعديل */
    try {
      localStorage.setItem(SNAP, JSON.stringify({ at: new Date().toISOString(), kind: 'fixdigits', doc: JSON.parse(JSON.stringify(D)) }));
    } catch (e) { return { ok: false, msg: 'مفيش مساحة لنسخة قبل التعديل — ماتغيّرش حاجة' }; }

    var changed = [], itemsTouched = {};
    D.items.forEach(function (it) {
      if (!it) return;
      TEXT_FIELDS.forEach(function (k) {
        if (!has(it[k])) return;
        var before = it[k];
        it[k] = conv(before);
        itemsTouched[it.id || it.sku || '?' ] = 1;
        changed.push({ id: it.id || '', sku: it.sku || '', field: k, from: before, to: it[k] });
      });
      if (it.variant) {
        VARIANT_FIELDS.forEach(function (k) {
          if (!has(it.variant[k])) return;
          var before = it.variant[k];
          it.variant[k] = conv(before);
          itemsTouched[it.id || it.sku || '?'] = 1;
          changed.push({ id: it.id || '', sku: it.sku || '', field: 'variant.' + k, from: before, to: it.variant[k] });
        });
      }
    });

    if (changed.length) {
      try { window.QD.save(D); } catch (e) { return { ok: false, msg: 'الحفظ فشل — النسخة محفوظة والمحاولة هتتكرر' }; }
      try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {}
    }
    var rep = { at: new Date().toISOString(), items: D.items.length, fieldsChanged: changed.length,
      itemsChanged: Object.keys(itemsTouched).length, sample: changed.slice(0, 10) };
    try { localStorage.setItem(REP, JSON.stringify(rep)); localStorage.setItem(FLAG, 'done'); } catch (e) {}
    try { if (window.QSec && window.QSec.audit) window.QSec.audit('تصحيح أرقام في أسماء ' + rep.itemsChanged + ' صنف (0-9)', { module: 'data' }); } catch (e) {}
    return rep;
  }

  function report() { try { return JSON.parse(localStorage.getItem(REP) || 'null'); } catch (e) { return null; } }
  function snapshotRaw() { try { return localStorage.getItem(SNAP); } catch (e) { return null; } }

  window.QFixDigits = { run: run, report: report, snapshotKey: SNAP, flag: FLAG, snapshotRaw: snapshotRaw };
})();
