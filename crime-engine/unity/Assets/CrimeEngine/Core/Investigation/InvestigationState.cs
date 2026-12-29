using System.Collections.Generic;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>Everything the player has done and learned. This is the part of a save that changes during play.</summary>
    internal sealed class InvestigationState
    {
        public GameTime Now { get; set; }

        public GameTime Deadline { get; set; }

        public string CurrentLocationId { get; set; }

        public Dictionary<string, EvidenceProgress> Evidence { get; set; } = new Dictionary<string, EvidenceProgress>();

        public List<LabJob> LabJobs { get; set; } = new List<LabJob>();

        public List<LabReport> Reports { get; set; } = new List<LabReport>();

        public HashSet<string> ReferenceSamples { get; set; } = new HashSet<string>();

        public Dictionary<string, MindState> Minds { get; set; } = new Dictionary<string, MindState>();

        public HashSet<string> HeardStatements { get; set; } = new HashSet<string>();

        public HashSet<string> BrokenStatements { get; set; } = new HashSet<string>();

        public List<WarrantDecision> Warrants { get; set; } = new List<WarrantDecision>();

        /// <summary>Kind, target and attachments of refused requests, so the same one is not reviewed twice.</summary>
        public HashSet<string> RefusedRequests { get; set; } = new HashSet<string>();

        public List<PendingDelivery> Deliveries { get; set; } = new List<PendingDelivery>();

        public HashSet<string> UnlockedLocations { get; set; } = new HashSet<string>();

        public List<BoardLink> BoardLinks { get; set; } = new List<BoardLink>();

        public Dictionary<string, BoardPin> BoardPins { get; set; } = new Dictionary<string, BoardPin>();

        public List<JournalEntry> Journal { get; set; } = new List<JournalEntry>();

        public List<ScheduledIncident> Incidents { get; set; } = new List<ScheduledIncident>();

        public VerdictReport Verdict { get; set; }

        /// <summary>Procedural mistakes. They cost points and weaken what is presented in court.</summary>
        public int ProceduralViolations { get; set; }

        public int WrongAccusations { get; set; }

        /// <summary>The culprit has noticed the suspicion once and reacted to it.</summary>
        public bool CulpritWarned { get; set; }

        public int NextSerial { get; set; } = 1;
    }

    internal sealed class EvidenceProgress
    {
        public bool Discovered { get; set; }

        public GameTime DiscoveredAt { get; set; }

        public bool Photographed { get; set; }

        /// <summary>The detective has looked at it closely, so its visible facts are known.</summary>
        public bool Examined { get; set; }

        public bool Collected { get; set; }

        public GameTime CollectedAt { get; set; }

        public string SealNumber { get; set; }

        /// <summary>1 when handled by the book. Lower values weaken it in front of the prosecutor and the court.</summary>
        public double Admissibility { get; set; } = 1.0;

        public bool Destroyed { get; set; }

        public HashSet<LabTestKind> CompletedTests { get; set; } = new HashSet<LabTestKind>();

        /// <summary>Tests whose comparison sample has been matched, so their facts are known.</summary>
        public HashSet<LabTestKind> ResolvedTests { get; set; } = new HashSet<LabTestKind>();
    }

    internal sealed class LabJob
    {
        public string Id { get; set; }

        public string EvidenceId { get; set; }

        public LabTestKind Test { get; set; }

        public GameTime SubmittedAt { get; set; }

        public GameTime ReadyAt { get; set; }

        /// <summary>True for the short follow-up that runs when a missing reference sample arrives.</summary>
        public bool IsComparison { get; set; }
    }

    internal sealed class PendingDelivery
    {
        /// <summary>Null when the search came back empty. Then <see cref="Note"/> says so.</summary>
        public string EvidenceId { get; set; }

        public string Title { get; set; }

        public string Note { get; set; }

        public GameTime ArrivesAt { get; set; }
    }

    internal sealed class ScheduledIncident
    {
        public string Kind { get; set; }

        public string CharacterId { get; set; }

        public GameTime At { get; set; }
    }

    internal sealed class MindState
    {
        /// <summary>0..100. High stress makes tells visible.</summary>
        public double Stress { get; set; }

        /// <summary>0..100. When it runs out the person stops defending the story.</summary>
        public double Composure { get; set; } = 100;

        /// <summary>0..100. Opens voluntary details and consent.</summary>
        public double Trust { get; set; } = 45;

        /// <summary>0..100. At the top the person ends the interview.</summary>
        public double Hostility { get; set; }

        public bool RightsRead { get; set; }

        public bool LawyerPresent { get; set; }

        public bool Confessed { get; set; }

        /// <summary>False when the confession came before the rights were read. A court gives it half the weight.</summary>
        public bool ConfessionAdmissible { get; set; } = true;

        public bool RefusedSamples { get; set; }

        public bool InCustody { get; set; }

        public GameTime CustodyEndsAt { get; set; }

        public int Interviews { get; set; }

        public int UnfoundedAccusations { get; set; }

        public int SilencesUsed { get; set; }

        /// <summary>Until this moment the person will not talk again.</summary>
        public GameTime UnavailableUntil { get; set; } = new GameTime(int.MinValue / 2);

        public HashSet<FactKind> PresentedPillars { get; set; } = new HashSet<FactKind>();

        public HashSet<string> TrustedDetails { get; set; } = new HashSet<string>();
    }
}
