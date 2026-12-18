/* QARAR 2 — طبقة القراءة الواحدة: كل التجميع في النظام بيقرا من هنا
   المصدر: المخزن الموحّد (gtypes) بس. الأنواع المترحّلة بتتقري من محتواها المحفوظ بنفس شكلها،
   وكل نوع عنده محوّل صغير بيطلع منه حقول موحّدة: قيمة البيع، التكلفة، المدفوع، المتبقي، المرحلة، الاستحقاق.
   الصلاحيات بتتطبق هنا: نوع مش مسموح لدورك مايدخلش التجميع أصلاً، والتكلفة بتتشال لو مش مسموح. */
(function () {
  var UKEY = 'gtypes';
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function today() { return window.QDay.iso(); }
  function all() { try { return window.QStore.kv(UKEY) || {}; } catch (e) { return {}; } }
  function canType(id, cap) { try { return window.QSec ? window.QSec.canType(id, cap) : true; } catch (e) { return true; } }
  function closedStage(def) { return def && def.stages && def.stages.length ? def.stages[def.stages.length - 1] : ''; }

  /* محوّلات الأنواع: كل واحد بيرجّع صف موحّد من شكل بياناته */
  var LEG = {
    hadada: function (j) {
      var M = window.QHadada || {};
      var price = 0, cost = 0, rest = 0;
      try { price = M.inv ? num(M.inv(j).gross) : num(j.labor); } catch (e) { price = num(j.labor); }
      try { cost = M.jCost ? num(M.jCost(j)) : 0; } catch (e) { cost = 0; }
      try { rest = M.jobRest ? num(M.jobRest(j)) : Math.max(0, price - num(j.paid)); } catch (e) { rest = Math.max(0, price - num(j.paid)); }
      return { label: j.kind, price: price, cost: cost, paid: num(j.paid), rest: rest, stage: j.stage,
        closed: (M.STAGES || []).slice(-1)[0] === j.stage, due: j.due || null, warrantyEnds: null, def: 'hadada' };
    },
    sebaka: function (j) {
      var M = window.QSebaka || {};
      var price = 0, cost = 0, rest = 0;
      try { price = M.inv ? num(M.inv(j).gross) : num(j.labor); } catch (e) { price = num(j.labor); }
      try { rest = M.jobRest ? num(M.jobRest(j)) : Math.max(0, price - num(j.paid)); } catch (e) { rest = Math.max(0, price - num(j.paid)); }
      cost = (j.parts || []).reduce(function (a, p) { return a + num(p.cost) * num(p.qty); }, 0);
      return { label: j.kind, price: price, cost: cost, paid: num(j.paid), rest: rest, stage: j.stage,
        closed: (M.STAGES || []).slice(-1)[0] === j.stage, due: j.due || null, warrantyEnds: null, def: 'sebaka' };
    },
    electric: function (j) {
      var M = window.QElectric || {};
      var price = 0, cost = 0, rest = 0;
      try { price = M.inv ? num(M.inv(j).gross) : num(j.labor); } catch (e) { price = num(j.labor); }
      try { cost = M.jobMargin ? Math.max(0, price - num(M.jobMargin(j))) : 0; } catch (e) { cost = 0; }
      try { rest = M.jobRest ? num(M.jobRest(j)) : Math.max(0, price - num(j.paid)); } catch (e) { rest = Math.max(0, price - num(j.paid)); }
      return { label: j.kind, price: price, cost: cost, paid: num(j.paid), rest: rest, stage: j.stage,
        closed: (M.STAGES || []).slice(-1)[0] === j.stage, due: j.due || null, warrantyEnds: null, def: 'electric' };
    },
    mokawalat: function (pr) {
      var M = window.QMokawalat || {};
      var price = num(pr.contract), cost = 0;
      try { price = M.execValue ? num(M.execValue(pr)) || num(pr.contract) : num(pr.contract); } catch (e) { price = num(pr.contract); }
      cost = (pr.costs || []).reduce(function (a, c) { return a + num(c.amount); }, 0);
      var paid = 0;
      try { paid = M.collectedCash ? num(M.collectedCash(pr)) : (pr.payments || []).reduce(function (a, p) { return a + num(p.amount); }, 0); } catch (e) { paid = (pr.payments || []).reduce(function (a, p) { return a + num(p.amount); }, 0); }
      return { label: pr.name, price: price, cost: cost, paid: paid, rest: Math.max(0, price - paid), stage: pr.stage || (pr.closed ? 'مقفول' : 'تنفيذ'),
        closed: !!pr.closed, due: pr.end || null, warrantyEnds: null, def: 'mokawalat' };
    }
  };

  function generic(typeId, def, j) {
    var G = window.QGType;
    var price = G ? G.total(def, j) : num(j.labor);
    var cost = G ? G.cost(def, j) : 0;
    var I = G ? G.inv(def, j) : { gross: price };
    var gross = num(I && I.gross != null ? I.gross : price);
    var wEnd = null;
    if (j.warrantyFrom && j.warrantyMonths) {
      var d = new Date(j.warrantyFrom);
      d.setMonth(d.getMonth() + Number(j.warrantyMonths));
      wEnd = d.toISOString();
    }
    return { label: j.kind || j.name, price: gross, cost: cost, paid: num(j.paid), rest: Math.max(0, gross - num(j.paid)),
      stage: j.stage, closed: j.stage === closedStage(def), due: j.due || null, warrantyEnds: wEnd, def: typeId };
  }

  /* كل الشغل: صف واحد لكل شغلة في كل الأنواع المسموح بها */
  function jobs() {
    var out = [], uni = all();
    Object.keys(uni).forEach(function (id) {
      var rec = uni[id] || {};
      if (!canType(id, 'view')) return;
      var def = window.QTypes ? window.QTypes.get(id) : null;
      var typeName = def ? def.name : (id);
      var terms = def ? def.terms : { job: 'شغلة', jobPlural: 'شغلات' };
      var whType = def ? (def.whType || 'خدمة') : 'خدمة';
      var costOk = canType(id, 'cost');
      var list = [];
      if (rec.legacy) {
        var L = rec.legacy;
        var arr = L.jobs || L.projects || [];
        var conv = LEG[id];
        arr.forEach(function (raw) {
          var row = conv ? conv(raw) : { label: raw.kind || raw.name, price: num(raw.labor), cost: 0, paid: num(raw.paid), rest: 0, stage: raw.stage, closed: false, due: raw.due || null, warrantyEnds: null };
          list.push(row);
        });
      } else {
        (rec.jobs || []).forEach(function (j) {
          var r = generic(id, def || { stages: [], billing: {}, cost: {} }, j);
          r.assignedTo = j.assignedTo || null;
          list.push(r);
        });
      }
      var me = (window.QSec && window.QSec.me) ? window.QSec.me() : { role: 'owner', name: '' };
      list.forEach(function (r) {
        /* الفني: شغلاته المسندة بس (والمش مسندة عشان ماتضيعش) */
        if (me.role === 'technician' && r.assignedTo && r.assignedTo.name && r.assignedTo.name !== me.name) return;
        out.push({ typeId: id, typeName: typeName, terms: terms, whType: whType,
          assignedTo: r.assignedTo || null,
          id: '', label: r.label || '—', client: '', phone: '', stage: r.stage || '', closed: !!r.closed,
          price: r.price || 0, cost: costOk ? (r.cost || 0) : null, costHidden: !costOk,
          paid: r.paid || 0, rest: r.rest || 0, due: r.due || null, warrantyEnds: r.warrantyEnds || null,
          late: !r.closed && r.due ? String(r.due).slice(0, 10) < today() : false });
      });
    });
    return out;
  }

  /* تجميع واحد: مفتوح/متأخر/مستحق + فلوس + نوع العملية للضريبة */
  function totals() {
    var list = jobs(), t = { count: 0, open: 0, late: 0, due: 0, price: 0, paid: 0, cost: 0, costHidden: 0,
      byType: {}, byWh: {}, warrantySoon: 0 };
    var soon = Date.now() + 30 * 86400000;
    list.forEach(function (j) {
      t.count++;
      if (!j.closed) { t.open++; t.due += j.rest; }
      if (j.late) t.late++;
      t.price += j.price; t.paid += j.paid;
      if (j.cost == null) t.costHidden++; else t.cost += j.cost;
      var bt = t.byType[j.typeId] || (t.byType[j.typeId] = { name: j.typeName, count: 0, open: 0, late: 0, due: 0, price: 0 });
      bt.count++; if (!j.closed) { bt.open++; bt.due += j.rest; } if (j.late) bt.late++; bt.price += j.price;
      var bw = t.byWh[j.whType] || (t.byWh[j.whType] = { count: 0, price: 0 });
      bw.count++; bw.price += j.price;
      if (j.warrantyEnds && new Date(j.warrantyEnds).getTime() <= soon && new Date(j.warrantyEnds).getTime() >= Date.now()) t.warrantySoon++;
    });
    /* تعويض التلف إيراد منفصل: بيزود الإيراد والهامش، بس مايتخلطش بإيراد الخدمة */
    t.damageRevenue = (window.QDeposit && window.QDeposit.damageTotal) ? window.QDeposit.damageTotal() : 0;
    t.margin = t.costHidden ? null : (t.price + t.damageRevenue - t.cost);
    /* التأمين المحجوز: التزام على المحل، مش إيراد ولا هامش */
    t.depositsHeld = (window.QDeposit && window.QDeposit.balanceAll) ? window.QDeposit.balanceAll() : 0;
    t.damageDeducted = (window.QDeposit && window.QDeposit.damageTotal) ? window.QDeposit.damageTotal() : 0;
    return t;
  }

  /* الضريبة وخصم المنبع لكل نوع عملية — من نفس أرقام الشاشات، مفيش حساب تاني */
  function taxByWhType() {
    var out = [];
    Object.keys(totals().byWh).forEach(function (wh) {
      var base = totals().byWh[wh].price;
      var inv = window.QEngine ? window.QEngine.invoice(base, { type: wh }) : null;
      out.push({ whType: wh, count: totals().byWh[wh].count, subtotal: inv ? inv.subtotal : base,
        vat: inv ? inv.vat : 0, wh: inv ? inv.wh : 0, net: inv ? inv.net : base, enabled: !!(inv && inv.enabled) });
    });
    var dm = (window.QDeposit && window.QDeposit.damageTotal) ? window.QDeposit.damageTotal() : 0;
    if (dm > 0) {
      var dinv = window.QEngine ? window.QEngine.invoice(dm, { type: 'خدمة' }) : null;
      out.push({ whType: 'تعويض تلف', count: 1, subtotal: dinv ? dinv.subtotal : dm, vat: dinv ? dinv.vat : 0,
        wh: dinv ? dinv.wh : 0, net: dinv ? dinv.net : dm, separate: true });
    }
    return out;
  }

  /* البحث بالعميل والموبايل والحقل النوعي */
  function search(q) {
    q = String(q || '').trim();
    if (!q) return [];
    var digits = q.replace(/\D/g, '');
    var uni = all(), hits = [];
    Object.keys(uni).forEach(function (id) {
      if (!canType(id, 'view')) return;
      var rec = uni[id] || {}, def = window.QTypes ? window.QTypes.get(id) : null;
      var arr = rec.legacy ? ((rec.legacy.jobs || rec.legacy.projects || [])) : (rec.jobs || []);
      arr.forEach(function (j) {
        var hay = [j.client, j.name, j.kind, j.phone, j.mobile, j.serial, j.address, JSON.stringify(j.custom || {})].join(' ');
        var phoneHay = String(j.phone || j.mobile || '').replace(/\D/g, '');
        var hit = hay.indexOf(q) > -1 || (digits.length >= 4 && phoneHay && phoneHay.indexOf(digits) > -1);
        if (hit) hits.push({ typeId: id, typeName: def ? def.name : id, label: j.kind || j.name || '—', client: j.client || j.name || '', stage: j.stage || '', rest: 0 });
      });
    });
    /* دفتر العملاء: اسم أو موبايل */
    try {
      var D = window.QD && window.QD.load ? window.QD.load() : null;
      ((D && D.customers) || []).forEach(function (c) {
        var nm = String(c.name || '');
        var ph = String(c.phone || c.mobile || '').replace(/\D/g, '');
        if (nm.indexOf(q) > -1 || (digits.length >= 4 && ph && ph.indexOf(digits) > -1)) {
          hits.push({ typeId: '', typeName: 'عميل', label: nm, client: c.phone || '', stage: 'من دفتر العملاء', rest: 0, customer: true });
        }
      });
    } catch (e) {}
    return hits.slice(0, 40);
  }

  /* تنبيهات محسوبة من قواعد التعريف: شغلة متأخرة بعد كام يوم، وضمان قرب يخلص قبلها بكام */
  function alerts() {
    var out = [], list = jobs(), now = Date.now();
    list.forEach(function (j) {
      var def = window.QTypes ? window.QTypes.get(j.typeId) : null;
      var rule = (def && def.alerts) || {};
      var lateAfter = Number(rule.lateAfterDays != null ? rule.lateAfterDays : 7);
      var warrBefore = Number(rule.warrantyDaysBefore != null ? rule.warrantyDaysBefore : 30);
      if (!j.closed && j.due) {
        var days = Math.floor((now - new Date(j.due).getTime()) / 86400000);
        if (days >= lateAfter) out.push({ kind: 'late', days: days, typeId: j.typeId, typeName: j.typeName, label: j.label,
          text: 'متأخرة ' + days + ' يوم — ' + j.typeName + ': ' + j.label });
      }
      if (j.warrantyEnds) {
        var w = Math.floor((new Date(j.warrantyEnds).getTime() - now) / 86400000);
        if (w >= 0 && w <= warrBefore) out.push({ kind: 'warranty', days: w, typeId: j.typeId, typeName: j.typeName, label: j.label,
          text: 'الضمان بيخلص بعد ' + w + ' يوم — ' + j.typeName + ': ' + j.label });
      }
    });
    return out.sort(function (a, b) { return b.days - a.days; });
  }

  window.QAll = { jobs: jobs, totals: totals, taxByWhType: taxByWhType, search: search, alerts: alerts, canType: canType };
})();
