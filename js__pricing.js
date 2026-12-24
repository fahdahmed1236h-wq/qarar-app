/* QARAR 2 — التسعير والهوامش: وحدة واحدة بترد على ٣ أسئلة قبل أي رفع سعر:
   الصنف بيكسب كام؟ السعر المفروض يبقى كام؟ ولو رفعت الأسعار، الإيراد والربح هيتغيروا كام؟
   بتستخدم نفس الطبقات (QD · QStore.kv · QUI · QSec · QAr/QDay) ونفس كلاسات الستايل،
   ومفيش أي مكتبة خارجية. الشاشة بتسجّل نفسها في القائمة من غير تعديل أي ملف تاني. */
(function () {
  'use strict';

  var ROUTE = 'pricing';
  var TITLE = 'التسعير والهوامش';
  var KV = { set: 'pricing.settings', undo: 'pricing.lastUndo', nav: 'pricing.navOpened' };
  var DEF = { min: 15, target: 25, round: 1, pct: 10 };
  var WIN = 30;

  /* ================= أدوات ================= */
  function $(id) { return document.getElementById(id); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function moneyX(n) {
    var v = Math.round(num(n) * 100) / 100;
    var s = (v % 1 === 0) ? fmt(Math.abs(v)) : Math.abs(v).toFixed(2);
    return '\u2066' + (v < 0 ? '-' : '') + s + '\u2069 ج';
  }
  function pct(x) {
    if (x == null || !isFinite(x)) return '—';
    var r = Math.round(x * 10) / 10;
    var t = (r % 1 === 0) ? fmt(Math.abs(r)) : Math.abs(r).toFixed(1);
    return '\u2066' + (r < 0 ? '-' : '') + t + '٪\u2069';
  }
  /* عربي سليم مع الأعداد: صنف واحد · صنفين · ٧ أصناف · ٢٦ صنف */
  function itemsWord(n) {
    n = Math.round(num(n));
    if (n === 1) return 'صنف واحد';
    if (n === 2) return 'صنفين';
    if (n >= 3 && n <= 10) return fmt(n) + ' أصناف';
    return fmt(n) + ' صنف';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function kvGet(k) { try { return window.QStore.kv(k); } catch (e) { return null; } }
  function kvSet(k, v) { try { return window.QStore.setKv(k, v); } catch (e) { return false; } }
  function toast(m) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(m); } catch (e) {} }
  function audit(m) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(m, { module: 'pricing' }); } catch (e) {} }
  function today() { try { return window.QDay.iso(); } catch (e) { return new Date().toISOString().slice(0, 10); } }
  function winStart() { var d = new Date(); d.setDate(d.getDate() - (WIN - 1)); try { return window.QDay.iso(d); } catch (e) { return d.toISOString().slice(0, 10); } }
  function arDate(iso) { try { return window.QAr ? window.QAr.date(iso) : String(iso || ''); } catch (e) { return String(iso || ''); } }
  function nowISO() { return new Date().toISOString(); }
  function uniq(arr) {
    var seen = {}, out = [];
    arr.forEach(function (v) { var k = String(v == null ? '' : v).trim(); if (!k || seen[k]) return; seen[k] = 1; out.push(k); });
    return out.sort(function (a, b) { return a.localeCompare(b, 'ar'); });
  }

  /* ================= البيانات والإعدادات ================= */
  function doc() { try { return window.QD.load() || {}; } catch (e) { return {}; } }
  function items() { var d = doc(); return Array.isArray(d.items) ? d.items : []; }
  function findItem(id) { return items().filter(function (i) { return i && String(i.id) === String(id); })[0] || null; }
  function saveDoc(d) { try { return window.QD.save(d) !== false; } catch (e) { return false; } }
  function refreshShell() { try { if (window.QShellRefresh) window.QShellRefresh(); } catch (e) {} }

  function settings() {
    var s = kvGet(KV.set) || {};
    return {
      min: (s.min != null && isFinite(num(s.min))) ? num(s.min) : DEF.min,
      target: (s.target != null && isFinite(num(s.target))) ? num(s.target) : DEF.target,
      round: (s.round != null) ? num(s.round) : DEF.round,
      pct: (s.pct != null && isFinite(num(s.pct))) ? num(s.pct) : DEF.pct
    };
  }
  function saveSettings(patch) {
    var s = settings();
    for (var k in patch) if (patch.hasOwnProperty(k)) s[k] = patch[k];
    kvSet(KV.set, s);
    return s;
  }
  function undoInfo() { var u = kvGet(KV.undo); return (u && u.prices) ? u : null; }

  /* الصلاحيات: التكلفة والربح والهامش «حساس»، وتعديل السعر محتاج صلاحية المخزون */
  function canSee() { try { return !window.QSec || window.QSec.can('sensitive'); } catch (e) { return true; } }
  function canEdit() { try { return !window.QSec || window.QSec.can('stock'); } catch (e) { return true; } }
  function hid(v) { return canSee() ? v : '•••'; }

  /* ================= الحساب ================= */
  function marginPct(it) {
    var p = num(it && it.price), c = num(it && it.cost);
    if (!(p > 0)) return null;
    return (p - c) / p * 100;
  }
  function profitOf(it) { return num(it.price) - num(it.cost); }
  function roundUpTo(v, step) {
    if (!(v > 0)) return 0;
    var st = num(step);
    if (!st) return Math.round(v * 100) / 100;
    return Math.ceil(v / st) * st;
  }
  /* السعر اللي بيحقق الهامش المستهدف: التكلفة ÷ (١ − الهامش)، والتقريب لفوق دايمًا */
  function suggestPrice(cost, target, step) {
    var c = num(cost);
    if (!(c > 0)) return 0;
    var t = Math.max(0, Math.min(90, num(target)));
    return roundUpTo(c / (1 - t / 100), step);
  }
  function status(it, st) {
    var c = num(it.cost), p = num(it.price);
    if (!(p > 0)) return { k: 'none', t: 'من غير سعر', cls: 'bad' };
    if (!(c > 0)) return { k: 'nocost', t: 'بدون تكلفة', cls: 'warn' };
    if (p < c) return { k: 'loss', t: 'بيع بخسارة', cls: 'bad' };
    if (marginPct(it) < st.min) return { k: 'below', t: 'تحت الحد', cls: 'warn' };
    return { k: 'ok', t: 'تمام', cls: 'ok' };
  }
  /* مبيعات آخر ٣٠ يوم: إجمالي، ولكل صنف كمية وإيراد وتكلفة */
  function sales() {
    var d = doc(), from = winStart(), by = {}, tot = { rev: 0, cost: 0, orders: 0, qty: 0 };
    (Array.isArray(d.orders) ? d.orders : []).forEach(function (o) {
      if (!o || String(o.date || '') < from) return;
      tot.orders++; tot.rev += num(o.total); tot.cost += num(o.cost); tot.qty += num(o.qty);
      var id = String(o.itemId || '');
      if (!id) return;
      var b = by[id] || (by[id] = { qty: 0, rev: 0, cost: 0, orders: 0 });
      b.qty += num(o.qty); b.rev += num(o.total); b.cost += num(o.cost); b.orders++;
    });
    return { from: from, to: today(), by: by, total: tot };
  }
  function stats() {
    var st = settings(), list = items(), s = sales();
    var loss = [], below = [], none = [], nocost = [], margins = [];
    list.forEach(function (it) {
      var k = status(it, st).k;
      if (k === 'loss') loss.push(it);
      else if (k === 'below') below.push(it);
      else if (k === 'none') none.push(it);
      else if (k === 'nocost') nocost.push(it);
      var m = marginPct(it);
      if (m != null && num(it.cost) > 0) margins.push(m);
    });
    var avg = margins.length ? margins.reduce(function (a, b) { return a + b; }, 0) / margins.length : null;
    return {
      count: list.length, avg: avg, loss: loss, below: below, none: none, nocost: nocost,
      alerts: loss.length + below.length + none.length,
      rev30: s.total.rev, profit30: s.total.rev - s.total.cost, orders30: s.total.orders, sales: s
    };
  }

  /* ================= الحالة الظاهرة على الشاشة ================= */
  var S = { q: '', cat: '', sort: 'margin', below: false, iscope: 'all', ival: '' };

  function scopeItems(kind, val) {
    var list = items();
    if (kind === 'cat' && val) return list.filter(function (i) { return String(i.cat || '') === val; });
    if (kind === 'sup' && val) return list.filter(function (i) { return String(i.supplier || '') === val; });
    return list;
  }
  function filtered(st) {
    var q = String(S.q || '').trim().toLowerCase();
    var out = items().filter(function (it) {
      if (S.cat && String(it.cat || '') !== S.cat) return false;
      if (S.below) {
        var k = status(it, st).k;
        if (k === 'ok' || k === 'nocost') return false;
      }
      if (!q) return true;
      return (String(it.name || '') + ' ' + String(it.cat || '') + ' ' + String(it.supplier || '')).toLowerCase().indexOf(q) > -1;
    });
    var cmps = {
      margin: function (a, b) {
        var ma = marginPct(a), mb = marginPct(b);
        if (ma == null) ma = -1e9;
        if (mb == null) mb = -1e9;
        return ma - mb;
      },
      name: function (a, b) { return String(a.name || '').localeCompare(String(b.name || ''), 'ar'); },
      price: function (a, b) { return num(b.price) - num(a.price); },
      stock: function (a, b) { return num(b.stock) * num(b.cost) - num(a.stock) * num(a.cost); }
    };
    var cmp = cmps[S.sort];
    return cmp ? out.sort(cmp) : out;
  }

  /* ================= رسم الشاشة ================= */
  function kpi(label, value, desc, style) {
    return '<div class="kpi"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num"' + (style ? ' style="' + style + '"' : '') + '>' + value + '</div>' +
      '<div class="d">' + esc(desc) + '</div></div>';
  }

  function headHtml() {
    var u = undoInfo();
    return '<div class="page-head"><div><h1>' + TITLE + '</h1>' +
      '<div class="desc">تكلفة كل صنف وسعره وربحه وهامشه في مكان واحد — مع اقتراح سعر، وتعديل جماعي بمعاينة وتراجع، وأثر التغيير على مبيعات آخر ' + fmt(WIN) + ' يوم.</div></div>' +
      '<div class="actions">' +
      (u ? '<button class="btn" data-act="undo">تراجع عن آخر تعديل</button>' : '') +
      '<button class="btn primary" data-act="bulk">تعديل جماعي</button>' +
      '</div></div>';
  }

  function alertDesc(stat) {
    var parts = [];
    if (stat.loss.length) parts.push(fmt(stat.loss.length) + ' بيع بخسارة');
    if (stat.below.length) parts.push(fmt(stat.below.length) + ' تحت الحد');
    if (stat.none.length) parts.push(fmt(stat.none.length) + ' من غير سعر');
    return parts.length ? parts.join(' · ') : 'كل الأصناف تمام';
  }

  function kpisHtml(stat) {
    return '<div class="kpis">' +
      kpi('أصناف', fmt(stat.count), 'في الكتالوج') +
      kpi('متوسط الهامش', stat.avg == null ? '—' : hid(pct(stat.avg)), 'على الأصناف اللي ليها تكلفة وسعر') +
      kpi('محتاج مراجعة', fmt(stat.alerts), alertDesc(stat), stat.alerts ? 'color:var(--red)' : '') +
      kpi('ربح آخر ' + fmt(WIN) + ' يوم', hid(money(stat.profit30)), 'على ' + fmt(stat.orders30) + ' طلب مسجّل') +
      '</div>';
  }

  function alertRow(it, st, kind) {
    var c = num(it.cost), p = num(it.price), sg = suggestPrice(c, st.target, st.round);
    var note = kind === 'loss'
      ? ('سعر ' + moneyX(p) + ' · تكلفة ' + hid(moneyX(c)) + ' · خسارة ' + hid(moneyX(c - p)) + ' في القطعة')
      : kind === 'below'
        ? ('سعر ' + moneyX(p) + ' · تكلفة ' + hid(moneyX(c)) + ' · الهامش ' + hid(pct(marginPct(it))))
        : ('تكلفة ' + hid(moneyX(c)) + ' · مفيش سعر بيع مسجّل');
    var tag = kind === 'loss' ? '<span class="tag bad">بيع بخسارة</span>'
      : kind === 'below' ? '<span class="tag warn">تحت الحد</span>'
        : '<span class="tag bad">من غير سعر</span>';
    return '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:9px 14px;border-top:1px solid var(--line)">' + tag +
      '<div style="flex:1 1 150px;min-width:0"><b style="font-size:12.5px">' + esc(it.name) + '</b>' +
      '<div style="font-size:11px;color:var(--text-2)">' + note + '</div></div>' +
      (canSee() && canEdit() && sg > 0 ? '<button class="btn sm" data-act="use" data-id="' + esc(it.id) + '">حط ' + money(sg) + '</button>' : '') +
      '</div>';
  }

  function alertsHtml(stat, st) {
    var rows = [];
    stat.loss.forEach(function (it) { rows.push(alertRow(it, st, 'loss')); });
    stat.none.forEach(function (it) { rows.push(alertRow(it, st, 'none')); });
    stat.below.forEach(function (it) { rows.push(alertRow(it, st, 'below')); });
    var shown = rows.slice(0, 6);
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تنبيهات التسعير</h2><div class="spacer"></div>' +
      '<label style="display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--text-2)">الحد الأدنى للهامش' +
      '<input class="input num" id="qpMin" inputmode="numeric" value="' + esc(String(st.min)) + '" style="width:62px;height:30px;padding:0 6px;font-size:12px;text-align:center">٪</label>' +
      '</div>' +
      (rows.length
        ? shown.join('') + (rows.length > shown.length
          ? '<div style="padding:10px 14px;border-top:1px solid var(--line)"><button class="btn sm ghost" data-act="showbelow">شوف الكل في الجدول (' + fmt(rows.length) + ')</button></div>'
          : '')
        : '<div style="padding:16px 14px;font-size:12.5px;color:var(--text-2)">مفيش تنبيهات — كل الأصناف هامشها فوق الحد، ومفيش حاجة بتتبيع بخسارة.</div>') +
      '</div>';
  }

  function catOptions() {
    var cats = uniq(items().map(function (i) { return i.cat; }));
    return '<option value="">كل الأقسام</option>' + cats.map(function (c) {
      return '<option value="' + esc(c) + '"' + (S.cat === c ? ' selected' : '') + '>' + esc(c) + '</option>';
    }).join('');
  }

  function tableHtml() {
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>جدول التسعير</h2><div class="spacer"></div>' +
      '<span class="chip" id="qpCount"></span></div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line)">' +
      '<input class="input" id="qpQ" type="search" placeholder="دوّر على صنف أو مورد…" value="' + esc(S.q) + '" style="max-width:230px;height:34px;font-size:13px">' +
      '<select class="input" id="qpCat" style="max-width:170px;height:34px;font-size:13px">' + catOptions() + '</select>' +
      '<select class="input" id="qpSort" style="max-width:180px;height:34px;font-size:13px">' +
      '<option value="margin"' + (S.sort === 'margin' ? ' selected' : '') + '>الهامش الأقل الأول</option>' +
      '<option value="name"' + (S.sort === 'name' ? ' selected' : '') + '>الاسم</option>' +
      '<option value="price"' + (S.sort === 'price' ? ' selected' : '') + '>السعر الأعلى</option>' +
      '<option value="stock"' + (S.sort === 'stock' ? ' selected' : '') + '>أعلى قيمة مخزون</option>' +
      '</select>' +
      '<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--text-2)">' +
      '<input type="checkbox" id="qpBelow"' + (S.below ? ' checked' : '') + '> اللي تحت الحد بس</label>' +
      '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table class="qcards"><thead><tr>' +
      '<th>الصنف</th><th class="num">التكلفة</th><th class="num">سعر البيع</th><th class="num">الربح</th><th>الهامش</th><th>الاقتراح</th>' +
      '</tr></thead><tbody id="qpBody"></tbody></table></div>' +
      '<div id="qpFoot" style="padding:10px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--muted)"></div>' +
      '</div>';
  }

  function rowHtml(it, st) {
    var c = num(it.cost), p = num(it.price), m = marginPct(it), pr = profitOf(it);
    var stt = status(it, st), sg = suggestPrice(c, st.target, st.round);
    var showSug = canSee() && canEdit() && sg > 0 && Math.abs(sg - p) >= 0.01;
    var priceCell = canEdit()
      ? '<input class="input num" data-act="price" data-id="' + esc(it.id) + '" inputmode="decimal" value="' + (p ? p : '') + '" placeholder="من غير سعر" style="width:96px;height:32px;padding:0 8px;font-size:13px" aria-label="سعر بيع ' + esc(it.name) + '">'
      : '<span class="num">' + hid(moneyX(p)) + '</span>';
    var sub = [it.cat, it.supplier].filter(function (x) { return x; }).join(' · ');
    var marginCell = canSee()
      ? '<span class="tag ' + stt.cls + '">' + (m == null ? esc(stt.t) : pct(m)) + '</span>' +
        (m != null && stt.k !== 'ok' ? '<div style="font-size:10.5px;color:var(--text-2);margin-top:2px">' + esc(stt.t) + '</div>' : '')
      : '<span class="tag">•••</span>';
    return '<tr data-id="' + esc(it.id) + '">' +
      '<td data-l="الصنف"><b style="font-size:12.5px">' + esc(it.name) + '</b>' +
      (sub ? '<div style="font-size:11px;color:var(--text-2)">' + esc(sub) + '</div>' : '') + '</td>' +
      '<td class="num" data-l="التكلفة">' + hid(moneyX(c)) + '</td>' +
      '<td class="num" data-l="سعر البيع">' + priceCell + '</td>' +
      '<td class="num" data-l="الربح"' + (pr < 0 ? ' style="color:var(--red)"' : '') + '>' + hid(moneyX(pr)) + '</td>' +
      '<td data-l="الهامش">' + marginCell + '</td>' +
      '<td data-l="الاقتراح">' + (showSug
        ? '<button class="btn sm" data-act="use" data-id="' + esc(it.id) + '">حط ' + money(sg) + '</button>'
        : '<span style="color:var(--text-3);font-size:11.5px">' + (canSee() && sg > 0 ? 'زي الحالي' : '—') + '</span>') + '</td>' +
      '</tr>';
  }

  function refreshBody() {
    var st = settings(), body = $('qpBody');
    if (!body) return;
    var list = filtered(st);
    body.innerHTML = list.length
      ? list.map(function (it) { return rowHtml(it, st); }).join('')
      : '<tr class="qEmptyRow"><td colspan="6" style="padding:16px;color:var(--text-2);font-size:12.5px">مفيش أصناف مطابقة للفلتر ده. امسح البحث أو شيل علامة «اللي تحت الحد بس».</td></tr>';
    var cnt = $('qpCount');
    if (cnt) cnt.textContent = fmt(list.length) + ' صنف';
    var foot = $('qpFoot');
    if (foot) {
      var val = list.reduce(function (a, i) { return a + num(i.stock) * num(i.cost); }, 0);
      foot.innerHTML = 'قيمة مخزون الصفوف المعروضة بالتكلفة: <b>' + hid(money(val)) + '</b> · السعر اللي بتعدّله بيتحفظ على طول على جهازك.';
    }
  }

  function suggestHtml(stat, st) {
    var n = stat.loss.length + stat.below.length;
    var msg = n
      ? ('الأصناف اللي محتاجة تعديل: ' + itemsWord(n) + ' — هامشها أقل من ' + pct(st.min) + ' أو بتتبيع بخسارة. الاقتراح بيرفع هامشها لـ ' + pct(st.target) + ' بالتقريب اللي تختاره.')
      : ('مفيش صنف تحت الحد دلوقتي. لو غيّرت الحد الأدنى أو الهامش المستهدف، الاقتراح بيتحدّث على طول.');
    return '<div class="panel"><div class="panel-head"><h2>اقتراح سعر</h2><div class="spacer"></div><span class="chip">التقريب لفوق</span></div>' +
      '<div style="padding:14px">' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
      '<label style="flex:1;min-width:130px"><div class="fl">الهامش المستهدف</div>' +
      '<input class="input num" id="qpTarget" inputmode="numeric" value="' + esc(String(st.target)) + '" style="height:34px"></label>' +
      '<label style="flex:1;min-width:150px"><div class="fl">التقريب</div>' +
      '<select class="input" id="qpRound" style="height:34px">' +
      '<option value="1"' + (st.round === 1 ? ' selected' : '') + '>لأقرب جنيه</option>' +
      '<option value="5"' + (st.round === 5 ? ' selected' : '') + '>لأقرب ٥ جنيه</option>' +
      '<option value="0"' + (st.round === 0 ? ' selected' : '') + '>من غير تقريب</option>' +
      '</select></label></div>' +
      '<div style="font-size:12px;color:var(--text-2);margin:10px 0 12px;line-height:1.9">' + msg + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<button class="btn primary" data-act="applybelow"' + (canEdit() && n ? '' : ' disabled') + '>طبّق على اللي تحت الحد</button>' +
      '<button class="btn" data-act="applyall"' + (canEdit() ? '' : ' disabled') + '>طبّق على كل الأصناف</button>' +
      '</div>' +
      '<div style="font-size:11px;color:var(--text-3);margin-top:10px">الاقتراح = التكلفة ÷ (١ − الهامش المستهدف)، ومتقّرّب لفوق عشان الهامش ما يقلّش عن المستهدف.</div>' +
      '</div></div>';
  }

  function impactOf(list, changePct, s) {
    var ids = {};
    list.forEach(function (i) { ids[String(i.id)] = i; });
    var base = 0, after = 0, qty = 0, rec = 0, recCost = 0;
    Object.keys(s.by).forEach(function (id) {
      var it = ids[id];
      if (!it) return;
      var b = s.by[id], cp = num(it.price);
      base += b.qty * cp;
      after += b.qty * (cp * (1 + num(changePct) / 100));
      qty += b.qty;
      rec += b.rev;
      recCost += b.cost;
    });
    return { base: base, after: after, diff: after - base, qty: qty, recorded: rec, recordedCost: recCost };
  }

  function impactBox(st) {
    var s = sales();
    var list = scopeItems(S.iscope, S.ival);
    var r = impactOf(list, st.pct, s);
    var has = r.qty > 0;
    return '<div id="qpImpactBox">' +
      '<div class="tbl-wrap" style="max-height:none;margin-top:12px"><table><thead><tr>' +
      '<th></th><th class="num">قبل</th><th class="num">بعد</th><th class="num">الفرق</th></tr></thead><tbody>' +
      '<tr><td>الإيراد</td><td class="num">' + (has ? hid(money(r.base)) : '—') + '</td><td class="num">' + (has ? hid(money(r.after)) : '—') + '</td>' +
      '<td class="num"><b>' + (has ? (r.diff >= 0 ? '+' : '') + hid(money(r.diff)) : '—') + '</b></td></tr>' +
      '<tr><td>الربح</td><td class="num">' + (has ? hid(money(r.base - r.recordedCost)) : '—') + '</td><td class="num">' + (has ? hid(money(r.after - r.recordedCost)) : '—') + '</td>' +
      '<td class="num"><b>' + (has ? (r.diff >= 0 ? '+' : '') + hid(money(r.diff)) : '—') + '</b></td></tr>' +
      '</tbody></table></div>' +
      '<div style="font-size:11.5px;color:var(--text-2);margin-top:10px;line-height:1.9">' +
      (has
        ? ('الحساب على ' + fmt(r.qty) + ' قطعة اتباعت في الفترة بأسعار النهاردة، بافتراض إن الكمية المباعة زي ما هي. المسجّل فعليًا في الفترة: ' + hid(money(r.recorded)) + '. لو السعر زاد والطلب قل، الفرق الحقيقي هيبقى أقل.')
        : 'مفيش مبيعات مسجّلة للأصناف دي في آخر ' + fmt(WIN) + ' يوم — الأرقام هتظهر أول ما تبيع.') +
      '</div></div>';
  }

  function impactHtml(stat, st) {
    var s = stat.sales;
    var cats = uniq(items().map(function (i) { return i.cat; }));
    var sups = uniq(items().map(function (i) { return i.supplier; }));
    var vals = S.iscope === 'cat' ? cats : S.iscope === 'sup' ? sups : [];
    return '<div class="panel"><div class="panel-head"><h2>أثر التغيير على مبيعات آخر ' + fmt(WIN) + ' يوم</h2><div class="spacer"></div>' +
      '<span class="chip">' + arDate(s.from) + ' ← ' + arDate(s.to) + '</span></div>' +
      '<div style="padding:14px">' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end">' +
      '<label style="flex:0 0 130px"><div class="fl">نسبة الزيادة</div>' +
      '<input class="input num" id="qpIpct" inputmode="decimal" value="' + esc(String(st.pct)) + '" style="height:34px"></label>' +
      '<label style="flex:1;min-width:130px"><div class="fl">النطاق</div>' +
      '<select class="input" id="qpIscope" style="height:34px">' +
      '<option value="all"' + (S.iscope === 'all' ? ' selected' : '') + '>كل الأصناف</option>' +
      '<option value="cat"' + (S.iscope === 'cat' ? ' selected' : '') + '>قسم معين</option>' +
      '<option value="sup"' + (S.iscope === 'sup' ? ' selected' : '') + '>مورد معين</option>' +
      '</select></label>' +
      (vals.length
        ? '<label style="flex:1;min-width:150px"><div class="fl">اختار</div><select class="input" id="qpIval" style="height:34px">' +
          vals.map(function (v) { return '<option value="' + esc(v) + '"' + (S.ival === v ? ' selected' : '') + '>' + esc(v) + '</option>'; }).join('') +
          '</select></label>'
        : '') +
      '</div>' + impactBox(st) + '</div></div>';
  }

  function noteHtml() {
    var u = undoInfo();
    return '<div style="font-size:11.5px;color:var(--text-3);padding:14px 4px 0;line-height:1.9">' +
      'كل الأرقام من بيانات جهازك: التكلفة وسعر البيع من الأصناف، والمبيعات من الطلبات المسجّلة.' +
      (u ? ' آخر تعديل: ' + esc(u.label || '') + ' في ' + arDate(u.at) + '.' : '') +
      '</div>';
  }

  function emptyHtml() {
    return '<div class="page-head"><div><h1>' + TITLE + '</h1><div class="desc">الشاشة دي بتشتغل على أصنافك: التكلفة وسعر البيع.</div></div></div>' +
      '<div class="panel"><div style="padding:26px 20px;text-align:center">' +
      '<div style="font-size:15px;font-weight:800;margin-bottom:6px">مفيش أصناف لسه</div>' +
      '<div style="font-size:12.5px;color:var(--text-2);max-width:420px;margin:0 auto 14px;line-height:1.9">ضيف أصنافك وتكلفتها وسعرها من شاشة المخزون، وبعدها هنا هتلاقي الربح والهامش واقتراح السعر لكل صنف.</div>' +
      '<button class="btn primary" data-go="stock">افتح المخزون</button></div></div>';
  }

  function viewHtml() {
    var st = settings(), stat = stats();
    if (!stat.count) return '<div id="qpRoot">' + emptyHtml() + '</div>';
    return '<div id="qpRoot">' + headHtml() + kpisHtml(stat) + alertsHtml(stat, st) + tableHtml() +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:14px">' +
      suggestHtml(stat, st) + impactHtml(stat, st) + '</div>' +
      (canSee() ? '' : '<div style="font-size:11.5px;color:var(--red);padding:10px 4px 0">التكلفة والربح والهامش مخفيين — محتاجين صلاحية «حساس».</div>') +
      noteHtml() + '</div>';
  }

  /* ================= تنفيذ التعديلات ================= */
  function applyMap(map, label) {
    var d = doc(), list = Array.isArray(d.items) ? d.items : [];
    var prev = {}, n = 0;
    list.forEach(function (it) {
      if (!it || !map.hasOwnProperty(String(it.id))) return;
      var np = Math.round(num(map[String(it.id)]) * 100) / 100;
      if (!(np > 0)) return;
      if (np === num(it.price)) return;
      prev[String(it.id)] = num(it.price);
      it.price = np; it.priceRetail = np;
      n++;
    });
    if (!n) return { ok: false, msg: 'مفيش سعر اتغيّر' };
    if (!saveDoc(d)) return { ok: false, msg: 'الحفظ على الجهاز فشل — الأسعار ما اتغيّرت' };
    kvSet(KV.undo, { at: nowISO(), label: label, prices: prev, count: n });
    audit('تسعير: ' + label + ' — ' + n + ' صنف');
    refreshShell();
    return { ok: true, count: n };
  }

  function setOne(id, val) {
    if (!canEdit()) { toast('تعديل الأسعار محتاج صلاحية «المخزون والأسعار»'); return false; }
    var it = findItem(id);
    if (!it) return false;
    var v = num(val);
    if (!(v > 0)) { toast('سعر البيع لازم يكون أكبر من صفر'); paint(true); return false; }
    if (v > 10000000) { toast('الرقم كبير أوي — راجع السعر'); paint(true); return false; }
    var map = {};
    map[String(id)] = v;
    var r = applyMap(map, 'تعديل سعر ' + String(it.name || ''));
    if (!r.ok) { toast(r.msg); paint(true); return false; }
    toast('اتحفظ سعر «' + String(it.name || '') + '»');
    paint(true);
    return true;
  }

  function useOne(id) {
    var it = findItem(id), st = settings();
    if (!it) return;
    var sg = suggestPrice(it.cost, st.target, st.round);
    if (!(sg > 0)) { toast('الصنف ده مالوش تكلفة مسجّلة — اكتب التكلفة الأول'); return; }
    var map = {};
    map[String(id)] = sg;
    var r = applyMap(map, 'اقتراح سعر على ' + String(it.name || ''));
    if (!r.ok) { toast(r.msg); return; }
    toast('السعر بقى ' + money(sg) + ' — ' + pct(marginPct({ price: sg, cost: num(it.cost) })) + ' هامش');
    paint(true);
  }

  function suggestMap(onlyBelow) {
    var st = settings(), map = {}, n = 0;
    items().forEach(function (it) {
      var k = status(it, st).k;
      if (onlyBelow && !(k === 'loss' || k === 'below' || k === 'none')) return;
      var sg = suggestPrice(it.cost, st.target, st.round);
      if (!(sg > 0)) return;
      if (Math.abs(sg - num(it.price)) < 0.01) return;
      map[String(it.id)] = sg;
      n++;
    });
    return { map: map, count: n };
  }

  function applySuggest(onlyBelow) {
    if (!canEdit()) { toast('تعديل الأسعار محتاج صلاحية «المخزون والأسعار»'); return; }
    var p = suggestMap(onlyBelow);
    if (!p.count) { toast('كل الأسعار مطابقة للاقتراح بالفعل'); return; }
    var st = settings();
    var label = (onlyBelow ? 'اقتراح على اللي تحت الحد' : 'اقتراح على كل الأصناف') + ' — هامش ' + pct(st.target);
    var r = applyMap(p.map, label);
    if (!r.ok) { toast(r.msg); return; }
    toast('تم التعديل على ' + itemsWord(r.count) + ' — تقدر ترجع بضغطة من «تراجع»');
    paint(true);
  }

  function undoLast() {
    if (!canEdit()) { toast('تعديل الأسعار محتاج صلاحية «المخزون والأسعار»'); return; }
    var u = undoInfo();
    if (!u) { toast('مفيش تعديل أتراجع عنه'); return; }
    var d = doc(), list = Array.isArray(d.items) ? d.items : [], n = 0;
    list.forEach(function (it) {
      if (!it || !u.prices.hasOwnProperty(String(it.id))) return;
      var old = num(u.prices[String(it.id)]);
      if (!isFinite(old) || old < 0) return;
      it.price = old; it.priceRetail = old;
      n++;
    });
    if (!n) { toast('الأصناف اللي اتغيّرت مش موجودة دلوقتي'); return; }
    if (!saveDoc(d)) { toast('الحفظ فشل — ما رجعتش الأسعار'); return; }
    kvSet(KV.undo, null);
    audit('تسعير: تراجع عن «' + String(u.label || '') + '» — ' + n + ' صنف');
    refreshShell();
    toast('رجعت أسعار ' + itemsWord(n) + ' زي ما كانت');
    paint(true);
  }

  /* ================= تعديل جماعي بمعاينة ================= */
  function bulkModal() {
    if (!canEdit()) { toast('التعديل الجماعي محتاج صلاحية «المخزون والأسعار»'); return; }
    var cats = uniq(items().map(function (i) { return i.cat; }));
    var sups = uniq(items().map(function (i) { return i.supplier; }));
    var plan = null;
    window.QUI.modal({
      title: 'تعديل جماعي للأسعار',
      sub: 'اختار النطاق والزيادة، وشوف المعاينة قبل التطبيق — والتراجع بضغطة واحدة بعد كده.',
      okText: 'طبّق التعديل',
      body: '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<label style="flex:1;min-width:140px"><div class="fl">النطاق</div>' +
        '<select class="input" id="qbScope"><option value="all">كل الأصناف</option><option value="cat">قسم معين</option><option value="sup">مورد معين</option></select></label>' +
        '<label style="flex:1;min-width:150px;display:none" id="qbValWrap"><div class="fl">اختار</div><select class="input" id="qbVal"></select></label>' +
        '</div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
        '<label style="flex:1;min-width:140px"><div class="fl">الزيادة</div>' +
        '<select class="input" id="qbMode"><option value="pct">نسبة ٪</option><option value="amt">مبلغ ثابت (ج)</option></select></label>' +
        '<label style="flex:1;min-width:140px"><div class="fl">القيمة</div>' +
        '<input class="input num" id="qbNum" inputmode="decimal" value="10"></label>' +
        '</div>' +
        '<div id="qbPrev" style="margin-top:12px"></div>',
      onMount: function (h) { bindBulk(h, cats, sups, function (p) { plan = p; }); },
      onOk: function (h, api) {
        if (!plan || !plan.count) { api.msg('مفيش صنف هيتأثر بالإعدادات دي — جرّب نسبة أو نطاق تاني', true); return false; }
        var r = applyMap(plan.map, plan.label);
        if (!r.ok) { api.msg(r.msg, true); return false; }
        toast('تم التعديل على ' + itemsWord(r.count) + ' — تقدر ترجع من «تراجع»');
        paint(true);
        return true;
      }
    });
  }

  function bindBulk(h, cats, sups, setPlan) {
    var scopeEl = h.querySelector('#qbScope'), valWrap = h.querySelector('#qbValWrap');
    var valEl = h.querySelector('#qbVal'), modeEl = h.querySelector('#qbMode');
    var numEl = h.querySelector('#qbNum'), prev = h.querySelector('#qbPrev');
    var s = sales();

    function fillVals() {
      var kind = scopeEl.value;
      valWrap.style.display = kind === 'all' ? 'none' : '';
      var opts = kind === 'cat' ? cats : sups;
      valEl.innerHTML = opts.length
        ? opts.map(function (o) { return '<option value="' + esc(o) + '">' + esc(o) + '</option>'; }).join('')
        : '<option value="">مفيش حاجة مسجّلة</option>';
    }
    function recalc() {
      var kind = scopeEl.value, val = valEl.value;
      var list = scopeItems(kind, val);
      var mode = modeEl.value, v = num(numEl.value);
      var map = {}, rows = [], sum = 0, sumAfter = 0;
      list.forEach(function (it) {
        var p = num(it.price);
        var np = mode === 'pct' ? p * (1 + v / 100) : p + v;
        np = Math.round(np * 100) / 100;
        if (np < 0) np = 0;
        if (Math.abs(np - p) < 0.01) return;
        map[String(it.id)] = np;
        rows.push({ name: it.name, from: p, to: np });
        sum += p * num(it.stock);
        sumAfter += np * num(it.stock);
      });
      var imp = impactMap(map, s);
      var label = (mode === 'pct' ? (v >= 0 ? '+' : '') + fmt(v) + '٪' : (v >= 0 ? '+' : '') + money(v)) +
        ' على ' + (kind === 'all' ? 'كل الأصناف' : (kind === 'cat' ? 'قسم ' : 'مورد ') + String(val || ''));
      setPlan({ map: map, count: rows.length, label: 'تعديل جماعي ' + label, list: list.length });
      prev.innerHTML = rows.length
        ? ('<div style="font-size:12px;color:var(--text-2);margin-bottom:8px;line-height:1.9">الأصناف اللي هتتغير: <b>' + itemsWord(rows.length) + '</b> من ' + fmt(list.length) + ' في النطاق ده.' +
          ' قيمة المخزون: ' + hid(money(sum)) + ' ← <b>' + hid(money(sumAfter)) + '</b>' +
          (imp.qty ? (' · أثر آخر ' + fmt(WIN) + ' يوم على الإيراد: <b>' + (imp.diff >= 0 ? '+' : '') + hid(money(imp.diff)) + '</b>') : '') + '</div>') +
          '<div class="tbl-wrap" style="max-height:200px"><table><thead><tr><th>الصنف</th><th class="num">قبل</th><th class="num">بعد</th></tr></thead><tbody>' +
          rows.slice(0, 60).map(function (r) {
            return '<tr><td>' + esc(r.name) + '</td><td class="num">' + moneyX(r.from) + '</td><td class="num"><b>' + moneyX(r.to) + '</b></td></tr>';
          }).join('') +
          (rows.length > 60 ? '<tr><td colspan="3" style="color:var(--text-2)">و' + fmt(rows.length - 60) + ' صنف كمان…</td></tr>' : '') +
          '</tbody></table></div>'
        : '<div style="font-size:12.5px;color:var(--text-2)">مفيش صنف هيتأثر بالإعدادات دي.</div>';
    }
    scopeEl.onchange = function () { fillVals(); recalc(); };
    valEl.onchange = recalc;
    modeEl.onchange = recalc;
    numEl.oninput = recalc;
    numEl.onchange = recalc;
    fillVals();
    recalc();
  }

  function impactMap(map, s) {
    var byId = {};
    items().forEach(function (it) { byId[String(it.id)] = it; });
    var base = 0, after = 0, qty = 0, cost = 0;
    Object.keys(s.by).forEach(function (id) {
      var it = byId[id];
      if (!it) return;
      var b = s.by[id], cp = num(it.price);
      var np = map.hasOwnProperty(id) ? num(map[id]) : cp;
      base += b.qty * cp;
      after += b.qty * np;
      qty += b.qty;
      cost += b.cost;
    });
    return { base: base, after: after, diff: after - base, qty: qty, cost: cost };
  }

  /* ================= الربط بالشاشة ================= */
  function onClick(ev) {
    var b = ev.target && ev.target.closest ? ev.target.closest('[data-act]') : null;
    if (!b) return;
    var act = b.getAttribute('data-act');
    if (act === 'price') return;
    ev.preventDefault();
    if (act === 'bulk') return bulkModal();
    if (act === 'undo') return undoLast();
    if (act === 'use') return useOne(b.getAttribute('data-id'));
    if (act === 'applybelow') return applySuggest(true);
    if (act === 'applyall') return applySuggest(false);
    if (act === 'showbelow') {
      S.below = true;
      paint(true);
      var body = $('qpBody');
      if (body && body.scrollIntoView) body.scrollIntoView({ block: 'center' });
    }
  }

  var impactTimer = null, qTimer = null;
  function onInput(ev) {
    var el = ev.target;
    if (!el) return;
    if (el.id === 'qpQ') {
      if (qTimer) clearTimeout(qTimer);
      qTimer = setTimeout(function () { S.q = el.value || ''; refreshBody(); }, 160);
      return;
    }
    if (el.id !== 'qpIpct') return;
    if (impactTimer) clearTimeout(impactTimer);
    impactTimer = setTimeout(function () {
      saveSettings({ pct: num(el.value) });
      var box = $('qpImpactBox');
      if (box) box.innerHTML = impactBox(settings());
    }, 260);
  }

  function onChange(ev) {
    var el = ev.target;
    if (!el || !el.getAttribute) return;
    if (el.getAttribute('data-act') === 'price') { setOne(el.getAttribute('data-id'), el.value); return; }
    var id = el.id;
    if (id === 'qpMin') { saveSettings({ min: Math.max(0, Math.min(90, num(el.value))) }); paint(true); return; }
    if (id === 'qpTarget') { saveSettings({ target: Math.max(0, Math.min(90, num(el.value))) }); paint(true); return; }
    if (id === 'qpRound') { saveSettings({ round: num(el.value) }); paint(true); return; }
    if (id === 'qpCat') { S.cat = el.value; refreshBody(); return; }
    if (id === 'qpSort') { S.sort = el.value; refreshBody(); return; }
    if (id === 'qpBelow') { S.below = !!el.checked; refreshBody(); return; }
    if (id === 'qpIpct') { saveSettings({ pct: num(el.value) }); var box = $('qpImpactBox'); if (box) box.innerHTML = impactBox(settings()); return; }
    if (id === 'qpIscope') { S.iscope = el.value; S.ival = ''; paint(true); return; }
    if (id === 'qpIval') { S.ival = el.value; var b2 = $('qpImpactBox'); if (b2) b2.innerHTML = impactBox(settings()); return; }
  }

  function bind() {
    var root = $('qpRoot');
    if (!root || root.__qpBound) return;
    root.__qpBound = 1;
    root.addEventListener('click', onClick);
    root.addEventListener('change', onChange);
    root.addEventListener('input', onInput);
  }

  function paint(keep) {
    var view = $('view');
    if (!view) return;
    var y = window.scrollY || 0;
    view.innerHTML = viewHtml();
    bind();
    refreshBody();
    markNav();
    refreshNavBadge();
    if (keep) window.scrollTo(0, y); else window.scrollTo(0, 0);
  }

  function mount() {
    var view = $('view');
    if (!view) return;
    __active = true;
    window.__lastRoute = ROUTE; /* الشاشة بترندر نفسها بره et، فتعلن routeها بنفسها */
    view.innerHTML = viewHtml();
    var crumb = $('crumb');
    if (crumb) crumb.innerHTML = '<span>قرار</span> / <b>' + TITLE + '</b>';
    bind();
    refreshBody();
    window.scrollTo(0, 0);
    markNav();
    refreshNavBadge();
  }

  /* ================= القائمة الجانبية والربط بالشِل ================= */
  var __active = false;
  var ICON = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"><path d="M12 3v18M8 7h6a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h7"/></svg>';
  var CHEV = '<svg class="ic gchev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>';

  function navBadge() {
    try {
      var st = stats();
      return st.alerts ? '<span class="cnt">' + fmt(st.alerts) + '</span>' : '';
    } catch (e) { return ''; }
  }

  function navItemHtml() {
    return '<div class="nav-item" data-go="' + ROUTE + '">' + ICON + '<span>' + TITLE + '</span>' + navBadge() + '</div>';
  }

  function markNav() {
    var list = $('navList');
    if (!list) return;
    var mine = list.querySelector('[data-go="' + ROUTE + '"]');
    if (!mine) return;
    if (__active) mine.classList.add('active');
    else mine.classList.remove('active');
  }

  function refreshNavBadge() {
    var list = $('navList');
    if (!list) return;
    var mine = list.querySelector('[data-go="' + ROUTE + '"]');
    if (!mine) return;
    var old = mine.querySelector('.cnt');
    if (old) old.remove();
    var b = navBadge();
    if (b) mine.insertAdjacentHTML('beforeend', b);
  }

  /* فتح المجموعة اللي فيها الشاشة مرة واحدة بس، عشان المستخدم يلاقيها */
  function openGroup(body, head) {
    try {
      if (kvGet(KV.nav)) return;
      var g = body.parentNode;
      if (g && g.classList && g.classList.contains('closed')) {
        g.classList.remove('closed');
        if (head) head.setAttribute('aria-expanded', 'true');
        var key = 'qarar2.nav.closed';
        var arr = JSON.parse(localStorage.getItem(key) || '[]') || [];
        var name = head ? head.getAttribute('data-gtoggle') : '';
        var i = arr.indexOf(name);
        if (i > -1) arr.splice(i, 1);
        localStorage.setItem(key, JSON.stringify(arr));
      }
      kvSet(KV.nav, '1');
    } catch (e) {}
  }

  function injectNav() {
    var list = $('navList');
    if (!list) return;
    if (list.querySelector('[data-go="' + ROUTE + '"]')) { markNav(); return; }
    if (list.querySelector('.nav-hits') || list.querySelector('.nav-empty')) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = navItemHtml();
    var node = tmp.firstChild;
    var anchor = list.querySelector('[data-go="stock"],[data-go="wear-stock"],[data-go="pharm-stock"],[data-go="rest-stock"],[data-go="ws-parts"],[data-go="mb-parts"]');
    var body = null, head = null;
    if (anchor && anchor.closest) {
      var grp = anchor.closest('.side-group');
      if (grp) { body = grp.querySelector('.side-gbody'); head = grp.querySelector('.side-ghead'); }
    }
    if (body) {
      body.appendChild(node);
      openGroup(body, head);
    } else {
      var g = document.createElement('div');
      g.className = 'side-group';
      g.innerHTML = '<button type="button" class="side-ghead" data-gtoggle="التسعير" aria-expanded="true"><span class="mono">التسعير</span>' + CHEV + '</button><div class="side-gbody"></div>';
      g.querySelector('.side-gbody').appendChild(node);
      list.appendChild(g);
    }
    markNav();
  }

  function registerNav() {
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen(ROUTE, { label: TITLE, group: 'المخزون والمشتريات', icon: 'money', render: mount });
      }
    } catch (e) {}
  }

  function patchShell() {
    if (!window.QShell || window.QShell.__qpPatched) return;
    var orig = window.QShell.go;
    window.QShell.go = function (r) {
      if (r === ROUTE) { window.__lastRoute = ROUTE; mount(); return; }
      __active = false;
      return orig.apply(window.QShell, arguments);
    };
    window.QShell.__qpPatched = 1;
  }

  document.addEventListener('click', function (ev) {
    var el = ev.target && ev.target.closest ? ev.target.closest('[data-go]') : null;
    if (!el) return;
    if (el.getAttribute('data-go') !== ROUTE) { __active = false; return; }
    ev.preventDefault();
    ev.stopPropagation();
    window.__lastRoute = ROUTE;
    mount();
    try { if (window.__sideClose) window.__sideClose(true); } catch (e) {}
  }, true);

  /* ================= التصدير والتشغيل ================= */
  window.QPricing = {
    route: ROUTE, title: TITLE, view: viewHtml, mount: mount,
    stats: stats, sales: sales, settings: settings, saveSettings: saveSettings,
    suggest: suggestPrice, margin: marginPct, status: status,
    impact: impactOf, impactMap: impactMap, applyMap: applyMap, undoLast: undoLast,
    undoInfo: undoInfo
  };

  function boot() {
    patchShell();
    registerNav();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
