using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    /// <summary>Whole cases, from the briefing to the verdict, through the calls the game itself makes.</summary>
    public sealed class AutoPlayTests
    {
        private static IEnumerable<TestCaseData> Cases()
        {
            foreach (CrimeCategory category in Enum.GetValues(typeof(CrimeCategory)))
            {
                for (int difficulty = 1; difficulty <= 3; difficulty++)
                {
                    yield return new TestCaseData(category, difficulty).SetName($"CanBeSolvedInTime_{category}_{difficulty}");
                }
            }
        }

        [TestCaseSource(nameof(Cases))]
        public void CanBeSolvedInTime(CrimeCategory category, int difficulty)
        {
            for (ulong seed = 1; seed <= 6; seed++)
            {
                InvestigationSession session = InvestigationSession.Begin(seed, difficulty, category);
                VerdictReport verdict = new AutoDetective(session).Play();
                string place = $"seed {seed}, {session.Clock.MinutesLeft / 60} hours left, {verdict.Headline}: {verdict.JudgmentText}";
                Assert.That(verdict.Outcome, Is.EqualTo(VerdictOutcome.FullConviction).Or.EqualTo(VerdictOutcome.PartialConviction), place);
                Assert.That(verdict.Accused.Where(a => a.Convicted).All(a => a.IsActuallyGuilty), place);
            }
        }
    }
}
