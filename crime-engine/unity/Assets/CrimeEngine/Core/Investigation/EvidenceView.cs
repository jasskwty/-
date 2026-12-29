using System.Collections.Generic;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>One thing an item is known to show, with how far it can be relied on.</summary>
    public sealed class Finding
    {
        public string Text { get; set; }

        /// <summary>What it contributes: presence, means, motive, or something that speaks for the person.</summary>
        public FactKind Kind { get; set; }

        /// <summary>0..100.</summary>
        public int Strength { get; set; }

        /// <summary>The person it is about, or null.</summary>
        public string PersonId { get; set; }
    }

    /// <summary>An item as far as the detective knows it.</summary>
    public sealed class EvidenceView
    {
        public string Id { get; set; }

        public string ModelId { get; set; }

        public string Name { get; set; }

        public string Description { get; set; }

        /// <summary>What a close look in the hand adds. Null until the item has been examined.</summary>
        public string InspectionNote { get; set; }

        public EvidenceNature Nature { get; set; }

        public DiscoveryMethod Discovery { get; set; }

        public string LocationId { get; set; }

        public string LocationName { get; set; }

        public GameTime DiscoveredAt { get; set; }

        public bool IsRecord { get; set; }

        public bool IsPhotographed { get; set; }

        public bool IsExamined { get; set; }

        public bool IsCollected { get; set; }

        public string SealNumber { get; set; }

        /// <summary>0..100. Below 100 something was not done by the book.</summary>
        public int Admissibility { get; set; }

        public int VariationSeed { get; set; }

        public List<Finding> Findings { get; set; } = new List<Finding>();

        public string NatureLabel { get; set; }
    }
}
