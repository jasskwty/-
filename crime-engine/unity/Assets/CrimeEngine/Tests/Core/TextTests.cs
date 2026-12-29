using System.Linq;
using CrimeEngine.Core.Common;
using CrimeEngine.Core.Generation;
using CrimeEngine.Core.Investigation;
using CrimeEngine.Core.Model;
using CrimeEngine.Core.Text;
using NUnit.Framework;

namespace CrimeEngine.Core.Tests
{
    public sealed class TextTests
    {
        [Test]
        public void LettersJoin()
        {
            // بيت: initial ba, medial ya, final ta.
            Assert.That(ArabicShaper.Shape("بيت"), Is.EqualTo("\uFE91\uFEF4\uFE96"));
            // دار: letters that never join forward stay isolated.
            Assert.That(ArabicShaper.Shape("دار"), Is.EqualTo("\uFEA9\uFE8D\uFEAD"));
            // سلام: final lam-alef ligature after sin, then isolated mim.
            Assert.That(ArabicShaper.Shape("سلام"), Is.EqualTo("\uFEB3\uFEFC\uFEE1"));
            Assert.That(ArabicShaper.Shape("لا"), Is.EqualTo("\uFEFB"));
        }

        [Test]
        public void DiacriticsDoNotBreakTheJoin()
        {
            Assert.That(ArabicShaper.Shape("بَيْت"), Is.EqualTo(ArabicShaper.Shape("بيت")));
        }

        [Test]
        public void NumbersAndLatinKeepTheirDirection()
        {
            Assert.That(ArabicShaper.Shape("عند 9:40").EndsWith(" 04:9"));
            Assert.That(ArabicShaper.Shape("رقم 378/2026"), Does.EndWith("6202/873"));
            Assert.That(ArabicShaper.Shape("فحص DNA جديد"), Does.Contain(" AND "));
            Assert.That(ArabicShaper.Shape("قوة 85%"), Does.EndWith("%58"));
            Assert.That(ArabicShaper.Shape("النقاط: +40"), Does.EndWith("04+"));
            Assert.That(ArabicShaper.Shape("الحرز ح-0013"), Does.EndWith("-3100"));
        }

        [Test]
        public void BracketsAreMirroredAndTagsSurvive()
        {
            Assert.That(ArabicShaper.Shape("(نعم)"), Does.StartWith(")").And.EndsWith("("));
            string tagged = ArabicShaper.Shape("كلمة <b>بيت</b> <color=#FF8800>أحمر</color>");
            Assert.That(tagged, Does.Contain("<b>\uFE91\uFEF4\uFE96</b>").And.Contain("<color=#FF8800>").And.Contain("</color>"));
        }

        [Test]
        public void PlainTextIsUntouched()
        {
            Assert.That(ArabicShaper.Shape("Crime Engine 3"), Is.EqualTo("Crime Engine 3"));
            Assert.That(ArabicShaper.Shape(null), Is.Null);
            Assert.That(ArabicShaper.Shape("سطر\nسطر").Split('\n'), Has.Length.EqualTo(2));
        }

        [Test]
        public void EveryLetterUsedInTheGameHasAGlyph()
        {
            for (ulong seed = 1; seed <= 20; seed++)
            {
                CaseFile file = CaseGenerator.Generate(seed, 3);
                string all = string.Join(" ", file.Characters.SelectMany(c => c.Statements).Select(s => s.Question + s.Text)
                    .Concat(file.Evidence.Select(e => e.Name + e.Description + e.InspectionNote)).Append(file.Briefing).Append(file.EmergencyCallTranscript));
                foreach (char c in ArabicShaper.Shape(all))
                {
                    bool raw = c >= '\u0621' && c <= '\u064A' && c != '\u0640';
                    Assert.That(raw, Is.False, "unshaped letter U+" + ((int)c).ToString("X4"));
                }
            }
        }

        [TestCase(1, "دقيقة واحدة")]
        [TestCase(2, "دقيقتان")]
        [TestCase(5, "5 دقائق")]
        [TestCase(20, "20 دقيقة")]
        [TestCase(60, "ساعة واحدة")]
        [TestCase(120, "ساعتان")]
        public void DurationsAgreeWithTheirNumber(int minutes, string expected)
        {
            Assert.That(CaseCalendar.Duration(minutes), Is.EqualTo(expected));
        }

        [Test]
        public void ClueRulesFollowTheTool()
        {
            var probe = new DiscoveryProbe { Tool = ToolKind.UvLight, Distance = 0.8f, ViewAngle = 5, LightAngle = 60, HasLineOfSight = true, IsUncovered = true };
            Assert.That(DiscoveryRules.Visibility(DiscoveryMethod.UvLight, AnchorKind.FloorOpen, probe), Is.EqualTo(1f));
            Assert.That(DiscoveryRules.Visibility(DiscoveryMethod.Magnifier, AnchorKind.FloorOpen, probe), Is.Zero, "wrong tool");
            probe.IsUncovered = false;
            Assert.That(DiscoveryRules.Visibility(DiscoveryMethod.UvLight, AnchorKind.UnderRug, probe), Is.Zero, "still under the rug");
            probe.HasLineOfSight = false;
            Assert.That(DiscoveryRules.Visibility(DiscoveryMethod.UvLight, AnchorKind.FloorOpen, probe), Is.Zero, "behind something");

            var upwards = new DiscoveryProbe { Tool = ToolKind.Flashlight, Distance = 2.2f, ViewAngle = 4f, LightAngle = 80f, HasLineOfSight = true };
            Assert.That(DiscoveryRules.Visibility(DiscoveryMethod.ObliqueAngle, AnchorKind.CeilingCorner, upwards), Is.GreaterThan(0.6f), "a lens glints");
            Assert.That(DiscoveryRules.Visibility(DiscoveryMethod.ObliqueAngle, AnchorKind.UnderFurniture, upwards), Is.Zero, "too far for anything else");
            upwards.Tool = ToolKind.None;
            Assert.That(DiscoveryRules.Visibility(DiscoveryMethod.ObliqueAngle, AnchorKind.CeilingCorner, upwards), Is.InRange(0.1f, 0.4f), "without a lamp");

            var lamp = new DiscoveryProbe { Tool = ToolKind.Flashlight, Distance = 0.7f, ViewAngle = 5, HasLineOfSight = true, LightAngle = 15 };
            float raking = DiscoveryRules.Visibility(DiscoveryMethod.ObliqueAngle, AnchorKind.FloorOpen, lamp);
            lamp.LightAngle = 88;
            float overhead = DiscoveryRules.Visibility(DiscoveryMethod.ObliqueAngle, AnchorKind.FloorOpen, lamp);
            Assert.That(raking, Is.GreaterThan(overhead * 2), "raking light shows what overhead light hides");
        }
    }
}
