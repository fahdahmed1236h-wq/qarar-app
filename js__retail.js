/* QARAR 2 — قدرات التجزئة العامة (بتخدم عائلة التجارة كلها: 1-30)
   1) صنف له SKU وباركود، والمتغيرات (مقاس × لون) أصناف مستقلة برصيدها.
   2) سعر تجزئة وسعر جملة، والسعر بيتحدد حسب نوع العميل.
   3) مرتجع واستبدال كحركة مخزون وفلوس مع إشعار دائن.
   4) جرد وفروقات: الفرق بيتسجل بسببه، ومفيش تعديل صامت.
   5) وردية كاشير: افتتاح بعهدة، تحصيلات، تقفيل بفرق معلن.
   كل الأرقام من بيانات المستخدم، ومفيش أي رقم ثابت هنا. */
(function () {
  var IKEY = 'retail.items', TKEY = 'retail.tx', SKEY = 'retail.stocktakes', SHKEY = 'retail.shifts';
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(v) { return Math.round(num(v) * 100) / 100; }
  var uidSeq = 0;
  /* معرّف بلا تصادم عملي: وقت + عدّاد متسلسل + عشوائي واسع — الصيغة القديمة
     (آخر 6 أرقام وقت + رقمين عشوائي) كانت بتصادم في بيعات سريعة بنفس
     المللي ثانية، ودمج الفواتير بالمعرّف كان بيوقع فاتورة من الإحصاءات. */
  function uid(p) { return p + '-' + Date.now().toString(36) + '-' + (++uidSeq).toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }
  function nowIso() { return new Date().toISOString(); }

  /* ===== حركة الخزنة (الدرج) لبيع/مرتجع: الفشل عمره ما يبقى صامت =====
     السلوك المختار (موجة 3): العملية بتتسجل (فاتورة/إشعار + مخزون) وبعدين
     حركة الدرج بتتحاول. لو حارس الخزنة رفض (صلاحية/فترة مقفلة: addMove
     رجّع {ok:false} أو false أو رمى، أو QCashbox مش متاحة أصلًا) ما بنلغيش
     المستند ولا بنرجّع ok:false — لأن المستند اتحفظ فعلًا وok:false كانت
     هتدعو الواجهة لإعادة إرسال تعمل فاتورة/إشعار تاني. بدل كده: النتيجة
     فيها warning صريح + treasuryPending، والعلامة بتتحفظ على المستند نفسه،
     وإعادة المحاولة بنفس idemKey بترجع duplicate وبتعيد الحركات المعلّقة
     بس بنفس الـtag (الخزنة بتمنع ازدواج الـtag) — لا مستند ولا درج مرتين.
     إيقاف العملية قبل الحفظ اترفض: كان هيتطلب حركة درج قبل المستند، ولو
     الحفظ وقع بعدها تبقى حركة يتيمة بلا فاتورة، والفشل الجزئي (كاش عدّى
     ومحفظة اترفضت) مالوش عكس آمن معروف في عقد addMove. */
  function treasuryPost(moves) {
    var pending = [];
    (moves || []).forEach(function (m) {
      if (!(num(m.amount) > 0)) return;
      if (!window.QCashbox || !window.QCashbox.addMove) {
        pending.push({ method: m.method, amount: r2(m.amount), tag: m.tag, msg: 'الخزنة غير متاحة (QCashbox مش محمّلة)' });
        return;
      }
      try {
        var opts = { tag: m.tag };
        if (m.account) opts.account = m.account;
        var res = window.QCashbox.addMove(m.type, r2(m.amount), m.note, opts);
        if (res === false || (res && res.ok === false)) {
          pending.push({ method: m.method, amount: r2(m.amount), tag: m.tag, msg: (res && res.msg) || 'الخزنة رفضت الحركة' });
        }
      } catch (e) {
        pending.push({ method: m.method, amount: r2(m.amount), tag: m.tag, msg: String((e && e.message) || e || 'خطأ في الخزنة') });
      }
    });
    return pending;
  }
  function treasuryWarningText(pending, label) {
    if (!pending || !pending.length) return '';
    return 'تحذير خزنة: ' + label + ' اتسجلت لكن حركة الدرج ما اتسجلتش (' +
      pending.map(function (p) { return p.method + ' ' + p.amount + ': ' + p.msg; }).join('؛ ') +
      ') — متعلمة treasuryPending، وإعادة المحاولة بنفس مفتاح عدم الازدواج هتسجل حركة الدرج بس من غير ما تكرر المستند.';
  }
  /* بيحاول الحركات (أو المعلّق منها بس لو onlyPending) وبيختم النتيجة على المستند */
  function applyTreasury(rec, moves, label, onlyPending) {
    var todo = moves;
    if (onlyPending && rec.treasuryPending && rec.treasuryPending.length) {
      var tags = {};
      rec.treasuryPending.forEach(function (p) { if (p.tag) tags[p.tag] = true; });
      if (Object.keys(tags).length) todo = moves.filter(function (m) { return tags[m.tag]; });
    }
    var pending = treasuryPost(todo);
    rec.treasuryPending = pending;
    rec.treasuryWarning = treasuryWarningText(pending, label);
    return pending;
  }
  /* تجميع حسب الوسيلة قبل الخزنة: دفعتان كاش (25+25) على نفس الفاتورة كانوا
     بيطلعوا بنفس الوسم، فالخزنة تاخد الأولى بس (duplicate أو تعارض وسم)
     والدرج ينقص عن المدفوع المحفوظ على الفاتورة. حركة واحدة بمجموع الوسيلة. */
  /* حساب الخزنة لكل وسيلة فعلية: كاش=درج، محفظة/فودافون=محفظة،
     تحويل/كارت=بنك. «رصيد عميل» مش فلوس جديدة (اتحصّلت يوم الدفع
     الأصلي واتسوت مرتجعًا) فلا حركة خزنة ولا محصّل جديد — خصم دفتر
     الرصيد بس. قبل كده بيع التحويل/الكارت كان يختم الفاتورة والمحصّل
     بلا أثر بنك، فيبان الدرج ناقصًا عن المحصّل بلا تفسير (بلاغ a11). */
  function acctOfMethod(method) {
    return method === 'كاش' ? 'درج'
      : (method === 'محفظة' || method === 'فودافون كاش') ? 'محفظة'
      : (method === 'تحويل' || method === 'تحويل بنكي' || method === 'كارت' || method === 'بطاقة') ? 'بنك' : '';
  }
  function sumByAccount(list) {
    var out = {}, order = [];
    (list || []).forEach(function (p) {
      var acct = acctOfMethod(p && p.method);
      if (!(num(p && p.amount) > 0) || !acct) return;
      if (out[acct] == null) { out[acct] = { account: acct, method: p.method, amount: 0 }; order.push(acct); }
      out[acct].amount = r2(out[acct].amount + num(p.amount));
    });
    return order.map(function (a) { return out[a]; });
  }
  var ACCT_SLUG = { 'درج': 'cash', 'محفظة': 'wallet', 'بنك': 'bank' };
  function saleTreasuryMoves(rec) {
    return sumByAccount(rec.payments).map(function (p) {
      return { method: p.method,
        type: p.account === 'درج' ? 'مبيعات كاش' : p.account === 'محفظة' ? 'محفظة' : 'مبيعات بنكية',
        amount: p.amount, note: 'بيع ' + rec.no,
        tag: 'retail-' + rec.no + '-' + ACCT_SLUG[p.account], account: p.account };
    });
  }
  function cnTreasuryMoves(rec) {
    return sumByAccount(rec.plan).map(function (p) {
      return { method: p.method,
        type: p.account === 'درج' ? 'مرتجع نقدي' : p.account === 'محفظة' ? 'مرتجع محفظة' : 'مرتجع بنكي',
        amount: r2(p.amount), note: 'مرتجع ' + rec.creditNote + ' على ' + rec.invoiceNo,
        tag: 'retail-cn-' + rec.creditNote + '-' + ACCT_SLUG[p.account], account: p.account };
    });
  }
  /* خصم رصيد العميل مرة واحدة لكل مرجع: حركة الدفتر موسومة
     ref+kind، وإعادة المحاولة (duplicate بيع/تحصيل) بتكمّل الخصم
     المعلّق بس لو ما اتسجلش، ولا تخصم مرتين أبدًا. */
  function ensureCreditDebit(client, amount, ref) {
    var amt = r2(amount);
    if (!(amt > 0)) return true;
    var exists = creditDb().items.some(function (x) {
      return x.client === client && x.ref === ref && x.kind === 'اتصرف في فاتورة';
    });
    if (exists) return true;
    creditMove(client, -amt, 'اتصرف في فاتورة', ref);
    return creditDb().items.some(function (x) {
      return x.client === client && x.ref === ref && x.kind === 'اتصرف في فاتورة';
    });
  }

  /* ================= الأصناف والمتغيرات ================= */
  /* مصدر واحد: الأصناف بقت في مستند التطبيق (D.items) — الكاشير والمخزون بيقروا نفس الحاجة */
  function shellDoc() {
    try {
      if (window.QD && window.QD.load) {
        var D = window.QD.load();
        if (D && Array.isArray(D.items)) return D;
      }
    } catch (e) {}
    return null;
  }
  function itemsDb() {
    var D = shellDoc();
    if (!D) { var d = load(IKEY, { items: [] }); d.items = d.items || []; return d; }
    D.items.forEach(function (x) {
      if (x.sku == null) x.sku = String(x.id || '');
      if (x.barcode == null) x.barcode = '';
      if (x.unit == null) x.unit = 'قطعة';
      if (x.variant == null) x.variant = {};
      if (x.priceRetail == null) x.priceRetail = num(x.price);
      if (x.priceWholesale == null) x.priceWholesale = num(x.price);
    });
    return D;
  }
  function saveItems(d) {
    /* حارس صريح: قبل كده غياب QD (أو وقوع QD.save) كان بيوقع في نداء ذاتي
       لا نهائي. دلوقتي: QD غائبة = مسار بديل آمن هو نفس مخزن itemsDb
       الاحتياطي (retail.items) فالقراءة والكتابة على نفس المكان. أما QD
       موجودة وحفظها وقع فده خطأ واضح بيترمي زي ما هو — كتابة نسخة جانبية
       في retail.items كانت هتتتجاهل في القراءة (itemsDb بتفضّل مستند QD)
       وتبقى تباعد صامت بين نسختين. */
    if (!d || !Array.isArray(d.items)) return d;
    if (window.QD && window.QD.save) {
      /* QD.save الحقيقي بيرجع false عند فشل الكتابة ومبيرميش — تجاهل
         القيمة كان بيخلي تحريك مخزون غير محفوظ يبان ناجح. false الصريحة
         خطأ واضح بيترمي؛ undefined من stubs/تنفيذات قديمة مش فشل. */
      if (window.QD.save(d) === false) throw new Error('حفظ المخزون ما اتأكدش (QD.save رجّع false)');
      try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {}
      return d;
    }
    return save(IKEY, d);
  }
  function variantKey(v) { v = v || {}; return [v.size || '', v.color || '', v.extra || ''].join('|'); }
  function itemLabel(it) {
    var v = it.variant || {};
    var parts = [it.name];
    if (v.size) parts.push(v.size);
    if (v.color) parts.push(v.color);
    return parts.join(' — ');
  }
  /* إضافة صنف/متغير: نفس الاسم بمقاس ولون مختلف = صنف مستقل برصيده */
  function addItem(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم الصنف' };
    var d = itemsDb();
    var vk = variantKey(o.variant);
    var dup = d.items.filter(function (x) { return x.name === name && variantKey(x.variant) === vk; })[0];
    if (dup) return { ok: false, msg: 'الصنف ده بنفس المتغير موجود بالفعل (' + itemLabel(dup) + ')' };
    var barcode = String(o.barcode || '').trim();
    if (barcode && d.items.some(function (x) { return x.barcode === barcode; })) return { ok: false, msg: 'الباركود مستخدم لصنف تاني' };
    var it = { id: uid('IT'), sku: String(o.sku || '').trim() || ('SKU-' + String(d.items.length + 1).padStart(4, '0')),
      name: name, variant: o.variant || {}, barcode: barcode, unit: o.unit || 'قطعة',
      stock: num(o.stock), cost: num(o.cost),
      priceRetail: num(o.priceRetail != null ? o.priceRetail : o.price),
      priceWholesale: num(o.priceWholesale != null ? o.priceWholesale : (o.priceRetail != null ? o.priceRetail : o.price)),
      cat: String(o.cat || 'من الكاشير'), price: num(o.priceRetail != null ? o.priceRetail : o.price), daily: 0, days: 999, supplier: String(o.supplier || ''),
      created: nowIso() };
    if (d.items.some(function (x) { return x.sku === it.sku; })) it.sku = it.sku + '-' + String(d.items.length + 1);
    d.items.push(it); saveItems(d);
    audit('صنف جديد: ' + itemLabel(it) + ' (' + it.sku + ')', { module: 'retail' });
    return { ok: true, item: it };
  }
  function find(q) {
    q = String(q || '').trim();
    if (!q) return null;
    var d = itemsDb();
    return d.items.filter(function (x) { return x.barcode === q || x.sku === q; })[0] ||
      d.items.filter(function (x) { return itemLabel(x).indexOf(q) > -1 || x.name.indexOf(q) > -1; })[0] || null;
  }
  function priceFor(it, customerType) {
    if (!it) return 0;
    return (String(customerType || '').indexOf('جملة') > -1 || String(customerType || '') === 'wholesale') ? num(it.priceWholesale) : num(it.priceRetail);
  }
  function stockOf(id) { var it = itemsDb().items.filter(function (x) { return x.id === id; })[0]; return it ? num(it.stock) : 0; }
  /* خصم المخزون المركزي: أي delta سالب (بيع/صرف/تحويل/هالك/إنتاج)
     بيعدّي على حارس قفل الدفعات الأول — الكمية المقفولة QC ما تتخصمش.
     opts: {batch, kind} لو السطر محدد تشغيلة أو نوع الحركة. */
  function batchGuardCheck(it, qty, opts) {
    opts = opts || {};
    try {
      if (window.QBatchGuard && window.QBatchGuard.guard) {
        return window.QBatchGuard.guard({
          itemId: it.id, sku: it.sku, name: it.name,
          batch: opts.batch || opts.lot || '', batches: it.batches || it.lots || [],
          qty: qty, stock: num(it.stock), kind: opts.kind || 'adjust'
        });
      }
    } catch (e) { return { ok: false, code: 'BATCH_GUARD_ERROR', msg: 'حارس قفل الدفعات وقع — الخصم اتوقف احتياطيًا لحد ما يتصلح' }; }
    return { ok: true };
  }
  function adjustStock(id, delta, reason, ref, opts) {
    var d = itemsDb(), it = d.items.filter(function (x) { return x.id === id; })[0];
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    if (num(delta) < 0) {
      var g = batchGuardCheck(it, -num(delta), opts);
      if (!g.ok) return g;
    }
    it.stock = num(it.stock) + num(delta);
    it.moves = it.moves || [];
    it.moves.push({ delta: num(delta), reason: reason || '', ref: ref || '', at: nowIso(), after: it.stock });
    saveItems(d);
    return { ok: true, stock: it.stock };
  }
  function listItems(q) {
    var d = itemsDb().items;
    if (q) { var f = String(q).toLowerCase(); d = d.filter(function (x) { return (itemLabel(x) + ' ' + x.sku + ' ' + x.barcode).toLowerCase().indexOf(f) > -1; }); }
    return d.map(function (x) { return { id: x.id, sku: x.sku, label: itemLabel(x), barcode: x.barcode, stock: num(x.stock),
      cost: num(x.cost), retail: num(x.priceRetail), wholesale: num(x.priceWholesale), unit: x.unit }; });
  }

  /* ================= الفواتير والبيع ================= */
  function meObj() { try { return (window.QSec && window.QSec.me) ? window.QSec.me() : { name: '', role: 'owner', key: '' }; } catch (e) { return { name: '', role: 'owner', key: '' }; } }
  function invDb() { var d = load('retail.invoices', { items: [] }); d.items = d.items || []; return d; }
  function invoices() { return invDb().items; }
  function invByNo(no) {
    var q = String(no || '').trim(); if (!q) return null;
    return invoices().filter(function (x) { return x.no === q || x.id === q; })[0] || null;
  }
  /* مرايا مشتقة لقرّاء Origin (due/status/onCredit): مصدر الحقيقة يفضل
     payments + paid/remaining على الفاتورة نفسها، والمرايا بتتختم مع كل
     كتابة فما تبقاش مصدرًا ثانيًا. onCredit تاريخي: اتولدت بمتبقي آجل
     (كامل أو جزئي) ويفضل true بعد التحصيل عشان المستند يقول «آجل اتحصّلت». */
  function stampDerived(inv) {
    if (!inv) return inv;
    var rem = inv.remaining != null ? r2(Math.max(0, num(inv.remaining)))
      : r2(Math.max(0, num(inv.total) - num(inv.paid)));
    inv.remaining = rem; inv.due = rem;
    inv.status = rem <= 0.004 ? 'مدفوعة' : (num(inv.paid) > 0.004 ? 'مدفوعة جزئيًا' : 'غير مدفوعة');
    if (inv.onCredit == null) inv.onCredit = rem > 0.004;
    inv.closed = rem <= 0.004;
    return inv;
  }
  /* ملف عميل باسمه بس (بلا قيد دين): الدين مشتق من فواتير الكاشير في
     CRM (retailDue) ورصيد المرتجع من دفتره، فإنشاء الملف بيخلي الرقمين
     باينين في القائمة/الكشف من غير addCharge/addPayment مزدوج. */
  function ensureCustomerFile(name) {
    var nm = String(name || '').trim();
    if (!nm || nm === 'عميل نقدي' || !window.QCRM || !window.QCRM.customers) return;
    try {
      var norm = function (x) { return String(x || '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase(); };
      var found = (window.QCRM.customers() || []).some(function (c) { return c && norm(c.name) === norm(nm); });
      if (!found && window.QCRM.saveCustomer) window.QCRM.saveCustomer({ name: nm });
    } catch (e) {}
  }
  /* بيع: فاتورة بسطور ليها معرّف، والدفع بوسيلته — المخزون بينقص وقت البيع */
  function sell(o) {
    o = o || {};
    /* إعادة إرسال بنفس مفتاح عدم الازدواج ترجع نفس الفاتورة — لا مخزون ولا
       فاتورة مرتين، ولو حركة الدرج كانت معلّقة (treasuryPending) بتتحاول تاني */
    if (o.idemKey) {
      var dd = invDb(), dupInv = dd.items.filter(function (x) { return x.idemKey === o.idemKey; })[0];
      if (dupInv) {
        var dupPending = (dupInv.treasuryPending && dupInv.treasuryPending.length)
          ? applyTreasury(dupInv, saleTreasuryMoves(dupInv), 'الفاتورة ' + dupInv.no, true)
          : (dupInv.treasuryPending || []);
        if (dupInv.treasuryPending) save('retail.invoices', dd);
        (dupInv.payments || []).forEach(function (p) {
          if (p.method === 'رصيد عميل') ensureCreditDebit(dupInv.client, p.amount, dupInv.no);
        });
        return { ok: true, duplicate: true, invoice: dupInv, tx: dupInv,
          treasuryPending: dupPending, warning: dupInv.treasuryWarning || '' };
      }
    }
    var lines = o.lines || [], out = [], gross = 0;
    if (!lines.length) return { ok: false, msg: 'الفاتورة فاضية — ضيف صنف الأول' };
    var prepared = [];
    for (var i = 0; i < lines.length; i++) {
      var L = lines[i], it = find(L.sku || L.barcode || L.name);
      if (!it) return { ok: false, msg: 'الصنف مش موجود: ' + (L.sku || L.name || '') };
      var qty = num(L.qty);
      if (qty <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
      if (qty > num(it.stock)) return { ok: false, msg: 'المخزون من «' + itemLabel(it) + '» ' + it.stock + ' بس' };
      var price = L.price != null ? num(L.price) : priceFor(it, o.customerType);
      var disc = num(L.disc), unitNet = price - disc;
      if (!(price > 0)) return { ok: false, msg: 'سعر «' + itemLabel(it) + '» لازم يكون أكبر من صفر' };
      if (disc < 0) return { ok: false, msg: 'الخصم ماينفعش يكون بالسالب' };
      if (disc > price) return { ok: false, msg: 'خصم الوحدة أكبر من سعرها — الخصم هنا بالجنيه لكل وحدة، أقصاه ' + price + ' ج' };
      prepared.push({ L: L, it: it, qty: qty, price: price, disc: disc, unitNet: unitNet });
    }
    /* قفل الدفعات + تجميع السطور: نفس الصنف في سطرين ما يعدّيش
       لا الرصيد ولا الكمية غير المقفولة. سطور كلها بتشغيلة محددة
       بتتفحص تشغيلة تشغيلة، وأي خلط بيتحاسب على إجمالي الصنف. */
    var byItem = {};
    prepared.forEach(function (x) {
      var k = String(x.it.id);
      byItem[k] = byItem[k] || { it: x.it, total: 0, allBatch: true, batches: {} };
      byItem[k].total += x.qty;
      var b = String(x.L.batch || x.L.lot || '').trim();
      if (!b) byItem[k].allBatch = false;
      else byItem[k].batches[b] = (byItem[k].batches[b] || 0) + x.qty;
    });
    for (var bk in byItem) {
      var agg = byItem[bk];
      if (agg.total > num(agg.it.stock)) {
        return { ok: false, msg: 'المخزون من «' + itemLabel(agg.it) + '» ' + agg.it.stock + ' بس والمطلوب في الفاتورة ' + agg.total };
      }
      if (agg.allBatch) {
        for (var bn in agg.batches) {
          var gb = batchGuardCheck(agg.it, agg.batches[bn], { batch: bn, kind: 'sell' });
          if (!gb.ok) return gb;
        }
      } else {
        var ga = batchGuardCheck(agg.it, agg.total, { kind: 'sell' });
        if (!ga.ok) return ga;
      }
    }
    if (prepared.reduce(function (a, x) { return a + x.unitNet * x.qty; }, 0) <= 0) {
      return { ok: false, msg: 'إجمالي الفاتورة صفر بعد الخصم — قلّل الخصم' };
    }
    /* عقد الدفع (موجة 3): payments مبالغ مطبقة على الفاتورة — كل دفعة ≥ صفر
       ومجموعها ≤ الإجمالي، والفائض النقدي المستلم بييجي في tendered وبيتحفظ change.
       paid = مجموع payments، remaining = total - paid. التحقق قبل خصم المخزون:
       رفض الدفع = لا فاتورة ولا خصم ولا حركة خزنة. دفع فارغ = كامل،
       وصفر صريح في payments = paid صفر والمتبقي كله آجل، وonCredit بلا دفعات. */
    gross = prepared.reduce(function (a, x) { return a + x.unitNet * x.qty; }, 0);
    var vat = prepared.reduce(function (a, x) { return a + x.unitNet * x.qty * num(x.L.vatPct != null ? x.L.vatPct : o.vatPct) / 100; }, 0);
    var wht = prepared.reduce(function (a, x) { return a + x.unitNet * x.qty * num(x.L.whtPct != null ? x.L.whtPct : o.whtPct) / 100; }, 0);
    var total = r2(gross + vat); gross = r2(gross); vat = r2(vat); wht = r2(wht);
    /* «آجل» وسيلة بيع مش وسيلة دفع: method آجل وحده = آجل كامل (paid صفر)،
       قبل كده كان بيتحفظ مدفوعًا بالإجمالي كله وremaining صفر بلا خزنة —
       دين بيختفي من المستحقات. ودفعة بوسيلة آجل جوه payments مرفوضة لنفس السبب. */
    var clientName = String(o.client || '').trim();
    var onCredit = !!o.onCredit || o.method === 'آجل';
    var pay = (o.payments && o.payments.length)
      ? o.payments.map(function (p) { return { method: (p && p.method) || 'كاش', amount: r2(p && p.amount) }; })
      : (onCredit ? [] : [{ method: o.method || 'كاش', amount: total }]);
    for (var pi = 0; pi < pay.length; pi++) {
      if (pay[pi].amount < 0) return { ok: false, msg: 'دفعة «' + pay[pi].method + '» بالسالب — الدفعات ماينفعش تكون سالبة' };
      if (pay[pi].method === 'آجل' && pay[pi].amount > 0) return { ok: false, msg: 'الآجل مش دفعة — المتبقي الآجل هو الإجمالي ناقص المدفوع فعلًا، شيل دفعة «آجل» وسيب المتبقي يتحسب' };
    }
    var paidAmt = r2(pay.reduce(function (a, p) { return a + p.amount; }, 0));
    if (paidAmt > total + 0.005) {
      return { ok: false, msg: 'مجموع الدفعات ' + paidAmt + ' أكبر من إجمالي الفاتورة ' + total + ' — الفائض النقدي بيتحسب باقي (tendered) مش دفعة' };
    }
    var tendered = o.tendered != null ? r2(o.tendered) : null;
    if (tendered != null && tendered < 0) return { ok: false, msg: 'المستلم نقدًا ماينفعش يكون بالسالب' };
    if (tendered != null && tendered > total + 0.005 && paidAmt < total - 0.005) {
      return { ok: false, msg: 'المستلم ' + tendered + ' فوق الإجمالي ' + total + ' والدفعات المطبقة ' + paidAmt + ' بس — أرقام متناقضة، ما اتسجلتش فاتورة' };
    }
    var changeAmt = tendered != null ? r2(Math.max(0, tendered - total)) : 0;
    var remainingAmt = r2(Math.max(0, total - paidAmt));
    /* أي متبقي آجل (كامل أو جزئي) محتاج عميل مسمى يتحسب عليه — الحارس هنا
       في الـAPI نفسه مش في شاشة واحدة: قبل كده آجل بلا اسم كان بيعدّي من
       أي مسار غير الكاشير السريع/POS ويفضل دين بلا صاحب في المستحقات.
       الرفض قبل خصم المخزون: لا فاتورة ولا خصم ولا حركة خزنة. */
    if (remainingAmt > 0.004 && (!clientName || clientName === 'عميل نقدي')) {
      return { ok: false, msg: 'البيع الآجل (متبقي ' + remainingAmt + ' ج) محتاج اسم العميل عشان يتحسب عليه — اكتب الاسم أو ادفع كامل' };
    }
    var creditPay = r2(pay.filter(function (p) { return p.method === 'رصيد عميل'; })
      .reduce(function (a, p) { return a + p.amount; }, 0));
    if (creditPay > 0) {
      if (!clientName || clientName === 'عميل نقدي')
        return { ok: false, msg: 'الدفع من رصيد العميل محتاج اسم العميل صاحب الرصيد' };
      if (creditPay > clientCredit(clientName) + 0.005)
        return { ok: false, msg: 'رصيد «' + clientName + '» المتاح ' + r2(clientCredit(clientName)) + ' ج بس — المطلوب من الرصيد ' + creditPay + ' ج' };
    }
    var deducted = [];
    for (var j = 0; j < prepared.length; j++) {
      var P = prepared[j], L = P.L, it = P.it, qty = P.qty, price = P.price, disc = P.disc, unitNet = P.unitNet;
      var adj = adjustStock(it.id, -qty, 'بيع', o.jobId || '',
        { batch: L.batch || L.lot || '', kind: 'sell' });
      if (!adj.ok) {
        deducted.forEach(function (x) {
          adjustStock(x.it.id, x.qty, 'تراجع: بيع اترفض قبل ما يكمل', o.jobId || '');
        });
        return adj;
      }
      deducted.push(P);
      out.push({ lineId: uid('LN'), sku: it.sku, label: itemLabel(it), qty: qty, price: price, disc: disc, unitNet: unitNet,
        batch: String(L.batch || L.lot || ''),
        vatPct: num(L.vatPct != null ? L.vatPct : o.vatPct), whtPct: num(L.whtPct != null ? L.whtPct : o.whtPct),
        serial: L.serial || '', cost: num(it.cost) * qty });
    }
    var d = invDb();
    var me = meObj();
    var invNo = (window.QDocs && window.QDocs.next) ? window.QDocs.next('INV') : ('INV-' + String(d.items.length + 1).padStart(4, '0'));
    var rec = { id: uid('INV'), no: invNo, jobId: o.jobId || '',
      client: clientName, customerType: o.customerType || 'تجزئة', lines: out, gross: gross, vat: vat, wht: wht,
      total: total, payments: pay, paid: paidAmt, remaining: remainingAmt, change: changeAmt,
      tendered: tendered, idemKey: o.idemKey || '',
      /* closed = مسددة بالكامل، مش «عملية البيع خلصت»: فاتورة 64 مدفوع 20
         كانت بتتختم closed:true ومتبقيها 44 (بلاغ Instinct على المنشورة)،
         فأي قارئ للحقل يشوفها مقفولة وهي آجلة. بتتقفل بس لما المتبقي يصفر،
         والتحصيل/المرتجع بيحدّثوها مع كل ختم للمتبقي. */
      onCredit: remainingAmt > 0.004,
      due: remainingAmt,
      status: remainingAmt <= 0.004 ? 'مدفوعة' : (paidAmt > 0.004 ? 'مدفوعة جزئيًا' : 'غير مدفوعة'),
      at: nowIso(), by: me.name, byKey: me.key, shiftId: currentShiftId(),
      closed: remainingAmt <= 0.004 };
    d.items.push(rec); save('retail.invoices', d);
    if (remainingAmt > 0.004) ensureCustomerFile(clientName);
    if (creditPay > 0) ensureCreditDebit(clientName, creditPay, rec.no);
    /* الكاش والمحفظة يدخلوا الخزنة مرة واحدة بس، مربوطين برقم الفاتورة —
       ورفض حارس الخزنة بيبقى تحذير + treasuryPending محفوظة، مش صمت */
    var salePending = applyTreasury(rec, saleTreasuryMoves(rec), 'الفاتورة ' + rec.no);
    if (salePending.length) {
      save('retail.invoices', d);
      audit(rec.treasuryWarning, { module: 'retail' });
    }
    var td = txDb();
    td.items.push({ id: uid('TX'), kind: 'بيع', invoice: rec.no, jobId: rec.jobId, client: rec.client, customerType: rec.customerType,
      lines: out, total: total, at: rec.at, by: rec.by, shiftId: rec.shiftId });
    save(TKEY, td);
    audit('بيع ' + Math.round(total) + ' — ' + rec.no + ' (' + out.length + ' بند)', { module: 'retail' });
    return { ok: true, invoice: rec, tx: rec, treasuryPending: salePending, warning: rec.treasuryWarning };
  }
  /* المتبقي الفعلي على فاتورة كاشير: الأصغر بين remaining المحفوظة وبين
     الإجمالي ناقص الدفعات والتخصيصات (QDocs.allocate). المحفوظة لوحدها
     بتفضل عالية بعد تخصيص خارجي ما ختمهاش، والمشتقة لوحدها بتفضل عالية
     بعد مرتجع خفّض الدين — الأصغر هو الدين الحقيقي في الحالتين. */
  function effectiveRemaining(inv) {
    if (!inv) return 0;
    var paidSum = (inv.payments || []).reduce(function (a, p) { return a + num(p.amount); }, 0);
    var alloc = 0;
    try {
      if (window.QDocs && window.QDocs.allocations)
        alloc = window.QDocs.allocations(inv.no).reduce(function (a, x) { return a + num(x.amount); }, 0);
    } catch (e) {}
    var derived = r2(num(inv.total) - paidSum - alloc);
    var stamped = inv.remaining != null ? r2(num(inv.remaining)) : derived;
    return r2(Math.max(0, Math.min(stamped, derived)));
  }
  /* تحصيل لاحق على فاتورة كاشير آجلة/جزئية (موجة 3): المطبق = الأصغر بين
     المستلم والمتبقي الفعلي، والزيادة فكة معلنة ما بتدخلش الخزنة. القيد
     بيتلحق بـpayments الفاتورة وpaid/remaining بيتختموا، فإعادة الطباعة
     والمستحقات وكشف العميل بيقروا نفس الرقم؛ وكاش/محفظة يدخلوا الخزنة
     مرة واحدة بوسم فريد لكل تحصيل. إعادة نفس idemKey ترجع duplicate
     وبتعيد حركة خزنة معلّقة بس. التحصيل مش بيع: مفيش فاتورة ولا مخزون.
     قبل كده ما كانش فيه مسار تحصيل لفاتورة الكاشير أصلًا: QInvoices.pay
     بيرفض src=retail، وQDocs.allocate بيخصم الدين من غير خزنة ولا ختم. */
  function collect(o) {
    o = o || {};
    var d = invDb();
    var q = String(o.invoiceNo || o.invoiceId || '').trim();
    var inv = d.items.filter(function (x) { return x.no === q || x.id === q; })[0];
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة (' + q + ')' };
    var method = String(o.method || 'كاش').trim() || 'كاش';
    if (method === 'آجل') return { ok: false, msg: 'التحصيل لازم بوسيلة دفع فعلية (كاش/محفظة/كارت/تحويل/رصيد عميل) — الآجل هو الدين نفسه' };
    var handed = r2(o.amount);
    if (!(handed > 0)) return { ok: false, msg: 'اكتب مبلغ التحصيل أكبر من صفر' };
    if (o.idemKey) {
      var dup = (inv.payments || []).filter(function (p) { return p.idemKey === o.idemKey; })[0];
      if (dup) {
        var warn = '';
        if (dup.treasuryPending && dup.cashTag) {
          var pend = treasuryPost([{ method: dup.method, type: 'تحصيل آجل', amount: dup.amount,
            note: 'تحصيل فاتورة ' + inv.no, tag: dup.cashTag,
            account: dup.cashAccount || (dup.method === 'محفظة' || dup.method === 'فودافون كاش' ? 'محفظة'
              : (dup.method === 'تحويل' || dup.method === 'تحويل بنكي' || dup.method === 'كارت' || dup.method === 'بطاقة' ? 'بنك' : 'درج')) }]);
          dup.treasuryPending = pend.length > 0;
          warn = treasuryWarningText(pend, 'تحصيل فاتورة ' + inv.no);
          save('retail.invoices', d);
        }
        if (dup.method === 'رصيد عميل') ensureCreditDebit(inv.client, dup.amount, inv.no + '/' + dup.id);
        return { ok: true, duplicate: true, invoice: inv, applied: r2(dup.amount),
          cashbox: !!(dup.cashTag && !dup.treasuryPending), cashAccount: dup.cashAccount || '',
          cash: { ok: !dup.treasuryPending, duplicate: true, tag: dup.cashTag || '', account: dup.cashAccount || '' },
          change: r2(dup.change), paid: r2(inv.paid), remaining: effectiveRemaining(inv),
          treasuryPending: dup.treasuryPending ? [{ method: dup.method, amount: r2(dup.amount), tag: dup.cashTag }] : [],
          warning: warn };
      }
    }
    var due = effectiveRemaining(inv);
    if (due <= 0.004) return { ok: false, msg: 'فاتورة ' + inv.no + ' مدفوعة بالكامل — مفيش متبقي يتحصّل' };
    /* كاش خارج الدرج اختيار صريح بسبب، مش افتراضي صامت: الافتراضي
       كاش=درج مرة واحدة. الخارج بيتحسب في المحصّل والفاتورة وبيتوسم
       على القيد، والدرج/الوردية ما يتحركوش. */
    var cashOutside = !!o.cashOutside, outsideReason = String(o.outsideReason || '').trim();
    /* toCashbox:false الصريح (واجهة Origin payInvoice): لا درج ولا بنك ولا
       محفظة، بسبب مكتوب على القيد — والعلم cashbox بيطابق غياب الحركة. */
    var outsideTreasury = !!o.outsideTreasury;
    if (cashOutside && method !== 'كاش')
      return { ok: false, msg: '«خارج الدرج» للكاش بس — التحويل/الكارت بيروح البنك والمحفظة لحسابها' };
    if ((cashOutside || outsideTreasury) && !outsideReason)
      return { ok: false, msg: 'كاش خارج الدرج محتاج سبب مكتوب (مثال: مع المالك / اتسلّم بره المحل) — أو سيب الافتراضي يدخل الدرج' };
    var applied = r2(Math.min(handed, due));
    var change = r2(handed - applied);
    if (method === 'رصيد عميل') {
      if (!inv.client || inv.client === 'عميل نقدي')
        return { ok: false, msg: 'الفاتورة بلا عميل مسمى — رصيد العميل بيتصرف لصاحبه بس' };
      if (handed > due + 0.005)
        return { ok: false, msg: 'من رصيد العميل اكتب المبلغ المطلوب بالظبط أو أقل (المتبقي ' + due + ' ج) — مفيش باقي نقدي من الرصيد' };
      if (applied > clientCredit(inv.client) + 0.005)
        return { ok: false, msg: 'رصيد «' + inv.client + '» المتاح ' + r2(clientCredit(inv.client)) + ' ج بس' };
    }
    var entry = { id: uid('PAY'), kind: 'تحصيل', method: method, amount: applied,
      tendered: handed, change: change, at: nowIso(), by: meObj().name,
      idemKey: o.idemKey || '', cashTag: '', treasuryPending: false,
      cashOutside: (cashOutside || outsideTreasury) || undefined,
      outsideReason: (cashOutside || outsideTreasury) ? outsideReason : undefined };
    inv.payments = inv.payments || [];
    inv.payments.push(entry);
    /* تخصيص خارجي سابق (QDocs.allocate) خصم الدين من غير ما يختم paid —
       بنختم اللي لسه ما اتختمش منه مرة واحدة عشان paid+remaining يطابقوا
       الإجمالي بعد التحصيل، بدل paid ناقصة بقدر التخصيص. */
    var allocTotal = 0;
    try {
      if (window.QDocs && window.QDocs.allocations)
        allocTotal = window.QDocs.allocations(inv.no).reduce(function (a, x) { return a + num(x.amount); }, 0);
    } catch (e) {}
    var allocUnstamped = r2(Math.max(0, allocTotal - num(inv.allocStamped)));
    inv.allocStamped = r2(allocTotal);
    inv.paid = r2(num(inv.paid) + applied + allocUnstamped);
    inv.remaining = r2(due - applied);
    if (inv.onCredit == null) inv.onCredit = due > 0.004;
    stampDerived(inv);
    save('retail.invoices', d);
    if (method === 'رصيد عميل') ensureCreditDebit(inv.client, applied, inv.no + '/' + entry.id);
    var pending = [];
    /* كل وسيلة فعلية لها حساب خزنة واحد: كاش=درج، محفظة/فودافون=محفظة،
       تحويل/كارت=بنك. قبل كده التحويل كان يختم الفاتورة والمحصّل بلا أي
       أثر خزنة، فيبان ناجحًا والبنك ناقص. */
    var collectAcct = (cashOutside || outsideTreasury) ? '' : method === 'كاش' ? 'درج'
      : (method === 'محفظة' || method === 'فودافون كاش') ? 'محفظة'
      : (method === 'تحويل' || method === 'تحويل بنكي' || method === 'كارت' || method === 'بطاقة') ? 'بنك' : '';
    if (collectAcct) {
      entry.cashTag = 'retail-' + inv.no + '-collect-' + entry.id;
      entry.cashAccount = collectAcct;
      pending = treasuryPost([{ method: method, type: 'تحصيل آجل', amount: applied,
        note: 'تحصيل فاتورة ' + inv.no + (inv.client ? ' · ' + inv.client : ''), tag: entry.cashTag,
        account: collectAcct }]);
      entry.treasuryPending = pending.length > 0;
      save('retail.invoices', d);
      if (pending.length) audit(treasuryWarningText(pending, 'تحصيل فاتورة ' + inv.no), { module: 'retail' });
    }
    audit('تحصيل ' + applied + ' على فاتورة ' + inv.no + ' (' + method +
      ((cashOutside || outsideTreasury) ? ' · خارج الخزنة: ' + outsideReason : '') + ')' +
      (change > 0 ? ' · فكة ' + change : '') + ' · متبقي ' + inv.remaining, { module: 'retail' });
    return { ok: true, invoice: inv, payment: entry, applied: applied, change: change,
      paid: inv.paid, remaining: inv.remaining, treasuryPending: pending,
      /* علم الخزنة من الحركة الفعلية: true بس لو اترحّلت ومش معلّقة،
         فمفيش cashbox:false ودرج اتحرك ولا العكس */
      cashbox: !!(entry.cashTag && !pending.length),
      cashAccount: entry.cashAccount || '',
      cash: { ok: !pending.length, pending: pending, tag: entry.cashTag || '', account: entry.cashAccount || '' },
      warning: treasuryWarningText(pending, 'تحصيل فاتورة ' + inv.no) };
  }
  /* واجهة Origin: QRetail.payInvoice(key, amount, {method,toCashbox,idem}).
     محوّل رفيع فوق collect — نفس قيد الدفعة على الفاتورة (مصدر Collections
     المشتق في PayPro) ونفس حركة الخزنة الموسومة، بلا سجل دفعات ثانٍ
     (recordCollection عند Origin كان هيضاعف محصّل Wave5 المشتق أصلًا)
     وبلا قيد CRM (الدين بينقص من retailDue المشتق). idem بيتطبع
     idemKey فالإعادة duplicate بلا درج/تحصيل ثانٍ. */
  function payInvoice(key, amount, o) {
    o = o || {};
    var method = String(o.method || 'كاش').trim() || 'كاش';
    var noTreasury = o.toCashbox === false || !!o.cashOutside;
    var r = collect({ invoiceNo: key, amount: amount, method: method,
      idemKey: o.idemKey || o.idem || '',
      cashOutside: !!o.cashOutside && method === 'كاش',
      outsideTreasury: noTreasury && !(o.cashOutside && method === 'كاش'),
      outsideReason: String(o.outsideReason || '').trim() ||
        (noTreasury ? 'طلب صريح بعدم ترحيل التحصيل للخزنة (toCashbox: false)' : '') });
    if (r && r.ok) {
      r.collections = { derived: true, source: 'invoice-payments' };
      if (r.cashbox == null) r.cashbox = !!(r.payment && r.payment.cashTag && !(r.treasuryPending || []).length);
    }
    return r;
  }
  function txDb() { var d = load(TKEY, { items: [] }); d.items = d.items || []; return d; }
  function creditNotes() { var d = load('retail.cn', { items: [] }); d.items = d.items || []; return d.items; }
  function cnDb() { var d = load('retail.cn', { items: [] }); d.items = d.items || []; return d; }
  /* كميات مترجعة قبل كده لكل سطر — الفاتورة الأصلية ماتتلمسش */
  function returnedQty(invNo, lineId) {
    return creditNotes().filter(function (c) { return c.invoiceNo === invNo; })
      .reduce(function (a, c) { return a + (c.lines || []).filter(function (l) { return l.lineId === lineId; }).reduce(function (b, l) { return b + num(l.qty); }, 0); }, 0);
  }
  /* رصيد العميل: سجل حركات زي التأمين — مايتمسحش ولا يتعدل */
  function creditDb() { var d = load('retail.credits', { items: [] }); d.items = d.items || []; return d; }
  function clientCredit(client) { return creditDb().items.filter(function (x) { return x.client === client; }).reduce(function (a, x) { return a + num(x.delta); }, 0); }
  function creditMove(client, delta, kind, ref) {
    var d = creditDb();
    var bal = d.items.filter(function (x) { return x.client === client; }).reduce(function (a, x) { return a + num(x.delta); }, 0) + num(delta);
    d.items.push({ id: uid('CR'), client: client, delta: num(delta), balanceAfter: bal, kind: kind, ref: ref || '', at: nowIso(), by: meObj().name });
    save('retail.credits', d);
    return bal;
  }
  function creditLedger(client) { return creditDb().items.filter(function (x) { return !client || x.client === client; }); }
  function useCredit(client, amount, invoiceNo) {
    var amt = num(amount);
    if (amt <= 0) return { ok: false, msg: 'اكتب المبلغ' };
    if (amt > clientCredit(client) + 0.01) return { ok: false, msg: 'رصيد العميل ' + Math.round(clientCredit(client)) + ' بس' };
    return { ok: true, balance: creditMove(client, -amt, 'اتصرف في فاتورة', invoiceNo) };
  }
  function staleCredits(months) {
    var m = num(months || 6), cut = Date.now() - m * 30 * 86400000;
    var byClient = {};
    creditDb().items.forEach(function (x) { (byClient[x.client] = byClient[x.client] || []).push(x); });
    return Object.keys(byClient).map(function (c) {
      var rows = byClient[c], bal = rows.reduce(function (a, x) { return a + num(x.delta); }, 0);
      var last = rows.reduce(function (a, x) { return Math.max(a, new Date(x.at).getTime()); }, 0);
      return { client: c, balance: bal, lastAt: last ? new Date(last).toISOString() : '', stale: bal > 0 && last < cut };
    }).filter(function (x) { return x.balance > 0; });
  }
  /* أقل سعر بيع للصنف في الفترة الأخيرة (للمرتجع من غير فاتورة) */
  function lowestRecentPrice(sku, days) {
    var cut = Date.now() - num(days || 90) * 86400000, best = null;
    invoices().forEach(function (inv) {
      if (new Date(inv.at).getTime() < cut) return;
      (inv.lines || []).forEach(function (l) { if (l.sku === sku) { var v = num(l.unitNet); if (best == null || v < best) best = v; } });
    });
    return best;
  }
  function approvalProblem(o, me) {
    var approver = String(o.approver || '').trim();
    if (!approver) return 'الرد النقدي محتاج اعتماد مدير — اكتب اسم المعتمد';
    if (me && me.name && approver === me.name) return 'اللي سجّل المرتجع مايعتمدش الرد النقدي بنفسه — لازم معتمد تاني';
    var sh = currentShift();
    if (sh && sh.by && sh.by === approver) return 'الكاشير مايعتمدش مرتجع على ورديته هو (' + sh.by + ')';
    return '';
  }
  /* ===== استكمال مرتجع معلّق (موجة 3 — نوافذ انهيار) =====
     الترتيب الجديد لكل مرتجع (فاتورة غير استبدالي، بلا فاتورة، واستبدال):
     مستند الإشعار يتحفظ الأول بعلامات معلّقة صريحة لكل خطوة لاحقة
     (stockPending / creditPending / treasuryPending / txPending)، وبعدين
     الخطوات تتنفذ بحركات موسومة برقم الإشعار (سبب حركة مخزون، ref+kind
     في دفتر الرصيد، tag خزنة، creditNote في سجل الحركة). إعادة نفس
     المحاولة بنفس idemKey بتلاقي الإشعار وبتكمل المعلّق بس، وكل خطوة
     بتتخطى لو أثرها الموسوم موجود أصلًا — فلا مخزون ولا رصيد/خزنة ولا
     سجل حركة مرتين. دي خطوات متسلسلة بعلامات استكمال، مش ذرية
     localStorage: قتل تبويب بين كتابتين لسه ممكن يسيب علامة معلّقة،
     لكنه ما يسيبش أثر بلا مستند ولا مستند بيتدّعي اكتمال كاذب.
     إشعارات قديمة بلا علامات = منجزة (توافق خلفي): duplicate عليها ما
     بيحرّكش مخزون/رصيد/سجل، وtreasuryPending القديمة بس هي اللي بتتعاد
     لأنها علامة صريحة أصلًا. save بيبتلع أخطاء QStore، فكل خطوة بتتأكد
     بقراءة راجعة من المخزن قبل تصفير علامتها، وحالة الإكمال نفسها
     بتتأكد بعد حفظها؛ أي فشل يرجع ok:false صريح برقم الإشعار. */
  function returnStockReasons(cn, condition) {
    return ['مرتجع سليم ' + cn, 'مرتجع ' + condition + ' ' + cn,
      'مرتجع بدون فاتورة ' + cn, 'مرتجع بدون فاتورة ' + condition + ' ' + cn];
  }
  /* تحريك مخزون المرتجع مرة واحدة لكل إشعار: حركة المخزون شايلة رقم
     الإشعار في سببها، فإعادة الاستكمال بتلاقيها وبتتخطى التحريك بدل ما
     تكرره (حجر/هالك/متاح). بيرجع stockNote. */
  function applyReturnStock(cn, sku, qty, condition, invNo, noInvoice) {
    var note = condition === 'سليم' ? 'رجع للمتاح' : (condition === 'تالف' ? 'هالك' : 'حجر — مش للبيع');
    var it = find(sku);
    if (!it) return '';
    var reasons = returnStockReasons(cn, condition);
    var done = (it.moves || []).some(function (m) { return reasons.indexOf(m.reason) > -1; });
    if (done) return note;
    if (condition === 'سليم') {
      adjustStock(it.id, qty, noInvoice ? 'مرتجع بدون فاتورة ' + cn : 'مرتجع سليم ' + cn, invNo || '');
      return note;
    }
    var d2 = itemsDb(), i2 = d2.items.filter(function (x) { return x.id === it.id; })[0];
    if (!i2) return '';
    if (condition === 'تالف') i2.damaged = num(i2.damaged) + qty; else i2.held = num(i2.held) + qty;
    i2.moves = i2.moves || [];
    i2.moves.push({ delta: 0, reason: (noInvoice ? 'مرتجع بدون فاتورة ' : 'مرتجع ') + condition + ' ' + cn, ref: invNo || '', at: nowIso(), after: num(i2.stock) });
    saveItems(d2);
    return note;
  }
  /* تأكيد إن حركة المخزون الموسومة بالإشعار موجودة فعلًا في قراءة راجعة
     (حفظ retail.items الاحتياطي بيبتلع خطأ QStore، وغياب الصنف نفسه
     فشل صريح مش تخطي صامت) */
  function stockMoveRecorded(cn, sku, condition) {
    var it = find(sku);
    if (!it) return false;
    var reasons = returnStockReasons(cn, condition);
    return (it.moves || []).some(function (m) { return reasons.indexOf(m.reason) > -1; });
  }
  /* رصيد العميل مرة واحدة لكل إشعار: حركة الدفتر موسومة ref=رقم الإشعار
     وkind فيه الرقم، فالاستكمال بيلاقيها وما بيكررهاش، وبيتأكد بقراءة
     راجعة لأن save بيبتلع خطأ QStore. */
  function creditMoveOnce(rec) {
    var kind = 'نشأ من مرتجع ' + rec.creditNote;
    var existing = creditDb().items.filter(function (x) { return x.ref === rec.creditNote && x.kind === kind; })[0];
    if (existing) {
      if (rec.creditBalance == null) rec.creditBalance = existing.balanceAfter;
      return true;
    }
    /* الرصيد = اللي فضل بعد تخفيض دين الفاتورة (creditAmount)، مش قيمة
       المرتجع كلها — وإلا العميل يبقى مديون 100 ومعاه رصيد 40 على مرتجع
       آجل 40، والدين الظاهر في المستحقات ما ينقصش. إشعار قديم بلا
       creditAmount بيكمل بقيمة المرتجع زي ما كان. */
    rec.creditBalance = creditMove(rec.client,
      rec.creditAmount != null ? num(rec.creditAmount) : num(rec.refundTotal), kind, rec.creditNote);
    return creditDb().items.some(function (x) { return x.ref === rec.creditNote && x.kind === kind; });
  }
  /* سجل حركة المرتجع مرة واحدة لكل إشعار، بتأكيد قراءة راجعة */
  function txMoveOnce(rec) {
    var td = txDb();
    if (!td.items.some(function (x) { return x.kind === 'مرتجع' && x.creditNote === rec.creditNote; })) {
      td.items.push({ id: uid('TX'), kind: 'مرتجع', creditNote: rec.creditNote, invoice: rec.invoiceNo || '',
        jobId: rec.jobId || '', client: rec.client, lines: rec.lines, total: rec.refundTotal,
        settleAs: rec.settle, at: rec.at, by: rec.by, shiftId: rec.shiftId });
      save(TKEY, td);
    }
    return txDb().items.some(function (x) { return x.kind === 'مرتجع' && x.creditNote === rec.creditNote; });
  }
  /* علامات الخزنة المعلّقة الأولية: خطة الرد النقدي/المحفظة بتتسجل على
     الإشعار قبل أي محاولة درج، فانهيار قبل الخزنة يسيب علامة صريحة
     والاستكمال بيحاولها بنفس الـtag (الخزنة بتمنع ازدواج الـtag). */
  function plannedTreasuryPending(rec) {
    return cnTreasuryMoves(rec).map(function (m) {
      return { method: m.method, amount: r2(m.amount), tag: m.tag, msg: 'حركة الدرج لسه ما اتسجلتش (العملية وقفت قبلها أو لسه بتتنفذ)' };
    });
  }
  function treasuryTags(rec) {
    return (rec.treasuryPending || []).map(function (p) { return p.tag || ''; }).sort().join('|');
  }
  /* فشل بعد بيع البديل وقبل اكتمال إشعار الاستبدال: مش ذرية ومش صمت —
     خطأ صريح بيقول إن فاتورة البديل موجودة وإن نفس المحاولة بنفس
     idemKey بتكمل الإشعار (بيع البديل بمفتاح مشتق فبيرجع duplicate،
     والمخزون بيتحرك مرة واحدة بعلامة stockPending). بلا idemKey مفيش
     استكمال آمن تلقائي ولازم تسوية يدوية قبل أي محاولة جديدة. */
  function resumableReturnError(replacementInvoice, e, resumable) {
    var why = String((e && e.message) || e || 'خطأ غير معروف');
    return { ok: false, code: 'REPLACEMENT_INCOMPLETE', replacementInvoice: replacementInvoice || null,
      resumable: !!resumable,
      msg: 'فاتورة البديل ' + (replacementInvoice || '—') + ' اتسجلت لكن إشعار الاستبدال ما اكتملش (' + why + '). ' +
        (resumable
          ? 'أعد نفس المحاولة بنفس البيانات لإكمال الإشعار — البديل مش هيتباع تاني والمخزون مش هيتكرر. ما تعملش محاولة جديدة ببيانات مختلفة قبل ما دي تكتمل.'
          : 'المحاولة دي بلا مفتاح عدم ازدواج فمفيش استكمال آمن تلقائي — سوّي الإشعار يدويًا على فاتورة البديل دي قبل أي محاولة جديدة، وإلا البديل هيتباع مرتين.') };
  }
  /* فشل إكمال إشعار محفوظ أصلًا (أي تسوية): ok:false صريح برقم المستند.
     بنفس idemKey إعادة نفس المحاولة بتكمل المعلّق بس؛ بلا مفتاح مفيش
     ربط آمن بمحاولة جديدة فالتسوية يدوية صريحة قبل أي محاولة تانية. */
  function incompleteReturnError(rec, e) {
    var why = String((e && e.message) || e || 'خطأ غير معروف');
    if (rec.settle === 'استبدال') {
      var r = resumableReturnError(rec.replacementInvoice, e, !!rec.idemKey);
      r.creditNote = rec.creditNote;
      return r;
    }
    return { ok: false, code: 'RETURN_INCOMPLETE', creditNote: rec.creditNote, resumable: !!rec.idemKey,
      msg: 'إشعار المرتجع ' + rec.creditNote + ' اتسجل لكن خطوة لاحقة ما اكتملتش (' + why + '). ' +
        (rec.idemKey
          ? 'أعد نفس المحاولة بنفس البيانات لإكمال المعلّق بس — الإشعار والمخزون والرصيد/الخزنة وسجل الحركة مش هيتكرروا. ما تعملش محاولة جديدة ببيانات مختلفة قبل ما دي تكتمل.'
          : 'المحاولة دي بلا مفتاح عدم ازدواج فمفيش استكمال آمن تلقائي — سوّي الإشعار ' + rec.creditNote + ' يدويًا (راجع المخزون والرصيد/الخزنة وسجل الحركة على رقم الإشعار) قبل أي محاولة جديدة، وإلا الأثر هيتكرر.') };
  }
  /* استكمال الخطوات المعلّقة على إشعار محفوظ: مخزون ثم رصيد ثم خزنة ثم
     سجل حركة. رفض الخزنة مش exception — بيبقى treasuryPending + تحذير
     وok (العقد القائم) وإعادة المحاولة بتحاول الدرج بس. أي فشل تاني
     يسيب علامته معلّقة ويرجع خطأ استكمال صريح. العلامات المصفّرة في
     الذاكرة بتتحفظ وبتتأكد بقراءة راجعة؛ لو حفظ الحالة وقع (save
     بيبتلع) النتيجة خطأ استكمال، وإعادة المحاولة بتتخطى الآثار
     الموسومة الموجودة وتصفّر العلامات بس. */
  function completePendingReturn(cnd, rec) {
    var did = false;
    try {
      if (rec.stockPending) {
        var l = (rec.lines || [])[0] || {};
        var cond = rec.condition || l.condition || 'سليم';
        rec.stockNote = applyReturnStock(rec.creditNote, l.sku, num(l.qty), cond, rec.invoiceNo || '', !!rec.noInvoice);
        if (!stockMoveRecorded(rec.creditNote, l.sku, cond)) {
          throw new Error('حركة مخزون المرتجع ما اتأكدتش في المخزن');
        }
        rec.stockPending = false;
        did = true;
      }
      if (rec.creditPending) {
        if (!creditMoveOnce(rec)) throw new Error('حركة رصيد العميل ما اتأكدتش في المخزن');
        rec.creditPending = false;
        did = true;
      }
      if (rec.treasuryPending && rec.treasuryPending.length) {
        var cnMoves = cnTreasuryMoves(rec), cnMoveTags = {};
        cnMoves.forEach(function (m) { cnMoveTags[m.tag] = true; });
        var orphanTreasury = rec.treasuryPending.filter(function (p) { return !cnMoveTags[p.tag]; });
        if (orphanTreasury.length) {
          /* علامة خزنة قديمة/تالفة بلا خطة رد تولّد نفس الـtag: تصفيرها
             هنا كان هيخفي مبلغ معلّق بلا حركة درج — تفضل معلّقة معلنة
             لحد تسوية يدوية، مش اكتمال صامت كاذب */
          throw new Error('حركة خزنة معلّقة بلا خطة رد مطابقة على الإشعار (' +
            orphanTreasury.map(function (p) { return p.method + ' ' + p.amount; }).join('؛ ') +
            ') — محتاجة تسوية يدوية ومش هتتصفّر صامتًا');
        }
        applyTreasury(rec, cnMoves, 'الإشعار ' + rec.creditNote, true);
        did = true;
      }
      if (rec.txPending) {
        if (!txMoveOnce(rec)) throw new Error('سجل حركة المرتجع ما اتأكدش في المخزن');
        rec.txPending = false;
        did = true;
      }
    } catch (e) {
      save('retail.cn', cnd); /* أفضل جهد: حفظ ما اتصفّر؛ والآثار موسومة فالاستكمال آمن حتى لو الحفظ ده وقع */
      return incompleteReturnError(rec, e);
    }
    if (did) {
      save('retail.cn', cnd);
      var stored = cnDb().items.filter(function (c) { return c.id === rec.id; })[0];
      if (!stored || !!stored.stockPending !== !!rec.stockPending ||
          !!stored.creditPending !== !!rec.creditPending ||
          !!stored.txPending !== !!rec.txPending ||
          treasuryTags(stored) !== treasuryTags(rec)) {
        return incompleteReturnError(rec, new Error('حفظ حالة إكمال الإشعار ما اتأكدش في المخزن'));
      }
    }
    return { ok: true, completed: did, treasuryPending: rec.treasuryPending || [] };
  }
  /* ===== إشعارات معلّقة مهجورة (موجة 3): قتل تبويب/بيانات مختلفة/مفتاح
     جديد كان بيخلي الإشعار معلّقًا بلا طريق غير إعادة نفس المحاولة.
     pendingReturns بتعدّ أي علامة صريحة بس (إشعار قديم بلا علامات =
     منجز ومبيظهرش، وtreasuryPending القديمة علامة صريحة فبتظهر)،
     وملخصها آمن: مفيهوش idemKey. resumePendingReturn برقم الإشعار
     بيستخدم idemKey المحفوظ على الإشعار نفسه وبيعدّي على عقد duplicate
     القائم (ret/retNoInvoice بالمفتاح بس) فبيكمل المعلّق فقط بلا إشعار
     جديد وبلا تكرار منجز؛ إشعار قديم/بلا مفتاح (أو مفتاحه مش أول
     مطابق لنفسه) بيكمل مباشرة بنفس completePendingReturn اللي duplicate
     بيستخدمها. مفيش استكمال تلقائي هنا — الدالة دي بتتنادى بفعل مستخدم
     واعٍ من الواجهة بس. نقطة ربط الشل المقترحة للمنسق: عند فتح التطبيق/
     التنقل الشل يقرأ QRetail.pendingReturns().length لشارة/تنبيه ويوجّه
     لشاشة نوع التجزئة (gtype) حيث زر الاستكمال، من غير ما ينادي
     resumePendingReturn تلقائيًا أبدًا (حركة مخزون/خزنة). */
  function pendingReturnSteps(rec) {
    var steps = [];
    if (!rec) return steps;
    if (rec.stockPending) steps.push('مخزون');
    if (rec.creditPending) steps.push('رصيد عميل');
    if (rec.treasuryPending && rec.treasuryPending.length) steps.push('خزنة');
    if (rec.txPending) steps.push('سجل حركة');
    return steps;
  }
  function pendingReturnSummary(rec) {
    var steps = pendingReturnSteps(rec);
    var treasuryAmount = r2((rec.treasuryPending || []).reduce(function (a, p) { return a + num(p && p.amount); }, 0));
    var kind = rec.noInvoice ? 'مرتجع بدون فاتورة' : (rec.settle === 'استبدال' ? 'استبدال' : 'مرتجع من فاتورة');
    return { creditNote: rec.creditNote || '', id: rec.id || '', kind: kind, settle: rec.settle || '',
      invoiceNo: rec.invoiceNo || '', at: rec.at || '', refundTotal: r2(rec.refundTotal),
      pendingSteps: steps, treasuryPendingAmount: treasuryAmount,
      pending: { stock: !!rec.stockPending, credit: !!rec.creditPending,
        treasury: !!(rec.treasuryPending && rec.treasuryPending.length), tx: !!rec.txPending },
      summary: 'إشعار ' + (rec.creditNote || '—') + ' (' + kind + (rec.settle ? ' · ' + rec.settle : '') +
        ') — خطوات ناقصة: ' + steps.join('، ') +
        (treasuryAmount > 0 ? ' — خزنة معلّقة ' + treasuryAmount + ' ج' : '') };
  }
  function pendingReturns() {
    return cnDb().items.filter(function (c) { return pendingReturnSteps(c).length > 0; })
      .map(pendingReturnSummary);
  }
  function resumePendingReturn(creditNoteNo) {
    var no = String(creditNoteNo || '').trim();
    if (!no) return { ok: false, msg: 'اكتب رقم الإشعار المعلّق — ما اتعملش أي أثر' };
    var cnd = cnDb();
    var rec = cnd.items.filter(function (c) { return c.creditNote === no || c.id === no; })[0];
    if (!rec) return { ok: false, creditNoteNo: no, msg: 'مفيش إشعار مرتجع برقم ' + no + ' — ما اتعملش أي أثر' };
    var before = pendingReturnSteps(rec);
    if (!before.length) {
      return { ok: true, duplicate: true, completedPending: false, stillPending: false,
        creditNote: rec, cn: rec, creditNoteNo: rec.creditNote,
        treasuryPending: rec.treasuryPending || [], warning: '', pendingSteps: [],
        msg: 'الإشعار ' + rec.creditNote + ' مفيهوش خطوات معلّقة — ما اتعملش أي أثر جديد.' };
    }
    var result;
    var keyMapsToSelf = !!rec.idemKey &&
      cnd.items.filter(function (c) { return c.idemKey === rec.idemKey; })[0] === rec;
    if (keyMapsToSelf) {
      /* نفس عقد duplicate: المفتاح المحفوظ على الإشعار نفسه، بلا بيانات
         محاولة جديدة — فالمهجور بعد قتل تبويب/تغيير بيانات بيكمل برضه */
      result = rec.noInvoice ? retNoInvoice({ idemKey: rec.idemKey }) : ret({ idemKey: rec.idemKey });
    } else {
      var completed = completePendingReturn(cnd, rec);
      if (completed.ok) applyReturnToInvoice(rec);
      result = completed.ok
        ? { ok: true, duplicate: true, creditNote: rec, cn: rec,
            completedPending: !!completed.completed,
            treasuryPending: rec.treasuryPending || [], warning: rec.treasuryWarning || '' }
        : completed;
    }
    var stored = cnDb().items.filter(function (c) { return c.creditNote === rec.creditNote; })[0];
    var after = stored ? pendingReturnSteps(stored) : before;
    result.creditNoteNo = rec.creditNote;
    result.stillPending = after.length > 0;
    result.pendingSteps = after;
    if (!result.ok) {
      if (!result.msg) result.msg = 'استكمال الإشعار ' + rec.creditNote + ' ما اكتملش — لسه معلّق: ' + after.join('، ');
      return result;
    }
    result.resumed = !!result.completedPending;
    result.msg = result.stillPending
      ? 'اتحاول استكمال الإشعار ' + rec.creditNote + ' لكن لسه معلّق: ' + after.join('، ') +
        (result.warning ? ' — ' + result.warning : '')
      : 'اكتملت الخطوات المعلّقة للإشعار ' + rec.creditNote + ' (' + before.join('، ') +
        ') من غير إشعار جديد ومن غير تكرار أي خطوة منجزة.';
    if (result.completedPending) {
      audit('استكمال مرتجع معلّق ' + rec.creditNote + ' (' + before.join('، ') + ')' +
        (result.stillPending ? ' — لسه معلّق: ' + after.join('، ') : ''), { module: 'retail' });
    }
    return result;
  }
  /* حفظ الإشعار الأولي بعلاماته المعلّقة + تأكيد قراءة راجعة قبل أي أثر
     لاحق. بيرجع null لو اتأكد، أو نتيجة خطأ صريحة: استبدال = خطأ
     استكمال (البديل اتباع)، وغيره = ما اتسجلش مستند ولا أثر فإعادة نفس
     المحاولة آمنة حتى بلا مفتاح (اتأكدنا إن الإشعار مش في المخزن). */
  function saveNewCreditNote(d, rec) {
    d.items.push(rec);
    save('retail.cn', d);
    var stored = cnDb().items.filter(function (c) { return c.id === rec.id; })[0];
    if (stored && stored.stockPending === rec.stockPending &&
        !!stored.creditPending === !!rec.creditPending &&
        !!stored.txPending === !!rec.txPending &&
        treasuryTags(stored) === treasuryTags(rec)) return null;
    if (rec.settle === 'استبدال') {
      return resumableReturnError(rec.replacementInvoice,
        new Error('حفظ إشعار الاستبدال ما اتأكدش في المخزن'), !!rec.idemKey);
    }
    return { ok: false, code: 'RETURN_NOT_SAVED', creditNote: rec.creditNote, resumable: true,
      msg: 'إشعار المرتجع ' + rec.creditNote + ' ما اتحفظش في المخزن، ولسه مفيش أي أثر (لا مخزون ولا رصيد/خزنة ولا سجل حركة). أعد نفس المحاولة بنفس البيانات.' };
  }
  /* تطبيق أثر المرتجع على فاتورته الأصلية مرة واحدة لكل إشعار: remaining
     بينقص بقدر تخفيض الدين، وpaid بينقص بقدر اللي خرج فعلًا بوسيلته
     (رد نقدي/بنفس الوسيلة — الرصيد ما بيخرجش نقد فpaid ثابت). قبل كده
     خطة «تخفيض متبقي آجل» كانت بتتكتب على الإشعار بس والفاتورة تفضل
     بمتبقيها كامل، فالدين في المستحقات/CRM ما ينقصش بعد مرتجع الآجل.
     الوسم returnAdjustments برقم الإشعار بيتحفظ مع التعديل في نفس الكتابة،
     فإعادة المحاولة/الاستكمال ما بينقصوش مرتين. الاستبدال مستثنى: دين
     الأصلية بيضل قائم مقابل البديل المدفوع «استبدال». */
  function applyReturnToInvoice(rec) {
    if (!rec || rec.noInvoice || rec.settle === 'استبدال' || !rec.invoiceNo) return;
    var debtCut = rec.debtCut != null ? num(rec.debtCut)
      : (rec.plan || []).filter(function (p) { return p.method === 'تخفيض متبقي آجل'; })
          .reduce(function (a, p) { return a + num(p.amount); }, 0);
    var paidOut = rec.settle === 'رصيد للعميل' ? 0
      : (rec.plan || []).filter(function (p) { return p.method !== 'تخفيض متبقي آجل'; })
          .reduce(function (a, p) { return a + num(p.amount); }, 0);
    if (debtCut <= 0.004 && paidOut <= 0.004) return;
    var d = invDb();
    var inv = d.items.filter(function (x) { return x.no === rec.invoiceNo || x.id === rec.invoiceId; })[0];
    if (!inv) return;
    inv.returnAdjustments = inv.returnAdjustments || [];
    if (inv.returnAdjustments.some(function (a) { return a.cn === rec.creditNote; })) return;
    inv.returnAdjustments.push({ cn: rec.creditNote, debtCut: r2(debtCut), paidOut: r2(paidOut), at: nowIso() });
    inv.remaining = r2(Math.max(0, effectiveRemaining(inv) - debtCut));
    /* قيد تخفيض في دفعات الفاتورة نفسها: قراءات الدين المشتقة من الدفعات
       (QDocs.invoiceDue ومنها مستحقات قفل اليوم وكشف العميل) ما بتقراش
       remaining المحفوظة، فمن غير القيد ده الدين يفضل ظاهر كامل هناك رغم
       ختم الفاتورة. القيد موسوم بنوعه وبرقم الإشعار، ومش نقد: لا خزنة ولا
       تحصيل كاش، وبيتستثنى من نسبة «بنفس وسيلة الدفع» في مرتجع لاحق. */
    if (debtCut > 0.004) {
      inv.payments = inv.payments || [];
      inv.payments.push({ id: uid('PAY'), kind: 'مرتجع', method: 'تخفيض متبقي آجل',
        amount: r2(debtCut), cn: rec.creditNote, at: nowIso(), by: meObj().name });
    }
    if (paidOut > 0.004) inv.paid = r2(Math.max(0, num(inv.paid) - paidOut));
    stampDerived(inv);
    save('retail.invoices', d);
  }
  /* مرتجع من سطر فاتورة: السعر من الأصل، ضريبة وخصم منبع بيتعكسوا بنسبتهم، والحالة بتحدد المخزون */
  function ret(o) {
    o = o || {};
    var me = meObj();
    /* إعادة إرسال بنفس مفتاح عدم الازدواج ترجع نفس الإشعار وبتكمل أي
       خطوة معلّقة بس (مخزون/رصيد/خزنة/سجل حركة) — لا إشعار ولا أثر مرتين،
       وإشعار قديم بلا علامات بيترجع زي ما هو من غير ما يحرّك حاجة */
    if (o.idemKey) {
      var cnd = cnDb(), dupCn = cnd.items.filter(function (c) { return c.idemKey === o.idemKey; })[0];
      if (dupCn) {
        var completed = completePendingReturn(cnd, dupCn);
        if (!completed.ok) return completed;
        applyReturnToInvoice(dupCn); /* موسوم برقم الإشعار: مرة واحدة بس */
        return { ok: true, duplicate: true, creditNote: dupCn, cn: dupCn,
          completedPending: !!completed.completed,
          treasuryPending: dupCn.treasuryPending || [], warning: dupCn.treasuryWarning || '' };
      }
    }
    var inv = invByNo(o.invoiceNo || o.invoiceId);
    if (!inv) return { ok: false, msg: 'المرتجع لازم يكون من فاتورة أصلية — اكتب رقم الفاتورة (' + (o.invoiceNo || '') + ')' };
    var wantSku = o.lineSku || o.sku || o.barcode || '';
    if (wantSku) { var hitIt = find(wantSku); if (hitIt) wantSku = hitIt.sku; }
    var line = (inv.lines || []).filter(function (l) { return (o.lineId && l.lineId === o.lineId) || (wantSku && l.sku === wantSku); })[0];
    if (!line) return { ok: false, msg: 'اختار سطر الفاتورة اللي هيرجع' };
    var qty = num(o.qty);
    if (qty <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var prev = returnedQty(inv.no, line.lineId);
    if (qty > num(line.qty) - prev) return { ok: false, msg: 'المباع في السطر ' + line.qty + ' · المترجع قبل كده ' + prev + ' — مفيش ' + qty + ' ترجع' };
    var serial = String(o.serial || '').trim();
    if (line.serial && serial !== String(line.serial).trim()) return { ok: false, msg: 'السيريال لازم يطابق اللي خرج (' + line.serial + ')' };
    var condition = o.condition || 'سليم';
    /* الأغذية: حتى لو الصنف شكله سليم، مايرجعش للرف لأسباب سلامة — يروح حجر */
    if (o.foodNoShelf && condition === 'سليم') condition = 'مفتوح';
    var settle = o.settle || 'رصيد للعميل';
    var days = num(o.windowDays || 14);
    var ageDays = Math.floor((Date.now() - new Date(inv.at).getTime()) / 86400000);
    var pastWindow = ageDays > days;
    var defective = condition === 'معيب' || o.defective === true;
    var unitNet = num(line.unitNet != null ? line.unitNet : (num(line.price) - num(line.disc)));
    var base = unitNet * qty, vat = base * num(line.vatPct) / 100, wht = base * num(line.whtPct) / 100;
    var refundable = base + vat;
    var plan = [];
    /* تخفيض دين الفاتورة ورصيد العميل بيتحددوا هنا وبيتختموا على الإشعار:
       debtCut بينقص remaining الفاتورة فعليًا (applyReturnToInvoice)،
       وcreditAmount هو اللي يبقى رصيد بعد ما الدين ياخد حصته. */
    var debtCut = 0, creditAmount = 0;
    var effRem = effectiveRemaining(inv);
    /* اللي خرج كاش قبل كده على نفس الفاتورة بيقلل المتاح — الرد النقدي عمره ما يعدّي اللي دخل كاش */
    var prevCashOut = creditNotes().filter(function (c) { return c.invoiceNo === inv.no; })
      .reduce(function (a, c) { return a + (c.plan || []).filter(function (p) { return p.method === 'كاش'; })
        .reduce(function (b, p) { return b + num(p.amount); }, 0); }, 0);
    if (settle === 'رد نقدي') {
      var prob = approvalProblem(o, me);
      if (prob) return { ok: false, msg: prob };
      var cashPaid = (inv.payments || []).filter(function (p) { return p.method === 'كاش'; }).reduce(function (a, p) { return a + num(p.amount); }, 0);
      var cashAvail = r2(cashPaid - prevCashOut);
      if (refundable > cashAvail + 0.01) {
        var methods = (inv.payments || []).map(function (p) { return p.method + ' ' + Math.round(num(p.amount)); }).join(' · ') || 'آجل بلا دفع';
        return { ok: false, msg: 'الدفع الأصلي: ' + methods + ' — المتاح للرد النقدي ' + Math.round(Math.max(0, cashAvail)) + ' بس (اللي دخل كاش ناقص مرتجعات نقدية سابقة)، والباقي رصيد للعميل أو تخفيض متبقي.' };
      }
      plan = [{ method: 'كاش', amount: r2(refundable) }];
    } else if (settle === 'بنفس وسيلة الدفع') {
      /* حصة المدفوع بس ترجع بوسيلتها، وحصة المتبقي الآجل تخفيض متبقي مش فلوس خارجة.
         قيود تخفيض مرتجع سابق مش مدفوع فعلي فبتتستثنى من النسبة، وقيود
         التحصيل اللاحق مدفوع فعلي فبتدخل. */
      var paidSum = (inv.payments || []).filter(function (p) { return p.method !== 'تخفيض متبقي آجل'; })
        .reduce(function (a, p) { return a + num(p.amount); }, 0);
      var ratio = num(inv.total) > 0 ? Math.min(1, paidSum / num(inv.total)) : 0;
      plan = paidSum > 0 ? (inv.payments || []).map(function (p) {
        return { method: p.method, amount: r2(refundable * ratio * num(p.amount) / paidSum) };
      }) : [];
      debtCut = r2(refundable * (1 - ratio)); /* التطبيق على الفاتورة بيقف عند المتبقي الفعلي */
      if (debtCut > 0.005) plan.push({ method: 'تخفيض متبقي آجل', amount: debtCut });
    } else if (settle === 'استبدال') {
      if (!defective) return { ok: false, msg: 'الاستبدال للصنف المعيب — الصنف السليم يرجع رصيد أو رد باعتماد' };
      plan = [];
    } else {
      /* رصيد للعميل: الدين القائم على نفس الفاتورة يتخفّض الأول بقدر
         المرتجع، واللي يزيد عن الدين بس هو اللي يبقى رصيد. مرتجع آجل 40
         على دين 100 = دين 60 ورصيد صفر؛ ومرتجع 100 على جزئي مدفوع 40
         = دين صفر ورصيد 40 (المدفوع فعلًا). */
      settle = 'رصيد للعميل';
      debtCut = r2(Math.min(refundable, effRem));
      creditAmount = r2(refundable - debtCut);
      plan = debtCut > 0.005 ? [{ method: 'تخفيض متبقي آجل', amount: debtCut }] : [];
    }
    /* رصيد للعميل لازم يتحط على عميل باسمه: مرتجع 64 على «عميل نقدي»
       كان بيخلق رصيد شبح +64 في دفتر مالوش ملف ولا صرف. تخفيض الدين
       وحده (creditAmount صفر) مسموح بلا اسم لأنه بينقص دين الفاتورة بس. */
    if (settle === 'رصيد للعميل' && creditAmount > 0.005) {
      var creditClient = String(inv.client || o.client || '').trim();
      if (!creditClient || creditClient === 'عميل نقدي') {
        return { ok: false, msg: 'الرصيد للعميل محتاج اسم عميل على الفاتورة ' + inv.no +
          ' (هي على «' + (creditClient || 'من غير عميل') + '») — اكتب اسم العميل، أو اختار «رد نقدي» باعتماد أو «بنفس وسيلة الدفع». ما اتسجلش مرتجع ولا رصيد.' };
      }
      ensureCustomerFile(creditClient);
    }
    /* الاستبدال كسطر فاتورة: فاتورة بديلة بسطر واحد بنفس القيمة، مدفوعة «استبدال» — الفاتورة الأصلية ماتتلمسش */
    var replacementInvoice = null;
    if (settle === 'استبدال') {
      var rp = o.replacement || {};
      var repIt = rp.sku ? find(rp.sku) : null;
      if (!repIt) return { ok: false, msg: 'الاستبدال محتاج صنف بديل' };
      var repQty = num(rp.qty) || qty;
      if (num(repIt.stock) < repQty) return { ok: false, msg: 'رصيد البديل «' + itemLabel(repIt) + '» ' + repIt.stock + ' بس' };
      /* مفتاح مشتق من مفتاح محاولة المرتجع: لو حصل فشل/قفل بعد بيع البديل
         وقبل حفظ الإشعار، إعادة نفس المحاولة بتلاقي بيع البديل duplicate
         فلا فاتورة بديلة تانية ولا خصم مخزون تاني، وبتكمل الإشعار بس */
      var sres = sell({ client: inv.client, customerType: inv.customerType, jobId: inv.jobId, method: 'استبدال',
        idemKey: o.idemKey ? o.idemKey + ':rep' : '',
        lines: [{ sku: repIt.sku, qty: repQty, price: unitNet * qty / repQty }] });
      if (!sres.ok) return sres;
      replacementInvoice = sres.invoice.no;
    }
    var d = cnDb();
    var cn;
    try {
      cn = (window.QDocs && window.QDocs.next) ? window.QDocs.next('CN') : ('CN-' + String(d.items.length + 1).padStart(4, '0'));
    } catch (e) {
      /* ترقيم وقع قبل حفظ الإشعار وقبل أي أثر مرتجع: في الاستبدال البديل
         اتباع خلاص فده خطأ استكمال صريح، وغيره رفض نظيف بلا مستند ولا
         أثر — مش exception مبهم يوحي إن مفيش حاجة حصلت أو العكس */
      if (settle === 'استبدال') return resumableReturnError(replacementInvoice, e, !!o.idemKey);
      return { ok: false, code: 'RETURN_NOT_SAVED', resumable: true,
        msg: 'ترقيم إشعار المرتجع وقع (' + String((e && e.message) || e) + ') — ما اتسجلش إشعار ولا مخزون ولا رصيد/خزنة. أعد نفس المحاولة بنفس البيانات.' };
    }
    /* كل التسويات بنفس الترتيب: الإشعار يتحفظ الأول بعلامة معلّقة لكل
       خطوة لاحقة، وبعدين completePendingReturn ينفذ مخزون (سليم متاح،
       مفتوح/تالف حجر/هالك) ثم رصيد/خزنة ثم سجل حركة، بحركات موسومة
       برقم الإشعار وتأكيد قراءة راجعة لكل خطوة. أي انهيار/فشل بين
       الخطوات يسيب علامة صريحة وإعادة نفس المحاولة بتكمل المعلّق بس. */
    var rec = { id: uid('CN'), creditNote: cn, invoiceNo: inv.no, invoiceId: inv.id, jobId: inv.jobId || '', client: inv.client || o.client || '',
      lines: [{ lineId: line.lineId, sku: line.sku, label: line.label, qty: qty, unitNet: unitNet, base: base, vat: vat, wht: wht, condition: condition, serial: serial }],
      base: base, vat: vat, wht: wht, refundTotal: refundable, settle: settle, plan: plan, condition: condition,
      debtCut: debtCut, creditAmount: creditAmount,
      idemKey: o.idemKey || '',
      cashOut: r2(plan.filter(function (p) { return p.method === 'كاش'; }).reduce(function (a, p) { return a + num(p.amount); }, 0)),
      reason: o.reason || '', approver: String(o.approver || '').trim(),
      approved: settle === 'رد نقدي' ? true : !!String(o.approver || '').trim(), pastWindow: pastWindow, ageDays: ageDays,
      defective: defective, stockNote: '', stockPending: true,
      creditPending: settle === 'رصيد للعميل' && creditAmount > 0.005, txPending: true,
      treasuryPending: [], treasuryWarning: '',
      replacementInvoice: replacementInvoice,
      replacement: replacementInvoice ? { sku: (o.replacement || {}).sku, qty: num((o.replacement || {}).qty) || qty } : null,
      at: nowIso(), by: me.name, byKey: me.key, shiftId: currentShiftId() };
    rec.treasuryPending = plannedTreasuryPending(rec);
    rec.treasuryWarning = treasuryWarningText(rec.treasuryPending, 'الإشعار ' + cn);
    var saveErr = saveNewCreditNote(d, rec);
    if (saveErr) return saveErr;
    var done = completePendingReturn(d, rec);
    if (!done.ok) return done;
    applyReturnToInvoice(rec); /* الدين/المدفوع على الفاتورة نفسها، مرة واحدة بالوسم */
    if (rec.treasuryPending && rec.treasuryPending.length) audit(rec.treasuryWarning, { module: 'retail' });
    audit('مرتجع ' + Math.round(refundable) + ' (' + settle + ' · ' + condition + ') — ' + cn + ' على ' + inv.no, { module: 'retail' });
    return { ok: true, creditNote: rec, cn: rec, treasuryPending: rec.treasuryPending || [], warning: rec.treasuryWarning || '' };
  }
  /* مرتجع من غير فاتورة: رصيد بس، بأقل سعر بيع للصنف في الفترة الأخيرة، واعتماد مدير.
     عقد idemKey زي مرتجع الفاتورة: إعادة نفس المحاولة (قفل المودال وفتحه
     وإدخال نفس البيانات، الواجهة بتحتفظ بمفتاح المحاولة) بترجع duplicate
     بنفس الإشعار وبتكمل أي خطوة معلّقة بس — لا إشعار ولا رصيد ولا مخزون
     ولا سجل حركة مرتين. الترتيب: الإشعار بعلاماته المعلّقة الأول، وبعدين
     مخزون ثم رصيد ثم سجل حركة بحركات موسومة برقم الإشعار (قبل كده كان
     مخزون→إشعار→رصيد، فانهيار بين الخطوات كان ممكن يكرر المخزون أو
     يرجع duplicate بلا رصيد). التسوية رصيد بس فمفيش حركة درج في المسار
     العادي؛ treasuryPending قديمة على إشعار مخزن لسه بتتعاد كعلامة صريحة.
     محاولة مختلفة (مفتاح جديد) مرتجع جديد مشروع بنفس الشروط والاعتماد. */
  function retNoInvoice(o) {
    o = o || {};
    var me = meObj();
    if (o.idemKey) {
      var cnd = cnDb(), dupCn = cnd.items.filter(function (c) { return c.idemKey === o.idemKey; })[0];
      if (dupCn) {
        var completed = completePendingReturn(cnd, dupCn);
        if (!completed.ok) return completed;
        return { ok: true, duplicate: true, creditNote: dupCn, cn: dupCn,
          completedPending: !!completed.completed,
          treasuryPending: dupCn.treasuryPending || [], warning: dupCn.treasuryWarning || '' };
      }
    }
    var it = find(o.sku || o.barcode || o.name);
    if (!it) return { ok: false, msg: 'الصنف مش موجود' };
    var qty = num(o.qty);
    if (qty <= 0) return { ok: false, msg: 'الكمية لازم تكون أكبر من صفر' };
    var approver = String(o.approver || '').trim();
    if (!approver) return { ok: false, msg: 'المرتجع من غير فاتورة محتاج اعتماد مدير' };
    if (me && me.name && approver === me.name) return { ok: false, msg: 'اللي سجّل المرتجع مايعتمدش بنفسه' };
    var price = lowestRecentPrice(it.sku, o.days || 90);
    if (price == null) return { ok: false, msg: 'مفيش بيع مسجل للصنف ده في الفترة الأخيرة — مفيش سعر مرجعي' };
    var client = String(o.client || '').trim();
    if (!client || client === 'عميل نقدي') return { ok: false, msg: 'اكتب اسم العميل عشان الرصيد يتسجل باسمه — «عميل نقدي» مالوش ملف رصيد' };
    ensureCustomerFile(client);
    var condition = o.condition || 'سليم';
    var total = price * qty;
    var d = cnDb();
    var cn;
    try {
      cn = (window.QDocs && window.QDocs.next) ? window.QDocs.next('CN') : ('CN-' + String(d.items.length + 1).padStart(4, '0'));
    } catch (e) {
      return { ok: false, code: 'RETURN_NOT_SAVED', resumable: true,
        msg: 'ترقيم إشعار المرتجع وقع (' + String((e && e.message) || e) + ') — ما اتسجلش إشعار ولا مخزون ولا رصيد. أعد نفس المحاولة بنفس البيانات.' };
    }
    var rec = { id: uid('CN'), creditNote: cn, invoiceNo: '', noInvoice: true, client: client,
      lines: [{ sku: it.sku, label: itemLabel(it), qty: qty, unitNet: price, base: total, vat: 0, wht: 0, condition: condition }],
      base: total, vat: 0, wht: 0, refundTotal: total, settle: 'رصيد للعميل', plan: [], condition: condition, reason: o.reason || '',
      idemKey: o.idemKey || '', stockNote: '', stockPending: true, creditPending: true, txPending: true,
      treasuryPending: [], treasuryWarning: '',
      approver: approver, approved: true, pastWindow: false, at: nowIso(), by: me.name, byKey: me.key, shiftId: currentShiftId() };
    var saveErr = saveNewCreditNote(d, rec);
    if (saveErr) return saveErr;
    var done = completePendingReturn(d, rec);
    if (!done.ok) return done;
    audit('مرتجع بدون فاتورة ' + Math.round(total) + ' — ' + cn + ' (اعتماد ' + approver + ')', { module: 'retail' });
    return { ok: true, creditNote: rec, cn: rec, treasuryPending: rec.treasuryPending || [], warning: rec.treasuryWarning || '' };
  }
  /* تقرير الاستثناءات: النمط بيبان هنا مش في العملية الواحدة */
  function exceptions() {
    var cn = creditNotes();
    var byCashier = {};
    cn.forEach(function (c) { var k = c.by || 'غير مسجل'; byCashier[k] = byCashier[k] || { name: k, count: 0, total: 0 }; byCashier[k].count++; byCashier[k].total += num(c.refundTotal); });
    return {
      noInvoice: cn.filter(function (c) { return c.noInvoice; }),
      pastWindow: cn.filter(function (c) { return c.pastWindow; }),
      cash: cn.filter(function (c) { return c.settle === 'رد نقدي'; }),
      damaged: cn.filter(function (c) { return c.condition !== 'سليم'; }),
      byCashier: Object.keys(byCashier).map(function (k) { return byCashier[k]; }),
      staleCredits: staleCredits(6).filter(function (x) { return x.stale; }),
      credits: staleCredits(6)
    };
  }
  function salesSummary() {
    var t = txDb().items;
    var sales = t.filter(function (x) { return x.kind === 'بيع'; });
    var rets = t.filter(function (x) { return x.kind === 'مرتجع'; });
    return { count: sales.length, sales: sales.reduce(function (a, x) { return a + num(x.total); }, 0),
      returns: rets.length, returned: rets.reduce(function (a, x) { return a + num(x.total); }, 0),
      net: sales.reduce(function (a, x) { return a + num(x.total); }, 0) - rets.reduce(function (a, x) { return a + num(x.total); }, 0) };
  }

  /* ================= الجرد ================= */
  function stocktakes() { var d = load(SKEY, { items: [] }); d.items = d.items || []; return d; }
  /* جرد: بيقارن الموجود بالمسجل، والفرق بيتسجل بسببه — مفيش تعديل صامت */
  function stocktake(o) {
    o = o || {};
    var entries = o.entries || [], out = [], changed = 0, d = itemsDb();
    var approver = String(o.approver || '').trim(), meName = (window.QSec ? window.QSec.me().name : '');
    entries.forEach(function (e) {
      var q = String(e.sku || e.barcode || e.name || '').trim();
      if (!q) return;
      var it = d.items.filter(function (x) { return x.barcode === q || x.sku === q; })[0] ||
        d.items.filter(function (x) { return itemLabel(x).indexOf(q) > -1 || x.name.indexOf(q) > -1; })[0];
      if (!it) { out.push({ sku: q, label: q, skipped: 'الصنف مش موجود' }); return; }
      var counted = num(e.counted), system = num(it.stock), diff = counted - system;
      out.push({ sku: it.sku, label: itemLabel(it), system: system, counted: counted, diff: diff, reason: e.reason || '' });
      if (diff !== 0) {
        if (!String(e.reason || '').trim()) { out[out.length - 1].skipped = 'الفرق من غير سبب — ماتطبقش'; return; }
        if (!approver) { out[out.length - 1].skipped = 'تسوية المخزون محتاجة اعتماد — اكتب اسم المعتمد'; return; }
        if (meName && approver === meName) { out[out.length - 1].skipped = 'اللي عدّ مايعتمدش التسوية بنفسه'; return; }
        it.stock = counted;
        it.moves = it.moves || [];
        it.moves.push({ delta: diff, reason: 'جرد: ' + e.reason, at: nowIso(), after: counted });
        changed++;
      }
    });
    saveItems(d);
    var sd = stocktakes();
    var rec = { id: uid('ST'), at: nowIso(), by: meName, approver: approver, lines: out, applied: changed,
      totalDiff: out.reduce(function (a, l) { return a + num(l.diff); }, 0) };
    sd.items.push(rec); save(SKEY, sd);
    audit('تسوية مخزون: ' + changed + ' صنف بعد سبب واعتماد ' + (approver || '—'), { module: 'retail' });
    return { ok: true, stocktake: rec };
  }

  /* ================= وردية الكاشير ================= */
  var SETKEY = 'retail.settings', STLKEY = 'retail.settlements';
  function settings() {
    var d = load(SETKEY, {});
    if (d.smallDiffLimit == null) d.smallDiffLimit = 50;
    if (d.repeatDiffCount == null) d.repeatDiffCount = 2;
    if (d.shiftHours == null) d.shiftHours = 8;
    if (d.lateManagerHours == null) d.lateManagerHours = 24;
    return d;
  }
  function setSettings(o) {
    var d = settings(), out = {};
    if (o && o.smallDiffLimit != null) d.smallDiffLimit = num(o.smallDiffLimit);
    if (o && o.repeatDiffCount != null) d.repeatDiffCount = num(o.repeatDiffCount);
    save(SETKEY, d); return d;
  }
  /* الأدراج: الأصل درج واحد، والوردية بتتعلق بدرج مش بالكاشير بس */
  function drawerDb() { var d = load('retail.drawers', { items: [] }); d.items = d.items || []; if (!d.items.length) { d.items.push({ id: 'DR-1', name: 'درج 1' }); save('retail.drawers', d); } return d; }
  function drawers() { return drawerDb().items; }
  function addDrawer(name) {
    var d = drawerDb(), nm = String(name || '').trim();
    if (!nm) return { ok: false, msg: 'اكتب اسم الدرج' };
    if (d.items.some(function (x) { return x.name === nm; })) return { ok: false, msg: 'الدرج موجود بالفعل' };
    var rec = { id: 'DR-' + (d.items.length + 1), name: nm };
    d.items.push(rec); save('retail.drawers', d);
    return { ok: true, drawer: rec };
  }
  function shifts() { var d = load(SHKEY, { items: [] }); d.items = d.items || []; return d; }
  function shById(id) { return shifts().items.filter(function (x) { return x.id === id; })[0] || null; }
  /* مينع فتح وردية تانية على نفس الدرج أو لنفس الكاشير — وكل حركة كاش بعدها تبقى مجهولة الوردية */
  function openShift(o) {
    o = o || {};
    var d = shifts();
    var me = meObj();
    var drawerId = o.drawerId || (drawers()[0] || {}).id;
    var openShifts = d.items.filter(function (x) { return !x.closed; });
    var clash = openShifts.filter(function (x) { return x.drawerId === drawerId || x.by === me.name; })[0];
    if (clash) {
      var sameDrawer = clash.drawerId === drawerId;
      var sameCashier = clash.by === me.name;
      var allowed = false, why = '';
      /* نفس الكاشير ونفس الدرج: لازم قفل الأول (عدّ + إعادة عد) — ممنوع قفل بتاريخ في الماضي */
      if (o.mode === 'close_old' && sameDrawer && sameCashier) allowed = true;
      /* كاشير تاني يستلم نفس الدرج: تسليم واستلام — العد يقفل القديمة ويفتح الجديدة */
      else if (o.mode === 'handover' && sameDrawer) allowed = true;
      /* درج مختلف: باعتماد مدير وتتسجل كاستثناء */
      else if (o.mode === 'other_drawer' && !sameDrawer) { if (!String(o.approver || '').trim()) return { ok: false, blocked: true, needApprover: true, clash: clash, msg: 'فتح وردية على درج تاني محتاج اعتماد مدير' }; allowed = true; }
      if (!allowed) {
        return { ok: false, blocked: true, clash: clash,
          msg: 'عندك وردية مفتوحة من ' + (window.QAr ? window.QAr.dateTime(clash.openedAt) : clash.openedAt) +
            ' على ' + (drawers().filter(function (x) { return x.id === clash.drawerId; })[0] || {}).name + ' (' + clash.by + ')، ولسه ماتقفلتش.' };
      }
      if (o.mode === 'close_old') {
        var cr = countShift({ counted: num(o.counted), note: 'قفل متأخر قبل فتح وردية جديدة' });
        if (!cr.ok) return cr;
        if (cr.needRecount) return { ok: false, needRecount: true, msg: 'العدّ مش مطابق — اعدّ تاني وادخل النتيجة قبل فتح وردية جديدة', clash: clash };
        d = shifts();
      }
      if (o.mode === 'handover') {
        var hr = handover({ counted: num(o.counted), toCashier: me.name, note: o.note || '' });
        if (!hr.ok) return hr;
        return { ok: true, shift: hr.newShift, handover: hr.handover, closed: hr.closed };
      }
    }
    var st = settings();
    var sh = { id: uid('SH'), openedAt: nowIso(), opening: num(o.opening), denominations: o.denominations || {},
      drawerId: drawerId, by: me.name, byRole: me.role, cash: [], expenses: [], counts: [], drawerOpens: [],
      expectedCloseAt: new Date(Date.now() + num(st.shiftHours) * 3600000).toISOString(),
      closed: false, locked: false, variance: null,
      exception: o.mode === 'other_drawer' ? { kind: 'درج مختلف', approver: String(o.approver || '').trim(), at: nowIso() } : null };
    d.items.push(sh); save(SHKEY, d);
    audit('فتح وردية بعهدة ' + Math.round(num(o.opening)) + ' — ' + me.name + ' · ' + (drawers().filter(function (x) { return x.id === drawerId; })[0] || {}).name, { module: 'retail' });
    return { ok: true, shift: sh };
  }
  /* تسليم واستلام: العد يقفل القديمة ويفتح الجديدة بالمعدود فعلياً، والفرق على القديمة */
  /* كاش معدود فارغ/مسافات عمره ما يبقى صفر صامت في أي مسار قفل وردية كاشير */
  function countedOf(o) {
    var v = o ? o.counted : null;
    if (v == null || (typeof v === 'string' && !v.trim())) return null;
    var n = Number(String(v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[^\d.-]/g, ''));
    return isFinite(n) ? n : null;
  }
  function handover(o) {
    o = o || {};
    var d = shifts();
    var old = d.items.filter(function (x) { return !x.closed; })[0];
    if (!old) return { ok: false, msg: 'مفيش وردية مفتوحة للتسليم' };
    var counted = countedOf(o); if (counted == null) return { ok: false, field: 'counted', msg: 'اكتب الكاش الفعلي المعدود قبل التسليم — لو الدرج فاضي فعلًا اكتب 0، الفارغ مش صفر' };
    var c = calcShift(old), diff = counted - c.expected;
    var me = meObj();
    old.counted = counted; old.expected = c.expected; old.difference = diff;
    old.cashSales = c.cashSales; old.cashReturns = c.cashReturns; old.collections = c.collections; old.expenses = c.expenses;
    old.closed = true; old.closedAt = nowIso(); old.closeNote = o.note || 'تسليم واستلام';
    old.counts = (old.counts || []).concat([{ counted: counted, at: nowIso(), by: me.name, handover: true }]);
    if (Math.abs(diff) < 0.005) { old.locked = true; old.approvedBy = '—'; }
    else {
      var st = settings(), repeat = previousDiffCount(old.by);
      old.variance = { state: 'مفتوح للمراجعة', amount: diff, level: (Math.abs(diff) <= num(st.smallDiffLimit) && repeat < num(st.repeatDiffCount)) ? 'manager' : 'owner',
        limitApplied: num(st.smallDiffLimit), repeatCount: repeat, openedAt: nowIso(), counts: old.counts.length };
    }
    var newSh = { id: uid('SH'), openedAt: nowIso(), opening: counted, denominations: {},
      drawerId: old.drawerId, by: me.name, byRole: me.role, cash: [], expenses: [], counts: [], drawerOpens: [],
      expectedCloseAt: new Date(Date.now() + num(st.shiftHours) * 3600000).toISOString(),
      closed: false, locked: false, variance: null,
      handoverFrom: { shiftId: old.id, cashier: old.by, counted: counted, at: nowIso() } };
    d.items.push(newSh); save(SHKEY, d);
    var hr = { from: old.by, to: me.name, counted: counted, difference: diff, at: nowIso() };
    var hd = load('retail.handovers', { items: [] }); hd.items = hd.items || []; hd.items.push(hr); save('retail.handovers', hd);
    audit('تسليم واستلام: ' + old.by + ' ← ' + me.name + ' · معدود ' + Math.round(counted) + ' · فرق ' + Math.round(diff), { module: 'retail' });
    return { ok: true, closed: old, newShift: newSh, handover: hr };
  }
  function handovers() { var d = load('retail.handovers', { items: [] }); return d.items || []; }
  function currentShift() { var d = shifts(); var open = d.items.filter(function (x) { return !x.closed; }); return open.length ? open[open.length - 1] : null; }
  function currentShiftId() { var s = currentShift(); return s ? s.id : ''; }
  function addCash(amount, note) {
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية اتقفلت واتعمدت — مفيش تعديل عليها' };
    sh.cash.push({ amount: num(amount), note: note || '', at: nowIso(), by: meObj().name });
    save(SHKEY, d);
    return { ok: true, collected: sh.cash.reduce(function (a, x) { return a + num(x.amount); }, 0) };
  }
  /* فتح درج من غير بيعة — بيتسجل على الوردية بسبب، ومحدش يفتح درج من غير أثر */
  function drawerOpen(reason) {
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة — فتح الدرج بيتسجل على وردية' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية مقفولة ومتعمدة' };
    var why = String(reason || '').trim();
    sh.drawerOpens = sh.drawerOpens || [];
    sh.drawerOpens.push({ at: nowIso(), by: meObj().name, reason: why || 'بدون سبب مكتوب' });
    save(SHKEY, d);
    audit('فتح درج من غير بيعة — ' + (why || 'بدون سبب'), { module: 'retail' });
    return { ok: true, count: sh.drawerOpens.length };
  }
  /* مصروف أو سحب كاش من الدرج — باعتماد */
  function addExpense(amount, note, approver) {
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة' };
    var ap = String(approver || '').trim();
    if (!ap) return { ok: false, msg: 'المصروف النقدي محتاج اعتماد' };
    if (ap === meObj().name) return { ok: false, msg: 'اللي بيصرف مايعتمدش مصروفه بنفسه' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية اتقفلت واتعمدت — مفيش تعديل عليها' };
    sh.expenses.push({ amount: num(amount), note: note || '', approver: ap, at: nowIso(), by: meObj().name });
    save(SHKEY, d);
    return { ok: true, expenses: sh.expenses.reduce(function (a, x) { return a + num(x.amount); }, 0) };
  }
  /* حساب الوردية: عهدة + مبيعات وتحصيلات كاش − مرتجعات كاش معتمدة − مصروفات كاش معتمدة */
  function calcShift(sh) {
    var invs = invoices().filter(function (x) { return x.shiftId === sh.id; });
    var cashSales = invs.reduce(function (a, x) {
      return a + (x.payments || []).filter(function (p) { return p.method === 'كاش'; }).reduce(function (b, p) { return b + num(p.amount); }, 0);
    }, 0);
    /* الخارج كاش فعليًا من خطة المرتجع (رد نقدي معتمد أو حصة كاش بنفس الوسيلة) — نفس رقم حركة الخزنة */
    var cashCns = creditNotes().filter(function (c) {
      return c.shiftId === sh.id && ((c.settle === 'رد نقدي' && c.approved) || c.settle === 'بنفس وسيلة الدفع') &&
        (c.plan || []).some(function (p) { return p.method === 'كاش' && num(p.amount) > 0; });
    });
    var cashReturns = cashCns.reduce(function (a, c) {
      return a + (c.plan || []).filter(function (p) { return p.method === 'كاش'; })
        .reduce(function (b, p) { return b + num(p.amount); }, 0);
    }, 0);
    var collections = (sh.cash || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var expenses = (sh.expenses || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var expected = num(sh.opening) + cashSales + collections - cashReturns - expenses;
    return { cashSales: cashSales, cashReturns: cashReturns, cashReturnsCount: cashCns.length, collections: collections,
      expenses: expenses, expected: expected, invoices: invs.length, returns: cashCns };
  }
  function previousDiffCount(cashier) {
    return shifts().items.filter(function (x) { return x.by === cashier && x.closed && Math.abs(num(x.difference)) > 0.004; }).length;
  }
  /* عد أعمى: الكاشير بيدخل اللي عدّه قبل ما يشوف المفروض، والفرق مش صفر بيطلب إعادة عد */
  function countShift(o) {
    o = o || {};
    var s = currentShift();
    if (!s) return { ok: false, msg: 'مفيش وردية مفتوحة' };
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === s.id; })[0];
    if (sh.locked) return { ok: false, msg: 'الوردية مقفولة ومتعمدة — مفيش تعديل' };
    var counted = countedOf(o);
    if (counted == null) return { ok: false, field: 'counted', msg: 'اكتب الكاش الفعلي المعدود قبل قفل الوردية — لو الدرج فاضي فعلًا اكتب 0، الفارغ مش صفر' };
    var c = calcShift(sh);
    var diff = counted - c.expected;
    var st0 = settings();
    var lateHrs = sh.expectedCloseAt ? (Date.now() - new Date(sh.expectedCloseAt).getTime()) / 3600000 : 0;
    var isLate = lateHrs > 1;
    if (isLate) {
      var ap0 = String(o.approver || '').trim();
      if (!ap0) return { ok: false, needLateApproval: true, lateHours: Math.round(lateHrs), msg: 'القفل متأخر ' + Math.round(lateHrs) + ' ساعة — محتاج اعتماد' + (lateHrs > num(st0.lateManagerHours) ? ' المالك' : ' مدير') };
      if (ap0 === sh.by) return { ok: false, msg: 'الكاشير مايعتمدش قفله المتأخر بنفسه' };
      if (lateHrs > num(st0.lateManagerHours) && o.approverRole !== 'owner') return { ok: false, msg: 'تأخير أكتر من ' + num(st0.lateManagerHours) + ' ساعة محتاج اعتماد المالك' };
    }
    sh.counts.push({ counted: counted, denominations: o.denominations || {}, note: o.note || '', at: nowIso(), by: meObj().name });
    if (diff !== 0 && sh.counts.length < 2) {
      save(SHKEY, d);
      return { ok: true, needRecount: true, msg: 'العدّ مش مطابق — اعدّ تاني وادخل النتيجة قبل الاعتماد' };
    }
    sh.counted = counted; sh.denominations = o.denominations || {};
    sh.expected = c.expected; sh.difference = diff; sh.cashSales = c.cashSales; sh.cashReturns = c.cashReturns;
    sh.cashReturnsCount = c.cashReturnsCount; sh.collections = c.collections; sh.expenses = c.expenses;
    sh.closed = true; sh.closedAt = nowIso(); sh.closeNote = o.note || '';
    sh.lateClose = isLate ? { hours: Math.round(lateHrs), approver: String(o.approver || '').trim(), role: o.approverRole || 'manager', at: nowIso() } : null;
    if (Math.abs(diff) < 0.005) { sh.locked = true; sh.variance = null; sh.approvedBy = '—'; }
    else {
      var st = settings(), repeat = previousDiffCount(sh.by);
      var level = (Math.abs(diff) <= num(st.smallDiffLimit) && repeat < num(st.repeatDiffCount)) ? 'manager' : 'owner';
      if (sh.byRole === 'manager') level = 'owner';
      sh.variance = { state: 'مفتوح للمراجعة', amount: diff, level: level, limitApplied: num(st.smallDiffLimit),
        repeatCount: repeat, openedAt: nowIso(), counts: sh.counts.length };
    }
    save(SHKEY, d);
    audit('تقفيل وردية: متوقع ' + Math.round(c.expected) + ' · معدود ' + Math.round(counted) + ' · فرق ' + Math.round(diff), { module: 'retail' });
    return { ok: true, closed: true, shift: sh, difference: diff };
  }
  /* المدير يقفل نيابة عن كاشير مشي — العجز يفضل للمراجعة ومايتحملش للكاشير */
  function closeOnBehalf(o) {
    o = o || {};
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === o.shiftId && !x.closed; })[0];
    if (!sh) return { ok: false, msg: 'مفيش وردية مفتوحة بالمعرّف ده' };
    var ap = String(o.approver || '').trim();
    if (!ap) return { ok: false, msg: 'اكتب اسم المدير اللي بيقفل' };
    if (ap === sh.by) return { ok: false, msg: 'الكاشير نفسه مش موجود — القفل لازم يكون بحد تاني' };
    if (!String(o.reason || '').trim()) return { ok: false, msg: 'سبب القفل نيابة عن الكاشير مطلوب' };
    var counted = countedOf(o); if (counted == null) return { ok: false, field: 'counted', msg: 'اكتب الكاش الفعلي المعدود — لو الدرج فاضي فعلًا اكتب 0، الفارغ مش صفر' };
    var c = calcShift(sh), diff = counted - c.expected;
    sh.counted = counted; sh.expected = c.expected; sh.difference = diff;
    sh.cashSales = c.cashSales; sh.cashReturns = c.cashReturns; sh.collections = c.collections; sh.expenses = c.expenses;
    sh.closed = true; sh.closedAt = nowIso(); sh.locked = true;
    sh.closedByManager = { approver: ap, onBehalfOf: sh.by, reason: o.reason || '', witnesses: o.witnesses || '', at: nowIso() };
    sh.counts = (sh.counts || []).concat([{ counted: counted, at: nowIso(), by: ap, onBehalf: true }]);
    if (Math.abs(diff) >= 0.005) {
      sh.variance = { state: 'مفتوح للمراجعة', amount: diff, level: 'manager', limitApplied: num(settings().smallDiffLimit),
        repeatCount: previousDiffCount(sh.by), openedAt: nowIso(), counts: sh.counts.length, notChargedToCashier: true };
    }
    save(SHKEY, d);
    audit('قفل نيابة عن ' + sh.by + ' بواسطة ' + ap + ' · فرق ' + Math.round(diff), { module: 'retail' });
    return { ok: true, shift: sh };
  }
  /* تحذيرات الوردية: مستحقة القفل، متأخرة، ومن يوم فات */
  function shiftWarnings() {
    var open = shifts().items.filter(function (x) { return !x.closed; });
    var now = Date.now(), out = { open: open.length, dueSoon: [], overdue: [], fromYesterday: [], names: [] };
    open.forEach(function (x) {
      out.names.push(x.by);
      var due = x.expectedCloseAt ? new Date(x.expectedCloseAt).getTime() : 0;
      if (due && now > due) out.overdue.push({ id: x.id, by: x.by, hours: Math.round((now - due) / 3600000) });
      else if (due && due - now < 3600000) out.dueSoon.push({ id: x.id, by: x.by, minutes: Math.round((due - now) / 60000) });
      var day = new Date(x.openedAt); day.setHours(0, 0, 0, 0);
      var today = new Date(); today.setHours(0, 0, 0, 0);
      if (day.getTime() < today.getTime()) out.fromYesterday.push({ id: x.id, by: x.by, openedAt: x.openedAt });
    });
    return out;
  }
  function settleDb() { var d = load(STLKEY, { items: [] }); d.items = d.items || []; return d; }
  function settlements(shiftId) { return settleDb().items.filter(function (x) { return !shiftId || x.shiftId === shiftId; }); }
  /* اعتماد العجز/الزيادة: حركة تسوية مربوطة بالقفل — مش تعديل على أرقام القفل */
  function approveVariance(o) {
    o = o || {};
    var d = shifts(), sh = d.items.filter(function (x) { return x.id === o.shiftId; })[0];
    if (!sh) return { ok: false, msg: 'الوردية مش موجودة' };
    if (!sh.variance || sh.variance.state !== 'مفتوح للمراجعة') return { ok: false, msg: 'مفيش فرق مفتوح للمراجعة على الوردية دي' };
    var approver = String(o.approver || '').trim();
    if (!approver) return { ok: false, msg: 'اكتب اسم المعتمد' };
    if (approver === sh.by) return { ok: false, msg: 'الكاشير مايعتمدش عجزه بنفسه — لازم معتمد تاني' };
    var role = o.approverRole || 'manager';
    if (sh.variance.level === 'owner' && role !== 'owner') return { ok: false, msg: 'الفرق ده محتاج اعتماد المالك (فوق الحد أو متكرر لنفس الكاشير)' };
    var action = o.action || 'عجز غير مفسر';
    var absDiff = Math.abs(num(sh.difference));
    if (action === 'مصروف فروقات' && absDiff > num(sh.variance.limitApplied) + 0.005) return { ok: false, msg: 'مصروف الفروقات مسموح جوه الحد (' + Math.round(sh.variance.limitApplied) + ') بس — الفرق ' + Math.round(absDiff) };
    if (action === 'مسؤولية على الكاشير' && role !== 'owner') return { ok: false, msg: 'المسؤولية على الكاشير باعتماد المالك بس' };
    if (action === 'تصحيح تسجيل' && !String(o.note || '').trim()) return { ok: false, msg: 'تصحيح التسجيل محتاج وصف الحركة اللي هتتصحح' };
    var st = settleDb();
    var rec = { id: uid('STL'), shiftId: sh.id, cashier: sh.by, difference: num(sh.difference), action: action,
      approver: approver, approverRole: role, note: o.note || '', at: nowIso(),
      status: action === 'عجز غير مفسر' ? 'معلق تحت المراجعة' : 'معتمد',
      kind: action === 'زيادة غير مفسرة' ? 'التزام' : (action === 'مسؤولية على الكاشير' ? 'مديونية على الكاشير' : (action === 'مصروف فروقات' ? 'مصروف' : 'تسوية')) };
    st.items.push(rec); save(STLKEY, st);
    sh.variance.state = rec.status === 'معلق تحت المراجعة' ? 'معلق تحت المراجعة' : 'معتمد';
    sh.variance.approvedBy = approver; sh.variance.approvedRole = role; sh.variance.action = action; sh.variance.settlementId = rec.id;
    sh.locked = true; sh.approvedBy = approver;
    save(SHKEY, d);
    audit('اعتماد فرق وردية ' + Math.round(num(sh.difference)) + ' — ' + action + ' باعتماد ' + approver, { module: 'retail' });
    return { ok: true, settlement: rec, shift: sh };
  }
  /* ملخص الاعتماد للمدير: مش الرقم وخلاص */
  function shiftSummary(sh) {
    if (!sh) return null;
    var invs = invoices().filter(function (x) { return x.shiftId === sh.id; });
    var cns = creditNotes().filter(function (c) { return c.shiftId === sh.id; });
    var discounts = invs.filter(function (x) { return (x.lines || []).some(function (l) { return num(l.disc) > 0; }); })
      .map(function (x) { return { no: x.no, disc: (x.lines || []).reduce(function (a, l) { return a + num(l.disc) * num(l.qty); }, 0), total: x.total }; });
    var last = shifts().items.filter(function (x) { return x.by === sh.by && x.id !== sh.id && x.closed; })
      .slice(-5).reverse().map(function (x) { return { at: x.closedAt, difference: num(x.difference), expected: num(x.expected), counted: num(x.counted) }; });
    return {
      cashier: sh.by, opening: num(sh.opening), cashSales: num(sh.cashSales), collections: num(sh.collections),
      cashReturns: num(sh.cashReturns), cashReturnsCount: num(sh.cashReturnsCount), expenses: num(sh.expenses),
      expected: num(sh.expected), counted: num(sh.counted), difference: num(sh.difference),
      returnsDetail: cns.map(function (c) { return { cn: c.creditNote, amount: num(c.refundTotal), settle: c.settle, approver: c.approver || '—', by: c.by }; }),
      discounts: discounts, bigDiscounts: discounts.filter(function (d) { return d.total && d.disc / d.total >= 0.1; }),
      drawerOpens: (sh.drawerOpens || []), editedAfterPay: [],
      lastShifts: last, counts: sh.counts || [], settlements: settlements(sh.id)
    };
  }
  function pendingVariances() { return shifts().items.filter(function (x) { return x.variance && x.variance.state !== 'معتمد'; }); }
  function shiftsReport() {
    var d = shifts().items;
    var open = d.filter(function (x) { return !x.closed; });
    var closed = d.filter(function (x) { return x.closed; });
    return { open: open.length, closed: closed.length,
      expected: closed.reduce(function (a, x) { return a + num(x.expected); }, 0),
      counted: closed.reduce(function (a, x) { return a + num(x.counted); }, 0),
      diff: closed.reduce(function (a, x) { return a + num(x.difference); }, 0),
      pending: pendingVariances().length,
      current: open.length ? open[open.length - 1] : null };
  }

  window.QItems = { add: addItem, find: find, list: listItems, priceFor: priceFor, stockOf: stockOf, adjust: adjustStock, label: itemLabel };
  window.QRetail = { sell: sell, collect: collect, payInvoice: payInvoice, dueOf: effectiveRemaining, ret: ret, retNoInvoice: retNoInvoice,
    pendingReturns: pendingReturns, resumePendingReturn: resumePendingReturn,
    summary: salesSummary, clientCredit: clientCredit,
    stocktake: stocktake, stocktakes: function () { return stocktakes().items; }, tx: function () { return txDb().items; },
    invoices: invoices, invoice: invByNo, creditNotes: creditNotes, returnedQty: returnedQty, creditLedger: creditLedger,
    useCredit: useCredit, staleCredits: staleCredits, lowestRecentPrice: lowestRecentPrice, exceptions: exceptions };
  window.QShift = { open: openShift, current: currentShift, addCash: addCash, addExpense: addExpense, drawerOpen: drawerOpen,
    handover: handover, handovers: handovers, closeOnBehalf: closeOnBehalf, warnings: shiftWarnings,
    drawers: drawers, addDrawer: addDrawer, count: countShift,
    approve: approveVariance, summary: shiftSummary, pending: pendingVariances, report: shiftsReport, all: function () { return shifts().items; },
    settings: settings, setSettings: setSettings, calc: calcShift, settlements: settlements };
})();
