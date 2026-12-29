using System.Collections.Generic;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>
    /// An embarrassing but innocent reason to lie. {0} in the texts is replaced by the name of the subject.
    /// Texts come in masculine and feminine forms because the speaker talks about themself.
    /// </summary>
    internal sealed class SecretDefinition
    {
        public SecretKind Kind;

        /// <summary>True when the secret is about where the person really was.</summary>
        public bool HidesWhereabouts;

        public string PlaceName;
        public int District;
        public string RecordSystem;

        /// <summary>Latest minute (after midnight of the crime day) at which a stay there is believable.</summary>
        public int ClosesAt = PublicPlace.AlwaysOpen;

        /// <summary>What they really were doing, in the timeline.</summary>
        public string MaleActivity;
        public string FemaleActivity;

        public string MaleLie;
        public string FemaleLie;
        public string MaleTruth;
        public string FemaleTruth;

        /// <summary>One line describing the secret in the closing report.</summary>
        public string Summary;

        /// <summary>The thing at home that explains it.</summary>
        public string HomeItemModel;
        public string HomeItemName;
        public string HomeItemDescription;
    }

    internal static class SecretCatalog
    {
        private static readonly Dictionary<SecretKind, SecretDefinition> Definitions = new Dictionary<SecretKind, SecretDefinition>
        {
            {
                SecretKind.TherapySessions, new SecretDefinition
                {
                    Kind = SecretKind.TherapySessions, HidesWhereabouts = true,
                    PlaceName = "مركز سكينة للاستشارات النفسية", District = 4, ClosesAt = 1350, RecordSystem = "سجل مواعيد المركز",
                    MaleActivity = "في جلسة استشارة نفسية مسائية", FemaleActivity = "في جلسة استشارة نفسية مسائية",
                    MaleLie = "كنت في البيت وحدي طوال المساء. لا أحد يستطيع أن يؤكد ذلك، لكنها الحقيقة.",
                    FemaleLie = "كنت في البيت وحدي طوال المساء. لا أحد يستطيع أن يؤكد ذلك، لكنها الحقيقة.",
                    MaleTruth = "لم أكن في البيت. أتلقى علاجاً نفسياً منذ أشهر في مركز سكينة، وكنت في جلسة تلك الليلة. أخفيت الأمر لأن عائلتي لا تعرف، لا لأنني مذنب.",
                    FemaleTruth = "لم أكن في البيت. أتلقى علاجاً نفسياً منذ أشهر في مركز سكينة، وكنت في جلسة تلك الليلة. أخفيت الأمر لأن عائلتي لا تعرف، لا لأنني مذنبة.",
                    Summary = "جلسات علاج نفسي أُخفيت عن العائلة",
                    HomeItemModel = "card", HomeItemName = "بطاقة مواعيد مركز استشارات",
                    HomeItemDescription = "بطاقة مواعيد صادرة عن مركز سكينة للاستشارات النفسية، وفيها جلسة مؤكدة مساء يوم الواقعة."
                }
            },
            {
                SecretKind.SecondJob, new SecretDefinition
                {
                    Kind = SecretKind.SecondJob, HidesWhereabouts = true,
                    PlaceName = "مطبخ الفرات للتموين", District = 3, RecordSystem = "سجل بصمة حضور العمال",
                    MaleActivity = "في عمل ليلي إضافي غير معلن", FemaleActivity = "في عمل ليلي إضافي غير معلن",
                    MaleLie = "كنت نائماً في بيتي. عدت متعباً ونمت مبكراً.",
                    FemaleLie = "كنت نائمة في بيتي. عدت متعبة ونمت مبكراً.",
                    MaleTruth = "أعمل ليلاً في مطبخ تموين لأسدد أقساطي. عقدي الأساسي يمنع أي عمل آخر، ولو عرفوا لفصلوني. هذا كل ما كنت أخفيه.",
                    FemaleTruth = "أعمل ليلاً في مطبخ تموين لأسدد أقساطي. عقدي الأساسي يمنع أي عمل آخر، ولو عرفوا لفصلوني. هذا كل ما كنت أخفيه.",
                    Summary = "عمل ليلي إضافي يخالف عقد العمل الأساسي",
                    HomeItemModel = "document", HomeItemName = "كشف أجور مطبخ تموين",
                    HomeItemDescription = "كشف أجور لنوبات ليلية في مطبخ الفرات للتموين، يشمل نوبة مساء يوم الواقعة."
                }
            },
            {
                SecretKind.JobInterview, new SecretDefinition
                {
                    Kind = SecretKind.JobInterview, HidesWhereabouts = true,
                    PlaceName = "فندق الكورنيش", District = 0, ClosesAt = 1410, RecordSystem = "سجل قاعة الاجتماعات في الفندق",
                    MaleActivity = "في مقابلة عمل سرية مع شركة منافسة", FemaleActivity = "في مقابلة عمل سرية مع شركة منافسة",
                    MaleLie = "كنت في البيت أراجع بعض الأوراق، ولم أخرج.",
                    FemaleLie = "كنت في البيت أراجع بعض الأوراق، ولم أخرج.",
                    MaleTruth = "كنت أقابل شركة منافسة في فندق الكورنيش. كنت أنوي ترك عملي، ولو انتشر الخبر قبل التوقيع لخسرت الوظيفتين.",
                    FemaleTruth = "كنت أقابل شركة منافسة في فندق الكورنيش. كنت أنوي ترك عملي، ولو انتشر الخبر قبل التوقيع لخسرت الوظيفتين.",
                    Summary = "مقابلة عمل سرية مع شركة منافسة",
                    HomeItemModel = "envelope", HomeItemName = "عرض عمل من شركة منافسة",
                    HomeItemDescription = "ظرف فيه عرض عمل من شركة منافسة، مع موعد اجتماع في فندق الكورنيش مساء يوم الواقعة."
                }
            },
            {
                SecretKind.LeftPost, new SecretDefinition
                {
                    Kind = SecretKind.LeftPost, HidesWhereabouts = true,
                    PlaceName = "مركز طوارئ الواحة", District = 2, RecordSystem = "سجل استقبال الطوارئ",
                    MaleActivity = "مع طفله المريض في مركز الطوارئ بعد أن ترك نوبته", FemaleActivity = "مع طفلها المريض في مركز الطوارئ بعد أن تركت نوبتها",
                    MaleLie = "كنت في موقعي عند البوابة طوال النوبة، ولم أغادرها دقيقة واحدة.",
                    FemaleLie = "كنت في موقعي عند البوابة طوال النوبة، ولم أغادرها دقيقة واحدة.",
                    MaleTruth = "تركت البوابة. ارتفعت حرارة ابني فأخذته إلى الطوارئ وتركت الموقع بلا حراسة. لو علمت الشركة لفصلتني، ولو بقيت ربما ما حدث الذي حدث.",
                    FemaleTruth = "تركت البوابة. ارتفعت حرارة ابني فأخذته إلى الطوارئ وتركت الموقع بلا حراسة. لو علمت الشركة لفصلتني، ولو بقيت ربما ما حدث الذي حدث.",
                    Summary = "ترك موقع الحراسة بسبب ظرف عائلي طارئ",
                    HomeItemModel = "document", HomeItemName = "ورقة مراجعة طوارئ لطفل",
                    HomeItemDescription = "ورقة مراجعة صادرة عن مركز طوارئ الواحة لطفل في السادسة، بتاريخ مساء يوم الواقعة، ومعها وصفة خافض حرارة."
                }
            },
            {
                SecretKind.PrivateMarriage, new SecretDefinition
                {
                    Kind = SecretKind.PrivateMarriage, HidesWhereabouts = true,
                    PlaceName = "مطعم الحديقة العائلي", District = 5, ClosesAt = 1500, RecordSystem = "سجل حجوزات المطعم",
                    MaleActivity = "في عشاء مع زوجته التي لم يعلن زواجهما بعد", FemaleActivity = "في عشاء مع زوجها الذي لم يُعلن زواجهما بعد",
                    MaleLie = "كنت أقود سيارتي بلا وجهة. أفعل ذلك أحياناً حين أريد أن أفكر.",
                    FemaleLie = "كنت أقود سيارتي بلا وجهة. أفعل ذلك أحياناً حين أريد أن أفكر.",
                    MaleTruth = "كنت أتعشى مع زوجتي. عقدنا القران رسمياً قبل شهرين ولم نخبر العائلتين بعد. أردت أن أحميها من الأسئلة، لا أكثر.",
                    FemaleTruth = "كنت أتعشى مع زوجي. عقدنا القران رسمياً قبل شهرين ولم نخبر العائلتين بعد. أردت أن أحمي بيتي من الأسئلة، لا أكثر.",
                    Summary = "زواج رسمي لم يُعلن للعائلتين بعد",
                    HomeItemModel = "photo_frame", HomeItemName = "صورة عقد قران",
                    HomeItemDescription = "صورة من عقد قران رسمي مؤرخة قبل شهرين، موضوعة خلف صورة أخرى في الإطار."
                }
            },
            {
                SecretKind.RelativeInTreatment, new SecretDefinition
                {
                    Kind = SecretKind.RelativeInTreatment, HidesWhereabouts = true,
                    PlaceName = "دار التعافي", District = 5, ClosesAt = 1350, RecordSystem = "سجل زوار الدار",
                    MaleActivity = "في زيارة قريب يتلقى علاجاً في دار التعافي", FemaleActivity = "في زيارة قريبة تتلقى علاجاً في دار التعافي",
                    MaleLie = "كنت في البيت أشاهد التلفاز. ليلة عادية جداً.",
                    FemaleLie = "كنت في البيت أشاهد التلفاز. ليلة عادية جداً.",
                    MaleTruth = "أخي يتعالج من الإدمان في دار التعافي، وكنت عنده. وعدته ألا يعرف أحد. كنت أحمي سمعته.",
                    FemaleTruth = "أختي تتعالج من الإدمان في دار التعافي، وكنت عندها. وعدتها ألا يعرف أحد. كنت أحمي سمعتها.",
                    Summary = "زيارة قريب يتلقى علاجاً، أُخفيت حفاظاً على سمعته",
                    HomeItemModel = "card", HomeItemName = "تصريح زيارة دار التعافي",
                    HomeItemDescription = "تصريح زيارة مختوم من دار التعافي بتاريخ يوم الواقعة، من السابعة مساءً حتى إغلاق باب الزيارة."
                }
            },
            {
                SecretKind.HiddenLoan, new SecretDefinition
                {
                    Kind = SecretKind.HiddenLoan, HidesWhereabouts = false,
                    MaleLie = "لا توجد بيني وبين {0} أي أمور مالية. لم أقترض في حياتي.",
                    FemaleLie = "لا توجد بيني وبين {0} أي أمور مالية. لم أقترض في حياتي.",
                    MaleTruth = "اقترضت مبلغاً وأعيده على أقساط، وقد سددت أكثر من نصفه. خجلت أن أقول ذلك أمامك، هذا كل شيء.",
                    FemaleTruth = "اقترضت مبلغاً وأعيده على أقساط، وقد سددت أكثر من نصفه. خجلت أن أقول ذلك أمامك، هذا كل شيء.",
                    Summary = "قرض شخصي يُسدد بانتظام، أُخفي خجلاً",
                    HomeItemModel = "receipt", HomeItemName = "إيصالات سداد أقساط",
                    HomeItemDescription = "رزمة إيصالات سداد منتظمة موقعة بالاستلام، آخرها قبل أسبوع من الواقعة. لا أثر لأي خلاف على المبلغ."
                }
            },
            {
                SecretKind.ForgedDegree, new SecretDefinition
                {
                    Kind = SecretKind.ForgedDegree, HidesWhereabouts = false,
                    MaleLie = "لم يكن هناك أي حديث عن ملفي الوظيفي. كل أوراقي سليمة.",
                    FemaleLie = "لم يكن هناك أي حديث عن ملفي الوظيفي. كل أوراقي سليمة.",
                    MaleTruth = "شهادتي الجامعية غير صحيحة. بدأ التدقيق في الملفات وخفت أن ينكشف الأمر. أخطأت، لكن خوفي كان على وظيفتي فقط.",
                    FemaleTruth = "شهادتي الجامعية غير صحيحة. بدأ التدقيق في الملفات وخفت أن ينكشف الأمر. أخطأت، لكن خوفي كان على وظيفتي فقط.",
                    Summary = "شهادة جامعية غير صحيحة في الملف الوظيفي",
                    HomeItemModel = "document", HomeItemName = "شهادة جامعية غير مصدّقة",
                    HomeItemDescription = "شهادة جامعية بختم غير مطابق، ومعها مسودة خطاب اعتذار للإدارة لم يُرسل."
                }
            },
            {
                SecretKind.RemovedLetter, new SecretDefinition
                {
                    Kind = SecretKind.RemovedLetter, HidesWhereabouts = false,
                    MaleLie = "لم ألمس شيئاً في المكان. دخلت ورأيت ثم خرجت.",
                    FemaleLie = "لم ألمس شيئاً في المكان. دخلت ورأيت ثم خرجت.",
                    MaleTruth = "أخذت رسالة شخصية من الدرج قبل وصول الشرطة. فيها كلام عائلي كتبته في لحظة غضب قديمة، ولم أرد أن يقرأه أحد. الرسالة عندي في البيت.",
                    FemaleTruth = "أخذت رسالة شخصية من الدرج قبل وصول الشرطة. فيها كلام عائلي كتبته في لحظة غضب قديمة، ولم أرد أن يقرأه أحد. الرسالة عندي في البيت.",
                    Summary = "رسالة شخصية قديمة أُخذت من الدرج خجلاً من محتواها",
                    HomeItemModel = "envelope", HomeItemName = "رسالة شخصية قديمة",
                    HomeItemDescription = "رسالة بخط اليد عمرها ثلاث سنوات، فيها عتاب عائلي ثم اعتذار في السطر الأخير. لا تحمل أي تهديد."
                }
            }
        };

        public static SecretDefinition Get(SecretKind kind)
        {
            return Definitions[kind];
        }
    }
}
