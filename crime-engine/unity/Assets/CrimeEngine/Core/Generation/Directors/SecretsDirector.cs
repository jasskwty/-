using System.Linq;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Innocent people hide things too. Each secret looks bad at first and comes with something that explains it.
    /// </summary>
    internal static class SecretsDirector
    {
        public static void Run(CaseComposition c)
        {
            foreach (Character person in c.Innocents.ToList())
            {
                CharacterPlan plan = c.PlanOf(person);
                if (plan.Secret == null)
                {
                    continue;
                }

                AddSecret(c, person, plan.Secret);
            }
        }

        public static string SuspicionText(Character person, SecretDefinition secret)
        {
            switch (secret.Kind)
            {
                case SecretKind.HiddenLoan: return $"{person.G("أخفى", "أخفت")} {person.Name} قرضاً مالياً.";
                case SecretKind.ForgedDegree: return $"{person.G("أخفى", "أخفت")} {person.Name} تدقيقاً في الملف الوظيفي.";
                case SecretKind.RemovedLetter: return $"{person.G("فتح", "فتحت")} {person.Name} درجاً في الموقع قبل وصول الشرطة.";
                default: return $"{person.Name} لم {person.G("يكن", "تكن")} حيث {person.G("قال", "قالت")} وقت الواقعة.";
            }
        }

        private static void AddSecret(CaseComposition c, Character person, SecretDefinition secret)
        {
            Fact suspicion = c.Establish(FactKind.SuspiciousCircumstance, person, SuspicionText(person, secret));
            Fact explanation = c.EstablishSeparately(FactKind.InnocentExplanation, person, $"ما {person.G("أخفاه", "أخفته")} {person.Name} لا صلة له بالواقعة: {secret.Summary}.");

            c.PlanOf(person).SecretExplained = explanation;

            EvidenceItem atHome = c.Place(c.HomeOf(person), secret.HomeItemModel, secret.HomeItemName, secret.HomeItemDescription,
                    "موضوع بعيداً عن متناول الزوار.",
                    EvidenceNature.Document, DiscoveryMethod.ObliqueAngle, AnchorKind.Drawer, AnchorKind.Shelf, AnchorKind.Cabinet)
                .Shows(explanation, 0.8);

            Fact clearing = explanation;
            if (secret.HidesWhereabouts)
            {
                clearing = c.Establish(FactKind.AbsenceFromScene, person, $"{person.Name} {person.G("كان", "كانت")} في {secret.PlaceName} وقت الواقعة.");
                atHome.Shows(clearing, 0.6);
            }

            switch (secret.Kind)
            {
                case SecretKind.HiddenLoan:
                    c.Place(c.Scene, EvidenceModels.Receipt, "إيصال قرض شخصي",
                            $"إيصال قرض باسم {person.Name}، بلا جدول سداد مرفق.",
                            "الطية قديمة، أي أن الورقة محفوظة منذ أشهر.",
                            EvidenceNature.Document, DiscoveryMethod.ObliqueAngle, AnchorKind.Drawer, AnchorKind.Shelf, AnchorKind.Cabinet)
                        .Shows(suspicion, 0.7).IsMisleading = true;
                    break;
                case SecretKind.ForgedDegree:
                    c.Place(c.Scene, EvidenceModels.Document, "مذكرة تدقيق وظيفي",
                            $"مذكرة داخلية تطلب التحقق من شهادة {person.Name} قبل نهاية الأسبوع.",
                            $"على الهامش: «{person.G("يُستدعى", "تُستدعى")} يوم الأحد».",
                            EvidenceNature.Document, DiscoveryMethod.ObliqueAngle, AnchorKind.Drawer, AnchorKind.Shelf, AnchorKind.Cabinet)
                        .Shows(suspicion, 0.7).IsMisleading = true;
                    break;
                case SecretKind.RemovedLetter:
                    // Whoever touches a scene before the police is asked for samples to tell those prints apart.
                    person.ConsentsToSamples = true;
                    c.Place(c.Scene, EvidenceModels.Fingerprint, "بصمات على درج فارغ",
                            "بصمات كاملة {place}، والمكان في داخله خالٍ كأن شيئاً أُخذ منه.",
                            "مستطيل نظيف وسط الغبار بحجم ظرف رسالة.",
                            EvidenceNature.Trace, DiscoveryMethod.FingerprintPowder, AnchorKind.Drawer, AnchorKind.Cabinet)
                        .Test(LabTestKind.Fingerprint,
                            "البصمات حديثة، وتُركت بعد الواقعة وقبل وصول الدورية بحسب تماسك طبقة الغبار.",
                            $"البصمات تعود إلى {person.Name}.")
                        .Matching(person, "البصمات صالحة للمضاهاة، ولا تطابق أي عينة متوفرة.")
                        .Proves(suspicion, 0.8).IsMisleading = true;
                    break;
            }

            person.Secret = new CharacterSecret
            {
                Kind = secret.Kind,
                Truth = secret.Summary,
                ClearingFactId = clearing.Id
            };
        }
    }
}
