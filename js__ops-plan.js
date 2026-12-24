/* QARAR — وحدة منفصلة: تخطيط إنتاج (BOM متعدد المستوى + خطوط/طاقة/تغييرات/تسلسل/أوامر إنتاج)
   وتخطيط مسارات توصيل (سعة عربية + نوافذ زمنية + ترتيب الأقرب + 2-opt بسيط).
   دوال نقية فقط: لا تخزين، لا DOM، لا تعديل على المدخلات.
   قاعدة أساسية: البيانات الناقصة تظهر ناقصة (missing / null) ولا تُخترع أبدًا —
   لا سرعة افتراضية، لا سعة افتراضية، لا زمن تجهيز/تغيير/خدمة افتراضي، والمخزون
   غير المُدخل = غير معروف (netQty = null) إلا لو المتصل صرّح inventoryComplete:true
   فغياب الصنف من المخزون معناه صفر بصريح اختياره.
   الحقول الاختيارية الغائبة (مثل scrapPct) تُذكر في notProvided مع بيان أثرها.
   الواجهة: window.QOpsPlan في المتصفح، وmodule.exports في Node للاختبار. */
(function () {
  'use strict';

  var VERSION = '1.0.0';
  var MAX_BOM_DEPTH = 20;

  /* ---------- أدوات عامة ---------- */

  // رقم من رقم أو نص (يقبل الأرقام العربية ٠-٩ والفاصلة العشرية ٫) — غير الرقمي = null لا صفر
  function toNum(v) {
    if (typeof v === 'number') return isFinite(v) ? v : null;
    if (typeof v === 'string') {
      var s = v.trim()
        .replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); })
        .replace(/٫/g, '.').replace(/\s+/g, '');
      if (!s) return null;
      var n = Number(s);
      return isFinite(n) ? n : null;
    }
    return null;
  }
  function firstNum() {
    for (var i = 0; i < arguments.length; i++) {
      var n = toNum(arguments[i]);
      if (n !== null) return n;
    }
    return null;
  }
  function r6(n) { return n === null || n === undefined ? null : Math.round(n * 1e6) / 1e6; }
  function isObj(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
  function idOf(o) {
    if (!isObj(o)) return null;
    var v = o.id !== undefined ? o.id : (o.itemId !== undefined ? o.itemId : o.productId);
    return v === undefined || v === null || v === '' ? null : String(v);
  }
  // وقت: رقم = دقائق، أو "HH:MM" = دقائق من منتصف الليل. غير ذلك = null
  function parseClock(v) {
    var n = toNum(v);
    if (n !== null) return n;
    if (typeof v === 'string') {
      var m = v.trim().match(/^(\d{1,2}):(\d{2})$/);
      if (m) {
        var h = Number(m[1]), mi = Number(m[2]);
        if (h <= 48 && mi < 60) return h * 60 + mi;
      }
    }
    return null;
  }
  function formatClock(min) {
    if (min === null || min === undefined || !isFinite(min)) return null;
    var t = Math.round(min);
    var h = Math.floor(t / 60), mi = t - h * 60;
    return (h < 10 ? '0' : '') + h + ':' + (mi < 10 ? '0' : '') + mi;
  }
  function addMissing(list, field, ref, reason) {
    var key = field + '|' + (ref || '');
    for (var i = 0; i < list.length; i++) if (list[i]._key === key) return;
    list.push({ _key: key, field: field, ref: ref || null, reason: reason });
  }
  function cleanMissing(list) {
    return list.map(function (m) { return { field: m.field, ref: m.ref, reason: m.reason }; });
  }
  function addNotProvided(list, field, ref, effect) {
    var key = field + '|' + (ref || '');
    for (var i = 0; i < list.length; i++) if (list[i]._key === key) return;
    list.push({ _key: key, field: field, ref: ref || null, effect: effect });
  }
  function cleanNotProvided(list) {
    return list.map(function (m) { return { field: m.field, ref: m.ref, effect: m.effect }; });
  }

  /* ---------- BOM متعدد المستوى ---------- */

  // تطبيع boms: كائن {productId:[سطور]} أو {productId:{components:[...]}}
  // أو مصفوفة [{productId|id, components|lines|items:[...]}]
  function normalizeBoms(boms) {
    var map = {};
    if (Array.isArray(boms)) {
      boms.forEach(function (b) {
        var pid = idOf(b);
        if (pid) map[pid] = b.components || b.lines || b.items || [];
      });
    } else if (isObj(boms)) {
      Object.keys(boms).forEach(function (pid) {
        var v = boms[pid];
        map[String(pid)] = Array.isArray(v) ? v : (isObj(v) ? (v.components || v.lines || v.items || []) : []);
      });
    }
    return map;
  }
  // مخزون: كائن {itemId: qty} أو مصفوفة [{itemId|id, qtyOnHand|onHand|qty}]
  function normalizeInventory(inv) {
    var pool = {}, known = {};
    if (Array.isArray(inv)) {
      inv.forEach(function (e) {
        var id = idOf(e);
        var q = isObj(e) ? firstNum(e.qtyOnHand, e.onHand, e.qty) : null;
        if (id && q !== null) { pool[id] = q; known[id] = true; }
      });
    } else if (isObj(inv)) {
      Object.keys(inv).forEach(function (id) {
        var q = toNum(inv[id]);
        if (q !== null) { pool[String(id)] = q; known[String(id)] = true; }
      });
    }
    return { pool: pool, known: known };
  }

  /* قلب التفجير — pool مشترك حتى لا يُستهلك نفس المخزون مرتين عبر أوامر متعددة.
     الصافي: يُخصم المتاح من الاحتياج أولًا، ولا يتفجر للأبناء إلا الصافي المتبقي.
     مخزون غير معروف: الصافي null ويتفجر الإجمالي كاملًا (أسوأ حالة) مع تنبيه صريح. */
  function explodeCore(productId, qty, bomsMap, inv, inventoryComplete, ctx) {
    var reqs = {}; // itemId -> سجل
    function record(itemId, gross, net, level, path, unit) {
      var r = reqs[itemId];
      if (!r) {
        r = reqs[itemId] = {
          itemId: itemId, grossQty: 0, netQty: 0, netUnknown: false,
          level: level, maxLevel: level, unit: unit || null, unitConflict: false,
          hasBom: !!bomsMap[itemId], paths: []
        };
      }
      r.grossQty += gross;
      if (net === null) r.netUnknown = true; else r.netQty += net;
      if (level < r.level) r.level = level;
      if (level > r.maxLevel) r.maxLevel = level;
      if (unit) {
        if (r.unit && r.unit !== unit) r.unitConflict = true;
        else r.unit = unit;
      }
      if (r.paths.length < 5) r.paths.push(path.slice());
      return r;
    }
    // يخصم من المخزون ويرجع الصافي، أو null لو المخزون غير معروف
    function netOf(itemId, gross) {
      if (inv.known[itemId]) {
        var avail = Math.max(0, inv.pool[itemId] || 0);
        var used = Math.min(avail, gross);
        inv.pool[itemId] = avail - used;
        return gross - used;
      }
      if (inventoryComplete) return gross; // المتصل صرّح: الغائب = صفر
      addMissing(ctx.missing, 'inventory', itemId,
        'مخزون الصنف غير مُدخل: الصافي غير معروف، وفُجّر الإجمالي كاملًا كأسوأ حالة');
      return null;
    }
    function walk(itemId, gross, level, path, isTop, unit) {
      if (path.indexOf(itemId) !== -1) {
        ctx.cycles.push(path.concat(itemId));
        ctx.errors.push({ code: 'bom_cycle', ref: itemId, path: path.concat(itemId),
          reason: 'دورة في قائمة المواد: الصنف يظهر داخل نفسه' });
        return;
      }
      if (level > MAX_BOM_DEPTH) {
        ctx.errors.push({ code: 'bom_too_deep', ref: itemId,
          reason: 'تجاوز عمق BOM الحد الآمن (' + MAX_BOM_DEPTH + ') — توقف التفجير عند هذا الفرع' });
        return;
      }
      var expandQty;
      if (isTop) {
        expandQty = gross; // كمية الأمر المطلوب إنتاجها كاملة، لا خصم مخزون للمنتج نفسه
      } else {
        var net = netOf(itemId, gross);
        record(itemId, gross, net, level, path.concat(itemId), unit);
        expandQty = net === null ? gross : net;
      }
      var lines = bomsMap[itemId];
      if (!lines || !lines.length) return; // صنف مشترى/خامة: لا أبناء
      if (expandQty <= 0) return; // المخزون غطى الاحتياج: لا إنتاج ولا تفجير أعمق
      lines.forEach(function (line) {
        if (!isObj(line)) {
          addMissing(ctx.missing, 'bomLine', itemId, 'سطر BOM غير صالح داخل ' + itemId);
          return;
        }
        var cid = line.componentId !== undefined ? line.componentId
          : (line.itemId !== undefined ? line.itemId : line.id);
        if (cid === undefined || cid === null || cid === '') {
          addMissing(ctx.missing, 'componentId', itemId, 'سطر BOM بدون معرف مكوّن داخل ' + itemId);
          return;
        }
        cid = String(cid);
        var qtyPer = firstNum(line.qtyPer, line.quantityPer, line.qty);
        if (qtyPer === null || qtyPer <= 0) {
          addMissing(ctx.missing, 'qtyPer', cid,
            'كمية المكوّن لكل وحدة غير مُدخلة أو غير صالحة — تُرك هذا الفرع دون حساب');
          return;
        }
        var scrap = firstNum(line.scrapPct, line.scrapPercent);
        if (scrap === null) {
          addNotProvided(ctx.notProvided, 'scrapPct', cid,
            'نسبة الهالك غير مُدخلة: حُسبت الكمية بدون هالك');
          scrap = 0;
        } else if (scrap < 0) {
          addMissing(ctx.missing, 'scrapPct', cid, 'نسبة هالك سالبة غير صالحة — تُرك الفرع');
          return;
        }
        var unit2 = line.unit ? String(line.unit) : null;
        if (!unit2) addNotProvided(ctx.notProvided, 'unit', cid, 'وحدة المكوّن غير مُدخلة: تظهر null');
        var childGross = expandQty * qtyPer * (1 + scrap / 100);
        walk(cid, childGross, level + 1, path.concat(itemId), false, unit2);
      });
    }
    walk(String(productId), qty, 0, [], true, null);
    return reqs;
  }

  function finalizeReqs(reqs, invInitial, inventoryComplete) {
    var list = Object.keys(reqs).map(function (id) {
      var r = reqs[id];
      return {
        itemId: r.itemId,
        level: r.level,
        maxLevel: r.maxLevel,
        grossQty: r6(r.grossQty),
        onHand: invInitial.known[id] ? r6(invInitial.pool[id]) : (inventoryComplete ? 0 : null),
        netQty: r.netUnknown ? null : r6(r.netQty),
        hasBom: r.hasBom,
        unit: r.unit,
        unitConflict: r.unitConflict || undefined,
        paths: r.paths
      };
    });
    list.sort(function (a, b) {
      return a.level - b.level || (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0);
    });
    return list;
  }

  /* explodeBom({productId, qty, boms, inventory?, inventoryComplete?})
     -> {ok, complete, requirements[], toProduce[], toBuy[], unknownNet[], missing[], notProvided[], cycles[], errors[]}
     toProduce: وسيطات لها BOM وصافيها > 0 (تحتاج إنتاج). toBuy: خامات صافيها > 0 (تحتاج شراء).
     unknownNet: صافيها غير معروف لغياب المخزون — لا تُحسب شراءً ولا إنتاجًا مؤكدًا. */
  function explodeBom(input) {
    input = isObj(input) ? input : {};
    var missing = [], notProvided = [], errors = [], cycles = [];
    var productId = input.productId !== undefined && input.productId !== null && input.productId !== ''
      ? String(input.productId) : null;
    var qty = toNum(input.qty);
    if (!productId) addMissing(missing, 'productId', null, 'معرف المنتج غير مُدخل');
    if (qty === null || qty <= 0) addMissing(missing, 'qty', productId, 'كمية الإنتاج غير مُدخلة أو غير صالحة');
    if (!input.boms || (isObj(input.boms) && !Object.keys(input.boms).length) ||
        (Array.isArray(input.boms) && !input.boms.length)) {
      addMissing(missing, 'boms', productId, 'قوائم المواد (BOM) غير مُدخلة');
    }
    if (missing.length) {
      return { ok: false, complete: false, productId: productId, qty: qty,
        requirements: [], toProduce: [], toBuy: [], unknownNet: [],
        missing: cleanMissing(missing), notProvided: [], cycles: [], errors: errors };
    }
    var bomsMap = normalizeBoms(input.boms);
    if (!bomsMap[productId] || !bomsMap[productId].length) {
      addMissing(missing, 'boms', productId, 'لا توجد قائمة مواد لهذا المنتج — لا يمكن تفجيره');
      return { ok: false, complete: false, productId: productId, qty: qty,
        requirements: [], toProduce: [], toBuy: [], unknownNet: [],
        missing: cleanMissing(missing), notProvided: [], cycles: [], errors: errors };
    }
    var invInitial = normalizeInventory(input.inventory);
    var inv = { pool: Object.assign({}, invInitial.pool), known: Object.assign({}, invInitial.known) };
    var ctx = { missing: missing, notProvided: notProvided, errors: errors, cycles: cycles };
    var reqs = explodeCore(productId, qty, bomsMap, inv, !!input.inventoryComplete, ctx);
    var requirements = finalizeReqs(reqs, invInitial, !!input.inventoryComplete);
    requirements.forEach(function (r) {
      if (r.unitConflict) errors.push({ code: 'unit_conflict', ref: r.itemId,
        reason: 'وحدات متعارضة لنفس المكوّن في سطور BOM مختلفة' });
    });
    return {
      ok: errors.length === 0,
      complete: errors.length === 0 && missing.length === 0,
      productId: productId, qty: qty,
      requirements: requirements,
      toProduce: requirements.filter(function (r) { return r.hasBom && r.netQty !== null && r.netQty > 0; }),
      toBuy: requirements.filter(function (r) { return !r.hasBom && r.netQty !== null && r.netQty > 0; }),
      unknownNet: requirements.filter(function (r) { return r.netQty === null; }),
      missing: cleanMissing(missing),
      notProvided: cleanNotProvided(notProvided),
      cycles: cycles,
      errors: errors
    };
  }

  /* ---------- تخطيط الإنتاج: خطوط/طاقة/تغييرات/تسلسل/أوامر إنتاج ---------- */

  function normalizeRoutings(routings) {
    var map = {};
    if (Array.isArray(routings)) {
      routings.forEach(function (r) { var pid = idOf(r); if (pid) map[pid] = r; });
    } else if (isObj(routings)) {
      Object.keys(routings).forEach(function (pid) {
        if (isObj(routings[pid])) map[String(pid)] = routings[pid];
      });
    }
    return map;
  }
  function lineCapacity(line) {
    var cap = firstNum(line.availableMinutes, line.capacityMinutes);
    if (cap !== null) return cap > 0 ? cap : null;
    var s = parseClock(line.shiftStartMinute !== undefined ? line.shiftStartMinute : line.shiftStart);
    var e = parseClock(line.shiftEndMinute !== undefined ? line.shiftEndMinute : line.shiftEnd);
    if (s !== null && e !== null && e > s) return e - s;
    return null; // طاقة غير معروفة — لا تُخترع
  }
  // زمن تغيير بين عائلتين: مصفوفة {from:{to:min}} أو {"from>to":min} أو قيمة ثابتة
  function changeoverLookup(matrix, flat, from, to) {
    if (isObj(matrix)) {
      if (isObj(matrix[from])) {
        var v = toNum(matrix[from][to]);
        if (v !== null) return v;
      }
      var keys = [from + '>' + to, from + '->' + to, from + '|' + to];
      for (var i = 0; i < keys.length; i++) {
        var v2 = toNum(matrix[keys[i]]);
        if (v2 !== null) return v2;
      }
    }
    var f = toNum(flat);
    return f !== null && f >= 0 ? f : null;
  }

  /* planProduction({
       orders: [{id, productId, qty, priority?, dueAt?|dueMinute?|dueTime?,
                 lineId?|eligibleLineIds?, minutesPerUnit?|unitsPerHour?, setupMinutes?, family?}],
       lines:  [{id, name?, availableMinutes?|capacityMinutes?|shiftStart+shiftEnd,
                 setupMinutes?, changeoverMinutes?|changeovers?, productIds?, availableFromMinute?}],
       routings?: {productId:{lineId?|eligibleLineIds?, minutesPerUnit?|unitsPerHour?, setupMinutes?, family?}},
       changeovers?: مصفوفة عامة, changeoverMinutes?: ثابت عام,
       startAt?: ISO, startTime?: "HH:MM", allowAnyLine?: bool, allowOvertime?: bool,
       explodeMaterials?: bool, boms?, inventory?, inventoryComplete?
     })
     التسلسل: أولوية أصغر أولًا، ثم استحقاق أبكر، ثم ترتيب الإدخال (حتمي).
     كل أمر يوضع في نهاية الخط المؤهل صاحب أبكر إنهاء. family الافتراضية = productId نفسه
     (هوية لا بيانات مخترعة): منتجان مختلفان = تغيير يحتاج زمنه مُدخلًا، أو ادّهما نفس family،
     أو changeoverMinutes:0 صراحة. أول أمر على الخط: لا تغيير (التجهيز يغطيه).
     الأزمنة نسبية بالدقائق من بداية الخطة؛ startAt يحوّلها لتواريخ، وغيابه = startAt/finishAt null.
     طاقة خط غير مُدخلة: يُجدول عليه لكن utilization/remaining = null والخطة غير مكتملة.
     أهلية خط غير مُدخلة لأي أمر: لا يُجدول (لا نفترض أن كل خط يصنع كل شيء)
     إلا بتصريح allowAnyLine:true أو lines[].productIds. */
  function planProduction(input) {
    input = isObj(input) ? input : {};
    var missing = [], notProvided = [], errors = [];
    var ordersIn = Array.isArray(input.orders) ? input.orders : null;
    var linesIn = Array.isArray(input.lines) ? input.lines : null;
    if (!ordersIn) addMissing(missing, 'orders', null, 'أوامر الإنتاج غير مُدخلة');
    if (!linesIn || !linesIn.length) addMissing(missing, 'lines', null, 'خطوط الإنتاج غير مُدخلة');
    if (missing.length) {
      return { ok: false, complete: false, productionOrders: [], unscheduled: [], lines: [],
        materials: null, missing: cleanMissing(missing), notProvided: [], errors: errors,
        summary: { scheduled: 0, unscheduled: 0, totalLoadMinutes: 0 } };
    }
    var routings = normalizeRoutings(input.routings);
    var startEpoch = null;
    if (input.startAt) {
      var t = Date.parse(input.startAt);
      if (isFinite(t)) startEpoch = t;
      else addMissing(missing, 'startAt', null, 'تاريخ بداية الخطة غير صالح — الأزمنة نسبية فقط');
    }
    var startClock = parseClock(input.startTime); // دقيقة من منتصف الليل لربط dueTime/shift

    var lineStates = [];
    var lineById = {};
    linesIn.forEach(function (line, idx) {
      var lid = idOf(line);
      if (!lid) { addMissing(missing, 'lineId', 'lines[' + idx + ']', 'خط بدون معرف — تُرك'); return; }
      if (lineById[lid]) { errors.push({ code: 'duplicate_line', ref: lid, reason: 'معرف خط مكرر — تُرك الثاني' }); return; }
      var cap = lineCapacity(line);
      var offset = firstNum(line.availableFromMinute);
      if (offset === null) {
        var shiftStart = parseClock(line.shiftStartMinute !== undefined ? line.shiftStartMinute : line.shiftStart);
        offset = (shiftStart !== null && startClock !== null) ? Math.max(0, shiftStart - startClock) : 0;
      }
      var st = { line: line, id: lid, name: line.name ? String(line.name) : null,
        capacity: cap, offset: offset, cursor: offset, lastFamily: null,
        load: 0, setupTotal: 0, runTotal: 0, changeoverTotal: 0, seq: [], orderIndex: idx };
      lineStates.push(st);
      lineById[lid] = st;
    });

    // تجهيز الأوامر وحل بياناتها من الأمر نفسه ثم routing المنتج
    var prepared = ordersIn.map(function (o, idx) {
      o = isObj(o) ? o : {};
      var pid = o.productId !== undefined && o.productId !== null && o.productId !== '' ? String(o.productId) : null;
      var routing = pid && routings[pid] ? routings[pid] : {};
      var mpu = firstNum(o.minutesPerUnit, routing.minutesPerUnit);
      if (mpu === null) {
        var uph = firstNum(o.unitsPerHour, routing.unitsPerHour);
        if (uph !== null && uph > 0) mpu = 60 / uph;
      }
      var dueMinute = firstNum(o.dueMinute);
      if (dueMinute === null && o.dueAt && startEpoch !== null) {
        var dt = Date.parse(o.dueAt);
        if (isFinite(dt)) dueMinute = (dt - startEpoch) / 60000;
      }
      if (dueMinute === null) {
        var dueClock = parseClock(o.dueTime);
        if (dueClock !== null && startClock !== null) dueMinute = dueClock - startClock;
        else if (dueClock !== null) {
          addMissing(missing, 'startTime', o.id !== undefined && o.id !== null ? String(o.id) : ('orders[' + idx + ']'),
            'للأمر وقت استحقاق (dueTime) لكن وقت بداية الخطة (startTime) غير مُدخل: التأخير غير قابل للحساب');
        }
      }
      var eligible = null;
      var eligRaw = o.eligibleLineIds || routing.eligibleLineIds ||
        (o.lineId !== undefined ? [o.lineId] : (routing.lineId !== undefined ? [routing.lineId] : null));
      if (Array.isArray(eligRaw) && eligRaw.length) eligible = eligRaw.map(String);
      else if (pid && lineStates.some(function (st) {
        return Array.isArray(st.line.productIds) && st.line.productIds.map(String).indexOf(pid) !== -1;
      })) {
        eligible = lineStates.filter(function (st) {
          return Array.isArray(st.line.productIds) && st.line.productIds.map(String).indexOf(pid) !== -1;
        }).map(function (st) { return st.id; });
      } else if (input.allowAnyLine) eligible = lineStates.map(function (st) { return st.id; });
      return {
        raw: o, index: idx,
        id: o.id !== undefined && o.id !== null && o.id !== '' ? String(o.id) : null,
        productId: pid, qty: toNum(o.qty),
        priority: firstNum(o.priority),
        dueMinute: dueMinute,
        dueAt: o.dueAt || null,
        minutesPerUnit: mpu,
        setup: firstNum(o.setupMinutes, routing.setupMinutes),
        family: o.family !== undefined && o.family !== null ? String(o.family)
          : (routing.family !== undefined && routing.family !== null ? String(routing.family) : pid),
        eligible: eligible
      };
    });

    var sorted = prepared.slice().sort(function (a, b) {
      var pa = a.priority === null ? Infinity : a.priority;
      var pb = b.priority === null ? Infinity : b.priority;
      if (pa !== pb) return pa - pb;
      var da = a.dueMinute === null ? Infinity : a.dueMinute;
      var db = b.dueMinute === null ? Infinity : b.dueMinute;
      if (da !== db) return da - db;
      return a.index - b.index;
    });

    var productionOrders = [], unscheduled = [];

    sorted.forEach(function (ord) {
      var ref = ord.id || ('orders[' + ord.index + ']');
      function fail(reason, detail) {
        unscheduled.push({ orderId: ord.id, productId: ord.productId, qty: ord.qty,
          reason: reason, detail: detail || null });
      }
      if (!ord.id) addMissing(missing, 'orderId', ref, 'أمر إنتاج بدون معرف');
      if (!ord.productId) { addMissing(missing, 'productId', ref, 'أمر بدون منتج'); return fail('missing_product'); }
      if (ord.qty === null || ord.qty <= 0) {
        addMissing(missing, 'qty', ref, 'كمية الأمر غير مُدخلة أو غير صالحة'); return fail('missing_qty');
      }
      if (ord.minutesPerUnit === null || ord.minutesPerUnit <= 0) {
        addMissing(missing, 'minutesPerUnit', ref,
          'زمن إنتاج الوحدة غير مُدخل (minutesPerUnit أو unitsPerHour في الأمر أو routing) — لا يُخترع');
        return fail('missing_rate');
      }
      if (!ord.eligible || !ord.eligible.length) {
        addMissing(missing, 'eligibleLineIds', ref,
          'الخطوط المؤهلة لهذا الأمر غير مُدخلة — لا نفترض أن كل خط يصنعه (أو صرّح allowAnyLine)');
        return fail('missing_eligibility');
      }
      var runMinutes = ord.qty * ord.minutesPerUnit;
      var candidates = [], rejections = [];
      ord.eligible.forEach(function (lid) {
        var st = lineById[lid];
        if (!st) { rejections.push({ lineId: lid, reason: 'unknown_line' }); return; }
        var setup = ord.setup !== null ? ord.setup : firstNum(st.line.setupMinutes);
        if (setup === null || setup < 0) {
          rejections.push({ lineId: lid, reason: 'missing_setup',
            detail: 'زمن التجهيز غير مُدخل للأمر ولا routing ولا الخط' });
          return;
        }
        var changeover = 0;
        if (st.lastFamily !== null && st.lastFamily !== ord.family) {
          var co = changeoverLookup(
            st.line.changeovers !== undefined ? st.line.changeovers : input.changeovers,
            st.line.changeoverMinutes !== undefined ? st.line.changeoverMinutes : input.changeoverMinutes,
            st.lastFamily, ord.family);
          if (co === null) {
            rejections.push({ lineId: lid, reason: 'missing_changeover',
              detail: 'زمن التغيير من "' + st.lastFamily + '" إلى "' + ord.family + '" غير مُدخل' });
            return;
          }
          changeover = co;
        }
        var total = changeover + setup + runMinutes;
        var finish = st.cursor + total;
        var remaining = st.capacity === null ? null : st.capacity - (st.cursor - st.offset);
        if (st.capacity !== null && finish - st.offset > st.capacity && !input.allowOvertime) {
          rejections.push({ lineId: lid, reason: 'capacity',
            neededMinutes: r6(total), remainingMinutes: r6(Math.max(0, remaining)) });
          return;
        }
        candidates.push({ st: st, setup: setup, changeover: changeover, total: total, finish: finish });
      });
      if (!candidates.length) {
        var reasons = rejections.map(function (x) { return x.reason; });
        if (reasons.indexOf('missing_setup') !== -1 && reasons.every(function (x) { return x === 'missing_setup' || x === 'unknown_line'; })) {
          addMissing(missing, 'setupMinutes', ref, 'زمن التجهيز غير مُدخل — لا يُفترض صفرًا');
        }
        if (reasons.indexOf('missing_changeover') !== -1 && reasons.every(function (x) { return x === 'missing_changeover' || x === 'unknown_line'; })) {
          addMissing(missing, 'changeoverMinutes', ref, 'زمن تغيير العائلة غير مُدخل لأي خط مؤهل متاح');
        }
        return fail(reasons.indexOf('capacity') !== -1 && reasons.every(function (x) { return x === 'capacity'; })
          ? 'capacity' : 'no_feasible_line', rejections);
      }
      candidates.sort(function (a, b) {
        return a.finish - b.finish || a.st.load - b.st.load || a.st.orderIndex - b.st.orderIndex;
      });
      var pick = candidates[0], st = pick.st;
      var startMinute = st.cursor;
      var overtime = st.capacity === null ? null
        : Math.max(0, pick.finish - st.offset - st.capacity);
      if (st.capacity === null) {
        addMissing(missing, 'capacityMinutes', st.id,
          'طاقة الخط غير مُدخلة: جُدول عليه لكن نسبة التحميل والمتبقي غير معروفين');
      }
      if (ord.dueAt && ord.dueMinute === null) {
        addMissing(missing, 'startAt', ref,
          'للأمر تاريخ استحقاق لكن بداية الخطة غير مُدخلة: التأخير غير قابل للحساب');
      }
      var po = {
        orderId: ord.id, productId: ord.productId, qty: ord.qty,
        lineId: st.id, sequence: st.seq.length + 1, family: ord.family,
        setupMinutes: r6(pick.setup), changeoverMinutes: r6(pick.changeover),
        runMinutes: r6(runMinutes), totalMinutes: r6(pick.total),
        startMinute: r6(startMinute), finishMinute: r6(pick.finish),
        startAt: startEpoch === null ? null : new Date(startEpoch + startMinute * 60000).toISOString(),
        finishAt: startEpoch === null ? null : new Date(startEpoch + pick.finish * 60000).toISOString(),
        dueAt: ord.dueAt, dueMinute: ord.dueMinute === null ? null : r6(ord.dueMinute),
        lateMinutes: ord.dueMinute === null ? null : r6(Math.max(0, pick.finish - ord.dueMinute)),
        overtimeMinutes: overtime === null ? null : r6(overtime)
      };
      productionOrders.push(po);
      st.seq.push(po);
      st.cursor = pick.finish;
      st.load += pick.total;
      st.setupTotal += pick.setup;
      st.runTotal += runMinutes;
      st.changeoverTotal += pick.changeover;
      st.lastFamily = ord.family;
    });

    // مواد الأوامر المجدولة فقط، بمخزون مشترك يُستهلك مرة واحدة عبر الأوامر
    var materials = null;
    if (input.explodeMaterials) {
      if (!input.boms) {
        addMissing(missing, 'boms', null, 'طُلب تفجير المواد لكن قوائم BOM غير مُدخلة');
      } else {
        var bomsMap = normalizeBoms(input.boms);
        var invInitial = normalizeInventory(input.inventory);
        var inv = { pool: Object.assign({}, invInitial.pool), known: Object.assign({}, invInitial.known) };
        var agg = {};
        productionOrders.forEach(function (po) {
          if (!bomsMap[po.productId] || !bomsMap[po.productId].length) {
            addMissing(missing, 'boms', po.productId, 'لا قائمة مواد لهذا المنتج — مواده غير محسوبة');
            return;
          }
          var ctx = { missing: missing, notProvided: notProvided, errors: errors, cycles: [] };
          var reqs = explodeCore(po.productId, po.qty, bomsMap, inv, !!input.inventoryComplete, ctx);
          Object.keys(reqs).forEach(function (id) {
            var r = reqs[id];
            if (!agg[id]) agg[id] = { itemId: id, grossQty: 0, netQty: 0, netUnknown: false,
              level: r.level, maxLevel: r.maxLevel, unit: r.unit, hasBom: r.hasBom, paths: [] };
            var a = agg[id];
            a.grossQty += r.grossQty;
            if (r.netUnknown) a.netUnknown = true; else a.netQty += r.netQty;
            if (r.level < a.level) a.level = r.level;
            if (r.maxLevel > a.maxLevel) a.maxLevel = r.maxLevel;
            if (!a.unit && r.unit) a.unit = r.unit;
          });
        });
        var matList = finalizeReqs(agg, invInitial, !!input.inventoryComplete);
        materials = {
          scope: 'scheduled_orders_only',
          requirements: matList,
          toProduce: matList.filter(function (r) { return r.hasBom && r.netQty !== null && r.netQty > 0; }),
          toBuy: matList.filter(function (r) { return !r.hasBom && r.netQty !== null && r.netQty > 0; }),
          unknownNet: matList.filter(function (r) { return r.netQty === null; })
        };
      }
    }

    var linesOut = lineStates.map(function (st) {
      return {
        lineId: st.id, name: st.name,
        capacityMinutes: st.capacity === null ? null : r6(st.capacity),
        loadMinutes: r6(st.load),
        setupMinutes: r6(st.setupTotal), runMinutes: r6(st.runTotal),
        changeoverMinutes: r6(st.changeoverTotal),
        remainingMinutes: st.capacity === null ? null : r6(st.capacity - st.load),
        utilizationPct: st.capacity === null || st.capacity <= 0 ? null : r6(st.load / st.capacity * 100),
        overtimeMinutes: st.capacity === null ? null : r6(Math.max(0, st.load - st.capacity)),
        orderCount: st.seq.length,
        sequence: st.seq.map(function (po) { return po.orderId; })
      };
    });

    return {
      ok: errors.length === 0,
      complete: errors.length === 0 && missing.length === 0 && unscheduled.length === 0,
      productionOrders: productionOrders,
      unscheduled: unscheduled,
      lines: linesOut,
      materials: materials,
      missing: cleanMissing(missing),
      notProvided: cleanNotProvided(notProvided),
      errors: errors,
      summary: {
        scheduled: productionOrders.length,
        unscheduled: unscheduled.length,
        totalLoadMinutes: r6(lineStates.reduce(function (s, st) { return s + st.load; }, 0)),
        lateOrders: productionOrders.filter(function (po) { return po.lateMinutes !== null && po.lateMinutes > 0; }).length
      }
    };
  }

  /* ---------- مسارات التوصيل ---------- */

  function coordsOf(p) {
    if (!isObj(p)) return null;
    var lat = firstNum(p.lat, p.latitude), lng = firstNum(p.lng, p.lon, p.longitude);
    if (lat !== null && lng !== null) {
      if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return { invalid: true };
      return { kind: 'geo', lat: lat, lng: lng };
    }
    var x = toNum(p.x), y = toNum(p.y);
    if (x !== null && y !== null) return { kind: 'xy', x: x, y: y };
    return null;
  }
  function haversineKm(a, b) {
    var R = 6371, rad = Math.PI / 180;
    var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
    var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
  }
  function distanceBetween(a, b) {
    if (!a || !b || a.kind !== b.kind) return null;
    if (a.kind === 'geo') return haversineKm(a, b);
    var dx = b.x - a.x, dy = b.y - a.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /* تقييم مسار بترتيب معطى: مسافة + وصول/انتظار/تأخير لكل محطة.
     أي زمن لا يمكن حسابه (لا سرعة، لا بداية، خدمة محطة سابقة ناقصة) يبقى null صراحة. */
  function evaluateRoute(stops, depotCoord, opts) {
    var legs = [], totalDist = 0, prev = depotCoord;
    var clock = opts.startMinute; // دقيقة مغادرة النقطة الحالية، أو null لو غير معروفة
    var knownLate = false, violations = [], serviceTotal = 0, serviceUnknown = false;
    stops.forEach(function (stop, i) {
      var dist = distanceBetween(prev, stop.coord);
      totalDist += dist || 0;
      var travel = (dist !== null && opts.speedPerHour) ? dist / opts.speedPerHour * 60 : null;
      var arrival = (clock !== null && travel !== null) ? clock + travel : null;
      var wait = null, late = null, serviceStart = arrival;
      if (arrival !== null && stop.windowStart !== null && arrival < stop.windowStart) {
        wait = stop.windowStart - arrival;
        serviceStart = stop.windowStart;
      } else if (arrival !== null) wait = 0;
      if (arrival !== null && stop.windowEnd !== null) {
        late = Math.max(0, arrival - stop.windowEnd);
        if (late > 0) {
          knownLate = true;
          violations.push({ stopId: stop.id, code: 'late', lateMinutes: r6(late) });
        }
      }
      var departure = null;
      if (serviceStart !== null && stop.serviceMinutes !== null) departure = serviceStart + stop.serviceMinutes;
      if (stop.serviceMinutes === null) serviceUnknown = true; else serviceTotal += stop.serviceMinutes;
      legs.push({
        stopId: stop.id, sequence: i + 1,
        name: stop.name, address: stop.address,
        demand: stop.demand,
        distanceFromPrev: dist === null ? null : r6(dist),
        travelMinutes: travel === null ? null : r6(travel),
        arrivalMinute: arrival === null ? null : r6(arrival),
        arrivalTime: (arrival === null || !opts.clockBase) ? null : formatClock(arrival),
        windowStart: stop.windowStart, windowEnd: stop.windowEnd,
        waitMinutes: wait === null ? null : r6(wait),
        lateMinutes: late === null ? null : r6(late),
        serviceMinutes: stop.serviceMinutes,
        departureMinute: departure === null ? null : r6(departure),
        departureTime: (departure === null || !opts.clockBase) ? null : formatClock(departure)
      });
      prev = stop.coord;
      clock = departure;
    });
    var returnDist = 0, finish = clock;
    if (opts.returnToDepot && stops.length) {
      returnDist = distanceBetween(prev, depotCoord) || 0;
      totalDist += returnDist;
      if (clock !== null && opts.speedPerHour) finish = clock + returnDist / opts.speedPerHour * 60;
      else finish = null;
    }
    var shiftViolation = false;
    if (finish !== null && opts.shiftEnd !== null && finish > opts.shiftEnd) {
      shiftViolation = true;
      violations.push({ stopId: null, code: 'shift_end', lateMinutes: r6(finish - opts.shiftEnd) });
    }
    return {
      legs: legs, totalDistance: totalDist, returnDistance: returnDist,
      finishMinute: finish, knownLate: knownLate, shiftViolation: shiftViolation,
      violations: violations,
      serviceTotal: serviceUnknown ? null : serviceTotal
    };
  }

  /* 2-opt بسيط على ترتيب محطات: يقبل عكس أي مقطع يقلل المسافة ولا يُدخل
     تأخيرًا/تجاوز وردية معروفًا لم يكن موجودًا. السعة لا تتأثر بإعادة الترتيب. */
  function twoOpt(stops, depotCoord, opts) {
    var current = stops.slice();
    var best = evaluateRoute(current, depotCoord, opts);
    var improved = true, guard = 0;
    while (improved && guard++ < 100) {
      improved = false;
      for (var i = 0; i < current.length - 1 && !improved; i++) {
        for (var j = i + 1; j < current.length; j++) {
          var cand = current.slice(0, i)
            .concat(current.slice(i, j + 1).reverse(), current.slice(j + 1));
          var ev = evaluateRoute(cand, depotCoord, opts);
          var introducesViolation =
            ((ev.knownLate && !best.knownLate) || (ev.shiftViolation && !best.shiftViolation));
          if (ev.totalDistance < best.totalDistance - 1e-9 && !introducesViolation) {
            current = cand; best = ev; improved = true; break;
          }
        }
      }
    }
    return { stops: current, evaluation: best };
  }

  /* twoOptRoute(stops, depot, {returnToDepot?}) — تحسين مسافة فقط لترتيب جاهز، للاختبار/الاستخدام المباشر.
     stops/depot بإحداثيات lat/lng أو x/y. إحداثيات ناقصة = ok:false وmissing صريحة. */
  function twoOptRoute(stopsIn, depotIn, options) {
    options = isObj(options) ? options : {};
    var missing = [];
    var depotCoord = coordsOf(depotIn);
    if (!depotCoord || depotCoord.invalid) addMissing(missing, 'depotCoordinates', null, 'إحداثيات نقطة الانطلاق غير مُدخلة أو غير صالحة');
    var stops = [];
    (Array.isArray(stopsIn) ? stopsIn : []).forEach(function (s, i) {
      var c = coordsOf(s);
      var sid = isObj(s) && s.id !== undefined && s.id !== null ? String(s.id) : null;
      if (!c || c.invalid || (depotCoord && c.kind !== depotCoord.kind)) {
        addMissing(missing, 'coordinates', sid || ('stops[' + i + ']'), 'إحداثيات المحطة ناقصة أو لا تطابق نوع إحداثيات الانطلاق');
        return;
      }
      stops.push({ id: sid, coord: c, raw: s });
    });
    if (missing.length) {
      return { ok: false, order: [], stops: [], totalDistance: null,
        distanceUnit: depotCoord ? (depotCoord.kind === 'geo' ? 'km' : 'unit') : null,
        missing: cleanMissing(missing) };
    }
    var opts = { startMinute: null, speedPerHour: null, clockBase: false,
      returnToDepot: options.returnToDepot !== false, shiftEnd: null };
    stops.forEach(function (s) { s.windowStart = null; s.windowEnd = null; s.serviceMinutes = null; s.demand = null; s.name = null; s.address = null; });
    var before = evaluateRoute(stops, depotCoord, opts).totalDistance;
    var res = twoOpt(stops, depotCoord, opts);
    return {
      ok: true,
      order: res.stops.map(function (s) { return s.id; }),
      stops: res.stops.map(function (s) { return s.raw; }),
      totalDistance: r6(res.evaluation.totalDistance),
      distanceBefore: r6(before),
      distanceUnit: depotCoord.kind === 'geo' ? 'km' : 'unit',
      missing: []
    };
  }

  /* planDelivery({
       depot: {id?, lat,lng | x,y},
       stops: [{id, lat,lng | x,y, demand|load, windowStart?|windowStartMinute?,
                windowEnd?|windowEndMinute? ("HH:MM" أو دقائق من منتصف الليل),
                serviceMinutes?, name?, address?}],
       vehicles: [{id, capacity|maxLoad, shiftStart?|shiftStartMinute?, shiftEnd?|shiftEndMinute?, maxStops?}],
       startTime?: "HH:MM", startMinute?: رقم, speedKmh?|speedPerHour?,
       returnToDepot?: bool (افتراضي true كسياسة معلنة), allowLate?: bool (افتراضي false)
     })
     البناء: لكل عربية بالترتيب المُدخل، أقرب محطة تالية تتسع لها السعة ولا تتأخر
     عن نافذتها (إن أمكن التحقق)، ثم 2-opt. ما لا يتسع/لا يلحق يبقى unassigned بسبب صريح.
     سرعة غير مُدخلة: الترتيب بالمسافة فقط، وكل الأزمنة null، والنوافذ غير مُتحقق منها.
     خدمة محطة غير مُدخلة: مغادرتها وما بعدها زمنيًا null — لا تُفترض صفرًا.
     طلب محطة أو سعة عربية ناقصان: لا إسناد آمن، يظهران في missing/unassigned. */
  function planDelivery(input) {
    input = isObj(input) ? input : {};
    var missing = [], notProvided = [], errors = [];
    var depotCoord = coordsOf(input.depot);
    if (!depotCoord || depotCoord.invalid) {
      addMissing(missing, 'depotCoordinates', null, 'إحداثيات نقطة الانطلاق (depot) غير مُدخلة أو غير صالحة');
    }
    var stopsIn = Array.isArray(input.stops) ? input.stops : null;
    var vehiclesIn = Array.isArray(input.vehicles) ? input.vehicles : null;
    if (!stopsIn) addMissing(missing, 'stops', null, 'محطات التوصيل غير مُدخلة');
    if (!vehiclesIn || !vehiclesIn.length) addMissing(missing, 'vehicles', null, 'العربيات غير مُدخلة');
    if (missing.length) {
      return { ok: false, complete: false, routes: [], unassigned: [],
        missing: cleanMissing(missing), notProvided: [], errors: errors,
        summary: { assigned: 0, unassigned: 0, totalDistance: null, distanceUnit: null } };
    }
    var distanceUnit = depotCoord.kind === 'geo' ? 'km' : 'unit';
    var speed = firstNum(input.speedKmh, input.speedPerHour);
    if (speed !== null && speed <= 0) speed = null;
    var returnToDepot = input.returnToDepot !== false;
    var allowLate = !!input.allowLate;

    // عربيات صالحة للاستخدام: سعة معروفة شرط للإسناد الآمن
    var vehicles = [];
    vehiclesIn.forEach(function (v, idx) {
      v = isObj(v) ? v : {};
      var vid = v.id !== undefined && v.id !== null && v.id !== '' ? String(v.id) : null;
      var cap = firstNum(v.capacity, v.maxLoad, v.capacityDemand);
      if (!vid) { addMissing(missing, 'vehicleId', 'vehicles[' + idx + ']', 'عربية بدون معرف — تُركت'); return; }
      if (cap === null || cap <= 0) {
        addMissing(missing, 'vehicleCapacity', vid, 'سعة العربية غير مُدخلة — لا تُسند إليها محطات');
        return;
      }
      vehicles.push({
        id: vid, capacity: cap,
        shiftStart: parseClock(v.shiftStartMinute !== undefined ? v.shiftStartMinute : v.shiftStart),
        shiftEnd: parseClock(v.shiftEndMinute !== undefined ? v.shiftEndMinute : v.shiftEnd),
        maxStops: firstNum(v.maxStops)
      });
    });

    // قاعدة الزمن: startTime/startMinute، وإلا أبكر بداية وردية، وإلا نسبي من صفر
    // (النسبي صالح فقط بلا نوافذ/ورديات؛ معها وبدون بداية تصبح الأزمنة null)
    var startMinute = firstNum(input.startMinute);
    if (startMinute === null) startMinute = parseClock(input.startTime);
    var clockBase = startMinute !== null;
    if (!clockBase) {
      var shiftStarts = vehicles.map(function (v) { return v.shiftStart; }).filter(function (x) { return x !== null; });
      if (shiftStarts.length) { startMinute = Math.min.apply(null, shiftStarts); clockBase = true; }
    }

    var unassigned = [], stops = [], anyWindow = false;
    stopsIn.forEach(function (s, idx) {
      s = isObj(s) ? s : {};
      var sid = s.id !== undefined && s.id !== null && s.id !== '' ? String(s.id) : null;
      var ref = sid || ('stops[' + idx + ']');
      var coord = coordsOf(s);
      var demand = firstNum(s.demand, s.load);
      var wStart = parseClock(s.windowStartMinute !== undefined ? s.windowStartMinute : s.windowStart);
      var wEnd = parseClock(s.windowEndMinute !== undefined ? s.windowEndMinute : s.windowEnd);
      if (wStart !== null && wEnd !== null && wEnd < wStart) {
        errors.push({ code: 'invalid_window', ref: ref, reason: 'نهاية النافذة قبل بدايتها — عوملت النافذة كغير معروفة' });
        wStart = null; wEnd = null;
      }
      if (wStart !== null || wEnd !== null) anyWindow = true;
      var service = firstNum(s.serviceMinutes, s.service);
      if (service !== null && service < 0) service = null;
      if (!sid) addMissing(missing, 'stopId', ref, 'محطة بدون معرف');
      if (!coord || coord.invalid || coord.kind !== depotCoord.kind) {
        addMissing(missing, 'coordinates', ref, 'إحداثيات المحطة ناقصة أو غير صالحة أو لا تطابق نوع إحداثيات الانطلاق');
        unassigned.push({ stopId: sid, reason: 'missing_coordinates' });
        return;
      }
      if (demand === null || demand < 0) {
        addMissing(missing, 'demand', ref, 'حمل المحطة (demand) غير مُدخل — لا إسناد آمن دون معرفة السعة المستهلكة');
        unassigned.push({ stopId: sid, reason: 'missing_demand' });
        return;
      }
      if (service === null) {
        addMissing(missing, 'serviceMinutes', ref,
          'زمن خدمة المحطة غير مُدخل: مغادرتها وأزمنة ما بعدها غير معروفة (لا يُفترض صفرًا)');
      }
      stops.push({
        id: sid, coord: coord, demand: demand,
        windowStart: wStart, windowEnd: wEnd, serviceMinutes: service,
        name: s.name ? String(s.name) : null,
        address: s.address ? String(s.address) : null,
        index: idx
      });
    });

    if ((anyWindow || vehicles.some(function (v) { return v.shiftEnd !== null; })) && speed === null) {
      addMissing(missing, 'speedKmh', null,
        'السرعة غير مُدخلة: النوافذ الزمنية ونهاية الوردية غير قابلة للتحقق، والترتيب بالمسافة فقط');
    } else if (speed === null) {
      addNotProvided(notProvided, 'speedKmh', null, 'السرعة غير مُدخلة: أزمنة السفر والوصول null، والترتيب بالمسافة فقط');
    }
    var anyShiftEnd = vehicles.some(function (v) { return v.shiftEnd !== null; });
    var timeKnown = clockBase || (!anyWindow && !anyShiftEnd);
    if ((anyWindow || anyShiftEnd) && !clockBase) {
      addMissing(missing, 'startTime', null,
        'توجد نوافذ زمنية أو نهاية وردية لكن وقت بداية المسار غير مُدخل: الوصول والانتظار والتأخير غير قابلة للحساب');
    }
    var baseStart = clockBase ? startMinute : (timeKnown ? 0 : null);

    var remaining = stops.slice();
    var rejectReasons = {}; // stopId -> {reason:true}
    function noteReject(stop, reason) {
      var k = stop.id || ('idx' + stop.index);
      if (!rejectReasons[k]) rejectReasons[k] = {};
      rejectReasons[k][reason] = true;
    }
    var routes = [];

    vehicles.forEach(function (vehicle) {
      if (!remaining.length) return;
      var vStart = baseStart;
      if (vStart !== null && clockBase && vehicle.shiftStart !== null) {
        vStart = Math.max(vStart, vehicle.shiftStart);
      }
      var routeStops = [], load = 0, current = depotCoord, clock = vStart;
      while (remaining.length) {
        if (vehicle.maxStops !== null && routeStops.length >= vehicle.maxStops) {
          remaining.forEach(function (s) { noteReject(s, 'max_stops'); });
          break;
        }
        var bestPick = null, bestLatePick = null;
        remaining.forEach(function (stop) {
          if (load + stop.demand > vehicle.capacity) { noteReject(stop, 'capacity'); return; }
          var dist = distanceBetween(current, stop.coord);
          var travel = speed ? dist / speed * 60 : null;
          var arrival = (clock !== null && travel !== null) ? clock + travel : null;
          var late = arrival !== null && stop.windowEnd !== null && arrival > stop.windowEnd;
          var shiftBreach = false;
          if (arrival !== null && vehicle.shiftEnd !== null && stop.serviceMinutes !== null && speed) {
            var svcStart = stop.windowStart !== null ? Math.max(arrival, stop.windowStart) : arrival;
            var back = returnToDepot ? distanceBetween(stop.coord, depotCoord) / speed * 60 : 0;
            shiftBreach = svcStart + stop.serviceMinutes + back > vehicle.shiftEnd;
          }
          var cand = { stop: stop, dist: dist, arrival: arrival };
          function nearer(a, b) {
            if (!b) return true;
            if (a.dist !== b.dist) return a.dist < b.dist;
            var wa = a.stop.windowEnd === null ? Infinity : a.stop.windowEnd;
            var wb = b.stop.windowEnd === null ? Infinity : b.stop.windowEnd;
            if (wa !== wb) return wa < wb;
            return String(a.stop.id) < String(b.stop.id);
          }
          if (!late && !shiftBreach) { if (nearer(cand, bestPick)) bestPick = cand; }
          else {
            noteReject(stop, late ? 'time_window' : 'shift_end');
            if (nearer(cand, bestLatePick)) bestLatePick = cand;
          }
        });
        var pick = bestPick || (allowLate ? bestLatePick : null);
        if (!pick) break; // لا محطة ممكنة لهذه العربية: تُغلق وننتقل للتالية
        routeStops.push(pick.stop);
        load += pick.stop.demand;
        remaining = remaining.filter(function (s) { return s !== pick.stop; });
        // تحديث ساعة البناء (قد تصبح null لو خدمة/سرعة ناقصة — تبقى null بصدق)
        if (pick.arrival !== null && pick.stop.serviceMinutes !== null) {
          var svcStart2 = pick.stop.windowStart !== null
            ? Math.max(pick.arrival, pick.stop.windowStart) : pick.arrival;
          clock = svcStart2 + pick.stop.serviceMinutes;
        } else clock = null;
        current = pick.stop.coord;
      }
      if (!routeStops.length) return;
      var opts = { startMinute: vStart, speedPerHour: speed, clockBase: clockBase,
        returnToDepot: returnToDepot, shiftEnd: vehicle.shiftEnd };
      var improved = twoOpt(routeStops, depotCoord, opts);
      var ev = improved.evaluation;
      var cumLoad = 0;
      ev.legs.forEach(function (leg) { cumLoad += leg.demand; leg.cumulativeLoad = r6(cumLoad); });
      routes.push({
        vehicleId: vehicle.id,
        stops: ev.legs,
        stopCount: ev.legs.length,
        load: r6(load), capacity: vehicle.capacity,
        utilizationPct: r6(load / vehicle.capacity * 100),
        totalDistance: r6(ev.totalDistance),
        totalDistanceKm: distanceUnit === 'km' ? r6(ev.totalDistance) : null,
        distanceUnit: distanceUnit,
        returnDistance: r6(ev.returnDistance),
        travelMinutes: speed ? r6(ev.totalDistance / speed * 60) : null,
        serviceMinutes: ev.serviceTotal === null ? null : r6(ev.serviceTotal),
        startMinute: vStart === null ? null : r6(vStart),
        startTime: (vStart === null || !clockBase) ? null : formatClock(vStart),
        finishMinute: ev.finishMinute === null ? null : r6(ev.finishMinute),
        finishTime: (ev.finishMinute === null || !clockBase) ? null : formatClock(ev.finishMinute),
        violations: ev.violations
      });
    });

    var maxCap = vehicles.length ? Math.max.apply(null, vehicles.map(function (v) { return v.capacity; })) : null;
    remaining.forEach(function (stop) {
      var reasons = Object.keys(rejectReasons[stop.id || ('idx' + stop.index)] || {});
      var reason;
      if (!vehicles.length) reason = 'no_usable_vehicle';
      else if (maxCap !== null && stop.demand > maxCap) reason = 'exceeds_vehicle_capacity';
      else if (reasons.length === 1) reason = reasons[0];
      else reason = 'no_feasible_route';
      unassigned.push({ stopId: stop.id, reason: reason, reasons: reasons, demand: stop.demand });
    });

    var totalDistance = routes.reduce(function (s, r) { return s + r.totalDistance; }, 0);
    var hasViolations = routes.some(function (r) { return r.violations.length > 0; });
    return {
      ok: errors.length === 0,
      complete: errors.length === 0 && missing.length === 0 &&
        unassigned.length === 0 && !hasViolations,
      routes: routes,
      unassigned: unassigned,
      distanceUnit: distanceUnit,
      timeBase: clockBase ? 'clock' : (baseStart !== null ? 'relative' : 'unknown'),
      missing: cleanMissing(missing),
      notProvided: cleanNotProvided(notProvided),
      errors: errors,
      summary: {
        assigned: routes.reduce(function (s, r) { return s + r.stopCount; }, 0),
        unassigned: unassigned.length,
        vehiclesUsed: routes.length,
        totalDistance: r6(totalDistance),
        totalDistanceKm: distanceUnit === 'km' ? r6(totalDistance) : null,
        distanceUnit: distanceUnit
      }
    };
  }

  var api = {
    VERSION: VERSION,
    explodeBom: explodeBom,
    planProduction: planProduction,
    planDelivery: planDelivery,
    twoOptRoute: twoOptRoute,
    haversineKm: function (a, b) {
      var ca = coordsOf(a), cb = coordsOf(b);
      if (!ca || !cb || ca.kind !== 'geo' || cb.kind !== 'geo') return null;
      return r6(haversineKm(ca, cb));
    },
    formatClock: formatClock,
    parseClock: parseClock
  };
  if (typeof window !== 'undefined') window.QOpsPlan = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
