/* QARAR 2 — خانة الأوامر: خانة واحدة. لو الكلام أمر → تنفّذه، لو كلمة/اسم → تبحث.
   قايمة نوايا محددة + مرادفات مصرية. اللي مش مفهوم بتسأل عنه. الخطير بيأكد. وكل أمر ليه تراجع 10 ثواني وسجل. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function norm(t) {
    return String(t || '')
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 1776); })
      .replace(/[إأآا]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/[ًٌٍَُِّْـ]/g, '')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function has(t, words) { return words.some(function (w) { return t.indexOf(w) > -1; }); }

  /* ---------- السجل ---------- */
  function log() { try { return window.QStore.kv('cmdlog') || []; } catch (e) { return []; } }
  function pushLog(rec) {
    var L = log();
    L.unshift(Object.assign({ ts: new Date().toISOString().slice(0, 16).replace('T', ' ') }, rec));
    try { window.QStore.setKv('cmdlog', L.slice(0, 200)); } catch (e) {}
  }

  /* ---------- التراجع ---------- */
  var undoSlot = null, undoTimer = null, acctGen = 0;
  /* تعرف صوتي بنفس جيل الحساب بتاع التراجع + رقم محاولة لكل بدء: نتيجة
     بدأت تحت حساب أو اتلغت يدويًا أو اتستبدلت ببدء جديد ما تكتبش أمر ولا
     تنفذ ولا تعرض رسالة تحت الحساب الجديد، والتبديل بيوقف الميكروفون
     الشغال فورًا حتى لو الواجهة مش معروضة. الإبطال قبل abort/stop عشان
     أي onerror/onend متزامن من الإيقاف نفسه يبقى قديم وصامت. */
  var micAttempt = 0, micRec = null, micBtn = null;
  function stopMic() {
    micAttempt++; /* إبطال أي نتيجة/خطأ/نهاية لسه معلّقة من المحاولة دي */
    var r = micRec; micRec = null;
    if (micBtn) { try { micBtn.style.color = ''; } catch (e) {} }
    if (r) { try { if (r.abort) r.abort(); else if (r.stop) r.stop(); } catch (e2) {} }
  }
  /* تبديل الحساب: لقطة المستند الكاملة بتاعة الحساب اللي فات تتمسح فورًا —
     تراجعها بعد التبديل كان هيكتب مستند A فوق حساب B. والمؤقّت بيتلغي عشان
     ما يعرضش عنوان عملية A على سطح B، وخانة النتيجة بتتفضى من أي أثر لـ A.
     صفر كتابة في مخزن الحساب الجديد هنا. */
  try {
    window.addEventListener('qarar:account', function () {
      acctGen++;
      stopMic(); /* ميكروفون حساب A ما يكملش استماع تحت B، ونتيجته المتأخرة صامتة */
      undoSlot = null;
      clearTimeout(undoTimer); undoTimer = null;
      var host = $('cmdOut'); if (host) host.innerHTML = '';
    });
  } catch (e) {}
  function snapshot() { try { return JSON.parse(JSON.stringify(window.QOps.load())); } catch (e) { return null; } }
  function offerUndo(prev, label) {
    clearTimeout(undoTimer);
    var gen = acctGen;
    undoSlot = { prev: prev, label: label, gen: gen };
    renderToast(label, true);
    undoTimer = setTimeout(function () {
      if (gen !== acctGen) return; /* اتبدل الحساب: لا عرض ولا لمس لحالة B */
      undoSlot = null; renderToast(label, false);
    }, 10000);
  }
  function doUndo() {
    if (!undoSlot) return false;
    if (undoSlot.gen !== acctGen) { undoSlot = null; clearTimeout(undoTimer); undoTimer = null; return false; }
    var s = undoSlot;
    clearTimeout(undoTimer);
    undoSlot = null;
    try { window.QOps.save(s.prev); } catch (e) {}
    pushLog({ text: 'تراجع', intent: 'undo', result: 'رجّعت الحالة اللي قبل: ' + s.label });
    renderToast('تراجعت عن: ' + s.label, false);
    repaint();
    return true;
  }

  /* ---------- رسالة النتيجة ---------- */
  function renderToast(msg, withUndo) {
    var host = $('cmdOut');
    if (!host) return;
    host.innerHTML = '<div class="cmd-toast"><span>' + esc(msg) + '</span>' +
      (withUndo && undoSlot ? '<button class="btn sm" id="cmdUndo">تراجع (10 ثواني)</button>' : '') + '</div>';
    var u = $('cmdUndo');
    if (u) u.onclick = function () { doUndo(); };
    if (!withUndo) setTimeout(function () { if (host) host.innerHTML = ''; }, 4000);
  }

  /* ---------- تأكيد الخطير ---------- */
  function confirmBox(question, onYes) {
    var host = $('cmdOut');
    if (!host) return;
    var gen = acctGen; /* التأكيد إغلاق على كيان الحساب الحالي: بعد التبديل «أكد» ما تنفذش على B */
    host.innerHTML = '<div class="cmd-toast danger"><span>' + esc(question) + '</span>' +
      '<button class="btn sm primary" id="cmdYes">أكد</button><button class="btn sm" id="cmdNo">إلغاء</button></div>';
    $('cmdYes').onclick = function () { host.innerHTML = ''; if (gen === acctGen) onYes(); };
    $('cmdNo').onclick = function () { host.innerHTML = ''; };
  }

  /* ---------- استخراج القيم ---------- */
  function cleanName(x) {
    return String(x || '').replace(/^ال/, '').replace(/\s+(راتبه|براتب|بمرتب|مرتبه|موبايله|تليفونه)$/, '').trim();
  }
  function after(t, keys) {
    for (var i = 0; i < keys.length; i++) {
      var k = t.indexOf(keys[i]);
      if (k > -1) {
        var rest = t.slice(k + keys[i].length).replace(/^[ :\-]+/, '').split(/ (?:راتبه|براتب|بمرتب|موبايله|تليفونه|دوره|وظيفته|قيمته|ميعاده) /)[0];
        if (rest) return cleanName(rest);
      }
    }
    return '';
  }
  function numberAfter(t, keys) {
    for (var i = 0; i < keys.length; i++) {
      var k = t.indexOf(keys[i]);
      if (k > -1) {
        var m = t.slice(k + keys[i].length).match(/(\d+(?:\.\d+)?)/);
        if (m) return Number(m[1]);
      }
    }
    var any = t.match(/(\d{3,})/);
    return any ? Number(any[1]) : 0;
  }
  function findEmp(name) {
    if (!name) return null;
    var o = window.QOps.load();
    var n = norm(name);
    var exact = o.employees.filter(function (e) { return norm(e.name) === n; })[0];
    if (exact) return exact;
    return o.employees.filter(function (e) { return norm(e.name).indexOf(n) > -1 || n.indexOf(norm(e.name).split(' ')[0]) > -1; })[0] || null;
  }
  function findCustomer(name) {
    if (!name) return null;
    var o = window.QOps.load(), n = norm(name);
    return o.customers.filter(function (c) { return norm(c.name).indexOf(n) > -1; })[0] || null;
  }

  /* ---------- فهم الأمر ---------- */
  var ROUTES = {
    'موظفين': ['موظفين', 'الموظفين', 'فريق', 'الفريق', 'team'],
    'customers': ['عملاء', 'العملاء', 'زبائن', 'crm'],
    'work': ['شغلي', 'الشغل', 'مهام', 'المهام', 'تاسكات'],
    'orders': ['طلبات', 'الطلبات', 'اوردرات'],
    'stock': ['مخزون', 'المخزون', 'بضاعه', 'الاصناف'],
    'money': ['فلوس', 'الفلوس', 'خزنه', 'كاش'],
    'clinic': ['عياده', 'العياده', 'الطابور'],
    'analytics': ['تحليلات', 'التحليلات', 'تقارير', 'التقارير'],
    'settings': ['اعدادات', 'الاعدادات', 'ضبط'],
    'hub': ['الرئيسيه', 'نظره عامه', 'الداشبورد']
  };

  function parse(raw) {
    var t = norm(raw);
    if (!t) return { intent: 'none' };

    if (has(t, ['تراجع', 'ارجع عن', 'الغاء الاخير', 'undo'])) return { intent: 'undo' };

    var isAdd = has(t, ['ضيف', 'اضف', 'وظف', 'عين', 'سجل']);
    var isStop = has(t, ['وقف', 'شيل', 'اطرد', 'اوقف']);
    var isStart = has(t, ['رجع', 'فعل', 'شغل تاني']);

    if (isAdd && has(t, ['مهمه', 'شغل', 'تاسك'])) {
      var title0 = after(t, ['مهمه', 'شغل', 'تاسك']) || '';
      return { intent: 'add_work', title: title0, due: (t.match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || '' };
    }
    if (isAdd && has(t, ['موظف', 'عامل', 'بائع', 'كاشير', 'مخزن', 'محاسب'])) {
      var name = after(t, ['اسمه', 'للموظف', 'موظف', 'عامل', 'بائع', 'كاشير', 'مخزن', 'محاسب']);
      var role = ['كاشير', 'بائع', 'مخزن', 'محاسب', 'توصيل', 'مدير'].filter(function (r) { return t.indexOf(r) > -1; })[0] || 'بائع';
      return { intent: 'add_emp', name: name, role: role, salary: numberAfter(t, ['راتبه', 'براتب', 'بمرتب', 'مرتبه', 'راتب']), commissionPct: numberAfter(t, ['عموله', 'نسبه']) };
    }
    if (isStop && has(t, ['موظف', 'بائع', 'كاشير', 'مخزن', 'محاسب', 'هدي', 'محمد', 'كريم', 'عامل'])) {
      var nm1 = after(t, ['موظف', 'بائع', 'كاشير', 'مخزن', 'محاسب', 'العامل']);
      return { intent: 'stop_emp', name: nm1 || t.replace(/^(وقف|شيل|اطرد|اوقف)\s*/, '') };
    }
    if (isStart && has(t, ['موظف', 'بائع', 'كاشير', 'مخزن', 'محاسب', 'عامل'])) {
      return { intent: 'start_emp', name: after(t, ['موظف', 'بائع', 'كاشير', 'مخزن', 'محاسب', 'العامل']) };
    }
    if (isAdd && has(t, ['عميل', 'زبون'])) {
      return { intent: 'add_cust', name: after(t, ['اسمه', 'للعميل', 'عميل', 'زبون']), phone: '' };
    }
    if (has(t, ['وزع'])) return { intent: 'assign' };

    if (has(t, ['كام', 'اد ايه', 'ايه', 'قولي', 'احسب']) || has(t, ['مستحقات', 'مبيعات', 'شغل مفتوح'])) {
      if (has(t, ['مستحق', 'رواتب', 'مرتبات'])) return { intent: 'report_dues' };
      if (has(t, ['موظفين', 'فريق'])) return { intent: 'report_team' };
      if (has(t, ['مبيعات', 'ايراد', 'كسبت'])) return { intent: 'report_sales' };
      if (has(t, ['شغل', 'مهام'])) return { intent: 'report_work' };
    }
    if (has(t, ['افتح', 'روح', 'وديني', 'خدني', 'show', 'اذهب'])) {
      var keys = Object.keys(ROUTES);
      for (var i = 0; i < keys.length; i++) {
        if (has(t, ROUTES[keys[i]])) return { intent: 'open', route: keys[i] };
      }
      return { intent: 'open_unknown' };
    }
    /* فيه فعل أمر لكن مش عارف على إيه → يسأل، مش يبحث */
    if (has(t, ['ضيف', 'شيل', 'وقف', 'غير', 'ابعت', 'خصم', 'اطلب', 'احذف', 'عدل'])) return { intent: 'unsure', text: raw };
    return { intent: 'none' };
  }

  /* ---------- تنفيذ ---------- */
  function repaint() { if (window.__qarar2 && window.__opsRoute) window.__qarar2.go(window.__opsRoute); }

  function run(cmd) {
    var raw = cmd, p = parse(cmd);
    var outHost = $('cmdOut');
    if (outHost) outHost.innerHTML = '';
    var o = window.QOps.load();

    if (p.intent === 'undo') {
      if (!doUndo()) renderToast('مفيش حاجة أقدر أتراجع عنها دلوقتي.');
      return true;
    }
    if (p.intent === 'none') return false;

    if (p.intent === 'add_emp') {
      if (!p.name) { ask('اسم الموظف إيه؟ اكتب: ضيف موظف محمد راتبه 6000'); return true; }
      var prev = snapshot();
      var e = window.QOps.addEmp(o, { name: p.name, role: p.role, salary: p.salary, commissionPct: p.commissionPct });
      window.QOps.save(o);
      pushLog({ text: raw, intent: p.intent, result: 'ضفت موظف ' + e.name });
      offerUndo(prev, 'ضيف موظف ' + e.name);
      renderToast('تمام، ضفت ' + e.name + ' (' + e.role + ')' + (p.salary ? ' براتب ' + money(p.salary) : ''));
      repaint();
      return true;
    }
    if (p.intent === 'add_cust') {
      if (!p.name) { ask('اسم العميل إيه؟ اكتب: ضيف عميل أحمد'); return true; }
      var prev2 = snapshot();
      var c = window.QOps.addCustomer(o, { name: p.name });
      window.QOps.save(o);
      pushLog({ text: raw, intent: p.intent, result: 'ضفت عميل ' + c.name });
      offerUndo(prev2, 'ضيف عميل ' + c.name);
      renderToast('تمام، ضفت العميل ' + c.name);
      repaint();
      return true;
    }
    if (p.intent === 'add_work') {
      if (!p.title) { ask('المهمة إيه؟ اكتب: ضيف مهمة جرد الرف'); return true; }
      var prev3 = snapshot();
      var w = window.QOps.addWork(o, { title: p.title, due: p.due || undefined });
      if (!w.empId) window.QOps.autoAssign(o);
      window.QOps.save(o);
      pushLog({ text: raw, intent: p.intent, result: 'ضفت مهمة ' + w.title });
      offerUndo(prev3, 'ضيف مهمة ' + w.title);
      renderToast('تمام، ضفت «' + w.title + '»' + (w.empId ? ' ووزّعتها على ' + (o.employees.filter(function (x) { return x.id === w.empId; })[0] || {}).name : ''));
      repaint();
      return true;
    }
    if (p.intent === 'stop_emp' || p.intent === 'start_emp') {
      var emp = findEmp(p.name);
      if (!emp) { ask('مفيش موظف بالاسم ده. الموظفين: ' + o.employees.map(function (x) { return x.name; }).join(' · ')); return true; }
      var stopping = p.intent === 'stop_emp';
      confirmBox((stopping ? 'أوقف ' : 'أرجّع ') + emp.name + '؟ ' + (stopping ? 'شغله المفتوح هيتفك والتوزيع هيعيده على غيره.' : ''), function () {
        var o2 = window.QOps.load(), prev4 = snapshot();
        window.QOps.setEmpStatus(o2, emp.id, stopping ? 'موقوف' : 'شغال');
        window.QOps.save(o2);
        pushLog({ text: raw, intent: p.intent, result: (stopping ? 'وقفت ' : 'رجّعت ') + emp.name });
        offerUndo(prev4, (stopping ? 'وقف ' : 'رجوع ') + emp.name);
        renderToast('تمام، ' + (stopping ? 'وقفت ' : 'رجّعت ') + emp.name);
        repaint();
      });
      return true;
    }
    if (p.intent === 'assign') {
      var prev5 = snapshot();
      var n = window.QOps.autoAssign(o);
      window.QOps.save(o);
      pushLog({ text: raw, intent: p.intent, result: 'وزعت ' + n + ' شغل' });
      if (n) { offerUndo(prev5, 'توزيع ' + n + ' شغل'); renderToast('تمام، وزّعت ' + n + ' شغل على الأقل شغل.'); }
      else renderToast('مفيش شغل مستني توزيع.');
      repaint();
      return true;
    }
    if (p.intent === 'report_team') {
      var S = window.QOps.stats();
      renderToast('عندك ' + fmt(S.employees) + ' موظف، ' + fmt(S.active) + ' شغال دلوقتي، و' + fmt(S.unassigned) + ' شغل مش متوزّع.');
      pushLog({ text: raw, intent: p.intent, result: 'تقرير فريق' });
      return true;
    }
    if (p.intent === 'report_work') {
      var S2 = window.QOps.stats();
      renderToast('شغل مفتوح ' + fmt(S2.open) + '، متأخر ' + fmt(S2.late) + '، ومش متوزّع ' + fmt(S2.unassigned) + '.');
      pushLog({ text: raw, intent: p.intent, result: 'تقرير شغل' });
      return true;
    }
    if (p.intent === 'report_dues') {
      var S3 = window.QOps.stats();
      renderToast('مستحقات الموظفين الشهر ده ' + money(S3.dues) + ' (راتب + عمولة − سلف).');
      pushLog({ text: raw, intent: p.intent, result: 'تقرير مستحقات' });
      return true;
    }
    if (p.intent === 'report_sales') {
      var D = window.QD.load(), M = window.QD.metrics(D);
      renderToast('مبيعات الشهر ' + money(M.revenue) + ' على ' + fmt(M.ordersMonth) + ' طلب، ومستحق على العملاء ' + money(M.receivables) + '.');
      pushLog({ text: raw, intent: p.intent, result: 'تقرير مبيعات' });
      return true;
    }
    if (p.intent === 'open') {
      window.__qarar2.go(p.route);
      renderToast('تمام، فتحت ' + (p.route === 'employees' ? 'الموظفين' : p.route === 'customers' ? 'العملاء' : p.route === 'work' ? 'شغلي' : p.route));
      pushLog({ text: raw, intent: p.intent, result: 'فتحت ' + p.route });
      return true;
    }
    if (p.intent === 'unsure') { ask('فهمت إنك عايز تعمل حاجة، بس مش واضح إيه. جرّب: ضيف موظف [اسم] · ضيف عميل [اسم] · ضيف مهمة [وصف] · وقّف [اسم] · وزّع الشغل.'); return true; }
    if (p.intent === 'open_unknown') { ask('أفتح أنهي شاشة؟ الموظفين · العملاء · شغلي · الطلبات · المخزون · الفلوس · التقارير'); return true; }
    return false;
  }

  function ask(q) {
    var host = $('cmdOut');
    if (!host) return;
    host.innerHTML = '<div class="cmd-toast ask"><span>' + esc(q) + '</span></div>';
  }

  /* ---------- الميكروفون: الحقيقة زي ما هي ---------- */
  function micSupport() {
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return { ok: false, why: 'المتصفح ده مش بيدعم التعرف على الصوت. محتاج Chrome + إنترنت — مش أوفلاين.' };
    return { ok: true, SR: SR };
  }

  function wireMic() {
    var b = $('cmdMic');
    if (!b) return;
    var m = micSupport();
    if (!m.ok) {
      b.disabled = true;
      b.title = m.why;
      b.style.opacity = '.45';
      b.style.cursor = 'not-allowed';
      var note = $('cmdMicNote');
      if (note) note.textContent = 'الميكروفون مقفول: ' + m.why;
      return;
    }
    micBtn = b;
    b.onclick = function () {
      stopMic(); /* بدء جديد يقفل السابق: نتيجته المتأخرة مهملة، فلا نتيجتين */
      var gen = acctGen, attempt = ++micAttempt;
      function stale() { return gen !== acctGen || attempt !== micAttempt; }
      var r = new m.SR();
      micRec = r; micBtn = b;
      r.lang = 'ar-EG';
      r.interimResults = false; /* مفيش نتائج مؤقتة؛ والحارس بيغطي أي onresult مهما كان نوعه */
      r.maxAlternatives = 1;
      b.style.color = 'var(--gold)';
      r.onresult = function (ev) {
        if (stale()) return; /* نتيجة حساب/محاولة قديمة: صفر كتابة/تنفيذ/رسالة تحت B */
        micAttempt++; if (micRec === r) micRec = null;
        var txt = ev.results[0][0].transcript || '';
        var q = $('q');
        if (q) q.value = txt;
        b.style.color = '';
        if (!run(txt)) { search(txt); }
      };
      r.onerror = function () {
        if (stale()) return; /* خطأ بعد التبديل/الإيقاف صامت */
        micAttempt++; if (micRec === r) micRec = null;
        b.style.color = ''; renderToast('المايك مقدرش يسمع — جرّب تاني أو اكتب الأمر.');
      };
      r.onend = function () {
        if (stale()) return; /* نهاية قديمة ما تلمسش زر/حالة المحاولة الحالية */
        micAttempt++; if (micRec === r) micRec = null;
        b.style.color = '';
      };
      try { r.start(); } catch (e) {
        if (!stale()) { micAttempt++; if (micRec === r) micRec = null; b.style.color = ''; }
      }
    };
  }

  /* ---------- البحث القديم ---------- */
  function search(txt) {
    var q = $('q');
    if (q) q.value = txt;
    var ev = new Event('input', { bubbles: true });
    if (q) q.dispatchEvent(ev);
    var kv = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true });
    if (q) q.dispatchEvent(kv);
  }

  function wireInput() {
    var q = $('q');
    if (!q) return;
    q.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter') return;
      var txt = q.value || '';
      var host0 = $('cmdOut'); if (host0) host0.innerHTML = '';
      var p = parse(txt);
      if (p.intent !== 'none') { ev.preventDefault(); ev.stopPropagation(); run(txt); }
    }, true);
  }

  /* ---------- سجل الأوامر (بيتعرض في الإعدادات) ---------- */
  function logPanel() {
    var L = log();
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>سجل الأوامر</h2><div class="spacer"></div>' +
      '<span class="chip">' + fmt(L.length) + ' أمر</span></div>' +
      '<div style="padding:10px 14px;max-height:240px;overflow:auto;font-size:11.5px;line-height:1.9;color:var(--text-2)">' +
      (L.length ? L.slice(0, 40).map(function (r) {
        return '<div><span class="mono" style="color:var(--dim)">' + esc(window.QAr ? window.QAr.dateTime(r.ts) : r.ts) + '</span> — «' + esc(r.text) + '» → ' + esc(r.result || '') + '</div>';
      }).join('') : '<div style="color:var(--muted)">لسه مفيش أوامر.</div>') +
      '</div></div>';
  }

  window.QCmd = { parse: parse, run: run, log: log, logPanel: logPanel, undo: doUndo, micSupport: micSupport,
    stopMic: stopMic /* إيقاف يدوي للتعرف الصوتي: يبطل المحاولة قبل abort/stop */ };

  document.addEventListener('DOMContentLoaded', function () {
    var host = document.getElementById('cmdOut');
    if (host && host.parentNode !== document.body) document.body.appendChild(host);
    wireInput();
    wireMic();
  });
})();
