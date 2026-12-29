using System.Collections.Generic;

namespace CrimeEngine.Core.Generation.Content
{
    /// <summary>
    /// Every 3D model an item of evidence can use. The Blender pipeline exports one prefab per id, and a test compares
    /// the two lists.
    /// </summary>
    public static class EvidenceModels
    {
        public const string Statuette = "statuette";
        public const string AwardPlaque = "award_plaque";
        public const string Wrench = "wrench";
        public const string KitchenKnife = "kitchen_knife";
        public const string LetterOpener = "letter_opener";
        public const string BoxCutter = "box_cutter";
        public const string CoffeeCup = "coffee_cup";
        public const string TeaGlass = "tea_glass";
        public const string TumblerGlass = "tumbler_glass";
        public const string Pistol = "pistol";
        public const string Casing = "casing";
        public const string Cord = "cord";
        public const string Crowbar = "crowbar";
        public const string Key = "key";
        public const string Phone = "phone";
        public const string BurnerPhone = "burner_phone";
        public const string Laptop = "laptop";
        public const string UsbDrive = "usb_drive";
        public const string Document = "document";
        public const string Contract = "contract";
        public const string Ledger = "ledger";
        public const string Receipt = "receipt";
        public const string PhotoFrame = "photo_frame";
        public const string NoteTorn = "note_torn";
        public const string Envelope = "envelope";
        public const string PillBottle = "pill_bottle";
        public const string Vial = "vial";
        public const string PowderBag = "powder_bag";
        public const string CargoCrate = "cargo_crate";
        public const string CashBundle = "cash_bundle";
        public const string JewelryCase = "jewelry_case";
        public const string WatchBox = "watch_box";
        public const string Glove = "glove";
        public const string Cloth = "cloth";
        public const string Jacket = "jacket";
        public const string Shoe = "shoe";
        public const string Wristwatch = "wristwatch";
        public const string WallClock = "wall_clock";
        public const string EngravedPen = "engraved_pen";
        public const string GlassShards = "glass_shards";
        public const string CameraModule = "camera_module";
        public const string AlarmPanel = "alarm_panel";
        public const string Card = "card";
        public const string TapeRoll = "tape_roll";
        public const string Padlock = "padlock";
        public const string BodySheet = "body_sheet";
        public const string BodyOutline = "body_outline";
        public const string Fingerprint = "fingerprint";
        public const string Hair = "hair";
        public const string Fiber = "fiber";
        public const string Shoeprint = "shoeprint";
        public const string Toolmark = "toolmark";
        public const string WipeMarks = "wipe_marks";
        public const string TraceDrops = "trace_drops";
        public const string Residue = "residue";

        /// <summary>Marks on a surface. They are projected onto the scene instead of being placed as objects.</summary>
        private static readonly HashSet<string> SurfaceTraces = new HashSet<string>
        {
            Fingerprint, Shoeprint, Toolmark, WipeMarks, TraceDrops, Residue, BodyOutline
        };

        public static readonly IReadOnlyList<string> All = new[]
        {
            Statuette, AwardPlaque, Wrench, KitchenKnife, LetterOpener, BoxCutter, CoffeeCup, TeaGlass, TumblerGlass,
            Pistol, Casing, Cord, Crowbar, Key, Phone, BurnerPhone, Laptop, UsbDrive, Document, Contract, Ledger,
            Receipt, PhotoFrame, NoteTorn, Envelope, PillBottle, Vial, PowderBag, CargoCrate, CashBundle, JewelryCase,
            WatchBox, Glove, Cloth, Jacket, Shoe, Wristwatch, WallClock, EngravedPen, GlassShards, CameraModule,
            AlarmPanel, Card, TapeRoll, Padlock, BodySheet, BodyOutline, Fingerprint, Hair, Fiber, Shoeprint, Toolmark,
            WipeMarks, TraceDrops, Residue
        };

        public static bool IsSurfaceTrace(string modelId)
        {
            return SurfaceTraces.Contains(modelId);
        }

        /// <summary>Fixed parts of the scene are documented and sampled on the spot, not put in a bag.</summary>
        public static bool StaysInPlace(string modelId)
        {
            return modelId == BodySheet || modelId == BodyOutline || modelId == AlarmPanel || modelId == CargoCrate;
        }
    }
}
