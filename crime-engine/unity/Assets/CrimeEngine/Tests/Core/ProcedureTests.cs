using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    /// <summary>The law of the game: what is allowed, what it takes, and what a mistake costs.</summary>
    public sealed class ProcedureTests
    {
        private static readonly WarrantKind[] Intrusive =
        {
            WarrantKind.BiometricSample, WarrantKind.PhoneRecords, WarrantKind.BankRecords,
            WarrantKind.SearchResidence, WarrantKind.Wiretap, WarrantKind.Arrest
        };

        [Test]
        public void SuspicionAloneNeverOpensAnything([Values(1, 2, 3)] int difficulty)
        {
            InvestigationSession session = InvestigationSession.Begin(9, difficulty);
            foreach (PersonView person in session.Dossier.People)
            {
                foreach (WarrantKind kind in Intrusive)
                {
                    WarrantDecision decision = session.Prosecutor.Request(new WarrantRequest
                    {
                        Kind = kind,
                        TargetId = person.Id,
                        Rationale = "أشعر أن هذا الشخص هو الفاعل، وأنا متأكد من ذلك."
                    });
                    Assert.That(decision.Approved, Is.False, kind.ToString());
                    Assert.That(decision.Letter, Does.Contain("رفض"));
                    Assert.That(decision.Letter, Does.Contain("أشعر"), "the prosecutor quotes the word of doubt");
                }
            }
        }

        [Test]
        public void TestimonyAloneIsNotEnough()
        {
            for (ulong seed = 1; seed <= 12; seed++)
            {
                InvestigationSession session = InvestigationSession.Begin(seed, 1);
                foreach (PersonView person in session.Dossier.People)
                {
                    session.Clock.Advance(session.Interrogation.MinutesUntilAvailable(person.Id));
                    Interview interview = session.Interrogation.Begin(person.Id);
                    foreach (InterviewQuestion question in interview.Questions)
                    {
                        interview.Ask(question.Id);
                    }

                    session.Interrogation.End();
                }

                foreach (PersonView person in session.Dossier.People)
                {
                    WarrantDecision decision = session.Prosecutor.Request(new WarrantRequest
                    {
                        Kind = WarrantKind.PhoneRecords,
                        TargetId = person.Id,
                        StatementIds = session.Prosecutor.Exhibits.Select(e => e.Id).ToList()
                    });
                    Assert.That(decision.Approved, Is.False, "seed " + seed);
                }
            }
        }

        [Test]
        public void AHomeStaysClosedWithoutAWarrant()
        {
            InvestigationSession session = InvestigationSession.Begin(3, 2);
            string home = session.Dossier.People[0].ResidenceId;
            ActionResult result = session.Scene.TravelTo(home);
            Assert.That(result.Success, Is.False);
            Assert.That(result.Message, Does.Contain("مذكرة"));
            Assert.That(session.Scene.Current.Id, Is.EqualTo(KnownPlaces.Headquarters));
        }

        [Test]
        public void TheSameRequestIsNotReviewedTwice()
        {
            InvestigationSession session = InvestigationSession.Begin(3, 2);
            var request = new WarrantRequest { Kind = WarrantKind.Arrest, TargetId = session.Dossier.People[0].Id };
            session.Prosecutor.Request(request);
            GameTime before = session.Clock.Now;
            WarrantDecision second = session.Prosecutor.Request(request);
            Assert.That(second.Reasons.Single(), Does.Contain("سبق رد"));
            Assert.That(session.Clock.Now - before, Is.EqualTo(5));
        }

        [Test]
        public void SkippingThePhotographWeakensTheItem()
        {
            InvestigationSession session = InvestigationSession.Begin(4, 2);
            session.Scene.TravelTo(session.Dossier.CrimeSceneId);
            string item = session.Scene.Placements(session.Dossier.CrimeSceneId)[0].EvidenceId;
            session.Scene.Discover(item);
            session.Scene.Collect(item);
            Assert.That(session.Scene.FindEvidence(item).Admissibility, Is.EqualTo(70));
            Assert.That(session.Scene.Photograph(item).Success, Is.False);
        }

        [Test]
        public void TheLaboratoryNeedsTimeAndASealedItem()
        {
            InvestigationSession session = InvestigationSession.Begin(4, 2, CrimeCategory.Homicide);
            session.Scene.TravelTo(session.Dossier.CrimeSceneId);
            string body = session.Scene.Placements(session.Dossier.CrimeSceneId).First(p => p.Anchor == AnchorKind.Body).EvidenceId;
            session.Scene.Discover(body);
            Assert.That(session.Lab.Submit(body, LabTestKind.Autopsy).Success, Is.False);

            session.Scene.Photograph(body);
            session.Scene.Collect(body);
            Assert.That(session.Lab.Submit(body, LabTestKind.Autopsy).Success);
            Assert.That(session.Lab.Submit(body, LabTestKind.Autopsy).Success, Is.False, "the same test cannot run twice");
            Assert.That(session.Lab.Reports, Is.Empty);
            session.Clock.Advance(8 * 60 - 1);
            Assert.That(session.Lab.Reports, Is.Empty);
            session.Clock.Advance(1);
            LabReport report = session.Lab.Reports.Single();
            Assert.That(report.Body, Does.Contain("أولاً: الإجراء").And.Contain("ثانياً: النتائج").And.Contain("ثالثاً: الخلاصة"));
            Assert.That(session.Advisor.Leads.Any(l => l.Text.Contains("تسجيلات الطريق")), "the time of death allows a request for footage");
        }

        [Test]
        public void AnUnmatchedSampleIsMatchedOnceTheReferenceArrives()
        {
            for (ulong seed = 1; seed <= 30; seed++)
            {
                InvestigationSession session = SecrecyTests.Investigated(seed, 2, CrimeCategory.Homicide);
                foreach (string id in session.Lab.TestableEvidence)
                {
                    foreach (LabTestOption option in session.Lab.OptionsFor(id))
                    {
                        session.Lab.Submit(id, option.Test);
                    }
                }

                session.Clock.Advance(30 * 60);
                LabReport waiting = session.Lab.Reports.FirstOrDefault(r => r.AwaitsReference
                    && session.Context.File.FindEvidence(r.EvidenceId).Procedures.Any(p => p.Kind == r.Test && p.ReferenceOf != null));
                if (waiting == null)
                {
                    continue;
                }

                string person = session.Context.File.FindEvidence(waiting.EvidenceId).Procedures.First(p => p.Kind == waiting.Test).ReferenceOf;
                session.Lab.AddReference(session.Context.File.FindCharacter(person));
                Assert.That(session.Lab.Jobs.Any(j => j.EvidenceId == waiting.EvidenceId && j.IsComparison));
                session.Clock.Advance(90);
                LabReport matched = session.Lab.Reports.First(r => r.EvidenceId == waiting.EvidenceId && r.Test == waiting.Test);
                Assert.That(matched.AwaitsReference, Is.False);
                Assert.That(session.Scene.FindEvidence(waiting.EvidenceId).Findings, Is.Not.Empty);
                return;
            }

            Assert.Fail("No case left a sample waiting for a reference.");
        }

        [Test]
        public void CustodyEndsAfterTwoDaysAndTheDeadlineClosesTheCase()
        {
            InvestigationSession session = InvestigationSession.Begin(6, 1);
            var events = new List<InvestigationEventKind>();
            session.EventRaised += e => events.Add(e.Kind);
            string person = session.Dossier.People[0].Id;
            MindState mind = session.Context.MindOf(person);
            mind.InCustody = true;
            mind.CustodyEndsAt = session.Clock.Now.AddHours(48);
            session.Context.State.Incidents.Add(new ScheduledIncident { Kind = CaseClock.IncidentCustodyWarning, CharacterId = person, At = session.Clock.Now.AddHours(42) });
            session.Context.State.Incidents.Add(new ScheduledIncident { Kind = CaseClock.IncidentCustodyEnd, CharacterId = person, At = mind.CustodyEndsAt });
            session.Clock.Advance(48 * 60);
            Assert.That(events, Does.Contain(InvestigationEventKind.CustodyExpiring));
            Assert.That(events, Does.Contain(InvestigationEventKind.CustodyExpired));
            Assert.That(session.People.Find(person).InCustody, Is.False);

            session.Clock.Advance(10 * 24 * 60);
            Assert.That(session.IsClosed);
            Assert.That(session.Court.Verdict.Outcome, Is.EqualTo(VerdictOutcome.Expired));
            Assert.That(session.Court.Verdict.Reconstruction, Is.Not.Empty);
            Assert.That(events.Last(), Is.EqualTo(InvestigationEventKind.CaseClosed));
            Assert.That(events, Does.Contain(InvestigationEventKind.DeadlineNear));
        }

        [Test]
        public void ChargingAnInnocentPersonWithoutProofEndsInAcquittal()
        {
            InvestigationSession session = SecrecyTests.Investigated(8, 2);
            Character innocent = session.Context.File.Characters.First(c => !c.IsCulprit);
            VerdictReport verdict = session.Court.Indict(new Indictment
            {
                AccusedIds = new List<string> { innocent.Id },
                Motive = MotiveKind.Greed,
                Method = session.Court.Methods[0],
                EvidenceIds = session.Prosecutor.Exhibits.Select(e => e.Id).ToList()
            });
            Assert.That(verdict.Outcome, Is.EqualTo(VerdictOutcome.Acquittal));
            Assert.That(verdict.Score, Is.LessThan(20));
            Assert.That(session.IsClosed);
        }

        [Test]
        public void AFreeCulpritWhoIsWarnedDestroysLooseEvidence()
        {
            for (ulong seed = 1; seed <= 60; seed++)
            {
                InvestigationSession session = InvestigationSession.Begin(seed, 3);
                CaseFile file = session.Context.File;
                EvidenceItem loose = file.Evidence.FirstOrDefault(e => e.IsVolatile);
                if (loose == null)
                {
                    continue;
                }

                session.Context.State.Incidents.Add(new ScheduledIncident
                {
                    Kind = CaseClock.IncidentDestruction, CharacterId = file.Principal.Id, At = session.Clock.Now.AddHours(6)
                });
                session.Context.State.UnlockedLocations.Add(loose.LocationId);
                Assert.That(session.Scene.Placements(loose.LocationId).Any(p => p.EvidenceId == loose.Id));
                session.Clock.Advance(6 * 60);
                Assert.That(session.Scene.Placements(loose.LocationId).Any(p => p.EvidenceId == loose.Id), Is.False);
                return;
            }

            Assert.Fail("No generated case had anything to destroy.");
        }
    }
}
