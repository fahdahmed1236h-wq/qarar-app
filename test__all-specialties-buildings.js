/* كل تخصصات/أنشطة التطبيق ليها مبنى وكتالوج — حصر من مصادر التطبيق نفسها.
   QVerticals (منتقي النشاط) + QTypes + QSpecialty + قطاعات الإعداد + مخصص.
   يفشل لو أي نشاط بلا ملف مبنى خاص أو وقع على fallback سوبر ماركت. */
'use strict';
global.window = globalThis;
const store = new Map();
global.localStorage = {
  getItem: k => store.has(k) ? store.get(k) : null,
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
let pass = 0, fail = 0;
function ok(c, n) { if (c) pass++; else { fail++; console.log('✗ ' + n); } }
for (const f of ['js__verticals.js', 'js__types.js', 'js__specialty.js',
  'js__catalog-index.js', 'js__catalog.js', 'js__suggest.js',
  'js__building-catalog.js', 'js__buildings.js']) require('./' + f);

const B = global.QBuildings, P = B.PROFILES;
const acts = global.QVerticals.all;
ok(acts.length >= 100, 'أنشطة QVerticals محصورة: ' + acts.length);
ok(new Set(acts.map(d => d.id)).size === acts.length, 'معرفات الأنشطة فريدة');
ok(new Set(acts.map(d => d.name)).size === acts.length, 'أسماء الأنشطة فريدة');

let totalCatalog = 0;
for (const d of acts) {
  const p = P[d.id];
  ok(!!p, d.id + ' ' + d.name + ' له ملف مبنى');
  if (!p) continue;
  ok(p.label === d.name && p.activityName === d.name, d.name + ' لافتة المبنى باسمه');
  ok(p.sections.length >= 6, d.name + ' أقسام >=6 (' + p.sections.length + ')');
  ok(new Set(p.sections.map(s => s[1])).size >= 6, d.name + ' أقسام بمواضع مختلفة');
  ok(p.sections.some(s => s[2].includes(d.name) || s[2].includes((d.fields || [])[0] || '§')),
    d.name + ' قسم خاص باسمه/حقوله');
  ok(!!p.scene && p.scene !== 'grocery', d.name + ' مشهد خاص: ' + p.scene);
  ok((p.fields || []).length >= 2, d.name + ' حقول خاصة');
  ok((p.alerts || []).length >= 1, d.name + ' تنبيهات/قواعد خاصة');
  const cnt = global.QCatalog.count(p.catalogName);
  totalCatalog += cnt;
  ok(cnt >= 40, d.name + ' كتالوج واسع >=40 (' + cnt + ' عبر ' + p.catalogName + ')');
  ok(B.profileFor(d.id) === d.id, d.name + ' لا fallback');
  ok(B.activityProfileForName(d.name) === d.id, d.name + ' يتحل من الاسم لنفس الملف');
  const st = B.stateFromData({ specialty: d.id, shopName: 'تجريبي', items: [
    { name: 'صنف تجريبي', cat: 'عام', stock: 0, cost: 10, unit: 'قطعة' }], drawer: 100 });
  ok(st.specialty === d.id && st.buildings.length === p.sections.length,
    d.name + ' حالة مبنى بأقسامه');
  ok(st.catalog.entries >= 40, d.name + ' عدد كتالوج في الحالة: ' + st.catalog.entries);
}
console.log('إجمالي عناصر كتالوجات الأنشطة (مع التكرار بين الأنشطة): ' + totalCatalog);

/* QTypes: كل نوع معرف يتحل لملف مبنى */
for (const t of Object.values(global.QTypes.types)) {
  const id = B.activityProfileForName(t.name);
  ok(!!P[id], 'QTypes ' + t.id + ' ' + t.name + ' -> ' + id);
}
/* QSpecialty: تخصصات التشغيل الـ13 */
const specs = (global.QSpecialty.SPECIALTIES || []).map(s => s.id || s[0]);
ok(specs.length === 13, 'تخصصات تشغيل: ' + specs.length);
for (const id of specs) {
  ok(!!P[id] && P[id].sections.length >= 5, 'تخصص تشغيل ' + id + ' له مبنى وأقسام');
  ok(global.QBuildingCatalog.counts(id).entries >= 50, 'تخصص تشغيل ' + id + ' كتالوج واسع');
}
/* قطاعات الإعداد الأربعة */
for (const [sector, want] of [['shop', 'v1'], ['factory', 'dairy'], ['warehouse', 'warehouse'], ['distribution', 'distribution']]) {
  const name = { shop: 'محل', factory: 'مصنع', warehouse: 'مخزن', distribution: 'توزيع' }[sector];
  ok(B.activityProfileForName(name) === want, 'قطاع إعداد ' + sector + ' -> ' + want);
}
/* اقتراحات الأصناف جزء من الأنشطة */
for (const name of Object.keys(global.QSuggest.all || {})) {
  ok(acts.some(d => d.name === name), 'اقتراحات ' + name + ' نشاط معروف');
}
/* نشاط مخصص: اسم على المبنى + قالب قريب + أقسام قابلة للحفظ */
ok(B.profileFor('custom:محل بلايستيشن') === 'custom', 'مخصص يتحل لملف custom');
ok(P.custom.label === 'محل بلايستيشن', 'لافتة المخصص باسمه');
ok(P.custom.sections.length >= 6 && P.custom.custom === true, 'مخصص له أقسام وقالب');
store.set('qarar.building.custom.v1', JSON.stringify(
  { fam: 'service', sections: ['المحل', 'الأجهزة', 'الصيانة', 'الكاشير', 'الاستلام', 'المتابعة', 'المزامنة'] }));
B.customProfile('محل بلايستيشن');
ok(P.custom.fam === 'service' && P.custom.sections[1][2] === 'الأجهزة',
  'مخصص يحفظ القالب وأسماء الأقسام');
/* تنوع المشاهد فعليًا */
const scenes = new Set(acts.map(d => P[d.id].scene));
ok(scenes.size >= 12, 'مشاهد مختلفة عبر الأنشطة: ' + scenes.size + ' ' + [...scenes].join(','));
const labels = new Set(acts.map(d => P[d.id].sections.map(s => s[2]).join('|')));
ok(labels.size === acts.length, 'تركيبة أقسام فريدة لكل نشاط');

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
