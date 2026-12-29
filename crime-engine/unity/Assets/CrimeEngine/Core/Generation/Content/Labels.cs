using System;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>Arabic names of every enum value that reaches the screen.</summary>
    public static class Labels
    {
        public static string Of(CrimeCategory value)
        {
            switch (value)
            {
                case CrimeCategory.Homicide: return "جريمة قتل";
                case CrimeCategory.Assault: return "اعتداء جسيم";
                case CrimeCategory.Burglary: return "سرقة وسطو";
                case CrimeCategory.Narcotics: return "تهريب وترويج مواد مخدرة";
                case CrimeCategory.Fraud: return "احتيال مالي وغسل أموال";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }

        public static string Of(MotiveKind value)
        {
            switch (value)
            {
                case MotiveKind.Inheritance: return "الميراث";
                case MotiveKind.CoverEmbezzlement: return "التستر على اختلاس";
                case MotiveKind.Debt: return "ضغط الديون";
                case MotiveKind.Revenge: return "الانتقام";
                case MotiveKind.Blackmail: return "التخلص من ابتزاز";
                case MotiveKind.PartnershipDispute: return "نزاع على الشراكة";
                case MotiveKind.InsurancePayout: return "مبلغ التأمين";
                case MotiveKind.SilenceWitness: return "إسكات شاهد";
                case MotiveKind.Greed: return "الطمع والكسب السريع";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }

        public static string Of(MethodKind value)
        {
            switch (value)
            {
                case MethodKind.BluntForce: return "أداة صلبة";
                case MethodKind.SharpForce: return "أداة حادة";
                case MethodKind.Poisoning: return "مادة سامة";
                case MethodKind.Firearm: return "سلاح ناري";
                case MethodKind.Ligature: return "الخنق برباط";
                case MethodKind.InsiderCode: return "رمز دخول داخلي";
                case MethodKind.DuplicateKey: return "مفتاح منسوخ";
                case MethodKind.ForcedEntry: return "كسر واقتحام";
                case MethodKind.ConcealedCargo: return "إخفاء داخل شحنة تجارية";
                case MethodKind.PharmacyDiversion: return "تسريب من توريدات طبية";
                case MethodKind.ForgedContracts: return "عقود مزورة";
                case MethodKind.ShellCompanies: return "شركات وهمية";
                case MethodKind.InflatedInvoices: return "فواتير مضخّمة";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }

        public static string Of(EvidenceNature value)
        {
            switch (value)
            {
                case EvidenceNature.Physical: return "دليل مادي";
                case EvidenceNature.Trace: return "أثر دقيق";
                case EvidenceNature.Digital: return "دليل رقمي";
                case EvidenceNature.Document: return "مستند";
                case EvidenceNature.Record: return "سجل رسمي";
                case EvidenceNature.Testimony: return "شهادة";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }

        public static string Of(LabTestKind value)
        {
            switch (value)
            {
                case LabTestKind.Autopsy: return "تشريح الطب الشرعي";
                case LabTestKind.MedicalExam: return "الكشف الطبي على المصاب";
                case LabTestKind.Fingerprint: return "مضاهاة البصمات";
                case LabTestKind.Dna: return "تحليل البصمة الوراثية";
                case LabTestKind.Toxicology: return "تحليل السموم";
                case LabTestKind.Ballistics: return "فحص المقذوفات";
                case LabTestKind.PhoneExtraction: return "تفريغ محتوى الهاتف";
                case LabTestKind.DocumentExam: return "فحص التزوير والمستندات";
                case LabTestKind.FiberAnalysis: return "تحليل الألياف";
                case LabTestKind.FootwearAnalysis: return "تحليل أثر الحذاء";
                case LabTestKind.ToolmarkAnalysis: return "مضاهاة آثار الأدوات";
                case LabTestKind.GlassFracture: return "تحليل كسر الزجاج";
                case LabTestKind.VideoEnhancement: return "تحسين التسجيل المرئي";
                case LabTestKind.ComputerForensics: return "الفحص الرقمي للحاسوب";
                case LabTestKind.SubstanceAnalysis: return "تحليل المواد";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }

        public static string Of(WarrantKind value)
        {
            switch (value)
            {
                case WarrantKind.AlibiRecords: return "كتاب رسمي للتحقق من حجة غياب";
                case WarrantKind.SurveillanceFootage: return "طلب تسجيلات كاميرات الطريق";
                case WarrantKind.BiometricSample: return "إذن أخذ عينة مضاهاة";
                case WarrantKind.PhoneRecords: return "إذن كشف سجل الاتصالات";
                case WarrantKind.BankRecords: return "إذن كشف الحسابات البنكية";
                case WarrantKind.SearchResidence: return "إذن تفتيش مسكن";
                case WarrantKind.SearchStorage: return "إذن تفتيش وحدة تخزين";
                case WarrantKind.Wiretap: return "إذن مراقبة الاتصالات";
                case WarrantKind.Arrest: return "أمر ضبط وإحضار";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }

        public static string Of(TopicKind value)
        {
            switch (value)
            {
                case TopicKind.Whereabouts: return "مكان وجوده وقت الواقعة";
                case TopicKind.Relationship: return "العلاقة";
                case TopicKind.LastContact: return "آخر تواصل";
                case TopicKind.SceneAccess: return "دخول الموقع";
                case TopicKind.Observations: return "الملاحظات";
                case TopicKind.Suspicions: return "الشكوك";
                case TopicKind.Finances: return "الوضع المالي";
                case TopicKind.AboutEvidence: return "حول دليل";
                case TopicKind.Secret: return "ما أخفاه";
                case TopicKind.FinalAccount: return "الرواية الأخيرة";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }

        public static string Of(ToolKind value)
        {
            switch (value)
            {
                case ToolKind.None: return "اليدان";
                case ToolKind.Flashlight: return "المصباح";
                case ToolKind.UvLight: return "الأشعة فوق البنفسجية";
                case ToolKind.Magnifier: return "العدسة المكبّرة";
                case ToolKind.FingerprintPowder: return "مسحوق البصمات";
                case ToolKind.EvidenceBag: return "كيس التحريز";
                case ToolKind.Camera: return "الكاميرا";
                default: throw new ArgumentOutOfRangeException(nameof(value));
            }
        }
    }
}
