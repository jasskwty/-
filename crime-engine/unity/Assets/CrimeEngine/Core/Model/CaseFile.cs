using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;

namespace CrimeEngine.Core.Model
{
    /// <summary>
    /// The ground truth of one case. It only ever leaves <see cref="Security.CaseVault"/> as ciphertext, and it is
    /// internal so that presentation code cannot reference it.
    /// </summary>
    internal sealed class CaseFile
    {
        public string CaseNumber { get; set; }

        public ulong Seed { get; set; }

        public int Difficulty { get; set; }

        public string Title { get; set; }

        public CrimeCategory Category { get; set; }

        public CrimeCategory? SecondaryCategory { get; set; }

        public DateTime CrimeDate { get; set; }

        public string City { get; set; }

        public string Weather { get; set; }

        public bool IsRaining { get; set; }

        public CaseSubject Subject { get; set; }

        public GroundTruth Truth { get; set; } = new GroundTruth();

        public List<Character> Characters { get; set; } = new List<Character>();

        public List<Location> Locations { get; set; } = new List<Location>();

        public List<Fact> Facts { get; set; } = new List<Fact>();

        public List<EvidenceItem> Evidence { get; set; } = new List<EvidenceItem>();

        public string EmergencyCallTranscript { get; set; }

        public string FirstResponderReport { get; set; }

        public string Briefing { get; set; }

        public GameTime ReportedAt { get; set; }

        public GameTime InvestigationStart { get; set; }

        public Character FindCharacter(string id)
        {
            return Characters.FirstOrDefault(c => c.Id == id);
        }

        public EvidenceItem FindEvidence(string id)
        {
            return Evidence.FirstOrDefault(e => e.Id == id);
        }

        public Fact FindFact(string id)
        {
            return Facts.FirstOrDefault(f => f.Id == id);
        }

        public Location FindLocation(string id)
        {
            return Locations.FirstOrDefault(l => l.Id == id);
        }

        public Statement FindStatement(string id)
        {
            foreach (Character character in Characters)
            {
                foreach (Statement statement in character.Statements)
                {
                    if (statement.Id == id)
                    {
                        return statement;
                    }
                }
            }

            return null;
        }

        public IEnumerable<Character> Culprits => Characters.Where(c => c.CulpritRole != CulpritRole.None);

        public Character Principal => Characters.FirstOrDefault(c => c.CulpritRole == CulpritRole.Principal);

        public Location CrimeScene => Locations.FirstOrDefault(l => l.IsCrimeScene);
    }

    internal sealed class CaseSubject
    {
        public SubjectKind Kind { get; set; }

        public string Name { get; set; }

        public Gender Gender { get; set; }

        public int Age { get; set; }

        public string Occupation { get; set; }

        public string Summary { get; set; }

        /// <summary>Name of the business tied to the case, when there is one.</summary>
        public string BusinessName { get; set; }

        public bool IsPerson => Kind != SubjectKind.Institution;

        /// <summary>First name of a person, or the full name of an institution.</summary>
        public string ShortName => IsPerson ? Name.Split(' ')[0] : Name;

        /// <summary>Picks the grammatical form that agrees with the subject.</summary>
        public string G(string masculine, string feminine)
        {
            return Gender == Gender.Male ? masculine : feminine;
        }
    }

    internal sealed class GroundTruth
    {
        public GameTime CrimeTime { get; set; }

        /// <summary>Earliest and latest minute that forensic evidence can support.</summary>
        public GameTime WindowStart { get; set; }

        public GameTime WindowEnd { get; set; }

        public MotiveKind Motive { get; set; }

        public string MotiveText { get; set; }

        public MethodKind Method { get; set; }

        public string MethodText { get; set; }

        public string InstrumentName { get; set; }

        public DeceptionKind Deception { get; set; }

        public string DeceptionText { get; set; }

        public string ReporterId { get; set; }

        public bool ReporterIsCulprit { get; set; }

        public string Confession { get; set; }

        public string Reconstruction { get; set; }

        public List<TruthEvent> Timeline { get; set; } = new List<TruthEvent>();
    }

    internal sealed class TruthEvent
    {
        public GameTime Time { get; set; }

        public string Text { get; set; }

        public string LocationId { get; set; }

        public List<string> InvolvedIds { get; set; } = new List<string>();
    }

    internal sealed class Whereabouts
    {
        public string PlaceId { get; set; }

        public string PlaceName { get; set; }

        public int District { get; set; }

        public GameTime Start { get; set; }

        public GameTime End { get; set; }

        public string Activity { get; set; }

        public bool Contains(GameTime time)
        {
            return Start <= time && time < End;
        }
    }

    internal sealed class AlibiClaim
    {
        public string PlaceId { get; set; }

        public string PlaceName { get; set; }

        public GameTime Start { get; set; }

        public GameTime End { get; set; }

        public bool IsTrue { get; set; }
    }

    internal sealed class CharacterSecret
    {
        public SecretKind Kind { get; set; }

        public string Truth { get; set; }

        /// <summary>Fact that clears the character once the secret is out.</summary>
        public string ClearingFactId { get; set; }
    }

    internal sealed class Character
    {
        public string Id { get; set; }

        public string Name { get; set; }

        public Gender Gender { get; set; }

        public int Age { get; set; }

        public string Occupation { get; set; }

        public string RoleId { get; set; }

        public string Relation { get; set; }

        public string Background { get; set; }

        public string PoliceRecord { get; set; }

        public Personality Personality { get; set; }

        public AppearanceSpec Appearance { get; set; }

        public VoiceSpec Voice { get; set; }

        public string ResidenceId { get; set; }

        public int HomeDistrict { get; set; }

        public CulpritRole CulpritRole { get; set; }

        public AlibiClaim Alibi { get; set; }

        public CharacterSecret Secret { get; set; }

        public List<Whereabouts> TrueWhereabouts { get; set; } = new List<Whereabouts>();

        public List<Statement> Statements { get; set; } = new List<Statement>();

        /// <summary>Whether the character hands over fingerprints and DNA voluntarily when asked.</summary>
        public bool ConsentsToSamples { get; set; }

        /// <summary>Fingerprints and DNA are already on file from an earlier matter.</summary>
        public bool HasSamplesOnFile { get; set; }

        public bool IsCulprit => CulpritRole != CulpritRole.None;

        public string FirstName => Name.Split(' ')[0];

        /// <summary>Picks the grammatical form that agrees with this character.</summary>
        public string G(string masculine, string feminine)
        {
            return Gender == Gender.Male ? masculine : feminine;
        }
    }

    internal sealed class Location
    {
        public string Id { get; set; }

        public string Name { get; set; }

        public string Address { get; set; }

        public int District { get; set; }

        public EnvironmentKind Environment { get; set; }

        public bool IsCrimeScene { get; set; }

        public string OwnerId { get; set; }

        /// <summary>Null when the detective may enter freely.</summary>
        public WarrantKind? RequiredWarrant { get; set; }

        /// <summary>Set when the detective must first learn that the place exists.</summary>
        public string RevealedByFactId { get; set; }

        public int VariationSeed { get; set; }
    }

    internal sealed class Fact
    {
        public string Id { get; set; }

        public FactKind Kind { get; set; }

        /// <summary>The person the fact is about, or null for facts about the scene itself.</summary>
        public string SubjectId { get; set; }

        public string Text { get; set; }
    }

    internal sealed class FactLink
    {
        public string FactId { get; set; }

        /// <summary>How strongly this single item supports the fact, 0..1.</summary>
        public double Strength { get; set; } = 1.0;
    }

    /// <summary>A machine-made claim that a person was somewhere at a given minute. Used for consistency checks.</summary>
    internal sealed class RecordEntry
    {
        public string CharacterId { get; set; }

        public string PlaceId { get; set; }

        public GameTime Time { get; set; }

        /// <summary>False when the record proves that the person was not at the place.</summary>
        public bool WasPresent { get; set; } = true;
    }

    internal sealed class LabProcedure
    {
        public LabTestKind Kind { get; set; }

        public string Findings { get; set; }

        public string Conclusion { get; set; }

        public List<FactLink> Facts { get; set; } = new List<FactLink>();

        /// <summary>When set, the result needs that person's reference sample to name them.</summary>
        public string ReferenceOf { get; set; }

        /// <summary>When set, the result needs that other item (a shoe, a jacket, a tool) for the comparison.</summary>
        public string ComparisonEvidenceId { get; set; }

        /// <summary>Report wording while the reference sample or the comparison item is still missing.</summary>
        public string UnmatchedConclusion { get; set; }

        public bool NeedsComparison => ReferenceOf != null || ComparisonEvidenceId != null;
    }

    internal sealed class EvidenceItem
    {
        public string Id { get; set; }

        public string ModelId { get; set; }

        public string Name { get; set; }

        public string Description { get; set; }

        /// <summary>Extra detail the detective reads when turning the object in their hands.</summary>
        public string InspectionNote { get; set; }

        public EvidenceNature Nature { get; set; }

        public EvidenceLayer Layer { get; set; }

        public DiscoveryMethod Discovery { get; set; }

        public string LocationId { get; set; }

        public AnchorKind Anchor { get; set; }

        public int Slot { get; set; }

        /// <summary>Set when the item is a record delivered after a warrant instead of an object in the world.</summary>
        public WarrantKind? DeliveredBy { get; set; }

        public string DeliveryTargetId { get; set; }

        public double DeliveryHours { get; set; }

        /// <summary>Records about an alibi exist only once somebody has claimed that alibi.</summary>
        public string RequiredStatementId { get; set; }

        /// <summary>Arrives by itself at this time, with no warrant: the statement of a victim who regains consciousness.</summary>
        public GameTime? ArrivesAt { get; set; }

        public bool IsDelivered => DeliveredBy != null || ArrivesAt != null;

        /// <summary>Facts the detective learns just by reading or looking at the item.</summary>
        public List<FactLink> DirectFacts { get; set; } = new List<FactLink>();

        public List<LabProcedure> Procedures { get; set; } = new List<LabProcedure>();

        public List<RecordEntry> Records { get; set; } = new List<RecordEntry>();

        public bool IsMisleading { get; set; }

        /// <summary>The culprit may destroy it if they feel cornered. Never set on an item the case depends on.</summary>
        public bool IsVolatile { get; set; }

        public int VariationSeed { get; set; }

        public IEnumerable<FactLink> AllFacts => DirectFacts.Concat(Procedures.SelectMany(p => p.Facts));
    }

    internal sealed class Statement
    {
        public string Id { get; set; }

        public string SpeakerId { get; set; }

        public TopicKind Topic { get; set; }

        /// <summary>Set when the topic is about one item, so that it opens only after the item is known.</summary>
        public string AboutEvidenceId { get; set; }

        public string Question { get; set; }

        public string Text { get; set; }

        public StatementNature Nature { get; set; }

        /// <summary>Any one of these facts, once known, breaks the lie.</summary>
        public List<string> RefutedByFactIds { get; set; } = new List<string>();

        /// <summary>Explains the contradiction to the detective when it is exposed.</summary>
        public string RefutationText { get; set; }

        /// <summary>What the speaker says instead once the lie is broken.</summary>
        public string RevisedStatementId { get; set; }

        /// <summary>Facts learned from hearing this statement.</summary>
        public List<string> RevealedFactIds { get; set; } = new List<string>();

        /// <summary>Extra detail offered when the speaker is treated with trust.</summary>
        public string TrustedDetail { get; set; }

        /// <summary>Facts that only come with the trusted detail.</summary>
        public List<string> TrustedFactIds { get; set; } = new List<string>();

        /// <summary>False for revised statements, which only appear after a lie is broken.</summary>
        public bool IsInitiallyAvailable { get; set; } = true;

        /// <summary>How much breaking it shakes the speaker, 0..1.</summary>
        public double Weight { get; set; } = 0.4;

        public bool IsLie => Nature != StatementNature.Truth;
    }
}
