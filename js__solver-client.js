/* QARAR — عميل Web Worker للسولفر (window.QSolver).
   بيشغّل دوال js__decision.js التقيلة (solve/objectivePlan/...) في Worker
   (js__solver-worker.js) عشان الواجهة ما تتجمدش. نفس كود js__decision.js
   ونفس المدخلات، الفرق الخيط بس — مع ملحوظة إن السولفر نفسه ميزانيته زمنية
   (timeBudgetMs) فعمق البحث (عدد البدايات/التكرارات) بيختلف حسب سرعة الجهاز
   وحمله حتى بين تشغيلين على نفس الخيط؛ الخطة ممكن تختلف حاجة بسيطة بين
   تشغيل وآخر لنفس السبب، مش بسبب الـWorker.
   الـAPI الحالي (window.QDecision) ما اتلمسش؛ ده مسار async إضافي اختياري.

   الربط: مربوط في index.html بعد js__decision.js بنفس بصمة ?v= بتاعته،
   فـwindow.QSolver متاح في الصفحة (وملفا العميل والـWorker في precache الـsw.js).
   لكن المستهلك المتزامن الحالي في js__brainmath.js لسه بينده QDecision مباشرة
   ولم يتحول لـasync بعد عمدًا (مخاطرة عرض/إعادة رسم) — فمفيش شاشة بتستفيد من
   الـWorker لحد ما التحويل ده يتعمل ويتختبر كخطوة منفصلة.
   وقت التحويل، بدل النداء المتزامن:
     var obj = window.QDecision.objectivePlan(items, cfg);
   يبقى:
     var obj = await window.QSolver.objectivePlanAsync(items, cfg, {
       onProgress: function (p) { renderBar(p.stage, p.pct, p.elapsedMs); }
     });
   ملف الـWorker نفسه ما بيتحطش في index.html؛ العميل بينشئه، وبياخد بصمة
   ?v= بتاعة js__decision.js من وسم الـscript الموجود أصلًا عشان نسخة الـWorker
   تبقى نفس إصدار الصفحة. لو الصفحة مش في جذر المشروع مرّر opts.workerUrl.

   ضمانات وحدود صريحة:
   - طلب واحد بيشتغل في المرة والباقي queue بالترتيب (السولفر متزامن جوه
     الـWorker، فالتوازي الحقيقي كان هيحتاج Workers متعددة وذاكرة مضاعفة).
   - الإلغاء: promise.cancel() أو opts.signal (AbortSignal). إلغاء طلب شغال
     = قتل الـWorker وإعادة إنشائه عند الطلب الجاي، لأن الحساب المتزامن
     مفيهوش نقطة توقف تعاونية. الطلبات اللي في الـqueue ما بتتأثرش.
   - الـtimeout بيتحسب من لحظة بدء الحساب فعليًا (مش من دخول الـqueue)،
     وافتراضيه متقدّر من حجم الأصناف وtimeBudgetMs بسقف وأرضية، وقابل
     للتعديل بـopts.timeoutMs. عند الـtimeout الـWorker بيتقتل والطلب
     بيترفض (code:'TIMEOUT')، إلا لو opts.fallbackOnTimeout=true فيتعاد
     على الرئيسي بسقف timeBudgetMs أصغر (opts.fallbackTimeBudgetMs،
     افتراضي 900) عشان ما يجمدش الواجهة طويل — والنتيجة وقتها ممكن تختلف
     حاجة بسيطة عن تشغيل كامل الميزانية، وده معلّم في __qsolver.
   - الـfallback للرئيسي (افتراضي، opts.fallback:'none' لإلغائه) بيحصل لما
     الـWorker مش متاح أصلًا (متصفح قديم/file:///CSP/فشل تحميل) أو وقع، أو
     المدخلات ما اتنسختش (DataCloneError، زي دالة جوه config). خطأ من
     السولفر نفسه ما بيتعادش على الرئيسي (نفس الكود هيغلط نفس الغلطة)
     إلا بـopts.fallbackOnError=true.
   - التقدم: مراحل حقيقية (queued/starting/solving/done/fallback-main).
     النسبة أثناء solving تقدير من الوقت المتوقع (estimated:true) لأن
     السولفر ما بيبعتش تقدم داخلي — ما تعرضهاش للمستخدم كقياس دقيق.
   - النتيجة نفس كائن السولفر من غير تعديل؛ بيانات التشغيل (via/runtimeMs)
     بتتلزق في خاصية غير قابلة للعدّ __qsolver فمش بتظهر في JSON ولا
     Object.keys ولا بتكسر أي مقارنة/حفظ موجود.
   - تكلفة النسخ: المدخلات والنتيجة بيتنسخوا structured clone رايح جاي.
     عند 17.5 ألف صنف بسلسلة 90 يوم ده مئات المللي ثانية على الرئيسي
     (قياس Node: إجمالي objectivePlan ‏4.3s منه ‏3.1s حساب في الـWorker)
     — المكسب إن الواجهة حرة أثناء الحساب، مش إن الحساب نفسه أسرع.
     تقصير series أو ترميز عمودي تحسين مستقبلي، ومش بيحصل صامت هنا
     لأنه كان هيغير التنبؤ وبالتالي الخطة. */
(function (root) {
  'use strict';

  var METHODS = ['solve', 'reoptimize', 'objectivePlan', 'plan', 'scenarios',
    'whatIf', 'valueReport', 'markdownPlan', 'alerts', 'itemFacts',
    'forecastAll', 'productionPlan', 'dispatchPlan', 'chainPlan', 'churnRisk',
    'diagnose', 'sensitivity', 'pareto', 'reorderCalc'];
  /* دوال بتشغّل solve أكتر من مرة جواها — لتقدير الوقت والـtimeout بس */
  var MULTI = { objectivePlan: 2.2, whatIf: 3, valueReport: 2.2, scenarios: 4, sensitivity: 8, pareto: 4 };
  var CONFIG_METHODS = { solve: 1, reoptimize: 1, objectivePlan: 1, whatIf: 1, valueReport: 1 };

  var seq = 0;
  var worker = null;          /* الـWorker الحالي أو null */
  var workerReady = null;     /* Promise الـhandshake */
  var brokenUntil = 0;        /* لو الـWorker وقع/فشل تحميله: fallback لحد الوقت ده */
  var brokenReason = null;
  var queue = [];
  var current = null;
  var workerFactory = null;   /* للاختبار في Node بس */
  var stats = { workerRuns: 0, fallbackRuns: 0, cancelled: 0, timeouts: 0, errors: 0 };

  function makeError(name, message, code) {
    var e = new Error(message); e.name = name; if (code) e.code = code; return e;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function detectDecisionVersion() {
    try {
      var scripts = root.document && root.document.scripts;
      if (!scripts) return null;
      for (var i = 0; i < scripts.length; i++) {
        var src = scripts[i].src || '';
        var m = src.match(/js__decision\.js\?v=([^&]+)/);
        if (m) return decodeURIComponent(m[1]);
      }
    } catch (e) { /* تجاهل: من غير بصمة الـWorker بيحمّل أحدث نسخة */ }
    return null;
  }
  function defaultWorkerUrl() {
    var v = detectDecisionVersion();
    return 'js__solver-worker.js' + (v ? '?v=' + encodeURIComponent(v) : '');
  }
  function mainApi(opts) {
    return (opts && opts.mainApi) || root.QDecision || null;
  }

  function expectedMs(method, args) {
    var items = args && Array.isArray(args[0]) ? args[0] : [];
    var cfg = (args && args[1]) || {};
    var budget = Number(cfg.timeBudgetMs) > 0 ? Number(cfg.timeBudgetMs)
      : items.length > 5000 ? 900 : items.length > 1000 ? 350 : 140;
    /* clone للداخل/الخارج + بناء الحقائق بيكبر مع عدد الأصناف بره ميزانية LNS */
    return budget * (MULTI[method] || 1) + items.length * 0.06 + 30;
  }
  function defaultTimeoutMs(method, args) {
    /* أرضية 10 ثواني (موبايل بطيء + أول تحميل) وسقف 90 ثانية */
    return Math.round(clamp(expectedMs(method, args) * 6, 10000, 90000));
  }

  function emitProgress(job, stage, pct, estimated) {
    if (!job.opts.onProgress) return;
    try {
      job.opts.onProgress({ id: job.id, method: job.method, stage: stage,
        pct: pct, estimated: !!estimated,
        elapsedMs: job.startedAt ? Date.now() - job.startedAt : 0,
        queueLength: queue.length });
    } catch (e) { /* callback الواجهة ما يوقعش الحساب */ }
  }

  function cleanup(job) {
    if (job.timer) { clearTimeout(job.timer); job.timer = null; }
    if (job.heartbeat) { clearInterval(job.heartbeat); job.heartbeat = null; }
    if (job.abortHandler && job.opts.signal && job.opts.signal.removeEventListener) {
      try { job.opts.signal.removeEventListener('abort', job.abortHandler); } catch (e) {}
      job.abortHandler = null;
    }
  }
  function finish(job) {
    cleanup(job);
    if (current === job) { current = null; pump(); }
  }
  function settleResolve(job, result, meta) {
    if (job.settled) return;
    job.settled = true;
    if (result && typeof result === 'object') {
      try {
        Object.defineProperty(result, '__qsolver',
          { value: meta, enumerable: false, configurable: true });
      } catch (e) { /* نتيجة مجمدة: بنرجعها زي ما هي */ }
    }
    emitProgress(job, 'done', 100, false);
    job.resolve(result);
    finish(job);
  }
  function settleReject(job, err) {
    if (job.settled) return;
    job.settled = true;
    job.reject(err);
    finish(job);
  }

  function terminateWorker() {
    if (worker) { try { worker.terminate(); } catch (e) {} }
    worker = null; workerReady = null;
  }
  function markBroken(err) {
    brokenReason = err;
    brokenUntil = Date.now() + 30000; /* إعادة محاولة بعد 30 ثانية، مش كل طلب */
    terminateWorker();
  }

  function ensureWorker(opts) {
    if (worker && workerReady) return workerReady;
    if (Date.now() < brokenUntil) {
      return Promise.reject(brokenReason ||
        makeError('WorkerUnavailable', 'الـWorker غير متاح مؤقتًا', 'WORKER_UNAVAILABLE'));
    }
    var factory = (opts && opts.workerFactory) || workerFactory;
    var w;
    try {
      if (factory) w = factory((opts && opts.workerUrl) || defaultWorkerUrl());
      else if (typeof root.Worker === 'function') w = new root.Worker((opts && opts.workerUrl) || defaultWorkerUrl());
      else return Promise.reject(makeError('WorkerUnavailable',
        'المتصفح/البيئة دي ما فيهاش Web Worker', 'WORKER_UNAVAILABLE'));
    } catch (err) {
      markBroken(err);
      return Promise.reject(err);
    }
    worker = w;
    var readyTimeoutMs = Number(opts && opts.readyTimeoutMs) > 0 ? Number(opts.readyTimeoutMs) : 6000;
    workerReady = new Promise(function (resolve, reject) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return; done = true;
        var err = makeError('WorkerUnavailable',
          'الـWorker ما ردش على الـhandshake في ' + readyTimeoutMs + 'ms', 'WORKER_UNAVAILABLE');
        markBroken(err); reject(err);
      }, readyTimeoutMs);
      w.onmessage = function (e) {
        var msg = (e && e.data) || {};
        if (!done && msg.type === 'ready') {
          done = true; clearTimeout(timer); resolve(msg); return;
        }
        if (!done && msg.type === 'load-error') {
          done = true; clearTimeout(timer);
          var err = makeError('WorkerUnavailable',
            'فشل تحميل السولفر جوه الـWorker: ' + ((msg.error && msg.error.message) || ''),
            'WORKER_UNAVAILABLE');
          markBroken(err); reject(err); return;
        }
        routeMessage(w, msg);
      };
      w.onerror = function (e) {
        var err = makeError('WorkerError',
          'الـWorker وقع: ' + ((e && e.message) || 'خطأ غير معروف'), 'WORKER_ERROR');
        if (!done) { done = true; clearTimeout(timer); markBroken(err); reject(err); return; }
        /* وقع أثناء شغل: الطلب الحالي fallback/رفض، واللي في الـqueue يكملوا */
        var job = current;
        markBroken(err);
        if (job && !job.settled && job.state === 'running') fallbackOrReject(job, err, 'worker-error');
      };
      if ('onmessageerror' in w) {
        w.onmessageerror = function () {
          var job = current;
          var err = makeError('WorkerError', 'رسالة من الـWorker ما اتفكتش (messageerror)', 'WORKER_ERROR');
          markBroken(err);
          if (job && !job.settled && job.state === 'running') fallbackOrReject(job, err, 'worker-error');
        };
      }
    });
    /* منع unhandled rejection لو الطلب اتلغى قبل ما الـhandshake يخلص */
    workerReady.catch(function () {});
    return workerReady;
  }

  function routeMessage(w, msg) {
    if (w !== worker) return; /* رسالة متأخرة من Worker اتقتل */
    var job = current;
    if (!job || msg.id !== job.id || job.settled) return;
    if (msg.type === 'progress') {
      if (msg.stage === 'done') return; /* settleResolve بيبعت done مرة واحدة */
      emitProgress(job, msg.stage || 'solving',
        typeof msg.pct === 'number' ? msg.pct : null, false);
    } else if (msg.type === 'result') {
      stats.workerRuns++;
      settleResolve(job, msg.result, { via: 'worker', method: job.method,
        runtimeMs: msg.runtimeMs, totalMs: Date.now() - job.enqueuedAt });
    } else if (msg.type === 'error') {
      stats.errors++;
      var err = makeError((msg.error && msg.error.name) || 'SolverError',
        (msg.error && msg.error.message) || 'السولفر رمى خطأ', 'SOLVER_ERROR');
      if (job.opts.fallbackOnError) fallbackOrReject(job, err, 'solver-error');
      else settleReject(job, err);
    }
  }

  function runMain(job, reason) {
    if (job.heartbeat) { clearInterval(job.heartbeat); job.heartbeat = null; }
    if (job.timer) { clearTimeout(job.timer); job.timer = null; }
    var api = mainApi(job.opts);
    if (!api || typeof api[job.method] !== 'function') {
      settleReject(job, makeError('WorkerUnavailable',
        'الـWorker مش متاح وQDecision مش محمّل على الرئيسي كمان', 'WORKER_UNAVAILABLE'));
      return;
    }
    emitProgress(job, 'fallback-main', null, false);
    /* setTimeout صفر عشان الواجهة تلحق ترسم حالة "بيحسب على الرئيسي"
       قبل ما الحساب المتزامن يجمدها — تجميد معلن ومؤقت، مش صامت. */
    setTimeout(function () {
      if (job.settled) return;
      var args = job.args;
      var budgetCapped = false;
      if (reason === 'timeout' && CONFIG_METHODS[job.method]) {
        var cap = Number(job.opts.fallbackTimeBudgetMs) > 0
          ? Number(job.opts.fallbackTimeBudgetMs) : 900;
        var cfg = Object.assign({}, args[1] || {});
        if (!(Number(cfg.timeBudgetMs) > 0) || Number(cfg.timeBudgetMs) > cap) {
          cfg.timeBudgetMs = cap; budgetCapped = true;
        }
        args = args.slice(); args[1] = cfg;
      }
      var t0 = Date.now();
      try {
        var result = api[job.method].apply(null, args);
        stats.fallbackRuns++;
        settleResolve(job, result, { via: 'main-fallback', reason: reason,
          method: job.method, runtimeMs: Date.now() - t0,
          totalMs: Date.now() - job.enqueuedAt, budgetCapped: budgetCapped });
      } catch (err) {
        stats.errors++;
        settleReject(job, err);
      }
    }, 0);
  }
  function fallbackOrReject(job, cause, reason) {
    if (job.settled) return;
    if (job.opts.fallback === 'none') { settleReject(job, cause); return; }
    runMain(job, reason);
  }

  function dispatch(job) {
    if (job.opts.forceMain) { /* للاختبار/التشخيص: تخطي الـWorker عمدًا، بنفس الـqueue */
      job.state = 'running'; job.startedAt = Date.now();
      runMain(job, 'forced-main');
      return;
    }
    job.state = 'starting';
    emitProgress(job, 'starting', 5, false);
    ensureWorker(job.opts).then(function () {
      if (job.settled) return; /* اتلغى أثناء بدء الـWorker؛ cancel عمل pump */
      job.state = 'running';
      job.startedAt = Date.now();
      var timeoutMs = Number(job.opts.timeoutMs) > 0
        ? Number(job.opts.timeoutMs) : defaultTimeoutMs(job.method, job.args);
      job.timeoutMs = timeoutMs;
      var expected = Math.max(50, expectedMs(job.method, job.args));
      var lastPct = 15;
      job.heartbeat = setInterval(function () {
        if (job.settled) return;
        var elapsed = Date.now() - job.startedAt;
        var pct = Math.min(95, 15 + 80 * (1 - Math.exp(-elapsed / expected)));
        if (pct < lastPct) pct = lastPct;
        lastPct = pct;
        emitProgress(job, 'solving', Math.round(pct * 10) / 10, true);
      }, 200);
      job.timer = setTimeout(function () {
        if (job.settled) return;
        stats.timeouts++;
        terminateWorker(); /* الحساب المتزامن ما بيقفش غير بالقتل */
        var err = makeError('TimeoutError',
          'السولفر عدّى ' + timeoutMs + 'ms في الـWorker واتقتل', 'TIMEOUT');
        if (job.opts.fallbackOnTimeout) runMain(job, 'timeout');
        else settleReject(job, err);
      }, timeoutMs);
      try {
        worker.postMessage({ type: 'run', id: job.id, method: job.method, args: job.args });
      } catch (err) {
        /* DataCloneError غالبًا: دالة/عنصر DOM في المدخلات. الـWorker سليم،
           فمش بنقتله — بنشغّل على الرئيسي بنفس المدخلات الأصلية. */
        if (job.timer) { clearTimeout(job.timer); job.timer = null; }
        if (job.heartbeat) { clearInterval(job.heartbeat); job.heartbeat = null; }
        fallbackOrReject(job, err, 'clone-error');
      }
    }, function (err) {
      if (job.settled) return;
      fallbackOrReject(job, err, 'worker-unavailable');
    });
  }

  function pump() {
    if (current || !queue.length) return;
    current = queue.shift();
    dispatch(current);
  }

  function cancelJob(job, err) {
    if (!job || job.settled) return false;
    stats.cancelled++;
    var qi = queue.indexOf(job);
    if (qi >= 0) queue.splice(qi, 1);
    if (current === job && job.state === 'running') terminateWorker();
    /* لو لسه starting: الـWorker بيتحمّل ومفيش حساب بدأ، فمش بنقتله؛
       dispatch هيشوف settled ومش هيبعت الطلب. */
    settleReject(job, err || makeError('CancelledError', 'الطلب اتلغى', 'CANCELLED'));
    return true;
  }

  function run(method, args, opts) {
    opts = opts || {};
    var job = { id: ++seq, method: method, args: Array.isArray(args) ? args : [],
      opts: opts, state: 'queued', settled: false, enqueuedAt: Date.now(),
      startedAt: 0, timer: null, heartbeat: null, abortHandler: null,
      resolve: null, reject: null };
    var promise = new Promise(function (resolve, reject) {
      job.resolve = resolve; job.reject = reject;
    });
    promise.id = job.id;
    promise.cancel = function () { return cancelJob(job); };

    if (METHODS.indexOf(method) < 0) {
      job.settled = true;
      job.reject(makeError('UnknownMethod', 'method مش مسموح: ' + String(method), 'UNKNOWN_METHOD'));
      return promise;
    }
    if (opts.signal && opts.signal.aborted) {
      job.settled = true; stats.cancelled++;
      job.reject(makeError('AbortError', 'الطلب اتلغى قبل ما يبدأ', 'CANCELLED'));
      return promise;
    }
    if (opts.signal && opts.signal.addEventListener) {
      job.abortHandler = function () {
        cancelJob(job, makeError('AbortError', 'الطلب اتلغى بـAbortSignal', 'CANCELLED'));
      };
      opts.signal.addEventListener('abort', job.abortHandler, { once: true });
    }
    queue.push(job);
    emitProgress(job, 'queued', 0, false);
    pump();
    return promise;
  }

  var api = {
    run: run,
    solveAsync: function (items, config, opts) { return run('solve', [items, config], opts); },
    objectivePlanAsync: function (items, config, opts) {
      return run('objectivePlan', [items, config], opts);
    },
    reoptimizeAsync: function (prev, items, config, opts) {
      return run('reoptimize', [prev, items, config], opts);
    },
    /* إلغاء كل اللي شغال واللي في الـqueue (الـWorker بيتقتل لو في حساب شغال) */
    cancelAll: function () {
      var jobs = queue.slice(); queue.length = 0;
      if (current) jobs.push(current);
      jobs.forEach(function (job) { cancelJob(job); });
      return jobs.length;
    },
    /* تصفير حالة "الـWorker مكسور" وقتل الحالي — الطلب الجاي يبدأ نضيف */
    reset: function () {
      api.cancelAll();
      terminateWorker();
      brokenUntil = 0; brokenReason = null;
    },
    status: function () {
      return { workerAlive: !!worker, busy: !!current,
        currentMethod: current ? current.method : null,
        queued: queue.length,
        brokenForMs: Math.max(0, brokenUntil - Date.now()),
        brokenReason: brokenReason ? String(brokenReason.message || brokenReason) : null,
        stats: Object.assign({}, stats), methods: METHODS.slice() };
    },
    METHODS: METHODS.slice(),
    /* حقن Worker بديل للاختبار في Node (worker_threads/محاكاة). مش للواجهة. */
    _setWorkerFactory: function (fn) { workerFactory = fn || null; }
  };

  root.QSolver = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
