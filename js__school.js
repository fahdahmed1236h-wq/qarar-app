/* QARAR 2 — طبقة التعليم: أقساط وخصم إخوات وغرامة تأخير، مجموعات بسعة، واستلام طفل لشخص مصرّح.
   الافتراضات اللي بتكسر:
   - الطالب مش هو الدافع: ولي الأمر طرف تاني في العلاقة.
   - المصروفات على أقساط، والقسط المتأخر عليه غرامة، والإخوة ليهم خصم.
   - الفصل/المجموعة لها سعة قصوى، والقبول ممنوع بعد امتلائها.
   - الطفل مايتسلمش غير لشخص مصرّح له، وكل استلام بيتسجل. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function nowIso() { return new Date().toISOString(); }
  function me() { try { return (window.QSec && window.QSec.me) ? window.QSec.me() : { name: '' }; } catch (e) { return { name: '' }; } }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }
  function today() { return window.QDay.iso(); }

  /* ===== المجموعات والسعة ===== */
  function groupDb() { var d = load('school.groups', { items: [] }); d.items = d.items || []; return d; }
  function addGroup(o) {
    o = o || {};
    var nm = String(o.name || '').trim();
    if (!nm) return { ok: false, msg: 'اكتب اسم المجموعة' };
    var cap = num(o.capacity);
    if (cap <= 0) return { ok: false, msg: 'السعة القصوى مطلوبة' };
    var d = groupDb();
    if (d.items.some(function (x) { return x.name === nm; })) return { ok: false, msg: 'المجموعة موجودة' };
    var rec = { id: uid('GR'), name: nm, capacity: cap, students: [], teacher: o.teacher || '', at: nowIso() };
    d.items.push(rec); save('school.groups', d);
    return { ok: true, group: rec };
  }
  function groups() { return groupDb().items; }
  function enroll(groupId, student) {
    var nm = String(student || '').trim();
    if (!nm) return { ok: false, msg: 'اكتب اسم الطالب' };
    var d = groupDb(), g = d.items.filter(function (x) { return x.id === groupId; })[0];
    if (!g) return { ok: false, msg: 'المجموعة مش موجودة' };
    if (g.students.indexOf(nm) > -1) return { ok: false, msg: 'الطالب مسجل في المجموعة' };
    if (g.students.length >= g.capacity) return { ok: false, msg: 'المجموعة كاملة (' + g.students.length + '/' + g.capacity + ')' };
    g.students.push(nm); save('school.groups', d);
    return { ok: true, group: g, seatsLeft: g.capacity - g.students.length };
  }
  function seats(groupId) {
    var g = groupDb().items.filter(function (x) { return x.id === groupId; })[0];
    return g ? { capacity: g.capacity, used: g.students.length, left: g.capacity - g.students.length } : null;
  }

  /* ===== الأقساط: خصم إخوات وغرامة تأخير ===== */
  function planDb() { var d = load('school.plans', { items: [] }); d.items = d.items || []; return d; }
  /* خطة أقساط: الإجمالي بيتقسم على شهور، والخصم بيتطبق قبل التقسيم */
  function createPlan(o) {
    o = o || {};
    if (!String(o.student || '').trim()) return { ok: false, msg: 'اكتب اسم الطالب' };
    if (!String(o.guardian || '').trim()) return { ok: false, msg: 'اكتب ولي الأمر — هو الدافع مش الطالب' };
    var total = num(o.total);
    if (total <= 0) return { ok: false, msg: 'إجمالي المصروفات مطلوب' };
    var months = num(o.months) || 1;
    var sibPct = num(o.siblingPct);
    var siblings = (o.siblings || []).filter(function (x) { return String(x || '').trim(); });
    var discount = total * sibPct / 100 * (siblings.length ? 1 : 0);
    var net = total - discount;
    var per = net / months;
    var start = o.startDate ? new Date(o.startDate) : new Date();
    var installments = [];
    for (var i = 0; i < months; i++) {
      var due = new Date(start.getFullYear(), start.getMonth() + i, 1);
      installments.push({ no: i + 1, dueAt: window.QDay.iso(due), amount: Math.round(per * 100) / 100, paid: 0, paidAt: '', lateFee: 0 });
    }
    var d = planDb();
    var rec = { id: uid('SP'), student: String(o.student).trim(), guardian: String(o.guardian).trim(),
      total: total, siblingPct: siblings.length ? sibPct : 0, siblings: siblings, discount: discount, net: net,
      months: months, installments: installments, lateFeePct: num(o.lateFeePct), at: nowIso(), by: me().name, payments: [] };
    d.items.push(rec); save('school.plans', d);
    audit('خطة أقساط ' + rec.student + ' — صافي ' + Math.round(net) + ' على ' + months + ' قسط', { module: 'school' });
    return { ok: true, plan: rec };
  }
  function plans(student) { return planDb().items.filter(function (x) { return !student || x.student === student; }); }
  function planById(id) { return planDb().items.filter(function (x) { return x.id === id; })[0] || null; }
  /* دفع قسط: جزئي مسموح، والغرامة بتتحسب لو عدّى تاريخ الاستحقاق */
  function payInstallment(planId, no, o) {
    o = o || {};
    var d = planDb(), p = d.items.filter(function (x) { return x.id === planId; })[0];
    if (!p) return { ok: false, msg: 'الخطة مش موجودة' };
    var inst = p.installments.filter(function (x) { return x.no === num(no); })[0];
    if (!inst) return { ok: false, msg: 'القسط مش موجود' };
    var amount = num(o.amount);
    if (amount <= 0) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var remaining = inst.amount - inst.paid;
    if (amount > remaining + 0.005) return { ok: false, msg: 'المبلغ أكبر من باقي القسط (' + Math.round(remaining) + ')' };
    var lateFee = 0;
    if (new Date(inst.dueAt).getTime() < Date.now() && !inst.paidAt && num(p.lateFeePct)) {
      lateFee = Math.round(inst.amount * num(p.lateFeePct)) / 100;
      inst.lateFee = lateFee;
    }
    inst.paid += amount;
    if (inst.paid >= inst.amount - 0.005) inst.paidAt = today();
    p.payments.push({ id: uid('PY'), no: num(no), amount: amount, method: o.method || 'كاش', at: nowIso(), by: me().name, lateFee: lateFee });
    save('school.plans', d);
    return { ok: true, installment: inst, lateFee: lateFee };
  }
  function planSummary(planId) {
    var p = planById(planId);
    if (!p) return null;
    var due = p.installments.reduce(function (a, x) { return a + x.amount; }, 0);
    var paid = p.installments.reduce(function (a, x) { return a + x.paid; }, 0);
    var late = p.installments.filter(function (x) { return x.paid < x.amount - 0.005 && new Date(x.dueAt).getTime() < Date.now(); });
    var lateAmount = late.reduce(function (a, x) { return a + (x.amount - x.paid); }, 0);
    var fees = p.installments.reduce(function (a, x) { return a + num(x.lateFee); }, 0);
    return { student: p.student, guardian: p.guardian, total: p.total, discount: p.discount, net: p.net,
      due: due, paid: paid, remaining: due - paid, lateCount: late.length, lateAmount: lateAmount, lateFees: fees };
  }
  function overduePlans() {
    return planDb().items.map(function (p) { return planSummary(p.id); })
      .filter(function (s) { return s && s.lateAmount > 0; });
  }

  /* ===== استلام الطفل: شخص مصرّح له بس ===== */
  function authDb() { var d = load('school.pickups', { items: [] }); d.items = d.items || []; return d; }
  function authorizePickup(student, o) {
    o = o || {};
    if (!String(student || '').trim()) return { ok: false, msg: 'اكتب اسم الطفل' };
    if (!String(o.name || '').trim()) return { ok: false, msg: 'اكتب اسم الشخص المصرّح له' };
    if (!String(o.relation || '').trim()) return { ok: false, msg: 'اكتب صلة القرابة' };
    var d = authDb();
    var rec = { id: uid('AU'), student: student, name: String(o.name).trim(), relation: o.relation, idNo: o.idNo || '',
      authorizedBy: o.authorizedBy || me().name, at: nowIso() };
    d.items.push(rec); save('school.pickups', d);
    return { ok: true, authorization: rec };
  }
  function authorizedFor(student) { return authDb().items.filter(function (x) { return x.student === student && x.kind !== 'استلام'; }); }
  /* تسليم الطفل: لازم يكون في القائمة المصرّح بها */
  function pickup(student, personName) {
    var auth = authorizedFor(student).filter(function (x) { return x.name === String(personName || '').trim(); })[0];
    if (!auth) return { ok: false, msg: '«' + (personName || '') + '» مش مصرّح له باستلام ' + student };
    var d = authDb();
    var rec = { id: uid('PK'), kind: 'استلام', student: student, name: auth.name, relation: auth.relation,
      at: nowIso(), by: me().name };
    d.items.push(rec); save('school.pickups', d);
    return { ok: true, pickup: rec };
  }
  function pickupLog(student) { return authDb().items.filter(function (x) { return x.kind === 'استلام' && (!student || x.student === student); }); }

  window.QSchool = { addGroup: addGroup, groups: groups, enroll: enroll, seats: seats,
    createPlan: createPlan, plans: plans, plan: planById, payInstallment: payInstallment, planSummary: planSummary,
    overduePlans: overduePlans, authorizePickup: authorizePickup, authorizedFor: authorizedFor, pickup: pickup, pickupLog: pickupLog };
})();
