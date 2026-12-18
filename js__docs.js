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

  /* ===== تخصيص الدفعات على الفواتير ===== */
  function allocDb() { var d = load('docs.allocations', { items: [] }); d.items = d.items || []; return d; }
  /* المدفوع على الفاتورة = اللي اتدفع وقت البيع (payments على الفاتورة) + أي دفعات اتخصصت بعد كده */
  function paidOf(invoiceNo, inv) {
    var alloc = allocDb().items.filter(function (x) { return x.invoiceNo === invoiceNo; })
      .reduce(function (a, x) { return a + num(x.amount); }, 0);
    var o = inv;
    if (!o && window.QRetail && window.QRetail.invoice) { try { o = window.QRetail.invoice(invoiceNo); } catch (e) { o = null; } }
    var direct = o ? (o.payments || []).reduce(function (a, p) { return a + num(p.amount); }, 0) : 0;
    return alloc + direct;
  }
  function invoiceDue(inv) {
    if (!inv) return 0;
    return Math.max(0, num(inv.total) - paidOf(inv.no, inv));
  }
  /* دفعة: بتتوزع على أقدم فاتورة مستحقة الأول — وممنوع تخصيص أكتر من المستحق */
  function allocate(o) {
    o = o || {};
    var amount = num(o.amount);
    if (amount <= 0) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
    var pool = invs.filter(function (x) { return !o.client || x.client === o.client; })
      .map(function (x) { return { inv: x, due: invoiceDue(x) }; })
      .filter(function (x) { return x.due > 0.004; })
      .sort(function (a, b) { return new Date(a.inv.at) - new Date(b.inv.at); });
    if (!pool.length) return { ok: false, msg: 'مفيش فواتير مستحقة' + (o.client ? ' على «' + o.client + '»' : '') };
    var totalDue = pool.reduce(function (a, x) { return a + x.due; }, 0);
    if (amount > totalDue + 0.004) return { ok: false, msg: 'المبلغ أكبر من المستحق (' + Math.round(totalDue) + ') — الفرق يبقى دفعة مقدمة مش تخصيص' };
    var left = amount, plan = [], d = allocDb();
    pool.forEach(function (x) {
      if (left <= 0.004) return;
      var take = Math.min(left, x.due);
      d.items.push({ id: uid('AL'), invoiceNo: x.inv.no, client: x.inv.client || o.client || '', amount: take,
        method: o.method || 'كاش', at: nowIso(), by: me().name, note: o.note || '' });
      plan.push({ invoiceNo: x.inv.no, amount: take });
      left -= take;
    });
    save('docs.allocations', d);
    audit('تخصيص دفعة ' + Math.round(amount) + ' على ' + plan.length + ' فاتورة', { module: 'docs' });
    return { ok: true, allocated: amount - left, plan: plan, remaining: left };
  }
  function allocations(invoiceNo) { return allocDb().items.filter(function (x) { return !invoiceNo || x.invoiceNo === invoiceNo; }); }
  function clientStatement(client) {
    var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices().filter(function (x) { return x.client === client; }) : [];
    var rows = invs.map(function (x) { return { no: x.no, at: x.at, total: num(x.total), paid: paidOf(x.no), due: invoiceDue(x) }; });
    return { client: client, invoices: rows, total: rows.reduce(function (a, x) { return a + x.total; }, 0),
      paid: rows.reduce(function (a, x) { return a + x.paid; }, 0), due: rows.reduce(function (a, x) { return a + x.due; }, 0) };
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
    clientStatement: clientStatement, addParty: addParty, parties: parties, partyMove: partyMove, partyBalance: partyBalance,
    partyLedger: partyLedger, settleParty: settleParty, revenue: revenue };
})();
