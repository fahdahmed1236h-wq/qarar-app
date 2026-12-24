/* QARAR 2 — «كاشير سريع» نسخة برو: شبكة أصناف، سلة على الجنب، باركود بالكاميرا أو قارئ باركود،
   اختصارات كيبورد، ومنع البيع بأكثر من المخزون.
   ملف واحد بيركب على مسار «كاشير سريع» الموجود في القائمة، من غير لمس أي ملف تاني في الريبو.

   بيعتمد على الطبقات الموجودة زي ما هي:
   QD (البيانات) · QStore.kv (التخزين) · QUI (النوافذ والتوست) · QSec (هوية اللي بيبيع) ·
   QAr/QDay (التواريخ) · QItems/QRetail (الأصناف والبيع وخصم المخزون) · QShop (بيانات المحل والإيصال).
   سطر التركيب:  <script src="js__pos-pro.js?v=1"></script>  بعد js__shell.js */
(function () {
  'use strict';

  var CARTKEY = 'pos.cart.v1';
  var STYLEID = 'qposCSS';

  /* ============================ 1) أدوات ============================ */
  function num(v) {
    var s = String(v == null ? '' : v).replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    var n = Number(s.replace(/[^\d.-]/g, ''));
    return isFinite(n) ? n : 0;
  }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  /* الجنيه: من غير كسور لو الرقم صحيح، وبقروش لو فيه كسر — والاتجاه محمي بالعزل */
  function money(n) {
    var v = Number(n) || 0, a = Math.abs(v), s;
    s = (a - Math.floor(a) < 0.004) ? fmt(a) : a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return '\u2066' + (v < 0 ? '-' : '') + s + '\u2069 ج';
  }
  function plain(n) {
    var v = Number(n) || 0, a = Math.abs(v), s;
    s = (a - Math.floor(a) < 0.004) ? fmt(a) : a.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return (v < 0 ? '-' : '') + s;
  }
  function qtyTxt(q) { var n = Number(q) || 0; return (n - Math.round(n) < 0.004) ? fmt(Math.round(n)) : String(Math.round(n * 1000) / 1000); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function $id(id) { return document.getElementById(id); }
  /* تطبيع عربي للبحث: همزات و تاء مربوطة و تشكيل — عشان «ارز» تلاقي «أرز» */
  function norm(s) {
    return String(s == null ? '' : s).replace(/[\u064B-\u0652\u0640]/g, '').replace(/ة/g, 'ه')
      .replace(/[أإآ]/g, 'ا').replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function arD(iso) { try { return window.QAr ? window.QAr.date(iso) : String(iso || ''); } catch (e) { return ''; } }
  function arDT(iso) { try { return window.QAr ? window.QAr.dateTime(iso) : String(iso || ''); } catch (e) { return ''; } }
  function toast(m, ms) { try { window.QUI && window.QUI.toast(m, ms || 2200); } catch (e) {} }
  function dayKey() { try { return window.QDay.iso(); } catch (e) { return ''; } }
  function meName() { try { return (window.QSec && window.QSec.me) ? (window.QSec.me().name || '') : ''; } catch (e) { return ''; } }
  function shop() {
    var d = { name: 'المحل', phone: '', taxNo: '', address: '', footer: 'شكرًا لزيارتكم', returnDays: 14 };
    try { if (window.QShop && window.QShop.get) { var s = window.QShop.get() || {}; for (var k in d) if (s[k] != null && s[k] !== '') d[k] = s[k]; } } catch (e) {}
    return d;
  }

  /* ============================ 2) الحالة ============================ */
  var cart = [];                 /* {sku,name,price,qty,disc,stock} — disc خصم على السطر كله */
  var state = {
    q: '', cat: '', method: 'كاش', client: 'عميل نقدي',
    paid: '', last: null, undo: null, busy: false, open: false
  };

  /* ============================ 3) الكتالوج ============================ */
  function itemLabel(x) {
    var v = (x && x.variant) || {}, p = [String((x && x.name) || '')];
    if (v.size) p.push(v.size);
    if (v.color) p.push(v.color);
    return p.join(' — ');
  }
  function catalog() {
    var out = [];
    try {
      var D = (window.QD && window.QD.load) ? window.QD.load() : null;
      var arr = (D && D.items) || [];
      arr.forEach(function (x) {
        if (!x) return;
        var sku = String(x.sku || x.id || '');
        if (!sku) return;
        out.push({
          sku: sku, name: String(x.name || ''), label: itemLabel(x),
          cat: String(x.cat || 'بدون قسم').trim() || 'بدون قسم',
          stock: num(x.stock),
          price: num(x.priceRetail != null ? x.priceRetail : x.price),
          unit: String(x.unit || 'قطعة'),
          barcode: String(x.barcode || ''),
          img: String(x.img || x.image || x.photo || '')
        });
      });
    } catch (e) {}
    return out;
  }
  function bySku(sku) {
    var l = catalog().filter(function (x) { return x.sku === sku; });
    return l.length ? l[0] : null;
  }
  function categories(list) {
    var m = {}, out = [];
    list.forEach(function (x) { m[x.cat] = (m[x.cat] || 0) + 1; });
    out = Object.keys(m).sort(function (a, b) { return m[b] - m[a] || a.localeCompare(b, 'ar'); });
    return out;
  }

  /* ============================ 4) الأيقونات (SVG مدمج — مفيش خطوط ولا مكتبات) ============================ */
  var ICON_PATHS = {
    cup: ['M7 8h10v8a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3z', 'M17 10h1.4a2.4 2.4 0 0 1 0 4.8H17'],
    bottle: ['M10 3h4v3.4l1.4 2.4V19a2 2 0 0 1-2 2h-2.8a2 2 0 0 1-2-2V8.8L10 6.4z', 'M8.6 12h6.8'],
    carton: ['M8 3h8l1.5 3.5V21H6.5V6.5z', 'M6.5 9h11'],
    loaf: ['M4 13c0-3.3 2.7-6 6-6h4c3.3 0 6 2.7 6 6s-2.7 6-6 6H10c-3.3 0-6-2.7-6-6z', 'M8.5 10l7 4.5'],
    can: ['M7.5 7h9v11a2.5 2.5 0 0 1-2.5 2.5h-4A2.5 2.5 0 0 1 7.5 18z', 'M7.5 7c0-1.4 2-2.5 4.5-2.5S16.5 5.6 16.5 7'],
    spray: ['M9.5 9h5.5v11H9.5z', 'M12 9V6.5h3', 'M6 5.5l2.4.8M6 8l2.4-.8'],
    pump: ['M9.5 9h5v11h-5z', 'M11 9V5.5h3.4', 'M12.6 5.5V3.5'],
    bar: ['M6.5 9h11v6h-11z', 'M6.5 9L4 6.5v11L6.5 15M17.5 9L20 6.5v11L17.5 15'],
    sack: ['M5.2 9.4h13.6l-1.5 10.1a2 2 0 0 1-2 1.5H8.7a2 2 0 0 1-2-1.5z', 'M7.6 9.4L6.3 6h11.4l-1.3 3.4', 'M9.4 13.2h5.2'],
    leaf: ['M20 4C10 4 4 9 4 15a5 5 0 0 0 5 5c6 0 11-6 11-16z', 'M5 19c3-5 6-7 10-9'],
    pill: ['M8.5 15.5a4 4 0 0 1 0-5.7l1.3-1.3a4 4 0 0 1 5.7 5.7l-1.3 1.3a4 4 0 0 1-5.7 0z', 'M9.5 9.5l5 5'],
    shirt: ['M8 4l4 2 4-2 4 4-3 2.5V20H7V10.5L4 8z'],
    shoe: ['M4 16.5h16V19H4z', 'M4 16.5c0-2.2 1.2-3.5 3.2-3.5 2.2 0 3 2 6 2s3.8-2 6.8-2'],
    phone: ['M8 3.5h8V21H8z', 'M11 18.5h2'],
    tool: ['M14.5 4.5a4 4 0 0 1 5 5L11.5 17.5 7 19l1.5-4.5z', 'M13.5 6l4.5 4.5'],
    box: ['M3 8l9-5 9 5v8l-9 5-9-5z', 'M3 8l9 5 9-5M12 13v8'],
    tag: ['M20 12.5l-7.5 7.5L3 10.5V3h7.5z', 'M7 7h.01']
  };
  /* الترتيب مهم: الأخص قبل الأعم */
  var ICON_MAP = [
    [/لبن|حليب|زبادي|عصير/, 'carton'],
    [/مياه|زجاجه|معدنيه|زيت/, 'bottle'],
    [/قهوه|نسكافيه|شاي|كركديه|كولا|غازيه|ريد ?بل|مشروب/, 'cup'],
    [/خبز|فينو|توست|مخبوز|كيك|بقسماط/, 'loaf'],
    [/تونة|فول|صلصه|معلب|كونسيرف|مخلل/, 'can'],
    [/منظف|كلور|صابون سائل|معطر|مبيد|مسحوق/, 'spray'],
    [/شامبو|عنايه|معجون|كريم|صابون|غسول|مزيل/, 'pump'],
    [/شيكولات|بسكوت|حلويات|شيبسي|سناكس|لبان|مربي|عسل/, 'bar'],
    [/ارز|مكرونه|دقيق|سكر|ملح|عدس|فاصوليا|لوبيا|شوفان|مكسرات|تمر|طحينه|زيت/, 'sack'],
    [/خضار|فاكه|طماطم|بطاطس|بصل|ليمون|تفاح|موز|برتق/, 'leaf'],
    [/دوا|دواء|فيتامين|مرهم|شراب|كبسول/, 'pill'],
    [/قميص|تيشيرت|بنطلون|ملابس|فستان|جاكيت|حجاب/, 'shirt'],
    [/حذاء|جزمة|شبشب|كوتشي/, 'shoe'],
    [/موبايل|شاحن|كابل|سماعه|هيدفون|بطاريه/, 'phone'],
    [/ادوات|مفك|شاكوش|مسامير|سلك|لمبه|مفتاح/, 'tool'],
    [/لعبه|بلون|كوره/, 'box']
  ];
  function iconKey(x) {
    var nm = norm((x && x.name) || ''), ct = norm((x && x.cat) || ''), i;
    for (i = 0; i < ICON_MAP.length; i++) if (ICON_MAP[i][0].test(nm)) return ICON_MAP[i][1];
    for (i = 0; i < ICON_MAP.length; i++) if (ICON_MAP[i][0].test(ct)) return ICON_MAP[i][1];
    return 'tag';
  }
  function iconSVG(key, size) {
    var paths = ICON_PATHS[key] || ICON_PATHS.tag, s = size || 20, out = '';
    for (var i = 0; i < paths.length; i++) out += '<path d="' + paths[i] + '"/>';
    return '<svg viewBox="0 0 24 24" width="' + s + '" height="' + s + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + out + '</svg>';
  }
  function hueOf(s) {
    var h = 0, t = String(s || '');
    for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) % 360;
    return h;
  }

  /* ============================ 5) حفظ السلة ============================ */
  function saveCart() {
    try {
      window.QStore.setKv(CARTKEY, {
        day: dayKey(), client: state.client, method: state.method,
        lines: cart.map(function (l) { return { sku: l.sku, name: l.name, price: l.price, qty: l.qty, disc: l.disc }; })
      });
    } catch (e) {}
  }
  function loadCart() {
    var d = null;
    try { d = window.QStore.kv(CARTKEY); } catch (e) { return; }
    if (!d || !d.lines || !d.lines.length) return;
    if (d.day !== dayKey()) return;              /* سلة يوم فات — المخزون اتغيّر، منرجعش نبيع عليها */
    var map = {};
    catalog().forEach(function (x) { map[x.sku] = x; });
    cart = d.lines.filter(function (l) { return map[l.sku]; }).map(function (l) {
      var it = map[l.sku];
      return { sku: it.sku, name: it.name, price: num(l.price != null ? l.price : it.price), qty: Math.min(num(l.qty), it.stock), disc: num(l.disc), stock: it.stock };
    }).filter(function (l) { return l.qty > 0; });
    state.client = d.client || 'عميل نقدي';
    state.method = d.method || 'كاش';
  }

  /* ============================ 6) الستايل ============================ */
  function injectCSS() {
    if (document.getElementById(STYLEID)) return;
    var st = document.createElement('style');
    st.id = STYLEID;
    st.textContent = [
      '.qpos{display:grid;grid-template-columns:minmax(0,1fr) 404px;gap:12px;align-items:start}',
      '.qpos-prod{display:flex;flex-direction:column;min-width:0}',
      '.qpos-tools{display:flex;gap:8px;align-items:center;padding:12px 12px 8px}',
      '.qpos-tools .chip{flex:0 0 auto;white-space:nowrap}',
      '.qpos-sbox{position:relative;flex:1 1 auto;min-width:0}',
      '.qpos-sbox .input{width:100%;height:44px;padding-inline-start:38px;padding-inline-end:34px;font-size:0.875rem}',
      '.qpos-sic{position:absolute;inset-inline-start:12px;top:50%;transform:translateY(-50%);width:16px;height:16px;color:var(--dim);pointer-events:none}',
      '.qpos-x{position:absolute;inset-inline-end:6px;top:50%;transform:translateY(-50%);width:26px;height:26px;border:0;border-radius:7px;background:transparent;color:var(--muted);cursor:pointer;font-size:0.8125rem;display:none}',
      '.qpos-x.on{display:block}',
      '.qpos-cats{display:flex;flex-wrap:wrap;gap:6px;padding:0 12px 10px}',
      '.qpos-cat{height:30px;padding:0 11px;border-radius:999px;border:1px solid var(--line);background:transparent;color:var(--muted);font-size:0.78125rem;font-weight:600;cursor:pointer;font-family:inherit}',
      '.qpos-cat.on{background:rgba(216,183,120,.14);border-color:rgba(216,183,120,.45);color:var(--text)}',
      '.qpos-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:8px;padding:0 12px 12px;overflow:auto;max-height:calc(100vh - 262px)}',
      '.qpos-tile{position:relative;display:flex;flex-direction:column;gap:5px;text-align:right;padding:9px;border:1px solid var(--line);border-radius:12px;background:var(--panel2);cursor:pointer;font-family:inherit;color:var(--text);min-height:112px;transition:border-color .12s,transform .08s}',
      '.qpos-tile:hover{border-color:rgba(216,183,120,.42)}',
      '.qpos-tile:active{transform:scale(.985)}',
      '.qpos-tile.out{opacity:.45;cursor:not-allowed}',
      '.qpos-ico{width:36px;height:36px;border-radius:10px;display:grid;place-items:center;line-height:1;flex:0 0 auto}',
      '.qpos-ico svg{display:block}',
      '.qpos-nm{font-size:0.78125rem;font-weight:600;line-height:1.45;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;min-height:36px}',
      '.qpos-pr{font-size:0.8125rem;font-weight:700;font-variant-numeric:tabular-nums;margin-top:auto}',
      '.qpos-st{font-size:0.65625rem;color:var(--dim)}',
      '.qpos-bdg{position:absolute;top:6px;inset-inline-end:6px;min-width:19px;height:19px;padding:0 5px;border-radius:999px;background:var(--gold2);color:#1a1206;font-size:0.65625rem;font-weight:800;display:grid;place-items:center}',
      '.qpos-empty{padding:26px 14px;text-align:center;color:var(--muted);font-size:0.8125rem;line-height:1.9}',
      '.qpos-empty b{display:block;color:var(--text);font-size:0.90625rem;margin-bottom:2px}',
      '.qpos-cart{position:sticky;top:10px;display:flex;flex-direction:column;max-height:calc(100vh - 108px);overflow:hidden}',
      '.qpos-cart .panel-head{padding:9px 12px}',
      '.qpos-cust{display:flex;gap:8px;align-items:center;padding:8px 12px;border-bottom:1px solid var(--line)}',
      '.qpos-cust label{font-size:0.71875rem;color:var(--muted);white-space:nowrap}',
      '.qpos-cust .input{height:34px;font-size:0.8125rem;min-width:0}',
      '.qpos-lines{flex:1 1 auto;overflow:auto;min-height:90px}',
      '.qpos-tbl{width:100%;border-collapse:collapse}',
      '.qpos-tbl thead th{font-size:0.65625rem;font-weight:600;color:var(--dim);text-align:right;padding:6px 4px;border-bottom:1px solid var(--line);white-space:nowrap}',
      '.qpos-tbl tbody td{padding:7px 4px;border-bottom:1px solid var(--line);font-size:0.78125rem;vertical-align:middle}',
      '.qpos-tbl .nm{font-weight:600;line-height:1.4;word-break:break-word;white-space:normal}',
      '.qpos-tbl .sub{display:block;font-size:0.65625rem;color:var(--dim);font-weight:500;margin-top:2px}',
      '.qpos-tbl .num{font-variant-numeric:tabular-nums;white-space:nowrap}',
      '.qpos-step{display:inline-flex;align-items:center;gap:2px}',
      '.qpos-step button{width:24px;height:24px;border-radius:6px;border:1px solid var(--line2);background:transparent;color:var(--text);font-size:0.875rem;line-height:1;cursor:pointer;padding:0;font-family:inherit}',
      '.qpos-step input{width:40px;height:24px;text-align:center;border:1px solid var(--line2);border-radius:6px;background:var(--bg2);color:var(--text);font-size:0.75rem;font-family:inherit;padding:0}',
      '.qpos-disc{width:56px;height:24px;text-align:center;border:1px solid var(--line2);border-radius:6px;background:var(--bg2);color:var(--text);font-size:0.75rem;font-family:inherit;padding:0}',
      '.qpos-rm{width:24px;height:24px;border:0;border-radius:6px;background:transparent;color:var(--red);cursor:pointer;font-size:0.875rem;line-height:1;padding:0}',
      '.qpos-tot{padding:9px 12px;border-top:1px solid var(--line);display:grid;gap:5px}',
      '.qpos-tot>div{display:flex;justify-content:space-between;align-items:baseline;font-size:0.78125rem;color:var(--muted)}',
      '.qpos-tot>div b{color:var(--text);font-variant-numeric:tabular-nums}',
      '.qpos-tot .grand{border-top:1px dashed var(--line2);margin-top:4px;padding-top:7px;color:var(--text);font-size:0.8125rem}',
      '.qpos-tot .grand b{font-size:1.5rem;font-weight:800;letter-spacing:-.02em;color:var(--gold2)}',
      '.qpos-paid{display:flex;gap:8px;align-items:center;padding:0 12px 8px}',
      '.qpos-paid label{font-size:0.71875rem;color:var(--muted);white-space:nowrap}',
      '.qpos-paid .input{height:34px;font-size:0.8125rem;min-width:0}',
      '.qpos-chg{font-size:0.71875rem;white-space:nowrap;color:var(--teal);font-weight:700}',
      '.qpos-chg.bad{color:var(--red)}',
      '.qpos-pay{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:0 12px 10px}',
      '.qpos-pay .btn{height:46px;font-size:0.875rem;font-weight:700;padding:0 6px}',
      '.qpos-msg{padding:0 12px 10px;font-size:0.75rem;line-height:1.7;color:var(--muted);min-height:0}',
      '.qpos-msg.bad{color:var(--red);font-weight:600}',
      '.qpos-msg.ok{color:var(--teal);font-weight:600}',
      '.qpos-done{padding:16px 14px;text-align:center}',
      '.qpos-ok{width:52px;height:52px;margin:0 auto 8px;border-radius:50%;display:grid;place-items:center;font-size:1.625rem;background:rgba(47,209,180,.14);color:var(--teal);border:1px solid rgba(47,209,180,.4)}',
      '.qpos-okttl{font-size:1.0625rem;font-weight:800}',
      '.qpos-oksub{font-size:0.71875rem;color:var(--muted);margin-top:2px;line-height:1.7}',
      '.qpos-okrows{margin:12px 0;border-top:1px dashed var(--line2);border-bottom:1px dashed var(--line2);padding:8px 0;display:grid;gap:5px}',
      '.qpos-okrows>div{display:flex;justify-content:space-between;font-size:0.78125rem;color:var(--muted)}',
      '.qpos-okrows>div b{color:var(--text);font-variant-numeric:tabular-nums}',
      '.qpos-okrows .big b{font-size:1.1875rem;color:var(--gold2)}',
      '.qpos-done .btn{height:44px;margin-top:6px}',
      '.qpos-ov,.qpos-bar,.qpos-close{display:none}',
      '@media (max-width:900px){.qpos{grid-template-columns:minmax(0,1fr) 340px}}',
      '@media (max-width:600px){',
      '.qpos{grid-template-columns:1fr;gap:10px;padding-bottom:84px}',
      '.qpos-head .actions .btn[data-go]{display:none}',
      '.qpos-grid{max-height:none;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:7px;padding-bottom:10px}',
      '.qpos-tools{padding:10px 10px 8px}',
      '.qpos-cats{padding:0 10px 9px}',
      '.qpos-cart{position:fixed;inset-inline:0;bottom:0;top:auto;max-height:88vh;border-radius:16px 16px 0 0;z-index:70;transform:translateY(103%);transition:transform .22s ease;box-shadow:0 -14px 40px rgba(0,0,0,.5);display:flex}',
      '.qpos-cart.open{transform:none}',
      '.qpos-close{display:grid;place-items:center;width:30px;height:30px;border:1px solid var(--line2);border-radius:8px;background:transparent;color:var(--text);font-size:0.875rem;cursor:pointer}',
      '.qpos-ov{display:block;position:fixed;inset:0;background:rgba(3,7,13,.62);z-index:69;opacity:0;pointer-events:none;transition:opacity .22s}',
      '.qpos-ov.on{opacity:1;pointer-events:auto}',
      '.qpos-bar{display:flex;position:fixed;inset-inline:0;bottom:0;z-index:65;align-items:center;gap:10px;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:var(--panel);border-top:1px solid var(--line);box-shadow:0 -8px 24px rgba(0,0,0,.4)}',
      '.qpos-bar-tot{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;line-height:1.3}',
      '.qpos-bar-tot span{font-size:0.6875rem;color:var(--muted)}',
      '.qpos-bar-tot b{font-size:1.3125rem;font-weight:800;color:var(--gold2);font-variant-numeric:tabular-nums}',
      '.qpos-bar .btn{height:46px;min-width:124px;flex:0 0 auto;font-size:0.90625rem;font-weight:700}',
      /* جدول السلة → كروت على الموبايل (٦٠٠px) */
      '.qpos-tbl thead{display:none}',
      '.qpos-tbl,.qpos-tbl tbody{display:block;width:auto}',
      '.qpos-tbl tr{display:grid;grid-template-columns:1fr auto;gap:7px 8px;align-items:center;border:1px solid var(--line);border-radius:12px;padding:10px 12px;margin:8px 10px;position:relative}',
      '.qpos-tbl tbody td{display:flex;align-items:center;gap:8px;border:0!important;padding:0;font-size:0.8125rem;white-space:normal}',
      '.qpos-tbl td[data-l]::before{content:attr(data-l);color:var(--dim);font-size:0.71875rem;min-width:32px}',
      '.qpos-tbl td.c-nm{grid-column:1/-1;display:block;padding-inline-end:30px;font-size:0.84375rem;font-weight:700}',
      '.qpos-tbl td.c-nm::before{content:none}',
      '.qpos-tbl td.c-nm .sub{display:block;margin-top:2px;font-weight:500}',
      '.qpos-tbl td.c-qty{grid-row:2;grid-column:1}',
      '.qpos-tbl td.c-tot{grid-row:2;grid-column:2;justify-content:flex-end;font-size:1rem}',
      '.qpos-tbl td.c-disc{grid-row:3;grid-column:1/-1}',
      '.qpos-tbl td.c-act{position:absolute;top:9px;inset-inline-end:9px;padding:0}',
      '.qpos-tbl td.c-act::before{content:none}',
      '.qpos-pay{padding:0 12px calc(12px + env(safe-area-inset-bottom))}',
      '.qpos-step input{width:52px;height:30px;font-size:0.8125rem}',
      '.qpos-step button{width:30px;height:30px;font-size:1rem}',
      '.qpos-disc{width:64px;height:30px;font-size:0.8125rem}',
      '.qpos-rm{width:28px;height:28px;font-size:1rem}',
      '.qpos-tot .grand b{font-size:1.625rem}',
      '.qpos-pay .btn{height:50px;font-size:0.9375rem}',
      '.qpos-cust .input,.qpos-paid .input{height:40px;font-size:0.875rem}',
      '}',
      /* إيصال حراري 80مم */
      '.qpos-camwrap{position:relative;width:100%;aspect-ratio:4/3;background:#000;border-radius:12px;overflow:hidden}',
      '.qpos-camwrap video{width:100%;height:100%;object-fit:cover;display:block}',
      '.qpos-camwrap.off{display:none}',
      '.qpos-camln{position:absolute;inset-inline:8%;top:50%;height:2px;background:rgba(216,183,120,.9);box-shadow:0 0 14px rgba(216,183,120,.85)}',
      '.qpos-cammsg{margin-top:10px;font-size:0.78125rem;color:var(--muted);line-height:1.7;text-align:center}',
      '.qpos-cammsg.bad{color:var(--red);font-weight:600}',
      '.qpos-camhint{margin-top:6px;font-size:0.6875rem;color:var(--dim);line-height:1.7;text-align:center}',
      '.qpos-receipt{width:80mm;font-family:system-ui,Tahoma,sans-serif;font-size:0.6875rem;color:#000;background:#fff;padding:2mm;line-height:1.5}',
      '@media print{body{margin:0}}'
    ].join('\n');
    document.head.appendChild(st);
  }

  /* ============================ 7) الحسابات ============================ */
  function lineTotal(l) { return Math.max(0, num(l.price) * num(l.qty) - num(l.disc)); }
  function totals() {
    var pieces = 0, gross = 0, disc = 0;
    cart.forEach(function (l) { pieces += num(l.qty); gross += num(l.price) * num(l.qty); disc += num(l.disc); });
    return { pieces: pieces, gross: gross, disc: disc, total: Math.max(0, gross - disc) };
  }
  function inCart(sku) {
    var n = 0;
    cart.forEach(function (l) { if (l.sku === sku) n += num(l.qty); });
    return n;
  }

  /* ============================ 8) واجهة الأصناف ============================ */
  function filtered() {
    var list = catalog(), q = norm(state.q), raw = String(state.q || '').trim();
    return list.filter(function (it) {
      if (state.cat && it.cat !== state.cat) return false;
      if (!q) return true;
      if (raw && it.barcode && it.barcode === raw) return true;
      return norm(it.name).indexOf(q) > -1 || norm(it.label).indexOf(q) > -1 || norm(it.sku).indexOf(q) > -1;
    });
  }
  function gridHTML() {
    var list = filtered(), LIMIT = 150, shown = list.slice(0, LIMIT);
    if (!list.length) {
      var empty = catalog().length
        ? '<div class="qpos-empty"><b>مفيش صنف بالوصف ده</b>جرّب كلمة تانية أو امسح البحث</div>'
        : '<div class="qpos-empty"><b>مفيش أصناف لسه</b>' +
          (function () {
            var canStock = true;
            try { canStock = !window.QSec || !window.QSec.can || window.QSec.can('stock'); } catch (e) { canStock = true; }
            return canStock
              ? 'ضيف أصنافك من شاشة المخزون وارجع هنا<br><button class="btn sm" data-go="stock" style="margin-top:10px">افتح المخزون</button>'
              : 'مفيش أصناف متسجلة لحد دلوقتي — كلّم مالك المحل يضيف الأصناف من شاشة المخزون، وبعدها هتلاقيها هنا.';
          })() +
          '</div>';
      return empty;
    }
    var tiles = shown.map(function (it) {
      var out = it.stock <= 0, n = inCart(it.sku), h = hueOf(it.cat);
      return '<button type="button" class="qpos-tile' + (out ? ' out' : '') + '" data-add="' + esc(it.sku) + '"' + (out ? ' aria-disabled="true"' : '') + '>' +
        (n ? '<span class="qpos-bdg">' + qtyTxt(n) + '</span>' : '') +
        '<span class="qpos-ico" style="background:hsla(' + h + ',64%,52%,.16);color:hsl(' + h + ',58%,42%)">' + (it.img ? '<img src="' + esc(it.img) + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:10px">' : iconSVG(iconKey(it), 20)) + '</span>' +
        '<span class="qpos-nm">' + esc(it.name) + '</span>' +
        '<span class="qpos-pr">' + money(it.price) + '</span>' +
        '<span class="qpos-st">' + (out ? 'خلص من المخزون' : 'متاح ' + qtyTxt(it.stock) + ' ' + esc(it.unit)) + '</span>' +
        '</button>';
    }).join('');
    return tiles + (list.length > LIMIT ? '<div class="qpos-empty" style="grid-column:1/-1">فيه ' + fmt(list.length - LIMIT) + ' نتيجة كمان — ضيّق البحث</div>' : '');
  }
  function catsHTML() {
    var cats = categories(catalog());
    if (cats.length < 2) return '';
    var out = '<button type="button" class="qpos-cat' + (state.cat ? '' : ' on') + '" data-cat="">الكل</button>';
    cats.forEach(function (c) {
      out += '<button type="button" class="qpos-cat' + (state.cat === c ? ' on' : '') + '" data-cat="' + esc(c) + '">' + esc(c) + '</button>';
    });
    return out;
  }

  /* ============================ 9) واجهة السلة ============================ */
  function linesHTML() {
    if (!cart.length) {
      return '<div class="qpos-empty"><b>السلة فاضية</b>دوس على صنف أو امسح باركود<br>مفتاح الإدخال بيحصّل · مفتاح الخروج بيفرّغ</div>' +
        (state.undo ? '<div style="padding:0 12px 12px"><button class="btn sm ghost wide" data-undo="1">رجّع السلة السابقة</button></div>' : '');
    }
    var rows = cart.map(function (l, i) {
      return '<tr data-i="' + i + '">' +
        '<td class="nm c-nm" data-l="الصنف">' + esc(l.name) + '<span class="sub">' + money(l.price) + ' للوحدة</span></td>' +
        '<td class="num c-qty" data-l="كمية"><span class="qpos-step">' +
        '<button type="button" data-dec="' + i + '" aria-label="قلّل الكمية">−</button>' +
        '<input data-qty="' + i + '" value="' + qtyTxt(l.qty) + '" inputmode="decimal" aria-label="الكمية">' +
        '<button type="button" data-inc="' + i + '" aria-label="زوّد الكمية">+</button></span></td>' +
        '<td class="num c-disc" data-l="خصم"><input class="qpos-disc" data-disc="' + i + '" value="' + (num(l.disc) ? plain(l.disc) : '') + '" inputmode="decimal" placeholder="0" aria-label="خصم السطر"></td>' +
        '<td class="num c-tot" data-l="إجمالي" data-tot="' + i + '"><b>' + money(lineTotal(l)) + '</b></td>' +
        '<td class="act c-act"><button type="button" class="qpos-rm" data-rm="' + i + '" aria-label="شيل الصنف">✕</button></td>' +
        '</tr>';
    }).join('');
    return '<table class="qpos-tbl"><thead><tr><th>الصنف</th><th>كمية</th><th>خصم</th><th>إجمالي</th><th></th></tr></thead><tbody>' + rows + '</tbody></table>';
  }
  function totalsHTML() {
    var t = totals();
    return '<div class="qpos-tot">' +
      '<div><span>عدد القطع</span><b>' + qtyTxt(t.pieces) + '</b></div>' +
      (t.disc > 0 ? '<div><span>خصم السطور</span><b>− ' + money(t.disc) + '</b></div>' : '') +
      '<div class="grand"><span>الإجمالي</span><b id="posTotal">' + money(t.total) + '</b></div>' +
      '</div>';
  }
  function doneHTML() {
    var d = state.last, inv = d.inv;
    return '<div class="qpos-done">' +
      '<div class="qpos-ok">✓</div>' +
      '<div class="qpos-okttl">تم البيع</div>' +
      '<div class="qpos-oksub">فاتورة <b>' + esc(inv.no) + '</b><br>' + esc(arDT(inv.at)) + '</div>' +
      '<div class="qpos-okrows">' +
      '<div class="big"><span>الإجمالي</span><b>' + money(inv.total) + '</b></div>' +
      '<div><span>طريقة الدفع</span><b>' + esc(d.method) + '</b></div>' +
      (d.method === 'آجل' ? '<div><span>العميل</span><b>' + esc(d.client) + '</b></div>' : '') +
      (d.paid != null ? '<div><span>المدفوع</span><b>' + money(d.paid) + '</b></div>' : '') +
      (d.change > 0 ? '<div><span>الباقي للعميل</span><b>' + money(d.change) + '</b></div>' : '') +
      '</div>' +
      '<button type="button" class="btn primary wide" data-print="1">اطبع الإيصال</button>' +
      '<button type="button" class="btn wide" data-new="1">عميل جديد</button>' +
      '</div>';
  }
  function renderCart(keepMsg) {
    var lines = $id('posLines'), tot = $id('posTot'), cartEl = $id('posCart');
    if (!lines) return;
    var done = !!state.last;
    ['posCust', 'posPaidRow', 'posPay'].forEach(function (id) {
      var el = $id(id);
      if (el) el.style.display = done ? 'none' : '';
    });
    if (cartEl) cartEl.classList.toggle('qpos-done-state', done);
    lines.innerHTML = done ? doneHTML() : linesHTML();
    if (tot) tot.innerHTML = done ? '' : totalsHTML();
    var n = $id('posN');
    if (n) n.textContent = done ? 'تم' : qtyTxt(totals().pieces);
    var bar = $id('posBarTot'), barN = $id('posBarN');
    if (bar) bar.textContent = money(totals().total);
    if (barN) barN.textContent = qtyTxt(totals().pieces) + ' قطعة';
    if (!keepMsg) msg('');
    syncPaid();
    syncChip();
    saveCart();
  }
  /* ===== حالة المزامنة على شاشة البيع =====
     البيع بيتحفظ على الجهاز الأول، فلازم الكاشير يعرف إذا كان وصل للسحابة ولا لسه — من غير ما يشك إنه ضاع. */
  function syncChip() {
    var el = $id('posSync');
    if (!el) return;
    var st = null;
    try { st = (window.QSync && window.QSync.state) ? window.QSync.state() : null; } catch (e) { st = null; }
    if (!st || !st.on) {
      el.style.display = 'none'; el.textContent = '';
      return;
    }
    var q = num(st.pending) || 0;
    var txt, color;
    if (st.err && q > 0) { txt = 'المزامنة فشلت — بحاول تاني · ' + fmt(q) + ' تغيير مستني'; color = '#F59E0B'; }
    else if (q > 0) { txt = 'اتحفظ على الجهاز — مستني المزامنة · ' + fmt(q) + ' تغيير'; color = '#F59E0B'; }
    else if (!st.online) { txt = 'مفيش نت — الشغل محفوظ على الجهاز'; color = '#9CA3AF'; }
    else if (st.last) { txt = 'متزامن — آخر رفع ' + timeAgoShort(st.last); color = '#22C55E'; }
    else { txt = 'لسه مزامنش — الشغل محفوظ على الجهاز'; color = '#9CA3AF'; }
    el.style.display = 'block';
    el.style.color = color;
    el.textContent = txt;
  }
  function timeAgoShort(t) {
    var d = Math.floor((Date.now() - num(t)) / 1000);
    if (d < 60) return 'دلوقتي';
    if (d < 3600) return Math.floor(d / 60) + ' دقيقة';
    if (d < 86400) return Math.floor(d / 3600) + ' ساعة';
    return Math.floor(d / 86400) + ' يوم';
  }
  /* ===== رصيد العميل الدائن: بيتخصم من الفاتورة الجاية ===== */
  function creditAvailable() {
    var client = String(state.client || '').trim();
    if (!client || client === 'عميل نقدي') return 0;
    try {
      var v = (window.QRetail && window.QRetail.clientCredit) ? num(window.QRetail.clientCredit(client)) : 0;
      return v > 0.004 ? v : 0;
    } catch (e) { return 0; }
  }
  function creditWanted() {
    var box = $id('posUseCredit'), av = creditAvailable();
    if (!box || !box.checked || !(av > 0)) return 0;
    var t = totals();
    return Math.min(av, Math.max(0, num(t.total)));
  }
  function refreshCredit() {
    var row = $id('posCredit'), box = $id('posUseCredit'), amt = $id('posCreditAmt');
    if (!row) return;
    var av = creditAvailable();
    if (!(av > 0)) { row.style.display = 'none'; if (box) box.checked = false; state.creditClient = ''; return; }
    row.style.display = 'flex';
    var use = Math.min(av, Math.max(0, num(totals().total))) || av;
    if (amt) amt.textContent = money(use);
    if (box && state.creditClient !== String(state.client || '')) {
      state.creditClient = String(state.client || '');
      box.checked = true;
    }
  }
  function syncPaid() {
    var box = $id('posChange');
    if (!box) return;
    var t = totals(), paid = state.paid === '' ? null : num(state.paid);
    var net = Math.max(0, num(t.total) - creditWanted());
    if (state.method !== 'كاش' || paid == null) { box.textContent = ''; box.className = 'qpos-chg'; return; }
    if (paid + 0.004 < net) { box.textContent = 'ناقص ' + money(net - paid); box.className = 'qpos-chg bad'; return; }
    box.textContent = 'الباقي ' + money(paid - net); box.className = 'qpos-chg';
  }
  function msg(t, kind) {
    var m = $id('posMsg');
    if (!m) return;
    m.textContent = t || '';
    m.className = 'qpos-msg' + (kind ? ' ' + kind : '');
  }

  /* ============================ 10) رسم الشاشة ============================ */
  var booted = false;
  function render() {
    injectCSS();
    if (!booted) { booted = true; try { loadCart(); } catch (e) {} }
    state.open = false;
    var list = catalog();
    var html = '<div class="page-head qpos-head"><div><h1>كاشير سريع</h1>' +
      '<div class="desc">بيع في لمستين: صنف ← دفع · باركود كاميرا أو قارئ باركود · F2 للبحث · مفتاح الإدخال للتحصيل · مفتاح الخروج للتفريغ.</div></div>' +
      '<div class="actions"><button class="btn sm" id="posScanTop" type="button">مسح بالكاميرا</button>' +
      '<button class="btn sm ghost" type="button" data-go="stock">المخزون</button></div></div>' +
      '<div class="qpos" id="posWrap">' +
      '<section class="panel qpos-prod">' +
      '<div class="qpos-tools"><div class="qpos-sbox">' +
      '<svg class="qpos-sic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>' +
      '<input class="input" id="posQ" type="search" autocomplete="off" placeholder="امسح باركود أو ابحث بالاسم… (F2)">' +
      '<button class="qpos-x' + (state.q ? ' on' : '') + '" id="posQx" type="button" aria-label="امسح البحث">✕</button></div>' +
      '<span class="chip" id="posCount">' + fmt(list.length) + ' صنف</span>' +
      '<button class="btn sm" id="posScan" type="button">مسح</button></div>' +
      '<div class="qpos-cats" id="posCats">' + catsHTML() + '</div>' +
      '<div class="qpos-grid" id="posGrid">' + gridHTML() + '</div>' +
      '</section>' +
      '<aside class="panel qpos-cart" id="posCart" aria-label="السلة">' +
      '<div class="panel-head"><h2>السلة</h2><span class="tag" id="posN">' + qtyTxt(totals().pieces) + '</span>' +
      '<div class="spacer"></div>' +
      '<button class="btn sm ghost" id="posClear" type="button">تفريغ</button>' +
      '<button class="qpos-close" id="posClose" type="button" aria-label="اقفل السلة">✕</button></div>' +
      '<div class="qpos-cust" id="posCust"><label for="posClient">العميل</label>' +
      '<input class="input" id="posClient" autocomplete="off" list="posCusts" value="' + esc(state.client) + '" placeholder="عميل نقدي">' +
      '<datalist id="posCusts">' + customersOptions() + '</datalist></div>' +
      '<div class="qpos-credit" id="posCredit" style="display:none;align-items:center;gap:8px;font-size:12.5px;padding:0 2px 8px">' +
      '<label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="posUseCredit"> ' +
      'استخدم رصيد العميل <b id="posCreditAmt">0</b> ج</label></div>' +
      '<div class="qpos-lines" id="posLines">' + linesHTML() + '</div>' +
      '<div id="posTot">' + totalsHTML() + '</div>' +
      '<div class="qpos-paid" id="posPaidRow"><label for="posPaid">المدفوع</label>' +
      '<input class="input" id="posPaid" inputmode="decimal" autocomplete="off" placeholder="سيبها فاضية لو بالمظبوط" value="' + esc(state.paid) + '">' +
      '<div class="qpos-chg" id="posChange"></div></div>' +
      '<div class="qpos-pay" id="posPay">' +
      '<button class="btn primary" type="button" data-pay="كاش">كاش</button>' +
      '<button class="btn" type="button" data-pay="محفظة">محفظة</button>' +
      '<button class="btn ghost" type="button" data-pay="آجل">آجل</button></div>' +
      '<div class="qpos-sync" id="posSync" style="display:none;font-size:11.5px;padding:0 2px 8px"></div>' +
      '<div class="qpos-msg" id="posMsg"></div>' +
      '</aside>' +
      '<div class="qpos-ov" id="posOv"></div>' +
      '<div class="qpos-bar" id="posBar"><div class="qpos-bar-tot"><span id="posBarN">' + qtyTxt(totals().pieces) + ' قطعة</span>' +
      '<b id="posBarTot">' + money(totals().total) + '</b></div>' +
      '<button class="btn primary" id="posBarBtn" type="button">السلة</button></div>' +
      '</div>';
    setTimeout(bind, 0);
    return html;
  }
  function customersOptions() {
    var out = '', seen = {};
    try {
      var D = window.QD && window.QD.load ? window.QD.load() : null;
      ((D && D.customers) || []).forEach(function (c) {
        var n = String((c && c.name) || '').trim();
        if (n && !seen[n]) { seen[n] = 1; out += '<option value="' + esc(n) + '"></option>'; }
      });
    } catch (e) {}
    return out;
  }
  function renderGrid() {
    var g = $id('posGrid'); if (!g) return;
    g.innerHTML = gridHTML();
    var c = $id('posCount'), n = filtered().length;
    if (c) c.textContent = fmt(n) + ' صنف';
  }
  function renderCats() {
    var c = $id('posCats'); if (!c) return;
    c.innerHTML = catsHTML();
  }

  /* ============================ 11) ربط الأحداث ============================ */
  function bind() {
    var wrap = $id('posWrap'); if (!wrap) return;
    var q = $id('posQ'), grid = $id('posGrid'), cats = $id('posCats'), cartEl = $id('posCart');

    if (q) {
      q.oninput = function () {
        state.q = q.value;
        var x = $id('posQx'); if (x) x.classList.toggle('on', !!q.value);
        renderGrid();
      };
      q.onkeydown = function (e) {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        var code = String(q.value || '').trim();
        if (!code) { pay(state.method); return; }
        var hit = exact(code);
        if (hit) { if (add(hit.sku)) { q.value = ''; state.q = ''; renderGrid(); var x = $id('posQx'); if (x) x.classList.remove('on'); } return; }
        var list = filtered();
        if (list.length === 1) { if (add(list[0].sku)) { q.value = ''; state.q = ''; renderGrid(); } return; }
        msg('مفيش صنف مطابق لـ «' + code + '» — جرّب جزء من الاسم', 'bad');
      };
    }
    var qx = $id('posQx');
    if (qx) qx.onclick = function () { if (q) { q.value = ''; state.q = ''; renderGrid(); qx.classList.remove('on'); q.focus(); } };

    if (grid) grid.onclick = function (e) {
      var t = e.target.closest ? e.target.closest('[data-add]') : null;
      if (t) { add(t.getAttribute('data-add')); return; }
      var g2 = e.target.closest ? e.target.closest('[data-go]') : null;
      if (g2 && window.QShell) window.QShell.go(g2.getAttribute('data-go'));
    };
    if (cats) cats.onclick = function (e) {
      var t = e.target.closest ? e.target.closest('[data-cat]') : null;
      if (!t) return;
      state.cat = t.getAttribute('data-cat') || '';
      renderCats(); renderGrid();
    };
    if (cartEl) {
      cartEl.onclick = function (e) {
        var el = e.target.closest ? e.target.closest('button') : null;
        if (!el) return;
        if (el.hasAttribute('data-inc')) return inc(Number(el.getAttribute('data-inc')));
        if (el.hasAttribute('data-dec')) return dec(Number(el.getAttribute('data-dec')));
        if (el.hasAttribute('data-rm')) return rm(Number(el.getAttribute('data-rm')));
        if (el.hasAttribute('data-undo')) return undo();
        if (el.hasAttribute('data-print')) return printLast();
        if (el.hasAttribute('data-new')) return newCustomer();
        if (el.hasAttribute('data-pay')) return pay(el.getAttribute('data-pay'));
        if (el.id === 'posClear') return clearCart();
        if (el.id === 'posClose') return sheet(false);
      };
      cartEl.onchange = function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        if (t.hasAttribute('data-qty')) return setQty(Number(t.getAttribute('data-qty')), t.value);
        if (t.hasAttribute('data-disc')) return setDisc(Number(t.getAttribute('data-disc')), t.value);
        if (t.id === 'posUseCredit') { syncPaid(); return; }
      };
      cartEl.oninput = function (e) {
        var t = e.target;
        if (!t || !t.getAttribute) return;
        if (t.id === 'posClient') { state.client = t.value; saveCart(); refreshCredit(); }
        if (t.id === 'posPaid') { state.paid = t.value; syncPaid(); }
      };
      cartEl.onkeydown = function (e) {
        if (e.key !== 'Enter') return;
        var t = e.target;
        if (t && (t.id === 'posClient' || t.id === 'posPaid')) { e.preventDefault(); pay(state.method); }
      };
    }
    var scan = $id('posScan'), scanTop = $id('posScanTop');
    if (scan) scan.onclick = openScan;
    if (scanTop) scanTop.onclick = openScan;
    var barBtn = $id('posBarBtn'), ov = $id('posOv');
    if (barBtn) barBtn.onclick = function () { sheet(true); };
    if (ov) ov.onclick = function () { sheet(false); };
    syncPaid();
    refreshCredit();
    syncChip();
    try {
      if (window.__posSyncTimer) clearInterval(window.__posSyncTimer);
      window.__posSyncTimer = setInterval(function () { if ($id('posSync')) syncChip(); else clearInterval(window.__posSyncTimer); }, 5000);
    } catch (eST) {}
    installKeys();
    installScanner();
  }
  function sheet(on) {
    state.open = !!on;
    var c = $id('posCart'), o = $id('posOv'), b = $id('posBarBtn');
    if (c) c.classList.toggle('open', state.open);
    if (o) o.classList.toggle('on', state.open);
    if (b) b.textContent = state.open ? 'اقفل السلة' : 'السلة';
  }

  /* ============================ 12) عمليات السلة ============================ */
  function exact(code) {
    var c = String(code || '').trim(), list = catalog(), hit = null;
    if (!c) return null;
    list.forEach(function (x) { if (!hit && (x.barcode === c || x.sku === c)) hit = x; });
    if (hit) return hit;
    var alt = c.replace(/^0+/, '');
    if (alt && alt !== c) list.forEach(function (x) { if (!hit && (x.barcode === alt || x.sku === alt)) hit = x; });
    if (!hit && /^\d+$/.test(c)) list.forEach(function (x) { if (!hit && x.barcode && x.barcode.replace(/^0+/, '') === c.replace(/^0+/, '')) hit = x; });
    return hit;
  }
  function add(sku) {
    var it = bySku(sku);
    if (!it) { msg('الصنف مش موجود في المخزون', 'bad'); return false; }
    if (it.stock <= 0) { msg('«' + it.name + '» خلص من المخزون', 'bad'); return false; }
    var line = null;
    cart.forEach(function (l) { if (l.sku === sku) line = l; });
    if (line) {
      if (num(line.qty) + 1 > it.stock + 1e-9) {
        msg('المخزون من «' + it.name + '» ' + qtyTxt(it.stock) + ' ' + it.unit + ' بس', 'bad');
        return false;
      }
      line.qty = Math.round((num(line.qty) + 1) * 1000) / 1000;
      line.stock = it.stock;
    } else {
      cart.push({ sku: it.sku, name: it.name, price: it.price, qty: 1, disc: 0, stock: it.stock });
    }
    state.last = null; state.undo = null;
    renderCart(); renderGrid();
    return true;
  }
  function addByCode(code) {
    var hit = exact(code);
    if (!hit) {
      var guess = catalog().filter(function (x) { return norm(x.name).indexOf(norm(code)) > -1; })[0];
      if (guess) hit = guess;
    }
    if (!hit) { msg('الباركود ' + code + ' مش مسجل — ضيفه من المخزون', 'bad'); return false; }
    var ok = add(hit.sku);
    if (ok) toast('اتضاف: ' + hit.name);
    return ok;
  }
  function inc(i) {
    var l = cart[i]; if (!l) return;
    var it = bySku(l.sku);
    var stock = it ? it.stock : l.stock;
    if (num(l.qty) + 1 > stock + 1e-9) { msg('المخزون من «' + l.name + '» ' + qtyTxt(stock) + ' بس', 'bad'); return; }
    l.qty = Math.round((num(l.qty) + 1) * 1000) / 1000;
    renderCart();
  }
  function dec(i) {
    var l = cart[i]; if (!l) return;
    l.qty = Math.round((num(l.qty) - 1) * 1000) / 1000;
    if (l.qty <= 0) cart.splice(i, 1);
    renderCart();
  }
  function rm(i) { if (cart[i]) { cart.splice(i, 1); renderCart(); } }
  function setQty(i, v) {
    var l = cart[i]; if (!l) return;
    var it = bySku(l.sku), stock = it ? it.stock : l.stock, q = num(v);
    if (q <= 0) { cart.splice(i, 1); renderCart(); return; }
    if (q > stock + 1e-9) { msg('المخزون من «' + l.name + '» ' + qtyTxt(stock) + ' بس — الكمية رجعت', 'bad'); renderCart(); return; }
    l.qty = Math.round(q * 1000) / 1000;
    renderCart(true);
  }
  function setDisc(i, v) {
    var l = cart[i]; if (!l) return;
    var d = num(v);
    if (d < 0) d = 0;
    var max = num(l.price) * num(l.qty);
    if (d > max) { d = max; msg('الخصم أكبر من قيمة السطر — اتظبط على ' + money(max), 'bad'); }
    l.disc = Math.round(d * 100) / 100;
    renderCart(true);
  }
  function clearCart() {
    if (!cart.length) { msg('السلة فاضية أصلاً'); return; }
    state.undo = cart.slice();
    cart = [];
    renderCart();
    msg('السلة اتفضّت — تقدر ترجّعها من زرار «رجّع السلة السابقة»', 'ok');
  }
  function undo() {
    if (!state.undo) return;
    cart = state.undo; state.undo = null;
    renderCart();
  }
  function newCustomer() {
    state.last = null; state.paid = ''; state.client = 'عميل نقدي'; state.q = ''; state.cat = '';
    var c = $id('posClient'); if (c) c.value = 'عميل نقدي';
    var p = $id('posPaid'); if (p) p.value = '';
    var q = $id('posQ'); if (q) q.value = '';
    renderCart(); renderCats(); renderGrid(); sheet(false);
    if (q) setTimeout(function () { try { q.focus(); } catch (e) {} }, 60);
  }

  /* ============================ 13) الدفع ============================ */
  function pay(method) {
    if (state.busy) return;
    method = method || state.method || 'كاش';
    if (!window.QRetail || !window.QRetail.sell) { msg('طبقة البيع مش محمّلة — افتح الصفحة تاني', 'bad'); return; }
    if (!cart.length) { msg('السلة فاضية — ضيف صنف الأول', 'bad'); return; }
    var t = totals();
    if (!(t.total > 0)) { msg('إجمالي الفاتورة صفر — راجع السعر أو الخصم', 'bad'); return; }
    var client = String(state.client || '').trim() || 'عميل نقدي';
    if (method === 'آجل' && client === 'عميل نقدي') {
      msg('البيع الآجل محتاج اسم العميل', 'bad');
      var ci = $id('posClient'); if (ci) { ci.focus(); try { ci.select(); } catch (e) {} }
      return;
    }
    var paid = state.paid === '' ? null : num(state.paid);
    var creditAmt = creditWanted();
    var netTotal = Math.max(0, Math.round((num(t.total) - creditAmt) * 100) / 100);
    if (method === 'كاش' && paid != null && paid > 0 && paid + 0.004 < netTotal) {
      msg('المدفوع ' + money(paid) + ' أقل من المطلوب ' + money(netTotal) + (creditAmt > 0 ? ' (بعد خصم رصيد ' + money(creditAmt) + ')' : ''), 'bad');
      return;
    }
    /* فحص المخزون لحظة البيع — ممكن يكون حد باع الصنف من جهاز تاني */
    var map = {};
    catalog().forEach(function (x) { map[x.sku] = x; });
    for (var i = 0; i < cart.length; i++) {
      var l = cart[i], it = map[l.sku];
      if (!it) { msg('«' + l.name + '» مش موجود في المخزون دلوقتي', 'bad'); return; }
      if (num(l.qty) > it.stock + 1e-9) {
        msg('المخزون من «' + l.name + '» بقى ' + qtyTxt(it.stock) + ' — قلّل الكمية', 'bad');
        return;
      }
    }
    var lines = cart.map(function (l) {
      var per = num(l.qty) ? Math.round((num(l.disc) / num(l.qty)) * 10000) / 10000 : 0;
      return { sku: l.sku, qty: num(l.qty), price: num(l.price), disc: per };
    });
    state.busy = true;
    var r = null;
    /* الآجل ممكن يبقى دفع جزئي: المدفوع بيتسجل في الفاتورة، والباقي يتحسب على العميل */
    var paidAmt = (paid != null && paid > 0) ? Math.min(paid, netTotal) : 0;
    var payLines = [];
    if (creditAmt > 0) payLines.push({ method: 'رصيد العميل', amount: creditAmt });
    if (method === 'كاش') { var cashLine = (paidAmt > 0 ? paidAmt : netTotal); if (cashLine > 0.004) payLines.push({ method: 'كاش', amount: cashLine }); }
    else if (method !== 'آجل' && netTotal > 0) payLines.push({ method: method, amount: netTotal });
    try {
      r = window.QRetail.sell({ client: client, customerType: 'تجزئة', method: method, onCredit: method === 'آجل', payments: payLines, lines: lines });
    } catch (e) {
      r = { ok: false, msg: (e && e.message) || 'البيع فشل' };
    }
    state.busy = false;
    if (!r || !r.ok) { msg((r && r.msg) || 'البيع فشل — حاول تاني', 'bad'); return; }
    /* الرصيد بيتصرف بعد ما الفاتورة تتسجل — والخصم نفسه مسجل على الفاتورة كدفعة «رصيد العميل» */
    if (creditAmt > 0) {
      try {
        var crUse = window.QRetail.useCredit(client, creditAmt, r.invoice.no);
        if (crUse && crUse.ok === false) msg('الفاتورة اتسجلت، بس خصم الرصيد مامشيش: ' + (crUse.msg || ''), 'bad');
      } catch (eCR) {}
    }
    state.method = method;
    var total = num(r.invoice && r.invoice.total);
    state.last = {
      inv: r.invoice, method: method, client: client, credit: creditAmt,
      paid: (method === 'كاش' && paid != null) ? paid : null,
      change: (method === 'كاش' && paid != null) ? Math.max(0, Math.round((paid - netTotal) * 100) / 100) : 0
    };
    cart = []; state.paid = ''; state.undo = null;
    var p = $id('posPaid'); if (p) p.value = '';
    renderCart(); renderGrid(); syncChip();
  }

  /* ============================ 14) الإيصال الحراري ============================ */
  function receiptDoc(inv, extra) {
    var s = shop(), e = extra || {};
    var rows = '', grossRaw = 0;
    (inv.lines || []).forEach(function (l) {
      var unit = num(l.unitNet != null ? l.unitNet : l.price), q = num(l.qty), line = unit * q;
      grossRaw += num(l.price) * q;
      rows += '<tr><td class="nm">' + esc(l.label) + '</td><td class="q">' + qtyTxt(q) + '</td><td class="t">' + plain(line) + '</td></tr>';
    });
    var disc = Math.max(0, grossRaw - num(inv.gross));
    var pay = (inv.payments || []).map(function (p) { return p.method; }).join(' · ') || (e.method || '');
    return '<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>' + esc(inv.no) + '</title><style>' +
      '@page{size:80mm auto;margin:0}html,body{margin:0;padding:0;background:#fff;color:#000}' +
      '.rc{width:76mm;margin:0 auto;padding:2mm 0;font-family:system-ui,Tahoma,Arial,sans-serif;font-size:0.6875rem;line-height:1.55}' +
      '.c{text-align:center}.b{font-weight:700}.lg{font-size:0.9375rem}' +
      'hr{border:0;border-top:1px dashed #000;margin:2mm 0}' +
      'table{width:100%;border-collapse:collapse}th{font-size:0.625rem;text-align:right;border-bottom:1px solid #000;padding:1mm 0}' +
      'td{padding:1mm 0;vertical-align:top}.nm{font-size:0.65625rem}.q,.t{text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums}' +
      '.row{display:flex;justify-content:space-between;gap:6px}.tot{font-size:0.875rem;font-weight:700}' +
      '</style></head><body><div class="rc">' +
      '<div class="c b lg">' + esc(s.name) + '</div>' +
      (s.phone ? '<div class="c">ت ' + esc(s.phone) + '</div>' : '') +
      (s.taxNo ? '<div class="c">الرقم الضريبي ' + esc(s.taxNo) + '</div>' : '') +
      (s.address ? '<div class="c">' + esc(s.address) + '</div>' : '') +
      '<hr><div class="row"><span>فاتورة</span><b>' + esc(inv.no) + '</b></div>' +
      '<div class="row"><span>' + esc(arDT(inv.at)) + '</span><span>' + esc(inv.by || meName()) + '</span></div>' +
      (inv.client ? '<div class="row"><span>العميل</span><b>' + esc(inv.client) + '</b></div>' : '') +
      '<hr><table><thead><tr><th>الصنف</th><th style="text-align:center">كمية</th><th style="text-align:left">قيمة</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<hr>' +
      (disc > 0.004 ? '<div class="row"><span>الإجمالي قبل الخصم</span><span>' + plain(grossRaw) + '</span></div><div class="row"><span>الخصم</span><span>- ' + plain(disc) + '</span></div>' : '') +
      '<div class="row tot"><span>الإجمالي</span><span>' + plain(inv.total) + ' ج</span></div>' +
      '<div class="row"><span>طريقة الدفع</span><span>' + esc(pay) + '</span></div>' +
      (e.paid != null ? '<div class="row"><span>المدفوع</span><span>' + plain(e.paid) + '</span></div>' : '') +
      (e.change > 0 ? '<div class="row"><span>الباقي</span><span>' + plain(e.change) + '</span></div>' : '') +
      '<hr><div class="c">المرتجع خلال ' + fmt(s.returnDays) + ' يوم بفاتورة الأصل</div>' +
      '<div class="c">' + esc(s.footer || 'شكرًا لزيارتكم') + '</div>' +
      '<div class="c" style="margin-top:2mm;font-size:0.59375rem">الأسعار بالجنيه المصري</div>' +
      '</div></body></html>';
  }
  function printDoc(html) {
    var f = document.createElement('iframe');
    f.setAttribute('title', 'إيصال');
    f.style.cssText = 'position:fixed;inset-inline-end:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(f);
    try {
      var d = f.contentWindow.document;
      d.open(); d.write(html); d.close();
      setTimeout(function () {
        try { f.contentWindow.focus(); f.contentWindow.print(); } catch (e) {}
      }, 260);
    } catch (e) { toast('الطباعة مش متاحة في المتصفح ده'); }
    setTimeout(function () { try { f.remove(); } catch (e) {} }, 90000);
  }
  function printLast() {
    if (!state.last) return;
    printDoc(receiptDoc(state.last.inv, state.last));
  }

  /* ============================ 15) قارئ الباركود بالكاميرا ============================ */
  var cam = { stream: null, timer: null, det: null, canvas: null, busy: false };
  var L_CODE = { '0001101': 0, '0011001': 1, '0010011': 2, '0111101': 3, '0100011': 4, '0110001': 5, '0101111': 6, '0111011': 7, '0110111': 8, '0001011': 9 };
  var G_CODE = { '0100111': 0, '0110011': 1, '0011011': 2, '0100001': 3, '0011101': 4, '0111001': 5, '0000101': 6, '0010001': 7, '0001001': 8, '0010111': 9 };
  var R_CODE = { '1110010': 0, '1100110': 1, '1101100': 2, '1000010': 3, '1011100': 4, '1001110': 5, '1010000': 6, '1000100': 7, '1001000': 8, '1110100': 9 };
  var PARITY = { 'LLLLLL': 0, 'LLGLGG': 1, 'LLGGLG': 2, 'LLGGGL': 3, 'LGLLGG': 4, 'LGGLLG': 5, 'LGGGLL': 6, 'LGLGLG': 7, 'LGLGGL': 8, 'LGGLGL': 9 };

  function checksumOk(code) {
    if (!/^\d+$/.test(code) || code.length < 8) return false;
    var d = code.split('').map(Number), sum = 0, w = 3;
    for (var i = d.length - 2; i >= 0; i--) { sum += d[i] * w; w = (w === 3 ? 1 : 3); }
    return ((10 - (sum % 10)) % 10) === d[d.length - 1];
  }
  function decodeEAN13(bits) {
    if (bits.length !== 95) return null;
    if (bits.substr(0, 3) !== '101' || bits.substr(45, 5) !== '01010' || bits.substr(92, 3) !== '101') return null;
    var parity = '', left = '', i, c;
    for (i = 0; i < 6; i++) {
      c = bits.substr(3 + i * 7, 7);
      if (L_CODE[c] != null) { parity += 'L'; left += L_CODE[c]; }
      else if (G_CODE[c] != null) { parity += 'G'; left += G_CODE[c]; }
      else return null;
    }
    var first = PARITY[parity];
    if (first == null) return null;
    var right = '';
    for (i = 0; i < 6; i++) {
      c = bits.substr(50 + i * 7, 7);
      if (R_CODE[c] == null) return null;
      right += R_CODE[c];
    }
    var code = String(first) + left + right;
    return checksumOk(code) ? code : null;
  }
  function decodeEAN8(bits) {
    if (bits.length !== 67) return null;
    if (bits.substr(0, 3) !== '101' || bits.substr(31, 5) !== '01010' || bits.substr(64, 3) !== '101') return null;
    var left = '', right = '', i, c;
    for (i = 0; i < 4; i++) { c = bits.substr(3 + i * 7, 7); if (L_CODE[c] == null) return null; left += L_CODE[c]; }
    for (i = 0; i < 4; i++) { c = bits.substr(36 + i * 7, 7); if (R_CODE[c] == null) return null; right += R_CODE[c]; }
    var code = left + right;
    return checksumOk(code) ? code : null;
  }
  function tryRow(gray, first, last, th) {
    var w = last - first + 1, mods = [95, 67], k, i, bits, x, code;
    for (k = 0; k < mods.length; k++) {
      var mw = w / mods[k];
      if (mw < 0.9) continue;
      bits = '';
      for (i = 0; i < mods[k]; i++) {
        x = Math.round(first + (i + 0.5) * mw);
        if (x < 0 || x >= gray.length) { bits = null; break; }
        bits += (gray[x] < th ? '1' : '0');
      }
      if (!bits) continue;
      code = (mods[k] === 95) ? decodeEAN13(bits) : decodeEAN8(bits);
      if (code) return code;
    }
    return null;
  }
  function decodeRow(gray) {
    var n = gray.length, mn = 255, mx = 0, i, first = -1, last = -1;
    for (i = 0; i < n; i++) { if (gray[i] < mn) mn = gray[i]; if (gray[i] > mx) mx = gray[i]; }
    if (mx - mn < 45) return null;
    var th = (mn + mx) / 2;
    for (i = 0; i < n; i++) { if (gray[i] < th) { if (first < 0) first = i; last = i; } }
    if (first < 0 || last - first < 40) return null;
    var code = tryRow(gray, first, last, th);
    if (code) return code;
    var rev = gray.slice().reverse();
    first = -1; last = -1;
    for (i = 0; i < n; i++) { if (rev[i] < th) { if (first < 0) first = i; last = i; } }
    if (first >= 0 && last - first >= 40) return tryRow(rev, first, last, th);
    return null;
  }
  function decodeCanvas(ctx, w, h) {
    var img;
    try { img = ctx.getImageData(0, 0, w, h); } catch (e) { return null; }
    var d = img.data, bands = [0.34, 0.40, 0.45, 0.50, 0.55, 0.60, 0.66], b, x, i, y, gray, code;
    for (b = 0; b < bands.length; b++) {
      y = Math.round(h * bands[b]);
      gray = new Array(w);
      for (x = 0; x < w; x++) { i = (y * w + x) * 4; gray[x] = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114; }
      code = decodeRow(gray);
      if (code) return code;
    }
    return null;
  }

  function stopWatch() { if (cam.timer) { clearInterval(cam.timer); cam.timer = null; } }
  function stopCam() {
    stopWatch();
    try { if (cam.stream) cam.stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    cam.stream = null;
    var v = $id('posVid');
    if (v) { try { v.srcObject = null; } catch (e) {} }
  }
  function camMsg(t, bad) {
    var m = $id('posCamMsg');
    if (!m) return;
    m.textContent = t || '';
    m.className = 'qpos-cammsg' + (bad ? ' bad' : '');
    if (bad) { var w = document.querySelector('.qpos-camwrap'); if (w) w.classList.add('off'); }
  }
  function tick() {
    var v = $id('posVid');
    if (!v) { stopWatch(); return; }
    if (cam.busy || !v.videoWidth || !v.videoHeight) return;
    cam.busy = true;
    var w = 640, h = Math.max(1, Math.round(v.videoHeight * (w / v.videoWidth)));
    if (!cam.canvas) cam.canvas = document.createElement('canvas');
    cam.canvas.width = w; cam.canvas.height = h;
    var ctx = cam.canvas.getContext('2d', { willReadFrequently: true });
    try { ctx.drawImage(v, 0, 0, w, h); } catch (e) { cam.busy = false; return; }
    var finish = function (code) {
      cam.busy = false;
      if (!code) return;
      stopWatch();
      if (!exact(code)) {
        camMsg('الباركود ' + code + ' مش مسجل في المخزون — ضيفه من شاشة المخزون', true);
        setTimeout(function () { if (cam.stream && $id('posVid')) { stopWatch(); cam.timer = setInterval(tick, 240); } }, 2000);
        return;
      }
      var ok = addByCode(code);
      if (ok) { try { window.QUI.closeAll(); } catch (e) {} return; }
      camMsg((document.getElementById('posMsg') || {}).textContent || 'مش قادر يضيف الصنف', true);
      setTimeout(function () { if (cam.stream && $id('posVid')) { stopWatch(); cam.timer = setInterval(tick, 240); } }, 2000);
    };
    if (cam.det) {
      cam.det.detect(cam.canvas).then(function (res) {
        var code = (res && res.length) ? String(res[0].rawValue || '').replace(/\D/g, '') : '';
        finish(code);
      }).catch(function () {
        cam.det = null;
        finish(decodeCanvas(ctx, w, h));
      });
    } else {
      finish(decodeCanvas(ctx, w, h));
    }
  }
  function startCam() {
    var v = $id('posVid');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      camMsg('المتصفح ده مش بيدعم الكاميرا — استخدم قارئ باركود أو اكتب الباركود في البحث', true);
      return;
    }
    if (!window.isSecureContext) {
      camMsg('الكاميرا محتاجة اتصال آمن (https) — افتح التطبيق من رابطه الرسمي', true);
      return;
    }
    try {
      if ('BarcodeDetector' in window) {
        var fmts = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf'];
        try {
          var sup = window.BarcodeDetector.getSupportedFormats ? null : null;
          cam.det = new window.BarcodeDetector({ formats: fmts });
        } catch (e1) { cam.det = null; }
      }
    } catch (e2) { cam.det = null; }
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false
    }).then(function (stream) {
      cam.stream = stream;
      if (v) {
        v.srcObject = stream;
        var p = v.play();
        if (p && p.catch) p.catch(function () {});
      }
      camMsg('وجّه الكاميرا على الباركود…');
      stopWatch();
      cam.timer = setInterval(tick, 240);
    }).catch(function (err) {
      var n = (err && err.name) || '';
      if (n === 'NotAllowedError' || n === 'SecurityError') camMsg('المتصفح رفض فتح الكاميرا — اسمح بالكاميرا من إعدادات الموقع', true);
      else if (n === 'NotFoundError' || n === 'OverconstrainedError') camMsg('مفيش كاميرا على الجهاز ده', true);
      else if (n === 'NotReadableError') camMsg('الكاميرا مشغولة بتطبيق تاني — اقفله وجرّب تاني', true);
      else camMsg('الكاميرا مش متاحة دلوقتي — استخدم قارئ باركود أو اكتب الباركود', true);
    });
  }
  function openScan() {
    if (!window.QUI || !window.QUI.modal) return;
    window.QUI.modal({
      title: 'مسح باركود بالكاميرا',
      sub: 'وجّه الكاميرا ناحية الباركود — الصنف بيتضاف للسلة لوحده',
      okText: 'إغلاق',
      cancelText: 'إلغاء',
      body: '<div class="qpos-camwrap"><video id="posVid" playsinline muted autoplay></video><div class="qpos-camln"></div></div>' +
        '<div class="qpos-cammsg" id="posCamMsg">بنفتح الكاميرا…</div>' +
        '<div class="qpos-camhint">لو الكاميرا مش متاحة، اكتب الباركود في خانة البحث أو استخدم قارئ باركود — نفس النتيجة.</div>',
      onMount: function (h) {
        var c = h.querySelector('#qmCancel');
        if (c) c.style.display = 'none';
        setTimeout(startCam, 60);
      }
    });
    var watch = setInterval(function () {
      if (!document.getElementById('posVid')) { clearInterval(watch); stopCam(); }
    }, 400);
  }

  /* ============================ 16) الاختصارات وقارئ باركود ============================ */
  function installKeys() {
    if (window.__qposKeys) return;
    window.__qposKeys = 1;
    document.addEventListener('keydown', function (e) {
      if (!$id('posWrap')) return;
      var tag = (e.target && e.target.tagName) || '';
      var inField = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      if (e.key === 'F2') {
        e.preventDefault();
        if (state.open) sheet(false);
        var q = $id('posQ');
        if (q) { q.focus(); try { q.select(); } catch (e2) {} }
        return;
      }
      if (e.key === 'Escape') {
        if (document.getElementById('posVid')) return;
        if (state.open) { e.preventDefault(); sheet(false); return; }
        if (cart.length) { e.preventDefault(); clearCart(); }
        return;
      }
      if (e.key === 'Enter') {
        if (inField || tag === 'BUTTON' || tag === 'A') return;
        if (state.last) { newCustomer(); return; }
        if (!cart.length) return;
        e.preventDefault();
        pay(state.method);
      }
    }, true);
  }
  function installScanner() {
    if (window.__qposUsb) return;
    window.__qposUsb = 1;
    var buf = '', last = 0;
    document.addEventListener('keydown', function (e) {
      if (!$id('posWrap')) return;
      var tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.ctrlKey || e.metaKey || e.altKey) { buf = ''; return; }
      var t = Date.now();
      if (t - last > 100) buf = '';
      last = t;
      if (e.key === 'Enter') {
        if (buf.length >= 6) { e.preventDefault(); addByCode(buf); }
        buf = '';
        return;
      }
      if (e.key && e.key.length === 1) buf += e.key;
      if (buf.length > 64) buf = '';
    }, true);
  }

  /* ============================ 17) التركيب على مسار «كاشير سريع» ============================ */
  function screen() {
    try { return render(); } catch (e) {
      return '<div class="page-head"><div><h1>كاشير سريع</h1></div></div>' +
        '<div class="panel"><div style="padding:18px;font-size:0.8125rem">تعذّر فتح الكاشير: ' + esc(e && e.message) + '</div></div>';
    }
  }
  function install() {
    try {
      if (!window.QQuick) window.QQuick = {};
      if (window.QQuick.cashierView !== screen) window.QQuick.cashierView = screen;
    } catch (e) {}
  }
  window.QPOS = {
    render: screen, install: install, add: add, addByCode: addByCode, pay: pay, print: printLast,
    receipt: receiptDoc, decode: function (ctx, w, h) { return decodeCanvas(ctx, w, h); },
    state: state, cart: function () { return cart.slice(); }, totals: totals
  };
  install();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
  else setTimeout(install, 0);
  window.addEventListener('load', install);
})();
