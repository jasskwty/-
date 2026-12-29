using System;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    internal static class LabRules
    {
        /// <summary>Hours for the short follow-up once a missing comparison sample arrives.</summary>
        public const double ComparisonHours = 1.5;

        /// <summary>
        /// A result can only name a person or a tool when there is something to compare it with.
        /// </summary>
        public static bool CanResolve(LabProcedure procedure, InvestigationState state)
        {
            if (procedure.ReferenceOf != null && !state.ReferenceSamples.Contains(procedure.ReferenceOf))
            {
                return false;
            }

            return procedure.ComparisonEvidenceId == null
                   || (state.Evidence.TryGetValue(procedure.ComparisonEvidenceId, out EvidenceProgress other) && other.Collected && !other.Destroyed);
        }

        /// <summary>
        /// The laboratory runs several benches, but every open job slows the next one down a little.
        /// </summary>
        public static GameTime ReadyAt(GameTime submitted, double hours, int openJobs)
        {
            double queue = Math.Max(0, openJobs - 3) * 0.5;
            return submitted.AddHours(hours + queue);
        }
    }
}
