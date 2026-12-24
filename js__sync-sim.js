/*
 * js__sync-sim.js — محاكاة مزامنة جهازين (SIMULATION ONLY)
 * =========================================================
 * ⚠️ مفيش شبكة ولا خادم ولا تخزين دائم: الـ"hub" والجهازان كائنات في
 *    الذاكرة، والساعة منطقية (logical clock) حتمية للاختبار، والتأخيرات
 *    مُسجَّلة كأرقام ولا تُنتظَر فعليًا. لا يلمس بيانات «قرار» الحقيقية
 *    ولا js__sync.js القائم.
 *
 * اللي بيتحاكى فعلًا:
 *   - Outbox لكل جهاز: التعديل محلي فورًا، والإرسال عند sync().
 *   - انقطاع: offline أو أعطال محقونة (failNext) → العمليات تفضل في
 *     الطابور مع جدول إعادة محاولة backoff حتمي [100,300,900,2700]ms.
 *   - رد ضائع بعد التنفيذ (applyThenFailNext) → إعادة الإرسال آمنة
 *     بفضل dedupe على opId (idempotent، الـrev لا يتضاعف).
 *   - تعارض: جهازان عدّلا نفس السجل من نفس baseRev.
 *       * field-merge (افتراضي): حقول مختلفة → دمج تلقائي؛ نفس الحقل → تعارض.
 *       * lww: الأخير زمنيًا (ساعة منطقية + كسر تعادل بـdeviceId) يكسب.
 *       * manual: التعارض يُحفظ لقرار صريح resolveConflict('mine'|'theirs'|حقول).
 *   - Tombstones: الحذف ينتشر كسجل deleted بدل الاختفاء الصامت.
 *   - Pull بـcursor على سجل تغييرات الـhub.
 *
 * حدود صريحة: لا مصادقة، لا تشفير، لا حل تعارض دلالي (مثل جمع كميات
 * مخزون من جهازين — ده قرار منتج لم يُتخذ)، ولا ضمان ترتيب عبر سجلات.
 *
 * يعمل في المتصفح (window.QararSyncSim) وفي Node (module.exports).
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.QararSyncSim = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var MOCK = true;
  var BACKOFF_MS = [100, 300, 900, 2700]; // بعدها يثبت على آخر قيمة

  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }
  function coded(code, message) { var e = new Error(message); e.code = code; return e; }
  function backoffFor(attempt) { return BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]; }

  /*
   * mergeRecords(base, a, b) — دمج ثلاثي نقي على مستوى الحقل.
   * يرجع {merged, conflicts:[field...]}؛ الحقل المتعارض يأخذ قيمة a
   * مؤقتًا ويُبلَّغ، فلا يُحسم صامتًا.
   */
  function mergeRecords(base, a, b) {
    base = base || {}; a = a || {}; b = b || {};
    var merged = {}, conflicts = [], keys = {};
    [base, a, b].forEach(function (o) { Object.keys(o).forEach(function (k) { keys[k] = true; }); });
    Object.keys(keys).forEach(function (k) {
      var aChanged = JSON.stringify(a[k]) !== JSON.stringify(base[k]);
      var bChanged = JSON.stringify(b[k]) !== JSON.stringify(base[k]);
      if (aChanged && bChanged && JSON.stringify(a[k]) !== JSON.stringify(b[k])) {
        conflicts.push(k); merged[k] = clone(a[k]);
      } else if (aChanged) merged[k] = clone(a[k]);
      else if (bChanged) merged[k] = clone(b[k]);
      else merged[k] = clone(base[k]);
      if (merged[k] === undefined) delete merged[k];
    });
    return { merged: merged, conflicts: conflicts };
  }

  /* ================= الـHub (خادم محاكى) ================= */

  function createSyncHub() {
    var records = new Map();    // id -> {id, fields, rev, deleted, updatedTs, updatedBy, fieldRevs}
    var appliedOps = new Set(); // opId — أساس الـidempotency
    var feed = [];              // {seq, recordId, snapshot}
    var seq = 0, failLeft = 0, applyThenFailLeft = 0;

    var hub = {
      mock: MOCK,
      online: true,
      // حقن أعطال للاختبار: فشل قبل التنفيذ / تنفيذ ثم ضياع الرد
      failNext: function (n) { failLeft += (n || 1); },
      applyThenFailNext: function (n) { applyThenFailLeft += (n || 1); },
      snapshot: function (id) { var r = records.get(id); return r ? clone(publicRecord(r)) : null; },
      all: function () { return Array.from(records.values()).map(function (r) { return clone(publicRecord(r)); }); },
      feedLength: function () { return feed.length; }
    };

    function publicRecord(r) {
      return { id: r.id, fields: clone(r.fields), rev: r.rev, deleted: r.deleted,
               updatedTs: r.updatedTs, updatedBy: r.updatedBy };
    }

    function commit(record, op) {
      record.rev += 1;
      record.updatedTs = op.ts;
      record.updatedBy = op.deviceId;
      op.changedFields.forEach(function (f) { record.fieldRevs[f] = record.rev; });
      if (op.type === 'delete') record.fieldRevs.__deleted = record.rev;
      records.set(record.id, record);
      feed.push({ seq: ++seq, recordId: record.id, snapshot: publicRecord(record) });
      return publicRecord(record);
    }

    // يرجع {status, record?, conflict?} أو يرمي {code:'HUB_UNAVAILABLE'}
    hub._push = function (op, strategy) {
      if (!hub.online) throw coded('HUB_UNAVAILABLE', 'الـhub غير متصل (محاكاة)');
      if (failLeft > 0) { failLeft--; throw coded('HUB_UNAVAILABLE', 'عطل محقون قبل التنفيذ'); }

      var result = apply(op, strategy);

      if (applyThenFailLeft > 0 && result.status !== 'conflict') {
        applyThenFailLeft--;
        throw coded('HUB_UNAVAILABLE', 'نُفِّذ ثم ضاع الرد (محاكاة) — إعادة الإرسال يجب أن تكون آمنة');
      }
      return result;
    };

    function apply(op, strategy) {
      if (appliedOps.has(op.opId)) {
        var existing = records.get(op.recordId);
        return { status: 'duplicate', record: existing ? publicRecord(existing) : null };
      }
      var server = records.get(op.recordId);

      // لا سجل بعد، أو العميل مبني على أحدث rev → تطبيق مباشر
      if (!server || op.baseRev === server.rev) {
        var rec = server || { id: op.recordId, fields: {}, rev: 0, deleted: false, fieldRevs: {} };
        if (op.type === 'delete') rec.deleted = true;
        else { rec.deleted = false; Object.assign(rec.fields, clone(op.fields)); }
        appliedOps.add(op.opId);
        return { status: 'applied', record: commit(rec, op) };
      }

      // تعارض: الخادم تقدّم عن قاعدة العميل
      var serverTouched = op.changedFields.filter(function (f) {
        return (server.fieldRevs[f] || 0) > op.baseRev;
      });
      var deleteClash = (op.type === 'delete' && server.rev > op.baseRev && !server.deleted) ||
                        (op.type !== 'delete' && server.deleted && (server.fieldRevs.__deleted || 0) > op.baseRev);

      if (strategy === 'field-merge' && !serverTouched.length && !deleteClash) {
        if (op.type === 'delete') server.deleted = true;
        else Object.assign(server.fields, clone(op.fields));
        appliedOps.add(op.opId);
        return { status: 'merged', record: commit(server, op) };
      }

      if (strategy === 'lww') {
        var clientWins = op.ts > server.updatedTs ||
          (op.ts === server.updatedTs && op.deviceId > server.updatedBy);
        appliedOps.add(op.opId); // محسوم — لا إعادة محاولة لا نهائية
        if (clientWins) {
          if (op.type === 'delete') server.deleted = true;
          else { server.deleted = false; Object.assign(server.fields, clone(op.fields)); }
          return { status: 'conflict-lww-client', record: commit(server, op) };
        }
        return { status: 'conflict-lww-server', record: publicRecord(server) };
      }

      // manual (أو field-merge بحقول متصادمة): لا تطبيق، لا وسم applied —
      // الحسم يأتي كعملية جديدة مبنية على rev الخادم الحالي.
      return {
        status: 'conflict',
        conflict: {
          recordId: op.recordId,
          conflictingFields: deleteClash ? ['__deleted'].concat(serverTouched) : serverTouched,
          server: publicRecord(server),
          clientOp: clone(op)
        }
      };
    }

    hub._pull = function (sinceSeq) {
      if (!hub.online) throw coded('HUB_UNAVAILABLE', 'الـhub غير متصل (محاكاة)');
      return {
        changes: feed.filter(function (e) { return e.seq > sinceSeq; })
                     .map(function (e) { return { seq: e.seq, snapshot: clone(e.snapshot) }; }),
        cursor: seq
      };
    };

    return hub;
  }

  /* ================= جهاز محاكى ================= */

  function createDevice(deviceId, hub) {
    if (!deviceId || !hub) throw coded('BAD_INPUT', 'createDevice(deviceId, hub)');
    var records = new Map();  // id -> {id, fields, rev, deleted, pending}
    var outbox = [];          // عمليات لم تُؤكَّد بعد
    var conflicts = [];       // تعارضات manual بانتظار حسم
    var clock = 0, opSeq = 0, cursor = 0, attempt = 0;

    var device = { mock: MOCK, id: deviceId, online: true };

    function enqueue(type, recordId, fields, changedFields, baseRev) {
      var op = {
        opId: deviceId + '-op-' + (++opSeq), type: type, recordId: recordId,
        fields: clone(fields) || {}, changedFields: changedFields.slice(),
        baseRev: baseRev, ts: ++clock, deviceId: deviceId
      };
      outbox.push(op);
      return op;
    }

    device.upsert = function (recordId, fields) {
      if (!recordId || !fields || typeof fields !== 'object' || !Object.keys(fields).length) {
        throw coded('BAD_INPUT', 'upsert(recordId, {field: value})');
      }
      var cur = records.get(recordId) ||
        { id: recordId, fields: {}, rev: 0, deleted: false, pending: false };
      var changed = Object.keys(fields).filter(function (f) {
        return JSON.stringify(cur.fields[f]) !== JSON.stringify(fields[f]);
      });
      Object.assign(cur.fields, clone(fields));
      cur.deleted = false;
      cur.pending = true;
      records.set(recordId, cur);
      // baseRev = آخر rev مؤكد من الخادم؛ عمليات متتالية لنفس السجل
      // تُبنى على نفس القاعدة وتُطبَّق بالترتيب عند الإرسال.
      enqueue('upsert', recordId, fields, changed.length ? changed : Object.keys(fields), cur.rev);
      return device.get(recordId);
    };

    device.remove = function (recordId) {
      var cur = records.get(recordId);
      if (!cur || cur.deleted) return false;
      cur.deleted = true; cur.pending = true;
      enqueue('delete', recordId, {}, [], cur.rev);
      return true;
    };

    device.get = function (recordId) {
      var r = records.get(recordId);
      if (!r || r.deleted) return null;
      return { id: r.id, fields: clone(r.fields), rev: r.rev, pending: r.pending };
    };
    device.getRaw = function (recordId) { var r = records.get(recordId); return r ? clone(r) : null; };
    device.all = function () {
      return Array.from(records.values()).filter(function (r) { return !r.deleted; })
        .map(function (r) { return device.get(r.id); });
    };
    device.pendingCount = function () { return outbox.length; };
    device.conflicts = function () { return clone(conflicts); };
    device.setClock = function (n) { clock = n; }; // لاختبارات LWW الحتمية
    device.clock = function () { return clock; };

    function adoptSnapshot(snap) {
      var local = records.get(snap.id);
      var stillPending = outbox.some(function (o) { return o.recordId === snap.id; });
      var inConflict = conflicts.some(function (c) { return c.recordId === snap.id; });
      if (stillPending || inConflict) {
        // لا ندهس تعديلًا محليًا غير محسوم؛ نحدّث rev المعروف فقط عند الحسم
        if (local && !inConflict) local.rev = Math.max(local.rev, snap.rev);
        return false;
      }
      records.set(snap.id, { id: snap.id, fields: clone(snap.fields), rev: snap.rev,
                             deleted: snap.deleted, pending: false });
      if (snap.updatedTs > clock) clock = snap.updatedTs; // ساعة منطقية تتقدم بما رأته
      return true;
    }

    /*
     * sync({strategy='field-merge', retries=2})
     * محاولات فورية متتالية (التأخير يُسجَّل في delays ولا يُنتظَر).
     * يرجع تقريرًا كاملًا بدل رمي استثناء عند الانقطاع.
     */
    device.sync = function (opts) {
      opts = opts || {};
      var strategy = opts.strategy || 'field-merge';
      var retries = opts.retries === undefined ? 2 : opts.retries;
      var report = { mock: MOCK, deviceId: deviceId, strategy: strategy, status: 'ok',
                     pushed: 0, merged: 0, duplicates: 0, pulled: 0,
                     conflicts: [], attempts: 0, delays: [], pending: outbox.length };

      if (!device.online || !hub.online) {
        report.status = 'offline';
        report.delays.push(backoffFor(attempt++));
        report.nextRetryInMs = report.delays[0];
        return report;
      }

      while (true) {
        report.attempts++;
        try {
          while (outbox.length) {
            var op = outbox[0];
            // عمليات لاحقة لنفس السجل بعد تأكيد سابق: حدّث قاعدتها
            var local = records.get(op.recordId);
            if (local && op.baseRev < local.rev && !op._rebased) { op.baseRev = local.rev; op._rebased = true; }
            var res = hub._push(op, strategy);
            outbox.shift();
            if (res.status === 'conflict') {
              conflicts = conflicts.filter(function (c) { return c.recordId !== res.conflict.recordId; });
              conflicts.push(res.conflict);
              report.conflicts.push(clone(res.conflict));
            } else {
              if (res.status === 'merged') report.merged++;
              else if (res.status === 'duplicate') report.duplicates++;
              else report.pushed++;
              if (res.record) {
                var stillPending = outbox.some(function (o) { return o.recordId === op.recordId; });
                if (!stillPending) adoptSnapshot(res.record);
                else if (local) local.rev = res.record.rev;
              }
            }
          }
          var pull = hub._pull(cursor);
          pull.changes.forEach(function (ch) { if (adoptSnapshot(ch.snapshot)) report.pulled++; });
          cursor = pull.cursor;
          attempt = 0;
          break;
        } catch (e) {
          if (e.code !== 'HUB_UNAVAILABLE') throw e;
          if (report.attempts > retries) {
            report.status = outbox.length ? 'partial' : 'offline';
            report.nextRetryInMs = backoffFor(attempt++);
            report.delays.push(report.nextRetryInMs);
            break;
          }
          report.delays.push(backoffFor(attempt++));
          // إعادة محاولة فورية في المحاكاة؛ في الحقيقي يُنتظَر delays آخر قيمة
        }
      }
      report.pending = outbox.length;
      if (report.status === 'ok' && report.conflicts.length) report.status = 'conflict';
      return report;
    };

    /*
     * resolveConflict(recordId, choice)
     * choice: 'mine' | 'theirs' | {field: value, ...} دمج يدوي.
     * ينشئ عملية جديدة مبنية على rev الخادم الحالي ثم يزامن.
     */
    device.resolveConflict = function (recordId, choice, syncOpts) {
      var idx = conflicts.findIndex(function (c) { return c.recordId === recordId; });
      if (idx === -1) throw coded('NO_CONFLICT', 'لا تعارض مسجل على ' + recordId);
      var conflict = conflicts[idx];
      conflicts.splice(idx, 1);
      var server = conflict.server;

      if (choice === 'theirs') {
        records.set(recordId, { id: recordId, fields: clone(server.fields), rev: server.rev,
                                deleted: server.deleted, pending: false });
        return device.sync(syncOpts);
      }
      var fields = choice === 'mine' ? clone(conflict.clientOp.fields) : clone(choice);
      if (!fields || typeof fields !== 'object') throw coded('BAD_INPUT', "choice: 'mine'|'theirs'|{...}");
      var local = records.get(recordId) ||
        { id: recordId, fields: {}, rev: server.rev, deleted: false, pending: false };
      Object.assign(local.fields, clone(server.fields), clone(fields));
      local.rev = server.rev; local.deleted = false; local.pending = true;
      records.set(recordId, local);
      enqueue('upsert', recordId, fields, Object.keys(fields), server.rev);
      return device.sync(syncOpts);
    };

    return device;
  }

  /*
   * سيناريو جاهز للعرض/الفحص السريع: جهازان، انقطاع، تعارض حقول، دمج.
   * يرجع تقريرًا — لا يدّعي أنه اختبار قبول لأي خادم حقيقي.
   */
  function runTwoDeviceScenario() {
    var hub = createSyncHub();
    var a = createDevice('device-A', hub);
    var b = createDevice('device-B', hub);
    var steps = [];
    a.upsert('p1', { name: 'سكر', price: 30, qty: 10 });
    steps.push({ step: 'A creates + sync', report: a.sync() });
    steps.push({ step: 'B pulls', report: b.sync() });
    a.online = false;
    a.upsert('p1', { price: 32 });                    // A offline: سعر
    steps.push({ step: 'A offline sync attempt', report: a.sync() });
    b.upsert('p1', { qty: 8 });                       // B online: كمية
    steps.push({ step: 'B edits qty + sync', report: b.sync() });
    a.online = true;
    steps.push({ step: 'A reconnects (field-merge)', report: a.sync() });
    steps.push({ step: 'B pulls merged', report: b.sync() });
    return { mock: MOCK, steps: steps, finalA: a.get('p1'), finalB: b.get('p1'), hub: hub.snapshot('p1') };
  }

  return {
    mock: MOCK, BACKOFF_MS: BACKOFF_MS.slice(), backoffFor: backoffFor,
    mergeRecords: mergeRecords, createSyncHub: createSyncHub,
    createDevice: createDevice, runTwoDeviceScenario: runTwoDeviceScenario
  };
});
