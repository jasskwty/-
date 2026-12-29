using System.Collections.Generic;
using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation.Content;
using CrimeEngine.Core.Model;

namespace CrimeEngine.Core.Generation.Directors
{
    /// <summary>
    /// Ordinary things that prove nothing. Without them, every object the player can pick up would be a clue.
    /// </summary>
    internal static class AmbientDirector
    {
        private sealed class Prop
        {
            public string Model;
            public string Name;
            public string Description;
            public string Note;
            public AnchorKind[] Anchors;
        }

        private static readonly Prop[] HomeProps =
        {
            new Prop { Model = EvidenceModels.PhotoFrame, Name = "صورة عائلية", Description = "صورة عائلية {place}. الجميع يبتسمون.", Note = "على الظهر تاريخ قبل خمس سنوات.", Anchors = new[] { AnchorKind.Shelf, AnchorKind.SideTable, AnchorKind.Counter } },
            new Prop { Model = EvidenceModels.Envelope, Name = "فاتورة كهرباء", Description = "فاتورة كهرباء {place}، مدفوعة في موعدها.", Note = "لا شيء مكتوب في الهامش.", Anchors = new[] { AnchorKind.DeskTop, AnchorKind.Counter, AnchorKind.SideTable } },
            new Prop { Model = EvidenceModels.Receipt, Name = "إيصال مخبز", Description = "إيصال مخبز {place} بتاريخ يومين قبل الواقعة.", Note = "خبز وحليب، لا أكثر.", Anchors = new[] { AnchorKind.TrashBin, AnchorKind.Counter, AnchorKind.DeskTop } },
            new Prop { Model = EvidenceModels.TeaGlass, Name = "كأس شاي نظيف", Description = "كأس شاي {place}، مغسول وجاف.", Note = "الكأس من طقم موجود كاملاً في المطبخ.", Anchors = new[] { AnchorKind.Counter, AnchorKind.SideTable, AnchorKind.Shelf } }
        };

        private static readonly Prop[] OfficeProps =
        {
            new Prop { Model = EvidenceModels.PhotoFrame, Name = "صورة فريق العمل", Description = "صورة من حفل سنوي {place}.", Note = "على الظهر توقيعات الموظفين.", Anchors = new[] { AnchorKind.Shelf, AnchorKind.SideTable, AnchorKind.Counter } },
            new Prop { Model = EvidenceModels.Envelope, Name = "دعوة إلى مؤتمر", Description = "دعوة إلى مؤتمر تجاري {place}، موعدها الشهر القادم.", Note = "لم يُؤكد الحضور بعد.", Anchors = new[] { AnchorKind.DeskTop, AnchorKind.Counter, AnchorKind.SideTable } },
            new Prop { Model = EvidenceModels.Receipt, Name = "إيصال مطعم", Description = "إيصال غداء لأربعة أشخاص {place}، بتاريخ الأسبوع الماضي.", Note = "المبلغ معتاد لغداء عمل.", Anchors = new[] { AnchorKind.TrashBin, AnchorKind.DeskTop, AnchorKind.Counter } },
            new Prop { Model = EvidenceModels.Card, Name = "بطاقة موظف قديمة", Description = "بطاقة دخول منتهية {place}.", Note = "الشريحة مثقوبة، فهي ملغاة منذ زمن.", Anchors = new[] { AnchorKind.Shelf, AnchorKind.Drawer, AnchorKind.Cabinet } }
        };

        private static readonly Prop[] IndustrialProps =
        {
            new Prop { Model = EvidenceModels.TapeRoll, Name = "لفة شريط تغليف", Description = "لفة شريط تغليف {place}، نصفها مستهلك.", Note = "النوع نفسه مستخدم في كل الصناديق.", Anchors = new[] { AnchorKind.Counter, AnchorKind.SideTable, AnchorKind.Shelf } },
            new Prop { Model = EvidenceModels.Padlock, Name = "قفل قديم", Description = "قفل صدئ {place} بلا مفتاح.", Note = "لم يُستخدم منذ سنوات.", Anchors = new[] { AnchorKind.Shelf, AnchorKind.Counter, AnchorKind.SideTable } },
            new Prop { Model = EvidenceModels.Receipt, Name = "إيصال وقود", Description = "إيصال وقود {place} باسم شركة النقل المعتادة.", Note = "الكمية تناسب رحلة واحدة داخل المدينة.", Anchors = new[] { AnchorKind.DeskTop, AnchorKind.TrashBin, AnchorKind.Counter } },
            new Prop { Model = EvidenceModels.CoffeeCup, Name = "كوب قهوة العمال", Description = "كوب {place} عليه شعار نادٍ رياضي.", Note = "الكوب نفسه يظهر في صورة معلقة عند المدخل.", Anchors = new[] { AnchorKind.Counter, AnchorKind.SideTable, AnchorKind.Shelf } }
        };

        public static void Run(CaseComposition c)
        {
            DeterministicRandom random = c.Random("ambient");
            foreach (Prop prop in random.Sample(PropsFor(c.Concept.Environment), 1 + c.Concept.Difficulty))
            {
                Add(c, c.Scene, prop);
            }

            foreach (Character person in c.File.Characters)
            {
                foreach (Prop prop in random.Sample(HomeProps, 2))
                {
                    Add(c, c.HomeOf(person), prop);
                }
            }

            if (c.Storage != null)
            {
                Add(c, c.Storage, random.Pick(IndustrialProps));
            }
        }

        private static IReadOnlyList<Prop> PropsFor(EnvironmentKind environment)
        {
            switch (environment)
            {
                case EnvironmentKind.VillaStudy:
                case EnvironmentKind.Apartment:
                    return HomeProps;
                case EnvironmentKind.Warehouse:
                    return IndustrialProps;
                default:
                    return OfficeProps;
            }
        }

        private static void Add(CaseComposition c, Location location, Prop prop)
        {
            bool alreadyThere = c.File.Evidence.Any(e => e.LocationId == location.Id && e.ModelId == prop.Model);
            if (!alreadyThere)
            {
                c.Place(location, prop.Model, prop.Name, prop.Description, prop.Note,
                    EvidenceNature.Physical, DiscoveryMethod.NakedEye, prop.Anchors);
            }
        }
    }
}
