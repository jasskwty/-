using System;
using System.Collections.Generic;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>A place in the city that is mentioned in alibis and records but never visited in 3D.</summary>
    internal sealed class PublicPlace
    {
        public string Id;
        public string Name;
        public int District;

        /// <summary>The system whose log can confirm or refute that a person was there.</summary>
        public string RecordSystem;

        /// <summary>What the person claims to have been doing.</summary>
        public string Activity;

        /// <summary>Closing time in minutes after midnight of the crime day. Past 1440 means after midnight.</summary>
        public int ClosesAt = AlwaysOpen;

        public const int AlwaysOpen = 100000;
    }

    internal static class PlaceBank
    {
        public const string City = "مدينة المرسى";

        public static readonly string[] Districts =
        {
            "حي الميناء", "الحي القديم", "حي الواحة", "المنطقة الصناعية", "حي الفنار", "ضاحية السدرة"
        };

        public static readonly PublicPlace[] AlibiPlaces =
        {
            new PublicPlace
            {
                Id = "P-RESTAURANT", Name = "مطعم الشراع", District = 0, ClosesAt = 1500, RecordSystem = "نظام الفواتير وكاميرا المدخل",
                Activity = "أتناول العشاء"
            },
            new PublicPlace
            {
                Id = "P-GYM", Name = "نادي القمة الرياضي", District = 2, RecordSystem = "بوابة الدخول الإلكترونية",
                Activity = "أتدرّب"
            },
            new PublicPlace
            {
                Id = "P-CINEMA", Name = "سينما الواحة", District = 2, ClosesAt = 1560, RecordSystem = "ماسح التذاكر وكاميرات الردهة",
                Activity = "أشاهد فيلماً"
            },
            new PublicPlace
            {
                Id = "P-MALL", Name = "مجمع الفنار التجاري", District = 4, ClosesAt = 1410, RecordSystem = "سجل بوابة المواقف",
                Activity = "أتسوّق"
            },
            new PublicPlace
            {
                Id = "P-CAFE", Name = "مقهى الرصيف", District = 1, RecordSystem = "نظام الفواتير وكاميرا الصندوق",
                Activity = "أجلس مع حاسوبي لإنهاء عمل متأخر"
            },
            new PublicPlace
            {
                Id = "P-LIBRARY", Name = "المكتبة العامة", District = 1, ClosesAt = 1320, RecordSystem = "سجل بطاقات الأعضاء",
                Activity = "أراجع بعض الكتب"
            },
            new PublicPlace
            {
                Id = "P-MARINA", Name = "نادي اليخوت", District = 0, ClosesAt = 1590, RecordSystem = "سجل حرس البوابة",
                Activity = "أجلس مع بعض المعارف"
            },
            new PublicPlace
            {
                Id = "P-HOSPITAL", Name = "مستشفى المرسى العام", District = 5, RecordSystem = "سجل زوار المستشفى",
                Activity = "أرافق أحد الأقارب"
            }
        };

        public static readonly string[] StreetNames =
        {
            "شارع المنارة", "شارع اللؤلؤ", "شارع النخيل", "شارع السفن", "شارع الياسمين", "شارع القلعة", "شارع الصيادين", "شارع البستان"
        };

        /// <summary>Door-to-door minutes between two districts.</summary>
        public static int TravelMinutes(int districtA, int districtB)
        {
            return 8 + 6 * Math.Abs(districtA - districtB);
        }

        public static PublicPlace Find(string id)
        {
            foreach (PublicPlace place in AlibiPlaces)
            {
                if (place.Id == id)
                {
                    return place;
                }
            }

            return null;
        }

        public static IReadOnlyList<EnvironmentKind> CrimeEnvironments(CrimeCategory category)
        {
            switch (category)
            {
                case CrimeCategory.Homicide:
                    return new[] { EnvironmentKind.VillaStudy, EnvironmentKind.Apartment, EnvironmentKind.CorporateOffice, EnvironmentKind.Warehouse };
                case CrimeCategory.Assault:
                    return new[] { EnvironmentKind.VillaStudy, EnvironmentKind.Apartment, EnvironmentKind.CorporateOffice, EnvironmentKind.Warehouse, EnvironmentKind.JewelryStore };
                case CrimeCategory.Burglary:
                    return new[] { EnvironmentKind.JewelryStore, EnvironmentKind.VillaStudy, EnvironmentKind.CorporateOffice };
                case CrimeCategory.Narcotics:
                    return new[] { EnvironmentKind.Warehouse };
                case CrimeCategory.Fraud:
                    return new[] { EnvironmentKind.CorporateOffice };
                default:
                    throw new ArgumentOutOfRangeException(nameof(category));
            }
        }
    }
}
