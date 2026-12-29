using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    public sealed class StatementView
    {
        public string Id { get; set; }

        public string PersonId { get; set; }

        public string PersonName { get; set; }

        public TopicKind Topic { get; set; }

        public string TopicLabel { get; set; }

        public string Question { get; set; }

        public string Text { get; set; }

        /// <summary>True once the detective has caught this statement as untrue.</summary>
        public bool IsRefuted { get; set; }
    }

    /// <summary>Everything the detective knows about one person.</summary>
    public sealed class SuspectFile
    {
        public PersonView Person { get; set; }

        public List<StatementView> Statements { get; set; } = new List<StatementView>();

        public List<Finding> Findings { get; set; } = new List<Finding>();

        public bool HasSamples { get; set; }

        public bool RefusedSamples { get; set; }

        public bool InCustody { get; set; }

        public GameTime CustodyEndsAt { get; set; }

        public bool HasLawyer { get; set; }

        public bool HasConfessed { get; set; }

        public int Interviews { get; set; }
    }

    public sealed class PeopleDesk
    {
        private readonly CaseContext _context;

        internal PeopleDesk(CaseContext context)
        {
            _context = context;
        }

        public IReadOnlyList<SuspectFile> All => _context.File.Characters.Select(Describe).ToList();

        /// <summary>Every statement on record, in the order people appear in the file.</summary>
        public IReadOnlyList<StatementView> Statements => _context.File.Characters.SelectMany(StatementsOf).ToList();

        public SuspectFile Find(string characterId)
        {
            Character person = _context.File.FindCharacter(characterId) ?? throw new ArgumentException("Unknown person " + characterId + ".");
            return Describe(person);
        }

        internal static PersonView View(CaseFile file, Character person)
        {
            return new PersonView
            {
                Id = person.Id,
                Name = person.Name,
                Gender = person.Gender,
                Age = person.Age,
                Occupation = person.Occupation,
                Relation = person.Relation,
                Background = person.Background,
                PoliceRecord = person.PoliceRecord,
                IsReporter = person.Id == file.Truth.ReporterId,
                ResidenceId = person.ResidenceId,
                Appearance = person.Appearance,
                Voice = person.Voice
            };
        }

        private SuspectFile Describe(Character person)
        {
            MindState mind = _context.MindOf(person.Id);
            return new SuspectFile
            {
                Person = View(_context.File, person),
                Statements = StatementsOf(person).ToList(),
                Findings = _context.Ledger.About(person.Id)
                    .GroupBy(s => s.Fact.Id)
                    .Select(g => new Finding
                    {
                        Text = g.First().Fact.Text,
                        Kind = g.First().Fact.Kind,
                        PersonId = person.Id,
                        Strength = (int)Math.Round(100 * _context.Ledger.Strength(person.Id, g.First().Fact.Kind))
                    })
                    .OrderByDescending(f => f.Strength)
                    .ToList(),
                HasSamples = _context.State.ReferenceSamples.Contains(person.Id),
                RefusedSamples = mind.RefusedSamples,
                InCustody = mind.InCustody,
                CustodyEndsAt = mind.CustodyEndsAt,
                HasLawyer = mind.LawyerPresent,
                HasConfessed = mind.Confessed,
                Interviews = mind.Interviews
            };
        }

        private IEnumerable<StatementView> StatementsOf(Character person)
        {
            MindState mind = _context.MindOf(person.Id);
            foreach (Statement statement in person.Statements.Where(s => _context.State.HeardStatements.Contains(s.Id)))
            {
                yield return new StatementView
                {
                    Id = statement.Id,
                    PersonId = person.Id,
                    PersonName = person.Name,
                    Topic = statement.Topic,
                    TopicLabel = Labels.Of(statement.Topic),
                    Question = statement.Question,
                    Text = mind.TrustedDetails.Contains(statement.Id) ? statement.Text + " " + statement.TrustedDetail : statement.Text,
                    IsRefuted = _context.State.BrokenStatements.Contains(statement.Id)
                };
            }
        }
    }
}
