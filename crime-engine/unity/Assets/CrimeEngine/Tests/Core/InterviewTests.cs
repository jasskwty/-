using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    public sealed class InterviewTests
    {
        [Test]
        public void ThreeUnfoundedAccusationsBringALawyer()
        {
            InvestigationSession session = SecrecyTests.Investigated(11, 2);
            Character innocent = session.Context.File.Characters.First(c => !c.IsCulprit);
            string honest = innocent.Statements.First(s => !s.IsLie && s.IsInitiallyAvailable && s.AboutEvidenceId == null).Id;
            Interview interview = Meet(session, innocent.Id);
            string item = session.Scene.Inventory[0].Id;
            InterviewTurn last = null;
            for (int i = 0; i < 3 && !interview.IsOver; i++)
            {
                interview.Ask(honest);
                last = interview.Accuse(item);
            }

            Assert.That(last.Reaction, Is.EqualTo(ReactionKind.AskedForLawyer));
            Assert.That(interview.LawyerPresent);
            Assert.That(interview.Make(InterviewMove.Pressure).Reaction, Is.EqualTo(ReactionKind.LawyerStepsIn));
            Assert.That(session.Context.State.WrongAccusations, Is.EqualTo(3));
        }

        [Test]
        public void TheRightEvidenceChangesTheStory()
        {
            InvestigationSession session = SolvedUpToInterviews(21, CrimeCategory.Homicide);
            Character culprit = session.Context.File.Principal;
            Interview interview = Meet(session, culprit.Id);
            Statement alibi = culprit.Statements.First(s => s.Topic == TopicKind.Whereabouts && s.IsInitiallyAvailable);
            interview.Ask(alibi.Id);
            string proof = session.Context.Ledger.Supports.First(s => alibi.RefutedByFactIds.Contains(s.Fact.Id)).SourceId;
            float before = interview.Tension;
            InterviewTurn turn = interview.Accuse(proof);
            Assert.That(turn.Reaction, Is.EqualTo(ReactionKind.StoryChanged));
            Assert.That(turn.Reply, Is.EqualTo(session.Context.File.FindStatement(alibi.RevisedStatementId).Text));
            Assert.That(interview.Tension, Is.GreaterThan(before));
            Assert.That(session.People.Find(culprit.Id).Statements.First(s => s.Id == alibi.Id).IsRefuted);
        }

        [Test]
        public void ACulpritSurroundedByProofConfesses()
        {
            InvestigationSession session = SolvedUpToInterviews(21, CrimeCategory.Homicide);
            Character culprit = session.Context.File.Principal;
            Interview interview = Meet(session, culprit.Id);
            interview.Make(InterviewMove.ReadRights);
            foreach (InterviewQuestion question in interview.Questions)
            {
                interview.Ask(question.Id);
            }

            InterviewTurn turn = Corner(session, interview, culprit);
            Assert.That(turn?.Reaction, Is.EqualTo(ReactionKind.Confessed));
            Assert.That(turn.Performance.Tone, Is.EqualTo(VoiceTone.Breaking));
            Assert.That(session.Context.State.ProceduralViolations, Is.Zero);
            Assert.That(session.People.Find(culprit.Id).HasConfessed);
        }

        [Test]
        public void AConfessionWithoutRightsIsWorthHalf()
        {
            double Weight(bool readRights)
            {
                InvestigationSession session = SolvedUpToInterviews(21, CrimeCategory.Homicide);
                Character culprit = session.Context.File.Principal;
                Interview interview = Meet(session, culprit.Id);
                if (readRights)
                {
                    interview.Make(InterviewMove.ReadRights);
                }

                foreach (InterviewQuestion question in interview.Questions)
                {
                    interview.Ask(question.Id);
                }

                Assert.That(Corner(session, interview, culprit)?.Reaction, Is.EqualTo(ReactionKind.Confessed));
                string account = culprit.Statements.First(s => s.Topic == TopicKind.FinalAccount).Id;
                return session.Context.Ledger.Supports.First(s => s.SourceId == account).Strength;
            }

            Assert.That(Weight(false), Is.EqualTo(Weight(true) * 0.5).Within(0.001));
        }

        [Test]
        public void TrustMakesAnInnocentPersonTellTheirSecret()
        {
            for (ulong seed = 1; seed <= 40; seed++)
            {
                InvestigationSession session = InvestigationSession.Begin(seed, 2);
                Character person = session.Context.File.Characters.FirstOrDefault(c =>
                    !c.IsCulprit && c.Personality.Warmth > 0.5 && c.Statements.Any(s => s.Nature == StatementNature.SecretCoverLie)
                    && c.Statements.All(s => s.TrustedDetail == null));
                if (person == null)
                {
                    continue;
                }

                Interview interview = Meet(session, person.Id);
                foreach (InterviewQuestion question in interview.Questions)
                {
                    interview.Ask(question.Id);
                    interview.Make(InterviewMove.Believe);
                }

                Statement lie = person.Statements.First(s => s.Nature == StatementNature.SecretCoverLie);
                interview.Revisit(lie.Id);
                InterviewTurn turn = interview.Make(InterviewMove.Empathize);
                Assert.That(session.Context.State.BrokenStatements, Does.Contain(lie.Id), "seed " + seed + ": " + turn.Reply);
                return;
            }

            Assert.Fail("No generated case had a warm person with a secret.");
        }

        [Test]
        public void PeopleAreNotSummonedAtNight()
        {
            InvestigationSession session = InvestigationSession.Begin(2, 1);
            string person = session.Dossier.People[0].Id;
            session.Clock.Advance((23 * 60 - session.Clock.Now.MinuteOfDay + GameTime.MinutesPerDay) % GameTime.MinutesPerDay);
            Assert.That(session.Interrogation.CanMeet(person).Success, Is.False);
            Assert.That(session.Interrogation.MinutesUntilAvailable(person), Is.EqualTo(9 * 60));
        }

        [TestCase("وين كنت ليلة الواقعة؟", TopicKind.Whereabouts)]
        [TestCase("أين كنتَ تلك الليلة", TopicKind.Whereabouts)]
        [TestCase("كيف كانت علاقتك به؟", TopicKind.Relationship)]
        [TestCase("متى اتصلت به آخر مرة", TopicKind.LastContact)]
        [TestCase("هل معك مفتاح للموقع؟", TopicKind.SceneAccess)]
        [TestCase("من تشك فيه؟", TopicKind.Suspicions)]
        public void FreeQuestionsFindTheirTopic(string typed, TopicKind expected)
        {
            InvestigationSession session = InvestigationSession.Begin(11, 2);
            Character person = session.Context.File.Characters.First(c => !c.IsCulprit && c.Statements.Any(s => s.Topic == expected && s.IsInitiallyAvailable));
            Interview interview = Meet(session, person.Id);
            InterviewTurn turn = interview.AskFreely(typed);
            Assert.That(session.Context.File.FindStatement(turn.StatementId)?.Topic, Is.EqualTo(expected));
            Assert.That(turn.DetectiveLine, Is.EqualTo(typed));
            Assert.That(interview.AskFreely("قلقاس برتقالي").Reaction, Is.EqualTo(ReactionKind.DidNotUnderstand));
        }

        [Test]
        public void LiarsShowMoreThanHonestPeopleButNotAlways()
        {
            double lying = 0;
            double honest = 0;
            int silentLiars = 0;
            int runs = 0;
            for (ulong seed = 1; seed <= 40; seed++)
            {
                CaseFile file = InvestigationSession.Begin(seed, 2).Context.File;
                foreach (Character person in file.Characters)
                {
                    var mind = new MindState { Stress = 35 };
                    for (int i = 0; i < 10; i++)
                    {
                        var random = new DeterministicRandom(seed * 1000 + (ulong)i);
                        int cues = BehaviorPlanner.Plan(person, mind, true, 0.5, EmotionKind.Neutral, random.Fork("a")).Cues.Count;
                        lying += cues;
                        honest += BehaviorPlanner.Plan(person, mind, false, 0.5, EmotionKind.Neutral, random.Fork("b")).Cues.Count;
                        silentLiars += cues == 0 ? 1 : 0;
                        runs++;
                    }
                }
            }

            Assert.That(lying, Is.GreaterThan(honest * 1.4));
            Assert.That(silentLiars / (double)runs, Is.InRange(0.2, 0.85), "a face must stay a lead, not a proof");
        }

        private static Interview Meet(InvestigationSession session, string personId)
        {
            session.Clock.Advance(session.Interrogation.MinutesUntilAvailable(personId));
            return session.Interrogation.Begin(personId);
        }

        /// <summary>Uses every finding against every open statement until the person gives in.</summary>
        private static InterviewTurn Corner(InvestigationSession session, Interview interview, Character person)
        {
            InterviewTurn turn = null;
            bool again = true;
            while (again && (turn == null || turn.Reaction != ReactionKind.Confessed))
            {
                again = false;
                foreach (Statement lie in person.Statements.Where(s => s.IsLie && session.Context.State.HeardStatements.Contains(s.Id)
                                                                      && !session.Context.State.BrokenStatements.Contains(s.Id)).ToList())
                {
                    FactSupport proof = session.Context.Ledger.Supports.Where(s => !s.IsTestimony && lie.RefutedByFactIds.Contains(s.Fact.Id))
                        .OrderByDescending(s => s.Strength).FirstOrDefault();
                    if (proof == null)
                    {
                        continue;
                    }

                    interview.Revisit(lie.Id);
                    turn = interview.Accuse(proof.SourceId);
                    again = true;
                    break;
                }
            }

            return turn;
        }

        /// <summary>Everything found and matched, nobody confronted yet.</summary>
        private static InvestigationSession SolvedUpToInterviews(ulong seed, CrimeCategory category)
        {
            InvestigationSession session = InvestigationSession.Begin(seed, 1, category);
            CaseContext context = session.Context;
            foreach (Character person in context.File.Characters)
            {
                context.State.ReferenceSamples.Add(person.Id);
            }

            foreach (EvidenceItem item in context.File.Evidence)
            {
                EvidenceProgress progress = context.ProgressOf(item.Id);
                progress.Discovered = true;
                progress.Examined = true;
                progress.Photographed = true;
                progress.Collected = true;
                foreach (LabProcedure procedure in item.Procedures)
                {
                    progress.CompletedTests.Add(procedure.Kind);
                    progress.ResolvedTests.Add(procedure.Kind);
                }
            }

            context.KnowledgeChanged();
            return session;
        }
    }
}
