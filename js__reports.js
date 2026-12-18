/* QARAR 2 — محرك التقارير العام: بيقرأ تعريف التقرير من تعريف النوع وينفّذه.
   التقرير = مصدر بيانات + أعمدة من حقول التعريف + فلاتر + تجميع + ترتيب + تنبيه.
   المحرك بيضيف فلاتر وقت التشغيل (فترة، عميل، مسؤول، مرحلة)، والصلاحيات، والتصدير.
   الحسابات المالية (ضريبة، خصم منبع، تأمينات، فروقات جرد، قفل وردية) مش تقارير — دي على المحرك وطبقة القراءة. */
(function () {
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function arD(iso) { try { return window.QAr ? window.QAr.date(new Date(iso)) : ''; } catch (e) { return ''; } }

  /* الحقول اللي مش في التعريف لكنها معروفة للمحرك (حقول نظام على الشغلة) */
  var SYS = { client: 'العميل', stage: 'المرحلة', opened: 'تاريخ الفتح', price: 'قيمة الشغلة', total: 'الإجمالي',
    paid: 'المدفوع', remaining: 'الباقي', phone: 'الموبايل', kind: 'النوع', assigned: 'المسند', side: 'حالة جانبية',
    warrantyEnd: 'نهاية الضمان', warrantyFrom: 'الضمان من', approved: 'معتمد', qty: 'الكمية', unitPrice: 'سعر الوحدة',
    lineTotal: 'إجمالي السطر', invoice: 'الفاتورة', sku: 'الكود', stock: 'الرصيد' };

  function typeDef(typeId) { return window.QTypes ? window.QTypes.get(typeId) : null; }
  function jobsOf(typeId) {
    try {
      var a = window.QStore.kv('gtypes') || {};
      var p = a[typeId] || {};
      return p.jobs || [];
    } catch (e) { return []; }
  }
  function invoicesOf(typeId) {
    var out = [];
    try {
      var invs = (window.QRetail && window.QRetail.invoices) ? window.QRetail.invoices() : [];
      invs.forEach(function (inv) { if (!inv.typeId || inv.typeId === typeId) out.push(inv); });
    } catch (e) {}
    return out;
  }
  function warrantyEndOf(j) {
    if (!j || !j.warrantyFrom) return '';
    var d = new Date(j.warrantyFrom);
    if (!isFinite(d.getTime())) return '';
    var m = num(j.warrantyMonths != null ? j.warrantyMonths : j.warranty);
    if (!m) return '';
    d.setMonth(d.getMonth() + m);
    return d.toISOString();
  }
  /* قيمة عمود: من الحقول المخصصة، أو حقل نظام، أو محسوب */
  function valueOf(j, key, def) {
    if (key === 'client') return j.client || '';
    if (key === 'stage') return j.stage || '';
    if (key === 'opened') return j.opened || '';
    if (key === 'phone') return j.phone || (j.custom || {}).phone || '';
    if (key === 'kind') return j.kind || (j.custom || {}).kind || '';
    if (key === 'assigned') return (j.assignedTo && j.assignedTo.name) || '';
    if (key === 'side') return (j.side && j.side.label) || '';
    if (key === 'price') return num(j.price || j.labor);
    if (key === 'total') return num(j.total != null ? j.total : (j.price || j.labor));
    if (key === 'paid') return num(j.paid);
    if (key === 'approved') return j.approved ? 'نعم' : 'لا';
    if (key === 'warrantyEnd') return warrantyEndOf(j);
    if (key === 'warrantyFrom') return j.warrantyFrom || '';
    if (j.custom && j.custom[key] != null) return j.custom[key];
    if (j[key] != null) return j[key];
    return '';
  }
  function labelOf(key, def) {
    var f = ((def && def.fields) || []).filter(function (x) { return x.key === key; })[0];
    return f ? f.label : (SYS[key] || key);
  }
  function isDateKey(key, def) {
    var f = ((def && def.fields) || []).filter(function (x) { return x.key === key; })[0];
    return f && f.type === 'date';
  }

  /* فحص تعريف التقرير: أي عمود أو فلتر بيشاور على حقل مش موجود = خطأ */
  function validate(def) {
    var errors = [];
    ((def && def.reports) || []).forEach(function (r) {
      var keys = (r.columns || []).concat(r.groupBy ? [r.groupBy] : []).concat(r.orderBy && r.orderBy.field ? [r.orderBy.field] : [])
        .concat(r.alert && r.alert.field ? [r.alert.field] : []);
      var known = {};
      ((def.fields) || []).forEach(function (f) { known[f.key] = 1; });
      Object.keys(SYS).forEach(function (k) { known[k] = 1; });
      keys.forEach(function (k) {
        if (!known[k]) errors.push('تقرير «' + (r.title || r.key) + '»: العمود «' + k + '» مش حقل موجود في تعريف النوع');
      });
      (r.filters ? Object.keys(r.filters) : []).forEach(function (k) {
        if (!known[k] && k !== 'warrantyEndWithinDays' && k !== 'from' && k !== 'to' && k !== 'customer') {
          errors.push('تقرير «' + (r.title || r.key) + '»: الفلتر «' + k + '» مش حقل موجود في تعريف النوع');
        }
      });
    });
    return errors;
  }

  function canSee(report) {
    var perm = report && report.perm;
    if (!perm || perm === 'none') return true;
    if (!window.QSec || !window.QSec.can) return true;
    if (perm === 'cost' || perm === 'sensitive') return !!window.QSec.can('sensitive');
    return true;
  }

  /* تشغيل تقرير: opts = { from, to, customer, worker, stage, search, sort, dir } */
  function run(typeId, reportKey, opts) {
    opts = opts || {};
    var def = typeDef(typeId);
    if (!def) return { ok: false, msg: 'النوع مش موجود' };
    var report = (def.reports || []).filter(function (r) { return r.key === reportKey; })[0];
    if (!report) return { ok: false, msg: 'التقرير مش موجود في تعريف النوع ده' };
    if (!canSee(report)) return { ok: false, msg: 'التقرير ده فيه بيانات محتاجة صلاحية أعلى' };
    var rows = [];
    var src = report.source || 'jobs';
    var raw = src === 'jobs' ? jobsOf(typeId) : [];
    raw.forEach(function (j) {
      var row = {};
      (report.columns || []).forEach(function (k) { row[k] = valueOf(j, k, def); });
      row._job = j.id;
      row._sort = report.orderBy && report.orderBy.field ? valueOf(j, report.orderBy.field, def) : '';
      rows.push(row);
    });
    /* الفلاتر الافتراضية من التعريف */
    var fl = report.filters || {};
    if (fl.warrantyEndWithinDays) {
      var cut = Date.now() + num(fl.warrantyEndWithinDays) * 86400000;
      rows = rows.filter(function (r) {
        var e = r._sort || r.warrantyEnd;
        if (!e) return false;
        var t = new Date(e).getTime();
        return t >= Date.now() && t <= cut;
      });
    }
    /* فلاتر وقت التشغيل */
    if (opts.customer) rows = rows.filter(function (r) { return String(r.client || '').indexOf(opts.customer) > -1; });
    if (opts.stage) rows = rows.filter(function (r) { return r.stage === opts.stage; });
    if (opts.worker) rows = rows.filter(function (r) { return String(r.assigned || '').indexOf(opts.worker) > -1; });
    if (opts.from || opts.to) {
      rows = rows.filter(function (r) {
        var t = new Date(r.opened || 0).getTime();
        if (opts.from && t < new Date(opts.from).getTime()) return false;
        if (opts.to && t > new Date(opts.to).getTime() + 86400000) return false;
        return true;
      });
    }
    if (opts.search) {
      var q = String(opts.search).toLowerCase();
      rows = rows.filter(function (r) {
        return (report.columns || []).some(function (k) { return String(r[k] == null ? '' : r[k]).toLowerCase().indexOf(q) > -1; });
      });
    }
    /* الترتيب */
    var dir = (opts.dir || (report.orderBy && report.orderBy.dir) || 'asc') === 'desc' ? -1 : 1;
    var sortKey = opts.sort || (report.orderBy && report.orderBy.field) || '';
    if (sortKey) {
      rows.sort(function (a, b) {
        var av = sortKey === '_sort' || !(sortKey in a) ? a._sort : a[sortKey];
        var bv = sortKey === '_sort' || !(sortKey in b) ? b._sort : b[sortKey];
        var ad = isDateKey(sortKey, def) || /^\d{4}-\d{2}-\d{2}/.test(String(av));
        if (ad) return (new Date(av || 0) - new Date(bv || 0)) * dir;
        if (typeof av === 'number' || typeof bv === 'number') return (num(av) - num(bv)) * dir;
        return String(av).localeCompare(String(bv), 'ar') * dir;
      });
    }
    /* التجميع والمجاميع */
    var groups = {};
    if (report.groupBy) {
      rows.forEach(function (r) { var g = String(r[report.groupBy] || '—'); (groups[g] = groups[g] || []).push(r); });
    }
    var sums = {};
    (report.sums || []).forEach(function (k) {
      sums[k] = rows.reduce(function (a, r) { return a + num(r[k]); }, 0);
    });
    /* التنبيه */
    var alerts = [];
    if (report.alert && report.alert.field) {
      var within = num(report.alert.withinDays || 30);
      rows.forEach(function (r) {
        var v = r[report.alert.field] || (report.orderBy && report.orderBy.field === report.alert.field ? r._sort : '');
        if (!v) return;
        var days = Math.ceil((new Date(v).getTime() - Date.now()) / 86400000);
        if (days >= 0 && days <= within) alerts.push({ job: r._job, field: report.alert.field, days: days, label: report.alert.label || '' });
      });
    }
    report.typeId = typeId;
    return { ok: true, report: report, typeId: typeId, columns: report.columns || [], rows: rows, groups: groups, sums: sums, alerts: alerts,
      count: rows.length, title: report.title || reportKey };
  }

  /* تقرير محفوظ (نسخة تعريف على شغلة) بيشاور على حقل اتشال ← «محتاجة مراجعة» */
  function needsReview(typeId, savedReport) {
    var def = typeDef(typeId);
    if (!def || !savedReport) return { ok: false, msg: 'مفيش تعريف' };
    var known = {};
    (def.fields || []).forEach(function (f) { known[f.key] = 1; });
    Object.keys(SYS).forEach(function (k) { known[k] = 1; });
    var missing = (savedReport.columns || []).filter(function (k) { return !known[k]; });
    return { ok: missing.length === 0, missing: missing };
  }

  function toCsv(res) {
    if (!res || !res.ok) return '';
    var d = typeDef(res.typeId || (res.report && res.report.typeId));
    var head = res.columns.map(function (k) { return labelOf(k, d); }).join(',');
    var body = res.rows.map(function (r) {
      return res.columns.map(function (k) {
        var v = r[k];
        if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return arD(v);
        return String(v == null ? '' : v).replace(/[",\n]/g, ' ');
      }).join(',');
    }).join('\n');
    return head + '\n' + body;
  }

  function list(typeId) {
    var def = typeDef(typeId);
    return ((def && def.reports) || []).map(function (r) {
      return { key: r.key, title: r.title, allowed: canSee(r), perm: r.perm || 'none', columns: (r.columns || []).map(function (k) { return labelOf(k, def); }) };
    });
  }

  window.QReports = { run: run, list: list, validate: validate, needsReview: needsReview, toCsv: toCsv,
    labelOf: labelOf, canSee: canSee, SYS: SYS, warrantyEndOf: warrantyEndOf };
})();
