using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation
{
    /// <summary>Draws a concept from the seed.</summary>
    internal static class ConceptPlanner
    {
        public static CaseConcept Plan(DeterministicRandom random, CrimeCategory? requested, int difficulty)
        {
            var concept = new CaseConcept
            {
                Difficulty = difficulty,
                Category = requested ?? random.PickWeighted(
                    new[] { CrimeCategory.Homicide, CrimeCategory.Assault, CrimeCategory.Burglary, CrimeCategory.Narcotics, CrimeCategory.Fraud },
                    CategoryWeight)
            };

            bool canCombine = concept.Category == CrimeCategory.Homicide || concept.Category == CrimeCategory.Assault || concept.Category == CrimeCategory.Burglary;
            if (canCombine && random.Chance(0.2 + 0.08 * difficulty))
            {
                concept.Secondary = concept.Category != CrimeCategory.Burglary && random.Chance(0.4)
                    ? CrimeCategory.Narcotics
                    : CrimeCategory.Fraud;
            }

            concept.Environment = random.Pick(PlaceBank.CrimeEnvironments(concept.Category));
            concept.Reporter = random.Chance(0.35) ? ReporterMode.Culprit : ReporterMode.Witness;
            concept.CulpritCount = difficulty >= 2 && random.Chance(0.22 + 0.08 * difficulty) ? 2 : 1;
            concept.CastSize = random.Range(3, 5) + (difficulty >= 2 ? 1 : 0);

            IReadOnlyList<MethodKind> methods = ConceptRules.Methods(concept.Category, concept.Environment);
            concept.Method = random.Pick(methods);
            concept.Motive = random.Pick(ConceptRules.Motives(concept.Category, concept.Secondary));
            concept = ConceptRules.Normalize(concept, random);
            concept.Deception = random.Pick(ConceptRules.Deceptions(concept.Category, concept.Method, concept.Reporter).ToList());
            return concept;
        }

        private static double CategoryWeight(CrimeCategory category)
        {
            return category == CrimeCategory.Homicide ? 1.6 : 1.0;
        }
    }
}
