using System;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>One motive told from every side: the paper trail, the witness, the lie, the admission.</summary>
    internal sealed class MotiveScript
    {
        public MotiveKind Kind;

        /// <summary>What is established once the motive is proven.</summary>
        public string Fact;

        public string SceneModel;
        public string SceneName;
        public string SceneDescription;
        public string SceneNote;
        public AnchorKind[] SceneAnchors;
        public string SceneFindings;
        public string SceneConclusion;

        /// <summary>Lines that show up in the person's records. At least one of the two is set.</summary>
        public string PhoneLine;
        public string BankLine;

        public string WitnessLine;

        public string HomeModel;
        public string HomeName;
        public string HomeDescription;
        public LabTestKind? HomeTest;
        public string HomeFindings;
        public string HomeConclusion;

        /// <summary>A routine question that this motive makes hard to answer. It must not give the motive away.</summary>
        public string Question;

        /// <summary>The question is about money rather than about the relationship.</summary>
        public bool AsksAboutMoney;

        /// <summary>The motive is a quarrel, so the person cannot also describe the relationship as untroubled.</summary>
        public bool IsPersonalConflict;

        public string Denial;
        public string Admission;
        public string Why;

        /// <summary>What an innocent person with the same motive says about it.</summary>
        public string Excuse;

        /// <summary>The motive is itself a second crime.</summary>
        public bool RevealsSecondCrime;
    }

    internal static class MotiveScripts
    {
        private const string MoneyQuestion = "كيف وضعك المالي هذه الأيام؟";

        private static readonly AnchorKind[] Papers = { AnchorKind.Drawer, AnchorKind.DeskTop, AnchorKind.Shelf, AnchorKind.Cabinet };
        private static readonly AnchorKind[] LockedPapers = { AnchorKind.Safe, AnchorKind.Drawer, AnchorKind.Cabinet, AnchorKind.Shelf };
        private static readonly AnchorKind[] Discarded = { AnchorKind.TrashBin, AnchorKind.UnderFurniture, AnchorKind.Drawer };

        public static MotiveScript Build(MotiveKind kind, Character p, CaseSubject s, CrimeCategory category)
        {
            switch (kind)
            {
                case MotiveKind.Inheritance: return Inheritance(p, s);
                case MotiveKind.InsurancePayout: return InsurancePayout(p, s, category);
                case MotiveKind.Debt: return Debt(p, s, category);
                case MotiveKind.Revenge: return Revenge(p, s);
                case MotiveKind.Blackmail: return Blackmail(p, s);
                case MotiveKind.PartnershipDispute: return PartnershipDispute(p, s);
                case MotiveKind.CoverEmbezzlement: return CoverEmbezzlement(p, s);
                case MotiveKind.SilenceWitness: return SilenceWitness(p, s);
                case MotiveKind.Greed: return Greed(p, category);
                default: throw new ArgumentOutOfRangeException(nameof(kind));
            }
        }

        private static MotiveScript Inheritance(Character p, CaseSubject s)
        {
            return new MotiveScript
            {
                Kind = MotiveKind.Inheritance,
                Fact = $"وصية جديدة كانت ستحرم {p.Name} من تركة {s.Name}.",
                SceneModel = EvidenceModels.Document,
                SceneName = "مسودة وصية جديدة",
                SceneDescription = $"مسودة وصية لم تُوقّع بعد. اسم {p.Name} مشطوب من بند التوزيع.",
                SceneNote = "في الهامش بخط اليد: «يُوثّق صباح الأحد».",
                SceneAnchors = LockedPapers,
                SceneFindings = $"خط الهامش يطابق نماذج خط {s.Name}. الشطب أُجري بالقلم نفسه وفي الجلسة نفسها.",
                SceneConclusion = $"المسودة أصلية، وتُظهر نية فعلية لاستبعاد {p.Name} من التركة.",
                PhoneLine = "أربع رسائل إلى مكتب توثيق خلال أسبوع، تسأل عن موعد توقيع الوصية الجديدة وعن أثرها إن لم تُوقّع.",
                WitnessLine = $"كان الحديث يدور عن تغيير الوصية، وأظن أن {p.FirstName} {p.G("سمع", "سمعت")} بالأمر.",
                HomeModel = EvidenceModels.Envelope,
                HomeName = "نسخة من الوصية القديمة",
                HomeDescription = $"نسخة من الوصية القديمة، عليها حساب بخط اليد لنصيب {p.Name}، وبجانبه عبارة «قبل الأحد».",
                Question = $"هل بينك وبين {s.ShortName} أمور عائلية أو مالية لم تُحسم؟",
                IsPersonalConflict = true,
                Denial = "لا. لم نتحدث في مال ولا في تركة قط.",
                Admission = "نعم، عرفت بأمر الوصية الجديدة وغضبت. ومن لا يغضب؟ لكن الغضب ليس جريمة.",
                Why = $"وقفت إلى جانب {s.ShortName} سنوات طويلة، ثم شُطب اسمي بجرة قلم.",
                Excuse = $"أعرف أن اسمي كان سيُرفع من الوصية. قلت رأيي ل{s.ShortName} وجهاً لوجه وانتهى الأمر. عندي ما يكفيني."
            };
        }

        private static MotiveScript InsurancePayout(Character p, CaseSubject s, CrimeCategory category)
        {
            bool harm = category == CrimeCategory.Homicide || category == CrimeCategory.Assault;
            return new MotiveScript
            {
                Kind = MotiveKind.InsurancePayout,
                Fact = harm
                    ? $"وثيقة تأمين رُفعت قيمتها قبل الواقعة بأسابيع، والمبلغ يؤول إلى {p.Name}."
                    : $"رُفعت قيمة التأمين على المحتويات قبل الواقعة بأسابيع بطلب من {p.Name}، والتعويض يعود {p.G("إليه", "إليها")}.",
                SceneModel = EvidenceModels.Document,
                SceneName = "ملحق وثيقة تأمين",
                SceneDescription = "ملحق وثيقة تأمين يرفع قيمة التغطية ثلاثة أضعاف، مؤرخ قبل خمسة أسابيع.",
                SceneNote = harm ? $"في خانة المستفيد: {p.Name}." : $"في خانة مقدّم الطلب: {p.Name}.",
                SceneAnchors = Papers,
                SceneFindings = "التوقيعات أصلية. طُبع الملحق ووُقّع في اليوم نفسه، بعد زيارة واحدة لمكتب الشركة.",
                SceneConclusion = $"الوثيقة سارية، وطلب رفع القيمة صدر عن {p.Name}.",
                BankLine = "سداد قسط التأمين الجديد من الحساب الشخصي قبل موعده بأسبوعين.",
                WitnessLine = $"استغربت حين {p.G("سألني", "سألتني")} {p.FirstName} عن مدة صرف التأمين. لم يكن أحد يتحدث عن التأمين أصلاً.",
                HomeModel = EvidenceModels.Envelope,
                HomeName = "مراسلات شركة التأمين",
                HomeDescription = "مراسلات تسأل عن المستندات اللازمة لصرف المبلغ ومدة المعاملة، وكلها مؤرخة قبل الواقعة.",
                Question = $"هل {p.G("تتابع", "تتابعين")} وثائق التأمين الخاصة ب{s.ShortName}؟",
                AsksAboutMoney = true,
                Denial = "أي تأمين؟ هذه أوراق روتينية لا أتابعها.",
                Admission = "رُفعت قيمة التأمين، نعم. إجراء عادي، ولا علاقة له بما حدث.",
                Why = harm
                    ? "كان مبلغ التأمين سيحل كل شيء دفعة واحدة. أقنعت نفسي بأن أحداً لن يسأل."
                    : "كان التعويض سيحل كل شيء دفعة واحدة. أقنعت نفسي بأنها ستبدو سرقة عادية.",
                Excuse = "رُفعت القيمة بنصيحة من مندوب الشركة، ورسالته عندي. لم أفكر في المبلغ يوماً."
            };
        }

        private static MotiveScript Debt(Character p, CaseSubject s, CrimeCategory category)
        {
            bool harm = category == CrimeCategory.Homicide || category == CrimeCategory.Assault;
            if (harm)
            {
                return new MotiveScript
                {
                    Kind = MotiveKind.Debt,
                    Fact = $"دين مستحق على {p.Name} لصالح {s.Name}، والمطالبة بالسداد كانت قد اشتدت.",
                    SceneModel = EvidenceModels.Document,
                    SceneName = "سند دين",
                    SceneDescription = $"سند دين بمبلغ كبير لصالح {s.Name}، وتاريخ استحقاقه قبل الواقعة بيومين.",
                    SceneNote = $"الاسم في خانة الملتزم بالسداد: {p.Name}.",
                    SceneAnchors = Papers,
                    SceneFindings = "التوقيع أصلي ويطابق النماذج المحفوظة، ولا أثر لأي تعديل في المبلغ أو التاريخ.",
                    SceneConclusion = $"السند صحيح وملزم ل{p.Name}.",
                    BankLine = "رصيد مكشوف منذ ثلاثة أشهر، وإنذاران من جهة إقراض بتاريخ قريب من الواقعة.",
                    WitnessLine = $"{s.G("كان", "كانت")} {s.ShortName} {s.G("يطالب", "تطالب")} {p.FirstName} بالمال، وارتفع الصوت بينهما أكثر من مرة.",
                    HomeModel = EvidenceModels.Envelope,
                    HomeName = "إنذارات سداد",
                    HomeDescription = "ثلاثة إنذارات سداد، آخرها نهائي ويمهل خمسة أيام فقط.",
                    Question = MoneyQuestion,
                    AsksAboutMoney = true,
                    Denial = "أموري المالية بخير. من قال غير ذلك يبالغ.",
                    Admission = $"عليّ دين ل{s.ShortName}، نعم. نصف الناس مدينون، وهذا لا {p.G("يجعلني مجرماً", "يجعلني مجرمة")}.",
                    Why = $"كان الدين يكبر، و{s.ShortName} {s.G("يهددني", "تهددني")} بالمحكمة أمام الجميع. لم أر مخرجاً آخر.",
                    Excuse = $"عليّ دين ل{s.ShortName}، واتفقنا على تمديده شهرين. الاتفاق مكتوب وعندي نسخة منه."
                };
            }

            return new MotiveScript
            {
                Kind = MotiveKind.Debt,
                Fact = $"ديون مستحقة على {p.Name} لا يغطيها الدخل المعروف.",
                SceneModel = EvidenceModels.NoteTorn,
                SceneName = "ورقة أقساط ممزقة",
                SceneDescription = "ورقة ممزقة عليها أرقام أقساط وتواريخ، والمجموع في أسفلها محاط بدائرتين.",
                SceneNote = $"في الزاوية الحرفان الأولان من اسم {p.Name}.",
                SceneAnchors = Discarded,
                SceneFindings = $"رُممت القصاصات. الخط يطابق نماذج خط {p.Name}، والتواريخ كلها في الشهر الحالي.",
                SceneConclusion = $"الورقة بخط {p.Name}، والمبلغ الإجمالي يفوق الدخل السنوي.",
                BankLine = "رصيد مكشوف منذ ثلاثة أشهر، وإنذاران من جهة إقراض بتاريخ قريب من الواقعة.",
                WitnessLine = $"{p.FirstName} {p.G("يقترض", "تقترض")} من الجميع هذه الأيام. قبل أسبوع {p.G("طلب", "طلبت")} مني مبلغاً، وكان الكلام متوتراً.",
                HomeModel = EvidenceModels.Envelope,
                HomeName = "إنذارات سداد",
                HomeDescription = "ثلاثة إنذارات سداد، آخرها نهائي ويمهل خمسة أيام فقط.",
                Question = MoneyQuestion,
                AsksAboutMoney = true,
                Denial = "أموري المالية بخير. من قال غير ذلك يبالغ.",
                Admission = $"عليّ ديون، نعم. نصف الناس مدينون، وهذا لا {p.G("يجعلني مجرماً", "يجعلني مجرمة")}.",
                Why = "كانت الديون تكبر كل يوم، ورأيت في هذا مخرجاً واحداً لا ثاني له.",
                Excuse = "عليّ أقساط، وأسددها في موعدها. يمكنكم أن تسألوا البنك."
            };
        }

        private static MotiveScript Revenge(Character p, CaseSubject s)
        {
            bool person = s.IsPerson;
            string other = person ? s.Name : "إدارة " + s.BusinessName;
            return new MotiveScript
            {
                Kind = MotiveKind.Revenge,
                Fact = $"خلاف قديم بين {p.Name} و{other} وصل إلى حد التهديد.",
                SceneModel = EvidenceModels.NoteTorn,
                SceneName = "رسالة غاضبة ممزقة",
                SceneDescription = "رسالة قصيرة ممزقة إلى نصفين: «لن أنسى ما حدث، وسيأتي يوم الحساب».",
                SceneNote = "الضغط على الورقة شديد، حتى إن القلم ثقب السطر الأخير.",
                SceneAnchors = Discarded,
                SceneFindings = $"رُممت القصاصات. الخط يطابق نماذج خط {p.Name}.",
                SceneConclusion = $"الرسالة بخط {p.Name}، وكُتبت خلال الأسابيع القليلة الماضية.",
                PhoneLine = $"ست رسائل إلى {other} خلال أسبوعين، نبرتها حادة، وآخرها: «سيأتي يوم الحساب».",
                WitnessLine = person
                    ? $"بين {p.FirstName} و{s.ShortName} حساب قديم. سمعت بنفسي صراخاً بينهما قبل أسبوعين."
                    : $"{p.FirstName} لم {p.G("ينسَ", "تنسَ")} ما حدث مع الإدارة. سمعت بنفسي كلاماً فيه تهديد قبل أسبوعين.",
                HomeModel = EvidenceModels.Document,
                HomeName = "ملف شكوى قديمة",
                HomeDescription = "شكوى قديمة حُفظت لعدم كفاية الأدلة، وعلى غلافها بخط اليد: «سآخذ حقي بنفسي».",
                Question = $"هل كان بينك وبين {other} أي خلاف؟",
                IsPersonalConflict = true,
                Denial = "لا. الأمور عادية جداً، ولا يوجد خلاف يستحق الذكر.",
                Admission = "اختلفنا، وقلت كلاماً قاسياً ندمت عليه. الكلام شيء والفعل شيء آخر.",
                Why = person
                    ? $"خسرت كل شيء بسبب {s.ShortName}، ولم أسمع كلمة اعتذار واحدة."
                    : "خسرت كل شيء بسببهم، ولم أسمع كلمة اعتذار واحدة.",
                Excuse = "كتبت تلك الرسالة في لحظة غضب، واعتذرت في اليوم التالي. من يحمل نية سيئة لا يعتذر."
            };
        }

        private static MotiveScript Blackmail(Character p, CaseSubject s)
        {
            return new MotiveScript
            {
                Kind = MotiveKind.Blackmail,
                Fact = $"{s.Name} {s.G("كان يضغط", "كانت تضغط")} على {p.Name} بمستندات قديمة مقابل دفعات شهرية.",
                SceneModel = EvidenceModels.Envelope,
                SceneName = "ظرف مستندات مخبأ",
                SceneDescription = $"ظرف فيه صور مستندات عن مخالفة مهنية قديمة تخص {p.Name}، ومعها جدول مبالغ وتواريخ.",
                SceneNote = "أمام آخر مبلغ في الجدول كلمة واحدة: «تأخر».",
                SceneAnchors = LockedPapers,
                SceneFindings = "المستندات صور عن أصول حقيقية. الجدول كُتب على فترات متباعدة تمتد عاماً كاملاً.",
                SceneConclusion = $"محتوى الظرف يُثبت دفعات منتظمة من {p.Name} تحت الضغط.",
                BankLine = "سحب نقدي ثابت في مطلع كل شهر منذ عام، توقف في الشهر الماضي.",
                WitnessLine = $"{p.FirstName} {p.G("يدفع", "تدفع")} مبلغاً ل{s.ShortName} كل شهر. سألت مرة عن السبب فتغيّر لون {p.G("وجهه", "وجهها")}.",
                HomeModel = EvidenceModels.NoteTorn,
                HomeName = "مسودة رسالة لم تُرسل",
                HomeDescription = "مسودة رسالة بخط متعجل: «لن أدفع بعد اليوم، وليحدث ما يحدث».",
                Question = $"هل كانت بينك وبين {s.ShortName} أي معاملات مالية؟",
                AsksAboutMoney = true,
                IsPersonalConflict = true,
                Denial = $"لا. لم أدفع ل{s.ShortName} شيئاً ولم آخذ شيئاً.",
                Admission = $"{s.ShortName} {s.G("كان يبتزني", "كانت تبتزني")} منذ عام، ودفعت بصمت. خفت أن تظنوا ما تظنونه الآن.",
                Why = "دفعت عاماً كاملاً، وفي كل مرة كان الرقم يكبر. أردت أن ينتهي الأمر.",
                Excuse = "أخطأت قبل سنوات ودفعت ثمن صمتي. قبل أسبوع قررت أن أصارح جهة عملي بنفسي، والرسالة جاهزة."
            };
        }

        private static MotiveScript PartnershipDispute(Character p, CaseSubject s)
        {
            return new MotiveScript
            {
                Kind = MotiveKind.PartnershipDispute,
                Fact = $"نزاع على حصص {s.BusinessName} كان سينتهي بإخراج {p.Name} من الشراكة.",
                SceneModel = EvidenceModels.Contract,
                SceneName = "اتفاق تخارج غير موقّع",
                SceneDescription = $"اتفاق يُخرج {p.Name} من {s.BusinessName} مقابل مبلغ أقل كثيراً من قيمة الحصة. خانة التوقيع فارغة.",
                SceneNote = "على الصفحة الأخيرة ملاحظة: «الاجتماع الأخير يوم الأحد».",
                SceneAnchors = Papers,
                SceneFindings = "أُعد العقد على مرحلتين، والبند الخاص بالحصص أُضيف في النسخة الأخيرة وحدها.",
                SceneConclusion = $"البند المضاف يُسقط حق {p.Name} في الأرباح بأثر فوري.",
                PhoneLine = "رسالة إلى مكتب محاماة قبل الواقعة بثلاثة أيام: «كيف أوقف التخارج قبل الأحد؟»",
                WitnessLine = $"الاجتماع الأخير بين {p.FirstName} و{s.ShortName} انتهى بباب أُغلق بقوة. كان الكلام عن الحصص.",
                HomeModel = EvidenceModels.Document,
                HomeName = "إنذار قانوني",
                HomeDescription = $"إنذار قانوني من محامي {s.BusinessName} يمهل {p.Name} أسبوعاً واحداً للتوقيع.",
                Question = $"كيف تسير الشراكة في {s.BusinessName}؟",
                IsPersonalConflict = true,
                Denial = "العمل يسير كالمعتاد. لا نزاع ولا خلاف على أي حصة.",
                Admission = "كان هناك خلاف على الحصص، نعم. كنت سأحلّه في المحكمة لا بيدي.",
                Why = "بنيت هذا العمل بيديّ، وكنت سأخرج منه بورقة واحدة.",
                Excuse = "اختلفنا على الحصص، ثم اتفقنا على التحكيم. موعد الجلسة محدد والأوراق عند المحامي."
            };
        }

        private static MotiveScript CoverEmbezzlement(Character p, CaseSubject s)
        {
            bool person = s.IsPerson;
            return new MotiveScript
            {
                Kind = MotiveKind.CoverEmbezzlement,
                RevealsSecondCrime = true,
                Fact = person
                    ? $"مبالغ خرجت من حسابات {s.BusinessName} إلى جهة مرتبطة ب{p.Name}، و{s.Name} {s.G("اكتشف", "اكتشفت")} الأمر."
                    : $"مبالغ خرجت من حسابات {s.BusinessName} إلى جهة مرتبطة ب{p.Name}، وكانت المراجعة ستكشفها.",
                SceneModel = EvidenceModels.Ledger,
                SceneName = "دفتر مراجعة حسابات",
                SceneDescription = "دفتر مراجعة داخلية. ثلاثة قيود محاطة بدائرة حمراء، والفرق نفسه يتكرر كل شهر.",
                SceneNote = "في الصفحة الأخيرة سؤال بخط اليد: «من أدخل هذه القيود؟»",
                SceneAnchors = new[] { AnchorKind.DeskTop, AnchorKind.Drawer, AnchorKind.Shelf, AnchorKind.Safe },
                SceneFindings = $"القيود المعلّمة أُدخلت كلها بتوقيع {p.Name}، والمستندات المؤيدة لها غير موجودة.",
                SceneConclusion = "نمط القيود يتفق مع اختلاس منتظم على مدى عشرة أشهر.",
                BankLine = $"تحويلات شهرية واردة من حساب {s.BusinessName} بوصف «خدمات استشارية» دون عقد مقابل.",
                WitnessLine = person
                    ? $"قبل أيام {s.G("قال", "قالت")} لي {s.ShortName} إن هناك من يسرق من {s.BusinessName}، وإن الاسم سيُعلن يوم الأحد."
                    : $"كانت هناك مراجعة حسابات مفاجئة يوم الأحد، و{p.FirstName} {p.G("كان", "كانت")} أكثر الناس قلقاً منها.",
                HomeModel = EvidenceModels.UsbDrive,
                HomeName = "ذاكرة محمولة",
                HomeDescription = "ذاكرة محمولة بلا أي علامة، ملصوقة بشريط من الأسفل.",
                HomeTest = LabTestKind.ComputerForensics,
                HomeFindings = $"استُرجع جدول قيود موازية يطابق الفروق في دفاتر {s.BusinessName} مبلغاً مبلغاً.",
                HomeConclusion = $"الملفات أُنشئت على جهاز {p.Name}، وتوثّق المبالغ المختلسة وتواريخها.",
                Question = $"من يراجع حسابات {s.BusinessName}؟ وهل ظهر فيها أي فرق؟",
                AsksAboutMoney = true,
                Denial = "الحسابات سليمة، وقد راجعتها بنفسي.",
                Admission = "أخذت مبالغ على سبيل السلفة وكنت سأعيدها. هذا خطأ مالي، لا أكثر.",
                Why = person
                    ? $"{s.G("اكتشف", "اكتشفت")} {s.ShortName} أمر الحسابات {s.G("وأمهلني", "وأمهلتني")} حتى الأحد. كنت سأخسر كل شيء."
                    : "كانت المراجعة ستكشف كل شيء يوم الأحد، فكان لا بد أن تختفي الدفاتر.",
                Excuse = "الفروق في القيود خطأ ترحيل من النظام القديم، وقد أبلغت الإدارة به كتابةً."
            };
        }

        private static MotiveScript SilenceWitness(Character p, CaseSubject s)
        {
            return new MotiveScript
            {
                Kind = MotiveKind.SilenceWitness,
                RevealsSecondCrime = true,
                Fact = $"{s.Name} {s.G("اكتشف", "اكتشفت")} شحنة مخالفة مرتبطة ب{p.Name}، والبلاغ كان مسألة ساعات.",
                SceneModel = EvidenceModels.NoteTorn,
                SceneName = "ملاحظة عن حاوية",
                SceneDescription = "ورقة صغيرة عليها رقم حاوية ووقت وصول، وتحتهما: «إبلاغ الجمارك صباحاً».",
                SceneNote = "الرقم نفسه مكتوب مرتين، والثانية أوضح، كأن الكاتب يريد أن يُقرأ.",
                SceneAnchors = new[] { AnchorKind.Drawer, AnchorKind.UnderRug, AnchorKind.TrashBin },
                SceneFindings = $"الخط يطابق نماذج خط {s.Name}. رقم الحاوية مسجل في بيان شحن يحمل توقيع {p.Name}.",
                SceneConclusion = $"الملاحظة تُثبت علم {s.Name} بالشحنة وصلتها ب{p.Name}.",
                PhoneLine = $"مكالمة إلى رقم غير مسجل، بعد ساعة واحدة من اتصال {s.Name} بخط بلاغات الجمارك.",
                WitnessLine = $"{s.ShortName} {s.G("سألني", "سألتني")} قبل أيام كيف يُقدَّم بلاغ إلى الجمارك دون ذكر الاسم. كان الخوف واضحاً.",
                HomeModel = EvidenceModels.BurnerPhone,
                HomeName = "هاتف ثانٍ غير مسجل",
                HomeDescription = "هاتف بسيط بلا اسم مشترك، مغلق وبطاريته مفصولة.",
                HomeTest = LabTestKind.PhoneExtraction,
                HomeFindings = "رسائل محذوفة تنسق استلام شحنات خارج الدوام، ورسالة صادرة يوم الواقعة: «هناك من يعرف».",
                HomeConclusion = $"الهاتف استُخدم من داخل مسكن {p.Name} لإدارة شحنات مخالفة.",
                Question = "هل مرّت بالموقع شحنات غير معتادة في الفترة الأخيرة؟",
                Denial = "لا علم لي بأي شحنة خارج المعتاد.",
                Admission = $"عرفت أن {s.ShortName} {s.G("يشك", "تشك")} في إحدى الشحنات. ظننته سوء فهم في الأوراق.",
                Why = $"{s.G("رأى", "رأت")} {s.ShortName} ما لم يكن ينبغي أن يُرى، وكان الاتصال بالجمارك مسألة ساعات.",
                Excuse = "كل شحنة وقّعت عليها مرّت بالتفتيش، والأختام محفوظة في الملف."
            };
        }

        private static MotiveScript Greed(Character p, CrimeCategory category)
        {
            string list;
            switch (category)
            {
                case CrimeCategory.Burglary:
                    list = "قائمة بخط اليد لأغلى القطع وأسعارها في سوق المستعمل، ومعها أوقات الإغلاق.";
                    break;
                case CrimeCategory.Narcotics:
                    list = "قائمة بخط اليد لأرقام صناديق وأوزان لا تطابق بيان الشحن، وأمام كل منها نسبة.";
                    break;
                default:
                    list = "ورقة بخط اليد توزع مبلغاً كبيراً على ثلاثة حسابات مختصرة بالحروف.";
                    break;
            }

            return new MotiveScript
            {
                Kind = MotiveKind.Greed,
                Fact = $"خطة مسبقة للربح {p.G("وضعها", "وضعتها")} {p.Name}، وأموال في الحساب لا يفسرها الدخل المعروف.",
                SceneModel = EvidenceModels.NoteTorn,
                SceneName = "قائمة أرقام بخط اليد",
                SceneDescription = list,
                SceneNote = "الورقة مطوية مرات كثيرة، كأنها حُملت في الجيب أياماً.",
                SceneAnchors = Discarded,
                SceneFindings = $"الخط يطابق نماذج خط {p.Name}. تآكل الطيات يدل على أن الورقة كُتبت قبل الواقعة بأيام.",
                SceneConclusion = $"الورقة بخط {p.Name}، وتدل على تخطيط مسبق.",
                BankLine = "إيداعات نقدية مجزأة خلال شهرين، مجموعها يفوق الدخل السنوي المعروف.",
                WitnessLine = $"{p.FirstName} {p.G("تحدث", "تحدثت")} كثيراً في الفترة الأخيرة عن «صفقة العمر». لم أفهم من أين سيأتي المال.",
                HomeModel = EvidenceModels.Receipt,
                HomeName = "إيصال دفعة نقدية",
                HomeDescription = "إيصال دفعة مقدمة نقداً لشقة فاخرة، بتاريخ اليوم السابق للواقعة.",
                Question = MoneyQuestion,
                AsksAboutMoney = true,
                Denial = "دخلي يكفيني، ولا أبحث عن المال السريع.",
                Admission = "كانت عندي خطط لمشروع، نعم. الطموح ليس تهمة.",
                Why = "رأيت المال يمر أمامي كل يوم، وظننت أن أحداً لن ينتبه إن أخذت نصيبي.",
                Excuse = "ادخرت المبلغ من عمل إضافي مرخّص، وكل دفعة لها إيصال."
            };
        }
    }
}
