/* QARAR 2 — مساحة تخزين مستقلة لنسخة العائلة.
   النسختين (العامة والأسرة) بيتحموا من نفس الأصل، يعني نفس الـlocalStorage ونفس الـIndexedDB.
   الملف ده بيخلي نسخة العائلة تقرا وتكتب في مساحة خاصة بيها لوحدها (بادئة qarar2fam)
   من غير ما أي ملف تاني يتغير: كل الكود بيكمل شغال بنفس المفاتيح القديمة زي ما هو،
   والترجمة بتحصل هنا بس. على النسخة العامة الملف ده مش بيعمل أي حاجة. */
(function () {
  'use strict';
  if (window.QEDITION !== 'family') return;

  var ROOT = 'qarar2', FAM = 'qarar2fam';
  var LS = window.localStorage;
  var SP = window.Storage && Storage.prototype;
  if (!LS || !SP) return;

  var nGet = SP.getItem, nSet = SP.setItem, nRem = SP.removeItem, nKey = SP.key, nClear = SP.clear;
  var lenDesc = Object.getOwnPropertyDescriptor(SP, 'length');
  var lenGet = (lenDesc && lenDesc.get) || function () { return 0; };

  function phys(k) {
    k = String(k == null ? '' : k);
    if (k.indexOf(FAM) === 0) return k;
    if (k.indexOf(ROOT) === 0) return FAM + k.slice(ROOT.length);
    return null;
  }
  function logi(p) {
    p = String(p == null ? '' : p);
    if (p.indexOf(FAM) === 0) return ROOT + p.slice(FAM.length);
    return null;
  }
  function physKeys() {
    var out = [], len = 0;
    try { len = lenGet.call(LS) || 0; } catch (e) { len = 0; }
    for (var i = 0; i < len; i++) {
      var k = null;
      try { k = nKey.call(LS, i); } catch (e) { k = null; }
      if (k && k.indexOf(FAM) === 0) out.push(k);
    }
    return out;
  }

  SP.getItem = function (k) {
    if (this !== LS) return nGet.call(this, k);
    var p = phys(k);
    return p === null ? nGet.call(this, k) : nGet.call(this, p);
  };
  SP.setItem = function (k, v) {
    if (this !== LS) return nSet.call(this, k, v);
    var p = phys(k);
    return p === null ? nSet.call(this, k, v) : nSet.call(this, p, v);
  };
  SP.removeItem = function (k) {
    if (this !== LS) return nRem.call(this, k);
    var p = phys(k);
    return p === null ? nRem.call(this, k) : nRem.call(this, p);
  };
  SP.clear = function () {
    if (this !== LS) return nClear.call(this);
    var ks = physKeys();
    for (var i = 0; i < ks.length; i++) { try { nRem.call(LS, ks[i]); } catch (e) {} }
  };
  SP.key = function (i) {
    if (this !== LS) return nKey.call(this, i);
    var ks = physKeys();
    var k = ks[Number(i) || 0];
    return k ? logi(k) : null;
  };
  try {
    Object.defineProperty(SP, 'length', {
      configurable: true,
      get: function () { return this === LS ? physKeys().length : lenGet.call(this); }
    });
  } catch (e) {}

  /* نفس الفصل لقواعد IndexedDB: qarar2 → qarar2fam، qarar2-media → qarar2fam-media */
  try {
    var IDB = window.indexedDB;
    if (IDB && IDB.open) {
      var oOpen = IDB.open.bind(IDB);
      var oDel = IDB.deleteDatabase ? IDB.deleteDatabase.bind(IDB) : null;
      var dbName = function (n) {
        n = String(n == null ? '' : n);
        if (n.indexOf(FAM) === 0) return n;
        if (n.indexOf(ROOT) === 0) return FAM + n.slice(ROOT.length);
        return n;
      };
      IDB.open = function (n, v) {
        var x = dbName(n);
        return arguments.length > 1 ? oOpen(x, v) : oOpen(x);
      };
      if (oDel) IDB.deleteDatabase = function (n) { return oDel(dbName(n)); };
    }
  } catch (e) {}

  window.QNS = {
    family: true, prefix: FAM,
    phys: phys, logical: logi,
    keys: function () { return physKeys().map(logi); }
  };
})();
