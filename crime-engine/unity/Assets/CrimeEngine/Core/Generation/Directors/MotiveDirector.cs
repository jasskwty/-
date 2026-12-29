using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>Plants the real motive in the paper trail, and a convincing false one on somebody innocent.</summary>
    internal static class MotiveDirector
    {
        private static readonly MotiveKind[] UsableAsDecoy =
        {
            MotiveKind.Debt, MotiveKind.Revenge, MotiveKind.PartnershipDispute, MotiveKind.Inheritance, MotiveKind.Blackmail
        };

        public static void Run(CaseComposition c)
        {
            Character p = c.Culprit;
            MotiveScript script = MotiveScripts.Build(c.Concept.Motive, p, c.Subject, c.Concept.Category);
            c.Motive = script;
            c.Truth.Motive = script.Kind;
            c.Truth.MotiveText = script.Fact;
            Fact motive = c.Establish(FactKind.MotiveEstablished, p, script.Fact);

            EvidenceItem paper = PlacePaper(c, script);
            paper.Proves(motive, 0.65);
            Fact second = null;
            if (script.RevealsSecondCrime)
            {
                string text = c.Concept.Secondary == CrimeCategory.Narcotics
                    ? $"{p.Name} على صلة بتهريب مواد مخدرة عبر {c.Business}."
                    : $"{p.Name} على صلة باختلاس أموال {c.Business}.";
                second = c.Establish(FactKind.SecondaryCrimeLink, p, text);
                paper.Proves(second, 0.7);
            }

            EvidenceItem atHome = c.Place(c.HomeOf(p), script.HomeModel, script.HomeName, script.HomeDescription,
                "محفوظ بعيداً عن بقية الأوراق.",
                script.HomeTest.HasValue ? EvidenceNature.Digital : EvidenceNature.Document,
                DiscoveryMethod.ObliqueAngle, AnchorKind.Drawer, AnchorKind.Shelf, AnchorKind.DeskTop, AnchorKind.Safe);
            if (script.HomeTest.HasValue)
            {
                atHome.Test(script.HomeTest.Value, script.HomeFindings, script.HomeConclusion).Proves(motive, 0.7);
                if (second != null)
                {
                    atHome.Proves(second, 0.85);
                }
            }
            else
            {
                atHome.Shows(motive, 0.6);
            }

            atHome.IsVolatile = true;
            if (c.Concept.Secondary == CrimeCategory.Narcotics)
            {
                AddSmugglingTrace(c, second);
            }

            AddDecoy(c);
        }

        private static EvidenceItem PlacePaper(CaseComposition c, MotiveScript script)
        {
            return c.Place(c.Scene, script.SceneModel, script.SceneName, script.SceneDescription, script.SceneNote,
                    EvidenceNature.Document, DiscoveryMethod.ObliqueAngle, script.SceneAnchors)
                .Test(LabTestKind.DocumentExam, script.SceneFindings, script.SceneConclusion);
        }

        private static void AddSmugglingTrace(CaseComposition c, Fact second)
        {
            Character p = c.Culprit;
            c.Place(c.Scene, EvidenceModels.Residue, "ذرات بيضاء على الأرض",
                    "ذرات دقيقة {place} تظهر تحت الأشعة فوق البنفسجية.",
                    "الذرات تتبع خطاً مستقيماً بين الرف والباب.",
                    EvidenceNature.Trace, DiscoveryMethod.UvLight, AnchorKind.FloorOpen, AnchorKind.Shelf, AnchorKind.Counter)
                .Test(LabTestKind.SubstanceAnalysis,
                    $"النتيجة إيجابية لمادة محظورة. المسار يبدأ من صندوق {p.G("وقّع", "وقّعت")} {p.Name} على استلامه.",
                    "الموقع استُخدم لعبور مواد مخدرة قبل الواقعة.")
                .Proves(second, 0.7);
        }

        private static void AddDecoy(CaseComposition c)
        {
            DeterministicRandom random = c.Random("decoy");
            var options = new List<KeyValuePair<Character, MotiveKind>>();
            foreach (Character innocent in c.Innocents)
            {
                foreach (MotiveKind kind in c.PlanOf(innocent).Role.Motives)
                {
                    bool fits = UsableAsDecoy.Contains(kind) && kind != c.Concept.Motive;
                    bool needsPerson = kind == MotiveKind.Inheritance || kind == MotiveKind.Blackmail || kind == MotiveKind.PartnershipDispute;
                    if (fits && (!needsPerson || c.Subject.IsPerson))
                    {
                        options.Add(new KeyValuePair<Character, MotiveKind>(innocent, kind));
                    }
                }
            }

            if (options.Count == 0)
            {
                return;
            }

            KeyValuePair<Character, MotiveKind> chosen = random.Pick(options);
            Character person = chosen.Key;
            c.RedHerring = person;
            c.PlanOf(person).RedHerringMotive = chosen.Value;
            MotiveScript script = MotiveScripts.Build(chosen.Value, person, c.Subject, c.Concept.Category);
            Fact motive = c.Establish(FactKind.MotiveEstablished, person, script.Fact);
            EvidenceItem paper = PlacePaper(c, script);
            paper.Proves(motive, 0.6);
            paper.IsMisleading = true;
        }
    }
}
