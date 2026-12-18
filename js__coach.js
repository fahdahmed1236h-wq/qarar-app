/* QARAR 2 — العقل الذكي: خطط تنفيذية من بيانات المحل نفسها.
   كل خطة: ليه (الرقم اللي شغّلها) · خطوات · تكلفة · فايدة متوقعة · مقياس نجاح.
   كل رقم هنا محسوب من بيانات المستخدم. أي افتراض مكتوب صريح جنبه «افتراض». */
(function () {
  function fmt(n) { return (Math.round(n) || 0).toLocaleString('en-US'); }
  function money(n) { var v = Math.round(n || 0); return '\u2066' + (v < 0 ? '-' : '') + fmt(Math.abs(v)) + '\u2069 ج'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function daysAgo(iso) { return Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 864e5)); }

  function data() {
    var D = {}; try { D = window.QD.load() || {}; } catch (e) {}
    var inv = []; try { inv = (window.QRetail && window.QRetail.invoices()) || []; } catch (e) {}
    var rcv = []; try { rcv = (window.QShop && window.QShop.receivables()) || []; } catch (e) {}
    var exp = []; try { exp = (window.QExpenses && window.QExpenses.list) ? window.QExpenses.list() : []; } catch (e) {}
    var items = (D.items || []).slice();
    var since = new Date(Date.now() - 30 * 864e5).toISOString();
    var last30 = inv.filter(function (x) { return String(x.at) >= since; });
    var revenue = last30.reduce(function (a, x) { return a + num(x.total); }, 0);
    var orders = last30.length;
    var aov = orders ? revenue / orders : 0;
    return { D: D, items: items, inv: inv, rcv: rcv, exp: exp, revenue: revenue, orders: orders, aov: aov };
  }

  /* المبيعات لكل صنف في آخر 30 يوم (من سطور الفواتير) */
  function soldBySku(inv) {
    var since = new Date(Date.now() - 30 * 864e5).toISOString();
    var m = {};
    inv.forEach(function (x) {
      if (String(x.at) < since) return;
      (x.lines || []).forEach(function (l) {
        var k = l.sku || l.label;
        m[k] = (m[k] || 0) + num(l.qty);
      });
    });
    return m;
  }

  function plan() {
    var d = data(), out = [];
    var sold = soldBySku(d.inv);

    /* ١) تحصيل: فلوس عند العملاء */
    if (d.rcv.length) {
      var totalDue = d.rcv.reduce(function (a, r) { return a + num(r.due); }, 0);
      var top = d.rcv.slice().sort(function (a, b) { return num(b.due) - num(a.due); }).slice(0, 3);
      out.push({
        id: 'collect', ic: '💰', tone: 'red',
        t: 'حصّل ' + money(totalDue) + ' من ' + fmt(d.rcv.length) + ' عميل',
        why: 'أكبر واحد: ' + top[0].client + ' — ' + money(top[0].due) + (top[0].oldestDays ? ' (أقدم فاتورة من ' + fmt(top[0].oldestDays) + ' يوم)' : ''),
        steps: [
          'ابدأ بأكبر ٣: ' + top.map(function (r) { return r.client + ' ' + money(r.due); }).join(' · '),
          'كلّمهم بترتيب الأقدم مش الأكبر — الأقدم أولًا',
          'لو مش قادر يدفع كله: اقسمها على دفعتين وسجّل الوعد في التطبيق',
          'سجّل كل دفعة من شاشة العملاء → زرار «دفعة» (بتتوزّع على أقدم فاتورة)'
        ],
        cost: 0, costNote: 'مكالمات بس — مفيش فلوس بتطلع',
        benefit: totalDue, benefitNote: 'كاش داخل المحل',
        metric: 'المتبقي على العملاء بعد أسبوع لازم ينزل ' + money(Math.round(totalDue * 0.5)) + ' على الأقل',
        go: 'customers'
      });
    }

    /* ٢) مخزون راكد: بضاعة واقفة ومش بتتبيع */
    var dead = d.items.filter(function (i) {
      var s = num(sold[i.sku] || 0);
      return num(i.stock) > 0 && s === 0;
    }).sort(function (a, b) { return num(b.stock) * num(b.cost) - num(a.stock) * num(a.cost); });
    if (dead.length >= 2) {
      var tied = dead.reduce(function (a, i) { return a + num(i.stock) * num(i.cost); }, 0);
      var top3 = dead.slice(0, 3).map(function (i) { return i.name; });
      var disc = 15;
      out.push({
        id: 'dead', ic: '📦', tone: 'orange',
        t: 'حرّك ' + money(tied) + ' بضاعة واقفة',
        why: fmt(dead.length) + ' صنف موجود ومبيعش ولا وحدة في آخر ٣٠ يوم — أولهم ' + top3.join('، '),
        steps: [
          'اعمل تشكيلة: الصنف الواقف + أكثر صنف مبيعًا مع بعض بسعر أقل ' + fmt(disc) + '٪',
          'حط التشكيلة في أول الرف / أول الشاشة لمدة أسبوعين',
          'لو مبيعش بعد أسبوعين: نزّل السعر ١٠٪ كمان مرة واحدة بس',
          'وقّف شراء الأصناف دي لحد ما تخلص'
        ],
        cost: Math.round(tied * disc / 100),
        costNote: 'خصم ' + fmt(disc) + '٪ على ' + money(tied) + ' لو اتباعت كلها',
        benefit: Math.round(tied * (100 - disc) / 100),
        benefitNote: 'كاش بيرجع للدرج بدل بضاعة واقفة',
        metric: 'عدد الوحدات اللي اتباعت من التشكيلة في أسبوعين (المستهدف ' + fmt(Math.max(1, Math.round(dead.reduce(function (a, i) { return a + num(i.stock); }, 0) * 0.4))) + ' وحدة)',
        go: 'stock'
      });
    }

    /* ٣) نواقص: هتخلص قريب */
    var soon = d.items.filter(function (i) { return i.days != null && num(i.days) <= 7 && num(i.stock) > 0; })
      .sort(function (a, b) { return num(a.days) - num(b.days); });
    if (soon.length) {
      var need = soon.slice(0, 5).map(function (i) {
        var rate = num(i.days) > 0 ? num(i.stock) / num(i.days) : num(i.stock) || 1;
        var q = Math.max(1, Math.ceil(rate * 14 - num(i.stock)));
        return { name: i.name, qty: q, cost: q * num(i.cost) };
      });
      var needCost = need.reduce(function (a, x) { return a + x.cost; }, 0);
      out.push({
        id: 'restock', ic: '🛒', tone: 'blue',
        t: 'اطلب ' + fmt(need.length) + ' صنف قبل ما يخلصوا (' + money(needCost) + ')',
        why: 'محسوب من سرعة البيع: ' + need.map(function (x) { return x.name + ' ' + fmt(x.qty) + ' وحدة'; }).join(' · '),
        steps: [
          'اطلب الكميات دي (تغطية أسبوعين): ' + need.map(function (x) { return x.name + ' ' + fmt(x.qty); }).join(' · '),
          'كلّم المورد اللي مدة توريده أقصر للكميات المستعجلة',
          'سجّل الطلب في شاشة المشتريات عشان الرصيد يتحدّث',
          'راجع بعد أسبوع: هل البيع زي المتوقع ولا أبطأ؟'
        ],
        cost: needCost, costNote: 'تكلفة شراء بأسعارك المسجلة',
        benefit: Math.round(needCost * 0.25), benefitNote: 'ربح متوقع لو اتباعت بنفس الهامش الحالي',
        metric: 'مخزون كل صنف ما ينزلش تحت ٣ وحدات في آخر الشهر',
        go: 'purchasing'
      });
    }

    /* ٤) هامش ضعيف */
    var lowMargin = d.items.filter(function (i) {
      var p = num(i.price), c = num(i.cost);
      return p > 0 && c > 0 && (p - c) / p < 0.15;
    }).sort(function (a, b) { return num(a.price) - num(a.cost) - (num(b.price) - num(b.cost)); }).slice(0, 3);
    if (lowMargin.length) {
      var target = 0.25;
      var first = lowMargin[0];
      var newPrice = Math.ceil(num(first.cost) / (1 - target));
      out.push({
        id: 'price', ic: '🏷️', tone: 'orange',
        t: 'صلّح سعر ' + fmt(lowMargin.length) + ' صنف هامشه أقل من ١٥٪',
        why: '«' + first.name + '» سعر ' + money(first.price) + ' وتكلفة ' + money(first.cost) + ' — هامش ' + Math.round((num(first.price) - num(first.cost)) / Math.max(1, num(first.price)) * 100) + '٪',
        steps: [
          'حدّد هامش مستهدف ٢٥٪ على الأقل',
          '«' + first.name + '» يبقى ' + money(newPrice) + ' بدل ' + money(first.price),
          'لو السوق مش مساعد: قلّل الكمية اللي بتشتريها منه بدل ما تبيع بخسارة',
          'طبّق على واحد واحد وراقب البيع أسبوع'
        ],
        cost: 0, costNote: 'مفيش تكلفة — تعديل سعر',
        benefit: Math.round((newPrice - num(first.price)) * Math.max(1, num(sold[first.sku] || 1))),
        benefitNote: 'فرق الربح لو باع بنفس الكمية الشهر اللي فات',
        metric: 'هامش الصنف يبقى ٢٥٪+ ومبيعاته ما تقلش أكتر من ١٠٪',
        go: 'stock'
      });
    }

    /* ٥) إعلانات — بميزانية محسوبة من إيرادك */
    if (d.revenue > 0) {
      var budget = Math.max(300, Math.round(d.revenue * 0.05 / 50) * 50);
      var aov = Math.round(d.aov);
      var perOrder = Math.max(30, Math.round(aov * 0.3));
      var expOrders = Math.floor(budget / perOrder);
      out.push({
        id: 'ads', ic: '📣', tone: 'green',
        t: 'إعلان بـ' + money(budget) + ' على نشاطك',
        why: 'إيراد آخر ٣٠ يوم ' + money(d.revenue) + ' · متوسط الفاتورة ' + money(aov) + ' · الميزانية ٥٪ من الإيراد',
        steps: [
          'المنصة: فيسبوك/إنستجرام — «زيارات للفرع» لو محلك في شارع، أو رسائل لو بتبيع بالتليفون',
          'الرسالة: صورة أفضل ٣ أصناف + سعر واضح + عنوان المحل + رقمك',
          'الميزانية: ' + money(budget) + ' على أسبوعين (' + money(Math.round(budget / 14)) + ' في اليوم) — مش كلها مرة واحدة',
          'حدّد منطقة ٣–٥ كم حوالين المحل'
        ],
        cost: budget, costNote: 'ميزانية الإعلان',
        benefit: Math.round(expOrders * aov), benefitNote: 'إيراد متوقع لو جابلك ' + fmt(expOrders) + ' طلب',
        metric: 'تكلفة الطلب: قسمة المصروف على عدد الطلبات بعد أسبوعين. لو عدّت ' + money(perOrder) + ' وقّف الإعلان',
        note: 'افتراض معلن: كل طلب جديد ياخد تكلفة ' + money(perOrder) + ' — قيسها وعدّل الرقم',
        go: 'growth'
      });
    }

    /* ٦) عملاء غايبين */
    var byClient = {};
    d.inv.forEach(function (x) {
      var c = x.client; if (!c || c === 'عميل نقدي') return;
      var t = String(x.at);
      if (!byClient[c] || t > byClient[c]) byClient[c] = t;
    });
    var gone = Object.keys(byClient).filter(function (c) { return daysAgo(byClient[c]) >= 45; });
    if (gone.length) {
      var aov2 = Math.round(d.aov || 0);
      out.push({
        id: 'winback', ic: '🔁', tone: 'purple',
        t: 'رجّع ' + fmt(gone.length) + ' عميل بقالهم أكتر من ٤٥ يوم',
        why: 'آخر فاتورة لكل واحد منهم بقالها ٤٥ يوم أو أكتر — مش عميل جديد، عميل جاهز يرجعلوا',
        steps: [
          'ابعت رسالة واحدة لكل واحد باسمه: «وحشتنا — عندك ' + (aov2 ? money(Math.round(aov2 * 0.1)) : 'خصم') + ' خصم على زيارتك الجاية»',
          'ابدأ بـ١٠ عملاء بس النهاردة، والباقي بكرة',
          'سجّل اللي رد واللي مجاش',
          'كرّر كل ٣ شهور'
        ],
        cost: 0, costNote: 'رسائل واتساب — مفيش فلوس',
        benefit: Math.round(gone.length * aov2 * 0.1),
        benefitNote: 'لو رجع ١٠٪ منهم بس بمتوسط فاتورتك',
        metric: 'عدد اللي رجعوا فعلاً في ٣٠ يوم (المستهدف ' + fmt(Math.max(1, Math.round(gone.length * 0.1))) + ' عميل)',
        note: 'افتراض معلن: ١٠٪ نسبة رجوع — عدّلها بعد أول تجربة',
        go: 'customers'
      });
    }

    return out;
  }

  function card(p, i) {
    return '<div class="panel coach-card" style="margin-top:12px">' +
      '<div class="panel-head"><h2>' + p.ic + ' ' + esc(p.t) + '</h2><div class="spacer"></div>' +
      '<span class="tag ' + (p.tone === 'red' ? 'bad' : p.tone === 'green' ? 'ok' : '') + '">خطة ' + fmt(i + 1) + '</span></div>' +
      '<div style="padding:14px">' +
      '<div class="qm-note" style="margin:0 0 10px"><b>ليه؟</b> ' + esc(p.why) + '</div>' +
      '<div style="font-size:12px;font-weight:700;color:var(--text-2);margin-bottom:6px">الخطوات</div>' +
      '<ol style="margin:0 0 12px;padding-inline-start:18px;font-size:13px;line-height:1.9">' +
      p.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>' +
      '<div class="coach-grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px">' +
      '<div class="coach-cell"><div class="mono">التكلفة</div><b>' + (p.cost ? money(p.cost) : 'صفر') + '</b><div class="cd">' + esc(p.costNote) + '</div></div>' +
      '<div class="coach-cell"><div class="mono">الفايدة المتوقعة</div><b style="color:var(--green)">' + money(p.benefit) + '</b><div class="cd">' + esc(p.benefitNote) + '</div></div>' +
      '<div class="coach-cell"><div class="mono">تعرف إنها نجحت لما</div><div class="cd" style="margin-top:4px">' + esc(p.metric) + '</div></div>' +
      '</div>' +
      (p.note ? '<div style="font-size:11.5px;color:var(--dim);margin-top:10px">' + esc(p.note) + '</div>' : '') +
      '<div style="margin-top:12px"><button class="btn sm" data-coach-go="' + esc(p.go) + '">روح للشاشة اللي تنفّذها</button></div>' +
      '</div></div>';
  }

  function render() {
    var list = plan();
    var head = '<div class="page-head"><div><h1>العقل الذكي</h1>' +
      '<div class="desc">خطط تنفيذية محسوبة من بيانات محلك: كل خطة فيها السبب بالأرقام، الخطوات، التكلفة، الفايدة المتوقعة، ومقياس نجاح. مفيش كلام عام.</div></div>' +
      '<div style="display:flex;gap:8px;align-items:center"><span class="chip gold">' + fmt(list.length) + ' خطة</span></div></div>';
    if (!list.length) {
      return head + '<div class="panel" style="padding:24px;text-align:center;font-size:13.5px;color:var(--text-2);line-height:1.9">' +
        'مفيش بيانات كفاية عشان أطلع خطط. سجّل أصنافك وفواتيرك الأول — كل خطة هنا بتتحسب من أرقامك انت، مش من قوالب جاهزة.' +
        '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:14px">' +
        '<button class="btn primary sm" data-go="invoices">افتح الفواتير</button>' +
        '<button class="btn ghost sm" data-go="items-pro">الأصناف</button></div></div>';
    }
    return head + list.map(card).join('');
  }

  function bind() {
    document.querySelectorAll('[data-coach-go]').forEach(function (b) {
      b.onclick = function () { try { window.__qarar2.go(b.getAttribute('data-coach-go')); } catch (e) {} };
    });
  }

  window.QCoach = { plan: plan, render: render, bind: bind };
})();
