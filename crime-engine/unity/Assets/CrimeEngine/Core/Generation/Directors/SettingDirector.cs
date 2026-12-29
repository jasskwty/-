using System;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>Decides the date, the weather, who or what the crime was committed against, and where.</summary>
    internal static class SettingDirector
    {
        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("setting");
            CaseFile file = c.File;
            file.CrimeDate = new DateTime(2026, 1, 1).AddDays(random.Range(0, 365));
            c.Calendar = new CaseCalendar(file.CrimeDate);
            file.CaseNumber = random.Range(100, 1000) + "/" + file.CrimeDate.Year;

            int weather = random.Range(0, 100);
            file.IsRaining = weather < 50;
            file.Weather = weather < 50 ? "أمطار متفرقة ورطوبة عالية" : weather < 80 ? "ضباب كثيف" : "سماء صافية ورياح خفيفة";

            CreateSubject(c, random);
            CreateScene(c, random);
            CreateInstitutions(c);
        }

        private static void CreateSubject(CaseComposition c, DeterministicRandom random)
        {
            CaseConcept concept = c.Concept;
            var subject = new CaseSubject();
            bool person = ConceptRules.SubjectIsPerson(concept.Category, concept.Environment);
            if (person)
            {
                subject.Kind = concept.Category == CrimeCategory.Homicide ? SubjectKind.Deceased
                    : concept.Category == CrimeCategory.Assault ? SubjectKind.Injured
                    : SubjectKind.Owner;
                subject.Gender = random.Chance(0.6) ? Gender.Male : Gender.Female;
                subject.Name = random.Pick(NameBank.Given(subject.Gender)) + " " + random.Pick(NameBank.FamilyNames);
                subject.Age = random.Range(46, 67);
            }
            else
            {
                subject.Kind = SubjectKind.Institution;
            }

            switch (concept.Environment)
            {
                case EnvironmentKind.JewelryStore:
                    subject.BusinessName = random.Pick(NameBank.JewelryNames);
                    subject.Occupation = subject.G("صاحب ", "صاحبة ") + subject.BusinessName;
                    break;
                case EnvironmentKind.Warehouse:
                    subject.BusinessName = random.Pick(NameBank.WarehouseNames);
                    subject.Occupation = subject.G("مدير عمليات التخزين في ", "مديرة عمليات التخزين في ") + subject.BusinessName;
                    break;
                default:
                    subject.BusinessName = random.Pick(NameBank.BusinessNames);
                    subject.Occupation = subject.G("رئيس مجلس إدارة ", "رئيسة مجلس إدارة ") + subject.BusinessName;
                    break;
            }

            if (!person)
            {
                subject.Name = subject.BusinessName;
                subject.Occupation = null;
                subject.Summary = "منشأة تعمل في " + c.File.City + " منذ أكثر من عشر سنوات، ولم يُسجل عليها بلاغ سابق.";
            }
            else
            {
                subject.Summary = $"{subject.Occupation}، {subject.G("يبلغ", "تبلغ")} من العمر {subject.Age} عاماً.";
            }

            c.File.Subject = subject;
        }

        private static void CreateScene(CaseComposition c, DeterministicRandom random)
        {
            EnvironmentKind environment = c.Concept.Environment;
            CaseSubject subject = c.Subject;
            int district = environment == EnvironmentKind.Warehouse ? 3 : random.Range(0, PlaceBank.Districts.Length);
            string name;
            switch (environment)
            {
                case EnvironmentKind.VillaStudy: name = "فيلا " + subject.Name; break;
                case EnvironmentKind.Apartment: name = "شقة " + subject.Name; break;
                case EnvironmentKind.CorporateOffice: name = "مكتب الإدارة، " + subject.BusinessName; break;
                default: name = subject.BusinessName; break;
            }

            c.Scene = new Location
            {
                Id = CaseComposition.SceneId,
                Name = name,
                Address = Address(random, district),
                District = district,
                Environment = environment,
                IsCrimeScene = true,
                VariationSeed = random.Range(0, 100000)
            };
            c.File.Locations.Add(c.Scene);
        }

        private static void CreateInstitutions(CaseComposition c)
        {
            AddInstitution(c, KnownPlaces.Headquarters, "إدارة المباحث الجنائية", EnvironmentKind.Headquarters);
            AddInstitution(c, KnownPlaces.Interrogation, "غرفة التحقيق رقم 2", EnvironmentKind.InterrogationRoom);
            AddInstitution(c, KnownPlaces.Laboratory, "المختبر الجنائي المركزي", EnvironmentKind.ForensicsLab);
            AddInstitution(c, KnownPlaces.Prosecutor, "مكتب النيابة العامة", EnvironmentKind.ProsecutorOffice);
        }

        private static void AddInstitution(CaseComposition c, string id, string name, EnvironmentKind environment)
        {
            c.File.Locations.Add(new Location
            {
                Id = id,
                Name = name,
                Address = "مجمع العدالة، " + PlaceBank.Districts[1],
                District = 1,
                Environment = environment
            });
        }

        public static string Address(DeterministicRandom random, int district)
        {
            return random.Pick(PlaceBank.StreetNames) + "، " + PlaceBank.Districts[district];
        }
    }
}
