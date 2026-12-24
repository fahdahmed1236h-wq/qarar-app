/* QARAR 2 — برنامج الولاء (loyalty)
   نقاط لكل فاتورة باسم العميل، والعميل بيستبدلها بخصم على البيعة الجاية.
   بيقرا: QInvoices.all() و QInvoices.calc() — مصدر أرقام الفواتير الوحيد · وعملاء QCRM.customers()
   بيكتب: دفتر نقاط في kv «loyalty.v1» (كسب/استبدال/إلغاء) + خصم على البيعة الجاية في ملاحظة الفاتورة.
   قواعد ثابتة:
   - كل فاتورة بتكسب نقاط مرة واحدة بس — المفتاح هو رقم الفاتورة (idempotent).
   - رصيد العميل = مجموع الدفتر حرفيًا، مفيش رصيد محفوظ لوحده.
   - ممنوع تعديل فاتورة قديمة: الخصم بيتكتب على فاتورة النهاردة بس، ولو الفاتورة ملغية بنعكس نقاطها في الدفتر.
*/
(function () {
  'use strict';

  var ROUTE = 'loyalty';
  var KEY = 'loyalty.v1';
  var TAB = 'balances';
  var Q = '';
  var PICK = '';
  var PTS = '';
  var LAST = null;
  var TMP = null;

  /* تبديل حساب: مسودة شرائح/بحث/عميل مختار/نقاط من حساب ما تتقدمش على إعدادات غيره
     ولا تتحفظ تحته. تصفير ذاكرة بس — صفر كتابة في مخزن الحساب الجديد أثناء التصفير. */
  try {
    window.addEventListener('qarar:account', function () {
      TAB = 'balances'; Q = ''; PICK = ''; PTS = ''; LAST = null; TMP = null;
    });
  } catch (e) {}

  var DEF = {
    pointPerEgp: 10,
    pointValue: 0.25,
    minRedeem: 100,
    tiers: [
      { id: 'bronze', name: 'برونزي', min: 0, mult: 1 },
      { id: 'silver', name: 'فضي', min: 5000, mult: 1.25 },
      { id: 'gold', name: 'ذهبي', min: 20000, mult: 1.5 },
      { id: 'plat', name: 'بلاتيني', min: 50000, mult: 2 }
    ]
  };

  /* ============================ أدوات ============================ */
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { var v = num(n); return Math.round((v + (v >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
  function fmt(n) { var v = Math.round(num(n)); return v.toLocaleString('en-US'); }
  function money(n) {
    var v = r2(n), s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return '\u2066' + (v < 0 ? '-' : '') + s + '\u2069 ج';
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function digits(s) {
    return String(s == null ? '' : s)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 1776); });
  }
  function norm(s) {
    return digits(String(s == null ? '' : s))
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function todayIso() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function nowIso() { return new Date().toISOString(); }
  function arDate(v) {
    if (!v) return '—';
    try { if (window.QAr && window.QAr.date) return window.QAr.date(String(v).slice(0, 10)); } catch (e) {}
    return String(v).slice(0, 10);
  }
  function toast(m) { try { window.QUI.toast(m); } catch (e) {} }
  function go() { try { window.__qarar2.go(ROUTE); } catch (e) {} }
  function audit(t, meta) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, meta || { module: 'loyalty' }); } catch (e) {} }
  function me() {
    try { return (window.QSec && window.QSec.me) ? (window.QSec.me() || { name: '' }) : { name: '' }; } catch (e) { return { name: '' }; }
  }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  function shiftDay(iso, n) {
    var d = new Date(String(iso).slice(0, 10) + 'T12:00:00');
    if (!isFinite(d.getTime())) return iso;
    d.setDate(d.getDate() + n);
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* ============================ التخزين ============================ */
  function rawGet(k) {
    try { if (window.QStore && window.QStore.kv) return window.QStore.kv(k); } catch (e) {}
    try { var v = localStorage.getItem('qarar2.kv.' + k); return v ? JSON.parse(v) : null; } catch (e2) { return null; }
  }
  function rawSet(k, v) {
    try { if (window.QStore && window.QStore.setKv) { var ok = window.QStore.setKv(k, v); return ok !== false; } } catch (e) {}
    try { localStorage.setItem('qarar2.kv.' + k, JSON.stringify(v)); return true; } catch (e2) { return false; }
  }
  function settingsOf(s) {
    s = s && typeof s === 'object' ? s : {};
    var o = {
      pointPerEgp: num(s.pointPerEgp) > 0 ? num(s.pointPerEgp) : DEF.pointPerEgp,
      pointValue: s.pointValue != null ? Math.max(0, num(s.pointValue)) : DEF.pointValue,
      minRedeem: s.minRedeem != null ? Math.max(0, Math.floor(num(s.minRedeem))) : DEF.minRedeem,
      tiers: []
    };
    var t = Array.isArray(s.tiers) && s.tiers.length ? s.tiers : DEF.tiers;
    t.forEach(function (x, i) {
      if (!x) return;
      o.tiers.push({
        id: String(x.id || ('t' + i)),
        name: String(x.name || ('شريحة ' + (i + 1))).trim() || ('شريحة ' + (i + 1)),
        min: Math.max(0, num(x.min)),
        mult: num(x.mult) > 0 ? num(x.mult) : 1
      });
    });
    o.tiers.sort(function (a, b) { return a.min - b.min; });
    return o;
  }
  function db() {
    var d = rawGet(KEY);
    if (!d || typeof d !== 'object') d = {};
    if (!Array.isArray(d.ledger)) d.ledger = [];
    if (!Array.isArray(d.pending)) d.pending = [];
    d.settings = settingsOf(d.settings);
    return d;
  }
  function save(d) { return rawSet(KEY, d); }
  function settings() { return db().settings; }

  function tierFor(spend, s) {
    var t = (s.tiers && s.tiers[0]) || { id: 't0', name: 'برونزي', min: 0, mult: 1 };
    (s.tiers || []).forEach(function (x) { if (spend >= x.min) t = x; });
    return t;
  }

  /* ============================ الفواتير والعملاء ============================ */
  function invoices() {
    try { return (window.QInvoices && window.QInvoices.all) ? (window.QInvoices.all() || []) : []; } catch (e) { return []; }
  }
  function invCalc(x) {
    try { if (window.QInvoices && window.QInvoices.calc) return window.QInvoices.calc(x); } catch (e) {}
    return { total: num(x && x.total), discount: num(x && x.discount), subtotal: num(x && x.subtotal), tax: 0 };
  }
  function invTotal(x) { return num(invCalc(x).total); }
  function invDay(x) { return String((x && (x.date || String(x.at || '').slice(0, 10))) || '').slice(0, 10); }
  function invKey(x) { return String((x && (x.no || x.id)) || ''); }
  function crmCustomers() {
    try { return (window.QCRM && window.QCRM.customers) ? (window.QCRM.customers({}) || []) : []; } catch (e) { return []; }
  }

  /* دليل العملاء: ضمّ عملاء CRM مع أسماء الفواتير، والمفتاح واحد للاتنين */
  function directory() {
    var d = db(), map = {}, byName = {}, byPhone = {};
    function ensure(ck, name, phone, crmId) {
      if (!map[ck]) {
        map[ck] = { key: ck, name: '', phone: '', crmId: '', spend: 0, orders: 0, last: '', lastMove: '', earned: 0, redeemed: 0, balance: 0 };
      }
      var r = map[ck];
      if (!r.name && name) r.name = String(name);
      if (!r.phone && phone) r.phone = String(phone);
      if (!r.crmId && crmId) r.crmId = String(crmId);
      return r;
    }
    crmCustomers().forEach(function (c) {
      if (!c) return;
      var ck = c.id ? 'c:' + c.id : (c.phone ? 'p:' + digits(c.phone) : 'n:' + norm(c.name));
      if (!ck || ck === 'n:') return;
      ensure(ck, c.name, c.phone, c.id || '');
      if (c.name) byName[norm(c.name)] = ck;
      if (c.phone) byPhone[digits(c.phone)] = ck;
    });
    function ckFor(name, phone) {
      var nm = String(name || '').trim(), ph = String(phone || '').trim();
      if (ph && byPhone[digits(ph)]) return byPhone[digits(ph)];
      if (nm && byName[norm(nm)]) return byName[norm(nm)];
      if (ph) return 'p:' + digits(ph);
      if (nm) return 'n:' + norm(nm);
      return '';
    }
    invoices().forEach(function (x) {
      if (!x || x.status === 'ملغية') return;
      var nm = String((x.customer && x.customer.name) || '').trim();
      var ph = String((x.customer && x.customer.phone) || '').trim();
      var ck = ckFor(nm, ph);
      if (!ck) return;
      var r = ensure(ck, nm, ph, '');
      r.spend = r2(r.spend + invTotal(x));
      r.orders++;
      var day = invDay(x);
      if (day > r.last) r.last = day;
    });
    d.ledger.forEach(function (e) {
      var ck = String(e.ck || '');
      if (!ck) return;
      var r = ensure(ck, e.customer || '', '', '');
      var p = num(e.points);
      if (e.kind === 'earn') r.earned += p;
      else if (e.kind === 'reverse') r.earned += p;
      else if (e.kind === 'redeem') r.redeemed += Math.abs(p);
      r.balance += p;
      var day = String(e.date || '');
      if (day > r.lastMove) r.lastMove = day;
    });
    Object.keys(map).forEach(function (k) { map[k].tier = tierFor(map[k].spend, d.settings); });
    return {
      map: map,
      list: Object.keys(map).map(function (k) { return map[k]; }),
      ckFor: ckFor, byName: byName, byPhone: byPhone
    };
  }
  function balanceOf(ck) { var r = directory().map[String(ck || '')]; return r ? r.balance : 0; }

  /* ============================ كسب النقاط (مرة واحدة لكل فاتورة) ============================ */
  function sync() {
    var d = db(), dir = directory(), res = { added: 0, points: 0, reversed: 0, reversedPoints: 0 };
    var earnOf = {}, revOf = {};
    d.ledger.forEach(function (e) {
      if (!e || !e.inv) return;
      if (e.kind === 'earn') earnOf[e.inv] = e;
      if (e.kind === 'reverse') revOf[e.inv] = 1;
    });
    var list = invoices().slice().sort(function (a, b) {
      return String(invDay(a)).localeCompare(String(invDay(b)));
    });
    var dirty = false;
    list.forEach(function (x) {
      var k = invKey(x);
      if (!k) return;
      var nm = String((x.customer && x.customer.name) || '').trim();
      var ph = String((x.customer && x.customer.phone) || '').trim();
      var ck = dir.ckFor(nm, ph);
      if (!ck) return;
      if (x.status === 'ملغية') {
        var e0 = earnOf[k];
        if (e0 && !revOf[k]) {
          var back = -Math.abs(num(e0.points));
          d.ledger.push({
            id: uid('LR'), at: nowIso(), date: invDay(x) || todayIso(), kind: 'reverse',
            ck: ck, customer: nm, points: back, value: 0, inv: k,
            note: 'إلغاء فاتورة ' + k, by: me().name || ''
          });
          revOf[k] = 1; res.reversed++; res.reversedPoints += back; dirty = true;
        }
        return;
      }
      if (earnOf[k]) return;
      var total = invTotal(x);
      if (!(total > 0)) return;
      var rec = dir.map[ck];
      var mult = rec && rec.tier ? (num(rec.tier.mult) || 1) : 1;
      var per = num(d.settings.pointPerEgp) || DEF.pointPerEgp;
      var pts = Math.floor((total / per) * mult);
      if (!(pts > 0)) return;
      d.ledger.push({
        id: uid('LR'), at: nowIso(), date: invDay(x) || todayIso(), kind: 'earn',
        ck: ck, customer: nm, points: pts, value: 0, inv: k,
        note: 'فاتورة ' + k + ' · ' + money(total), by: me().name || ''
      });
      earnOf[k] = true; res.added++; res.points += pts; dirty = true;
    });
    if (dirty) save(d);
    return res;
  }

  /* ============================ الاستبدال ============================ */
  function redeem(ck, points) {
    var d = db(), s = d.settings, dir = directory();
    var rec = dir.map[String(ck || '')];
    if (!rec) return { ok: false, msg: 'اختار عميل الأول' };
    var pts = Math.floor(num(points));
    if (!(pts > 0)) return { ok: false, msg: 'اكتب عدد نقاط أكبر من صفر' };
    if (pts < s.minRedeem) return { ok: false, msg: 'أقل استبدال ' + fmt(s.minRedeem) + ' نقطة' };
    if (pts > rec.balance) return { ok: false, msg: 'رصيد ' + (rec.name || 'العميل') + ' ' + fmt(rec.balance) + ' نقطة بس' };
    var g = { ok: true };
    if (window.QSec && window.QSec.guard) g = window.QSec.guard('money', 'استبدال نقاط');
    if (!g.ok) return g;
    var gp = { ok: true };
    if (window.QPeriod && window.QPeriod.guardDate) gp = window.QPeriod.guardDate(todayIso(), 'استبدال نقاط');
    if (!gp.ok) return gp;
    var value = r2(pts * s.pointValue);
    if (!(value > 0)) return { ok: false, msg: 'قيمة النقطة صفر — ظبطها من الإعدادات' };
    var day = todayIso();
    d.ledger.push({
      id: uid('LR'), at: nowIso(), date: day, kind: 'redeem', ck: rec.key,
      customer: rec.name || '', points: -pts, value: value, inv: '',
      note: 'استبدال ' + fmt(pts) + ' نقطة', by: me().name || ''
    });
    var p = { id: uid('LP'), at: nowIso(), date: day, ck: rec.key, customer: rec.name || '', points: pts, value: value, inv: '', usedAt: '' };
    d.pending.push(p);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الاستبدال على الجهاز' };
    audit('استبدال ' + fmt(pts) + ' نقطة لـ' + (rec.name || 'عميل') + ' · خصم ' + money(value), { module: 'loyalty' });
    return { ok: true, pending: p };
  }

  /* الخصم بيتكتب في ملاحظة فاتورة النهاردة — مفيش لمس لفاتورة قديمة */
  function applyPending(pid, invId) {
    var d = db(), p = null;
    d.pending.forEach(function (x) { if (x.id === pid) p = x; });
    if (!p) return { ok: false, msg: 'الخصم مش موجود' };
    if (p.inv) return { ok: false, msg: 'الخصم ده اتكتب في فاتورة ' + p.inv + ' خلاص' };
    var inv = null;
    try { inv = window.QInvoices && window.QInvoices.get ? window.QInvoices.get(invId) : null; } catch (e) { inv = null; }
    if (!inv) return { ok: false, msg: 'الفاتورة مش موجودة' };
    if (inv.status === 'ملغية') return { ok: false, msg: 'الفاتورة ملغية — مينفعش يتحسب عليها خصم' };
    var day = invDay(inv);
    if (!day || day < todayIso()) return { ok: false, msg: 'دي فاتورة قديمة — الخصم بيتكتب على بيعة النهاردة بس' };
    var g = { ok: true };
    if (window.QSec && window.QSec.guard) g = window.QSec.guard('money', 'خصم ولاء على فاتورة');
    if (!g.ok) return g;
    var gp = { ok: true };
    if (window.QPeriod && window.QPeriod.guardDate) gp = window.QPeriod.guardDate(day, 'خصم ولاء');
    if (!gp.ok) return gp;
    var c = invCalc(inv);
    var room = r2(num(c.subtotal) - num(c.discount));
    var add = Math.min(r2(num(p.value)), room);
    if (!(add > 0)) return { ok: false, msg: 'مفيش مبلغ في الفاتورة يقبل الخصم' };
    var note = (String(inv.note || '').trim() ? String(inv.note).trim() + ' · ' : '') + 'خصم ولاء ' + fmt(p.points) + ' نقطة (' + money(add) + ')';
    var up = { ok: false, msg: 'وحدة الفواتير مش محمّلة' };
    try {
      up = window.QInvoices.update(inv.id, { note: note, discount: r2(num(c.discount) + add) });
    } catch (e) { up = { ok: false, msg: String(e.message || e) }; }
    if (!up || !up.ok) return { ok: false, msg: (up && up.msg) || 'مقدرتش أكتب الخصم في الفاتورة' };
    p.inv = String(inv.no || inv.id); p.usedAt = nowIso(); p.applied = add;
    save(d);
    audit('خصم ولاء ' + money(add) + ' على فاتورة ' + p.inv, { module: 'loyalty' });
    return { ok: true, added: add, invoice: p.inv };
  }

  function saveSettings(o) {
    var d = db();
    d.settings = settingsOf(o);
    if (!save(d)) return { ok: false, msg: 'مقدرتش أحفظ الإعدادات على الجهاز' };
    audit('إعدادات الولاء: نقطة لكل ' + fmt(d.settings.pointPerEgp) + ' ج · قيمة النقطة ' + money(d.settings.pointValue), { module: 'loyalty' });
    return { ok: true, settings: d.settings };
  }

  /* ============================ الواجهة ============================ */
  function injectCss() {
    if (document.getElementById('loyCss')) return;
    var css = '' +
      '#loyRoot .loy-tabs{display:flex;gap:8px;flex-wrap:wrap;margin:2px 0 14px}' +
      '#loyRoot .loy-tab{height:36px;padding:0 14px;border-radius:999px;border:1px solid var(--line);background:var(--panel);color:var(--text-2);font-size:13px;font-weight:600;cursor:pointer}' +
      '#loyRoot .loy-tab.on{background:rgba(234,88,12,.12);border-color:#EA580C;color:#EA580C}' +
      '#loyRoot .loy-num{font-variant-numeric:tabular-nums;white-space:nowrap}' +
      '#loyRoot .loy-tbl{width:100%;border-collapse:collapse}' +
      '#loyRoot .loy-tbl th{text-align:right;font-weight:600;color:var(--text-2);font-size:11.5px;padding:9px 10px;border-bottom:1px solid var(--line);white-space:nowrap;letter-spacing:0;text-transform:none;font-family:inherit;position:static;background:transparent}' +
      '#loyRoot .loy-tbl td{padding:10px;border-bottom:1px solid var(--line);vertical-align:middle;white-space:nowrap;font-size:13px}' +
      '#loyRoot .loy-tbl tbody tr:hover{background:rgba(255,255,255,.03)}' +
      '#loyRoot .loy-chip{display:inline-block;padding:3px 9px;border-radius:999px;font-size:11px;border:1px solid var(--line);color:var(--text-2);white-space:nowrap}' +
      '#loyRoot .loy-chip.ok{border-color:rgba(47,125,79,.55);color:#5fd08a;background:rgba(47,125,79,.12)}' +
      '#loyRoot .loy-chip.gold{border-color:rgba(176,141,44,.55);color:#e2bd54;background:rgba(138,109,31,.12)}' +
      '#loyRoot .loy-grid{display:grid;grid-template-columns:1.15fr .85fr;gap:12px;align-items:start}' +
      '#loyRoot .loy-box{background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:14px}' +
      '#loyRoot .loy-box h3{margin:0 0 10px;font-size:14px;font-weight:700}' +
      '#loyRoot .loy-lab{display:block;font-size:12px;color:var(--text-2);margin-bottom:6px}' +
      '#loyRoot .loy-row{display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap}' +
      '#loyRoot .loy-row>div{flex:1 1 150px;min-width:130px}' +
      '#loyRoot .loy-big{font-size:26px;font-weight:800;font-variant-numeric:tabular-nums;letter-spacing:-.02em}' +
      '#loyRoot .loy-line{display:flex;justify-content:space-between;gap:10px;padding:7px 0;border-bottom:1px dashed var(--line);font-size:13px}' +
      '#loyRoot .loy-line:last-child{border-bottom:0}' +
      '#loyRoot .loy-line b{font-variant-numeric:tabular-nums}' +
      '#loyRoot .loy-pend{display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:10px 0;border-bottom:1px dashed var(--line)}' +
      '#loyRoot .loy-pend:last-child{border-bottom:0}' +
      '#loyRoot .loy-empty{padding:18px 4px;color:var(--text-2);font-size:13px;line-height:1.9}' +
      '@media(max-width:900px){#loyRoot .loy-grid{grid-template-columns:1fr}}' +
      '@media(max-width:760px){#loyRoot .kpis{grid-template-columns:1fr 1fr!important}#loyRoot .kpi .v{font-size:24px!important;letter-spacing:-.01em}#loyRoot .loy-big{font-size:22px}}' +
      '@media(max-width:400px){#loyRoot .kpi .v{font-size:20px!important}#loyRoot .kpi{padding:11px 12px}}';
    var st = document.createElement('style');
    st.id = 'loyCss';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function head() {
    return '<div class="page-head"><div><h1>برنامج الولاء</h1>' +
      '<div class="desc">نقاط لكل فاتورة باسم العميل، والعميل يستبدلها بخصم على البيعة الجاية. كل رقم هنا جاي من فواتير التطبيق — مفيش حساب تاني.</div></div>' +
      '<div class="actions"><button class="btn ghost" data-loy="sync">حدّث من الفواتير</button></div></div>';
  }

  function tabs() {
    var t = [['balances', 'أرصدة العملاء'], ['redeem', 'استبدال نقاط'], ['settings', 'الإعدادات']];
    return '<div class="loy-tabs">' + t.map(function (x) {
      return '<button class="loy-tab' + (TAB === x[0] ? ' on' : '') + '" data-loy="tab" data-tab="' + x[0] + '">' + x[1] + '</button>';
    }).join('') + '</div>';
  }

  function kpis(dir, d) {
    var total = 0, earned = 0, redeemed = 0, count = 0;
    dir.list.forEach(function (r) {
      if (!(r.orders > 0 || r.balance !== 0 || r.earned || r.redeemed)) return;
      count++; total += r.balance; earned += r.earned; redeemed += r.redeemed;
    });
    var value = r2(total * num(d.settings.pointValue));
    return '<div class="kpis" style="grid-template-columns:repeat(4,1fr)">' +
      '<div class="kpi"><div class="k"><span>عملاء في البرنامج</span></div><div class="v">' + fmt(count) + '</div><div class="d">عميل عنده فواتير أو نقاط</div></div>' +
      '<div class="kpi"><div class="k"><span>إجمالي الأرصدة</span></div><div class="v">' + fmt(total) + '</div><div class="d">نقطة متاحة للاستبدال دلوقتي</div></div>' +
      '<div class="kpi"><div class="k"><span>نقاط اتعملت</span></div><div class="v">' + fmt(earned) + '</div><div class="d">نقطة من الفواتير، بعد خصم الإلغاءات</div></div>' +
      '<div class="kpi"><div class="k"><span>قيمة الأرصدة</span></div><div class="v">' + money(value) + '</div><div class="d">لو اتصرفوا خصم كامل</div></div>' +
      '</div>';
  }

  function balTable(dir) {
    var q = norm(Q);
    var rows = dir.list.filter(function (r) {
      if (!(r.orders > 0 || r.balance !== 0 || r.earned || r.redeemed)) return false;
      if (!q) return true;
      return norm(r.name + ' ' + r.phone).indexOf(q) > -1;
    }).sort(function (a, b) {
      return b.balance - a.balance || b.spend - a.spend || String(a.name).localeCompare(String(b.name), 'ar');
    });
    var body = rows.length ? rows.map(function (r) {
      var t = r.tier || { name: '—', mult: 1 };
      var gold = t.min >= 20000;
      return '<tr>' +
        '<td data-l="العميل"><b>' + esc(r.name || 'بدون اسم') + '</b>' +
        (r.phone ? '<div style="font-size:11px;color:var(--text-2)">' + esc(r.phone) + '</div>' : '') + '</td>' +
        '<td data-l="الشريحة"><span class="loy-chip' + (gold ? ' gold' : '') + '">' + esc(t.name) + ' ×' + esc(String(t.mult)) + '</span></td>' +
        '<td data-l="المشتريات" class="loy-num">' + money(r.spend) + '</td>' +
        '<td data-l="مكتسب" class="loy-num">' + fmt(r.earned) + '</td>' +
        '<td data-l="مستبدل" class="loy-num">' + fmt(r.redeemed) + '</td>' +
        '<td data-l="الرصيد" class="loy-num"><b>' + fmt(r.balance) + '</b></td>' +
        '<td data-l="آخر حركة">' + (r.lastMove ? esc(arDate(r.lastMove)) : '—') + '</td>' +
        '<td data-l=""><button class="btn sm ghost" data-loy="pick" data-ck="' + esc(r.key) + '">استبدال</button></td>' +
        '</tr>';
    }).join('') : '<tr class="qEmptyRow"><td colspan="8">' +
      (Q ? 'مفيش عميل بالاسم ده' : 'مفيش عملاء في البرنامج لسه — أول ما تسجل فاتورة باسم عميل، نقاطه هتتحسب لوحدها.') +
      '</td></tr>';
    return '<div class="panel"><div class="panel-head"><b>أرصدة العملاء</b><span class="spacer"></span>' +
      '<span class="loy-chip">' + fmt(rows.length) + ' عميل</span></div>' +
      '<div style="padding:10px 12px"><input class="input" id="loyQ" placeholder="دوّر باسم العميل أو التليفون" value="' + esc(Q) + '" style="max-width:320px"></div>' +
      '<div class="tbl-wrap"><table class="loy-tbl qcards"><thead><tr>' +
      '<th>العميل</th><th>الشريحة</th><th>المشتريات</th><th>مكتسب</th><th>مستبدل</th><th>الرصيد</th><th>آخر حركة</th><th></th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div></div>';
  }

  function ledgerPanel(d) {
    var rows = d.ledger.slice().sort(function (a, b) {
      return String(b.at || b.date).localeCompare(String(a.at || a.date));
    }).slice(0, 12);
    var body = rows.length ? rows.map(function (e) {
      var kind = e.kind === 'earn' ? 'كسب' : (e.kind === 'redeem' ? 'استبدال' : 'إلغاء فاتورة');
      var cls = e.kind === 'redeem' ? 'gold' : (e.kind === 'reverse' ? '' : 'ok');
      var p = num(e.points);
      return '<tr>' +
        '<td data-l="التاريخ">' + esc(arDate(e.date)) + '</td>' +
        '<td data-l="العميل">' + esc(e.customer || '—') + '</td>' +
        '<td data-l="النوع"><span class="loy-chip ' + cls + '">' + kind + '</span></td>' +
        '<td data-l="النقاط" class="loy-num"><b>' + (p > 0 ? '+' : '') + fmt(p) + '</b></td>' +
        '<td data-l="القيمة" class="loy-num">' + (num(e.value) > 0 ? money(e.value) : '—') + '</td>' +
        '<td data-l="الفاتورة">' + esc(e.inv || '—') + '</td>' +
        '</tr>';
    }).join('') : '<tr class="qEmptyRow"><td colspan="6">الدفتر فاضي — مفيش نقاط اتسجلت لسه.</td></tr>';
    return '<div class="panel" style="margin-top:12px"><div class="panel-head"><b>دفتر النقاط</b><span class="spacer"></span>' +
      '<span class="loy-chip">آخر ' + fmt(rows.length) + ' حركة</span></div>' +
      '<div class="tbl-wrap"><table class="loy-tbl qcards"><thead><tr>' +
      '<th>التاريخ</th><th>العميل</th><th>النوع</th><th>النقاط</th><th>القيمة</th><th>الفاتورة</th>' +
      '</tr></thead><tbody>' + body + '</tbody></table></div></div>';
  }

  function balancesTab(dir, d) {
    return '<div class="loy-grid">' + balTable(dir) +
      '<div class="loy-box"><h3>إزاي البرنامج بيحسب</h3>' +
      '<div class="loy-line"><span>النقطة</span><b>كل ' + fmt(d.settings.pointPerEgp) + ' ج = نقطة</b></div>' +
      '<div class="loy-line"><span>قيمة النقطة عند الاستبدال</span><b>' + money(d.settings.pointValue) + '</b></div>' +
      '<div class="loy-line"><span>أقل استبدال</span><b>' + fmt(d.settings.minRedeem) + ' نقطة</b></div>' +
      '<div class="loy-line"><span>شرائح العملاء</span><b>' + fmt(d.settings.tiers.length) + ' شريحة</b></div>' +
      '<div class="qm-note" style="margin-top:12px">كل فاتورة باسم عميل بتكسب نقاط مرة واحدة بس — المفتاح رقم الفاتورة، فمهما فتحت الشاشة تاني مش هتتحسب مرتين. ' +
      'الفاتورة الملغية بنعكس نقاطها في الدفتر. رصيد العميل = مجموع الدفتر حرفيًا.</div>' +
      '</div></div>' + ledgerPanel(d);
  }

  function pendingPanel(d) {
    var open = d.pending.filter(function (p) { return !p.inv; });
    if (!open.length) {
      return '<div class="loy-box" style="margin-top:12px"><h3>خصومات مستنية بيعة</h3>' +
        '<div class="loy-empty">مفيش خصم مستني. لما تستبدل نقاط، الخصم بيقف هنا لحد ما تكتبه في ملاحظة فاتورة.</div></div>';
    }
    var body = open.map(function (p) {
      var opts = invoices().filter(function (x) {
        if (!x || x.status === 'ملغية') return false;
        if (invDay(x) < String(p.date || '')) return false;
        var nm = String((x.customer && x.customer.name) || '').trim();
        var ph = String((x.customer && x.customer.phone) || '').trim();
        var ck = directory().ckFor(nm, ph);
        return ck === p.ck;
      }).map(function (x) {
        return '<option value="' + esc(x.id) + '">' + esc(invKey(x)) + ' · ' + esc(arDate(invDay(x))) + ' · ' + esc(money(invTotal(x))) + '</option>';
      }).join('');
      return '<div class="loy-pend">' +
        '<div style="flex:1 1 220px"><b>' + esc(p.customer || 'عميل') + '</b>' +
        '<div style="font-size:11.5px;color:var(--text-2)">' + fmt(p.points) + ' نقطة · خصم ' + money(p.value) + ' · ' + esc(arDate(p.date)) + '</div></div>' +
        (opts
          ? '<select class="input" id="loyInv_' + esc(p.id) + '" style="max-width:300px">' + opts + '</select>' +
            '<button class="btn sm primary" data-loy="apply" data-pid="' + esc(p.id) + '">اكتب الخصم في الفاتورة</button>'
          : '<span class="loy-chip">مفيش فاتورة للعميل ده النهاردة</span>') +
        '</div>';
    }).join('');
    return '<div class="loy-box" style="margin-top:12px"><h3>خصومات مستنية بيعة</h3>' + body +
      '<div class="qm-note" style="margin-top:10px">الخصم بيتكتب في ملاحظة فاتورة النهاردة وبيتخصم من إجماليها. مفيش أي تعديل على فاتورة قديمة.</div></div>';
  }

  function redeemTab(dir, d) {
    var s = d.settings;
    var withBal = dir.list.filter(function (r) { return r.balance > 0; }).sort(function (a, b) { return b.balance - a.balance; });
    if (!withBal.length) {
      return '<div class="loy-box"><h3>استبدال نقاط</h3>' +
        '<div class="loy-empty">مفيش أرصدة متاحة للاستبدال. أول ما العملاء يجمعوا نقاط من الفواتير، هتظهر هنا.</div></div>' + pendingPanel(d);
    }
    var rec = PICK ? dir.map[PICK] : null;
    if (!rec || !(rec.balance > 0)) rec = withBal[0], PICK = rec.key;
    var opts = withBal.map(function (r) {
      return '<option value="' + esc(r.key) + '"' + (r.key === rec.key ? ' selected' : '') + '>' +
        esc(r.name || 'بدون اسم') + ' — ' + fmt(r.balance) + ' نقطة</option>';
    }).join('');
    var t = rec.tier || { name: '—', mult: 1 };
    return '<div class="loy-grid">' +
      '<div class="loy-box"><h3>استبدال نقاط</h3>' +
      '<div class="loy-row" style="margin-bottom:12px"><div style="flex:1 1 100%">' +
      '<span class="loy-lab">العميل</span><select class="input" id="loyPick">' + opts + '</select></div></div>' +
      '<div class="loy-row"><div><span class="loy-lab">الرصيد المتاح</span><div class="loy-big">' + fmt(rec.balance) + ' <small style="font-size:13px;font-weight:600">نقطة</small></div></div>' +
      '<div><span class="loy-lab">الشريحة</span><div style="font-size:15px;font-weight:700;padding-bottom:4px">' + esc(t.name) + ' ×' + esc(String(t.mult)) + '</div></div>' +
      '<div><span class="loy-lab">قيمة النقطة</span><div style="font-size:15px;font-weight:700;padding-bottom:4px">' + money(s.pointValue) + '</div></div></div>' +
      '<div class="loy-row" style="margin-top:12px"><div style="flex:1 1 100%">' +
      '<span class="loy-lab">عدد النقاط اللي هتستبدلها (أقل حاجة ' + fmt(s.minRedeem) + ')</span>' +
      '<input class="input" id="loyPts" type="number" min="' + s.minRedeem + '" step="1" value="' + esc(PTS) + '" placeholder="' + fmt(s.minRedeem) + '">' +
      '</div></div>' +
      '<div class="loy-row" style="margin-top:8px">' +
      '<button class="btn sm ghost" data-loy="pts" data-mode="min">أقل حد</button>' +
      '<button class="btn sm ghost" data-loy="pts" data-mode="half">نص الرصيد</button>' +
      '<button class="btn sm ghost" data-loy="pts" data-mode="all">كل الرصيد</button></div>' +
      '<div class="loy-line" style="margin-top:12px"><span>الخصم على البيعة الجاية</span><b id="loyPrev">' + money(0) + '</b></div>' +
      '<div class="qm-note" id="loyPrevNote" style="margin:10px 0 12px">الملاحظة اللي هتتكتب في الفاتورة: «خصم ولاء — نقطة».</div>' +
      '<button class="btn primary" data-loy="redeem">سجّل الاستبدال</button>' +
      '</div>' +
      '<div class="loy-box"><h3>الشرائح وقيمتها</h3>' +
      s.tiers.map(function (x) {
        return '<div class="loy-line"><span>' + esc(x.name) + '</span><b>من ' + money(x.min) + ' · ×' + esc(String(x.mult)) + '</b></div>';
      }).join('') +
      '<div class="qm-note" style="margin-top:12px">الشريحة بتتحدد من إجمالي مشتريات العميل من الفواتير. ' +
      'النقاط بتتحسب بنسبة الشريحة وقت الفاتورة، والاستبدال بيخصم من رصيد الدفتر بس.</div>' +
      '</div></div>' + pendingPanel(d);
  }

  function settingsTab(d) {
    var s = d.settings;
    var tiers = TMP || s.tiers;
    var rows = tiers.map(function (t, i) {
      return '<tr>' +
        '<td data-l="الشريحة"><input class="input" id="loyTName' + i + '" value="' + esc(t.name) + '"></td>' +
        '<td data-l="من مشتريات"><input class="input loy-num" id="loyTMin' + i + '" type="number" min="0" step="1" value="' + esc(String(t.min)) + '"></td>' +
        '<td data-l="المضاعف"><input class="input loy-num" id="loyTMult' + i + '" type="number" min="0.1" step="0.05" value="' + esc(String(t.mult)) + '"></td>' +
        '<td data-l=""><button class="btn sm ghost" data-loy="tierDel" data-i="' + i + '">حذف</button></td>' +
        '</tr>';
    }).join('');
    return '<div class="loy-grid">' +
      '<div class="loy-box"><h3>إعدادات النقاط</h3>' +
      '<div class="loy-row"><div><span class="loy-lab">كل كام جنيه = نقطة واحدة</span>' +
      '<input class="input loy-num" id="loyPerEgp" type="number" min="1" step="1" value="' + esc(String(s.pointPerEgp)) + '"></div>' +
      '<div><span class="loy-lab">قيمة النقطة عند الاستبدال (جنيه)</span>' +
      '<input class="input loy-num" id="loyValue" type="number" min="0" step="0.05" value="' + esc(String(s.pointValue)) + '"></div>' +
      '<div><span class="loy-lab">أقل نقاط للاستبدال</span>' +
      '<input class="input loy-num" id="loyMin" type="number" min="0" step="1" value="' + esc(String(s.minRedeem)) + '"></div></div>' +
      '<div class="qm-note" style="margin-top:12px">مثال بالأرقام الحالية: فاتورة بـ' + money(s.pointPerEgp) +
      ' بتكسب نقطة واحدة، والنقطة بتتساوي ' + money(s.pointValue) + ' لما العميل يستبدلها.</div>' +
      '<button class="btn primary" data-loy="saveSettings" style="margin-top:12px">حفظ الإعدادات</button>' +
      '<div class="qm-note" style="margin-top:10px">أي تغيير هنا بيسري على الفواتير الجديدة بس. النقاط اللي اتسجلت في الدفتر مش بتتغير، عشان الأرصدة تفضل مطابقة للدفتر.</div>' +
      '</div>' +
      '<div class="loy-box"><h3>شرائح العملاء</h3>' +
      '<div class="tbl-wrap"><table class="loy-tbl qcards"><thead><tr><th>الشريحة</th><th>من مشتريات</th><th>مضاعف النقاط</th><th></th></tr></thead>' +
      '<tbody>' + (rows || '<tr class="qEmptyRow"><td colspan="4">مفيش شرائح — أضف واحدة.</td></tr>') + '</tbody></table></div>' +
      '<button class="btn sm ghost" data-loy="tierAdd" style="margin-top:10px">أضف شريحة</button>' +
      '<div class="qm-note" style="margin-top:10px">المضاعف بيضرب النقاط: ×2 يعني الفاتورة بتكسب ضعف نقاطها. الشريحة الأعلى اللي العميل واصلها هي اللي بتتحسب.</div>' +
      '</div></div>';
  }

  function render() {
    injectCss();
    var auto = sync();
    var d = db();
    var dir = directory();
    LAST = auto;
    var body = TAB === 'redeem' ? redeemTab(dir, d) : (TAB === 'settings' ? settingsTab(d) : balancesTab(dir, d));
    return '<div id="loyRoot">' + head() + kpis(dir, d) + tabs() + body + '</div>';
  }

  /* ============================ الأحداث ============================ */
  function readSettingsForm() {
    var g = function (id, dflt) { var el = document.getElementById(id); return el ? el.value : dflt; };
    var tiers = (TMP || settings().tiers).map(function (t, i) {
      return {
        id: t.id,
        name: String(g('loyTName' + i, t.name)),
        min: num(g('loyTMin' + i, t.min)),
        mult: num(g('loyTMult' + i, t.mult)) || 1
      };
    });
    return { pointPerEgp: num(g('loyPerEgp', 10)), pointValue: num(g('loyValue', 0.25)), minRedeem: num(g('loyMin', 100)), tiers: tiers };
  }

  function preview() {
    var el = document.getElementById('loyPts');
    var s = settings();
    var pts = Math.floor(num(el ? el.value : 0));
    var v = r2(Math.max(0, pts) * num(s.pointValue));
    var a = document.getElementById('loyPrev');
    if (a) a.textContent = money(v);
    var b = document.getElementById('loyPrevNote');
    if (b) b.textContent = pts > 0
      ? 'الملاحظة اللي هتتكتب في الفاتورة: «خصم ولاء ' + fmt(pts) + ' نقطة (' + money(v) + ')».'
      : 'اكتب عدد النقاط عشان تشوف قيمة الخصم.';
  }

  function install() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-loy]') : null;
      if (!el) return;
      if (!document.getElementById('loyRoot')) return;
      e.preventDefault();
      var act = el.getAttribute('data-loy');

      if (act === 'tab') { TAB = el.getAttribute('data-tab') || 'balances'; PTS = ''; go(); return; }

      if (act === 'sync') {
        var r = sync();
        toast(r.added
          ? 'اتضاف ' + fmt(r.points) + ' نقطة من ' + fmt(r.added) + ' فاتورة' + (r.reversed ? ' · واتعكست ' + fmt(r.reversed) + ' فاتورة ملغية' : '')
          : (r.reversed ? 'اتعكست نقاط ' + fmt(r.reversed) + ' فاتورة ملغية' : 'كل الفواتير محسوبة — مفيش جديد'));
        go(); return;
      }

      if (act === 'pick') { PICK = el.getAttribute('data-ck') || ''; TAB = 'redeem'; PTS = ''; go(); return; }

      if (act === 'pts') {
        var mode = el.getAttribute('data-mode');
        var rec = directory().map[PICK] || null;
        var bal = rec ? rec.balance : 0;
        var s = settings();
        var v = mode === 'all' ? bal : (mode === 'half' ? Math.floor(bal / 2) : s.minRedeem);
        var inp = document.getElementById('loyPts');
        if (inp) { inp.value = String(Math.max(0, v)); preview(); }
        return;
      }

      if (act === 'redeem') {
        var inp2 = document.getElementById('loyPts');
        var pts = Math.floor(num(inp2 ? inp2.value : 0));
        var rec2 = directory().map[PICK] || null;
        if (!rec2) { toast('اختار عميل الأول'); return; }
        var s2 = settings();
        var val = r2(pts * num(s2.pointValue));
        if (!window.confirm('استبدال ' + fmt(pts) + ' نقطة لـ' + (rec2.name || 'عميل') + '؟\nالخصم ' + money(val) + ' هيتكتب في ملاحظة البيعة الجاية، والرصيد هينزل.')) return;
        var res = redeem(PICK, pts);
        if (!res.ok) { toast(res.msg); return; }
        PTS = '';
        toast('اتسجل الاستبدال — الخصم مستني فاتورة النهاردة');
        go(); return;
      }

      if (act === 'apply') {
        var pid = el.getAttribute('data-pid');
        var sel = document.getElementById('loyInv_' + pid);
        var invId = sel ? sel.value : '';
        if (!invId) { toast('اختار فاتورة الأول'); return; }
        var ap = applyPending(pid, invId);
        toast(ap.ok ? 'الخصم اتكتب في فاتورة ' + ap.invoice : ap.msg);
        go(); return;
      }

      if (act === 'saveSettings') {
        var form = readSettingsForm();
        if (!(form.pointPerEgp > 0)) { toast('«كل كام جنيه = نقطة» لازم يكون أكبر من صفر'); return; }
        if (!(form.tiers.length)) { toast('لازم شريحة واحدة على الأقل'); return; }
        var sv = saveSettings(form);
        if (!sv.ok) { toast(sv.msg); return; }
        TMP = null;
        toast('الإعدادات اتحفظت');
        go(); return;
      }

      if (act === 'tierAdd') {
        var f = readSettingsForm();
        f.tiers.push({ id: 't' + Date.now(), name: 'شريحة جديدة', min: 0, mult: 1 });
        TMP = f.tiers;
        go(); return;
      }

      if (act === 'tierDel') {
        var i = Number(el.getAttribute('data-i'));
        var f2 = readSettingsForm();
        if (f2.tiers.length <= 1) { toast('لازم شريحة واحدة على الأقل'); return; }
        f2.tiers.splice(i, 1);
        TMP = f2.tiers;
        go(); return;
      }
    }, true);

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !document.getElementById('loyRoot')) return;
      if (t.id === 'loyPick') { PICK = t.value; PTS = ''; go(); }
    });

    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !document.getElementById('loyRoot')) return;
      if (t.id === 'loyQ') {
        Q = t.value;
        go();
        var again = document.getElementById('loyQ');
        if (again) {
          again.focus();
          try { again.setSelectionRange(again.value.length, again.value.length); } catch (x) {}
        }
        return;
      }
      if (t.id === 'loyPts') preview();
    });
  }

  /* ============================ الواجهة البرمجية ============================ */
  window.QLoyalty = {
    ROUTE: ROUTE, KEY: KEY,
    render: render, sync: sync, redeem: redeem, applyPending: applyPending, saveSettings: saveSettings,
    settings: settings, directory: directory, balanceOf: balanceOf,
    ledger: function () { return db().ledger.slice(); },
    pending: function () { return db().pending.slice(); },
    tab: function (t) { if (t) TAB = String(t); return TAB; },
    pick: function (k) { if (k !== undefined) PICK = String(k); return PICK; },
    preview: preview
  };

  function reg() {
    if (!window.QShell || !window.QShell.registerScreen) return false;
    window.QShell.registerScreen(ROUTE, {
      label: 'برنامج الولاء', group: 'الناس', icon: 'customers', render: render
    });
    return true;
  }
  if (!reg()) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', reg);
    else setTimeout(reg, 400);
  }
  install();
})();
