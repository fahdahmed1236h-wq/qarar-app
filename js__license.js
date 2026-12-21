/* QARAR 2 — الترخيص القديم (QR2) اتشال خلاص.
   الترخيص بقى نظام واحد بس: مفاتيح لوحة المالك (QRR) اللي بتتصدر من السيرفر وبتتحقق منه.
   الملف ده فاضل موجود عشان أي كود قديم بينادي QLic ما يقعش — كل الدوال بترجع "مفتوح" ومفيش أي قفل. */
(function () {
  function state() {
    return { plan: '—', daysLeft: 0, trialDays: 0, activated: false, locked: false, device: '', key: '', expiresAt: '', trialEndsAt: '' };
  }
  function ok() { return { ok: true, state: state() }; }
  window.QLic = {
    state: state,
    gate: function () { return { locked: false }; },
    bootGate: function () {},
    activate: ok,
    extend: ok,
    machineId: function () { return ''; },
    makeKey: function () { return ''; },
    validKey: function () { return { ok: false, msg: 'الترخيص بقى من السيرفر — مفيش مفاتيح محلية' }; },
    daysLeft: function () { return 0; }
  };
})();
