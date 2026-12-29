using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>How the culprit tried to mislead the investigation, and the detail that gives it away.</summary>
    internal static class DeceptionDirector
    {
        public static void Run(CaseComposition c)
        {
            GroundTruth truth = c.Truth;
            Character p = c.Culprit;
            truth.Deception = c.Concept.Deception;
            string harmNote = c.Subject.Kind == SubjectKind.Deceased || c.Subject.Kind == SubjectKind.Injured ? "بعد الواقعة" : "بعد التنفيذ";
            switch (c.Concept.Deception)
            {
                case DeceptionKind.WipedScene:
                    truth.DeceptionText = $"{p.G("مسح", "مسحت")} {p.Name} الأسطح بمذيب {harmNote} لإزالة الآثار.";
                    Wiped(c, "تنظيف متعمد للأسطح لإخفاء الآثار.");
                    break;
                case DeceptionKind.StagedBurglary:
                    truth.DeceptionText = $"{p.G("كسر", "كسرت")} {p.Name} النافذة من الداخل {p.G("ورتّب", "ورتّبت")} المكان ليبدو اقتحاماً من الخارج.";
                    StagedBurglary(c);
                    break;
                case DeceptionKind.StagedAccident:
                    truth.DeceptionText = $"{p.G("رتّب", "رتّبت")} {p.Name} المشهد ليبدو سقوطاً عرضياً.";
                    StagedAccident(c);
                    break;
                case DeceptionKind.PlantedEvidence:
                    PlantedEvidence(c);
                    break;
                case DeceptionKind.AlteredClock:
                    truth.DeceptionText = $"{p.G("غيّر", "غيّرت")} {p.Name} توقيتاً في الموقع ليطابق حجة الغياب.";
                    AlteredClock(c);
                    break;
                case DeceptionKind.FalseReport:
                    truth.DeceptionText = $"{p.G("قدّم", "قدّمت")} {p.Name} بلاغاً كاذباً عن شخص مجهول يفر من الموقع.";
                    FalseReport(c);
                    break;
            }

            // A false report is made when the call is made. Everything else is arranged on the spot.
            GameTime moment = c.Concept.Deception == DeceptionKind.FalseReport ? c.File.ReportedAt : c.CrimeTime.AddMinutes(5);
            c.AddEvent(moment, c.Scene.Id, truth.DeceptionText, p);
        }

        private static Fact Staging(CaseComposition c, string text)
        {
            return c.Establish(FactKind.StagingExposed, null, text);
        }

        private static void Wiped(CaseComposition c, string text)
        {
            c.Place(c.Scene, EvidenceModels.WipeMarks, "آثار مسح",
                    "خطوط مسح متوازية {place} تظهر تحت الأشعة فوق البنفسجية.",
                    "المسح توقف فجأة عند الحافة، كأن صاحبه استعجل الخروج.",
                    EvidenceNature.Trace, DiscoveryMethod.UvLight, AnchorKind.WallSurface, AnchorKind.Counter, AnchorKind.SideTable, AnchorKind.FloorOpen)
                .Test(LabTestKind.SubstanceAnalysis,
                    "بقايا مذيب صناعي لا يُستخدم في التنظيف المعتاد لهذا المكان. الطبقة حديثة جداً.",
                    "الأسطح مُسحت عمداً لإزالة الآثار.")
                .Proves(Staging(c, text), 0.8);
        }

        private static void StagedBurglary(CaseComposition c)
        {
            Fact staging = Staging(c, "الاقتحام مفتعل، ومن فعلها كان في الداخل أصلاً.");
            c.Place(c.Scene, EvidenceModels.GlassShards, "زجاج نافذة مكسور",
                    "شظايا زجاج {place}. من الوهلة الأولى يبدو أن أحداً اقتحم المكان.",
                    "معظم الشظايا سقطت خارج الإطار لا داخله.",
                    EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.WindowGlass, AnchorKind.WindowFrame)
                .Test(LabTestKind.GlassFracture,
                    "خطوط الكسر الشعاعية تبدأ من السطح الداخلي للوح. القوة جاءت من الداخل إلى الخارج.",
                    "النافذة كُسرت من الداخل. الاقتحام مفتعل.")
                .Proves(staging, 0.9);
            c.Place(c.Scene, EvidenceModels.CashBundle, "مبلغ نقدي لم يُمس",
                    "مبلغ نقدي {place}، ظاهر لأي شخص يبحث.",
                    "سارق حقيقي ما كان ليترك هذا وراءه.",
                    EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle, AnchorKind.Drawer, AnchorKind.Shelf, AnchorKind.Cabinet)
                .Shows(staging, 0.5);
        }

        private static void StagedAccident(CaseComposition c)
        {
            Fact staging = Staging(c, "السقوط مفتعل، والمجني عليه نُقل من موضعه.");
            c.Place(c.Scene, EvidenceModels.TraceDrops, "أثر بعيد عن موضع السقوط",
                    "أثر دقيق {place} على بعد مترين من موضع السقوط المفترض.",
                    "الاتجاه يدل على حركة من هنا إلى هناك، لا العكس.",
                    EvidenceNature.Trace, DiscoveryMethod.UvLight, AnchorKind.FloorOpen, AnchorKind.WallSurface, AnchorKind.UnderRug)
                .Test(LabTestKind.Dna,
                    $"الأثر يعود إلى {c.Subject.Name}. نمط التوزيع لا يتفق مع سقوط في الموضع الذي وُجد فيه.",
                    "الإصابة حدثت في مكان آخر من الغرفة، ثم رُتّب المشهد.")
                .Proves(staging, 0.9);
            c.Place(c.Scene, EvidenceModels.TumblerGlass, "كوب مقلوب وسائل مسكوب",
                    "كوب مقلوب {place}، وحوله بقعة ماء، كأن أحداً انزلق بها.",
                    "البقعة دائرية تماماً، والماء سُكب ببطء من ارتفاع منخفض.",
                    EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.FloorOpen, AnchorKind.SideTable)
                .Shows(staging, 0.45);
        }

        private static void PlantedEvidence(CaseComposition c)
        {
            Character p = c.Culprit;
            Character victim = c.RedHerring;
            if (victim == null)
            {
                foreach (Character innocent in c.Innocents)
                {
                    victim = innocent;
                    break;
                }
            }

            c.Truth.DeceptionText = $"{p.G("ترك", "تركت")} {p.Name} قلماً يخص {victim.Name} في الموقع لتوجيه الشبهة.";
            Fact staging = Staging(c, $"قلم {victim.Name} وُضع في الموقع عمداً.");
            Fact suspicion = c.Establish(FactKind.SuspiciousCircumstance, victim, $"غرض شخصي يخص {victim.Name} عُثر عليه في الموقع.");
            EvidenceItem pen = c.Place(c.Scene, EvidenceModels.EngravedPen, "قلم محفور عليه اسم",
                    $"قلم معدني {{place}}، محفور عليه اسم {victim.Name}.",
                    "القلم موضوع في مكان واضح أكثر مما ينبغي.",
                    EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.FloorOpen, AnchorKind.SideTable, AnchorKind.DeskTop)
                .Shows(suspicion, 0.8)
                .Test(LabTestKind.Fingerprint,
                    "القلم خالٍ من البصمات تماماً، حتى من بصمات صاحبه. قلم يُستخدم يومياً لا يمكن أن يكون نظيفاً هكذا.",
                    "القلم مُسح ثم وُضع في مكانه. وجوده لا يدل على حضور صاحبه.")
                .Proves(staging, 0.85);
            pen.IsMisleading = true;
        }

        private static void AlteredClock(CaseComposition c)
        {
            Character p = c.Culprit;
            Fact staging = Staging(c, "التوقيت الظاهر في الموقع غُيّر عمداً.");
            GameTime faked = c.CrimeTime.AddMinutes(-70);
            if (c.Concept.Category == CrimeCategory.Fraud)
            {
                c.Place(c.Scene, EvidenceModels.UsbDrive, "ذاكرة تشغيل خارجية",
                        "ذاكرة صغيرة {place}، من النوع المستخدم لتشغيل الأجهزة.",
                        "عليها أثر لاصق كان يثبتها خلف الجهاز.",
                        EvidenceNature.Digital, DiscoveryMethod.ObliqueAngle, AnchorKind.UnderFurniture, AnchorKind.Drawer, AnchorKind.TrashBin)
                    .Test(LabTestKind.ComputerForensics,
                        $"استُخدمت الذاكرة لإرجاع ساعة الجهاز إلى {CaseCalendar.Clock(faked)} قبل تنفيذ التحويل، ثم أُعيدت الساعة إلى وضعها.",
                        "توقيت التحويل في الكشف الأولي مزوّر، والتوقيت الصحيح مستعاد من الخادم.")
                    .Proves(staging, 0.9);
                return;
            }

            c.Place(c.Scene, EvidenceModels.WallClock, "ساعة حائط متوقفة",
                    $"ساعة حائط {{place}} توقفت عند {CaseCalendar.Clock(faked)}، وزجاجها مشروخ.",
                    "عقرب الدقائق مائل قليلاً، كأن يداً دفعته.",
                    EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.WallSurface, AnchorKind.Shelf)
                .Test(LabTestKind.ToolmarkAnalysis,
                    "العقارب حُركت يدوياً بعد توقف الآلية: أثر الضغط على محور الدقائق أحدث من الشرخ.",
                    "التوقيت الظاهر على الساعة مزوّر، ولا يصلح لتحديد زمن الواقعة.")
                .Proves(staging, 0.9);
        }

        private static void FalseReport(CaseComposition c)
        {
            Character p = c.Culprit;
            Fact exposed = c.Establish(FactKind.FalseReportExposed, p, $"رواية {p.Name} عن شخص مجهول يفر من الموقع غير صحيحة.");
            Wiped(c, "المشهد نُظّف قبل تقديم البلاغ.");
            c.Place(c.Scene, EvidenceModels.Card, "سجل مستشعر الحركة",
                    "بطاقة تسجيل من مستشعر الحركة عند المدخل {place}.",
                    "أرقام السجل متسلسلة ولا ينقص منها شيء.",
                    EvidenceNature.Digital, DiscoveryMethod.ObliqueAngle, AnchorKind.Shelf, AnchorKind.Drawer, AnchorKind.Cabinet)
                .Test(LabTestKind.ComputerForensics,
                    "بين دخول صاحب البلاغ ووصول أول دورية لا توجد أي حركة أخرى عند المدخل. لم يخرج أحد.",
                    $"رواية {p.Name} عن شخص يفر من الموقع لا يدعمها أي تسجيل.")
                .Proves(exposed, 0.9);
        }
    }
}
