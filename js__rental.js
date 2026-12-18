/* QARAR 2 — قدرات التأجير العامة (بتخدم 69 تأجير سيارات و70 تأجير معدات و71 مفروش جزئياً)
   1) سجل أصول بالأفراد: كل معدة/سيارة بمعرّف فردي، بتخرج لعميل واحد بس في نفس الوقت.
   2) التأمين التزام على المحل مش إيراد — سجل حركات ملحق فقط (مايتعدلش ولا يتمسح، الغلطة بتتصلح بحركة عكسية):
      حجز · رد · خصم تلف · خصم مستحق · مصادرة · حركة عكسية. كل حركة بتسجل الرصيد بعدها.
      الجزء المخصوم بس هو اللي بيتحول إيراد تعويض، وفي لحظة التسوية مش لحظة الحجز.
   3) التمديد: إعادة حساب الأيام، واعتماد لو عدى حد التعريف.
   مفيش أي رقم أو شرط خاص بالتأجير هنا: الحدود والأسعار من تعريف النوع والشغلة. */
(function () {
  var AKEY = 'assets', DKEY = 'deposits';
  function load(k) { try { return window.QStore.kv(k) || { items: [] }; } catch (e) { return { items: [] }; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function audit(txt, meta) { try { if (window.QSec) window.QSec.audit(txt, meta || {}); } catch (e) {} }

  /* ================= 1) سجل الأصول ================= */
  function assets() { var d = load(AKEY); d.items = d.items || []; return d; }
  function assetList(kind, typeId) {
    return assets().items.filter(function (a) {
      if (typeId && a.typeId && a.typeId !== typeId) return false;
      if (kind && a.kind !== kind) return false;
      return true;
    });
  }
  function assetAvailable(kind, typeId) { return assetList(kind, typeId).filter(function (a) { return a.status === 'متاح'; }); }
  function assetAdd(o) {
    o = o || {};
    var serial = String(o.serial || '').trim();
    if (!serial) return { ok: false, msg: 'لازم معرّف/سيريال للمعدة' };
    var d = assets();
    if (d.items.some(function (a) { return a.serial === serial; })) return { ok: false, msg: 'السيريال ده مسجل قبل كده' };
    var a = { id: uid('AS'), serial: serial, kind: o.kind || '', typeId: o.typeId || '', status: 'متاح', jobId: '', since: null, note: o.note || '', added: new Date().toISOString() };
    d.items.push(a); save(AKEY, d);
    audit('أصل جديد في السجل: ' + serial, { module: 'assets' });
    return { ok: true, asset: a };
  }
  function assetOf(serial) { return assets().items.filter(function (a) { return a.serial === serial; })[0] || null; }
  function assetOut(serial, jobId) {
    var d = assets(), a = d.items.filter(function (x) { return x.serial === serial; })[0];
    if (!a) return { ok: false, msg: 'مفيش معدة بالسيريال ده في السجل' };
    if (a.status === 'خارج') return { ok: false, msg: 'المعدة ' + serial + ' خارجة بالفعل لشغل ' + (a.jobId || '') + ' — مش ينفع تخرج لعميلين في نفس الوقت' };
    a.status = 'خارج'; a.jobId = jobId; a.since = new Date().toISOString();
    save(AKEY, d);
    audit('خروج معدة ' + serial + ' على شغل ' + jobId, { module: 'assets' });
    return { ok: true, asset: a };
  }
  function assetBack(serial, opts) {
    opts = opts || {};
    var d = assets(), a = d.items.filter(function (x) { return x.serial === serial; })[0];
    if (!a) return { ok: false, msg: 'مفيش معدة بالسيريال ده' };
    a.status = opts.damaged ? 'صيانة' : 'متاح';
    a.jobId = ''; a.since = null; a.lastBack = new Date().toISOString();
    if (opts.note) a.note = opts.note;
    save(AKEY, d);
    audit('رجوع معدة ' + serial + (opts.damaged ? ' — داخلة صيانة' : ' — بقت متاحة'), { module: 'assets' });
    return { ok: true, asset: a };
  }

  /* ================= 2) التأمين: سجل حركات ================= */
  var KINDS = {
    hold: { label: 'حجز', dir: 1 },
    refund: { label: 'رد', dir: -1 },
    damage: { label: 'خصم تلف', dir: -1, revenue: true },
    due_offset: { label: 'خصم مستحق', dir: -1 },
    forfeit: { label: 'مصادرة', dir: -1, revenue: true },
    reverse: { label: 'حركة عكسية', dir: 0 }
  };
  function ledger() { var d = load(DKEY); d.items = d.items || []; return d; }
  function movements(filter) {
    var list = ledger().items.slice().sort(function (a, b) { return String(a.at) < String(b.at) ? -1 : 1; });
    if (!filter) return list;
    return list.filter(function (m) {
      if (filter.jobId && m.jobId !== filter.jobId) return false;
      if (filter.client && m.client !== filter.client) return false;
      return true;
    });
  }
  function signed(m) {
    if (m.kind === 'hold') return num(m.amount);
    if (m.kind === 'reverse') return -num(m.amount);
    return -num(m.amount);
  }
  function balanceOfJob(jobId) { return movements({ jobId: jobId }).reduce(function (a, m) { return a + signed(m); }, 0); }
  function balanceOfClient(client) { return movements({ client: client }).reduce(function (a, m) { return a + signed(m); }, 0); }
  function balanceAll() { return movements().reduce(function (a, m) { return a + signed(m); }, 0); }

  function push(m) {
    var d = ledger();
    m.id = uid('DM');
    m.at = m.at || new Date().toISOString();
    m.by = m.by || (window.QSec ? window.QSec.me().name : '');
    d.items.push(m);
    /* الرصيد بعد الحركة: للشغل وللعميل */
    var all = d.items.slice().sort(function (a, b) { return String(a.at) < String(b.at) ? -1 : 1; });
    m.balanceAfter = all.filter(function (x) { return x.jobId === m.jobId; }).reduce(function (a, x) { return a + signed(x); }, 0);
    m.clientBalanceAfter = m.client ? all.filter(function (x) { return x.client === m.client; }).reduce(function (a, x) { return a + signed(x); }, 0) : null;
    save(DKEY, d);
    audit(KINDS[m.kind].label + ' تأمين ' + num(m.amount) + ' — شغل ' + (m.jobId || '') + (m.reason ? ' — ' + m.reason : ''), { module: 'deposits' });
    return { ok: true, movement: m };
  }

  function hold(o) {
    o = o || {};
    var amt = num(o.amount);
    if (!(amt > 0)) return { ok: false, msg: 'مبلغ الحجز لازم يكون أكبر من صفر' };
    return push({ kind: 'hold', amount: amt, jobId: o.jobId || '', client: o.client || '', typeId: o.typeId || '',
      serial: o.serial || '', method: o.method || 'كاش', note: o.note || '' });
  }
  /* تسوية: رد / خصم تلف / خصم مستحق / مصادرة. الخصم الأكبر من الرصيد بيتقسم حركتين */
  function settle(o) {
    o = o || {};
    var jobId = o.jobId || '';
    var bal = balanceOfJob(jobId);
    if (bal <= 0.001) return { ok: false, msg: 'مفيش رصيد تأمين محجوز على الشغل ده' };
    var out = [];
    var refund = o.refund != null ? num(o.refund) : 0;
    var damage = num(o.damage);
    var dueOffset = num(o.dueOffset);
    var forfeit = num(o.forfeit);
    var total = refund + damage + dueOffset + forfeit;
    if (total <= 0) return { ok: false, msg: 'مفيش حركة تتسجل — حدد رد أو خصم' };
    if ((damage || forfeit) && !String(o.reason || '').trim()) return { ok: false, msg: 'الخصم محتاج سبب مكتوب' };
    if (total > bal + 0.001) {
      /* التلف أكبر من التأمين: نقفل الرصيد كله، والفرق يبقى مستحق على العميل (حركتين مش حركة) */
      var over = total - bal;
      var useDamage = damage ? bal : 0;
      if (useDamage) out.push(push({ kind: 'damage', amount: useDamage, jobId: jobId, client: o.client, serial: o.serial, method: 'من التأمين', reason: o.reason, ref: o.ref }));
      var r = push({ kind: 'due', amount: over, jobId: jobId, client: o.client, serial: o.serial, method: 'مستحق على العميل', reason: 'الفرق فوق التأمين — ' + (o.reason || '') });
      return { ok: true, movements: out.concat([r]), over: over, balance: balanceOfJob(jobId) };
    }
    if (refund) out.push(push({ kind: 'refund', amount: refund, jobId: jobId, client: o.client, serial: o.serial, method: o.refundMethod || 'كاش', note: o.note || '' }));
    if (damage) out.push(push({ kind: 'damage', amount: damage, jobId: jobId, client: o.client, serial: o.serial, method: 'من التأمين', reason: o.reason, ref: o.ref }));
    if (dueOffset) out.push(push({ kind: 'due_offset', amount: dueOffset, jobId: jobId, client: o.client, serial: o.serial, method: 'من التأمين', reason: o.reason || 'خصم مستحق إيجار' }));
    if (forfeit) out.push(push({ kind: 'forfeit', amount: forfeit, jobId: jobId, client: o.client, serial: o.serial, method: 'من التأمين', reason: o.reason }));
    return { ok: true, movements: out, balance: balanceOfJob(jobId) };
  }
  function reverse(movementId, reason) {
    var m = ledger().items.filter(function (x) { return x.id === movementId; })[0];
    if (!m) return { ok: false, msg: 'الحركة مش موجودة' };
    if (!String(reason || '').trim()) return { ok: false, msg: 'الحركة العكسية محتاجة سبب' };
    return push({ kind: 'reverse', amount: num(m.amount), jobId: m.jobId, client: m.client, serial: m.serial, method: 'عكس', reason: reason, reverses: m.id });
  }

  /* تقرير التأمينات: محجوز أول/آخر الفترة + الحركات + قائمة المحجوز الحالي */
  function report(from, to) {
    var list = movements();
    var inRange = function (m) { return (!from || m.at >= from) && (!to || m.at <= to); };
    var before = function (m) { return from && m.at < from; };
    var opening = list.filter(before).reduce(function (a, m) { return a + signed(m); }, 0);
    var sums = { hold: 0, refund: 0, damage: 0, due_offset: 0, forfeit: 0, reverse: 0 };
    list.filter(inRange).forEach(function (m) { sums[m.kind] = (sums[m.kind] || 0) + num(m.amount); });
    var closing = opening + sums.hold - sums.refund - sums.damage - sums.due_offset - sums.forfeit - sums.reverse;
    /* المحجوز الحالي: رصيد لكل شغلة لسه موجب */
    var byJob = {};
    list.forEach(function (m) {
      if (!m.jobId) return;
      byJob[m.jobId] = byJob[m.jobId] || { jobId: m.jobId, client: m.client, serial: m.serial, balance: 0, since: m.at };
      byJob[m.jobId].balance += signed(m);
      if (m.kind === 'hold' && (!byJob[m.jobId].since || m.at < byJob[m.jobId].since)) byJob[m.jobId].since = m.at;
    });
    var current = Object.keys(byJob).map(function (k) { return byJob[k]; }).filter(function (x) { return x.balance > 0.001; });
    return { opening: opening, held: sums.hold, refunded: sums.refund, damageDeducted: sums.damage,
      dueOffset: sums.due_offset, forfeited: sums.forfeit, reversed: sums.reverse, closing: closing,
      current: current, movements: list.filter(inRange) };
  }

  /* ================= 3) التمديد ================= */
  function extend(job, days, def) {
    days = num(days);
    if (!(days > 0)) return { ok: false, msg: 'عدد أيام التمديد لازم يكون أكبر من صفر' };
    var rule = (def && def.rental) || {};
    var cap = rule.extendApprovalAfter != null ? num(rule.extendApprovalAfter) : 0;
    var newDays = num(job.days) + days;
    var needsApproval = cap > 0 && newDays > cap && !job.extendApproved;
    job.extendedDays = num(job.extendedDays) + days;
    job.days = newDays;
    job.extensions = job.extensions || [];
    job.extensions.push({ days: days, at: new Date().toISOString(), needsApproval: needsApproval, by: (window.QSec ? window.QSec.me().name : '') });
    audit('تمديد ' + days + ' يوم — إجمالي ' + newDays + ' يوم' + (needsApproval ? ' (محتاج اعتماد)' : ''), { module: (def && def.id) || 'rental' });
    return { ok: true, days: newDays, needsApproval: needsApproval };
  }

  window.QAssets = { list: assetList, available: assetAvailable, add: assetAdd, of: assetOf, out: assetOut, back: assetBack };
  window.QDeposit = {
    hold: hold, settle: settle, reverse: reverse, movements: movements,
    balanceOfJob: balanceOfJob, balanceOfClient: balanceOfClient, balanceAll: balanceAll,
    heldTotal: balanceAll, damageTotal: function () { return movements().filter(function (m) { return m.kind === 'damage' || m.kind === 'forfeit'; }).reduce(function (a, m) { return a + num(m.amount); }, 0); },
    report: report, KINDS: KINDS
  };
  window.QRental = { extend: extend };
})();
