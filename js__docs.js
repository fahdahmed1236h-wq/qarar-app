/* QARAR 2 — ترقيم المستندات، تخصيص الدفعات على الفواتير، وحساب الطرف التالت.
   الترقيم: مسلسل لكل نوع مستند ولكل سنة، مش رقم عشوائي — عشان المستند يبقى مرجع.
   التخصيص: دفعة العميل بتتوزع على أقدم فاتورة مستحقة الأول، والفاتورة بتعرف المدفوع والباقي.
   الطرف التالت: فلوس بتعدي على المحل ومش بتاعته (مالك/مستأجر/مرسل/سائق) ليها حساب بحركات وتسوية،
   وإيراد المحل هو عمولته بس. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function nowIso() { return new Date().toISOString(); }
  function me() { try { return (window.QSec && window.QSec.me) ? window.QSec.me() : { name: '' }; } catch (e) { return { name: '' }; } }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }

  /* ===== ترقيم المستندات ===== */
  function seqDb() { var d = load('docs.seq', { items: {} }); d.items = d.items || {}; return d; }
  /* next('INV') → INV-2026-0001 · وممكن تحدد فرع أو نوع: next('INV','soup') → INV-SOUP-2026-0001 */
  function next(kind, scope) {
    var k = String(kind || 'DOC').toUpperCase();
    var sc = scope ? String(scope).toUpperCase().slice(0, 6) : '';
    var year = new Date().getFullYear();
    var key = [k, sc, year].filter(Boolean).join('-');
    var d = seqDb();
    d.items[key] = num(d.items[key]) + 1;
    save('docs.seq', d);
    return key + '-' + String(d.items[key]).padStart(4, '0');
  }
  function peek(kind, scope) {
    var k = String(kind || 'DOC').toUpperCase();
    var sc = scope ? String(scope).toUpperCase().slice(0, 6) : '';
    var year = new Date().getFullYear();
    var key = [k, sc, year].filter(Boolean).join('-');
    return key + '-' + String(num(seqDb().items[key]) + 1).padStart(4, '0');
  }

  /* ===== تخصيص الدفعات على الفواتير =====
     العيب القديم (موجة 3): allocate كان بيكتب قيد تخصيص بس — الدين المشتق
     ينقص من غير حركة خزنة ومن غير ختم paid/remaining على الفاتورة، فالدرج
     والإيصال وقفل اليوم ما يشوفوش التحصيل. الإصلاح: كل حصة بتتنفذ بمسار
     فاتورتها الحقيقي — كاشير عبر QRetail.collect (مطبق/فكة + ختم + خزنة
     بوسم فريد + duplicate بنفس idemKey) وأصلية عبر QInvoices.pay بخزنة —
     ومفيش قيد تخصيص إضافي على الكاشير (قيد + collect كان هيخصم مرتين من
     dueOf المشتق). قيد docs.allocations بيبقى لمرآة الأصلية بس (mirror،
     لأن pay مالوش idemKey) وللقيود القديمة قبل الإصلاح.
     خطة التوزيع بتتحفظ بمفتاح المحاولة قبل أي فلوس تتحرك: إعادة النقر/
     المحاولة بنفس المفتاح بتنفذ نفس الخطة بالظبط (duplicate في كل مسار)،
     مش خطة جديدة على أرصدة اتغيرت بعد نجاح جزئي. */
  function r2(v) { return Math.round(num(v) * 100) / 100; }
  function allocDb() { var d = load('docs.allocations', { items: [] }); d.items = d.items || []; return d; }
  function attemptDb() { var d = load('docs.allocAttempts', { items: [] }); d.items = d.items || []; return d; }
  /* حفظ متأكد منه بإعادة القراءة: فشل الحفظ معلن قبل ما أي فلوس تتحرك،
     مش نصف تخصيص صامت (save العادية بتبلع الخطأ). */
  function saveVerified(k, v, check) {
    try { window.QStore.setKv(k, v); } catch (e) { return false; }
    try { return !!check(load(k, null)); } catch (e) { return false; }
  }
  var DEBT_CUT = 'تخفيض متبقي آجل';
  /* المدفوع الفعلي = دفعات الفاتورة (من غير قيد تخفيض المتبقي الآجل بتاع
     المرتجع — ده مش تحصيل نقدي) + تخصيصات قديمة بلا قيد دفع (mirror بتاع
     الأصلية مستثنى لأنه مرآة قيد دفع موجود أصلًا في payments). */
  function paidOf(invoiceNo, inv) {
    var alloc = allocDb().items.filter(function (x) { return x.invoiceNo === invoiceNo && !x.mirror; })
      .reduce(function (a, x) { return a + num(x.amount); }, 0);
    var o = inv;
    if (!o && window.QRetail && window.QRetail.invoice) { try { o = window.QRetail.invoice(invoiceNo); } catch (e) { o = null; } }
    var direct = o ? (o.payments || []).filter(function (p) { return p.method !== DEBT_CUT; })
      .reduce(function (a, p) { return a + num(p.amount); }, 0) : 0;
    return r2(alloc + direct);
  }
  function isOriginal(inv) { return !!(inv && inv.customer && inv.src !== 'retail'); }
  /* المتبقي الفعلي: كاشير مرجعه QRetail.dueOf (الأصغر بين remaining
     المختومة والمشتقة بعد الدفعات والتخصيصات وقيد تخفيض المرتجع — فمفيش
     متبقي وهمي بعد مرتجع آجل)، وأصلية مرجعها QInvoices.calc. */
  function invoiceDue(inv) {
    if (!inv) return 0;
    if (isOriginal(inv)) {
      try { if (window.QInvoices && window.QInvoices.calc) return Math.max(0, r2(window.QInvoices.calc(inv).due)); } catch (e) {}
      return Math.max(0, r2(num(inv.remaining)));
    }
    try { if (window.QRetail && window.QRetail.dueOf) return Math.max(0, r2(window.QRetail.dueOf(inv))); } catch (e) {}
    return Math.max(0, r2(num(inv.total) - paidOf(inv.no, inv) -
      (inv.payments || []).filter(function (p) { return p.method === DEBT_CUT; })
        .reduce(function (a, p) { return a + num(p.amount); }, 0)));
  }
  function retailPool() {
    var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
    return invs.map(function (x) {
      return { kind: 'retail', inv: x, no: x.no, client: x.client || '', at: x.at || '', due: invoiceDue(x) };
    });
  }
  function originalPool() {
    var all = [];
    try { if (window.QInvoices && window.QInvoices.all) all = window.QInvoices.all() || []; } catch (e) { all = []; }
    return all.filter(function (x) { return x && x.src !== 'retail' && x.status !== 'ملغية'; })
      .map(function (x) {
        return { kind: 'original', inv: x, no: x.no, id: x.id, client: (x.customer && x.customer.name) || '',
          at: x.at || x.date || '', due: invoiceDue(x) };
      });
  }
  /* تحصيلات آجل اللي دخلت الخزنة في يوم معين (حركات «تحصيل آجل» بتاريخها هي،
     مش بتاريخ الفاتورة) — قفل يوم التحصيل يشوفها حتى لو الفاتورة من يوم فات. */
  function collectionsOn(day) {
    var out = { day: day || '', cash: 0, wallet: 0, total: 0, count: 0 };
    var moves = [];
    try { if (window.QCashbox && window.QCashbox.load) moves = window.QCashbox.load().moves || []; } catch (e) {}
    moves.forEach(function (m) {
      if (!m || m.type !== 'تحصيل آجل') return;
      var k = '';
      try { k = window.QDay && window.QDay.iso ? window.QDay.iso(m.ts) : String(m.ts || '').slice(0, 10); }
      catch (e) { k = String(m.ts || '').slice(0, 10); }
      if (day && k !== day) return;
      if ((m.account || 'درج') === 'محفظة') out.wallet = r2(out.wallet + num(m.amount));
      else out.cash = r2(out.cash + num(m.amount));
      out.count++;
    });
    out.total = r2(out.cash + out.wallet);
    return out;
  }
  function cashTagsOf(invoiceId) {
    var tags = [];
    try {
      var moves = (window.QCashbox && window.QCashbox.load) ? (window.QCashbox.load().moves || []) : [];
      moves.forEach(function (m) {
        if (m && m.type === 'تحصيل آجل' && String(m.tag || '').indexOf('inv-' + invoiceId + '-') === 0) tags.push(m.tag);
      });
    } catch (e) {}
    return tags;
  }
  /* حصة فاتورة أصلية: QInvoices.pay مالوش idemKey، فالمرآة في
     docs.allocations هي سجل عدم الازدواج: intent بصورة قبلية (paid وعدد
     الدفعات ووسوم الخزنة) بيتحفظ ويتأكد قبل الدفع، وبعده done. إعادة
     المحاولة: done = duplicate (وخزنة معلّقة بتتكمل بوسم مشتق من المفتاح)،
     وpending بيتحقق هل الدفع وصل فعلًا قبل ما يدفع تاني. */
  function allocateOriginal(entry, method, key) {
    var take = r2(entry.amount);
    var d = allocDb();
    var rec = d.items.filter(function (x) { return x.mirror && x.idemKey === key && x.invoiceNo === entry.invoiceNo; })[0];
    var inv = null;
    try { inv = window.QInvoices.get(entry.invoiceId); } catch (e) { inv = null; }
    if (!inv) return { ok: false, msg: 'الفاتورة الأصلية ' + entry.invoiceNo + ' مش موجودة' };
    var toCashbox = method === 'كاش' || method === 'محفظة';
    var account = method === 'محفظة' ? 'محفظة' : 'درج';
    function postPendingCash(r) {
      var tag = 'alloc-' + key;
      try {
        var res = window.QCashbox.addMove('تحصيل آجل', r2(r.amount),
          'تحصيل فاتورة ' + entry.invoiceNo + (entry.client ? ' · ' + entry.client : ''),
          { tag: tag, account: account });
        if (res && (res.ok || res.duplicate)) { r.cashState = 'ok'; return ''; }
        return (res && res.msg) || 'الخزنة رفضت الحركة';
      } catch (e) { return String((e && e.message) || e); }
    }
    function finish(r, applied, duplicate, warning) {
      var dd = allocDb();
      var i = dd.items.findIndex(function (x) { return x.id === r.id; });
      if (i > -1) { dd.items[i] = r; save('docs.allocations', dd); }
      return { ok: true, applied: r2(applied), duplicate: !!duplicate, warning: warning || '',
        treasuryPending: r.cashState === 'pending' ? [{ method: method, amount: r2(r.amount), invoiceNo: entry.invoiceNo }] : [] };
    }
    if (rec && rec.status === 'done') {
      var warn = '';
      if (rec.cashState === 'pending' && toCashbox) {
        var err = postPendingCash(rec);
        if (err) warn = 'تحذير خزنة: تحصيل فاتورة ' + entry.invoiceNo + ' متسجل عليها لكن حركة الخزنة لسه ما اتسجلتش (' + err + ') — أعد نفس المحاولة بعد إصلاح الخزنة وهتتسجل مرة واحدة.';
      }
      return finish(rec, rec.amount, true, warn);
    }
    if (rec && rec.status === 'pending') {
      var cNow = window.QInvoices.calc(inv);
      var landed = cNow.paid >= num(rec.snapshotPaid) + take - 0.004 &&
        (inv.payments || []).length > num(rec.snapshotPayments);
      if (landed) {
        rec.status = 'done'; rec.amount = take;
        if (!toCashbox) rec.cashState = 'none';
        else {
          var tagsNow = cashTagsOf(entry.invoiceId);
          var fresh = tagsNow.filter(function (t) { return (rec.snapshotTags || []).indexOf(t) < 0; });
          rec.cashState = fresh.length ? 'ok' : 'pending';
        }
        var w2 = '';
        if (rec.cashState === 'pending') {
          var e2 = postPendingCash(rec);
          if (e2) w2 = 'تحذير خزنة: تحصيل فاتورة ' + entry.invoiceNo + ' متسجل عليها لكن حركة الخزنة لسه ما اتسجلتش (' + e2 + ') — أعد نفس المحاولة بعد إصلاح الخزنة وهتتسجل مرة واحدة.';
        }
        return finish(rec, take, true, w2);
      }
      /* ما وصلش: نكمل بنفس سجل الـintent */
    } else {
      rec = { id: uid('AL'), mirror: true, status: 'pending', idemKey: key, invoiceNo: entry.invoiceNo,
        invoiceId: entry.invoiceId, client: entry.client || '', amount: take, method: method,
        snapshotPaid: r2(window.QInvoices.calc(inv).paid), snapshotPayments: (inv.payments || []).length,
        snapshotTags: cashTagsOf(entry.invoiceId), cashState: toCashbox ? 'pending' : 'none',
        at: nowIso(), by: me().name };
      d.items.push(rec);
      var recId = rec.id;
      if (!saveVerified('docs.allocations', d, function (v) {
        return v && (v.items || []).some(function (x) { return x.id === recId; });
      })) return { ok: false, msg: 'حفظ سجل التخصيص ما اتأكدش — مفيش دفع اتنفذ على فاتورة ' + entry.invoiceNo + '، أعد المحاولة' };
    }
    var r = window.QInvoices.pay(entry.invoiceId, take, { method: method, toCashbox: toCashbox, account: account });
    if (!r || !r.ok) return { ok: false, msg: (r && r.msg) || ('الدفع على فاتورة ' + entry.invoiceNo + ' فشل') };
    rec.status = 'done'; rec.amount = r2(r.applied);
    var warning = '';
    if (toCashbox) {
      if (r.cash && r.cash.ok) rec.cashState = 'ok';
      else if (r.cash && /اتسجلت قبل كده/.test(r.cash.msg || '')) rec.cashState = 'duplicate-tag';
      else {
        rec.cashState = 'pending';
        warning = 'تحذير خزنة: تحصيل فاتورة ' + entry.invoiceNo + ' اتسجل عليها (' + r2(r.applied) +
          ') لكن حركة الخزنة ما اتسجلتش (' + ((r.cash && r.cash.msg) || 'الخزنة رفضت') +
          ') — أعد نفس المحاولة بنفس البيانات بعد إصلاح الخزنة وهتتسجل حركة الخزنة بس من غير دفع تاني.';
      }
    } else rec.cashState = 'none';
    return finish(rec, r.applied, false, warning);
  }
  /* دفعة: بتتوزع على أقدم فاتورة مستحقة الأول (كاشير وأصلية معًا، كل واحدة
     بمسارها). فوق المتبقي: المطبق بالمتبقي والزيادة فكة معلنة ما بتدخلش
     الخزنة. على مسددة/بلا مستحق: رفض صريح بلا أثر. الوسيلة لازم تتقال
     صراحة — مفيش افتراض كاش صامت. */
  function allocate(o) {
    o = o || {};
    var amount = r2(o.amount);
    if (!(amount > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var method = String(o.method || '').trim();
    if (['كاش', 'محفظة', 'كارت', 'تحويل'].indexOf(method) < 0)
      return { ok: false, msg: 'اختار وسيلة الدفع صراحة (كاش/محفظة/كارت/تحويل) — مفيش افتراض صامت، والآجل/تخفيض المتبقي مش وسيلة تحصيل' };
    var key = String(o.idemKey || '').trim() || uid('ALLOC');
    var ad = attemptDb();
    var attempt = ad.items.filter(function (x) { return x.key === key; })[0];
    if (attempt && (r2(attempt.amount) !== amount || attempt.method !== method ||
        String(attempt.client || '') !== String(o.client || '') ||
        String(attempt.invoiceNo || '') !== String(o.invoiceNo || '')))
      return { ok: false, msg: 'مفتاح المحاولة ده مستخدم لمحاولة تخصيص مختلفة (مبلغ/وسيلة/عميل) — دي محاولة جديدة بمفتاح جديد' };
    if (!attempt) {
      var pool = retailPool().concat(originalPool());
      if (o.invoiceNo) {
        var hit = pool.filter(function (x) { return x.no === o.invoiceNo; })[0];
        if (!hit) return { ok: false, msg: 'الفاتورة ' + o.invoiceNo + ' مش موجودة' };
        if (hit.due <= 0.004) return { ok: false, msg: 'فاتورة ' + o.invoiceNo + ' مدفوعة بالكامل — مفيش متبقي يتخصص عليه، ومفيش أي أثر اتسجل' };
        pool = [hit];
      } else {
        pool = pool.filter(function (x) { return !o.client || x.client === o.client; })
          .filter(function (x) { return x.due > 0.004; })
          .sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
        if (!pool.length) return { ok: false, msg: 'مفيش متبقي مستحق' + (o.client ? ' على «' + o.client + '»' : '') + ' — الفواتير مسددة أو مفيش فواتير، ومفيش أي أثر اتسجل' };
      }
      var left = amount, plan = [];
      pool.forEach(function (x) {
        if (left <= 0.004) return;
        var take = r2(Math.min(left, x.due));
        if (take <= 0) return;
        plan.push({ invoiceNo: x.no, invoiceId: x.id || '', kind: x.kind, client: x.client, amount: take });
        left = r2(left - take);
      });
      attempt = { key: key, client: o.client || '', invoiceNo: o.invoiceNo || '', amount: amount,
        method: method, plan: plan, status: 'pending', at: nowIso(), by: me().name, note: o.note || '' };
      ad.items.push(attempt);
      if (ad.items.length > 500) ad.items = ad.items.filter(function (x) { return x.status !== 'done'; })
        .concat(ad.items.filter(function (x) { return x.status === 'done'; }).slice(-200));
      if (!saveVerified('docs.allocAttempts', ad, function (v) {
        return v && (v.items || []).some(function (x) { return x.key === key; });
      })) return { ok: false, msg: 'حفظ خطة التخصيص ما اتأكدش في المخزن — مفيش أي تحصيل اتنفذ، أعد نفس المحاولة' };
    }
    var allocated = 0, outPlan = [], warnings = [], pending = [], allDup = attempt.plan.length > 0;
    for (var i = 0; i < attempt.plan.length; i++) {
      var e = attempt.plan[i], res;
      if (e.kind === 'retail') {
        if (!window.QRetail || !window.QRetail.collect)
          return { ok: false, partial: allocated > 0, allocated: r2(allocated), plan: outPlan, idemKey: key,
            msg: 'مسار تحصيل الكاشير (QRetail.collect) مش متاح — التخصيص وقف عند فاتورة ' + e.invoiceNo +
              (allocated > 0 ? ' بعد ما اتطبق ' + r2(allocated) + ' على اللي قبلها' : ' من غير أي أثر') + '، أعد نفس المحاولة بعد ما يتحمل' };
        res = window.QRetail.collect({ invoiceNo: e.invoiceNo, amount: e.amount, method: method,
          idemKey: key + ':' + e.invoiceNo });
        if (!res || !res.ok)
          return { ok: false, partial: allocated > 0, allocated: r2(allocated), plan: outPlan, idemKey: key,
            msg: 'التخصيص وقف عند فاتورة ' + e.invoiceNo + ': ' + ((res && res.msg) || 'التحصيل فشل') +
              (allocated > 0 ? ' — اللي اتطبق قبلها ' + r2(allocated) + ' متسجل بمساره، وأعد نفس المحاولة بنفس البيانات وهيكمل من هنا من غير ازدواج' : ' — مفيش أي أثر اتسجل') };
        if (res.warning) warnings.push(res.warning);
        (res.treasuryPending || []).forEach(function (p) { pending.push(p); });
        allocated = r2(allocated + num(res.applied));
        if (!res.duplicate) allDup = false;
        outPlan.push({ invoiceNo: e.invoiceNo, kind: 'retail', amount: r2(res.applied),
          duplicate: !!res.duplicate, remaining: r2(res.remaining) });
      } else {
        res = allocateOriginal(e, method, key + ':' + e.invoiceNo);
        if (!res.ok)
          return { ok: false, partial: allocated > 0, allocated: r2(allocated), plan: outPlan, idemKey: key,
            msg: 'التخصيص وقف عند فاتورة ' + e.invoiceNo + ': ' + res.msg +
              (allocated > 0 ? ' — اللي اتطبق قبلها ' + r2(allocated) + ' متسجل بمساره، وأعد نفس المحاولة بنفس البيانات وهيكمل من هنا من غير ازدواج' : ' — مفيش دفع اتنفذ عليها') };
        if (res.warning) warnings.push(res.warning);
        (res.treasuryPending || []).forEach(function (p) { pending.push(p); });
        allocated = r2(allocated + num(res.applied));
        if (!res.duplicate) allDup = false;
        var after = null;
        try { after = window.QInvoices.get(e.invoiceId); } catch (err) { after = null; }
        outPlan.push({ invoiceNo: e.invoiceNo, kind: 'original', amount: r2(res.applied),
          duplicate: !!res.duplicate, remaining: after ? invoiceDue(after) : null });
      }
    }
    var ad2 = attemptDb();
    var ai = ad2.items.findIndex(function (x) { return x.key === key; });
    if (ai > -1) { ad2.items[ai].status = 'done'; save('docs.allocAttempts', ad2); }
    var change = r2(amount - allocated);
    audit('تخصيص دفعة ' + allocated + ' (' + method + ') على ' + outPlan.length + ' فاتورة' +
      (change > 0 ? ' · فكة ' + change : '') + (allDup ? ' · إعادة محاولة duplicate' : ''), { module: 'docs' });
    return { ok: true, allocated: allocated, change: change, remaining: change, plan: outPlan,
      method: method, idemKey: key, duplicate: allDup,
      treasuryPending: pending, warning: warnings.join(' ') };
  }
  function allocations(invoiceNo) { return allocDb().items.filter(function (x) { return !invoiceNo || x.invoiceNo === invoiceNo; }); }
  function clientStatement(client) {
    var rows = [];
    retailPool().filter(function (x) { return x.client === client; }).forEach(function (x) {
      var inv = x.inv;
      var allocTotal = allocDb().items.filter(function (a) { return a.invoiceNo === x.no && !a.mirror; })
        .reduce(function (a, y) { return a + num(y.amount); }, 0);
      /* paid المختومة + تخصيص قديم لسه ما اتختمش؛ قيد تخفيض المرتجع مش مدفوع */
      var paid = inv.paid != null
        ? r2(num(inv.paid) + Math.max(0, allocTotal - num(inv.allocStamped)))
        : paidOf(x.no, inv);
      rows.push({ no: x.no, at: x.at, kind: 'retail', total: r2(num(inv.total)), paid: paid, due: x.due });
    });
    originalPool().filter(function (x) { return x.client === client; }).forEach(function (x) {
      var c = { total: 0, paid: 0 };
      try { c = window.QInvoices.calc(x.inv); } catch (e) {}
      rows.push({ no: x.no, at: x.at, kind: 'original', total: r2(c.total), paid: r2(c.paid), due: x.due });
    });
    rows.sort(function (a, b) { return new Date(a.at) - new Date(b.at); });
    return { client: client, invoices: rows, total: r2(rows.reduce(function (a, x) { return a + x.total; }, 0)),
      paid: r2(rows.reduce(function (a, x) { return a + x.paid; }, 0)),
      due: r2(rows.reduce(function (a, x) { return a + x.due; }, 0)) };
  }

  /* ===== حساب الطرف التالت: مستحقات والتزامات وتسوية ===== */
  function partyDb() { var d = load('docs.parties', { items: [] }); d.items = d.items || []; return d; }
  function addParty(o) {
    o = o || {};
    var nm = String(o.name || '').trim();
    if (!nm) return { ok: false, msg: 'اكتب اسم الطرف' };
    var role = o.role || 'مالك';
    if (['مالك', 'مستأجر', 'مرسل', 'سائق', 'شركة تأمين', 'مورد'].indexOf(role) < 0) return { ok: false, msg: 'صفة غير معروفة' };
    var d = partyDb();
    if (d.items.some(function (x) { return x.name === nm && x.role === role; })) return { ok: false, msg: 'الطرف موجود بنفس الصفة' };
    var rec = { id: uid('PT'), name: nm, role: role, at: nowIso(), by: me().name };
    d.items.push(rec); save('docs.parties', d);
    return { ok: true, party: rec };
  }
  function parties(role) { return partyDb().items.filter(function (x) { return !role || x.role === role; }); }
  function moveDb() { var d = load('docs.partyMoves', { items: [] }); d.items = d.items || []; return d; }
  /* حركة على حساب طرف: له (+ يعني مستحق للطرف) أو عليه (− يعني عليه) */
  function partyMove(o) {
    o = o || {};
    var p = partyDb().items.filter(function (x) { return x.id === o.partyId; })[0];
    if (!p) return { ok: false, msg: 'الطرف مش موجود' };
    var amt = num(o.amount);
    if (!amt) return { ok: false, msg: 'المبلغ مطلوب' };
    var dir = o.direction === 'عليه' ? -1 : 1;
    var kind = o.kind || 'حركة';
    var d = moveDb();
    var bal = d.items.filter(function (x) { return x.partyId === p.id; }).reduce(function (a, x) { return a + num(x.signed); }, 0) + dir * amt;
    var rec = { id: uid('MV'), partyId: p.id, party: p.name, role: p.role, kind: kind, amount: amt, direction: dir > 0 ? 'له' : 'عليه',
      signed: dir * amt, balanceAfter: bal, ref: o.ref || '', note: o.note || '', at: nowIso(), by: me().name };
    d.items.push(rec); save('docs.partyMoves', d);
    return { ok: true, movement: rec, balance: bal };
  }
  function partyBalance(partyId) {
    return moveDb().items.filter(function (x) { return x.partyId === partyId; }).reduce(function (a, x) { return a + num(x.signed); }, 0);
  }
  function partyLedger(partyId) { return moveDb().items.filter(function (x) { return x.partyId === partyId; }); }
  /* تسوية دورية: بنسجل تحويل صافي للطرف وبينتهي رصيده */
  function settleParty(partyId, o) {
    o = o || {};
    var bal = partyBalance(partyId);
    if (Math.abs(bal) < 0.005) return { ok: false, msg: 'مفيش رصيد يستحق تسوية' };
    var amount = o.amount != null ? num(o.amount) : Math.abs(bal);
    if (amount <= 0) return { ok: false, msg: 'مبلغ التسوية لازم يكون أكبر من صفر' };
    if (amount > Math.abs(bal) + 0.005) return { ok: false, msg: 'التسوية أكبر من الرصيد (' + Math.round(Math.abs(bal)) + ')' };
    var mv = partyMove({ partyId: partyId, amount: amount, kind: 'تسوية/تحويل', direction: bal > 0 ? 'عليه' : 'له',
      ref: o.ref || '', note: o.note || 'تسوية دورية' });
    if (!mv.ok) return mv;
    var sd = load('docs.settlements', { items: [] }); sd.items = sd.items || [];
    sd.items.push({ id: uid('ST'), partyId: partyId, amount: amount, at: nowIso(), by: me().name, ref: o.ref || '' });
    save('docs.settlements', sd);
    return { ok: true, movement: mv.movement, balance: mv.balance };
  }
  /* إيراد المحل = العمولات بس، مش الإيجار ولا التحصيل اللي بيتحول لغيره */
  function revenue() {
    var moves = moveDb().items;
    /* العمولة إيراد المكتب مهما كان اتجاهها على حساب الطرف (بتتخصم من مستحقه = دخل للمكتب) */
    var commission = moves.filter(function (x) { return x.kind === 'عمولة'; }).reduce(function (a, x) { return a + Math.abs(num(x.signed)); }, 0);
    var passThrough = moves.filter(function (x) { return ['إيجار', 'تأمين', 'صيانة', 'تحصيل عند التسليم'].indexOf(x.kind) > -1; })
      .reduce(function (a, x) { return a + Math.abs(num(x.signed)); }, 0);
    var held = parties().map(function (p) { return { party: p.name, role: p.role, balance: partyBalance(p.id) }; })
      .filter(function (x) { return Math.abs(x.balance) > 0.004; });
    return { commission: commission, passThrough: passThrough, held: held,
      heldTotal: held.reduce(function (a, x) { return a + x.balance; }, 0) };
  }

  window.QDocs = { next: next, peek: peek, allocate: allocate, allocations: allocations, paidOf: paidOf, invoiceDue: invoiceDue,
    collectionsOn: collectionsOn,
    clientStatement: clientStatement, addParty: addParty, parties: parties, partyMove: partyMove, partyBalance: partyBalance,
    partyLedger: partyLedger, settleParty: settleParty, revenue: revenue };
})();
