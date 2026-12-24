/* قرار — دفع يدوي Beta (محفظة) داخل شاشة الاشتراك فقط.
   طبقة تعليمات + طلب تحقق معلق محلي. لا تفعيل، لا بوابة، لا لمس لمنطق الاشتراك.
   الأسعار مطابقة للظاهر في واجهة الباقات وقت التنفيذ: 399 / 599 / 699 ج شهريًا. */
(function (root) {
  "use strict";

  var WALLET = "01020821779";
  var STORE_KEY = "qarar.manualpay.v1";
  var PLANS = [
    { id: "basic", name: "أساسية", amount: 399 },
    { id: "branch", name: "متقدمة", amount: 599 },
    { id: "pro", name: "احترافية", amount: 699 }
  ];
  var REF_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; /* بدون حروف ملتبسة */

  /* ---------- منطق نقي (قابل للاختبار) ---------- */
  function planById(id) {
    for (var i = 0; i < PLANS.length; i++) if (PLANS[i].id === id) return PLANS[i];
    return null;
  }
  function validAmount(plan, amount) {
    return !!plan && typeof amount === "number" && isFinite(amount) &&
      amount > 0 && amount === plan.amount;
  }
  function genRef(now, rand) {
    rand = rand || Math.random;
    var d = new Date(now);
    var stamp = String(d.getFullYear()).slice(2) +
      ("0" + (d.getMonth() + 1)).slice(-2) + ("0" + d.getDate()).slice(-2);
    var tail = "";
    for (var i = 0; i < 5; i++) tail += REF_CHARS[Math.floor(rand() * REF_CHARS.length)];
    return "QR-" + stamp + "-" + tail;
  }
  function emptyState() { return { orders: [] }; }
  function activeOrder(state) {
    for (var i = state.orders.length - 1; i >= 0; i--) {
      var o = state.orders[i];
      if (o.status === "pending_verification" && !o.txnId) return o;
    }
    return null;
  }
  function createOrder(state, planId, opts) {
    opts = opts || {};
    var plan = planById(planId);
    if (!plan) return { ok: false, error: "اختار باقة الأول من الباقات الظاهرة فوق." };
    if (!validAmount(plan, plan.amount))
      return { ok: false, error: "المبلغ مش مطابق لمبلغ الباقة الظاهر فوق." };
    var existing = activeOrder(state);
    if (existing && !opts.forceNew)
      return { ok: false, error: "عندك طلب تحويل معلق بالفعل (" + existing.ref + "). كمّله أو اضغط «طلب جديد» لاستبداله.", order: existing };
    if (existing && opts.forceNew) existing.status = "superseded";
    var now = opts.now || Date.now();
    var ref = genRef(now, opts.rand), guard = 0;
    while (state.orders.some(function (o) { return o.ref === ref; }) && guard++ < 50)
      ref = genRef(now, opts.rand);
    var order = {
      ref: ref, planId: plan.id, planName: plan.name, amount: plan.amount,
      createdAt: new Date(now).toISOString(),
      status: "pending_verification", txnId: null, submittedAt: null
    };
    state.orders.push(order);
    return { ok: true, order: order };
  }
  function submitTxn(state, ref, txnId, opts) {
    opts = opts || {};
    txnId = String(txnId == null ? "" : txnId).trim();
    if (!ref) return { ok: false, error: "مفيش مرجع تحويل — أنشئ طلب تحويل الأول." };
    if (!txnId) return { ok: false, error: "اكتب رقم العملية اللي ظهرلك بعد التحويل، أو سيبه فاضي وابعته للدعم مع المرجع." };
    if (txnId.length < 4 || txnId.length > 40 || /[\s<>]/.test(txnId))
      return { ok: false, error: "رقم العملية شكله مش مظبوط — راجعه من رسالة/إشعار المحفظة واكتبه زي ما هو." };
    var order = null;
    for (var i = 0; i < state.orders.length; i++) {
      var o = state.orders[i];
      if (o.txnId && o.txnId === txnId)
        return { ok: false, error: "رقم العملية ده متسجل قبل كده على طلب تاني — كل عملية تحويل بتتستخدم مرة واحدة بس." };
      if (o.ref === ref) order = o;
    }
    if (!order) return { ok: false, error: "المرجع ده مش موجود في طلباتك على الجهاز ده." };
    if (order.txnId)
      return { ok: false, error: "المرجع ده اتسجل عليه رقم عملية قبل كده ومينفعش يتعاد استخدامه — اعمل «طلب جديد» لو حوّلت تاني." };
    if (order.status !== "pending_verification")
      return { ok: false, error: "الطلب ده مش معلق (اتستبدل بطلب أحدث) — استخدم مرجع الطلب الحالي." };
    order.txnId = txnId;
    order.submittedAt = new Date(opts.now || Date.now()).toISOString();
    /* الحالة تفضل pending_verification: التسجيل المحلي مش تفعيل أبدًا */
    return { ok: true, order: order };
  }

  /* ---------- تخزين محلي ---------- */
  function loadState() {
    try {
      var raw = root.localStorage && root.localStorage.getItem(STORE_KEY);
      var s = raw ? JSON.parse(raw) : emptyState();
      if (!s || !Array.isArray(s.orders)) return emptyState();
      return s;
    } catch (e) { return emptyState(); }
  }
  function saveState(state) {
    try { root.localStorage && root.localStorage.setItem(STORE_KEY, JSON.stringify(state)); } catch (e) {}
  }

  /* ---------- عرض ---------- */
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  var selectedPlan = "branch";
  var notice = "";

  var STYLE = "<style>" +
    ".qmp{direction:rtl;text-align:right;background:linear-gradient(180deg,#FFF8EE,#FFF);border:1.5px solid #FFE3D3;border-radius:20px;padding:18px 16px;margin:18px auto;max-width:760px;color:#172033;font-family:inherit;box-shadow:0 10px 30px rgba(23,32,51,.07)}" +
    ".qmp h3{margin:0 0 4px;font-size:20px;color:#172033}.qmp .qmp-sub{color:#5B6472;font-size:13.5px;line-height:1.9;margin:0 0 14px}" +
    ".qmp .qmp-badge{display:inline-block;background:#E0F2F1;color:#0E7C7B;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:700}" +
    ".qmp-plans{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:10px 0}" +
    ".qmp-plan{min-height:56px;border:1.5px solid #E7E5E4;background:#fff;border-radius:14px;padding:8px 4px;cursor:pointer;font-family:inherit;color:#172033}" +
    ".qmp-plan b{display:block;font-size:15px}.qmp-plan span{font-size:13px;color:#5B6472}" +
    ".qmp-plan[aria-pressed='true']{border-color:#F2604C;background:#FFF1E8;box-shadow:0 0 0 2px #FFD9C7 inset}" +
    ".qmp-wallet{background:#172033;color:#fff;border-radius:16px;padding:14px;text-align:center;margin:12px 0}" +
    ".qmp-num{direction:ltr;unicode-bidi:isolate;font-size:30px;font-weight:800;letter-spacing:2px;user-select:all;-webkit-user-select:all;line-height:1.3}" +
    ".qmp-amt{font-size:15px;color:#FFD9C7;margin-top:2px}.qmp-amt b{color:#fff;font-size:19px}" +
    ".qmp-row{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}" +
    ".qmp-btn{min-height:48px;flex:1 1 140px;border:0;border-radius:14px;padding:10px 14px;font-family:inherit;font-size:15px;font-weight:700;cursor:pointer;background:#F2604C;color:#fff}" +
    ".qmp-btn.alt{background:#fff;color:#0E7C7B;border:1.5px solid #0E7C7B}" +
    ".qmp-btn.ghost{background:#FFF1E8;color:#172033}" +
    ".qmp-ref{direction:ltr;unicode-bidi:isolate;background:#fff;border:1.5px dashed #0E7C7B;border-radius:12px;padding:10px;text-align:center;font-size:20px;font-weight:800;letter-spacing:1px;user-select:all;-webkit-user-select:all;color:#172033}" +
    ".qmp ol{margin:10px 0;padding-inline-start:22px;line-height:2;font-size:14.5px}" +
    ".qmp .qmp-warn{background:#FFF7ED;border:1px solid #FED7AA;border-radius:12px;padding:10px 12px;font-size:13.5px;line-height:1.95}" +
    ".qmp input{width:100%;box-sizing:border-box;min-height:48px;border:1.5px solid #D6D3D1;border-radius:12px;padding:10px 12px;font-family:inherit;font-size:16px;background:#fff;color:#172033}" +
    ".qmp .qmp-msg{min-height:22px;font-size:14px;font-weight:700;margin:8px 0;color:#0E7C7B}" +
    ".qmp .qmp-msg.err{color:#B91C1C}" +
    ".qmp .qmp-audit{font-size:12.5px;color:#5B6472;line-height:1.9;border-top:1px solid #F1E7DA;margin-top:14px;padding-top:10px}" +
    ".qmp .qmp-audit div{direction:rtl}.qmp .qmp-audit b{direction:ltr;unicode-bidi:isolate}" +
    "@media(max-width:420px){.qmp-num{font-size:26px}.qmp-plans{gap:6px}.qmp-plan b{font-size:14px}}" +
    "@media(prefers-reduced-motion:reduce){.qmp *{transition:none!important;animation:none!important}}" +
    "</style>";

  function statusAr(o) {
    if (o.status === "superseded") return "اتستبدل بطلب أحدث";
    return o.txnId ? "معلق — مستني تحقق فهد من المحفظة" : "معلق — لسه ما اتسجلش رقم عملية";
  }

  function panelHtml() {
    var state = loadState();
    var order = activeOrder(state) ||
      state.orders.filter(function (o) { return o.status === "pending_verification" && o.txnId; }).pop() || null;
    var plan = order ? planById(order.planId) : planById(selectedPlan);
    var amount = order ? order.amount : plan.amount;

    var h = STYLE + '<section class="qmp" id="qmpPanel" aria-label="الدفع اليدوي بالمحفظة">' +
      '<span class="qmp-badge">دفع يدوي — Beta</span>' +
      "<h3>حوّل على المحفظة وفعّل بعد التحقق</h3>" +
      '<p class="qmp-sub">مفيش بوابة دفع ولا تفعيل تلقائي. بتحوّل بنفسك على رقم المحفظة، وتبعت المرجع ورقم العملية للدعم، والتفعيل بيحصل بس بعد ما فهد يتحقق من محفظته من المبلغ والوقت ورقم العملية.</p>';

    if (!order) {
      h += '<div style="font-weight:800">١) اختار الباقة — طابق مبلغ الباقة الظاهر فوق</div><div class="qmp-plans" role="group" aria-label="اختيار الباقة">';
      PLANS.forEach(function (p) {
        h += '<button type="button" class="qmp-plan" data-qmp="plan" data-plan="' + p.id +
          '" aria-pressed="' + (p.id === selectedPlan) + '"><b>' + esc(p.name) + "</b><span>" +
          p.amount + " ج / شهر</span></button>";
      });
      h += "</div>";
    } else {
      h += '<div style="font-weight:800">طلبك المعلق: باقة ' + esc(order.planName) +
        ' — من <span dir="ltr">' + esc(order.createdAt.slice(0, 16).replace("T", " ")) + "</span></div>";
    }

    h += '<div class="qmp-wallet"><div style="font-size:13px;color:#FFD9C7">رقم المحفظة للتحويل</div>' +
      '<div class="qmp-num" id="qmpWalletNum">' + WALLET + "</div>" +
      '<div class="qmp-amt">المبلغ بالضبط: <b>' + amount + " جنيه</b> (باقة " + esc(plan.name) + ")</div></div>" +
      '<div class="qmp-row"><button type="button" class="qmp-btn" data-qmp="copy-wallet">انسخ رقم المحفظة</button></div>';

    if (!order) {
      h += '<div class="qmp-row"><button type="button" class="qmp-btn alt" data-qmp="create">٢) أنشئ طلب تحويل وخد مرجعك</button></div>' +
        '<p class="qmp-sub">المرجع بيربط تحويلك بطلبك. من غير مرجع ورقم عملية التحقق بيبقى صعب وبيتأخر.</p>';
    } else {
      h += '<div style="font-weight:800;margin-top:6px">مرجع التحويل بتاعك</div>' +
        '<div class="qmp-ref" id="qmpRef">' + esc(order.ref) + "</div>" +
        '<div class="qmp-row"><button type="button" class="qmp-btn alt" data-qmp="copy-ref">انسخ المرجع</button>' +
        '<button type="button" class="qmp-btn ghost" data-qmp="new">طلب جديد</button></div>';
    }
    h += "<ol>" +
      "<li>حوّل <b>" + amount + " جنيه بالضبط</b> على رقم المحفظة اللي فوق.</li>" +
      "<li>اكتب المرجع" + (order ? ' <b dir="ltr">' + esc(order.ref) + "</b>" : " اللي هيظهرلك بعد إنشاء الطلب") + " في ملاحظة التحويل إن أمكن.</li>" +
      "<li>احتفظ برقم العملية اللي هيظهرلك بعد التحويل.</li>" +
      "<li>ابعت <b>المرجع + رقم العملية</b> للدعم (زرار واتساب اللي فوق في الشاشة دي).</li>" +
      "<li>التفعيل فقط بعد تحقق فهد من محفظته من المبلغ والوقت ورقم العملية — <b>مفيش تفعيل تلقائي</b>.</li>" +
      "</ol>" +
      '<div class="qmp-warn">صورة الإيصال لوحدها مش إثبات دفع ومش بتفعّل حاجة. ما تبعتش كلمة سر ولا كود تأكيد (OTP) ولا بيانات كارت لأي حد — الدعم مش هيطلبهم أبدًا.</div>';
    if (order && !order.txnId) {
      h += '<label style="display:block;font-weight:800;margin:14px 0 6px" for="qmpTxn">رقم العملية (اختياري — بيسجل طلب تحقق معلق بس، مش تفعيل)</label>' +
        '<input id="qmpTxn" inputmode="text" autocomplete="off" placeholder="مثال: رقم العملية من إشعار المحفظة">' +
        '<div class="qmp-row"><button type="button" class="qmp-btn" data-qmp="submit-txn">سجّل رقم العملية للتحقق</button></div>';
    } else if (order && order.txnId) {
      h += '<div class="qmp-warn" style="margin-top:12px">اتسجل رقم العملية على الطلب ده وهو دلوقتي <b>معلق مستني التحقق</b>. ده مش تفعيل — التفعيل بعد مراجعة فهد للمحفظة، ولو العملية صح هيوصلك مفتاح التفعيل من الدعم.</div>' +
        '<div class="qmp-row"><button type="button" class="qmp-btn ghost" data-qmp="new">طلب تحويل جديد</button></div>';
    }

    h += '<div class="qmp-msg" id="qmpMsg" role="status" aria-live="polite">' + esc(notice) + "</div>";

    if (state.orders.length) {
      h += '<div class="qmp-audit"><b>سجل طلباتك على الجهاز ده بس</b> — ده سجل محلي للمتابعة، مش سجل خادم ومش إثبات دفع ولا تفعيل.';
      state.orders.slice(-5).reverse().forEach(function (o) {
        h += "<div><b>" + esc(o.ref) + "</b> · " + esc(o.planName) + " · " + o.amount +
          ' ج · <span dir="ltr">' + esc(o.createdAt.slice(0, 16).replace("T", " ")) + "</span> · " + statusAr(o) + "</div>";
      });
      h += "</div>";
    }
    return h + "</section>";
  }

  function setMsg(text, isErr) {
    notice = text || "";
    var el = root.document && root.document.getElementById("qmpMsg");
    if (el) { el.textContent = notice; el.className = "qmp-msg" + (isErr ? " err" : ""); }
  }
  function rerender(msg, isErr) {
    var el = root.document && root.document.getElementById("qmpPanel");
    if (el) { var t = root.document.createElement("div"); t.innerHTML = panelHtml(); el.replaceWith(t.querySelector("section.qmp")); bind(); }
    if (msg) setMsg(msg, isErr);
  }
  function copyText(text, label) {
    function done(ok) {
      setMsg(ok ? "اتنسخ " + label + " ✓ الصقه في تطبيق المحفظة/الدعم."
                : "النسخ التلقائي فشل — اضغط مطولًا على " + label + " واختار «نسخ» يدويًا.", !ok);
    }
    if (root.navigator && root.navigator.clipboard && root.navigator.clipboard.writeText) {
      root.navigator.clipboard.writeText(text).then(function () { done(true); }, function () { fallback(); });
    } else fallback();
    function fallback() {
      try {
        var ta = root.document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        root.document.body.appendChild(ta); ta.select();
        var ok = root.document.execCommand("copy");
        ta.remove(); done(!!ok);
      } catch (e) { done(false); }
    }
  }

  function bind() {
    var panel = root.document && root.document.getElementById("qmpPanel");
    if (!panel || panel.__qmpBound) return;
    panel.__qmpBound = true;
    panel.addEventListener("click", function (ev) {
      var btn = ev.target.closest && ev.target.closest("[data-qmp]");
      if (!btn) return;
      var act = btn.getAttribute("data-qmp");
      var state = loadState();
      if (act === "plan") { selectedPlan = btn.getAttribute("data-plan"); notice = ""; rerender(); }
      else if (act === "copy-wallet") copyText(WALLET, "رقم المحفظة");
      else if (act === "copy-ref") {
        var o = activeOrder(state) || state.orders[state.orders.length - 1];
        if (o) copyText(o.ref, "المرجع"); else setMsg("مفيش مرجع لسه — أنشئ طلب تحويل الأول.", true);
      } else if (act === "create") {
        var r = createOrder(state, selectedPlan);
        if (r.ok) { saveState(state); rerender("اتعمل طلبك المعلق ومرجعك جاهز — حوّل المبلغ بالضبط واكتب المرجع في الملاحظة إن أمكن."); }
        else rerender(r.error, true);
      } else if (act === "new") {
        var prev = activeOrder(state) || state.orders[state.orders.length - 1];
        var r2 = createOrder(state, prev ? prev.planId : selectedPlan, { forceNew: true });
        if (r2.ok) { saveState(state); rerender("اتعمل طلب جديد بمرجع جديد، والطلب القديم اتعلّم إنه اتستبدل في السجل المحلي."); }
        else setMsg(r2.error, true);
      } else if (act === "submit-txn") {
        var input = root.document.getElementById("qmpTxn");
        var cur = activeOrder(state);
        var r3 = submitTxn(state, cur && cur.ref, input && input.value);
        if (r3.ok) { saveState(state); rerender("اتسجل رقم العملية — الطلب معلق مستني تحقق فهد من المحفظة. ده مش تفعيل."); }
        else setMsg(r3.error, true);
      }
    });
  }

  var api = {
    render: panelHtml, bind: bind,
    _pure: { PLANS: PLANS, planById: planById, validAmount: validAmount, genRef: genRef,
             emptyState: emptyState, activeOrder: activeOrder,
             createOrder: createOrder, submitTxn: submitTxn }
  };
  root.QManualPay = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
