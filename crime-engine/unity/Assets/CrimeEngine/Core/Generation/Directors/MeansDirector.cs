using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Ties the culprit to how it was done, from at least three independent directions: something at the scene,
    /// something at home, and sometimes a rented storage unit.
    /// </summary>
    internal static class MeansDirector
    {
        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("means");
            Fact means = c.Establish(FactKind.MeansLinked, c.Culprit, MeansText(c, c.Culprit));
            CreateStorage(c, random);
            CreateWardrobe(c);

            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                case CrimeCategory.Assault:
                    Harm(c, means);
                    break;
                case CrimeCategory.Burglary:
                    Burglary(c, means, random);
                    break;
                case CrimeCategory.Narcotics:
                    Narcotics(c, means);
                    break;
                case CrimeCategory.Fraud:
                    Fraud(c, means);
                    break;
            }

            AddCulpritPhone(c, means);
            FillStorage(c, means);
        }

        public static string MeansText(CaseComposition c, Character p)
        {
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                case CrimeCategory.Assault:
                    return $"أداة التنفيذ مرتبطة ب{p.Name}.";
                case CrimeCategory.Burglary:
                    return $"وسيلة الدخول والمسروقات مرتبطة ب{p.Name}.";
                case CrimeCategory.Narcotics:
                    return $"الشحنة المخالفة كانت تحت يد {p.Name}.";
                default:
                    return $"المستندات والتحويلات نُفذت على يد {p.Name}.";
            }
        }

        private static void CreateStorage(CaseComposition c, DeterministicRandom random)
        {
            double chance;
            switch (c.Concept.Category)
            {
                case CrimeCategory.Burglary: chance = 0.65; break;
                case CrimeCategory.Narcotics: chance = 0.75; break;
                case CrimeCategory.Fraud: chance = 0.4; break;
                default: chance = 0.3; break;
            }

            if (!random.Chance(chance))
            {
                return;
            }

            int number = random.Range(11, 80);
            Fact hidden = c.Establish(FactKind.HiddenLocation, null, $"وحدة تخزين رقم {number} مستأجرة باسم {c.Culprit.Name}.");
            c.Storage = new Location
            {
                Id = CaseComposition.StorageId,
                Name = "وحدة التخزين رقم " + number,
                Address = "مجمع التخزين الذاتي، " + PlaceBank.Districts[3],
                District = 3,
                Environment = EnvironmentKind.StorageUnit,
                OwnerId = c.Culprit.Id,
                RequiredWarrant = WarrantKind.SearchStorage,
                RevealedByFactId = hidden.Id,
                VariationSeed = random.Range(0, 100000)
            };
            c.File.Locations.Add(c.Storage);

            c.Place(c.HomeOf(c.Culprit), EvidenceModels.Key, "مفتاح برقم محفور",
                    $"مفتاح صغير {{place}}، محفور عليه الرقم {number}، ومعه إيصال إيجار شهري من مجمع التخزين الذاتي.",
                    "المفتاح جديد، وأسنانه بلا خدوش تقريباً.",
                    EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.Drawer, AnchorKind.UnderFurniture, AnchorKind.Shelf)
                .Shows(hidden, 1.0);
        }

        /// <summary>Everyday clothes that fibres and shoeprints from the scene are compared with.</summary>
        private static void CreateWardrobe(CaseComposition c)
        {
            Character p = c.Culprit;
            Location home = c.HomeOf(p);
            c.CulpritJacket = c.Place(home, EvidenceModels.Jacket, "سترة داكنة",
                "سترة صوف كحلية معلقة بعيداً عن بقية الملابس.",
                "غُسلت حديثاً، وخيط مسحوب عند الكم الأيمن.",
                EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.Cabinet, AnchorKind.SeatCushion);
            c.CulpritShoe = c.Place(home, EvidenceModels.Shoe, "حذاء مغسول النعل",
                "زوج أحذية {place}. النعل مغسول بعناية، وبقية الجلد يغطيها الغبار.",
                "الحافة الخارجية للنعل متآكلة أكثر من الداخلية.",
                EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.FloorOpen, AnchorKind.UnderFurniture);
        }

        private static void Harm(CaseComposition c, Fact means)
        {
            Character p = c.Culprit;
            CaseSubject s = c.Subject;
            InstrumentScript instrument = c.Instrument;
            Fact method = c.Known(FactKind.MethodEstablished, null);
            Location home = c.HomeOf(p);
            string noMatch = $"الأثر صالح للمضاهاة، ولا يعود إلى {s.ShortName} ولا إلى أي عينة متوفرة.";

            switch (instrument.Method)
            {
                case MethodKind.BluntForce:
                case MethodKind.SharpForce:
                    c.Place(c.Scene, instrument.Model, instrument.Name,
                            $"{instrument.Name} {{place}}، والموضع غير معتاد لشيء كهذا.",
                            instrument.InspectionNote,
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle,
                            AnchorKind.UnderFurniture, AnchorKind.Cabinet, AnchorKind.TrashBin)
                        .Test(LabTestKind.Dna,
                            $"رغم التنظيف، عُثر في شق ضيق على أثر بيولوجي يعود إلى {s.Name}.",
                            $"النتائج تربط {instrument.Definite} بالإصابة مباشرة.")
                        .Proves(method, 0.9)
                        .Test(LabTestKind.Fingerprint,
                            $"ظهرت بصمة جزئية {instrument.PrintSpot}، في موضع لم يصل إليه المسح.",
                            $"البصمة تطابق بصمة {p.Name}.")
                        .Matching(p, noMatch)
                        .Proves(means, 0.8);
                    c.CulpritJacket.Test(LabTestKind.Dna,
                            $"عُثر داخل طية الكم على أثر بيولوجي دقيق يعود إلى {s.Name}، بقي بعد الغسل.",
                            $"السترة كانت على مقربة مباشرة من {s.ShortName} وقت الإصابة.")
                        .Proves(means, 0.8);
                    break;

                case MethodKind.Firearm:
                    Location hiding = c.Storage ?? home;
                    EvidenceItem pistol = c.Place(hiding, instrument.Model, instrument.Name,
                            $"{instrument.Name} {{place}}، ملفوف بقطعة قماش مشبعة بالزيت.",
                            instrument.InspectionNote,
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle,
                            AnchorKind.Cabinet, AnchorKind.UnderFurniture, AnchorKind.Drawer)
                        .Test(LabTestKind.Ballistics,
                            "أُطلقت ثلاث طلقات اختبارية. الأخاديد تطابق المقذوف الذي سلّمه الطب الشرعي إلى القسم.",
                            "هذا هو السلاح المستخدم في الواقعة.")
                        .Proves(means, 0.9).Proves(method, 0.9);
                    c.Place(c.Scene, EvidenceModels.Casing, "ظرف طلقة فارغ",
                            "ظرف نحاسي عيار 9 ملم {place}.",
                            "أثر إبرة الإطلاق منحرف قليلاً عن المركز.",
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle,
                            AnchorKind.UnderFurniture, AnchorKind.FloorOpen, AnchorKind.UnderRug)
                        .Shows(method, 0.6)
                        .Test(LabTestKind.Ballistics,
                            "الظرف من عيار 9 ملم. أثر الإبرة منحرف عن المركز، وهي سمة مميزة لسلاح بعينه.",
                            $"الظرف خرج من المسدس المضبوط لدى {p.Name}.")
                        .ComparedWith(pistol, "السمات كافية لتحديد السلاح عند ضبطه. لا سلاح للمقارنة حتى الآن.")
                        .Proves(means, 0.85);
                    c.Place(c.Scene, EvidenceModels.Glove, "قفاز مطاطي",
                            "قفاز مطاطي مقلوب {place}.",
                            "السطح الخارجي عليه غبار رمادي ناعم.",
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.TrashBin, AnchorKind.Cabinet)
                        .Test(LabTestKind.SubstanceAnalysis,
                            "الغبار على السطح الخارجي بقايا احتراق ناتجة عن إطلاق نار.",
                            "من ارتدى القفاز أطلق النار أو كان ملاصقاً للسلاح.")
                        .Proves(method, 0.6)
                        .Test(LabTestKind.Dna,
                            "استُخلصت من السطح الداخلي بصمة وراثية كاملة لشخص واحد.",
                            $"البصمة الوراثية تعود إلى {p.Name}.")
                        .Matching(p, noMatch)
                        .Proves(means, 0.8);
                    break;

                case MethodKind.Poisoning:
                    c.Place(c.Scene, instrument.Model, instrument.Name,
                            $"{instrument.Name} {{place}}، نصف ممتلئ.",
                            instrument.InspectionNote,
                            EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.SideTable, AnchorKind.DeskTop, AnchorKind.Counter)
                        .Test(LabTestKind.Toxicology,
                            "الراسب مركّب دوائي مركّز، والمركّب نفسه موجود في عينات الطب الشرعي.",
                            $"المادة أُضيفت إلى {instrument.Definite} قبل تقديمه.")
                        .Proves(method, 0.9)
                        .Test(LabTestKind.Fingerprint,
                            $"بصمتان على السطح الخارجي: الأولى ل{s.ShortName}، والثانية في وضعية من يقدّم لا من يشرب.",
                            $"البصمة الثانية تطابق بصمة {p.Name}.")
                        .Matching(p, noMatch)
                        .Proves(means, 0.65);
                    c.Place(c.Scene, EvidenceModels.Vial, "قارورة صغيرة بلا ملصق",
                            "قارورة زجاجية صغيرة {place}، نُزع ملصقها.",
                            "بقايا اللاصق لا تزال رطبة.",
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.TrashBin, AnchorKind.UnderRug, AnchorKind.UnderFurniture)
                        .Test(LabTestKind.SubstanceAnalysis,
                            "القطرات المتبقية من المركّب نفسه الذي وجده الطب الشرعي في العينات.",
                            "القارورة مصدر المادة.")
                        .Proves(method, 0.8)
                        .Test(LabTestKind.Fingerprint,
                            "بصمة إبهام واضحة على بقايا اللاصق.",
                            $"البصمة تطابق بصمة {p.Name}.")
                        .Matching(p, noMatch)
                        .Proves(means, 0.75);
                    c.Place(home, EvidenceModels.PillBottle, "عبوة دواء ناقصة",
                            "عبوة دواء {place}، والكمية المتبقية أقل كثيراً مما ينبغي بحسب تاريخ الصرف.",
                            "الاسم على العبوة لشخص متوفى منذ عامين.",
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.Cabinet, AnchorKind.Drawer, AnchorKind.Shelf)
                        .Test(LabTestKind.SubstanceAnalysis,
                            "المركّب مطابق للمادة التي وجدها الطب الشرعي في العينات.",
                            $"المادة خرجت من عبوة محفوظة في مسكن {p.Name}.")
                        .Proves(means, 0.85);
                    break;

                case MethodKind.Ligature:
                    EvidenceItem cord = c.Place(c.Scene, instrument.Model, instrument.Name,
                            $"{instrument.Name} {{place}}، ملفوف على عجل.",
                            instrument.InspectionNote,
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.TrashBin, AnchorKind.UnderFurniture, AnchorKind.Cabinet)
                        .Test(LabTestKind.FiberAnalysis,
                            "نمط النسيج يطابق العلامات الموصوفة في تقرير الطب الشرعي.",
                            $"{instrument.Definite} هو وسيلة التنفيذ.")
                        .Proves(method, 0.9)
                        .Test(LabTestKind.Dna,
                            $"أثران بيولوجيان: الأول في الوسط ويعود إلى {s.ShortName}، والثاني عند الطرفين حيث أُمسك الحبل.",
                            $"الأثر عند الطرفين يعود إلى {p.Name}.")
                        .Matching(p, noMatch)
                        .Proves(means, 0.85);
                    c.Place(home, instrument.Model, "لفة " + instrument.Name,
                            $"لفة {instrument.Name} {{place}}، قُصّ منها طول يقارب المتر.",
                            "طرف القص نظيف، كأنه قُطع بمقص حاد.",
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.Cabinet, AnchorKind.UnderFurniture, AnchorKind.Drawer)
                        .Test(LabTestKind.FiberAnalysis,
                            "قورن طرف القص تحت المجهر بطرف القطعة المضبوطة في الموقع: الخيوط متقابلة، والصبغة من الدفعة نفسها.",
                            $"القطعة المستخدمة قُطعت من اللفة الموجودة في مسكن {p.Name}.")
                        .ComparedWith(cord, "طرف القص محفوظ، ولا قطعة للمقارنة حتى الآن.")
                        .Proves(means, 0.85);
                    break;
            }
        }

        private static void Burglary(CaseComposition c, Fact means, DeterministicRandom random)
        {
            Character p = c.Culprit;
            Fact method = c.Known(FactKind.MethodEstablished, null);
            Location home = c.HomeOf(p);
            const string noMatch = "الأثر صالح للمضاهاة، ولا يطابق أي عينة متوفرة.";

            switch (c.Concept.Method)
            {
                case MethodKind.InsiderCode:
                    c.Place(c.Scene, EvidenceModels.NoteTorn, "قصاصة بأربعة أرقام",
                            "قصاصة ورق {place}، عليها أربعة أرقام وتوقيت.",
                            "التوقيت المكتوب يسبق تعطيل الإنذار بدقائق.",
                            EvidenceNature.Document, DiscoveryMethod.ObliqueAngle, AnchorKind.UnderFurniture, AnchorKind.TrashBin, AnchorKind.UnderRug)
                        .Test(LabTestKind.DocumentExam,
                            $"الأرقام هي رمز الإنذار. الخط يطابق نماذج خط {p.Name}.",
                            $"القصاصة بخط {p.Name}، وكُتبت لتُستخدم أثناء التنفيذ.")
                        .Proves(means, 0.65).Proves(method, 0.5);
                    break;

                case MethodKind.DuplicateKey:
                    c.Place(c.Scene, EvidenceModels.Key, "مفتاح متروك في القفل",
                            "مفتاح في قفل الباب من الداخل. لونه أفتح من مفاتيح الموقع الأصلية.",
                            "على الرأس أثر ملزمة ماكينة نسخ.",
                            EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.DoorHandle)
                        .Test(LabTestKind.ToolmarkAnalysis,
                            "المفتاح نسخة حديثة عمرها أيام. النسخ تم عن المفتاح الأصلي مباشرة لا عن صورة.",
                            "الدخول تم بمفتاح منسوخ، ومن نسخه كان الأصل في يده.")
                        .Proves(method, 0.9)
                        .Test(LabTestKind.Fingerprint,
                            "بصمة جزئية على رأس المفتاح، تحت أثر الزيت الخفيف لماكينة النسخ.",
                            $"البصمة تطابق بصمة {p.Name}.")
                        .Matching(p, noMatch)
                        .Proves(means, 0.8);
                    break;

                default:
                    EvidenceItem crowbar = c.Place(c.Storage ?? home, EvidenceModels.Crowbar, "عتلة حديدية",
                            "عتلة حديدية {place}، طرفها مخدوش وعليه أثر طلاء.",
                            "لون الطلاء العالق يشبه لون إطار النافذة في الموقع.",
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.UnderFurniture, AnchorKind.Cabinet, AnchorKind.FloorOpen)
                        .Test(LabTestKind.ToolmarkAnalysis,
                            "الطلاء العالق من التركيبة نفسها المستخدمة في منافذ الموقع، والخدوش على الطرف حديثة.",
                            "العتلة هي أداة الاقتحام.")
                        .Proves(means, 0.9).Proves(method, 0.9);
                    c.Place(c.Scene, EvidenceModels.Toolmark, "أثر أداة رافعة",
                            "انضغاط في الخشب {place}، بعرض ثلاثة سنتيمترات.",
                            "في الأثر خط مرتفع رفيع، أي أن طرف الأداة مثلوم.",
                            EvidenceNature.Trace, DiscoveryMethod.ObliqueAngle, AnchorKind.WindowFrame, AnchorKind.DoorHandle)
                        .Shows(method, 0.7)
                        .Test(LabTestKind.ToolmarkAnalysis,
                            "أُخذ قالب للأثر. الثلم في طرف الأداة سمة فريدة تكفي للمطابقة.",
                            $"الأثر ناتج عن العتلة المضبوطة لدى {p.Name}.")
                        .ComparedWith(crowbar, "القالب محفوظ، ولا أداة للمقارنة حتى الآن.")
                        .Proves(means, 0.8);
                    c.Place(c.Scene, EvidenceModels.Glove, "قفاز عمل ممزق",
                            "قفاز عمل {place}، ممزق عند الإبهام.",
                            "التمزق حديث، وأطراف الخيوط لا تزال نظيفة.",
                            EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.TrashBin, AnchorKind.UnderFurniture)
                        .Test(LabTestKind.Dna,
                            "استُخلصت من بطانة القفاز بصمة وراثية لشخص واحد.",
                            $"البصمة الوراثية تعود إلى {p.Name}.")
                        .Matching(p, noMatch)
                        .Proves(means, 0.8);
                    break;
            }

            bool jewels = c.Concept.Environment != EnvironmentKind.CorporateOffice;
            c.Place(home, jewels ? EvidenceModels.JewelryCase : EvidenceModels.CashBundle,
                    jewels ? "علبة مجوهرات" : "رزم نقدية بشريط البنك",
                    jewels
                        ? "علبة مجوهرات {place}، وفيها قطعة تحمل ختم الموقع."
                        : "رزم نقدية {place}، لا تزال بشريط البنك الذي تتعامل معه الشركة.",
                    jewels ? "الرقم المحفور داخل القطعة موجود في قائمة المفقودات." : "أرقام الشريط تطابق إيصال السحب المحفوظ في ملف المفقودات.",
                    EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.Cabinet, AnchorKind.UnderFurniture, AnchorKind.Drawer)
                .Shows(means, 0.85);
            c.Truth.InstrumentName = c.Concept.Method == MethodKind.ForcedEntry ? "عتلة حديدية"
                : c.Concept.Method == MethodKind.DuplicateKey ? "مفتاح منسوخ" : "رمز الإنذار";
        }

        private static void Narcotics(CaseComposition c, Fact means)
        {
            Character p = c.Culprit;
            bool cargo = c.Concept.Method == MethodKind.ConcealedCargo;
            c.Truth.InstrumentName = cargo ? "صندوق بقاع مزدوج" : "أدوية مقيّدة مسرّبة";

            c.Place(c.Scene, EvidenceModels.Document, cargo ? "بيان شحن معدّل" : "إذن صرف مكرر",
                    cargo
                        ? "بيان شحن {place}. الوزن المكتوب باليد يزيد أربعين كيلوغراماً على الوزن المطبوع."
                        : "إذنا صرف {place} برقم واحد وكميتين مختلفتين.",
                    "التعديل بقلم جاف، وبقية الورقة مطبوعة.",
                    EvidenceNature.Document, DiscoveryMethod.ObliqueAngle, AnchorKind.Drawer, AnchorKind.Shelf, AnchorKind.Cabinet)
                .Test(LabTestKind.DocumentExam,
                    $"التعديل اليدوي يطابق نماذج خط {p.Name}، وكُتب بعد الطباعة بيوم واحد على الأقل.",
                    $"{p.Name} {p.G("عدّل", "عدّلت")} المستند لتغطية الفرق.")
                .Proves(means, 0.65);

            c.Place(c.HomeOf(p), EvidenceModels.BurnerPhone, "هاتف بلا اسم مشترك",
                    "هاتف بسيط {place}، بطاريته مفصولة.",
                    "على ظهره ثلاثة أرقام مكتوبة بقلم رفيع.",
                    EvidenceNature.Digital, DiscoveryMethod.ObliqueAngle, AnchorKind.UnderFurniture, AnchorKind.Drawer, AnchorKind.Cabinet)
                .Test(LabTestKind.PhoneExtraction,
                    $"رسائل محذوفة تنسق خروج الشاحنة عند {CaseCalendar.Clock(c.CrimeTime)}، وتحدد المكان والحمولة بالرموز.",
                    $"الهاتف كان بيد {p.Name}، واستُخدم لإدارة التسليم.")
                .Proves(means, 0.85);
        }

        private static void Fraud(CaseComposition c, Fact means)
        {
            Character p = c.Culprit;
            c.Truth.InstrumentName = "حاسوب المكتب";
            c.Place(c.HomeOf(p), EvidenceModels.UsbDrive, "ذاكرة محمولة مخفية",
                    "ذاكرة محمولة {place}، ملفوفة بشريط لاصق أسود.",
                    "على الشريط تاريخ يطابق يوم الواقعة.",
                    EvidenceNature.Digital, DiscoveryMethod.ObliqueAngle, AnchorKind.UnderFurniture, AnchorKind.Drawer, AnchorKind.Shelf)
                .Test(LabTestKind.ComputerForensics,
                    "الذاكرة تحوي نماذج جاهزة للمستندات المستخدمة، وصوراً لتوقيعات مقصوصة، وجدولاً بالتحويلات.",
                    $"المستندات أُعدت على جهاز يخص {p.Name}.")
                .Proves(means, 0.85);
        }

        private static void AddCulpritPhone(CaseComposition c, Fact means)
        {
            Character p = c.Culprit;
            string findings;
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                case CrimeCategory.Assault:
                    findings = $"عمليات بحث محذوفة يوم الواقعة عن إزالة البصمات، وعن مواعيد مرور الدوريات في {PlaceBank.Districts[c.Scene.District]}.";
                    break;
                case CrimeCategory.Burglary:
                    findings = "صور محذوفة لمداخل الموقع وأقفاله، التُقطت قبل الواقعة بثلاثة أيام من زوايا مختلفة.";
                    break;
                case CrimeCategory.Narcotics:
                    findings = "صورة محذوفة لجدول نوبات الحراسة، ورسائل قصيرة كلها أرقام ومواعيد.";
                    break;
                default:
                    findings = "محادثة محذوفة فيها صور توقيعات مقصوصة من مستندات قديمة، وسؤال عن أسرع حساب لاستقبال تحويل.";
                    break;
            }

            c.Place(c.HomeOf(p), EvidenceModels.Phone, "هاتف " + p.Name,
                    "الهاتف الشخصي {place}، أُعيد ضبطه حديثاً.",
                    "تاريخ إعادة الضبط هو صباح اليوم التالي للواقعة.",
                    EvidenceNature.Digital, DiscoveryMethod.NakedEye, AnchorKind.SideTable, AnchorKind.DeskTop, AnchorKind.Counter)
                .Test(LabTestKind.PhoneExtraction, findings, "المحتوى المستعاد يدل على تحضير مسبق.")
                .Proves(means, 0.5);
        }

        private static void FillStorage(CaseComposition c, Fact means)
        {
            if (c.Storage == null)
            {
                return;
            }

            Character p = c.Culprit;
            Fact method = c.Known(FactKind.MethodEstablished, null);
            switch (c.Concept.Category)
            {
                case CrimeCategory.Burglary:
                    c.Place(c.Storage, EvidenceModels.WatchBox, "علبة ساعات فاخرة",
                            "علبة ساعات {place}، مغطاة بقماش قديم.",
                            "الأرقام التسلسلية الثلاثة كلها في قائمة المفقودات.",
                            EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.Shelf, AnchorKind.Cabinet)
                        .Shows(means, 0.9);
                    break;
                case CrimeCategory.Narcotics:
                    c.Place(c.Storage, EvidenceModels.PowderBag, "أكياس محكمة الإغلاق",
                            "أكياس محكمة الإغلاق {place}، مرتبة بأوزان متساوية.",
                            "على كل كيس رقم يطابق ترقيم صناديق الشحنة.",
                            EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.Shelf, AnchorKind.Cabinet, AnchorKind.FloorOpen)
                        .Test(LabTestKind.SubstanceAnalysis,
                            "المحتوى مادة مدرجة في جداول المواد المحظورة، ومن المصدر نفسه الذي رُفعت منه عينة الموقع.",
                            $"وحدة التخزين المستأجرة باسم {p.Name} استُخدمت لحفظ المواد وتوزيعها.")
                        .Proves(means, 0.9).Proves(method, 0.7);
                    break;
                case CrimeCategory.Fraud:
                    c.Place(c.Storage, EvidenceModels.Document, "أختام ونماذج فارغة",
                            "ملف {place} فيه نماذج فارغة عليها أختام شركات لا وجود لها.",
                            "الأختام كلها محفورة بالماكينة نفسها.",
                            EvidenceNature.Document, DiscoveryMethod.NakedEye, AnchorKind.Shelf, AnchorKind.DeskTop, AnchorKind.Cabinet)
                        .Shows(means, 0.8).Shows(method, 0.6);
                    break;
                default:
                    c.Place(c.Storage, EvidenceModels.Cloth, "كيس ملابس مغلق",
                            "كيس {place} فيه قميص وقطعة قماش رُبطا معاً على عجل.",
                            "القماش متيبس في موضعين.",
                            EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.Cabinet, AnchorKind.UnderFurniture, AnchorKind.FloorOpen)
                        .Test(LabTestKind.Dna,
                            $"أثران بيولوجيان على القماش لشخصين مختلفين، والأول يعود إلى {c.Subject.Name}.",
                            $"الأثر الثاني يعود إلى {p.Name}. الكيس يربط بين الطرفين مباشرة.")
                        .Matching(p, $"الأثر الأول يعود إلى {c.Subject.Name}، والثاني صالح للمضاهاة ولا يطابق أي عينة متوفرة.")
                        .Proves(means, 0.9);
                    break;
            }
        }
    }
}
