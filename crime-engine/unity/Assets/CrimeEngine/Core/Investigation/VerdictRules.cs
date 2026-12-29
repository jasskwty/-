using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    internal sealed class GuiltAssessment
    {
        public double Presence { get; set; }

        public double Means { get; set; }

        public double Motive { get; set; }

        public double Complicity { get; set; }

        /// <summary>Convicted for carrying out the crime.</summary>
        public bool ConvictedAsPrincipal { get; set; }

        /// <summary>Convicted for helping.</summary>
        public bool ConvictedAsAccomplice { get; set; }

        public bool Convicted => ConvictedAsPrincipal || ConvictedAsAccomplice;
    }

    /// <summary>The elements a court needs before it convicts.</summary>
    internal static class VerdictRules
    {
        /// <summary>Presence and means decide the case, so they carry the higher bar.</summary>
        public const double ElementThreshold = 0.7;

        public const double MotiveThreshold = 0.5;

        public static GuiltAssessment Assess(FactLedger ledger, string characterId)
        {
            var result = new GuiltAssessment
            {
                Presence = ledger.Strength(characterId, FactKind.PresenceAtScene),
                Means = ledger.Strength(characterId, FactKind.MeansLinked),
                Motive = ledger.Strength(characterId, FactKind.MotiveEstablished),
                Complicity = ledger.Strength(characterId, FactKind.AccompliceLink)
            };

            result.ConvictedAsPrincipal = result.Presence >= ElementThreshold
                                          && result.Means >= ElementThreshold
                                          && result.Motive >= MotiveThreshold;

            double opportunity = 1.0 - (1.0 - ledger.Strength(characterId, FactKind.AlibiRefuted)) * (1.0 - result.Presence) * (1.0 - result.Means);
            result.ConvictedAsAccomplice = result.Complicity >= ElementThreshold && opportunity >= MotiveThreshold;
            return result;
        }
    }
}
