using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Writes the records a warrant can bring in. Every line is computed from the true whereabouts, so a record can
    /// break a lie but never contradict the truth.
    /// </summary>
    internal static class RecordsDirector
    {
        public static void Run(CaseComposition c)
        {
            AddRoadCameras(c);
            foreach (Character person in c.File.Characters.ToList())
            {
                AddAlibiRecord(c, person);
                AddPhoneRecord(c, person);
                AddBankRecord(c, person);
            }

            AddWiretaps(c);
        }

        public static string AlibiRefutedText(Character p)
        {
            return $"حجة غياب {p.Name} غير صحيحة.";
        }

        public static string AbsenceText(Character p, string placeName)
        {
            return $"{p.Name} {p.G("كان", "كانت")} في {placeName} وقت الواقعة.";
        }

        private static void AddRoadCameras(CaseComposition c)
        {
            var lines = new List<KeyValuePair<GameTime, string>>();
            Character culprit = c.Culprit;
            GameTime approach = c.PlanOf(culprit).ArrivedAtScene.AddMinutes(-4);
            string district = PlaceBank.Districts[c.Scene.District];
            EvidenceItem record = c.Deliver(WarrantKind.SurveillanceFootage, null, EvidenceModels.UsbDrive, "تقرير كاميرات الطريق", string.Empty,
                "التقرير يغطي الشوارع المحيطة وأجزاء من بقية المدينة في الساعات القريبة من الواقعة.", 3);

            lines.Add(Line(approach, $"المركبة المسجلة باسم {culprit.Name} تدخل {district} وتتجه نحو الموقع."));
            record.Shows(c.Establish(FactKind.PresenceAtScene, culprit, PresenceDirector.PresenceText(culprit)), 0.5)
                .Shows(c.Establish(FactKind.AlibiRefuted, culprit, AlibiRefutedText(culprit)), 0.7)
                .Logs(culprit, CaseComposition.RoadPrefix + c.Scene.District, approach);

            if (c.Accomplice != null)
            {
                Character helper = c.Accomplice;
                GameTime waiting = c.PlanOf(helper).ArrivedAtScene.AddMinutes(5);
                lines.Add(Line(waiting, $"المركبة المسجلة باسم {helper.Name} متوقفة قرب الموقع والمحرك يعمل، وبقيت أكثر من ربع ساعة."));
                record.Shows(c.Establish(FactKind.AccompliceLink, helper, PresenceDirector.AccompliceText(c)), 0.6)
                    .Shows(c.Establish(FactKind.AlibiRefuted, helper, AlibiRefutedText(helper)), 0.7)
                    .Logs(helper, CaseComposition.OutsideSceneId, waiting);
            }

            foreach (Character innocent in c.Innocents)
            {
                CharacterPlan plan = c.PlanOf(innocent);
                if (plan.Mode == AlibiMode.HiddenPlace)
                {
                    GameTime seen = c.CrimeTime.AddMinutes(-57);
                    lines.Add(Line(seen, $"المركبة المسجلة باسم {innocent.Name} تسير في {PlaceBank.Districts[plan.Secret.District]}."));
                    record.Shows(c.Known(FactKind.SuspiciousCircumstance, innocent), 0.8)
                        .Logs(innocent, CaseComposition.RoadPrefix + plan.Secret.District, seen);
                }
                else if (plan.Mode == AlibiMode.TruePublic)
                {
                    GameTime seen = c.CrimeTime.AddMinutes(-72);
                    lines.Add(Line(seen, $"المركبة المسجلة باسم {innocent.Name} قرب {plan.Place.Name}."));
                    record.Shows(c.Establish(FactKind.AbsenceFromScene, innocent, AbsenceText(innocent, plan.Place.Name)), 0.4)
                        .Logs(innocent, CaseComposition.RoadPrefix + plan.Place.District, seen);
                }
            }

            record.Description = Compose($"مراجعة كاميرات الطريق، {c.Calendar.Date(c.CrimeTime)}:", lines);
        }

        private static void AddAlibiRecord(CaseComposition c, Character person)
        {
            CharacterPlan plan = c.PlanOf(person);
            GameTime crime = c.CrimeTime;
            switch (plan.Mode)
            {
                case AlibiMode.TruePublic:
                {
                    GameTime entered = crime.AddMinutes(-70);
                    GameTime left = person.TrueWhereabouts.First(w => w.PlaceId == plan.Place.Id).End;
                    plan.AlibiRecord = c.Deliver(WarrantKind.AlibiRecords, person.Id, EvidenceModels.Document, $"إفادة {plan.Place.Name}",
                            $"راجعنا {plan.Place.RecordSystem}. حضور {person.Name} مؤكد من {CaseCalendar.Clock(entered)} حتى {CaseCalendar.Clock(left)} دون انقطاع.",
                            "الإفادة مختومة ومرفق بها نسخة من السجل.", 2)
                        .Shows(c.Establish(FactKind.AbsenceFromScene, person, AbsenceText(person, plan.Place.Name)), 0.95)
                        .Logs(person, plan.Place.Id, crime);
                    break;
                }

                case AlibiMode.HiddenPlace:
                {
                    SecretDefinition secret = plan.Secret;
                    if (secret.Kind == SecretKind.LeftPost)
                    {
                        plan.AlibiRecord = c.Deliver(WarrantKind.AlibiRecords, person.Id, EvidenceModels.Document, "سجل جولات الحراسة",
                                $"نقاط المرور المسجلة تنقطع بين {CaseCalendar.Clock(crime.AddMinutes(-60))} و{CaseCalendar.Clock(crime.AddMinutes(60))}. لم يكن أحد عند البوابة.",
                                "آخر توقيع قبل الانقطاع مكتوب على عجل.", 2)
                            .Shows(c.Known(FactKind.SuspiciousCircumstance, person), 0.9)
                            .Logs(person, c.Scene.Id, crime, false);
                    }

                    plan.RevisedAlibiRecord = c.Deliver(WarrantKind.AlibiRecords, person.Id, EvidenceModels.Document, $"إفادة {secret.PlaceName}",
                            $"راجعنا {secret.RecordSystem}. حضور {person.Name} مؤكد من {CaseCalendar.Clock(crime.AddMinutes(-55))} حتى {CaseCalendar.Clock(crime.AddMinutes(45))}.",
                            "طُلب منا حفظ خصوصية المعلومة ما لم تكن لازمة للقضية.", 2)
                        .Shows(c.Known(FactKind.AbsenceFromScene, person), 0.95)
                        .Shows(plan.SecretExplained, 0.8)
                        .Logs(person, TimelineDirector.HiddenPlaceId(secret), crime);
                    break;
                }

                case AlibiMode.FalsePublic:
                {
                    Fact refuted = c.Establish(FactKind.AlibiRefuted, person, AlibiRefutedText(person));
                    string text = plan.ShowedUpEarly
                        ? $"راجعنا {plan.Place.RecordSystem}. آخر ظهور ل{person.Name} كان عند {CaseCalendar.Clock(plan.LeftClaimedPlaceAt)}، ثم خروج بلا عودة."
                        : $"راجعنا {plan.Place.RecordSystem}. لا يوجد أي أثر لحضور {person.Name} في ذلك المساء.";
                    plan.AlibiRecord = c.Deliver(WarrantKind.AlibiRecords, person.Id, EvidenceModels.Document, $"إفادة {plan.Place.Name}",
                            text, "الإفادة مختومة ومرفق بها نسخة من السجل.", 2)
                        .Shows(refuted, 0.95)
                        .Logs(person, plan.Place.Id, crime, false);
                    if (plan.ShowedUpEarly)
                    {
                        plan.AlibiRecord.Logs(person, plan.Place.Id, plan.LeftClaimedPlaceAt.AddMinutes(-3));
                    }

                    break;
                }
            }
        }

        private static void AddPhoneRecord(CaseComposition c, Character person)
        {
            CharacterPlan plan = c.PlanOf(person);
            GameTime crime = c.CrimeTime;
            var lines = new List<KeyValuePair<GameTime, string>>();
            var remarks = new List<string>();
            EvidenceItem record = c.Deliver(WarrantKind.PhoneRecords, person.Id, EvidenceModels.Document, "كشف اتصالات " + person.Name, string.Empty,
                "الكشف صادر عن شركة الاتصالات ومطابق للأصل.", 4);

            if (person == c.Culprit)
            {
                lines.Add(Line(c.ContactTime, $"مكالمة صادرة إلى {(c.Subject.IsPerson ? c.Subject.Name : "الهاتف الداخلي للموقع")}، أربع دقائق."));
                record.Shows(c.Known(FactKind.SuspiciousCircumstance, person), 0.9);
                string from = CaseCalendar.Clock(plan.ArrivedAtScene.AddMinutes(-2));
                remarks.Add($"قياس الإشارة يضع الهاتف داخل نطاق الموقع ابتداءً من {from} حتى ما بعد الواقعة.");
                record.Shows(c.Known(FactKind.PresenceAtScene, person), 0.5)
                    .Shows(c.Known(FactKind.AlibiRefuted, person), 0.75)
                    .Logs(person, c.Scene.Id, crime);
                if (c.Motive.PhoneLine != null)
                {
                    remarks.Add(c.Motive.PhoneLine);
                    record.Shows(c.Known(FactKind.MotiveEstablished, person), 0.6);
                }

                if (c.Accomplice != null)
                {
                    lines.Add(Line(crime.AddMinutes(-9), $"رسالة إلى {c.Accomplice.Name}: «{c.Accomplice.G("ابقَ", "ابقي")} مكانك حتى أخرج»."));
                    record.Shows(c.Known(FactKind.AccompliceLink, c.Accomplice), 0.7);
                }
            }
            else if (person == c.Accomplice)
            {
                lines.Add(Line(crime.AddMinutes(-9), $"رسالة واردة من {c.Culprit.Name}: «{person.G("ابقَ", "ابقي")} مكانك حتى أخرج»."));
                remarks.Add("قياس الإشارة يضع الهاتف في الشارع المحاذي للموقع وقت الواقعة.");
                record.Shows(c.Known(FactKind.AccompliceLink, person), 0.75)
                    .Shows(c.Known(FactKind.AlibiRefuted, person), 0.75)
                    .Logs(person, CaseComposition.OutsideSceneId, crime);
            }
            else
            {
                Whereabouts there = person.TrueWhereabouts.First(w => w.Contains(crime));
                bool hidden = plan.Mode == AlibiMode.HiddenPlace;
                bool distinguishable = there.District != c.Scene.District;
                if (distinguishable)
                {
                    remarks.Add(hidden
                        ? $"قياس الإشارة يضع الهاتف في {PlaceBank.Districts[there.District]} وقت الواقعة، لا في المكان المذكور في الإفادة."
                        : $"قياس الإشارة يضع الهاتف في {PlaceBank.Districts[there.District]} وقت الواقعة.");
                    record.Shows(c.Establish(FactKind.AbsenceFromScene, person, AbsenceText(person, there.PlaceName)), 0.6)
                        .Logs(person, there.PlaceId, crime);
                }
                else
                {
                    remarks.Add("البرج نفسه يغطي الموقع والحي المحيط به، فلا يُستفاد منه في تحديد المكان.");
                }

                if (hidden)
                {
                    record.Shows(c.Known(FactKind.SuspiciousCircumstance, person), 0.7);
                }

                MotiveScript decoy = DecoyScript(c, person);
                if (decoy?.PhoneLine != null)
                {
                    remarks.Add(decoy.PhoneLine);
                    record.Shows(c.Known(FactKind.MotiveEstablished, person), 0.5);
                }

                lines.Add(Line(crime.AddMinutes(-140), "مكالمة عائلية قصيرة."));
            }

            record.Description = Compose($"سجل يوم {c.Calendar.Date(c.CrimeTime)}:", lines) + string.Concat(remarks.Select(r => "\n• " + r));
        }

        private static void AddBankRecord(CaseComposition c, Character person)
        {
            var lines = new List<string>();
            EvidenceItem record = c.Deliver(WarrantKind.BankRecords, person.Id, EvidenceModels.Document, "كشف حساب " + person.Name, string.Empty,
                "الكشف يغطي آخر اثني عشر شهراً.", 5);

            if (person == c.Culprit)
            {
                if (c.Motive.BankLine != null)
                {
                    lines.Add(c.Motive.BankLine);
                    record.Shows(c.Known(FactKind.MotiveEstablished, person), 0.7);
                    if (c.Motive.RevealsSecondCrime)
                    {
                        record.Shows(c.Known(FactKind.SecondaryCrimeLink, person), 0.75);
                    }
                }

                lines.Add(MeansPayment(c));
                record.Shows(c.Known(FactKind.MeansLinked, person), 0.45);
                if (c.Accomplice != null)
                {
                    lines.Add($"تحويل إلى {c.Accomplice.Name} صباح يوم الواقعة، بلا وصف.");
                    record.Shows(c.Known(FactKind.AccompliceLink, c.Accomplice), 0.65);
                }

                if (c.Storage != null)
                {
                    lines.Add($"خصم شهري ثابت لصالح مجمع التخزين الذاتي ({c.Storage.Name}).");
                    record.Shows(c.Known(FactKind.HiddenLocation, null), 1.0);
                }
            }
            else if (person == c.Accomplice)
            {
                lines.Add($"تحويل وارد من {c.Culprit.Name} صباح يوم الواقعة، ومبلغه يساوي راتب ثلاثة أشهر.");
                record.Shows(c.Known(FactKind.AccompliceLink, person), 0.7);
                record.Shows(c.Establish(FactKind.MotiveEstablished, person, $"{person.G("تلقّى", "تلقّت")} {person.Name} مبلغاً مقابل المساعدة."), 0.7);
            }
            else
            {
                CharacterPlan plan = c.PlanOf(person);
                MotiveScript decoy = DecoyScript(c, person);
                if (decoy?.BankLine != null)
                {
                    lines.Add(decoy.BankLine);
                    record.Shows(c.Known(FactKind.MotiveEstablished, person), 0.5);
                }

                if (plan.Secret?.Kind == SecretKind.HiddenLoan)
                {
                    lines.Add("أقساط شهرية منتظمة تُسدد في موعدها منذ عام.");
                    record.Shows(plan.SecretExplained, 0.6);
                }

                if (plan.Secret?.Kind == SecretKind.SecondJob)
                {
                    lines.Add($"راتب ثانٍ أسبوعي من {plan.Secret.PlaceName}.");
                    record.Shows(plan.SecretExplained, 0.6);
                }

                if (lines.Count == 0)
                {
                    lines.Add("إيداعات ومصروفات معتادة. لا حركة غير مبررة.");
                }
            }

            record.Description = "ملخص الكشف:" + string.Concat(lines.Select(l => "\n• " + l));
        }

        private static string MeansPayment(CaseComposition c)
        {
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                case CrimeCategory.Assault:
                    return "عملية شراء ببطاقة من متجر معدات قبل الواقعة بيومين: قفازات ومذيب تنظيف صناعي.";
                case CrimeCategory.Burglary:
                    return "عربون وارد من تاجر قطع مستعملة قبل الواقعة بيوم، بوصف «على الحساب».";
                case CrimeCategory.Narcotics:
                    return "دفعات من شركة نقل لا نشاط معلن لها، آخرها قبل الواقعة بيوم.";
                default:
                    return "تحويل وارد من الجهة المستفيدة نفسها بعد ثلاث دقائق من آخر تحويل في المكتب.";
            }
        }

        private static void AddWiretaps(CaseComposition c)
        {
            Character p = c.Culprit;
            string text;
            if (c.Accomplice != null)
            {
                text = $"مكالمة قصيرة مع {c.Accomplice.Name}: «لا {c.Accomplice.G("تتكلم", "تتكلمي")} مع أحد. إن سألوك فأنت كنت في مكانك طوال الليل».";
            }
            else if (c.Storage != null)
            {
                text = $"مكالمة مع إدارة مجمع التخزين: «أريد أن أنهي عقد {c.Storage.Name} اليوم، ولا أحتاج إلى من يفتحها غيري».";
            }
            else
            {
                text = "مكالمة مع شخص مقرّب: «إن سألوك، فأنا كنت في مكاني تلك الليلة. لا تزد كلمة».";
            }

            EvidenceItem record = c.Deliver(WarrantKind.Wiretap, p.Id, EvidenceModels.UsbDrive, "تفريغ مراقبة اتصالات " + p.Name,
                text, "التسجيل واضح، والصوتان متمايزان.", 14);
            record.Shows(c.Known(FactKind.SuspiciousCircumstance, p), 0.8).Shows(c.Known(FactKind.AlibiRefuted, p), 0.6);
            if (c.Accomplice != null)
            {
                record.Shows(c.Known(FactKind.AccompliceLink, c.Accomplice), 0.75);
            }

            if (c.Storage != null)
            {
                record.Shows(c.Known(FactKind.HiddenLocation, null), 1.0);
            }

            if (c.Accomplice != null)
            {
                EvidenceItem other = c.Deliver(WarrantKind.Wiretap, c.Accomplice.Id, EvidenceModels.UsbDrive, "تفريغ مراقبة اتصالات " + c.Accomplice.Name,
                    $"مكالمة صادرة إلى {p.Name}: «لم أتفق معك على هذا. كان الكلام عن دقائق ثم نرحل».",
                    "نبرة الصوت مضطربة، والمكالمة انقطعت من الطرف الآخر.", 14);
                other.Shows(c.Known(FactKind.AccompliceLink, c.Accomplice), 0.8).Shows(c.Known(FactKind.SuspiciousCircumstance, p), 0.6);
            }
        }

        public static MotiveScript DecoyScript(CaseComposition c, Character person)
        {
            MotiveKind? kind = c.PlanOf(person).RedHerringMotive;
            return kind.HasValue ? MotiveScripts.Build(kind.Value, person, c.Subject, c.Concept.Category) : null;
        }

        private static KeyValuePair<GameTime, string> Line(GameTime time, string text)
        {
            return new KeyValuePair<GameTime, string>(time, text);
        }

        private static string Compose(string header, List<KeyValuePair<GameTime, string>> lines)
        {
            return header + string.Concat(lines.OrderBy(l => l.Key.Minutes).Select(l => "\n• " + CaseCalendar.Clock(l.Key) + ": " + l.Value));
        }
    }
}
