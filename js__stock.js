/* QARAR 2 — مخزون بالحجز: المتاح = الموجود − المحجوز
   التصنيع بيحجز خامات قبل ما يبدأ، فالموجود في الرف مش هو المتاح للبيع.
   كل حجز مربوط بشغلة، وبيتحول لخصم فعلي وقت التنفيذ أو بيترجع للمتاح. */
(function () {
  var KEY = 'stock';
  function load() { try { return window.QStore.kv(KEY) || { items: [] }; } catch (e) { return { items: [] }; } }
  function save(d) { try { window.QStore.setKv(KEY, d); } catch (e) {} return d; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }

  function items() { var d = load(); d.items = d.items || []; return d; }
  function of(name) { return items().items.filter(function (x) { return x.name === name; })[0] || null; }
  function add(o) {
    var d = items(), name = String((o || {}).name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الخامة' };
    if (d.items.some(function (x) { return x.name === name; })) return { ok: false, msg: 'الخامة موجودة بالفعل' };
    var it = { name: name, qty: num(o.qty), cost: num(o.cost), unit: o.unit || 'وحدة', reservations: [] };
    d.items.push(it); save(d);
    return { ok: true, item: it };
  }
  function reservedOf(it) { return (it.reservations || []).reduce(function (a, r) { return a + num(r.qty); }, 0); }
  function available(name) { var it = of(name); return it ? Math.max(0, num(it.qty) - reservedOf(it)) : 0; }
  /* حجز لشغلة: بيرفض لو المتاح أقل من المطلوب */
  function reserve(name, qty, jobId) {
    var d = items(), it = d.items.filter(function (x) { return x.name === name; })[0];
    qty = num(qty);
    if (!it) return { ok: false, msg: 'الخامة «' + name + '» مش في المخزون' };
    if (!(qty > 0)) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var av = Math.max(0, num(it.qty) - reservedOf(it));
    if (qty > av) return { ok: false, msg: 'المتاح من «' + name + '» هو ' + av + ' بس — الباقي محجوز لشغل تاني' };
    it.reservations = it.reservations || [];
    it.reservations.push({ jobId: jobId, qty: qty, at: new Date().toISOString() });
    save(d);
    audit('حجز ' + qty + ' من ' + name + ' لشغل ' + jobId, { module: 'stock' });
    return { ok: true, available: av - qty };
  }
  /* تحويل الحجز لخصم فعلي (استهلاك) */
  function consume(name, qty, jobId) {
    var d = items(), it = d.items.filter(function (x) { return x.name === name; })[0];
    qty = num(qty);
    if (!it) return { ok: false, msg: 'الخامة مش في المخزون' };
    it.reservations = it.reservations || [];
    var idx = it.reservations.findIndex(function (r) { return r.jobId === jobId; });
    if (idx > -1) it.reservations.splice(idx, 1);
    it.qty = Math.max(0, num(it.qty) - qty);
    save(d);
    audit('استهلاك ' + qty + ' من ' + name + ' لشغل ' + jobId, { module: 'stock' });
    return { ok: true, qty: it.qty };
  }
  function release(jobId) {
    var d = items(), n = 0;
    d.items.forEach(function (it) {
      var before = (it.reservations || []).length;
      it.reservations = (it.reservations || []).filter(function (r) { return r.jobId !== jobId; });
      n += before - it.reservations.length;
    });
    save(d);
    if (n) audit('فك حجز ' + n + ' خامة عن شغل ' + jobId, { module: 'stock' });
    return { ok: true, released: n };
  }
  function list() {
    return items().items.map(function (it) {
      var res = reservedOf(it);
      return { name: it.name, qty: num(it.qty), reserved: res, available: Math.max(0, num(it.qty) - res), unit: it.unit, cost: num(it.cost) };
    });
  }
  window.QStock = { add: add, list: list, of: of, available: available, reserve: reserve, consume: consume, release: release };
})();
