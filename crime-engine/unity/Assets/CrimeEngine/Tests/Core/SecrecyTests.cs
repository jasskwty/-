using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Security;
using Newtonsoft.Json;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    /// <summary>The player must not be able to read the solution from anything the game shows or stores.</summary>
    public sealed class SecrecyTests
    {
        [Test]
        public void GroundTruthTypesAreNotPublic()
        {
            Type[] hidden = { typeof(CaseFile), typeof(GroundTruth), typeof(Character), typeof(EvidenceItem), typeof(Statement), typeof(Fact), typeof(InvestigationState), typeof(MindState) };
            foreach (Type type in hidden)
            {
                Assert.That(type.IsPublic, Is.False, type.Name);
            }
        }

        [Test]
        public void PublicMembersNeverMentionHiddenTypes()
        {
            Assembly core = typeof(InvestigationSession).Assembly;
            const BindingFlags Flags = BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly;
            foreach (Type type in core.GetExportedTypes())
            {
                IEnumerable<Type> mentioned = type.GetProperties(Flags).Select(p => p.PropertyType)
                    .Concat(type.GetMethods(Flags).SelectMany(m => m.GetParameters().Select(p => p.ParameterType).Append(m.ReturnType)));
                foreach (Type used in mentioned.SelectMany(Unwrap))
                {
                    Assert.That(used.Assembly != core || used.IsVisible, type.Name + " exposes " + used.Name);
                }
            }
        }

        [Test]
        public void TheOpeningFileDoesNotHintAtTheCulprit()
        {
            for (ulong seed = 1; seed <= 20; seed++)
            {
                InvestigationSession session = InvestigationSession.Begin(seed, 3);
                string shown = JsonConvert.SerializeObject(session.Dossier) + JsonConvert.SerializeObject(session.People.All)
                               + JsonConvert.SerializeObject(session.Scene.Locations) + JsonConvert.SerializeObject(session.Board.Timeline);
                Assert.That(shown, Does.Not.Contain("Culprit").And.Not.Contain("Accomplice").And.Not.Contain("IsMisleading"));
                Assert.That(shown, Does.Not.Contain(session.Context.File.Truth.MotiveText));
                Assert.That(session.People.All.SelectMany(p => p.Findings), Is.Empty);
            }
        }

        [Test]
        public void EverybodyCanBeAskedAboutTheSameItems()
        {
            InvestigationSession session = Investigated(11, 2);
            var counts = new HashSet<int>();
            foreach (PersonView person in session.Dossier.People)
            {
                session.Clock.Advance(session.Interrogation.MinutesUntilAvailable(person.Id));
                Interview interview = session.Interrogation.Begin(person.Id);
                counts.Add(interview.Questions.Count(q => q.EvidenceId != null));
                foreach (InterviewQuestion question in interview.Questions.Where(q => q.EvidenceId != null))
                {
                    Assert.That(question.Id, Does.StartWith("ASK:"), "the id must not tell apart who has something to hide");
                    Assert.That(interview.Ask(question.Id).Reply, Is.Not.Empty);
                }

                session.Interrogation.End();
            }

            Assert.That(counts.Count, Is.EqualTo(1));
        }

        [Test]
        public void TheVaultHidesAndProtects()
        {
            byte[] secret = CaseVault.CreateSecret();
            var vault = new CaseVault(secret);
            const string Text = "الجاني الحقيقي";
            byte[] sealedText = vault.Seal(Text);
            Assert.That(vault.Open(sealedText), Is.EqualTo(Text));
            Assert.That(vault.Seal(Text), Is.Not.EqualTo(sealedText), "two seals of the same text must differ");

            for (int i = 0; i < sealedText.Length; i += 7)
            {
                var altered = (byte[])sealedText.Clone();
                altered[i] ^= 1;
                Assert.Throws<VaultException>(() => vault.Open(altered), "byte " + i);
            }

            Assert.Throws<VaultException>(() => new CaseVault(CaseVault.CreateSecret()).Open(sealedText));
            Assert.Throws<VaultException>(() => vault.Open(sealedText.Take(20).ToArray()));
        }

        [Test]
        public void ASaveDoesNotContainReadableNames()
        {
            InvestigationSession session = InvestigationSession.Begin(5, 2);
            byte[] save = session.Save(new CaseVault(CaseVault.CreateSecret()));
            string raw = System.Text.Encoding.UTF8.GetString(save);
            foreach (PersonView person in session.Dossier.People)
            {
                Assert.That(raw, Does.Not.Contain(person.Name));
            }

            Assert.That(raw, Does.Not.Contain("Principal"));
        }

        [Test]
        public void ALoadedCaseContinuesExactlyWhereItStopped()
        {
            var vault = new CaseVault(CaseVault.CreateSecret());
            InvestigationSession original = Investigated(21, 3);
            string suspect = original.Dossier.People[0].Id;
            original.Clock.Advance(original.Interrogation.MinutesUntilAvailable(suspect));
            Interview interview = original.Interrogation.Begin(suspect);
            interview.Ask(interview.Questions[0].Id);
            interview.Make(InterviewMove.Doubt);
            original.Interrogation.End();

            InvestigationSession loaded = InvestigationSession.Load(original.Save(vault), vault);
            Assert.That(JsonConvert.SerializeObject(loaded.Context.File), Is.EqualTo(JsonConvert.SerializeObject(original.Context.File)));
            Assert.That(JsonConvert.SerializeObject(loaded.Context.State), Is.EqualTo(JsonConvert.SerializeObject(original.Context.State)));

            VerdictReport first = new AutoDetective(original).Play();
            VerdictReport second = new AutoDetective(loaded).Play();
            Assert.That(JsonConvert.SerializeObject(second), Is.EqualTo(JsonConvert.SerializeObject(first)));
        }

        /// <summary>A case whose scene has been searched by the book.</summary>
        internal static InvestigationSession Investigated(ulong seed, int difficulty, CrimeCategory? category = null)
        {
            InvestigationSession session = InvestigationSession.Begin(seed, difficulty, category);
            session.Scene.TravelTo(session.Dossier.CrimeSceneId);
            foreach (EvidencePlacement item in session.Scene.Placements(session.Dossier.CrimeSceneId))
            {
                session.Scene.Discover(item.EvidenceId);
                session.Scene.Photograph(item.EvidenceId);
                session.Scene.Examine(item.EvidenceId);
                session.Scene.Collect(item.EvidenceId);
            }

            return session;
        }

        private static IEnumerable<Type> Unwrap(Type type)
        {
            if (type.HasElementType)
            {
                return Unwrap(type.GetElementType());
            }

            return type.IsGenericType ? type.GetGenericArguments().SelectMany(Unwrap).Append(type.GetGenericTypeDefinition()) : new[] { type };
        }
    }
}
