/* QARAR 2 — فهم الكلام: لهجات + مطابقة تقريبية + أرقام بكل الصيغ (بدون إنترنت، بدون موديل متدرب) */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }

  var DIAC = /[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g;
  function normalize(s) {
    return String(s || '')
      .replace(DIAC, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه')
      .replace(/[0-9]/g, function (d) { return String('0123456789'.indexOf(d)); })
      .replace(/[۰-۹]/g, function (d) { return String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)); })
      .replace(/(.)\1{2,}/g, '$1')          // اااا / عايزززز
      .replace(/[^\w\u0621-\u064A\s\.]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim().toLowerCase();
  }

  /* ---------- مرادفات اللهجات ---------- */
  var INTENTS = [
    { id: 'ORDER', label: 'طلب / شراء', words: ['عايز', 'عاوز', 'بدي', 'ابغى', 'ابغي', 'هات', 'جيب', 'اطلب', 'اشتري', 'اشترى', 'محتاج', 'طلب', 'وريني', 'جيبلي', 'هاتلي', 'order', 'buy', 'need'] },
    { id: 'BUDGET', label: 'ميزانية / فلوس', words: ['فلوسي', 'فلوس', 'ميزانيتي', 'ميزانيه', 'ميزانية', 'معايا', 'معي', 'كاش', 'راس المال', 'budget', 'cash', 'money'] },
    { id: 'OOS', label: 'خلص / المحل فاضي', words: ['فاضي', 'مفيش', 'خلص', 'خلصت', 'ناقص', 'قرب يخلص', 'صفر', 'out of stock', 'empty', 'finished'] },
    { id: 'URGENT', label: 'مستعجل', words: ['مستعجل', 'بسرعه', 'بسرعة', 'النهارده', 'النهاردة', 'دلوقتي', 'حالا', 'فورا', 'ضروري', 'urgent', 'now', 'asap'] },
    { id: 'DECIDE', label: 'اختار انت', words: ['مش عارف', 'مش فاهم', 'انت اختار', 'شوف انت', 'اختار انت', 'براحتك', 'ايوه اختار', 'decide', 'you choose'] }
  ];

  /* ---------- أرقام ---------- */
  var ONES = { 'صفر': 0, 'واحد': 1, 'اثنين': 2, 'اتنين': 2, 'تلاته': 3, 'ثلاثه': 3, 'اربعه': 4, 'خمسه': 5, 'سته': 6, 'سبعه': 7, 'تمانيه': 8, 'تسعه': 9, 'عشره': 10 };
  var TENS = { 'عشرين': 20, 'عشرون': 20, 'تلاتين': 30, 'ثلاثين': 30, 'اربعين': 40, 'خمسين': 50, 'ستين': 60, 'سبعين': 70, 'تمانين': 80, 'ثمانين': 80, 'تسعين': 90 };
  var HUND = { 'ميه': 100, 'مايه': 100, 'مئه': 100, 'مئه': 100, 'ميه': 100 };
  var MULT = { 'الف': 1000, 'تلاف': 1000, 'الاف': 1000, 'ك': 1000, 'k': 1000, 'مليون': 1000000, 'ملي': 1000000, 'm': 1000000 };
  var FRAC = { 'نص': 0.5, 'نصف': 0.5, 'ربع': 0.25, 'تلت': 1 / 3, 'ثلث': 1 / 3 };

  function parseNumbers(text) {
    var t = normalize(text), out = [];
    var tokens = t.split(' ');
    for (var i = 0; i < tokens.length; i++) {
      var w = tokens[i];
      if (/^\d+(\.\d+)?$/.test(w)) {
        var v = parseFloat(w);
        var nx = tokens[i + 1] || '';
        if (MULT[nx]) { v *= MULT[nx]; i++; }
        out.push({ raw: w + (MULT[nx] ? ' ' + nx : ''), value: v });
        continue;
      }
      if (ONES[w] != null) { var v2 = ONES[w], n2 = tokens[i + 1] || ''; if (MULT[n2]) { v2 *= MULT[n2]; i++; } out.push({ raw: w, value: v2 }); continue; }
      if (TENS[w] != null) { var v3 = TENS[w], n3 = tokens[i + 1] || ''; if (MULT[n3]) { v3 *= MULT[n3]; i++; } out.push({ raw: w, value: v3 }); continue; }
      if (HUND[w] != null) { var v4 = HUND[w], n4 = tokens[i + 1] || ''; if (MULT[n4]) { v4 *= MULT[n4]; i++; } out.push({ raw: w, value: v4 }); continue; }
      if (FRAC[w] != null) { out.push({ raw: w, value: FRAC[w] }); continue; }
      if (MULT[w]) { out.push({ raw: w, value: MULT[w] }); continue; }
    }
    return out;
  }

  /* ---------- تشابه ---------- */
  function bigrams(s) {
    var g = {}, x = ' ' + s + ' ';
    for (var i = 0; i < x.length - 1; i++) { var b = x.substr(i, 2); g[b] = (g[b] || 0) + 1; }
    return g;
  }
  function dice(a, b) {
    if (a === b) return 1;
    var A = bigrams(a), B = bigrams(b), inter = 0, na = 0, nb = 0, k;
    for (k in A) na += A[k];
    for (k in B) nb += B[k];
    for (k in A) if (B[k]) inter += Math.min(A[k], B[k]);
    return na + nb ? (2 * inter) / (na + nb) : 0;
  }
  function lev(a, b) {
    var m = a.length, n = b.length;
    if (!m || !n) return Math.max(m, n);
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur[0] = i;
      for (j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur.slice();
    }
    return prev[n];
  }
  function sim(a, b) {
    var d = dice(a, b), l = 1 - lev(a, b) / Math.max(a.length, b.length, 1);
    return Math.max(d, l * 0.98);
  }

  function matchItems(text, names) {
    var t = normalize(text);
    var toks = t.split(' ').filter(function (x) { return /[\u0621-\u064A]{2,}/.test(x); });
    var scored = names.map(function (n) {
      var nn = normalize(n), parts = nn.split(' ');
      var whole = sim(t, nn);
      var best = 0, bestTok = '';
      toks.forEach(function (tk0) {
        var tk = tk0.replace(/^ال/, '');
        var s = parts.some(function (x) { return x.replace(/^ال/, '') === tk; }) ? 1 : 0;
        if (parts.some(function (x) { return x.replace(/^ال/, '').indexOf(tk) > -1; })) s = Math.max(s, 0.95);
        parts.forEach(function (part) { s = Math.max(s, sim(tk, part.replace(/^ال/, ''))); });
        if (s > best) { best = s; bestTok = tk; }
      });
      if (!toks.length) best = 0;
      return { name: n, score: Math.max(whole * 0.9, best), token: bestTok };
    }).sort(function (a, b) { return b.score - a.score; });
    return scored;
  }

  function detect(text) {
    var t = normalize(text);
    var intents = INTENTS.map(function (it) {
      var hit = it.words.filter(function (w) { return t.indexOf(normalize(w)) > -1; });
      return { id: it.id, label: it.label, hits: hit, score: hit.length };
    }).filter(function (x) { return x.score > 0; }).sort(function (a, b) { return b.score - a.score; });
    var di = intents.map(function (x) { return x.id; }).indexOf('DECIDE');
    if (di > 0) { var d0 = intents.splice(di, 1)[0]; intents.unshift(d0); }
    return { normalized: t, numbers: parseNumbers(text), intents: intents };
  }

  /* ---------- واجهة ---------- */
  var SAMPLES = [
    'عايز 10 تلاف برسيل',
    'المحل فاضي من السكر',
    'مستعجل عايز زيت نص كرتونة',
    'مش عارف اطلب ايه، شوف انت',
    'معايا خمسين الف عايز بضاعه',
    'عايزززز ذيت 3 كراتين'
  ];

  function bar(pct) {
    return '<div class="bar" style="width:90px;display:inline-block;vertical-align:middle"><i style="width:' + Math.round(pct * 100) + '%"></i></div>';
  }

  function render() {
    var D = (window.QD && window.QD.load && window.QD.load()) || {};
    var names = (D.items || []).map(function (i) { return i.name; });
    return '<div class="page-head"><div><h1>فهم الكلام</h1><div class="desc">اكتب طلبك بأي لهجة أو بإملاء غلط — التطبيق يفهم من قاموس لهجات + مطابقة تقريبية على أصناف محلك.</div></div>' +
      '<div class="actions"><span class="chip gold">وحدة ١٢</span></div></div>' +
      '<div class="panel" style="border-color:rgba(216,183,120,.25);background:rgba(216,183,120,.05)">' +
      '<div style="padding:11px 14px;font-size:12.5px;color:var(--text-2);display:flex;gap:9px"><span>ⓘ</span><div>' +
      'فهم بالاحصاء من بيانات محلك + مطابقة تقريبية (مطابقة تقريبية) وقاموس لهجات — <b>مش موديل ذكاء اصطناعي متدرب</b>. كله بيتحسب جوه المتصفح — مفيش حاجة بتطلع من جهازك.</div></div></div>' +
      '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>اكتب طلبك</h2><div class="spacer"></div><span class="chip">عربي · إنجليزي · مختلط</span></div>' +
      '<div style="padding:14px">' +
      '<textarea id="nluIn" class="input" style="height:76px;padding:10px 12px;resize:vertical" placeholder="مثال: عايز 10 تلاف برسيل ومستعجل"></textarea>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">' +
      SAMPLES.map(function (s, i) { return '<button class="btn" data-sample="' + i + '" style="height:30px;font-size:12px;padding:0 10px">' + esc(s) + '</button>'; }).join('') +
      '</div></div></div>' +
      '<div id="nluOut"></div>';
  }

  function bind() {
    var inp = $('nluIn'), out = $('nluOut');
    if (!inp) return;
    var D = window.QD.load();
    var names = D.items.map(function (i) { return i.name; });
    var history = D.orders.slice(-40).map(function (o) { return o.item; });
    function run(text) {
      if (!text.trim()) { out.innerHTML = ''; return; }
      var det = detect(text);
      var scored = matchItems(text, names);
      var top = scored[0], second = scored[1];
      if (!top) {
        out.innerHTML = '<div class="panel" style="padding:16px"><b>مفيش صنف مطابق</b>' +
          '<div style="font-size:12.5px;color:var(--text-2);margin-top:6px;line-height:1.9">مفيش صنف في المخزن اسمه قريب من «' + esc(text) + '». ضيف الأصناف الأول من شاشة المخزون، أو اكتب اسم أقرب لاسم الصنف اللي عندك.</div></div>';
        return;
      }
      var conf = Math.round(top.score * 100);
      var accepted = top.score >= 0.7;
      var intent = det.intents[0];
      var fallback = !accepted;
      var alt = (fallback ? [scored[0], scored[1]] : [second]).filter(Boolean);

      var intentHtml = intent
        ? '<span class="tag ok" style="font-size:12px;height:24px">' + esc(intent.label) + '</span>' + intent.hits.map(function (h) { return '<span class="tag">«' + esc(h) + '»</span>'; }).join(' ')
        : '<span class="tag warn" style="font-size:12px;height:24px">نية غير محددة</span><span style="color:var(--muted);font-size:12px">هسألك تقصد إيه من تاريخ المحل بدل «مش فاهم»</span>';

      var numHtml = det.numbers.length
        ? det.numbers.map(function (n) { return '<span class="tag teal" style="font-size:12px;height:24px">' + esc(n.raw) + ' = ' + fmt(n.value) + '</span>'; }).join(' ')
        : '<span style="color:var(--dim);font-size:12px">مفيش رقم في الكلام</span>';

      var matchHtml = accepted
        ? '<div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap"><b style="font-size:15px">' + esc(top.name) + '</b>' +
          '<span class="tag ok">' + conf + '٪ تشابه</span>' + bar(top.score) + '</div>' +
          '<div style="color:var(--muted);font-size:12px;margin-top:6px">مطابق للكلمة «' + esc(top.token || det.normalized) + '» بعد التطبيع</div>'
        : '<div style="font-size:14px;margin-bottom:8px">مش متأكد 100٪ — تقصد كده؟</div>' +
          alt.map(function (c, i) {
            return '<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-top:1px solid var(--line)">' +
              '<b>' + esc(c.name) + '</b><span class="tag ' + (i === 0 ? 'warn' : '') + '">' + Math.round(c.score * 100) + '٪</span>' + bar(c.score) +
              '<span style="margin-right:auto;display:flex;gap:6px"><button class="btn" style="height:28px;font-size:11.5px" data-pick="' + esc(c.name) + '">أيوه</button>' +
              '<button class="btn" style="height:28px;font-size:11.5px" data-nope="1">لأ</button></span></div>';
          }).join('');

      out.innerHTML = '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>اللي فهمته</h2><div class="spacer"></div>' +
        '<span class="chip ' + (accepted ? 'teal' : 'gold') + '">' + (accepted ? 'مطابقة مؤكدة' : 'محتاج تأكيد بضغطة') + '</span></div>' +
        '<div style="padding:14px;display:grid;grid-template-columns:1fr 1fr;gap:16px">' +
        '<div><div class="mono" style="margin-bottom:8px">النية</div>' + intentHtml + '</div>' +
        '<div><div class="mono" style="margin-bottom:8px">الأرقام</div>' + numHtml + '</div>' +
        '</div>' +
        '<div style="padding:0 14px 14px"><div class="mono" style="margin-bottom:8px">الصنف</div>' + matchHtml + '</div>' +
        '<div style="padding:12px 14px;border-top:1px solid var(--line);color:var(--muted);font-size:11.5px">' +
        '<div class="mono" style="margin-bottom:6px">طريقة الفهم</div>' +
        'النص بعد التطبيع: <span class="mono" style="color:var(--text);letter-spacing:0">' + esc(det.normalized) + '</span>' +
        (top.token ? ' · أقرب كلمة: «' + esc(top.token) + '»' : '') +
        ' · أفضل تشابه: ' + conf + '٪ · العتبة: 70٪' +
        '</div></div>';
      Array.prototype.forEach.call(out.querySelectorAll('[data-pick]'), function (b) {
        b.onclick = function () { out.querySelector('.panel .chip').textContent = 'اتأكد: ' + b.getAttribute('data-pick'); out.querySelector('.panel .chip').className = 'chip teal'; };
      });
      Array.prototype.forEach.call(out.querySelectorAll('[data-nope]'), function (b) {
        b.onclick = function () {
          var nxt = scored.filter(function (s) { return s.score > 0.3; }).slice(0, 2);
          var txt = nxt.map(function (c) { return c.name; }).join(' ولا ');
          out.querySelector('.panel .chip').textContent = 'اختار من: ' + txt;
          out.querySelector('.panel .chip').className = 'chip gold';
        };
      });
    }
    inp.addEventListener('input', function () { run(inp.value); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-sample]'), function (b) {
      b.onclick = function () { inp.value = SAMPLES[Number(b.getAttribute('data-sample'))]; run(inp.value); };
    });
  }

  window.QNLU = { render: render, bind: bind, detect: detect, normalize: normalize, matchItems: matchItems, parseNumbers: parseNumbers };
})();
