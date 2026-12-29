using CrimeEngine.Core.Common;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>Short biographies for the police file. They describe the person and never hint at guilt.</summary>
    internal static class Backgrounds
    {
        public const string NoRecord = "لا توجد سوابق مسجلة.";

        public static readonly string[] OldRecords =
        {
            "مشاجرة قديمة انتهت بالصلح، وحُفظ المحضر.",
            "مخالفة مالية بسيطة سُوّيت قبل ثماني سنوات.",
            "بلاغ إزعاج قديم حُفظ لعدم كفاية الأدلة.",
            "قضية شيك مرتجع أُغلقت بالسداد قبل خمس سنوات."
        };

        public static string For(string roleId, Character p, CaseSubject s, DeterministicRandom random)
        {
            int years = random.Range(3, 15);
            string since = ArabicNumber.Count(years, "سنة", "سنتين", "سنوات", "سنة");
            string subject = s.ShortName;
            string business = s.BusinessName;
            string trait = random.Pick(new[]
            {
                p.G("يصفه معارفه بالهادئ قليل الكلام.", "يصفها معارفها بالهادئة قليلة الكلام."),
                p.G("يصفه زملاؤه بأنه سريع الانفعال لكنه مخلص في عمله.", "يصفها زملاؤها بأنها سريعة الانفعال لكنها مخلصة في عملها."),
                p.G("معروف بدقته في المواعيد وحرصه على التفاصيل.", "معروفة بدقتها في المواعيد وحرصها على التفاصيل."),
                p.G("اجتماعي وله معارف كثيرون، ونادراً ما يتحدث عن نفسه.", "اجتماعية ولها معارف كثيرون، ونادراً ما تتحدث عن نفسها.")
            });

            switch (roleId)
            {
                case "spouse":
                    return $"زواج مستمر منذ {since}، ويقيم الطرفان منفصلين منذ أشهر دون طلاق. {trait}";
                case "sibling":
                    return s.IsPerson
                        ? $"نشأة مشتركة في بيت العائلة القديم، ولقاء عائلي في كل عطلة. {trait}"
                        : trait;
                case "nephew":
                    return $"{s.G("تكفّل", "تكفّلت")} {subject} بجزء من مصاريف {p.G("دراسته", "دراستها")} بعد وفاة الوالد. {trait}";
                case "partner":
                    return $"شراكة في {business} منذ {since}، بدأت بمبلغ صغير وكبرت سريعاً. {trait}";
                case "accountant":
                    return $"{p.G("يتولى", "تتولى")} حسابات {business} منذ {since}، {p.G("ويملك", "وتملك")} صلاحية القيود والتحويلات الصغيرة. {trait}";
                case "assistant":
                    return $"{p.G("ينظم", "تنظم")} المواعيد والمراسلات في {business} منذ {since}، {p.G("ويعرف", "وتعرف")} كل من يدخل ويخرج. {trait}";
                case "neighbor":
                    return $"{p.G("يسكن", "تسكن")} في البناء المقابل منذ {since}، {p.G("ويقضي", "وتقضي")} أغلب المساء قرب النافذة. {trait}";
                case "guard":
                    return $"{p.G("يعمل", "تعمل")} في أمن {business} بنظام النوبات منذ {since}. {trait}";
                case "housekeeper":
                    return $"{p.G("يعمل", "تعمل")} في المنزل منذ {since}، {p.G("ويحمل", "وتحمل")} نسخة من المفاتيح. {trait}";
                case "driver":
                    return $"{p.G("يقود", "تقود")} سيارة {subject} منذ {since}، {p.G("ويعرف", "وتعرف")} مواعيد التنقل كلها. {trait}";
                case "friend":
                    return $"صداقة عمرها {since} بدأت في الجامعة، ولقاء ثابت كل أسبوع. {trait}";
                case "lawyer":
                    return $"{p.G("يتولى", "تتولى")} الملفات القانونية ل{business} منذ {since}. {trait}";
                case "competitor":
                    return $"منافسة مباشرة مع {business} على العقود نفسها منذ {since}، انتهت مرتين في المحكمة التجارية. {trait}";
                case "former_employee":
                    return $"انتهى {p.G("عمله", "عملها")} في {business} قبل أربعة أشهر بقرار من الإدارة بعد خدمة {since}. {trait}";
                case "sales_manager":
                    return $"{p.G("يدير", "تدير")} فريق المبيعات في {business} منذ {since}، {p.G("ويحتفظ", "وتحتفظ")} بعلاقات واسعة في السوق. {trait}";
                case "security_technician":
                    return $"{p.G("ركّب", "ركّبت")} أنظمة الإنذار في {business} {p.G("ويتولى", "وتتولى")} صيانتها منذ {since}. {trait}";
                case "warehouse_supervisor":
                    return $"{p.G("يشرف", "تشرف")} على استلام البضائع وتسليمها منذ {since}، وتوقيع {p.G("المشرف", "المشرفة")} مطلوب على كل بيان شحن. {trait}";
                case "courier":
                    return $"{p.G("ينقل", "تنقل")} الطرود من {business} وإليها منذ {since}. {trait}";
                case "customs_agent":
                    return $"{p.G("ينهي", "تنهي")} معاملات التخليص لصالح {business} منذ {since}. {trait}";
                case "it_admin":
                    return $"{p.G("يدير", "تدير")} الشبكة وحسابات المستخدمين في {business} منذ {since}. {trait}";
                default:
                    return trait;
            }
        }
    }
}
