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

/* ===== 1) بحث «مشتريات برو» بالاسم الكامل ===== */
{
  const e = makeEnv(), W = e.W;
  ok(e.registered.purchasepro && e.registered.purchasepro.label === 'مشتريات برو',
    '1) شاشة مشتريات برو مسجلة باسمها الكامل');
  ok((e.registered.purchasepro.aliases || []).includes('المشتريات'),
    '1) مرادف «المشتريات» مسجل للبحث');
  for (const q of ['مشتريات برو', 'المشتريات', 'مشتريات']) {
    const res = W.QSearchPro.search(q);
    const hit = res && res.hits.filter(h => h.type === 'screens' && h.id === 'purchasepro')[0];
    ok(!!hit, '1) بحث «' + q + '» يرجع شاشة مشتريات برو (مش صفر)');
    eq(res.counts.screens >= 1, true, '1) عداد الشاشات فيه نتيجة لـ«' + q + '»');
  }
  const shell = read('js__shell.js');
  ok(shell.includes('screenList') && shell.includes('aliases'), '1) الشل بيعرّض screenList بالمرادفات');
  ok(/qtoks\.every/.test(shell), '1) بحث القائمة بيطابق كل كلمات الاسم الكامل');
}

/* ===== 2) مستحق 150 + دفعة 200 من باب المشتريات ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sup = W.QCRM.saveSupplier({ name: 'مورد تقسيم تجريبي', opening: 150 });
  ok(sup.ok, '2) مورد بمستحق افتتاحي 150');
  const sid = sup.id;
  const p = W.QPurchasing.load();
  p.suppliers.push({ id: sid, name: 'مورد تقسيم تجريبي', creditDays: 30 });
  W.QPurchasing.save(p);
  eq(W.QPurchasing.unifiedDueOf(sid), 150, '2) المستحق الموحد قبل الدفعة 150');
  const sp = W.QPurchasing.splitOf(200, 0, 150);
  eq(sp.dueSettled, 150, '2) splitOf: سداد مستحق 150');
  eq(sp.advance, 50, '2) splitOf: مقدمة 50 بس');
  const r = W.QPurchasing.paySupplier(sid, 200, 'كاش', [], 'split-att-1');
  ok(r.ok, '2) دفعة 200 اتسجلت');
  eq(r.dueSettled, 150, '2) التنفيذ: 150 سداد مستحق');
  eq(r.advance, 50, '2) التنفيذ: 50 مقدمة (مش 200)');
  eq(e.drawer(), 800, '2) درج 1000←800 حركة واحدة');
  eq(e.supMoves().length, 1, '2) حركة «دفع مورد» واحدة');
  eq(W.QCRM.supplier(sid).balance, -50, '2) رصيد الدفتر −50 = مقدمة 50 بعد سداد 150');
  const rec = W.QCRM.supplierReconcile(sid);
  eq(rec.unifiedNet, -50, '2) الصافي الموحد −50');
  eq(rec.advance, 50, '2) مقدمة المطابقة 50');
  eq(W.QPurchasing.advanceOf(W.QPurchasing.load(), sid), 50,
    '2) مقدمة وحدة المشتريات 50 لا 200');
  const dup = W.QPurchasing.paySupplier(sid, 200, 'كاش', [], 'split-att-1');
  ok(dup.ok && dup.duplicate && dup.advance === 50 && dup.dueSettled === 150,
    '2) إعادة نفس المحاولة duplicate بنفس التقسيم');
  eq(e.drawer(), 800, '2) درج ثابت مع التكرار');
}

/* ===== 3) رسالة تأكيد الدفتر بتقول التقسيم صريح ===== */
{
  const e = makeEnv(), W = e.W;
  seedDrawer(e, 1000);
  const sid = W.QCRM.saveSupplier({ name: 'مورد رسالة تجريبي', opening: 150 }).id;
  const r = W.QCRM.addPayment({ party: 'supplier', partyId: sid, amount: 200, method: 'كاش', idemKey: 'msg-1' });
  ok(!r.ok && r.needConfirm, '3) دفعة فوق المستحق محتاجة تأكيد');
  ok(/150/.test(r.msg) && /سداد مستحق/.test(r.msg) && /50/.test(r.msg) && /مقدمة/.test(r.msg),
    '3) الرسالة: 150 سداد مستحق + 50 مقدمة — ' + r.msg);
  ok(!/الدفعة كلها/.test(r.msg), '3) الرسالة ما بتقولش الدفعة كلها مقدمة');
  eq(r.advance, 50, '3) advance في النتيجة 50');
  eq(e.drawer(), 1000, '3) درج ما اتحركش قبل التأكيد');
  /* قسطا 200+200 على مستحق 400 يفضلوا زي ما هما */
  const sid2 = W.QCRM.saveSupplier({ name: 'مورد قسطين تجريبي', opening: 400 }).id;
  ok(W.QCRM.supplierPay({ partyId: sid2, amount: 200, method: 'كاش', idemKey: 'q-1' }).ok, '3) قسط أول 200');
  ok(W.QCRM.supplierPay({ partyId: sid2, amount: 200, method: 'كاش', idemKey: 'q-2' }).ok, '3) قسط تانٍ 200');
  eq(W.QCRM.supplier(sid2).balance, 0, '3) مستحق 400 بقى 0');
  eq(e.drawer(), 600, '3) درج 1000←600');
}

/* ===== 4) تحميل كسول: مجموعات وplaceholder وحجم أول تحميل ===== */
{
  const index = read('index.html');
  const registered = {};
  const window = { QShell: {
    registerScreen: (id, opt) => { registered[id] = Object.assign({ id }, opt); return true; },
    screens: () => Object.keys(registered), go: () => {} } };
  window.window = window;
  const ctx = vm.createContext({ window, console, setTimeout, clearTimeout, Promise, navigator: {} });
  vm.runInContext(read('js__lazy-groups.js'), ctx, { filename: 'js__lazy-groups.js' });
  const L = window.QLazyGroups;
  ok(!!L, '4) QLazyGroups موجود');
  for (const g of ['dios', 'devices', 'mydata', 'tax', 'owner', 'loyalty', 'branches', 'payroll', 'bills'])
    ok(!!L.groups[g], '4) مجموعة كسولة: ' + g);
  ok(registered['tax-pro'] && registered['owner-dash'] && registered['payroll-pro'],
    '4) placeholders الشاشات المؤجلة مسجلة في القائمة/البحث من أول لحظة');
  ok(!registered.brain && !registered.dv && !registered.mydata,
    '4) routes ثابتة (brain/dv/mydata) بلا placeholder مكرر في القائمة');
  const sk = L.placeholderFor('brain');
  ok(typeof sk === 'string' && sk.includes('العقل الذكي') && sk.includes('data-lazy-skeleton'),
    '4) placeholderFor(brain) skeleton باسم الشاشة قبل التحميل');
  eq(L.placeholderFor('cashier'), null, '4) placeholderFor لكاشير = null (eager زي ما هو)');
  ok(L.urls().some(u => u.startsWith('js__decision.js')) &&
     L.urls().some(u => u.startsWith('js__brainmath.js')),
    '4) ملفات DIOS في urls الـprecache للأوفلاين');
  for (const f of ['js__decision.js', 'js__brainmath.js', 'js__devices.js', 'js__tax-pro.js'])
    ok(!index.includes('src="' + f), '4) ' + f + ' مش وسم eager في index');
  ok(index.includes('src="js__shell.js') && index.includes('src="js__crm.js') &&
     index.includes('src="js__purchase-pro.js') && index.includes('src="js__buildings.js'),
    '4) نواة الرئيسية/الكاشير/المورد/المباني لسه eager');

  const refs = [...index.matchAll(/(?:src|href)="([^"#]+?)(?:\?[^"]*)?"/g)].map(m => m[1])
    .filter((u, i, a) => !/^(https?:|data:|mailto:)/.test(u) && a.indexOf(u) === i);
  let raw = 0, gz = 0;
  for (const u of refs) {
    const fp = path.join(__dirname, u);
    if (!fs.existsSync(fp)) continue;
    const b = fs.readFileSync(fp);
    raw += b.length; gz += zlib.gzipSync(b, { level: 9 }).length;
  }
  console.log('  أول تحميل index: ' + refs.length + ' مرجع، raw=' + raw + '، gzip=' + gz +
    ' (كان 144 مرجع، raw=5939699، gzip=1597682)');
  ok(raw < 5200000, '4) raw أول تحميل نزل تحت 5.2MB (كان 5.94MB)');
  ok(gz < 1450000, '4) gzip أول تحميل نزل تحت 1.45MB (كان 1.60MB)');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
