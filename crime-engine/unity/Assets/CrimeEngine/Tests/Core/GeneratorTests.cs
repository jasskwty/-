using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Validation;
using Newtonsoft.Json;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    public sealed class GeneratorTests
    {
        private const int SeedsPerKind = 25;

        private static IEnumerable<TestCaseData> Kinds()
        {
            foreach (CrimeCategory category in Enum.GetValues(typeof(CrimeCategory)))
            {
                for (int difficulty = 1; difficulty <= 3; difficulty++)
                {
                    yield return new TestCaseData(category, difficulty).SetName("{m}(" + category + ", " + difficulty + ")");
                }
            }
        }

        [TestCaseSource(nameof(Kinds))]
        public void EveryCaseIsConsistentAndSolvable(CrimeCategory category, int difficulty)
        {
            foreach (CaseFile file in Files(category, difficulty))
            {
                Assert.That(CaseValidator.Validate(file), Is.Empty, "seed " + file.Seed);
                Assert.That(file.Category, Is.EqualTo(category));
                Assert.That(file.Characters.Count, Is.InRange(3, 5), "seed " + file.Seed);
                Assert.That(file.Culprits.Count(), Is.InRange(1, 2), "seed " + file.Seed);
            }
        }

        [TestCaseSource(nameof(Kinds))]
        public void EveryPersonHasAnAlibiAndSomethingToTell(CrimeCategory category, int difficulty)
        {
            foreach (CaseFile file in Files(category, difficulty))
            {
                foreach (Character person in file.Characters)
                {
                    Assert.That(person.Alibi, Is.Not.Null, person.Name);
                    Assert.That(person.Statements.Count(s => s.IsInitiallyAvailable), Is.GreaterThanOrEqualTo(4), person.Name);
                    Assert.That(person.Alibi.IsTrue || person.IsCulprit || person.Secret != null, person.Name + " lies without a reason");
                }
            }
        }

        [TestCaseSource(nameof(Kinds))]
        public void TheLaboratoryMenuNeverMissesATestThatMatters(CrimeCategory category, int difficulty)
        {
            foreach (CaseFile file in Files(category, difficulty))
            {
                foreach (EvidenceItem item in file.Evidence)
                {
                    foreach (LabProcedure procedure in item.Procedures)
                    {
                        Assert.That(LabCatalog.TestsFor(item.ModelId), Does.Contain(procedure.Kind), item.ModelId);
                    }
                }
            }
        }

        [TestCaseSource(nameof(Kinds))]
        public void PeopleOfOneCaseLookAndSoundDifferent(CrimeCategory category, int difficulty)
        {
            foreach (CaseFile file in Files(category, difficulty))
            {
                foreach (IGrouping<Gender, Character> group in file.Characters.GroupBy(c => c.Gender))
                {
                    int possible = Math.Min(group.Count(), 4);
                    Assert.That(group.Select(c => c.Appearance.HeadVariant).Distinct().Count(), Is.EqualTo(possible), "heads, seed " + file.Seed);
                    Assert.That(group.Select(c => c.Voice.VoiceIndex).Distinct().Count(), Is.EqualTo(possible), "voices, seed " + file.Seed);
                }

                Character first = file.Characters[0];
                Assert.That(first.Appearance.HeadVariant >= 2, Is.EqualTo(first.Age >= 45), "seed " + file.Seed);
            }
        }

        [Test]
        public void TheSameSeedGivesTheSameCase()
        {
            string first = JsonConvert.SerializeObject(CaseGenerator.Generate(77, 3));
            string second = JsonConvert.SerializeObject(CaseGenerator.Generate(77, 3));
            Assert.That(second, Is.EqualTo(first));
        }

        [Test]
        public void DifferentSeedsGiveDifferentStories()
        {
            var fingerprints = new HashSet<string>();
            for (ulong seed = 1; seed <= 60; seed++)
            {
                CaseFile file = CaseGenerator.Generate(seed, 2);
                fingerprints.Add(string.Join("/", file.Category, file.Truth.Motive, file.Truth.Method, file.Truth.Deception, file.Principal.RoleId, file.CrimeScene.Environment));
            }

            Assert.That(fingerprints.Count, Is.GreaterThan(50));
        }

        [Test]
        public void TheReporterIsSometimesTheCulprit()
        {
            int guilty = Enumerable.Range(1, 80).Count(seed => CaseGenerator.Generate((ulong)seed, 3).Truth.ReporterIsCulprit);
            Assert.That(guilty, Is.InRange(8, 60));
        }

        [Test]
        public void EveryEvidenceModelIsKnown()
        {
            var known = new HashSet<string>(EvidenceModels.All);
            foreach (CrimeCategory category in Enum.GetValues(typeof(CrimeCategory)))
            {
                foreach (EvidenceItem item in Files(category, 2).SelectMany(f => f.Evidence))
                {
                    Assert.That(known, Does.Contain(item.ModelId));
                }
            }
        }

        private static IEnumerable<CaseFile> Files(CrimeCategory category, int difficulty)
        {
            for (ulong seed = 1; seed <= SeedsPerKind; seed++)
            {
                yield return CaseGenerator.Generate(seed * 7919, difficulty, category);
            }
        }
    }
}
