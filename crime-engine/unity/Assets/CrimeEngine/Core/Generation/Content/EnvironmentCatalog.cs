using System;
using System.Collections.Generic;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>
    /// How many slots of each anchor kind a searchable environment offers. The Blender layouts are built against
    /// the same numbers, and an edit-mode test compares the two.
    /// </summary>
    public static class EnvironmentCatalog
    {
        private static readonly Dictionary<AnchorKind, int> StandardSlots = new Dictionary<AnchorKind, int>
        {
            { AnchorKind.DeskTop, 4 },
            { AnchorKind.Drawer, 2 },
            { AnchorKind.FloorOpen, 4 },
            { AnchorKind.UnderRug, 2 },
            { AnchorKind.UnderFurniture, 3 },
            { AnchorKind.Shelf, 3 },
            { AnchorKind.Safe, 1 },
            { AnchorKind.DoorHandle, 1 },
            { AnchorKind.WindowFrame, 1 },
            { AnchorKind.WindowGlass, 1 },
            { AnchorKind.TrashBin, 2 },
            { AnchorKind.SeatCushion, 1 },
            { AnchorKind.SideTable, 3 },
            { AnchorKind.Counter, 2 },
            { AnchorKind.Cabinet, 2 },
            { AnchorKind.CeilingCorner, 1 },
            { AnchorKind.WallSurface, 2 },
            { AnchorKind.Computer, 1 },
            { AnchorKind.Body, 1 }
        };

        public static IReadOnlyDictionary<AnchorKind, int> Slots => StandardSlots;

        public static bool IsSearchable(EnvironmentKind environment)
        {
            return environment <= EnvironmentKind.StorageUnit;
        }

        public static string DisplayName(EnvironmentKind environment)
        {
            switch (environment)
            {
                case EnvironmentKind.VillaStudy: return "مكتب منزلي في فيلا";
                case EnvironmentKind.Apartment: return "شقة سكنية";
                case EnvironmentKind.JewelryStore: return "محل مجوهرات";
                case EnvironmentKind.Warehouse: return "مستودع تخزين";
                case EnvironmentKind.CorporateOffice: return "مكتب شركة";
                case EnvironmentKind.SuspectResidence: return "مسكن خاص";
                case EnvironmentKind.StorageUnit: return "وحدة تخزين مستأجرة";
                case EnvironmentKind.Headquarters: return "إدارة المباحث الجنائية";
                case EnvironmentKind.InterrogationRoom: return "غرفة التحقيق";
                case EnvironmentKind.ForensicsLab: return "المختبر الجنائي";
                case EnvironmentKind.ProsecutorOffice: return "مكتب النيابة العامة";
                default: throw new ArgumentOutOfRangeException(nameof(environment));
            }
        }

        /// <summary>Where an item was found, for reports: "تحت السجادة".</summary>
        public static string PlacePhrase(EnvironmentKind environment, AnchorKind anchor)
        {
            bool industrial = environment == EnvironmentKind.Warehouse || environment == EnvironmentKind.StorageUnit;
            bool shop = environment == EnvironmentKind.JewelryStore;
            switch (anchor)
            {
                case AnchorKind.DeskTop: return industrial ? "على طاولة العمل" : "على سطح المكتب";
                case AnchorKind.Drawer: return industrial ? "داخل درج طاولة العمل" : "داخل درج المكتب";
                case AnchorKind.FloorOpen: return "على الأرضية";
                case AnchorKind.UnderRug: return industrial ? "تحت البساط المطاطي" : "تحت السجادة";
                case AnchorKind.UnderFurniture: return industrial ? "تحت الرف المعدني" : "تحت قطعة الأثاث";
                case AnchorKind.Shelf: return "على الرف";
                case AnchorKind.Safe: return "على الخزنة";
                case AnchorKind.DoorHandle: return "على مقبض الباب";
                case AnchorKind.WindowFrame: return "على إطار النافذة";
                case AnchorKind.WindowGlass: return "عند النافذة";
                case AnchorKind.TrashBin: return "داخل سلة المهملات";
                case AnchorKind.SeatCushion: return industrial ? "بين طيات المقعد" : "بين وسائد المقعد";
                case AnchorKind.SideTable: return industrial ? "على منصة خشبية" : "على الطاولة الجانبية";
                case AnchorKind.Counter: return shop ? "على منضدة العرض" : industrial ? "على منصة التغليف" : "على المنضدة";
                case AnchorKind.Cabinet: return "داخل الخزانة";
                case AnchorKind.CeilingCorner: return "في الزاوية العلوية للسقف";
                case AnchorKind.WallSurface: return "على الجدار";
                case AnchorKind.Computer: return "على جهاز الحاسوب";
                case AnchorKind.Body: return "في موقع المجني عليه";
                default: throw new ArgumentOutOfRangeException(nameof(anchor));
            }
        }
    }
}
