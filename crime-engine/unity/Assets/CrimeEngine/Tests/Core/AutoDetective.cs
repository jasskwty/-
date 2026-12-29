using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Tests
{
    /// <summary>
    /// Plays a whole case through the same public calls the game makes. It never looks at the hidden file: it decides
    /// from findings, statements and reports alone, so a verdict it reaches is one a player can reach.
    /// </summary>
    internal sealed class AutoDetective
    {
        private readonly InvestigationSession _session;
        private readonly HashSet<string> _triedAccusations = new HashSet<string>();
        private readonly HashSet<string> _triedWarrants = new HashSet<string>();

        public AutoDetective(InvestigationSession session)
        {
            _session = session;
        }

        /// <summary>Rounds of search, laboratory, interviews and warrants before the indictment.</summary>
        public int Rounds { get; private set; }

        public int Interviews { get; private set; }

        public VerdictReport Play()
        {
            while (!_session.IsClosed && Rounds < 60)
            {
                Rounds++;
                bool progress = SearchEverything();
                progress |= SubmitTests();
                progress |= AskForWarrants();
                progress |= TalkToPeople();
                progress |= SubmitTests();
                if (_session.IsClosed)
                {
                    break;
                }

                string suspect = Strongest(out int score);
                if (suspect != null && score >= 240 && _session.Lab.Jobs.Count == 0 && !progress)
                {
                    break;
                }

                if (_session.Clock.MinutesLeft < 10 * 60 && suspect != null)
                {
                    break;
                }

                if (!progress)
                {
                    _session.Clock.WaitForNext();
                }
            }

            return _session.IsClosed ? _session.Court.Verdict : Indict();
        }

        private bool SearchEverything()
        {
            bool progress = false;
            foreach (LocationView place in _session.Scene.Locations.Where(l => l.IsAccessible && EnvironmentCatalog.IsSearchable(l.Environment)))
            {
                if (_session.IsClosed || _session.Scene.Placements(place.Id).All(p => p.IsCollected))
                {
                    continue;
                }

                _session.Scene.TravelTo(place.Id);
                foreach (EvidencePlacement item in _session.Scene.Placements(place.Id).Where(p => !p.IsCollected))
                {
                    _session.Scene.Discover(item.EvidenceId);
                    _session.Scene.Photograph(item.EvidenceId);
                    _session.Scene.Examine(item.EvidenceId);
                    _session.Scene.Collect(item.EvidenceId);
                    progress = true;
                }

                _session.Clock.Advance(90);
            }

            return progress;
        }

        private bool SubmitTests()
        {
            bool progress = false;
            foreach (string id in _session.Lab.TestableEvidence)
            {
                foreach (LabTestOption option in _session.Lab.OptionsFor(id).Where(o => o.State == LabTestState.Available))
                {
                    progress |= !_session.IsClosed && _session.Lab.Submit(id, option.Test).Success;
                }
            }

            return progress;
        }

        private bool AskForWarrants()
        {
            bool progress = Ask(WarrantKind.SurveillanceFootage, null);
            foreach (PersonView person in _session.Dossier.People)
            {
                progress |= Ask(WarrantKind.AlibiRecords, person.Id);
                if (!_session.Lab.HasReference(person.Id))
                {
                    progress |= Ask(WarrantKind.BiometricSample, person.Id);
                }

                progress |= Ask(WarrantKind.PhoneRecords, person.Id);
                progress |= Ask(WarrantKind.BankRecords, person.Id);
                progress |= Ask(WarrantKind.SearchResidence, person.Id);
                if (Total(person.Id) >= 190)
                {
                    progress |= Ask(WarrantKind.Arrest, person.Id);
                }
            }

            foreach (LocationView place in _session.Scene.Locations.Where(l => l.Environment == EnvironmentKind.StorageUnit))
            {
                progress |= Ask(WarrantKind.SearchStorage, place.Id);
            }

            return progress;
        }

        private bool Ask(WarrantKind kind, string target)
        {
            if (_session.IsClosed || (_session.Prosecutor.IsGranted(kind, target) && kind != WarrantKind.AlibiRecords))
            {
                return false;
            }

            string person = kind == WarrantKind.SearchStorage ? _session.Scene.Find(target).OwnerId : target;
            List<Exhibit> exhibits = _session.Prosecutor.Exhibits.Where(e => person == null || e.PersonIds.Contains(person)).ToList();
            string key = kind + "/" + target + "/" + string.Join(",", exhibits.Select(e => e.Id)) + "/"
                         + (kind == WarrantKind.AlibiRecords ? _session.People.Find(target).Statements.Count : 0)
                         + (kind == WarrantKind.SurveillanceFootage ? _session.Board.Timeline.Count : 0);
            if (!_triedWarrants.Add(key))
            {
                return false;
            }

            WarrantDecision decision = _session.Prosecutor.Request(new WarrantRequest
            {
                Kind = kind,
                TargetId = target,
                EvidenceIds = exhibits.Select(e => e.Id).ToList()
            });
            return decision != null && decision.Approved;
        }

        private bool TalkToPeople()
        {
            bool progress = false;
            foreach (PersonView person in _session.Dossier.People)
            {
                if (_session.IsClosed || !HasReasonToMeet(person.Id))
                {
                    continue;
                }

                int wait = _session.Interrogation.MinutesUntilAvailable(person.Id);
                if (wait > 0)
                {
                    _session.Clock.Advance(wait);
                }

                if (_session.IsClosed || !_session.Interrogation.CanMeet(person.Id).Success)
                {
                    continue;
                }

                Interview interview = _session.Interrogation.Begin(person.Id);
                Interviews++;
                interview.Make(InterviewMove.ReadRights);
                AskEverything(interview);
                ConfrontEverything(interview, person.Id);
                _session.Interrogation.End();
                if (!_session.Lab.HasReference(person.Id))
                {
                    _session.Lab.RequestVoluntarySample(person.Id);
                }

                progress = true;
            }

            return progress;
        }

        private bool HasReasonToMeet(string personId)
        {
            SuspectFile file = _session.People.Find(personId);
            return file.Interviews == 0 || file.Statements.Any(s => !s.IsRefuted && Refutation(s) != null);
        }

        private void AskEverything(Interview interview)
        {
            foreach (InterviewQuestion question in interview.Questions.Where(q => !q.WasAsked).ToList())
            {
                if (_session.IsClosed || interview.IsOver)
                {
                    return;
                }

                interview.Ask(question.Id);
            }
        }

        private void ConfrontEverything(Interview interview, string personId)
        {
            bool found = true;
            while (found && !_session.IsClosed && !interview.IsOver)
            {
                found = false;
                foreach (StatementView statement in _session.People.Find(personId).Statements.Where(s => !s.IsRefuted))
                {
                    string source = Refutation(statement);
                    if (source == null)
                    {
                        continue;
                    }

                    _triedAccusations.Add(statement.Id + "/" + source);
                    interview.Revisit(statement.Id);
                    interview.Accuse(source);
                    found = true;
                    break;
                }
            }
        }

        /// <summary>The board says which card contradicts a statement. That is how a player finds out as well.</summary>
        private string Refutation(StatementView statement)
        {
            foreach (EvidenceView item in _session.Scene.Inventory)
            {
                if (_triedAccusations.Contains(statement.Id + "/" + item.Id))
                {
                    continue;
                }

                BoardLink link = _session.Board.Connect(item.Id, statement.Id);
                _session.Board.Disconnect(item.Id, statement.Id);
                if (link.Result == BoardLinkResult.Contradiction)
                {
                    return item.Id;
                }
            }

            return null;
        }

        /// <summary>How close the file is to the three elements a court asks for.</summary>
        private int Total(string personId)
        {
            List<Finding> findings = _session.People.Find(personId).Findings;
            int Best(FactKind kind) => findings.Where(f => f.Kind == kind).Select(f => f.Strength).DefaultIfEmpty(0).Max();
            return Best(FactKind.PresenceAtScene) + Best(FactKind.MeansLinked) + Best(FactKind.MotiveEstablished) - Best(FactKind.AbsenceFromScene);
        }

        private string Strongest(out int score)
        {
            string best = null;
            score = 0;
            foreach (PersonView person in _session.Dossier.People)
            {
                int total = Total(person.Id);
                if (total > score)
                {
                    score = total;
                    best = person.Id;
                }
            }

            return best;
        }

        private VerdictReport Indict()
        {
            string main = Strongest(out _);
            var accused = new List<string> { main };
            string mainName = _session.People.Find(main).Person.Name;
            foreach (SuspectFile file in _session.People.All.Where(f => f.Person.Id != main))
            {
                BoardLink link = _session.Board.Connect(main, file.Person.Id);
                if (link.Result == BoardLinkResult.Connection && link.Explanation.Contains(mainName))
                {
                    accused.Add(file.Person.Id);
                }
            }

            return _session.Court.Indict(new Indictment
            {
                AccusedIds = accused,
                Motive = MotiveKind.Greed,
                Method = _session.Court.Methods[0],
                EvidenceIds = _session.Prosecutor.Exhibits.Select(e => e.Id).ToList()
            });
        }
    }
}
