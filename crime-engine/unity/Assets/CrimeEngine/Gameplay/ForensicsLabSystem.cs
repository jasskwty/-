using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Audio;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using UnityEngine;

namespace CrimeEngine.Gameplay
{
    /// <summary>
    /// The counter of the laboratory: it takes samples in, lets the hours pass and keeps track of the reports nobody has
    /// read yet.
    /// </summary>
    public sealed class ForensicsLabSystem : MonoBehaviour
    {
        private readonly HashSet<string> _unread = new HashSet<string>();
        private InvestigationSession _session;
        private SoundPlayer _sound;

        /// <summary>Something in the laboratory changed: a job, a report or a reference sample.</summary>
        public event Action Changed;

        public int UnreadCount => _unread.Count;

        public void Initialize(SoundPlayer sound)
        {
            _sound = sound;
        }

        public void Attach(InvestigationSession session)
        {
            if (_session != null)
            {
                _session.EventRaised -= OnEvent;
            }

            _session = session;
            _unread.Clear();
            if (session != null)
            {
                session.EventRaised += OnEvent;
            }

            Changed?.Invoke();
        }

        public bool IsUnread(string reportId)
        {
            return _unread.Contains(reportId);
        }

        public void MarkRead(string reportId)
        {
            if (_unread.Remove(reportId))
            {
                _sound.Play(SoundId.PaperTurn, 0.6f);
                Changed?.Invoke();
            }
        }

        /// <summary>Hands an item over for one test.</summary>
        public ActionResult Submit(string evidenceId, LabTestKind test)
        {
            ActionResult result = _session.Lab.Submit(evidenceId, test);
            _sound.Play(result.Success ? SoundId.BagSeal : SoundId.UiError);
            Changed?.Invoke();
            return result;
        }

        /// <summary>Asks a person for fingerprints and a swab without a warrant.</summary>
        public ActionResult RequestSample(string characterId)
        {
            ActionResult result = _session.Lab.RequestVoluntarySample(characterId);
            _sound.Play(result.Success ? SoundId.PaperTurn : SoundId.UiError);
            Changed?.Invoke();
            return result;
        }

        /// <summary>Lets time pass until something arrives. Returns the minutes that went by.</summary>
        public int WaitForNext()
        {
            int minutes = _session.Clock.WaitForNext();
            Changed?.Invoke();
            return minutes;
        }

        private void OnEvent(InvestigationEvent raised)
        {
            if (raised.Kind != InvestigationEventKind.LabReportReady)
            {
                return;
            }

            LabReport report = _session.Lab.Reports.FirstOrDefault(r => r.EvidenceId == raised.SubjectId);
            if (report != null)
            {
                _unread.Add(report.Id);
            }

            Changed?.Invoke();
        }

        private void OnDestroy()
        {
            Attach(null);
        }
    }
}
