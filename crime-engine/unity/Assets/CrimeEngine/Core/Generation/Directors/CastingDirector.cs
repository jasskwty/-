using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>Fills the case with people, their homes and their characters.</summary>
    internal static class CastingDirector
    {
        private const int HeadVariants = 4;

        /// <summary>The first two heads are young, the last two are not.</summary>
        private const int MatureHead = 2;
        private const int MatureAge = 45;
        private const int VoicesPerGender = 4;

        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("casting");
            CaseConcept concept = c.Concept;
            bool person = c.Subject.IsPerson;

            RoleDefinition culpritRole = random.Pick(ConceptRules.CulpritRoles(concept));
            List<RoleDefinition> pool = RoleCatalog.For(concept.Environment, person).Where(r => r.Id != culpritRole.Id).ToList();
            random.Shuffle(pool);

            var usedNames = new HashSet<string>(c.Subject.Name.Split(' '));
            var cast = new List<KeyValuePair<RoleDefinition, CulpritRole>>
            {
                new KeyValuePair<RoleDefinition, CulpritRole>(culpritRole, CulpritRole.Principal)
            };

            if (concept.CulpritCount == 2)
            {
                RoleDefinition helper = pool.FirstOrDefault(r => r.Motives.Contains(MotiveKind.Debt) || r.Motives.Contains(MotiveKind.Greed));
                if (helper == null)
                {
                    throw new GenerationException("Nobody is available to help the culprit.");
                }

                pool.Remove(helper);
                cast.Add(new KeyValuePair<RoleDefinition, CulpritRole>(helper, CulpritRole.Accomplice));
            }

            if (concept.Reporter == ReporterMode.Witness)
            {
                RoleDefinition finder = pool.FirstOrDefault(r => r.CanReport);
                if (finder == null)
                {
                    throw new GenerationException("Nobody innocent can report the crime.");
                }

                pool.Remove(finder);
                cast.Add(new KeyValuePair<RoleDefinition, CulpritRole>(finder, CulpritRole.None));
            }

            while (cast.Count < concept.CastSize)
            {
                if (pool.Count == 0)
                {
                    throw new GenerationException("Not enough roles for this scene.");
                }

                cast.Add(new KeyValuePair<RoleDefinition, CulpritRole>(pool[0], CulpritRole.None));
                pool.RemoveAt(0);
            }

            string reporterRole = concept.Reporter == ReporterMode.Culprit
                ? culpritRole.Id
                : cast.First(m => m.Value == CulpritRole.None && m.Key.CanReport).Key.Id;

            // The list order reaches the player's screen, so it must not say who did it.
            random.Shuffle(cast);
            for (int i = 0; i < cast.Count; i++)
            {
                Character character = Create(c, random, cast[i].Key, cast[i].Value, i, usedNames);
                if (cast[i].Value == CulpritRole.Principal)
                {
                    c.Culprit = character;
                }
                else if (cast[i].Value == CulpritRole.Accomplice)
                {
                    c.Accomplice = character;
                }

                if (cast[i].Key.Id == reporterRole)
                {
                    c.Reporter = character;
                }
            }

            c.Truth.ReporterId = c.Reporter.Id;
            c.Truth.ReporterIsCulprit = c.Reporter.IsCulprit;
        }

        private static Character Create(
            CaseComposition c, DeterministicRandom random, RoleDefinition role, CulpritRole culpritRole, int index, HashSet<string> usedNames)
        {
            CaseSubject subject = c.Subject;
            Gender gender = random.Chance(0.55) ? Gender.Male : Gender.Female;
            if (subject.IsPerson && role.Id == "spouse")
            {
                gender = subject.Gender == Gender.Male ? Gender.Female : Gender.Male;
            }
            else if (subject.IsPerson && role.Id == "friend")
            {
                gender = subject.Gender;
            }

            string given = PickUnused(random, NameBank.Given(gender), usedNames);
            string family = subject.IsPerson && (role.Id == "sibling" || role.Id == "nephew")
                ? subject.Name.Substring(subject.Name.IndexOf(' ') + 1)
                : PickUnused(random, NameBank.FamilyNames, usedNames);

            int minAge = role.MinAge;
            int maxAge = role.MaxAge;
            if (subject.IsPerson && role.Id == "spouse")
            {
                minAge = subject.Age - 12;
                maxAge = subject.Age + 4;
            }
            else if (subject.IsPerson && role.Id == "sibling")
            {
                minAge = subject.Age - 14;
                maxAge = subject.Age + 8;
            }

            var character = new Character
            {
                Id = "C" + (index + 1),
                Name = given + " " + family,
                Gender = gender,
                Age = random.Range(minAge, maxAge + 1),
                RoleId = role.Id,
                CulpritRole = culpritRole,
                Personality = CreatePersonality(random, culpritRole != CulpritRole.None)
            };
            character.Occupation = random.Pick(gender == Gender.Male ? role.MaleJobs : role.FemaleJobs);
            character.Relation = Relation(role, gender, subject);
            character.Background = Backgrounds.For(role.Id, character, subject, random);
            character.PoliceRecord = CreatePoliceRecord(character, random);
            character.HasSamplesOnFile = character.PoliceRecord != Backgrounds.NoRecord && random.Chance(0.5);
            character.ConsentsToSamples = culpritRole == CulpritRole.None ? random.Chance(0.8) : random.Chance(0.12);
            character.Appearance = CreateAppearance(c, random, role, character);
            character.Voice = new VoiceSpec
            {
                VoiceIndex = ChooseVoice(c, gender, random.Range(0, VoicesPerGender)),
                Pitch = (float)(1.04 - (character.Age - 20) * 0.0035),
                Rate = (float)random.Range(0.94, 1.06)
            };

            CreateHome(c, random, character);
            c.File.Characters.Add(character);
            c.Plans[character.Id] = new CharacterPlan { Role = role };
            return character;
        }

        private static string Relation(RoleDefinition role, Gender gender, CaseSubject subject)
        {
            bool male = gender == Gender.Male;
            string pattern = subject.IsPerson
                ? male ? role.MaleRelation : role.FemaleRelation
                : male ? role.MaleInstitutionRelation : role.FemaleInstitutionRelation;
            return string.Format(pattern, subject.Name, subject.BusinessName);
        }

        private static Personality CreatePersonality(DeterministicRandom random, bool guilty)
        {
            return new Personality
            {
                Composure = random.Range(0.3, 0.9),
                Aggression = random.Range(0.1, 0.85),
                Guile = guilty ? random.Range(0.5, 0.95) : random.Range(0.1, 0.7),
                Warmth = random.Range(0.15, 0.9),
                Expressiveness = random.Range(0.35, 0.95)
            };
        }

        private static string CreatePoliceRecord(Character character, DeterministicRandom random)
        {
            if (random.Chance(0.72))
            {
                return Backgrounds.NoRecord;
            }

            return random.Pick(Backgrounds.OldRecords);
        }

        private static AppearanceSpec CreateAppearance(CaseComposition c, DeterministicRandom random, RoleDefinition role, Character character)
        {
            OutfitKind outfit = random.Pick(character.Gender == Gender.Male ? role.MaleOutfits : role.FemaleOutfits);
            HeadwearKind headwear = HeadwearKind.None;
            if (outfit == OutfitKind.Dishdasha && random.Chance(0.75))
            {
                headwear = HeadwearKind.Ghutra;
            }
            else if (character.Gender == Gender.Female && (outfit == OutfitKind.Abaya || random.Chance(0.35)))
            {
                headwear = HeadwearKind.Hijab;
            }

            return new AppearanceSpec
            {
                Gender = character.Gender,
                Age = character.Age,
                HeadVariant = ChooseHead(c, character, random.Range(0, HeadVariants)),
                SkinTone = random.Range(0, 4),
                Outfit = outfit,
                Headwear = headwear,
                ColorVariant = random.Range(0, 6)
            };
        }

        /// <summary>A head that fits the age, unless another person of the case has it already.</summary>
        private static int ChooseHead(CaseComposition c, Character character, int wish)
        {
            int own = character.Age >= MatureAge ? MatureHead : 0;
            int other = MatureHead - own;
            int first = wish % MatureHead;
            int second = 1 - first;
            return FirstUnused(
                new[] { own + first, own + second, other + first, other + second },
                head => c.File.Characters.Any(o => o.Gender == character.Gender && o.Appearance.HeadVariant == head));
        }

        /// <summary>People of one case can be told apart with closed eyes.</summary>
        private static int ChooseVoice(CaseComposition c, Gender gender, int wish)
        {
            return FirstUnused(
                Enumerable.Range(wish, VoicesPerGender).Select(i => i % VoicesPerGender).ToArray(),
                voice => c.File.Characters.Any(o => o.Gender == gender && o.Voice.VoiceIndex == voice));
        }

        private static int FirstUnused(int[] wishes, Func<int, bool> isUsed)
        {
            foreach (int wish in wishes)
            {
                if (!isUsed(wish))
                {
                    return wish;
                }
            }

            return wishes[0];
        }

        private static void CreateHome(CaseComposition c, DeterministicRandom random, Character character)
        {
            character.HomeDistrict = random.Range(0, PlaceBank.Districts.Length);
            var home = new Location
            {
                Id = CaseComposition.HomePrefix + character.Id,
                Name = "مسكن " + character.Name,
                Address = SettingDirector.Address(random, character.HomeDistrict),
                District = character.HomeDistrict,
                Environment = EnvironmentKind.SuspectResidence,
                OwnerId = character.Id,
                RequiredWarrant = WarrantKind.SearchResidence,
                VariationSeed = random.Range(0, 100000)
            };
            character.ResidenceId = home.Id;
            c.File.Locations.Add(home);
        }

        private static string PickUnused(DeterministicRandom random, string[] names, HashSet<string> used)
        {
            while (true)
            {
                string name = random.Pick(names);
                if (used.Add(name))
                {
                    return name;
                }
            }
        }
    }
}
