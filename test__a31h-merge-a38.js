/* قبول a31g — عيبا a37 + تحميل كسول (بيانات اصطناعية فقط).
   Node: TZ=Africa/Cairo node test__a31g-search-pay-lazy.js
   1) البحث بالاسم الكامل «مشتريات برو» يرجع الشاشة نفسها مش صفر.
   2) مستحق 150 ودفعة 200 = 150 سداد مستحق + 50 مقدمة في الحوار
      والتنفيذ والرصيد والخزنة، وقسطا 200+200 على 400 يفضلوا درج 600.
   3) وحدات تقيلة (DIOS/أجهزة/ضرائب/…) بره index وفي lazy-groups،
      وplaceholder الـroute الثابت brain بيشتغل، وحجم أول تحميل نزل. */
'use strict';
process.env.TZ = 'Africa/Cairo';
const fs = require('fs'), vm = require('vm'), path = require('path'), zlib = require('zlib');
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('✗ ' + n); } }
function eq(a, b, n) { ok(a === b, n + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
const pad = n => String(n).padStart(2, '0');
const localDay = d => { const x = new Date(d); return x.getFullYear() + '-' + pad(x.getMonth() + 1) + '-' + pad(x.getDate()); };
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');

function makeEnv() {
  const store = new Map();
  const localStorage = {
    getItem: k => store.has(k) ? store.get(k) : null,
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: k => store.delete(k)
  };
  const registered = {};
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
    QShell: {
      registerScreen: (id, opt) => { registered[id] = Object.assign({ id }, opt); return true; },
      screens: () => Object.keys(registered),
      screenList: () => Object.keys(registered).map(k => ({
        id: k, label: registered[k].label, group: registered[k].group,
        aliases: registered[k].aliases || [] })),
      go: () => {}
    },
    __qarar2: { go: () => {} }
  };
  window.window = window;
  const elStub = () => ({ style: {}, classList: { add() {}, toggle() {}, remove() {} }, setAttribute() {},
    appendChild() {}, querySelectorAll: () => [], querySelector: () => null, closest: () => null,
    addEventListener: () => {} });
  const byId = {};
  const document = { readyState: 'complete', addEventListener: () => {},
    getElementById: id => byId[id] || (byId[id] = elStub()), querySelectorAll: () => [], querySelector: () => null,
    createElement: elStub, createTextNode: t => ({ textContent: t }),
    head: { appendChild() {} }, body: { appendChild() {}, classList: { add() {}, remove() {} } } };
  const ctx = vm.createContext({ window, document, localStorage, console, setTimeout, clearTimeout,
    Date, Math, JSON, Intl, performance, navigator: {}, location: { hash: '' }, alert: () => {}, confirm: () => true });
  for (const f of ['js__cashbox.js', 'js__crm.js', 'js__purchasing.js', 'js__purchase-pro.js', 'js__search-pro.js'])
    vm.runInContext(read(f), ctx, { filename: f });
  const W = window;
  return { W, registered,
    drawer: () => W.QCashbox.drawer(W.QCashbox.load()),
    supMoves: () => W.QCashbox.load().moves.filter(m => m.type === 'دفع مورد') };
}
function seedDrawer(e, amt) {
  const r = e.W.QCashbox.addMove('رصيد افتتاحي', amt, 'افتتاحي تجريبي', { tag: 'opening-drawer', account: 'درج' });
  ok(r.ok, 'seed درج ' + amt);
}


/* ===== قبول دمج a31g + a38 (بيانات اصطناعية فقط) =====
   Node: TZ=Africa/Cairo node test__a31h-merge-a38.js
   1) بصمة واحدة beta-20261224-a31h-merge-a38 وindex معياري مش bundle a38.
   2) تحذير رصيد البنك السالب المنقول من a38 بيظهر وبيختفي بعد التسجيل.
   3) مرادفات بحث القائمة المنقولة من a38 مربوطة في hay البحث.
   4) مستحق افتتاحي 400 رقم واحد في CRM والمشتريات ومشتريات برو (لا ازدواج)،
      وتقسيم 150+50 وقسطا 200 لسه شغالين بعد الدمج. */
{
  const fp = 'beta-20261224-a31h-merge-a38';
  const index = read('index.html'), sw = read('sw.js'), ver = read('js__version.js'), lazy = read('js__lazy-groups.js');
  ok(ver.includes("id: '" + fp + "'"), '1) QBUILD بصمة الدمج');
  ok(index.includes('js__version.js?v=' + fp), '1) index مربوط ببصمة الدمج');
  ok(sw.includes(fp) && lazy.includes(fp), '1) sw وlazy-groups بنفس البصمة');
  ok(!/qarar-a3[3-8]-(core|more)\.js/.test(index), '1) index ما بيحمّلش bundle a33-a38 القديم');
  ok(!index.includes('beta-20261224-a31g'), '1) مفيش بصمة a31g قديمة في index');
}
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const out = W.QCashbox.addMove('مصروف', 200, 'مصروف بنكي تجريبي', { account: 'بنك' });
  ok(out.ok, '2) مصروف بنكي 200 قبل تسجيل رصيد البنك');
  eq(W.QCashbox.bank(W.QCashbox.load()), -200, '2) رصيد البنك المحسوب −200');
  const v1 = W.QCashbox.render();
  ok(v1.includes('البنك مش عليه رصيد') && v1.includes('cbBankFix'), '2) تحذير البنك وزرار التسجيل ظاهرين');
  ok(v1.includes('مش متسجل'), '2) KPI البنك بيقول «مش متسجل» مش رقم سالب');
  const open = W.QCashbox.addMove('رصيد افتتاحي', 500, 'رصيد بنك تجريبي', { account: 'بنك' });
  ok(open.ok, '2) تسجيل رصيد افتتاحي بنكي 500');
  eq(W.QCashbox.bank(W.QCashbox.load()), 300, '2) رصيد البنك بقى 300');
  const v2 = W.QCashbox.render();
  ok(!v2.includes('البنك مش عليه رصيد'), '2) التحذير اختفى بعد التسجيل');
  eq(e.drawer(), 1000, '2) الدرج ما اتأثرش بحركات البنك');
}
{
  const shell = read('js__shell.js');
  ok(/var NAV_ALIAS = \{/.test(shell), '3) خريطة مرادفات البحث موجودة');
  ok(/cashbox: "الخزنة الدرج/.test(shell), '3) مرادف الخزنة لشاشة cashbox');
  ok(/"payments-pro": "التحصيل/.test(shell), '3) مرادف التحصيل لشاشة payments-pro');
  ok(/purchasepro: "مشتريات برو/.test(shell), '3) مرادف مشتريات برو');
  ok(/NAV_ALIAS\[it\.id\]/.test(shell), '3) hay البحث بيضم المرادفات');
}
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sup = W.QCRM.saveSupplier({ name: 'مورد دمج تجريبي', opening: 400 });
  ok(sup.ok, '4) مورد بافتتاحي 400');
  eq(W.QCRM.totals().dueToSuppliers, 400, '4) إجمالي CRM مستحق 400');
  eq(W.QPurchasing.totalPayable(W.QPurchasing.load()), 400, '4) دفتر المشتريات مستحق 400 (مش 800)');
  eq(W.QPurchasePro.totalPayable(), 400, '4) مشتريات برو مستحق 400 (مش 800)');
  const bookView = W.QPurchasing.render();
  ok(bookView.includes('مورد دمج تجريبي'), '4) مورد CRM ظاهر في شاشة دفتر الموردين');
  ok(bookView.includes('data-stmt-crm'), '4) كشف حساب مورد CRM بيفتح ملفه');
  ok(W.QCRM.supplierPay({ partyId: sup.id, amount: 200, method: 'كاش', idemKey: 'm-1' }).ok, '4) قسط أول 200');
  eq(W.QCRM.totals().dueToSuppliers, 200, '4) بعد القسط الأول المستحق 200 في الإجمالي');
  ok(W.QCRM.supplierPay({ partyId: sup.id, amount: 200, method: 'كاش', idemKey: 'm-2' }).ok, '4) قسط تانٍ 200');
  eq(W.QCRM.supplier(sup.id).balance, 0, '4) المستحق بقى 0');
  eq(W.QPurchasePro.totalPayable(), 0, '4) مشتريات برو 0 بعد القسطين');
  eq(W.QPurchasing.totalPayable(W.QPurchasing.load()), 0, '4) دفتر المشتريات 0 بعد القسطين (مش 400 تاريخي)');
  eq(e.drawer(), 600, '4) درج 1000←600');
  const sup2 = W.QCRM.saveSupplier({ name: 'مورد تقسيم دمج', opening: 150 });
  const r = W.QCRM.addPayment({ party: 'supplier', partyId: sup2.id, amount: 200, method: 'كاش', idemKey: 'm-3' });
  ok(!r.ok && r.needConfirm && r.advance === 50, '4) دفعة 200 على 150: تأكيد بتقسيم ومقدمة 50');
  ok(/150/.test(r.msg) && /سداد مستحق/.test(r.msg) && !/الدفعة كلها/.test(r.msg), '4) رسالة التقسيم صريحة');
  const rp = W.QPurchasing.paySupplier(sup2.id, 200, 'كاش', [], 'm-4');
  ok(rp.ok && rp.dueSettled === 150 && rp.advance === 50, '4) دفعة من باب المشتريات لمورد CRM: 150+50');
  eq(e.drawer(), 400, '4) درج 600←400 بعد دفعة المشتريات');
  eq(W.QPurchasing.totalAdvances(W.QPurchasing.load()), 50, '4) مقدمة الدفتر الموحّدة 50');
}
console.log('a31h-merge-a38: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
