/* قبول Beta a31b — دفع مورد موحد + مباني المحل (بيانات اصطناعية فقط).
   Node: TZ=Africa/Cairo node test__beta-supplier-buildings.js
   الأرقام الحاسمة: درج 1000 ومستحق 400، قسط 200 نفس المحاولة مرتين =
   مستحق 200 ودرج 800 وحركة واحدة، وقسط جديد مساوٍ 200 = مستحق 0
   ودرج 600 وحركة تانية واحدة. نفس الباب من الدفتر والمشتريات وPro. */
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
    matchMedia: () => ({ matches: false }),
    QStore: { kv: k => { const v = localStorage.getItem('qarar2.kv.' + k); return v ? JSON.parse(v) : null; },
      setKv: (k, v) => { localStorage.setItem('qarar2.kv.' + k, JSON.stringify(v)); return true; } },
    QD: { load: () => { const v = localStorage.getItem('qarar2.data.v1');
        return v ? JSON.parse(v) : { items: [], orders: [], suppliers: [], customers: [], expenses: [], projects: [], team: [], branches: [] }; },
      save: d => { localStorage.setItem('qarar2.data.v1', JSON.stringify(d)); return true; } },
    QDay: { iso: d => localDay(d == null ? Date.now() : d), local: d => localDay(d) },
    QSec: { me: () => ({ name: 'تجريبي', role: 'owner', key: 'o1' }), can: () => true,
      audit: () => {}, guard: () => ({ ok: true }) },
    QUI: { toast: () => {}, closeAll: () => {}, modal: () => ({ close() {} }),
      dateField: id => '<input id="' + id + '">', bindDate: () => {}, dateValue: () => localDay(Date.now()) },
    QAr: { date: v => String(v), dateTime: v => String(v) },
    __qarar2: { go: () => {} }
  };
  window.window = window;
  const elStub = () => ({ style: {}, classList: { add() {}, toggle() {}, remove() {} }, setAttribute() {},
    appendChild() {}, querySelectorAll: () => [], querySelector: () => null, closest: () => null });
  const document = { readyState: 'complete', addEventListener: () => {},
    getElementById: () => null, querySelectorAll: () => [], querySelector: () => null,
    createElement: elStub, createTextNode: t => ({ textContent: t }),
    head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } } };
  const ctx = vm.createContext({ window, document, localStorage, console, setTimeout, clearTimeout,
    Date, Math, JSON, Intl, navigator: {}, location: { hash: '' }, alert: () => {}, confirm: () => true });
  for (const f of ['js__cashbox.js', 'js__crm.js', 'js__purchasing.js', 'js__purchase-pro.js', 'js__buildings.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, f), 'utf8'), ctx, { filename: f });
  const W = window;
  return { W, store,
    drawer: () => W.QCashbox.drawer(W.QCashbox.load()),
    bank: () => W.QCashbox.bank(W.QCashbox.load()),
    wallet: () => W.QCashbox.wallet(W.QCashbox.load()),
    moves: () => W.QCashbox.load().moves,
    supMoves: () => W.QCashbox.load().moves.filter(m => m.type === 'دفع مورد') };
}
function seedDrawer(e, amt) {
  const r = e.W.QCashbox.addMove('رصيد افتتاحي', amt, 'افتتاحي تجريبي', { tag: 'opening-drawer', account: 'درج' });
  ok(r.ok, 'seed درج ' + amt);
}
function makeSupplier(e, name, opening) {
  const r = e.W.QCRM.saveSupplier({ name, opening: opening || 0 });
  ok(r.ok, 'مورد ' + name);
  return r.id;
}

/* ===== 1) دفتر المورد: 400 مستحق، درج 1000، قسطا 200 ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sid = makeSupplier(e, 'مورد تجريبي أ', 400);
  eq(W.QCRM.supplier(sid).balance, 400, '1) مستحق 400');
  eq(e.drawer(), 1000, '1) درج 1000');
  const before = e.moves().length;
  const r1 = W.QCRM.supplierPay({ partyId: sid, amount: 200, method: 'كاش', idemKey: 'att-1' });
  ok(r1.ok && !r1.duplicate, '1) قسط أول 200');
  const r1b = W.QCRM.supplierPay({ partyId: sid, amount: 200, method: 'كاش', idemKey: 'att-1' });
  ok(r1b.ok && r1b.duplicate, '1) نفس المحاولة duplicate');
  eq(W.QCRM.supplier(sid).balance, 200, '1) مستحق 200 بعد القسط الأول والتكرار');
  eq(e.drawer(), 800, '1) درج 800');
  eq(e.moves().length, before + 1, '1) حركة خزنة واحدة بس');
  eq(e.supMoves().length, 1, '1) حركة «دفع مورد» واحدة');
  const r2 = W.QCRM.supplierPay({ partyId: sid, amount: 200, method: 'كاش', idemKey: 'att-2' });
  ok(r2.ok && !r2.duplicate, '1) قسط جديد مساوٍ 200 بمفتاح جديد يعدي');
  eq(W.QCRM.supplier(sid).balance, 0, '1) مستحق 0');
  eq(e.drawer(), 600, '1) درج 600');
  eq(e.moves().length, before + 2, '1) حركتين بس إجمالًا');
}

/* ===== 2) وسائل: تحويل بنك، فودافون محفظة، شيك pending، خارج درج ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  W.QCashbox.addMove('رصيد افتتاحي', 500, 'بنك تجريبي', { tag: 'opening-bank', account: 'بنك' });
  W.QCashbox.addMove('محفظة', 300, 'محفظة تجريبية', { tag: 'opening-wallet', account: 'محفظة' });
  const sid = makeSupplier(e, 'مورد تجريبي ب', 1000);
  let r = W.QCRM.supplierPay({ partyId: sid, amount: 100, method: 'تحويل بنكي', idemKey: 'b-1' });
  ok(r.ok, '2) تحويل 100');
  eq(e.bank(), 400, '2) بنك 500←400'); eq(e.drawer(), 1000, '2) درج ثابت مع التحويل');
  r = W.QCRM.supplierPay({ partyId: sid, amount: 50, method: 'فودافون كاش', idemKey: 'b-2' });
  ok(r.ok, '2) فودافون 50');
  eq(e.wallet(), 250, '2) محفظة 300←250'); eq(e.drawer(), 1000, '2) درج ثابت مع المحفظة');
  const mvBefore = e.moves().length;
  r = W.QCRM.supplierPay({ partyId: sid, amount: 70, method: 'شيك', idemKey: 'b-3' });
  ok(r.ok && r.treasury === 'cheque-pending', '2) شيك pending');
  eq(e.moves().length, mvBefore, '2) شيك بلا حركة خزنة');
  eq(e.bank(), 400, '2) بنك ثابت مع الشيك');
  r = W.QCRM.supplierPay({ partyId: sid, amount: 30, method: 'كاش', cashOutside: true, idemKey: 'b-4' });
  ok(!r.ok, '2) خارج درج بلا سبب مرفوض');
  r = W.QCRM.supplierPay({ partyId: sid, amount: 30, method: 'كاش', cashOutside: true,
    outsideReason: 'اتدفع من جيب المالك', idemKey: 'b-4' });
  ok(r.ok && r.treasury === 'outside', '2) خارج درج بسبب مقبول');
  eq(e.drawer(), 1000, '2) درج ثابت خارج الدرج');
  eq(W.QCRM.supplier(sid).balance, 750, '2) مستحق 1000−100−50−70−30=750');
}

/* ===== 3) مقدمة 50 عند مستحق 0 واستهلاكها قدام مستحق 80 ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sid = makeSupplier(e, 'مورد تجريبي ج', 0);
  let r = W.QCRM.addPayment({ party: 'supplier', partyId: sid, amount: 50, method: 'كاش', idemKey: 'c-1' });
  ok(!r.ok && r.needConfirm, '3) مقدمة من غير تأكيد = needConfirm داخل التطبيق');
  eq(e.drawer(), 1000, '3) درج ما اتحركش قبل التأكيد');
  r = W.QCRM.supplierPay({ partyId: sid, amount: 50, method: 'كاش', idemKey: 'c-1' });
  ok(r.ok, '3) مقدمة 50 بعد التأكيد');
  eq(W.QCRM.supplier(sid).balance, -50, '3) رصيد −50 مقدمة');
  eq(e.drawer(), 950, '3) درج 1000←950');
  eq(e.supMoves().length, 1, '3) حركة مقدمة واحدة');
  const mvBefore = e.moves().length;
  r = W.QCRM.addCharge({ party: 'supplier', partyId: sid, amount: 80, note: 'فاتورة تجريبية' });
  ok(r.ok, '3) مستحق لاحق 80');
  eq(W.QCRM.supplier(sid).balance, 30, '3) المقدمة اتستهلكت: باقي مستحق 30');
  eq(e.moves().length, mvBefore, '3) الاستهلاك بلا حركة فلوس جديدة');
  eq(e.drawer(), 950, '3) درج ثابت وقت الاستهلاك');
}

/* ===== 4) Purchases Pro: نفس الباب، محاولة مكررة، قسط مساوٍ بتأكيد ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sup = W.QPurchasePro.addSupplier({ name: 'مورد برو تجريبي', opening: 400 });
  ok(sup.ok, '4) مورد Pro');
  const sid = sup.id || (sup.supplier && sup.supplier.id);
  ok(!!sid, '4) كود مورد Pro');
  let r = W.QPurchasePro.addPayment({ supplierId: sid, amount: 200, method: 'نقدي', idemKey: 'pro-att-1' });
  ok(r.ok, '4) دفعة Pro 200');
  eq(e.drawer(), 800, '4) درج 1000←800 من Pro');
  r = W.QPurchasePro.addPayment({ supplierId: sid, amount: 200, method: 'نقدي', idemKey: 'pro-att-1' });
  ok(r.ok && r.duplicate, '4) نفس محاولة Pro duplicate');
  eq(e.drawer(), 800, '4) درج ثابت مع تكرار المحاولة');
  eq(e.supMoves().length, 1, '4) حركة دفع مورد واحدة');
  r = W.QPurchasePro.addPayment({ supplierId: sid, amount: 200, method: 'نقدي' });
  ok(!r.ok && r.needConfirm, '4) قسط مساوٍ بلا تأكيد = needConfirm لا confirm أصلي');
  eq(e.drawer(), 800, '4) درج ثابت قبل تأكيد القسط');
  r = W.QPurchasePro.addPayment({ supplierId: sid, amount: 200, method: 'نقدي', confirmNew: true });
  ok(r.ok, '4) قسط مساوٍ بعد تأكيد داخل التطبيق');
  eq(e.drawer(), 600, '4) درج 800←600');
  eq(e.supMoves().length, 2, '4) حركتين دفع مورد بس');
}

/* ===== 5) المشتريات paySupplier: نفس الباب مرة واحدة ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const p = W.QPurchasing.load();
  p.suppliers.push({ id: 'SUP-T1', name: 'مورد مشتريات تجريبي', creditDays: 30 });
  p.invoices.push({ id: 'INV-T1', no: 'QA-1', supplierId: 'SUP-T1', poId: null,
    lines: [{ name: 'صنف', qty: 4, price: 100 }], amount: 400, issued: localDay(Date.now()),
    due: localDay(Date.now()), cancelled: null });
  W.QPurchasing.save(p);
  let r = W.QPurchasing.paySupplier('SUP-T1', 200, 'كاش', null, 'purch-att-1');
  ok(r.ok, '5) دفعة مشتريات 200');
  eq(e.drawer(), 800, '5) درج 1000←800 من المشتريات');
  eq(r.allocated, 200, '5) مخصص 200 على الفاتورة');
  r = W.QPurchasing.paySupplier('SUP-T1', 200, 'كاش', null, 'purch-att-1');
  ok(r.ok && r.duplicate, '5) نفس opKey duplicate');
  eq(e.drawer(), 800, '5) درج ثابت مع التكرار');
  r = W.QPurchasing.paySupplier('SUP-T1', 200, 'كاش', null, 'purch-att-2');
  ok(r.ok, '5) قسط تانٍ 200');
  eq(e.drawer(), 600, '5) درج 800←600');
  eq(e.supMoves().length, 2, '5) حركتين دفع مورد بس عبر المشتريات');
  const rec = W.QCRM.supplierReconcile('مورد مشتريات تجريبي');
  ok(rec && rec.crmBalance === -400, '5) مطابقة: دفتر CRM شايف دفعات 400 مقدمة قدام فواتير وحدة تانية (تحذير مصادر متوازية)');
}

/* ===== 6) مباني: فارغة صادقة، طبيعية، تنبيه، اختيار وتفاصيل ===== */
{
  const e = makeEnv(), W = e.W;
  let st = W.QBuildings.stateFromData({});
  ok(st.empty && st.buildings.length === 0, '6) بلا بيانات = فارغة بلا مبانٍ مخترعة');
  let html = W.QBuildings.renderHTML(st);
  ok(html.includes('المبنى هادي لسه') && html.includes('ابدأ من هنا') && html.includes('qb-complex'), '6) مبنى كبير هادئ فارغ بخطوة إدخال');
  st = W.QBuildings.stateFromData({
    branches: [{ id: 'BR-01', name: 'الفرع الرئيسي', city: 'الجيزة' }],
    items: [{ name: 'أ', stock: 10, min: 2, cost: 5 }, { name: 'ب', stock: 8, min: 2, cost: 5 }],
    drawer: 600, bank: 400, wallet: 250, salesToday: 900,
    supplierDue: 0, supplierAdvance: 0, openPOs: 0, purchasingOpen: 0, pendingSync: 0 });
  ok(!st.empty && st.buildings.length >= 4, '6) مبانٍ طبيعية من بيانات حقيقية');
  ok(st.buildings.every(b => b.status === 'ok'), '6) كلها تمام في الحالة الطبيعية');
  html = W.QBuildings.renderHTML(st);
  ok(html.includes('مبنى المحل') && html.includes('qb-complex') && html.includes('qb-zone') && html.includes('الاستلام') && html.includes('aria-label') && html.includes('قائمة نصية'),
    '6) مجمع كبير واحد + مناطق ضغط + تسميات وصول + بديل نصي');
  ok(html.includes('درج') && html.includes('600'), '6) قسم الكاشير شايل رقم الدرج الحقيقي');
  st = W.QBuildings.stateFromData({
    branches: [{ id: 'BR-01', name: 'الفرع الرئيسي' }],
    items: [{ name: 'أ', stock: 0, min: 2, cost: 5 }, { name: 'ب', stock: 1, min: 5, cost: 5 }],
    drawer: -20, bank: 0, wallet: 0, supplierDue: 400, purchasingOpen: 400, openPOs: 2, pendingSync: 3 });
  const wh = st.buildings.filter(b => b.id === 'warehouse')[0];
  ok(wh && wh.status === 'danger' && wh.badge.includes('نفد'), '6) مخزن تنبيه نفد');
  const supB = st.buildings.filter(b => b.id === 'suppliers')[0];
  ok(supB && supB.status === 'warn' && supB.detail.join(' ').includes('ما يتحسبش مرتين'),
    '6) موردين: مستحق + تحذير مطابقة مصادر متوازية');
  W.QBuildings.select('warehouse');
  html = W.QBuildings.renderHTML(st);
  ok(html.includes('قيمة المخزون بالتكلفة') && html.includes('شوف النواقص'),
    '6) اختيار مبنى يعرض تفاصيله الحقيقية وإجراءه');
  ok(!/undefined|NaN/.test(html), '6) مفيش undefined/NaN في المشهد');
}

console.log('\nbeta-supplier-buildings: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
