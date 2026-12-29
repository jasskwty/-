using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// Time inside the case. Laboratory work, records, custody and the deadline all run on it, and everything that
    /// falls due is handled in the order it happens.
    /// </summary>
    public sealed class CaseClock
    {
        internal const string IncidentDestruction = "destruction";
        internal const string IncidentCustodyWarning = "custody-warning";
        internal const string IncidentCustodyEnd = "custody-end";
        internal const string IncidentDeadlineWarning = "deadline-warning";

        private readonly CaseContext _context;
        private readonly CaseCalendar _calendar;
        private readonly Laboratory _laboratory;

        internal CaseClock(CaseContext context, Laboratory laboratory)
        {
            _context = context;
            _laboratory = laboratory;
            _calendar = new CaseCalendar(context.File.CrimeDate);
        }

        /// <summary>Raised once when the deadline passes without an indictment.</summary>
        internal event Action DeadlinePassed;

        public GameTime Now => _context.State.Now;

        public GameTime Deadline => _context.State.Deadline;

        public CaseCalendar Calendar => _calendar;

        public string ClockText => CaseCalendar.Clock(Now);

        public string DateText => _calendar.Date(Now);

        public int MinutesLeft => Math.Max(0, Deadline - Now);

        /// <summary>0 at midnight, 0.5 at noon. Drives the sun and the lamps.</summary>
        public float DayFraction => (float)(((Now.Minutes % 1440) + 1440) % 1440) / 1440f;

        public string TimeLeftText => CaseCalendar.Duration(MinutesLeft / 60 * 60);

        /// <summary>Lets time pass. Whatever falls due on the way happens at its own moment.</summary>
        public void Advance(int minutes)
        {
            if (minutes < 0)
            {
                throw new ArgumentOutOfRangeException(nameof(minutes));
            }

            InvestigationState state = _context.State;
            GameTime target = state.Now.AddMinutes(minutes);
            while (!_context.IsClosed)
            {
                GameTime? due = NextDue();
                if (due == null || due.Value > target)
                {
                    break;
                }

                if (due.Value > state.Now)
                {
                    state.Now = due.Value;
                }

                HandleDue();
            }

            if (!_context.IsClosed && target > state.Now)
            {
                state.Now = target;
            }
        }

        /// <summary>When the next result, record or limit is due. Null when nothing is pending.</summary>
        public GameTime? NextDue()
        {
            InvestigationState state = _context.State;
            IEnumerable<GameTime> times = state.LabJobs.Select(j => j.ReadyAt)
                .Concat(state.Deliveries.Select(d => d.ArrivesAt))
                .Concat(state.Incidents.Select(i => i.At))
                .Concat(PendingArrivals().Select(e => e.ArrivesAt.Value))
                .Concat(new[] { state.Deadline });
            GameTime? earliest = null;
            foreach (GameTime time in times)
            {
                if (earliest == null || time < earliest.Value)
                {
                    earliest = time;
                }
            }

            return earliest;
        }

        /// <summary>Waits for the next result or record, but never longer than eight hours at a time.</summary>
        public int WaitForNext()
        {
            GameTime? due = NextDue();
            int minutes = due == null ? 60 : Math.Max(1, Math.Min(480, due.Value - Now));
            Advance(minutes);
            return minutes;
        }

        private IEnumerable<EvidenceItem> PendingArrivals()
        {
            return _context.File.Evidence.Where(e => e.ArrivesAt != null && !_context.IsDiscovered(e.Id));
        }

        private void HandleDue()
        {
            InvestigationState state = _context.State;
            GameTime now = state.Now;
            foreach (LabJob job in state.LabJobs.Where(j => j.ReadyAt <= now).OrderBy(j => j.ReadyAt.Minutes).ToList())
            {
                state.LabJobs.Remove(job);
                _laboratory.Complete(job);
            }

            foreach (PendingDelivery delivery in state.Deliveries.Where(d => d.ArrivesAt <= now).ToList())
            {
                state.Deliveries.Remove(delivery);
                if (delivery.EvidenceId == null)
                {
                    _context.Log(delivery.Title + ": " + delivery.Note);
                    _context.Raise(InvestigationEventKind.RecordDelivered, delivery.Title, delivery.Note);
                }
                else
                {
                    Receive(_context.File.FindEvidence(delivery.EvidenceId));
                }
            }

            foreach (EvidenceItem item in PendingArrivals().Where(e => e.ArrivesAt.Value <= now).ToList())
            {
                Receive(item);
            }

            foreach (ScheduledIncident incident in state.Incidents.Where(i => i.At <= now).ToList())
            {
                state.Incidents.Remove(incident);
                Handle(incident);
            }

            if (now >= state.Deadline && !_context.IsClosed)
            {
                DeadlinePassed?.Invoke();
            }
        }

        private void Receive(EvidenceItem item)
        {
            EvidenceProgress progress = _context.ProgressOf(item.Id);
            progress.Discovered = true;
            progress.DiscoveredAt = Now;
            progress.Examined = true;
            progress.Collected = true;
            progress.CollectedAt = Now;
            progress.SealNumber = _context.NextSerial("و");
            _context.KnowledgeChanged();
            _context.Log("ورد إلى الملف: " + item.Name + ".");
            InvestigationEventKind kind = item.Nature == EvidenceNature.Testimony
                ? InvestigationEventKind.WitnessUpdate
                : InvestigationEventKind.RecordDelivered;
            _context.Raise(kind, item.Name, item.Description, item.Id);
        }

        private void Handle(ScheduledIncident incident)
        {
            Character person = incident.CharacterId == null ? null : _context.File.FindCharacter(incident.CharacterId);
            switch (incident.Kind)
            {
                case IncidentDestruction:
                    DestroyLooseEvidence(person);
                    break;
                case IncidentCustodyWarning:
                    if (_context.MindOf(person.Id).InCustody)
                    {
                        _context.Raise(InvestigationEventKind.CustodyExpiring, "مدة الحجز توشك أن تنتهي",
                            $"تبقّت ست ساعات على انتهاء حجز {person.Name}. وجّه الاتهام أو أخلِ السبيل.", person.Id);
                    }

                    break;
                case IncidentCustodyEnd:
                    EndCustody(person);
                    break;
                case IncidentDeadlineWarning:
                    _context.Raise(InvestigationEventKind.DeadlineNear, "المهلة تقترب",
                        "تبقّت اثنتا عشرة ساعة على موعد تسليم الملف إلى النيابة.", null);
                    break;
                default:
                    throw new InvalidOperationException("Unknown incident " + incident.Kind + ".");
            }
        }

        private void EndCustody(Character person)
        {
            MindState mind = _context.MindOf(person.Id);
            if (!mind.InCustody)
            {
                return;
            }

            mind.InCustody = false;
            _context.Log($"انتهت مدة حجز {person.Name} دون توجيه اتهام.");
            _context.Raise(InvestigationEventKind.CustodyExpired, "انتهت مدة الحجز",
                $"أُخلي سبيل {person.Name} لانتهاء المدة القانونية.", person.Id);
        }

        /// <summary>A culprit who knows they are suspected and is still free gets rid of what is easy to get rid of.</summary>
        private void DestroyLooseEvidence(Character person)
        {
            if (_context.MindOf(person.Id).InCustody)
            {
                return;
            }

            bool any = false;
            foreach (EvidenceItem item in _context.File.Evidence.Where(e => e.IsVolatile && e.LocationId == person.ResidenceId))
            {
                EvidenceProgress progress = _context.ProgressOf(item.Id);
                if (!progress.Collected && !progress.Destroyed)
                {
                    progress.Destroyed = true;
                    any = true;
                }
            }

            if (any)
            {
                _context.KnowledgeChanged();
                _context.Log($"رصدت المتابعة حركة غير معتادة قرب مسكن {person.Name}.");
                _context.Raise(InvestigationEventKind.EvidenceDestroyed, "حركة غير معتادة",
                    $"{person.G("شوهد", "شوهدت")} {person.Name} {person.G("يحرق", "تحرق")} أوراقاً خلف {person.G("مسكنه", "مسكنها")}. ربما فات شيء لن يعود.", person.Id);
            }
        }
    }
}
