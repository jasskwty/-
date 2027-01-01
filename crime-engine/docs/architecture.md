# البنية البرمجية

## الفكرة

منطق اللعبة كله في مكتبة C# خالصة لا تعرف Unity، وحولها طبقة رقيقة تعرضه وتسمعه. لذلك تُختبر القضايا آلياً خارج المحرك، ولا يستطيع أي مشهد أو واجهة الوصول إلى الحل.

```
CrimeEngine.Core          القضية والقواعد. بلا أي مرجع إلى Unity
   ▲
CrimeEngine.Services      الحفظ، الإعدادات، الخادم
   ▲
Rendering · Audio · Characters     الصورة والصوت والأجساد، ولا يعرف بعضها بعضاً
   ▲
CrimeEngine.Gameplay      تسلسل اللعبة والأنظمة الميدانية
   ▲
CrimeEngine.UI            الشاشات
CrimeEngine.Editor        يبني المشاهد داخل محرر Unity فقط
```

كل سطر مجموعة مستقلة (`asmdef`)، فأي اعتماد في الاتجاه الخاطئ يوقف الترجمة. لا توجد كائنات عامة من نوع Singleton: الصنف `Game` ينشئ الروابط مرة واحدة عبر `Initialize(...)`.

## الأنظمة المطلوبة

| النظام | الملف | مسؤوليته |
|---|---|---|
| `CaseGeneratorManager` | `Services/` | إنشاء القضايا وحفظها وفتحها، والاتصال بالذكاء الاصطناعي |
| `CrimeSceneManager` | `Gameplay/` | وضع الأدلة في المكان، واكتشافها، وتصويرها وتحريزها |
| `InterrogationSystem` | `Gameplay/` | المقابلة: الأسئلة والمواجهة والحالة النفسية والأداء |
| `ForensicsLabSystem` | `Gameplay/` | إرسال العينات ومرور الوقت والتقارير |
| `ProsecutorSystem` | `Gameplay/` | تقديم الطلبات والقرارات |
| `EvidenceBoardUI` | `UI/Board/` | اللوحة والصور والخيوط |

## من البذرة إلى القضية

1. `ConceptPlanner` يختار النوع والدافع والأشخاص. يمكن للنموذج اللغوي أن يقترح الفكرة، لكن `ConceptRules` يصلح كل اقتراح حتى يطابق القواعد.
2. مخرج النوع (`Generation/Directors`) يكتب الحقيقة: الجاني، والتسلسل بالدقائق، والأداة، ومحاولة التضليل، والأدلة، والأكاذيب.
3. `CaseValidator` يبحث عن التناقض المنطقي.
4. `SolvabilitySolver` يلعب القضية بما يستطيع اللاعب معرفته فقط. القضية التي لا تُحل تُرمى ويُعاد التوليد.

البذرة نفسها تعطي القضية نفسها دائماً.

## حماية الحقيقة

- أصناف الحقيقة `internal` داخل النواة. ما يخرج منها نسخ عامة لا تحمل إلا ما اكتشفه اللاعب.
- ملف الحفظ مشفّر بـ AES-256 ومختوم بـ HMAC-SHA256، ومفتاحه عشوائي لكل تثبيت.
- من يملك الجهاز والوقت والخبرة يستطيع استخراج المفتاح من ذاكرته. الهدف منع كشف الحل بالصدفة، لا مقاومة مهندس عكسي.

## دور الذكاء الاصطناعي

النموذج يقترح ويصوغ ولا يقرر:

| العملية | ما يكتبه النموذج | من يقرر |
|---|---|---|
| `concept` | فكرة القضية | `ConceptRules` يصلحها أو يستبدلها |
| `narrative` | صياغة الأقوال والوصف | `TextGuard` يقارن كل سطر بالحقائق |
| `intent` | أي سؤال قصده اللاعب بكتابته الحرة | الأسئلة المسموحة فقط |
| `dialogue` | الرد بأسلوب الشخصية | التفاعل والتوتر تحسبهما النواة |
| `review` | قراءة حجة اللاعب | وزن الأدلة في `WarrantRules`، ولا تعوّضه الصياغة |

كل سطر مرفوض أو متأخر يحل محله نص النواة. بعد ثلاثة إخفاقات تتوقف اللعبة عن المحاولة دقيقة كاملة.

## التقنيات الاثنتا عشرة

| المطلوب | أين |
|---|---|
| خامات PBR: جلد، معدن، زجاج، قماش، سطح مبلل | `materials.json` و `Editor/Steps/MaterialStep.cs` |
| تتبع الأشعة والإضاءة الشاملة | `Rendering/GraphicsDirector.cs` |
| إضاءة حجمية وضباب | `Rendering/DayCycle.cs` و `Editor/Places/LampBuilder.cs` |
| النسخ المتعدد والحجب | GPU Resident Drawer مع الحجب على كرت الشاشة، بديلاً عن حجب Umbra المخبوز |
| IK للقدمين واليدين | `FootPlacement` و `TwoBoneIk` و `HandGrip` |
| التعابير الدقيقة وتتبع العين | `FaceAnimator` و `FacePoses` و `EyeController` |
| ACES وعمق المجال وضبابية الحركة والحبيبات | `Rendering/ScreenMood.cs` |
| كاميرا بالدوران الرباعي، ودوران الأدلة بالقصور الذاتي | `Rendering/CinematicCamera.cs` و `Gameplay/InspectionStage.cs` |
| ثبات الإطارات | `FrameRateGovernor` يغيّر دقة العرض، وحسابها في `Core/Staging/ResolutionController.cs` |

## الصوت

`audio/crime_audio` يحسب كل صوت رياضياً، فلا يوجد تسجيل بحقوق لأحد. الموسيقى مقطوعة واحدة من ثمانين ثانية في سبع طبقات متزامنة، و`AdaptiveMusic` يمزجها حسب الموقف والتوتر. لإعادة الحساب:

```
cd audio
pip install -r requirements.txt
python -m crime_audio.build
```

لاستبدال صوت بتسجيل حقيقي ضع ملفه في `Art/Audio/Effects` بالاسم نفسه، مثل `DoorOpen_1.wav`، ثم شغّل **Build Everything**. الطبقات الموسيقية يجب أن تبقى متساوية الطول.

## الاختبارات

| الاختبار | الأمر |
|---|---|
| النواة | `cd tests/CrimeEngine.Core.Tests && dotnet test` |
| الخادم | `cd server && npm run check && npm test` |
| المشاهد المبنية | **Crime Engine ← Check Project** داخل Unity |
| البناء من سطر الأوامر | `Unity -batchmode -quit -projectPath crime-engine/unity -executeMethod CrimeEngine.Editor.ProjectBuilder.BuildFromCommandLine` |
