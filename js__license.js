/* QARAR 2 — الترخيص والقفل: مدة تجربة، مفتاح تنشيط، وقفل التطبيق لما ينتهي.
   الترخيص محلي (مفيش سيرفر): المفتاح بيتحقق منه بحساب، وبيتخزن مع بصمة الجهاز. */
(function () {
  function load(k, dflt) { try { return window.QStore.kv(k) || dflt; } catch (e) { return dflt; } }
  function save(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} return v; }
  function num(v) { var n = Number(String(v == null ? '' : v).replace(/[^\d.-]/g, '')); return isFinite(n) ? n : 0; }
  function nowIso() { return new Date().toISOString(); }
  function dayMs() { return 86400000; }
  function audit(t, m) { try { if (window.QSec) window.QSec.audit(t, m || {}); } catch (e) {} }

  /* بصمة الجهاز: رقم عشوائي ثابت في التخزين + بصمة خفيفة من المتصفح */
  function machineId() {
    var d = load('license.device', null);
    if (!d || !d.id) {
      var rnd = Math.random().toString(36).slice(2, 10).toUpperCase();
      d = { id: 'DEV-' + rnd, at: nowIso() };
      save('license.device', d);
    }
    var fp = 0, s = (navigator.userAgent || '') + (navigator.language || '') + (screen.width + 'x' + screen.height);
    for (var i = 0; i < s.length; i++) fp = (fp * 31 + s.charCodeAt(i)) % 99991;
    return d.id + '-' + String(fp).padStart(5, '0');
  }

  /* مفتاح: QR2-XXXXXXXX-CC — CC مجموع تحقق من الأرقام والحروف */
  function checksumOf(part) {
    var sum = 0;
    for (var i = 0; i < part.length; i++) sum += part.charCodeAt(i) * (i + 3);
    return String(sum % 97).padStart(2, '0');
  }
  function makeKey(seed) {
    var part = String(seed || Math.random().toString(36).slice(2, 10)).toUpperCase().slice(0, 8).padEnd(8, 'X');
    return 'QR2-' + part + '-' + checksumOf(part);
  }
  function validKey(key) {
    var k = String(key || '').trim().toUpperCase();
    var m = k.match(/^QR2-([A-Z0-9]{8})-(\d{2})$/);
    if (!m) return { ok: false, msg: 'صيغة المفتاح غلط — الشكل: QR2-XXXXXXXX-00' };
    if (checksumOf(m[1]) !== m[2]) return { ok: false, msg: 'المفتاح مش صحيح (مجموع التحقق)' };
    return { ok: true, part: m[1] };
  }

  function get() {
    var d = load('license', null);
    if (!d) {
      d = { trialStartedAt: nowIso(), trialDays: 14, activated: false, key: '', plan: 'تجربة', expiresAt: '' };
      save('license', d);
    }
    if (d.trialDays == null) d.trialDays = 14;
    return d;
  }
  function daysLeft() {
    var d = get();
    if (d.activated && d.expiresAt) return Math.ceil((new Date(d.expiresAt).getTime() - Date.now()) / dayMs());
    var end = new Date(d.trialStartedAt).getTime() + num(d.trialDays) * dayMs();
    return Math.ceil((end - Date.now()) / dayMs());
  }
  function state() {
    var d = get(), left = daysLeft();
    return { activated: !!d.activated, plan: d.activated ? (d.plan || 'مرخّص') : 'تجربة', daysLeft: left,
      expiresAt: d.activated ? d.expiresAt : '', trialEndsAt: new Date(new Date(d.trialStartedAt).getTime() + num(d.trialDays) * dayMs()).toISOString(),
      locked: left <= 0, device: machineId(), key: d.activated ? d.key : '' };
  }
  function activate(key, plan) {
    var v = validKey(key);
    if (!v.ok) return v;
    var d = get();
    d.activated = true; d.key = String(key).trim().toUpperCase(); d.plan = plan || 'سنوي';
    d.activatedAt = nowIso();
    d.expiresAt = new Date(Date.now() + 365 * dayMs()).toISOString();
    save('license', d);
    audit('تنشيط ترخيص ' + d.plan + ' على ' + machineId(), { module: 'license' });
    return { ok: true, state: state() };
  }
  function extend(days) {
    var d = get();
    if (!d.activated) return { ok: false, msg: 'فعّل الأول' };
    d.expiresAt = new Date(new Date(d.expiresAt).getTime() + num(days) * dayMs()).toISOString();
    save('license', d);
    return { ok: true, state: state() };
  }
  /* القفل: بيمنع الاستخدام لما المدة تخلص، ويسيب التنشيط بس */
  function gate() {
    var st = state();
    if (!st.locked) return { locked: false };
    var view = document.getElementById('view');
    if (!view) return { locked: true };
    if (view.getAttribute('data-locked') === '1') return { locked: true };
    view.setAttribute('data-locked', '1');
    view.innerHTML = '<div class="qm-note bad" style="margin:12px 0">انتهت مدة الترخيص (' + esc(st.plan) + '). التطبيق مقفول لحد التنشيط — بياناتك محفوظة زي ما هي.</div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;max-width:640px">' +
      '<label><div class="fl">بصمة الجهاز</div><input class="input" value="' + esc(st.device) + '" readonly></label>' +
      '<label><div class="fl">مفتاح التنشيط</div><input class="input" id="__lkKey" placeholder="QR2-XXXXXXXX-00"></label></div>' +
      '<button class="btn sm primary" id="__lkGo" style="margin-top:8px">فعّل</button>' +
      '<div id="__lkMsg" class="qdate-hint"></div>';
    var btn = document.getElementById('__lkGo');
    if (btn) btn.onclick = function () {
      var r = activate(document.getElementById('__lkKey').value);
      var m = document.getElementById('__lkMsg');
      if (!r.ok) { m.textContent = r.msg; m.className = 'qdate-hint bad'; return; }
      view.removeAttribute('data-locked');
      location.reload();
    };
    var side = document.querySelector('aside, .sidebar, nav');
    if (side) side.style.pointerEvents = 'none';
    return { locked: true };
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* بوابة تلقائية: بتتنفذ بعد ما الواجهة تترسم، وبتمنع الاستخدام بس — البيانات ماتتمسحش */
  function bootGate() {
    try { if (state().locked) gate(); } catch (e) {}
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('load', function () { setTimeout(bootGate, 700); });
    document.addEventListener('click', function () { setTimeout(bootGate, 150); }, true);
  }

  window.QLic = { state: state, gate: gate, bootGate: bootGate, activate: activate, extend: extend, gate: gate, machineId: machineId, makeKey: makeKey, validKey: validKey, daysLeft: daysLeft };
})();
