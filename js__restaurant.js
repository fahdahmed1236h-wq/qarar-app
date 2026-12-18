/* QARAR 2 — المطعم: طلبات ومطبخ ومكونات وتكلفة كل طبق محسوبة من روشتته.
   كل رقم محسوب من مكوناتك وأسعارك وطلباتك المسجلة. بيانات البداية موسومة إنها بداية وتتعدل. */
(function () {
  var KEY = 'rest';
  /* النشاط بيحدد النصوص والبيانات: مطعم ولا كافيه — من تعريف النشاط مش من اسم مكتوب في الكود */
  function V() { try { return window.QVerticals.current() || {}; } catch (e) { return {}; } }
  function NM() { var v = V(); return v.name || 'مطعم'; }
  function isCafe() { return NM() === 'كافيه'; }
  function L() {
    return isCafe()
      ? { biz: 'الكافيه', hub: 'نظرة عامة — الكافيه', kitchen: 'البار', menu: 'المنيو', dish: 'صنف', dishPl: 'أصناف', dishPlDef: 'الأصناف',
          team: 'الباريستا والصالة', chef: 'باريستا', chefRe: 'باريستا|كافيه|بار', place: 'الترابيزة', icon: '☕' }
      : { biz: 'المطعم', hub: 'نظرة عامة — المطعم', kitchen: 'المطبخ', menu: 'المنيو', dish: 'طبق', dishPl: 'أطباق', dishPlDef: 'الأطباق',
          team: 'الشيف والصالة', chef: 'شيف', chefRe: 'شيف|مطبخ|طباخ', place: 'الطاولة', icon: '🍽️' };
  }
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function K() { try { return window.QBranch ? window.QBranch.key(KEY) : KEY; } catch (e) { return KEY; } }
  function mins(ts) { return Math.max(0, Math.round((Date.now() - new Date(ts).getTime()) / 60000)); }

  function blank() {
    var cafe = isCafe();
    return { settings: { name: cafe ? 'كافيه' : 'مطعم', phone: '', addr: '',
        waitWarn: cafe ? 10 : 20, deadDays: 30 },
      seeded: false, demoType: '', ing: [], dishes: [], orders: [], log: [] };
  }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.settings = Object.assign(blank().settings, p.settings || {});
    p.ing = p.ing || []; p.dishes = p.dishes || []; p.orders = p.orders || []; p.log = p.log || [];
    /* مفيش بيانات وهمية: بنبدأ فاضي. أي بيانات قديمة اتزرعت قبل كده بتتشال أول مرة بس،
       وبعدها مفيش أي زرع تلقائي. */
    if (!p.seeded) { p.seeded = true; p.demoType = NM(); save(p); }
    else if (p.demoType && p.demoType !== NM() && !p.orders.length) {
      p.ing = []; p.dishes = []; p.log = []; p.demoType = NM(); save(p);
    }
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  /* بيانات البداية: مكونات وأطباق وروشتة كل طبق — كلها قابلة للتعديل */
  function seed(p) { if (isCafe()) return seedCafe(p);
    var I = [
      ['لحمة مفرومة', 'كجم', 26, 380, 8], ['فراخ', 'كجم', 22, 120, 8], ['لحمة ضاني', 'كجم', 9, 420, 5],
      ['بامية', 'كجم', 7, 60, 4], ['باذنجان', 'كجم', 9, 25, 4], ['طماطم', 'كجم', 14, 18, 5],
      ['خيار', 'كجم', 6, 20, 3], ['بصل', 'كجم', 15, 15, 4], ['أرز', 'كجم', 30, 34, 8],
      ['مكرونة', 'كجم', 12, 28, 5], ['لبن', 'لتر', 18, 32, 6], ['دقيق', 'كجم', 10, 22, 4],
      ['طحينة', 'كجم', 3, 140, 1], ['عدس', 'كجم', 6, 45, 3], ['بهارات', 'كجم', 2, 260, 1],
      ['ليمون', 'كجم', 4, 30, 2], ['زبادي', 'كجم', 5, 45, 2], ['صلصة', 'كجم', 8, 38, 3],
      ['مياه 1 لتر', 'علبة', 60, 5, 24], ['بيبسي', 'علبة', 48, 11, 24], ['مانجو', 'كجم', 6, 40, 3],
      ['سكر', 'كجم', 12, 30, 4]
    ];
    I.forEach(function (x, i) {
      p.ing.push({ id: 'IG-' + ('00' + (i + 1)).slice(-3), name: x[0], unit: x[1], qty: x[2], cost: x[3], min: x[4], added: today() });
    });
    function ig(name) { return p.ing.filter(function (x) { return x.name === name; })[0].id; }
    var D = [
      ['كفتة مشوية', 'مشويات', 180, [['لحمة مفرومة', 0.25], ['بصل', 0.05], ['بهارات', 0.01]], 15],
      ['شيش طاووق', 'مشويات', 190, [['فراخ', 0.3], ['زبادي', 0.05], ['ليمون', 0.02]], 18],
      ['ريش ضاني', 'مشويات', 320, [['لحمة ضاني', 0.35], ['بهارات', 0.01]], 22],
      ['طاجن بامية', 'طواجن', 210, [['بامية', 0.2], ['لحمة مفرومة', 0.15], ['صلصة', 0.1]], 25],
      ['طاجن مسقعة', 'طواجن', 140, [['باذنجان', 0.2], ['صلصة', 0.1], ['بصل', 0.05]], 20],
      ['أرز معمر', 'أرز ومكرونة', 95, [['أرز', 0.15], ['لبن', 0.1], ['لحمة مفرومة', 0.05]], 20],
      ['مكرونة بشاميل', 'أرز ومكرونة', 120, [['مكرونة', 0.15], ['لبن', 0.1], ['لحمة مفرومة', 0.05], ['دقيق', 0.02]], 22],
      ['سلطة بلدي', 'مقبلات', 45, [['خيار', 0.1], ['طماطم', 0.1], ['بصل', 0.05]], 5],
      ['بابا غنوج', 'مقبلات', 55, [['باذنجان', 0.15], ['طحينة', 0.03]], 8],
      ['شوربة عدس', 'مقبلات', 50, [['عدس', 0.08], ['بصل', 0.02]], 10],
      ['مياه 1 لتر', 'مشروبات', 15, [['مياه 1 لتر', 1]], 0],
      ['بيبسي', 'مشروبات', 25, [['بيبسي', 1]], 0],
      ['عصير مانجو', 'مشروبات', 45, [['مانجو', 0.2], ['سكر', 0.02]], 6],
      ['أم علي', 'حلو', 85, [['لبن', 0.2], ['سكر', 0.03], ['دقيق', 0.02]], 12],
      ['رز بلبن', 'حلو', 60, [['أرز', 0.08], ['لبن', 0.15], ['سكر', 0.02]], 10]
    ];
    D.forEach(function (d, i) {
      p.dishes.push({ id: 'DS-' + ('00' + (i + 1)).slice(-3), name: d[0], cat: d[1], price: d[2],
        recipe: d[3].map(function (r) { return { ingId: ig(r[0]), qty: r[1] }; }), prep: d[4], active: true, added: today() });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بيانات بداية ' + L().biz + ': ' + p.dishes.length + ' ' + L().dish + ' و' + p.ing.length + ' مكون — عدّلها من شاشة المكونات' });
  }

  /* بيانات بداية الكافيه: مكونات البار وأصناف المنيو بروشتة كل صنف */
  function seedCafe(p) {
    var I = [
      ['بن إسبريسو', 'كجم', 6, 480, 2], ['حليب', 'لتر', 40, 32, 10], ['كريمة خفق', 'لتر', 6, 90, 2],
      ['سكر', 'كجم', 12, 30, 4], ['شوكولاتة', 'كجم', 3, 320, 1], ['كاكاو', 'كجم', 2, 260, 1],
      ['شاي', 'كجم', 2, 180, 1], ['نعناع', 'كجم', 1, 40, 0.5], ['ليمون', 'كجم', 4, 30, 1],
      ['برتقال', 'كجم', 10, 18, 3], ['مانجو', 'كجم', 5, 40, 2], ['دقيق', 'كجم', 10, 22, 3],
      ['زبدة', 'كجم', 4, 260, 1], ['بيض', 'علبة 30', 8, 75, 3], ['فانيليا', 'كجم', 1, 300, 0.5],
      ['جبنة كريمي', 'كجم', 3, 220, 1], ['مياه 1 لتر', 'علبة', 48, 5, 24], ['بيبسي', 'علبة', 36, 11, 24],
      ['أكواب ورقية', 'علبة 50', 20, 45, 6], ['مكسرات', 'كجم', 2, 340, 0.5]
    ];
    I.forEach(function (x, i) {
      p.ing.push({ id: 'IG-' + ('00' + (i + 1)).slice(-3), name: x[0], unit: x[1], qty: x[2], cost: x[3], min: x[4], added: today() });
    });
    function ig(name) { return p.ing.filter(function (x) { return x.name === name; })[0].id; }
    var D = [
      ['إسبريسو', 'قهوة', 45, [['بن إسبريسو', 0.018], ['أكواب ورقية', 0.02]], 3],
      ['كابتشينو', 'قهوة', 65, [['بن إسبريسو', 0.018], ['حليب', 0.15], ['أكواب ورقية', 0.02]], 4],
      ['لاتيه', 'قهوة', 70, [['بن إسبريسو', 0.018], ['حليب', 0.22], ['أكواب ورقية', 0.02]], 4],
      ['قهوة تركي', 'قهوة', 40, [['بن إسبريسو', 0.012], ['سكر', 0.005], ['أكواب ورقية', 0.02]], 4],
      ['موكا', 'قهوة', 85, [['بن إسبريسو', 0.018], ['حليب', 0.15], ['شوكولاتة', 0.03], ['كريمة خفق', 0.03]], 6],
      ['هوت شوكليت', 'مشروبات', 75, [['شوكولاتة', 0.04], ['حليب', 0.2], ['كاكاو', 0.005]], 5],
      ['شاي بالنعناع', 'مشروبات', 35, [['شاي', 0.005], ['نعناع', 0.005], ['سكر', 0.008]], 3],
      ['عصير برتقال', 'عصير', 60, [['برتقال', 0.4]], 4],
      ['عصير مانجو', 'عصير', 70, [['مانجو', 0.2], ['سكر', 0.02]], 5],
      ['ليمون بالنعناع', 'عصير', 50, [['ليمون', 0.08], ['نعناع', 0.005], ['سكر', 0.015]], 4],
      ['كرواسون', 'مخبوزات', 45, [['دقيق', 0.08], ['زبدة', 0.03]], 10],
      ['تشيز كيك', 'حلو', 95, [['جبنة كريمي', 0.09], ['دقيق', 0.02], ['سكر', 0.02], ['بيض', 0.06]], 15],
      ['كوكيز', 'حلو', 40, [['دقيق', 0.05], ['زبدة', 0.02], ['شوكولاتة', 0.02], ['سكر', 0.015]], 8],
      ['مياه 1 لتر', 'مشروبات', 15, [['مياه 1 لتر', 1]], 0],
      ['بيبسي', 'مشروبات', 25, [['بيبسي', 1]], 0]
    ];
    D.forEach(function (d, i) {
      p.dishes.push({ id: 'DS-' + ('00' + (i + 1)).slice(-3), name: d[0], cat: d[1], price: d[2],
        recipe: d[3].map(function (r) { return { ingId: ig(r[0]), qty: r[1] }; }), prep: d[4], active: true, added: today() });
    });
    p.log.push({ ts: new Date().toISOString(), txt: 'بيانات بداية ' + L().biz + ': ' + p.dishes.length + ' ' + L().dish + ' و' + p.ing.length + ' مكون — عدّلها من شاشة المكونات' });
  }

  /* ---------- حسابات ---------- */
  function ingById(p, id) { return p.ing.filter(function (x) { return x.id === id; })[0]; }
  function dishCost(p, d) {
    return (d.recipe || []).reduce(function (a, r) {
      var i = ingById(p, r.ingId);
      return a + (i ? i.cost * r.qty : 0);
    }, 0);
  }
  function dishMax(p, d) {
    /* كام طبق تقدر تعمله من المخزون الحالي */
    if (!(d.recipe || []).length) return 0;
    var m = Infinity;
    d.recipe.forEach(function (r) { var i = ingById(p, r.ingId); var can = i ? Math.floor((i.qty || 0) / (r.qty || 1)) : 0; if (can < m) m = can; });
    return m === Infinity ? 0 : m;
  }
  function openOrders(p) { return p.orders.filter(function (o) { return o.status !== 'مسلّم'; }); }
  function soldOrders(p) { return p.orders.filter(function (o) { return o.status === 'مسلّم'; }); }

  function stats() {
    var p = load(), d0 = today(), m0 = d0.slice(0, 7);
    var done = soldOrders(p);
    var td = done.filter(function (o) { return (o.ts || '').slice(0, 10) === d0; });
    var mo = done.filter(function (o) { return (o.ts || '').slice(0, 7) === m0; });
    function sum(L, k) { return L.reduce(function (a, o) { return a + (o[k] || 0); }, 0); }
    return {
      dishes: p.dishes.length, ing: p.ing.length,
      open: openOrders(p).length, kitchen: p.orders.filter(function (o) { return o.status === 'جاري'; }).length,
      ready: p.orders.filter(function (o) { return o.status === 'جاهز'; }).length,
      todayCount: td.length, todayTotal: sum(td, 'total'), todayCost: sum(td, 'cost'),
      monthCount: mo.length, monthTotal: sum(mo, 'total'), monthCost: sum(mo, 'cost'),
      stockValue: p.ing.reduce(function (a, i) { return a + i.qty * i.cost; }, 0),
      lowIng: p.ing.filter(function (i) { return i.qty <= i.min; }).length,
      settings: p.settings
    };
  }

  function rules() {
    var p = load(), out = [];
    var losing = p.dishes.filter(function (d) { return dishCost(p, d) > d.price; });
    losing.slice(0, 3).forEach(function (d) {
      out.push({ t: L().dish + ' بيخسر: ' + d.name, d: 'تكلفة مكوناته ' + money(dishCost(p, d)) + ' وسعره ' + money(d.price) + ' — ارفع السعر أو راجع الكميات في الروشتة', c: 'red', go: 'rest-report' });
    });
    var low = p.ing.filter(function (i) { return i.qty <= i.min; });
    low.slice(0, 3).forEach(function (i) {
      out.push({ t: 'مكون قرب يخلص: ' + i.name, d: 'فاضل ' + fmt(i.qty) + ' ' + i.unit + ' والحد الأدنى ' + fmt(i.min) + ' ' + i.unit + ' — اطلبه قبل خدمة الليل', c: 'orange', go: 'rest-stock' });
    });
    if (low.length > 3) out.push({ t: 'و' + fmt(low.length - 3) + ' مكون كمان قرب يخلص', d: 'إجمالي المكونات تحت الحد ' + fmt(low.length), c: 'orange', go: 'rest-stock' });
    var late = openOrders(p).filter(function (o) { return mins(o.ts) >= p.settings.waitWarn; });
    if (late.length) out.push({ t: 'طلبات مستنية', d: fmt(late.length) + ' طلب عدّى ' + fmt(p.settings.waitWarn) + ' دقيقة في ' + L().kitchen + ' — أقدمهم ' + fmt(mins(late[0].ts)) + ' دقيقة', c: 'red', go: 'rest-kitchen' });
    var blocked = p.dishes.filter(function (d) { return d.active && dishMax(p, d) === 0; });
    if (blocked.length) out.push({ t: L().dishPl + ' مش متاحة', d: fmt(blocked.length) + ' ' + L().dish + ' مكوناته خلصت (مثال: ' + blocked[0].name + ') — اشتري المكونات أو وقّف ' + L().dish + ' من المنيو', c: 'orange', go: 'rest-stock' });
    if (!out.length) out.push({ t: 'الدنيا مظبوطة', d: 'مفيش مكون تحت الحد ولا ' + L().dish + ' بيخسر ولا طلب متأخر', c: 'green', go: 'rest-stock' });
    return out;
  }

  /* ---------- السلة ---------- */
  function cart() { window.__rc = window.__rc || []; return window.__rc; }
  function addDish(id) {
    var p = load(), d = p.dishes.filter(function (x) { return x.id === id; })[0];
    if (!d) return;
    var max = dishMax(p, d);
    var c = cart(), l = c.filter(function (x) { return x.id === id; })[0];
    if (l) { if (l.qty < max) l.qty++; }
    else c.push({ id: d.id, name: d.name, price: d.price, cost: dishCost(p, d), qty: 1, max: max });
    paintCart();
  }
  function paintCart() {
    var host = $('rCart'); if (!host) return;
    var C = cart();
    if (!C.length) { host.innerHTML = '<div style="padding:16px;color:var(--muted);font-size:12.5px">الطلب فاضي — اختار من المنيو.</div>'; paintTot(); return; }
    host.innerHTML = C.map(function (l, i) {
      return '<div style="display:flex;align-items:center;gap:8px;padding:9px 12px;border-top:1px solid var(--border)">' +
        '<div style="flex:1"><b style="font-size:12.5px">' + esc(l.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + money(l.price) + ' · يكفي ' + fmt(l.max) + ' ' + L().dish + '</div></div>' +
        '<input class="input" data-rq="' + i + '" value="' + l.qty + '" inputmode="numeric" style="width:60px;text-align:center;padding:6px">' +
        '<span class="mono" style="font-size:11.5px;color:var(--gold);min-width:60px;text-align:left">' + money(l.price * l.qty) + '</span>' +
        '<button class="btn sm" data-rdel="' + i + '">شيل</button></div>';
    }).join('');
    paintTot();
    host.querySelectorAll('[data-rdel]').forEach(function (b) { b.onclick = function () { cart().splice(Number(this.getAttribute('data-rdel')), 1); paintCart(); }; });
    host.querySelectorAll('[data-rq]').forEach(function (b) {
      b.onchange = function () {
        var i = Number(this.getAttribute('data-rq'));
        cart()[i].qty = Math.max(1, Math.min(Number(this.value) || 1, cart()[i].max || 1));
        paintCart();
      };
    });
  }
  function cartTotal() { return cart().reduce(function (a, l) { return a + l.price * l.qty; }, 0); }
  function cartCost() { return cart().reduce(function (a, l) { return a + l.cost * l.qty; }, 0); }
  function paintTot() {
    var t = $('rTotal'); if (t) t.textContent = money(cartTotal());
    var c = $('rCount'); if (c) c.textContent = fmt(cart().reduce(function (a, l) { return a + l.qty; }, 0)) + ' ' + L().dish;
  }

  function makeOrder(status) {
    var p = load(), C = cart();
    if (!C.length) return { ok: false, msg: 'الطلب فاضي' };
    var short = C.filter(function (l) { return l.qty > l.max; });
    if (short.length) return { ok: false, msg: 'المكونات مش كفاية لـ ' + short[0].name };
    var o = {
      id: uid('OR'), ts: new Date().toISOString(),
      type: (($('rType') || {}).value) || 'صالة',
      table: (($('rTable') || {}).value || '').trim() || (($('rType') || {}).value === 'دليفري' ? 'دليفري' : '—'),
      lines: C.map(function (l) { return { dishId: l.id, name: l.name, qty: l.qty, price: l.price, cost: l.cost }; }),
      total: cartTotal(), cost: cartCost(), status: status, paid: status === 'مسلّم' ? cartTotal() : 0
    };
    p.orders.push(o);
    if (status === 'مسلّم') deduct(p, o);
    p.log.push({ ts: o.ts, txt: (status === 'مسلّم' ? 'طلب مسلّم ' : 'طلب للمطبخ ') + o.id + ' — ' + money(o.total) });
    save(p);
    window.__rc = [];
    return { ok: true, order: o };
  }
  function deduct(p, o) {
    o.lines.forEach(function (l) {
      var d = p.dishes.filter(function (x) { return x.id === l.dishId; })[0];
      if (!d) return;
      (d.recipe || []).forEach(function (r) {
        var i = ingById(p, r.ingId);
        if (i) i.qty = Math.max(0, Math.round((i.qty - r.qty * l.qty) * 1000) / 1000);
      });
    });
  }
  function deliver(id) {
    var p = load(), o = p.orders.filter(function (x) { return x.id === id; })[0];
    if (!o || o.status === 'مسلّم') return;
    o.status = 'مسلّم'; o.paid = o.total; o.deliveredAt = new Date().toISOString();
    deduct(p, o);
    p.log.push({ ts: o.deliveredAt, txt: 'تسليم ' + o.id + ' — ' + money(o.total) });
    save(p);
  }

  /* ---------- الشاشات ---------- */
  function head(t, d, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + d + '</div></div><div style="display:flex;gap:8px;align-items:center">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }

  function viewOrders() {
    var p = load(), S = stats();
    var cats = [];
    p.dishes.forEach(function (d) { if (cats.indexOf(d.cat) < 0) cats.push(d.cat); });
    var cat = window.__rCat || 'الكل';
    var list = p.dishes.filter(function (d) { return d.active && (cat === 'الكل' || d.cat === cat); });
    var menu = list.map(function (d) {
      var max = dishMax(p, d), cost = dishCost(p, d);
      return '<div class="panel" style="padding:10px 12px;display:flex;flex-direction:column;min-height:112px"><div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px">' +
        '<div><b style="font-size:12.5px">' + esc(d.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(d.cat) + ' · تكلفة ' + money(cost) + ' · ' + fmt(d.prep) + ' دقيقة</div></div>' +
        '<b class="num" style="color:var(--gold);font-size:13px">' + money(d.price) + '</b></div>' +
        '<div style="display:flex;align-items:center;gap:6px;margin-top:auto;padding-top:8px">' +
        '<span class="tag ' + (max <= 0 ? 'bad' : (max < 5 ? 'warn' : 'ok')) + '">' + (max <= 0 ? 'مش متاح' : 'يكفي ' + fmt(max) + ' ' + L().dish) + '</span>' +
        '<span class="spacer" style="flex:1"></span>' +
        '<button class="btn sm" data-radd="' + esc(d.id) + '"' + (max <= 0 ? ' disabled' : '') + '>ضيف</button></div></div>';
    }).join('') || '<div style="padding:16px;color:var(--muted)">مفيش ' + L().dishPl + ' في التصنيف ده.</div>';

    var open = openOrders(p).slice().sort(function (a, b) { return a.ts < b.ts ? 1 : -1; }).slice(0, 6);
    var openRows = open.length ? open.map(function (o) {
      var m = mins(o.ts);
      return '<tr><td class="mono" style="font-size:11px">' + esc(o.id) + '</td><td>' + esc(o.table) + '<div style="font-size:10.5px;color:var(--dim)">' + esc(o.type) + '</div></td>' +
        '<td class="num">' + fmt(o.lines.length) + '</td><td class="num">' + money(o.total) + '</td>' +
        '<td><span class="tag ' + (o.status === 'جاهز' ? 'warn' : (m >= p.settings.waitWarn ? 'bad' : 'ok')) + '">' + esc(o.status) + ' · ' + fmt(m) + ' دقيقة</span></td>' +
        '<td><button class="btn sm" data-rdeliver="' + esc(o.id) + '">تسليم</button></td></tr>';
    }).join('') : '<tr><td colspan="6" style="padding:16px;color:var(--muted)">مفيش طلبات مفتوحة — أول طلب هيظهر هنا.</td></tr>';

    return head(L().biz + ' — الطلبات', 'اختار ' + L().dishPl + '، حدّد ' + L().place + ' أو التيك أواي، وابعت لـ' + L().kitchen + ' أو سلّم على طول. المكونات بتتخصم وقت التسليم.',
      '<button class="btn" data-go="rest-kitchen">' + L().kitchen + '</button><button class="btn primary" data-go="rest-stock">المكونات</button>',
      '<span class="chip gold">' + esc(p.settings.name) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات النهارده', money(S.todayTotal), fmt(S.todayCount) + ' طلب مسلّم', S.todayTotal ? 'gold' : '') +
      kpi('مكسب النهارده', money(S.todayTotal - S.todayCost), 'بيع ناقص تكلفة المكونات', (S.todayTotal - S.todayCost) > 0 ? 'green' : '') +
      kpi('طلبات مفتوحة', fmt(S.open), fmt(S.kitchen) + ' في ' + L().kitchen + ' · ' + fmt(S.ready) + ' جاهز', S.open ? 'orange' : 'green') +
      kpi('مبيعات الشهر', money(S.monthTotal), fmt(S.monthCount) + ' طلب', 'blue') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>' + L().menu + '</h2><div class="spacer"></div><span class="chip">' + fmt(p.dishes.length) + ' ' + L().dish + '</span></div>' +
      '<div style="padding:10px 14px;border-bottom:1px solid var(--line);display:flex;gap:6px;flex-wrap:wrap">' +
      ['الكل'].concat(cats).map(function (c) { return '<button class="btn sm' + (cat === c ? ' primary' : '') + '" data-rcat="' + esc(c) + '">' + esc(c) + '</button>'; }).join(' ') + '</div>' +
      '<div style="padding:12px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px;max-height:520px;overflow:auto">' + menu + '</div></div>' +
      '<div class="panel"><div class="panel-head"><h2>الطلب</h2><div class="spacer"></div><span class="chip gold" id="rCount">0 ' + L().dish + '</span></div>' +
      '<div id="rCart"></div>' +
      '<div style="padding:12px 14px;border-top:1px solid var(--line)">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px"><span style="font-size:12px;color:var(--muted)">الإجمالي</span><b class="num" id="rTotal" style="font-size:20px;color:var(--gold)">0 ج</b></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">' +
      '<label><div class="fl">نوع الطلب</div><select class="input" id="rType"><option>صالة</option><option>تيك أواي</option><option>دليفري</option></select></label>' +
      '<label><div class="fl">' + L().place + ' / العميل</div><input class="input" id="rTable" placeholder="مثال: ' + L().place + ' 4"></label></div>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><button class="btn" id="rSend">لـ' + L().kitchen + '</button>' +
      '<button class="btn primary" id="rSell">تسليم وتحصيل</button></div>' +
      '<div id="rMsg" style="font-size:11.5px;color:var(--muted);margin-top:8px;min-height:16px"></div></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>طلبات مفتوحة</h2><div class="spacer"></div><span class="chip">' + fmt(S.open) + ' طلب</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>رقم</th><th>الطاولة</th><th>أطباق</th><th>الإجمالي</th><th>الحالة والوقت</th><th></th></tr></thead><tbody>' + openRows + '</tbody></table></div></div>';
  }

  function viewKitchen() {
    var p = load();
    var O = openOrders(p).slice().sort(function (a, b) { return a.ts < b.ts ? -1 : 1; });
    var cards = O.map(function (o) {
      var m = mins(o.ts), late = m >= p.settings.waitWarn;
      return '<div class="panel" style="padding:12px 14px;border-color:' + (late ? 'rgba(255,90,90,.45)' : 'var(--line)') + '">' +
        '<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:13px">' + esc(o.table) + '</b>' +
        '<span class="tag ' + (o.status === 'جاهز' ? 'warn' : (late ? 'bad' : 'ok')) + '">' + esc(o.status) + ' · ' + fmt(m) + ' دقيقة</span></div>' +
        '<div style="font-size:11px;color:var(--dim);margin-top:2px">' + esc(o.id) + ' · ' + esc(o.type) + '</div>' +
        '<ol style="margin:8px 0 0;padding-inline-start:18px;font-size:12px;line-height:1.9">' +
        o.lines.map(function (l) { return '<li>' + esc(l.name) + ' × ' + fmt(l.qty) + '</li>'; }).join('') + '</ol>' +
        '<div style="display:flex;gap:6px;margin-top:10px">' +
        (o.status === 'جاري' ? '<button class="btn sm" data-rready="' + esc(o.id) + '">جاهز</button>' : '') +
        '<button class="btn sm primary" data-rdeliver="' + esc(o.id) + '">تسليم</button></div></div>';
    }).join('') || '<div class="panel" style="padding:16px;color:var(--muted)">' + L().kitchen + ' فاضي — مفيش طلبات مستنية.</div>';
    var team = [];
    try { team = (window.QOps ? window.QOps.load().employees : []).filter(function (e) { return e.status !== 'موقوف'; }); } catch (e) { team = []; }
    var chefs = team.filter(function (e) { return new RegExp(L().chefRe).test((e.role || '') + (e.name || '')); });
    var teamHtml = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>فريق ' + L().kitchen + '</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(chefs.length) + ' ' + L().chef + ' · ' + fmt(team.length) + ' موظف</span></div>' +
      '<div style="padding:12px 14px;font-size:12px;line-height:2;color:var(--text-2)">' +
      (chefs.length ? chefs.map(function (e) { return '• ' + esc(e.name) + ' — ' + esc(e.role || L().chef); }).join('<br>')
        : 'مفيش ' + L().chef + ' مسجل باسمه. ضيف الموظفين وأدوارهم من شاشة الموظفين، والدور اللي فيه «' + L().chef + '» أو «' + L().kitchen + '» بيتحسب هنا.') +
      '</div></div>';
    return head(L().kitchen, 'كل طلب مفتوح بوقته. الأحمر = عدّى ' + fmt(p.settings.waitWarn) + ' دقيقة.',
      '<button class="btn" data-go="rest">رجع للطلبات</button>', '<span class="chip gold">' + fmt(O.length) + ' طلب</span>') +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;align-items:start">' + cards + '</div>' + teamHtml;
  }

  function viewStock() {
    var p = load(), S = stats();
    var ingRows = p.ing.slice().sort(function (a, b) { return (a.qty / (a.min || 1)) - (b.qty / (b.min || 1)); }).map(function (i) {
      var low = i.qty <= i.min;
      return '<tr><td><b>' + esc(i.name) + '</b></td><td class="num">' + fmt(i.qty) + ' ' + esc(i.unit) + '</td>' +
        '<td class="num" style="color:' + (low ? 'var(--red)' : 'inherit') + '">' + fmt(i.min) + '</td>' +
        '<td class="num">' + money(i.cost) + '</td><td class="num">' + money(i.qty * i.cost) + '</td>' +
        '<td>' + (low ? '<span class="tag bad">اطلبه</span>' : '<span class="tag ok">تمام</span>') + '</td></tr>';
    }).join('') || '<tr><td colspan="6" style="padding:16px;color:var(--muted)">مفيش مكونات.</td></tr>';

    var dishRows = p.dishes.map(function (d) {
      var c = dishCost(p, d), m = dishMax(p, d), margin = d.price ? Math.round((d.price - c) / d.price * 100) : 0;
      return '<tr><td><b>' + esc(d.name) + '</b><div style="font-size:10.5px;color:var(--dim)">' + esc(d.cat) + '</div></td>' +
        '<td class="num">' + money(c) + '</td><td class="num">' + money(d.price) + '</td>' +
        '<td class="num" style="color:' + (c > d.price ? 'var(--red)' : 'var(--green)') + '">' + (d.price ? fmt(margin) + '%' : '—') + '</td>' +
        '<td class="num">' + (m <= 0 ? '<span class="tag bad">مش متاح</span>' : fmt(m) + ' ' + L().dish) + '</td>' +
        '<td style="font-size:10.5px;color:var(--dim)">' + (d.recipe || []).map(function (r) { var i = ingById(p, r.ingId); return i ? esc(i.name) + ' ' + fmt(r.qty) + ' ' + esc(i.unit) : ''; }).join(' · ') + '</td></tr>';
    }).join('');

    return head('المكونات و' + L().dishPlDef, 'كميات المكونات وسعرها، وتكلفة كل ' + L().dish + ' محسوبة من روشتته — مش تقدير.',
      '<button class="btn" data-go="rest">رجع للطلبات</button>', '<span class="chip gold">' + fmt(S.lowIng) + ' مكون تحت الحد</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('قيمة المخزون', money(S.stockValue), fmt(S.ing) + ' مكون', 'blue') +
      kpi('مكونات تحت الحد', fmt(S.lowIng), S.lowIng ? 'محتاجة طلب' : 'كله تمام', S.lowIng ? 'red' : 'green') +
      kpi(L().dishPl + ' على المنيو', fmt(p.dishes.length), 'بتكلفة محسوبة', 'gold') +
      kpi(L().dishPl + ' مش متاحة', fmt(p.dishes.filter(function (d) { return dishMax(p, d) === 0; }).length), 'مكوناتها خلصت', 'orange') + '</div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>المكونات</h2><div class="spacer"></div><span class="chip">' + fmt(p.ing.length) + ' مكون</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>المكون</th><th>الكمية</th><th>الحد الأدنى</th><th>سعر الوحدة</th><th>القيمة</th><th></th></tr></thead><tbody>' + ingRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>' + L().dishPlDef + ' وتكلفتها</h2><div class="spacer"></div><span class="chip">من الروشتة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>' + L().dish + '</th><th>التكلفة</th><th>السعر</th><th>الهامش</th><th>يكفي كام ' + L().dish + '</th><th>المكونات</th></tr></thead><tbody>' + dishRows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>ضيف مكون</h2><div class="spacer"></div><span class="chip">بيتحفظ فورًا</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(5,1fr);gap:10px">' +
      '<label><div class="fl">المكون</div><input class="input" id="gName" placeholder="مثال: فراخ"></label>' +
      '<label><div class="fl">الوحدة</div><input class="input" id="gUnit" placeholder="كجم / لتر / علبة"></label>' +
      '<label><div class="fl">الكمية</div><input class="input" id="gQty" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">سعر الوحدة</div><input class="input" id="gCost" inputmode="decimal" placeholder="0"></label>' +
      '<label><div class="fl">الحد الأدنى</div><input class="input" id="gMin" inputmode="decimal" placeholder="0"></label>' +
      '<div style="display:flex;align-items:flex-end"><button class="btn primary" id="gAdd">ضيف</button></div></div></div>';
  }

  function viewReport() {
    var p = load(), S = stats();
    var byDish = {};
    soldOrders(p).forEach(function (o) { o.lines.forEach(function (l) { byDish[l.name] = (byDish[l.name] || 0) + l.qty; }); });
    var top = Object.keys(byDish).map(function (k) { return [k, byDish[k]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 6);
    var maxQ = top.length ? top[0][1] : 1;
    var topHtml = top.length ? top.map(function (t) {
      return '<div style="padding:8px 14px;border-top:1px solid var(--border)"><div style="display:flex;justify-content:space-between;font-size:12px"><b>' + esc(t[0]) + '</b><span class="num">' + fmt(t[1]) + ' ' + L().dish + '</span></div>' +
        '<div style="height:6px;background:var(--surface-2);border-radius:4px;margin-top:6px"><div style="height:6px;width:' + Math.round(t[1] / maxQ * 100) + '%;background:var(--gold);border-radius:4px"></div></div></div>';
    }).join('') : '<div style="padding:16px;color:var(--muted)">مفيش طلبات مسلّمة لسه.</div>';

    var losing = p.dishes.filter(function (d) { return dishCost(p, d) > d.price; });
    var loseHtml = losing.length ? losing.map(function (d) {
      return '<tr><td><b>' + esc(d.name) + '</b></td><td class="num">' + money(dishCost(p, d)) + '</td><td class="num">' + money(d.price) + '</td>' +
        '<td class="num" style="color:var(--red)">' + money(dishCost(p, d) - d.price) + '</td></tr>';
    }).join('') : '<tr><td colspan="4" style="padding:16px;color:var(--muted)">مفيش ' + L().dish + ' بيخسر — كل ' + L().dish + ' سعره أعلى من تكلفته.</td></tr>';

    var types = {};
    soldOrders(p).forEach(function (o) { types[o.type] = (types[o.type] || 0) + o.total; });
    var typeHtml = Object.keys(types).length ? Object.keys(types).map(function (k) {
      return '<div style="display:flex;justify-content:space-between;padding:9px 14px;border-top:1px solid var(--border);font-size:12px"><span>' + esc(k) + '</span><b class="num">' + money(types[k]) + '</b></div>';
    }).join('') : '<div style="padding:16px;color:var(--muted)">مفيش مبيعات مسجلة.</div>';

    return head('تقارير ' + L().biz, 'كله من طلباتك ومكوناتك — مفيش تقديرات.', '<button class="btn" data-go="rest">رجع للطلبات</button>', '<span class="chip">' + fmt(S.monthCount) + ' طلب</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات الشهر', money(S.monthTotal), fmt(S.monthCount) + ' طلب', 'gold') +
      kpi('تكلفة المكونات', money(S.monthCost), 'من الروشتات', 'orange') +
      kpi('مكسب الشهر', money(S.monthTotal - S.monthCost), S.monthTotal ? 'هامش ' + fmt(Math.round((S.monthTotal - S.monthCost) / S.monthTotal * 100)) + '%' : 'مفيش مبيعات', (S.monthTotal - S.monthCost) > 0 ? 'green' : '') +
      kpi('متوسط الطلب', money(S.monthCount ? S.monthTotal / S.monthCount : 0), 'من ' + fmt(S.monthCount) + ' طلب', 'blue') + '</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>أكتر ' + L().dishPl + ' بتتباع</h2><div class="spacer"></div><span class="chip">من طلباتك</span></div>' + topHtml + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>مبيعات بأنواع الطلب</h2><div class="spacer"></div><span class="chip">صالة · تيك أواي · دليفري</span></div>' + typeHtml + '</div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>' + L().dishPl + ' بتخسر</h2><div class="spacer"></div><span class="chip">' + fmt(losing.length) + ' ' + L().dish + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>' + L().dish + '</th><th>التكلفة</th><th>السعر</th><th>الفرق</th></tr></thead><tbody>' + loseHtml + '</tbody></table></div></div>';
  }

  function viewHub() {
    var p = load(), S = stats(), R = rules();
    var alerts = R.slice(0, 6).map(function (a) {
      return '<div data-go="' + a.go + '" style="display:flex;align-items:center;gap:12px;padding:12px 14px;border-top:1px solid var(--border);cursor:pointer">' +
        '<span class="tag ' + a.c + '">' + esc(a.t) + '</span><div style="flex:1;font-size:12.5px;color:var(--text-2)">' + esc(a.d) + '</div>' +
        '<span class="go" style="color:var(--gold);font-weight:800">فتح ←</span></div>';
    }).join('');
    var cards = [
      { id: 'rest', t: 'الطلبات', d: 'منيو وطاولات', st: [[money(S.todayTotal), 'النهارده'], [fmt(S.todayCount), 'طلب']] },
      { id: 'rest-kitchen', t: L().kitchen, d: 'طلبات مستنية', st: [[fmt(S.open), 'مفتوح'], [fmt(S.kitchen), 'في التحضير']] },
      { id: 'rest-stock', t: 'المكونات', d: 'كميات وتكلفة', st: [[money(S.stockValue), 'قيمة'], [fmt(S.lowIng), 'تحت الحد']] },
      { id: 'rest-report', t: 'التقارير', d: 'مكسب و' + L().dishPlDef, st: [[money(S.monthTotal - S.monthCost), 'مكسب الشهر'], [fmt(p.dishes.length), L().dish]] },
      { id: 'employees', t: 'الموظفين', d: L().team, st: [[fmt(window.QOps ? window.QOps.stats().employees : 0), 'موظف'], ['—', '']] },
      { id: 'money', t: 'الفلوس', d: 'داخل وخارج', st: [[money(S.monthTotal), 'مبيعات'], ['—', '']] },
      { id: 'decide', t: 'القرار الأمثل', d: 'أسعار المنيو', st: [['—', 'يحتاج بيانات']] },
      { id: 'settings', t: 'الإعدادات', d: 'النشاط والبيانات', st: [[NM(), 'النشاط'], ['محلي', 'التخزين']] }
    ];
    var mods = cards.map(function (m, i) {
      return '<div class="mod" data-go="' + m.id + '"><div class="top"><div class="ico"><span style="font-size:18px">' + L().icon + '</span></div>' +
        '<h3>' + esc(m.t) + '</h3><span class="code">RS-' + ('0' + (i + 1)).slice(-2) + '</span></div>' +
        '<div class="d" style="color:var(--muted);font-size:12px;margin-top:6px">' + esc(m.d) + '</div>' +
        '<div class="stats">' + m.st.map(function (s) { return '<div><b class="num">' + s[0] + '</b><span>' + esc(s[1]) + '</span></div>'; }).join('') + '</div>' +
        '<div class="foot"><span>' + esc(p.settings.name) + '</span><span class="go">فتح ←</span></div></div>';
    }).join('');

    return head(L().hub, [p.settings.name, p.settings.addr, (window.QAr ? window.QAr.date(new Date()) : '')].filter(function(x){return String(x||'').trim()}).map(esc).join(' · '),
      '<button class="btn" data-go="rest-kitchen">' + L().kitchen + '</button><button class="btn primary" data-go="rest">طلب جديد</button>',
      '<span class="chip gold">' + esc(window.QMethods ? window.QMethods.badge() : '') + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('مبيعات النهارده', money(S.todayTotal), fmt(S.todayCount) + ' طلب', 'gold') +
      kpi('مكسب النهارده', money(S.todayTotal - S.todayCost), 'بيع ناقص تكلفة', (S.todayTotal - S.todayCost) > 0 ? 'green' : '') +
      kpi('طلبات مفتوحة', fmt(S.open), fmt(S.kitchen) + ' في ' + L().kitchen, S.open ? 'orange' : 'green') +
      kpi('قيمة المخزون', money(S.stockValue), fmt(S.ing) + ' مكون', 'blue') +
      kpi('مكونات تحت الحد', fmt(S.lowIng), S.lowIng ? 'محتاجة طلب' : 'كله تمام', S.lowIng ? 'red' : 'green') + '</div>' +
      '<div style="display:grid;grid-template-columns:1.25fr 1fr;gap:14px;margin-top:16px">' +
      '<div class="panel"><div class="panel-head"><h2>التنبيهات الذكية</h2><div class="spacer"></div><span class="chip">' + fmt(R.length) + ' تنبيه</span></div>' + alerts + '</div>' +
      '<div class="panel"><div class="panel-head"><h2>' + L().dishPlDef + ' على ' + L().menu + '</h2><div class="spacer"></div><span class="chip gold">' + fmt(p.dishes.length) + ' ' + L().dish + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>' + L().dish + '</th><th>السعر</th><th>التكلفة</th><th>يكفي</th></tr></thead><tbody>' +
      p.dishes.slice(0, 6).map(function (d) { return '<tr><td><b>' + esc(d.name) + '</b></td><td class="num">' + money(d.price) + '</td><td class="num">' + money(dishCost(p, d)) + '</td><td class="num">' + fmt(dishMax(p, d)) + ' ' + L().dish + '</td></tr>'; }).join('') +
      '</tbody></table></div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>وحدات ' + L().biz + '</h2><div class="spacer"></div><span class="chip gold">' + fmt(cards.length) + ' وحدة</span></div>' +
      '<div style="padding:14px" class="mods-grid">' + mods + '</div></div>';
  }

  /* ---------- الربط ---------- */
  function bind() {
    document.querySelectorAll('[data-radd]').forEach(function (b) { b.onclick = function () { addDish(this.getAttribute('data-radd')); }; });
    document.querySelectorAll('[data-rcat]').forEach(function (b) { b.onclick = function () { window.__rCat = this.getAttribute('data-rcat'); window.__qarar2.go('rest'); }; });
    document.querySelectorAll('[data-rdeliver]').forEach(function (b) {
      b.onclick = function () { deliver(this.getAttribute('data-rdeliver')); window.__qarar2.go(stateRoute()); };
    });
    document.querySelectorAll('[data-rready]').forEach(function (b) {
      b.onclick = function () {
        var p = load(), o = p.orders.filter(function (x) { return x.id === this.getAttribute('data-rready'); }.bind(this))[0];
        if (!o) return; o.status = 'جاهز'; save(p); window.__qarar2.go('rest-kitchen');
      };
    });
    paintCart();
    var send = $('rSend'), sell = $('rSell');
    if (send) send.onclick = function () { var r = makeOrder('جاري'); if (!r.ok) { var m = $('rMsg'); if (m) m.textContent = r.msg; return; } window.__qarar2.go('rest-kitchen'); };
    if (sell) sell.onclick = function () { var r = makeOrder('مسلّم'); var m = $('rMsg'); if (!r.ok) { if (m) m.textContent = r.msg; return; } window.__qarar2.go('rest'); var m2 = $('rMsg'); if (m2) m2.textContent = 'تم التسليم والتحصيل — ' + money(r.order.total); };
    var g = $('gAdd');
    if (g) g.onclick = function () {
      var p = load(), nm = ($('gName').value || '').trim();
      if (!nm) { $('gName').focus(); return; }
      p.ing.push({ id: uid('IG'), name: nm, unit: ($('gUnit').value || 'كجم').trim(), qty: Number($('gQty').value) || 0,
        cost: Number($('gCost').value) || 0, min: Number($('gMin').value) || 0, added: today() });
      save(p); window.__qarar2.go('rest-stock');
    };
  }
  function stateRoute() { return window.__lastRoute || 'rest'; }

  window.QRest = { render: function (r) { return r === 'kitchen' ? viewKitchen() : r === 'stock' ? viewStock() : r === 'report' ? viewReport() : viewOrders(); },
    bind: bind, stats: stats, rules: rules, load: load, save: save, viewHub: viewHub, dishCost: dishCost, dishMax: dishMax };
})();
