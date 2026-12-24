/* QARAR 2 — طبقة الخدمات: عهدة قطع بتتسلم وتتستلم بعدد وحالة، وزيارات موقع بفني ووقت.
   الافتراض اللي بتكسره عائلة الخدمات: العميل بيسيب حاجة عندك (قطع/جهاز/سيارة)،
   فلازم العدد والحالة يتسجلوا وقت الاستلام ووقت التسليم، والفرق يبان مش يضيع.
   ومعاها جدولة فنيين على وقت (زيارة موقع) بمنع تعارض. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function nowIso() { return new Date().toISOString(); }
  function me() { try { return (window.QSec && window.QSec.me) ? window.QSec.me() : { name: '' }; } catch (e) { return { name: '' }; } }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }

  /* ===== عهدة القطع ===== */
  function custodyDb() { var d = load('service.custody', { items: [] }); d.items = d.items || []; return d; }
  function custody(jobId) { return custodyDb().items.filter(function (x) { return !jobId || x.jobId === jobId; }); }
  /* استلام قطع: عدد وحالة لكل بند */
  function intake(o) {
    o = o || {};
    var jobId = String(o.jobId || '').trim();
    if (!jobId) return { ok: false, msg: 'العهدة لازم تكون على شغلة' };
    var items = (o.items || []).filter(function (x) { return String(x.desc || '').trim() && num(x.qty) > 0; });
    if (!items.length) return { ok: false, msg: 'سجّل القطع: الوصف والعدد' };
    var bad = items.filter(function (x) { return !String(x.condition || '').trim(); });
    if (bad.length) return { ok: false, msg: 'كل قطعة محتاجة حالتها وقت الاستلام (سليم/ممزق/بقعة/مكسور)' };
    var d = custodyDb();
    var rec = { id: uid('CU'), jobId: jobId, client: o.client || '', at: nowIso(), by: me().name, direction: 'استلام',
      items: items.map(function (x) { return { desc: String(x.desc).trim(), qty: num(x.qty), condition: x.condition, note: x.note || '' }; }) };
    d.items.push(rec); save('service.custody', d);
    audit('استلام عهدة على ' + jobId + ': ' + items.length + ' بند', { module: 'service' });
    return { ok: true, custody: rec };
  }
  /* تسليم القطع: تراكمي (تسليم جزئي مسموح) وبيرجع الفرق والمسؤولية */
  function handover(o) {
    o = o || {};
    var jobId = String(o.jobId || '').trim();
    var inRec = custodyDb().items.filter(function (x) { return x.jobId === jobId && x.direction === 'استلام'; }).slice(-1)[0];
    if (!inRec) return { ok: false, msg: 'مفيش استلام مسجل للشغلة دي — مينفعش تسليم من غير عهدة' };
    var items = (o.items || []).filter(function (x) { return String(x.desc || '').trim() && num(x.qty) > 0; });
    if (!items.length) return { ok: false, msg: 'سجّل القطع المسلَّمة' };
    var before = held(jobId);
    var diffs = [], liability = 0;
    items.forEach(function (x) {
      var h = before.filter(function (b) { return b.desc === String(x.desc).trim(); })[0];
      if (!h) { diffs.push({ desc: String(x.desc).trim(), kind: 'قطعة مش في العهدة' }); return; }
      if (num(x.qty) > h.qty) diffs.push({ desc: h.desc, kind: 'تسليم أكتر من العهدة', expected: h.qty, returned: num(x.qty) });
      if (x.condition && h.condition && String(x.condition) !== String(h.condition)) {
        diffs.push({ desc: h.desc, kind: 'تغير حالة', from: h.condition, to: x.condition });
      }
      if (x.lost) {
        /* قطعة ضاعت أو اتلفت = تعويض التزام على المحل */
        var amt = num(x.compensation);
        if (!amt) return;
        liability += amt;
        diffs.push({ desc: h.desc, kind: 'ضياع/تلف', compensation: amt });
      }
    });
    var d = custodyDb();
    var rec = { id: uid('CU'), jobId: jobId, client: inRec.client, at: nowIso(), by: me().name, direction: 'تسليم',
      items: items.map(function (x) { return { desc: String(x.desc).trim(), qty: num(x.qty), condition: x.condition || '', note: x.note || '', lost: !!x.lost, compensation: num(x.compensation) }; }),
      diffs: diffs, liability: liability, partial: !!o.partial };
    d.items.push(rec); save('service.custody', d);
    if (liability > 0) {
      var lb = load('service.liabilities', { items: [] }); lb.items = lb.items || [];
      lb.items.push({ id: uid('LB'), jobId: jobId, client: inRec.client, amount: liability, kind: 'تعويض ضياع/تلف',
        settled: false, at: nowIso(), by: me().name, note: o.note || '' });
      save('service.liabilities', lb);
    }
    audit('تسليم عهدة ' + jobId + ' · فروقات ' + diffs.length + (liability ? ' · تعويض ' + Math.round(liability) : ''), { module: 'service' });
    return { ok: true, custody: rec, diffs: diffs, liability: liability, stillHeld: held(jobId) };
  }
  /* رصيد العهدة الحالي: اللي لسه عند المحل */
  function held(jobId) {
    var rows = custodyDb().items.filter(function (x) { return !jobId || x.jobId === jobId; });
    var out = {};
    rows.forEach(function (r) {
      var sign = r.direction === 'استلام' ? 1 : -1;
      (r.items || []).forEach(function (it) {
        out[it.desc] = out[it.desc] || { desc: it.desc, qty: 0, condition: it.condition, since: r.at };
        out[it.desc].qty += sign * num(it.qty);
      });
    });
    return Object.keys(out).map(function (k) { return out[k]; }).filter(function (x) { return x.qty > 0; });
  }
  /* حاجة ماتستلمتش من مدة: تخزين ومسؤولية وتنبيه — وسياسة تصرف بعد المدة */
  function uncollected(days) {
    var lim = num(days || 30), cut = Date.now() - lim * 86400000;
    var rows = custodyDb().items.filter(function (x) { return x.direction === 'استلام' && new Date(x.at).getTime() < cut; });
    return rows.map(function (r) {
      var still = held(r.jobId);
      return { jobId: r.jobId, client: r.client, since: r.at, days: Math.floor((Date.now() - new Date(r.at).getTime()) / 86400000), held: still };
    }).filter(function (x) { return x.held.length; });
  }
  /* تسعير بالقطعة ونوع الخدمة: نفس القطعة بسعر مختلف حسب غسيل/كي/دراي كلين */
  function piecePrice(o) {
    o = o || {};
    var tbl = load('service.priceList', { items: [] }).items || [];
    var row = tbl.filter(function (x) { return x.piece === o.piece && x.service === o.service; })[0];
    if (!row) return { ok: false, msg: 'مفيش سعر مسجل لـ«' + (o.piece || '') + ' — ' + (o.service || '') + '»' };
    var qty = num(o.qty) || 1;
    return { ok: true, unit: num(row.price), total: num(row.price) * qty, qty: qty };
  }
  function setPiecePrice(piece, service, price) {
    var d = load('service.priceList', { items: [] }); d.items = d.items || [];
    var row = d.items.filter(function (x) { return x.piece === piece && x.service === service; })[0];
    if (row) row.price = num(price); else d.items.push({ piece: piece, service: service, price: num(price) });
    save('service.priceList', d);
    return { ok: true };
  }

  /* ===== زيارات الموقع: فني ووقت ومنع تعارض ===== */
  function visitDb() { var d = load('service.visits', { items: [] }); d.items = d.items || []; return d; }
  function visits(jobId) { return visitDb().items.filter(function (x) { return !jobId || x.jobId === jobId; }).sort(function (a, b) { return new Date(a.at) - new Date(b.at); }); }
  /* ملف الفني: مهارات ومنطقة تغطية وساعات عمل ووقت سفر */
  function techDb() { var d = load('service.techs', { items: [] }); d.items = d.items || []; return d; }
  function addTech(o) {
    o = o || {};
    var nm = String(o.name || '').trim();
    if (!nm) return { ok: false, msg: 'اكتب اسم الفني' };
    var d = techDb();
    if (d.items.some(function (x) { return x.name === nm; })) return { ok: false, msg: 'الفني مسجل' };
    var rec = { id: uid('TC'), name: nm, skills: o.skills || [], area: o.area || '',
      workFrom: o.workFrom || '09:00', workTo: o.workTo || '18:00', travelMin: num(o.travelMin) || 30 };
    d.items.push(rec); save('service.techs', d);
    return { ok: true, tech: rec };
  }
  function techs() { return techDb().items; }
  function scheduleVisit(o) {
    o = o || {};
    var at = new Date(o.at);
    if (!isFinite(at.getTime())) return { ok: false, msg: 'وقت الزيارة مش مفهوم' };
    if (at.getTime() < Date.now() - 60000) return { ok: false, msg: 'مينفعش جدولة زيارة في الماضي' };
    var tech = String(o.technician || '').trim();
    if (!tech) return { ok: false, msg: 'اختار الفني' };
    var dur = num(o.durationMin) || 60;
    var techRec = techDb().items.filter(function (x) { return x.name === tech; })[0];
    if (techRec) {
      if (o.skill && (techRec.skills || []).length && techRec.skills.indexOf(o.skill) < 0) return { ok: false, msg: 'الفني ' + tech + ' مش مسجل إنه بيعمل «' + o.skill + '»' };
      var hh = at.getHours() * 60 + at.getMinutes();
      var f = techRec.workFrom.split(':'), t2 = techRec.workTo.split(':');
      var from = Number(f[0]) * 60 + Number(f[1]), to = Number(t2[0]) * 60 + Number(t2[1]);
      if (hh < from || hh + dur > to) return { ok: false, msg: 'الزيارة بره ساعات عمل ' + tech + ' (' + techRec.workFrom + '–' + techRec.workTo + ')' };
    }
    var travel = techRec ? num(techRec.travelMin) : 0;
    /* التعارض مش تداخل الشغل بس: وقت السفر بين الزيارتين جزء من الجدول */
    var clash = visitDb().items.filter(function (v) {
      if (v.technician !== tech || v.status === 'ملغية') return false;
      var s1 = new Date(v.at).getTime(), e1 = s1 + num(v.durationMin) * 60000 + travel * 60000;
      var s2 = at.getTime(), e2 = s2 + dur * 60000 + travel * 60000;
      return s1 < e2 && s2 < e1;
    })[0];
    if (clash) return { ok: false, msg: 'الفني ' + tech + ' عنده زيارة في نفس الوقت (' + (window.QAr ? window.QAr.dateTime(clash.at) : clash.at) + ') — وقت السفر محسوب (' + travel + ' دقيقة)' };
    var d = visitDb();
    var rec = { id: uid('SV'), jobId: o.jobId || '', client: o.client || '', technician: tech, at: at.toISOString(),
      durationMin: dur, address: o.address || '', status: 'مجدولة', note: o.note || '', by: me().name };
    d.items.push(rec); save('service.visits', d);
    audit('زيارة موقع ' + tech + ' — ' + at.toISOString(), { module: 'service' });
    return { ok: true, visit: rec };
  }
  function visitStatus(id, status, note) {
    var d = visitDb(), v = d.items.filter(function (x) { return x.id === id; })[0];
    if (!v) return { ok: false, msg: 'الزيارة مش موجودة' };
    if (['مجدولة', 'تمت', 'ملغية', 'لم يحضر الفني'].indexOf(status) < 0) return { ok: false, msg: 'حالة زيارة غير معروفة' };
    v.status = status; v.statusAt = nowIso(); v.statusNote = note || '';
    save('service.visits', d);
    return { ok: true, visit: v };
  }

  /* شغلة طارئة: بتزحزح زيارات الفني بعد وقت معين */
  function shiftVisits(technician, afterAt, minutes, reason) {
    var d = visitDb(), cut = new Date(afterAt).getTime(), moved = [];
    d.items.forEach(function (v) {
      if (v.technician !== technician || v.status !== 'مجدولة') return;
      if (new Date(v.at).getTime() < cut) return;
      v.moves = v.moves || [];
      v.moves.push({ from: v.at, reason: reason || 'شغلة طارئة', at: nowIso(), by: me().name });
      v.at = new Date(new Date(v.at).getTime() + num(minutes) * 60000).toISOString();
      moved.push(v.id);
    });
    save('service.visits', d);
    audit('إعادة جدولة ' + moved.length + ' زيارة لـ' + technician + ' (+' + minutes + ' دقيقة)', { module: 'service' });
    return { ok: true, moved: moved.length };
  }
  /* إثبات وصول ومغادرة وتوقيع العميل */
  function proveVisit(id, o) {
    o = o || {};
    var d = visitDb(), v = d.items.filter(function (x) { return x.id === id; })[0];
    if (!v) return { ok: false, msg: 'الزيارة مش موجودة' };
    if (o.arrivedAt) v.arrivedAt = o.arrivedAt;
    if (o.leftAt) v.leftAt = o.leftAt;
    if (o.signature) v.signature = String(o.signature).trim();
    if (o.failed) { v.status = 'فشلت'; v.failReason = o.failReason || ''; v.failFee = num(o.failFee); }
    save('service.visits', d);
    return { ok: true, visit: v };
  }
  /* مخزون العربية: قطع مع الفني بتتصرف وترجع وتتسوى آخر اليوم */
  function vanDb() { var d = load('service.van', { items: [] }); d.items = d.items || []; return d; }
  function vanIssue(technician, sku, qty) {
    var it = window.QItems ? window.QItems.find(sku) : null;
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    var q = num(qty);
    if (q <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    if (num(it.stock) < q) return { ok: false, msg: 'رصيد المخزن ' + it.stock + ' بس' };
    var adjVan = window.QItems.adjust(it.id, -q, 'صرف لمخزون العربية — ' + technician, '',
      { kind: 'transfer' });
    if (!adjVan.ok) return adjVan;
    var d = vanDb();
    d.items.push({ id: uid('VN'), technician: technician, sku: it.sku, label: window.QItems.label(it), qty: q, direction: 'صرف', at: nowIso(), by: me().name });
    save('service.van', d);
    return { ok: true, van: vanOnHand(technician) };
  }
  function vanReturn(technician, sku, qty, usedQty) {
    var it = window.QItems ? window.QItems.find(sku) : null;
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    var q = num(qty), used = num(usedQty);
    var onHand = (vanOnHand(technician).filter(function (x) { return x.sku === it.sku; })[0] || { qty: 0 }).qty;
    if (q + used > onHand + 0.0001) return { ok: false, msg: 'مع الفني ' + onHand + ' بس من «' + window.QItems.label(it) + '»' };
    if (q > 0) window.QItems.adjust(it.id, q, 'رجوع من مخزون العربية — ' + technician, '');
    var d = vanDb();
    d.items.push({ id: uid('VN'), technician: technician, sku: it.sku, label: window.QItems.label(it), qty: q, used: used, direction: 'تسوية', at: nowIso(), by: me().name });
    save('service.van', d);
    return { ok: true, van: vanOnHand(technician) };
  }
  function vanOnHand(technician) {
    var out = {};
    vanDb().items.filter(function (x) { return x.technician === technician; }).forEach(function (r) {
      out[r.sku] = out[r.sku] || { sku: r.sku, label: r.label, qty: 0 };
      if (r.direction === 'صرف') out[r.sku].qty += num(r.qty);
      else out[r.sku].qty -= num(r.qty) + num(r.used);
    });
    return Object.keys(out).map(function (k) { return out[k]; });
  }


  /* ===== القطعة بكودها: مسارين في نفس الوقت (طلب العميل + دفعة التشغيل) ===== */
  var PIECE_STATES = ['مستلمة', 'في الغسيل', 'في الكي', 'جاهزة', 'اتسلمت', 'تالفة', 'ضاعت'];
  function pieceDb() { var d = load('service.pieces', { items: [] }); d.items = d.items || []; return d; }
  function pieces(jobId) { return pieceDb().items.filter(function (x) { return !jobId || x.jobId === jobId; }); }
  function nextPieceCode(offset) {
    var n = pieceDb().items.length + 1 + num(offset || 0);
    return 'PC-' + String(n).padStart(4, '0');
  }
  /* استلام بقطع بكودات: الحالة والقيمة المصرح بيها والعيوب السابقة لكل قطعة */
  function intakePieces(o) {
    o = o || {};
    var jobId = String(o.jobId || '').trim();
    if (!jobId) return { ok: false, msg: 'القطع لازم تكون على طلب' };
    var items = (o.items || []).filter(function (x) { return String(x.desc || '').trim(); });
    if (!items.length) return { ok: false, msg: 'سجّل القطع' };
    var bad = items.filter(function (x) { return !String(x.condition || '').trim(); });
    if (bad.length) return { ok: false, msg: 'كل قطعة محتاجة حالتها وقت الاستلام' };
    var d = pieceDb(), made = [];
    items.forEach(function (x, idx) {
      var code = nextPieceCode(idx);
      var rec = { code: code, jobId: jobId, client: o.client || '', desc: String(x.desc).trim(),
        condition: x.condition, preExisting: x.preExisting || '', photoNote: x.photoNote || '',
        declaredValue: num(x.declaredValue), service: o.service || 'غسيل', status: 'مستلمة',
        intakeAt: nowIso(), by: me().name, batch: o.batch || '' };
      d.items.push(rec); made.push(rec);
    });
    save('service.pieces', d);
    audit('استلام ' + made.length + ' قطعة على ' + jobId + ' (' + made[0].code + '…)', { module: 'service' });
    return { ok: true, pieces: made };
  }
  function setPieceStatus(code, status, note) {
    var d = pieceDb(), p = d.items.filter(function (x) { return x.code === code; })[0];
    if (!p) return { ok: false, msg: 'القطعة مش موجودة' };
    if (PIECE_STATES.indexOf(status) < 0) return { ok: false, msg: 'حالة قطعة غير معروفة' };
    p.history = p.history || []; p.history.push({ from: p.status, to: status, at: nowIso(), by: me().name, note: note || '' });
    p.status = status; save('service.pieces', d);
    return { ok: true, piece: p };
  }
  /* حالة الطلب مشتقة من حالة القطع: طلب 10 قطع ممكن 8 خلصوا و2 في الكي */
  function orderStatus(jobId) {
    var list = pieces(jobId), out = {};
    list.forEach(function (p) { out[p.status] = (out[p.status] || 0) + 1; });
    var done = (out['اتسلمت'] || 0), total = list.length;
    return { jobId: jobId, total: total, byStatus: out, ready: (out['جاهزة'] || 0),
      open: total - done, done: done, allDone: total > 0 && done === total };
  }
  /* قاعدة التعويض من التعريف: حد أقصى كنسبة/مضاعف + سقف مبلغ + اعتماد لو عدّى */
  function liabilityRule(def) {
    var r = (def && def.service && def.service.liability) || {};
    return { multiplier: num(r.multiplier) || 2, maxCap: num(r.maxCap) || 500, approveAbove: num(r.approveAbove) || 300 };
  }
  function compensationFor(piece, def, opts) {
    var rule = liabilityRule(def);
    opts = opts || {};
    var svc = num(opts.servicePrice) || num(piece.servicePrice) || 0;
    var base = svc ? svc * rule.multiplier : 0;
    var declared = num(piece.declaredValue);
    var amt = declared ? Math.min(declared, rule.maxCap, base || declared) : Math.min(base, rule.maxCap);
    if (!amt && declared) amt = Math.min(declared, rule.maxCap);
    return { amount: amt, multiplier: rule.multiplier, maxCap: rule.maxCap,
      needsApproval: amt > rule.approveAbove, approveAbove: rule.approveAbove, declared: declared };
  }
  /* تسليم بقطع: التالف بيحسب تعويضه بقاعدة وبيتخصم من المستحق (مش كاش ولا رصيد) */
  function deliverPieces(o) {
    o = o || {};
    var d = pieceDb();
    var codes = o.codes || [];
    if (!codes.length) return { ok: false, msg: 'اختار القطع المسلَّمة' };
    var out = [], liability = 0, needApproval = [];
    for (var i = 0; i < codes.length; i++) {
      var p = d.items.filter(function (x) { return x.code === codes[i]; })[0];
      if (!p) return { ok: false, msg: 'قطعة مش موجودة: ' + codes[i] };
      if (p.status === 'اتسلمت') return { ok: false, msg: 'القطعة ' + p.code + ' اتسلمت قبل كده' };
      var damaged = !!o.damaged && o.damaged.indexOf(p.code) > -1;
      if (damaged) {
        var comp = compensationFor(p, o.def, { servicePrice: o.servicePrice });
        p.status = 'تالفة';
        p.compensation = comp.amount; p.compensationRule = { multiplier: comp.multiplier, maxCap: comp.maxCap };
        liability += comp.amount;
        if (comp.needsApproval) needApproval.push(p.code);
        out.push({ code: p.code, status: 'تالفة', compensation: comp.amount });
      } else {
        p.status = 'اتسلمت'; p.deliveredAt = nowIso();
        out.push({ code: p.code, status: 'اتسلمت' });
      }
    }
    if (needApproval.length && !String(o.approver || '').trim()) {
      return { ok: false, needApproval: needApproval, msg: 'التعويض عدّى حد الاعتماد (' + liabilityRule(o.def).approveAbove + ') — محتاج اعتماد مدير' };
    }
    save('service.pieces', d);
    if (liability > 0) {
      var lb = load('service.liabilities', { items: [] }); lb.items = lb.items || [];
      lb.items.push({ id: uid('LB'), jobId: o.jobId || (out[0] && out[0].code) || '', amount: liability,
        kind: 'تعويض تلف — بيتخصم من المستحق', settled: false, at: nowIso(), by: me().name, approver: o.approver || '', note: o.note || '' });
      save('service.liabilities', lb);
    }
    return { ok: true, delivered: out, liability: liability, deductedFromDue: liability };
  }
  function liabilities(jobId) {
    var d = load('service.liabilities', { items: [] }); d.items = d.items || [];
    return d.items.filter(function (x) { return !jobId || x.jobId === jobId; });
  }
  /* رسوم تخزين بعد مدة من الجاهزية + سياسة تصرف بعد مدة أطول */
  function storageFees(o) {
    o = o || {};
    var freeDays = num(o.freeDays || 3), perDay = num(o.perDay || 10), disposeAfter = num(o.disposeAfter || 30);
    var list = pieces(o.jobId).filter(function (p) { return p.status === 'جاهزة'; });
    return list.map(function (p) {
      var readyAt = (p.history || []).filter(function (h) { return h.to === 'جاهزة'; }).slice(-1)[0];
      var since = readyAt ? new Date(readyAt.at).getTime() : new Date(p.intakeAt).getTime();
      var days = Math.floor((Date.now() - since) / 86400000);
      var billable = Math.max(0, days - freeDays);
      return { code: p.code, desc: p.desc, client: p.client, days: days, fee: billable * perDay,
        disposeEligible: days >= disposeAfter };
    });
  }
  /* تصرف في القطعة بعد مدة: باعتماد وتوثيق المحاولات */
  function disposePiece(code, o) {
    o = o || {};
    var ap = String(o.approver || '').trim();
    if (!ap) return { ok: false, msg: 'التصرف في قطعة العميل محتاج اعتماد' };
    if (!num(o.attempts)) return { ok: false, msg: 'سجّل عدد محاولات التواصل قبل التصرف' };
    var d = pieceDb(), p = d.items.filter(function (x) { return x.code === code; })[0];
    if (!p) return { ok: false, msg: 'القطعة مش موجودة' };
    p.status = 'متصرفة'; p.disposal = { approver: ap, attempts: num(o.attempts), note: o.note || '', at: nowIso() };
    save('service.pieces', d);
    audit('تصرف في قطعة ' + code + ' باعتماد ' + ap, { module: 'service' });
    return { ok: true, piece: p };
  }
  /* تقرير الأمانات اللي ماتستلمتش: بأعمارها وقيمتها */
  function uncollectedPieces(days) {
    var lim = num(days || 7);
    return pieces().filter(function (p) { return p.status !== 'اتسلمت' && p.status !== 'متصرفة'; })
      .map(function (p) { return { code: p.code, desc: p.desc, client: p.client, status: p.status,
        days: Math.floor((Date.now() - new Date(p.intakeAt).getTime()) / 86400000), declaredValue: num(p.declaredValue) }; })
      .filter(function (x) { return x.days >= lim; });
  }

  window.QService = { intakePieces: intakePieces, pieces: pieces, setPieceStatus: setPieceStatus, orderStatus: orderStatus, compensationFor: compensationFor, deliverPieces: deliverPieces, liabilities: liabilities, storageFees: storageFees, disposePiece: disposePiece, uncollectedPieces: uncollectedPieces, liabilityRule: liabilityRule,
    intake: intake, handover: handover, custody: custody, held: held, uncollected: uncollected,
    piecePrice: piecePrice, setPiecePrice: setPiecePrice, addTech: addTech, techs: techs,
    scheduleVisit: scheduleVisit, visits: visits, visitStatus: visitStatus, shiftVisits: shiftVisits, proveVisit: proveVisit,
    vanIssue: vanIssue, vanReturn: vanReturn, vanOnHand: vanOnHand };
})();
