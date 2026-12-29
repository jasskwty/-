using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using CrimeEngine.Core.Ai;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Validation;
using Newtonsoft.Json.Linq;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    /// <summary>A language model may help, may talk nonsense and may be missing. The case has to survive all three.</summary>
    public sealed class AiTests
    {
        [Test]
        public void WithoutAModelTheGameWritesItsOwnCase()
        {
            var director = new AiDirector(new FakeGateway(null) { IsAvailable = false });
            InvestigationSession session = director.BeginCaseAsync(5, 2, null, null, CancellationToken.None).GetAwaiter().GetResult();
            Assert.That(session.Dossier.People.Count, Is.InRange(3, 5));
        }

        [Test]
        public void AFailingModelChangesNothing()
        {
            var director = new AiDirector(new FakeGateway((operation, request) => throw new TimeoutException("no answer")));
            var problems = new List<string>();
            director.Diagnostic += problems.Add;
            InvestigationSession session = director.BeginCaseAsync(5, 2, CrimeCategory.Homicide, null, CancellationToken.None).GetAwaiter().GetResult();
            Assert.That(session.Dossier.Category, Is.EqualTo(CrimeCategory.Homicide));
            Assert.That(problems, Is.Not.Empty);
            Assert.That(CaseValidator.Validate(session.Context.File), Is.Empty);
        }

        [Test]
        public void AnImpossibleIdeaIsRepaired()
        {
            var director = new AiDirector(new FakeGateway((operation, request) => operation == AiOperations.Concept
                ? new JObject
                {
                    ["category"] = "Homicide", ["secondary"] = "Burglary", ["environment"] = "InterrogationRoom", ["motive"] = "Nonsense",
                    ["method"] = "ForgedContracts", ["deception"] = "AlteredClock", ["reporter"] = "Culprit", ["culpritCount"] = 9, ["castSize"] = 40
                }
                : null));
            InvestigationSession session = director.BeginCaseAsync(12, 3, null, null, CancellationToken.None).GetAwaiter().GetResult();
            Assert.That(session.Dossier.Category, Is.EqualTo(CrimeCategory.Homicide));
            Assert.That(session.Dossier.People.Count, Is.EqualTo(5));
            Assert.That(CaseValidator.Validate(session.Context.File), Is.Empty);
        }

        [Test]
        public void RephrasedLinesAreKeptOnlyWhenTheyMeanTheSame()
        {
            CaseFile original = CaseGenerator.Generate(31, 2);
            var texts = original.Characters.SelectMany(c => c.Statements).ToDictionary(s => s.Id, s => s.Text);
            int calls = 0;
            var director = new AiDirector(new FakeGateway((operation, request) =>
            {
                if (operation != AiOperations.Narrative)
                {
                    return null;
                }

                calls++;
                return new JObject
                {
                    ["lines"] = new JArray(request["lines"].Select((line, i) => new JObject
                    {
                        ["id"] = line["id"],
                        ["text"] = i % 3 == 0 ? "بصراحة، " + line["text"] : i % 3 == 1 ? line["text"] + " كان ذلك عند 3:33 صباحاً." : "John did it."
                    }))
                };
            }));
            InvestigationSession session = director.BeginCaseAsync(31, 2, original.Category, null, CancellationToken.None).GetAwaiter().GetResult();
            Assert.That(calls, Is.GreaterThan(0));
            List<Statement> now = session.Context.File.Characters.SelectMany(c => c.Statements).ToList();
            Assert.That(now.Count(s => s.Text.StartsWith("بصراحة، ", StringComparison.Ordinal)), Is.GreaterThan(5));
            Assert.That(now.Any(s => s.Text.Contains("3:33") || s.Text.Contains("John")), Is.False);
            Assert.That(CaseValidator.Validate(session.Context.File), Is.Empty);
        }

        [Test]
        public void TheModelIsNeverToldWhoLies()
        {
            var sent = new List<string>();
            var director = new AiDirector(new FakeGateway((operation, request) =>
            {
                sent.Add(request.ToString());
                return null;
            }));
            InvestigationSession session = director.BeginCaseAsync(8, 3, null, null, CancellationToken.None).GetAwaiter().GetResult();
            PersonView person = session.Dossier.People[0];
            session.Clock.Advance(session.Interrogation.MinutesUntilAvailable(person.Id));
            Interview interview = session.Interrogation.Begin(person.Id);
            InterviewTurn turn = interview.Ask(interview.Questions[0].Id);
            director.VoiceAsync(session, interview, turn, CancellationToken.None).GetAwaiter().GetResult();
            string all = string.Join("\n", sent);
            Assert.That(sent.Count, Is.GreaterThan(2));
            foreach (string word in new[] { "GuiltyLie", "SecretCoverLie", "Principal", "Accomplice", "IsLie", "Refuted" })
            {
                Assert.That(all, Does.Not.Contain(word));
            }
        }

        [Test]
        public void TypedQuestionsUseTheModelOnlyToUnderstand()
        {
            string chosen = null;
            var director = new AiDirector(new FakeGateway((operation, request) =>
            {
                switch (operation)
                {
                    case AiOperations.Intent:
                        return new JObject { ["id"] = chosen };
                    case AiOperations.Dialogue:
                        return new JObject { ["line"] = "الجو خانق هنا، أليس كذلك؟" };
                    default:
                        return null;
                }
            }));
            InvestigationSession session = director.BeginCaseAsync(8, 2, null, null, CancellationToken.None).GetAwaiter().GetResult();
            string person = session.Dossier.People[0].Id;
            session.Clock.Advance(session.Interrogation.MinutesUntilAvailable(person));
            Interview interview = session.Interrogation.Begin(person);
            chosen = interview.Questions[0].Id;
            InterviewTurn answered = director.AskFreelyAsync(session, interview, "زقزقة العصافير", CancellationToken.None).GetAwaiter().GetResult();
            Assert.That(answered.Reply, Is.EqualTo(session.Context.File.FindStatement(chosen).Text));
            chosen = "S9999";
            InterviewTurn chatted = director.AskFreelyAsync(session, interview, "زقزقة العصافير", CancellationToken.None).GetAwaiter().GetResult();
            Assert.That(chatted.Reply, Does.Contain("خانق"));
        }

        [Test]
        public void AGoodArgumentHelpsButNeverReplacesEvidence()
        {
            InvestigationSession session = InvestigationSession.Begin(9, 1);
            string person = session.Dossier.People[0].Id;
            WarrantDecision decision = session.Prosecutor.Request(new WarrantRequest
            {
                Kind = WarrantKind.BiometricSample,
                TargetId = person,
                Rationale = "طلب مفصل ومقنع جداً يشرح كل شيء بعناية ودقة كاملة.",
                Review = new ArgumentReview { Points = 500, Remark = "التعليل واضح." }
            });
            Assert.That(decision.Approved, Is.False);
            Assert.That(ArgumentRules.Score("وجود بصمة على الكأس يربط سالم بالموقع بعد ساعة الواقعة", "سالم الصواري", new[] { "بصمة على الكأس" }), Is.EqualTo(4));
            Assert.That(ArgumentRules.Score("أظن أن سالم الصواري هو الفاعل لأن بصمة على الكأس تخصه", "سالم الصواري", new[] { "بصمة على الكأس" }), Is.Zero);
        }

        private sealed class FakeGateway : IAiGateway
        {
            private readonly Func<string, JObject, JObject> _answer;

            public FakeGateway(Func<string, JObject, JObject> answer)
            {
                _answer = answer;
            }

            public bool IsAvailable { get; set; } = true;

            public Task<string> RequestAsync(string operation, string requestJson, CancellationToken token)
            {
                JObject answer = _answer(operation, JObject.Parse(requestJson));
                return answer == null ? Task.FromException<string>(new InvalidOperationException("empty")) : Task.FromResult(answer.ToString());
            }
        }
    }
}
