/* QARAR 2 — طبقة التنفيذ: المساعد الذكي يفهم أمر طبيعي، يعرض معاينة، ينفّذ بعد تأكيد، ويسجّل + يتراجع.
   كل حاجة محلية على الجهاز. مفيش تنفيذ من غير تأكيد المستخدم. */
(function () {
  var LK = 'acts.log';
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function norm(v) {
    return String(v || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).trim();
  }
  function digits(v) { return String(v == null ? '' : v).replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); }).replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); }); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(iso) : iso; } catch (e) { return iso; } }
  function todayISO(off) { var d = new Date(); d.setDate(d.getDate() + (off || 0)); try { return window.QDay.iso(d); } catch (e) { return d.toISOString().slice(0, 10); } }
  function load() { try { return window.QStore.kv(LK) || { items: [] }; } catch (e) { return { items: [] }; } }
  function save(d) { try { window.QStore.setKv(LK, d); } catch (e) {} return d; }
  function D() { try { return window.QD.load(); } catch (e) { return {}; } }
  function saveD(d) { try { window.QD.save(d); } catch (e) {} }

  /* ===== سجل النشاط ===== */
  function log(a) {
    var d = load();
    d.items.unshift({ id: 'ACT-' + Date.now().toString(36).toUpperCase(), at: new Date().toISOString(), type: a.type, text: a.text, undoable: !!a.undo, before: a.before || null });
    if (d.items.length > 200) d.items.length = 200;
    save(d);
  }
  function todayLog() { var t = new Date().toISOString().slice(0, 10); return load().items.filter(function (x) { return String(x.at).slice(0, 10) === t; }); }
  function logPanel() {
    var items = load().items.slice(0, 20);
    return '<div class="panel" style="padding:14px;margin-top:12px"><h3 style="margin:0 0 8px">سجل نشاط المساعد الذكي</h3>' +
      (items.length ? '<div style="font-size:12.5px;line-height:1.9">' + items.map(function (x) {
        return '<div>• ' + esc(x.text) + ' <span style="color:var(--dim);font-size:11px">(' + esc(arD(String(x.at).slice(0, 10))) + ')</span></div>';
      }).join('') + '</div>' : '<div style="color:var(--dim);font-size:12.5px">مفيش تغييرات لسه.</div>') + '</div>';
  }

  /* ===== مطابقة الأصناف بالاسم ===== */
  /* مطابقة ذكية: بتشيل «ال» التعريف وتقارن الكلمات، عشان «الأرز» يلاقي «أرز مصري ٥ كيلو» */
  function stripAl(w) { return w.replace(/^ال/, ''); }
  function words(v) { return norm(v).split(/\s+/).filter(function (w) { return w.length > 1; }).map(stripAl); }
  function findItems(q) {
    var d = D(), items = d.items || [];
    var n = norm(q), nq = stripAl(n);
    var exact = items.filter(function (i) { return norm(i.name) === n || stripAl(norm(i.name)) === nq; });
    if (exact.length) return exact;
    var qw = words(q);
    if (!qw.length) return [];
    var scored = items.map(function (i) {
      var iw = words(i.name), hits = 0;
      qw.forEach(function (w) { if (iw.indexOf(w) > -1) hits++; });
      return { i: i, score: hits / qw.length, hits: hits };
    }).filter(function (x) { return x.score === 1; })
      .sort(function (a, b) { return words(a.i.name).length - words(b.i.name).length; });
    if (scored.length) return scored.map(function (x) { return x.i; });
    var loose = items.filter(function (i) { return norm(i.name).indexOf(n) > -1 || norm(i.name).indexOf(nq) > -1; });
    return loose;
  }
  function findEmp(q) {
    var rs = (window.QTeam && window.QTeam.roster()) || [];
    var n = norm(q).toUpperCase();
    var byCode = rs.filter(function (r) { return r.code && norm(r.code).toUpperCase().indexOf(n) > -1; });
    if (byCode.length === 1) return byCode[0];
    var byName = rs.filter(function (r) { return norm(r.name).indexOf(norm(q)) > -1; });
    return byName.length === 1 ? byName[0] : (byName.length ? { amb: byName } : null);
  }
  function whenOf(s) {
    var t = norm(s);
    if (t.indexOf('بكره') > -1 || t.indexOf('بكرة') > -1 || t.indexOf('غدا') > -1) return todayISO(1);
    if (t.indexOf('بعد') > -1) { var m = t.match(/بعد\s*(\d+)\s*(يوم|ايام)/); if (m) return todayISO(Number(m[1])); }
    if (t.indexOf('الاسبوع الجاي') > -1) return todayISO(7);
    return todayISO(0);
  }

  /* ===== تحليل الأمر → معاينة ===== */
  function parse(text) {
    var t = norm(text), raw = digits(String(text || '').trim()).replace(/\u0640/g, '');
    if (!t) return null;

    /* عملت إيه النهاردة */
    if (/(عملت|عملتها)\s*(ايه|إيه)/.test(t) || t.indexOf('سجل النشاط') > -1 || t.indexOf('اخر تغييرات') > -1) {
      var lg = todayLog();
      return { kind: 'reply', text: lg.length ? '**اللي عملته النهاردة (' + fmt(lg.length) + ')**\n' + lg.map(function (x) { return '• ' + x.text; }).join('\n') : 'معملتش أي تغيير النهاردة.' };
    }

    /* تعديل سعر: غيّر سعر X لـ100 / خلي سعر X 100 / سعر X بـ100 */
    var mPrice = raw.match(/(?:غيّر|غير|خلي|خلى|عدّل|عدل|حدّث|حدث)?\s*سعر\s+(.+?)\s*(?:ل|الي|إلى|بـ|ب)?\s*(\d+(?:[.,]\d+)?)/);
    if (mPrice) {
      var q1 = mPrice[1].trim(), newP = num(mPrice[2]);
      var hits = findItems(q1);
      if (!hits.length) return { kind: 'reply', text: 'مفيش صنف اسمه «' + q1 + '» عندك. اكتب الاسم زي ما هو في المخزون.' };
      if (hits.length > 1) return { kind: 'ask', text: 'فيه أكتر من صنف بالاسم ده: ' + hits.slice(0, 5).map(function (h) { return h.name; }).join(' · ') + '. أنهي واحد؟' };
      var it = hits[0], oldP = num(it.price);
      return { kind: 'preview', text: 'هعدّل سعر «' + it.name + '» من ' + fmt(oldP) + ' ج لـ' + fmt(newP) + ' ج — أأكد؟',
        action: { type: 'price', label: 'تعديل سعر ' + it.name, before: { id: it.id, price: oldP },
          apply: function () { var d = D(); (d.items || []).forEach(function (x) { if (x.id === it.id) { x.price = newP; x.priceRetail = newP; } }); saveD(d);
            return 'سعر «' + it.name + '» بقى ' + fmt(newP) + ' ج (كان ' + fmt(oldP) + ' ج).'; },
          undo: function () { var d = D(); (d.items || []).forEach(function (x) { if (x.id === it.id) { x.price = oldP; x.priceRetail = oldP; } }); saveD(d); return 'رجّعت سعر «' + it.name + '» لـ' + fmt(oldP) + ' ج.'; } } };
    }

    /* إضافة صنف: ضيف صنف X بـ250 [تكلفة 200] */
    var mAdd = raw.match(/(?:ضيف|اضف|أضف|زود)\s*(?:صنف|منتج)?\s+(.+?)\s*(?:بـ|ب|بسعر)\s*(\d+(?:[.,]\d+)?)(?:\s*(?:تكلفة|جملة)\s*(\d+(?:[.,]\d+)?))?/);
    if (mAdd && /ضيف|اضف|أضف|زود/.test(t)) {
      var nm = mAdd[1].trim(), pr = num(mAdd[2]), co = num(mAdd[3]) || Math.round(pr * 0.8);
      if (nm.length < 2) return null;
      return { kind: 'preview', text: 'هضيف صنف «' + nm + '» بسعر ' + fmt(pr) + ' ج وتكلفة ' + fmt(co) + ' ج، مخزون 0 — أأكد؟',
        action: { type: 'item', label: 'إضافة صنف ' + nm, before: null,
          apply: function () {
            var d = D(); d.items = d.items || [];
            var id = 'IT-' + (9000 + d.items.length + 1);
            d.items.push({ id: id, name: nm, cat: 'أصنافك', cost: co, price: pr, stock: 0, daily: 0, days: 999, lead: 7, supplier: '', barcode: '', unit: 'قطعة', variant: '', priceRetail: pr, priceWholesale: Math.round(pr * 0.95), extra: {} });
            saveD(d); return 'اتضاف «' + nm + '» بسعر ' + fmt(pr) + ' ج.';
          },
          undo: function () { var d = D(); d.items = (d.items || []).filter(function (x) { return !(x.name === nm && num(x.price) === pr); }); saveD(d); return 'شلت «' + nm + '» من المخزون.'; } } };
    }

    /* مصروف: سجّل مصروف 250 مواصلات */
    var mExp = raw.match(/(?:سجل|سجّل|ضيف)\s*مصروف\s*(\d+(?:[.,]\d+)?)\s*(.+)?/);
    if (mExp) {
      var amt = num(mExp[1]), kind = (mExp[2] || 'مصروف').trim();
      return { kind: 'preview', text: 'هسجّل مصروف ' + fmt(amt) + ' ج — ' + kind + ' — أأكد؟',
        action: { type: 'expense', label: 'مصروف ' + fmt(amt) + ' ج', before: null,
          apply: function () {
            var d = D(); d.expenses = d.expenses || [];
            d.expenses.push({ id: 'EX-' + (500 + d.expenses.length + 1), type: kind, amount: amt, date: todayISO(0) });
            saveD(d); return 'اتسجل مصروف ' + fmt(amt) + ' ج (' + kind + ').';
          },
          undo: function () { var d = D(); var ix = -1; (d.expenses || []).forEach(function (x, i) { if (num(x.amount) === amt && x.date === todayISO(0) && ix < 0) ix = i; });
            if (ix > -1) d.expenses.splice(ix, 1); saveD(d); return 'شلت المصروف.'; } } };
    }

    /* مسح صنف */
    var mDel = raw.match(/(?:امسح|احذف|شيل)\s*(?:صنف)?\s+(.+)/);
    if (mDel && /امسح|احذف|شيل/.test(t)) {
      var q2 = mDel[1].trim(), hs = findItems(q2);
      if (!hs.length) return { kind: 'reply', text: 'مفيش صنف اسمه «' + q2 + '».' };
      if (hs.length > 1) return { kind: 'ask', text: 'أكتر من صنف بالاسم ده: ' + hs.slice(0, 5).map(function (h) { return h.name; }).join(' · ') + '. أنهي واحد أمسحه؟' };
      var it2 = hs[0];
      return { kind: 'preview', text: 'همسح «' + it2.name + '» من المخزون نهائي — أأكد؟',
        action: { type: 'del', label: 'مسح ' + it2.name, before: it2,
          apply: function () { var d = D(); d.items = (d.items || []).filter(function (x) { return x.id !== it2.id; }); saveD(d); return 'اتمسح «' + it2.name + '».'; },
          undo: function () { var d = D(); d.items = d.items || []; d.items.push(it2); saveD(d); return 'رجّعت «' + it2.name + '».'; } } };
    }

    /* تاسك: عيّن تاسك لمحمود بكرة / عين مهمة EMP-01 بكرة جرد */
    var mTask = raw.match(/(?:عيّن|عين|كلف|اعمل)\s*(?:تاسك|مهمه|مهمة)?\s*(?:ل|لـ)?\s*(.+?)\s*(بكره|بكرة|النهارده|النهاردة|الاسبوع الجاي|بعد\s*\d+\s*يوم)?\s*(?:[:：-]\s*)?(.+)?$/);
    if (mTask && /(تاسك|مهمه|مهمة)/.test(t)) {
      var who = (mTask[1] || '').trim();
      var e = findEmp(who);
      if (e && e.amb) return { kind: 'ask', text: 'فيه أكتر من موظف بالاسم ده: ' + e.amb.map(function (x) { return x.code + ' ' + x.name; }).join(' · ') + '. اكتب الكود.' };
      if (!e) return { kind: 'reply', text: 'مفيش موظف بالاسم أو الكود «' + who + '». اكتب الكود (زي EMP-01) أو الاسم بالظبط.' };
      var title = (mTask[3] || 'مهمة من المساعد الذكي').trim();
      var due = whenOf(mTask[2] || '');
      return { kind: 'preview', text: 'هعيّن مهمة لـ' + e.code + ' ' + e.name + ': «' + title + '» مستحقة ' + arD(due) + ' — أأكد؟',
        action: { type: 'task', label: 'مهمة لـ' + e.code, before: null,
          apply: function () { var r = window.QTeam ? window.QTeam.add({ title: title, code: e.code, due: due, prio: 'عادي' }) : { ok: false, msg: 'الفريق مش محمّل' };
            return r.ok ? 'اتعيّنت المهمة لـ' + e.code + ' ' + e.name + '.' : r.msg; },
          undo: function () { var d = window.QTeam ? window.QTeam.list('الكل') : []; var t = d.filter(function (x) { return x.title === title && x.code === e.code; })[0];
            if (t) window.QTeam.remove(t.id); return 'شلت المهمة.'; } } };
    }

    /* إضافة موظف: ضيف موظف اسمه X [بمرتب 4500] */
    var mEmp = raw.match(/(?:ضيف|اضف|أضف)\s*موظف\s*(?:اسمه|باسم)?\s*(.+?)(?:\s*(?:بمرتب|مرتب|براتب)\s*(\d+(?:[.,]\d+)?))?$/);
    if (mEmp && /موظف/.test(t)) {
      var en = (mEmp[1] || '').trim(), sal = num(mEmp[2]);
      if (en.length < 2) return null;
      return { kind: 'preview', text: 'هضيف موظف «' + en + '»' + (sal ? ' بمرتب ' + fmt(sal) + ' ج' : '') + ' — أأكد؟',
        action: { type: 'emp', label: 'موظف ' + en, before: null,
          apply: function () { var r = window.QOps ? window.QOps.addEmployee({ name: en, salary: sal }) : { ok: false };
            return r.ok ? 'اتضاف ' + en + ' للفريق.' : 'مقدرتش أضيف الموظف.'; },
          undo: function () { try { var rs = window.QOps.employees(''); var t = rs.filter(function (x) { return x.name === en; })[0]; if (t) window.QOps.setActive ? null : null; } catch (e) {} return 'الموظف اتضاف — امسحه من شاشة الموظفين لو مش عايزه.'; } } };
    }

    return null;
  }

  /* ===== التنفيذ ===== */
  var pending = null, acctGen = 0;
  /* تبديل الحساب: الأمر المستني تأكيد وتراجع آخر عملية — وهم إغلاقات على
     كيانات الحساب اللي فات — بيتصفّروا فورًا، فلا execute ولا undoLast
     بعد التبديل يلمسوا حساب B. صفر كتابة في مخزن الحساب الجديد هنا. */
  try {
    window.addEventListener('qarar:account', function () {
      acctGen++;
      pending = null;
      window.__lastUndo = null;
    });
  } catch (e) {}
  /* المعاينة بتتختم بجيل الحساب اللي اتعملت تحته: لو حد احتفظ بمعاينة A
     وحطها pending بعد التبديل، التنفيذ بيترفض بدل ما يشتغل على B. */
  function parseStamped(text) {
    var r = parse(text);
    if (r && r.action) r.action.__acctGen = acctGen;
    return r;
  }
  function execute() {
    if (!pending) return 'مفيش أمر مستني تأكيد.';
    var a = pending.action; pending = null;
    if (a.__acctGen != null && a.__acctGen !== acctGen) {
      return 'اتبدل الحساب — الأمر اللي كان مستني تأكيد بتاع الحساب اللي فات واتلغى، متنفذش.';
    }
    var res = a.apply();
    log({ type: a.type, text: a.label + ' — ' + res, undo: a.undo ? { id: a.label } : null, before: a.before });
    var d = load(); if (d.items[0]) { d.items[0].undoFn = null; }
    /* التراجع نفسه محروس بالجيل: حتى لو مرجع __lastUndo اتحفظ قبل التبديل
       واتنادى بعده، مش هيشتغل على حساب تاني. */
    var gen = acctGen, undoFn = a.undo || null;
    window.__lastUndo = undoFn ? function () {
      if (gen !== acctGen) return 'اتبدل الحساب — التراجع ده بتاع الحساب اللي فات واتلغى.';
      return undoFn();
    } : null;
    return res;
  }
  function cancel() { pending = null; return 'تمام، مش هعمل حاجة.'; }
  function setPending(a) { pending = a; }
  function hasPending() { return !!pending; }
  function undoLast() {
    if (!window.__lastUndo) return 'مفيش حاجة أرجّعها.';
    var f = window.__lastUndo; window.__lastUndo = null; return f();
  }

  window.QActs = { parse: parseStamped, setPending: setPending, hasPending: hasPending, execute: execute, cancel: cancel,
    undoLast: undoLast, log: log, todayLog: todayLog, logPanel: logPanel };
})();
