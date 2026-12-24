/* QARAR — محرك التخصصات + وضع غياب المتخصص + إضافات تشغيل قوية.
   محلي فعليًا: الحالة محفوظة، التفعيل يغيّر إعدادات السولفر (brain) وينشئ مهام/رسائل
   عبر QStaff، ويظهر كبادج دائم. أي قالب/محاكاة موسوم صراحة. لا نشر ولا إرسال خارجي. */
(function (root) {
  'use strict';
  var KEY = 'qarar.specialty.v1';
  var storageOverride = null, mem = {};
  function storage() {
    if (storageOverride) return storageOverride;
    try { if (typeof localStorage !== 'undefined') return localStorage; } catch (e) {}
    return { getItem: function (k) { return mem[k] || null; }, setItem: function (k, v) { mem[k] = String(v); }, removeItem: function (k) { delete mem[k]; } };
  }
  function _setStorage(s) { storageOverride = s || null; return storage(); }
  function num(v, d) { var n = Number(String(v == null ? '' : v).replace(/[٠-٩]/g, function (c) { return c.charCodeAt(0) - 1632; }).replace(/,/g, '')); return isFinite(n) ? n : (d || 0); }
  function arr(v) { return Array.isArray(v) ? v : []; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function norm(s) { return String(s || '').toLowerCase().replace(/[ً-ٰٟ]/g, '').replace(/[إأآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي').replace(/\s+/g, ' ').trim(); }
  function money(n) { return Math.round(num(n)).toLocaleString('en-US') + ' ج'; }
  function pct(n) { return (Math.round(num(n) * 10) / 10) + '%'; }
  function uid(p) { return p + '-' + Date.now().toString(36).toUpperCase() + Math.floor(Math.random() * 46656).toString(36).toUpperCase(); }
  function today(off) { var d = new Date(); d.setDate(d.getDate() + (off || 0)); return d.toISOString().slice(0, 10); }
  function parseDate(v) { if (!v) return null; var d = new Date(v); return isNaN(d) ? null : d; }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }

  /* [id,name,en,icon,item,customer,focus,kpis,alerts,constraints,tasks,reports,sensitive,params] */
  var RAW = [
    ['grocery','بقالة وسوبرماركت','Grocery','🛒','صنف','زبون','توافر أساسي وهالك قليل',
      ['دوران مخزون','هالك %','متوسط سلة','نفاد أساسي','هامش قسم'],
      ['صلاحية ≤7 أيام','صنف أساسي تحت حد الطلب','سعر مورد تغيّر >5%'],
      ['منع بيع منتهي الصلاحية','FEFO عند الصرف','خصم فوق 10% بموافقة'],
      ['فحص ثلاجات وتواريخ اليوم','استلام: عدّ وصلاحية وFEFO','جرد سريع للأساسي وتسجيل هالك بسبب','مراجعة رف قرب الانتهاء'],
      ['هالك بالسبب','قرب انتهاء','راكد 45 يوم','هامش قسم'],
      ['اعتماد هالك كبير','خصم فوق السقف','بيع منتهي الصلاحية'],
      { margin:.22, expiryDays:7, lead:3, z:1.65, expiryZ:.5, churnDays:21, weights:{profit:30,availability:40,liquidity:20,energy:5,delivery:5} }],
    ['pharmacy','صيدلية','Pharmacy','💊','دواء/منتج','عميل/مريض','صرف آمن وتوفر روشتات',
      ['توفر أصناف روشتات','قرب انتهاء 90/60/30','زمن تجهيز روشتة','OTC مقابل روشتة','مرتجع مورد قبل الانتهاء'],
      ['ثلاجة خارج 2–8°','صنف مقيد بلا صيدلي','تشغيلة مستدعاة أو منتهية'],
      ['لا صرف مقيد/روشتة إلا بصيدلي مرخص حاضر','لا بديل علاجي أو جرعة من AI','FEFO وتتبع تشغيلة','حجز المتأثر بحرارة الثلاجة'],
      ['تسجيل حرارة الثلاجة','مراجعة نواقص الروشتات وحجزها كمهام','فحص قرب الانتهاء والتشغيلات','بيع OTC ومستحضرات فقط أثناء الغياب'],
      ['قرب انتهاء بالتشغيلة','نواقص روشتات','سجل حرارة','صرف مقيد بمن'],
      ['صرف روشتة/مقيد','اقتراح بديل علاجي أو جرعة','إفراج تشغيلة متأثرة بحرارة','مرتجع دواء خرج'],
      { margin:.25, expiryDays:30, lead:2, z:1.85, expiryZ:.5, churnDays:45, weights:{profit:20,availability:50,liquidity:15,energy:5,delivery:10} }],
    ['bakery','مخبز','Bakery','🥖','منتج مخبوز','زبون','عجنة على قد الطلب وفاقد أقل',
      ['أرغفة صالحة/كيلو دقيق','فاقد آخر اليوم %','انحراف وزن الرغيف','مبيعات بالساعة','تكلفة رغيف'],
      ['مخزون يكفي <ساعة في ذروة','فاقد أمس فوق الهدف','دقيق تحت احتياج 3 أيام'],
      ['لا بيع إنتاج أمس كطازج','تعديل وصفة للخباز/المدير فقط','تسجيل بايت/هالك/تبرع بسبب'],
      ['خطة عجن من مبيعات نفس اليوم','وزن عينة كل عجنة وتسجيل فعلي','بيع الموجود فقط بلا خباز','عدّ متبقي وتصنيفه عند الإغلاق'],
      ['خطة عجن غدًا','فاقد بالصنف','تكلفة رغيف'],
      ['تعديل وصفة','تشغيل عجنة بوصفة معدلة بلا خباز','اعتماد هالك كبير'],
      { margin:.35, expiryDays:1, lead:2, z:1.28, expiryZ:0, churnDays:14, weights:{profit:35,availability:35,liquidity:15,energy:10,delivery:5} }],
    ['dairy','ألبان ومصنع غذائي','Dairy / Food Factory','🥛','تشغيلة','عميل جملة','جودة وسلسلة تبريد وتتبع',
      ['مردود تصنيع','رفض استلام %','دقائق خارج حرارة','هالك انتهاء %','تكلفة لتر/كيلو'],
      ['حرارة مخزن/عربية خارج النطاق','تشغيلة بلا QC قرب التسليم','صلاحية ≤ثلث العمر بالمخزن'],
      ['لا إفراج تشغيلة إلا مسؤول جودة','استلام بلا فحص = حجز','تتبع تشغيلة لمورد وعملاء','المحجوز لا يظهر متاحًا'],
      ['فحص استلام وتسجيل قبل التفريغ','بطاقة تشغيلة بخامات وأوقات وحرارة','حجز أي تشغيلة مشكوك فيها','قياس حرارة عربية قبل/بعد تحميل'],
      ['ميزان لبن يومي','تشغيلات محجوزة','تكلفة تشغيلة','تتبع استرجاع'],
      ['إفراج QC','بيع تشغيلة محجوزة','اعتماد سلامة غذاء','تجاوز حرارة'],
      { margin:.28, expiryDays:5, lead:4, z:1.65, expiryZ:.25, churnDays:30, weights:{profit:25,availability:35,liquidity:15,energy:15,delivery:10} }],
    ['clothing','ملابس','Clothing','👕','موديل/مقاس/لون','عميل','مقاسات صح وتصفية في وقتها',
      ['Sell-through بالمقاس','مقاسات مكسورة','مرتجع قياس %','هامش بعد خصم','عمر موديل'],
      ['مقاس أساسي نفد','موديل منتصف موسم وبيعه <40%','مرتجع بلا بطاقة'],
      ['مخزون وجرد بمصفوفة مقاس×لون','لا إعادة طلب بعد قطع الموسم إلا بموافقة','مرتجع مستعمل/داخلي مرفوض افتراضيًا'],
      ['عدّ استلام بالمصفوفة وفحص عيوب','إعادة توزيع مقاسات بين فروع','تجهيز موديلات واقفة لعرض تصفية','فحص مرتجع وبطاقة'],
      ['مصفوفة راكدة','موديلات للتصفية','مقاسات ناقصة بفرع'],
      ['تغيير سعر موسم','اعتماد مرتجع مستعمل','إعادة طلب بعد القطع'],
      { margin:.45, expiryDays:90, lead:14, z:1.04, expiryZ:1, churnDays:90, weights:{profit:45,availability:20,liquidity:25,energy:0,delivery:10} }],
    ['electronics','إلكترونيات','Electronics','📱','جهاز بسيريال','عميل','سيريال وضمان وتقسيط مضبوط',
      ['دوران موديل','مرتجع عيب %','راكد بعد موديل أحدث','ضمانات مفتوحة','تعثر أقساط'],
      ['سيريال مكرر/بلا فاتورة','جهاز غالي راكد 60 يوم','قسط متأخر >7 أيام'],
      ['لا بيع بلا سيريال مطابق','المفتوح لا يعود جديدًا','تقسيط فوق الحد بموافقة ائتمان','لا تشخيص عيب بلا فني'],
      ['مسح سيريال الاستلام','مطابقة سيريال وفاتورة وضمان عند البيع','حجز مرتجع عيب لفحص فني','متابعة أقساط مستحقة'],
      ['مخزون بالسيريال والعمر','ضمانات قرب انتهاء','أقساط مستحقة'],
      ['اعتماد تقسيط فوق الحد','قبول مرتجع عيب بلا فحص','بيع بلا سيريال'],
      { margin:.18, expiryDays:180, lead:7, z:1.28, expiryZ:1, churnDays:180, weights:{profit:40,availability:25,liquidity:25,energy:0,delivery:10} }],
    ['autoparts','قطع غيار سيارات','Auto Parts','⚙️','قطعة','عميل/ورشة','توافق مؤكد ومرتجع أقل',
      ['إصابة طلب من أول مرة','مرتجع توافق خاطئ %','راكد موديلات منتهية','دوران استهلاكي','Core غير مسوى'],
      ['طلب بلا بيانات مركبة كاملة','بديل مكافئ غير مؤكد','Core متأخر عند مورد'],
      ['لا تأكيد توافق AI عند تعدد محركات','قطعة سلامة بلا مصدر موثق ممنوعة','تسجيل مركبة العميل على الفاتورة'],
      ['جمع ماركة/موديل/سنة/محرك قبل التأكيد','مطابقة رقم قطعة عند الاستلام','حجز بديل غير مؤكد لخبير','تسجيل طلبات غير ملابة'],
      ['طلبات ضائعة','توافق خاطئ بالسبب','راكد موديلات قديمة'],
      ['تأكيد بديل مكافئ','بيع قطعة سلامة غير موثقة','اعتماد مرتجع مركب'],
      { margin:.32, expiryDays:365, lead:5, z:1.65, expiryZ:1, churnDays:120, weights:{profit:35,availability:40,liquidity:15,energy:0,delivery:10} }],
    ['restaurant','مطعم','Restaurant','🍽️','طبق/خامة','ضيف','تكلفة طبق وسرعة مطبخ',
      ['Food Cost %','زمن تحضير','هالك مطبخ %','متوسط فاتورة','إلغاء/إعادة طبق %'],
      ['خامة أساسية <يوم ذروة','زمن محطة فوق الهدف','تكلفة طبق فوق سقف'],
      ['خصم خامات بالوصفة والانحراف هالك بسبب','تعديل وصفة/حساسية للشيف أو مدير','بلا شيف: قائمة مختصرة معتمدة فقط'],
      ['Mise en place قبل الذروة','استلام: وزن وحرارة وصلاحية','تشغيل قائمة مختصرة أثناء غياب الشيف','جرد سريع التلف وهالك بسبب'],
      ['ربحية طبق بعد عمولة','هالك بالخامة','ذروة بالساعة'],
      ['تعديل مكون حساسية','إلغاء بعد مطبخ بلا مدير','ضيافة فوق سقف'],
      { margin:.65, expiryDays:3, lead:2, z:1.28, expiryZ:0, churnDays:30, weights:{profit:40,availability:30,liquidity:10,energy:10,delivery:10} }],
    ['warehouse','مخزن','Warehouse','🏬','صنف/موقع Bin','فرع/عميل داخلي','دقة جرد والتقاط',
      ['دقة جرد دوري','دقة التقاط','زمن تجهيز أمر','إشغال مواقع','بلا حركة 90 يوم'],
      ['صرف من موقع غلط/محجور','فرق جرد فوق سقف','موقع ممتلئ لوارد مجدول'],
      ['لا حركة بلا مستند وسبب','تسوية فوق سقف بموافقة غير الجارد','FEFO/FIFO إلا بسبب','بلا أمين: حجر مؤقت وعد ثنائي'],
      ['استلام وعد وفحص وموقع قبل الإتاحة','جرد ABC للأعلى قيمة','التقاط بمسح موقع وصنف','حجز فروق كبيرة للمدير'],
      ['فروق جرد','راكد بالموقع','إشغال','أخطاء التقاط'],
      ['اعتماد تسوية كبيرة','صرف محجور','كسر FEFO بلا سبب'],
      { margin:.2, expiryDays:14, lead:5, z:1.65, expiryZ:.5, churnDays:90, weights:{profit:15,availability:45,liquidity:20,energy:5,delivery:15} }],
    ['distribution','توزيع','Distribution','🚚','حمولة/طلب','عميل جملة','خط سير وتحصيل وعهدة',
      ['تحقيق خط سير','مبيعات وتحصيل بالخط','ديون متأخرة','مرتجع %','فرق عهدة عربية'],
      ['عميل فوق حد ائتمان/أجل','فرق عهدة آخر اليوم','عميل أساسي لم يزر'],
      ['لا آجل فوق الحد إلا بموافقة ائتمان','تحميل عهدة باسم مندوب وسائق','لا قفل وردية بفرق غير مفسر','خصم مندوب بسقف'],
      ['تحميل بعد ثنائي وخطة زيارات','فاتورة وPOD وتحصيل فوري عند العميل','خطوط ثابتة بلا مشرف','تسوية عهدة ونقدية ومرتجع مساءً'],
      ['أعمار ديون بالخط','عملاء لم يشتروا','ربحية خط'],
      ['منح ائتمان فوق الحد','قفل فرق عهدة','عميل آجل جديد بلا مشرف'],
      { margin:.24, expiryDays:14, lead:3, z:1.65, expiryZ:.5, churnDays:21, weights:{profit:25,availability:35,liquidity:20,energy:5,delivery:15} }],
    ['workshop','ورشة وصيانة','Workshop','🔧','شغلانة/قطعة','عميل','تقدير معتمد وتسليم آمن',
      ['زمن دورة شغلانة','تقدير مقابل فعلي','Comeback %','إنتاجية فني','واقف بانتظار قطعة/موافقة'],
      ['تجاوز تقدير >10%','شغل سلامة بلا فني مؤهل','قطعة محجوزة لشغلانة ملغاة'],
      ['لا إصلاح فوق حد تشخيص إلا بموافقة عميل','لا تسليم سلامة بلا QC وفحص مستقل','قطع قديمة تسجل وتعرض','بلا متخصص: استلام وتشخيص أولي وحجز فقط'],
      ['استلام بحالة وصور وسيريال وتوقيع','تشخيص ثم تقدير وموافقة','إيقاف شغل تخصصي بلا فني','QC وتسليم وشرح ضمان'],
      ['واقف موافقة/قطعة','Comeback بالفني والعطل','ربحية شغلانة'],
      ['توقيع سلامة','إصلاح تخصصي بلا فني','تجاوز تقدير بلا موافقة عميل','تسليم بلا QC'],
      { margin:.4, expiryDays:365, lead:4, z:1.28, expiryZ:1, churnDays:180, weights:{profit:35,availability:30,liquidity:15,energy:5,delivery:15} }],
    ['clinic','عيادة','Clinic','🏥','مستلزم/خدمة','مريض','مواعيد وطابور ومستلزمات منظمة بلا قرار طبي',
      ['مواعيد اليوم','طابور انتظار','غياب مواعيد','مستلزمات قربت تخلص','صلاحيات مستلزمات','مطالبات تأمين'],
      ['مستلزم أساسي تحت الحد','صلاحية مستلزم قربت','طابور انتظار طويل','موعد بلا تأكيد'],
      ['لا تشخيص أو وصف علاج من التطبيق','بيانات المريض الحساسة بصلاحية مشددة','المستلزم منتهي الصلاحية لا يستخدم','التعقيم والنفايات الطبية بإجراء موثق'],
      ['تأكيد مواعيد اليوم وترتيب الطابور','فحص مستلزمات وصلاحيات غرف الكشف','تعقيم أسطح وأدوات وتسجيله','متابعة مطالبات تأمين بلا بيانات حساسة زائدة'],
      ['مواعيد وغياب','مستلزمات قرب نفاد','صلاحيات قرب انتهاء','مطالبات تأمين'],
      ['تشخيص أو وصف علاج','إظهار ملف حساس بلا صلاحية','استخدام مستلزم منتهي'],
      { margin:.4, expiryDays:30, lead:3, z:1.65, expiryZ:.5, churnDays:60, weights:{profit:20,availability:45,liquidity:15,energy:5,delivery:15} }],
    ['cosmetics','كوزمتكس وتجميل','Cosmetics','💄','منتج/درجة','عميلة','درجة صح وPAO وتستر مضبوط',
      ['دوران ماركة ودرجة','تستر مقابل مبيعات','قرب انتهاء/PAO','مرتجع حساسية %','سلة مكملة'],
      ['تستر تجاوز PAO','منتج بلا مصدر/ملصق','درجة راكدة وأخرى نافدة'],
      ['لا ادعاء علاجي أو تشخيص بشرة','لا بيع مفتوح/مرتجع مستعمل','التستر لا يباع','بلا خبيرة: طلب معروف فقط'],
      ['ملصق تاريخ فتح التستر','فحص PAO وصلاحية أسبوعي','أدوات تجربة أحادية الاستخدام','استلام بمصدر وتشغيلة وصلاحية'],
      ['راكد بالدرجة','تستر بلا مبيعات','قرب انتهاء'],
      ['ادعاء علاجي','بيع تستر/مفتوح','اعتماد مرتجع مستعمل'],
      { margin:.45, expiryDays:60, lead:7, z:1.28, expiryZ:.5, churnDays:60, weights:{profit:45,availability:25,liquidity:20,energy:0,delivery:10} }]
  ];
  var SPECIALTIES = RAW.map(function (r) {
    return { id:r[0], name:r[1], en:r[2], icon:r[3], terms:{ item:r[4], customer:r[5], worker:'متخصص ' + r[1], job:'وردية ' + r[1] },
      focus:r[6], kpis:r[7], alerts:r[8], constraints:r[9], sop:r[10], reports:r[11], sensitive:r[12], params:r[13],
      roles:[{ k:'specialist', t:'متخصص ' + r[1], perms:['view','stock','reports'] },
             { k:'cover', t:'بديل تغطية', perms:['view','sell','stock'] },
             { k:'manager', t:'مدير/مالك', perms:['view','sell','stock','purchase','approve','reports'] }],
      commands:['فعّل تغطية ' + r[1], 'تقرير مالك ' + r[1], 'إيه مخاطر ' + r[1] + '؟', 'ابحث عن باركود', 'ماذا لو السعر زاد 5%؟'] };
  });
  function specialty(id) {
    var n = norm(id);
    return SPECIALTIES.filter(function (s) { return s.id === id || norm(s.name) === n || norm(s.en) === n || n.indexOf(norm(s.name)) >= 0 || (s.id === 'pharmacy' && /صيدل/.test(n)) || (s.id === 'grocery' && /بقال|سوبر/.test(n)) || (s.id === 'dairy' && /البان|مصنع غذ/.test(n)) || (s.id === 'autoparts' && /قطع غيار/.test(n)) || (s.id === 'cosmetics' && /كوزمت|تجميل/.test(n)) || (s.id === 'clinic' && /عياد|مواعيد كشف/.test(n)); })[0] || SPECIALTIES[0];
  }
  function blankState() {
    return { selected:'grocery', coverage:{ active:false }, approvals:[], handovers:[], audit:[],
      rules:[], recurring:[], skills:{}, training:{}, counts:[], creditLimits:{}, emergency:null,
      meetings:[], automationLog:[], qualityHolds:[], loyaltyDrafts:[] };
  }
  function loadState() {
    try { var s = JSON.parse(storage().getItem(KEY) || 'null'); return Object.assign(blankState(), s || {}); }
    catch (e) { return blankState(); }
  }
  function saveState(s) { storage().setItem(KEY, JSON.stringify(s)); return s; }
  function audit(s, action, detail) { s.audit = arr(s.audit); s.audit.push({ at:new Date().toISOString(), action:action, detail:detail || '' }); if (s.audit.length > 300) s.audit = s.audit.slice(-300); }
  function getData(opts) {
    if (opts && opts.data) return opts.data;
    try { return root.QD && root.QD.load ? root.QD.load() : { items:[], orders:[], customers:[], suppliers:[], expenses:[], branches:[] }; }
    catch (e) { return { items:[], orders:[], customers:[], suppliers:[], expenses:[], branches:[] }; }
  }
  function getStaff(opts) { return (opts && opts.staff) || root.QStaff || null; }
  function employees(opts) { var st = getStaff(opts); try { return st && st.listEmployees ? arr(st.listEmployees()) : []; } catch (e) { return []; } }
  function session(opts) { var st = getStaff(opts); try { return st && st.session ? st.session() : null; } catch (e) { return null; } }
  function actor(opts) { var s = session(opts); return s ? { id:s.empId || s.id, name:s.name, role:s.role, perms:arr(s.perms), owner:false } : { id:'owner', name:'المالك', role:'owner', perms:['view','sell','stock','purchase','approve','reports','settings','staff'], owner:true }; }
  function can(action, opts) {
    var a = actor(opts), s = loadState(), spec = specialty(s.selected);
    if (action === 'licensed') return { ok:false, msg:'قرار مرخص/سلامة: التطبيق يجهز ويصعّد فقط، والتنفيذ لمتخصص مرخص حاضر.' };
    if (s.coverage && s.coverage.active && a.id && a.id === s.coverage.absentId) return { ok:false, msg:'الموظف الغائب لا ينفذ أثناء وضع التغطية.' };
    var need = { view:'view', sell:'sell', stock:'stock', purchase:'purchase', approve:'approve', reports:'reports', settings:'settings', staff:'staff', coverage:'approve', sensitive:'approve' }[action] || action;
    if (!a.owner && a.perms.indexOf(need) < 0) return { ok:false, msg:'محتاج صلاحية «' + need + '» في تخصص ' + spec.name + '.' };
    if (action === 'sensitive' && s.coverage && s.coverage.active && !a.owner) return { ok:false, msg:'أثناء غياب المتخصص: القرار الحساس يتصعّد للمالك، مش للبديل.' };
    return { ok:true, actor:a };
  }
  function applySolver(spec, opts) {
    opts = opts || {};
    var patch = { specialty:spec.id, specialtyLabel:spec.name, goal: spec.params.weights.availability >= 40 ? 'availability' : 'balanced',
      weights:Object.assign({}, spec.params.weights), lead:spec.params.lead, z:spec.params.z, expiryServiceZ:spec.params.expiryZ };
    var applied = false;
    try {
      var store = opts.brainStore || root.QStore;
      if (store && store.kv && store.setKv) { store.setKv('brain', Object.assign({}, store.kv('brain') || {}, patch)); applied = true; }
    } catch (e) {}
    try { storage().setItem('qarar.specialty.solver', JSON.stringify(patch)); } catch (e) {}
    return { applied:applied, patch:patch, note:applied ? 'اتكتبت أوزان وقيود التخصص في إعدادات brain اللي السولفر بيقرأها.' : 'اتحفظت باراميترات السولفر محليًا؛ QStore غير متاح في بيئة الاختبار دي.' };
  }
  function writeProfile(spec, opts) {
    if (opts && opts.data) { opts.data.profile = Object.assign({}, opts.data.profile || {}, { specialty:spec.id, specialtyLabel:spec.name }); return true; }
    try {
      if (!root.QD || !root.QD.load || !root.QD.save) return false;
      var d = root.QD.load(); if (!d || d.corrupt) return false;
      d.profile = Object.assign({}, d.profile || {}, { specialty:spec.id, specialtyLabel:spec.name });
      return root.QD.save(d) !== false;
    } catch (e) { return false; }
  }
  function emit(name, detail) {
    try { if (root.dispatchEvent && typeof CustomEvent !== 'undefined') root.dispatchEvent(new CustomEvent(name, { detail:detail })); } catch (e) {}
    try { updateBadge(); injectDashboardCard(); } catch (e) {}
  }
  function selectSpecialty(id, opts) {
    opts = opts || {};
    var spec = specialty(id), s = loadState();
    s.selected = spec.id; audit(s, 'specialty.select', spec.name); saveState(s);
    var solver = applySolver(spec, opts), profile = writeProfile(spec, opts);
    emit('qarar:specialty', { specialty:spec.id, coverage:s.coverage });
    return { ok:true, specialty:spec, solver:solver, profileWritten:profile,
      summary:'اتفعّل تخصص ' + spec.name + ': المصطلحات وKPIs والتنبيهات وقيود السولفر اتظبطت عليه.' };
  }

  function orderTotal(o) { return num(o && (o.total != null ? o.total : o.amount != null ? o.amount : o.revenue)); }
  function orderDate(o) { return parseDate(o && (o.date || o.at || o.createdAt || o.day)); }
  function itemBatches(it) {
    var out = arr(it.batches || it.lots || it.batchStock).map(function (b) {
      return { id:b.id || b.lot || b.batch || '—', qty:num(b.qty != null ? b.qty : b.stock), expiry:b.expiry || b.expiryDate || b.expire || '', item:it.name || '', itemId:it.id || it.sku || '' };
    });
    if (!out.length && (it.expiry || it.expiryDate)) out.push({ id:it.batch || it.lot || 'دفعة رئيسية', qty:num(it.stock), expiry:it.expiry || it.expiryDate, item:it.name || '', itemId:it.id || it.sku || '' });
    return out;
  }
  function analyze(data, specId, opts) {
    opts = opts || {}; data = data || {}; var spec = specialty(specId || loadState().selected);
    var now = opts.now ? new Date(opts.now) : new Date(); now.setHours(12,0,0,0);
    var items = arr(data.items), customers = arr(data.customers), suppliers = arr(data.suppliers), expenses = arr(data.expenses);
    var orders = arr(opts.salesRows);
    if (!orders.length) { try { orders = root.QD && root.QD.salesRows ? arr(root.QD.salesRows(data)) : arr(data.orders); } catch(e) { orders = arr(data.orders); } }
    if (!orders.length) orders = arr(data.orders);
    var daily = {}; orders.forEach(function (o) { var d = orderDate(o); if (!d) return; var k = d.toISOString().slice(0,10); daily[k] = (daily[k] || 0) + orderTotal(o); });
    function sumDays(from, to) { var s = 0; for (var i = from; i <= to; i++) { var d = new Date(now); d.setDate(d.getDate() - i); s += daily[d.toISOString().slice(0,10)] || 0; } return s; }
    var last7 = sumDays(0,6), prev7 = sumDays(7,13), last28 = sumDays(0,27);
    var series = []; for (var i = 27; i >= 0; i--) { var dd = new Date(now); dd.setDate(dd.getDate() - i); series.push(daily[dd.toISOString().slice(0,10)] || 0); }
    var mean = series.reduce(function(a,b){return a+b;},0) / Math.max(1,series.length);
    var sd = Math.sqrt(series.reduce(function(a,b){return a+(b-mean)*(b-mean);},0) / Math.max(1,series.length));
    var latest = series[series.length-1] || 0, z = sd > 0 ? (latest - mean) / sd : 0;
    var low = [], expiry = [], pricing = [], batches = [];
    items.forEach(function (it) {
      var stock = num(it.stock != null ? it.stock : it.qty), dailyUse = num(it.daily), lead = num(it.lead, spec.params.lead);
      var threshold = Math.max(num(it.min || it.reorder || it.minStock), dailyUse * lead);
      if (stock <= threshold && (threshold > 0 || stock === 0)) low.push({ id:it.id || it.sku, name:it.name || 'صنف', stock:stock, threshold:Math.round(threshold*10)/10, cover:dailyUse>0?Math.round(stock/dailyUse*10)/10:null });
      itemBatches(it).forEach(function (b) {
        var ex = parseDate(b.expiry); b.daysLeft = ex ? daysBetween(now, ex) : null; b.value = b.qty * num(it.cost); batches.push(b);
        if (b.daysLeft != null && b.daysLeft <= spec.params.expiryDays && b.qty > 0) expiry.push(Object.assign({}, b, { expired:b.daysLeft < 0 }));
      });
      var cost = num(it.cost), price = num(it.price);
      if (cost > 0 && price > 0) {
        var margin = (price-cost)/price;
        if (margin < spec.params.margin) pricing.push({ id:it.id || it.sku, name:it.name, cost:cost, price:price, margin:Math.round(margin*1000)/10,
          suggested:Math.ceil(cost/(1-spec.params.margin)), maxPromoPct:Math.max(0, Math.floor((1-(cost/(1-Math.max(.05,spec.params.margin-.1)))/price)*100)) });
      }
    });
    expiry.sort(function(a,b){return a.daysLeft-b.daysLeft;}); low.sort(function(a,b){return (a.cover==null?999:a.cover)-(b.cover==null?999:b.cover);});
    var exp30 = expenses.filter(function(e){ var d=parseDate(e.date||e.at||e.createdAt); return !d || daysBetween(d,now)<=30; })
      .reduce(function(a,e){return a+num(e.amount!=null?e.amount:e.total);},0);
    var receivables = customers.reduce(function(a,c){return a+Math.max(0,num(c.balance!=null?c.balance:c.debt!=null?c.debt:c.receivable!=null?c.receivable:c.due));},0);
    var payables = suppliers.reduce(function(a,s){return a+Math.max(0,num(s.balance!=null?s.balance:s.payable!=null?s.payable:s.due));},0);
    var cash30 = Math.round((last28/28)*30 - exp30 + receivables - payables);
    var supplierCompare = [];
    items.forEach(function (it) {
      var offers = arr(it.supplierOffers || it.offers || it.supplierLinks).map(function(o){
        var cost=num(o.cost!=null?o.cost:o.price), lead=num(o.lead,spec.params.lead), moq=num(o.moq,1), fee=num(o.deliveryFee||o.supplierFixedCost||o.fixedCost);
        return { supplier:o.name||o.supplier||o.supplierId||'مورد', cost:cost, lead:lead, moq:moq, landed:cost+(moq>0?fee/moq:fee), score:cost+(moq>0?fee/moq:fee)+lead*cost*.002 };
      }).filter(function(o){return o.cost>0;}).sort(function(a,b){return a.score-b.score;});
      if (offers.length) supplierCompare.push({ item:it.name, best:offers[0], offers:offers.slice(0,4), savingPct:offers.length>1?Math.round((1-offers[0].landed/offers[1].landed)*1000)/10:0 });
    });
    var lastByCustomer = {}, countByCustomer = {};
    orders.forEach(function(o){ var k=String(o.customerId||o.customer||o.customerName||''); if(!k)return; var d=orderDate(o); countByCustomer[k]=(countByCustomer[k]||0)+1; if(d&&(!lastByCustomer[k]||d>lastByCustomer[k]))lastByCustomer[k]=d; });
    var churn = customers.map(function(c){
      var k=String(c.id||c.name||''), last=parseDate(c.lastOrder||c.lastPurchase)||lastByCustomer[k]||lastByCustomer[String(c.name||'')];
      var days=last?daysBetween(last,now):null, count=countByCustomer[k]||countByCustomer[String(c.name||'')]||num(c.orders);
      return { id:c.id||c.name, name:c.name||'عميل', days:days, orders:count, balance:num(c.balance!=null?c.balance:c.debt!=null?c.debt:c.due) };
    }).filter(function(c){return c.days!=null&&c.days>spec.params.churnDays&&c.orders>=2;}).sort(function(a,b){return b.days-a.days;});
    var alerts = [];
    if (Math.abs(z) >= 2 && mean > 0) alerts.push({ sev:z<0?'P2':'P3', title:'شذوذ مبيعات '+(z<0?'هبوط':'قفزة'), detail:'آخر يوم '+money(latest)+' مقابل متوسط '+money(mean)+' (z='+Math.round(z*10)/10+')', action:'راجع سبب الشذوذ قبل ما تغيّر شراء/سعر' });
    if (prev7>0 && last7<prev7*.8) alerts.push({ sev:'P2', title:'مبيعات 7 أيام نازلة', detail:money(last7)+' مقابل '+money(prev7)+' قبلها', action:'راجع نفاد الأساسي والأسعار والعروض' });
    expiry.slice(0,5).forEach(function(b){ alerts.push({ sev:b.expired?'P1':'P2', title:(b.expired?'منتهي: ':'قرب انتهاء: ')+b.item, detail:'دفعة '+b.id+' · '+b.qty+' وحدة · '+(b.expired?'منتهي من '+Math.abs(b.daysLeft):'باقي '+b.daysLeft)+' يوم · قيمة '+money(b.value), action:b.expired?'احجز فورًا ولا تبع':'FEFO/خصم محسوب/إرجاع مورد' }); });
    low.slice(0,5).forEach(function(x){ alerts.push({ sev:x.stock===0?'P1':'P2', title:'نفاد/قرب نفاد: '+x.name, detail:'مخزون '+x.stock+(x.cover!=null?' يكفي '+x.cover+' يوم':''), action:'راجع خطة السولفر والمورد' }); });
    if (cash30 < 0) alerts.push({ sev:'P1', title:'كاش 30 يوم سالب متوقع', detail:money(cash30)+' بعد مصروفات وآجل ومستحقات مسجلة', action:'أجل شراء غير أساسي وسرّع تحصيل' });
    churn.slice(0,3).forEach(function(c){ alerts.push({ sev:'P3', title:'عميل بيختفي: '+c.name, detail:'آخر طلب من '+c.days+' يوم بعد '+c.orders+' طلبات', action:'تواصل/عرض ولاء بهامش محمي' }); });
    var maintenance = arr(data.assets || data.equipment).map(function(a){
      var due=parseDate(a.nextMaintenance||a.maintenanceDue||a.due); return { name:a.name||a.id||'معدة', due:a.nextMaintenance||a.maintenanceDue||a.due||'', daysLeft:due?daysBetween(now,due):null, mock:false };
    });
    if (!maintenance.length) maintenance = [{ name:'فحص معدات '+spec.name+' (قالب — سجّل معداتك)', due:today(7), daysLeft:7, mock:true },
      { name:'معايرة/تنظيف دوري (قالب)', due:today(14), daysLeft:14, mock:true }];
    return { specialty:spec, generatedAt:new Date().toISOString(), items:items.length, orders:orders.length,
      sales:{ last7:last7, prev7:prev7, last28:last28, meanDaily:Math.round(mean), latest:latest, z:Math.round(z*100)/100 },
      cash30:cash30, expenses30:Math.round(exp30), receivables:receivables, payables:payables,
      low:low, expiry:expiry, batches:batches, pricing:pricing, supplierCompare:supplierCompare, churn:churn,
      alerts:alerts, maintenance:maintenance,
      kpiValues:[{k:spec.kpis[0],v:items.length?Math.round(last28/Math.max(1,items.length))+' ج/صنف':'—'},
        {k:spec.kpis[1],v:money(expiry.reduce(function(a,b){return a+b.value;},0))+' معرض'},
        {k:spec.kpis[2],v:low.length+' قرب نفاد'},{k:spec.kpis[3],v:money(cash30)+' كاش 30 يوم'},
        {k:spec.kpis[4]||'تنبيهات',v:alerts.length+' تنبيه'}] };
  }
  function riskMap(a) {
    function score(v) { return Math.max(0, Math.min(100, Math.round(v))); }
    var rows = [
      { k:'كاش', score:score(a.cash30<0?90:a.cash30<10000?55:20), detail:'توقع 30 يوم '+money(a.cash30) },
      { k:'نفاد', score:score(a.low.length*14), detail:a.low.length+' صنف قرب نفاد' },
      { k:'صلاحية/هالك', score:score(a.expiry.length*16 + a.expiry.filter(function(x){return x.expired;}).length*25), detail:a.expiry.length+' دفعة في نافذة الخطر' },
      { k:'مبيعات', score:score(a.sales.prev7&&a.sales.last7<a.sales.prev7*0.8?70:Math.abs(a.sales.z)>=2?55:20), detail:'7 أيام '+money(a.sales.last7) },
      { k:'عملاء/ائتمان', score:score(a.churn.length*12 + (a.receivables>Math.max(1,a.sales.last28)*.5?35:10)), detail:a.churn.length+' بيختفي · آجل '+money(a.receivables) },
      { k:'موردين', score:score(a.payables>Math.max(1,a.sales.last28)*.5?65:25), detail:'مستحقات '+money(a.payables)+' · مقارنات '+a.supplierCompare.length }
    ];
    rows.forEach(function(r){ r.level=r.score>=70?'عالي':r.score>=40?'متوسط':'منخفض'; });
    return rows.sort(function(x,y){return y.score-x.score;});
  }
  function scenario(a, p) {
    p=p||{}; var price=num(p.pricePct), demand=num(p.demandPct), cost=num(p.costPct), days=num(p.days,30);
    var baseRev=a.sales.meanDaily*days, baseCost=baseRev*.72;
    var rev=baseRev*(1+price/100)*(1+demand/100), cst=baseCost*(1+cost/100)*(1+demand/100);
    return { days:days, baseRevenue:Math.round(baseRev), revenue:Math.round(rev), baseMargin:Math.round(baseRev-baseCost),
      margin:Math.round(rev-cst), cashDelta:Math.round((rev-cst)-(baseRev-baseCost)),
      note:'محاكاة حساسية من متوسط مبيعات مسجل وتكلفة تقديرية 72% لو مفيش تكلفة طلبات كاملة — مش وعد.' };
  }
  function coveragePlan(specId, input, emps) {
    var spec=specialty(specId); input=input||{}; emps=arr(emps);
    var absentId=input.absentId||'', absentName=input.absentName||'المتخصص';
    var genericAbsent=!absentId&&/^(المتخصص|متخصص|specialist)$/.test(norm(absentName));
    var pool=emps.filter(function(e){
      if(e.status==='disabled'||String(e.id)===String(absentId)||norm(e.name)===norm(absentName))return false;
      /* لو الغائب مش متسمي، ما نسندش للشخص اللي شكله المتخصص/المعتمد نفسه */
      if(genericAbsent&&arr(e.perms).indexOf('approve')>=0&&arr(e.perms).indexOf('reports')>=0)return false;
      return true;
    });
    var loads={}; pool.forEach(function(e){loads[e.id]=0;});
    function pick(perms) {
      var eligible=pool.filter(function(e){return perms.some(function(p){return arr(e.perms).indexOf(p)>=0;});});
      if(!eligible.length) eligible=pool;
      eligible.sort(function(a,b){return (loads[a.id]||0)-(loads[b.id]||0);});
      var e=eligible[0]||null; if(e)loads[e.id]++; return e;
    }
    var permFor=[['stock','view'],['stock','purchase'],['view','sell'],['stock','reports'],['reports','view']];
    var tasks=spec.sop.map(function(title,i){
      var e=pick(permFor[i%permFor.length]);
      return { title:'['+spec.name+' تغطية] '+title, assigneeId:e?e.id:'', assigneeName:e?e.name:'غير مسند — محتاج موظف',
        priority:i<2?'عالية':'عادية', due:today(0), note:'وردية '+(input.shift||'الحالية')+' · الغائب: '+absentName+' · اشرح/نفذ حسب SOP، وأي حساس يتصعد للمالك.',
        checklist:[title,'سجّل النتيجة والوقت','صعّد أي اختلاف أو خطر للمالك فورًا'] };
    });
    var escalations=spec.sensitive.map(function(x){return { title:x, to:'owner', rule:'ممنوع على البديل/AI أثناء الغياب — مالك أو متخصص مرخص حاضر فقط.' };});
    return { specialty:spec, shift:input.shift||'الحالية', absentId:absentId, absentName:absentName, tasks:tasks, escalations:escalations,
      mode:'DEGRADED', explanation:'الشغل العام يكمل بمهام واضحة، والعمليات الحساسة/المرخصة مقفولة ومصعّدة. ده تنظيم تغطية، مش استبدال متخصص مرخص.' };
  }
  function activateCoverage(input, opts) {
    opts=opts||{}; input=input||{};
    var gate=can('coverage',opts); if(!gate.ok && !opts.forceOwner) return { ok:false, msg:gate.msg };
    var spec=specialty(input.specialty||input.specialtyId||loadState().selected);
    selectSpecialty(spec.id,opts);
    var s=loadState(), emps=employees(opts);
    var plan=coveragePlan(spec.id,input,emps), st=getStaff(opts), created=[], errors=[];
    if (opts.createTasks!==false && st && st.createTask) {
      plan.tasks.forEach(function(t){
        try { var r=st.createTask({ title:t.title, assigneeId:t.assigneeId||undefined, priority:t.priority, due:t.due, note:t.note+' Checklist: '+t.checklist.join(' ← '), from:'specialty-coverage' });
          if(r&&r.ok!==false&&r.task)created.push(r.task.id); else errors.push((r&&(r.msg||r.error))||t.title);
        } catch(e){ errors.push(e.message||String(e)); }
      });
      try { if(st.sendMessage) st.sendMessage({ from:'owner', to:'owner', text:'اتفعّل وضع تغطية '+spec.name+' وردية '+plan.shift+' لغياب '+plan.absentName+'. مهام: '+created.length+'، وتصعيدات حساسة: '+plan.escalations.length+'.' }); } catch(e){}
    }
    s=loadState();
    s.coverage={ active:true, id:uid('COV'), specialty:spec.id, specialtyLabel:spec.name, shift:plan.shift,
      absentId:plan.absentId, absentName:plan.absentName, startedAt:new Date().toISOString(), taskIds:created,
      checklist:{}, escalations:plan.escalations, mode:'DEGRADED' };
    audit(s,'coverage.activate',spec.name+' · '+plan.shift+' · غائب '+plan.absentName+' · مهام '+created.length);
    saveState(s); emit('qarar:coverage',{active:true,specialty:spec.id});
    return { ok:true, active:true, specialty:spec, plan:plan, taskIds:created, errors:errors,
      summary:'اتفعّل وضع غياب متخصص '+spec.name+' فعليًا: حالة محفوظة وبادج باين، '+created.length+' مهمة اتعملت، الحساس مصعّد للمالك، وإعدادات السولفر اتظبطت.' };
  }
  function deactivateCoverage(opts) {
    opts=opts||{}; var gate=can('coverage',opts); if(!gate.ok&&!opts.forceOwner)return{ok:false,msg:gate.msg};
    var s=loadState(), old=s.coverage||{};
    s.coverage={ active:false, lastSpecialty:old.specialty||s.selected, endedAt:new Date().toISOString(), lastId:old.id||'' };
    audit(s,'coverage.deactivate',(old.specialtyLabel||'')+' · المهام القديمة تفضل في سجلها'); saveState(s);
    emit('qarar:coverage',{active:false});
    return { ok:true, active:false, summary:'اتقفل وضع التغطية. المهام اللي اتعملت ما اتمسحتش عشان تفضل قابلة للمراجعة.' };
  }
  function parseCommand(text) {
    var raw=String(text||''), n=norm(raw);
    var spec=SPECIALTIES.filter(function(s){return n.indexOf(norm(s.name))>=0||n.indexOf(s.id)>=0||(s.id==='pharmacy'&&/صيدل/.test(n))||(s.id==='grocery'&&/بقال|سوبر/.test(n))||(s.id==='dairy'&&/البان|مصنع/.test(n))||(s.id==='autoparts'&&/قطع غيار/.test(n))||(s.id==='cosmetics'&&/كوزمت|تجميل/.test(n));})[0];
    if (/(فعل|شغل|ابدأ|ابدا|activate|enable)/.test(n)&&/(تغطيه|غياب|coverage)/.test(n)) {
      var shift=/ليل/.test(n)?'ليلية':/صباح/.test(n)?'صباحية':/مسا/.test(n)?'مسائية':'الحالية';
      var absent=(raw.match(/(?:غياب|الغائب|بدل)\s+([^\d،,]+)/)||[])[1];
      return { intent:'specialty_coverage', fields:{ action:'activate', specialty:spec?spec.id:loadState().selected, shift:shift, absentName:absent?absent.trim():'المتخصص' },
        missing:spec?[]:[{k:'specialty',q:'تغطية تخصص إيه؟'}], confidence:.95, raw:raw,
        summary:'تفعيل وضع غياب متخصص '+(spec?spec.name:'')+' وردية '+shift+' وإنشاء مهام SOP وتصعيد الحساس للمالك' };
    }
    if (/(اقفل|وقف|انهي|deactivate|disable)/.test(n)&&/(تغطيه|غياب|coverage)/.test(n))
      return { intent:'specialty_coverage', fields:{action:'deactivate'}, missing:[], confidence:.95, raw:raw, summary:'إيقاف وضع تغطية المتخصص مع الاحتفاظ بالمهام للمراجعة' };
    if (/(اختار|فعل|شغل)/.test(n)&&spec&&/(تخصص|specialty)/.test(n))
      return { intent:'specialty_select', fields:{specialty:spec.id}, missing:[], confidence:.9, raw:raw, summary:'اختيار تخصص '+spec.name+' وتظبيط KPIs وتنبيهات وسولفر عليه' };
    if (/(تقرير مالك|ملخص المالك|owner report)/.test(n))
      return { intent:'specialty_report', fields:{specialty:spec?spec.id:loadState().selected}, missing:[], confidence:.9, raw:raw, summary:'تقرير مالك تخصصي من البيانات الحالية' };
    if (/(مخاطر|risk)/.test(n)&&spec)
      return { intent:'specialty_risk', fields:{specialty:spec.id}, missing:[], confidence:.85, raw:raw, summary:'خريطة مخاطر '+spec.name };
    return null;
  }
  function executeCommand(parsed, opts) {
    opts=opts||{};
    if(!parsed||String(parsed.intent||'').indexOf('specialty_')!==0)return null;
    if(!opts.confirmed)return{ok:false,needConfirm:true,summary:parsed.summary,intent:parsed.intent,fields:parsed.fields};
    if(parsed.missing&&parsed.missing.length)return{ok:false,missing:parsed.missing,summary:parsed.summary,intent:parsed.intent};
    var f=parsed.fields||{}, r;
    if(parsed.intent==='specialty_coverage') r=f.action==='deactivate'?deactivateCoverage(opts):activateCoverage(f,opts);
    else if(parsed.intent==='specialty_select') r=selectSpecialty(f.specialty,opts);
    else if(parsed.intent==='specialty_report') { var rep=ownerReport(getData(opts),f.specialty,opts); r={ok:true,summary:rep.text,report:rep}; }
    else if(parsed.intent==='specialty_risk') { var a=analyze(getData(opts),f.specialty,opts), risks=riskMap(a);
      r={ok:true,summary:'أعلى مخاطر: '+risks.slice(0,3).map(function(x){return x.k+' '+x.score+'/100';}).join('، '),risks:risks}; }
    else r={ok:false,msg:'أمر تخصص غير مدعوم'};
    r.intent=parsed.intent; if(r.ok&&!r.msg)r.msg=r.summary; return r;
  }
  function hookAI() {
    var qa=root.QAICmd; if(!qa||qa.__specialtyHooked)return false;
    var oldParse=qa.parse, oldAsync=qa.parseAsync, oldExec=qa.execute;
    qa.parse=function(text){ return parseCommand(text)||oldParse(text); };
    if(oldAsync)qa.parseAsync=function(text){ var p=parseCommand(text); return p?Promise.resolve(p):oldAsync(text); };
    qa.execute=function(parsed,opts){ var r=executeCommand(parsed,opts); return r||oldExec(parsed,opts); };
    qa.SUGGESTIONS=arr(qa.SUGGESTIONS).concat(['فعّل تغطية الصيدلية وردية ليلية','اقفل تغطية المتخصص','تقرير مالك الصيدلية']);
    qa.__specialtyHooked=true; return true;
  }

  function ownerReport(data, specId, opts) {
    var a=analyze(data,specId,opts), risks=riskMap(a), s=loadState();
    var lines=['تقرير مالك — '+a.specialty.name+' — '+today(0),
      'الحالة: '+(s.coverage&&s.coverage.active?'وضع تغطية مفعّل ('+s.coverage.shift+'، غائب '+s.coverage.absentName+')':'تشغيل عادي'),
      'مبيعات 7 أيام: '+money(a.sales.last7)+' (قبلها '+money(a.sales.prev7)+')',
      'كاش 30 يوم متوقع: '+money(a.cash30)+' · آجل '+money(a.receivables)+' · مستحقات '+money(a.payables),
      'قرب نفاد: '+a.low.length+' · صلاحية/هالك معرض: '+a.expiry.length+' دفعة · عملاء بيختفوا: '+a.churn.length,
      'أعلى مخاطر: '+risks.slice(0,3).map(function(r){return r.k+' '+r.score+'/100';}).join('، '),
      'أهم تنبيهات: '+(a.alerts.slice(0,4).map(function(x){return '['+x.sev+'] '+x.title;}).join('؛ ')||'مفيش تنبيه حرج من البيانات الحالية'),
      'ملحوظة: الأرقام من بيانات التطبيق الحالية؛ الناقص بيبان ناقص ومش بيخترع.'];
    return { text:lines.join('\n'), analysis:a, risks:risks };
  }
  function evaluateRules(a, rules) {
    return arr(rules).filter(function(r){return r.enabled!==false;}).map(function(r){
      var value={cash30:a.cash30,lowCount:a.low.length,expiryCount:a.expiry.length,alertCount:a.alerts.length,sales7:a.sales.last7,churnCount:a.churn.length}[r.metric];
      var hit=value!=null&&((r.op==='<'&&value<num(r.value))||(r.op==='>'&&value>num(r.value))||(r.op==='>='&&value>=num(r.value))||(r.op==='<='&&value<=num(r.value)));
      return { rule:r, value:value, hit:!!hit };
    });
  }
  function runAutomation(opts) {
    opts=opts||{}; var s=loadState(), a=analyze(getData(opts),s.selected,opts), hits=evaluateRules(a,s.rules).filter(function(x){return x.hit;});
    var st=getStaff(opts), actions=[];
    hits.forEach(function(h){
      var r=h.rule, msg='قاعدة «'+r.name+'»: '+r.metric+'='+h.value+' '+r.op+' '+r.value;
      if(r.action==='task'&&st&&st.createTask){ var t=st.createTask({title:'[أتمتة] '+r.name,priority:'عالية',due:today(0),note:msg,from:'specialty-automation'}); actions.push({type:'task',ok:!!(t&&t.ok!==false),detail:msg}); }
      else if(r.action==='approval'){ s.approvals.unshift({id:uid('APR'),title:r.name,detail:msg,status:'pending',at:new Date().toISOString(),source:'automation'}); actions.push({type:'approval',ok:true,detail:msg}); }
      else if(r.action==='chat'&&st&&st.sendMessage){ var m=st.sendMessage({from:'owner',to:'owner',text:msg}); actions.push({type:'chat',ok:!!(m&&m.ok!==false),detail:msg}); }
      else actions.push({type:'log',ok:true,detail:msg});
    });
    s.automationLog=arr(s.automationLog).concat([{at:new Date().toISOString(),hits:hits.length,actions:actions}]).slice(-50);
    audit(s,'automation.run',hits.length+' قاعدة ضربت'); saveState(s);
    return { ok:true,hits:hits,actions:actions,summary:hits.length?'الأتمتة نفذت '+actions.length+' إجراء من '+hits.length+' قاعدة.':'مفيش قاعدة أتمتة ضربت دلوقتي.' };
  }
  function cycleCount(data, specId) {
    var a=analyze(data,specId), items=arr(data&&data.items);
    return items.map(function(it){
      var value=num(it.stock)*num(it.cost), daily=num(it.daily), cover=daily>0?num(it.stock)/daily:999;
      var score=value/1000+(cover<7?40:cover<14?20:0)+(a.expiry.some(function(b){return String(b.itemId)===String(it.id||it.sku);})?30:0);
      return { id:it.id||it.sku,name:it.name,stock:num(it.stock),value:Math.round(value),cover:Math.round(cover*10)/10,
        abc:score>=60?'A أسبوعي':score>=25?'B شهري':'C ربع سنوي',score:Math.round(score) };
    }).sort(function(x,y){return y.score-x.score;}).slice(0,30);
  }
  function branchProfit(data) {
    var branches=arr(data&&data.branches), orders=arr(data&&data.orders), expenses=arr(data&&data.expenses);
    var names={}; branches.forEach(function(b){names[String(b.id||b.name)]=b.name||b.id;});
    orders.forEach(function(o){var k=String(o.branchId||o.branch||'غير محدد');names[k]=names[k]||k;});
    return Object.keys(names).map(function(k){
      var os=orders.filter(function(o){return String(o.branchId||o.branch||'غير محدد')===k;});
      var rev=os.reduce(function(a,o){return a+orderTotal(o);},0);
      var cost=os.reduce(function(a,o){return a+num(o.cost);},0);
      var exp=expenses.filter(function(e){return String(e.branchId||e.branch||'')===k;}).reduce(function(a,e){return a+num(e.amount!=null?e.amount:e.total);},0);
      var estimated=!cost&&rev>0; if(estimated)cost=rev*.72;
      return { branch:names[k],orders:os.length,revenue:Math.round(rev),cost:Math.round(cost),expenses:Math.round(exp),
        profit:Math.round(rev-cost-exp),margin:rev?Math.round((rev-cost-exp)/rev*1000)/10:0,estimatedCost:estimated };
    }).sort(function(a,b){return b.profit-a.profit;});
  }
  function creditRisk(data, limits) {
    limits=limits||{};
    return arr(data&&data.customers).map(function(c){
      var bal=num(c.balance!=null?c.balance:c.debt!=null?c.debt:c.due), limit=num(limits[c.id||c.name],num(c.creditLimit,0));
      var due=parseDate(c.dueDate||c.due), overdue=due?Math.max(0,daysBetween(due,new Date())):num(c.overdueDays);
      var util=limit>0?bal/limit:(bal>0?1:0), score=Math.min(100,Math.round(util*65+Math.min(35,overdue)));
      return { id:c.id||c.name,name:c.name||'عميل',balance:bal,limit:limit,util:Math.round(util*100),overdueDays:overdue,score:score,
        decision:score>=75?'وقف آجل جديد لموافقة مالك':score>=45?'آجل بحذر وتحصيل قبل جديد':'ضمن الحد المسجل' };
    }).filter(function(c){return c.balance>0||c.limit>0;}).sort(function(a,b){return b.score-a.score;});
  }
  function loyaltySegments(data, specId, opts) {
    var a=analyze(data,specId,opts), spend={}, count={};
    arr(data&&data.orders).forEach(function(o){var k=String(o.customerId||o.customer||o.customerName||'');if(!k)return;spend[k]=(spend[k]||0)+orderTotal(o);count[k]=(count[k]||0)+1;});
    var vip=Object.keys(spend).map(function(k){return{name:k,spend:Math.round(spend[k]),orders:count[k]};}).sort(function(x,y){return y.spend-x.spend;}).slice(0,10);
    return { vip:vip, churn:a.churn, offer:{ title:'عرض ولاء بهامش محمي', maxDiscountPct:Math.max(0,Math.floor((a.specialty.params.margin-.08)*100)),
      note:'مسودة عرض فقط؛ الإرسال الخارجي/واتساب مش بيحصل من هنا من غير قناة وموافقة صريحة.' } };
  }
  function employeeScores(opts) {
    var st=getStaff(opts), emps=employees(opts), tasks=[];
    try { tasks=st&&st.listTasks?arr(st.listTasks()):[]; } catch(e){}
    var s=loadState();
    return emps.map(function(e){
      var mine=tasks.filter(function(t){return String(t.assigneeId)===String(e.id);});
      var done=mine.filter(function(t){return /خلصت|done/i.test(t.status||t.statusKey||'');}).length;
      var skills=(s.skills||{})[e.id]||{}, vals=Object.keys(skills).map(function(k){return num(skills[k]);});
      var skillAvg=vals.length?vals.reduce(function(a,b){return a+b;},0)/vals.length:0;
      return { id:e.id,name:e.name,role:e.role,branch:e.branch,tasks:mine.length,done:done,
        completion:mine.length?Math.round(done/mine.length*100):null,skills:skills,skillAvg:Math.round(skillAvg*10)/10,
        note:mine.length?'من مهام مسجلة فعليًا':'لسه مفيش مهام كفاية للحكم' };
    });
  }
  function searchAll(query, data, opts) {
    var q=norm(query); if(!q)return[];
    var out=[];
    function add(type,title,detail,route){ if(norm(title+' '+detail).indexOf(q)>=0)out.push({type:type,title:title,detail:detail,route:route||'specialty'}); }
    SPECIALTIES.forEach(function(s){add('تخصص',s.name,s.focus,'specialty');});
    arr(data&&data.items).forEach(function(it){add('صنف',it.name||'',(it.barcode||it.sku||'')+' · مخزون '+num(it.stock),'specialty');});
    arr(data&&data.customers).forEach(function(c){add('عميل',c.name||'',c.phone||'','specialty');});
    arr(data&&data.suppliers).forEach(function(s){add('مورد',s.name||'',s.phone||'','specialty');});
    employees(opts).forEach(function(e){add('موظف',e.name,e.id+' · '+(e.role||''),'staffhub');});
    var st=getStaff(opts); try{arr(st&&st.listTasks?st.listTasks():[]).forEach(function(t){add('مهمة',t.title,t.status+' · '+(t.assigneeId||''),'staffhub');});}catch(e){}
    ['مركز موافقات','إنذار مبكر','خريطة مخاطر','سيناريوهات','اجتماع وردية','أتمتة','مهام متكررة','تدريب','جرد دوري','استدعاء دفعات','ولاء','ائتمان','ربحية فروع','طوارئ','نسخ واستعادة','اختصارات']
      .forEach(function(x){add('ميزة',x,'داخل التخصص والتغطية','specialty');});
    return out.slice(0,40);
  }
  function exportBackup() {
    var brain=null; try{brain=root.QStore&&root.QStore.kv?root.QStore.kv('brain'):null;}catch(e){}
    return JSON.stringify({ app:'qarar-specialty',version:1,exportedAt:new Date().toISOString(),state:loadState(),brain:brain },null,2);
  }
  function importBackup(text, opts) {
    var gate=can('settings',opts); if(!gate.ok)return{ok:false,msg:gate.msg};
    try {
      var v=JSON.parse(text); if(!v||v.app!=='qarar-specialty'||!v.state)return{ok:false,msg:'ملف نسخة تخصص غير صالح'};
      var s=Object.assign(blankState(),v.state); audit(s,'backup.import','استعادة حالة تخصص'); saveState(s);
      if(v.brain&&root.QStore&&root.QStore.setKv)root.QStore.setKv('brain',v.brain);
      emit('qarar:specialty',{specialty:s.selected,coverage:s.coverage});
      return{ok:true,summary:'اتستعادت حالة التخصص والتغطية والقواعد والموافقات. بيانات المحل نفسها ما اتلمستش.'};
    } catch(e){return{ok:false,msg:'قراءة النسخة فشلت: '+e.message};}
  }
  function solverPreview(data, specId, opts) {
    var spec=specialty(specId||loadState().selected), solver=applySolver(spec,opts);
    if(!root.QDecision||!root.QDecision.objectivePlan){
      /* محرك القرار بقى كسول (مجموعة dios): نطلب تحميله ونقول للمستخدم
         يدوس تاني بعد ثواني بدل «غير متاح» النهائية. */
      try{ if(root.QLazyGroups&&root.QLazyGroups.load) root.QLazyGroups.load('dios'); }catch(e){}
      return{ok:false,msg:'بنجهّز محرك القرار لأول مرة — دوس «السولفر» تاني بعد ثواني.',solver:solver};
    }
    var items=arr(data&&data.items).map(function(it){return{id:it.id||it.sku,name:it.name,cost:num(it.cost),price:num(it.price),stock:num(it.stock),
      daily:num(it.daily),sd:num(it.sd),lead:num(it.lead,spec.params.lead),expiryDays:it.expiryDays!=null?num(it.expiryDays):spec.params.expiryDays,
      shelfLifeDays:it.shelfLifeDays,moq:it.moq,packSize:it.packSize||it.pack,supplierOffers:it.supplierOffers||it.offers,batches:itemBatches(it)};});
    try {
      var plan=root.QDecision.objectivePlan(items,{goal:solver.patch.goal,weights:solver.patch.weights,cash:num(opts&&opts.cash,10000),
        expiryServiceZ:spec.params.expiryZ,lead:spec.params.lead,z:spec.params.z});
      return{ok:true,plan:plan,solver:solver,summary:'السولفر اشتغل بقيود '+spec.name+' على '+items.length+' صنف.'};
    } catch(e){return{ok:false,msg:'السولفر رفض/فشل: '+e.message,solver:solver};}
  }
  var QUEUE_NEXT=[
    'ربط حضور/ورديات حقيقي لاكتشاف غياب المتخصص تلقائيًا بدل التفعيل اليدوي',
    'صلاحيات تخصصية خشنة في QStaff نفسها (dispense/qc_release/recipe_edit/credit_approve) وفرضها خادميًا بعد backend',
    'حرارة ثلاجات/معدات من حساسات أو إدخال مجدول مع LOCKED للدفعات المتأثرة',
    'OCR فواتير وباركود كاميرا أوسع بعد اختبار أجهزة حقيقية',
    'ترجمة بشرية لباقي اللغات ونصوص تخصصية كاملة',
    'مزامنة جهازين حية للمهام والشات والموافقات بعد نشر Worker+D1 بموافقة فهد',
    'تكاملات POS/ERP حقيقية بمفاتيح عميل واختبار بياناته',
    'قياس محل حقيقي أسبوعين قبل/بعد قبل أي ادعاء تفوق أو بيع واسع'
  ];

  /* ================= UI ================= */
  var UI={ flash:'', flashKind:'ok', search:[], scenario:null, solver:null, parsed:null, barcode:'' };
  /* جيل الحساب + حالة كاميرا مركزية (مش closure): أي فتح كاميرا يلتقط الجيل
     ورقم المحاولة قبل getUserMedia وأي انتظار (play/detect)، ولو الحساب
     اتبدّل أو المحاولة اتلغت/اتستبدلت فالـstream اللي يوصل متأخر تتوقف
     tracks فورًا من غير تركيب video ولا كتابة نتيجة/رسالة تحت الحساب الجديد.
     مستمع التبديل نفسه بيوقف stream/timer الحاليين حتى لو العنصر مش معروض. */
  var acctGen=0, camAttempt=0;
  var cam={ stream:null, timer:null, video:null };
  /* تعرف صوتي مركزي بنفس حارس الكاميرا: جيل حساب + رقم محاولة لكل بدء.
     نتيجة/خطأ/نهاية من محاولة بدأت تحت حساب أو اتلغت يدويًا أو اتستبدلت
     ببدء جديد = صفر كتابة أمر/نص وصفر تنفيذ وصفر فلاش تحت الحساب الجديد،
     ومستمع التبديل بيوقف الميكروفون الشغال فورًا حتى لو الواجهة مش معروضة.
     الإبطال (زيادة المحاولة وتصفير المرجع) بيحصل قبل abort/stop عشان أي
     onerror/onend متزامن من الإيقاف نفسه يبقى قديم وصامت. */
  var voiceAttempt=0, voiceRec=null;
  function stopVoice() {
    voiceAttempt++; /* إبطال أي نتيجة/خطأ/نهاية لسه معلّقة من المحاولة دي */
    var rec=voiceRec; voiceRec=null;
    if (rec) { try { if (rec.abort) rec.abort(); else if (rec.stop) rec.stop(); } catch(e){} }
  }
  function stopBarcode() {
    camAttempt++; /* إبطال أي getUserMedia/play/detect لسه معلّق من المحاولة دي */
    if (cam.timer) { clearInterval(cam.timer); cam.timer=null; }
    if (cam.stream) { try { cam.stream.getTracks().forEach(function(t){t.stop();}); } catch(e){} cam.stream=null; }
    if (cam.video) {
      try { cam.video.srcObject=null; } catch(e){}
      try { if (cam.video.remove) cam.video.remove(); } catch(e){}
      cam.video=null;
    }
  }
  /* بوابة نسخ/تصدير/نطق تقرير: بيانات وهمية/demo (علم demo في المستند أو
     صنف موسوم demo أو QTestData.active أو quickstart.demo أو isDemo من
     QDataGate) أو تالفة/corrupt (علم corrupt أو isCorrupt أو QD.load بيرمي
     أو مخزن التخصص نفسه غير مقروء) = قفل فعلي داخل المعالج ضد النقر
     القسري، بسبب عربي يسمي الحالة وصفر clipboard/تصدير/نطق.
     قرار واعٍ بخصوص canJudge: تقرير المالك هنا ملخص سجلات فعلية مسجلة
     (مبيعات/آجل/قرب نفاد من البيانات الحالية وملحوظة صريحة إن الناقص
     بيبان ناقص) مش توصية شراء/قرار تنفيذي، فـ«ناقص للحكم» وحده ما
     يقفلش نسخه — زي سياسة تصدير السجلات الفعلية في باقي الوحدات.
     اللي بيقفل هو الوهمي/التالف بس، لأنه رقم مش بتاع المحل أصلًا. */
  function exportGate(what) {
    var D=null, corrupt=false, demo=false;
    try { D=(root.QD&&root.QD.load)?root.QD.load():null; } catch(e){ corrupt=true; }
    if (D&&D.corrupt===true) corrupt=true;
    if (D&&D.demo===true) demo=true;
    if (root.QDataGate&&root.QDataGate.evaluate) {
      try { var g=root.QDataGate.evaluate(D||undefined);
        if (g) { if (g.isCorrupt===true) corrupt=true; if (g.isDemo===true) demo=true; } } catch(e2){}
    }
    if (!demo) { try { if (root.QTestData&&root.QTestData.active) demo=!!root.QTestData.active(); } catch(e3){} }
    if (!demo&&D&&Array.isArray(D.items)) demo=D.items.some(function(x){return x&&x.demo===true;});
    if (!demo) { try {
      var made=(root.QStore&&root.QStore.kv)?root.QStore.kv('quickstart.demo'):null;
      if (made&&Array.isArray(made.items)&&made.items.length) demo=true;
    } catch(e4){} }
    if (!corrupt) { try {
      var raw=storage().getItem(KEY);
      if (raw&&raw!=='null') { var v=JSON.parse(raw); if (!v||typeof v!=='object'||Array.isArray(v)) corrupt=true; }
    } catch(e5){ corrupt=true; } }
    if (corrupt) return { ok:false, blocked:true, gate:'corrupt',
      msg:'مقفول: البيانات تالفة/غير مقروءة سليم — '+what+' واقف لحد ما تسترجع نسخة سليمة، عشان ما يطلعش رقم غلط لحد.' };
    if (demo) return { ok:false, blocked:true, gate:'demo',
      msg:'مقفول: دي بيانات وهمية/تجريبية — '+what+' واقف لحد ما تمسح التجريبي وتدخل أرقامك الحقيقية.' };
    return null;
  }
  /* تبديل حساب: أمر معلّق بانتظار تأكيد/نتائج بحث/سيناريو/سولفر/باركود من حساب
     ما يترسمش ولا يتنفذ تحت غيره. تصفير ذاكرة بس — صفر كتابة في مخزن الجديد.
     الكاميرا بتتوقف هنا فورًا (stream/timer/video) حتى لو مش معروضة، والجيل
     بيزيد قبلها فأي وعد معلّق من الحساب القديم يبقى صامت تمامًا. */
  try {
    if (root.addEventListener) root.addEventListener('qarar:account', function () {
      acctGen++;
      stopBarcode();
      stopVoice(); /* ميكروفون حساب A ما يكملش استماع تحت B */
      UI = { flash:'', flashKind:'ok', search:[], scenario:null, solver:null, parsed:null, barcode:'' };
      mem = {};
    });
  } catch (e) {}
  function langEn(){ try{return root.QI18n&&root.QI18n.language&&root.QI18n.language()==='en';}catch(e){return false;} }
  function listHtml(items, empty){ return items&&items.length?'<ul class="sp-list">'+items.map(function(x){return '<li>'+x+'</li>';}).join('')+'</ul>':'<p class="sp-muted">'+esc(empty||'مفيش بيانات كفاية لسه.')+'</p>'; }
  function innerHtml() {
    var gate=can('view'); if(!gate.ok)return '<div class="sp-wrap"><section class="sp-card sp-denied"><h1>التخصص والتغطية</h1><p>'+esc(gate.msg)+'</p></section></div>';
    var s=loadState(), spec=specialty(s.selected), data=getData(), a=analyze(data,spec.id), risks=riskMap(a), emps=employees();
    var cov=s.coverage||{}, active=!!cov.active, rep=ownerReport(data,spec.id);
    var approvals=arr(s.approvals), pending=approvals.filter(function(x){return x.status==='pending';});
    var branches=branchProfit(data), credit=creditRisk(data,s.creditLimits), loyalty=loyaltySegments(data,spec.id), counts=cycleCount(data,spec.id), scores=employeeScores();
    var en=langEn();
    /* سبب قفل النسخ/التصدير باين على الزراير نفسها؛ والحارس الحقيقي جوه المعالج */
    var eg=exportGate('نسخ/تصدير/نطق تقرير التخصص');
    var egAttr=eg?' disabled title="'+esc(eg.msg)+'"':'';
    var h='<div class="sp-hero"><div><span class="sp-eyebrow">'+(en?'Specialty & cover':'التخصص والتغطية')+'</span>'+
      '<h1>'+spec.icon+' '+esc(en?spec.en:spec.name)+'</h1><p>'+esc(spec.focus)+' · '+esc(spec.terms.item)+' · '+esc(spec.terms.customer)+'</p>'+
      (en?'<p class="sp-muted">Deep specialty guidance remains Arabic until human translation.</p>':'')+'</div>'+
      '<div class="sp-status '+(active?'on':'')+'" role="status"><b>'+(active?'● وضع غياب المتخصص مفعّل':'○ وضع التغطية مش مفعّل')+'</b>'+
      '<span>'+(active?esc(cov.specialtyLabel||spec.name)+' · '+esc(cov.shift||'')+' · غائب: '+esc(cov.absentName||'')+' · مهام '+arr(cov.taskIds).length:'اختار تخصص وفعّل عند غياب صاحبه')+'</span></div></div>';
    if(UI.flash)h+='<div class="sp-flash '+UI.flashKind+'" role="status">'+esc(UI.flash)+'</div>';
    h+='<section class="sp-card"><h2>1) اختار التخصص — بيغيّر التطبيق فورًا</h2><div class="sp-grid sp-specs" role="radiogroup" aria-label="التخصص">'+
      SPECIALTIES.map(function(x){return '<button type="button" class="sp-spec '+(x.id===spec.id?'on':'')+'" data-sp-act="select" data-id="'+x.id+'" aria-pressed="'+(x.id===spec.id)+'"><span>'+x.icon+'</span><b>'+esc(en?x.en:x.name)+'</b><small>'+esc(x.focus)+'</small></button>';}).join('')+
      '</div><div class="sp-cols"><div><h3>KPIs التخصص</h3>'+listHtml(a.kpiValues.map(function(k){return '<b>'+esc(k.k)+':</b> '+esc(k.v);} ))+'</div>'+
      '<div><h3>قيود السولفر والتشغيل</h3>'+listHtml(spec.constraints.map(esc))+'<p class="sp-note">أوزان سولفر: ربح '+spec.params.weights.profit+' · توافر '+spec.params.weights.availability+' · سيولة '+spec.params.weights.liquidity+' · طاقة '+spec.params.weights.energy+' · تسليم '+spec.params.weights.delivery+' · مهلة '+spec.params.lead+' يوم · صلاحية خطر '+spec.params.expiryDays+' يوم.</p>'+
      '<button class="sp-btn" data-sp-act="solver">شغّل السولفر بقيود التخصص</button> <button class="sp-btn ghost" data-sp-act="go" data-route="coach">افتح العقل الذكي</button>'+
      (UI.solver?'<p class="sp-result">'+esc(UI.solver)+'</p>':'')+'</div></div></section>';
    h+='<section class="sp-card sp-cover"><h2>2) وضع غياب المتخصص</h2><p class="sp-muted">التفعيل حقيقي محليًا: حالة محفوظة وبادج دائم، مهام SOP بتتعمل في QStaff، الحساس بيتصعّد للمالك، وصلاحيات البديل ما بتتوسعش. العمليات المرخصة/السلامة مقفولة لحد متخصص مرخص حاضر.</p>'+
      '<div class="sp-form"><label>الوردية<select id="spShift"><option>صباحية</option><option>مسائية</option><option>ليلية</option><option>الحالية</option></select></label>'+
      '<label>المتخصص الغائب<select id="spAbsent"><option value="">المتخصص (غير محدد)</option>'+emps.map(function(e){return '<option value="'+esc(e.id)+'">'+esc(e.name)+' — '+esc(e.role||'')+'</option>';}).join('')+'</select></label>'+
      '<label>أو اكتب الاسم<input id="spAbsentName" placeholder="اسم الغائب"></label></div>'+
      '<div class="sp-row">'+(active?'<button class="sp-btn danger" data-sp-act="deactivate">إيقاف وضع التغطية</button>':'<button class="sp-btn primary" id="spActivate" data-sp-act="activate">تفعيل وضع غياب المتخصص</button>')+
      '<button class="sp-btn" data-sp-act="go" data-route="staffhub">المهام والشات</button></div>';
    if(active){
      var plan=coveragePlan(cov.specialty||spec.id,{shift:cov.shift,absentId:cov.absentId,absentName:cov.absentName},emps);
      h+='<h3>خطة التغطية الحالية — DEGRADED</h3><p>'+esc(plan.explanation)+'</p>'+listHtml(plan.tasks.map(function(t,i){
        var done=cov.checklist&&cov.checklist[i]; return '<label class="sp-check"><input type="checkbox" data-sp-check="'+i+'" '+(done?'checked':'')+'> <span><b>'+esc(t.title)+'</b><br><small>مسند: '+esc(t.assigneeName)+' · '+esc(t.priority)+' · '+esc(t.checklist.join(' ← '))+'</small></span></label>';}))+
        '<h3>مقفول ومصعّد للمالك/المرخص</h3>'+listHtml(plan.escalations.map(function(x){return '<b>'+esc(x.title)+'</b> — '+esc(x.rule);}));
    }
    h+='</section>';
    h+='<section class="sp-card"><h2>إنذار مبكر + خريطة مخاطر</h2><div class="sp-cols"><div><h3>تنبيهات من بياناتك</h3>'+
      listHtml(a.alerts.map(function(x){return '<span class="sp-sev '+x.sev+'">'+x.sev+'</span> <b>'+esc(x.title)+'</b><br><small>'+esc(x.detail)+' · '+esc(x.action)+'</small>';}),'مفيش تنبيه من البيانات الحالية.')+
      '</div><div><h3>مخاطر مرتبة</h3>'+risks.map(function(r){return '<div class="sp-risk"><span>'+esc(r.k)+'</span><div><i style="width:'+r.score+'%"></i></div><b>'+r.score+'/100 '+r.level+'</b><small>'+esc(r.detail)+'</small></div>';}).join('')+'</div></div></section>';
    h+='<section class="sp-card"><h2>أمر AI / صوت / باركود / بحث شامل</h2><p class="sp-muted">جرّب: «فعّل تغطية الصيدلية وردية ليلية» — هيطلب تأكيد قبل التنفيذ. نفس الأمر شغال في مساعد الموظفين.</p>'+
      '<div class="sp-row"><input id="spCommand" class="sp-input grow" placeholder="اكتب أمر تخصصي"><button class="sp-btn primary" data-sp-act="command">افهم الأمر</button><button class="sp-btn" data-sp-act="voice">🎙 صوت</button></div>'+
      (UI.parsed?'<div class="sp-confirm"><b>تأكيد قبل التنفيذ:</b> '+esc(UI.parsed.summary)+'<div class="sp-row"><button class="sp-btn primary" data-sp-act="command-confirm">نفّذ</button><button class="sp-btn" data-sp-act="command-cancel">إلغاء</button></div></div>':'')+
      '<div class="sp-row"><input id="spSearch" class="sp-input grow" placeholder="بحث شامل: صنف، باركود، عميل، موظف، مهمة، ميزة"><button class="sp-btn" data-sp-act="search">ابحث</button><button class="sp-btn" data-sp-act="camera">📷 باركود كاميرا</button></div>'+
      (UI.barcode?'<p class="sp-result">'+esc(UI.barcode)+'</p>':'')+
      (UI.search.length?listHtml(UI.search.map(function(x){return '<button class="sp-link" data-sp-act="go" data-route="'+esc(x.route)+'">'+esc(x.type)+': '+esc(x.title)+'</button> <small>'+esc(x.detail)+'</small>';})):'')+
      '<p class="sp-note">اختصارات: Alt+S التخصص · Alt+/ بحث · Alt+R تقرير مالك · Alt+C تجهيز التغطية (من غير تفعيل تلقائي).</p></section>';
    h+='<section class="sp-card"><h2>مركز قرارات وموافقات ('+pending.length+' معلقة)</h2>'+
      '<div class="sp-row"><input id="spApprovalTitle" class="sp-input grow" placeholder="قرار محتاج موافقة"><button class="sp-btn" data-sp-act="approval-add">اطلب موافقة</button>'+
      '<button class="sp-btn" data-sp-act="approval-from-alerts">حوّل أهم تنبيه لموافقة</button></div>'+
      listHtml(approvals.slice(0,12).map(function(x){return '<b>'+esc(x.title)+'</b> — '+esc(x.status)+'<br><small>'+esc(x.detail||'')+'</small>'+
        (x.status==='pending'?' <button class="sp-mini" data-sp-act="approval-decide" data-id="'+x.id+'" data-decision="approved">اعتماد</button> <button class="sp-mini" data-sp-act="approval-decide" data-id="'+x.id+'" data-decision="rejected">رفض</button>':'');}),'مفيش موافقات مسجلة.')+'</section>';
    h+='<details class="sp-card" open><summary>محاكاة سيناريوهات + تقرير مالك + ملخص صوتي/نصي</summary>'+
      '<div class="sp-form"><label>سعر %<input id="spScPrice" type="number" value="5"></label><label>طلب %<input id="spScDemand" type="number" value="-3"></label><label>تكلفة %<input id="spScCost" type="number" value="4"></label><label>أيام<input id="spScDays" type="number" value="30"></label></div>'+
      '<div class="sp-row"><button class="sp-btn primary" data-sp-act="scenario">شغّل سيناريو</button><button class="sp-btn" data-sp-act="preset" data-p="optimistic">متفائل</button><button class="sp-btn" data-sp-act="preset" data-p="supplier">مورد وقف</button><button class="sp-btn" data-sp-act="preset" data-p="outage">انقطاع/ذروة</button></div>'+
      (UI.scenario?'<p class="sp-result">'+esc(UI.scenario)+'</p>':'')+
      '<pre class="sp-report" id="spOwnerReport">'+esc(rep.text)+'</pre><div class="sp-row"><button class="sp-btn" data-sp-act="copy-report"'+egAttr+'>نسخ التقرير</button><button class="sp-btn" data-sp-act="speak"'+egAttr+'>🔊 اقرأ الملخص</button></div>'+(eg?'<p class="sp-note">'+esc(eg.msg)+'</p>':'')+'</details>';
    h+='<details class="sp-card"><summary>اجتماع وردية + تسليم وردية</summary><h3>أجندة مقترحة من التنبيهات والمهام</h3>'+
      listHtml(a.alerts.slice(0,5).map(function(x){return esc(x.title)+' — '+esc(x.action);}).concat(['مراجعة مهام التغطية المفتوحة','قرارات محتاجة مالك: '+pending.length]))+
      '<textarea id="spMeeting" class="sp-input" rows="4" placeholder="محضر الاجتماع: كل سطر متابعة يتحول لمهمة"></textarea>'+
      '<div class="sp-row"><button class="sp-btn primary" data-sp-act="meeting">احفظ المحضر واعمل مهام متابعة</button></div>'+
      '<textarea id="spHandover" class="sp-input" rows="3" placeholder="تسليم وردية: إيه خلص، إيه واقف، إيه خطر"></textarea>'+
      '<button class="sp-btn" data-sp-act="handover">احفظ وابعت للمالك في الشات المحلي</button>'+
      listHtml(arr(s.handovers).slice(-3).reverse().map(function(x){return esc(x.at.slice(0,16).replace('T',' '))+' — '+esc(x.text);}))+'</details>';
    h+='<details class="sp-card"><summary>قواعد أتمتة إذا/إذن + مهام متكررة</summary>'+
      '<div class="sp-form"><label>اسم القاعدة<input id="spRuleName" placeholder="كاش خطر"></label><label>المقياس<select id="spRuleMetric"><option value="cash30">كاش 30 يوم</option><option value="lowCount">قرب نفاد</option><option value="expiryCount">صلاحية خطر</option><option value="alertCount">تنبيهات</option><option value="sales7">مبيعات 7 أيام</option><option value="churnCount">عملاء بيختفوا</option></select></label>'+
      '<label>شرط<select id="spRuleOp"><option>&lt;</option><option>&gt;</option><option>&gt;=</option><option>&lt;=</option></select></label><label>قيمة<input id="spRuleValue" type="number" value="0"></label>'+
      '<label>إذن<select id="spRuleAction"><option value="task">اعمل مهمة</option><option value="approval">اطلب موافقة</option><option value="chat">رسالة مالك</option><option value="log">سجل فقط</option></select></label></div>'+
      '<div class="sp-row"><button class="sp-btn" data-sp-act="rule-add">ضيف قاعدة</button><button class="sp-btn primary" data-sp-act="automation-run">شغّل الأتمتة دلوقتي</button></div>'+
      listHtml(arr(s.rules).map(function(r){return '<b>'+esc(r.name)+'</b>: إذا '+esc(r.metric)+' '+esc(r.op)+' '+esc(r.value)+' إذن '+esc(r.action)+' <button class="sp-mini" data-sp-act="rule-toggle" data-id="'+r.id+'">'+(r.enabled===false?'تفعيل':'إيقاف')+'</button> <button class="sp-mini" data-sp-act="rule-del" data-id="'+r.id+'">حذف</button>';}),'مفيش قواعد أتمتة.')+
      '<h3>مهام متكررة</h3><div class="sp-form"><label>عنوان<input id="spRecTitle" placeholder="جرد أساسي"></label><label>كل كام يوم<input id="spRecDays" type="number" value="7" min="1"></label><label>مسند<select id="spRecEmp"><option value="">غير مسند</option>'+emps.map(function(e){return '<option value="'+esc(e.id)+'">'+esc(e.name)+'</option>';}).join('')+'</select></label></div>'+
      '<div class="sp-row"><button class="sp-btn" data-sp-act="rec-add">ضيف متكررة</button><button class="sp-btn primary" data-sp-act="rec-run">نفّذ المستحق</button></div>'+
      listHtml(arr(s.recurring).map(function(r){return '<b>'+esc(r.title)+'</b> كل '+r.everyDays+' يوم · الجاي '+esc(r.nextDue||today(0));}),'مفيش مهام متكررة.')+'</details>';
    h+='<details class="sp-card"><summary>تقييم موظفين ومهارات + تدريب داخل التطبيق</summary>'+
      listHtml(scores.map(function(x){return '<b>'+esc(x.name)+'</b> — مهام '+x.done+'/'+x.tasks+(x.completion!=null?' ('+x.completion+'%)':'')+' · مهارات '+x.skillAvg+'/5 · '+esc(x.note);}),'ضيف موظفين من شاشة الموظفين والمساعد عشان التقييم يبقى من مهام حقيقية.')+
      '<div class="sp-form"><label>موظف<select id="spSkillEmp">'+emps.map(function(e){return '<option value="'+esc(e.id)+'">'+esc(e.name)+'</option>';}).join('')+'</select></label><label>مهارة<input id="spSkillName" placeholder="FEFO / كاشير / جرد"></label><label>تقييم 1-5<input id="spSkillVal" type="number" min="1" max="5" value="3"></label></div>'+
      '<button class="sp-btn" data-sp-act="skill-save">احفظ مهارة</button><h3>تدريب '+esc(spec.name)+'</h3>'+
      listHtml(spec.sop.concat(spec.sensitive.map(function(x){return 'حد خطر: '+x;})).map(function(lesson,i){
        var done=s.training&&s.training[spec.id+':'+i]; return '<label class="sp-check"><input type="checkbox" data-sp-training="'+i+'" '+(done?'checked':'')+'> <span>'+esc(lesson)+'</span></label>';}))+'</details>';
    h+='<details class="sp-card"><summary>جرد دوري ذكي + دفعات واستدعاء وجودة + صيانة</summary><h3>أولوية جرد ABC</h3>'+
      listHtml(counts.slice(0,12).map(function(x){return '<b>'+esc(x.name)+'</b> — '+x.abc+' · مخزون '+x.stock+' · قيمة '+money(x.value)+' · تغطية '+x.cover+' يوم';}),'مفيش أصناف للجرد.')+
      '<div class="sp-form"><label>صنف للعد<select id="spCountItem">'+counts.slice(0,30).map(function(x){return '<option value="'+esc(x.id)+'">'+esc(x.name)+' (مسجل '+x.stock+')</option>';}).join('')+'</select></label><label>العدد الفعلي<input id="spCountActual" type="number"></label></div>'+
      '<button class="sp-btn" data-sp-act="count-save">سجّل جرد (الفرق الكبير يروح موافقة)</button>'+
      '<h3>دفعات</h3>'+listHtml(a.batches.slice(0,15).map(function(b){var held=arr(s.qualityHolds).some(function(x){return x.batch===b.id&&x.itemId===b.itemId;});
        return '<b>'+esc(b.item)+'</b> دفعة '+esc(b.id)+' · '+b.qty+' · صلاحية '+esc(b.expiry||'غير مسجلة')+(held?' · <b>محجورة/استدعاء</b>':'')+
        ' <button class="sp-mini" data-sp-act="batch-hold" data-batch="'+esc(b.id)+'" data-item="'+esc(b.itemId)+'" data-name="'+esc(b.item)+'">حجز/استدعاء</button>';}),'مفيش دفعات مسجلة؛ سجّل batch/expiry على الصنف.')+
      '<h3>صيانة وقائية</h3>'+listHtml(a.maintenance.map(function(m){return esc(m.name)+' — '+esc(m.due)+(m.mock?' <b>(قالب mock)</b>':'');}))+'</details>';
    h+='<details class="sp-card"><summary>تسعير وعروض + موردين + ولاء + ائتمان عملاء</summary><h3>تسعير بهامش '+pct(spec.params.margin*100)+'</h3>'+
      listHtml(a.pricing.slice(0,10).map(function(x){return '<b>'+esc(x.name)+'</b>: سعر '+x.price+' تكلفة '+x.cost+' هامش '+x.margin+'% · مقترح '+x.suggested+' · أقصى خصم آمن '+x.maxPromoPct+'%';}),'مفيش صنف تحت هامش التخصص من البيانات المسجلة.')+
      '<h3>مقارنة موردين</h3>'+listHtml(a.supplierCompare.slice(0,10).map(function(x){return '<b>'+esc(x.item)+'</b>: الأفضل '+esc(x.best.supplier)+' بتكلفة واصلة '+Math.round(x.best.landed*100)/100+' ومهلة '+x.best.lead+' يوم'+(x.savingPct?' · توفير '+x.savingPct+'% عن التالي':'');}),'مفيش عروض موردين مسجلة على الأصناف.')+
      '<h3>ولاء</h3><p>VIP: '+esc(loyalty.vip.slice(0,5).map(function(x){return x.name+' '+money(x.spend);}).join('، ')||'مفيش بيانات كفاية')+'</p><p>'+esc(loyalty.offer.title)+' · أقصى خصم '+loyalty.offer.maxDiscountPct+'%. '+esc(loyalty.offer.note)+'</p>'+
      '<button class="sp-btn" data-sp-act="loyalty-draft">اعمل مسودة عرض وموافقة</button>'+
      '<h3>ائتمان عملاء</h3>'+listHtml(credit.slice(0,12).map(function(c){return '<b>'+esc(c.name)+'</b>: رصيد '+money(c.balance)+' / حد '+(c.limit?money(c.limit):'غير مسجل')+' · خطر '+c.score+'/100 · '+esc(c.decision);}),'مفيش أرصدة ائتمان مسجلة.')+
      '<div class="sp-form"><label>عميل<select id="spCreditCust">'+arr(data.customers).map(function(c){return '<option value="'+esc(c.id||c.name)+'">'+esc(c.name)+'</option>';}).join('')+'</select></label><label>حد ائتمان<input id="spCreditLimit" type="number"></label></div><button class="sp-btn" data-sp-act="credit-save">احفظ حد الائتمان</button></details>';
    h+='<details class="sp-card"><summary>مصروفات وربحية فروع + مقارنة فروع</summary>'+
      (branches.length?'<div class="sp-tablewrap"><table class="sp-table"><thead><tr><th>فرع</th><th>طلبات</th><th>إيراد</th><th>مصروفات</th><th>ربح مسجل</th><th>هامش مسجل</th></tr></thead><tbody>'+
      branches.map(function(b){return '<tr><td>'+esc(b.branch)+(b.estimatedCost?' *':'')+'</td><td>'+b.orders+'</td><td>'+money(b.revenue)+'</td><td>'+money(b.expenses)+'</td><td>'+money(b.profit)+'</td><td>'+b.margin+'%</td></tr>';}).join('')+
      '</tbody></table></div><p class="sp-note">* تكلفة تقديرية 72% لو تكلفة الطلبات مش مسجلة.</p>':'<p class="sp-muted">مفيش طلبات/فروع كفاية للمقارنة.</p>')+'</details>';
    h+='<details class="sp-card"><summary>خطة طوارئ انقطاع/مورد + نسخ واستعادة + طابور تالي</summary>'+
      '<div class="sp-row"><button class="sp-btn danger" data-sp-act="emergency" data-kind="outage">تفعيل طوارئ انقطاع</button><button class="sp-btn danger" data-sp-act="emergency" data-kind="supplier">تفعيل طوارئ مورد وقف</button></div>'+
      (s.emergency?'<p class="sp-result">طوارئ نشطة محليًا: '+esc(s.emergency.kind)+' من '+esc(s.emergency.at.slice(0,16).replace('T',' '))+' · مهام '+arr(s.emergency.taskIds).length+'</p>':'')+
      listHtml(['أمّن سلامة الناس والمعدات والثلاجات الأول','حوّل الحساس لمالك/مرخص واقفل المتأثر بس','بيع/تشغيل يدوي مسجل ورقيًا ثم إدخال لاحق','مورد بديل من مقارنة العروض وحد شراء طارئ بموافقة','رسالة فريق واضحة: إيه شغال وإيه واقف وإمتى التحديث الجاي'].map(esc))+
      '<h3>نسخة حالة التخصص</h3><textarea id="spBackup" class="sp-input" rows="5" placeholder="تصدير/استيراد JSON لحالة التخصص فقط"></textarea>'+
      '<div class="sp-row"><button class="sp-btn" data-sp-act="backup-export"'+egAttr+'>صدّر نسخة</button><button class="sp-btn" data-sp-act="backup-import">استعد من النص</button></div>'+(eg?'<p class="sp-note">'+esc(eg.msg)+'</p>':'')+
      '<h3>طابور إضافات تالي (مش منفذة ومتقالة كده)</h3>'+listHtml(QUEUE_NEXT.map(esc))+'</details>';
    h+='<section class="sp-card"><h2>تقارير وأوامر التخصص</h2><div class="sp-cols"><div><h3>تقارير</h3>'+listHtml(spec.reports.map(esc))+'</div><div><h3>أوامر AI</h3>'+listHtml(spec.commands.map(function(c){return '<button class="sp-link" data-sp-act="command-fill" data-text="'+esc(c)+'">'+esc(c)+'</button>';}))+'</div></div>'+
      '<p class="sp-note">حدود صريحة: المساعد parser محلي مش LLM حي؛ المزامنة بين موبايلات والرسائل الخارجية والدفع وERP/POS الحقيقي لسه مش منشورة. الشات والمهام هنا محليين على الجهاز لحد backend.</p></section>';
    return h;
  }
  function view(){ return '<div id="specialtyHub" class="sp-wrap">'+innerHtml()+'</div>'; }
  function rerender(){ var r=document.getElementById('specialtyHub'); if(r){r.innerHTML=innerHtml(); bind();} updateBadge(); }
  function flash(msg,kind){ UI.flash=msg||''; UI.flashKind=kind||'ok'; rerender(); }
  function val(id){ var e=document.getElementById(id); return e?e.value:''; }
  function createTasks(list, from) {
    var st=root.QStaff, ids=[]; if(!st||!st.createTask)return ids;
    list.forEach(function(t){ try{var r=st.createTask({title:t.title,assigneeId:t.assigneeId||undefined,priority:t.priority||'عادية',due:t.due||today(0),note:t.note||'',from:from||'specialty'}); if(r&&r.task)ids.push(r.task.id);}catch(e){} });
    return ids;
  }
  function onClick(ev) {
    var btn=ev.target.closest&&ev.target.closest('[data-sp-act]'); if(!btn)return;
    var act=btn.getAttribute('data-sp-act'), s=loadState(), spec=specialty(s.selected);
    try {
      if(act==='select'){ var r=selectSpecialty(btn.getAttribute('data-id')); flash(r.summary); }
      else if(act==='activate'){
        var sel=document.getElementById('spAbsent'), absentId=sel?sel.value:'';
        var absentName=val('spAbsentName').trim()||(sel&&sel.selectedIndex>0?sel.options[sel.selectedIndex].text.split(' — ')[0]:'المتخصص');
        var rr=activateCoverage({specialty:spec.id,shift:val('spShift')||'الحالية',absentId:absentId,absentName:absentName});
        flash(rr.ok?rr.summary:rr.msg,rr.ok?'ok':'err');
      }
      else if(act==='deactivate'){ var rd=deactivateCoverage(); flash(rd.ok?rd.summary:rd.msg,rd.ok?'ok':'err'); }
      else if(act==='go'){ if(root.QShell&&root.QShell.go)root.QShell.go(btn.getAttribute('data-route')); }
      else if(act==='solver'){ var sp=solverPreview(getData(),spec.id); UI.solver=sp.ok?sp.summary+' صرف مخطط: '+money(sp.plan&&(sp.plan.totalSpend||sp.plan.spend||0))+' · سطور '+(sp.plan&&arr(sp.plan.rows).length):sp.msg; flash(UI.solver,sp.ok?'ok':'err'); }
      else if(act==='command'||act==='command-fill'){
        var text=act==='command-fill'?btn.getAttribute('data-text'):val('spCommand');
        UI.parsed=parseCommand(text); if(!UI.parsed)flash('مش فاهم الأمر التخصصي ده. جرّب: فعّل تغطية '+spec.name,'err'); else rerender();
      }
      else if(act==='command-confirm'){ if(!UI.parsed){flash('مفيش أمر معلّق للتنفيذ — اكتب الأمر من جديد.','err');return;} var rc=executeCommand(UI.parsed,{confirmed:true}); UI.parsed=null; flash(rc&&rc.ok?(rc.summary||rc.msg):((rc&&rc.msg)||'منفذش'),rc&&rc.ok?'ok':'err'); }
      else if(act==='command-cancel'){ UI.parsed=null; flash('اتلغى الأمر، مفيش حاجة اتنفذت.'); }
      else if(act==='voice'){
        var SR=root.SpeechRecognition||root.webkitSpeechRecognition;
        if(!SR){flash('التعرف الصوتي مش متاح في المتصفح ده؛ اكتب الأمر نصيًا.','err');return;}
        stopVoice(); /* بدء جديد يقفل السابق: نتيجته المتأخرة مهملة */
        var vgen=acctGen, vattempt=++voiceAttempt;
        function vstale(){ return vgen!==acctGen||vattempt!==voiceAttempt; }
        var rec=new SR(); voiceRec=rec;
        rec.lang=langEn()?'en-US':'ar-EG'; rec.interimResults=false; /* مفيش نتائج مؤقتة في المسار ده؛ والحارس بيغطي أي onresult مهما كان نوعه */
        rec.onresult=function(e){ if(vstale())return; voiceAttempt++; if(voiceRec===rec)voiceRec=null;
          var t=e.results[0][0].transcript; var i=document.getElementById('spCommand'); if(i)i.value=t; UI.parsed=parseCommand(t); rerender(); };
        rec.onerror=function(){ if(vstale())return; voiceAttempt++; if(voiceRec===rec)voiceRec=null;
          flash('الصوت ما اتسمعش كويس؛ جرّب تاني أو اكتب.','err'); };
        rec.onend=function(){ if(vstale())return; voiceAttempt++; if(voiceRec===rec)voiceRec=null; };
        try{ rec.start(); }catch(e2){ voiceAttempt++; if(voiceRec===rec)voiceRec=null; throw e2; }
        flash('بسمعك… قول الأمر.');
      }
      else if(act==='search'){ UI.search=searchAll(val('spSearch'),getData()); UI.barcode=UI.search.length?'لقيت '+UI.search.length+' نتيجة.':'مفيش نتيجة مطابقة.'; rerender(); }
      else if(act==='camera'){ startBarcode(); }
      else if(act==='approval-add'||act==='approval-from-alerts'){
        var title=act==='approval-from-alerts'?(analyze(getData(),spec.id).alerts[0]||{}).title:val('spApprovalTitle').trim();
        if(!title){flash('اكتب عنوان القرار أو مفيش تنبيه لتحويله.','err');return;}
        s.approvals.unshift({id:uid('APR'),title:title,detail:'طلب من شاشة '+spec.name,status:'pending',at:new Date().toISOString(),source:'manual'});
        audit(s,'approval.create',title); saveState(s); flash('اتعمل طلب موافقة معلق.');
      }
      else if(act==='approval-decide'){
        var gate=can('approve'); if(!gate.ok){flash(gate.msg,'err');return;}
        var ap=s.approvals.filter(function(x){return x.id===btn.getAttribute('data-id');})[0];
        if(ap){ap.status=btn.getAttribute('data-decision');ap.decidedAt=new Date().toISOString();ap.decidedBy=gate.actor.name;audit(s,'approval.'+ap.status,ap.title);saveState(s);}
        flash('اتسجل قرار الموافقة.');
      }
      else if(act==='scenario'||act==='preset'){
        var p=act==='preset'?(btn.getAttribute('data-p')==='optimistic'?{pricePct:3,demandPct:10,costPct:0,days:30}:btn.getAttribute('data-p')==='supplier'?{pricePct:0,demandPct:-20,costPct:12,days:14}:{pricePct:0,demandPct:-35,costPct:5,days:7})
          :{pricePct:num(val('spScPrice')),demandPct:num(val('spScDemand')),costPct:num(val('spScCost')),days:num(val('spScDays'),30)};
        var sc=scenario(analyze(getData(),spec.id),p);
        UI.scenario='سيناريو '+sc.days+' يوم: إيراد متوقع '+money(sc.revenue)+'، هامش متوقع '+money(sc.margin)+'، فرق كاش/هامش تقديري عن الأساس '+money(sc.cashDelta)+' — على افتراض ثبات معدل البيع والأسعار الحالية، مش ربح محقق. '+sc.note;
        flash(UI.scenario);
      }
      else if(act==='copy-report'){
        var cg=exportGate('نسخ تقرير المالك'); if(cg){flash(cg.msg,'err');return;}
        var cgen=acctGen, txt=ownerReport(getData(),spec.id).text;
        if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(txt).then(function(){if(cgen===acctGen)flash('اتنسخ تقرير المالك.');},function(){if(cgen===acctGen)flash(txt);}); else flash(txt); }
      else if(act==='speak'){
        var sg=exportGate('نطق ملخص تقرير المالك'); if(sg){flash(sg.msg,'err');return;}
        var t2=ownerReport(getData(),spec.id).text;
        if(root.speechSynthesis){var u=new SpeechSynthesisUtterance(t2);u.lang=langEn()?'en-US':'ar-EG';speechSynthesis.cancel();speechSynthesis.speak(u);flash('بقرأ ملخص المالك صوتيًا.');}
        else flash('النطق مش متاح في المتصفح ده؛ الملخص النصي ظاهر فوق.','err'); }
      else if(act==='meeting'){
        var lines=val('spMeeting').split(/\n+/).map(function(x){return x.trim();}).filter(Boolean);
        s.meetings.unshift({id:uid('MTG'),at:new Date().toISOString(),specialty:spec.id,lines:lines});
        var ids=createTasks(lines.map(function(x){return{title:'[متابعة وردية] '+x,priority:'عادية',note:'من اجتماع '+spec.name};}),'shift-meeting');
        audit(s,'meeting.save',lines.length+' بند · مهام '+ids.length); saveState(s); flash('اتحفظ المحضر واتعمل '+ids.length+' مهمة متابعة محليًا.');
      }
      else if(act==='handover'){
        var hv=val('spHandover').trim(); if(!hv){flash('اكتب تسليم الوردية الأول.','err');return;}
        s.handovers.push({id:uid('HO'),at:new Date().toISOString(),specialty:spec.id,text:hv}); audit(s,'handover.save',spec.name); saveState(s);
        try{if(root.QStaff&&root.QStaff.sendMessage)root.QStaff.sendMessage({from:'owner',to:'owner',text:'تسليم وردية '+spec.name+': '+hv});}catch(e){}
        flash('اتحفظ تسليم الوردية واتبعت لشات المالك المحلي.');
      }
      else if(act==='rule-add'){
        var name=val('spRuleName').trim(); if(!name){flash('سمّي القاعدة الأول.','err');return;}
        s.rules.push({id:uid('RULE'),name:name,metric:val('spRuleMetric'),op:val('spRuleOp'),value:num(val('spRuleValue')),action:val('spRuleAction'),enabled:true});
        audit(s,'automation.rule.add',name); saveState(s); flash('اتضافت قاعدة أتمتة. شغّلها يدويًا أو هتتقيم عند التشغيل.');
      }
      else if(act==='rule-toggle'||act==='rule-del'){
        if(act==='rule-del')s.rules=s.rules.filter(function(r){return r.id!==btn.getAttribute('data-id');});
        else s.rules.forEach(function(r){if(r.id===btn.getAttribute('data-id'))r.enabled=r.enabled===false;});
        saveState(s); flash('اتحدثت قواعد الأتمتة.');
      }
      else if(act==='automation-run'){ var ra=runAutomation(); flash(ra.summary); }
      else if(act==='rec-add'){
        var rt=val('spRecTitle').trim(); if(!rt){flash('اكتب عنوان المهمة المتكررة.','err');return;}
        s.recurring.push({id:uid('REC'),title:rt,everyDays:Math.max(1,num(val('spRecDays'),7)),assigneeId:val('spRecEmp'),nextDue:today(0),lastRun:''});
        saveState(s); flash('اتضافت مهمة متكررة ومستحقة للتشغيل.');
      }
      else if(act==='rec-run'){
        var due=s.recurring.filter(function(r){return !r.nextDue||r.nextDue<=today(0);});
        var rids=createTasks(due.map(function(r){return{title:'[متكررة] '+r.title,assigneeId:r.assigneeId,priority:'عادية',note:'جدولة كل '+r.everyDays+' يوم'};}),'recurring');
        due.forEach(function(r){r.lastRun=today(0);r.nextDue=today(r.everyDays);}); audit(s,'recurring.run',rids.length+' مهمة'); saveState(s);
        flash(due.length?'اتعمل '+rids.length+' مهمة متكررة مستحقة واتجدول اللي بعدها.':'مفيش مهام متكررة مستحقة دلوقتي.');
      }
      else if(act==='skill-save'){
        var emp=val('spSkillEmp'), skill=val('spSkillName').trim(); if(!emp||!skill){flash('اختار موظف واكتب مهارة.','err');return;}
        s.skills[emp]=s.skills[emp]||{}; s.skills[emp][skill]=Math.max(1,Math.min(5,num(val('spSkillVal'),3)));
        audit(s,'skill.save',emp+' · '+skill); saveState(s); flash('اتحفظ تقييم المهارة.');
      }
      else if(act==='count-save'){
        var itemId=val('spCountItem'), actual=num(val('spCountActual')), item=arr(getData().items).filter(function(x){return String(x.id||x.sku)===String(itemId);})[0];
        if(!item){flash('اختار صنف للجرد.','err');return;}
        var variance=actual-num(item.stock), value=Math.abs(variance)*num(item.cost);
        s.counts.unshift({id:uid('CNT'),at:new Date().toISOString(),itemId:itemId,item:item.name,recorded:num(item.stock),actual:actual,variance:variance,value:value});
        if(value>500)s.approvals.unshift({id:uid('APR'),title:'فرق جرد كبير: '+item.name,detail:'مسجل '+num(item.stock)+' فعلي '+actual+' قيمة فرق '+money(value),status:'pending',at:new Date().toISOString(),source:'cycle-count'});
        audit(s,'count.save',item.name+' فرق '+variance); saveState(s);
        flash('اتسجل الجرد: فرق '+variance+' وحدة بقيمة '+money(value)+(value>500?' واتعمل طلب موافقة.':'.'));
      }
      else if(act==='batch-hold'){
        var gate2=can('sensitive'); if(!gate2.ok){flash(gate2.msg,'err');return;}
        var hold={id:uid('HOLD'),at:new Date().toISOString(),batch:btn.getAttribute('data-batch'),itemId:btn.getAttribute('data-item'),item:btn.getAttribute('data-name'),status:'held'};
        s.qualityHolds.unshift(hold);
        var hids=createTasks([{title:'[جودة/استدعاء] احجز دفعة '+hold.batch+' من '+hold.item,priority:'عالية',note:'لا بيع/صرف لحد قرار جودة/مالك. ده حجز محلي وتتبع، مش إعلان استدعاء رسمي.'}],'quality');
        audit(s,'batch.hold',hold.item+' '+hold.batch); saveState(s); flash('اتحجزت الدفعة محليًا واتعملت مهمة جودة '+hids.length+'. الإعلان الرسمي للاستدعاء محتاج جهة/مالك.');
      }
      else if(act==='loyalty-draft'){
        var loy=loyaltySegments(getData(),spec.id);
        s.loyaltyDrafts.unshift({id:uid('LOY'),at:new Date().toISOString(),offer:loy.offer,vip:loy.vip.slice(0,5),churn:loy.churn.slice(0,5)});
        s.approvals.unshift({id:uid('APR'),title:'اعتماد مسودة عرض ولاء '+spec.name,detail:'أقصى خصم '+loy.offer.maxDiscountPct+'% · إرسال خارجي غير منفذ',status:'pending',at:new Date().toISOString(),source:'loyalty'});
        saveState(s); flash('اتعملت مسودة ولاء وطلب موافقة؛ مفيش رسالة خارجية اتبعتت.');
      }
      else if(act==='credit-save'){
        var cust=val('spCreditCust'); if(!cust){flash('مفيش عميل محدد.','err');return;}
        s.creditLimits[cust]=Math.max(0,num(val('spCreditLimit'))); audit(s,'credit.limit',cust+'='+s.creditLimits[cust]); saveState(s); flash('اتحفظ حد ائتمان العميل واتحدث تقييم الخطر.');
      }
      else if(act==='emergency'){
        var kind=btn.getAttribute('data-kind')==='supplier'?'مورد وقف':'انقطاع/عطل';
        var etasks=['أمّن سلامة الناس والمعدات والثلاجات','حدد إيه شغال وإيه واقف وبلغ الفريق','شغّل بديل يدوي مسجل أو مورد بديل بموافقة','راجع دفعات/طلبات متأثرة وصعّد الحساس للمالك']
          .map(function(x){return{title:'[طوارئ '+kind+'] '+x,priority:'عالية',note:'خطة طوارئ '+spec.name};});
        var eids=createTasks(etasks,'emergency');
        s.emergency={kind:kind,at:new Date().toISOString(),specialty:spec.id,taskIds:eids}; audit(s,'emergency.activate',kind); saveState(s);
        try{if(root.QStaff&&root.QStaff.sendMessage)root.QStaff.sendMessage({from:'owner',to:'owner',text:'طوارئ '+kind+' في '+spec.name+': اتعمل '+eids.length+' مهمة محلية.'});}catch(e){}
        flash('اتفعّلت خطة طوارئ '+kind+' محليًا واتعمل '+eids.length+' مهمة.');
      }
      else if(act==='backup-export'){
        var bg=exportGate('تصدير نسخة حالة التخصص'); if(bg){flash(bg.msg,'err');return;}
        var ta=document.getElementById('spBackup'); if(ta)ta.value=exportBackup(); flash('اتجهزت نسخة JSON في الخانة؛ انسخها واحفظها بره التطبيق.'); }
      else if(act==='backup-import'){ var rb=importBackup(val('spBackup')); flash(rb.ok?rb.summary:rb.msg,rb.ok?'ok':'err'); }
    } catch(e){ flash('حصل خطأ: '+(e.message||e),'err'); }
  }
  function onChange(ev) {
    var s=loadState();
    if(ev.target.hasAttribute&&ev.target.hasAttribute('data-sp-check')){
      s.coverage=s.coverage||{}; s.coverage.checklist=s.coverage.checklist||{};
      s.coverage.checklist[ev.target.getAttribute('data-sp-check')]=!!ev.target.checked; saveState(s); flash('اتحفظ تقدم Checklist التغطية.');
    }
    if(ev.target.hasAttribute&&ev.target.hasAttribute('data-sp-training')){
      s.training=s.training||{}; s.training[s.selected+':'+ev.target.getAttribute('data-sp-training')]=!!ev.target.checked; saveState(s); flash('اتحفظ تقدم التدريب.');
    }
  }
  function bind(){ var r=document.getElementById('specialtyHub'); var cr=document.getElementById('crumb'); if(r&&cr)cr.innerHTML='<span>قرار</span> / <b>التخصص والتغطية</b>'; if(!r||r.dataset.spBound)return; r.dataset.spBound='1'; r.addEventListener('click',onClick); r.addEventListener('change',onChange); }
  function startBarcode() {
    if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!root.BarcodeDetector){
      UI.barcode='مسح كاميرا الباركود مش مدعوم في المتصفح/الجهاز ده؛ اكتب الباركود في البحث الشامل.'; rerender(); return;
    }
    stopBarcode(); /* أي محاولة سابقة (شغالة أو معلّقة) تتقفل قبل فتح جديد */
    var gen=acctGen, attempt=++camAttempt;
    function stale(){ return gen!==acctGen||attempt!==camAttempt; }
    function killStream(stream){ try{stream.getTracks().forEach(function(t){t.stop();});}catch(e){} }
    navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'}}).then(function(stream){
      if(stale()){ killStream(stream); return; } /* وصل بعد تبديل/إلغاء: صفر تركيب/كتابة/رسالة */
      var video=document.createElement('video'); video.srcObject=stream; video.setAttribute('playsinline',''); video.className='sp-camera';
      cam.stream=stream; cam.video=video;
      var hub=document.getElementById('specialtyHub'); if(hub)hub.prepend(video);
      return Promise.resolve(video.play()).then(function(){
        if(stale()){ if(cam.stream===stream)stopBarcode(); return; } /* لو مش هو الحالي فـstopBarcode وقّفه خلاص عند التبديل/الاستبدال */
        var detector=new BarcodeDetector(), tries=0;
        cam.timer=setInterval(function(){
          if(stale())return; /* مؤقت محاولة قديمة ما يقراش ولا يكتب تحت حساب جديد */
          detector.detect(video).then(function(codes){
            if(stale())return;
            tries++;
            if(codes&&codes[0]){ stopBarcode();
              UI.search=searchAll(codes[0].rawValue,getData()); UI.barcode='اتقرأ باركود: '+codes[0].rawValue+' · نتائج '+UI.search.length; rerender(); }
            else if(tries>40){stopBarcode();UI.barcode='ما اتقراش باركود خلال المحاولة؛ جرّب إضاءة أقرب أو اكتبه.';rerender();}
          }).catch(function(){
            if(stale())return;
            tries++;
            if(tries>40){stopBarcode();UI.barcode='ما اتقراش باركود خلال المحاولة؛ جرّب إضاءة أقرب أو اكتبه.';rerender();}
          });
        },250);
      });
    }).catch(function(e){
      if(stale())return; /* رفض/إلغاء بعد التبديل صامت على شاشة الحساب الجديد */
      stopBarcode();
      UI.barcode='الكاميرا اترفضت/غير متاحة: '+(e&&e.message||e);rerender();
    });
  }
  function updateBadge() {
    if(typeof document==='undefined')return;
    var s=loadState(), spec=specialty(s.selected), active=s.coverage&&s.coverage.active;
    var b=document.getElementById('spCoverageBadge');
    if(!b){
      var anchor=document.getElementById('demoChip')||document.getElementById('trialChip');
      if(!anchor||!anchor.parentElement)return;
      b=document.createElement('button'); b.id='spCoverageBadge'; b.type='button'; b.className='chip sp-badge';
      b.onclick=function(){if(root.QShell&&root.QShell.go)root.QShell.go('specialty');};
      anchor.parentElement.insertBefore(b,anchor);
    }
    b.classList.toggle('sp-coverage-active',!!active);
    b.textContent=active?'● تغطية مفعّلة':spec.icon+' '+spec.name;
    b.title=active?'وضع غياب المتخصص مفعّل ومحفوظ — دوس للتفاصيل':'التخصص الحالي — دوس لاختيار/تفعيل تغطية';
    b.style.cssText='background:'+(active?'#12233F':'#FDEEE6')+';border:1px solid #E4572E;color:'+(active?'#fff':'#12233F')+';font-weight:800;cursor:pointer;min-height:36px';
  }
  function injectDashboardCard() {
    if(typeof document==='undefined')return;
    var viewEl=document.getElementById('view'); if(!viewEl)return;
    var head=viewEl.querySelector('.page-head h1'); if(!head)return;
    if(!/نظرة عامة|العقل الذكي|الإعدادات|لوحة المالك/.test(head.textContent||''))return;
    if(document.getElementById('spDashCard'))return;
    var s=loadState(), spec=specialty(s.selected), a=analyze(getData(),spec.id), active=s.coverage&&s.coverage.active;
    var card=document.createElement('section'); card.id='spDashCard'; card.className='sp-dash-card';
    card.innerHTML='<div><b>'+spec.icon+' تخصص '+esc(spec.name)+'</b><span>'+(active?'● وضع غياب المتخصص مفعّل · '+esc(s.coverage.shift||''):'وضع التغطية مش مفعّل')+' · تنبيهات '+a.alerts.length+' · قرب نفاد '+a.low.length+' · كاش 30 يوم '+money(a.cash30)+'</span></div>'+
      '<label>التخصص<select id="spDashSelect">'+SPECIALTIES.map(function(x){return '<option value="'+x.id+'" '+(x.id===spec.id?'selected':'')+'>'+x.icon+' '+esc(x.name)+'</option>';}).join('')+'</select></label>'+
      '<button type="button" id="spDashGo">'+(active?'إدارة التغطية':'فعّل التغطية')+'</button>';
    var pageHead=viewEl.querySelector('.page-head');
    /* شاشة القرار: الحكم أولًا، كارت التخصص بعده مش قبله.
       insertBefore لازم مرجعه يكون ابن مباشر لنفس الأب — page-head ممكن
       تكون جوه wrapper (لوحة المالك) فـnextSibling مش ابن view وده كان
       بيرمي NotFoundError ويتكرر مع كل MutationObserver. */
    var verdict=viewEl.querySelector('.q-verdict');
    var hero=viewEl.querySelector('.decision-hero');
    if(verdict&&verdict.parentElement===viewEl)viewEl.insertBefore(card,verdict.nextSibling);
    /* الرئيسية: قرار اليوم وزرّه أول شاشة، وكارت التخصص بعده —
       كان الكارت قبل الـhero فبيزق زر «شوف القرار» تحت التنقل عند 360. */
    else if(hero&&hero.parentElement===viewEl)viewEl.insertBefore(card,hero.nextSibling);
    else if(pageHead&&pageHead.parentElement)pageHead.parentElement.insertBefore(card,pageHead.nextSibling);
    else viewEl.prepend(card);
    card.querySelector('#spDashSelect').addEventListener('change',function(e){selectSpecialty(e.target.value);card.remove();injectDashboardCard();updateBadge();});
    card.querySelector('#spDashGo').addEventListener('click',function(){if(root.QShell&&root.QShell.go)root.QShell.go('specialty');});
  }
  function injectSetup() {
    if(typeof document==='undefined')return;
    var sectors=document.querySelector('.q-sectors'); if(!sectors||document.getElementById('spSetupPick'))return;
    var s=loadState(), wrap=document.createElement('div'); wrap.id='spSetupPick'; wrap.className='sp-setup-pick';
    wrap.innerHTML='<b>تخصص الشغل بالتفصيل</b><span>بيظبط المصطلحات وKPIs والتنبيهات والسولفر ومهام غياب المتخصص</span><select id="spSetupSelect" aria-label="اختيار تخصص الشغل">'+
      SPECIALTIES.map(function(x){return '<option value="'+x.id+'" '+(x.id===s.selected?'selected':'')+'>'+x.icon+' '+esc(x.name)+' — '+esc(x.focus)+'</option>';}).join('')+'</select>';
    if(sectors.parentElement)sectors.parentElement.insertBefore(wrap,sectors.nextSibling);
    wrap.querySelector('select').addEventListener('change',function(e){selectSpecialty(e.target.value);});
  }
  function boot() {
    hookAI();
    if(root.QShell&&root.QShell.registerScreen)root.QShell.registerScreen('specialty',{label:'التخصص والتغطية',group:'أدوات',icon:'team',render:function(){setTimeout(bind,0);return view();}});
    updateBadge(); injectDashboardCard(); injectSetup();
    if(typeof document!=='undefined'&&root.MutationObserver){
      var pending=null, obs=new MutationObserver(function(){clearTimeout(pending);pending=setTimeout(function(){updateBadge();injectDashboardCard();injectSetup();hookAI();},60);});
      if(document.body)obs.observe(document.body,{childList:true,subtree:true});
    }
    if(typeof document!=='undefined')document.addEventListener('keydown',function(e){
      if(!e.altKey)return; var k=String(e.key||'').toLowerCase();
      if(k==='s'){e.preventDefault();if(root.QShell&&root.QShell.go)root.QShell.go('specialty');}
      else if(k==='/'){e.preventDefault();if(root.QShell&&root.QShell.go)root.QShell.go('specialty');setTimeout(function(){var i=document.getElementById('spSearch');if(i)i.focus();},80);}
      else if(k==='r'){e.preventDefault();flash(ownerReport(getData(),loadState().selected).text);}
      else if(k==='c'){e.preventDefault();if(root.QShell&&root.QShell.go)root.QShell.go('specialty');setTimeout(function(){var b=document.getElementById('spActivate');if(b)b.focus();},80);}
    });
  }
  var api={ SPECIALTIES:SPECIALTIES, specialty:specialty, loadState:loadState, saveState:saveState,
    selectSpecialty:selectSpecialty, activateCoverage:activateCoverage, deactivateCoverage:deactivateCoverage,
    coveragePlan:coveragePlan, analyze:analyze, riskMap:riskMap, scenario:scenario, ownerReport:ownerReport,
    parseCommand:parseCommand, executeCommand:executeCommand, hookAI:hookAI, can:can,
    evaluateRules:evaluateRules, runAutomation:runAutomation, cycleCount:cycleCount, branchProfit:branchProfit,
    creditRisk:creditRisk, loyaltySegments:loyaltySegments, employeeScores:employeeScores, searchAll:searchAll,
    exportBackup:exportBackup, importBackup:importBackup, solverPreview:solverPreview, QUEUE_NEXT:QUEUE_NEXT,
    stopVoice:stopVoice, /* إيقاف يدوي للتعرف الصوتي: يبطل المحاولة قبل abort/stop */
    view:view, bind:bind, updateBadge:updateBadge, _setStorage:_setStorage };
  root.QSpecialty=api;
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  if(typeof document!=='undefined'){ if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot); else boot(); }
})(typeof window!=='undefined'?window:globalThis);
