using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Security;

namespace CrimeEngine.Core.Investigation
{
    /// <summary>
    /// One running case. Every system of the game talks to the case through the desks below, and none of them can say
    /// more than the detective has found out.
    /// </summary>
    public sealed class InvestigationSession
    {
        private readonly CaseContext _context;

        internal InvestigationSession(CaseFile file, InvestigationState state)
        {
            _context = new CaseContext(file, state);
            Lab = new Laboratory(_context);
            Clock = new CaseClock(_context, Lab);
            Scene = new SceneDesk(_context, Clock);
            Prosecutor = new ProsecutorOffice(_context, Clock, Lab);
            Interrogation = new InterrogationRoom(_context, Clock, Scene);
            People = new PeopleDesk(_context);
            Board = new EvidenceBoard(_context);
            Court = new Court(_context);
            Advisor = new CaseAdvisor(_context, Scene, Lab, Prosecutor);
            Clock.DeadlinePassed += Court.Expire;
            _context.EventRaised += e => EventRaised?.Invoke(e);
            Dossier = CreateDossier(file);
        }

        /// <summary>Something changed in the case. Raised in the order things happen.</summary>
        public event Action<InvestigationEvent> EventRaised;

        /// <summary>What the detective is handed at the start.</summary>
        public CaseDossier Dossier { get; }

        public CaseClock Clock { get; }

        public SceneDesk Scene { get; }

        public Laboratory Lab { get; }

        public ProsecutorOffice Prosecutor { get; }

        public InterrogationRoom Interrogation { get; }

        public PeopleDesk People { get; }

        public EvidenceBoard Board { get; }

        public Court Court { get; }

        public CaseAdvisor Advisor { get; }

        public IReadOnlyList<JournalEntry> Journal => _context.State.Journal;

        public bool IsClosed => _context.IsClosed;

        public int Difficulty => _context.File.Difficulty;

        internal CaseContext Context => _context;

        /// <summary>Generates a new case and opens it.</summary>
        /// <param name="seed">The same seed always gives the same case.</param>
        /// <param name="difficulty">1 to 3.</param>
        /// <param name="category">Null to let the generator choose.</param>
        public static InvestigationSession Begin(ulong seed, int difficulty, CrimeCategory? category = null)
        {
            return Open(CaseGenerator.Generate(seed, difficulty, category));
        }

        public static InvestigationSession Load(byte[] save, CaseVault vault)
        {
            SavedInvestigation saved = SaveCodec.Read(save, vault);
            return new InvestigationSession(saved.File, saved.State);
        }

        public byte[] Save(CaseVault vault)
        {
            return SaveCodec.Write(_context.File, _context.State, vault);
        }

        /// <summary>Starts the clock on a finished case file.</summary>
        internal static InvestigationSession Open(CaseFile file)
        {
            var state = new InvestigationState
            {
                Now = file.InvestigationStart,
                Deadline = file.InvestigationStart.AddHours(DeadlineHours(file.Difficulty)),
                CurrentLocationId = KnownPlaces.Headquarters
            };
            foreach (Character person in file.Characters.Where(c => c.HasSamplesOnFile))
            {
                state.ReferenceSamples.Add(person.Id);
            }

            state.Incidents.Add(new ScheduledIncident { Kind = CaseClock.IncidentDeadlineWarning, At = state.Deadline.AddHours(-12) });
            state.Journal.Add(new JournalEntry { At = state.Now, Text = "استلام ملف القضية." });
            return new InvestigationSession(file, state);
        }

        internal static int DeadlineHours(int difficulty)
        {
            return difficulty <= 1 ? 144 : difficulty == 2 ? 120 : 96;
        }

        private static CaseDossier CreateDossier(CaseFile file)
        {
            return new CaseDossier
            {
                CaseNumber = file.CaseNumber,
                Title = file.Title,
                Category = file.Category,
                CategoryLabel = Labels.Of(file.Category),
                City = file.City,
                SubjectName = file.Subject.Name,
                SubjectKind = file.Subject.Kind,
                SubjectSummary = file.Subject.Summary,
                ReporterId = file.Truth.ReporterId,
                EmergencyCallTranscript = file.EmergencyCallTranscript,
                FirstResponderReport = file.FirstResponderReport,
                Briefing = file.Briefing,
                ReportedAt = file.ReportedAt,
                InvestigationStart = file.InvestigationStart,
                CrimeSceneId = file.CrimeScene.Id,
                Weather = file.Weather,
                IsRaining = file.IsRaining,
                People = file.Characters.Select(c => PeopleDesk.View(file, c)).ToList()
            };
        }
    }
}
