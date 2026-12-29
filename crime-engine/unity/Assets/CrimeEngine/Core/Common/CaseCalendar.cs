using System;

namespace CrimeEngine.Core.Common
{
    /// <summary>Turns a <see cref="GameTime"/> into Arabic dates relative to the calendar date of the crime.</summary>
    public sealed class CaseCalendar
    {
        private static readonly string[] WeekDays =
        {
            "الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"
        };

        private static readonly string[] Months =
        {
            "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
            "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"
        };

        private readonly DateTime _crimeDate;

        public CaseCalendar(DateTime crimeDate)
        {
            _crimeDate = crimeDate.Date;
        }

        public DateTime CrimeDate => _crimeDate;

        public DateTime ToDateTime(GameTime time)
        {
            return _crimeDate.AddMinutes(time.Minutes);
        }

        /// <summary>For example: 9:40 مساءً</summary>
        public static string Clock(GameTime time)
        {
            int hour12 = time.Hour % 12 == 0 ? 12 : time.Hour % 12;
            return hour12 + ":" + time.Minute.ToString("00") + " " + (time.Hour < 12 ? "صباحاً" : "مساءً");
        }

        /// <summary>For example: الثلاثاء 14 أكتوبر</summary>
        public string Date(GameTime time)
        {
            DateTime date = ToDateTime(time);
            return WeekDays[(int)date.DayOfWeek] + " " + date.Day + " " + Months[date.Month - 1];
        }

        public string DateWithYear(GameTime time)
        {
            return Date(time) + " " + ToDateTime(time).Year;
        }

        /// <summary>For example: الثلاثاء 14 أكتوبر، الساعة 9:40 مساءً</summary>
        public string Full(GameTime time)
        {
            return Date(time) + "، الساعة " + Clock(time);
        }

        /// <summary>Arabic duration with correct number agreement (دقيقة / دقيقتان / 3 دقائق / 20 دقيقة).</summary>
        public static string Duration(int minutes)
        {
            return Duration(minutes, "ساعتان", "دقيقتان");
        }

        /// <summary>The same after a preposition: "within two hours" takes another dual form than "two hours".</summary>
        public static string DurationAfterPreposition(int minutes)
        {
            return Duration(minutes, "ساعتين", "دقيقتين");
        }

        private static string Duration(int minutes, string twoHours, string twoMinutes)
        {
            minutes = Math.Max(0, minutes);
            int hours = minutes / 60;
            int rest = minutes % 60;
            string restText = ArabicNumber.Count(rest, "دقيقة", twoMinutes, "دقائق", "دقيقة");
            if (hours == 0)
            {
                return restText;
            }

            string text = ArabicNumber.Count(hours, "ساعة", twoHours, "ساعات", "ساعة");
            return rest == 0 ? text : text + " و" + restText;
        }
    }

    public static class ArabicNumber
    {
        /// <summary>Joins names the Arabic way: "أ وب وج".</summary>
        public static string Join(System.Collections.Generic.IEnumerable<string> names)
        {
            return string.Join(" و", names);
        }

        /// <summary>
        /// Counts a noun with Arabic number agreement: 1 singular, 2 dual, 3-10 plural, 11+ singular accusative.
        /// </summary>
        public static string Count(int value, string singular, string dual, string plural, string accusative)
        {
            if (value == 0)
            {
                return "0 " + accusative;
            }

            if (value == 1)
            {
                return singular + (IsFeminine(singular) ? " واحدة" : " واحد");
            }

            if (value == 2)
            {
                return dual;
            }

            int lastTwo = value % 100;
            return value + " " + (lastTwo >= 3 && lastTwo <= 10 ? plural : accusative);
        }

        public static string Money(long amount)
        {
            return amount.ToString("#,0", System.Globalization.CultureInfo.InvariantCulture);
        }

        private static bool IsFeminine(string noun)
        {
            return noun.EndsWith("ة", StringComparison.Ordinal);
        }
    }
}
