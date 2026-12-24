/* QARAR 2 — طبقة التشغيل للعائلات الأخيرة: حضور تعليمي، شحنة بتتبع ودفع عند التسليم، وعرض عقاري بعمولة.
   الافتراضات اللي بتكسر:
   - التعليم: الحضور والغياب بيتسجلوا بالحصة، والاشتراك بيستحق بالشهر (زي الجيم) والغياب ليه سياسة.
   - الشحن: الشحنة لها بوليصة ووزن ودفع عند التسليم وحالات تتبع بالوقت، وإثبات تسليم.
   - العقارات: العرض له مساحة وسعر وعمولة، والصفقة بتمر بمراحل، والعمولة بتتحسب من قيمة الإغلاق. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  var uidSeq = 0;
  function uid(p) { return p + '-' + Date.now().toString(36) + '-' + (++uidSeq).toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  function nowIso() { return new Date().toISOString(); }
  function me() { try { return (window.QSec && window.QSec.me) ? window.QSec.me() : { name: '' }; } catch (e) { return { name: '' }; } }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }
  function dayKey(d) { return window.QDay.iso(d || Date.now()); }

  /* ===== التعليم: سجل حضور بالحصة ===== */
  function attendDb() { var d = load('ops.attendance', { items: [] }); d.items = d.items || []; return d; }
  function markAttendance(o) {
    o = o || {};
    if (!String(o.student || '').trim()) return { ok: false, msg: 'اكتب اسم الطالب' };
    if (!o.date) return { ok: false, msg: 'اختار تاريخ الحصة' };
    var st = o.status || 'حضر';
    if (['حضر', 'غاب', 'تأخر', 'مأذون'].indexOf(st) < 0) return { ok: false, msg: 'حالة حضور غير معروفة' };
    var d = attendDb();
    var rec = { id: uid('AT'), student: String(o.student).trim(), group: o.group || '', date: o.date, status: st,
      note: o.note || '', at: nowIso(), by: me().name };
    d.items.push(rec); save('ops.attendance', d);
    return { ok: true, attendance: rec };
  }
  function attendanceReport(o) {
    o = o || {};
    var rows = attendDb().items.filter(function (x) {
      if (o.student && x.student !== o.student) return false;
      if (o.group && x.group !== o.group) return false;
      if (o.from && x.date < o.from) return false;
      if (o.to && x.date > o.to) return false;
      return true;
    });
    var byStudent = {};
    rows.forEach(function (x) {
      byStudent[x.student] = byStudent[x.student] || { student: x.student, present: 0, absent: 0, late: 0, excused: 0 };
      if (x.status === 'حضر') byStudent[x.student].present++;
      else if (x.status === 'غاب') byStudent[x.student].absent++;
      else if (x.status === 'تأخر') byStudent[x.student].late++;
      else byStudent[x.student].excused++;
    });
    return { count: rows.length, students: Object.keys(byStudent).map(function (k) { return byStudent[k]; }) };
  }
  /* اشتراك شهري مستحق بالوقت (نفس منطق الجيم) */
  function accrued(totalMonths, monthlyFee, startDate) {
    var m0 = startDate ? new Date(startDate) : new Date();
    var now = new Date();
    var elapsed = (now.getFullYear() - m0.getFullYear()) * 12 + (now.getMonth() - m0.getMonth());
    if (now.getDate() >= m0.getDate()) elapsed += 1;
    elapsed = Math.max(0, Math.min(num(totalMonths), elapsed));
    return { months: elapsed, amount: elapsed * num(monthlyFee) };
  }

  /* ===== الشحن: بوليصة ووزن وتتبع ودفع عند التسليم ===== */
  function shipDb() { var d = load('ops.shipments', { items: [] }); d.items = d.items || []; return d; }
  var SHIP_STATES = ['مسجلة', 'في الفرع', 'في الطريق', 'خرجت للتسليم', 'اتسلمت', 'مرتجعة', 'ملغية'];
  function createShipment(o) {
    o = o || {};
    if (!String(o.client || '').trim()) return { ok: false, msg: 'اكتب اسم العميل' };
    if (!String(o.to || '').trim()) return { ok: false, msg: 'اكتب عنوان التسليم' };
    var weight = num(o.weightKg);
    if (weight <= 0) return { ok: false, msg: 'وزن الشحنة لازم يكون أكبر من صفر' };
    var d = shipDb();
    var rec = { id: uid('SH'), waybill: 'WB-' + String(d.items.length + 1).padStart(4, '0'), client: String(o.client).trim(),
      to: o.to, from: o.from || '', weightKg: weight, ratePerKg: num(o.ratePerKg), cod: num(o.cod),
      freight: weight * num(o.ratePerKg), status: 'مسجلة', timeline: [{ status: 'مسجلة', at: nowIso(), by: me().name }],
      at: nowIso(), by: me().name, proof: null };
    d.items.push(rec); save('ops.shipments', d);
    audit('شحنة ' + rec.waybill + ' — ' + rec.client + ' ' + weight + 'كجم', { module: 'ops' });
    return { ok: true, shipment: rec };
  }
  function shipStatus(waybill, status, note) {
    if (SHIP_STATES.indexOf(status) < 0) return { ok: false, msg: 'حالة شحنة غير معروفة' };
    var d = shipDb(), s = d.items.filter(function (x) { return x.waybill === waybill; })[0];
    if (!s) return { ok: false, msg: 'الشحنة مش موجودة' };
    if (s.status === 'اتسلمت') return { ok: false, msg: 'الشحنة اتسلمت — مفيش تغيير بعد التسليم' };
    s.status = status; s.timeline.push({ status: status, at: nowIso(), by: me().name, note: note || '' });
    save('ops.shipments', d);
    return { ok: true, shipment: s };
  }
  /* تسليم بإثبات: اسم المستلم + وقت — والدفع عند التسليم بيتحصل هنا */
  function deliverShipment(waybill, o) {
    o = o || {};
    var d = shipDb(), s = d.items.filter(function (x) { return x.waybill === waybill; })[0];
    if (!s) return { ok: false, msg: 'الشحنة مش موجودة' };
    if (!String(o.receiver || '').trim()) return { ok: false, msg: 'اسم المستلم مطلوب لإثبات التسليم' };
    if (s.cod > 0 && !o.collected) return { ok: false, msg: 'الشحنة دفع عند التسليم (' + Math.round(s.cod) + ') — سجّل التحصيل قبل التسليم' };
    s.status = 'اتسلمت'; s.proof = { receiver: String(o.receiver).trim(), signature: o.signature || '', at: nowIso(), by: me().name };
    s.collected = num(o.collected);
    s.timeline.push({ status: 'اتسلمت', at: nowIso(), by: me().name, note: 'المستلم: ' + s.proof.receiver });
    save('ops.shipments', d);
    return { ok: true, shipment: s };
  }
  function shipments(filter) {
    filter = filter || {};
    return shipDb().items.filter(function (x) {
      if (filter.status && x.status !== filter.status) return false;
      if (filter.day && dayKey(x.at) !== filter.day) return false;
      return true;
    });
  }
  function shipSummary() {
    var all = shipDb().items;
    return { count: all.length, open: all.filter(function (x) { return x.status !== 'اتسلمت' && x.status !== 'ملغية'; }).length,
      delivered: all.filter(function (x) { return x.status === 'اتسلمت'; }).length,
      freight: all.reduce(function (a, x) { return a + num(x.freight); }, 0),
      codCollected: all.reduce(function (a, x) { return a + num(x.collected); }, 0) };
  }

  /* ===== عهدة تحصيل الدفع عند التسليم: الفلوس بتفضل مع السائق لحد التسوية ===== */
  function codDb() { var d = load('ops.cod', { settles: [] }); d.settles = d.settles || []; return d; }
  /* المفتوح = شحنة اتسلمت وفيها تحصيل ولسه ما اتسوّتش */
  function codOpen() {
    return shipDb().items.filter(function (s) { return s.status === 'اتسلمت' && num(s.collected) > 0 && !s.codSettled; })
      .sort(function (a, b) { return String(a.at).localeCompare(String(b.at)); });
  }
  function daysBetween(iso) {
    var t = new Date(iso).getTime();
    if (!isFinite(t)) return 0;
    return Math.max(0, Math.floor((Date.now() - t) / 86400000));
  }
  function codSummary() {
    var open = codOpen(), settles = codDb().settles, today = window.QDay.iso();
    var total = open.reduce(function (a, s) { return a + num(s.collected); }, 0);
    var todaySettles = settles.filter(function (x) { return String(x.at || '').slice(0, 10) === today; });
    return {
      openCount: open.length, total: total, open: open,
      oldestDays: open.length ? daysBetween(open[0].at) : 0,
      settledToday: todaySettles.reduce(function (a, x) { return a + num(x.amount); }, 0),
      settledTodayCount: todaySettles.length,
      last: settles[0] || null, settles: settles.slice(0, 5)
    };
  }
  /* التسوية: بتقفل الشحنات المفتوحة وتسجل مين استلم الفلوس. التحويل للخزنة اختياري ومتحكوم بنفس قواعد الخزنة.
     وسم الخزنة فريد لكل تسوية ومحفوظ على سجلها نفسه: 'cod-' + معرف التسوية
     (الوسم الثابت 'cod' كان بيخلي التسوية الثانية المختلفة تترفض تعارضًا
     والمطابقة ترجع duplicate ففلوسها ما تتسجلش). إعادة نفس التسوية بنفس
     المعرف (o.settleId) duplicate آمنة بلا حركة ولا سجل جديد، ونفس المعرف
     ببيانات مختلفة تعارض معلن. المعرف ممكن ييجي من المستدعي قبل التنفيذ
     عشان إعادة المحاولة بعد انقطاع تلاقي نفس الوسم. */
  function codReason(driver, count) {
    return 'تسوية عهدة سائق: ' + driver + ' — تحصيل عند التسليم (' + count + ' شحنة)';
  }
  function codSettle(o) {
    o = o || {};
    var settleId = String(o.settleId || o.id || '').trim();
    var driverIn = String(o.driver || '').trim();
    var db0 = codDb();
    var existing = settleId ? db0.settles.filter(function (x) { return x.id === settleId; })[0] : null;
    if (existing) {
      var exTag = existing.cashTag || ('cod-' + existing.id);
      var wayDiff = Array.isArray(o.waybills) &&
        (o.waybills.length !== (existing.waybills || []).length ||
         o.waybills.some(function (w) { return (existing.waybills || []).indexOf(w) < 0; }));
      var amtDiff = o.amount != null && Math.abs(num(o.amount) - num(existing.amount)) > 0.004;
      var drvDiff = !!driverIn && driverIn !== existing.driver;
      if (amtDiff || drvDiff || wayDiff) {
        /* مبلغ/سائق مختلف على وسم مسجل فعلًا: خلي الخزنة تقول التعارض بنفسها
           (رفض مضمون، مفيش حركة جديدة). اختلاف بواليص بس = تعارض يدوي معلن. */
        if ((amtDiff || drvDiff) && existing.toCashbox && existing.cashTag && window.QCashbox && window.QCashbox.addMove) {
          var cmv = window.QCashbox.addMove('تحصيل آجل', amtDiff ? num(o.amount) : num(existing.amount),
            codReason(drvDiff ? driverIn : existing.driver, existing.count), { tag: exTag });
          if (cmv && !cmv.ok) return { ok: false, msg: cmv.msg, settle: existing };
        }
        return { ok: false, settle: existing, msg: 'تعارض تسوية «' + existing.id + '»: التسوية مسجلة أصلًا بـ' +
          Math.round(num(existing.amount)) + ' مع ' + existing.driver +
          ' — البيانات المعدلة ما اتسجلتش، راجع التسويات يدويًا' };
      }
      if (!existing.toCashbox && o.toCashbox) {
        /* تسوية اتقفلت من غير خزنة والمستدعي عايز يحوّلها دلوقتي: نفس الوسم،
           الحركة بتتسجل مرة واحدة وإعادتها بعد كده duplicate. */
        if (!window.QCashbox || !window.QCashbox.addMove) return { ok: false, msg: 'الخزنة مش محمّلة', settle: existing };
        var tmv = window.QCashbox.addMove('تحصيل آجل', num(existing.amount),
          codReason(existing.driver, existing.count), { tag: exTag });
        if (!tmv || !tmv.ok) return { ok: false, msg: (tmv && tmv.msg) || 'الخزنة رفضت الحركة', settle: existing };
        existing.toCashbox = true; existing.cashTag = exTag; save('ops.cod', db0);
        audit('تسوية عهدة ' + Math.round(num(existing.amount)) + ' — ' + existing.driver + ' (للخزنة)', { module: 'ops' });
        return { ok: true, duplicate: !!tmv.duplicate, settle: existing };
      }
      if (existing.toCashbox && existing.cashTag && window.QCashbox && window.QCashbox.addMove) {
        /* إعادة مطابقة: الخزنة نفسها بتأكد duplicate قبل أي حارس */
        var dmv = window.QCashbox.addMove('تحصيل آجل', num(existing.amount),
          codReason(existing.driver, existing.count), { tag: existing.cashTag });
        if (!dmv || !dmv.ok) return { ok: false, msg: (dmv && dmv.msg) || 'الخزنة رفضت الحركة', settle: existing };
        return { ok: true, duplicate: true, settle: existing };
      }
      /* تسوية قديمة بوسم 'cod' الثابت أو من غير خزنة: duplicate من السجل نفسه،
         ممنوع نخلق حركة جديدة بوسم جديد على فلوس اتسجلت خلاص */
      return { ok: true, duplicate: true, settle: existing };
    }
    if (settleId) {
      /* الشحنات اتقفلت واتختمت بمعرف التسوية بس سجل التسوية ما اتحفظش
         (انقطاع بين الحفظين): أعد بناء السجل من الختم، والخزنة duplicate */
      var stamped = shipDb().items.filter(function (s) { return s.codSettleId === settleId; });
      if (stamped.length) {
        var sAmount = stamped.reduce(function (a, s) { return a + num(s.collected); }, 0);
        var sDriver = stamped[0].codSettledBy || driverIn;
        if ((o.amount != null && Math.abs(num(o.amount) - sAmount) > 0.004) || (driverIn && driverIn !== sDriver))
          return { ok: false, msg: 'تعارض تسوية «' + settleId + '»: الشحنات المقفولة بالمعرف ده مجموعها ' +
            Math.round(sAmount) + ' مع ' + sDriver + ' — البيانات المعدلة ما اتسجلتش، راجع التسويات يدويًا' };
        var sTag = stamped[0].codCashTag || ('cod-' + settleId);
        var sDup = false;
        if (o.toCashbox || stamped[0].codCashTag) {
          if (!window.QCashbox || !window.QCashbox.addMove) return { ok: false, msg: 'الخزنة مش محمّلة' };
          var rmv = window.QCashbox.addMove('تحصيل آجل', sAmount, codReason(sDriver, stamped.length), { tag: sTag });
          if (!rmv || !rmv.ok) return { ok: false, msg: (rmv && rmv.msg) || 'الخزنة رفضت الحركة' };
          sDup = !!rmv.duplicate;
        }
        var rrec = { id: settleId, driver: sDriver, amount: sAmount, count: stamped.length,
          waybills: stamped.map(function (s) { return s.waybill; }), at: stamped[0].codSettledAt || nowIso(),
          by: me().name, toCashbox: !!(o.toCashbox || stamped[0].codCashTag),
          cashTag: (o.toCashbox || stamped[0].codCashTag) ? sTag : '', recovered: true };
        db0.settles.unshift(rrec); save('ops.cod', db0);
        return { ok: true, duplicate: sDup, settle: rrec };
      }
    }
    var driver = driverIn;
    if (!driver) return { ok: false, msg: 'اكتب اسم السائق اللي معاه الفلوس' };
    var open = codOpen();
    if (!open.length) return { ok: false, msg: 'مفيش تحصيل مستحق تسوية' };
    var amount = open.reduce(function (a, s) { return a + num(s.collected); }, 0);
    if (!(amount > 0)) return { ok: false, msg: 'مفيش مبلغ يستحق التسوية' };
    if (o.amount != null && Math.abs(num(o.amount) - amount) > 0.004)
      return { ok: false, msg: 'مبلغ التسوية المطلوب (' + Math.round(num(o.amount)) +
        ') مش مطابق لمجموع التحصيل المفتوح (' + Math.round(amount) + ') — التسوية ما اتعملتش' };
    var recId = settleId || uid('CS');
    var tag = 'cod-' + recId;
    var mv = null;
    if (o.toCashbox) {
      if (!window.QCashbox || !window.QCashbox.addMove) return { ok: false, msg: 'الخزنة مش محمّلة' };
      mv = window.QCashbox.addMove('تحصيل آجل', amount, codReason(driver, open.length), { tag: tag });
      if (!mv || !mv.ok) return { ok: false, msg: (mv && mv.msg) || 'الخزنة رفضت الحركة' };
    }
    var d = shipDb();
    open.forEach(function (s) {
      var t = d.items.filter(function (x) { return x.waybill === s.waybill; })[0];
      if (t) { t.codSettled = true; t.codSettledAt = nowIso(); t.codSettledBy = driver;
        t.codSettleId = recId; t.codCashTag = o.toCashbox ? tag : ''; }
    });
    save('ops.shipments', d);
    var db = codDb();
    var rec = { id: recId, driver: driver, amount: amount, count: open.length,
      waybills: open.map(function (s) { return s.waybill; }), at: nowIso(), by: me().name,
      toCashbox: !!o.toCashbox, cashTag: o.toCashbox ? tag : '' };
    db.settles.unshift(rec); save('ops.cod', db);
    audit('تسوية عهدة ' + Math.round(amount) + ' — ' + driver + (o.toCashbox ? ' (للخزنة)' : ''), { module: 'ops' });
    return { ok: true, duplicate: !!(mv && mv.duplicate), settle: rec };
  }

  /* ===== العقارات والوساطة: عرض بعمولة وصفقة بمراحل ===== */
  function listingDb() { var d = load('ops.listings', { items: [] }); d.items = d.items || []; return d; }
  function addListing(o) {
    o = o || {};
    if (!String(o.title || '').trim()) return { ok: false, msg: 'اكتب عنوان العرض' };
    var price = num(o.price);
    if (price <= 0) return { ok: false, msg: 'سعر العرض لازم يكون أكبر من صفر' };
    var d = listingDb();
    var rec = { id: uid('LS'), title: String(o.title).trim(), kind: o.kind || 'بيع', areaM2: num(o.areaM2),
      price: price, commissionPct: num(o.commissionPct), owner: o.owner || '', status: 'متاح', at: nowIso(), by: me().name,
      deals: [] };
    d.items.push(rec); save('ops.listings', d);
    return { ok: true, listing: rec };
  }
  function openDeal(listingId, o) {
    o = o || {};
    var d = listingDb(), l = d.items.filter(function (x) { return x.id === listingId; })[0];
    if (!l) return { ok: false, msg: 'العرض مش موجود' };
    if (!String(o.client || '').trim()) return { ok: false, msg: 'اكتب اسم العميل' };
    var deal = { id: uid('DL'), client: String(o.client).trim(), price: num(o.price) || l.price,
      commissionPct: o.commissionPct != null ? num(o.commissionPct) : num(l.commissionPct),
      stage: 'تفاوض', at: nowIso(), history: [{ stage: 'تفاوض', at: nowIso(), by: me().name }] };
    l.deals.push(deal); save('ops.listings', d);
    return { ok: true, deal: deal, listing: l };
  }
  function dealStage(listingId, dealId, stage, o) {
    var d = listingDb(), l = d.items.filter(function (x) { return x.id === listingId; })[0];
    if (!l) return { ok: false, msg: 'العرض مش موجود' };
    var dl = (l.deals || []).filter(function (x) { return x.id === dealId; })[0];
    if (!dl) return { ok: false, msg: 'الصفقة مش موجودة' };
    if (['تفاوض', 'معاينة', 'عربون', 'اتمت'].indexOf(stage) < 0) return { ok: false, msg: 'مرحلة صفقة غير معروفة' };
    dl.stage = stage; dl.history.push({ stage: stage, at: nowIso(), by: me().name, note: (o && o.note) || '' });
    if (stage === 'اتمت') { l.status = 'مباع'; dl.closedAt = nowIso(); }
    save('ops.listings', d);
    return { ok: true, deal: dl };
  }
  /* العمولة بتتحسب من قيمة الإغلاق مش من سعر العرض */
  function commission(listingId, dealId) {
    var l = listingDb().items.filter(function (x) { return x.id === listingId; })[0];
    if (!l) return { ok: false, msg: 'العرض مش موجود' };
    var dl = (l.deals || []).filter(function (x) { return x.id === dealId; })[0];
    if (!dl) return { ok: false, msg: 'الصفقة مش موجودة' };
    if (dl.stage !== 'اتمت') return { ok: false, msg: 'العمولة بتستحق بعد إتمام الصفقة' };
    return { ok: true, price: num(dl.price), pct: num(dl.commissionPct), amount: num(dl.price) * num(dl.commissionPct) / 100 };
  }
  function listings() { return listingDb().items; }

  window.QBiz = { markAttendance: markAttendance, attendanceReport: attendanceReport, accrued: accrued,
    createShipment: createShipment, shipStatus: shipStatus, deliverShipment: deliverShipment, shipments: shipments, shipSummary: shipSummary, codOpen: codOpen, codSummary: codSummary, codSettle: codSettle,
    addListing: addListing, openDeal: openDeal, dealStage: dealStage, commission: commission, listings: listings };
})();
