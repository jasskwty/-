using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>The outcome of weighing a warrant request, before it is worded as a letter.</summary>
    internal sealed class WarrantAssessment
    {
        public bool Approved { get; set; }

        public int Score { get; set; }

        public int Threshold { get; set; }

        public WarrantRefusal Refusal { get; set; }

        /// <summary>What convinced the prosecutor, strongest first.</summary>
        public List<FactSupport> Grounds { get; set; } = new List<FactSupport>();
    }

    internal enum WarrantRefusal
    {
        None,
        NothingAttached,
        OnlyTestimony,
        Insufficient,
        NoLinkToScene,
        TimeUnknown,
        PlaceUnknown,
        NothingToVerify,
        UnknownTarget
    }

    /// <summary>
    /// The legal test. Every intrusive step needs grounds that point at the person concerned, and suspicion alone,
    /// however well written, never passes.
    /// </summary>
    internal static class WarrantRules
    {
        public static int BaseWeight(FactKind kind)
        {
            switch (kind)
            {
                case FactKind.PresenceAtScene: return 40;
                case FactKind.MeansLinked: return 45;
                case FactKind.MotiveEstablished: return 25;
                case FactKind.AlibiRefuted: return 35;
                case FactKind.SuspiciousCircumstance: return 20;
                case FactKind.EarlierPresence: return 12;
                case FactKind.SecondaryCrimeLink: return 30;
                case FactKind.AccompliceLink: return 30;
                case FactKind.StagingExposed: return 20;
                case FactKind.FalseReportExposed: return 25;
                default: return 0;
            }
        }

        public static int Threshold(WarrantKind kind, int difficulty)
        {
            int shift = (Math.Max(1, Math.Min(3, difficulty)) - 2) * 3;
            switch (kind)
            {
                case WarrantKind.AlibiRecords: return 0;
                case WarrantKind.SurveillanceFootage: return 0;
                case WarrantKind.BiometricSample: return 15 + shift;
                case WarrantKind.PhoneRecords: return 20 + shift;
                case WarrantKind.BankRecords: return 20 + shift;
                case WarrantKind.SearchResidence: return 45 + shift;
                case WarrantKind.SearchStorage: return 20 + shift;
                case WarrantKind.Wiretap: return 50 + shift;
                case WarrantKind.Arrest: return 80 + shift;
                default: throw new ArgumentOutOfRangeException(nameof(kind));
            }
        }

        /// <param name="file">The case.</param>
        /// <param name="attached">Ledger restricted to what the detective attached to the request.</param>
        /// <param name="known">Everything the detective has established. Used only for formal conditions.</param>
        /// <param name="heardStatements">Statements on record, for alibi checks.</param>
        /// <param name="kind">What is being asked for.</param>
        /// <param name="targetId">Character id, or location id for a storage search.</param>
        /// <param name="argumentPoints">Credit for the written reasoning. It only counts on top of physical grounds.</param>
        public static WarrantAssessment Assess(
            CaseFile file, FactLedger attached, FactLedger known, ICollection<string> heardStatements, WarrantKind kind, string targetId,
            int argumentPoints = 0)
        {
            var result = new WarrantAssessment { Threshold = Threshold(kind, file.Difficulty) };
            switch (kind)
            {
                case WarrantKind.SurveillanceFootage:
                    result.Refusal = known.KnowsKind(FactKind.TimeEstablished) ? WarrantRefusal.None : WarrantRefusal.TimeUnknown;
                    result.Approved = result.Refusal == WarrantRefusal.None;
                    result.Score = result.Approved ? 100 : 0;
                    return result;

                case WarrantKind.AlibiRecords:
                    bool verifiable = file.Evidence.Any(e =>
                        e.DeliveredBy == WarrantKind.AlibiRecords && e.DeliveryTargetId == targetId
                        && (e.RequiredStatementId == null || heardStatements.Contains(e.RequiredStatementId)));
                    result.Refusal = verifiable ? WarrantRefusal.None : WarrantRefusal.NothingToVerify;
                    result.Approved = verifiable;
                    result.Score = verifiable ? 100 : 0;
                    return result;
            }

            string personId = targetId;
            if (kind == WarrantKind.SearchStorage)
            {
                Location storage = file.FindLocation(targetId);
                if (storage == null)
                {
                    result.Refusal = WarrantRefusal.UnknownTarget;
                    return result;
                }

                if (storage.RevealedByFactId != null && !known.Knows(storage.RevealedByFactId))
                {
                    result.Refusal = WarrantRefusal.PlaceUnknown;
                    return result;
                }

                personId = storage.OwnerId;
            }

            if (file.FindCharacter(personId) == null)
            {
                result.Refusal = WarrantRefusal.UnknownTarget;
                return result;
            }

            List<FactSupport> grounds = attached.About(personId).Where(s => BaseWeight(s.Fact.Kind) > 0).ToList();
            if (grounds.Count == 0)
            {
                result.Refusal = WarrantRefusal.NothingAttached;
                return result;
            }

            result.Score = (int)Math.Round(Math.Min(100, ScoreOf(grounds)));
            result.Grounds = grounds
                .GroupBy(g => g.Fact.Id)
                .Select(g => g.OrderByDescending(s => s.Strength).First())
                .OrderByDescending(g => BaseWeight(g.Fact.Kind) * g.Strength)
                .ToList();

            if (grounds.All(g => g.IsTestimony))
            {
                result.Refusal = WarrantRefusal.OnlyTestimony;
                return result;
            }

            result.Score = Math.Min(100, result.Score + Math.Max(0, Math.Min(ArgumentRules.MaxPoints, argumentPoints)));
            if (result.Score < result.Threshold)
            {
                result.Refusal = WarrantRefusal.Insufficient;
                return result;
            }

            if (kind == WarrantKind.Arrest && !grounds.Any(g =>
                    g.Fact.Kind == FactKind.PresenceAtScene || g.Fact.Kind == FactKind.MeansLinked || g.Fact.Kind == FactKind.AccompliceLink))
            {
                result.Refusal = WarrantRefusal.NoLinkToScene;
                return result;
            }

            result.Approved = true;
            return result;
        }

        /// <summary>
        /// Each kind of ground counts once at its best strength. Further independent sources add 15% each, up to two,
        /// so ten rumours of the same kind cannot add up to one solid finding.
        /// </summary>
        private static double ScoreOf(IEnumerable<FactSupport> grounds)
        {
            double total = 0;
            foreach (IGrouping<FactKind, FactSupport> kind in grounds.GroupBy(g => g.Fact.Kind))
            {
                int weight = BaseWeight(kind.Key);
                int extraSources = Math.Min(2, kind.Select(g => g.SourceId).Distinct().Count() - 1);
                total += weight * kind.Max(g => g.Strength) + weight * 0.15 * extraSources;
            }

            return total;
        }
    }
}
