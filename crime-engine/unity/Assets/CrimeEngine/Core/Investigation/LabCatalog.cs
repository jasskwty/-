using System;
using System.Collections.Generic;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// What a laboratory can do with each kind of object. The list depends on the object alone, never on whether it
    /// matters to the case, so the menu of tests gives nothing away.
    /// </summary>
    public static class LabCatalog
    {
        private static readonly LabTestKind[] Handled = { LabTestKind.Fingerprint, LabTestKind.Dna };
        private static readonly LabTestKind[] Paper = { LabTestKind.DocumentExam, LabTestKind.Fingerprint };
        private static readonly LabTestKind[] Phones = { LabTestKind.PhoneExtraction, LabTestKind.Fingerprint };
        private static readonly LabTestKind[] Storage = { LabTestKind.ComputerForensics, LabTestKind.Fingerprint };
        private static readonly LabTestKind[] Drinks = { LabTestKind.Fingerprint, LabTestKind.Toxicology };
        private static readonly LabTestKind[] Textiles = { LabTestKind.FiberAnalysis, LabTestKind.Dna };
        private static readonly LabTestKind[] Substances = { LabTestKind.SubstanceAnalysis, LabTestKind.Fingerprint };
        private static readonly LabTestKind[] Tools = { LabTestKind.ToolmarkAnalysis, LabTestKind.Fingerprint };

        public static IReadOnlyList<LabTestKind> TestsFor(string modelId)
        {
            switch (modelId)
            {
                case EvidenceModels.BodySheet: return new[] { LabTestKind.Autopsy };
                case EvidenceModels.BodyOutline: return new[] { LabTestKind.MedicalExam };
                case EvidenceModels.CoffeeCup:
                case EvidenceModels.TeaGlass:
                case EvidenceModels.TumblerGlass: return Drinks;
                case EvidenceModels.Pistol: return new[] { LabTestKind.Ballistics, LabTestKind.Fingerprint, LabTestKind.Dna };
                case EvidenceModels.Casing: return new[] { LabTestKind.Ballistics, LabTestKind.Fingerprint };
                case EvidenceModels.Cord:
                case EvidenceModels.Cloth:
                case EvidenceModels.Jacket: return Textiles;
                case EvidenceModels.Glove: return new[] { LabTestKind.Dna, LabTestKind.SubstanceAnalysis };
                case EvidenceModels.Crowbar:
                case EvidenceModels.Key:
                case EvidenceModels.Padlock: return Tools;
                case EvidenceModels.Phone:
                case EvidenceModels.BurnerPhone: return Phones;
                case EvidenceModels.Laptop:
                case EvidenceModels.UsbDrive:
                case EvidenceModels.AlarmPanel:
                case EvidenceModels.Card: return Storage;
                case EvidenceModels.CameraModule: return new[] { LabTestKind.VideoEnhancement, LabTestKind.Fingerprint };
                case EvidenceModels.Document:
                case EvidenceModels.Contract:
                case EvidenceModels.Ledger:
                case EvidenceModels.Receipt:
                case EvidenceModels.NoteTorn:
                case EvidenceModels.Envelope: return Paper;
                case EvidenceModels.PillBottle:
                case EvidenceModels.Vial:
                case EvidenceModels.PowderBag:
                case EvidenceModels.CargoCrate: return Substances;
                case EvidenceModels.Shoe:
                case EvidenceModels.Shoeprint: return new[] { LabTestKind.FootwearAnalysis };
                case EvidenceModels.WallClock:
                case EvidenceModels.Wristwatch: return Tools;
                case EvidenceModels.GlassShards: return new[] { LabTestKind.GlassFracture };
                case EvidenceModels.Fingerprint: return new[] { LabTestKind.Fingerprint };
                case EvidenceModels.Hair:
                case EvidenceModels.TraceDrops: return new[] { LabTestKind.Dna };
                case EvidenceModels.Fiber: return new[] { LabTestKind.FiberAnalysis };
                case EvidenceModels.Toolmark: return new[] { LabTestKind.ToolmarkAnalysis };
                case EvidenceModels.WipeMarks:
                case EvidenceModels.Residue: return new[] { LabTestKind.SubstanceAnalysis };
                default: return Handled;
            }
        }

        /// <summary>Usual duration when the case itself does not set one.</summary>
        public static double UsualHours(LabTestKind test)
        {
            switch (test)
            {
                case LabTestKind.Autopsy: return 8;
                case LabTestKind.MedicalExam: return 4;
                case LabTestKind.Fingerprint: return 4;
                case LabTestKind.Dna: return 10;
                case LabTestKind.Toxicology: return 8;
                case LabTestKind.Ballistics: return 6;
                case LabTestKind.PhoneExtraction: return 6;
                case LabTestKind.DocumentExam: return 5;
                case LabTestKind.FiberAnalysis: return 6;
                case LabTestKind.FootwearAnalysis: return 5;
                case LabTestKind.ToolmarkAnalysis: return 5;
                case LabTestKind.GlassFracture: return 5;
                case LabTestKind.VideoEnhancement: return 8;
                case LabTestKind.ComputerForensics: return 7;
                case LabTestKind.SubstanceAnalysis: return 6;
                default: throw new ArgumentOutOfRangeException(nameof(test));
            }
        }

        /// <summary>What was done, in the words a report would use.</summary>
        internal static string Procedure(LabTestKind test)
        {
            switch (test)
            {
                case LabTestKind.Autopsy: return "أُجري الفحص الظاهري ثم الفحص الداخلي وفق الأصول الطبية المتبعة، مع حفظ كرامة المتوفى، وأُخذت عينات للسموم والأنسجة.";
                case LabTestKind.MedicalExam: return "راجع الطبيب الشرعي ملف الإسعاف والصور الطبية، وعاين موضع الإصابة بحضور الطبيب المعالج.";
                case LabTestKind.Fingerprint: return "أُظهرت الآثار بالبودرة المغناطيسية ثم بالتبخير، وصُوّرت، وقورنت النقاط المميزة بالنماذج المتاحة.";
                case LabTestKind.Dna: return "أُخذت مسحات من مواضع مختلفة، واستُخلص الحمض النووي وضُخّم، وقورنت المواقع الوراثية بالعينات المتاحة مع عينة ضابطة.";
                case LabTestKind.Toxicology: return "حُلل الراسب بالفصل الكروماتوغرافي المقترن بمطياف الكتلة، وكُررت القراءة مرتين.";
                case LabTestKind.Ballistics: return "قيس العيار ووُثقت الأخاديد وأثر الإبرة تحت المجهر المقارن.";
                case LabTestKind.PhoneExtraction: return "أُخذت نسخة طبق الأصل من الذاكرة قبل أي فتح، ثم استُرجعت السجلات المحذوفة من النسخة لا من الجهاز.";
                case LabTestKind.DocumentExam: return "فُحص الورق والحبر تحت أطوال موجية مختلفة، وقورن الخط بنماذج معتمدة.";
                case LabTestKind.FiberAnalysis: return "فُحصت الألياف بالمجهر المستقطب، وقيس طيف الصبغة.";
                case LabTestKind.FootwearAnalysis: return "رُفع الأثر بالهلام وصُوّر بالمقياس الطبيعي، وقيست النقشة ومواضع التآكل.";
                case LabTestKind.ToolmarkAnalysis: return "أُخذ قالب سيليكون للأثر، وفُحصت الخدوش تحت المجهر المقارن.";
                case LabTestKind.GlassFracture: return "رُتبت الشظايا وفُحصت خطوط الكسر على حوافها لتحديد جهة القوة.";
                case LabTestKind.VideoEnhancement: return "نُسخ التسجيل دون ضغط، وعولجت الإضاءة والضجيج إطاراً بإطار، مع حفظ الأصل.";
                case LabTestKind.ComputerForensics: return "أُخذت صورة كاملة من وحدة التخزين، وفُحصت سجلات النظام والملفات المحذوفة على النسخة.";
                case LabTestKind.SubstanceAnalysis: return "أُجري اختبار أولي ثم تحليل تأكيدي بمطياف الكتلة على عينتين مستقلتين.";
                default: throw new ArgumentOutOfRangeException(nameof(test));
            }
        }

        /// <summary>The result of a test that had nothing to find.</summary>
        internal static string NothingFound(LabTestKind test)
        {
            switch (test)
            {
                case LabTestKind.Fingerprint: return "آثار متداخلة ومطموسة، ولا أثر صالح للمضاهاة.";
                case LabTestKind.Dna: return "كمية المادة الوراثية أقل من الحد اللازم لبصمة كاملة.";
                case LabTestKind.Toxicology: return "لا وجود لأي مركّب دوائي أو سام في الراسب.";
                case LabTestKind.DocumentExam: return "الورقة سليمة ولا تعديل فيها، ومحتواها كما يظهر.";
                case LabTestKind.PhoneExtraction: return "السجلات مكتملة، ولا محذوفات خلال الشهر الأخير.";
                case LabTestKind.ComputerForensics: return "لا ملفات محذوفة ولا دخول غير معتاد.";
                case LabTestKind.FiberAnalysis: return "ألياف شائعة لا تميز قطعة بعينها.";
                case LabTestKind.SubstanceAnalysis: return "النتيجة سلبية لكل المواد المدرجة في الجداول.";
                case LabTestKind.ToolmarkAnalysis: return "الخدوش قديمة وناتجة عن استعمال معتاد.";
                case LabTestKind.FootwearAnalysis: return "تآكل معتاد يناسب استعمالاً يومياً، ولا أثر مرفوع يطابقه حتى الآن.";
                default: return "لم يُظهر الفحص ما يفيد التحقيق.";
            }
        }
    }
}
