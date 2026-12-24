/* QARAR 2 — لوحات القدرات: خطة العلاج · الأمانات · الشحن · الأطراف التالتة · تخصيص الدفعات.
   كل قدرة شغالة في المحرك ليها زرار ولوحة من الشاشة، واللوحة بتقرأ وتكتب على نفس الطبقة. */
(function () {
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }
  function arDT(iso) { try { return window.QAr ? window.QAr.dateTime(new Date(iso)) : ''; } catch (e) { return ''; } }
  function parseD(v) { return (window.QAr && window.QAr.parse) ? window.QAr.parse(v) : null; }
  function q(h, id) { return h.querySelector(id); }
  function go() { if (window.__qarar2 && window.__qarar2.refresh) window.__qarar2.refresh(); }

  /* ===== 1) خطة العلاج ===== */
  function planPanel(def) {
    var C = window.QClinic, list = C.plans().slice(-6).reverse();
    var opts = list.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.patient) + ' · ' + esc(p.title) + ' · ' + money(C.planTotals(p).total) + '</option>'; }).join('');
    var body = '<div class="qm-note"><b>خطة علاج: الخطة كيان، تحتها بنود، وكل بند له جلساته</b></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;align-items:end;margin-top:6px">' +
      '<label><div class="fl">المريض</div><input class="input" id="pPat"></label>' +
      '<label><div class="fl">شركة التأمين</div><input class="input" id="pIns"></label>' +
      '<label><div class="fl">دفعة مقدمة</div><input class="input num" id="pDep" inputmode="decimal"></label></div>' +
      '<button class="btn sm primary" id="pNew" style="margin-top:6px">خطة جديدة</button><div id="pMsg" class="qdate-hint"></div>' +
      (list.length ? '<div style="margin-top:10px"><div class="fl">خطة قائمة</div><select class="input" id="pSel">' + opts + '</select></div>' +
        '<div style="display:grid;grid-template-columns:repeat(5,1fr);gap:6px;align-items:end;margin-top:6px">' +
        '<label><div class="fl">السن</div><input class="input" id="pTooth"></label>' +
        '<label><div class="fl">البند</div><input class="input" id="pKind"></label>' +
        '<label><div class="fl">السعر</div><input class="input num" id="pPrice" inputmode="decimal"></label>' +
        '<label><div class="fl">تأمين ٪</div><input class="input num" id="pPct" inputmode="decimal"></label>' +
        '<label><div class="fl">معمل</div><input class="input num" id="pLab" inputmode="decimal"></label></div>' +
        '<button class="btn sm" id="pAddItem" style="margin-top:6px">أضف بند</button>' +
        '<div id="pTotals" class="qm-note" style="margin-top:10px"></div>' +
        '<table class="q-numrtl" style="margin-top:6px"><thead><tr><th>السن</th><th>البند</th><th>السعر</th><th>الحالة</th><th>جلسات</th><th></th></tr></thead><tbody id="pItems"></tbody></table>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;align-items:end;margin-top:8px">' +
        '<label><div class="fl">دفعة على الخطة</div><input class="input num" id="pPay" inputmode="decimal"></label>' +
        '<label><div class="fl">الوسيلة</div><select class="input" id="pMethod"><option>كاش</option><option>كارت</option><option>تحويل</option></select></label>' +
        '<button class="btn sm" id="pAddPay">سجّل دفعة</button></div>'
        : '<div class="qm-note" style="margin-top:8px">مفيش خطط لسه — اعمل خطة جديدة.</div>');
    window.QUI.modal({
      title: 'خطة العلاج', sub: 'بنود على أسنان · حالة كل بند · تأمين بنسبته · معمل · دفعات', okText: 'تمام', body: body,
      onMount: function (h) {
        var cur = function () { return (q(h, '#pSel') || {}).value; };
        var render = function () {
          var id = cur(); if (!id) return;
          var pl = C.plan(id), t = C.planTotals(pl);
          q(h, '#pTotals').innerHTML = '<b>الإجمالي ' + money(t.total) + ' · التأمين ' + money(t.insurance) +
            ' · على المريض ' + money(t.patientShare) + ' · اتدفع ' + money(t.paid) + ' · الباقي ' + money(t.remaining) +
            (t.labCost ? ' · معمل ' + money(t.labCost) : '') + '</b>';
          q(h, '#pItems').innerHTML = pl.items.map(function (it) {
            return '<tr><td>' + esc(it.tooth || '—') + '</td><td>' + esc(it.kind) + '</td><td class="num">' + money(it.price) + '</td>' +
              '<td>' + esc(it.status) + (it.insuranceApproved ? ' · تأمين معتمد' : '') + (it.lab ? ' · ' + esc(it.lab.status) : '') + '</td>' +
              '<td class="num">' + fmt((it.sessions || []).length) + '</td>' +
              '<td><button class="btn sm ghost" data-adv="' + esc(it.id) + '">خطوة</button> <button class="btn sm ghost" data-ses="' + esc(it.id) + '">جلسة</button></td></tr>';
          }).join('');
          h.querySelectorAll('[data-adv]').forEach(function (b) {
            b.onclick = function () {
              var it = pl.items.filter(function (x) { return x.id === b.getAttribute('data-adv'); })[0];
              var next = it.status === 'مقترح' ? 'معتمد' : it.status === 'معتمد' ? 'بدأ' : it.status === 'بدأ' ? 'خلص' : 'معتمد';
              var r = C.setItemStatus(id, it.id, next);
              if (!r.ok) { alert(r.msg); return; }
              render();
            };
          });
          h.querySelectorAll('[data-ses]').forEach(function (b) {
            b.onclick = function () {
              var r = C.addSession(id, b.getAttribute('data-ses'), { note: 'جلسة من اللوحة' });
              if (!r.ok) { alert(r.msg); return; }
              render();
            };
          });
        };
        if (q(h, '#pSel')) { q(h, '#pSel').onchange = render; render(); }
        q(h, '#pNew').onclick = function () {
          var r = C.createPlan({ patient: q(h, '#pPat').value, insuranceCompany: q(h, '#pIns').value, deposit: num(q(h, '#pDep').value) });
          if (!r.ok) { q(h, '#pMsg').textContent = r.msg; q(h, '#pMsg').className = 'qdate-hint bad'; return; }
          openPanel('plan', def);
        };
        if (q(h, '#pAddItem')) q(h, '#pAddItem').onclick = function () {
          var r = C.addPlanItem(cur(), { tooth: q(h, '#pTooth').value, kind: q(h, '#pKind').value, price: num(q(h, '#pPrice').value),
            insurancePct: num(q(h, '#pPct').value), labCost: num(q(h, '#pLab').value) });
          if (!r.ok) { alert(r.msg); return; }
          render();
        };
        if (q(h, '#pAddPay')) q(h, '#pAddPay').onclick = function () {
          var r = C.addPayment(cur(), { amount: num(q(h, '#pPay').value), method: q(h, '#pMethod').value });
          if (!r.ok) { alert(r.msg); return; }
          render();
        };
      }
    });
  }

  /* ===== 2) الأمانات (قطع العملاء) ===== */
  function custodyPanel(def) {
    var S = window.QService, jobs = (window.QTypes && window.QStore) ? [] : [];
    var openPieces = S.pieces().filter(function (p) { return p.status !== 'اتسلمت' && p.status !== 'متصرفة'; });
    var rows = openPieces.slice(0, 12).map(function (p) {
      return '<tr><td>' + esc(p.code) + '</td><td>' + esc(p.desc) + '</td><td>' + esc(p.client || '') + '</td><td>' + esc(p.status) +
        '</td><td class="num">' + fmt(p.declaredValue) + '</td><td><button class="btn sm ghost" data-pc="' + esc(p.code) + '">سلّم</button></td></tr>';
    }).join('');
    var fees = S.storageFees({});
    var body = '<div class="qm-note"><b>عهدة: كود لكل قطعة، وحالتها منفصلة عن حالة الطلب</b></div>' +
      '<div style="display:grid;grid-template-columns:1.4fr 1fr .7fr 1fr 1fr;gap:6px;align-items:end;margin-top:6px">' +
      '<label><div class="fl">الطلب (شغلة)</div><input class="input" id="cJob"></label>' +
      '<label><div class="fl">العميل</div><input class="input" id="cClient"></label>' +
      '<label><div class="fl">العدد</div><input class="input num" id="cQty" value="1" inputmode="decimal"></label>' +
      '<label><div class="fl">القطعة</div><input class="input" id="cDesc" value="قطعة"></label>' +
      '<label><div class="fl">الحالة</div><select class="input" id="cCond"><option>سليم</option><option>بقعة قديمة</option><option>ممزق</option><option>مبهت</option></select></label></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;align-items:end;margin-top:6px">' +
      '<label><div class="fl">قيمة مصرح بيها</div><input class="input num" id="cValue" inputmode="decimal"></label>' +
      '<label><div class="fl">عيوب سابقة (وصف/صورة)</div><input class="input" id="cPre"></label></div>' +
      '<button class="btn sm primary" id="cAdd" style="margin-top:6px">استلام قطع</button><div id="cMsg" class="qdate-hint"></div>' +
      '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>الكود</th><th>القطعة</th><th>العميل</th><th>الحالة</th><th>قيمة</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" style="padding:10px;color:var(--text-2)">مفيش قطع في العهدة.</td></tr>') + '</tbody></table>' +
      (fees.length ? '<div class="qm-note" style="margin-top:8px"><b>رسوم تخزين: ' + fees.map(function (f) { return esc(f.code) + ' ' + fmt(f.days) + ' يوم = ' + money(f.fee); }).join(' · ') + '</b></div>' : '');
    window.QUI.modal({
      title: 'أمانات العملاء', sub: 'كود وحالة لكل قطعة · تعويض بقاعدة · رسوم تخزين', okText: 'تمام', body: body,
      onMount: function (h) {
        q(h, '#cAdd').onclick = function () {
          var qty = num(q(h, '#cQty').value) || 1, items = [];
          for (var i = 0; i < qty; i++) items.push({ desc: q(h, '#cDesc').value + (qty > 1 ? ' ' + (i + 1) : ''), condition: q(h, '#cCond').value,
            declaredValue: num(q(h, '#cValue').value), preExisting: q(h, '#cPre').value, photoNote: q(h, '#cPre').value ? 'صورة مسجلة' : '' });
          var r = S.intakePieces({ jobId: q(h, '#cJob').value, client: q(h, '#cClient').value, items: items });
          if (!r.ok) { q(h, '#cMsg').textContent = r.msg; q(h, '#cMsg').className = 'qdate-hint bad'; return; }
          openPanel('custody', def);
        };
        h.querySelectorAll('[data-pc]').forEach(function (b) {
          b.onclick = function () {
            var code = b.getAttribute('data-pc');
            var r = S.deliverPieces({ codes: [code], def: def, servicePrice: 40 });
            if (!r.ok) {
              var ap = prompt(r.msg + '\nاسم المعتمد (لو التعويض محتاج اعتماد):');
              if (!ap) return;
              r = S.deliverPieces({ codes: [code], def: def, servicePrice: 40, approver: ap });
              if (!r.ok) { alert(r.msg); return; }
            }
            alert('اتسلمت ' + code + (r.liability ? ' · تعويض ' + Math.round(r.liability) + ' اتحسم من المستحق' : ''));
            openPanel('custody', def);
          };
        });
      }
    });
  }

  /* ===== 3) الشحن ===== */
  function shipPanel(def) {
    var B = window.QBiz, sum = B.shipSummary(), list = B.shipments({}).slice(-8).reverse();
    var rows = list.map(function (s) {
      return '<tr><td>' + esc(s.waybill) + '</td><td>' + esc(s.client) + '</td><td class="num">' + fmt(s.weightKg) + '</td>' +
        '<td class="num">' + money(s.cod) + '</td><td>' + esc(s.status) + '</td>' +
        '<td><button class="btn sm ghost" data-sh="' + esc(s.waybill) + '">تقدّم</button></td></tr>';
    }).join('');
    var C = B.codSummary ? B.codSummary() : { openCount: 0, total: 0, open: [], oldestDays: 0, settledToday: 0, settledTodayCount: 0 };
    var codRows = (C.open || []).map(function (s) {
      var age = Math.max(0, Math.floor((Date.now() - new Date(s.at).getTime()) / 86400000));
      return '<tr><td>' + esc(s.waybill) + '</td><td>' + esc(s.client) + '</td>' +
        '<td class="num">' + money(s.collected) + '</td>' +
        '<td class="dt">' + esc(window.QAr ? window.QAr.date(s.at) : String(s.at).slice(0, 10)) + '</td>' +
        '<td class="opt">' + esc((s.proof && s.proof.receiver) || '—') + '</td>' +
        '<td class="num opt">' + (age > 0 ? fmt(age) + ' يوم' : 'النهارده') + '</td></tr>';
    }).join('');
    var codBlock = '<div class="qm-note" style="margin-top:12px"><b>عهدة التحصيل مع السائق: ' + money(C.total) + ' من ' + fmt(C.openCount) + ' شحنة' +
      (C.oldestDays ? ' · أقدم شحنة من ' + fmt(C.oldestDays) + ' يوم' : '') +
      (C.settledTodayCount ? ' · مسوّى النهارده ' + money(C.settledToday) : '') + '</b></div>' +
      (codRows
        ? '<table class="q-numrtl cod-tbl" style="margin-top:6px"><thead><tr><th>البوليصة</th><th>العميل</th><th>المحصّل</th><th>اتسلمت في</th><th class="opt">المستلم</th><th class="opt">في العهدة</th></tr></thead><tbody>' + codRows + '</tbody></table>' +
          '<div style="display:flex;gap:8px;align-items:end;margin-top:8px;flex-wrap:wrap">' +
          '<label style="flex:1;min-width:170px"><div class="fl">السائق اللي معاه الفلوس</div><input class="input" id="codDriver" placeholder="اسم السائق"></label>' +
          '<label style="display:flex;gap:6px;align-items:center;font-size:12.5px;white-space:nowrap"><input type="checkbox" id="codCash" checked> حوّل المبلغ للخزنة</label>' +
          '<button class="btn sm primary" id="codSettle">تسوية العهدة</button></div>' +
          '<div id="codMsg" class="qdate-hint"></div>'
        : '<div style="padding:8px 0;font-size:12.5px;color:var(--text-2)">مفيش تحصيل مستحق تسوية — كل شحنة اتسلمت بتحصيل اتسوّت.</div>') +
      (C.last ? '<div style="font-size:11.5px;color:var(--text-2);margin-top:6px">آخر تسوية: ' + esc(C.last.driver) + ' · ' + money(C.last.amount) + ' · ' +
        esc(window.QAr ? window.QAr.date(C.last.at) : String(C.last.at).slice(0, 10)) + (C.last.toCashbox ? ' · اتحوّلت للخزنة' : ' · لسه مع السائق') + '</div>' : '');
    var body = '<div class="qm-note"><b>شحنات: ' + fmt(sum.count) + ' · مفتوحة ' + fmt(sum.open) + ' · اتسلمت ' + fmt(sum.delivered) +
      ' · أجرة شحن ' + money(sum.freight) + ' · تحصيل عند التسليم ' + money(sum.codCollected) + '</b></div>' +
      codBlock +
      '<div style="display:grid;grid-template-columns:1.2fr 1.4fr .7fr .7fr .8fr;gap:6px;align-items:end;margin-top:10px">' +
      '<label><div class="fl">العميل</div><input class="input" id="sClient"></label>' +
      '<label><div class="fl">عنوان التسليم</div><input class="input" id="sTo"></label>' +
      '<label><div class="fl">الوزن كجم</div><input class="input num" id="sW" inputmode="decimal"></label>' +
      '<label><div class="fl">سعر الكيلو</div><input class="input num" id="sRate" inputmode="decimal"></label>' +
      '<label><div class="fl">دفع عند التسليم</div><input class="input num" id="sCod" inputmode="decimal"></label></div>' +
      '<button class="btn sm primary" id="sNew" style="margin-top:6px">شحنة جديدة</button><div id="sMsg" class="qdate-hint"></div>' +
      '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>البوليصة</th><th>العميل</th><th>الوزن</th><th>التحصيل</th><th>الحالة</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="6" style="padding:10px;color:var(--text-2)">مفيش شحنات.</td></tr>') + '</tbody></table>' +
      '<div style="height:8px"></div>';
    window.QUI.modal({
      title: 'الشحن والتتبع', sub: 'بوليصة · وزن وأجرة · دفع عند التسليم · إثبات مستلم', okText: 'تمام', body: body,
      onMount: function (h) {
        q(h, '#sNew').onclick = function () {
          var r = B.createShipment({ client: q(h, '#sClient').value, to: q(h, '#sTo').value, weightKg: num(q(h, '#sW').value),
            ratePerKg: num(q(h, '#sRate').value), cod: num(q(h, '#sCod').value) });
          if (!r.ok) { q(h, '#sMsg').textContent = r.msg; q(h, '#sMsg').className = 'qdate-hint bad'; return; }
          openPanel('ship', def);
        };
        var cs = q(h, '#codSettle');
        if (cs) cs.onclick = function () {
          var r = B.codSettle({ driver: q(h, '#codDriver').value, toCashbox: !!(q(h, '#codCash') || {}).checked });
          if (!r.ok) { var m = q(h, '#codMsg'); m.textContent = r.msg; m.className = 'qdate-hint bad'; return; }
          openPanel('ship', def);
        };
        h.querySelectorAll('[data-sh]').forEach(function (b) {
          b.onclick = function () {
            var wb = b.getAttribute('data-sh');
            var s = B.shipments({}).filter(function (x) { return x.waybill === wb; })[0];
            if (s.status === 'مسجلة') { B.shipStatus(wb, 'في الطريق'); openPanel('ship', def); return; }
            if (s.status === 'في الطريق') { B.shipStatus(wb, 'خرجت للتسليم'); openPanel('ship', def); return; }
            var rec = prompt('اسم المستلم:');
            if (!rec) return;
            var col = s.cod ? num(prompt('التحصيل (المطلوب ' + s.cod + '):')) : 0;
            var r = B.deliverShipment(wb, { receiver: rec, collected: col });
            if (!r.ok) { alert(r.msg); return; }
            openPanel('ship', def);
          };
        });
      }
    });
  }

  /* ===== 4) الأطراف التالتة والتسويات ===== */
  function partyPanel(def) {
    var D = window.QDocs, rev = D.revenue(), ps = D.parties();
    var rows = ps.map(function (p) {
      var bal = D.partyBalance(p.id);
      return '<tr><td>' + esc(p.name) + '</td><td>' + esc(p.role) + '</td><td class="num">' + money(bal) + '</td>' +
        '<td><button class="btn sm ghost" data-pt="' + esc(p.id) + '">تسوية</button></td></tr>';
    }).join('');
    var body = '<div class="qm-note"><b>إيراد المكتب (عمولات) ' + money(rev.commission) + ' · فلوس عابرة ' + money(rev.passThrough) +
      ' · محجوز عند المكتب ' + money(rev.heldTotal) + '</b></div>' +
      '<div style="display:grid;grid-template-columns:1.4fr 1fr;gap:6px;align-items:end;margin-top:6px">' +
      '<label><div class="fl">الطرف</div><input class="input" id="tName"></label>' +
      '<label><div class="fl">الصفة</div><select class="input" id="tRole"><option>مالك</option><option>مستأجر</option><option>مرسل</option><option>سائق</option><option>شركة تأمين</option><option>مورد</option></select></label></div>' +
      '<button class="btn sm primary" id="tAdd" style="margin-top:6px">أضف طرف</button>' +
      '<div style="display:grid;grid-template-columns:1.2fr 1fr 1fr 1fr;gap:6px;align-items:end;margin-top:8px">' +
      '<label><div class="fl">الطرف</div><select class="input" id="tSel">' + ps.map(function (p) { return '<option value="' + esc(p.id) + '">' + esc(p.name) + ' — ' + esc(p.role) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">المبلغ</div><input class="input num" id="tAmt" inputmode="decimal"></label>' +
      '<label><div class="fl">النوع</div><select class="input" id="tKind"><option>إيجار</option><option>عمولة</option><option>صيانة</option><option>تأمين</option><option>تحصيل عند التسليم</option></select></label>' +
      '<label><div class="fl">الاتجاه</div><select class="input" id="tDir"><option>له</option><option>عليه</option></select></label></div>' +
      '<button class="btn sm" id="tMove" style="margin-top:6px">سجّل حركة</button><div id="tMsg" class="qdate-hint"></div>' +
      '<table class="q-numrtl" style="margin-top:10px"><thead><tr><th>الطرف</th><th>الصفة</th><th>الرصيد</th><th></th></tr></thead><tbody>' +
      (rows || '<tr><td colspan="4" style="padding:10px;color:var(--text-2)">مفيش أطراف.</td></tr>') + '</tbody></table>';
    window.QUI.modal({
      title: 'الأطراف والتسويات', sub: 'فلوس بتعدي على المحل ومش بتاعته — إيراد المكتب هو العمولة بس', okText: 'تمام', body: body,
      onMount: function (h) {
        q(h, '#tAdd').onclick = function () {
          var r = D.addParty({ name: q(h, '#tName').value, role: q(h, '#tRole').value });
          if (!r.ok) { q(h, '#tMsg').textContent = r.msg; q(h, '#tMsg').className = 'qdate-hint bad'; return; }
          openPanel('party', def);
        };
        q(h, '#tMove').onclick = function () {
          var r = D.partyMove({ partyId: q(h, '#tSel').value, amount: num(q(h, '#tAmt').value), kind: q(h, '#tKind').value, direction: q(h, '#tDir').value });
          if (!r.ok) { q(h, '#tMsg').textContent = r.msg; q(h, '#tMsg').className = 'qdate-hint bad'; return; }
          openPanel('party', def);
        };
        h.querySelectorAll('[data-pt]').forEach(function (b) {
          b.onclick = function () {
            var r = D.settleParty(b.getAttribute('data-pt'), { note: 'تسوية من اللوحة' });
            if (!r.ok) { alert(r.msg); return; }
            openPanel('party', def);
          };
        });
      }
    });
  }

  /* ===== 5) تخصيص الدفعات ===== */
  function allocPanel(def) {
    var D = window.QDocs;
    var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
    var clients = {};
    invs.forEach(function (x) { if (x.client) clients[x.client] = 1; });
    try {
      ((window.QInvoices && window.QInvoices.all) ? window.QInvoices.all() : []).forEach(function (x) {
        if (x && x.src !== 'retail' && x.customer && x.customer.name) clients[x.customer.name] = 1;
      });
    } catch (e) {}
    var cl = Object.keys(clients);
    var body = '<div class="qm-note"><b>الدفعة بتتوزع على أقدم فاتورة مستحقة وبتدخل الخزنة بوسيلتها (كاش للدرج ومحفظة لحساب المحفظة، وكارت/تحويل بيتسجل على الفاتورة من غير درج) — والزيادة عن المستحق فكة راجعة للعميل مش بتدخل الخزنة</b></div>' +
      '<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:6px;align-items:end;margin-top:6px">' +
      '<label><div class="fl">العميل</div><select class="input" id="aClient">' + cl.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label><div class="fl">المبلغ</div><input class="input num" id="aAmt" inputmode="decimal"></label>' +
      '<label><div class="fl">الوسيلة</div><select class="input" id="aMethod"><option>كاش</option><option>محفظة</option><option>كارت</option><option>تحويل</option></select></label></div>' +
      '<button class="btn sm primary" id="aGo" style="margin-top:6px">خصّص الدفعة</button><div id="aMsg" class="qdate-hint"></div>' +
      '<div id="aState" class="qm-note" style="margin-top:10px"></div>';
    window.QUI.modal({
      title: 'تخصيص الدفعات', sub: 'كشف حساب العميل وتوزيع الدفعة على الفواتير', okText: 'إغلاق', okPrimary: false, hideCancel: true, body: body,
      onMount: function (h) {
        var pre = (def && def.client) ? String(def.client) : '';
        if (pre && q(h, '#aClient')) {
          var has = [].some.call(q(h, '#aClient').options, function (o) { return o.value === pre; });
          if (has) q(h, '#aClient').value = pre;
        }
        var render = function () {
          var c = (q(h, '#aClient') || {}).value; if (!c) { q(h, '#aState').textContent = 'مفيش عملاء عليهم فواتير'; return; }
          var st = D.clientStatement(c);
          var amt = q(h, '#aAmt');
          /* اقتراح المستحق مرة واحدة عند الفتح/تبديل العميل بس: إعادة الرسم
             بعد كتابة المستخدم ما ترجعش الرقم للمستحق الكامل */
          if (amt && !amt.__qTouched &&
              (String(amt.value || '') === '' || String(amt.value) === String(amt.__qPrefilledValue || ''))) {
            amt.value = st.due > 0 ? String(Math.round(st.due * 100) / 100) : '';
            amt.__qPrefilled = 1; amt.__qPrefilledValue = amt.value;
            if (amt.dataset) amt.dataset.prefilled = '1';
          }
          if (amt) amt.placeholder = st.due > 0 ? 'المستحق ' + Math.round(st.due) : 'المبلغ';
          q(h, '#aState').innerHTML = '<b>' + esc(c) + ': إجمالي ' + money(st.total) + ' · مدفوع ' + money(st.paid) + ' · مستحق ' + money(st.due) + '</b>' +
            (st.invoices.length ? ' · فواتير: ' + st.invoices.map(function (x) { return esc(x.no) + ' (' + money(x.due) + ')'; }).join(' · ') : '');
        };
        /* مفتاح محاولة ثابت طول ما المدخلات ما اتغيرتش: إعادة النقر بعد
           النجاح duplicate بلا خزنة/ختم تاني، وإعادة المحاولة بعد فشل خزنة
           بتكمل المعلّق بس. تغيير العميل/المبلغ/الوسيلة = محاولة جديدة. */
        var attemptKey = 'alloc-ui-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1679616).toString(36);
        var newAttempt = function () {
          attemptKey = 'alloc-ui-' + Date.now().toString(36) + '-' + Math.floor(Math.random() * 1679616).toString(36);
        };
        if (q(h, '#aClient')) { q(h, '#aClient').onchange = function () { var a=q(h,'#aAmt'); if(a) { a.__qTouched = 0; if (a.dataset) { delete a.dataset.touched; delete a.dataset.prefilled; } } newAttempt(); render(); }; render(); }
        if (q(h, '#aAmt')) q(h, '#aAmt').oninput = function () { var a2 = q(h, '#aAmt'); a2.__qTouched = 1; if (a2.dataset) a2.dataset.touched = '1'; newAttempt(); };
        if (q(h, '#aMethod')) q(h, '#aMethod').onchange = newAttempt;
        q(h, '#aGo').onclick = function () {
          var r = D.allocate({ client: q(h, '#aClient').value, amount: num(q(h, '#aAmt').value),
            method: q(h, '#aMethod').value, idemKey: attemptKey });
          if (!r.ok) { q(h, '#aMsg').textContent = r.msg; q(h, '#aMsg').className = 'qdate-hint bad'; render(); return; }
          q(h, '#aMsg').textContent = (r.duplicate
              ? 'دي نفس المحاولة اللي اتنفذت قبل كده — مفيش تحصيل ولا خزنة تانية. لو دي دفعة جديدة غيّر المبلغ أو العميل أو الوسيلة الأول. '
              : 'اتخصص ' + Math.round(r.allocated) + ' (' + r.method + ') على ' + r.plan.length + ' فاتورة: ' +
                r.plan.map(function (x) { return x.invoiceNo + ' ' + Math.round(x.amount); }).join(' · ') + '. ') +
            (r.change > 0 ? 'فكة راجعة للعميل ' + Math.round(r.change) + ' (ما دخلتش الخزنة). ' : '') +
            (r.warning || '');
          q(h, '#aMsg').className = 'qdate-hint ' + (r.warning ? 'bad' : 'ok');
          render();
        };
      }
    });
  }


  /* ===== 6) إعدادات المحل والاستيراد والأرصدة والإيصال وقفل اليوم ===== */
  function shopPanel(def) {
    var S = window.QShop, st = S.get(), op = S.opening();
    var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
    var last = invs.slice(-1)[0];
    var dc = S.dayClose();
    var byM = Object.keys(dc.byMethod).map(function (k) { return esc(k) + ' ' + money(dc.byMethod[k]); }).join(' · ') || '—';
    /* تحصيلات الآجل بتاريخ دخولها الخزنة: فاتورة من يوم فات واتحصّلت النهاردة
       ما بتظهرش في byMethod (بيجمع دفعات فواتير اليوم بس)، فبنعرضها صراحة */
    var colToday = (window.QDocs && window.QDocs.collectionsOn) ? window.QDocs.collectionsOn(dc.day) : null;
    var colTxt = colToday && colToday.total > 0
      ? ' · تحصيلات آجل دخلت الخزنة النهاردة ' + money(colToday.total) +
        ' (درج ' + money(colToday.cash) + ' · محفظة ' + money(colToday.wallet) + ')'
      : '';
    var body = '<div class="qm-note"><b>أول ساعة: الإعدادات والاستيراد والأرصدة الافتتاحية</b></div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;align-items:end;margin-top:6px">' +
      '<label><div class="fl">اسم المحل</div><input class="input" id="oSName" value="' + esc(st.name) + '"></label>' +
      '<label><div class="fl">الرقم الضريبي</div><input class="input" id="oSTax" value="' + esc(st.taxNo) + '"></label>' +
      '<label><div class="fl">التليفون</div><input class="input" id="oSPhone" value="' + esc(st.phone) + '"></label>' +
      '<label><div class="fl">مدة المرتجع (يوم)</div><input class="input num" id="oSRet" value="' + fmt(st.returnDays) + '"></label>' +
      '<label><div class="fl">نص الشعار</div><input class="input" id="oSLogo" value="' + esc(st.logoText) + '"></label>' +
      '<label style="grid-column:span 2"><div class="fl">العنوان</div><input class="input" id="oSAddr" value="' + esc(st.address) + '"></label>' +
      '<label><div class="fl">تذييل الإيصال</div><input class="input" id="oSFoot" value="' + esc(st.footer) + '"></label></div>' +
      '<button class="btn sm primary" id="oSSave" style="margin-top:6px">احفظ الإعدادات</button><div id="oSMsg" class="qdate-hint"></div>' +
      '<div class="qm-note" style="margin-top:10px"><b>استيراد أصناف (الصق من إكسل: الاسم، الباركود، سعر البيع، سعر الشراء، الرصيد)</b></div>' +
      '<textarea class="input" id="oImp" style="height:64px;width:100%" placeholder="اسم الصنف,الباركود,سعر البيع,سعر الشراء,الرصيد"></textarea>' +
      '<div style="display:flex;gap:6px;margin-top:6px"><button class="btn sm" id="oImpItems">استورد أصناف</button>' +
      '<button class="btn sm ghost" id="oImpCust">استورد عملاء</button></div>' +
      '<div id="oImpMsg" class="qdate-hint"></div>' +
      '<div class="qm-note" style="margin-top:10px"><b>أرصدة افتتاحية</b></div>' +
      '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:6px;align-items:end">' +
      '<label><div class="fl">نقدية بالخزنة</div><input class="input num" id="oCash" value="' + fmt(op.cash) + '"></label>' +
      '<label><div class="fl">رصيد البنك</div><input class="input num" id="oBank" value="' + fmt(op.bank) + '"></label>' +
      '<label><div class="fl">مستحق على العملاء</div><input class="input num" id="oRec" value="' + fmt(op.receivables) + '"></label>' +
      '<label><div class="fl">مستحق للموردين</div><input class="input num" id="oPay" value="' + fmt(op.payables) + '"></label></div>' +
      '<button class="btn sm" id="oOpSave" style="margin-top:6px">احفظ الأرصدة</button>' +
      '<div class="qm-note" style="margin-top:10px"><b>آخر يوم (' + esc(dc.day) + '): فواتير ' + fmt(dc.invoices) + ' · بعت ' + money(dc.sales) +
      ' (' + byM + ')' + colTxt + ' · صافي بعد المرتجعات ' + money(dc.net) + ' · المفروض في الدرج ' + money(dc.shiftExpected) +
      ' · المعدود ' + money(dc.shiftCounted) + ' · الفرق ' + money(dc.difference) + '</b></div>' +
      '<div style="display:flex;gap:6px;margin-top:8px"><button class="btn sm" id="oPrint">اطبع آخر إيصال</button>' +
      '<button class="btn sm ghost" id="oWa">نص واتساب لآخر إيصال</button></div>' +
      '<div class="qm-note" style="margin-top:6px">الإيصال بعرض 80مم — لو مقاس الورق في المتصفح مش 80مم الطباعة ممكن تطلع مقصوصة، اضبط المقاس من نافذة الطباعة.</div>' +
      '<pre id="oWaOut" class="qm-note" style="white-space:pre-wrap;margin-top:6px;display:none"></pre>' +
      '';
    window.QUI.modal({
      title: 'إعدادات المحل والاستيراد', sub: 'أول ساعة: بيانات المحل · استيراد · أرصدة · إيصال · قفل اليوم', okText: 'تمام', body: body,
      onMount: function (h) {
        var q = function (id) { return h.querySelector(id); };
        q('#oSSave').onclick = function () {
          S.set({ name: q('#oSName').value, taxNo: q('#oSTax').value, phone: q('#oSPhone').value, address: q('#oSAddr').value,
            logoText: q('#oSLogo').value, footer: q('#oSFoot').value, returnDays: num(q('#oSRet').value) });
          q('#oSMsg').textContent = 'اتحفظت بيانات المحل'; q('#oSMsg').className = 'qdate-hint ok';
        };
        q('#oImpItems').onclick = function () {
          var r = S.importItems(q('#oImp').value);
          if (!r.ok) { q('#oImpMsg').textContent = r.msg; q('#oImpMsg').className = 'qdate-hint bad'; return; }
          q('#oImpMsg').textContent = 'اتضاف ' + r.added + ' من ' + r.total + (r.skipped.length ? ' · اتخطى ' + r.skipped.length + ': ' + r.skipped.slice(0, 3).map(function (x) { return (x.name || ('صف ' + x.row)) + ' (' + x.reason + ')'; }).join(' · ') : '');
          q('#oImpMsg').className = 'qdate-hint ok';
        };
        q('#oImpCust').onclick = function () {
          var r = S.importCustomers(q('#oImp').value);
          if (!r.ok) { q('#oImpMsg').textContent = r.msg; q('#oImpMsg').className = 'qdate-hint bad'; return; }
          q('#oImpMsg').textContent = 'اتضاف ' + r.added + ' عميل من ' + r.total + (r.skipped.length ? ' · اتخطى ' + r.skipped.length : '');
          q('#oImpMsg').className = 'qdate-hint ok';
        };
        q('#oOpSave').onclick = function () {
          S.opening({ cash: num(q('#oCash').value), bank: num(q('#oBank').value), receivables: num(q('#oRec').value), payables: num(q('#oPay').value), at: new Date().toISOString() });
          q('#oImpMsg').textContent = 'اتحفظت الأرصدة الافتتاحية'; q('#oImpMsg').className = 'qdate-hint ok';
        };
        q('#oPrint').onclick = function () { var r = S.print(last); if (!r.ok) alert(r.msg); };

        q('#oWa').onclick = function () {
          var out = q('#oWaOut'); out.style.display = 'block';
          /* waText بيرجع فاضي عند قفل وهمي/تالف — اعرض سبب القفل نفسه
             بدل «مفيش فاتورة بعد» المضللة لو فيه فاتورة فعلًا */
          var gate = (last && S.receiptGate) ? S.receiptGate('إرسال الإيصال واتساب', last) : null;
          out.textContent = gate ? gate.msg : (S.waText(last) || 'مفيش فاتورة بعد');
        };
      }
    });
  }


  /* ===== 7) التعليم: مجموعات بسعة · أقساط وخصم إخوات · استلام مصرّح ===== */
  function schoolPanel(def) {
    var S = window.QSchool;
    var gs = S.groups(), pls = S.plans();
    var gRows = gs.map(function (g) {
      return '<tr><td>' + esc(g.name) + '</td><td class="num">' + fmt(g.students.length) + '/' + fmt(g.capacity) + '</td>' +
        '<td>' + esc(g.teacher || '—') + '</td><td><button class="btn sm ghost" data-enr="' + esc(g.id) + '">سجّل طالب</button></td></tr>';
    }).join('');
    var pRows = pls.slice(-6).reverse().map(function (p) {
      var s = S.planSummary(p.id);
      return '<tr><td>' + esc(p.student) + '</td><td>' + esc(p.guardian) + '</td><td class="num">' + money(s.net) + '</td>' +
        '<td class="num">' + money(s.paid) + '</td><td class="num">' + money(s.remaining) + '</td>' +
        '<td class="num">' + fmt(s.lateCount) + '</td><td><button class="btn sm ghost" data-pay="' + esc(p.id) + '">دفع قسط</button></td></tr>';
    }).join('');
    var body = '<div class="qm-note"><b>المجموعات بسعة قصوى</b></div>' +
      '<div style="display:grid;grid-template-columns:1.4fr .7fr 1.2fr;gap:6px;align-items:end">' +
      '<label><div class="fl">اسم المجموعة</div><input class="input" id="scGName"></label>' +
      '<label><div class="fl">السعة</div><input class="input num" id="scGCap" inputmode="decimal"></label>' +
      '<label><div class="fl">المدرس</div><input class="input" id="scGTech"></label></div>' +
      '<button class="btn sm primary" id="scGAdd" style="margin-top:6px">أضف مجموعة</button><div id="scGMsg" class="qdate-hint"></div>' +
      '<table class="q-numrtl" style="margin-top:8px"><thead><tr><th>المجموعة</th><th>مسجل/سعة</th><th>المدرس</th><th></th></tr></thead><tbody>' +
      (gRows || '<tr><td colspan="4" style="padding:8px;color:var(--text-2)">مفيش مجموعات.</td></tr>') + '</tbody></table>' +
      '<div class="qm-note" style="margin-top:10px"><b>خطة أقساط (ولي الأمر هو الدافع · خصم إخوات · غرامة تأخير)</b></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr .8fr .8fr .8fr .8fr;gap:6px;align-items:end">' +
      '<label><div class="fl">الطالب</div><input class="input" id="scPStu"></label>' +
      '<label><div class="fl">ولي الأمر</div><input class="input" id="scPGuard"></label>' +
      '<label><div class="fl">الإجمالي</div><input class="input num" id="scPTotal" inputmode="decimal"></label>' +
      '<label><div class="fl">شهور</div><input class="input num" id="scPMonths" value="9" inputmode="decimal"></label>' +
      '<label><div class="fl">خصم إخوات ٪</div><input class="input num" id="scPSib" value="10" inputmode="decimal"></label>' +
      '<label><div class="fl">غرامة تأخير ٪</div><input class="input num" id="scPLate" value="2" inputmode="decimal"></label></div>' +
      '<label style="display:block;margin-top:6px"><div class="fl">الإخوة (أسماء مفصولة بفاصلة — لو فيه خصم)</div><input class="input" id="scPSibs"></label>' +
      '<button class="btn sm primary" id="scPAdd" style="margin-top:6px">اعمل خطة أقساط</button><div id="scPMsg" class="qdate-hint"></div>' +
      '<table class="q-numrtl" style="margin-top:8px"><thead><tr><th>الطالب</th><th>ولي الأمر</th><th>الصافي</th><th>مدفوع</th><th>باقي</th><th>أقساط متأخرة</th><th></th></tr></thead><tbody>' +
      (pRows || '<tr><td colspan="7" style="padding:8px;color:var(--text-2)">مفيش خطط.</td></tr>') + '</tbody></table>' +
      '<div class="qm-note" style="margin-top:10px"><b>استلام الطفل: شخص مصرّح له بس</b></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;align-items:end">' +
      '<label><div class="fl">الطفل</div><input class="input" id="scKStu"></label>' +
      '<label><div class="fl">الشخص</div><input class="input" id="scKName"></label>' +
      '<label><div class="fl">القرابة</div><input class="input" id="scKRel"></label></div>' +
      '<div style="display:flex;gap:6px;margin-top:6px"><button class="btn sm" id="scKAuth">صرّح لشخص</button>' +
      '<button class="btn sm ghost" id="scKGo">تسليم الطفل</button></div><div id="scKMsg" class="qdate-hint"></div>';
    window.QUI.modal({
      title: 'المجموعات والأقساط والاستلام', sub: 'ولي الأمر هو الدافع · خصم إخوات · سعة المجموعة · استلام مصرّح', okText: 'تمام', body: body,
      onMount: function (h) {
        var q = function (id) { return h.querySelector(id); };
        q('#scGAdd').onclick = function () {
          var r = S.addGroup({ name: q('#scGName').value, capacity: num(q('#scGCap').value), teacher: q('#scGTech').value });
          if (!r.ok) { q('#scGMsg').textContent = r.msg; q('#scGMsg').className = 'qdate-hint bad'; return; }
          openPanel('school', def);
        };
        h.querySelectorAll('[data-enr]').forEach(function (b) {
          b.onclick = function () {
            var nm = prompt('اسم الطالب:');
            if (!nm) return;
            var r = S.enroll(b.getAttribute('data-enr'), nm);
            if (!r.ok) { alert(r.msg); return; }
            openPanel('school', def);
          };
        });
        q('#scPAdd').onclick = function () {
          var sibs = String(q('#scPSibs').value || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
          var r = S.createPlan({ student: q('#scPStu').value, guardian: q('#scPGuard').value, total: num(q('#scPTotal').value),
            months: num(q('#scPMonths').value), siblingPct: num(q('#scPSib').value), siblings: sibs, lateFeePct: num(q('#scPLate').value) });
          if (!r.ok) { q('#scPMsg').textContent = r.msg; q('#scPMsg').className = 'qdate-hint bad'; return; }
          openPanel('school', def);
        };
        h.querySelectorAll('[data-pay]').forEach(function (b) {
          b.onclick = function () {
            var pid = b.getAttribute('data-pay');
            var pl = S.plan(pid);
            var next = pl.installments.filter(function (x) { return x.paid < x.amount - 0.005; })[0];
            if (!next) { alert('كل الأقساط مدفوعة'); return; }
            var amt = num(prompt('مبلغ القسط رقم ' + next.no + ' (المطلوب ' + Math.round(next.amount - next.paid) + '):'));
            var r = S.payInstallment(pid, next.no, { amount: amt || (next.amount - next.paid), method: 'كاش' });
            if (!r.ok) { alert(r.msg); return; }
            openPanel('school', def);
          };
        });
        q('#scKAuth').onclick = function () {
          var r = S.authorizePickup(q('#scKStu').value, { name: q('#scKName').value, relation: q('#scKRel').value });
          if (!r.ok) { q('#scKMsg').textContent = r.msg; q('#scKMsg').className = 'qdate-hint bad'; return; }
          q('#scKMsg').textContent = 'اتصرّح لـ' + r.authorization.name; q('#scKMsg').className = 'qdate-hint ok';
        };
        q('#scKGo').onclick = function () {
          var r = S.pickup(q('#scKStu').value, q('#scKName').value);
          if (!r.ok) { q('#scKMsg').textContent = r.msg; q('#scKMsg').className = 'qdate-hint bad'; return; }
          q('#scKMsg').textContent = 'اتسلم لـ' + r.pickup.name + ' (' + r.pickup.relation + ')'; q('#scKMsg').className = 'qdate-hint ok';
        };
      }
    });
  }

  var MAP = { school: schoolPanel, shop: shopPanel, plan: planPanel, custody: custodyPanel, ship: shipPanel, party: partyPanel, alloc: allocPanel };
  function openPanel(key, def) { if (MAP[key]) MAP[key](def || {}); }

  /* أزرار القدرات اللي بتظهر في الشاشة حسب تعريف النوع */
  function buttons(def) {
    var out = [{ key: 'shop', label: 'إعدادات المحل' }];
    if (def.clinic && def.clinic.enabled) out.push({ key: 'plan', label: 'خطة العلاج' });
    if (def.service && def.service.pieces) out.push({ key: 'custody', label: 'الأمانات' });
    if (def.school && def.school.enabled) out.push({ key: 'school', label: 'المجموعات والأقساط' });
    if (def.ops && def.ops.shipments) out.push({ key: 'ship', label: 'الشحن' });
    if (def.ops && def.ops.listings) out.push({ key: 'party', label: 'الأطراف والتسويات' });
    if (def.retail && def.retail.enabled) out.push({ key: 'alloc', label: 'تخصيص دفعات' });
    return out;
  }

  window.QPanels = { open: openPanel, buttons: buttons };
})();
