/* QARAR 2 — js__items-pro.js
   وحدة «أصناف متقدمة»: بتطوّر شاشة الأصناف الموجودة (مش بتكرّرها) وتضيف فوقها:
   ١) وحدات قياس وتحويل (بيع بالصغيرة وشراء بالكبيرة)  ٢) أسعار متعددة: تجزئة/جملة/سعر عميل/أقل سعر بيع
   ٣) صور الأصناف (رفع من الموبايل + ضغط + شبكة)        ٤) تصنيفات متعددة المستويات + أكتر من مورد للصنف
   ٥) استيراد وتصدير ملف بأعمدة واضحة + ربط صور بالباركود  ٦) كارت صنف: حركته وأسعاره ومورديه وصورته وهامشه
   بتستخدم نفس الطبقات: QD/QData · QStore.kv · QUI · QSec · QAr/QDay · money() · كلاسات panel/tbl-wrap/kpi/tag/btn.
   مفيش مكتبة خارجية، ومفيش أي كتابة في ملف تاني: الملف ده لوحده. */
(function () {
  'use strict';
  var ROUTE = 'items-pro', TITLE = 'أصناف متقدمة';
  var KVC = 'items.cats', KVU = 'items.units';
  var ST = { tab: 'items', q: '', cat: '', view: 'grid', sort: 'name' };
  var IMP = { rows: [], head: [], plan: null, name: '' };
  var IMGCACHE = {};

  /* ================= أدوات ================= */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function ar2en(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x6F0); })
      .replace(/\u066B/g, '.').replace(/\u066C/g, '');
  }
  function num(v) { var n = Number(ar2en(v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }
  function fx(n, d) { var v = Math.round(num(n) * 100) / 100; return '\u2066' + (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('en-US', { maximumFractionDigits: d == null ? 2 : d }) + '\u2069'; }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + Math.abs(v).toLocaleString('en-US') + '\u2069 ج'; }
  function price(n) { return fx(n, 2) + ' ج'; }
  function pct(n) { return Math.round(num(n) * 100) + '٪'; }
  function norm(s) {
    return ar2en(s).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function D() { try { return window.QD.load() || {}; } catch (e) { return {}; } }
  function items() { var d = D(); return Array.isArray(d.items) ? d.items : []; }
  function kv(k, v) { try { if (v === undefined) return window.QStore.kv(k); window.QStore.setKv(k, v); } catch (e) {} return v; }
  function saveD(d) {
    var ok = false;
    try { ok = window.QD.save(d) !== false; } catch (e) { ok = false; }
    if (!ok) toast('الحفظ فشل — راجع مساحة المتصفح أو النسخة الاحتياطية', true);
    return ok;
  }
  function toast(m, bad) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(m, bad ? 3400 : 2400); } catch (e) {} }
  function audit(t) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, { module: 'items' }); } catch (e) {} }
  function me() { try { return (window.QSec && window.QSec.me) ? (window.QSec.me().name || '') : ''; } catch (e) { return ''; } }
  function canEdit() { try { return !window.QSec || !window.QSec.can || window.QSec.can('stock'); } catch (e) { return true; } }
  function canExport() { try { return !window.QSec || !window.QSec.can || window.QSec.can('export'); } catch (e) { return true; } }
  /* التكلفة والجملة والهامش أسرار المحل — بتظهر بس للي معاه صلاحية «الحساس» */
  function canSee() { try { return !window.QSec || !window.QSec.can || window.QSec.can('sensitive'); } catch (e) { return true; } }
  function hid(v) { return canSee() ? v : '•••'; }
  function deny(msg) { toast(msg || 'محتاج صلاحية «المخزون» — كلّم المالك', true); }
  function adate(iso) { try { return window.QAr ? window.QAr.date(iso) : String(iso || '—'); } catch (e) { return String(iso || '—'); } }
  function today() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function refresh() { try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {} }

  /* ================= التصنيفات (متعددة المستويات) ================= */
  var DEF_CATS = [
    { id: 'CT-1', name: 'بقالة', parent: '' },
    { id: 'CT-2', name: 'مشروبات', parent: '' },
    { id: 'CT-3', name: 'منظفات', parent: '' },
    { id: 'CT-4', name: 'عناية', parent: '' },
    { id: 'CT-5', name: 'مخبوزات', parent: '' },
    { id: 'CT-6', name: 'معلبات', parent: '' },
    { id: 'CT-11', name: 'أرز ومكرونة', parent: 'CT-1' },
    { id: 'CT-12', name: 'زيوت وسمن', parent: 'CT-1' },
    { id: 'CT-21', name: 'مياه غازية', parent: 'CT-2' },
    { id: 'CT-22', name: 'عصائر', parent: 'CT-2' }
  ];
  function cats() {
    var l = kv(KVC);
    if (!Array.isArray(l) || !l.length) { l = DEF_CATS.slice(); kv(KVC, l); }
    return l;
  }
  function catById(id) { var l = cats(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function catKids(id) { return cats().filter(function (c) { return String(c.parent || '') === String(id || ''); }); }
  function catPath(id) {
    var out = [], c = catById(id), g = 0;
    while (c && g++ < 6) { out.unshift(c.name); c = catById(c.parent); }
    return out.join(' ← ');
  }
  function catDepth(id) { var d = 0, c = catById(id); while (c && d < 6) { d++; c = catById(c.parent); } return d; }
  function catOptions(sel, withAll) {
    var l = cats(), out = withAll ? '<option value="">كل الأقسام</option>' : '<option value="">بدون قسم</option>';
    function walk(parent, lvl) {
      l.filter(function (c) { return String(c.parent || '') === parent; }).forEach(function (c) {
        out += '<option value="' + esc(c.id) + '"' + (sel === c.id ? ' selected' : '') + '>' + esc((lvl ? '— ' : '') .repeat(lvl) + c.name) + '</option>';
        walk(c.id, lvl + 1);
      });
    }
    walk('', 0);
    return out;
  }
  function itemCatId(it) {
    if (it.catId && catById(it.catId)) return it.catId;
    var n = norm(it.cat || '');
    if (!n) return '';
    var l = cats(), hit = '';
    l.forEach(function (c) { if (norm(c.name) === n) hit = c.id; });
    return hit;
  }
  function catMatch(it, catId) {
    if (!catId) return true;
    var own = itemCatId(it);
    if (own === catId) return true;
    var c = catById(own), g = 0;
    while (c && g++ < 6) { if (String(c.parent || '') === catId) return true; c = catById(c.parent); }
    return false;
  }

  /* ================= الوحدات والتحويل ================= */
  var DEF_UNITS = [
    { id: 'UN-1', big: 'كيلو', small: 'جرام', factor: 1000 },
    { id: 'UN-2', big: 'لتر', small: 'مللي', factor: 1000 },
    { id: 'UN-3', big: 'علبة', small: 'قطعة', factor: 12 },
    { id: 'UN-4', big: 'كرتونة', small: 'قطعة', factor: 24 },
    { id: 'UN-5', big: 'قطعة', small: 'قطعة', factor: 1 }
  ];
  function units() {
    var l = kv(KVU);
    if (!Array.isArray(l) || !l.length) { l = DEF_UNITS.slice(); kv(KVU, l); }
    return l;
  }
  function unitOf(it) {
    var f = num(it.factor);
    return { big: String(it.unitBig || ''), small: String(it.unitSmall || it.unit || 'قطعة'), factor: f > 0 ? f : 1 };
  }
  function unitText(it) {
    var u = unitOf(it);
    if (u.factor > 1 && u.big) return u.big + ' = ' + fx(u.factor, 0) + ' ' + u.small;
    return u.small;
  }
  function stockText(it) { var u = unitOf(it); return fx(it.stock, 0) + ' ' + u.small; }

  /* ================= الأسعار ================= */
  function prices(it) {
    var p = (it && it.prices) || {};
    var retail = num(p.retail || it.priceRetail || it.price);
    var wholesale = num(p.wholesale || it.priceWholesale || retail);
    var min = num(p.min);
    var byC = (p.byCustomer && typeof p.byCustomer === 'object') ? p.byCustomer : {};
    return { retail: retail, wholesale: wholesale, min: min, byCustomer: byC };
  }
  function priceFor(it, customer) {
    var p = prices(it);
    if (customer && p.byCustomer[customer] != null && num(p.byCustomer[customer]) > 0) return { price: num(p.byCustomer[customer]), source: 'سعر خاص للعميل' };
    if (p.wholesale > 0 && p.wholesale < p.retail) return { price: p.wholesale, source: 'سعر جملة' };
    return { price: p.retail, source: 'سعر تجزئة' };
  }
  function costOf(it) {
    var u = unitOf(it), bc = num(it.buyCost);
    if (bc > 0 && u.factor > 0) return Math.round((bc / u.factor) * 100) / 100;
    return num(it.cost);
  }
  function marginOf(it) { var p = prices(it), c = costOf(it); if (!(p.retail > 0)) return 0; return (p.retail - c) / p.retail; }
  function marginTag(it) {
    var m = marginOf(it);
    var cls = m >= 0.25 ? 'ok' : m >= 0.1 ? 'warn' : 'bad';
    return '<span class="tag ' + cls + '">' + pct(m) + '</span>';
  }
  function supOf(it) {
    var l = Array.isArray(it.supplierLinks) ? it.supplierLinks.filter(function (s) { return s && String(s.name || '').trim(); }) : [];
    if (!l.length && String(it.supplier || '').trim()) l = [{ name: String(it.supplier).trim(), price: 0, lead: num(it.lead), primary: true }];
    return l;
  }
  function primarySup(it) {
    var l = supOf(it);
    for (var i = 0; i < l.length; i++) if (l[i].primary) return l[i].name;
    return l.length ? l[0].name : String(it.supplier || '');
  }
  /* حالة المورد الحقيقية: قبل كده أي صنف بلا مورد كان يبان «مورد واحد».
     لا مورد = خطوة ربط صريحة، واحد = باسمه، أكتر = عدد عروض بأسمائها. */
  function supplierLabel(it) {
    var l = supOf(it || {});
    if (!l.length) return { count: 0, short: 'لا مورد مسجل',
      label: 'لا مورد مسجل — اربط مورد من «تعديل الصنف» عشان مدة التوريد وسعر الشراء يتحسبوا صح' };
    if (l.length === 1) return { count: 1, short: 'مورد واحد: ' + l[0].name,
      label: 'مورد واحد: ' + l[0].name };
    return { count: l.length, short: fx(l.length, 0) + ' عروض موردين',
      label: fx(l.length, 0) + ' عروض موردين: ' + l.map(function (s) { return s.name; }).join(' · ') };
  }
  /* الصنف الطازج بالـid من المخزن: كائن ملتقط قبل بيع كاشير كان بيوري
     مخزون قديم في الكارت رغم إن البيع خصم فعلًا */
  function freshItem(it) {
    if (!it) return null;
    var l = items();
    for (var i = 0; i < l.length; i++)
      if (String(l[i].id) === String(it.id)) return l[i];
    return it;
  }
  function nextItemId(list) {
    var n = 1001;
    list.forEach(function (t) { var m = /^IT-(\d+)$/.exec(String(t.id || '')); if (m) n = Math.max(n, Number(m[1]) + 1); });
    return 'IT-' + n;
  }

  /* ================= الستايل المصغّر (بس للشبكة والكروت) ================= */
  function injectCSS() {
    if (document.getElementById('ipCSS')) return;
    var s = document.createElement('style');
    s.id = 'ipCSS';
    s.textContent = [
      '.ip-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(176px,1fr));gap:12px}',
      '.ip-card{background:var(--panel);border:1px solid var(--line);border-radius:var(--r);padding:10px;display:flex;flex-direction:column;gap:7px;cursor:pointer;text-align:right}',
      '.ip-card:hover{border-color:var(--gold2)}',
      '.ip-thumb{aspect-ratio:1/1;border-radius:9px;background:var(--surface-2,var(--panel2,#EEF2F7));display:grid;place-items:center;overflow:hidden;color:var(--muted);font-size:22px;font-weight:700;border:1px solid var(--line)}',
      '.ip-thumb img{width:100%;height:100%;object-fit:cover;display:block}',
      '.ip-thumb.sm{width:34px;height:34px;border-radius:7px;font-size:12px;flex:0 0 auto}',
      '.ip-name{font-size:13px;font-weight:700;line-height:1.5;color:var(--text);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}',
      '.ip-cat{font-size:10.5px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.ip-row{display:flex;justify-content:space-between;gap:6px;font-size:11px;color:var(--muted)}',
      '.ip-row b{color:var(--text);font-weight:700}',
      '.ip-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:auto}',
      '.ip-card-acts{display:flex;gap:6px;margin-top:2px}',
      '.ip-act-btn{flex:1 1 0;min-height:44px;min-width:44px;padding:10px 8px;font-size:13px;font-weight:700;justify-content:center}',
      '.ip-cell{display:flex;align-items:center;gap:8px;min-width:0}',
      '.ip-cell .t{min-width:0}',
      '.ip-cell .t b{display:block;font-weight:700;color:var(--text);white-space:normal}',
      '.ip-cell .t span{font-size:10.5px;color:var(--dim)}',
      '.ip-tabs{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}',
      '.ip-kpis{grid-template-columns:repeat(4,minmax(0,1fr))}',
      '.ip-kpis .kpi .v{font-size:clamp(18px,1.7vw,30px)}',
      '.ip-3{display:grid;gap:10px;grid-template-columns:repeat(3,minmax(0,1fr))}',
      '.ip-2{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}',
      '.ip-sec{border:1px solid var(--border);border-radius:10px;padding:11px 12px}',
      '.ip-sec h4{margin:0 0 9px;font-size:12px;color:var(--text-2);font-weight:700}',
      '.ip-sup{display:grid;grid-template-columns:1.4fr .8fr .7fr auto auto;gap:7px;align-items:center;margin-bottom:7px}',
      '.ip-cust{display:grid;grid-template-columns:1.4fr .9fr auto;gap:7px;align-items:center;margin-bottom:7px}',
      '.ip-preset{display:flex;gap:6px;flex-wrap:wrap}',
      '@media (max-width:600px){',
      '.ip-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}',
      '.ip-card{padding:8px;gap:6px}',
      '.ip-card .ip-thumb{aspect-ratio:4/3}',
      '.ip-name{font-size:12px}',
      '.ip-3,.ip-2{grid-template-columns:1fr}',
      '.ip-sup{grid-template-columns:1fr 1fr;gap:6px}',
      '.ip-cust{grid-template-columns:1fr 1fr}',
      '.ip-tabs .btn{flex:1 1 46%}',
      '.ip-kpis{grid-template-columns:repeat(2,minmax(0,1fr))!important;gap:9px!important}',
      '.ip-kpis .kpi{padding:10px 11px}',
      '}'
    ].join('');
    document.head.appendChild(s);
  }

  /* ================= رأس الصفحة والمؤشرات ================= */
  function kpi(k, v, d) {
    return '<div class="kpi"><div class="k"><span class="mono">' + esc(k) + '</span></div>' +
      '<div class="v num">' + v + '</div><div class="d">' + esc(d) + '</div></div>';
  }
  function stats() {
    var l = items(), withImg = 0, multiSup = 0, conv = 0, mSum = 0, low = 0;
    l.forEach(function (it) {
      if (it.img) withImg++;
      if (supOf(it).length > 1) multiSup++;
      if (unitOf(it).factor > 1) conv++;
      var m = marginOf(it);
      mSum += m;
      if (m < 0.1) low++;
    });
    return { count: l.length, withImg: withImg, multiSup: multiSup, conv: conv, low: low, avgMargin: l.length ? mSum / l.length : 0 };
  }
  function head() {
    var s = stats();
    var acts = '<button class="btn" data-ip="go-stock">شاشة المخزون</button>' +
      '<button class="btn" data-ip="tab" data-k="io">استيراد وتصدير</button>' +
      '<button class="btn primary" data-ip="new">صنف جديد</button>';
    return '<div class="page-head"><div><h1>' + TITLE + '</h1>' +
      '<div class="desc">وحدات وتحويل، أسعار تجزئة وجملة وسعر لكل عميل، صور، تصنيفات متعددة المستويات، موردين متعددين، وكارت صنف بحركته وهامشه — كل ده على نفس بيانات شاشة المخزون.</div></div>' +
      '<div class="actions">' + acts + '</div></div>' +
      '<div class="kpis ip-kpis">' +
      kpi('أصناف', fx(s.count, 0), 'في الكتالوج') +
      kpi('بصورة', fx(s.withImg, 0), 'من ' + fx(s.count, 0) + ' · ' + fx(s.multiSup, 0) + ' بموردين') +
      kpi('وحدات بتحويل', fx(s.conv, 0), 'بيع بالصغيرة') +
      kpi('متوسط الهامش', hid(pct(s.avgMargin)), canSee() ? (s.low ? fx(s.low, 0) + ' صنف تحت ١٠٪' : 'كله فوق ١٠٪') : 'محتاج صلاحية «حساس»') +
      '</div>';
  }
  var TABS = [
    { k: 'items', t: 'الأصناف' },
    { k: 'cats', t: 'التصنيفات' },
    { k: 'units', t: 'الوحدات' },
    { k: 'io', t: 'استيراد وتصدير' }
  ];
  function tabsRow() {
    return '<div class="ip-tabs">' + TABS.map(function (t) {
      return '<button class="btn' + (ST.tab === t.k ? ' primary' : '') + '" data-ip="tab" data-k="' + t.k + '" style="font-size:12.5px;padding:7px 12px">' + esc(t.t) + '</button>';
    }).join('') + '</div>';
  }

  /* ================= تبويب الأصناف ================= */
  function filtered() {
    var l = items().slice(), q = norm(ST.q);
    l = l.filter(function (it) {
      if (!catMatch(it, ST.cat)) return false;
      if (!q) return true;
      var hay = norm([it.name, it.barcode, it.sku, it.id, catPath(itemCatId(it)), primarySup(it)].join(' '));
      return hay.indexOf(q) > -1;
    });
    l.sort(function (a, b) {
      if (ST.sort === 'margin') return marginOf(a) - marginOf(b);
      if (ST.sort === 'stock') return num(b.stock) - num(a.stock);
      if (ST.sort === 'value') return num(b.stock) * costOf(b) - num(a.stock) * costOf(a);
      return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
    });
    return l;
  }
  function thumb(it, small) {
    var letter = esc(String(it.name || '؟').trim().charAt(0));
    var inner = it.img ? '<img alt="" data-img="' + esc(it.img) + '">' : letter;
    return '<div class="ip-thumb' + (small ? ' sm' : '') + '">' + inner + '</div>';
  }
  function gridCard(it) {
    var p = prices(it), u = unitOf(it);
    /* زر تعديل صريح على كل بطاقة شبكة (العرض الافتراضي): صاحب المحل على
       الموبايل مش لازم يكتشف عرض الجدول عشان يعدّل. الزر بيفتح نفس form()
       بتاع الجدول عبر data-ip="edit"، وأقرب [data-ip] للنقرة هو الزر نفسه
       فمش بيفتح كارت الصنف بالغلط. البطاقة نفسها لسه قابلة للنقر لفتح
       الكارت، بس من غير role=button حوالين أزرار (تفاعلي متداخل)، وزر
       «الكارت» بيخلي الكارت واصل بلوحة المفاتيح كمان. */
    return '<div class="ip-card" data-ip="card" data-id="' + esc(it.id) + '">' +
      thumb(it) +
      '<div class="ip-name">' + esc(it.name) + '</div>' +
      '<div class="ip-cat">' + esc(catPath(itemCatId(it)) || it.cat || 'بدون قسم') + '</div>' +
      '<div class="ip-row"><span>تجزئة</span><b>' + price(p.retail) + '</b></div>' +
      '<div class="ip-row"><span>جملة</span><b>' + price(p.wholesale) + '</b></div>' +
      '<div class="ip-row"><span>المخزون</span><b>' + fx(it.stock, 0) + ' ' + esc(u.small) + '</b></div>' +
      '<div class="ip-foot">' + marginTag(it) + '<span class="tag' + (supplierLabel(it).count ? '' : ' bad') + '" title="' + esc(supplierLabel(it).label) + '">' + esc(supplierLabel(it).short) + '</span></div>' +
      '<div class="ip-card-acts">' +
      '<button type="button" class="btn ghost ip-act-btn" data-ip="card" data-id="' + esc(it.id) + '" aria-label="فتح كارت صنف ' + esc(it.name) + '">الكارت</button>' +
      '<button type="button" class="btn primary ip-act-btn" data-ip="edit" data-id="' + esc(it.id) + '" aria-label="تعديل صنف ' + esc(it.name) + '">✎ تعديل</button>' +
      '</div>' +
      '</div>';
  }
  function tableRow(it) {
    var p = prices(it), u = unitOf(it), sups = supOf(it);
    return '<tr>' +
      '<td data-l="الصنف"><div class="ip-cell">' + thumb(it, true) + '<div class="t"><b>' + esc(it.name) + '</b><span>' + esc(it.barcode || it.sku || it.id) + ' · ' + esc(unitText(it)) + '</span></div></div></td>' +
      '<td data-l="القسم">' + esc(catPath(itemCatId(it)) || it.cat || '—') + '</td>' +
      '<td class="num" data-l="تجزئة">' + price(p.retail) + '</td>' +
      '<td class="num" data-l="جملة">' + hid(p.wholesale ? price(p.wholesale) : '<span style="color:var(--dim)">—</span>') + '</td>' +
      '<td class="num" data-l="أقل سعر">' + (p.min > 0 ? price(p.min) : '<span style="color:var(--dim)">—</span>') + '</td>' +
      '<td data-l="الهامش">' + hid(marginTag(it)) + '</td>' +
      '<td class="num" data-l="المخزون">' + fx(it.stock, 0) + ' <span style="font-size:10px;color:var(--dim)">' + esc(u.small) + '</span></td>' +
      '<td data-l="الموردين">' + esc(sups.length ? supplierLabel(it).label : 'لا مورد مسجل — اربطه من «تعديل»') + '</td>' +
      '<td data-l=""><div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" data-ip="card" data-id="' + esc(it.id) + '">الكارت</button>' +
      '<button class="btn sm ghost" data-ip="edit" data-id="' + esc(it.id) + '">تعديل</button></div></td>' +
      '</tr>';
  }
  function listHtml() {
    var l = filtered(), all = items();
    if (!all.length) {
      return '<div class="panel"><div class="empty"><h3>مفيش أصناف لسه</h3><p>ابدأ بصنف جديد، أو استورد ملف CSV من تبويب «استيراد وتصدير».</p>' +
        '<div style="margin-top:14px;display:flex;gap:8px;justify-content:center;flex-wrap:wrap"><button class="btn primary" data-ip="new">صنف جديد</button>' +
        '<button class="btn" data-ip="tab" data-k="io">استيراد CSV</button></div></div></div>';
    }
    if (!l.length) {
      return '<div class="panel"><div class="empty"><h3>مفيش نتيجة للفلتر ده</h3><p>جرّب كلمة تانية أو اختار «كل الأقسام».</p></div></div>';
    }
    if (ST.view === 'grid') return '<div class="ip-grid">' + l.map(gridCard).join('') + '</div>';
    return '<div class="panel"><div class="panel-head"><h2>الأصناف بالتفصيل</h2><div class="spacer"></div><span class="chip">' + fx(l.length, 0) + ' صنف</span></div>' +
      '<div class="tbl-wrap"><table class="qcards"><thead><tr><th>الصنف</th><th>القسم</th><th>تجزئة</th><th>جملة</th><th>أقل سعر</th><th>الهامش</th><th>المخزون</th><th>الموردين</th><th></th></tr></thead>' +
      '<tbody>' + l.map(tableRow).join('') + '</tbody></table></div></div>';
  }
  function countHtml() {
    return 'بتشوف <b>' + fx(filtered().length, 0) + '</b> من <b>' + fx(items().length, 0) + '</b> صنف · ' + fx(cats().length, 0) + ' قسم · الشبكة بتعرض الصور والأسعار، والجدول بيعرض كل الأعمدة. دوس على أي صنف يفتح كارت الصنف، وزر «تعديل» على كل بطاقة بيفتح تعديله مباشرة.';
  }
  function itemsTab() {
    return '<div class="panel" style="padding:12px 14px;margin-bottom:12px"><div style="display:flex;gap:9px;flex-wrap:wrap;align-items:center">' +
      '<input class="input" id="ipQ" type="search" placeholder="دوّر باسم الصنف أو الباركود…" value="' + esc(ST.q) + '" style="flex:1 1 210px;max-width:320px">' +
      '<select class="input" id="ipCat" style="flex:0 1 220px">' + catOptions(ST.cat, true) + '</select>' +
      '<select class="input" id="ipSort" style="flex:0 1 170px">' +
      [['name', 'ترتيب: الاسم'], ['margin', 'الأقل هامش'], ['stock', 'الأكبر مخزون'], ['value', 'الأعلى قيمة']].map(function (o) {
        return '<option value="' + o[0] + '"' + (ST.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>';
      }).join('') + '</select>' +
      '<div style="display:flex;gap:6px;margin-right:auto">' +
      '<button class="btn sm' + (ST.view === 'grid' ? ' primary' : '') + '" data-ip="view" data-k="grid">شبكة</button>' +
      '<button class="btn sm' + (ST.view === 'table' ? ' primary' : '') + '" data-ip="view" data-k="table">جدول</button>' +
      '</div></div></div>' +
      '<div class="qm-note" id="ipCount" style="margin-bottom:12px">' + countHtml() + '</div>' +
      '<div id="ipList">' + listHtml() + '</div>';
  }

  /* ================= الصور ================= */
  function loadImgs(root) {
    if (!root || !root.querySelectorAll) return;
    var imgs = root.querySelectorAll('img[data-img]');
    Array.prototype.forEach.call(imgs, function (img) {
      var id = img.getAttribute('data-img');
      if (!id || img.getAttribute('data-done')) return;
      img.setAttribute('data-done', '1');
      if (IMGCACHE[id]) { img.src = IMGCACHE[id]; return; }
      if (!window.QMedia || !window.QMedia.photoUrl) return;
      try {
        window.QMedia.photoUrl(id).then(function (url) { if (url) { IMGCACHE[id] = url; img.src = url; } }).catch(function () {});
      } catch (e) {}
    });
  }
  /* رفع صورة صنف: QMedia بيصغّرها (1600px / جودة 0.72) ويخزنها في مخزنه المنفصل */
  function attachPhoto(file, item, done) {
    return new Promise(function (resolve) {
      function fin(v) { try { if (done) done(v); } catch (e) {} resolve(v); }
      if (!window.QMedia || !window.QMedia.addPhoto) { toast('طبقة الصور مش محمّلة', true); fin(null); return; }
      if (!file) { fin(null); return; }
      if (!/^image\//.test(file.type || '')) { toast('الملف مش صورة', true); fin(null); return; }
      var jobId = item && item.id ? item.id : ('tmp-' + String(Date.now()));
      function go() {
        window.QMedia.addPhoto(file, { kind: 'item', jobId: jobId, jobType: 'item', by: me() }).then(function (r) {
          if (!r || !r.ok) { toast((r && r.msg) || 'فشل رفع الصورة', true); fin(null); return; }
          fin(r.ref);
        }).catch(function () { toast('فشل رفع الصورة', true); fin(null); });
      }
      if (window.QMedia.canAdd) {
        window.QMedia.canAdd(jobId).then(function (c) { if (c && c.ok) go(); else { toast((c && c.msg) || 'الحد الأقصى للصور', true); fin(null); } }).catch(go);
      } else go();
    });
  }

  /* ================= نموذج الصنف ================= */
  function supRow(s, idx, prim) {
    s = s || {};
    return '<div class="ip-sup" data-suprow>' +
      '<input class="input" data-f="sup-name" list="ipSupList" placeholder="اسم المورد — اختار من القايمة أو اكتب اسم مش في القايمة" value="' + esc(s.name || '') + '">' +
      '<input class="input" data-f="sup-price" inputmode="decimal" placeholder="سعر الشراء" value="' + (num(s.price) ? num(s.price) : '') + '">' +
      '<input class="input" data-f="sup-lead" inputmode="numeric" placeholder="مهلة (يوم)" value="' + (num(s.lead) ? num(s.lead) : '') + '">' +
      '<label class="qm-check" style="white-space:nowrap;font-size:11px"><input type="radio" name="ipPrim" data-f="sup-prim"' + (prim ? ' checked' : '') + '>أساسي</label>' +
      '<button type="button" class="btn sm ghost" data-ip="rm-sup">✕</button></div>';
  }
  function custRow(name, price) {
    var cs = (D().customers || []);
    return '<div class="ip-cust" data-custrow>' +
      '<select class="input" data-f="cust-name"><option value="">اختار عميل…</option>' +
      cs.map(function (c) { return '<option value="' + esc(c.name) + '"' + (c.name === name ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('') +
      (name && !cs.some(function (c) { return c.name === name; }) ? '<option value="' + esc(name) + '" selected>' + esc(name) + '</option>' : '') +
      '</select>' +
      '<input class="input" data-f="cust-price" inputmode="decimal" placeholder="السعر" value="' + (num(price) ? num(price) : '') + '">' +
      '<button type="button" class="btn sm ghost" data-ip="rm-cust">✕</button></div>';
  }
  function form(item) {
    var isNew = !item || !item.id;
    var it = item || {};
    var p = prices(it), u = unitOf(it), sups = supOf(it);
    var byC = Object.keys(p.byCustomer || {}).map(function (k) { return { n: k, v: p.byCustomer[k] }; });
    var presets = units().map(function (x) {
      return '<button type="button" class="btn sm" data-ip="preset" data-big="' + esc(x.big) + '" data-small="' + esc(x.small) + '" data-factor="' + fx(x.factor, 0) + '">' + esc(x.big) + ' = ' + fx(x.factor, 0) + ' ' + esc(x.small) + '</button>';
    }).join('');
    var body =
      '<div class="ip-sec"><h4>البيانات الأساسية</h4>' +
      '<div class="ip-2"><div><span class="qm-lbl">اسم الصنف *</span><input class="input" id="fName" value="' + esc(it.name || '') + '" placeholder="مثال: أرز مصري ٥ كيلو"></div>' +
      '<div><span class="qm-lbl">القسم</span><select class="input" id="fCat">' + catOptions(itemCatId(it), false) + '</select></div></div>' +
      '<div class="ip-3" style="margin-top:10px"><div><span class="qm-lbl">الباركود</span><input class="input" id="fBarcode" inputmode="numeric" value="' + esc(it.barcode || '') + '"></div>' +
      '<div><span class="qm-lbl">المخزون (بالوحدة الصغيرة)</span><input class="input" id="fStock" inputmode="decimal" value="' + (num(it.stock) || 0) + '"></div>' +
      '<div><span class="qm-lbl">بيع/يوم</span><input class="input" id="fDaily" inputmode="decimal" value="' + (num(it.daily) || 0) + '"></div></div></div>' +

      '<div class="ip-sec"><h4>الوحدة والتحويل — بتشتري بالكبيرة وتبيع بالصغيرة</h4>' +
      '<div class="ip-preset" id="fPresets">' + presets + '</div>' +
      '<div class="ip-3" style="margin-top:10px">' +
      '<div><span class="qm-lbl">الوحدة الكبيرة (شراء)</span><input class="input" id="fUBig" value="' + esc(u.big) + '" placeholder="كيلو"></div>' +
      '<div><span class="qm-lbl">الوحدة الصغيرة (بيع)</span><input class="input" id="fUSmall" value="' + esc(u.small) + '" placeholder="جرام"></div>' +
      '<div><span class="qm-lbl">معامل التحويل</span><input class="input" id="fFactor" inputmode="decimal" value="' + fx(u.factor, 0) + '"></div></div>' +
      '<div class="ip-3" style="margin-top:10px">' +
      '<div><span class="qm-lbl">سعر شراء الكبيرة</span><input class="input" id="fBuy" inputmode="decimal" value="' + (num(it.buyCost) || '') + '" placeholder="0"></div>' +
      '<div><span class="qm-lbl">التكلفة للصغيرة</span><input class="input" id="fCost" inputmode="decimal" value="' + (costOf(it) || '') + '"></div>' +
      '<div><span class="qm-lbl">الهامش الحالي</span><div class="input" id="fMargin" style="display:flex;align-items:center;font-weight:700">—</div></div></div>' +
      '<div class="qm-note" style="margin-top:9px">لو دخّلت سعر شراء الكبيرة، التكلفة للصغيرة بتتحسب لوحدها = سعر الشراء ÷ المعامل. تقدر تعدّلها بإيدك لو الشراء مش بالكبيرة.</div></div>' +

      '<div class="ip-sec"><h4>الأسعار</h4>' +
      '<div class="ip-3">' +
      '<div><span class="qm-lbl">سعر التجزئة *</span><input class="input" id="fRetail" inputmode="decimal" value="' + (p.retail || '') + '"></div>' +
      '<div><span class="qm-lbl">سعر الجملة</span><input class="input" id="fWhole" inputmode="decimal" value="' + (p.wholesale || '') + '"></div>' +
      '<div><span class="qm-lbl">أقل سعر بيع مسموح</span><input class="input" id="fMin" inputmode="decimal" value="' + (p.min || '') + '"></div></div>' +
      '<div class="qm-note" style="margin-top:9px">أقل سعر بيع هو الأرضية: الكاشير مش هيقدر ينزل تحته، والكارت بيحذّرك لو السعر الحالي تحته.</div></div>' +

      '<div class="ip-sec"><h4>سعر خاص لعميل</h4><div id="fCustRows">' + (byC.length ? byC.map(function (x) { return custRow(x.n, x.v); }).join('') : custRow('', '')) + '</div>' +
      '<button type="button" class="btn sm" data-ip="add-cust">أضف سعر عميل</button></div>' +

      '<div class="ip-sec"><h4>الموردين (أكتر من مورد للصنف)</h4>' +
      '<datalist id="ipSupList">' + ((D() && D().suppliers) || []).map(function (x) { return '<option value="' + esc(x.name || '') + '"></option>'; }).join('') + '</datalist>' +
      '<div class="qm-note" style="margin-bottom:9px">المورد اختياري — سيبه فاضي أو اختار مورد مسجل من القايمة أو اكتب اسم «مش في القايمة» بنفسك — الاسم بيتخزن على الصنف زي ما هو حتى لو قائمة الموردين فاضية أو المورد اتشال من السجل، وسعر الشراء والمهلة هنا مصدرهم ربط الصنف ده وقابلين للتعديل.</div><div id="fSupRows">' +
      (sups.length ? sups.map(function (s, i) { return supRow(s, i, s.primary || (!sups.some(function (x) { return x.primary; }) && i === 0)); }).join('') : supRow({}, 0, true)) +
      '</div><button type="button" class="btn sm" data-ip="add-sup">أضف مورد</button></div>' +

      '<div class="ip-sec"><h4>صورة الصنف</h4><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">' +
      '<div class="ip-thumb" id="fImgBox" style="width:74px;height:74px;font-size:20px">' + (it.img ? '<img alt="" data-img="' + esc(it.img) + '">' : '؟') + '</div>' +
      '<div style="display:flex;gap:7px;flex-wrap:wrap"><button type="button" class="btn sm" id="fImgPick">ارفع صورة من الجهاز</button>' +
      '<button type="button" class="btn sm ghost" id="fImgDel">امسح الصورة</button>' +
      '<input type="file" id="fImgFile" accept="image/*" style="display:none"></div></div>' +
      '<div class="qm-note" style="margin-top:9px">الصورة بتتصغّر تلقائيًا (أقصى بعد 1600 بكسل) وبتتحفظ في مخزن الصور على الجهاز، مش جوه سجل الصنف.</div></div>';

    var curImg = it.img || '';
    var api = window.QUI.modal({
      title: isNew ? 'صنف جديد' : 'تعديل صنف',
      sub: isNew ? 'كل حاجة هنا بتتحفظ في نفس بيانات المخزون' : esc(it.name) + ' · ' + esc(it.barcode || it.sku || it.id),
      okText: isNew ? 'أضف الصنف' : 'حفظ التعديل',
      body: body,
      onMount: function (h) {
        loadImgs(h);
        var q = function (id) { return h.querySelector('#' + id); };
        function recalc() {
          var f = num(q('fFactor').value) || 1, buy = num(q('fBuy').value), cost = num(q('fCost').value);
          if (buy > 0) cost = Math.round((buy / f) * 100) / 100;
          var retail = num(q('fRetail').value);
          var mEl = q('fMargin');
          if (mEl) {
            if (retail > 0) {
              var m = (retail - cost) / retail;
              mEl.textContent = pct(m) + ' · ' + price(retail - cost);
              mEl.style.color = m >= 0.25 ? 'var(--success-text,#48D597)' : m >= 0.1 ? 'var(--warning-text,#D8B778)' : 'var(--danger-text,#F4717F)';
            } else mEl.textContent = '—';
          }
        }
        ['fFactor', 'fBuy', 'fCost', 'fRetail'].forEach(function (id) { var e = q(id); if (e) e.addEventListener('input', recalc); });
        recalc();
        var pick = q('fImgPick'), file = q('fImgFile');
        if (pick && file) {
          pick.onclick = function () { file.click(); };
          file.onchange = function () {
            var f = file.files && file.files[0];
            if (!f) return;
            attachPhoto(f, it, function (ref) {
              curImg = ref.id;
              var box = q('fImgBox');
              if (box) box.innerHTML = '<img alt="" data-img="' + esc(ref.id) + '">';
              loadImgs(h);
              toast('اترفعت الصورة');
            });
          };
        }
        var del = q('fImgDel');
        if (del) del.onclick = function () {
          curImg = '';
          var box = q('fImgBox');
          if (box) box.textContent = '؟';
          toast('هتتشال لما تحفظ');
        };
        h.addEventListener('click', function (ev) {
          var t = ev.target.closest ? ev.target.closest('[data-ip]') : null;
          if (!t) return;
          var a = t.getAttribute('data-ip');
          if (a === 'add-sup') { var host = q('fSupRows'); if (host) host.insertAdjacentHTML('beforeend', supRow({}, 0, false)); }
          else if (a === 'rm-sup') { var r = t.closest('[data-suprow]'); if (r) r.remove(); /* المورد اختياري: آخر صف يتشال، و«أضف مورد» بيرجّعه */ }
          else if (a === 'add-cust') { var ch = q('fCustRows'); if (ch) ch.insertAdjacentHTML('beforeend', custRow('', '')); }
          else if (a === 'rm-cust') { var r2 = t.closest('[data-custrow]'); if (r2) r2.remove(); }
          else if (a === 'preset') {
            q('fUBig').value = t.getAttribute('data-big');
            q('fUSmall').value = t.getAttribute('data-small');
            q('fFactor').value = t.getAttribute('data-factor');
            recalc();
          }
        });
      },
      onOk: function (h, m) {
        if (!canEdit()) { m.msg('محتاج صلاحية «المخزون» — كلّم المالك', true); return false; }
        var name = String(h.querySelector('#fName').value || '').trim();
        if (!name) { m.msg('اكتب اسم الصنف', true); return false; }
        var dup = items().some(function (x) { return x.id !== it.id && norm(x.name) === norm(name); });
        if (dup) { m.msg('فيه صنف بنفس الاسم — عدّل رصيده من الجرد', true); return false; }
        var factor = num(h.querySelector('#fFactor').value) || 1;
        if (factor <= 0) { m.msg('معامل التحويل لازم أكبر من صفر', true); return false; }
        var retail = num(h.querySelector('#fRetail').value);
        if (!(retail > 0)) { m.msg('سعر التجزئة لازم أكبر من صفر', true); return false; }
        var wholesale = num(h.querySelector('#fWhole').value) || retail;
        var min = num(h.querySelector('#fMin').value);
        if (min > 0 && min > retail) { m.msg('أقل سعر بيع مش ممكن يكون أكبر من سعر التجزئة', true); return false; }
        if (min > 0 && min > wholesale) { m.msg('أقل سعر بيع مش ممكن يكون أكبر من سعر الجملة', true); return false; }
        var buy = num(h.querySelector('#fBuy').value);
        var cost = buy > 0 ? Math.round((buy / factor) * 100) / 100 : num(h.querySelector('#fCost').value);
        var stock = num(h.querySelector('#fStock').value);
        if (stock < 0) { m.msg('المخزون مش ممكن يكون بالسالب', true); return false; }
        var daily = num(h.querySelector('#fDaily').value);
        var barcode = String(h.querySelector('#fBarcode').value || '').trim();
        if (barcode && items().some(function (x) { return x.id !== it.id && String(x.barcode || '') === barcode; })) { m.msg('الباركود ده مستخدم لصنف تاني', true); return false; }
        var byC = {};
        Array.prototype.forEach.call(h.querySelectorAll('[data-custrow]'), function (r) {
          var n = r.querySelector('[data-f="cust-name"]').value, v = num(r.querySelector('[data-f="cust-price"]').value);
          if (n && v > 0) byC[n] = v;
        });
        var links = [], primName = '';
        Array.prototype.forEach.call(h.querySelectorAll('[data-suprow]'), function (r) {
          var n = String(r.querySelector('[data-f="sup-name"]').value || '').trim();
          if (!n) return;
          var pr = num(r.querySelector('[data-f="sup-price"]').value), ld = num(r.querySelector('[data-f="sup-lead"]').value);
          var isPrim = r.querySelector('[data-f="sup-prim"]').checked;
          links.push({ name: n, price: pr, lead: ld, primary: isPrim });
          if (isPrim) primName = n;
        });
        /* المورد اختياري (Origin): صنف من غير مورد بيتحفظ عادي، واسم «مش في القايمة»
           بيتخزن زي ما هو من الـdatalist — مش بنقفل الحفظ ولا بنفرض سعر/مهلة ملف المورد. */
        if (!links.length) primName = '';
        else if (!primName) { primName = links[0].name; links[0].primary = true; }
        var catId = h.querySelector('#fCat').value;
        var cat = catId ? (catById(catId) || {}).name : 'عام';
        var d = D(), list = Array.isArray(d.items) ? d.items : [];
        /* القاعدة هي السجل الحالي وقت الحفظ، مش نسخة وقت فتح النموذج: بيعة أو
           مزامنة واردة أثناء التحرير ما تتغطاش بقيم قديمة. المخزون بالذات:
           اللي ما اتلمسش في النموذج يفضل على الحالي (20 في النموذج و19 بعد
           بيعة = يتحفظ 19)، واللي اتعدل يطبق كفرق فوق الحالي مش قيمة مطلقة. */
        var idx = -1;
        for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(it.id)) { idx = i; break; }
        var fresh = idx > -1 ? list[idx] : null;
        var rec = fresh ? JSON.parse(JSON.stringify(fresh))
          : (it.id ? JSON.parse(JSON.stringify(it)) : { id: nextItemId(list), extra: {}, variant: {} });
        var stockFinal = fresh ? Math.max(0, num(fresh.stock) + (stock - num(it.stock))) : stock;
        rec.name = name;
        rec.cat = cat || 'عام';
        rec.catId = catId || '';
        rec.barcode = barcode;
        rec.sku = rec.sku || rec.id;
        rec.unitBig = String(h.querySelector('#fUBig').value || '').trim();
        rec.unitSmall = String(h.querySelector('#fUSmall').value || '').trim() || 'قطعة';
        rec.unit = rec.unitSmall;
        rec.factor = factor;
        rec.buyCost = buy;
        rec.cost = cost;
        rec.stock = stockFinal;
        rec.daily = daily;
        rec.days = daily > 0 ? Math.round((stockFinal / daily) * 10) / 10 : 999;
        rec.price = retail;
        rec.priceRetail = retail;
        rec.priceWholesale = wholesale;
        rec.prices = { retail: retail, wholesale: wholesale, min: min, byCustomer: byC };
        rec.supplierLinks = links;
        rec.supplier = primName;
        var primLink = links.filter(function (x) { return x.name === primName; })[0];
        rec.lead = primLink && num(primLink.lead) > 0 ? num(primLink.lead) : null; /* مجهولة = null مش صفر */
        rec.img = curImg || '';
        if (idx > -1) list[idx] = rec; else list.push(rec);
        d.items = list;
        if (!saveD(d)) { m.msg('الحفظ فشل — مفيش تغيير محفوظ', true); return false; }
        audit((it.id ? 'تعديل صنف: ' : 'صنف جديد: ') + name + ' — ' + price(retail));
        toast(it.id ? 'اتحفظ تعديل ' + name : 'اتضاف الصنف: ' + name);
        refresh();
        render();
      }
    });
    return api;
  }

  /* ================= كارت الصنف ================= */
  /* حركة الصنف من مصدر المبيعات الموحد QD.salesRows (طلبات + كاشير + يدوي)
     بسطورها المربوطة بـid/sku/barcode/اسم وحيد، ناقص مرتجعات الكاشير.
     قبل كده كانت بتقرا d.orders المسطحة بس، فبيع كاشير 30 يوم يبان صفر
     والمخزون ناقص والحركة صفر في نفس الكارت. */
  function movements(it0) {
    var it = freshItem(it0) || it0 || {};
    var d = D(), entries = [];
    var canon = String(it.id || it.sku || '');
    var rows = null;
    try { rows = (window.QD && window.QD.salesRows) ? window.QD.salesRows(d) : null; } catch (e) { rows = null; }
    if (rows) {
      rows.forEach(function (r) {
        (r.lines || []).forEach(function (l) {
          if (String(l.itemId || '') !== canon) return;
          entries.push({ date: r.date || '', customer: r.customer || '—', qty: num(l.qty),
            total: num(l.total), cost: l.cost == null ? null : num(l.cost),
            status: r.status || '—', ref: r.id || '', kind: 'بيع', source: r.source || '' });
        });
      });
    } else {
      (d.orders || []).forEach(function (o) {
        if (o.itemId !== it.id && String(o.item || '') !== String(it.name || '')) return;
        entries.push({ date: o.date || '', customer: o.customer || '—', qty: num(o.qty),
          total: num(o.total), cost: o.cost == null ? null : num(o.cost),
          status: o.status || '—', ref: o.id || '', kind: 'بيع', source: 'طلب' });
      });
    }
    /* مرتجعات: سطر الإشعار يتربط بنفس قواعد salesRows (مرجع صريح ثم اسم
       وحيد) وينقص الكمية والإيراد — مرتجع ما يفضلش بيعًا في الحركة */
    try {
      var cns = (window.QRetail && window.QRetail.creditNotes) ? window.QRetail.creditNotes() : [];
      var nameCount = items().filter(function (x) { return norm(x.name) === norm(it.name); }).length;
      (cns || []).forEach(function (cn) {
        var day = '';
        try { day = window.QDay ? window.QDay.iso(new Date(cn.at)) : String(cn.at || '').slice(0, 10); } catch (e2) {}
        (cn.lines || []).forEach(function (l) {
          var linked = false;
          try {
            if (window.QD && window.QD.resolveItemId)
              linked = String(window.QD.resolveItemId(d, [l.itemId, l.sku, l.barcode], l.label || l.name) || '') === canon;
          } catch (e3) {}
          if (!linked) {
            var refs = [l.itemId, l.sku, l.barcode].map(function (x) { return String(x || ''); });
            linked = refs.indexOf(canon) > -1 ||
              (it.sku && refs.indexOf(String(it.sku)) > -1) ||
              (it.barcode && refs.indexOf(String(it.barcode)) > -1) ||
              (nameCount === 1 && norm(l.label || l.name) === norm(it.name));
          }
          if (!linked) return;
          var amt = num(l.base) + num(l.vat);
          if (!amt && cn.lines.length === 1) amt = num(cn.refundTotal);
          entries.push({ date: day, customer: cn.client || '—', qty: -Math.abs(num(l.qty)),
            total: -Math.abs(amt), cost: null, status: 'مرتجع',
            ref: cn.creditNote || '', kind: 'مرتجع', source: 'إشعار مرتجع' });
        });
      });
    } catch (e4) {}
    entries.sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var from = new Date(); from.setDate(from.getDate() - 29);
    var fromIso = window.QDay ? window.QDay.iso(from) : today();
    var win = entries.filter(function (o) { return String(o.date || '') >= fromIso; });
    var qty = 0, rev = 0, cst = 0, costKnown = win.length > 0;
    win.forEach(function (o) {
      qty += num(o.qty); rev += num(o.total);
      if (o.cost == null) { if (o.kind === 'بيع') costKnown = false; }
      else cst += num(o.cost);
    });
    return { last: entries.slice(0, 8), total: entries.length,
      qty30: Math.round(qty * 100) / 100, rev30: Math.round(rev * 100) / 100,
      profit30: costKnown ? Math.round((rev - cst) * 100) / 100 : null,
      costKnown: costKnown, fromIso: fromIso, stock: num(it.stock) };
  }
  function card(it0) {
    if (!it0) return;
    var it = freshItem(it0); /* مخزون/أسعار/موردين طازجة بالـid وقت فتح الكارت */
    var p = prices(it), u = unitOf(it), sups = supOf(it), c = costOf(it), m = marginOf(it), mv = movements(it);
    var custs = (D().customers || []).map(function (x) { return x.name; });
    var custRows = Object.keys(p.byCustomer || {}).length
      ? Object.keys(p.byCustomer).map(function (k) { return '<tr><td>' + esc(k) + '</td><td class="num">' + price(p.byCustomer[k]) + '</td></tr>'; }).join('')
      : '<tr><td colspan="2" style="color:var(--text-2)">مفيش أسعار خاصة مسجّلة</td></tr>';
    var supRows = sups.length ? sups.map(function (s) {
      return '<tr><td>' + esc(s.name) + (s.primary ? ' <span class="tag ok">أساسي</span>' : '') + '</td><td class="num">' + (num(s.price) ? price(s.price) : '—') + '</td><td class="num">' + (num(s.lead) ? fx(s.lead, 0) + ' يوم' : '—') + '</td></tr>';
    }).join('') : '<tr><td colspan="3" style="color:var(--text-2)">لا مورد مسجل — دوس «تعديل الصنف» تحت واربط مورد باسمه وسعر شرائه ومدة توريده، وإلا نقطة إعادة الطلب هتشتغل بمدة افتراضية معلّمة</td></tr>';
    var mvRows = mv.last.length ? mv.last.map(function (o) {
      return '<tr><td>' + esc(adate(o.date)) + '</td><td>' + esc(o.customer || '—') +
        (o.ref ? '<div style="font-size:10.5px;color:var(--text-2)">' + esc(o.kind || '') + ' ' + esc(o.ref) + '</div>' : '') +
        '</td><td class="num">' + fx(o.qty, 0) + '</td><td class="num">' + money(o.total) + '</td><td><span class="tag ' + (o.status === 'مدفوع' ? 'ok' : o.status === 'متأخر' || o.kind === 'مرتجع' ? 'bad' : 'warn') + '">' + esc(o.status || '—') + '</span></td></tr>';
    }).join('') : '<tr><td colspan="5" style="color:var(--text-2)">مفيش حركة مسجّلة على الصنف ده — أول بيع كاشير أو طلب هيظهر هنا وينقص المخزون في نفس الكارت</td></tr>';
    var belowMin = p.min > 0 && p.retail < p.min;
    var body =
      '<div style="display:flex;gap:14px;align-items:flex-start;flex-wrap:wrap">' +
      '<div class="ip-thumb" style="width:104px;height:104px;font-size:26px">' + (it.img ? '<img alt="" data-img="' + esc(it.img) + '">' : esc(String(it.name || '؟').charAt(0))) + '</div>' +
      '<div style="flex:1 1 200px;min-width:0">' +
      '<div style="font-size:15px;font-weight:800;color:var(--text)">' + esc(it.name) + '</div>' +
      '<div style="font-size:11.5px;color:var(--text-2);margin-top:4px">' + esc(catPath(itemCatId(it)) || it.cat || 'بدون قسم') + ' · ' + esc(it.barcode || it.sku || it.id) + '</div>' +
      '<div class="ip-tagline">' + marginTag(it) + '<span class="tag">' + esc(unitText(it)) + '</span>' +
      '<span class="tag ' + (num(it.stock) > 0 ? 'ok' : 'bad') + '">المخزون ' + stockText(it) + '</span>' +
      '<span class="tag' + (supplierLabel(it).count ? '' : ' bad') + '">' + esc(supplierLabel(it).short) + '</span>' +
      (it.expiryDaysCalc != null || it.expiryDays != null
        ? '<span class="tag ' + (num(it.expiryDaysCalc != null ? it.expiryDaysCalc : it.expiryDays) <= 0 ? 'bad' : num(it.expiryDaysCalc != null ? it.expiryDaysCalc : it.expiryDays) <= 14 ? 'warn' : 'ok') + '">صلاحية ' +
          fx(it.expiryDaysCalc != null ? it.expiryDaysCalc : it.expiryDays, 0) + ' يوم</span>'
        : it.expiry ? '<span class="tag">صلاحية حتى ' + esc(adate(it.expiry)) + '</span>' : '') +
      (belowMin ? '<span class="tag bad">السعر تحت الأرضية</span>' : '') + '</div></div></div>' +

      '<div class="ip-3" style="margin-top:14px">' +
      '<div class="ip-sec"><h4>سعر التجزئة</h4><div style="font-size:17px;font-weight:800">' + price(p.retail) + '</div></div>' +
      '<div class="ip-sec"><h4>سعر الجملة</h4><div style="font-size:17px;font-weight:800">' + hid(price(p.wholesale)) + '</div></div>' +
      '<div class="ip-sec"><h4>أقل سعر مسموح</h4><div style="font-size:17px;font-weight:800">' + (p.min > 0 ? price(p.min) : '—') + '</div></div>' +
      '</div>' +
      '<div class="ip-3" style="margin-top:10px">' +
      '<div class="ip-sec"><h4>التكلفة للصغيرة</h4><div style="font-size:17px;font-weight:800">' + hid(price(c)) + '</div>' + (num(it.buyCost) ? '<div style="font-size:10.5px;color:var(--text-2);margin-top:3px">شراء ' + esc(u.big) + ': ' + price(it.buyCost) + '</div>' : '') + '</div>' +
      '<div class="ip-sec"><h4>الهامش</h4><div style="font-size:17px;font-weight:800">' + hid(pct(m)) + '</div><div style="font-size:10.5px;color:var(--text-2);margin-top:3px">' + price(p.retail - c) + ' للوحدة</div></div>' +
      '<div class="ip-sec"><h4>حركة ٣٠ يوم (بيع − مرتجع)</h4><div style="font-size:17px;font-weight:800">' + fx(mv.qty30, 0) + ' ' + esc(u.small) + '</div><div style="font-size:10.5px;color:var(--text-2);margin-top:3px">صافي مبيعات ' + money(mv.rev30) + ' · ' +
      (mv.profit30 == null ? 'الربح مش متاح (تكلفة سطر بيع مش مسجلة)' : 'ربح ' + money(mv.profit30)) +
      ' · من ' + esc(adate(mv.fromIso)) + ' · مصدر موحد كاشير/طلبات/يدوي</div></div>' +
      '</div>' +

      '<div class="ip-sec" style="margin-top:12px"><h4>سعر العميل — اعرف السعر الفعلي قبل ما تبيع</h4>' +
      '<div class="ip-2"><select class="input" id="cLook"><option value="">اختار عميل…</option>' + custs.map(function (n) { return '<option value="' + esc(n) + '">' + esc(n) + '</option>'; }).join('') + '</select>' +
      '<div class="input" id="cPrice" style="display:flex;align-items:center;font-weight:700">' + price(p.retail) + ' <span style="font-weight:400;font-size:11px;color:var(--text-2);margin-right:6px">تجزئة</span></div></div>' +
      '<table style="margin-top:10px"><thead><tr><th>عميل</th><th>سعره</th></tr></thead><tbody>' + custRows + '</tbody></table></div>' +

      '<div class="ip-sec" style="margin-top:12px"><h4>الموردين — ' + esc(supplierLabel(it).label) + '</h4>' +
      '<table><thead><tr><th>المورد</th><th>سعر الشراء</th><th>المهلة</th></tr></thead><tbody>' + supRows + '</tbody></table></div>' +

      '<div class="ip-sec" style="margin-top:12px"><h4>آخر الحركات (' + fx(mv.total, 0) + ' حركة مسجّلة)</h4>' +
      '<table><thead><tr><th>التاريخ</th><th>العميل</th><th>الكمية</th><th>الإجمالي</th><th>الحالة</th></tr></thead><tbody>' + mvRows + '</tbody></table></div>';

    window.QUI.modal({
      title: 'كارت الصنف',
      sub: esc(it.name) + ' · ' + esc(it.id),
      okText: 'تعديل الصنف',
      cancelText: 'إغلاق',
      body: body,
      onMount: function (h) {
        loadImgs(h);
        var sel = h.querySelector('#cLook'), out = h.querySelector('#cPrice');
        if (sel && out) sel.onchange = function () {
          var r = priceFor(it, sel.value);
          out.innerHTML = price(r.price) + ' <span style="font-weight:400;font-size:11px;color:var(--text-2);margin-right:6px">' + esc(r.source) + '</span>';
        };
      },
      onOk: function (h, api) {
        /* نقفل الكارت الأول ونرجّع false عشان المودال ما يقفلش فورم التعديل بعد ما يفتح (Origin).
           إغلاق QUI غير متزامن بالموشن، وjs__ui.js بيحرس finish من مسح مودال جديد اتفتح مكانه. */
        try { if (api && api.close) api.close(); } catch (e) {}
        setTimeout(function () { try { form(freshItem(it)); } catch (e2) {} }, 60);
        return false;
      }
    });
  }

  /* ================= تبويب التصنيفات ================= */
  function catsTab() {
    var l = cats(), list = items();
    function countIn(id) { return list.filter(function (it) { return itemCatId(it) === id; }).length; }
    var rows = l.map(function (c) {
      var depth = catDepth(c.id) - 1;
      return '<tr>' +
        '<td data-l="القسم"><b>' + esc(('— '.repeat(Math.max(0, depth)) + c.name)) + '</b></td>' +
        '<td data-l="الأب">' + esc(c.parent ? (catById(c.parent) || {}).name || '—' : 'قسم رئيسي') + '</td>' +
        '<td class="num" data-l="أصناف">' + fx(countIn(c.id), 0) + '</td>' +
        '<td class="num" data-l="فروع">' + fx(catKids(c.id).length, 0) + '</td>' +
        '<td data-l=""><div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button class="btn sm ghost" data-ip="cat-edit" data-id="' + esc(c.id) + '">تعديل</button>' +
        '<button class="btn sm ghost" data-ip="cat-del" data-id="' + esc(c.id) + '">حذف</button></div></td></tr>';
    }).join('');
    return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>شجرة التصنيفات</h2><div class="spacer"></div><span class="chip">' + fx(l.length, 0) + ' قسم</span></div>' +
      '<div class="tbl-wrap"><table class="qcards"><thead><tr><th>القسم</th><th>الأب</th><th>أصناف</th><th>فروع</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="5" style="color:var(--text-2)">مفيش أقسام</td></tr>') + '</tbody></table></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>أضف قسم أو فرع قسم</h2></div><div style="padding:14px">' +
      '<div class="ip-2"><div><span class="qm-lbl">اسم القسم</span><input class="input" id="catName" placeholder="مثال: زيوت وسمن"></div>' +
      '<div><span class="qm-lbl">تحت قسم</span><select class="input" id="catParent">' + catOptions('', false) + '</select></div></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" data-ip="cat-add">أضف القسم</button>' +
      '<span class="chip">مستويين أو أكتر: قسم ← فرع قسم ← فرع فرع</span></div>' +
      '<div class="qm-note" style="margin-top:10px">الصنف بيتربط بقسم واحد، والقسم بيورّث فروعه: فلتر «بقالة» بيجيب أصناف «أرز ومكرونة» كمان. حذف قسم فيه أصناف أو فروع مرفوض.</div>' +
      '</div></div>';
  }

  /* ================= تبويب الوحدات ================= */
  function unitsTab() {
    var us = units(), list = items();
    var rows = us.map(function (x) {
      var used = list.filter(function (it) { var u = unitOf(it); return u.big === x.big && u.small === x.small && u.factor === num(x.factor); }).length;
      return '<tr><td data-l="الوحدة"><b>' + esc(x.big) + '</b> = ' + fx(x.factor, 0) + ' ' + esc(x.small) + '</td>' +
        '<td class="num" data-l="المعامل">' + fx(x.factor, 0) + '</td>' +
        '<td class="num" data-l="أصناف بتستخدمها">' + fx(used, 0) + '</td>' +
        '<td data-l=""><button class="btn sm ghost" data-ip="unit-del" data-id="' + esc(x.id) + '">حذف</button></td></tr>';
    }).join('');
    var itemRows = list.slice().sort(function (a, b) { return num(unitOf(b).factor) - num(unitOf(a).factor); }).slice(0, 40).map(function (it) {
      var u = unitOf(it);
      return '<tr><td data-l="الصنف">' + esc(it.name) + '</td><td data-l="الوحدة">' + esc(unitText(it)) + '</td>' +
        '<td class="num" data-l="تكلفة الكبيرة">' + (num(it.buyCost) ? price(it.buyCost) : '—') + '</td>' +
        '<td class="num" data-l="تكلفة الصغيرة">' + price(costOf(it)) + '</td>' +
        '<td data-l=""><button class="btn sm ghost" data-ip="edit" data-id="' + esc(it.id) + '">تعديل</button></td></tr>';
    }).join('');
    return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>وحدات القياس الجاهزة</h2><div class="spacer"></div><span class="chip">' + fx(us.length, 0) + ' وحدة</span></div>' +
      '<div class="tbl-wrap"><table class="qcards"><thead><tr><th>الوحدة</th><th>المعامل</th><th>أصناف بتستخدمها</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" style="color:var(--text-2)">مفيش وحدات</td></tr>') + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>أضف وحدة</h2></div><div style="padding:14px">' +
      '<div class="ip-3"><div><span class="qm-lbl">الوحدة الكبيرة</span><input class="input" id="unBig" placeholder="كرتونة"></div>' +
      '<div><span class="qm-lbl">الوحدة الصغيرة</span><input class="input" id="unSmall" placeholder="قطعة"></div>' +
      '<div><span class="qm-lbl">كام صغيرة في الكبيرة</span><input class="input" id="unFactor" inputmode="decimal" placeholder="24"></div></div>' +
      '<div style="margin-top:12px"><button class="btn primary" data-ip="unit-add">أضف الوحدة</button></div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>أصناف بوحدات تحويل</h2><div class="spacer"></div><span class="chip">أول ٤٠ صنف</span></div>' +
      '<div class="tbl-wrap"><table class="qcards"><thead><tr><th>الصنف</th><th>الوحدة</th><th>تكلفة الكبيرة</th><th>تكلفة الصغيرة</th><th></th></tr></thead><tbody>' +
      (itemRows || '<tr><td colspan="5" style="color:var(--text-2)">مفيش أصناف</td></tr>') + '</tbody></table></div></div>';
  }

  /* ================= استيراد وتصدير ملف ================= */
  var CSV_COLS = [
    ['code', 'الكود'], ['name', 'اسم الصنف'], ['cat', 'القسم'], ['sub', 'الفرع'], ['barcode', 'الباركود'],
    ['ubig', 'الوحدة الكبيرة'], ['usmall', 'الوحدة الصغيرة'], ['factor', 'معامل التحويل'],
    ['buy', 'سعر شراء الكبيرة'], ['cost', 'التكلفة للصغيرة'], ['retail', 'سعر التجزئة'], ['wholesale', 'سعر الجملة'],
    ['min', 'أقل سعر بيع'], ['stock', 'المخزون'], ['daily', 'بيع/يوم'], ['sup', 'المورد الأساسي'], ['sups', 'موردين'], ['img', 'صورة']
  ];
  var SYN = {
    code: ['كود', 'الكود', 'رمز', 'sku', 'code', 'id'],
    name: ['اسم الصنف', 'الصنف', 'الاسم', 'اسم', 'name', 'item', 'product'],
    cat: ['القسم', 'قسم', 'الفئة', 'category', 'cat', 'group'],
    sub: ['الفرع', 'فرع', 'sub', 'subcategory'],
    barcode: ['الباركود', 'باركود', 'barcode', 'ean'],
    ubig: ['الوحدة الكبيرة', 'وحدة كبيرة', 'وحدة الشراء', 'big unit', 'purchase unit'],
    usmall: ['الوحدة الصغيرة', 'وحدة صغيرة', 'وحدة البيع', 'small unit', 'sale unit', 'unit'],
    factor: ['معامل التحويل', 'المعامل', 'معامل', 'factor', 'conversion'],
    buy: ['سعر شراء الكبيرة', 'سعر الشراء', 'شراء', 'buy', 'purchase'],
    cost: ['التكلفة للصغيرة', 'التكلفة', 'تكلفة', 'cost'],
    retail: ['سعر التجزئة', 'سعر البيع', 'السعر', 'retail', 'price', 'sell'],
    wholesale: ['سعر الجملة', 'الجملة', 'جملة', 'wholesale'],
    min: ['أقل سعر بيع', 'اقل سعر', 'أقل سعر', 'min', 'floor'],
    stock: ['المخزون', 'الكمية', 'كمية', 'stock', 'qty', 'quantity'],
    daily: ['بيع/يوم', 'معدل البيع', 'daily'],
    sup: ['المورد الأساسي', 'المورد', 'مورد', 'supplier', 'vendor'],
    sups: ['موردين', 'الموردين', 'suppliers'],
    img: ['صورة', 'الصورة', 'image', 'photo']
  };
  function csvCell(v) { var s = String(v == null ? '' : v); if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; /* منع حقن صيغ CSV */ return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function csvText(rows) { return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n'); }
  function download(name, text, mime) {
    try {
      var b = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
      var u = URL.createObjectURL(b), a = document.createElement('a');
      a.href = u; a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(u); a.remove(); }, 1500);
      return true;
    } catch (e) { toast('التنزيل فشل', true); return false; }
  }
  function exportRows() {
    var out = [CSV_COLS.map(function (c) { return c[1]; })];
    items().forEach(function (it) {
      var p = prices(it), u = unitOf(it), sups = supOf(it);
      var sub = '', cid = itemCatId(it), cc = catById(cid);
      if (cc && cc.parent) sub = (catById(cc.parent) || {}).name || '';
      out.push([it.id, it.name, cc ? cc.name : (it.cat || ''), sub, it.barcode || '', u.big, u.small, u.factor,
        num(it.buyCost) || '', costOf(it), p.retail, p.wholesale, p.min || '', num(it.stock), num(it.daily),
        primarySup(it), sups.map(function (s) { return s.name; }).join(' | '), it.img ? 'نعم' : 'لا']);
    });
    return out;
  }
  function parseCSV(text) {
    var t = String(text || '').replace(/^\ufeff/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    var head0 = t.split('\n')[0] || '';
    var counts = [[',', (head0.match(/,/g) || []).length], [';', (head0.match(/;/g) || []).length], ['\t', (head0.match(/\t/g) || []).length]];
    counts.sort(function (a, b) { return b[1] - a[1]; });
    var dl = counts[0][1] > 0 ? counts[0][0] : ',';
    var rows = [], row = [], cell = '', q = false, i;
    for (i = 0; i < t.length; i++) {
      var ch = t[i];
      if (q) {
        if (ch === '"') { if (t[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === dl) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell.length || row.length) { row.push(cell); rows.push(row); }
    return rows.filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
  }
  function mapHead(head) {
    var map = {};
    head.forEach(function (h, i) {
      var nh = norm(h);
      if (!nh) return;
      var best = '', score = 0;
      Object.keys(SYN).forEach(function (k) {
        SYN[k].forEach(function (w) {
          var nw = norm(w);
          if (!nw) return;
          var s = nh === nw ? 100 : (nh.indexOf(nw) > -1 ? 60 - Math.abs(nh.length - nw.length) : 0);
          if (s > score) { score = s; best = k; }
        });
      });
      if (best && score >= 30 && map[best] == null) map[best] = i;
    });
    return map;
  }
  function buildPlan(rows) {
    if (!rows || rows.length < 2) return { ok: false, msg: 'الملف مفيهوش صفوف بيانات — لازم صف عناوين وصف بيانات واحد على الأقل' };
    var head = rows[0], map = mapHead(head), list = items().slice(), plan = [];
    if (map.name == null) return { ok: false, msg: 'مفيش عمود «اسم الصنف» في العناوين — الأعمدة لازم تكون واضحة' };
    for (var r = 1; r < rows.length; r++) {
      var row = rows[r], get = function (k) { return map[k] == null ? '' : String(row[map[k]] == null ? '' : row[map[k]]).trim(); };
      var name = get('name');
      if (!name) { plan.push({ r: r + 1, action: 'skip', why: 'مفيش اسم صنف', name: '(بدون اسم)' }); continue; }
      var barcode = get('barcode');
      var found = null;
      if (barcode) found = list.filter(function (x) { return String(x.barcode || '') === barcode; })[0] || null;
      if (!found) found = list.filter(function (x) { return norm(x.name) === norm(name); })[0] || null;
      var retail = num(get('retail')), wholesale = num(get('wholesale')), min = num(get('min'));
      var errs = [];
      if (map.retail != null && !(retail > 0) && !found) errs.push('سعر التجزئة مطلوب لصنف جديد');
      if (map.retail != null && retail > 0 && min > 0 && min > retail) errs.push('أقل سعر أكبر من التجزئة');
      var catName = get('cat'), subName = get('sub');
      plan.push({
        r: r + 1, name: name, barcode: barcode, cat: catName, sub: subName,
        ubig: get('ubig'), usmall: get('usmall'), factor: num(get('factor')) || 0,
        buy: num(get('buy')), cost: num(get('cost')), retail: retail, wholesale: wholesale, min: min,
        stock: num(get('stock')), daily: num(get('daily')), sup: get('sup'), sups: get('sups'), code: get('code'),
        found: found ? found.id : '', action: errs.length ? 'error' : (found ? 'update' : 'add'), why: errs.join(' · ')
      });
    }
    return { ok: true, plan: plan, head: head, map: map };
  }
  function applyPlan(plan) {
    if (!canEdit()) { deny(); return; }
    var d = D(), list = Array.isArray(d.items) ? d.items : [], added = 0, updated = 0, failed = 0;
    var catList = cats();
    function ensureCat(name, parent) {
      name = String(name || '').trim();
      if (!name) return '';
      var hit = catList.filter(function (c) { return norm(c.name) === norm(name) && String(c.parent || '') === String(parent || ''); })[0];
      if (hit) return hit.id;
      var id = 'CT-' + (catList.length + 100);
      catList.push({ id: id, name: name, parent: parent || '' });
      return id;
    }
    plan.forEach(function (p) {
      if (p.action === 'skip' || p.action === 'error') { failed++; return; }
      var rec = p.found ? list.filter(function (x) { return x.id === p.found; })[0] : null;
      if (!rec) { rec = { id: nextItemId(list), extra: {}, variant: {}, sku: '' }; list.push(rec); added++; }
      else updated++;
      rec.name = p.name;
      if (p.code) rec.sku = p.code;
      if (!rec.sku) rec.sku = rec.id;
      if (p.barcode) rec.barcode = p.barcode;
      var parentId = ensureCat(p.cat, '');
      var leafId = p.sub ? ensureCat(p.sub, parentId) : parentId;
      if (leafId) { rec.catId = leafId; rec.cat = (catById2(leafId) || {}).name || p.cat || 'عام'; }
      else if (p.cat) { rec.cat = p.cat; }
      if (p.ubig) rec.unitBig = p.ubig;
      if (p.usmall) { rec.unitSmall = p.usmall; rec.unit = p.usmall; }
      if (p.factor > 0) rec.factor = p.factor;
      if (p.buy > 0) rec.buyCost = p.buy;
      var u = { factor: num(rec.factor) > 0 ? num(rec.factor) : 1 };
      if (p.buy > 0) rec.cost = Math.round((p.buy / u.factor) * 100) / 100;
      else if (p.cost > 0) rec.cost = p.cost;
      var pr = rec.prices || {};
      if (p.retail > 0) { pr.retail = p.retail; rec.price = p.retail; rec.priceRetail = p.retail; }
      if (p.wholesale > 0) { pr.wholesale = p.wholesale; rec.priceWholesale = p.wholesale; }
      if (p.min > 0) pr.min = p.min;
      pr.byCustomer = pr.byCustomer || {};
      rec.prices = pr;
      if (p.stock) rec.stock = p.stock;
      if (p.daily) rec.daily = p.daily;
      rec.days = num(rec.daily) > 0 ? Math.round((num(rec.stock) / num(rec.daily)) * 10) / 10 : 999;
      if (p.sups || p.sup) {
        var names = String(p.sups || p.sup).split(/\s*\|\s*|\s*,\s*/).filter(function (x) { return x; });
        if (names.length) {
          rec.supplierLinks = names.map(function (n, i) { return { name: n, price: 0, lead: 0, primary: i === 0 }; });
          rec.supplier = names[0];
        }
      }
      if (!rec.supplier) rec.supplier = '';
    });
    function catById2(id) { for (var i = 0; i < catList.length; i++) if (catList[i].id === id) return catList[i]; return null; }
    kv(KVC, catList);
    d.items = list;
    if (!saveD(d)) return;
    audit('استيراد أصناف من CSV: ' + added + ' جديد · ' + updated + ' تحديث · ' + failed + ' متخطّى');
    toast('استيراد: ' + added + ' جديد · ' + updated + ' تحديث · ' + failed + ' متخطّى');
    IMP.plan = null;
    refresh();
    render();
  }
  function ioTab() {
    var s = stats();
    var prev = '';
    if (IMP.plan) {
      var add = 0, upd = 0, bad = 0;
      IMP.plan.forEach(function (p) { if (p.action === 'add') add++; else if (p.action === 'update') upd++; else bad++; });
      prev = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>مراجعة قبل الاستيراد</h2><div class="spacer"></div>' +
        '<span class="tag ok">' + fx(add, 0) + ' جديد</span><span class="tag warn">' + fx(upd, 0) + ' تحديث</span>' + (bad ? '<span class="tag bad">' + fx(bad, 0) + ' متخطّى</span>' : '') + '</div>' +
        '<div class="tbl-wrap" style="max-height:340px"><table class="qcards"><thead><tr><th>صف</th><th>الصنف</th><th>القسم</th><th>تجزئة</th><th>جملة</th><th>مخزون</th><th>النتيجة</th></tr></thead><tbody>' +
        IMP.plan.slice(0, 60).map(function (p) {
          var cls = p.action === 'add' ? 'ok' : p.action === 'update' ? 'warn' : 'bad';
          var txt = p.action === 'add' ? 'جديد' : p.action === 'update' ? 'تحديث' : 'متخطّى';
          return '<tr><td class="num" data-l="صف">' + fx(p.r, 0) + '</td><td data-l="الصنف">' + esc(p.name) + '</td>' +
            '<td data-l="القسم">' + esc(p.sub || p.cat || '—') + '</td><td class="num" data-l="تجزئة">' + (p.retail ? price(p.retail) : '—') + '</td>' +
            '<td class="num" data-l="جملة">' + (p.wholesale ? price(p.wholesale) : '—') + '</td><td class="num" data-l="مخزون">' + fx(p.stock, 0) + '</td>' +
            '<td data-l="النتيجة"><span class="tag ' + cls + '">' + txt + '</span>' + (p.why ? '<div style="font-size:10.5px;color:var(--text-2)">' + esc(p.why) + '</div>' : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>' +
        '<div style="padding:12px 14px;display:flex;gap:8px;flex-wrap:wrap"><button class="btn primary" data-ip="imp-apply">طبّق الاستيراد</button>' +
        '<button class="btn ghost" data-ip="imp-cancel">إلغاء</button></div></div>';
    }
    return '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>تصدير الأصناف CSV</h2><div class="spacer"></div><span class="chip">' + fx(s.count, 0) + ' صنف</span></div>' +
      '<div style="padding:14px"><div class="qm-note">الملف فيه ' + fx(CSV_COLS.length, 0) + ' عمود واضح: الكود، الاسم، القسم والفرع، الباركود، الوحدة الكبيرة والصغيرة والمعامل، سعر شراء الكبيرة، التكلفة، التجزئة، الجملة، أقل سعر، المخزون، بيع/يوم، المورد الأساسي، الموردين، صورة. بيفتح في إكسل عربي على طول.</div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" data-ip="csv-export">نزّل CSV بكل الأصناف</button>' +
      '<button class="btn" data-ip="csv-template">نزّل قالب فاضي</button></div></div></div>' +

      '<div class="panel" style="margin-bottom:14px"><div class="panel-head"><h2>استيراد من CSV</h2></div><div style="padding:14px">' +
      '<div class="qm-note">١) اختار ملف CSV من جهازك، أو الصق محتواه تحت. ٢) اضغط «راجع» — بتشوف كل صف ونتيجته قبل أي كتابة. ٣) اضغط «طبّق الاستيراد». الصنف الموجود بيتحدّث بالباركود، ولو مفيش باركود بالاسم.</div>' +
      '<div style="margin-top:12px"><input class="input" type="file" id="impFile" accept=".csv,text/csv"></div>' +
      '<div style="margin-top:10px"><textarea class="input" id="impText" rows="4" placeholder="الكود,اسم الصنف,القسم,الباركود,سعر التجزئة,سعر الجملة,المخزون…" style="height:auto;padding:10px 12px;font-family:var(--mono);font-size:12px"></textarea></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" data-ip="imp-review">راجع الملف</button>' +
      '<button class="btn ghost" data-ip="imp-sample">حمّل نموذج جاهز</button></div></div>' + prev + '</div>' +

      '<div class="panel"><div class="panel-head"><h2>استيراد صور بالباركود</h2><div class="spacer"></div><span class="chip">' + fx(s.withImg, 0) + ' صنف ليه صورة</span></div>' +
      '<div style="padding:14px"><div class="qm-note">سمّي كل صورة بباركود الصنف (مثال: 6221001234567.jpg) وارفعهم كلهم مرة واحدة. الوحدة بتطابق الباركود أو الكود أو اسم الصنف، بتصغّر الصورة، وبتخزّنها في مخزن الصور — وبعدها بتظهر في شبكة الأصناف والكارت.</div>' +
      '<div style="margin-top:12px"><input class="input" type="file" id="imgFiles" accept="image/*" multiple></div>' +
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap"><button class="btn primary" data-ip="img-import">اربط الصور بالأصناف</button></div>' +
      '<div id="imgRes" style="margin-top:12px"></div></div></div>';
  }

  /* ================= استيراد صور بالباركود ================= */
  function importImages(files) {
    var host = document.getElementById('imgRes');
    if (!files || !files.length) { toast('اختار صور الأول', true); return; }
    if (!canEdit()) { deny(); return; }
    var list = items().slice(), results = [];
    if (host) host.innerHTML = '<div class="qm-note">بتربط ' + fx(files.length, 0) + ' صورة…</div>';
    var chain = Promise.resolve();
    Array.prototype.forEach.call(files, function (f) {
      chain = chain.then(function () {
        var base = String(f.name || '').replace(/\.[a-z0-9]+$/i, '');
        var digits = (base.match(/\d{6,}/) || [])[0] || '';
        var hit = null;
        if (digits) {
          hit = list.filter(function (x) {
            return String(x.barcode || '') === digits || String(x.sku || '') === digits || String(x.id || '').toLowerCase() === digits.toLowerCase();
          })[0] || null;
        }
        if (!hit) { var nn = norm(base); hit = list.filter(function (x) { return norm(x.name) === nn; })[0] || null; }
        if (!hit) { results.push({ f: f.name, ok: false, msg: 'مفيش صنف بالباركود أو الاسم ده' }); return null; }
        return attachPhoto(f, hit, function (ref) {
          if (!ref) { results.push({ f: f.name, ok: false, msg: 'الرفع فشل' }); return; }
          var d = D(), t = (d.items || []).filter(function (x) { return x.id === hit.id; })[0];
          if (!t) { results.push({ f: f.name, ok: false, msg: 'الصنف اختفى' }); return; }
          t.img = ref.id;
          t.imgHash = ref.hash || '';
          if (saveD(d)) results.push({ f: f.name, ok: true, msg: t.name });
          else results.push({ f: f.name, ok: false, msg: 'الحفظ فشل' });
        });
      });
    });
    chain.then(function () {
      var ok = results.filter(function (r) { return r.ok; }).length, bad = results.length - ok;
      if (host) {
        host.innerHTML = '<div class="qm-note ' + (bad ? 'warn' : 'ok') + '">اتربطت ' + fx(ok, 0) + ' صورة' + (bad ? ' · ' + fx(bad, 0) + ' متربطتش' : '') + '</div>' +
          (results.length ? '<div class="panel" style="margin-top:10px"><div class="tbl-wrap" style="max-height:220px"><table><thead><tr><th>الملف</th><th>النتيجة</th></tr></thead><tbody>' +
            results.map(function (r) {
              return '<tr><td style="font-size:11px;direction:ltr;text-align:left">' + esc(r.f) + '</td>' +
                '<td>' + (r.ok ? '<span class="tag ok">اتربطت</span> ' + esc(r.msg) : '<span class="tag bad">متربطتش</span> ' + esc(r.msg)) + '</td></tr>';
            }).join('') + '</tbody></table></div></div>' : '');
      }
      if (ok) { audit('ربط صور أصناف بالباركود: ' + ok + ' صورة'); toast('اتربطت ' + ok + ' صورة'); refresh(); render(); }
      else toast('مفيش صورة اتربطت', true);
    });
  }

  /* ================= الأحداث ================= */
  function byId(id) { var l = items(); for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i]; return null; }
  function act(a, el) {
    var it;
    if (a === 'tab') { ST.tab = el.getAttribute('data-k') || 'items'; render(); return; }
    if (a === 'view') { ST.view = el.getAttribute('data-k') || 'grid'; render(); return; }
    if (a === 'new') { if (!canEdit()) return deny(); form(null); return; }
    if (a === 'edit') { it = byId(el.getAttribute('data-id')); if (!it) return; if (!canEdit()) return deny(); form(it); return; }
    if (a === 'card') { it = byId(el.getAttribute('data-id')); if (it) card(it); return; }
    if (a === 'go-stock') { try { window.QShell.go('stock'); } catch (e) {} return; }
    if (a === 'cat-add') {
      if (!canEdit()) return deny();
      var nm = String((document.getElementById('catName') || {}).value || '').trim();
      var par = String((document.getElementById('catParent') || {}).value || '');
      if (!nm) { toast('اكتب اسم القسم', true); return; }
      var l = cats();
      if (l.some(function (c) { return norm(c.name) === norm(nm) && String(c.parent || '') === par; })) { toast('فيه قسم بنفس الاسم تحت نفس الأب', true); return; }
      l.push({ id: 'CT-' + (l.length + 100) + '-' + String(Date.now()).slice(-3), name: nm, parent: par });
      kv(KVC, l);
      audit('قسم جديد: ' + nm);
      toast('اتضاف القسم: ' + nm);
      render(); return;
    }
    if (a === 'cat-edit') { catEdit(el.getAttribute('data-id')); return; }
    if (a === 'cat-del') {
      if (!canEdit()) return deny();
      var id = el.getAttribute('data-id'), c = catById(id);
      if (!c) return;
      var kids = catKids(id).length, used = items().filter(function (x) { return itemCatId(x) === id; }).length;
      if (kids || used) { toast('مش هينفع تحذف «' + c.name + '»: فيه ' + fx(kids, 0) + ' فرع و' + fx(used, 0) + ' صنف تحته — انقلهم الأول', true); return; }
      window.QUI.modal({
        title: 'حذف قسم', sub: c.name, okText: 'احذف', cancelText: 'إلغاء',
        body: '<div style="font-size:13px;line-height:1.9">هيتشال القسم «' + esc(c.name) + '» من الشجرة. الأصناف مش هتتأثر لأنه مفيهاش أصناف.</div>',
        onOk: function () {
          var l2 = cats().filter(function (x) { return x.id !== id; });
          kv(KVC, l2); audit('حذف قسم: ' + c.name); toast('اتحذف القسم'); render();
        }
      });
      return;
    }
    if (a === 'unit-add') {
      if (!canEdit()) return deny();
      var big = String((document.getElementById('unBig') || {}).value || '').trim();
      var small = String((document.getElementById('unSmall') || {}).value || '').trim();
      var f = num((document.getElementById('unFactor') || {}).value);
      if (!big || !small) { toast('اكتب الوحدة الكبيرة والصغيرة', true); return; }
      if (!(f > 0)) { toast('اكتب كام وحدة صغيرة في الكبيرة', true); return; }
      var us = units();
      if (us.some(function (x) { return x.big === big && x.small === small; })) { toast('الوحدة دي موجودة', true); return; }
      us.push({ id: 'UN-' + (us.length + 10), big: big, small: small, factor: f });
      kv(KVU, us); audit('وحدة جديدة: ' + big + ' = ' + f + ' ' + small); toast('اتضافت الوحدة'); render(); return;
    }
    if (a === 'unit-del') {
      if (!canEdit()) return deny();
      var uidv = el.getAttribute('data-id');
      kv(KVU, units().filter(function (x) { return x.id !== uidv; }));
      toast('اتحذفت من القائمة (الأصناف محفوظة زي ما هي)'); render(); return;
    }
    if (a === 'csv-export') {
      if (!canExport()) { deny('التصدير محتاج صلاحية «تصدير وطباعة»'); return; }
      if (!items().length) { toast('مفيش أصناف تصدّرها', true); return; }
      download('أصناف-قرار-' + today() + '.csv', csvText(exportRows()), 'text/csv');
      audit('تصدير أصناف CSV: ' + items().length + ' صنف');
      toast('اتنزّل ملف الأصناف'); return;
    }
    if (a === 'csv-template' || a === 'imp-sample') {
      var rows = [CSV_COLS.map(function (c) { return c[1]; }),
        ['IT-2001', 'أرز مصري ٥ كيلو', 'بقالة', 'أرز ومكرونة', '6221001234567', 'كيلو', 'جرام', 1000, 96, 0.096, 0.15, 0.13, 0.11, 40, 6, 'شركة النيل للتوزيع', 'شركة النيل للتوزيع | مخازن الدلتا', 'لا'],
        ['IT-2002', 'عصير مانجو ١ لتر', 'مشروبات', 'عصائر', '6221007654321', 'كرتونة', 'علبة', 12, 240, 20, 25, 22, 20, 30, 3, 'جهينة للصناعات الغذائية', 'جهينة للصناعات الغذائية', 'لا']];
      download('قالب-أصناف-قرار.csv', csvText(rows), 'text/csv');
      toast('اتنزّل القالب — املا الصفوف وارفعه'); return;
    }
    if (a === 'imp-review') {
      var ta = document.getElementById('impText');
      var txt = ta ? ta.value : '';
      var fileEl = document.getElementById('impFile');
      var f0 = fileEl && fileEl.files && fileEl.files[0];
      if (f0 && !String(txt || '').trim()) {
        var fr = new FileReader();
        fr.onload = function () {
          var res = buildPlan(parseCSV(String(fr.result || '')));
          if (!res.ok) { toast(res.msg, true); return; }
          IMP.plan = res.plan; render();
        };
        fr.onerror = function () { toast('مقدرتش أقرا الملف', true); };
        fr.readAsText(f0, 'utf-8');
        return;
      }
      if (!String(txt || '').trim()) { toast('اختار ملف أو الصق محتوى CSV', true); return; }
      var r2 = buildPlan(parseCSV(txt));
      if (!r2.ok) { toast(r2.msg, true); return; }
      IMP.plan = r2.plan; render(); return;
    }
    if (a === 'imp-apply') { if (IMP.plan) applyPlan(IMP.plan); return; }
    if (a === 'imp-cancel') { IMP.plan = null; render(); return; }
    if (a === 'img-import') {
      var inp = document.getElementById('imgFiles');
      importImages(inp && inp.files);
      return;
    }
  }

  function catEdit(id) {
    var c = catById(id);
    if (!c) return;
    if (!canEdit()) return deny();
    var banned = { };
    (function mark(x) { banned[x] = 1; catKids(x).forEach(function (k) { mark(k.id); }); })(id);
    var opts = '<option value="">قسم رئيسي</option>';
    function walk(parent, lvl) {
      cats().filter(function (x) { return String(x.parent || '') === parent && !banned[x.id]; }).forEach(function (x) {
        opts += '<option value="' + esc(x.id) + '"' + (String(c.parent || '') === x.id ? ' selected' : '') + '>' + esc('— '.repeat(lvl) + x.name) + '</option>';
        walk(x.id, lvl + 1);
      });
    }
    walk('', 0);
    window.QUI.modal({
      title: 'تعديل قسم', sub: catPath(id), okText: 'حفظ', cancelText: 'إلغاء',
      body: '<div class="ip-2"><div><span class="qm-lbl">اسم القسم</span><input class="input" id="ceName" value="' + esc(c.name) + '"></div>' +
        '<div><span class="qm-lbl">تحت قسم</span><select class="input" id="ceParent">' + opts + '</select></div></div>' +
        '<div class="qm-note" style="margin-top:10px">مش هينفع تحط القسم تحت نفسه أو تحت فرع من فروعه.</div>',
      onOk: function (h, m) {
        var nm = String(h.querySelector('#ceName').value || '').trim();
        var par = String(h.querySelector('#ceParent').value || '');
        if (!nm) { m.msg('اكتب اسم القسم', true); return false; }
        if (banned[par]) { m.msg('مش ممكن القسم يبقى تحت نفسه', true); return false; }
        var l = cats();
        if (l.some(function (x) { return x.id !== id && norm(x.name) === norm(nm) && String(x.parent || '') === par; })) { m.msg('فيه قسم بنفس الاسم تحت نفس الأب', true); return false; }
        l.forEach(function (x) { if (x.id === id) { x.name = nm; x.parent = par; } });
        kv(KVC, l);
        audit('تعديل قسم: ' + nm);
        toast('اتحفظ القسم');
        render();
      }
    });
  }

  /* ================= الرسم والتنقّل ================= */
  function render() {
    injectCSS();
    var v = document.getElementById('view');
    if (!v) return;
    var body = ST.tab === 'cats' ? catsTab() : ST.tab === 'units' ? unitsTab() : ST.tab === 'io' ? ioTab() : itemsTab();
    v.innerHTML = head() + tabsRow() + '<div id="ipBody">' + body + '</div>';
    v.setAttribute('data-ip', '1');
    var crumb = document.getElementById('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>' + TITLE + '</b>';
    loadImgs(v);
    markNav();
    try { window.scrollTo(0, 0); } catch (e) {}
    /* دخول من زر «تعديل» في جدول المخزون: افتح تعديل نفس الصنف مرة واحدة */
    try {
      var editId = sessionStorage.getItem('qarar.editItemId');
      if (editId) {
        sessionStorage.removeItem('qarar.editItemId');
        var target = byId(editId);
        if (target && canEdit()) setTimeout(function () { form(target); }, 60);
        else if (target) deny();
      }
    } catch (e2) {}
  }
  function open(tab) {
    if (tab) ST.tab = tab;
    render();
  }
  function refreshList() {
    var l = document.getElementById('ipList');
    if (l) { l.innerHTML = listHtml(); loadImgs(l); }
    var c = document.getElementById('ipCount');
    if (c) c.innerHTML = countHtml();
  }

  /* ================= الدخول من القائمة ومن شاشة المخزون ================= */
  var NAVATTR = 'data-ipnav';
  function navIcon() {
    return '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h9M4 17h6"/><circle cx="18" cy="16" r="3.4"/><path d="M18 14.6v2.8M16.6 16h2.8"/></svg>';
  }
  function markNav() {
    var host = document.getElementById('navList');
    if (!host) return;
    var mine = host.querySelector('[data-go="' + ROUTE + '"]');
    if (!mine) return;
    var v = document.getElementById('view');
    if (v && v.getAttribute('data-ip') === '1') {
      Array.prototype.forEach.call(host.querySelectorAll('.nav-item.active'), function (n) { n.classList.remove('active'); });
      mine.classList.add('active');
    } else mine.classList.remove('active');
  }
  function registerNav() {
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, { label: TITLE, group: 'المخزون والمشتريات', icon: 'tools', render: function () { render(); } });
      }
    } catch (e) {}
  }
  function ensureStockBtn() {
    var view = document.getElementById('view'), crumb = document.getElementById('crumb');
    if (!view || !crumb || !view.querySelector('.page-head')) return;
    if (view.querySelector('[data-ipbtn]') || view.getAttribute('data-ip') === '1') return;
    if (String(crumb.textContent || '').indexOf('المخزون') < 0) return;
    var actions = view.querySelector('.page-head .actions');
    if (!actions) return;
    var b = document.createElement('button');
    b.className = 'btn';
    b.setAttribute('data-ipbtn', '1');
    b.textContent = TITLE;
    b.onclick = function (ev) { ev.preventDefault(); ev.stopPropagation(); open(); };
    actions.insertBefore(b, actions.firstChild);
  }
  function watchView() {
    var view = document.getElementById('view');
    if (!view || view.__ipObs) return;
    view.__ipObs = 1;
    try {
      new MutationObserver(function () {
        try {
          var v = document.getElementById('view');
          if (!v) return;
          if (!v.querySelector('#ipBody')) v.removeAttribute('data-ip');
          ensureStockBtn();
          markNav();
        } catch (e) {}
      }).observe(view, { childList: true });
    } catch (e) {}
  }
  /* ================= الأحداث العامة ================= */
  function onClick(ev) {
    var t = ev.target && ev.target.closest ? ev.target.closest('#view [data-ip]') : null;
    if (!t) return;
    act(t.getAttribute('data-ip'), t);
  }
  function onInput(ev) {
    var t = ev.target;
    if (!t || t.id !== 'ipQ') return;
    ST.q = t.value || '';
    refreshList();
  }
  function onChange(ev) {
    var t = ev.target;
    if (!t) return;
    if (t.id === 'ipCat') { ST.cat = t.value || ''; refreshList(); return; }
    if (t.id === 'ipSort') { ST.sort = t.value || 'name'; refreshList(); return; }
  }
  function onKey(ev) {
    if (ev.key !== 'Enter' && ev.key !== ' ') return;
    var t = ev.target;
    if (t && t.classList && t.classList.contains('ip-card')) { ev.preventDefault(); act('card', t); }
  }
  function init() {
    injectCSS();
    watchView();
    registerNav();
    ensureStockBtn();
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('keydown', onKey);
    setTimeout(function () { try { watchView(); registerNav(); ensureStockBtn(); } catch (e) {} }, 900);
    setTimeout(function () { try { registerNav(); } catch (e) {} }, 2200);
  }

  /* تبديل حساب: بحث/استيراد/كاش صور حساب ما يظهرش عند غيره */
  try { window.addEventListener('qarar:account', function () {
    ST.q = ''; ST.cat = ''; IMP = { rows: [], head: [], plan: null, name: '' }; IMGCACHE = {};
  }); } catch (e) {}
  window.QItemsPro = {
    open: open, render: render, form: form, tab: function (k) { ST.tab = k || ST.tab; return ST.tab; },
    prices: prices, priceFor: priceFor, costOf: costOf, marginOf: marginOf, unitOf: unitOf,
    units: units, cats: cats, catPath: catPath, suppliers: supOf, csvRows: exportRows,
    supplierLabel: supplierLabel, movements: movements, freshItem: freshItem, card: card, gridCard: gridCard
  };
  window.__qItemsPro = open;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
