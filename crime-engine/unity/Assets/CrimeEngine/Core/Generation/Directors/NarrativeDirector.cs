using System.Collections.Generic;
using System.Linq;
using System.Text;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Writes the documents that frame the case: the call, the patrol report and the briefing before play, and the
    /// confession and the reconstruction after it.
    /// </summary>
    internal static class NarrativeDirector
    {
        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("narrative");
            c.File.Title = Title(c, random);
            c.File.EmergencyCallTranscript = EmergencyCall(c);
            c.File.FirstResponderReport = FirstResponderReport(c);
            c.File.Briefing = Briefing(c);
            AddEvents(c);
            c.Truth.Confession = Confession(c);
            AddConfessionStatements(c);
            c.Truth.Timeline = c.Truth.Timeline.OrderBy(e => e.Time.Minutes).ToList();
            c.Truth.Reconstruction = Reconstruction(c);
        }

        private static string Title(CaseComposition c, DeterministicRandom random)
        {
            string district = PlaceBank.Districts[c.Scene.District];
            var options = new List<string> { "ليلة في " + district };
            if (c.File.IsRaining)
            {
                options.Add("مطر على " + district);
            }

            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                    options.AddRange(new[] { "الضوء الذي بقي مشتعلاً", "الباب الموارب", "ساعة بلا شهود", "آخر من رأى " + c.Subject.ShortName });
                    break;
                case CrimeCategory.Assault:
                    options.AddRange(new[] { "صوت في العتمة", "نصف إفادة", "الباب الموارب" });
                    break;
                case CrimeCategory.Burglary:
                    options.AddRange(new[] { "الخزنة المفتوحة", "قائمة المفقودات", "قبل ساعة الافتتاح" });
                    break;
                case CrimeCategory.Narcotics:
                    options.AddRange(new[] { "شاحنة بلا إذن", "حمولة زائدة", "الرصيف الأخير" });
                    break;
                default:
                    options.AddRange(new[] { "آخر تحويل", "الفرق المفقود", "أرقام لا تنام" });
                    break;
            }

            return random.Pick(options);
        }

        private static string EmergencyCall(CaseComposition c)
        {
            Character r = c.Reporter;
            CaseSubject s = c.Subject;
            string caller = r.G("المتصل", "المتصلة");
            var text = new StringBuilder();
            void Operator(string line) => text.Append("غرفة العمليات: ").Append(line).Append('\n');
            void Caller(string line) => text.Append(caller).Append(": ").Append(line).Append('\n');

            Operator("غرفة العمليات، كيف نساعدك؟");
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                    Caller($"أنا في {c.Scene.Name}. {s.ShortName} على الأرض ولا {s.G("يتحرك", "تتحرك")}. أرسلوا أحداً، أرجوكم.");
                    Operator($"الإسعاف في الطريق. هل {s.G("يتنفس", "تتنفس")}؟");
                    Caller("لا أعرف. لا أظن ذلك.");
                    break;
                case CrimeCategory.Assault:
                    Caller($"أنا في {c.Scene.Name}. {s.ShortName} {s.G("مصاب وفاقد", "مصابة وفاقدة")} الوعي، {s.G("لكنه يتنفس", "لكنها تتنفس")}.");
                    Operator(r.G("الإسعاف في الطريق. لا تحرّك أحداً من مكانه.", "الإسعاف في الطريق. لا تحرّكي أحداً من مكانه."));
                    Caller("أسرعوا. لا أعرف منذ متى حدث هذا.");
                    break;
                case CrimeCategory.Burglary:
                    Caller($"أنا في {c.Scene.Name}. وصلت الآن، والخزنة مفتوحة. هناك من دخل المكان.");
                    Operator("هل ما زال هناك أحد في الداخل؟");
                    Caller("لا أظن. المكان هادئ تماماً.");
                    break;
                case CrimeCategory.Narcotics:
                    Caller($"أنا في {c.Scene.Name}. شاحنة خرجت في الليل بلا إذن، وهناك صندوق لا يشبه بقية الصناديق.");
                    Operator("هل فُتح الصندوق؟");
                    Caller("لا. رأيت القاع فقط، وفضلت أن أتصل بكم.");
                    break;
                default:
                    Caller($"أتصل من {c.Scene.Name}. اختفى مبلغ كبير من الحساب الليلة الماضية، والتحويل خرج من داخل المكتب.");
                    Operator("هل أُبلغ البنك؟");
                    Caller("نعم، قالوا إن التحويل تم بكلمة مرور صحيحة.");
                    break;
            }

            if (c.Concept.Deception == DeceptionKind.FalseReport)
            {
                Operator(r.G("هل رأيت أحداً غيرك في المكان؟", "هل رأيتِ أحداً غيرك في المكان؟"));
                Caller("نعم. شخص يركض نحو البوابة الخلفية. كان ملثماً.");
            }

            Operator(r.G("لا تلمس شيئاً وابقَ في مكان آمن. ما اسمك؟", "لا تلمسي شيئاً وابقي في مكان آمن. ما اسمك؟"));
            Caller($"{r.Name}، {r.Relation}.");
            return text.ToString().TrimEnd('\n');
        }

        private static string FirstResponderReport(CaseComposition c)
        {
            GameTime arrival = c.File.ReportedAt.AddMinutes(11);
            var lines = new List<string>
            {
                $"وصلت الدورية إلى {c.Scene.Name} ({c.Scene.Address}) عند {CaseCalendar.Clock(arrival)}.",
                $"{c.Reporter.G("استقبلنا", "استقبلتنا")} {c.Reporter.Name}، {c.Reporter.Relation}. قُدّم البلاغ عند {CaseCalendar.Clock(c.File.ReportedAt)}."
            };

            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                    lines.Add($"أكد المسعفون وفاة {c.Subject.Name}. لم يُنقل شيء من مكانه بعد وصولنا.");
                    break;
                case CrimeCategory.Assault:
                    lines.Add($"{c.Subject.G("نُقل", "نُقلت")} {c.Subject.Name} إلى مستشفى المرسى العام في حالة مستقرة. الإفادة غير ممكنة حالياً.");
                    break;
                case CrimeCategory.Burglary:
                    lines.Add("الخزنة مفتوحة وبعض الأماكن مفتشة بعناية. لا أحد في الموقع عند وصولنا.");
                    break;
                case CrimeCategory.Narcotics:
                    lines.Add("المستودع مغلق من الداخل باستثناء بوابة التحميل. صندوق واحد معزول عن البقية.");
                    break;
                default:
                    lines.Add("لا آثار عنف في المكان. الأجهزة مغلقة، ومُنع استخدامها حتى وصول المختصين.");
                    break;
            }

            switch (c.Concept.Deception)
            {
                case DeceptionKind.StagedBurglary:
                    lines.Add("زجاج النافذة مكسور، والانطباع الأول أن أحداً اقتحم المكان من الخارج.");
                    break;
                case DeceptionKind.StagedAccident:
                    lines.Add("الأرضية مبللة قرب الموضع، والانطباع الأول سقوط عرضي.");
                    break;
                case DeceptionKind.AlteredClock:
                    lines.Add(c.Concept.Category == CrimeCategory.Fraud
                        ? $"الكشف الأولي من الجهاز يضع التحويل عند {CaseCalendar.Clock(c.CrimeTime.AddMinutes(-70))}."
                        : $"ساعة الحائط متوقفة عند {CaseCalendar.Clock(c.CrimeTime.AddMinutes(-70))}.");
                    break;
                case DeceptionKind.FalseReport:
                    lines.Add("مشطنا البوابة الخلفية بحثاً عن الشخص الملثم الوارد في البلاغ، ولم نعثر على أحد.");
                    break;
            }

            lines.Add($"أُغلق الموقع وسُلّم إلى المباحث. الطقس: {c.File.Weather}.");
            return string.Join("\n", lines);
        }

        private static string Briefing(CaseComposition c)
        {
            CaseSubject s = c.Subject;
            string where = c.Scene.Name == s.BusinessName ? "في مقر العمل" : "في " + c.Scene.Name;
            string what;
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                    what = $"{s.Name}، {s.Occupation}، {s.G("وُجد متوفى", "وُجدت متوفاة")} {where}.";
                    break;
                case CrimeCategory.Assault:
                    what = $"{s.Name}، {s.Occupation}، {s.G("تعرّض", "تعرّضت")} لاعتداء {where}. الحالة مستقرة.";
                    break;
                case CrimeCategory.Burglary:
                    what = $"اختفت مقتنيات ذات قيمة من {c.Scene.Name}. من فعلها كان يعرف ما يريد.";
                    break;
                case CrimeCategory.Narcotics:
                    what = $"اشتباه في مرور مواد محظورة عبر {c.Scene.Name}. شاحنة واحدة خرجت ليلاً بلا إذن.";
                    break;
                default:
                    what = $"مبلغ كبير خرج من حسابات {s.BusinessName} بتحويل واحد نُفذ من داخل المكتب.";
                    break;
            }

            string people = ArabicNumber.Join(c.File.Characters.Select(p => p.Name));
            return what + "\n"
                   + $"حول القضية {ArabicNumber.Count(c.File.Characters.Count, "شخص", "شخصان", "أشخاص", "شخصاً")}: {people}. لكل منهم صلة بالمكان، ولا أحد منهم متهم حتى الآن.\n"
                   + "لا تفتيش لمسكن ولا كشف لحساب ولا قبض إلا بمذكرة من النيابة، والمذكرة تحتاج إلى قرينة مادية لا إلى شعور.\n"
                   + "ابدأ بالموقع. ما لا يُوثّق بالصورة قبل رفعه يفقد من قيمته أمام المحكمة.";
        }

        private static void AddEvents(CaseComposition c)
        {
            Character p = c.Culprit;
            CharacterPlan plan = c.PlanOf(p);
            if (plan.ShowedUpEarly)
            {
                c.AddEvent(plan.LeftClaimedPlaceAt, plan.Place.Id,
                    $"{p.G("غادر", "غادرت")} {p.Name} {plan.Place.Name} بعد أن {p.G("حرص على أن يراه", "حرصت على أن يراها")} الناس.", p);
            }

            c.AddEvent(plan.ArrivedAtScene, c.Scene.Id, $"{p.G("وصل", "وصلت")} {p.Name} إلى {c.Scene.Name}.", p);
            if (c.Accomplice != null)
            {
                Character helper = c.Accomplice;
                c.AddEvent(c.PlanOf(helper).ArrivedAtScene, CaseComposition.OutsideSceneId,
                    $"{helper.G("وقف", "وقفت")} {helper.Name} خارج الموقع {helper.G("ليراقب", "لتراقب")} الطريق.", helper);
            }

            c.AddEvent(c.CrimeTime, c.Scene.Id, CrimeEvent(c), p);
            if (!(p == c.Reporter && TimelineDirector.ReportedSameNight(c)))
            {
                c.AddEvent(plan.LeftScene, c.Scene.Id, $"{p.G("خرج", "خرجت")} {p.Name} من الموقع.", p);
            }

            if (c.Concept.Deception != DeceptionKind.FalseReport)
            {
                c.AddEvent(c.File.ReportedAt, c.Scene.Id, $"{c.Reporter.G("اتصل", "اتصلت")} {c.Reporter.Name} بغرفة العمليات.", c.Reporter);
            }
        }

        private static string CrimeEvent(CaseComposition c)
        {
            Character p = c.Culprit;
            CaseSubject s = c.Subject;
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                    return $"{p.G("ارتكب", "ارتكبت")} {p.Name} الجريمة. الوسيلة: {c.Truth.MethodText}.";
                case CrimeCategory.Assault:
                    return $"{p.G("اعتدى", "اعتدت")} {p.Name} على {s.Name}. الوسيلة: {c.Truth.MethodText}.";
                case CrimeCategory.Burglary:
                    return $"{p.G("أفرغ", "أفرغت")} {p.Name} الخزنة. الوسيلة: {c.Truth.MethodText}.";
                case CrimeCategory.Narcotics:
                    return $"{p.G("أخرج", "أخرجت")} {p.Name} الشاحنة من البوابة. الوسيلة: {c.Truth.MethodText}.";
                default:
                    return $"{p.G("نفّذ", "نفّذت")} {p.Name} التحويل الأخير. الوسيلة: {c.Truth.MethodText}.";
            }
        }

        private static string Confession(CaseComposition c)
        {
            CaseSubject s = c.Subject;
            string deed;
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                    deed = "قلت لنفسي إنني سأذهب لأتكلم فقط، لكنني اشتريت القفازات قبلها بيومين. كنت أعرف. وفي لحظة واحدة انتهى كل شيء.";
                    break;
                case CrimeCategory.Assault:
                    deed = $"أردت أن أخيف {s.ShortName}، لا أكثر. "
                           + (c.Truth.ReporterIsCulprit ? "حين رأيت ما حدث خفت، فاتصلت بكم كأنني وصلت للتو." : "حين رأيت ما حدث هربت.")
                           + $" ومنذ تلك الليلة وأنا أدعو أن {s.G("يفيق", "تفيق")}.";
                    break;
                case CrimeCategory.Burglary:
                    deed = "كنت أعرف المكان وأعرف متى يفرغ. دقائق معدودة، ثم خرجت كأنني لم أكن.";
                    break;
                case CrimeCategory.Narcotics:
                    deed = "كانت شحنة واحدة في البداية، ثم صارت كل شهر. تلك الليلة لم أملك وقتاً لأجهّز إذن الخروج.";
                    break;
                default:
                    deed = "بدأ الأمر بمبلغ صغير لم ينتبه له أحد. تلك الليلة نفذت التحويل الأخير وحذفت السجل.";
                    break;
            }

            string trick;
            switch (c.Concept.Deception)
            {
                case DeceptionKind.WipedScene: trick = "مسحت كل ما لمسته، أو هكذا ظننت."; break;
                case DeceptionKind.StagedBurglary: trick = "كسرت النافذة لتظنوا أن أحداً جاء من الخارج."; break;
                case DeceptionKind.StagedAccident: trick = "رتبت المكان ليبدو سقوطاً. ظننت أن أحداً لن يدقق."; break;
                case DeceptionKind.PlantedEvidence: trick = "تركت القلم هناك لتنظروا إلى غيري. هذا أكثر ما أخجل منه."; break;
                case DeceptionKind.AlteredClock: trick = "غيّرت الساعة لتطابق حجتي."; break;
                default: trick = "لم يكن هناك شخص ملثم. اخترعته وأنا أتصل بكم."; break;
            }

            string helper = c.Accomplice == null
                ? "لم يساعدني أحد."
                : $"{c.Accomplice.FirstName} {c.Accomplice.G("كان ينتظر", "كانت تنتظر")} في الخارج، ولم {c.Accomplice.G("يدخل", "تدخل")}.";
            return $"كفى. لا أستطيع أن أحمل هذا أكثر. {c.Motive.Why} {deed} {trick} {helper}";
        }

        private static void AddConfessionStatements(CaseComposition c)
        {
            Statement confession = c.Say(c.Culprit, TopicKind.FinalAccount, $"كل شيء أمامك الآن. {c.Culprit.G("أخبرني", "أخبريني")} بما حدث.", c.Truth.Confession);
            confession.IsInitiallyAvailable = false;
            confession.RevealedFactIds.Add(c.Known(FactKind.PresenceAtScene, c.Culprit).Id);
            confession.RevealedFactIds.Add(c.Known(FactKind.MeansLinked, c.Culprit).Id);
            confession.RevealedFactIds.Add(c.Known(FactKind.MotiveEstablished, c.Culprit).Id);
            if (c.Accomplice == null)
            {
                return;
            }

            Character helper = c.Accomplice;
            Fact link = c.Known(FactKind.AccompliceLink, helper);
            confession.RevealedFactIds.Add(link.Id);
            Statement second = c.Say(helper, TopicKind.FinalAccount, "انتهى وقت الصمت. ما دورك بالضبط؟",
                $"أخذت المال ووقفت في الخارج. عرفت أن شيئاً سيئاً يحدث حين {c.Culprit.G("تأخر", "تأخرت")} {c.Culprit.FirstName}، ولم أفعل شيئاً. كان عليّ أن أتصل بكم تلك الليلة.");
            second.IsInitiallyAvailable = false;
            second.RevealedFactIds.Add(link.Id);
            second.RevealedFactIds.Add(c.Known(FactKind.PresenceAtScene, c.Culprit).Id);
        }

        private static string Reconstruction(CaseComposition c)
        {
            Character p = c.Culprit;
            var text = new StringBuilder();
            text.Append($"الفاعل: {p.Name}، {p.Relation}.\n");
            if (c.Accomplice != null)
            {
                text.Append($"بمساعدة: {c.Accomplice.Name}، {c.Accomplice.Relation}.\n");
            }

            text.Append($"الدافع: {c.Truth.MotiveText}\n");
            text.Append($"الوسيلة: {c.Truth.MethodText}.\n");
            text.Append($"محاولة التضليل: {c.Truth.DeceptionText}");
            if (c.Truth.ReporterIsCulprit)
            {
                text.Append("\nومن قدّم البلاغ هو نفسه من ارتكب الجريمة.");
            }

            foreach (Character innocent in c.Innocents.Where(i => i.Secret != null))
            {
                text.Append($"\nما {innocent.G("أخفاه", "أخفته")} {innocent.Name} ولا علاقة له بالقضية: {innocent.Secret.Truth}.");
            }

            return text.ToString();
        }
    }
}
