using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Investigation
{
    public enum LabTestState
    {
        Available,
        Running,
        AwaitingReference,
        Done
    }

    public sealed class LabTestOption
    {
        public LabTestKind Test { get; set; }

        public string Name { get; set; }

        public double Hours { get; set; }

        public LabTestState State { get; set; }

        /// <summary>When a running test will be ready.</summary>
        public GameTime ReadyAt { get; set; }
    }

    public sealed class LabJobView
    {
        public string EvidenceId { get; set; }

        public string EvidenceName { get; set; }

        public LabTestKind Test { get; set; }

        public string TestName { get; set; }

        public GameTime SubmittedAt { get; set; }

        public GameTime ReadyAt { get; set; }

        /// <summary>0..1.</summary>
        public float Progress { get; set; }

        public bool IsComparison { get; set; }
    }

    /// <summary>Queues tests, waits for them, and keeps unmatched samples until there is something to compare them with.</summary>
    public sealed class Laboratory
    {
        private readonly CaseContext _context;

        internal Laboratory(CaseContext context)
        {
            _context = context;
            _context.MaterialReceived += ResumeComparisons;
        }

        public IReadOnlyList<LabReport> Reports => _context.State.Reports;

        public IReadOnlyList<LabJobView> Jobs => _context.State.LabJobs
            .OrderBy(j => j.ReadyAt.Minutes)
            .Select(j =>
            {
                int total = Math.Max(1, j.ReadyAt - j.SubmittedAt);
                return new LabJobView
                {
                    EvidenceId = j.EvidenceId,
                    EvidenceName = _context.File.FindEvidence(j.EvidenceId).Name,
                    Test = j.Test,
                    TestName = Labels.Of(j.Test),
                    SubmittedAt = j.SubmittedAt,
                    ReadyAt = j.ReadyAt,
                    Progress = Math.Max(0f, Math.Min(1f, (_context.State.Now - j.SubmittedAt) / (float)total)),
                    IsComparison = j.IsComparison
                };
            })
            .ToList();

        /// <summary>Items that can be sent in: found, sealed and not a record.</summary>
        public IReadOnlyList<string> TestableEvidence => _context.File.Evidence
            .Where(e => !e.IsDelivered && _context.State.Evidence.TryGetValue(e.Id, out EvidenceProgress p) && p.Collected && !p.Destroyed)
            .Select(e => e.Id)
            .ToList();

        public IReadOnlyList<LabTestOption> OptionsFor(string evidenceId)
        {
            EvidenceItem item = RequireEvidence(evidenceId);
            if (item.IsDelivered)
            {
                return Array.Empty<LabTestOption>();
            }

            return LabCatalog.TestsFor(item.ModelId)
                .Select(t => DescribeOption(item, t))
                .ToList();
        }

        public ActionResult Submit(string evidenceId, LabTestKind test)
        {
            _context.RequireOpenCase();
            EvidenceItem item = RequireEvidence(evidenceId);
            if (item.IsDelivered)
            {
                return ActionResult.Refused("السجلات الرسمية لا تُفحص في المختبر.");
            }

            if (!_context.State.Evidence.TryGetValue(evidenceId, out EvidenceProgress progress) || !progress.Collected)
            {
                return ActionResult.Refused("المختبر لا يستلم إلا دليلاً محرّزاً.");
            }

            LabTestOption option = OptionsFor(evidenceId).FirstOrDefault(o => o.Test == test);
            if (option == null)
            {
                return ActionResult.Refused("هذا الفحص لا يناسب هذا الدليل.");
            }

            if (option.State != LabTestState.Available)
            {
                return ActionResult.Refused(option.State == LabTestState.Running ? "الفحص جارٍ بالفعل." : "صدر تقرير هذا الفحص.");
            }

            LabJob job = Enqueue(evidenceId, test, option.Hours, false);
            string wait = CaseCalendar.DurationAfterPreposition(job.ReadyAt - job.SubmittedAt);
            _context.Log($"إلى المختبر: {Labels.Of(test)}، {item.Name}.");
            return ActionResult.Done("استلم المختبر العينة. النتيجة بعد " + wait + ".");
        }

        /// <summary>True when the laboratory already holds this person's fingerprints and DNA.</summary>
        public bool HasReference(string characterId)
        {
            return _context.State.ReferenceSamples.Contains(characterId);
        }

        /// <summary>Asks for samples without a warrant. Saying no is a right, not a confession.</summary>
        public ActionResult RequestVoluntarySample(string characterId)
        {
            _context.RequireOpenCase();
            Character person = _context.File.FindCharacter(characterId) ?? throw new ArgumentException("Unknown person " + characterId + ".");
            if (HasReference(characterId))
            {
                return ActionResult.Done("عينات " + person.Name + " محفوظة لدى المختبر.");
            }

            MindState mind = _context.MindOf(characterId);
            if (mind.LawyerPresent)
            {
                return ActionResult.Refused($"نصح المحامي {person.Name} بعدم تقديم أي عينة. تلزم مذكرة من النيابة.");
            }

            bool agrees = person.ConsentsToSamples || (!person.IsCulprit && mind.Trust >= 70);
            if (!agrees)
            {
                mind.RefusedSamples = true;
                _context.Log(person.Name + ": رفض تقديم عينات طوعاً.");
                return ActionResult.Refused($"{person.G("رفض", "رفضت")} {person.Name} تقديم العينات. هذا حق قانوني، والبديل مذكرة من النيابة.");
            }

            AddReference(person);
            return ActionResult.Done($"{person.G("وافق", "وافقت")} {person.Name}. أُخذت البصمات ومسحة الحمض النووي.");
        }

        internal void AddReference(Character person)
        {
            if (_context.State.ReferenceSamples.Add(person.Id))
            {
                _context.Log("عينات مرجعية جديدة: " + person.Name + ".");
                _context.ReceiveMaterial();
            }
        }

        /// <summary>Issues the report of a job that is due.</summary>
        internal void Complete(LabJob job)
        {
            EvidenceItem item = _context.File.FindEvidence(job.EvidenceId);
            EvidenceProgress progress = _context.State.Evidence[job.EvidenceId];
            LabProcedure procedure = item.Procedures.FirstOrDefault(p => p.Kind == job.Test);
            progress.CompletedTests.Add(job.Test);

            string findings;
            string conclusion;
            bool awaits = false;
            if (procedure == null)
            {
                findings = LabCatalog.NothingFound(job.Test);
                conclusion = "لا نتيجة ذات قيمة للتحقيق.";
            }
            else if (LabRules.CanResolve(procedure, _context.State))
            {
                progress.ResolvedTests.Add(job.Test);
                findings = procedure.Findings;
                conclusion = procedure.Conclusion;
            }
            else
            {
                awaits = true;
                findings = procedure.Findings;
                conclusion = procedure.UnmatchedConclusion;
            }

            _context.KnowledgeChanged();
            string number = _context.NextSerial("م");
            var report = new LabReport
            {
                Id = "LAB-" + number,
                ReportNumber = number,
                EvidenceId = item.Id,
                EvidenceName = item.Name,
                Test = job.Test,
                Title = LabReportWriter.Title(job.Test),
                IssuedAt = _context.State.Now,
                Conclusion = conclusion,
                AwaitsReference = awaits,
                Body = LabReportWriter.Write(_context, item, job, number, findings, conclusion, awaits)
            };
            _context.State.Reports.RemoveAll(r => r.EvidenceId == item.Id && r.Test == job.Test && r.AwaitsReference);
            _context.State.Reports.Insert(0, report);
            _context.Log($"{report.Title}، {item.Name}: {conclusion}");
            _context.Raise(InvestigationEventKind.LabReportReady, report.Title, item.Name + ": " + conclusion, item.Id);
        }

        private LabJob Enqueue(string evidenceId, LabTestKind test, double hours, bool comparison)
        {
            GameTime now = _context.State.Now;
            var job = new LabJob
            {
                Id = _context.NextSerial("J"),
                EvidenceId = evidenceId,
                Test = test,
                SubmittedAt = now,
                ReadyAt = LabRules.ReadyAt(now, hours, comparison ? 0 : _context.State.LabJobs.Count),
                IsComparison = comparison
            };
            _context.State.LabJobs.Add(job);
            return job;
        }

        private void ResumeComparisons()
        {
            foreach (EvidenceItem item in _context.File.Evidence)
            {
                if (!_context.State.Evidence.TryGetValue(item.Id, out EvidenceProgress progress))
                {
                    continue;
                }

                foreach (LabProcedure procedure in item.Procedures)
                {
                    bool waiting = progress.CompletedTests.Contains(procedure.Kind) && !progress.ResolvedTests.Contains(procedure.Kind);
                    bool queued = _context.State.LabJobs.Any(j => j.EvidenceId == item.Id && j.Test == procedure.Kind);
                    if (waiting && !queued && LabRules.CanResolve(procedure, _context.State))
                    {
                        Enqueue(item.Id, procedure.Kind, LabRules.ComparisonHours, true);
                    }
                }
            }
        }

        private LabTestOption DescribeOption(EvidenceItem item, LabTestKind test)
        {
            LabProcedure procedure = item.Procedures.FirstOrDefault(p => p.Kind == test);
            LabJob job = _context.State.LabJobs.FirstOrDefault(j => j.EvidenceId == item.Id && j.Test == test);
            _context.State.Evidence.TryGetValue(item.Id, out EvidenceProgress progress);
            LabTestState state = LabTestState.Available;
            if (job != null)
            {
                state = LabTestState.Running;
            }
            else if (progress != null && progress.CompletedTests.Contains(test))
            {
                state = procedure == null || progress.ResolvedTests.Contains(test) ? LabTestState.Done : LabTestState.AwaitingReference;
            }

            return new LabTestOption
            {
                Test = test,
                Name = Labels.Of(test),
                Hours = LabCatalog.UsualHours(test),
                State = state,
                ReadyAt = job?.ReadyAt ?? default
            };
        }

        private EvidenceItem RequireEvidence(string evidenceId)
        {
            return _context.File.FindEvidence(evidenceId) ?? throw new ArgumentException("Unknown evidence " + evidenceId + ".");
        }
    }
}
