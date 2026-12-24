/* اختبار مصالحة Shell/تصميم/DIOS/نشر — ثابت + سلوكي ببيانات اصطناعية فقط.
   تشغيل: node test__reconcile-shell.js  (من جوه مجلد المرشح) */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
const BUILD = 'beta-20261224-a31h-merge-a38';
let pass = 0, fail = 0;
function ok(cond, label) {
  if (cond) { pass++; console.log('  ok - ' + label); }
  else { fail++; console.log('  FAIL - ' + label); }
}
function read(f) { return fs.readFileSync(path.join(ROOT, f), 'utf8'); }
function exists(f) { return fs.existsSync(path.join(ROOT, f)); }

console.log('== بصمة وبيتا ==');
const index = read('index.html');
const sw = read('sw.js');
const version = read('js__version.js');
const manifest = JSON.parse(read('manifest.json'));
ok(version.includes("id: '" + BUILD + "'") && version.includes("channel: 'beta'"), 'js__version.js بصمة بيتا');
ok(index.includes(BUILD), 'index.html فيه البصمة');
ok(sw.includes("qarar-sw-" + BUILD), 'sw.js cache بالبصمة');
ok(/بيتا/.test(manifest.name) && /بيتا/.test(manifest.description), 'manifest موسوم بيتا بصدق');
ok(index.includes('id="trialChip"') && index.includes('2.0 بيتا'), 'chip/إصدار بيتا ظاهر');
ok(!/qarar-a26/.test(index), 'index ما بيحمّلش bundle a26 فوق modular');
ok(sw.includes('qarar-a26') && /Rollback/.test(sw), 'SW موثّق rollback بالاحتفاظ بملفات a26 في الريبو');

console.log('== مراجع index موجودة ==');
const refs = [...index.matchAll(/(?:src|href)="([^"#]+)"/g)].map(m => m[1])
  .filter(u => !/^(https?:|data:|mailto:)/.test(u));
const missing = refs.filter(u => !exists(u.split('?')[0]));
ok(missing.length === 0, 'كل refs الـindex موجودة على القرص' + (missing.length ? ' — ناقص: ' + missing.join(', ') : ''));
ok(index.includes('js__edition.js'), 'وسم edition موجود (التعديلات المشتركة توصل للعائلة)');
ok(index.includes('js__manual-pay.js'), 'manual-pay موجود');
ok(index.includes('js__lazy-groups.js') && index.includes('js__lazy-xlsx.js'), 'lazy groups + lazy xlsx موجودين');
ok(!/src="js__(account|persist)\.js/.test(index) && /src="js__scope\.js\?v=beta-20261224-a31h-merge-a38"/.test(index), 'account/persist مرفوضان وscope فقط مربوط ببصمة بيتا');
ok(index.indexOf('js__store.js') < index.indexOf('js__scope.js') && index.indexOf('js__scope.js') < index.indexOf('js__write.js') && index.indexOf('js__scope.js') < index.indexOf('js__security.js'), 'scope بعد store وقبل write/security');
for (const id of ['bootSplash', 'saveChip', 'spaceChip', 'offChip', 'syncChip', 'authMode']) {
  ok(index.includes('id="' + id + '"'), 'حالة واجهة موجودة: ' + id);
}
const bumped = ['js__version.js', 'css__b.css', 'js__plan.js', 'js__nlu.js', 'js__ui.js',
  'js__period.js', 'js__org.js', 'js__advisor.js', 'js__shell.js', 'js__items-pro.js',
  'manifest.json'];
for (const f of bumped) ok(index.includes(f + '?v=' + BUILD), '?v= بصمة جديدة: ' + f);
/* a31g: وحدات تقيلة بقت كسولة — مش وسوم في index، وموجودة في lazy-groups
   ببصمة البناء عشان precache الأوفلاين يلقطها من QLazyGroups.urls() */
const lazySrc = read('js__lazy-groups.js');
for (const f of ['js__decision.js', 'js__brainmath.js', 'js__devices.js', 'js__mydata.js',
  'js__tax-pro.js', 'js__owner-dash.js', 'js__loyalty.js', 'js__branches-pro.js',
  'js__payroll-pro.js', 'js__recurring.js', 'js__notify-pro.js']) {
  ok(!index.includes('src="' + f), 'كسول مش في index: ' + f);
  ok(lazySrc.includes(f + '?v=' + BUILD), 'كسول في lazy-groups ببصمة البناء: ' + f);
}

console.log('== SW precache/runtime ==');
const shellBlock = sw.slice(sw.indexOf('var SHELL'), sw.indexOf('];', sw.indexOf('var SHELL')));
const shellUrls = [...shellBlock.matchAll(/'(\.\/[^']+)'/g)].map(m => m[1]);
const shellMissing = shellUrls.filter(u => u !== './' && !exists(u.replace('./', '').split('?')[0]));
ok(shellMissing.length === 0, 'كل precache SW موجود على القرص' + (shellMissing.length ? ' — ناقص: ' + shellMissing.join(', ') : ''));
for (const needle of ['js__manual-pay.js', 'js__edition.js', 'js__lazy-groups.js',
  'js__reports-center.js', 'icon-maskable-512.png', 'fonts__cairo-arabic.woff2',
  'fonts__plex-700-ar.woff2', 'css__fonts.css', 'js__lazy-xlsx.js']) {
  ok(shellBlock.includes(needle), 'precache فيه: ' + needle);
}
ok(!shellBlock.includes('js__vendor__xlsx'), 'إكسل مش precache إجباري (932KB) — runtime بعد أول استخدام');
ok(/x\.put\(req, c\)/.test(sw), 'runtime caching للطلبات الناجحة موجود');
ok(sw.includes('new URL(u, location.href).origin !== location.origin'), 'precache message نفس الأصل بس');

console.log('== manifest/ألوان قرار ==');
ok(manifest.theme_color === '#12233F' && manifest.background_color === '#FAF6EF', 'navy/cream في manifest');
ok(manifest.icons.every(i => exists(i.src)), 'أيقونات manifest موجودة');
const design = read('css__design.css');
ok(design.includes('#E4572E'), 'coral قرار في design');
ok((design + read('css__tokens.css')).includes('#FAF6EF'), 'cream قرار موجود');
ok(read('css__b.css').includes('--primary:#C2410C'), 'تباين primary ثيم b من Origin');

console.log('== دمج Origin السلوكي (علامات) ==');
ok(read('js__items-pro.js').includes('المورد اختياري (Origin)'), 'مورد اختياري في items-pro');
ok(read('js__items-pro.js').includes('مش في القايمة'), 'اسم مورد مش في القايمة بيتخزن');
ok(read('js__shell.js').includes('window.QSales') && read('js__shell.js').includes('QD.salesRows'), 'QSales فوق salesRows الموحد');
ok(read('js__shell.js').includes('canOpen') && read('js__shell.js').includes('__qSupDel') && read('js__shell.js').includes('niExp'), 'shell: canOpen/حذف مورد/صلاحية إضافة سريعة');
ok(read('js__ui.js').includes('window.QNeedXLSX') && read('js__ui.js').includes('data-qdate-nat'), 'ui: QNeedXLSX alias + تنظيف حقل تاريخ');
ok(read('js__period.js').includes('function dayLocal'), 'period: يوم محلي');
ok(read('js__branches-pro.js').includes('allBranches: true') && read('js__branches-pro.js').includes('unscopedInv'), 'branches: كل الفروع + غير منسوب');
ok(read('js__org.js').includes('window.QScope') && read('js__org.js').includes('السجلات'), 'org: عزل فروع مشروط بـQScope مع fallback قديم');
ok(read('js__plan.js').includes('expiryDaysLeft') && read('js__plan.js').includes('capacityHit'), 'plan: صلاحية ملف + سعة');
ok(read('js__advisor.js').includes('قرب ينتهي — ابيعه الأول'), 'advisor: قرب ينتهي منفصل عن الشراء');

console.log('== سلوك plan (اصطناعي) ==');
function sandbox(extra) {
  const sb = Object.assign({
    console, performance, setTimeout, clearTimeout,
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { getElementById: () => null, querySelectorAll: () => [], addEventListener: () => {} }
  }, extra || {});
  sb.window = sb;
  vm.createContext(sb);
  return sb;
}
{
  const sb = sandbox();
  vm.runInContext(read('js__plan.js'), sb);
  const rows = [
    { name: 'صنف أ', sold: 300, stock: 0, cost: 10, price: 20, lead: 7, supplier: 'مورد' },
    { name: 'صنف ب', sold: 300, stock: 0, cost: 10, price: 20, lead: 7, supplier: 'مورد' }
  ];
  const capped = sb.QPlan.analyze(rows, 100000, 30, { capacity: 50 });
  ok(capped.capacityHit === true && capped.planUnits <= 50, 'سعة الرف بتقيد الخطة (planUnits=' + capped.planUnits + ')');
  ok(capped.totalCost <= 100000, 'الخطة ما تتعداش الميزانية');
  const exp = sb.QPlan.analyze(
    [{ name: 'صلاحية 20', sold: 300, stock: 0, cost: 10, price: 20, lead: 7, expiryDays: 20 }], 100000, 30, {});
  ok(exp.plan[0].need === 200, 'سقف صلاحية DIOS الموحد plan: floor(10×20)-0=200 بلا خصم lead مرتين (need=' + exp.plan[0].need + ')');
  const expSoon = sb.QPlan.analyze(
    [{ name: 'قرب ينتهي', sold: 300, stock: 0, cost: 10, price: 20, lead: 7, expiryDays: 5 }], 100000, 30, {});
  ok(expSoon.plan.length === 1 && expSoon.plan[0].need === 50, 'صلاحية 5 ومخزون صفر: سقف DIOS 50، ومخاطرة توقيت الوصول لا تخصم lead مرتين');
  const tomorrow = new Date(Date.now() + 86400000);
  const iso = tomorrow.getFullYear() + '-' + String(tomorrow.getMonth() + 1).padStart(2, '0') + '-' + String(tomorrow.getDate()).padStart(2, '0');
  const expDate = sb.QPlan.analyze(
    [{ name: 'تاريخ صلاحية', sold: 300, stock: 0, cost: 10, price: 20, lead: 7, expiry: iso }], 100000, 30, {});
  ok(expDate.plan.length === 1 && expDate.plan[0].need === 10, 'صلاحية بكرة كتاريخ نصي: سقف DIOS يوم واحد × معدل 10 = 10');
  const zero = sb.QPlan.analyze(rows, 0, 30, {});
  ok(zero.totalCost === 0 && zero.plan.every(p => p.qty === 0), 'ميزانية صفر = شراء صفر');
}

console.log('== سلوك advisor (اصطناعي) ==');
{
  const D = {
    items: [
      { name: 'قرب ينتهي', stock: 5, dailyCalc: 10, leadCalc: 7, expiryDaysCalc: 2, price: 20, cost: 10, unit: 'قطعة' },
      { name: 'بيخلص', stock: 0, dailyCalc: 10, leadCalc: 7, price: 20, cost: 10, unit: 'قطعة' }
    ],
    orders: [], customers: [], expenses: []
  };
  const sb = sandbox({
    QD: { load: () => D, metrics: () => ({}) },
    QDataGate: { evaluate: () => ({ canJudge: true, canRecommend: true, missing: [], level: 'usable' }) },
    QDay: { iso: d => { const x = d ? new Date(d) : new Date(); return x.toISOString().slice(0, 10); } }
  });
  vm.runInContext(read('js__advisor.js'), sb);
  const week = sb.QAdvisor.planWeek();
  ok(week.includes('قرب ينتهي — ابيعه الأول'), 'advisor بيقول ابيع اللي قرب ينتهي الأول');
  ok(week.includes('اطلب 210'), 'advisor كمية إعادة طلب = (مهلة+أمان)×معدل ناقص مخزون');
  ok(!/اطلب 0/.test(week), 'advisor ما بيطلبش صفر من اللي قرب ينتهي');
}

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
