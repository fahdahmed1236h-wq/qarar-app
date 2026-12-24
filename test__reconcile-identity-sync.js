/* مصالحة Origin a26 ← Wave5: هوية/جلسة/مزامنة/بيانات.
   تشغيل: node test__reconcile-identity-sync.js
   بيانات اصطناعية ومحاكاة fetch محلية فقط — لا سيرفر حقيقي ولا جهازان،
   فالمزامنة تفضل Beta مهما نجحت هنا. بيحمّل الملفات الحقيقية بترتيب
   التحميل المقترح: sync ← store ← scope ← data ← auth ← ids ← security ← backup. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0, fail = 0;
function ok(c, n, extra) {
  if (c) { pass++; console.log('  ✓ ' + n); }
  else { fail++; console.log('  ✗ ' + n + (extra !== undefined ? ' [' + extra + ']' : '')); }
}
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8');
const A = 'a@test.eg', B = 'b@test.eg', Cc = 'c@test.eg';

function makeEnv(opts) {
  opts = opts || {};
  class StorageStub {
    constructor() { this._m = new Map(); this.quota = Infinity; }
    get length() { return this._m.size; }
    key(i) { return [...this._m.keys()][i] || null; }
    getItem(k) { k = String(k); return this._m.has(k) ? this._m.get(k) : null; }
    setItem(k, v) {
      k = String(k); v = String(v);
      let total = k.length + v.length;
      for (const [kk, vv] of this._m) if (kk !== k) total += kk.length + vv.length;
      if (total > this.quota) { const e = new Error('quota exceeded'); e.name = 'QuotaExceededError'; throw e; }
      this._m.set(k, v);
    }
    removeItem(k) { this._m.delete(String(k)); }
    keys() { return [...this._m.keys()]; }
    bytes() { let t = 0; for (const [k, v] of this._m) t += k.length + v.length; return t; }
  }
  const localStorage = new StorageStub();
  const timers = [], listeners = {}, els = {};
  let tid = 0;
  function mkEl(id) {
    const classes = new Set();
    return { id: id || '', innerHTML: '', textContent: '', value: '', className: '', style: {}, dataset: {},
      children: [], parentNode: null, _attrs: {},
      classList: { add: c => classes.add(c), remove: c => classes.delete(c),
        toggle: (c, f) => { if (f === undefined) f = !classes.has(c); f ? classes.add(c) : classes.delete(c); },
        contains: c => classes.has(c) },
      setAttribute(k, v) { this._attrs[k] = String(v); },
      removeAttribute(k) { delete this._attrs[k]; },
      getAttribute(k) { return k in this._attrs ? this._attrs[k] : null; },
      focus() {}, select() {}, blur() {}, click() { if (this.onclick) this.onclick(); },
      appendChild(c) { c.parentNode = this; this.children.push(c); return c; },
      insertBefore(c, ref) { c.parentNode = this; this.children.push(c); return c; },
      insertAdjacentHTML(pos, html) { this.innerHTML += html; },
      remove() { this.removed = true; },
      querySelector: () => null, querySelectorAll: () => [],
      contains(el) { return el === this || this.children.includes(el); } };
  }
  const env = { timers, listeners, toasts: [], goCalls: [], refreshCalls: 0, fetchCalls: [] };
  const sandbox = {
    console, JSON, Math, Date, Promise, Error, RegExp, Array, Object, String, Number, Boolean,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    TextEncoder, TextDecoder, crypto: require('crypto').webcrypto, btoa, atob,
    Storage: StorageStub, localStorage,
    navigator: { onLine: true },
    location: { search: '', pathname: '/', hash: '', reload() {} },
    history: { replaceState() {} },
    setTimeout: (fn, ms) => { const t = { id: ++tid, fn, ms: ms || 0, interval: false, cleared: false }; timers.push(t); return t.id; },
    clearTimeout: id => { const t = timers.find(x => x.id === id); if (t) t.cleared = true; },
    setInterval: (fn, ms) => { const t = { id: ++tid, fn, ms: ms || 0, interval: true, cleared: false }; timers.push(t); return t.id; },
    clearInterval: id => { const t = timers.find(x => x.id === id); if (t) t.cleared = true; },
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener: () => {},
    dispatchEvent: ev => { (listeners[ev.type] || []).slice().forEach(fn => fn(ev)); return true; },
    Event: class { constructor(type) { this.type = type; } },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } },
    AbortController: class { constructor() { this.signal = {}; } abort() {} },
    fetch: (url, o) => { env.fetchCalls.push({ url, body: JSON.parse(o.body || '{}') }); return opts.fetch(url, o, env); },
    alert: () => {}, confirm: () => true,
    getComputedStyle: el => ({ display: (el.style && el.style.display) || 'block' }),
    scrollTo: () => {}, scrollY: 0,
    indexedDB: {
      open() {
        const req = {};
        queueMicrotask(() => {
          req.result = {
            objectStoreNames: { contains: () => true },
            transaction: () => ({ objectStore: () => ({
              getAll() { const r = {}; queueMicrotask(() => { r.result = opts.users || []; if (r.onsuccess) r.onsuccess(); }); return r; },
              get() { const r = {}; queueMicrotask(() => { r.result = null; if (r.onsuccess) r.onsuccess(); }); return r; },
              put() { const r = {}; queueMicrotask(() => { if (r.onsuccess) r.onsuccess(); }); return r; }
            }) }),
            close() {}
          };
          if (req.onsuccess) req.onsuccess();
        });
        return req;
      },
      deleteDatabase() { const r = {}; queueMicrotask(() => r.onsuccess && r.onsuccess()); return r; }
    }
  };
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.document = {
    readyState: 'complete', visibilityState: 'visible', hidden: false,
    activeElement: { tagName: 'BODY', value: '' },
    body: mkEl('body'),
    addEventListener: (ev, fn) => { (listeners['doc:' + ev] = listeners['doc:' + ev] || []).push(fn); },
    getElementById: id => els[id] || (els[id] = mkEl(id)),
    createElement: () => mkEl(''),
    querySelector: () => null,
    querySelectorAll: sel => (env.modalOpen && /qm-back|setupHost/.test(sel))
      ? [Object.assign(mkEl('qm'), { innerHTML: '<div>نموذج</div>', style: { display: 'block' } })] : []
  };
  sandbox.QUI = { toast: m => env.toasts.push(String(m)), modal: () => ({ close() {} }), closeAll: () => {} };
  sandbox.QShell = { start: () => {}, go: r => env.goCalls.push(r), registerScreen: () => true };
  sandbox.QShellRefresh = () => { env.refreshCalls++; };
  env.sandbox = sandbox; env.localStorage = localStorage; env.els = els;
  env.runTimers = ms => {
    timers.filter(t => !t.cleared && t.ms <= ms).forEach(t => { if (!t.interval) t.cleared = true; t.fn(); });
  };
  env.load = files => { vm.createContext(sandbox); files.forEach(f => vm.runInContext(read(f), sandbox, { filename: f })); };
  env.seed = obj => { Object.keys(obj).forEach(k => localStorage.setItem(k, typeof obj[k] === 'string' ? obj[k] : JSON.stringify(obj[k]))); };
  env.get = k => { const v = localStorage.getItem(k); try { return v ? JSON.parse(v) : null; } catch (e) { return v; } };
  return env;
}
const CORE = ['js__sync.js', 'js__store.js', 'js__scope.js', 'js__data.js', 'js__auth.js'];
function docA26(email, shop, itemId) {
  return { profile: { shop, activity: 'بقالة' }, owner: email, blank: false, demo: false,
    items: [{ id: itemId, name: 'صنف ' + shop, cost: 10, price: 15, stock: 5 }],
    orders: [], suppliers: [], customers: [], expenses: [], projects: [], team: [], branches: [] };
}
const tick = () => new Promise(r => setImmediate(r));

async function main() {
  console.log('== 1) ترقية a26: سطح A + أرشيف B ← عزل A→B→A بلا فقدان ==');
  {
    const env = makeEnv({ fetch: () => Promise.resolve({ status: 200, text: () => Promise.resolve('{"ok":true,"rows":[],"rev":1}') }) });
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.kv.invoices.v1': { items: [{ id: 'INV-A', total: 15 }] },
      'qarar2.sync.cfg': { code: 'AAA-111', shop: 'محل أ', token: 'tokA' },
      'qarar2.sync.meta': { rev: 3, last: 1 }, 'qarar2.sync.out': [],
      'qarar2.acct.current': A,
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() + 864e5 },
      ['qarar2.acct.' + B + '.state']: {
        'qarar2.data.v1': JSON.stringify(docA26(B, 'محل ب', 'IT-B')),
        'qarar2.kv.invoices.v1': JSON.stringify({ items: [{ id: 'INV-B', total: 20 }] }),
        'qarar2.sync.cfg': JSON.stringify({ code: 'BBB-222', shop: 'محل ب', token: 'tokB' })
      },
      ['qarar2.data.v1.acct.' + B]: docA26(B, 'محل ب', 'IT-B')
    });
    env.load(CORE);
    const isoA = env.sandbox.QAuth.isolateForAccount(A);
    ok(!isoA.error && env.get('qarar2.data.v1').items[0].id === 'IT-A', 'سطح A فضل زي ما هو بعد الترقية');
    ok(env.get('qarar2.data.v1').profile.ownerEmail === A && env.get('qarar2.data.v1').owner === A,
      'صيغتا المالك اتزامنوا (profile.ownerEmail + doc.owner)');
    ok(!env.localStorage.getItem('qarar2.acct.' + B + '.state') &&
       !!env.localStorage.getItem('qvault.' + B + '.qarar2.data.v1'),
      'أرشيف B اتحوّل لخزنته qvault واتمسح الأرشيف');
    const isoB = env.sandbox.QAuth.isolateForAccount(B);
    ok(!isoB.error && env.get('qarar2.data.v1').items[0].id === 'IT-B' &&
       env.get('qarar2.kv.invoices.v1').items[0].id === 'INV-B' &&
       env.get('qarar2.sync.cfg').code === 'BBB-222',
      'دخول B: مستنده وفواتيره وإعداد مزامنته هو، مش بتوع A');
    ok(!!env.localStorage.getItem('qvault.' + A + '.qarar2.data.v1'), 'بيانات A محفوظة في خزنتها');
    const backA = env.sandbox.QAuth.isolateForAccount(A);
    ok(!backA.error && env.get('qarar2.data.v1').items[0].id === 'IT-A' &&
       env.get('qarar2.sync.cfg').code === 'AAA-111', 'رجوع A: بياناته ومزامنته رجعوا كاملين');
  }

  console.log('== 2) جلسة منتهية/ممسوحة: لا استرجاع بلا كلمة سر، وسطح A ما يتربطش بـB ==');
  {
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.acct.current': A,
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() - 1000 }
    });
    env.load(CORE);
    ok(env.sandbox.QAuth.session() === null, 'جلسة منتهية = لا جلسة (مش بتتولد من مالك المستند)');
    const isoB = env.sandbox.QAuth.isolateForAccount(B, 'بقالة', '');
    ok(!isoB.error && env.get('qarar2.data.v1').profile.ownerEmail === B &&
       (env.get('qarar2.data.v1').items || []).length === 0 &&
       !!env.localStorage.getItem('qvault.' + A + '.qarar2.data.v1'),
      'B دخل فاضي وبيانات A اتخزنت لصاحبها — ما اتربطتش بـB');
    env.sandbox.QAuth.clear();
    ok(env.localStorage.getItem('qarar2.acct.loggedout') === '1', 'الخروج الصريح بيعلّم loggedout (توافق a26)');
  }

  console.log('== 3) حساب جديد فوق بيانات قديمة مجهولة المالك + ربط أول داخل عادي ==');
  {
    const legacy = docA26('', 'محل قديم', 'IT-OLD'); delete legacy.owner;
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    env.seed({ 'qarar2.data.v1': legacy });
    env.load(CORE);
    const iso = env.sandbox.QAuth.isolateForAccount(Cc, 'صيدلية', 'pharmacy', { fresh: true });
    ok(!iso.error && iso.quarantined > 0 && (env.get('qarar2.data.v1').items || []).length === 0 &&
       env.get('qarar2.data.v1').profile.activity === 'صيدلية',
      'حساب جديد يفتح فاضي بنشاطه، ما ورثش المحل القديم');
    ok(!!env.localStorage.getItem('qvault.__legacy__.qarar2.data.v1'),
      'البيانات القديمة اتحجرت في __legacy__ — لا ظهرت ولا ضاعت');

    const env2 = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    env2.seed({ 'qarar2.data.v1': legacy, 'qarar2.kv.invoices.v1': { items: [{ id: 'INV-OLD', total: 9, note: 'فاتورة قديمة طويلة بما يكفي' }] } });
    env2.load(CORE);
    const bound = env2.sandbox.QAuth.isolateForAccount(A);
    ok(bound.bound === true && env2.get('qarar2.data.v1').items[0].id === 'IT-OLD' &&
       env2.get('qarar2.data.v1').profile.ownerEmail === A,
      'دخول عادي أول مرة على بيانات بلا مالك = ربط بصاحبها المفترض بلا حذف');
  }

  console.log('== 4) أرشيف guest + نشاط pending من a26 ==');
  {
    const guestDoc = docA26('', 'محل ضيف', 'IT-G'); delete guestDoc.owner; guestDoc.profile = { shop: 'محل ضيف' };
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'), 'qarar2.acct.current': A,
      'qarar2.acct.guest.state': { 'qarar2.data.v1': JSON.stringify(guestDoc) },
      'qarar2.acct.pending': { email: B, activity: 'صيدلية', typeId: 'pharmacy' }
    });
    env.load(CORE);
    const isoB = env.sandbox.QAuth.isolateForAccount(B);
    ok(!isoB.error && env.get('qarar2.data.v1').items[0].id === 'IT-G' &&
       env.get('qarar2.data.v1').profile.ownerEmail === B &&
       env.get('qarar2.data.v1').profile.activity === 'صيدلية',
      'guest راح لأول داخل غير جديد، والنشاط المعلّق اتكتب في مستنده');
    ok(!env.localStorage.getItem('qarar2.acct.pending') &&
       env.localStorage.getItem('qarar2.acct.current') === B, 'pending اتستهلك وcurrent اتحدث');
  }

  console.log('== 5) كوتا أثناء تحويل أرشيف الداخل: fail-closed والأرشيف سليم ==');
  {
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    const bigDoc = docA26(B, 'محل ب', 'IT-B');
    bigDoc.items[0].note = 'x'.repeat(4000);
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'), 'qarar2.acct.current': A,
      ['qarar2.acct.' + B + '.state']: { 'qarar2.data.v1': JSON.stringify(bigDoc) }
    });
    env.localStorage.quota = env.localStorage.bytes() + 200;
    env.load(CORE);
    const isoB = env.sandbox.QAuth.isolateForAccount(B);
    ok(!!isoB.error && !!env.localStorage.getItem('qarar2.acct.' + B + '.state') &&
       env.get('qarar2.data.v1').items[0].id === 'IT-A',
      'التحويل فشل بالكوتا: الدخول وقف، الأرشيف والسطح زي ما هما', isoB.error);
  }

  console.log('== 6) مستند سطح فاسد + مرآة a26 للداخل = نجاة من المرآة ==');
  {
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    env.seed({
      'qarar2.data.v1': '{broken-json',
      ['qarar2.data.v1.acct.' + A]: docA26(A, 'محل أ', 'IT-MIR'),
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() + 864e5 }
    });
    env.load(CORE);
    const iso = env.sandbox.QAuth.isolateForAccount(A);
    ok(!iso.error && env.get('qarar2.data.v1').items[0].id === 'IT-MIR',
      'المستند الفاسد اتستبدل بمرآة صاحبه بدل فتح محل فاضي');
  }

  console.log('== 7) مزامنة: أرشيفات الحسابات ما بتترفعش + collapse بيحفظ الحذف ==');
  {
    const env = makeEnv({ fetch: () => Promise.resolve({ status: 200, text: () => Promise.resolve('{"ok":true,"rows":[],"rev":9}') }) });
    const filler = [];
    for (let i = 0; i < 805; i++) filler.push({ k: 'kv.invoices.v1', p: 'items/INV-' + i, v: { id: 'INV-' + i }, oid: 'old-' + i, n: i });
    filler.push({ k: 'kv.invoices.v1', p: 'items/INV-DEL', d: 1, oid: 'del-1', n: 9999 });
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.kv.invoices.v1': { items: [{ id: 'INV-1', total: 5 }] },
      'qarar2.sync.cfg': { code: 'AAA-111', shop: 'محل أ', token: 'tokA', ownerEmail: A },
      'qarar2.sync.meta': { rev: 1, last: 1 }, 'qarar2.sync.out': filler,
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() + 864e5 }
    });
    env.load(CORE);
    env.runTimers(250); /* sync ready/boot */
    env.localStorage.setItem('qarar2.acct.' + B + '.state', '{"x":1}');
    env.localStorage.setItem('qarar2.archive.' + B + '.1', '{"x":1}');
    env.localStorage.setItem('qarar2.data.v1.acct.' + B, '{"x":1}');
    env.localStorage.setItem('qarar2.kv.invoices.v1', JSON.stringify({ items: [{ id: 'INV-1', total: 6 }] }));
    const q = env.get('qarar2.sync.out') || [];
    ok(q.some(op => op.oid === 'del-1' && op.d === 1), 'collapse احتفظ بعملية الحذف المعلّقة بـoid الأصلي');
    ok(!q.some(op => /acct\.|archive\./.test(op.k)), 'مفيش عمليات مزامنة لمفاتيح أرشيفات حسابات تانية');
    ok(q.length < 100, 'الطابور انهار لصورة حالية صغيرة بدل 806 عملية', q.length);
  }

  console.log('== 8) مزامنة: pending ما يتدهسش + تعارض معلن + ack بـoid + sent ==');
  {
    let respond;
    const env = makeEnv({ fetch: () => new Promise(res => { respond = res; }) });
    env.seed({
      'qarar2.data.v1': Object.assign(docA26(A, 'محل أ', 'IT-A'), { profile: { shop: 'محل أ', activity: 'بقالة', ownerEmail: A } }),
      'qarar2.kv.invoices.v1': { items: [{ id: 'INV-1', total: 100 }] },
      'qarar2.sync.cfg': { code: 'AAA-111', shop: 'محل أ', token: 'tokA', ownerEmail: A },
      'qarar2.sync.meta': { rev: 1, last: 1 },
      'qarar2.sync.out': [{ k: 'kv.invoices.v1', p: 'items/INV-1', v: { id: 'INV-1', total: 100 }, oid: 'op-1', n: 1 }],
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() + 864e5 }
    });
    env.load(CORE);
    env.runTimers(250);
    let cbResult = 'pending';
    env.sandbox.QSync.sync((e, r) => { cbResult = e || r; });
    /* تعديل محلي والطلب طاير: نفس المسار بقيمة أحدث */
    env.localStorage.setItem('qarar2.kv.invoices.v1', JSON.stringify({ items: [{ id: 'INV-1', total: 120 }] }));
    respond({ status: 200, text: () => Promise.resolve(JSON.stringify({
      ok: true, rev: 2, conflicts: 0,
      rows: [
        { k: 'kv.invoices.v1', p: 'items/INV-1', v: { id: 'INV-1', total: 90 } },
        { k: 'data.v1', p: 'profile/ownerEmail', v: B },
        { k: 'data.v1', p: 'owner', v: B }
      ] })) });
    await tick(); await tick();
    ok(env.get('qarar2.kv.invoices.v1').items[0].total === 120,
      'صف سيرفر أقدم ما دهسش تعديلًا محليًا معلّقًا (120 فضلت)');
    ok(env.get('qarar2.data.v1').profile.ownerEmail === A && env.get('qarar2.data.v1').owner === A,
      'صفوف مالك من جهاز حسابه مختلف ما قلبتش مالك السطح');
    const st = env.sandbox.QSync.state();
    ok(st.conflicts >= 1 && st.sent >= 1 && st.pending >= 1,
      'التعارض اتحسب معلنًا، والمتأكد اتعدّ sent، والمعلّق لسه pending', JSON.stringify(st));
    ok(cbResult && cbResult.partial === true, 'الرد جزئي صريح طول ما فيه معلّق — مش نجاح كامل كاذب');
  }

  console.log('== 9) مزامنة: فشل ثم retry بنفس oid (idempotent) + watchdog ==');
  {
    let mode = 'fail';
    const env = makeEnv({ fetch: () => mode === 'fail'
      ? Promise.reject(new Error('network down'))
      : Promise.resolve({ status: 200, text: () => Promise.resolve('{"ok":true,"rows":[],"rev":2}') }) });
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.sync.cfg': { code: 'AAA-111', shop: 'محل أ', token: 'tokA', ownerEmail: A },
      'qarar2.sync.meta': { rev: 1, last: 1 },
      'qarar2.sync.out': [{ k: 'data.v1', p: 'items/IT-A', v: { id: 'IT-A' }, oid: 'stable-oid', n: 1 }],
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() + 864e5 }
    });
    env.load(CORE);
    env.runTimers(250);
    let err1 = null;
    env.sandbox.QSync.sync(e => { err1 = e; });
    await tick(); await tick();
    ok(!!err1 && (env.get('qarar2.sync.out') || []).length === 1 &&
       env.sandbox.QSync.state().nextRetryInMs > 0,
      'الفشل ساب العملية في الطابور وجدول إعادة محاولة معلنة');
    mode = 'ok';
    env.runTimers(6000); /* retry timer 5s */
    await tick(); await tick();
    const sentOids = env.fetchCalls.map(c => (c.body.ops || []).map(o => o.oid)).flat();
    ok(sentOids.filter(x => x === 'stable-oid').length === 2 &&
       (env.get('qarar2.sync.out') || []).length === 0,
      'إعادة المحاولة بعتت نفس oid حرفيًا وبعد التأكيد الطابور فضي');

    /* watchdog: طلب ما بيردش أبدًا */
    const env2 = makeEnv({ fetch: () => new Promise(() => {}) });
    env2.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.sync.cfg': { code: 'AAA-111', shop: 'محل أ', token: 'tokA', ownerEmail: A },
      'qarar2.sync.meta': { rev: 1, last: 1 },
      'qarar2.sync.out': [{ k: 'data.v1', p: 'items/IT-A', v: { id: 'IT-A' }, oid: 'hang-1', n: 1 }],
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() + 864e5 }
    });
    env2.load(CORE);
    env2.runTimers(250);
    let err2 = null;
    env2.sandbox.QSync.sync(e => { err2 = e; });
    env2.runTimers(21000); /* مهلة api 20s */
    await tick();
    ok(!!err2 && env2.sandbox.QSync.state().syncing === false &&
       (env2.get('qarar2.sync.out') || []).length === 1,
      'طلب معلّق: watchdog حرّر القفل والطابور ثابت لإعادة المحاولة');
  }

  console.log('== 10) شاشة مفتوحة: storage من تبويب تاني + مودال/مسودة ==');
  {
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    env.seed({ 'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.kv.invoices.v1': { items: [{ id: 'INV-1', total: 1 }] } });
    env.load(CORE);
    env.runTimers(250);
    const before = env.refreshCalls;
    (env.listeners.storage || []).forEach(fn => fn({
      key: 'qarar2.kv.invoices.v1',
      newValue: JSON.stringify({ items: [{ id: 'INV-1', total: 2 }] }) }));
    env.runTimers(600);
    ok(env.refreshCalls > before, 'كتابة تبويب تاني أعادت رسم الشاشة المفتوحة من غير reload');
    /* مودال مفتوح + مسودة: الرسم يتأجل والمسودة ما تتلمسش */
    env.modalOpen = true;
    env.sandbox.document.activeElement = { tagName: 'INPUT', value: 'مسودة الكاشير' };
    const before2 = env.refreshCalls;
    (env.listeners.storage || []).forEach(fn => fn({
      key: 'qarar2.kv.invoices.v1',
      newValue: JSON.stringify({ items: [{ id: 'INV-1', total: 3 }] }) }));
    env.runTimers(600);
    ok(env.refreshCalls === before2 && env.sandbox.document.activeElement.value === 'مسودة الكاشير' &&
       env.toasts.length > 0, 'مودال مفتوح: لا رسم فوقه، تنبيه معلن، والمسودة سليمة');
    env.modalOpen = false;
    env.runTimers(900); /* فحص التأجيل 800ms */
    ok(env.refreshCalls > before2, 'بعد قفل المودال الشاشة اتحدثت لوحدها');
  }

  console.log('== 11) صلاحيات fail-closed: أدوار ID + بوابة كتابة + سجل إضافة فقط ==');
  {
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    const members = ['stock', 'sales', 'customer', 'technician', 'weird-role'].map((role, i) => ({
      id: 'M-' + i, name: role, role, branchId: 'BR-1', exp: Date.now() + 864e5, revoked: false }));
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.ids.v1': { company: 'QARAR-TEST', members, log: [], tasks: [], chats: {}, taskChats: {} },
      'qarar2.kv.branches': [{ id: 'BR-1', name: 'الفرع الرئيسي' }, { id: 'BR-2', name: 'فرع فيصل' }]
    });
    env.load(CORE.concat(['js__ids.js', 'js__security.js']));
    const QSec = env.sandbox.QSec, QStore = env.sandbox.QStore;
    const asRole = i => env.localStorage.setItem('qarar2.idsession', JSON.stringify({ id: 'M-' + i }));
    asRole(0);
    ok(QSec.me().role === 'stock' && QSec.can('stock') && !QSec.can('money') && QSec.branchOf() === 'BR-1',
      'مسؤول مخزون: مخزون بس، بلا فلوس، وفرعه واصل من branchId');
    asRole(1);
    ok(QSec.me().role === 'sales' && QSec.can('money') && !QSec.can('stock'),
      'مبيعات: فلوس وتحصيل، بلا تعديل مخزون');
    asRole(2);
    ok(QSec.me().role === 'viewer' && !QSec.can('money') && !QSec.can('stock') && !QSec.can('settings'),
      'عميل = مطّلع قراءة بس');
    asRole(4);
    ok(QSec.me().role === 'viewer', 'دور مش معروف = مطّلع (fail-closed، مش employee بخزنة)');
    ok(QStore.setKv('invoices.v1', { items: [{ id: 'HACK' }] }) === false &&
       !env.localStorage.getItem('qarar2.kv.invoices.v1'),
      'بوابة الكتابة رفضت فواتير من دور قراءة بس وما اتكتبش حاجة');
    ok(QStore.write(docA26(A, 'محل أ', 'IT-HACK')) === false &&
       env.get('qarar2.data.v1').items[0].id === 'IT-A',
      'بوابة المستند رفضت QD.save من دور قراءة بس');
    asRole(1);
    ok(QStore.setKv('invoices.v1', { items: [{ id: 'INV-S', total: 3 }] }) !== false,
      'مبيعات يقدر يكتب فواتير (صلاحيته money)');
    /* سجل التعديلات: إضافة فقط + مرساة */
    env.localStorage.removeItem('qarar2.idsession');
    QSec.audit('حدث اختبار مصالحة', { module: 'test' });
    ok(QSec.verifyChain().ok === true, 'سلسلة السجل + المرساة سليمة بعد إضافة');
    asRole(2);
    ok(QStore.setKv('audit', []) === false && QSec.log().length > 0,
      'مسح السجل من غير صلاحية settings اترفض والسجل سليم');
    env.localStorage.setItem('qarar2.kv.audit', '[]'); /* عبث مباشر برة البوابة */
    const vc = QSec.verifyChain();
    ok(vc.ok === false && /اتمسح|مرساة/.test(vc.why || ''), 'مسح مباشر للسجل بان في التحقق بالمرساة', vc.why);
  }

  console.log('== 12) نطاق فرع: ختم/فلتر/ترحيل قديم للرئيسي ==');
  {
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')) });
    env.seed({
      'qarar2.data.v1': docA26(A, 'محل أ', 'IT-A'),
      'qarar2.kv.branches': [{ id: 'BR-1', name: 'الفرع الرئيسي' }, { id: 'BR-2', name: 'فرع فيصل' }],
      'qarar2.kv.branch': '"BR-2"',
      'qarar2.kv.invoices.v1': { items: [{ id: 'OLD-1', total: 1 }, { id: 'OLD-2', total: 2, branch: 'فرع فيصل' }] },
      'qarar2.kv.org.employees': { items: [{ id: 'E-1', name: 'موظف' }] }
    });
    env.load(CORE);
    const QScope = env.sandbox.QScope;
    ok(QScope.active() === 'BR-2' && QScope.primary() === 'BR-1' && QScope.match('الرئيسي') === 'BR-1',
      'فرع نشط/رئيسي/مطابقة بالاسم شغالين');
    const stamped = QScope.stamp({ id: 'NEW-1' });
    ok(stamped.branchId === 'BR-2', 'سجل جديد بيتختم بفرع العملية الحالي');
    ok(QScope.filter([{ id: 1, branchId: 'BR-2' }, { id: 2, branchId: 'BR-1' }, { id: 3 }]).length === 1,
      'الفلتر بيوري فرع الشاشة بس (بلا فرع ما يظهرش في فرع محدد)');
    const n = QScope.migrate();
    const inv = env.get('qarar2.kv.invoices.v1').items;
    ok(n >= 2 && inv[0].branchId === 'BR-1' && !inv[1].branchId &&
       env.get('qarar2.kv.org.employees').items[0].bid === 'BR-1',
      'ترحيل: القديم بلا فرع راح للرئيسي (مش للنشط)، والمسمّى بفرعه فضل زي ما هو');
    ok(QScope.migrate() === 0, 'الترحيل مرة واحدة بس (علم scope.v1.done)');
    /* ختم عبر QStore.setKv */
    env.sandbox.QStore.setKv('expenses.v1', { items: [{ id: 'EX-1', amount: 5 }] });
    ok(env.get('qarar2.kv.expenses.v1').items[0].branchId === 'BR-2',
      'كتابة QStore بتتختم بالفرع النشط تلقائيًا');
  }

  console.log('== 13) نسخة احتياطية: لا أرشيفات/توكن/حسابات تانية، واسترجاع قديم يتخطى ==');
  {
    const users = [
      { email: A, name: 'أ', salt: 's1', hash: 'h1', rec: 'r1' },
      { email: B, name: 'ب', salt: 's2', hash: 'h2', rec: 'r2' }];
    const env = makeEnv({ fetch: () => Promise.reject(new Error('net')), users });
    env.seed({
      'qarar2.data.v1': Object.assign(docA26(A, 'محل أ', 'IT-A'), { profile: { shop: 'محل أ', activity: 'بقالة', ownerEmail: A } }),
      'qarar2.session': { email: A, name: 'أ', exp: Date.now() + 864e5 },
      'qarar2.sync.cfg': { code: 'AAA-111', token: 'tokA' },
      ['qarar2.acct.' + B + '.state']: { 'qarar2.data.v1': '{}' },
      'qarar2.idsession': { id: 'M-1' }
    });
    env.load(CORE.concat(['js__backup.js']));
    const built = await env.sandbox.QBackup.build({ images: false });
    const keys = Object.keys(built.storage || {});
    ok(!keys.some(k => /acct\.|archive\.|sync\.|idsession/.test(k)),
      'النسخة بلا أرشيفات حسابات تانية ولا توكن مزامنة ولا جلسة موظف', keys.join(','));
    ok(built.users.length === 1 && built.users[0].email === A,
      'قسم الحسابات فيه صاحب الجلسة بس، مش بصمات كل حسابات الجهاز');
    /* استرجاع نسخة قديمة شايلة مفاتيح جهاز/حسابات: تتخطى وتتعلن */
    const old = { app: 'QARAR2', format: 2, at: new Date().toISOString(), users: [],
      storage: {
        'qarar2.data.v1': JSON.stringify(docA26(A, 'محل أ', 'IT-RESTORED')),
        'qarar2.sync.cfg': JSON.stringify({ code: 'ZZZ-999', token: 'tokForeign' }),
        ['qarar2.acct.' + B + '.state']: '{"x":1}'
      } };
    const r = await env.sandbox.QBackup.restore(old, {});
    ok(r.ok === true && (r.skippedKeys || []).length === 2 &&
       env.get('qarar2.sync.cfg').token === 'tokA' &&
       env.get('qarar2.data.v1').items[0].id === 'IT-RESTORED',
      'استرجاع قديم: البيانات رجعت، توكن/أرشيف غريب ما اتكتبوش واتعلن تخطيهم',
      JSON.stringify(r.skippedKeys));
  }

  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  console.log('حد صريح: محاكاة محلية ببيانات اصطناعية — لا تثبت سيرفر مزامنة حقيقي ولا جهازين؛ sync يفضل Beta.');
  process.exit(fail ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
