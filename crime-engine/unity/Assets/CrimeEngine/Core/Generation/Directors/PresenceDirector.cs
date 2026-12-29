using System;
using System.Collections.Generic;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Traces showing that the culprit was there at the time, not just some other day. Each trace is tied to the
    /// event itself (it sits on top of the wiping, or under the broken glass), so having worked there is no excuse.
    /// </summary>
    internal static class PresenceDirector
    {
        public static string PresenceText(Character p)
        {
            return $"{p.Name} {p.G("كان", "كانت")} في الموقع وقت الواقعة.";
        }

        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("presence");
            Fact presence = c.Establish(FactKind.PresenceAtScene, c.Culprit, PresenceText(c.Culprit));

            var strong = new List<Action> { () => Fingerprint(c, presence), () => TraceDrops(c, presence), () => Hair(c, presence) };
            var compared = new List<Action> { () => Shoeprint(c, presence), () => Fiber(c, presence) };
            random.Shuffle(strong);
            random.Shuffle(compared);
            strong[0]();
            compared[0]();
            HiddenCamera(c, presence);
            if (c.Concept.Difficulty <= 2)
            {
                strong[1]();
            }

            if (c.Concept.Difficulty == 1)
            {
                compared[1]();
            }

            if (c.Accomplice != null)
            {
                AccompliceTrace(c);
            }

            EarlierVisit(c, random);
        }

        private static void Fingerprint(CaseComposition c, Fact presence)
        {
            Character p = c.Culprit;
            c.Place(c.Scene, EvidenceModels.Fingerprint, "أثر بصمة",
                    "بصمة جزئية ظهرت {place} بعد نثر المسحوق.",
                    "الخطوط واضحة في نصف الأثر، ولا علامة مسح فوقها.",
                    EvidenceNature.Trace, DiscoveryMethod.FingerprintPowder,
                    AnchorKind.Safe, AnchorKind.DoorHandle, AnchorKind.WindowFrame, AnchorKind.SideTable)
                .Test(LabTestKind.Fingerprint,
                    "الأثر يحوي أربع عشرة نقطة مميزة. يقع فوق طبقة مسح حديثة، أي أنه تُرك بعد تنظيف السطح لا قبله.",
                    $"البصمة تطابق بصمة {p.Name}، وتوقيتها يلي الواقعة مباشرة.")
                .Matching(p, "الأثر صالح للمضاهاة، ولا يطابق أي عينة متوفرة.")
                .Proves(presence, 0.8);
        }

        private static void TraceDrops(CaseComposition c, Fact presence)
        {
            Character p = c.Culprit;
            c.Place(c.Scene, EvidenceModels.TraceDrops, "أثر بيولوجي دقيق",
                    "توهج خافت {place} لا يُرى إلا بالأشعة فوق البنفسجية.",
                    "قطرتان متباعدتان في اتجاه المخرج.",
                    EvidenceNature.Trace, DiscoveryMethod.UvLight,
                    AnchorKind.FloorOpen, AnchorKind.DoorHandle, AnchorKind.WallSurface, AnchorKind.Counter)
                .Test(LabTestKind.Dna,
                    "الأثر حديث، ولا يتجاوز عمره ساعات عند رفعه. استُخلصت منه بصمة وراثية كاملة.",
                    $"البصمة الوراثية تعود إلى {p.Name}. الأثر تُرك ليلة الواقعة.")
                .Matching(p, "البصمة الوراثية كاملة، ولا تطابق أي عينة متوفرة.")
                .Proves(presence, 0.85);
        }

        private static void Hair(CaseComposition c, Fact presence)
        {
            Character p = c.Culprit;
            c.Place(c.Scene, EvidenceModels.Hair, "شعرة",
                    "شعرة واحدة {place}، لا تُرى إلا بالعدسة.",
                    "الجذر سليم، وهذا يكفي للتحليل.",
                    EvidenceNature.Trace, DiscoveryMethod.Magnifier,
                    AnchorKind.SeatCushion, AnchorKind.UnderRug, AnchorKind.UnderFurniture, AnchorKind.WindowFrame)
                .Test(LabTestKind.Dna,
                    "الشعرة بجذرها، وعليها ذرات من الغبار نفسه الذي أُثير أثناء الواقعة، أي أنها سقطت خلالها أو بعدها.",
                    $"البصمة الوراثية تعود إلى {p.Name}.")
                .Matching(p, "البصمة الوراثية صالحة للمضاهاة، ولا تطابق أي عينة متوفرة.")
                .Proves(presence, 0.75);
        }

        private static void Shoeprint(CaseComposition c, Fact presence)
        {
            Character p = c.Culprit;
            int size = p.Gender == Gender.Male ? 43 : 39;
            c.Place(c.Scene, EvidenceModels.Shoeprint, "أثر حذاء",
                    "أثر حذاء {place} يظهر حين يمر الضوء مائلاً عليه.",
                    "الاتجاه نحو المخرج، والخطوة أوسع من المعتاد.",
                    EvidenceNature.Trace, DiscoveryMethod.ObliqueAngle, AnchorKind.FloorOpen, AnchorKind.UnderRug)
                .Test(LabTestKind.FootwearAnalysis,
                    $"المقاس {size}، ونقشة النعل متعرجة، والحافة الخارجية متآكلة. الأثر رطب الأصل، أي أن صاحبه دخل بعد المطر أو من أرض مبللة تلك الليلة.",
                    $"النقشة وموضع التآكل يطابقان الحذاء المضبوط في مسكن {p.Name}.")
                .ComparedWith(c.CulpritShoe, $"الأثر لحذاء مقاسه {size} بنقشة متعرجة وتآكل في الحافة الخارجية. لا حذاء للمقارنة حتى الآن.")
                .Proves(presence, 0.7);
        }

        private static void Fiber(CaseComposition c, Fact presence)
        {
            Character p = c.Culprit;
            c.Place(c.Scene, EvidenceModels.Fiber, "ألياف داكنة",
                    "خيوط دقيقة داكنة {place}، عالقة بحافة خشنة.",
                    "اللون كحلي، والخيط مجدول من طبقتين.",
                    EvidenceNature.Trace, DiscoveryMethod.Magnifier,
                    AnchorKind.UnderRug, AnchorKind.WindowFrame, AnchorKind.SeatCushion, AnchorKind.UnderFurniture)
                .Test(LabTestKind.FiberAnalysis,
                    "ألياف صوف كحلية بصبغة تجارية نادرة. القطع حديث، ولا غبار على الأطراف.",
                    $"الألياف تطابق السترة المضبوطة في مسكن {p.Name}، وموضع السحب ظاهر عند الكم.")
                .ComparedWith(c.CulpritJacket, "ألياف صوف كحلية بصبغة نادرة. تلزم قطعة ملابس للمقارنة.")
                .Proves(presence, 0.65);
        }

        private static void HiddenCamera(CaseComposition c, Fact presence)
        {
            Character p = c.Culprit;
            GameTime arrival = c.PlanOf(p).ArrivedAtScene;
            string build = p.G("رجل", "امرأة");
            c.Place(c.Scene, EvidenceModels.CameraModule, "كاميرا صغيرة مخفية",
                    "عدسة لا يزيد قطرها على سنتيمتر واحد {place}، مثبتة بعناية.",
                    "ضوء التسجيل مغطى بشريط أسود، والبطاقة لا تزال في مكانها.",
                    EvidenceNature.Digital, DiscoveryMethod.ObliqueAngle, AnchorKind.CeilingCorner, AnchorKind.Shelf)
                .Test(LabTestKind.VideoEnhancement,
                    $"التسجيل معتم ومدته أربع دقائق. بعد التحسين يظهر دخول {build} عند {CaseCalendar.Clock(arrival)}، والوجه مغطى جزئياً. قيست نسب القامة وطريقة المشي.",
                    $"القياسات متوافقة مع {p.Name} بدرجة عالية، دون أن ترقى وحدها إلى اليقين.")
                .Proves(presence, 0.6)
                .Logs(p, c.Scene.Id, arrival.AddMinutes(1));
        }

        private static void AccompliceTrace(CaseComposition c)
        {
            Character helper = c.Accomplice;
            Fact link = c.Establish(FactKind.AccompliceLink, helper, AccompliceText(c));
            c.Place(c.Scene, EvidenceModels.Fingerprint, "بصمة على حافة خارجية",
                    "بصمة كف جزئية {place} من الجهة الخارجية.",
                    "وضعية الكف تدل على شخص يستند إلى الحافة وينتظر.",
                    EvidenceNature.Trace, DiscoveryMethod.FingerprintPowder,
                    AnchorKind.WindowFrame, AnchorKind.DoorHandle, AnchorKind.WallSurface)
                .Test(LabTestKind.Fingerprint,
                    "الأثر من الجهة الخارجية، ويختلف عن بقية الآثار المرفوعة من الداخل. ترسّب الرطوبة تحته يحدد عمره بساعات قليلة.",
                    $"الكف تطابق بصمة {helper.Name}. كان هناك من ينتظر في الخارج.")
                .Matching(helper, "الكف لشخص لم يدخل الموقع. الأثر صالح للمضاهاة، ولا يطابق أي عينة متوفرة.")
                .Proves(link, 0.7);
        }

        public static string AccompliceText(CaseComposition c)
        {
            return $"{c.Accomplice.Name} {c.Accomplice.G("ساعد", "ساعدت")} {c.Culprit.Name} في التنفيذ.";
        }

        /// <summary>An innocent visitor's older traces, which only look suspicious until they are dated.</summary>
        private static void EarlierVisit(CaseComposition c, DeterministicRandom random)
        {
            var candidates = new List<Character>(c.Innocents);
            if (candidates.Count == 0)
            {
                return;
            }

            Character visitor = random.Pick(candidates);
            Fact earlier = c.Establish(FactKind.EarlierPresence, visitor, $"{visitor.Name} {visitor.G("كان", "كانت")} في الموقع قبل الواقعة بيوم على الأقل.");
            Fact innocent = c.EstablishSeparately(FactKind.InnocentExplanation, visitor, $"آثار {visitor.Name} في الموقع أقدم من الواقعة ولا صلة لها بها.");
            c.PlanOf(visitor).VisitExplained = innocent;
            bool cup = random.Chance(0.5);
            c.Place(c.Scene, cup ? EvidenceModels.CoffeeCup : EvidenceModels.TumblerGlass, cup ? "فنجان قهوة جاف" : "كوب ماء فارغ",
                    (cup ? "فنجان" : "كوب") + " {place}، وبقايا الشراب جفت تماماً.",
                    "طبقة غبار خفيفة على الحافة.",
                    EvidenceNature.Physical, DiscoveryMethod.NakedEye, AnchorKind.SideTable, AnchorKind.Counter, AnchorKind.Shelf, AnchorKind.DeskTop)
                .Test(LabTestKind.Fingerprint,
                    "البصمات تقع تحت طبقة الغبار، فهي أقدم من الواقعة بيوم على الأقل.",
                    $"البصمات تعود إلى {visitor.Name}، ولا صلة زمنية لها بالواقعة.")
                .Matching(visitor, "البصمات أقدم من الواقعة، ولا تطابق أي عينة متوفرة.")
                .Proves(earlier, 0.8).Proves(innocent, 0.7);
        }
    }
}
