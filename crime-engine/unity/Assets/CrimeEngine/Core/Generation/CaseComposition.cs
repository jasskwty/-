using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation
{
    internal enum AlibiMode
    {
        /// <summary>Was where they say, and a machine recorded it.</summary>
        TruePublic,

        /// <summary>Was at home alone. True, but nothing proves it.</summary>
        TrueHome,

        /// <summary>Lies about it to protect an innocent secret.</summary>
        HiddenPlace,

        /// <summary>The culprit's lie that a record can break.</summary>
        FalsePublic,

        /// <summary>The culprit claims to have been at home.</summary>
        FalseHome
    }

    /// <summary>Decisions about one character that later stages need but the finished case does not store.</summary>
    internal sealed class CharacterPlan
    {
        public RoleDefinition Role { get; set; }

        public AlibiMode Mode { get; set; }

        public PublicPlace Place { get; set; }

        public SecretDefinition Secret { get; set; }

        /// <summary>The culprit really went to the claimed place, but left before the crime.</summary>
        public bool ShowedUpEarly { get; set; }

        public GameTime LeftClaimedPlaceAt { get; set; }

        public GameTime ArrivedAtScene { get; set; }

        public GameTime LeftScene { get; set; }

        /// <summary>A visible but innocent motive.</summary>
        public MotiveKind? RedHerringMotive { get; set; }

        /// <summary>Why the person was at the scene on an earlier day.</summary>
        public Fact VisitExplained { get; set; }

        /// <summary>Why the person hid what they hid.</summary>
        public Fact SecretExplained { get; set; }

        /// <summary>The record that checks the first alibi the person gives.</summary>
        public EvidenceItem AlibiRecord { get; set; }

        /// <summary>The record that checks the true story, once it is told.</summary>
        public EvidenceItem RevisedAlibiRecord { get; set; }
    }

    /// <summary>The case while it is being written. Each director adds its part and reads what earlier ones decided.</summary>
    internal sealed class CaseComposition
    {
        public const string SceneId = KnownPlaces.CrimeScene;
        public const string StorageId = "L-STORAGE";
        public const string HomePrefix = "L-HOME-";
        public const string OutsideSceneId = "P-OUTSIDE";
        public const string RoadPrefix = "ROAD-";

        private readonly DeterministicRandom _root;
        private readonly DeterministicRandom _anchorRandom;
        private readonly DeterministicRandom _idRandom;
        private readonly HashSet<string> _usedIds = new HashSet<string>();
        private int _nextFact = 1;

        public CaseComposition(CaseConcept concept, ulong seed)
        {
            Concept = concept;
            _root = new DeterministicRandom(seed);
            _anchorRandom = _root.Fork("anchors");
            _idRandom = _root.Fork("ids");
            File = new CaseFile
            {
                Seed = seed,
                Difficulty = concept.Difficulty,
                Category = concept.Category,
                SecondaryCategory = concept.Secondary,
                City = PlaceBank.City
            };
        }

        public CaseFile File { get; }

        public CaseConcept Concept { get; }

        public CaseCalendar Calendar { get; set; }

        public AnchorAllocator Anchors { get; } = new AnchorAllocator();

        public Dictionary<string, CharacterPlan> Plans { get; } = new Dictionary<string, CharacterPlan>();

        public Character Culprit { get; set; }

        public Character Accomplice { get; set; }

        public Character Reporter { get; set; }

        /// <summary>The innocent person everything seems to point at.</summary>
        public Character RedHerring { get; set; }

        public Location Scene { get; set; }

        public Location Storage { get; set; }

        public InstrumentScript Instrument { get; set; }

        public MotiveScript Motive { get; set; }

        /// <summary>Clothing and shoes at the culprit's home that traces on the scene can be compared with.</summary>
        public EvidenceItem CulpritJacket { get; set; }

        public EvidenceItem CulpritShoe { get; set; }

        public CaseSubject Subject => File.Subject;

        public GroundTruth Truth => File.Truth;

        public GameTime CrimeTime => File.Truth.CrimeTime;

        /// <summary>When the culprit was last in touch before the crime, and later tried to hide it.</summary>
        public GameTime ContactTime { get; set; }

        public string Business => File.Subject.BusinessName;

        public IEnumerable<Character> Innocents => File.Characters.Where(c => !c.IsCulprit);

        public DeterministicRandom Random(string label)
        {
            return _root.Fork(label);
        }

        public CharacterPlan PlanOf(Character character)
        {
            return Plans[character.Id];
        }

        public Location HomeOf(Character character)
        {
            return File.FindLocation(character.ResidenceId);
        }

        /// <summary>Returns the fact of this kind about this person, creating it the first time.</summary>
        public Fact Establish(FactKind kind, Character about, string text)
        {
            string subjectId = about?.Id;
            Fact fact = File.Facts.FirstOrDefault(f => f.Kind == kind && f.SubjectId == subjectId);
            if (fact == null)
            {
                fact = new Fact { Id = "F" + _nextFact.ToString("00"), Kind = kind, SubjectId = subjectId, Text = text };
                _nextFact++;
                File.Facts.Add(fact);
            }

            return fact;
        }

        /// <summary>A second, different fact of a kind the person already has, such as another innocent explanation.</summary>
        public Fact EstablishSeparately(FactKind kind, Character about, string text)
        {
            var fact = new Fact { Id = "F" + _nextFact.ToString("00"), Kind = kind, SubjectId = about?.Id, Text = text };
            _nextFact++;
            File.Facts.Add(fact);
            return fact;
        }

        public Fact Known(FactKind kind, Character about)
        {
            string subjectId = about?.Id;
            Fact fact = File.Facts.FirstOrDefault(f => f.Kind == kind && f.SubjectId == subjectId);
            if (fact == null)
            {
                throw new GenerationException("The fact " + kind + " was used before it was established.");
            }

            return fact;
        }

        public bool Has(FactKind kind, Character about)
        {
            string subjectId = about?.Id;
            return File.Facts.Any(f => f.Kind == kind && f.SubjectId == subjectId);
        }

        /// <summary>Puts an item into a location. "{place}" in its texts becomes the spot it ended up on.</summary>
        public EvidenceItem Place(
            Location location, string model, string name, string description, string note,
            EvidenceNature nature, DiscoveryMethod discovery, params AnchorKind[] anchors)
        {
            if (!Anchors.TryTake(location.Id, _anchorRandom, anchors, out AnchorKind anchor, out int slot))
            {
                throw new GenerationException("No free spot for " + model + " in " + location.Id + ".");
            }

            var item = new EvidenceItem
            {
                Id = NewId("E"),
                ModelId = model,
                Name = name,
                Description = description,
                InspectionNote = note,
                Nature = nature,
                Discovery = discovery,
                Layer = discovery == DiscoveryMethod.NakedEye ? EvidenceLayer.Visible : EvidenceLayer.Latent,
                LocationId = location.Id,
                Anchor = anchor,
                Slot = slot,
                VariationSeed = _idRandom.Range(0, 100000)
            };
            File.Evidence.Add(item);
            return item;
        }

        /// <summary>Adds a record that arrives some hours after the matching warrant is granted.</summary>
        public EvidenceItem Deliver(
            WarrantKind warrant, string targetId, string model, string name, string description, string note, double hours)
        {
            var item = new EvidenceItem
            {
                Id = NewId("R"),
                ModelId = model,
                Name = name,
                Description = description,
                InspectionNote = note,
                Nature = EvidenceNature.Record,
                Discovery = DiscoveryMethod.Delivered,
                Layer = EvidenceLayer.Visible,
                DeliveredBy = warrant,
                DeliveryTargetId = targetId,
                DeliveryHours = hours,
                VariationSeed = _idRandom.Range(0, 100000)
            };
            File.Evidence.Add(item);
            return item;
        }

        public void AddEvent(GameTime time, string locationId, string text, params Character[] involved)
        {
            Truth.Timeline.Add(new TruthEvent
            {
                Time = time,
                LocationId = locationId,
                Text = text,
                InvolvedIds = involved.Where(c => c != null).Select(c => c.Id).ToList()
            });
        }

        public Statement Say(Character speaker, TopicKind topic, string question, string text, StatementNature nature = StatementNature.Truth)
        {
            var statement = new Statement
            {
                Id = NewId("S"),
                SpeakerId = speaker.Id,
                Topic = topic,
                Question = question,
                Text = text,
                Nature = nature
            };
            speaker.Statements.Add(statement);
            return statement;
        }

        private string NewId(string prefix)
        {
            while (true)
            {
                string id = prefix + _idRandom.Range(1000, 10000);
                if (_usedIds.Add(id))
                {
                    return id;
                }
            }
        }
    }

    /// <summary>Reads as a sentence when an item is described: item.Test(...).Matching(...).Shows(...).</summary>
    internal static class EvidenceBuilder
    {
        public static EvidenceItem Shows(this EvidenceItem item, Fact fact, double strength)
        {
            item.DirectFacts.Add(new FactLink { FactId = fact.Id, Strength = strength });
            return item;
        }

        public static EvidenceItem Test(this EvidenceItem item, LabTestKind kind, string findings, string conclusion)
        {
            item.Procedures.Add(new LabProcedure { Kind = kind, Findings = findings, Conclusion = conclusion });
            return item;
        }

        /// <summary>Attaches a fact to the test added last.</summary>
        public static EvidenceItem Proves(this EvidenceItem item, Fact fact, double strength)
        {
            Last(item).Facts.Add(new FactLink { FactId = fact.Id, Strength = strength });
            return item;
        }

        /// <summary>The test added last needs this person's sample before it can name them.</summary>
        public static EvidenceItem Matching(this EvidenceItem item, Character person, string whileUnmatched)
        {
            LabProcedure procedure = Last(item);
            procedure.ReferenceOf = person.Id;
            procedure.UnmatchedConclusion = whileUnmatched;
            return item;
        }

        /// <summary>The test added last needs another object for the comparison.</summary>
        public static EvidenceItem ComparedWith(this EvidenceItem item, EvidenceItem other, string whileUnmatched)
        {
            LabProcedure procedure = Last(item);
            procedure.ComparisonEvidenceId = other.Id;
            procedure.UnmatchedConclusion = whileUnmatched;
            return item;
        }

        public static EvidenceItem Logs(this EvidenceItem item, Character person, string placeId, GameTime time, bool present = true)
        {
            item.Records.Add(new RecordEntry { CharacterId = person.Id, PlaceId = placeId, Time = time, WasPresent = present });
            return item;
        }

        private static LabProcedure Last(EvidenceItem item)
        {
            return item.Procedures[item.Procedures.Count - 1];
        }
    }
}
