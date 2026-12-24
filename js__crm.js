/* QARAR — وحدة العملاء والموردين (CRM)
   ملف واحد مستقل: بيقرا بيانات التطبيق الموجودة (D.customers / D.suppliers / D.orders)
   وبيحفظ اللي مش موجود في المستند (تليفون، عنوان، ملاحظات، سعر خاص، كشف حساب، أوامر شراء)
   في مفتاح واحد في المخزن: crm.v1 — ومش بيلمس أي مفتاح تاني.

   قواعد ثابتة:
   - مفيش مكتبات خارجية، ولا طلبات شبكة. الواجهة عربي RTL بس، وبتشتغل على الموبايل.
   - أي كتابة بترجع {ok:false} لو الحفظ فشل — مفيش نجاح كداب.
   - الرصيد في كشف الحساب = افتتاحي + اللي عليه (طلبات آجلة/تسويات) − اللي دفعه.
     والطلبات المدفوعة في التطبيق مش داخلة الكشف (خلصت من أول يوم) — عشان مايتحسبش مرتين.
*/
(function () {
  'use strict';

  var KEY = 'crm.v1';
  var TAGS = ['عادي', 'دائم', 'مشكلة'];
  var TERMS = ['كاش', 'دفعة مقدمة', '٣٠ يوم', '٤٥ يوم', '٦٠ يوم'];
  var METHODS = ['كاش', 'فودافون كاش', 'تحويل بنكي', 'شيك'];

  /* ============================ أدوات ============================ */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function num(v) {
    /* أرقام عربية ٥٠ من كيبورد الموبايل مبلغ حقيقي مش صفر مرفوض */
    var n = Number(digits(v).replace(/٫/g, '.').replace(/[^\d.\-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) {
    var v = Math.round(n || 0);
    return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج';
  }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  /* مفتاح محاولة دفع من واجهة ملف العميل/المورد: ثابت داخل نفس فتح
     المودال وبنفس المدخلات، فإعادة النقر/المحاولة ما تحصّلش مرتين
     (خصوصًا تحصيل كاشير جزئي بلا قيد دفتر). فتح المودال من جديد أو
     تغيير المدخلات = محاولة جديدة مشروعة. */
  var payAttempt = { scope: '', sig: '', key: '' };
  function payAttemptKey(scope, sig) {
    if (payAttempt.scope !== scope || payAttempt.sig !== sig || !payAttempt.key)
      payAttempt = { scope: scope, sig: sig,
        key: 'crm-ui-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1679616).toString(36) };
    return payAttempt.key;
  }
  function nowIso() { return new Date().toISOString(); }
  function today() {
    try { if (window.QDay && window.QDay.iso) return window.QDay.iso(); } catch (e) {}
    return new Date().toISOString().slice(0, 10);
  }
  function arD(v) {
    if (!v) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(v); } catch (e) {}
    return String(v);
  }
  /* أرقام عربية وإنجليزية لنفس القيمة */
  function digits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 1776); });
  }
  /* تطبيع للبحث: تشكيل، همزات، تاء مربوطة، ياء، مسافات */
  function norm(s) {
    return digits(String(s == null ? '' : s))
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function me() {
    try { if (window.QSec && window.QSec.me) return window.QSec.me() || { name: '' }; } catch (e) {}
    return { name: '' };
  }
  function can(perm) {
    try { if (window.QSec && window.QSec.can) return !!window.QSec.can(perm); } catch (e) {}
    return true;
  }
  function deny(perm, what) {
    if (can(perm)) return '';
    return 'مش مسموح — ' + what + ' محتاجة صلاحية من المالك.';
  }
  /* بوابة تصدير/مشاركة: بيانات وهمية/demo أو تالفة/corrupt = قفل فعلي داخل
     المعالج نفسه (مش disabled بس)، فالنقر القسري البرمجي أو إزالة disabled
     ما يفتحش واتساب ولا ينزّل ملف ولا ينسخ نص. «ناقص للحكم» (canJudge)
     مش سبب قفل هنا: دي سجلات فعلية، والتصدير/التذكير بيطلعوا زي ما هم
     مسجلين — عشان كده من QDataGate بنقرا isDemo/isCorrupt بس.
     مصادر الحكم: علم demo/corrupt في المستند، QTestData.active (تجريبي
     متتبع/quickstart)، أصناف موسومة demo، أو مخزن الوحدة نفسه غير مقروء. */
  function ownStoreCorrupt() {
    try {
      if (window.QStore && window.QStore.mode && window.QStore.mode !== 'local') return false;
      var raw = window.localStorage.getItem('qarar2.kv.' + KEY);
      if (!raw) return false;
      var v = JSON.parse(raw);
      return !v || typeof v !== 'object' || Array.isArray(v);
    } catch (e) { return true; }
  }
  function exportGate(what) {
    var D = null;
    try { D = (window.QD && window.QD.load) ? window.QD.load() : null; } catch (e) { D = null; }
    var corrupt = !!(D && D.corrupt === true);
    var demo = !!(D && D.demo === true);
    if (window.QDataGate && window.QDataGate.evaluate) {
      try {
        var g = window.QDataGate.evaluate(D || undefined);
        if (g) { corrupt = corrupt || g.isCorrupt === true; demo = demo || g.isDemo === true; }
      } catch (e2) {}
    }
    if (!demo) {
      try { if (window.QTestData && window.QTestData.active) demo = !!window.QTestData.active(); } catch (e3) {}
    }
    if (!demo && D && Array.isArray(D.items))
      demo = D.items.some(function (x) { return x && x.demo === true; });
    if (!demo) {
      try {
        var made = (window.QStore && window.QStore.kv) ? window.QStore.kv('quickstart.demo') : null;
        if (made && Array.isArray(made.items) && made.items.length) demo = true;
      } catch (e4) {}
    }
    if (!corrupt) corrupt = ownStoreCorrupt();
    if (corrupt) return { ok: false, blocked: true, gate: 'corrupt',
      msg: 'مقفول: البيانات تالفة/غير مقروءة سليم — ' + what + ' واقف لحد ما تسترجع نسخة سليمة، عشان ما يطلعش رقم غلط لحد.' };
    if (demo) return { ok: false, blocked: true, gate: 'demo',
      msg: 'مقفول: دي بيانات وهمية/تجريبية — ' + what + ' واقف لحد ما تمسح التجريبي وتدخل أرقامك الحقيقية.' };
    return null;
  }
  /* سبب القفل باين على الزرار نفسه؛ والحارس الحقيقي جوه المعالج */
  function gateAttr(what) {
    var g = exportGate(what);
    return g ? ' disabled title="' + esc(g.msg) + '"' : '';
  }
  function audit(text, detail) {
    try { if (window.QSec && window.QSec.audit) window.QSec.audit(text, { module: 'crm', detail: detail || '' }); } catch (e) {}
  }
  function toast(msg) {
    try { if (window.QUI && window.QUI.toast) { window.QUI.toast(msg); return; } } catch (e) {}
    try { if (window.console) console.log(msg); } catch (e2) {}
  }
  function pad(n, w) {
    var s = String(n);
    while (s.length < w) s = '0' + s;
    return s;
  }
  function same(a, b) { return String(a == null ? '' : a) === String(b == null ? '' : b); }

  /* ============================ التخزين ============================ */
  function blank() {
    return { v: 1, customers: {}, suppliers: {}, ledger: [], pos: [], seq: { cu: 300, sp: 200, po: 0 }, at: nowIso() };
  }
  function readRaw() {
    try {
      if (window.QStore && window.QStore.kv) {
        var v = window.QStore.kv(KEY);
        if (v && typeof v === 'object') return v;
      }
    } catch (e) {}
    try {
      var s = window.localStorage.getItem('qarar2.kv.' + KEY);
      return s ? JSON.parse(s) : null;
    } catch (e2) { return null; }
  }
  function writeRaw(d) {
    d.at = nowIso();
    try {
      if (window.QStore && window.QStore.setKv) return window.QStore.setKv(KEY, d) !== false;
    } catch (e) {}
    try { window.localStorage.setItem('qarar2.kv.' + KEY, JSON.stringify(d)); return true; } catch (e2) { return false; }
  }
  function db() {
    var d = readRaw();
    if (!d || typeof d !== 'object' || Array.isArray(d)) d = blank();
    if (!d.customers || typeof d.customers !== 'object' || Array.isArray(d.customers)) d.customers = {};
    if (!d.suppliers || typeof d.suppliers !== 'object' || Array.isArray(d.suppliers)) d.suppliers = {};
    if (!Array.isArray(d.ledger)) d.ledger = [];
    if (!Array.isArray(d.pos)) d.pos = [];
    if (!d.seq || typeof d.seq !== 'object') d.seq = { cu: 300, sp: 200, po: 0 };
    return d;
  }
  function commit(d) {
    if (writeRaw(d)) return true;
    toast('الحفظ على الجهاز فشل — التغيير ما اتحفظش');
    return false;
  }
  var SAVE_FAIL = 'الحفظ على الجهاز فشل — فضّي شوية مساحة وجرّب تاني';

  /* ============================ المستند الأساسي ============================ */
  function doc() {
    try { if (window.QD && window.QD.load) return window.QD.load() || {}; } catch (e) {}
    return {};
  }
  function docSave(D) {
    try { if (window.QD && window.QD.save) return window.QD.save(D) !== false; } catch (e) {}
    return false;
  }
  function docList(D, k) { var a = D && D[k]; return Array.isArray(a) ? a : []; }
  function docCustomer(id) {
    var D = doc(), a = docList(D, 'customers');
    for (var i = 0; i < a.length; i++) if (same(a[i].id, id)) return a[i];
    return null;
  }
  function docSupplier(id) {
    var D = doc(), a = docList(D, 'suppliers');
    for (var i = 0; i < a.length; i++) if (same(a[i].id, id)) return a[i];
    return null;
  }

  /* ============================ بناء الملفات ============================ */
  function ordersOf(D, name) {
    var n = String(name || '');
    return docList(D, 'orders').filter(function (o) { return same(o.customer, n); });
  }
  function ledgerOf(d, party, id) {
    return d.ledger.filter(function (e) { return e.party === party && same(e.partyId, id); });
  }
  function earliest(list, field) {
    var best = '';
    list.forEach(function (x) { var v = String(x[field] || ''); if (v && (!best || v < best)) best = v; });
    return best;
  }
  function latest(list, field) {
    var best = '';
    list.forEach(function (x) { var v = String(x[field] || ''); if (v && v > best) best = v; });
    return best;
  }

  /* دين فواتير الكاشير (بيع آجل/جزئي من retail/quick/POS) باسم العميل:
     قبل كده رصيد CRM كان بيحسب الطلبات والدفتر بس، فعميل عليه آجل كاشير
     100 يبان في ملفه «مسدد» ودينه صفر. المتبقي الفعلي من QRetail.dueOf
     (بيحسب التحصيل والمرتجع والتخصيص)، والربط بالاسم المطبّع لأن فاتورة
     الكاشير شايلة اسم العميل نصًا مش معرّف CRM. */
  function retailDueOf(name) {
    var out = { due: 0, rows: [] };
    var key = norm(name);
    if (!key || !window.QRetail || !window.QRetail.invoices) return out;
    var invs = [];
    try { invs = window.QRetail.invoices() || []; } catch (e) { return out; }
    invs.forEach(function (inv) {
      if (!inv || norm(inv.client) !== key) return;
      var due = window.QRetail.dueOf ? num(window.QRetail.dueOf(inv))
        : Math.max(0, num(inv.remaining != null ? inv.remaining : num(inv.total) - num(inv.paid)));
      due = Math.round(due * 100) / 100;
      if (due > 0.004) {
        out.due = Math.round((out.due + due) * 100) / 100;
        out.rows.push({ no: inv.no, total: num(inv.total), paid: num(inv.paid), due: due,
          at: (window.QInvoices && window.QInvoices.dayOf) ? window.QInvoices.dayOf(inv) : String(inv.at || '').slice(0, 10) });
      }
    });
    out.rows.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    return out;
  }

  /* فواتير الكاشير كلها (مدفوعة وآجلة) لملف العميل: العدد وإجمالي الشراء
     وآخر تعامل كانوا من طلبات المستند بس، فعميل POS مدفوع 64 يبان
     0 طلب/0 شراء. اشتقاق قراءة فقط بالتطبيع نفسه بتاع الدين، والمرتجعات
     بتنقص إجمالي الشراء. الرصيد ما بيتلمسش هنا: دينه retailDue المشتق،
     فلا addCharge على البيع ولا addPayment على التحصيل (ازدواج). */
  function posStatsOf(name) {
    var out = { count: 0, total: 0, paid: 0, returned: 0, lastDay: '', rows: [] };
    var key = norm(name);
    if (!key || !window.QRetail || !window.QRetail.invoices) return out;
    var invs = [];
    try { invs = window.QRetail.invoices() || []; } catch (e) { return out; }
    invs.forEach(function (inv) {
      if (!inv || norm(inv.client) !== key) return;
      var paid = (inv.payments || []).filter(function (x) { return x && x.method !== 'تخفيض متبقي آجل'; })
        .reduce(function (a, x) { return a + num(x.amount); }, 0);
      if (inv.paid != null) paid = num(inv.paid);
      var due = window.QRetail.dueOf ? num(window.QRetail.dueOf(inv))
        : Math.max(0, num(inv.remaining != null ? inv.remaining : num(inv.total) - paid));
      var day = (window.QInvoices && window.QInvoices.dayOf) ? window.QInvoices.dayOf(inv)
        : String(inv.at || '').slice(0, 10);
      out.count++; out.total = Math.round((out.total + num(inv.total)) * 100) / 100;
      out.paid = Math.round((out.paid + paid) * 100) / 100;
      if (day > out.lastDay) out.lastDay = day;
      out.rows.push({ no: inv.no, total: num(inv.total), paid: Math.round(paid * 100) / 100,
        due: Math.round(due * 100) / 100, at: day,
        desc: (inv.lines || []).map(function (l) { return l.label || l.sku || ''; }).slice(0, 3).join(' · ') });
    });
    try {
      ((window.QRetail && window.QRetail.creditNotes) ? (window.QRetail.creditNotes() || []) : []).forEach(function (cn) {
        if (cn && norm(cn.client) === key) out.returned = Math.round((out.returned + num(cn.refundTotal)) * 100) / 100;
      });
    } catch (e2) {}
    out.rows.sort(function (a, b) { return a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
    return out;
  }

  /* رصيد مرتجع العميل: دفتر QRetail.creditLedger هو المصدر، لكن ربطه
     كان بالمطابقة الحرفية للاسم (clientCredit/creditLedger(name)) بينما
     دين فواتير الكاشير فوق بيتربط بالتطبيع — فعميل ملفه «أحمد» وفاتورته
     اتكتبت «احمد» يبان دينه في ملفه ورصيد مرتجعه (+64) شبح بره الملف
     والكشف، وصرفه الجزئي ما يظهرش. هنا بنجمع كل سطور الدفتر اللي اسمها
     يطابق بالتطبيع نفسه، والرصيد الجاري بيتحسب من مجموع delta عبر
     الصيغ كلها (balanceAfter المحفوظ سلسلة لكل صيغة لوحدها). الصرف
     من ملف العميل بيخصم من الصيغة المسجل عليها الرصيد فعلًا
     (useCredit بالمطابقة الحرفية) بمرجع حتمي، فلا خصم مرتين ولا كاش
     جديد — تسوية رصيد قائم بس. */
  function returnCreditRows(name) {
    var key = norm(name), rows = [];
    if (!key || !window.QRetail || !window.QRetail.creditLedger) return rows;
    var all = [];
    try { all = window.QRetail.creditLedger() || []; } catch (e) { return rows; }
    var run = 0;
    all.forEach(function (x) {
      if (!x || norm(x.client) !== key) return;
      run = Math.round((run + num(x.delta)) * 100) / 100;
      rows.push({ client: x.client, delta: num(x.delta), kind: x.kind || '', ref: x.ref || '',
        at: x.at || '', balanceAfter: run });
    });
    return rows;
  }
  function returnCreditBalance(name) {
    var rows = returnCreditRows(name);
    return rows.length ? rows[rows.length - 1].balanceAfter : 0;
  }
  /* إشارة رصيد واحدة في كل الأسطح: balance الموجب = «عليه X» (دين العميل)،
     والسالب = «له X» (زيادة مدفوعة/رصيد دائن في الدفتر) — عمره ما يتعرض
     «عليه −64» ولا «الباقي −64». رصيد المرتجع «له» منفصل تمامًا، والصافي
     لو اتعرض بيتسمى صافيًا باتجاهه وبشرطه (لو اتصرف رصيد المرتجع كله)،
     مش مقاصة تلقائية تخفي الرقمين. */
  function balanceParts(balance, returnCredit) {
    var b = Math.round(num(balance) * 100) / 100;
    var rc = Math.max(0, Math.round(num(returnCredit) * 100) / 100);
    var due = b > 0.004 ? b : 0;
    var credit = b < -0.004 ? -b : 0;
    var net = Math.round((b - rc) * 100) / 100;
    return { balance: b, due: due, credit: credit, returnCredit: rc,
      label: due > 0 ? 'عليه ' + money(due)
        : credit > 0 ? 'له ' + money(credit) + ' (زيادة مدفوعة/رصيد دائن في الدفتر)'
        : 'مسدد — لا عليه ولا له في الدفتر',
      shortLabel: due > 0 ? 'عليه ' + money(due) : credit > 0 ? 'له ' + money(credit) : 'مسدد',
      returnLabel: rc > 0.004 ? 'وله رصيد مرتجع ' + money(rc) + ' (منفصل، بيتصرف باختيارك)' : '',
      net: net,
      netLabel: rc > 0.004
        ? 'الصافي لو صرفت رصيد المرتجع كله: ' + (net > 0.004 ? 'عليه ' + money(net)
            : net < -0.004 ? 'له ' + money(-net) : 'صفر — لا عليه ولا له')
        : '' };
  }
  function balanceLabel(balance, returnCredit) {
    var p = balanceParts(balance, returnCredit);
    return p.label + (p.returnLabel ? ' · ' + p.returnLabel : '') +
      (p.netLabel ? ' · ' + p.netLabel : '');
  }
  /* مورد: الموجب مستحق له (علينا)، والسالب دفعة مقدمة لنا عنده */
  function supplierBalanceLabel(balance) {
    var b = Math.round(num(balance) * 100) / 100;
    return b > 0.004 ? 'ليه مستحق ' + money(b) + ' (علينا)'
      : b < -0.004 ? 'لنا عنده ' + money(-b) + ' (دفعة مقدمة/زيادة مدفوعة)'
      : 'مسدد — لا ليه ولا لنا';
  }
  /* خصم رصيد مرتجع مرة واحدة لكل مرجع: لو سطر خصم بنفس المرجع موجود
     أصلًا (إعادة محاولة بعد فشل حفظ الدفتر) ما بنخصمش تاني. التوزيع
     على صيغ الاسم المسجل عليها رصيد موجب، الأكبر الأول، وكل خصم
     جزئي مرجعه ref+الصيغة عشان الإعادة تعرف اللي اتخصم. */
  function spendReturnCredit(name, amount, ref) {
    var amt = Math.round(num(amount) * 100) / 100;
    if (!(amt > 0)) return { ok: true, spent: 0 };
    if (!window.QRetail || !window.QRetail.useCredit)
      return { ok: false, msg: 'دفتر رصيد المرتجعات مش محمّل — الصرف ما اتسجلش، حدّث الصفحة وحاول تاني' };
    var rows = returnCreditRows(name);
    var already = 0;
    rows.forEach(function (x) {
      if (x.delta < 0 && String(x.ref).indexOf(ref + ' · ') === 0) already += -x.delta;
    });
    already = Math.round(already * 100) / 100;
    if (already >= amt - 0.004) return { ok: true, spent: amt, duplicate: true };
    var byClient = {};
    rows.forEach(function (x) { byClient[x.client] = Math.round(((byClient[x.client] || 0) + x.delta) * 100) / 100; });
    var variants = Object.keys(byClient).filter(function (k) { return byClient[k] > 0.004; })
      .sort(function (a, b) { return byClient[b] - byClient[a]; });
    var left = Math.round((amt - already) * 100) / 100, spentNow = 0;
    for (var i = 0; i < variants.length && left > 0.004; i++) {
      var take = Math.min(left, byClient[variants[i]]);
      var r = window.QRetail.useCredit(variants[i], take, ref + ' · ' + variants[i]);
      if (!r || !r.ok) return { ok: false, spent: Math.round((already + spentNow) * 100) / 100,
        msg: (r && r.msg) || 'خصم رصيد المرتجع فشل — الصرف ما اكتملش' };
      spentNow = Math.round((spentNow + take) * 100) / 100;
      left = Math.round((left - take) * 100) / 100;
    }
    if (left > 0.004) return { ok: false, spent: Math.round((already + spentNow) * 100) / 100,
      msg: 'رصيد المرتجع المتاح ' + money(returnCreditBalance(name)) + ' بس — الصرف ما اكتملش' };
    return { ok: true, spent: amt, duplicate: already > 0.004 };
  }

  function buildCustomer(d, D, docC, rec) {
    var id = docC ? docC.id : (rec ? rec.id : '');
    var name = String((rec && rec.name) || (docC && docC.name) || '').trim();
    var os = ordersOf(D, name);
    var revenue = 0, dueOrders = 0, last = '';
    os.forEach(function (o) {
      var t = num(o.total);
      revenue += t;
      if (!same(o.status, 'مدفوع')) dueOrders += t;
      var dt = String(o.date || '');
      if (dt > last) last = dt;
    });
    var led = ledgerOf(d, 'customer', id), charges = 0, payments = 0;
    led.forEach(function (e) {
      if (e.kind === 'charge') charges += num(e.amount);
      else if (e.kind === 'payment') payments += num(e.amount);
    });
    /* رصيد الإعداد الافتتاحي (docC.due) ناقص ديون طلباته عشان مايتحسبش مرتين */
    var opening = (rec && num(rec.opening)) ? num(rec.opening) : Math.max(0, num(docC && docC.due) - dueOrders);
    var retail = retailDueOf(name);
    var pos = posStatsOf(name);
    var retCredit = returnCreditBalance(name);
    if (pos.lastDay && pos.lastDay > last) last = pos.lastDay;
    return {
      party: 'customer', id: id, name: name,
      phone: rec ? String(rec.phone || '') : '',
      address: rec ? String(rec.address || '') : '',
      notes: rec ? String(rec.notes || '') : '',
      tag: (rec && TAGS.indexOf(rec.tag) > -1) ? rec.tag : 'عادي',
      since: (rec && rec.since) || earliest(os, 'date') || today(),
      prices: rec && Array.isArray(rec.prices) ? rec.prices : [],
      orders: os.length + pos.count,
      revenue: Math.max(0, Math.round((revenue + pos.total - pos.returned) * 100) / 100),
      lastOrder: last,
      posCount: pos.count, posTotal: pos.total, posPaid: pos.paid,
      returned: pos.returned, posInvoices: pos.rows,
      dueOrders: dueOrders, charges: charges, payments: payments, opening: opening,
      retailDue: retail.due, retailInvoices: retail.rows,
      /* رصيد مرتجع له (مش بينقص «عليه» تلقائيًا — بيتصرف باختيار صريح
         جزئي/كلي من حركة الحساب أو تحصيل فاتورة، فالرقمان باينين جنب
         بعض بدل صافي مضلل) */
      returnCredit: retCredit, credit: retCredit,
      balance: Math.round((opening + dueOrders + charges - payments + retail.due) * 100) / 100,
      hasFile: !!rec, inDoc: !!docC,
      unpaid: os.filter(function (o) { return !same(o.status, 'مدفوع'); })
    };
  }

  /* قيمة ما استُلم فعليًا من أمر شراء: الدين ينشأ عند الاستلام لا عند إنشاء
     الطلب. أمر قديم «مستلم» بلا receivedQty على سطوره = مستلم كاملًا (توافق
     خلفي)، والمفتوح بلا حقول = صفر مستلم والتزام مستقبلي منفصل. */
  function poReceivedValue(p) {
    var lines = Array.isArray(p && p.lines) ? p.lines : [];
    if (!lines.length) return p && p.status === 'مستلم' ? num(p.total) : 0;
    var v = 0;
    lines.forEach(function (l) {
      var qty = num(l.qty);
      var got = l.receivedQty == null
        ? (p.status === 'مستلم' ? qty : 0)
        : Math.min(qty, Math.max(0, num(l.receivedQty)));
      v += got * num(l.price);
    });
    return Math.round(v * 100) / 100;
  }
  function poPaidAmount(p) {
    if (p && p.paidAmount != null) return Math.max(0, num(p.paidAmount));
    return p && p.paid ? num(p.total) : 0; /* قديم مدفوع كليًا بلا مبلغ مسجل */
  }

  /* أصناف المورد من مصدر واحد حي: ربط الصنف بالمورد بالاسم أو المعرف
     أو supplierLinks (اسم/معرف)، وكل صنف يتحسب مرة واحدة مهما تعددت
     صيغ ربطه. قبل كده itemsCount كان docS.items الثابت (بيتولد 0
     ومبيتحدثش) فعمود «أصناف» يقول 0 رغم ربط صنفين فعليًا. */
  function linkedItemsFor(D, id, name) {
    var nm = norm(name || ''), out = [];
    docList(D, 'items').forEach(function (it) {
      if (!it) return;
      var hit = (id && (same(it.supplierId, id) || same(it.supplier, id))) ||
        (nm && norm(it.supplier || '') === nm);
      if (!hit && Array.isArray(it.supplierLinks)) {
        hit = it.supplierLinks.some(function (l) {
          return l && ((id && (same(l.id, id) || same(l.supplierId, id))) ||
            (nm && norm(l.name || '') === nm));
        });
      }
      if (hit) out.push(String(it.name || it.id || 'صنف'));
    });
    return out;
  }
  function buildSupplier(d, D, docS, rec) {
    var id = docS ? docS.id : (rec ? rec.id : '');
    var name = String((rec && rec.name) || (docS && docS.name) || '').trim();
    /* الملغي بعد استلام جزئي يفضل دينه المستلم؛ الملغي قبل أي استلام لا دين ولا التزام */
    var pos = d.pos.filter(function (p) {
      return same(p.supplierId, id) && (p.status !== 'ملغي' || poReceivedValue(p) > 0);
    });
    var openPos = pos.filter(function (p) { return !p.paid && p.status !== 'ملغي'; });
    /* المستحق = افتتاحي + قيمة المستلم فعليًا + تسويات − دفعات. غير المستلم
       التزام مفتوح منفصل (openCommitment) لا يدخل الرصيد ولا كشف الحساب. */
    var led = ledgerOf(d, 'supplier', id), charges = 0, payments = 0;
    led.forEach(function (e) {
      if (e.kind === 'charge') charges += num(e.amount);
      else if (e.kind === 'payment') payments += num(e.amount);
    });
    /* رصيد المورد من الإعداد (docS.balance) هو الافتتاحي لو ملف CRM لسه فاضي */
    var opening = (rec && num(rec.opening)) ? num(rec.opening) : num(docS && docS.balance);
    var posTotal = 0, receivedTotal = 0, openCommitment = 0;
    pos.forEach(function (p) {
      posTotal += num(p.total);
      var got = poReceivedValue(p);
      receivedTotal += got;
      if (p.status !== 'ملغي') openCommitment += Math.max(0, num(p.total) - got);
    });
    receivedTotal = Math.round(receivedTotal * 100) / 100;
    openCommitment = Math.round(openCommitment * 100) / 100;
    return {
      party: 'supplier', id: id, name: name,
      phone: rec ? String(rec.phone || '') : '',
      itemsText: rec ? String(rec.itemsText || '') : '',
      itemsCount: linkedItemsFor(D, id, name).length,
      linkedItems: linkedItemsFor(D, id, name),
      leadDays: rec ? num(rec.leadDays) : (docS ? num(docS.lead) : 0),
      terms: (rec && rec.terms) || 'كاش',
      notes: rec ? String(rec.notes || '') : '',
      opening: opening, charges: charges, payments: payments,
      posCount: pos.length, posOpen: openPos.length, posTotal: posTotal,
      receivedTotal: receivedTotal, openCommitment: openCommitment,
      lastPO: latest(pos, 'date'),
      balance: Math.round((opening + receivedTotal + charges - payments) * 100) / 100,
      hasFile: !!rec, inDoc: !!docS, openPos: openPos, pos: pos
    };
  }

  /* كل العملاء: اللي في المستند + اللي اتضاف من الوحدة */
  function allCustomers(opts) {
    opts = opts || {};
    var d = db(), D = doc(), out = [], seen = {};
    docList(D, 'customers').forEach(function (c) {
      if (!c || !c.id) return;
      seen[c.id] = 1;
      out.push(buildCustomer(d, D, c, d.customers[c.id] || null));
    });
    Object.keys(d.customers).forEach(function (id) {
      if (seen[id]) return;
      out.push(buildCustomer(d, D, null, d.customers[id]));
    });
    return applyFilters(out, opts, 'customer');
  }
  function allSuppliers(opts) {
    opts = opts || {};
    var d = db(), D = doc(), out = [], seen = {};
    docList(D, 'suppliers').forEach(function (s) {
      if (!s || !s.id) return;
      seen[s.id] = 1;
      out.push(buildSupplier(d, D, s, d.suppliers[s.id] || null));
    });
    Object.keys(d.suppliers).forEach(function (id) {
      if (seen[id]) return;
      out.push(buildSupplier(d, D, null, d.suppliers[id]));
    });
    return applyFilters(out, opts, 'supplier');
  }
  function customerById(id) {
    var list = allCustomers({});
    for (var i = 0; i < list.length; i++) if (same(list[i].id, id)) return list[i];
    return null;
  }
  function supplierById(id) {
    var list = allSuppliers({});
    for (var i = 0; i < list.length; i++) if (same(list[i].id, id)) return list[i];
    return null;
  }

  /* ============================ بحث وفلترة ============================ */
  function haystack(x) {
    var parts = [x.name, x.phone, x.address, x.notes, x.itemsText, x.tag];
    (x.prices || []).forEach(function (p) { parts.push(p.item); });
    return norm(parts.join(' '));
  }
  function applyFilters(list, opts, party) {
    var q = norm(opts.q || '');
    var tag = opts.tag || '', due = opts.due || '';
    var out = list.filter(function (x) {
      if (q && haystack(x).indexOf(q) < 0) return false;
      if (tag && party === 'customer' && x.tag !== tag) return false;
      if (due === 'due' && !(x.balance > 0.004)) return false;
      if (due === 'paid' && Math.abs(x.balance) > 0.004) return false;
      if (due === 'credit' && !(x.balance < -0.004 ||
        (party === 'customer' && num(x.returnCredit) > 0.004))) return false;
      if (due === 'nophone' && x.phone) return false;
      if (opts.terms && party === 'supplier' && x.terms !== opts.terms) return false;
      return true;
    });
    if (party === 'supplier') {
      out.sort(function (a, b) { return b.balance - a.balance || a.name.localeCompare(b.name, 'ar'); });
    } else {
      out.sort(function (a, b) { return b.balance - a.balance || b.revenue - a.revenue || a.name.localeCompare(b.name, 'ar'); });
    }
    return out;
  }

  /* ============================ كشف الحساب ============================ */
  /* سطور الكشف: plus = اللي عليه/علينا زاد، minus = اللي اتدفع */
  function statement(party, id, opts) {
    opts = opts || {};
    var d = db(), D = doc(), lines = [], opening = 0, name = '';
    if (party === 'customer') {
      var c = customerById(id);
      if (!c) return { ok: false, msg: 'العميل مش موجود' };
      name = c.name; opening = c.opening;
      lines.push({ date: c.since, kind: 'رصيد افتتاحي', ref: '', desc: 'بداية الحساب', plus: c.opening, minus: 0 });
      c.unpaid.forEach(function (o) {
        lines.push({ date: o.date || c.since, kind: 'طلب آجل', ref: o.id || '',
          desc: (o.item || 'طلب') + (num(o.qty) ? ' × ' + num(o.qty) : ''), plus: num(o.total), minus: 0 });
      });
      /* متبقي فواتير الكاشير الآجلة سطر لكل فاتورة بالمتبقي الفعلي، عشان
         مجموع الكشف يطابق رصيد الملف (اللي بيضم retailDue) */
      (c.retailInvoices || []).forEach(function (r) {
        lines.push({ date: r.at || c.since, kind: 'فاتورة كاشير آجلة', ref: r.no || '',
          desc: 'متبقي فاتورة كاشير (إجمالي ' + money(r.total) + ' · مدفوع ' + money(r.paid) + ')',
          plus: num(r.due), minus: 0 });
      });
      /* فواتير كاشير مسددة: سطور معلوماتية plus/minus صفر — تاريخ شراء
         العميل باين في كشفه من غير ما الرصيد يتحرك مرتين (الآجلة فوق
         بسطر متبقيها، والمدفوعة خلصت فمفيش دين ولا قيد دفتر فوقها) */
      (c.posInvoices || []).forEach(function (r) {
        if (num(r.due) > 0.004) return;
        lines.push({ date: r.at || c.since, kind: 'فاتورة كاشير مسددة', ref: r.no || '',
          desc: (r.desc ? r.desc + ' · ' : '') + 'إجمالي ' + money(r.total) +
            ' · مدفوع ' + money(r.paid) + ' · متبقي صفر (معلوماتية — بره رصيد الدين)',
          plus: 0, minus: 0 });
      });
      /* رصيد المرتجعات في كشف الحساب: سطور دفتر الرصيد مربوطة
         بالإشعار/الفاتورة، بلا أثر على رصيد «عليه» (المتبقي فوق
         بيتحسب من الفواتير نفسها) — عشان الرصيد ما يبقاش شبح
         بره ملف العميل وكشفه، وصرفه بيظهر هنا كمان. */
      try {
        /* بالتطبيع زي دين الكاشير: صيغة اسم مختلفة في الفاتورة ما تخفيش
           الرصيد ولا صرفه من الكشف، والرصيد بعدها مجموع الصيغ كلها */
        var creditRows = returnCreditRows(c.name);
        creditRows.forEach(function (x) {
          var xd = new Date(x.at || Date.now());
          var day = xd.getFullYear() + '-' + String(xd.getMonth() + 1).padStart(2, '0') +
            '-' + String(xd.getDate()).padStart(2, '0');
          lines.push({ date: day,
            kind: num(x.delta) >= 0 ? 'رصيد مرتجع له' : 'صرف رصيد مرتجع',
            ref: x.ref || '',
            desc: (x.kind || '') + ' · ' + (num(x.delta) >= 0 ? '+' : '−') +
              money(Math.abs(num(x.delta))) + ' · رصيد المرتجعات بعدها ' + money(x.balanceAfter) +
              ' (تسوية مش نقدي جديد)',
            plus: 0, minus: 0 });
        });
      } catch (e) {}
    } else {
      var s = supplierById(id);
      if (!s) return { ok: false, msg: 'المورد مش موجود' };
      name = s.name; opening = s.opening;
      lines.push({ date: earliest(s.pos, 'date') || today(), kind: 'رصيد افتتاحي', ref: '', desc: 'بداية الحساب', plus: s.opening, minus: 0 });
      s.pos.forEach(function (p) {
        var got = poReceivedValue(p);
        var items = (p.lines || []).map(function (l) { return l.item; }).join(' · ') || 'أمر شراء';
        if (got > 0) lines.push({ date: p.statusAt || p.date || today(), kind: 'استلام أمر شراء', ref: p.no || p.id,
          desc: items + ' — مستلم بقيمة ' + money(got) + ' من ' + money(num(p.total)), plus: got, minus: 0 });
        var left = p.status === 'ملغي' ? 0 : Math.max(0, num(p.total) - got);
        if (left > 0) lines.push({ date: p.date || today(), kind: 'التزام مفتوح', ref: p.no || p.id,
          desc: items + ' — باقي الاستلام ' + money(left) + ' (مش دين مستحق لحد ما يوصل)', plus: 0, minus: 0 });
      });
    }
    ledgerOf(d, party, id).forEach(function (e) {
      var isPay = e.kind === 'payment';
      lines.push({ date: e.date || today(), kind: isPay ? 'دفعة' : 'تسوية',
        ref: '', desc: (e.note || '') + (e.method && isPay ? (e.note ? ' — ' : '') + e.method : '') +
          /* كل دفعة بمصدرها وحسابها: دخلت فين فعلًا، ولا تسوية بلا كاش */
          (isPay && e.cashAccount ? ' · دخلت حساب ' + e.cashAccount + ' في الخزنة' : '') +
          (isPay && e.treasury === 'credit' ? ' · صرف رصيد مرتجع بلا كاش جديد' : '') +
          (isPay && e.treasury === 'outside' ? ' · خارج الدرج' : '') +
          (isPay && e.treasury === 'cheque-pending' ? ' · شيك لسه ما اتصرفش' : ''),
        plus: isPay ? 0 : num(e.amount), minus: isPay ? num(e.amount) : 0 });
    });
    lines.forEach(function (l, i) { l._i = i; });
    lines.sort(function (a, b) {
      var x = String(a.date || ''), y = String(b.date || '');
      if (x !== y) return x < y ? -1 : 1;
      return a._i - b._i;
    });
    var run = 0, out = [], carried = 0;
    lines.forEach(function (l) {
      run += num(l.plus) - num(l.minus);
      var inRange = (!opts.from || String(l.date) >= opts.from) && (!opts.to || String(l.date) <= opts.to);
      if (!inRange) { carried = run; return; }
      l.balance = run;
      out.push(l);
    });
    var totalPlus = 0, totalMinus = 0;
    out.forEach(function (l) { totalPlus += num(l.plus); totalMinus += num(l.minus); });
    return { ok: true, party: party, id: id, name: name, lines: out, carried: carried,
      totalPlus: totalPlus, totalMinus: totalMinus, balance: carried + totalPlus - totalMinus,
      /* رصيد مرتجع له منفصل عن «عليه»: مصدره دفتر المرتجعات، وبيتصرف
         باختيار صريح — مش صافي تلقائي يخفي الرقمين */
      returnCredit: party === 'customer' ? returnCreditBalance(name) : 0,
      balanceParts: party === 'customer'
        ? balanceParts(carried + totalPlus - totalMinus, returnCreditBalance(name)) : null };
  }

  /* ============================ حفظ الملفات ============================ */
  /* رقم التليفون: أرقام و+ ومسافات بس — أي حرف يرجّع null */
  function cleanPhone(v) {
    var raw = digits(v).trim();
    if (!raw) return '';
    if (/[^\d+\s\-()]/.test(raw)) return null;
    return raw.replace(/[^\d+ ]/g, '').trim();
  }

  function cleanPrices(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (p) {
      var item = String(p && p.item || '').trim();
      var price = num(p && p.price);
      if (!item || !(price > 0)) return;
      for (var i = 0; i < out.length; i++) if (same(out[i].item, item)) return;
      out.push({ itemId: String(p.itemId || ''), item: item, price: price });
    });
    return out;
  }

  function saveCustomer(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم العميل' };
    if (name.length > 80) return { ok: false, msg: 'الاسم طويل أوي — ٨٠ حرف بالكتير' };
    var phone = cleanPhone(o.phone);
    if (phone === null) return { ok: false, msg: 'رقم التليفون فيه حروف — اكتب أرقام بس زي 01012345678' };
    if (phone && phone.replace(/\D/g, '').length < 8) return { ok: false, msg: 'رقم التليفون مش صحيح — اكتبه زي 01012345678' };
    var tag = TAGS.indexOf(o.tag) > -1 ? o.tag : 'عادي';
    var d = db(), id = String(o.id || '');
    var docC = id ? docCustomer(id) : null;
    var rec = id ? (d.customers[id] || null) : null;
    if (!id) {
      do { d.seq.cu = num(d.seq.cu) + 1; id = 'CU-' + d.seq.cu; } while (docCustomer(id) || d.customers[id]);
    }
    var oldName = (rec && rec.name) || (docC && docC.name) || '';
    var since = o.since || (rec && rec.since) || today();
    if (String(since) > today()) return { ok: false, msg: 'تاريخ أول تعامل في المستقبل — راجع التاريخ' };
    rec = {
      id: id, name: name, phone: phone,
      address: String(o.address || '').trim(), notes: String(o.notes || '').trim(),
      tag: tag, since: since, opening: num(o.opening), prices: cleanPrices(o.prices),
      at: nowIso(), by: me().name
    };
    d.customers[id] = rec;
    /* المستند الأساسي: العميل الجديد يتضاف، وتغيير الاسم بيمشي مع الطلبات عشان السجل مايتقطعش */
    var D2 = doc(), list = docList(D2, 'customers'), found = false;
    list.forEach(function (c) { if (same(c.id, id)) { c.name = name; found = true; } });
    if (!found) list.push({ id: id, name: name, orders: 0, revenue: 0, due: 0 });
    if (oldName && oldName !== name) {
      docList(D2, 'orders').forEach(function (ord) { if (same(ord.customer, oldName)) ord.customer = name; });
    }
    D2.customers = list;
    var docOk = docSave(D2);
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    audit('ملف عميل: ' + name + ' — حفظ', id);
    return { ok: true, id: id, docSynced: docOk, warn: docOk ? '' : 'الملف اتحفظ، بس المستند الأساسي مااتحفظش — جرّب تاني بعد شوية' };
  }

  function deleteCustomer(id) {
    var c = customerById(id);
    if (!c) return { ok: false, msg: 'العميل مش موجود' };
    if (c.orders > 0) return { ok: false, msg: 'عليه ' + fmt(c.orders) + ' طلب في السجل — مينفعش يتمسح. سيب الملف زي ما هو.' };
    if (c.balance > 0.004) return { ok: false, msg: 'عليه مستحق ' + money(c.balance) + ' — سجّل السداد الأول' };
    if (c.balance < -0.004) return { ok: false, msg: 'له ' + money(-c.balance) + ' زيادة مدفوعة — سوّيها الأول قبل حذف الملف' };
    if (num(c.returnCredit) > 0.004) return { ok: false, msg: 'له رصيد مرتجع ' + money(c.returnCredit) + ' — اصرفه أو سوّيه الأول قبل حذف الملف' };
    var d = db();
    delete d.customers[id];
    d.ledger = d.ledger.filter(function (e) { return !(e.party === 'customer' && same(e.partyId, id)); });
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    var D2 = doc();
    D2.customers = docList(D2, 'customers').filter(function (c2) { return !same(c2.id, id); });
    docSave(D2);
    audit('حذف عميل: ' + c.name, id);
    return { ok: true };
  }

  function saveSupplier(o) {
    o = o || {};
    var name = String(o.name || '').trim();
    if (!name) return { ok: false, msg: 'اكتب اسم المورد' };
    if (name.length > 80) return { ok: false, msg: 'الاسم طويل أوي — ٨٠ حرف بالكتير' };
    var phone = cleanPhone(o.phone);
    if (phone === null) return { ok: false, msg: 'رقم التليفون فيه حروف — اكتب أرقام بس زي 01012345678' };
    if (phone && phone.replace(/\D/g, '').length < 8) return { ok: false, msg: 'رقم التليفون مش صحيح — اكتبه زي 01012345678' };
    var lead = num(o.leadDays);
    if (lead < 0 || lead > 365) return { ok: false, msg: 'مدة التوريد لازم تكون بين ٠ و٣٦٥ يوم' };
    var terms = TERMS.indexOf(o.terms) > -1 ? o.terms : 'كاش';
    var d = db(), id = String(o.id || '');
    var docS = id ? docSupplier(id) : null;
    var rec = id ? (d.suppliers[id] || null) : null;
    if (!id) {
      do { d.seq.sp = num(d.seq.sp) + 1; id = 'SP-' + d.seq.sp; } while (docSupplier(id) || d.suppliers[id]);
    }
    var oldName = (rec && rec.name) || (docS && docS.name) || '';
    rec = {
      id: id, name: name, phone: phone, itemsText: String(o.itemsText || '').trim(),
      leadDays: lead, terms: terms, opening: num(o.opening), notes: String(o.notes || '').trim(),
      at: nowIso(), by: me().name
    };
    d.suppliers[id] = rec;
    var D2 = doc(), list = docList(D2, 'suppliers'), found = false;
    list.forEach(function (s) { if (same(s.id, id)) { s.name = name; found = true; } });
    if (!found) list.push({ id: id, name: name, items: 0, lead: lead, otif: 0, balance: 0, rating: 0 });
    if (oldName && oldName !== name) {
      docList(D2, 'items').forEach(function (it) { if (same(it.supplier, oldName)) it.supplier = name; });
    }
    D2.suppliers = list;
    var docOk = docSave(D2);
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    /* نفس المورد لازم يبقى في دفتر الموردين بنفس الرقم (من a38):
       افتتاحي الدفتر صفر لأن الافتتاحي الحقيقي هنا وبيتعرض موحّد. */
    try {
      if (window.QPurchasing && window.QPurchasing.ensureSupplier)
        window.QPurchasing.ensureSupplier({ id: id, name: name, lead: lead, creditDays: 30 });
    } catch (eES) {}
    audit('ملف مورد: ' + name + ' — حفظ', id);
    return { ok: true, id: id, docSynced: docOk, warn: docOk ? '' : 'الملف اتحفظ، بس المستند الأساسي مااتحفظش' };
  }

  function deleteSupplier(id) {
    var s = supplierById(id);
    if (!s) return { ok: false, msg: 'المورد مش موجود' };
    if (s.itemsCount > 0) return { ok: false, msg: 'مربوط بـ' + fmt(s.itemsCount) + ' صنف (' +
      (s.linkedItems || []).slice(0, 4).join('، ') + ') — الحذف هيقطع الربط. فك ربطه من «تعديل الصنف» الأول، أو سيب الملف زي ما هو والتاريخ محفوظ' };
    if (s.posCount > 0) return { ok: false, msg: 'عليه ' + fmt(s.posCount) + ' أمر شراء — مينفعش يتمسح، التاريخ والديون لازم يفضلوا مربوطين بالملف' };
    if (s.balance > 0.004) return { ok: false, msg: 'ليه مستحق ' + money(s.balance) + ' — سجّل الدفع الأول' };
    if (s.balance < -0.004) return { ok: false, msg: 'لنا عنده ' + money(-s.balance) + ' دفعة مقدمة — سوّيها الأول قبل حذف الملف' };
    var d = db();
    delete d.suppliers[id];
    d.ledger = d.ledger.filter(function (e) { return !(e.party === 'supplier' && same(e.partyId, id)); });
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    var D2 = doc();
    D2.suppliers = docList(D2, 'suppliers').filter(function (s2) { return !same(s2.id, id); });
    docSave(D2);
    audit('حذف مورد: ' + s.name, id);
    return { ok: true };
  }

  /* ============================ الحركة المالية ============================ */
  function partyOf(party, id) {
    return party === 'supplier' ? supplierById(id) : customerById(id);
  }
  /* دفعة من ملف العميل/المورد — عقد الفلوس:
     - عميل عليه فواتير كاشير آجلة: الجزء اللي يغطي متبقيها بيتحصّل
       عليها فعليًا (QRetail.collect: ختم الفاتورة + حركة خزنة بوسيلتها،
       أقدم فاتورة الأول)، والباقي قيد دفتر + حركة خزنة «تحصيل آجل»
       بحساب وسيلته (كاش=درج، فودافون كاش=محفظة، تحويل بنكي=بنك) بوسم
       حتمي crm-pay-<مفتاح المحاولة>. قبل كده باقي الدفتر كان قيدًا بس:
       آجل 400 اتحصّل منه 50 كاش فالمستحق بقى 350 والدرج و«تحصيل آجل
       النهارده» فضلوا صفر — فلوس دخلت المحل ومش في أي حساب.
     - كاش خارج الدرج اختيار صريح بسبب مكتوب وبيتوسم على القيد،
       والشيك ما يدخلش درج ولا بنك قبل ما يتصرف (موسوم cheque-pending).
     - «رصيد عميل» صرف رصيد مرتجع قائم جزئي/كلي: خصم دفتر الرصيد مرة
       واحدة بمرجع حتمي، صفر حركة خزنة — مش كاش جديد.
     - فشل أي خطوة بعد ما جزء اتسجل فعلًا (تحصيل كاشير/خزنة/خصم رصيد)
       بيرجع ok:false برقم اللي اتسجل، وإعادة نفس الدفعة بنفس المفتاح
       بتكمل الناقص بس: المحصّل على الفواتير بيتحسب من دفعاتها بمفتاح
       المحاولة، وحركة الخزنة بوسمها duplicate، وخصم الرصيد بمرجعه.
     - دفعة المورد: قيد دفتر + حركة خزنة «دفع مورد» خارجة بحساب
       وسيلتها (كاش=درج، فودافون كاش=محفظة، تحويل/كارت=بنك) بوسم
       crm-supplier-pay-<مفتاح المحاولة> قبل قيد الدفتر، ففشل الخزنة =
       لا قيد ولا نقص مستحق، وإعادة نفس المحاولة duplicate بلا حركة
       تانية. كاش خارج الدرج بسبب مكتوب وبلا حركة، والشيك
       cheque-pending بلا درج/بنك قبل الصرف. الزيادة عن المستحق
       دفعة مقدمة موسومة prepaid بتتستهلك تلقائيًا قدام أي مستحق
       لاحق لأن الرصيد نفسه سالب لحد ما يتغطى. */
  function addMove(o) {
    o = o || {};
    var party = o.party === 'supplier' ? 'supplier' : 'customer';
    var kind = o.kind === 'charge' ? 'charge' : 'payment';
    var g = deny('money', kind === 'payment' ? 'تسجيل دفعة' : 'تسجيل تسوية');
    if (g) return { ok: false, msg: g };
    var vm = partyOf(party, o.partyId);
    if (!vm) return { ok: false, msg: party === 'supplier' ? 'المورد مش موجود' : 'العميل مش موجود' };
    var amount = Math.round(num(o.amount) * 100) / 100;
    if (!(amount > 0)) return { ok: false, msg: 'اكتب مبلغ أكبر من صفر' };
    /* وسيلة صريحة: أسماء بديلة معروفة بتتطبع، والمجهول رفض معلن بدل
       ما يقع كاش صامت في الدرج وهو تحويل/محفظة */
    var methodAlias = { 'كاش': 'كاش', 'نقدي': 'كاش', 'نقدًا': 'كاش', 'نقدا': 'كاش',
      'فودافون كاش': 'فودافون كاش', 'محفظة': 'فودافون كاش', 'محفظة إلكترونية': 'فودافون كاش',
      'انستاباي': 'فودافون كاش', 'إنستاباي': 'فودافون كاش',
      'تحويل بنكي': 'تحويل بنكي', 'تحويل': 'تحويل بنكي', 'كارت': 'تحويل بنكي', 'بطاقة': 'تحويل بنكي',
      'شيك': 'شيك', 'رصيد عميل': 'رصيد عميل' };
    var method = kind === 'payment' ? methodAlias[String(o.method || 'كاش').trim()] : '';
    if (kind === 'payment' && !method)
      return { ok: false, msg: 'وسيلة الدفع «' + String(o.method || '') + '» مش معروفة — اختار كاش/فودافون كاش/تحويل بنكي/شيك' +
        (party === 'customer' ? '/رصيد عميل' : '') + '، الدفعة ما اتسجلتش' };
    if (method === 'رصيد عميل' && party !== 'customer')
      return { ok: false, msg: '«رصيد عميل» لصرف رصيد مرتجع عميل بس — دفعة المورد بوسيلة فعلية' };
    var cashOutside = kind === 'payment' && !!o.cashOutside;
    var outsideReason = String(o.outsideReason || '').trim();
    if (cashOutside && method !== 'كاش')
      return { ok: false, msg: '«خارج الدرج» للكاش بس — التحويل بيروح البنك والمحفظة لحسابها' + (party === 'customer' ? ' ورصيد العميل تسوية بلا كاش' : '') };
    if (cashOutside && !outsideReason)
      return { ok: false, msg: 'كاش خارج الدرج محتاج سبب مكتوب (مثال: اتسلّم مع المالك بره المحل) — أو سيب الافتراضي يدخل الدرج. الدفعة ما اتسجلتش' };
    /* إعادة نفس الدفعة بنفس المفتاح = نفس القيد، لا دفع مرتين */
    if (o.idemKey) {
      var dupMove = null;
      db().ledger.forEach(function (e) {
        if (e.idemKey === o.idemKey && e.party === party && same(e.partyId, o.partyId)) dupMove = e;
      });
      if (dupMove) return { ok: true, move: dupMove, duplicate: true,
        collected: num(dupMove.retailCollected), warning: '' };
    }
    var date = o.date || today();
    if (String(date) > today()) return { ok: false, msg: 'التاريخ في المستقبل — راجع التاريخ' };
    if (kind === 'payment' && amount > vm.balance + 0.004 && !o.allowOver) {
      return { ok: false, needConfirm: true, advance: Math.round((amount - Math.max(0, num(vm.balance))) * 100) / 100,
        msg: party === 'supplier'
          ? (vm.balance > 0.004
            ? 'تقسيم الدفعة: ' + money(vm.balance) + ' سداد مستحق + ' + money(amount - vm.balance) + ' دفعة مقدمة عند المورد تتخصم من مستحق جاي — أكّد لو ده قصدك'
            : 'مفيش مستحق للمورد دلوقتي — الدفعة كلها (' + money(amount) + ') هتبقى دفعة مقدمة عند المورد، أكّد لو ده قصدك')
          : (vm.balance > 0.004
            ? 'المبلغ أكبر من المستحق عليه (' + money(vm.balance) + ') — الزيادة هتبقى «له» رصيد دائن، راجع الرقم'
            : 'مفيش مستحق عليه أصلًا (' + balanceLabel(vm.balance, vm.returnCredit) + ') — أي دفعة هتبقى «له» زيادة، راجع الرقم') };
    }
    var acct = method === 'كاش' ? 'درج' : method === 'فودافون كاش' ? 'محفظة'
      : method === 'تحويل بنكي' ? 'بنك' : '';
    var retailDue = party === 'customer' && kind === 'payment' ? num(vm.retailDue) : 0;
    var expectLedger = Math.round((amount - Math.min(amount, retailDue)) * 100) / 100;
    /* فحوص قبل أي أثر: خزنة مش محملة/فترة تاريخ سابق مقفولة/رصيد
       مرتجع ناقص = رفض نظيف قبل تحصيل كاشير جزئي يصعب التراجع عنه */
    if (kind === 'payment' && expectLedger > 0.004 && acct && !cashOutside) {
      if (!window.QCashbox || !window.QCashbox.addMove)
        return { ok: false, msg: 'الخزنة مش محمّلة — الدفعة ما اتسجلتش عشان ما يتحركش المستحق من غير حركة خزنة مقابلة، حدّث الصفحة وحاول تاني' };
      if (String(date) < today() && window.QPeriod && window.QPeriod.guardDate) {
        var gp = null;
        try { gp = window.QPeriod.guardDate(date, 'تحصيل آجل بتاريخ سابق'); } catch (e) { gp = null; }
        if (gp && !gp.ok) return { ok: false, msg: gp.msg || 'فترة التاريخ ده مقفولة — سجّل التحصيل بتاريخ النهارده أو راجع قفل الفترة' };
      }
    }
    if (method === 'رصيد عميل') {
      /* اللي اتصرف فعلًا في محاولة سابقة بنفس المفتاح (تحصيل كاشير أو
         خصم دفتر) مش مطلوب تاني من المتاح */
      var alreadySpent = 0;
      if (o.idemKey && window.QRetail && window.QRetail.invoices) {
        try {
          (window.QRetail.invoices() || []).forEach(function (inv) {
            (inv.payments || []).forEach(function (p) {
              if (p.method === 'رصيد عميل' && String(p.idemKey || '').indexOf(o.idemKey + ':') === 0)
                alreadySpent += num(p.amount);
            });
          });
        } catch (e2) {}
        returnCreditRows(vm.name).forEach(function (x) {
          if (x.delta < 0 && String(x.ref).indexOf('crm-credit:' + o.idemKey + ' · ') === 0)
            alreadySpent += -x.delta;
        });
      }
      var availCredit = returnCreditBalance(vm.name);
      if (amount - alreadySpent > availCredit + 0.004)
        return { ok: false, msg: 'رصيد مرتجع «' + vm.name + '» المتاح ' + money(availCredit) +
          ' بس والمطلوب صرفه ' + money(amount - alreadySpent) + ' — اكتب مبلغ في حدود الرصيد أو وسيلة تانية. مفيش حاجة اتسجلت' };
    }
    /* جزء فواتير الكاشير: اللي اتحصّل في محاولة سابقة بنفس المفتاح
       بيتحسب من دفعات الفواتير نفسها، فالإعادة بعد فشل لاحق ما
       تحوّلش الجزء ده لقيد دفتر فوق ختم الفاتورة (ازدواج مستحق) */
    var ledgerAmount = amount, collectedRetail = 0, collectWarning = '';
    if (party === 'customer' && kind === 'payment' && retailDue > 0.004 &&
        window.QRetail && window.QRetail.collect && window.QRetail.invoices) {
      var methodMap = { 'كاش': 'كاش', 'فودافون كاش': 'محفظة', 'تحويل بنكي': 'تحويل',
        'شيك': 'شيك', 'رصيد عميل': 'رصيد عميل' };
      var collectMethod = methodMap[method] || 'كاش';
      var alreadyByInv = {}, left = amount, allDup = true, warnings = [];
      var allInvs = [];
      try { allInvs = window.QRetail.invoices() || []; } catch (e3) { allInvs = []; }
      if (o.idemKey) allInvs.forEach(function (inv) {
        (inv.payments || []).forEach(function (p) {
          if (String(p.idemKey || '').indexOf(o.idemKey + ':') === 0) {
            alreadyByInv[inv.no] = Math.round(((alreadyByInv[inv.no] || 0) + num(p.amount)) * 100) / 100;
            collectedRetail = Math.round((collectedRetail + num(p.amount)) * 100) / 100;
          }
        });
      });
      left = Math.round((amount - collectedRetail) * 100) / 100;
      var openInvs = allInvs
        .filter(function (inv) { return inv && norm(inv.client) === norm(vm.name) && num(window.QRetail.dueOf(inv)) > 0.004; })
        .sort(function (a, b) { return String(a.at) < String(b.at) ? -1 : 1; });
      for (var ii = 0; ii < openInvs.length && left > 0.004; ii++) {
        if (alreadyByInv[openInvs[ii].no]) continue;
        var invDue = num(window.QRetail.dueOf(openInvs[ii]));
        var take = Math.min(left, invDue);
        var cres = window.QRetail.collect({ invoiceNo: openInvs[ii].no, amount: take,
          method: collectMethod, cashOutside: cashOutside, outsideReason: outsideReason,
          idemKey: o.idemKey ? o.idemKey + ':' + openInvs[ii].no : '' });
        if (!cres.ok) {
          /* وقوف معلن بدل قيد دفتر يخفي الدين وفاتورة الكاشير لسه
             مستحقة في المستحقات = تحصيل مزدوج مستني */
          return { ok: false, collected: collectedRetail,
            msg: 'تحصيل فاتورة كاشير ' + openInvs[ii].no + ' وقف: ' + (cres.msg || 'سبب غير معروف') +
              (collectedRetail > 0 ? ' — اللي اتحصّل فعلًا على فواتير تانية ' + money(collectedRetail) +
                ' ثابت، صلّح السبب وأعد نفس الدفعة بنفس البيانات وهيكمل الناقص بس من غير تكرار' : ' — مفيش حاجة اتسجلت') +
              (method === 'رصيد عميل' && returnCreditBalance(vm.name) > 0.004
                ? '. رصيد المرتجع باين في ملف العميل (' + money(returnCreditBalance(vm.name)) +
                  ') لكنه مسجل بصيغة اسم مختلفة عن فاتورة الكاشير، فصرفه عليها من الكاشير مش متاح لحد ما الاسم يتوحد — اصرفه على مستحق دفتر (افتتاحي/طلبات) من ملف العميل لو موجود'
                : '') };
        }
        collectedRetail = Math.round((collectedRetail + num(cres.applied)) * 100) / 100;
        left = Math.round((left - num(cres.applied)) * 100) / 100;
        if (!cres.duplicate) allDup = false;
        if (cres.warning) warnings.push(cres.warning);
      }
      collectWarning = warnings.join('؛ ');
      if (left <= 0.004) {
        audit('دفعة ' + money(amount) + ' — ' + vm.name + ' (تحصيل فواتير كاشير)', party + ':' + o.partyId);
        return { ok: true, move: null, collected: collectedRetail, treasury: cashOutside ? 'outside'
          : method === 'رصيد عميل' ? 'credit' : method === 'شيك' ? 'cheque-pending' : 'posted',
          duplicate: !!(o.idemKey && allDup && collectedRetail > 0), warning: collectWarning };
      }
      ledgerAmount = left;
    }
    var d = db();
    var rec = {
      id: uid(kind === 'payment' ? 'PM' : 'CH'), party: party, partyId: o.partyId, kind: kind,
      amount: ledgerAmount, date: date,
      method: kind === 'payment' ? method : '',
      note: String(o.note || '').trim() + (collectedRetail > 0 ? (String(o.note || '').trim() ? ' — ' : '') +
        'وتحصيل فواتير كاشير ' + money(collectedRetail) : '') +
        (cashOutside ? (String(o.note || '').trim() || collectedRetail > 0 ? ' — ' : '') +
          'كاش خارج الدرج: ' + outsideReason : '') +
        (method === 'شيك' ? (String(o.note || '').trim() || collectedRetail > 0 ? ' — ' : '') +
          'شيك لسه ما اتصرفش — مش في الدرج ولا البنك' : '') +
        (party === 'supplier' && kind === 'payment' && amount > Math.max(0, num(vm.balance)) + 0.004
          ? ' · منها دفعة مقدمة ' + money(amount - Math.max(0, num(vm.balance))) : ''),
      prepaid: (party === 'supplier' && kind === 'payment' && amount > Math.max(0, num(vm.balance)) + 0.004)
        ? Math.round((amount - Math.max(0, num(vm.balance))) * 100) / 100 : undefined,
      retailCollected: collectedRetail || undefined,
      cashOutside: cashOutside || undefined,
      outsideReason: cashOutside ? outsideReason : undefined,
      idemKey: o.idemKey || null, at: nowIso(), by: me().name
    };
    /* أثر الفلوس لجزء الدفتر قبل قيد الدفتر: حركة خزنة موسومة أو خصم
       رصيد مرتجع بمرجع حتمي. فشل الأثر = مفيش قيد، فالمستحق ما ينقصش
       على فلوس ما دخلتش حسابها. فشل حفظ القيد بعد الأثر = إعادة نفس
       الدفعة بتكمل القيد والأثر duplicate بوسمه/مرجعه، بلا حركة تانية
       وبلا تعويض يسمم وسم الإعادة. */
    var treasuryState = 'none';
    if (party === 'supplier' && kind === 'payment' && ledgerAmount > 0.004) {
      if (cashOutside) {
        treasuryState = 'outside';
      } else if (method === 'شيك') {
        treasuryState = 'cheque-pending';
      } else if (acct) {
        var supTag = 'crm-supplier-pay-' + (o.idemKey || rec.id);
        var smv = window.QCashbox.addMove('دفع مورد', ledgerAmount,
          'دفعة لمورد — ' + vm.name + ' (' + method + ')' +
            (String(o.note || '').trim() ? ' · ' + String(o.note).trim() : ''),
          { tag: supTag, account: acct,
            ts: String(date) === today() ? nowIso() : date });
        if (!smv || !smv.ok) return { ok: false, treasury: 'none',
          msg: 'حركة الخزنة ما اتسجلتش: ' + ((smv && smv.msg) || 'الخزنة مش محمّلة') +
            ' — قيد المورد ما اتحفظش والمستحق ما نقصش، صلّح السبب وأعد نفس الدفعة بنفس البيانات' };
        treasuryState = 'posted';
        rec.cashTag = supTag;
        rec.cashAccount = acct;
        if (smv.duplicate) collectWarning = (collectWarning ? collectWarning + '؛ ' : '') +
          'حركة الخزنة كانت مسجلة أصلًا بنفس وسم المحاولة — ما اتعملتش حركة تانية';
      }
    }
    if (party === 'customer' && kind === 'payment' && ledgerAmount > 0.004) {
      if (method === 'رصيد عميل') {
        var spend = spendReturnCredit(vm.name, ledgerAmount,
          'crm-credit:' + (o.idemKey || rec.id));
        if (!spend.ok) return { ok: false, collected: collectedRetail,
          msg: spend.msg + (collectedRetail > 0 ? ' — وجزء فواتير الكاشير ' + money(collectedRetail) +
            ' اتسجل فعلًا، أعد نفس الدفعة بعد الإصلاح وهيكمل الناقص بس' : '') };
        treasuryState = 'credit';
        rec.creditRef = 'crm-credit:' + (o.idemKey || rec.id);
      } else if (cashOutside) {
        treasuryState = 'outside';
      } else if (method === 'شيك') {
        treasuryState = 'cheque-pending';
      } else if (acct) {
        var cashTag = 'crm-pay-' + (o.idemKey || rec.id);
        var mv = window.QCashbox.addMove('تحصيل آجل', ledgerAmount,
          'تحصيل آجل من ملف العميل — ' + vm.name + ' (' + method + ')',
          { tag: cashTag, account: acct,
            ts: String(date) === today() ? nowIso() : date });
        if (!mv || !mv.ok) return { ok: false, collected: collectedRetail,
          msg: 'حركة الخزنة ما اتسجلتش: ' + ((mv && mv.msg) || 'الخزنة مش محمّلة') +
            ' — قيد العميل ما اتحفظش والمستحق ما نقصش' +
            (collectedRetail > 0 ? '، وجزء فواتير الكاشير ' + money(collectedRetail) +
              ' اتسجل فعلًا؛ صلّح السبب وأعد نفس الدفعة بنفس البيانات وهيكمل الناقص بس' : '') };
        treasuryState = 'posted';
        rec.cashTag = cashTag;
        rec.cashAccount = acct;
        if (mv.duplicate) collectWarning = (collectWarning ? collectWarning + '؛ ' : '') +
          'حركة الخزنة كانت مسجلة أصلًا بنفس وسم المحاولة — ما اتعملتش حركة تانية';
      }
    }
    rec.treasury = kind === 'payment' ? treasuryState : undefined;
    d.ledger.push(rec);
    if (!commit(d)) return { ok: false, collected: collectedRetail, treasury: treasuryState,
      msg: SAVE_FAIL + (treasuryState === 'posted'
        ? ' — بس حركة الخزنة اتسجلت فعلًا بوسم ' + rec.cashTag + ' في حساب ' + rec.cashAccount +
          '، أعد نفس الدفعة بنفس البيانات وهيكمل قيد العميل من غير حركة خزنة تانية'
        : treasuryState === 'credit'
          ? ' — بس رصيد المرتجع اتخصم فعلًا بمرجع ' + rec.creditRef +
            '، أعد نفس الدفعة بنفس البيانات وهيكمل قيد العميل من غير خصم تاني'
          : collectedRetail > 0 ? ' — بس جزء التحصيل على فواتير الكاشير اتسجل فعلًا (' +
            money(collectedRetail) + ')، أعد نفس الدفعة بنفس البيانات وهيكمل الناقص بس'
          : '') };
    audit((kind === 'payment' ? 'دفعة ' : 'تسوية ') + money(amount) + ' — ' + vm.name +
      (cashOutside ? ' (كاش خارج الدرج: ' + outsideReason + ')' : ''), party + ':' + o.partyId);
    return { ok: true, move: rec, collected: collectedRetail, treasury: treasuryState,
      warning: collectWarning };
  }
  function addPayment(o) { o = o || {}; o.kind = 'payment'; return addMove(o); }
  /* باب واحد لكل دفعة مورد من أي وحدة (دفتر المورد/المشتريات/Purchases Pro):
     قيد دفتر واحد + حركة خزنة «دفع مورد» واحدة بوسم المحاولة. المورد اللي
     جاي من وحدة تانية بلا ملف هنا بيتفتحله ملف بنفس الكود/الاسم بدل ما
     الفلوس تتسجل في مكان مقطوع. idem/idemKey = مفتاح المحاولة: إعادة نفس
     المحاولة duplicate بلا قيد/حركة تانية، وقسط جديد مساوٍ بمفتاح جديد
     بيعدي عادي بعد تأكيد الواجهة داخل التطبيق. */
  function supplierPay(o) {
    o = o || {};
    var id = String(o.partyId || o.supplierId || '').trim(), name = String(o.name || '').trim();
    var s = id ? supplierById(id) : null;
    if (!s && name) s = allSuppliers({}).filter(function (x) { return String(x.name || '').trim() === name; })[0] || null;
    if (!s && name) {
      var made = saveSupplier({ id: id, name: name, phone: o.phone || '' });
      if (!made.ok) return { ok: false, msg: made.msg || 'مقدرتش أفتح ملف المورد' };
      s = supplierById(made.id);
    }
    if (!s) return { ok: false, msg: 'المورد مش موجود' };
    var r = addPayment({ party: 'supplier', partyId: s.id, amount: o.amount, method: o.method,
      date: o.date, note: o.note, allowOver: o.allowOver !== false,
      cashOutside: !!o.cashOutside, outsideReason: o.outsideReason,
      idemKey: o.idemKey || o.idem || null });
    if (r && r.ok) { r.supplierId = s.id; r.balanceAfter = (supplierById(s.id) || {}).balance; }
    return r;
  }
  /* مطابقة مورد عبر الوحدات من غير ازدواج: دفتر CRM وPurchases Pro
     بيقروا نفس المكونات مرة واحدة (Pro يضيف استلاماته فقط)، فالصافي
     الموحّد واحد. فواتير المشتريات التاريخية تفضل منفصلة بتحذير لأنها
     قد تمثل نفس دين مسجل في الدفتر/Pro، فلا تُجمع فوقه تلقائيًا. */
  function supplierReconcile(idOrName) {
    var s = supplierById(idOrName) ||
      allSuppliers({}).filter(function (x) { return String(x.name || '').trim() === String(idOrName || '').trim(); })[0] || null;
    if (!s) return null;
    var purchOpen = null, proOpen = null;
    try {
      if (window.QPurchasing && window.QPurchasing.supplierOpen) purchOpen = window.QPurchasing.supplierOpen(s.id, s.name);
    } catch (e) {}
    try {
      if (window.QPurchasePro && window.QPurchasePro.payableOf) proOpen = window.QPurchasePro.payableOf(s.id);
    } catch (e2) {}
    var proNet = null, proAdvance = null;
    try {
      if (window.QPurchasePro && window.QPurchasePro.netOf) proNet = window.QPurchasePro.netOf(s.id);
      if (window.QPurchasePro && window.QPurchasePro.advanceOf) proAdvance = window.QPurchasePro.advanceOf(s.id);
    } catch (e3) {}
    /* Purchases Pro بقى يقرأ مكونات الدفتر مرة واحدة + استلاماته، فهو
       مش مصدرًا موازيًا للدفتر. التحذير الباقي لفواتير المشتريات
       التاريخية فقط، لأن فاتورتها قد تمثل نفس دين مسجل في مكان آخر. */
    var unifiedNet = proNet != null ? num(proNet) : num(s.balance);
    return { supplierId: s.id, name: s.name, crmBalance: num(s.balance),
      unifiedNet: unifiedNet,
      advance: proAdvance != null ? num(proAdvance) : Math.max(0, -num(s.balance)),
      purchasingOpen: purchOpen, proOpen: proOpen, proNet: proNet,
      parallelWarning: purchOpen != null && num(purchOpen) > 0.004
        ? 'فيه فواتير مشتريات مفتوحة (' + money(purchOpen) + ') جنب الرصيد الموحّد — راجع قبل الجمع عشان نفس الدين ما يتحسبش مرتين. الدفعات الجديدة بتتسجل من باب واحد وبتخصم من الخزنة مرة واحدة.'
        : '' };
  }
  function addCharge(o) { o = o || {}; o.kind = 'charge'; return addMove(o); }

  /* ============================ أوامر الشراء ============================ */
  function addPO(o) {
    o = o || {};
    var g = deny('purchase', 'أمر شراء');
    if (g) return { ok: false, msg: g };
    var s = supplierById(o.supplierId);
    if (!s) return { ok: false, msg: 'اختار المورد' };
    var lines = [];
    (Array.isArray(o.lines) ? o.lines : []).forEach(function (l) {
      var item = String(l && (l.item || l.name) || '').trim(), qty = num(l && l.qty), price = num(l && l.price);
      if (!item || !(qty > 0) || price < 0) return;
      /* ربط الصنف بالمعرف من أول لحظة: on-order والاستلام ما يخمّنوش بالاسم */
      lines.push({ item: item, itemId: l.itemId || null, sku: l.sku || null, barcode: l.barcode || null,
        qty: qty, price: price, receivedQty: Math.min(qty, Math.max(0, num(l.receivedQty))) });
    });
    if (!lines.length) return { ok: false, msg: 'ضيف بند واحد على الأقل (صنف وكمية)' };
    var total = 0;
    lines.forEach(function (l) { total += l.qty * l.price; });
    var d = db();
    /* اعتماد خطة مرتين = نفس الأمر: sourceKey حتمي من محتوى الخطة والمورد */
    if (o.sourceKey) {
      var dup = null;
      d.pos.forEach(function (p) { if (p.sourceKey === o.sourceKey && same(p.supplierId, s.id) && p.status !== 'ملغي') dup = p; });
      if (dup) return { ok: true, po: dup, duplicate: true };
    }
    d.seq.po = num(d.seq.po) + 1;
    var rec = {
      id: uid('PO'), no: 'PO-' + pad(d.seq.po, 4), supplierId: s.id, date: o.date || today(),
      total: total, status: 'مفتوح', paid: false, lines: lines,
      sourceKey: o.sourceKey || null, decisionId: o.decisionId || null,
      note: String(o.note || '').trim(), at: nowIso(), by: me().name
    };
    d.pos.push(rec);
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    audit('أمر شراء ' + rec.no + ' — ' + s.name + ' ' + money(total), s.id);
    return { ok: true, po: rec };
  }
  function setPOStatus(id, status) {
    if (['مفتوح', 'مستلم', 'ملغي'].indexOf(status) < 0) return { ok: false, msg: 'حالة أمر شراء غير معروفة' };
    var d = db(), rec = null;
    d.pos.forEach(function (p) { if (same(p.id, id)) rec = p; });
    if (!rec) return { ok: false, msg: 'أمر الشراء مش موجود' };
    if (rec.paid) return { ok: false, msg: 'الأمر اتدفع — مفيش تغيير بعد الدفع' };
    rec.status = status; rec.statusAt = nowIso();
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    audit('أمر شراء ' + rec.no + ' — ' + status, rec.supplierId);
    return { ok: true, po: rec };
  }
  /* استلام فعلي جزئي/كامل: يحدّث receivedQty وحالة الأمر ورصيد الصنف في QD.
     البند المربوط بـitemId يزيد رصيده؛ البند بالاسم بس يتربط لو الاسم وحيد،
     وغير كده الاستلام يتسجل على الأمر من غير تخمين صنف غلط ويتقال في النتيجة. */
  function receivePO(id, receipts) {
    var g = deny('purchase', 'استلام أمر شراء');
    if (g) return { ok: false, msg: g };
    var d = db(), rec = null;
    d.pos.forEach(function (p) { if (same(p.id, id)) rec = p; });
    if (!rec) return { ok: false, msg: 'أمر الشراء مش موجود' };
    if (rec.status === 'ملغي') return { ok: false, msg: 'الأمر ملغي — مفيش استلام عليه' };
    if (!window.QPlanLoop) return { ok: false, msg: 'وحدة الاستلام مش محملة — حدّث الصفحة' };
    var res = window.QPlanLoop.applyReceipt(rec.lines || [], receipts);
    if (!res.applied.length) return { ok: false, msg: res.errors[0] || 'مفيش كمية استلام صالحة' };
    var D = doc(), items = D.items || [], unlinked = [];
    res.applied.forEach(function (a) {
      var line = res.lines[a.index], it = null;
      items.forEach(function (x) {
        if (line.itemId && (same(x.id, line.itemId) || same(x.sku, line.itemId))) it = x;
      });
      if (!it) {
        var matches = items.filter(function (x) { return norm(x.name) === norm(line.item); });
        if (matches.length === 1) { it = matches[0]; line.itemId = it.id; }
      }
      if (!it) { unlinked.push(line.item); return; }
      var before = num(it.stock);
      if (num(line.price) > 0 && before > 0 && num(it.cost) > 0)
        it.cost = Math.round(((before * num(it.cost) + a.qty * num(line.price)) / (before + a.qty)) * 100) / 100;
      else if (num(line.price) > 0 && !(num(it.cost) > 0)) it.cost = num(line.price);
      it.stock = Math.round((before + a.qty) * 1000) / 1000;
      if (Array.isArray(it.batches)) it.batches.push({ id: 'PO-' + rec.no + '-' + (a.index + 1) + '-' + Date.now().toString(36),
        qty: a.qty, expiry: line.expiry || null, source: 'purchase-order', poId: rec.id });
      it.moves = Array.isArray(it.moves) ? it.moves : [];
      it.moves.push({ delta: a.qty, reason: 'استلام أمر شراء ' + rec.no, ref: rec.id, at: nowIso(), after: it.stock });
    });
    rec.lines = res.lines; rec.status = res.status; rec.statusAt = nowIso();
    rec.receipts = Array.isArray(rec.receipts) ? rec.receipts : [];
    rec.receipts.push({ at: nowIso(), by: me().name, lines: res.applied.map(function (a) {
      return { itemId: a.itemId, item: a.item, qty: a.qty }; }) });
    if (!commit(d)) return { ok: false, msg: SAVE_FAIL };
    if (D && items.length) docSave(D);
    audit('استلام أمر شراء ' + rec.no + ' — ' + res.status + ' (' + res.receivedQty + '/' + res.orderedQty + ')', rec.supplierId);
    return { ok: true, po: rec, applied: res.applied, status: res.status,
      receivedQty: res.receivedQty, orderedQty: res.orderedQty, remainingQty: res.remainingQty,
      unlinked: unlinked };
  }
  /* سداد أمر شراء جزئيًا أو كليًا: المبلغ الافتراضي كل المستحق عن المستلم
     فعليًا ناقص المدفوع قبل كده. دفع قبل أي استلام أو فوق المستحق مرفوض،
     وإعادة نفس idemKey duplicate بلا قيد ثانٍ. paid الكلي فقط بعد اكتمال
     الاستلام وسداد قيمته كلها. */
  function payPO(id, amount, idemKey) {
    var g = deny('money', 'دفع أمر شراء');
    if (g) return { ok: false, msg: g };
    var d = db(), rec = null;
    d.pos.forEach(function (p) { if (same(p.id, id)) rec = p; });
    if (!rec) return { ok: false, msg: 'أمر الشراء مش موجود' };
    if (rec.paid) return { ok: false, msg: 'الأمر متسجل مدفوع بالفعل' };
    var due = Math.round((poReceivedValue(rec) - poPaidAmount(rec)) * 100) / 100;
    if (idemKey) {
      var dupMove = null;
      d.ledger.forEach(function (e) { if (e.idemKey === idemKey) dupMove = e; });
      if (dupMove) return { ok: true, duplicate: true, move: dupMove, remainingDue: Math.max(0, due) };
    }
    if (!(due > 0.004)) return { ok: false, msg: 'مفيش مستحق على الأمر ده لسه — الدين بيبدأ عند الاستلام الفعلي' };
    var amt = amount == null ? due : num(amount);
    if (!(amt > 0)) return { ok: false, msg: 'اكتب مبلغ دفع أكبر من صفر' };
    if (amt > due + 0.004) return { ok: false, msg: 'المبلغ أكبر من المستحق عن المستلم (' + money(due) + ') — راجع الرقم' };
    amt = Math.round(amt * 100) / 100;
    var r = addMove({ party: 'supplier', partyId: rec.supplierId, amount: amt, date: today(),
      method: 'كاش', note: 'سداد أمر شراء ' + rec.no, allowOver: true, idemKey: idemKey || null });
    if (!r.ok) return r;
    if (r.duplicate) return { ok: true, duplicate: true, move: r.move, remainingDue: Math.max(0, due) };
    var d2 = db(), remainingDue = Math.max(0, Math.round((due - amt) * 100) / 100);
    d2.pos.forEach(function (p) {
      if (!same(p.id, id)) return;
      p.paidAmount = Math.round((poPaidAmount(p) + amt) * 100) / 100;
      var fullyReceived = poReceivedValue(p) >= num(p.total) - 0.004;
      if (fullyReceived && remainingDue <= 0.004) { p.paid = true; p.paidAt = nowIso(); }
    });
    if (!commit(d2)) return { ok: false, msg: SAVE_FAIL };
    return { ok: true, paidAmount: amt, remainingDue: remainingDue };
  }

  /* ============================ تصدير ملف ============================ */
  function csvCell(v) {
    var s = digits(String(v == null ? '' : v)).replace(/\u2066|\u2069/g, '');
    if (/^[=+\-@\t]/.test(s)) s = "'" + s;            /* منع حقن صيغ في إكسل */
    if (/[",\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  function csvText(rows) {
    return '\ufeff' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n') + '\r\n';
  }
  function download(name, text) {
    if (exportGate('التصدير')) return false; /* خط أخير: صفر Blob/تنزيل على وهمي/تالف */
    try {
      var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name; a.style.display = 'none';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 900);
      return true;
    } catch (e) { return false; }
  }
  function exportCustomers(opts) {
    var g = deny('export', 'التصدير');
    if (g) return { ok: false, msg: g };
    var eg = exportGate('تصدير العملاء');
    if (eg) return eg;
    var list = allCustomers(opts || {});
    var rows = [['الكود', 'العميل', 'التليفون', 'العنوان', 'التصنيف', 'أول تعامل', 'عدد الطلبات', 'إجمالي الشراء', 'آخر طلب', 'عليه (مستحق)', 'له (زيادة مدفوعة)', 'له رصيد مرتجع (منفصل)', 'ملاحظات']];
    list.forEach(function (c) {
      var bp = balanceParts(c.balance, c.returnCredit);
      rows.push([c.id, c.name, c.phone, c.address, c.tag, c.since, c.orders, Math.round(c.revenue), c.lastOrder,
        Math.round(bp.due * 100) / 100, Math.round(bp.credit * 100) / 100, Math.round(bp.returnCredit * 100) / 100, c.notes]);
    });
    if (rows.length < 2) return { ok: false, msg: 'مفيش عملاء يتصدروا' };
    if (!download('عملاء-' + today() + '.csv', csvText(rows))) return { ok: false, msg: 'التنزيل اتمنع من المتصفح' };
    return { ok: true, count: list.length };
  }
  function exportSuppliers(opts) {
    var g = deny('export', 'التصدير');
    if (g) return { ok: false, msg: g };
    var eg = exportGate('تصدير الموردين');
    if (eg) return eg;
    var list = allSuppliers(opts || {});
    var rows = [['الكود', 'المورد', 'التليفون', 'الأصناف اللي بيوردها', 'مدة التوريد (يوم)', 'شروط الدفع', 'ليه مستحق (علينا)', 'لنا عنده (مقدم)', 'آخر أمر شراء', 'ملاحظات']];
    list.forEach(function (s) {
      rows.push([s.id, s.name, s.phone, s.itemsText, s.leadDays, s.terms,
        Math.round(Math.max(0, s.balance) * 100) / 100, Math.round(Math.max(0, -s.balance) * 100) / 100, s.lastPO, s.notes]);
    });
    if (rows.length < 2) return { ok: false, msg: 'مفيش موردين يتصدروا' };
    if (!download('موردين-' + today() + '.csv', csvText(rows))) return { ok: false, msg: 'التنزيل اتمنع من المتصفح' };
    return { ok: true, count: list.length };
  }
  function exportStatement(party, id, opts) {
    var g = deny('export', 'التصدير');
    if (g) return { ok: false, msg: g };
    var eg = exportGate('تصدير الكشف');
    if (eg) return eg;
    var st = statement(party, id, opts || {});
    if (!st.ok) return st;
    var rows = [['كشف حساب — ' + st.name],
      ['التاريخ', 'البيان', party === 'customer' ? 'عليه' : 'علينا', 'دفع',
       party === 'customer' ? 'الرصيد عليه' : 'الرصيد علينا',
       party === 'customer' ? 'الرصيد له (زيادة)' : 'الرصيد لنا (مقدم)',
       party === 'customer' ? 'له رصيد مرتجع (منفصل)' : '']];
    function balCols(v) { return [Math.round(Math.max(0, num(v)) * 100) / 100, Math.round(Math.max(0, -num(v)) * 100) / 100]; }
    if (st.carried) rows.push(['', 'رصيد مرحّل', '', ''].concat(balCols(st.carried)).concat(['']));
    st.lines.forEach(function (l) {
      rows.push([l.date, l.kind + (l.ref ? ' ' + l.ref : '') + (l.desc ? ' — ' + l.desc : ''),
        Math.round(l.plus * 100) / 100, Math.round(l.minus * 100) / 100].concat(balCols(l.balance)).concat(['']));
    });
    rows.push(['', 'الإجمالي', Math.round(st.totalPlus * 100) / 100, Math.round(st.totalMinus * 100) / 100]
      .concat(balCols(st.balance)).concat([party === 'customer' ? Math.round(num(st.returnCredit) * 100) / 100 : '']));
    var name = 'كشف-' + st.name.replace(/[\\/:*?"<>|]/g, '') + '-' + today() + '.csv';
    if (!download(name, csvText(rows))) return { ok: false, msg: 'التنزيل اتمنع من المتصفح' };
    return { ok: true };
  }

  /* ============================ تذكير واتساب ============================ */
  function waNumber(phone) {
    var x = digits(phone).replace(/\D/g, '');
    if (x.indexOf('00') === 0) x = x.slice(2);
    if (x.indexOf('20') === 0 && x.length >= 12) return x;
    if (x.charAt(0) === '0') return '20' + x.slice(1);
    if (x.length === 10 && x.charAt(0) === '1') return '20' + x;
    return x;
  }
  function waValid(phone) { return /^20(10|11|12|15)\d{8}$/.test(waNumber(phone)); }
  function reminderText(o) {
    var lines = [];
    lines.push('أهلاً ' + o.name + '،');
    lines.push('فاضل عليك ' + fmt(o.amount) + ' جنيه.');
    if (o.detail) lines.push(o.detail);
    lines.push('شكرًا لتعاملك معانا.');
    return lines.join('\n');
  }
  function reminder(id) {
    var eg = exportGate('تذكير الواتساب');
    if (eg) return eg; /* من غير text/url/amount — مفيش حاجة تتنسخ ولا تتفتح */
    var c = customerById(id);
    if (!c) return { ok: false, msg: 'العميل مش موجود' };
    if (!(c.balance > 0.004)) return { ok: false, msg: 'مفيش مستحق على العميل — مفيش حاجة تتبعت' };
    var detail = '';
    if (c.lastOrder) {
      var last = c.unpaid.length ? c.unpaid[c.unpaid.length - 1] : null;
      detail = 'آخر طلب: ' + (last && last.item ? last.item + ' — ' : '') + arD(last ? last.date : c.lastOrder);
    }
    var text = reminderText({ name: c.name, amount: c.balance, detail: detail });
    if (!waValid(c.phone)) {
      return { ok: false, needPhone: true, text: text, msg: c.phone ? 'الرقم ده مش رقم موبايل مصري صحيح للواتساب' : 'مفيش رقم تليفون في ملف العميل' };
    }
    return { ok: true, url: 'https://wa.me/' + waNumber(c.phone) + '?text=' + encodeURIComponent(text), text: text, amount: c.balance };
  }
  function openUrl(url) {
    if (exportGate('تذكير الواتساب')) return false;
    try {
      var a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { a.remove(); } catch (e) {} }, 400);
      return true;
    } catch (e) { return false; }
  }
  function copyText(text) {
    if (exportGate('نسخ نص التذكير')) return false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    try {
      var t = document.createElement('textarea');
      t.value = text; t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      var ok = document.execCommand('copy');
      t.remove();
      return !!ok;
    } catch (e2) { return false; }
  }

  /* ============================ الواجهة: أساسيات ============================ */
  var UI = { tab: 'customers', q: '', tag: '', due: '', terms: '' };
  var STYLE_ID = 'qcrmStyle';

  function injectStyle() {
    try {
      if (document.getElementById(STYLE_ID)) return;
      var css = '' +
        '.qcrm-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:flex-end;margin:0 0 12px}' +
        '.qcrm-bar .grow{flex:1 1 240px;min-width:170px}' +
        '.qcrm-bar label{display:block}' +
        '.qcrm-bar .fl{font-size:11px;color:var(--text-2,#9aa7bd);margin-bottom:4px}' +
        '.qcrm-name{font-weight:700}' +
        '.qcrm-sub{font-size:11px;color:var(--text-3,#7c8aa3);margin-top:2px}' +
        '.qcrm-num{font-variant-numeric:tabular-nums;white-space:nowrap}' +
        '.qcrm-due{color:var(--red,#f4717f)}' +
        '.qcrm-clear{color:var(--green,#48d597)}' +
        '.qcrm-empty{padding:26px 16px;text-align:center;color:var(--text-2,#9aa7bd);font-size:13px;line-height:2}' +
        '.qcrm-grid2{display:grid;grid-template-columns:1fr 1fr;gap:8px}' +
        '.qcrm-grid3{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px}' +
        '.qcrm-sec{margin-top:14px;padding-top:12px;border-top:1px solid var(--border,rgba(255,255,255,.12))}' +
        '.qcrm-h{font-size:12.5px;font-weight:800;margin:0 0 8px}' +
        '.qcrm-hint{font-size:11px;color:var(--text-3,#7c8aa3);margin-top:4px;line-height:1.8}' +
        '.qcrm-msg{font-size:12px;margin-top:6px;min-height:16px}' +
        '.qcrm-msg.bad{color:var(--red,#f4717f)}' +
        '.qcrm-msg.ok{color:var(--green,#48d597)}' +
        '.qcrm-tbl td,.qcrm-tbl th{font-size:12.5px}' +
        '.qcrm-tbl td.act{white-space:nowrap}' +
        '.qcrm-prices{width:100%;border-collapse:collapse}' +
        '.qcrm-prices th,.qcrm-prices td{padding:5px 6px;font-size:12px;border-bottom:1px solid var(--border,rgba(255,255,255,.1));text-align:right}' +
        '.qcrm-mini{display:flex;gap:6px;flex-wrap:wrap;align-items:flex-end}' +
        '.qcrm-lines{margin-top:2px}' +
        '.qcrm-line{display:grid;grid-template-columns:1fr auto;grid-template-areas:"kind amt" "desc bal" "date bal";column-gap:12px;row-gap:2px;padding:9px 2px;border-bottom:1px solid var(--border,rgba(255,255,255,.1))}' +
        '.qcrm-line.po{grid-template-areas:"kind amt" "desc desc" "date acts"}' +
        '.qcrm-lk{grid-area:kind;font-size:12.5px;font-weight:700}' +
        '.qcrm-la{grid-area:amt;font-size:12.5px;font-weight:700;text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}' +
        '.qcrm-ld{grid-area:desc;font-size:11.5px;color:var(--text-3,#7c8aa3);overflow-wrap:anywhere}' +
        '.qcrm-lt{grid-area:date;font-size:11px;color:var(--text-3,#7c8aa3);white-space:nowrap}' +
        '.qcrm-lb{grid-area:bal;font-size:12px;color:var(--text-2,#9aa7bd);text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}' +
        '.qcrm-lacts{grid-area:acts;display:flex;gap:6px;justify-content:flex-start;flex-wrap:wrap}' +
        '@media(max-width:700px){.qcrm-grid2,.qcrm-grid3{grid-template-columns:1fr}}' +
        '@media(max-width:760px){' +
          'table.qcrm-tbl tbody tr{display:flex;flex-direction:column;gap:1px}' +
          'table.qcrm-tbl tbody td[data-l="المستحق"],table.qcrm-tbl tbody td[data-l="الرصيد"]{order:-2}' +
          'table.qcrm-tbl tbody td:first-child{order:-3}' +
          'table.qcrm-tbl tbody td[data-l=""]{order:9;margin-top:8px}' +
        '}' +
        '@media(max-width:600px){' +
          '.qcrm-back{padding:8px!important}.qcrm-modal{width:100%!important;max-width:100%!important;max-height:96vh!important}' +
          '.qcrm-prices{display:block}.qcrm-prices thead{display:none}.qcrm-prices tbody{display:block}' +
          '.qcrm-prices tr{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:7px 0}' +
          '.qcrm-prices td{display:block;border:0;padding:0;font-size:12.5px}' +
        '}';
      var st = document.createElement('style');
      st.id = STYLE_ID; st.textContent = css;
      (document.head || document.body).appendChild(st);
    } catch (e) {}
  }

  function head(title, desc, actions) {
    return '<div class="page-head"><div><h1>' + esc(title) + '</h1><div class="desc">' + esc(desc) + '</div>' +
      (actions ? '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:9px">' + actions + '</div>' : '') +
      '</div></div>';
  }
  function kpi(label, value, note) {
    return '<div class="kpi"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(note || '') + '</div></div>';
  }
  function tagHtml(tag) {
    var cls = tag === 'دائم' ? 'ok' : tag === 'مشكلة' ? 'bad' : '';
    return '<span class="tag ' + cls + '">' + esc(tag) + '</span>';
  }
  function phoneCell(p) {
    if (!p) return '<span class="qcrm-sub">مفيش رقم</span>';
    if (!can('sensitive')) return '<span class="qcrm-num">•••</span>';
    return '<span class="qcrm-num" dir="ltr">' + esc(p) + '</span>';
  }
  function emptyBox(text) { return '<div class="qcrm-empty">' + text + '</div>'; }

  /* ============================ الواجهة: الشاشة ============================ */
  /* ============================ ملف العميل ============================ */
  function q(root, sel) { return root ? root.querySelector(sel) : null; }
  function setMsg(root, text, ok) {
    var m = q(root, '.qcrm-msg');
    if (!m) return;
    m.textContent = text || '';
    m.className = 'qcrm-msg' + (text ? (ok ? ' ok' : ' bad') : '');
  }
  function priceRows(c) {
    var rows = (c.prices || []).map(function (p, i) {
      return '<tr><td>' + esc(p.item) + '</td><td class="qcrm-num">' + money(p.price) + '</td>' +
        '<td><button class="btn sm ghost" data-crm-delprice="' + i + '">شيل</button></td></tr>';
    }).join('');
    return '<table class="qcrm-prices"><thead><tr><th>الصنف</th><th>سعره ليه</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="3" class="qcrm-sub">مفيش أسعار خاصة — بياخد سعر المتجر.</td></tr>') + '</tbody></table>' +
      '<div class="qcrm-mini" style="margin-top:6px">' +
      '<label style="flex:2 1 160px"><div class="fl">الصنف</div><input class="input" id="cNewItem" list="crmItems" placeholder="اسم الصنف"></label>' +
      '<label style="flex:1 1 90px"><div class="fl">سعره</div><input class="input num" id="cNewPrice" inputmode="decimal" placeholder="0"></label>' +
      '<button class="btn sm" id="cAddPrice">أضف</button></div>';
  }
  function itemsDatalist() {
    var names = [];
    try {
      docList(doc(), 'items').forEach(function (it) { if (it && it.name) names.push(it.name); });
    } catch (e) {}
    return '<datalist id="crmItems">' + names.slice(0, 400).map(function (n) { return '<option value="' + esc(n) + '">'; }).join('') + '</datalist>';
  }
  function statementTable(st, party) {
    var rows = st.lines.map(function (l) {
      var amt = l.plus ? '+ ' + money(l.plus) : (l.minus ? '\u2212 ' + money(l.minus) : '');
      return '<div class="qcrm-line">' +
        '<div class="qcrm-lk">' + esc(l.kind) + (l.ref ? ' <span class="qcrm-sub">' + esc(l.ref) + '</span>' : '') + '</div>' +
        '<div class="qcrm-la' + (l.minus ? ' qcrm-clear' : '') + '">' + (amt || '<span class="qcrm-sub">\u2014</span>') + '</div>' +
        '<div class="qcrm-ld">' + esc(l.desc || '') + '</div>' +
        '<div class="qcrm-lt">' + esc(arD(l.date)) + '</div>' +
        '<div class="qcrm-lb"><span class="qcrm-sub">الرصيد</span> ' +
        esc(party === 'customer' ? balanceParts(l.balance, 0).shortLabel
          : (num(l.balance) > 0.004 ? 'علينا ' + money(l.balance)
            : num(l.balance) < -0.004 ? 'لنا ' + money(-num(l.balance)) : 'مسدد')) + '</div>' +
        '</div>';
    }).join('');
    if (st.carried) {
      rows = '<div class="qcrm-line"><div class="qcrm-lk">رصيد مرحّل قبل الفترة</div>' +
        '<div class="qcrm-la"></div><div class="qcrm-ld"></div><div class="qcrm-lt"></div>' +
        '<div class="qcrm-lb"><span class="qcrm-sub">الرصيد</span> ' +
        esc(party === 'customer' ? balanceParts(st.carried, 0).shortLabel : money(st.carried)) + '</div></div>' + rows;
    }
    var bp = party === 'customer' ? balanceParts(st.balance, st.returnCredit) : null;
    return '<div class="qcrm-lines">' + (rows || '<div class="qcrm-empty" style="padding:14px 4px">مفيش حركة على الحساب.</div>') + '</div>' +
      '<div class="qcrm-hint">' + (party === 'customer' ? 'إجمالي اللي عليه ' : 'إجمالي اللي علينا ') + money(st.totalPlus) +
      ' \u00b7 اتدفع ' + money(st.totalMinus) + ' \u00b7 <b>' +
      esc(bp ? bp.label : supplierBalanceLabel(st.balance)) + '</b>' +
      (bp && bp.returnLabel ? ' \u00b7 <b>' + esc(bp.returnLabel) + '</b>' : '') +
      (bp && bp.netLabel ? ' \u00b7 ' + esc(bp.netLabel) : '') + '</div>';
  }
  function moveForm(party, returnCredit) {
    var methods = party === 'supplier' ? METHODS
      : METHODS.concat(num(returnCredit) > 0.004 ? ['رصيد عميل'] : []);
    return '<div class="qcrm-mini">' +
      '<label style="flex:1 1 110px"><div class="fl">المبلغ</div><input class="input num" id="mvAmt" inputmode="decimal" placeholder="0"></label>' +
      '<label style="flex:1 1 130px"><div class="fl">' + (party === 'supplier' ? 'دفعة للمورد' : 'دفعة من العميل') + '</div>' +
      '<select class="input" id="mvMethod">' + methods.map(function (m) {
        return '<option value="' + esc(m) + '">' + esc(m === 'رصيد عميل'
          ? 'رصيد عميل (متاح ' + money(returnCredit) + ' من مرتجع)' : m) + '</option>';
      }).join('') + '</select></label>' +
      '<label style="flex:1 1 130px"><div class="fl">التاريخ</div>' + window.QUI.dateField('mvDate', { value: arD(today()) }) + '</label>' +
      '<label style="flex:2 1 150px"><div class="fl">ملاحظة</div><input class="input" id="mvNote" placeholder="اختياري"></label>' +
      '<label style="flex:1 1 170px;display:flex;gap:6px;align-items:center;min-height:44px">' +
      '<input type="checkbox" id="mvOutside"> <span>الكاش خارج الدرج</span></label>' +
      '<label style="flex:2 1 170px"><div class="fl">سبب خارج الدرج (إلزامي لو علّمت)</div>' +
      '<input class="input" id="mvOutsideWhy" placeholder="مثال: اتدفع من جيب المالك بره المحل"></label>' +
      '<button class="btn sm primary" id="mvPay">سجّل دفعة</button>' +
      '<button class="btn sm ghost" id="mvCharge">تسوية</button>' +
      '<div style="flex-basis:100%;font-size:11.5px;color:var(--text-2)">' +
      (party === 'supplier'
        ? 'الدفعة بتخرج من حساب وسيلتها مرة واحدة: كاش من الدرج، فودافون كاش من المحفظة، تحويل من البنك. ' +
          'الشيك ما بيخرجش من حساب قبل ما يتصرف، والزيادة عن المستحق دفعة مقدمة عند المورد. ' +
          'سجّل الدفعة من هنا بس، ما تكررهاش مصروف يدوي في الخزنة.'
        : 'الكاش بيدخل الدرج، فودافون كاش للمحفظة، التحويل للبنك — كلٌّ في حسابه مرة واحدة. ' +
          'الشيك ما يدخلش حساب قبل ما يتصرف، ورصيد العميل تسوية مرتجع بلا كاش جديد. ' +
          'سجّل التحصيل من هنا بس، ما تكرروش حركة يدوية في الخزنة.') + '</div>' +
      '</div>';
  }

  /* رصيد العميل من المرتجعات: دفتر QRetail.creditLedger هو المصدر،
     وبيتصرف من تحصيل فاتورة الكاشير (طريقة «رصيد عميل») أو دفعة
     رصيد في بيع جديد — تسوية مش تحصيل جديد ولا حركة خزنة. */
  function creditSection(name) {
    /* بالتطبيع زي الكشف: صيغة اسم الفاتورة المختلفة ما تخفيش الرصيد */
    var rowsAll = returnCreditRows(name);
    var bal = rowsAll.length ? rowsAll[rowsAll.length - 1].balanceAfter : 0;
    var rows = rowsAll.slice(-5).reverse();
    if (!(bal > 0.004) && !rows.length) return '';
    return '<div class="qcrm-sec"><div class="qcrm-h">رصيد العميل من المرتجعات</div>' +
      '<div class="qcrm-mini">المتاح دلوقتي <b>' + money(bal) + '</b> — مصدره دفتر مرتجعات الكاشير تحت، ' +
      'وبيتصرف جزئيًا أو كليًا من «حركة على الحساب» هنا (طريقة الدفع «رصيد عميل») أو من تحصيل فاتورة كاشير، ' +
      'وبيخصم من الدفتر مرة واحدة من غير ما يدخل الخزنة أو المحصّل تاني. ' +
      'مش بينقص «عليه» تلقائيًا — الصرف اختيار صريح بالمبلغ اللي تكتبه.</div>' +
      (rows.length ? '<div class="qcrm-mini" style="margin-top:6px">' + rows.map(function (x) {
        return esc(x.kind || '') + (x.ref ? ' · ' + esc(x.ref) : '') + ' · ' +
          (num(x.delta) >= 0 ? '+' : '−') + money(Math.abs(num(x.delta))) +
          ' · الرصيد بعدها ' + money(x.balanceAfter);
      }).join('<br>') + '</div>' : '') + '</div>';
  }
  function openCustomer(id) {
    injectStyle();
    var isNew = !id;
    var c = isNew ? { id: '', name: '', phone: '', address: '', notes: '', tag: 'عادي', since: today(), opening: 0, prices: [], balance: 0, orders: 0, revenue: 0, lastOrder: '' } : customerById(id);
    if (!c) { toast('العميل مش موجود'); return; }
    var st = isNew ? { ok: true, lines: [], carried: 0, totalPlus: 0, totalMinus: 0, balance: 0 } : statement('customer', c.id, {});
    var draft = (c.prices || []).slice();
    var body = '<div class="qcrm-grid2">' +
      '<label><div class="fl">اسم العميل *</div><input class="input" id="cName" value="' + esc(c.name) + '" placeholder="مثال: سوبرماركت الأمانة"></label>' +
      '<label><div class="fl">التليفون (واتساب)</div><input class="input" id="cPhone" dir="ltr" inputmode="tel" value="' + esc(c.phone) + '" placeholder="01012345678"></label>' +
      '<label><div class="fl">العنوان</div><input class="input" id="cAddr" value="' + esc(c.address) + '" placeholder="الشارع والمنطقة"></label>' +
      '<label><div class="fl">التصنيف</div><select class="input" id="cTag">' +
        TAGS.map(function (t) { return '<option' + (c.tag === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">أول تعامل</div>' + window.QUI.dateField('cSince', { value: arD(c.since) }) + '</label>' +
      '<label><div class="fl">رصيد افتتاحي قبل السجل (موجب = عليه، سالب = له)</div><input class="input num" id="cOpen" inputmode="decimal" value="' + num(c.opening) + '"></label>' +
      '</div>' +
      '<label style="display:block;margin-top:8px"><div class="fl">ملاحظات</div><textarea class="input" id="cNotes" rows="2" style="height:auto;min-height:64px;padding:8px">' + esc(c.notes) + '</textarea></label>' +
      itemsDatalist() +
      '<div class="qcrm-sec"><div class="qcrm-h">أسعار خاصة للعميل</div>' + priceRows({ prices: draft }) + '</div>' +
      (isNew ? '' : creditSection(c.name) +
        '<div class="qcrm-sec"><div class="qcrm-h">كشف الحساب</div>' + statementTable(st, 'customer') +
        '<div class="qcrm-mini" style="margin-top:8px"><button class="btn sm ghost" id="cCsv"' + gateAttr('تصدير الكشف') + '>تصدير الكشف CSV</button>' +
        (c.balance > 0.004 ? '<button class="btn sm" id="cWa"' + gateAttr('تذكير الواتساب') + '>تذكير واتساب</button>' : '') +
        (c.orders === 0 ? '<button class="btn sm ghost" id="cDel">حذف الملف</button>' : '') + '</div></div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">حركة على الحساب</div>' + moveForm('customer', c.returnCredit) + '</div>') +
      '<div class="qcrm-msg"></div>';

    var api = markModal(window.QUI.modal({
      title: isNew ? 'عميل جديد' : 'ملف العميل — ' + c.name,
      sub: isNew ? 'الاسم والتليفون بس يكفّوا للبداية' : (balanceLabel(c.balance, c.returnCredit) +
        ' · ' + fmt(c.orders) + ' طلب · إجمالي شراء ' + money(c.revenue)),
      okText: isNew ? 'أضف العميل' : 'حفظ',
      body: body,
      onOk: function (root) {
        var prices = draft;
        var since = window.QUI.dateValue('cSince');
        if (!since) { setMsg(root, 'تاريخ أول تعامل مش مفهوم — اكتبه زي 17 ديسمبر 2026'); return false; }
        var r = saveCustomer({
          id: c.id, name: (q(root, '#cName') || {}).value, phone: (q(root, '#cPhone') || {}).value,
          address: (q(root, '#cAddr') || {}).value, notes: (q(root, '#cNotes') || {}).value,
          tag: (q(root, '#cTag') || {}).value, since: since, opening: (q(root, '#cOpen') || {}).value,
          prices: prices
        });
        if (!r.ok) { setMsg(root, r.msg); return false; }
        toast(r.warn || (isNew ? 'العميل اتضاف' : 'الملف اتحفظ'));
        render();
        return true;
      },
      onMount: function (root) {
        payAttempt = { scope: '', sig: '', key: '' };
        window.QUI.bindDate('cSince');
        window.QUI.bindDate('mvDate');
        var redrawPrices = function () {
          var host = q(root, '.qcrm-sec');
          if (!host) return;
          var c2 = { prices: draft };
          host.innerHTML = '<div class="qcrm-h">أسعار خاصة للعميل</div>' + priceRows(c2);
          wirePrices();
        };
        function wirePrices() {
          [].forEach.call(root.querySelectorAll('[data-crm-delprice]'), function (b) {
            b.onclick = function () {
              draft.splice(num(b.getAttribute('data-crm-delprice')), 1);
              redrawPrices();
            };
          });
          var add = q(root, '#cAddPrice');
          if (add) add.onclick = function () {
            var item = (q(root, '#cNewItem') || {}).value || '';
            var price = num((q(root, '#cNewPrice') || {}).value);
            if (!String(item).trim()) { setMsg(root, 'اكتب اسم الصنف الأول'); return; }
            if (!(price > 0)) { setMsg(root, 'سعر الصنف لازم يكون أكبر من صفر'); return; }
            draft.push({ item: String(item).trim(), price: price });
            setMsg(root, '');
            redrawPrices();
          };
        }
        wirePrices();
        var pay = q(root, '#mvPay'), chg = q(root, '#mvCharge');
        if (pay) pay.onclick = function () {
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'تاريخ الدفعة مش مفهوم'); return; }
          var amtV = (q(root, '#mvAmt') || {}).value, methV = (q(root, '#mvMethod') || {}).value,
            noteV = (q(root, '#mvNote') || {}).value,
            outV = !!((q(root, '#mvOutside') || {}).checked),
            outWhyV = (q(root, '#mvOutsideWhy') || {}).value;
          var r = addPayment({ party: 'customer', partyId: c.id, amount: amtV,
            method: methV, date: date, note: noteV,
            cashOutside: outV, outsideReason: outWhyV,
            idemKey: payAttemptKey('customer:' + c.id,
              [amtV, methV, date, noteV, outV ? 'outside:' + outWhyV : ''].join('|')) });
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast(r.duplicate ? 'دي نفس محاولة الدفعة — ما اتسجلش مبلغ تاني'
            : r.treasury === 'outside' ? 'اتسجلت الدفعة كاش خارج الدرج بسببها — الدرج ما اتحركش'
            : r.treasury === 'credit' ? 'اتصرف من رصيد المرتجع — تسوية بلا كاش جديد والخزنة ما اتحركتش'
            : r.treasury === 'cheque-pending' ? 'اتسجل الشيك — مش في الدرج ولا البنك لحد ما يتصرف'
            : 'الدفعة اتسجلت ودخلت حساب وسيلتها في الخزنة مرة واحدة');
          api.close(); openCustomer(c.id);
        };
        if (chg) chg.onclick = function () {
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'التاريخ مش مفهوم'); return; }
          var r = addCharge({ party: 'customer', partyId: c.id, amount: (q(root, '#mvAmt') || {}).value,
            date: date, note: (q(root, '#mvNote') || {}).value || 'تسوية على الحساب' });
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('التسوية اتسجلت');
          api.close(); openCustomer(c.id);
        };
        var wa = q(root, '#cWa');
        if (wa) wa.onclick = function () {
          var r = reminder(c.id);
          if (!r.ok) { setMsg(root, r.msg + (r.text ? ' — تقدر تنسخ النص' : '')); if (r.text) copyText(r.text); return; }
          openUrl(r.url);
        };
        var csv = q(root, '#cCsv');
        if (csv) csv.onclick = function () {
          var r = exportStatement('customer', c.id, {});
          if (!r.ok) setMsg(root, r.msg);
        };
        var del = q(root, '#cDel');
        if (del) del.onclick = function () {
          if (del.getAttribute('data-armed') !== '1') {
            del.setAttribute('data-armed', '1');
            del.textContent = 'متأكد؟ اضغط تاني';
            return;
          }
          var r = deleteCustomer(c.id);
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('الملف اتحذف');
          api.close(); render();
        };
      }
    }));
    return api;
  }

  /* ============================ ملف المورد ============================ */
  function poComposer() {
    var rows = '';
    for (var i = 1; i <= 3; i++) {
      rows += '<div class="qcrm-mini" style="margin-bottom:6px">' +
        '<label style="flex:2 1 150px"><div class="fl">' + (i === 1 ? 'الصنف' : '') + '</div><input class="input" id="poItem' + i + '" placeholder="اسم الصنف"></label>' +
        '<label style="flex:1 1 80px"><div class="fl">' + (i === 1 ? 'كمية' : '') + '</div><input class="input num" id="poQty' + i + '" inputmode="decimal" placeholder="0"></label>' +
        '<label style="flex:1 1 90px"><div class="fl">' + (i === 1 ? 'سعر الشراء' : '') + '</div><input class="input num" id="poPrice' + i + '" inputmode="decimal" placeholder="0"></label>' +
        '</div>';
    }
    return rows + '<button class="btn sm primary" id="poAdd">سجّل أمر شراء</button>';
  }
  function poTable(list) {
    var rows = list.map(function (p) {
      var badge = p.paid ? '<span class="tag ok">مدفوع</span>'
        : p.status === 'ملغي' ? '<span class="tag bad">ملغي</span>'
        : p.status === 'مستلم' ? '<span class="tag warn">مستلم</span>' : '<span class="tag">مفتوح</span>';
      var items = (p.lines || []).map(function (l) {
        var got = Math.min(num(l.qty), Math.max(0, num(l.receivedQty)));
        return l.item + ' \u00d7 ' + num(l.qty) + (got > 0 ? ' (استلم ' + got + ')' : '');
      }).join(' \u00b7 ');
      var acts = '';
      if (!p.paid && p.status !== 'ملغي') acts += '<button class="btn sm ghost" data-po-paid="' + esc(p.id) + '">سداد</button> ';
      if (p.status === 'مفتوح' || p.status === 'مستلم جزئيًا') acts += '<button class="btn sm ghost" data-po-receive="' + esc(p.id) + '">استلام جزئي</button> ' +
        '<button class="btn sm ghost" data-po-got="' + esc(p.id) + '">استلمت الباقي كله</button> ';
      if (!p.paid && p.status !== 'ملغي') acts += '<button class="btn sm ghost" data-po-cancel="' + esc(p.id) + '">إلغاء</button>';
      return '<div class="qcrm-line po">' +
        '<div class="qcrm-lk">' + esc(p.no) + ' ' + badge + '</div>' +
        '<div class="qcrm-la">' + money(p.total) + '</div>' +
        '<div class="qcrm-ld">' + esc(items || '\u2014') + '</div>' +
        '<div class="qcrm-lt">' + esc(arD(p.date)) + '</div>' +
        '<div class="qcrm-lacts">' + acts + '</div>' +
        '</div>';
    }).join('');
    return '<div class="qcrm-lines">' + (rows || '<div class="qcrm-empty" style="padding:14px 4px">مفيش أوامر شراء مسجلة.</div>') + '</div>';
  }

  function openSupplier(id) {
    injectStyle();
    var isNew = !id;
    var s = isNew
      ? { id: '', name: '', phone: '', itemsText: '', leadDays: 0, terms: 'كاش', opening: 0, notes: '', balance: 0, posCount: 0 }
      : supplierById(id);
    if (!s) { toast('المورد مش موجود'); return; }
    var st = isNew ? { ok: true, lines: [], carried: 0, totalPlus: 0, totalMinus: 0, balance: 0 } : statement('supplier', s.id, {});
    var pos = isNew ? [] : db().pos.filter(function (p) { return same(p.supplierId, s.id); })
      .sort(function (a, b) { return String(b.date).localeCompare(String(a.date)); });
    var body = '<div class="qcrm-grid2">' +
      '<label><div class="fl">اسم المورد *</div><input class="input" id="sName" value="' + esc(s.name) + '" placeholder="مثال: شركة النيل للتوزيع"></label>' +
      '<label><div class="fl">التليفون</div><input class="input" id="sPhone" dir="ltr" inputmode="tel" value="' + esc(s.phone) + '" placeholder="01012345678"></label>' +
      '<label><div class="fl">الأصناف اللي بيوردها</div><input class="input" id="sItems" value="' + esc(s.itemsText) + '" placeholder="أرز، سكر، زيت"></label>' +
      '<label><div class="fl">مدة التوريد (يوم)</div><input class="input num" id="sLead" inputmode="decimal" value="' + num(s.leadDays) + '"></label>' +
      '<label><div class="fl">شروط الدفع</div><select class="input" id="sTerms">' +
        TERMS.map(function (t) { return '<option' + (s.terms === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">رصيد افتتاحي قبل السجل (موجب = ليه/علينا، سالب = دفعة مقدمة لنا)</div><input class="input num" id="sOpen" inputmode="decimal" value="' + num(s.opening) + '"></label>' +
      '</div>' +
      '<label style="display:block;margin-top:8px"><div class="fl">ملاحظات</div><textarea class="input" id="sNotes" rows="2" style="height:auto;min-height:64px;padding:8px">' + esc(s.notes) + '</textarea></label>' +
      (isNew ? '' :
        '<div class="qcrm-sec"><div class="qcrm-h">كشف الحساب</div>' + statementTable(st, 'supplier') +
        '<div class="qcrm-mini" style="margin-top:8px"><button class="btn sm ghost" id="sCsv"' + gateAttr('تصدير الكشف') + '>تصدير الكشف CSV</button>' +
        '<button class="btn sm ghost" id="sDel" style="min-height:44px;min-width:44px">حذف الملف</button>' +
        (s.itemsCount ? '<span class="qcrm-sub"> مربوط بـ' + fmt(s.itemsCount) + ' صنف: ' + esc((s.linkedItems || []).slice(0, 4).join('، ')) + ' — الحذف مقفول لحد فك الربط</span>' : '') +
        '</div></div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">حركة على الحساب</div>' + moveForm('supplier') + '</div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">أوامر الشراء</div>' + poTable(pos) + '</div>' +
        '<div class="qcrm-sec"><div class="qcrm-h">أمر شراء جديد</div>' + poComposer() + '</div>') +
      '<div class="qcrm-msg"></div>';

    var api = markModal(window.QUI.modal({
      title: isNew ? 'مورد جديد' : 'ملف المورد — ' + s.name,
      sub: isNew ? 'الاسم يكفي للبداية — الباقي يتكمّل وقت الحاجة' : (supplierBalanceLabel(s.balance) +
        (num(s.openCommitment) > 0.004 ? ' · التزام استلام قادم ' + money(s.openCommitment) + ' (مش دين لحد ما يوصل)' : '') +
        ' · ' + fmt(s.posCount) + ' أمر شراء · التوريد ' + (s.leadDays ? s.leadDays + ' يوم' : 'مش محدد')),
      okText: isNew ? 'أضف المورد' : 'حفظ',
      body: body,
      onOk: function (root) {
        var r = saveSupplier({
          id: s.id, name: (q(root, '#sName') || {}).value, phone: (q(root, '#sPhone') || {}).value,
          itemsText: (q(root, '#sItems') || {}).value, leadDays: (q(root, '#sLead') || {}).value,
          terms: (q(root, '#sTerms') || {}).value, opening: (q(root, '#sOpen') || {}).value,
          notes: (q(root, '#sNotes') || {}).value
        });
        if (!r.ok) { setMsg(root, r.msg); return false; }
        toast(r.warn || (isNew ? 'المورد اتضاف' : 'الملف اتحفظ'));
        render();
        return true;
      },
      onMount: function (root) {
        payAttempt = { scope: '', sig: '', key: '' };
        window.QUI.bindDate('mvDate');
        var pay = q(root, '#mvPay'), chg = q(root, '#mvCharge');
        if (pay) pay.onclick = function () {
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'تاريخ الدفعة مش مفهوم'); return; }
          var amtV2 = (q(root, '#mvAmt') || {}).value, methV2 = (q(root, '#mvMethod') || {}).value,
            noteV2 = (q(root, '#mvNote') || {}).value,
            outV2 = !!((q(root, '#mvOutside') || {}).checked),
            outWhyV2 = (q(root, '#mvOutsideWhy') || {}).value;
          var sig2 = [amtV2, methV2, date, noteV2, outV2 ? 'outside:' + outWhyV2 : ''].join('|');
          var armed = pay.getAttribute('data-confirm-advance') === sig2;
          var r = addPayment({ party: 'supplier', partyId: s.id, amount: amtV2,
            method: methV2, date: date, note: noteV2, allowOver: armed,
            cashOutside: outV2, outsideReason: outWhyV2,
            idemKey: payAttemptKey('supplier:' + s.id, sig2) });
          if (!r.ok && r.needConfirm && !armed) {
            /* تأكيد داخل التطبيق بدل confirm الأصلي: الرسالة بتقول دي
               مقدمة/قسط جديد مش تكرار، والضغطة التانية على نفس البيانات
               هي التأكيد. تغيير أي خانة بيلغي التسليح تلقائيًا بالتوقيع. */
            pay.setAttribute('data-confirm-advance', sig2);
            pay.textContent = 'أكّد: سجّلها دفعة جديدة';
            setMsg(root, r.msg + ' — لو دي دفعة جديدة فعلًا (قسط تاني أو مقدمة) اضغط «أكّد» مرة كمان، ولو تكرار بالغلط سيبها.');
            return;
          }
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast(r.duplicate ? 'دي نفس محاولة الدفعة — ما اتسجلش مبلغ تاني'
            : r.treasury === 'outside' ? 'اتسجلت الدفعة كاش خارج الدرج بسببها — الدرج ما اتحركش'
            : r.treasury === 'cheque-pending' ? 'اتسجل الشيك للمورد — مش خارج من درج ولا بنك لحد ما يتصرف'
            : 'الدفعة اتسجلت وخرجت من حساب وسيلتها في الخزنة مرة واحدة');
          api.close(); openSupplier(s.id);
        };
        if (chg) chg.onclick = function () {
          var date = window.QUI.dateValue('mvDate');
          if (!date) { setMsg(root, 'التاريخ مش مفهوم'); return; }
          var r = addCharge({ party: 'supplier', partyId: s.id, amount: (q(root, '#mvAmt') || {}).value,
            date: date, note: (q(root, '#mvNote') || {}).value || 'تسوية على الحساب' });
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('التسوية اتسجلت');
          api.close(); openSupplier(s.id);
        };
        var addPo = q(root, '#poAdd');
        if (addPo) addPo.onclick = function () {
          var lines = [];
          for (var i = 1; i <= 3; i++) {
            var it = (q(root, '#poItem' + i) || {}).value || '';
            var qy = (q(root, '#poQty' + i) || {}).value;
            var pr = (q(root, '#poPrice' + i) || {}).value;
            if (String(it).trim()) lines.push({ item: it, qty: qy, price: pr });
          }
          var r = addPO({ supplierId: s.id, lines: lines });
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('أمر الشراء ' + r.po.no + ' اتسجل');
          api.close(); openSupplier(s.id);
        };
        [].forEach.call(root.querySelectorAll('[data-po-paid]'), function (b) {
          b.onclick = function () {
            if (!b.getAttribute('data-attempt')) b.setAttribute('data-attempt', 'po-pay-' + b.getAttribute('data-po-paid') + '-' + Date.now().toString(36));
            var r = payPO(b.getAttribute('data-po-paid'), null, b.getAttribute('data-attempt'));
            if (!r.ok) { setMsg(root, r.msg); return; }
            toast('أمر الشراء اتدفع');
            api.close(); openSupplier(s.id);
          };
        });
        [].forEach.call(root.querySelectorAll('[data-po-got]'), function (b) {
          b.onclick = function () {
            var po = null; db().pos.forEach(function (p) { if (same(p.id, b.getAttribute('data-po-got'))) po = p; });
            if (!po) return;
            var receipts = (po.lines || []).map(function (l, i) {
              return { index: i, qty: Math.max(0, num(l.qty) - num(l.receivedQty)) };
            }).filter(function (x) { return x.qty > 0; });
            var r = receivePO(po.id, receipts);
            if (!r.ok) { setMsg(root, r.msg); return; }
            toast('الاستلام اتسجل والمخزون اتحدث' + (r.unlinked.length ? ' — بند غير مربوط ما زوّدش رصيد: ' + r.unlinked.join('، ') : ''));
            api.close(); openSupplier(s.id);
          };
        });
        [].forEach.call(root.querySelectorAll('[data-po-receive]'), function (b) {
          b.onclick = function () {
            var po = null; db().pos.forEach(function (p) { if (same(p.id, b.getAttribute('data-po-receive'))) po = p; });
            if (!po) return;
            var receipts = [];
            (po.lines || []).forEach(function (l, i) {
              var left = Math.max(0, num(l.qty) - num(l.receivedQty));
              if (!(left > 0)) return;
              var v = prompt('استلمت كام من «' + l.item + '»؟ المتبقي ' + left, String(left));
              if (v == null) return;
              var qy = num(String(v).replace(/[^\d.]/g, ''));
              if (qy > 0) receipts.push({ index: i, qty: qy });
            });
            if (!receipts.length) return;
            var r = receivePO(po.id, receipts);
            if (!r.ok) { setMsg(root, r.msg); return; }
            toast('استلام جزئي اتسجل — الحالة: ' + r.status + ' (' + r.receivedQty + '/' + r.orderedQty + ')' +
              (r.unlinked.length ? ' · غير مربوط: ' + r.unlinked.join('، ') : ''));
            api.close(); openSupplier(s.id);
          };
        });
        [].forEach.call(root.querySelectorAll('[data-po-cancel]'), function (b) {
          b.onclick = function () {
            var r = setPOStatus(b.getAttribute('data-po-cancel'), 'ملغي');
            if (!r.ok) { setMsg(root, r.msg); return; }
            api.close(); openSupplier(s.id);
          };
        });
        var csv = q(root, '#sCsv');
        if (csv) csv.onclick = function () {
          var r = exportStatement('supplier', s.id, {});
          if (!r.ok) setMsg(root, r.msg);
        };
        var del = q(root, '#sDel');
        if (del) del.onclick = function () {
          if (del.getAttribute('data-armed') !== '1') {
            del.setAttribute('data-armed', '1');
            del.textContent = 'متأكد؟ اضغط تاني';
            return;
          }
          var r = deleteSupplier(s.id);
          if (!r.ok) { setMsg(root, r.msg); return; }
          toast('الملف اتحذف');
          api.close(); render();
        };
      }
    }));
    return api;
  }
  function openParty(party, id) { return party === 'supplier' ? openSupplier(id) : openCustomer(id); }
  /* النافذة نفسها بتتاخد بعلامة خاصة بينا عشان قواعد الموبايل تخصّها لوحدها */
  function markModal(api) {
    try {
      var back = api && api.el;
      if (!back || !back.classList) return api;
      back.classList.add('qcrm-back');
      var card = back.querySelector('.qm-card');
      if (card) card.classList.add('qcrm-modal');
    } catch (e) {}
    return api;
  }

  /* ============================ اللوحة والصفوف ============================ */
  function listPanel() {
    var isSup = UI.tab === 'suppliers';
    var list = isSup
      ? allSuppliers({ q: UI.q, due: UI.due, terms: UI.terms })
      : allCustomers({ q: UI.q, tag: UI.tag, due: UI.due });
    var total = isSup ? allSuppliers({}).length : allCustomers({}).length;
    var rows;
    if (isSup) {
      rows = list.map(function (s) {
        return '<tr>' +
          '<td data-l="المورد"><div class="qcrm-name">' + esc(s.name) + '</div>' +
            '<div class="qcrm-sub">' + esc(s.id) + (s.itemsText ? ' · ' + esc(s.itemsText) : '') + '</div></td>' +
          '<td data-l="التليفون">' + phoneCell(s.phone) + '</td>' +
          '<td data-l="أصناف مربوطة" class="qcrm-num">' + fmt(s.itemsCount) +
            (s.linkedItems && s.linkedItems.length ? '<div class="qcrm-sub">' + esc(s.linkedItems.slice(0, 3).join('، ')) + '</div>' : '') + '</td>' +
          '<td data-l="مدة التوريد" class="qcrm-num">' + (s.leadDays ? fmt(s.leadDays) + ' يوم' : '—') + '</td>' +
          '<td data-l="شروط الدفع">' + esc(s.terms) + '</td>' +
          '<td data-l="الرصيد" class="qcrm-num ' + (Math.abs(s.balance) > 0.004 ? 'qcrm-due' : 'qcrm-clear') + '">' + esc(supplierBalanceLabel(s.balance)) + '</td>' +
          '<td data-l="آخر أمر شراء">' + (s.lastPO ? esc(arD(s.lastPO)) : '<span class="qcrm-sub">مفيش</span>') + '</td>' +
          '<td data-l="" class="act"><button class="btn sm" style="min-height:44px" data-crm-file="' + esc(s.id) + '" data-crm-party="supplier">الملف</button> ' +
          '<button class="btn sm ghost" style="min-height:44px;min-width:44px" data-crm-del-sup="' + esc(s.id) + '" aria-label="حذف مورد ' + esc(s.name) + '">حذف</button></td>' +
          '</tr>';
      }).join('');
      return '<div class="panel"><div class="panel-head"><h2>سجل الموردين</h2><div class="spacer"></div>' +
        '<span class="chip">' + fmt(list.length) + ' من ' + fmt(total) + '</span></div>' +
        (rows
          ? '<div class="tbl-wrap"><table class="qcrm-tbl"><thead><tr><th>المورد</th><th>التليفون</th><th>أصناف مربوطة</th><th>مدة التوريد</th><th>شروط الدفع</th><th>الرصيد</th><th>آخر أمر شراء</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : emptyBox(total ? 'مفيش مورد مطابق للفلتر.' : 'مفيش موردين لسه.<br>اضغط «+ مورد جديد» وابدأ بملف مورد واحد.')) +
        '</div>';
    }
    var waAttr = gateAttr('تذكير الواتساب'); /* مرة واحدة للقائمة كلها */
    rows = list.map(function (c) {
      var hasDue = c.balance > 0.004;
      return '<tr>' +
        '<td data-l="العميل"><div class="qcrm-name">' + esc(c.name) + ' ' + tagHtml(c.tag) + '</div>' +
          '<div class="qcrm-sub">' + esc(c.id) + (c.address ? ' · ' + esc(c.address) : '') +
          (c.prices.length ? ' · ' + fmt(c.prices.length) + ' سعر خاص' : '') + '</div></td>' +
        '<td data-l="التليفون">' + phoneCell(c.phone) + '</td>' +
        '<td data-l="الطلبات" class="qcrm-num">' + fmt(c.orders) + '</td>' +
        '<td data-l="إجمالي الشراء" class="qcrm-num">' + money(c.revenue) + '</td>' +
        '<td data-l="آخر طلب">' + (c.lastOrder ? esc(arD(c.lastOrder)) : '<span class="qcrm-sub">—</span>') + '</td>' +
        '<td data-l="المستحق" class="qcrm-num ' + (hasDue || c.balance < -0.004 ? 'qcrm-due' : 'qcrm-clear') + '">' +
          esc(balanceParts(c.balance, 0).shortLabel) +
          (c.balance < -0.004 ? '<div class="qcrm-sub">زيادة مدفوعة/رصيد دائن</div>' : '') +
          (num(c.returnCredit) > 0.004
            ? '<div class="qcrm-sub">وله رصيد مرتجع ' + money(c.returnCredit) + ' (منفصل)</div>' : '') + '</td>' +
        '<td data-l="" class="act"><button class="btn sm" data-crm-file="' + esc(c.id) + '" data-crm-party="customer">الملف</button>' +
          (hasDue ? ' <button class="btn sm ghost" data-crm-wa="' + esc(c.id) + '"' + waAttr + '>واتساب</button>' : '') + '</td>' +
        '</tr>';
    }).join('');
    return '<div class="panel"><div class="panel-head"><h2>سجل العملاء</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(list.length) + ' من ' + fmt(total) + '</span></div>' +
      (rows
        ? '<div class="tbl-wrap"><table class="qcrm-tbl"><thead><tr><th>العميل</th><th>التليفون</th><th>الطلبات</th><th>إجمالي الشراء</th><th>آخر طلب</th><th>المستحق</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>'
        : emptyBox(total ? 'مفيش عميل مطابق للفلتر.' : 'مفيش عملاء لسه.<br>اضغط «+ عميل جديد» وتفتح ملف أول عميل.')) +
      '</div>';
  }

  function view() {
    injectStyle();
    var isSup = UI.tab === 'suppliers';
    var allC = allCustomers({}), allS = allSuppliers({});
    var dueC = 0, dueS = 0;
    allC.forEach(function (c) { if (c.balance > 0.004) dueC += c.balance; });
    allS.forEach(function (s) { if (s.balance > 0.004) dueS += s.balance; });

    var tabs = '<div class="qtabs" role="tablist">' +
      '<button class="qtab' + (isSup ? '' : ' on') + '" data-crm-tab="customers" role="tab">العملاء (' + fmt(allC.length) + ')</button>' +
      '<button class="qtab' + (isSup ? ' on' : '') + '" data-crm-tab="suppliers" role="tab">الموردين (' + fmt(allS.length) + ')</button>' +
      '</div>';
    var actions = '<button class="btn sm primary" data-crm-new="' + (isSup ? 'supplier' : 'customer') + '">+ ' + (isSup ? 'مورد جديد' : 'عميل جديد') + '</button>' +
      '<button class="btn sm" data-crm-csv="' + (isSup ? 'suppliers' : 'customers') + '"' + gateAttr('تصدير الملف') + '>تصدير ملف</button>';
    var kpis = isSup
      ? kpi('موردين', fmt(allS.length), 'ملفات مسجلة') +
        kpi('مستحق لهم', money(dueS), 'اللي ليهم علينا') +
        kpi('أوامر شراء مفتوحة', fmt(allS.reduce(function (a, s) { return a + s.posOpen; }, 0)), 'لسه مااتدفعتش') +
        kpi('متوسط مدة التوريد', fmt(allS.length ? allS.reduce(function (a, s) { return a + s.leadDays; }, 0) / allS.length : 0) + ' يوم', 'من الملف')
      : kpi('عملاء', fmt(allC.length), 'ملفات مسجلة') +
        kpi('عليهم مستحق', money(dueC), 'دين عملاء لينا — موجب «عليه» بس') +
        kpi('مسددين', fmt(allC.filter(function (c) { return Math.abs(c.balance) <= 0.004 && !(num(c.returnCredit) > 0.004); }).length),
          'لا عليه ولا له · و' + fmt(allC.filter(function (c) { return c.balance < -0.004 || num(c.returnCredit) > 0.004; }).length) + ' ليهم رصيد (زيادة/مرتجع)') +
        kpi('إجمالي الشراء', money(allC.reduce(function (a, c) { return a + c.revenue; }, 0)), 'طلبات + فواتير كاشير − مرتجعات');
    var bar = '<div class="qcrm-bar">' +
      '<label class="grow"><div class="fl">بحث</div>' +
      '<input class="input" id="crmQ" type="search" autocomplete="off" placeholder="' + (isSup ? 'اسم المورد، رقم، صنف' : 'اسم العميل، رقم، عنوان، صنف') + '" value="' + esc(UI.q) + '"></label>' +
      (isSup
        ? '<label><div class="fl">شروط الدفع</div><select class="input" id="crmTerms"><option value="">الكل</option>' +
          TERMS.map(function (t) { return '<option value="' + esc(t) + '"' + (UI.terms === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>'
        : '<label><div class="fl">التصنيف</div><select class="input" id="crmTag"><option value="">الكل</option>' +
          TAGS.map(function (t) { return '<option value="' + esc(t) + '"' + (UI.tag === t ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('') + '</select></label>') +
      '<label><div class="fl">الرصيد</div><select class="input" id="crmDue">' +
        '<option value=""' + (UI.due === '' ? ' selected' : '') + '>الكل</option>' +
        '<option value="due"' + (UI.due === 'due' ? ' selected' : '') + '>' + (isSup ? 'ليه فلوس' : 'عليه فلوس') + '</option>' +
        '<option value="paid"' + (UI.due === 'paid' ? ' selected' : '') + '>مسدد (صفر)</option>' +
        '<option value="credit"' + (UI.due === 'credit' ? ' selected' : '') + '>' + (isSup ? 'لنا عنده (مقدم)' : 'له رصيد (زيادة/مرتجع)') + '</option>' +
        (isSup ? '' : '<option value="nophone"' + (UI.due === 'nophone' ? ' selected' : '') + '>من غير رقم</option>') +
      '</select></label>' +
      ((UI.q || UI.tag || UI.terms || UI.due) ? '<button class="btn sm ghost" data-crm-reset="1">مسح الفلتر</button>' : '') +
      '</div>';
    return head('العملاء والموردين', 'ملف لكل عميل ومورد · كشف حساب · أسعار خاصة · تذكير واتساب بضغطة', actions) +
      tabs + '<div class="kpis">' + kpis + '</div>' + bar +
      '<div id="crmList">' + listPanel() + '</div>' +
      '<div class="qcrm-hint">«عليه» = افتتاحي + طلبات آجلة + متبقي فواتير كاشير + تسويات − مدفوعات. لو المدفوع زاد يبقى «له» زيادة مدفوعة، ورصيد المرتجع «له» منفصل بيتصرف باختيارك — مفيش باقي سالب ولا مقاصة صامتة.</div>';
  }

  /* ============================ الربط والتشغيل ============================ */
  function quickWa(id) {
    var r = reminder(id);
    if (r.ok) { openUrl(r.url); return; }
    if (r.text) {
      if (copyText(r.text)) toast('مفيش رقم واتساب صحيح — نص الرسالة اتنسخ');
      else toast(r.msg);
      return;
    }
    toast(r.msg || 'مش قادر أجهّز الرسالة');
  }
  function refreshList() {
    var box = document.getElementById('crmList');
    if (!box) return render();
    box.innerHTML = listPanel();
    try { if (window.QMobile && window.QMobile.run) window.QMobile.run(); } catch (e) {}
    return true;
  }
  function bind() {
    [].forEach.call(document.querySelectorAll('[data-crm-tab]'), function (b) {
      b.onclick = function () {
        UI.tab = b.getAttribute('data-crm-tab') === 'suppliers' ? 'suppliers' : 'customers';
        UI.q = ''; UI.tag = ''; UI.terms = ''; UI.due = '';
        render();
      };
    });
    var qi = document.getElementById('crmQ');
    if (qi) {
      var timer = null;
      qi.oninput = function () {
        clearTimeout(timer);
        timer = setTimeout(function () { UI.q = qi.value; refreshList(); }, 180);
      };
    }
    var tg = document.getElementById('crmTag');
    if (tg) tg.onchange = function () { UI.tag = tg.value; render(); };
    var tm = document.getElementById('crmTerms');
    if (tm) tm.onchange = function () { UI.terms = tm.value; render(); };
    var du = document.getElementById('crmDue');
    if (du) du.onchange = function () { UI.due = du.value; render(); };
    [].forEach.call(document.querySelectorAll('[data-crm-reset]'), function (b) {
      b.onclick = function () { UI.q = ''; UI.tag = ''; UI.terms = ''; UI.due = ''; render(); };
    });
    [].forEach.call(document.querySelectorAll('[data-crm-new]'), function (b) {
      b.onclick = function () { if (b.getAttribute('data-crm-new') === 'supplier') openSupplier(''); else openCustomer(''); };
    });
    [].forEach.call(document.querySelectorAll('[data-crm-csv]'), function (b) {
      b.onclick = function () {
        var isS = b.getAttribute('data-crm-csv') === 'suppliers';
        var r = isS ? exportSuppliers({ q: UI.q, due: UI.due, terms: UI.terms }) : exportCustomers({ q: UI.q, tag: UI.tag, due: UI.due });
        if (!r.ok) { toast(r.msg); return; }
        toast('اتصدّر ' + fmt(r.count) + ' صف');
      };
    });
    try { if (window.QMobile && window.QMobile.run) window.QMobile.run(); } catch (e) {}
  }

  var rootEl = null;
  function ensureRoot() {
    if (rootEl && document.body.contains(rootEl)) return rootEl;
    rootEl = document.createElement('div');
    rootEl.id = 'qcrmRoot';
    rootEl.dir = 'rtl';
    rootEl.style.cssText = 'padding:16px;max-width:1200px;margin:0 auto';
    document.body.appendChild(rootEl);
    return rootEl;
  }
  function hostEl() {
    var v = document.getElementById('view');
    if (v) return v;
    return ensureRoot();
  }
  function render() {
    injectStyle();
    var host = hostEl();
    if (!host) return false;
    host.innerHTML = view();
    bind();
    try { window.scrollTo(0, 0); } catch (e) {}
    return true;
  }
  function open(tab) {
    if (tab === 'customers' || tab === 'suppliers') UI.tab = tab;
    var crumb = document.getElementById('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>العملاء والموردين</b>';
    return render();
  }

  function install() {
    injectStyle();
    try {
      var S = window.QShell;
      if (S && !S.__crmHooked && typeof S.go === 'function') {
        var orig = S.go;
        S.go = function (route) {
          if (typeof route === 'string' && (route === 'crm' || route.indexOf('crm:') === 0)) {
            return open(route.indexOf('crm:') === 0 ? route.slice(4) : '');
          }
          return orig.apply(S, arguments);
        };
        S.__crmHooked = true;
      }
    } catch (e) {}
    try {
      if (!window.__crmClickHooked) {
        window.__crmClickHooked = true;
        document.addEventListener('click', function (e) {
          var t = e.target && e.target.closest ? e.target.closest('[data-go]') : null;
          if (!t) return;
          var v = t.getAttribute('data-go') || '';
          if (v !== 'crm' && v.indexOf('crm:') !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          open(v.indexOf('crm:') === 0 ? v.slice(4) : '');
        }, true);
      }
    } catch (e2) {}
    try {
      if (!window.__crmDelegated) {
        window.__crmDelegated = true;
        document.addEventListener('click', function (e) {
          var t = e.target && e.target.closest ? e.target : null;
          if (!t || !t.closest) return;
          var f = t.closest('[data-crm-file]');
          if (f) { openParty(f.getAttribute('data-crm-party'), f.getAttribute('data-crm-file')); return; }
          var w = t.closest('[data-crm-wa]');
          if (w) { quickWa(w.getAttribute('data-crm-wa')); return; }
          var delSup = t.closest('[data-crm-del-sup]');
          if (delSup) {
            if (delSup.getAttribute('data-armed') !== '1') {
              delSup.setAttribute('data-armed', '1');
              delSup.textContent = 'متأكد؟ اضغط تاني للحذف';
              setTimeout(function () {
                if (delSup.isConnected && delSup.getAttribute('data-armed') === '1') {
                  delSup.removeAttribute('data-armed'); delSup.textContent = 'حذف';
                }
              }, 6000);
              return;
            }
            var dr = deleteSupplier(delSup.getAttribute('data-crm-del-sup'));
            if (!dr.ok) { toast(dr.msg, true); delSup.removeAttribute('data-armed'); delSup.textContent = 'حذف'; return; }
            toast('ملف المورد اتحذف');
            refreshList();
            return;
          }
        });
      }
    } catch (e3) {}
    try {
      window.addEventListener('hashchange', function () {
        if (location.hash === '#crm') open('');
      });
    } catch (e4) {}
    try { if (location.hash === '#crm') setTimeout(function () { open(''); }, 0); } catch (e5) {}
  }

  /* ============================ الواجهة البرمجية ============================ */
  function totals() {
    var cs = allCustomers({}), ss = allSuppliers({});
    var dueC = 0, dueS = 0, openPos = 0, commitment = 0;
    cs.forEach(function (c) { if (c.balance > 0.004) dueC += c.balance; });
    ss.forEach(function (s) { if (s.balance > 0.004) dueS += s.balance; openPos += s.posOpen; commitment += num(s.openCommitment); });
    var creditC = 0, returnC = 0, prepaidS = 0;
    cs.forEach(function (c) { if (c.balance < -0.004) creditC += -c.balance; returnC += num(c.returnCredit); });
    ss.forEach(function (s) { if (s.balance < -0.004) prepaidS += -s.balance; });
    return { customers: cs.length, suppliers: ss.length, dueFromCustomers: dueC, dueToSuppliers: dueS,
      creditToCustomers: Math.round(creditC * 100) / 100,
      returnCreditToCustomers: Math.round(returnC * 100) / 100,
      prepaidToSuppliers: Math.round(prepaidS * 100) / 100,
      openPurchaseOrders: openPos, openCommitment: Math.round(commitment * 100) / 100 };
  }

  window.QCRM = {
    version: '1.0.0',
    open: open, view: view, render: render, bind: bind, refresh: refreshList,
    customers: allCustomers, suppliers: allSuppliers,
    customer: customerById, supplier: supplierById,
    saveCustomer: saveCustomer, deleteCustomer: deleteCustomer,
    saveSupplier: saveSupplier, deleteSupplier: deleteSupplier,
    statement: statement, addPayment: addPayment, addCharge: addCharge,
    supplierPay: supplierPay, supplierReconcile: supplierReconcile,
    balanceParts: balanceParts, balanceLabel: balanceLabel, supplierBalanceLabel: supplierBalanceLabel,
    returnCredit: returnCreditBalance, returnCreditRows: returnCreditRows,
    addPO: addPO, setPOStatus: setPOStatus, receivePO: receivePO, payPO: payPO, pos: function () { return db().pos.slice(); },
    reminder: reminder, reminderText: reminderText, waNumber: waNumber, waValid: waValid,
    exportGate: exportGate,
    csvText: csvText, exportCustomers: exportCustomers, exportSuppliers: exportSuppliers, exportStatement: exportStatement,
    totals: totals,
    receivables: function () { return totals().dueFromCustomers; },
    payables: function () { return totals().dueToSuppliers; },
    openCustomer: openCustomer, openSupplier: openSupplier,
    tags: TAGS.slice(), terms: TERMS.slice(), methods: METHODS.slice(),
    resetFilter: function () { UI.q = ''; UI.tag = ''; UI.terms = ''; UI.due = ''; return render(); }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else install();
})();
