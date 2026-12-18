/* QARAR 2 — قاموس الأدوية الأوفلاين: أسماء تجارية شائعة في مصر + المادة الفعالة + الشكل + الجرعة + المدة + قبل/بعد الأكل.
   ده قاموس مرجعي شائع مش استشارة طبية — والدكتور هو اللي بيأكد كل سطر. */
(function () {
  var D = [
    { id: 'para500', brand: 'بانادول', alt: 'براسيتامول', active: 'باراسيتامول (Paracetamol)', cls: 'مسكن وخافض حرارة', form: 'أقراص 500 مجم',
      adult: 'قرص كل 6 ساعات — أقصى 4 جرعات في اليوم (4 جم)', dur: 5, food: 'بعد الأكل أو معه', tags: ['سخونة', 'صداع', 'برد', 'التهاب حلق', 'ألم'],
      peds: null, warn: 'ممنوع مع أمراض كبد شديدة أو مع كحول. راجع الجرعة لو بياخد أدوية تانية.' },
    { id: 'parasyp', brand: 'تيمبرا شراب', alt: 'باراسيتامول شراب', active: 'باراسيتامول (Paracetamol)', cls: 'مسكن وخافض حرارة', form: 'شراب 120 مجم / 5 مل',
      adult: '10–20 مل كل 6 ساعات', dur: 5, food: 'بعد الأكل أو معه', tags: ['سخونة', 'برد', 'صداع', 'ألم'],
      peds: { mgPerKg: 15, times: 4, mgPerMl: 24, maxDayMgKg: 60, minAge: 0 }, warn: 'السقف 60 مجم/كجم في اليوم — متعدّيهوش.' },
    { id: 'brufen400', brand: 'بروفين', alt: 'أيبوبروفين', active: 'أيبوبروفين (Ibuprofen)', cls: 'مسكن ومضاد التهاب', form: 'أقراص 400 مجم',
      adult: 'قرص كل 8 ساعات بعد الأكل — أقصى 3 جرعات في اليوم', dur: 3, food: 'بعد الأكل بالضرورة', tags: ['صداع', 'ألم', 'سخونة', 'مغص'],
      peds: null, warn: 'ممنوع في قرحة المعدة أو مشاكل الكلى. مش للأطفال أقل من 6 شهور.' },
    { id: 'brufensyp', brand: 'بروفين شراب', alt: 'أيبوبروفين شراب', active: 'أيبوبروفين (Ibuprofen)', cls: 'مسكن ومضاد التهاب', form: 'شراب 100 مجم / 5 مل',
      adult: '20 مل كل 8 ساعات', dur: 3, food: 'بعد الأكل', tags: ['سخونة', 'ألم', 'صداع'],
      peds: { mgPerKg: 10, times: 3, mgPerMl: 20, maxDayMgKg: 30, minAge: 0.5 }, warn: 'يتاخد بعد الأكل — وممنوع لو فيه جفاف شديد.' },
    { id: 'amox500', brand: 'أموكسيل', alt: 'أموكسيسيلين', active: 'أموكسيسيلين (Amoxicillin)', cls: 'مضاد حيوي', form: 'كبسولات 500 مجم',
      adult: 'كبسولة كل 8 ساعات لمدة 7 أيام', dur: 7, food: 'قبل الأكل أو بعده', tags: ['التهاب حلق', 'التهاب أذن', 'التهاب رئوي', 'التهاب لوزتين'],
      peds: null, warn: 'لازم تكمل الكورس كامل. ممنوع لو فيه حساسية بنسلين.' },
    { id: 'amoxsyp', brand: 'أموكسيل شراب', alt: 'أموكسيسيلين شراب', active: 'أموكسيسيلين (Amoxicillin)', cls: 'مضاد حيوي', form: 'شراب 250 مجم / 5 مل',
      adult: '10 مل كل 8 ساعات', dur: 7, food: 'قبل الأكل أو بعده', tags: ['التهاب حلق', 'التهاب أذن', 'التهاب رئوي'],
      peds: { mgPerKg: 15, times: 3, mgPerMl: 50, maxDayMgKg: 75, minAge: 0 }, warn: 'كورس كامل 7 أيام — ممنوع مع حساسية البنسلين.' },
    { id: 'aug625', brand: 'أوجمنتين', alt: 'أموكسيسيلين + كلافولانيك', active: 'أموكسيسيلين/كلافولانيك (Co-amoxiclav)', cls: 'مضاد حيوي', form: 'أقراص 625 مجم',
      adult: 'قرص كل 12 ساعة لمدة 7 أيام', dur: 7, food: 'مع الأكل — بيقلل اضطراب المعدة', tags: ['التهاب حلق', 'التهاب أذن', 'التهاب رئوي', 'التهاب مسالك'],
      peds: null, warn: 'ممنوع مع حساسية بنسلين. الأكل معاه بيقلل الإسهال.' },
    { id: 'zith500', brand: 'زيثروماكس', alt: 'أزيثرومايسين', active: 'أزيثرومايسين (Azithromycin)', cls: 'مضاد حيوي', form: 'أقراص 500 مجم',
      adult: 'قرص مرة واحدة في اليوم لمدة 3 أيام', dur: 3, food: 'قبل الأكل بساعة أو بعده بساعتين', tags: ['التهاب رئوي', 'التهاب حلق', 'التهاب شعبي'],
      peds: null, warn: '3 أيام بس — الكورس القصير ده كفاية.' },
    { id: 'flagyl500', brand: 'فلاجيل', alt: 'ميترونيدازول', active: 'ميترونيدازول (Metronidazole)', cls: 'مضاد حيوي وطفيليات', form: 'أقراص 500 مجم',
      adult: 'قرص كل 8 ساعات لمدة 5–7 أيام', dur: 7, food: 'بعد الأكل بالضرورة', tags: ['نزلة معوية', 'دوسنتاريا', 'إسهال'],
      peds: null, warn: 'ممنوع مع أي كحول. الطعم معدني وده طبيعي.' },
    { id: 'losec20', brand: 'لوسيك', alt: 'أوميبرازول', active: 'أوميبرازول (Omeprazole)', cls: 'معدة وحموضة', form: 'كبسولات 20 مجم',
      adult: 'كبسولة قبل الفطار بنص ساعة لمدة 14 يوم', dur: 14, food: 'قبل الأكل بنص ساعة', tags: ['حموضة', 'التهاب معدة', 'قولون', 'مغص'],
      peds: null, warn: 'قبل الأكل — لو أخدته بعد الأكل مفعوله بيقل.' },
    { id: 'ventolin', brand: 'فينتولين', alt: 'سالبوتامول', active: 'سالبوتامول (Salbutamol)', cls: 'تنفسي', form: 'بخاخ 100 ميكروجرام',
      adult: 'بخة عند اللزوم — أقصى 4 مرات في اليوم', dur: 7, food: 'مش مرتبط بالأكل', tags: ['كحة', 'أزمة', 'التهاب شعبي', 'صفير'],
      peds: { fixed: 'بخة مع سبيسر عند اللزوم — للأطفال حسب رأي الطبيب' }, warn: 'لو محتاجه أكتر من 4 مرات في اليوم، ده علامة إن الحالة مش مضبوطة.' },
    { id: 'claritine', brand: 'كلاريتين', alt: 'لوراتادين', active: 'لوراتادين (Loratadine)', cls: 'مضاد هيستامين', form: 'أقراص 10 مجم',
      adult: 'قرص مرة واحدة في اليوم', dur: 7, food: 'قبل الأكل أو بعده', tags: ['حساسية', 'برد', 'رشح', 'كحة'],
      peds: null, warn: 'مش بيسبب نعاس غالبًا، بس راجع لو الطفل أقل من سنتين.' },
    { id: 'zyrtec', brand: 'زيرتك', alt: 'سيتريزين', active: 'سيتريزين (Cetirizine)', cls: 'مضاد هيستامين', form: 'أقراص 10 مجم',
      adult: 'قرص مرة واحدة في اليوم', dur: 7, food: 'قبل الأكل أو بعده', tags: ['حساسية', 'رشح', 'برد', 'هرش'],
      peds: null, warn: 'ممكن يعمل نعاس خفيف — خد بالك في السواقة.' },
    { id: 'zyrtecsyp', brand: 'زيرتك شراب', alt: 'سيتريزين شراب', active: 'سيتريزين (Cetirizine)', cls: 'مضاد هيستامين', form: 'شراب 5 مجم / 5 مل',
      adult: '10 مل مرة واحدة في اليوم', dur: 7, food: 'قبل الأكل أو بعده', tags: ['حساسية', 'رشح', 'برد', 'هرش'],
      peds: { mgPerKg: 0.25, times: 1, mgPerMl: 1, maxDayMgKg: 0.5, minAge: 2 }, warn: 'مش للأطفال أقل من سنتين من غير رأي طبيب.' },
    { id: 'histazine', brand: 'هيستازين', alt: 'كلورفينيرامين', active: 'كلورفينيرامين (Chlorpheniramine)', cls: 'مضاد هيستامين', form: 'أقراص 4 مجم',
      adult: 'قرص كل 8 ساعات', dur: 5, food: 'بعد الأكل', tags: ['برد', 'رشح', 'كحة', 'حساسية'],
      peds: null, warn: 'بينوّم — متسوقش عربية بعد الجرعة.' },
    { id: 'ors', brand: 'ريهيدران', alt: 'محلول معالجة الجفاف ORS', active: 'أملاح الجفاف (ORS)', cls: 'جفاف', form: 'أكياس 20.5 جم / لتر',
      adult: 'كيس على لتر ميه — اشرب طول اليوم', dur: 3, food: 'مش مرتبط بالأكل', tags: ['نزلة معوية', 'إسهال', 'ترجيع', 'جفاف'],
      peds: { fixed: 'كيس على لتر ميه — معلقة صغيرة كل شوية بعد كل إسهال' }, warn: 'المحلول يتحفظ في التلاجة 24 ساعة بالكتير، وبعدها يتكب.' },
    { id: 'zinc', brand: 'زنك شراب', alt: 'زنك', active: 'زنك (Zinc)', cls: 'مكمل', form: 'شراب 20 مجم / 5 مل',
      adult: '5 مل مرة واحدة في اليوم', dur: 14, food: 'بعد الأكل', tags: ['نزلة معوية', 'إسهال'],
      peds: { fixed: '20 مجم مرة واحدة في اليوم لمدة 14 يوم — للأطفال أقل من 6 شهور 10 مجم' }, warn: 'بيقصّر مدة الإسهال — لازم يكمل 14 يوم.' },
    { id: 'motilium', brand: 'موتيليوم', alt: 'دومبيريدون', active: 'دومبيريدون (Domperidone)', cls: 'معدة وترجيع', form: 'أقراص 10 مجم',
      adult: 'قرص قبل الأكل بـ20 دقيقة — أقصى 3 مرات في اليوم', dur: 3, food: 'قبل الأكل بـ20 دقيقة', tags: ['ترجيع', 'غثيان', 'نزلة معوية', 'حموضة'],
      peds: null, warn: 'أقصى مدة أسبوع — ولو فيه مشاكل في القلب راجع الطبيب.' },
    { id: 'cataflam', brand: 'كتافلام', alt: 'ديكلوفيناك', active: 'ديكلوفيناك (Diclofenac)', cls: 'مسكن ومضاد التهاب', form: 'أقراص 50 مجم',
      adult: 'قرص كل 8 ساعات بعد الأكل — أقصى 3 جرعات في اليوم', dur: 3, food: 'بعد الأكل بالضرورة', tags: ['ألم', 'صداع', 'مغص'],
      peds: null, warn: 'ممنوع في قرحة المعدة ومشاكل الكلى.' },
    { id: 'solupred', brand: 'سولوبريد', alt: 'بريدنيزولون', active: 'بريدنيزولون (Prednisolone)', cls: 'كورتيزون', form: 'أقراص 5 مجم',
      adult: 'حسب رأي الطبيب — غالبًا قرص في الصبح بعد الفطار', dur: 5, food: 'بعد الفطار', tags: ['حساسية', 'أزمة', 'التهاب'],
      peds: null, warn: 'بيتوقف بالتدريج ومش بيتقطع مرة واحدة.' },
    { id: 'suprax', brand: 'سوبراكس', alt: 'سيفيكسيم', active: 'سيفيكسيم (Cefixime)', cls: 'مضاد حيوي', form: 'أقراص 400 مجم',
      adult: 'قرص مرة واحدة في اليوم لمدة 7 أيام', dur: 7, food: 'قبل الأكل أو بعده', tags: ['التهاب مسالك', 'التهاب أذن', 'التهاب حلق'],
      peds: null, warn: 'لازم كورس كامل — وممنوع مع حساسية السيفالوسبورين.' },
    { id: 'klacid', brand: 'كلاسيد', alt: 'كلاريثروميسين', active: 'كلاريثروميسين (Clarithromycin)', cls: 'مضاد حيوي', form: 'أقراص 500 مجم',
      adult: 'قرص كل 12 ساعة لمدة 7 أيام', dur: 7, food: 'قبل الأكل أو بعده', tags: ['التهاب رئوي', 'التهاب حلق', 'التهاب معدة'],
      peds: null, warn: 'بيرفع تفاعلات أدوية كتير — قول للطبيب كل الأدوية اللي بتاخدها.' },
    { id: 'fucidin', brand: 'فيوسيدين', alt: 'حمض الفيوسيديك', active: 'فيوسيديك أسيد (Fusidic acid)', cls: 'موضعي', form: 'مرهم 2٪',
      adult: 'دهان طبقة رقيقة على المكان المصاب مرتين في اليوم', dur: 7, food: 'مش مرتبط بالأكل', tags: ['التهاب جلد', 'جرح', 'دمامل'],
      peds: null, warn: 'للاستخدام الخارجي بس.' },
    { id: 'betadine', brand: 'بيتادين غرغرة', alt: 'بوفيدون أيودين', active: 'بوفيدون أيودين (Povidone iodine)', cls: 'موضعي', form: 'غرغرة 1٪',
      adult: 'غرغرة 3 مرات في اليوم — متفطرش', dur: 5, food: 'بعد الأكل', tags: ['التهاب حلق', 'التهاب لوزتين'],
      peds: null, warn: 'ممنوع مع مشاكل الغدة الدرقية.' },
    { id: 'strepsils', brand: 'ستربسلز', alt: 'أقراص استحلاب', active: 'مطهر للحلق (Antiseptic lozenge)', cls: 'موضعي', form: 'أقراص استحلاب',
      adult: 'قرص استحلاب كل 3 ساعات — أقصى 8 في اليوم', dur: 5, food: 'بعد الأكل', tags: ['التهاب حلق', 'زور'],
      peds: null, warn: 'مش للأطفال أقل من 6 سنين (خطر الشرق).' },
    { id: 'buscopan', brand: 'بوسكوبان', alt: 'هيوسين', active: 'هيوسين بيوتيل بروميد (Hyoscine)', cls: 'مغص وقولون', form: 'أقراص 10 مجم',
      adult: 'قرص كل 8 ساعات عند المغص', dur: 3, food: 'قبل الأكل', tags: ['مغص', 'قولون', 'ألم بطن'],
      peds: null, warn: 'ممنوع في انسداد الأمعاء أو الجلوكوما.' },
    { id: 'saline', brand: 'سلاين نازال', alt: 'محلول ملح للأنف', active: 'كلوريد صوديوم 0.9٪ (Saline)', cls: 'أنف', form: 'بخاخ 0.9٪',
      adult: 'بختين في كل فتحة أنف 3 مرات في اليوم', dur: 7, food: 'مش مرتبط بالأكل', tags: ['برد', 'رشح', 'حساسية', 'أنف'],
      peds: { fixed: 'بختين في كل فتحة أنف قبل الرضاعة' }, warn: 'آمن للأطفال — بيغسل الأنف بس.' }
  ];

  var DXWARN = {
    'نزلة معوية': 'لو استمر الإسهال أكتر من 3 أيام، أو ظهر دم في البراز، أو علامات جفاف (قلة بول، عطش شديد، عيون غايبة) — ارجع فورًا.',
    'برد': 'لو الحرارة عدّت 39، أو الكحة زادت عن 5 أيام، أو ظهر ضيق نفس — ارجع فورًا.',
    'صداع': 'لو الصداع شديد ومستمر، أو معاه ترجيع متكرر أو تشوش نظر أو تنميل — ارجع فورًا.',
    'التهاب حلق': 'لو الحلق منع البلع أو ظهر صديد على اللوز أو حرارة عالية 3 أيام — ارجع فورًا.',
    'كحة': 'لو الكحة مصحوبة بضيق نفس أو صفير أو كحة دم — ارجع فورًا.',
    'حساسية': 'لو ظهر تورم في الوش أو الشفايف أو صعوبة تنفس — ده طوارئ، روح أقرب مستشفى.',
    'حموضة': 'لو الألم في أعلى المعدة مستمر أو فيه ترجيع دم — ارجع فورًا.',
    'مغص': 'لو الألم ثابت في ناحية واحدة وبيزيد، أو معاه حرارة — ارجع فورًا.',
    'سخونة': 'لو الحرارة مستمرة أكتر من 3 أيام أو ظهر طفح جلدي — ارجع فورًا.'
  };

  function list() { return D; }
  function byId(id) { for (var i = 0; i < D.length; i++) if (D[i].id === id) return D[i]; return null; }

  function find(q) {
    q = String(q || '').trim();
    if (!q) return D.slice(0, 12);
    return D.filter(function (d) {
      return (d.brand + ' ' + d.alt + ' ' + d.active + ' ' + d.form + ' ' + d.tags.join(' ')).toLowerCase().indexOf(q.toLowerCase()) > -1;
    }).slice(0, 12);
  }

  function suggest(dx, age) {
    var s = String(dx || '').trim();
    if (!s) return [];
    var child = age != null && age !== '' && Number(age) < 12;
    var hits = D.filter(function (d) {
      return d.tags.some(function (t) { return s.indexOf(t) > -1 || t.indexOf(s) > -1; });
    });
    /* الطفل: أشكال الشراب بس (مفيش أقراص للكبار على روشتة طفل) — والكبير بالأقراص الأول */
    if (child) hits = hits.filter(function (d) { return !!d.peds; });
    hits.sort(function (a, b) {
      var ap = a.peds ? 1 : 0, bp = b.peds ? 1 : 0;
      return child ? (bp - ap) : (ap - bp);
    });
    var seen = {}, out = [];
    hits.forEach(function (d) {
      var k = d.active.split('(')[0];
      if (seen[k]) return;
      seen[k] = 1; out.push(d);
    });
    return out.slice(0, 6);
  }

  function estWeight(ageY) {
    if (ageY == null || isNaN(ageY)) return null;
    if (ageY <= 0) return 3.5;
    if (ageY <= 12) return Math.round(ageY * 2 + 8);
    return 60;
  }

  /* جرعة الطفل محسوبة بالوزن (أو مقدرة من السن) مع سقف واضح */
  function dose(drug, ageY, weightKg) {
    var age = ageY === '' || ageY == null ? null : Number(ageY);
    var w = Number(weightKg) || estWeight(age);
    var isChild = age != null && age < 12;
    if (!isChild) return { line: drug.adult, note: '', child: false };
    var p = drug.peds;
    if (!p) return { line: drug.adult, note: 'الجرعة دي للكبار — الطفل محتاج شكل شراب أو رأي طبيب في الجرعة.', child: true };
    if (p.fixed) return { line: p.fixed, note: '', child: true };
    if (age != null && age < (p.minAge || 0)) return { line: 'مش مخصص للسن ده — راجع الطبيب.', note: '', child: true };
    if (!w) return { line: 'محتاج وزن الطفل عشان أحسب الجرعة.', note: '', child: true };
    var perDose = w * p.mgPerKg;
    var dayMax = w * p.maxDayMgKg;
    var ml = perDose / p.mgPerMl;
    var mlR = Math.round(ml * 2) / 2;
    var gap = Math.round(24 / p.times);
    return {
      line: mlR + ' مل كل ' + gap + ' ساعات (الوزن ' + Math.round(w) + ' كجم)',
      note: 'السقف في اليوم ' + Math.round(dayMax) + ' مجم = ' + Math.round((dayMax / p.mgPerMl) * 2) / 2 + ' مل، وأقصى ' + p.times + ' جرعات.',
      child: true, ml: mlR, weight: Math.round(w)
    };
  }

  function dxWarn(dx) {
    var s = String(dx || '');
    var keys = Object.keys(DXWARN);
    for (var i = 0; i < keys.length; i++) if (s.indexOf(keys[i]) > -1) return DXWARN[keys[i]];
    return 'لو الأعراض زادت أو ظهرت علامة غريبة، ارجع للعيادة فورًا.';
  }

  window.QDrugs = { list: list, byId: byId, find: find, suggest: suggest, dose: dose, dxWarn: dxWarn, estWeight: estWeight, DISCLAIMER: 'قاموس مرجعي للأدوية الشائعة في مصر — مش استشارة طبية. الدكتور هو اللي بيأكد الجرعة والمدة.' };
})();
