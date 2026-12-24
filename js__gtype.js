/* QARAR 2 — الشاشة العامة: بتبني واجهة النوع من تعريفه في types.js
   مفيش كود خاص بأي نوع هنا: المصطلحات، المراحل، البوابات، الحقول، الفواتير، الضمان،
   رسوم الزيارة، وخصم المنبع كلها من التعريف. المكوّنات (إثبات/وقت مراحل/ضمان/سداد/ضريبة) من QEngine و QMedia.
   التعريف بيترفض لو غلط (QTypes.invalid)، والشغلة بتتختوم بإصدار التعريف اللي اتفتحت عليه. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }
  /* مفتاح عدم ازدواج لكل محاولة إرسال واحدة (موجة 3): نفس المدخلات = نفس
     المفتاح، فإعادة النقر/إعادة المحاولة بعد نتيجة مش مؤكدة ترجع duplicate
     من QRetail بدل إشعار تاني. تغيير أي مدخل أو reset بعد نجاح = مفتاح
     جديد لمحاولة جديدة مقصودة. busy بيمنع إعادة الدخول أثناء التنفيذ،
     وdone بيقفل نفس المودال بعد نجاح (المحاولة الجديدة من فتح المودال تاني). */
  var attemptSeq = 0;
  function submitAttempt() {
    var a = { key: '', sig: '', busy: false, done: false };
    a.keyFor = function (sig) {
      if (!a.key || a.sig !== sig) {
        attemptSeq++;
        a.key = 'RET-' + Date.now().toString(36) + '-' + attemptSeq + '-' + Math.random().toString(36).slice(2, 10);
        a.sig = sig;
      }
      return a.key;
    };
    a.reset = function () { a.key = ''; a.sig = ''; };
    return a;
  }
  /* محاولة المرتجع من غير فاتورة بتعيش بره المودال (موجة 3): قفل المودال
     وفتحه وإدخال نفس البيانات بالحرف = نفس المفتاح، فالخلفية ترجع
     duplicate بنفس الإشعار بدل رصيد ومخزون مرتين (مفيش سقف كمية هنا
     يحمي زي مرتجع الفاتورة). أي تغيير في البيانات = محاولة جديدة
     مشروعة بمفتاح جديد — وده معناه إن مرتجعين بلا فاتورة متطابقين
     تمامًا ورا بعض لازم يختلفوا في حقل (السبب مثلًا) عشان التاني يعدّي،
     وهو تمن مقصود ضد التكرار الصامت. busy/done بس بيتصفروا عند الفتح. */
  var niAttempt = submitAttempt();
  /* محاولة مرتجع الفاتورة بتعيش بره المودال برضه: لو الإشعار اتسجل وخطوة
     لاحقة وقفت (ok:false استكمال/تحذير خزنة) وقفل المستخدم المودال وفتحه
     بنفس البيانات، نفس المفتاح بيكمل المعلّق duplicate بدل إشعار تاني.
     النجاح بيعمل reset للمفتاح، فمرتجع جديد مقصود بنفس البيانات بعد نجاح
     بياخد مفتاح جديد. busy/done بس بيتصفروا عند الفتح. */
  var retAttempt = submitAttempt();
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  /* مرتجعات معلّقة مهجورة (موجة 3): تنبيه صريح بعددها وزر استكمال لكل
     إشعار على شاشة النوع ذات الصلة. العرض قراءة بس — مفيش استكمال
     تلقائي صامت عند الفتح لأن الخطوة الناقصة ممكن تحرّك مخزون/رصيد/
     خزنة، فلازم فعل مستخدم واعٍ (نقر + تأكيد بيشرح الخطوات)، والنتيجة
     أو التحذير بيظهروا بصدق والمعلّق اللي لسه ناقص يفضل ظاهر بعد
     إعادة الرسم. الملخص من QRetail آمن (بلا idemKey) وكل قيمة هنا
     بتتهرب بـesc. شارة الشل «مرتجعات معلّقة: N» بتوجّه هنا
     (data-go=gtype:<typeId>)، فالتنبيه لازم يظهر في أي مسار عرض —
     بما فيه الرجوع المبكر (legacyView/بلا صلاحية عرض/تعريف مرفوض/
     QTypes مش محمّلة) — وإلا الشارة توجّه لشاشة بلا أزرار والمعلّق
     يفضل مخفي عمليًا. صفر معلّق = لا تنبيه ولا أي تغيير في المسارات.
     قرار الصلاحية (موثّق): الاستكمال بيحرّك مخزون/رصيد/خزنة، ومفيش
     صلاحية مرتجعات مستقلة في QSec (لا PERMS ولا TYPE_CAPS)، والشاشة
     الطبيعية أصلًا حاطة الزر ورا canType(type,'view') — فبنفس الحد:
     اللي له عرض النوع يشوف الملخص والزر ويستكمل بتأكيد، واللي مالوش
     يشوف العدد بس ورسالة عربية صريحة إن الاستكمال محتاج دورًا له
     صلاحية عرض النوع (المالك يفتحها من «الأمان والصلاحيات»)، من غير
     أرقام إشعارات ولا مبالغ ولا فواتير ومن غير إخفاء صامت. النقر
     القسري على زر مزروع/دور اتغير بعد العرض بيترفض صراحة في المعالج
     نفسه بلا أي أثر. غياب QSec/canType = مفيش نظام صلاحيات محمّل،
     زي باقي الشاشة (السعر/التكلفة بيظهروا) فالزر يظهر. */
  var pendingCtx = '';   /* نوع آخر عرض: هدف إعادة الرسم بعد الاستكمال */
  var acctReset = false; /* بعد qarar:account: العرض الجاي من profile الحالي بس */
  function pendingReturnsList() {
    try {
      return (window.QRetail && window.QRetail.pendingReturns) ? window.QRetail.pendingReturns() : [];
    } catch (e) { return []; }
  }
  function pendingCanResume(typeId) {
    try {
      if (!window.QSec || !window.QSec.canType) return true;
      return !!window.QSec.canType(typeId || '', 'view');
    } catch (e) { return false; }
  }
  function pendingReturnsHtml(typeId) {
    var tid = typeId || current || '';
    if (tid) pendingCtx = tid;
    var list = pendingReturnsList();
    if (!list.length) return '';
    if (!pendingCanResume(tid)) {
      var tname = '';
      try { tname = (window.QTypes && window.QTypes.types[tid] && window.QTypes.types[tid].name) || ''; } catch (e) {}
      return '<div class="qm-note warn" data-pending-returns="' + fmt(list.length) +
        '" data-pending-blocked="permission" style="margin-bottom:12px"><b>⚠ مرتجعات معلّقة ما اكتملتش: ' +
        fmt(list.length) + ' إشعار</b><div style="margin-top:4px">' +
        'الاستكمال بيكمّل خطوات ناقصة ممكن تحرّك مخزون/رصيد/خزنة، فمحتاج دورًا له صلاحية عرض ' +
        (tname ? 'نوع «' + esc(tname) + '»' : 'نوع المحل') + ' — ودورك الحالي مالوش الصلاحية دي، ' +
        'فعشان كده مش ظاهر هنا غير العدد (لا أرقام إشعارات ولا مبالغ). ' +
        'اطلب من المالك يفتح صلاحية عرض النوع لدورك من «الأمان والصلاحيات» ← «صلاحيات الأنواع»، ' +
        'أو خلي دورًا له الصلاحية يستكملها. المعلّق مش هيتكمل لوحده ومش هيختفي لحد ما يكتمل.</div></div>';
    }
    return '<div class="qm-note warn" data-pending-returns="' + fmt(list.length) +
      '" style="margin-bottom:12px"><b>⚠ مرتجعات معلّقة ما اكتملتش: ' + fmt(list.length) +
      ' إشعار</b><div style="margin-top:4px">دي إشعارات اتسجلت وخطوة لاحقة وقفت (قفل/انهيار/خزنة). ' +
      'مش هتتكمل لوحدها — راجع كل إشعار واضغط «استكمل المعلّق» بنفسك؛ الاستكمال بيكمل الخطوات الناقصة بس، ' +
      'من غير إشعار جديد ومن غير تكرار أي خطوة منجزة.</div>' +
      list.map(function (p) {
        return '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">' +
          '<span>' + esc(p.summary) +
          (p.invoiceNo ? ' · على فاتورة ' + esc(p.invoiceNo) : '') +
          (p.refundTotal ? ' · إجمالي المرتجع ' + money(p.refundTotal) : '') + '</span>' +
          '<button class="btn sm primary" data-gret-resume="' + esc(p.creditNote) +
          '" data-gret-steps="' + esc((p.pendingSteps || []).join('، ')) +
          '" data-gret-treasury="' + esc(p.treasuryPendingAmount || 0) +
          '">استكمل المعلّق ' + esc(p.creditNote) + '</button></div>';
      }).join('') + '</div>';
  }
  function bindPendingReturns(scope) {
    var root = scope || document;
    if (!root || !root.querySelectorAll) return;
    root.querySelectorAll('[data-gret-resume]').forEach(function (b) {
      b.onclick = function () {
        if (b.disabled) return;
        /* قفل فعلي داخل المعالج: زر مزروع قسرًا أو دور فقد صلاحية
           العرض بعد الرسم = رفض عربي صريح وصفر استكمال/أثر */
        if (!pendingCanResume(pendingCtx || current || '')) {
          alert('الاستكمال مقفول على دورك: محتاج دورًا له صلاحية عرض نوع المحل (المالك يفتحها من «الأمان والصلاحيات» ← «صلاحيات الأنواع»).\n' +
            'ما اتعملش أي أثر — الإشعار لسه معلّق ومش هيختفي لحد ما دور له الصلاحية يستكمله.');
          return;
        }
        var cn = b.getAttribute('data-gret-resume');
        var steps = b.getAttribute('data-gret-steps') || '';
        var treasury = num(b.getAttribute('data-gret-treasury'));
        var ask = 'استكمال الإشعار المعلّق ' + cn + '؟\nالخطوات الناقصة: ' + steps +
          (treasury > 0 ? '\nمنها حركة خزنة معلّقة ' + Math.round(treasury) + ' ج هتتسجل في الدرج.' : '') +
          '\nالاستكمال بيكمل الناقص بس — مفيش إشعار جديد ومفيش تكرار لخطوة منجزة.';
        if (typeof confirm === 'function' && !confirm(ask)) return;
        b.disabled = true;
        var r;
        try {
          r = (window.QRetail && window.QRetail.resumePendingReturn)
            ? window.QRetail.resumePendingReturn(cn)
            : { ok: false, msg: 'QRetail مش محمّلة — الاستكمال ما اتنفذش والإشعار لسه معلّق.' };
        } catch (e) {
          r = { ok: false, msg: 'الاستكمال وقع (' + String((e && e.message) || e) + ') — الإشعار لسه معلّق وهيظهر تاني.' };
        } finally { b.disabled = false; }
        if (!r.ok) {
          alert('ما اكتملش استكمال الإشعار ' + cn + ':\n' + (r.msg || 'خطأ غير معروف') +
            '\nالإشعار لسه معلّق ومش هيختفي — صلّح السبب واضغط الاستكمال تاني.');
        } else if (r.stillPending || (r.treasuryPending && r.treasuryPending.length) || r.warning) {
          alert('اتحاول استكمال الإشعار ' + cn + ' لكنه لسه معلّق:\n' + (r.msg || r.warning || '') +
            '\nهيضل ظاهر في تنبيه المرتجعات المعلّقة لحد ما يكتمل.');
        } else {
          alert(r.msg || ('اكتملت الخطوات المعلّقة للإشعار ' + cn + ' من غير إشعار جديد.'));
        }
        /* إعادة رسم نفس سياق العرض اللي الزر ظهر فيه (ممكن يكون مسار
           رجوع مبكر current ما اتحدّثش فيه) عشان المعلّق الباقي يفضل باين */
        var backTo = pendingCtx || current || '';
        if (window.__qarar2 && window.__qarar2.go) window.__qarar2.go(backTo ? 'gtype:' + backTo : 'gtype');
      };
    });
  }
  /* مخزن موحّد لكل الأنواع: مفتاح واحد فيه خريطة بالمعرّف */
  var UKEY = 'gtypes';
  function all() { var a = null; try { a = window.QStore.kv(UKEY); } catch (e) {} return a || {}; }
  function load(typeId) {
    var a = all(), p = a[typeId];
    /* نوع اترحّل من مفتاحه القديم: محتواه محفوظ زي ما هو، وشاشته الخاصة هي اللي بتعرضه */
    if (p && p.legacy) return { jobs: [], parts: [], seeded: true, legacyView: true, legacyFrom: p.from || typeId };
    if (!p) { try { p = window.QStore.kv('gtype.' + typeId); } catch (e) {} }   /* ترحيل المفتاح القديم */
    p = p || {}; p.jobs = p.jobs || []; p.parts = p.parts || []; p.seeded = p.seeded || false;
    return p;
  }
  function save(typeId, p) {
    var a = all();
    if (a[typeId] && a[typeId].legacy) return p;   /* ممنوع نكتب فوق محتوى نوع مترحّل */
    a[typeId] = p;
    try { window.QStore.setKv(UKEY, a); } catch (e) {}
    return p;
  }

  /* الحساب كله من أساس الفواتير في التعريف */
  function total(def, j) {
    var b = def.billing || {};
    if (b.composite && b.composite.length) {
      /* أساس مركب: كل مكوّن بيتجمع من مصدره (زيارة + قطعة، كيلو + مصنعية) */
      return b.composite.reduce(function (a, c) {
        if (c === 'visit') return a + num(j.visitFee != null ? j.visitFee : def.visitFee);
        if (c === 'labor') return a + num(j.labor);
        if (c === 'parts') return a + (j.parts || []).reduce(function (x, l) { return x + num(l.price) * num(l.qty); }, 0);
        if (c === 'points') return a + (j.points || []).reduce(function (x, pt) { return x + num(pt.qty) * num(pt.price); }, 0);
        if (c === 'qty') return a + (j.boq || []).reduce(function (x, q) { return x + num(q.done) * num(q.price); }, 0);
        if (c === 'days') return a + num(j.days) * num(j.dayRate || (j.custom || {}).dayRate);
        if (c === 'transport') return a + num(j.transport != null ? j.transport : (def.rental && def.rental.transportFee));
        if (c === 'damage') return a + num(j.damageValue || (j.custom || {}).damageValue);
        if (c === 'subscription') return a + num(j.custom && j.custom.months) * num(j.custom && j.custom.monthlyFee);
        if (c === 'accrual') {
          /* الاشتراك بيستحق بالوقت: الشهور اللي عدّت من بداية العقد، بحد أقصى مدة العقد */
          var ac = def.accrual || {}, totalM = num((j.custom || {})[ac.monthsField || 'months']);
          var fee = num((j.custom || {})[ac.feeField || 'monthlyFee']);
          var start = (j.custom || {})[ac.startField || 'startDate'];
          var elapsed = totalM;
          if (start) {
            var m0 = new Date(start), now = new Date();
            elapsed = (now.getFullYear() - m0.getFullYear()) * 12 + (now.getMonth() - m0.getMonth());
            if (now.getDate() >= m0.getDate()) elapsed += 1;
            elapsed = Math.max(0, Math.min(totalM, elapsed));
          }
          return a + elapsed * fee;
        }
        return a;
      }, 0);
    }
    var t = num(j.labor);
    if (def.billing.points) t += (j.points || []).reduce(function (a, p) { return a + num(p.qty) * num(p.price); }, 0);
    t += (j.parts || []).reduce(function (a, l) { return a + num(l.price) * num(l.qty); }, 0);
    if (def.billing.qtyExecuted) t += (j.boq || []).reduce(function (a, b) { return a + num(b.done) * num(b.price); }, 0);
    if (j.noWork) t = num(j.visitFee);
    return t;
  }
  /* التكلفة من مصادرها في التعريف — مفيش افتراضات من الشاشة */
  function cost(def, j) {
    var c = def.cost || {}, t = 0;
    var mat = (j.parts || []).reduce(function (a, l) { return a + num(l.cost) * num(l.qty); }, 0);
    if (c.material) { t += mat; t += mat * num(c.wastePct || 0) / 100; }
    if (c.hoursPerStage || c.labor) {
      var labor = num(j.hours) * num(j.hourRate || 60);
      t += labor;
      if (c.consumablesPctOfLabor) t += labor * num(c.consumablesPctOfLabor) / 100;
    }
    if (c.outwork) t += num(j.outwork);
    /* مصادر تكلفة من التعريف: إهلاك/تكلفة يوم، صيانة بعد الرجوع، نقل خارجي */
    /* الهالك: خامة اتقصت فعلاً — كمية × تكلفة المتر */
    if (j.custom && num(j.custom.scrapQty)) t += num(j.custom.scrapQty) * num(j.custom.scrapRate);
    (c.costInputs || []).forEach(function (ci) {
      if (ci.key === 'dayCost') t += num(j.days) * num((j.costs || {})[ci.key]);
      else t += num((j.costs || {})[ci.key]);
    });
    return t;
  }
  function inv(def, j) {
    return window.QEngine ? window.QEngine.invoice(total(def, j), { type: def.whType || 'خدمة', customer: j.client }) : { subtotal: total(def, j), vat: 0, gross: total(def, j), wh: 0, net: total(def, j), enabled: false };
  }

  /* ===== ختم إصدار التعريف على الشغلة ===== */
  function stamp(def) {
    return { id: def.id, no: def.no, name: def.name, version: window.QTypes.version(def.id), at: new Date().toISOString(),
      stages: (def.stages || []).slice(), terms: def.terms || {}, warranty: def.warranty || null,
      fields: (def.fields || []).map(function (f) { return f.key; }) };
  }
  function stampState(def, j) {
    if (!j.def || !j.def.version) return 'none';
    return (j.def.version === window.QTypes.version(def.id)) ? 'same' : 'moved';
  }
  function stampChip(def, j) {
    var st = stampState(def, j);
    if (st === 'none') return '<button class="tag warn" data-gdef="' + esc(j.id) + '" style="margin-top:4px;cursor:pointer">نسخة تعريف غير مختومة</button>';
    if (st === 'moved') return '<button class="tag bad" data-gdef="' + esc(j.id) + '" style="margin-top:4px;cursor:pointer">تعريف اتغير — ' + esc(j.def.version) + '</button>';
    return '<button class="tag" data-gdef="' + esc(j.id) + '" style="margin-top:4px;cursor:pointer">تعريف ' + esc(j.def.version) + '</button>';
  }
  function diffText(def, j) {
    if (!j.def) return '';
    var oldSt = j.def.stages || [], newSt = def.stages || [];
    var added = newSt.filter(function (s) { return oldSt.indexOf(s) < 0; });
    var removed = oldSt.filter(function (s) { return newSt.indexOf(s) < 0; });
    var oldF = j.def.fields || [], newF = (def.fields || []).map(function (f) { return f.key; });
    var fAdd = newF.filter(function (k) { return oldF.indexOf(k) < 0; });
    var fRem = oldF.filter(function (k) { return newF.indexOf(k) < 0; });
    var out = [];
    if (added.length) out.push('مراحل اتضافت: ' + added.join('، '));
    if (removed.length) out.push('مراحل اتشالت: ' + removed.join('، '));
    if (fAdd.length) out.push('حقول اتضافت: ' + fAdd.join('، '));
    if (fRem.length) out.push('حقول اتشالت: ' + fRem.join('، '));
    if (!out.length) out.push('مفيش فرق في المراحل أو الحقول — الاختلاف في البوابات أو الشروط أو النسب.');
    return out.join(' — ');
  }

  /* بوابة نسخ الإيصال/رسالة العميل (موجة 3، نفس سياسة reports-center/
     payments-pro): بيانات وهمية/demo (علم demo في المستند أو الشغلة،
     صنف موسوم demo، QTestData.active، بذرة quickstart) أو تالفة/
     corrupt (علم corrupt أو QD.load نفسه بيقع) = قفل فعلي داخل معالج
     النسخ ضد النقر القسري، سبب عربي يسمي الحالة، وصفر clipboard/
     فتح واتساب. «ناقص للحكم» (QDataGate.canJudge=false) لوحده ما
     يقفلش: ده إيصال سجل فعلي مسجل، مش توصية — من QDataGate بنقرا
     isDemo/isCorrupt بس. غياب QD/QTestData (ترتيب تحميل) مش دليل
     وهمي/تالف فما يقفلش لوحده. ده مخرج النسخ/المشاركة الوحيد في
     gtype (لا print/share/download/Blob/window.open هنا)؛ عرض النص
     داخل المودال قراءة داخلية، والقفل على النسخ للعميل. */
  function receiptGate(job) {
    var demo = !!(job && job.demo === true), corrupt = false, d = null;
    try { if (window.QTestData && window.QTestData.active && window.QTestData.active()) demo = true; } catch (e) {}
    try {
      d = (window.QD && window.QD.load) ? window.QD.load() : null;
      if (d) {
        if (d.demo === true) demo = true;
        if (d.corrupt === true) corrupt = true;
        if (!demo && Array.isArray(d.items)) {
          demo = d.items.some(function (x) { return x && x.demo === true; });
        }
      }
    } catch (e2) { corrupt = true; }
    if (!demo) {
      try {
        var made = (window.QStore && window.QStore.kv) ? window.QStore.kv('quickstart.demo') : null;
        if (made && Array.isArray(made.items) && made.items.length) demo = true;
      } catch (e3) {}
    }
    if (window.QDataGate && window.QDataGate.evaluate) {
      try {
        var g = window.QDataGate.evaluate(d || undefined);
        if (g) {
          if (g.isCorrupt === true) corrupt = true;
          if (g.isDemo === true) demo = true;
          /* g.canJudge متعمدًا بره القفل — سجل فعلي يتنسخ */
        }
      } catch (e4) {}
    }
    if (corrupt) return { ok: false, reason: 'corrupt',
      msg: 'النسخ مقفول: بيانات المحل تالفة ومش مقروءة سليم، فمش هننسخ إيصال بأرقام مش موثوقة لعميل. صلّح البيانات أو استرجع نسخة سليمة الأول.' };
    if (demo) return { ok: false, reason: 'demo',
      msg: 'النسخ مقفول: دي بيانات وهمية/تجريبية مش شغل محلك الحقيقي، فمش هننسخها كإيصال لعميل. امسح التجريبي وادخل أرقامك الحقيقية الأول.' };
    return { ok: true, reason: '', msg: '' };
  }
  /* إيصال ورسالة واتساب من التعريف: مفيش رقم أو شرط نوعي مكتوب في الكود */
  function receiptText(def, j) {
    var I = inv(def, j), L = [];
    L.push(def.name + ' — ' + (def.terms.job || 'شغلة') + (j.kind ? ' (' + j.kind + ')' : ''));
    if (j.client) L.push((def.terms.client || 'عميل') + ': ' + j.client);
    L.push('المرحلة: ' + j.stage);
    L.push('الإجمالي: ' + Math.round(total(def, j)) + ' ج');
    if (I.enabled) {
      L.push('قبل الضريبة: ' + Math.round(I.subtotal) + ' ج');
      L.push('الضريبة: ' + Math.round(I.vat) + ' ج');
      L.push('خصم المنبع (' + (def.whType || 'خدمة') + '): ' + Math.round(I.wh) + ' ج');
      L.push('الصافي: ' + Math.round(I.net) + ' ج');
    }
    L.push('المدفوع: ' + Math.round(num(j.paid)) + ' ج — الباقي: ' + Math.round(Math.max(0, I.gross - num(j.paid))) + ' ج');
    if (def.rental) {
      L.push('المدة: ' + num(j.days) + ' يوم × ' + Math.round(num(j.dayRate || (j.custom || {}).dayRate)) + ' ج');
      if (num(j.transport || (def.rental && def.rental.transportFee))) L.push('نقل رايح جاي: ' + Math.round(num(j.transport || def.rental.transportFee)) + ' ج');
      if (j.rentalAsset && j.rentalAsset.serial) L.push('المعدة: ' + j.rentalAsset.serial + (j.rentalAsset.kind ? ' — ' + j.rentalAsset.kind : ''));
      var bal = window.QDeposit ? window.QDeposit.balanceOfJob(j.id) : 0;
      if (bal > 0.001) L.push('تأمين محجوز: ' + Math.round(bal) + ' ج (التزام — مش إيراد، بيترد بعد الرجوع)');
      if (def.obligation) L.push('التزام: ' + def.obligation);
    }
    if (def.warranty) L.push('الضمان: ' + def.warranty.months + ' شهر من «' + def.warranty.from + '»' + (def.warranty.scope ? ' — ' + def.warranty.scope : ''));
    if (j.noWork && def.visitFee) L.push('رسوم زيارة: ' + Math.round(def.visitFee) + ' ج');
    L.push('قرار — ' + (window.QAr ? window.QAr.date(new Date()) : ''));
    return L.join('\n');
  }

  var current = 'najara';
  /* نوع المحل من profile الحساب الحالي بس (قراءة، صفر كتابة) */
  function profileTypeId() {
    try {
      var d = (window.QD && window.QD.load) ? window.QD.load() : null;
      var id = d && d.profile && d.profile.typeId;
      return (typeof id === 'string' && /^[a-z0-9_-]+$/i.test(id)) ? id : '';
    } catch (e) { return ''; }
  }
  /* تبديل حساب (qarar:account): window.__gtype وسياق النوع/المسودة
     ممكن يكونوا من الحساب السابق والمسار الحالي gtype، فإعادة رسم
     الشل كانت هتعرض بيانات B بسياق نوع A. بنصفّر ذاكرة الوحدة بس —
     صفر كتابة تخزين — والعرض الجاي بيبني السياق من profile الحساب
     الحالي فقط (acctReset في view)، أو من توجيه صريح gtype:<typeId>
     جه بعد التبديل. محاولات المرتجع (مفتاح+توقيع بيانات A) بتتصفّر
     عشان ما تتسربش لمحاولة تحت B. */
  function resetAccountContext() {
    try { window.__gtype = ''; } catch (e) {}
    current = '';
    pendingCtx = '';
    acctReset = true;
    [niAttempt, retAttempt].forEach(function (a) { a.reset(); a.busy = false; a.done = false; });
  }
  try {
    if (window.addEventListener) window.addEventListener('qarar:account', resetAccountContext);
  } catch (e) {}
  function invalidScreen(T, bad, pendingHtml) {
    var rows = bad.map(function (b) {
      return '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>' + esc(b.name) + ' <span style="font-size:11px;color:var(--text-3)">' + esc(b.id) + '</span></h2>' +
        '<div class="spacer"></div><span class="tag bad">مرفوض</span></div>' +
        '<div style="padding:12px 16px;font-size:12.5px;color:var(--danger-text)">' +
        b.errors.map(function (e) { return '• ' + esc(e); }).join('<br>') + '</div></div>';
    }).join('');
    return '<div class="page-head"><div><h1>التعريفات مرفوضة</h1>' +
      '<div class="desc">التعريف بيتفحص قبل ما يفتح: لو فيه مرحلة أو بوابة أو حقل مش متسق، بيترفض برسالة — مش بيسيب شاشة سلوكها غريب.</div></div></div>' +
      (pendingHtml || '') +
      (rows || '<div class="qm-note">مفيش تعريفات محمّلة.</div>');
  }

  function view(which) {
    if (!which && window.__gtype) which = window.__gtype;
    var T = window.QTypes;
    /* بعد تبديل حساب: السياق من profile الحالي فقط، مش من current
       السابق (اتصفّر في resetAccountContext) ولا من __gtype قديم.
       توجيه صريح بعد التبديل (which) بيغلب، وبيستهلك علم التصفير. */
    var want = which || (acctReset ? profileTypeId() : '') || current || 'najara';
    acctReset = false;
    pendingCtx = want;
    /* أي رجوع مبكر تحت بيعدّي على pendingReturnsHtml(want/def.id):
       شارة الشل ما توجّهش لشاشة بلا تنبيه/زر أو رسالة صلاحية صريحة.
       صفر معلّق = '' فالمسارات الحالية زي ما هي بالحرف. */
    if (!T) return '<div class="page-head"><h1>الشاشة العامة</h1><div class="desc">ملف تعريف الأنواع مش محمّل.</div></div>' +
      pendingReturnsHtml(want);
    var bad = T.invalid();
    if (T.types[want] && !T.check(want).ok) {
      var c = T.check(want);
      return invalidScreen(T, [{ id: want, name: T.types[want].name || want, errors: c.errors }],
        pendingReturnsHtml(want));
    }
    var def = T.get(want) || T.get('najara') || null;
    if (!def) return invalidScreen(T, bad, pendingReturnsHtml(want));
    current = def.id;
    pendingCtx = def.id;
    if (window.QSec) window.QSec.ensureTypes(T.list());
    if (window.QSec && !window.QSec.canType(def.id, 'view')) {
      return '<div class="page-head"><div><h1>' + esc(def.name) + '</h1><div class="desc">النوع ده مقفول على دورك.</div></div></div>' +
        pendingReturnsHtml(def.id) +
        '<div class="panel"><div style="padding:22px;font-size:13px;color:var(--text-2)">' +
        'الصلاحية على نوع «' + esc(def.name) + '» مش مفتوحة لدورك. المالك يقدر يفتحها من «الأمان والصلاحيات» ← «صلاحيات الأنواع». ' +
        'الأنواع الجديدة بتدخل مقفولة افتراضياً، والمالك هو اللي يوسّعها.</div></div>';
    }
    var priceOk = !(window.QSec && !window.QSec.canType(def.id, 'price'));
    var costOk = !(window.QSec && !window.QSec.canType(def.id, 'cost'));
    var pv = function (v) { return priceOk ? v : '•••'; };
    var cv = function (v) { return costOk ? v : '•••'; };
    var inherit = false;
    try { inherit = !!(window.QSec && (window.QSec.typeMatrix([def.id])[0] || {}).inherited); } catch (e) {}
    var p = load(def.id);
    if (p.legacyView) {
      /* صلاحية العرض عدّت فوق، فالتنبيه كامل بأزرار الاستكمال الواعية
         حتى لو شاشة النوع التفصيلية لسه خاصة — المعلّق ما يختفيش */
      return '<div class="page-head"><div><h1>' + esc(def.name) + '</h1><div class="desc">النوع ده لسه بشاشته الخاصة — بياناته بقت في المخزن الموحّد.</div></div></div>' +
        pendingReturnsHtml(def.id) +
        '<div class="panel"><div style="padding:22px;font-size:13px;color:var(--text-2)">' +
        'شغل «' + esc(def.name) + '» اترحّل للمخزن الموحّد، بس شاشته التفصيلية لسه شغالة على شكل بياناته الأصلي. ' +
        'افتح الشاشة من القائمة: <b>' + esc(def.name) + '</b>. الشاشة العامة بتاخد النوع ده بعد ما شكل بياناته يتوحّد.</div></div>';
    }
    var me = window.QSec ? window.QSec.me() : { role: 'owner', name: '' };
    var isTech = me.role === 'technician';
    if (isTech) {
      /* الفني بيشوف شغلاته المسندة بس (والمش مسندة، عشان الشغل مايضيعش) */
      p.jobs = p.jobs.filter(function (j) { return !j.assignedTo || j.assignedTo.name === me.name; });
    }
    var openJobs = p.jobs.filter(function (j) { return j.stage !== def.stages[def.stages.length - 1]; });

    var typeOpts = T.list().map(function (k) { var d = T.get(k); return '<option value="' + k + '"' + (k === def.id ? ' selected' : '') + '>' + d.no + ' — ' + d.name + '</option>'; }).join('');

    var rows = p.jobs.map(function (j) {
      var idx = def.stages.indexOf(j.stage);
      var next = idx >= 0 && idx < def.stages.length - 1 ? def.stages[idx + 1] : null;
      var I = inv(def, j);
      return '<tr><td><b>' + esc(j.kind || j.name || '—') + '</b><div style="font-size:11px;color:var(--text-3)">' + esc(j.client || '') + '</div></td>' +
        '<td style="min-width:118px"><span class="tag ' + (j.stage === def.stages[def.stages.length - 1] ? 'ok' : '') + '" style="white-space:nowrap">' + esc(j.stage) + '</span>' + stampChip(def, j) +
        (j.side ? '<div><span class="tag bad">' + esc(j.side.label) + '</span></div>' : '') +
        (j.rentalAsset ? '<div style="font-size:10.5px;color:var(--text-3)">معدة: ' + esc(j.rentalAsset.serial) + '</div>' : '') +
        (function () { var bal = window.QDeposit ? window.QDeposit.balanceOfJob(j.id) : 0; return bal > 0.001 ? '<div style="font-size:10.5px;color:var(--warning-text)">تأمين محجوز: ' + money(bal) + '</div>' : ''; })() +
        '<div style="font-size:10.5px;color:var(--text-3)">' + (j.assignedTo && j.assignedTo.name ? 'مسندة لـ ' + esc(j.assignedTo.name) : 'غير مسندة لفني') + '</div>' +
        (j.approved ? '<div style="font-size:10.5px;color:var(--success-text)">معتمد ' + money(j.approvedTotal || total(def, j)) + '</div>' : '<div style="font-size:10.5px;color:var(--warning-text)">سعر غير معتمد</div>') + '</td>' +
        '<td class="num">' + pv(money(total(def, j))) + (I.enabled && priceOk ? '<div style="font-size:10.5px;color:var(--text-3)">فاتورة ' + money(I.gross) + '</div>' : '') + '</td>' +
        '<td class="num">' + cv(money(cost(def, j))) + '</td>' +
        '<td class="num" style="color:' + (costOk ? (total(def, j) - cost(def, j) >= 0 ? 'var(--success-text)' : 'var(--danger-text)') : 'var(--text-2)') + '">' + cv(money(total(def, j) - cost(def, j))) + '</td>' +
        '<td class="num">' + pv(money(Math.max(0, I.gross - num(j.paid)))) + '</td>' +
        '<td style="width:1%"><div style="display:flex;flex-wrap:wrap;gap:4px;justify-content:flex-start;max-width:290px">' +
        '<button class="btn sm ghost" data-gproof="' + esc(j.id) + '">إثبات</button> ' +
        '<button class="btn sm ghost" data-gtime="' + esc(j.id) + '">وقت المراحل</button> ' +
        (isTech ? '' : '<button class="btn sm ghost" data-gpay="' + esc(j.id) + '">تحصيل</button> ') +
        (isTech ? '' : '<button class="btn sm ghost" data-gassign="' + esc(j.id) + '">إسناد</button> ') +
        '<button class="btn sm ghost" data-grcp="' + esc(j.id) + '">إيصال</button> ' +
        ((def.sideStates && def.sideStates.length) ? '<button class="btn sm ghost" data-gside="' + esc(j.id) + '">حالة</button> ' : '') +
        ((def.ownScreen) ? '' : (((def.billing && (def.billing.composite || []).indexOf('parts') > -1) || (def.cost && def.cost.material)) ? '<button class="btn sm ghost" data-glines="' + esc(j.id) + '">بنود</button> ' : '')) +
        ((def.billing && (def.billing.composite || []).indexOf('qty') > -1) ? '<button class="btn sm ghost" data-gboq="' + esc(j.id) + '">بنود منفذة</button> ' : '') +
        ((def.quotes && def.quotes.enabled) ? '<button class="btn sm ghost" data-gquote="' + esc(j.id) + '">عرض سعر</button> ' : '') +
        ((function () { var g = def.gates || {}, need = false; Object.keys(g).forEach(function (k) { if ((g[k] || {}).requires === 'priceApproved') need = true; }); return need; })() ? '<button class="btn sm ghost" data-gappr="' + esc(j.id) + '">' + (j.approved ? 'معتمد' : 'اعتماد') + '</button> ' : '') +
        ((def.reservations && def.reservations.enabled) ? '<button class="btn sm ghost" data-gres="' + esc(j.id) + '">حجز خامة</button> ' : '') +
        ((def.retail && def.retail.enabled) ? '<button class="btn sm ghost" data-gret="' + esc(j.id) + '">مرتجع</button> ' : '') +
        (((def.cost && def.cost.costInputs) || []).length ? '<button class="btn sm ghost" data-gcost="' + esc(j.id) + '">تكاليف</button> ' : '') +
        (def.rental ? '<button class="btn sm ghost" data-gasset="' + esc(j.id) + '">معدة</button> ' : '') +
        (def.rental ? '<button class="btn sm ghost" data-gdep="' + esc(j.id) + '">تأمين</button> ' : '') +
        ((def.tests && def.tests.length) ? '<button class="btn sm ghost" data-gtest="' + esc(j.id) + '">فحص</button> ' : '') +
        (def.rental ? '<button class="btn sm ghost" data-gext="' + esc(j.id) + '">تمديد</button> ' : '') +
        (next ? '<button class="btn sm primary" data-gnext="' + esc(j.id) + '">' + esc(next) + '</button>' : '') +
        '</div></td></tr>';
    }).join('') || '<tr><td colspan="7" style="padding:16px;color:var(--text-2)">مفيش ' + esc(def.terms.jobPlural) + ' — ضيف أول واحدة من تحت.</td></tr>';

    /* الحقول الخاصة من التعريف */
    var fields = (def.fields || []).map(function (f) {
      var wrap = function (inner) {
        var show = f.showIf ? ' data-showif="' + esc(f.showIf.key) + '" data-showval="' + esc(f.showIf.equals != null ? f.showIf.equals : '1') + '" style="display:none"' : '';
        return '<label' + show + '><div class="fl">' + esc(f.label) + (f.required ? ' *' : '') + '</div>' + inner + '</label>';
      };
      if (f.type === 'select') return wrap('<select class="input" id="g_' + f.key + '">' + f.options.map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>');
      if (f.type === 'date') return wrap('<input class="input" id="g_' + f.key + '" placeholder="مثال: 17 ديسمبر 2026" inputmode="text">');
      if (f.type === 'multiselect') return wrap('<select class="input" id="g_' + f.key + '" multiple size="' + Math.min(4, (f.options || []).length || 2) + '">' + (f.options || []).map(function (o) { return '<option>' + esc(o) + '</option>'; }).join('') + '</select>');
      if (f.type === 'checkbox') return wrap('<input type="checkbox" id="g_' + f.key + '" style="width:18px;height:18px;accent-color:var(--primary)">');
      if (f.type === 'computed') return wrap('<input class="input num" id="g_' + f.key + '" readonly data-formula="' + esc(f.formula || '') + '" placeholder="بيتحسب لوحده">');
      return wrap('<input class="input" id="g_' + f.key + '">');
    }).join('');

    var actBanner = (inherit && (!window.QSec || window.QSec.can('settings'))) ?
      '<div class="qm-note warn" style="margin-bottom:12px;display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
      '<span>النوع ده لسه مش مفعّل مالياً لأي دور — مدير الفرع بيشوف سعر البيع بس، من غير تكلفة ولا هامش ولا تصدير.</span>' +
      '<button class="btn sm primary" data-gact="1">فعّله لمدير الفرع</button></div>' : '';
    var banner = bad.length ? '<div class="qm-note bad" style="margin-bottom:12px">' + fmt(bad.length) + ' تعريف مرفوض ومش ظاهر في القائمة: ' +
      bad.map(function (b) { return esc(b.name) + ' (' + esc(b.errors[0]) + ')'; }).join(' · ') + '</div>' : '';

    return '<div class="page-head"><div><h1>' + esc(def.name) + ' <span style="font-size:12px;color:var(--text-3)">شاشة من التعريف · إصدار ' + esc(T.version(def.id)) + '</span></h1>' +
      '<div class="desc">كل حاجة في الشاشة دي جاية من تعريف النوع: ' + esc(def.terms.job) + ' بمراحله (' + def.stages.join(' ← ') + ')، بوابات الانتقال، أساس الفواتير، والضمان ' + (def.warranty ? def.warranty.months + ' شهر من «' + def.warranty.from + '»' : '—') + '.</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center"><select class="input" id="gType" style="width:190px">' + typeOpts + '</select>' +
      '<span class="chip">' + fmt(openJobs.length) + ' مفتوح</span>' +
      ((def.retail && def.retail.enabled) ? '<button class="btn sm ghost" id="gShift">وردية وجرد</button>' : '') +
      ((def.reports && def.reports.length) ? '<button class="btn sm ghost" id="gRep">التقارير</button>' : '') +
      (window.QExpenses ? '<button class="btn sm ghost" data-exp="1">مصاريف</button>' : '') +
      ((def.food && def.food.enabled) ? '<button class="btn sm ghost" id="gFood">صلاحية وإنتاج وهالك</button>' : '') +
      ((def.clinic && def.clinic.enabled) ? '<button class="btn sm ghost" id="gClinic">المواعيد والملف والتأمين</button>' : '') +
      (window.QPanels ? window.QPanels.buttons(def).map(function (b) {
        return '<button class="btn sm ghost" data-cap="' + esc(b.key) + '">' + esc(b.label) + '</button>';
      }).join('') : '') + '</div></div>' +
      actBanner + banner + pendingReturnsHtml() +
      '<div class="kpis top" style="display:flex;flex-wrap:wrap;gap:12px">' +
      '<div class="kpi" style="flex:1 1 200px"><div class="kpi-t">قيمة المفتوح</div><div class="kpi-v">' + pv(money(openJobs.reduce(function (a, j) { return a + total(def, j); }, 0))) + '</div><div class="kpi-d">بسعر البيع</div></div>' +
      '<div class="kpi" style="flex:1 1 200px"><div class="kpi-t">مستحق على العملاء</div><div class="kpi-v">' + pv(money(openJobs.reduce(function (a, j) { return a + Math.max(0, inv(def, j).gross - num(j.paid)); }, 0))) + '</div><div class="kpi-d">بعد التحصيل</div></div>' +
      '<div class="kpi" style="flex:1 1 200px"><div class="kpi-t">رسوم زيارة</div><div class="kpi-v">' + money(def.visitFee || 0) + '</div><div class="kpi-d">لو مفيش شغل</div></div>' +
      '<div class="kpi" style="flex:1 1 200px"><div class="kpi-t">مستحق عليّ (مصاريف)</div><div class="kpi-v">' + (window.QExpenses ? money(window.QExpenses.summary(def.id).unpaid) : money(0)) + '</div><div class="kpi-d">بنود لسه متدفعتش</div></div>' +
      '<div class="kpi" style="flex:1 1 200px"><div class="kpi-t">خصم منبع</div><div class="kpi-v">' + (def.whType || 'خدمة') + '</div><div class="kpi-d">نوع العملية</div></div></div>' +
      '<div class="panel" style="margin-top:16px"><div class="panel-head"><h2>' + esc(def.terms.jobPlural) + '</h2><div class="spacer"></div><span class="chip">' + fmt(p.jobs.length) + '</span></div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>' + esc(def.terms.job) + '</th><th>المرحلة</th><th>الإجمالي</th><th>التكلفة</th><th>الهامش</th><th>الباقي</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div style="padding:12px 18px;border-top:1px solid var(--border);display:grid;grid-template-columns:repeat(4,1fr);gap:8px;align-items:end">' +
      fields +
      '<label><div class="fl">' + esc(def.terms.client) + '</div><input class="input" id="gClient" placeholder="اسم ' + esc(def.terms.client) + '"></label>' +
      '<label><div class="fl">سعر مبدئي</div><input class="input num" id="gPrice" inputmode="decimal"></label>' +
      '<div><button class="btn primary" id="gAdd">ضيف ' + esc(def.terms.job) + '</button><div id="gMsg" class="qdate-hint"></div></div></div></div>' +
      '<div style="padding:10px 18px">' + (window.QEngine ? window.QEngine.invoiceLine(p.jobs.reduce(function (a, j) { return a + total(def, j); }, 0), 'إجمالي ' + def.terms.jobPlural + ' قبل الضريبة', { type: def.whType }) : '') + '</div>';
  }

  function bind() {
    bindPendingReturns(document);
    var expBtn = document.querySelector('[data-exp]');
    if (expBtn) expBtn.onclick = function () {
      var d = window.QTypes.get(current); if (!d) return;
      window.__expType = d.id; window.__qarar2.go('expenses:' + d.id);
    };
    var sel = $('gType');
    if (sel) sel.onchange = function () { window.__qarar2.go('gtype:' + sel.value); };
    var T = window.QTypes, def = T && T.get(current);
    if (!def) return;
    /* الحقل الشرطي: بيظهر لما الحقل اللي عليه الشرط ياخد القيمة المطلوبة */
    var conds = document.querySelectorAll('[data-showif]');
    var syncCond = function () {
      conds.forEach(function (lbl) {
        var key = lbl.getAttribute('data-showif'), want = lbl.getAttribute('data-showval');
        var src = $('g_' + key);
        var val = src ? (src.type === 'checkbox' ? (src.checked ? '1' : '0') : String(src.value)) : '';
        lbl.style.display = (val === want) ? '' : 'none';
      });
    };
    /* الحقل المحسوب: بيتحسب من باقي الحقول بنفس الصيغة اللي في التعريف */
    var comps = document.querySelectorAll('[data-formula]');
    var syncComputed = function () {
      comps.forEach(function (inp) {
        var formula = inp.getAttribute('data-formula');
        if (!formula) return;
        var scope = {};
        (def.fields || []).forEach(function (f) {
          var el = $('g_' + f.key);
          if (!el) return;
          scope[f.key] = f.type === 'checkbox' ? (el.checked ? 1 : 0) : Number(String(el.value).replace(/[^\d.-]/g, ''));
        });
        try {
          var v = window.QSafeMath.evaluate(formula, scope);
          inp.value = isFinite(v) ? Math.round(v * 100) / 100 : '';
        } catch (e) { inp.value = ''; }
      });
    };
    document.querySelectorAll('#view [id^="g_"]').forEach(function (el) {
      if (el.id && el.id.indexOf('g_') === 0 && el.tagName !== 'LABEL') {
        el.addEventListener('input', function () { syncComputed(); syncCond(); });
        el.addEventListener('change', function () { syncComputed(); syncCond(); });
      }
    });
    syncCond(); syncComputed();

    var add = $('gAdd');
    if (add) add.onclick = function () {
      var p = load(def.id);
      var j = { id: uid('GJ'), stage: def.stages[0], client: $('gClient').value.trim(), labor: num($('gPrice').value),
        parts: [], points: [], boq: [], hours: 0, hourRate: 60, paid: 0, visitFee: def.visitFee || 0,
        approved: false, approvedAt: null, opened: new Date().toISOString(), timing: {}, custom: {} };
      j.def = stamp(def);
      var fieldErr = '';
      (def.fields || []).forEach(function (f) {
        var el = $('g_' + f.key);
        if (!el) return;
        var v = el.value;
        if (f.type === 'checkbox') v = !!el.checked;
        if (f.type === 'multiselect') v = Array.prototype.filter.call(el.options, function (o) { return o.selected; }).map(function (o) { return o.value; });
        if (f.type === 'date' && v) {
          var parsed = window.QAr && window.QAr.parse ? window.QAr.parse(v) : null;
          if (!parsed) { fieldErr = 'التاريخ في «' + f.label + '» مش مفهوم — اكتبه زي: 17 ديسمبر 2026'; }
          else v = parsed;
        }
        if (f.required && (v === '' || v == null || (Array.isArray(v) && !v.length))) fieldErr = fieldErr || ('«' + f.label + '» مطلوب');
        if (f.unique && p.jobs.some(function (x) { return (x.custom || {})[f.key] === v && v; })) fieldErr = fieldErr || ('«' + f.label + '» متكرر — القيمة دي مستخدمة في ' + (def.terms.job || 'شغلة') + ' تانية');
        if (f.min != null && v !== '' && Number(v) < Number(f.min)) fieldErr = fieldErr || ('«' + f.label + '» لازم يكون ' + f.min + ' أو أكتر');
        if (f.max != null && v !== '' && Number(v) > Number(f.max)) fieldErr = fieldErr || ('«' + f.label + '» لازم يكون ' + f.max + ' أو أقل');
        if (f.key === 'kind') j.kind = v;
        else if (f.key === 'phone' || f.key === 'mobile') j.phone = v;
        else j.custom[f.key] = v;
      });
      if (def.readings && j.custom[def.readings.field] != null && j.custom[def.readings.field] !== '') {
        var rf = def.readings.field, rv = num(j.custom[rf]);
        var ph = j.phone || (j.custom || {}).phone || '';
        var prev = p.jobs.filter(function (x) { return ph && (x.phone === ph || (x.custom || {}).phone === ph); })
          .map(function (x) { return num((x.custom || {})[rf]); }).filter(function (n, i, arr) { return isFinite(n) && arr.indexOf(n) === i; });
        if (prev.length && def.readings.mustIncrease && rv <= Math.max.apply(null, prev)) {
          fieldErr = 'قراءة العداد لازم تكون أكبر من آخر قراءة (' + Math.max.apply(null, prev) + ') — القراءة بتزيد مش بتقل';
        }
      }
      if (fieldErr) { $('gMsg').textContent = fieldErr; $('gMsg').className = 'qdate-hint bad'; return; }
      if (def.rental) {
        var outD = j.custom.outDate, backD = j.custom.backDate;
        j.dayRate = num(j.custom.dayRate);
        if (outD && backD) {
          var dd = Math.ceil((new Date(backD).getTime() - new Date(outD).getTime()) / 86400000);
          j.days = Math.max(1, dd);
        }
        j.transport = num(def.rental.transportFee);
      }
      if (!j.kind) j.kind = (def.fields && def.fields[0] && def.fields[0].options) ? def.fields[0].options[0] : def.name;
      if (!j.client) { $('gMsg').textContent = 'اكتب ' + def.terms.client; $('gMsg').className = 'qdate-hint bad'; return; }
      p.jobs.unshift(j); save(def.id, p); window.__qarar2.go('gtype:' + def.id);
    };
    var act = document.querySelector('[data-gact]');
    if (act) act.onclick = function () {
      if (!window.QSec) return;
      var r = window.QSec.activateType(def.id, 'manager');
      if (!r.ok) { alert(r.msg); return; }
      window.__qarar2.go('gtype:' + def.id);
    };
    document.querySelectorAll('[data-gdef]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gdef'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var cur = T.version(def.id), st = stampState(def, j);
        var html = '<div style="font-size:12.5px;display:grid;gap:10px">' +
          '<div class="qm-note">' + (j.def
            ? 'الشغلة دي مفتوحة على إصدار التعريف <b>' + esc(j.def.version) + '</b> بتاريخ ' + esc(arD(j.def.at)) + '، والنسخة الحالية في البرنامج <b>' + esc(cur) + '</b>.'
            : 'الشغلة دي اتفتحت قبل ما الختم يتعمل، فمفيش إصدار تعريف مسجل عليها.') + '</div>' +
          (j.def && j.def.stages ? '<div><div class="fl">المراحل وقت الختم</div>' + esc(j.def.stages.join(' ← ')) + '</div>' : '') +
          '<div><div class="fl">المراحل دلوقتي</div>' + esc((def.stages || []).join(' ← ')) + '</div>' +
          (st === 'moved' ? '<div class="qm-note warn">' + esc(diffText(def, j)) + '</div>' : '') +
          (st === 'none' ? '<div class="qm-note warn">لو ختمتها بالنسخة الحالية، هنسجل عليها إصدار ' + esc(cur) + ' ومراحله دلوقتي — وده مش هيغير أي بيانات فيها.</div>' : '') +
          '</div>';
        window.QUI.modal({
          title: 'نسخة التعريف على الشغلة', sub: (j.kind || def.name) + ' · ' + (j.client || ''), okText: 'تمام',
          body: html,
          onMount: function (h) {
            if (st !== 'none') return;
            var wrap = document.createElement('div');
            wrap.style.marginTop = '10px';
            wrap.innerHTML = '<button class="btn primary" id="gStampNow">اختم بالنسخة الحالية (' + esc(cur) + ')</button>';
            h.appendChild(wrap);
            h.querySelector('#gStampNow').onclick = function () {
              var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
              t.def = stamp(def); t.defStampedLate = true;
              save(def.id, q); window.__qarar2.go('gtype:' + def.id);
            };
          }
        });
      };
    });
    document.querySelectorAll('[data-gnext]').forEach(function (b) {
      b.onclick = function () {
        var p = load(def.id), j = p.jobs.filter(function (x) { return x.id === b.getAttribute('data-gnext'); })[0];
        if (!j) return;
        if (j.side && j.side.key !== 'reopen') {
          alert('الشغلة في حالة «' + j.side.label + '» — ارجع منها للمرحلة الأول قبل ما تنقل.');
          return;
        }
        var idx = def.stages.indexOf(j.stage);
        if (idx < 0) { alert('المرحلة «' + j.stage + '» مش موجودة في نسخة التعريف الحالية — افتح «نسخة التعريف على الشغلة» واختار مرحلة موجودة قبل ما تكمّل.'); return; }
        var next = def.stages[idx + 1];
        var depBal = (window.QDeposit) ? window.QDeposit.balanceOfJob(j.id) : 0;
        var ctx = { testsPassed: window.QTypes.testsPassed(def, j), extrasPending: 0,
          proofComplete: window.QEngine ? window.QEngine.proofComplete(j.proof) : false, execValue: total(def, j),
          assetOut: !!(j.rentalAsset && j.rentalAsset.serial && depBal > 0),
          depositSettled: !!(window.QDeposit && window.QDeposit.balanceOfJob(j.id) <= 0.001) };
        var gate = window.QTypes.canMove(def, j, next, ctx);
        if (!gate.ok) { alert(gate.msg); return; }
        if (def.rental && next === 'رجوع' && j.rentalAsset && window.QAssets) {
          window.QAssets.back(j.rentalAsset.serial, { damaged: !!(j.custom && j.custom.damaged) });
        }
        j.stage = next;
        if (next === def.stages[def.stages.length - 1] && def.warranty) {
          j.warrantyFrom = new Date().toISOString(); j.warrantyMonths = def.warranty.months;
        }
        save(def.id, p); window.__qarar2.go('gtype:' + def.id);
      };
    });
    /* صف الأزرار: زرّين ظاهرين + «أكتر» بقائمة منسدلة عايمة — الصف يفضل سطر واحد بارتفاع ثابت */
    document.querySelectorAll('#view table tbody td').forEach(function (td) {
      var btns = Array.prototype.slice.call(td.querySelectorAll('button'));
      if (btns.length <= 3) return;
      td.style.position = 'relative';
      td.style.whiteSpace = 'nowrap';
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;flex-direction:row;flex-wrap:nowrap;gap:4px;align-items:center';
      var menu = document.createElement('div');
      menu.style.cssText = 'display:none;position:absolute;z-index:60;' +
        'background:var(--panel,#141414);border:1px solid var(--line,#2b2b2b);border-radius:12px;padding:6px;' +
        'box-shadow:0 12px 30px rgba(0,0,0,.5);min-width:180px;max-height:280px;overflow:auto';
      btns.forEach(function (b, i) {
        b.style.margin = '0';
        if (i < 2) { row.appendChild(b); return; }
        b.style.display = 'block';
        b.style.width = '100%';
        b.style.textAlign = 'right';
        b.style.marginBottom = '4px';
        menu.appendChild(b);
      });
      var tog = document.createElement('button');
      tog.className = 'btn sm ghost';
      tog.style.margin = '0';
      tog.textContent = '⋯ أكتر';
      menu.setAttribute('data-moremenu', '1');
      /* القائمة بتترسم في body بموضع ثابت — عشان الكارت اللي فيه الجدول ما يقصّهاش */
      menu.style.position = 'fixed';
      menu.style.zIndex = '9999';
      tog.onclick = function (e) {
        e.stopPropagation();
        document.querySelectorAll('[data-moremenu]').forEach(function (m) { m.style.display = 'none'; });
        var open = menu.style.display === 'block';
        if (open) { menu.style.display = 'none'; return; }
        if (!menu.parentNode || menu.parentNode === td) document.body.appendChild(menu);
        var r = tog.getBoundingClientRect();
        menu.style.display = 'block';
        var h = menu.offsetHeight || 200;
        var w = menu.offsetWidth || 190;
        var top = r.bottom + 4;
        if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
        /* المحاذاة جوه مساحة المحتوى: حرف اليمين للقائمة عند حرف الزرار، وبمسافة من حرف الشاشة */
        var host = document.getElementById('view') || document.body;
        var hb = host.getBoundingClientRect();
        var minLeft = Math.max(hb.left, 0) + 8;
        var maxLeft = Math.min(hb.right, window.innerWidth) - w - 8;
        var left = Math.max(minLeft, Math.min(r.right - w, maxLeft));
        /* نصفّر أي inset منطقي الأول (في RTL الـinline-end بيمسح left)، وبعدين نحط left آخر حاجة */
        menu.style.inset = 'auto';
        menu.style.right = 'auto';
        menu.style.insetInlineEnd = 'auto';
        menu.style.insetInlineStart = 'auto';
        menu.style.top = top + 'px';
        menu.style.left = left + 'px';
      };
      row.appendChild(tog);
      td.innerHTML = '';
      td.appendChild(row);
    });
    if (!window.__qMoreBound) {
      window.__qMoreBound = true;
      document.addEventListener('click', function () {
        document.querySelectorAll('[data-moremenu]').forEach(function (m) { m.style.display = 'none'; });
      });
    }
    /* أزرار القدرات: كل قدرة في المحرك ليها لوحة من الشاشة */
    document.querySelectorAll('[data-cap]').forEach(function (b) {
      b.onclick = function () { window.QPanels.open(b.getAttribute('data-cap'), def); };
    });
    /* لوحة العيادة: موعد بوقت ومدة · ملف بتشخيص محمي · وصفة لجهة بره · تأمين ومطالبة · نسبة الطبيب */
    var cb = $('gClinic');
    if (cb) cb.onclick = function () {
      var C = window.QClinic;
      var today = window.QDay.iso();
      var list = C.appts({}).slice(0, 8);
      var canSee = C.canSeeClinical();
      var rows = list.map(function (a) {
        return '<tr><td>' + esc(a.patient) + '</td><td>' + esc(a.provider) + '</td><td>' + esc(window.QAr ? window.QAr.dateTime(a.at) : a.at) +
          '</td><td class="num">' + fmt(a.durationMin) + '</td><td>' + esc(a.status) + '</td></tr>';
      }).join('');
      var pr = C.providers().map(function (x) { return esc(x.name) + ' (' + fmt(x.commissionPct) + '٪)'; }).join(' · ') || 'مفيش مقدمين مسجلين';
      var cs = C.claimSummary();
      var body = '<div class="qm-note"><b>حجز موعد (وقت ومدة ومقدم خدمة — ومنع التعارض)</b></div>' +
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;align-items:end;margin-top:6px">' +
        '<label><div class="fl">المريض</div><input class="input" id="gApPatient"></label>' +
        '<label><div class="fl">الطبيب</div><input class="input" id="gApProvider"></label>' +
        '<label><div class="fl">التاريخ</div><input class="input" id="gApDate" placeholder="مثال: 18 ديسمبر 2026"></label>' +
        '<label><div class="fl">الساعة</div><select class="input" id="gApTime"><option>09:00</option><option>10:00</option><option>11:00</option><option>12:00</option><option>13:00</option><option>16:00</option><option>17:00</option><option>18:00</option><option>19:00</option><option>20:00</option></select></label>' +
        '<label><div class="fl">المدة (دقيقة)</div><input class="input num" id="gApDur" value="30" inputmode="decimal"></label></div>' +
        '<button class="btn sm primary" id="gApAdd" style="margin-top:6px">احجز</button><div id="gApMsg" class="qdate-hint"></div>' +
        '<div class="qm-note" style="margin-top:10px"><b>المواعيد · مقدمين الخدمة: ' + pr + '</b></div>' +
        '<table class="q-numrtl"><thead><tr><th>المريض</th><th>الطبيب</th><th>الوقت</th><th>المدة</th><th>الحالة</th></tr></thead><tbody>' +
        (rows || '<tr><td colspan="5" style="padding:10px;color:var(--text-2)">مفيش مواعيد.</td></tr>') + '</tbody></table>' +
        '<div class="qm-note" style="margin-top:10px"><b>ملف المريض' + (canSee ? ' (تشخيص)' : ' (بدون تشخيص — صلاحيتك ما تسمحش)') + '</b></div>' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;align-items:end">' +
        '<label><div class="fl">المريض</div><input class="input" id="gVsPatient"></label>' +
        '<label><div class="fl">التشخيص</div><input class="input" id="gVsDiag"' + (canSee ? '' : ' disabled') + '></label>' +
        '<label><div class="fl">المستحق</div><input class="input num" id="gVsDue" inputmode="decimal"></label>' +
        '<button class="btn sm" id="gVsAdd">سجّل زيارة</button></div>' +
        '<div id="gVsMsg" class="qdate-hint"></div>' +
        '<div class="qm-note" style="margin-top:10px"><b>تأمين · مطالبات: مقدمة ' + fmt(cs.submitted) + ' · معتمد للشركة ' + money(cs.companyTotal) + ' · مرفوض/مخصوم رجع على العميل ' + money(cs.rejectedTotal) + '</b></div>' +
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;align-items:end">' +
        '<label><div class="fl">المريض</div><input class="input" id="gClPatient"></label>' +
        '<label><div class="fl">الشركة</div><input class="input" id="gClCompany"></label>' +
        '<label><div class="fl">الإجمالي</div><input class="input num" id="gClTotal" inputmode="decimal"></label>' +
        '<label><div class="fl">نسبة الشركة ٪</div><input class="input num" id="gClPct" inputmode="decimal"></label>' +
        '<button class="btn sm" id="gClOpen">افتح مطالبة</button></div>' +
        '<div id="gClMsg" class="qdate-hint"></div>';
      window.QUI.modal({
        title: 'المواعيد والملف والتأمين', sub: 'موعد بوقت ومدة · تشخيص بصلاحية أشد · مطالبة بترجع على العميل لو اترفضت', okText: 'تمام', body: body,
        onMount: function (h) {
          var q = function (id) { return h.querySelector(id); };
          var parseD = function (v) { return (window.QAr && window.QAr.parse) ? window.QAr.parse(v) : null; };
          q('#gApAdd').onclick = function () {
            var d = parseD(q('#gApDate').value);
            if (!d) { q('#gApMsg').textContent = 'التاريخ مش مفهوم — اكتبه زي: 18 ديسمبر 2026'; q('#gApMsg').className = 'qdate-hint bad'; return; }
            var base = new Date(d); var t = (q('#gApTime').value || '09:00').split(':');
            base.setHours(Number(t[0]), Number(t[1]), 0, 0);
            var r = window.QClinic.book({ patient: q('#gApPatient').value, provider: q('#gApProvider').value, at: base.toISOString(), durationMin: num(q('#gApDur').value) });
            if (!r.ok) { q('#gApMsg').textContent = r.msg; q('#gApMsg').className = 'qdate-hint bad'; return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          q('#gVsAdd').onclick = function () {
            var r = window.QClinic.addVisit({ patient: q('#gVsPatient').value, diagnosis: q('#gVsDiag') ? q('#gVsDiag').value : '', due: num(q('#gVsDue').value) });
            if (!r.ok) { q('#gVsMsg').textContent = r.msg; q('#gVsMsg').className = 'qdate-hint bad'; return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          q('#gClOpen').onclick = function () {
            var r = window.QClinic.openClaim({ patient: q('#gClPatient').value, company: q('#gClCompany').value, total: num(q('#gClTotal').value), sharePct: num(q('#gClPct').value) });
            if (!r.ok) { q('#gClMsg').textContent = r.msg; q('#gClMsg').className = 'qdate-hint bad'; return; }
            alert('المطالبة: شركة ' + Math.round(r.claim.companyShare) + ' · عميل ' + Math.round(r.claim.patientShare));
            window.__qarar2.go('gtype:' + def.id);
          };
        }
      });
    };
    /* لوحة الأغذية: تشغيلة بصلاحية · هالك بسببه · إنتاج يومي من خامة لمنتج */
    var fb = $('gFood');
    if (fb) fb.onclick = function () {
      var soon = window.QFood.expiringSoon(3), wr = window.QFood.wasteReport(), pr = window.QFood.productionReport();
      var soonRows = soon.slice(0, 6).map(function (b) {
        return '<tr><td>' + esc(b.label) + '</td><td>' + esc(b.lot) + '</td><td class="num">' + fmt(b.qty) + '</td><td>' + esc(arD(b.expiry)) + '</td></tr>';
      }).join('');
      var body = '<div class="qm-note"><b>صلاحية وتشغيلات — البيع بيخصم من الأقرب انتهاءً</b></div>' +
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;align-items:end;margin-top:6px">' +
        '<label><div class="fl">باركود/SKU</div><input class="input" id="gBsku"></label>' +
        '<label><div class="fl">التشغيلة</div><input class="input" id="gBlot"></label>' +
        '<label><div class="fl">الكمية</div><input class="input num" id="gBqty" inputmode="decimal"></label>' +
        '<label><div class="fl">الصلاحية</div><input class="input" id="gBexp" placeholder="مثال: 20 ديسمبر 2026"></label>' +
        '<button class="btn sm primary" id="gBadd">أضف تشغيلة</button></div>' +
        '<div id="gBmsg" class="qdate-hint"></div>' +
        '<div class="qm-note" style="margin-top:10px"><b>هالك اليوم: ' + money(wr.cost) + ' (' + fmt(wr.count) + ' حركة)</b> · إنتاج اليوم: ' + money(pr.cost) + ' (' + fmt(pr.count) + ')</div>' +
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;align-items:end">' +
        '<label><div class="fl">باركود/SKU</div><input class="input" id="gWsku"></label>' +
        '<label><div class="fl">الكمية</div><input class="input num" id="gWqty" inputmode="decimal"></label>' +
        '<label><div class="fl">نوع الهالك</div><select class="input" id="gWkind"><option>فايض آخر اليوم</option><option>انتهاء صلاحية</option><option>تلف</option></select></label>' +
        '<label><div class="fl">السبب</div><input class="input" id="gWwhy"></label>' +
        '<button class="btn sm" id="gWadd">سجّل هالك</button></div>' +
        '<div id="gWmsg" class="qdate-hint"></div>' +
        '<div class="qm-note" style="margin-top:10px"><b>إنتاج يومي: خامة ← منتج</b></div>' +
        '<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:6px;align-items:end">' +
        '<label><div class="fl">الخامة</div><input class="input" id="gPsku"></label>' +
        '<label><div class="fl">كمية الخامة</div><input class="input num" id="gPqty" inputmode="decimal"></label>' +
        '<label><div class="fl">المنتج</div><input class="input" id="gPout"></label>' +
        '<label><div class="fl">كمية الناتج</div><input class="input num" id="gPoutqty" inputmode="decimal"></label>' +
        '<label><div class="fl">صلاحية الناتج</div><input class="input" id="gPexp" placeholder="مثال: 20 ديسمبر 2026"></label>' +
        '<button class="btn sm" id="gPadd">سجّل إنتاج</button></div>' +
        '<div id="gPmsg" class="qdate-hint"></div>' +
        '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>قرب انتهاء الصلاحية (3 أيام)</th><th>التشغيلة</th><th>الكمية</th><th>الصلاحية</th></tr></thead><tbody>' +
        (soonRows || '<tr><td colspan="4" style="padding:10px;color:var(--text-2)">مفيش تشغيلات قرب انتهاء الصلاحية.</td></tr>') + '</tbody></table>';
      window.QUI.modal({
        title: 'صلاحية وإنتاج وهالك', sub: 'FEFO · هالك مصروف تشغيل بسببه · إنتاج يومي بتكلفته', okText: 'تمام', body: body,
        onMount: function (h) {
          var q = function (id) { return h.querySelector(id); };
          var parse = function (v) { var d = window.QAr && window.QAr.parse ? window.QAr.parse(v) : null; return d || null; };
          q('#gBadd').onclick = function () {
            var exp = parse(q('#gBexp').value);
            var r = window.QFood.addBatch({ sku: q('#gBsku').value, lot: q('#gBlot').value, qty: num(q('#gBqty').value), expiry: exp });
            var m = q('#gBmsg');
            if (!r.ok) { m.textContent = r.msg; m.className = 'qdate-hint bad'; return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          q('#gWadd').onclick = function () {
            var r = window.QFood.logWaste({ sku: q('#gWsku').value, qty: num(q('#gWqty').value), kind: q('#gWkind').value, reason: q('#gWwhy').value });
            var m = q('#gWmsg');
            if (!r.ok) { m.textContent = r.msg; m.className = 'qdate-hint bad'; return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          q('#gPadd').onclick = function () {
            var exp = parse(q('#gPexp').value);
            var r = window.QFood.produce({ inputs: [{ sku: q('#gPsku').value, qty: num(q('#gPqty').value) }],
              output: { sku: q('#gPout').value, qty: num(q('#gPoutqty').value) }, expiry: exp });
            var m = q('#gPmsg');
            if (!r.ok) { m.textContent = r.msg; m.className = 'qdate-hint bad'; return; }
            window.__qarar2.go('gtype:' + def.id);
          };
        }
      });
    };
    /* التقارير: بتتنفذ من تعريف النوع، والأعمدة بمسميات حقول التعريف */
    var repb = $('gRep');
    if (repb) repb.onclick = function () {
      var list = window.QReports.list(def.id);
      var body = '<div class="qm-note">تقارير النوع ده جاية من تعريفه — الأعمدة بمسميات الحقول، والفلاتر بتتحسب من بياناتك.</div>' +
        list.map(function (r) {
          return '<div style="display:flex;gap:8px;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--line)">' +
            '<div><div style="font-weight:600">' + esc(r.title) + '</div>' +
            '<div class="qdate-hint">' + esc(r.columns.join(' · ')) + (r.allowed ? '' : ' · محتاج صلاحية أعلى') + '</div></div>' +
            '<button class="btn sm' + (r.allowed ? ' primary' : '') + '" data-rep="' + esc(r.key) + '"' + (r.allowed ? '' : ' disabled') + '>اعرض</button></div>';
        }).join('');
      window.QUI.modal({
        title: 'تقارير ' + (def.name || ''), sub: 'من تعريف النوع — مفيش كود خاص', okText: 'تمام', body: body,
        onMount: function (h) {
          h.querySelectorAll('[data-rep]').forEach(function (b) {
            b.onclick = function () {
              var key = b.getAttribute('data-rep');
              var res = window.QReports.run(def.id, key, {});
              if (!res.ok) { alert(res.msg); return; }
              var head = res.columns.map(function (c) { return '<th>' + esc(window.QReports.labelOf(c, def)) + '</th>'; }).join('');
              var rows = res.rows.map(function (r) {
                return '<tr>' + res.columns.map(function (c) {
                  var v = r[c];
                  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return '<td>' + esc(arD(v)) + '</td>';
                  return '<td>' + esc(v == null || v === '' ? '—' : v) + '</td>';
                }).join('') + '</tr>';
              }).join('');
              var sums = (res.report.sums || []).map(function (k) { return window.QReports.labelOf(k, def) + ': ' + money(res.sums[k]); }).join(' · ');
              window.QUI.modal({
                title: res.title, sub: res.count + ' صف' + (sums ? ' · ' + sums : '') + (res.alerts.length ? ' · تنبيه: ' + res.alerts.length : ''), okText: 'تمام',
                body: '<div class="qdate-hint">' + (res.alerts.length ? 'تنبيه: ' + res.alerts.map(function (a) { return a.days + ' يوم'; }).slice(0, 5).join(' · ') : 'مفيش تنبيهات') + '</div>' +
                  '<table class="q-numrtl" style="margin-top:8px"><thead><tr>' + head + '</tr></thead><tbody>' + (rows || '<tr><td colspan="' + res.columns.length + '" style="padding:10px;color:var(--text-2)">مفيش صفوف مطابقة.</td></tr>') + '</tbody></table>'
              });
            };
          });
        }
      });
    };
    /* وردية الكاشير: عد أعمى، عجز كواقعة، اعتماد حسب الحد، وتسوية مربوطة بالقفل */
    var shb = $('gShift');
    if (shb) shb.onclick = function () {
      var cur = window.QShift.current();
      var st = window.QShift.settings();
      var ex = (window.QRetail && window.QRetail.exceptions) ? window.QRetail.exceptions() : { noInvoice: [], pastWindow: [], cash: [], damaged: [], byCashier: [], staleCredits: [] };
      var exLine = 'استثناءات: بدون فاتورة ' + ex.noInvoice.length + ' · بعد المدة ' + ex.pastWindow.length +
        ' · رد نقدي ' + ex.cash.length + ' · تالف/مفتوح ' + ex.damaged.length +
        (ex.staleCredits.length ? ' · أرصدة ساكنة 6 شهور ' + ex.staleCredits.length : '');
      var html = '';
      if (!cur) {
        var drs = window.QShift.drawers();
        html += '<div class="qm-note">مفيش وردية مفتوحة. العهدة بتتسجل أول الوردية، والعدّ في الآخر أعمى.</div>' +
          '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:end;margin-top:8px">' +
          '<label><div class="fl">الدرج</div><select class="input" id="gDrawerSel">' + drs.map(function (x) { return '<option value="' + esc(x.id) + '">' + esc(x.name) + '</option>'; }).join('') + '</select></label>' +
          '<label><div class="fl">عهدة افتتاح الوردية</div><input class="input num" id="gOpen" inputmode="decimal"></label>' +
          '<button class="btn sm primary" id="gOpenShift">افتح وردية</button></div>';
      } else {
        var c = window.QShift.calc(cur);
        var locked = !!cur.locked;
        var drName = (window.QShift.drawers().filter(function (x) { return x.id === cur.drawerId; })[0] || {}).name || 'درج غير محدد';
        var warn = window.QShift.warnings();
        html += '<div class="qm-note"><b>وردية ' + esc(cur.by) + ' — ' + esc(drName) + ' — مفتوحة من ' + arD(cur.openedAt) +
          (cur.expectedCloseAt ? ' · القفل المتوقع ' + (window.QAr ? window.QAr.dateTime(cur.expectedCloseAt) : '') : '') +
          (cur.handoverFrom ? ' · مستلمة من ' + esc(cur.handoverFrom.cashier) : '') +
          (warn.fromYesterday.length ? ' · ⚠ وردية من يوم فات' : '') + '</b></div>' +
          '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px">' +
          '<div class="qm-note">العهدة<br><b>' + money(cur.opening) + '</b></div>' +
          '<div class="qm-note">مبيعات كاش<br><b>' + money(c.cashSales) + '</b></div>' +
          '<div class="qm-note">تحصيلات<br><b>' + money(c.collections) + '</b></div>' +
          '<div class="qm-note">مرتجعات كاش معتمدة<br><b>' + money(c.cashReturns) + ' (' + fmt(c.cashReturnsCount) + ')</b></div>' +
          '<div class="qm-note">مصروفات كاش معتمدة<br><b>' + money(c.expenses) + '</b></div>' +
          '<div class="qm-note">فتح درج من غير بيعة<br><b>' + fmt((cur.drawerOpens || []).length) + '</b></div>' +
          '<div class="qm-note">المفروض في الدرج<br><b>' + (locked || cur.closed ? money(c.expected) : 'مخفي لحد ما تعدّ') + '</b></div>' +
          '<div class="qm-note">حد الفرق الصغير<br><b>' + money(st.smallDiffLimit) + '</b></div></div>';
        if (!locked) {
          html += '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:end;margin-top:10px">' +
            '<label><div class="fl">تحصيل في الوردية</div><input class="input num" id="gCash" inputmode="decimal"></label>' +
            '<label><div class="fl">ملاحظة</div><input class="input" id="gCashNote"></label>' +
            '<button class="btn sm" id="gCashAdd">سجّل تحصيل</button>' +
            '<label><div class="fl">مصروف كاش</div><input class="input num" id="gExp" inputmode="decimal"></label>' +
            '<label><div class="fl">اعتماد المصروف</div><input class="input" id="gExpAppr"></label>' +
            '<button class="btn sm" id="gExpAdd">سجّل مصروف</button>' +
            '<label><div class="fl">سبب فتح الدرج</div><input class="input" id="gDrawerWhy"></label>' +
            '<button class="btn sm ghost" id="gDrawer">فتح درج من غير بيعة</button></div>';
          if (!cur.closed) {
            html += '<div style="margin-top:12px"><div class="fl">العدّ الأعمى: اكتب اللي عدّه فعلاً (بالفئات لو حبيت)</div>' +
              '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-top:4px">' +
              '<label><div class="fl">200</div><input class="input num" id="gD200" inputmode="decimal"></label>' +
              '<label><div class="fl">100</div><input class="input num" id="gD100" inputmode="decimal"></label>' +
              '<label><div class="fl">50</div><input class="input num" id="gD50" inputmode="decimal"></label>' +
              '<label><div class="fl">20</div><input class="input num" id="gD20" inputmode="decimal"></label>' +
              '<label><div class="fl">10</div><input class="input num" id="gD10" inputmode="decimal"></label>' +
              '<label><div class="fl">5</div><input class="input num" id="gD5" inputmode="decimal"></label>' +
              '<label><div class="fl">1</div><input class="input num" id="gD1" inputmode="decimal"></label>' +
              '<label><div class="fl">الإجمالي المعدود</div><input class="input num" id="gCounted" inputmode="decimal"></label></div>' +
              '<div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;align-items:end;margin-top:6px">' +
              '<input class="input" id="gCountNote" placeholder="ملاحظة الكاشير على العدّ">' +
              '<button class="btn sm primary" id="gCloseShift">اقفل بالعدّ</button></div>' +
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;align-items:end">' +
              '<input class="input" id="gLateAppr" placeholder="اعتماد القفل المتأخر (اسم المعتمد)">' +
              '<select class="input" id="gLateRole"><option value="manager">مدير فرع</option><option value="owner">المالك</option></select></div>' +
              '<div id="gShMsg" class="qdate-hint"></div>' +
              (cur.by !== ((window.QSec && window.QSec.me) ? window.QSec.me().name : '') ?
                '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-top:8px;align-items:end">' +
                '<input class="input num" id="gBehalfCount" placeholder="العدّ الفعلي">' +
                '<input class="input" id="gBehalfWhy" placeholder="سبب القفل نيابة عن الكاشير">' +
                '<button class="btn sm ghost" id="gBehalf">اقفل نيابة عن الكاشير</button></div>' : '') + '</div>';
          }
        }
        if (cur.closed && cur.variance && cur.variance.state === 'مفتوح للمراجعة') {
          var sm = window.QShift.summary(cur);
          html += '<div class="qm-note" style="margin-top:10px"><b>فرق مفتوح للمراجعة: ' + money(cur.difference) +
            ' · محتاج اعتماد ' + (cur.variance.level === 'owner' ? 'المالك' : 'مدير الفرع') +
            ' (الحد المطبق ' + money(cur.variance.limitApplied) + ')</b></div>' +
            '<div class="qm-note">ملخص الاعتماد: مرتجعات نقدية ' + money(sm.cashReturns) + ' (' + fmt(sm.cashReturnsCount) + ') · ' +
            'خصومات ' + fmt(sm.discounts.length) + (sm.bigDiscounts.length ? ' منها كبير ' + fmt(sm.bigDiscounts.length) : '') + ' · ' +
            'فتح درج ' + fmt(sm.drawerOpens.length) + ' · آخر ورديات ' + esc(cur.by) + ': ' +
            (sm.lastShifts.length ? sm.lastShifts.map(function (x) { return money(x.difference); }).join(' · ') : 'مفيش') + '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr 1fr 2fr;gap:8px;align-items:end;margin-top:8px">' +
            '<label><div class="fl">المعتمد</div><input class="input" id="gApprName"></label>' +
            '<label><div class="fl">صفته</div><select class="input" id="gApprRole"><option value="manager">مدير فرع</option><option value="owner">المالك</option></select></label>' +
            '<label><div class="fl">التسوية</div><select class="input" id="gApprAction"><option>تصحيح تسجيل</option><option>مصروف فروقات</option><option>عجز غير مفسر</option><option>مسؤولية على الكاشير</option><option>زيادة غير مفسرة</option></select></label>' +
            '<label><div class="fl">السبب/الوصف</div><input class="input" id="gApprNote"></label></div>' +
            '<button class="btn sm primary" id="gApprove" style="margin-top:6px">اعتمد التسوية</button>';
        }
        if (locked) {
          var sm2 = window.QShift.summary(cur);
          html += '<div class="qm-note" style="margin-top:10px"><b>الوردية مقفولة ومتعمدة — المفروض ' + money(sm2.expected) +
            ' · المعدود ' + money(sm2.counted) + ' · الفرق ' + money(sm2.difference) +
            ' · اعتماد ' + esc(cur.approvedBy || '—') + '</b></div>' +
            (sm2.settlements.length ? '<div class="qm-note">تسويات: ' + sm2.settlements.map(function (x) { return esc(x.action) + ' ' + money(x.difference) + ' (' + esc(x.approver) + ')'; }).join(' · ') + '</div>' : '') +
            '<div class="qm-note">بعد الاعتماد الوردية ماتتفتحش تاني — أي اكتشاف بعده حركة تصحيح في وردية جديدة أو قيد تسوية مربوط بالوردية دي.</div>';
        }
      }
      html += '<div class="qm-note" style="margin-top:12px"><b>' + esc(exLine) + '</b></div>' +
        '<div class="qm-note"><b>صنف جديد (المتغير = صنف مستقل برصيده)</b></div>' +
        '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;align-items:end;margin-top:6px">' +
        '<label><div class="fl">الاسم</div><input class="input" id="giName"></label>' +
        '<label><div class="fl">مقاس</div><input class="input" id="giSize"></label>' +
        '<label><div class="fl">لون</div><input class="input" id="giColor"></label>' +
        '<label><div class="fl">باركود</div><input class="input" id="giBarcode"></label>' +
        '<label><div class="fl">رصيد</div><input class="input num" id="giStock" inputmode="decimal"></label>' +
        '<label><div class="fl">شراء</div><input class="input num" id="giCost" inputmode="decimal"></label>' +
        '<label><div class="fl">تجزئة</div><input class="input num" id="giRetail" inputmode="decimal"></label>' +
        '<label><div class="fl">جملة</div><input class="input num" id="giWhole" inputmode="decimal"></label></div>' +
        '<button class="btn sm primary" id="giAdd" style="margin-top:6px">أضف صنف</button><div id="giMsg" class="qdate-hint"></div>' +
        '<div style="margin-top:12px"><div class="fl">تسوية مخزون: باركود/SKU + العدّ + سبب الفرق + اعتماد</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:end">' +
        '<input class="input" id="gStSku" placeholder="باركود أو SKU"><input class="input num" id="gStCount" placeholder="العدّ" inputmode="decimal">' +
        '<input class="input" id="gStReason" placeholder="سبب الفرق (لو فيه)"></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:6px;align-items:end">' +
        '<input class="input" id="gStAppr" placeholder="اعتماد التسوية (اسم المعتمد)"><button class="btn sm" id="gStGo">طبّق التسوية</button></div>' +
        '<div id="gStMsg" class="qdate-hint"></div></div>';
      var items = window.QItems ? window.QItems.list('').slice(0, 8) : [];
      var rows = items.map(function (it) {
        return '<tr><td>' + esc(it.label) + '</td><td class="num">' + fmt(it.stock) + '</td><td class="num">' + money(it.retail) + '</td><td class="num">' + money(it.wholesale) + '</td></tr>';
      }).join('');
      html += '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>الصنف</th><th>الرصيد</th><th>تجزئة</th><th>جملة</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4" style="padding:10px;color:var(--text-2)">مفيش أصناف مسجلة.</td></tr>') + '</tbody></table>';

      window.QUI.modal({
        title: 'وردية وجرد', sub: 'عهدة · عد أعمى · عجز كواقعة باعتماد · تسوية مربوطة بالقفل', okText: 'تمام', body: html,
        onMount: function (h) {
          var q = function (id) { return h.querySelector(id); };
          var gi = q('#giAdd');
          if (gi) gi.onclick = function () {
            var r = window.QItems.add({ name: q('#giName').value,
              variant: { size: q('#giSize').value.trim(), color: q('#giColor').value.trim() },
              barcode: q('#giBarcode').value, stock: num(q('#giStock').value),
              cost: num(q('#giCost').value), priceRetail: num(q('#giRetail').value), priceWholesale: num(q('#giWhole').value) });
            var m = q('#giMsg');
            if (!r.ok) { m.textContent = r.msg; m.className = 'qdate-hint bad'; return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          var o = q('#gOpenShift');
          var tryOpen = function (extra) {
            var opts = { opening: num(q('#gOpen').value), drawerId: (q('#gDrawerSel') || {}).value };
            if (extra) Object.keys(extra).forEach(function (k) { opts[k] = extra[k]; });
            var r = window.QShift.open(opts);
            if (r.ok) { window.__qarar2.go('gtype:' + def.id); return; }
            if (!r.blocked) { alert(r.msg); return; }
            /* وردية قديمة مفتوحة: اعرضها واعرض الاختيارات */
            window.QUI.modal({
              title: 'وردية مفتوحة بالفعل', sub: 'لازم تتقفل قبل ما تفتح غيرها', okText: 'تمام',
              body: '<div class="qm-note">' + esc(r.msg) + '</div>' +
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:10px;align-items:end">' +
                '<label><div class="fl">العدّ الفعلي للدرج</div><input class="input num" id="gClCount" inputmode="decimal"></label>' +
                '<button class="btn sm primary" id="gClClose">اقفلها دلوقتي وافتح جديدة</button>' +
                '<button class="btn sm" id="gClHand">تسليم واستلام (أنا هستلم الدرج)</button>' +
                '<button class="btn sm ghost" id="gClOther">درج تاني</button>' +
                '<label><div class="fl">اعتماد مدير (للدرج التاني)</div><input class="input" id="gClAppr"></label></div>' +
                '<div class="qm-note" style="margin-top:8px">التسليم والاستلام: العدّ ده يقفل القديمة ويفتح الجديدة بالمعدود فعلياً، والفرق يتحمل على القديمة. والقفل المتأخر بيتسجل بوقته الفعلي مش بتاريخ في الماضي.</div>',
              onMount: function (h2) {
                var q2 = function (id) { return h2.querySelector(id); };
                q2('#gClClose').onclick = function () { tryOpen({ mode: 'close_old', counted: q2('#gClCount').value }); };
                q2('#gClHand').onclick = function () { tryOpen({ mode: 'handover', counted: q2('#gClCount').value }); };
                q2('#gClOther').onclick = function () {
                  var ap = (q2('#gClAppr') || {}).value || '';
                  if (!ap.trim()) { alert('الدرج التاني محتاج اعتماد مدير'); return; }
                  tryOpen({ mode: 'other_drawer', approver: ap });
                };
              }
            });
          };
          if (o) o.onclick = function () { tryOpen(null); };
          var bh = q('#gBehalf');
          if (bh) bh.onclick = function () {
            var r = window.QShift.closeOnBehalf({ shiftId: cur.id, approver: (window.QSec ? window.QSec.me().name : ''),
              counted: num(q('#gBehalfCount').value), reason: q('#gBehalfWhy').value });
            if (!r.ok) { alert(r.msg); return; }
            alert('اتقفلت نيابة عن ' + r.shift.by + ' · الفرق ' + Math.round(r.shift.difference) + ' (مش محمول على الكاشير)');
            window.__qarar2.go('gtype:' + def.id);
          };
          var ca = q('#gCashAdd');
          if (ca) ca.onclick = function () {
            var r = window.QShift.addCash(num(q('#gCash').value), q('#gCashNote').value);
            if (!r.ok) { alert(r.msg); return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          var ea = q('#gExpAdd');
          if (ea) ea.onclick = function () {
            var r = window.QShift.addExpense(num(q('#gExp').value), '', q('#gExpAppr').value);
            if (!r.ok) { alert(r.msg); return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          var dr = q('#gDrawer');
          if (dr) dr.onclick = function () {
            var r = window.QShift.drawerOpen(q('#gDrawerWhy').value);
            if (!r.ok) { alert(r.msg); return; }
            window.__qarar2.go('gtype:' + def.id);
          };
          /* العدّ: مجموع الفئات يغذي الإجمالي لو اتكتبت */
          var den = ['#gD200', '#gD100', '#gD50', '#gD20', '#gD10', '#gD5', '#gD1'];
          var vals = [200, 100, 50, 20, 10, 5, 1];
          var sumDen = function () {
            var t = 0;
            den.forEach(function (sel, i) { var el = q(sel); if (el) t += num(el.value) * vals[i]; });
            var out = q('#gCounted');
            if (out && t) out.value = String(t);
            return t;
          };
          den.forEach(function (sel) { var el = q(sel); if (el) el.addEventListener('input', sumDen); });
          var cl = q('#gCloseShift');
          if (cl) cl.onclick = function () {
            var cval = q('#gCounted').value; /* خام: الفارغ يترفض في QShift مش صفر صامت */
            var r = window.QShift.count({ counted: cval, note: q('#gCountNote').value,
              approver: (q('#gLateAppr') || {}).value, approverRole: (q('#gLateRole') || {}).value });
            if (!r.ok) { alert(r.msg); return; }
            if (r.needRecount) { var m = q('#gShMsg'); m.textContent = r.msg; m.className = 'qdate-hint bad'; return; }
            alert('اتقفلت: المفروض ' + Math.round(r.shift.expected) + ' · المعدود ' + Math.round(r.shift.counted) +
              ' · الفرق ' + Math.round(r.shift.difference) + (r.shift.variance ? ' · محتاج اعتماد ' + (r.shift.variance.level === 'owner' ? 'المالك' : 'مدير الفرع') : ' · مطابق'));
            window.__qarar2.go('gtype:' + def.id);
          };
          var ap = q('#gApprove');
          if (ap) ap.onclick = function () {
            var r = window.QShift.approve({ shiftId: cur.id, approver: q('#gApprName').value, approverRole: q('#gApprRole').value,
              action: q('#gApprAction').value, note: q('#gApprNote').value });
            if (!r.ok) { alert(r.msg); return; }
            alert('اتعمدت: ' + r.settlement.action + ' ' + Math.round(r.settlement.difference) + ' — ' + r.settlement.status);
            window.__qarar2.go('gtype:' + def.id);
          };
          var sg = q('#gStGo');
          if (sg) sg.onclick = function () {
            var sku = (q('#gStSku').value || '').trim();
            if (!sku) return;
            var r = window.QRetail.stocktake({ entries: [{ sku: sku, counted: num(q('#gStCount').value), reason: q('#gStReason').value }],
              approver: (q('#gStAppr') || {}).value });
            var line = r.stocktake.lines[0] || {};
            var m = q('#gStMsg');
            m.textContent = line.skipped ? line.skipped : ('مسجل ' + line.system + ' · العدّ ' + line.counted + ' · الفرق ' + line.diff);
            m.className = 'qdate-hint ' + (line.skipped ? 'bad' : 'ok');
          };
        }
      });
    };
    /* مرتجع مربوط بفاتورة أصلية: سطر بعينه، سعر الأصل، حالة الصنف، واعتماد للرد النقدي */
    document.querySelectorAll('[data-gret]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gret'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var invs = window.QRetail ? window.QRetail.invoices() : [];
        var mine = invs.filter(function (x) { return x.jobId === id || (j.client && x.client === j.client); });
        var pool = (mine.length ? mine : invs.slice(-10)).slice(-12).reverse();
        var opts = pool.map(function (x) { return '<option value="' + esc(x.no) + '">' + esc(x.no) + ' · ' + esc(x.client || '') + ' · ' + money(x.total) + '</option>'; }).join('');
        var attempt = retAttempt; /* مفتاح المحاولة يعيش عبر إعادة النقر وقفل/فتح المودال */
        attempt.busy = false; attempt.done = false; /* المفتاح والتوقيع يعيشوا عبر القفل/الفتح */
        window.QUI.modal({
          title: 'مرتجع', sub: (j.client || '') + ' · إشعار دائن مربوط بالفاتورة الأصلية', okText: 'سجّل المرتجع',
          body: '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:end">' +
            '<label><div class="fl">الفاتورة الأصلية</div><select class="input" id="gReInv">' + (opts || '<option value="">مفيش فواتير مسجلة</option>') + '</select></label>' +
            '<label><div class="fl">سطر الفاتورة</div><select class="input" id="gReLine"></select></label>' +
            '<label><div class="fl">الكمية</div><input class="input num" id="gReQty" value="1" inputmode="decimal"></label>' +
            '<label><div class="fl">حالة الصنف</div><select class="input" id="gReCond"><option>سليم</option><option>مفتوح</option><option>معيب</option><option>تالف</option></select></label>' +
            '<label><div class="fl">التسوية</div><select class="input" id="gReSettle"><option>رصيد للعميل</option><option>رد نقدي</option><option>بنفس وسيلة الدفع</option><option>استبدال</option></select></label>' +
            '<label><div class="fl">اعتماد (للرد النقدي أو الجرد)</div><input class="input" id="gReApprover" placeholder="اسم المعتمد"></label>' +
            '<label><div class="fl">سيريال (لو الصنف له)</div><input class="input" id="gReSerial"></label>' +
            '<label><div class="fl">سبب المرتجع</div><input class="input" id="gReReason"></label>' +
            '<label><div class="fl">بديل (للاستبدال)</div><input class="input" id="gReRepSku" placeholder="باركود/SKU البديل"></label>' +
            '<label><div class="fl">كمية البديل</div><input class="input num" id="gReRepQty" value="1" inputmode="decimal"></label></div>' +
            '<div id="gReInfo" class="qdate-hint"></div>' +
            '<div class="qm-note" style="margin-top:10px">الافتراضي رصيد للعميل. الرد النقدي استثناء باعتماد، والرد بيرجع بنفس وسيلة الدفع الأصلية. الصنف التالف أو المفتوح بيروح حجر/هالك مش للمتاح. الفاتورة الأصلية ماتتلمسش.</div>' +
            '<button class="btn sm ghost" id="gReNoInv" style="margin-top:8px">مرتجع من غير فاتورة (رصيد بس + اعتماد)</button>',
          onMount: function (h) {
            var fillLines = function () {
              var inv = window.QRetail.invoice(h.querySelector('#gReInv').value);
              var sel = h.querySelector('#gReLine');
              if (!inv) { sel.innerHTML = ''; h.querySelector('#gReInfo').textContent = ''; return; }
              sel.innerHTML = (inv.lines || []).map(function (l, i) {
                var back = window.QRetail.returnedQty(inv.no, l.lineId);
                return '<option value="' + esc(l.lineId) + '">' + esc(l.label) + ' · مباع ' + fmt(l.qty) + ' · مترجع ' + fmt(back) + ' · ' + money(l.unitNet) + '</option>';
              }).join('');
              var pay = (inv.payments || []).map(function (pp) { return esc(pp.method) + ' ' + money(pp.amount); }).join(' · ');
              h.querySelector('#gReInfo').textContent = 'دفع: ' + pay + ' · ضريبة ' + money(inv.vat) + ' · خصم منبع ' + money(inv.wht) + ' · بتاريخ ' + arD(inv.at);
            };
            h.querySelector('#gReInv').onchange = fillLines;
            fillLines();
            h.querySelector('#gReNoInv').onclick = function () {
              niAttempt.busy = false; niAttempt.done = false; /* المفتاح والتوقيع يعيشوا عبر القفل/الفتح */
              window.QUI.modal({
                title: 'مرتجع من غير فاتورة', sub: 'رصيد بس · بأقل سعر بيع للصنف في الفترة الأخيرة · باعتماد', okText: 'سجّل',
                body: '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;align-items:end">' +
                  '<label><div class="fl">باركود أو SKU</div><input class="input" id="gNiSku"></label>' +
                  '<label><div class="fl">الكمية</div><input class="input num" id="gNiQty" value="1" inputmode="decimal"></label>' +
                  '<label><div class="fl">العميل</div><input class="input" id="gNiClient" value="' + esc(j.client || '') + '"></label>' +
                  '<label><div class="fl">حالة الصنف</div><select class="input" id="gNiCond"><option>سليم</option><option>مفتوح</option><option>معيب</option><option>تالف</option></select></label>' +
                  '<label><div class="fl">اعتماد مدير</div><input class="input" id="gNiApprover"></label>' +
                  '<label><div class="fl">السبب</div><input class="input" id="gNiReason"></label></div>',
                onOk: function (hh) {
                  if (niAttempt.busy || niAttempt.done) return false;
                  var niPayload = { sku: hh.querySelector('#gNiSku').value, qty: num(hh.querySelector('#gNiQty').value),
                    client: hh.querySelector('#gNiClient').value, condition: hh.querySelector('#gNiCond').value,
                    approver: hh.querySelector('#gNiApprover').value, reason: hh.querySelector('#gNiReason').value };
                  /* نفس البيانات = نفس المفتاح حتى بعد قفل/فتح المودال (duplicate
                     في الخلفية)، وأي تغيير = محاولة جديدة مشروعة */
                  niPayload.idemKey = niAttempt.keyFor(JSON.stringify(niPayload));
                  niAttempt.busy = true;
                  var r;
                  try { r = window.QRetail.retNoInvoice(niPayload); } finally { niAttempt.busy = false; }
                  if (!r.ok) { alert(r.msg); return false; }
                  if (r.warning) {
                    alert('إشعار ' + r.creditNote.creditNote + ' اتسجل.\n⚠ ' + r.warning +
                      '\nبعد ما تتحل مشكلة الخزنة اضغط «سجّل» تاني بنفس البيانات — الإشعار مش هيتكرر.');
                    return false;
                  }
                  niAttempt.done = true;
                  alert((r.duplicate ? 'الإشعار ده كان متسجل قبل كده: ' : 'إشعار ') + r.creditNote.creditNote +
                    (r.creditNote.creditBalance != null ? ' · رصيد العميل بقى ' + Math.round(r.creditNote.creditBalance) : ''));
                  window.__qarar2.go('gtype:' + def.id);
                }
              });
            };
          },
          onOk: function (h) {
            if (attempt.busy || attempt.done) return false; /* نقر مزدوج/إعادة دخول أثناء التنفيذ أو بعد نجاح */
            var inv = h.querySelector('#gReInv').value;
            if (!inv) { alert('مفيش فاتورة أصلية — استخدم «مرتجع من غير فاتورة»'); return false; }
            var payload = { invoiceNo: inv, lineId: h.querySelector('#gReLine').value,
              qty: num(h.querySelector('#gReQty').value), condition: h.querySelector('#gReCond').value,
              settle: h.querySelector('#gReSettle').value, approver: h.querySelector('#gReApprover').value,
              serial: h.querySelector('#gReSerial').value, reason: h.querySelector('#gReReason').value,
              foodNoShelf: !!(def.food && def.food.enabled),
              windowDays: (def.returns && def.returns.windowDays) || 14,
              replacement: { sku: h.querySelector('#gReRepSku') ? h.querySelector('#gReRepSku').value : '',
                qty: h.querySelector('#gReRepQty') ? num(h.querySelector('#gReRepQty').value) : 0 } };
            /* نفس المدخلات = نفس المفتاح (إعادة المحاولة duplicate)، وأي تغيير = محاولة جديدة */
            payload.idemKey = attempt.keyFor(JSON.stringify(payload));
            attempt.busy = true;
            var r;
            try { r = window.QRetail.ret(payload); } finally { attempt.busy = false; }
            if (!r.ok) { alert(r.msg); return false; }
            var c = r.creditNote;
            if (r.warning) {
              /* الإشعار اتسجل وحركة الدرج معلّقة: المودال يفضل مفتوح، ونفس
                 البيانات بنفس المفتاح تعيد حركة الخزنة بس من غير إشعار تاني */
              alert('إشعار ' + c.creditNote + ' اتسجل على ' + c.invoiceNo + '.\n⚠ ' + r.warning +
                '\nبعد ما تتحل مشكلة الخزنة اضغط «سجّل المرتجع» تاني بنفس البيانات — الإشعار مش هيتكرر.');
              return false;
            }
            attempt.done = true;
            attempt.reset(); /* المفتاح يتجدد للمحاولة الجاية؛ done بيقفل المودال ده */
            alert((r.duplicate ? 'الإشعار ده كان متسجل قبل كده: ' : 'إشعار ') + c.creditNote + ' على ' + c.invoiceNo + ' · ' + Math.round(c.refundTotal) + ' (' + c.settle + ')' +
              (c.stockNote ? ' · ' + c.stockNote : '') + (c.creditBalance != null ? ' · رصيد العميل ' + Math.round(c.creditBalance) : ''));
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    /* اعتماد السعر: بوابة الانتقال اللي بتطلب اعتماد مش بتفتح غيره */
    document.querySelectorAll('[data-gappr]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gappr'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        if (j.approved) { alert('السعر معتمد بالفعل: ' + Math.round(j.approvedTotal || 0)); return; }
        var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
        t.approved = true; t.approvedTotal = total(def, t); t.approvedAt = new Date().toISOString();
        t.approvedBy = (window.QSec ? window.QSec.me().name : '');
        save(def.id, q);
        if (window.QSec) window.QSec.audit('اعتماد سعر ' + Math.round(t.approvedTotal) + ' — ' + def.name, { module: def.id });
        window.__qarar2.go('gtype:' + def.id);
      };
    });
    /* بنود منفذة (boq): الكمية المنفذة × السعر — المستحق على اللي اتنفذ/اتسلّم */
    document.querySelectorAll('[data-gboq]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gboq'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var lines = (j.boq || []).map(function (l, i) {
          return '<tr><td>' + esc(l.desc || '') + '</td><td class="num">' + num(l.qty) + '</td><td class="num">' + num(l.done) + '</td>' +
            '<td class="num">' + money(l.price) + '</td><td class="num">' + money(num(l.done) * num(l.price)) + '</td><td><button class="btn sm ghost" data-bdel="' + i + '">شيل</button></td></tr>';
        }).join('');
        window.QUI.modal({
          title: 'بنود منفذة', sub: 'المستحق بيتحسب على الكمية المنفذة (تسليم جزئي)', okText: 'تمام',
          body: '<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:8px;align-items:end">' +
            '<label><div class="fl">البند</div><input class="input" id="gbDesc"></label>' +
            '<label><div class="fl">الكمية</div><input class="input num" id="gbQty" value="1" inputmode="decimal"></label>' +
            '<label><div class="fl">المنفذ</div><input class="input num" id="gbDone" value="0" inputmode="decimal"></label>' +
            '<label><div class="fl">سعر الوحدة</div><input class="input num" id="gbPrice" inputmode="decimal"></label></div>' +
            '<button class="btn sm primary" id="gbAdd" style="margin-top:8px">ضيف بند</button>' +
            '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>البند</th><th>كمية</th><th>منفذ</th><th>سعر</th><th>المستحق</th><th></th></tr></thead><tbody>' + (lines || '<tr><td colspan="6" style="padding:10px;color:var(--text-2)">مفيش بنود لسه.</td></tr>') + '</tbody></table>',
          onMount: function (h) {
            h.querySelector('#gbAdd').onclick = function () {
              var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
              var d = (h.querySelector('#gbDesc').value || '').trim();
              if (!d) { alert('اكتب اسم البند'); return; }
              t.boq = t.boq || [];
              t.boq.push({ id: uid('BQ'), desc: d, qty: num(h.querySelector('#gbQty').value), done: num(h.querySelector('#gbDone').value), price: num(h.querySelector('#gbPrice').value) });
              save(def.id, q);
              window.__qarar2.go('gtype:' + def.id);
            };
            h.querySelectorAll('[data-bdel]').forEach(function (bb) {
              bb.onclick = function () {
                var i = Number(bb.getAttribute('data-bdel'));
                var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
                t.boq.splice(i, 1); save(def.id, q);
                window.__qarar2.go('gtype:' + def.id);
              };
            });
          }
        });
      };
    });
    /* نسخ عرض السعر */
    document.querySelectorAll('[data-gquote]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gquote'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
        t.quotes = t.quotes || [];
        var cur = total(def, t);
        var html = (t.quotes.length ? t.quotes.map(function (v, i) {
          return '<tr><td>نسخة ' + (i + 1) + '</td><td class="num">' + money(v.total) + '</td><td>' + esc(window.QAr ? window.QAr.date(v.at) : '') + '</td><td>' + (v.approved ? '<span class="tag ok">معتمد</span>' : '—') + '</td></tr>';
        }).join('') : '') ;
        window.QUI.modal({
          title: 'عرض السعر ونسخه', sub: 'كل اعتماد بيقفل نسخة — التعديل بعد كده بيطلع نسخة جديدة', okText: 'اعتمد النسخة الحالية',
          body: '<div class="qm-note">السعر الحالي: <b>' + money(cur) + '</b></div>' +
            '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>النسخة</th><th>الإجمالي</th><th>التاريخ</th><th>الحالة</th></tr></thead><tbody>' + (html || '<tr><td colspan="4" style="padding:10px;color:var(--text-2)">مفيش نسخ لسه.</td></tr>') + '</tbody></table>',
          onOk: function () {
            t.quotes.push({ total: cur, at: new Date().toISOString(), approved: true, by: (window.QSec ? window.QSec.me().name : '') });
            t.approved = true; t.approvedTotal = cur; t.approvedAt = new Date().toISOString();
            save(def.id, q);
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    /* حجز خامات من المخزون */
    document.querySelectorAll('[data-gres]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gres'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var list = window.QStock ? window.QStock.list() : [];
        var rows = list.map(function (it) {
          return '<tr><td>' + esc(it.name) + '</td><td class="num">' + num(it.qty) + '</td><td class="num">' + num(it.reserved) + '</td><td class="num"><b>' + num(it.available) + '</b></td></tr>';
        }).join('');
        window.QUI.modal({
          title: 'حجز خامات', sub: 'المتاح = الموجود − المحجوز لشغل تاني', okText: 'احجز',
          body: '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:end">' +
            '<label><div class="fl">الخامة</div><input class="input" id="gsName" placeholder="اسم الخامة"></label>' +
            '<label><div class="fl">الكمية</div><input class="input num" id="gsQty" value="1" inputmode="decimal"></label>' +
            '<label><div class="fl">أو ضيف خامة للمخزون: الكمية</div><input class="input num" id="gsNewQty" inputmode="decimal"></label></div>' +
            '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>الخامة</th><th>موجود</th><th>محجوز</th><th>متاح</th></tr></thead><tbody>' + (rows || '<tr><td colspan="4" style="padding:10px;color:var(--text-2)">المخزون فاضي.</td></tr>') + '</tbody></table>',
          onOk: function (h) {
            var nm = (h.querySelector('#gsName').value || '').trim();
            if (!nm) return;
            if (!window.QStock.of(nm) && h.querySelector('#gsNewQty').value) {
              window.QStock.add({ name: nm, qty: num(h.querySelector('#gsNewQty').value), unit: 'متر' });
            }
            var r = window.QStock.reserve(nm, num(h.querySelector('#gsQty').value), id);
            if (!r.ok) { alert(r.msg); return; }
            var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
            t.reserved = t.reserved || [];
            t.reserved.push({ name: nm, qty: num(h.querySelector('#gsQty').value), at: new Date().toISOString() });
            save(def.id, q);
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    /* بنود البيع/القطع: الكمية × السعر والتكلفة */
    document.querySelectorAll('[data-glines]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-glines'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var lines = (j.parts || []).map(function (l, i) {
          return '<tr><td>' + esc(l.name) + '</td><td class="num">' + num(l.qty) + '</td><td class="num">' + money(l.price) + '</td>' +
            '<td class="num">' + money(num(l.cost) * num(l.qty)) + '</td><td><button class="btn sm ghost" data-del="' + i + '">شيل</button></td></tr>';
        }).join('');
        window.QUI.modal({
          title: 'بنود ' + (def.terms.job || 'الشغلة'), sub: 'الكمية × السعر، والتكلفة من سعر الشراء', okText: 'تمام',
          body: '<div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr;gap:8px;align-items:end">' +
            '<label><div class="fl">باركود أو SKU (بيملا لوحده)</div><input class="input" id="glCode"></label>' +
            '<label><div class="fl">الصنف</div><input class="input" id="glName"></label>' +
            '<label><div class="fl">الكمية</div><input class="input num" id="glQty" value="1" inputmode="decimal"></label>' +
            '<label><div class="fl">سعر البيع</div><input class="input num" id="glPrice" inputmode="decimal"></label>' +
            '<label><div class="fl">سعر الشراء</div><input class="input num" id="glCost" inputmode="decimal"></label></div>' +
            '<button class="btn sm primary" id="glAdd" style="margin-top:8px">ضيف بند</button>' +
            '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>الصنف</th><th>كمية</th><th>سعر</th><th>تكلفة</th><th></th></tr></thead><tbody>' + (lines || '<tr><td colspan="5" style="padding:10px;color:var(--text-2)">مفيش بنود لسه.</td></tr>') + '</tbody></table>',
          onMount: function (h) {
            var codeEl = h.querySelector('#glCode');
            if (codeEl) codeEl.onchange = function () {
              var it = window.QItems ? window.QItems.find(codeEl.value) : null;
              if (!it) return;
              h.querySelector('#glName').value = window.QItems.label(it);
              var ct = j.kind || (j.custom && j.custom.kind) || '';
              h.querySelector('#glPrice').value = window.QItems.priceFor(it, ct);
              h.querySelector('#glCost').value = num(it.cost);
            };
            h.querySelector('#glAdd').onclick = function () {
              var nm = (h.querySelector('#glName').value || '').trim();
              var qy = num(h.querySelector('#glQty').value), pr = num(h.querySelector('#glPrice').value), cs = num(h.querySelector('#glCost').value);
              if (!nm || !qy) { alert('اكتب اسم الصنف والكمية'); return; }
              var codeVal = (h.querySelector('#glCode').value || '').trim();
              var matched = (codeVal && window.QItems) ? window.QItems.find(codeVal) : null;
              var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
              if (matched && def.food && def.food.enabled && window.QFood) {
                var avail = window.QFood.batches(matched.sku).reduce(function (a, b) { return a + num(b.qty); }, 0);
                if (avail < qy) { alert('تشغيلات «' + window.QItems.label(matched) + '» فيها ' + avail + ' بس — البيع بيخصم من الأقرب انتهاءً'); return; }
              }
              if (matched) {
                var sres = window.QRetail.sell({ jobId: id, client: t.client, customerType: t.kind || (t.custom && t.custom.kind) || '',
                  lines: [{ sku: matched.sku, qty: qy, price: pr }] });
                if (!sres.ok) { alert(sres.msg); return; }
                if (def.food && def.food.enabled && window.QFood) {
                  var fefo = window.QFood.consumeFefo(matched.sku, qy);
                  if (!fefo.ok) { alert(fefo.msg); }
                }
              }
              t.parts = t.parts || [];
              t.parts.push({ id: uid('LN'), name: nm, qty: qy, price: pr, cost: cs, unit: 'قطعة', sku: matched ? matched.sku : '' });
              save(def.id, q);
              h.querySelector('#glName').value = ''; h.querySelector('#glPrice').value = ''; h.querySelector('#glCost').value = '';
              window.__qarar2.go('gtype:' + def.id);
            };
            h.querySelectorAll('[data-del]').forEach(function (bb) {
              bb.onclick = function () {
                var i = Number(bb.getAttribute('data-del'));
                var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
                var pt = (t.parts || [])[i];
                if (pt && pt.sku && window.QItems) {
                  var mi = window.QItems.find(pt.sku);
                  if (mi) window.QItems.adjustStock(mi.id, num(pt.qty), 'حذف بند بيع', id);
                }
                t.parts.splice(i, 1); save(def.id, q);
                window.__qarar2.go('gtype:' + def.id);
              };
            });
          }
        });
      };
    });
    /* تكاليف من التعريف (إهلاك/يوم، صيانة، نقل خارجي) */
    document.querySelectorAll('[data-gcost]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gcost'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var inputs = ((def.cost || {}).costInputs) || [];
        var body = inputs.map(function (ci) {
          return '<label style="display:block;margin-top:8px"><div class="fl">' + esc(ci.label) + '</div>' +
            '<input class="input num" data-ck="' + esc(ci.key) + '" value="' + num((j.costs || {})[ci.key]) + '" inputmode="decimal"></label>';
        }).join('') + '<div class="qm-note" style="margin-top:10px">التكلفة دي بتدخل حساب الهامش على طول — من غيرها الهامش بيطلع = السعر كامل وده مضلل.</div>';
        window.QUI.modal({
          title: 'تكاليف الشغلة', sub: (j.kind || '') + ' · ' + (j.client || ''), okText: 'احفظ',
          body: body,
          onOk: function (h) {
            var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
            t.costs = t.costs || {};
            h.querySelectorAll('[data-ck]').forEach(function (inp) { t.costs[inp.getAttribute('data-ck')] = num(inp.value); });
            save(def.id, q);
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    document.querySelectorAll('[data-gtest]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gtest'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var recs = j.tests || [];
        var rows = (def.tests || []).map(function (t) {
          var cur = recs.filter(function (x) { return x.key === t.key || x.name === t.name; })[0] || {};
          return '<label style="display:block;margin-top:8px"><div class="fl">' + esc(t.name) + ' (' + esc(t.unit || '') + ')' +
            (t.passMin != null ? ' — النجاح ≥ ' + t.passMin : '') + (t.passMax != null ? ' — النجاح ≤ ' + t.passMax : '') + '</div>' +
            '<input class="input num" data-tk="' + esc(t.key || t.name) + '" value="' + (cur.value != null ? cur.value : '') + '" inputmode="decimal"></label>';
        }).join('');
        window.QUI.modal({
          title: 'تسجيل الفحص', sub: 'الحدود من تعريف النوع', okText: 'سجّل',
          body: rows,
          onOk: function (h) {
            var q = load(def.id), t2 = q.jobs.filter(function (x) { return x.id === id; })[0];
            t2.tests = t2.tests || [];
            h.querySelectorAll('[data-tk]').forEach(function (inp) {
              var key = inp.getAttribute('data-tk');
              var td = (def.tests || []).filter(function (x) { return (x.key || x.name) === key; })[0] || { name: key };
              var v = num(inp.value);
              var ex = t2.tests.filter(function (x) { return x.key === key; })[0];
              var rec = { key: key, name: td.name, unit: td.unit || '', value: v, at: new Date().toISOString(), by: (window.QSec ? window.QSec.me().name : '') };
              if (ex) { ex.value = v; ex.at = rec.at; } else t2.tests.push(rec);
            });
            save(def.id, q);
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    document.querySelectorAll('[data-gasset]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gasset'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var avail = window.QAssets ? window.QAssets.available(j.kind, def.id) : [];
        var opts = avail.map(function (a) { return '<option value="' + esc(a.serial) + '">' + esc(a.serial) + '</option>'; }).join('');
        window.QUI.modal({
          title: 'معدة الشغل', sub: (j.kind || '') + ' · ' + (j.client || ''), okText: 'اخرج المعدة',
          body: '<label><div class="fl">من المتاح في السجل (' + fmt(avail.length) + ')</div><select class="input" id="gAssetSel">' + (opts || '<option value="">مفيش معدة متاحة</option>') + '</select></label>' +
            '<label style="display:block;margin-top:10px"><div class="fl">أو سيريال جديد يتضاف للسجل</div><input class="input" id="gAssetNew" placeholder="مثال: GEN-5001"></label>' +
            '<div class="qm-note" style="margin-top:10px">المعدة الواحدة ماتخرجش لعميلين في نفس الوقت — السجل بيرفض.</div>',
          onOk: function (h) {
            var serial = (h.querySelector('#gAssetNew').value || '').trim() || h.querySelector('#gAssetSel').value;
            if (!serial) return;
            var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
            if (!window.QAssets.of(serial)) {
              var add = window.QAssets.add({ serial: serial, kind: j.kind, typeId: def.id });
              if (!add.ok) { alert(add.msg); return; }
            }
            var r = window.QAssets.out(serial, id);
            if (!r.ok) { alert(r.msg); return; }
            t.rentalAsset = { serial: serial, kind: j.kind, at: new Date().toISOString() };
            save(def.id, q);
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    document.querySelectorAll('[data-gdep]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gdep'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var bal = window.QDeposit ? window.QDeposit.balanceOfJob(id) : 0;
        var movs = window.QDeposit ? window.QDeposit.movements({ jobId: id }) : [];
        var hist = movs.slice(-4).map(function (m) {
          return '<div style="display:flex;gap:8px;font-size:11.5px;padding:4px 0;border-bottom:1px solid var(--border)">' +
            '<span class="tag">' + esc(window.QDeposit.KINDS[m.kind].label) + '</span><span class="num">' + money(m.amount) + '</span>' +
            '<span style="color:var(--text-3)">رصيد بعدها ' + money(m.balanceAfter) + '</span></div>';
        }).join('');
        var methods = ['كاش', 'تحويل', 'محفظة'].map(function (x) { return '<option>' + x + '</option>'; }).join('');
        var body = bal > 0.001
          ? '<div class="qm-note">الرصيد المحجوز على الشغل: <b>' + money(bal) + '</b></div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:10px">' +
            '<label><div class="fl">رد للعميل</div><input class="input num" id="gRef" value="' + num(bal) + '" inputmode="decimal"></label>' +
            '<label><div class="fl">خصم تلف</div><input class="input num" id="gDmg" value="0" inputmode="decimal"></label>' +
            '<label><div class="fl">خصم مستحق إيجار</div><input class="input num" id="gDue" value="0" inputmode="decimal"></label>' +
            '<label><div class="fl">مصادرة</div><input class="input num" id="gFor" value="0" inputmode="decimal"></label>' +
            '<label><div class="fl">وسيلة الرد</div><select class="input" id="gRefM">' + methods + '</select></label>' +
            '<label><div class="fl">سبب الخصم (مطلوب لو فيه خصم)</div><input class="input" id="gReason"></label></div>' +
            '<div class="qm-note" style="margin-top:10px">المخصوم بس هو اللي بيتحول إيراد تعويض، وفي لحظة التسوية. الحركات ماتتعدلش — الغلطة بتتصلح بحركة عكسية.</div>' +
            (hist ? '<div style="margin-top:10px"><div class="fl">آخر الحركات</div>' + hist + '</div>' : '')
          : '<label><div class="fl">مبلغ التأمين المحجوز</div><input class="input num" id="gHold" value="' + num(def.rental && def.rental.depositDefault) + '" inputmode="decimal"></label>' +
            '<label style="display:block;margin-top:10px"><div class="fl">وسيلة السداد</div><select class="input" id="gHoldM">' + methods + '</select></label>' +
            '<div class="qm-note" style="margin-top:10px">الحجز مش إيراد: النقدية تزيد والتزام «تأمينات عملاء» يزيد بنفس المبلغ.</div>' +
            (hist ? '<div style="margin-top:10px"><div class="fl">حركات سابقة</div>' + hist + '</div>' : '');
        window.QUI.modal({
          title: 'تأمين الشغل', sub: (j.kind || '') + ' · ' + (j.client || ''), okText: bal > 0.001 ? 'سوّي' : 'احجز',
          body: body,
          onOk: function (h) {
            if (bal > 0.001) {
              var r = window.QDeposit.settle({
                jobId: id, client: j.client, serial: (j.rentalAsset || {}).serial || '',
                refund: num(h.querySelector('#gRef').value), damage: num(h.querySelector('#gDmg').value),
                dueOffset: num(h.querySelector('#gDue').value), forfeit: num(h.querySelector('#gFor').value),
                reason: h.querySelector('#gReason').value, refundMethod: h.querySelector('#gRefM').value
              });
              if (!r.ok) { alert(r.msg); return; }
              if (r.over) alert('التلف أكبر من التأمين — اتقفل التأمين كله، والفرق ' + Math.round(r.over) + ' ج بقى مستحق على العميل.');
            } else {
              var r2 = window.QDeposit.hold({ jobId: id, amount: num(h.querySelector('#gHold').value), client: j.client,
                serial: (j.rentalAsset || {}).serial || '', typeId: def.id, method: h.querySelector('#gHoldM').value });
              if (!r2.ok) { alert(r2.msg); return; }
            }
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    document.querySelectorAll('[data-gext]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gext'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        window.QUI.modal({
          title: 'تمديد المدة', sub: 'الأيام الحالية: ' + num(j.days) + ' · اعتماد بعد ' + num(def.rental && def.rental.extendApprovalAfter) + ' يوم', okText: 'مدّد',
          body: '<label><div class="fl">عدد أيام التمديد</div><input class="input num" id="gExt" value="1" inputmode="decimal"></label>' +
            '<div class="qm-note" style="margin-top:10px">السعر بيتحسب من سعر اليوم × إجمالي الأيام بعد التمديد.</div>',
          onOk: function (h) {
            var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
            var r = window.QRental.extend(t, num(h.querySelector('#gExt').value), def);
            if (!r.ok) { alert(r.msg); return; }
            save(def.id, q);
            if (r.needsApproval) alert('التمديد عدّى الحد — محتاج اعتماد مدير الفرع قبل ما يتحسب.');
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    document.querySelectorAll('[data-gside]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gside'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var list = def.sideStates || [];
        var btns = list.map(function (st) {
          return '<button class="btn sm' + (j.side && j.side.key === st.key ? ' primary' : '') + '" data-set="' + esc(st.key) + '">' + esc(st.label) + '</button>';
        }).join(' ');
        window.QUI.modal({
          title: 'حالة جانبية', sub: 'الحالات من تعريف النوع — المرحلة الحالية: ' + j.stage, okText: 'تمام',
          body: '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' + btns + '</div>' +
            (j.side ? '<button class="btn sm ghost" id="gSideBack">رجوع للمرحلة «' + esc(j.stage) + '»</button>' : '') +
            '<div class="qm-note" style="margin-top:10px">' + (j.side ? 'الشغلة دلوقتي: ' + esc(j.side.label) + ' — مفيش انتقال مراحل وهي في الحالة دي.' : 'مفيش حالة جانبية مفعّلة.') + '</div>',
          onMount: function (h) {
            h.querySelectorAll('[data-set]').forEach(function (bb) {
              bb.onclick = function () {
                var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
                var key = bb.getAttribute('data-set');
                var sd = list.filter(function (x) { return x.key === key; })[0] || { key: key, label: key };
                t.side = { key: sd.key, label: sd.label, at: new Date().toISOString(), by: (window.QSec ? window.QSec.me().name : '') };
                t.sideLog = t.sideLog || [];
                t.sideLog.push({ key: sd.key, label: sd.label, at: t.side.at });
                save(def.id, q);
                if (window.QSec) window.QSec.audit('حالة جانبية على شغلة: ' + sd.label, { module: def.id });
                window.__qarar2.go('gtype:' + def.id);
              };
            });
            var back = h.querySelector('#gSideBack');
            if (back) back.onclick = function () {
              var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
              t.sideLog = t.sideLog || [];
              if (t.side) t.sideLog.push({ key: t.side.key, label: 'رجوع من ' + t.side.label, at: new Date().toISOString() });
              t.side = null;
              save(def.id, q);
              window.__qarar2.go('gtype:' + def.id);
            };
          }
        });
      };
    });
    document.querySelectorAll('[data-grcp]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-grcp'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var txt = receiptText(def, j);
        var gate = receiptGate(j);
        window.QUI.modal({
          title: 'إيصال ورسالة العميل', sub: 'كل سطر جاي من تعريف النوع وبيانات الشغلة', okText: 'تمام',
          body: '<pre id="gRcpTxt" style="white-space:pre-wrap;font-size:12.5px;line-height:1.9;background:rgba(255,255,255,.03);border:1px solid var(--border);border-radius:10px;padding:12px;margin:0">' + esc(txt) + '</pre>' +
            '<div style="display:flex;gap:8px;margin-top:10px;align-items:center"><button class="btn sm primary" id="gRcpCopy"' +
            (gate.ok ? '' : ' disabled aria-disabled="true" title="' + esc(gate.msg) + '"') + '>انسخ النص</button>' +
            '<span class="qdate-hint' + (gate.ok ? '' : ' bad') + '" id="gRcpMsg">' + esc(gate.msg) + '</span></div>' +
            '<div class="qm-note" style="margin-top:8px">الإرسال على واتساب من البرنامج محتاج سيرفر (قريب) — انسخ النص وابعته من موبايلك.</div>',
          onMount: function (h) {
            h.querySelector('#gRcpCopy').onclick = function () {
              /* إعادة فحص لحظة النقر: إزالة disabled/نقر قسري أو حالة
                 اتغيرت بعد فتح المودال ما تفتحش النسخ — صفر clipboard */
              var g2 = receiptGate(j);
              if (!g2.ok) {
                var m = h.querySelector('#gRcpMsg');
                if (m) { m.textContent = g2.msg; m.className = 'qdate-hint bad'; }
                return;
              }
              var t = txt;
              try {
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t);
                else { var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove(); }
                h.querySelector('#gRcpMsg').textContent = 'اتنسخ — الصقه في واتساب';
                h.querySelector('#gRcpMsg').className = 'qdate-hint ok';
              } catch (e) { h.querySelector('#gRcpMsg').textContent = 'النسخ مش متاح — حدد النص وانسخه'; h.querySelector('#gRcpMsg').className = 'qdate-hint bad'; }
            };
          }
        });
      };
    });
    document.querySelectorAll('[data-gassign]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gassign'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        window.QUI.modal({
          title: 'إسناد الشغلة لفني', sub: (j.kind || def.name) + ' · ' + (j.client || ''), okText: 'أسند',
          body: '<label><div class="fl">اسم الفني</div><input class="input" id="gAsg" value="' + esc((j.assignedTo && j.assignedTo.name) || '') + '" placeholder="اسم الفني"></label>' +
            '<div class="qm-note" style="margin-top:10px">الفني بيشوف شغلاته المسندة بس: ينقل المراحل ويسجل الإثبات والاختبارات، ومن غير أسعار.</div>',
          onOk: function (h) {
            var nm = (h.querySelector('#gAsg').value || '').trim();
            var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
            if (!t) return;
            t.assignedTo = nm ? { name: nm, at: new Date().toISOString(), by: (window.QSec ? window.QSec.me().name : '') } : null;
            save(def.id, q);
            if (window.QSec) window.QSec.audit((nm ? 'أسند شغلة لـ ' + nm : 'شال إسناد شغلة'), { module: def.id });
            window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
    document.querySelectorAll('[data-gproof]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gproof'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var persist = function (pf) { var q = load(def.id); var t = q.jobs.filter(function (x) { return x.id === id; })[0]; if (t) { t.proof = pf; save(def.id, q); } };
        window.QUI.modal({
          title: 'إثبات الإنجاز — ' + (j.kind || ''), sub: 'المكوّن الواحد اللي بيستخدمه كل الأنواع.', okText: 'إغلاق',
          body: window.QEngine ? window.QEngine.proofPanel(id, j.proof, persist, { jobType: def.id, branch: j.branch }) : '',
          onMount: function () { if (window.QEngine) window.QEngine.bindProof(id, j.proof, function (pf) { persist(pf); window.__qarar2.go('gtype:' + def.id); }, { jobType: def.id, branch: j.branch }); },
          onOk: function () { window.__qarar2.go('gtype:' + def.id); }
        });
      };
    });
    document.querySelectorAll('[data-gtime]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gtime'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var stages = def.stages.slice(0, Math.max(1, def.stages.length - 1));
        var rows = window.QEngine ? window.QEngine.stageRows(j, stages) : '';
        var btns = stages.map(function (st) {
          var cur = (j.timing || {})[st] || {};
          if (!cur.start) return '<button class="btn sm" data-tstart="' + esc(st) + '">ابدأ ' + esc(st) + '</button>';
          if (!cur.end) return '<button class="btn sm primary" data-tend="' + esc(st) + '">اقفل ' + esc(st) + '</button>';
          return '<span class="chip">' + esc(st) + ' خلصت</span>';
        }).join(' ');
        window.QUI.modal({
          title: 'وقت المراحل', sub: 'المراحل من التعريف: ' + def.stages.join(' ← '), okText: 'تمام',
          body: '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' + btns + '</div>' +
            '<table class="q-numrtl"><thead><tr><th>المرحلة</th><th>بدأت</th><th>خلصت</th><th>المدة</th></tr></thead><tbody>' + rows + '</tbody></table>' +
            '<div style="margin-top:10px;font-size:12px">الساعات المسجلة: <b>' + (window.QEngine ? window.QEngine.stageHours(j) : 0) + '</b></div>',
          onMount: function (h) {
            h.querySelectorAll('[data-tstart]').forEach(function (bb) { bb.onclick = function () { var q = load(def.id); var t = q.jobs.filter(function (x) { return x.id === id; })[0]; window.QEngine.stageStart(t, bb.getAttribute('data-tstart')); save(def.id, q); }; });
            h.querySelectorAll('[data-tend]').forEach(function (bb) { bb.onclick = function () { var q = load(def.id); var t = q.jobs.filter(function (x) { return x.id === id; })[0]; window.QEngine.stageEnd(t, bb.getAttribute('data-tend')); save(def.id, q); }; });
          },
          onOk: function () { window.__qarar2.go('gtype:' + def.id); }
        });
      };
    });
    document.querySelectorAll('[data-gpay]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-gpay'), p = load(def.id);
        var j = p.jobs.filter(function (x) { return x.id === id; })[0]; if (!j) return;
        var I = inv(def, j);
        var methods = (window.QEngine ? window.QEngine.PAY_METHODS : ['كاش']).map(function (m) { return '<option>' + esc(m) + '</option>'; }).join('');
        window.QUI.modal({
          title: 'تحصيل', sub: 'الفاتورة ' + money(I.gross), okText: 'سجّل',
          body: '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">' +
            '<label><div class="fl">المبلغ</div><input class="input num" id="gpAmt" value="' + num(Math.max(0, I.gross - num(j.paid))) + '" inputmode="decimal"></label>' +
            '<label><div class="fl">وسيلة السداد</div><select class="input" id="gpMethod">' + methods + '</select></label></div>' +
            '<label style="display:block;margin-top:10px"><div class="fl">رقم شهادة الخصم</div><input class="input" id="gpCert"></label>',
          onOk: function (h) {
            var q = load(def.id), t = q.jobs.filter(function (x) { return x.id === id; })[0];
            t.collections = t.collections || [];
            t.collections.push({ id: uid('CO'), at: new Date().toISOString(), amount: num(h.querySelector('#gpAmt').value), method: h.querySelector('#gpMethod').value, certNo: h.querySelector('#gpCert').value.trim() });
            t.paid = num(t.paid) + num(h.querySelector('#gpAmt').value);
            save(def.id, q); window.__qarar2.go('gtype:' + def.id);
          }
        });
      };
    });
  }

  window.QGType = { render: view, bind: bind, load: load, save: save, total: total, cost: cost, inv: inv,
    stamp: stamp, stampState: stampState, diffText: diffText, submitAttempt: submitAttempt,
    pendingReturnsHtml: pendingReturnsHtml, bindPendingReturns: bindPendingReturns,
    pendingCanResume: pendingCanResume, receiptGate: receiptGate,
    resetAccountContext: resetAccountContext };
})();
