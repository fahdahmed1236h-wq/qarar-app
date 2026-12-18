/* QARAR 2 — المساعد: محادثة عربية على بيانات المحل نفسه.
   بيشتغل من غير إنترنت بقواعد محلية على أرقامك؛ ولما يتحط مفتاح خدمة ذكاء اصطناعي بيبقى الرد منها.
   كل رد مربوط بأرقام المحل — مفيش كلام عام. القرار في الآخر لصاحب المحل. */
(function () {
  var KEY = 'assistant.chat';
  function load() { try { return window.QStore.kv(KEY) || { items: [] }; } catch (e) { return { items: [] }; } }
  function save(d) { try { window.QStore.setKv(KEY, d); } catch (e) {} return d; }
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(Number(n) || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function norm(v) {
    return String(v || '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
  }

  /* ===== سياق المحل: كل رقم بيتجاب من بيانات المستخدم ===== */
  function context() {
    var D = {};
    try { D = window.QD.load(); } catch (e) {}
    var items = (D.items || []).map(function (i) {
      return { n: i.name, qty: num(i.stock), price: num(i.price), cost: num(i.cost), daily: num(i.daily), unit: i.unit || '', cat: i.cat || '' };
    });
    var orders = D.orders || [];
    var month = new Date().toISOString().slice(0, 7);
    var monthOrders = orders.filter(function (o) { return String(o.at || o.date || '').slice(0, 7) === month; });
    var salesMonth = monthOrders.reduce(function (a, o) { return a + num(o.total); }, 0);
    var expenses = (D.expenses || []).reduce(function (a, x) { return a + num(x.amount); }, 0);
    var emps = [];
    try { emps = window.QOps ? window.QOps.employees('') : []; } catch (e) {}
    var payroll = emps.filter(function (e) { return e.status !== 'مشي'; }).reduce(function (a, e) { return a + num(e.salary); }, 0);
    var rep = null;
    try { rep = window.QOps ? window.QOps.todayReport() : null; } catch (e) {}
    return {
      activity: (D.profile || {}).activity || '', shop: (D.profile || {}).shop || '',
      items: items, low: items.filter(function (i) { return i.qty <= 5; }),
      ordersCount: orders.length, salesMonth: salesMonth, expenses: expenses,
      emps: emps, payroll: payroll, report: rep,
      topItem: items.slice().sort(function (a, b) { return b.price * b.daily - a.price * a.daily; })[0] || null,
      deadItem: items.filter(function (i) { return !i.daily && i.qty > 0; })[0] || null
    };
  }

  /* ===== ردود محلية على أرقام المحل (بتشتغل أوفلاين) ===== */
  /* ===== توجيه الأسئلة لمحرك الخطط (أرقام حقيقية) ===== */
  function askAdvisor(q) {
    var A = window.QAdvisor; if (!A) return null;
    var s = norm(q);
    var has = function () { for (var i = 0; i < arguments.length; i++) { if (s.indexOf(norm(arguments[i])) > -1) return true; } return false; };
    if (has('خطه الشهر', 'خطة الشهر', 'خطه شهريه', 'الشهر كله', 'اعملي خطه', 'اعمل خطه', 'خطط الشهر')) return A.planMonth();
    if (has('الاسبوع', 'اجيب ايه', 'اشتري ايه', 'طلبات بضاعه', 'طلب بضاعه')) return A.planWeek();
    if (has('ارفع سعر', 'اسعار', 'سعر ايه', 'هامش', 'تسعير')) return A.planPrice();
    if (has('موظف', 'موظفين', 'مرتب', 'مرتبات', 'رواتب', 'انتاجيه')) return A.planStaff();
    if (has('كاش', 'فلوس', 'سيوله', 'توقع', '٣٠ يوم', '30 يوم')) return A.planCash();
    if (has('بيوقف فلوسي', 'بيوقف', 'عائق', 'مشكله', 'خساره')) return A.planBlockers();
    if (has('قائمه', 'نجوم', 'كلاب', 'افضل صنف', 'احسن صنف')) return A.planPortfolio();
    if (has('ذروه', 'وقت الزحمه', 'امتي الزحمه', 'ساعات')) return A.peak();
    return null;
  }

  function answerLocal(q) {
    /* الأول الفهم المحلي (كيانات/فترات/متابعة)، وبعده محرك الخطط */
    try { if (window.QEcho) { var e = window.QEcho.answer(q); if (e) return e; } } catch (eE) {}
    var adv = askAdvisor(q);
    if (adv) return adv;
    var C = context(), s = norm(q);
    var has = function () { for (var i = 0; i < arguments.length; i++) { if (s.indexOf(norm(arguments[i])) > -1) return true; } return false; };

    if (has('مشغول', 'فاضي', 'توزيع الشغل', 'مين معاه شغل', 'مهام الفريق', 'مهمه', 'مهام')) {
      if (!window.QTeam) return 'مهام الفريق مش محمّلة. افتح شاشة «مهام الفريق».';
      var wl = window.QTeam.workload(), sm = window.QTeam.summary();
      if (!wl.length) return 'مفيش موظفين مسجلين، فمفيش مهام أطلعها. سجّل الموظفين من شاشة الموظفين.';
      var lines = wl.map(function (w) { return '• ' + w.code + ' ' + w.name + ' — مفتوح ' + fmt(w.open) + (w.late ? ' · متأخر ' + fmt(w.late) : ''); });
      return '**الشغل متوزع كده**\n' + lines.join('\n') +
        '\n\nالإجمالي: ' + fmt(sm.total) + ' مهمة · مفتوح ' + fmt(sm.open) + ' · متأخر ' + fmt(sm.late) + ' · خلص ' + fmt(sm.done) +
        '.\nاللي فاضي خالص: ' + (wl.filter(function (w) { return w.open === 0; }).map(function (w) { return w.name; }).join(' · ') || 'مفيش — كلهم عليهم شغل') + '.';
    }
    if (has('متأخر', 'متاخر', 'متأخرات', 'اتأخر')) {
      if (!window.QTeam) return 'مهام الفريق مش محمّلة.';
      var lt = window.QTeam.lateList();
      if (!lt.length) return 'مفيش مهام متأخرة دلوقتي — كل اللي مفتوح لسه في ميعاده.';
      return '**المتأخر عندك (' + fmt(lt.length) + ')**\n' + lt.map(function (t) {
        return '• ' + t.title + ' — ' + t.code + ' ' + t.empName + ' · كانت مستحقة ' + (t.due || '—');
      }).join('\n') + '\n\nابدأ بأقدم واحد فيهم، وحدّد ميعاد جديد مكتوب مش شفوي.';
    }
    if (has('خلص', 'نواقص', 'ناقص', 'اطلب ايه', 'مخزون')) {
      if (!C.low.length) return 'مفيش صنف تحت الحد دلوقتي. عندك ' + fmt(C.items.length) + ' صنف، وأقل واحد فيهم لسه فوق الحد.';
      var lines = C.low.slice(0, 6).map(function (i) { return '• ' + i.n + ' — فاضل ' + fmt(i.qty) + ' ' + i.unit + ' (سعر ' + money(i.price) + ')'; });
      return 'دي الأصناف اللي قربت تخلص (' + fmt(C.low.length) + ' صنف):\n' + lines.join('\n') +
        '\nالسبب: الكمية الحالية أقل من أو تساوي ٥. القرار ليك: اطلبهم ولا تستنى.';
    }
    if (has('اعمل ايه', 'الشهر ده', 'خطه', 'خطط', 'ازود') && !has('مرتب', 'رواتب', 'مرتبات', 'راتب', 'المرتبات')) {
      var out = [], adv = [];
      if (C.low.length) adv.push('اشترِ ' + fmt(C.low.length) + ' صنف قرب يخلص — دي أول حاجة بتوقف البيع.');
      if (C.deadItem) adv.push('«' + C.deadItem.n + '» عندك منه ' + fmt(C.deadItem.qty) + ' ومبيتباعش — اعمل عليه عرض بدل ما يقعد.');
      if (C.salesMonth > 0) adv.push('مبيعات الشهر ' + money(C.salesMonth) + ' — لو المصاريف ' + money(C.expenses) + '، الباقي ' + money(C.salesMonth - C.expenses) + ' قبل المرتبات.');
      if (C.payroll) adv.push('مرتبات الشهر ' + money(C.payroll) + ' على ' + fmt(C.emps.filter(function (e) { return e.status !== 'مشي'; }).length) + ' موظف.');
      var ARN = ['١', '٢', '٣', '٤', '٥', '٦'];
      adv.forEach(function (t, i) { out.push((ARN[i] || (i + 1)) + ') ' + t); });
      if (!out.length) out.push('لسه مفيش بيانات كفاية. سجّل أصنافك ومبيعاتك الأول، وأنا أحسبلك خطة.');
      return out.join('\n');
    }
    if (has('اعلي مرتب', 'اغلي مرتب', 'مرتب', 'رواتب', 'مرتبات')) {
      if (!C.emps.length) return 'مفيش موظفين مسجلين. استورد ملف إكسل من شاشة الموظفين وأنا أحسب المرتبات.';
      var top = C.emps.slice().sort(function (a, b) { return num(b.salary) - num(a.salary); })[0];
      var active = C.emps.filter(function (e) { return e.status !== 'مشي'; });
      return 'أعلى مرتب: ' + top.name + ' — ' + money(top.salary) + ' (' + (top.role || 'موظف') + ').\n' +
        'إجمالي مرتبات الشهر: ' + money(C.payroll) + ' على ' + fmt(active.length) + ' موظف شغال، و' + fmt(C.emps.length - active.length) + ' مشي/إجازة.\n' +
        'القرار مش عندي: لو المرتبات عالية بالنسبة لمبيعاتك (' + money(C.salesMonth) + ')، شوف مين بيجيب شغل أكتر.';
    }
    if (has('حاضر', 'غايب', 'حضور', 'اليوم', 'شيفت')) {
      if (!C.report) return 'مفيش بيانات حضور لسه. سجّلها من شاشة الموظفين.';
      var r = C.report;
      return 'حضور النهاردة: حاضر ' + fmt(r.present) + ' · غايب ' + fmt(r.absent) + ' · متأخر ' + fmt(r.late) +
        ' · خلّصوا شيفتين ' + fmt(r.twoShifts) + ' · لسه مسجلوش ' + fmt(r.none) + '.\n' +
        'أجر اليوم المستحق: ' + money(r.due) + ' من ' + fmt(r.total) + ' موظف شغال.';
    }
    if (has('مبيعات', 'بعنا', 'ايراد', 'دخل')) {
      return 'مبيعات الشهر: ' + money(C.salesMonth) + ' من ' + fmt(C.ordersCount) + ' طلب مسجل.\n' +
        'المصاريف: ' + money(C.expenses) + ' · المرتبات: ' + money(C.payroll) + '.\n' +
        'الصافي قبل أي حاجة تانية: ' + money(C.salesMonth - C.expenses - C.payroll) + '.';
    }
    if (has('اصناف', 'عدد الاصناف', 'كام صنف')) {
      return 'عندك ' + fmt(C.items.length) + ' صنف في المخزون، منهم ' + fmt(C.low.length) + ' تحت الحد.';
    }
    if (has('اجيب', 'اشتري', 'مورد')) {
      if (!C.low.length) return 'مش محتاج تجيب حاجة دلوقتي — مفيش صنف تحت الحد.';
      return 'اللي يستاهل تجيبه دلوقتي: ' + C.low.slice(0, 5).map(function (i) { return i.n; }).join(' · ') +
        '.\nالسبب: دي الأصناف اللي كميتها أقل من ٥. متجيبش حاجة تانية قبل ما تشوف حركتها.';
    }
    if (has('مين يسيب', 'افصل', 'امشي', 'موظف مش')) {
      var low = C.emps.filter(function (e) { return e.status !== 'مشي'; });
      if (!low.length) return 'مفيش موظفين مسجلين تحكم عليهم.';
      return 'مش هقرر مكانك، بس دي الأرقام اللي تحكم بيها: عندك ' + fmt(low.length) + ' موظف شغال بإجمالي مرتبات ' + money(C.payroll) +
        '. قارن كل واحد بالشغل اللي بيجيبه من شاشة «مكسب الموظفين» — اللي شغله أقل من مرتبه فترة طويلة، القرار قرارك.';
    }
    /* رد افتراضي: يوضح اللي يعرفه */
    return 'أنا شايف بيانات محلك: ' + (C.activity || 'نشاطك') + ' · ' + fmt(C.items.length) + ' صنف · ' +
      fmt(C.ordersCount) + ' طلب · مبيعات الشهر ' + money(C.salesMonth) + ' · ' + fmt(C.emps.length) + ' موظف.\n' +
      'اسألني مثلاً: «إيه اللي بيخلص عندي؟» · «أعمل إيه الشهر ده؟» · «مين بياخد أعلى مرتب؟» · «حضور النهاردة؟»';
  }

  /* ===== الشاشة ===== */
  function render() {
    var d = load();
    var msgs = d.items.map(function (m) {
      var body = m.role === 'card' ? m.text
        : esc(m.text).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\n{2,}/g, '\n').replace(/\n/g, '<br>');
      return '<div class="asg-msg ' + (m.role === 'user' ? 'me' : 'bot') + (m.role === 'card' ? ' card' : '') + '"><div class="asg-b">' + body + '</div>' +
        '<div class="asg-t">' + (m.role === 'user' ? 'إنت' : 'المساعد الذكي') + '</div></div>';
    }).join('') || '<div class="asg-empty">ابدأ بسؤال زي «إيه اللي بيخلص عندي؟» — الرد كله بأرقام محلك.</div>';
    var chips = [
      ['اعملي خطة الشهر', 'خطة الشهر كاملة بأرقامي'],
      ['أجيب إيه الأسبوع ده؟', 'طلبات البضاعة'],
      ['أرفع سعر إيه؟', 'الأسعار والهامش'],
      ['مين بيكلفني أكتر من قيمته؟', 'إنتاجية الموظفين'],
      ['إيه اللي بيوقّف فلوسي؟', 'العوائق والكاش']
    ].map(function (c) { return '<button class="qchip asg-chip" data-q="' + esc(c[0]) + '" title="' + esc(c[1]) + '">' + esc(c[0]) + '</button>'; }).join('');
    return '<div class="page-head"><div><h1>المساعد الذكي</h1><div class="desc">مستشار تشغيل على بيانات محلك — كل خطة بأرقامك: الوضع، القرار، الخطوات، الأثر بالجنيه، والمخاطرة.</div></div></div>' +
      '<div class="panel asg"><div class="asg-log" id="asgLog">' + msgs + '</div>' +
      '<div class="asg-chips">' + chips + '</div>' +
      '<div class="asg-in"><input class="input" id="asgInput" placeholder="اسأل عن مخزونك، مبيعاتك، مرتباتك…"><button class="btn primary" id="asgSend">إرسال</button></div>' +
      '<div class="asg-hint">جرّب: اعملي خطة الشهر · أجيب إيه الأسبوع ده؟ · أرفع سعر إيه؟ · إيه اللي بيوقّف فلوسي؟ · «غيّر سعر الأرز لـ١٠٠»</div>' +
      (window.__lastUndo ? '<div style="margin-top:8px"><button class="btn sm ghost" id="asgUndo">تراجع عن آخر تغيير</button></div>' : '') + '</div>';
  }

  function bind() {
    var inp = document.getElementById('asgInput'), btn = document.getElementById('asgSend');
    if (!inp || !btn) return;
    function send() {
      var q = (inp.value || '').trim();
      if (!q) return;
      var d = load();
      d.items.push({ role: 'user', text: q, at: new Date().toISOString() });
      var out = null;
      try { out = window.QActs ? window.QActs.parse(q) : null; } catch (eA) { out = null; }
      if (out && out.kind === 'preview') {
        window.QActs.setPending(out);
        d.items.push({ role: 'card', text: '<b>معاينة قبل التنفيذ</b><div style="margin:6px 0">' + esc(out.text) + '</div>' +
          '<div style="display:flex;gap:6px"><button class="btn sm primary" id="asgYes">أيوه نفّذ</button><button class="btn sm ghost" id="asgNo">إلغاء</button></div>' });
      } else if (out && out.kind === 'ask') {
        d.items.push({ role: 'bot', text: out.text });
      } else if (out && out.kind === 'reply') {
        d.items.push({ role: 'bot', text: out.text });
      } else {
        d.items.push({ role: 'bot', text: answerLocal(q) });
      }
      save(d);
      window.QShell.go('assistant');
    }
    btn.onclick = send;
    inp.onkeydown = function (e) { if (e.key === 'Enter') send(); };
    var yes = document.getElementById('asgYes'), no = document.getElementById('asgNo');
    if (yes) yes.onclick = function () {
      var res = window.QActs.execute();
      var d = load(); d.items.push({ role: 'bot', text: '**تم** — ' + res });
      save(d); window.QShell.go('assistant');
      setTimeout(function () { var b = document.getElementById('asgUndo'); if (b) b.onclick = undo; }, 40);
    };
    if (no) no.onclick = function () {
      var res = window.QActs.cancel();
      var d = load(); d.items.push({ role: 'bot', text: res }); save(d); window.QShell.go('assistant');
    };
    function undo() {
      var r = window.QActs.undoLast();
      var d = load(); d.items.push({ role: 'bot', text: r }); save(d); window.QShell.go('assistant');
    }
    var ub = document.getElementById('asgUndo'); if (ub) ub.onclick = undo;
    Array.prototype.forEach.call(document.querySelectorAll('.asg-chip'), function (c) {
      c.onclick = function () { inp.value = c.getAttribute('data-q'); send(); };
    });
    var log = document.getElementById('asgLog');
    if (log) log.scrollTop = log.scrollHeight;
  }

  window.QAssistant = { render: render, bind: bind, ask: answerLocal, context: context, advisor: askAdvisor };
})();
