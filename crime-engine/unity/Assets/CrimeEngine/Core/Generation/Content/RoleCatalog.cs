using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>A position a character can hold around the subject of the case.</summary>
    internal sealed class RoleDefinition
    {
        public string Id;

        /// <summary>{0} is the subject's name, {1} the business name.</summary>
        public string MaleRelation;
        public string FemaleRelation;

        /// <summary>Used instead when the subject is an institution. Null when the role needs a person.</summary>
        public string MaleInstitutionRelation;
        public string FemaleInstitutionRelation;

        public string[] MaleJobs;
        public string[] FemaleJobs;
        public int MinAge;
        public int MaxAge;
        public EnvironmentKind[] Scenes;
        public MotiveKind[] Motives;

        /// <summary>Holds a key, a code or a job that explains being at the scene.</summary>
        public bool HasAccess;

        /// <summary>Plausible first person to find the scene.</summary>
        public bool CanReport;

        public SecretKind[] Secrets;
        public OutfitKind[] MaleOutfits;
        public OutfitKind[] FemaleOutfits;
    }

    internal static class RoleCatalog
    {
        private static readonly EnvironmentKind[] Homes = { EnvironmentKind.VillaStudy, EnvironmentKind.Apartment };

        private static readonly EnvironmentKind[] Businesses =
        {
            EnvironmentKind.JewelryStore, EnvironmentKind.CorporateOffice, EnvironmentKind.Warehouse
        };

        private static readonly EnvironmentKind[] Everywhere =
        {
            EnvironmentKind.VillaStudy, EnvironmentKind.Apartment, EnvironmentKind.JewelryStore,
            EnvironmentKind.CorporateOffice, EnvironmentKind.Warehouse
        };

        private static readonly OutfitKind[] FormalMen = { OutfitKind.Suit, OutfitKind.Dishdasha, OutfitKind.ShirtAndTrousers };
        private static readonly OutfitKind[] FormalWomen = { OutfitKind.Suit, OutfitKind.Abaya, OutfitKind.ShirtAndTrousers };
        private static readonly OutfitKind[] CasualMen = { OutfitKind.ShirtAndTrousers, OutfitKind.Dishdasha };
        private static readonly OutfitKind[] CasualWomen = { OutfitKind.ShirtAndTrousers, OutfitKind.Abaya };
        private static readonly OutfitKind[] Workers = { OutfitKind.Workwear };

        public static readonly RoleDefinition[] All =
        {
            new RoleDefinition
            {
                Id = "spouse", MaleRelation = "زوج {0}، ويقيمان منفصلين", FemaleRelation = "زوجة {0}، ويقيمان منفصلين",
                MaleJobs = new[] { "مهندس معماري", "مدير مشاريع", "طبيب أسنان" },
                FemaleJobs = new[] { "مصممة ديكور", "مديرة معرض فني", "أستاذة جامعية" },
                MinAge = 32, MaxAge = 58, Scenes = Homes, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Inheritance, MotiveKind.InsurancePayout, MotiveKind.Debt, MotiveKind.Revenge },
                Secrets = new[] { SecretKind.TherapySessions, SecretKind.HiddenLoan, SecretKind.RemovedLetter },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "sibling", MaleRelation = "شقيق {0}", FemaleRelation = "شقيقة {0}",
                MaleJobs = new[] { "تاجر سيارات", "موظف حكومي", "صاحب ورشة نجارة" },
                FemaleJobs = new[] { "معلمة", "صاحبة متجر أزياء", "موظفة بنك" },
                MinAge = 28, MaxAge = 62, Scenes = Everywhere, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Inheritance, MotiveKind.Debt, MotiveKind.Revenge },
                Secrets = new[] { SecretKind.HiddenLoan, SecretKind.RelativeInTreatment, SecretKind.TherapySessions },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            },
            new RoleDefinition
            {
                Id = "nephew", MaleRelation = "ابن شقيق {0}", FemaleRelation = "ابنة شقيق {0}",
                MaleJobs = new[] { "طالب دراسات عليا", "مصور مستقل", "مبرمج ألعاب" },
                FemaleJobs = new[] { "طالبة حقوق", "مصممة جرافيك", "متدربة في شركة إعلام" },
                MinAge = 21, MaxAge = 33, Scenes = Homes, HasAccess = false, CanReport = false,
                Motives = new[] { MotiveKind.Inheritance, MotiveKind.Debt },
                Secrets = new[] { SecretKind.SecondJob, SecretKind.PrivateMarriage, SecretKind.HiddenLoan },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            },
            new RoleDefinition
            {
                Id = "partner", MaleRelation = "شريك {0} في {1}", FemaleRelation = "شريكة {0} في {1}",
                MaleInstitutionRelation = "شريك في {1}", FemaleInstitutionRelation = "شريكة في {1}",
                MaleJobs = new[] { "رجل أعمال", "مدير تنفيذي" }, FemaleJobs = new[] { "سيدة أعمال", "مديرة تنفيذية" },
                MinAge = 35, MaxAge = 64, Scenes = Everywhere, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.PartnershipDispute, MotiveKind.CoverEmbezzlement, MotiveKind.InsurancePayout, MotiveKind.Greed, MotiveKind.Debt, MotiveKind.SilenceWitness },
                Secrets = new[] { SecretKind.TherapySessions, SecretKind.PrivateMarriage, SecretKind.RemovedLetter },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "accountant", MaleRelation = "محاسب {1}", FemaleRelation = "محاسبة {1}",
                MaleInstitutionRelation = "محاسب {1}", FemaleInstitutionRelation = "محاسبة {1}",
                MaleJobs = new[] { "محاسب قانوني" }, FemaleJobs = new[] { "محاسبة قانونية" },
                MinAge = 28, MaxAge = 57, Scenes = Everywhere, HasAccess = true, CanReport = false,
                Motives = new[] { MotiveKind.CoverEmbezzlement, MotiveKind.Debt, MotiveKind.Blackmail, MotiveKind.Greed },
                Secrets = new[] { SecretKind.JobInterview, SecretKind.ForgedDegree, SecretKind.SecondJob },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "assistant", MaleRelation = "مدير مكتب {0}", FemaleRelation = "مديرة مكتب {0}",
                MaleInstitutionRelation = "مدير مكتب الإدارة في {1}", FemaleInstitutionRelation = "مديرة مكتب الإدارة في {1}",
                MaleJobs = new[] { "مدير مكتب تنفيذي" }, FemaleJobs = new[] { "مديرة مكتب تنفيذية" },
                MinAge = 25, MaxAge = 48, Scenes = Everywhere, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Blackmail, MotiveKind.Revenge, MotiveKind.Debt, MotiveKind.SilenceWitness, MotiveKind.Greed },
                Secrets = new[] { SecretKind.JobInterview, SecretKind.PrivateMarriage, SecretKind.RemovedLetter },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "neighbor", MaleRelation = "جار {0}", FemaleRelation = "جارة {0}",
                MaleJobs = new[] { "ضابط بحري متقاعد", "صاحب مكتبة" }, FemaleJobs = new[] { "ممرضة", "مترجمة مستقلة" },
                MinAge = 30, MaxAge = 68, Scenes = Homes, HasAccess = false, CanReport = true,
                Motives = new[] { MotiveKind.Revenge, MotiveKind.Blackmail, MotiveKind.Debt },
                Secrets = new[] { SecretKind.TherapySessions, SecretKind.RelativeInTreatment, SecretKind.SecondJob },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            },
            new RoleDefinition
            {
                Id = "guard", MaleRelation = "حارس أمن الموقع", FemaleRelation = "موظفة أمن الموقع",
                MaleInstitutionRelation = "حارس أمن {1}", FemaleInstitutionRelation = "موظفة أمن {1}",
                MaleJobs = new[] { "حارس أمن" }, FemaleJobs = new[] { "موظفة أمن" },
                MinAge = 26, MaxAge = 60, Scenes = Businesses, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Debt, MotiveKind.Greed, MotiveKind.SilenceWitness },
                Secrets = new[] { SecretKind.LeftPost, SecretKind.SecondJob },
                MaleOutfits = Workers, FemaleOutfits = Workers
            },
            new RoleDefinition
            {
                Id = "housekeeper", MaleRelation = "مدبّر منزل {0}", FemaleRelation = "مدبّرة منزل {0}",
                MaleJobs = new[] { "مدبّر منزل" }, FemaleJobs = new[] { "مدبّرة منزل" },
                MinAge = 30, MaxAge = 60, Scenes = Homes, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Debt, MotiveKind.Revenge, MotiveKind.Blackmail },
                Secrets = new[] { SecretKind.RelativeInTreatment, SecretKind.SecondJob, SecretKind.RemovedLetter },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            },
            new RoleDefinition
            {
                Id = "driver", MaleRelation = "سائق {0} الخاص", FemaleRelation = "سائقة {0} الخاصة",
                MaleJobs = new[] { "سائق خاص" }, FemaleJobs = new[] { "سائقة خاصة" },
                MinAge = 27, MaxAge = 56, Scenes = Homes, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Debt, MotiveKind.Blackmail, MotiveKind.Revenge },
                Secrets = new[] { SecretKind.SecondJob, SecretKind.RelativeInTreatment },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            },
            new RoleDefinition
            {
                Id = "friend", MaleRelation = "صديق {0} منذ سنوات", FemaleRelation = "صديقة {0} منذ سنوات",
                MaleJobs = new[] { "صاحب مطعم", "مدرب رياضي", "صحفي" }, FemaleJobs = new[] { "صاحبة مشغل خزف", "صحفية", "مدربة لغات" },
                MinAge = 28, MaxAge = 60, Scenes = Homes, HasAccess = false, CanReport = true,
                Motives = new[] { MotiveKind.Debt, MotiveKind.Revenge, MotiveKind.Blackmail },
                Secrets = new[] { SecretKind.HiddenLoan, SecretKind.TherapySessions, SecretKind.PrivateMarriage },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            },
            new RoleDefinition
            {
                Id = "lawyer", MaleRelation = "محامي {0}", FemaleRelation = "محامية {0}",
                MaleInstitutionRelation = "المستشار القانوني لدى {1}", FemaleInstitutionRelation = "المستشارة القانونية لدى {1}",
                MaleJobs = new[] { "محامٍ" }, FemaleJobs = new[] { "محامية" },
                MinAge = 32, MaxAge = 62, Scenes = Everywhere, HasAccess = false, CanReport = false,
                Motives = new[] { MotiveKind.CoverEmbezzlement, MotiveKind.Blackmail, MotiveKind.Greed },
                Secrets = new[] { SecretKind.JobInterview, SecretKind.PrivateMarriage, SecretKind.TherapySessions },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "competitor", MaleRelation = "منافس {0} في السوق", FemaleRelation = "منافِسة {0} في السوق",
                MaleInstitutionRelation = "منافس {1} في السوق", FemaleInstitutionRelation = "منافِسة {1} في السوق",
                MaleJobs = new[] { "رجل أعمال", "مالك وكالة تجارية" }, FemaleJobs = new[] { "سيدة أعمال", "مالكة وكالة تجارية" },
                MinAge = 34, MaxAge = 63, Scenes = Everywhere, HasAccess = false, CanReport = false,
                Motives = new[] { MotiveKind.Revenge, MotiveKind.Greed },
                Secrets = new[] { SecretKind.PrivateMarriage, SecretKind.HiddenLoan, SecretKind.TherapySessions },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "former_employee", MaleRelation = "موظف سابق في {1}", FemaleRelation = "موظفة سابقة في {1}",
                MaleInstitutionRelation = "موظف سابق في {1}", FemaleInstitutionRelation = "موظفة سابقة في {1}",
                MaleJobs = new[] { "باحث عن عمل", "سائق تطبيق توصيل" }, FemaleJobs = new[] { "باحثة عن عمل", "بائعة في متجر إلكتروني" },
                MinAge = 26, MaxAge = 55, Scenes = Everywhere, HasAccess = false, CanReport = false,
                Motives = new[] { MotiveKind.Revenge, MotiveKind.Debt },
                Secrets = new[] { SecretKind.TherapySessions, SecretKind.RelativeInTreatment, SecretKind.HiddenLoan },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            },
            new RoleDefinition
            {
                Id = "sales_manager", MaleRelation = "مدير مبيعات {1}", FemaleRelation = "مديرة مبيعات {1}",
                MaleInstitutionRelation = "مدير مبيعات {1}", FemaleInstitutionRelation = "مديرة مبيعات {1}",
                MaleJobs = new[] { "مدير مبيعات" }, FemaleJobs = new[] { "مديرة مبيعات" },
                MinAge = 28, MaxAge = 55, Scenes = Businesses, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Greed, MotiveKind.Debt, MotiveKind.CoverEmbezzlement, MotiveKind.Revenge },
                Secrets = new[] { SecretKind.JobInterview, SecretKind.HiddenLoan, SecretKind.ForgedDegree },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "security_technician", MaleRelation = "فني الأنظمة الأمنية المتعاقد مع {1}", FemaleRelation = "فنية الأنظمة الأمنية المتعاقدة مع {1}",
                MaleInstitutionRelation = "فني الأنظمة الأمنية المتعاقد مع {1}", FemaleInstitutionRelation = "فنية الأنظمة الأمنية المتعاقدة مع {1}",
                MaleJobs = new[] { "فني أنظمة إنذار" }, FemaleJobs = new[] { "فنية أنظمة إنذار" },
                MinAge = 24, MaxAge = 50, Scenes = Businesses, HasAccess = true, CanReport = false,
                Motives = new[] { MotiveKind.Debt, MotiveKind.Greed },
                Secrets = new[] { SecretKind.SecondJob, SecretKind.ForgedDegree },
                MaleOutfits = Workers, FemaleOutfits = Workers
            },
            new RoleDefinition
            {
                Id = "warehouse_supervisor", MaleRelation = "مشرف العمليات في {1}", FemaleRelation = "مشرفة العمليات في {1}",
                MaleInstitutionRelation = "مشرف العمليات في {1}", FemaleInstitutionRelation = "مشرفة العمليات في {1}",
                MaleJobs = new[] { "مشرف مستودعات" }, FemaleJobs = new[] { "مشرفة مستودعات" },
                MinAge = 30, MaxAge = 58, Scenes = new[] { EnvironmentKind.Warehouse }, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Greed, MotiveKind.Debt, MotiveKind.SilenceWitness },
                Secrets = new[] { SecretKind.LeftPost, SecretKind.HiddenLoan },
                MaleOutfits = Workers, FemaleOutfits = Workers
            },
            new RoleDefinition
            {
                Id = "courier", MaleRelation = "مندوب توصيل متعاقد مع {1}", FemaleRelation = "مندوبة توصيل متعاقدة مع {1}",
                MaleInstitutionRelation = "مندوب توصيل متعاقد مع {1}", FemaleInstitutionRelation = "مندوبة توصيل متعاقدة مع {1}",
                MaleJobs = new[] { "مندوب توصيل" }, FemaleJobs = new[] { "مندوبة توصيل" },
                MinAge = 22, MaxAge = 48, Scenes = Businesses, HasAccess = false, CanReport = false,
                Motives = new[] { MotiveKind.Debt, MotiveKind.Greed },
                Secrets = new[] { SecretKind.SecondJob, SecretKind.HiddenLoan },
                MaleOutfits = Workers, FemaleOutfits = Workers
            },
            new RoleDefinition
            {
                Id = "customs_agent", MaleRelation = "مخلّص جمركي يعمل مع {1}", FemaleRelation = "مخلّصة جمركية تعمل مع {1}",
                MaleInstitutionRelation = "مخلّص جمركي يعمل مع {1}", FemaleInstitutionRelation = "مخلّصة جمركية تعمل مع {1}",
                MaleJobs = new[] { "مخلّص جمركي" }, FemaleJobs = new[] { "مخلّصة جمركية" },
                MinAge = 28, MaxAge = 60, Scenes = new[] { EnvironmentKind.Warehouse }, HasAccess = false, CanReport = false,
                Motives = new[] { MotiveKind.Greed, MotiveKind.Debt },
                Secrets = new[] { SecretKind.TherapySessions, SecretKind.HiddenLoan },
                MaleOutfits = FormalMen, FemaleOutfits = FormalWomen
            },
            new RoleDefinition
            {
                Id = "it_admin", MaleRelation = "مسؤول الأنظمة في {1}", FemaleRelation = "مسؤولة الأنظمة في {1}",
                MaleInstitutionRelation = "مسؤول الأنظمة في {1}", FemaleInstitutionRelation = "مسؤولة الأنظمة في {1}",
                MaleJobs = new[] { "مهندس نظم معلومات" }, FemaleJobs = new[] { "مهندسة نظم معلومات" },
                MinAge = 25, MaxAge = 48, Scenes = new[] { EnvironmentKind.CorporateOffice, EnvironmentKind.JewelryStore }, HasAccess = true, CanReport = true,
                Motives = new[] { MotiveKind.Greed, MotiveKind.Revenge, MotiveKind.Debt },
                Secrets = new[] { SecretKind.JobInterview, SecretKind.SecondJob, SecretKind.ForgedDegree },
                MaleOutfits = CasualMen, FemaleOutfits = CasualWomen
            }
        };

        public static RoleDefinition Find(string id)
        {
            return All.First(r => r.Id == id);
        }

        public static List<RoleDefinition> For(EnvironmentKind scene, bool subjectIsPerson)
        {
            return All.Where(r => r.Scenes.Contains(scene) && (subjectIsPerson || r.MaleInstitutionRelation != null)).ToList();
        }
    }
}
