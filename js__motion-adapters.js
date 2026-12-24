/* QARAR — محولات موشن اختيارية (GSAP/Lottie/Rive)
   القاعدة: المحتوى كامل من غير أي مكتبة. المكتبات لا تُحمّل في
   أول فتح، ولا تُحمّل أصلًا إلا عند طلب مكوّن يحتاجها فعلًا.
   - GSAP (72KB): تايملاين نجاح/تسلسل معقد فقط.
   - Lottie light (168KB): لا يُحمّل إلا لما حالة فارغة تبان فعلًا على
     الشاشة (ومش reduced-motion/Save-Data/2g)، مع أصل أصلي
     assets__empty-lottie.json ‏(7.8KB، صندوق+عدسة+نقطة قرار).
     قبلها/بدلها SVG ثابت مرسوم فورًا — الحالة مفهومة من غير مكتبة.
     QMotion.emptyState(host,{title,body,actionLabel|actionHtml,onAction})
     أو في HTML: ‏<div data-q-empty data-title=".." data-body=".."></div>
   - Rive: العقد جاهز لكن الـruntime+WASM ‏(~3MB) غير مشحون؛ لا نضيفه
     إلا مع ملف .riv تفاعلي حقيقي يستحق الحجم. البديل الثابت يظهر.
   كل المسارات تحترم prefers-reduced-motion وSave-Data. */
(function () {
  'use strict';
  var loading = {};
  var seenSuccess = {};
  function reduced() {
    /* override الاختبار/المستخدم في QMotion يسبق النظام عشان يبقى مصدر واحد */
    if (window.QMotion && window.QMotion.isReduced) return !!window.QMotion.isReduced();
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function saveData() {
    var c = navigator.connection;
    return !!(c && (c.saveData || /^(slow-2g|2g)$/.test(c.effectiveType || '')));
  }
  function load(src, globalName) {
    if (window[globalName]) return Promise.resolve(window[globalName]);
    if (loading[src]) return loading[src];
    loading[src] = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = function () { window[globalName] ? resolve(window[globalName]) : reject(new Error(globalName + ' missing')); };
      s.onerror = function () { delete loading[src]; reject(new Error('motion load failed: ' + src)); };
      document.head.appendChild(s);
    });
    return loading[src];
  }
  function motionOff(host) {
    return !!(host.closest && host.closest('[data-q-motion="off"]'));
  }
  function success(host) {
    if (!host) return Promise.resolve(null);
    host.classList.add('q-motion-success');
    /* مخفي/موقوف صراحة: علامة ثابتة بس، لا بوب ولا تحميل GSAP على الفاضي */
    var still = reduced() || document.hidden || motionOff(host);
    if (!still) host.classList.add('q4-success-pop');
    if (host.getAttribute('aria-hidden') !== 'true') {
      host.setAttribute('role', 'img');
      if (!host.getAttribute('aria-label')) host.setAttribute('aria-label', 'تم بنجاح');
    }
    host.textContent = '';
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24'); svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('pathLength', '100'); path.setAttribute('d', 'M4 12.5l5 5L20 6.5');
    svg.appendChild(path); host.appendChild(svg);
    /* العلامة ثابتة وظاهرة من أول لحظة: نجاح العملية لا ينتظر مكتبة.
       Wave5: الرسم بـCSS stroke-dashoffset مرة واحدة (q5-check-draw)،
       بلا تحميل GSAP أصلًا — أخف على هاتف ضعيف وSave-Data، ونفس المعنى:
       صح بتترسم عند نجاح حقيقي فقط، ثم تفضل ثابتة. */
    path.style.strokeDashoffset = '0';
    if (!still && !saveData()) host.classList.add('q5-check-draw');
    return Promise.resolve(host);
  }
  /* خطأ/منع هادي: يفوّض لـQMotion.error (إطار ثابت 900ms، لا اهتزاز/بوب)
     لو محرك الموشن محمّل، وإلا نفس الكلاس مباشرة. signal:false يمنعه،
     والنقرة وحدها عمرها ما تستدعيه — الشاشة تستدعيه بعد رفض حقيقي بس. */
  function error(host, opts) {
    opts = opts || {};
    if (!host || !host.classList || opts.signal === false || document.hidden || motionOff(host)) return false;
    if (window.QMotion && window.QMotion.error) return window.QMotion.error(host, { signal: true, source: opts.source || 'adapter' });
    host.classList.remove('q4-success-pop');
    host.classList.add('q4-error-calm');
    setTimeout(function () { host.classList.remove('q4-error-calm'); }, 900);
    return true;
  }
  var LOTTIE_VENDOR = 'js__vendor__lottie-light.min.js?v=audit-motion-20261223';
  var EMPTY_ASSET = 'assets__empty-lottie.json?v=empty-lottie-20261223';
  function escapeHtml(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* actionHtml من كود الشاشة نفسها، بس بنشيل أي حاجة تنفيذية احتياطيًا:
     وسوم script/iframe/… وon* وروابط javascript:/data:. النصوص العادية
     (title/body/actionLabel) بتتهرب بالكامل بـescapeHtml فوق. */
  function sanitizeAction(html) {
    if (!html) return '';
    return String(html)
      .replace(/<\s*(script|iframe|object|style|form)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, '')
      .replace(/<\s*\/?\s*(script|iframe|object|embed|link|meta|style|form|base)\b[^>]*>/gi, '')
      .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
      .replace(/(href|src|xlink:href)\s*=\s*("|')\s*(?:javascript|data|vbscript):[^"']*\2/gi, '$1=$2#$2')
      .replace(/(href|src)\s*=\s*(?:javascript|data|vbscript):[^\s>]*/gi, '$1="#"');
  }
  /* بديل ثابت أصلي بنفس هوية الأصل المتحرك: صندوق مفتوح + عدسة بعلامة
     كورال + نقطة قرار، كريمي/كحلي/كورال، من غير نص. */
  function emptySvg() {
    return '<svg viewBox="0 0 240 180" aria-hidden="true" focusable="false" ' +
      'style="display:block;width:100%;height:auto">' +
      '<rect x="18" y="16" width="204" height="148" rx="30" fill="#FDEEE6"/>' +
      '<circle cx="38" cy="38" r="3.5" fill="#C7431F" opacity=".7"/>' +
      '<circle cx="204" cy="32" r="2.5" fill="#12233F" opacity=".55"/>' +
      '<circle cx="32" cy="138" r="2.5" fill="#12233F" opacity=".45"/>' +
      '<circle cx="208" cy="132" r="3" fill="#C7431F" opacity=".55"/>' +
      '<ellipse cx="108" cy="162" rx="64" ry="9" fill="#12233F" opacity=".12"/>' +
      '<polygon points="54,100 24,82 60,72 88,96" fill="#FDEEE6" stroke="#12233F" stroke-width="5" stroke-linejoin="round"/>' +
      '<polygon points="154,100 184,82 148,72 120,96" fill="#FDEEE6" stroke="#12233F" stroke-width="5" stroke-linejoin="round"/>' +
      '<ellipse cx="104" cy="99" rx="51" ry="12" fill="#12233F"/>' +
      '<polygon points="52,100 156,100 147,156 61,156" fill="#FFF8EE" stroke="#12233F" stroke-width="6" stroke-linejoin="round"/>' +
      '<rect x="94" y="102" width="20" height="52" rx="4" fill="#FDEEE6"/>' +
      '<circle cx="104" cy="130" r="6" fill="#C7431F"/>' +
      '<line x1="168" y1="114" x2="190" y2="136" stroke="#12233F" stroke-width="9" stroke-linecap="round"/>' +
      '<circle cx="150" cy="96" r="28" fill="#FFF8EE" fill-opacity=".92" stroke="#12233F" stroke-width="7"/>' +
      '<polyline points="139,97 147,105 162,87" fill="none" stroke="#C7431F" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<circle cx="104" cy="54" r="24" fill="none" stroke="#C7431F" stroke-width="3" opacity=".35"/>' +
      '<circle cx="104" cy="54" r="11" fill="#C7431F"/>' +
      '<circle cx="101" cy="51" r="4" fill="#FFFFFF" opacity=".9"/>' +
      '</svg>';
  }
  /* إيقاف أي أنيميشن بره الشاشة أو والتبويب مخفي، واستئنافه لما يرجع. */
  function watchVisibility(host, anim, state) {
    state = state || {};
    if (state.intersecting == null) state.intersecting = true;
    function sync() {
      if (!anim) return;
      var play = state.intersecting && !document.hidden && !reduced();
      try { if (play) anim.play(); else anim.pause(); } catch (e) { /* ثابت */ }
    }
    var io = null;
    if (window.IntersectionObserver) {
      io = new IntersectionObserver(function (entries) {
        state.intersecting = !!(entries[0] && entries[0].isIntersecting);
        sync();
      }, { threshold: 0.12 });
      io.observe(host);
    }
    document.addEventListener('visibilitychange', sync);
    sync();
    return function () {
      if (io) io.disconnect();
      document.removeEventListener('visibilitychange', sync);
    };
  }
  function lottie(host, animationData, opts) {
    if (!host || !animationData) return Promise.resolve(null);
    opts = opts || {};
    host.classList.add('q-motion-lottie');
    if (reduced() || saveData()) { host.setAttribute('data-q-motion-static', '1'); return Promise.resolve(null); }
    return load(LOTTIE_VENDOR, 'lottie').then(function (player) {
      var anim = player.loadAnimation({
        container: host, renderer: 'svg', loop: !!opts.loop, autoplay: true,
        animationData: animationData,
        rendererSettings: { preserveAspectRatio: 'xMidYMid meet' }
      });
      anim._qMotionCleanup = watchVisibility(host, anim);
      return anim;
    }).catch(function () { host.setAttribute('data-q-motion-static', '1'); return null; });
  }
  /* حالة فارغة كاملة: SVG+نص فورًا، وLottie تحسين كسول بعد الظهور فقط.
     بترجع handle {el, ready:Promise<anim|null>, animation, destroy()}.
     opts.animate=false أو reduced/Save-Data/2g = ثابت نهائي بلا تحميل. */
  function emptyState(host, opts) {
    if (!host) return null;
    opts = opts || {};
    if (host._qEmptyDestroy) host._qEmptyDestroy();
    var title = opts.title || 'مفيش حاجة هنا لسه';
    var body = opts.body || '';
    var action = opts.actionHtml ? sanitizeAction(opts.actionHtml)
      : (opts.actionLabel
        ? '<button type="button" class="q-empty-action" data-q-empty-action ' +
          'style="min-height:44px;padding:10px 22px;border:0;border-radius:999px;cursor:pointer;' +
          'background:var(--action,#C7431F);color:#fff;font:inherit;font-weight:800">' +
          escapeHtml(opts.actionLabel) + '</button>'
        : '');
    host.classList.add('q-empty-host');
    host.removeAttribute('data-q-motion-static');
    host.innerHTML =
      '<div class="q-empty" role="status" style="text-align:center;padding:28px 20px;' +
        'color:var(--ink,#12233F);font-family:inherit">' +
        '<div class="q-empty-art" aria-hidden="true" style="position:relative;' +
          'width:min(220px,72vw);margin:0 auto 14px;aspect-ratio:4/3">' +
          '<div class="q-empty-svg">' + emptySvg() + '</div>' +
          '<div class="q-empty-lottie" style="position:absolute;inset:0"></div>' +
        '</div>' +
        '<div class="q-empty-title" style="font-size:17px;font-weight:800;line-height:1.5">' +
          escapeHtml(title) + '</div>' +
        (body ? '<div class="q-empty-body" style="margin-top:6px;font-size:14px;line-height:1.7;' +
          'color:var(--ink-2,#12233F)">' + escapeHtml(body) + '</div>' : '') +
        (action ? '<div class="q-empty-action-wrap" style="margin-top:16px">' + action + '</div>' : '') +
      '</div>';
    var art = host.querySelector('.q-empty-art');
    var svgWrap = host.querySelector('.q-empty-svg');
    var mount = host.querySelector('.q-empty-lottie');
    var destroyed = false, anim = null, cleanupWatch = null, gateIo = null, started = false;
    var resolveReady;
    var ready = new Promise(function (resolve) { resolveReady = resolve; });
    function onActionClick(e) {
      if (opts.onAction && e.target.closest && e.target.closest('[data-q-empty-action]')) opts.onAction(e);
    }
    if (opts.onAction) host.addEventListener('click', onActionClick);
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      if (gateIo) { gateIo.disconnect(); gateIo = null; }
      if (cleanupWatch) { cleanupWatch(); cleanupWatch = null; }
      if (anim) { try { anim.destroy(); } catch (e) { /* خلاص */ } anim = null; }
      if (opts.onAction) host.removeEventListener('click', onActionClick);
      if (host._qEmptyDestroy === destroy) host._qEmptyDestroy = null;
      resolveReady(null);
    }
    host._qEmptyDestroy = destroy;
    function staticReason() {
      if (opts.animate === false) return 'animate-off';
      if (reduced()) return 'reduced-motion';
      if (saveData()) return 'save-data';
      if (!window.fetch) return 'no-fetch';
      return '';
    }
    function start() {
      if (destroyed || started) return;
      var reason = staticReason();
      if (reason) { host.setAttribute('data-q-motion-static', reason); resolveReady(null); return; }
      if (document.hidden) { /* نستنى التبويب يبان، من غير تحميل في الخلفية */
        document.addEventListener('visibilitychange', function once() {
          if (document.hidden) return;
          document.removeEventListener('visibilitychange', once);
          start();
        });
        return;
      }
      started = true;
      Promise.all([
        load(LOTTIE_VENDOR, 'lottie'),
        fetch(opts.assetUrl || EMPTY_ASSET).then(function (r) {
          if (!r.ok) throw new Error('empty asset ' + r.status);
          return r.json();
        })
      ]).then(function (res) {
        if (destroyed || host.isConnected === false) { resolveReady(null); return; }
        anim = res[0].loadAnimation({
          container: mount, renderer: 'svg', loop: false, autoplay: true, /* Wave5: مرة واحدة ثم ثابت — لا حركة مكررة تزاحم القراءة */
          animationData: res[1],
          rendererSettings: { preserveAspectRatio: 'xMidYMid meet' }
        });
        var shown = false;
        function show() { /* منخفيش الثابت غير لما المتحرك يرسم فعلًا */
          if (shown || destroyed || !mount.firstChild) return;
          shown = true;
          svgWrap.style.visibility = 'hidden';
          host.setAttribute('data-q-motion', 'lottie');
        }
        if (anim.addEventListener) {
          anim.addEventListener('DOMLoaded', show);
          anim.addEventListener('data_ready', show);
        }
        setTimeout(show, 600);
        cleanupWatch = watchVisibility(art, anim, { intersecting: true });
        resolveReady(anim);
      }).catch(function () {
        host.setAttribute('data-q-motion-static', 'lottie-failed');
        resolveReady(null);
      });
    }
    var reason = staticReason();
    if (reason) {
      host.setAttribute('data-q-motion-static', reason);
      resolveReady(null);
    } else if (window.IntersectionObserver) {
      /* البوابة: صفر تحميل vendor/أصل قبل ما الحالة تبان على الشاشة */
      gateIo = new IntersectionObserver(function (entries) {
        if (entries[0] && entries[0].isIntersecting) {
          gateIo.disconnect(); gateIo = null; start();
        }
      }, { threshold: 0.12 });
      gateIo.observe(host);
    } else {
      start();
    }
    return {
      el: host, ready: ready, destroy: destroy,
      get animation() { return anim; }
    };
  }
  function rive(canvas, src) {
    /* لا runtime وهمي: لو مفيش أصل .riv ومكتبة مشحونة بقرار صريح،
       نسيب البديل الثابت اللي المتصل رسمه ونرجع سبب واضح. */
    if (!canvas || !src || !window.rive || !window.rive.Rive) {
      if (canvas) canvas.setAttribute('data-q-motion-static', 'rive-runtime-not-bundled');
      return Promise.resolve(null);
    }
    if (reduced() || saveData()) return Promise.resolve(null);
    return Promise.resolve(new window.rive.Rive({ canvas: canvas, src: src, autoplay: true }));
  }
  function enhance(root) {
    var scope = root || document;
    Array.prototype.forEach.call(scope.querySelectorAll('[data-q-motion="success"]'), function (el) {
      if (!el.dataset.qMotionDone) { el.dataset.qMotionDone = '1'; success(el); }
    });
    /* data-q-success="1" إشارة نجاح صريحة من الشاشة: نبضة q4 مرة واحدة،
       من غير ما نمسح محتوى العنصر زي success() بتاعة أيقونة الصح */
    Array.prototype.forEach.call(scope.querySelectorAll('[data-q-success="1"]'), function (el) {
      if (el.dataset.q4SuccessDone) return;
      el.dataset.q4SuccessDone = '1';
      if (window.QMotion && window.QMotion.success) window.QMotion.success(el, { signal: true, source: 'dom' });
    });
    /* data-q-error="1" إشارة رفض/منع صريحة: حالة هادية مرة واحدة */
    Array.prototype.forEach.call(scope.querySelectorAll('[data-q-error="1"]'), function (el) {
      if (el.dataset.q4ErrorDone) return;
      el.dataset.q4ErrorDone = '1';
      error(el, { signal: true, source: 'dom' });
    });
    Array.prototype.forEach.call(scope.querySelectorAll('[data-q-empty]'), function (el) {
      if (!el.dataset.qEmptyDone) {
        el.dataset.qEmptyDone = '1';
        emptyState(el, {
          title: el.getAttribute('data-title') || undefined,
          body: el.getAttribute('data-body') || '',
          actionLabel: el.getAttribute('data-action-label') || ''
        });
      }
    });
  }
  window.QMotion = window.QMotion || {};
  if (!window.QMotion.success) window.QMotion.success = function (el) { return success(el); };
  window.QMotion.emptyState = emptyState;
  window.QMotion.escapeHtml = escapeHtml;
  window.QMotionAdapters = {
    success: success, error: error, lottie: lottie, rive: rive, enhance: enhance,
    emptyState: emptyState, emptySvg: emptySvg,
    escapeHtml: escapeHtml, sanitizeAction: sanitizeAction,
    reduced: reduced, saveData: saveData,
    emptyAsset: EMPTY_ASSET,
    budgets: {
      gsapBytes: 73357, lottieLightBytes: 168394, emptyAssetBytes: 7876,
      riveBundled: false
    }
  };
  document.addEventListener('DOMContentLoaded', function () {
    enhance(document);
    var view = document.getElementById('view'), timer = null;
    if (view && window.MutationObserver) {
      new MutationObserver(function (records) {
        var relevant = records.some(function (r) {
          return Array.prototype.some.call(r.addedNodes, function (n) {
            /* إشارات النجاح/الخطأ الديناميكية لازم تولّع المسحة زي الباقي،
               وإلا data-q-success بره مسار #view عمره ما يتحرك */
            return n.nodeType === 1 && ((n.matches && n.matches('[data-q-motion],[data-q-empty],[data-q-success="1"],[data-q-error="1"]')) ||
              (n.querySelector && n.querySelector('[data-q-motion],[data-q-empty],[data-q-success="1"],[data-q-error="1"]')));
          });
        });
        if (!relevant) return;
        clearTimeout(timer);
        timer = setTimeout(function () { enhance(view); }, 60);
      }).observe(view, { childList: true, subtree: true });
    }
  });
})();
