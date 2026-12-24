/* QARAR — مكتبة إكسل (932KB) عند أول استخدام فعلي فقط.
   قبل كده كانت بتتحمل وقت الخمول حتى على شاشة الدخول؛ دلوقتي
   QEnsureXLSX() بترجع Promise والمستدعي بيستناها ثم يعيد المحاولة.
   CSV الخفيف يفضل متاح من غير تحميل المكتبة في المسارات اللي تدعمه. */
(function () {
  var pending = null;
  function load() {
    if (window.XLSX) return Promise.resolve(window.XLSX);
    if (pending) return pending;
    pending = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'js__vendor__xlsx.full.min.js?v=56e27b47';
      s.async = true;
      s.setAttribute('data-qxlsx', '1');
      /* مهلة صريحة: تحميل علق على شبكة ضعيفة ما يسيبش زرار الإكسل
         مستني للأبد — بيرفض برسالة عربية وpending بيتصفّر فالمحاولة
         اللي بعدها بتحمّل من جديد. بعد أول تحميل ناجح الـSW بيكاش
         الملف فبيشتغل أوفلاين؛ قبلها أوفلاين = رسالة صريحة مش صمت. */
      var timer = setTimeout(function () {
        pending = null;
        try { s.remove(); } catch (e) {}
        reject(new Error('تحميل مكتبة الإكسل خد وقت طويل — جرّب تاني أو صدّر CSV'));
      }, 25000);
      s.onload = function () {
        clearTimeout(timer);
        if (window.XLSX) resolve(window.XLSX);
        else { pending = null; reject(new Error('مكتبة الإكسل ما اشتغلتش بعد التحميل — جرّب تاني أو صدّر CSV')); }
      };
      s.onerror = function () {
        clearTimeout(timer); pending = null; s.remove();
        reject(new Error(navigator.onLine === false
          ? 'إنت أوفلاين ومكتبة الإكسل لسه ما اتحفظتش على الجهاز — وصّل النت مرة واحدة أو صدّر CSV'
          : 'تحميل مكتبة الإكسل فشل — جرّب تاني أو صدّر CSV'));
      };
      document.head.appendChild(s);
    });
    return pending;
  }
  window.QEnsureXLSX = load;
})();
