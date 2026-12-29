using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Fixes the minute of the crime and where everybody really was around it. Every record and statement written
    /// later is derived from these whereabouts, which is what keeps the case free of contradictions.
    /// </summary>
    internal static class TimelineDirector
    {
        /// <summary>Whereabouts are defined this many minutes before and after the crime.</summary>
        public const int Horizon = 180;

        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("timeline");
            ChooseCrimeTime(c, random);
            ChooseReportTime(c, random);
            AssignModes(c, random);
            foreach (Character character in c.File.Characters)
            {
                BuildWhereabouts(c, random, character);
            }
        }

        public static bool ReportedSameNight(CaseComposition c)
        {
            return c.File.ReportedAt - c.CrimeTime <= Horizon;
        }

        private static void ChooseCrimeTime(CaseComposition c, DeterministicRandom random)
        {
            GameTime earliest;
            GameTime latest;
            switch (c.Concept.Category)
            {
                case CrimeCategory.Burglary:
                    earliest = GameTime.At(0, 22, 45);
                    latest = GameTime.At(1, 1, 45);
                    break;
                case CrimeCategory.Narcotics:
                    earliest = GameTime.At(1, 0, 20);
                    latest = GameTime.At(1, 2, 45);
                    break;
                case CrimeCategory.Fraud:
                    earliest = GameTime.At(0, 19, 5);
                    latest = GameTime.At(0, 21, 35);
                    break;
                default:
                    earliest = GameTime.At(0, 20, 10);
                    latest = GameTime.At(0, 23, 5);
                    break;
            }

            GroundTruth truth = c.Truth;
            truth.CrimeTime = new GameTime(random.Range(earliest.Minutes, latest.Minutes + 1));
            bool medicalEstimate = c.Concept.Category == CrimeCategory.Homicide || c.Concept.Category == CrimeCategory.Assault;
            truth.WindowStart = truth.CrimeTime.AddMinutes(-(medicalEstimate ? random.Range(14, 34) : random.Range(3, 9)));
            truth.WindowEnd = truth.CrimeTime.AddMinutes(medicalEstimate ? random.Range(14, 34) : random.Range(4, 12));
            c.ContactTime = truth.CrimeTime.AddMinutes(-random.Range(75, 130));
        }

        private static void ChooseReportTime(CaseComposition c, DeterministicRandom random)
        {
            GameTime crime = c.CrimeTime;
            bool harm = c.Concept.Category == CrimeCategory.Homicide || c.Concept.Category == CrimeCategory.Assault;
            GameTime reported;
            if (harm && c.Concept.Reporter == ReporterMode.Culprit)
            {
                reported = crime.AddMinutes(random.Range(46, 66));
            }
            else if (harm && (c.Concept.Category == CrimeCategory.Assault || random.Chance(0.65)))
            {
                reported = crime.AddMinutes(random.Range(108, 152));
            }
            else if (c.Concept.Category == CrimeCategory.Fraud)
            {
                reported = GameTime.At(1, 8, random.Range(0, 60));
            }
            else
            {
                reported = GameTime.At(1, 6, 30).AddMinutes(random.Range(0, 80));
            }

            c.File.ReportedAt = reported;
            c.File.InvestigationStart = reported.AddMinutes(random.Range(38, 58));
        }

        private static void AssignModes(CaseComposition c, DeterministicRandom random)
        {
            var usedPlaces = new HashSet<string>();
            CharacterPlan culprit = c.PlanOf(c.Culprit);
            culprit.Mode = random.Chance(0.72) ? AlibiMode.FalsePublic : AlibiMode.FalseHome;
            if (culprit.Mode == AlibiMode.FalsePublic)
            {
                culprit.Place = ChoosePlace(c, random, usedPlaces);
                culprit.ShowedUpEarly = random.Chance(0.55);
            }

            if (c.Accomplice != null)
            {
                CharacterPlan helper = c.PlanOf(c.Accomplice);
                helper.Mode = random.Chance(0.5) ? AlibiMode.FalsePublic : AlibiMode.FalseHome;
                if (helper.Mode == AlibiMode.FalsePublic)
                {
                    helper.Place = ChoosePlace(c, random, usedPlaces);
                }
            }

            List<Character> innocents = c.Innocents.ToList();
            random.Shuffle(innocents);
            bool hiddenAssigned = false;
            for (int i = 0; i < innocents.Count; i++)
            {
                CharacterPlan plan = c.PlanOf(innocents[i]);
                List<SecretDefinition> secrets = plan.Role.Secrets.Select(SecretCatalog.Get).ToList();
                List<SecretDefinition> hiding = secrets
                    .Where(s => s.HidesWhereabouts && c.CrimeTime.Minutes + 45 <= s.ClosesAt).ToList();
                List<SecretDefinition> other = secrets.Where(s => !s.HidesWhereabouts && SecretFits(c, innocents[i], s.Kind)).ToList();

                if (!hiddenAssigned && hiding.Count > 0)
                {
                    plan.Secret = random.Pick(hiding);
                    plan.Mode = AlibiMode.HiddenPlace;
                    hiddenAssigned = true;
                    continue;
                }

                if (other.Count > 0 && (i % 2 == 1 || !hiddenAssigned))
                {
                    plan.Secret = random.Pick(other);
                }

                plan.Mode = i == innocents.Count - 1 && innocents.Count > 2 && random.Chance(0.5)
                    ? AlibiMode.TrueHome
                    : AlibiMode.TruePublic;
                if (plan.Mode == AlibiMode.TruePublic)
                {
                    plan.Place = ChoosePlace(c, random, usedPlaces);
                }
            }
        }

        /// <summary>A letter can only be taken from the scene by somebody who has been there since.</summary>
        private static bool SecretFits(CaseComposition c, Character character, SecretKind kind)
        {
            switch (kind)
            {
                case SecretKind.RemovedLetter: return character == c.Reporter;
                case SecretKind.HiddenLoan: return c.Subject.IsPerson;
                case SecretKind.ForgedDegree: return c.Concept.Environment != EnvironmentKind.VillaStudy && c.Concept.Environment != EnvironmentKind.Apartment;
                default: return true;
            }
        }

        private static PublicPlace ChoosePlace(CaseComposition c, DeterministicRandom random, HashSet<string> used)
        {
            List<PublicPlace> open = PlaceBank.AlibiPlaces.Where(p => c.CrimeTime.Minutes + 60 <= p.ClosesAt).ToList();
            List<PublicPlace> free = open.Where(p => !used.Contains(p.Id)).ToList();
            PublicPlace place = random.Pick(free.Count > 0 ? free : open);
            used.Add(place.Id);
            return place;
        }

        private static void BuildWhereabouts(CaseComposition c, DeterministicRandom random, Character character)
        {
            CharacterPlan plan = c.PlanOf(character);
            GameTime crime = c.CrimeTime;
            GameTime start = crime.AddMinutes(-Horizon);
            GameTime end = crime.AddMinutes(Horizon);
            Location home = c.HomeOf(character);
            var path = new Path(character);
            bool returnsToScene = character == c.Reporter;
            GameTime sceneReturn = c.File.ReportedAt.AddMinutes(-8);

            switch (plan.Mode)
            {
                case AlibiMode.TrueHome:
                    path.Stay(home.Id, home.Name, home.District, start, end, character.G("وحده في البيت", "وحدها في البيت"));
                    break;

                case AlibiMode.TruePublic:
                    AddOuting(path, home, plan.Place.Id, plan.Place.Name, plan.Place.District, start, end,
                        crime.AddMinutes(-70), crime.AddMinutes(50), "في " + plan.Place.Name);
                    break;

                case AlibiMode.HiddenPlace:
                    SecretDefinition secret = plan.Secret;
                    if (secret.Kind == SecretKind.LeftPost)
                    {
                        int travel = PlaceBank.TravelMinutes(c.Scene.District, secret.District);
                        path.Stay(c.Scene.Id, c.Scene.Name, c.Scene.District, start, crime.AddMinutes(-55 - travel), "في نوبة الحراسة");
                        path.Stay(HiddenPlaceId(secret), secret.PlaceName, secret.District, crime.AddMinutes(-55), crime.AddMinutes(45),
                            character.G(secret.MaleActivity, secret.FemaleActivity));
                        path.Stay(home.Id, home.Name, home.District,
                            crime.AddMinutes(45 + PlaceBank.TravelMinutes(secret.District, home.District)), end, "في البيت مع الطفل");
                    }
                    else
                    {
                        AddOuting(path, home, HiddenPlaceId(secret), secret.PlaceName, secret.District, start, end,
                            crime.AddMinutes(-55), crime.AddMinutes(45), character.G(secret.MaleActivity, secret.FemaleActivity));
                    }

                    break;

                case AlibiMode.FalsePublic:
                case AlibiMode.FalseHome:
                    BuildCulpritPath(c, random, character, plan, path, home, start, end);
                    break;
            }

            if (returnsToScene)
            {
                bool alreadyThere = character == c.Culprit && ReportedSameNight(c);
                if (!alreadyThere)
                {
                    path.CutBefore(sceneReturn, c.Scene.District);
                    path.Stay(c.Scene.Id, c.Scene.Name, c.Scene.District, sceneReturn, c.File.ReportedAt.AddMinutes(90), "في الموقع عند تقديم البلاغ");
                }
            }

            character.TrueWhereabouts = path.Segments;
            character.Alibi = DescribeAlibi(c, character, plan, home);
        }

        private static void BuildCulpritPath(
            CaseComposition c, DeterministicRandom random, Character character, CharacterPlan plan, Path path, Location home, GameTime start, GameTime end)
        {
            GameTime crime = c.CrimeTime;
            bool principal = character == c.Culprit;
            int sceneDistrict = c.Scene.District;
            string sceneId = principal ? c.Scene.Id : CaseComposition.OutsideSceneId;
            string sceneName = principal ? c.Scene.Name : "محيط الموقع";
            GameTime arrival = crime.AddMinutes(-random.Range(14, 23));
            GameTime departure = crime.AddMinutes(random.Range(11, 20));

            if (plan.Mode == AlibiMode.FalsePublic && plan.ShowedUpEarly)
            {
                GameTime left = arrival.AddMinutes(-PlaceBank.TravelMinutes(plan.Place.District, sceneDistrict) - random.Range(0, 5));
                GameTime entered = left.AddMinutes(-random.Range(28, 52));
                plan.LeftClaimedPlaceAt = left;
                path.Stay(home.Id, home.Name, home.District, start,
                    entered.AddMinutes(-PlaceBank.TravelMinutes(home.District, plan.Place.District)), "في البيت");
                path.Stay(plan.Place.Id, plan.Place.Name, plan.Place.District, entered, left, "ظهور قصير أمام الناس في " + plan.Place.Name);
            }
            else
            {
                path.Stay(home.Id, home.Name, home.District, start,
                    arrival.AddMinutes(-PlaceBank.TravelMinutes(home.District, sceneDistrict) - random.Range(0, 5)), "في البيت");
            }

            plan.ArrivedAtScene = arrival;
            plan.LeftScene = departure;
            if (principal && character == c.Reporter && ReportedSameNight(c))
            {
                plan.LeftScene = end;
                path.Stay(sceneId, sceneName, sceneDistrict, arrival, c.File.ReportedAt.AddMinutes(90), "في الموقع");
                return;
            }

            path.Stay(sceneId, sceneName, sceneDistrict, arrival, departure, principal ? "في الموقع" : "يراقب الطريق خارج الموقع");
            path.Stay(home.Id, home.Name, home.District, departure.AddMinutes(PlaceBank.TravelMinutes(sceneDistrict, home.District)), end, "في البيت");
        }

        private static void AddOuting(
            Path path, Location home, string placeId, string placeName, int district,
            GameTime start, GameTime end, GameTime from, GameTime to, string activity)
        {
            int travel = PlaceBank.TravelMinutes(home.District, district);
            path.Stay(home.Id, home.Name, home.District, start, from.AddMinutes(-travel), "في البيت");
            path.Stay(placeId, placeName, district, from, to, activity);
            path.Stay(home.Id, home.Name, home.District, to.AddMinutes(travel), end, "في البيت");
        }

        private static AlibiClaim DescribeAlibi(CaseComposition c, Character character, CharacterPlan plan, Location home)
        {
            GameTime crime = c.CrimeTime;
            var claim = new AlibiClaim
            {
                Start = crime.AddMinutes(-70),
                End = crime.AddMinutes(50),
                IsTrue = plan.Mode == AlibiMode.TruePublic || plan.Mode == AlibiMode.TrueHome
            };

            if (plan.Mode == AlibiMode.TruePublic || plan.Mode == AlibiMode.FalsePublic)
            {
                claim.PlaceId = plan.Place.Id;
                claim.PlaceName = plan.Place.Name;
                if (character == c.Culprit && character == c.Reporter && ReportedSameNight(c))
                {
                    // The story has to leave time to "arrive" before the call.
                    claim.End = c.File.ReportedAt.AddMinutes(-8 - PlaceBank.TravelMinutes(plan.Place.District, c.Scene.District));
                }
            }
            else if (plan.Mode == AlibiMode.HiddenPlace && plan.Secret.Kind == SecretKind.LeftPost)
            {
                claim.PlaceId = c.Scene.Id;
                claim.PlaceName = c.Scene.Name;
            }
            else
            {
                claim.PlaceId = home.Id;
                claim.PlaceName = home.Name;
            }

            return claim;
        }

        public static string HiddenPlaceId(SecretDefinition secret)
        {
            return "P-" + secret.Kind;
        }

        /// <summary>Collects stays in order and refuses empty ones.</summary>
        private sealed class Path
        {
            private readonly Character _owner;

            public Path(Character owner)
            {
                _owner = owner;
            }

            public List<Whereabouts> Segments { get; } = new List<Whereabouts>();

            public void Stay(string placeId, string placeName, int district, GameTime from, GameTime to, string activity)
            {
                if (to - from < 5)
                {
                    return;
                }

                if (Segments.Count > 0 && Segments[Segments.Count - 1].End > from)
                {
                    throw new GenerationException("Overlapping whereabouts for " + _owner.Id + ".");
                }

                Segments.Add(new Whereabouts
                {
                    PlaceId = placeId,
                    PlaceName = placeName,
                    District = district,
                    Start = from,
                    End = to,
                    Activity = activity
                });
            }

            /// <summary>Shortens or drops the last stays so the person can reach a district by the given time.</summary>
            public void CutBefore(GameTime arrival, int district)
            {
                for (int i = Segments.Count - 1; i >= 0; i--)
                {
                    Whereabouts segment = Segments[i];
                    GameTime latestDeparture = arrival.AddMinutes(-PlaceBank.TravelMinutes(segment.District, district));
                    if (segment.End <= latestDeparture)
                    {
                        return;
                    }

                    if (latestDeparture - segment.Start >= 5)
                    {
                        segment.End = latestDeparture;
                        return;
                    }

                    Segments.RemoveAt(i);
                }
            }
        }
    }
}
