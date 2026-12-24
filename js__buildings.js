/* QARAR — مبنى الشغل الكبير حسب التخصص: مجمع واحد مهيمن يتبدل شكله
   ولافتته وأقسامه وعناصره وأصنافه وتنبيهاته حسب التخصص المختار فعليًا
   (سوبر ماركت/عيادة/صيدلية/مصنع/مطعم/ملابس/...). رسم SVG أصلي خفيف
   بهوية «قرار»، بلا نسخ أصول أي منتج آخر. الأقسام مربوطة ببيانات حقيقية
   (مخزون/خزنة/موردين/مواعيد/مزامنة) وحالتها نصية لا لون فقط. كتالوج
   البداية الواسع (js__building-catalog.js) أمثلة موسومة للبدء: بحث وفلترة
   وعرض تدريجي، ولا يدخل المخزون إلا باختيار المستخدم وبكمية يدخلها.
   لا تشخيص أو قرار طبي في العيادة/الصيدلية: تنظيم ومواعيد ومستلزمات فقط. */
(function () {
  'use strict';
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function fmt(n) { return (Math.round(num(n)) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(num(n)); return '⁦' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '⁩ ج'; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  var STATUS = {
    ok: { label: 'تمام', color: '#0B5E57' },
    warn: { label: 'محتاج متابعة', color: '#B7791F' },
    danger: { label: 'تنبيه', color: '#C7431F' },
    neutral: { label: 'هادي', color: '#12233F' }
  };
  /* قسم: [مفتاح, موضع, اسم, مصدر بيانات, شاشة, زر, كلمات مطابقة أصناف] */
  var PROFILES = {
    grocery: { label: 'سوبر ماركت', title: 'مبنى السوبر ماركت', roof: '#C7431F', scene: 'market', expiry: 7,
      focus: 'أرفف وثلاجات وكاشير ومخزن واستلام — نفاد وصلاحية وعروض',
      sections: [
        ['main','main','السوبر ماركت','main','hub','افتح الرئيسية',''],
        ['branches','left','الفروع والأرفف','branch','branches','افتح الفروع',''],
        ['warehouse','right','المخزن والثلاجات','stock','shortages','شوف النواقص',''],
        ['cashier','front','الكاشير والخزنة','cash','cashbox','افتح الخزنة',''],
        ['receiving','dock','الاستلام','supply','purchasing','افتح دفتر الموردين',''],
        ['suppliers','dock2','الموردين','supply','purchasing','افتح دفتر الموردين',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    clinic: { label: 'عيادة', title: 'مبنى العيادة', roof: '#0B5E57', scene: 'clinic', expiry: 30,
      focus: 'استقبال وانتظار وغرف كشف ومعمل ومستلزمات — تنظيم ومواعيد فقط، بلا تشخيص',
      sections: [
        ['main','main','العيادة','ops','clinic','افتح العيادة',''],
        ['reception','left','الاستقبال والانتظار','ops','clinic-book','افتح المواعيد',''],
        ['exam','right','غرف الكشف والمستلزمات','stock','stock','شوف المستلزمات','قفاز|شاش|قطن|كمام|سرنج|تعقيم|ملاية'],
        ['appointments','front','المواعيد والطابور','ops','clinic-book','احجز/راجع موعد',''],
        ['lab','dock','المعمل والمستلزمات','stock','stock','شوف المستلزمات','تحليل|أنابيب|شرائح|عينات|محلول'],
        ['sync','tower','المزامنة والملفات','sync','settings','افتح الإعدادات','']] },
    pharmacy: { label: 'صيدلية', title: 'مبنى الصيدلية', roof: '#0B5E57', scene: 'pharmacy', expiry: 30,
      focus: 'كاونتر روشتات وأرفف أدوية وثلاجة وصلاحيات ونواقص',
      sections: [
        ['main','main','الصيدلية','main','hub','افتح الرئيسية',''],
        ['counter','left','كاونتر الروشتات','ops','cashier','افتح الكاشير',''],
        ['shelves','right','أرفف الأدوية','stock','shortages','شوف النواقص',''],
        ['cashier','front','الكاشير والخزنة','cash','cashbox','افتح الخزنة',''],
        ['fridge','dock','ثلاجة الأدوية والاستلام','stock','stock','شوف الثلاجة','إنسولين|ثلاجة|قطرات|تحاميل|لقاح'],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    bakery: { label: 'مخبز', title: 'مبنى المخبز', roof: '#B7791F', scene: 'bakery', expiry: 2,
      focus: 'أفران وعرض مخبوزات وإنتاج اليوم وهالك',
      sections: [
        ['main','main','المخبز','main','hub','افتح الرئيسية',''],
        ['ovens','left','الأفران والإنتاج','ops','specialty','افتح التخصص',''],
        ['store','right','مخزن الدقيق والخامات','stock','shortages','شوف النواقص','دقيق|خميرة|سكر|سميد|كاكاو'],
        ['display','front','عرض المخبوزات والكاشير','cash','cashbox','افتح الخزنة',''],
        ['receiving','dock','استلام الخامات','supply','purchasing','افتح دفتر الموردين',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    dairy: { label: 'مصنع أغذية وألبان', title: 'مبنى المصنع', roof: '#33415C', scene: 'factory', expiry: 5,
      focus: 'خطوط وماكينات وجودة QC ومخزن خامات ومنتج تام وحالة تشغيل',
      sections: [
        ['main','main','المصنع','main','hub','افتح الرئيسية',''],
        ['lines','left','خطوط الإنتاج والماكينات','ops','specialty','افتح التخصص',''],
        ['store','right','مخزن خامات ومنتج تام','stock','shortages','شوف النواقص',''],
        ['qc','front','الجودة QC والحجر','ops','specialty','افتح الجودة',''],
        ['dock','dock','رصيف التحميل المبرد','supply','purchasing','افتح دفتر الموردين',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    clothing: { label: 'ملابس', title: 'مبنى محل الملابس', roof: '#8A5A44', scene: 'clothing', expiry: 0,
      focus: 'راكات وبروفات ومقاسات وألوان ومواسم',
      sections: [
        ['main','main','محل الملابس','main','hub','افتح الرئيسية',''],
        ['racks','left','راكات رجالي وحريمي وأطفال','stock','stock','شوف الأصناف',''],
        ['store','right','مخزن مقاسات وألوان','stock','shortages','شوف النواقص',''],
        ['fitting','front','البروفات والكاشير','cash','cashbox','افتح الخزنة',''],
        ['receiving','dock','استلام الموسم','supply','purchasing','افتح دفتر الموردين',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    electronics: { label: 'إلكترونيات', title: 'مبنى محل الإلكترونيات', roof: '#12233F', scene: 'electronics', expiry: 0,
      focus: 'عرض أجهزة وصيانة وضمان وسيريال وقطع',
      sections: [
        ['main','main','محل الإلكترونيات','main','hub','افتح الرئيسية',''],
        ['display','left','عرض الأجهزة','stock','stock','شوف الأصناف','موبايل|لابتوب|شاشة|تابلت|ثلاجة|غسالة'],
        ['store','right','مخزن سيريال وضمان','stock','shortages','شوف النواقص',''],
        ['cashier','front','الكاشير والتقسيط','cash','cashbox','افتح الخزنة',''],
        ['receiving','dock','استلام الأجهزة','supply','purchasing','افتح دفتر الموردين',''],
        ['service','dock2','الصيانة والضمان','ops','specialty','افتح التخصص',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    autoparts: { label: 'قطع غيار سيارات', title: 'مبنى محل قطع الغيار', roof: '#33415C', scene: 'autoparts', expiry: 0,
      focus: 'أرفف وورشة وطلبات وتوافق وبديل مؤكد',
      sections: [
        ['main','main','محل قطع الغيار','main','hub','افتح الرئيسية',''],
        ['shelves','left','أرفف قطع الغيار','stock','stock','شوف الأصناف','فلتر|تيل|مساعد|بطارية|زيت'],
        ['store','right','مخزن توافق وبدائل','stock','shortages','شوف النواقص',''],
        ['counter','front','كاونتر الطلبات والكاشير','cash','cashbox','افتح الخزنة',''],
        ['receiving','dock','استلام القطع','supply','purchasing','افتح دفتر الموردين',''],
        ['workshop','dock2','ورشة التركيب','ops','specialty','افتح التخصص',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    restaurant: { label: 'مطعم', title: 'مبنى المطعم', roof: '#C7431F', scene: 'restaurant', expiry: 3,
      focus: 'مطبخ وطاولات ودليفري ومكونات وهالك',
      sections: [
        ['main','main','المطعم','main','hub','افتح الرئيسية',''],
        ['kitchen','left','المطبخ ومحطاته','ops','specialty','افتح التخصص',''],
        ['store','right','مخزن الخامات','stock','shortages','شوف النواقص','فراخ|لحم|جبن|دقيق|بطاطس|طماطم|زيت'],
        ['hall','front','الصالة والطاولات','ops','cashier','افتح الكاشير',''],
        ['delivery','dock','الدليفري والاستلام','supply','purchasing','افتح دفتر الموردين',''],
        ['cashier','dock2','الكاشير والخزنة','cash','cashbox','افتح الخزنة',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    warehouse: { label: 'مخزن', title: 'المبنى الكبير للمخزن', roof: '#0B5E57', scene: 'warehouse', expiry: 14,
      focus: 'راكات عالية ورافعة وأرصفة وشاحنات ومواقع وجرد',
      sections: [
        ['main','main','المخزن الكبير','main','hub','افتح الرئيسية',''],
        ['racks','left','راكات عالية ومواقع Bin','stock','stock','شوف الأصناف',''],
        ['zones','right','مناطق تبريد وحجر QC','stock','shortages','شوف النواقص',''],
        ['picking','front','التقاط وتجهيز طلبات','ops','specialty','افتح التخصص',''],
        ['docks','dock','أرصفة وشاحنات','supply','purchasing','افتح دفتر الموردين',''],
        ['count','dock2','الجرد والتسوية','ops','specialty','افتح الجرد',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    distribution: { label: 'توزيع', title: 'مركز التوزيع الكبير', roof: '#33415C', scene: 'distribution', expiry: 14,
      focus: 'خطوط سير وشاحنات وتحميل وعهدة وتحصيل',
      sections: [
        ['main','main','مركز التوزيع','main','hub','افتح الرئيسية',''],
        ['routes','left','خطوط السير والعملاء','ops','specialty','افتح التخصص',''],
        ['store','right','مخزن التحميل','stock','shortages','شوف النواقص',''],
        ['cash','front','التحصيل والعهدة','cash','cashbox','افتح الخزنة',''],
        ['trucks','dock','شاحنات التحميل','supply','purchasing','افتح دفتر الموردين',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    workshop: { label: 'ورشة وصيانة', title: 'مبنى الورشة الكبير', roof: '#33415C', scene: 'workshop', expiry: 0,
      focus: 'رافعات سيارات وأدوات وأوامر شغل وقطع غيار',
      sections: [
        ['main','main','الورشة','main','hub','افتح الرئيسية',''],
        ['lifts','left','رافعات وأوامر شغل','ops','specialty','افتح التخصص',''],
        ['store','right','مخزن قطع الغيار','stock','shortages','شوف النواقص','فلتر|تيل|بطارية|مساعد|زيت'],
        ['reception','front','الاستقبال والكاشير','cash','cashbox','افتح الخزنة',''],
        ['receiving','dock','استلام القطع','supply','purchasing','افتح دفتر الموردين',''],
        ['paint','dock2','دهان وسمكرة','ops','specialty','افتح التخصص',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] },
    cosmetics: { label: 'مستحضرات وتجميل', title: 'مبنى محل التجميل', roof: '#B7791F', scene: 'cosmetics', expiry: 60,
      focus: 'أرفف منتجات ودرجات وكراسي خدمات ومواعيد وتستر',
      sections: [
        ['main','main','محل التجميل','main','hub','افتح الرئيسية',''],
        ['shelves','left','أرفف منتجات ودرجات','stock','stock','شوف الأصناف',''],
        ['store','right','المخزن والتستر','stock','shortages','شوف النواقص','تستر|عينة'],
        ['chairs','front','كراسي خدمات ومواعيد','ops','specialty','افتح التخصص',''],
        ['receiving','dock','استلام المنتجات','supply','purchasing','افتح دفتر الموردين',''],
        ['cashier','dock2','الكاشير والخزنة','cash','cashbox','افتح الخزنة',''],
        ['sync','tower','المزامنة','sync','settings','افتح الإعدادات','']] }
  };
  function profileFor(id) { return PROFILES[id] ? id : 'grocery'; }
  function catalog() { return (typeof window !== 'undefined' && window.QBuildingCatalog) ||
    (typeof globalThis !== 'undefined' && globalThis.QBuildingCatalog) || null; }
  function expiryDaysLeft(it) {
    var v = it && (it.expiry || it.expiryDate || it.expire);
    if (!v) return null;
    var d = new Date(v); if (isNaN(d)) return null;
    return Math.ceil((d - new Date()) / 86400000);
  }
  function metrics(input, prof) {
    var items = Array.isArray(input.items) ? input.items.filter(Boolean) : [];
    var m = { items: items, low: 0, out: 0, expiring: 0, expired: 0, stockValue: 0,
      branches: Array.isArray(input.branches) ? input.branches.filter(Boolean) : [] };
    items.forEach(function (it) {
      var st = num(it.stock), min = num(it.min != null ? it.min : it.reorder);
      if (st <= 0) m.out++; else if (min > 0 && st <= min) m.low++;
      m.stockValue += st * num(it.cost);
      var left = expiryDaysLeft(it);
      if (left != null && prof.expiry > 0) {
        if (left < 0) m.expired++; else if (left <= prof.expiry) m.expiring++;
      }
    });
    return m;
  }
  function relevantItems(m, match) {
    if (!match) return m.items;
    var re; try { re = new RegExp(match); } catch (e) { return m.items; }
    var hits = m.items.filter(function (it) {
      return re.test(String(it.name || '') + ' ' + String(it.cat || it.category || ''));
    });
    return hits.length ? hits : m.items;
  }
  function itemLines(list, prof) {
    return list.slice().sort(function (a, b) { return num(a.stock) - num(b.stock); })
      .slice(0, 5).map(function (it) {
        var left = expiryDaysLeft(it), flag = '';
        if (num(it.stock) <= 0) flag = ' · نفد';
        else if (left != null && left < 0) flag = ' · صلاحية منتهية';
        else if (left != null && prof.expiry > 0 && left <= prof.expiry) flag = ' · صلاحية فاضل ' + left + ' يوم';
        return { name: String(it.name || 'صنف'), stock: num(it.stock),
          unit: String(it.unit || ''), cat: String(it.cat || it.category || ''), flag: flag };
      });
  }
  function examplesFor(specId, match) {
    var cat = catalog(); if (!cat) return [];
    var res = match ? cat.search(specId, match.split('|')[0], '', 5, 0) : cat.search(specId, '', '', 5, 0);
    if (!res.items.length) res = cat.search(specId, '', '', 5, 0);
    return res.items.map(function (e) { return { name: e.name, cat: e.cat, unit: e.unit, attr: e.attr }; });
  }
  function buildSection(specId, prof, def, input, m) {
    var key = def[0], slot = def[1], name = def[2], source = def[3];
    var b = { id: specId === 'grocery' ? key : specId + '-' + key, key: key, slot: slot,
      kind: slot, name: name, source: source, route: def[4], action: def[5],
      status: 'neutral', badge: '', detail: [], items: [], examples: [] };
    var list = relevantItems(m, def[6]);
    var lOut = list.filter(function (it) { return num(it.stock) <= 0; }).length;
    var lLow = list.filter(function (it) {
      var min = num(it.min != null ? it.min : it.reorder);
      return num(it.stock) > 0 && min > 0 && num(it.stock) <= min;
    }).length;
    if (source === 'main') {
      b.status = m.out > 0 || m.expired > 0 ? 'danger' : m.low > 0 || m.expiring > 0 ? 'warn' : 'ok';
      b.badge = m.out > 0 ? m.out + ' نفد' : m.items.length ? fmt(m.items.length) + ' صنف مسجل' : prof.label;
      b.detail = [prof.focus,
        input.shopName ? 'الاسم المسجل: ' + input.shopName : 'لافتة المبنى: ' + prof.label,
        m.items.length ? 'أصناف حقيقية مسجلة: ' + fmt(m.items.length) + ' · نفد ' + fmt(m.out) +
          ' · قرب يخلص ' + fmt(m.low) + (prof.expiry ? ' · صلاحية قربت ' + fmt(m.expiring) : '')
          : 'لسه مفيش أصناف حقيقية — الكتالوج تحت أمثلة للبدء بس'];
      b.items = itemLines(m.items, prof);
    } else if (source === 'stock') {
      b.status = !m.items.length ? 'neutral' : lOut > 0 || m.expired > 0 ? 'danger'
        : lLow > 0 || m.expiring > 0 ? 'warn' : 'ok';
      b.badge = !m.items.length ? 'أمثلة للبدء' : lOut > 0 ? lOut + ' نفد'
        : lLow > 0 ? lLow + ' منخفض' : fmt(list.length) + ' صنف';
      b.detail = [m.items.length
        ? 'أصناف حقيقية هنا: ' + fmt(list.length) + ' · قيمة المخزون بالتكلفة ' + money(m.stockValue)
        : 'مفيش مخزون حقيقي لسه — اللي تحت أمثلة ' + prof.label + ' للبدء، مش مخزون',
        (m.out || m.low || m.expiring || m.expired)
          ? 'نفد ' + fmt(m.out) + ' · قرب يخلص ' + fmt(m.low) +
            (prof.expiry ? ' · صلاحية قربت ' + fmt(m.expiring) + ' · منتهية ' + fmt(m.expired) : '') : ''];
      b.items = itemLines(list, prof);
      if (!m.items.length) b.examples = examplesFor(specId, def[6]);
    } else if (source === 'cash') {
      if (input.drawer == null && input.bank == null && input.wallet == null) {
        b.detail = ['لسه مفيش خزنة مسجلة نبني عليها رقم الدرج'];
      } else {
        b.status = num(input.drawer) < 0 ? 'danger' : 'ok';
        b.badge = 'درج ' + money(input.drawer);
        b.detail = ['الدرج: ' + money(input.drawer) + ' · البنك: ' + money(input.bank) +
          ' · المحفظة: ' + money(input.wallet),
          input.salesToday != null ? 'مبيعات النهارده المسجلة: ' + money(input.salesToday) : ''];
      }
    } else if (source === 'supply') {
      var due = num(input.supplierDue), adv = num(input.supplierAdvance),
        open = num(input.openPOs), purch = num(input.purchasingOpen);
      b.status = due > 0 || open > 0 ? 'warn' : 'ok';
      b.badge = due > 0 ? 'مستحق ' + money(due) : open > 0 ? fmt(open) + ' طلب وارد'
        : adv > 0 ? 'مقدمة ' + money(adv) : 'مفيش مستحق';
      b.detail = ['مستحق دفتر المورد: ' + money(due),
        open > 0 ? 'طلبات شراء مفتوحة/في الطريق: ' + fmt(open) : '',
        adv > 0 ? 'دفعات مقدمة عند الموردين: ' + money(adv) : '',
        purch > 0 && due > 0 ? 'تنبيه مطابقة: مفتوح فواتير مشتريات ' + money(purch) +
          ' جنب مستحق الدفتر — راجع قبل الجمع عشان نفس الدين ما يتحسبش مرتين' : ''];
      if (!m.items.length) b.examples = examplesFor(specId, def[6]);
    } else if (source === 'ops') {
      var appts = input.appointmentsToday, queue = num(input.queueToday), tasks = num(input.tasksOpen);
      if (appts != null) {
        b.status = queue >= 5 ? 'warn' : 'ok';
        b.badge = fmt(appts) + ' موعد النهارده' + (queue ? ' · طابور ' + fmt(queue) : '');
        b.detail = ['مواعيد النهارده المسجلة: ' + fmt(appts) + ' · في الانتظار/حضروا: ' + fmt(queue),
          'أعداد بس من غير أسماء أو بيانات حساسة في المبنى'];
      } else if (tasks > 0) {
        b.status = 'warn'; b.badge = fmt(tasks) + ' مهمة مفتوحة';
        b.detail = ['مهام تشغيل مفتوحة: ' + fmt(tasks)];
      } else {
        b.detail = ['قسم ' + name + ' في ' + prof.label + ' — لسه مفيش أرقام تشغيل مسجلة له',
          'أمثلة الشغل اللي ممكن يبدأ بيها القسم تحت، موسومة للبدء'];
        b.examples = examplesFor(specId, def[6] || name.split(' ')[0]);
        b.badge = 'أمثلة للبدء';
      }
      b.items = itemLines(list, prof);
    } else if (source === 'branch') {
      if (m.branches.length) {
        b.status = m.out > 0 ? 'danger' : m.low > 0 ? 'warn' : 'ok';
        b.badge = fmt(m.branches.length) + ' فرع';
        b.detail = m.branches.slice(0, 4).map(function (br, i) {
          return String(br.name || ('فرع ' + (i + 1))) + (br.city ? ' — ' + br.city : '');
        });
        if (m.branches.length > 4) b.detail.push('+' + (m.branches.length - 4) + ' فروع في شاشة الفروع');
      } else {
        b.detail = ['مفيش فروع مسجلة — ده مبنى المحل نفسه مش فرع مخترع',
          m.items.length ? 'أصناف على الأرفف: ' + fmt(m.items.length) : 'سجّل فرع أو ضيف أصناف من الكتالوج'];
        b.badge = m.items.length ? fmt(m.items.length) + ' صنف' : 'فرع واحد';
        b.status = m.out > 0 ? 'danger' : 'neutral';
      }
      b.items = itemLines(m.items, prof);
    } else if (source === 'sync') {
      if (input.pendingSync == null && !input.syncError) {
        b.detail = ['المزامنة مش مفعلة أو مفيش حالة معروفة — الشغل المحلي شغال'];
        b.badge = 'محلي';
      } else {
        b.status = input.syncError ? 'danger' : num(input.pendingSync) > 0 ? 'warn' : 'ok';
        b.badge = input.syncError ? 'فيه خطأ' : num(input.pendingSync) > 0
          ? fmt(input.pendingSync) + ' معلّق' : 'متزامن';
        b.detail = [input.syncError ? String(input.syncError)
          : num(input.pendingSync) > 0 ? 'عمليات مستنية المزامنة: ' + fmt(input.pendingSync) + ' — البيع المحلي شغال'
          : 'مفيش عمليات معلّقة'];
      }
    }
    b.detail = b.detail.filter(Boolean);
    return b;
  }
  function stateFromData(input) {
    input = input || {};
    var specId = profileFor(input.specialty || 'grocery');
    var prof = PROFILES[specId];
    var m = metrics(input, prof);
    var hasData = !!(m.branches.length || m.items.length || input.drawer != null ||
      num(input.supplierDue) > 0 || num(input.openPOs) > 0 || input.shopName ||
      input.appointmentsToday != null);
    var cat = catalog();
    var counts = cat ? cat.counts(specId) : { categories: 0, bases: 0, entries: 0 };
    if (!hasData) return { empty: true, specialty: specId, profile: prof, buildings: [], catalog: counts };
    return { empty: false, specialty: specId, profile: prof, catalog: counts,
      shopName: input.shopName || '',
      buildings: prof.sections.map(function (def) { return buildSection(specId, prof, def, input, m); }) };
  }
  function currentSpecialty() {
    try {
      if (window.QSpecialty && window.QSpecialty.loadState) {
        var s = window.QSpecialty.loadState();
        if (s && s.selected) return profileFor(s.selected);
      }
    } catch (e) {}
    try {
      var raw = localStorage.getItem('qarar.specialty.v1');
      if (raw) { var p = JSON.parse(raw); if (p && p.selected) return profileFor(p.selected); }
    } catch (e2) {}
    return 'grocery';
  }
  function collect() {
    var input = { specialty: currentSpecialty() };
    try {
      var D = window.QD && window.QD.load ? window.QD.load() : null;
      if (D) {
        input.branches = D.branches || [];
        input.items = D.items || [];
        input.shopName = (D.profile && (D.profile.shopName || D.profile.storeName)) || D.shopName || '';
        if (D.profile && D.profile.specialty && !window.QSpecialty) input.specialty = profileFor(D.profile.specialty);
        if (D.blank && !input.items.length && !input.branches.length) input.shopName = '';
      }
    } catch (e) {}
    try {
      if (window.QCashbox && window.QCashbox.load) {
        var p = window.QCashbox.load();
        input.drawer = window.QCashbox.drawer(p);
        input.bank = window.QCashbox.bank(p);
        input.wallet = window.QCashbox.wallet(p);
        if (window.QCashbox.salesToday) input.salesToday = window.QCashbox.salesToday(p);
      }
    } catch (e2) {}
    try {
      if (window.QCRM && window.QCRM.suppliers) {
        var due = 0, adv = 0, open = 0;
        window.QCRM.suppliers({}).forEach(function (s) {
          if (num(s.balance) > 0) due += num(s.balance); else adv += -num(s.balance);
          open += num(s.posOpen);
        });
        input.supplierDue = Math.round(due * 100) / 100;
        input.supplierAdvance = Math.round(adv * 100) / 100;
        input.openPOs = open;
      }
    } catch (e3) {}
    try {
      if (window.QPurchasing && window.QPurchasing.totalPayable) {
        var tp = window.QPurchasing.totalPayable(window.QPurchasing.load());
        input.purchasingOpen = num(tp && tp.total != null ? tp.total : tp);
      }
    } catch (e4) {}
    try {
      var sy = window.QSync && window.QSync.state ? window.QSync.state() : null;
      if (sy) { input.pendingSync = num(sy.pending); input.syncError = sy.error || ''; }
    } catch (e5) {}
    try {
      if (input.specialty === 'clinic' && window.QClinic && window.QClinic.appts) {
        var today = new Date().toISOString().slice(0, 10);
        var list = window.QClinic.appts({ day: today }) || [];
        input.appointmentsToday = list.length;
        input.queueToday = list.filter(function (a) {
          return /حضر|انتظار/.test(String(a.status || ''));
        }).length;
      }
    } catch (e6) {}
    return stateFromData(input);
  }
  function bySlot(buildings, slot) {
    return buildings.filter(function (b) { return b.slot === slot; })[0] || null;
  }
  function beacon(x, y, b) {
    var c = b && STATUS[b.status] ? STATUS[b.status].color : '#9AA7B8';
    return '<circle cx="' + x + '" cy="' + y + '" r="11" fill="' + c +
      '" stroke="#FFFFFF" stroke-width="4"/>';
  }
  function windows(x, y, cols, rows, dx, dy, color) {
    var out = '';
    for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
      var lit = (r * 3 + c) % 4 !== 3;
      out += '<rect x="' + (x + c * dx) + '" y="' + (y + r * dy) +
        '" width="24" height="20" rx="3" fill="' + (lit ? color : '#EAD9C2') +
        '" opacity="' + (lit ? '.88' : '.75') + '"/>';
    }
    return out;
  }
  function tree(x, y, s) {
    return '<g transform="translate(' + x + ' ' + y + ') scale(' + s + ')">' +
      '<rect x="-4" y="18" width="8" height="34" rx="3" fill="#8A5A44"/>' +
      '<circle cx="0" cy="0" r="27" fill="#0B5E57"/><circle cx="-20" cy="14" r="19" fill="#17806F"/>' +
      '<circle cx="20" cy="14" r="20" fill="#0E6B60"/></g>';
  }
  /* عناصر تخصص أصلية في مقدمة المشهد: تختلف فعلًا من شغل لشغل */
  function propsSVG(scene) {
    var g = {
      market: '<g><rect x="52" y="452" width="86" height="58" rx="6" fill="#FFFFFF" stroke="#12233F" stroke-width="3"/>' +
        '<path d="M52 472 H138 M52 492 H138" stroke="#EAD9C2" stroke-width="4"/>' +
        '<g fill="#C7431F"><rect x="60" y="458" width="14" height="12"/><rect x="82" y="458" width="14" height="12" fill="#0B5E57"/>' +
        '<rect x="104" y="458" width="14" height="12" fill="#F6C177"/><rect x="60" y="478" width="14" height="12" fill="#F6C177"/>' +
        '<rect x="82" y="478" width="14" height="12"/><rect x="104" y="478" width="14" height="12" fill="#0B5E57"/></g>' +
        '<path d="M150 462 h44 l-8 34 h-32 z" fill="none" stroke="#12233F" stroke-width="4"/>' +
        '<circle cx="166" cy="508" r="7" fill="#12233F"/><circle cx="188" cy="508" r="7" fill="#12233F"/>' +
        '<rect x="206" y="446" width="34" height="66" rx="5" fill="#9AD1C8" stroke="#12233F" stroke-width="3"/>' +
        '<path d="M206 468 H240 M206 490 H240" stroke="#FFFFFF" stroke-width="4"/></g>',
      clinic: '<g><circle cx="96" cy="462" r="34" fill="#FFFFFF" stroke="#0B5E57" stroke-width="5"/>' +
        '<path d="M96 440 v44 M74 462 h44" stroke="#C7431F" stroke-width="13" stroke-linecap="round"/>' +
        '<g fill="#12233F"><rect x="146" y="478" width="34" height="10" rx="4"/><rect x="188" y="478" width="34" height="10" rx="4"/>' +
        '<rect x="150" y="488" width="6" height="24"/><rect x="170" y="488" width="6" height="24"/>' +
        '<rect x="192" y="488" width="6" height="24"/><rect x="212" y="488" width="6" height="24"/></g>' +
        '<rect x="142" y="452" width="84" height="20" rx="9" fill="#FDEEE6" stroke="#12233F" stroke-width="3"/>' +
        '<text x="184" y="467" text-anchor="middle" font-size="14" font-weight="700" fill="#12233F">انتظار</text></g>',
      pharmacy: '<g><circle cx="96" cy="462" r="34" fill="#0B5E57"/><path d="M96 440 v44 M74 462 h44" stroke="#FFFFFF" stroke-width="13" stroke-linecap="round"/>' +
        '<rect x="146" y="446" width="92" height="66" rx="6" fill="#FFFFFF" stroke="#12233F" stroke-width="3"/>' +
        '<path d="M146 468 H238 M146 490 H238" stroke="#EAD9C2" stroke-width="4"/>' +
        '<g><rect x="156" y="452" width="12" height="14" fill="#C7431F"/><rect x="176" y="452" width="12" height="14" fill="#0B5E57"/>' +
        '<rect x="196" y="452" width="12" height="14" fill="#F6C177"/><rect x="156" y="474" width="12" height="14" fill="#0B5E57"/>' +
        '<rect x="176" y="474" width="12" height="14" fill="#F6C177"/><rect x="196" y="474" width="12" height="14" fill="#C7431F"/></g></g>',
      bakery: '<g><path d="M52 512 v-34 a42 42 0 0 1 84 0 v34 z" fill="#8A5A44"/>' +
        '<path d="M68 512 v-26 a26 26 0 0 1 52 0 v26 z" fill="#33415C"/>' +
        '<ellipse cx="94" cy="492" rx="18" ry="10" fill="#F6C177"/>' +
        '<path d="M78 452 q8-14 0-26 M104 452 q8-14 0-26" fill="none" stroke="#B9C4D2" stroke-width="5" stroke-linecap="round"/>' +
        '<g fill="#E8A87C" stroke="#8A5A44" stroke-width="2"><ellipse cx="172" cy="492" rx="30" ry="15"/>' +
        '<ellipse cx="172" cy="468" rx="26" ry="13"/><ellipse cx="222" cy="492" rx="24" ry="13"/></g>' +
        '<path d="M156 464 l10 6 M172 462 l10 6 M188 464 l10 6" stroke="#8A5A44" stroke-width="3"/></g>',
      factory: '<g><rect x="58" y="420" width="22" height="92" fill="#B9C4D2"/><rect x="92" y="398" width="22" height="114" fill="#8FA0B5"/>' +
        '<path d="M69 414 q10-16 2-30 M103 392 q10-16 2-30" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" opacity=".85"/>' +
        '<rect x="128" y="478" width="118" height="16" rx="8" fill="#12233F"/>' +
        '<g fill="#F6C177"><circle cx="146" cy="486" r="6"/><circle cx="176" cy="486" r="6"/><circle cx="206" cy="486" r="6"/><circle cx="232" cy="486" r="6"/></g>' +
        '<g fill="#FFFFFF" stroke="#12233F" stroke-width="3"><rect x="150" y="446" width="24" height="32" rx="4"/>' +
        '<rect x="186" y="446" width="24" height="32" rx="4"/><rect x="222" y="446" width="24" height="32" rx="4"/></g>' +
        '<path d="M150 458 h24 M186 458 h24 M222 458 h24" stroke="#0B5E57" stroke-width="5"/></g>',
      clothing: '<g><path d="M56 446 H150 M66 446 v66 M140 446 v66" stroke="#12233F" stroke-width="5" stroke-linecap="round"/>' +
        '<g><path d="M78 446 l14 12 v38 h-28 v-38 z" fill="#C7431F"/><path d="M108 446 l14 12 v38 h-28 v-38 z" fill="#0B5E57"/>' +
        '<path d="M132 446 l12 12 v34 h-24 v-34 z" fill="#F6C177"/></g>' +
        '<circle cx="196" cy="446" r="13" fill="#F7DCC8"/><path d="M182 462 h28 l8 50 h-44 z" fill="#12233F"/>' +
        '<path d="M196 512 v-18" stroke="#12233F" stroke-width="5"/></g>',
      electronics: '<g><rect x="60" y="438" width="44" height="76" rx="9" fill="#12233F"/>' +
        '<rect x="67" y="450" width="30" height="48" rx="4" fill="#9AD1C8"/><circle cx="82" cy="506" r="4" fill="#FFFFFF"/>' +
        '<rect x="122" y="452" width="92" height="56" rx="6" fill="#12233F"/>' +
        '<rect x="130" y="460" width="76" height="40" fill="#17806F"/><path d="M150 508 h36 l8 12 h-52 z" fill="#8FA0B5"/>' +
        '<path d="M232 512 v-54 M216 474 q16-16 32 0 M208 490 q24-24 48 0" fill="none" stroke="#0B5E57" stroke-width="5" stroke-linecap="round"/></g>',
      autoparts: '<g><circle cx="96" cy="480" r="38" fill="#12233F"/><circle cx="96" cy="480" r="19" fill="#E8EDF3"/>' +
        '<g stroke="#8FA0B5" stroke-width="6"><path d="M96 461 v38 M77 480 h38 M83 467 l26 26 M109 467 l-26 26"/></g>' +
        '<circle cx="96" cy="480" r="7" fill="#C7431F"/>' +
        '<g fill="#8FA0B5"><circle cx="188" cy="472" r="27"/><circle cx="188" cy="472" r="12" fill="#FFF8EE"/></g>' +
        '<g fill="#8FA0B5"><rect x="182" y="436" width="12" height="16"/><rect x="182" y="492" width="12" height="16"/>' +
        '<rect x="152" y="466" width="16" height="12"/><rect x="208" y="466" width="16" height="12"/></g>' +
        '<rect x="226" y="452" width="30" height="52" rx="6" fill="#C7431F"/><text x="241" y="484" text-anchor="middle" font-size="15" font-weight="800" fill="#FFFFFF">زيت</text></g>',
      restaurant: '<g><path d="M52 462 a52 30 0 0 1 104 0 z" fill="#C7431F"/>' +
        '<path d="M104 462 v50 M72 512 h64" stroke="#12233F" stroke-width="5" stroke-linecap="round"/>' +
        '<ellipse cx="104" cy="486" rx="42" ry="10" fill="#FFFFFF" stroke="#12233F" stroke-width="3"/>' +
        '<g><rect x="176" y="478" width="66" height="12" rx="5" fill="#8A5A44"/>' +
        '<path d="M186 490 v24 M232 490 v24" stroke="#8A5A44" stroke-width="6"/>' +
        '<circle cx="196" cy="466" r="13" fill="#FFFFFF" stroke="#B9C4D2" stroke-width="3"/>' +
        '<circle cx="224" cy="466" r="13" fill="#FFFFFF" stroke="#B9C4D2" stroke-width="3"/></g></g>',
      warehouse: '<g><g fill="#E8A87C" stroke="#8A5A44" stroke-width="2"><rect x="52" y="472" width="44" height="40"/><rect x="102" y="472" width="44" height="40"/>' +
        '<rect x="77" y="434" width="44" height="38"/></g><path d="M52 492 h94 M99 434 v78" stroke="#8A5A44" stroke-width="3"/>' +
        '<g><rect x="176" y="470" width="52" height="34" rx="6" fill="#F6C177" stroke="#12233F" stroke-width="3"/>' +
        '<path d="M228 470 v-42 M228 428 h22 M250 428 v66" stroke="#12233F" stroke-width="6" fill="none"/>' +
        '<path d="M250 494 h30" stroke="#12233F" stroke-width="6"/><circle cx="190" cy="512" r="11" fill="#12233F"/>' +
        '<circle cx="220" cy="512" r="11" fill="#12233F"/></g></g>',
      distribution: '<g><path d="M44 512 C110 470 170 520 250 462" fill="none" stroke="#C7431F" stroke-width="5" stroke-dasharray="3 14" stroke-linecap="round"/>' +
        '<g fill="#0B5E57"><path d="M66 478 c-14-20 14-20 0 0"/><circle cx="66" cy="462" r="12"/></g>' +
        '<circle cx="66" cy="462" r="5" fill="#FFFFFF"/>' +
        '<g fill="#12233F"><path d="M238 470 c-14-20 14-20 0 0"/><circle cx="238" cy="454" r="12"/></g>' +
        '<circle cx="238" cy="454" r="5" fill="#FFFFFF"/>' +
        '<g fill="#E8A87C" stroke="#8A5A44" stroke-width="2"><rect x="128" y="476" width="40" height="36"/><rect x="150" y="444" width="36" height="32"/></g></g>',
      workshop: '<g><path d="M58 512 h150" stroke="#12233F" stroke-width="7" stroke-linecap="round"/>' +
        '<path d="M76 512 L118 448 M190 512 L148 448" stroke="#C7431F" stroke-width="8" stroke-linecap="round"/>' +
        '<g><path d="M66 448 q10-24 44-26 h58 q30 2 44 26 l10 14 h-166 z" fill="#12233F"/>' +
        '<rect x="102" y="428" width="34" height="18" rx="4" fill="#9AD1C8"/><rect x="144" y="428" width="34" height="18" rx="4" fill="#9AD1C8"/>' +
        '<circle cx="96" cy="464" r="14" fill="#33415C"/><circle cx="96" cy="464" r="6" fill="#FFF8EE"/>' +
        '<circle cx="188" cy="464" r="14" fill="#33415C"/><circle cx="188" cy="464" r="6" fill="#FFF8EE"/></g></g>',
      cosmetics: '<g><ellipse cx="96" cy="472" rx="36" ry="46" fill="#FDEEE6" stroke="#B7791F" stroke-width="6"/>' +
        '<ellipse cx="96" cy="472" rx="24" ry="34" fill="#E2F2EF"/>' +
        '<path d="M96 518 v14 M74 532 h44" stroke="#B7791F" stroke-width="6" stroke-linecap="round"/>' +
        '<g><rect x="158" y="462" width="20" height="50" rx="5" fill="#C7431F"/>' +
        '<rect x="162" y="446" width="12" height="18" fill="#12233F"/>' +
        '<rect x="190" y="474" width="34" height="38" rx="7" fill="#F6C177" stroke="#8A5A44" stroke-width="3"/>' +
        '<circle cx="240" cy="488" r="22" fill="#FFFFFF" stroke="#B7791F" stroke-width="4"/>' +
        '<circle cx="240" cy="488" r="12" fill="#F3B8A6"/></g></g>'
    };
    return '<g transform="translate(16 0)">' + (g[scene] || g.market) + '</g>';
  }
  function complexSVG(state) {
    var bs = state.buildings || [], prof = state.profile || PROFILES.grocery;
    var main = bySlot(bs, 'main'), left = bySlot(bs, 'left'), right = bySlot(bs, 'right'),
      front = bySlot(bs, 'front'), dock = bySlot(bs, 'dock'), dock2 = bySlot(bs, 'dock2'),
      tower = bySlot(bs, 'tower');
    var sign = (state.shopName ? String(state.shopName).slice(0, 18) : prof.label);
    var leftLabel = left ? left.name.split(' ')[0] + (left.name.split(' ')[1] ? ' ' + left.name.split(' ')[1] : '') : prof.label;
    var rightLabel = right ? right.name.split(' ').slice(0, 2).join(' ') : 'المخزن';
    var frontLabel = front ? front.name.split(' ').slice(0, 2).join(' ') : 'الاستقبال';
    var dockLabel = dock ? (dock.name.length > 14 ? dock.name.split(' ')[0] : dock.name.split(' ').slice(0, 2).join(' ')) : 'الاستلام';
    var flow = dock || dock2;
    return '<svg class="qb-svg" viewBox="40 45 720 535" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<defs><linearGradient id="qbSky" x1="0" y1="0" x2="0" y2="1">' +
      '<stop offset="0" stop-color="#FFF3DF"/><stop offset="1" stop-color="#FDEEE6"/></linearGradient>' +
      '<linearGradient id="qbGlass" x1="0" y1="0" x2="1" y2="1">' +
      '<stop offset="0" stop-color="#17806F"/><stop offset="1" stop-color="#0B3F4A"/></linearGradient></defs>' +
      '<rect width="800" height="620" fill="url(#qbSky)"/>' +
      '<circle cx="694" cy="76" r="34" fill="#F6C177" opacity=".85"/>' +
      '<g fill="#FFFFFF" opacity=".82"><ellipse cx="118" cy="82" rx="62" ry="20"/><ellipse cx="158" cy="70" rx="42" ry="18"/>' +
      '<ellipse cx="610" cy="112" rx="54" ry="16"/></g>' +
      '<g fill="#12233F" opacity=".07"><rect x="18" y="210" width="54" height="190"/><rect x="82" y="168" width="42" height="232"/>' +
      '<rect x="700" y="190" width="48" height="210"/><rect x="748" y="238" width="38" height="162"/></g>' +
      '<polygon points="24,452 400,316 776,452 400,602" fill="#DDEEE8"/>' +
      '<polygon points="112,454 400,348 688,454 400,562" fill="#F3E3CB"/>' +
      '<polygon points="344,448 456,448 512,566 288,566" fill="#EAD9C2"/>' +
      '<polygon points="0,548 800,468 800,620 0,620" fill="#33415C"/>' +
      '<path d="M0 590 L800 510" stroke="#FFF8EE" stroke-width="6" stroke-dasharray="34 26" opacity=".8"/>' +
      (flow ? '<path class="qb-flow-line" d="M512 492 C580 470 650 478 724 452" fill="none" stroke="#C7431F" stroke-width="5" stroke-linecap="round" stroke-dasharray="2 16"/>' : '') +
      '<g><polygon points="238,250 294,218 294,398 238,430" fill="#E8EDF3"/>' +
      '<polygon points="112,250 238,250 238,430 112,430" fill="#FFFFFF"/>' +
      '<polygon points="94,252 174,204 312,204 254,252" fill="#12233F"/>' +
      '<polygon points="174,204 312,204 294,218 238,250" fill="#243A5E"/>' +
      windows(132, 292, 3, 3, 36, 38, left && left.status === 'danger' ? '#C7431F' : '#F6C177') +
      '<rect x="112" y="258" width="126" height="27" rx="6" fill="#FDEEE6"/>' +
      '<text x="175" y="277" text-anchor="middle" font-size="15" font-weight="700" fill="#12233F">' + esc(leftLabel) + '</text>' +
      '<rect x="160" y="392" width="34" height="38" rx="4" fill="url(#qbGlass)"/></g>' +
      '<g><polygon points="510,205 594,156 594,402 510,452" fill="#FDEEE6"/>' +
      '<polygon points="292,205 510,205 510,452 292,452" fill="#FFFFFF"/>' +
      '<polygon points="510,205 594,156 594,402 510,452" fill="#F7DCC8" opacity=".72"/>' +
      '<polygon points="270,208 374,148 614,148 532,208" fill="' + prof.roof + '"/>' +
      '<polygon points="330,192 402,158 562,158 492,192" fill="#FFFFFF" opacity=".22"/>' +
      '<g fill="#12233F" opacity=".88"><polygon points="382,176 424,160 462,160 424,176"/>' +
      '<polygon points="468,176 506,160 544,160 510,176"/></g>' +
      '<rect x="308" y="214" width="194" height="36" rx="8" fill="#12233F"/>' +
      '<text x="405" y="238" text-anchor="middle" font-size="19" font-weight="700" fill="#FFFFFF">' + esc(sign) + '</text>' +
      (sign !== prof.label ? '<rect x="348" y="252" width="114" height="20" rx="10" fill="#FDEEE6"/>' +
      '<text x="405" y="266" text-anchor="middle" font-size="12" font-weight="700" fill="#C7431F">' + esc(prof.label) + '</text>' : '') +
      windows(316, 284, 2, 3, 42, 42, main && main.status === 'danger' ? '#C7431F' : '#F6C177') +
      windows(438, 284, 2, 3, 42, 42, main && main.status === 'warn' ? '#E8A33D' : '#9AD1C8') +
      '<g fill="#F6C177" opacity=".9"><polygon points="528,230 556,214 556,238 528,254"/>' +
      '<polygon points="528,276 556,260 556,284 528,300"/><polygon points="528,322 556,306 556,330 528,346"/></g>' +
      '<polygon points="360,368 470,368 450,342 380,342" fill="' + prof.roof + '"/>' +
      '<path d="M386 344 L398 368 M415 344 L415 368 M444 344 L432 368" stroke="#FFF8EE" stroke-width="5"/>' +
      '<rect x="378" y="368" width="74" height="84" fill="url(#qbGlass)"/>' +
      '<path d="M415 368 V452 M378 410 H452" stroke="#FFF8EE" stroke-width="4" opacity=".75"/></g>' +
      '<g><polygon points="470,118 508,96 508,190 470,212" fill="#FDEEE6"/>' +
      '<rect x="378" y="118" width="92" height="94" fill="#FFFFFF"/>' +
      '<polygon points="364,120 424,80 520,80 484,120" fill="#12233F"/>' +
      windows(394, 136, 2, 2, 36, 34, tower && tower.status === 'danger' ? '#C7431F' : '#9AD1C8') +
      '<circle cx="424" cy="104" r="17" fill="#C7431F"/><text x="424" y="111" text-anchor="middle" font-size="17" font-weight="800" fill="#FFFFFF">ق</text>' +
      '<path d="M548 148 V88" stroke="#12233F" stroke-width="5" stroke-linecap="round"/>' +
      '<path d="M526 104 Q548 84 570 104 M516 120 Q548 92 580 120" fill="none" stroke="#0B5E57" stroke-width="5" stroke-linecap="round"/></g>' +
      '<g><polygon points="690,300 744,266 744,430 690,464" fill="#EAD9C2"/>' +
      '<polygon points="546,300 690,300 690,464 546,464" fill="#FFF8EE"/>' +
      '<polygon points="530,302 620,250 760,250 706,302" fill="#0B5E57"/>' +
      '<g fill="#DDEEE8"><polygon points="590,282 628,262 664,262 630,282"/><polygon points="652,282 688,264 720,264 688,282"/></g>' +
      '<rect x="552" y="314" width="132" height="28" rx="7" fill="#12233F"/>' +
      '<text x="618" y="333" text-anchor="middle" font-size="15" font-weight="700" fill="#FFFFFF">' + esc(rightLabel) + '</text>' +
      '<rect x="590" y="356" width="78" height="108" fill="#CBD6E2" stroke="#12233F" stroke-width="3"/>' +
      '<path d="M590 374 H668 M590 392 H668 M590 410 H668 M590 428 H668 M590 446 H668" stroke="#8FA0B5" stroke-width="4"/>' +
      '<rect x="554" y="362" width="24" height="24" rx="3" fill="' +
        (right && right.status === 'danger' ? '#C7431F' : '#F6C177') + '"/>' +
      '<polygon points="536,464 724,464 758,496 506,496" fill="#B9C4D2"/>' +
      '<g fill="#E8A87C" stroke="#8A5A44" stroke-width="2"><rect x="540" y="438" width="34" height="28"/><rect x="552" y="412" width="30" height="26"/></g></g>' +
      '<g><polygon points="372,392 422,360 422,472 372,504" fill="#FDEEE6"/>' +
      '<polygon points="188,392 372,392 372,504 188,504" fill="#FFFFFF"/>' +
      '<polygon points="172,394 282,350 438,350 390,394" fill="' + prof.roof + '"/>' +
      '<path d="M224 372 L246 394 M282 356 L282 394 M340 372 L318 394" stroke="#FFF8EE" stroke-width="6"/>' +
      '<rect x="202" y="406" width="156" height="28" rx="7" fill="#12233F"/>' +
      '<text x="280" y="425" text-anchor="middle" font-size="15" font-weight="700" fill="#FFFFFF">' + esc(frontLabel) + '</text>' +
      '<rect x="208" y="446" width="62" height="58" fill="url(#qbGlass)"/>' +
      '<rect x="286" y="446" width="62" height="58" fill="url(#qbGlass)"/>' +
      '<path d="M239 446 V504 M317 446 V504" stroke="#FFF8EE" stroke-width="4" opacity=".7"/></g>' +
      propsSVG(prof.scene) +
      '<g class="qb-truck"><rect x="536" y="478" width="158" height="76" rx="8" fill="#FFFFFF" stroke="#12233F" stroke-width="3"/>' +
      '<rect x="536" y="478" width="158" height="18" fill="#C7431F"/>' +
      '<text x="615" y="526" text-anchor="middle" font-size="19" font-weight="800" fill="#12233F">' + esc(dockLabel) + '</text>' +
      '<polygon points="694,502 748,502 776,532 776,558 694,558" fill="#12233F"/>' +
      '<polygon points="706,510 740,510 758,530 706,530" fill="#9AD1C8"/>' +
      '<circle cx="584" cy="558" r="17" fill="#12233F"/><circle cx="584" cy="558" r="7" fill="#FFF8EE"/>' +
      '<circle cx="656" cy="558" r="17" fill="#12233F"/><circle cx="656" cy="558" r="7" fill="#FFF8EE"/>' +
      '<circle cx="736" cy="558" r="17" fill="#12233F"/><circle cx="736" cy="558" r="7" fill="#FFF8EE"/></g>' +
      tree(66, 448, .8) + tree(742, 438, .9) +
      '<g fill="#0B5E57" opacity=".82"><ellipse cx="466" cy="466" rx="48" ry="15"/>' +
      '<ellipse cx="706" cy="466" rx="38" ry="13"/></g>' +
      beacon(424, 80, main) + beacon(174, 204, left) + beacon(620, 250, right) +
      beacon(282, 350, front) + beacon(615, 478, dock || dock2) + beacon(548, 88, tower) +
      '</svg>';
  }
  var SLOT_STYLE = {
    main: 'left:32%;top:9%;width:45%;height:67%;z-index:2',
    left: 'left:0%;top:26%;width:33%;height:49%;z-index:3',
    right: 'left:66%;top:36%;width:33%;height:44%;z-index:4',
    front: 'left:18%;top:58%;width:35%;height:32%;z-index:5',
    tower: 'left:61%;top:0%;width:20%;height:22%;z-index:6',
    dock: 'left:65%;top:74%;width:35%;height:25%;z-index:7',
    dock2: 'left:44%;top:74%;width:23%;height:25%;z-index:7'
  };
  var selectedId = '', userPicked = false;
  var catQuery = '', catFilter = '', catLimit = 30, catMsg = '';
  function calm() {
    try {
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
      var c = navigator.connection || {};
      return !!(c.saveData || /2g/.test(String(c.effectiveType || '')));
    } catch (e) { return false; }
  }
  function specSelectHTML(current) {
    var opts = Object.keys(PROFILES).map(function (id) {
      return '<option value="' + id + '"' + (id === current ? ' selected' : '') + '>' +
        esc(PROFILES[id].label) + '</option>';
    }).join('');
    return '<label class="qb-spec-label">نوع الشغل<select class="qb-spec" data-qb-spec ' +
      'aria-label="اختيار نوع الشغل/التخصص">' + opts + '</select></label>';
  }
  function catalogRowsHTML(specId) {
    var cat = catalog();
    if (!cat) return '<p class="qb-cat-note">الكتالوج مش محمّل في الجلسة دي.</p>';
    var res = cat.search(specId, catQuery, catFilter, catLimit, 0);
    if (!res.items.length) return '<p class="qb-cat-note">مفيش نتائج مطابقة — جرّب كلمة أقصر أو فئة تانية.</p>';
    var rows = res.items.map(function (e) {
      return '<div class="qb-cat-row"><div class="qb-cat-main"><b>' + esc(e.name) + '</b>' +
        '<small>' + esc(e.cat) + ' · ' + esc(e.unit) + ' · ' + esc(e.attr) +
        (e.expiryDays ? ' · صلاحية تقريبية ' + e.expiryDays + ' يوم' : '') + '</small></div>' +
        '<label class="qb-qty">كمية<input type="number" min="0" step="any" value="0" ' +
        'data-qb-qty="' + esc(e.key) + '" aria-label="كمية بداية ' + esc(e.name) + '"></label>' +
        '<button type="button" class="btn sm primary qb-add" data-qb-add="' + esc(e.key) + '">ضيف للمخزون</button></div>';
    }).join('');
    return '<p class="qb-cat-note">المعروض ' + fmt(res.items.length) + ' من ' + fmt(res.total) +
      ' نتيجة — أمثلة للبدء، الكمية الافتراضية صفر ومش هتتحسب مخزون غير لما تضيفها بنفسك.</p>' +
      rows + (res.hasMore
        ? '<button type="button" class="btn sm ghost qb-more" data-qb-more>عرض المزيد (' +
          fmt(res.total - res.items.length) + ' باقي)</button>' : '');
  }
  function catalogPanelHTML(state) {
    var cat = catalog(), prof = state.profile;
    var cats = cat ? cat.categories(state.specialty) : [];
    var catOpts = '<option value="">كل الفئات (' + fmt(cats.length) + ' فئة)</option>' +
      cats.map(function (c) {
        return '<option value="' + esc(c.name) + '"' + (c.name === catFilter ? ' selected' : '') + '>' +
          esc(c.name) + ' (' + fmt(c.entries) + ')</option>';
      }).join('');
    return '<section class="qb-catalog" aria-label="كتالوج بداية ' + esc(prof.label) + '">' +
      '<h3>كتالوج بداية ' + esc(prof.label) + ' — كل حاجة ليها حاجتها</h3>' +
      '<p class="qb-cat-note">' + fmt(state.catalog.categories) + ' فئة · ' +
      fmt(state.catalog.entries) + ' صنف/خدمة/مستلزم مثال للبدء. ابحث وفلتر واختار، ' +
      'وعدّل الكمية والسعر بعد الإضافة من شاشة الأصناف. الأمثلة مش مخزون وهمي.</p>' +
      '<div class="qb-cat-tools"><label>بحث<input type="search" data-qb-search value="' + esc(catQuery) +
      '" placeholder="ابحث في أصناف ' + esc(prof.label) + '…" aria-label="بحث في كتالوج ' + esc(prof.label) + '"></label>' +
      '<label>الفئة<select data-qb-cat aria-label="فلترة بفئة الكتالوج">' + catOpts + '</select></label></div>' +
      (catMsg ? '<p class="qb-cat-msg" role="status">' + esc(catMsg) + '</p>' : '') +
      '<div data-qb-results>' + catalogRowsHTML(state.specialty) + '</div>' +
      '<button type="button" class="btn sm ghost qb-cta" data-go="stock">افتح الأصناف للتعديل</button></section>';
  }
  function renderHTML(state, opts) {
    state = state || collect();
    opts = opts || {};
    var full = !!opts.full, prof = state.profile || PROFILES.grocery;
    var head = '<div class="qb-head"><h2>' + esc(prof.title) + '</h2>' +
      '<span class="qb-sub">' + esc(prof.focus) + '</span>' + specSelectHTML(state.specialty) +
      (full ? '' : '<button type="button" class="btn sm ghost qb-open" data-go="buildings">الكتالوج والمبنى الكامل</button>') + '</div>';
    if (state.empty || !state.buildings.length) {
      return '<section class="qb-card' + (full ? ' qb-full' : '') + (calm() ? ' qb-calm' : '') +
        '" id="qBuildingsCard" data-qb-spec-current="' + esc(state.specialty) +
        '" aria-label="' + esc(prof.title) + '">' + head +
        '<div class="qb-complex qb-quiet" role="img" aria-label="' + esc(prof.title) +
        ' هادئ لأن لسه مفيش بيانات حقيقية مسجلة">' + complexSVG(state) + '</div>' +
        '<div class="qb-empty"><p>المبنى هادي لسه — مفيش بيانات حقيقية نبني عليها حالته، ' +
        'بس شكله وأقسامه بقوا بتوع ' + esc(prof.label) + '.</p>' +
        '<p>كتالوج البداية فيه ' + fmt(state.catalog.categories) + ' فئة و' +
        fmt(state.catalog.entries) + ' صنف/خدمة مثال للبدء. اختار اللي يناسب شغلك وضيفه بكمية حقيقية.</p>' +
        '<button type="button" class="btn primary qb-cta" data-go="buildings">افتح كتالوج ' + esc(prof.label) + '</button></div>' +
        (full ? catalogPanelHTML(state) : '') + '</section>';
    }
    if (!userPicked || !state.buildings.some(function (b) { return b.id === selectedId; })) {
      var urgent = state.buildings.filter(function (b) { return b.status === 'danger'; })[0] ||
        state.buildings.filter(function (b) { return b.status === 'warn'; })[0] || state.buildings[0];
      selectedId = urgent.id;
    }
    var sel = state.buildings.filter(function (b) { return b.id === selectedId; })[0];
    var zones = state.buildings.map(function (b) {
      var st = STATUS[b.status] || STATUS.neutral;
      return '<button type="button" class="qb-zone' + (b.id === selectedId ? ' qb-sel' : '') +
        '" data-qb="' + esc(b.id) + '" style="' + (SLOT_STYLE[b.slot] || SLOT_STYLE.main) +
        '" aria-pressed="' + (b.id === selectedId) + '" aria-label="' +
        esc(b.name + ' — الحالة: ' + st.label + (b.badge ? ' — ' + b.badge : '')) + '">' +
        (b.id === selectedId
          ? '<span class="qb-zone-chip"><b>' + esc(b.name) + '</b>' +
            '<span class="qb-badge qb-' + b.status + '">' + esc(b.badge || st.label) + '</span></span>'
          : '') + '</button>';
    }).join('');
    var chips = state.buildings.map(function (b) {
      var st = STATUS[b.status] || STATUS.neutral;
      return '<button type="button" class="qb-chip' + (b.id === selectedId ? ' qb-sel' : '') +
        '" data-qb="' + esc(b.id) + '" aria-pressed="' + (b.id === selectedId) + '">' +
        '<i style="background:' + st.color + '"></i><span>' + esc(b.name) + '</span>' +
        '<small>' + esc(b.badge || st.label) + '</small></button>';
    }).join('');
    var legend = Object.keys(STATUS).map(function (k) {
      return '<span class="qb-leg"><i style="background:' + STATUS[k].color + '"></i>' + STATUS[k].label + '</span>';
    }).join('');
    var list = state.buildings.map(function (b) {
      return '<li><b>' + esc(b.name) + '</b> — ' + esc((STATUS[b.status] || STATUS.neutral).label) +
        (b.badge ? ' · ' + esc(b.badge) : '') + '</li>';
    }).join('');
    var itemsHTML = '';
    if (sel.items && sel.items.length) {
      itemsHTML = '<div class="qb-items"><h4>أصناف حقيقية في القسم ده</h4><ul>' +
        sel.items.map(function (it) {
          return '<li><b>' + esc(it.name) + '</b> — مخزون ' + fmt(it.stock) +
            (it.unit ? ' ' + esc(it.unit) : '') + (it.cat ? ' · ' + esc(it.cat) : '') + esc(it.flag || '') + '</li>';
        }).join('') + '</ul></div>';
    } else if (sel.examples && sel.examples.length) {
      itemsHTML = '<div class="qb-items"><h4>أمثلة للبدء في ' + esc(prof.label) + ' (مش مخزون)</h4><ul>' +
        sel.examples.map(function (e) {
          return '<li><b>' + esc(e.name) + '</b> — ' + esc(e.cat) + ' · ' + esc(e.unit) + ' · ' + esc(e.attr) + '</li>';
        }).join('') + '</ul></div>';
    }
    return '<section class="qb-card' + (full ? ' qb-full' : '') + (calm() ? ' qb-calm' : '') +
      '" id="qBuildingsCard" data-qb-spec-current="' + esc(state.specialty) +
      '" aria-label="' + esc(prof.title) + '">' + head +
      '<div class="qb-complex" role="group" aria-label="أقسام ' + esc(prof.title) + ' وحالتها">' +
      complexSVG(state) + zones + '</div>' +
      '<div class="qb-chips" role="group" aria-label="اختيار قسم من المبنى">' + chips + '</div>' +
      '<div class="qb-legend" aria-label="دليل الحالات">' + legend + '</div>' +
      '<div class="qb-inspector" aria-live="polite"><h3>' + esc(sel.name) +
      ' <span class="qb-badge qb-' + sel.status + '">' + esc((STATUS[sel.status] || STATUS.neutral).label) + '</span></h3>' +
      sel.detail.map(function (d) { return '<p>' + esc(d) + '</p>'; }).join('') + itemsHTML +
      '<p class="qb-cat-note">كتالوج ' + esc(prof.label) + ': ' + fmt(state.catalog.categories) +
      ' فئة · ' + fmt(state.catalog.entries) + ' مثال للبدء ببحث وفلترة.</p>' +
      '<button type="button" class="btn sm primary qb-cta" data-go="' + esc(sel.route) + '">' + esc(sel.action) + '</button>' +
      (full ? '' : ' <button type="button" class="btn sm ghost qb-cta" data-go="buildings">افتح الكتالوج الواسع</button>') +
      '</div>' +
      (full ? catalogPanelHTML(state) : '') +
      '<details class="qb-list"><summary>قائمة نصية بأقسام المبنى والحالات</summary><ul>' + list + '</ul></details>' +
      '</section>';
  }
  function addFromCatalog(key, qty) {
    var cat = catalog();
    if (!cat) return { ok: false, msg: 'الكتالوج مش محمّل' };
    var specId = String(key || '').split('|')[0];
    var entry = cat.entries(specId).filter(function (e) { return e.key === key; })[0];
    if (!entry) return { ok: false, msg: 'الصنف مش موجود في الكتالوج' };
    qty = Math.max(0, num(qty));
    try {
      if (window.QItems && window.QItems.add) {
        var r = window.QItems.add({ name: entry.name, cat: entry.cat, unit: entry.unit, stock: qty });
        if (r && r.ok) return { ok: true, item: r.item, entry: entry,
          msg: 'اتضاف «' + entry.name + '» للمخزون بكمية ' + fmt(qty) + ' — عدّل السعر والكمية من شاشة الأصناف' };
        return { ok: false, msg: (r && r.msg) || 'الإضافة ما تمتش' };
      }
    } catch (e) { return { ok: false, msg: 'الإضافة وقعت: ' + (e && e.message || e) }; }
    return { ok: false, msg: 'وحدة الأصناف مش متاحة في الجلسة دي' };
  }
  function setSpecialty(id) {
    id = profileFor(id);
    catQuery = ''; catFilter = ''; catLimit = 30; catMsg = ''; userPicked = false;
    try {
      if (window.QSpecialty && window.QSpecialty.selectSpecialty) {
        window.QSpecialty.selectSpecialty(id);
        return id;
      }
    } catch (e) {}
    try {
      var raw = localStorage.getItem('qarar.specialty.v1');
      var state = raw ? JSON.parse(raw) : {};
      state.selected = id;
      localStorage.setItem('qarar.specialty.v1', JSON.stringify(state));
    } catch (e2) {}
    return id;
  }
  function rerender(card, keepFocus) {
    if (!card || !card.parentNode) return;
    var tmp = document.createElement('div');
    tmp.innerHTML = renderHTML(collect(), { full: card.classList.contains('qb-full') });
    var next = tmp.firstChild;
    card.parentNode.replaceChild(next, card);
    if (keepFocus) {
      var btn = next.querySelector('[data-qb="' + selectedId + '"]');
      if (btn) btn.focus({ preventScroll: true });
    }
  }
  function refreshResults(card) {
    if (!card) return;
    var box = card.querySelector('[data-qb-results]');
    var specId = card.getAttribute('data-qb-spec-current') || currentSpecialty();
    if (box) box.innerHTML = catalogRowsHTML(specId);
  }
  var bound = false;
  function bindDelegation() {
    if (bound || typeof document === 'undefined') return;
    bound = true;
    document.addEventListener('click', function (e) {
      var add = e.target && e.target.closest ? e.target.closest('[data-qb-add]') : null;
      if (add) {
        var cardA = add.closest('#qBuildingsCard');
        var key = add.getAttribute('data-qb-add');
        var qtyInput = cardA ? cardA.querySelector('[data-qb-qty="' + key.replace(/"/g, '\\"') + '"]') : null;
        var r = addFromCatalog(key, qtyInput ? qtyInput.value : 0);
        catMsg = r.msg;
        rerender(cardA, false);
        return;
      }
      var more = e.target && e.target.closest ? e.target.closest('[data-qb-more]') : null;
      if (more) { catLimit += 30; refreshResults(more.closest('#qBuildingsCard')); return; }
      var t = e.target && e.target.closest ? e.target.closest('[data-qb]') : null;
      if (!t) return;
      selectedId = t.getAttribute('data-qb'); userPicked = true;
      rerender(t.closest('#qBuildingsCard'), true);
    });
    document.addEventListener('change', function (e) {
      var spec = e.target && e.target.closest ? e.target.closest('[data-qb-spec]') : null;
      if (spec) {
        setSpecialty(spec.value);
        rerender(spec.closest('#qBuildingsCard'), false);
        return;
      }
      var catSel = e.target && e.target.closest ? e.target.closest('[data-qb-cat]') : null;
      if (catSel) {
        catFilter = catSel.value; catLimit = 30;
        refreshResults(catSel.closest('#qBuildingsCard'));
      }
    });
    document.addEventListener('input', function (e) {
      var search = e.target && e.target.closest ? e.target.closest('[data-qb-search]') : null;
      if (!search) return;
      catQuery = search.value; catLimit = 30;
      refreshResults(search.closest('#qBuildingsCard'));
    });
    try {
      window.addEventListener('qarar:specialty', function () {
        document.querySelectorAll('#qBuildingsCard').forEach(function (card) { rerender(card, false); });
      });
    } catch (e) {}
  }
  function mountHub() {
    try {
      var view = document.getElementById('view');
      if (!view || window.__lastRoute !== 'hub') return;
      if (view.querySelector('#qBuildingsCard')) return;
      var kpis = view.querySelector('.kpis');
      if (!kpis) return;
      var tmp = document.createElement('div');
      tmp.innerHTML = renderHTML(collect());
      kpis.parentNode.insertBefore(tmp.firstChild, kpis.nextSibling);
    } catch (e) {}
  }
  function install() {
    bindDelegation();
    try {
      if (window.QShell && window.QShell.registerScreen) {
        window.QShell.registerScreen('buildings', { label: 'مبنى الشغل', group: 'نظرة عامة', icon: 'hub',
          render: function () {
            var state = collect();
            return '<div class="page-head"><div><h1>' + esc(state.profile.title) + '</h1>' +
              '<div class="desc">المبنى بيتبدل حسب نوع الشغل: شكل وأقسام وأصناف وتنبيهات ' +
              esc(state.profile.label) + '، وكتالوج بداية واسع ببحث وفلترة وإضافة للمخزون.</div></div></div>' +
              renderHTML(state, { full: true });
          } });
      }
    } catch (e) {}
    try {
      var view = document.getElementById('view');
      if (view && window.MutationObserver) {
        var scheduled = false;
        new MutationObserver(function () {
          if (scheduled) return;
          scheduled = true;
          setTimeout(function () { scheduled = false; mountHub(); }, 60);
        }).observe(view, { childList: true });
      }
      mountHub();
    } catch (e2) {}
  }
  window.QBuildings = { collect: collect, renderHTML: renderHTML, stateFromData: stateFromData,
    PROFILES: PROFILES, profileFor: profileFor, currentSpecialty: currentSpecialty,
    setSpecialty: setSpecialty, addFromCatalog: addFromCatalog,
    catalogRowsHTML: catalogRowsHTML,
    select: function (id) { selectedId = String(id || ''); userPicked = true; },
    _setCatalogUI: function (q, cat, limit) { catQuery = q || ''; catFilter = cat || ''; catLimit = limit || 30; } };
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install);
    else install();
  }
})();
