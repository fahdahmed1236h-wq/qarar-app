/* QARAR — Web Worker للسولفر: بيشغّل js__decision.js بره الخيط الرئيسي
   عشان الواجهة ما تتجمدش مع آلاف الأصناف. الملف ده مش بيتحمّل بـ<script>؛
   العميل js__solver-client.js هو اللي بينشئه بـnew Worker(...).

   بروتوكول الرسائل (كل رسالة فيها id بتاع الطلب):
     داخل:  {type:'ping', id}
            {type:'run', id, method, args:[...]}   method من القايمة البيضا تحت
            {type:'cancel', id}                    إلغاء تعاوني: بينفع بس لو الطلب
                                                    لسه ما بدأش. السولفر نفسه متزامن
                                                    ومفيهوش نقاط توقف، فإلغاء طلب شغال
                                                    فعليًا = العميل يقتل الـWorker
                                                    (terminate) ويعمل واحد جديد.
     خارج:  {type:'ready', methods:[...], definitionsVersion}
            {type:'pong', id, busy}
            {type:'progress', id, stage:'started'|'solving'|'done', pct, elapsedMs}
            {type:'result', id, result, runtimeMs}
            {type:'error', id, error:{name, message}}
            {type:'cancelled', id, wasRunning:false}

   ملحوظة صدق عن التقدم: solve/objectivePlan دوال متزامنة من غير أي callback
   تقدم جواها، والـWorker وهو محبوس جواها مش بيقدر يبعت نبضات. فالنسب هنا
   مراحل حقيقية بس (بدأ/بيحسب/خلص)، وأي نسبة متدرجة أثناء الحساب بيقدّرها
   العميل من الوقت المتوقع وبيعلّمها estimated:true — مش قياس من جوه السولفر.

   النتيجة بترجع بـpostMessage (structured clone) فـInfinity/NaN اللي في
   coverDays/expiryCap بيعدّوا زي ما هما، بعكس JSON. */
(function () {
  'use strict';

  /* js__decision.js بيعرّف window.QDecision بس (أو module.exports في Node).
     في الـWorker مفيش window، فبنعمل shim قبل التحميل وإلا الـAPI بيضيع. */
  if (typeof self.window === 'undefined') self.window = self;

  /* كسر كاش بنفس بصمة الصفحة: العميل بيمرر ?v= بتاعة js__decision.js اللي
     في index.html على رابط الـWorker، وبنمررها هنا لملف القرار عشان النسختين
     (رئيسي وWorker) يبقوا نفس الإصدار بالظبط وما يختلفوش في النتايج. */
  var version = null;
  try { version = new URLSearchParams(self.location.search).get('v'); } catch (e) { version = null; }
  var decisionUrl = 'js__decision.js' + (version ? '?v=' + encodeURIComponent(version) : '');

  var loadError = null;
  try {
    importScripts(decisionUrl);
  } catch (err) {
    loadError = err;
  }
  var api = (self.window && self.window.QDecision) || self.QDecision || null;
  if (!api && !loadError) loadError = new Error('js__decision.js اتحمّل بس QDecision مش موجود');

  /* قايمة بيضا: الدوال الحسابية التقيلة النقية بس. أي method براها بيترفض،
     عشان رسالة غلط/خبيثة ما تناديش أي حاجة تانية على الـAPI. */
  var METHODS = ['solve', 'reoptimize', 'objectivePlan', 'plan', 'scenarios',
    'whatIf', 'valueReport', 'markdownPlan', 'alerts', 'itemFacts',
    'forecastAll', 'productionPlan', 'dispatchPlan', 'chainPlan', 'churnRisk',
    'diagnose', 'sensitivity', 'pareto', 'reorderCalc'];

  var runningId = null;

  function post(msg) { self.postMessage(msg); }
  function errInfo(err) {
    return { name: (err && err.name) || 'Error',
      message: String((err && err.message) || err || 'خطأ غير معروف') };
  }

  if (loadError) {
    /* بنعلن الفشل بدل ما نموت بصمت: العميل هيعمل fallback للرئيسي فورًا
       بدل ما يستنى timeout الـhandshake. */
    post({ type: 'load-error', error: errInfo(loadError), decisionUrl: decisionUrl });
  } else {
    post({ type: 'ready', methods: METHODS.slice(),
      definitionsVersion: api.DEFINITIONS_VERSION || null, decisionUrl: decisionUrl });
  }

  self.onmessage = function (e) {
    var msg = (e && e.data) || {};
    var id = msg.id;

    if (msg.type === 'ping') {
      post({ type: 'pong', id: id, busy: runningId != null, ready: !loadError });
      return;
    }

    if (msg.type === 'cancel') {
      /* لو الطلب ده هو اللي شغال، الرسالة دي أصلًا مش هتتقرا إلا بعد ما
         يخلص (الخيط محبوس في الحساب المتزامن) — عشان كده العميل بيقتل
         الـWorker للإلغاء الحقيقي. هنا بنرد بس على إلغاء طلب مش شغال. */
      if (id !== runningId) post({ type: 'cancelled', id: id, wasRunning: false });
      return;
    }

    if (msg.type !== 'run') return;

    if (loadError) {
      post({ type: 'error', id: id, error: errInfo(loadError) });
      return;
    }
    if (METHODS.indexOf(msg.method) < 0 || typeof api[msg.method] !== 'function') {
      post({ type: 'error', id: id,
        error: { name: 'UnknownMethod', message: 'method مش مسموح في الـWorker: ' + String(msg.method) } });
      return;
    }
    if (runningId != null) {
      /* العميل بيبعت طلب واحد في المرة (queue عنده). لو وصل طلب تاني هنا
         فده خطأ بروتوكول — بنرفضه بدل ما نراكم شغل مش قابل للإلغاء. */
      post({ type: 'error', id: id,
        error: { name: 'Busy', message: 'الـWorker مشغول بطلب تاني' } });
      return;
    }

    var args = Array.isArray(msg.args) ? msg.args : [];
    var t0 = Date.now();
    runningId = id;
    post({ type: 'progress', id: id, stage: 'started', pct: 10, elapsedMs: 0 });
    try {
      post({ type: 'progress', id: id, stage: 'solving', pct: 15, elapsedMs: Date.now() - t0 });
      var result = api[msg.method].apply(null, args);
      runningId = null;
      post({ type: 'progress', id: id, stage: 'done', pct: 100, elapsedMs: Date.now() - t0 });
      post({ type: 'result', id: id, result: result, runtimeMs: Date.now() - t0 });
    } catch (err) {
      runningId = null;
      post({ type: 'error', id: id, error: errInfo(err), runtimeMs: Date.now() - t0 });
    }
  };
})();
