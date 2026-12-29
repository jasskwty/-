using CrimeEngine.Core.Common;

namespace CrimeEngine.Core.Investigation
{
    public enum InvestigationEventKind
    {
        EvidenceDiscovered,
        EvidenceCollected,
        LabReportReady,
        RecordDelivered,
        WarrantDecided,
        LocationUnlocked,
        LocationRevealed,
        ContradictionFound,
        StatementRevised,
        SuspectConfessed,
        LawyerRequested,
        CustodyExpiring,
        CustodyExpired,
        EvidenceDestroyed,
        WitnessUpdate,
        DeadlineNear,
        CaseClosed
    }

    /// <summary>Something the player should be told about. Texts are ready to show.</summary>
    public sealed class InvestigationEvent
    {
        public InvestigationEvent(InvestigationEventKind kind, GameTime at, string title, string text, string subjectId)
        {
            Kind = kind;
            At = at;
            Title = title;
            Text = text;
            SubjectId = subjectId;
        }

        public InvestigationEventKind Kind { get; }

        public GameTime At { get; }

        public string Title { get; }

        public string Text { get; }

        public string SubjectId { get; }
    }
}
