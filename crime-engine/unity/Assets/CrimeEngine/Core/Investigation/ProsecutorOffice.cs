using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>One thing that can be attached to a request.</summary>
    public sealed class Exhibit
    {
        /// <summary>Evidence id or statement id.</summary>
        public string Id { get; set; }

        public string Title { get; set; }

        public string Detail { get; set; }

        public bool IsTestimony { get; set; }

        /// <summary>People this exhibit already says something about.</summary>
        public List<string> PersonIds { get; set; } = new List<string>();
    }

    /// <summary>
    /// Weighs requests for intrusive steps and carries out the ones it grants. Nothing private opens any other way.
    /// </summary>
    public sealed class ProsecutorOffice
    {
        internal const int CustodyHours = 48;

        private const int MinutesAtOffice = 15;
        private const int MinutesByCourier = 45;

        private readonly CaseContext _context;
        private readonly CaseClock _clock;
        private readonly Laboratory _laboratory;

        internal ProsecutorOffice(CaseContext context, CaseClock clock, Laboratory laboratory)
        {
            _context = context;
            _clock = clock;
            _laboratory = laboratory;
        }

        /// <summary>Every decision so far, newest first.</summary>
        public IReadOnlyList<WarrantDecision> Decisions => _context.State.Warrants;

        /// <summary>How long a decision takes from where the detective is now.</summary>
        public int ReviewMinutes => _context.File.FindLocation(_context.State.CurrentLocationId).Environment == EnvironmentKind.ProsecutorOffice
            ? MinutesAtOffice
            : MinutesByCourier;

        /// <summary>Everything in the file that can support a request.</summary>
        public IReadOnlyList<Exhibit> Exhibits
        {
            get
            {
                var exhibits = new List<Exhibit>();
                foreach (IGrouping<string, FactSupport> source in _context.Ledger.Supports.GroupBy(s => s.SourceId))
                {
                    EvidenceItem item = _context.File.FindEvidence(source.Key);
                    Statement statement = item == null ? _context.File.FindStatement(source.Key) : null;
                    exhibits.Add(new Exhibit
                    {
                        Id = source.Key,
                        Title = item != null ? item.Name : "أقوال " + _context.File.FindCharacter(statement.SpeakerId).Name,
                        Detail = item != null
                            ? source.OrderByDescending(s => s.Strength).First().Fact.Text
                            : statement.Text,
                        IsTestimony = item == null,
                        PersonIds = source.Select(s => s.Fact.SubjectId).Where(id => id != null).Distinct().ToList()
                    });
                }

                return exhibits;
            }
        }

        public bool IsGranted(WarrantKind kind, string targetId)
        {
            return _context.State.Warrants.Any(w => w.Approved && w.Kind == kind && w.TargetId == targetId);
        }

        /// <summary>
        /// Submits a request and waits for the answer. The same request with the same attachments is returned unread.
        /// </summary>
        public WarrantDecision Request(WarrantRequest request)
        {
            _context.RequireOpenCase();
            if (request == null)
            {
                throw new ArgumentNullException(nameof(request));
            }

            string targetName = NameTarget(request);
            var sources = new HashSet<string>(request.EvidenceIds.Concat(request.StatementIds));
            string key = request.Kind + "/" + request.TargetId + "/" + string.Join(",", sources.OrderBy(s => s, StringComparer.Ordinal));
            bool repeated = _context.State.RefusedRequests.Contains(key);
            _clock.Advance(repeated ? 5 : ReviewMinutes);
            if (_context.IsClosed)
            {
                return null;
            }

            int argument = request.Review?.Points
                           ?? ArgumentRules.Score(request.Rationale, targetName, Exhibits.Where(e => sources.Contains(e.Id)).Select(e => e.Title));
            WarrantAssessment assessment = WarrantRules.Assess(
                _context.File, _context.Ledger.Restrict(sources), _context.Ledger, _context.State.HeardStatements, request.Kind, request.TargetId, argument);
            var decision = new WarrantDecision
            {
                Number = _context.NextSerial("ن"),
                Kind = request.Kind,
                TargetId = request.TargetId,
                TargetName = targetName,
                Approved = assessment.Approved,
                Score = assessment.Score,
                Threshold = assessment.Threshold,
                DecidedAt = _context.State.Now
            };
            decision.Id = "WAR-" + decision.Number;
            decision.Reasons = repeated && !assessment.Approved
                ? new List<string> { "سبق رد هذا الطلب بالمرفقات نفسها." }
                : WarrantLetterWriter.Reasons(_context, request, assessment, targetName);
            decision.Letter = WarrantLetterWriter.Write(_context, request, decision);
            _context.State.Warrants.Insert(0, decision);
            if (!decision.Approved)
            {
                _context.State.RefusedRequests.Add(key);
            }

            string title = Labels.Of(request.Kind) + (targetName == null ? string.Empty : "، " + targetName);
            _context.Log($"النيابة: {title}، {(decision.Approved ? "صدرت الموافقة" : "رُفض الطلب")}.");
            _context.Raise(InvestigationEventKind.WarrantDecided, decision.Approved ? "صدرت المذكرة" : "رُفض الطلب", title, request.TargetId);
            if (decision.Approved)
            {
                CarryOut(request);
            }

            return decision;
        }

        private string NameTarget(WarrantRequest request)
        {
            if (request.Kind == WarrantKind.SurveillanceFootage)
            {
                request.TargetId = null;
                return null;
            }

            if (request.Kind == WarrantKind.SearchStorage)
            {
                return _context.File.FindLocation(request.TargetId)?.Name ?? "مكان غير محدد";
            }

            return _context.File.FindCharacter(request.TargetId)?.Name ?? "شخص غير محدد";
        }

        private void CarryOut(WarrantRequest request)
        {
            Character person = request.TargetId == null ? null : _context.File.FindCharacter(request.TargetId);
            switch (request.Kind)
            {
                case WarrantKind.BiometricSample:
                    _laboratory.AddReference(person);
                    break;
                case WarrantKind.SearchResidence:
                    Unlock(_context.File.FindLocation(person.ResidenceId));
                    break;
                case WarrantKind.SearchStorage:
                    Unlock(_context.File.FindLocation(request.TargetId));
                    break;
                case WarrantKind.Arrest:
                    Arrest(person);
                    break;
                default:
                    OrderRecords(request, person);
                    break;
            }
        }

        private void Unlock(Location location)
        {
            if (_context.State.UnlockedLocations.Add(location.Id))
            {
                _context.Raise(InvestigationEventKind.LocationUnlocked, "صدرت مذكرة تفتيش", location.Name + "، " + location.Address + ".", location.Id);
            }
        }

        private void Arrest(Character person)
        {
            MindState mind = _context.MindOf(person.Id);
            GameTime now = _context.State.Now;
            mind.InCustody = true;
            mind.UnavailableUntil = now;
            mind.CustodyEndsAt = now.AddHours(CustodyHours);
            mind.Stress = Math.Min(100, mind.Stress + 18);
            _context.State.Incidents.Add(new ScheduledIncident
            {
                Kind = CaseClock.IncidentCustodyWarning, CharacterId = person.Id, At = now.AddHours(CustodyHours - 6)
            });
            _context.State.Incidents.Add(new ScheduledIncident
            {
                Kind = CaseClock.IncidentCustodyEnd, CharacterId = person.Id, At = mind.CustodyEndsAt
            });

            // Samples are part of the arrest procedure.
            _laboratory.AddReference(person);
        }

        private void OrderRecords(WarrantRequest request, Character person)
        {
            InvestigationState state = _context.State;
            List<EvidenceItem> records = _context.File.Evidence
                .Where(e => e.DeliveredBy == request.Kind
                            && e.DeliveryTargetId == request.TargetId
                            && (e.RequiredStatementId == null || state.HeardStatements.Contains(e.RequiredStatementId))
                            && !_context.IsDiscovered(e.Id)
                            && state.Deliveries.All(d => d.EvidenceId != e.Id))
                .ToList();
            foreach (EvidenceItem record in records)
            {
                state.Deliveries.Add(new PendingDelivery { EvidenceId = record.Id, ArrivesAt = state.Now.AddHours(record.DeliveryHours) });
            }

            if (records.Count == 0)
            {
                state.Deliveries.Add(new PendingDelivery
                {
                    Title = Labels.Of(request.Kind) + (person == null ? string.Empty : "، " + person.Name),
                    Note = "نُفذ الإجراء كاملاً ولم يُعثر على ما يفيد التحقيق.",
                    ArrivesAt = state.Now.AddHours(request.Kind == WarrantKind.Wiretap ? 14 : 3)
                });
            }
        }
    }
}
