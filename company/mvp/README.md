<div dir="rtl">

# كابشن · Kabshn — الموقع (MVP)

موقع ثابت (HTML/CSS/JS) بدون build وبدون API مدفوع: صفحة هبوط + أداة كابشن مجانية + صفحة داخلية لتوليد باقات العملاء.

## الملفات
| الملف | الوصف |
|---|---|
| `index.html` | صفحة الهبوط + الأداة المجانية (5 مرات/يوم عبر localStorage) + الأسعار + الأسئلة |
| `pack.html` | صفحة داخلية (noindex) لتوليد باقة العميل وطباعتها PDF |
| `privacy.html` | سياسة الخصوصية |
| `assets/engine.js` | محرك المحتوى (يشتغل بالمتصفح `window.Kabshn` وبـ Node `require`) |
| `assets/config.js` | **رقم الواتساب** والإعدادات |
| `assets/app.js` · `assets/pack.js` · `assets/styles.css` | منطق الصفحات والتصميم |
| `test/engine.test.js` | اختبارات المحرك (بدون مكتبات) |
| `vercel.json` | هيدرات الأمان (CSP وغيرها) |

## التشغيل محلياً
```bash
# من جذر المستودع
node company/mvp/test/engine.test.js      # الاختبارات
cd company/mvp && python3 -m http.server 8080   # ثم افتحوا http://localhost:8080
```
(فتح `index.html` مباشرة من الملفات يشتغل بعد.)

## النشر على Vercel (مجاني)
1. Vercel ← Add New Project ← اختاروا المستودع.
2. **Root Directory = `company/mvp`** · Framework Preset = Other · بدون Build Command.
3. Deploy. الدومين المؤقت: `kabshn.vercel.app` (حدّثوه في `sitemap.xml` و`robots.txt` ووسوم og بـ`index.html` لو تغيّر).

## رقم الواتساب ⚠️
عدّلوا `WHATSAPP_NUMBER` في `assets/config.js` (الحين placeholder: `96500000000`) — بصيغة دولية بدون `+`.

## توليد باقة لعميل
افتحوا `/pack.html` ← عبّوا البيانات ← «ولّد الباقة» ← «اطبع / احفظ PDF» ← أرسلوا الملف على واتساب مع «رسالة التسليم».

## استخدام المحرك من Node (للأتمتة)
```js
const K = require('./company/mvp/assets/engine.js');
const pack = K.buildPack({ businessName: 'حلا أم سارة', category: 'sweets', productName: 'كيك لوتس', tone: 'friendly', startDate: '2026-12-10', plan: 'growth' });
require('fs').writeFileSync('pack.html', K.renderPackHTML(pack));
```
الباقات: `start` · `growth` · `seasons` (حزمة المواسم: رمضان + القرقيعان + العيد الوطني + العيد).

> التواريخ الهجرية (رمضان، القرقيعان، العيدين) تقريبية وممكن تختلف يوم حسب رؤية الهلال.

</div>
