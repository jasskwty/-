using System.Collections.Generic;
using CrimeEngine.Core.Common;

namespace CrimeEngine.Core.Model
{
    /// <summary>Drives which head, clothes and voice the presentation layer picks. Contains no case information.</summary>
    public sealed class AppearanceSpec
    {
        public Gender Gender { get; set; }

        public int Age { get; set; }

        public int HeadVariant { get; set; }

        public int SkinTone { get; set; }

        public OutfitKind Outfit { get; set; }

        public HeadwearKind Headwear { get; set; }

        public int ColorVariant { get; set; }
    }

    public sealed class VoiceSpec
    {
        /// <summary>Index inside the voice list of the matching gender.</summary>
        public int VoiceIndex { get; set; }

        /// <summary>1 is neutral. Older characters speak lower.</summary>
        public float Pitch { get; set; } = 1f;

        public float Rate { get; set; } = 1f;
    }

    /// <summary>All values are 0..1.</summary>
    public sealed class Personality
    {
        public double Composure { get; set; }

        public double Aggression { get; set; }

        public double Guile { get; set; }

        public double Warmth { get; set; }

        /// <summary>How visibly emotions show on the face.</summary>
        public double Expressiveness { get; set; }
    }

    /// <summary>What the police file says about a person before anybody talks to them.</summary>
    public sealed class PersonView
    {
        public string Id { get; set; }

        public string Name { get; set; }

        public Gender Gender { get; set; }

        public int Age { get; set; }

        public string Occupation { get; set; }

        public string Relation { get; set; }

        public string Background { get; set; }

        public string PoliceRecord { get; set; }

        public bool IsReporter { get; set; }

        public string ResidenceId { get; set; }

        public AppearanceSpec Appearance { get; set; }

        public VoiceSpec Voice { get; set; }
    }

    public sealed class LocationView
    {
        public string Id { get; set; }

        public string Name { get; set; }

        public string Address { get; set; }

        public EnvironmentKind Environment { get; set; }

        public bool IsCrimeScene { get; set; }

        public bool IsAccessible { get; set; }

        public string LockReason { get; set; }

        public int TravelMinutes { get; set; }

        public string OwnerId { get; set; }

        /// <summary>Stable number used to vary colours and furniture between homes.</summary>
        public int VariationSeed { get; set; }
    }

    /// <summary>Places that exist in every case.</summary>
    public static class KnownPlaces
    {
        public const string CrimeScene = "L-SCENE";
        public const string Headquarters = "L-HQ";
        public const string Interrogation = "L-INTERROGATION";
        public const string Laboratory = "L-LAB";
        public const string Prosecutor = "L-PROSECUTOR";
    }

    /// <summary>The briefing handed to the detective. This is the only case text known when play starts.</summary>
    public sealed class CaseDossier
    {
        public string CaseNumber { get; set; }

        public string Title { get; set; }

        public CrimeCategory Category { get; set; }

        public string CategoryLabel { get; set; }

        public string City { get; set; }

        public string SubjectName { get; set; }

        public SubjectKind SubjectKind { get; set; }

        public string SubjectSummary { get; set; }

        public string ReporterId { get; set; }

        public string EmergencyCallTranscript { get; set; }

        public string FirstResponderReport { get; set; }

        public string Briefing { get; set; }

        public GameTime ReportedAt { get; set; }

        public GameTime InvestigationStart { get; set; }

        public string CrimeSceneId { get; set; }

        public string Weather { get; set; }

        public bool IsRaining { get; set; }

        public List<PersonView> People { get; set; } = new List<PersonView>();
    }

    /// <summary>
    /// What the 3D scene needs to know to spawn an item. It deliberately omits which facts the item proves.
    /// </summary>
    public sealed class EvidencePlacement
    {
        public string EvidenceId { get; set; }

        public string ModelId { get; set; }

        public AnchorKind Anchor { get; set; }

        public int Slot { get; set; }

        public EvidenceLayer Layer { get; set; }

        public DiscoveryMethod Discovery { get; set; }

        public bool IsDiscovered { get; set; }

        public bool IsCollected { get; set; }

        public int VariationSeed { get; set; }
    }
}
