/* QARAR 2 — الخزنة: رصيد، مصروف بسبب، سحب مالك، تحويل بين الفروع، رصيد افتتاحي، ومطابقة وردية.
   كل رقم محسوب من الحركات المسجلة ومن مبيعات اليوم في نفس الجهاز. */
(function () {
  var KEY = 'cashbox';
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  /* يوم العمل محلي صريح (QDay = توقيت جهاز المستخدم، مصر عادةً): ts محفوظة
     UTC ISO، فقصّ أول 10 حروف كان بيحسب حركة 00:47 القاهرة (22:47 UTC اليوم
     اللي قبله) على اليوم اللي فات — «حركة النهارده 0» والرصيد 83. التاريخ
     المجرد YYYY-MM-DD (افتتاحي/قديم) بيمر زي ما هو من غير تحويل منطقة. */
  function dayKey(ts) {
    var t = String(ts || '');
    if (!t) return '';
    if (t.length === 10) return t;
    try { return window.QDay.iso(t); } catch (e) { return t.slice(0, 10); }
  }
  var uidSeq = 0;
  function uid(p) { return p + '-' + Date.now().toString(36) + '-' + (++uidSeq).toString(36) + Math.floor(Math.random() * 1679616).toString(36); }
  /* الخزنة مصدر واحد للنقد: مفتاح ثابت مش مربوط بفرع */
  function K() { return 'cashbox'; }
  function ar(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  var IN = ['مبيعات كاش', 'مبيعات بنكية', 'محفظة', 'تحصيل آجل', 'رصيد افتتاحي', 'تحويل وارد', 'إيداع مالك', 'مبيعات', 'تعويض فشل حفظ (وارد)', 'عكس مصروف']; /* 'مبيعات': نوع قديم لتحصيل الفواتير قبل موجة 3 — داخل، كان بيتحسب خارج بالغلط. 'عكس مصروف': فك دفع مصروف (وارد للدرج) — مش تعويض فشل حفظ، وبيتولد من فك الدفع بس مش من حركة سريعة يدوية */
  /* الخارج صريح بالقائمة: مرتجع الكاشير (نقدي من الدرج / محفظة من حساب المحفظة) وعكس
     التحصيل والتعويض الصادر — الحساب ما يعتمدش على «النوع مش في IN» أبدًا. */
  var OUT = ['مصروف', 'مصروف ثابت', 'دفع مورد', 'سحب مالك', 'تحويل صادر', 'عكس تحصيل', 'مرتجع نقدي', 'مرتجع محفظة', 'مرتجع بنكي', 'تعويض فشل حفظ (صادر)']; /* 'دفع مورد': خروج خزنة صريح بحساب وسيلته (درج/محفظة/بنك) — مش مصروف تشغيل ومش صفر */

  function blank() { return { moves: [], shifts: [], seeded: false }; }
  function load() {
    var p = null;
    try { p = window.QStore.kv(K()); } catch (e) {}
    if (!p || typeof p !== 'object') p = blank();
    p.moves = Array.isArray(p.moves) ? p.moves : [];
    p.shifts = Array.isArray(p.shifts) ? p.shifts : [];
    return p;
  }
  /* الحفظ بيقول الحقيقة: false لو الكتابة على الجهاز فشلت، عشان اللي سجّل حركة
     يعرف إنها ما اتحفظتش بدل نجاح كداب. */
  function save(p) { try { return window.QStore.setKv(K(), p) !== false; } catch (e) { return false; } }
  /* حفظ داخلي ما يمسحش الأحدث: المخزن كتلة واحدة، فلو حركة/وردية اتكتبت
     بعد ما النسخة دي اتحمّلت (تبويب تاني/مزامنة/كتابة متداخلة) الحفظ الأعمى
     كان هيمسحها. حركات الخزنة ما بتتحذفش أصلًا، فدمج اللي في المخزن ومش في
     النسخة آمن: حركات مفقودة بتتضم، ووردية اتقفلت بره ما ترجعش مفتوحة.
     الحد الباقي: سباق بين آخر قراءة والكتابة نفسها مفيش له CAS في QStore. */
  function saveMerged(p) {
    var cur = null;
    try { cur = window.QStore.kv(K()); } catch (e) {}
    if (cur && typeof cur === 'object') {
      var ids = {}, missing = [];
      p.moves.forEach(function (m) { if (m && m.id) ids[m.id] = 1; });
      (Array.isArray(cur.moves) ? cur.moves : []).forEach(function (m) {
        if (m && m.id && !ids[m.id]) { ids[m.id] = 1; missing.push(m); }
      });
      if (missing.length) p.moves = missing.concat(p.moves);
      var byId = {};
      p.shifts.forEach(function (s, i) { if (s && s.id) byId[s.id] = i; });
      (Array.isArray(cur.shifts) ? cur.shifts : []).forEach(function (s) {
        if (!s || !s.id) return;
        if (!(s.id in byId)) { byId[s.id] = p.shifts.length; p.shifts.push(s); }
        else if (s.closed && !p.shifts[byId[s.id]].closed) p.shifts[byId[s.id]] = s;
      });
    }
    return save(p);
  }
  /* حارس مكافئ لعقد addMove للمسارات اللي مش حركة مال (فتح/قفل وردية):
     صلاحية + فترة مقفولة، وفشل الحارس نفسه رفض معلن مش exception. */
  function guardCashbox(what) {
    try {
      if (window.QSec) { var g = window.QSec.guard('cashbox', what); if (!g || !g.ok) return { ok: false, msg: (g && g.msg) || 'مش مسموح — ' + what + ' محتاج صلاحية من المالك.' }; }
      if (window.QPeriod) { var gp = window.QPeriod.guardDate(window.QDay.iso(), what); if (!gp || !gp.ok) return { ok: false, msg: (gp && gp.msg) || 'الفترة مقفولة — ' + what + ' مرفوض.' }; }
    } catch (e) { return { ok: false, msg: 'حارس الخزنة رفض ' + what + ': ' + String((e && e.message) || e) }; }
    return { ok: true };
  }

  function isIn(m) { return !!m && IN.indexOf(m.type) > -1; }
  function isOut(m) { return !!m && OUT.indexOf(m.type) > -1; }
  /* نوع مش في القائمتين = صفر في الحساب (مش خارج بالافتراض) — يبان في الكشف بعلامة ؟ لحد ما يتصنّف */
  function signed(m) { var v = Number(m && m.amount) || 0; return isIn(m) ? v : (isOut(m) ? -v : 0); }
  function sumMoves(list) { return list.reduce(function (a, m) { return a + signed(m); }, 0); }
  /* الدرج والبنك حسابين منفصلين: تقفيل الوردية بيعد الدرج بس */
  function drawer(p) { return sumMoves(p.moves.filter(function (m) { return (m.account || 'درج') === 'درج'; })); }
  function bank(p) { return sumMoves(p.moves.filter(function (m) { return m.account === 'بنك'; })); }
  function wallet(p) { return sumMoves(p.moves.filter(function (m) { return m.account === 'محفظة'; })); }
  function balance(p) { return drawer(p); }
  function dayMoves(p, d) { return p.moves.filter(function (m) { return dayKey(m.ts) === (d || today()); }); }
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
        if (dayKey(o.date) !== d0) return;
        if (o.status === 'مدفوع') cash += Number(o.total) || 0;
        else credit += Number(o.total) || 0;
      });
      return { cash: Math.round(cash), credit: Math.round(credit), ok: true };
    } catch (e) { return { cash: 0, credit: 0, ok: false }; }
  }

  /* ===== عقد addMove الحرفي (موجة 3 — كل المستدعين يبنوا عليه) =====
     نجاح جديد:            { ok: true }
     tag مكرر مطابق تمامًا: { ok: true, duplicate: true } — لا حركة جديدة،
                            وبيتفحص قبل حارسَي الصلاحية/الفترة: الفلوس اتسجلت
                            خلاص، فإعادة المحاولة (treasuryPending في retail)
                            لازم تتصفّر حتى لو الفترة اتقفلت بعد التسجيل.
                            «مطابق» = نفس type وamount (±0.004) وaccount
                            وbranch وtoBranch وreason بعد trim (الوقت مش شرط).
     أي رفض:               { ok: false, msg: 'سبب عربي' } — صلاحية، فترة
                            مقفولة، مبلغ/سبب غير صالح، فشل حفظ، أو tag مكرر
                            ببيانات مختلفة (تعارض وسم: الحركة الجديدة ما
                            اتسجلتش، والنجاح الكداب كان هيصفّر pending
                            والفلوس بالمبلغ/الحساب الغلط).
     عمره ما يرجع null/undefined/false ولا يرمي exception من الحراس. */
  function addMove(type, amount, reason, extra) {
    extra = extra || {};
    var want = { type: type, amount: Number(amount) || 0, reason: String(reason || '').trim(),
      branch: extra.branch || 'الرئيسي', toBranch: extra.toBranch || '',
      account: extra.account || 'درج', tag: extra.tag || '' };
    var p = load();
    if (want.tag) {
      var prev = null;
      for (var i = 0; i < p.moves.length; i++) if (p.moves[i].tag === want.tag) { prev = p.moves[i]; break; }
      if (prev) {
        var same = prev.type === want.type &&
          Math.abs((Number(prev.amount) || 0) - want.amount) <= 0.004 &&
          (prev.account || 'درج') === want.account &&
          (prev.branch || 'الرئيسي') === want.branch &&
          (prev.toBranch || '') === want.toBranch &&
          String(prev.reason || '').trim() === want.reason;
        if (same) return { ok: true, duplicate: true };
        return { ok: false, msg: 'تعارض وسم خزنة «' + want.tag + '»: فيه حركة مسجلة بنفس الوسم ببيانات مختلفة (' +
          prev.type + ' ' + (Number(prev.amount) || 0) + ' · حساب ' + (prev.account || 'درج') +
          ') — الحركة الجديدة (' + want.type + ' ' + want.amount + ' · حساب ' + want.account +
          ') ما اتسجلتش، راجع الخزنة يدويًا' };
      }
    }
    try {
      if (window.QSec) { var _g = window.QSec.guard('cashbox', 'حركة الخزنة'); if (!_g || !_g.ok) return { ok: false, msg: (_g && _g.msg) || 'مش مسموح — حركة الخزنة محتاجة صلاحية من المالك.' }; }
      if (window.QPeriod) { var _gp = window.QPeriod.guardDate(window.QDay.iso(), 'حركة خزنة'); if (!_gp || !_gp.ok) return { ok: false, msg: (_gp && _gp.msg) || 'الفترة مقفولة — حركة الخزنة مرفوضة.' }; }
    } catch (e) { return { ok: false, msg: 'حارس الخزنة رفض الحركة: ' + String((e && e.message) || e) }; }
    if (!type || !(want.amount > 0) || !isFinite(want.amount)) return { ok: false, msg: 'المبلغ لازم يكون أكبر من صفر' };
    if ((type === 'مصروف' || type === 'دفع مورد' || type === 'سحب مالك') && !want.reason) return { ok: false, msg: 'اكتب السبب — مفيش مصروف من غير سبب' };
    /* تحصيل آجل يدوي بلا بيان = فلوس عميل مجهول ما تتراجعش ولا تتميز
       عن تحصيل ملف عميل اتسجل تلقائيًا (ازدواج). كل المسارات التلقائية
       بتبعت بيانها أصلًا، فالإلزام هنا بيقفل اليدوي الأعمى بس، وفحص
       الوسم المكرر فوق بيسبقه فإعادة المحاولة المسجلة duplicate زي ما هي. */
    if (type === 'تحصيل آجل' && !want.reason) return { ok: false, msg: 'اكتب بيان التحصيل (اسم العميل/رقم الفاتورة) — ولو التحصيل من ملف عميل سجّله من ملفه هناك عشان المستحق ينقص والفلوس تدخل حسابها مرة واحدة، ما تكرروش هنا يدويًا' };
    var mv = { id: uid('MV'), ts: extra.ts || new Date().toISOString(), type: want.type, amount: want.amount, reason: want.reason, branch: want.branch, toBranch: want.toBranch, account: want.account, tag: want.tag };
    p.moves.unshift(mv);
    if (!saveMerged(p)) { p.moves = p.moves.filter(function (m) { return m !== mv; }); return { ok: false, msg: 'حركة الخزنة ما اتحفظتش على الجهاز — ما اتسجلتش' }; }
    return { ok: true };
  }
  /* تعويض حركة اتسجلت وبعدين حفظ المستند اللي وراها فشل (فاتورة/دفعة): قيد عكسي
     صريح بوسم مربوط بوسم الأصلية (tag + '-comp') وبنفس الحساب — الأصلية باقية في
     الكشف للتدقيق، مفيش حذف صامت، وصافي الخزنة يرجع زي ما كان. تكرار التعويض
     بنفس الوسم والبيانات بيرجع {ok:true,duplicate:true} من addMove فمفيش تعويض مزدوج.
     نوع القيد العكسي مقيد بقائمة مسموحة (opts.reversalType): الافتراضي
     «تعويض فشل حفظ» باتجاهه زي ما هو، و«عكس مصروف» لفك دفع مصروف بس
     (أصلية «مصروف») — مفيش أنواع حرة، وأي نوع تاني رفض معلن بلا حركة. */
  function compensate(origType, amount, origTag, account, why, opts) {
    var inn = IN.indexOf(origType) > -1, out = OUT.indexOf(origType) > -1;
    if ((!inn && !out) || !(Number(amount) > 0)) return { ok: false, msg: 'تعويض غير ممكن: نوع الحركة الأصلية مش مصنّف أو المبلغ صفر' };
    var defType = inn ? 'تعويض فشل حفظ (صادر)' : 'تعويض فشل حفظ (وارد)';
    var wantType = (opts && opts.reversalType) || defType;
    if (wantType !== defType && !(wantType === 'عكس مصروف' && origType === 'مصروف'))
      return { ok: false, msg: 'نوع عكس غير مسموح «' + wantType + '» لحركة «' + origType + '» — المسموح: «' + defType + '»' +
        (origType === 'مصروف' ? ' أو «عكس مصروف» لفك الدفع' : '') + '، الحركة ما اتسجلتش' };
    var acct = account || 'درج';
    /* توافق خلفي: فك دفع قديم اتسجل «تعويض فشل حفظ (وارد)» بنفس الوسم
       والمبلغ والحساب قبل ما «عكس مصروف» يبقى نوعه — تكرار الفك عليه
       duplicate بلا حركة ثانية ولا تعارض وسم، والقديمة باقية كما هي
       مقروءة ومحسوبة واردة. مبلغ/حساب مختلف بيقع في تعارض وسم addMove. */
    if (wantType === 'عكس مصروف' && origTag) {
      var prev = load().moves.filter(function (m) { return m.tag === origTag + '-comp'; })[0];
      if (prev && prev.type === 'تعويض فشل حفظ (وارد)' &&
          Math.abs((Number(prev.amount) || 0) - Number(amount)) <= 0.004 &&
          (prev.account || 'درج') === acct)
        return { ok: true, duplicate: true, legacyType: prev.type };
    }
    var isExpRev = wantType === 'عكس مصروف';
    return addMove(wantType, Number(amount),
      (isExpRev ? (why || 'فك دفع مصروف وإرجاعه غير مدفوع')
                : 'تعويض تلقائي: ' + (why || 'فشل حفظ المستند بعد تسجيل حركة الخزنة')) +
      ' — عكس حركة «' + origType + '»' + (origTag ? ' بوسم ' + origTag : '') + ' (الأصلية باقية للتدقيق)',
      { tag: origTag ? origTag + '-comp' : '', account: acct });
  }
  /* حركة افتتاحية بتاريخ بداية الدفاتر — بتتسجل في كشف الخزنة نفسه، مش رقم مضاف من بره.
     عقدها عقد addMove بوسم ثابت opening-drawer/opening-bank:
     - مفيش افتتاح مسجل والمبلغ > 0: حركة «رصيد افتتاحي» عبر addMove
       (صلاحية/فترة/حفظ معلن) بتاريخ البداية.
     - نفس المبلغ والحساب تاني: duplicate بلا حركة ثانية، وبيتفحص قبل
       الحراس زي addMove (إعادة تأكيد بعد قفل فترة ما تكسرش اللي اتسجل).
     - مبلغ مختلف (أو صفر فوق افتتاح قائم): رفض معلن والأصلية باقية —
       مفيش حذف/استبدال صامت؛ التصحيح قيد تسوية صريح أو مراجعة يدوية.
     - صفر ومفيش افتتاح: لا حركة (الصفر هو الحالة المسجلة بغيابها)، لكن
       بنفس حراس الصلاحية/الفترة — تأكيد أرصدة صفرية فعل مالي برضه.
     الفشل دايمًا { ok:false, msg عربي }، والنجاح { ok:true, drawer, bank }. */
  function setOpening(account, amount, isoDate, note) {
    var p0 = load();
    function bal(r) { var q = load(); r.drawer = drawer(q); r.bank = bank(q); return r; }
    if (account !== 'درج' && account !== 'بنك')
      return bal({ ok: false, msg: 'حساب الافتتاح لازم يكون «درج» أو «بنك» — ما اتسجلش حاجة' });
    var v = Number(amount);
    if (!isFinite(v) || v < 0)
      return bal({ ok: false, msg: 'الرصيد الافتتاحي لازم يكون مبلغ صالح صفر أو أكتر — ما اتسجلش حاجة' });
    if (isoDate && isNaN(Date.parse(isoDate)))
      return bal({ ok: false, msg: 'تاريخ بداية الدفاتر مش صالح — الرصيد الافتتاحي ما اتسجلش' });
    var tag = 'opening-' + (account === 'بنك' ? 'bank' : 'drawer');
    var prevs = p0.moves.filter(function (m) { return m.tag === tag; });
    if (prevs.length > 1)
      return bal({ ok: false, msg: 'فيه ' + prevs.length + ' حركات افتتاح مسجلة لحساب «' + account + '» بنفس الوسم — ما اتغيرش حاجة، راجع كشف الخزنة يدويًا' });
    if (prevs.length === 1) {
      var prev = prevs[0];
      if (prev.type === 'رصيد افتتاحي' && (prev.account || 'درج') === account &&
          Math.abs((Number(prev.amount) || 0) - v) <= 0.004)
        return bal({ ok: true, duplicate: true });
      return bal({ ok: false, msg: 'فيه رصيد افتتاحي مسجل لحساب «' + account + '» بمبلغ ' + money(prev.amount) +
        ' ومختلف عن المطلوب ' + money(v) + ' — ما اتغيرش ولا اتحذف، والتصحيح لازم يكون قيد تسوية صريح أو مراجعة يدوية مش استبدال صامت' });
    }
    if (v === 0) {
      var gz = guardCashbox('تسجيل الرصيد الافتتاحي');
      if (!gz.ok) return bal(gz);
      return bal({ ok: true, zero: true });
    }
    var r = addMove('رصيد افتتاحي', v, String(note || '').trim() || ('رصيد افتتاحي — ' + account),
      { tag: tag, account: account, ts: isoDate || new Date().toISOString() });
    if (!r.ok) return bal({ ok: false, msg: r.msg });
    return bal({ ok: true, duplicate: !!r.duplicate });
  }
  /* حدّ الوردية (موجة 3): الوردية الجديدة بتسجل لحظة فتحها معرّفات الحركات
     الموجودة أصلًا بتاريخ يوم الفتح أو أحدث (openedMoveIds)، ومتوقعها =
     كاش الفتح + حركات الدرج اللي مش في الحدّ ده بس — فوردية ثانية في نفس
     اليوم مفتوحة بكاش الدرج الحالي ما تضاعفش حركات الوردية الأولى.
     المعرّفات مش ts لوحده: حركة في نفس الميلي ثانية أو وصلت متأخرة من
     تبويب تاني بتتصنف بوجودها الفعلي وقت الفتح مش بساعة جهازها. الحركات
     قبل يوم الفتح بره النطاق بالتاريخ فمش محتاجة تتخزن معرّفاتها (الحدّ
     بحجم حركات اليوم مش تاريخ المحل كله)؛ وبالمقابل حركة محسوبة مؤرخة
     قبل يوم الفتح واتسجلت أثناء الوردية بره متوقعها — مفيش مستدعي حالي
     بيعمل كده لنوع محسوب (extra.ts للرصيد الافتتاحي بس، وهو مش محسوب
     في الوردية أصلًا). حركة بلا معرّف (بيانات قديمة/مستوردة) بتتصنف
     بـts: بعد لحظة الفتح وقبل/عند لحظة القفل.
     القفل بيسجل closedMoveIds بنفس الشكل فمتوقع الوردية المقفولة ما
     يكبرش بحركات الوردية اللي بعدها، وحركة أحدث اندمجت وقت القفل
     بتتضم للحدّ ويتعاد الحساب (حلقة closeShift).
     وردية قديمة محفوظة بلا openedMoveIds (أو بقيمة مش مصفوفة): مفيش حدّ
     مخترع ولا ختم بأثر رجعي — الحساب اليومي القديم حرفيًا كما كان
     (حركات يوم الفتح كله + كاش الفتح، وبنفس شذوذ الحساب القديم: مبيعات/
     تحصيل/مصروف/عكس تحصيل بأي حساب، والمرتجع/التعويض/عكس المصروف درج
     بس، واحتياطي طلبات اليوم لو مفيش حركة مبيعات)، وموسومة legacy في
     النتيجة والمعادلة عشان فرقها ما يتغيرش صامتًا. إعادة فتح وردية
     قديمة مفتوحة duplicate ما بتختمهاش بحدّ جديد لنفس السبب. */
  /* كل نوع مصنّف داخل/خارج بيحرّك الدرج ومتوقع الوردية المحدودة (سحب
     مالك/تحويل/إيداع أثناء الوردية زي المصروف والبيع بالظبط) */
  var SHIFT_TYPES = IN.concat(OUT);
  function shiftBounded(sh) { return !!sh && Array.isArray(sh.openedMoveIds); }
  function boundaryIds(p, fromDay) {
    return p.moves.filter(function (m) { return m && m.id && dayKey(m.ts) >= (fromDay || ''); })
      .map(function (m) { return String(m.id); });
  }
  function idSet(list) { var s = {}; (list || []).forEach(function (id) { if (id != null) s[String(id)] = 1; }); return s; }
  /* حارس occurrence بالطابع الكامل فوق حدّ المعرّفات (بلاغ 166): وردية
     bounded اتفتحت قبل تلميع اليوم المحلي كان حدّها بيتبنى بقصّ UTC، فمبيعات
     01:14 القاهرة (23:14 UTC امبارح) غابت من openedMoveIds، ولما اتقرت
     باليوم المحلي دخلت فوق كاش افتتاحي هو نفسه لقطة الدرج بعدها (83) فبقى
     المتوقع 166. القاعدة: المتوقع = كاش الفتح + داخل أثناء الوردية بس −
     خارج أثناءها؛ فحركة بطابع كامل قبل opened بره ولو غابت من الحدّ (أو
     حضرت في حدّ القفل)، وبعد closed بره، ومتأخرة الوصول (مزامنة/تبويب
     تاني) بطابع أثناء الوردية داخلة ولو غابت من حدّ القفل — تصنيفها
     بوقوعها مش بوصولها. حدّ الفتح لسه بيحكم اللي كان موجود فعلًا وقت
     الفتح (طابعه بعد الفتح شذوذ ساعة/مؤرخ لقدام وموجود: بره).
     تاريخ مجرد YYYY-MM-DD أو طابع غير مقروء: مفيش وقت وقوع، فالحدّ
     بيحكم كما كان (يوم قبل الفتح/بعد القفل بره، ونفس يوم الفتح بره
     الحدّ داخل — ما نقدرش نثبت إنه قبل لحظة الفتح). بلا معرّف وبلا طابع
     كامل مقروء: قاعدة ts النصية القديمة كما هي. الحارس للمحدودة بس؛
     legacy بلا حدّ ما بتمرش هنا أصلًا فحسابها وفرقها ثابتان. */
  function tsMs(v) {
    var t = String(v || '');
    if (!t || t.length === 10) return NaN;
    var ms = Date.parse(t);
    return isFinite(ms) ? ms : NaN;
  }
  function inShiftScope(m, sh, openIds, closeIds) {
    if (!m || dayKey(m.ts) < dayKey(sh.opened)) return false;
    if (m.id && openIds[String(m.id)]) return false;
    var mMs = tsMs(m.ts), openMs = tsMs(sh.opened), closeMs = tsMs(sh.closed);
    if (isFinite(mMs) && isFinite(openMs)) {
      if (mMs < openMs) return false;
      if (isFinite(closeMs) && mMs > closeMs) return false;
      /* تساوي لحظة القفل غامض (بيع بعد القفل بنفس الميلي ثانية): حدّ
         القفل بيحكم، فالمتأخرة الوصول لازم طابعها قبل القفل قطعًا. */
      if (isFinite(closeMs) && mMs === closeMs && m.id && closeIds &&
          !closeIds[String(m.id)]) return false;
      return true;
    }
    if (sh.closed && dayKey(m.ts) > dayKey(sh.closed)) return false;
    if (m.id) {
      if (closeIds && !closeIds[String(m.id)]) return false;
      return true;
    }
    if (!(m.ts > sh.opened)) return false;
    if (sh.closed && m.ts > sh.closed) return false;
    return true;
  }
  /* حركة درج محسوبة وصلت بعد ختم حدّ القفل (دمج وقت الحفظ) ومش في الحدّ:
     القفل لازم يعيد الختم والحساب بدل ما يستقر على متوقع ناقصها. */
  function shiftHasUnstamped(p, sh) {
    if (!shiftBounded(sh) || !Array.isArray(sh.closedMoveIds)) return false;
    var openIds = idSet(sh.openedMoveIds), closeIds = idSet(sh.closedMoveIds);
    return p.moves.some(function (m) {
      if (!m || !m.id || closeIds[String(m.id)]) return false;
      if ((m.account || 'درج') !== 'درج' || SHIFT_TYPES.indexOf(m.type) < 0) return false;
      if (inShiftScope(m, sh, openIds, null)) return true;
      /* حركة وصلت أثناء حفظ القفل بنفس مللي ثانية الختم: نطاق الوردية
         المقفولة بيستبعدها لأنها مش في حد القفل، لكنها وصلت قبل إعلان
         نجاح القفل فتستحق إعادة ختم وحساب بدل فرق وهمي. بعد الاستقرار
         الـsnapshot ثابت ولا يتأثر. */
      var mt = Date.parse(m.ts || m.at || ''), ot = Date.parse(sh.opened || ''), ct = Date.parse(sh.closed || '');
      return isFinite(mt) && isFinite(ot) && isFinite(ct) && mt >= ot && mt <= ct && !openIds[String(m.id)];
    });
  }

  /* فتح/قفل الوردية سجل حالة مش حركة مال: مفيش حركة خزنة بتتولد، لكن نفس
     الحراس (صلاحية/فترة) وفشل الحفظ معلن، والحفظ بيدمج الأحدث فما يمسحش
     حركات اتكتبت بعد تحميل النسخة. إعادة الفتح بنفس الكاش الافتتاحي
     duplicate لنفس الوردية، وبكاش مختلف تعارض معلن؛ وإعادة القفل بنفس
     المعدود والسبب في نفس اليوم duplicate، وبمعدود مختلف رفض معلن. */
  function openShift(opening) {
    var v = Number(opening == null || opening === '' ? 0 : opening);
    if (!isFinite(v) || v < 0) return { ok: false, msg: 'الكاش الافتتاحي للوردية لازم يكون مبلغ صالح صفر أو أكتر — الوردية ما اتفتحتش' };
    function existing(p) {
      var open = p.shifts.filter(function (x) { return !x.closed; });
      if (!open.length) return null;
      if (open.length > 1) return { ok: false, msg: 'فيه ' + open.length + ' ورديات مفتوحة أصلًا — ما اتفتحتش وردية جديدة، اقفل/راجع المفتوح الأول' };
      if (Math.abs((Number(open[0].openingCash) || 0) - v) <= 0.004) {
        var copy = {}; for (var k in open[0]) copy[k] = open[0][k];
        copy.ok = true; copy.duplicate = true; return copy;
      }
      return { ok: false, msg: 'فيه وردية مفتوحة أصلًا بكاش افتتاحي مختلف — ما اتفتحتش وردية ثانية، اقفل المفتوحة الأول' };
    }
    var ex = existing(load());
    if (ex) return ex;
    var g = guardCashbox('فتح وردية');
    if (!g.ok) return g;
    var p = load();
    ex = existing(p);
    if (ex) return ex;
    var openedAt = new Date().toISOString();
    var sh = { id: uid('SH'), opened: openedAt, closed: null, openingCash: v, counted: null, diff: null, reason: '',
      openedMoveIds: boundaryIds(p, dayKey(openedAt)) };
    p.shifts.unshift(sh);
    if (!saveMerged(p)) return { ok: false, msg: 'فتح الوردية ما اتحفظش على الجهاز — الوردية ما اتفتحتش، حاول تاني' };
    var q = load(), saved = q.shifts.filter(function (x) { return x.id === sh.id; })[0];
    if (!saved) return { ok: false, msg: 'فتح الوردية ما ثبتش في المخزن — راجع الورديات وحاول تاني' };
    var out = {}; for (var k2 in saved) out[k2] = saved[k2];
    out.ok = true;
    var stillOpen = q.shifts.filter(function (x) { return !x.closed; }).length;
    if (stillOpen > 1) out.warning = 'الوردية اتفتحت، بس فيه ' + stillOpen + ' ورديات مفتوحة دلوقتي (اتفتحت واحدة من مكان تاني) — راجعهم قبل التقفيل';
    return out;
  }
  function closeShift(counted, reason) {
    /* فارغ/مسافات بس مش صفر: Number(' ') كان صفرًا فيقفل بفرق -المتوقع
       (بلاغ -83). الصفر الصريح «0» مسموح، وأرقام عربية ٠-٩/۰-۹ والفاصلة
       العربية ٫ بتتطبع قبل التحويل. الرفض بيرجع field عشان الشاشة تركز. */
    var rawCount = counted == null ? '' : String(counted)
      .replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); })
      .replace(/[۰-۹]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); })
      .replace(/٫/g, '.').replace(/[٬,\s]/g, '');
    var cv = rawCount === '' ? NaN : Number(rawCount);
    var reasonV = String(reason || '').trim();
    function noOpen(p) {
      var last = p.shifts.filter(function (x) { return x.closed; })[0];
      if (last && isFinite(cv) && dayKey(last.closed) === today() &&
          Math.abs((Number(last.counted) || 0) - cv) <= 0.004 &&
          String(last.reason || '').trim() === reasonV) {
        var T = shiftMath(p, last);
        return { ok: true, duplicate: true, shift: last, expected: T.expected, diff: last.diff };
      }
      return { ok: false, msg: 'مفيش وردية مفتوحة' + (last ? ' — آخر وردية مقفولة أصلًا، والقفل ما اتكررش بمعدود مختلف' : '') };
    }
    var p = load();
    var sh = p.shifts.filter(function (x) { return !x.closed; })[0];
    if (!sh) return noOpen(p);
    if (rawCount === '') return { ok: false, field: 'cbCount',
      msg: 'اكتب الكاش الفعلي المعدود اللي عدّيته في الدرج قبل قفل الوردية — لو الدرج فاضي فعلًا اكتب 0، والفارغ مش صفر. الوردية لسه مفتوحة' };
    if (!isFinite(cv) || cv < 0) return { ok: false, field: 'cbCount', msg: 'الكاش المعدود لازم يكون مبلغ صالح صفر أو أكتر — الوردية لسه مفتوحة' };
    var g = guardCashbox('تقفيل وردية');
    if (!g.ok) return g;
    p = load();
    sh = p.shifts.filter(function (x) { return !x.closed; })[0];
    if (!sh) return noOpen(p);
    var openCount = p.shifts.filter(function (x) { return !x.closed; }).length;
    var savedOnce = false, settled = false, T = null;
    for (var attempt = 0; attempt < 3; attempt++) {
      T = shiftMath(p, sh, { live: true });
      /* ختم حدّ القفل للوردية المحدودة بس: القديمة بلا حدّ فتح ما تتختمش
         فتفضل بحسابها اليومي وفرقها كما كان. */
      if (shiftBounded(sh)) sh.closedMoveIds = boundaryIds(p, dayKey(sh.opened));
      sh.counted = cv;
      sh.diff = cv - T.expected;
      sh.reason = reasonV;
      if (!sh.closed) sh.closed = new Date().toISOString();
      /* Snapshot وقت الإقفال: صف الوردية المقفولة ما يتحسبش لحظيًا من
         درج النهارده. أي حركة لاحقة/متأخرة بعد الاستقرار ما تغيّرش
         المتوقع/الفرق التاريخيين؛ التسوية اللاحقة قيد موثق منفصل. */
      sh.snapshot = {
        opening: T.opening, cashIn: T.inTotal, cashOut: T.outTotal,
        salesCash: T.salesCash, credit: T.credit, expenses: T.exp,
        reversed: T.reversed, returns: T.returns,
        expected: T.expected, actual: cv, difference: sh.diff,
        openedAt: sh.opened, closedAt: sh.closed,
        timezone: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local'; } catch (e) { return 'local'; } })(),
        scope: T.scope
      };
      if (!saveMerged(p)) {
        return savedOnce
          ? { ok: true, shift: sh, expected: T.expected, diff: sh.diff,
              warning: 'الوردية اتقفلت واتحفظت، بس تحديث فرقها بعد حركة أحدث ما اتحفظش — راجع الفرق يدويًا' }
          : { ok: false, msg: 'تقفيل الوردية ما اتحفظش على الجهاز — الوردية لسه مفتوحة، حاول تاني' };
      }
      savedOnce = true;
      /* حركة أحدث وصلت للمخزن بعد حفظ القفل وقبل إعلان النجاح (تبويب
         تاني): إعادة قراءة وتبنّي النسخة الأحدث وإعادة الختم والحساب في
         المحاولة اللي بعدها، بدل فرق على نسخة ناقصها. للقديمة المقارنة
         بتغير المتوقع اليومي نفسه. */
      var fresh = load(), freshSh = fresh.shifts.filter(function (x) { return x.id === sh.id; })[0];
      if (freshSh && freshSh.closed &&
          (shiftHasUnstamped(fresh, sh) ||
           (!shiftBounded(sh) && shiftMath(fresh, sh, { live: true }).expected !== T.expected))) {
        p = fresh; sh = freshSh; continue;
      }
      /* لو حركة أحدث اندمجت وقت الحفظ، المتوقع والفرق يتعاد حسابهم ويتحفظوا
         عشان تقفيل الوردية يطابق الدرج بدل رقم على نسخة قديمة. */
      var T2 = shiftMath(p, sh, { live: true });
      if (T2.expected === T.expected && !shiftHasUnstamped(p, sh)) { T = T2; settled = true; break; }
      T = T2;
    }
    var q = load(), saved = q.shifts.filter(function (x) { return x.id === sh.id; })[0];
    if (!saved || !saved.closed || Math.abs((Number(saved.counted) || 0) - cv) > 0.004 ||
        String(saved.reason || '').trim() !== reasonV)
      return { ok: false, msg: 'الوردية اتقفلت من مكان تاني ببيانات مختلفة — قفلك ما اتسجلش فوقه، راجع الورديات يدويًا' };
    var res = { ok: true, shift: saved, expected: T.expected, diff: saved.diff };
    if (!settled) res.warning = 'الوردية اتقفلت، بس حركات أحدث فضلت توصل وقت التقفيل — راجع فرق الوردية مقابل الدرج يدويًا';
    if (openCount > 1) res.warning = (res.warning ? res.warning + ' · ' : '') + 'اتقفلت أحدث وردية مفتوحة، ولسه فيه ' + (openCount - 1) + ' وردية مفتوحة أقدم — راجعها';
    return res;
  }
  /* عقد shiftMath: التوقيع (p, sh) ثابت والمستدعون بره الملف (يومية
     payments-pro) بيقروا expected بس. الوردية المحدودة (openedMoveIds
     مصفوفة، ولو فاضية = اتفتحت قبل أي حركة): كاش الفتح + حركات الدرج
     بعد حدّ الفتح (وقبل/عند حدّ القفل لو اتختم) بنفس أنواع التصنيف
     الحالي، وكلها بحساب درج صراحة — بنكي/محفظة بره الدرج فبره المتوقع
     (مصروف/تحصيل/عكس تحصيل بنكي كان بيتحسب في اليومي القديم رغم إنه
     مش من الدرج؛ التصحيح للمحدودة بس). مفيش احتياطي طلبات اليوم
     للمحدودة: طلبات اليوم كله كانت هتضاعف مبيعات وردية سابقة، والبيع
     اللي ما اتسجلش حركة درج ما يدخلش متوقعها.
     الوردية القديمة بلا حدّ: الحساب اليومي القديم حرفيًا (انظر تعليق
     الحدّ فوق) ونتيجتها legacy:true/scope:'legacy-day'، والمحدودة
     bounded:true/scope:'after-open'. الحقول القديمة كلها باقية، وزاد
     inTotal/outTotal (داخل/خارج النطاق، والتعويض الصافي بإشارته في
     جهته) عشان معادلة الشاشة تعرض المكونات بصدق. */
  function shiftMath(p, sh, opts) {
    sh = sh || {};
    /* وردية مقفولة: snapshot الإقفال هو الحقيقة التاريخية. بلا snapshot
       لكن بعدّ وفرق مسجلين، المتوقع وقتها = المعدود − الفرق (اشتقاق من
       سجل القفل نفسه، مش من الدرج الحالي ولا اختلاق مكوّنات). opts.live
       لداخل closeShift بس أثناء الاستقرار قبل الحفظ النهائي. */
    if (sh.closed && !(opts && opts.live)) {
      var snap = sh.snapshot;
      if (snap && isFinite(Number(snap.expected))) {
        return { opening: Number(snap.opening) || 0, salesCash: Number(snap.salesCash) || 0,
          credit: Number(snap.credit) || 0, exp: Number(snap.expenses) || 0,
          reversed: Number(snap.reversed) || 0, returns: Number(snap.returns) || 0,
          comp: 0, expenseReversed: 0, otherIn: 0, otherOut: 0,
          inTotal: Number(snap.cashIn) || 0, outTotal: Number(snap.cashOut) || 0,
          bounded: shiftBounded(sh), legacy: !shiftBounded(sh), snapshot: true,
          scope: snap.scope || (shiftBounded(sh) ? 'after-open' : 'legacy-day'),
          expected: Math.round(Number(snap.expected)) };
      }
      if (sh.counted != null && sh.diff != null && isFinite(Number(sh.counted)) && isFinite(Number(sh.diff))) {
        return { opening: Number(sh.openingCash) || 0, salesCash: 0, credit: 0, exp: 0,
          reversed: 0, returns: 0, comp: 0, expenseReversed: 0, otherIn: 0, otherOut: 0,
          inTotal: null, outTotal: null, bounded: shiftBounded(sh), legacy: !shiftBounded(sh),
          snapshot: false, historicalDerived: true,
          scope: shiftBounded(sh) ? 'after-open' : 'legacy-day',
          expected: Math.round(Number(sh.counted) - Number(sh.diff)) };
      }
    }
    var bounded = shiftBounded(sh), d = dayKey(sh.opened), mv;
    if (bounded) {
      var openIds = idSet(sh.openedMoveIds);
      var closeIds = Array.isArray(sh.closedMoveIds) ? idSet(sh.closedMoveIds) : null;
      mv = p.moves.filter(function (m) { return inShiftScope(m, sh, openIds, closeIds); });
    } else mv = dayMoves(p, d);
    var salesCash = 0, credit = 0, exp = 0, rev = 0, ret = 0, comp = 0, revExp = 0;
    var otherIn = 0, otherOut = 0;
    mv.forEach(function (m) {
      var drawerAcct = (m.account || 'درج') === 'درج';
      /* محدودة بس: أي نوع درج مصنّف بره بنود التفصيل (سحب مالك، تحويل
         صادر/وارد، إيداع مالك، رصيد افتتاحي، مبيعات قديمة، محفظة درج)
         داخل/خارج بإشارته — سحب أثناء الوردية كان بينقّص الدرج ويسيب
         المتوقع فالفرق يبان نقص وهمي. legacy ما تتلمسش. */
      if (bounded && drawerAcct && SHIFT_TYPES.indexOf(m.type) > -1 &&
          ['مبيعات كاش', 'تحصيل آجل', 'مصروف', 'مصروف ثابت', 'عكس تحصيل',
           'مرتجع نقدي', 'تعويض فشل حفظ (وارد)', 'تعويض فشل حفظ (صادر)',
           'عكس مصروف'].indexOf(m.type) < 0) {
        var sg = signed(m);
        if (sg > 0) otherIn += sg; else otherOut += -sg;
      }
      /* المحدودة: درج بس لكل الأنواع. القديمة: الشذوذ التاريخي كما هو
         (الأربعة الأولى بأي حساب) حتى لا يتغير فرقها صامتًا. */
      var acctOk = bounded ? drawerAcct : true;
      if (acctOk && m.type === 'مبيعات كاش') salesCash += Number(m.amount) || 0;
      if (acctOk && m.type === 'تحصيل آجل') credit += Number(m.amount) || 0;
      if (acctOk && (m.type === 'مصروف' || m.type === 'مصروف ثابت')) exp += Number(m.amount) || 0;
      if (acctOk && m.type === 'عكس تحصيل') rev += Number(m.amount) || 0;
      /* مرتجع نقدي من الدرج بيخصم من المتوقع زي ما بيخصم من رصيد الدرج بالظبط؛
         مرتجع محفظة حسابه محفظة مش درج فما يدخلش تقفيل الوردية. */
      if (m.type === 'مرتجع نقدي' && drawerAcct) ret += Number(m.amount) || 0;
      if (drawerAcct && (m.type === 'تعويض فشل حفظ (وارد)' || m.type === 'تعويض فشل حفظ (صادر)')) comp += signed(m);
      /* عكس مصروف وارد للدرج زي ما بيتحسب في رصيد الدرج بالظبط: بيقابل
         خصم المصروف في exp فصافي الوردية يطابق الدرج (فك بنكي بره الوردية
         زي التعويض البنكي). التعويض القديم لفك دفع بيعدي في comp زي ما هو. */
      if (drawerAcct && m.type === 'عكس مصروف') revExp += Number(m.amount) || 0;
    });
    /* احتياطي طلبات اليوم للقديمة بس: لو مفيش حركة مبيعات مسجلة */
    if (!bounded && !salesCash) { var S = salesToday(); if (S.ok) salesCash = S.cash; }
    var inTotal = salesCash + credit + revExp + (comp > 0 ? comp : 0) + otherIn;
    var outTotal = exp + rev + ret + (comp < 0 ? -comp : 0) + otherOut;
    var expected = (Number(sh.openingCash) || 0) + inTotal - outTotal;
    return { opening: Number(sh.openingCash) || 0, salesCash: salesCash, credit: credit, exp: exp, reversed: rev, returns: ret, comp: comp, expenseReversed: revExp,
      otherIn: otherIn, otherOut: otherOut,
      inTotal: inTotal, outTotal: outTotal, bounded: bounded, legacy: !bounded,
      scope: bounded ? 'after-open' : 'legacy-day', expected: Math.round(expected) };
  }

  function fixedExpenses() {
    try { var D = window.QD.load(); return (D.expenses || []).map(function (x) { return { id: x.id || '', name: x.name, amount: Number(x.amount) || 0 }; }); } catch (e) { return []; }
  }
  function fixedText() {
    var F = fixedExpenses();
    if (!F.length) return 'مفيش مصاريف ثابتة مسجلة.';
    var tot = F.reduce(function (a, x) { return a + x.amount; }, 0);
    var done = load().moves.filter(function (m) { return m.type === 'مصروف ثابت' && dayKey(m.ts).slice(0, 7) === today().slice(0, 7); });
    return F.map(function (x) { return esc(x.name) + ' ' + money(x.amount); }).join(' · ') + ' — الإجمالي ' + money(tot) +
      (done.length ? ' · مسجّلة الشهر ده (' + fmt(done.length) + ' حركة)' : ' · لسه ما اتسجلتش الشهر ده');
  }
  /* تسجيل مصاريف الشهر الثابتة: كل بند حركة «مصروف ثابت» عبر addMove
     (صلاحية/فترة/حفظ معلن) بوسم حتمي fixed-<شهر>-<معرف أو اسم البند>
     [+ترتيب التكرار لنفس الاسم]، فإعادة التشغيل لنفس الفترة duplicate
     بلا خصم ثانٍ، وتغيير المبلغ بعد التسجيل تعارض وسم معلن مش خصم جديد.
     حركة قديمة بلا وسم لنفس البند والشهر (قبل الوسوم) بتتتبنى duplicate
     بنفس المبلغ، وبمبلغ مختلف تعارض معلن — في الحالتين مفيش خصم ثانٍ.
     النتيجة دايمًا { ok, posted, duplicates, failed:[{name,msg}], msg }:
     الفشل الجزئي معلن بعدد اللي اتسجل فعلًا، والبند الفاشل مش «مدفوع»
     وإعادة التشغيل بتكمله مرة واحدة. بنود صفر بتتخطى (قوالب فاضية). */
  function postFixed() {
    var F = fixedExpenses(), m0 = today().slice(0, 7);
    var res = { ok: true, posted: 0, duplicates: 0, failed: [], msg: '' };
    var legacy = load().moves.filter(function (m) {
      return m.type === 'مصروف ثابت' && !m.tag && dayKey(m.ts).slice(0, 7) === m0;
    });
    var seen = {};
    F.forEach(function (x) {
      var name = String(x.name || '').trim(), amount = Number(x.amount) || 0;
      if (!(amount > 0)) return;
      if (!name) { res.failed.push({ name: '(بند بلا اسم)', msg: 'بند ثابت بمبلغ ' + money(amount) + ' من غير اسم — ما اتسجلش، سمّيه الأول' }); return; }
      if (!isFinite(amount)) { res.failed.push({ name: name, msg: 'مبلغ البند الثابت «' + name + '» مش صالح — ما اتسجلش' }); return; }
      var key = x.id ? 'id:' + x.id : 'name:' + name;
      var occ = seen[key] || 0; seen[key] = occ + 1;
      var tag = 'fixed-' + m0 + '-' + (x.id ? 'id-' + encodeURIComponent(x.id)
        : encodeURIComponent(name) + (occ ? '-' + (occ + 1) : ''));
      var tagged = load().moves.some(function (m) { return m.tag === tag; });
      if (!tagged) {
        var li = -1;
        for (var i = 0; i < legacy.length; i++)
          if (String(legacy[i].reason || '').trim() === name) { li = i; break; }
        if (li > -1) {
          var old = legacy.splice(li, 1)[0];
          if (Math.abs((Number(old.amount) || 0) - amount) <= 0.004) { res.duplicates++; return; }
          res.failed.push({ name: name, msg: 'فيه حركة «مصروف ثابت» قديمة بلا وسم لبند «' + name + '» الشهر ده بمبلغ ' +
            money(old.amount) + ' مختلف عن الحالي ' + money(amount) + ' — ما اتخصمش تاني، راجع الخزنة يدويًا' });
          return;
        }
      }
      var r = addMove('مصروف ثابت', amount, name, { tag: tag, account: 'درج' });
      if (r.ok && r.duplicate) res.duplicates++;
      else if (r.ok) res.posted++;
      else res.failed.push({ name: name, msg: r.msg });
    });
    if (res.failed.length) {
      res.ok = false;
      res.msg = 'المصاريف الثابتة ما اتسجلتش كلها: اتسجل ' + res.posted + '، ومكرر أصلًا ' + res.duplicates +
        '، وفشل ' + res.failed.length + ' (' + res.failed.map(function (f) { return f.name; }).join('، ') + ') — ' +
        res.failed[0].msg + ' — البنود الفاشلة مش مدفوعة، وإعادة التسجيل بعد الإصلاح بتكملها مرة واحدة من غير تكرار اللي اتسجل.';
    }
    return res;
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
    var p = load(), bal = balance(p), bankBal = bank(p), T = byType(p), S = salesToday();
    /* دفعات اتحوّلت من البنك قبل ما يتسجل رصيده = رقم سالب مربك (من a38).
       بنقول للتاجر يعمل إيه بدل ما نعرض رقم مش حقيقي. */
    var bankWarn = bankBal < -0.004;
    var bankOpeningExists = p.moves.some(function (m) {
      return m.type === 'رصيد افتتاحي' && (m.account || 'درج') === 'بنك';
    });
    var open = p.shifts.filter(function (x) { return !x.closed; })[0];
    var mv = dayMoves(p).slice(0, 12);
    /* تحصيل آجل النهارده بمصدره وحسابه: كاش الدرج لوحده، والمحفظة/
       التحويل في حسابهم — رقم واحد مجمع كان بيخفي الفلوس راحت فين */
    var creditByAcct = { 'درج': 0, 'محفظة': 0, 'بنك': 0 };
    dayMoves(p).forEach(function (m) {
      if (m.type === 'تحصيل آجل' && creditByAcct[m.account || 'درج'] != null)
        creditByAcct[m.account || 'درج'] += Number(m.amount) || 0;
    });
    var rows = mv.map(function (m) {
      var inn = isIn(m), out = isOut(m);
      return '<tr><td>' + esc(m.type) + '</td><td class="num" style="color:' + (inn ? 'var(--success-text)' : (out ? 'var(--danger-text)' : 'var(--text-3)')) + '">' + (inn ? '+' : (out ? '−' : '؟')) + ' ' + money(m.amount) + '</td>' +
        '<td style="white-space:normal;color:var(--text-2);font-size:11.5px">' + esc(m.reason || '—') +
        ' · حساب ' + esc(m.account || 'درج') + (m.toBranch ? ' · إلى ' + esc(m.toBranch) : '') + '</td>' +
        '<td style="font-size:11px;color:var(--text-3)">' + esc(ar(m.ts)) + '</td></tr>';
    }).join('') || '<tr><td colspan="4" style="padding:16px;color:var(--muted)">مفيش حركات النهارده.</td></tr>';

    var shiftBox;
    if (!open) {
      shiftBox = '<div style="padding:14px;display:flex;gap:10px;align-items:end;flex-wrap:wrap">' +
        '<label><div class="fl">كاش افتتاحي في الدرج</div><input class="input" id="cbOpenCash" inputmode="decimal" value="' + fmt(bal > 0 ? bal : 0) + '" style="width:180px"></label>' +
        '<button class="btn primary" id="cbOpenShift">افتح وردية</button>' +
        '<div style="font-size:11.5px;color:var(--text-2)">مفيش وردية مفتوحة — الوردية بتبدأ بكاش الدرج الفعلي.</div>' +
        '<div id="cbShiftMsg" style="flex-basis:100%;font-size:11.5px;color:var(--danger-text)"></div></div>';
    } else {
      var M = shiftMath(p, open);
      shiftBox = '<div style="padding:14px">' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-bottom:12px">' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">كاش افتتاحي</span></div><div class="v num">' + money(M.opening) + '</div></div>' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">مبيعات كاش</span></div><div class="v num">' + money(M.salesCash) + '</div><div class="d">' + (M.bounded ? 'بعد فتح الوردية بس' : 'وردية قديمة — حركات اليوم كله') + '</div></div>' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">تحصيل آجل</span></div><div class="v num">' + money(M.credit) + '</div><div class="d">' + (M.bounded ? 'اللي دخل الدرج بعد الفتح بس — محفظة/بنك في حسابهم بره تقفيل الدرج' : 'وردية قديمة — حركات اليوم كله') + '</div></div>' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">مصروفات</span></div><div class="v num">' + money(M.exp) + '</div></div>' +
        '<div class="kpi" style="margin:0"><div class="k"><span class="mono">مرتجعات نقدية</span></div><div class="v num">' + money(M.returns) + '</div></div></div>' +
        '<div style="font-size:12.5px;color:var(--text-2);margin-bottom:10px">' +
        (M.bounded
          ? 'المتوقع في الدرج = كاش الفتح ' + money(M.opening) + ' + داخل بعد الفتح ' + money(M.inTotal) + ' (مبيعات كاش ' + money(M.salesCash) + ' + تحصيل آجل ' + money(M.credit) + (M.expenseReversed ? ' + عكس مصروف ' + money(M.expenseReversed) : '') + (M.comp > 0 ? ' + تعويض فشل حفظ وارد صافي ' + money(M.comp) : '') + (M.otherIn ? ' + داخل أخرى (إيداع/تحويل وارد) ' + money(M.otherIn) : '') + ') − خارج بعد الفتح ' + money(M.outTotal) + ' (مصروفات ' + money(M.exp) + ' + عكس تحصيل ' + money(M.reversed) + ' + مرتجعات نقدية ' + money(M.returns) + (M.comp < 0 ? ' + تعويض فشل حفظ صادر صافي ' + money(-M.comp) : '') + (M.otherOut ? ' + خارج أخرى (سحب/تحويل صادر) ' + money(M.otherOut) : '') + ') = <b style="color:var(--text)">' + money(M.expected) + '</b> — حركات قبل فتح الوردية مش داخلة في المتوقع.'
          : 'وردية قديمة بلا حدّ فتح — المتوقع بالحساب اليومي القديم (حركات يوم الفتح كله): كاش الفتح ' + money(M.opening) + ' + داخل اليوم ' + money(M.inTotal) + ' (مبيعات كاش ' + money(M.salesCash) + ' + تحصيل آجل ' + money(M.credit) + (M.expenseReversed ? ' + عكس مصروف ' + money(M.expenseReversed) : '') + (M.comp > 0 ? ' + تعويض فشل حفظ وارد صافي ' + money(M.comp) : '') + ') − خارج اليوم ' + money(M.outTotal) + ' (مصروفات ' + money(M.exp) + ' + عكس تحصيل ' + money(M.reversed) + ' + مرتجعات نقدية ' + money(M.returns) + (M.comp < 0 ? ' + تعويض فشل حفظ صادر صافي ' + money(-M.comp) : '') + ') = <b style="color:var(--text)">' + money(M.expected) + '</b>') +
        '</div>' +
        '<div style="display:flex;gap:10px;align-items:end;flex-wrap:wrap">' +
        '<label><div class="fl">الكاش الفعلي اللي عدّيته</div><input class="input" id="cbCount" inputmode="decimal" placeholder="اكتب المعدود — أو 0 لو الدرج فاضي" aria-label="الكاش الفعلي المعدود" style="width:220px"></label>' +
        '<label style="flex:1;min-width:180px"><div class="fl">سبب الفرق (لو فيه)</div><input class="input" id="cbDiffWhy" placeholder="مثال: فكة / خطأ تحصيل"></label>' +
        '<button class="btn primary" id="cbCloseShift">اقفل الوردية</button></div>' +
        '<div style="font-size:11.5px;color:var(--text-3);margin-top:8px">الوردية فتحت ' + esc(ar(open.opened)) + '</div>' +
        '<div id="cbShiftMsg" style="font-size:11.5px;color:var(--danger-text);margin-top:6px"></div></div>';
    }

    var shiftRows = p.shifts.slice(0, 6).map(function (sh) {
      var M2 = shiftMath(p, sh);
      var src = !sh.closed ? 'وردية مفتوحة — متوقع لحظي'
        : M2.snapshot ? 'متوقع وقت الإقفال (snapshot ثابت)'
        : M2.historicalDerived ? 'متوقع وقت الإقفال مشتق من المعدود والفرق المسجلين — بلا snapshot مكوّنات'
        : 'بلا snapshot ولا فرق مسجل — حساب تاريخي تقريبي يحتاج مراجعة';
      return '<tr><td>' + esc(ar(sh.opened)) + '</td><td class="num">' + money(M2.expected) + '</td>' +
        '<td class="num">' + (sh.counted == null ? '—' : money(sh.counted)) + '</td>' +
        '<td class="num" style="color:' + (sh.diff == null ? 'inherit' : (sh.diff === 0 ? 'var(--success-text)' : 'var(--danger-text)')) + '">' + (sh.diff == null ? '—' : money(sh.diff)) + '</td>' +
        '<td style="white-space:normal;font-size:11.5px;color:var(--text-2)">' + esc((sh.reason || '—') + ' · ' + src + (M2.legacy && sh.closed && !M2.snapshot ? ' · وردية قديمة بلا حد فتح' : '')) + '</td></tr>';
    }).join('') || '<tr><td colspan="5" style="padding:16px;color:var(--muted)">مفيش ورديات مقفولة.</td></tr>';

    return head('الخزنة', 'رصيد الخزنة من الحركات المسجلة، ومطابقة الدرج آخر الوردية.',
      '<button class="btn" data-go="money">الفلوس</button>', '<span class="chip">' + esc(today()) + '</span>') +
      '<div class="kpis top" style="grid-template-columns:repeat(auto-fit,minmax(176px,1fr))">' +
      kpi('رصيد الدرج', money(bal), 'من ' + fmt(p.moves.length) + ' حركة مسجلة', 'gold') +
      kpi('رصيد البنك', bankWarn ? 'مش متسجل' : money(bankBal),
        bankWarn ? 'البنك مش عليه رصيد — سجّل رصيد افتتاحي أو إيداع' : 'تحويل/كارت — حساب منفصل، مش في تقفيل الوردية',
        bankWarn ? 'orange' : 'blue') +
      kpi('رصيد المحفظة', money(wallet(p)), 'فودافون كاش/محفظة — منفصل عن الدرج', 'blue') +
      kpi('مبيعات كاش النهارده', money(T['مبيعات كاش'] || S.cash || 0), S.ok ? 'من طلبات اليوم' : '—', 'blue') +
      kpi('مصروفات النهارده', money((T['مصروف'] || 0) - (T['عكس مصروف'] || 0)),
        (T['عكس مصروف'] ? 'مصروف ' + money(T['مصروف'] || 0) + ' − عكس مصروف ' + money(T['عكس مصروف']) + ' = الصافي' : 'بسبب مكتوب'),
        (((T['مصروف'] || 0) - (T['عكس مصروف'] || 0)) > 0 ? 'orange' : 'green')) +
      kpi('مرتجعات النهارده', money((T['مرتجع نقدي'] || 0) + (T['مرتجع محفظة'] || 0) + (T['مرتجع بنكي'] || 0)), 'نقدي ' + money(T['مرتجع نقدي'] || 0) + ' · محفظة ' + money(T['مرتجع محفظة'] || 0) + ' · بنكي ' + money(T['مرتجع بنكي'] || 0) + ' — خارج', ((T['مرتجع نقدي'] || T['مرتجع محفظة'] || T['مرتجع بنكي']) ? 'orange' : 'green')) +
      kpi('تحصيل آجل النهارده', money(T['تحصيل آجل'] || 0),
        'درج ' + money(creditByAcct['درج']) + ' · محفظة ' + money(creditByAcct['محفظة']) +
        ' · بنك ' + money(creditByAcct['بنك']) + ' — من حركات الخزنة المسجلة النهارده', 'green') + '</div>' +
      (bankWarn ? '<div class="panel" style="margin-top:12px"><div style="padding:12px 14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">' +
        '<div style="flex:1;min-width:200px;font-size:13px;color:var(--text-2)"><b style="color:var(--text)">البنك مش عليه رصيد.</b> ' +
        'فيه دفعات اتحوّلت من البنك قبل ما تسجّل رصيده، فالرقم مش حقيقي. ' +
        (bankOpeningExists ? 'سجّل إيداع مالك على حساب البنك بالمبلغ اللي يغطي الفرق.' : 'سجّل رصيد افتتاحي أو إيداع مرة واحدة.') + '</div>' +
        '<button class="btn primary" id="cbBankFix" data-bank-opening="' + (bankOpeningExists ? '1' : '0') + '">سجّل رصيد البنك</button></div></div>' : '') +
      codPanel() +
      '<div style="display:grid;grid-template-columns:1fr 1.15fr;gap:14px;margin-top:16px;align-items:start">' +
      '<div class="panel"><div class="panel-head"><h2>مصاريف الشهر الثابتة</h2><div class="spacer"></div><span class="chip">من بيانات المحل</span></div>' +
      '<div style="padding:14px;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><div style="font-size:12.5px;color:var(--text-2);flex:1">' + fixedText() + '</div><button class="btn" id="cbFixed">سجّلها كحركة خزنة</button>' +
      '<div id="cbFixedMsg" style="flex-basis:100%;font-size:11.5px;color:var(--danger-text)"></div></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>حركة سريعة</h2><div class="spacer"></div><span class="chip">بتتسجل بالسبب</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
      '<label><div class="fl">نوع الحركة</div><select class="input" id="cbType">' + ['مصروف', 'سحب مالك', 'تحويل صادر', 'تحصيل آجل', 'مبيعات كاش', 'رصيد افتتاحي', 'إيداع مالك'].map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">المبلغ</div><input class="input" id="cbAmount" inputmode="decimal" placeholder="150"></label>' +
      '<label><div class="fl">الحساب اللي الفلوس دخلته/خرجت منه فعلًا</div><select class="input" id="cbAccount">' +
      ['درج', 'محفظة', 'بنك'].map(function (a) { return '<option>' + esc(a) + '</option>'; }).join('') + '</select></label>' +
      '<div style="font-size:11.5px;color:var(--text-2);align-self:end;padding-bottom:10px">المحفظة/البنك ما يدخلوش تقفيل درج الوردية.</div>' +
      '<label style="grid-column:1/3"><div class="fl">السبب / البيان</div><input class="input" id="cbReason" placeholder="مثال: فاتورة كهربا / سحب شخصي / تحصيل من (اسم العميل)"></label>' +
      '<div style="grid-column:1/3;font-size:11.5px;color:var(--text-2)">تحصيل آجل من عميل؟ سجّله من ملف العميل أو فاتورته — هناك المستحق بينقص والفلوس تدخل حساب وسيلتها مرة واحدة. الحركة اليدوية هنا لفلوس ما اتسجلتش في أي ملف، وببيان يوضح مصدرها، وإلا هتتعد مرتين.</div>' +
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
    function showAfter(id, msg) { var m = $(id); if (m && msg) m.textContent = msg; }
    var F = $('cbFixed');
    if (F) F.onclick = function () {
      var r = postFixed();
      if (!r.ok && !r.posted) { showAfter('cbFixedMsg', r.msg); return; }
      window.__qarar2.go('cashbox');
      if (!r.ok) showAfter('cbFixedMsg', r.msg);
    };
    var BF = $('cbBankFix');
    if (BF) BF.onclick = function () {
      var A2 = $('cbAccount'), T2 = $('cbType'), M2 = $('cbAmount');
      if (A2) A2.value = 'بنك';
      /* لو فيه رصيد افتتاحي بنكي أصلًا، الإيداع هو الطريق — الافتتاحي التاني بيترفض */
      if (T2) { T2.value = BF.getAttribute && BF.getAttribute('data-bank-opening') === '1' ? 'إيداع مالك' : 'رصيد افتتاحي'; if (T2.onchange) T2.onchange(); }
      if (M2) { M2.value = ''; M2.focus(); }
      var msg = $('cbMsg');
      if (msg) msg.textContent = 'اكتب رصيد البنك الحقيقي في «المبلغ» واضغط «سجّل الحركة».';
    };
    var A = $('cbAdd');
    if (A) A.onclick = function () {
      var isTransfer = ($('cbType').value === 'تحويل صادر');
      var r = addMove($('cbType').value, $('cbAmount').value, $('cbReason').value,
        { toBranch: isTransfer && $('cbTo') ? $('cbTo').value : '',
          account: ($('cbAccount') || {}).value || 'درج' });
      var m = $('cbMsg');
      if (!r.ok) { if (m) m.textContent = r.msg; return; }
      window.__qarar2.go('cashbox');
    };
    var O = $('cbOpenShift');
    if (O) O.onclick = function () {
      var r = openShift($('cbOpenCash').value);
      if (!r || r.ok === false) { showAfter('cbShiftMsg', (r && r.msg) || 'فتح الوردية فشل'); return; }
      window.__qarar2.go('cashbox');
      if (r.warning) showAfter('cbShiftMsg', r.warning);
    };
    var C = $('cbCloseShift');
    if (C) C.onclick = function () {
      var r = closeShift($('cbCount').value, $('cbDiffWhy').value);
      if (!r || !r.ok) {
        showAfter('cbShiftMsg', (r && r.msg) || 'تقفيل الوردية فشل');
        var fld = r && r.field ? $(r.field) : null;
        if (fld) { if (fld.setAttribute) fld.setAttribute('aria-invalid', 'true'); if (fld.focus) fld.focus(); if (fld.select) fld.select(); }
        return;
      }
      window.__qarar2.go('cashbox');
      if (r.warning) showAfter('cbShiftMsg', r.warning);
    };
  }

  window.QCashbox = { render: view, bind: bind, load: load, save: save, balance: balance, drawer: drawer, bank: bank, wallet: wallet, setOpening: setOpening, postFixed: postFixed, fixedExpenses: fixedExpenses, addMove: addMove, compensate: compensate, isIn: isIn, isOut: isOut, byType: byType, moveTypes: { in: IN.slice(), out: OUT.slice() }, openShift: openShift, closeShift: closeShift, shiftMath: shiftMath, salesToday: salesToday, dayMoves: dayMoves, dayKey: dayKey };
})();
