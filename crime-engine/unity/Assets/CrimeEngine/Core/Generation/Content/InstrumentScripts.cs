using System;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>The object used in a crime against a person, with the wording that goes with it.</summary>
    internal sealed class InstrumentScript
    {
        public MethodKind Method;
        public string Model;

        /// <summary>Indefinite: "تمثال برونزي صغير".</summary>
        public string Name;

        /// <summary>Definite: "التمثال البرونزي".</summary>
        public string Definite;

        /// <summary>How the crime reads in the indictment.</summary>
        public string MethodText;

        /// <summary>What the detective sees when turning it in the light.</summary>
        public string InspectionNote;

        /// <summary>Where a protected partial print survived the cleaning.</summary>
        public string PrintSpot;

        /// <summary>Findings paragraph of the autopsy or medical report, without the time estimate.</summary>
        public string MedicalFindings;

        public string MedicalConclusion;
    }

    internal static class InstrumentScripts
    {
        public static InstrumentScript Choose(MethodKind method, EnvironmentKind environment, SubjectKind outcome, DeterministicRandom random)
        {
            bool fatal = outcome == SubjectKind.Deceased;
            switch (method)
            {
                case MethodKind.BluntForce: return BluntForce(environment, fatal);
                case MethodKind.SharpForce: return SharpForce(environment, fatal);
                case MethodKind.Poisoning: return Poisoning(random);
                case MethodKind.Firearm: return Firearm();
                case MethodKind.Ligature: return Ligature(environment);
                default: throw new ArgumentOutOfRangeException(nameof(method));
            }
        }

        private static InstrumentScript BluntForce(EnvironmentKind environment, bool fatal)
        {
            var script = new InstrumentScript
            {
                Method = MethodKind.BluntForce,
                MedicalFindings = fatal
                    ? "أظهر الفحص الظاهري والتشريح إصابة واحدة في الرأس بجسم صلب ذي حافة. لا توجد علامات مقاومة، ما يرجّح أن الفاعل كان معروفاً أو أن الأمر حدث على حين غفلة."
                    : "أظهر الكشف الطبي كدمة عميقة وارتجاجاً ناتجين عن جسم صلب ذي حافة. الحالة مستقرة، والإفادة ممكنة بعد استعادة الوعي الكامل.",
                MedicalConclusion = fatal ? "الوفاة ناتجة عن إصابة في الرأس بأداة صلبة." : "الإصابة ناتجة عن اعتداء بأداة صلبة ولا تتفق مع السقوط العرضي."
            };

            switch (environment)
            {
                case EnvironmentKind.Warehouse:
                    script.Model = EvidenceModels.Wrench;
                    script.Name = "مفتاح ربط ثقيل";
                    script.Definite = "مفتاح الربط";
                    script.InspectionNote = "المقبض أنظف من بقية المعدن، ورائحة مذيب خفيفة لا تزال عالقة به.";
                    script.PrintSpot = "داخل تجويف المقبض";
                    break;
                case EnvironmentKind.CorporateOffice:
                case EnvironmentKind.JewelryStore:
                    script.Model = EvidenceModels.AwardPlaque;
                    script.Name = "درع تكريم معدني";
                    script.Definite = "درع التكريم";
                    script.InspectionNote = "القاعدة مصقولة أكثر من الواجهة، وخط رطوبة رفيع عند حافتها.";
                    script.PrintSpot = "أسفل القاعدة عند برغي التثبيت";
                    break;
                default:
                    script.Model = EvidenceModels.Statuette;
                    script.Name = "تمثال برونزي صغير";
                    script.Definite = "التمثال البرونزي";
                    script.InspectionNote = "القاعدة أنظف من بقية الجسم، وخط رطوبة رفيع عند حافتها كأنها غُسلت على عجل.";
                    script.PrintSpot = "داخل التجويف السفلي للقاعدة";
                    break;
            }

            script.MethodText = "ضربة واحدة بأداة صلبة: " + script.Name;
            return script;
        }

        private static InstrumentScript SharpForce(EnvironmentKind environment, bool fatal)
        {
            var script = new InstrumentScript
            {
                Method = MethodKind.SharpForce,
                MedicalFindings = fatal
                    ? "أظهر الفحص إصابة واحدة بأداة حادة رفيعة النصل، واتجاهها يدل على مواجهة من مسافة قريبة. لا توجد إصابات أخرى."
                    : "أظهر الكشف الطبي جرحاً قطعياً في الذراع بأداة حادة رفيعة النصل، عولج جراحياً. الحالة مستقرة.",
                MedicalConclusion = fatal ? "الوفاة ناتجة عن إصابة بأداة حادة." : "الإصابة ناتجة عن اعتداء بأداة حادة.",
                PrintSpot = "عند التقاء النصل بالمقبض"
            };

            switch (environment)
            {
                case EnvironmentKind.Apartment:
                    script.Model = EvidenceModels.KitchenKnife;
                    script.Name = "سكين مطبخ";
                    script.Definite = "سكين المطبخ";
                    break;
                case EnvironmentKind.Warehouse:
                    script.Model = EvidenceModels.BoxCutter;
                    script.Name = "قاطع كرتون";
                    script.Definite = "قاطع الكرتون";
                    break;
                default:
                    script.Model = EvidenceModels.LetterOpener;
                    script.Name = "فتّاحة رسائل معدنية";
                    script.Definite = "فتّاحة الرسائل";
                    break;
            }

            script.InspectionNote = "النصل لامع أكثر مما ينبغي، والمقبض يحمل بقايا رطوبة في الشقوق.";
            script.MethodText = "إصابة بأداة حادة: " + script.Name;
            return script;
        }

        private static InstrumentScript Poisoning(DeterministicRandom random)
        {
            string[] models = { EvidenceModels.CoffeeCup, EvidenceModels.TeaGlass, EvidenceModels.TumblerGlass };
            string[] names = { "فنجان قهوة", "كأس شاي", "كوب ماء" };
            string[] definite = { "فنجان القهوة", "كأس الشاي", "كوب الماء" };
            int index = random.Range(0, models.Length);
            return new InstrumentScript
            {
                Method = MethodKind.Poisoning,
                Model = models[index],
                Name = names[index],
                Definite = definite[index],
                InspectionNote = "في القاع راسب باهت لا يشبه بقايا الشراب نفسه.",
                PrintSpot = "على السطح الخارجي",
                MethodText = "مادة سامة وُضعت في " + definite[index],
                MedicalFindings = "لا توجد إصابات ظاهرة. أظهرت العينات وجود مركّب دوائي بتركيز يتجاوز الحد الآمن أضعافاً، ولا يوجد في الملف الصحي ما يفسر تناوله.",
                MedicalConclusion = "الوفاة ناتجة عن التسمم بمركّب دوائي أُعطي دون علم."
            };
        }

        private static InstrumentScript Firearm()
        {
            return new InstrumentScript
            {
                Method = MethodKind.Firearm,
                Model = EvidenceModels.Pistol,
                Name = "مسدس عيار 9 ملم",
                Definite = "المسدس",
                InspectionNote = "رقم التسلسل مبرود جزئياً، وآخر رقمين لا يزالان مقروءين.",
                PrintSpot = "على مخزن الذخيرة",
                MethodText = "مقذوف ناري واحد من مسدس عيار 9 ملم",
                MedicalFindings = "أظهر الفحص إصابة بمقذوف ناري واحد أُطلق من مسافة قصيرة. سُلّم المقذوف إلى قسم المقذوفات للمضاهاة.",
                MedicalConclusion = "الوفاة ناتجة عن إصابة بمقذوف ناري."
            };
        }

        private static InstrumentScript Ligature(EnvironmentKind environment)
        {
            bool industrial = environment == EnvironmentKind.Warehouse;
            return new InstrumentScript
            {
                Method = MethodKind.Ligature,
                Model = EvidenceModels.Cord,
                Name = industrial ? "حبل تغليف" : "حبل ستائر",
                Definite = industrial ? "حبل التغليف" : "حبل الستائر",
                InspectionNote = "أحد الطرفين مقصوص قصاً نظيفاً، والآخر مهترئ من الشد.",
                PrintSpot = "عند الطرف المشدود",
                MethodText = industrial ? "رباط: حبل تغليف" : "رباط: حبل ستائر",
                MedicalFindings = "أظهر الفحص علامات ضغط خارجي على الرقبة متوافقة مع رباط، دون إصابات أخرى.",
                MedicalConclusion = "الوفاة ناتجة عن الاختناق بفعل فاعل."
            };
        }
    }
}
