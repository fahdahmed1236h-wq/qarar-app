/* QARAR 2 — تعريفات الأنواع كبيانات (مش كود).
   الهدف: النوع الجديد = تعريف بيانات هنا بس، والشاشة والمحرك بيقروا منه.
   كل تعريف بيوصف: المصطلحات، المراحل وبواباتها، أساس الفواتير، الضمان، رسوم الزيارة،
   نسبة خصم المنبع الافتراضية لنوع العملية، والحقول الخاصة بالنوع.
   ملاحظة: الشاشة العامة اللي بتقرأ التعريف ده لسه بتتبني — الملف ده هو عقد البيانات. */
(function () {
  var COMMON_STAGES = ['طلب', 'اعتماد سعر', 'تنفيذ', 'اختبار', 'تسليم', 'تحصيل'];

  var TYPES = {
    /* 56 — حدادة وألوميتال */
    hadada: {
      id: 'hadada', no: 56, ownScreen: true, name: 'حدادة وألوميتال',
      terms: { job: 'شغلة', jobPlural: 'مشغولات', client: 'عميل', worker: 'فني ورشة' },
      stages: ['قياس', 'قص', 'لحام', 'دهان', 'تركيب', 'متسلّم'],
      gates: {
        'قص': { requires: 'priceApproved', msg: 'السعر لازم يتعتمد قبل القص' },
        'متسلّم': { requires: 'testsPassed', msg: 'اختبار العزل/التأريض لازم يعدّي قبل التسليم', optional: true }
      },
      billing: { basis: 'material+hours', stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 8, consumablesPctOfLabor: 15, outwork: true, hoursPerStage: true },
      warranty: { months: 12, from: 'متسلّم', scope: 'صناعة وتنفيذ' },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 7, warrantyDaysBefore: 30 },
      tests: [{ key: 'weld', name: 'فحص اللحام', unit: 'نسبة', passMin: 100 }],
      fields: [
        { key: 'kind', label: 'نوع الشغلة', type: 'select', options: ['بوابة', 'شباك', 'درابزين', 'مظلة', 'سلم', 'كريتال', 'باب حديد', 'سرير حديد'] },
        { key: 'dims', label: 'المقاسات (عرض × ارتفاع)', type: 'text' }
      ]
    },

    /* 57 — مقاولات */
    mokawalat: {
      id: 'mokawalat', no: 57, ownScreen: true, name: 'مقاولات',
      terms: { job: 'مشروع', jobPlural: 'مشاريع', client: 'عميل', worker: 'موقع' },
      stages: ['تعاقد', 'تنفيذ', 'مستخلص', 'تسليم ابتدائي', 'ضمان', 'مقفول'],
      gates: {
        'مستخلص': { requires: 'boqExecuted', msg: 'لازم كميات منفذة على البنود قبل المستخلص' }
      },
      billing: { basis: 'boq-qty', stock: false, points: false, qtyExecuted: true },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 12, from: 'تسليم ابتدائي', scope: 'أعمال منفذة' },
      retention: { pctDefault: 5, capPctOfContract: 10, releases: ['تسليم ابتدائي', 'مقفول'] },
      advance: { enabled: true, amortizeBy: 'execPct' },
      visitFee: 0,
      whType: 'مقاولات',
      alerts: { lateAfterDays: 7, warrantyDaysBefore: 30 },
      fields: [
        { key: 'client', label: 'العميل', type: 'text' },
        { key: 'retention', label: 'نسبة المحتجز ٪', type: 'number' }
      ]
    },

    /* 58 — سباكة */
    sebaka: {
      id: 'sebaka', no: 58, ownScreen: true, name: 'سباكة',
      terms: { job: 'طلب', jobPlural: 'طلبات', client: 'عميل', worker: 'فني' },
      stages: ['طلب', 'ميعاد', 'شغال', 'خلص', 'متحصّل'],
      gates: {
        'شغال': { requires: 'priceApproved', msg: 'السعر لازم يتعتمد قبل الشغل' },
        'خلص': { requires: 'extrasApproved', msg: 'في شغل زيادة لسه ماتعتمدش' }
      },
      billing: { basis: 'labor+parts', stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: true },
      warranty: { months: 3, from: 'خلص', scope: 'إصلاح مسرب/تركيب' },
      visitFee: 150,
      whType: 'خدمة',
      alerts: { lateAfterDays: 7, warrantyDaysBefore: 30 },
      tests: [{ key: 'leak', name: 'اختبار تسريب', unit: 'بار', passMin: 1 }],
      fields: [
        { key: 'kind', label: 'نوع الشغل', type: 'select', options: ['تسليك', 'تركيب سخان', 'كشف تسريب', 'تغيير خلاط', 'تمديدات'] },
        { key: 'address', label: 'العنوان', type: 'text' }
      ]
    },

    /* 59 — كهرباء */
    electric: {
      id: 'electric', no: 59, ownScreen: true, name: 'كهرباء',
      terms: { job: 'شغلانة', jobPlural: 'شغلانات', client: 'عميل', worker: 'فني كهرباء' },
      stages: ['معاينة', 'عرض سعر', 'تنفيذ', 'اختبار', 'تسليم', 'متحصّل'],
      gates: {
        'تنفيذ': { requires: 'priceApproved', msg: 'عرض السعر لازم يتعتمد قبل التنفيذ' },
        'تسليم': { requires: 'testsPassed', msg: 'اختبار عزل أو تأريض لازم يعدّي قبل التسليم' }
      },
      billing: { basis: 'points+labor+parts', stock: true, points: true, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: true },
      warranty: { months: 12, from: 'تسليم', scope: 'تركيبات وتوصيلات' },
      visitFee: 250,
      whType: 'خدمة',
      alerts: { lateAfterDays: 7, warrantyDaysBefore: 30 },
      tests: [{ key: 'insulation', name: 'مقاومة العزل', unit: 'ميجا أوم', passMin: 1 },
              { key: 'earth', name: 'التأريض', unit: 'أوم', passMax: 5 }],
      fields: [
        { key: 'kind', label: 'نوع الشغل', type: 'select', options: ['شقة سكنية', 'فيلا', 'محل تجاري', 'لوحة توزيع', 'إنارة حديقة', 'صيانة دورية'] },
        { key: 'points', label: 'نقاط الكهرباء', type: 'points' }
      ]
    },

    /* 60 — نجارة — أول نوع يتعريف بيانات بس (اختبار المحرك) */
    najara: {
      id: 'najara', no: 55, name: 'نجارة',
      terms: { job: 'شغلة', jobPlural: 'مشغولات', client: 'عميل', worker: 'نجار' },
      stages: ['قياس', 'رسم وتصميم', 'قص وتجميع', 'تشطيب', 'تركيب', 'متسلّم'],
      gates: {
        'قص وتجميع': { requires: 'priceApproved', msg: 'السعر لازم يتعتمد بعد الرسم قبل القص' },
        'متسلّم': { requires: 'proofComplete', msg: 'لازم إثبات إنجاز (صورة بعد + تأكيد العميل)' }
      },
      billing: { basis: 'material+hours', stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 10, consumablesPctOfLabor: 8, outwork: true, hoursPerStage: true,
        costInputs: [{ key: 'outwork', label: 'ورشة خارجية / مقاول باطن' }] },
      warranty: { months: 6, from: 'متسلّم', scope: 'تصنيع وتركيب' },
      visitFee: 100,
      whType: 'خدمة',
      alerts: { lateAfterDays: 7, warrantyDaysBefore: 30 },
      tests: [{ key: 'level', name: 'استواء التركيب', unit: 'مم/م', passMax: 2 }],
      fields: [
        { key: 'kind', label: 'نوع الشغلة', type: 'select', options: ['مطبخ', 'دولاب', 'باب', 'شباك', 'مكتب', 'سرير'] },
        { key: 'dims', label: 'المقاسات (طول × عرض × ارتفاع)', type: 'text' },
        { key: 'materialKind', label: 'نوع الخشب', type: 'select', options: ['كونتر', 'MDF', 'زان', 'أرو', 'موسكي'] },
        { key: 'finish', label: 'التشطيب', type: 'select', options: ['دهان', 'فورمايكا', 'لاكر', 'طبيعي'] }
      ]
    },

    /* 61 — تكييف */
    takyif: {
      id: 'takyif', no: 60, name: 'تكييف وتبريد',
      terms: { job: 'شغلانة', jobPlural: 'شغلانات', client: 'عميل', worker: 'فني تكييف' },
      stages: ['معاينة', 'عرض سعر', 'تركيب', 'تشغيل واختبار', 'تسليم', 'متحصّل'],
      gates: {
        'تركيب': { requires: 'priceApproved', msg: 'عرض السعر لازم يتعتمد قبل التركيب' },
        'تسليم': { requires: 'testsPassed', msg: 'اختبار التشغيل (تبريد وسحب أمبير) لازم يعدّي قبل التسليم' }
      },
      billing: { basis: 'unit+labor+parts', stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 2, consumablesPctOfLabor: 10, outwork: false, hoursPerStage: true,
        costInputs: [{ key: 'spareParts', label: 'قطع غيار وخامات مشتراة' }] },
      warranty: { months: 24, from: 'تسليم', scope: 'جهاز وتركيب' },
      visitFee: 200,
      whType: 'خدمة',
      alerts: { lateAfterDays: 7, warrantyDaysBefore: 30 },
      tests: [{ key: 'cool', name: 'فرق التبريد', unit: 'درجة', passMin: 8 },
              { key: 'amp', name: 'سحب الأمبير', unit: 'أمبير', passMax: 12 }],
      fields: [
        { key: 'kind', label: 'نوع الشغل', type: 'select', options: ['تركيب سبليت', 'فك وتركيب', 'صيانة وتنظيف', 'شحن فريون', 'تركيب مركزي'] },
        { key: 'capacity', label: 'القدرة (حصان)', type: 'select', options: ['1', '1.5', '2.25', '3', '4', '5'] },
        { key: 'serial', label: 'سيريال الجهاز', type: 'text' }
      ]
    },

    /* 81 — تصنيع بطلب: تصميم واعتماد، حجز خامات، عروض سعر بنسخ، تسليم جزئي، هالك على خامة اتقصت */
    manufacture: {
      id: 'manufacture', no: 81, name: 'تصنيع بطلب',
      terms: { job: 'طلب تصنيع', jobPlural: 'طلبات تصنيع', client: 'عميل', worker: 'ورشة' },
      stages: ['طلب', 'تصميم', 'اعتماد تصميم', 'حجز خامات', 'تصنيع', 'تسليم جزئي', 'تسليم كامل', 'مقفول'],
      gates: {
        'حجز خامات': { requires: 'priceApproved', msg: 'السعر لازم يتعتمد بعد التصميم قبل حجز الخامات' },
        'تصنيع': { requires: 'boqExecuted', msg: 'محتاج بنود منفذة (كميات) قبل التصنيع' },
        'تسليم كامل': { requires: 'proofComplete', msg: 'التسليم الكامل محتاج إثبات' }
      },
      sideStates: [
        { key: 'wait_material', label: 'انتظار خامة', returnsTo: 'same' },
        { key: 'rework', label: 'إعادة تصنيع', returnsTo: 'تصنيع' },
        { key: 'cancel', label: 'إلغاء الطلب', returnsTo: 'same' }
      ],
      billing: { basis: 'composite', composite: ['qty', 'labor'], stock: true, points: false, qtyExecuted: true },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 5, outwork: true, hoursPerStage: true,
        costInputs: [{ key: 'scrapCost', label: 'تكلفة الهالك' }, { key: 'outwork', label: 'ورشة خارجية' }] },
      warranty: { months: 12, from: 'تسليم كامل', scope: 'تصنيع وتركيب' },
      reservations: { enabled: true },
      quotes: { enabled: true },
      visitFee: 0,
      whType: 'مقاولات',
      alerts: { lateAfterDays: 14, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع التصنيع', type: 'select', options: ['مطبخ', 'دولاب', 'ألوميتال', 'أثاث مكتبي', 'ستائر'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'dims', label: 'المقاسات', type: 'text' },
        { key: 'designDate', label: 'تاريخ اعتماد التصميم', type: 'date' },
        { key: 'deliveryDate', label: 'تاريخ التسليم المتفق عليه', type: 'date' },
        { key: 'depositPct', label: 'نسبة المقدم ٪', type: 'number', min: 0, max: 100 },
        { key: 'scrapQty', label: 'كمية الهالك (متر)', type: 'number', min: 0 },
        { key: 'scrapRate', label: 'تكلفة متر الهالك', type: 'number', min: 0 }
      ]
    },

    /* 80 — عقد صيانة دورية: عقد سنة، زيارات متكررة وطوارئ، اشتراك شهري بيستحق بالوقت مش من أول يوم */
    contract: {
      id: 'contract', no: 80, name: 'عقد صيانة دورية',
      terms: { job: 'عقد', jobPlural: 'عقود', client: 'عميل', worker: 'فني صيانة' },
      stages: ['تعاقد', 'زيارة أولى', 'زيارات دورية', 'تجديد', 'مقفول'],
      gates: {
        'زيارة أولى': { requires: 'priceApproved', msg: 'قيمة العقد لازم تتعتمد قبل أول زيارة' },
        'تجديد': { requires: 'testsPassed', msg: 'قراءة العداد الأخيرة لازم تكون متسجلة وبتزيد قبل التجديد' }
      },
      sideStates: [
        { key: 'hold', label: 'إيقاف مؤقت', returnsTo: 'same' },
        { key: 'emergency', label: 'زيارة طوارئ', returnsTo: 'same' },
        { key: 'cancel', label: 'إلغاء العقد', returnsTo: 'same' }
      ],
      billing: { basis: 'composite', composite: ['accrual', 'parts'], stock: true, points: false, qtyExecuted: false },
      accrual: { monthsField: 'months', feeField: 'monthlyFee', startField: 'startDate' },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 10, outwork: false, hoursPerStage: true,
        costInputs: [{ key: 'visitCost', label: 'تكلفة الزيارة' }, { key: 'consumables', label: 'قطع مستهلكة' }] },
      warranty: { months: 12, from: 'تجديد', scope: 'الأجهزة المشمولة في العقد' },
      readings: { field: 'meter', mustIncrease: true, label: 'قراءة العداد' },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 10, warrantyDaysBefore: 45 },
      tests: [{ key: 'meter', name: 'قراءة العداد', unit: 'وحدة', passMin: 1 }],
      fields: [
        { key: 'kind', label: 'نوع العقد', type: 'select', options: ['عقد سنوي منزلي', 'عقد سنوي تجاري', 'عقد مصاعد', 'عقد مكافحة حشرات'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'months', label: 'مدة العقد (شهور)', type: 'number', required: true, min: 1, max: 36 },
        { key: 'monthlyFee', label: 'قيمة الشهر', type: 'number', required: true, min: 1 },
        { key: 'startDate', label: 'بداية العقد', type: 'date', required: true },
        { key: 'visitsIncluded', label: 'زيارات مشمولة في السنة', type: 'number', min: 0, max: 52 },
        { key: 'emergencyIncluded', label: 'طوارئ مشمولة', type: 'checkbox' },
        { key: 'meter', label: 'قراءة العداد عند التعاقد', type: 'number', min: 0 }
      ]
    },

    /* 1 — سوبر ماركت */
    supermarket: {
      id: 'supermarket', no: 1, name: 'سوبر ماركت', retail: { enabled: true }, returns: { windowDays: 14 },
      /* خطط النمو: كل خطة = شرط بيانات (metric) + فعل واحد ينفذها */
      growth: [
        { id: 'sm_lapsed', kind: 'sales', metric: 'lapsedCustomers', arg: 60, min: 1,
          title: '{n} عميل ما اشتروش من 60 يوم — كلّمهم',
          why: 'رجوع عميل قديم أرخص من جلب عميل جديد',
          action: 'واتساب', do: 'whatsapp',
          msg: 'أهلًا، إحنا في المحل وحشنا. عندنا عروض الأسبوع ده، تحب نبعتلك اللي يناسبك؟' },
        { id: 'sm_basket', kind: 'sales', metric: 'avgBasket', arg: 30, min: 1,
          title: 'متوسط الفاتورة {m} — ارفعه بعرض «3 بسعر 2» على الأكثر مبيعًا',
          why: 'العميل اللي داخل أصلًا أرخص واحد نزود منه',
          action: 'عرض', do: 'record', after: 'سجّل العرض وابدأه من الأكثر مبيعًا.' },
        { id: 'sm_thin', kind: 'profit', metric: 'thinMargin', arg: 15, min: 1,
          title: '{n} صنف هامشه أقل من 15٪ — راجع سعره أو استبدله',
          why: 'صنف هامشه ضعيف بياكل مكسب الرف كله',
          action: 'تسعير', do: 'record', after: 'عدّل السعر من شاشة المخزون.' },
        { id: 'sm_dead', kind: 'profit', metric: 'deadStock', arg: 45, min: 1,
          title: 'بضاعة راكدة بـ {m} — اعمل عليها تخفيض',
          why: 'فلوس نايمة على الرف ومش بتلف',
          action: 'عرض', do: 'record', after: 'حدد نسبة التخفيض قبل ما تعملها.' },
        { id: 'sm_return', kind: 'keep', metric: 'returnRate', arg: 30, min: 1,
          title: 'المرتجعات {p}٪ من الفواتير — راجع أسبابها',
          why: 'المرتجع المتكرر معناه مشكلة في صنف أو في وصف السعر',
          action: 'خطة', do: 'record' },
        { id: 'sm_dues', kind: 'keep', metric: 'dues', min: 1,
          title: 'على العملاء {m} — حصّل الأقدم الأول',
          why: 'مستحق قديم بيتحول خسارة',
          action: 'واتساب', do: 'whatsapp',
          msg: 'أهلًا، تذكير ودّي: فيه مبلغ متبقي على حسابك عندنا. تحب نبعتلك التفاصيل؟' }
      ],
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['طلب منزلي', 'طلب محل', 'طلب جملة'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },

    /* 2 — بقالة وكشك */
    kiosk: {
      id: 'kiosk', no: 2, name: 'بقالة وكشك', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['طلب صغير', 'طلب يومي'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },

    /* 3 — هايبر ماركت */
    hyper: {
      id: 'hyper', no: 3, name: 'هايبر ماركت', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['طلب كبير', 'طلب جملة'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },

    /* 4 — صيدلية */
    pharmacy_shop: {
      id: 'pharmacy_shop', no: 4, name: 'صيدلية', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['روشتة', 'بدون روشتة', 'مستحضرات تجميل'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'rxNo', label: 'رقم الروشتة', type: 'text' },
        { key: 'expiry', label: 'أقرب صلاحية مطلوبة', type: 'date' }
      ]
    },

    /* 5 — محل ملابس */
    clothes: {
      id: 'clothes', no: 5, name: 'محل ملابس', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['تيشيرت', 'بنطلون', 'قميص', 'جاكيت', 'فستان'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'size', label: 'المقاس', type: 'select', options: ['S', 'M', 'L', 'XL', 'XXL'] },
        { key: 'color', label: 'اللون', type: 'text' }
      ]
    },

    /* 6 — أحذية */
    shoes: {
      id: 'shoes', no: 6, name: 'أحذية', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['رياضي', 'كلاسيك', 'صندل', 'بوت'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'size', label: 'المقاس', type: 'select', options: ['39', '40', '41', '42', '43', '44', '45'] }
      ]
    },

    /* 7 — شنط وإكسسوار */
    bags: {
      id: 'bags', no: 7, name: 'شنط وإكسسوار', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['شنطة يد', 'شنطة ظهر', 'محفظة', 'حزام'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },

    /* 8 — عطور ومستحضرات تجميل */
    perfume: {
      id: 'perfume', no: 8, name: 'عطور ومستحضرات تجميل', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['عطر', 'كريم', 'مكياج', 'عناية بالشعر'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'size', label: 'الحجم', type: 'select', options: ['30 مل', '50 مل', '100 مل', '200 مل'] }
      ]
    },

    /* 9 — موبايلات */
    mobiles_shop: {
      id: 'mobiles_shop', no: 9, name: 'موبايلات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 12, from: 'تسليم', scope: 'ضمان الوكيل على الجهاز' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['جهاز جديد', 'جهاز مستعمل', 'إكسسوار', 'شاشة حماية'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'serial', label: 'IMEI / سيريال', type: 'text', required: true, unique: true }
      ]
    },

    /* 10 — كمبيوتر ولابتوب */
    computers: {
      id: 'computers', no: 10, name: 'كمبيوتر ولابتوب', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 12, from: 'تسليم', scope: 'ضمان الجهاز' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['لابتوب', 'كمبيوتر مكتبي', 'شاشة', 'طابعة', 'قطع غيار'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'serial', label: 'السيريال', type: 'text', required: true, unique: true },
        { key: 'specs', label: 'المواصفات', type: 'text' }
      ]
    },

    appliances: {
      id: 'appliances', no: 11, name: 'أجهزة كهربائية', retail: { enabled: true }, returns: { windowDays: 14 },
      reports: [{
        key: 'warranty_end', title: 'ضمانات بتنتهي خلال 30 يوم', source: 'jobs',
        columns: ['client', 'kind', 'serial', 'deliveryDate', 'warrantyMonths'],
        filters: { warrantyEndWithinDays: 30 },
        orderBy: { field: 'warrantyEnd', dir: 'asc' },
        alert: { field: 'warrantyEnd', withinDays: 30, label: 'الضمان قرب يخلص' },
        perm: 'none'
      }],
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 12, from: 'تسليم', scope: 'ضمان الوكيل' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الجهاز', type: 'select', options: ['غسالة', 'ثلاجة', 'تكييف', 'بوتاجاز', 'شاشة', 'ميكروويف'] },
        { key: 'serial', label: 'سيريال الجهاز', type: 'text', required: true, unique: true },
        { key: 'warrantyMonths', label: 'شهور الضمان', type: 'number', min: 0 },
        { key: 'install', label: 'تركيب مطلوب', type: 'checkbox' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    homeware: {
      id: 'homeware', no: 12, name: 'أدوات منزلية', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['أطقم مطبخ', 'أواني', 'أدوات تنظيف', 'بلاستيك وتخزين', 'مفارش'] },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'floor', label: 'الدور', type: 'select', options: ['دور أرضي', 'دور متكرر', 'بدون تركيب'] },
        { key: 'shipping', label: 'شحن مطلوب', type: 'checkbox' },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    sanitary: {
      id: 'sanitary', no: 13, name: 'أدوات صحية وسباكة', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 6, from: 'تسليم', scope: 'تركيب وتوصيلات' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['خلاط', 'سيفون', 'سخان', 'مواسير', 'أطقم حمام'] },
        { key: 'install', label: 'تركيب مطلوب', type: 'checkbox' },
        { key: 'plumber', label: 'الفني المسؤول', type: 'text' },
        { key: 'siteAddress', label: 'عنوان التركيب', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    building_mat: {
      id: 'building_mat', no: 14, name: 'مواد بناء', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع المادة', type: 'select', options: ['أسمنت', 'حديد', 'رمل', 'طوب', 'جبس', 'عزل'] },
        { key: 'measure', label: 'وحدة القياس', type: 'select', options: ['شيكارة', 'طن', 'متر مكعب', 'قطعة', 'متر طولي'] },
        { key: 'siteName', label: 'اسم الموقع', type: 'text' },
        { key: 'transport', label: 'نقل على المحل', type: 'checkbox' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    paints: {
      id: 'paints', no: 15, name: 'دهانات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الدهان', type: 'select', options: ['بلاستيك', 'زيت', 'لاكيه', 'معجون', 'أساس'] },
        { key: 'colorCode', label: 'كود اللون', type: 'text' },
        { key: 'liters', label: 'عدد اللترات', type: 'number', min: 0 },
        { key: 'tinted', label: 'تلوين في المحل', type: 'checkbox' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    electricals: {
      id: 'electricals', no: 16, name: 'كهربائيات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 12, from: 'تسليم', scope: 'ضمان التركيبات' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['أسلاك', 'مفاتيح', 'بريكر', 'لمبات', 'لوحات توزيع'] },
        { key: 'lengthMeters', label: 'الطول بالأمتار', type: 'number', min: 0 },
        { key: 'amperage', label: 'الأمبير', type: 'select', options: ['10A', '16A', '32A', '63A', 'بدون'] },
        { key: 'install', label: 'تركيب مطلوب', type: 'checkbox' },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    stationery: {
      id: 'stationery', no: 17, name: 'مكتبة وأدوات مدرسية', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['كتب', 'كراسات', 'أقلام', 'شنطة مدرسية', 'أدوات هندسة'] },
        { key: 'schoolName', label: 'اسم المدرسة', type: 'text' },
        { key: 'term', label: 'الترم', type: 'select', options: ['الترم الأول', 'الترم الثاني', 'ترم صيفي'] },
        { key: 'studentName', label: 'اسم الطالب', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    toys: {
      id: 'toys', no: 18, name: 'لعب أطفال', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع اللعبة', type: 'select', options: ['عرايس', 'سيارات', 'تعليمي', 'ألعاب خارجية', 'ألغاز'] },
        { key: 'ageRange', label: 'السن المناسب', type: 'select', options: ['0–3', '3–6', '6–9', '9+'] },
        { key: 'giftWrap', label: 'تغليف هدية', type: 'checkbox' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    gifts: {
      id: 'gifts', no: 19, name: 'هدايا وورد', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الهدية', type: 'select', options: ['بوكيه ورد', 'بوكس هدايا', 'بالونات', 'توزيعات'] },
        { key: 'occasion', label: 'المناسبة', type: 'select', options: ['زفاف','عيد ميلاد','تخرج','عزاء','بدون مناسبة'] },
        { key: 'cardText', label: 'نص الكارت', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'deliveryTime', label: 'وقت التسليم', type: 'select', options: ['صباحًا','ظهرًا','مساءً'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    opticians: {
      id: 'opticians', no: 20, name: 'نظارات', retail: { enabled: true }, returns: { windowDays: 14 },
      reports: [{
        key: 'prescriptions', title: 'وصفات النظارات', source: 'jobs',
        columns: ['client', 'kind', 'lensType', 'rSph', 'lSph', 'pd', 'opened'],
        orderBy: { field: 'opened', dir: 'desc' },
        perm: 'sensitive'
      }],
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 6, from: 'تسليم', scope: 'عدسات وإطار' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['نظارة طبية', 'نظارة شمسية', 'عدسات لاصقة', 'إطار'] },
        { key: 'lensType', label: 'نوع العدسة', type: 'select', options: ['عادي','فوتوكروميك','بلو لايت','متعدد البؤر'] },
        { key: 'rSph', label: 'العين اليمين (SPH)', type: 'text' },
        { key: 'lSph', label: 'العين الشمال (SPH)', type: 'text' },
        { key: 'pd', label: 'المسافة بين العينين (PD)', type: 'number', min: 0 },
        { key: 'frameSerial', label: 'سيريال الإطار', type: 'text' }
      ]
    },
    watches: {
      id: 'watches', no: 21, name: 'ساعات ومجوهرات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 24, from: 'تسليم', scope: 'ضمان الحركة والصناعة' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع القطعة', type: 'select', options: ['ساعة', 'خاتم', 'سلسلة', 'حلق', 'إسورة'] },
        { key: 'karat', label: 'العيار', type: 'select', options: ['18', '21', '24', 'بدون'] },
        { key: 'weightGrams', label: 'الوزن بالجرام', type: 'number', min: 0 },
        { key: 'serial', label: 'سيريال/رقم القطعة', type: 'text', unique: true },
        { key: 'certificate', label: 'رقم الشهادة', type: 'text' }
      ]
    },
    agri: {
      id: 'agri', no: 22, name: 'مستلزمات زراعية وبذور', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['بذور', 'أسمدة', 'مبيدات', 'أدوات ري', 'شتلات'] },
        { key: 'crop', label: 'المحصول', type: 'text' },
        { key: 'areaFeddan', label: 'المساحة بالفدان', type: 'number', min: 0 },
        { key: 'season', label: 'الموسم', type: 'select', options: ['شتوي', 'صيفي', 'نيلي'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    petfood: {
      id: 'petfood', no: 23, name: 'أغذية حيوانات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['أعلاف', 'معلبات', 'إضافات ومكملات', 'رمل ومستلزمات'] },
        { key: 'animal', label: 'نوع الحيوان', type: 'select', options: ['دواجن','مواشي','أسماك','قطط','كلاب'] },
        { key: 'weightKg', label: 'الوزن بالكيلو', type: 'number', min: 0 },
        { key: 'expiry', label: 'تاريخ الانتهاء', type: 'date' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    carparts: {
      id: 'carparts', no: 24, name: 'قطع غيار سيارات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 6, from: 'تسليم', scope: 'ضمان القطعة' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع القطعة', type: 'select', options: ['محرك', 'فرامل', 'كهرباء', 'بودي', 'زيوت وفلاتر'] },
        { key: 'carMake', label: 'ماركة السيارة', type: 'text' },
        { key: 'carModel', label: 'الموديل', type: 'text' },
        { key: 'year', label: 'سنة الصنع', type: 'number', min: 1950, max: 2100 },
        { key: 'chassisNo', label: 'رقم الشاسيه', type: 'text' },
        { key: 'origin', label: 'النوع', type: 'select', options: ['أصلي','بديل معتمد','استيراد'] }
      ]
    },
    bikeparts: {
      id: 'bikeparts', no: 25, name: 'قطع غيار موتوسيكلات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع القطعة', type: 'select', options: ['محرك', 'إطارات', 'كهرباء', 'زيوت وفلاتر', 'إكسسوار'] },
        { key: 'bikeModel', label: 'موديل الموتوسيكل', type: 'text' },
        { key: 'cc', label: 'السعة (CC)', type: 'number', min: 0 },
        { key: 'origin', label: 'النوع', type: 'select', options: ['أصلي','بديل معتمد','استيراد'] }
      ]
    },
    furniture: {
      id: 'furniture', no: 26, name: 'أثاث', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 12, from: 'تسليم', scope: 'ضمان التصنيع' },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الأثاث', type: 'select', options: ['غرف نوم', 'مجالس', 'مطابخ', 'مكاتب', 'كنب'] },
        { key: 'dimensions', label: 'المقاسات', type: 'text' },
        { key: 'assembly', label: 'تركيب مطلوب', type: 'checkbox' },
        { key: 'floor', label: 'الدور', type: 'select', options: ['دور أرضي', 'دور متكرر', 'بدون تركيب'] },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    carpets: {
      id: 'carpets', no: 27, name: 'سجاد ومفروشات', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['سجاد', 'موكيت', 'مفارش', 'بطانيات', 'وسائد'] },
        { key: 'sizeM2', label: 'المساحة بالمتر المربع', type: 'number', min: 0 },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    curtains: {
      id: 'curtains', no: 28, name: 'ستائر', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الستارة', type: 'select', options: ['قماش', 'رومي', 'شيش', 'معدن', 'بلاك أوت'] },
        { key: 'widthCm', label: 'العرض بالسنتيمتر', type: 'number', min: 0 },
        { key: 'heightCm', label: 'الطول بالسنتيمتر', type: 'number', min: 0 },
        { key: 'measureDate', label: 'تاريخ المقاس', type: 'date' },
        { key: 'install', label: 'تركيب مطلوب', type: 'checkbox' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    fabrics: {
      id: 'fabrics', no: 29, name: 'أقمشة', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع القماش', type: 'select', options: ['قطن', 'كتان', 'حرير', 'بوليستر', 'مخلوط'] },
        { key: 'meters', label: 'عدد الأمتار', type: 'number', min: 0 },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'rollNo', label: 'رقم التوب', type: 'text' }
      ]
    },
    sewing: {
      id: 'sewing', no: 30, name: 'مستلزمات خياطة', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الصنف', type: 'select', options: ['خيوط', 'أزرار', 'سحابات', 'إبر', 'مقصات وأدوات'] },
        { key: 'packUnit', label: 'وحدة البيع', type: 'select', options: ['لفة','دستة','قطعة','علبة'] },
        { key: 'color', label: 'اللون', type: 'text' },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    bakery: {
      id: 'bakery', no: 33, name: 'مخبز', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار خبز', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 3, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['عيش بلدي', 'فينو', 'كرواسون', 'تورتة', 'كيك', 'معجنات'] },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 },
        { key: 'pickupTime', label: 'وقت الاستلام', type: 'select', options: ['صباحًا', 'ظهرًا', 'مساءً'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    dental: {
      id: 'dental', no: 46, name: 'عيادة أسنان', clinic: { enabled: true },
      growth: [
        { id: 'dn_lapsed', kind: 'sales', metric: 'lapsedPatients', arg: 90, min: 1,
          title: '{n} مريض ماجوش من 90 يوم — كلمهم للفحص الدوري',
          why: 'الفحص الدوري بيجيب علاجات قبل ما المشكلة تكبر',
          action: 'واتساب', do: 'whatsapp',
          msg: 'أهلًا، فاتك موعد الفحص الدوري عندنا. تحب نحجزلك ميعاد الأسبوع ده؟' },
        { id: 'dn_idle', kind: 'sales', metric: 'idleProvider', arg: 14, min: 1,
          title: '{n} مقدم خدمة شغله قليل في أسبوعين — افتحلهم مواعيد',
          why: 'الميعاد الفاضي خسارة صافية',
          action: 'فتح مواعيد', do: 'record' },
        { id: 'dn_dues', kind: 'profit', metric: 'clinicDues', min: 1,
          title: 'مستحق على المرضى {m} — حصّله',
          why: 'الزيارات اللي اتقدمت فلوسها لسه بره',
          action: 'واتساب', do: 'whatsapp',
          msg: 'أهلًا، تذكير ودّي بخصوص مستحق الزيارة. تحب نبعتلك التفاصيل؟' },
        { id: 'dn_noshow', kind: 'profit', metric: 'noShow', arg: 60, min: 10,
          title: 'نسبة عدم الحضور {p}٪ — فعّل تأكيد قبل الميعاد',
          why: 'كل ميعاد فاضي بيساوي وقت دكتور متدفوع',
          action: 'تأكيد', do: 'record' },
        { id: 'dn_late', kind: 'keep', metric: 'lateAppts', min: 1,
          title: '{n} موعد عدّى ولسه محجوز — رتّبهم',
          why: 'مواعيد قديمة مفتوحة بتلخبط الطابور',
          action: 'رتّب', do: 'record' }
      ],
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'طبيب' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 150,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['كشف', 'حشو', 'خلع', 'تقويم', 'تنظيف', 'زراعة'] },
        { key: 'provider', label: 'الطبيب', type: 'text' },
        { key: 'durationMin', label: 'مدة الموعد (دقيقة)', type: 'number', min: 5 },
        { key: 'insuranceCompany', label: 'شركة التأمين', type: 'text' },
        { key: 'sharePct', label: 'نسبة التأمين %', type: 'number', min: 0, max: 100 },
        { key: 'appointmentAt', label: 'وقت الموعد', type: 'date' },
        { key: 'phone', label: 'موبايل المريض', type: 'text' }
      ]
    },
    restaurant: {
      id: 'restaurant', no: 31, name: 'مطعم', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['مندي', 'مشويات', 'وجبات سريعة', 'طواجن', 'مقبلات'] },
        { key: 'tableNo', label: 'رقم الترابيزة', type: 'text' },
        { key: 'guests', label: 'عدد الأفراد', type: 'number', min: 1 },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    cafe: {
      id: 'cafe', no: 32, name: 'كافيه', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['قهوة', 'مشروبات باردة', 'حلويات', 'ساندوتشات'] },
        { key: 'size', label: 'الحجم', type: 'select', options: ['صغير','وسط','كبير'] },
        { key: 'tableNo', label: 'رقم الترابيزة', type: 'text' }
      ]
    },
    sweets: {
      id: 'sweets', no: 34, name: 'حلويات', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['تورتة', 'بسكوت', 'شرقية', 'غربية', 'كيك'] },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 },
        { key: 'occasion', label: 'المناسبة', type: 'select', options: ['عيد ميلاد','زفاف','بدون'] },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    butcher: {
      id: 'butcher', no: 35, name: 'جزارة', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع القطع', type: 'select', options: ['لحمة بلدي', 'فرمة', 'كندوز', 'ضاني', 'مفروم دجاج'] },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 },
        { key: 'cutType', label: 'طريقة التقطيع', type: 'select', options: ['مكعبات','شرائح','مفروم','بالعظم'] }
      ]
    },
    poultry: {
      id: 'poultry', no: 36, name: 'دواجن', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['فراخ بيضاء', 'فراخ بلدي', 'بط', 'حمام', 'رومي'] },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 },
        { key: 'cleaned', label: 'منظف وجاهز', type: 'checkbox' }
      ]
    },
    fish: {
      id: 'fish', no: 37, name: 'أسماك', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع السمك', type: 'select', options: ['بلطي', 'بوري', 'جمبري', 'سالمون', 'سبيط'] },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 },
        { key: 'cleaning', label: 'تنظيف وتقطيع', type: 'checkbox' },
        { key: 'origin', label: 'المصدر', type: 'select', options: ['بحري','مزارع','مستورد'] }
      ]
    },
    produce: {
      id: 'produce', no: 38, name: 'خضار وفاكهة', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'النوع', type: 'select', options: ['خضار', 'فاكهة', 'ورقيات', 'بقوليات'] },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 },
        { key: 'origin', label: 'المصدر', type: 'select', options: ['محلي','مستورد'] },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },
    juice: {
      id: 'juice', no: 39, name: 'عصائر', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع المشروب', type: 'select', options: ['عصير طازة', 'سموذي', 'ميلك شيك', 'كوكتيل'] },
        { key: 'size', label: 'الحجم', type: 'select', options: ['وسط','كبير','إبريق'] },
        { key: 'sugar', label: 'السكر', type: 'select', options: ['عادي','قليل','بدون'] }
      ]
    },
    icecream: {
      id: 'icecream', no: 40, name: 'آيس كريم', retail: { enabled: true }, returns: { windowDays: 14 }, food: { enabled: true },
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['كوب', 'كونو', 'تورتة آيس', 'ميلك شيك'] },
        { key: 'flavor', label: 'النكهة', type: 'text' },
        { key: 'size', label: 'الحجم', type: 'select', options: ['صغير','وسط','كبير'] }
      ]
    },
    clinic_single: {
      id: 'clinic_single', no: 41, name: 'عيادة فردية', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 200,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الزيارة', type: 'select', options: ['كشف', 'إعادة', 'استشارة'] },
        { key: 'provider', label: 'الطبيب', type: 'text' },
        { key: 'durationMin', label: 'مدة الموعد (دقيقة)', type: 'number', min: 5 },
        { key: 'insuranceCompany', label: 'شركة التأمين', type: 'text' },
        { key: 'sharePct', label: 'نسبة التأمين %', type: 'number', min: 0, max: 100 }
      ]
    },
    medcenter: {
      id: 'medcenter', no: 42, name: 'مركز طبي متعدد التخصصات', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 250,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'التخصص', type: 'select', options: ['باطنة', 'أطفال', 'عظام', 'جلدية', 'أنف وأذن'] },
        { key: 'provider', label: 'الطبيب', type: 'text' },
        { key: 'durationMin', label: 'مدة الموعد (دقيقة)', type: 'number', min: 5 },
        { key: 'insuranceCompany', label: 'شركة التأمين', type: 'text' },
        { key: 'sharePct', label: 'نسبة التأمين %', type: 'number', min: 0, max: 100 }
      ]
    },
    hospital: {
      id: 'hospital', no: 43, name: 'مستشفى', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['دخول', 'عملية', 'طوارئ', 'عيادة خارجية'] },
        { key: 'department', label: 'القسم', type: 'text' },
        { key: 'provider', label: 'الطبيب المسؤول', type: 'text' },
        { key: 'insuranceCompany', label: 'شركة التأمين', type: 'text' },
        { key: 'sharePct', label: 'نسبة التأمين %', type: 'number', min: 0, max: 100 }
      ]
    },
    lab: {
      id: 'lab', no: 44, name: 'معمل تحاليل', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع التحليل', type: 'select', options: ['تحليل دم', 'تحليل بول', 'هرمونات', 'مزارع'] },
        { key: 'sampleType', label: 'نوع العينة', type: 'select', options: ['دم','بول','مسحة','أخرى'] },
        { key: 'provider', label: 'المسؤول', type: 'text' },
        { key: 'insuranceCompany', label: 'شركة التأمين', type: 'text' },
        { key: 'sharePct', label: 'نسبة التأمين %', type: 'number', min: 0, max: 100 }
      ]
    },
    radiology: {
      id: 'radiology', no: 45, name: 'مركز أشعة', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الأشعة', type: 'select', options: ['أشعة عادية', 'مقطعية', 'رنين', 'سونار', 'بانوراما'] },
        { key: 'bodyPart', label: 'منطقة التصوير', type: 'text' },
        { key: 'provider', label: 'فني الأشعة', type: 'text' },
        { key: 'insuranceCompany', label: 'شركة التأمين', type: 'text' },
        { key: 'sharePct', label: 'نسبة التأمين %', type: 'number', min: 0, max: 100 }
      ]
    },
    optometry: {
      id: 'optometry', no: 47, name: 'بصريات', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 100,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['قياس نظر', 'نظارة طبية', 'عدسات لاصقة', 'إصلاح'] },
        { key: 'provider', label: 'أخصائي البصريات', type: 'text' },
        { key: 'rSph', label: 'العين اليمين (SPH)', type: 'text' },
        { key: 'lSph', label: 'العين الشمال (SPH)', type: 'text' },
        { key: 'pd', label: 'المسافة بين العينين (PD)', type: 'number', min: 0 }
      ]
    },
    physio: {
      id: 'physio', no: 48, name: 'علاج طبيعي', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 150,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الجلسة', type: 'select', options: ['تأهيل', 'جلسة علاج', 'مساج طبي', 'تقييم'] },
        { key: 'provider', label: 'أخصائي العلاج', type: 'text' },
        { key: 'sessionsCount', label: 'عدد الجلسات المقررة', type: 'number', min: 1 },
        { key: 'durationMin', label: 'مدة الجلسة (دقيقة)', type: 'number', min: 5 }
      ]
    },
    clinical_pharmacy: {
      id: 'clinical_pharmacy', no: 49, name: 'صيدلية إكلينيكية', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['صرف وصفة', 'استشارة دواء', 'بدائل دواء', 'متابعة'] },
        { key: 'rxRef', label: 'رقم الوصفة', type: 'text' },
        { key: 'provider', label: 'الصيدلي', type: 'text' }
      ]
    },
    vet: {
      id: 'vet', no: 50, name: 'عيادة بيطرية', clinic: { enabled: true },
      terms: { job: 'زيارة', jobPlural: 'زيارات', client: 'مريض', worker: 'مقدم الخدمة' },
      stages: ['موعد', 'كشف', 'علاج', 'متحصّل'],
      gates: { 'علاج': { requires: 'priceApproved', msg: 'الخطة والفاتورة لازم تتعتمد قبل العلاج' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'noshow', label: 'لم يحضر', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 120,
      whType: 'خدمة',
      alerts: { lateAfterDays: 0, warrantyDaysBefore: 0 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['كشف', 'تطعيم', 'عملية', 'تحليل'] },
        { key: 'animalType', label: 'نوع الحيوان', type: 'select', options: ['قطط','كلاب','طيور','مواشي','أخرى'] },
        { key: 'provider', label: 'الطبيب البيطري', type: 'text' },
        { key: 'durationMin', label: 'مدة الموعد (دقيقة)', type: 'number', min: 5 }
      ]
    },
    carshop: {
      id: 'carshop', no: 51, name: 'ورشة سيارات', 
      growth: [
        { id: 'cs_lapsed', kind: 'sales', metric: 'lapsedCustomers', arg: 90, min: 1,
          title: '{n} عميل ما جاش من 90 يوم — كلمه للصيانة الدورية',
          why: 'صيانة دورية أرخص من إصلاح كبير',
          action: 'واتساب', do: 'whatsapp',
          msg: 'أهلًا، موعد الصيانة الدورية لعربيتك قرّب. تحب نحجزلك ميعاد؟' },
        { id: 'cs_basket', kind: 'sales', metric: 'avgBasket', arg: 30, min: 1,
          title: 'متوسط الشغلة {m} — اعرض فحص مجاني مع كل صيانة',
          why: 'الفحص بيكشف شغل زيادة من غير ما تحتاج عميل جديد',
          action: 'عرض', do: 'record' },
        { id: 'cs_thin', kind: 'profit', metric: 'thinMargin', arg: 20, min: 1,
          title: '{n} بند هامشه أقل من 20٪ — راجع سعره',
          why: 'بنود الهامش الضعيف بتاكل مكسب الشغل كله',
          action: 'تسعير', do: 'record' },
        { id: 'cs_dead', kind: 'profit', metric: 'deadStock', arg: 60, min: 1,
          title: 'قطع غيار راكدة بـ {m} — حرّكها أو رجّعها للمورد',
          why: 'رأس مال واقف على الرف',
          action: 'طلب شراء', do: 'record' },
        { id: 'cs_dues', kind: 'keep', metric: 'dues', min: 1,
          title: 'على العملاء {m} — حصّل الأقدم',
          why: 'شغل اتعمل وفلوسه لسه بره',
          action: 'واتساب', do: 'whatsapp',
          msg: 'أهلًا، تذكير ودّي بخصوص مستحق الشغلة. تحب نبعتلك التفاصيل؟' }
      ],
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'فني' },
      stages: ['استلام', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الشغلة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار قطعة', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['labor','parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 3, from: 'تسليم', scope: 'ضمان المصنعية' },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع العمل', type: 'select', options: ['ميكانيكا', 'كهرباء سيارات', 'سمكرة', 'صيانة دورية', 'تكييف'] },
        { key: 'plate', label: 'رقم اللوحة', type: 'text', required: true },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'km', label: 'قراءة العداد', type: 'number', min: 0 },
        { key: 'complaint', label: 'شكوى العميل', type: 'text' }
      ]
    },
    bikeshop: {
      id: 'bikeshop', no: 52, name: 'ورشة موتوسيكلات', 
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'فني' },
      stages: ['استلام', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الشغلة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار قطعة', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['labor','parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 2, from: 'تسليم', scope: 'ضمان المصنعية' },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع العمل', type: 'select', options: ['ميكانيكا', 'كهرباء', 'إطارات', 'صيانة دورية'] },
        { key: 'plate', label: 'رقم اللوحة', type: 'text' },
        { key: 'model', label: 'الموديل', type: 'text' },
        { key: 'cc', label: 'السعة (CC)', type: 'number', min: 0 }
      ]
    },
    phone_repair: {
      id: 'phone_repair', no: 53, name: 'صيانة موبايلات', 
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'فني' },
      stages: ['استلام', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الشغلة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار قطعة', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['labor','parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 1, from: 'تسليم', scope: 'ضمان الإصلاح' },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع العطل', type: 'select', options: ['شاشة', 'بطارية', 'بورد', 'سوفت وير', 'مدخل شحن'] },
        { key: 'deviceModel', label: 'موديل الجهاز', type: 'text' },
        { key: 'serial', label: 'IMEI/سيريال', type: 'text', unique: true },
        { key: 'fault', label: 'وصف العطل', type: 'text' }
      ]
    },
    laundry: {
      id: 'laundry', no: 61, name: 'مغسلة وتنظيف',
      service: { enabled: true, pieces: true,
        liability: { multiplier: 2, maxCap: 500, approveAbove: 300 },
        storage: { freeDays: 3, perDay: 10, disposeAfter: 30 } },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'فني' },
      stages: ['استلام', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الشغلة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار قطعة', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['labor','parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['غسيل', 'كي', 'تنظيف جاف', 'سجاد', 'ستائر'] },
        { key: 'piecesCount', label: 'عدد القطع', type: 'number', min: 1 },
        { key: 'condition', label: 'حالة القطع وقت الاستلام', type: 'select', options: ['سليم','بقعة قديمة','ممزق','مبهت'] },
        { key: 'express', label: 'خدمة سريعة', type: 'checkbox' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    salon: {
      id: 'salon', no: 62, name: 'كوافير وصالون', 
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'فني' },
      stages: ['استلام', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الشغلة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار قطعة', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['labor','parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['قص', 'صبغة', 'علاج شعر', 'مكياج', 'عناية'] },
        { key: 'stylist', label: 'المسؤول', type: 'text' },
        { key: 'durationMin', label: 'المدة (دقيقة)', type: 'number', min: 15 },
        { key: 'phone', label: 'موبايل العميل', type: 'text' }
      ]
    },
    gym: {
      id: 'gym', no: 63, name: 'جيم', 
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'فني' },
      stages: ['استلام', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الشغلة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار قطعة', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['accrual'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      accrual: { monthsField: 'months', feeField: 'monthlyFee', startField: 'startDate' },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الاشتراك', type: 'select', options: ['شهري', 'ربع سنوي', 'نصف سنوي', 'سنوي'] },
        { key: 'months', label: 'عدد الشهور', type: 'number', min: 1 },
        { key: 'monthlyFee', label: 'قيمة الشهر', type: 'number', min: 0 },
        { key: 'startDate', label: 'تاريخ البداية', type: 'date' },
        { key: 'coach', label: 'المدرب', type: 'text' }
      ]
    },
    spa: {
      id: 'spa', no: 64, name: 'سبا ومساج', 
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'فني' },
      stages: ['استلام', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الشغلة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار قطعة', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['labor'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الجلسة', type: 'select', options: ['مساج استرخائي', 'مساج علاجي', 'سبا', 'عناية بالبشرة'] },
        { key: 'therapist', label: 'المعالج', type: 'text' },
        { key: 'durationMin', label: 'المدة (دقيقة)', type: 'number', min: 15 },
        { key: 'room', label: 'الغرفة', type: 'text' }
      ]
    },
    nursery: {
      id: 'nursery', no: 65, name: 'حضانة', school: { enabled: true }, ops: { attendance: true },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['accrual'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الاشتراك', type: 'select', options: ['يوم كامل', 'نصف يوم', 'ساعات إضافية'] },
        { key: 'months', label: 'عدد الشهور', type: 'number', min: 1 },
        { key: 'monthlyFee', label: 'قيمة الشهر', type: 'number', min: 0 },
        { key: 'startDate', label: 'تاريخ البداية', type: 'date' },
        { key: 'guardian', label: 'ولي الأمر', type: 'text' }
      ]
    },
    learning_center: {
      id: 'learning_center', no: 66, name: 'سنتر تعليمي ودروس', school: { enabled: true }, ops: { attendance: true },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['qty'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الحصة', type: 'select', options: ['مجموعة', 'فردي', 'مراجعة'] },
        { key: 'subject', label: 'المادة', type: 'text' },
        { key: 'sessionsCount', label: 'عدد الحصص', type: 'number', min: 1 },
        { key: 'startDate', label: 'تاريخ البداية', type: 'date' },
        { key: 'teacher', label: 'المدرس', type: 'text' }
      ]
    },
    translation_office: {
      id: 'translation_office', no: 67, name: 'مكتب ترجمة وطباعة',
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['qty'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['ترجمة', 'طباعة', 'تصوير', 'تجليد'] },
        { key: 'pages', label: 'عدد الصفحات', type: 'number', min: 1 },
        { key: 'langFrom', label: 'من لغة', type: 'text' },
        { key: 'langTo', label: 'إلى لغة', type: 'text' }
      ]
    },
    shipping: {
      id: 'shipping', no: 68, name: 'شحن وتوصيل', school: { enabled: true }, ops: { shipments: true },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['transport'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الشحنة', type: 'select', options: ['محلي', 'محافظات', 'دولي', 'دفع عند التسليم'] },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 },
        { key: 'ratePerKg', label: 'سعر الكيلو', type: 'number', min: 0 },
        { key: 'cod', label: 'دفع عند التسليم', type: 'number', min: 0 },
        { key: 'to', label: 'عنوان التسليم', type: 'text' }
      ]
    },
    car_rental: {
      id: 'car_rental', no: 69, name: 'تأجير سيارات', rental: { enabled: true },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['days','transport'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع التأجير', type: 'select', options: ['يومي', 'أسبوعي', 'شهري'] },
        { key: 'days', label: 'عدد الأيام', type: 'number', min: 1 },
        { key: 'dayRate', label: 'سعر اليوم', type: 'number', min: 0 },
        { key: 'plate', label: 'رقم اللوحة', type: 'text' },
        { key: 'deposit', label: 'تأمين', type: 'number', min: 0 }
      ]
    },
    hotel: {
      id: 'hotel', no: 71, name: 'فندق وشقق مفروشة', rental: { enabled: true },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['days'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الإقامة', type: 'select', options: ['ليلة', 'أسبوع', 'شهر'] },
        { key: 'days', label: 'عدد الليالي', type: 'number', min: 1 },
        { key: 'dayRate', label: 'سعر الليلة', type: 'number', min: 0 },
        { key: 'room', label: 'رقم الوحدة', type: 'text' },
        { key: 'guests', label: 'عدد الأفراد', type: 'number', min: 1 }
      ]
    },
    hall: {
      id: 'hall', no: 72, name: 'قاعة أفراح',
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['days','transport'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع المناسبة', type: 'select', options: ['زفاف', 'خطوبة', 'مؤتمر', 'عزاء'] },
        { key: 'guests', label: 'عدد الضيوف', type: 'number', min: 1 },
        { key: 'days', label: 'عدد الأيام', type: 'number', min: 1 },
        { key: 'dayRate', label: 'سعر اليوم', type: 'number', min: 0 },
        { key: 'deposit', label: 'تأمين الحجز', type: 'number', min: 0 }
      ]
    },
    realestate: {
      id: 'realestate', no: 73, name: 'مكتب عقارات', ops: { listings: true },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['qty'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع العرض', type: 'select', options: ['بيع', 'إيجار', 'إدارة أملاك'] },
        { key: 'areaM2', label: 'المساحة (م²)', type: 'number', min: 0 },
        { key: 'commissionPct', label: 'نسبة العمولة %', type: 'number', min: 0, max: 100 },
        { key: 'owner', label: 'المالك', type: 'text' }
      ]
    },
    travel_agency: {
      id: 'travel_agency', no: 74, name: 'شركة سياحة',
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['qty','transport'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['برنامج', 'طيران', 'فنادق', 'تأشيرة'] },
        { key: 'destination', label: 'الوجهة', type: 'text' },
        { key: 'guests', label: 'عدد المسافرين', type: 'number', min: 1 },
        { key: 'travelDate', label: 'تاريخ السفر', type: 'date' }
      ]
    },
    online_store: {
      id: 'online_store', no: 75, name: 'متجر أونلاين', retail: { enabled: true }, returns: { windowDays: 14 },
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts','transport'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['طلب أونلاين', 'استبدال', 'استرجاع'] },
        { key: 'orderRef', label: 'رقم الطلب', type: 'text' },
        { key: 'shipping', label: 'مصاريف الشحن', type: 'number', min: 0 },
        { key: 'to', label: 'عنوان التسليم', type: 'text' }
      ]
    },
    marketing: {
      id: 'marketing', no: 76, name: 'وكالة تسويق',
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['accrual'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['حملة', 'إدارة صفحات', 'إعلانات', 'تصميم'] },
        { key: 'months', label: 'عدد الشهور', type: 'number', min: 1 },
        { key: 'monthlyFee', label: 'قيمة الشهر', type: 'number', min: 0 },
        { key: 'channel', label: 'القناة', type: 'text' }
      ]
    },
    accounting: {
      id: 'accounting', no: 77, name: 'مكتب محاسبة',
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['accrual'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الخدمة', type: 'select', options: ['إقرار ضريبي', 'مراجعة', 'مسك دفاتر', 'تأسيس شركة'] },
        { key: 'period', label: 'الفترة', type: 'text' },
        { key: 'months', label: 'عدد الشهور', type: 'number', min: 1 },
        { key: 'monthlyFee', label: 'قيمة الشهر', type: 'number', min: 0 }
      ]
    },
    import_export: {
      id: 'import_export', no: 78, name: 'شركة استيراد وتصدير',
      terms: { job: 'شغلة', jobPlural: 'شغلات', client: 'عميل', worker: 'موظف' },
      stages: ['طلب', 'تنفيذ', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'المستند لازم يتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts','transport'], stock: true, points: false, qtyExecuted: false },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 2, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع العملية', type: 'select', options: ['استيراد', 'تصدير', 'تخليص جمركي'] },
        { key: 'containerNo', label: 'رقم الحاوية', type: 'text' },
        { key: 'originCountry', label: 'بلد المنشأ', type: 'text' },
        { key: 'weightKg', label: 'الوزن (كجم)', type: 'number', min: 0 }
      ]
    },
    /* 63 — بقالة وسوبر ماركت: بضاعة بتتبيع بالكمية، تكلفتها من سعر الشراء */
    grocery: {
      id: 'grocery', no: 90, name: 'بقالة وسوبر ماركت',
      terms: { job: 'فاتورة', jobPlural: 'فواتير', client: 'عميل', worker: 'كاشير' },
      stages: ['طلب', 'تحضير', 'تسليم', 'متحصّل'],
      gates: { 'تسليم': { requires: 'priceApproved', msg: 'الفاتورة لازم تتعتمد قبل التسليم' } },
      sideStates: [{ key: 'cancel', label: 'ملغي', returnsTo: 'same' }, { key: 'wait_item', label: 'انتظار صنف', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 1, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      visitFee: 0,
      whType: 'توريد',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 3 },
      fields: [
        { key: 'kind', label: 'نوع الطلب', type: 'select', options: ['طلب منزلي', 'طلب محل', 'طلب جملة'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'deliveryDate', label: 'تاريخ التسليم', type: 'date' }
      ]
    },

    /* 64 — صيانة دورية باشتراك: خدمة متكررة، الفاتورة شهرية */
    subscription: {
      id: 'subscription', no: 91, name: 'صيانة دورية باشتراك',
      terms: { job: 'اشتراك', jobPlural: 'اشتراكات', client: 'عميل', worker: 'فني صيانة' },
      stages: ['تعاقد', 'زيارة أولى', 'صيانة دورية', 'تجديد', 'مقفول'],
      gates: {
        'زيارة أولى': { requires: 'priceApproved', msg: 'سعر الاشتراك لازم يتعتمد قبل أول زيارة' },
        'تجديد': { requires: 'proofComplete', msg: 'تجديد الاشتراك محتاج إثبات الزيارات' }
      },
      sideStates: [{ key: 'hold', label: 'إيقاف مؤقت', returnsTo: 'same' }, { key: 'cancel', label: 'إلغاء', returnsTo: 'same' }],
      billing: { basis: 'composite', composite: ['subscription', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 10, outwork: false, hoursPerStage: true,
        costInputs: [{ key: 'visitCost', label: 'تكلفة الزيارة' }, { key: 'consumables', label: 'قطع مستهلكة' }] },
      warranty: { months: 12, from: 'تجديد', scope: 'الأجهزة المشمولة' },
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 5, warrantyDaysBefore: 30 },
      fields: [
        { key: 'kind', label: 'نوع الاشتراك', type: 'select', options: ['منزلي شهري', 'منزلي سنوي', 'تجاري شهري'] },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'months', label: 'عدد الشهور', type: 'number', required: true, min: 1, max: 24 },
        { key: 'monthlyFee', label: 'قيمة الشهر', type: 'number', required: true, min: 1 },
        { key: 'startDate', label: 'بداية الاشتراك', type: 'date' },
        { key: 'visitsPerMonth', label: 'زيارات في الشهر', type: 'number', min: 1, max: 4 }
      ]
    },

    /* 70 — تأجير معدات: أصل بيخرج ويرجع، وقت بيتحاسب، وتأمين بيتحجز ويترد */
    rental: {
      id: 'rental', no: 70, name: 'تأجير معدات',
      terms: { job: 'إيجار', jobPlural: 'إيجارات', client: 'عميل', worker: 'فني معدات' },
      stages: ['طلب', 'معاينة وتحديد معدة', 'اعتماد سعر', 'تجهيز', 'خروج من المخزن', 'عند العميل', 'رجوع', 'فحص حالة', 'تسوية تأمين', 'مقفول'],
      gates: {
        'خروج من المخزن': { requires: 'assetOut', msg: 'الخروج محتاج تأمين محصّل وصورة حالة المعدة وسيريال متسجل' },
        'فحص حالة': { requires: 'testsPassed', msg: 'فحص حالة المعدة لازم يتسجل قبل التسوية' },
        'مقفول': { requires: 'depositSettled', msg: 'الإغلاق محتاج تسوية التأمين (رد كامل أو خصم تلف)' }
      },
      sideStates: [
        { key: 'wait_asset', label: 'انتظار معدة ترجع', returnsTo: 'same' },
        { key: 'extend', label: 'تمديد مدة', returnsTo: 'same' },
        { key: 'cancel_before_out', label: 'إلغاء قبل الخروج', returnsTo: 'same' },
        { key: 'damage', label: 'تلف عند الرجوع', returnsTo: 'same' },
        { key: 'partial_back', label: 'رجوع جزئي', returnsTo: 'same' }
      ],
      billing: { basis: 'composite', composite: ['days', 'transport', 'damage'] },
      cost: { material: false, wastePct: 0, consumablesPctOfLabor: 0, outwork: true, hoursPerStage: false,
        costInputs: [{ key: 'dayCost', label: 'تكلفة/إهلاك اليوم' }, { key: 'maintenance', label: 'صيانة بعد الرجوع' }, { key: 'transportCost', label: 'نقل خارجي' }] },
      rental: { daysField: 'days', dayRateField: 'dayRate', extendApprovalAfter: 7, transportFee: 200, depositDefault: 1000, replaceWithinHours: 24 },
      obligation: 'لو المعدة عطلت عند العميل: استبدال خلال 24 ساعة',
      visitFee: 0,
      whType: 'خدمة',
      alerts: { lateAfterDays: 1, warrantyDaysBefore: 3 },
      tests: [{ key: 'condition', name: 'فحص حالة المعدة', unit: 'حالة', passMin: 1 }],
      fields: [
        { key: 'kind', label: 'نوع المعدة', type: 'select', options: ['مولد 5 ك.ف.أ', 'مولد 10 ك.ف.أ', 'سقالة', 'سقالة متحركة', 'هزاز خرسانة'] },
        { key: 'serial', label: 'سيريال المعدة', type: 'text', required: true, unique: true },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'outDate', label: 'تاريخ الخروج', type: 'date', required: true },
        { key: 'backDate', label: 'تاريخ الرجوع المتوقع', type: 'date', required: true },
        { key: 'dayRate', label: 'سعر اليوم', type: 'number', required: true, min: 1 },
        { key: 'accessories', label: 'إكسسوارات خارجة', type: 'multiselect', options: ['كابل', 'وصلة أرضي', 'طقم سقالة', 'خوذة', 'خرطوم'] },
        { key: 'damaged', label: 'فيه تلف عند الرجوع', type: 'checkbox' },
        { key: 'damageDesc', label: 'وصف التلف', type: 'text', showIf: { key: 'damaged', equals: '1' }, required: false },
        { key: 'damageValue', label: 'قيمة التلف', type: 'number', showIf: { key: 'damaged', equals: '1' }, min: 0 }
      ]
    },

    /* 79 — تأجير وتعبئة أسطوانات غاز: النوع الغريب (حالة انتظار، حقول شرطية وتاريخ، فوترة مركبة) */
    gas: {
      id: 'gas', no: 79, name: 'تأجير وتعبئة أسطوانات غاز',
      terms: { job: 'طلب أسطوانة', jobPlural: 'طلبات الأسطوانات', client: 'عميل', worker: 'عامل تعبئة' },
      stages: ['طلب', 'استلام أسطوانة', 'تعبئة', 'تسليم', 'تحصيل'],
      gates: {
        'تعبئة': { requires: 'priceApproved', msg: 'السعر لازم يتعتمد قبل التعبئة' },
        'تسليم': { requires: 'testsPassed', msg: 'فحص التسريب لازم يعدّي قبل التسليم' }
      },
      sideStates: [
        { key: 'wait_part', label: 'انتظار قطعة', returnsTo: 'same' },
        { key: 'cancel', label: 'ملغي', returnsTo: 'same' },
        { key: 'back', label: 'رجوع لمرحلة فاتت', returnsTo: 'prev' },
        { key: 'reopen', label: 'إعادة فتح بعد التسليم', returnsTo: 'تسليم' }
      ],
      billing: { basis: 'composite', composite: ['visit', 'parts'], stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 0, outwork: false, hoursPerStage: false },
      warranty: { months: 1, from: 'تسليم', scope: 'سلامة الأسطوانة والصمام' },
      visitFee: 60,
      whType: 'خدمة',
      alerts: { lateAfterDays: 3, warrantyDaysBefore: 10 },
      tests: [{ key: 'leak', name: 'فحص التسريب', unit: 'بار', passMax: 0 }],
      fields: [
        { key: 'kind', label: 'نوع الأسطوانة', type: 'select', options: ['منزلية 12 كجم', 'تجارية 25 كجم', 'صناعية 50 كجم'] },
        { key: 'serial', label: 'رقم الأسطوانة', type: 'text', required: true, unique: true },
        { key: 'phone', label: 'موبايل العميل', type: 'text' },
        { key: 'installDate', label: 'تاريخ التسليم المتوقع', type: 'date' },
        { key: 'withContract', label: 'عقد إيجار سنوي', type: 'checkbox' },
        { key: 'contractMonths', label: 'مدة العقد (شهور)', type: 'number', showIf: { key: 'withContract', equals: '1' }, min: 1, max: 36 },
        { key: 'deposit', label: 'تأمين الأسطوانة', type: 'computed', formula: 'withContract ? 250 : 0' }
      ]
    },

    /* 62 — أجهزة */
    devices: {
      id: 'devices', no: 54, name: 'أجهزة وإلكترونيات',
      terms: { job: 'طلب صيانة', jobPlural: 'طلبات صيانة', client: 'عميل', worker: 'فني أجهزة' },
      stages: ['استلام', 'فحص وتقرير', 'عرض سعر', 'إصلاح', 'اختبار', 'تسليم', 'متحصّل'],
      gates: {
        'إصلاح': { requires: 'priceApproved', msg: 'عرض السعر لازم يتعتمد قبل الإصلاح' },
        'تسليم': { requires: 'testsPassed', msg: 'اختبار التشغيل لازم يعدّي قبل التسليم' }
      },
      billing: { basis: 'labor+parts', stock: true, points: false, qtyExecuted: false },
      cost: { material: true, wastePct: 0, consumablesPctOfLabor: 5, outwork: true, hoursPerStage: true,
        costInputs: [{ key: 'outwork', label: 'ورشة خارجية / مقاول باطن' }] },
      warranty: { months: 3, from: 'تسليم', scope: 'إصلاح وقطع مستبدلة' },
      visitFee: 100,
      whType: 'خدمة',
      alerts: { lateAfterDays: 7, warrantyDaysBefore: 30 },
      tests: [{ key: 'power', name: 'اختبار تشغيل', unit: 'دقيقة', passMin: 10 }],
      fields: [
        { key: 'kind', label: 'نوع الجهاز', type: 'select', options: ['غسالة', 'ثلاجة', 'بوتاجاز', 'ميكروويف', 'تكييف متنقل', 'شاشة', 'لابتوب'] },
        { key: 'serial', label: 'السيريال / الموديل', type: 'text' },
        { key: 'fault', label: 'العطل حسب العميل', type: 'text' }
      ]
    },
  };

  /* بوابات الانتقال: دالة واحدة بتقرأ التعريف وتقول مسموح ولا لأ */
  function canMove(def, job, toStage, ctx) {
    var g = (def.gates || {})[toStage];
    if (!g) return { ok: true };
    var c = ctx || {};
    if (g.requires === 'priceApproved' && !job.approved) return { ok: false, msg: g.msg };
    if (g.requires === 'testsPassed' && !(c.testsPassed || false)) return { ok: false, msg: g.msg };
    if (g.requires === 'extrasApproved' && (c.extrasPending || 0) > 0) return { ok: false, msg: g.msg };
    if (g.requires === 'proofComplete' && !(c.proofComplete || false)) return { ok: false, msg: g.msg };
    if (g.requires === 'boqExecuted' && !(c.execValue > 0)) return { ok: false, msg: g.msg };
    if (g.requires === 'assetOut' && !(c.assetOut || false)) return { ok: false, msg: g.msg };
    if (g.requires === 'depositSettled' && !(c.depositSettled || false)) return { ok: false, msg: g.msg };
    return { ok: true };
  }

  /* اختبار معرّف في التعريف: بيتقارن بحد النجاح (أقل/أكبر) — مش أي اختبار مسجل = عدّى */
  function testPassed(def, job, tdef) {
    var rec = ((job && job.tests) || []).filter(function (x) { return x.name === tdef.name || x.key === tdef.key; })[0];
    if (!rec) return false;
    var v = Number(rec.value);
    if (!isFinite(v)) return false;
    if (tdef.passMin != null && !(v >= tdef.passMin)) return false;
    if (tdef.passMax != null && !(v <= tdef.passMax)) return false;
    return true;
  }
  function testsPassed(def, job) {
    var list = (def && def.tests) || [];
    if (!list.length) return true;                    /* النوع مش معرّف له اختبارات */
    return list.every(function (t) { return testPassed(def, job, t); });
  }

  /* ===== فحص التعريف وقت التحميل: التعريف الغلط بيترفض برسالة واضحة، مش سلوك غريب في الشاشة ===== */
  var REQ = { priceApproved: 1, testsPassed: 1, extrasApproved: 1, proofComplete: 1, boqExecuted: 1, assetOut: 1, depositSettled: 1 };
  var FIELD_TYPES = { text: 1, number: 1, select: 1, date: 1, multiselect: 1, checkbox: 1, computed: 1, points: 1 };
  var WH_DEFAULTS = { 'خدمة': 1, 'توريد': 1, 'مقاولات': 1 };

  function validate(def, key) {
    var e = [], w = [];
    if (!def || typeof def !== 'object') return { ok: false, errors: ['التعريف مش كائن بيانات'], warnings: [] };
    if (!def.id) e.push('مفيش معرّف للنوع (id)');
    if (key && def.id && def.id !== key) e.push('المعرّف «' + def.id + '» مش مطابق لمفتاح التعريف «' + key + '»');
    if (!def.name) e.push('مفيش اسم للنوع');
    if (!def.terms || !def.terms.job || !def.terms.jobPlural) e.push('المصطلحات ناقصة: لازم job و jobPlural');

    var st = def.stages;
    if (!Array.isArray(st) || st.length < 2) { e.push('المراحل لازم تكون قائمة فيها مرحلتين على الأقل'); st = Array.isArray(st) ? st : []; }
    var seen = {};
    st.forEach(function (s) {
      if (!s || typeof s !== 'string') { e.push('فيه مرحلة فاضية أو مش نص'); return; }
      if (seen[s]) e.push('مرحلة مكررة: «' + s + '»');
      seen[s] = 1;
    });

    var tests = def.tests || [], tseen = {};
    if (!Array.isArray(tests)) { e.push('الاختبارات لازم تكون قائمة'); tests = []; }
    tests.forEach(function (t) {
      if (!t || !t.name) { e.push('اختبار من غير اسم'); return; }
      if (tseen[t.name]) e.push('اختبار مكرر: «' + t.name + '»');
      tseen[t.name] = 1;
      if (t.passMin == null && t.passMax == null) e.push('الاختبار «' + t.name + '» من غير حد نجاح — يعني أي رقم يعدّي');
      if (t.passMin != null && !isFinite(Number(t.passMin))) e.push('حد النجاح مش رقم في «' + t.name + '»');
      if (t.passMax != null && !isFinite(Number(t.passMax))) e.push('حد النجاح مش رقم في «' + t.name + '»');
      if (t.passMin != null && t.passMax != null && Number(t.passMin) > Number(t.passMax)) e.push('الحد الأدنى أكبر من الأقصى في «' + t.name + '»');
    });

    var gates = def.gates || {};
    Object.keys(gates).forEach(function (g) {
      var G = gates[g] || {};
      if (!seen[g]) e.push('بوابة على مرحلة مش في قائمة المراحل: «' + g + '»');
      if (!G.requires) e.push('بوابة «' + g + '» من غير شرط');
      else if (!REQ[G.requires]) e.push('شرط غير معروف في بوابة «' + g + '»: ' + G.requires);
      else if (G.requires === 'testsPassed' && !tests.length) e.push('بوابة «' + g + '» بتطلب اختبارات والنوع مش معرّف له أي اختبار — البوابة دي مش هتفتح أبداً');
      if (!G.msg) e.push('بوابة «' + g + '» من غير رسالة توضح للمستخدم');
    });

    if (def.warranty) {
      if (!(Number(def.warranty.months) > 0)) e.push('الضمان من غير عدد شهور موجب');
      if (!seen[def.warranty.from]) e.push('الضمان بيبدأ من مرحلة مش في القائمة: «' + def.warranty.from + '»');
    }
    if (def.retention && def.retention.releases) {
      def.retention.releases.forEach(function (r) { if (!seen[r]) e.push('تحرير المحتجز من مرحلة مش في القائمة: «' + r + '»'); });
      if (def.retention.pctDefault != null && !(Number(def.retention.pctDefault) >= 0 && Number(def.retention.pctDefault) <= 100)) e.push('نسبة المحتجز لازم تكون بين 0 و100');
    }

    var fk = {};
    (def.fields || []).forEach(function (f) {
      if (!f || !f.key) { e.push('حقل من غير مفتاح'); return; }
      if (fk[f.key]) e.push('حقل مكرر: «' + f.key + '»');
      fk[f.key] = 1;
      if (!f.label) e.push('حقل «' + f.key + '» من غير اسم يظهر للمستخدم');
      if (f.type && !FIELD_TYPES[f.type]) e.push('نوع حقل غير معروف في «' + f.key + '»: ' + f.type);
      if ((f.type === 'select' || f.type === 'multiselect') && (!Array.isArray(f.options) || !f.options.length)) e.push('قائمة «' + f.key + '» من غير اختيارات');
      if (f.min != null && !isFinite(Number(f.min))) e.push('الحد الأدنى في «' + f.key + '» مش رقم');
      if (f.max != null && !isFinite(Number(f.max))) e.push('الحد الأقصى في «' + f.key + '» مش رقم');
      if (f.min != null && f.max != null && Number(f.min) > Number(f.max)) e.push('الحد الأدنى أكبر من الأقصى في «' + f.key + '»');
      if (f.type === 'computed' && !f.formula) e.push('الحقل المحسوب «' + f.key + '» من غير صيغة');
      if (f.showIf && !fk[f.showIf.key]) e.push('الحقل «' + f.key + '» بيظهر بشرط حقل مش معرّف قبله: ' + f.showIf.key);
    });

    if (def.billing && def.billing.composite) {
      var OKC = { visit: 1, labor: 1, parts: 1, points: 1, qty: 1, days: 1, transport: 1, damage: 1, subscription: 1, accrual: 1 };
      if (!Array.isArray(def.billing.composite) || !def.billing.composite.length) e.push('الأساس المركب لازم يكون قائمة مكوّنات');
      else def.billing.composite.forEach(function (c) { if (!OKC[c]) e.push('مكوّن فوترة غير معروف: ' + c); });
    }
    if (def.sideStates) {
      if (!Array.isArray(def.sideStates)) e.push('الحالات الجانبية لازم تكون قائمة');
      else {
        var sk = {};
        def.sideStates.forEach(function (sd) {
          if (!sd || !sd.key || !sd.label) { e.push('حالة جانبية من غير مفتاح أو اسم'); return; }
          if (sk[sd.key]) e.push('حالة جانبية مكررة: ' + sd.key);
          sk[sd.key] = 1;
          if (sd.returnsTo && sd.returnsTo !== 'same' && sd.returnsTo !== 'prev' && !seen[sd.returnsTo]) e.push('الحالة «' + sd.label + '» بترجع لمرحلة مش في القائمة: ' + sd.returnsTo);
        });
      }
    }
    /* قاعدة التكلفة: مصدر تكلفة في التعريف من غير واجهة إدخال = هامش وهمي، فبيترفض */
    var ci = ((def.cost || {}).costInputs) || [];
    var hasLines = !!(def.billing && (def.billing.composite || []).indexOf('parts') > -1);
    if (!def.ownScreen && (def.cost || {}).outwork && !ci.length) e.push('مصدر تكلفة «مقاول باطن» في التعريف من غير واجهة إدخال — الهامش هيطلع = السعر كامل');
    if (!def.ownScreen && (def.cost || {}).material && !hasLines && !ci.length) e.push('مصدر تكلفة «خامات» من غير بنود ولا واجهة تكاليف — الهامش هيطلع وهمي');
    if (!def.billing || !def.billing.basis) e.push('مفيش أساس فواتير');
    if (def.visitFee != null && (!isFinite(Number(def.visitFee)) || Number(def.visitFee) < 0)) e.push('رسوم الزيارة لازم تكون رقم موجب');
    ['wastePct', 'consumablesPctOfLabor'].forEach(function (k) {
      var c = (def.cost || {})[k];
      if (c != null && (!isFinite(Number(c)) || Number(c) < 0 || Number(c) > 100)) e.push('نسبة غير منطقية في التكلفة: ' + k);
    });
    if (!def.whType) e.push('مفيش نوع عملية لخصم المنبع (whType)');
    else if (!WH_DEFAULTS[def.whType]) w.push('نوع العملية «' + def.whType + '» مش من الافتراضي (خدمة/توريد/مقاولات) — اتأكد إن له نسبة في الإعدادات');

    /* فحص تعريفات التقارير: أي عمود/فلتر بيشاور على حقل مش موجود = النوع يبقى مرفوض */
    try {
      if (def.reports) {
        if (!Array.isArray(def.reports)) e.push('التقارير لازم تكون قائمة');
        else if (window.QReports && window.QReports.validate) {
          window.QReports.validate(def).forEach(function (x) { e.push(x); });
        }
      }
    } catch (err) { e.push('فحص التقارير وقع: ' + (err && err.message)); }
    return { ok: !e.length, errors: e, warnings: w };
  }

  /* إصدار التعريف: بصمة محتوى (8 حروف). أي تعديل بيغيّر الرقم تلقائياً — مفيش ترقيم يدوي يتنسى */
  function version(id) {
    var d = TYPES[id];
    if (!d) return '';
    var txt = JSON.stringify({ id: d.id, no: d.no, stages: d.stages, gates: d.gates, tests: d.tests, billing: d.billing,
      cost: d.cost, warranty: d.warranty, retention: d.retention, fields: d.fields, terms: d.terms, whType: d.whType, visitFee: d.visitFee,
      reports: d.reports });
    var h = 2166136261;
    for (var i = 0; i < txt.length; i++) { h ^= txt.charCodeAt(i); h = (h * 16777619) >>> 0; }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  var CHECKED = {};
  function check(id) {
    if (!Object.prototype.hasOwnProperty.call(TYPES, id)) return { ok: false, errors: ['النوع «' + id + '» مش موجود'], warnings: [] };
    if (!CHECKED[id]) CHECKED[id] = validate(TYPES[id], id);
    return CHECKED[id];
  }
  function list() { return Object.keys(TYPES).filter(function (k) { return check(k).ok; }); }
  function get(id) { return (TYPES[id] && check(id).ok) ? TYPES[id] : null; }
  function report() {
    return Object.keys(TYPES).map(function (k) {
      var r = check(k);
      return { id: k, no: TYPES[k].no, name: TYPES[k].name || k, version: version(k), ok: r.ok, errors: r.errors, warnings: r.warnings };
    });
  }
  function invalid() { return report().filter(function (x) { return !x.ok; }); }


  /* ===== بنود المصروفات: جزء من تعريف النوع كبيانات =====
     الأساس مشترك (إيجار/كهربا/مياه/نت/مرتبات/نظافة) وكل قطاع بيزود بنوده،
     ولو التعريف نفسه فيه expenses بياخدها بدل الاتنين. المبلغ 0 يعني «حدّده انت» — مفيش رقم مزخرف. */
  var BASE_EXPENSES = [
    { key: 'rent', label: 'إيجار', day: 1, recurring: 'month', amount: 0 },
    { key: 'power', label: 'كهرباء', day: 10, recurring: 'month', amount: 0 },
    { key: 'water', label: 'مياه', day: 10, recurring: 'month', amount: 0 },
    { key: 'net', label: 'نت وتليفون', day: 15, recurring: 'month', amount: 0 },
    { key: 'wages', label: 'مرتبات', day: 28, recurring: 'month', amount: 0 },
    { key: 'clean', label: 'نظافة وصيانة', day: 20, recurring: 'month', amount: 0 }
  ];
  var VERTICAL_EXPENSES = {
    supermarket: [
      { key: 'bags', label: 'أكياس وتغليف', day: 5, recurring: 'month', amount: 0 },
      { key: 'waste', label: 'هالك وتوالف', day: 28, recurring: 'month', amount: 0 },
      { key: 'license', label: 'ترخيص ورسوم حكومية', day: 1, recurring: 'year', amount: 0 }
    ],
    grocery: [{ key: 'waste', label: 'هالك وتوالف', day: 28, recurring: 'month', amount: 0 }],
    pharmacy: [
      { key: 'license', label: 'ترخيص الصيدلية', day: 1, recurring: 'year', amount: 0 },
      { key: 'fridge', label: 'صيانة ثلاجات', day: 15, recurring: 'month', amount: 0 }
    ],
    clinic: [
      { key: 'supplies', label: 'مستلزمات طبية', day: 5, recurring: 'month', amount: 0 },
      { key: 'sterile', label: 'تعقيم ومستهلكات', day: 10, recurring: 'month', amount: 0 },
      { key: 'devices', label: 'صيانة أجهزة', day: 20, recurring: 'month', amount: 0 },
      { key: 'license', label: 'تجديد ترخيص العيادة', day: 1, recurring: 'year', amount: 0 }
    ],
    dental: [
      { key: 'supplies', label: 'مستلزمات أسنان', day: 5, recurring: 'month', amount: 0 },
      { key: 'lab', label: 'معمل تركيبات', day: 15, recurring: 'month', amount: 0 },
      { key: 'devices', label: 'صيانة أجهزة', day: 20, recurring: 'month', amount: 0 }
    ],
    carshop: [
      { key: 'parts', label: 'قطع غيار ومستهلكات', day: 5, recurring: 'month', amount: 0 },
      { key: 'oil', label: 'زيوت وشحوم', day: 10, recurring: 'month', amount: 0 },
      { key: 'tools', label: 'عدد وأدوات', day: 20, recurring: 'month', amount: 0 }
    ],
    restaurant: [
      { key: 'gas', label: 'أنبوبة غاز', day: 7, recurring: 'month', amount: 0 },
      { key: 'pack', label: 'تغليف وطلبات', day: 10, recurring: 'month', amount: 0 },
      { key: 'pest', label: 'مكافحة حشرات', day: 25, recurring: 'month', amount: 0 }
    ],
    hadada: [
      { key: 'raw', label: 'خامات حديد وألوميتال', day: 5, recurring: 'month', amount: 0 },
      { key: 'paint', label: 'دهانات ومستهلكات', day: 15, recurring: 'month', amount: 0 }
    ],
    mokawalat: [
      { key: 'sub', label: 'مقاول باطن', day: 15, recurring: 'month', amount: 0 },
      { key: 'equip', label: 'إيجار معدات', day: 10, recurring: 'month', amount: 0 }
    ],
    sebaka: [{ key: 'tools', label: 'عدد ومستهلكات سباكة', day: 10, recurring: 'month', amount: 0 }],
    electric: [{ key: 'tools', label: 'عدد ومستهلكات كهرباء', day: 10, recurring: 'month', amount: 0 }],
    carpentry: [{ key: 'wood', label: 'خشب ومستلزمات', day: 5, recurring: 'month', amount: 0 }],
    school: [{ key: 'books', label: 'كتب ومستلزمات تعليمية', day: 5, recurring: 'month', amount: 0 }],
    services: [{ key: 'transport', label: 'مواصلات ونقل', day: 20, recurring: 'month', amount: 0 }]
  };
  function expensesOf(id) {
    var d = TYPES[id] || {};
    if (Object.prototype.toString.call(d.expenses) === '[object Array]' && d.expenses.length) return d.expenses;
    return BASE_EXPENSES.concat(VERTICAL_EXPENSES[id] || []);
  }

  window.QTypes = { testsPassed: testsPassed, testPassed: testPassed, types: TYPES, get: get, list: list, canMove: canMove,
    validate: validate, version: version, check: check, report: report, invalid: invalid, expenses: expensesOf, baseExpenses: BASE_EXPENSES };
})();
