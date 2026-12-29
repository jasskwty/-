using System;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// What the investigation desks share: the sealed case, the player's progress and the channel that reports
    /// changes. It stays internal, so the desks are the only way in.
    /// </summary>
    internal sealed class CaseContext
    {
        private FactLedger _ledger;

        public CaseContext(CaseFile file, InvestigationState state)
        {
            File = file ?? throw new ArgumentNullException(nameof(file));
            State = state ?? throw new ArgumentNullException(nameof(state));
        }

        public event Action<InvestigationEvent> EventRaised;

        /// <summary>A new item or reference sample reached the laboratory, so open comparisons can be tried again.</summary>
        public event Action MaterialReceived;

        public CaseFile File { get; }

        public InvestigationState State { get; }

        public bool IsClosed => State.Verdict != null;

        /// <summary>Everything the detective has established so far.</summary>
        public FactLedger Ledger => _ledger ??= FactLedger.Build(File, State);

        /// <summary>Must be called after any change that can add or weaken a fact.</summary>
        public void KnowledgeChanged()
        {
            _ledger = null;
        }

        public void Raise(InvestigationEventKind kind, string title, string text, string subjectId = null)
        {
            EventRaised?.Invoke(new InvestigationEvent(kind, State.Now, title, text, subjectId));
        }

        public void ReceiveMaterial()
        {
            MaterialReceived?.Invoke();
        }

        public void Log(string text)
        {
            State.Journal.Add(new JournalEntry { At = State.Now, Text = text });
        }

        public string NextSerial(string prefix)
        {
            string serial = prefix + "-" + State.NextSerial.ToString("0000");
            State.NextSerial++;
            return serial;
        }

        /// <summary>
        /// Chance that depends only on the case and the step reached, so reloading a save cannot be used to try again.
        /// </summary>
        public DeterministicRandom Random(string label)
        {
            var random = new DeterministicRandom(File.Seed ^ ((ulong)State.NextSerial << 32));
            return random.Fork(label + "/" + State.Now.Minutes);
        }

        public MindState MindOf(string characterId)
        {
            if (!State.Minds.TryGetValue(characterId, out MindState mind))
            {
                mind = new MindState();
                State.Minds.Add(characterId, mind);
            }

            return mind;
        }

        public EvidenceProgress ProgressOf(string evidenceId)
        {
            if (!State.Evidence.TryGetValue(evidenceId, out EvidenceProgress progress))
            {
                progress = new EvidenceProgress();
                State.Evidence.Add(evidenceId, progress);
            }

            return progress;
        }

        public bool IsDiscovered(string evidenceId)
        {
            return State.Evidence.TryGetValue(evidenceId, out EvidenceProgress progress) && progress.Discovered;
        }

        public void RequireOpenCase()
        {
            if (IsClosed)
            {
                throw new InvalidOperationException("The case is closed.");
            }
        }
    }
}
