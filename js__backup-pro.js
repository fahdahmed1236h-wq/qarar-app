/* QARAR 2 — النسخ الاحتياطي الاحترافي (backup-pro)
   بيكمّل js__backup.js و js__data-io.js من غير ما يعيد اللي فيهم:
   1) نسخة يومية تلقائية في المتصفح — آخر ٧ نسخ، واسترجاع أي واحدة.
   2) تصدير لكل نوع بيانات لوحده (CSV + إكسل): أصناف، عملاء، موردين، طلبات، مصاريف، موظفين.
   3) استيراد ذكي لأي ملف CSV/إكسل: بيكتشف النوع والأعمدة لوحده، معاينة وخريطة، ودمج من غير تكرار.
   4) نسخة كاملة JSON واحدة (مقفولة بكلمة سر أو مفتوحة) مع معاينة أعداد قبل أي استرجاع.
   القاعدة: مفيش كتابة من غير معاينة، ومفيش نجاح كداب — أي فشل بيتقال بالسبب. */
(function () {
  'use strict';

  /* ================= أدوات عامة ================= */
  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(Number(n) || 0)).toLocaleString('en-US'); }
  function str(v) { return String(v == null ? '' : v).trim(); }
  function r2(n) { return Math.round((Number(n) || 0) * 100) / 100; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function isoToday() { try { return window.QDay.iso(); } catch (e) { return new Date().getFullYear() + '-' + pad2(new Date().getMonth() + 1) + '-' + pad2(new Date().getDate()); } }
  function hhmmss() { var d = new Date(); return pad2(d.getHours()) + pad2(d.getMinutes()) + pad2(d.getSeconds()); }
  function nowISO() { return new Date().toISOString(); }
  function arDT(iso) { try { return window.QAr ? window.QAr.dateTime(iso) : String(iso || ''); } catch (e) { return String(iso || ''); } }
  function arD(iso) { try { return window.QAr ? window.QAr.date(iso) : String(iso || ''); } catch (e) { return String(iso || ''); } }
  function arT(iso) { try { return window.QAr ? window.QAr.time(iso) : ''; } catch (e) { return ''; } }
  function sizeText(n) {
    n = Number(n) || 0;
    if (n >= 1048576) return (Math.round((n / 1048576) * 10) / 10).toLocaleString('en-US') + ' ميجا';
    if (n >= 1024) return (Math.round((n / 1024) * 10) / 10).toLocaleString('en-US') + ' كيلو';
    return fmt(n) + ' بايت';
  }
  function toast(m) { try { if (window.QUI && window.QUI.toast) window.QUI.toast(m); } catch (e) {} }
  function audit(t, d) { try { if (window.QSec && window.QSec.audit) window.QSec.audit(t, { module: 'backup', detail: d || '' }); } catch (e) {} }
  function canExport() {
    if (window.QSec && window.QSec.can && !window.QSec.can('export')) {
      alert('التصدير والطباعة محتاجين صلاحية «تصدير وطباعة» — كلّم المالك.');
      return false;
    }
    return true;
  }

  /* أرقام عربية-هندية وأي زخرفة → رقم نظيف. «١٢٥٠ ج» = 1250 */
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    var s = String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/[^\d.\-]/g, '');
    var n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  /* تطبيع عربي للمقارنة: نشيل التشكيل والهمزات والعلامات ونوحّد المسافات */
  function norm(v) {
    return String(v == null ? '' : v)
      .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[\u064B-\u0652\u0640\u200f\u200e]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[_\-\.\/\\:؛;،,\(\)\[\]\{\}\|\+*#]/g, ' ')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function scanKeys() {
    var out = [];
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('qarar2') === 0 && k !== 'qarar2.session' && !/\.snapshot$/.test(k)) out.push(k);
      }
    } catch (e) {}
    return out;
  }
  function download(name, text, mime) {
    try {
      var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { URL.revokeObjectURL(url); a.remove(); } catch (e) {} }, 1500);
      return true;
    } catch (e) { return false; }
  }
  function store() {
    try {
      if (window.QStore && window.QStore.kv) return { items: (window.QStore.kv('org.employees') || {}).items || [] };
    } catch (e) {}
    return { items: [] };
  }

  /* ================= ١) النسخة اليومية التلقائية ================= */
  /* النسخ التلقائية بتخزين في مساحة الجهاز بس (بره نطاق qarar2) عشان ما تدخلش جوه أي نسخة
     يدوية وتضخّم ملف النسخة الكاملة ٧ مرات. مساحتها بتتعرض في لوحة النسخ نفسها. */
  var AUTO_PREFIX = 'qbk.auto.';
  var AUTO_INDEX = 'qbk.auto.index';
  var KEEP = 7;
  /* جيل الحساب: بيزيد مع كل تبديل حساب. autoRun بيلتقطه قبل بناء النسخة
     (البناء async) وبيتحقق منه قبل saveEntry — لو اتبدل الحساب أثناء البناء
     لقطة الحساب اللي فات بتتهمل كاملة ومفيش أي كتابة qbk على سطح الحساب
     الجديد. المستمع نفسه صفر كتابة. */
  var acctGen = 0;
  try {
    window.addEventListener('qarar:account', function () { acctGen++; });
  } catch (e) {}

  function autoIndex() {
    try { var a = JSON.parse(localStorage.getItem(AUTO_INDEX) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
  }
  function writeIndex(a) { try { localStorage.setItem(AUTO_INDEX, JSON.stringify(a)); return true; } catch (e) { return false; } }
  function autoList() {
    return autoIndex().filter(function (x) {
      try { return !!localStorage.getItem(AUTO_PREFIX + x.id); } catch (e) { return false; }
    }).slice(0, KEEP).map(function (x) {
      return { id: x.id, day: x.day, at: x.at, bytes: x.bytes || 0, keys: x.keys || 0, counts: x.counts || {}, note: x.note || '' };
    });
  }
  function autoGet(id) {
    try { var v = localStorage.getItem(AUTO_PREFIX + id); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function autoBytes() { return autoIndex().reduce(function (a, x) { return a + (x.bytes || 0); }, 0); }
  function autoRemove(id) {
    try { localStorage.removeItem(AUTO_PREFIX + id); } catch (e) {}
    writeIndex(autoIndex().filter(function (x) { return x.id !== id; }));
    return true;
  }
  /* أي مفاتيح داخلية للنسخ التلقائي مش بتدخل جوه أي نسخة — مفيش نسخ جوه نسخ */
  function stripLocal(b) {
    if (!b || !b.storage) return b;
    Object.keys(b.storage).forEach(function (k) {
      if (k.indexOf(AUTO_PREFIX) === 0 || k === AUTO_INDEX || k === 'qarar2.kv.backup.pre' ||
          k.indexOf('qarar2.acct.') === 0 || k.indexOf('qarar2.archive.') === 0 ||
          k.indexOf('qarar2.data.v1.acct.') === 0 || k.indexOf('qarar2.sync.') === 0 ||
          k === 'qarar2.session' || k === 'qarar2.idsession') delete b.storage[k];
    });
    return b;
  }
  function hasToday() { var t = isoToday(); return autoIndex().some(function (x) { return x.day === t; }); }
  function hasSession() {
    try {
      if (window.QAuth && window.QAuth.session && window.QAuth.session()) return true;
      if (window.QIDs && window.QIDs.session && window.QIDs.session()) return true;
    } catch (e) {}
    return false;
  }
  function hasData() { try { return !!localStorage.getItem('qarar2.data.v1'); } catch (e) { return false; } }

  /* بنكتب النسخة ونحاول لحد ما تلقى مكان؛ لو المساحة ضاقت أقدم نسخة بتتشال */
  function saveEntry(b, note) {
    /* لو نسختين في نفس الثانية: كود مختلف عشان واحدة ماتمسحش التانية */
    var base = b.day + '-' + hhmmss(), id = base, n = 1;
    while (n < 20 && localStorage.getItem(AUTO_PREFIX + id)) { n++; id = base + '-' + n; }
    var txt;
    try { txt = JSON.stringify(b); } catch (e) { return { ok: false, msg: 'النسخة مش قابلة للحفظ: ' + (e && e.message || e) }; }
    var bytes = new TextEncoder().encode(txt).length;
    var idx = autoIndex().filter(function (x) { return x.id !== id; });
    var dropped = 0, why = '';
    for (var tries = 0; tries < KEEP + 2; tries++) {
      var wrote = null;
      try { localStorage.setItem(AUTO_PREFIX + id, txt); wrote = true; }
      catch (e2) {
        wrote = false;
        why = (/quota|exceed|full/i.test(String(e2 && e2.name) + String(e2 && e2.message)))
          ? 'المساحة المتاحة في المتصفح خلصت' : 'المتصفح رفض الكتابة: ' + (e2 && e2.message || e2);
      }
      if (wrote) {
        idx.unshift({ id: id, day: b.day, at: b.at, bytes: bytes, keys: Object.keys(b.storage || {}).length, counts: b.counts || {}, note: note || '' });
        while (idx.length > KEEP) { var old = idx.pop(); try { localStorage.removeItem(AUTO_PREFIX + old.id); } catch (e3) {} dropped++; }
        writeIndex(idx);
        return { ok: true, id: id, bytes: bytes, keys: Object.keys(b.storage || {}).length, counts: b.counts || {}, dropped: dropped, at: b.at, day: b.day };
      }
      if (!idx.length) break;
      var last = idx.pop();
      try { localStorage.removeItem(AUTO_PREFIX + last.id); } catch (e4) {}
      dropped++;
      writeIndex(idx);
    }
    return { ok: false, msg: why || 'مفيش مساحة كفاية لحفظ النسخة التلقائية' };
  }

  /* بناء النسخة عبر الوحدة الأساسية، مع سقف زمني: لو IndexedDB اتعلق (متصفح مقفول أو وضع خاص)
     بنكمل بالتخزين نفسه بدل ما النسخة تتوقف في نص الطريق من غير ما حد يعرف. */
  function buildSafe(opts) {
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 12000);
      Promise.resolve(window.QBackup.build(opts)).then(function (b) {
        if (done) return;
        done = true; clearTimeout(timer); resolve(b || null);
      }, function () {
        if (done) return;
        done = true; clearTimeout(timer); resolve(null);
      });
    }).then(function (b) {
      if (b) return b;
      var raw = {};
      scanKeys().forEach(function (k) { try { raw[k] = localStorage.getItem(k); } catch (e) {} });
      var fb = { app: 'QARAR2', format: 2, at: nowISO(), counts: {}, bytes: 0, storage: raw, users: [],
        images: { supported: false, included: false, skippedByChoice: true }, partialUsers: true };
      fb.counts = countsFrom(fb);
      return fb;
    });
  }

  /* build بتاعة النسخ الأساسية، بس من غير الصور (الصور في مخزن الجهاز وبتفضل مكانها) */
  function autoRun(opts) {
    opts = opts || {};
    if (!window.QBackup || !window.QBackup.build) return Promise.resolve({ ok: false, msg: 'وحدة النسخ الأساسية مش محمّلة' });
    if (!hasData()) return Promise.resolve({ ok: true, skipped: true, reason: 'مفيش بيانات على الجهاز' });
    if (!opts.force && !hasSession()) return Promise.resolve({ ok: true, skipped: true, reason: 'مفيش جلسة مفتوحة' });
    if (!opts.force && hasToday()) return Promise.resolve({ ok: true, skipped: true, reason: 'فيه نسخة تلقائية النهارده' });
    var gen = acctGen; /* هوية الحساب وقت بدء البناء */
    return buildSafe({ images: false }).then(function (b) {
      if (gen !== acctGen) {
        /* اتبدل الحساب أثناء البناء: اللقطة دي بتاعة الحساب اللي فات —
           تتهمل كاملة، بلا saveEntry وبلا audit على سطح الحساب الجديد. */
        return { ok: true, skipped: true, accountSwitched: true, reason: 'اتبدل الحساب أثناء بناء النسخة — اتلغت عشان ما تتكتبش على حساب تاني' };
      }
      stripLocal(b);
      b.auto = true; b.day = isoToday(); b.note = opts.note || '';
      var r = saveEntry(b, opts.note);
      if (r.ok) audit('نسخة تلقائية يومية' + (opts.note ? ' (' + opts.note + ')' : ''), sizeText(r.bytes) + ' · ' + fmt(Object.keys(b.storage || {}).length) + ' قسم');
      return r;
    }).catch(function (e) {
      return { ok: false, msg: 'النسخة التلقائية فشلت: ' + String(e && e.message || e) };
    });
  }

  /* ================= بوابة تأكيد الاسترجاع (موجة ٣) =================
     شاشة backup-pro كانت بتنادي restoreGuarded(b,{}) / restore(b) بلا أعلام،
     فتراجع الخزنة أو اختلاف الحساب كان بيترفض من الوحدة الأساسية من غير ما
     المستخدم يشوف الأرقام ولا يلاقي خانة تأكيد. دلوقتي قبل أي استرجاع من
     الشاشة دي: معاينة restorePreviewInfo بالأرقام، وخانة تأكيد منفصلة غير
     مفعّلة افتراضيًا لكل خطر موجود فعلًا (تراجع خزنة / حساب مختلف)، والعلم
     ما بيتمررش إلا بتفعيل المستخدم الصريح لخانته. إلغاء أو خانة ناقصة =
     صفر نداء استرجاع وصفر كتابة. سليم بلا خطر = نفس المسار القديم بلا خطوات
     زائدة. ولحظة التنفيذ بنعيد فحص جيل الحساب والمعاينة (وكمان بعد PIN):
     تأكيد اتفتح تحت حساب A ما ينفذش على B، ولو المعاينة اتغيرت وبقت محتاجة
     تأكيد جديد بنوقف قبل أي كتابة ونطلب معاينة جديدة. */
  function restoreGateInfo(b) {
    /* وحدة أساسية قديمة بلا restorePreviewInfo: المسار القديم زي ما هو
       (بواباتها الداخلية هي الحكم) — توافق خلفي مقصود. */
    if (!window.QBackup || !window.QBackup.restorePreviewInfo) {
      return { ok: true, previewUnavailable: true, at: (b && b.at) || null, warnings: [],
        needsTreasuryConfirm: false, needsAccountConfirm: false, treasury: null, identity: null };
    }
    var info;
    try { info = window.QBackup.restorePreviewInfo(b); }
    catch (e) {
      return { ok: false, at: (b && b.at) || null, warnings: [],
        msg: 'معاينة الاسترجاع فشلت (' + String(e && e.message || e) + ') — وقفنا قبل أي كتابة، ومفيش استرجاع حصل.',
        needsTreasuryConfirm: false, needsAccountConfirm: false, treasury: null, identity: null };
    }
    if (!info || typeof info !== 'object') {
      return { ok: false, at: (b && b.at) || null, warnings: [],
        msg: 'معاينة الاسترجاع مرجعتش نتيجة مفهومة — وقفنا قبل أي كتابة، ومفيش استرجاع حصل.',
        needsTreasuryConfirm: false, needsAccountConfirm: false, treasury: null, identity: null };
    }
    if (!info.ok) {
      return { ok: false, at: (b && b.at) || null,
        warnings: info.warnings || [],
        msg: info.msg || info.error || 'النسخة دي تالفة — مش هنسترجعها، ومفيش أي كتابة حصلت.',
        needsTreasuryConfirm: false, needsAccountConfirm: false,
        treasury: info.treasury || null, identity: info.identity || null };
    }
    return { ok: true, at: info.at || (b && b.at) || null, keys: info.keys,
      warnings: info.warnings || [],
      needsTreasuryConfirm: !!info.needsTreasuryConfirm,
      needsAccountConfirm: !!info.needsAccountConfirm,
      treasury: info.treasury || null, identity: info.identity || null };
  }
  function gateMissingMoves(info) {
    var t = info && info.treasury;
    return (t && t.missingMoves != null) ? t.missingMoves : null;
  }
  /* HTML المعاينة + الخانتين. الخانة بتظهر بس لو خطرها موجود، ومش مفعّلة
     افتراضيًا أبدًا — التفعيل قرار المستخدم الصريح لكل خانة لوحدها. */
  function restorePreviewHTML(info, b) {
    info = info || restoreGateInfo(b);
    if (!info.ok) {
      return '<div class="qm-note bad" style="margin-top:8px;white-space:pre-line">' + esc(info.msg) +
        ((info.warnings || []).length ? '\n' + info.warnings.map(esc).join('\n') : '') + '</div>';
    }
    var lines = [];
    lines.push('تاريخ النسخة: <b>' + esc(arDT(info.at || (b && b.at) || 'غير معروف')) + '</b>');
    var t = info.treasury;
    if (t && (t.currentMoves != null || t.backupMoves != null)) {
      lines.push('حركات الخزنة: الحالية <b>' + (t.currentMoves == null ? 'غير معروفة (القسم الحالي مش مقروء)' : fmt(t.currentMoves)) +
        '</b> · اللي في النسخة <b>' + (t.backupMoves == null ? 'غير معروفة' : fmt(t.backupMoves)) + '</b>' +
        (gateMissingMoves(info) != null ? ' · المفقود من النسخة <b>' + fmt(gateMissingMoves(info)) + ' حركة أحدث</b>' : ''));
    } else if (t && t.backupPresent === false) {
      lines.push('النسخة مفيهاش قسم خزنة — الخزنة الحالية هتفضل زي ما هي.');
    }
    var idn = info.identity;
    if (idn && (idn.current || (idn.backup || []).length)) {
      lines.push('الحساب: الحالي <b>' + esc(idn.current || 'غير معروف') + '</b> · حساب النسخة <b>' +
        esc((idn.backup || []).join('، ') || 'غير معروف') + '</b>');
    }
    var html = '<div class="qm-note ' + ((info.needsTreasuryConfirm || info.needsAccountConfirm) ? 'warn' : '') +
      '" style="margin-top:8px"><b>الخزنة والحساب قبل أي كتابة:</b><br>' + lines.join('<br>') +
      ((info.warnings || []).length ? '<br>' + info.warnings.map(esc).join('<br>') : '') + '</div>';
    if (info.needsTreasuryConfirm) {
      var n = gateMissingMoves(info);
      html += '<label style="display:flex;gap:8px;margin-top:10px;align-items:flex-start;font-size:13px">' +
        '<input type="checkbox" id="qbkTreasuryAck" style="margin-top:2px"><span>' +
        (n != null
          ? 'أفهم أن الاسترجاع هيمحو ' + fmt(n) + ' حركة خزنة أحدث، ولقطة الأمان هي طريق الرجوع'
          : 'أفهم أن الاسترجاع هيمحو حركات خزنة أحدث (عددها غير معروف لأن الخزنة الحالية مش مقروءة)، ولقطة الأمان هي طريق الرجوع') +
        '</span></label>';
    }
    if (info.needsAccountConfirm) {
      html += '<label style="display:flex;gap:8px;margin-top:10px;align-items:flex-start;font-size:13px">' +
        '<input type="checkbox" id="qbkAccountAck" style="margin-top:2px"><span>' +
        'أفهم أن النسخة لحساب مختلف عن حساب الجهاز الحالي، وموافق أخلط بياناتها على الجهاز ده' +
        '</span></label>';
    }
    return html;
  }
  /* الخانات ← أعلام. العلم بيتحط بس لو خطره موجود والخانة مفعّلة صراحة؛
     خانة ناقصة = رفض محلي بصفر نداء، وخانة زائدة بلا خطر ما بتمررش علم. */
  function collectRestoreOpts(info, checks) {
    checks = checks || {};
    if (!info || !info.ok) {
      return { ok: false, opts: {}, missing: ['preview'],
        msg: (info && info.msg) || 'معاينة الاسترجاع مش سليمة — مفيش استرجاع ومفيش أي كتابة حصلت.' };
    }
    var opts = {}, missing = [];
    if (info.needsTreasuryConfirm) {
      if (checks.treasury === true) opts.confirmTreasuryRegression = true;
      else missing.push('treasury');
    }
    if (info.needsAccountConfirm) {
      if (checks.account === true) opts.allowDifferentAccount = true;
      else missing.push('account');
    }
    if (missing.length) {
      var what = missing.map(function (m) {
        return m === 'treasury'
          ? 'خانة «أفهم أن الاسترجاع هيمحو حركات خزنة أحدث»'
          : 'خانة «أفهم أن النسخة لحساب مختلف»';
      }).join(' و');
      return { ok: false, opts: {}, missing: missing,
        msg: 'علّم على ' + what + ' الأول بعد مراجعة الأرقام فوق — من غيرها مفيش استرجاع ومفيش أي كتابة حصلت.' };
    }
    return { ok: true, opts: opts, missing: [] };
  }
  function readRestoreChecks(host) {
    var get = function (sel) {
      try { var el = host && host.querySelector ? host.querySelector(sel) : null; return !!(el && el.checked === true); }
      catch (e) { return false; }
    };
    return { treasury: get('#qbkTreasuryAck'), account: get('#qbkAccountAck') };
  }
  /* نص النتيجة الصادق: الرفض/الجزئي برسالتها وأعدادها ومش نجاح أبدًا،
     والنجاح بيقول لقطة الأمان وطريق الرجوع لو النتيجة أعلنتهم فعلًا. */
  function restoreResultText(r) {
    if (!r) return 'الاسترجاع فشل — مفيش نتيجة رجعت من وحدة النسخ، ومش هنعتبره نجاح.';
    if (r.ok && !r.partial) {
      var parts = ['تم الاسترجاع بنجاح' + (r.keys != null ? ' (' + fmt(r.keys) + ' قسم)' : '') + '.'];
      if (r.safety) {
        parts.push('لقطة أمان من الحالة اللي قبل الاسترجاع محفوظة' +
          (r.safety.verified ? ' وموثّقة' : '') + ' على الجهاز' +
          (r.safety.at ? ' بتاريخ ' + arDT(r.safety.at) : '') +
          (r.safety.rotatedPrevious ? '، واللقطة اللي قبلها مدوّرة في خانة prev المميزة' : '') +
          ' — دي طريق الرجوع لو النسخة كانت أقدم من شغلك.');
      } else if (r.msg) parts.push(r.msg);
      if (r.rollback) {
        parts.push('نسخة رجوع الصور: ' +
          (typeof r.rollback === 'string' ? r.rollback : (r.rollback.name || 'محفوظة')) + '.');
      }
      if (r.mediaRollback && r.mediaRollback.unavailable) {
        parts.push(r.mediaRollback.note || 'مفيش نسخة رجوع للصور — لقطة أمان التخزين بس هي الرجوع.');
      }
      return parts.join(' ');
    }
    var head = r.accountSwitched
      ? 'الاسترجاع اتلغى لتبديل الحساب — مش نجاح، ومفيش كتابة على الحساب الحالي.'
      : (r.cancelled
        ? 'الاسترجاع اتلغى — مش نجاح، ومفيش استرجاع حصل من الشاشة دي.'
        : (r.partial ? 'الاسترجاع جزئي — مش نجاح كامل.' : 'الاسترجاع اترفض/فشل — مش نجاح.'));
    var out = [head];
    if (r.msg || r.reason) out.push(r.msg || r.reason);
    if (typeof r.written === 'number' && typeof r.total === 'number') {
      out.push('الأعداد: اتكتب ' + fmt(r.written) + ' من ' + fmt(r.total) + ' قسم.');
    } else if (Array.isArray(r.writtenKeys)) {
      out.push('الأعداد: اتكتب ' + fmt(r.writtenKeys.length) + ' قسم.');
    }
    if (Array.isArray(r.notWrittenKeys) && r.notWrittenKeys.length) {
      out.push('ماتكتبش ' + fmt(r.notWrittenKeys.length) + ' قسم: ' +
        r.notWrittenKeys.slice(0, 8).join('، ') +
        (r.notWrittenKeys.length > 8 ? ' …و' + fmt(r.notWrittenKeys.length - 8) + ' غيرهم' : '') + '.');
    }
    if (Array.isArray(r.partialParts) && r.partialParts.length) {
      out.push('اللي مكملش: ' + r.partialParts.join('، و') + '.');
    }
    if (r.rollback && typeof r.rollback === 'object') {
      if (r.rollback.ok) {
        out.push('الرجوع التلقائي من لقطة الأمان اكتمل واتحقق (' +
          fmt((r.rollback.restoredKeys || []).length) + ' قسم رجع) — الحالة زي ما كانت قبل الاسترجاع.');
      } else {
        var fk = r.rollback.failedKeys || [];
        out.push('الرجوع التلقائي مكملش: فشل رجوع ' + fmt(fk.length) + ' قسم' +
          (fk.length ? ' (' + fk.map(function (x) { return x.key || x; }).join('، ') + ')' : '') +
          ' — دي حالة جزئية معلنة، ولقطة الأمان محفوظة على الجهاز هي طريق الرجوع اليدوي.');
      }
    } else if (r.safety && String(r.msg || '').indexOf('لقطة الأمان') < 0) {
      out.push('لقطة الأمان من الحالة اللي قبل الاسترجاع محفوظة على الجهاز — هي طريق الرجوع.');
    }
    if (r.needsTreasuryConfirm || r.needsAccountConfirm) {
      out.push('محتاج تأكيد صريح جديد من معاينة بالأرقام' +
        (r.needsTreasuryConfirm ? ' على تراجع الخزنة' : '') +
        (r.needsTreasuryConfirm && r.needsAccountConfirm ? ' و' : '') +
        (r.needsAccountConfirm ? ' على اختلاف الحساب' : '') + ' قبل أي محاولة تانية.');
    }
    return out.join(' ');
  }
  var ACCOUNT_SWITCHED_MSG = 'اتبدل الحساب أثناء تأكيد الاسترجاع — الاسترجاع اتلغى ومفيش أي كتابة حصلت على الحساب الحالي. افتح المعاينة من جديد على الحساب الحالي لو لسه عايز تسترجع.';
  /* التنفيذ المحروس المشترك لمساري الشاشة (تلقائية/ملف كامل):
     فحص جيل + معاينة طازة قبل PIN وبعده، والأعلام الممررة هي بس اللي
     الخانات أقرّتها ولسه لازمة في المعاينة الطازة. أي خلل = صفر نداء. */
  function guardedRestoreCall(b, ackOpts, genAtOpen, infoAtOpen) {
    ackOpts = ackOpts || {};
    var gen0 = (genAtOpen == null ? acctGen : genAtOpen);
    if (!window.QBackup || (!window.QBackup.restoreGuarded && !window.QBackup.restore)) {
      return Promise.resolve({ ok: false, msg: 'وحدة النسخ الأساسية مش محمّلة — مفيش استرجاع ومفيش أي كتابة حصلت.' });
    }
    var checkNow = function () {
      if (gen0 !== acctGen) {
        return { ok: false, cancelled: true, accountSwitched: true, msg: ACCOUNT_SWITCHED_MSG };
      }
      var info = restoreGateInfo(b);
      if (!info.ok) return { ok: false, msg: info.msg, warnings: info.warnings };
      /* هوية الحساب اتغيرت حتى لو حدث التبديل فاتنا: التأكيد القديم باطل */
      var cur0 = infoAtOpen && infoAtOpen.identity && infoAtOpen.identity.current;
      var cur1 = info.identity && info.identity.current;
      if (cur0 && cur1 && String(cur0).toLowerCase() !== String(cur1).toLowerCase()) {
        return { ok: false, cancelled: true, accountSwitched: true, msg: ACCOUNT_SWITCHED_MSG };
      }
      var missing = [];
      if (info.needsTreasuryConfirm && ackOpts.confirmTreasuryRegression !== true) missing.push('treasury');
      if (info.needsAccountConfirm && ackOpts.allowDifferentAccount !== true) missing.push('account');
      if (missing.length) {
        return { ok: false,
          needsTreasuryConfirm: missing.indexOf('treasury') >= 0,
          needsAccountConfirm: missing.indexOf('account') >= 0,
          treasury: info.treasury, identity: info.identity, warnings: info.warnings,
          msg: 'المعاينة اتغيرت لحظة التنفيذ وبقت محتاجة تأكيد صريح جديد (' +
            missing.map(function (m) { return m === 'treasury' ? 'تراجع الخزنة' : 'اختلاف الحساب'; }).join(' و') +
            ') — وقفنا قبل أي كتابة ومفيش استرجاع حصل. اقفل وافتح المعاينة وراجع الأرقام والخانات من جديد.' };
      }
      /* أعلام لازمة فعلًا في المعاينة الطازة بس — علم اتقرّ وبطل لزومه ما بيتمررش */
      var opts = {};
      if (info.needsTreasuryConfirm) opts.confirmTreasuryRegression = true;
      if (info.needsAccountConfirm) opts.allowDifferentAccount = true;
      return { ok: true, info: info, opts: opts };
    };
    var first = checkNow();
    if (!first.ok) return Promise.resolve(first);
    var run = function () {
      var again = checkNow();
      if (!again.ok) return Promise.resolve(again);
      var p;
      try {
        if (window.QMedia && window.QBackup.restoreGuarded) p = window.QBackup.restoreGuarded(b, again.opts);
        else p = window.QBackup.restore(b, again.opts);
      } catch (e) { return Promise.resolve({ ok: false, msg: String(e && e.message || e) }); }
      return Promise.resolve(p).then(function (r) {
        return r || { ok: false, msg: 'الاسترجاع فشل — مفيش نتيجة رجعت' };
      }, function (e) {
        return { ok: false, msg: String(e && e.message || e) };
      });
    };
    if (window.QSec && window.QSec.hasPin && window.QSec.hasPin() && window.QSec.ask) {
      var asked;
      try { asked = window.QSec.ask('استرجاع نسخة بيستبدل البيانات الحالية', 'settings'); }
      catch (e) { return Promise.resolve({ ok: false, cancelled: true, msg: 'تأكيد PIN فشل (' + String(e && e.message || e) + ') — مفيش استرجاع ومفيش أي كتابة حصلت' }); }
      return Promise.resolve(asked).then(function (ok) {
        if (!ok) return { ok: false, cancelled: true, msg: 'اتلغى — مفيش PIN صحيح، ومفيش استرجاع حصل' };
        return run(); /* run بيعيد فحص الجيل/المعاينة بعد PIN */
      }, function (e) {
        return { ok: false, cancelled: true, msg: 'تأكيد PIN فشل (' + String(e && e.message || e) + ') — مفيش استرجاع ومفيش أي كتابة حصلت' };
      });
    }
    return run();
  }

  /* استرجاع نسخة تلقائية: معاينة وخانات في الشاشة، وبعدها تنفيذ محروس.
     الاستدعاء القديم autoRestore(id) متوافق: سليم بيشتغل زي قبل، وخطر
     بلا أعلام صريحة بيترفض قبل أي كتابة (من هنا أو من الوحدة الأساسية). */
  function autoRestore(id, ackOpts, genAtOpen, infoAtOpen) {
    var b = autoGet(id);
    if (!b) return Promise.resolve({ ok: false, msg: 'النسخة دي مش موجودة على الجهاز — يمكن اتمسحت' });
    return guardedRestoreCall(b, ackOpts, genAtOpen, infoAtOpen).then(function (r) {
      if (!r || !r.ok || r.partial) return r || { ok: false, msg: 'الاسترجاع فشل' };
      dropStale(b);
      audit('استرجاع نسخة تلقائية', 'نسخة ' + b.day + ' · ' + fmt(r.keys) + ' قسم');
      return r;
    });
  }
  /* الاسترجاع بيستبدل: أي مفتاح بيانات موجود دلوقتي ومش في النسخة بيتشال.
     مفاتيح الجهاز (الجلسة، النسخ التلقائية، تفضيلات الواجهة) مش بتتمس. */
  function dropStale(b) {
    var keep = (b && b.storage) || {};
    var PROTECT = { 'qarar2.session': 1, 'qarar2.nav.closed': 1 };
    scanKeys().forEach(function (k) {
      if (PROTECT[k]) return;
      if (k.indexOf(AUTO_PREFIX) === 0 || k === AUTO_INDEX || k === 'qarar2.kv.backup.pre') return;
      if (k.indexOf('qarar2.data') !== 0 && k.indexOf('qarar2.kv.') !== 0) return;
      if (keep[k]) return;
      try { localStorage.removeItem(k); } catch (e) {}
    });
  }

  /* boot: أول ما التطبيق يفتح كل يوم، وكل شوية — من غير ما يوقف حاجة */
  var booted = false;
  function boot() {
    if (booted) return;
    booted = true;
    if (!window.QBackup) return;
    setTimeout(function () { autoRun({}); }, 6000);
    setInterval(function () { autoRun({}); }, 20 * 60 * 1000);
    try {
      document.addEventListener('visibilitychange', function () { if (!document.hidden) autoRun({}); });
    } catch (e) {}
  }
  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  } catch (e) {}

  /* ================= ٢) تصدير لكل نوع بيانات لوحده ================= */
  function doc() {
    try { return window.QD ? window.QD.load() : {}; } catch (e) { return {}; }
  }
  function employeesRows() {
    /* '*' = كل الفروع: المعاينة/التصدير ما يقصّوش على الفرع النشط (origin) */
    try { if (window.QOps && window.QOps.employees) return window.QOps.employees('*') || []; } catch (e) {}
    return store().items;
  }
  function profitUnit(it) { return r2(num(it.price) - num(it.cost)); }

  /* الأعمدة دي بتوصف البيانات الحقيقية اللي على الجهاز — نفس حقول الشاشات */
  var EXPORTS = {
    items: {
      label: 'الأصناف', sheet: 'الأصناف', file: 'أصناف',
      cols: [['id', 'الكود'], ['name', 'اسم الصنف'], ['cat', 'الفئة'], ['cost', 'التكلفة'], ['price', 'سعر البيع'],
        ['profit', 'الربح للوحدة'], ['stock', 'المخزون'], ['daily', 'بيع/يوم'], ['lead', 'مهلة التوريد (يوم)'],
        ['supplier', 'المورد'], ['expiry', 'أيام الصلاحية'], ['days', 'أيام التغطية'], ['barcode', 'الباركود']],
      rows: function (D) { return (D.items || []).map(function (i) { return { id: i.id, name: i.name, cat: i.cat, cost: num(i.cost), price: num(i.price), profit: profitUnit(i), stock: num(i.stock), daily: num(i.daily), lead: num(i.lead), supplier: i.supplier, expiry: i.expiry, days: i.days, barcode: i.barcode || '' }; }); }
    },
    customers: {
      label: 'العملاء', sheet: 'العملاء', file: 'عملاء',
      cols: [['id', 'الكود'], ['name', 'اسم العميل'], ['phone', 'التليفون'], ['orders', 'عدد الطلبات'], ['revenue', 'إجمالي الشراء'], ['due', 'المستحق عليه']],
      rows: function (D) { return (D.customers || []).map(function (c) { return { id: c.id, name: c.name, phone: c.phone || c.mobile || '', orders: num(c.orders), revenue: num(c.revenue), due: num(c.due) }; }); }
    },
    suppliers: {
      label: 'الموردين', sheet: 'الموردين', file: 'موردين',
      cols: [['id', 'الكود'], ['name', 'اسم المورد'], ['lead', 'مهلة التوريد (يوم)'], ['balance', 'الرصيد المستحق'], ['items', 'عدد الأصناف'], ['otif', 'نسبة الالتزام %'], ['rating', 'التقييم']],
      rows: function (D) { return (D.suppliers || []).map(function (s) { return { id: s.id, name: s.name, lead: num(s.lead), balance: num(s.balance), items: num(s.items), otif: num(s.otif), rating: num(s.rating) }; }); }
    },
    orders: {
      label: 'الطلبات', sheet: 'الطلبات', file: 'طلبات',
      cols: [['id', 'كود الطلب'], ['date', 'التاريخ'], ['time', 'الساعة'], ['customer', 'العميل'], ['item', 'الصنف'], ['itemId', 'كود الصنف'],
        ['qty', 'الكمية'], ['price', 'سعر الوحدة'], ['total', 'الإجمالي'], ['cost', 'التكلفة'], ['profit', 'الربح'], ['status', 'الحالة'], ['due', 'الاستحقاق'], ['branch', 'الفرع'], ['seller', 'البائع']],
      rows: function (D) {
        return (D.orders || []).map(function (o) {
          var qty = num(o.qty), total = num(o.total), cost = num(o.cost);
          return { id: o.id, date: o.date, time: o.time || '', customer: o.customer, item: o.item, itemId: o.itemId || '', qty: qty,
            price: qty > 0 ? r2(total / qty) : 0, total: total, cost: cost, profit: r2(total - cost), status: o.status, due: o.due || '', branch: o.branch || '', seller: o.seller || '' };
        });
      }
    },
    expenses: {
      label: 'المصاريف', sheet: 'المصاريف', file: 'مصاريف',
      cols: [['name', 'بند المصروف'], ['amount', 'المبلغ']],
      rows: function (D) { return (D.expenses || []).map(function (x) { return { name: x.name, amount: num(x.amount) }; }); }
    },
    employees: {
      label: 'الموظفين', sheet: 'الموظفين', file: 'موظفين',
      cols: [['id', 'الكود'], ['name', 'اسم الموظف'], ['role', 'الوظيفة'], ['dept', 'القسم'], ['salary', 'المرتب الشهري'],
        ['phone', 'الموبايل'], ['hire', 'تاريخ التعيين'], ['status', 'الحالة'], ['shift', 'نظام الشيفت'], ['workdays', 'أيام العمل'],
        ['attDays', 'أيام الحضور'], ['deduction', 'خصومات'], ['loan', 'سلف']],
      rows: function () {
        return employeesRows().map(function (e) {
          return { id: e.id, name: e.name, role: e.role || '', dept: e.dept || '', salary: num(e.salary), phone: e.phone || '',
            hire: e.hire || '', status: e.status || (e.active === false ? 'مشي' : 'شغال'), shift: e.shift || '',
            workdays: e.workdays || '', attDays: num(e.attDays), deduction: num(e.deduction), loan: num(e.loan) };
        });
      }
    }
  };
  var EXPORT_ORDER = ['items', 'customers', 'suppliers', 'orders', 'expenses', 'employees'];

  function csvCell(v) {
    var s = v == null ? '' : String(v);
    if (typeof v !== 'number' && (/^[ \t\r\n]*[=+\-@]/.test(s) || /^[\t\r]/.test(s))) s = "'" + s; /* منع حقن صيغ CSV */
    if (/[",\r\n;]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
    return s;
  }
  /* BOM في الأول عشان إكسل يفتح العربي صح من غير ما يتلخبط */
  function toCSV(cols, rows) {
    var lines = [cols.map(function (c) { return csvCell(c[1]); }).join(',')];
    rows.forEach(function (r) { lines.push(cols.map(function (c) { return csvCell(r[c[0]]); }).join(',')); });
    return '\ufeff' + lines.join('\r\n') + '\r\n';
  }
  function exportCSV(type) {
    var spec = EXPORTS[type];
    if (!spec) return { ok: false, msg: 'نوع بيانات غير معروف' };
    if (!canExport()) return { ok: false, msg: 'مفيش صلاحية تصدير' };
    var rows = spec.rows(doc());
    if (!rows.length) { alert('مفيش ' + spec.label + ' تتصدّر — الجدول فاضي.'); return { ok: false, msg: 'فاضي' }; }
    var text = toCSV(spec.cols, rows);
    var name = 'قرار-' + spec.file + '-' + isoToday() + '.csv';
    if (!download(name, text, 'text/csv;charset=utf-8')) return { ok: false, msg: 'التنزيل فشل — جرّب من متصفح تاني' };
    audit('صدّر ' + spec.label + ' (CSV)', fmt(rows.length) + ' صف · ' + sizeText(text.length));
    return { ok: true, name: name, rows: rows.length, bytes: text.length };
  }
  function exportXLSX(type) {
    var spec = EXPORTS[type];
    if (!spec) return { ok: false, msg: 'نوع بيانات غير معروف' };
    if (!canExport()) return { ok: false, msg: 'مفيش صلاحية تصدير' };
    if (!window.XLSX) { window.QEnsureXLSX().then(function () { exportXLSX(type); }).catch(function () { alert('مقدرناش نحمّل مكتبة إكسل — نزّل CSV وافتحه في إكسل، نفس الأعمدة.'); }); return { ok: false, msg: 'XLSX بيتحمّل' }; }
    var rows = spec.rows(doc());
    if (!rows.length) { alert('مفيش ' + spec.label + ' تتصدّر — الجدول فاضي.'); return { ok: false, msg: 'فاضي' }; }
    try {
      var aoa = [spec.cols.map(function (c) { return c[1]; })].concat(rows.map(function (r) {
        return spec.cols.map(function (c) { var v = r[c[0]]; return v == null ? '' : v; });
      }));
      var ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = spec.cols.map(function () { return { wch: 18 }; });
      var wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, spec.sheet);
      var name = 'قرار-' + spec.file + '-' + isoToday() + '.xlsx';
      XLSX.writeFile(wb, name);
      audit('صدّر ' + spec.label + ' (إكسل)', fmt(rows.length) + ' صف');
      return { ok: true, name: name, rows: rows.length };
    } catch (e) { return { ok: false, msg: 'كتابة ملف إكسل فشلت: ' + String(e && e.message || e) }; }
  }

  /* ================= ٣) الاستيراد الذكي ================= */
  /* كلمات مفتاحية عربي وإنجليزي لكل حقل — الملف بيتقري من غير ما المستخدم يظبط حاجة.
     الحقول نفسها بتتجاب من QIO.types (js__data-io.js) عشان يفضل مصدر واحد للحقيقة. */
  var SYN = {
    name: ['اسم', 'الاسم', 'name', 'full name', 'title'],
    cat: ['فئة', 'الفئة', 'تصنيف', 'التصنيف', 'قسم', 'category', 'cat', 'group', 'type'],
    cost: ['تكلفة', 'التكلفة', 'سعر الشراء', 'شراء', 'cost', 'buy', 'purchase price', 'unit cost'],
    price: ['سعر', 'السعر', 'سعر البيع', 'بيع', 'price', 'sell', 'sale price', 'retail'],
    stock: ['كمية', 'الكمية', 'مخزون', 'المخزون', 'رصيد', 'stock', 'qty', 'quantity', 'on hand'],
    daily: ['بيع/يوم', 'معدل البيع', 'بيع يومي', 'daily', 'sales per day', 'velocity'],
    lead: ['مهلة', 'مهلة التوريد', 'مدة التوريد', 'lead', 'lead time', 'delivery days'],
    expiry: ['صلاحية', 'الصلاحية', 'ايام الصلاحية', 'expiry', 'shelf life'],
    barcode: ['باركود', 'الباركود', 'كود', 'barcode', 'ean', 'sku', 'code'],
    supplier: ['مورد', 'المورد', 'اسم المورد', 'supplier', 'vendor'],
    due: ['مستحق', 'المستحق', 'مديونية', 'دين', 'رصيد العميل', 'due', 'debt', 'owed', 'balance due'],
    phone: ['تليفون', 'التليفون', 'موبايل', 'الموبايل', 'هاتف', 'رقم', 'phone', 'mobile', 'tel', 'whatsapp'],
    balance: ['رصيد', 'الرصيد', 'رصيد المورد', 'مستحق للمورد', 'balance', 'payable', 'owed'],
    amount: ['مبلغ', 'المبلغ', 'قيمة', 'amount', 'value', 'total'],
    role: ['وظيفة', 'الوظيفة', 'المسمى', 'المسمى الوظيفي', 'role', 'job', 'position', 'designation'],
    dept: ['قسم', 'القسم', 'ادارة', 'الإدارة', 'department', 'dept', 'section'],
    salary: ['مرتب', 'المرتب', 'راتب', 'الراتب', 'اجر', 'الأجر', 'salary', 'wage', 'pay', 'net salary'],
    hire: ['تعيين', 'التعيين', 'تاريخ التعيين', 'بداية العمل', 'hire', 'hired', 'joining', 'start date'],
    status: ['حالة', 'الحالة', 'status', 'state', 'active'],
    shift: ['شيفت', 'الشيفت', 'شفت', 'وردية', 'shift', 'roster'],
    workdays: ['ايام العمل', 'أيام العمل', 'ايام', 'أيام', 'workdays', 'days', 'schedule'],
    attDays: ['حضور', 'أيام الحضور', 'ايام الحضور', 'attendance', 'present', 'days present'],
    deduction: ['خصم', 'خصومات', 'الخصومات', 'deduction', 'deductions', 'penalty'],
    loan: ['سلف', 'سلفة', 'السلف', 'loan', 'advance', 'advances']
  };
  /* كلمات الاسم بتتغير حسب النوع: عمود «المورد» في ملف أصناف = المورد،
     ونفس العمود في ملف موردين = اسم المورد. عشان كده الاسم بيتعرف من سياق النوع. */
  var SYN_TYPE = {
    items: { name: ['صنف', 'الصنف', 'اسم الصنف', 'منتج', 'المنتج', 'item', 'product', 'item name'] },
    customers: { name: ['عميل', 'العميل', 'اسم العميل', 'customer', 'client', 'customer name'] },
    suppliers: { name: ['مورد', 'المورد', 'اسم المورد', 'supplier', 'vendor', 'supplier name'] },
    employees: { name: ['موظف', 'الموظف', 'اسم الموظف', 'employee', 'staff', 'worker', 'employee name'] },
    expenses: { name: ['بند', 'البند', 'بند المصروف', 'اسم البند', 'expense', 'expense name'] }
  };
  function synFor(type, key) {
    var base = SYN[key] || [];
    var extra = (SYN_TYPE[type] || {})[key];
    return extra ? base.concat(extra) : base;
  }
  /* الطلبات بتتصدّر بس — بنكتشفها عشان نقول للمستخدم إن الملف ده مش للاستيراد */
  var ORDERS_FIELDS = [
    { key: 'odate', label: 'التاريخ', req: true, syn: ['تاريخ', 'التاريخ', 'date', 'day'] },
    { key: 'ocustomer', label: 'العميل', req: true, syn: ['عميل', 'العميل', 'customer', 'client'] },
    { key: 'oitem', label: 'الصنف', req: false, syn: ['صنف', 'الصنف', 'منتج', 'item', 'product'] },
    { key: 'oqty', label: 'الكمية', req: false, syn: ['كمية', 'الكمية', 'qty', 'quantity'] },
    { key: 'ototal', label: 'الإجمالي', req: false, syn: ['اجمالي', 'الإجمالي', 'total', 'amount'] },
    { key: 'ostatus', label: 'الحالة', req: false, syn: ['حالة', 'الحالة', 'status'] }
  ];

  function qioTypes() { try { return (window.QIO && window.QIO.types) || null; } catch (e) { return null; } }
  function fieldDefs(type) {
    var T = qioTypes();
    if (!T || !T[type] || !T[type].fields) return null;
    return T[type].fields.map(function (f) { return { key: f[0], label: f[1], req: !!f[2] }; });
  }
  function typeLabel(type) {
    var T = qioTypes();
    return (T && T[type] && T[type].label) || type;
  }
  var IMPORT_ORDER = ['items', 'customers', 'suppliers', 'employees', 'expenses'];

  function scoreCell(header, words) {
    var h = norm(header);
    if (!h) return 0;
    var best = 0;
    (words || []).forEach(function (w) {
      var nw = norm(w);
      if (!nw) return;
      var s = 0;
      if (h === nw) s = 100;
      else if (h.indexOf(nw) === 0) s = 88 - Math.min(20, h.length - nw.length);
      else if (h.indexOf(nw) > -1) s = 74 - Math.min(24, h.length - nw.length);
      else if (nw.indexOf(h) === 0 && h.length >= 3) s = 60;
      if (s > best) best = s;
    });
    return best;
  }
  /* خريطة أعمدة: كل حقل بياخد أقوى عمود ليه، والعمود مش بيتاخد مرتين */
  function guessAll(headers, fields, type) {
    var triples = [];
    fields.forEach(function (f) {
      var words = f.syn || synFor(type, f.key);
      (headers || []).forEach(function (h, i) {
        var s = scoreCell(h, words);
        if (s >= 30) triples.push({ key: f.key, col: i, score: s });
      });
    });
    triples.sort(function (a, b) { return b.score - a.score; });
    var map = {}, usedCol = {};
    fields.forEach(function (f) { map[f.key] = -1; });
    triples.forEach(function (t) {
      if (map[t.key] >= 0 || usedCol[t.col]) return;
      map[t.key] = t.col; usedCol[t.col] = 1;
    });
    return map;
  }
  /* كشف النوع: أعلى نتيجة تفوز، والشرط إن الحقول الإجبارية كلها اتلاقت */
  function detectType(headers) {
    var out = [];
    IMPORT_ORDER.forEach(function (type) {
      var fields = fieldDefs(type);
      if (!fields) return;
      var map = guessAll(headers, fields, type), score = 0, reqMiss = 0, hit = 0;
      fields.forEach(function (f) {
        if (map[f.key] >= 0) { hit++; score += f.req ? 14 : 6; }
        else if (f.req) { reqMiss++; score -= 8; }
      });
      if (reqMiss) score -= 6;
      out.push({ type: type, label: typeLabel(type), score: score, map: map, fields: fields, hit: hit, reqMiss: reqMiss });
    });
    var omap = guessAll(headers, ORDERS_FIELDS, 'orders'), oscore = 0, oreq = 0;
    ORDERS_FIELDS.forEach(function (f) { if (omap[f.key] >= 0) oscore += f.req ? 14 : 6; else if (f.req) oreq++; });
    if (oreq) oscore -= 10;
    out.push({ type: 'orders', label: 'الطلبات', score: oscore, map: omap, fields: ORDERS_FIELDS, hit: 0, reqMiss: oreq, detectOnly: true });
    out.sort(function (a, b) { return b.score - a.score; });
    var best = out[0];
    if (!best || best.score < 12) return { type: '', label: '', score: 0, map: {}, fields: [], candidates: out };
    return best;
  }

  /* ============ قراءة الملف: CSV بجافاسكريبت، وإكسل بالمكتبة الموجودة على الجهاز ============ */
  function countDelim(line, d) {
    var n = 0, q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line.charAt(i);
      if (ch === '"') q = !q;
      else if (!q && ch === d) n++;
    }
    return n;
  }
  function parseCSV(text) {
    var s = String(text == null ? '' : text).replace(/^\ufeff/, '');
    var lines = s.split(/\r?\n/).filter(function (l) { return str(l) !== ''; });
    var first = lines[0] || '';
    var delim = ',', bestN = -1;
    [',', ';', '\t', '|'].forEach(function (d) { var n = countDelim(first, d); if (n > bestN) { bestN = n; delim = d; } });
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (q) {
        if (ch === '"') { if (s.charAt(i + 1) === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === delim) { row.push(cell); cell = ''; }
      else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
      else if (ch === '\r') { /* CRLF */ }
      else cell += ch;
    }
    row.push(cell); rows.push(row);
    return rows.filter(function (r) { return r.some(function (c) { return str(c) !== ''; }); });
  }
  function readTable(file, cb) {
    var name = String((file && file.name) || '').toLowerCase();
    var isCsv = /\.(csv|txt|tsv)$/.test(name);
    var fr = new FileReader();
    fr.onerror = function () { cb({ error: 'مقدرناش نقرا الملف من الجهاز' }); };
    fr.onload = function (e) {
      try {
        if (isCsv) return cb({ aoa: parseCSV(String(e.target.result || '')) });
        if (!window.XLSX) { window.QEnsureXLSX().then(function () { readTable(file, cb); }).catch(function () { cb({ error: 'مقدرناش نحمّل مكتبة إكسل — جرّب CSV أو اتأكد من النت أول مرة' }); }); return; }
        var wb = XLSX.read(new Uint8Array(e.target.result), { type: 'array' });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '' });
        cb({ aoa: aoa });
      } catch (err) { cb({ error: 'الملف مش مقروء: ' + String(err && err.message || err) }); }
    };
    if (isCsv) fr.readAsText(file, 'utf-8');
    else fr.readAsArrayBuffer(file);
  }

  /* ============ بناء خطة الاستيراد: كل صف ليه حكم واضح قبل أي كتابة ============ */
  function rowTo(type, get, warns) {
    var name = str(get('name'));
    if (!name) return { error: 'الاسم فاضي' };
    var rec = { name: name }, changes = {}, i, raw;
    var take = function (key, val) { raw = get(key); if (str(raw) !== '') changes[key] = val; };

    if (type === 'items') {
      var cost = num(get('cost')), price = num(get('price'));
      if (cost <= 0 && price > 0) { cost = price; warns.push('التكلفة مش في الملف — اتحطت زي سعر البيع، عدّلها من شاشة الأصناف'); }
      if (cost <= 0 && price <= 0) return { error: 'مفيش تكلفة ولا سعر' };
      if (price <= 0) price = r2(cost * 1.25);
      var stock = num(get('stock')), daily = num(get('daily'));
      rec.cat = str(get('cat')) || 'مستورد';
      rec.cost = r2(cost); rec.price = r2(price); rec.stock = stock; rec.daily = daily;
      rec.lead = num(get('lead')) || 7;
      rec.supplier = str(get('supplier')) || 'مورد المحل';
      rec.days = daily > 0 ? Math.round((stock / daily) * 10) / 10 : 999;
      rec.barcode = str(get('barcode'));
      if (str(get('expiry')) !== '') rec.expiry = num(get('expiry'));
      ['cost', 'price', 'stock', 'daily', 'cat', 'supplier', 'lead', 'barcode'].forEach(function (k) { take(k, rec[k]); });
      if (str(get('expiry')) !== '') changes.expiry = rec.expiry;
      return { rec: rec, changes: changes, name: name };
    }

    if (type === 'customers') {
      rec.orders = 0; rec.revenue = 0; rec.due = num(get('due')); rec.phone = str(get('phone'));
      take('due', rec.due); take('phone', rec.phone);
      return { rec: rec, changes: changes, name: name };
    }

    if (type === 'suppliers') {
      rec.items = 0; rec.lead = num(get('lead')) || 7; rec.otif = 0; rec.balance = num(get('balance')); rec.rating = 0;
      take('lead', rec.lead); take('balance', rec.balance);
      return { rec: rec, changes: changes, name: name };
    }

    if (type === 'expenses') {
      var amt = num(get('amount'));
      if (amt <= 0) return { error: 'المبلغ مش رقم أو صفر' };
      rec.amount = r2(amt);
      changes.amount = rec.amount;
      return { rec: rec, changes: changes, name: name };
    }

    if (type === 'employees') {
      var stRaw = norm(get('status')), status = 'شغال';
      if (stRaw && (stRaw.indexOf('مشي') > -1 || stRaw.indexOf('استقال') > -1 || stRaw.indexOf('left') > -1 || stRaw.indexOf('resign') > -1 || stRaw.indexOf('inactive') > -1)) status = 'مشي';
      else if (stRaw && (stRaw.indexOf('اجاز') > -1 || stRaw.indexOf('leave') > -1 || stRaw.indexOf('vacation') > -1)) status = 'إجازة';
      var shRaw = norm(get('shift'));
      var shift = (shRaw.indexOf('2') > -1 || shRaw.indexOf('اتنين') > -1 || shRaw.indexOf('شيفتين') > -1 || shRaw.indexOf('two') > -1 || shRaw.indexOf('double') > -1) ? 'شيفتين' : 'شيفت واحد';
      rec.role = str(get('role')) || 'موظف';
      rec.dept = str(get('dept'));
      rec.salary = num(get('salary'));
      rec.phone = str(get('phone'));
      rec.hire = str(get('hire'));
      rec.status = status;
      rec.shift = shift;
      rec.workdays = str(get('workdays')) || 'السبت — الخميس';
      rec.attDays = num(get('attDays'));
      rec.deduction = num(get('deduction'));
      rec.loan = num(get('loan'));
      ['role', 'dept', 'salary', 'phone', 'hire', 'workdays', 'attDays', 'deduction', 'loan'].forEach(function (k) { take(k, rec[k]); });
      if (str(get('status')) !== '') changes.status = status;
      if (str(get('shift')) !== '') changes.shift = shift;
      return { rec: rec, changes: changes, name: name };
    }
    return { error: 'نوع بيانات غير معروف' };
  }

  function buildPlan(type, head, rows, map, mode, existing) {
    map = map || {};
    var byName = {};
    (existing || []).forEach(function (x) { if (x && x.name) byName[norm(x.name)] = x; });
    var plan = { type: type, rows: [], counts: { add: 0, update: 0, skip: 0, error: 0, warn: 0 } };
    (rows || []).forEach(function (row, i) {
      var warns = [];
      var get = function (k) { var ix = map[k]; return (ix == null || ix < 0) ? '' : (row[ix] == null ? '' : row[ix]); };
      var r = rowTo(type, get, warns);
      var line = i + 2;
      if (r.error) { plan.rows.push({ line: line, action: 'error', name: str(get('name')), error: r.error }); plan.counts.error++; return; }
      var ex = byName[norm(r.name)];
      if (ex && mode !== 'add') {
        plan.rows.push({ line: line, action: 'update', name: r.name, changes: r.changes, warn: warns, id: ex.id || '' });
        plan.counts.update++;
      } else {
        plan.rows.push({ line: line, action: 'add', name: r.name, rec: r.rec, warn: warns });
        plan.counts.add++;
      }
      if (warns.length) plan.counts.warn++;
    });
    return plan;
  }

  var PREFIX = { items: 'IT-', customers: 'CU-', suppliers: 'SP-' };
  var BASE = { items: 9200, customers: 950, suppliers: 950 };
  function nextId(list, prefix, base) {
    var max = base;
    (list || []).forEach(function (x) {
      var m = String((x && x.id) || '').match(/(\d+)\s*$/);
      if (!m) return;
      var n = parseInt(m[1], 10);
      if (isFinite(n) && n > max) max = n;
    });
    return prefix + (max + 1);
  }

  function applyEmployees(plan) {
    if (!window.QOps || !window.QOps.addEmployee) return { ok: false, msg: 'وحدة الموظفين مش محمّلة — الاستيراد للموظفين مش متاح دلوقتي' };
    var byName = {};
    employeesRows().forEach(function (e) { if (e && e.name) byName[norm(e.name)] = e; });
    var added = 0, updated = 0, failed = 0, errors = [];
    plan.rows.forEach(function (p) {
      if (p.action === 'error' || p.action === 'skip') return;
      if (p.action === 'update') {
        var ex = byName[norm(p.name)];
        if (!ex) { p.action = 'error'; p.error = 'الموظف مش موجود بعد التحديث — جرّب تاني'; failed++; return; }
        Object.keys(p.changes || {}).forEach(function (k) { ex[k] = p.changes[k]; });
        ex.active = (ex.status || 'شغال') !== 'مشي';
        try { window.QOps.saveEmp(ex); updated++; }
        catch (e) { failed++; errors.push('صف ' + p.line + ' (' + p.name + '): ' + String(e && e.message || e)); }
      } else {
        var res = window.QOps.addEmployee(p.rec);
        if (!res || !res.ok) { failed++; errors.push('صف ' + p.line + ' (' + p.name + '): ' + ((res && res.msg) || 'مش اتحفظ')); return; }
        res.emp.attDays = num(p.rec.attDays);
        res.emp.deduction = num(p.rec.deduction);
        res.emp.loan = num(p.rec.loan);
        try { if (window.QOps.saveEmp) window.QOps.saveEmp(res.emp); } catch (e) {}
        added++;
      }
    });
    return { ok: added + updated > 0, added: added, updated: updated, failed: failed, errors: errors };
  }

  function applyPlan(type, plan) {
    if (type === 'employees') return applyEmployees(plan);
    if (!window.QD || !window.QD.load || !window.QD.save) return { ok: false, msg: 'وحدة البيانات الأساسية مش محمّلة' };
    var D = window.QD.load();
    var list = D[type] || (D[type] = []);
    var byName = {};
    list.forEach(function (x) { if (x && x.name) byName[norm(x.name)] = x; });
    var added = 0, updated = 0;
    plan.rows.forEach(function (p) {
      if (p.action === 'error' || p.action === 'skip') return;
      if (p.action === 'update') {
        var ex = byName[norm(p.name)];
        if (!ex) return;
        Object.keys(p.changes || {}).forEach(function (k) { ex[k] = p.changes[k]; });
        /* أيام التغطية بتتحسب من الرقم النهائي بعد الدمج، مش من الملف لوحده */
        if (type === 'items') {
          var stk = num(ex.stock), dly = num(ex.daily);
          ex.days = dly > 0 ? Math.round((stk / dly) * 10) / 10 : 999;
        }
        updated++;
      } else {
        var rec = p.rec;
        if (type !== 'expenses') rec.id = nextId(list, PREFIX[type] || 'XX-', BASE[type] || 900);
        list.push(rec); byName[norm(rec.name)] = rec;
        added++;
      }
    });
    /* الحفظ لازم ينجح — لو فشل بنقول للمستخدم بصراحة إن مفيش حاجة اتكتبت */
    if (!window.QD.save(D)) {
      var why = '';
      try { if (window.QD.lastSaveError) why = window.QD.lastSaveError.error || ''; } catch (e) {}
      return { ok: false, msg: 'الحفظ على الجهاز فشل' + (why ? ' (' + why + ')' : '') + ' — مفيش حاجة اتكتبت، والبيانات القديمة زي ما هي' };
    }
    return { ok: true, added: added, updated: updated, failed: 0, errors: [] };
  }

  /* ================= ٤) نسخة كاملة واحدة: تصدير + معاينة أعداد قبل الاسترجاع ================= */
  function countsFrom(b) {
    var st = (b && b.storage) || {};
    var out = { items: 0, orders: 0, customers: 0, suppliers: 0, expenses: 0, employees: 0, jobs: 0, keys: 0, users: 0, images: 0, invoices: 0, cashMoves: 0, at: (b && b.at) || '' };
    out.keys = Object.keys(st).length;
    out.users = ((b && b.users) || []).length;
    out.images = ((b && b.media) || []).length;
    var pj = function (k) { try { return JSON.parse(st[k] || 'null'); } catch (e) { return null; } };
    var d = pj('qarar2.data.v1');
    if (d) {
      out.items = (d.items || []).length; out.orders = (d.orders || []).length;
      out.customers = (d.customers || []).length; out.suppliers = (d.suppliers || []).length;
      out.expenses = (d.expenses || []).length;
    }
    var em = pj('qarar2.kv.org.employees');
    if (em && em.items) out.employees = em.items.length;
    ['qarar2.kv.retail.invoices', 'qarar2.kv.invoices', 'qarar2.kv.invoices.v1'].forEach(function (k) {
      var v = pj(k); var arr = Array.isArray(v) ? v : (v && v.items);
      if (Array.isArray(arr)) out.invoices += arr.filter(function (x) { return x && x.status !== 'ملغية'; }).length;
    });
    /* العملاء/الموردين الحقيقيين في crm.v1 مش المستند بس — اتحاد بالاسم
       من غير عدّ مزدوج، والمرتجعات من retail.cn (origin) */
    var names = {}, supNames = {};
    if (d && Array.isArray(d.customers)) d.customers.forEach(function (c) { var n = String((c && c.name) || '').trim(); if (n) names[n] = 1; });
    if (d && Array.isArray(d.suppliers)) d.suppliers.forEach(function (c) { var n = String((c && c.name) || '').trim(); if (n) supNames[n] = 1; });
    var crm = pj('qarar2.kv.crm.v1');
    if (crm && crm.customers) Object.keys(crm.customers).forEach(function (k) { var c = crm.customers[k]; var n = String((c && c.name) || '').trim(); if (n) names[n] = 1; });
    if (crm && crm.suppliers) Object.keys(crm.suppliers).forEach(function (k) { var c = crm.suppliers[k]; var n = String((c && c.name) || '').trim(); if (n) supNames[n] = 1; });
    if (Object.keys(names).length) out.customers = Object.keys(names).length;
    if (Object.keys(supNames).length) out.suppliers = Object.keys(supNames).length;
    var cn = pj('qarar2.kv.retail.cn');
    out.creditNotes = ((cn && cn.items) || []).length;
    var cbk = pj('qarar2.kv.cashbox');
    if (cbk && Array.isArray(cbk.moves)) out.cashMoves = cbk.moves.length;
    var g = pj('qarar2.kv.gtypes');
    if (g) Object.keys(g).forEach(function (t) { var rec = g[t]; if (rec && rec.jobs) out.jobs += rec.jobs.length; });
    return out;
  }
  function countsBox(c) {
    var cells = [['أصناف', c.items], ['فواتير بيع', c.invoices || 0], ['حركات خزنة', c.cashMoves || 0], ['طلبات', c.orders], ['عملاء', c.customers], ['موردين', c.suppliers], ['مصاريف', c.expenses], ['موظفين', c.employees]];
    if (c.creditNotes) cells.push(['مرتجعات', c.creditNotes]);
    if (c.jobs) cells.push(['شغلانات', c.jobs]);
    if (c.images) cells.push(['صور إثبات', c.images]);
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px;margin:8px 0">' +
      cells.map(function (x) {
        return '<div style="background:var(--surface-2);border:1px solid var(--border);border-radius:12px;padding:8px 10px;text-align:center">' +
          '<div style="font-size:11px;color:var(--text-2)">' + esc(x[0]) + '</div>' +
          '<div class="num" style="font-size:17px;font-weight:800">' + fmt(x[1]) + '</div></div>';
      }).join('') + '</div>';
  }

  /* تصدير: ملف JSON واحد. بكلمة سر (مقفول) أو من غيرها (مفتوح ومقروء) — والاتنين بيتسترجعوا. */
  function exportFull(pass) {
    if (!window.QBackup || !window.QBackup.build) return Promise.resolve({ ok: false, msg: 'وحدة النسخ الأساسية مش محمّلة' });
    if (!canExport()) return Promise.resolve({ ok: false, msg: 'مفيش صلاحية تصدير' });
    var built = null;
    return buildSafe().then(function (b) {
      built = stripLocal(b);
      if (pass && String(pass).length) return window.QBackup.encryptWith(built, String(pass)).then(function (enc) { return { obj: enc, enc: true }; });
      return { obj: built, enc: false };
    }).then(function (x) {
      var txt;
      try { txt = JSON.stringify(x.obj); } catch (e) { return { ok: false, msg: 'النسخة مش قابلة للتحويل لملف' }; }
      var name = 'قرار-نسخة-كاملة-' + isoToday() + (x.enc ? '-مقفولة' : '-مفتوحة') + '.json';
      if (!download(name, txt, 'application/json')) return { ok: false, msg: 'التنزيل فشل — جرّب من متصفح تاني' };
      var c = countsFrom(built);
      audit(x.enc ? 'نزّل نسخة كاملة مقفولة' : 'نزّل نسخة كاملة مفتوحة',
        sizeText(txt.length) + ' · أصناف ' + fmt(c.items) + ' · طلبات ' + fmt(c.orders) + ' · موظفين ' + fmt(c.employees));
      return { ok: true, name: name, bytes: txt.length, counts: c, encrypted: x.enc };
    }).catch(function (e) { return { ok: false, msg: 'تجهيز النسخة فشل: ' + String(e && e.message || e) }; });
  }

  /* استرجاع نسخة كاملة: المعاينة والخانات في نافذة الاستيراد، والتنفيذ هنا
     محروس بالجيل/المعاينة الطازة. الاستدعاء القديم restoreFull(b) متوافق:
     سليم زي قبل، وخطر بلا أعلام صريحة بيترفض قبل أي كتابة. */
  function restoreFull(b, ackOpts, genAtOpen, infoAtOpen) {
    return guardedRestoreCall(b, ackOpts, genAtOpen, infoAtOpen).then(function (r) {
      if (!r || !r.ok || r.partial) return r || { ok: false, msg: 'الاسترجاع فشل' };
      dropStale(b);
      audit('استرجاع نسخة كاملة من ملف', 'نسخة بتاريخ ' + (b.at || '') + ' · ' + fmt(r.keys) + ' قسم');
      return r;
    });
  }
  /* عرض نتيجة الاسترجاع في نافذة التأكيد: فشل/رفض/جزئي بيقعد في النافذة
     برسالتها وأعدادها ومش نجاح، ونجاح بيقفل ويعرض لقطة الأمان وطريق
     الرجوع في تنبيه قبل إعادة التحميل (من غير خطوة زائدة في المسار السليم). */
  function showRestoreOutcome(api, r) {
    if (!r || !r.ok || r.partial) { api.msg(restoreResultText(r), true); return false; }
    api.close();
    toast(restoreResultText(r) + ' بنعيد تحميل التطبيق…');
    setTimeout(function () { try { location.reload(); } catch (e) {} }, 2600);
    return true;
  }

  /* ================= ٥) الشاشة: قسم «احترافي» جوه صفحة النسخة الاحتياطية ================= */
  function panel(title, chip, body, foot) {
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>' + esc(title) + '</h2><div class="spacer"></div>' +
      (chip ? '<span class="chip">' + esc(chip) + '</span>' : '') + '</div>' +
      '<div style="padding:14px">' + body + '</div>' +
      (foot ? '<div style="padding:0 14px 14px">' + foot + '</div>' : '') + '</div>';
  }
  /* قائمة النسخ: صفوف مرنة بتتظبط على الموبايل بدل جدول بيتزنق */
  function autoTable() {
    var list = autoList();
    if (!list.length) {
      return '<div class="qm-note">مفيش نسخة تلقائية لسه. أول نسخة بتتاخد لوحدها أول ما تفتح التطبيق في يوم جديد، أو دوس «اعمل نسخة النهارده».</div>';
    }
    return list.map(function (x) {
      var secs = x.keys || (x.counts && x.counts.keys) || Object.keys(x.storage || {}).length;
      return '<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:9px 2px;border-top:1px solid var(--border)">' +
        '<div style="min-width:132px;flex:1">' +
        '<b style="font-size:13px">' + esc(arD(x.at)) + '</b>' +
        '<div style="font-size:11.5px;color:var(--text-2)">' + esc(arT(x.at)) + ' · ' + sizeText(x.bytes) + ' · ' + fmt(secs) + ' قسم</div>' +
        '</div>' +
        '<div style="display:flex;gap:6px">' +
        '<button class="btn" data-qbk="restore" data-id="' + esc(x.id) + '" style="height:30px;font-size:12px;padding:0 12px">استرجاع</button>' +
        '<button class="btn ghost" data-qbk="del" data-id="' + esc(x.id) + '" style="height:30px;font-size:12px;padding:0 12px">مسح</button>' +
        '</div></div>';
    }).join('');
  }
  function exportGrid() {
    var D = doc();
    return '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:10px">' +
      EXPORT_ORDER.map(function (t) {
        var s = EXPORTS[t], n = 0;
        try { n = s.rows(D).length; } catch (e) { n = 0; }
        return '<div style="border:1px solid var(--border);border-radius:14px;padding:10px;background:var(--surface-2)">' +
          '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><b style="font-size:13.5px">' + esc(s.label) + '</b>' +
          '<span class="chip" style="margin-right:auto">' + fmt(n) + '</span></div>' +
          '<div style="display:flex;gap:6px">' +
          '<button class="btn" data-qbk="csv" data-type="' + t + '" style="flex:1;height:32px;font-size:12px;padding:0 8px">CSV</button>' +
          '<button class="btn" data-qbk="xlsx" data-type="' + t + '" style="flex:1;height:32px;font-size:12px;padding:0 8px">إكسل</button>' +
          '</div></div>';
      }).join('') + '</div>';
  }
  function proInner() {
    var list = autoList(), last = list[0] || null;
    return '<div id="qbkReport"></div>' +
      panel('النسخة اليومية التلقائية', (list.length ? fmt(list.length) + ' من ' + fmt(KEEP) : 'لسه مفيش'),
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">' +
        '<span class="tag ' + (last ? 'ok' : '') + '">' + (last ? 'آخر نسخة: ' + esc(arDT(last.at)) : 'مفيش نسخة تلقائية') + '</span>' +
        '<span class="chip">المحفوظ: ' + sizeText(autoBytes()) + '</span>' +
        '<button class="btn primary" id="qbkAutoNow" style="height:34px;font-size:12.5px;margin-right:auto">اعمل نسخة النهارده</button></div>' +
        '<div id="qbkAutoMsg" class="qdate-hint"></div>' + autoTable(),
        '<div class="qm-note">النسخة التلقائية بتتاخد لوحدها أول ما تفتح التطبيق كل يوم، وبتشيل كل بيانات الشغل من غير صور الإثبات (الصور محفوظة في مخزن الجهاز وبتفضل مكانها). آخر ' + fmt(KEEP) + ' نسخ بس بتتحفظ، وأقدم واحدة بتتشال لوحدها لما المساحة تضيق.</div>') +
      panel('تصدير لكل نوع لوحده', 'CSV + إكسل',
        exportGrid(),
        '<div class="qm-note">كل نوع في ملف لوحده بأعمدته الحقيقية. CSV بيفتح في إكسل والعربي فيه مظبوط. لو حابب كل الأنواع في ملف واحد، استخدم «تصدير Excel» فوق.</div>') +
      panel('استيراد ذكي', 'CSV أو إكسل',
        '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">' +
        '<button class="btn primary" id="qbkImport" style="height:36px;font-size:13px">اختار ملف واستورد</button>' +
        '<span style="font-size:12px;color:var(--text-2)">أصناف · عملاء · موردين · موظفين · مصاريف</span></div>',
        '<div class="qm-note">بنقرا الملف ونكتشف نوعه والأعمدة لوحدنا، بنعرض أول صفوف وخريطة الأعمدة، وبنستورد بس بعد ما توافق. الصفوف المكررة بتتحدّث مش بتتضاعف، وأي صف فيه مشكلة بيتقال اسمه وسببه.</div>') +
      panel('نسخة كاملة في ملف واحد', 'JSON',
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<button class="btn primary" id="qbkFullOut" style="height:36px;font-size:13px">نزّل نسخة كاملة</button>' +
        '<button class="btn" id="qbkFullIn" style="height:36px;font-size:13px">استرجع من ملف (بمعاينة كاملة)</button></div>',
        '<div class="qm-note">الملف فيه كل حاجة: أصناف، طلبات، عملاء، موردين، مصاريف، موظفين، خزنة، صلاحيات، وسجل التعديلات. تقدر تقفله بكلمة سر أو تسيبه مفتوح يفتح بأي برنامج. الاسترجاع بيستبدل البيانات الحالية، وبنعرض الأعداد والتحذير قبل أي كتابة.</div>');
  }
  function proHTML() { return '<div id="qbkPro">' + proInner() + '</div>'; }
  function refreshPro() {
    var host = $('qbkPro');
    if (!host) return;
    host.innerHTML = proInner();
  }

  /* ================= ٦) ربط الشاشة ================= */
  function doExport(kind, type) {
    var r = kind === 'xlsx' ? exportXLSX(type) : exportCSV(type);
    if (!r || !r.ok) { if (r && r.msg && r.msg !== 'فاضي' && r.msg !== 'مفيش صلاحية تصدير') toast(r.msg); return r; }
    toast('اتنزّل: ' + r.name);
    return r;
  }
  function runAutoNow() {
    var btn = $('qbkAutoNow'), msg = $('qbkAutoMsg');
    if (btn) { btn.disabled = true; btn.textContent = 'بنعمل النسخة…'; }
    if (msg) { msg.textContent = 'بنجهّز النسخة…'; msg.className = 'qdate-hint'; }
    autoRun({ force: true }).then(function (r) {
      refreshPro(); bindPro();
      var m = $('qbkAutoMsg');
      if (!m) return;
      m.textContent = r && r.ok && !r.skipped
        ? 'اتحفظت نسخة ' + sizeText(r.bytes) + (r.dropped ? ' — واتشالت ' + fmt(r.dropped) + ' نسخة قديمة عشان المساحة' : '')
        : ((r && (r.reason || r.msg)) || 'النسخة فشلت');
      m.className = 'qdate-hint ' + (r && r.ok ? 'ok' : 'bad');
    });
  }
  function askAutoRestore(id) {
    var b = autoGet(id);
    if (!b) { toast('النسخة دي مش موجودة على الجهاز'); return; }
    var c = countsFrom(b);
    /* هوية التأكيد: جيل الحساب + معاينة لحظة الفتح. تبديل حساب أو إلغاء
       قبل التنفيذ بيبطل التأكيد ده — صفر نداء استرجاع وصفر كتابة. */
    var gen = acctGen, info = restoreGateInfo(b), settled = false;
    window.QUI.modal({
      title: 'استرجاع نسخة ' + arD(b.at),
      sub: 'نسخة ' + arDT(b.at) + ' · ' + sizeText(JSON.stringify(b).length),
      okText: 'استرجع واستبدل البيانات',
      cancelText: 'إلغاء',
      body: countsBox(c) + restorePreviewHTML(info, b) +
        '<div class="qm-note bad" style="margin-top:8px;white-space:pre-line">الاسترجاع بيستبدل بيانات المتجر الحالية كلها: أصناف، طلبات، عملاء، موردين، مصاريف، موظفين، خزنة وصلاحيات. أي شغل اتعمل بعد تاريخ النسخة دي مش هيرجع. قبل أول كتابة بتتاخد لقطة أمان موثّقة من الحالة الحالية، فتقدر ترجع عنها.</div>',
      onCancel: function () { settled = true; },
      onOk: function (h, api) {
        if (settled) { api.msg('التأكيد ده اتلغى — مفيش استرجاع ومفيش أي كتابة حصلت.', true); return false; }
        if (gen !== acctGen) { api.msg(ACCOUNT_SWITCHED_MSG, true); return false; }
        var gate = collectRestoreOpts(info, readRestoreChecks(h));
        if (!gate.ok) { api.msg(gate.msg, true); return false; }
        api.msg('بنسترجع النسخة…');
        autoRestore(id, gate.opts, gen, info).then(function (r) { showRestoreOutcome(api, r); },
          function (e) { api.msg(restoreResultText({ ok: false, msg: String(e && e.message || e) }), true); });
        return false;
      }
    });
  }
  function askAutoDelete(id) {
    var b = autoGet(id);
    window.QUI.modal({
      title: 'مسح النسخة',
      sub: 'نسخة ' + arDT((b && b.at) || id),
      okText: 'امسح النسخة',
      body: '<div class="qm-note warn">هتتشال النسخة دي من الجهاز. باقي النسخ مش هتتأثر، والبيانات الحالية مش هتتغير.</div>',
      onOk: function (h, api) {
        autoRemove(id);
        api.close();
        refreshPro(); bindPro();
        toast('النسخة اتمسحت');
        return false;
      }
    });
  }
  function bindPro() {
    var host = $('qbkPro');
    if (!host) return;
    host.onclick = function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-qbk]') : null;
      if (!b) return;
      var act = b.getAttribute('data-qbk');
      if (act === 'restore') return askAutoRestore(b.getAttribute('data-id'));
      if (act === 'del') return askAutoDelete(b.getAttribute('data-id'));
      if (act === 'csv' || act === 'xlsx') return doExport(act, b.getAttribute('data-type'));
    };
    var now = $('qbkAutoNow'); if (now) now.onclick = runAutoNow;
    var imp = $('qbkImport'); if (imp) imp.onclick = openSmartImport;
    var fo = $('qbkFullOut'); if (fo) fo.onclick = openFullExport;
    var fi = $('qbkFullIn'); if (fi) fi.onclick = openFullImport;
  }

  /* ================= ٧) نافذة الاستيراد الذكي ================= */
  function typeName(type) { return type === 'orders' ? 'الطلبات' : (typeLabel(type) || type); }
  function existingRows(type) {
    if (type === 'employees') return employeesRows();
    try { var D = doc(); return D[type] || []; } catch (e) { return []; }
  }
  function planSummary(st) {
    if (!st.type || st.type === 'orders') return null;
    return buildPlan(st.type, st.head, st.rows, st.map, st.mode, existingRows(st.type));
  }
  function paintSmart(st) {
    var body = st.host ? st.host.querySelector('#spBody') : null;
    if (!body) return;
    var html = '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px">' +
      '<input type="file" id="spFile" accept=".csv,.txt,.tsv,.xlsx,.xls" style="display:none">' +
      '<button class="btn primary" id="spPick" style="height:34px;font-size:12.5px">اختار ملف</button>' +
      '<span id="spName" style="font-size:12px;color:var(--text-2)">' + esc(st.fileName || 'مفيش ملف') + '</span></div>';

    if (!st.rows.length) {
      body.innerHTML = html + '<div class="qm-note">بنقبل CSV (بفاصلة أو فاصلة منقوطة) وملفات إكسل. أول صف في الملف لازم يكون أسماء الأعمدة.</div>';
      bindSmart(st);
      return;
    }
    html += '<div class="qm-note ' + (st.type ? 'ok' : 'bad') + '">' +
      (st.type ? 'النوع المكتشف: <b>' + esc(typeName(st.type)) + '</b> · ' + fmt(st.rows.length) + ' صف في الملف.'
        : 'الأعمدة دي مش واضحة كفاية — اختار نوع البيانات بنفسك من الأزرار اللي تحت.') + '</div>';
    html += '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">' +
      IMPORT_ORDER.concat(['orders']).map(function (t) {
        return '<button class="btn' + (t === st.type ? ' primary' : '') + '" data-sp-type="' + t + '" style="height:30px;font-size:12px;padding:0 10px">' + esc(typeName(t)) + '</button>';
      }).join('') + '</div>';

    if (st.type) {
      var fields = st.type === 'orders' ? ORDERS_FIELDS : (fieldDefs(st.type) || []);
      html += '<div style="border:1px solid var(--border);border-radius:14px;padding:10px;margin:8px 0">' +
        '<div style="font-size:12.5px;font-weight:700;margin-bottom:8px">خريطة الأعمدة <span style="font-weight:400;color:var(--text-2)">— طابِق كل حقل بعمود من الملف</span></div>' +
        '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px">' +
        fields.map(function (f) {
          return '<label style="display:block"><div style="font-size:11.5px;color:var(--text-2);margin-bottom:4px">' + esc(f.label) + (f.req ? ' *' : '') + '</div>' +
            '<select data-sp-map="' + f.key + '" style="width:100%;background:var(--surface-2);border:1px solid var(--border-strong);border-radius:10px;padding:8px;color:var(--text);font:inherit;font-size:12.5px">' +
            '<option value="-1">— مش موجود —</option>' +
            st.head.map(function (h, i) { return '<option value="' + i + '"' + (st.map[f.key] === i ? ' selected' : '') + '>' + esc(h || ('عمود ' + (i + 1))) + '</option>'; }).join('') +
            '</select></label>';
        }).join('') + '</div></div>';
    }

    /* أول ٥ صفوف من الملف نفسه */
    html += '<div style="border:1px solid var(--border);border-radius:14px;padding:10px;margin:8px 0">' +
      '<div style="font-size:12.5px;font-weight:700;margin-bottom:8px">أول ٥ صفوف من الملف</div>' +
      '<div class="tbl-wrap" style="max-height:200px"><table><thead><tr>' +
      st.head.map(function (h) { return '<th>' + esc(h || '—') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      st.rows.slice(0, 5).map(function (r) {
        return '<tr>' + st.head.map(function (_, i) { return '<td>' + esc(r[i] == null ? '' : r[i]) + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div></div>';

    if (st.type === 'orders') {
      html += '<div class="qm-note warn">الطلبات بتتصدّر بس مش بتتستورد — عشان الطلب بيربط صنف وكمية وسعر ومخزون. سجّل الطلبات من شاشة البيع، واستورد هنا الأصناف والعملاء والموردين والموظفين والمصاريف.</div>';
      body.innerHTML = html; bindSmart(st); return;
    }

    var plan = planSummary(st);
    html += '<div style="display:flex;gap:12px;flex-wrap:wrap;margin:10px 0;font-size:12.5px">' +
      '<label style="display:flex;gap:6px;align-items:center"><input type="radio" name="spMode" value="merge"' + (st.mode === 'merge' ? ' checked' : '') + '> دمج: حدّث الموجود وزود الجديد</label>' +
      '<label style="display:flex;gap:6px;align-items:center"><input type="radio" name="spMode" value="add"' + (st.mode === 'add' ? ' checked' : '') + '> زوّد الكل حتى لو مكرر</label></div>';

    if (plan) {
      html += '<div class="qm-note ' + (plan.counts.add + plan.counts.update ? '' : 'bad') + '">' +
        'هيتضاف <b>' + fmt(plan.counts.add) + '</b> · هيتحدّث <b>' + fmt(plan.counts.update) + '</b>' +
        (plan.counts.error ? ' · مرفوض <b>' + fmt(plan.counts.error) + '</b>' : '') +
        (plan.counts.warn ? ' · فيه <b>' + fmt(plan.counts.warn) + '</b> صف بملاحظة' : '') + '</div>';
      var sample = plan.rows.slice(0, 8);
      if (sample.length) {
        html += '<div class="tbl-wrap" style="max-height:200px;margin-top:8px"><table><thead><tr><th>سطر</th><th>الحكم</th><th>الاسم</th><th>ملاحظة</th></tr></thead><tbody>' +
          sample.map(function (p) {
            var tag = p.action === 'add' ? 'جديد' : (p.action === 'update' ? 'تحديث' : 'مرفوض');
            return '<tr><td class="num">' + p.line + '</td><td><span class="tag ' + (p.action === 'error' ? 'bad' : (p.action === 'add' ? 'ok' : '')) + '">' + tag + '</span></td>' +
              '<td>' + esc(p.name || '—') + '</td><td style="font-size:11.5px;color:var(--text-2)">' + esc(p.error || (p.warn && p.warn[0]) || '') + '</td></tr>';
          }).join('') + '</tbody></table></div>';
      }
    }
    body.innerHTML = html;
    bindSmart(st);
  }

  function bindSmart(st) {
    var q = function (sel) { return st.host ? st.host.querySelector(sel) : null; };
    var pick = q('#spPick'), file = q('#spFile');
    if (pick) pick.onclick = function () { if (file) file.click(); };
    if (file) file.onchange = function () {
      var f = this.files && this.files[0];
      if (!f) return;
      st.fileName = f.name;
      var nm = q('#spName'); if (nm) nm.textContent = f.name + ' · ' + sizeText(f.size);
      readTable(f, function (res) {
        if (res.error) { if (st.api) st.api.msg(res.error, true); return; }
        var aoa = (res.aoa || []).filter(function (r) { return (r || []).some(function (c) { return str(c) !== ''; }); });
        if (aoa.length < 2) { if (st.api) st.api.msg('الملف فاضي أو فيه سطر واحد بس — محتاج أسماء أعمدة وصفوف تحتها.', true); return; }
        st.head = (aoa[0] || []).map(function (h) { return str(h); });
        st.rows = aoa.slice(1);
        st.det = detectType(st.head);
        st.type = st.det.type || '';
        st.map = st.det.map || {};
        if (st.api) st.api.msg('');
        paintSmart(st);
      });
    };
    Array.prototype.forEach.call((st.host || document).querySelectorAll('[data-sp-type]'), function (b) {
      b.onclick = function () {
        var t = b.getAttribute('data-sp-type');
        st.type = t;
        st.map = guessAll(st.head, t === 'orders' ? ORDERS_FIELDS : (fieldDefs(t) || []), t);
        paintSmart(st);
      };
    });
    Array.prototype.forEach.call((st.host || document).querySelectorAll('[data-sp-map]'), function (s) {
      s.onchange = function () { st.map[s.getAttribute('data-sp-map')] = parseInt(s.value, 10); paintSmart(st); };
    });
    Array.prototype.forEach.call((st.host || document).querySelectorAll('[name="spMode"]'), function (r) {
      r.onchange = function () { st.mode = r.value; paintSmart(st); };
    });
  }

  function openSmartImport() {
    if (!qioTypes()) { alert('وحدة الاستيراد الأساسية (js__data-io.js) مش محمّلة — الاستيراد الذكي محتاجها عشان يعرف حقول كل نوع.'); return; }
    var st = { head: [], rows: [], type: '', map: {}, mode: 'merge', fileName: '', det: null, busy: false };
    window.QUI.modal({
      title: 'استيراد ذكي',
      sub: 'أي ملف CSV أو إكسل: بنكتشف النوع والأعمدة لوحدنا، وانت بتراجع قبل ما أي حاجة تتكتب.',
      okText: 'استورد',
      cancelText: 'إغلاق',
      body: '<div id="spBody"></div>',
      onMount: function (h, m) { st.host = h; st.api = m; paintSmart(st); },
      onOk: function (h, m) { return doSmartImport(st, m); }
    });
  }

  function reportHTML(plan, type, res) {
    var c = plan.counts;
    var html = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>تقرير الاستيراد — ' + esc(typeName(type)) + '</h2><div class="spacer"></div>' +
      '<span class="tag ok">' + fmt((res && res.added) || 0) + ' جديد</span>' +
      '<span class="tag">' + fmt((res && res.updated) || 0) + ' تحديث</span>' +
      (c.error ? '<span class="tag bad">' + fmt(c.error) + ' مرفوض</span>' : '') + '</div><div style="padding:14px;font-size:13px">';
    if (res && !res.ok) html += '<div class="qm-note bad">' + esc(res.msg || 'الاستيراد فشل') + '</div>';
    var errs = plan.rows.filter(function (p) { return p.action === 'error'; }).slice(0, 15);
    if (errs.length) {
      html += '<div style="margin:8px 0"><b style="color:#FF8A82">صفوف مرفوضة:</b><ul style="margin:6px 0;padding-right:18px;color:#FF8A82;line-height:1.9">' +
        errs.map(function (e) { return '<li>سطر ' + e.line + (e.name ? ' (' + esc(e.name) + ')' : '') + ': ' + esc(e.error) + '</li>'; }).join('') + '</ul></div>';
    }
    var extra = (res && res.errors) || [];
    if (extra.length) {
      html += '<div style="margin:8px 0"><b style="color:#FF8A82">صفوف فشلت في الحفظ:</b><ul style="margin:6px 0;padding-right:18px;color:#FF8A82;line-height:1.9">' +
        extra.slice(0, 10).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>';
    }
    var warns = plan.rows.filter(function (p) { return p.warn && p.warn.length; }).slice(0, 6);
    if (warns.length) {
      html += '<div style="margin:8px 0"><b>ملاحظات:</b><ul style="margin:6px 0;padding-right:18px;line-height:1.9">' +
        warns.map(function (p) { return '<li>' + esc(p.name) + ': ' + esc(p.warn[0]) + '</li>'; }).join('') + '</ul></div>';
    }
    if (!errs.length && !warns.length && res && res.ok) html += '<div class="qm-note ok">كل الصفوف دخلت من غير مشاكل.</div>';
    html += '<div class="qm-note">خدنا نسخة أمان قبل الاستيراد — لو النتيجة مش عاجبتك ارجعها من «النسخة اليومية التلقائية» فوق.</div>';
    return html + '</div></div>';
  }

  function doSmartImport(st, api) {
    if (st.busy) return false;
    if (!st.rows || !st.rows.length) { api.msg('اختار ملف الأول.', true); return false; }
    if (!st.type) { api.msg('اختار نوع البيانات من الأزرار فوق.', true); return false; }
    if (st.type === 'orders') { api.msg('ملف الطلبات بيتصدّر بس مش بيتستورد — سجّل الطلبات من شاشة البيع.', true); return false; }
    var fields = fieldDefs(st.type) || [];
    var reqMiss = fields.filter(function (f) { return f.req && !(st.map[f.key] >= 0); });
    if (reqMiss.length) { api.msg('لازم تطابِق: ' + reqMiss.map(function (f) { return f.label; }).join(' · '), true); return false; }
    var plan = buildPlan(st.type, st.head, st.rows, st.map, st.mode, existingRows(st.type));
    if (!plan.counts.add && !plan.counts.update) {
      api.msg('مفيش صف سليم يتستورد — بص على الصفوف المرفوضة تحت.', true);
      return false;
    }
    st.busy = true;
    api.msg('بناخد نسخة أمان وبعدها بنكتب…');
    var type = st.type;
    autoRun({ force: true, note: 'قبل استيراد ' + typeName(type) }).then(function (r) {
      /* خطة الاستيراد اتبنت من ملف/حساب قبل التبديل: ما تتطبقش على الحساب الجديد */
      if (r && r.accountSwitched) throw new Error('اتبدل الحساب أثناء تجهيز نسخة الأمان — الاستيراد اتلغى ومفيش حاجة اتكتبت على الحساب الحالي');
      return applyPlan(type, plan);
    }).then(function (res) {
      st.busy = false;
      api.close();
      refreshPro(); bindPro();
      var box = $('qbkReport');
      if (box) box.innerHTML = reportHTML(plan, type, res);
      toast(res && res.ok ? 'الاستيراد خلص: ' + fmt(res.added) + ' جديد و' + fmt(res.updated) + ' تحديث' : 'الاستيراد مكملش — شوف التقرير');
      try { if (window.QShell && window.QShell.start) window.QShell.start(window.QAuth && window.QAuth.session(), true); } catch (e) {}
    }).catch(function (e) {
      st.busy = false;
      api.msg('الاستيراد فشل: ' + String(e && e.message || e), true);
    });
    return false;
  }

  /* ================= ٨) نسخة كاملة: نافذة التصدير والاسترجاع ================= */
  function openFullExport() {
    window.QUI.modal({
      title: 'نسخة كاملة في ملف واحد',
      sub: 'كل بيانات المتجر في ملف JSON واحد — تقدر تقفله بكلمة سر أو تسيبه مفتوح.',
      okText: 'نزّل النسخة',
      body: '<label style="display:flex;gap:8px;align-items:center;margin-bottom:10px;font-size:13px"><input type="checkbox" id="fxLock" checked> اقفلها بكلمة سر (موصى به)</label>' +
        '<div id="fxPassBox">' +
        '<input class="input" id="fxPass" type="password" placeholder="كلمة السر (8 حروف على الأقل)" autocomplete="new-password" style="letter-spacing:2px">' +
        '<input class="input" id="fxPass2" type="password" placeholder="أكّد كلمة السر" autocomplete="new-password" style="letter-spacing:2px;margin-top:8px">' +
        '<div class="qm-note" style="margin-top:8px">من غير الكلمة دي الملف مايتفتحش — ولا إحنا نقدر نفتحه. اكتبها في مكان أمين.</div></div>' +
        '<div class="qm-note" style="margin-top:10px">لو شلت العلامة، الملف بيطلع مفتوح ومقروء بأي برنامج — أسهل في النقل، وأسهل إن أي حد شافه يقرا بيانات المتجر.</div>',
      onMount: function (h) {
        var cb = h.querySelector('#fxLock'), box = h.querySelector('#fxPassBox');
        if (cb && box) cb.onchange = function () { box.style.display = cb.checked ? '' : 'none'; };
      },
      onOk: function (h, api) {
        var lock = h.querySelector('#fxLock');
        var p1 = h.querySelector('#fxPass'), p2 = h.querySelector('#fxPass2');
        var pass = '';
        if (!lock || lock.checked) {
          pass = p1 ? p1.value : '';
          if (String(pass).length < 8) { api.msg('كلمة السر لازم 8 حروف على الأقل', true); return false; }
          if (pass !== (p2 ? p2.value : '')) { api.msg('الكلمتين مش زي بعض', true); return false; }
        }
        api.msg('بنجهّز النسخة…');
        exportFull(pass).then(function (r) {
          if (!r || !r.ok) { api.msg((r && r.msg) || 'النسخة فشلت', true); return; }
          api.close();
          toast('اتنزّلت: ' + r.name);
        });
        return false;
      }
    });
  }

  function openFullImport() {
    /* gen/info هوية تأكيد المعاينة المعروضة: تبديل حساب أو إلغاء بعد
       عرضها بيبطل التنفيذ — صفر نداء استرجاع وصفر كتابة. */
    var st = { obj: null, enc: null, gen: null, info: null, cancelled: false };
    window.QUI.modal({
      title: 'استرجاع نسخة كاملة',
      sub: 'اختار ملف JSON. لو مقفول بكلمة سر، اكتبها عشان نعرض اللي جواه قبل أي كتابة.',
      okText: 'استرجع النسخة دي',
      cancelText: 'إلغاء',
      body: '<input type="file" id="fiFile" accept="application/json,.json" class="input" style="height:auto;padding:9px">' +
        '<div id="fiBody" style="margin-top:10px"></div>',
      onCancel: function () { st.cancelled = true; },
      onMount: function (h, m) {
        var fi = h.querySelector('#fiFile');
        var box = h.querySelector('#fiBody');
        var put = function (html) { if (box) box.innerHTML = html; };
        var show = function (b) {
          st.obj = b;
          st.gen = acctGen;
          st.info = restoreGateInfo(b);
          st.cancelled = false;
          var c = countsFrom(b);
          put(countsBox(c) +
            '<div class="qm-note">نسخة بتاريخ <b>' + esc(arDT(b.at)) + '</b> · ' + fmt(c.keys) + ' قسم · ' + fmt(c.users) + ' حساب</div>' +
            restorePreviewHTML(st.info, b) +
            '<div class="qm-note bad" style="margin-top:8px;white-space:pre-line">الاسترجاع بيستبدل بيانات المتجر الحالية كلها. أي شغل اتعمل بعد تاريخ النسخة دي مش هيرجع. قبل أول كتابة بتتاخد لقطة أمان موثّقة من الحالة الحالية، فتقدر ترجع عنها.</div>');
        };
        if (!fi) return;
        fi.onchange = function () {
          var f = this.files && this.files[0];
          if (!f) return;
          var rd = new FileReader();
          rd.onerror = function () { m.msg('مقدرناش نقرا الملف', true); };
          rd.onload = function () {
            var raw;
            try { raw = JSON.parse(rd.result); } catch (e) { put('<div class="qm-note bad">الملف مش JSON سليم.</div>'); return; }
            if (raw && raw.enc === 'AES-GCM') {
              st.enc = raw; st.obj = null;
              put('<input class="input" id="fiPass" type="password" placeholder="كلمة سر النسخة" autocomplete="current-password" style="letter-spacing:2px">' +
                '<button class="btn primary" id="fiOpen" style="height:34px;margin-top:8px;font-size:12.5px">افتح النسخة</button>' +
                '<div class="qdate-hint" id="fiPassMsg" style="margin-top:6px">الملف مش هيتفتح من غير الكلمة الصح.</div>');
              var op = box.querySelector('#fiOpen'), ps = box.querySelector('#fiPass'), pm = box.querySelector('#fiPassMsg');
              if (op) op.onclick = function () {
                if (pm) { pm.textContent = 'بنفك التشفير…'; pm.className = 'qdate-hint'; }
                Promise.resolve(window.QBackup.decryptWith(raw, ps ? ps.value : '')).then(function (obj) { show(obj); })
                  .catch(function () { if (pm) { pm.textContent = 'كلمة السر غلط أو الملف اتعدل'; pm.className = 'qdate-hint bad'; } });
              };
              return;
            }
            if (!raw || raw.app !== 'QARAR2' || !raw.storage) { put('<div class="qm-note bad">الملف ده مش نسخة من قرار — مفيهوش بيانات المتجر.</div>'); return; }
            show(raw);
          };
          rd.readAsText(f);
        };
      },
      onOk: function (h, api) {
        if (st.cancelled) { api.msg('التأكيد ده اتلغى — مفيش استرجاع ومفيش أي كتابة حصلت.', true); return false; }
        if (!st.obj) { api.msg('اختار ملف نسخة صالح الأول', true); return false; }
        if (st.gen != null && st.gen !== acctGen) { api.msg(ACCOUNT_SWITCHED_MSG, true); return false; }
        var gate = collectRestoreOpts(st.info || restoreGateInfo(st.obj), readRestoreChecks(h));
        if (!gate.ok) { api.msg(gate.msg, true); return false; }
        api.msg('بنسترجع النسخة…');
        restoreFull(st.obj, gate.opts, st.gen, st.info).then(function (r) { showRestoreOutcome(api, r); },
          function (e) { api.msg(restoreResultText({ ok: false, msg: String(e && e.message || e) }), true); });
        return false;
      }
    });
  }

  /* ================= ٩) التركيب على الوحدة الأساسية ================= */
  var installed = false;
  function install() {
    if (installed || !window.QBackup) return;
    installed = true;
    var origRender = window.QBackup.render, origBind = window.QBackup.bind, origBuild = window.QBackup.build;
    if (origBuild) {
      window.QBackup.build = function () {
        return Promise.resolve(origBuild.apply(window.QBackup, arguments)).then(function (b) { return stripLocal(b); });
      };
    }
    if (origRender) {
      window.QBackup.render = function () {
        var h = '';
        try { h = origRender.apply(window.QBackup, arguments) || ''; } catch (e) { h = ''; }
        return h + proHTML();
      };
    }
    if (origBind) {
      window.QBackup.bind = function () {
        try { origBind.apply(window.QBackup, arguments); } catch (e) {}
        bindPro();
      };
    }
  }
  install();
  try {
    if (!installed) document.addEventListener('DOMContentLoaded', install);
  } catch (e) {}

  window.QBackupPro = {
    render: proHTML, bind: bindPro, install: install,
    auto: { run: autoRun, list: autoList, get: autoGet, restore: autoRestore, remove: autoRemove, bytes: autoBytes },
    types: EXPORTS, exportCSV: exportCSV, exportXLSX: exportXLSX,
    smart: { open: openSmartImport, parseCSV: parseCSV, detect: detectType, plan: buildPlan, apply: applyPlan, read: readTable },
    full: { out: exportFull, openOut: openFullExport, openIn: openFullImport, counts: countsFrom, restore: restoreFull },
    _test: { num: num, norm: norm, csv: toCSV, guessAll: guessAll, fieldDefs: fieldDefs, stripLocal: stripLocal, rowTo: rowTo,
      restoreUI: { gateInfo: restoreGateInfo, previewHTML: restorePreviewHTML, collect: collectRestoreOpts,
        resultText: restoreResultText, askAuto: askAutoRestore, openFull: openFullImport } }
  };
})();
