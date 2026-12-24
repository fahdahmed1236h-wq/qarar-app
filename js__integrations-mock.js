/*
 * js__integrations-mock.js — محاكاة محلية فقط (MOCK ONLY)
 * =========================================================
 * ⚠️ ده مش تكامل حي: مفيش شبكة، مفيش خادم، مفيش قراءة ملفات Excel ثنائية،
 *    ومفيش أي حفظ في بيانات «قرار» الحقيقية. كل حاجة في الذاكرة وتتمسح
 *    بإعادة التحميل. الغرض: تثبيت العقد (contract) والتحقق قبل أي ربط حقيقي.
 *
 * المحتوى:
 *   1) Excel/CSV: تحليل CSV نصي + استقبال صفوف جاهزة (كما يخرجها
 *      XLSX.utils.sheet_to_json لو اتوصلت مكتبة Excel لاحقًا) مع
 *      mapping أعمدة عربي/إنجليزي وتحقق صف-بصف وdry-run بدون تعديل.
 *   2) API mock: عقد واضح (CONTRACT) وتنفيذ in-memory بنفس شكل الردود
 *      والأخطاء المتوقع من API حقيقي مستقبلًا.
 *   3) صلاحيات محلية: مصفوفة أدوار — دي بوابة واجهة فقط، مش حدود أمان؛
 *      أي نظام حقيقي لازم يفرضها على الخادم.
 *   4) سجل تدقيق append-only مع سلسلة hash (FNV-1a — مش تشفيري،
 *      لكشف العبث العرضي فقط، ومن يقدر يعدّل الجهاز يقدر يعيد كتابة السلسلة).
 *
 * يعمل في المتصفح (window.QararIntegrationsMock) وفي Node (module.exports).
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.QararIntegrationsMock = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var MOCK = true;

  /* ================= أدوات صغيرة ================= */

  function clone(v) { return v === undefined ? undefined : JSON.parse(JSON.stringify(v)); }

  // أرقام عربية مشرقية ٠-٩ وفارسية ۰-۹ → لاتينية، وفواصل عربية → لاتينية
  function normalizeDigits(s) {
    return String(s)
      .replace(/[٠-٩]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
      .replace(/[۰-۹]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
      .replace(/٫/g, '.').replace(/٬/g, ',');
  }

  // "١٬٢٥٠٫٥٠ ج.م" | "1,250.50" | " 300 جنيه " → 1250.5 / 300 ، وغير الرقمي → NaN
  function parseNumber(raw) {
    if (typeof raw === 'number') return raw;
    if (raw === null || raw === undefined) return NaN;
    var s = normalizeDigits(raw).trim()
      .replace(/(ج\.?\s?م\.?|جنيه|EGP|LE)/gi, '').trim();
    if (!s) return NaN;
    if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, '');       // فواصل آلاف
    else if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');               // فاصلة عشرية أوروبية
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Number(s);
  }

  // ISO (2026-12-31) أو d/m/Y أو d-m-Y → ISO ، وغير الصالح/الوهمي (31/2) → null
  function parseDate(raw) {
    if (raw === null || raw === undefined || raw === '') return null;
    var s = normalizeDigits(raw).trim(), m, y, mo, d;
    if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) { y = +m[1]; mo = +m[2]; d = +m[3]; }
    else if ((m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/))) { d = +m[1]; mo = +m[2]; y = +m[3]; }
    else return null;
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return dt.toISOString().slice(0, 10);
  }

  function normHeader(h) {
    return normalizeDigits(h === null || h === undefined ? '' : h)
      .trim().toLowerCase().replace(/[ً-ٰٟ]/g, '') // تشكيل
      .replace(/\s+/g, ' ');
  }

  /* ================= 1) CSV + Excel rows mapping ================= */

  var PRODUCT_FIELDS = {
    sku:    { aliases: ['sku', 'barcode', 'code', 'item code', 'كود', 'الكود', 'باركود', 'الباركود', 'كود الصنف', 'رقم الصنف'] },
    name:   { aliases: ['name', 'product', 'product name', 'item', 'الاسم', 'اسم الصنف', 'اسم المنتج', 'الصنف', 'المنتج'] },
    price:  { aliases: ['price', 'selling price', 'sale price', 'السعر', 'سعر البيع', 'سعر', 'ثمن البيع'] },
    cost:   { aliases: ['cost', 'purchase price', 'buy price', 'التكلفة', 'التكلفه', 'سعر الشراء', 'ثمن الشراء'] },
    qty:    { aliases: ['qty', 'quantity', 'stock', 'balance', 'الكمية', 'الكميه', 'كمية', 'المخزون', 'الرصيد', 'العدد'] },
    unit:   { aliases: ['unit', 'الوحدة', 'الوحده', 'وحدة', 'وحده'] },
    expiry: { aliases: ['expiry', 'expiry date', 'expiration', 'exp', 'الصلاحية', 'الصلاحيه', 'تاريخ الصلاحية', 'انتهاء الصلاحية', 'تاريخ الانتهاء'] }
  };
  var REQUIRED_FIELDS = ['name', 'price'];
  var DANGEROUS_HEADERS = ['__proto__', 'constructor', 'prototype'];

  // محلل CSV: اقتباس مزدوج، فواصل داخل الاقتباس، CRLF، BOM، كشف الفاصل , ; \t
  function parseCsv(text) {
    if (typeof text !== 'string') throw coded('BAD_INPUT', 'parseCsv يحتاج نص CSV');
    var src = text.replace(/^﻿/, '');
    var firstLine = src.split(/\r?\n/, 1)[0] || '';
    var delim = [',', ';', '\t'].sort(function (a, b) {
      return firstLine.split(b).length - firstLine.split(a).length;
    })[0];
    var rows = [], row = [], cell = '', inQ = false, i, c;
    for (i = 0; i < src.length; i++) {
      c = src[i];
      if (inQ) {
        if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else inQ = false; }
        else cell += c;
      } else if (c === '"') inQ = true;
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && src[i + 1] === '\n') i++;
        row.push(cell); cell = ''; rows.push(row); row = [];
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    rows = rows.filter(function (r) { return r.some(function (v) { return String(v).trim() !== ''; }); });
    if (!rows.length) return { mock: MOCK, headers: [], records: [] };
    var headers = rows[0].map(function (h) { return String(h).trim(); });
    var records = rows.slice(1).map(function (r) {
      var o = Object.create(null);
      headers.forEach(function (h, idx) { o[h] = r[idx] === undefined ? '' : r[idx]; });
      return o;
    });
    return { mock: MOCK, headers: headers, records: records };
  }

  // تخمين ربط الأعمدة من أسمائها → { field: headerName } + أعمدة غير معروفة
  function autoMapColumns(headers) {
    var mapping = {}, unknown = [], used = {};
    (headers || []).forEach(function (h) {
      var n = normHeader(h), field = null;
      if (DANGEROUS_HEADERS.indexOf(n) !== -1) { unknown.push(h); return; }
      Object.keys(PRODUCT_FIELDS).forEach(function (f) {
        if (!field && PRODUCT_FIELDS[f].aliases.indexOf(n) !== -1) field = f;
      });
      if (field && !used[field]) { mapping[field] = h; used[field] = true; }
      else unknown.push(h);
    });
    return { mapping: mapping, unknownColumns: unknown };
  }

  function coded(code, message) { var e = new Error(message); e.code = code; return e; }

  /*
   * mapSheet({headers, records}, {mapping?, maxRows?})
   * records: كائنات مفتاحها اسم العمود — نفس شكل sheet_to_json من Excel
   * أو ناتج parseCsv. لا يعدّل المدخلات. الصف الخاطئ يُستبعد ويُبلَّغ برقم
   * صف الجدول (العنوان = 1، أول بيانات = 2).
   */
  function mapSheet(sheet, opts) {
    opts = opts || {};
    if (!sheet || !Array.isArray(sheet.headers) || !Array.isArray(sheet.records)) {
      throw coded('BAD_INPUT', 'mapSheet يحتاج {headers:[], records:[]}');
    }
    var maxRows = opts.maxRows || 5000;
    var auto = autoMapColumns(sheet.headers);
    var mapping = clone(auto.mapping), errors = [], warnings = [];

    if (opts.mapping) { // ربط صريح يتغلب على التخمين، مع تحقق
      Object.keys(opts.mapping).forEach(function (field) {
        var header = opts.mapping[field];
        if (!PRODUCT_FIELDS[field]) errors.push({ row: 0, field: field, code: 'UNKNOWN_FIELD', message: 'حقل غير معروف: ' + field });
        else if (sheet.headers.indexOf(header) === -1) errors.push({ row: 0, field: field, code: 'UNKNOWN_COLUMN', message: 'عمود غير موجود: ' + header });
        else mapping[field] = header;
      });
      var seenHeader = {};
      Object.keys(mapping).forEach(function (f) {
        if (seenHeader[mapping[f]]) errors.push({ row: 0, field: f, code: 'DUPLICATE_COLUMN', message: 'العمود مربوط بحقلين: ' + mapping[f] });
        seenHeader[mapping[f]] = f;
      });
    }
    REQUIRED_FIELDS.forEach(function (f) {
      if (!mapping[f]) errors.push({ row: 0, field: f, code: 'MISSING_COLUMN', message: 'عمود مطلوب غير مربوط: ' + f });
    });
    if (sheet.records.length > maxRows) {
      errors.push({ row: 0, field: null, code: 'TOO_MANY_ROWS', message: 'الصفوف ' + sheet.records.length + ' تتجاوز الحد ' + maxRows });
    }
    if (errors.length) return result([], errors, warnings, mapping, auto.unknownColumns, sheet.records.length);

    var products = [], seenSku = {};
    sheet.records.forEach(function (rec, idx) {
      var rowNo = idx + 2, rowErrors = [];
      function val(field) { return mapping[field] ? rec[mapping[field]] : undefined; }
      function err(field, code, message) { rowErrors.push({ row: rowNo, field: field, code: code, message: message }); }
      function warn(field, code, message) { warnings.push({ row: rowNo, field: field, code: code, message: message }); }

      var name = val('name') === undefined || val('name') === null ? '' : String(val('name')).trim();
      var skuRaw = val('sku');
      var sku = skuRaw === undefined || skuRaw === null || String(skuRaw).trim() === '' ? null : String(skuRaw).trim();

      // حماية من حقن صيغ الجداول عند إعادة التصدير لاحقًا (=SUM(...) إلخ)
      [ ['name', name], ['sku', sku || ''] ].forEach(function (pair) {
        if (/^[=+\-@\t\r]/.test(pair[1])) err(pair[0], 'FORMULA_CELL', 'خلية تبدأ برمز صيغة مرفوضة: ' + pair[0]);
      });
      if (!name) err('name', 'REQUIRED', 'اسم الصنف مطلوب');
      if (name.length > 200) err('name', 'TOO_LONG', 'اسم الصنف أطول من 200 حرف');

      var price = parseNumber(val('price'));
      if (isNaN(price)) err('price', 'NOT_A_NUMBER', 'سعر البيع ليس رقمًا: ' + val('price'));
      else if (price < 0) err('price', 'NEGATIVE', 'سعر البيع لا يكون سالبًا');

      var cost = null;
      if (val('cost') !== undefined && String(val('cost')).trim() !== '') {
        cost = parseNumber(val('cost'));
        if (isNaN(cost) || cost < 0) { err('cost', 'NOT_A_NUMBER', 'سعر الشراء غير صالح: ' + val('cost')); cost = null; }
        else if (!isNaN(price) && cost > price) warn('cost', 'COST_ABOVE_PRICE', 'سعر الشراء أعلى من سعر البيع');
      }

      var qty = 0;
      if (val('qty') !== undefined && String(val('qty')).trim() !== '') {
        qty = parseNumber(val('qty'));
        if (isNaN(qty)) { err('qty', 'NOT_A_NUMBER', 'الكمية ليست رقمًا: ' + val('qty')); qty = 0; }
        else if (qty < 0) err('qty', 'NEGATIVE', 'الكمية لا تكون سالبة');
      }

      var expiry = null;
      if (val('expiry') !== undefined && String(val('expiry')).trim() !== '') {
        expiry = parseDate(val('expiry'));
        if (!expiry) err('expiry', 'BAD_DATE', 'تاريخ صلاحية غير صالح: ' + val('expiry'));
      }

      if (!sku) warn('sku', 'NO_SKU', 'بدون كود/باركود — المطابقة ستكون بالاسم');
      else if (seenSku[sku.toLowerCase()]) err('sku', 'DUPLICATE_SKU', 'كود مكرر داخل الملف: ' + sku);
      else seenSku[sku.toLowerCase()] = rowNo;

      if (rowErrors.length) { errors.push.apply(errors, rowErrors); return; }
      products.push({
        sku: sku, name: name, price: price, cost: cost, qty: qty,
        unit: val('unit') ? String(val('unit')).trim() : null, expiry: expiry
      });
    });
    return result(products, errors, warnings, mapping, auto.unknownColumns, sheet.records.length);

    function result(products, errors, warnings, mapping, unknownColumns, total) {
      return {
        mock: MOCK, products: products, errors: errors, warnings: warnings,
        mapping: mapping, unknownColumns: unknownColumns,
        summary: { totalRows: total, valid: products.length, invalid: total - products.length }
      };
    }
  }

  /*
   * dryRunImport(products, existing) — خطة استيراد فقط: إنشاء/تحديث/بدون تغيير.
   * لا يعدّل products ولا existing. المطابقة بالكود ثم بالاسم المُطبَّع.
   */
  function dryRunImport(products, existing) {
    var bySku = {}, byName = {};
    (existing || []).forEach(function (p) {
      if (p.sku) bySku[String(p.sku).trim().toLowerCase()] = p;
      if (p.name) byName[normHeader(p.name)] = p;
    });
    var create = [], update = [], unchanged = [];
    (products || []).forEach(function (p) {
      var cur = (p.sku && bySku[String(p.sku).trim().toLowerCase()]) || byName[normHeader(p.name)];
      if (!cur) { create.push(clone(p)); return; }
      var changes = {};
      ['name', 'price', 'cost', 'qty', 'unit', 'expiry'].forEach(function (f) {
        var from = cur[f] === undefined ? null : cur[f];
        var to = p[f] === undefined ? null : p[f];
        if (from !== to) changes[f] = { from: from, to: to };
      });
      if (Object.keys(changes).length) update.push({ sku: cur.sku || p.sku, name: p.name, changes: changes });
      else unchanged.push({ sku: cur.sku || p.sku, name: p.name });
    });
    return {
      mock: MOCK, dryRun: true, create: create, update: update, unchanged: unchanged,
      summary: { create: create.length, update: update.length, unchanged: unchanged.length }
    };
  }

  /* ================= 2) API mock بعقد واضح ================= */

  var CONTRACT = Object.freeze({
    mock: true,
    note: 'عقد مقترح فقط — لا يوجد خادم حقيقي خلفه حاليًا.',
    basePath: '/v1',
    auth: 'Header: x-mock-api-key (فحص شكلي في المحاكاة، ليس مصادقة حقيقية)',
    errorShape: '{ mock:true, error:{ code, message } }',
    endpoints: [
      { method: 'GET',    path: '/v1/products',            query: '?limit=50&offset=0&q=بحث', returns: '200 {items,total,limit,offset}' },
      { method: 'GET',    path: '/v1/products/:sku',       returns: '200 product | 404 NOT_FOUND' },
      { method: 'POST',   path: '/v1/products',            body: '{sku,name,price,cost?,qty?,unit?,expiry?}', headers: 'Idempotency-Key اختياري', returns: '201 product | 400 VALIDATION | 409 DUPLICATE_SKU' },
      { method: 'PATCH',  path: '/v1/products/:sku',       body: 'حقول جزئية (sku غير قابل للتغيير)', returns: '200 product | 400 | 404' },
      { method: 'DELETE', path: '/v1/products/:sku',       returns: '200 {deleted:true} | 404' },
      { method: 'POST',   path: '/v1/imports/dry-run',     body: '{products:[...]}', returns: '200 خطة إنشاء/تحديث بدون تنفيذ' }
    ]
  });

  function validateProductBody(body, partial) {
    var problems = [];
    if (!body || typeof body !== 'object') return ['body مطلوب'];
    if (!partial || body.name !== undefined) {
      if (!body.name || !String(body.name).trim()) problems.push('name مطلوب');
    }
    if (!partial || body.price !== undefined) {
      if (typeof body.price !== 'number' || isNaN(body.price) || body.price < 0) problems.push('price رقم ≥ 0 مطلوب');
    }
    ['cost', 'qty'].forEach(function (f) {
      if (body[f] !== undefined && body[f] !== null &&
          (typeof body[f] !== 'number' || isNaN(body[f]) || body[f] < 0)) problems.push(f + ' رقم ≥ 0');
    });
    if (body.expiry !== undefined && body.expiry !== null && !parseDate(body.expiry)) problems.push('expiry تاريخ صالح');
    return problems;
  }

  function createMockApi(opts) {
    opts = opts || {};
    var store = new Map();       // sku(lower) -> product
    var idempotent = new Map();  // Idempotency-Key -> response
    var seq = 0, failuresLeft = 0, failureStatus = 503;
    (opts.products || []).forEach(function (p) { if (p.sku) store.set(String(p.sku).toLowerCase(), clone(p)); });

    function respond(status, body) { return { status: status, body: Object.assign({ mock: MOCK }, body) }; }
    function fail(status, code, message) { return respond(status, { error: { code: code, message: message } }); }

    // محاكاة أعطال: الطلبات التالية ترجع status (افتراضي 503) بدون تنفيذ
    function failNext(times, status) { failuresLeft = times || 1; failureStatus = status || 503; }

    async function request(method, path, reqOpts) {
      reqOpts = reqOpts || {};
      var headers = {};
      Object.keys(reqOpts.headers || {}).forEach(function (k) { headers[k.toLowerCase()] = reqOpts.headers[k]; });
      var requestId = 'mock-req-' + (++seq);
      function done(r) { r.body.requestId = requestId; return r; }

      if (failuresLeft > 0) { failuresLeft--; return done(fail(failureStatus, 'MOCK_UNAVAILABLE', 'عطل محاكى — أعد المحاولة')); }
      if (opts.apiKey && headers['x-mock-api-key'] !== opts.apiKey) {
        return done(fail(401, 'UNAUTHORIZED', 'x-mock-api-key مفقود أو خاطئ (محاكاة)'));
      }

      var url = String(path || '').split('?'), pathname = url[0];
      var query = {};
      (url[1] || '').split('&').forEach(function (pair) {
        if (!pair) return;
        var kv = pair.split('='); query[decodeURIComponent(kv[0])] = decodeURIComponent(kv[1] || '');
      });
      var m = pathname.match(/^\/v1\/products(?:\/([^/]+))?$/);
      var body = reqOpts.body || {};

      if (method === 'POST' && pathname === '/v1/imports/dry-run') {
        if (!Array.isArray(body.products)) return done(fail(400, 'VALIDATION', 'products[] مطلوبة'));
        return done(respond(200, dryRunImport(body.products, Array.from(store.values()))));
      }
      if (!m) return done(fail(404, 'ROUTE_NOT_FOUND', 'مسار غير موجود في العقد: ' + method + ' ' + pathname));
      var sku = m[1] ? decodeURIComponent(m[1]) : null;
      var key = sku ? sku.toLowerCase() : null;

      if (method === 'GET' && !sku) {
        var items = Array.from(store.values());
        if (query.q) items = items.filter(function (p) {
          return normHeader(p.name).indexOf(normHeader(query.q)) !== -1 ||
                 String(p.sku || '').toLowerCase().indexOf(query.q.toLowerCase()) !== -1;
        });
        var limit = Math.min(Math.max(parseInt(query.limit, 10) || 50, 1), 500);
        var offset = Math.max(parseInt(query.offset, 10) || 0, 0);
        return done(respond(200, { items: clone(items.slice(offset, offset + limit)), total: items.length, limit: limit, offset: offset }));
      }
      if (method === 'GET' && sku) {
        return store.has(key) ? done(respond(200, { item: clone(store.get(key)) }))
                              : done(fail(404, 'NOT_FOUND', 'لا يوجد صنف بالكود ' + sku));
      }
      if (method === 'POST' && !sku) {
        var idemKey = headers['idempotency-key'];
        if (idemKey && idempotent.has(idemKey)) {
          var replay = clone(idempotent.get(idemKey)); replay.body.replayed = true; return done(replay);
        }
        var problems = validateProductBody(body, false);
        if (!body.sku || !String(body.sku).trim()) problems.push('sku مطلوب في API');
        if (problems.length) return done(fail(400, 'VALIDATION', problems.join('؛ ')));
        var newKey = String(body.sku).trim().toLowerCase();
        if (store.has(newKey)) return done(fail(409, 'DUPLICATE_SKU', 'الكود موجود بالفعل: ' + body.sku));
        var product = { sku: String(body.sku).trim(), name: String(body.name).trim(), price: body.price,
          cost: body.cost === undefined ? null : body.cost, qty: body.qty || 0,
          unit: body.unit || null, expiry: body.expiry ? parseDate(body.expiry) : null };
        store.set(newKey, product);
        var created = respond(201, { item: clone(product) });
        if (idemKey) idempotent.set(idemKey, clone(created));
        return done(created);
      }
      if (method === 'PATCH' && sku) {
        if (!store.has(key)) return done(fail(404, 'NOT_FOUND', 'لا يوجد صنف بالكود ' + sku));
        if (body.sku !== undefined && String(body.sku).toLowerCase() !== key) {
          return done(fail(400, 'IMMUTABLE_FIELD', 'sku لا يتغير — أنشئ صنفًا جديدًا'));
        }
        var pProblems = validateProductBody(body, true);
        if (pProblems.length) return done(fail(400, 'VALIDATION', pProblems.join('؛ ')));
        var cur = store.get(key);
        ['name', 'price', 'cost', 'qty', 'unit', 'expiry'].forEach(function (f) {
          if (body[f] !== undefined) cur[f] = f === 'expiry' && body[f] ? parseDate(body[f]) : body[f];
        });
        return done(respond(200, { item: clone(cur) }));
      }
      if (method === 'DELETE' && sku) {
        if (!store.has(key)) return done(fail(404, 'NOT_FOUND', 'لا يوجد صنف بالكود ' + sku));
        store.delete(key);
        return done(respond(200, { deleted: true, sku: sku }));
      }
      return done(fail(405, 'METHOD_NOT_ALLOWED', method + ' غير مدعوم على ' + pathname));
    }

    return { mock: MOCK, contract: CONTRACT, request: request, failNext: failNext,
             _size: function () { return store.size; } };
  }

  /* ================= 3) صلاحيات محلية ================= */

  var ACTIONS = ['products:read', 'products:write', 'products:import',
    'sales:read', 'sales:write', 'reports:read', 'audit:read',
    'users:read', 'users:manage', 'settings:read', 'settings:write'];

  var ROLES = Object.freeze({
    admin:   ACTIONS.slice(),
    manager: ['products:read', 'products:write', 'products:import', 'sales:read',
              'sales:write', 'reports:read', 'audit:read', 'users:read', 'settings:read'],
    cashier: ['products:read', 'sales:read', 'sales:write'],
    viewer:  ['products:read', 'reports:read']
  });

  // overrides: {allow:[], deny:[]} — المنع الصريح يكسب دائمًا. دور/فعل مجهول = ممنوع.
  function can(role, action, overrides) {
    if (!ROLES[role] || ACTIONS.indexOf(action) === -1) return false;
    overrides = overrides || {};
    if ((overrides.deny || []).indexOf(action) !== -1) return false;
    if ((overrides.allow || []).indexOf(action) !== -1) return true;
    return ROLES[role].indexOf(action) !== -1;
  }

  function assertCan(role, action, overrides) {
    if (!can(role, action, overrides)) {
      var e = coded('FORBIDDEN', 'الدور ' + role + ' لا يملك صلاحية ' + action + ' (فحص محلي فقط)');
      e.role = role; e.action = action; throw e;
    }
    return true;
  }

  /* ================= 4) سجل تدقيق append-only ================= */

  var SENSITIVE_KEY = /pass|token|secret|api[-_]?key|authorization|credential/i;

  function redact(value) {
    if (Array.isArray(value)) return value.map(redact);
    if (value && typeof value === 'object') {
      var out = {};
      Object.keys(value).forEach(function (k) {
        out[k] = SENSITIVE_KEY.test(k) ? '[REDACTED]' : redact(value[k]);
      });
      return out;
    }
    return value;
  }

  function stableStringify(v) {
    if (v === null || typeof v !== 'object') return JSON.stringify(v);
    if (Array.isArray(v)) return '[' + v.map(stableStringify).join(',') + ']';
    return '{' + Object.keys(v).sort().map(function (k) {
      return JSON.stringify(k) + ':' + stableStringify(v[k]);
    }).join(',') + '}';
  }

  // FNV-1a 32-bit — كشف عبث عرضي فقط، ليس توقيعًا تشفيريًا
  function fnv1a(str) {
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  function entryHash(entry) {
    var copy = clone(entry); delete copy.hash;
    return fnv1a(stableStringify(copy));
  }

  // يتحقق من سلسلة مُصدَّرة: تسلسل seq، ربط prevHash، وسلامة كل hash
  function verifyAuditChain(entries) {
    var prev = 'GENESIS';
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.seq !== i + 1) return { ok: false, atSeq: e.seq, reason: 'SEQ_GAP' };
      if (e.prevHash !== prev) return { ok: false, atSeq: e.seq, reason: 'PREV_HASH_MISMATCH' };
      if (entryHash(e) !== e.hash) return { ok: false, atSeq: e.seq, reason: 'HASH_MISMATCH' };
      prev = e.hash;
    }
    return { ok: true, count: entries.length };
  }

  function createAuditLog(opts) {
    opts = opts || {};
    var now = opts.now || function () { return Date.now(); };
    var log = []; // لا توجد أي واجهة حذف/تعديل — append فقط

    function append(input) {
      if (!input || !input.actor || !input.action) throw coded('BAD_INPUT', 'append يحتاج {actor, action}');
      var entry = {
        seq: log.length + 1,
        at: new Date(now()).toISOString(),
        actor: String(input.actor),
        action: String(input.action),
        entity: input.entity || null,
        entityId: input.entityId === undefined ? null : input.entityId,
        before: redact(input.before === undefined ? null : clone(input.before)),
        after: redact(input.after === undefined ? null : clone(input.after)),
        meta: redact(input.meta === undefined ? null : clone(input.meta)),
        prevHash: log.length ? log[log.length - 1].hash : 'GENESIS'
      };
      entry.hash = entryHash(entry);
      log.push(Object.freeze(entry));
      return clone(entry);
    }

    function entries(filter) {
      var list = log.map(clone); // نسخ — تعديلها لا يمس السجل
      if (filter) {
        if (filter.actor) list = list.filter(function (e) { return e.actor === filter.actor; });
        if (filter.action) list = list.filter(function (e) { return e.action === filter.action; });
        if (filter.entity) list = list.filter(function (e) { return e.entity === filter.entity; });
      }
      return list;
    }

    return {
      mock: MOCK, append: append, entries: entries,
      verify: function () { return verifyAuditChain(log.map(clone)); },
      size: function () { return log.length; }
      // عمدًا: لا update ولا remove ولا clear
    };
  }

  return {
    mock: MOCK,
    parseCsv: parseCsv, autoMapColumns: autoMapColumns, mapSheet: mapSheet,
    dryRunImport: dryRunImport, parseNumber: parseNumber, parseDate: parseDate,
    PRODUCT_FIELDS: PRODUCT_FIELDS, REQUIRED_FIELDS: REQUIRED_FIELDS,
    CONTRACT: CONTRACT, createMockApi: createMockApi,
    ACTIONS: ACTIONS, ROLES: ROLES, can: can, assertCan: assertCan,
    createAuditLog: createAuditLog, verifyAuditChain: verifyAuditChain, redact: redact
  };
});
