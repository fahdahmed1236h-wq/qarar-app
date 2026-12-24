/* مصالحة Origin a23-a26 × Wave5 — فلوس/تحصيل (بيانات اصطناعية فقط).
   Node: TZ=Africa/Cairo node test__reconcile-money.js
   PayPro بيتحمّل كصندوق أسود بواجهته العامة بس (totals/openInvoices/add)
   من غير قراءة ملفه المحمي. القاعدة: قيد الدفعة على الفاتورة هو مصدر
   Collections المشتق، وحركة الخزنة الموسومة مرة واحدة — لا سجل ثانٍ. */
'use strict';
process.env.TZ = 'Africa/Cairo';
const fs = require('fs'), vm = require('vm'), path = require('path');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('✗ ' + n); } }
function eq(a, b, n) { ok(a === b, n + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
const pad = n => String(n).padStart(2, '0');
const localDay = d => { const x = new Date(d); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };

function makeEnv() {
  const store = new Map();
  const localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const window = {
    localStorage, console, setTimeout, clearTimeout, addEventListener: () => {},
    QStore: { kv: k => { const v = localStorage.getItem('qarar2.kv.' + k); return v ? JSON.parse(v) : null; },
      setKv: (k, v) => { localStorage.setItem('qarar2.kv.' + k, JSON.stringify(v)); return true; } },
    QD: { load: () => { const v = localStorage.getItem('qarar2.data.v1');
        return v ? JSON.parse(v) : { items: [], orders: [], suppliers: [], customers: [], expenses: [], projects: [], team: [], branches: [] }; },
      save: d => { localStorage.setItem('qarar2.data.v1', JSON.stringify(d)); return true; } },
    QDay: { iso: d => localDay(d == null ? Date.now() : d), local: d => localDay(d) },
    QSec: { me: () => ({ name: 'تجريبي', role: 'owner', key: 'o1' }), can: () => true,
      audit: () => {}, guard: () => ({ ok: true }) },
    QUI: { toast: () => {}, closeAll: () => {}, modal: () => ({ close() {} }),
      dateField: id => '<input id="' + id + '">', bindDate: () => {} },
    QAr: { date: v => String(v), dateTime: v => String(v) },
    __qarar2: { go: () => {} }
  };
  window.window = window;
  const document = { readyState: 'complete', addEventListener: () => {},
    getElementById: () => null, querySelectorAll: () => [],
    createElement: () => ({ style: {}, classList: { add() {}, toggle() {} }, setAttribute() {}, querySelectorAll: () => [] }),
    head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } } };
  const ctx = vm.createContext({ window, document, localStorage, console, setTimeout, clearTimeout,
    Date, Math, JSON, Intl, navigator: {}, location: { hash: '' }, alert: () => {}, confirm: () => true });
  for (const f of ['js__cashbox.js', 'js__docs.js', 'js__retail.js', 'js__invoices.js', 'js__crm.js', 'js__payments-pro.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  const W = window;
  return { W, store,
    drawer: () => W.QCashbox.balance(W.QCashbox.load()),
    moves: () => W.QCashbox.load().moves,
    month: () => W.QPayPro.totals().month,
    item(sku, price) { W.QItems.add({ name: 'صنف ' + sku, sku, stock: 50, cost: 1, price }); } };
}

/* ===== 1) 83: بيع كاش 27+27+29 — درج وCollections نفس الرقم مرة واحدة ===== */
{
  const e = makeEnv(), W = e.W;
  [27, 27, 29].forEach((p, i) => { e.item('P' + i, p);
    ok(W.QRetail.sell({ client: 'عميل نقدي', lines: [{ sku: 'P' + i, qty: 1 }], method: 'كاش' }).ok, '1) بيعة ' + p); });
  eq(e.drawer(), 83, '1) الدرج 83');
  eq(e.month(), 83, '1) Collections الشهر 83');
  eq(W.QPayPro.totals().monthLedger, 0, '1) لا سجل دفعات ثانٍ (مشتق من الفواتير)');
  eq(e.moves().filter(m => m.type === 'مبيعات كاش').length, 3, '1) 3 حركات درج بس');
}

/* ===== 2) 64/20/44 + تحصيل من API الفواتير + Retry + علم cashbox ===== */
{
  const e = makeEnv(), W = e.W;
  e.item('X64', 64);
  const inv = W.QRetail.sell({ client: 'سارة جزئي', lines: [{ sku: 'X64', qty: 1 }],
    payments: [{ method: 'كاش', amount: 20 }] }).invoice;
  eq(inv.paid, 20, '2) مدفوع 20'); eq(inv.remaining, 44, '2) متبقي 44');
  eq(inv.due, 44, '2) مرآة due=44'); eq(inv.status, 'مدفوعة جزئيًا', '2) status جزئيًا');
  eq(inv.onCredit, true, '2) onCredit تاريخي');
  eq(e.drawer(), 20, '2) درج 20'); eq(e.month(), 20, '2) محصّل 20');
  const merged = W.QInvoices.all().filter(x => x.no === inv.no)[0];
  const guard = W.QInvoices.pay(merged.id, 44, { method: 'كاش', idemKey: 'rec-44' });
  ok(!guard.ok && /مسار الكاشير/.test(guard.msg), '2) حارس Wave5: API الفواتير يوجّه لمسار الكاشير المربوط');
  eq(e.drawer(), 20, '2) الحارس ما حرّكش درج ولا حصّل');
  const r = W.QRetail.payInvoice(inv.no, 44, { method: 'كاش', idem: 'rec-44' });
  ok(r.ok && r.applied === 44, '2) QRetail.payInvoice (واجهة Origin) بيحصّل فعلًا');
  eq(r.cashbox, true, '2) cashbox:true والدرج اتحرك (متسق)');
  eq(e.drawer(), 64, '2) درج 64 مرة واحدة');
  eq(e.month(), 64, '2) Collections 64 لا 108');
  eq(W.QPayPro.openInvoices().length, 0, '2) متأخرات/مفتوح صفر بعد التحصيل');
  const dup = W.QRetail.payInvoice(inv.no, 44, { method: 'كاش', idem: 'rec-44' });
  ok(dup.ok && dup.duplicate, '2) Retry بنفس idem عبر payInvoice = duplicate');
  eq(e.drawer(), 64, '2) Retry: درج ثابت 64');
  eq(e.month(), 64, '2) Retry: محصّل ثابت 64');
  eq(W.QRetail.invoice(inv.no).payments.filter(p => p.idemKey === 'rec-44').length, 1, '2) قيد دفعة واحد');
  const after = W.QRetail.invoice(inv.no);
  eq(after.due, 0, '2) due صفر بعد القفل'); eq(after.status, 'مدفوعة', '2) status مدفوعة');
  eq(after.onCredit, true, '2) onCredit يفضل تاريخيًا بعد التحصيل');
  const ps = W.QInvoices.paySummary(W.QInvoices.all().filter(x => x.no === inv.no)[0]);
  ok(/آجل — اتحصّلت/.test(ps.paymentsText), '2) المستند يقول آجل اتحصّلت مش كاش من الأول: ' + ps.paymentsText);
  /* ملف العميل اتعمل من البيع الآجل بلا قيد دين مزدوج */
  const cust = W.QCRM.customers().filter(c => c.name === 'سارة جزئي')[0];
  ok(!!cust, '2) ملف CRM اتعمل تلقائيًا للعميل الآجل');
  eq(cust.balance, 0, '2) رصيد CRM صفر بعد التحصيل (لا addCharge مزدوج)');
  eq(cust.orders, 1, '2) CRM orders تشمل فاتورة POS');
  eq(cust.revenue, 64, '2) CRM إجمالي شراء 64');
}

/* ===== 3) toCashbox:false — علم cashbox يطابق غياب حركة الدرج ===== */
{
  const e = makeEnv(), W = e.W;
  e.item('Y64', 64);
  const inv = W.QRetail.sell({ client: 'منى خارج', lines: [{ sku: 'Y64', qty: 1 }], onCredit: true }).invoice;
  const r = W.QRetail.payInvoice(inv.no, 64, { method: 'كاش', toCashbox: false, idem: 'out-64' });
  ok(r.ok && r.applied === 64, '3) تحصيل خارج الخزنة اتسجل على الفاتورة');
  eq(r.cashbox, false, '3) cashbox:false');
  eq(e.drawer(), 0, '3) الدرج ما اتحركش (العلم صادق)');
  eq(e.month(), 64, '3) Collections شايفة 64 من قيد الفاتورة');
  eq(W.QPayPro.openInvoices().length, 0, '3) لا متأخرات بعدها');
  const dup = W.QRetail.payInvoice(inv.no, 64, { method: 'كاش', toCashbox: false, idem: 'out-64' });
  ok(dup.ok && dup.duplicate && dup.cashbox === false, '3) Retry duplicate وعلمه false ثابت');
  eq(e.drawer(), 0, '3) Retry: درج ثابت صفر');
}

/* ===== 4) تحصيل CRM 50 إلى الدرج + Retry ===== */
{
  const e = makeEnv(), W = e.W;
  const c = W.QCRM.saveCustomer({ name: 'عميل آجل', opening: 400 });
  const r = W.QCRM.addPayment({ party: 'customer', partyId: c.id, amount: 50, method: 'كاش', idemKey: 'crm-50' });
  ok(r.ok, '4) تحصيل CRM 50');
  eq(W.QCRM.customer(c.id).balance, 350, '4) مستحق 350');
  eq(e.drawer(), 50, '4) درج +50');
  const dup = W.QCRM.addPayment({ party: 'customer', partyId: c.id, amount: 50, method: 'كاش', idemKey: 'crm-50' });
  ok(dup.ok && dup.duplicate, '4) Retry CRM duplicate');
  eq(e.drawer(), 50, '4) Retry: درج ثابت 50');
  eq(W.QCRM.customer(c.id).balance, 350, '4) Retry: مستحق ثابت 350');
}

/* ===== 5) مرتجع +64 رصيد وصرف جزئي + رفض رصيد «عميل نقدي» ===== */
{
  const e = makeEnv(), W = e.W;
  e.item('R64', 64);
  const s = W.QRetail.sell({ client: 'هبة مرتجع', lines: [{ sku: 'R64', qty: 1 }], method: 'كاش' });
  eq(e.drawer(), 64, '5) درج 64 بعد البيع');
  const ret = W.QRetail.ret({ invoiceNo: s.invoice.no, lineId: s.invoice.lines[0].lineId,
    qty: 1, settle: 'رصيد للعميل', condition: 'سليم', idemKey: 'ret-64' });
  ok(ret.ok, '5) مرتجع رصيد اتسجل');
  eq(W.QRetail.clientCredit('هبة مرتجع'), 64, '5) رصيد مرتجع +64');
  eq(e.drawer(), 64, '5) الرصيد ما حرّكش الدرج');
  const cust = W.QCRM.customers().filter(c => c.name === 'هبة مرتجع')[0];
  ok(!!cust, '5) ملف CRM موجود لصاحبة الرصيد');
  eq(cust.returnCredit, 64, '5) CRM شايف رصيد المرتجع 64');
  eq(cust.revenue, 0, '5) إجمالي الشراء بعد المرتجع صفر (64−64)');
  const dup = W.QRetail.ret({ invoiceNo: s.invoice.no, lineId: s.invoice.lines[0].lineId,
    qty: 1, settle: 'رصيد للعميل', condition: 'سليم', idemKey: 'ret-64' });
  ok(dup.ok && dup.duplicate, '5) Retry مرتجع duplicate');
  eq(W.QRetail.clientCredit('هبة مرتجع'), 64, '5) Retry: رصيد ثابت 64');
  /* صرف جزئي 20 من الرصيد على بيع جديد: لا كاش جديد */
  const s2 = W.QRetail.sell({ client: 'هبة مرتجع', lines: [{ sku: 'R64', qty: 1 }],
    payments: [{ method: 'رصيد عميل', amount: 20 }, { method: 'كاش', amount: 44 }] });
  ok(s2.ok, '5) بيع بصرف جزئي 20 من الرصيد');
  eq(W.QRetail.clientCredit('هبة مرتجع'), 44, '5) الرصيد بعد الصرف الجزئي 44');
  eq(e.drawer(), 108, '5) الدرج 64+44 كاش بس (الرصيد مش كاش جديد)');
  /* رصيد على عميل نقدي = شبح: مرفوض بلا أثر */
  const s3 = W.QRetail.sell({ client: 'عميل نقدي', lines: [{ sku: 'R64', qty: 1 }], method: 'كاش' });
  const bad = W.QRetail.ret({ invoiceNo: s3.invoice.no, lineId: s3.invoice.lines[0].lineId,
    qty: 1, settle: 'رصيد للعميل', condition: 'سليم', idemKey: 'ret-ghost' });
  ok(!bad.ok && /اسم عميل/.test(bad.msg), '5) رصيد «عميل نقدي» مرفوض بسبب واضح');
  eq(W.QRetail.clientCredit('عميل نقدي'), 0, '5) لا رصيد شبح +64');
  eq(W.QRetail.creditNotes().filter(c => c.idemKey === 'ret-ghost').length, 0, '5) لا إشعار اتسجل للرفض');
}

/* ===== 6) فاتورة قديمة INV-2026-0029 آجلة بلا سجل PayPro + يدوية «كاش» ===== */
{
  const e = makeEnv(), W = e.W;
  const old = new Date(Date.now() - 40 * 864e5).toISOString();
  W.QStore.setKv('retail.invoices', { items: [{ id: 'INV-OLD29', no: 'INV-2026-0029',
    client: 'عميل قديم', lines: [{ lineId: 'L1', sku: 'OLD', label: 'صنف قديم', qty: 1, price: 64, disc: 0, unitNet: 64, cost: 1 }],
    gross: 64, vat: 0, total: 64, payments: [], paid: 0, due: 64, onCredit: true,
    status: 'غير مدفوعة', closed: true, at: old, by: 'x' }] });
  const m = W.QInvoices.all()[0];
  eq(m.method, 'آجل', '6) القديمة الآجلة method=آجل مش كاش');
  eq(m.remaining, 64, '6) متبقي 64 رغم closed:true القديمة');
  eq(m.closed, false, '6) closed مشتقة من المتبقي');
  const sheet = W.QInvoices.sheetHtml(m);
  ok(!/طريقة الدفع: كاش/.test(sheet), '6) الورقة ما بتطبعش «كاش»');
  ok(/طريقة الدفع: آجل/.test(sheet), '6) الورقة بتطبع آجل');
  const open = W.QPayPro.openInvoices().filter(x => x.no === 'INV-2026-0029')[0];
  ok(!!open && open.dueAmt === 64, '6) Collections/المتأخرات شايفة 64 مستحقة');
  eq(e.month(), 0, '6) لا محصّل وهمي من فاتورة بلا دفعات');
  const r = W.QRetail.payInvoice(m.no, 64, { method: 'كاش', idem: 'old-64' });
  ok(r.ok && r.cashbox === true, '6) تحصيل القديمة عبر payInvoice + درج');
  eq(e.drawer(), 64, '6) درج +64 مرة واحدة');
  eq(e.month(), 64, '6) Collections 64 بعد التحصيل');
  eq(W.QPayPro.openInvoices().length, 0, '6) المتأخرات صفرت');
}
{
  const e = makeEnv(), W = e.W;
  W.QStore.setKv('invoices.v1', { seq: 29, items: [{ id: 'IV29', n: 29, no: 'INV-2026-0029',
    at: new Date(Date.now() - 40 * 864e5).toISOString(), date: '2026-11-01',
    customer: { name: 'عميل يدوي' }, lines: [{ name: 'خدمة', qty: 1, price: 64, disc: 0 }],
    discount: 0, taxPct: 0, paid: 20, method: 'كاش', status: 'سارية', payments: [] }] });
  const m = W.QInvoices.all()[0];
  const ps = W.QInvoices.paySummary(m);
  eq(ps.due, 44, '6ب) يدوية قديمة: متبقي 44');
  ok(/بلا سجل وسيلة/.test(ps.paymentsText), '6ب) مدفوع بلا سجل دفعات ما يتقالش كاش مؤكد: ' + ps.paymentsText);
  ok(!/طريقة الدفع: كاش 20/.test(W.QInvoices.sheetHtml(m)), '6ب) الورقة ما تدّعيش كاش 20 بلا قيد');
}

/* ===== 7) PayPro payment: Collections والدرج +64 والمتأخرات، Retry، علم cashbox ===== */
{
  const e = makeEnv(), W = e.W;
  e.item('P64', 64);
  W.QRetail.sell({ client: 'منى', lines: [{ sku: 'P64', qty: 1 }], onCredit: true });
  eq(W.QPayPro.openInvoices().length, 1, '7) قبل الدفع: فاتورة مفتوحة/متأخرة');
  const r = W.QPayPro.add({ name: 'منى', amount: 64, method: 'كاش',
    toCashbox: true, autoAllocate: true, idemKey: 'pp-64' });
  ok(r.ok, '7) دفعة PayPro اتسجلت واتوزعت');
  eq(r.payment.cashbox, true, '7) cashbox:true على سجل الدفعة');
  eq(e.drawer(), 64, '7) الدرج +64 (العلم مطابق للحركة)');
  eq(e.month(), 64, '7) Collections 64 مرة واحدة');
  eq(W.QPayPro.openInvoices().length, 0, '7) المتأخرات صفرت بنفس الدفعة');
  const dup = W.QPayPro.add({ name: 'منى', amount: 64, method: 'كاش',
    toCashbox: true, autoAllocate: true, idemKey: 'pp-64' });
  ok(dup.ok && dup.duplicate, '7) Retry PayPro duplicate');
  eq(e.drawer(), 64, '7) Retry: درج ثابت');
  eq(e.month(), 64, '7) Retry: محصّل ثابت');
}

/* ===== 8) وردية: snapshot ثابت + قفل فارغ مرفوض + يوم Cairo ===== */
{
  const e = makeEnv(), W = e.W;
  e.item('S83', 83);
  W.QRetail.sell({ client: 'عميل نقدي', lines: [{ sku: 'S83', qty: 1 }], method: 'كاش' });
  eq(e.drawer(), 83, '8) درج 83 قبل الوردية');
  const sh = W.QCashbox.openShift(83);
  ok(sh && sh.id, '8) وردية اتفتحت بافتتاحي 83 (مبيعات قبل الفتح ما تتضاعفش)');
  const empty = W.QCashbox.closeShift('', '');
  ok(!empty.ok, '8) قفل فارغ مرفوض (مش صفر)');
  const spaces = W.QCashbox.closeShift('   ', '');
  ok(!spaces.ok, '8) قفل مسافات مرفوض');
  const closed = W.QCashbox.closeShift(83, '');
  ok(closed.ok, '8) قفل بمعدود 83');
  eq(closed.expected, 83, '8) المتوقع 83 لا 166');
  eq(closed.diff, 0, '8) الفرق صفر');
  ok(closed.shift.snapshot && closed.shift.snapshot.expected === 83, '8) snapshot الإقفال محفوظة');
  W.QCashbox.addMove('مبيعات كاش', 10, 'بيع بعد القفل', { tag: 'after-close-10', account: 'درج' });
  eq(e.drawer(), 93, '8) الدرج بقى 93 بعد حركة لاحقة');
  const math = W.QCashbox.shiftMath(W.QCashbox.load(), closed.shift);
  eq(math.expected, 83, '8) snapshot ما اتحركتش بالحركة اللاحقة');
  /* 22:30 UTC = 00:30 القاهرة اليوم اللي بعده (شتاء UTC+2) */
  const mv = { id: 'MV-CAIRO', ts: '2026-12-23T22:30:00.000Z', type: 'مبيعات كاش',
    amount: 5, reason: 'بيع بعد نص الليل', account: 'درج', tag: 'cairo-5' };
  const p = W.QCashbox.load(); p.moves.unshift(mv); W.QStore.setKv('cashbox', p);
  eq(W.QCashbox.dayKey(mv.ts), '2026-12-24', '8) يوم الحركة Cairo 24 مش UTC 23');
  ok(W.QCashbox.dayMoves(W.QCashbox.load(), '2026-12-24').some(m => m.id === 'MV-CAIRO'),
    '8) حركة 00:30 قاهرة في يوم 24');
  ok(!W.QCashbox.dayMoves(W.QCashbox.load(), '2026-12-23').some(m => m.id === 'MV-CAIRO'),
    '8) ومش في يوم 23');
  eq(W.QInvoices.localDay(mv.ts), '2026-12-24', '8) يوم الفاتورة المحلي Cairo نفسه');
}

console.log((fail ? '✗ ' : '✓ ') + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
