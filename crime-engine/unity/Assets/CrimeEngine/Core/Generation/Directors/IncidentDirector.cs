using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>What the crime itself left behind: how it was done, and when.</summary>
    internal static class IncidentDirector
    {
        public static void Run(CaseComposition c)
        {
            GroundTruth truth = c.Truth;
            truth.Method = c.Concept.Method;
            string window = Window(c);
            c.Establish(FactKind.TimeEstablished, null, "وقعت الجريمة " + window + ".");

            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                case CrimeCategory.Assault:
                    Harm(c);
                    break;
                case CrimeCategory.Burglary:
                    Burglary(c);
                    break;
                case CrimeCategory.Narcotics:
                    Narcotics(c);
                    break;
                case CrimeCategory.Fraud:
                    Fraud(c);
                    break;
            }

            AddContactTrail(c);
        }

        public static string Window(CaseComposition c)
        {
            return "بين " + CaseCalendar.Clock(c.Truth.WindowStart) + " و" + CaseCalendar.Clock(c.Truth.WindowEnd);
        }

        private static void Harm(CaseComposition c)
        {
            CaseSubject s = c.Subject;
            InstrumentScript instrument = InstrumentScripts.Choose(c.Concept.Method, c.Concept.Environment, s.Kind, c.Random("instrument"));
            c.Instrument = instrument;
            c.Truth.MethodText = instrument.MethodText;
            c.Truth.InstrumentName = instrument.Name;
            Fact time = c.Known(FactKind.TimeEstablished, null);
            Fact method = c.Establish(FactKind.MethodEstablished, null, "وسيلة التنفيذ: " + instrument.MethodText + ".");
            string window = Window(c);

            if (s.Kind == SubjectKind.Deceased)
            {
                c.Place(c.Scene, EvidenceModels.BodySheet, "موقع المجني عليه",
                        $"غطّى المسعفون {s.G("المجني عليه", "المجني عليها")} بعد توثيق الوضعية بالصور. لا آثار مقاومة ظاهرة حول المكان.",
                        "المسافة إلى الباب قصيرة، وقطع الأثاث القريبة في أماكنها المعتادة.",
                        EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.Body)
                    .Test(LabTestKind.Autopsy,
                        instrument.MedicalFindings + $" تحدد المؤشرات الحيوية زمن الوفاة {window}.",
                        instrument.MedicalConclusion + $" الزمن التقديري {window}.")
                    .Proves(time, 0.9).Proves(method, 0.9);
            }
            else
            {
                c.Place(c.Scene, EvidenceModels.BodyOutline, "الموضع الذي وُجد فيه المصاب",
                        $"علامات حددها المسعفون للموضع الذي {s.G("وُجد فيه المصاب", "وُجدت فيه المصابة")} قبل النقل إلى المستشفى.",
                        "السجادة مجعدة في اتجاه واحد، كأن أحداً تراجع خطوتين.",
                        EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.Body)
                    .Test(LabTestKind.MedicalExam,
                        instrument.MedicalFindings + $" حالة الأنسجة عند الوصول تضع زمن الإصابة {window}.",
                        instrument.MedicalConclusion + $" الزمن التقديري {window}.")
                    .Proves(time, 0.9).Proves(method, 0.9);

                EvidenceItem testimony = c.Deliver(
                    WarrantKind.Arrest, null, EvidenceModels.Document, $"الإفادة الأولى من {s.Name}",
                    $"{s.G("استعاد", "استعادت")} {s.ShortName} الوعي الكامل. جاء في الإفادة: «كان الضوء خافتاً. لم أر الوجه، لكن الصوت مألوف، وكنت قد تحدثت مع {c.Culprit.FirstName} في اليوم نفسه وانتهت المكالمة بخلاف».",
                    "الطبيب المعالج وقّع على أهلية الإدلاء بالإفادة.", 0);
                testimony.DeliveredBy = null;
                testimony.ArrivesAt = c.File.InvestigationStart.AddHours(26);
                testimony.Nature = EvidenceNature.Testimony;
                testimony.Shows(c.Establish(FactKind.SuspiciousCircumstance, c.Culprit, HiddenContactText(c)), 0.6);
            }

            if (c.Concept.Deception != DeceptionKind.AlteredClock)
            {
                c.Place(c.Scene, EvidenceModels.Wristwatch, "ساعة يد متوقفة",
                        $"ساعة يد زجاجها مكسور {{place}}، وعقاربها متوقفة عند {CaseCalendar.Clock(c.CrimeTime)}.",
                        "أثر الصدمة في الزجاج وفي حافة الإطار نفسها.",
                        EvidenceNature.Physical, DiscoveryMethod.ObliqueAngle,
                        AnchorKind.UnderFurniture, AnchorKind.FloorOpen, AnchorKind.UnderRug)
                    .Shows(time, 0.5);
            }
        }

        private static void Burglary(CaseComposition c)
        {
            Fact time = c.Known(FactKind.TimeEstablished, null);
            Character p = c.Culprit;
            string clock = CaseCalendar.Clock(c.CrimeTime.AddMinutes(-3));
            MethodKind method = c.Concept.Method;
            string methodText;
            string panelFindings;
            string panelConclusion;
            switch (method)
            {
                case MethodKind.InsiderCode:
                    methodText = "دخول برمز صحيح من داخل المنشأة";
                    panelFindings = $"عُطّل النظام عند {clock} برمز صحيح أُدخل من المحاولة الأولى. الرمز مخصص ل{p.Name} ولم يُغيّر منذ عام.";
                    panelConclusion = "الدخول تم بمعرفة مسبقة بالرمز. لا أثر لاختراق إلكتروني.";
                    break;
                case MethodKind.DuplicateKey:
                    methodText = "دخول بمفتاح منسوخ";
                    panelFindings = $"لم يُسجل أي إنذار. فُتح الباب الرئيسي عند {clock} دون أثر قوة، وأُغلق النظام خلال المهلة المسموحة.";
                    panelConclusion = "من دخل كان يحمل مفتاحاً ويعرف مهلة النظام.";
                    break;
                default:
                    methodText = "كسر منفذ الدخول بأداة رافعة";
                    panelFindings = $"سُجل اهتزاز عند {clock} ثم انقطع التيار عن الحساس بعد 12 ثانية.";
                    panelConclusion = "الدخول تم بالقوة مع معرفة بمكان الحساس.";
                    break;
            }

            c.Truth.MethodText = methodText;
            Fact methodFact = c.Establish(FactKind.MethodEstablished, null, "وسيلة التنفيذ: " + methodText + ".");
            EvidenceItem panel = c.Place(c.Scene, EvidenceModels.AlarmPanel, "لوحة نظام الإنذار",
                    "لوحة الإنذار تعمل، والشاشة تعرض آخر حدث مسجل دون تفاصيل.",
                    "الغطاء السفلي مغلق بإحكام، ولا خدوش حول المسامير.",
                    EvidenceNature.Digital, DiscoveryMethod.NakedEye, AnchorKind.WallSurface)
                .Test(LabTestKind.ComputerForensics, panelFindings, panelConclusion)
                .Proves(time, 0.9).Proves(methodFact, method == MethodKind.ForcedEntry ? 0.6 : 0.8);
            if (method == MethodKind.InsiderCode)
            {
                Fact means = c.Establish(FactKind.MeansLinked, p, MeansDirector.MeansText(c, p));
                panel.Proves(means, 0.75);
            }

            c.Place(c.Scene, EvidenceModels.Document, "قائمة المفقودات",
                    MissingItems(c), $"آخر جرد مؤرخ بيوم الواقعة، والتوقيع ل{c.Reporter.Name}.",
                    EvidenceNature.Document, DiscoveryMethod.NakedEye, AnchorKind.DeskTop, AnchorKind.Counter)
                .Shows(time, 0.35);
        }

        private static string MissingItems(CaseComposition c)
        {
            switch (c.Concept.Environment)
            {
                case EnvironmentKind.JewelryStore:
                    return "القائمة تضم طقمين من الذهب وعلبة ساعات فاخرة وأحجاراً غير مركبة. تُركت القطع المقلدة في أماكنها، وكأن الفاعل يعرف الفرق.";
                case EnvironmentKind.CorporateOffice:
                    return "القائمة تضم مبلغاً نقدياً من الخزنة وملفات مراجعة وعلبة ساعات للهدايا. لم تُمس الأجهزة الغالية الظاهرة.";
                default:
                    return "القائمة تضم مجوهرات عائلية ومبلغاً نقدياً وعلبة ساعات. لم تُفتح سوى الأماكن التي كانت القطع فيها.";
            }
        }

        private static void Narcotics(CaseComposition c)
        {
            bool cargo = c.Concept.Method == MethodKind.ConcealedCargo;
            string methodText = cargo ? "إخفاء مواد مخدرة داخل شحنة تجارية" : "تسريب أدوية مقيّدة من توريدات طبية";
            c.Truth.MethodText = methodText;
            Fact time = c.Known(FactKind.TimeEstablished, null);
            Fact method = c.Establish(FactKind.MethodEstablished, null, "وسيلة التنفيذ: " + methodText + ".");
            Fact means = c.Establish(FactKind.MeansLinked, c.Culprit, MeansDirector.MeansText(c, c.Culprit));

            if (cargo)
            {
                c.Place(c.Scene, EvidenceModels.CargoCrate, "صندوق شحن بقاع مزدوج",
                        "صندوق خشبي ضمن شحنة قطع غيار. القاع من الداخل أعلى من مستواه في الخارج.",
                        "المسامير في زاوية واحدة لامعة، وبقية المسامير صدئة.",
                        EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.FloorOpen)
                    .Test(LabTestKind.SubstanceAnalysis,
                        "رُفعت عينات من التجويف السفلي. النتيجة إيجابية لمادة مدرجة في جداول المواد المحظورة.",
                        "الصندوق استُخدم لإخفاء مواد مخدرة داخل شحنة قانونية.")
                    .Proves(method, 0.9)
                    .Test(LabTestKind.Fingerprint,
                        "ظهرت بصمتان على الوجه الداخلي للقاع المزدوج، حيث لا تصل يد من يتعامل مع الصندوق في العمل المعتاد.",
                        $"البصمتان تطابقان بصمة {c.Culprit.Name}.")
                    .Matching(c.Culprit, "البصمتان صالحتان للمضاهاة، ولا تطابقان أي عينة متوفرة.")
                    .Proves(means, 0.8);
            }
            else
            {
                c.Place(c.Scene, EvidenceModels.PillBottle, "عبوات دواء بأرقام مشطوبة",
                        "ثلاث عبوات من صنف مقيّد. رقم التشغيلة مشطوب على كل منها بأداة رفيعة.",
                        "تحت ضوء مائل يمكن قراءة أول رقمين من التشغيلة.",
                        EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.Shelf, AnchorKind.Counter)
                    .Test(LabTestKind.SubstanceAnalysis,
                        "المحتوى مطابق لأصناف خاضعة للرقابة. استُعيد رقم التشغيلة كيميائياً، وهو مسجل ضمن توريد لمستشفى حكومي.",
                        "العبوات مسرّبة من توريدات طبية ومُعدّة للبيع خارج القانون.")
                    .Proves(method, 0.9)
                    .Test(LabTestKind.Fingerprint,
                        "ظهرت بصمة كاملة فوق موضع الشطب مباشرة.",
                        $"البصمة تطابق بصمة {c.Culprit.Name}.")
                    .Matching(c.Culprit, "البصمة صالحة للمضاهاة، ولا تطابق أي عينة متوفرة.")
                    .Proves(means, 0.8);
            }

            c.Place(c.Scene, EvidenceModels.Document, "سجل البوابة",
                    $"في السجل خروج شاحنة عند {CaseCalendar.Clock(c.CrimeTime)} بلا إذن خروج مرفق، وخانة التوقيع فارغة.",
                    "السطر الذي قبله والذي بعده مكتوبان بخط واحد، أما هذا السطر فبقلم مختلف.",
                    EvidenceNature.Document, DiscoveryMethod.NakedEye, AnchorKind.DeskTop, AnchorKind.Counter)
                .Shows(time, 0.8);
        }

        private static void Fraud(CaseComposition c)
        {
            Character p = c.Culprit;
            string methodText;
            string model;
            string name;
            string description;
            string note;
            string findings;
            string conclusion;
            switch (c.Concept.Method)
            {
                case MethodKind.ForgedContracts:
                    methodText = "تزوير عقود توريد وتحويل قيمتها";
                    model = EvidenceModels.Contract;
                    name = "عقد توريد مشكوك فيه";
                    description = "عقد توريد بقيمة كبيرة مع مورّد لا يظهر اسمه في أي ملف آخر.";
                    note = "التوقيع في الصفحتين الأولى والأخيرة متطابق تماماً، حتى في رجفة القلم.";
                    findings = $"التوقيع منقول عن مستند سابق بالمسح الضوئي. الحبر في خانة التاريخ يطابق حبر قلم مسجل في عهدة {p.Name}.";
                    conclusion = "العقد مزوّر، والتزوير تم داخل المكتب.";
                    break;
                case MethodKind.ShellCompanies:
                    methodText = "تمرير أموال عبر شركات وهمية";
                    model = EvidenceModels.Document;
                    name = "سجل تجاري لشركة خدمات";
                    description = "نسخة من سجل تجاري لشركة خدمات تأسست قبل عام، ولا هاتف لها ولا موظفين.";
                    note = "عنوان الشركة صندوق بريد، ورقمه مكتوب بالقلم على ظهر الورقة.";
                    findings = $"السجل أصلي، لكن بيانات المؤسس مستعارة. صندوق البريد مستأجر بتوقيع {p.Name}.";
                    conclusion = "الشركة واجهة لا نشاط لها، وتُستخدم لاستقبال التحويلات.";
                    break;
                default:
                    methodText = "تضخيم فواتير وتحويل الفرق";
                    model = EvidenceModels.Ledger;
                    name = "دفتر فواتير الموردين";
                    description = "دفتر فواتير. سعر الصنف نفسه يتضاعف ثلاث مرات خلال شهرين.";
                    note = "أرقام الفواتير متتالية رغم أن المورّدين مختلفون.";
                    findings = $"طُبعت الفواتير على طابعة واحدة. التعديلات اليدوية بخط {p.Name}.";
                    conclusion = "الفواتير مضخّمة بانتظام، والفرق حُوّل إلى خارج الشركة.";
                    break;
            }

            c.Truth.MethodText = methodText;
            Fact time = c.Known(FactKind.TimeEstablished, null);
            Fact method = c.Establish(FactKind.MethodEstablished, null, "وسيلة التنفيذ: " + methodText + ".");
            Fact means = c.Establish(FactKind.MeansLinked, p, MeansDirector.MeansText(c, p));

            c.Place(c.Scene, model, name, description, note, EvidenceNature.Document, DiscoveryMethod.NakedEye, AnchorKind.DeskTop, AnchorKind.Shelf)
                .Test(LabTestKind.DocumentExam, findings, conclusion)
                .Proves(method, 0.9).Proves(means, 0.65);

            c.Place(c.Scene, EvidenceModels.Laptop, "حاسوب المكتب",
                    $"الحاسوب مغلق. على الشاشة ورقة لاصقة: «آخر تحويل {CaseCalendar.Clock(c.CrimeTime)}؟»",
                    "لوحة المفاتيح أنظف من الطاولة التي تحتها.",
                    EvidenceNature.Digital, DiscoveryMethod.NakedEye, AnchorKind.Computer)
                .Shows(time, 0.4)
                .Test(LabTestKind.ComputerForensics,
                    $"نُفذ التحويل الأخير عند {CaseCalendar.Clock(c.CrimeTime)} من هذا الجهاز نفسه، لا عن بُعد. حُذف سجل الدخول ثم استُعيد من النسخة الاحتياطية.",
                    $"جلسة العمل فُتحت بكلمة مرور {p.Name} من لوحة المفاتيح مباشرة.")
                .Proves(time, 0.9).Proves(means, 0.55);
        }

        /// <summary>The call the culprit made shortly before the crime and then tried to erase.</summary>
        private static void AddContactTrail(CaseComposition c)
        {
            CaseSubject s = c.Subject;
            Character p = c.Culprit;
            Fact contact = c.Establish(FactKind.SuspiciousCircumstance, p, HiddenContactText(c));
            string clock = CaseCalendar.Clock(c.ContactTime);
            bool harm = s.Kind == SubjectKind.Deceased || s.Kind == SubjectKind.Injured;
            string owner = harm ? "هاتف " + s.Name : "الهاتف الداخلي للموقع";
            c.Place(c.Scene, EvidenceModels.Phone, owner,
                    harm
                        ? "الهاتف مغلق بكلمة مرور، وعلى الشاشة إشعار بأن سجل المكالمات غير متاح."
                        : "هاتف مكتبي بشاشة صغيرة. سجل المكالمات الواردة يبدأ من صباح اليوم التالي للواقعة.",
                    "آثار أصابع كثيرة متداخلة على الشاشة، ولا يمكن فصلها بالعين.",
                    EvidenceNature.Digital, DiscoveryMethod.NakedEye, AnchorKind.SideTable, AnchorKind.DeskTop, AnchorKind.Counter)
                .Test(LabTestKind.PhoneExtraction,
                    $"استُعيد سجل محذوف: مكالمة واردة من {p.Name} عند {clock} مدتها أربع دقائق. الحذف تم يدوياً بعد الواقعة.",
                    $"تواصل {p.Name} مع الموقع قبل الواقعة بأقل من {CaseCalendar.DurationAfterPreposition(Round(c.CrimeTime - c.ContactTime))}، ثم أُخفي السجل.")
                .Proves(contact, 0.9);
            Whereabouts caller = p.TrueWhereabouts.Find(w => w.Contains(c.ContactTime));
            c.AddEvent(c.ContactTime, caller == null ? CaseComposition.OutsideSceneId : caller.PlaceId, $"{p.G("اتصل", "اتصلت")} {p.Name} بالموقع {p.G("ليتأكد", "لتتأكد")} من الظروف.", p);
        }

        public static string HiddenContactText(CaseComposition c)
        {
            return $"{c.Culprit.G("أخفى", "أخفت")} {c.Culprit.Name} مكالمة سبقت الواقعة مباشرة.";
        }

        private static int Round(int minutes)
        {
            return (minutes / 30 + 1) * 30;
        }
    }
}
