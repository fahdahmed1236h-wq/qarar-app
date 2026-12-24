/* QARAR — حلقة اعتماد ← أمر شراء ← استلام ← قياس (منطق نقي قابل للاختبار)
   لا تخزين هنا: التجميع بالمورد، مفتاح اعتماد idempotent، وحساب الاستلام.
   الكتابة الفعلية في QCRM (أوامر) وQD (مخزون) وdecisionLog (قياس). */
(function (root) {
  'use strict';
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function norm(v) {
    return String(v == null ? '' : v).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  /* مفتاح اعتماد حتمي من محتوى الخطة: نفس السطور والكميات والتكلفة والهدف
     = نفس المفتاح، فإعادة الضغط لا تكرر أوامر ولا سجلًا. تغيير أي سطر = خطة جديدة. */
  function approvalKey(lines, goal, cash) {
    var parts = (lines || []).filter(function (l) { return l && num(l.buy) > 0; })
      .map(function (l) { return [l.id, num(l.buy), num(l.cost), norm(l.supplier)].join(':'); })
      .sort();
    var raw = [goal || '', num(cash)].concat(parts).join('|');
    var h = 5381;
    for (var i = 0; i < raw.length; i++) h = ((h << 5) + h + raw.charCodeAt(i)) >>> 0;
    return 'plan-' + h.toString(36) + '-' + parts.length;
  }
  /* تجميع سطور الشراء بالمورد المعروف (id أو اسم وحيد). غير المعروف لا يُخترع
     له مورد: يرجع في pending عشان الواجهة تقول لصاحب المحل يربطه الأول. */
  function groupBySupplier(lines, suppliers) {
    var byId = {}, byName = {}, nameCount = {};
    (suppliers || []).forEach(function (s) {
      if (!s) return;
      if (s.id != null && String(s.id) !== '') byId[String(s.id)] = s;
      var n = norm(s.name);
      if (n) { nameCount[n] = (nameCount[n] || 0) + 1; byName[n] = s; }
    });
    var groups = {}, order = [], pending = [];
    (lines || []).forEach(function (l) {
      if (!l || !(num(l.buy) > 0)) return;
      var sup = null;
      if (l.supplier != null && byId[String(l.supplier)]) sup = byId[String(l.supplier)];
      else {
        var n = norm(l.supplier);
        if (n && nameCount[n] === 1) sup = byName[n];
      }
      var line = { itemId: l.id, item: l.name, name: l.name, sku: l.sku || null,
        barcode: l.barcode || null, qty: num(l.buy), price: num(l.cost), receivedQty: 0 };
      if (!sup) { pending.push(line); return; }
      var key = String(sup.id);
      if (!groups[key]) { groups[key] = { supplierId: sup.id, supplierName: sup.name || '', lines: [], total: 0 }; order.push(key); }
      groups[key].lines.push(line);
      groups[key].total = Math.round((groups[key].total + line.qty * line.price) * 100) / 100;
    });
    return { groups: order.map(function (k) { return groups[k]; }), pending: pending };
  }
  /* استلام: receipts = [{index|itemId, qty}] — الكمية تُقص عند المتبقي،
     والسالب/الصفر يُرفض. يرجع سطورًا جديدة وحالة الأمر ومجموع المستلم الآن. */
  function applyReceipt(lines, receipts) {
    var out = (lines || []).map(function (l) {
      var c = {}; for (var k in l) c[k] = l[k];
      c.qty = num(l.qty); c.receivedQty = Math.min(c.qty, Math.max(0, num(l.receivedQty)));
      return c;
    });
    var applied = [], errors = [];
    (receipts || []).forEach(function (r) {
      if (!r) return;
      var idx = r.index != null ? num(r.index) : -1;
      if (idx < 0 && r.itemId != null) {
        for (var i = 0; i < out.length; i++) if (String(out[i].itemId) === String(r.itemId)) { idx = i; break; }
      }
      var qty = num(r.qty);
      if (idx < 0 || idx >= out.length) { errors.push('بند استلام غير موجود'); return; }
      if (!(qty > 0)) { errors.push('كمية الاستلام لازم أكبر من صفر'); return; }
      var left = out[idx].qty - out[idx].receivedQty;
      if (!(left > 0)) { errors.push('البند مستلم كاملًا بالفعل'); return; }
      var take = Math.min(left, qty);
      out[idx].receivedQty = Math.round((out[idx].receivedQty + take) * 1000) / 1000;
      applied.push({ index: idx, itemId: out[idx].itemId || null, item: out[idx].item || out[idx].name || '',
        qty: take, capped: take < qty, receivedTotal: out[idx].receivedQty, ordered: out[idx].qty });
    });
    var ordered = 0, received = 0;
    out.forEach(function (l) { ordered += l.qty; received += l.receivedQty; });
    var status = ordered > 0 && received >= ordered - 1e-9 ? 'مستلم'
      : received > 0 ? 'مستلم جزئيًا' : 'مفتوح';
    return { lines: out, applied: applied, errors: errors, status: status,
      orderedQty: ordered, receivedQty: received, remainingQty: Math.max(0, ordered - received) };
  }
  /* ملخص تغطية صادق لسطر خطة: الاحتياج غير المتاح بالميزانية غير الناقص */
  /* تغطية الكمية نسبة شراء/احتياج فقط — مش نسبة تحقق القيود. السبب (ميزانية
     ولا قيد فعلي تاني) ييجي من السولفر/الخطة ويتقال لوحده. */
  function coverageLabel(need, buy, limiter) {
    need = Math.max(0, num(need)); buy = Math.max(0, num(buy));
    var pct = need > 0 ? Math.round(buy / need * 100) : 100;
    if (!(need > 0)) return { state: 'none', short: 0, pct: 100, text: 'مفيش احتياج شراء' };
    if (buy >= need) return { state: 'full', short: 0, pct: 100,
      text: 'تغطية كمية كاملة: هنشتري ' + buy + ' من احتياج ' + need + ' (100%)' };
    if (buy > 0) return { state: 'partial', short: need - buy, pct: pct,
      text: 'تغطية كمية جزئية: هنشتري ' + buy + ' من احتياج ' + need + ' (' + pct + '%) — الناقص ' +
        (need - buy) + ' بسبب ' + (limiter || 'القيود والأوزان الفعلية') +
        '. النسبة دي للكمية بس، مش نسبة تحقق كل القيود' };
    return { state: 'blocked', short: need, pct: 0,
      text: 'تغطية كمية صفر: الاحتياج ' + need + ' والخطة صفر — ' + (limiter || 'القيود قافلة') };
  }
  var api = { approvalKey: approvalKey, groupBySupplier: groupBySupplier,
    applyReceipt: applyReceipt, coverageLabel: coverageLabel };
  root.QPlanLoop = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
