/* QARAR 2 — محرك التعريفات: كل نوع نشاط = تعريف (حقول + شاشات + تقارير + قواعد قرار). إضافة نوع = تعريف جديد مش كود جديد. */
(function () {
  /* العائلات السبع */
  var FAM = {
    retail: { key: 'retail', name: 'تجارة تجزئة', core: 'retail', ic: '🛒', tone: 'blue' },
    food: { key: 'food', name: 'أغذية ومشروبات', core: 'retail', ic: '🍽️', tone: 'orange' },
    health: { key: 'health', name: 'صحة', core: 'appointments', ic: '🩺', tone: 'purple' },
    service: { key: 'service', name: 'خدمات وصيانة', core: 'tickets', ic: '🔧', tone: 'green' },
    edu: { key: 'edu', name: 'تعليم ورعاية', core: 'groups', ic: '🎓', tone: 'gold' },
    logi: { key: 'logi', name: 'لوجستيات وتأجير', core: 'rental', ic: '🚚', tone: 'blue' },
    corp: { key: 'corp', name: 'عقارات وشركات', core: 'bookings', ic: '🏢', tone: 'purple' }
  };

  /* النوايا (نوع المحرك اللي بيرسم الشاشات) */
  var CORES = {
    retail: { name: 'بيع ومخزون', screens: ['الطلبات', 'المخزون', 'العملاء', 'الموردين', 'الفلوس', 'التحليلات'], unit: 'صنف' },
    appointments: { name: 'مواعيد وطابور', screens: ['المواعيد', 'العملاء/المرضى', 'الفاتورة والدفع', 'التقارير'], unit: 'موعد' },
    tickets: { name: 'تذاكر شغل وحالة إصلاح', screens: ['تذاكر الشغل', 'حالة الإصلاح', 'القطع والمخزون', 'العملاء', 'الفلوس', 'التقارير'], unit: 'تذكرة' },
    rental: { name: 'مدة وعودة وتأمين', screens: ['الحجوزات', 'المرتجعات', 'العهدة والتأمين', 'العملاء', 'الفلوس', 'التقارير'], unit: 'وحدة' },
    groups: { name: 'مجموعات وحضور', screens: ['المجموعات', 'الحضور', 'الاشتراكات', 'الطلاب', 'الفلوس', 'التقارير'], unit: 'طالب' },
    bookings: { name: 'عقود وحجوزات', screens: ['الحجوزات/العقود', 'العملاء', 'الوحدات', 'الفلوس', 'التقارير'], unit: 'وحدة' }
  };

  /* تعريفات مختصرة: [الرقم، الاسم، العائلة، أيقونة، حقول خاصة، قواعد قرار] */
  var T = [
    [1, 'سوبر ماركت', 'retail', '🛒', ['باركود', 'صلاحية', 'وحدة قياس', 'حد إعادة الطلب'], ['صنف قرب يخلص وبيتباع بسرعة → اطلب دلوقتي', 'صلاحية أقل من 30 يوم → اعرضه بخصم']],
    [2, 'بقالة/كشك', 'retail', '🏪', ['صلاحية', 'وحدة قياس'], ['أكتر الأصناف دورانًا يتعاد طلبها قبل نهاية الأسبوع']],
    [3, 'هايبر ماركت', 'retail', '🏬', ['باركود', 'صلاحية', 'رف/قسم', 'مورد'], ['قسم بيبيع بس مخزونه واقف → نقل بين الأقسام']],
    [4, 'صيدلية', 'health', '💊', ['باركود', 'صلاحية', 'بديل تجاري', 'وصفة'], ['دوا خلص وليه بديل متاح → اقترح البديل', 'قرب ينتهي → ارجّعه للمورد']],
    [5, 'محل ملابس', 'retail', '👕', ['مقاس', 'لون', 'خامة', 'موسم'], ['مقاس بيقعد من غير بيع → خصم على المقاس ده']],
    [6, 'أحذية', 'retail', '👟', ['مقاس', 'لون', 'خامة'], ['مقاسات فردية متبقية → اعرضها في عرض']],
    [7, 'شنط وإكسسوار', 'retail', '👜', ['لون', 'خامة', 'ماركة'], ['ماركة بتدور ببطء → قلل الطلب منها']],
    [8, 'عطور ومستحضرات تجميل', 'retail', '💐', ['صلاحية', 'حجم', 'ماركة'], ['قرب انتهاء الصلاحية → عرض فوري']],
    [9, 'موبايلات', 'retail', '📱', ['موديل', 'سعة', 'لون', 'IMEI', 'ضمان'], ['موديل جديد نزل → نزّل سعر القديم', 'بضاعة بموديل قديم → فرّغها']],
    [10, 'كمبيوتر ولابتوب', 'retail', '💻', ['موديل', 'مواصفات', 'ضمان', 'سيريال'], ['قطعة بتتباع مع الجهاز → اربطها كعرض']],
    [11, 'أجهزة كهربائية', 'retail', '🔌', ['موديل', 'ضمان', 'قدرة', 'ضمان صيانة'], ['ضمان قرب ينتهي للعميل → متابعة']],
    [12, 'أدوات منزلية', 'retail', '🍳', ['مقاس', 'خامة', 'ماركة'], ['أدوات موسمية (رمضان/الأعياد) → خزّن قبل الموسم']],
    [13, 'أدوات صحية وسباكة', 'retail', '🚿', ['مقاس', 'خامة', 'ماركة'], ['قطع غيار سريعة الحركة → حد إعادة أعلى']],
    [14, 'مواد بناء', 'retail', '🧱', ['وحدة (طن/متر)', 'مورد', 'سعر السوق'], ['سعر الأسمنت/الحديد بيتحرك → راقب التكلفة', 'طلب بمشروع → تأكيد توريد']],
    [15, 'دهانات', 'retail', '🎨', ['لون/كود', 'حجم', 'نوع'], ['درجة لون نادرة الطلب → مفيش إعادة طلب']],
    [16, 'كهربائيات', 'retail', '💡', ['أمبير', 'مقاس', 'ماركة'], ['سلك/كابل بيلف → راقب الأمتار']],
    [17, 'مكتبة وأدوات مدرسية', 'retail', '📚', ['موسم', 'مرحلة دراسية'], ['قبل الدراسة بشهر → زوّد الطلب']],
    [18, 'لعب أطفال', 'retail', '🧸', ['عمر مناسب', 'ماركة'], ['موسم الأعياد → اطلب قبلها']],
    [19, 'هدايا وورد', 'retail', '🎁', ['مناسبة', 'تغليف'], ['ورد طازة → صلاحية أيام قليلة، طلب يومي']],
    [20, 'نظارات', 'retail', '👓', ['مقاس', 'نوع عدسة', 'وصفة نظر'], ['وصفة نظر محفوظة للعميل → تذكير كشف']],
    [21, 'ساعات ومجوهرات', 'retail', '⌚', ['ماركة', 'خامة', 'ضمان'], ['قطعة غالية واقفة → متعرضهاش على الأونلاين']],
    [22, 'مستلزمات زراعية وبذور', 'retail', '🌾', ['موسم', 'صلاحية', 'وحدة'], ['موسم الزراعة → اطلب قبلها بشهر']],
    [23, 'أغذية حيوانات', 'retail', '🐾', ['وزن', 'صلاحية', 'نوع حيوان'], ['عميل بيشتري دوري → اشتراك']],
    [24, 'قطع غيار سيارات', 'retail', '🚗', ['موديل عربية', 'سنة', 'أصلي/بديل'], ['قطعة لموديل نادر → مفيش تخزين زيادة']],
    [25, 'قطع غيار موتوسيكلات', 'retail', '🏍️', ['موديل', 'سنة', 'أصلي/بديل'], ['قطع استهلاكية → حد إعادة أعلى']],
    [26, 'أثاث', 'retail', '🛋️', ['مقاس', 'خامة', 'لون', 'مدة تصنيع'], ['قطعة كبيرة واقفة → عرض تقسيط']],
    [27, 'سجاد ومفروشات', 'retail', '🧶', ['مقاس', 'خامة', 'لون'], ['مقاسات كبيرة واقفة → عرض']],
    [28, 'ستائر', 'retail', '🪟', ['مقاس', 'خامة', 'تركيب'], ['شغل تفصيل → تذكرة شغل + ميعاد تركيب']],
    [29, 'أقمشة', 'retail', '🧵', ['متر', 'خامة', 'لون'], ['متر بيتباع بالطلب → خصم من الرول']],
    [30, 'مستلزمات خياطة', 'retail', '🪡', ['مقاس', 'نوع'], ['مستلزمات صغيرة → عدّها بالباركود']],
    [31, 'مطعم', 'food', '🍛', ['حجم الحصة', 'مكونات', 'وقت التحضير'], ['وقت الذروة → جهّز المكونات قبله', 'طبق بيتباع قليل → شيله من المنيو']],
    [32, 'كافيه', 'food', '☕', ['حجم', 'نوع', 'إضافات'], ['ذروة العصر → زوّد العمالة']],
    [33, 'مخبز', 'food', '🥖', ['وزن', 'صلاحية (ساعات)', 'نوع دقيق'], ['إنتاج يومي → مفيش تخزين أمس']],
    [34, 'حلويات', 'food', '🍰', ['وزن', 'صلاحية', 'مناسبة'], ['طلبات المناسبات → حجز مسبق']],
    [35, 'جزارة', 'food', '🥩', ['وزن', 'نوع', 'تاريخ الذبح'], ['سعر الكيلو بيتحرك يوميًا → حدّث التكلفة']],
    [36, 'دواجن', 'food', '🍗', ['وزن', 'نوع', 'مبرد/مجمد'], ['مجمد بيقعد → راجع نسبة الفاقد']],
    [37, 'أسماك', 'food', '🐟', ['وزن', 'نوع', 'طازة/مجمد'], ['طازة صلاحيته يوم → بيع سريع أو خصم']],
    [38, 'خضار وفاكهة', 'food', '🥬', ['وزن', 'درجة جودة', 'سعر السوق'], ['سعر السوق بيتحرك → تسعير يومي']],
    [39, 'عصائر', 'food', '🥤', ['حجم', 'نوع', 'صلاحية'], ['فاكهة قرب تفسد → عصير اليوم']],
    [40, 'آيس كريم', 'food', '🍦', ['حجم', 'نوع', 'تخزين مجمد'], ['تخزين مجمد → راقب الكهرباء']],
    [41, 'عيادة فردية', 'health', '🩺', ['مواعيد', 'كشف/إعادة', 'روشتة', 'أدوية من المخزون', 'أقساط'], ['نفس المريض خلال 14 يوم → إعادة بسعر أقل', 'أدوية على الزيارة → خصم تلقائي من المخزون']],
    [42, 'مركز طبي متعدد التخصصات', 'health', '🏥', ['تخصص', 'طبيب', 'غرفة', 'مواعيد'], ['تخصص مزدحم → وزّع على طبيب تاني']],
    [43, 'مستشفى', 'health', '🏨', ['قسم', 'سرير', 'إقامة', 'تأمين'], ['سرير فاضي → قبول حالات', 'إقامة طويلة → راجع التكلفة']],
    [44, 'معمل تحاليل', 'health', '🧪', ['نوع تحليل', 'عينة', 'نتيجة', 'وقت النتيجة'], ['نتيجة جاهزة → ابلّغ المريض']],
    [45, 'مركز أشعة', 'health', '🩻', ['نوع أشعة', 'جهاز', 'نتيجة'], ['جهاز واحد → جدول مواعيد']],
    [46, 'عيادة أسنان', 'health', '🦷', ['جلسة', 'خطة علاج', 'أشعة'], ['خطة علاج بأقساط → متابعة الدفع']],
    [47, 'بصريات', 'health', '👁️', ['وصفة نظر', 'نوع عدسة', 'إطار'], ['كشف نظر كل سنة → تذكير']],
    [48, 'علاج طبيعي', 'health', '💪', ['جلسات', 'باكدج', 'تقدم'], ['باكدج 10 جلسات → متابعة الحضور']],
    [49, 'صيدلية إكلينيكية', 'health', '💉', ['وصفة', 'تفاعل أدوية', 'متابعة'], ['تفاعل دوائي → تنبيه']],
    [50, 'عيادة بيطرية', 'health', '🐕', ['نوع الحيوان', 'تطعيم', 'وزن'], ['تطعيم مستحق → تذكير']],
    [51, 'ورشة سيارات', 'service', '🔧', ['موديل عربية', 'عطل', 'قطعة غيار', 'وقت التسليم'], ['قطعة غيار مش متوفرة → ابلّغ العميل']],
    [52, 'ورشة موتوسيكلات', 'service', '🛠️', ['موديل', 'عطل', 'وقت التسليم'], ['تذكرة مفتوحة أكتر من 3 أيام → تابع']],
    [53, 'صيانة موبايلات', 'service', '📲', ['موديل', 'عطل', 'IMEI', 'ضمان إصلاح'], ['قطعة غيار غالية → موافقة العميل الأول']],
    [54, 'صيانة أجهزة', 'service', '🔌', ['نوع جهاز', 'عطل', 'ضمان'], ['إصلاح متكرر لنفس الجهاز → استبدال']],
    [55, 'نجارة', 'service', '🪚', ['مقاس', 'خامة', 'مدة تنفيذ'], ['شغل تفصيل → دفعة مقدمة']],
    [56, 'حدادة وألوميتال', 'service', '🪟', ['مقاس', 'خامة', 'تركيب'], ['مقاس بالمتر → تسعير بالمتر']],
    [57, 'مقاولات', 'service', '🏗️', ['مشروع', 'بند', 'نسبة إنجاز', 'مستخلص'], ['بند متأخر → تنبيه', 'مستخلص مستحق → تحصيل']],
    [58, 'سباكة', 'service', '🚰', ['نوع شغل', 'عنوان', 'ميعاد زيارة'], ['زيارة ميدانية → جدول يومي']],
    [59, 'كهرباء', 'service', '⚡', ['نوع شغل', 'عنوان', 'ميعاد زيارة'], ['شغل طارئ → أولوية']],
    [60, 'تكييفات', 'service', '❄️', ['نوع جهاز', 'تركيب/صيانة', 'ضمان'], ['موسم الصيف → زوّد الفنيين']],
    [61, 'مغسلة وتنظيف', 'service', '🧺', ['نوع قطعة', 'عدد', 'وقت الاستلام'], ['قطعة جاهزة → ابلّغ العميل']],
    [62, 'كوافير وصالون', 'service', '💇', ['خدمة', 'مدة', 'موظف'], ['موظف مشغول → وزّع المواعيد']],
    [63, 'جيم', 'service', '🏋️', ['اشتراك', 'مدة', 'مدرب'], ['اشتراك قرب ينتهي → تجديد']],
    [64, 'سبا ومساج', 'service', '💆', ['خدمة', 'مدة', 'غرفة'], ['غرفة فاضية → عرض في الوقت ده']],
    [65, 'حضانة', 'edu', '🧒', ['سن', 'مجموعة', 'حضور', 'ولي أمر'], ['حضور متكرر غياب → تابع ولي الأمر']],
    [66, 'سنتر تعليمي ودروس', 'edu', '📖', ['مادة', 'مجموعة', 'مدرس', 'حضور'], ['مجموعة مكتملة → افتح تانية']],
    [67, 'مكتب ترجمة وطباعة', 'service', '🖨️', ['نوع خدمة', 'عدد صفحات', 'وقت التسليم'], ['شغل مستعجل → سعر أعلى']],
    [68, 'شحن وتوصيل', 'logi', '📦', ['رقم بوليصة', 'مرسل/مستلم', 'وزن', 'حالة التسليم'], ['شحنة متأخرة → تنبيه']],
    [69, 'تأجير سيارات', 'logi', '🚙', ['موديل', 'مدة', 'تأمين', 'رخصة'], ['عربية خارج الميعاد → غرامة تأخير']],
    [70, 'تأجير معدات', 'logi', '🚜', ['نوع معدة', 'مدة', 'تأمين', 'حالة'], ['معدة في الصيانة → متاحة؟']],
    [71, 'فندق وشقق مفروشة', 'logi', '🏩', ['غرفة', 'ليلة', 'حجز', 'تسجيل دخول'], ['إشغال منخفض → عرض سعر']],
    [72, 'قاعة أفراح', 'logi', '🎉', ['تاريخ', 'عدد أفراد', 'عربون'], ['تاريخ محجوز → منع التعارض']],
    [73, 'مكتب عقارات', 'corp', '🏘️', ['نوع (بيع/إيجار)', 'مساحة', 'سعر', 'عمولة'], ['عقار واقف → راجع السعر']],
    [74, 'شركة سياحة', 'corp', '✈️', ['برنامج', 'مدة', 'عدد أفراد', 'تكلفة'], ['رحلة قرب معادها → تابع التأشيرات']],
    [75, 'متجر أونلاين', 'retail', '🛍️', ['باركود', 'صور', 'شحن', 'حالة الطلب'], ['طلب مرتجع → راجع السبب']],
    [76, 'وكالة تسويق', 'corp', '📣', ['عميل', 'حملة', 'ميزانية', 'نتيجة'], ['حملة بتخسر → وقفها']],
    [77, 'مكتب محاسبة', 'corp', '🧾', ['عميل', 'نوع إقرار', 'ميعاد تقديم'], ['إقرار قرب ميعاده → تنبيه']],
    [78, 'شركة استيراد وتصدير', 'corp', '🚢', ['شحنة', 'بلد', 'جمارك', 'تكلفة وصول'], ['تكلفة الشحن زادت → راجع سعر البيع']],
    [79, 'تأجير وتعبئة أسطوانات غاز', 'logi', '🛢️', ['نوع الأسطوانة', 'عدد', 'تأمين', 'تاريخ الرجوع'], ['أسطوانة متأخرة → نبّه العميل']],
    [80, 'عقد صيانة دورية', 'service', '📆', ['عميل', 'نوع المعدة', 'دورية الزيارة', 'قيمة العقد'], ['زيارة فات ميعادها → جدولها']],
    [81, 'تصنيع بطلب', 'corp', '🏭', ['منتج', 'كمية', 'خامات', 'ميعاد التسليم'], ['خامة ناقصة → وقّف الأمر قبل التسليم']],
    [90, 'بقالة وسوبر ماركت', 'retail', '🛒', ['باركود', 'صلاحية', 'كمية', 'سعر'], ['صنف قرب ينتهي → اطلب']],
    [91, 'صيانة دورية باشتراك', 'service', '🔄', ['عميل', 'باقة', 'عدد زيارات', 'تجديد'], ['اشتراك قرب يخلص → جدّده']],
    [93, 'عيادة جلدية', 'health', '🧴', ['مواعيد', 'كشف/إعادة', 'روشتة', 'جلسات ليزر', 'أقساط'], ['جلسة ليزر بأقساط → متابعة الدفع', 'مريض مش رجع للمتابعة → تذكير']],
    [94, 'عيادة أطفال', 'health', '👶', ['مواعيد', 'كشف/إعادة', 'تطعيمات', 'وزن وطول', 'روشتة'], ['تطعيم مستحق حسب العمر → تذكير ولي الأمر', 'وزن ثابت لطفل → مراجعة التغذية']],
    [95, 'عيادة باطنة', 'health', '🩺', ['مواعيد', 'كشف/إعادة', 'تحاليل', 'ضغط وسكر', 'روشتة'], ['سكر تراكمي مرتفع → متابعة أقرب', 'مريض ضغط مش رجع → تذكير']],
    [96, 'عيادة نساء وتوليد', 'health', '🤰', ['مواعيد', 'كشف', 'سونار', 'متابعة حمل', 'روشتة'], ['متابعة حمل فات ميعادها → تذكير', 'سونار مستحق → جدولة']],
    [97, 'عيادة عيون', 'health', '👁️', ['مواعيد', 'كشف نظر', 'ضغط العين', 'عمليات', 'روشتة'], ['كشف نظر سنوي → تذكير', 'قياس ضغط العين مرتفع → مراجعة']],
    [98, 'عيادة أنف وأذن وحنجرة', 'health', '👂', ['مواعيد', 'كشف', 'منظار', 'عمليات', 'روشتة'], ['منظار مستحق → جدولة', 'عملية قرب ميعادها → تجهيز']],
    [99, 'عيادة عظام', 'health', '🦴', ['مواعيد', 'كشف', 'أشعة', 'جبس', 'جلسات علاج'], ['جبس لازم يتغير → تذكير', 'جلسات علاج طبيعي → متابعة الحضور']],
    [100, 'مركز أسنان', 'health', '🦷', ['تخصص', 'جلسة', 'خطة علاج', 'أشعة', 'أقساط'], ['خطة علاج بأقساط → متابعة الدفع', 'جلسة فاتت → تذكير المريض']],
    [101, 'عيادة تغذية', 'health', '🥗', ['مواعيد', 'برنامج غذائي', 'متابعة وزن', 'باقة جلسات'], ['متابعة وزن متأخرة → تذكير', 'باقة ٤ جلسات → متابعة الحضور']],
[102, 'أجهزة وإلكترونيات', 'retail', '📺', ['موديل', 'ضمان', 'سيريال'], ['جهاز بيرجع كتير → راجع المورد', 'ضمان قرب ينتهي → متابعة العميل']],
[103, 'مدرسة', 'edu', '🏫', ['صف دراسي', 'مصروفات', 'حضور', 'ولي أمر'], ['مصروفات متأخرة → متابعة ولي الأمر', 'غياب متكرر → تنبيه']],
[104, 'روضة ورياض أطفال', 'edu', '🧸', ['سن', 'حضور', 'اشتراك شهري', 'ولي أمر'], ['اشتراك شهري متأخر → متابعة', 'حضور ضعيف → تواصل']],
[105, 'دروس خصوصية', 'edu', '📖', ['مادة', 'مدرس', 'عدد حصص', 'اشتراك'], ['حصص متبقية قليلة → تجديد', 'طالب غايب → متابعة']],
[106, 'مركز رعاية أطفال', 'edu', '🍼', ['سن', 'ساعات', 'اشتراك', 'ولي أمر'], ['اشتراك متأخر → متابعة', 'ساعات إضافية → حسابها']],
[107, 'مدرسة تعليم قيادة', 'edu', '🚗', ['نوع الرخصة', 'عدد حصص', 'مدرب', 'اختبار'], ['حصص متبقية → جدولة الاختبار', 'اختبار قرب → تذكير']],
[108, 'نادي رياضي', 'edu', '🏋️', ['نوع الاشتراك', 'مدة', 'مدرب', 'حضور'], ['اشتراك قرب ينتهي → تجديد', 'حضور ضعيف → عرض تدريب']],
[109, 'مركز سباحة', 'edu', '🏊', ['نوع الحصة', 'مدرب', 'اشتراك', 'حضور'], ['حصص متبقية → تجديد', 'غياب متكرر → متابعة']],
[110, 'مكتب محاماة', 'corp', '⚖️', ['نوع القضية', 'محكمة', 'جلسة', 'أتعاب'], ['جلسة قرب ميعادها → تحضير', 'أتعاب متأخرة → متابعة']],
[111, 'استوديو تصوير', 'service', '📸', ['نوع الجلسة', 'عدد الصور', 'تسليم', 'حجز'], ['تسليم صور متأخر → تنبيه', 'حجز مؤكد → تجهيز']],
[112, 'مطبعة', 'service', '🖨️', ['نوع المطبوع', 'كمية', 'مقاس', 'تسليم'], ['شغل بكمية كبيرة → جدولة الماكينة', 'تسليم متأخر → تنبيه']],
    [92, 'عطارة', 'retail', '🌿', ['وزن', 'نوع (أعشاب/توابل/زيوت)', 'صلاحية', 'مورد'], ['عشب بيتباع بالوزن → راجع سعر الكيلو', 'خلطة قرب تخلص مكوناتها → اطلب قبل الموسم']]
  ];

  var DEFS = T.map(function (r) {
    var fam = FAM[r[2]];
    return {
      n: r[0], id: 'v' + r[0], name: r[1], fam: fam.key, famName: fam.name, ic: r[3], tone: fam.tone,
      core: fam.core, coreName: CORES[fam.core].name,
      fields: r[4], rules: r[5],
      screens: CORES[fam.core].screens.slice(),
      reports: ['تقارير الشهر', 'الأصناف/الخدمات الأعلى', 'أعمار الديون', 'مقارنة الشهر باللي فات'],
      status: ([1, 4, 5, 31, 41, 51, 53, 54, 55].indexOf(r[0]) > -1) ? 'ready' : 'next'
    };
  });

  function byId(id) { return DEFS.filter(function (d) { return d.id === id; })[0] || null; }
  function byName(name) { return DEFS.filter(function (d) { return d.name === name; })[0] || null; }

  /* تعريف محايد لأي نشاط مش في القايمة («نشاط تاني»): بيع ومخزون عام، مش عيادة ولا أي نوع تاني بالغلط */
  function neutralDef(act) {
    var base = CORES.retail;
    return { id: 'v0', n: 0, name: act || 'نشاطي', fam: 'retail', famName: 'نشاطك', ic: '🏪', tone: 'blue',
      core: 'retail', coreName: base.name, fields: ['باركود', 'وحدة قياس'], rules: [],
      screens: base.screens.slice(), reports: ['تقارير الشهر', 'الأصناف الأعلى'], status: 'next' };
  }
  function current() {
    var act = '';
    try { act = (window.QD.load().profile || {}).activity || ''; } catch (e) {}
    var d = byName(act);
    if (d) return d;
    return neutralDef(act);
  }

  /* شاشة أنواع الأنشطة: 78 نوع، بحث، عائلات، وكل نوع بيعرض اللي بيجيبه */
  function picker() {
    var q = (window.__vQ || '').trim();
    var fam = window.__vFam || 'all';
    var list = DEFS.filter(function (d) {
      if (fam !== 'all' && d.fam !== fam) return false;
      if (q && (d.name + ' ' + d.famName).indexOf(q) < 0) return false;
      return true;
    });
    var ready = DEFS.filter(function (d) { return d.status === 'ready'; }).length;
    var chips = '<div class="qchips"><button class="qchip' + (fam === 'all' ? ' on' : '') + '" data-vfam="all">الكل (' + fmt(DEFS.length) + ')</button>' +
      Object.keys(FAM).map(function (k) {
        var n = DEFS.filter(function (d) { return d.fam === k; }).length;
        return '<button class="qchip' + (fam === k ? ' on' : '') + '" data-vfam="' + k + '">' + FAM[k].ic + ' ' + FAM[k].name + ' (' + fmt(n) + ')</button>';
      }).join('') + '</div>';

    var rows = list.map(function (d) {
      var on = current().id === d.id;
      return '<tr' + (on ? ' style="background:rgba(255,199,0,.07)"' : '') + '>' +
        '<td class="num mono" style="width:44px">' + fmt(d.n) + '</td>' +
        '<td><span style="font-size:16px;margin-inline-end:6px">' + d.ic + '</span><b>' + esc(d.name) + '</b>' +
        (on ? ' <span class="tag ok">نوعك الحالي</span>' : '') + '</td>' +
        '<td style="font-size:11.5px;color:var(--muted)">' + esc(d.famName) + '</td>' +
        '<td style="font-size:11.5px">' + esc(d.coreName) + '</td>' +
        '<td style="font-size:11.5px;color:var(--dim)">' + d.fields.slice(0, 3).join(' · ') + '</td>' +
        '<td>' + (d.status === 'ready' ? '<span class="tag ok">متسلّم</span>' : '<span class="tag warn">قيد التسليم</span>') + '</td>' +
        '<td><button class="btn sm" data-vpick="' + d.id + '">' + (on ? 'مختار' : 'اختار') + '</button></td></tr>';
    }).join('');

    return '<div class="panel"><div class="panel-head"><h2>أنواع الأنشطة</h2><div class="spacer"></div>' +
      '<span class="chip gold">' + fmt(ready) + ' من ' + fmt(DEFS.length) + ' متسلّم</span>' +
      '<span class="chip">7 عائلات</span></div>' +
      '<div style="padding:12px 14px;border-bottom:1px solid var(--line)"><input class="input" id="vSearch" placeholder="دوّر على نوع نشاط…" value="' + esc(q) + '"></div>' +
      '<div style="padding:10px 14px">' + chips + '</div>' +
      '<div class="tbl-wrap" style="max-height:none"><table><thead><tr><th>#</th><th>النوع</th><th>العائلة</th><th>المحرك</th><th>حقول خاصة</th><th>الحالة</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
      '<div style="padding:12px 14px;border-top:1px solid var(--line);font-size:11.5px;color:var(--dim);line-height:1.8">' +
      'كل نوع = تعريف: حقول + شاشات + تقارير + قواعد قرار. الإطار واحد والمحرك واحد — النوع الجديد تعريف مش كود. ' +
      'المحركات: بيع ومخزون · مواعيد وطابور · تذاكر شغل · مدة وعودة وتأمين · مجموعات وحضور · عقود وحجوزات.</div></div>' +
      '<div id="vDetail"></div>';
  }

  function detail(id) {
    var d = byId(id);
    if (!d) return '';
    return '<div class="panel" style="margin-top:14px"><div class="panel-head"><h2>' + d.ic + ' ' + esc(d.name) + '</h2><div class="spacer"></div>' +
      '<span class="chip">' + esc(d.famName) + '</span><span class="chip gold">' + esc(d.coreName) + '</span></div>' +
      '<div style="padding:14px;display:grid;grid-template-columns:repeat(3,1fr);gap:12px">' +
      '<div><div class="mono" style="color:var(--gold);margin-bottom:6px">حقول خاصة</div><div style="font-size:12.5px;line-height:1.9">' + d.fields.map(function (f) { return '• ' + esc(f); }).join('<br>') + '</div></div>' +
      '<div><div class="mono" style="color:var(--gold);margin-bottom:6px">شاشات</div><div style="font-size:12.5px;line-height:1.9">' + d.screens.map(function (s) { return '• ' + esc(s); }).join('<br>') + '</div></div>' +
      '<div><div class="mono" style="color:var(--gold);margin-bottom:6px">قواعد قرار</div><div style="font-size:12.5px;line-height:1.9">' + d.rules.map(function (s) { return '• ' + esc(s); }).join('<br>') + '</div></div>' +
      '</div>' +
      '<div style="padding:0 14px 14px;font-size:11.5px;color:var(--dim)">التقارير: ' + d.reports.join(' · ') + '</div></div>';
  }

  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  function bindPicker() {
    var s = document.getElementById('vSearch');
    if (s) s.oninput = function () { window.__vQ = this.value; var v = this.value; repaint(); var n = document.getElementById('vSearch'); if (n) { n.focus(); n.value = v; } };
    document.querySelectorAll('[data-vfam]').forEach(function (b) {
      b.onclick = function () { window.__vFam = this.getAttribute('data-vfam'); repaint(); };
    });
    document.querySelectorAll('[data-vpick]').forEach(function (b) {
      b.onclick = function () {
        var id = this.getAttribute('data-vpick'), d = byId(id);
        var D = window.QD.load();
        D.profile = D.profile || {};
        D.profile.activity = d.name;
        D.profile.typeId = d.id;
        window.QD.save(D);
        window.__vOpen = id;
        repaint();
      };
    });
  }
  function repaint() {
    var host = document.getElementById('vTypesHost');
    if (!host) return;
    host.innerHTML = picker() + (window.__vOpen ? detail(window.__vOpen) : '');
    bindPicker();
  }


  /* ===== اختيار النوع جوه معالج الإعداد: كل الأنواع، بحث، عائلات، و«نشاط تاني» في الآخر ===== */
  var TC = { q: '', fam: 'all', sel: '' };
  function tcList() {
    var q = (TC.q || '').trim();
    var seen = {}, out = DEFS.filter(function (d) {
      var key = String(d.name || '').trim().replace(/\s+/g, ' ');
      if (seen[key]) return false;
      seen[key] = 1;
      if (TC.fam !== 'all' && d.fam !== TC.fam) return false;
      if (q && (d.name + ' ' + d.famName).indexOf(q) < 0) return false;
      return true;
    });
    if (!out.length) return '<div style="padding:16px;color:var(--text-2);font-size:12.5px">مفيش نوع بالاسم ده — جرّب كلمة تانية أو اختار «نشاط تاني» تحت.</div>';
    var total = out.length;
    if (!q && TC.fam === 'all') out = out.slice(0, 24);
    return out.map(function (d) {
      var on = TC.sel === d.name;
      return '<button type="button" class="tc-item' + (on ? ' on' : '') + '" data-tc="' + d.id + '">' +
        '<span class="tc-ic">' + esc((d.name || '').trim().charAt(0)) + '</span>' +
        '<span class="tc-nm">' + esc(d.name) + '</span>' +
        '<span class="tc-fm">' + esc(d.famName) + '</span></button>';
    }).join('') + (!q && TC.fam === 'all' && total > out.length
      ? '<div style="padding:12px 14px;color:var(--text-2);font-size:12.5px;line-height:1.8">دي أشهر الأنشطة. اكتب اسم نشاطك في البحث أو اختار مجموعة عشان تشوف الباقي (' + fmt(total) + ' نشاط).</div>' : '');
  }
  function chooseHtml(selName) {
    TC.sel = selName || TC.sel || '';
    var chips = '<button type="button" class="qchip' + (TC.fam === 'all' ? ' on' : '') + '" data-tcfam="all">الكل (' + fmt(DEFS.length) + ')</button>' +
      Object.keys(FAM).map(function (k) {
        return '<button type="button" class="qchip' + (TC.fam === k ? ' on' : '') + '" data-tcfam="' + k + '">' + esc(FAM[k].name) + '</button>';
      }).join('');
    return '<div id="tcWrap">' +
      '<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:8px">' +
      '<div style="font-size:12px;color:var(--text-2)">النشاط</div>' +
      '<span class="chip gold" id="tcSel">' + (TC.sel ? esc(TC.sel) : 'لسه مختارش') + '</span>' +
      '<span class="chip">' + fmt(DEFS.length) + ' نوع</span></div>' +
      '<input class="input" id="tcSearch" placeholder="دوّر على نوع نشاط… (بقالة، صيدلية، ورشة، كافيه…)" value="' + esc(TC.q) + '" style="margin-bottom:8px">' +
      '<div class="qchips" style="margin-bottom:8px">' + chips + '</div>' +
      '<div id="tcList" class="tc-list">' + tcList() + '</div>' +
      '<button type="button" class="tc-other" data-tcother="1">+ نشاط تاني — مش في القايمة</button>' +
      '</div>';
  }

  /* ===== «نشاط تاني — مش في القايمة»: المستخدم يكتب نشاطه، والتطبيق يستنتج عائلة الشغل ===== */
  var GUESS = [
    { fam: 'health', words: ['عيادة', 'عياده', 'دكتور', 'طبيب', 'مستشفى', 'معمل', 'تحاليل', 'أشعة', 'اشعه', 'صيدلية', 'صيدليه', 'علاج', 'أسنان', 'اسنان', 'نظارات', 'بصريات', 'تغذية', 'تغذيه'] },
    { fam: 'food', words: ['مطعم', 'كافيه', 'كافي', 'قهوة', 'قهوه', 'مخبز', 'فرن', 'حلويات', 'جزارة', 'جزاره', 'دواجن', 'أسماك', 'اسماك', 'خضار', 'فاكهة', 'عصائر', 'آيس', 'ايس', 'أكل', 'اكل', 'شاورما', 'فول', 'فلافل'] },
    { fam: 'edu', words: ['مدرسة', 'مدرسه', 'حضانة', 'حضانه', 'روضة', 'روضه', 'دروس', 'كورس', 'كورسات', 'تعليم', 'تدريب', 'نادي', 'نادى', 'جيم', 'سباحة', 'سباحه', 'قيادة', 'قياده', 'سنتر', 'مركز تعليمي'] },
    { fam: 'logi', words: ['تأجير', 'تاجير', 'شحن', 'توصيل', 'نقل', 'فندق', 'شقق', 'قاعة', 'قاعه', 'أفراح', 'افراح', 'معدات', 'سيارات للإيجار', 'غاز'] },
    { fam: 'corp', words: ['مكتب', 'شركة', 'شركه', 'محاماة', 'محاماه', 'محاسب', 'عقارات', 'استيراد', 'تصدير', 'تسويق', 'سياحة', 'مقاولات', 'تصنيع'] },
    { fam: 'service', words: ['ورشة', 'ورشه', 'صيانة', 'صيانه', 'تصليح', 'كهرباء', 'سباكة', 'سباكه', 'نجارة', 'نجاره', 'حدادة', 'حداده', 'تكييف', 'مغسلة', 'مغسله', 'كوافير', 'صالون', 'سبا', 'مساج', 'طباعة', 'طباعه', 'تصوير', 'استوديو', 'تنظيف'] }
  ];
  function guessFamily(name) {
    var s = String(name || '');
    for (var i = 0; i < GUESS.length; i++) {
      for (var j = 0; j < GUESS[i].words.length; j++) {
        if (s.indexOf(GUESS[i].words[j]) > -1) return GUESS[i].fam;
      }
    }
    return 'retail';
  }
  function openOther(onPick, paint) {
    var host = document.getElementById('suActHost') || document.getElementById('tcWrap');
    if (!host) return;
    var fam = 'retail';
    var box = document.createElement('div');
    box.className = 'field';
    box.id = 'tcOtherBox';
    box.innerHTML = '<label>اسم نشاطك</label>' +
      '<input class="input" id="tcOtherName" placeholder="مثال: محل بلايستيشن، مغسلة سجاد، سنتر تحفيظ…">' +
      '<div id="tcOtherGuess" style="font-size:11.5px;color:var(--dim);margin-top:6px">اكتب اسم نشاطك وهقولك الشاشات اللي هنمشي عليها.</div>' +
      '<button type="button" class="btn primary" id="tcOtherOk" style="margin-top:8px">كمّل بالنشاط ده</button>';
    host.appendChild(box);
    var nameEl = box.querySelector('#tcOtherName');
    var guessEl = box.querySelector('#tcOtherGuess');
    function repaintGuess() {
      var n = (nameEl.value || '').trim();
      if (!n) { guessEl.textContent = 'اكتب اسم نشاطك وهقولك الشاشات اللي هنمشي عليها.'; return; }
      fam = guessFamily(n);
      var f = FAM[fam] || FAM.retail;
      var core = CORES[f.core] || CORES.retail;
      guessEl.innerHTML = 'هنمشي على شاشات <b>' + core.name + '</b> — ' + core.screens.slice(0, 4).join(' · ') +
        '.<br>لو الشاشات مش مناسبة، اختار نشاط قريب من القايمة.';
    }
    nameEl.oninput = repaintGuess;
    nameEl.focus();
    box.querySelector('#tcOtherOk').onclick = function () {
      var n = (nameEl.value || '').trim();
      if (n.length < 2) { nameEl.focus(); guessEl.textContent = 'اكتب اسم النشاط الأول (حرفين على الأقل).'; return; }
      fam = guessFamily(n);
      var f = FAM[fam] || FAM.retail;
      TC.sel = n;
      try { if (paint) paint(); } catch (eP) {}
      if (onPick) onPick({ id: '', name: n, famName: f.name, core: f.core });
    };
  }

  function bindChoose(onPick) {
    var wrap = document.getElementById('tcWrap');
    if (!wrap) return;
    function paint() {
      var l = document.getElementById('tcList');
      if (l) l.innerHTML = tcList();
      var s = document.getElementById('tcSel');
      if (s) s.textContent = TC.sel || 'لسه مختارش';
      document.querySelectorAll('[data-tcfam]').forEach(function (b) {
        b.classList.toggle('on', b.getAttribute('data-tcfam') === TC.fam);
      });
      document.querySelectorAll('[data-tc]').forEach(function (b) {
        var d = byId(b.getAttribute('data-tc'));
        b.classList.toggle('on', !!d && d.name === TC.sel);
        b.onclick = function () {
          var dd = byId(b.getAttribute('data-tc'));
          if (!dd) return;
          TC.sel = dd.name;
          paint();
          if (onPick) onPick(dd);
        };
      });
      var oth = document.querySelector('[data-tcother]');
      if (oth) oth.onclick = function () { openOther(onPick, paint); };
    }
    var inp = document.getElementById('tcSearch');
    if (inp) inp.oninput = function () { TC.q = this.value; var v = this.value; paint(); var n = document.getElementById('tcSearch'); if (n) { n.value = v; n.focus(); } };
    document.querySelectorAll('[data-tcfam]').forEach(function (b) {
      b.onclick = function () { TC.fam = b.getAttribute('data-tcfam'); paint(); };
    });
    paint();
  }

  window.QVerticals = {
    all: DEFS, families: FAM, cores: CORES, current: current, byId: byId,
    picker: picker, detail: detail, bindPicker: bindPicker, repaint: repaint,
    chooseHtml: chooseHtml, bindChoose: bindChoose
  };
})();
