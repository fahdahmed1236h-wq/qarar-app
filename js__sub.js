/* QARAR 2 — الاشتراك: تجربة 14 يوم، مفتاح تفعيل من لوحة المالك، والدفع اليدوي على المحفظة.
   كل الحساب محلي على الجهاز — مفيش سيرفر ولا بوابة دفع، وده مكتوب في الشاشة نفسها. */
(function () {
  var KV = 'sub.v1';
  var OWNER_KV = 'sub.owner';
  var DEF_OWNER = '01020821779';
  var WALLET = '01020821779';
  var SECRET = 'QARAR-2-CAIRO';
  var DAY = 86400000;

  var PLANS = {
    trial: { id: 'trial', name: 'تجربة', price: 0, days: 14, code: 'T', short: 'كل حاجة مفتوحة 14 يوم' },
    basic: { id: 'basic', name: 'أساسية', price: 399, days: 30, code: 'B', short: 'البيع والمخزون والفلوس' },
    pro: { id: 'pro', name: 'احترافية', price: 699, days: 30, code: 'P', short: 'كل حاجة + الخطط والتدقيق' },
    branch: { id: 'branch', name: 'متقدمة', price: 599, days: 30, code: 'R', short: '1500 صنف · 10 موظفين · 3 فروع' }
  };

  var FEATURES = [
    { k: 'بيع ومخزون وعملاء', basic: true, pro: true, branch: true },
    { k: 'الفلوس والخزنة والموردين', basic: true, pro: true, branch: true },
    { k: 'تقارير الشهر', basic: true, pro: true, branch: true },
    { k: 'تصدير للمحاسب (Excel/CSV)', basic: true, pro: true, branch: true },
    { k: 'نسخة احتياطية يدوية', basic: true, pro: true, branch: true },
    { k: 'خطط النمو الشهرية', basic: false, pro: true, branch: true },
    { k: 'سجل تدقيق (مين عدّل إيه وامتى)', basic: false, pro: true, branch: true },
    { k: 'نسخة احتياطية تلقائية', basic: false, pro: true, branch: true },
    { k: 'صلاحيات الموظفين والأدوار', basic: false, pro: true, branch: true },
    { k: 'أكتر من فرع', basic: false, pro: false, branch: true }
  ];

  /* ===== التخزين ===== */
  function read() { try { return window.QStore.kv(KV) || null; } catch (e) { return null; } }
  function write(s) { try { window.QStore.setKv(KV, s); } catch (e) {} return s; }
  function ensure() {
    var s = read();
    if (!s || !s.expires) {
      var start = new Date();
      s = { plan: 'trial', start: start.toISOString(), expires: new Date(start.getTime() + PLANS.trial.days * DAY).toISOString(), history: [] };
      write(s);
    }
    if (!s.history) s.history = [];
    return s;
  }

  function status() {
    /* حكم السيرفر أولًا: لو الجهاز مربوط بمتجر على السحابة، الاشتراك بيتحدد من السيرفر
       (بنسخة محفوظة آخر ٧ أيام عشان يشتغل أوفلاين). المفتاح المحلي لوحده مش كفاية. */
    var srv = null;
    try { srv = window.QStore && window.QStore.kv ? window.QStore.kv('sub.server') : null; } catch (e) {}
    if (srv && srv.at && (Date.now() - srv.at) < 7 * DAY && srv.expiresAt) {
      var e2 = Number(srv.expiresAt), p2 = PLANS[srv.plan] || PLANS.trial;
      return {
        plan: p2.id, name: p2.name, price: p2.price,
        start: new Date(srv.at).toISOString(), expires: new Date(e2).toISOString(),
        daysLeft: Math.max(0, Math.ceil((e2 - Date.now()) / DAY)),
        expired: !srv.active || e2 <= Date.now(),
        canWrite: !!srv.active && e2 > Date.now(),
        trial: p2.id === 'trial', server: true
      };
    }
    if (family()) {
      return { plan: 'family', name: 'نسخة العائلة', price: 0, start: null, expires: null,
        daysLeft: 0, expired: false, canWrite: true, trial: false, family: true };
    }
    var s = ensure();
    var exp = new Date(s.expires).getTime();
    var left = Math.ceil((exp - Date.now()) / DAY);
    var plan = PLANS[s.plan] || PLANS.trial;
    return {
      plan: plan.id, name: plan.name, price: plan.price,
      start: s.start, expires: s.expires,
      daysLeft: left > 0 ? left : 0,
      expired: exp <= Date.now(),
      canWrite: exp > Date.now(),
      trial: plan.id === 'trial'
    };
  }

  /* ===== المفاتيح: تُولّد هنا على الجهاز وتتحقق هنا كمان (مفيش سيرفر) ===== */
  function checksum(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 9999;
    return ('000' + h).slice(-4);
  }
  function makeKey(planId, months) {
    var p = (PLANS[planId] || PLANS.basic).code;
    var m = ('0' + Math.max(1, Math.min(24, months))).slice(-2);
    var body = 'QRR-' + p + m;
    return body + '-' + checksum(body + SECRET);
  }
  function parseKey(k) {
    var t = String(k || '').toUpperCase().replace(/[\s\u200e\u200f]/g, '');
    var m = t.match(/^QRR-([TBPR])(\d{2})-(\d{4})$/);
    if (!m) return { err: 'المفتاح مش مظبوط — شكله QRR-B01-1234' };
    var body = 'QRR-' + m[1] + m[2];
    if (checksum(body + SECRET) !== m[3]) return { err: 'المفتاح غلط — اتأكد إنك ناسخه كامل من غير حروف زيادة' };
    var planId = null;
    Object.keys(PLANS).forEach(function (k2) { if (PLANS[k2].code === m[1]) planId = k2; });
    if (!planId) return { err: 'المفتاح مش مربوط بخطة معروفة' };
    return { plan: planId, months: +m[2] };
  }

  function activate(key) {
    var r = parseKey(key);
    if (r.err) return r;
    var s = ensure();
    var base = Math.max(Date.now(), new Date(s.expires).getTime());
    var days = r.months * 30;
    s.plan = r.plan;
    s.start = new Date().toISOString();
    s.expires = new Date(base + days * DAY).toISOString();
    s.history.push({ at: new Date().toISOString(), plan: r.plan, months: r.months, days: days, key: String(key).trim() });
    write(s);
    return { ok: true, plan: r.plan, planName: PLANS[r.plan].name, days: days, expires: s.expires };
  }

  /* ===== بوابـة الإدخال: لما ينتهي الاشتراك، القراءة والتصدير شغالين، الإدخال الجديد مقفول ===== */
  var FREE_KEYS = ['session', 'theme', 'theme2', 'wizard.done', 'type.current', 'sub.v1', 'sub.owner', 'lang', 'ui.', 'demo.'];
  var lastNotice = 0;
  function family() { try { return !!(window.QEdition && window.QEdition.family()); } catch (e) { return false; } }
  function allowWrite(k, doc) {
    try {
      if (family()) return true;
      if (doc && doc.blank) return true;
      var key = String(k || '');
      for (var i = 0; i < FREE_KEYS.length; i++) if (key.indexOf(FREE_KEYS[i]) === 0) return true;
      return status().canWrite;
    } catch (e) { return true; }
  }
  function blocked() {
    if (Date.now() - lastNotice < 12000) return;
    lastNotice = Date.now();
    var body = '<div style="font-size:13.5px;line-height:1.9">الاشتراك انتهى، فالإدخال الجديد مقفول. ' +
      'بياناتك كلها موجودة وبتتقرأ عادي، وتقدر تصدّرها أو تاخد نسخة احتياطية في أي وقت.<br>' +
      'فعّل مفتاح جديد عشان تكمّل تسجيل.</div>';
    if (window.QUI && window.QUI.modal) {
      window.QUI.modal({
        title: 'الإدخال مقفول — الاشتراك انتهى', body: body, okText: 'روح للاشتراك', cancelText: 'بعدين',
        onOk: function () { try { window.QShell.go('subscription'); } catch (e) {} }
      });
    }
  }

  /* ===== الشاشة ===== */
  function money0(n) { return Number(n || 0).toLocaleString('en-US'); }
  function d(iso) { return window.QAr ? window.QAr.date(iso) : String(iso).slice(0, 10); }

  function planCard(p, cur) {
    var on = cur.plan === p.id;
    return '<div class="panel" style="padding:16px' + (on ? ';border-color:var(--sec,#EA580C)' : '') + '">' +
      '<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:6px">' +
      '<b style="font-size:15px">' + p.name + '</b>' +
      (on ? '<span class="tag ok">خطتك الحالية</span>' : '') +
      '</div>' +
      '<div class="num" style="font-size:26px;font-weight:800;letter-spacing:-.5px">' + money0(p.price) + ' <span style="font-size:13px;font-weight:600;color:var(--text-2)">ج / شهر</span></div>' +
      '<div style="font-size:12px;color:var(--text-2);margin:6px 0 10px">' + p.short + '</div>' +
      '<ul style="margin:0;padding-inline-start:16px;font-size:12.5px;line-height:1.9;color:var(--text)">' +
      FEATURES.filter(function (f) { return f[p.id]; }).map(function (f) { return '<li>' + f.k + '</li>'; }).join('') +
      '</ul></div>';
  }

  function render() {
    var st = status();
    if (st.family) {
      return '<div class="page-head"><div><h1>الاشتراك</h1>' +
        '<div class="desc">النسخة دي نسخة العائلة — كل المميزات مفتوحة على الجهاز ده من غير دفع ومن غير مفتاح.</div></div>' +
        '<div style="display:flex;gap:8px;align-items:center"><span class="chip gold">مفعّلة دايمًا</span></div></div>' +
        '<div class="panel" style="padding:18px">' +
        '<div style="font-size:14px;font-weight:800;margin-bottom:6px">نسخة العائلة</div>' +
        '<div style="font-size:12.5px;color:var(--text-2);line-height:1.9">مفيش أيام ولا تجديد ولا مفتاح على النسخة دي. ' +
        'المميزات اللي في الخطة الاحترافية والفرع الإضافي كلها شغالة.<br>' +
        'لو وزّعت التطبيق على حد بره البيت، ابعتله النسخة العادية — دي مخصصة لك ولأهلك.</div>' +
        '</div>' +
        '<div class="panel" style="padding:18px;margin-top:14px"><div style="font-size:13px;font-weight:700;margin-bottom:8px">الخطط (للمرجع)</div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">' +
        planCard(PLANS.basic, {plan: ''}) + planCard(PLANS.pro, {plan: ''}) + planCard(PLANS.branch, {plan: ''}) + '</div>' +
        '<div style="font-size:11.5px;color:var(--text-2);margin-top:10px">الأسعار دي بتاعة النسخة العادية اللي بتتوزّع للناس — مش بتنطبق على النسخة دي.</div></div>';
    }
    var pct = Math.max(0, Math.min(100, Math.round((st.daysLeft / (st.trial ? PLANS.trial.days : 30)) * 100)));
    var tone = st.expired ? 'var(--red)' : (st.daysLeft <= 5 ? '#B45309' : 'var(--sec)');

    var head = '<div class="page-head"><div><h1>الاشتراك</h1>' +
      '<div class="desc">خطتك، أيامك الباقية، والتفعيل بمفتاح. الدفع يدوي على المحفظة — مفيش بوابة دفع ولا رسوم زيادة.</div></div></div>';

    var nowCard = '<div class="panel" style="padding:18px;margin-bottom:14px">' +
      '<div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">' +
      '<div style="flex:1;min-width:220px">' +
      '<div style="font-size:12px;color:var(--text-2);margin-bottom:4px">خطتك دلوقتي</div>' +
      '<div style="font-size:20px;font-weight:800">' + (st.trial ? 'تجربة مجانية' : st.name) + '</div>' +
      '<div style="font-size:12.5px;color:var(--text-2);margin-top:6px">' +
      (st.expired ? 'انتهى في ' + d(st.expires) : 'شغّال لحد ' + d(st.expires) + ' — باقي ' + st.daysLeft + ' يوم') + '</div>' +
      '<div style="height:8px;border-radius:99px;background:var(--surface-2,#F5F5F4);margin-top:12px;overflow:hidden">' +
      '<div style="height:100%;width:' + pct + '%;background:' + tone + '"></div></div>' +
      '</div>' +
      '<div style="text-align:center;min-width:110px"><div class="num" style="font-size:34px;font-weight:800;color:' + tone + '">' + st.daysLeft + '</div>' +
      '<div style="font-size:11.5px;color:var(--text-2)">يوم باقي</div></div>' +
      '</div></div>';

    var plans = '<div class="page-head" style="margin-top:6px"><div><h2 style="font-size:15px;margin:0">الخطط</h2>' +
      '<div class="desc">السعر شهري، وبيتحسب 30 يوم لكل شهر.</div></div></div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:16px">' +
      planCard(PLANS.basic, st) + planCard(PLANS.pro, st) + planCard(PLANS.branch, st) + '</div>';

    var pay = '<div class="panel" style="padding:18px;margin-bottom:14px">' +
      '<div style="font-size:13px;font-weight:700;margin-bottom:10px">طريقة الدفع</div>' +
      '<div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">' +
      '<div class="num" style="font-size:24px;font-weight:800;letter-spacing:1px;direction:ltr">' + WALLET + '</div>' +
      '<button class="btn" id="subCopy">انسخ الرقم</button>' +
      '<button class="btn" id="subWa">افتح واتساب وابعت الإيصال</button>' +
      '<span id="subMsg" style="font-size:12px;color:var(--text-2)"></span>' +
      '</div>' +
      '<ol style="margin:12px 0 0;padding-inline-start:18px;font-size:12.5px;line-height:1.95;color:var(--text-2)">' +
      '<li>حوّل مبلغ الخطة على المحفظة اللي فوق.</li>' +
      '<li>ابعت صورة الإيصال على نفس الرقم واتساب.</li>' +
      '<li>هيوصلك مفتاح تفعيل — اكتبه تحت واضغط «فعّل».</li>' +
      '</ol>' +
      '<div style="font-size:11.5px;color:var(--text-2);margin-top:10px">التحويل والإيصال بره التطبيق. التطبيق نفسه مش بيلمس فلوس ومش بيطلب بيانات كارت.</div>' +
      '</div>';

    var act = '<div class="panel" style="padding:18px;margin-bottom:14px">' +
      '<div style="font-size:13px;font-weight:700;margin-bottom:10px">عندك مفتاح تفعيل؟</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<input id="subKey" class="input" placeholder="QRR-B01-0000" style="flex:1;min-width:220px;direction:ltr;text-align:center;letter-spacing:1px;font-family:var(--mono)" />' +
      '<button class="btn primary" id="subAct">فعّل</button>' +
      '<span id="subActMsg" style="font-size:12px;color:var(--text-2)"></span>' +
      '</div>' +
      '<div style="font-size:11.5px;color:var(--text-2);margin-top:10px">المفتاح بيتحقق على الجهاز. لو غلط مش هيتفعّل حاجة.</div>' +
      '</div>';

    var owner = '<div class="panel" style="padding:18px">' +
      '<div style="font-size:13px;font-weight:700;margin-bottom:6px">لوحة التفعيل (للمالك)</div>' +
      '<div style="font-size:12px;color:var(--text-2);margin-bottom:10px">تولّد مفتاح لعميل بعد ما يبعت الإيصال. محتاج كود المالك.</div>' +
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">' +
      '<input id="subOwnerCode" class="input" type="password" placeholder="كود المالك" style="width:170px" />' +
      '<select id="subOwnerPlan" class="input" style="width:150px">' +
      '<option value="basic">أساسية — 399</option><option value="pro">احترافية — 699</option><option value="branch">متقدمة — 599</option>' +
      '</select>' +
      '<input id="subOwnerMonths" class="input" type="number" min="1" max="24" value="1" style="width:80px" />' +
      '<button class="btn" id="subGen">ولّد مفتاح</button>' +
      '<span id="subGenMsg" style="font-size:12px;color:var(--text-2)"></span>' +
      '</div>' +
      '<div id="subGenOut" style="margin-top:10px"></div>' +
      '</div>';

    return head + nowCard + plans + pay + act + owner;
  }

  function bind() {
    var $ = function (id) { return document.getElementById(id); };
    var cp = $('subCopy');
    if (cp) cp.onclick = function () {
      try { navigator.clipboard.writeText(WALLET); } catch (e) {}
      var m = $('subMsg'); if (m) m.textContent = 'اتنسخ: ' + WALLET;
    };
    var wa = $('subWa');
    if (wa) wa.onclick = function () {
      var st = status();
      var txt = 'إيصال تحويل — اشتراك قرار\nالخطة: ' + st.name + '\nالمبلغ: ' + money0(st.price || 0) + ' ج\nالمحل: ' +
        (function () { try { return (window.QD.load().profile || {}).shop || ''; } catch (e) { return ''; } })();
      try { navigator.clipboard.writeText(txt); } catch (e) {}
      var m = $('subMsg'); if (m) m.textContent = 'الرسالة اتنسخت — الصقها في واتساب مع صورة الإيصال';
      window.open('https://wa.me/201020821779', '_blank');
    };
    var ab = $('subAct');
    if (ab) ab.onclick = function () {
      var v = ($('subKey') || {}).value || '';
      var r = activate(v);
      var m = $('subActMsg');
      if (r.err) { if (m) { m.textContent = r.err; m.style.color = 'var(--red)'; } return; }
      if (m) { m.textContent = 'اتفعّل: ' + r.planName + ' — ' + r.days + ' يوم لحد ' + d(r.expires); m.style.color = 'var(--green)'; }
      setTimeout(function () { try { window.QShell.go('subscription'); } catch (e) {} }, 900);
    };
    var gb = $('subGen');
    if (gb) gb.onclick = function () {
      var code = (($('subOwnerCode') || {}).value || '').trim();
      var own = ownerCode();
      var m = $('subGenMsg');
      if (code !== own) { if (m) { m.textContent = 'كود المالك غلط'; m.style.color = 'var(--red)'; } return; }
      var plan = ($('subOwnerPlan') || {}).value || 'basic';
      var months = parseInt(($('subOwnerMonths') || {}).value, 10) || 1;
      var k = makeKey(plan, months);
      if (m) { m.textContent = ''; }
      var out = $('subGenOut');
      if (out) out.innerHTML = '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">' +
        '<code class="num" style="font-size:18px;font-weight:800;letter-spacing:1px;direction:ltr">' + k + '</code>' +
        '<button class="btn sm" id="subGenCopy">انسخ المفتاح</button>' +
        '<span style="font-size:12px;color:var(--text-2)">' + PLANS[plan].name + ' — ' + (months * 30) + ' يوم</span></div>';
      var c2 = $('subGenCopy');
      if (c2) c2.onclick = function () { try { navigator.clipboard.writeText(k); } catch (e) {} c2.textContent = 'اتنسخ'; };
    };
  }

  function ownerCode() {
    try { return window.QStore.kv(OWNER_KV) || DEF_OWNER; } catch (e) { return DEF_OWNER; }
  }
  function setOwnerCode(c) { try { window.QStore.setKv(OWNER_KV, String(c || '').trim()); } catch (e) {} }

  /* شارة الهيدر: حالة الاشتراك بالأيام — بتتحدّث مع كل شاشة */
  function chip() {
    var el = document.getElementById('trialChip');
    if (!el) return;
    var st = status();
    el.style.cursor = 'pointer';
    el.onclick = function () { try { window.QShell.go('subscription'); } catch (e) {} };
    if (st.expired) { el.textContent = 'انتهى — الإدخال مقفول'; el.className = 'chip'; el.style.background = '#FEF2F2'; el.style.color = '#B91C1C'; el.style.borderColor = '#FECACA'; el.style.fontWeight = '700'; return; }
    el.style.background = ''; el.style.color = ''; el.style.borderColor = ''; el.style.fontWeight = '';
    el.className = st.trial ? 'chip gold' : 'chip';
    el.textContent = (st.trial ? 'تجربة' : st.name) + ' · ' + st.daysLeft + ' يوم';
  }

  window.QSub = {
    PLANS: PLANS, FEATURES: FEATURES, WALLET: WALLET,
    status: status, ensure: ensure, activate: activate, makeKey: makeKey, parseKey: parseKey,
    allowWrite: allowWrite, blocked: blocked, render: render, bind: bind, chip: chip,
    ownerCode: ownerCode, setOwnerCode: setOwnerCode,
    /* هل الخطة الحالية فيها الميزة دي؟ */
    has: function (feat) {
      var st = status();
      if (st.expired) return false;
      if (st.plan === 'trial' || st.plan === 'pro' || st.plan === 'branch') return true;
      var f = FEATURES.filter(function (x) { return x.k === feat || x.key === feat; })[0];
      if (!f) return true;
      return !!f[st.plan];
    }
  };

  /* الحارس لازم يتلف على آخر نسخة من QStore: وحدات تانية بتستبدل setKv/write بعد store.js */
  function installGuard() {
    try {
      var S = window.QStore;
      if (!S || S.__qsubGuarded) return;
      var os = S.setKv, ow = S.write;
      S.setKv = function (k, v) {
        if (!allowWrite(k)) { blocked(); return false; }
        return os.call(S, k, v);
      };
      S.write = function (doc) {
        if (!allowWrite('data.v1', doc)) { blocked(); return false; }
        return ow.call(S, doc);
      };
      S.__qsubGuarded = true;
    } catch (e) {}
  }
  installGuard();

  document.addEventListener('DOMContentLoaded', function () {
    setTimeout(function () { try { ensure(); chip(); } catch (e) {} }, 400);
  });
})();
