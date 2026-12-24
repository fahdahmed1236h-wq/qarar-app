/* QARAR 2 — الخزنة: رصيد، مصروف بسبب، سحب مالك، تحويل بين الفروع، رصيد افتتاحي، ومطابقة وردية.
   كل رقم محسوب من الحركات المسجلة ومن مبيعات اليوم في نفس الجهاز. */
(function () {
  var KEY = 'cashbox';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  /* الخزنة مصدر واحد للنقد: مفتاح ثابت مش مربوط بفرع */
  function K() { return 'cashbox'; }
  function ar(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  var IN = ['مبيعات كاش', 'تحصيل آجل', 'رصيد افتتاحي', 'تحويل وارد', 'إيداع مالك'];
  var OUT = ['مصروف', 'مصروف ثابت', 'سحب مالك', 'تحويل صادر'];

  function blank() { return { moves: [], shifts: [], seeded: false }; }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.moves = p.moves || []; p.shifts = p.shifts || [];
    return p;
  }
  function save(p) { try { window.QStore.setKv(K(), p); } catch (e) {} return p; }

  function isIn(m) { return IN.indexOf(m.type) > -1; }
  function sumMoves(list) { return list.reduce(function (a, m) { return a + (isIn(m) ? (Number(m.amount) || 0) : -(Number(m.amount) || 0)); }, 0); }
  /* الدرج والبنك حسابين منفصلين: تقفيل الوردية بيعد الدرج بس */
  /* عزل الفروع: درج الفرع النشط بس */
  function scoped(list) { try { return window.QScope ? window.QScope.filter(list) : list; } catch (e) { return list; } }
  function drawer(p) { return sumMoves(scoped(p.moves).filter(function (m) { return (m.account || 'درج') === 'درج'; })); }
  function bank(p) { return sumMoves(scoped(p.moves).filter(function (m) { return m.account === 'بنك'; })); }
  function balance(p) { return drawer(p); }
  /* يوم الحركة بالتوقيت المحلي — ISO مخزّن UTC، و«slice(0,10)» كان بيحسب حركة ١٢:٣٠ بالليل
     على اليوم اللي قبله، فيبقى الرصيد ٨٣ وقايمة النهارده صفر */
  function localDay(ts) {
    try {
      var d = ts ? new Date(ts) : new Date();
      if (isNaN(d.getTime())) return String(ts || '').slice(0, 10);
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    } catch (e) { return String(ts || '').slice(0, 10); }
  }
  function dayMoves(p, d) { var want = d || today(); return scoped(p.moves).filter(function (m) { return m.ts ? localDay(m.ts) === want : (m.date || '').slice(0, 10) === want; }); }
  function byType(p, d) {
    var out = {};
    dayMoves(p, d).forEach(function (m) { out[m.type] = (out[m.type] || 0) + (Number(m.amount) || 0); });
    return out;
  }

  /* مبيعات كاش اليوم من الطلبات المسجلة في نفس الجهاز */
  function salesToday() {
    try {
      var D = window.QD.load(), d0 = today(), cash = 0, credit = 0;
      (D.orders || []).forEach(function (o) {
        if ((o.date || '').slice(0, 10) !== d0) return;
        if (o.status === 'مدفوع') cash += Number(o.total) || 0;
        else credit += Number(o.total) || 0;
      });
      return { cash: Math.round(cash), credit: Math.round(credit), ok: true };
    } catch (e) { return { cash: 0, credit: 0, ok: false }; }
  }

  function addMove(type, amount, reason, extra) {
    if (window.QSec) { var _g = window.QSec.guard('cashbox', 'حركة الخزنة'); if (!_g.ok) return _g; }
    if (window.QPeriod) { var _gp = window.QPeriod.guardDate(window.QDay.iso(), 'حركة خزنة'); if (!_gp.ok) return _gp; }
    var p = load();
    if (!type || !(Number(amount) > 0)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    if ((type === 'مصروف' || type === 'سحب مالك') && !String(reason || '').trim()) return { ok: false, msg: 'اكتب السبب — مفيش مصروف من غير سبب' };
    var _br = (extra && extra.branchId) || (window.QScope ? window.QScope.current() : '');
    p.moves.unshift({ id: uid('MV'), ts: (extra && extra.ts) || new Date().toISOString(), type: type, amount: Number(amount) || 0, reason: String(reason || '').trim(), branch: (extra && extra.branch) || 'الرئيسي', toBranch: (extra && extra.toBranch) || '', account: (extra && extra.account) || 'درج', tag: (extra && extra.tag) || '', branchId: _br });
    save(p);
    return { ok: true };
  }
  /* حركة افتتاحية بتاريخ بداية الدفاتر — بتتسجل في كشف الخزنة نفسه، مش رقم مضاف من بره */
  function setOpening(account, amount, isoDate, note) {
    var p = load(), tag = 'opening-' + (account === 'بنك' ? 'bank' : 'drawer');
    p.moves = p.moves.filter(function (m) { return m.tag !== tag; });
    var v = Number(amount) || 0;
    if (v > 0) {
      p.moves.push({ id: uid('MV'), ts: isoDate || new Date().toISOString(), type: 'رصيد افتتاحي', amount: v,
        reason: note || 'رصيد افتتاحي — ' + account, branch: 'الرئيسي', toBranch: '', account: account, tag: tag });
    }
    save(p);
    return { ok: true, drawer: drawer(p), bank: bank(p) };
  }
  function openShift(opening) {
    if (window.QSec) { var _g = window.QSec.guard('cashbox', 'فتح وردية'); if (!_g.ok) return _g; }
    if (window.QPeriod) { var _gp = window.QPeriod.guardDate(window.QDay.iso(), 'فتح وردية'); if (!_gp.ok) return _gp; }
    var p = load();
    var open = Number(String(opening == null ? '' : opening).replace(/[^\d.\-]/g, ''));
    p.shifts.unshift({ id: uid('SH'), opened: new Date().toISOString(), closed: null, openingCash: isFinite(open) ? open : 0, counted: null, diff: null, reason: '' });
    save(p);
    return p.shifts[0];
  }
  function closeShift(counted, reason) {
    if (window.QSec) { var _g = window.QSec.guard('cashbox', 'تقفيل وردية'); if (!_g.ok) return _g; }
    if (window.QPeriod) { var _gp = window.QPeriod.guardDate(window.QDay.iso(), 'تقفيل وردية'); if (!_gp.ok) return _gp; }
    var p = load();
    var sh = p.shifts.filter(function (x) { return !x.closed; })[0];
    if (!sh) return { ok: false, msg: 'مفيش وردية مفتوحة' };
    var T = shiftMath(p, sh);
    sh.expected = Math.round(T.expected);   /* لقطة وقت الإقفال — الجدول بيقراها ومش بتتحرك بعد كده */
    sh.expectedAt = new Date().toISOString();
    sh.counted = Number(counted) || 0;
    sh.diff = Math.round((sh.counted - sh.expected) * 100) / 100;
    sh.reason = String(reason || '').trim();
    sh.closed = new Date().toISOString();
    save(p);
    return { ok: true, shift: sh, expected: T.expected, diff: sh.diff };
  }
  /* لقطة المتوقع لأي وردية قديمة اتقفلت قبل الإصلاح: تتحسب مرة واحدة وتتثبت */
  function snapshotLegacy() {
    var p = load(), changed = false;
    (p.shifts || []).forEach(function (sh) {
      if (sh && sh.closed && sh.expected == null) {
        sh.expected = Math.round(shiftMath(p, sh).expected);
        sh.expectedAt = String(sh.closed || new Date().toISOString());
        changed = true;
      }
    });
    if (changed) save(p);
    return p;
  }
  function shiftMath(p, sh) {
    /* حركات الوردية = اللي اتسجلت بعد لحظة الفتح بس. قبل كده كان بياخد حركات اليوم كله،
       ورصيد الدرج أصلاً جواه مبيعات اليوم — فالـ83 كانت بتتحسب مرتين (166 بدل 83). */
    var openedAt = sh.opened ? new Date(sh.opened).getTime() : 0;
    var mv = scoped(p.moves).filter(function (m) {
      var t = m.ts ? new Date(m.ts).getTime() : 0;
      return t && (!openedAt || t >= openedAt);
    });
    var salesCash = 0, credit = 0, exp = 0;
    mv.forEach(function (m) {
      if (m.type === 'مبيعات كاش') salesCash += Number(m.amount) || 0;
      if (m.type === 'تحصيل آجل') credit += Number(m.amount) || 0;
      if (m.type === 'مصروف' || m.type === 'مصروف ثابت' || m.type === 'سحب مالك' || m.type === 'تحويل صادر') exp += Number(m.amount) || 0;
    });
    var expected = (Number(sh.openingCash) || 0) + salesCash + credit - exp;
    return { opening: Number(sh.openingCash) || 0, salesCash: salesCash, credit: credit, exp: exp, expected: Math.round(expected) };
  }

  function fixedExpenses() {
    try { var D = window.QD.load(); return (D.expenses || []).map(function (x) { return { name: x.name, amount: Number(x.amount) || 0 }; }); } catch (e) { return []; }
  }
  function fixedText() {
    var F = fixedExpenses();
    if (!F.length) return 'مفيش مصاريف ثابتة مسجلة.';
    var tot = F.reduce(function (a, x) { return a + x.amount; }, 0);
    var done = load().moves.filter(function (m) { return m.type === 'مصروف ثابت' && localDay(m.ts).slice(0, 7) === today().slice(0, 7); });
    return F.map(function (x) { return esc(x.name) + ' ' + money(x.amount); }).join(' · ') + ' — الإجمالي ' + money(tot) +
      (done.length ? ' · مسجّلة الشهر ده (' + fmt(done.length) + ' حركة)' : ' · لسه ما اتسجلتش الشهر ده');
  }
  function postFixed() {
    var p = load(), F = fixedExpenses(), m0 = today().slice(0, 7), n = 0;
    F.forEach(function (x) {
      var exists = p.moves.some(function (m) { return m.type === 'مصروف ثابت' && m.reason === x.name && (m.ts || '').slice(0, 7) === m0; });
      if (exists || !(x.amount > 0)) return;
      p.moves.unshift({ id: uid('MV'), ts: new Date().toISOString(), type: 'مصروف ثابت', amount: x.amount, reason: x.name, branch: 'الرئيسي' });
      n++;
    });
    save(p);
    return n;
  }

  /* ---------- الشاشة ---------- */
  function head(t, d, actions, badges) {
    return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + d + '</div></div><div style="display:flex;gap:8px;align-items:center">' + (badges || '') + (actions || '') + '</div></div>';
  }
  function kpi(label, value, sub, tone) {
    return '<div class="kpi' + (tone ? ' tone-' + tone : '') + '"><div class="k"><span class="mono">' + esc(label) + '</span></div>' +
      '<div class="v num">' + value + '</div><div class="d">' + esc(sub) + '</div></div>';
  }

  function view() {
    var p = snapshotLegacy(), bal = balance(p), bankBal = bank(p), T = byType(p), S = salesToday();
    /* دفعات اتحوّلت من البنك قبل ما يتسجل رصيده = رقم سالب مربك. بنقول للتاجر يعمل إيه بدل ما نعرضه. */
    var bankWarn = bankBal < -0.004;
    var open = p.shifts.filter(function (x) { return !x.closed; })[0];
    var mv = dayMoves(p).slice(0, 12);
    var rows = mv.map(function (m) {
      var inn = isIn(m);
      return '<tr><td>' + esc(m.type) + (m.account === 'بنك' ? ' <span style="font-size:11px;color:var(--text-3)">· بنك</span>' : '') + '</td><td class="num" style="color:' + (inn ? 'var(--success-text)' : 'var(--danger-text)') + '">' + (inn ? '+' : '−') + ' ' + money(m.amount) + '</td>' +
        '<td style="white-space:normal;color:var(--text-2);font-size:11.5px">' + esc(m.reason || '—') + (m.toBranch ? ' · إلى ' + esc(m.toBranch) : '') + '</td>' +
        '<td style="font-size:11px;color:var(--text-3)">' + esc(ar(m.ts)) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" style="padding:16px;color:var(--muted)">مفيش حركات النهارده.</td></tr>';

    var shiftBox;
    if (!open) {
      shiftBox = '<div style="padding:14px">' +
        '<div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">' +
        '<label><div class="fl">١) الكاش اللي عدّيته في الدرج دلوقتي — <b>رقم</b></div><input class="input num" id="cbOpenCash" inputmode="decimal" placeholder="مثال: 83" style="width:180px;font-size:16px;font-weight:700"></label>' +
        '<button class="btn primary" id="cbOpenShift">افتح وردية</button></div>' +
        '<div style="font-size:11.5px;color:var(--text-2);margin-top:8px;line-height:1.8">' +
        'الكاش اللي في الدرج دلوقتي: <b>' + money(bal) + '</b> — ده اللي بتعدّه، مش الافتتاحي المحسوب. ' +
        'الرقم اللي هتكتبه هو بداية الوردية، وأي بيع كاش بعد كده بيتحسب عليها لوحده (مبيعات قبل الفتح مش بتتحسب).</div></div>';
    } else {
      var M = shiftMath(p, open);
      shiftBox = '<div style="padding:14px">' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:12px">' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">كاش افتتاحي</span></div><div class="v num">' + money(M.opening) + '</div></div>' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">مبيعات كاش</span></div><div class="v num">' + money(M.salesCash) + '</div><div class="d">' + (S.ok ? 'من طلبات اليوم' : '—') + '</div></div>' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">تحصيل آجل</span></div><div class="v num">' + money(M.credit) + '</div></div>' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">مصروفات</span></div><div class="v num">' + money(M.exp) + '</div></div></div>' +
        '<div style="font-size:12.5px;color:var(--text-2);margin-bottom:10px">المتوقع في الدرج: ' + money(M.opening) + ' + ' + money(M.salesCash) + ' + ' + money(M.credit) + ' − ' + money(M.exp) + ' = <b style="color:var(--text)">' + money(M.expected) + '</b></div>' +
        '<div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">' +
        '<label><div class="fl">١) الكاش الفعلي اللي عدّيته — <b>رقم بالجنيه</b></div><input class="input num" id="cbCount" inputmode="decimal" placeholder="مثال: 83" style="width:170px;font-size:16px;font-weight:700"></label>' +
        '<label style="flex:1;min-width:180px"><div class="fl">٢) سبب الفرق — <b>كلام، مش رقم</b> (لو فيه فرق)</div><input class="input" id="cbDiffWhy" placeholder="مثال: فكة / خطأ تحصيل"></label>' +
        '<button class="btn primary" id="cbCloseShift">اقفل الوردية</button></div>' +
        '<div style="font-size:11.5px;color:var(--text-3);margin-top:8px">الوردية فتحت ' + esc(ar(open.opened)) + '</div></div>';
    }

    var shiftRows = p.shifts.slice(0, 6).map(function (sh) {
      var exp = (sh.expected != null) ? Number(sh.expected) : shiftMath(p, sh).expected;
      return '<tr><td>' + esc(ar(sh.opened)) + '</td><td class="num">' + money(exp) + '</td>' +
        '<td class="num">' + (sh.counted == null ? '—' : money(sh.counted)) + '</td>' +
        '<td class="num" style="color:' + (sh.diff == null ? 'inherit' : (sh.diff === 0 ? 'var(--success-text)' : 'var(--danger-text)')) + '">' + (sh.diff == null ? '—' : money(sh.diff)) + '</td>' +
        '<td style="white-space:normal;font-size:11.5px;color:var(--text-2)">' + esc(sh.reason || '—') + '</td></tr>';
    }).join('') || '<tr><td colspan="5" style="padding:16px;color:var(--muted)">مفيش ورديات مقفولة.</td></tr>';

    return head('الخزنة', 'رصيد الخزنة من الحركات المسجلة، ومطابقة الدرج آخر الوردية.',
      '<button class="btn" data-go="money">الفلوس</button>', '<span class="chip">' + esc(today()) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('رصيد الدرج', money(bal), 'من ' + fmt(scoped(p.moves).length) + ' حركة مسجلة', 'gold') +
      kpi('رصيد البنك', bankWarn ? 'مش متسجل' : money(bankBal),
        bankWarn ? 'البنك مش عليه رصيد — سجّل رصيد افتتاحي أو إيداع' : 'حساب منفصل — مش في تقفيل الوردية',
        bankWarn ? 'orange' : 'blue') +
      kpi('مبيعات كاش النهارده', money(T['مبيعات كاش'] || S.cash || 0), S.ok ? 'من طلبات اليوم' : '—', 'blue') +
      kpi('مصروفات النهارده', money(T['مصروف'] || 0), 'بسبب مكتوب', (T['مصروف'] ? 'orange' : 'green')) +
      kpi('تحصيل آجل النهارده', money(T['تحصيل آجل'] || 0), 'من العملاء', 'green') + '</div>' +
      (bankWarn ? '<div class="panel" style="margin-top:12px"><div style="padding:12px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
        '<div style="flex:1;min-width:200px;font-size:13px;color:var(--text-2)"><b style="color:var(--text)">البنك مش عليه رصيد.</b> ' +
        'فيه دفعات اتحوّلت من البنك قبل ما تسجّل رصيده، فالرقم مش حقيقي. سجّل رصيد افتتاحي أو إيداع مرة واحدة.</div>' +
        '<button class="btn primary" id="cbBankFix">سجّل رصيد البنك</button></div></div>' : '') +
      codPanel() +
      '<div style="display:grid;grid-template-columns:1fr 1.15fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>مصاريف الشهر الثابتة</h2><div class="spacer"></div><span class="chip">من بيانات المحل</span></div>' +
      '<div style="padding:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="font-size:12.5px;color:var(--text-2);flex:1">' + fixedText() + '</div><button class="btn" id="cbFixed">سجّلها كحركة خزنة</button></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>حركة سريعة</h2><div class="spacer"></div><span class="chip">بتتسجل بالسبب</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<label><div class="fl">الحساب</div><select class="input" id="cbAcct"><option>درج</option><option>بنك</option></select></label>' +
      '<label><div class="fl">نوع الحركة</div><select class="input" id="cbType">' + ['مصروف', 'سحب مالك', 'تحويل صادر', 'تحصيل آجل', 'مبيعات كاش', 'رصيد افتتاحي', 'إيداع مالك'].map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">المبلغ</div><input class="input" id="cbAmount" inputmode="decimal" placeholder="150"></label>' +
      '<label style="grid-column:1/3"><div class="fl">السبب / البيان</div><input class="input" id="cbReason" placeholder="مثال: فاتورة كهربا / سحب شخصي"></label>' +
      '<label style="grid-column:1/3" id="cbToWrap"><div class="fl">إلى فرع (للتحويل)</div><input class="input" id="cbTo" placeholder="فرع المهندسين"></label>' +
      '<div style="grid-column:1/3"><button class="btn primary" id="cbAdd" style="width:100%;height:44px">سجّل الحركة</button></div>' +
      '</div><div id="cbMsg" style="padding:0 14px 14px;font-size:11.5px;color:var(--muted);min-height:16px"></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>مطابقة الوردية</h2><div class="spacer"></div><span class="chip gold">' + (open ? 'مفتوحة' : 'مقفولة') + '</span></div>' + shiftBox + '</div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>حركة النهارده</h2><div class="spacer"></div><span class="chip">' + fmt(dayMoves(p).length) + ' حركة</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>النوع</th><th>المبلغ</th><th>البيان</th><th>الوقت</th></tr></thead><tbody>' + rows + '</tbody></table></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>الورديات</h2><div class="spacer"></div><span class="chip">المتوقع مقابل الفعلي</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>فتحت</th><th>المتوقع</th><th>الفعلي</th><th>الفرق</th><th>السبب</th></tr></thead><tbody>' + shiftRows + '</tbody></table></div></div>';
  }

  /* عهدة تحصيل الدفع عند التسليم: الفلوس اللي مع السائق ومش في الدرج — بتتسوى من هنا */
  function codPanel() {
    var B = window.QBiz;
    if (!B || !B.codSummary) return '';
    var C;
    try { C = B.codSummary(); } catch (e) { return ''; }
    var rows = (C.open || []).map(function (s) {
      var age = Math.max(0, Math.floor((Date.now() - new Date(s.at).getTime()) / 86400000));
      return '<tr><td>' + esc(s.waybill) + '</td><td>' + esc(s.client) + '</td>' +
        '<td class="num">' + money(s.collected) + '</td>' +
        '<td class="dt">' + esc(ar(s.at)) + '</td>' +
        '<td class="opt">' + esc((s.proof && s.proof.receiver) || '—') + '</td>' +
        '<td class="num">' + (age > 0 ? fmt(age) + ' يوم' : 'النهارده') + '</td></tr>';
    }).join('');
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>عهدة تحصيل مع السائقين</h2><div class="spacer"></div>' +
      '<span class="chip ' + (C.total > 0 ? 'gold' : 'teal') + '">' + money(C.total) + '</span></div>' +
      (rows
        ? '<div style="padding:0 16px 4px;font-size:12px;color:var(--text-2)">فلوس اتحصلت عند التسليم ولسه مع السائق — مش في الدرج. ' +
          (C.oldestDays ? 'أقدم شحنة من ' + fmt(C.oldestDays) + ' يوم. ' : '') + (C.settledTodayCount ? 'مسوّى النهارده ' + money(C.settledToday) + '.' : '') + '</div>' +
          '<div class="tbl-wrap" style="max-height:none"><table class="q-numrtl cod-tbl"><thead><tr><th>البوليصة</th><th>العميل</th><th>المحصّل</th><th>اتسلمت في</th><th class="opt">المستلم</th><th>في العهدة</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
          '<div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap;padding:12px 16px">' +
          '<label style="flex:1;min-width:170px"><div class="fl">السائق اللي معاه الفلوس</div><input class="input" id="cbCodDriver" placeholder="اسم السائق"></label>' +
          '<label style="display:flex;gap:6px;align-items:center;font-size:12.5px;white-space:nowrap"><input type="checkbox" id="cbCodCash" checked> حوّل المبلغ للخزنة</label>' +
          '<button class="btn primary" id="cbCodSettle">تسوية العهدة</button></div>' +
          '<div id="cbCodMsg" class="qdate-hint" style="padding:0 16px 12px"></div>'
        : '<div style="padding:14px 16px;font-size:12.5px;color:var(--text-2)">مفيش تحصيل مع سائقين — كل شحنة اتسلمت بتحصيل اتسوّت.</div>') +
      (C.last ? '<div style="padding:0 16px 12px;font-size:11.5px;color:var(--text-3)">آخر تسوية: ' + esc(C.last.driver) + ' · ' + money(C.last.amount) +
        ' · ' + esc(ar(C.last.at)) + (C.last.toCashbox ? ' · اتحوّلت للخزنة' : ' · لسه مع السائق') + '</div>' : '') +
      '</div>';
  }

  function bind() {
    var CS = $('cbCodSettle');
    if (CS) CS.onclick = function () {
      var r = window.QBiz.codSettle({ driver: ($('cbCodDriver') || {}).value, toCashbox: !!($('cbCodCash') || {}).checked });
      if (!r.ok) { var m = $('cbCodMsg'); if (m) { m.textContent = r.msg; m.className = 'qdate-hint bad'; } return; }
      window.__qarar2.go('cashbox');
    };
    (function () {
      var T = $('cbType'), W = $('cbToWrap');
      if (!T || !W) return;
      var upd = function () { W.style.display = (T.value === 'تحويل صادر') ? '' : 'none'; };
      T.onchange = upd; upd();
    })();
    var BF = $('cbBankFix');
    if (BF) BF.onclick = function () {
      var A2 = $('cbAcct'), T2 = $('cbType'), M2 = $('cbAmount');
      if (A2) A2.value = 'بنك';
      if (T2) { T2.value = 'رصيد افتتاحي'; if (T2.onchange) T2.onchange(); }
      if (M2) { M2.value = ''; M2.focus(); }
      var msg = $('cbMsg');
      if (msg) msg.textContent = 'اكتب رصيد البنك الحقيقي في «المبلغ» واضغط «سجّل الحركة».';
    };
    var F = $('cbFixed');
    if (F) F.onclick = function () { postFixed(); window.__qarar2.go('cashbox'); };
    var A = $('cbAdd');
    if (A) A.onclick = function () {
      var isTransfer = ($('cbType').value === 'تحويل صادر');
      var acct = ($('cbAcct') && $('cbAcct').value === 'بنك') ? 'بنك' : 'درج';
      var r = addMove($('cbType').value, $('cbAmount').value, $('cbReason').value,
        { toBranch: isTransfer && $('cbTo') ? $('cbTo').value : '', account: acct });
      var m = $('cbMsg');
      if (!r.ok) { if (m) m.textContent = r.msg; return; }
      window.__qarar2.go('cashbox');
    };
    var O = $('cbOpenShift');
    if (O) O.onclick = function () { openShift($('cbOpenCash').value); window.__qarar2.go('cashbox'); };
    var C = $('cbCloseShift');
    if (C) C.onclick = function () {
      var msgEl = $('cbMsg'), raw = String($('cbCount').value || '').trim(), why = String($('cbDiffWhy').value || '').trim();
      var p0 = load(), sh0 = p0.shifts.filter(function (x) { return !x.closed; })[0];
      var M0 = sh0 ? shiftMath(p0, sh0) : { expected: 0 };
      if (!raw) {
        if (msgEl) msgEl.textContent = /^\s*[\d.,]+\s*$/.test(why)
          ? 'الرقم ده في خانة «سبب الفرق». الكاش الفعلي بيتكتب في الخانة الأولى اللي جنبه.'
          : 'اكتب الكاش الفعلي اللي عدّيته الأول — القفل بيقارن المتوقع (' + money(M0.expected) + ') بالفعلي.';
        return;
      }
      var counted = Number(String(raw).replace(/[^\d.\-]/g, ''));
      if (!isFinite(counted)) { if (msgEl) msgEl.textContent = 'الكاش الفعلي لازم يكون رقم — مثال: 83'; return; }
      var diff = Math.round((counted - M0.expected) * 100) / 100;
      if (diff !== 0) {
        var big = Math.abs(diff) >= Math.max(20, Math.abs(M0.expected) * 0.1);
        if (big && !why) {
          if (msgEl) msgEl.textContent = 'الفرق ' + money(diff) + ' كبير — اكتب سبب الفرق في الخانة التانية قبل القفل.';
          return;
        }
        var okGo = false;
        try {
          okGo = confirm('المتوقع في الدرج: ' + money(M0.expected) + '\nالفعلي اللي كتبته: ' + money(counted) +
            '\nالفرق: ' + money(diff) + (why ? '\nالسبب: ' + why : '') + '\n\nتقفل الوردية بالفرق ده؟');
        } catch (e) { okGo = true; }
        if (!okGo) { if (msgEl) msgEl.textContent = 'القفل اتوقف — عدّل الكاش الفعلي أو السبب.'; return; }
      }
      var r = closeShift(counted, why);
      if (!r.ok && msgEl) { msgEl.textContent = r.msg; return; }
      window.__qarar2.go('cashbox');
    };
  }

  window.QCashbox = { render: view, bind: bind, load: load, save: save, balance: balance, drawer: drawer, bank: bank, setOpening: setOpening, postFixed: postFixed, fixedExpenses: fixedExpenses, addMove: addMove, openShift: openShift, closeShift: closeShift, shiftMath: shiftMath, salesToday: salesToday };
})();
