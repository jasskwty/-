using System;
using System.Collections.Generic;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Generation.Directors;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Validation;

namespace CrimeEngine.Core.Generation
{
    /// <summary>
    /// Builds a complete case from a seed. Every draft is checked for contradictions and solved by the same rules the
    /// player faces; a draft that fails is thrown away and rewritten from the next sub-seed.
    /// </summary>
    internal static class CaseGenerator
    {
        public const int MaxDrafts = 40;

        public static CaseFile Generate(ulong seed, int difficulty, CrimeCategory? category = null)
        {
            var random = new DeterministicRandom(seed);
            CaseConcept concept = ConceptPlanner.Plan(random.Fork("concept"), category, Math.Max(1, Math.Min(3, difficulty)));
            return Generate(seed, concept);
        }

        /// <summary>Builds a case around an idea that came from elsewhere, such as a language model.</summary>
        public static CaseFile Generate(ulong seed, CaseConcept concept)
        {
            var random = new DeterministicRandom(seed);
            CaseConcept valid = ConceptRules.Normalize(concept, random.Fork("normalize"));
            var problems = new List<string>();
            for (int draft = 0; draft < MaxDrafts; draft++)
            {
                try
                {
                    CaseFile file = Compose(valid, random.Fork("draft" + draft));
                    file.Seed = seed;
                    IReadOnlyList<string> issues = CaseValidator.Validate(file);
                    if (issues.Count == 0)
                    {
                        return file;
                    }

                    problems.Add("Draft " + draft + ": " + issues[0]);
                }
                catch (GenerationException exception)
                {
                    problems.Add("Draft " + draft + ": " + exception.Message);
                }
            }

            throw new InvalidOperationException(
                "No valid case after " + MaxDrafts + " drafts for seed " + seed + ". Last problem: " + problems[problems.Count - 1]);
        }

        /// <summary>One draft, before validation.</summary>
        internal static CaseFile Compose(CaseConcept concept, DeterministicRandom random)
        {
            ulong draftSeed = ((ulong)random.NextUInt() << 32) | random.NextUInt();
            var composition = new CaseComposition(concept, draftSeed);
            SettingDirector.Run(composition);
            CastingDirector.Run(composition);
            TimelineDirector.Run(composition);
            IncidentDirector.Run(composition);
            MeansDirector.Run(composition);
            PresenceDirector.Run(composition);
            MotiveDirector.Run(composition);
            DeceptionDirector.Run(composition);
            SecretsDirector.Run(composition);
            RecordsDirector.Run(composition);
            AmbientDirector.Run(composition);
            StatementDirector.Run(composition);
            NarrativeDirector.Run(composition);
            FillPlacePhrases(composition.File);
            return composition.File;
        }

        /// <summary>Replaces "{place}" now that every item has its final spot.</summary>
        private static void FillPlacePhrases(CaseFile file)
        {
            foreach (EvidenceItem item in file.Evidence)
            {
                if (item.IsDelivered)
                {
                    continue;
                }

                string phrase = EnvironmentCatalog.PlacePhrase(file.FindLocation(item.LocationId).Environment, item.Anchor);
                item.Name = item.Name.Replace("{place}", phrase);
                item.Description = item.Description.Replace("{place}", phrase);
                item.InspectionNote = item.InspectionNote.Replace("{place}", phrase);
            }
        }
    }
}
