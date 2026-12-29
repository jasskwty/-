using System.Collections.Generic;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>A finished laboratory document, worded for the case file.</summary>
    public sealed class LabReport
    {
        public string Id { get; set; }

        public string ReportNumber { get; set; }

        public string EvidenceId { get; set; }

        public string EvidenceName { get; set; }

        public LabTestKind Test { get; set; }

        public string Title { get; set; }

        public GameTime IssuedAt { get; set; }

        /// <summary>Full formal text of the report.</summary>
        public string Body { get; set; }

        public string Conclusion { get; set; }

        /// <summary>The lab found something but still needs a person's sample to put a name on it.</summary>
        public bool AwaitsReference { get; set; }
    }

    public sealed class WarrantRequest
    {
        public WarrantKind Kind { get; set; }

        /// <summary>A character id, or a location id for storage searches. Ignored for street cameras.</summary>
        public string TargetId { get; set; }

        public List<string> EvidenceIds { get; set; } = new List<string>();

        public List<string> StatementIds { get; set; } = new List<string>();

        /// <summary>The detective's own words. Read by the prosecutor, but never a substitute for evidence.</summary>
        /// <summary>The detective's own reasoning. Optional.</summary>
        public string Rationale { get; set; }

        /// <summary>The prosecutor's opinion of the reasoning, when a language model has read it.</summary>
        public ArgumentReview Review { get; set; }
    }

    public sealed class WarrantDecision
    {
        public string Id { get; set; }

        public string Number { get; set; }

        public WarrantKind Kind { get; set; }

        public string TargetId { get; set; }

        public string TargetName { get; set; }

        public bool Approved { get; set; }

        /// <summary>0..100, how convincing the file was.</summary>
        public int Score { get; set; }

        public int Threshold { get; set; }

        public GameTime DecidedAt { get; set; }

        /// <summary>One entry per reason, in the prosecutor's words.</summary>
        public List<string> Reasons { get; set; } = new List<string>();

        public string Letter { get; set; }
    }

    public enum BoardNodeKind
    {
        Evidence,
        Person,
        Statement,
        Location
    }

    public enum BoardLinkResult
    {
        /// <summary>The string stays on the board as the detective's own theory.</summary>
        Hypothesis,
        Contradiction,
        Corroboration,
        Connection,
        Conflict
    }

    public sealed class BoardLink
    {
        public string From { get; set; }

        public string To { get; set; }

        public BoardLinkResult Result { get; set; }

        public string Explanation { get; set; }
    }

    public sealed class BoardPin
    {
        /// <summary>0..1 across the board.</summary>
        public float X { get; set; }

        /// <summary>0..1 from bottom to top.</summary>
        public float Y { get; set; }
    }

    public sealed class JournalEntry
    {
        public GameTime At { get; set; }

        public string Text { get; set; }
    }

    public enum VerdictOutcome
    {
        FullConviction,
        PartialConviction,
        Acquittal,
        WrongPerson,
        Expired
    }

    public sealed class Indictment
    {
        public List<string> AccusedIds { get; set; } = new List<string>();

        public MotiveKind Motive { get; set; }

        public MethodKind Method { get; set; }

        public List<string> EvidenceIds { get; set; } = new List<string>();
    }

    public sealed class AccusedVerdict
    {
        public string CharacterId { get; set; }

        public string Name { get; set; }

        public bool Convicted { get; set; }

        public bool IsActuallyGuilty { get; set; }

        public int PresenceStrength { get; set; }

        public int MeansStrength { get; set; }

        public int MotiveStrength { get; set; }

        public string Reasoning { get; set; }
    }

    public sealed class VerdictReport
    {
        public VerdictOutcome Outcome { get; set; }

        public string Headline { get; set; }

        public string JudgmentText { get; set; }

        public List<AccusedVerdict> Accused { get; set; } = new List<AccusedVerdict>();

        public bool MotiveCorrect { get; set; }

        public bool MethodCorrect { get; set; }

        public int Score { get; set; }

        public string Rank { get; set; }

        public List<string> ScoreLines { get; set; } = new List<string>();

        /// <summary>What really happened. Only filled once the case is closed.</summary>
        public string Reconstruction { get; set; }

        public List<ReconstructionStep> Timeline { get; set; } = new List<ReconstructionStep>();
    }

    public sealed class ReconstructionStep
    {
        public string Clock { get; set; }

        public string Text { get; set; }
    }
}
