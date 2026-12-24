/* QARAR — حارس قفل الدفعات (QBatchGuard) — محلي بالكامل.
   القفل نفسه بيتسجل في QPowerOps (مفتاح qarar.powerops.v1: batchLocks)
   عند تجاوز حرارة أو قفل يدوي QC. الوحدة دي هي نقطة الفرض المركزية:
   أي خصم مخزون (بيع/صرف/تحويل/استهلاك/حجز/تسوية سالبة) لازم يعدّي على
   guard() قبل ما ينقص الرصيد، فالكمية المقفولة ما تتباعش ولا تتصرف
   ولا تتحول لحد إفراج جودة بصلاحية qc_release أو المالك (في QPowerOps).
   قواعد الحساب:
   - سطر من غير تشغيلة محددة: المتاح = الرصيد − مجموع كميات الدفعات
     المقفولة للصنف. قفل كميته مش معروفة (qty=null) = الصنف كله مقفول،
     لأن مفيش دليل إن أي جزء منه برّه الدفعة المقفولة.
   - سطر بتشغيلة محددة مقفولة: مرفوض كله. تشغيلة محددة مش مقفولة:
     مسموح لحد كمية التشغيلة دي لو معروفة (item.batches)، حتى لو
     تشغيلة تانية لنفس الصنف مقفولة.
   - المحاولة المرفوضة بتتسجل في سجل QPowerOps (batch.blocked) وبيتصعّد
     إشعار للمالك + مهمة QC (مرة كل ساعة لكل قفل/نوع، ضد الإزعاج).
   ترتيب التحميل: قبل js__retail.js (وبالتالي قبل pos/quick/pharmacy/
   stock-pro) — مفيش اعتماديات، بيقرأ نفس مفتاح التخزين مباشرة،
   والوحدات بتناديه وقت التنفيذ مش وقت التحميل.
   العقد: window.QBatchGuard في المتصفح، module.exports في Node،
   _setStorage للاختبار (نفس shim بتاع QPowerOps). */
(function (root) {
  'use strict';
  var KEY = 'qarar.powerops.v1';
  var KIND_T = {
    sell: 'بيع', sale: 'بيع', dispense: 'صرف', transfer: 'تحويل',
    consume: 'صرف/استهلاك', reserve: 'حجز', adjust: 'خصم/تسوية',
    issue: 'صرف', waste: 'هالك/إتلاف'
  };

  var storageOverride = null, mem = {};
  function storage() {
    if (storageOverride) return storageOverride;
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) {}
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; },
      setItem: function (k, v) { mem[k] = String(v); },
      removeItem: function (k) { delete mem[k]; }
    };
  }
  function _setStorage(shim) {
    if (shim === null || shim === undefined) { storageOverride = null; return { ok: true }; }
    if (!shim || typeof shim.getItem !== 'function' || typeof shim.setItem !== 'function' ||
        typeof shim.removeItem !== 'function') {
      return { ok: false, msg: 'التخزين البديل لازم يكون فيه getItem/setItem/removeItem' };
    }
    storageOverride = shim;
    return { ok: true };
  }
  function loadState() {
    try {
      var s = JSON.parse(storage().getItem(KEY) || 'null');
      return (s && typeof s === 'object') ? s : {};
    } catch (e) { return {}; }
  }
  function str(v) { return v == null ? '' : String(v).trim(); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function clone(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

  function locks() {
    var s = loadState();
    var list = Array.isArray(s.batchLocks) ? s.batchLocks : [];
    /* لو التخزين فاضي هنا بس QPowerOps شايف أقفال (shim مختلف في اختبار)، خد منه */
    if (!list.length && !storageOverride) {
      try {
        if (root.QPowerOps && root.QPowerOps.listBatchLocks) {
          list = root.QPowerOps.listBatchLocks({ status: 'locked' });
        }
      } catch (e) {}
    }
    return list.filter(function (l) { return l && l.status === 'locked'; });
  }

  /* مطابقة قفل بصنف: بالمعرّف أو SKU أولًا. بالاسم بس لما القفل مالوش
     معرّف، أو لما المستدعي مخزونه مفتاحه الاسم أصلًا (matchByName: QStock)،
     أو اسم+تشغيلة مع بعض (الصيدلية: مخزون دفعات منفصل عن QD). */
  function lockMatchesItem(lock, ref) {
    var id = str(ref.itemId || ref.id), sku = str(ref.sku), name = str(ref.name || ref.itemName);
    var lid = str(lock.itemId), lname = str(lock.itemName);
    if (lid && (lid === id || (sku && lid === sku))) return true;
    if (!name || !lname || lname !== name) return false;
    if (!lid) return true;
    if (ref.matchByName) return true;
    if (str(ref.batch) && str(lock.batch) === str(ref.batch)) return true;
    return false;
  }
  function locksFor(ref) {
    ref = ref || {};
    return locks().filter(function (l) { return lockMatchesItem(l, ref); });
  }
  /* الكمية المقفولة من رصيد الصنف. unknown=true لو قفل كميته مش مسجلة:
     ساعتها المقفول = الرصيد كله (أو غير محدود لو الرصيد مش معروف). */
  function lockedQtyFor(ref, stock) {
    var list = locksFor(ref), sum = 0, unknown = false;
    list.forEach(function (l) {
      if (l.qty == null || l.qty === '' || !isFinite(Number(l.qty))) unknown = true;
      else sum += Math.max(0, Number(l.qty));
    });
    var hasStock = stock != null && isFinite(Number(stock));
    var locked = unknown ? (hasStock ? Math.max(0, Number(stock)) : Infinity) : sum;
    if (hasStock) locked = Math.min(locked, Math.max(0, Number(stock)));
    return { lockedQty: locked, unknownQty: unknown, locks: list };
  }
  function batchQtyOf(ref) {
    var batches = Array.isArray(ref.batches) ? ref.batches : [];
    var b = batches.filter(function (x) {
      return str(x && (x.id || x.lot || x.batch)) === str(ref.batch);
    })[0];
    if (!b) return null;
    var q = b.qty != null ? b.qty : b.stock;
    return q != null && isFinite(Number(q)) ? Math.max(0, Number(q)) : null;
  }
  function kindLabel(kind) { return KIND_T[str(kind)] || str(kind) || 'خصم'; }

  function blocked(ref, qty, available, lockedQty, hitLocks, batchSpecific) {
    var name = str(ref.name || ref.itemName) || str(ref.itemId || ref.sku) || 'الصنف';
    var batches = hitLocks.map(function (l) { return str(l.batch) || 'بدون رقم'; })
      .filter(function (b, i, a) { return a.indexOf(b) === i; });
    var reason = str(hitLocks[0] && hitLocks[0].reason);
    var msg = 'ممنوع ' + kindLabel(ref.kind) + ' «' + name + '»: ' +
      (batchSpecific
        ? 'التشغيلة ' + str(ref.batch) + ' مقفولة بقرار جودة (QC)'
        : 'فيه ' + (isFinite(lockedQty) ? lockedQty : 'كمية') + ' مقفولة بقرار جودة (QC)' +
          (batches.length ? ' (تشغيلة ' + batches.join('، ') + ')' : '') +
          ' والمتاح غير المقفول ' + available + ' بس والمطلوب ' + qty) +
      (reason ? ' — سبب القفل: ' + reason : '') +
      '. الإفراج بصلاحية «إفراج جودة (qc_release)» أو المالك بس، من شاشة الحضور والتبريد.';
    return {
      ok: false, code: 'BATCH_LOCKED', msg: msg,
      qty: qty, available: available, lockedQty: lockedQty,
      locks: hitLocks.map(function (l) {
        return { id: l.id, itemId: l.itemId, itemName: l.itemName, batch: l.batch,
          qty: l.qty == null ? null : Number(l.qty), reason: l.reason || '' };
      })
    };
  }

  /* فحص بس، من غير تصعيد. input: {itemId, sku, name, batch, batches,
     qty, stock, kind, matchByName} — qty هي الكمية اللي هتتخصم (موجبة). */
  function check(input) {
    input = input || {};
    var qty = num(input.qty);
    if (!(qty > 0)) return { ok: true, available: null, lockedQty: 0, locks: [] };
    var hasStock = input.stock != null && isFinite(Number(input.stock));
    var stock = hasStock ? Math.max(0, Number(input.stock)) : null;
    var batch = str(input.batch || input.lot);
    if (batch) {
      var hit = locksFor(input).filter(function (l) { return str(l.batch) === batch; });
      if (hit.length) return blocked(input, qty, 0, qty, hit, true);
      var bq = batchQtyOf(input);
      if (bq != null && qty > bq) {
        return { ok: false, code: 'BATCH_SHORT',
          msg: 'المتاح من تشغيلة ' + batch + ' هو ' + bq + ' بس والمطلوب ' + qty,
          qty: qty, available: bq, lockedQty: 0, locks: [] };
      }
      return { ok: true, available: bq, lockedQty: 0, locks: [] };
    }
    var info = lockedQtyFor(input, stock);
    if (!info.locks.length) {
      return { ok: true, available: stock, lockedQty: 0, locks: [] };
    }
    if (stock == null) return blocked(input, qty, 0, info.lockedQty, info.locks, false);
    var available = Math.max(0, stock - info.lockedQty);
    if (qty > available) return blocked(input, qty, available, info.lockedQty, info.locks, false);
    return { ok: true, available: available, lockedQty: info.lockedQty,
      locks: info.locks.map(function (l) { return { id: l.id, batch: l.batch }; }) };
  }

  /* تصعيد: سجل في QPowerOps + إشعار مالك + مهمة QC. مرة كل ساعة
     لكل (قفل + نوع محاولة) عشان الكاشير ما يغرقش المالك إشعارات. */
  function escalate(result, input, opts) {
    opts = opts || {};
    var now = opts.now ? new Date(opts.now) : new Date();
    if (isNaN(now)) now = new Date();
    var lockIds = result.locks.map(function (l) { return l.id; }).join(',');
    var tag = 'batch.blocked:' + lockIds + ':' + str(input.kind || 'adjust');
    var s = loadState();
    s.audit = Array.isArray(s.audit) ? s.audit : [];
    var recent = s.audit.some(function (a) {
      return a && a.action === 'batch.blocked' && String(a.detail || '').indexOf(tag) >= 0 &&
        (now - new Date(a.at)) < 3600000 && (now - new Date(a.at)) >= 0;
    });
    s.audit.push({
      id: 'AUD-' + now.getTime().toString(36).toUpperCase() + '-' +
        Math.floor(Math.random() * 1679616).toString(36).toUpperCase(),
      at: now.toISOString(), actor: str(opts.actorId || (opts.actor && opts.actor.id)) || 'system',
      action: 'batch.blocked',
      detail: tag + ' — ' + result.msg
    });
    if (s.audit.length > 300) s.audit = s.audit.slice(-300);
    var saved = false;
    try { storage().setItem(KEY, JSON.stringify(s)); saved = true; } catch (e) {}
    var out = { logged: saved, notified: false, taskId: null, deduped: recent };
    if (recent || opts.notify === false) return out;
    try {
      var st = opts.staff || root.QStaff;
      if (st && st.notify) {
        var n = st.notify('owner', {
          title: 'محاولة ' + kindLabel(input.kind) + ' دفعة مقفولة اترفضت',
          body: result.msg, kind: 'batch-lock'
        });
        out.notified = !!(n && n.ok);
      }
      if (st && st.createTask) {
        var assigneeId = '';
        try {
          var emps = st.listEmployees ? st.listEmployees() : [];
          var qc = (emps || []).filter(function (e) {
            return e && e.status !== 'disabled' &&
              (Array.isArray(e.perms) && e.perms.indexOf('qc_release') >= 0);
          })[0];
          if (qc) assigneeId = qc.id;
        } catch (e2) {}
        var t = st.createTask({
          title: 'مراجعة جودة: دفعة مقفولة اتحاول ' + kindLabel(input.kind) + 'ها',
          assigneeId: assigneeId, priority: 'عالية',
          note: result.msg + ' (أقفال: ' + lockIds + ')'
        });
        if (t && t.ok && t.task) out.taskId = t.task.id;
      }
    } catch (e3) {}
    return out;
  }

  /* الفحص + التصعيد عند الرفض — دي اللي مسارات الخصم بتناديها. */
  function guard(input, opts) {
    var r = check(input);
    if (!r.ok && r.code === 'BATCH_LOCKED' && !(opts && opts.escalate === false)) {
      r.escalation = escalate(r, input || {}, opts || {});
    }
    return r;
  }
  function availableQty(ref, stock) {
    var info = lockedQtyFor(ref || {}, stock);
    if (stock == null || !isFinite(Number(stock))) return null;
    return Math.max(0, Number(stock) - info.lockedQty);
  }
  function isLocked(ref) { return locksFor(ref || {}).length > 0; }

  var api = {
    check: check, guard: guard, locks: function () { return clone(locks()); },
    locksFor: function (ref) { return clone(locksFor(ref || {})); },
    lockedQtyFor: lockedQtyFor, availableQty: availableQty, isLocked: isLocked,
    _setStorage: _setStorage
  };
  root.QBatchGuard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
