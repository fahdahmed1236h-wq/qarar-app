/* QARAR 2 — العقل الحسابي: اقتراحات وتنبؤات محسوبة من بيانات المحل نفسها. مفيش موديل ولا سيرفر — حساب مباشر. */
(function () {
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function today() { return window.QDay.iso(); }
  function daysBetween(a, b) { return Math.round((new Date(b) - new Date(a)) / 864e5); }

  function items() {
    var out = [];
    var D = {};
    try { D = window.QD.load() || {}; } catch (e) {}
    var M = {};
    try { M = window.QD.metrics(D) || {}; } catch (e) {}
    var O = { employees: [], customers: [], work: [] };
    try { O = window.QOps.load() || O; } catch (e) {}
    var t = today();

    /* مخزون: هيخلص قريب */
    (D.items || []).filter(function (i) { return i.days != null && i.days <= 7 && i.stock > 0; })
      .sort(function (a, b) { return a.days - b.days; }).slice(0, 3).forEach(function (i) {
        var rate = i.days > 0 ? i.stock / i.days : (i.stock || 1);
        var need = Math.max(1, Math.ceil(rate * 7 - (i.stock || 0)));
        var head = !i.stock ? '«' + i.name + '» خلص خلاص (المخزون صفر)'
          : i.days < 1 ? '«' + i.name + '» هيخلص النهاردة (' + (i.stock ? fmt(i.stock) + ' وحدة بس' : '') + ')'
          : '«' + i.name + '» هيخلص خلال ' + fmt(i.days) + ' يوم';
        out.push({ t: head,
          d: (i.stock ? 'المخزون ' + fmt(i.stock) + ' وحدة' : 'المخزون صفر') + ' والبيع اليومي حوالي ' + rate.toFixed(1) +
             ' — طلب 7 أيام = ' + fmt(need) + ' وحدة.',
          c: i.days <= 3 ? 'red' : 'orange', go: 'stock', why: 'محسوب من سرعة البيع ومخزونك الحالي' });
      });

    /* صلاحية */
    var exp = (D.items || []).filter(function (i) { return i.expiry != null && i.expiry <= 30; });
    if (exp.length) {
      var val = exp.reduce(function (a, i) { return a + (i.stock || 0) * (i.cost || 0); }, 0);
      out.push({ t: fmt(exp.length) + ' صنف قرب تنتهي صلاحيته',
        d: 'قيمة ' + money(val) + ' على الرف — اعمل عرض قبل ما تخسرها (أولهم «' + exp[0].name + '»).',
        c: 'red', go: 'stock', why: 'من تواريخ الصلاحية المسجلة' });
    }

    /* صنف بيتبيع بأقل من تكلفته */
    var neg = (D.items || []).filter(function (i) { return i.price <= i.cost; });
    if (neg.length) {
      out.push({ t: fmt(neg.length) + ' صنف سعره أقل من تكلفته',
        d: 'أولهم «' + neg[0].name + '» — كل بيعة بتخسر. غلّي السعر أو وقفه.',
        c: 'red', go: 'stock', why: 'مقارنة سعر البيع بالتكلفة المسجلة' });
    }

    /* عملاء غايبين */
    var gone = (D.customers || []).map(function (c) {
      var last = (D.orders || []).filter(function (o) { return o.customer === c.name; }).sort(function (a, b) { return a.date < b.date ? 1 : -1; })[0];
      return { name: c.name, days: last ? daysBetween(last.date, t) : null };
    }).filter(function (x) { return x.days != null && x.days >= 20; }).sort(function (a, b) { return b.days - a.days; });
    if (gone.length) {
      out.push({ t: '«' + gone[0].name + '» مجاش بقاله ' + fmt(gone[0].days) + ' يوم',
        d: 'و' + fmt(gone.length) + ' عميل تاني غايبين أكتر من 20 يوم — كلمهم برسالة واحدة.',
        c: 'orange', go: 'customers', why: 'من تاريخ آخر طلب لكل عميل' });
    }

    /* تحصيل قبل أي صرف */
    var dues = M.receivables || 0, cash = M.cash || 0;
    if (dues > 0 && dues >= cash) {
      out.push({ t: 'اللي على العملاء (' + money(dues) + ') أكتر من الكاش المتوقع (' + money(cash) + ')',
        d: 'حصّل قبل أي صرف كبير — التحصيل أرخص من قرض.',
        c: 'red', go: 'money', why: 'مقارنة المستحق على العملاء بالكاش التقديري' });
    }

    /* شغل متأخر أو مش متوزّع */
    var late = (O.work || []).filter(function (w) { return w.status !== 'خلص' && w.due && daysBetween(w.due, t) > 0; });
    var un = (O.work || []).filter(function (w) { return w.status !== 'خلص' && !w.empId; });
    if (late.length) out.push({ t: fmt(late.length) + ' شغل عدّى ميعاده',
      d: 'أقدمهم «' + late[0].title + '» — عيّن حد أو غيّر الميعاد.',
      c: 'red', go: 'work', why: 'مقارنة ميعاد المهمة بتاريخ النهاردة' });
    if (un.length) out.push({ t: fmt(un.length) + ' شغل من غير مسؤول',
      d: 'وزّعهم بزرار واحد — التوزيع على الأقل شغل في نفس الدور.',
      c: 'orange', go: 'work', why: 'مهام مفتوحة بدون موظف مسؤول' });

    /* مرتبات أكبر من الكاش */
    var payroll = (O.employees || []).filter(function (e) { return e.status === 'شغال'; })
      .reduce(function (a, e) { return a + (e.salary || 0); }, 0);
    if (payroll > 0 && payroll > cash && cash > 0) {
      out.push({ t: 'المرتبات ' + money(payroll) + ' والكاش التقديري ' + money(cash),
        d: 'حصّل ديون الأول أو قسّم الصرف — الفرق ' + money(payroll - cash) + '.',
        c: 'red', go: 'money', why: 'مجموع رواتب الشغالين مقابل الكاش التقديري' });
    }

    if (!out.length) out.push({ t: 'مفيش حاجة مستعجلة النهاردة', d: 'المخزون والديون والشغل كله في الحدود — راجع تقرير الأسبوع.', c: 'green', go: 'analytics', why: 'كل الفحوصات طلعت سليمة' });
    return out.slice(0, 6);
  }

  function panel() {
    var L = items();
    return '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>العقل الحسابي</h2><div class="spacer"></div>' +
      '<span class="chip gold">نسخة تجريبية</span><span class="chip">' + fmt(L.length) + ' اقتراح</span></div>' +
      '<div style="padding:12px 14px;font-size:11.5px;color:var(--text-2);line-height:1.8">كل سطر هنا محسوب من بيانات محلك (مخزون، طلبات، ديون، شغل، مرتبات) — مفيش موديل ولا سيرفر ولا تخمين.</div>' +
      L.map(function (x) {
        return '<div style="display:flex;gap:12px;align-items:flex-start;padding:11px 14px;border-top:1px solid var(--border)">' +
          '<span class="tag ' + (x.c === 'red' ? 'bad' : x.c === 'orange' ? 'warn' : 'ok') + '" style="flex-shrink:0">' +
          (x.c === 'red' ? 'خطر' : x.c === 'orange' ? 'انتباه' : 'سليم') + '</span>' +
          '<div style="flex:1"><b style="font-size:12.5px">' + esc(x.t) + '</b>' +
          '<div style="font-size:12px;color:var(--text-2);margin-top:3px">' + esc(x.d) + '</div>' +
          '<div style="font-size:10.5px;color:var(--dim);margin-top:3px">' + esc(x.why) + '</div></div>' +
          '<button class="btn sm" data-brain="' + esc(x.go) + '">افتح</button></div>';
      }).join('') + '</div>';
  }

  function bind() {
    document.querySelectorAll('[data-brain]').forEach(function (b) {
      b.onclick = function () { if (window.__qarar2) window.__qarar2.go(this.getAttribute('data-brain')); };
    });
  }

  window.QBrain = { items: items, panel: panel, bind: bind };
})();
