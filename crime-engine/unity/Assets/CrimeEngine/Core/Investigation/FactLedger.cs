using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>One source backing one fact: "the print on the safe" backs "X was at the scene".</summary>
    internal sealed class FactSupport
    {
        public FactSupport(Fact fact, string sourceId, bool isTestimony, double strength)
        {
            Fact = fact;
            SourceId = sourceId;
            IsTestimony = isTestimony;
            Strength = strength;
        }

        public Fact Fact { get; }

        public string SourceId { get; }

        public bool IsTestimony { get; }

        public double Strength { get; }
    }

    /// <summary>
    /// Everything that has been established so far and by which source. The prosecutor, the board, the court and the
    /// solvability check all read the same ledger, so the generator is judged by exactly the rules the player faces.
    /// </summary>
    internal sealed class FactLedger
    {
        /// <summary>What a witness statement is worth next to physical evidence.</summary>
        public const double TestimonyStrength = 0.35;

        /// <summary>What a person's own admission is worth against that person.</summary>
        public const double AdmissionStrength = 0.5;

        private readonly List<FactSupport> _supports;

        private FactLedger(List<FactSupport> supports)
        {
            _supports = supports;
        }

        public IReadOnlyList<FactSupport> Supports => _supports;

        public static FactLedger Build(CaseFile file, InvestigationState state)
        {
            var supports = new List<FactSupport>();
            foreach (EvidenceItem item in file.Evidence)
            {
                if (!state.Evidence.TryGetValue(item.Id, out EvidenceProgress progress) || !progress.Discovered)
                {
                    continue;
                }

                if (progress.Examined)
                {
                    foreach (FactLink link in item.DirectFacts)
                    {
                        Add(supports, file, link, item.Id, progress.Admissibility);
                    }
                }

                foreach (LabProcedure procedure in item.Procedures)
                {
                    if (!progress.ResolvedTests.Contains(procedure.Kind))
                    {
                        continue;
                    }

                    foreach (FactLink link in procedure.Facts)
                    {
                        Add(supports, file, link, item.Id, progress.Admissibility);
                    }
                }
            }

            foreach (Character character in file.Characters)
            {
                foreach (Statement statement in character.Statements)
                {
                    if (!state.HeardStatements.Contains(statement.Id))
                    {
                        continue;
                    }

                    state.Minds.TryGetValue(character.Id, out MindState mind);
                    bool confided = mind != null && mind.TrustedDetails.Contains(statement.Id);
                    bool weakened = mind != null && !mind.ConfessionAdmissible && statement.Topic == TopicKind.FinalAccount;
                    IEnumerable<string> revealed = confided
                        ? statement.RevealedFactIds.Concat(statement.TrustedFactIds)
                        : statement.RevealedFactIds;
                    foreach (string factId in revealed)
                    {
                        Fact fact = file.FindFact(factId);
                        double strength = fact.SubjectId == character.Id ? AdmissionStrength : TestimonyStrength;
                        supports.Add(new FactSupport(fact, statement.Id, true, weakened ? strength * 0.5 : strength));
                    }
                }
            }

            return new FactLedger(supports);
        }

        /// <summary>Keeps only what the given evidence and statement ids prove.</summary>
        public FactLedger Restrict(ICollection<string> sourceIds)
        {
            return new FactLedger(_supports.Where(s => sourceIds.Contains(s.SourceId)).ToList());
        }

        public bool Knows(string factId)
        {
            return _supports.Any(s => s.Fact.Id == factId);
        }

        public bool KnowsKind(FactKind kind)
        {
            return _supports.Any(s => s.Fact.Kind == kind);
        }

        public bool KnowsAny(IEnumerable<string> factIds)
        {
            return factIds.Any(Knows);
        }

        public IEnumerable<FactSupport> About(string subjectId)
        {
            return _supports.Where(s => s.Fact.SubjectId == subjectId);
        }

        /// <summary>
        /// Combined strength of all independent sources for one element of the crime, 0..1. Two medium sources
        /// together outweigh one, but nothing ever reaches certainty.
        /// </summary>
        public double Strength(string subjectId, FactKind kind)
        {
            double doubt = 1.0;
            foreach (IGrouping<string, FactSupport> source in About(subjectId).Where(s => s.Fact.Kind == kind).GroupBy(s => s.SourceId))
            {
                doubt *= 1.0 - source.Max(s => s.Strength);
            }

            return 1.0 - doubt;
        }

        private static void Add(List<FactSupport> supports, CaseFile file, FactLink link, string sourceId, double admissibility)
        {
            Fact fact = file.FindFact(link.FactId);
            if (fact == null)
            {
                throw new InvalidOperationException("Evidence " + sourceId + " links to the unknown fact " + link.FactId + ".");
            }

            supports.Add(new FactSupport(fact, sourceId, false, link.Strength * admissibility));
        }
    }
}
