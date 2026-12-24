/* QARAR 2 — استيراد/تصدير إكسل أوفلاين (SheetJS محلي). مفيش سيرفر ومفيش CDN. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[^\d.\-]/g, '')); return isFinite(n) ? n : 0; }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  var TYPES = {
    items: {
      label: 'أصناف', sheet: 'الأصناف',
      fields: [['name', 'اسم الصنف', true], ['price', 'السعر', false], ['stock', 'الكمية', false], ['supplier', 'المورد', false], ['barcode', 'الباركود', false],
        ['cat', 'الفئة', false], ['cost', 'التكلفة', false], ['daily', 'بيع/يوم', false], ['lead', 'مهلة التوريد (يوم)', false], ['expiry', 'أيام الصلاحية', false]],
      sample: ['زيت عافية 2 لتر', 118, 8, 'شركة النيل للتوزيع', '6221001234567', 'زيوت', 96, 4, 7, 30]
    },
    customers: {
      label: 'عملاء وديون', sheet: 'العملاء',
      fields: [['name', 'اسم العميل', true], ['due', 'المستحق عليه', false], ['phone', 'التليفون', false]],
      sample: ['سوبر ماركت المدينة', 4817, '01000000000']
    },
    suppliers: {
      label: 'موردين', sheet: 'الموردين',
      fields: [['name', 'اسم المورد', true], ['lead', 'مهلة التوريد (يوم)', false], ['balance', 'الرصيد المستحق', false]],
      sample: ['شركة النيل للتوزيع', 3, 18500]
    },
    expenses: {
      label: 'مصاريف', sheet: 'المصاريف',
      fields: [['name', 'بند المصروف', true], ['amount', 'المبلغ', true]],
      sample: ['إيجار', 4500]
    },
    employees: {
      label: 'موظفين ومرتبات', sheet: 'الموظفين',
      fields: [
        ['name', 'اسم الموظف', true], ['role', 'الوظيفة', false], ['dept', 'القسم', false],
        ['salary', 'المرتب الشهري', false], ['hire', 'تاريخ التعيين', false], ['status', 'الحالة (شغال/مشي/إجازة)', false],
        ['phone', 'الموبايل', false], ['shift', 'نظام الشيفت (واحد/شيفتين)', false], ['workdays', 'أيام العمل', false],
        ['attDays', 'أيام الحضور', false], ['deduction', 'خصومات', false], ['loan', 'سلف', false]
      ],
      sample: ['محمد سيد', 'كاشير', 'البيع', 6500, '2025-03-01', 'شغال', '01000000000', 'شيفتين', 'السبت — الخميس', 26, 0, 0]
    }
  };

  /* كلمات مفتاحية لكل حقل — عربي وإنجليزي — عشان الملف يتقري من غير ما المستخدم يظبط حاجة */
  var SYN = {
    name: ['اسم', 'الموظف', 'الموظفين', 'employee', 'name', 'staff', 'worker', 'full name'],
    role: ['وظيفة', 'الوظيفة', 'المسمى', 'role', 'job', 'title', 'position', 'designation'],
    dept: ['قسم', 'القسم', 'إدارة', 'department', 'dept', 'section', 'team'],
    salary: ['مرتب', 'المرتب', 'راتب', 'أجر', 'salary', 'wage', 'pay', 'basic', 'net'],
    hire: ['تعيين', 'التعيين', 'تاريخ', 'بداية', 'hire', 'hired', 'start', 'joining', 'date'],
    status: ['حالة', 'الحالة', 'شغال', 'مشي', 'status', 'state', 'active', 'left', 'resigned'],
    phone: ['موبايل', 'تليفون', 'هاتف', 'phone', 'mobile', 'tel', 'contact'],
    shift: ['شيفت', 'شفت', 'وردية', 'shift', 'roster'],
    workdays: ['أيام', 'ايام', 'أيام العمل', 'days', 'workdays', 'schedule'],
    attDays: ['حضور', 'أيام الحضور', 'attendance', 'present', 'days present'],
    deduction: ['خصم', 'خصومات', 'deduction', 'deductions', 'penalty'],
    loan: ['سلف', 'سلفة', 'سلفة', 'loan', 'advance', 'advances'],
    price: ['سعر', 'السعر', 'سعر البيع', 'بيع', 'price', 'sell'],
    cost: ['تكلفة', 'التكلفة', 'شراء', 'سعر الشراء', 'cost', 'buy'],
    stock: ['كمية', 'الكمية', 'مخزون', 'المخزون', 'رصيد المخزون', 'stock', 'qty', 'quantity'],
    cat: ['فئة', 'الفئة', 'تصنيف', 'قسم', 'category', 'cat'],
    supplier: ['مورد', 'المورد', 'supplier'],
    barcode: ['باركود', 'الباركود', 'barcode', 'code'],
    daily: ['بيع/يوم', 'بيع يومي', 'معدل البيع', 'daily'],
    lead: ['مهلة', 'مهلة التوريد', 'توريد', 'lead'],
    expiry: ['صلاحية', 'أيام الصلاحية', 'انتهاء', 'expiry'],
    due: ['مستحق', 'المستحق', 'دين', 'due', 'debt'],
    balance: ['رصيد', 'الرصيد', 'balance'],
    amount: ['مبلغ', 'المبلغ', 'قيمة', 'amount', 'value']
  };

  /* تطبيع النص العربي: نشيل التشكيل والهمزات والمسافات الزيادة */
  function norm(v) {
    return String(v == null ? '' : v)
      .replace(/[\u064B-\u0652\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
      .replace(/\s+/g, ' ').trim().toLowerCase();
  }
  function guessCol(head, key) {
    var words = SYN[key] || [];
    var best = -1, bestScore = 0;
    head.forEach(function (h, i) {
      var nh = norm(h);
      if (!nh) return;
      words.forEach(function (w) {
        var nw = norm(w);
        if (!nw) return;
        var score = 0;
        if (nh === nw) score = 100;
        else if (nh.indexOf(nw) > -1) score = 70 - Math.abs(nh.length - nw.length);
        if (score > bestScore) { bestScore = score; best = i; }
      });
    });
    return bestScore >= 30 ? best : -1;
  }

  /* ---------- تصدير قالب ---------- */
  function downloadTemplate(type) {
    if (window.QSec && !window.QSec.can('export')) { alert('التصدير والطباعة محتاجين صلاحية «تصدير وطباعة» — كلّم المالك.'); return; }

    var t = TYPES[type]; if (!t) return false;
    if (!window.XLSX) { window.QEnsureXLSX().then(function () { downloadTemplate(type); }).catch(function () { alert('مقدرناش نحمّل مكتبة إكسل — جرّب CSV أو اتأكد من النت أول مرة.'); }); return false; }
    var head = t.fields.map(function (f) { return f[1]; });
    var ws = XLSX.utils.aoa_to_sheet([head, t.sample]);
    ws['!cols'] = head.map(function () { return { wch: 20 }; });
    var wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, t.sheet);
    XLSX.writeFile(wb, 'قالب-' + t.label + '-' + today() + '.xlsx');
    return true;
  }

  /* ---------- تصدير البيانات ---------- */
  function exportAll() {
    if (window.QSec && !window.QSec.can('export')) { alert('التصدير والطباعة محتاجين صلاحية «تصدير وطباعة» — كلّم المالك.'); return; }

    if (!window.XLSX) { window.QEnsureXLSX().then(function () { exportAll(); }).catch(function () { alert('مقدرناش نحمّل مكتبة إكسل — جرّب CSV أو اتأكد من النت أول مرة.'); }); return false; }
    var D = window.QD.load();
    var wb = XLSX.utils.book_new();
    function add(name, rows, head) {
      if (!rows.length) return;
      var ws = XLSX.utils.aoa_to_sheet([head].concat(rows));
      XLSX.utils.book_append_sheet(wb, ws, name);
    }
    add('الأصناف', D.items.map(function (i) { return [i.name, i.cat, i.cost, i.price, i.stock, i.daily, i.lead, i.supplier]; }),
      ['الصنف', 'الفئة', 'التكلفة', 'سعر البيع', 'المخزون', 'بيع/يوم', 'مهلة التوريد', 'المورد']);
    add('الطلبات', D.orders.map(function (o) { return [o.id, o.date, o.customer, o.item, o.qty, o.total, o.cost, o.status, o.due]; }),
      ['الكود', 'التاريخ', 'العميل', 'الصنف', 'الكمية', 'الإجمالي', 'التكلفة', 'الحالة', 'الاستحقاق']);
    add('العملاء', D.customers.map(function (c) { return [c.name, c.orders, c.revenue, c.due]; }), ['العميل', 'عدد الطلبات', 'إجمالي الشراء', 'المستحق']);
    add('الموردين', D.suppliers.map(function (s) { return [s.name, s.lead, s.balance]; }), ['المورد', 'مهلة التوريد', 'الرصيد']);
    add('المصاريف', (D.expenses || []).map(function (x) { return [x.name, x.amount]; }), ['البند', 'المبلغ']);
    if (!wb.SheetNames.length) return false;
    XLSX.writeFile(wb, 'قرار-بيانات-' + today() + '.xlsx');
    return true;
  }

  /* ---------- استيراد ---------- */
  var state = { type: 'items', rows: [], head: [], map: {} };

  function openModal(type) {
    /* تحليل/تحقق الاستيراد بيستخدم QDecision اختياريًا وهو بقى كسول:
       نبدأ تحميل مجموعة dios من فتح النافذة عشان يبقى جاهز وقت اللزق. */
    try { if (window.QLazyGroups && window.QLazyGroups.load) window.QLazyGroups.load('dios'); } catch (e) {}
    state = { type: type || 'items', rows: [], head: [], map: {} };
    var el = document.createElement('div');
    el.id = 'impModal';
    el.style.cssText = 'position:fixed;inset:0;background:rgba(4,7,20,.78);backdrop-filter:blur(6px);z-index:95;display:grid;place-items:center;padding:20px;overflow:auto';
    el.innerHTML = '<div style="width:100%;max-width:820px;background:linear-gradient(150deg,#1B2450,#141B33 60%);border:1px solid rgba(10,132,255,.4);border-radius:22px;padding:22px;box-shadow:0 30px 90px rgba(3,7,22,.7)">' +
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:6px"><h2 style="margin:0;font-size:22px;font-weight:800">📥 استيراد من إكسل</h2>' +
      '<span class="chip" style="margin-right:auto">أوفلاين · SheetJS محلي</span></div>' +
      '<div style="color:var(--text-2);font-size:12.5px;margin-bottom:14px">اختار النوع، ارفع الملف، راجع أول 5 صفوف، ظبّط الأعمدة، وبعدها استورد. أي صف فيه مشكلة بيظهر في تقرير الأخطاء ومش بيتحفظ.</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px">' +
      Object.keys(TYPES).map(function (k) {
        return '<button class="btn' + (k === state.type ? ' primary' : '') + '" data-imp-type="' + k + '">' + esc(TYPES[k].label) + '</button>';
      }).join('') +
      '<button class="btn" id="impTemplate">حمّل القالب</button></div>' +
      '<div id="impBody"></div>' +
      '<div style="display:flex;gap:8px;margin-top:16px;align-items:center"><button class="btn" id="impClose">إغلاق</button>' +
      '<span style="margin-right:auto;font-size:11px;color:var(--text-2)">الاستيراد بيضيف على البيانات الموجودة، مش بيمسح حاجة.</span></div></div>';
    document.body.appendChild(el);
    $('impClose').onclick = function () { el.remove(); };
    $('impTemplate').onclick = function () { downloadTemplate(state.type); };
    Array.prototype.forEach.call(el.querySelectorAll('[data-imp-type]'), function (b) {
      b.onclick = function () {
        state.type = b.getAttribute('data-imp-type'); state.rows = []; state.head = []; state.map = {};
        Array.prototype.forEach.call(el.querySelectorAll('[data-imp-type]'), function (x) { x.className = 'btn'; });
        b.className = 'btn primary';
        renderBody();
      };
    });
    renderBody();
  }

  function renderBody() {
    var host = $('impBody'); if (!host) return;
    var t = TYPES[state.type];
    host.innerHTML =
      '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:12px">' +
      '<input type="file" id="impFile" accept=".xlsx,.xls,.csv" style="display:none">' +
      '<button class="btn primary" id="impPick">اختار ملف إكسل أو CSV</button>' +
      '<span id="impName" style="font-size:12px;color:var(--text-2)">مفيش ملف</span></div>' +
      '<div style="margin-bottom:12px"><div style="font-size:12px;color:var(--text-2);margin-bottom:6px">أو الصق من إكسل مباشرة (انسخ الصفوف والصقها هنا):</div>' +
      '<textarea id="impPaste" rows="4" placeholder="الصنف&#9;التكلفة&#9;السعر&#9;الكمية" style="width:100%;background:var(--surface-2);border:1px solid var(--border-strong);border-radius:10px;padding:10px;color:var(--text);font:inherit;font-size:16px"></textarea>' +
      '<button class="btn" id="impPasteGo" style="margin-top:8px">راجع الملصوق قبل الحفظ</button></div>' +
      '<div id="impPreview"></div>';
    $('impPick').onclick = function () { $('impFile').click(); };
    $('impPasteGo').onclick = function () {
      if (!window.QDecision) return;
      var parsed = window.QDecision.parsePaste($('impPaste').value);
      if (parsed.errors.length) { $('impPreview').innerHTML = '<div class="tag bad">' + esc(parsed.errors[0]) + '</div>'; return; }
      state.head = parsed.head; state.rows = parsed.rows; state.map = {};
      t.fields.forEach(function (f) { state.map[f[0]] = guessCol(state.head, f[0]); });
      /* من غير رأس واضح: ترتيب القالب نفسه (اسم، سعر، كمية...) كتخمين أخير يتراجع في المعاينة */
      if (state.map.name < 0) t.fields.forEach(function (f, i) { if (i < state.head.length) state.map[f[0]] = i; });
      $('impName').textContent = 'بيانات ملصوقة · ' + state.rows.length + ' صف';
      preview();
    };
    $('impFile').onchange = function (e) {
      var f = e.target.files && e.target.files[0]; if (!f) return;
      $('impName').textContent = f.name + ' · ' + Math.round(f.size / 1024) + 'KB';
      var fr = new FileReader();
      fr.onload = function (ev) { window.QEnsureXLSX().then(function () {
        try {
          var wb = null;
          var isCsv = /\.csv$/i.test(f.name || '');
          if (isCsv) {
            /* CSV العربي من إكسل بييجي UTF-8 من غير BOM — لازم يتقرا كنص UTF-8
               عشان مايتفسّرش على إنه cp1252 وتطلع الهيدرز رموز غريبة */
            var txt = '';
            try { txt = new TextDecoder('utf-8').decode(new Uint8Array(ev.target.result)); } catch (e2) { txt = ''; }
            if (txt && txt.indexOf('\uFFFD') === -1) {
              wb = XLSX.read(txt, { type: 'string', codepage: 65001, raw: false });
            } else {
              /* ملف محفوظ بترميز ويندوز العربي */
              wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array', codepage: 1256, raw: false });
            }
          } else {
            wb = XLSX.read(new Uint8Array(ev.target.result), { type: 'array', codepage: 65001 });
          }
          var ws = wb.Sheets[wb.SheetNames[0]];
          var aoa = XLSX.utils.sheet_to_json(ws, { header: 1, blankrows: false, defval: '' });
          state.head = (aoa[0] || []).map(function (h) { return String(h || '').trim(); });
          state.rows = aoa.slice(1).filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
          state.map = {};
          t.fields.forEach(function (f) {
            // تخمين بكلمات مفتاحية عربي/إنجليزي؛ الحقل اللي مش لاقي عمود واضح يفضل «مش موجود»
            state.map[f[0]] = guessCol(state.head, f[0]);
          });
          renderBody(); $('impName').textContent = f.name;
          preview();
        } catch (err) { $('impPreview').innerHTML = '<div class="tag bad">الملف مش مقروء: ' + esc(err.message) + '</div>'; }
        }).catch(function () { var host = $('impPreview'); host.textContent = ''; var msg = document.createElement('div'); msg.className = 'tag bad'; msg.textContent = 'مقدرناش نحمّل مكتبة إكسل — جرّب CSV أو اتأكد من النت أول مرة.'; host.appendChild(msg); });
      };
      fr.readAsArrayBuffer(f);
    };
    if (state.rows.length) preview();
  }

  function preview() {
    var host = $('impPreview'); if (!host) return;
    var t = TYPES[state.type];
    var headCells = state.head.map(function (h) { return '<th>' + esc(h || '—') + '</th>'; }).join('');
    var bodyRows = state.rows.slice(0, 5).map(function (r) {
      return '<tr>' + state.head.map(function (_, i) { return '<td>' + esc(r[i]) + '</td>'; }).join('') + '</tr>';
    }).join('');
    host.innerHTML =
      '<div class="panel" style="margin-bottom:12px"><div class="panel-head"><h2>أول 5 صفوف من الملف</h2><div class="spacer"></div><span class="chip">' + state.rows.length + ' صف في الملف</span></div>' +
      '<div class="tbl-wrap" style="max-height:220px"><table><thead><tr>' + headCells + '</tr></thead><tbody>' + bodyRows + '</tbody></table></div></div>' +
      '<div class="panel"><div class="panel-head"><h2>خرائط الأعمدة</h2><div class="spacer"></div><span class="chip">طابِق كل حقل بعمود</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(2,1fr);gap:10px">' +
      t.fields.map(function (f) {
        return '<label style="display:block"><div style="font-size:12px;color:var(--text-2);margin-bottom:5px">' + esc(f[1]) + (f[2] ? ' *' : '') + '</div>' +
          '<select data-map="' + f[0] + '" style="width:100%;background:var(--surface-2);border:1px solid var(--border-strong);border-radius:10px;padding:9px;color:var(--text);font:inherit;font-size:13px">' +
          '<option value="-1">— مش موجود —</option>' +
          state.head.map(function (h, i) { return '<option value="' + i + '"' + (state.map[f[0]] === i ? ' selected' : '') + '>' + esc(h || ('عمود ' + (i + 1))) + '</option>'; }).join('') +
          '</select></label>';
      }).join('') + '</div>' +
      '<div style="padding:0 14px 14px">' + (function () {
        /* معاينة أخطاء قبل الحفظ: أخطاء تمنع الصف، تحذيرات تعدي بعلم صاحب المحل */
        var v;
        if (state.type === 'items' && window.QDecision) {
          var existing = [];
          try { existing = (window.QD.load().items || []).map(function (i) { return i.name; }); } catch (e) {}
          v = window.QDecision.validateItems(state.rows, state.map, existing);
        } else {
          var errs = [];
          state.rows.forEach(function (r, ri) {
            var nm = state.map.name >= 0 ? String(r[state.map.name] || '').trim() : '';
            if (!nm) errs.push('صف ' + (ri + 2) + ': الاسم فاضي');
          });
          v = { ok: state.rows.length - errs.length, errors: errs, warnings: [] };
        }
        function list(title, arr, color) {
          return arr.length ? '<div style="margin-bottom:10px;font-size:12.5px"><b style="color:' + color + '">' + title + ' (' + arr.length + ')</b>' +
            '<ul style="margin:6px 0 0;padding-right:18px;color:' + color + ';line-height:1.9">' +
            arr.slice(0, 20).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul></div>' : '';
        }
        return '<div style="margin-bottom:10px;font-size:13px;color:var(--text)">لقينا <b>' + state.rows.length + '</b> ' + esc(TYPES[state.type].label) +
          '، الجاهز للحفظ <b style="color:var(--green)">' + v.ok + '</b>، والمرفوض <b style="color:' + (v.errors.length ? 'var(--red)' : 'var(--green)') + '">' + v.errors.length + '</b>. مفيش حاجة اتحفظت لسه.</div>' +
          list('أخطاء هتمنع الصف', v.errors, 'var(--red)') + list('تحذيرات هتعدي', v.warnings, 'var(--gold)') +
          '<button class="btn primary" id="impGo"' + (v.ok ? '' : ' disabled') + '>أكّد واستورد ' + v.ok + ' صف</button>';
      })() + '</div></div>' +
      '<div id="impReport" style="margin-top:12px"></div>';
    Array.prototype.forEach.call(host.querySelectorAll('[data-map]'), function (s) {
      s.onchange = function () { state.map[s.getAttribute('data-map')] = parseInt(s.value, 10); preview(); };
    });
    $('impGo').onclick = doImport;
  }

  function doImport() {
    var t = TYPES[state.type], D = window.QD.load(), errors = [], added = 0;
    var get = function (row, key) { var ix = state.map[key]; return ix >= 0 ? row[ix] : ''; };
    state.rows.forEach(function (row, ri) {
      var name = String(get(row, 'name') || '').trim();
      if (!name) { errors.push('صف ' + (ri + 2) + ': الاسم فاضي'); return; }
      if (state.type === 'items') {
        var cost = num(get(row, 'cost')), price = num(get(row, 'price')) || Math.round(cost * 1.25);
        if (cost <= 0) { errors.push('صف ' + (ri + 2) + ' (' + name + '): التكلفة صفر أو مش رقم'); return; }
        var daily = num(get(row, 'daily'));
        D.items.push({
          id: 'IT-' + (9200 + D.items.length), name: name, cat: String(get(row, 'cat') || 'مستورد').trim(),
          cost: cost, price: price, stock: num(get(row, 'stock')), daily: daily,
          lead: num(get(row, 'lead')) || 7, supplier: String(get(row, 'supplier') || 'مورد المحل').trim(),
          days: daily > 0 ? Math.round((num(get(row, 'stock')) / daily) * 10) / 10 : 999,
          expiry: get(row, 'expiry') !== '' ? num(get(row, 'expiry')) : undefined,
          barcode: String(get(row, 'barcode') || '').trim()
        });
        added++;
      } else if (state.type === 'customers') {
        D.customers.push({ id: 'CU-' + (950 + D.customers.length), name: name, orders: 0, revenue: 0, due: num(get(row, 'due')), phone: String(get(row, 'phone') || '') });
        added++;
      } else if (state.type === 'suppliers') {
        D.suppliers.push({ id: 'SP-' + (950 + D.suppliers.length), name: name, items: 0, lead: num(get(row, 'lead')) || 7, otif: 0, balance: num(get(row, 'balance')), rating: 0 });
        added++;
      } else if (state.type === 'employees') {
        var st = String(get(row, 'status') || '').trim();
        var stNorm = norm(st);
        var status = 'شغال';
        if (stNorm && (stNorm.indexOf('مشي') > -1 || stNorm.indexOf('استقال') > -1 || stNorm.indexOf('left') > -1 || stNorm.indexOf('resign') > -1 || stNorm.indexOf('inactive') > -1)) status = 'مشي';
        else if (stNorm && (stNorm.indexOf('اجاز') > -1 || stNorm.indexOf('leave') > -1 || stNorm.indexOf('vacation') > -1)) status = 'إجازة';
        var shiftRaw = norm(get(row, 'shift'));
        var shift = (shiftRaw.indexOf('2') > -1 || shiftRaw.indexOf('اتنين') > -1 || shiftRaw.indexOf('شيفتين') > -1 || shiftRaw.indexOf('double') > -1 || shiftRaw.indexOf('two') > -1) ? 'شيفتين' : 'شيفت واحد';
        var r = window.QOps && window.QOps.addEmployee({
          name: name, role: String(get(row, 'role') || '').trim() || 'موظف', dept: String(get(row, 'dept') || '').trim(),
          salary: num(get(row, 'salary')), phone: String(get(row, 'phone') || '').trim(),
          hire: String(get(row, 'hire') || '').trim(), status: status, shift: shift,
          workdays: String(get(row, 'workdays') || '').trim() || 'السبت — الخميس'
        });
        if (!r || !r.ok) { errors.push('صف ' + (ri + 2) + ' (' + name + '): ' + ((r && r.msg) || 'مش اتحفظ')); return; }
        r.emp.attDays = num(get(row, 'attDays'));
        r.emp.deduction = num(get(row, 'deduction'));
        r.emp.loan = num(get(row, 'loan'));
        if (window.QOps && window.QOps.saveEmp) window.QOps.saveEmp(r.emp);
        added++;
      } else if (state.type === 'expenses') {
        var amt = num(get(row, 'amount'));
        if (amt <= 0) { errors.push('صف ' + (ri + 2) + ' (' + name + '): المبلغ مش رقم'); return; }
        D.expenses = D.expenses || []; D.expenses.push({ name: name, amount: amt });
        added++;
      }
    });
    window.QD.save(D);
    var rep = $('impReport');
    if (rep) {
      rep.innerHTML = '<div class="panel"><div class="panel-head"><h2>تقرير الاستيراد</h2><div class="spacer"></div>' +
        '<span class="tag ok">' + added + ' صف اتضاف</span>' + (errors.length ? '<span class="tag bad">' + errors.length + ' صف مرفوض</span>' : '') + '</div>' +
        '<div style="padding:14px;font-size:13px">' + (errors.length ? '<ul style="margin:0;padding-right:18px;color:#FF8A82;line-height:1.9">' + errors.slice(0, 20).map(function (e) { return '<li>' + esc(e) + '</li>'; }).join('') + '</ul>' : '<span style="color:#57F0A0">كل الصفوف دخلت من غير أخطاء.</span>') + '</div></div>';
    }
    if (window.QShell && window.QShell.start) window.QShell.start(window.QAuth && window.QAuth.session(), true);
    return { added: added, errors: errors };
  }

  /* ---------- PDF: طباعة المتصفح ---------- */
  function printScreen() {
    if (window.QSec && !window.QSec.can('export')) { alert('التصدير والطباعة محتاجين صلاحية «تصدير وطباعة» — كلّم المالك.'); return; }

    window.print();
    return true;
  }

  window.QIO = { open: openModal, template: downloadTemplate, exportAll: exportAll, print: printScreen, types: TYPES };
})();
