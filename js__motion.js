/* QARAR — موشن جرافيك راقي مستوحى من تجربة منصات القرار:
   انتقال خطوات، اختيار كروت، نبض ملخص لحظي، عد أرقام KPI،
   تقدم مراحل، إعادة حساب، نجاح اعتماد خطة، تنبيهات متتابعة.
   transform/opacity بس، وبيتلغي كله مع تقليل الحركة. شوف DESIGN.md

   قواعد ضد التكرار/الستروب (MOTION-ONCE):
   - كل عنصر بيتحرك مرة واحدة في الشاشة اللي ظهر فيها: بنتتبع بصمة
     (نوع العنصر + عنوانه الثابت + ترتيبه بين اللي شبهه) لكل شاشة،
     فأي mutation أو re-render لنفس الشاشة ما يعيدش الدخول، حتى لو
     العناصر نفسها اتبدلت بعقد DOM جديدة. الرجوع لشاشة ظهرت قبل كده
     في نفس الجلسة ما يعيدش الأنيميشن برضه.
   - الدخول بيستنى العنصر يبان فعلًا (IntersectionObserver) بدل ما
     يتحرق بره الشاشة، وقبلها بيبقى q-enter-pending (مخفي) عشان ما
     يحصلش وميض ظهور ثم اختفاء ثم دخول.
   - عدّاد KPI: أول مرة بس من صفر (أو data-q-from). بعد كده بيبدأ من
     آخر قيمة اتعرضت لنفس المؤشر في نفس الشاشة، ولو القيمة ما اتغيرتش
     أو العنصر بره الشاشة أو تقليل الحركة شغال، النهائية بتتعرض فورًا.
   - نبض/فلاش/بوب متخنقة بحد أدنى بين كل مرة والتانية لنفس العنصر.

   ترقية MOTION-WORLD: إيقاع موحّد مضاعفات 45ms (كروت 45، مراحل/فحوص/
   Gantt ‏90، قواعد 90/180/270/360)، سبركلاين يترسم stroke-dashoffset
   مرة واحدة عند ظهوره، دلتا تدخل بعد رسم السبركلاين، فحوص الربط
   متتابعة بعلامة ✓ تنبض بعد صفها، Gantt يتبني شريطًا شريطًا وعلامة
   الطلب تظهر بعد امتلاء شريطها، هالة كل مرحلة أيزومتريك تنبض لحظة
   وصول نقطة التدفق لها (نقطة كل 1.2s على دورة 4.8s بسرعة ثابتة)،
   عدّادات كروت الدلتا ونجاح الربط من القيمة السابقة، واعتماد الخطة
   له علامة ✓ تترسم + كونفيتي هادي جدًا (10 نقط) مرة واحدة.
   الأنيميشن اللانهائي بيقف بره الشاشة/مع تبويب مخفي (q-paused).

   Hooks اختيارية للواجهة (مش مطلوبة عشان يشتغل):
   - data-q-screen="اسم ثابت" على #view أو أول عنصر جواه: هوية شاشة
     صريحة بدل الاستنتاج من الـ hash + أول عنوان.
   - data-q-key="مفتاح ثابت" على عنصر/كارت KPI: بصمة صريحة بدل العنوان.
   - data-q-motion="off" على عنصر أو أب له: إيقاف موشنه وموشن اللي جواه.
   - data-q-count="off" على .kpi .v: قيمة نهائية من غير عد.
   - data-q-value="1234.5" / data-q-from="100" على .kpi .v: هدف/بداية صريحة.
   - data-q-key على .kpi .v (اسم المؤشر): هوية عدّاد عالمية عبر الشاشات،
     فالعد بيكمل من آخر قيمة معروضة حتى لو المؤشر ظهر في شاشة تانية.
   - .q-spark-line بـ pathLength="100" جوه .q-spark: رسم السبركلاين.
   - data-q-key="verdict" على .q-verdict: دخول الحكم مرة واحدة بهوية ثابتة. */
(function () {
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  /* Wave5: Save-Data/2g = هدوء موشن كامل زي reduced-motion بالظبط:
     الحالة النهائية فورًا، بلا عدّ ولا دخول ولا مكتبات. النجاح/الخطأ
     بيبانوا كحالة ثابتة، فمفيش معلومة بتضيع مع إيقاف الحركة. */
  function saveDataMode() {
    var c = navigator.connection;
    return !!(c && (c.saveData || /^(slow-2g|2g)$/.test(c.effectiveType || '')));
  }
  var reduced = !!(mq && mq.matches) || saveDataMode();
  var BEAT = 45;    /* ms — وحدة الإيقاع الموحدة، نفس --q-beat في css__design.css */
  var STAGGER = BEAT * 2; /* 90ms — مراحل/فحوص/Gantt/أيزومتريك، نفس --q-stagger */
  var view = document.getElementById('view');

  /* ---------- أدوات صغيرة ---------- */
  function restart(el, cls) {
    el.classList.remove(cls);
    void el.getBoundingClientRect().width; /* reflow — شغال على SVG كمان عكس offsetWidth */
    el.classList.add(cls);
  }
  /* كلاس عابر: يتشال بعد ما يخلص عشان ما يفضلش animation-fill ماسك
     transform/opacity ويقتل hover أو يجمّد الحالة. مؤقّت لكل (عنصر،كلاس)
     عشان إعادة التشغيل ما تتقطعش بمؤقّت قديم. */
  function scheduleRemove(el, cls, ms) {
    el._qT = el._qT || {};
    clearTimeout(el._qT[cls]);
    el._qT[cls] = setTimeout(function () {
      el.classList.remove(cls);
      if (DELAYED[cls]) el.style.animationDelay = '';
    }, ms);
  }
  var DELAYED = { 'q-enter': 1, 'q-alert-in': 1, 'q-auto-in': 1, 'q-delta-in': 1,
                  'q-spark-draw': 1, 'q-flash': 1, 'q-tick-up': 1, 'q-tick-down': 1 };
  function pulseClass(el, cls, ms, delay) {
    if (delay) el.style.animationDelay = delay + 'ms';
    restart(el, cls);
    scheduleRemove(el, cls, ms);
  }
  /* كلاسات الدخول (q-enter/q-auto-in/...) بتتشال بمؤقّت scheduleRemove بس،
     مش بـ animationend: أنيميشن العنصر نفسه بيخلص قبل أنيميشن ولاده
     المتتابعة (حكم/خطوة/علامة فحص) وشيل الكلاس بدري بيقطعهم فجأة.
     اللي بيتنضف هنا هو النبضات القصيرة اللي مالهاش ولاد. */
  var TRANSIENT = ['q-pop', 'q-pulse', 'q-flash', 'q-approved', 'q-tick-up', 'q-tick-down'];
  document.addEventListener('animationend', function (ev) {
    var t = ev.target;
    if (!t || !t.classList) return;
    if (ev.pseudoElement) {
      if (ev.pseudoElement === '::before') t.classList.remove('q-recalc');
      return;
    }
    for (var i = 0; i < TRANSIENT.length; i++) {
      if (t.classList.contains(TRANSIENT[i])) {
        t.classList.remove(TRANSIENT[i]);
        if (DELAYED[TRANSIENT[i]]) t.style.animationDelay = '';
      }
    }
  }, true);

  function motionOff(el) {
    for (var n = el; n && n.getAttribute; n = n.parentElement) {
      if (n.getAttribute('data-q-motion') === 'off') return true;
    }
    return false;
  }
  function inViewport(el) {
    var r = el.getBoundingClientRect();
    if (!r.width && !r.height) return false;
    return r.bottom > 0 && r.top < window.innerHeight && r.right > 0 && r.left < window.innerWidth;
  }
  /* نص ثابت للبصمة: من غير أرقام (القيم بتتغير) ومسافات موحّدة */
  function normText(s) {
    return (s || '').replace(/[\d٠-٩۰-۹]/g, '').replace(/\s+/g, ' ').trim().slice(0, 48);
  }
  function labelOf(el, useText) {
    var key = el.getAttribute && el.getAttribute('data-q-key');
    if (key) return 'key:' + key;
    if (!useText && el.querySelector) {
      var sels = ['.panel-head h2', '.panel-head h3', 'h1', 'h2', 'h3', 'h4', '.k .mono', 'strong', 'b', 'small'];
      for (var i = 0; i < sels.length; i++) {
        var hit = el.querySelector(sels[i]);
        var t = hit ? normText(hit.textContent) : '';
        if (t.length >= 2) return t;
      }
    }
    var own = normText(el.textContent);
    if (own) return own;
    return el.parentElement ? normText(el.parentElement.textContent) : '';
  }

  /* ---------- هوية الشاشة + بصمات ظهرت ---------- */
  var screens = {}, screenOrder = [];
  function screenKey() {
    if (!view) return 'none';
    var explicit = view.getAttribute('data-q-screen');
    if (!explicit) {
      var child = view.querySelector('[data-q-screen]');
      if (child) explicit = child.getAttribute('data-q-screen');
    }
    if (explicit) return 's:' + explicit;
    var h = view.querySelector('h1,h2');
    return 'h:' + (window.location.hash || '') + '|' + (h ? normText(h.textContent) : '');
  }
  function seenSetFor(key) {
    if (!screens[key]) {
      screens[key] = {};
      screenOrder.push(key);
      if (screenOrder.length > 60) { /* حد للذاكرة: انسَ أقدم الشاشات */
        var drop = screenOrder.splice(0, 20);
        for (var i = 0; i < drop.length; i++) delete screens[drop[i]];
      }
    }
    return screens[key];
  }

  /* ---------- دخول مرة واحدة عند الظهور ---------- */
  var pending = []; /* {el, cls, delay, onStart} */
  var enterIO = null;
  if ('IntersectionObserver' in window) {
    try {
      enterIO = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          if (entries[i].isIntersecting) startEnter(entries[i].target);
        }
      }, { threshold: 0, rootMargin: '0px 0px 60px 0px' });
    } catch (e) { enterIO = null; }
  }
  function pendingEntry(el) {
    for (var i = 0; i < pending.length; i++) if (pending[i].el === el) return pending[i];
    return null;
  }
  function startEnter(el) {
    var entry = pendingEntry(el);
    if (entry) pending.splice(pending.indexOf(entry), 1);
    if (enterIO) enterIO.unobserve(el);
    el.classList.remove('q-enter-pending');
    if (reduced || motionOff(el)) {
      el.style.animationDelay = '';
      if (el.classList.contains('q-stage')) el.classList.add('q-stage-on', 'q-noanim');
      return;
    }
    var cls = entry ? entry.cls : (el.dataset.qEnterCls || 'q-enter');
    var delay = entry ? entry.delay : 0;
    if (entry && entry.onStart) entry.onStart();
    el.style.animationDelay = delay + 'ms';
    pulseClass(el, cls, (entry && entry.dur) || delay + 700);
  }
  function queueEnter(el, cls, delay, onStart, dur) {
    if (el.classList.contains(cls)) { /* جاي بالكلاس من الواجهة: بيتحرك أصلًا، نضّف بس */
      scheduleRemove(el, cls, dur || delay + 700);
      if (onStart) onStart();
      return;
    }
    el.dataset.qEnterCls = cls;
    el.classList.add('q-enter-pending'); /* مخفي لحد ما يبان: مفيش وميض */
    pending.push({ el: el, cls: cls, delay: delay, onStart: onStart, dur: dur });
    if (enterIO) enterIO.observe(el);
    else startEnter(el);
  }
  function prunePending() {
    for (var i = pending.length - 1; i >= 0; i--) {
      if (!pending[i].el.isConnected) {
        if (enterIO) enterIO.unobserve(pending[i].el);
        pending[i].el.classList.remove('q-enter-pending');
        pending.splice(i, 1);
      }
    }
  }

  /* ---------- أنيميشن لانهائي: وقفة بره الشاشة/تبويب مخفي (q-paused) ----------
     الأيزومتريك (تدفق/دخان/هالات/عربية) ونقطة «حي» dh-live: IntersectionObserver
     بيضيف q-paused (وq-iso-off للأيزو توافقًا) بره الشاشة ويشيلها عند الرجوع،
     فمفيش شغل GPU/بطارية على حاجة مش باينة، والحالة بتتجمد وتكمل من مكانها. */
  var loopIO = null, loopWatched = [], isoCalmDone = false;
  /* تهدئة الأيزومتريك عشان ما يزاحمش الحكم: الحلقات (دخان/عربية/هالات/سير)
     بتشرح التدفق أول مرة بس (~9 ثواني)، وبعدها q-iso-calm بيوقفها في
     css__design.css ويفضل نقطة تدفق واحدة بطيئة. أي إعادة رسم بعد كده
     بتبدأ هادية على طول بدل ما تعيد المنافسة مع الحكم كل مرة. */
  function calmIso(el) {
    if (!el.classList.contains('q-iso-wrap')) return;
    if (reduced || isoCalmDone) {
      isoCalmDone = true;
      el.classList.add('q-iso-calm');
      return;
    }
    el._qCalmT = setTimeout(function () {
      isoCalmDone = true;
      if (el.isConnected) el.classList.add('q-iso-calm');
    }, 9000);
  }
  function setPaused(el, paused) {
    el.classList.toggle('q-paused', paused);
    if (el.classList.contains('q-iso-wrap')) el.classList.toggle('q-iso-off', paused);
  }
  if ('IntersectionObserver' in window) {
    try {
      loopIO = new IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i++) {
          setPaused(entries[i].target, reduced || document.hidden || !entries[i].isIntersecting);
        }
      }, { threshold: 0 });
    } catch (e) { loopIO = null; }
  }
  function watchLoops() {
    if (!view) return;
    for (var w = loopWatched.length - 1; w >= 0; w--) {
      if (!loopWatched[w].isConnected) {
        if (loopIO) loopIO.unobserve(loopWatched[w]);
        loopWatched.splice(w, 1);
      }
    }
    var wraps = view.querySelectorAll('.q-iso-wrap, .dh-live, .q4-skeleton, .q-skeleton, .q-motion-lottie, [data-q-loop]');
    for (var i = 0; i < wraps.length; i++) {
      if (wraps[i].dataset.qLoopWatched) continue;
      wraps[i].dataset.qLoopWatched = '1';
      setPaused(wraps[i], reduced || document.hidden || !inViewport(wraps[i]));
      if (loopIO) loopIO.observe(wraps[i]);
      loopWatched.push(wraps[i]);
      calmIso(wraps[i]);
    }
  }
  document.addEventListener('visibilitychange', function () {
    /* Wave5: كلاس واحد بيوقف أي أنيميشن لانهائي والتبويب مخفي (CSS) */
    if (document.documentElement && document.documentElement.classList) document.documentElement.classList.toggle('q5-tab-hidden', !!document.hidden);
    if (document.hidden) { /* العدّ يقف على النهائية الحقيقية، مش قيمة وسيطة */
      var countingNow = activeCounts.slice();
      for (var ci = 0; ci < countingNow.length; ci++) cancelCount(countingNow[ci].el, true);
    }
    for (var i = 0; i < loopWatched.length; i++) {
      if (loopWatched[i].isConnected) {
        setPaused(loopWatched[i], reduced || document.hidden || !inViewport(loopWatched[i]));
      }
    }
  });

  /* ---------- عدّاد KPI: من آخر قيمة معروضة، مش من صفر كل مرة ---------- */
  var kpiPrev = {}, kpiOrder = [], activeCounts = [], kpiLastAt = {};
  function rememberKpi(key, value) {
    if (!(key in kpiPrev)) {
      kpiOrder.push(key);
      if (kpiOrder.length > 400) {
        var drop = kpiOrder.splice(0, 100);
        for (var i = 0; i < drop.length; i++) delete kpiPrev[drop[i]];
      }
    }
    kpiPrev[key] = value;
  }
  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
  function parseCount(el) {
    var node = null, m = null;
    for (var i = 0; i < el.childNodes.length; i++) {
      var n = el.childNodes[i];
      if (n.nodeType !== 3) continue; /* عقدة نص بس: ما نهدّش <small> الوحدة */
      m = n.nodeValue.match(/-?[\d٠-٩][\d٠-٩,٬]*(?:[.٫][\d٠-٩]+)?/);
      if (m) { node = n; break; }
    }
    if (!node) return null;
    var raw = m[0].replace(/[,٬]+$/, '');
    var norm = raw.replace(/[٠-٩]/g, function (d) { return AR_DIGITS.indexOf(d); })
                  .replace(/[,٬]/g, '').replace('٫', '.');
    var target = parseFloat(norm);
    if (!isFinite(target)) return null;
    var at = node.nodeValue.indexOf(m[0]);
    /* كسر زي 3/6 أو 5/6: عد أول رقم بس شكله غلط، سيبه نهائي */
    if (/^\s*\//.test(node.nodeValue.slice(at + raw.length))) return null;
    return {
      node: node, rawNode: node.nodeValue,
      prefix: node.nodeValue.slice(0, at),
      suffix: node.nodeValue.slice(at + raw.length),
      target: target,
      dec: (norm.split('.')[1] || '').length,
      decSep: raw.indexOf('٫') > -1 ? '٫' : '.',
      grouped: /[,٬]/.test(raw),
      groupSep: raw.indexOf('٬') > -1 ? '٬' : ',',
      arabic: /[٠-٩]/.test(raw)
    };
  }
  function fmtCount(v, p) {
    var s = Math.abs(v).toFixed(p.dec).split('.');
    if (p.grouped) s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, p.groupSep);
    var out = s[0] + (p.dec ? p.decSep + s[1] : '');
    if (p.arabic) out = out.replace(/\d/g, function (d) { return AR_DIGITS[d]; });
    return (v < 0 ? '-' : '') + out;
  }
  /* Wave5: حجز عرض الرقم الأطول (بداية/نهاية) بـch لعناصر inline،
     فالوحدة/النص اللي بعد الرقم ما يقفزش أثناء العدّ عبر خانة عشرية.
     العنصر block أصلًا بعرض الكارت فلا حاجة ولا مخاطرة تخطيط. */
  function reserveCountWidth(el, textA, textB) {
    try {
      if (!el.style || !window.getComputedStyle) return;
      var d = window.getComputedStyle(el).display;
      if (d !== 'inline' && d !== 'inline-block') return;
      var len = Math.min(18, Math.max(String(textA || '').length, String(textB || '').length));
      if (len > 1) {
        el.style.display = 'inline-block';
        el.style.minWidth = len + 'ch';
        el.style.fontVariantNumeric = 'tabular-nums';
      }
    } catch (e) { /* العرض الطبيعي يكفي */ }
  }
  function cancelCount(el, restoreFinal) {
    for (var i = activeCounts.length - 1; i >= 0; i--) {
      if (activeCounts[i].el !== el) continue;
      var c = activeCounts[i];
      c.cancelled = true;
      if (c.raf) cancelAnimationFrame(c.raf);
      if (restoreFinal && c.node.isConnected) c.node.nodeValue = c.rawNode;
      if (restoreFinal) rememberKpi(c.key, c.target);
      activeCounts.splice(i, 1);
    }
  }
  function countKpi(el, key) {
    var p = parseCount(el);
    if (!p) return;
    /* عد جاري على نفس عقدة النص: النص الحالي قيمة وسيطة منّا، مش هدف جديد.
       لو الواجهة بدّلت العقدة فعلًا، نلغي القديم ونكمل من آخر قيمة معروضة. */
    for (var a = 0; a < activeCounts.length; a++) {
      if (activeCounts[a].el !== el) continue;
      if (activeCounts[a].node === p.node) return;
      cancelCount(el, false);
      break;
    }
    var explicit = parseFloat(el.getAttribute('data-q-value'));
    var target = isFinite(explicit) ? explicit : p.target;
    if (!isFinite(target) || Math.abs(target) > 1e12) return;
    if (!el.getAttribute('aria-label') || el.dataset.qAria) {
      el.setAttribute('aria-label', el.textContent.trim()); /* القارئ يسمع النهائية مش العد */
      el.dataset.qAria = '1';
    }
    var prev = (key in kpiPrev) ? kpiPrev[key] : null;
    /* نهائية فورًا: تقليل حركة / إيقاف صريح / بره الشاشة / تبويب مخفي /
       نفس القيمة اللي اتعرضت قبل كده (إعادة رسم من غير تغيير) */
    if (reduced || motionOff(el) || el.getAttribute('data-q-count') === 'off' ||
        document.hidden || !inViewport(el) ||
        (prev !== null && Math.abs(prev - target) < 1e-9) ||
        (prev !== null && Date.now() - (kpiLastAt[key] || 0) < 900)) { /* تحديثات متقاربة: نهائية فورًا */
      cancelCount(el, false);
      if (p.node.nodeValue !== p.rawNode) p.node.nodeValue = p.rawNode;
      rememberKpi(key, target);
      return;
    }
    var fromAttr = parseFloat(el.getAttribute('data-q-from'));
    var start = prev !== null ? prev : (isFinite(fromAttr) ? fromAttr : 0);
    if (start === target) { rememberKpi(key, target); return; }
    cancelCount(el, false);
    reserveCountWidth(el, p.prefix + fmtCount(start, p) + p.suffix, p.rawNode);
    kpiLastAt[key] = Date.now();
    /* نبضة اتجاه صغيرة مع العد: طالع لفوق/نازل لتحت، من غير لون صارخ */
    pulseClass(el, target > start ? 'q-tick-up' : 'q-tick-down', 480);
    var dur = prev === null ? 300 : 240; /* تحديث أقصر من أول ظهور */
    var c = { el: el, node: p.node, rawNode: p.rawNode, target: target, key: key, raf: 0, cancelled: false };
    activeCounts.push(c);
    /* قيمة البداية فورًا قبل أي رسم: مفيش وميض نهائية ثم قفزة لصفر/سابق.
       وبنكتب في عقدة النص نفسها (characterData) فما نولّعش MutationObserver. */
    p.node.nodeValue = p.prefix + fmtCount(start, p) + p.suffix;
    rememberKpi(key, start);
    var t0 = null;
    function frame(t) {
      if (c.cancelled) return;
      if (!el.isConnected) { cancelCount(el, false); return; } /* اتبدل بـ re-render: الجديد يكمل من آخر معروضة */
      if (t0 === null) t0 = t;
      var q = Math.min(1, (t - t0) / dur);
      var e = 1 - Math.pow(1 - q, 4); /* easeOutQuart: انطلاقة سريعة واستقرار ناعم على النهائية */
      var val = start + (target - start) * e;
      rememberKpi(key, val);
      p.node.nodeValue = p.prefix + fmtCount(val, p) + p.suffix;
      if (q < 1) c.raf = requestAnimationFrame(frame);
      else {
        p.node.nodeValue = p.rawNode; /* النص الأصلي بالحرف */
        rememberKpi(key, target);
        cancelCount(el, false);
      }
    }
    c.raf = requestAnimationFrame(frame);
  }

  /* ---------- مسح الشاشة: الجديد بس هو اللي يتحرك ----------
     Timeline ذهني واحد لكل شاشة (مبدأ Remotion/GSAP من غير مكتبات):
     بداية = هيكل/كروت (0–180ms)، ذروة = مراحل/فحوص/Gantt/سبركلاين
     (180–540ms)، استقرار = دلتا/نجاح/مفتاح Gantt (270–720ms).
     كل التأخيرات مضاعفات BEAT=45ms فالإيقاع موحّد مهما اختلفت المجموعة،
     والدخول دايمًا من مكان العنصر نفسه (استمرارية مكانية: إزاحة صغيرة
     من اتجاه القراءة/من تحت + scale خفيف، مفيش قفز من بره الشاشة). */
  var GROUPS = [
    { name: 'card',      sel: '.kpi, .panel, .mod, .decision-hero', cls: 'q-enter',      step: BEAT,    cap: 24 },
    { name: 'deltacard', sel: '.q-kpi-delta>div',                    cls: 'q-enter',      step: BEAT,    base: BEAT * 2, cap: 8 },
    { name: 'spark',     sel: '.q-spark',                            cls: 'q-spark-draw', step: STAGGER, base: BEAT * 4, cap: 8,  text: true, dur: 1000 },
    { name: 'delta',     sel: '.q-delta',                            cls: 'q-delta-in',   step: BEAT,    base: BEAT * 8, cap: 12, text: true, dur: 520 },
    { name: 'stage',     sel: '.q-stage',                            cls: 'q-enter',      step: STAGGER, stage: true },
    { name: 'iso',       sel: '.q-iso-block',                        cls: null,           step: STAGGER, iso: true },
    { name: 'module',    sel: '.q-module',                           cls: 'q-enter',      step: BEAT,    base: BEAT * 4, cap: 24 },
    { name: 'phases',    sel: '.q-phases span',                      cls: 'q-enter',      step: BEAT,    base: BEAT * 3, cap: 8,  text: true },
    { name: 'success',   sel: '.q-success',                          cls: 'q-enter',      step: BEAT,    base: BEAT * 6, cap: 4 },
    { name: 'alert',     sel: '.q-alert-row',                        cls: 'q-alert-in',   step: STAGGER, base: STAGGER,   cap: 12, text: true },
    /* بطاقات سطور الشراء: بصمتها data-q-key فيها الصنف والكمية والقادم،
       فتتحرك أول ظهور أو لما القرار يتغير فعلًا، وتسكت في إعادة الرسم */
    { name: 'buycard',   sel: '.q-buy-card',                         cls: 'q-enter',      step: STAGGER, base: BEAT * 2, cap: 12, text: true },
    { name: 'chain',     sel: '.dh-chain > *',                       cls: 'q-enter',      step: STAGGER, base: BEAT * 4, cap: 12, text: true },
    { name: 'checks',    sel: '.q-checks li',                        cls: 'q-enter',      step: STAGGER, base: STAGGER,   cap: 12, text: true },
    { name: 'ganttmeta', sel: '.q-gantt-legend, .q-gantt-axis',      cls: 'q-enter',      step: STAGGER, base: BEAT * 12, cap: 4, text: true },
    /* صفوف الربط/الفحص وشرائط Gantt والتشغيلات: أنيميشنها مربوط بـ q-auto-in
       في CSS وبيبدأ عند ظهورها فعلًا (مش عند الإدراج وهي بره الشاشة)،
       وq-noanim بيكتمه تمامًا عند إعادة الرسم. */
    { name: 'auto',      sel: '.q-run, .q-connect-row, .q-check-row, .q-bind, .q-gantt-bar',
      cls: 'q-auto-in', auto: true, cap: 24, text: true, dur: 1050 }
  ];
  function animateView() {
    if (!view) return;
    watchLoops();
    prunePending();
    var sKey = screenKey();
    var seen = seenSetFor(sKey);
    for (var g = 0; g < GROUPS.length; g++) {
      var grp = GROUPS[g];
      var els = view.querySelectorAll(grp.sel);
      var occ = {}, fresh = 0, seqBoxes = [];
      for (var i = 0; i < els.length; i++) {
        var el = els[i];
        var label = labelOf(el, grp.text);
        var base = grp.name + '|' + label;
        occ[base] = (occ[base] || 0) + 1;
        var sig = label.indexOf('key:') === 0 ? base : base + '|' + occ[base];
        var isNew = !seen[sig] && !el.dataset.qMotionSeen;
        var off = reduced || motionOff(el);
        var delay = 0;
        /* المرحلة/الأيزو: --q-d بالترتيب المطلق عشان يفضلوا متزامنين 90ms،
           وهالة المرحلة على --q-flow-d = لحظة وصول نقطة التدفق لها
           (دورة 4.8s على 4 مسافات = 1.2s لكل مرحلة، سرعة ثابتة) */
        if (grp.stage || grp.iso) {
          delay = Math.min(i, 8) * STAGGER;
          el.style.setProperty('--q-d', delay + 'ms');
          if (grp.iso) el.style.setProperty('--q-flow-d', (i * 1200) + 'ms');
        }
        if (grp.auto) {
          /* تسلسل واحد جوه الحاوية: صفوف الربط ثم الفحص في .q-connect
             بيكملوا بعض، وشرائط Gantt بتتبني شريطًا شريطًا بترتيبها */
          var box = (el.closest && el.closest('.q-gantt, .q-connect, .q-binds')) || el.parentElement;
          var seq = 0, found = false;
          for (var b = 0; b < seqBoxes.length; b++) {
            if (seqBoxes[b].box === box) { seq = seqBoxes[b].n++; found = true; break; }
          }
          if (!found) seqBoxes.push({ box: box, n: 1 });
          delay = Math.min(seq, 8) * STAGGER;
          el.style.setProperty('--q-d', delay + 'ms');
        }
        var ganttRow = (grp.auto && el.classList.contains('q-gantt-bar') && el.closest)
          ? el.closest('.q-gantt-row') : null;
        if (ganttRow) ganttRow.style.setProperty('--q-d', delay + 'ms');
        if (grp.stage && !el.classList.contains('q-enter-pending')) el.classList.add('q-stage-on');
        if (!isNew) {
          /* ظهر قبل كده في الشاشة دي: ساكت تمامًا مهما اتبدلت العقد */
          if (grp.auto || grp.stage || grp.iso || grp.name === 'spark' || grp.name === 'delta') {
            el.classList.add('q-noanim');
          }
          if (ganttRow) ganttRow.classList.add('q-noanim');
          if (el.classList.contains('q-enter-pending') && !pendingEntry(el)) {
            /* عقدة كانت مستنية الظهور واتشالت ورجعت: كمّل انتظارها */
            pending.push({ el: el, cls: el.dataset.qEnterCls || 'q-enter', delay: 0, onStart: null });
            if (enterIO) enterIO.observe(el); else startEnter(el);
          }
          continue;
        }
        seen[sig] = 1;
        el.dataset.qMotionSeen = '1';
        fresh++;
        if (off || (grp.cap && fresh > grp.cap)) {
          if (grp.auto || grp.stage || grp.iso || grp.name === 'spark' || grp.name === 'delta') {
            el.classList.add('q-noanim');
          }
          if (ganttRow) ganttRow.classList.add('q-noanim');
          continue;
        }
        if (grp.iso) {
          el.classList.remove('q-noanim');
          restart(el, 'q-iso-block');
        } else if (grp.auto) {
          el.classList.remove('q-noanim');
          if (ganttRow) ganttRow.classList.remove('q-noanim');
          queueEnter(el, grp.cls, delay, null, delay + grp.dur);
        } else if (grp.stage) {
          /* شريط التقدم يبدأ بعد دخول المرحلة بـ 120ms، مش وهي بره الشاشة
             ولا بتأخير مضاعف: --q-d بيتصفر نسبيًا لحظة بدء الدخول */
          el.classList.remove('q-stage-on');
          (function (stageEl, d) {
            queueEnter(stageEl, grp.cls, d, function () {
              stageEl.style.setProperty('--q-d', '120ms');
              setTimeout(function () { stageEl.classList.add('q-stage-on'); }, d + 60);
            }, d + 900);
          })(el, delay);
        } else {
          delay = (grp.base || 0) + Math.min(fresh - 1, 8) * grp.step;
          /* السبركلاين/الدلتا: --q-d بيقود أنيميشن الولاد (خط الرسم) */
          if (grp.name === 'spark' || grp.name === 'delta') el.style.setProperty('--q-d', delay + 'ms');
          queueEnter(el, grp.cls, delay, null, delay + (grp.dur || 720));
        }
      }
    }
    /* عدّادات: KPI + كروت الدلتا + أرقام نجاح الربط. data-q-key على القيمة
       هوية عالمية عبر الشاشات (يكمل من آخر معروضة)، وغير كده مفتاح ثابت
       بالشاشة + عنوان المؤشر فإعادة الرسم تلاقي قيمتها السابقة. */
    var vals = view.querySelectorAll('.kpi .v, .q-kpi-delta>div>b, .q-success strong, .q-vm .v');
    var kOcc = {};
    for (var v = 0; v < vals.length; v++) {
      var explicitKey = vals[v].getAttribute('data-q-key');
      if (explicitKey) { countKpi(vals[v], 'kpi|key:' + explicitKey); continue; }
      var labEl = vals[v].parentElement;
      while (labEl && !(labEl.classList &&
             (labEl.classList.contains('kpi') || labEl.classList.contains('q-kpi-delta') ||
              labEl.classList.contains('q-success')))) labEl = labEl.parentElement;
      /* كارت الدلتا: العنوان في <small> جوه نفس الـ div، ونجاح الربط: نص الخلية */
      var labelHost = (labEl && labEl.classList.contains('q-kpi-delta'))
        ? vals[v].parentElement : (labEl || vals[v].parentElement || vals[v]);
      var kLabel = labelOf(labelHost, false);
      var kBase = sKey + '|kpi|' + kLabel;
      kOcc[kBase] = (kOcc[kBase] || 0) + 1;
      countKpi(vals[v], kLabel.indexOf('key:') === 0 ? kBase : kBase + '|' + kOcc[kBase]);
    }
    if (typeof wave4Scan === 'function') wave4Scan();
  }

  if (view) {
    var RELEVANT = '.kpi,.panel,.mod,.decision-hero,.q-stage,.q-iso-block,.q-iso-wrap,' +
                   '.q-module,.q-alert-row,.dh-chain,.q-run,.q-connect-row,.q-check-row,.q-bind,.q-gantt-bar,' +
                   '.q-kpi-delta,.q-delta,.q-spark,.q-success,.q-phases,.q-checks,.q-gantt,.dh-live,.q-verdict,.q-buy-card,.q-vm,' +
                   '#posTot,#posCart,#posBarTot,.q4-skeleton,[data-q-progress],[role="progressbar"],' +
                   '[data-q-success="1"],[data-q-error="1"]';
    var scheduled = false;
    function scheduleAnimate() {
      if (scheduled) return; /* تجميع كل mutations الفريم في مسحة واحدة */
      scheduled = true;
      var run = function () { scheduled = false; animateView(); };
      if (window.requestAnimationFrame) requestAnimationFrame(run); /* قبل الرسم: مفيش وميض */
      else setTimeout(run, 16);
    }
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var t = muts[i].target;
        /* إجمالي/سلة الكاشير: innerHTML/textContent في مكانها */
        if (t && t.nodeType === 1 && t.closest &&
            t.closest('#posTot,#posBarTot,#posCart,#posLines')) { scheduleAnimate(); return; }
        if (muts[i].type === 'characterData') {
          var ours = false;
          for (var c = 0; c < activeCounts.length; c++) if (activeCounts[c].node === t) ours = true;
          if (!ours && t.parentElement && t.parentElement.closest && t.parentElement.closest('.kpi .v, .q-kpi-delta b, .q-success strong')) {
            scheduleAnimate();
            return;
          }
          continue;
        }
        /* قيمة KPI اتكتبت في مكانها (textContent) من غير تبديل الكارت */
        if (t && t.nodeType === 1 && t.closest && t.closest('.kpi .v, .q-kpi-delta b, .q-success strong')) { scheduleAnimate(); return; }
        var added = muts[i].addedNodes;
        for (var a = 0; a < added.length; a++) {
          var n = added[a];
          if (n.nodeType !== 1) continue;
          try {
            if ((n.matches && n.matches(RELEVANT)) || (n.querySelector && n.querySelector(RELEVANT))) {
              scheduleAnimate();
              return;
            }
          } catch (e) { scheduleAnimate(); return; }
        }
      }
    }).observe(view, { childList: true, subtree: true, characterData: true });
    animateView();
  }

  /* ---------- إعداد المحل: انتقال خطوة عند تغيّرها بس + نبض المتغير بس ---------- */
  var lastSummary = [], lastPulseAt = [], lastStepSig = null;
  function processSetup(host) {
    var sum = host.querySelector('#sLiveSummary');
    if (sum) {
      var cells = sum.children, now = [], t = Date.now();
      for (var i = 0; i < cells.length; i++) {
        now.push(cells[i].textContent);
        if (lastSummary.length && lastSummary[i] !== now[i] && !reduced && !motionOff(cells[i]) &&
            t - (lastPulseAt[i] || 0) >= 700) { /* حد أدنى بين نبضتين لنفس الخلية */
          lastPulseAt[i] = t;
          pulseClass(cells[i], 'q-pulse', 450);
        }
      }
      lastSummary = now; /* التتبع شغال حتى مع تقليل الحركة عشان ما يتعادش بعدين */
    }
    var panel = host.querySelector('.panel');
    if (panel) {
      var sig = labelOf(panel, false) + '|' + normText(panel.textContent).slice(0, 24);
      if (sig !== lastStepSig) { /* خطوة جديدة فعلًا، مش re-render لنفس الخطوة */
        lastStepSig = sig;
        if (!reduced && !motionOff(panel)) pulseClass(panel, 'q-step-in', 780);
      }
    }
  }
  function watchSetup() {
    var host = document.getElementById('setupHost');
    if (!host) { lastSummary = []; lastPulseAt = []; lastStepSig = null; return; }
    if (host.dataset.qMotion) return;
    host.dataset.qMotion = '1';
    new MutationObserver(function () { processSetup(host); })
      .observe(host, { childList: true, subtree: true });
    processSetup(host);
  }
  watchSetup();
  new MutationObserver(watchSetup).observe(document.body, { childList: true });

  /* ---------- اختيار كروت + نجاح اعتماد: feedback فوري بس مش ستروب ---------- */
  var lastApproveAt = 0;
  function celebrate(anchor) {
    /* نجاح اعتماد: علامة ✓ تترسم (stroke-dashoffset) جوه شارة خضرا تنبض
       بلا overshoot، وبتختفي في أقل من ثانية.
       الطبقة fixed على مكان الزرار فبتعيش حتى لو الشاشة اتعاد رسمها بعد
       الاعتماد، وبتتشال من الـ DOM بعد ما تخلص. مفيش صوت ولا وميض. */
    if (reduced || !document.body || !anchor) return;
    var r = anchor.getBoundingClientRect();
    if (!r.width && !r.height) return;
    var box = document.createElement('div');
    box.className = 'q-celebrate';
    box.setAttribute('aria-hidden', 'true');
    box.style.left = (r.left + r.width / 2) + 'px';
    box.style.top = (r.top + r.height / 2) + 'px';
    /* Wave5 semantic-first: علامة صح واحدة بتترسم مرة واحدة عند نجاح
       حقيقي مؤكد — بلا كونفيتي/جسيمات/توهج. اللون teal قرار فقط. */
    box.innerHTML = '<span class="q-celebrate-badge"><svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path pathLength="100" d="M4.5 12.8 L9.6 17.8 L19.5 6.2"/></svg></span>';
    document.body.appendChild(box);
    setTimeout(function () { if (box.parentNode) box.parentNode.removeChild(box); }, 640);
  }
  document.addEventListener('click', function (ev) {
    if (reduced || !ev.target.closest) return;
    var card = ev.target.closest('.q-problem, .q-module, .chip, .mod');
    if (card && !motionOff(card) &&
        !card.classList.contains('q-enter') && !card.classList.contains('q-enter-pending')) {
      var t = Date.now();
      if (t - (+card.dataset.qPopAt || 0) >= 400) {
        card.dataset.qPopAt = t;
        pulseClass(card, 'q-pop', 460);
      }
    }
  }, true);
  /* الاحتفال على إشارة نجاح حقيقية من brainmath بعد تسجيل الاعتماد، مش على الدوسة:
     لو البوابة رفضت (كاش غير مؤكد/إعدادات اتغيرت) مفيش احتفال كاذب */
  document.addEventListener('qarar:approved', function () {
    if (reduced) return;
    var t2 = Date.now();
    if (t2 - lastApproveAt < 1600) return;
    lastApproveAt = t2;
    var cands = ['qVerdictApprove', 'bmApprove'].map(function (id) { return document.getElementById(id); })
      .filter(function (b) { return b && b.isConnected; });
    var btn = cands.filter(function (b) { return inViewport(b); })[0] || cands[0];
    if (btn && btn.isConnected) { pulseClass(btn, 'q-approved', 620); celebrate(btn); }
  });

  /* ---------- إعادة حساب عند تحريك الأوزان: مسحة + وميض، مرة كل ثانية بالكتير ---------- */
  var recalcTimer = null, lastRecalcAt = 0;
  document.addEventListener('input', function (ev) {
    if (reduced || !ev.target.closest || !ev.target.closest('.q-weights')) return;
    clearTimeout(recalcTimer);
    recalcTimer = setTimeout(function () {
      if (!view || reduced) return;
      var t = Date.now();
      if (t - lastRecalcAt < 1000) return; /* سحب مستمر للسلايدر ما يبقاش فلاش متتابع */
      lastRecalcAt = t;
      var panels = view.querySelectorAll('.panel');
      for (var i = 0; i < panels.length; i++) {
        if (motionOff(panels[i])) continue;
        if (panels[i].querySelector('.q-weights') || panels[i].textContent.indexOf('خطة الشراء') > -1) {
          pulseClass(panels[i], 'q-recalc', 820);
        }
      }
      var nums = view.querySelectorAll('.kpi .v, .q-compose b');
      for (var n = 0; n < nums.length && n < 16; n++) {
        /* وميض الأرقام متتابع على نفس إيقاع BEAT بدل ما يولع كله مرة واحدة */
        if (!motionOff(nums[n])) pulseClass(nums[n], 'q-flash', 520 + Math.min(n, 8) * BEAT, Math.min(n, 8) * BEAT);
      }
    }, 180);
  }, true);

  /* ================= Wave 4: نظام موشن واحد (عقد q4) =================
     طبقة فوق محرك MOTION-ONCE اللي فوق، مش محرك تاني: دخول الشاشات/
     الكروت وعدّادات KPI والسبركلاين وGantt ومراحل السولفر شغالة أصلًا
     مرة واحدة عند الظهور ومن القيمة السابقة. Wave4 بتضيف اللي ناقص:
     مؤشر bottom-nav منزلق، ضغط أزرار، dialog/menu/toast، نبضة إجمالي
     الكاشير عند تغيّره فعلًا، تقدم صادق من aria، وAPI عام للشاشات.
     transform/opacity بس، من غير bounce، وكل مراقبة ضيقة ومخنوقة.

     API عام (window.QMotion — emptyState بتاعة المحولات بتفضل زي ما هي):
       QMotion.enter(el, {key})        دخول مرة واحدة لكل عنصر/مفتاح route
       QMotion.stagger(box, {key,cap}) دخول متتابع لولاد الحاوية (حد 12)
       QMotion.count(el, to, {from,decimals,grouped,prefix,suffix,key})
                                       عدّ من السابق/‏from للهدف الحقيقي؛
                                       to=null يقرأ الهدف من نص العنصر
       QMotion.success(el, {signal})   نبضة نجاح — الاستدعاء الصريح نفسه
                                       إشارة؛ signal:false يمنعها. النظام
                                       التلقائي ما يشغّلهاش من نقرة أبدًا:
                                       بس qarar:approved / توست ok /
                                       حالة كاشير «تم» / data-q-success
       QMotion.error(el, {signal})     خطأ/منع هادي (إطار ثابت، لا بوب):
                                       توست bad/warn / data-q-error
       QMotion.progress(el, pct)       تقدم حقيقي من المتصل (0..100 مقصوص)
       QMotion.openSheet(el)/closeSheet(el, done)  فتح/غلق sheet/dialog
       QMotion.chart(el)/gantt(el)     رسم/بناء مرة واحدة (pathLength=100)
       QMotion.isReduced()             حالة تقليل الحركة الفعلية
       QMotion.setReducedMotionForTest(true|false|null)
       QMotion.destroy()               فصل مراقبي/مستمعي Wave4
     Hooks اختيارية للشاشات: data-q-success="1" عند نجاح حقيقي،
     role=progressbar + aria-valuenow لتقدم السولفر، data-q-progress="42". */
  var wave4Ready = false;
  var q4EnteredEls = (typeof WeakSet !== 'undefined') ? new WeakSet() : null;
  var q4EnteredKeys = {}, q4EnteredOrder = [];
  var q4Observers = [], q4Cleanups = [], q4Destroyed = false;
  var q4LastTotal = null, q4LastTotalPulseAt = 0, q4CartDone = false;
  var q4Nav = null, q4NavInd = null, q4NavRaf = 0, q4ScanTimer = 0;
  var q4SuccessAt = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;

  /* Fallback صغير بعقد q4 عشان الموشن يشتغل قبل ربط css__wave4.css؛
     بيتحقن أول <head> فملف التصميم اللي بيتربط بعده يغلبه بنفس الخصوصية. */
  function q4InjectCss() {
    try {
      if (!document.head || document.getElementById('q4-motion-fallback')) return;
      var st = document.createElement('style');
      st.id = 'q4-motion-fallback';
      st.textContent =
        ':root{--q4-dur-fast:140ms;--q4-dur-base:260ms;--q4-dur-slow:520ms;' +
        '--q4-ease-out:cubic-bezier(.16,1,.3,1);--q4-ease-inout:cubic-bezier(.45,0,.2,1)}' +
        '.q4-enter{opacity:0;transform:translateY(8px)}' +
        '.q4-enter.q4-entered{opacity:1;transform:none;transition:opacity var(--q4-dur-base) var(--q4-ease-out),transform var(--q4-dur-base) var(--q4-ease-out);transition-delay:calc(var(--q4-i,0)*45ms)}' +
        '.q4-stagger>*{transition-delay:calc(var(--q4-i,0)*45ms)}' +
        '.q4-press{transition:transform var(--q4-dur-fast) var(--q4-ease-out)}' +
        '.q4-press:active,.q4-press.q4-pressing{transform:scale(.97)}' +
        '@keyframes q4SheetIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}' +
        '@keyframes q4DialogIn{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}' +
        '@keyframes q4ToastIn{from{opacity:0;transform:translate(-50%,10px)}to{opacity:1;transform:translate(-50%,0)}}' +
        '@keyframes q4Pop{from{transform:scale(.96)}to{transform:scale(1)}}' + /* بلا overshoot/bounce */
        '@keyframes q4Draw{from{stroke-dashoffset:100}to{stroke-dashoffset:0}}' +
        '@keyframes q4Bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}' +
        '@keyframes q4Shimmer{from{background-position:180% 0}to{background-position:-80% 0}}' +
        '.q4-sheet{animation:q4SheetIn var(--q4-dur-base) var(--q4-ease-out) both}' +
        '.q4-dialog{animation:q4DialogIn var(--q4-dur-base) var(--q4-ease-out) both}' +
        '.q4-toast{animation:q4ToastIn var(--q4-dur-base) var(--q4-ease-out) both}' +
        '.q4-leaving{opacity:0!important;transform:translateY(8px)!important;transition:opacity var(--q4-dur-fast) var(--q4-ease-inout),transform var(--q4-dur-fast) var(--q4-ease-inout)!important}' +
        '.q4-success-pop{animation:q4Pop 420ms var(--q4-ease-out) both}' +
        '.q4-total-pulse{animation:q4Pop 320ms var(--q4-ease-out) both}' +
        '.q4-chart-draw path,.q4-chart-draw polyline{stroke-dasharray:100;animation:q4Draw var(--q4-dur-slow) var(--q4-ease-out) both;animation-delay:var(--q-d,0ms)}' +
        '.q4-gantt-build{transform-origin:right;animation:q4Bar var(--q4-dur-slow) var(--q4-ease-out) both;animation-delay:var(--q-d,0ms)}' +
        '.q4-skeleton{background:linear-gradient(100deg,#FDEEE6 40%,#FFF8EE 50%,#FDEEE6 60%);background-size:200% 100%;animation:q4Shimmer .9s linear 1 both;border-radius:10px;min-height:14px}' +
        '.q4-skeleton.q-paused{animation-play-state:paused}' +
        '.q4-progress{transform-origin:right;transform:scaleX(var(--q4-p,0));transition:transform var(--q4-dur-base) var(--q4-ease-out)}' +
        '.q4-progress.q4-no-trans{transition:none}' +
        /* خطأ/منع: إطار ثابت هادي، لا اهتزاز ولا توهج ولا قفزة نجاح */
        '.q4-error-calm{outline:2px solid rgba(179,38,30,.6);outline-offset:2px}' +
        '.kpi .v,.q4-count{font-variant-numeric:tabular-nums}' +
        '.q4-nav-indicator{position:absolute;bottom:3px;inset-inline-start:0;height:3px;border-radius:99px;background:linear-gradient(#C7431F,#C7431F) center/42% 3px no-repeat;pointer-events:none;transition:transform var(--q4-dur-base) var(--q4-ease-out)}' +
        '.q4-nav-indicator.q4-no-trans{transition:none}' +
        '@media (prefers-reduced-motion:reduce){.q4-enter,.q4-enter.q4-entered{opacity:1!important;transform:none!important;transition:none!important}' +
        '.q4-sheet,.q4-dialog,.q4-toast,.q4-success-pop,.q4-total-pulse,.q4-chart-draw path,.q4-chart-draw polyline,.q4-gantt-build,.q4-skeleton{animation:none!important}' +
        '.q4-press:active,.q4-press.q4-pressing{transform:none}.q4-nav-indicator,.q4-progress{transition:none}}';
      if (document.head.firstChild) document.head.insertBefore(st, document.head.firstChild);
      else document.head.appendChild(st);
    } catch (e) { /* من غير fallback المحتوى كامل برضه */ }
  }
  function q4KeySeen(key) {
    if (!key) return false;
    if (q4EnteredKeys[key]) return true;
    q4EnteredKeys[key] = 1; q4EnteredOrder.push(key);
    if (q4EnteredOrder.length > 300) {
      var drop = q4EnteredOrder.splice(0, 100);
      for (var i = 0; i < drop.length; i++) delete q4EnteredKeys[drop[i]];
    }
    return false;
  }
  function q4Enter(el, opts) {
    if (!el || !el.classList || q4Destroyed) return false;
    opts = opts || {};
    var key = opts.key || (el.getAttribute && el.getAttribute('data-q-key') &&
      ('enter:' + screenKey() + ':' + el.getAttribute('data-q-key')));
    if (q4EnteredEls && q4EnteredEls.has(el)) return false; /* rerender لنفس العقدة */
    if (key && q4KeySeen(key)) { el.classList.add('q4-entered'); return false; } /* نفس route/محتوى */
    if (q4EnteredEls) q4EnteredEls.add(el);
    if (opts.index != null && el.style && el.style.setProperty) {
      el.style.setProperty('--q4-i', String(Math.min(opts.index, 8)));
    }
    el.classList.add('q4-enter');
    if (reduced || document.hidden || motionOff(el)) { /* نهائي فورًا */
      el.classList.add('q4-entered');
      return true;
    }
    var reveal = function () { if (el.isConnected !== false) el.classList.add('q4-entered'); };
    if (window.requestAnimationFrame) requestAnimationFrame(reveal); else reveal();
    return true;
  }
  function q4Stagger(box, opts) {
    if (!box || !box.children) return 0;
    opts = opts || {};
    box.classList.add('q4-stagger');
    var cap = Math.min(opts.cap || 12, 24), n = 0;
    for (var i = 0; i < box.children.length && i < cap; i++) { /* cap على المواضع: rerender ما يحرّكش اللي بعدها */
      if (q4Enter(box.children[i], { index: i, key: opts.key ? opts.key + ':' + i : null })) n++;
    }
    return n;
  }
  function q4Count(el, to, opts) {
    if (!el || !el.classList) return Promise.resolve(null);
    opts = opts || {};
    el.classList.add('q4-count');
    var key = 'api|' + (opts.key || (el.getAttribute && el.getAttribute('data-q-key')) || labelOf(el, true) || 'count');
    if (to == null) { countKpi(el, key); return Promise.resolve(kpiPrev[key]); }
    to = Number(to);
    if (!isFinite(to) || Math.abs(to) > 1e12) return Promise.resolve(null);
    var p = parseCount(el) || { dec: opts.decimals || 0, decSep: '.', grouped: !!opts.grouped,
      groupSep: ',', arabic: false, prefix: opts.prefix || '', suffix: opts.suffix || '' };
    if (opts.decimals != null) p.dec = opts.decimals;
    if (opts.grouped != null) p.grouped = !!opts.grouped;
    var prefix = opts.prefix != null ? opts.prefix : (p.prefix || '');
    var suffix = opts.suffix != null ? opts.suffix : (p.suffix || '');
    var finalText = prefix + fmtCount(to, p) + suffix;
    var node = p.node || null;
    function write(txt) { if (node) node.nodeValue = txt; else el.textContent = txt; }
    var prev = (key in kpiPrev) ? kpiPrev[key] : null;
    var from = opts.from != null ? Number(opts.from) : (prev !== null ? prev : (p.target != null ? p.target : 0));
    if (reduced || document.hidden || motionOff(el) || from === to || !window.requestAnimationFrame) {
      cancelCount(el, false); write(finalText); rememberKpi(key, to);
      return Promise.resolve(to);
    }
    cancelCount(el, false);
    reserveCountWidth(el, prefix + fmtCount(from, p) + suffix, finalText);
    var dur = opts.duration || 320, t0 = null;
    var c = { el: el, node: node || el, rawNode: finalText, target: to, key: key, raf: 0, cancelled: false };
    /* rawNode=النهائية: إلغاء عند hidden/reduced بيكتب النهائية بالحرف */
    activeCounts.push(c);
    write(prefix + fmtCount(from, p) + suffix);
    return new Promise(function (resolve) {
      function frame(t) {
        if (c.cancelled) { resolve(to); return; }
        if (el.isConnected === false) { cancelCount(el, false); resolve(to); return; }
        if (t0 === null) t0 = t;
        var q = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - q, 4);
        var val = from + (to - from) * e;
        rememberKpi(key, val);
        write(prefix + fmtCount(val, p) + suffix);
        if (q < 1) c.raf = requestAnimationFrame(frame);
        else { write(finalText); rememberKpi(key, to); cancelCount(el, false); resolve(to); }
      }
      c.raf = requestAnimationFrame(frame);
    });
  }
  function q4Visible(el) { /* نجاح/خطأ على عنصر مخفي أو صفر الحجم = حركة محدش شافها */
    if (!el.getBoundingClientRect) return true;
    var r = el.getBoundingClientRect();
    return !!(r && (r.width || r.height));
  }
  function q4Success(el, opts) {
    opts = opts || {};
    if (!el || !el.classList || opts.signal === false || reduced || document.hidden ||
        motionOff(el) || !q4Visible(el)) return false;
    var now = Date.now();
    if (q4SuccessAt) {
      if (now - (q4SuccessAt.get(el) || 0) < 1200) return false;
      q4SuccessAt.set(el, now);
    }
    el.classList.remove('q4-error-calm');
    pulseClass(el, 'q4-success-pop', 460);
    return true;
  }
  var q4ErrorAt = (typeof WeakMap !== 'undefined') ? new WeakMap() : null;
  /* خطأ/منع (تحصيل مرفوض، خزنة مقفولة، قفل وردية ممنوع): إطار ثابت هادي
     900ms بس — لا اهتزاز ولا بوب ولا ما يوحي بنجاح. الإشارة الصريحة
     (توست bad/warn أو data-q-error أو استدعاء مباشر) هي الشرط، مش النقرة.
     مع تقليل الحركة الإطار بيظهر فورًا كحالة ثابتة ويتشال بمؤقّت. */
  function q4Error(el, opts) {
    opts = opts || {};
    if (!el || !el.classList || opts.signal === false || document.hidden ||
        motionOff(el) || !q4Visible(el)) return false;
    var now = Date.now();
    if (q4ErrorAt) {
      if (now - (q4ErrorAt.get(el) || 0) < 4000) return false; /* خطأ واضح مرة، مش وميض متكرر */
      q4ErrorAt.set(el, now);
    }
    el.classList.remove('q4-success-pop');
    pulseClass(el, 'q4-error-calm', 900);
    return true;
  }
  function q4Progress(el, pct) {
    if (!el || !el.style) return false;
    pct = Number(pct);
    if (!isFinite(pct)) return false; /* مفيش تقدم مخترع */
    pct = Math.max(0, Math.min(100, pct));
    el.classList.add('q4-progress');
    el.classList.toggle('q4-no-trans', reduced || document.hidden); /* نهائي فورًا */
    if (el.style.setProperty) el.style.setProperty('--q4-p', String(pct / 100));
    return pct;
  }
  function q4OnceClass(el, cls) {
    if (!el || !el.classList) return false;
    if (el.dataset && el.dataset['q4_' + cls]) return false;
    if (el.dataset) el.dataset['q4_' + cls] = '1';
    if (!reduced && !document.hidden && !motionOff(el)) el.classList.add(cls);
    return true;
  }
  function q4OpenSheet(el) {
    if (!el || !el.classList) return false;
    el.classList.remove('q4-leaving');
    if (!reduced && !document.hidden) { restart(el, 'q4-sheet'); scheduleRemove(el, 'q4-sheet', 320); }
    return true;
  }
  function q4CloseSheet(el, done) {
    if (!el || !el.classList || reduced || document.hidden) { if (done) done(); return false; }
    el.classList.add('q4-leaving');
    setTimeout(function () { el.classList.remove('q4-leaving'); if (done) done(); }, 150);
    return true;
  }

  /* مؤشر bottom-nav: خط منزلق تحت النشط، قياس layout عند التغيّر بس */
  function q4SyncNav(first) {
    var nav = document.getElementById && document.getElementById('qBottomNav');
    if (!nav) return;
    if (nav !== q4Nav) {
      q4Nav = nav; q4NavInd = null;
      if (window.MutationObserver) {
        var mo = new MutationObserver(function () { q4QueueNav(); });
        mo.observe(nav, { attributes: true, attributeFilter: ['class'], subtree: true });
        q4Observers.push(mo);
      }
    }
    if (!q4NavInd || q4NavInd.parentNode !== nav) {
      q4NavInd = document.createElement('span');
      q4NavInd.className = 'q4-nav-indicator q4-no-trans';
      q4NavInd.setAttribute('aria-hidden', 'true');
      nav.appendChild(q4NavInd);
      first = true;
    }
    var act = nav.querySelector && nav.querySelector('button.on');
    if (!act) { q4NavInd.style.opacity = '0'; return; }
    var x = act.offsetLeft || 0, w = act.offsetWidth || 0;
    if (!w) return;
    q4NavInd.style.opacity = '1';
    /* Wave5: عرض المؤشر = عرض الزرار (بيتظبط فوريًا بلا transition)،
       والشريط المرئي 42% في المنتصف بخلفية gradient — الحركة
       transform فقط، مفيش انتقال width يحرّك layout كل فريم. */
    q4NavInd.style.width = w + 'px';
    if (reduced) q4NavInd.classList.add('q4-no-trans');
    /* RTL: offsetLeft فيزيائي من الشمال، والمؤشر مثبت inset-inline-start
       (يمين في RTL) فالإزاحة بالسالب عشان يتحرك شمالًا لمكان الزرار */
    var rtl = document.documentElement && document.documentElement.dir === 'rtl';
    var shift = rtl ? -(nav.clientWidth - x - w) : x;
    q4NavInd.style.transform = 'translateX(' + Math.round(shift) + 'px)';
    if (first && window.requestAnimationFrame) {
      requestAnimationFrame(function () { if (q4NavInd) q4NavInd.classList.remove('q4-no-trans'); });
    } else q4NavInd.classList.remove('q4-no-trans');
  }
  function q4QueueNav() {
    if (q4NavRaf || q4Destroyed) return;
    var run = function () { q4NavRaf = 0; q4SyncNav(false); };
    q4NavRaf = window.requestAnimationFrame ? requestAnimationFrame(run) : setTimeout(run, 16);
  }

  /* مسحة Wave4 المخنوقة: إجمالي كاشير + نجاح حقيقي + تقدم صادق.
     بتتنادى من animateView (بعد mutations ذات صلة بس) وبتتخنق 60ms. */
  /* ===== Wave5: أشرطة تغطية/كاش تتحرك من قيمتها السابقة =====
     الحشو اللي الشاشة رسمته بعرض % بيتحول مرة واحدة لـscaleX
     (transform فقط بعدها)، وبيبدأ من آخر قيمة معروضة لنفس الشريط
     في نفس الشاشة — فتغيّر التغطية/الكاش بيبان اتجاهه وحجمه،
     وإعادة الرسم بنفس القيمة ساكتة. أول ظهور: من صفر مرة واحدة.
     أشرطة السولفر الحية (.q-sp-bar) مستبعدة: مالكها بيحرّكها. */
  var q5BarPrev = {}, q5BarOrder = [];
  function q5Bars() {
    if (!view || !view.querySelectorAll) return;
    var fills = view.querySelectorAll(
      '.q-cashbar-fill, .bar > i, .qp-bar > i, .qp-progress > i, .bp-bar > i, .pp-bar > i, .rc-bar > i');
    var occ = {};
    for (var i = 0; i < fills.length && i < 40; i++) {
      var f = fills[i];
      if (f.closest && f.closest('.q-sp-bar, .q-solver-progress, [data-q-motion="off"]')) continue;
      var pct = NaN;
      var varPct = f.style && f.style.getPropertyValue ? f.style.getPropertyValue('--q-pct') : '';
      if (varPct) pct = parseFloat(varPct);
      if (!isFinite(pct) && f.style && /%$/.test(f.style.width || '')) pct = parseFloat(f.style.width);
      if (!isFinite(pct) && f.dataset.q5Pct != null) pct = parseFloat(f.dataset.q5Pct);
      if (!isFinite(pct)) continue;
      pct = Math.max(0, Math.min(100, pct));
      var host = f.parentElement;
      var label = (host && host.getAttribute && host.getAttribute('aria-label')) ||
        labelOf(host || f, false) || f.className || 'bar';
      var base = screenKey() + '|bar|' + label;
      occ[base] = (occ[base] || 0) + 1;
      var key = base + '|' + occ[base];
      var prev = (key in q5BarPrev) ? q5BarPrev[key] : null;
      if (!(key in q5BarPrev)) {
        q5BarOrder.push(key);
        if (q5BarOrder.length > 300) {
          var drop = q5BarOrder.splice(0, 100);
          for (var d = 0; d < drop.length; d++) delete q5BarPrev[drop[d]];
        }
      }
      q5BarPrev[key] = pct;
      f.dataset.q5Pct = String(pct);
      var rtl = !document.documentElement || document.documentElement.dir !== 'ltr';
      f.style.transformOrigin = rtl ? 'right center' : 'left center';
      if (f.dataset.q5Bar === String(pct) && prev === pct) continue; /* نفس القيمة: ساكت */
      f.style.width = '100%';
      if (reduced || document.hidden || prev === pct) {
        f.style.transition = 'none';
        f.style.transform = 'scaleX(' + (pct / 100) + ')';
      } else {
        f.style.transition = 'none';
        f.style.transform = 'scaleX(' + ((prev === null ? 0 : prev) / 100) + ')';
        void f.getBoundingClientRect().width; /* تثبيت البداية قبل الانتقال */
        f.style.transition = 'transform 340ms cubic-bezier(.16,1,.3,1)';
        f.style.transform = 'scaleX(' + (pct / 100) + ')';
      }
      f.dataset.q5Bar = String(pct);
      f.classList.add('q5-bar-fill');
    }
  }
  /* Wave5 وصولية: input/select بلا label ولا aria بياخد اسمًا من
     أقرب نص مرئي (label الحقل/النص السابق/placeholder) — تحسين
     قارئ شاشة فقط، بلا أي تغيير منطق أو قيمة. الأصل يتصلح في
     شاشته لاحقًا؛ العلامة data-q5-autolabel بتخليها قابلة للبحث. */
  function q5AutoLabel() {
    if (!view || !view.querySelectorAll) return;
    var els = view.querySelectorAll('input, select, textarea');
    for (var i = 0; i < els.length && i < 120; i++) {
      var el = els[i];
      if (el.type === 'hidden' || el.type === 'submit' || el.type === 'button') continue;
      if (el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title')) continue;
      if (el.id && document.querySelector('label[for="' + el.id + '"]')) continue;
      if (el.closest && el.closest('label')) continue;
      var name = '';
      var field = el.closest && el.closest('.field, .form-row, td, li, .panel');
      var lab = field && field.querySelector ? field.querySelector('label, .lbl, strong, b') : null;
      if (lab && lab.textContent.trim().length >= 2 && lab.textContent.trim().length <= 60) name = lab.textContent.trim();
      if (!name && el.placeholder) name = el.placeholder.trim();
      if (!name && el.previousElementSibling && el.previousElementSibling.textContent.trim().length <= 60)
        name = el.previousElementSibling.textContent.trim();
      if (!name) name = el.type === 'search' ? 'بحث' : 'حقل إدخال';
      el.setAttribute('aria-label', name.replace(/\s+/g, ' ').slice(0, 80));
      el.setAttribute('data-q5-autolabel', '1');
    }
  }
  /* حالة فارغة عادية (.empty بلا زر) بتاخد تصميم q5-empty فقط —
     المحتوى والقرار يفضلوا بتوع الشاشة، مفيش CTA مخترع. */
  function q5Empty() {
    if (!view || !view.querySelectorAll) return;
    var els = view.querySelectorAll('.empty, .empty-state');
    for (var i = 0; i < els.length && i < 12; i++) {
      if (!els[i].querySelector('button, a[href]')) els[i].classList.add('q5-empty');
    }
  }
  function wave4Scan() {
    if (!wave4Ready || q4Destroyed || q4ScanTimer) return;
    q4ScanTimer = setTimeout(function () {
      q4ScanTimer = 0;
      if (q4Destroyed) return;
      q4QueueNav();
      /* إجمالي الكاشير: نبضة قصيرة لما النص يتغير فعلًا (مش أول ظهور،
         ومش كل render بنفس الرقم) — إضافة/حذف/مرتجع بيبان أثره هنا */
      var tot = document.getElementById && (document.getElementById('posTotal') || document.getElementById('posBarTot'));
      if (tot) {
        var txt = (tot.textContent || '').trim();
        if (q4LastTotal !== null && txt && txt !== q4LastTotal && !reduced && !document.hidden &&
            Date.now() - q4LastTotalPulseAt >= 250) {
          q4LastTotalPulseAt = Date.now();
          pulseClass(tot, 'q4-total-pulse', 360);
          var bar = document.getElementById('posBarTot');
          if (bar && bar !== tot) pulseClass(bar, 'q4-total-pulse', 360);
        }
        if (txt) q4LastTotal = txt;
      } else q4LastTotal = null;
      /* نجاح كاشير حقيقي: حالة «تم» ظهرت (حفظ/تحصيل اكتمل) مش نقرة */
      var cart = document.getElementById && document.getElementById('posCart');
      var done = !!(cart && cart.classList && cart.classList.contains('qpos-done-state'));
      if (done && !q4CartDone && cart) q4Success(cart, { signal: true, source: 'pos-done' });
      q4CartDone = done;
      if (!view) return;
      /* إشارة نجاح صريحة في DOM من الشاشة نفسها */
      var sigs = view.querySelectorAll('[data-q-success="1"]:not([data-q4-success-done])');
      for (var i = 0; i < sigs.length; i++) {
        sigs[i].setAttribute('data-q4-success-done', '1');
        q4Success(sigs[i], { signal: true, source: 'dom' });
      }
      /* إشارة خطأ/منع صريحة: حالة هادية، وعمرها ما تتحول لنجاح */
      var errs = view.querySelectorAll('[data-q-error="1"]:not([data-q4-error-done])');
      for (var e = 0; e < errs.length; e++) {
        errs[e].setAttribute('data-q4-error-done', '1');
        q4Error(errs[e], { signal: true, source: 'dom' });
      }
      /* تقدم سولفر/خطوات صادق: بنعكس قيمة الشاشة بس، عمرنا ما نخترع نسبة،
         وبنطبّق scaleX على حشو صريح [data-q-progress-fill] أو على عنصر
         data-q-progress نفسه (اختيار صريح من الشاشة) — مش على حاوية
         progressbar عارية مالكها بيحرّك حشوها بالعرض أصلًا (شريط السولفر
         .q-sp-bar): تصغير الحاوية كان بيصغّر المسار كله ويضاعف النسبة
         بصريًا. النسبة من aria-valuenow داخل min/max الحقيقيين. */
      var bars = view.querySelectorAll('[role="progressbar"][aria-valuenow], [data-q-progress]');
      for (var b = 0; b < bars.length && b < 24; b++) {
        var fill = bars[b].querySelector && bars[b].querySelector('[data-q-progress-fill]');
        if (!fill && bars[b].getAttribute('data-q-progress') == null) continue;
        var raw = bars[b].getAttribute('data-q-progress');
        var pct;
        if (raw != null) pct = Number(raw);
        else {
          var nowV = Number(bars[b].getAttribute('aria-valuenow'));
          var minV = Number(bars[b].getAttribute('aria-valuemin'));
          var maxV = Number(bars[b].getAttribute('aria-valuemax'));
          if (!isFinite(minV)) minV = 0;
          if (!isFinite(maxV) || maxV <= minV) maxV = minV + 100;
          pct = isFinite(nowV) ? ((nowV - minV) / (maxV - minV)) * 100 : NaN;
        }
        q4Progress(fill || bars[b], pct);
      }
      q5Bars(); q5AutoLabel(); q5Empty();
    }, 60);
  }

  /* ضغط أزرار + قائمة «المزيد»: delegation واحدة، من غير منع أي سلوك */
  function q4OnPointerDown(ev) {
    if (reduced || !ev.target || !ev.target.closest) return;
    var b = ev.target.closest('button, .btn, [role="button"], .chip');
    if (!b || b.disabled || motionOff(b)) return;
    b.classList.add('q4-press', 'q4-pressing');
  }
  function q4OnPointerUp(ev) {
    var list = document.querySelectorAll ? document.querySelectorAll('.q4-pressing') : [];
    for (var i = 0; i < list.length; i++) list[i].classList.remove('q4-pressing');
  }
  function q4OnClick(ev) {
    if (reduced || !ev.target || !ev.target.closest) return;
    if (ev.target.closest('.qMoreBtn')) { /* قائمة الصف اتفتحت فعلًا؟ */
      setTimeout(function () {
        var menu = document.querySelector && document.querySelector('.qMore.on .qMoreMenu');
        if (menu) { restart(menu, 'q4-sheet'); scheduleRemove(menu, 'q4-sheet', 320); }
      }, 0);
    }
    if (ev.target.closest('#qBottomNav button')) setTimeout(q4QueueNav, 90);
  }
  function q4OnResize() { q4QueueNav(); }
  function q4ObserveBody() {
    if (!document.body || !window.MutationObserver) return;
    /* ضيق: ولاد body المباشرين بس (توست/مودال/nav بيتركبوا هناك) */
    var mo = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        for (var a = 0; a < muts[i].addedNodes.length; a++) {
          var n = muts[i].addedNodes[a];
          if (!n || n.nodeType !== 1 || !n.classList) continue;
          if (n.classList.contains('qToast')) {
            if (!reduced && !document.hidden) n.classList.add('q4-toast');
            /* توست ok = إشارة نجاح حقيقية من الشاشة، مش نقرة؛
               bad/warn = منع/خطأ بحالة هادية، وعمره ما ياخد بوب نجاح.
               التوست العادي (من غير kind) دخول بس — لا نجاح ولا خطأ. */
            if (n.classList.contains('qToast-ok')) q4Success(n, { signal: true, source: 'toast-ok' });
            else if (n.classList.contains('qToast-bad') || n.classList.contains('qToast-warn')) {
              q4Error(n, { signal: true, source: 'toast-error' });
            }
          }
          if (n.id === 'qBottomNav') q4SyncNav(true);
          if (n.id === 'qmBack') q4WatchModal(n);
        }
      }
    });
    mo.observe(document.body, { childList: true });
    q4Observers.push(mo);
    var back = document.getElementById && document.getElementById('qmBack');
    if (back) q4WatchModal(back);
  }
  var q4ModalWatched = (typeof WeakSet !== 'undefined') ? new WeakSet() : null;
  function q4WatchModal(back) {
    if (!back || (q4ModalWatched && q4ModalWatched.has(back)) || !window.MutationObserver) return;
    if (q4ModalWatched) q4ModalWatched.add(back);
    function markCard() {
      var card = back.querySelector && back.querySelector('.qm-card');
      if (card && !card.dataset.q4Dialog) {
        card.dataset.q4Dialog = '1';
        if (!reduced && !document.hidden) card.classList.add('q4-dialog');
      }
    }
    markCard(); /* أول فتح: الكارت موجود قبل تركيب المراقب */
    var mo = new MutationObserver(markCard);
    mo.observe(back, { childList: true });
    q4Observers.push(mo);
  }
  function q4Init() {
    if (wave4Ready) return;
    wave4Ready = true;
    q4InjectCss();
    document.addEventListener('pointerdown', q4OnPointerDown, true);
    document.addEventListener('pointerup', q4OnPointerUp, true);
    document.addEventListener('pointercancel', q4OnPointerUp, true);
    document.addEventListener('click', q4OnClick, true);
    if (window.addEventListener) window.addEventListener('resize', q4OnResize);
    q4Cleanups.push(function () {
      document.removeEventListener('pointerdown', q4OnPointerDown, true);
      document.removeEventListener('pointerup', q4OnPointerUp, true);
      document.removeEventListener('pointercancel', q4OnPointerUp, true);
      document.removeEventListener('click', q4OnClick, true);
      if (window.removeEventListener) window.removeEventListener('resize', q4OnResize);
    });
    q4ObserveBody();
    q4SyncNav(true);
    wave4Scan();
  }
  window.QMotion = window.QMotion || {};
  window.QMotion.enter = q4Enter;
  window.QMotion.stagger = q4Stagger;
  window.QMotion.count = q4Count;
  window.QMotion.success = q4Success;
  window.QMotion.error = q4Error;
  window.QMotion.progress = q4Progress;
  window.QMotion.openSheet = q4OpenSheet;
  window.QMotion.closeSheet = q4CloseSheet;
  window.QMotion.chart = function (el) { return q4OnceClass(el, 'q4-chart-draw'); };
  window.QMotion.gantt = function (el) { return q4OnceClass(el, 'q4-gantt-build'); };
  window.QMotion.isReduced = function () { return !!reduced; };
  window.QMotion.isSaveData = function () { return saveDataMode(); };
  window.QMotion.setReducedMotionForTest = function (v) {
    forcedReduced = (v === null || v === undefined) ? null : !!v;
    applyReduced();
    return !!reduced;
  };
  window.QMotion.destroy = function () {
    q4Destroyed = true;
    q4Observers.forEach(function (o) { try { o.disconnect(); } catch (e) {} });
    q4Observers = [];
    q4Cleanups.forEach(function (f) { try { f(); } catch (e) {} });
    q4Cleanups = [];
    if (q4ScanTimer) { clearTimeout(q4ScanTimer); q4ScanTimer = 0; }
  };
  q4Init();

  /* ---------- تبديل تقليل الحركة أثناء الجلسة ---------- */
  var forcedReduced = null; /* setReducedMotionForTest: null = اتبع النظام */
  function applyReduced() {
      reduced = forcedReduced !== null ? forcedReduced : (!!(mq && mq.matches) || saveDataMode());
      if (reduced) {
        /* وقّف العد الجاري على النهائية، وشيل أي انتظار/كلاسات عابرة:
           المحتوى يبان فورًا من غير ما يستنى أنيميشن اتلغى */
        var counting = activeCounts.slice();
        for (var i = 0; i < counting.length; i++) cancelCount(counting[i].el, true);
        pending = [];
        var stuck = document.querySelectorAll('.q-enter-pending, .q-enter, .q-alert-in, .q-step-in, .q-pop, .q-pulse, .q-flash, .q-approved, .q-recalc, .q-auto-in, .q-delta-in, .q-spark-draw, .q-tick-up, .q-tick-down');
        for (var s = 0; s < stuck.length; s++) {
          stuck[s].classList.remove('q-enter-pending', 'q-enter', 'q-alert-in', 'q-step-in',
                                     'q-pop', 'q-pulse', 'q-flash', 'q-approved', 'q-recalc',
                                     'q-auto-in', 'q-delta-in', 'q-spark-draw', 'q-tick-up', 'q-tick-down');
          stuck[s].style.animationDelay = '';
          if (enterIO) enterIO.unobserve(stuck[s]);
        }
        var party = document.querySelectorAll('.q-celebrate');
        for (var c = 0; c < party.length; c++) {
          if (party[c].parentNode) party[c].parentNode.removeChild(party[c]);
        }
        /* كلاسات Wave4 العابرة: الـoverride اليدوي ما بيولّعش media query،
           فمن غير التنضيف ده البوب/الدخول بيكمل رغم تقليل الحركة،
           وعنصر q4-enter لسه ما وصلوش reveal يفضل مخفي. النهائي فورًا.
           q4-error-calm حالة ثابتة مش حركة، بتفضل لحد مؤقّتها. */
        var q4stuck = document.querySelectorAll(
          '.q4-success-pop,.q4-total-pulse,.q4-toast,.q4-sheet,.q4-dialog,.q4-pressing,.q4-leaving,.q4-enter:not(.q4-entered)');
        for (var q = 0; q < q4stuck.length; q++) {
          q4stuck[q].classList.remove('q4-success-pop', 'q4-total-pulse', 'q4-toast',
                                       'q4-sheet', 'q4-dialog', 'q4-pressing', 'q4-leaving');
          if (q4stuck[q].classList.contains('q4-enter')) q4stuck[q].classList.add('q4-entered');
        }
        for (var w = 0; w < loopWatched.length; w++) {
          setPaused(loopWatched[w], true);
          if (loopWatched[w].classList.contains('q-iso-wrap')) {
            isoCalmDone = true;
            loopWatched[w].classList.add('q-iso-calm');
          }
        }
      } else {
        for (var w2 = 0; w2 < loopWatched.length; w2++) {
          if (loopWatched[w2].isConnected) setPaused(loopWatched[w2], document.hidden || !inViewport(loopWatched[w2]));
        }
        /* اللي ظهر قبل كده متتبَّع، فالمسحة دي بتحرّك الجديد بس،
           والعدّادات بتكمل من آخر قيمة معروضة مش من صفر */
        animateView();
      }
  }
  if (mq) {
    if (mq.addEventListener) mq.addEventListener('change', applyReduced);
    else if (mq.addListener) mq.addListener(applyReduced);
  }
  if (navigator.connection && navigator.connection.addEventListener) {
    navigator.connection.addEventListener('change', applyReduced);
  }
})();
