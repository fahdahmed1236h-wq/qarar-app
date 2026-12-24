/* QARAR — كتالوج 110 ميزة مميزة: كل ميزة مربوطة بشاشة/إجراء وحالتها صريحة.
   live = شغالة محليًا على الجهاز | sim = محاكاة/مسودة موسومة | backend = محتاجة خادم/خدمة حية. */
(function (root) {
  'use strict';
  // [group, title, status, screen]
  var RAW = [
    ['قرار وسولفر','حكم شراء واحد بسطر واضح وإثبات رقمي','live','coach'],
    ['قرار وسولفر','سولفر بقيود صلبة ولينة لا يكسر الكاش والصلاحية','live','coach'],
    ['قرار وسولفر','أهداف موزونة: ربح وتوافر وسيولة وطاقة وتسليم','live','coach'],
    ['قرار وسولفر','إعادة تحسين فورية عند تغيّر الكاش أو الظروف','live','coach'],
    ['قرار وسولفر','فجوة سولفر وثقة ووقت تشغيل وعدّادات فعلية','live','coach'],
    ['قرار وسولفر','تنبؤ طلب بانكماش إحصائي وحد ثقة','live','coach'],
    ['قرار وسولفر','سقف صلاحية محسوب من يوم الوصول لا يوم الطلب','live','coach'],
    ['قرار وسولفر','اختيار مورد بالسعر والمهلة وMOQ وخصم الكمية','live','coach'],
    ['قرار وسولفر','توزيع احتياج على فروع ومخازن','live','branches'],
    ['قرار وسولفر','محاكاة ماذا لو: سعر وطلب وتكلفة وذروة وانقطاع','live','specialty'],
    ['قرار وسولفر','خريطة مخاطر بدرجة وسبب لكل خطر','live','specialty'],
    ['قرار وسولفر','إنذار مبكر: شذوذ ونفاد وصلاحية وكاش','live','power-insights'],
    ['قرار وسولفر','تقرير مالك يومي قابل للنسخ والنطق','live','specialty'],
    ['قرار وسولفر','مساعد أسئلة بيانات بإجابات محسوبة ومصادر','live','power-insights'],
    ['مخزون وشراء','مخزون بدفعات وFEFO وتتبع تشغيلة','live','stock'],
    ['مخزون وشراء','قرب انتهاء وهالك بالسبب قبل ما يخسرك','live','stock'],
    ['مخزون وشراء','تصنيف راكد وبطيء ومهدد بتعريفات موحدة','live','stock'],
    ['مخزون وشراء','جرد دوري ذكي بأولوية ABC وفرق يروح موافقة','live','specialty'],
    ['مخزون وشراء','نواقص السوق وطلبات ضائعة مسجلة','live','shortages'],
    ['مخزون وشراء','دفتر موردين وآجل ومستحقات','live','purchasing'],
    ['مخزون وشراء','مقارنة عروض موردين بالتكلفة الواصلة','live','specialty'],
    ['مخزون وشراء','أداء موردين من بيانات فعلية أو «غير كافية» بصراحة','live','power-insights'],
    ['مخزون وشراء','سلسلة موافقات شراء حسب المبلغ وميزانيات','live','power-insights'],
    ['مخزون وشراء','إنتاج BOM وخطوط وتغييرات وتسلسل','sim','specialty'],
    ['مخزون وشراء','مسارات توصيل بسعة ونوافذ وتحسين 2-opt','sim','specialty'],
    ['مخزون وشراء','تتبع توصيل محلي بحالات وإثبات تسليم نصي','live','power-insights'],
    ['مخزون وشراء','حجز دفعات واستدعاء محلي وتصعيد جودة','live','specialty'],
    ['مخزون وشراء','سجل حرارة ثلاجات ومعدات وقفل دفعات متأثرة','live','power-ops'],
    ['مخزون وشراء','قوالب استيراد CSV وتحقق ومعاينة أخطاء بالصف','live','power-docs'],
    ['بيع وعملاء','كاشير سريع بيع وفواتير','live','cashier'],
    ['بيع وعملاء','طلبات وفواتير وحالات دفع','live','orders'],
    ['بيع وعملاء','عملاء وآجل ومتابعة مستحقات','live','customers'],
    ['بيع وعملاء','شرائح عملاء RFM: قيمة وتكرار وحداثة','live','power-insights'],
    ['بيع وعملاء','عميل هيختفي ومسودة ولاء بهامش محمي','live','specialty'],
    ['بيع وعملاء','حد ائتمان عميل ودرجة خطر وقرار وقف آجل','live','specialty'],
    ['بيع وعملاء','تسعير بهامش مستهدف وأقصى خصم آمن','live','specialty'],
    ['بيع وعملاء','مرتجعات وضمان وتذاكر إصلاح بحالة وموعد','live','power-insights'],
    ['بيع وعملاء','باركود يدوي وكاميرا عند دعم المتصفح','live','power-docs'],
    ['بيع وعملاء','طباعة ملصقات أسعار بباركود نصي','live','power-docs'],
    ['بيع وعملاء','طباعة إيصال بإجمالي ومتبقي محسوبين','live','power-docs'],
    ['بيع وعملاء','تحليل نص فاتورة ومراجعة مسودة قبل أي ترحيل','live','power-docs'],
    ['مال وتقارير','خزنة وكاش وحركة نقدية','live','cashbox'],
    ['مال وتقارير','مصاريف وتصنيفها وأثرها على الربح','live','expenses'],
    ['مال وتقارير','ربحية ومقارنة فروع','live','specialty'],
    ['مال وتقارير','توقع كاش 30 يوم','live','specialty'],
    ['مال وتقارير','تقرير ضريبة محلي من بياناتك','live','tax'],
    ['مال وتقارير','قفل يوم وتسوية وردية مالية','live','dayclose'],
    ['مال وتقارير','قفل فترات ومنع تعديل الماضي','live','periods'],
    ['مال وتقارير','تقرير موحد من salesRows بلا أرقام متناقضة','live','power-insights'],
    ['مال وتقارير','أهداف شهرية وتقدم فعلي مقابل الهدف','live','power-insights'],
    ['مال وتقارير','رواتب تقديرية بالساعة واليوم والشهر موسومة','live','power-admin'],
    ['مال وتقارير','مدرب جودة بيانات بخطوات إصلاح مرتبة','live','power-insights'],
    ['مال وتقارير','تنبيهات ذكية مجمعة بلا تكرار وبأولوية','live','power-insights'],
    ['موظفين وتشغيل','موظف بـID وPIN وكود دعوة يظهر مرة واحدة','live','staffhub'],
    ['موظفين وتشغيل','صلاحيات أساسية: بيع ومخزون وشراء واعتماد وتقارير','live','staffhub'],
    ['موظفين وتشغيل','صلاحيات تخصصية: صرف وجودة ووصفة وائتمان وتبريد','live','power-ops'],
    ['موظفين وتشغيل','أدوار تخصصية مقترحة: صيدلي وجودة وشيف وفني','live','staffhub'],
    ['موظفين وتشغيل','مهام بأولوية وموعد وحالة وإثبات إنجاز','live','staffhub'],
    ['موظفين وتشغيل','شات مالك وموظف وشات فرع على الجهاز','live','tasks'],
    ['موظفين وتشغيل','تحويل أي رسالة شات إلى مهمة','live','tasks'],
    ['موظفين وتشغيل','إشعارات داخل التطبيق بعدّاد غير مقروء','live','staffhub'],
    ['موظفين وتشغيل','حضور clock in/out وتأخير وغياب وساعات','live','power-ops'],
    ['موظفين وتشغيل','اكتشاف غياب متخصص واقتراح تغطية بتأكيد بشري','live','power-ops'],
    ['موظفين وتشغيل','تخطيط ورديات أسبوعي وتنبيه تعارض وراحة','live','power-admin'],
    ['موظفين وتشغيل','تقييم موظفين ومهارات من مهام حقيقية','live','specialty'],
    ['موظفين وتشغيل','تدريب SOP وحدود خطر داخل التطبيق','live','specialty'],
    ['موظفين وتشغيل','اجتماع وردية: أجندة ومحضر يتحول لمهام','live','specialty'],
    ['موظفين وتشغيل','تسليم وردية موثق للمالك والوردية التالية','live','specialty'],
    ['موظفين وتشغيل','أتمتة إذا/إذن: كاش ونفاد وصلاحية يولدوا إجراء','live','specialty'],
    ['موظفين وتشغيل','مهام متكررة مجدولة وإعادة جدولة تلقائية','live','specialty'],
    ['تخصص وجودة','محرك 12 تخصص يغير KPIs وقيود ومهام وتقارير','live','specialty'],
    ['تخصص وجودة','وضع غياب متخصص مفعّل بمهام SOP موزعة','live','specialty'],
    ['تخصص وجودة','قفل عمليات حساسة وتصعيد لمرخص حاضر','live','specialty'],
    ['تخصص وجودة','مركز قرارات وموافقات باعتماد ورفض موثق','live','specialty'],
    ['تخصص وجودة','صيانة وقائية بقوالب موسومة عند غياب معدات','sim','specialty'],
    ['تخصص وجودة','خطة طوارئ انقطاع أو توقف مورد بمهام فورية','live','specialty'],
    ['تخصص وجودة','بحث شامل: صنف وباركود وعميل ومورد وموظف ومهمة','live','specialty'],
    ['تخصص وجودة','مساعد أوامر عربي مصري ببطاقة تأكيد قبل التنفيذ','live','staffhub'],
    ['تخصص وجودة','أوامر صوت عند دعم المتصفح ونص دائمًا','live','specialty'],
    ['تخصص وجودة','محل وهمي واقعي ومحاكاة قبل/بعد لاختبار القرار','sim','coach'],
    ['بيانات وأمان','استيراد Excel وCSV ولصق مع تحقق قبل الحفظ','live','mydata'],
    ['بيانات وأمان','تصدير خطة CSV ونص واتساب جاهز للإرسال اليدوي','live','coach'],
    ['بيانات وأمان','نسخ كامل بفحص سلامة واستبعاد جلسات وأسرار صريحة','live','power-admin'],
    ['بيانات وأمان','استعادة آمنة: معاينة ونسخة أمان وrollback','live','power-admin'],
    ['بيانات وأمان','قائمة انتظار أوفلاين بحالة وإعادة محاولة محلية','live','power-admin'],
    ['بيانات وأمان','خط زمني تدقيق: مين عمل إيه وإمتى','live','power-insights'],
    ['بيانات وأمان','بانر بيانات وهمية وقفل اعتماد وتصدير التجريبي','live','coach'],
    ['بيانات وأمان','حساب محلي وكلمة سر مشفرة على الجهاز','live','settings'],
    ['بيانات وأمان','فحوص ربط بيانات: اكتمال وتطابق وحداثة ودرجة جودة','live','coach'],
    ['بيانات وأمان','مزامنة حية بين موبايل المالك والموظفين','backend','settings'],
    ['بيانات وأمان','تكامل POS وERP حي بمفاتيح العميل','backend','mydata'],
    ['بيانات وأمان','OCR حي من صورة فاتورة وترحيل تلقائي','backend','power-docs'],
    ['تجربة ولغات','داشبورد KPI بدلتا وسبركلاين وحكم فوق الكل','live','hub'],
    ['تجربة ولغات','نموذج أيزومتريك لمراحل المحل أو المصنع بحالات','live','coach'],
    ['تجربة ولغات','Gantt خطة متصل بعلامة طلب وسبب لكل سطر','live','coach'],
    ['تجربة ولغات','31 لغة مع RTL/LTR وأرقام وعملات حسب اللغة','live','settings'],
    ['تجربة ولغات','خط عادي ولمس 44px وتباين AA وreduced-motion','live','hub'],
    ['تجربة ولغات','موشن هادي متزامن: تدفق وعدّادات وفحوص متتابعة','live','hub'],
    ['تجربة ولغات','كتالوج 110 ميزة مرقم بحالة وربط لكل ميزة','live','power-catalog'],
    ['تجربة ولغات','مساعد LLM حي يفهم أي كلام وينفذ بأدوات','backend','staffhub'],
    ['جديد: فرق كبير','كاشف تسرب ربح: هامش وخصومات وهالك ورسوم وسعر شراء شاذ بأثر بالجنيه','live','power-new10'],
    ['جديد: فرق كبير','طيار نجاة كاش: توقع 30 يوم وسيناريو ضغط وخطة إجراءات مرتبة','live','power-new10'],
    ['جديد: فرق كبير','تفاوض موردين منظم محلي: RFQ وعروض وتقييم وجولة مضادة بلا إرسال خارجي','live','power-new10'],
    ['جديد: فرق كبير','حارس سعر رف: الرف مقابل النظام والهامش الأدنى والمنافس المُدخل','live','power-new10'],
    ['جديد: فرق كبير','توجيه مهام حسب المهارة والحضور والعبء مع سبب وبديل','live','power-new10'],
    ['جديد: فرق كبير','كشف انكماش مخزون بعلم إحصائي: مؤشر مراجعة لا اتهام','live','power-new10'],
    ['جديد: فرق كبير','إنقاذ صلاحية بتحويل فروع وخصم آمن وأثر متوقع معلن الافتراض','live','power-new10'],
    ['جديد: فرق كبير','توأم اختناق تشغيل وإنتاج: طاقة وطابور وانتظار وإعادة توزيع','live','power-new10'],
    ['جديد: فرق كبير','إحاطة مالك صوتية عند الدعم وموافقات سريعة موثقة محليًا','live','power-new10'],
    ['جديد: فرق كبير','دمج تعارض أوفلاين ثلاثي بقواعد حقلية وتقرير يحتاج قرار','live','power-new10']
  ];
  var STATUS = {
    live: { t: 'شغالة محليًا', cls: 'qp-ok' },
    sim: { t: 'محاكاة موسومة', cls: 'qp-warn' },
    backend: { t: 'محتاجة backend', cls: 'qp-bad' }
  };
  var FEATURES = RAW.map(function (r, i) {
    return { n: i + 1, group: r[0], title: r[1], status: r[2], statusLabel: STATUS[r[2]].t, screen: r[3] };
  });
  function counts() {
    var c = { total: FEATURES.length, live: 0, sim: 0, backend: 0, groups: {} };
    FEATURES.forEach(function (f) { c[f.status]++; c.groups[f.group] = (c.groups[f.group] || 0) + 1; });
    return c;
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  var ui = { q: '', status: 'all', group: 'all' };
  function filtered() {
    return FEATURES.filter(function (f) {
      return (ui.status === 'all' || f.status === ui.status) &&
        (ui.group === 'all' || f.group === ui.group) &&
        (!ui.q || (f.title + ' ' + f.group + ' ' + f.n).indexOf(ui.q) >= 0);
    });
  }
  function view() {
    var c = counts(), list = filtered(), groups = Object.keys(c.groups);
    var h = '<div id="powerCatalog" class="qp-wrap" dir="rtl">';
    h += '<div class="qp-hero"><h1>110 ميزة مميزة في قرار</h1>' +
      '<p>كل ميزة مرقمة ومربوطة بشاشة أو إجراء، وحالتها بصراحة: ' +
      '<b>' + c.live + ' شغالة محليًا</b> · <b>' + c.sim + ' محاكاة موسومة</b> · <b>' + c.backend + ' محتاجة backend</b>. ' +
      'المحلي يعني على هذا الجهاز؛ استلام الموظف على موبايله ومزامنة الأجهزة لسه backend.</p></div>';
    h += '<div class="qp-card"><div class="qp-row">' +
      '<input id="pcQ" class="qp-input" type="search" placeholder="ابحث برقم أو ميزة…" value="' + esc(ui.q) + '" aria-label="بحث في الميزات">' +
      '<select id="pcStatus" class="qp-input" aria-label="الحالة">' +
      ['all|كل الحالات', 'live|شغالة محليًا', 'sim|محاكاة موسومة', 'backend|محتاجة backend'].map(function (o) {
        var p = o.split('|'); return '<option value="' + p[0] + '"' + (ui.status === p[0] ? ' selected' : '') + '>' + p[1] + '</option>';
      }).join('') + '</select>' +
      '<select id="pcGroup" class="qp-input" aria-label="المجموعة"><option value="all">كل المجموعات</option>' +
      groups.map(function (g) { return '<option' + (ui.group === g ? ' selected' : '') + '>' + esc(g) + ' (' + c.groups[g] + ')</option>'; }).join('') +
      '</select></div><p class="qp-muted">ظاهر الآن ' + list.length + ' من 110</p></div>';
    var lastGroup = '';
    list.forEach(function (f) {
      if (f.group !== lastGroup) { lastGroup = f.group; h += '<h3 class="qp-group">' + esc(f.group) + '</h3>'; }
      h += '<div class="qp-card qp-feature"><span class="qp-num">' + f.n + '</span>' +
        '<div class="qp-grow"><b>' + esc(f.title) + '</b>' +
        '<div class="qp-muted">الشاشة/الإجراء: ' + esc(f.screen) + '</div></div>' +
        '<span class="qp-badge ' + STATUS[f.status].cls + '">' + esc(f.statusLabel) + '</span>' +
        '<button type="button" class="qp-btn" data-pc-go="' + esc(f.screen) + '">افتح</button></div>';
    });
    if (!list.length) h += '<div class="qp-card">مفيش ميزة مطابقة للبحث ده.</div>';
    return h + '</div>';
  }
  function rerender() {
    var el = typeof document !== 'undefined' && document.getElementById('powerCatalog');
    if (el) { el.outerHTML = view(); bind(); }
  }
  function bind() {
    var el = typeof document !== 'undefined' && document.getElementById('powerCatalog');
    if (!el || el.dataset.pcBound) return;
    el.dataset.pcBound = '1';
    el.addEventListener('input', function (e) {
      if (e.target.id === 'pcQ') { ui.q = e.target.value.trim(); var pos = e.target.selectionStart; rerender();
        var q = document.getElementById('pcQ'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (err) {} } }
    });
    el.addEventListener('change', function (e) {
      if (e.target.id === 'pcStatus') ui.status = e.target.value;
      if (e.target.id === 'pcGroup') ui.group = e.target.value.replace(/ \(\d+\)$/, '');
      rerender();
    });
    el.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-pc-go]');
      if (!b) return;
      var screen = b.getAttribute('data-pc-go');
      if (root.QShell && root.QShell.go) root.QShell.go(screen);
      else if (typeof location !== 'undefined') location.hash = screen;
    });
  }
  function register() {
    if (root.QShell && root.QShell.registerScreen) {
      root.QShell.registerScreen('power-catalog', {
        label: '110 ميزة', group: 'أدوات', icon: 'hub',
        render: function () { setTimeout(bind, 0); return view(); }
      });
      return true;
    }
    return false;
  }
  var api = { FEATURES: FEATURES, STATUS: STATUS, counts: counts, filtered: filtered, view: view, bind: bind, register: register, _ui: ui };
  root.QPowerCatalog = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document !== 'undefined') {
    if (!register()) document.addEventListener('DOMContentLoaded', register);
  }
})(typeof window !== 'undefined' ? window : globalThis);
