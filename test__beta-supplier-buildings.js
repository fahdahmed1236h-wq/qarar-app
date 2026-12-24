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
    Date, Math, JSON, Intl, performance, navigator: {}, location: { hash: '' }, alert: () => {}, confirm: () => true });
  for (const f of ['js__cashbox.js', 'js__crm.js', 'js__purchasing.js', 'js__purchase-pro.js', 'js__retail.js', 'js__specialty.js', 'js__building-catalog.js', 'js__buildings.js', 'js__plan.js'])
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

/* ===== 5ب) توحيد دفتر CRM × Purchases Pro (عيب a33: 400 قدام 0) ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sid = makeSupplier(e, 'مورد موحّد تجريبي', 400);
  eq(W.QCRM.supplier(sid).balance, 400, '5ب) دفتر CRM مستحق 400');
  eq(W.QPurchasePro.payableOf(sid), 400, '5ب) Purchases Pro شايف نفس 400 لا صفر');
  eq(W.QPurchasePro.advanceOf(sid), 0, '5ب) مقدمة Pro صفر قبل الدفع');
  eq(W.QPurchasePro.netOf(sid), 400, '5ب) صافي Pro الموحّد 400');
  let r = W.QCRM.supplierPay({ partyId: sid, amount: 200, method: 'كاش', idemKey: 'uni-1' });
  ok(r.ok, '5ب) قسط أول 200 من الدفتر');
  eq(W.QCRM.supplier(sid).balance, 200, '5ب) دفتر 200 بعد القسط الأول');
  eq(W.QPurchasePro.payableOf(sid), 200, '5ب) Pro 200 بعد دفع الدفتر');
  eq(e.drawer(), 800, '5ب) درج 800');
  r = W.QPurchasePro.addPayment({ supplierId: sid, amount: 200, method: 'نقدي', idemKey: 'uni-2' });
  ok(r.ok, '5ب) قسط تانٍ مساوٍ 200 من Pro');
  eq(W.QCRM.supplier(sid).balance, 0, '5ب) دفتر 0 بعد القسطين');
  eq(W.QPurchasePro.payableOf(sid), 0, '5ب) Pro مستحق 0');
  eq(W.QPurchasePro.advanceOf(sid), 0, '5ب) Pro مقدمة 0 لا شرطة مضللة');
  eq(W.QPurchasePro.netOf(sid), 0, '5ب) صافي موحّد 0');
  eq(e.drawer(), 600, '5ب) درج 1000←600');
  eq(e.supMoves().length, 2, '5ب) حركتا دفع مورد فقط');
  const rec = W.QCRM.supplierReconcile(sid);
  ok(rec && rec.crmBalance === 0 && rec.proOpen === 0 && rec.unifiedNet === 0 && rec.advance === 0,
    '5ب) مطابقة CRM/Pro كلها صفر');
  const st = W.QBuildings.collect();
  const supply = st.buildings.filter(b => b.detail.join(' ').includes('مستحق الموردين الموحّد'))[0];
  ok(supply && supply.detail.join(' ').includes('0') && !supply.badge.includes('400'),
    '5ب) مبنى التوريد/الرئيسية لا يعرض 400 قديمة');
}
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sid = makeSupplier(e, 'مورد مقدمة موحّدة', 0);
  let r = W.QCRM.supplierPay({ partyId: sid, amount: 50, method: 'كاش', idemKey: 'uni-adv-1' });
  ok(r.ok, '5ب) مقدمة 50 من الدفتر');
  eq(W.QCRM.supplier(sid).balance, -50, '5ب) دفتر −50 مقدمة');
  eq(W.QPurchasePro.payableOf(sid), 0, '5ب) Pro مستحق 0 مع المقدمة');
  eq(W.QPurchasePro.advanceOf(sid), 50, '5ب) Pro شايف مقدمة 50 لا شرطة');
  eq(W.QPurchasePro.netOf(sid), -50, '5ب) صافي Pro −50');
  r = W.QCRM.addCharge({ party: 'supplier', partyId: sid, amount: 80, note: 'مستحق تجريبي' });
  ok(r.ok, '5ب) مستحق دفتر 80 بعد المقدمة');
  eq(W.QCRM.supplier(sid).balance, 30, '5ب) دفتر 30 بعد استهلاك المقدمة');
  eq(W.QPurchasePro.payableOf(sid), 30, '5ب) Pro 30 بعد تسوية الدفتر');
  eq(W.QPurchasePro.advanceOf(sid), 0, '5ب) مقدمة Pro استُهلكت');
  eq(e.drawer(), 950, '5ب) درج تحرك بالمقدمة فقط');
}
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const item = W.QPurchasePro.addItem({ name: 'صنف استلام موحّد', stock: 0, cost: 100, price: 150 });
  ok(item.ok, '5ب) صنف لاستلام Pro');
  const sup = W.QPurchasePro.addSupplier({ name: 'مورد استلام Pro', opening: 0 });
  const sid = sup.supplier.id;
  const po = W.QPurchasePro.createPO({ supplierId: sid,
    lines: [{ itemId: item.item.id, qty: 4, cost: 100 }] });
  ok(po.ok, '5ب) أمر شراء Pro 400');
  const rc = W.QPurchasePro.receivePO(po.po.id,
    { lines: [{ itemId: item.item.id, qty: 4 }], opKey: 'uni-rc-1' });
  ok(rc.ok, '5ب) استلام Pro 400');
  eq(W.QCRM.supplier(sid).balance, 0, '5ب) دفتر CRM وحده صفر قبل أي تسوية');
  eq(W.QPurchasePro.payableOf(sid), 400, '5ب) استلام Pro لا يختفي: مستحق 400');
  eq(W.QPurchasePro.netOf(sid), 400, '5ب) صافي موحّد يشمل استلام Pro');
  const rec = W.QCRM.supplierReconcile(sid);
  ok(rec && rec.unifiedNet === 400 && rec.proOpen === 400,
    '5ب) مطابقة تعرض الصافي الموحّد 400');
  let r = W.QCRM.supplierPay({ partyId: sid, amount: 200, method: 'كاش', idemKey: 'uni-rc-pay-1' });
  ok(r.ok, '5ب) دفع 200 من الدفتر قدام استلام Pro');
  eq(W.QPurchasePro.payableOf(sid), 200, '5ب) Pro ينقص لدفع الدفتر: 200');
  r = W.QPurchasePro.addPayment({ supplierId: sid, amount: 200, method: 'نقدي', idemKey: 'uni-rc-pay-2' });
  ok(r.ok, '5ب) دفع 200 تانٍ من Pro');
  eq(W.QPurchasePro.payableOf(sid), 0, '5ب) استلام Pro مسدد بالكامل');
  eq(W.QPurchasePro.advanceOf(sid), 0, '5ب) لا مقدمة وهمية بعد سداد الاستلام');
  eq(e.drawer(), 600, '5ب) درج 600 بعد سداد الاستلام');
  eq(e.supMoves().length, 2, '5ب) حركتا خزنة فقط لسداد الاستلام');
}

/* ===== 6) مباني: فارغة صادقة، طبيعية، تنبيه، اختيار وتفاصيل ===== */
{
  const e = makeEnv(), W = e.W;
  let st = W.QBuildings.stateFromData({});
  ok(st.empty && st.buildings.length === 0, '6) بلا بيانات = فارغة بلا مبانٍ مخترعة');
  let html = W.QBuildings.renderHTML(st);
  ok(html.includes('المبنى هادي لسه') && html.includes('افتح كتالوج') && html.includes('qb-complex'), '6) مبنى كبير هادئ فارغ بخطوة إدخال');
  st = W.QBuildings.stateFromData({
    branches: [{ id: 'BR-01', name: 'الفرع الرئيسي', city: 'الجيزة' }],
    items: [{ name: 'أ', stock: 10, min: 2, cost: 5 }, { name: 'ب', stock: 8, min: 2, cost: 5 }],
    drawer: 600, bank: 400, wallet: 250, salesToday: 900,
    supplierDue: 0, supplierAdvance: 0, openPOs: 0, purchasingOpen: 0, pendingSync: 0 });
  ok(!st.empty && st.buildings.length >= 4, '6) مبانٍ طبيعية من بيانات حقيقية');
  ok(st.buildings.every(b => b.status === 'ok'), '6) كلها تمام في الحالة الطبيعية');
  html = W.QBuildings.renderHTML(st);
  ok(html.includes('مبنى السوبر ماركت') && html.includes('qb-complex') && html.includes('qb-zone') && html.includes('الاستلام') && html.includes('aria-label') && html.includes('قائمة نصية'),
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

/* ===== 7) مبنى حسب التخصص + كتالوج واسع: تبدل وحفظ وبحث وإضافة ===== */
{
  const e = makeEnv(), W = e.W, Cat = W.QBuildingCatalog;
  ok(!!Cat, '7) كتالوج المبنى محمّل');
  const specs = Object.keys(W.QBuildings.PROFILES);
  eq(specs.length, 13, '7) 13 تخصصًا بمبنى مختلف');
  let totalEntries = 0, totalCats = 0;
  for (const id of specs) {
    const c = Cat.counts(id); totalEntries += c.entries; totalCats += c.categories;
    ok(c.categories >= 6 && c.entries >= 60, '7) كتالوج واسع ' + id + ' فئات ' + c.categories + ' أصناف ' + c.entries);
    const st = W.QBuildings.stateFromData({ specialty: id, shopName: 'تجريبي',
      items: [{ name: 'صنف حقيقي ' + id, stock: 3, min: 5, cost: 10, cat: 'عام' }],
      drawer: 500, bank: 0, wallet: 0, supplierDue: 0, openPOs: 0, pendingSync: 0,
      appointmentsToday: id === 'clinic' ? 7 : undefined, queueToday: id === 'clinic' ? 2 : 0 });
    ok(st.specialty === id && st.buildings.length >= 6, '7) أقسام مبنى ' + id);
    const html = W.QBuildings.renderHTML(st, { full: true });
    ok(html.includes(W.QBuildings.PROFILES[id].title) && html.includes('data-qb-spec') &&
      html.includes('كتالوج بداية') && html.includes('أمثلة للبدء') && !/undefined|NaN/.test(html),
      '7) عرض مبنى وكتالوج ' + id);
  }
  ok(totalEntries >= 1200 && totalCats >= 120, '7) إجمالي الكتالوج واسع: ' + totalCats + ' فئة، ' + totalEntries + ' صنف/خدمة');
  // اختلاف حقيقي لا لون فقط: أقسام العيادة غير السوبر ماركت غير المصنع
  const names = id => W.QBuildings.stateFromData({ specialty: id, shopName: 'س', items: [{ name: 'أ', stock: 1, cost: 1 }], drawer: 1 })
    .buildings.map(b => b.name).join('|');
  ok(names('clinic').includes('غرف الكشف') && names('clinic').includes('المواعيد والطابور'), '7) عيادة: غرف كشف ومواعيد');
  ok(names('grocery').includes('المخزن والثلاجات') && names('grocery').includes('الكاشير'), '7) سوبر ماركت: مخزن وثلاجات وكاشير');
  ok(names('dairy').includes('خطوط الإنتاج') && names('dairy').includes('الجودة'), '7) مصنع: خطوط وجودة');
  ok(names('clinic') !== names('grocery') && names('dairy') !== names('restaurant'), '7) الأقسام مختلفة فعلًا بين التخصصات');
  // أصناف حقيقية في inspector + أمثلة موسومة عند غياب البيانات
  let st = W.QBuildings.stateFromData({ specialty: 'clinic', shopName: 'عيادة تجريبية',
    items: [{ name: 'قفازات نتريل', stock: 0, min: 10, cost: 5, cat: 'مستلزمات' },
            { name: 'شاش معقم', stock: 40, min: 5, cost: 2, cat: 'مستلزمات' }],
    appointmentsToday: 7, queueToday: 2, drawer: 300 });
  const exam = st.buildings.filter(b => b.key === 'exam')[0];
  ok(exam && exam.status === 'danger' && exam.items.some(i => i.name === 'قفازات نتريل' && i.flag.includes('نفد')),
    '7) عيادة: مستلزم حقيقي نافد ظاهر بتنبيه في قسمه');
  const appt = st.buildings.filter(b => b.key === 'appointments')[0];
  ok(appt && appt.badge.includes('7 موعد'), '7) عيادة: مواعيد اليوم وطابور بالأعداد فقط');
  st = W.QBuildings.stateFromData({ specialty: 'pharmacy' });
  ok(st.empty && st.catalog.entries >= 60, '7) فارغ صادق مع كتالوج أمثلة بلا مخزون وهمي');
  let html = W.QBuildings.renderHTML(st, { full: true });
  ok(html.includes('مبنى الصيدلية') && html.includes('مش مخزون') && html.includes('data-qb-search'),
    '7) فارغ: مبنى تخصصه وكتالوج بحث موسوم');
  // بحث وفلترة وعرض تدريجي
  let res = Cat.search('grocery', 'لبن', '', 30, 0);
  ok(res.total >= 4 && res.items.every(x => (x.name + x.cat).includes('لبن') || x.cat.includes('ألبان')), '7) بحث عربي لبن');
  res = Cat.search('clinic', 'قفازات', '', 30, 0);
  ok(res.total >= 2, '7) بحث عيادة قفازات');
  res = Cat.search('clothing', '', 'رجالي صيفي', 10, 0);
  ok(res.total === 30 && res.items.length === 10 && res.hasMore, '7) فلترة فئة + عرض تدريجي بمقاسات');
  res = Cat.search('grocery', '', '', 30, 0);
  ok(res.items.length === 30 && res.hasMore && res.total >= 150, '7) لا رسم لكل الأصناف دفعة واحدة');
  W.QBuildings._setCatalogUI('قفازات', '', 30);
  ok(W.QBuildings.catalogRowsHTML('clinic').includes('قفازات'), '7) صفوف كتالوج بحثية في الواجهة');
  W.QBuildings._setCatalogUI('', '', 30);
  // حفظ اختيار التخصص والتبدل الفوري
  W.QBuildings.setSpecialty('clinic');
  eq(W.QBuildings.currentSpecialty(), 'clinic', '7) اختيار العيادة محفوظ');
  eq(W.QSpecialty.loadState().selected, 'clinic', '7) محفوظ في نظام التخصصات نفسه');
  ok(W.QSpecialty.SPECIALTIES.some(s => s.id === 'clinic'), '7) عيادة تخصص رسمي آمن بلا تشخيص');
  W.QBuildings.setSpecialty('grocery');
  eq(W.QBuildings.currentSpecialty(), 'grocery', '7) رجوع للسوبر ماركت محفوظ');
  // إضافة من الكتالوج للمخزون بكمية المستخدم، ورفض التكرار
  const entry = Cat.search('grocery', 'أرز مصري', '', 5, 0).items[0];
  const add1 = W.QBuildings.addFromCatalog(entry.key, 25);
  ok(add1.ok && add1.item.stock === 25 && add1.item.cat === entry.cat, '7) إضافة كتالوج للمخزون بكمية 25 وفئته');
  const add2 = W.QBuildings.addFromCatalog(entry.key, 5);
  ok(!add2.ok, '7) إضافة مكررة مرفوضة بلا ازدواج مخزون');
  const zero = Cat.search('clinic', 'شاش معقم', '', 5, 0).items[0];
  const add0 = W.QBuildings.addFromCatalog(zero.key, 0);
  ok(add0.ok && add0.item.stock === 0, '7) إضافة بكمية صفر لا تصنع مخزونًا وهميًا');
}

/* ===== 8) DIOS الذهبي الدائم: 20 / 32→18 / 180 / 320 ===== */
{
  const e = makeEnv(), W = e.W;
  ok(!!(W.QPlan && W.QPlan.analyze), '8) QPlan.analyze محمّل');
  const res = W.QPlan.analyze([
    { name: 'صنف ذهبي تجريبي', stock: 2, sold: 60, lead: 3, expiryDays: 10,
      cost: 10, price: 15, supplier: 'مورد ذهبي تجريبي' }
  ], 500, 30);
  const row = res.plan && res.plan[0];
  ok(!!row, '8) خطة DIOS فيها بند');
  eq(row && row.reorderPoint, 20, '8) نقطة إعادة الطلب 20');
  eq(row && row.needBeforeCaps, 32, '8) الاحتياج قبل سقف الصلاحية 32');
  eq(row && row.expiryCap, 18, '8) سقف الصلاحية 18');
  eq(row && row.qty, 18, '8) الكمية المقترحة 18');
  eq(row && row.cost, 180, '8) تكلفة الشراء 180');
  eq(res.totalCost, 180, '8) إجمالي الخطة 180');
  eq(res.cashLeft, 320, '8) المتبقي من 500 هو 320');
  eq(row && row.coverBefore, 1, '8) التغطية قبل الشراء يوم');
  eq(row && row.coverAfter, 10, '8) التغطية بعد الشراء 10 أيام');
  ok(row && row.cappedByExpiry && row.reason.includes('سقف الصلاحية') &&
     row.reason.includes('32') && row.reason.includes('18') &&
     row.reason.includes('بعد 3 يوم'),
     '8) السبب يشرح سقف الصلاحية والوصول بعد 3 أيام');
}

console.log('\nbeta-supplier-buildings: ' + pass + ' pass, ' + fail + ' fail');
process.exit(fail ? 1 : 0);
