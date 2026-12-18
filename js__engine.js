/* QARAR 2 — محرك مشترك (يستخدمه كل نوع، عشان الحساب مايتكتبش 70 مرة):
   1) الضريبة والخصم من المنبع: قيمة قبل الضريبة ← ضريبة ← خصم منبع ← صافي مستحق.
   2) الضمان: مطالبة مربوطة بالطلب الأصلي، بتحدد داخل النطاق ولا لأ، وتكلفتها على الأصلي.
   3) إثبات الإنجاز: صورة قبل وبعد + تأكيد العميل + وقت.
   4) تسجيل وقت المراحل يدوي: بداية ونهاية بوقتها، والساعات بتتحسب منها. */
(function () {
  var TKEY = 'engine.tax';
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function uid(p) { return p + '-' + String(Date.now()).slice(-6) + String(Math.floor(Math.random() * 90 + 10)); }

  /* ---------- 1) الضريبة ---------- */
  function taxSettings() {
    var t = null; try { t = window.QStore.kv(TKEY); } catch (e) {}
    t = t || {};
    return {
      vatRate: t.vatRate == null ? 14 : num(t.vatRate),
      whRate: num(t.whRate),
      whByType: t.whByType || {},           // نسبة لكل نوع عملية: توريد / خدمة / مقاولات
      whByCustomer: t.whByCustomer || {},   // نسبة لكل عميل لو مختلفة
      enabled: !!t.enabled
    };
  }
  function saveTaxSettings(t) { try { window.QStore.setKv(TKEY, t); } catch (e) {} }
  /* نسبة الخصم: العميل الأول، بعدين نوع العملية، بعدين الافتراضي */
  function whRateFor(o) {
    var t = taxSettings();
    var c = o && o.customer ? t.whByCustomer[o.customer] : null;
    if (c != null && c !== '') return num(c);
    var ty = o && o.type ? t.whByType[o.type] : null;
    if (ty != null && ty !== '') return num(ty);
    return num(t.whRate);
  }
  /* الحساب الوحيد المسموح. كل مكوّن بيتقرب لوحده والأرقام المعروضة بتجمع على بعضها:
     قيمة الأعمال ← + ضريبة ← إجمالي الفاتورة ← − خصم منبع (من قيمة الأعمال) ← الصافي.
     خصم المنبع بيتحسب على القيمة قبل الضريبة، لأن الضريبة مش إيراد. */
  function invoice(subtotal, opts) {
    var t = taxSettings(), o = opts || {};
    var base = Math.round(num(subtotal));
    if (!t.enabled) return { subtotal: base, vat: 0, gross: base, wh: 0, net: base, vatRate: 0, whRate: 0, enabled: false };
    var vat = Math.round(base * num(t.vatRate) / 100);
    var gross = base + vat;
    var whRate = whRateFor(o);
    var wh = Math.round(base * whRate / 100);
    return { subtotal: base, vat: vat, gross: gross, wh: wh, net: gross - wh, vatRate: num(t.vatRate), whRate: whRate, enabled: true };
  }
  /* الفاتورة: خصم المنبع سطر توضيحي للصافي المتوقع — مش مكوّن من مكوّنات قيمة الفاتورة */
  function invoiceLine(subtotal, label, opts) {
    var r = invoice(subtotal, opts);
    if (!r.enabled) return '';
    var row = function (t, v, strong) { return '<div style="display:flex;gap:10px"><span style="flex:1">' + t + '</span><span' + (strong ? ' style="font-weight:700;color:var(--text)"' : '') + '>' + money(v) + '</span></div>'; };
    return '<div style="font-size:11.5px;color:var(--text-2);margin-top:6px;line-height:2;max-width:460px">' +
      row(label || 'قيمة الأعمال قبل الضريبة', r.subtotal) +
      row('يضاف ضريبة قيمة مضافة ' + r.vatRate + '٪', r.vat) +
      row('إجمالي الفاتورة', r.gross, true) +
      row('يخصم تحت حساب الضريبة ' + r.whRate + '٪ من قيمة الأعمال', -r.wh) +
      row('الصافي المستحق', r.net, true) +
      '<div style="margin-top:4px;font-size:11px">الخصم ده وسيلة سداد مش تخفيض للفاتورة: الفاتورة قيمتها ' + money(r.gross) + '، والتحصيل بينقسم ' + money(r.net) + ' نقدي + ' + money(r.wh) + ' شهادة خصم.</div></div>';
  }
  /* وسائل السداد: خصم المنبع بيتسجل في التحصيل كوسيلة، وشهادته بتتربط بالتحصيلة */
  var PAY_METHODS = ['كاش', 'تحويل بنكي', 'شيك', 'خصم تحت حساب الضريبة'];
  function splitPayment(total, method, amount) {
    var t = num(total), a = num(amount);
    if (method === 'خصم تحت حساب الضريبة') return { whPart: a, cashPart: 0 };
    return { whPart: 0, cashPart: a };
  }
  function taxPanel() {
    var t = taxSettings();
    var tyRow = ['توريد', 'خدمة', 'مقاولات'].map(function (k) {
      return '<label><div class="fl">' + k + '</div><input class="input num" id="txTy' + k + '" value="' + (t.whByType[k] == null ? '' : num(t.whByType[k])) + '" inputmode="decimal" placeholder="—"></label>';
    }).join('');
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>الضريبة والخصم من المنبع</h2><div class="spacer"></div>' +
      (t.enabled ? '<span class="tag ok">مفعّلة</span>' : '<span class="tag">مقفولة</span>') + '</div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:.7fr .7fr .7fr 1fr;gap:12px;align-items:end">' +
      '<label><div class="fl">ضريبة القيمة المضافة ٪</div><input class="input num" id="txVat" value="' + num(t.vatRate) + '" inputmode="decimal"></label>' +
      '<label><div class="fl">خصم منبع افتراضي ٪</div><input class="input num" id="txWh" value="' + num(t.whRate) + '" inputmode="decimal"></label>' +
      '<label><div class="fl">مفعّلة؟</div><select class="input" id="txOn"><option value="0"' + (t.enabled ? '' : ' selected') + '>مقفولة</option><option value="1"' + (t.enabled ? ' selected' : '') + '>مفعّلة</option></select></label>' +
      '<div><button class="btn primary" id="txSave">احفظ إعداد الضريبة</button></div></div>' +
      '<div style="padding:0 14px;display:grid;grid-template-columns:.7fr .7fr .7fr 1.9fr;gap:12px;align-items:end">' + tyRow +
      '<div style="font-size:11.5px;color:var(--text-2)">نسبة الخصم بتتظبط لكل نوع عملية (والعميل بيكسب لو ليه نسبة خاصة). الأساس دايمًا القيمة قبل الضريبة.</div></div>' +
      '<div style="padding:10px 14px 14px;font-size:11.5px;color:var(--text-2)">خصم المنبع وسيلة سداد مش تخفيض للفاتورة: الفاتورة بقيمتها كاملة (قبل الضريبة + الضريبة)، والتحصيل بيتقسم نقدي + شهادة خصم. شهادة الخصم بتتربط بالتحصيلة.</div></div>';
  }
  function bindTaxPanel() {
    var b = document.getElementById('txSave');
    if (!b) return;
    /* القائمة بتتظبط من القيمة المخزنة صريح — عشان الشارة والقائمة مايتناقضوش */
    var sel = document.getElementById('txOn');
    if (sel) sel.value = taxSettings().enabled ? '1' : '0';
    b.onclick = function () {
      var prev = taxSettings();
      var t = { vatRate: num(document.getElementById('txVat').value), whRate: num(document.getElementById('txWh').value),
        whByType: { توريد: document.getElementById('txTyتوريد').value, خدمة: document.getElementById('txTyخدمة').value, مقاولات: document.getElementById('txTyمقاولات').value },
        whByCustomer: prev.whByCustomer, enabled: document.getElementById('txOn').value === '1' };
      saveTaxSettings(t);
      if (window.QSec) window.QSec.audit('إعداد الضريبة: ضريبة ' + t.vatRate + '٪ · خصم منبع ' + t.whRate + '٪ · ' + (t.enabled ? 'مفعّلة' : 'مقفولة'), { module: 'engine' });
      var m = document.getElementById('txMsg');
      window.__qarar2.go('mydata');
    };
  }

  /* ---------- 2) الضمان ---------- */
  /* مطالبة ضمان: {id, origId, client, kind, inScope, at, note, cost} — التكلفة بتتحمل على الطلب الأصلي */
  function linkWarranty(claim, orig) {
    if (!orig) return { ok: false, msg: 'الطلب الأصلي مش موجود' };
    var we = window.QEngine && window.QEngine.warrantyEndOf ? window.QEngine.warrantyEndOf(orig) : null;
    var inScope = we ? new Date(we).getTime() > Date.now() : false;
    claim.warrantyOf = orig.id; claim.inScope = inScope;
    claim.warrantyRef = orig.kind + ' — ' + orig.client;
    claim.warrantyUntil = we;
    return { ok: true, inScope: inScope, until: we };
  }
  /* الضمان بيتحدد بالشهور (كهرباء/أجهزة) أو بالأيام (سباكة) — نفس النمط */
  function warrantyEndOf(j) {
    if (!j || !j.warrantyFrom) return null;
    var d = new Date(j.warrantyFrom);
    if (num(j.warrantyMonths)) { d.setMonth(d.getMonth() + num(j.warrantyMonths)); return d.toISOString(); }
    if (num(j.warranty)) { d.setDate(d.getDate() + num(j.warranty)); return d.toISOString(); }
    return null;
  }
  function warrantyTag(j) {
    if (!j || !j.warrantyOf) return '';
    if (j.inScope) return '<span class="tag ok">ضمان داخل النطاق</span>';
    return '<span class="tag bad">خارج الضمان</span>';
  }

  /* ---------- 3) إثبات الإنجاز ---------- */
  function blankProof() { return { before: [], after: [], confirmedBy: '', confirmedAt: null, note: '', pending: false }; }
  /* «إثبات كامل» = صورة بعد + تأكيد العميل + مفيش صورة معلقة */
  function proofComplete(p) {
    return !!(p && p.after && p.after.length && p.confirmedBy && !p.pending);
  }
  function isRef(x) { return typeof x === 'string' && x.indexOf('data:') !== 0; }
  /* مكوّن الإثبات الواحد: بيقرا ويكتب مراجع من QMedia، وفيه بوابة الصورة المعلقة وعزل الفرع وصلاحية التصدير */
  function proofPanel(jobId, proof, onSave, opts) {
    opts = opts || {};
    var p = proof || blankProof();
    var canExport = !(window.QSec && window.QSec.can && !window.QSec.can('export'));
    function thumbs(kind) {
      var list = (p[kind] || []);
      if (!list.length) return '<span style="font-size:11.5px;color:var(--text-2)">مفيش صور ' + (kind === 'before' ? 'قبل' : 'بعد') + '</span>';
      return list.map(function (src, i) {
        var img = isRef(src)
          ? '<img data-mref="' + esc(src) + '" src="" style="width:96px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--border);background:var(--surface-2)">'
          : '<img src="' + src + '" style="width:96px;height:72px;object-fit:cover;border-radius:8px;border:1px solid var(--border)">';
        return '<div style="position:relative;display:inline-block;margin:0 6px 6px 0">' + img +
          (canExport ? '<a class="btn sm ghost" data-pdl="' + (isRef(src) ? esc(src) : '') + '" style="position:absolute;top:-6px;right:-6px;padding:0 5px;text-decoration:none" title="تصدير">↓</a>' : '') +
          '<button class="btn sm ghost" data-pdel="' + kind + '" data-pi="' + i + '" style="position:absolute;top:-6px;left:-6px;padding:0 5px">×</button></div>';
      }).join('');
    }
    return '<div data-proof="' + esc(jobId) + '">' +
      (p.pending ? '<div style="padding:8px 10px;margin-bottom:10px;border:1px solid rgba(242,109,109,.4);border-radius:8px;color:var(--danger-text);font-size:11.5px">فيه صورة لسه ماتحفظتش في النظام — «إثبات كامل» والتسليم مقفولين لحد ما تتحفظ. <button class="btn sm" id="pfRetry">إعادة المحاولة</button></div>' : '') +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:14px">' +
      '<div><div class="fl">صور قبل الشغل</div><div>' + thumbs('before') + '</div>' +
      '<label class="btn sm" style="margin-top:6px;display:inline-block">أضف صورة قبل<input type="file" accept="image/*" data-pfile="before" style="display:none"></label></div>' +
      '<div><div class="fl">صور بعد الشغل</div><div>' + thumbs('after') + '</div>' +
      '<label class="btn sm" style="margin-top:6px;display:inline-block">أضف صورة بعد<input type="file" accept="image/*" data-pfile="after" style="display:none"></label></div></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px">' +
      '<label><div class="fl">مين أكد الإنجاز</div><input class="input" id="pfWho" value="' + esc(p.confirmedBy || '') + '"></label>' +
      '<label><div class="fl">ملاحظة</div><input class="input" id="pfNote" value="' + esc(p.note || '') + '"></label></div>' +
      (proofComplete(p) ? '<div style="margin-top:10px;font-size:11.5px;color:var(--success-text)">الإثبات كامل: ' + (p.after || []).length + ' صورة بعد + تأكيد «' + esc(p.confirmedBy) + '»</div>'
        : '<div style="margin-top:10px;font-size:11.5px;color:var(--warning-text)">لسه ناقص: ' + (p.pending ? 'فيه صورة معلقة · ' : '') + 'لازم صورة بعد + اسم اللي أكد</div>') +
      '<div style="margin-top:10px"><button class="btn primary sm" id="pfSave">حفظ الإثبات</button></div></div>';
  }
  function bindProof(jobId, proof, saveFn, opts) {
    opts = opts || {};
    var host = document.querySelector('[data-proof="' + jobId + '"]');
    if (!host) return;
    var p = proof || blankProof();
    /* المراجع بتتحول لصور من المخزن المنفصل — مفيش base64 في السجل */
    host.querySelectorAll('img[data-mref]').forEach(function (img) {
      if (!window.QMedia) return;
      window.QMedia.photoUrl(img.getAttribute('data-mref')).then(function (u) { if (u) img.src = u; });
    });
    host.querySelectorAll('[data-pfile]').forEach(function (inp) {
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        var kind = inp.getAttribute('data-pfile');
        if (!window.QMedia) { alert('طبقة الصور مش محمّلة'); return; }
        p.pending = true; saveFn(p);                       /* الصورة اتاخدت — الحالة «معلقة» لحد ما تتحفظ */
        window.QMedia.addPhoto(f, { kind: kind, jobId: jobId, jobType: opts.jobType || '', by: opts.by || '', branch: opts.branch || '' })
          .then(function (r) {
            if (!r.ok) { alert(r.msg || 'فشل رفع الصورة — الصورة لسه معلقة'); return; }
            p[kind] = p[kind] || []; p[kind].push(r.ref.id);
            p.refs = (p.refs || []).concat([r.ref]);
            p.pending = false;
            saveFn(p);
          });
      };
    });
    host.querySelectorAll('[data-pdel]').forEach(function (b) {
      b.onclick = function () {
        var kind = b.getAttribute('data-pdel'), i = Number(b.getAttribute('data-pi'));
        var id = (p[kind] || [])[i];
        /* بعد تأكيد العميل: إخفاء بسبب بدل مسح */
        if (p.confirmedAt && window.QMedia) {
          var why = prompt('مفيش مسح بعد تأكيد العميل — اكتب سبب الإخفاء:');
          if (!why) return;
          window.QMedia.hidePhoto(id, why, (window.QSec && window.QSec.current && window.QSec.current()) || '').then(function () {
            p[kind] = (p[kind] || []).filter(function (_, idx) { return idx !== i; });
            saveFn(p);
          });
          return;
        }
        p[kind] = (p[kind] || []).filter(function (_, idx) { return idx !== i; });
        saveFn(p);
      };
    });
    var rt = host.querySelector('#pfRetry');
    if (rt) rt.onclick = function () { p.pending = false; saveFn(p); };
    var s2 = host.querySelector('#pfSave');
    if (s2) s2.onclick = function () {
      p.confirmedBy = host.querySelector('#pfWho').value.trim();
      p.note = host.querySelector('#pfNote').value.trim();
      p.confirmedAt = p.confirmedBy ? new Date().toISOString() : null;
      saveFn(p);
    };
  }

  /* ---------- 4) وقت المراحل (يدوي بزر) ---------- */
  function stageStart(job, stage) {
    job.timing = job.timing || {};
    var cur = job.timing[stage] || {};
    if (cur.start && !cur.end) return { ok: false, msg: 'المرحلة دي شغالة بالفعل' };
    job.timing[stage] = { start: new Date().toISOString(), end: null };
    return { ok: true };
  }
  function stageEnd(job, stage) {
    job.timing = job.timing || {};
    var cur = job.timing[stage];
    if (!cur || !cur.start) return { ok: false, msg: 'المرحلة دي ماتبدأتش' };
    if (cur.end) return { ok: false, msg: 'المرحلة دي خلصت' };
    cur.end = new Date().toISOString();
    return { ok: true, minutes: Math.round((new Date(cur.end) - new Date(cur.start)) / 60000) };
  }
  function stageHours(job) {
    var t = (job && job.timing) || {}, total = 0;
    Object.keys(t).forEach(function (k) {
      var s = t[k]; if (!s || !s.start || !s.end) return;
      total += (new Date(s.end) - new Date(s.start)) / 3600000;
    });
    return Math.round(total * 10) / 10;
  }
  function stageRows(job, stages) {
    var t = (job && job.timing) || {};
    return (stages || Object.keys(t)).map(function (s) {
      var e = t[s] || {};
      var mins = e.start && e.end ? Math.round((new Date(e.end) - new Date(e.start)) / 60000) : null;
      var st = e.start ? (window.QAr.time(new Date(e.start)) + ' · ' + window.QAr.date(new Date(e.start))) : '—';
      var en = e.end ? window.QAr.time(new Date(e.end)) : (e.start ? '<span class="tag warn">شغالة</span>' : '—');
      return '<tr><td>' + esc(s) + '</td><td style="white-space:nowrap">' + st + '</td><td>' + en + '</td>' +
        '<td class="num">' + (mins == null ? '—' : fmt(mins) + ' د') + '</td></tr>';
    }).join('');
  }

  window.QEngine = { taxSettings: taxSettings, saveTaxSettings: saveTaxSettings, invoice: invoice, invoiceLine: invoiceLine,
    taxPanel: taxPanel, bindTaxPanel: bindTaxPanel, linkWarranty: linkWarranty, warrantyEndOf: warrantyEndOf, warrantyTag: warrantyTag,
    blankProof: blankProof, proofComplete: proofComplete, proofPanel: proofPanel, bindProof: bindProof,
    stageStart: stageStart, stageEnd: stageEnd, stageHours: stageHours, stageRows: stageRows };
})();
