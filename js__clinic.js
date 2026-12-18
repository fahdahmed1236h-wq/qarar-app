/* QARAR 2 — طبقة العيادة: الموعد والملف والتأمين والنسبة.
   افتراضات عائلة الصحة اللي مش في التجزئة:
   - الشغلة موعد له وقت ومدة ومقدم خدمة، وليه إلغاء وتأجيل وعدم حضور (جدول زمني مش مراحل بس).
   - ملف متراكم عبر الزيارات، والتشخيص بيانات حساسة: الكاشير يشوف المستحق ومايشوفش التشخيص.
   - وصفة أو طلب تحليل مربوط بجهة برّه (معمل/صيدلية).
   - تأمين صحي: جزء على العميل وجزء مطالبة لشركة، والمطالبة بتترفض أو تتخصم بعدين.
   - نسبة مقدم الخدمة من قيمة الكشف = تكلفة مرتبطة بشخص. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function nowIso() { return new Date().toISOString(); }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }
  function me() { try { return (window.QSec && window.QSec.me) ? window.QSec.me() : { name: '', role: 'owner' }; } catch (e) { return { name: '', role: 'owner' }; } }
  /* التشخيص والملف الطبي: صلاحية أشد من صلاحية النوع العادية */
  function canSeeClinical() {
    try { if (window.QSec && window.QSec.can) return !!window.QSec.can('sensitive'); } catch (e) {}
    return me().role === 'owner' || me().role === 'manager';
  }

  /* ===== المواعيد ===== */
  function apptDb() { var d = load('clinic.appts', { items: [] }); d.items = d.items || []; return d; }
  function appts(filter) {
    filter = filter || {};
    return apptDb().items.filter(function (a) {
      if (filter.day && String(a.at).slice(0, 10) !== filter.day) return false;
      if (filter.provider && a.provider !== filter.provider) return false;
      if (filter.patient && a.patientId !== filter.patient) return false;
      return true;
    }).sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
  }
  /* حجز موعد: لازم وقت ومدة ومقدم خدمة، ومنع التعارض على نفس المقدم */
  function book(o) {
    o = o || {};
    if (!o.patient) return { ok: false, msg: 'اكتب اسم المريض' };
    var at = new Date(o.at);
    if (!isFinite(at.getTime())) return { ok: false, msg: 'وقت الموعد مش مفهوم' };
    var dur = num(o.durationMin) || 30;
    if (dur < 5) return { ok: false, msg: 'مدة الموعد 5 دقايق على الأقل' };
    var provider = String(o.provider || '').trim();
    if (!provider) return { ok: false, msg: 'اختار مقدم الخدمة' };
    var clash = apptDb().items.filter(function (a) {
      if (a.provider !== provider) return false;
      if (a.status === 'ملغي') return false;
      var s1 = new Date(a.at).getTime(), e1 = s1 + num(a.durationMin) * 60000;
      var s2 = at.getTime(), e2 = s2 + dur * 60000;
      return s1 < e2 && s2 < e1;
    })[0];
    if (clash) return { ok: false, msg: 'فيه موعد تاني لنفس المقدم في نفس الوقت (' + clash.patient + ' — ' + (window.QAr ? window.QAr.dateTime(clash.at) : clash.at) + ')' };
    var d = apptDb();
    var rec = { id: uid('AP'), patient: String(o.patient).trim(), patientId: o.patientId || '', at: at.toISOString(), durationMin: dur,
      provider: provider, service: o.service || '', status: 'محجوز', created: nowIso(), by: me().name,
      insurance: o.insurance || null, price: num(o.price) };
    d.items.push(rec); save('clinic.appts', d);
    audit('حجز موعد ' + rec.patient + ' — ' + rec.provider + ' ' + at.toISOString(), { module: 'clinic' });
    return { ok: true, appt: rec };
  }
  /* حالة الموعد: حضر / ملغي / تأجيل / لم يحضر */
  function setApptStatus(id, status, note) {
    var d = apptDb(), a = d.items.filter(function (x) { return x.id === id; })[0];
    if (!a) return { ok: false, msg: 'الموعد مش موجود' };
    if (['حضر', 'ملغي', 'تأجيل', 'لم يحضر'].indexOf(status) < 0) return { ok: false, msg: 'حالة غير معروفة' };
    a.status = status; a.statusAt = nowIso(); a.statusNote = note || ''; a.statusBy = me().name;
    save('clinic.appts', d);
    /* حضر = زيارة فعلية: بتتسجل في الملف بمستحقها، والمستحق بيتحسب من الزيارة مش من الحجز */
    if (status === 'حضر') {
      var already = fileDb().items.some(function (f) { return f.apptId === a.id; });
      if (!already) {
        var fd = fileDb();
        fd.items.push({ id: uid('VS'), patient: a.patient, at: a.at, provider: a.provider || '', diagnosis: '', notes: '',
          due: num(a.price), apptId: a.id, rx: [], at2: nowIso(), by: me().name });
        save('clinic.files', fd);
      }
    }
    audit('موعد ' + a.patient + ' → ' + status, { module: 'clinic' });
    return { ok: true, appt: a };
  }
  function reschedule(id, newAt, reason) {
    var d = apptDb(), a = d.items.filter(function (x) { return x.id === id; })[0];
    if (!a) return { ok: false, msg: 'الموعد مش موجود' };
    var at = new Date(newAt);
    if (!isFinite(at.getTime())) return { ok: false, msg: 'الوقت الجديد مش مفهوم' };
    if (at.getTime() < Date.now()) return { ok: false, msg: 'مينفعش تأجيل لوقت في الماضي' };
    a.moves = a.moves || [];
    a.moves.push({ from: a.at, to: at.toISOString(), reason: reason || '', at: nowIso(), by: me().name });
    a.at = at.toISOString(); a.status = 'محجوز'; a.statusAt = nowIso();
    save('clinic.appts', d);
    return { ok: true, appt: a };
  }
  function noShows(provider) {
    return apptDb().items.filter(function (a) { return a.status === 'لم يحضر' && (!provider || a.provider === provider); });
  }

  /* ===== الملف الطبي (متراكم عبر الزيارات) ===== */
  function fileDb() { var d = load('clinic.files', { items: [] }); d.items = d.items || []; return d; }
  function patientFile(patient) {
    var rows = fileDb().items.filter(function (x) { return x.patient === patient; });
    if (!canSeeClinical()) {
      /* الكاشير: يشوف إن فيه ملف وعدد الزيارات والمستحق — مش التشخيص */
      return { patient: patient, visits: rows.length, due: rows.reduce(function (a, x) { return a + num(x.due); }, 0),
        hidden: true, note: 'التشخيص والملاحظات محتاجة صلاحية أشد' };
    }
    return { patient: patient, visits: rows.length, hidden: false,
      rows: rows.map(function (x) { return { at: x.at, diagnosis: x.diagnosis, notes: x.notes, provider: x.provider, due: num(x.due), rx: x.rx || [] }; }),
      due: rows.reduce(function (a, x) { return a + num(x.due); }, 0) };
  }
  /* زيارة: بتضيف للملف، والتشخيص بيتسجل لو الصلاحية تسمح */
  function addVisit(o) {
    o = o || {};
    if (!o.patient) return { ok: false, msg: 'اكتب اسم المريض' };
    var diagnosis = String(o.diagnosis || '').trim();
    if (diagnosis && !canSeeClinical()) return { ok: false, msg: 'تسجيل التشخيص محتاج صلاحية أشد من صلاحيتك' };
    var d = fileDb();
    var rec = { id: uid('VS'), patient: String(o.patient).trim(), at: o.at || nowIso(), provider: o.provider || '',
      diagnosis: diagnosis, notes: o.notes || '', due: num(o.due), apptId: o.apptId || '', rx: [], at2: nowIso(), by: me().name };
    d.items.push(rec); save('clinic.files', d);
    return { ok: true, visit: rec };
  }
  /* وصفة أو طلب تحليل مربوط بجهة برّه */
  function addRx(o) {
    o = o || {};
    if (!canSeeClinical()) return { ok: false, msg: 'الوصفة محتاجة صلاحية أشد' };
    var d = fileDb();
    var v = d.items.filter(function (x) { return x.id === o.visitId; })[0];
    if (!v) return { ok: false, msg: 'الزيارة مش موجودة' };
    var rec = { kind: o.kind || 'وصفة', items: o.items || '', target: o.target || '', at: nowIso(), by: me().name, status: 'صادرة' };
    v.rx = v.rx || []; v.rx.push(rec); save('clinic.files', d);
    return { ok: true, rx: rec };
  }

  /* ===== التأمين: جزء على العميل وجزء مطالبة ===== */
  function claimDb() { var d = load('clinic.claims', { items: [] }); d.items = d.items || []; return d; }
  /* تقسيم الفاتورة: نسبة الشركة من الإجمالي، والباقي على العميل */
  function splitInsurance(total, sharePct) {
    var t = num(total), pct = Math.max(0, Math.min(100, num(sharePct)));
    var company = Math.round(t * pct) / 100 * 1;
    company = t * pct / 100;
    return { total: t, companyShare: company, patientShare: t - company };
  }
  function openClaim(o) {
    o = o || {};
    var split = splitInsurance(o.total, o.sharePct);
    if (!String(o.company || '').trim()) return { ok: false, msg: 'اكتب اسم شركة التأمين' };
    if (!String(o.patient || '').trim()) return { ok: false, msg: 'اكتب اسم المريض' };
    var d = claimDb();
    var rec = { id: uid('CL'), patient: o.patient, company: o.company, visitId: o.visitId || '',
      total: split.total, sharePct: num(o.sharePct), companyShare: split.companyShare, patientShare: split.patientShare,
      status: 'مقدمة', submittedAt: nowIso(), approvedAmount: 0, deducted: 0, note: '', by: me().name };
    d.items.push(rec); save('clinic.claims', d);
    audit('مطالبة تأمين ' + rec.patient + ' — ' + rec.company + ' ' + Math.round(rec.companyShare), { module: 'clinic' });
    return { ok: true, claim: rec };
  }
  /* نتيجة المطالبة: معتمدة أو مرفوضة أو مخصومة — والمرفوض بيرجع على العميل */
  function settleClaim(id, o) {
    o = o || {};
    var d = claimDb(), c = d.items.filter(function (x) { return x.id === id; })[0];
    if (!c) return { ok: false, msg: 'المطالبة مش موجودة' };
    if (c.status !== 'مقدمة') return { ok: false, msg: 'المطالبة اتسجلت خلاص (' + c.status + ')' };
    var st = o.status || 'معتمدة';
    if (['معتمدة', 'مرفوضة', 'مخصومة جزئيًا'].indexOf(st) < 0) return { ok: false, msg: 'حالة مطالبة غير معروفة' };
    var approved = st === 'مرفوضة' ? 0 : num(o.approvedAmount != null ? o.approvedAmount : c.companyShare);
    if (approved > c.companyShare + 0.005) return { ok: false, msg: 'المعتمد أكبر من قيمة المطالبة (' + Math.round(c.companyShare) + ')' };
    c.status = st; c.approvedAmount = approved; c.deducted = c.companyShare - approved;
    c.patientShare = c.total - approved;
    c.settledAt = nowIso(); c.settleNote = o.note || ''; c.settledBy = me().name;
    save('clinic.claims', d);
    audit('مطالبة ' + c.patient + ' → ' + st + ' · معتمد ' + Math.round(approved) + ' · تحول على العميل ' + Math.round(c.deducted), { module: 'clinic' });
    return { ok: true, claim: c };
  }
  function claims(patient) { return claimDb().items.filter(function (x) { return !patient || x.patient === patient; }); }
  function claimSummary() {
    var all = claimDb().items;
    return { count: all.length, submitted: all.filter(function (x) { return x.status === 'مقدمة'; }).length,
      companyTotal: all.reduce(function (a, x) { return a + num(x.approvedAmount); }, 0),
      rejectedTotal: all.reduce(function (a, x) { return a + num(x.deducted); }, 0),
      patientTotal: all.reduce(function (a, x) { return a + num(x.patientShare); }, 0) };
  }

  /* ===== نسبة مقدم الخدمة: تكلفة مرتبطة بشخص ===== */
  function providersDb() { var d = load('clinic.providers', { items: [] }); d.items = d.items || []; return d; }
  function addProvider(o) {
    o = o || {};
    var nm = String(o.name || '').trim();
    if (!nm) return { ok: false, msg: 'اكتب اسم مقدم الخدمة' };
    var d = providersDb();
    if (d.items.some(function (x) { return x.name === nm; })) return { ok: false, msg: 'مقدم الخدمة موجود' };
    var rec = { id: uid('PV'), name: nm, role: o.role || 'طبيب', commissionPct: num(o.commissionPct) };
    d.items.push(rec); save('clinic.providers', d);
    return { ok: true, provider: rec };
  }
  function providers() { return providersDb().items; }
  /* مستحق مقدم الخدمة من قيمة الكشف */
  function providerShare(providerName, visitTotal) {
    var p = providersDb().items.filter(function (x) { return x.name === providerName; })[0];
    if (!p) return { ok: false, msg: 'مقدم الخدمة مش مسجل' };
    var amt = num(visitTotal) * num(p.commissionPct) / 100;
    return { ok: true, provider: p.name, pct: num(p.commissionPct), amount: amt };
  }


  /* ===== خطة العلاج: الخطة كيان، تحتها بنود، وكل بند له زياراته وفلوسه =====
     المستوى الوسيط اللي بيفصل بين «شغلة بمراحل» و«كل زيارة شغلة»:
     - الخطة إجماليها ومدفوعها وتأمينها.
     - البند على سن بعينه، له سعر وحالة وزيارات، وتأمينه بنسبته، ومعمل لو محتاج.
     - الدفع على مراحل بيتربط بالخطة، والتأمين بيتحسب لكل بند. */
  var ITEM_STATES = ['مقترح', 'معتمد', 'بدأ', 'خلص', 'ملغي', 'متبدل'];
  function planDb() { var d = load('clinic.plans', { items: [] }); d.items = d.items || []; return d; }
  function plans(patient) { return planDb().items.filter(function (x) { return !patient || x.patient === patient; }); }
  function planById(id) { return planDb().items.filter(function (x) { return x.id === id; })[0] || null; }
  function createPlan(o) {
    o = o || {};
    if (!String(o.patient || '').trim()) return { ok: false, msg: 'اكتب اسم المريض' };
    var d = planDb();
    var rec = { id: uid('PL'), patient: String(o.patient).trim(), provider: o.provider || '', title: o.title || 'خطة علاج',
      items: [], payments: [], at: nowIso(), by: me().name, insuranceCompany: o.insuranceCompany || '', deposit: 0 };
    d.items.push(rec); save('clinic.plans', d);
    if (num(o.deposit)) addPayment(rec.id, { amount: num(o.deposit), method: o.method || 'كاش', note: 'دفعة مقدمة' });
    audit('خطة علاج ' + rec.patient + ' — ' + rec.title, { module: 'clinic' });
    return { ok: true, plan: planById(rec.id) };
  }
  /* بند في الخطة: سن + نوع + سعر + تأمين بنسبة + معمل */
  function addPlanItem(planId, o) {
    o = o || {};
    var d = planDb(), pl = d.items.filter(function (x) { return x.id === planId; })[0];
    if (!pl) return { ok: false, msg: 'الخطة مش موجودة' };
    if (!String(o.kind || '').trim()) return { ok: false, msg: 'اكتب نوع البند (حشو/جذور/طربوش...)' };
    var price = num(o.price);
    if (price <= 0) return { ok: false, msg: 'سعر البند لازم يكون أكبر من صفر' };
    var pct = Math.max(0, Math.min(100, num(o.insurancePct)));
    var item = { id: uid('PI'), tooth: String(o.tooth || '').trim(), kind: String(o.kind).trim(), price: price,
      insurancePct: pct, insuranceApproved: false, status: 'مقترح', sessions: [], replaces: o.replaces || '',
      lab: o.labCost ? { cost: num(o.labCost), vendor: o.labVendor || '', status: 'لم يُطلب', dueAt: o.labDueAt || '' } : null,
      note: o.note || '', at: nowIso() };
    pl.items.push(item); save('clinic.plans', d);
    return { ok: true, item: item };
  }
  /* تغيير حالة بند: مقترح ← معتمد ← بدأ ← خلص، أو ملغي/متبدل */
  function setItemStatus(planId, itemId, status, o) {
    o = o || {};
    var d = planDb(), pl = d.items.filter(function (x) { return x.id === planId; })[0];
    if (!pl) return { ok: false, msg: 'الخطة مش موجودة' };
    var it = pl.items.filter(function (x) { return x.id === itemId; })[0];
    if (!it) return { ok: false, msg: 'البند مش موجود' };
    if (ITEM_STATES.indexOf(status) < 0) return { ok: false, msg: 'حالة بند غير معروفة' };
    if (status === 'بدأ' && it.status !== 'معتمد') return { ok: false, msg: 'البند لازم يتعتمد قبل ما يبدأ' };
    if (status === 'خلص' && it.status !== 'بدأ') return { ok: false, msg: 'البند لازم يكون بدأ قبل ما يخلص' };
    if (status === 'متبدل' && !o.replacesWith) return { ok: false, msg: 'التبديل محتاج البند الجديد' };
    it.history = it.history || []; it.history.push({ from: it.status, to: status, at: nowIso(), by: me().name, note: o.note || '' });
    it.status = status;
    if (status === 'متبدل') it.replacedBy = o.replacesWith;
    save('clinic.plans', d);
    return { ok: true, item: it };
  }
  /* جلسة على بند: ممنوعة لو البند ملغي/خلص، أو لو الطربوش عند المعمل */
  function addSession(planId, itemId, o) {
    o = o || {};
    var d = planDb(), pl = d.items.filter(function (x) { return x.id === planId; })[0];
    if (!pl) return { ok: false, msg: 'الخطة مش موجودة' };
    var it = pl.items.filter(function (x) { return x.id === itemId; })[0];
    if (!it) return { ok: false, msg: 'البند مش موجود' };
    if (it.status === 'ملغي' || it.status === 'متبدل') return { ok: false, msg: 'البند ' + it.status + ' — مفيش جلسات' };
    if (it.status === 'خلص') return { ok: false, msg: 'البند خلص' };
    if (it.lab && it.lab.status === 'عند المعمل') return { ok: false, msg: 'البند عند المعمل (' + (it.lab.vendor || '') + ') — الجلسة بتتأجل لحد ما يرجع' };
    var at = new Date(o.at || Date.now());
    if (!isFinite(at.getTime())) return { ok: false, msg: 'وقت الجلسة مش مفهوم' };
    var rec = { id: uid('SS'), at: at.toISOString(), note: o.note || '', status: o.status || 'مجدولة', by: me().name, at2: nowIso() };
    it.sessions.push(rec); save('clinic.plans', d);
    return { ok: true, session: rec };
  }
  /* حالة المعمل: طلب/رجع/متأخر — والتأخير بيأجل الجلسة */
  function setLab(planId, itemId, o) {
    o = o || {};
    var d = planDb(), pl = d.items.filter(function (x) { return x.id === planId; })[0];
    if (!pl) return { ok: false, msg: 'الخطة مش موجودة' };
    var it = pl.items.filter(function (x) { return x.id === itemId; })[0];
    if (!it) return { ok: false, msg: 'البند مش موجود' };
    if (!it.lab) return { ok: false, msg: 'البند مالوش معمل' };
    it.lab.status = o.status || it.lab.status;
    if (o.cost != null) it.lab.cost = num(o.cost);
    if (o.vendor) it.lab.vendor = o.vendor;
    if (o.dueAt) it.lab.dueAt = o.dueAt;
    it.lab.updatedAt = nowIso();
    save('clinic.plans', d);
    return { ok: true, lab: it.lab };
  }
  function addPayment(planId, o) {
    o = o || {};
    var d = planDb(), pl = d.items.filter(function (x) { return x.id === planId; })[0];
    if (!pl) return { ok: false, msg: 'الخطة مش موجودة' };
    var amt = num(o.amount);
    if (amt <= 0) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var rec = { id: uid('PM'), amount: amt, method: o.method || 'كاش', note: o.note || '', at: nowIso(), by: me().name };
    pl.payments.push(rec); save('clinic.plans', d);
    return { ok: true, payment: rec };
  }
  /* موافقة مسبقة من التأمين على بند بعينه */
  function approveItemInsurance(planId, itemId, approved) {
    var d = planDb(), pl = d.items.filter(function (x) { return x.id === planId; })[0];
    if (!pl) return { ok: false, msg: 'الخطة مش موجودة' };
    var it = pl.items.filter(function (x) { return x.id === itemId; })[0];
    if (!it) return { ok: false, msg: 'البند مش موجود' };
    it.insuranceApproved = !!approved; it.insuranceApprovedAt = nowIso();
    save('clinic.plans', d);
    return { ok: true, item: it };
  }
  /* إجماليات الخطة: الإجمالي، التأمين، على المريض، المدفوع، الباقي، وحالة كل سن */
  function planTotals(plan) {
    plan = typeof plan === 'string' ? planById(plan) : plan;
    if (!plan) return null;
    var active = plan.items.filter(function (x) { return x.status !== 'ملغي' && x.status !== 'متبدل'; });
    var total = active.reduce(function (a, x) { return a + num(x.price); }, 0);
    var insurance = active.reduce(function (a, x) { return a + (x.insuranceApproved ? num(x.price) * num(x.insurancePct) / 100 : 0); }, 0);
    var labCost = active.reduce(function (a, x) { return a + (x.lab ? num(x.lab.cost) : 0); }, 0);
    var paid = plan.payments.reduce(function (a, x) { return a + num(x.amount); }, 0);
    var patientShare = total - insurance;
    var byStatus = {};
    plan.items.forEach(function (x) { byStatus[x.status] = (byStatus[x.status] || 0) + 1; });
    var byTooth = {};
    plan.items.forEach(function (x) {
      if (!x.tooth) return;
      var prev = byTooth[x.tooth];
      if (!prev || new Date(x.at) > new Date(prev.at)) byTooth[x.tooth] = { kind: x.kind, status: x.status, at: x.at };
    });
    return { patient: plan.patient, total: total, insurance: insurance, patientShare: patientShare, paid: paid,
      remaining: patientShare - paid, labCost: labCost, items: plan.items.length, active: active.length,
      byStatus: byStatus, byTooth: byTooth, cancelled: plan.items.filter(function (x) { return x.status === 'ملغي'; }).length };
  }

  /* ===== طبقة توافق: شاشات الهب والتقارير في shell.js بتقرا من هنا =====
     بتشتغل على نفس بيانات المواعيد والملفات الحقيقية، مفيش مخزن تاني. */
  function todayISO() { return window.QDay.iso(); }
  function hhmm(iso) { var d = new Date(iso); return isFinite(d.getTime()) ? ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) : ''; }
  function dayOf(iso) { var d = new Date(iso); return isFinite(d.getTime()) ? window.QDay.iso(d) : ''; }
  var ST_MAP = { 'محجوز': 'منتظر', 'حضر': 'خلص', 'ملغي': 'ملغي', 'لم يحضر': 'لم يحضر', 'تأجيل': 'منتظر' };
  function loadClinic() {
    var ap = apptDb().items, files = fileDb().items;
    var names = [];
    ap.forEach(function (a) { if (a.patient && names.indexOf(a.patient) < 0) names.push(a.patient); });
    files.forEach(function (f) { if (f.patient && names.indexOf(f.patient) < 0) names.push(f.patient); });
    var idOf = function (n) { return 'PT-' + (names.indexOf(n) + 1); };
    var patients = names.map(function (n) { return { id: idOf(n), name: n }; });
    var visits = files.map(function (f) {
      return { id: f.id, pid: idOf(f.patient), date: dayOf(f.at), time: hhmm(f.at), status: 'خلص', dx: f.diagnosis || '',
        items: [], paid: 0, type: 'كشف', total: num(f.due), provider: f.provider || '', at: f.at, due: num(f.due) };
    }).concat(ap.map(function (a) {
      return { id: a.id, pid: idOf(a.patient), date: dayOf(a.at), time: hhmm(a.at), status: ST_MAP[a.status] || 'منتظر',
        dx: a.service || '', items: [], paid: 0, type: 'كشف', total: 0, price: num(a.price),
        provider: a.provider || '', at: a.at, due: 0, appt: true };
    }));
    return { patients: patients, visits: visits, appts: ap };
  }
  function visitTotal(v) { return num(v && v.total); }
  function clinicStats() {
    var c = loadClinic(), t = todayISO();
    var mv = new Date(); mv.setDate(1); var mFrom = window.QDay.iso(mv);
    var done = c.visits.filter(function (v) { return v.status === 'خلص'; });
    var today = c.visits.filter(function (v) { return v.date === t; });
    var dues = c.visits.reduce(function (a, v) { return a + Math.max(0, visitTotal(v) - num(v.paid)); }, 0);
    var revenue = done.reduce(function (a, v) { return a + num(v.paid); }, 0);
    var month = done.filter(function (v) { return v.date >= mFrom && v.date <= t; });
    var st = load('clinic.settings', {});
    var doneToday = today.filter(function (v) { return v.status === 'خلص' && !v.appt; }).length;
    var charged = done.reduce(function (a, v) { return a + visitTotal(v); }, 0);
    return { doneToday: doneToday, charged: charged,
      todayCount: today.filter(function (v) { return v.appt; }).length, waiting: today.filter(function (v) { return v.status === 'منتظر'; }).length,
      inside: today.filter(function (v) { return v.status === 'داخل'; }).length,
      upcoming: c.visits.filter(function (v) { return v.date > t && v.status === 'منتظر'; }).length,
      canceledToday: today.filter(function (v) { return v.status === 'ملغي'; }).length,
      patients: c.patients.length, dues: dues, revenue: revenue, monthVisits: month.filter(function (v) { return !v.appt; }).length,
      avgVisit: (function () { var mf = month.filter(function (v) { return !v.appt; });
        return mf.length ? Math.round(mf.reduce(function (a, v) { return a + visitTotal(v); }, 0) / mf.length) : 0; })(),
      reVisits: done.filter(function (v) { return v.type === 'إعادة'; }).length,
      feeNew: num(st.feeNew) || 0, feeRe: num(st.feeRe) || 0,
      settings: { doctor: st.doctor || 'العيادة' } };
  }

  window.QClinic = { load: loadClinic, today: todayISO, visitTotal: visitTotal, stats: clinicStats, book: book, createPlan: createPlan, plans: plans, plan: planById, addPlanItem: addPlanItem, setItemStatus: setItemStatus, addSession: addSession, setLab: setLab, addPayment: addPayment, approveItemInsurance: approveItemInsurance, planTotals: planTotals, appts: appts, setApptStatus: setApptStatus, reschedule: reschedule, noShows: noShows,
    patientFile: patientFile, addVisit: addVisit, addRx: addRx, canSeeClinical: canSeeClinical,
    splitInsurance: splitInsurance, openClaim: openClaim, settleClaim: settleClaim, claims: claims, claimSummary: claimSummary,
    addProvider: addProvider, providers: providers, providerShare: providerShare };
})();
