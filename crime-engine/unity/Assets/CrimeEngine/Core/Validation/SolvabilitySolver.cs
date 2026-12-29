using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Validation
{
    /// <summary>
    /// Plays a case the way a thorough detective would: search what is open, test everything, hear everybody, ask for
    /// every warrant the current file supports, and repeat until nothing new turns up. It uses the player's own rules,
    /// so "solvable" here means solvable on screen.
    /// </summary>
    internal sealed class SolvabilitySolver
    {
        private readonly CaseFile _file;
        private readonly HashSet<string> _missing;
        private readonly InvestigationState _state = new InvestigationState();
        private readonly HashSet<string> _granted = new HashSet<string>();

        private SolvabilitySolver(CaseFile file, IEnumerable<string> missingEvidence)
        {
            _file = file;
            _missing = new HashSet<string>(missingEvidence);
        }

        public FactLedger Ledger { get; private set; }

        /// <summary>Statements that were broken along the way.</summary>
        public IReadOnlyCollection<string> BrokenStatements => _state.BrokenStatements;

        public IReadOnlyCollection<string> HeardStatements => _state.HeardStatements;

        public IReadOnlyCollection<string> GrantedWarrants => _granted;

        /// <param name="file">The case to solve.</param>
        /// <param name="missingEvidence">Items to pretend were never found.</param>
        public static SolvabilitySolver Solve(CaseFile file, params string[] missingEvidence)
        {
            var solver = new SolvabilitySolver(file, missingEvidence);
            solver.Run();
            return solver;
        }

        public GuiltAssessment Judge(string characterId)
        {
            return VerdictRules.Assess(Ledger, characterId);
        }

        private void Run()
        {
            foreach (Character person in _file.Characters.Where(p => p.HasSamplesOnFile || p.ConsentsToSamples))
            {
                _state.ReferenceSamples.Add(person.Id);
            }

            Ledger = FactLedger.Build(_file, _state);
            bool changed = true;
            while (changed)
            {
                changed = SearchOpenPlaces();
                changed |= ReceiveDeliveries();
                changed |= RunLaboratory();
                Ledger = FactLedger.Build(_file, _state);
                changed |= HearEverybody();
                Ledger = FactLedger.Build(_file, _state);
                changed |= AskForWarrants();
            }
        }

        private bool SearchOpenPlaces()
        {
            bool changed = false;
            foreach (EvidenceItem item in _file.Evidence)
            {
                if (item.IsDelivered || _missing.Contains(item.Id) || _state.Evidence.ContainsKey(item.Id))
                {
                    continue;
                }

                Location location = _file.FindLocation(item.LocationId);
                if (location.RequiredWarrant != null && !_granted.Contains(Key(location.RequiredWarrant.Value, WarrantTarget(location))))
                {
                    continue;
                }

                _state.Evidence[item.Id] = new EvidenceProgress { Discovered = true, Examined = true, Photographed = true, Collected = true };
                changed = true;
            }

            return changed;
        }

        private bool ReceiveDeliveries()
        {
            bool changed = false;
            foreach (EvidenceItem item in _file.Evidence)
            {
                if (!item.IsDelivered || _missing.Contains(item.Id) || _state.Evidence.ContainsKey(item.Id))
                {
                    continue;
                }

                bool arrives = item.ArrivesAt != null
                               || (_granted.Contains(Key(item.DeliveredBy.Value, item.DeliveryTargetId))
                                   && (item.RequiredStatementId == null || _state.HeardStatements.Contains(item.RequiredStatementId)));
                if (arrives)
                {
                    _state.Evidence[item.Id] = new EvidenceProgress { Discovered = true, Examined = true, Collected = true };
                    changed = true;
                }
            }

            return changed;
        }

        private bool RunLaboratory()
        {
            bool changed = false;
            foreach (EvidenceItem item in _file.Evidence)
            {
                if (!_state.Evidence.TryGetValue(item.Id, out EvidenceProgress progress))
                {
                    continue;
                }

                foreach (LabProcedure procedure in item.Procedures)
                {
                    if (LabRules.CanResolve(procedure, _state))
                    {
                        changed |= progress.ResolvedTests.Add(procedure.Kind);
                    }
                }
            }

            return changed;
        }

        private bool HearEverybody()
        {
            bool changed = false;
            foreach (Character person in _file.Characters)
            {
                foreach (Statement statement in person.Statements)
                {
                    bool open = statement.IsInitiallyAvailable
                                && (statement.AboutEvidenceId == null || _state.Evidence.ContainsKey(statement.AboutEvidenceId));
                    if (open)
                    {
                        changed |= _state.HeardStatements.Add(statement.Id);
                    }

                    bool canBreak = statement.IsLie && _state.HeardStatements.Contains(statement.Id)
                                    && Ledger.KnowsAny(statement.RefutedByFactIds);
                    if (canBreak && _state.BrokenStatements.Add(statement.Id))
                    {
                        changed = true;
                        if (statement.RevisedStatementId != null)
                        {
                            _state.HeardStatements.Add(statement.RevisedStatementId);
                        }
                    }
                }
            }

            return changed;
        }

        private bool AskForWarrants()
        {
            bool changed = Ask(WarrantKind.SurveillanceFootage, null);
            foreach (Character person in _file.Characters)
            {
                changed |= Ask(WarrantKind.AlibiRecords, person.Id);
                changed |= Ask(WarrantKind.PhoneRecords, person.Id);
                changed |= Ask(WarrantKind.BankRecords, person.Id);
                changed |= Ask(WarrantKind.SearchResidence, person.Id);
                changed |= Ask(WarrantKind.Wiretap, person.Id);
                if (Ask(WarrantKind.BiometricSample, person.Id))
                {
                    _state.ReferenceSamples.Add(person.Id);
                    changed = true;
                }
            }

            foreach (Location storage in _file.Locations.Where(l => l.RequiredWarrant == WarrantKind.SearchStorage))
            {
                changed |= Ask(WarrantKind.SearchStorage, storage.Id);
            }

            return changed;
        }

        private bool Ask(WarrantKind kind, string targetId)
        {
            string key = Key(kind, targetId);
            if (_granted.Contains(key))
            {
                return false;
            }

            WarrantAssessment answer = WarrantRules.Assess(_file, Ledger, Ledger, _state.HeardStatements, kind, targetId);
            return answer.Approved && _granted.Add(key);
        }

        private static string WarrantTarget(Location location)
        {
            return location.RequiredWarrant == WarrantKind.SearchResidence ? location.OwnerId : location.Id;
        }

        private static string Key(WarrantKind kind, string targetId)
        {
            return kind + "/" + targetId;
        }
    }
}
