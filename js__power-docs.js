/* QARAR — فواتير وملصقات (QPowerDocs).
   حدود صريحة: مفيش OCR حي هنا. الصورة بتتسجل باسمها للمعاينة بس، والنص بيتلصق
   أو يتكتب يدويًا وبعدين يتحلّل محليًا كمسودة للمراجعة. الاعتماد لوحده مش
   بيغيّر مخزون ولا حسابات؛ الترحيل خطوة منفصلة صريحة بموافقة وصلاحية
   (approve/purchase) وبيحصل مرة واحدة بس (idempotent): مخزون QD + آجل المورد
   أو حركة خزنة للمدفوع كاش عبر QCashbox.addMove/compensate بالعقد الموحد
   (موجة 3) — ممنوع الكتابة المباشرة في مخزن الخزنة أو تجاوز حراس
   الصلاحية/الفترة. وسم فريد لكل محاولة محفوظ على المسودة وسجل الشراء،
   ورفض الخزنة {ok:false,msg} بيوقف الترحيل كله برسالة صريحة، وduplicate
   المطابق آمن عند إعادة الإرسال. Adapter الترحيل/الاستيراد عايش هنا بس
   وبيكتب QD عبر QD.load/save، من غير تعديل ملفات البيع/المخزون المركزية.
   حدّ معروف: مش بيكتب في دفتر QCRM ولا أوامر QPurchasing عشان ما يحصلش
   حساب مزدوج — رصيد المورد في QD هو اللي بيغذّي شاشات المستحق.
   CSV: معاينة وتحقق الأول، وبعدين استيراد فعلي (دمج بالباركود/id أو إنشاء)
   مع snapshot قبل الاستيراد وتراجع بيستعيد المجموعة كلها زي ما كانت.
   الباركود: BarcodeDetector لو المتصفح دعمه فعلًا، وإلا إدخال يدوي وبحث QD.
   الملصق باركوده نصي مكتوب، مش وعد إنه يتمسح بأي قارئ. لا نشر ولا إرسال.
   تبديل الحساب (حدث qarar:account على window): بيصفّر فورًا كل حالة الذاكرة
   (نص/صورة فاتورة، CSV ومعاينته ونتيجته، بحث باركود، ملصقات محددة، فلاش،
   snapshots الاستيراد المحفوظة في الرام، كاميرا شغالة) ويمسح الشاشة المفتوحة
   ويعيد رسمها من حساب B — بلا أي كتابة في مخزن B أثناء التصفير، ونتائج
   القراءات غير المتزامنة (ملف CSV/صورة باركود/كاميرا) اللي بدأت تحت A
   بتتلغي بجيل حساب (acctGen) بدل ما تعبّي حالة B بمحتوى A. */
(function (root) {
  'use strict';
  var KEY = 'qarar.powerDocs.v1';
  var OCR_NOTICE = 'لا OCR حي: الصورة للمعاينة وباسمها بس، ومفيش قراءة تلقائية منها. الصق نص الفاتورة أو اكتبه، راجع المسودة وعدّلها واعتمدها — الاعتماد لوحده مش بيغيّر مخزون ولا حسابات، والترحيل خطوة منفصلة بموافقتك وصلاحية اعتماد/شراء وبيحصل مرة واحدة بس.';
  var storageOverride = null, mem = {};
  function storage() {
    if (storageOverride) return storageOverride;
    try { if (typeof localStorage !== 'undefined') return localStorage; } catch (e) {}
    return { getItem: function (k) { return mem[k] || null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  }
  function _setStorage(s) { storageOverride = s || null; return storage(); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function normDigits(s) {
    return String(s == null ? '' : s)
      .replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; })
      .replace(/[۰-۹]/g, function (c) { return c.charCodeAt(0) - 1776; })
      .replace(/٫/g, '.').replace(/٬/g, ',');
  }
  function num(v, d) {
    if (typeof v === 'number') return isFinite(v) ? v : (d || 0);
    var s = normDigits(v).replace(/,/g, '').replace(/[^\d.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : (d || 0);
  }
  function hasNum(v) { return v != null && String(v).trim() !== '' && isFinite(parseFloat(normDigits(v).replace(/,/g, '').replace(/[^\d.\-]/g, ''))); }
  function r2(n) { return Math.round(num(n) * 100) / 100; }
  function norm(s) {
    return normDigits(s).toLowerCase().replace(/[ً-ٰٟ]/g, '')
      .replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^\w\u0600-\u06FF]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function uid(p) { return p + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 1679616).toString(36).toUpperCase(); }
  function money(n) { return r2(n).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' ج'; }
  function clone(o) { return JSON.parse(JSON.stringify(o == null ? null : o)); }

  var FEATURES = [
    { title: 'مسودة فاتورة من اسم/معاينة صورة + نص ملصق أو مكتوب (لا OCR حي)', status: 'محاكاة موسومة', screen: 'power-docs' },
    { title: 'تحليل نص فاتورة عربي/إنجليزي: مورد وتاريخ ورقم وبنود وإجمالي مع تحذير اختلاف الأرقام', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'مراجعة وتعديل واعتماد مسودة محليًا قبل أي ترحيل (الاعتماد لوحده بلا تغيير مخزون أو حسابات)', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'ترحيل فاتورة معتمدة مرة واحدة بصلاحية اعتماد/شراء: مخزون QD وآجل مورد أو كاش خزنة، مع منع تكرار وrollback عند الفشل وسجل تدقيق', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'مطابقة بنود المسودة بأصناف QD بالباركود/الكود/الاسم مع اقتراحات مرتبة', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'باركود يدوي وبحث في QD، وكشف BarcodeDetector بالكاميرا أو صورة عند دعم المتصفح فقط', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'تنزيل قوالب CSV للأصناف والعملاء والموردين والموظفين', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'تحقق CSV ومعاينة أخطاء بالصف والحقل والتكرار قبل الاستيراد (المعاينة لوحدها ما بتكتبش)', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'استيراد CSV فعلي بعد المعاينة: دمج/تحديث بالباركود أو id وإنشاء جديد، مع snapshot وتراجع ومنع إعادة نفس الملف', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'طباعة ملصقات أسعار بباركود نصي مكتوب عبر نافذة طباعة آمنة', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'طباعة إيصال من بنود مسودة أو بيانات مدخلة عبر نافذة طباعة آمنة', status: 'شغالة محليًا', screen: 'power-docs' },
    { title: 'OCR حي من الصورة (غير منفذ — النص بيتلصق أو يتكتب يدويًا)', status: 'محتاجة backend', screen: 'power-docs' }
  ];

  function blankState() { return { drafts: [], audit: [], imports: [] }; }
  function loadState() {
    try { var s = JSON.parse(storage().getItem(KEY) || 'null'); var b = blankState(); if (s && typeof s === 'object') { b.drafts = arr(s.drafts); b.audit = arr(s.audit); b.imports = arr(s.imports); } return b; }
    catch (e) { return blankState(); }
  }
  function saveState(s) { storage().setItem(KEY, JSON.stringify(s)); return s; }
  function audit(s, action, detail, actor) { s.audit = arr(s.audit); s.audit.push({ at: new Date().toISOString(), action: action, detail: detail || '', actor: actor || '' }); if (s.audit.length > 300) s.audit = s.audit.slice(-300); }
  function listAudit() { return clone(loadState().audit); }
  function getData(opts) {
    if (opts && opts.data) return opts.data;
    try { return root.QD && root.QD.load ? root.QD.load() : { items: [], customers: [], suppliers: [], team: [] }; }
    catch (e) { return { items: [], customers: [], suppliers: [], team: [] }; }
  }
  function itemsOf(dataOrItems, opts) {
    if (Array.isArray(dataOrItems)) return dataOrItems;
    if (dataOrItems && Array.isArray(dataOrItems.items)) return dataOrItems.items;
    if (opts && Array.isArray(opts.items)) return opts.items;
    return arr(getData(opts).items);
  }

  /* ================= تحليل نص الفاتورة ================= */
  var MONTHS = { 'يناير':1,'فبراير':2,'مارس':3,'ابريل':4,'أبريل':4,'مايو':5,'يونيو':6,'يوليو':7,'اغسطس':8,'أغسطس':8,'سبتمبر':9,'اكتوبر':10,'أكتوبر':10,'نوفمبر':11,'ديسمبر':12,
    jan:1,feb:2,mar:3,apr:4,may:5,jun:6,jul:7,aug:8,sep:9,sept:9,oct:10,nov:11,dec:12,
    january:1,february:2,march:3,april:4,june:6,july:7,august:8,september:9,october:10,november:11,december:12 };
  function isoDate(y, m, d) {
    y = +y; m = +m; d = +d;
    if (y < 100) y += 2000;
    if (!(y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return '';
    var dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return '';
    return y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0');
  }
  function parseDateText(text) {
    var t = normDigits(text), m;
    m = t.match(/(?:التاريخ|تاريخ|date)\s*[:：\-]?\s*(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/i) || t.match(/\b(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})\b/);
    if (m) return isoDate(m[1], m[2], m[3]);
    m = t.match(/(?:التاريخ|تاريخ|date)\s*[:：\-]?\s*(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2,4})/i) || t.match(/\b(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})\b/);
    if (m) { var a = +m[1], b = +m[2]; return a > 12 && b <= 12 ? isoDate(m[3], b, a) : isoDate(m[3], b, a); }
    m = t.match(/\b(\d{1,2})\s+([A-Za-z\u0600-\u06FF]+)\s+(\d{4})\b/);
    if (m && MONTHS[m[2].toLowerCase()]) return isoDate(m[3], MONTHS[m[2].toLowerCase()], m[1]);
    m = t.match(/\b([A-Za-z]+)\s+(\d{1,2}),?\s+(\d{4})\b/);
    if (m && MONTHS[m[1].toLowerCase()]) return isoDate(m[3], MONTHS[m[1].toLowerCase()], m[2]);
    return '';
  }
  function lastNumber(line) {
    var ms = normDigits(line).match(/-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?/g);
    return ms && ms.length ? num(ms[ms.length - 1]) : null;
  }
  function cleanName(s) {
    return String(s || '').replace(/^[\s\-*•·#]+/, '').replace(/[\s:：\-–—]+$/, '').replace(/\s+/g, ' ').trim();
  }
  var TOTAL_RE = /(الاجمالي|الإجمالي|المجموع الكلي|المبلغ المستحق|المطلوب سداده|grand\s*total|total\s*due|amount\s*due|balance\s*due|إجمالي الفاتورة|اجمالي الفاتورة)/i;
  var SUBTOTAL_RE = /(المجموع الفرعي|قبل الضريبة|sub\s*-?\s*total)/i;
  var TAX_RE = /(ضريبة|القيمة المضافة|\bvat\b|\btax\b)/i;
  var DISCOUNT_RE = /(^|\s)(خصم|discount)(\s|:|$)/i;
  var PAID_RE = /(المدفوع|مدفوع|\bpaid\b)/i;
  var REMAIN_RE = /(المتبقي|الباقي|remaining)/i;
  function isHeaderLine(line) {
    var n = norm(line);
    return /(الصنف|البند|item|description|product)/.test(n) && /(كميه|كمية|qty|quantity|سعر|price|اجمالي|total|مبلغ|amount)/.test(n);
  }
  function isMetaLine(line) {
    var t = line.trim();
    if (!t) return true;
    if (/^(فاتورة|invoice|receipt|إيصال|ايصال|عرض سعر|quotation)\b/i.test(t) && !/\d+\s*[x×*]/i.test(t)) return true;
    if (/^(المورد|مورد|supplier|vendor|البائع|العميل|عميل|customer|client|التاريخ|تاريخ|date|رقم الفاتورة|فاتورة رقم|رقم المستند|invoice\s*(no|number|#)|inv\s*#|الهاتف|تليفون|phone|tel|العنوان|address|الرقم الضريبي|tax\s*(id|no)|سجل تجاري)/i.test(t)) return true;
    if (TOTAL_RE.test(t) || SUBTOTAL_RE.test(t) || TAX_RE.test(t) || DISCOUNT_RE.test(t) || PAID_RE.test(t) || REMAIN_RE.test(t)) return true;
    if (/^(شكرا|شكراً|thank)/i.test(t)) return true;
    return false;
  }
  function mkLine(name, qty, unitPrice, total, barcode, raw) {
    name = cleanName(name); qty = num(qty); unitPrice = num(unitPrice);
    var computed = r2(qty * unitPrice);
    var tot = total == null || total === '' ? computed : r2(total);
    var line = { name: name, qty: qty, unitPrice: r2(unitPrice), total: tot, computedTotal: computed, barcode: barcode || '', raw: raw || '' };
    if (Math.abs(tot - computed) > Math.max(0.51, Math.abs(computed) * 0.01)) line.warning = 'إجمالي البند المكتوب (' + money(tot) + ') مختلف عن الكمية × السعر (' + money(computed) + ') — راجعه.';
    return line;
  }
  function parseItemLine(rawLine, hint) {
    var line = normDigits(rawLine).trim().replace(/\s+/g, ' ');
    if (!line || isMetaLine(line) || isHeaderLine(line)) return null;
    var barcode = '', m;
    m = line.match(/^\[?(\d{8,14})\]?\s*[-|:]?\s+(.+)$/);
    if (m && /[A-Za-z\u0600-\u06FF]/.test(m[2])) { barcode = m[1]; line = m[2].trim(); }
    /* أعمدة مفصولة بـ | أو تاب أو ; */
    if (/[|\t;]/.test(line)) {
      var parts = line.split(/[|\t;]/).map(function (p) { return p.trim(); }).filter(function (p) { return p !== ''; });
      if (parts.length >= 2 && /^\d{8,14}$/.test(parts[0])) { barcode = parts.shift(); }
      var nums = [];
      while (parts.length > 1 && hasNum(parts[parts.length - 1]) && /^[\d,.\s\-]+(?:جنيه|ج\.?م\.?|egp)?$/i.test(parts[parts.length - 1])) nums.unshift(num(parts.pop()));
      var nm = cleanName(parts.join(' '));
      if (nm && /[A-Za-z\u0600-\u06FF]/.test(nm) && nums.length) {
        if (nums.length >= 3) return mkLine(nm, nums[0], nums[1], nums[2], barcode, rawLine);
        if (nums.length === 2) return hint === 'qty-total' ? mkLine(nm, nums[0], nums[0] ? nums[1] / nums[0] : 0, nums[1], barcode, rawLine) : mkLine(nm, nums[0], nums[1], null, barcode, rawLine);
        return mkLine(nm, 1, nums[0], nums[0], barcode, rawLine);
      }
      return null;
    }
    /* اسم × كمية @ سعر = إجمالي / اسم كمية × سعر */
    m = line.match(/^(.+?)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(?:@|بسعر|x|×|\*)\s*([\d,]+(?:\.\d+)?)(?:\s*=\s*([\d,]+(?:\.\d+)?))?\s*(?:جنيه|ج\.?م\.?|egp|le)?$/i);
    if (m && /[A-Za-z\u0600-\u06FF]/.test(m[1])) return mkLine(m[1], m[2], m[3], m[4], barcode, rawLine);
    m = line.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*[x×*]\s*([\d,]+(?:\.\d+)?)(?:\s*=\s*([\d,]+(?:\.\d+)?))?\s*(?:جنيه|ج\.?م\.?|egp|le)?$/i);
    if (m && /[A-Za-z\u0600-\u06FF]/.test(m[1])) return mkLine(m[1], m[2], m[3], m[4], barcode, rawLine);
    /* كمية × اسم سعر [إجمالي] */
    m = line.match(/^(\d+(?:\.\d+)?)\s*[x×*]\s*(.+?)\s+([\d,]+(?:\.\d+)?)(?:\s+([\d,]+(?:\.\d+)?))?\s*(?:جنيه|ج\.?م\.?|egp|le)?$/i);
    if (m && /[A-Za-z\u0600-\u06FF]/.test(m[2])) return mkLine(m[2], m[1], m[3], m[4], barcode, rawLine);
    /* اسم كمية وحدة سعر [إجمالي] */
    m = line.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s+(كيلو|كجم|جرام|جم|علبة|علبه|كرتونة|كرتونه|قطعة|قطعه|لتر|متر|حبة|حبه|عبوة|عبوه|كيس|زجاجة|زجاجه)\s+([\d,]+(?:\.\d+)?)(?:\s+([\d,]+(?:\.\d+)?))?\s*(?:جنيه|ج\.?م\.?|egp|le)?$/i);
    /* «سكر ناعم 1 كيلو 2 90»: الـ1 كيلو حجم العبوة مش كمية. لو الكمية×السعر ما يساويش
       الإجمالي المكتوب، التفسير ده غلط وسيب أرقام الآخر تفسّر السطر. */
    if (m && (m[5] == null || Math.abs(num(m[2]) * num(m[4]) - num(m[5])) <= Math.max(0.51, Math.abs(num(m[5])) * 0.01))) {
      return mkLine(m[1] + ' (' + m[3] + ')', m[2], m[4], m[5], barcode, rawLine);
    }
    /* أرقام في الآخر: 3=كمية/سعر/إجمالي، 2 حسب تلميح الترويسة، 1=سعر */
    m = line.match(/^(.+?)\s+(-?[\d,]+(?:\.\d+)?)(?:\s+(-?[\d,]+(?:\.\d+)?))?(?:\s+(-?[\d,]+(?:\.\d+)?))?\s*(?:جنيه|ج\.?م\.?|egp|le)?$/i);
    if (m && /[A-Za-z\u0600-\u06FF]/.test(m[1]) && cleanName(m[1]).length >= 2) {
      var name = cleanName(m[1]);
      if (/^(المورد|supplier|التاريخ|date|رقم|invoice)/i.test(name)) return null;
      if (m[4] != null) return mkLine(name, m[2], m[3], m[4], barcode, rawLine);
      if (m[3] != null) return hint === 'qty-total'
        ? mkLine(name, m[2], num(m[2]) ? num(m[3]) / num(m[2]) : 0, m[3], barcode, rawLine)
        : mkLine(name, m[2], m[3], null, barcode, rawLine);
      return mkLine(name, 1, m[2], m[2], barcode, rawLine);
    }
    return null;
  }
  function parseInvoiceText(text, opts) {
    opts = opts || {};
    var raw = String(text == null ? '' : text);
    var linesRaw = raw.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    var warnings = [], supplier = '', supplierInferred = false, number = '';
    var subtotal = null, tax = null, discount = null, total = null, paid = null, remaining = null, totalPriority = -1;
    var hint = '';
    linesRaw.forEach(function (line) {
      var t = normDigits(line), m;
      if (!supplier) {
        m = t.match(/^(?:المورد|مورد|supplier|vendor|البائع|شركة التوريد)\s*[:：\-]\s*(.+)$/i) || t.match(/^فاتورة\s+(?:شراء\s+)?من\s+(.+)$/i) || t.match(/^from\s*[:：\-]\s*(.+)$/i);
        if (m) supplier = cleanName(m[1]);
      }
      if (!number) {
        m = t.match(/(?:رقم الفاتورة|فاتورة رقم|رقم المستند|invoice\s*(?:no\.?|number|#)|inv\s*#)\s*[:：#\-]?\s*([A-Za-z0-9][A-Za-z0-9\-\/]*)/i);
        if (m) number = m[1];
      }
      if (isHeaderLine(t)) {
        var n = norm(t);
        hint = /(سعر|price)/.test(n) ? 'qty-price' : 'qty-total';
      }
      var val = lastNumber(t);
      if (val == null) return;
      if (SUBTOTAL_RE.test(t)) subtotal = val;
      else if (REMAIN_RE.test(t)) remaining = val;
      else if (PAID_RE.test(t) && !TOTAL_RE.test(t)) paid = val;
      else if (DISCOUNT_RE.test(t) && !TOTAL_RE.test(t)) discount = Math.abs(val);
      else if (TAX_RE.test(t) && !/(شامل|including|incl)/i.test(t) && !TOTAL_RE.test(t)) tax = val;
      else if (TOTAL_RE.test(t) || /^(الإجمالي|الاجمالي|المجموع|total)\b/i.test(t)) {
        var p = /(النهائي|المستحق|grand|due|شامل)/i.test(t) ? 2 : 1;
        if (p >= totalPriority) { total = val; totalPriority = p; }
      }
    });
    var date = parseDateText(raw);
    var items = [];
    linesRaw.forEach(function (line) {
      var it = parseItemLine(line, hint);
      if (it && it.name && it.qty > 0 && it.unitPrice >= 0) items.push(it);
    });
    if (!supplier) {
      for (var i = 0; i < linesRaw.length; i++) {
        var cand = cleanName(normDigits(linesRaw[i]));
        if (cand.length < 3 || isMetaLine(cand) || isHeaderLine(cand)) continue;
        if (parseItemLine(cand, hint)) continue;
        if (/^\d/.test(cand) || parseDateText(cand)) continue;
        supplier = cand; supplierInferred = true; break;
      }
      if (supplierInferred) warnings.push('المورد مستنتج من أول سطر نصي («' + supplier + '») — اتأكد إنه المورد مش اسم محلك.');
    }
    var linesTotal = r2(items.reduce(function (a, l) { return a + num(l.total); }, 0));
    var computedTotal = r2(linesTotal + num(tax) - num(discount));
    if (!items.length) warnings.push('ما اتعرفش على بنود. اكتب كل بند في سطر: الاسم الكمية السعر الإجمالي، أو الاسم × الكمية @ السعر.');
    if (!supplier) warnings.push('المورد مش واضح في النص — اكتبه في المراجعة.');
    if (!date) warnings.push('التاريخ مش واضح في النص — اكتبه في المراجعة.');
    if (!number) warnings.push('رقم الفاتورة مش واضح في النص.');
    if (total == null) warnings.push('إجمالي الفاتورة مش مكتوب؛ الإجمالي المحسوب من البنود ' + money(computedTotal) + '.');
    else if (items.length && Math.abs(total - computedTotal) > Math.max(0.51, Math.abs(total) * 0.01)) {
      warnings.push('إجمالي الفاتورة المكتوب ' + money(total) + ' مختلف عن مجموع البنود' + (tax ? ' + الضريبة' : '') + (discount ? ' − الخصم' : '') + ' = ' + money(computedTotal) + ' (فرق ' + money(Math.abs(total - computedTotal)) + ') — راجع قبل الاعتماد.');
    }
    items.forEach(function (l) { if (l.warning) warnings.push(l.name + ': ' + l.warning); });
    var missing = [];
    if (!supplier) missing.push('supplier'); if (!date) missing.push('date'); if (!number) missing.push('number');
    if (!items.length) missing.push('lines'); if (total == null) missing.push('total');
    return {
      supplier: supplier, supplierInferred: supplierInferred, date: date, number: number,
      lines: items, subtotal: subtotal, tax: tax, discount: discount,
      total: total, paid: paid, remaining: remaining,
      linesTotal: linesTotal, computedTotal: computedTotal,
      warnings: warnings, missing: missing,
      confidence: Math.max(0, 100 - missing.length * 15 - (supplierInferred ? 10 : 0)),
      source: 'pasted-text', ocrLive: false, notice: OCR_NOTICE
    };
  }

  /* ================= مطابقة الأصناف ================= */
  function refsOf(it) { return [it && it.barcode, it && it.sku, it && it.code, it && it.id].filter(Boolean).map(function (x) { return String(x).replace(/\s+/g, '').toLowerCase(); }); }
  function tokenScore(a, b) {
    var ta = norm(a).split(' ').filter(Boolean), tb = norm(b).split(' ').filter(Boolean);
    if (!ta.length || !tb.length) return 0;
    var setB = {}; tb.forEach(function (t) { setB[t] = 1; });
    var hit = ta.filter(function (t) { return setB[t]; }).length;
    var j = hit / (ta.length + tb.length - hit);
    var na = norm(a), nb = norm(b), contain = (na && nb && (na.indexOf(nb) >= 0 || nb.indexOf(na) >= 0)) ? 0.25 : 0;
    return Math.min(1, j + contain);
  }
  function matchItem(line, items) {
    line = line || {}; items = arr(items);
    var code = String(line.barcode || line.sku || line.code || '').replace(/\s+/g, '').toLowerCase();
    var scored = items.map(function (it) {
      var score = 0, via = '';
      if (code && refsOf(it).indexOf(code) >= 0) { score = 100; via = 'barcode'; }
      else if (line.name && norm(line.name) && norm(line.name) === norm(it.name)) { score = 98; via = 'name-exact'; }
      else { score = Math.round(tokenScore(line.name || '', it.name || '') * 100); via = score ? 'name-similar' : ''; }
      return { itemId: it.id || it.sku || '', name: it.name || '', barcode: it.barcode || it.sku || it.code || '', price: num(it.price), cost: num(it.cost), stock: num(it.stock), score: score, via: via };
    }).filter(function (s) { return s.score >= 35; }).sort(function (a, b) { return b.score - a.score; });
    var top = scored[0] || null;
    var status = top && top.score >= 92 ? 'matched' : top ? 'suggested' : 'unmatched';
    return { status: status, itemId: status === 'matched' ? top.itemId : '', score: top ? top.score : 0, via: top ? top.via : '', suggestions: scored.slice(0, 3) };
  }
  function matchLines(lines, items) {
    var out = arr(lines).map(function (l) { var c = clone(l); c.match = matchItem(c, items); return c; });
    return { lines: out, summary: {
      matched: out.filter(function (l) { return l.match.status === 'matched'; }).length,
      suggested: out.filter(function (l) { return l.match.status === 'suggested'; }).length,
      unmatched: out.filter(function (l) { return l.match.status === 'unmatched'; }).length } };
  }

  /* ================= المسودات المحلية ================= */
  function sanitizeLines(lines) {
    return arr(lines).map(function (l) {
      l = l || {};
      var qty = num(l.qty, 1), unit = num(l.unitPrice != null ? l.unitPrice : l.price);
      var total = l.total == null || l.total === '' ? r2(qty * unit) : r2(l.total);
      return { name: cleanName(l.name || ''), qty: qty, unitPrice: r2(unit), total: total, computedTotal: r2(qty * unit),
        barcode: String(l.barcode || '').trim(), raw: l.raw || '', match: l.match || null,
        warning: Math.abs(total - r2(qty * unit)) > Math.max(0.51, Math.abs(qty * unit) * 0.01) ? 'إجمالي البند مختلف عن الكمية × السعر.' : '' };
    }).filter(function (l) { return l.name || l.qty || l.unitPrice; });
  }
  function validateDraft(d) {
    var errors = [], warnings = [];
    if (!d) return { ok: false, errors: ['المسودة مش موجودة.'], warnings: [] };
    if (!arr(d.lines).length) errors.push('مفيش بنود في المسودة.');
    arr(d.lines).forEach(function (l, i) {
      if (!cleanName(l.name)) errors.push('بند ' + (i + 1) + ': الاسم فاضي.');
      if (!(num(l.qty) > 0)) errors.push('بند ' + (i + 1) + ' (' + (l.name || '؟') + '): الكمية لازم تبقى أكبر من صفر.');
      if (num(l.unitPrice) < 0) errors.push('بند ' + (i + 1) + ' (' + (l.name || '؟') + '): السعر بالسالب.');
      if (l.warning) warnings.push((l.name || 'بند ' + (i + 1)) + ': ' + l.warning);
      if (l.match && l.match.status === 'unmatched') warnings.push((l.name || 'بند') + ': مش مربوط بصنف في QD.');
      if (l.match && l.match.status === 'suggested') warnings.push((l.name || 'بند') + ': فيه اقتراح مطابقة محتاج تأكيدك.');
    });
    if (!d.supplier) warnings.push('المورد فاضي.');
    if (!d.date) warnings.push('التاريخ فاضي.');
    var computed = r2(arr(d.lines).reduce(function (a, l) { return a + num(l.total); }, 0) + num(d.tax) - num(d.discount));
    if (d.total != null && Math.abs(num(d.total) - computed) > Math.max(0.51, Math.abs(num(d.total)) * 0.01)) {
      warnings.push('إجمالي الفاتورة ' + money(d.total) + ' مختلف عن المحسوب ' + money(computed) + '.');
    }
    return { ok: !errors.length, errors: errors, warnings: warnings, computedTotal: computed };
  }
  function createDraft(input, opts) {
    input = input || {}; opts = opts || {};
    var parsed = parseInvoiceText(input.text || '', opts);
    var items = itemsOf(opts.items || opts.data, opts);
    var matched = matchLines(parsed.lines, items);
    var imageName = String(input.imageName || '').split(/[\\/]/).pop().slice(0, 160);
    var draft = {
      id: uid('PD'), status: 'draft', posting: 'not-posted', ocrLive: false, notice: OCR_NOTICE,
      source: imageName ? 'image-name+text' : 'pasted-text', imageName: imageName,
      rawText: String(input.text || '').slice(0, 20000),
      supplier: parsed.supplier, supplierInferred: parsed.supplierInferred, date: parsed.date, number: parsed.number,
      lines: matched.lines, matchSummary: matched.summary,
      subtotal: parsed.subtotal, tax: parsed.tax, discount: parsed.discount, total: parsed.total,
      paid: parsed.paid, remaining: parsed.remaining, computedTotal: parsed.computedTotal,
      warnings: parsed.warnings, confidence: parsed.confidence,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), approvedAt: null
    };
    var s = loadState(); s.drafts.unshift(draft); s.drafts = s.drafts.slice(0, 100);
    audit(s, 'draft.create', draft.id + ' · بنود ' + draft.lines.length + ' · صورة: ' + (imageName || 'بدون') + ' · لا OCR حي');
    saveState(s);
    return { ok: true, draft: clone(draft), parsed: parsed, notice: OCR_NOTICE };
  }
  function listDrafts() { return clone(loadState().drafts); }
  function getDraft(id) { var d = loadState().drafts.filter(function (x) { return x.id === id; })[0]; return d ? clone(d) : null; }
  function updateDraft(id, patch, opts) {
    patch = patch || {}; opts = opts || {};
    var s = loadState(), d = s.drafts.filter(function (x) { return x.id === id; })[0];
    if (!d) return { ok: false, msg: 'المسودة مش موجودة.' };
    if (d.posting === 'posted' || d.status === 'posted') return { ok: false, posted: true, draft: clone(d), msg: 'الفاتورة دي اترحّلت خلاص ومقفولة للتعديل عشان المخزون والحسابات ما يتغيّروش من ورا الترحيل. لو فيه غلطة، اعمل مسودة تصحيح جديدة.' };
    ['supplier', 'date', 'number', 'imageName'].forEach(function (k) { if (patch[k] != null) d[k] = String(patch[k]).trim(); });
    ['total', 'tax', 'discount', 'paid', 'remaining', 'subtotal'].forEach(function (k) { if (patch[k] !== undefined) d[k] = patch[k] === '' || patch[k] == null ? null : r2(patch[k]); });
    if (patch.lines) d.lines = sanitizeLines(patch.lines);
    if (patch.lines || opts.rematch) {
      var matched = matchLines(d.lines, itemsOf(opts.items || opts.data, opts));
      /* لو مفيش أصناف أصلًا في البيئة دي، ما نمسحش مطابقة قديمة بمطابقة فاضية */
      if (itemsOf(opts.items || opts.data, opts).length || opts.rematch) { d.lines = matched.lines; d.matchSummary = matched.summary; }
    }
    if (d.status === 'approved-local') { d.status = 'draft'; d.approvedAt = null; }
    d.posting = 'not-posted'; d.ocrLive = false;
    d.computedTotal = validateDraft(d).computedTotal;
    d.warnings = validateDraft(d).warnings;
    d.updatedAt = new Date().toISOString();
    audit(s, 'draft.update', d.id); saveState(s);
    return { ok: true, draft: clone(d), validation: validateDraft(d) };
  }
  function approveDraft(id, opts) {
    opts = opts || {};
    var s = loadState(), d = s.drafts.filter(function (x) { return x.id === id; })[0];
    if (!d) return { ok: false, msg: 'المسودة مش موجودة.' };
    if (d.posting === 'posted' || d.status === 'posted') return { ok: false, posted: true, draft: clone(d), msg: 'الفاتورة دي اترحّلت قبل كده؛ الاعتماد والترحيل مش هيتكرروا.' };
    var v = validateDraft(d);
    if (!v.ok) return { ok: false, msg: 'مش هينفع اعتماد: ' + v.errors.join(' '), errors: v.errors, warnings: v.warnings };
    var mismatch = d.total != null && Math.abs(num(d.total) - v.computedTotal) > Math.max(0.51, Math.abs(num(d.total)) * 0.01);
    if (mismatch && !opts.force) return { ok: false, needConfirm: true, msg: 'الإجمالي المكتوب ' + money(d.total) + ' مختلف عن المحسوب ' + money(v.computedTotal) + '. صلّحه أو اعتمد صراحة رغم الفرق.', warnings: v.warnings, computedTotal: v.computedTotal };
    d.status = 'approved-local'; d.approvedAt = new Date().toISOString(); d.posting = 'not-posted'; d.updatedAt = d.approvedAt;
    audit(s, 'draft.approve-local', d.id + ' · اعتماد محلي فقط، لا ترحيل'); saveState(s);
    return { ok: true, draft: clone(d), warnings: v.warnings, msg: 'اتعتمدت المسودة محليًا بس. لسه ما اترحّلش مخزون ولا حسابات — الترحيل خطوة منفصلة بزر «رحّل» وبصلاحية اعتماد/شراء.' };
  }
  function deleteDraft(id) {
    var s = loadState(), before = s.drafts.length;
    var target = s.drafts.filter(function (x) { return x.id === id; })[0];
    if (target && (target.posting === 'posted' || target.status === 'posted')) return { ok: false, posted: true, msg: 'مش هينفع حذف فاتورة مُرحّلة؛ سجلها لازم يفضل عشان منع التكرار والتدقيق.' };
    s.drafts = s.drafts.filter(function (x) { return x.id !== id; });
    if (s.drafts.length === before) return { ok: false, msg: 'المسودة مش موجودة.' };
    audit(s, 'draft.delete', id); saveState(s);
    return { ok: true, msg: 'اتحذفت المسودة المحلية.' };
  }

  /* ================= صلاحيات + Adapter بيانات (ترحيل/استيراد) =================
     كل الكتابة في QD/QCashbox بتعدّي من هنا. الشغل بيتم على نسخة clone
     وبعدين يتحفظ مرة واحدة؛ لو الحفظ أو أي خطوة فشلت، الأصل ما بيتلمسش
     أو بيترجع من snapshot — مفيش ترحيل نصّي. */
  function actorOf(opts) {
    opts = opts || {};
    if (opts.actor) return typeof opts.actor === 'string' ? { name: opts.actor } : opts.actor;
    try {
      if (root.QStaff && root.QStaff.session) {
        var s = root.QStaff.session();
        if (s) return { name: s.name || s.empId || 'موظف', empId: s.empId || '', role: s.role || '', perms: arr(s.perms) };
      }
    } catch (e) {}
    return { name: 'المالك', role: 'owner', perms: null };
  }
  function hasPerm(opts, wanted) {
    opts = opts || {};
    var perms = null;
    if (Array.isArray(opts.perms)) perms = opts.perms;
    else if (opts.actor && Array.isArray(opts.actor.perms)) perms = opts.actor.perms;
    else if (opts.actor && opts.actor.role === 'owner') return true;
    if (perms) return wanted.some(function (w) { return perms.indexOf(w) >= 0; });
    try {
      if (root.QStaff && root.QStaff.session && root.QStaff.session()) {
        return wanted.some(function (w) { return root.QStaff.can && root.QStaff.can(w); });
      }
    } catch (e) {}
    /* مفيش جلسة موظف = وضع مالك (نفس عقد QStaff.isOwnerMode)، أو مفيش نظام
       موظفين أصلًا في البيئة دي — المالك المحلي هو اللي بيقرر. */
    return true;
  }
  function canPost(opts) { return hasPerm(opts, ['approve', 'purchase', 'purchasing']); }
  var IMPORT_PERMS = {
    items: ['stock', 'approve', 'purchase', 'purchasing'],
    customers: ['sell', 'approve', 'purchase'],
    suppliers: ['purchase', 'purchasing', 'approve'],
    employees: ['staff', 'approve']
  };
  function canImport(kind, opts) { return hasPerm(opts, IMPORT_PERMS[kind] || ['approve']); }
  function applyInPlace(target, work) {
    Object.keys(target).forEach(function (k) { if (!(k in work)) delete target[k]; });
    Object.keys(work).forEach(function (k) { target[k] = clone(work[k]); });
    return target;
  }
  function dataAdapter(opts) {
    opts = opts || {};
    if (opts.data) return { data: opts.data, save: typeof opts.save === 'function' ? opts.save : null, source: 'opts' };
    if (root.QD && root.QD.load) {
      var d = root.QD.load();
      if (d && d.corrupt) return { data: null, corrupt: true, source: 'QD' };
      return { data: d, save: root.QD.save ? function (w) { return root.QD.save(w); } : null, source: 'QD' };
    }
    return { data: null, source: 'none' };
  }
  function persistAdapter(ad, work) {
    if (ad.save) {
      var r = ad.save(work);
      if (r === false) throw new Error('الحفظ فشل (مساحة التخزين أو حماية البيانات رفضت الكتابة).');
      return r;
    }
    applyInPlace(ad.data, work);
    return true;
  }
  /* خزنة الترحيل: addMove/compensate بس بالعقد الموحد (موجة 3). حقن
     opts.cashbox لازم يعرّض addMove (اختبارات/بيئة بديلة)؛ load/save لوحدهم
     كتابة مباشرة متجاوزة الحراس والوسوم فمرفوضة صراحة، ومفيش fallback صامت
     لخزنة تانية غير المحقونة. load اختياري للقراءة فقط (فحص تعويض سابق/
     معرف الحركة) وعمره ما بيكتب. */
  function treasuryAdapter(opts) {
    opts = opts || {};
    if (opts.cashbox) {
      var c = opts.cashbox;
      return { addMove: typeof c.addMove === 'function' ? function (t, a, r, x) { return c.addMove(t, a, r, x); } : null,
        compensate: typeof c.compensate === 'function' ? function (t, a, g, ac, w) { return c.compensate(t, a, g, ac, w); } : null,
        load: typeof c.load === 'function' ? function () { return c.load(); } : null, source: 'opts' };
    }
    if (root.QCashbox) {
      var q = root.QCashbox;
      return { addMove: typeof q.addMove === 'function' ? function (t, a, r, x) { return q.addMove(t, a, r, x); } : null,
        compensate: typeof q.compensate === 'function' ? function (t, a, g, ac, w) { return q.compensate(t, a, g, ac, w); } : null,
        load: typeof q.load === 'function' ? function () { return q.load(); } : null, source: 'QCashbox' };
    }
    return { addMove: null, compensate: null, load: null, source: 'none' };
  }
  function cashReasonOf(numberOrId, supplier) {
    return 'دفع فاتورة شراء ' + numberOrId + (supplier ? ' — ' + supplier : '');
  }
  /* قراءة فقط: هل فيه قيد تعويض (tag+'-comp') لوسم محاولة سابقة؟ لو أيوه،
     المحاولة دي اتعوّضت وصافيها صفر، وإعادة نفس الوسم هترجع duplicate
     كاذب الأثر — لازم وسم محاولة جديد. فشل القراءة = «مش عارفين» (null)
     وبنعتمد على علامة التعويض المحفوظة على المسودة. */
  function hasCompMove(tad, tag) {
    if (!tad || !tad.load || !tag) return null;
    try {
      var data = tad.load();
      return arr(data && data.moves).some(function (m) { return m && m.tag === tag + '-comp'; });
    } catch (e) { return null; }
  }
  function cashMoveId(tad, tag) {
    if (!tad || !tad.load || !tag) return '';
    try {
      var hit = arr((tad.load() || {}).moves).filter(function (m) { return m && m.tag === tag; })[0];
      return hit ? String(hit.id || '') : '';
    } catch (e) { return ''; }
  }
  function step(opts, name) { if (opts && typeof opts.onStep === 'function') opts.onStep(name); }

  /* ================= ترحيل فاتورة معتمدة (مرة واحدة) =================
     opts: { payment:'cash'|'credit', paid:number, account:'درج'|'بنك',
             createMissing:bool, force:bool (تجاوز فرق الإجمالي),
             forceDuplicate:bool (نفس رقم فاتورة المورد),
             idempotencyKey, perms/actor, data/save,
             cashbox:{addMove,compensate,load?} (حقن اختبار؛ الافتراضي QCashbox)،
             onStep(name) — خطاف اختبار/مراقبة، لو رمى خطأ بيحصل rollback/تعويض }
     ترتيب الكاش: حركة الخزنة الأول عبر addMove بوسم محاولة محفوظ على
     المسودة، وبعدين حفظ QD وحالة المسودة؛ فشل بعد الحركة = compensate
     بقيد عكسي موثق (مش حذف/استعادة snapshot)، والمحاولة اللي بعد تعويض
     بتاخد وسم جديد (key#2...) عشان duplicate ما يبقاش «مدفوع» بصافي صفر.
     المدفوع: opts.paid لو موجود، وإلا payment=cash يعني الكل كاش،
     وcredit/غير محدد يعني الكل آجل على المورد. الباقي دايمًا آجل. */
  function postDraft(id, opts) {
    opts = opts || {};
    var actor = actorOf(opts);
    if (!canPost(opts)) return { ok: false, forbidden: true, msg: 'مش مسموح لك بترحيل الفواتير — محتاج صلاحية «اعتماد» أو «شراء». اطلبها من المالك، والمسودة زي ما هي ما اتغيّرتش.' };
    var s = loadState(), d = s.drafts.filter(function (x) { return x.id === id; })[0];
    if (!d) return { ok: false, msg: 'المسودة مش موجودة.' };
    var key = String(opts.idempotencyKey || ('pd-post:' + d.id));
    var ad = dataAdapter(opts);
    if (!ad.data) return { ok: false, msg: ad.corrupt ? 'بيانات QD تالفة/غير مقروءة؛ الترحيل واقف حمايةً لبياناتك لحد ما تتصلّح أو تسترجع نسخة.' : 'مفيش مصدر بيانات QD متاح للترحيل في البيئة دي.' };
    var purchases = arr(ad.data.purchases);
    var prior = purchases.filter(function (p) { return p && (p.draftId === d.id || p.idempotencyKey === key); })[0] || null;
    if (d.posting === 'posted' || d.status === 'posted' || prior) {
      /* نافذة انهيار: سجل الشراء اتحفظ في QD بس حالة المسودة ما اتصلّحتش،
         أو سجل قديم بلا وسم خزنة محفوظ — قبل ما نقول «اترحّلت» لازم نتأكد إن
         حركة الكاش موجودة فعلًا: addMove بنفس الوسم والبيانات المسجلة بيرجع
         duplicate مطابق لو موجودة، وبيسجلها لو ناقصة، وبيعترض صراحة لو
         الوسم متعارض. رفض = لا نجاح كاذب ولا إصلاح حالة. */
      if (prior && num(prior.paid) > 0 && (d.posting !== 'posted' || !prior.cashTag)) {
        var healTag = prior.cashTag || prior.idempotencyKey || key;
        var tadHeal = treasuryAdapter(opts);
        if (hasCompMove(tadHeal, healTag)) {
          return { ok: false, treasuryPending: true, draft: clone(d), purchase: clone(prior),
            msg: 'سجل الشراء ' + prior.id + ' موجود في QD، بس حركة الخزنة بوسم «' + healTag + '» اتعوّضت بقيد عكسي قبل كده فصافي الكاش صفر — مش هنقول «اترحّلت واتدفعت» وهي مش مدفوعة فعليًا. راجع الخزنة والمورد يدويًا وقرر: تسجيل دفع جديد أو إلغاء السجل.' };
        }
        if (!tadHeal.addMove) {
          if (d.posting !== 'posted') return { ok: false, treasuryPending: true, draft: clone(d), purchase: clone(prior),
            msg: 'سجل الشراء ' + prior.id + ' موجود في QD وفيه كاش ' + money(prior.paid) + '، بس الخزنة (QCashbox.addMove) مش متاحة هنا فمش قادرين نتأكد إن حركة الكاش اتسجلت — الترحيل مش مؤكد. افتح من شاشة فيها الخزنة وأعد المحاولة بنفس المسودة.' };
        } else {
          var heal = null;
          try {
            heal = tadHeal.addMove('مصروف', r2(prior.paid),
              prior.cashReason || cashReasonOf(prior.number || prior.draftId || d.id, prior.supplier || d.supplier),
              { tag: healTag, account: prior.cashAccount === 'بنك' ? 'بنك' : 'درج' });
          } catch (eHeal) { heal = { ok: false, msg: String((eHeal && eHeal.message) || eHeal) }; }
          if (!heal || !heal.ok) return { ok: false, treasuryPending: true, draft: clone(d), purchase: clone(prior),
            msg: 'سجل الشراء ' + prior.id + ' موجود في QD، بس حركة الخزنة للكاش ' + money(prior.paid) + ' ما اتأكدتش: ' + ((heal && heal.msg) || 'رفض غير موضح من الخزنة') + ' — ما اتصلّحتش حالة المسودة ولا هنكرر مخزون/آجل. صلّح سبب الخزنة وأعد المحاولة بنفس المسودة؛ الوسم «' + healTag + '» بيمنع خصم الكاش مرتين.' };
        }
      }
      /* لو سجل الترحيل موجود في QD وحالة المسودة ضاعت (استرجاع قديم)، صلّح الحالة */
      if (prior && d.posting !== 'posted') {
        d.status = 'posted'; d.posting = 'posted'; d.postedAt = prior.postedAt || d.postedAt || null;
        d.purchaseId = prior.id; d.postingKey = prior.idempotencyKey || key;
        audit(s, 'draft.post.duplicate', d.id + ' · سجل ترحيل موجود في QD (' + prior.id + ') — اتصلّحت حالة المسودة من غير إعادة ترحيل', actor.name);
        try { saveState(s); } catch (e) {}
      }
      return { ok: true, duplicate: true, alreadyPosted: true, draft: clone(d), purchase: prior ? clone(prior) : null,
        msg: 'الفاتورة دي اترحّلت قبل كده' + (prior ? ' (سجل ' + prior.id + ')' : '') + ' — مش هيتكرر المخزون ولا الآجل ولا الكاش.' };
    }
    if (d.status !== 'approved-local') return { ok: false, needApproval: true, draft: clone(d), msg: 'اعتمد المسودة الأول بعد مراجعة البنود والإجمالي، وبعدين رحّلها. الترحيل مش بيحصل من مسودة لسه قيد المراجعة.' };
    var v = validateDraft(d);
    if (!v.ok) return { ok: false, errors: v.errors, msg: 'مش هينفع ترحيل: ' + v.errors.join(' ') };
    var total = d.total == null ? v.computedTotal : r2(d.total);
    if (Math.abs(total - v.computedTotal) > Math.max(0.51, Math.abs(total) * 0.01) && !opts.force) {
      return { ok: false, needConfirm: true, computedTotal: v.computedTotal, msg: 'إجمالي الفاتورة المكتوب ' + money(total) + ' مختلف عن المحسوب من البنود ' + money(v.computedTotal) + '. صلّحه، أو أكّد الترحيل صراحة رغم الفرق.' };
    }
    if (!(total > 0)) return { ok: false, msg: 'إجمالي الفاتورة لازم يبقى أكبر من صفر عشان تترحّل.' };
    var paid = opts.paid != null && opts.paid !== '' ? r2(opts.paid)
      : d.paid != null ? r2(d.paid)
      : opts.payment === 'cash' ? total : 0;
    if (paid < 0 || paid > total + 0.004) return { ok: false, msg: 'المدفوع كاش (' + money(paid) + ') لازم يبقى بين صفر وإجمالي الفاتورة (' + money(total) + ').' };
    paid = Math.min(paid, total);
    var remaining = r2(total - paid);
    if (d.number && d.supplier && !opts.forceDuplicate) {
      var dupInv = purchases.filter(function (p) {
        return p && p.draftId !== d.id && String(p.number || '') === String(d.number) && norm(p.supplier || '') === norm(d.supplier);
      })[0];
      if (dupInv) return { ok: false, duplicateInvoice: true, purchase: clone(dupInv), msg: 'فيه فاتورة مُرحّلة قبل كده لنفس المورد «' + d.supplier + '» برقم ' + d.number + ' (سجل ' + dupInv.id + '). لو دي فاتورة تانية فعلًا بنفس الرقم، أكّد الترحيل صراحة.' };
    }
    /* كاش مدفوع = حركة خزنة إلزامية عبر addMove. مفيش allowNoCashbox ولا
       كتابة مباشرة في مخزن الخزنة: من غير addMove الترحيل واقف صراحة عشان
       الكاش ما يضيعش من الحسابات ولا يبقى «منفذ» كاذب. فحص التكرار/تعارض
       الوسم مسؤولية عقد addMove نفسه وقت التنفيذ، مش قراءة مسبقة هنا. */
    var tad = null, cashAccount = opts.account === 'بنك' ? 'بنك' : 'درج';
    var cashReason = cashReasonOf(d.number || d.id, d.supplier);
    if (paid > 0) {
      tad = treasuryAdapter(opts);
      if (!tad.addMove) return { ok: false, treasuryUnavailable: true, draft: clone(d),
        msg: 'فيه مبلغ مدفوع كاش ' + money(paid) + ' بس الخزنة (QCashbox.addMove) مش متاحة هنا، فالترحيل واقف قبل أي كتابة عشان الكاش ما يضيعش من الحسابات. رحّلها آجل أو افتح من شاشة فيها الخزنة.' };
    }
    /* مطابقة البنود قبل أي كتابة: بند مش مربوط = وقف كامل، إلا لو إنشاء صريح */
    var items = arr(ad.data.items);
    var plan = [], unmatched = [];
    arr(d.lines).forEach(function (l) {
      var m = matchItem(l, items);
      var itemId = (l.match && l.match.status === 'matched' && l.match.itemId) || (m.status === 'matched' ? m.itemId : '');
      var item = itemId ? items.filter(function (it) { return String(it.id || it.sku || '') === String(itemId); })[0] : null;
      if (!item && l.barcode) item = items.filter(function (it) { return refsOf(it).indexOf(String(l.barcode).replace(/\s+/g, '').toLowerCase()) >= 0; })[0] || null;
      if (!item && !opts.createMissing) unmatched.push(l.name || 'بند بدون اسم');
      plan.push({ line: l, item: item || null, create: !item });
    });
    if (unmatched.length) return { ok: false, unmatched: unmatched, msg: 'مش هينفع ترحيل: بنود مش مربوطة بأصناف في QD: ' + unmatched.join('، ') + '. ضيفها في المخزون/استوردها CSV الأول، أو فعّل «إنشاء الأصناف الناقصة» صراحة.' };

    var dataSnap = clone(ad.data);
    var stateSnap = clone(s);
    var dataPersisted = false;
    /* حالة حركة الخزنة للمحاولة دي: recorded = addMove نجح (جديد أو duplicate
       مطابق من محاولة سابقة ما كمّلتش)، fresh = حركة جديدة اتسجلت دلوقتي
       وهي اللي تتعوّض لو اللي بعدها فشل؛ duplicate ما يتعوّضش هنا عشان
       إعادة المحاولة تكمل بيه من غير خصم تاني. */
    var cashTag = '', cashRecorded = false, cashFresh = false, cashDuplicate = false;
    try {
      step(opts, 'validate');
      var work = clone(ad.data);
      work.items = arr(work.items); work.suppliers = arr(work.suppliers); work.purchases = arr(work.purchases);
      var stockChanges = [], purchaseLines = [];
      plan.forEach(function (p) {
        var l = p.line, qty = num(l.qty), unit = r2(l.unitPrice);
        var item = null;
        if (p.item) item = work.items.filter(function (it) { return String(it.id || it.sku || '') === String(p.item.id || p.item.sku || ''); })[0];
        if (!item) {
          item = { id: uid('IT'), name: l.name, barcode: l.barcode || '', sku: '', cat: '', category: '',
            cost: unit, price: unit, stock: 0, unit: '', supplier: d.supplier || '', daily: 0, lead: 0 };
          work.items.push(item);
        }
        var before = num(item.stock), oldCost = num(item.cost);
        item.stock = r2(before + qty);
        if (unit > 0) item.cost = before > 0 && oldCost > 0 ? r2((before * oldCost + qty * unit) / (before + qty)) : unit;
        if (l.barcode && !item.barcode) item.barcode = l.barcode;
        if (d.supplier && !item.supplier) item.supplier = d.supplier;
        stockChanges.push({ itemId: item.id || item.sku || '', name: item.name, qty: qty, before: before, after: item.stock, created: !!p.create });
        purchaseLines.push({ itemId: item.id || item.sku || '', name: l.name, barcode: l.barcode || item.barcode || '', qty: qty, unitPrice: unit, total: r2(l.total), createdItem: !!p.create });
      });
      step(opts, 'stock');
      var supplier = null, supBefore = 0;
      if (d.supplier) {
        supplier = work.suppliers.filter(function (x) { return norm(x.name || '') === norm(d.supplier); })[0] || null;
        if (!supplier) { supplier = { id: uid('SP'), name: d.supplier, items: 0, lead: 0, balance: 0, rating: 0 }; work.suppliers.push(supplier); }
        supBefore = num(supplier.balance);
        supplier.balance = r2(supBefore + remaining);
      } else if (remaining > 0) {
        throw new Error('فيه مبلغ آجل ' + money(remaining) + ' بس المورد فاضي؛ اكتب المورد قبل الترحيل عشان الآجل يتسجل على حد.');
      }
      step(opts, 'supplier');
      var purchase = {
        id: uid('PUR'), source: 'power-docs', draftId: d.id, idempotencyKey: key,
        supplier: d.supplier || '', supplierId: supplier ? (supplier.id || '') : '',
        number: d.number || '', date: d.date || new Date().toISOString().slice(0, 10),
        lines: purchaseLines, subtotal: d.subtotal != null ? r2(d.subtotal) : null,
        tax: num(d.tax), discount: num(d.discount), total: total, paid: paid, remaining: remaining,
        payment: paid >= total ? 'cash' : paid > 0 ? 'partial' : 'credit',
        postedAt: new Date().toISOString(), postedBy: actor.name || ''
      };
      if (paid > 0) {
        /* وسم المحاولة: أول محاولة = key نفسه (توافق مع حركات قديمة بنفس
           الوسم)، وبعد تعويض موثق لمحاولة سابقة وسم جديد key#N — إعادة
           وسم اتعوّض كانت هترجع duplicate وصافي الخزنة صفر رغم «مدفوع».
           العلامة محفوظة على المسودة، وفحص load (قراءة فقط) بيغطي انهيار
           حصل بعد التعويض وقبل حفظ العلامة. */
        var attempt = (d.cashKey === key && num(d.cashAttempt) > 0) ? Math.floor(num(d.cashAttempt)) : 1;
        cashTag = attempt > 1 ? key + '#' + attempt : key;
        var guardBump = 0;
        while ((d.cashCompensatedTag === cashTag || hasCompMove(tad, cashTag)) && guardBump < 50) {
          attempt++; guardBump++;
          cashTag = key + '#' + attempt;
        }
        /* نية الدفع محفوظة على المستند قبل الحركة: الوسم/المبلغ/الحساب/السبب
           اللي هيتخصموا فعلًا، عشان أي إعادة إرسال أو مراجعة تعرف العملية.
           الحالة لسه approved-local — دي مش «منفذة» لحد ما الكل ينجح. */
        d.cashKey = key; d.cashTag = cashTag; d.cashAttempt = attempt;
        d.cashAmount = paid; d.cashAccount = cashAccount; d.cashReason = cashReason;
        if (d.cashCompensatedTag && d.cashCompensatedTag !== cashTag) delete d.cashCompensatedTag;
        saveState(s);
        stateSnap = clone(s);
        purchase.cashTag = cashTag; purchase.cashAccount = cashAccount; purchase.cashReason = cashReason;
      }
      work.purchases.push(purchase);
      step(opts, 'cash');
      if (paid > 0) {
        step(opts, 'save-cash');
        var cashRes = null;
        try { cashRes = tad.addMove('مصروف', paid, cashReason, { tag: cashTag, account: cashAccount }); }
        catch (eCash) { cashRes = { ok: false, msg: String((eCash && eCash.message) || eCash) }; }
        if (!cashRes || !cashRes.ok) {
          var refusal = new Error((cashRes && cashRes.msg) || 'الخزنة رفضت حركة الكاش من غير سبب موضح');
          refusal.treasuryRefusal = true;
          throw refusal;
        }
        cashRecorded = true;
        cashDuplicate = !!cashRes.duplicate;
        cashFresh = !cashDuplicate;
      }
      step(opts, 'save-data');
      persistAdapter(ad, work); dataPersisted = true;
      d.status = 'posted'; d.posting = 'posted'; d.postedAt = purchase.postedAt;
      d.purchaseId = purchase.id; d.postingKey = key; d.paid = paid; d.remaining = remaining;
      d.updatedAt = purchase.postedAt;
      audit(s, 'draft.post', d.id + ' · سجل ' + purchase.id + ' · إجمالي ' + money(total) + ' · كاش ' + money(paid) + (paid > 0 ? ' · وسم خزنة ' + cashTag + (cashDuplicate ? ' (duplicate مطابق من محاولة سابقة)' : '') : '') + ' · آجل ' + money(remaining) + ' · بنود ' + purchaseLines.length, actor.name);
      step(opts, 'save-state');
      saveState(s);
      return { ok: true, duplicate: false, draft: clone(d), purchase: clone(purchase), stockChanges: stockChanges,
        supplier: supplier ? { id: supplier.id || '', name: supplier.name, balanceBefore: supBefore, balanceAfter: num(supplier.balance) } : null,
        cash: { paid: paid, tag: cashTag, account: paid > 0 ? cashAccount : '', moveId: paid > 0 ? cashMoveId(tad, cashTag) : '', recorded: cashRecorded, duplicate: cashDuplicate },
        total: total, paid: paid, remaining: remaining,
        msg: 'اترحّلت الفاتورة مرة واحدة: المخزون زاد بـ' + purchaseLines.length + ' بند' +
          (paid > 0 ? '، واتخصم كاش ' + money(paid) + ' من الخزنة' : '') +
          (remaining > 0 ? '، واتسجل آجل ' + money(remaining) + ' على المورد «' + (d.supplier || '') + '»' : '، ومفيش آجل متبقي') +
          '. سجل الترحيل ' + purchase.id + '، وإعادة الترحيل مش هتكرر حاجة.' };
    } catch (e) {
      /* رفض الخزنة (صلاحية/فترة/تعارض وسم/حفظ): الحركة ما اتسجلتش وQD لسه
         ما اتكتبش أصلًا (الخزنة الأول) — مفيش مستند «منفذ» كاذب، والمسودة
         معتمدة بوسم المحاولة محفوظ عليها، وإعادة المحاولة بعد تصليح السبب
         بتسجل مرة واحدة بنفس الوسم. */
      if (e && e.treasuryRefusal) {
        var sRef = loadState();
        audit(sRef, 'draft.post.treasury-refused', d.id + ' · وسم ' + cashTag + ' · كاش ' + money(paid) + ' · ' + (e.message || e), actor.name);
        try { saveState(sRef); } catch (eRef) {}
        return { ok: false, treasuryRefused: true, rolledBack: false, draft: clone(d), error: String(e.message || e),
          msg: 'الخزنة رفضت حركة الكاش ' + money(paid) + ': ' + (e.message || e) + ' — الفاتورة ما اترحّلتش: لا مخزون زاد ولا آجل اتسجل ولا المسودة بقت «منفذة»، هي لسه معتمدة. صلّح سبب الخزنة وأعد الترحيل؛ الوسم «' + cashTag + '» المحفوظ على المسودة بيمنع خصم الكاش مرتين.' };
      }
      var rolled = [], compOk = false, compMsg = '';
      if (cashFresh) {
        /* حركة جديدة اتسجلت وبعدين خطوة فشلت: تعويض بقيد عكسي صريح عبر
           compensate (الأصلية باقية للتدقيق) — ممنوع حذفها أو استعادة
           snapshot خزنة فوق حركات تانية. */
        if (tad && tad.compensate) {
          var compRes = null;
          try { compRes = tad.compensate('مصروف', paid, cashTag, cashAccount, 'فشل ترحيل فاتورة شراء ' + (d.number || d.id) + ' بعد تسجيل حركة الخزنة'); }
          catch (eComp) { compRes = { ok: false, msg: String((eComp && eComp.message) || eComp) }; }
          compOk = !!(compRes && compRes.ok);
          compMsg = compOk ? '' : ((compRes && compRes.msg) || 'التعويض اترفض من غير سبب موضح');
        } else {
          compMsg = 'QCashbox.compensate مش متاحة في البيئة دي';
        }
        if (compOk) rolled.push('تعويض حركة الخزنة بقيد عكسي');
      }
      var dataRolled = !dataPersisted;
      if (dataPersisted) {
        try { persistAdapter(ad, clone(dataSnap)); rolled.push('بيانات QD'); dataRolled = true; } catch (e3) { dataRolled = false; }
      }
      try { saveState(stateSnap); } catch (e4) {}
      var s2 = loadState();
      if (compOk) {
        /* علامة التعويض على المسودة: المحاولة الجاية لازم وسم جديد، وإلا
           duplicate على وسم صافيُه صفر يبقى «مدفوع» كاذب. */
        var d2 = s2.drafts.filter(function (x) { return x.id === d.id; })[0];
        if (d2) d2.cashCompensatedTag = cashTag;
      }
      audit(s2, 'draft.post.failed', d.id + ' · ' + (e.message || e) + ' · rollback: ' + (rolled.length ? rolled.join('، ') : 'ما اتكتبش حاجة أصلًا') + (cashFresh && !compOk ? ' · تعويض الخزنة فشل: ' + compMsg + ' · وسم ' + cashTag : ''), actor.name);
      try { saveState(s2); } catch (e5) {}
      var treasuryPending = (cashFresh && !compOk) || (cashRecorded && cashDuplicate);
      var fullyRolled = dataRolled && (!cashFresh || compOk) && !cashDuplicate;
      return { ok: false, rolledBack: fullyRolled, treasuryPending: treasuryPending, cashTag: cashTag || '', error: String(e.message || e),
        msg: fullyRolled
          ? 'الترحيل فشل واتلغى بالكامل (' + (e.message || e) + '). المخزون والآجل زي ما كانوا' + (cashFresh ? '، وحركة الخزنة اتعوّضت بقيد عكسي موثق (الأصلية والتعويض باينين في كشف الخزنة)' : '، ومفيش حركة خزنة اتسجلت') + '، والمسودة لسه معتمدة وتقدر تعيد المحاولة بعد تصليح السبب' + (cashFresh ? ' — المحاولة الجاية هتاخد وسم خزنة جديد عشان الكاش يتخصم مرة واحدة فعلًا.' : '.')
          : 'الترحيل ما كمّلش (' + (e.message || e) + ') ومش كله اتلغى: ' +
            (!dataRolled ? 'بيانات QD اتحفظت ومقدرناش نرجعها، ' : 'المخزون والآجل ما اتسجلوش، ') +
            (cashFresh && !compOk ? 'وحركة الخزنة ' + money(paid) + ' بوسم «' + cashTag + '» لسه قائمة ومقدرناش نعوّضها (' + compMsg + '). إعادة الترحيل بنفس المسودة آمنة: نفس الوسم هيرجع duplicate مطابق ويكمّل الترحيل من غير خصم كاش تاني؛ أو راجع الخزنة يدويًا لو مش عايز تكمّل.'
              : cashDuplicate ? 'وحركة الخزنة ' + money(paid) + ' بوسم «' + cashTag + '» كانت مسجلة من محاولة سابقة ولسه قائمة (ما عوّضناهاش هنا). إعادة الترحيل بنفس المسودة هتكمّل من غير خصم كاش تاني.'
              : 'راجع سجل المشتريات والخزنة قبل إعادة المحاولة.') };
    }
  }

  /* ================= الباركود ================= */
  function barcodeSupport(env) {
    env = env || root;
    var detector = typeof env.BarcodeDetector === 'function';
    var camera = !!(env.navigator && env.navigator.mediaDevices && env.navigator.mediaDevices.getUserMedia);
    return { detector: detector, camera: camera, manual: true, canScanCamera: detector && camera,
      note: detector && camera ? 'المتصفح ده بيدعم BarcodeDetector والكاميرا؛ المسح ممكن بعد إذن الكاميرا.'
        : detector ? 'BarcodeDetector موجود لكن الكاميرا مش متاحة هنا؛ جرّب صورة باركود أو الإدخال اليدوي.'
        : 'مسح الباركود بالكاميرا مش مدعوم في المتصفح/الجهاز ده؛ اكتب الباركود يدويًا وابحث في QD.' };
  }
  function detectBarcode(source, opts) {
    opts = opts || {};
    var env = opts.env || root;
    var sup = barcodeSupport(env);
    if (!opts.detector && !sup.detector) return Promise.resolve({ ok: false, unsupported: true, manual: true, codes: [], msg: sup.note });
    var detector = opts.detector;
    try {
      if (!detector) {
        try { detector = new env.BarcodeDetector({ formats: ['ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'qr_code'] }); }
        catch (e) { detector = new env.BarcodeDetector(); }
      }
    } catch (e2) { return Promise.resolve({ ok: false, unsupported: true, manual: true, codes: [], msg: 'BarcodeDetector موجود شكليًا بس ما اشتغلش: ' + (e2.message || e2) + ' — استخدم الإدخال اليدوي.' }); }
    return Promise.resolve().then(function () { return detector.detect(source); }).then(function (found) {
      var codes = arr(found).map(function (c) { return { rawValue: String(c.rawValue || ''), format: c.format || '' }; }).filter(function (c) { return c.rawValue; });
      return codes.length ? { ok: true, codes: codes, code: codes[0].rawValue, msg: 'اتقرأ باركود: ' + codes[0].rawValue }
        : { ok: false, codes: [], msg: 'ما اتقراش باركود من المصدر ده؛ قرّب/نوّر أكتر أو اكتبه يدويًا.' };
    }).catch(function (e) { return { ok: false, codes: [], msg: 'كشف الباركود فشل: ' + (e.message || e) + ' — الإدخال اليدوي شغال.' }; });
  }
  function lookupBarcode(code, dataOrItems, opts) {
    var clean = String(code || '').replace(/\s+/g, '').trim();
    var items = itemsOf(dataOrItems, opts);
    if (!clean) return { ok: false, found: false, code: clean, suggestions: [], msg: 'اكتب باركود أو كود صنف الأول.' };
    var low = clean.toLowerCase();
    var exact = items.filter(function (it) { return refsOf(it).indexOf(low) >= 0; })[0] || null;
    var suggestions = items.map(function (it) {
      var partial = refsOf(it).some(function (r) { return r.indexOf(low) >= 0 || low.indexOf(r) >= 0; });
      var score = partial ? 80 : Math.round(tokenScore(clean, it.name || '') * 100);
      return { item: it, score: score };
    }).filter(function (x) { return x.score >= 35 && x.item !== exact; })
      .sort(function (a, b) { return b.score - a.score; }).slice(0, 5).map(function (x) { return x.item; });
    return { ok: !!exact, found: !!exact, code: clean, item: exact, suggestions: suggestions,
      msg: exact ? 'لقيت الصنف: ' + (exact.name || exact.id) : suggestions.length ? 'مفيش مطابقة باركود تامة؛ دي أقرب اقتراحات من QD.' : 'الباركود ده مش موجود في أصناف QD.' };
  }
  function searchItems(query, dataOrItems, opts) {
    var q = String(query || '').trim(), items = itemsOf(dataOrItems, opts);
    if (!q) return [];
    var byCode = lookupBarcode(q, items);
    var scored = items.map(function (it) {
      var score = refsOf(it).indexOf(q.replace(/\s+/g, '').toLowerCase()) >= 0 ? 100
        : norm(it.name).indexOf(norm(q)) >= 0 && norm(q) ? 85
        : Math.round(tokenScore(q, it.name || '') * 100);
      return { item: it, score: score };
    }).filter(function (x) { return x.score >= 35; }).sort(function (a, b) { return b.score - a.score; });
    if (byCode.item && !scored.some(function (x) { return x.item === byCode.item; })) scored.unshift({ item: byCode.item, score: 100 });
    return scored.slice(0, 10).map(function (x) { return { item: x.item, score: x.score }; });
  }

  /* ================= قوالب CSV ================= */
  function field(key, label, type, required, aliases, example, extra) {
    return Object.assign({ key: key, label: label, type: type || 'text', required: !!required, aliases: aliases || [], example: example == null ? '' : String(example) }, extra || {});
  }
  var TEMPLATES = {
    items: { label: 'أصناف', file: 'قالب-أصناف-قرار.csv', unique: ['barcode', 'sku'], fields: [
      field('name', 'اسم الصنف', 'text', true, ['name', 'الاسم', 'الصنف', 'item'], 'مثال — احذف الصف ده: سكر ناعم 1 كيلو'),
      field('barcode', 'الباركود', 'text', false, ['barcode', 'باركود'], '622100000001'),
      field('sku', 'كود الصنف', 'text', false, ['sku', 'code', 'id', 'الكود', 'كود'], 'IT-1001'),
      field('category', 'القسم', 'text', false, ['category', 'cat', 'التصنيف', 'قسم'], 'بقالة'),
      field('cost', 'التكلفة', 'number', false, ['cost', 'سعر الشراء', 'تكلفة'], '38', { min: 0 }),
      field('price', 'سعر البيع', 'number', false, ['price', 'السعر', 'سعر'], '45', { min: 0 }),
      field('stock', 'المخزون', 'number', false, ['stock', 'qty', 'الكمية', 'كمية', 'مخزون'], '120', { min: 0 }),
      field('unit', 'الوحدة', 'text', false, ['unit', 'وحده'], 'كيس'),
      field('supplier', 'المورد', 'text', false, ['supplier', 'مورد'], 'شركة النيل للتوزيع'),
      field('expiry', 'تاريخ الصلاحية', 'date', false, ['expiry', 'expiryDate', 'صلاحية', 'الصلاحية'], '2027-06-30')
    ] },
    customers: { label: 'عملاء', file: 'قالب-عملاء-قرار.csv', unique: ['id', 'email'], warnUnique: ['phone', 'name'], fields: [
      field('name', 'اسم العميل', 'text', true, ['name', 'الاسم', 'العميل', 'customer'], 'مثال — احذف الصف ده: بقالة النور'),
      field('id', 'الكود', 'text', false, ['id', 'code', 'كود'], 'CU-1001'),
      field('phone', 'الهاتف', 'phone', false, ['phone', 'mobile', 'تليفون', 'موبايل', 'رقم الهاتف'], '01000000000'),
      field('email', 'البريد الإلكتروني', 'email', false, ['email', 'mail', 'بريد', 'الإيميل', 'ايميل'], 'customer@example.com'),
      field('address', 'العنوان', 'text', false, ['address', 'عنوان'], 'شارع الجمهورية'),
      field('balance', 'الرصيد المستحق', 'number', false, ['balance', 'due', 'الرصيد', 'المستحق'], '0'),
      field('creditLimit', 'حد الائتمان', 'number', false, ['creditLimit', 'credit limit', 'حد ائتمان'], '5000', { min: 0 }),
      field('notes', 'ملاحظات', 'text', false, ['notes', 'note', 'ملاحظة'], '')
    ] },
    suppliers: { label: 'موردين', file: 'قالب-موردين-قرار.csv', unique: ['id', 'email'], warnUnique: ['phone', 'name'], fields: [
      field('name', 'اسم المورد', 'text', true, ['name', 'الاسم', 'المورد', 'supplier'], 'مثال — احذف الصف ده: شركة النيل للتوزيع'),
      field('id', 'الكود', 'text', false, ['id', 'code', 'كود'], 'SP-1001'),
      field('phone', 'الهاتف', 'phone', false, ['phone', 'mobile', 'تليفون', 'موبايل', 'رقم الهاتف'], '01000000000'),
      field('email', 'البريد الإلكتروني', 'email', false, ['email', 'mail', 'بريد', 'الإيميل', 'ايميل'], 'supplier@example.com'),
      field('address', 'العنوان', 'text', false, ['address', 'عنوان'], 'المنطقة الصناعية'),
      field('balance', 'الرصيد المستحق له', 'number', false, ['balance', 'الرصيد', 'المستحق'], '0'),
      field('leadDays', 'مدة التوريد بالأيام', 'integer', false, ['leadDays', 'lead', 'مدة التوريد', 'ايام التوريد'], '3', { min: 0 }),
      field('notes', 'ملاحظات', 'text', false, ['notes', 'note', 'ملاحظة'], '')
    ] },
    employees: { label: 'موظفين', file: 'قالب-موظفين-قرار.csv', unique: ['id', 'email'], warnUnique: ['phone', 'name'], fields: [
      field('name', 'اسم الموظف', 'text', true, ['name', 'الاسم', 'الموظف', 'employee'], 'مثال — احذف الصف ده: أحمد محمد'),
      field('id', 'الكود', 'text', false, ['id', 'code', 'كود'], 'EMP-1001'),
      field('role', 'الوظيفة', 'text', true, ['role', 'job', 'الدور', 'وظيفة'], 'كاشير'),
      field('phone', 'الهاتف', 'phone', false, ['phone', 'mobile', 'تليفون', 'موبايل', 'رقم الهاتف'], '01000000000'),
      field('email', 'البريد الإلكتروني', 'email', false, ['email', 'mail', 'بريد', 'الإيميل', 'ايميل'], 'employee@example.com'),
      field('salary', 'الراتب الشهري', 'number', false, ['salary', 'الراتب', 'مرتب'], '6000', { min: 0 }),
      field('branch', 'الفرع', 'text', false, ['branch', 'فرع'], 'الفرع الرئيسي'),
      field('startDate', 'تاريخ التعيين', 'date', false, ['startDate', 'hireDate', 'تاريخ التعيين', 'تعيين'], '2026-01-01'),
      field('status', 'الحالة', 'text', false, ['status', 'حالة'], 'نشط')
    ] }
  };
  function csvCell(v) { var s = String(v == null ? '' : v); if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; /* منع حقن صيغ CSV */ return /[",\n\r;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; }
  function toCsv(rows) { return '﻿' + arr(rows).map(function (r) { return arr(r).map(csvCell).join(','); }).join('\r\n') + '\r\n'; }
  function templateCsv(kind, opts) {
    opts = opts || {};
    var t = TEMPLATES[kind];
    if (!t) return '';
    var rows = [t.fields.map(function (f) { return f.label; })];
    if (opts.example !== false) rows.push(t.fields.map(function (f) { return f.example; }));
    return toCsv(rows);
  }
  function parseCsvRows(text) {
    var src = String(text == null ? '' : text).replace(/^﻿/, '');
    var firstLine = src.split(/\r?\n/).filter(function (l) { return l.trim(); })[0] || '';
    var counts = { ',': (firstLine.match(/,/g) || []).length, ';': (firstLine.match(/;/g) || []).length, '\t': (firstLine.match(/\t/g) || []).length };
    var delim = counts[';'] > counts[','] && counts[';'] >= counts['\t'] ? ';' : counts['\t'] > counts[','] ? '\t' : ',';
    var rows = [], row = [], cell = '', quoted = false, rowNumber = 1, startRow = 1;
    function endCell() { row.push(cell); cell = ''; }
    function endRow() { endCell(); if (row.some(function (c) { return String(c).trim() !== ''; })) rows.push({ rowNumber: startRow, cells: row }); row = []; }
    for (var i = 0; i < src.length; i++) {
      var ch = src[i];
      if (quoted) {
        if (ch === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
        else cell += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === delim) endCell();
      else if (ch === '\r') { /* يتعامل معاه \n أو لوحده تحت */ if (src[i + 1] !== '\n') { endRow(); rowNumber++; startRow = rowNumber; } }
      else if (ch === '\n') { endRow(); rowNumber++; startRow = rowNumber; }
      else cell += ch;
    }
    if (cell !== '' || row.length) endRow();
    return { delimiter: delim, rows: rows };
  }
  function parseCsv(text) { return parseCsvRows(text).rows.map(function (r) { return r.cells; }); }
  function headerKey(h) { return norm(String(h || '').replace(/[*()]/g, ' ')); }
  function validateCsv(kind, text, opts) {
    opts = opts || {};
    var t = TEMPLATES[kind];
    if (!t) return { ok: false, kind: kind, msg: 'نوع قالب غير معروف: ' + kind, rows: [], errors: [{ row: 0, field: '', msg: 'نوع قالب غير معروف.' }], validCount: 0, errorCount: 1 };
    var parsed = parseCsvRows(text);
    var errors = [], warnings = [];
    if (!parsed.rows.length) return { ok: false, kind: kind, label: t.label, headers: [], rows: [], errors: [{ row: 0, field: '', msg: 'الملف فاضي.' }], warnings: [], validCount: 0, errorCount: 1, previewOnly: true };
    var headers = parsed.rows[0].cells.map(function (h) { return String(h || '').trim(); });
    var byHeader = {};
    t.fields.forEach(function (f) {
      [f.key, f.label].concat(f.aliases).forEach(function (a) { byHeader[headerKey(a)] = f; });
    });
    var colField = headers.map(function (h) { return byHeader[headerKey(h)] || null; });
    var unknownHeaders = headers.filter(function (h, i) { return h && !colField[i]; });
    unknownHeaders.forEach(function (h) { warnings.push({ row: 1, field: h, msg: 'عمود غير معروف «' + h + '» هيتتجاهل في المعاينة.' }); });
    var present = {}; colField.forEach(function (f) { if (f) present[f.key] = true; });
    var missingHeaders = t.fields.filter(function (f) { return f.required && !present[f.key]; }).map(function (f) { return f.label; });
    missingHeaders.forEach(function (h) { errors.push({ row: 1, field: h, msg: 'عمود مطلوب ناقص: «' + h + '». نزّل القالب وقارن الترويسة.' }); });
    var seen = {}, existing = arr(opts.existing);
    function existingHit(f, value) {
      var v = String(value).trim().toLowerCase();
      return existing.some(function (e) { return e && String(e[f.key] == null ? '' : e[f.key]).trim().toLowerCase() === v; });
    }
    var rows = parsed.rows.slice(1).map(function (r) {
      var data = {}, rowErrors = [], rowWarnings = [];
      colField.forEach(function (f, i) { if (f) data[f.key] = String(r.cells[i] == null ? '' : r.cells[i]).trim(); });
      t.fields.forEach(function (f) {
        var v = data[f.key] == null ? '' : String(data[f.key]).trim();
        if (f.required && !v) { rowErrors.push({ row: r.rowNumber, field: f.label, msg: '«' + f.label + '» مطلوب وفاضي.' }); return; }
        if (!v) { data[f.key] = ''; return; }
        if (f.type === 'number' || f.type === 'integer') {
          if (!hasNum(v) || !/^-?[\d,]+(?:\.\d+)?$/.test(normDigits(v).trim())) rowErrors.push({ row: r.rowNumber, field: f.label, msg: '«' + f.label + '» لازم يبقى رقم، المكتوب: ' + v });
          else {
            var n = num(v);
            if (f.type === 'integer' && Math.round(n) !== n) rowErrors.push({ row: r.rowNumber, field: f.label, msg: '«' + f.label + '» لازم يبقى عدد صحيح.' });
            if (f.min != null && n < f.min) rowErrors.push({ row: r.rowNumber, field: f.label, msg: '«' + f.label + '» ما ينفعش يبقى أقل من ' + f.min + '.' });
            data[f.key] = n;
          }
        } else if (f.type === 'email') {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) rowErrors.push({ row: r.rowNumber, field: f.label, msg: 'البريد الإلكتروني شكله غلط: ' + v });
        } else if (f.type === 'phone') {
          var digits = normDigits(v).replace(/[^\d]/g, '');
          if (digits.length < 7 || digits.length > 15) rowErrors.push({ row: r.rowNumber, field: f.label, msg: 'رقم الهاتف لازم يبقى 7–15 رقم، المكتوب: ' + v });
        } else if (f.type === 'date') {
          var iso = parseDateText(v);
          if (!iso) rowErrors.push({ row: r.rowNumber, field: f.label, msg: '«' + f.label + '» تاريخ غير صالح: ' + v + ' (استخدم YYYY-MM-DD).' });
          else data[f.key] = iso;
        }
      });
      if (/^مثال(\s|—|–|-)/.test(String(data.name || ''))) rowErrors.push({ row: r.rowNumber, field: 'الاسم', msg: 'ده صف المثال من القالب — احذفه قبل الاستيراد.' });
      if (kind === 'items' && hasNum(data.price) && hasNum(data.cost) && num(data.price) < num(data.cost)) {
        rowWarnings.push({ row: r.rowNumber, field: 'سعر البيع', msg: 'سعر البيع أقل من التكلفة — هامش سالب، اتأكد إنه مقصود.' });
      }
      arr(t.unique).concat(arr(t.warnUnique)).forEach(function (key) {
        var f = t.fields.filter(function (x) { return x.key === key; })[0];
        var v = String(data[key] == null ? '' : data[key]).trim().toLowerCase();
        if (!v || !f) return;
        var k = key + ':' + v, isError = arr(t.unique).indexOf(key) >= 0;
        if (seen[k]) (isError ? rowErrors : rowWarnings).push({ row: r.rowNumber, field: f.label, msg: '«' + f.label + '» مكرر مع صف ' + seen[k] + ': ' + data[key] });
        else seen[k] = r.rowNumber;
        if (existing.length && existingHit(f, data[key])) rowWarnings.push({ row: r.rowNumber, field: f.label, msg: '«' + f.label + '» موجود قبل كده في بياناتك: ' + data[key] + ' (المعاينة لوحدها ما بتكتبش؛ عند الاستيراد الصف ده هيحدّث السجل الموجود بدل ما يعمل نسخة تانية).' });
      });
      rowErrors.forEach(function (e) { errors.push(e); });
      rowWarnings.forEach(function (e) { warnings.push(e); });
      return { rowNumber: r.rowNumber, data: data, errors: rowErrors, warnings: rowWarnings, valid: !rowErrors.length && !missingHeaders.length };
    });
    var validCount = rows.filter(function (r) { return r.valid; }).length;
    return { ok: !errors.length, kind: kind, label: t.label, delimiter: parsed.delimiter, headers: headers,
      unknownHeaders: unknownHeaders, missingHeaders: missingHeaders, rows: rows,
      errors: errors, warnings: warnings, validCount: validCount,
      errorCount: errors.length, invalidCount: rows.length - validCount, previewOnly: true,
      msg: 'معاينة فقط: ' + validCount + ' صف سليم من ' + rows.length + '، و' + errors.length + ' خطأ. ما اتكتبش حاجة في بياناتك.' };
  }
  /* ================= استيراد CSV فعلي + تراجع =================
     بعد المعاينة (validateCsv) بس: الصفوف السليمة بتتدمج/تتحدّث
     بالباركود أو id/sku (أصناف) أو id/بريد/هاتف/اسم (باقي الأنواع)،
     والجديد بيتنشأ، والصفوف الخاطئة بتتخطى وبتتبلغ برقم الصف.
     قبل الكتابة بيتاخد snapshot للمجموعة كلها؛ التراجع بيستعيدها زي
     ما كانت (فأي تعديل حصل عليها بعد الاستيراد هيتلغي — التحذير في الواجهة).
     إعادة نفس الملف بالحرف بتتمنع ببصمة محتوى، إلا بـ force صريحة.
     ملحوظة مخزون الأصناف: قيمة CSV هي الرصيد المطلق بعد الاستيراد، مش إضافة. */
  var CSV_COLLECTIONS = { items: 'items', customers: 'customers', suppliers: 'suppliers', employees: 'team' };
  var CSV_ID_PREFIX = { items: 'IT', customers: 'CU', suppliers: 'SP', employees: 'EMP' };
  var memorySnapshots = {};
  function fingerprintCsv(kind, text) {
    var src = kind + '\n' + String(text == null ? '' : text).replace(/^﻿/, '').replace(/\r\n/g, '\n').trim();
    var h1 = 0x811c9dc5, h2 = 0x01000193;
    for (var i = 0; i < src.length; i++) {
      var c = src.charCodeAt(i);
      h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
      h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b) >>> 0;
    }
    return 'csv-' + h1.toString(16) + '-' + h2.toString(16) + '-' + src.length;
  }
  function findCsvTarget(kind, list, data) {
    var byRef = function (vals, fields) {
      var wanted = vals.filter(Boolean).map(function (x) { return String(x).replace(/\s+/g, '').toLowerCase(); });
      if (!wanted.length) return null;
      return list.filter(function (e) {
        return fields.some(function (f) {
          var v = e && e[f] != null ? String(e[f]).replace(/\s+/g, '').toLowerCase() : '';
          return v && wanted.indexOf(v) >= 0;
        });
      })[0] || null;
    };
    if (kind === 'items') {
      return byRef([data.barcode], ['barcode']) ||
        byRef([data.sku], ['id', 'sku', 'code', 'barcode']) || null;
    }
    return byRef([data.id], ['id']) ||
      byRef([data.email], ['email']) ||
      byRef([data.phone], ['phone']) ||
      list.filter(function (e) { return e && data.name && norm(e.name || '') === norm(data.name); })[0] || null;
  }
  function applyCsvRow(kind, existing, data) {
    var rec = existing || {};
    var set = function (k, v) { if (v !== '' && v != null) rec[k] = v; };
    if (kind === 'items') {
      set('name', data.name); set('barcode', data.barcode); set('sku', data.sku);
      if (data.category) { rec.category = data.category; rec.cat = data.category; }
      set('cost', data.cost); set('price', data.price); set('stock', data.stock);
      set('unit', data.unit); set('supplier', data.supplier); set('expiry', data.expiry);
      if (!existing) {
        rec.id = data.sku || uid('IT');
        if (rec.cost == null || rec.cost === '') rec.cost = 0;
        if (rec.price == null || rec.price === '') rec.price = 0;
        if (rec.stock == null || rec.stock === '') rec.stock = 0;
        if (rec.daily == null) rec.daily = 0;
        if (rec.lead == null) rec.lead = 0;
      }
    } else if (kind === 'customers') {
      set('name', data.name); set('phone', data.phone); set('email', data.email);
      set('address', data.address); set('creditLimit', data.creditLimit); set('notes', data.notes);
      if (data.balance !== '' && data.balance != null) { rec.balance = num(data.balance); rec.due = num(data.balance); }
      if (!existing) { rec.id = data.id || uid('CU'); if (rec.orders == null) rec.orders = 0; if (rec.revenue == null) rec.revenue = 0; if (rec.due == null) rec.due = 0; }
    } else if (kind === 'suppliers') {
      set('name', data.name); set('phone', data.phone); set('email', data.email);
      set('address', data.address); set('notes', data.notes);
      if (data.balance !== '' && data.balance != null) rec.balance = num(data.balance);
      if (data.leadDays !== '' && data.leadDays != null) { rec.leadDays = num(data.leadDays); rec.lead = num(data.leadDays); }
      if (!existing) { rec.id = data.id || uid('SP'); if (rec.items == null) rec.items = 0; if (rec.balance == null) rec.balance = 0; }
    } else if (kind === 'employees') {
      set('name', data.name); set('role', data.role); set('phone', data.phone);
      set('email', data.email); set('salary', data.salary); set('branch', data.branch);
      set('startDate', data.startDate); set('status', data.status);
      if (!existing) { rec.id = data.id || uid('EMP'); if (rec.tasks == null) rec.tasks = 0; if (rec.open == null) rec.open = 0; if (rec.commission == null) rec.commission = 0; }
    }
    return rec;
  }
  function listImports() {
    return loadState().imports.map(function (x) {
      return { id: x.id, kind: x.kind, label: x.label, fingerprint: x.fingerprint, at: x.at,
        actor: x.actor || '', created: x.created, updated: x.updated, skipped: x.skipped,
        errorCount: x.errorCount, collection: x.collection, snapshotStored: x.snapshotStored,
        rolledBack: !!x.rolledBack, rolledBackAt: x.rolledBackAt || null,
        hasSnapshot: !!(x.snapshot || memorySnapshots[x.id]) };
    });
  }
  function importCsv(kind, text, opts) {
    opts = opts || {};
    var actor = actorOf(opts);
    if (!TEMPLATES[kind]) return { ok: false, msg: 'نوع قالب غير معروف: ' + kind };
    if (!canImport(kind, opts)) return { ok: false, forbidden: true, msg: 'مش مسموح لك باستيراد «' + TEMPLATES[kind].label + '» بصلاحياتك الحالية. اطلب الصلاحية من المالك — ما اتكتبش حاجة.' };
    var ad = dataAdapter(opts);
    if (!ad.data) return { ok: false, msg: ad.corrupt ? 'بيانات QD تالفة/غير مقروءة؛ الاستيراد واقف حمايةً لبياناتك.' : 'مفيش مصدر بيانات QD متاح للاستيراد في البيئة دي.' };
    var collKey = CSV_COLLECTIONS[kind];
    var existingList = arr(ad.data[collKey]);
    var v = validateCsv(kind, text, { existing: existingList });
    if (v.missingHeaders && v.missingHeaders.length) {
      return { ok: false, validation: v, errors: v.errors, msg: 'الاستيراد واقف: أعمدة مطلوبة ناقصة (' + v.missingHeaders.join('، ') + '). نزّل القالب وقارن الترويسة — ما اتكتبش حاجة.' };
    }
    var validRows = arr(v.rows).filter(function (r) { return r.valid; });
    var rowErrors = [];
    arr(v.rows).forEach(function (r) { if (!r.valid) arr(r.errors).forEach(function (e) { rowErrors.push(e); }); });
    if (!validRows.length) return { ok: false, validation: v, errors: rowErrors.length ? rowErrors : v.errors, msg: 'مفيش صفوف سليمة للاستيراد (' + v.errorCount + ' خطأ). صلّح الأخطاء في المعاينة الأول — ما اتكتبش حاجة.' };
    var fp = fingerprintCsv(kind, text);
    var s = loadState();
    var priorImport = arr(s.imports).filter(function (x) { return x.fingerprint === fp && !x.rolledBack; })[0] || null;
    if (priorImport && !opts.force) {
      return { ok: true, duplicate: true, importId: priorImport.id, created: 0, updated: 0, skipped: validRows.length,
        errors: rowErrors, warnings: v.warnings,
        msg: 'الملف ده اتستورد قبل كده بالحرف (' + priorImport.id + ' بتاريخ ' + String(priorImport.at || '').slice(0, 10) + ') فمش هيتكرر. لو قصدك تعيد الاستيراد رغم كده، أكّد صراحة.' };
    }
    var snapshot = clone(existingList);
    var work = clone(ad.data);
    work[collKey] = arr(work[collKey]);
    var created = 0, updated = 0, details = [];
    try {
      step(opts, 'csv-validate');
      validRows.forEach(function (r) {
        var target = findCsvTarget(kind, work[collKey], r.data);
        if (target) { applyCsvRow(kind, target, r.data); updated++; details.push({ row: r.rowNumber, action: 'updated', id: target.id || target.sku || '', name: r.data.name || '' }); }
        else {
          var rec = applyCsvRow(kind, null, r.data);
          /* id مكرر مع سجل تاني ما اتطابقش بالمرجع: ادّيه id جديد بدل الكتابة فوقه */
          if (work[collKey].some(function (e) { return String(e.id || '') === String(rec.id || ''); })) rec.id = uid(CSV_ID_PREFIX[kind]);
          work[collKey].push(rec); created++;
          details.push({ row: r.rowNumber, action: 'created', id: rec.id || '', name: r.data.name || '' });
        }
      });
      step(opts, 'csv-save');
      persistAdapter(ad, work);
    } catch (e) {
      var rolled = false;
      try { if (!ad.save) { var restore = clone(ad.data); restore[collKey] = snapshot; persistAdapter(ad, restore); rolled = true; } } catch (e2) {}
      return { ok: false, rolledBack: true, errors: rowErrors, error: String(e.message || e),
        msg: 'الاستيراد فشل واتلغى (' + (e.message || e) + '). بيانات «' + TEMPLATES[kind].label + '» زي ما كانت' + (rolled ? ' (اترجعت من الـsnapshot)' : '') + '.' };
    }
    var imp = { id: uid('IMP'), kind: kind, label: TEMPLATES[kind].label, fingerprint: fp,
      at: new Date().toISOString(), actor: actor.name || '', created: created, updated: updated,
      skipped: arr(v.rows).length - validRows.length, errorCount: rowErrors.length,
      collection: collKey, snapshot: snapshot, snapshotStored: 'storage', rolledBack: false };
    s.imports = arr(s.imports); s.imports.unshift(imp); s.imports = s.imports.slice(0, 5);
    audit(s, 'csv.import', imp.id + ' · ' + kind + ' · إنشاء ' + created + ' · تحديث ' + updated + ' · تخطي ' + imp.skipped + ' · بصمة ' + fp, actor.name);
    var snapshotNote = '';
    try { saveState(s); }
    catch (e3) {
      /* snapshot كبير على localStorage: خليه في ذاكرة الجلسة وقول كده بصراحة */
      memorySnapshots[imp.id] = snapshot;
      imp.snapshot = null; imp.snapshotStored = 'memory';
      try { saveState(s); } catch (e4) {}
      snapshotNote = ' تنبيه: الـsnapshot كبير على التخزين المحلي فمحفوظ في ذاكرة الجلسة دي بس — التراجع متاح قبل ما تقفل الصفحة.';
    }
    return { ok: true, duplicate: false, importId: imp.id, kind: kind, created: created, updated: updated,
      skipped: imp.skipped, errors: rowErrors, warnings: v.warnings, details: details,
      validCount: validRows.length, fingerprint: fp, snapshotStored: imp.snapshotStored,
      msg: 'اتستورد «' + TEMPLATES[kind].label + '»: ' + created + ' جديد و' + updated + ' تحديث' +
        (imp.skipped ? '، واتخطى ' + imp.skipped + ' صف خاطئ (التفاصيل برقم الصف تحت)' : '') +
        '. فيه snapshot قبل الاستيراد (' + imp.id + ') تقدر تتراجع بيه.' + snapshotNote };
  }
  function rollbackImport(importId, opts) {
    opts = opts || {};
    var actor = actorOf(opts);
    var s = loadState();
    var imp = arr(s.imports).filter(function (x) { return x.id === importId; })[0] ||
      arr(s.imports).filter(function (x) { return !x.rolledBack; })[0] || null;
    if (!imp) return { ok: false, msg: 'مفيش استيراد مسجل تقدر تتراجع عنه.' };
    if (imp.rolledBack) return { ok: true, duplicate: true, importId: imp.id, msg: 'الاستيراد ' + imp.id + ' اتتراجع عنه قبل كده؛ البيانات زي ما هي.' };
    if (!canImport(imp.kind, opts)) return { ok: false, forbidden: true, msg: 'مش مسموح لك بالتراجع عن استيراد «' + imp.label + '» بصلاحياتك الحالية.' };
    var snapshot = imp.snapshot || memorySnapshots[imp.id] || null;
    if (!snapshot) return { ok: false, msg: 'الـsnapshot بتاع الاستيراد ' + imp.id + ' مش متاح (كان في ذاكرة جلسة واتقفلت)، فمش هنقدر نسترجع الحالة بأمان. استخدم نسخة احتياطية لو موجودة.' };
    var ad = dataAdapter(opts);
    if (!ad.data) return { ok: false, msg: 'مفيش مصدر بيانات QD متاح للتراجع في البيئة دي.' };
    var work = clone(ad.data);
    work[imp.collection] = clone(snapshot);
    try {
      step(opts, 'csv-rollback-save');
      persistAdapter(ad, work);
    } catch (e) {
      return { ok: false, error: String(e.message || e), msg: 'التراجع فشل (' + (e.message || e) + ') والبيانات زي ما هي بعد الاستيراد. جرّب تاني بعد تصليح سبب الحفظ.' };
    }
    imp.rolledBack = true; imp.rolledBackAt = new Date().toISOString();
    delete memorySnapshots[imp.id];
    audit(s, 'csv.rollback', imp.id + ' · ' + imp.kind + ' · اتستعيدت مجموعة ' + imp.collection + ' من snapshot قبل الاستيراد', actor.name);
    try { saveState(s); } catch (e2) {}
    return { ok: true, importId: imp.id, kind: imp.kind,
      msg: 'اتتراجع عن استيراد «' + imp.label + '» (' + imp.id + ') ورجعت البيانات زي ما كانت قبل الاستيراد بالظبط. تقدر تستورد نفس الملف تاني لو حبيت.' };
  }
  function downloadText(filename, text, mime) {
    if (typeof document === 'undefined' || !root.URL || !root.Blob) return { ok: false, msg: 'التنزيل مش متاح في البيئة دي.' };
    var url = root.URL.createObjectURL(new root.Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' }));
    var a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { root.URL.revokeObjectURL(url); }, 800);
    return { ok: true, msg: 'اتنزّل ' + filename };
  }
  function downloadTemplate(kind) {
    var t = TEMPLATES[kind];
    if (!t) return { ok: false, msg: 'نوع قالب غير معروف.' };
    return downloadText(t.file, templateCsv(kind), 'text/csv');
  }

  /* ================= الطباعة الآمنة ================= */
  function printDoc(title, bodyHtml, extraCss) {
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(title) + '</title><style>' +
      'body{font-family:inherit;background:#FFF8EC;color:#12233F;margin:16px}h1{font-size:20px;margin:0 0 4px}.muted{color:#5b6b82;font-size:12px}' +
      'table{width:100%;border-collapse:collapse;margin-top:10px}th,td{border-bottom:1px solid #e5d9c3;padding:7px 6px;text-align:right;font-size:14px}' +
      '.tot{font-size:17px;font-weight:800;color:#12233F}.coral{color:#E4572E}' + (extraCss || '') +
      '@media print{body{background:#fff;margin:8mm}.noprint{display:none}}' +
      '</style></head><body>' + bodyHtml + '</body></html>';
  }
  function barcodeBars(code) {
    var s = String(code || ''), bars = '';
    for (var i = 0; i < Math.max(12, s.length * 3); i++) {
      var c = s.charCodeAt(i % Math.max(1, s.length)) || 48;
      bars += '<i style="display:inline-block;background:#12233F;height:34px;width:' + (1 + (c + i) % 3) + 'px;margin-left:' + (1 + (c >> 2) % 3) + 'px"></i>';
    }
    return '<div aria-hidden="true" style="direction:ltr;text-align:center;line-height:0;padding:4px 0">' + bars + '</div>';
  }
  function buildLabelsHtml(items, opts) {
    opts = opts || {};
    var copies = Math.max(1, Math.min(50, Math.round(num(opts.copies, 1))));
    var labels = [];
    arr(items).forEach(function (it) {
      var o = typeof it === 'string' ? { name: it } : (it || {});
      for (var i = 0; i < copies && labels.length < 500; i++) labels.push(o);
    });
    var body = '<h1>ملصقات أسعار' + (opts.shopName ? ' — ' + esc(opts.shopName) : '') + '</h1>' +
      '<p class="muted">الباركود مكتوب نصيًا تحت الخطوط الشكلية؛ المسح المضمون محتاج باركود مطبوع بترميز قياسي، فاكتب الكود يدويًا لو القارئ ما قراهوش.</p>';
    if (!labels.length) body += '<p>مفيش أصناف مختارة للطباعة.</p>';
    else body += '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px;margin-top:12px">' + labels.map(function (it) {
      var code = it.barcode || it.sku || it.code || it.id || '';
      return '<div style="border:1.5px dashed #12233F;border-radius:10px;padding:10px;background:#fff;page-break-inside:avoid;text-align:center">' +
        '<div style="font-weight:800;font-size:15px">' + esc(it.name || 'صنف') + '</div>' +
        (it.category || it.cat || it.unit ? '<div class="muted">' + esc([it.category || it.cat, it.unit].filter(Boolean).join(' · ')) + '</div>' : '') +
        '<div class="coral" style="font-size:24px;font-weight:900;margin:4px 0">' + esc(money(it.price)) + '</div>' +
        (code ? barcodeBars(code) + '<div dir="ltr" style="font-family:monospace;font-size:15px;letter-spacing:2px">' + esc(code) + '</div>' : '<div class="muted">بدون باركود/كود</div>') +
        '</div>';
    }).join('') + '</div>';
    return printDoc('ملصقات أسعار', body);
  }
  function buildReceiptHtml(receipt, opts) {
    receipt = receipt || {}; opts = opts || {};
    var lines = sanitizeLines(receipt.lines || receipt.items || []);
    var linesTotal = r2(lines.reduce(function (a, l) { return a + num(l.total); }, 0));
    var tax = num(receipt.tax), discount = num(receipt.discount);
    var total = receipt.total == null ? r2(linesTotal + tax - discount) : r2(receipt.total);
    var paid = receipt.paid == null ? null : r2(receipt.paid);
    var partyLabel = receipt.partyLabel || (receipt.supplier ? 'المورد' : 'العميل');
    var party = receipt.supplier || receipt.customer || receipt.party || '';
    var body = '<div style="max-width:420px;margin:0 auto;background:#fff;border:1px solid #e5d9c3;border-radius:12px;padding:16px">' +
      '<h1>' + esc(receipt.shopName || opts.shopName || 'قرار') + '</h1>' +
      '<p class="muted">' + esc(receipt.title || 'إيصال') +
      (receipt.number ? ' · رقم ' + esc(receipt.number) : '') +
      (receipt.date ? ' · ' + esc(receipt.date) : '') + '</p>' +
      (party ? '<p><b>' + esc(partyLabel) + ':</b> ' + esc(party) + '</p>' : '') +
      '<table><thead><tr><th>البند</th><th>كمية</th><th>سعر</th><th>إجمالي</th></tr></thead><tbody>' +
      (lines.length ? lines.map(function (l) {
        return '<tr><td>' + esc(l.name) + (l.barcode ? '<br><span class="muted" dir="ltr">' + esc(l.barcode) + '</span>' : '') + '</td><td>' + esc(l.qty) + '</td><td>' + esc(money(l.unitPrice)) + '</td><td>' + esc(money(l.total)) + '</td></tr>';
      }).join('') : '<tr><td colspan="4">مفيش بنود.</td></tr>') +
      '</tbody></table>' +
      '<table><tbody>' +
      '<tr><td>مجموع البنود</td><td>' + esc(money(linesTotal)) + '</td></tr>' +
      (discount ? '<tr><td>خصم</td><td>− ' + esc(money(discount)) + '</td></tr>' : '') +
      (tax ? '<tr><td>ضريبة</td><td>' + esc(money(tax)) + '</td></tr>' : '') +
      '<tr><td class="tot">الإجمالي</td><td class="tot coral">' + esc(money(total)) + '</td></tr>' +
      (paid != null ? '<tr><td>المدفوع</td><td>' + esc(money(paid)) + '</td></tr><tr><td>المتبقي</td><td>' + esc(money(Math.max(0, total - paid))) + '</td></tr>' : '') +
      '</tbody></table>' +
      (receipt.note ? '<p class="muted">' + esc(receipt.note) + '</p>' : '') +
      '<p class="muted">إيصال محلي من قرار — راجع الأرقام قبل التسليم. الاعتماد المحلي للمسودة مش ترحيل حسابات.</p></div>';
    return printDoc(receipt.title || 'إيصال', body);
  }
  function openPrint(html, opts) {
    opts = opts || {};
    var win = opts.win || null;
    if (!win) {
      if (!root.open) return { ok: false, blocked: true, msg: 'فتح نافذة الطباعة مش متاح في البيئة دي.' };
      try { win = root.open('', '_blank'); } catch (e) { win = null; }
    }
    if (!win || !win.document) return { ok: false, blocked: true, msg: 'المتصفح منع نافذة الطباعة (popup). اسمح بالنوافذ المنبثقة لصفحة قرار وجرّب تاني.' };
    win.document.open(); win.document.write(String(html || '')); win.document.close();
    if (win.focus) win.focus();
    if (opts.print !== false && win.print) {
      if (opts.delay === 0) win.print();
      else setTimeout(function () { try { win.print(); } catch (e) {} }, 250);
    }
    return { ok: true, msg: 'اتفتحت نافذة الطباعة.' };
  }
  function printLabels(items, opts) { return openPrint(buildLabelsHtml(items, opts), opts); }
  function printReceipt(receipt, opts) { return openPrint(buildReceiptHtml(receipt, opts), opts); }

  /* ================= الواجهة ================= */
  var UI = { flash: '', flashKind: 'ok', invoiceText: '', imageName: '', imagePreview: '', draftId: '',
    payMode: 'credit', paidInput: '', createMissing: false,
    barcodeQuery: '', barcodeResult: null, csvKind: 'items', csvText: '', csvResult: null,
    csvPreviewText: '', csvPreviewKind: '', csvImportResult: null,
    labelQuery: '', selectedLabels: {}, copies: 1, camMsg: '' };
  var camStream = null, camTimer = null;
  /* جيل الحساب: بيزيد مع كل qarar:account، وأي قراءة غير متزامنة بدأت قبل
     التبديل (ملف CSV/صورة باركود/كاميرا) نتيجتها بتترمي بدل تعبئة B بمحتوى A.
     camSeq رقم محاولة الكاميرا: بيزيد مع كل فتح وكل stopCamera، ففتح لسه
     معلّق (getUserMedia/play ما ردّوش) وقت تبديل الحساب أو دوس «وقف
     الكاميرا» أو فتح جديد يبقى باطل: الـstream اللي يوصل تتوقف tracks
     فورًا من غير تركيب video ولا مؤقت ولا نتيجة/رسالة تحت الحساب الجديد،
     ورفض getUserMedia بعد التبديل/الإيقاف صامت. */
  var acctGen = 0, camSeq = 0;
  function dataItems() { return arr(getData().items); }
  function currentDraft() {
    var drafts = listDrafts();
    return drafts.filter(function (d) { return d.id === UI.draftId; })[0] || drafts[0] || null;
  }
  function styleHtml() {
    return '<style>' +
      '.pd-wrap{direction:rtl;font-family:inherit;color:#12233F;background:#FFF8EC;border-radius:16px;padding:14px}' +
      '.pd-wrap *{box-sizing:border-box}.pd-card{background:#fff;border:1px solid #EFE0C8;border-radius:14px;padding:14px;margin:12px 0}' +
      '.pd-card h2{margin:0 0 6px;font-size:19px}.pd-card h3{margin:12px 0 6px}.pd-muted{color:#5B6B82;font-size:13px;line-height:1.7}' +
      '.pd-notice{background:#FFF1E8;border:2px solid #E4572E;border-radius:12px;padding:12px;line-height:1.8}.pd-notice b{color:#E4572E}' +
      '.pd-flash{border-radius:10px;padding:11px;margin:10px 0;background:#EAF6EC;border:1px solid #7FB069;line-height:1.7}' +
      '.pd-flash.err{background:#FDECEA;border-color:#E4572E}.pd-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}' +
      '.pd-btn{min-height:44px;padding:10px 16px;border-radius:11px;border:1.5px solid #12233F;background:#fff;color:#12233F;font:inherit;font-weight:700;cursor:pointer;touch-action:manipulation}' +
      '.pd-btn.primary{background:#E4572E;border-color:#E4572E;color:#fff}.pd-btn.navy{background:#12233F;color:#fff}.pd-btn.danger{border-color:#C0392B;color:#C0392B}' +
      '.pd-btn:active{transform:scale(.98)}.pd-input,.pd-wrap textarea,.pd-wrap select{min-height:44px;width:100%;padding:10px;border:1.5px solid #D8C7A5;border-radius:10px;font:inherit;background:#FFFDF8;color:#12233F}' +
      '.pd-wrap textarea{min-height:110px;line-height:1.7}.pd-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}' +
      '.pd-grid label,.pd-field{font-size:13px;font-weight:700;display:grid;gap:5px}.pd-grow{flex:1 1 200px}' +
      '.pd-tablewrap{overflow-x:auto}.pd-table{width:100%;border-collapse:collapse;min-width:560px}.pd-table th,.pd-table td{border-bottom:1px solid #EFE0C8;padding:6px;text-align:right;vertical-align:top}' +
      '.pd-table input{min-height:44px;width:100%;padding:8px;border:1px solid #D8C7A5;border-radius:8px;font:inherit}' +
      '.pd-badge{display:inline-block;border-radius:999px;padding:3px 10px;font-size:12px;font-weight:800;background:#EEF2F7;color:#12233F}' +
      '.pd-badge.ok{background:#EAF6EC}.pd-badge.warn{background:#FFF3D6}.pd-badge.bad{background:#FDECEA}.pd-badge.coral{background:#FDEEE6;color:#C7431F}' +
      '.pd-list{margin:6px 0;padding-inline-start:20px;line-height:1.9}.pd-check{display:flex;gap:9px;align-items:center;min-height:44px;padding:6px 4px;border-bottom:1px solid #F3E8D2;cursor:pointer}' +
      '.pd-check input{width:22px;height:22px;flex:0 0 auto}.pd-video{width:100%;max-height:300px;border-radius:12px;background:#12233F}' +
      '.pd-preview{max-width:100%;max-height:220px;border-radius:12px;border:1px solid #EFE0C8}' +
      '@media(max-width:640px){.pd-wrap{padding:9px}.pd-btn{flex:1 1 auto}}' +
      '</style>';
  }
  function matchBadge(l) {
    var m = l.match;
    if (!m) return '<span class="pd-badge">بلا مطابقة</span>';
    if (m.status === 'matched') return '<span class="pd-badge ok">مطابق QD ✓ ' + esc(m.suggestions[0] ? m.suggestions[0].name : '') + '</span>';
    if (m.status === 'suggested') return '<span class="pd-badge warn">اقتراح: ' + m.suggestions.map(function (s) { return esc(s.name) + ' (' + s.score + '٪)'; }).join('، ') + '</span>';
    return '<span class="pd-badge bad">مش موجود في QD</span>';
  }
  function innerHtml() {
    var drafts = listDrafts(), draft = currentDraft(), items = dataItems(), sup = barcodeSupport();
    if (draft) UI.draftId = draft.id;
    var h = styleHtml();
    h += '<h1 class="pd-title">المستندات والملصقات والإيصالات</h1>';
    h += '<div class="pd-notice" role="note"><b>لا OCR حي.</b> ' + esc(OCR_NOTICE.replace(/^لا OCR حي: /, '')) + '</div>';
    if (UI.flash) h += '<div class="pd-flash ' + (UI.flashKind === 'err' ? 'err' : '') + '" role="status">' + esc(UI.flash) + '</div>';

    /* 1) مسودة فاتورة */
    h += '<section class="pd-card"><h2>1) مسودة فاتورة — مراجعة قبل أي ترحيل</h2>' +
      '<p class="pd-muted">ارفع صورة للمعاينة وتسجيل اسمها بس (مش هتتقرأ)، والصق نص الفاتورة من أي تطبيق تاني أو اكتبه. كل بند في سطر: «الاسم الكمية السعر الإجمالي» أو «الاسم × الكمية @ السعر».</p>' +
      '<div class="pd-grid"><label>صورة الفاتورة (معاينة واسم فقط)<input class="pd-input" type="file" id="pdInvoiceImage" accept="image/*"></label>' +
      '<label>اسم الصورة<input class="pd-input" id="pdImageName" value="' + esc(UI.imageName) + '" placeholder="invoice.jpg"></label></div>' +
      (UI.imagePreview ? '<p><img class="pd-preview" alt="معاينة صورة الفاتورة — بلا قراءة OCR" src="' + esc(UI.imagePreview) + '"></p>' : '') +
      '<label class="pd-field" style="margin-top:10px">نص الفاتورة الملصق أو المكتوب<textarea id="pdInvoiceText" placeholder="المورد: شركة النيل للتوزيع&#10;التاريخ: 2026-12-20&#10;رقم الفاتورة: 1042&#10;سكر ناعم 1 كيلو 10 38 380&#10;الإجمالي: 380">' + esc(UI.invoiceText) + '</textarea></label>' +
      '<div class="pd-row"><button type="button" class="pd-btn primary" data-pd-act="parse">حلّل النص واعمل مسودة</button>' +
      '<button type="button" class="pd-btn" data-pd-act="sample">حط نص مثال للتجربة</button></div>';
    if (drafts.length) {
      h += '<h3>المسودات المحلية (' + drafts.length + ')</h3><div class="pd-row">' + drafts.slice(0, 12).map(function (d) {
        return '<button type="button" class="pd-btn' + (draft && d.id === draft.id ? ' navy' : '') + '" data-pd-act="open-draft" data-id="' + esc(d.id) + '">' +
          esc(d.supplier || 'بدون مورد') + ' · ' + esc(d.number || d.id) + ' · ' + (d.status === 'posted' ? 'مُرحّلة ✓' : d.status === 'approved-local' ? 'معتمدة محليًا' : 'مسودة') + '</button>';
      }).join('') + '</div>';
    }
    if (draft) {
      var v = validateDraft(draft);
      var isPosted = draft.status === 'posted' || draft.posting === 'posted';
      h += '<h3>مراجعة المسودة ' + esc(draft.id) + ' <span class="pd-badge ' + (isPosted || draft.status === 'approved-local' ? 'ok' : 'warn') + '">' +
        (isPosted ? 'مُرحّلة للمخزون والحسابات ✓' + (draft.purchaseId ? ' · سجل ' + esc(draft.purchaseId) : '') : draft.status === 'approved-local' ? 'معتمدة محليًا — لسه ما اترحّلتش' : 'مسودة للمراجعة') + '</span> ' +
        '<span class="pd-badge coral">لا OCR حي</span></h3>' +
        (draft.imageName ? '<p class="pd-muted">الصورة المسجلة بالاسم: ' + esc(draft.imageName) + ' (ما اتقرأتش آليًا)</p>' : '') +
        '<div class="pd-grid">' +
        '<label>المورد<input class="pd-input" id="pdSupplier" value="' + esc(draft.supplier || '') + '"></label>' +
        '<label>التاريخ<input class="pd-input" id="pdDate" type="date" value="' + esc(draft.date || '') + '"></label>' +
        '<label>رقم الفاتورة<input class="pd-input" id="pdNumber" value="' + esc(draft.number || '') + '"></label>' +
        '<label>إجمالي الفاتورة المكتوب<input class="pd-input" id="pdTotal" type="number" step="0.01" value="' + esc(draft.total == null ? '' : draft.total) + '"></label>' +
        '<label>ضريبة<input class="pd-input" id="pdTax" type="number" step="0.01" value="' + esc(draft.tax == null ? '' : draft.tax) + '"></label>' +
        '<label>خصم<input class="pd-input" id="pdDiscount" type="number" step="0.01" value="' + esc(draft.discount == null ? '' : draft.discount) + '"></label></div>' +
        '<p class="pd-muted">المحسوب من البنود: <b>' + esc(money(v.computedTotal)) + '</b> · مطابقة QD: ' +
        esc(draft.matchSummary ? draft.matchSummary.matched + ' مطابق، ' + draft.matchSummary.suggested + ' اقتراح، ' + draft.matchSummary.unmatched + ' غير موجود' : '—') + '</p>';
      if (v.errors.length || v.warnings.length || arr(draft.warnings).length) {
        h += '<ul class="pd-list">' + v.errors.map(function (e) { return '<li><b>خطأ:</b> ' + esc(e) + '</li>'; }).join('') +
          v.warnings.concat(arr(draft.warnings)).filter(function (x, i, a) { return a.indexOf(x) === i; }).slice(0, 10)
            .map(function (w) { return '<li>تنبيه: ' + esc(w) + '</li>'; }).join('') + '</ul>';
      }
      h += '<div class="pd-tablewrap"><table class="pd-table"><thead><tr><th>البند</th><th>باركود</th><th>كمية</th><th>سعر الوحدة</th><th>إجمالي البند</th><th>مطابقة QD</th><th></th></tr></thead><tbody>' +
        arr(draft.lines).map(function (l, i) {
          return '<tr data-pd-line="' + i + '"><td><input data-pd-f="name" value="' + esc(l.name) + '" aria-label="اسم البند"></td>' +
            '<td><input data-pd-f="barcode" dir="ltr" value="' + esc(l.barcode || '') + '" aria-label="باركود البند"></td>' +
            '<td><input data-pd-f="qty" type="number" step="0.01" min="0" value="' + esc(l.qty) + '" aria-label="الكمية"></td>' +
            '<td><input data-pd-f="unitPrice" type="number" step="0.01" min="0" value="' + esc(l.unitPrice) + '" aria-label="سعر الوحدة"></td>' +
            '<td><b>' + esc(money(l.total)) + '</b>' + (l.warning ? '<br><span class="pd-badge warn">' + esc(l.warning) + '</span>' : '') + '</td>' +
            '<td>' + matchBadge(l) + '</td>' +
            '<td><button type="button" class="pd-btn danger" data-pd-act="del-line" data-i="' + i + '">حذف</button></td></tr>';
        }).join('') + '</tbody></table></div>' +
        (isPosted
          ? '<div class="pd-row"><button type="button" class="pd-btn" data-pd-act="print-draft">اطبع إيصال الفاتورة</button></div>' +
            '<p class="pd-muted">الفاتورة دي اترحّلت مرة واحدة ومقفولة للتعديل والحذف عشان ما تتكررش. مدفوع كاش ' + esc(money(draft.paid)) + ' · آجل متبقي ' + esc(money(draft.remaining)) + '.</p>'
          : '<div class="pd-grid" style="margin-top:10px">' +
            '<label>طريقة السداد عند الترحيل<select id="pdPayMode">' +
            '<option value="credit"' + (UI.payMode === 'credit' ? ' selected' : '') + '>آجل على المورد (الكل)</option>' +
            '<option value="cash"' + (UI.payMode === 'cash' ? ' selected' : '') + '>كاش من الخزنة (الكل)</option>' +
            '<option value="partial"' + (UI.payMode === 'partial' ? ' selected' : '') + '>جزء كاش والباقي آجل</option></select></label>' +
            '<label>المدفوع كاش (للجزئي)<input class="pd-input" id="pdPaidInput" type="number" step="0.01" min="0" value="' + esc(UI.paidInput) + '" placeholder="0"></label>' +
            '<label class="pd-check"><input type="checkbox" id="pdCreateMissing"' + (UI.createMissing ? ' checked' : '') + '> إنشاء الأصناف الناقصة في QD عند الترحيل (سعر بيعها = سعر الشراء لحد ما تعدّله)</label></div>' +
            '<div class="pd-row"><button type="button" class="pd-btn" data-pd-act="add-line">+ بند فاضي</button>' +
            '<button type="button" class="pd-btn navy" data-pd-act="save-draft">احفظ التعديلات وطابِق QD</button>' +
            '<button type="button" class="pd-btn" data-pd-act="approve-draft">اعتماد محلي (بلا ترحيل)</button>' +
            '<button type="button" class="pd-btn primary" data-pd-act="post-draft">رحّل للمخزون والحسابات (مرة واحدة)</button>' +
            '<button type="button" class="pd-btn" data-pd-act="print-draft">اطبع إيصال المسودة</button>' +
            '<button type="button" class="pd-btn danger" data-pd-act="delete-draft">حذف المسودة</button></div>' +
            '<p class="pd-muted">الاعتماد المحلي (بلا ترحيل) بيقفل المراجعة بس. زر «رحّل» هو اللي بيكتب فعلًا: مخزون QD يزيد، والمدفوع كاش يتخصم من الخزنة، والباقي آجل على المورد — مرة واحدة بس بصلاحية اعتماد/شراء، ولو أي خطوة فشلت بيتلغي الكل. البنود غير المربوطة بأصناف بتوقف الترحيل إلا لو فعّلت إنشاء الناقص.</p>');
    }
    h += '</section>';

    /* 2) الباركود */
    h += '<section class="pd-card"><h2>2) باركود — يدوي وبحث QD' + (sup.canScanCamera ? ' وكاميرا مدعومة' : '') + '</h2>' +
      '<p class="pd-muted">' + esc(sup.note) + '</p>' +
      '<div class="pd-row"><input class="pd-input pd-grow" id="pdBarcodeQuery" dir="ltr" inputmode="numeric" placeholder="اكتب باركود أو كود أو اسم صنف" value="' + esc(UI.barcodeQuery) + '">' +
      '<button type="button" class="pd-btn primary" data-pd-act="barcode-search">ابحث في QD</button>' +
      '<button type="button" class="pd-btn" data-pd-act="barcode-camera">' + (sup.canScanCamera ? 'امسح بالكاميرا' : 'الكاميرا غير مدعومة هنا') + '</button>' +
      '<button type="button" class="pd-btn" data-pd-act="barcode-stop">وقف الكاميرا</button></div>' +
      '<label class="pd-field">أو صورة فيها باركود (BarcodeDetector لو مدعوم)<input class="pd-input" type="file" id="pdBarcodeImage" accept="image/*"></label>' +
      '<div id="pdCamBox" style="margin-top:10px"></div>' +
      (UI.camMsg ? '<p class="pd-muted" role="status">' + esc(UI.camMsg) + '</p>' : '');
    if (UI.barcodeResult) {
      var br = UI.barcodeResult;
      h += '<p role="status"><b>' + esc(br.msg) + '</b></p>';
      var show = (br.item ? [br.item] : []).concat(arr(br.suggestions));
      if (show.length) h += show.map(function (it) {
        return '<div class="pd-check"><span class="pd-grow"><b>' + esc(it.name || it.id) + '</b><br><span class="pd-muted">' +
          esc(it.barcode || it.sku || it.code || it.id || 'بدون كود') + ' · سعر ' + esc(money(it.price)) + ' · مخزون ' + esc(num(it.stock)) + '</span></span>' +
          '<button type="button" class="pd-btn" data-pd-act="print-one-label" data-id="' + esc(it.id || it.sku || '') + '">اطبع ملصقه</button></div>';
      }).join('');
    }
    h += '</section>';

    /* 3) CSV */
    h += '<section class="pd-card"><h2>3) استيراد CSV — معاينة الأول وبعدين استيراد فعلي</h2>' +
      '<p class="pd-muted">نزّل القالب، املاه، ارفعه أو الصقه واعمل <b>معاينة وتحقق</b> الأول (المعاينة لوحدها ما بتكتبش). بعدها زر الاستيراد بيكتب الصفوف السليمة فعلًا: تحديث بالباركود/الكود لو السجل موجود وإنشاء لو جديد، والصفوف الخاطئة بتتخطى وبتتبلغ برقمها. قبل الكتابة بيتاخد snapshot وتقدر تتراجع. صف المثال في القالب لازم يتحذف وهيظهر كخطأ لو فضل. مخزون الأصناف في الملف هو الرصيد المطلق بعد الاستيراد، مش إضافة.</p>' +
      '<div class="pd-grid"><label>نوع القالب<select id="pdCsvKind">' + Object.keys(TEMPLATES).map(function (k) {
        return '<option value="' + k + '"' + (UI.csvKind === k ? ' selected' : '') + '>' + esc(TEMPLATES[k].label) + '</option>';
      }).join('') + '</select></label>' +
      '<label>ملف CSV<input class="pd-input" type="file" id="pdCsvFile" accept=".csv,text/csv"></label></div>' +
      '<p class="pd-muted">أعمدة «' + esc(TEMPLATES[UI.csvKind].label) + '»: ' + TEMPLATES[UI.csvKind].fields.map(function (f) { return esc(f.label) + (f.required ? ' *' : ''); }).join('، ') + ' (* مطلوب)</p>' +
      '<label class="pd-field">أو الصق محتوى CSV<textarea id="pdCsvText" dir="auto" placeholder="اسم الصنف,الباركود,التكلفة,سعر البيع">' + esc(UI.csvText) + '</textarea></label>' +
      '<div class="pd-row"><button type="button" class="pd-btn navy" data-pd-act="csv-template">نزّل قالب ' + esc(TEMPLATES[UI.csvKind].label) + '</button>' +
      '<button type="button" class="pd-btn" data-pd-act="csv-validate">1) تحقق وعاين الأخطاء</button>' +
      '<button type="button" class="pd-btn primary" data-pd-act="csv-import">2) استورد الصفوف السليمة فعلًا</button>' +
      (listImports().some(function (x) { return !x.rolledBack && x.hasSnapshot; })
        ? '<button type="button" class="pd-btn danger" data-pd-act="csv-rollback">تراجع عن آخر استيراد</button>' : '') +
      '</div>';
    if (UI.csvResult) {
      var cr = UI.csvResult;
      h += '<p role="status"><b>' + esc(cr.msg || '') + '</b></p>';
      if (arr(cr.errors).length) h += '<div class="pd-tablewrap"><table class="pd-table"><thead><tr><th>صف</th><th>حقل</th><th>الخطأ</th></tr></thead><tbody>' +
        cr.errors.slice(0, 40).map(function (e) { return '<tr><td>' + esc(e.row) + '</td><td>' + esc(e.field) + '</td><td>' + esc(e.msg) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      if (arr(cr.warnings).length) h += '<ul class="pd-list">' + cr.warnings.slice(0, 15).map(function (w) { return '<li>صف ' + esc(w.row) + ' · ' + esc(w.field) + ': ' + esc(w.msg) + '</li>'; }).join('') + '</ul>';
      var validRows = arr(cr.rows).filter(function (r) { return r.valid; }).slice(0, 10);
      if (validRows.length) h += '<h3>معاينة صفوف سليمة (أول ' + validRows.length + ')</h3><ul class="pd-list">' +
        validRows.map(function (r) { return '<li>صف ' + r.rowNumber + ': ' + esc(r.data.name || '') + (r.data.barcode ? ' · ' + esc(r.data.barcode) : '') + (r.data.price != null && r.data.price !== '' ? ' · سعر ' + esc(money(r.data.price)) : '') + '</li>'; }).join('') + '</ul>';
    }
    if (UI.csvImportResult) {
      var ir = UI.csvImportResult;
      h += '<p role="status"><b>' + esc(ir.msg || '') + '</b></p>';
      if (arr(ir.errors).length) h += '<div class="pd-tablewrap"><table class="pd-table"><thead><tr><th>صف متخطى</th><th>حقل</th><th>الخطأ</th></tr></thead><tbody>' +
        ir.errors.slice(0, 40).map(function (e) { return '<tr><td>' + esc(e.row) + '</td><td>' + esc(e.field) + '</td><td>' + esc(e.msg) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      if (arr(ir.details).length) h += '<ul class="pd-list">' + ir.details.slice(0, 20).map(function (x) {
        return '<li>صف ' + x.row + ': ' + (x.action === 'created' ? 'اتنشأ' : 'اتحدّث') + ' «' + esc(x.name) + '» (' + esc(x.id) + ')</li>';
      }).join('') + '</ul>';
    }
    var lastImports = listImports().slice(0, 3);
    if (lastImports.length) h += '<h3>آخر الاستيرادات</h3><ul class="pd-list">' + lastImports.map(function (x) {
      return '<li>' + esc(x.id) + ' · ' + esc(x.label) + ' · إنشاء ' + x.created + ' وتحديث ' + x.updated + ' · ' + esc(String(x.at || '').slice(0, 10)) +
        (x.rolledBack ? ' · <span class="pd-badge warn">اتتراجع عنه</span>' : x.hasSnapshot ? ' · <span class="pd-badge ok">snapshot متاح للتراجع</span>' : ' · <span class="pd-badge bad">snapshot مش متاح</span>') + '</li>';
    }).join('') + '</ul><p class="pd-muted">التراجع بيستعيد مجموعة البيانات كلها زي ما كانت قبل الاستيراد، فأي تعديل عليها بعد الاستيراد هيتلغي.</p>';
    h += '</section>';

    /* 4) الملصقات والإيصالات */
    var labelItems = items.filter(function (it) {
      return !UI.labelQuery || norm(it.name).indexOf(norm(UI.labelQuery)) >= 0 || refsOf(it).some(function (r) { return r.indexOf(UI.labelQuery.toLowerCase()) >= 0; });
    }).slice(0, 60);
    h += '<section class="pd-card"><h2>4) طباعة ملصقات أسعار وإيصالات</h2>' +
      '<p class="pd-muted">الملصق فيه السعر والكود مكتوب نصيًا تحت خطوط شكلية — مش وعد مسح بأي قارئ؛ لو ما اتقراش اكتب الكود يدويًا. الطباعة في نافذة HTML منفصلة وكل النصوص متعقّمة (escape).</p>' +
      '<div class="pd-grid"><label>ابحث في أصناف QD<input class="pd-input" id="pdLabelQuery" value="' + esc(UI.labelQuery) + '" placeholder="اسم أو باركود"></label>' +
      '<label>نسخ لكل ملصق<input class="pd-input" id="pdCopies" type="number" min="1" max="50" value="' + esc(UI.copies) + '"></label></div>' +
      '<div class="pd-row"><button type="button" class="pd-btn" data-pd-act="label-filter">صفّي الأصناف</button>' +
      '<button type="button" class="pd-btn primary" data-pd-act="print-labels">اطبع ملصقات المحدد</button>' +
      (draft ? '<button type="button" class="pd-btn navy" data-pd-act="print-draft">اطبع إيصال المسودة الحالية</button>' : '') + '</div>';
    if (!items.length) h += '<p class="pd-muted">مفيش أصناف في QD لسه؛ ضيف أصناف من شاشة المخزون الأول وبعدين ارجع للملصقات.</p>';
    else if (!labelItems.length) h += '<p class="pd-muted">مفيش صنف مطابق لبحث الملصقات.</p>';
    else h += labelItems.map(function (it) {
      var id = String(it.id || it.sku || it.barcode || it.name);
      return '<label class="pd-check"><input type="checkbox" data-pd-label="' + esc(id) + '"' + (UI.selectedLabels[id] ? ' checked' : '') + '>' +
        '<span class="pd-grow"><b>' + esc(it.name || id) + '</b><br><span class="pd-muted">' + esc(it.barcode || it.sku || it.code || it.id || 'بدون كود') +
        ' · ' + esc(money(it.price)) + ' · مخزون ' + esc(num(it.stock)) + '</span></span></label>';
    }).join('') + (items.length > 60 ? '<p class="pd-muted">معروض أول 60 صنف مطابق؛ صفّي بالبحث عشان توصل لباقي الأصناف.</p>' : '');
    h += '<h3>حالة الميزات بصراحة</h3><ul class="pd-list">' + FEATURES.map(function (f) {
      return '<li>' + esc(f.title) + ' — <span class="pd-badge ' + (f.status === 'شغالة محليًا' ? 'ok' : f.status === 'محاكاة موسومة' ? 'warn' : 'bad') + '">' + esc(f.status) + '</span></li>';
    }).join('') + '</ul></section>';
    return h;
  }
  function view() { return '<div id="powerDocsHub" class="pd-wrap" dir="rtl">' + innerHtml() + '</div>'; }
  function rerender() { var r = typeof document !== 'undefined' && document.getElementById('powerDocsHub'); if (r) { r.innerHTML = innerHtml(); bind(); } }
  function flash(msg, kind) { UI.flash = msg || ''; UI.flashKind = kind || 'ok'; rerender(); }
  function val(id) { var e = typeof document !== 'undefined' && document.getElementById(id); return e ? e.value : ''; }
  function capture() {
    if (typeof document === 'undefined') return;
    if (document.getElementById('pdInvoiceText')) UI.invoiceText = val('pdInvoiceText');
    if (document.getElementById('pdImageName')) UI.imageName = val('pdImageName');
    if (document.getElementById('pdBarcodeQuery')) UI.barcodeQuery = val('pdBarcodeQuery');
    if (document.getElementById('pdCsvText')) UI.csvText = val('pdCsvText');
    if (document.getElementById('pdCsvKind')) UI.csvKind = val('pdCsvKind');
    if (document.getElementById('pdPayMode')) UI.payMode = val('pdPayMode');
    if (document.getElementById('pdPaidInput')) UI.paidInput = val('pdPaidInput');
    var cm = document.getElementById('pdCreateMissing'); if (cm) UI.createMissing = !!cm.checked;
    if (document.getElementById('pdLabelQuery')) UI.labelQuery = val('pdLabelQuery');
    if (document.getElementById('pdCopies')) UI.copies = Math.max(1, Math.min(50, num(val('pdCopies'), 1)));
  }
  function readDraftForm(extraLines) {
    var draft = currentDraft(); if (!draft) return null;
    var lines = extraLines;
    if (!lines) {
      lines = [];
      document.querySelectorAll('#powerDocsHub [data-pd-line]').forEach(function (tr) {
        var get = function (f) { var i = tr.querySelector('[data-pd-f="' + f + '"]'); return i ? i.value : ''; };
        var qty = num(get('qty')), unit = num(get('unitPrice'));
        lines.push({ name: get('name'), barcode: get('barcode'), qty: qty, unitPrice: unit, total: r2(qty * unit) });
      });
    }
    return updateDraft(draft.id, {
      supplier: val('pdSupplier'), date: val('pdDate'), number: val('pdNumber'),
      total: val('pdTotal'), tax: val('pdTax'), discount: val('pdDiscount'), lines: lines
    }, { items: dataItems() });
  }
  function stopCamera(msg) {
    camSeq++; /* إبطال أي getUserMedia/play/detect لسه معلّق من المحاولة دي */
    if (camTimer) { clearInterval(camTimer); camTimer = null; }
    if (camStream) { try { camStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} camStream = null; }
    if (typeof document !== 'undefined') {
      var v = document.getElementById('pdCamVideo');
      if (v) { try { v.srcObject = null; } catch (e2) {} }
      var box = document.getElementById('pdCamBox');
      if (box) box.innerHTML = '';
    }
    if (msg) { UI.camMsg = msg; rerender(); }
  }
  function startCamera() {
    var sup = barcodeSupport();
    if (!sup.canScanCamera) { UI.camMsg = sup.note; flash(sup.note, 'err'); return; }
    stopCamera(); /* أي محاولة سابقة (شغالة أو معلّقة) تتقفل قبل فتح جديد */
    var gen = acctGen, seq = ++camSeq;
    function stale() { return gen !== acctGen || seq !== camSeq; }
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (stream) {
      if (stale()) { try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} return; }
      camStream = stream;
      var box = document.getElementById('pdCamBox');
      if (!box) { stopCamera(); return; }
      box.innerHTML = '<video class="pd-video" id="pdCamVideo" playsinline muted></video><p class="pd-muted">وجّه الكاميرا للباركود… أو دوس «وقف الكاميرا» واكتبه يدويًا.</p>';
      var video = document.getElementById('pdCamVideo');
      video.srcObject = stream;
      return Promise.resolve(video.play()).then(function () {
        /* play رد بعد تبديل/إيقاف: ما يتركّبش مؤقت قراءة على حساب جديد،
           والـstream أصلًا اتوقف في stopCamera بتاعة التبديل/الإيقاف
           (ولو لسه هو الحالي لأي سبب، stopCamera تقفله هنا). */
        if (stale()) { if (camStream === stream) stopCamera(); return; }
        var tries = 0;
        var timer = setInterval(function () {
          if (stale()) { clearInterval(timer); if (camTimer === timer) camTimer = null; return; }
          tries++;
          detectBarcode(video).then(function (res) {
            if (stale()) return; /* نتيجة محاولة قديمة: صفر كتابة/رسالة/إيقاف لكاميرا الحساب الجديد */
            if (res.ok && res.code) {
              stopCamera();
              UI.barcodeQuery = res.code;
              UI.barcodeResult = lookupBarcode(res.code, dataItems());
              UI.camMsg = res.msg;
              flash(UI.barcodeResult.msg, UI.barcodeResult.found ? 'ok' : 'err');
            } else if (tries > 80) stopCamera('ما اتقراش باركود خلال المحاولة؛ جرّب إضاءة أقرب أو اكتبه يدويًا.');
          });
        }, 300);
        camTimer = timer;
      });
    }).catch(function (e) {
      if (stale()) return; /* رفض/إلغاء بعد التبديل/الإيقاف صامت على شاشة الجديد */
      stopCamera();
      UI.camMsg = 'الكاميرا اترفضت أو مش متاحة: ' + (e.message || e) + ' — الإدخال اليدوي شغال.';
      flash(UI.camMsg, 'err');
    });
  }
  function onClick(ev) {
    var btn = ev.target.closest && ev.target.closest('[data-pd-act]');
    if (!btn) return;
    capture();
    var act = btn.getAttribute('data-pd-act');
    try {
      if (act === 'sample') {
        UI.invoiceText = 'فاتورة شراء\nالمورد: شركة النيل للتوزيع\nالتاريخ: 2026-12-20\nرقم الفاتورة: 1042\nسكر ناعم 1 كيلو 10 38 380\nزيت عافية 2 لتر × 5 @ 145 = 725\nالإجمالي: 1105';
        flash('ده نص مثال للتجربة بس — بدّله بنص فاتورتك الحقيقي قبل أي اعتماد.');
      } else if (act === 'parse') {
        if (!UI.invoiceText.trim()) { flash('الصق نص الفاتورة أو اكتبه الأول. الصورة لوحدها مش هتتقرأ — لا OCR حي.', 'err'); return; }
        var made = createDraft({ text: UI.invoiceText, imageName: UI.imageName }, { items: dataItems() });
        UI.draftId = made.draft.id;
        flash('اتعملت مسودة محلية فيها ' + made.draft.lines.length + ' بند. راجع المورد والبنود والإجمالي وعدّل قبل الاعتماد — لسه ما اترحّلش حاجة.');
      } else if (act === 'open-draft') { UI.draftId = btn.getAttribute('data-id'); flash(''); }
      else if (act === 'add-line') {
        var d0 = currentDraft(); if (!d0) return;
        var lines0 = arr(d0.lines).concat([{ name: '', qty: 1, unitPrice: 0, total: 0, barcode: '' }]);
        var r0 = readDraftForm(lines0); flash(r0 && r0.ok ? 'اتضاف بند فاضي؛ اكتب اسمه وكميته وسعره واحفظ.' : 'ما اتضافش البند.', r0 && r0.ok ? 'ok' : 'err');
      } else if (act === 'del-line') {
        var d1 = currentDraft(); if (!d1) return;
        var idx = +btn.getAttribute('data-i');
        var kept = [];
        document.querySelectorAll('#powerDocsHub [data-pd-line]').forEach(function (tr, i) {
          if (i === idx) return;
          var get = function (f) { var inp = tr.querySelector('[data-pd-f="' + f + '"]'); return inp ? inp.value : ''; };
          kept.push({ name: get('name'), barcode: get('barcode'), qty: num(get('qty')), unitPrice: num(get('unitPrice')), total: r2(num(get('qty')) * num(get('unitPrice'))) });
        });
        var r1 = readDraftForm(kept); flash(r1 && r1.ok ? 'اتحذف البند من المسودة.' : 'ما اتحذفش البند.', r1 && r1.ok ? 'ok' : 'err');
      } else if (act === 'save-draft') {
        var rs = readDraftForm();
        flash(rs && rs.ok ? 'اتحفظت تعديلات المسودة واتطابقت مع QD. المحسوب: ' + money(rs.validation.computedTotal) : (rs && rs.msg) || 'الحفظ فشل.', rs && rs.ok ? 'ok' : 'err');
      } else if (act === 'approve-draft') {
        var saved = readDraftForm(); if (!saved || !saved.ok) { flash('احفظ/صلّح المسودة الأول.', 'err'); return; }
        var ap = approveDraft(saved.draft.id, {});
        if (!ap.ok && ap.needConfirm && root.confirm && root.confirm(ap.msg + '\n\nتعتمد محليًا رغم الفرق؟')) ap = approveDraft(saved.draft.id, { force: true });
        flash(ap.ok ? ap.msg : ap.msg, ap.ok ? 'ok' : 'err');
      } else if (act === 'post-draft') {
        var cur = currentDraft(); if (!cur) { flash('مفيش مسودة للترحيل.', 'err'); return; }
        if (cur.status !== 'posted' && cur.status !== 'approved-local') {
          var sv = readDraftForm(); if (!sv || !sv.ok) { flash((sv && sv.msg) || 'احفظ/صلّح المسودة الأول.', 'err'); return; }
          var ap2 = approveDraft(sv.draft.id, {});
          if (!ap2.ok && ap2.needConfirm && root.confirm && root.confirm(ap2.msg + '\n\nتعتمد وترحّل رغم الفرق؟')) ap2 = approveDraft(sv.draft.id, { force: true });
          if (!ap2.ok) { flash(ap2.msg, 'err'); return; }
          cur = ap2.draft;
        }
        var vpost = validateDraft(cur);
        var totPost = cur.total == null ? vpost.computedTotal : num(cur.total);
        var paidPost = UI.payMode === 'cash' ? totPost : UI.payMode === 'partial' ? num(UI.paidInput) : 0;
        var summary = 'ترحيل فاتورة «' + (cur.supplier || 'بدون مورد') + '» رقم ' + (cur.number || cur.id) +
          ' بإجمالي ' + money(totPost) + ':\n• المخزون هيزيد بـ' + arr(cur.lines).length + ' بند' +
          (paidPost > 0 ? '\n• كاش ' + money(paidPost) + ' هيتخصم من الخزنة' : '') +
          (totPost - paidPost > 0 ? '\n• آجل ' + money(totPost - paidPost) + ' هيتسجل على المورد' : '') +
          (UI.createMissing ? '\n• الأصناف الناقصة هتتنشأ في QD' : '') +
          '\nالترحيل بيحصل مرة واحدة ومش هيتكرر. أكّد؟';
        if (root.confirm && !root.confirm(summary)) { flash('اتلغى الترحيل قبل أي كتابة. المسودة معتمدة زي ما هي.'); return; }
        var postOpts = { payment: UI.payMode === 'cash' ? 'cash' : 'credit',
          paid: UI.payMode === 'partial' ? paidPost : undefined, createMissing: UI.createMissing };
        var posted = postDraft(cur.id, postOpts);
        if (!posted.ok && (posted.needConfirm || posted.duplicateInvoice) && root.confirm && root.confirm(posted.msg + '\n\nترحّل صراحة رغم كده؟')) {
          postOpts.force = true; postOpts.forceDuplicate = true;
          posted = postDraft(cur.id, postOpts);
        }
        flash(posted.msg, posted.ok ? 'ok' : 'err');
      } else if (act === 'delete-draft') {
        var dd = currentDraft(); if (!dd) return;
        if (root.confirm && !root.confirm('تحذف المسودة المحلية دي؟')) return;
        var del = deleteDraft(dd.id); UI.draftId = '';
        flash(del.msg, del.ok ? 'ok' : 'err');
      } else if (act === 'print-draft') {
        var curPrint = currentDraft();
        var saved2 = curPrint && (curPrint.status === 'posted' || curPrint.status === 'approved-local') ? null : readDraftForm();
        var dr = saved2 && saved2.draft ? saved2.draft : curPrint;
        if (!dr) { flash('مفيش مسودة للطباعة.', 'err'); return; }
        var pr = printReceipt({ title: dr.status === 'posted' ? 'إيصال فاتورة مُرحّلة' : 'إيصال مسودة فاتورة', supplier: dr.supplier, number: dr.number, date: dr.date,
          lines: dr.lines, tax: dr.tax, discount: dr.discount, total: dr.total, paid: dr.paid,
          note: dr.status === 'posted' ? 'فاتورة مُرحّلة للمخزون والحسابات' + (dr.purchaseId ? ' · سجل ' + dr.purchaseId : '') + ' — لا OCR حي.'
            : 'مسودة معتمدة محليًا أو قيد المراجعة — لا OCR حي، ولسه ما اترحّلتش مخزون/حسابات.' });
        flash(pr.msg, pr.ok ? 'ok' : 'err');
      } else if (act === 'barcode-search') {
        var q = UI.barcodeQuery.trim();
        UI.barcodeResult = /^\d[\d\s-]*$/.test(q) || q.length >= 6 && !/\s/.test(q)
          ? lookupBarcode(q, dataItems())
          : (function () { var hits = searchItems(q, dataItems()); return { found: !!hits.length, item: hits[0] ? hits[0].item : null,
              suggestions: hits.slice(1).map(function (x) { return x.item; }),
              msg: hits.length ? 'نتائج بحث QD عن «' + q + '»:' : 'مفيش صنف مطابق في QD عن «' + q + '».' }; })();
        flash(UI.barcodeResult.msg, UI.barcodeResult.found ? 'ok' : 'err');
      } else if (act === 'barcode-camera') startCamera();
      else if (act === 'barcode-stop') stopCamera('اتوقفت الكاميرا. الإدخال اليدوي شغال.');
      else if (act === 'print-one-label') {
        var id = btn.getAttribute('data-id');
        var it = dataItems().filter(function (x) { return String(x.id || x.sku || '') === String(id); })[0];
        var pl = it ? printLabels([it], { copies: UI.copies }) : { ok: false, msg: 'الصنف مش موجود.' };
        flash(pl.msg, pl.ok ? 'ok' : 'err');
      } else if (act === 'csv-template') {
        var dl = downloadTemplate(UI.csvKind);
        flash(dl.ok ? dl.msg + ' — احذف صف المثال بعد ما تملاه.' : dl.msg, dl.ok ? 'ok' : 'err');
      } else if (act === 'csv-validate') {
        if (!UI.csvText.trim()) { flash('ارفع ملف CSV أو الصق محتواه الأول.', 'err'); return; }
        var data = getData();
        var existing = UI.csvKind === 'items' ? arr(data.items) : UI.csvKind === 'customers' ? arr(data.customers)
          : UI.csvKind === 'suppliers' ? arr(data.suppliers) : arr(data.team);
        UI.csvResult = validateCsv(UI.csvKind, UI.csvText, { existing: existing });
        UI.csvPreviewText = UI.csvText; UI.csvPreviewKind = UI.csvKind; UI.csvImportResult = null;
        flash(UI.csvResult.msg + (UI.csvResult.validCount ? ' لو المعاينة تمام، دوس «استورد الصفوف السليمة فعلًا».' : ''), UI.csvResult.ok ? 'ok' : 'err');
      } else if (act === 'csv-import') {
        if (!UI.csvText.trim()) { flash('ارفع ملف CSV أو الصق محتواه الأول.', 'err'); return; }
        if (!UI.csvResult || UI.csvPreviewText !== UI.csvText || UI.csvPreviewKind !== UI.csvKind) {
          flash('اعمل «تحقق وعاين الأخطاء» على نفس الملف الأول، وبعدين استورد. الاستيراد من غير معاينة ممنوع هنا.', 'err'); return;
        }
        var cr2 = UI.csvResult;
        if (root.confirm && !root.confirm('استيراد «' + TEMPLATES[UI.csvKind].label + '» فعلًا؟\n• ' + cr2.validCount + ' صف سليم هيتكتب (تحديث بالباركود/الكود أو إنشاء جديد)' +
          (cr2.invalidCount ? '\n• ' + cr2.invalidCount + ' صف خاطئ هيتخطى ويتبلغ برقمه' : '') +
          '\n• هيتاخد snapshot قبل الكتابة وتقدر تتراجع. أكّد؟')) { flash('اتلغى الاستيراد قبل أي كتابة.'); return; }
        var impRes = importCsv(UI.csvKind, UI.csvText, {});
        if (impRes.ok && impRes.duplicate && root.confirm && root.confirm(impRes.msg + '\n\nتعيد استيراد نفس الملف صراحة؟')) {
          impRes = importCsv(UI.csvKind, UI.csvText, { force: true });
        }
        UI.csvImportResult = impRes;
        flash(impRes.msg, impRes.ok ? 'ok' : 'err');
      } else if (act === 'csv-rollback') {
        var lastImp = listImports().filter(function (x) { return !x.rolledBack && x.hasSnapshot; })[0];
        if (!lastImp) { flash('مفيش استيراد متاح للتراجع عنه.', 'err'); return; }
        if (root.confirm && !root.confirm('التراجع عن استيراد «' + lastImp.label + '» (' + lastImp.id + ') هيرجّع المجموعة كلها زي ما كانت قبل الاستيراد، وأي تعديل عليها بعده هيتلغي. أكّد؟')) return;
        var rb = rollbackImport(lastImp.id, {});
        UI.csvImportResult = rb; UI.csvResult = null; UI.csvPreviewText = '';
        flash(rb.msg, rb.ok ? 'ok' : 'err');
      } else if (act === 'label-filter') flash('');
      else if (act === 'print-labels') {
        var chosen = dataItems().filter(function (it) { return UI.selectedLabels[String(it.id || it.sku || it.barcode || it.name)]; });
        if (!chosen.length) { flash('علّم على صنف واحد على الأقل لطباعة ملصقه.', 'err'); return; }
        var pp = printLabels(chosen, { copies: UI.copies });
        flash(pp.ok ? pp.msg + ' (' + chosen.length + ' صنف × ' + UI.copies + ' نسخة، باركود نصي)' : pp.msg, pp.ok ? 'ok' : 'err');
      }
    } catch (e) { flash('حصل خطأ: ' + (e.message || e), 'err'); }
  }
  function onChange(ev) {
    var t = ev.target;
    if (t.hasAttribute && t.hasAttribute('data-pd-label')) { UI.selectedLabels[t.getAttribute('data-pd-label')] = !!t.checked; return; }
    capture();
    if (t.id === 'pdCsvKind') { UI.csvKind = t.value; UI.csvResult = null; UI.csvPreviewText = ''; UI.csvImportResult = null; rerender(); return; }
    if (t.id === 'pdInvoiceImage' && t.files && t.files[0]) {
      UI.imageName = t.files[0].name;
      if (UI.imagePreview && root.URL) root.URL.revokeObjectURL(UI.imagePreview);
      UI.imagePreview = root.URL && root.URL.createObjectURL ? root.URL.createObjectURL(t.files[0]) : '';
      flash('اتسجل اسم الصورة «' + UI.imageName + '» للمعاينة بس. لا OCR حي — الصق نص الفاتورة أو اكتبه تحت.');
      return;
    }
    if (t.id === 'pdBarcodeImage' && t.files && t.files[0]) {
      var file = t.files[0], sup = barcodeSupport();
      if (!sup.detector) { UI.camMsg = sup.note; flash(sup.note, 'err'); return; }
      var gen = acctGen;
      var done = function (source, cleanup) {
        detectBarcode(source).then(function (res) {
          if (cleanup) cleanup();
          if (gen !== acctGen) return;
          if (res.ok && res.code) { UI.barcodeQuery = res.code; UI.barcodeResult = lookupBarcode(res.code, dataItems()); }
          UI.camMsg = res.msg;
          flash(res.ok ? UI.barcodeResult.msg : res.msg, res.ok && UI.barcodeResult.found ? 'ok' : 'err');
        });
      };
      if (root.createImageBitmap) root.createImageBitmap(file).then(function (bmp) { if (gen === acctGen) done(bmp); }).catch(function (e) { if (gen === acctGen) flash('ما قدرناش نقرأ الصورة: ' + (e.message || e), 'err'); });
      else if (root.URL && typeof Image !== 'undefined') {
        var url = root.URL.createObjectURL(file), img = new Image();
        img.onload = function () { if (gen === acctGen) done(img, function () { root.URL.revokeObjectURL(url); }); else root.URL.revokeObjectURL(url); };
        img.onerror = function () { root.URL.revokeObjectURL(url); if (gen === acctGen) flash('ما قدرناش نقرأ الصورة؛ اكتب الباركود يدويًا.', 'err'); };
        img.src = url;
      } else flash('قراءة صورة الباركود مش متاحة هنا؛ اكتبه يدويًا.', 'err');
      return;
    }
    if (t.id === 'pdCsvFile' && t.files && t.files[0]) {
      var f = t.files[0], genCsv = acctGen;
      if (f.text) f.text().then(function (txt) { if (genCsv !== acctGen) return; UI.csvText = txt; flash('اتقرأ ملف «' + f.name + '» محليًا. دوس «تحقق وعاين الأخطاء» — لسه ما اتكتبش حاجة.'); })
        .catch(function (e) { if (genCsv === acctGen) flash('قراءة الملف فشلت: ' + (e.message || e), 'err'); });
      else {
        var fr = new FileReader();
        fr.onload = function () { if (genCsv !== acctGen) return; UI.csvText = String(fr.result || ''); flash('اتقرأ ملف «' + f.name + '» محليًا. دوس «تحقق وعاين الأخطاء».'); };
        fr.onerror = function () { if (genCsv === acctGen) flash('قراءة الملف فشلت؛ الصق محتوى CSV يدويًا.', 'err'); };
        fr.readAsText(f, 'utf-8');
      }
    }
  }
  function bind() {
    if (typeof document === 'undefined') return;
    var r = document.getElementById('powerDocsHub');
    var crumb = document.getElementById('crumb');
    if (r && crumb) crumb.innerHTML = '<span>قرار</span> / <b>فواتير وملصقات</b>';
    if (!r || r.dataset.pdBound) return;
    r.dataset.pdBound = '1';
    r.addEventListener('click', onClick);
    r.addEventListener('change', onChange);
  }
  /* تبديل حساب: تصفير كل حالة الذاكرة فورًا (المخزن اتبدّل قبل الحدث، فأي
     قراءة هنا من حساب B وأي كتابة ممنوعة أثناء التصفير). snapshots الرام
     بتتمسح كلها: استرجاعها كان مقيدًا بنفس id الاستيراد في مخزن B، لكن
     الاحتفاظ بنسخة مجموعة A في الرام تسريب بلا حد. الشاشة المفتوحة بتتمسح
     مدخلاتها (نص فاتورة/CSV/مسودة لصق لم تُرسل) ثم يُعاد رسمها فارغة
     الذاكرة من B، ولو فشل الرسم تتفرّغ بدل عرض محتوى A تحت B. */
  function resetAccountMemory() {
    acctGen++;
    if (UI.imagePreview && root.URL && root.URL.revokeObjectURL) {
      try { root.URL.revokeObjectURL(UI.imagePreview); } catch (e) {}
    }
    UI.flash = ''; UI.flashKind = 'ok';
    UI.invoiceText = ''; UI.imageName = ''; UI.imagePreview = ''; UI.draftId = '';
    UI.payMode = 'credit'; UI.paidInput = ''; UI.createMissing = false;
    UI.barcodeQuery = ''; UI.barcodeResult = null; UI.camMsg = '';
    UI.csvKind = 'items'; UI.csvText = ''; UI.csvResult = null;
    UI.csvPreviewText = ''; UI.csvPreviewKind = ''; UI.csvImportResult = null;
    UI.labelQuery = ''; UI.selectedLabels = {}; UI.copies = 1;
    memorySnapshots = {};
    stopCamera();
    if (typeof document !== 'undefined') {
      var hub = null;
      try { hub = document.getElementById('powerDocsHub'); } catch (e) {}
      if (hub) {
        try {
          if (hub.querySelectorAll) hub.querySelectorAll('input, textarea, select').forEach(function (el) {
            if (el.type === 'checkbox' || el.type === 'radio') el.checked = false;
            else el.value = '';
          });
        } catch (e) {}
        try { rerender(); }
        catch (e) { try { hub.innerHTML = ''; } catch (e2) {} }
      }
    }
    return { ok: true };
  }
  try {
    if (root && typeof root.addEventListener === 'function') {
      root.addEventListener('qarar:account', resetAccountMemory);
    }
  } catch (e) {}
  var registered = false;
  function register() {
    if (registered) return true;
    if (root.QShell && root.QShell.registerScreen) {
      registered = root.QShell.registerScreen('power-docs', { label: 'فواتير وملصقات', group: 'أدوات', icon: 'doc',
        render: function () { setTimeout(bind, 0); return view(); } }) !== false;
      return registered;
    }
    return false;
  }
  function boot() {
    if (!register()) { setTimeout(register, 400); setTimeout(register, 1500); }
  }
  var api = {
    FEATURES: FEATURES, OCR_NOTICE: OCR_NOTICE, TEMPLATES: TEMPLATES,
    parseInvoiceText: parseInvoiceText, parseItemLine: parseItemLine, parseDateText: parseDateText,
    matchItem: matchItem, matchLines: matchLines,
    createDraft: createDraft, listDrafts: listDrafts, getDraft: getDraft, updateDraft: updateDraft,
    approveDraft: approveDraft, deleteDraft: deleteDraft, validateDraft: validateDraft,
    postDraft: postDraft, canPost: canPost, canImport: canImport, listAudit: listAudit,
    barcodeSupport: barcodeSupport, detectBarcode: detectBarcode, lookupBarcode: lookupBarcode, searchItems: searchItems,
    templateCsv: templateCsv, parseCsv: parseCsv, validateCsv: validateCsv,
    importCsv: importCsv, rollbackImport: rollbackImport, listImports: listImports, fingerprintCsv: fingerprintCsv,
    downloadTemplate: downloadTemplate, downloadText: downloadText,
    buildLabelsHtml: buildLabelsHtml, buildReceiptHtml: buildReceiptHtml,
    openPrint: openPrint, printLabels: printLabels, printReceipt: printReceipt,
    loadState: loadState, saveState: saveState, view: view, bind: bind, register: register,
    esc: esc, _setStorage: _setStorage, _ui: UI, _resetAccountMemory: resetAccountMemory
  };
  root.QPowerDocs = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
