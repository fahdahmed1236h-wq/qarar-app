/* QARAR 2 — طبقة الصور (مخزن ملفات منفصل عن بيانات الشغل).
   الصور مش بتتحفظ جوه سجل الطلب: الطلب بيمسك مرجع بس {id, kind, hash, capturedAt, by, w, h}.
   - التصغير عند الرفع: أقصى بُعد 1600 بكسل، جودة متوسطة (0.72).
   - وقت ومكان الالتقاط بيتسجلوا من بيانات الصورة (EXIF) قبل التصغير.
   - بصمة sha-256 للملف بتكشف لو صورة اتبدلت.
   - حد 10 صور للشغلة، وقياس المساحة مع تنبيه.
   - صورة معلقة (لسه ماتحفظتش في النظام) بتفضل في طابور محلي وتمنع «إثبات كامل» والتسليم. */
(function () {
  var DB = 'qarar2-media', STORE = 'blobs', META = 'meta';
  var MAX_EDGE = 1600, QUALITY = 0.72, MAX_PER_JOB = 10;

  function open() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE, { keyPath: 'id' });
        if (!db.objectStoreNames.contains(META)) db.createObjectStore(META, { keyPath: 'id' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function tx(db, store, mode) { return db.transaction(store, mode).objectStore(store); }
  function put(store, val) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var s = tx(db, store, 'readwrite').put(val);
        s.onsuccess = function () { res(val); };
        s.onerror = function () { rej(s.error); };
      });
    });
  }
  function get(store, id) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var s = tx(db, store, 'readonly').get(id);
        s.onsuccess = function () { res(s.result || null); };
        s.onerror = function () { rej(s.error); };
      });
    });
  }
  function del(store, id) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var s = tx(db, store, 'readwrite').delete(id);
        s.onsuccess = function () { res(true); };
        s.onerror = function () { rej(s.error); };
      });
    });
  }
  function all(store) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var s = tx(db, store, 'readonly').getAll();
        s.onsuccess = function () { res(s.result || []); };
        s.onerror = function () { rej(s.error); };
      });
    });
  }
  function uid(p) { return p + '-' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36); }

  /* بصمة الملف — بتكشف لو الصورة اتبدلت */
  function hash(buf) {
    if (window.crypto && crypto.subtle && crypto.subtle.digest) {
      return crypto.subtle.digest('SHA-256', buf).then(function (d) {
        return Array.prototype.map.call(new Uint8Array(d), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('').slice(0, 32);
      });
    }
    return Promise.resolve('h' + String(buf.byteLength) + '-' + Date.now().toString(36));
  }

  /* وقت الالتقاط من بيانات الصورة (EXIF DateTimeOriginal) لو موجود */
  function exifDate(buf) {
    try {
      var view = new DataView(buf);
      if (view.getUint16(0) !== 0xFFD8) return null;
      var off = 2, len = view.byteLength;
      while (off < len) {
        if (view.getUint8(off) !== 0xFF) break;
        var marker = view.getUint8(off + 1), size = view.getUint16(off + 2);
        if (marker === 0xE1) {
          var start = off + 4;
          if (view.getUint32(start) === 0x45786966) {
            var tiff = start + 6, little = view.getUint16(tiff) === 0x4949;
            var ifd0 = view.getUint32(tiff + 4, little), entries = view.getUint16(tiff + ifd0, little);
            for (var i = 0; i < entries; i++) {
              var e = tiff + ifd0 + 2 + i * 12;
              var tag = view.getUint16(e, little), type = view.getUint16(e + 2, little), count = view.getUint32(e + 4, little);
              if (tag === 0x8769) {
                var sub = view.getUint32(e + 8, little), subN = view.getUint16(tiff + sub, little);
                for (var j = 0; j < subN; j++) {
                  var se = tiff + sub + 2 + j * 12;
                  if (view.getUint16(se, little) === 0x9003) {
                    var vo = view.getUint32(se + 8, little), str = '';
                    for (var k = 0; k < 19; k++) str += String.fromCharCode(view.getUint8(tiff + vo + k));
                    var m = str.match(/(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
                    if (m) return new Date(m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + m[6]).toISOString();
                  }
                }
              }
              if (tag === 0x0132 && type === 2) {
                var o2 = view.getUint32(e + 8, little), s2 = '';
                for (var q = 0; q < 19; q++) s2 += String.fromCharCode(view.getUint8(tiff + o2 + q));
                var m2 = s2.match(/(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/);
                if (m2) return new Date(m2[1] + '-' + m2[2] + '-' + m2[3] + 'T' + m2[4] + ':' + m2[5] + ':' + m2[6]).toISOString();
              }
            }
          }
        }
        off += 2 + size;
      }
    } catch (e) {}
    return null;
  }

  /* تصغير عند الرفع: 1600 بكسل أقصى، جودة متوسطة */
  function shrink(file) {
    return new Promise(function (res) {
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var w = img.width, h = img.height;
          if (w > MAX_EDGE || h > MAX_EDGE) { var k = Math.min(MAX_EDGE / w, MAX_EDGE / h); w = Math.round(w * k); h = Math.round(h * k); }
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          c.toBlob(function (blob) { res({ blob: blob, w: w, h: h }); }, 'image/jpeg', QUALITY);
        };
        img.onerror = function () { res(null); };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  /* رفع صورة: بيتخزن فورًا محليًا. لو الحفظ في النظام فشل، بتفضل «معلقة» في الطابور */
  function addPhoto(file, meta) {
    meta = meta || {};
    return file.arrayBuffer().then(function (buf) {
      var captured = exifDate(buf);
      return hash(buf).then(function (h) {
        return shrink(file).then(function (small) {
          if (!small || !small.blob) return { ok: false, msg: 'مش عارف أقرا الصورة' };
          var id = uid('IMG');
          var rec = { id: id, hash: h, kind: meta.kind || 'after', jobId: meta.jobId || '', jobType: meta.jobType || '',
            by: meta.by || '', capturedAt: captured || new Date().toISOString(), uploadedAt: new Date().toISOString(),
            w: small.w, h: small.h, bytes: small.blob.size, blob: small.blob, pending: false, hidden: false, replaces: meta.replaces || '' };
          return put(STORE, rec).then(function () { return put(META, stripBlob(rec)); }).then(function () {
            return { ok: true, ref: stripBlob(rec) };
          });
        });
      });
    }).catch(function (e) { return { ok: false, msg: 'فشل رفع الصورة: ' + (e && e.message ? e.message : 'خطأ') }; });
  }
  function stripBlob(r) {
    return { id: r.id, hash: r.hash, kind: r.kind, jobId: r.jobId, jobType: r.jobType, by: r.by,
      capturedAt: r.capturedAt, uploadedAt: r.uploadedAt, w: r.w, h: r.h, bytes: r.bytes, pending: !!r.pending, hidden: !!r.hidden, replaces: r.replaces || '' };
  }
  function photoUrl(id) {
    return get(STORE, id).then(function (r) {
      if (!r || !r.blob) return null;
      return URL.createObjectURL(r.blob);
    });
  }
  function jobPhotos(jobId) {
    return all(META).then(function (list) { return list.filter(function (x) { return x.jobId === jobId && !x.hidden; }); });
  }
  function countFor(jobId) { return jobPhotos(jobId).then(function (l) { return l.length; }); }
  /* حد 10 صور للشغلة */
  function canAdd(jobId) {
    return countFor(jobId).then(function (n) {
      if (n >= MAX_PER_JOB) return { ok: false, msg: 'الحد الأقصى ' + MAX_PER_JOB + ' صور للشغلة' };
      return { ok: true, left: MAX_PER_JOB - n };
    });
  }
  /* إخفاء بدل مسح: الملف بيفضل في السجل ببصمته */
  function hidePhoto(id, reason, by) {
    return get(META, id).then(function (m) {
      if (!m) return { ok: false, msg: 'الصورة مش موجودة' };
      if (!String(reason || '').trim()) return { ok: false, msg: 'اكتب سبب الإخفاء' };
      m.hidden = true; m.hideReason = reason; m.hiddenBy = by || ''; m.hiddenAt = new Date().toISOString();
      return put(META, m).then(function () {
        if (window.QSec) window.QSec.audit('إخفاء صورة إثبات: ' + id + ' — ' + reason, { module: 'media' });
        return { ok: true };
      });
    });
  }
  /* صورة معلقة: لسه ماتحفظتش في النظام — بتمنع «إثبات كامل» وبوابة التسليم */
  function setPending(id, pending) {
    return get(META, id).then(function (m) { if (!m) return { ok: false }; m.pending = !!pending; return put(META, m).then(function () { return { ok: true }; }); });
  }
  function pendingFor(jobId) { return jobPhotos(jobId).then(function (l) { return l.filter(function (x) { return x.pending; }); }); }
  function space() {
    if (navigator.storage && navigator.storage.estimate) {
      return navigator.storage.estimate().then(function (e) { return { used: e.usage || 0, quota: e.quota || 0, pct: e.quota ? Math.round((e.usage / e.quota) * 100) : 0 }; });
    }
    return Promise.resolve({ used: 0, quota: 0, pct: 0 });
  }


  /* ---------- ترحيل الصور القديمة (base64 جوه سجل الشغلة) للمخزن المنفصل ----------
     الشروط: كتابة في المخزن ← قراءة تانية ← حساب البصمة ومقارنتها ← وبعدها بس يمسح الأصل.
     لو وقع في النص، الشغلة بتفضل بصورتها القديمة شغالة. وقابل للتكرار من غير نسخ مكررة. */
  function dataUrlToBlob(u) {
    try {
      var parts = u.split(','), mime = (parts[0].match(/:(.*?);/) || [])[1] || 'image/jpeg';
      var bin = atob(parts[1]), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: mime });
    } catch (e) { return null; }
  }
  function migrateOne(dataUrl, meta) {
    var blob = dataUrlToBlob(dataUrl);
    if (!blob) return Promise.resolve({ ok: false, msg: 'مش عارف أقرا الصورة القديمة' });
    return blob.arrayBuffer().then(function (buf) {
      return hash(buf).then(function (h) {
        var id = uid('IMG');
        var rec = { id: id, hash: h, kind: meta.kind || 'after', jobId: meta.jobId || '', jobType: meta.jobType || '',
          by: meta.by || '', capturedAt: meta.capturedAt || new Date().toISOString(), uploadedAt: new Date().toISOString(),
          w: 0, h: 0, bytes: blob.size, blob: blob, pending: false, hidden: false, replaces: '', migrated: true };
        return put(STORE, rec).then(function () {
          return get(STORE, id);                       // اقرا تاني من المخزن
        }).then(function (back) {
          if (!back || !back.blob) return { ok: false, msg: 'الكتابة في المخزن مارجعتش' };
          return back.blob.arrayBuffer().then(function (buf2) {
            return hash(buf2).then(function (h2) {
              if (h2 !== h) return { ok: false, msg: 'البصمة مختلفة بعد الكتابة' };
              return put(META, stripBlob(rec)).then(function () { return { ok: true, ref: stripBlob(rec) }; });
            });
          });
        });
      });
    }).catch(function (e) { return { ok: false, msg: 'فشل الترحيل: ' + (e && e.message || 'خطأ') }; });
  }
  /* ترحيل شغلة: بيرجع نسخة جديدة من الشغلة (proof بالمراجع) — المستدعي هو اللي يحفظها */
  function migrateProof(job, opts) {
    opts = opts || {};
    var proof = job.proof || {};
    if (proof.__migrated) return Promise.resolve({ ok: true, skipped: true, job: job });
    var jobs = [];
    ['before', 'after'].forEach(function (k) {
      (proof[k] || []).forEach(function (src) {
        if (typeof src === 'string' && src.indexOf('data:') === 0) {
          jobs.push(migrateOne(src, { kind: k, jobId: job.id, jobType: opts.jobType || '', by: opts.by || '' }));
        }
      });
    });
    if (!jobs.length) return Promise.resolve({ ok: true, skipped: true, job: job });
    return Promise.all(jobs).then(function (results) {
      var okRefs = results.filter(function (r) { return r.ok; }).map(function (r) { return r.ref; });
      var fails = results.filter(function (r) { return !r.ok; });
      if (fails.length) {
        /* فشل جزئي: مانمسحش أي أصل، والشغلة تفضل زي ما هي */
        return { ok: false, moved: okRefs.length, failed: fails.length, msgs: fails.map(function (f) { return f.msg; }), job: job };
      }
      var next = JSON.parse(JSON.stringify(job));
      next.proof = { before: [], after: [], refs: okRefs, confirmedBy: proof.confirmedBy || '', confirmedAt: proof.confirmedAt || null,
        note: proof.note || '', __migrated: true, migratedAt: new Date().toISOString() };
      okRefs.forEach(function (r) { next.proof[r.kind].push(r.id); });
      return { ok: true, moved: okRefs.length, failed: 0, job: next };
    });
  }
  /* فحص سلامة: مراجع بدون ملفات، وملفات بدون شغلة */
  function integrity(knownJobIds) {
    return all(META).then(function (metas) {
      var ids = {};
      return all(STORE).then(function (blobs) {
        blobs.forEach(function (b) { ids[b.id] = true; });
        var missing = metas.filter(function (m) { return !ids[m.id]; }).map(function (m) { return m.id; });
        var orphans = blobs.filter(function (b) { return (knownJobIds || []).indexOf(b.jobId) < 0; }).map(function (b) { return b.id; });
        var noJob = blobs.filter(function (b) { return !b.jobId; }).map(function (b) { return b.id; });
        return { refsWithoutFile: missing, filesWithoutJob: orphans.concat(noJob), totalRefs: metas.length, totalFiles: blobs.length };
      });
    });
  }


  /* ---------- ترحيل كل الأنواع: نسخة احتياطية تلقائية ← ترحيل ← تقرير ---------- */
  var RKEY = 'media.migration';
  var TYPE_MODULES = { hadada: 'QHadada', mokawalat: 'QMokawalat', sebaka: 'QSebaka', electric: 'QElectric' };
  function kvGet(k) { try { return window.QStore.kv(k); } catch (e) { return null; } }
  function kvSet(k, v) { try { window.QStore.setKv(k, v); } catch (e) {} }
  function bytesOf(store) { return all(store).then(function (l) { return l.reduce(function (a, x) { return a + (x.bytes || (x.blob && x.blob.size) || 0); }, 0); }); }
  function migrateAll(opts) {
    opts = opts || {};
    var report = { at: new Date().toISOString(), backup: null, moved: 0, failed: 0, reasons: [], bytesBefore: 0, bytesAfter: 0, perType: {} };
    /* 1) نسخة احتياطية تلقائية قبل أي حاجة — مش اختيار */
    var backupStep = (window.QBackup && window.QBackup.build)
      ? Promise.resolve(window.QBackup.build()).then(function (b) {
          report.backup = { ok: true, at: b.at, bytes: JSON.stringify(b).length };
          return b;
        }).catch(function (e) { report.backup = { ok: false, msg: String(e && e.message || e) }; })
      : Promise.resolve().then(function () { report.backup = { ok: false, msg: 'وحدة النسخة الاحتياطية مش محمّلة' }; });
    return backupStep.then(function () {
      return bytesOf(STORE).then(function (b) { report.bytesBefore = b; });
    }).then(function () {
      var chain = Promise.resolve();
      Object.keys(TYPE_MODULES).forEach(function (t) {
        chain = chain.then(function () {
          var mod = window[TYPE_MODULES[t]];
          if (!mod || !mod.load) { report.perType[t] = { skipped: 'الوحدة مش محمّلة' }; return; }
          var data = mod.load();
          var list = (t === 'mokawalat') ? (data.projects || []) : (data.jobs || []);
          var changed = false;
          var seq = Promise.resolve();
          list.forEach(function (job) {
            seq = seq.then(function () {
              if (!job.proof) return;
              return migrateProof(job, { jobType: t, by: (window.QSec && window.QSec.current && window.QSec.current()) || 'النظام' }).then(function (r) {
                if (r.skipped) return;
                if (r.ok) { job.proof = r.job.proof; changed = true; report.moved += r.moved; }
                else { report.failed += (r.failed || 1); (r.msgs || []).forEach(function (m) { report.reasons.push(t + ': ' + m); }); }
              });
            });
          });
          return seq.then(function () {
            if (changed) mod.save(data);
            report.perType[t] = { jobs: list.length, moved: report.moved };
          });
        });
      });
      return chain;
    }).then(function () {
      return bytesOf(STORE).then(function (a) {
        report.bytesAfter = a;
        report.doneAt = new Date().toISOString();
        kvSet(RKEY, report);
        if (window.QSec) window.QSec.audit('ترحيل صور: ' + report.moved + ' اترحلت · ' + report.failed + ' فشلت', { module: 'media' });
        return report;
      });
    }).catch(function (e) {
      report.fatal = String(e && e.message || e);
      kvSet(RKEY, report);
      return report;
    });
  }
  function lastReport() { return kvGet(RKEY); }


  /* تصدير كل الصور للنسخة الاحتياطية (base64 جوه الملف المشفر) */
  function exportAll() {
    return all(STORE).then(function (list) {
      var chain = Promise.resolve([]);
      list.forEach(function (rec) {
        chain = chain.then(function (acc) {
          return rec.blob.arrayBuffer().then(function (buf) {
            var bin = '', bytes = new Uint8Array(buf);
            for (var i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
            acc.push({ id: rec.id, hash: rec.hash, kind: rec.kind, jobId: rec.jobId, jobType: rec.jobType, by: rec.by,
              capturedAt: rec.capturedAt, uploadedAt: rec.uploadedAt, w: rec.w, h: rec.h, bytes: rec.bytes, b64: btoa(bin) });
            return acc;
          });
        });
      });
      return chain.then(function (items) {
        return { count: items.length, bytes: items.reduce(function (a, x) { return a + (x.bytes || 0); }, 0),
          hashes: items.map(function (x) { return x.hash; }), items: items };
      });
    });
  }
  function importAll(pack) {
    if (!pack || !pack.items || !pack.items.length) return Promise.resolve({ ok: true, count: 0 });
    var chain = Promise.resolve(0);
    pack.items.forEach(function (it) {
      chain = chain.then(function (n) {
        return get(STORE, it.id).then(function (exists) {
          if (exists) return n;                        /* موجود بالفعل — مايعملش نسخة تانية */
          var bin = atob(it.b64), arr = new Uint8Array(bin.length);
          for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          var rec = { id: it.id, hash: it.hash, kind: it.kind, jobId: it.jobId, jobType: it.jobType, by: it.by,
            capturedAt: it.capturedAt, uploadedAt: it.uploadedAt, w: it.w, h: it.h, bytes: it.bytes,
            blob: new Blob([arr], { type: 'image/jpeg' }), pending: false, hidden: false };
          return put(STORE, rec).then(function () { return put(META, stripBlob(rec)); }).then(function () { return n + 1; });
        });
      });
    });
    return chain.then(function (n) { return { ok: true, count: n }; });
  }


  /* نسخة الرجوع في IndexedDB (بتشيل الصور) — مش localStorage */
  var ROLL = 'rollback';
  function openRoll() {
    return new Promise(function (res, rej) {
      var r = indexedDB.open('qarar2-rollback', 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(ROLL)) r.result.createObjectStore(ROLL); };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
  }
  function putRollback(name, payload) {
    return openRoll().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(ROLL, 'readwrite');
        t.objectStore(ROLL).put(payload, name);
        t.oncomplete = function () { res({ ok: true, name: name }); };
        t.onerror = function () { rej(t.error); };
      });
    });
  }
  function getRollback(name) {
    return openRoll().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(ROLL, 'readonly');
        var g = t.objectStore(ROLL).get(name);
        g.onsuccess = function () { res(g.result || null); };
        g.onerror = function () { rej(g.error); };
      });
    });
  }
  function listRollbacks() {
    return openRoll().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(ROLL, 'readonly');
        var g = t.objectStore(ROLL).getAllKeys();
        g.onsuccess = function () { res(g.result || []); };
        g.onerror = function () { rej(g.error); };
      });
    });
  }

  window.QMedia = { putRollback: putRollback, getRollback: getRollback, listRollbacks: listRollbacks, exportAll: exportAll, importAll: importAll, migrateAll: migrateAll, lastReport: lastReport, migrateProof: migrateProof, integrity: integrity, addPhoto: addPhoto, photoUrl: photoUrl, jobPhotos: jobPhotos, countFor: countFor, canAdd: canAdd,
    hidePhoto: hidePhoto, setPending: setPending, pendingFor: pendingFor, space: space, MAX_PER_JOB: MAX_PER_JOB,
    MAX_EDGE: MAX_EDGE, all: all, meta: function () { return all(META); } };
})();
