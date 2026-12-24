/* QARAR 2 — خطط النمو: زيادة مبيعات، زيادة مكسب، واحتفاظ بالعميل.
   الخطط جزء من تعريف النوع كبيانات (بلوك growth)، والمقاييس (metrics) بتتحسب مرة واحدة هنا
   من بيانات المحل الحقيقية، فمفيش كود مكرر في 83 نوع.
   كل خطة ليها شرط بيانات: لو البيانات مش كفاية، الخطة بتقول إيه الناقص بدل ما تخترع رقم. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n || 0)).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function todayISO() { return window.QDay ? window.QDay.iso() : new Date().toISOString().slice(0, 10); }
  function daysAgo(n) { var d = new Date(); d.setDate(d.getDate() - n); return window.QDay ? window.QDay.iso(d) : d.toISOString().slice(0, 10); }
  function head(t, d) { return '<div class="page-head"><div><h1>' + esc(t) + '</h1><div class="desc">' + esc(d) + '</div></div></div>'; }

  /* ربط نوع النشاط (v1..v78) بتعريف النوع (supermarket...) بالرقم — عشان الشاشات تلاقي نوعها
     حتى لو المستخدم اختار النشاط بس ومافتحش شاشة التعريف. */
  function typeFromVertical() {
    try {
      var c = window.QVerticals && window.QVerticals.current ? window.QVerticals.current() : null;
      if (!c || !c.id) return '';
      var m = String(c.id).match(/^v(\d+)$/);
      if (!m) return String(c.id);
      var no = Number(m[1]);
      var ks = window.QTypes && window.QTypes.list ? window.QTypes.list() : [];
      for (var i = 0; i < ks.length; i++) {
        var t = window.QTypes.get(ks[i]);
        if (t && Number(t.no) === no) return ks[i];
      }
    } catch (e) {}
    return '';
  }

  function currentTypeId() {
    try { if (window.__gtype) return window.__gtype; } catch (e) {}
    try { var tv = typeFromVertical(); if (tv) return tv; } catch (e) {}
    try { var k = load('type.current', ''); if (k) return k; } catch (e) {}
    return 'supermarket';
  }

  /* ===== المقاييس: كل واحد بيقرا من البيانات الحقيقية، أو بيقول إيه الناقص ===== */
  var METRICS = {
    /* عملاء ما اشتروش من مدة */
    lapsedCustomers: function (arg) {
      var days = num(arg) || 60;
      var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
      if (!invs.length) return { missing: 'مفيش فواتير مسجلة — سجّل بيع الأول عشان نعرف مين ما رجعش' };
      var from = daysAgo(days), last = {};
      invs.forEach(function (i) {
        var c = i.client || '';
        if (!c || c === 'عميل نقدي') return;
        if (!last[c] || String(i.at) > String(last[c])) last[c] = i.at;
      });
      var names = Object.keys(last).filter(function (c) { return String(last[c]).slice(0, 10) < from; });
      if (!Object.keys(last).length) return { missing: 'كل الفواتير باسم «عميل نقدي» — سجّل اسم العميل عشان نعرف مين ما رجعش' };
      return { value: names.length, names: names, unit: 'عميل', from: from };
    },
    /* مستحق على العملاء */
    dues: function () {
      var r = (window.QShop && window.QShop.receivables) ? window.QShop.receivables() : [];
      if (!r.length) return { value: 0, names: [], missing: 'مفيش مستحقات على العملاء — كل الفواتير مدفوعة' };
      return { value: r.reduce(function (a, x) { return a + x.due; }, 0), money: true, names: r.map(function (x) { return x.client; }) };
    },
    /* أصناف تحت حد الطلب */
    lowStock: function (arg) {
      var thr = num(arg) || 6;
      if (!window.QItems) return { missing: 'مفيش مخزون مسجل' };
      var items = window.QItems.list();
      if (!items.length) return { missing: 'ضيف أصنافك الأول عشان نحسب النواقص' };
      var low = items.filter(function (i) { return window.QItems.stockOf(i.id) <= thr; });
      return { value: low.length, items: low, unit: 'صنف', thr: thr };
    },
    /* مخزون راكد: بضاعة موجودة ومااتبيعتش من مدة */
    deadStock: function (arg) {
      var days = num(arg) || 45;
      if (!window.QItems || !window.QRetail) return { missing: 'مفيش مخزون ولا فواتير' };
      var items = window.QItems.list();
      if (!items.length) return { missing: 'ضيف أصنافك الأول' };
      var invs = window.QRetail.invoices() || [];
      if (!invs.length) return { missing: 'مفيش فواتير — محتاجين نعرف كل صنف اتباع امتى' };
      var from = daysAgo(days), sold = {};
      invs.forEach(function (i) {
        if (String(i.at).slice(0, 10) < from) return;
        (i.lines || []).forEach(function (l) { sold[l.sku] = true; });
      });
      var dead = items.filter(function (i) { return !sold[i.sku] && window.QItems.stockOf(i.id) > 0; });
      var val = dead.reduce(function (a, i) { return a + window.QItems.stockOf(i.id) * num(i.cost); }, 0);
      return { value: Math.round(val), money: true, items: dead, count: dead.length, days: days };
    },
    /* متوسط الفاتورة */
    avgBasket: function (arg) {
      var days = num(arg) || 30;
      var invs = ((window.QRetail && window.QRetail.invoices()) || []).filter(function (i) { return String(i.at).slice(0, 10) >= daysAgo(days); });
      if (invs.length < 5) return { missing: 'أقل من 5 فواتير في آخر ' + days + ' يوم — مش كفاية لحساب متوسط معتبر' };
      var total = invs.reduce(function (a, i) { return a + num(i.total); }, 0);
      return { value: Math.round(total / invs.length), money: true, count: invs.length };
    },
    /* أصناف هامشها ضعيف */
    thinMargin: function (arg) {
      var pct = num(arg) || 15;
      if (!window.QItems) return { missing: 'مفيش أصناف' };
      var items = window.QItems.list().filter(function (i) { return num(i.retail) > 0 && num(i.cost) > 0; });
      if (!items.length) return { missing: 'محتاج تسجل سعر الشراء لكل صنف عشان نحسب الهامش' };
      var thin = items.filter(function (i) { return (num(i.retail) - num(i.cost)) / num(i.retail) * 100 < pct; });
      return { value: thin.length, items: thin, pct: pct };
    },
    /* نسبة المرتجعات */
    returnRate: function (arg) {
      var days = num(arg) || 30;
      var invs = ((window.QRetail && window.QRetail.invoices()) || []).filter(function (i) { return String(i.at).slice(0, 10) >= daysAgo(days); });
      var cns = ((window.QRetail && window.QRetail.creditNotes()) || []).filter(function (c) { return String(c.at).slice(0, 10) >= daysAgo(days); });
      if (invs.length < 5) return { missing: 'أقل من 5 فواتير في آخر ' + days + ' يوم' };
      return { value: Math.round(cns.length / invs.length * 100), pct: true, count: cns.length, invs: invs.length };
    },
    /* المرضى اللي ماجوش من مدة */
    lapsedPatients: function (arg) {
      var days = num(arg) || 90;
      if (!window.QClinic) return { missing: 'شاشة العيادة مش محمّلة' };
      var c = window.QClinic.load();
      if (!c.patients.length) return { missing: 'مفيش مرضى مسجلين — أول حجز بيسجل المريض' };
      var from = daysAgo(days), names = [];
      c.patients.forEach(function (p) {
        var vs = c.visits.filter(function (v) { return v.pid === p.id && v.status === 'خلص'; });
        if (!vs.length) return;
        var last = vs.map(function (v) { return String(v.at || '').slice(0, 10); }).sort().pop();
        if (last < from) names.push(p.name);
      });
      return { value: names.length, names: names, unit: 'مريض', days: days };
    },
    /* عدم الحضور */
    noShow: function (arg) {
      var days = num(arg) || 60;
      if (!window.QClinic) return { missing: 'شاشة العيادة مش محمّلة' };
      var ap = window.QClinic.appts({}).filter(function (a) { return String(a.at).slice(0, 10) >= daysAgo(days); });
      if (ap.length < 5) return { missing: 'أقل من 5 حجوزات في آخر ' + days + ' يوم — مش كفاية' };
      var ns = ap.filter(function (a) { return a.status === 'لم يحضر' || a.status === 'ملغي'; });
      return { value: Math.round(ns.length / ap.length * 100), pct: true, count: ns.length, total: ap.length };
    },
    /* مستحق على المرضى */
    clinicDues: function () {
      if (!window.QClinic) return { missing: 'شاشة العيادة مش محمّلة' };
      var S = window.QClinic.stats();
      if (!S.charged) return { missing: 'مفيش زيارات مسجلة بمستحق' };
      return { value: Math.round(S.dues), money: true };
    },
    /* مقدم خدمة شغله قليل */
    idleProvider: function (arg) {
      var days = num(arg) || 14, minN = 3;
      if (!window.QClinic) return { missing: 'شاشة العيادة مش محمّلة' };
      var provs = window.QClinic.providers() || [];
      if (!provs.length) return { missing: 'سجّل مقدمي الخدمة في إعدادات العيادة' };
      var ap = window.QClinic.appts({}).filter(function (a) { return String(a.at).slice(0, 10) >= daysAgo(days); });
      if (!ap.length) return { missing: 'مفيش حجوزات في آخر ' + days + ' يوم' };
      var idle = provs.filter(function (p) { return ap.filter(function (a) { return a.provider === p.name; }).length < minN; });
      return { value: idle.length, names: idle.map(function (p) { return p.name; }), days: days };
    },
    /* شغل متأخر: مواعيد عدت ولسه محجوزة */
    lateAppts: function () {
      if (!window.QClinic) return { missing: 'شاشة العيادة مش محمّلة' };
      var today = todayISO();
      var late = window.QClinic.appts({}).filter(function (a) { return String(a.at).slice(0, 10) < today && a.status === 'محجوز'; });
      return { value: late.length, items: late };
    }
  };

  /* ===== الخطط: تعريف النوع بيقول أي مقياس وأي فعل ===== */
  function plans(typeId) {
    var t = window.QTypes && window.QTypes.get ? window.QTypes.get(typeId) : null;
    if (!t || !t.growth) return { ok: false, type: t, list: [] };
    return { ok: true, type: t, list: t.growth };
  }

  function evaluate(typeId) {
    var p = plans(typeId);
    return p.list.map(function (g) {
      var m = (METRICS[g.metric] || function () { return { missing: 'مقياس غير معروف: ' + g.metric }; })(g.arg);
      var ready = !m.missing && (m.value == null ? false : true);
      var minV = g.min == null ? 1 : num(g.min);
      if (ready && num(m.value) < minV) ready = false;
      var title = g.title || '';
      title = title.replace('{n}', m.value == null ? '؟' : fmt(m.value))
        .replace('{m}', m.value == null ? '؟' : (m.money ? money(m.value) : fmt(m.value)))
        .replace('{p}', m.value == null ? '؟' : fmt(m.value))
        .replace('{t}', fmt(m.thr || (g.arg || '')))
        .replace('{d}', fmt(m.days || (g.arg || '')));
      return { def: g, m: m, ready: ready, title: title, kind: g.kind || 'sales' };
    });
  }

  /* بوابة موجة 3 الموحدة لنسخ رسالة واتساب: فحصت القوالب الفعلية في
     js__types.js — الست رسائل واتساب الحالية عامة بلا {n}/{m}/{names}
     وبلا أرقام محل في نصها. رغم كده النسخ بيتقفل على وهمي/تالف،
     لسببين: (1) جاهزية الخطة نفسها جاية من مقياس على بيانات وهمية/
     تالفة، ورسائل المستحق بتأكد للمستلم «فيه مبلغ متبقي على حسابك»
     — تأكيد كاذب لو المستحق وهمي؛ (2) whatsText بيستبدل {n}/{m}/
     {names} لو أي قالب (نوع جديد/معدّل) حطها، فالنص المنسوخ ممكن
     يحمل أرقام وأسماء محل فعلًا. القفل داخل runPlan وضد النقر
     القسري على زر معطّل، وبيتعاد لحظة النسخ في onOk ضد تبدّل
     الحالة بعد فتح المودال: صفر مودال/حافظة/سجل فعل. «ناقص للحكم»
     (canJudge=false) لوحده ما يقفلش رسالة سجل فعلي، فالبوابة ما
     بتسألش QDataGate؛ نقص المقياس نفسه بيمنع ready أصلًا. خطط
     do='record' سجل داخلي بس بلا إرسال/نسخ خارجي، فبره البوابة.
     مفيش في الملف طباعة/تصدير/مشاركة تانية: النسخ ده وحده. */
  function exportGate() {
    var demo = false, corrupt = false;
    try { demo = !!(window.QTestData && window.QTestData.active && window.QTestData.active()); } catch (e) {}
    try {
      var d = (window.QD && window.QD.load) ? window.QD.load() : null;
      if (d) {
        if (d.demo === true) demo = true;
        if (d.corrupt === true) corrupt = true;
        if (!demo && Array.isArray(d.items)) {
          demo = d.items.some(function (x) { return x && x.demo === true; });
        }
      }
    } catch (e2) { corrupt = true; }
    if (corrupt) return { ok: false, reason: 'corrupt', msg: 'نسخ رسالة واتساب مقفول: بيانات المحل تالفة ومش مقروءة سليم، فمش هنسخ رسالة مبنية على أرقام مش موثوقة. صلّح البيانات أو استرجع نسخة سليمة الأول.' };
    if (demo) return { ok: false, reason: 'demo', msg: 'نسخ رسالة واتساب مقفول: دي بيانات تجريبية وهمية مش أرقام محلك، فمش هنسخ رسالة مبنية عليها. امسح التجريبي وادخل أرقامك الحقيقية الأول.' };
    return { ok: true, reason: '', msg: '' };
  }
  function notifyGate(msg, api) {
    try { if (api && api.msg) api.msg(msg, true); } catch (e) {}
    try { if (window.QUI && window.QUI.toast) { window.QUI.toast(msg); return; } } catch (e2) {}
    try { alert(msg); } catch (e3) {}
  }

  function whatsText(plan, m) {
    var t = (plan.msg || '').replace('{n}', fmt(m.value)).replace('{m}', m.money ? money(m.value) : fmt(m.value))
      .replace('{names}', (m.names || []).slice(0, 5).join(' · '));
    return t;
  }

  function logAction(plan, title) {
    var d = load('growth.actions', { items: [] });
    d.items = d.items || [];
    d.items.push({ at: new Date().toISOString(), plan: plan.id || title, title: title, by: (window.QSec && window.QSec.me) ? window.QSec.me().name : '' });
    save('growth.actions', d);
    return d.items.length;
  }

  var GROUPS = [['sales', 'خطط زيادة المبيعات'], ['profit', 'خطط زيادة المكسب'], ['keep', 'خطط الاحتفاظ بالعميل']];

  function render(typeId) {
    typeId = typeId || currentTypeId();
    var p = plans(typeId);
    if (!p.type) return head('خطط', 'النوع مش معروف') + '<div class="panel" style="padding:16px">اختار نوع النشاط من الإعدادات عشان تشوف خططك.</div>';
    if (!p.list.length) return head('خطط — ' + (p.type.name || ''), 'خطط النمو') +
      '<div class="panel" style="padding:22px;text-align:center">' +
        '<div style="font-size:13.5px;color:var(--text-2);line-height:1.9;margin-bottom:12px">النوع ده لسه مالهوش خطط معرّفة. خطط النمو بتتبني من نشاطك انت — سجّل أصنافك وفواتيرك الأول وهتظهر لوحدها.</div>' +
        '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">' +
        '<button class="btn primary sm" data-go="invoices">افتح الفواتير</button>' +
        '<button class="btn ghost sm" data-go="items-pro">الأصناف</button></div></div>';
    var ev = evaluate(typeId);
    var gate = exportGate();
    var readyN = ev.filter(function (x) { return x.ready; }).length;
    var body = GROUPS.map(function (g) {
      var list = ev.filter(function (x) { return x.kind === g[0]; });
      if (!list.length) return '';
      return '<div class="panel" style="margin-top:12px"><div class="panel-head"><h2>' + esc(g[1]) + '</h2><div class="spacer"></div>' +
        '<span class="chip">' + fmt(list.filter(function (x) { return x.ready; }).length) + ' جاهزة</span></div>' +
        list.map(function (x) {
          var act = '';
          if (x.ready && x.def.do === 'whatsapp' && !gate.ok) {
            /* وهمي/تالف: الزر معطّل والسبب ظاهر، وrunPlan بيقفل برضه
               ضد النقر القسري — الشكل وحده مش البوابة */
            act = '<button class="btn sm primary" data-plan="' + esc(x.def.id) + '" disabled aria-disabled="true" title="' + esc(gate.msg) + '">' +
              esc(x.def.action || 'نفّذ') + ' — نسخ</button>' +
              '<div class="qm-note" style="margin-top:6px;max-width:260px">' + esc(gate.msg) + '</div>';
          } else if (x.ready) {
            /* فعل واتساب = رسالة جاهزة للنسخ، مفيش إرسال من التطبيق (محتاج سيرفر) */
            act = '<span class="tag ok" style="margin-inline-end:6px">الشرط متحقق</span>' +
              '<button class="btn sm primary" data-plan="' + esc(x.def.id) + '">' + esc(x.def.action || 'نفّذ') +
              (x.def.do === 'whatsapp' ? ' — نسخ' : '') + '</button>';
          } else {
            act = '<span class="qm-note">' + esc(x.m.missing || 'الشرط لسه مش متحقق') + '</span>';
          }
          var meta = [];
          if (x.m.money) meta.push('القيمة: ' + money(x.m.value));
          else if (x.m.value != null) meta.push('العدد: ' + fmt(x.m.value) + (x.m.pct ? '٪' : ''));
          if (x.m.names && x.m.names.length) meta.push('أمثلة: ' + x.m.names.slice(0, 3).join(' · '));
          if (x.m.items && x.m.items.length) meta.push(x.m.items.slice(0, 3).map(function (i) { return i.label || i.name; }).join(' · '));
          return '<div style="display:flex;gap:12px;align-items:flex-start;padding:12px 0;border-top:1px solid var(--border)">' +
            '<div style="flex:1"><div style="font-weight:600;font-size:13.5px">' + esc(x.title) + '</div>' +
            (x.def.why ? '<div style="font-size:12px;color:var(--text-2);margin-top:2px">' + esc(x.def.why) + '</div>' : '') +
            (meta.length ? '<div style="font-size:11.5px;color:var(--text-2);margin-top:4px">' + esc(meta.join(' — ')) + '</div>' : '') +
            '</div><div style="flex:none">' + act + '</div></div>';
        }).join('') + '</div>';
    }).join('');
    setTimeout(function () {
      [].forEach.call(document.querySelectorAll('[data-plan]'), function (b) {
        b.onclick = function () { runPlan(typeId, b.getAttribute('data-plan')); };
      });
    }, 30);
    return head('خطط — ' + (p.type.name || ''), 'خطط مبنية على بيانات محلك: ' + fmt(readyN) + ' من ' + fmt(ev.length) + ' جاهزة للتنفيذ دلوقتي') + body;
  }

  function runPlan(typeId, planId) {
    var ev = evaluate(typeId).filter(function (x) { return x.def.id === planId; })[0];
    if (!ev || !ev.ready) return;
    var d = ev.def;
    if (d.do === 'whatsapp') {
      var g = exportGate();
      if (!g.ok) { notifyGate(g.msg); return; }
      var text = whatsText(d, ev.m);
      window.QUI.modal({ title: d.action || 'رسالة جاهزة', sub: 'انسخ الرسالة وابعتها من واتساب',
        body: '<textarea class="input" id="gwTxt" style="height:120px;width:100%">' + esc(text) + '</textarea>' +
          '<div class="qm-note" style="margin-top:8px">مفيش إرسال تلقائي من التطبيق (محتاج سيرفر) — الرسالة جاهزة للنسخ.</div>',
        okText: 'انسخ', cancelText: 'إغلاق', onOk: function (h, api) {
          /* إعادة فحص لحظة النسخ: الحالة ممكن تتبدل والمودال مفتوح،
             والقفل هنا صفر حافظة وصفر سجل فعل والمودال يفضل مفتوح */
          var gg = exportGate();
          if (!gg.ok) { notifyGate(gg.msg, api); return false; }
          var el = h.querySelector('#gwTxt'); try { el.select(); document.execCommand('copy'); } catch (e) {}
          logAction(d, ev.title);
        } });
      return;
    }
    logAction(d, ev.title);
    window.QUI.modal({ title: 'اتسجل', sub: ev.title,
      body: '<div class="qm-note">الفعل اتسجل في سجل الخطط. ' + esc(d.after || '') + '</div>', okText: 'تمام' });
  }

  window.QGrowth = { render: render, evaluate: evaluate, metrics: METRICS, currentTypeId: currentTypeId,
    runPlan: runPlan, exportGate: exportGate,
    actions: function () { return load('growth.actions', { items: [] }).items; } };
})();
