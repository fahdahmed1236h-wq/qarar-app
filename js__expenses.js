/* QARAR 2 — المصروفات: البنود جزء من تعريف النوع كبيانات (QTypes.expenses)،
   واللي بيتسجل هنا مصاريف فعلية بتواريخ استحقاق: متكرر شهري/سنوي أو مرة واحدة.
   الصافي = مبيعات − مرتجعات − مصروفات، وكل رقم بيتحسب من دفاتر المحل نفسه.
   «مستحق عليّ» (مصاريف لسه متدفعتش) منفصل عن «مستحق لي» (فلوس على العملاء). */
(function () {
  var KEY = 'expenses.v1';
  var METHODS = ['كاش', 'تحويل بنكي', 'محفظة', 'شيك', 'آجل'];
  var RECUR = [['month', 'كل شهر'], ['year', 'كل سنة'], ['', 'مرة واحدة']];

  function load(k, dflt) { try { var v = window.QStore.kv(k); return v == null ? dflt : v; } catch (e) { return dflt; } }
  function saveKv(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n || 0)).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today() { return window.QDay ? window.QDay.iso() : new Date().toISOString().slice(0, 10); }
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return window.QDay ? window.QDay.iso(d) : d.toISOString().slice(0, 10); }
  var uidSeq = 0;
  function uid() { return 'EX-' + Date.now().toString(36) + '-' + (++uidSeq).toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  function uidPay() { return 'PA-' + Date.now().toString(36) + '-' + (++uidSeq).toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  function monthName() { var m = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر']; return m[new Date().getMonth()]; }
  function head(t, d) { return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + esc(d) + '</div></div></div>'; }
  function typeName(id) {
    var d = window.QTypes ? window.QTypes.types[id] : null;
    return d ? (d.name || id) : '';
  }
  /* ربط نوع النشاط (v1..v78) بتعريف النوع (supermarket...) بالرقم — عشان الشاشات تلاقي نوعها
     حتى لو المستخدم اختار النشاط بس ومافتحش شاشة التعريف. */
  function typeFromVertical() {
    try {
      var c = window.QVerticals && window.QVerticals.current ? window.QVerticals.current() : null;
      if (!c || !c.id) return '';
      var m = String(c.id).match(/^v(\d+)$/);
      if (!m) return String(c.id);
      var no = Number(m[1]);
      var ks = window.QTypes && window.QTypes.list ? window.QTypes.list() : [];
      for (var i = 0; i < ks.length; i++) {
        var t = window.QTypes.get(ks[i]);
        if (t && Number(t.no) === no) return ks[i];
      }
    } catch (e) {}
    return '';
  }

  function currentTypeId() {
    try { if (window.__expType) return window.__expType; } catch (e) {}
    try { if (window.__gtype) return window.__gtype; } catch (e) {}
    try { var tv = typeFromVertical(); if (tv) return tv; } catch (e) {}
    try { var k = load('type.current', ''); if (k) return k; } catch (e) {}
    return 'supermarket';
  }

  /* ===== المخزن ===== */
  function db() { var d = load(KEY, { items: [] }); d.items = d.items || []; return d; }
  function save(d) { return saveKv(KEY, d); }
  function rows(typeId) { return db().items.filter(function (x) { return x.typeId === typeId; }); }

  /* ===== الكتالوج: من تعريف النوع + مصاريف المحل اللي في الإعداد ===== */
  function catalog(typeId) {
    var base = (window.QTypes && window.QTypes.expenses) ? window.QTypes.expenses(typeId) : [];
    var mine = [];
    try { mine = ((window.QD.load() || {}).expenses || []).filter(function (x) { return x && x.name; }); } catch (e) { mine = []; }
    var out = base.map(function (c) { return { key: c.key || c.label, label: c.label, day: num(c.day) || 1, recurring: c.recurring || 'month', amount: num(c.amount) }; });
    /* مصروف المحل الحقيقي بياخد نفس البند ويحط مبلغه */
    mine.forEach(function (m) {
      var hit = out.filter(function (c) { return c.label === m.name; })[0];
      if (hit) { hit.amount = num(m.amount); return; }
      out.push({ key: 'mine-' + m.name, label: m.name, day: 1, recurring: 'month', amount: num(m.amount) });
    });
    return out;
  }

  /* البنود الافتراضية مش بتتحط لوحدها: فهد هو اللي بيقرر يضيفها بزرار */
  function optIn(typeId) { return String(load('defaults.' + typeId, '')) === '1'; }
  function enableDefaults(typeId) {
    typeId = typeId || currentTypeId();
    saveKv('defaults.' + typeId, '1');
    ensure(typeId);
    return rows(typeId);
  }

  /* بنود الشهر الحالي: بتتفتح مرة واحدة بس لكل بند/فترة */
  function ensure(typeId) {
    var d0 = db();
    if (!d0.items.some(function (x) { return x.typeId === typeId; }) && !optIn(typeId)) return [];
    var d = db(), cat = catalog(typeId), t = today(), mk = t.slice(0, 7), yr = t.slice(0, 4), changed = false;
    cat.forEach(function (c) {
      var isYear = c.recurring === 'year';
      var period = isYear ? yr : mk;
      var k = typeId + '|' + c.key + '|' + period;
      if (d.items.some(function (x) { return x.k === k; })) return;
      var yy = isYear ? yr : period.slice(0, 4);
      var mm = isYear ? pad(num(c.month) || 1) : period.slice(5, 7);
      var mkDue = function (y) {
        var lastDay = new Date(Number(y), Number(mm), 0).getDate();
        return y + '-' + mm + '-' + pad(Math.min(Math.max(1, c.day), lastDay));
      };
      var due = mkDue(yy);
      /* بند سنوي تاريخه عدّى: بيتفتح على السنة الجاية مش على استحقاق قديم */
      if (isYear && due < t) {
        yy = String(Number(yy) + 1);
        k = typeId + '|' + c.key + '|' + yy;
        if (d.items.some(function (x) { return x.k === k; })) return;
        due = mkDue(yy);
      }
      d.items.push({ id: uid(), k: k, typeId: typeId, key: c.key, label: c.label, amount: c.amount,
        due: due, recurring: c.recurring, paid: false, paidAt: '', method: '', note: '',
        createdAt: new Date().toISOString() });
      changed = true;
    });
    if (changed) save(d);
    return rows(typeId);
  }

  /* ===== الحساب ===== */
  function summary(typeId) {
    ensure(typeId);
    var all = rows(typeId), t = today(), mk = t.slice(0, 7), soon = addDays(t, 7);
    var month = all.filter(function (x) { return String(x.due).slice(0, 7) === mk; });
    var monthTotal = month.reduce(function (a, x) { return a + num(x.amount); }, 0);
    var unset = all.filter(function (x) { return !(num(x.amount) > 0); }).length;
    var monthPaid = month.filter(function (x) { return x.paid; }).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var unpaid = all.filter(function (x) { return !x.paid && num(x.amount) > 0; });
    var due = unpaid.reduce(function (a, x) { return a + num(x.amount); }, 0);
    var overdue = unpaid.filter(function (x) { return x.due < t; });
    var dueSoon = unpaid.filter(function (x) { return x.due >= t && x.due <= soon; });
    return { monthTotal: monthTotal, monthPaid: monthPaid, monthCount: month.length,
      unpaid: due, unpaidCount: unpaid.length, overdue: overdue.reduce(function (a, x) { return a + num(x.amount); }, 0),
      overdueCount: overdue.length, soon: dueSoon.reduce(function (a, x) { return a + num(x.amount); }, 0),
      soonCount: dueSoon.length, unset: unset, rows: all, monthRows: month };
  }

  function allSummary() {
    var d = db(), ids = {};
    d.items.forEach(function (x) { ids[x.typeId] = 1; });
    if (!Object.keys(ids).length) ids[currentTypeId()] = 1;
    var out = { due: 0, count: 0, overdue: 0, monthTotal: 0 };
    Object.keys(ids).forEach(function (id) {
      var s = summary(id);
      out.due += s.unpaid; out.count += s.unpaidCount; out.overdue += s.overdue; out.monthTotal += s.monthTotal;
    });
    return out;
  }

  /* المبيعات والمرتجعات الشهرية من دفاتر المحل نفسه */
  function shopMonth() {
    var t = today(), mk = t.slice(0, 7), sales = 0, returns = 0;
    try {
      (window.QRetail.invoices() || []).forEach(function (i) {
        var day = window.QDay ? window.QDay.iso(new Date(i.at)) : String(i.at).slice(0, 10);
        if (day.slice(0, 7) === mk) sales += num(i.total);
      });
    } catch (e) {}
    try {
      ((window.QRetail.creditNotes && window.QRetail.creditNotes()) || []).forEach(function (c) {
        var day = window.QDay ? window.QDay.iso(new Date(c.at)) : String(c.at).slice(0, 10);
        if (day.slice(0, 7) === mk && c.approved) returns += num(c.refundTotal);
      });
    } catch (e) {}
    return { sales: sales, returns: returns };
  }

  /* «مستحق لي» = على العملاء · «مستحق عليّ» = مصاريف لسه متدفعتش */
  function receivables() {
    try { return (window.QShop.receivables() || []).reduce(function (a, r) { return a + num(r.due); }, 0); } catch (e) { return 0; }
  }

  /* ===== الأفعال ===== */
  function add(typeId, o) {
    o = o || {};
    var label = String(o.label || '').trim();
    if (!label) return { ok: false, msg: 'اكتب اسم البند' };
    if (!(num(o.amount) > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var due = String(o.due || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(due)) return { ok: false, msg: 'تاريخ الاستحقاق مطلوب (يوم/شهر/سنة)' };
    var d = db();
    var rec = { id: uid(), k: '', typeId: typeId, key: '', label: label, amount: num(o.amount), due: due,
      recurring: o.recurring || '', paid: false, paidAt: '', method: '', note: String(o.note || '').trim(),
      payHistory: [], createdAt: new Date().toISOString() };
    d.items.push(rec);
    save(d);
    return { ok: true, expense: rec };
  }

  /* وسم الخزنة فريد لكل محاولة دفع ومحفوظ على سجل الدفع (payHistory +
     cashTag/payAttemptId على البند): الوسم الثابت 'exp-<id>' كان بيخلي
     فك الدفع وإعادة الدفع بنفس البيانات duplicate بلا خصم ثانٍ، وبمبلغ
     مختلف تعارض وسم والبند يفضل «مدفوع» والنتيجة ok:true. دلوقتي:
     حركة الخزنة الأول، والبند ما يتعلمش مدفوع إلا لو الحركة اتسجلت؛
     فشل الخزنة = ok:false برسالة صريحة والبند غير مدفوع؛ إعادة نفس
     المحاولة (o.attemptId) duplicate آمنة، وببيانات مختلفة تعارض معلن،
     ومحاولة اتفكت ما يعادش استخدامها. المحاولة المعلقة (pendingPay)
     بتتحفظ قبل الحركة عشان انقطاع بعد تسجيل الحركة يتلاقى بنفس الوسم. */
  function pay(id, o) {
    o = o || {};
    var d = db(), row = d.items.filter(function (x) { return x.id === id; })[0];
    if (!row) return { ok: false, msg: 'البند مش موجود' };
    var attemptIn = String(o.attemptId || o.payId || '').trim();
    var hist = Array.isArray(row.payHistory) ? row.payHistory : [];
    var known = attemptIn ? hist.filter(function (h) { return h.id === attemptIn; })[0] : null;
    if (known) {
      if (known.status === 'reversed')
        return { ok: false, attemptId: attemptIn, msg: 'محاولة الدفع دي اتفكت واتعكست في الخزنة — اعمل محاولة دفع جديدة' };
      var wantAmt = o.amount != null ? num(o.amount) : num(known.amount);
      var wantMethod = o.method || known.method;
      var amtDiff = Math.abs(wantAmt - num(known.amount)) > 0.004;
      if (amtDiff || wantMethod !== known.method) {
        if (amtDiff && window.QCashbox && window.QCashbox.addMove) {
          var cmv = window.QCashbox.addMove('مصروف', wantAmt, known.reason || row.label,
            { account: known.account, tag: known.tag });
          if (cmv && !cmv.ok) return { ok: false, msg: cmv.msg, cash: cmv, attemptId: attemptIn, tag: known.tag };
        }
        return { ok: false, attemptId: attemptIn, tag: known.tag, msg: 'تعارض محاولة دفع «' + attemptIn +
          '»: مسجلة أصلًا بـ' + Math.round(num(known.amount)) + ' (' + known.method +
          ') — البيانات المعدلة ما اتسجلتش، راجع الخزنة يدويًا' };
      }
      if (!window.QCashbox || !window.QCashbox.addMove)
        return { ok: false, attemptId: attemptIn, msg: 'الخزنة مش محمّلة — ما قدرناش نأكد محاولة الدفع المسجلة' };
      var dmv = window.QCashbox.addMove('مصروف', num(known.amount), known.reason || row.label,
        { account: known.account, tag: known.tag });
      if (!dmv || !dmv.ok)
        return { ok: false, msg: (dmv && dmv.msg) || 'الخزنة رفضت الحركة', cash: dmv || { ok: false }, attemptId: attemptIn, tag: known.tag };
      if (!row.paid) { /* حركة وسجل موجودين بس علامة مدفوع ضاعت: صلّحها من السجل */
        row.paid = true; row.paidAt = String(known.at || '').slice(0, 10) || today();
        row.method = known.method; row.payAttemptId = known.id; row.cashTag = known.tag;
        delete row.pendingPay; save(d);
      }
      return { ok: true, duplicate: true, cash: dmv, attemptId: attemptIn, tag: known.tag };
    }
    if (row.paid) return { ok: false, msg: 'البند متدفع بالفعل' };
    if (!(num(row.amount) > 0)) return { ok: false, msg: 'حدّد مبلغ البند الأول' };
    if (o.amount != null && Math.abs(num(o.amount) - num(row.amount)) > 0.004)
      return { ok: false, msg: 'المبلغ المطلوب (' + Math.round(num(o.amount)) +
        ') مش مطابق لمبلغ البند (' + Math.round(num(row.amount)) + ') — الدفع ما اتعملش' };
    var pending = (row.pendingPay && row.pendingPay.id) ? row.pendingPay : null;
    if (pending && attemptIn && attemptIn !== pending.id)
      return { ok: false, msg: 'فيه محاولة دفع معلقة على البند ده (' + pending.id +
        ') — أكملها بنفس المعرف أو راجع الخزنة قبل محاولة جديدة' };
    var attemptId = attemptIn || (pending && pending.id) || uidPay();
    var method = o.method || (pending && pending.method) || 'كاش';
    var account = method === 'كاش' ? 'درج' : 'بنك';
    var amount = num(row.amount);
    var reason = row.label + (row.note ? ' — ' + row.note : '');
    var tag = 'exp-' + row.id + '-' + attemptId;
    if (!window.QCashbox || !window.QCashbox.addMove)
      return { ok: false, attemptId: attemptId, tag: tag,
        msg: 'الخزنة مش محمّلة — حركة المصروف ما اتسجلتش والبند لسه غير مدفوع' };
    row.pendingPay = { id: attemptId, tag: tag, amount: amount, method: method,
      account: account, reason: reason, at: new Date().toISOString() };
    save(d);
    var cash;
    try { cash = window.QCashbox.addMove('مصروف', amount, reason, { account: account, tag: tag }); }
    catch (e) { cash = { ok: false, msg: String((e && e.message) || e) }; }
    if (!cash || !cash.ok) {
      /* عقد addMove: الرفض يعني مفيش حركة اتسجلت — شيل التعليق وسيب البند
         غير مدفوع، وإعادة نفس attemptId بعد الإصلاح بتستخدم نفس الوسم بأمان */
      var d2 = db(), row2 = d2.items.filter(function (x) { return x.id === id; })[0];
      if (row2 && row2.pendingPay && row2.pendingPay.id === attemptId) { delete row2.pendingPay; save(d2); }
      return { ok: false, cash: cash || { ok: false }, attemptId: attemptId, tag: tag,
        msg: 'حركة الخزنة ما اتسجلتش والبند لسه غير مدفوع: ' + ((cash && cash.msg) || 'الخزنة رفضت الحركة') };
    }
    var d3 = db(), r3 = d3.items.filter(function (x) { return x.id === id; })[0];
    if (!r3) return { ok: false, cash: cash, attemptId: attemptId, tag: tag,
      msg: 'حركة الخزنة اتسجلت بس البند اختفى — راجع الخزنة يدويًا بوسم ' + tag };
    r3.paid = true; r3.paidAt = today(); r3.method = method;
    r3.payAttemptId = attemptId; r3.cashTag = tag; delete r3.pendingPay;
    r3.payHistory = Array.isArray(r3.payHistory) ? r3.payHistory : [];
    if (!r3.payHistory.some(function (h) { return h.id === attemptId; }))
      r3.payHistory.push({ id: attemptId, tag: tag, amount: amount, method: method, account: account,
        reason: reason, at: new Date().toISOString(), status: 'paid' });
    save(d3);
    return { ok: true, duplicate: !!cash.duplicate, cash: cash, attemptId: attemptId, tag: tag };
  }

  /* فك الدفع = حركة «عكس مصروف» موثقة في الخزنة (compensate بنوع مقيد
     reversalType:'عكس مصروف' ووسم الأصلية + '-comp'، الأصلية باقية
     للتدقيق — مش «تعويض فشل حفظ» لأن الفك مش فشل حفظ) وبعدها بس البند
     يرجع غير مدفوع. فشل العكس يفشل مغلقًا: البند يفضل مدفوعًا ورفض
     معلن، عشان إعادة الدفع ما تخصمش مرتين. إعادة الفك بعد فك ناجح
     duplicate بلا حركة عكس ثانية. بند قديم مدفوع قبل الوسوم: لو حركة
     'exp-<id>' القديمة موجودة فعلًا بتتعكس، ولو مفيش حركة أصلًا الفك
     ما بيخلقش فلوس، وفك قديم مسجل «تعويض فشل حفظ (وارد)» بنفس الوسم
     بيتلاقى duplicate في الخزنة من غير حركة جديدة. */
  function unpay(id) {
    var d = db(), row = d.items.filter(function (x) { return x.id === id; })[0];
    if (!row) return { ok: false, msg: 'البند مش موجود' };
    if (!row.paid) {
      var hist0 = Array.isArray(row.payHistory) ? row.payHistory : [];
      var lastRev = hist0.filter(function (h) { return h.status === 'reversed'; }).slice(-1)[0];
      if (lastRev && !hist0.some(function (h) { return h.status === 'paid'; }))
        return { ok: true, duplicate: true, cash: { ok: true, duplicate: true },
          reversalTag: lastRev.reversalTag || '', msg: 'الدفع ده اتفك أصلًا — مفيش حركة عكس ثانية' };
      return { ok: false, msg: 'البند مش مدفوع أصلًا — مفيش دفع يتفك' };
    }
    var hist = Array.isArray(row.payHistory) ? row.payHistory : [];
    var cur = hist.filter(function (h) { return h.id === row.payAttemptId; })[0] ||
      hist.filter(function (h) { return h.status === 'paid'; }).slice(-1)[0] || null;
    var tag = row.cashTag || (cur && cur.tag) || '';
    var amount = cur ? num(cur.amount) : num(row.amount);
    var account = cur ? cur.account : (row.method === 'كاش' ? 'درج' : 'بنك');
    var cash = null, legacyNote = '';
    if (!tag) {
      var oldTag = 'exp-' + row.id, found = null;
      try {
        if (window.QCashbox && window.QCashbox.load)
          found = (window.QCashbox.load().moves || []).filter(function (m) { return m.tag === oldTag; })[0] || null;
      } catch (e) { found = null; }
      if (found) { tag = oldTag; amount = num(found.amount) || amount; account = found.account || account; }
      else legacyNote = 'البند كان متعلم مدفوع من غير حركة خزنة مسجلة — اتفك من غير حركة عكس، مفيش فلوس اتخلقت';
    }
    if (tag) {
      if (!window.QCashbox || !window.QCashbox.compensate)
        return { ok: false, msg: 'الخزنة مش محمّلة — فك الدفع ما اتعملش والبند لسه مدفوع عشان حركة العكس ما تضيعش' };
      try {
        cash = window.QCashbox.compensate('مصروف', amount, tag, account,
          'فك دفع مصروف «' + row.label + '» وإرجاعه غير مدفوع', { reversalType: 'عكس مصروف' });
      } catch (e) { cash = { ok: false, msg: String((e && e.message) || e) }; }
      if (!cash || !cash.ok)
        return { ok: false, cash: cash || { ok: false },
          msg: 'حركة عكس الخزنة ما اتسجلتش والبند لسه مدفوع: ' + ((cash && cash.msg) || 'الخزنة رفضت الحركة') };
    }
    var d2 = db(), r2 = d2.items.filter(function (x) { return x.id === id; })[0];
    if (!r2) return { ok: false, cash: cash, msg: 'حركة العكس اتسجلت بس البند اختفى — راجع الخزنة يدويًا' };
    var prevMethod = r2.method, prevPaidAt = r2.paidAt;
    r2.paid = false; r2.paidAt = ''; r2.method = ''; r2.payAttemptId = ''; r2.cashTag = '';
    delete r2.pendingPay;
    r2.payHistory = Array.isArray(r2.payHistory) ? r2.payHistory : [];
    var h2 = cur ? r2.payHistory.filter(function (h) { return h.id === cur.id; })[0] : null;
    if (h2) { h2.status = 'reversed'; h2.reversedAt = new Date().toISOString(); h2.reversalTag = tag ? tag + '-comp' : ''; }
    else if (tag) r2.payHistory.push({ id: 'legacy-' + tag, tag: tag, amount: amount, method: prevMethod || '',
      account: account, reason: row.label, at: prevPaidAt || '', status: 'reversed',
      reversedAt: new Date().toISOString(), reversalTag: tag + '-comp', legacy: true });
    save(d2);
    var out = { ok: true, cash: cash || { ok: true, skipped: true } };
    if (legacyNote) out.msg = legacyNote;
    return out;
  }

  function setAmount(id, amount) {
    var d = db(), row = d.items.filter(function (x) { return x.id === id; })[0];
    if (!row) return { ok: false, msg: 'البند مش موجود' };
    if (row.paid) return { ok: false, msg: 'البند مدفوع — فك الدفع الأول قبل تعديل المبلغ عشان الخزنة تطابق' };
    if (!(num(amount) > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    row.amount = num(amount);
    save(d);
    return { ok: true };
  }

  function remove(id) {
    var d = db();
    d.items = d.items.filter(function (x) { return x.id !== id; });
    save(d);
    return { ok: true };
  }

  /* ===== الشاشة ===== */
  function statusOf(x, t) {
    if (x.paid) return '<span class="tag ok">مدفوع</span>';
    if (x.due < t) return '<span class="tag bad">متأخر</span>';
    if (x.due <= addDays(t, 7)) return '<span class="tag warn">مستحق قريب</span>';
    return '<span class="tag">لسه</span>';
  }

  function render(typeId) {
    typeId = typeId || currentTypeId();
    var s = summary(typeId), t = today(), m = shopMonth(), rcv = receivables();
    var net = m.sales - m.returns - s.monthTotal;
    var cat = catalog(typeId);

    var banner = (s.unset ? '<div class="qm-note warn" style="margin-bottom:8px">' + fmt(s.unset) + ' بند لسه من غير مبلغ — حدّد مبلغه عشان يتحسب في المصاريف والصافي.</div>' : '') +
      ((s.overdueCount || s.soonCount) ?
      '<div class="qm-note ' + (s.overdueCount ? 'bad' : 'warn') + '" style="margin-bottom:12px">' +
      (s.overdueCount ? fmt(s.overdueCount) + ' بند متأخر بـ' + money(s.overdue) + ' · ' : '') +
      (s.soonCount ? fmt(s.soonCount) + ' بند مستحق خلال 7 أيام بـ' + money(s.soon) : '') + '</div>' : '');

    var sorted = s.rows.slice().sort(function (a, b) {
      if (a.paid !== b.paid) return a.paid ? 1 : -1;
      return String(a.due).localeCompare(String(b.due));
    });

    var trs = sorted.map(function (x) {
      var paidTxt = x.paid ? ('<div style="display:flex;flex-direction:column;gap:2px;align-items:flex-start">' +
        '<span class="tag ok">' + esc(x.method || 'اتدفع') + '</span>' +
        '<span style="font-size:11.5px;color:var(--text-2)">' + esc(window.QAr ? window.QAr.date(new Date(x.paidAt + 'T12:00:00')) : x.paidAt) + '</span></div>') : '—';
      return '<tr>' +
        '<td>' + esc(x.label) + (x.note ? '<div style="font-size:11px;color:var(--text-2)">' + esc(x.note) + '</div>' : '') + '</td>' +
        '<td class="num">' + (num(x.amount) > 0 ? money(x.amount) : '<span style="color:var(--warn)">حدّد المبلغ</span>') + '</td>' +
        '<td>' + esc(window.QAr ? window.QAr.date(new Date(x.due + 'T12:00:00')) : x.due) + '</td>' +
        '<td>' + (x.recurring === 'month' ? 'كل شهر' : (x.recurring === 'year' ? 'كل سنة' : 'مرة واحدة')) + '</td>' +
        '<td>' + statusOf(x, t) + '</td>' +
        '<td>' + paidTxt + '</td>' +
        '<td style="white-space:nowrap">' +
        (x.paid ? '<button class="btn sm ghost" data-exp-unpay="' + esc(x.id) + '">رجّع</button>'
          : (num(x.amount) > 0 ? '<button class="btn sm primary" data-exp-pay="' + esc(x.id) + '">سجّل دفع</button>'
            : '<button class="btn sm ghost" data-exp-amt="' + esc(x.id) + '">حدّد المبلغ</button>')) +
        ' <button class="btn sm ghost" data-exp-del="' + esc(x.id) + '">حذف</button></td>' +
        '</tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--text-2)">مفيش بنود مصاريف لسه — ضيف أول بند من تحت.</td></tr>';

    var empty = !s.rows.length;
    var emptyBlock = empty ? ('<div class="panel" style="margin-bottom:12px"><div style="padding:18px 16px;text-align:center;line-height:2">' +
      '<div style="font-size:15px;font-weight:700;color:var(--dq-ink,#1C1917)">مفيش بنود مصاريف لسه</div>' +
      '<div style="font-size:12.5px;color:var(--text-2)">تقدر تضيف بنودك واحدة واحدة من الفورم تحت، أو تبدأ ببنود شائعة لمحلك وتحدّد مبالغها.</div>' +
      (cat.length ? '<button class="btn primary" id="expDefaults" style="margin-top:10px">ضيف البنود الشائعة (' + fmt(cat.length) + ')</button>' : '') +
      '</div></div>') : '';

    var catOpts = cat.map(function (c) { return '<option value="' + esc(c.label) + '" data-day="' + c.day + '" data-rec="' + esc(c.recurring) + '" data-amt="' + (c.amount || '') + '">' + esc(c.label) + '</option>'; }).join('');

    var kpi = '<div class="kpis" style="grid-template-columns:repeat(4,1fr);margin-bottom:12px">' +
      '<div class="kpi"><div class="kpi-t">مصروفات الشهر</div><div class="kpi-v">' + money(s.monthTotal) + '</div><div class="kpi-d">' + fmt(s.monthCount) + ' بند في ' + esc(monthName()) + '</div></div>' +
      '<div class="kpi"><div class="kpi-t">اتدفع منها</div><div class="kpi-v">' + money(s.monthPaid) + '</div><div class="kpi-d">' + fmt(s.monthCount ? Math.round(s.monthPaid / s.monthTotal * 100) : 0) + '٪ من مصاريف الشهر</div></div>' +
      '<div class="kpi"><div class="kpi-t">مستحق عليّ (مصاريف)</div><div class="kpi-v">' + money(s.unpaid) + '</div><div class="kpi-d">' + fmt(s.unpaidCount) + ' بند لسه متدفعش</div></div>' +
      '<div class="kpi"><div class="kpi-t">مستحق لي (على العملاء)</div><div class="kpi-v">' + money(rcv) + '</div><div class="kpi-d">الفلوس اللي عند الناس ليك</div></div>' +
      '</div>';

    var netPanel = '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>صافي الشهر</h2><div class="spacer"></div><span class="chip">من دفاتر المحل</span></div>' +
      '<div style="padding:0 14px 14px">' +
      '<table class="q-numrtl"><tbody>' +
      '<tr><td>مبيعات الشهر</td><td class="num">' + money(m.sales) + '</td></tr>' +
      '<tr><td>مرتجعات معتمدة</td><td class="num">' + (m.returns ? '− ' + money(m.returns) : money(0)) + '</td></tr>' +
      '<tr><td>مصروفات الشهر</td><td class="num">' + (s.monthTotal ? '− ' + money(s.monthTotal) : money(0)) + '</td></tr>' +
      '<tr style="font-weight:700"><td>الصافي</td><td class="num" style="color:' + (net >= 0 ? 'var(--ok)' : 'var(--danger)') + '">' + money(net) + '</td></tr>' +
      '</tbody></table>' +
      '<div class="qm-note" style="margin-top:8px">الصافي = مبيعات − مرتجعات − مصروفات. المصروف بيتحسب في الشهر اللي تاريخ استحقاقه فيه، مش يوم الدفع.</div>' +
      '</div></div>';

    var form = '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>بند مصروف جديد</h2><div class="spacer"></div><span class="chip">' + fmt(cat.length) + ' بند افتراضي من تعريف النوع</span></div>' +
      '<div style="padding:0 14px 14px;display:grid;grid-template-columns:repeat(3,1fr);gap:8px;align-items:end">' +
      '<label><div class="fl">البند</div><select class="input" id="expPick">' + catOpts + '<option value="__new">بند جديد…</option></select></label>' +
      '<label><div class="fl">اسم البند (لو جديد)</div><input class="input" id="expName" placeholder="مثال: صيانة تكييف"></label>' +
      '<label><div class="fl">المبلغ (ج)</div><input class="input num" id="expAmount" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">تاريخ الاستحقاق</div>' + (window.QUI && window.QUI.dateField ? window.QUI.dateField('expDue', { hint: 'دوس على التقويم أو اكتب التاريخ — مثال: 17 ديسمبر 2026' }) : '<input class="input" id="expDue" placeholder="مثال: 17 ديسمبر 2026">') + '</label>' +
      '<label><div class="fl">التكرار</div><select class="input" id="expRec">' + RECUR.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">ملاحظة</div><input class="input" id="expNote" placeholder="اختياري"></label>' +
      '<div><button class="btn primary" id="expAdd">ضيف المصروف</button><div id="expMsg" class="qdate-hint"></div></div>' +
      '</div></div>';

    setTimeout(bind, 30);
    return head('المصاريف — ' + typeName(typeId), 'بنود المصروفات جاية من تعريف النوع، والاستحقاق والدفع بيتسجلوا هنا. المستحق عليك منفصل عن المستحق ليك.') +
      banner + kpi + emptyBlock +
      '<div class="panel"><div class="panel-head"><h2>بنود المصروفات</h2><div class="spacer"></div><span class="chip">' + fmt(s.rows.length) + ' بند</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl"><thead><tr><th>البند</th><th>المبلغ</th><th>الاستحقاق</th><th>التكرار</th><th>الحالة</th><th>الدفع</th><th></th></tr></thead>' +
      '<tbody>' + trs + '</tbody></table></div></div>' + netPanel + form;
  }

  function parseDate(txt) {
    var s = String(txt || '').trim();
    if (!s) return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})$/);
    if (m) { var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + pad(m[2]) + '-' + pad(m[1]); }
    /* تاريخ عربي: «17 ديسمبر 2026» */
    var months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    var a = s.split(/\s+/);
    if (a.length >= 3) {
      var d = num(a[0]), mo = months.indexOf(a[1]) + 1, yr = num(a[2]);
      if (d && mo && yr) return yr + '-' + pad(mo) + '-' + pad(d);
    }
    return '';
  }

  function bind() {
    var typeId = currentTypeId();
    var dflt = document.getElementById('expDefaults');
    if (dflt) dflt.onclick = function () {
      window.QExpenses.enableDefaults(typeId);
      try { window.__qarar2.go('expenses'); } catch (e) {}
    };
    var pick = document.getElementById('expPick');
    if (pick) pick.onchange = function () {
      var o = pick.options[pick.selectedIndex], nm = document.getElementById('expName');
      var amt = document.getElementById('expAmount'), rec = document.getElementById('expRec'), due = document.getElementById('expDue');
      if (pick.value === '__new') { if (nm) nm.value = ''; if (amt) amt.value = ''; if (nm) nm.focus(); return; }
      if (nm) nm.value = pick.value;
      if (amt) amt.value = o.getAttribute('data-amt') || '';
      if (rec) rec.value = o.getAttribute('data-rec') || '';
      if (due && !due.value) {
        var day = num(o.getAttribute('data-day')) || 1, t = today();
        var last = new Date(Number(t.slice(0, 4)), Number(t.slice(5, 7)), 0).getDate();
        due.value = window.QAr ? window.QAr.date(new Date(t.slice(0, 4) + '-' + t.slice(5, 7) + '-' + pad(Math.min(day, last)) + 'T12:00:00')) : '';
      }
    };
    try { if (window.QUI && window.QUI.bindDate) window.QUI.bindDate('expDue'); } catch (eD) {}
    var addBtn = document.getElementById('expAdd');
    if (addBtn) addBtn.onclick = function () {
      var label = (document.getElementById('expName') || {}).value || (document.getElementById('expPick') || {}).value || '';
      if (label === '__new') label = '';
      var due = parseDate((document.getElementById('expDue') || {}).value);
      var r = add(typeId, { label: label, amount: (document.getElementById('expAmount') || {}).value,
        due: due, recurring: (document.getElementById('expRec') || {}).value, note: (document.getElementById('expNote') || {}).value });
      if (!r.ok) { var msg = document.getElementById('expMsg'); if (msg) { msg.textContent = r.msg; msg.className = 'qdate-hint bad'; } return; }
      window.__qarar2.go('expenses:' + typeId);
    };
    [].forEach.call(document.querySelectorAll('[data-exp-pay]'), function (b) {
      b.onclick = function () {
        var r = pay(b.getAttribute('data-exp-pay'), { method: 'كاش' });
        if (!r.ok) { alert(r.msg); return; } /* فشل الخزنة = البند لسه غير مدفوع، الرسالة بتقول كده صراحة */
        window.__qarar2.go('expenses:' + typeId);
      };
    });
    [].forEach.call(document.querySelectorAll('[data-exp-unpay]'), function (b) {
      b.onclick = function () {
        var r = unpay(b.getAttribute('data-exp-unpay'));
        if (!r.ok) { alert(r.msg); return; }
        if (r.msg) alert(r.msg);
        window.__qarar2.go('expenses:' + typeId);
      };
    });
    [].forEach.call(document.querySelectorAll('[data-exp-del]'), function (b) {
      b.onclick = function () {
        if (!confirm('تحذف البند ده؟')) return;
        remove(b.getAttribute('data-exp-del')); window.__qarar2.go('expenses:' + typeId);
      };
    });
    [].forEach.call(document.querySelectorAll('[data-exp-amt]'), function (b) {
      b.onclick = function () {
        var v = prompt('مبلغ البند (ج):');
        if (v == null) return;
        var r = setAmount(b.getAttribute('data-exp-amt'), v);
        if (!r.ok) { alert(r.msg); return; }
        window.__qarar2.go('expenses:' + typeId);
      };
    });
  }

  window.QExpenses = { render: render, bind: bind, catalog: catalog, rows: rows, ensure: ensure, summary: summary, enableDefaults: enableDefaults,
    allSummary: allSummary, shopMonth: shopMonth, receivables: receivables, add: add, pay: pay, unpay: unpay,
    setAmount: setAmount, remove: remove, currentTypeId: currentTypeId, parseDate: parseDate };
})();
