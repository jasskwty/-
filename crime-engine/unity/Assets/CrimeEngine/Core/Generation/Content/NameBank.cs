using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>Common given names and invented family names. No entry refers to a real person.</summary>
    internal static class NameBank
    {
        public static readonly string[] MaleNames =
        {
            "سامر", "نادر", "طارق", "ياسر", "مازن", "رائد", "فهد", "بدر", "حمد", "ناصر",
            "وليد", "كريم", "باسل", "عادل", "زياد", "هاني", "ماجد", "أيمن", "جاسم", "راشد",
            "عمر", "خالد", "يوسف", "فيصل", "منصور", "سلطان", "إياد", "غسان", "نبيل", "شادي"
        };

        public static readonly string[] FemaleNames =
        {
            "ليلى", "نورة", "دانة", "سلمى", "ريم", "هدى", "منى", "شيخة", "عبير", "لمى",
            "سارة", "مريم", "أمل", "رنا", "دلال", "هيا", "فرح", "جود", "لبنى", "سحر",
            "نادين", "غادة", "وفاء", "بشاير", "رغد", "حصة", "سناء", "ميساء", "رحاب", "لطيفة"
        };

        public static readonly string[] FamilyNames =
        {
            "المرساوي", "الدرواني", "النخيلاني", "الصافوري", "البحريدي", "الواحاتي", "الشراعوي", "الجوهراني",
            "الرمالي", "السدراوي", "العنبراني", "الفنارجي", "الهيلاني", "الخزامي", "المنارتي", "الياسوري",
            "الغافري", "الركناوي", "الشذاوي", "البرجسي", "القنديلي", "الزمردي", "الصواري", "الأثلي"
        };

        public static readonly string[] BusinessNames =
        {
            "شركة المرفأ للتجارة العامة", "مجموعة السدرة القابضة", "شركة الأفق الشرقي للاستثمار", "مؤسسة الصواري للمقاولات",
            "شركة الفنار للخدمات اللوجستية", "دار العنبر للاستيراد", "شركة الخليج الأزرق للتوريدات", "مجموعة النخلة الذهبية"
        };

        public static readonly string[] JewelryNames =
        {
            "مجوهرات اللؤلؤة البيضاء", "دار الياقوت", "مجوهرات السراج", "بيت الألماس القديم"
        };

        public static readonly string[] WarehouseNames =
        {
            "مستودعات الفنار", "مستودع البوابة الشرقية", "مخازن الميناء الجاف", "مستودع الصواري رقم 7"
        };

        public static string[] Given(Gender gender)
        {
            return gender == Gender.Male ? MaleNames : FemaleNames;
        }
    }
}
