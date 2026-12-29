using System;
using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Writes what everybody says. A guilty lie always names the facts that break it, and an innocent lie always
    /// leads to a truth that can be checked.
    /// </summary>
    internal static class StatementDirector
    {
        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("statements");
            foreach (Character person in c.File.Characters)
            {
                AddWhereabouts(c, random, person);
                AddMotiveTopic(c, random, person);
                AddLastContact(c, random, person);
                AddAccess(c, random, person);
            }

            AddInnocentObservations(c, random);
            AddCulpritObservations(c, random);
            AddEvidenceQuestions(c);
        }

        private static string When(CaseComposition c)
        {
            return IncidentDirector.Window(c) + "، ليلة " + c.Calendar.Date(c.CrimeTime.AddMinutes(-240));
        }

        private static string SubjectReference(CaseComposition c)
        {
            return c.Subject.IsPerson ? c.Subject.Name : "إدارة " + c.Business;
        }

        private static void AddWhereabouts(CaseComposition c, DeterministicRandom random, Character p)
        {
            CharacterPlan plan = c.PlanOf(p);
            string question = $"أين {p.G("كنتَ", "كنتِ")} {When(c)}؟";
            string start = CaseCalendar.Clock(p.Alibi.Start);
            string end = CaseCalendar.Clock(p.Alibi.End);

            switch (plan.Mode)
            {
                case AlibiMode.TrueHome:
                    c.Say(p, TopicKind.Whereabouts, question, random.Pick(new[]
                    {
                        "كنت في البيت وحدي. لا شاهد عندي، وأعرف كيف يبدو هذا الكلام.",
                        "في البيت. أطفأت الأنوار مبكراً ولم أكلم أحداً. ليتني فعلت، لكان عندي الآن من يشهد."
                    }));
                    break;

                case AlibiMode.TruePublic:
                {
                    Statement said = c.Say(p, TopicKind.Whereabouts, question, random.Pick(new[]
                    {
                        $"كنت في {plan.Place.Name} {plan.Place.Activity}. وصلت قرابة {start} وبقيت حتى {end}. اسألوا هناك، سيتذكرونني.",
                        $"في {plan.Place.Name}، من {start} تقريباً. كنت {plan.Place.Activity}، ولم أغادر قبل {end}."
                    }));
                    plan.AlibiRecord.RequiredStatementId = said.Id;
                    break;
                }

                case AlibiMode.HiddenPlace:
                    AddHiddenWhereabouts(c, p, plan, question);
                    break;

                case AlibiMode.FalsePublic:
                case AlibiMode.FalseHome:
                    AddFalseWhereabouts(c, random, p, plan, question, start, end);
                    break;
            }
        }

        private static void AddHiddenWhereabouts(CaseComposition c, Character p, CharacterPlan plan, string question)
        {
            SecretDefinition secret = plan.Secret;
            Fact suspicion = c.Known(FactKind.SuspiciousCircumstance, p);
            Statement lie = c.Say(p, TopicKind.Whereabouts, question, p.G(secret.MaleLie, secret.FemaleLie), StatementNature.SecretCoverLie);
            lie.Weight = 0.5;
            lie.RefutedByFactIds.Add(suspicion.Id);
            lie.RefutationText = $"السجلات تضع {p.Name} في مكان آخر غير الذي {p.G("ذكره", "ذكرته")}.";
            Statement truth = c.Say(p, TopicKind.Secret, $"ما الذي {p.G("تخفيه", "تخفينه")} عن تلك الليلة؟", p.G(secret.MaleTruth, secret.FemaleTruth));
            truth.IsInitiallyAvailable = false;
            truth.RevealedFactIds.Add(plan.SecretExplained.Id);
            lie.RevisedStatementId = truth.Id;
            plan.RevisedAlibiRecord.RequiredStatementId = truth.Id;
            if (plan.AlibiRecord != null)
            {
                plan.AlibiRecord.RequiredStatementId = lie.Id;
            }
        }

        private static void AddFalseWhereabouts(
            CaseComposition c, DeterministicRandom random, Character p, CharacterPlan plan, string question, string start, string end)
        {
            bool principal = p == c.Culprit;
            string text;
            if (plan.Mode == AlibiMode.FalseHome)
            {
                text = random.Pick(new[]
                {
                    "كنت في البيت طوال المساء. أكلت شيئاً خفيفاً ونمت قبل منتصف الليل.",
                    $"في البيت. كنت {p.G("متعباً", "متعبة")} ولم أخرج أصلاً. لماذا تسأل؟"
                });
            }
            else if (p == c.Reporter && TimelineDirector.ReportedSameNight(c))
            {
                text = $"كنت في {plan.Place.Name} {plan.Place.Activity} منذ {start}، وخرجت من هناك قرابة {end}. جئت إلى الموقع بعدها مباشرة ووجدت ما وجدت.";
            }
            else
            {
                text = random.Pick(new[]
                {
                    $"كنت في {plan.Place.Name} {plan.Place.Activity}، من {start} حتى {end}. عشرات الناس رأوني.",
                    $"في {plan.Place.Name}. دخلت عند {start} ولم أخرج قبل {end}. الأمر بسيط، تأكدوا بأنفسكم."
                });
            }

            Statement lie = c.Say(p, TopicKind.Whereabouts, question, text, StatementNature.GuiltyLie);
            lie.Weight = 0.55;
            lie.RefutedByFactIds.Add(c.Known(FactKind.AlibiRefuted, p).Id);
            lie.RefutationText = $"حجة الغياب التي {p.G("قدّمها", "قدّمتها")} {p.Name} تناقض السجلات.";
            if (plan.AlibiRecord != null)
            {
                plan.AlibiRecord.RequiredStatementId = lie.Id;
            }

            if (principal)
            {
                Fact presence = c.Known(FactKind.PresenceAtScene, p);
                lie.RefutedByFactIds.Add(presence.Id);
                Statement partial = c.Say(p, TopicKind.Whereabouts,
                    $"{p.G("كذبتَ", "كذبتِ")} بشأن تلك الليلة. ماذا {p.G("كنتَ تفعل", "كنتِ تفعلين")} في الموقع؟",
                    PartialAdmission(c, p), StatementNature.GuiltyLie);
                partial.IsInitiallyAvailable = false;
                partial.Weight = 0.75;
                partial.RevealedFactIds.Add(presence.Id);
                partial.RefutedByFactIds.Add(c.Known(FactKind.MeansLinked, p).Id);
                partial.RefutationText = $"{p.Name} {p.G("يقول إنه غادر", "تقول إنها غادرت")} قبل الواقعة، لكن وسيلة التنفيذ تحمل {p.G("آثاره", "آثارها")}.";
                lie.RevisedStatementId = partial.Id;
                return;
            }

            Fact link = c.Known(FactKind.AccompliceLink, p);
            lie.RefutedByFactIds.Add(link.Id);
            Statement admission = c.Say(p, TopicKind.Whereabouts,
                $"مركبتك كانت قرب الموقع. من {p.G("كنتَ تنتظر", "كنتِ تنتظرين")}؟",
                $"طُلب مني أن أنتظر في الخارج، هذا كل شيء. {c.Culprit.FirstName} {c.Culprit.G("قال", "قالت")} إن الأمر لن يطول. لم أدخل، ولم أسأل.");
            admission.IsInitiallyAvailable = false;
            admission.Weight = 0.6;
            admission.RevealedFactIds.Add(link.Id);
            admission.RevealedFactIds.Add(c.Known(FactKind.PresenceAtScene, c.Culprit).Id);
            lie.RevisedStatementId = admission.Id;
        }

        private static string PartialAdmission(CaseComposition c, Character p)
        {
            switch (c.Concept.Category)
            {
                case CrimeCategory.Homicide:
                case CrimeCategory.Assault:
                    return $"حسناً. مررت بالموقع تلك الليلة. تكلمنا دقائق ثم خرجت، {c.Subject.G("وكان", "وكانت")} {c.Subject.ShortName} بخير. خفت أن تفهموا الأمر خطأً فلم أذكره.";
                case CrimeCategory.Burglary:
                    return "حسناً. دخلت الموقع تلك الليلة لآخذ أوراقاً نسيتها. كل شيء كان في مكانه حين خرجت، ولم أفتح شيئاً.";
                case CrimeCategory.Narcotics:
                    return "حسناً. كنت في المستودع تلك الليلة لأراجع الجرد. الشاحنة خرجت بعد مغادرتي، ولا أعرف من أذن لها.";
                default:
                    return "حسناً. كنت في المكتب ذلك المساء لأنهي عملاً متأخراً. استخدمت الجهاز دقائق وخرجت، ولم أنفذ أي تحويل.";
            }
        }

        private static void AddMotiveTopic(CaseComposition c, DeterministicRandom random, Character p)
        {
            CharacterPlan plan = c.PlanOf(p);
            if (p == c.Culprit)
            {
                MotiveScript script = c.Motive;
                TopicKind topic = script.AsksAboutMoney ? TopicKind.Finances : TopicKind.Relationship;
                Fact motive = c.Known(FactKind.MotiveEstablished, p);
                Statement denial = c.Say(p, topic, script.Question, script.Denial, StatementNature.GuiltyLie);
                denial.Weight = 0.4;
                denial.RefutedByFactIds.Add(motive.Id);
                denial.RefutationText = $"ما {p.G("قاله", "قالته")} {p.Name} لا يتفق مع هذا: {script.Fact}";

                Statement admission = c.Say(p, topic, $"المستندات تقول غير ذلك. لماذا {p.G("أخفيتَ", "أخفيتِ")} الأمر؟", script.Admission);
                admission.IsInitiallyAvailable = false;
                admission.RevealedFactIds.Add(motive.Id);
                denial.RevisedStatementId = admission.Id;
                AddRelationship(c, random, p, script);
                return;
            }

            if (plan.RedHerringMotive.HasValue)
            {
                MotiveScript script = RecordsDirector.DecoyScript(c, p);
                c.Say(p, script.AsksAboutMoney ? TopicKind.Finances : TopicKind.Relationship, script.Question, script.Excuse)
                    .RevealedFactIds.Add(c.Known(FactKind.MotiveEstablished, p).Id);
                AddRelationship(c, random, p, script);
            }
            else
            {
                AddRelationship(c, random, p, null);
            }

            AddOpenSecret(c, p, plan);
        }

        /// <summary>Nobody who is known to have quarrelled gets to call the relationship untroubled.</summary>
        private static void AddRelationship(CaseComposition c, DeterministicRandom random, Character p, MotiveScript script)
        {
            if (script == null || !script.IsPersonalConflict)
            {
                c.Say(p, TopicKind.Relationship, $"كيف {p.G("تصف", "تصفين")} علاقتك ب{SubjectReference(c)}؟", NeutralRelationship(c, random, p));
            }
        }

        /// <summary>Secrets that are not about whereabouts: a loan, a forged degree, a letter taken from a drawer.</summary>
        private static void AddOpenSecret(CaseComposition c, Character p, CharacterPlan plan)
        {
            SecretDefinition secret = plan.Secret;
            if (secret == null || secret.HidesWhereabouts)
            {
                return;
            }

            string subject = c.Subject.ShortName;
            string question;
            TopicKind topic;
            switch (secret.Kind)
            {
                case SecretKind.HiddenLoan:
                    question = $"هل {p.G("اقترضتَ", "اقترضتِ")} مالاً في الفترة الأخيرة؟";
                    topic = TopicKind.Finances;
                    break;
                case SecretKind.ForgedDegree:
                    question = "هل كان هناك أي حديث عن ملفك الوظيفي؟";
                    topic = TopicKind.Observations;
                    break;
                default:
                    question = $"هل {p.G("لمستَ", "لمستِ")} شيئاً في الموقع قبل وصول الشرطة؟";
                    topic = TopicKind.SceneAccess;
                    break;
            }

            Statement lie = c.Say(p, topic, question, string.Format(p.G(secret.MaleLie, secret.FemaleLie), subject), StatementNature.SecretCoverLie);
            lie.Weight = 0.45;
            lie.RefutedByFactIds.Add(c.Known(FactKind.SuspiciousCircumstance, p).Id);
            lie.RefutationText = SecretsDirector.SuspicionText(p, secret);
            Statement truth = c.Say(p, TopicKind.Secret, $"ما الذي {p.G("تخفيه", "تخفينه")}؟", string.Format(p.G(secret.MaleTruth, secret.FemaleTruth), subject));
            truth.IsInitiallyAvailable = false;
            truth.RevealedFactIds.Add(plan.SecretExplained.Id);
            lie.RevisedStatementId = truth.Id;
        }

        private static string NeutralRelationship(CaseComposition c, DeterministicRandom random, Character p)
        {
            CaseSubject s = c.Subject;
            if (!s.IsPerson)
            {
                return random.Pick(new[]
                {
                    $"أعمل مع {c.Business} منذ سنوات. مكان منظم، ولم يكن لي فيه خلاف مع أحد.",
                    "علاقة عمل لا أكثر. أؤدي ما عليّ وأعود إلى بيتي.",
                    "المكان جزء من حياتي اليومية. ما حدث صدمة لنا جميعاً."
                });
            }

            bool family = p.RoleId == "spouse" || p.RoleId == "sibling" || p.RoleId == "nephew";
            bool close = p.RoleId == "friend" || p.RoleId == "neighbor" || p.RoleId == "housekeeper" || p.RoleId == "driver";
            string name = s.ShortName;
            if (family)
            {
                return random.Pick(new[]
                {
                    $"بيننا ما بين أي عائلة: خلافات صغيرة ومحبة كبيرة. {name} جزء مني.",
                    $"لم نكن نلتقي كثيراً في الفترة الأخيرة، لكن {name} {s.G("يبقى", "تبقى")} أقرب الناس."
                });
            }

            if (close)
            {
                return random.Pick(new[]
                {
                    $"أعرف {name} منذ سنوات. {s.G("كريم وكتوم، ولا يشكو", "كريمة وكتومة، ولا تشكو")} لأحد.",
                    $"علاقة طيبة. {name} {s.G("كان يسأل", "كانت تسأل")} عني قبل أن أسأل."
                });
            }

            return random.Pick(new[]
            {
                $"علاقة عمل واضحة. {name} {s.G("صارم", "صارمة")} في المواعيد، لكن {s.G("عادل", "عادلة")}.",
                "احترام متبادل. اختلفنا في تفاصيل العمل كما يختلف الجميع، ولم يتجاوز الأمر ذلك."
            });
        }

        private static void AddLastContact(CaseComposition c, DeterministicRandom random, Character p)
        {
            string question = $"متى كان آخر تواصل بينك وبين {SubjectReference(c)}؟";
            if (p != c.Culprit && c.PlanOf(p).VisitExplained != null)
            {
                c.Say(p, TopicKind.LastContact, question, "في اليوم السابق للواقعة. حديث قصير، ولا شيء يلفت النظر.");
                return;
            }

            if (p != c.Culprit)
            {
                c.Say(p, TopicKind.LastContact, question, random.Pick(new[]
                {
                    "قبل الواقعة بيومين. حديث عادي عن المواعيد، ولا شيء يلفت النظر.",
                    "في صباح اليوم نفسه، مكالمة أقل من دقيقة.",
                    "تبادلنا رسالة قصيرة مساء اليوم السابق. لم ألحظ أي توتر."
                }));
                return;
            }

            Fact contact = c.Known(FactKind.SuspiciousCircumstance, p);
            Statement lie = c.Say(p, TopicKind.LastContact, question, random.Pick(new[]
            {
                "قبل ثلاثة أيام أو أربعة. مكالمة عمل قصيرة، لا أذكر تفاصيلها.",
                "لم نتحدث في ذلك اليوم إطلاقاً. آخر مرة كانت في بداية الأسبوع."
            }), StatementNature.GuiltyLie);
            lie.Weight = 0.45;
            lie.RefutedByFactIds.Add(contact.Id);
            lie.RefutationText = IncidentDirector.HiddenContactText(c);
            Statement truth = c.Say(p, TopicKind.LastContact, "هناك مكالمة منك قبل الواقعة بقليل، والسجل حُذف.",
                "اتصلت، نعم. كان سؤالاً عن موعد. حذفت السجل لأنني ارتبكت حين سمعت بما حدث.");
            truth.IsInitiallyAvailable = false;
            truth.RevealedFactIds.Add(contact.Id);
            lie.RevisedStatementId = truth.Id;
        }

        private static void AddAccess(CaseComposition c, DeterministicRandom random, Character p)
        {
            CharacterPlan plan = c.PlanOf(p);
            string question = $"هل {p.G("تستطيع", "تستطيعين")} دخول الموقع خارج الأوقات المعتادة؟";
            if (p == c.Culprit)
            {
                Statement lie = c.Say(p, TopicKind.SceneAccess, question,
                    plan.Role.HasAccess
                        ? "عندي وسيلة دخول، لكنني لم أستخدمها منذ أسبوع. لم أقترب من المكان."
                        : "لا مفتاح عندي ولا رمز. لا أدخل إلا بموعد، ولم أقترب من المكان منذ أسبوع.",
                    StatementNature.GuiltyLie);
                lie.Weight = 0.45;
                lie.RefutedByFactIds.Add(c.Known(FactKind.PresenceAtScene, p).Id);
                lie.RefutationText = $"الآثار تضع {p.Name} في الموقع ليلة الواقعة.";
                return;
            }

            if (!plan.Role.HasAccess)
            {
                c.Say(p, TopicKind.SceneAccess, question, "لا. أدخل حين يُفتح لي الباب، مثل أي زائر.");
                return;
            }

            List<string> others = c.File.Characters.Where(o => o != p && c.PlanOf(o).Role.HasAccess).Select(o => o.Name).ToList();
            string tail = others.Count == 0 ? "ولا أعرف أحداً آخر يستطيع ذلك." : "ولست وحدي: " + ArabicNumber.Join(others) + " كذلك.";
            c.Say(p, TopicKind.SceneAccess, question, "نعم، معي وسيلة دخول. " + tail);
        }

        /// <summary>
        /// Shares out what the innocent know. Every piece comes with the question that would bring it up, and the most
        /// useful pieces go first, so even a single witness has something to tell.
        /// </summary>
        private static void AddInnocentObservations(CaseComposition c, DeterministicRandom random)
        {
            Character culprit = c.Culprit;
            List<Character> innocents = c.Innocents.ToList();
            random.Shuffle(innocents);

            Character motiveWitness = innocents[0];
            Statement motive = c.Say(motiveWitness, TopicKind.Suspicions, SuspicionQuestion, c.Motive.WitnessLine);
            motive.RevealedFactIds.Add(c.Known(FactKind.MotiveEstablished, culprit).Id);
            motive.TrustedDetail = $"لم أكن أنوي أن أقول هذا: {culprit.FirstName} {culprit.G("طلب", "طلبت")} مني ألا أذكر مكالمة تلك الليلة لأحد.";
            motive.TrustedFactIds.Add(c.Known(FactKind.SuspiciousCircumstance, culprit).Id);

            Character decoyWitness = c.RedHerring == null ? null : innocents.FirstOrDefault(i => i != motiveWitness && i != c.RedHerring);
            if (decoyWitness != null)
            {
                c.Say(decoyWitness, TopicKind.Suspicions, SuspicionQuestion, RecordsDirector.DecoyScript(c, c.RedHerring).WitnessLine)
                    .RevealedFactIds.Add(c.Known(FactKind.MotiveEstablished, c.RedHerring).Id);
            }

            foreach (Character person in innocents.Where(i => i != motiveWitness && i != decoyWitness))
            {
                c.Say(person, TopicKind.Suspicions, SuspicionQuestion, random.Pick(new[]
                {
                    "لا أريد أن أظلم أحداً. لو كنت أعرف شيئاً مؤكداً لقلته.",
                    "سألت نفسي هذا السؤال كثيراً، ولا جواب عندي.",
                    "كل من أعرفهم هناك أناس عاديون. لا أستطيع أن أتخيل أحدهم في هذا الموقف."
                }));
            }

            Character caller = innocents[innocents.Count - 1];
            c.Say(caller, TopicKind.Observations, $"هل {caller.G("حاولتَ", "حاولتِ")} الاتصال بالموقع تلك الليلة؟",
                    $"نعم. اتصلت قرابة {CaseCalendar.Clock(c.CrimeTime.AddMinutes(-28))} وكان الخط مشغولاً. حاولت مرة أخرى عند {CaseCalendar.Clock(c.CrimeTime.AddMinutes(8))} ولم يرد أحد.")
                .RevealedFactIds.Add(c.Known(FactKind.TimeEstablished, null).Id);

            Character behaviourWitness = innocents[random.Range(0, innocents.Count)];
            c.Say(behaviourWitness, TopicKind.Observations, UnusualQuestion(behaviourWitness),
                    $"{culprit.FirstName} {culprit.G("بدا مرتبكاً", "بدت مرتبكة")} حين انتشر الخبر، {culprit.G("وسأل", "وسألت")} إن كانت هناك كاميرات في المكان. استغربت السؤال.")
                .RevealedFactIds.Add(c.Known(FactKind.SuspiciousCircumstance, culprit).Id);

            Character hiding = innocents.FirstOrDefault(i => c.PlanOf(i).Mode == AlibiMode.HiddenPlace);
            Character missedCall = innocents.FirstOrDefault(i => i != hiding);
            if (hiding != null && missedCall != null)
            {
                string text = c.PlanOf(hiding).Secret.Kind == SecretKind.LeftPost
                    ? $"اتصلت بغرفة الحراسة أكثر من مرة ولم يرد أحد. {hiding.FirstName} {hiding.G("كان", "كانت")} في النوبة، على ما أعلم."
                    : $"اتصلت ب{hiding.FirstName} على هاتف البيت أكثر من مرة، ولم يرد أحد.";
                c.Say(missedCall, TopicKind.Observations, $"هل {missedCall.G("تواصلتَ", "تواصلتِ")} مع أحد من المعنيين بالقضية تلك الليلة؟", text)
                    .RevealedFactIds.Add(c.Known(FactKind.SuspiciousCircumstance, hiding).Id);
            }

            foreach (Character person in innocents.Where(i => i != behaviourWitness))
            {
                c.Say(person, TopicKind.Observations, UnusualQuestion(person), random.Pick(new[]
                {
                    "لا شيء يلفت النظر. ليلة عادية كغيرها، حتى سمعنا بما حدث.",
                    "ربما كان الجو العام متوتراً في الأيام الأخيرة. لا أستطيع أن أشير إلى شيء بعينه."
                }));
            }
        }

        private const string SuspicionQuestion = "برأيك، من قد يكون له دافع؟";

        private static string UnusualQuestion(Character p)
        {
            return $"هل {p.G("لاحظتَ", "لاحظتِ")} شيئاً غير معتاد؟";
        }

        private static void AddCulpritObservations(CaseComposition c, DeterministicRandom random)
        {
            Character p = c.Culprit;
            if (c.Concept.Deception == DeceptionKind.FalseReport)
            {
                Statement lie = c.Say(p, TopicKind.Observations, UnusualQuestion(p),
                    "رأيت شخصاً يركض نحو البوابة الخلفية. كان ملثماً ويحمل حقيبة. حدث الأمر في ثوانٍ.", StatementNature.GuiltyLie);
                lie.Weight = 0.5;
                lie.RefutedByFactIds.Add(c.Known(FactKind.FalseReportExposed, p).Id);
                lie.RefutationText = "مستشعر الحركة لم يسجل خروج أي شخص.";
                Statement retreat = c.Say(p, TopicKind.Observations, "المستشعر لم يسجل أحداً. من رأيت بالضبط؟",
                    "ربما كان ظلاً. كنت في حالة ذعر، وقلت أول ما خطر لي.");
                retreat.IsInitiallyAvailable = false;
                retreat.RevealedFactIds.Add(c.Known(FactKind.FalseReportExposed, p).Id);
                lie.RevisedStatementId = retreat.Id;
            }
            else
            {
                c.Say(p, TopicKind.Observations, UnusualQuestion(p),
                    random.Pick(new[]
                    {
                        "لا شيء. لو لاحظت شيئاً لكنت أول من يخبركم.",
                        "كل شيء كان طبيعياً في الأيام الأخيرة. ربما طبيعياً أكثر من اللازم."
                    }));
            }

            if (c.RedHerring != null)
            {
                MotiveScript decoy = RecordsDirector.DecoyScript(c, c.RedHerring);
                c.Say(p, TopicKind.Suspicions, SuspicionQuestion, $"لو كنت مكانكم لبدأت ب{c.RedHerring.Name}. {decoy.WitnessLine}")
                    .RevealedFactIds.Add(c.Known(FactKind.MotiveEstablished, c.RedHerring).Id);
            }
            else
            {
                c.Say(p, TopicKind.Suspicions, SuspicionQuestion,
                    "لا أحب أن أتهم أحداً، لكن المكان له أعداء كثيرون خارج هذه الدائرة.");
            }

            if (c.Accomplice != null)
            {
                Character helper = c.Accomplice;
                Statement said = c.Say(helper, TopicKind.Observations, UnusualQuestion(helper),
                    $"لا. لم أكن {helper.G("قريباً", "قريبة")} من المكان أصلاً لألاحظ شيئاً.", StatementNature.GuiltyLie);
                said.RefutedByFactIds.Add(c.Known(FactKind.AlibiRefuted, helper).Id);
                said.RefutationText = $"السجلات تضع {helper.Name} قرب الموقع وقت الواقعة.";
                said.Weight = 0.35;
                c.Say(helper, TopicKind.Suspicions, SuspicionQuestion, "اسألوا من يملك المفاتيح. أنا آخر من يعرف ما يجري هناك.");
            }
        }

        private static void AddEvidenceQuestions(CaseComposition c)
        {
            Character p = c.Culprit;
            Fact motive = c.Known(FactKind.MotiveEstablished, p);
            Fact means = c.Known(FactKind.MeansLinked, p);
            foreach (EvidenceItem item in c.File.Evidence.Where(e => !e.IsDelivered).ToList())
            {
                bool provesMeans = item.AllFacts.Any(f => f.FactId == means.Id);
                bool provesMotive = item.AllFacts.Any(f => f.FactId == motive.Id);
                if (!provesMeans && !provesMotive)
                {
                    continue;
                }

                string answer = EvidenceAnswers.For(item, p);
                Statement lie = AskAbout(c, p, item, answer, StatementNature.GuiltyLie);
                lie.Weight = 0.5;
                lie.RefutedByFactIds.Add(provesMotive ? motive.Id : means.Id);
                lie.RefutationText = $"الفحص يربط {p.Name} بهذا الدليل: {item.Name}.";
            }

            foreach (Character innocent in c.Innocents)
            {
                foreach (EvidenceItem item in c.File.Evidence.Where(e => e.LocationId == c.Scene.Id).ToList())
                {
                    if (item.ModelId == EvidenceModels.EngravedPen && item.Name.Contains("اسم") && item.Description.Contains(innocent.Name))
                    {
                        AskAbout(c, innocent, item, "هذا قلمي، لا شك. أضعته قبل أسبوع وسألت الجميع عنه. كيف وصل إلى هناك؟", StatementNature.Truth);
                    }

                    if (c.Has(FactKind.EarlierPresence, innocent) && item.AllFacts.Any(f => f.FactId == c.Known(FactKind.EarlierPresence, innocent).Id))
                    {
                        AskAbout(c, innocent, item, "كنت هناك في اليوم السابق، وشربنا شيئاً وتحدثنا. لم أر داعياً لذكر ذلك.", StatementNature.Truth)
                            .RevealedFactIds.Add(c.PlanOf(innocent).VisitExplained.Id);
                    }
                }
            }
        }

        internal static string EvidenceQuestion(Character person, EvidenceItem item)
        {
            return $"ماذا {person.G("تعرف", "تعرفين")} عن هذا: {item.Name}؟";
        }

        private static Statement AskAbout(CaseComposition c, Character person, EvidenceItem item, string answer, StatementNature nature)
        {
            Statement statement = c.Say(person, TopicKind.AboutEvidence, EvidenceQuestion(person, item), answer, nature);
            statement.AboutEvidenceId = item.Id;
            return statement;
        }
    }
}
