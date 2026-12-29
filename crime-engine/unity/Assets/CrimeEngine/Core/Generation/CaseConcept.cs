using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation
{
    internal enum ReporterMode
    {
        /// <summary>Somebody innocent finds the scene and calls.</summary>
        Witness,

        /// <summary>The person who calls is the culprit.</summary>
        Culprit
    }

    /// <summary>
    /// The idea of a case before any detail exists. It comes from the seed or from the language model; either way
    /// <see cref="ConceptRules.Normalize"/> makes it consistent before anything is built on it.
    /// </summary>
    internal sealed class CaseConcept
    {
        public CrimeCategory Category { get; set; }

        public CrimeCategory? Secondary { get; set; }

        public EnvironmentKind Environment { get; set; }

        public MotiveKind Motive { get; set; }

        public MethodKind Method { get; set; }

        public DeceptionKind Deception { get; set; }

        public ReporterMode Reporter { get; set; }

        public int CulpritCount { get; set; } = 1;

        public int CastSize { get; set; } = 4;

        public int Difficulty { get; set; } = 2;

        public CaseConcept Clone()
        {
            return (CaseConcept)MemberwiseClone();
        }
    }
}
