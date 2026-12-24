/* QARAR 2 — auth محلي: IndexedDB + PBKDF2-SHA256 */
(function () {
  var DB = 'qarar2', STORE = 'users', ITER = 210000, SES = 'qarar2.session';
  var enc = new TextEncoder();

  /* قاعدة qarar2: نسخة 2 عشان الترقية تشتغل على أي قاعدة قديمة (كانت بتتعمل نسخة 1 من غير stores
     فـonupgradeneeded مكانش بيشتغل تاني والـusers store مكنش بيتعمل أبدًا). */
  var DB_VER = 2;
  function upgrade(db) {
    try { if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'email' }); } catch (e) {}
  }
  function openVer() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, DB_VER);
      r.onupgradeneeded = function () { upgrade(r.result); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('idb')); };
      r.onblocked = function () { rej(new Error('blocked')); };
    });
  }
  function dropDb() {
    return new Promise(function (res) {
      try {
        var d = indexedDB.deleteDatabase(DB);
        d.onsuccess = function () { res(true); };
        d.onerror = function () { res(false); };
        d.onblocked = function () { res(false); };
      } catch (e) { res(false); }
    });
  }
  function open() {
    return openVer().then(function (db) {
      /* القاعدة ممكن تكون نسخة 2 وبريضة من stores — نمسحها ونعيد إنشاها (مفيش حسابات هتضيع لأن مفيش store) */
      if (db.objectStoreNames.contains(STORE)) return db;
      try { db.close(); } catch (e) {}
      return dropDb().then(openVer);
    });
  }
  function arErr(e) {
    var m = String((e && (e.name || e.message)) || '');
    if (/blocked|version|quota|invalidstate/i.test(m)) return 'المتصفح مش قادر يفتح مخزن الحسابات — اقفل أي تابات تانية للتطبيق وجرّب تاني.';
    return 'حصلت مشكلة في تخزين الحساب على الجهاز — جرّب تحديث الصفحة أو متصفح تاني.';
  }
  window.__qAuthErr = arErr;
  /* رسالتنا العربية (كلمة سر غلط/مفيش حساب/عزل فشل) بتوصل زي ما هي —
     arErr كان بيحوّلها كلها لرسالة عطل تخزين عامة فالمستخدم ما يعرفش يصلّح إيه */
  function userMsg(e) {
    var m = String((e && e.message) || '');
    if (m && /[\u0600-\u06FF]/.test(m)) return m;
    return arErr(e);
  }
  function get(email) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var q = db.transaction(STORE, 'readonly').objectStore(STORE).get(email);
        q.onsuccess = function () { res(q.result || null); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }
  function put(u) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(STORE, 'readwrite'), q = t.objectStore(STORE).put(u);
        q.onsuccess = function () { res(true); };
        q.onerror = function () { rej(q.error); };
      });
    });
  }

  function b64(buf) { var b = new Uint8Array(buf), s = ''; for (var i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); }
  function rnd(n) { var b = new Uint8Array(n); crypto.getRandomValues(b); return b64(b); }

  function derive(pass, saltB64) {
    var salt = Uint8Array.from(atob(saltB64), function (c) { return c.charCodeAt(0); });
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveBits'])
      .then(function (k) { return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: salt, iterations: ITER, hash: 'SHA-256' }, k, 256); })
      .then(b64);
  }
  function code() {
    var A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', s = '';
    var b = new Uint8Array(8); crypto.getRandomValues(b);
    for (var i = 0; i < 8; i++) s += A[b[i] % A.length];
    return s.slice(0, 4) + '-' + s.slice(4);
  }

  /* ---------- session ---------- */
  function setSession(u, days) {
    var exp = Date.now() + (days === false ? 0 : 7 * 864e5);
    try { localStorage.removeItem('qarar2.acct.loggedout'); } catch (e) {}
    localStorage.setItem(SES, JSON.stringify({ email: u.email, name: u.name, exp: exp }));
  }
  function session() {
    try {
      var s = JSON.parse(localStorage.getItem(SES) || 'null');
      if (!s || !s.email) return null;
      if (s.exp && s.exp < Date.now()) { localStorage.removeItem(SES); return null; }
      return s;
    } catch (e) { return null; }
  }
  function clearSession() {
    /* خروج/قطع: ثبّت snapshot لآخر حالة قبل ما الجلسة تتمسح */
    try { if (window.QStore && window.QStore.flush) window.QStore.flush(); } catch (e) {}
    localStorage.removeItem(SES);
    /* علامة خروج صريح (توافق a26): الجلسة المنتهية/الممسوحة ما بتتولّدش
       من مالك المستند من غير كلمة سر — الاسترجاع الصامت كان بيلغي انتهاء الجلسة */
    try { localStorage.setItem('qarar2.acct.loggedout', '1'); } catch (e) {}
    /* خروج المالك = مفيش إثبات مالك عند QStaff؛ غياب جلسة موظف مش مالك */
    try { if (window.QStaff && window.QStaff.setOwnerProof) window.QStaff.setOwnerProof(false); } catch (e) {}
  }
  /* ربط هوية QAuth بنواة الموظفين: حساب المالك = إثبات مالك مثبت،
     ودخول ID الشغل = مش مالك صراحة. QStaff كمان بيقرأ qarar2.session
     تلقائيًا، فده تأكيد صريح مش نقطة فشل وحيدة. */
  function syncOwnerProof(s) {
    try {
      if (!window.QStaff || !window.QStaff.setOwnerProof || !s) return;
      if (s.kind === 'id') window.QStaff.setOwnerProof(false);
      else if (s.email) window.QStaff.setOwnerProof({ kind: 'qauth', email: s.email, name: s.name || '' });
    } catch (e) {}
  }

  /* عزل حسابات على نفس المتصفح (P0): كل بيانات المحل — المستند ودفتر
     البيع/الفواتير وترقيمها والمخزون والمشتريات والخزنة والموظفين وحالة
     المزامنة — مربوطة بالحساب. التبديل = نقل كل مفاتيح المحل الحالية لخزنة
     صاحبها (لا حذف ولا نسخ)، واسترجاع خزنة الحساب الداخل إن وجدت أو بداية فارغة. اللي يفضل على الجهاز: الجلسة واللغة والمظهر
     ومعرف الجهاز والخزنات نفسها. ده عزل محلي على نفس المتصفح؛ مش ادعاء
     عن سيرفر. المزامنة بتتوقف أثناء النقل وتتحمل من مخزن الحساب الجديد. */
  var DEVICE_KEEP = { 'qarar2.session': 1, 'qarar2.lang': 1, 'qarar2.theme': 1,
    'qarar.deviceId': 1, 'qarar2.sync.dev': 1, 'qarar2.idsession': 1,
    'qarar.staff.session': 1, 'qarar.staff.lock.v1': 1, 'qarar.staff.deviceId': 1,
    'qarar.reloaded': 1 };
  /* مفاتيح المحل بس — مفاتيح أي تطبيق تاني على نفس الأصل ما تتلمسش.
     qbk.auto.* لقطات النسخ التلقائية اليومية: بتاعة المحل ولازم تتعزل معاه
     (كانت بره أي قائمة صريحة، فكانت بتفضل ظاهرة/قابلة للاسترجاع عند غير صاحبها). */
  function isShopKey(k) {
    if (!k || DEVICE_KEEP[k]) return false;
    if (k.indexOf('qarar2.archive.') === 0 || k.indexOf('qvault.') === 0) return false;
    /* أرشيفات a26 (acct.<email>.state) ومرايا مستندها (data.v1.acct.<email>)
       مش مفاتيح سطح: نقلها لخزنة صاحب السطح كان بيحبس بيانات حساب تاني جواها.
       بتتحوّل لخزنات qvault في migrateOriginArchives تحت، وبعدها بتتمسح. */
    if (k.indexOf('qarar2.acct.') === 0 || k.indexOf('qarar2.data.v1.acct.') === 0) return false;
    return k.indexOf('qarar2.') === 0 || k.indexOf('qarar.') === 0 ||
      k.indexOf('qbk.') === 0 || k.indexOf('quickstart.') === 0;
  }
  function surfaceKeys() {
    var keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (isShopKey(k)) keys.push(k);
    }
    return keys;
  }
  function vaultPrefix(email) { return 'qvault.' + email + '.'; }
  function vaultKeys(email) {
    var prefix = vaultPrefix(email), keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(prefix) === 0) keys.push(k);
    }
    return keys;
  }
  /* نقل مش نسخ: المفتاح بيتنقل لخزنة صاحبه (qvault.<email>.<key>) ويرجع بنفس
     الطريقة. الحجم الكلي ثابت مهما اتكرر التبديل — النسخ القديم كان بيضاعف
     السطح في أرشيف جديد كل تبديلة، فمع لقطة/نسخة 300KB أول تبديلة بتخبط في
     حصة localStorage والخطأ كان بيُبتلع فيدخل الحساب الجديد على بيانات غيره.
     المستند (data.v1) بيتنقل آخر واحد: انهيار في النص يسيب صاحب السطح معروف
     والمحاولة اللي بعدها تكمّل النقل/الاسترجاع من غير فقد. */
  function moveAll(pairs) {
    pairs.sort(function (a, b) {
      var da = /qarar2\.data\.v1$/.test(a[0]) ? 1 : 0, db = /qarar2\.data\.v1$/.test(b[0]) ? 1 : 0;
      return da - db;
    });
    pairs.forEach(function (p) {
      var v = localStorage.getItem(p[0]);
      if (v == null) return;
      localStorage.setItem(p[1], v);
      localStorage.removeItem(p[0]);
    });
  }
  /* خزنات الشكل القديم qarar2.archive.<email>.<stamp>: أحدث واحدة بتسترجع مرة
     وبعدين الكل بيتنضف — تراكمها كان بيخنق الحصة على الفاضي. */
  function legacyKeys(email) {
    var prefix = 'qarar2.archive.' + email + '.', keys = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (k && k.indexOf(prefix) === 0) keys.push(k);
    }
    return keys.sort();
  }
  function latestLegacy(email) {
    var keys = legacyKeys(email);
    if (!keys.length) return null;
    var best = keys[keys.length - 1];
    try { return { key: best, data: JSON.parse(localStorage.getItem(best) || 'null') }; }
    catch (e) { return null; }
  }
  function pruneLegacy(email, exceptKey) {
    legacyKeys(email).forEach(function (k) {
      if (k !== exceptKey) try { localStorage.removeItem(k); } catch (e) {}
    });
  }

  /* ===== ترقية بيانات a26 (المنشورة) لنظام qvault — بوابة عدم فقدان =====
     a26 كان بيخزن: مالك المستند في doc.owner (مش profile.ownerEmail)،
     أرشيف كل حساب نسخة JSON واحدة qarar2.acct.<email>.state، مرآة مستند
     qarar2.data.v1.acct.<email>، وعلامات acct.current/fresh/pending/activity.
     من غير التحويل ده: سطح A بلا ownerEmail كان بيتربط بأول داخل (B) أو
     يتمسح بمستند فاضي لو صفوفه قليلة، وأرشيفات B كانت بتتحبس في خزنة A.
     التحويل: أرشيف كل حساب غير صاحب السطح بيتنقل لخزنته qvault.<email>.*
     (كتابة ثم مسح الأرشيف بعد نجاح الكل؛ فشل كوتا = الأرشيف يفضل زي ما هو
     ومستثنى من السطح/المزامنة/النسخة، والداخل صاحب الأرشيف يقف fail-closed
     بدل ما يدخل فاضي). خزنة qvault موجودة أصلًا = هي الأحدث، الأرشيف
     الأقدم يفضل مكانه مستثنى (لا حذف ولا كتابة فوق الأحدث). */
  var ACCT_META = { current: 1, fresh: 1, pending: 1, activity: 1, loggedout: 1 };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function originArchives() {
    var out = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k || k.indexOf('qarar2.acct.') !== 0) continue;
      var rest = k.slice('qarar2.acct.'.length);
      if (ACCT_META[rest]) continue;
      var m = /^(.*)\.state$/.exec(rest);
      if (m && m[1]) out.push({ email: m[1].toLowerCase(), key: k });
    }
    return out;
  }
  function convertArchive(arch, targetEmail) {
    var raw = lsGet(arch.key), map = null;
    try { map = JSON.parse(raw || 'null'); } catch (e) { return { ok: false, corrupt: true }; }
    if (!map || typeof map !== 'object' || Array.isArray(map)) return { ok: false, corrupt: true };
    if (vaultKeys(targetEmail).length) return { ok: true, skipped: 'vault-exists' };
    var keys = Object.keys(map).filter(function (k) {
      return typeof map[k] === 'string' && isShopKey(k) && !/\.snapshot$/.test(k);
    });
    /* مرآة المستند تكمل الأرشيف لو المستند نفسه مش فيه (a26 كان بيكتبها مع كل حفظ) */
    var mirror = lsGet('qarar2.data.v1.acct.' + arch.email);
    if (mirror && keys.indexOf('qarar2.data.v1') < 0) { map['qarar2.data.v1'] = mirror; keys.push('qarar2.data.v1'); }
    var pre = vaultPrefix(targetEmail);
    try {
      keys.forEach(function (k) {
        if (lsGet(pre + k) == null) localStorage.setItem(pre + k, map[k]);
      });
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
    try { localStorage.removeItem(arch.key); } catch (e) {}
    try { localStorage.removeItem('qarar2.acct.' + arch.email + '.savedAt'); } catch (e) {}
    try { localStorage.removeItem('qarar2.data.v1.acct.' + arch.email); } catch (e) {}
    return { ok: true, keys: keys.length };
  }
  function surfaceHasData(D) {
    if (D && ((D.items || []).length || (D.orders || []).length || (D.suppliers || []).length ||
        (D.customers || []).length || (D.expenses || []).length || (D.projects || []).length ||
        (D.team || []).length || (D.branches || []).length ||
        (D.profile && (D.profile.shop || D.profile.activity)))) return true;
    /* مستند فاضي بس دفاتر kv فيها شغل (فواتير/عملاء/خزنة a26): دي بيانات
       محل حقيقية، كتابة مستند فاضي فوقها أو ربطها بغير صاحبها فقدان/خلط */
    var probes = ['qarar2.kv.invoices.v1', 'qarar2.kv.crm.v1', 'qarar2.kv.cashbox',
      'qarar2.kv.retail.invoices', 'qarar2.kv.purchasing', 'qarar2.kv.org.employees'];
    for (var i = 0; i < probes.length; i++) {
      var v = lsGet(probes[i]);
      if (v && v.length > 40) return true;
    }
    return false;
  }
  function pendingActivityFor(email) {
    try {
      var p = JSON.parse(lsGet('qarar2.acct.activity') || lsGet('qarar2.acct.pending') || 'null');
      if (p && p.email && String(p.email).toLowerCase() === email && p.activity)
        return { activity: p.activity, typeId: p.typeId || '' };
    } catch (e) {}
    return null;
  }
  function finishMarkers(email, pend) {
    /* علامات a26 بعد نجاح العزل: current بيتحدث (رجوع مؤقت لـa26 ما يبدّلش
       السطح لحساب غلط)، وpending/fresh المستهلكين بيتمسحوا */
    try { localStorage.setItem('qarar2.acct.current', email); } catch (e) {}
    if (pend) {
      try { localStorage.removeItem('qarar2.acct.pending'); } catch (e) {}
      try { localStorage.removeItem('qarar2.acct.activity'); } catch (e) {}
    }
    try {
      if (String(lsGet('qarar2.acct.fresh') || '').toLowerCase() === email)
        localStorage.removeItem('qarar2.acct.fresh');
    } catch (e) {}
  }
  function isolateForAccount(email, activity, typeId, opts) {
    var sync = window.QSync;
    try {
      /* بلا بريد/QD: مفيش تبديل اتعمل أصلًا (لا نقل ولا سطح اتغيّر) فلا حدث —
         تصفير ذاكرة الوحدات هنا يمسح مسودات صاحب السطح الحالي على الفاضي. */
      if (!email || !window.QD) return { isolated: false };
      /* ثبّت سطح صاحب البيانات الحالي (pending journal/snapshot) قبل أي نقل،
         فالخزنة تستلم حالة سليمة قابلة للاسترجاع مش نص كتابة */
      try { if (window.QStore && window.QStore.flush) window.QStore.flush(); } catch (e0) {}
      email = String(email).toLowerCase();
      var pend = pendingActivityFor(email);
      if (!activity && pend) { activity = pend.activity; typeId = pend.typeId; }
      /* fresh: حساب اتعمل دلوقتي (signup) أو علامة a26 acct.fresh — ما يرثش
         سطح مجهول المالك ولا أرشيف guest، يفتح فاضي وبيانات اللي قبله تتحفظ */
      var fresh = !!((opts && opts.fresh) ||
        String(lsGet('qarar2.acct.fresh') || '').toLowerCase() === email);
      var D = window.QD.load() || {};
      /* مستند سطح تالف/فاضي ومرآة a26 للداخل فيها صفوف: المرآة هي النجاة */
      /* corruptSentinel بيحط ownerEmail من الجلسة: فساد صريح ومالكه المزعوم
         هو الداخل نفسه = المرآة بتاعته تنقذه؛ سطح سليم لغيره ما يتلمسش */
      if ((D.corrupt || !surfaceHasData(D)) &&
          (!(D.profile && D.profile.ownerEmail) ||
           (D.corrupt && String(D.profile.ownerEmail).toLowerCase() === email))) {
        try {
          var mir = JSON.parse(lsGet('qarar2.data.v1.acct.' + email) || 'null');
          if (mir && typeof mir === 'object' && surfaceHasData(mir) &&
              (!mir.owner || String(mir.owner).toLowerCase() === email)) {
            localStorage.setItem('qarar2.data.v1', JSON.stringify(mir));
            D = window.QD.load() || mir;
          }
        } catch (eMir) {}
      }
      /* مالك السطح بكل صيغه: profile.ownerEmail (حالي) ← doc.owner (a26) ←
         acct.current (a26) لو السطح فيه بيانات. من غير ده سطح A كان بيتربط بـB. */
      var owner = (D.profile && D.profile.ownerEmail) || D.owner || '';
      owner = owner ? String(owner).toLowerCase() : '';
      if (!owner && surfaceHasData(D)) {
        var cur = String(lsGet('qarar2.acct.current') || '').toLowerCase();
        if (cur && cur.indexOf('@') > 0) owner = cur;
      }
      /* تحويل أرشيفات a26 لخزنات أصحابها (غير صاحب السطح الحالي) */
      var migrated = [], migrateFail = null;
      originArchives().forEach(function (arch) {
        if (arch.email === owner) return; /* أرشيف صاحب السطح أقدم من سطحه — يفضل مستثنى */
        var target = arch.email;
        if (arch.email === 'guest') {
          /* guest = بيانات نسخة قديمة بلا مالك: أول داخل غير جديد يرثها (a26)،
             غير كده تتحجر في خزنة __legacy__ — لا تظهر لحد ولا تضيع */
          target = (!fresh && owner !== email && !vaultKeys(email).length) ? email : '__legacy__';
          if (target === email && owner === email) target = '__legacy__';
        }
        var r = convertArchive(arch, target);
        if (r.ok && !r.skipped) migrated.push(arch.email);
        else if (!r.ok && target === email) migrateFail = r;
      });
      if (migrateFail) throw new Error('مش قادر أنقل بيانات حسابك المحفوظة على الجهاز لصيغة العزل الجديدة (المساحة مليانة غالبًا) — بياناتك زي ما هي ما اتلمستش، فضّي مساحة وجرّب تاني.');
      if (owner === email) {
        /* انهيار أثناء استرجاع سابق: مفاتيح لسه في الخزنة/أرشيف قديم والسطح
           رجع لصاحبه — اللي ناقص على السطح يرجع، واللي موجود أحدث فالنسخة
           الاحتياطية تتشال. من غير كده التبديلة اللي بعدها كانت هتمسح الأرشيف
           والسطح ناقص مفاتيح ما اتسترجعتش. */
        var left = vaultKeys(email);
        var leg0 = left.length ? null : latestLegacy(email);
        if (left.length || leg0) {
          if (sync && sync.accountSwitchStart) sync.accountSwitchStart();
          var pre = vaultPrefix(email);
          moveAll(left.filter(function (k) { return localStorage.getItem(k.slice(pre.length)) == null; })
            .map(function (k) { return [k, k.slice(pre.length)]; }));
          vaultKeys(email).forEach(function (k) { localStorage.removeItem(k); });
          if (leg0 && leg0.data && leg0.data.entries) {
            Object.keys(leg0.data.entries).forEach(function (k) {
              if (isShopKey(k) && leg0.data.entries[k] != null && localStorage.getItem(k) == null)
                localStorage.setItem(k, leg0.data.entries[k]);
            });
          }
          pruneLegacy(email);
          if (sync && sync.reloadAccountState) sync.reloadAccountState(email);
        }
        /* نفس صاحب السطح (حتى مع تكملة استرجاع ناقص من خزنته هو): مش تبديل
           حساب، فلا حدث — مسودات/حالة ذاكرة نفس الحساب تفضل زي ما هي.
           بس بنثبّت صيغتي المالك (profile.ownerEmail + doc.owner لتوافق a26)
           والنشاط المعلّق لو لسه ما اتكتبش. */
        var stampNeeded = !(D.profile && D.profile.ownerEmail === email) || D.owner !== email ||
          (activity && !(D.profile && D.profile.activity));
        if (stampNeeded) {
          D.profile = D.profile || {}; D.profile.ownerEmail = email; D.owner = email;
          if (activity && !D.profile.activity) { D.profile.activity = activity; D.profile.typeId = typeId || ''; }
          window.QD.save(D);
        }
        finishMarkers(email, pend);
        return { isolated: false, migrated: migrated };
      }
      var hasVault = vaultKeys(email).length > 0;
      var legacy = hasVault ? null : latestLegacy(email);
      if (!owner && !hasVault && !legacy && !fresh && surfaceHasData(D)) {
        /* بيانات قديمة بلا أي مالك معروف ومفيش خزنة للداخل ودخول عادي مش
           حساب جديد: أول حساب يدخل هو صاحبها (هجرة نسخة قديمة)، ربط بدل
           حذف/خلط. حساب جديد (fresh) ما يرثهاش — بتتحجر تحت. */
        D.profile = D.profile || {};
        D.profile.ownerEmail = email; D.owner = email;
        if (activity && !D.profile.activity) { D.profile.activity = activity; D.profile.typeId = typeId || ''; }
        window.QD.save(D);
        finishMarkers(email, pend);
        /* bound = ربط أول مالك لنفس السطح اللي بلا صاحب، مش تبديل من حساب
           لحساب: لا نقل ولا بيانات غيره اتفتحت، فلا حدث ومسودات السطح تفضل. */
        return { isolated: false, bound: true, migrated: migrated };
      }
      if (sync && sync.accountSwitchStart) sync.accountSwitchStart();
      var moved = 0, restored = null, quarantined = 0;
      /* سطح فيه بيانات ومالكه مجهول والداخل له خزنته أو حساب جديد: السطح
         مش بتاع الداخل ومش بقايا استرجاعه (استرجاعه كان هيبقى بصاحب معروف
         أو خزنة ناقصة) — بيتحجر في qvault.__legacy__ بدل ما يفضل ظاهرًا
         للداخل أو يتمسح بمستند فاضي. الاستثناء: خزنة الداخل موجودة والسطح
         فاضي البيانات = بقايا انهيار استرجاع، الخزنة تكمّل فوقه (تحت). */
      var vaultHasDoc = hasVault && lsGet(vaultPrefix(email) + 'qarar2.data.v1') != null;
      var quarantine = !owner && surfaceHasData(D) && (fresh || legacy || (hasVault && !vaultHasDoc));
      if (quarantine) {
        try {
          if (window.QStore && window.QStore.persistDoc) window.QStore.persistDoc(D);
          else localStorage.setItem('qarar2.data.v1', JSON.stringify(D));
        } catch (eQ) {}
        var qPairs = surfaceKeys().map(function (k) { return [k, vaultPrefix('__legacy__') + k]; });
        moveAll(qPairs);
        quarantined = qPairs.length;
      }
      if (owner && owner !== email) {
        /* تنضيف الأرشيفات القديمة قبل النقل: هي اللي كانت خانقة الحصة أصلًا،
           وبيانات صاحب السطح الحالية على السطح فأرشيفاته الأقدم نسخ زايدة.
           ذروة النقل = الإجمالي + أكبر مفتاح لحظيًا (نسخ ثم حذف) — لو الحصة
           أضيق من كده العزل بيفشل بصوت عالي والدخول بيقف، مش بيفتح بيانات غيره. */
        pruneLegacy(owner);
        pruneLegacy(email, legacy ? legacy.key : null);
        /* المستند الحالي من QD هو الأحدث حتى لو نسخة localStorage أقدم —
           بيعدي على journal الـstore بدل كتابة مباشرة بلا snapshot */
        try {
          if (window.QStore && window.QStore.persistDoc) window.QStore.persistDoc(D);
          else localStorage.setItem('qarar2.data.v1', JSON.stringify(D));
        } catch (e) {}
        var pairs = surfaceKeys().map(function (k) { return [k, vaultPrefix(owner) + k]; });
        moveAll(pairs);
        moved = pairs.length;
      }
      /* سطح بلا صاحب + خزنة للداخل = استرجاع ناقص من انهيار: مفاتيح السطح
         هي اللي اتسترجعت خلاص من خزنة الداخل (صاحب السطح السابق اتنقل كله
         قبل ما الاسترجاع يبدأ، والمستند بيتنقل آخر واحد فلسه في الخزنة).
         ما تتمسحش — الخزنة تكمّل فوقها واللي اتسترجع يفضل مكانه. */
      var vk = vaultKeys(email);
      if (vk.length) {
        var pre2 = vaultPrefix(email);
        moveAll(vk.map(function (k) { return [k, k.slice(pre2.length)]; }));
        restored = 'qvault';
        pruneLegacy(email);
        var RD = window.QD.load() || {};
        RD.profile = RD.profile || {}; RD.profile.ownerEmail = email; RD.owner = email;
        if (activity && !RD.profile.activity) { RD.profile.activity = activity; RD.profile.typeId = typeId || ''; }
        window.QD.save(RD);
      } else if (legacy && legacy.data && (legacy.data.entries || legacy.data.doc)) {
        pruneLegacy(email, legacy.key); /* فضّي مكان قبل الاسترجاع */
        if (legacy.data.entries) {
          Object.keys(legacy.data.entries).forEach(function (k) {
            if (isShopKey(k) && legacy.data.entries[k] != null)
              localStorage.setItem(k, legacy.data.entries[k]);
          });
          var RD2 = window.QD.load() || {};
          RD2.profile = RD2.profile || {}; RD2.profile.ownerEmail = email; RD2.owner = email;
          window.QD.save(RD2);
        } else {
          /* خزنة أقدم من v2: استرجاع ما فيها بدل تجاهلها */
          if (legacy.data.crm) localStorage.setItem('qarar2.kv.crm.v1', legacy.data.crm);
          if (legacy.data.decisionLog) localStorage.setItem('qarar2.kv.decisionLog', legacy.data.decisionLog);
          if (legacy.data.syncCfg) localStorage.setItem('qarar2.sync.cfg', legacy.data.syncCfg);
          var OD = legacy.data.doc; OD.profile = OD.profile || {}; OD.profile.ownerEmail = email; OD.owner = email;
          window.QD.save(OD);
        }
        restored = legacy.key;
        pruneLegacy(email);
      } else {
        window.QD.save({ profile: { ownerEmail: email, activity: activity || '', typeId: typeId || '' }, owner: email,
          items: [], orders: [], suppliers: [], customers: [], expenses: [], projects: [],
          team: [], branches: [], blank: true, demo: false, created: new Date().toISOString() });
      }
      /* مفاتيح اتسترجعت مباشرة (legacy/vault) تاخد snapshot سليم على سطح صاحبها */
      try { if (window.QStore && window.QStore.flush) window.QStore.flush(); } catch (e4) {}
      if (sync && sync.reloadAccountState) sync.reloadAccountState(email);
      /* وحدات عندها حالة ذاكرة (مسودات جرد/بحث) تصفّرها — بيانات حساب ما تظهرش عند غيره */
      finishMarkers(email, pend);
      try { window.dispatchEvent(new Event('qarar:account')); } catch (e) {}
      return { isolated: true, moved: moved, restoredFrom: restored, migrated: migrated, quarantined: quarantined };
    } catch (e) {
      try { if (sync && sync.reloadAccountState) sync.reloadAccountState(email); } catch (e2) {}
      /* fail-closed: الفشل ممكن يكون بعد نقل جزئي للسطح، وذاكرة الوحدات
         (مسودات/اعتمادات/تراجع/كاميرا) لسه فيها حالة الحساب السابق لحد دخول
         ناجح تالي — الحدث بيصفّرها حتى لو الدخول واقف. الإطلاق محمي لوحده
         فلا يحجب الخطأ الأصلي ولا يغيّر عقد {isolated:false,error}، ومفيش
         جلسة جديدة بتتكتب هنا (اللي بينادي بيقف عند iso.error). */
      try { window.dispatchEvent(new Event('qarar:account')); } catch (e3) {}
      return { isolated: false, error: String(e && e.message || e) };
    }
  }
  /* ---------- ui ---------- */
  var $ = function (id) { return document.getElementById(id); };
  function pane(id) {
    ['pane-login', 'pane-signup', 'pane-reset', 'pane-code', 'pane-id'].forEach(function (p) { $(p).classList.toggle('hidden', p !== id); });
  }
  function showAuth() { $('authScreen').classList.remove('hidden'); $('app').classList.add('hidden'); try { pane('pane-login'); } catch (e) {} }
  function showApp(s) {
    syncOwnerProof(s);
    $('authScreen').classList.add('hidden');
    $('app').classList.remove('hidden');
    if (window.QShell) window.QShell.start(s);
  }
  function busy(btn, on, label) { btn.disabled = on; btn.textContent = on ? (label || '…') : btn.dataset.label; }

  /* تحقق عربي متسق مع الواجهة: noValidate بيوقف فقاعة المتصفح الإنجليزية
     (required/type=email لسه في HTML للدلالة وautocomplete زي ما هو)،
     والرسالة بتظهر في سطر الخطأ العربي + setCustomValidity عربي +
     aria-invalid/describedby، وبتتمسح أول ما المستخدم يصحح الإدخال. */
  function fieldErr(input, errEl, msg) {
    if (errEl) { errEl.textContent = msg; try { errEl.dataset.qv = '1'; } catch (e) {} }
    if (input) {
      try { input.setCustomValidity(msg); } catch (e) {}
      try { input.setAttribute('aria-invalid', 'true'); } catch (e2) {}
      if (errEl && errEl.id) try { input.setAttribute('aria-describedby', errEl.id); } catch (e3) {}
      try { input.focus(); } catch (e4) {}
    }
    return false;
  }
  function clearField(input, errEl) {
    if (input) {
      try { input.setCustomValidity(''); } catch (e) {}
      try { input.removeAttribute('aria-invalid'); } catch (e2) {}
    }
    if (errEl && errEl.dataset && errEl.dataset.qv) {
      errEl.textContent = '';
      try { delete errEl.dataset.qv; } catch (e3) {}
    }
  }
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  function checkEmail(input, errEl) {
    var v = input ? input.value.trim() : '';
    if (!v) return fieldErr(input, errEl, 'اكتب البريد الإلكتروني.');
    if (!EMAIL_RE.test(v)) return fieldErr(input, errEl, 'اكتب بريدًا إلكترونيًا صحيحًا.');
    clearField(input, errEl);
    return true;
  }
  function checkPass(input, errEl, min, emptyMsg, shortMsg) {
    var v = input ? input.value : '';
    if (!v) return fieldErr(input, errEl, emptyMsg || 'اكتب كلمة السر.');
    if (min && v.length < min)
      return fieldErr(input, errEl, shortMsg || ('كلمة السر لازم ' + min + ' حروف على الأقل.'));
    clearField(input, errEl);
    return true;
  }
  function wireValidation() {
    ['formLogin', 'formSignup', 'formReset'].forEach(function (id) {
      var f = $(id); if (f) f.noValidate = true;
    });
    [['liEmail', 'liErr'], ['liPass', 'liErr'], ['suName', 'suErr'], ['suEmail', 'suErr'],
     ['suPass', 'suErr'], ['suPass2', 'suErr'], ['reEmail', 'reErr'], ['reCode', 'reErr'],
     ['rePass', 'reErr']].forEach(function (pair) {
      var input = $(pair[0]), errEl = $(pair[1]);
      if (!input) return;
      try { input.setAttribute('aria-describedby', pair[1]); } catch (e) {}
      if (errEl) try {
        errEl.setAttribute('role', 'alert');
        errEl.setAttribute('aria-live', 'polite');
      } catch (e2) {}
      if (input.addEventListener)
        input.addEventListener('input', function () { clearField(input, errEl); });
    });
  }

  function boot() {
    ['liBtn', 'suBtn', 'reBtn'].forEach(function (id) { $(id).dataset.label = $(id).textContent; });
    wireValidation();
    if (window.QIDs) {
      var card = document.querySelector('.auth-card');
      if (card) card.insertAdjacentHTML('beforeend', window.QIDs.loginPane());
      var alt = document.querySelector('#pane-login .auth-alt');
      if (alt) alt.insertAdjacentHTML('beforeend', '<a href="#staff-login" id="goId">دخول بـ ID الشغل</a>');
      window.QIDs.bindLogin();
      var g = document.getElementById('goId'); if (g) g.onclick = function (e) { e.preventDefault(); pane('pane-id'); };
      var g2 = document.getElementById('goLogin3'); if (g2) g2.onclick = function (e) { e.preventDefault(); pane('pane-login'); };
    }

    /* ===== اختيار نوع النشاط وقت إنشاء أول حساب ===== */
    var actPick = null;
    var ab = $('suActBtn');
    if (ab) ab.onclick = function () {
      var host = $('suActHost');
      if (!host) return;
      if (!host.classList.contains('hidden')) { host.classList.add('hidden'); ab.setAttribute('aria-expanded', 'false'); return; }
      if (!window.QVerticals) return;
      host.classList.remove('hidden');
      ab.setAttribute('aria-expanded', 'true');
      host.innerHTML = window.QVerticals.chooseHtml(actPick ? actPick.name : '');
      window.QVerticals.bindChoose(function (d) {
        actPick = { name: d.name, id: d.id || '' };
        ab.textContent = d.name;
        ab.style.fontWeight = '700';
        ab.removeAttribute('aria-invalid');
        ab.setAttribute('aria-expanded', 'false');
        host.classList.add('hidden');
        var h = $('suActHint');
        if (h) h.textContent = 'تمام — «' + d.name + '». الشاشات والأصناف والوحدات هتتبني عليه.';
      });
    };

    $('goSignup').onclick = function (e) { e.preventDefault(); pane('pane-signup'); };
    $('goReset').onclick = function (e) { e.preventDefault(); pane('pane-reset'); };
    $('goLogin').onclick = $('goLogin2').onclick = function (e) { e.preventDefault(); pane('pane-login'); };

    $('formLogin').onsubmit = function (e) {
      e.preventDefault();
      var email = $('liEmail').value.trim().toLowerCase(), pass = $('liPass').value, err = $('liErr'), btn = $('liBtn');
      err.textContent = '';
      if (!checkEmail($('liEmail'), err)) return;
      if (!checkPass($('liPass'), err, 0)) return;
      busy(btn, true, 'بيدخل…');
      get(email).then(function (u) {
        if (!u) throw new Error('مفيش حساب بالإيميل ده على الجهاز. اعمل حساب جديد.');
        return derive(pass, u.salt).then(function (h) {
          if (h !== u.hash) throw new Error('كلمة السر غلط.');
          var iso = isolateForAccount(u.email, u.activity, u.typeId);
          if (iso && iso.error) throw new Error('مش قادر أعزل بيانات الحساب اللي قبلك على الجهاز (المساحة مليانة غالبًا) — فضّي مساحة وجرّب تاني. مفيش بيانات اتفتحت لغير صاحبها.');
          setSession(u, true);
          try {
            if (u.activity) { var Dl = window.QD.load(); Dl.profile = Dl.profile || {}; if (!Dl.profile.activity) { Dl.profile.activity = u.activity; Dl.profile.typeId = u.typeId || ''; window.QD.save(Dl); } }
          } catch (e3) {}
          busy(btn, false);
          showApp({ name: u.name, email: u.email, role: 'manager', kind: 'user' });
        });
      }).catch(function (ex) { err.textContent = userMsg(ex); busy(btn, false); });
    };

    $('formSignup').onsubmit = function (e) {
      e.preventDefault();
      var name = $('suName').value.trim(), email = $('suEmail').value.trim().toLowerCase(),
        p1 = $('suPass').value, p2 = $('suPass2').value, err = $('suErr'), btn = $('suBtn');
      err.textContent = '';
      if (name.length < 2) { fieldErr($('suName'), err, 'اكتب اسمك.'); return; }
      if (!checkEmail($('suEmail'), err)) return;
      if (!checkPass($('suPass'), err, 8)) return;
      if (!p2) { fieldErr($('suPass2'), err, 'اكتب تأكيد كلمة السر.'); return; }
      if (p1 !== p2) { fieldErr($('suPass2'), err, 'كلمتين السر مش متطابقتين.'); return; }
      if (!actPick) { err.textContent = 'اختار نوع نشاطك الأول — التطبيق بيتبني عليه.'; if (ab) { ab.setAttribute('aria-invalid', 'true'); ab.focus(); } return; }
      busy(btn, true, 'بيتعمل…');
      var salt = rnd(16), rc = code();
      get(email).then(function (ex) {
        if (ex) throw new Error('فيه حساب بالإيميل ده بالفعل. سجّل دخول.');
        return derive(p1, salt).then(function (h) { return derive(rc, salt).then(function (rh) {
          /* حساب جديد على جهاز فيه محل حساب تاني: نقل السابق لخزنته والبداية فارغة.
             العزل قبل إنشاء الحساب: لو فشل (مساحة) مفيش حساب اتعمل وكود ضاع. */
          var iso = isolateForAccount(email, actPick.name, actPick.id || '', { fresh: true });
          if (iso && iso.error) throw new Error('مش قادر أعزل بيانات الحساب اللي قبلك على الجهاز (المساحة مليانة غالبًا) — فضّي مساحة وجرّب تاني.');
          return put({ email: email, name: name, salt: salt, hash: h, iter: ITER, rec: rh, activity: actPick.name, typeId: actPick.id, created: new Date().toISOString() });
        }); }).then(function () {
          try { var Dd = window.QD.load(); Dd.profile = Dd.profile || {}; Dd.profile.ownerEmail = email; Dd.profile.activity = actPick.name; Dd.profile.typeId = actPick.id || ''; window.QD.save(Dd); } catch (e2) {}
          $('codeBox').textContent = rc;
          var cp = $('codeCopy');
          if (cp) cp.onclick = function () {
            var done = function () { cp.textContent = 'اتنسخ ✓ الصقه في مكان آمن'; setTimeout(function () { cp.textContent = 'انسخ الكود'; }, 2500); };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(rc).then(done, function () { cp.textContent = 'النسخ اترفض — اكتبه بإيدك'; });
            else { var ta = document.createElement('textarea'); ta.value = rc; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e3) { cp.textContent = 'النسخ اترفض — اكتبه بإيدك'; } ta.remove(); }
          };
          $('codeDone').onclick = function () { setSession({ email: email, name: name }, true); showApp({ name: name, email: email, role: 'manager', kind: 'user' }); };
          pane('pane-code');
          busy(btn, false);
        });
      }).catch(function (ex) { err.textContent = (userMsg(ex)); busy(btn, false); });
    };

    $('formReset').onsubmit = function (e) {
      e.preventDefault();
      var email = $('reEmail').value.trim().toLowerCase(), rc = $('reCode').value.trim().toUpperCase(),
        p = $('rePass').value, err = $('reErr'), btn = $('reBtn');
      err.textContent = '';
      if (!checkEmail($('reEmail'), err)) return;
      if (!rc) { fieldErr($('reCode'), err, 'اكتب كود الاسترجاع.'); return; }
      clearField($('reCode'), err);
      if (!checkPass($('rePass'), err, 8, 'اكتب كلمة السر الجديدة.',
          'كلمة السر الجديدة لازم 8 حروف على الأقل.')) return;
      busy(btn, true, 'بيتغير…');
      get(email).then(function (u) {
        if (!u) throw new Error('مفيش حساب بالإيميل ده.');
        return derive(rc, u.salt).then(function (rh) {
          if (rh !== u.rec) throw new Error('كود الاسترجاع غلط.');
          var salt = rnd(16);
          return derive(p, salt).then(function (h) {
            return derive(rc, salt).then(function (nrh) {
              return put({ email: u.email, name: u.name, salt: salt, hash: h, iter: ITER, rec: nrh,
                activity: u.activity, typeId: u.typeId, created: u.created, resetAt: new Date().toISOString() });
            });
          }).then(function () { clearSession(); }).then(function () { err.style.color = '#48D597'; err.textContent = 'اتغيرت. تقدر تدخل بكلمة السر الجديدة.'; setTimeout(function () { err.textContent = ''; err.style.color = ''; pane('pane-login'); $('liEmail').value = email; }, 1200); });
        });
      }).catch(function (ex) { err.textContent = (userMsg(ex)); }).then(function () { busy(btn, false); });
    };
  }

  /* شاشة التحميل: بتتشال أول ما نعرف ندخل التطبيق ولا شاشة الدخول — ومعاها أمان لو حصل خطأ */
  function bootDone() {
    try {
      var el = document.getElementById('bootSplash');
      if (!el) return;
      el.classList.add('off');
      setTimeout(function () { try { el.remove(); } catch (e) {} }, 220);
    } catch (e) {}
  }
  setTimeout(bootDone, 4000);
  window.QAuth = { session: session, clear: clearSession, showAuth: showAuth, showApp: showApp, bootDone: bootDone, isolateForAccount: isolateForAccount };
  document.addEventListener('DOMContentLoaded', function () {
    boot();
    var ids = window.QIDs && window.QIDs.session();
    if (ids) { showApp(ids); return; }
    var s = session();
    if (s) {
      var iso = isolateForAccount(s.email);
      if (iso && iso.error) { clearSession(); showAuth(); bootDone(); return; }
      showApp({ name: s.name, email: s.email, role: 'manager', kind: 'user' });
    } else showAuth();
    bootDone();
  });
})();
